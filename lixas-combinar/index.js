'use strict';

/**
 * Módulo /lixas-combinar — Consulta estoque de grãos disponíveis pra vendas A COMBINAR
 *
 * Sessão 1 do projeto Lixas A COMBINAR: catalogar e listar variações filhas
 * de 10 lixas com estoque, a partir de um SKU A COMBINAR de 100 lixas.
 *
 * Não envia mensagens nem edita pedidos — só consulta.
 *
 * Rotas:
 *   GET  /lixas-combinar/health                 → status do módulo
 *   GET  /lixas-combinar/catalogo               → mostra o JSON catalogo
 *   GET  /lixas-combinar/setup                  → página com botão "Autorizar Bling"
 *   GET  /lixas-combinar/oauth/callback         → recebe code Bling e troca por tokens
 *   GET  /lixas-combinar/graos/:sku             → função principal: lista grãos disponíveis
 *   GET  /lixas-combinar/debug/produto/:codigo  → debug: busca produto Bling pelo código
 */

const tokenMgr = require('./tokenManager');
const FREIO_LOGIN = require('../lib/http/freio-login').criar('lixas-combinar');   /* 26/12: o limite de senhas erradas */
const lixasService = require('./lixasService');

// Janela de dias que o painel lista. Era 7 fixo — venda mais antiga que isso sumia
// da tela mesmo existindo no banco, e nao dava pra fechar na mao (caso 31/07, cliente
// respondeu 9 dias depois da compra). Aceita ?dias=N na URL pra abrir mais quando precisar.
const PAINEL_DIAS = Number(process.env.LIXAS_PAINEL_DIAS) || 30;

// Lease da emissao — MESMA janela do cron (LIXAS_NF_LEASE_MIN, default 10 min).
// Usado no predicado da reserva: so reserva quem encontra o lease livre ou vencido,
// entao duas emissoes simultaneas da mesma venda nao passam as duas.
function _leaseLimite() {
  const min = Number(process.env.LIXAS_NF_LEASE_MIN) || 10;
  return new Date(Date.now() - min * 60 * 1000).toISOString();
}

// ── Helpers HTTP ─────────────────────────────────────────────────────
function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body, null, 2));
}

function html(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(body);
}

// Envia ao cliente a confirmacao do pedido (formato g/un, sem somas) apos a NF emitir.
// REGRAS:
//  - so dispara em pedido CLARO (ia_categoria === 'claro'). No caso de substituicao a
//    categoria nao e 'claro' e a msg de substituicao JA confirma o pedido final — entao
//    aqui nao manda nada (evita confirmar com os graos antigos por cima).
//  - idempotente: se a ULTIMA msg enviada ao cliente JA e exatamente esta confirmacao,
//    nao reenvia (evita duplicar quando clica emitir/recuperar de novo, code 74 etc).
//  - best-effort: NUNCA lanca. A NF ja saiu; confirmar o cliente nao pode quebrar a rota.
async function enviarConfirmacaoPedido(v, orderId) {
  try {
    if (!v || v.ia_categoria !== 'claro') return { ok: false, motivo: 'nao_claro_sem_confirmacao' };

    let itens = [];
    try { itens = JSON.parse(v.ia_pedido_estruturado || '[]'); } catch (_) { itens = []; }
    if (!Array.isArray(itens) || itens.length === 0) return { ok: false, motivo: 'sem_pedido_estruturado' };

    const totalLixas = itens.reduce((s, g) => s + (Number(g.quantidade) || 0), 0);
    const ia = require('./iaCliente');
    const texto = ia._montarMsgConfirmacao(itens, totalLixas);

    // idempotencia: ja enviamos exatamente esta confirmacao? nao repete.
    if ((v.ia_msg_enviada || '').trim() === texto.trim()) {
      return { ok: true, jaConfirmado: true, texto };
    }

    const ml = require('../auto-mensagens/mlApi');
    let buyerId = null;
    try { const od = await ml.getOrderDetalhe(orderId); buyerId = od && od.buyer ? od.buyer.id : null; } catch (_) {}

    let r = buyerId
      ? await ml.enviarMensagemDireta({ packId: v.pack_id, orderId, buyerId, texto })
      : { ok: false, erro: 'sem_buyerId' };
    let via = 'direta';
    if (!r || !r.ok) {
      const r2 = await ml.enviarMensagem({ packId: v.pack_id, orderId, buyerId, texto });
      if (r2 && r2.ok) { r = r2; via = 'action_guide'; }
      else return { ok: false, motivo: 'falha_envio_ml', direta: r, action_guide: r2 };
    }

    // marca a confirmacao enviada (pra idempotencia futura)
    try {
      const lcp = require('../auto-mensagens/lixasCombinarPendentes');
      await lcp.atualizarVenda(orderId, { ia_msg_enviada: texto });
    } catch (_) {}

    return { ok: true, via, texto, message_id: r.message_id, moderation_status: r.moderation_status };
  } catch (e) {
    return { ok: false, motivo: e.message };
  }
}

// ════════════════════════════════════════════════════════════════════
// CLASSIFICACAO EM 2 BOLSOES (o painel so mostra isso)
//
//   PENDENTE  = venda paga, viva, que ainda depende de alguem: nao tem NF, nao
//               tem etiqueta no ML, nao foi cancelada. E o que precisa de acao.
//   RESOLVIDO = ja saiu da frente: NF emitida, etiqueta gerada/postado no ML,
//               cancelada, ou marcada como processada na mao.
//
// Fica no BACKEND de proposito: assim painel, contadores e qualquer outro
// consumidor usam a MESMA regra, sem duas verdades.
//
// Ordem importa: cancelada > NF > etiqueta/postado > processado. A primeira que
// bater define o motivo mostrado no card.
function classificarVenda(v) {
  // CANCELOU DEPOIS DE MONTAR/EMITIR: o cron grava alerta_pos_venda porque alguem
  // precisa parar o despacho e cancelar/estornar a NF. Esse card NAO pode ir pro
  // bolsao Resolvidos — ele nasce fechado, e o alerta ficaria invisivel justo no
  // caso em que o pacote ainda pode ser despachado por engano.
  // Enquanto NAO reconhecido. Depois que voce parou o despacho e estornou a NF,
  // o botao "Alerta tratado" grava alerta_reconhecido_em e o card sai da fila —
  // sem isso ele ficaria preso em Pendentes pra sempre.
  if (v.alerta_pos_venda && !v.alerta_reconhecido_em) {
    return { bolsao: 'pendente', motivo: 'humano', alertaEfetivo: true,
             rotulo: '🚨 CANCELADA APÓS NF/pedido — não despachar' };
  }

  // 'cancelado' e o status que o revisarAtencaoHumana grava quando acha o pedido
  // cancelado no BLING — sem tratar aqui, ele caia no default e voltava a aparecer
  // como pendente "aguardando o cliente".
  // Nem todo cancelamento passa pelo cron: o processarAutoEmissao grava
  // venda_cancelada_em direto na Guarda 1.5, sem montar alerta_pos_venda. Se a linha
  // ja tinha trabalho feito, ela cairia calada no bolsao fechado — e o cron nunca
  // conserta, porque venda_cancelada_em a exclui das proximas rodadas. Aqui a
  // classificacao deduz o alerta a partir dos proprios marcadores.
  // Quarentena: cancelamento CONFIRMADO no ML cuja etiqueta nao pode ser conferida.
  // Fica em Pendentes ate o cron resolver — se havia etiqueta, vira alerta.
  if (v.status === 'cancelada_quarentena') {
    // alertaEfetivo FICA FALSE de proposito: reconhecer aqui gravaria
    // alerta_reconhecido_em antes de existir alerta, e quando a reconferencia
    // descobrisse a etiqueta o aviso real de "nao despachar" nasceria ja silenciado.
    // O card continua em Pendentes, so nao oferece o botao de reconhecer ainda.
    return { bolsao: 'pendente', motivo: 'humano',
             rotulo: '🚨 CANCELADA no ML — conferindo se a etiqueta saiu' };
  }
  const _cancelada = v.venda_cancelada_em || v.status === 'venda_cancelada' || v.status === 'cancelado';
  const _jaTinhaTrabalho = !!(v.nf_emitida_em || v.bling_editado_em || v.ml_etiqueta_em || v.processado_manual_em);
  if (_cancelada && _jaTinhaTrabalho && !v.alerta_pos_venda && !v.alerta_reconhecido_em) {
    // alertaEfetivo: o painel usa isso pra mostrar o "Alerta tratado". Sem a marca, o
    // botao so aparecia quando havia alerta_pos_venda GRAVADO — e o alerta deduzido
    // (cancelamento escrito pelo processarAutoEmissao) ficaria preso pra sempre.
    return { bolsao: 'pendente', motivo: 'humano', alertaEfetivo: true,
             rotulo: '🚨 CANCELADA depois de NF/pedido/etiqueta — não despachar' };
  }
  if (_cancelada) {
    const noBling = v.status === 'cancelado' && !v.venda_cancelada_em;
    return { bolsao: 'resolvido', motivo: 'cancelada',
             rotulo: noBling ? '❌ Cancelada no Bling' : '❌ Cancelada no ML' };
  }
  // Escalacao humana EXPLICITA vence os marcadores de conclusao. O fechamento
  // pos-processado (lerRespostas) marca precisa_atencao_humano quando o cliente manda
  // uma mensagem de verdade DEPOIS da NF — pedido de troca, reclamacao. Se a NF fosse
  // avaliada antes, esse card ia pro bolsao fechado e o pedido do cliente sumia.
  // SO o status atual vale aqui. ia_escalou_humano so e gravado como true (nada no
  // codigo volta pra false), entao usar a flag prenderia em Pendentes toda venda que
  // um dia foi escalada — mesmo depois de voce emitir a NF ou concluir na mao.
  if (v.status === 'precisa_atencao_humano') {
    // Distingue a ORIGEM: se ha nf_erro/bling_erro registrado, o status veio de uma
    // falha operacional (e a NF pode ter sido curada depois) — dizer "cliente pediu
    // algo" ali seria mentira. So chama de pedido do cliente quando nao ha erro tecnico.
    const veioDeFalha = !!(v.nf_erro || v.bling_erro);
    return { bolsao: 'pendente', motivo: 'humano',
             rotulo: (v.nf_emitida_em && !veioDeFalha) ? '🚨 Cliente pediu algo APÓS a NF'
                   : (v.nf_emitida_em && veioDeFalha)  ? '⚠️ NF saiu, mas ficou erro registrado — conferir'
                   : '🚨 Precisa de você' };
  }
  if (v.nf_emitida_em) {
    return { bolsao: 'resolvido', motivo: 'nf', rotulo: '📄 NF emitida' };
  }
  if (v.ml_etiqueta_em) {
    const st = String(v.ml_shipment_status || '').toLowerCase();
    const postado = ['shipped', 'delivered', 'not_delivered'].includes(st);
    return { bolsao: 'resolvido', motivo: postado ? 'postado' : 'etiqueta',
             rotulo: postado ? '📦 Postado' : '🏷️ Etiqueta gerada' };
  }
  // 'processado' SEM NF nao e conclusao: e justamente o caso que o card marca com
  // "⚠️ SEM NF" e oferece o botao Recuperar NF (marcado na mao por engano, ou montar
  // que falhou no meio). Mandar pra Resolvidos esconderia um pedido sem nota fiscal.
  // So conta como resolvido quando ha NF de verdade — e essa ja foi tratada acima.
  if (v.status === 'processado') {
    // Conclusao MANUAL de verdade (voce clicou "✓ Processado", tratando por fora):
    // e resolvido, como o proprio botao promete — e alimenta o chip "Processado na mão".
    if (v.processado_manual_em) {
      return { bolsao: 'resolvido', motivo: 'processado', rotulo: '✓ Processado na mão' };
    }
    // Sem NF e sem marca de conclusao manual = anomalia (montar que falhou no meio,
    // ou status gravado por engano). E o caso do aviso vermelho SEM NF + Recuperar NF.
    return { bolsao: 'pendente', motivo: 'humano', rotulo: '⚠️ Marcado processado mas SEM NF' };
  }

  // ── Pendente: a sub-flag diz DE QUEM e a bola ──
  // ORDEM IMPORTA: 'aguardando_bling' SEMPRE grava um bling_erro explicativo enquanto
  // a fila de retry continua tentando sozinha. Se o teste generico de erro viesse antes,
  // todo retry normal cairia no vermelho "Precisa de voce" — inflando o bolsao com
  // coisa que se resolve sem ninguem, e tornando este ramo inalcancavel.
  if (v.status === 'aguardando_bling') {
    return { bolsao: 'pendente', motivo: 'confirmou', rotulo: '🔄 Re-tentando montar/emitir' };
  }
  // temErro ANTES do confirmou: quando a montagem manual falha, o bling_erro fica
  // gravado mas o status continua 'cliente_confirmou_pedido' — o card caia no chip
  // comum e quem filtra por falha nao via o pedido que ja tinha quebrado.
  // (aguardando_bling segue acima: la o erro e transitorio e o retry cuida sozinho.)
  const temErro = !!(v.bling_erro || v.nf_erro);
  // (6) Falha TERMINAL da IA tambem e trabalho humano: quando a interpretacao ou o
  // envio quebram, o lerRespostas grava ia_processado_em junto, e a trava
  // anti-duplicacao impede nova tentativa pra MESMA mensagem — o cliente pode ter
  // ficado sem resposta nenhuma enquanto o card dizia "IA tratando".
  // ia_erro_envio nunca e limpo pelos caminhos de sucesso, entao um erro antigo
  // marcaria a venda como travada pra sempre. So vale enquanto a IA nao tratou uma
  // mensagem MAIS NOVA com sucesso (ia_msg_enviada sem a marca de falha).
  const envioFalhouAgora = !!v.ia_erro_envio && String(v.ia_msg_enviada || '').includes('[FALHOU ENVIO]');
  const iaTravada = v.ia_categoria === 'erro_ia' || envioFalhouAgora;
  if (temErro || iaTravada) {
    return { bolsao: 'pendente', motivo: 'humano',
             rotulo: iaTravada ? '🚨 IA falhou — cliente pode estar sem resposta' : '🚨 Precisa de você' };
  }
  if (v.status === 'cliente_confirmou_pedido') {
    return { bolsao: 'pendente', motivo: 'confirmou', rotulo: '✓ Pedido fechado — falta montar/emitir' };
  }
  if (v.status === 'precisa_atencao_humano') {
    return { bolsao: 'pendente', motivo: 'humano', rotulo: '🚨 Precisa de você' };
  }
  if (v.status === 'cliente_respondeu') {
    return { bolsao: 'pendente', motivo: 'respondeu', rotulo: '💬 Cliente respondeu — IA tratando' };
  }
  return { bolsao: 'pendente', motivo: 'aguardando', rotulo: '⏳ Aguardando o cliente' };
}

/**
 * Checagem ML AO VIVO antes de qualquer escrita no Bling (fail closed).
 * Ordem importa: ENVIO primeiro. Se a venda foi cancelada E ja tem etiqueta, precisamos
 * gravar o alerta de nao despachar ANTES do venda_cancelada_em — que exclui a linha de
 * todas as varreduras futuras e mataria a chance de registrar o alerta.
 * @returns {{ ok:true } | { ok:false, http:number, corpo:object }}
 */
async function checarMlAntesDeEscrever(orderId, lcp, opts) {
  // opts.nfExterna: quem chama pelo botao "Processado" esta afirmando que a NF saiu
  // POR FORA do painel. Se a venda estiver cancelada, o alerta de nao despachar e
  // devido mesmo SEM etiqueta detectada — senao a linha vira uma cancelada comum, cai
  // no bolsao fechado e ninguem e avisado pra cancelar a nota emitida por fora.
  const nfExterna = !!(opts && opts.nfExterna);
  const ml = require('../auto-mensagens/mlApi');
  let st = null, env = null;
  try {
    // ENVIO primeiro, STATUS por ULTIMO: o getEnvioResumo faz seu proprio /orders mais
    // novo mas ignora o status. Lendo o status antes, um cancelamento ocorrido entre as
    // duas chamadas passava batido e a escrita era autorizada. A ultima leitura do ML
    // antes de liberar tem que ser a do status.
    env = await ml.getEnvioResumo(String(orderId));
    st = await ml.getOrderStatusResumo(String(orderId));
  } catch (e) {
    return { ok: false, http: 503, corpo: { ok: false, erro: 'estado_indeterminado',
      mensagem: `Nao consegui confirmar o estado da venda no Mercado Livre (${e.message}). NADA foi alterado.` } };
  }
  if (!st || !st.ok) {
    return { ok: false, http: 503, corpo: { ok: false, erro: 'estado_indeterminado',
      mensagem: 'Nao consegui confirmar no Mercado Livre se a venda continua ativa. NADA foi alterado. Tente de novo em instantes.' } };
  }
  const envOk = !!(env && env.ok);
  const temEtiq = envOk && env.temEtiqueta;

  if (temEtiq) {
    // Confere: se nao gravou, a etiqueta detectada some e a proxima chamada volta a
    // liberar escrita no Bling achando que nao ha etiqueta.
    const _uEt = await lcp.atualizarVenda(orderId, {
      ml_etiqueta_em: new Date().toISOString(),
      ml_shipment_status: env.status || null, ml_shipment_substatus: env.substatus || null,
      ml_envio_indeterminado_em: null
    });
    if (!_uEt || !_uEt.ok || (Array.isArray(_uEt.data) && _uEt.data.length !== 1)) {
      console.error(`[lixas-combinar] order ${orderId} 🚨 etiqueta detectada mas NAO gravada`);
      if (!st.cancelada) {
        return { ok: false, http: 503, corpo: { ok: false, erro: 'etiqueta_nao_gravada',
          mensagem: 'Esta venda ja tem etiqueta no ML, mas nao consegui registrar. NADA foi alterado. Tente de novo em instantes.' } };
      }
    }
  } else if (envOk) {
    // Leitura boa e sem etiqueta: limpa a marca de indeterminado, senao uma falha
    // anterior deixaria toda edicao manual bloqueada ate o poll horario passar.
    await lcp.atualizarVenda(orderId, { ml_envio_indeterminado_em: null });
  } else {
    await lcp.atualizarVenda(orderId, { ml_envio_indeterminado_em: new Date().toISOString() });
  }

  if (st.cancelada) {
    const campos = {
      status: 'venda_cancelada', ml_status: st.status,
      ml_status_atualizado_em: new Date().toISOString(),
      venda_cancelada_em: new Date().toISOString()
    };
    if (temEtiq || nfExterna) {
      campos.alerta_pos_venda = temEtiq ? (
        `CANCELADA NO ML com etiqueta ja gerada (${env.status || '?'}). NAO DESPACHAR. ` +
        `Conferir devolucao/estorno no ML e a NF/pedido no Bling.`
      ).slice(0, 500) : (
        `CANCELADA NO ML e havia conclusao manual em curso (NF provavelmente emitida ` +
        `POR FORA do painel). NAO DESPACHAR. Conferir e cancelar/estornar a NF no Bling.`
      ).slice(0, 500);
    } else if (!envOk) {
      // Cancelada com envio DESCONHECIDO: quarentena em vez de finalizar, pra que o
      // cron reconfira e gere o alerta se houver etiqueta.
      campos.status = 'cancelada_quarentena';
      delete campos.venda_cancelada_em;
    }
    // Respeita lease ativo: se um worker (automatico/recuperacao/escada) ja reservou e
    // esta dentro do Bling, gravar o cancelamento aqui faria a escrita terminal DELE
    // ser rejeitada — a venda ficaria cancelada, com NF emitida e sem o marcador nem o
    // alerta. Zero linhas = adia; o cron reconfirma depois.
    const _lim = new Date(Date.now() - (Number(process.env.LIXAS_NF_LEASE_MIN) || 10) * 60 * 1000).toISOString();
    // venda_cancelada_em=is.null + status nao-terminal: o cron pode ter finalizado o
    // cancelamento entre as leituras do ML e este PATCH, e com forcar:true a quarentena
    // sobrescreveria o estado final — a linha ficaria excluida das varreduras (pelo
    // venda_cancelada_em ja gravado) e eternamente "conferindo etiqueta" no painel.
    const _updL = await lcp.atualizarVenda(orderId, campos,
      { forcar: true, somenteSe: `venda_cancelada_em=is.null&status=not.in.(venda_cancelada,cancelado,cancelada_quarentena)&or=(nf_emitindo_em.is.null,nf_emitindo_em.lt.${_lim})` });
    if (!_updL || !_updL.ok) {
      // Falha de persistencia != cancelamento tratado. Dizer "cancelada" com a linha
      // ainda ativa faria o operador parar, mas o leitor automatico e a escada
      // continuariam elegiveis a processa-la.
      console.error(`[lixas-combinar] order ${orderId} 🚨 cancelada no ML mas NAO consegui gravar`);
      return { ok: false, http: 503, corpo: { ok: false, erro: 'cancelamento_nao_gravado',
        mensagem: 'Esta venda foi CANCELADA no Mercado Livre, mas nao consegui registrar isso no banco — ela AINDA esta no fluxo automatico. NAO DESPACHE e tente de novo em instantes.' } };
    }
    if (_updL.ok && Array.isArray(_updL.data) && _updL.data.length === 0) {
      console.warn(`[lixas-combinar] order ${orderId} cancelada no ML, mas ha emissao em curso — registro adiado`);
      return { ok: false, http: 409, corpo: { ok: false, erro: 'venda_cancelada_emissao_em_curso',
        mensagem: 'Esta venda foi CANCELADA no Mercado Livre, mas ha uma emissao em curso agora. NADA foi alterado por aqui. Aguarde um instante e recarregue — NAO DESPACHE.' } };
    }
    return { ok: false, http: 409, corpo: { ok: false, erro: 'venda_cancelada',
      mensagem: temEtiq
        ? 'Esta venda foi CANCELADA no Mercado Livre e JA TEM ETIQUETA. NADA foi alterado no Bling. NAO DESPACHE — confira estorno/devolucao.'
        : nfExterna
        ? 'Esta venda foi CANCELADA no Mercado Livre. NADA foi marcado. Se a NF ja saiu por fora do painel, cancele/estorne no Bling e NAO DESPACHE.'
        : 'Esta venda foi CANCELADA no Mercado Livre. NADA foi alterado no Bling.' } };
  }
  if (temEtiq) {
    return { ok: false, http: 409, corpo: { ok: false, erro: 'etiqueta_ja_gerada',
      mensagem: `Esta venda ja tem etiqueta no ML (${env.status || '?'}). NADA foi alterado — se faltar algo, resolva direto no Bling.` } };
  }
  if (!envOk) {
    return { ok: false, http: 503, corpo: { ok: false, erro: 'envio_indeterminado',
      mensagem: 'Nao consegui confirmar no Mercado Livre se a etiqueta ja saiu. NADA foi alterado. Tente de novo em instantes.' } };
  }
  return { ok: true };
}

// Cursor da reconciliacao oportunista de NF. Vive no processo (nao precisa persistir:
// se reiniciar, recomeca do zero e a varredura continua completa ao longo das cargas).
let _curReconc = 0;

/**
 * COMPLETA AS QUANTIDADES da instrucao do vendedor ANTES de mandar pra IA.
 * O prompt pede "divida igualmente quando nao houver quantidade", mas o modelo nao
 * obedece de forma confiavel e devolve "quanto de cada?" — o vendedor entrou pra
 * resolver, nao pra ser perguntado. Aqui e deterministico:
 *   - "grao 150 e grao 80, se nao tiver manda o mais proximo"  -> 50 do 150 e 50 do 80
 *   - "grao 150 e grao 80, 50 de cada"                          -> 50 do 150 e 50 do 80
 *   - "50 do 150 e 50 do 80" (ja tem quantidades)               -> intocado
 * Devolve a instrucao original + uma linha explicita de quantidades (a IA ainda faz a
 * substituicao/estoque em cima disso). Nunca substitui o texto do vendedor.
 */
function completarQuantidadesInstrucao(instrucao, totalLixas, mult) {
  const txt = String(instrucao || '');
  // graos citados: "grao 150", "grão 80", "g150", "do 150", "de 80"
  // Numero seguido de UNIDADE e dimensao, nao grao: "porta de 80 cm", "disco de 125mm",
  // "80 centimetros", "7 pol", '80"'. Sem isto "de 80" virava grao 80 e a instrucao
  // ganhava "100 do 80" por cima de uma ordem que era por APLICACAO.
  // Fim de unidade com limite UNICODE ((?![\\p{L}\\p{N}])), nao \\b: em "g80 médio" o \\b
  // casa entre "m" e "é" e o "m" viraria metro. Flag u obrigatoria pra \\p{...}.
  // Dimensao composta ("225x275mm", "80 x 210 cm"): os componentes "x N" so contam como
  // dimensao quando a sequencia TERMINA em unidade — "g120 x 50 de cada" (sem unidade)
  // continua sendo grao com quantidade.
  const DIM = '(\\s*(?:x\\s*\\d{1,4}(?:[.,]\\d+)?\\s*)*(?:(?:cm|mm|m|pol|polegadas?|cent[ií]metros?|mil[ií]metros?|metros?)(?![\\p{L}\\p{N}])|"))?';
  const graos = [];
  // (?![.,]\\d) : "12,5 cm" / "12.5 cm" e decimal de medida, nao grao 12
  for (const m of txt.matchAll(new RegExp('(?:gr[aã]o\\s*|\\bg|\\b(?:do|de)\\s+)(\\d{2,4})\\b(?![.,]\\d)' + DIM, 'giu'))) {
    if (m[2]) continue;
    if (!graos.includes(m[1])) graos.push(m[1]);
  }
  // "N de cada" / "N cada" / "N por grao" -> N em cada grao
  const cada = txt.match(/\b(\d{1,3})\s*(?:un|unidades|lixas)?\s*(?:de\s+)?(?:cada|por\s+gr[aã]o)\b/i);
  // Com "N de cada" na frase, numeros soltos de 2-4 digitos sao graos ("20 de cada: 24, 80, 120")
  if (cada) {
    for (const m of txt.matchAll(new RegExp('(?<![.,\\d])(\\d{2,4})\\b(?![.,]\\d)' + DIM, 'giu'))) {
      if (m[2]) continue;   // mesma exclusao de dimensao
      if (m[1] !== cada[1] && !graos.includes(m[1])) graos.push(m[1]);
    }
  }
  if (!graos.length) return { instrucao: txt, inferido: null };
  // ja tem quantidade explicita por grao? "50 do 80", "50 de g80", "50un g80", "50x g80".
  // O CONECTOR e obrigatorio: sem ele, "150" casava como quantidade 1 + grao 50.
  // Ignora o par "80 x 210" quando ele e DIMENSAO (seguido de unidade): sem isso a
  // instrucao "porta de 80 x 210 cm; grao 120 e grao 180" parecia ja ter quantidades e
  // a divisao igual nao era feita.
  const _semDimensoes = txt.replace(new RegExp('\\b\\d{1,4}(?:[.,]\\d+)?\\s*x\\s*\\d{1,4}(?:[.,]\\d+)?\\s*(?:cm|mm|m|pol|polegadas?|cent[ií]metros?|mil[ií]metros?|metros?|")(?![\\p{L}\\p{N}])', 'giu'), ' ');
  const temQtdPorGrao = /\b\d{1,3}\s*(?:un|unidades|lixas)?\s*(?:x\s*|(?:do|de|no)\s+|un\s+)g?\s*(?:gr[aã]o\s*)?\d{2,4}\b/i.test(_semDimensoes);

  let qtds = null, motivo = null;
  if (cada) {
    const n = Number(cada[1]);
    qtds = graos.map(g => ({ grao: g, quantidade: n }));
    motivo = `"${cada[0].trim()}" = ${n} em cada grao citado`;
  } else if (!temQtdPorGrao) {
    // divide igual em multiplos de `mult`, sobra no primeiro citado
    const base = Math.floor(totalLixas / graos.length / mult) * mult;
    let sobra = totalLixas - base * graos.length;
    qtds = graos.map((g, i) => ({ grao: g, quantidade: base + (i === 0 ? sobra : 0) }));
    motivo = `sem quantidade na instrucao: dividido igualmente (${totalLixas} em ${graos.length} graos)`;
  }
  if (!qtds) return { instrucao: txt, inferido: null };

  const linha = qtds.map(q => `${q.quantidade} do ${q.grao}`).join(' e ');
  return {
    instrucao: `${txt}\n\n[QUANTIDADES — ${motivo}]: ${linha}. Aplique a regra de substituicao/estoque da instrucao sobre estas quantidades.`,
    inferido: { quantidades: qtds, motivo, linha }
  };
}

/**
 * REALOCA pelo ESTOQUE, deterministico, depois que a IA respondeu.
 * A IA recebe o estoque e a regra, mas nao obedece de forma confiavel: devolvia
 * "50 do 80" com 20 em estoque, e o operador so descobria no Montar+NF.
 *   - com regra de substituicao na instrucao: o grao fica com o que ha; a sobra vai pro
 *     grao mais proximo (valor) que tenha capacidade; empate -> o de cima; repete ate zerar
 *   - sem regra: devolve a falta pra virar "ambiguo" ANTES do botao aparecer
 * @returns {{ pedido, notas:string[], faltou:null|string }}
 */
function realocarPorEstoque(pedido, graos, temRegra, mult) {
  const cap = {};   // capacidade restante por grao
  for (const g of graos) cap[String(g.grao)] = Math.max(0, Number(g.estoque_lixas) || 0);
  const itens = pedido.map(p => ({ grao: String(p.grao), quantidade: Number(p.quantidade) || 0 }));
  const notas = [];
  // 1) reserva o que cabe em cada grao pedido
  const sobras = [];
  for (const it of itens) {
    const disp = cap[it.grao] != null ? cap[it.grao] : Infinity;   // grao sem info: nao barra
    if (it.quantidade > disp) {
      sobras.push({ de: it.grao, qtd: it.quantidade - disp });
      it.quantidade = disp;
    }
    if (cap[it.grao] != null) cap[it.grao] -= it.quantidade;
  }
  if (!sobras.length) return { pedido: itens, notas, faltou: null };
  if (!temRegra) {
    const txt = sobras.map(s => `g${s.de}: faltam ${s.qtd} (tem ${Number(graos.find(g => String(g.grao) === s.de)?.estoque_lixas) || 0})`).join(' · ');
    return { pedido: itens, notas, faltou: txt };
  }
  // 2) realoca cada sobra pro mais proximo com capacidade (em multiplos de `mult`)
  for (const s of sobras) {
    let resto = s.qtd;
    const alvo = Number(s.de);
    // Mesma regra do modo vendedor: o mais proximo que JA esta no pedido e pulado em favor
    // do proximo disponivel (juntar dois itens num so nao e o que o vendedor pediu); so
    // cai num grao ja presente se nao houver nenhum outro com saldo.
    const jaNoPedido = new Set(itens.filter(i => i.quantidade > 0).map(i => i.grao));
    const candidatos = Object.keys(cap)
      .filter(g => cap[g] >= mult)
      .sort((x, y) => (jaNoPedido.has(x) - jaNoPedido.has(y))
                   || (Math.abs(Number(x) - alvo) - Math.abs(Number(y) - alvo))
                   || (Number(y) - Number(x)));
    for (const g of candidatos) {
      if (resto <= 0) break;
      const pode = Math.floor(Math.min(cap[g], resto) / mult) * mult;
      if (pode <= 0) continue;
      const ja = itens.find(i => i.grao === g);
      if (ja) ja.quantidade += pode; else itens.push({ grao: g, quantidade: pode });
      cap[g] -= pode; resto -= pode;
      notas.push(`g${s.de} so tinha ${s.qtd === resto + pode ? '' : ''}${Number(graos.find(x => String(x.grao) === s.de)?.estoque_lixas) || 0}: ${pode} foram pro g${g} (o mais proximo com saldo)`);
    }
    if (resto > 0) return { pedido: itens, notas, faltou: `nao ha estoque suficiente em nenhum grao pra realocar ${resto} lixas do g${s.de}` };
  }
  return { pedido: itens.filter(i => i.quantidade > 0), notas, faltou: null };
}

function temRegraSubstituicao(txt) {
  return /mais\s+pr[oó]ximo|mais\s+perto|substitu|troca\s+pel|o\s+que\s+tiver|se\s+n[aã]o\s+tiver|completa\s+com\s+o\s+que/i.test(String(txt || ''));
}

// ── Router (interface esperada pelo orquestrador raiz) ───────────────
function routes(readBody) {
  return async function handle(req, res, urlObj) {
    const p = urlObj.pathname;
    const method = req.method;

    // Filtro: só responde rotas do módulo
    if (p !== '/lixas-combinar' && !p.startsWith('/lixas-combinar/')) return false;

    // health
    if (method === 'GET' && p === '/lixas-combinar/health') {
      json(res, 200, {
        ok: true,
        modulo: 'lixas-combinar',
        bling: tokenMgr.getStatus(),
        catalogo_skus: Object.keys(lixasService.listarCatalogo()),
        ts: Date.now()
      });
      return true;
    }

    // catalogo
    if (method === 'GET' && p === '/lixas-combinar/catalogo') {
      json(res, 200, { ok: true, catalogo: lixasService.listarCatalogo() });
      return true;
    }

    // setup (OAuth start)
    if (method === 'GET' && p === '/lixas-combinar/setup') {
      const clientId = process.env.LIXAS_BLING_CLIENT_ID;
      if (!clientId) {
        html(res, 500, '<h1>Erro</h1><p>LIXAS_BLING_CLIENT_ID não configurado no Render.</p>');
        return true;
      }
      const redirect = encodeURIComponent(tokenMgr.getRedirectUri());
      const state = Math.random().toString(36).slice(2, 15);
      const authUrl = `https://www.bling.com.br/Api/v3/oauth/authorize?response_type=code&client_id=${clientId}&state=${state}&redirect_uri=${redirect}`;
      html(res, 200, `
        <!doctype html>
        <html><head><meta charset="utf-8"><title>Setup Lixas A COMBINAR</title></head>
        <body style="font-family:system-ui;max-width:600px;margin:40px auto;padding:20px;">
          <h2>🪨 Setup — Lixas A COMBINAR (Bling)</h2>
          <p>Clique no botão abaixo para autorizar este app no Bling.</p>
          <p>⚠️ Faça login na conta <b>Magazine Girassol</b> antes de clicar.</p>
          <p><a href="${authUrl}" style="display:inline-block;padding:12px 24px;background:#3490dc;color:#fff;text-decoration:none;border-radius:6px;font-weight:600;">Autorizar no Bling</a></p>
          <hr>
          <p style="font-size:13px;color:#666;">Redirect URI configurado: <code>${tokenMgr.getRedirectUri()}</code></p>
        </body></html>
      `);
      return true;
    }

    // oauth callback
    if (method === 'GET' && p === '/lixas-combinar/oauth/callback') {
      const code = urlObj.searchParams.get('code');
      if (!code) {
        html(res, 400, '<h1>Erro</h1><p>Code não recebido na callback.</p>');
        return true;
      }
      try {
        await tokenMgr.trocarCodePorTokens(code);
        html(res, 200, `
          <!doctype html>
          <html><head><meta charset="utf-8"><title>Sucesso</title></head>
          <body style="font-family:system-ui;max-width:600px;margin:40px auto;padding:20px;">
            <h2>✅ Token Bling obtido com sucesso!</h2>
            <p>Pode fechar esta aba.</p>
            <p><strong>Próximos passos:</strong></p>
            <ol>
              <li>Conferir status: <a href="/lixas-combinar/health">/lixas-combinar/health</a></li>
              <li>Testar: <a href="/lixas-combinar/graos/A-COMBINAR-100-lisa-125mm">/lixas-combinar/graos/A-COMBINAR-100-lisa-125mm</a></li>
            </ol>
          </body></html>
        `);
      } catch (e) {
        html(res, 500, `<h1>Erro</h1><pre>${e.message}</pre>`);
      }
      return true;
    }

    // graos/:sku — função principal
    if (method === 'GET' && p.startsWith('/lixas-combinar/graos/')) {
      const sku = decodeURIComponent(p.replace('/lixas-combinar/graos/', ''));
      try {
        const r = await lixasService.getGraosDisponiveisPorSkuACombinar(sku);
        json(res, r.ok ? 200 : 400, r);
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // debug — produto por codigo
    if (method === 'GET' && p.startsWith('/lixas-combinar/debug/produto/')) {
      const codigo = decodeURIComponent(p.replace('/lixas-combinar/debug/produto/', ''));
      try {
        const blingProdutos = require('./blingProdutos');
        const produto = await blingProdutos.buscarProdutoPorCodigo(codigo);
        if (!produto) {
          json(res, 404, { ok: false, erro: 'Produto não encontrado', codigo });
          return true;
        }
        const detalhe = await blingProdutos.buscarProdutoPorId(produto.id);
        json(res, 200, {
          ok: true,
          codigo,
          produto_basico: produto,
          detalhe_completo: detalhe
        });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // ════════════════════════════════════════════════════════════════
    // SESSAO 3: PAINEL PENDENTES
    // ════════════════════════════════════════════════════════════════

    // GET /lixas-combinar/painel → serve o painel.html
    if (method === 'GET' && p === '/lixas-combinar/painel') {
      try {
        const fs = require('fs');
        const path = require('path');
        const htmlContent = fs.readFileSync(path.join(__dirname, 'painel.html'), 'utf8');
        html(res, 200, htmlContent);
      } catch (e) {
        json(res, 500, { ok: false, erro: 'erro lendo painel.html: ' + e.message });
      }
      return true;
    }

    // POST /lixas-combinar/login → JWT login
    if (method === 'POST' && p === '/lixas-combinar/login') {
      try {
        const body = await readBody(req);
        const { usuario, senha } = body || {};
        const auth = require('./auth');

        // 1) Autentica usuario+senha
        const autR = FREIO_LOGIN.entrar(req, auth, usuario, senha);
        if (!autR.ok) { json(res, autR.status, { ok: false, erro: autR.erro }); return true; }

        // 2) Cria sessao e retorna token
        const token = auth.criarSessao(autR.usuario, autR.perfil);
        console.log(`[lixas-combinar LOGIN] ${autR.usuario} (${autR.perfil})`);

        json(res, 200, {
          ok: true,
          token,
          usuario: autR.usuario,
          perfil: autR.perfil
        });
      } catch (e) {
        console.error(`[lixas-combinar LOGIN] erro: ${e.message}`);
        json(res, 400, { ok: false, erro: e.message });
      }
      return true;
    }

    // ── A partir daqui, todas rotas exigem token ────────────────────
    function requerAuth() {
      const auth = require('./auth');
      const token = req.headers['x-session-token'] || '';
      const sess = auth.validarSessao(token);
      return sess ? { ok: true, sessao: sess } : { ok: false };
    }

    // GET /lixas-combinar/api/pendentes → lista vendas pendentes
    if (method === 'GET' && p === '/lixas-combinar/api/pendentes') {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      try {
        const lcp = require('../auto-mensagens/lixasCombinarPendentes');
        if (!lcp.configurado()) {
          json(res, 200, { ok: true, pendentes: [], stats: {}, aviso: 'supabase_nao_configurado' });
          return true;
        }
        const status = urlObj.searchParams.get('status') || null;
        // Janela configuravel (default PAINEL_DIAS = 30). ?dias=90 abre mais.
        const dias = Number(urlObj.searchParams.get('dias')) || PAINEL_DIAS;

        // Busca TODOS uma vez so e filtra em memoria (evita 2 chamadas Supabase)
        // Pagina a janela toda: com limit unico vinham so as 500 MAIS NOVAS
        // (data_venda DESC) e as vendas antigas sumiam dos DOIS bolsoes e dos
        // contadores — inclusive pendentes que precisam de acao. Mesmo tratamento
        // que o cron de envio ja recebeu.
        const PAG = 500;
        let todos = [];
        // Sem teto fixo (ver mesma correcao no cron): com ?dias=90 a janela pode passar
        // de 10 mil linhas e parar na pagina 20 esconderia as mais antigas em silencio.
        const MAX_PAG = 500;
        let truncou = false;
        let _cursor = null;
        for (let pg = 0; pg < MAX_PAG; pg++) {
          const r = await lcp.listarPendentes({ dias, limit: PAG, antesDe: _cursor });
          // Falha de pagina e INDISTINGUIVEL de fim do dataset se virar array vazio —
          // o painel devolveria ok:true com bolsao e contadores parciais, escondendo
          // justamente as vendas antigas que precisam de acao. Melhor erro explicito.
          if (!r.ok || !Array.isArray(r.data)) {
            json(res, 503, { ok: false, erro: 'leitura_incompleta',
              mensagem: `Nao consegui ler a pagina ${pg + 1} das vendas. A lista ficaria incompleta e poderia esconder pedidos pendentes — recarregue em instantes.` });
            return true;
          }
          todos = todos.concat(r.data);
          const _ult = r.data[r.data.length - 1];
          _cursor = _ult ? { data_venda: _ult.data_venda, order_id: _ult.order_id } : null;
          if (r.data.length < PAG) break;
          if (pg === MAX_PAG - 1) truncou = true;
        }
        if (truncou) {
          json(res, 503, { ok: false, erro: 'janela_muito_grande',
            mensagem: `A janela de ${dias} dias tem mais de ${MAX_PAG * PAG} vendas e a lista ficaria incompleta. Use um ?dias= menor.` });
          return true;
        }

        // CURA A NF ANTES DE CLASSIFICAR. Se rodasse depois (como antes), a venda cujo
        // nf_emitida_em acabou de ser preenchido continuaria classificada como pendente
        // NESTA resposta — card fantasma em Pendentes e contadores errados.
        // Confere a NF REAL no Bling pros cards que mostrariam o botao "Emitir/Recuperar
        // NF" mas tem nf_emitida_em vazio (campo desatualizado). Se a nota existe no
        // Bling, cura o campo aqui -> o botao some sozinho. Limitado a 20 checagens pra
        // nao pesar a listagem (so os poucos com campo desatualizado entram nisso).
        try {
          const bp = require('./blingPedidos');
          // ROTACAO: sem isso o loop olhava sempre os MESMOS 20 primeiros (ordem
          // estavel), e uma linha mais antiga cuja NF existe no Bling nunca seria
          // reconciliada — ficaria pra sempre em Pendentes como "SEM NF".
          // O offset gira a cada carga do painel, cobrindo a lista inteira aos poucos.
          const _cands = todos.filter(v =>
            (v.bling_editado_em || v.status === 'processado') && !v.nf_emitida_em && v.bling_pedido_id && !v.processado_manual_em);
          // Cursor que AVANCA por lote, em vez de derivar do relogio: com o painel
          // aberto em cadencia regular (ex.: 1x/dia = 1440 min), o modulo do tempo caia
          // sempre no mesmo ponto e as mesmas 20 linhas seriam checadas pra sempre.
          const _giro = _cands.length > 20 ? (_curReconc % _cands.length) : 0;
          const _ordem = _cands.slice(_giro).concat(_cands.slice(0, _giro));
          let _checados = 0;
          for (const v of _ordem) {
            if (_checados >= 20) break;
            // Conclusao manual e autoritativa e os botoes de NF ja estao escondidos —
            // consultar o Bling aqui gastaria o teto de 20 em linhas resolvidas e
            // atrasaria a cura das que realmente tem NF pendente de reconciliar.
            if (v.processado_manual_em) continue;
            const mostrariaBotaoNF = (v.bling_editado_em || v.status === 'processado') && !v.nf_emitida_em && v.bling_pedido_id;
            if (!mostrariaBotaoNF) continue;
            _checados++;
            try {
              const det = await bp.obterPedidoCompleto(v.bling_pedido_id);
              const nf = (det && det.ok) ? det.pedido?.notaFiscal : null;
              const nfId = (nf && typeof nf === 'object') ? nf.id : nf;
              if (Number(nfId) > 0) {
                const quando = new Date().toISOString();
                const _uCura = await lcp.atualizarVenda(v.order_id, { nf_emitida_em: quando });
                // So reflete na resposta se GRAVOU: senao o botao sumiria desta carga e
                // voltaria na proxima, e o operador acharia que o painel piscou.
                if (_uCura && _uCura.ok && (!Array.isArray(_uCura.data) || _uCura.data.length === 1)) {
                  v.nf_emitida_em = quando;
                } else {
                  console.error(`[lixas-combinar] order ${v.order_id} NF confirmada no Bling mas NAO gravada`);
                }
              }
            } catch (_) { /* checagem falhou: mantem o botao (melhor pecar por mostrar) */ }
          }
          // avanca o cursor pelo tamanho do lote efetivamente checado
          if (_cands.length > 20) _curReconc = (_giro + _checados) % _cands.length;
        } catch (_) { /* sem bp disponivel: segue sem curar */ }

        // Classifica TODAS (o painel trabalha por bolsao, nao por status cru)
        for (const v of todos) {
          const cls = classificarVenda(v);
          v.bolsao = cls.bolsao;
          v.motivo = cls.motivo;
          v.rotulo_bolsao = cls.rotulo;
          v.alerta_efetivo = !!cls.alertaEfetivo;
        }

        // Filtros aceitos:
        //   ?bolsao=pendente|resolvido   (os 2 blocos)
        //   ?motivo=humano|confirmou|... (sub-filtro dentro do bloco)
        //   ?status=...                  (mantido por compatibilidade)
        const bolsao = urlObj.searchParams.get('bolsao') || null;
        const motivo = urlObj.searchParams.get('motivo') || null;

        let pendentes = todos;
        if (bolsao) pendentes = pendentes.filter(v => v.bolsao === bolsao);
        // 'etiqueta' no filtro = etiqueta OU postado (o chip mostra os dois juntos e o
        // contador r_etiqueta soma ambos; filtrar so por 'etiqueta' devolvia menos
        // cards que o numero do proprio chip).
        if (motivo) {
          pendentes = (motivo === 'etiqueta')
            ? pendentes.filter(v => v.motivo === 'etiqueta' || v.motivo === 'postado')
            : pendentes.filter(v => v.motivo === motivo);
        }
        if (!bolsao && !motivo && status) {
          if (status === 'cliente_respondeu') {
            pendentes = pendentes.filter(v => v.status === 'cliente_respondeu' || v.status === 'cliente_confirmou_pedido');
          } else {
            pendentes = pendentes.filter(v => v.status === status);
          }
        }
        // NAO trunca: paginar a fonte e cortar aqui em 200 recriava o mesmo problema
        // (as mais ANTIGAS ficam de fora, e o painel nao tem "carregar mais"), com os
        // contadores contando linhas que ninguem consegue abrir. Devolve o bolsao
        // inteiro; se um dia ficar pesado, o corte volta junto com paginacao na UI.
        const totalBolsao = pendentes.length;



        const stats = {
          total: todos.length,
          aguardando: todos.filter(v => v.status === 'aguardando_resposta').length,
          respondeu: todos.filter(v => v.status === 'cliente_respondeu' || v.status === 'cliente_confirmou_pedido').length,
          atencao: todos.filter(v => v.status === 'precisa_atencao_humano' || v.ia_escalou_humano).length,
          processado: todos.filter(v => v.status === 'processado').length,
          // SESSAO 8 — canceladas no ML. Conta pelo venda_cancelada_em tambem
          // (nao so pelo status) pra pegar registro antigo caso alguem mexa no
          // status na mao depois.
          canceladas: todos.filter(v => v.status === 'venda_cancelada' || v.venda_cancelada_em).length,
          // ── contadores dos 2 bolsoes (o que o painel novo usa) ──
          pendente: todos.filter(v => v.bolsao === 'pendente').length,
          resolvido: todos.filter(v => v.bolsao === 'resolvido').length,
          p_humano:     todos.filter(v => v.motivo === 'humano').length,
          p_confirmou:  todos.filter(v => v.motivo === 'confirmou').length,
          p_respondeu:  todos.filter(v => v.motivo === 'respondeu').length,
          p_aguardando: todos.filter(v => v.motivo === 'aguardando').length,
          r_nf:         todos.filter(v => v.motivo === 'nf').length,
          r_etiqueta:   todos.filter(v => v.motivo === 'etiqueta' || v.motivo === 'postado').length,
          r_cancelada:  todos.filter(v => v.motivo === 'cancelada').length,
          r_processado: todos.filter(v => v.motivo === 'processado').length,
          // alertas = cancelou DEPOIS que a gente ja montou/emitiu. E o numero
          // que importa: cada um desses e pacote que nao pode ser despachado.
          // So os NAO reconhecidos. O texto do alerta fica no card como historico,
          // entao contar por alerta_pos_venda mostraria "(N!)" pra sempre — sinal de
          // pacote que nao pode ser despachado, mesmo depois de tratado.
          // Inclui o alerta DEDUZIDO (alerta_efetivo, marcado na classificacao): sem
          // isso o chip Cancelados nao mostrava "(N!)" pros cancelamentos escritos por
          // fora do cron, mesmo com o card sentado na fila humana.
          alertas: todos.filter(v => (v.alerta_efetivo || v.alerta_pos_venda) && !v.alerta_reconhecido_em).length
        };

        // dias vai na resposta pro painel poder mostrar a janela real no card "Total"
        json(res, 200, { ok: true, dias, total_bolsao: totalBolsao, pendentes, stats });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // GET /lixas-combinar/api/debug-buscar-bling?orderId=XXX&data=YYYY-MM-DD  → busca pedido
    // SEM AUTH - so leitura, util pra diagnostico via navegador direto
    if (method === 'GET' && p === '/lixas-combinar/api/debug-buscar-bling') {
      const orderId = urlObj.searchParams.get('orderId');
      const dataParam = urlObj.searchParams.get('data');
      if (!orderId) { json(res, 400, { ok: false, erro: 'orderId obrigatorio' }); return true; }

      try {
        const bp = require('./blingPedidos');
        // Define janela de busca - se data informada, ±15 dias dela (mais ampla pra debug)
        let dataInicial, dataFinal;
        if (dataParam) {
          const d = new Date(dataParam);
          const iniD = new Date(d); iniD.setDate(iniD.getDate() - 15);
          const fimD = new Date(d); fimD.setDate(fimD.getDate() + 15);
          dataInicial = iniD.toISOString().split('T')[0];
          dataFinal = fimD.toISOString().split('T')[0];
        }

        const r = await bp.buscarPedidoPorOrderId(orderId, dataInicial, dataFinal);
        json(res, 200, {
          orderId_buscado: orderId,
          janela: { dataInicial: dataInicial || '(default -30d)', dataFinal: dataFinal || '(default hoje+1)' },
          resultado: r
        });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // POST /lixas-combinar/api/pendentes/:orderId/marcar-processado
    if (method === 'POST' && p.startsWith('/lixas-combinar/api/pendentes/') && p.endsWith('/marcar-processado')) {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      const orderId = p.replace('/lixas-combinar/api/pendentes/', '').replace('/marcar-processado', '');
      try {
        const lcp = require('../auto-mensagens/lixasCombinarPendentes');
        // Venda cancelada / em quarentena NAO vira "concluida": sobrescrever a
        // quarentena com processado + processado_manual_em a excluiria do cron por
        // DOIS caminhos (status e marcador), a reconferencia de etiqueta nunca
        // aconteceria e o alerta de nao despachar se perderia.
        const vAtualMP = await lcp.buscar(orderId);
        if (!vAtualMP || !vAtualMP.ok || !vAtualMP.data) {
          // Fail closed: sem leitura confiavel nao da pra saber se a venda foi
          // cancelada/quarentenada depois que o card carregou. Gravar assim mesmo
          // sobrescreveria a quarentena e sumiria com o alerta de nao despachar.
          json(res, 503, { ok: false, erro: 'estado_indeterminado',
            mensagem: 'Nao consegui confirmar o estado atual da venda no banco. Tente de novo em instantes.' });
          return true;
        }
        const vMP = vAtualMP.data;
        // Etiqueta ja gerada: marcar manualmente gravaria processado_manual_em, que
        // exclui a venda da repescagem de envio — o shipment congelaria em
        // ready_to_ship e nunca chegaria a shipped/delivered.
        if (vMP.ml_etiqueta_em) {
          json(res, 409, { ok: false, erro: 'etiqueta_ja_gerada',
            mensagem: `Esta venda ja tem etiqueta no ML (${vMP.ml_shipment_status || '?'}) e o sistema acompanha ate a postagem. Nao precisa marcar na mao.` });
          return true;
        }
        if (vMP.venda_cancelada_em || vMP.status === 'venda_cancelada' || vMP.status === 'cancelado' || vMP.status === 'cancelada_quarentena') {
          json(res, 409, { ok: false, erro: 'venda_cancelada',
            mensagem: 'Esta venda esta CANCELADA no Mercado Livre (ou aguardando conferencia da etiqueta). Nao da pra marcar como concluida — se ja houver NF, cancele/estorne no Bling.' });
          return true;
        }
        // Grava a marca de conclusao MANUAL junto: e ela que faz o card virar
        // "resolvido" na classificacao (sem ela, processado sem NF volta pra Pendentes
        // como anomalia — que e o comportamento certo pra quem NAO passou por aqui).
        // Usa o MESMO helper das rotas de escrita: ele checa ENVIO e pedido ao vivo,
        // respeita lease ativo de outro worker e trata o cancelamento com alerta.
        // Sem o ENVIO aqui, o marcador manual (que suprime TODO o polling de shipment)
        // seria gravado por cima de uma etiqueta recem-criada, congelando o rastreio.
        // Sem o LEASE, um worker em curso emitiria a NF e a escrita terminal dele seria
        // rejeitada pelo venda_cancelada_em recem-gravado — nota emitida sem registro.
        const _chkP = await checarMlAntesDeEscrever(orderId, lcp, { nfExterna: true });
        if (!_chkP.ok) { json(res, _chkP.http, _chkP.corpo); return true; }

        // PATCH CONDICIONAL: a leitura acima e o write eram operacoes separadas, entao
        // o cron horario podia gravar cancelada_quarentena no meio e este update
        // sobrescreveria com processado+marcador — e o marcador suprime a repescagem de
        // envio, atrasando o alerta de nao despachar. Os filtros repetem no proprio
        // PATCH o que foi conferido na leitura: se a linha mudou, nao grava.
        const r = await lcp.atualizarVenda(orderId, {
          status: 'processado',
          processado_manual_em: new Date().toISOString()
        }, { somenteSe: `venda_cancelada_em=is.null&ml_etiqueta_em=is.null&status=not.in.(venda_cancelada,cancelado,cancelada_quarentena)&or=(nf_emitindo_em.is.null,nf_emitindo_em.lt.${_leaseLimite()})` });
        if (r.ok && Array.isArray(r.data) && r.data.length === 0) {
          json(res, 409, { ok: false, erro: 'estado_mudou',
            mensagem: 'Nao deu pra marcar agora: ou o estado da venda mudou (cancelamento/etiqueta), ou ha uma emissao de NF em curso neste momento. Aguarde um instante, recarregue o painel e confira.' });
          return true;
        }
        if (!r.ok) { json(res, 500, { ok: false, erro: 'erro_atualizar', data: r.data }); return true; }
        json(res, 200, { ok: true, orderId });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // POST /lixas-combinar/api/pendentes/:orderId/desfazer-conclusao
    //   Limpa processado_manual_em e devolve a venda pra Pendentes. Necessario porque
    //   o marcador bloqueia editar/emitir/recuperar e esconde os botoes — sem esta
    //   rota, um clique errado (ou NF de fora que na verdade falhou) so teria conserto
    //   editando o Supabase na mao. As proprias mensagens de erro mandam desfazer.
    if (method === 'POST' && p.startsWith('/lixas-combinar/api/pendentes/') && p.endsWith('/desfazer-conclusao')) {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      const orderId = p.replace('/lixas-combinar/api/pendentes/', '').replace('/desfazer-conclusao', '');
      try {
        const lcp = require('../auto-mensagens/lixasCombinarPendentes');
        const venda = await lcp.buscar(orderId);
        if (!venda.ok || !venda.data) { json(res, 404, { ok: false, erro: 'venda_nao_encontrada', orderId }); return true; }
        const v = venda.data;
        if (v.nf_emitida_em) {
          json(res, 409, { ok: false, erro: 'nf_registrada',
            mensagem: 'Esta venda tem NF registrada no sistema. Desfazer a conclusao nao apaga a nota — trate no Bling.' });
          return true;
        }
        // Venda CANCELADA: desfazer devolveria a linha pra 'precisa_atencao_humano', que
        // o revisarAtencaoHumana reengaja — e com uma falha transiente na consulta de
        // status (que por desenho segue em frente) daria pra montar e faturar um pedido
        // ja cancelado. O marcador manual nao e o que prende a venda aqui.
        if (v.venda_cancelada_em || v.status === 'venda_cancelada' || v.status === 'cancelado' || v.status === 'cancelada_quarentena') {
          json(res, 409, { ok: false, erro: 'venda_cancelada',
            mensagem: 'Esta venda esta CANCELADA no Mercado Livre. Nao ha o que desfazer aqui — se houver NF emitida por fora, cancele/estorne no Bling.' });
          return true;
        }
        // Volta pro estado acionavel: se o pedido ja estava montado, cai em
        // 'cliente_confirmou_pedido' (falta so emitir); senao volta pra atencao humana.
        const novoStatus = v.bling_editado_em ? 'cliente_confirmou_pedido' : 'precisa_atencao_humano';
        // ESTADO ML AO VIVO antes de REABRIR: este PATCH devolve a venda pra um status
        // acionavel, e dali o revisarAtencaoHumana pode reconduzi-la ate o leitor de
        // mensagens — que falaria com um cliente que acabou de cancelar.
        const _chkD = await checarMlAntesDeEscrever(orderId, lcp);
        if (!_chkD.ok) { json(res, _chkD.http, _chkD.corpo); return true; }

        // PATCH CONDICIONAL, mesmo motivo do marcar-processado: a leitura acima estreita
        // a corrida mas nao fecha. Se o cron gravar cancelamento/quarentena no meio,
        // este update restauraria um status elegivel a re-engajamento — e dai a
        // auto-emissao pode chegar, ja que a consulta de status falha aberta.
        const r = await lcp.atualizarVenda(orderId, { processado_manual_em: null, status: novoStatus },
          // ml_etiqueta_em=is.null: se o poll registrar a etiqueta entre a checagem ao
          // vivo e este PATCH, reabrir devolveria a venda pra Pendentes — e o status
          // humano e classificado ANTES do marcador de etiqueta, entao ela voltaria a
          // ser re-engajavel mesmo ja etiquetada.
          { somenteSe: 'venda_cancelada_em=is.null&nf_emitida_em=is.null&ml_etiqueta_em=is.null&status=not.in.(venda_cancelada,cancelado,cancelada_quarentena)' });
        if (r.ok && Array.isArray(r.data) && r.data.length === 0) {
          json(res, 409, { ok: false, erro: 'estado_mudou',
            mensagem: 'O estado da venda mudou enquanto voce clicava (cancelamento ou NF detectados). Recarregue o painel e confira antes de desfazer.' });
          return true;
        }
        if (!r.ok) { json(res, 500, { ok: false, erro: 'erro_atualizar', data: r.data }); return true; }
        console.log(`[lixas-combinar] conclusao manual DESFEITA por ${sessao.sessao?.usuario || '?'} — order ${orderId} -> ${novoStatus}`);
        json(res, 200, { ok: true, orderId, status: novoStatus });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // POST /lixas-combinar/api/pendentes/:orderId/reconhecer-alerta
    //   Marca que o alerta de "cancelada DEPOIS de montar/emitir" ja foi tratado
    //   (despacho parado, NF cancelada/estornada). Sem isso o card ficava preso em
    //   Pendentes pra sempre, porque nada limpava alerta_pos_venda.
    //   O texto do alerta NAO e apagado — fica no card como historico do que houve.
    if (method === 'POST' && p.startsWith('/lixas-combinar/api/pendentes/') && p.endsWith('/reconhecer-alerta')) {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      const orderId = p.replace('/lixas-combinar/api/pendentes/', '').replace('/reconhecer-alerta', '');
      try {
        const lcp = require('../auto-mensagens/lixasCombinarPendentes');
        const r = await lcp.atualizarVenda(orderId, { alerta_reconhecido_em: new Date().toISOString() });
        if (!r.ok) { json(res, 500, { ok: false, erro: 'erro_atualizar', data: r.data }); return true; }
        console.log(`[lixas-combinar] alerta pos-venda reconhecido por ${sessao.sessao?.usuario || '?'} — order ${orderId}`);
        json(res, 200, { ok: true, orderId });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // POST /lixas-combinar/api/pendentes/:orderId/atualizar-status-ml
    // SESSAO 8 — botao "\uD83D\uDD04 Verificar ML" do card. Pergunta AGORA pro Mercado
    // Livre se essa venda continua paga, sem esperar o cron de :40. Reusa a MESMA
    // rotina do cron no modo 1-venda (opts.orderId), que ignora as travas de
    // idade minima e de repescagem — voce clicou, entao checa na hora.
    if (method === 'POST' && p.startsWith('/lixas-combinar/api/pendentes/') && p.endsWith('/atualizar-status-ml')) {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      const orderId = p.replace('/lixas-combinar/api/pendentes/', '').replace('/atualizar-status-ml', '');
      try {
        // require tardio (dentro do handler): evita ciclo com fluxos.js, que por
        // sua vez requer ../lixas-combinar/blingPedidos. Na hora do clique os dois
        // modulos ja estao carregados.
        const { rotinaChecarCanceladasML } = require('../auto-mensagens/fluxos');
        const r = await rotinaChecarCanceladasML({ orderId });
        if (r.erro) { json(res, 404, { ok: false, erro: r.erro }); return true; }
        const d = (Array.isArray(r.detalhes) && r.detalhes[0]) || {};
        json(res, 200, {
          ok: true,
          orderId,
          ml_status: d.ml_status || null,
          cancelada: !!d.cancelada,
          alerta: d.alerta || null,
          // adiado/aviso: cancelamento CONFIRMADO no ML cuja gravacao foi adiada porque
          // o envio nao pode ser conferido. Sem propagar, o painel diria que a venda ja
          // saiu do fluxo automatico — quando na verdade nada foi gravado e as outras
          // rotinas continuam podendo processa-la.
          adiado: !!d.adiado,
          // quarentena/gravado: o painel escolhe o texto do modal por eles. Sem
          // encaminhar, d.quarentena vinha undefined e TODA quarentena bem-sucedida
          // aparecia como "quarentena FALHOU / continua no fluxo automatico".
          quarentena: !!d.quarentena,
          indeterminado: !!d.indeterminado,
          // etiqueta/shipment: sem propagar, a UI caia no ramo generico "venda ativa"
          // mesmo tendo acabado de detectar etiqueta no ML.
          etiqueta: !!d.etiqueta,
          shipment: d.shipment || null,
          gravado: d.gravado !== false,
          aviso: d.aviso || null,
          erros: r.erros || []
        });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // POST /lixas-combinar/api/pedido/:orderId/ia-instrucao
    //   Body: { instrucao: "manda 20 do 150 e 10 do 180 pra completar" }
    //   A IA rele a conversa do cliente + sua instrucao e devolve o pedido
    //   estruturado (NAO monta ainda). Salva em ia_pedido_estruturado pra o
    //   botao "Pedido OK + Emitir NF" usar. NAO manda nada pro cliente no ML.
    if (method === 'POST' && p.startsWith('/lixas-combinar/api/pedido/') && p.endsWith('/ia-instrucao')) {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      const orderId = p.replace('/lixas-combinar/api/pedido/', '').replace('/ia-instrucao', '');
      try {
        const corpo = await readBody(req);
        let payload;
        if (corpo && typeof corpo === 'object') {
          payload = corpo;                                  // readBody ja devolve objeto parseado (mesmo formato do login)
        } else {
          try { payload = JSON.parse(corpo || '{}'); } catch (_) { payload = {}; }
        }
        if (!payload || typeof payload !== 'object') payload = {};
        const instrucao = String(payload.instrucao || '').trim();
        if (!instrucao) { json(res, 400, { ok: false, erro: 'instrucao_vazia' }); return true; }

        const lcp = require('../auto-mensagens/lixasCombinarPendentes');
        const venda = await lcp.buscar(orderId);
        if (!venda.ok || !venda.data) { json(res, 404, { ok: false, erro: 'venda_nao_encontrada', orderId }); return true; }
        const v = venda.data;

        // graos disponiveis do SKU
        const graosResult = await lixasService.getGraosDisponiveisPorSkuACombinar(v.sku_a_combinar);
        if (!graosResult.ok || !graosResult.graos || graosResult.graos.length === 0) {
          json(res, 500, { ok: false, erro: 'erro_consultar_graos_bling', detalhe: graosResult.erro }); return true;
        }
        // Leva o ESTOQUE junto, nao so o nome: com "g80, g240" a IA tratava grao com 20
        // lixas igual a grao com 500, escolhia, e o Bling recusava no PUT (code 67).
        // Graos zerados nem entram na lista.
        // Graos ZERADOS ficam na lista, marcados "(0 lixas em estoque)": a IA ve que nao
        // tem; se devolver o grao pedido mesmo assim (com regra de substituicao), a
        // validacao estrutural aceita (grao existe) e o realocarPorEstoque move tudo pro
        // mais proximo com saldo.
        const graosDisponiveis = (graosResult.graos_todos || graosResult.graos)
          .map(g => `${g.grao} (${Math.max(0, Number(g.estoque_lixas) || 0)} lixas em estoque)`);
        const unidadesPorPacote = graosResult.unidades_por_pacote || 10;
        const ml = require('../auto-mensagens/mlApi');
        // total REAL = lixas_por_kit x quantidade comprada (multi-kit: 4 kits de 100 = 400)
        let qtdKits = 1;
        try {
          const det = await ml.getOrderDetalhe(orderId);
          const info = ml.extrairSkuACombinar(det);
          if (info && Number(info.quantidade) > 0) qtdKits = Number(info.quantidade);
        } catch (e) {
          console.warn(`[ia-instrucao] order ${orderId} nao li a quantidade do ML — assumindo 1 kit: ${e.message}`);
        }
        const totalLixas = Number(graosResult.lixas_por_kit) * qtdKits;

        // rele a conversa do ML (mesma fonte do automatico)
        let historicoConversa = [];
        try {
          const conv = await ml.consultarConversa({ packId: v.pack_id, orderId, markAsRead: false });
          const sellerId = String(require('../auto-mensagens/mlTokenManager').getUserId() || '');
          historicoConversa = (conv.messages || []).slice(-10).map(m => {
            const fromId = String(m.from?.user_id || m.from_user_id || '');
            return { role: fromId === sellerId ? 'seller' : 'buyer', text: m.text || m.message || '' };
          }).filter(m => m.text);
        } catch (e) {
          console.warn(`[ia-instrucao] nao consegui ler conversa (segue so com a instrucao): ${e.message}`);
        }

        // Modo vendedor: a instrucao e uma ORDEM autoritativa do vendedor (nao mensagem
        // de cliente). O classificador entra em modoVendedor — nunca cai em fora_escopo;
        // a palavra do vendedor prevalece sobre a conversa do cliente (que vira so contexto).
        const ia = require('./iaCliente');
        const _comp = completarQuantidadesInstrucao(instrucao, totalLixas, unidadesPorPacote);
        if (_comp.inferido) console.log(`[ia-instrucao] order ${orderId} quantidades completadas: ${_comp.inferido.linha} (${_comp.inferido.motivo})`);
        const iaResult = await ia.interpretarRespostaCliente({
          mensagemCliente: _comp.instrucao,
          descricaoProduto: graosResult.descricao,
          totalLixas,
          unidadesPorPacote,
          graosDisponiveis,
          historicoConversa,
          modoVendedor: true,
          lixasPorKit: graosResult.lixas_por_kit,
          qtdKits
        });

        if (!iaResult.ok) { json(res, 502, { ok: false, erro: 'ia_falhou', detalhe: iaResult.erro }); return true; }

        // Se a IA entendeu claro, salva o pedido estruturado pra o botao montar usar.
        let salvo = false;
        // ESTOQUE, deterministico, em cima do que a IA devolveu
        let notasEstoque = [];
        if (iaResult.categoria === 'claro' && Array.isArray(iaResult.pedido_estruturado) && iaResult.pedido_estruturado.length > 0) {
          const re = realocarPorEstoque(iaResult.pedido_estruturado, graosResult.graos_todos || graosResult.graos, temRegraSubstituicao(instrucao), unidadesPorPacote);
          if (re.faltou) {
            iaResult.categoria = 'ambiguo';
            iaResult.msg_pra_cliente = `Estoque insuficiente — ${re.faltou}. Diga como redistribuir, ou escreva "se nao tiver, manda o mais proximo" que eu resolvo.`;
            iaResult.interpretacao = (iaResult.interpretacao || '') + ' [barrado pelo estoque]';
          } else if (re.notas.length) {
            iaResult.pedido_estruturado = re.pedido;
            notasEstoque = re.notas;
            iaResult.interpretacao = ((iaResult.interpretacao || '') + ' | ' + re.notas.join('; ')).slice(0, 300);
            console.log(`[ia-instrucao] order ${orderId} realocado pelo estoque: ${re.notas.join('; ')}`);
          }
        }

        let motivoNaoSalvo = null;
        if (iaResult.categoria === 'claro' && Array.isArray(iaResult.pedido_estruturado) && iaResult.pedido_estruturado.length > 0) {
          const _uIa = await lcp.atualizarVenda(orderId, {
            ia_categoria: 'claro',
            ia_confianca: iaResult.confianca,
            ia_interpretacao: (iaResult.interpretacao || '').slice(0, 300),
            ia_pedido_estruturado: JSON.stringify(iaResult.pedido_estruturado),
            ia_processado_em: new Date().toISOString()
          });
          // So e "pronto pra montar" se o pedido FICOU no banco: o Montar+NF le o
          // ia_pedido_estruturado de la. Marcar pronto com a gravacao falha mostrava o
          // botao, e o clique montava um pedido vazio.
          salvo = !!(_uIa && _uIa.ok && (!Array.isArray(_uIa.data) || _uIa.data.length === 1));
          if (!salvo) {
            motivoNaoSalvo = (_uIa && (_uIa.causa || _uIa.motivo)) || 'gravacao recusada';
            console.error(`[lixas-combinar ia-instrucao] order ${orderId} interpretacao clara mas NAO gravada: ${motivoNaoSalvo}`);
          }
        }

        json(res, 200, {
          ok: true,
          categoria: iaResult.categoria,
          confianca: iaResult.confianca,
          interpretacao: iaResult.interpretacao || '',
          pedido_estruturado: iaResult.pedido_estruturado || null,
          msg_ia: iaResult.msg_pra_cliente || null,
          pronto_pra_montar: salvo,
          motivo_nao_salvo: motivoNaoSalvo,
          quantidades_inferidas: _comp.inferido ? _comp.inferido.linha : null,
          realocado_por_estoque: notasEstoque.length ? notasEstoque : null,
          total_interpretado: Array.isArray(iaResult.pedido_estruturado)
            ? iaResult.pedido_estruturado.reduce((s, g) => s + (Number(g.quantidade) || 0), 0)
            : null
        });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // POST /lixas-combinar/api/pedido/:orderId/substituir-preview
    //   Lê o pedido LITERAL do cliente (ultima_resposta_cliente, ou body.texto se o
    //   admin quiser sobrescrever), troca grãos SEM estoque pelo mais próximo DISPONÍVEL
    //   (motor determinístico, sem IA), funde repetidos e valida o total.
    //   NÃO monta no Bling, NÃO emite NF. Só devolve o preview + as trocas.
    if (method === 'POST' && p.startsWith('/lixas-combinar/api/pedido/') && p.endsWith('/substituir-preview')) {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      const orderId = p.replace('/lixas-combinar/api/pedido/', '').replace('/substituir-preview', '');
      try {
        const lcp = require('../auto-mensagens/lixasCombinarPendentes');
        const venda = await lcp.buscar(orderId);
        if (!venda.ok || !venda.data) { json(res, 404, { ok: false, erro: 'venda_nao_encontrada', orderId }); return true; }
        const v = venda.data;

        // Body opcional: admin pode mandar { texto } pra sobrescrever (palavra do vendedor vale)
        const corpo = await readBody(req);
        let payload;
        if (corpo && typeof corpo === 'object') { payload = corpo; }
        else { try { payload = JSON.parse(corpo || '{}'); } catch (_) { payload = {}; } }
        if (!payload || typeof payload !== 'object') payload = {};

        const textoCliente = String(payload.texto || v.ultima_resposta_cliente || '').trim();

        const sub = require('./substituicao');
        const parsed = sub.parsePedidoLiteral(textoCliente);
        if (!parsed.ok) {
          json(res, 422, { ok: false, erro: 'nao_consegui_ler_pedido', texto: textoCliente, motivo: parsed.motivo });
          return true;
        }

        const graosResult = await lixasService.getGraosDisponiveisPorSkuACombinar(v.sku_a_combinar);
        if (!graosResult.ok || !Array.isArray(graosResult.graos) || graosResult.graos.length === 0) {
          json(res, 500, { ok: false, erro: 'erro_consultar_graos_bling', detalhe: graosResult.erro });
          return true;
        }

        const resolvido = sub.resolverPedidoComSubstituicao(
          parsed.itens,
          graosResult.graos,
          graosResult.lixas_por_kit,
          graosResult.unidades_por_pacote || 10
        );

        json(res, 200, {
          ok: resolvido.ok,
          pedidoCliente: parsed.itens,
          trocas: resolvido.trocas,
          pedidoFinal: resolvido.pedidoFinal,
          total: resolvido.total,
          totalEsperado: resolvido.totalEsperado,
          multiplosOk: resolvido.multiplosOk,
          avisos: resolvido.avisos,
          msgCliente: sub.montarMsgSubstituicao(resolvido.trocas, resolvido.pedidoFinal, resolvido.total),
          graosDisponiveis: graosResult.graos.map(g => ({ grao: g.grao, estoque: g.estoque_pacotes }))
        });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message, stack: e.stack });
      }
      return true;
    }

    // POST /lixas-combinar/api/pedido/:orderId/avisar-substituicao
    //   Manda a mensagem de FECHAMENTO pro cliente avisando a substituição feita.
    //   Body: { msg } — o texto que o admin viu/aprovou no preview.
    //   Usa enviarMensagemDireta (conversa já iniciada); fallback action_guide OTHER.
    if (method === 'POST' && p.startsWith('/lixas-combinar/api/pedido/') && p.endsWith('/avisar-substituicao')) {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      const orderId = p.replace('/lixas-combinar/api/pedido/', '').replace('/avisar-substituicao', '');
      try {
        const lcp = require('../auto-mensagens/lixasCombinarPendentes');
        const venda = await lcp.buscar(orderId);
        if (!venda.ok || !venda.data) { json(res, 404, { ok: false, erro: 'venda_nao_encontrada', orderId }); return true; }
        const v = venda.data;

        const corpo = await readBody(req);
        let payload;
        if (corpo && typeof corpo === 'object') { payload = corpo; }
        else { try { payload = JSON.parse(corpo || '{}'); } catch (_) { payload = {}; } }
        if (!payload || typeof payload !== 'object') payload = {};

        const texto = String(payload.msg || '').trim();
        if (!texto) { json(res, 400, { ok: false, erro: 'msg_vazia' }); return true; }
        if (texto.length > 350) { json(res, 400, { ok: false, erro: 'msg_muito_longa', tamanho: texto.length }); return true; }

        const ml = require('../auto-mensagens/mlApi');
        // enviarMensagemDireta precisa do buyerId — pega do detalhe do pedido
        let buyerId = null;
        try { const od = await ml.getOrderDetalhe(orderId); buyerId = od?.buyer?.id || null; } catch (_) {}

        let r = buyerId
          ? await ml.enviarMensagemDireta({ packId: v.pack_id, orderId, buyerId, texto })
          : { ok: false, erro: 'sem_buyerId' };

        if (!r || !r.ok) {
          // fallback: conversa virgem / falha na direta → action_guide OTHER
          const r2 = await ml.enviarMensagem({ packId: v.pack_id, orderId, buyerId, texto });
          if (r2 && r2.ok) {
            json(res, 200, { ok: true, via: 'action_guide', message_id: r2.message_id, moderation_status: r2.moderation_status });
          } else {
            json(res, 502, { ok: false, erro: 'falha_envio_ml', direta: r, action_guide: r2 });
          }
          return true;
        }
        json(res, 200, { ok: true, via: 'direta', message_id: r.message_id, moderation_status: r.moderation_status });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message, stack: e.stack });
      }
      return true;
    }

    // POST /lixas-combinar/api/pedido/:orderId/editar-bling  → edita pedido Bling
    //   Body: { graos: [{grao:"24", quantidade:20}, ...], dryRun?: true }
    //   Aceita query ?dryRun=1 pra so previsualizar sem enviar
    if (method === 'POST' && p.startsWith('/lixas-combinar/api/pedido/') && p.endsWith('/editar-bling')) {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      const orderId = p.replace('/lixas-combinar/api/pedido/', '').replace('/editar-bling', '');
      try {
        const corpo = await readBody(req);
        let payload;
        if (corpo && typeof corpo === 'object') {
          payload = corpo;                                  // readBody ja devolve objeto parseado (mesmo formato do login)
        } else {
          try { payload = JSON.parse(corpo || '{}'); } catch (_) { payload = {}; }
        }
        if (!payload || typeof payload !== 'object') payload = {};

        const dryRun = urlObj.searchParams.get('dryRun') === '1' || !!payload.dryRun;
        const lcp = require('../auto-mensagens/lixasCombinarPendentes');
        const venda = await lcp.buscar(orderId);

        if (!venda.ok || !venda.data) {
          json(res, 404, { ok: false, erro: 'venda_nao_encontrada', orderId });
          return true;
        }

        const v = venda.data;
        // Venda CANCELADA (ou em quarentena, cancelamento ja confirmado no ML): montar
        // ou faturar aqui gera pedido/NF de algo que o cliente cancelou.
        if (v.venda_cancelada_em || v.status === 'venda_cancelada' || v.status === 'cancelado' || v.status === 'cancelada_quarentena') {
          json(res, 409, { ok: false, erro: 'venda_cancelada',
            mensagem: 'Esta venda esta CANCELADA no Mercado Livre. Nao da pra montar nem emitir NF. Se ja houver nota, cancele/estorne no Bling.' });
          return true;
        }
        // Etiqueta ja gerada/postada: montar ou faturar agora mexeria num pedido que
        // ja saiu (ou esta pronto pra sair) — mesmo criterio da Guarda 1.6 do fluxo.
        if (v.ml_etiqueta_em) {
          json(res, 409, { ok: false, erro: 'etiqueta_ja_gerada',
            mensagem: `Esta venda ja tem etiqueta no ML (${v.ml_shipment_status || '?'}). Nao da pra montar nem emitir NF por aqui — se faltar nota, resolva no Bling.` });
          return true;
        }
        // Conclusao manual = NF emitida POR FORA. Editar aqui reescreveria os itens de
        // um pedido ja faturado. Preview (dryRun) segue liberado: nao escreve nada.
        if (v.processado_manual_em && !dryRun) {
          json(res, 409, { ok: false, erro: 'conclusao_manual',
            mensagem: 'Esta venda foi concluida na mao (NF provavelmente emitida por fora do painel). Editar o pedido agora mexeria num pedido ja faturado. Se a nota NAO saiu, desfaca a conclusao manual antes.' });
          return true;
        }
        let graosEscolhidos = payload.graos;

        // Se nao veio body, tenta usar o pedido_estruturado que IA salvou
        if (!Array.isArray(graosEscolhidos) || graosEscolhidos.length === 0) {
          if (v.ia_pedido_estruturado) {
            try {
              graosEscolhidos = JSON.parse(v.ia_pedido_estruturado);
            } catch (_) {
              json(res, 400, { ok: false, erro: 'ia_pedido_estruturado invalido na tabela' });
              return true;
            }
          } else {
            json(res, 400, { ok: false, erro: 'precisa fornecer graos no body OU venda precisa ter ia_pedido_estruturado' });
            return true;
          }
        }

        // Consulta graos disponiveis no Bling
        const lixasService = require('./lixasService');
        const graosResult = await lixasService.getGraosDisponiveisPorSkuACombinar(v.sku_a_combinar);
        if (!graosResult.ok) {
          json(res, 500, { ok: false, erro: 'erro_consultar_graos_bling', detalhe: graosResult.erro });
          return true;
        }

        // Edita pedido
        const bp = require('./blingPedidos');
        // Extrai data da venda (formato YYYY-MM-DD) do timestamp
        let dataVenda = null;
        if (v.data_venda) {
          dataVenda = String(v.data_venda).split('T')[0];
        }
        // IMPORTANTE: Bling armazena pack_id em numeroLoja (nao order_id).
        // Se a venda tem pack_id, usa ele pra buscar no Bling. Fallback pro order_id.
        const idBuscaBling = v.pack_id || orderId;
        console.log(`[lixas-combinar editar-bling] buscando Bling com numeroLoja=${idBuscaBling} (pack_id=${v.pack_id || 'null'}, order_id=${orderId})`);

        // RESERVA (so na edicao REAL): as guardas acima usam o snapshot lido no inicio,
        // e entre ele e esta chamada o polling pode registrar etiqueta ou o cron um
        // cancelamento — e a edicao reescreve os itens no Bling, o que nao se desfaz.
        // Mesma reserva compartilhada dos caminhos automatico e de recuperacao.
        let _resEd = null;
        if (!dryRun) {
          // ESTADO ML AO VIVO antes de reservar (helper compartilhado com /emitir-nf):
          // checa ENVIO antes do cancelamento, pra que uma venda cancelada COM etiqueta
          // registre o alerta de nao despachar antes do venda_cancelada_em fechar a linha.
          const _chk = await checarMlAntesDeEscrever(orderId, lcp);
          if (!_chk.ok) { json(res, _chk.http, _chk.corpo); return true; }

          _resEd = await lcp.reservarEmissao(orderId);
          if (!_resEd.ok) {
            const zeroEd = _resEd.motivo === 'estado_mudou';
            json(res, zeroEd ? 409 : 503, { ok: false, erro: zeroEd ? 'estado_mudou' : 'reserva_falhou',
              mensagem: zeroEd
                ? 'O estado da venda mudou agora (cancelamento, etiqueta ou NF detectados). NADA foi alterado no Bling. Recarregue o painel.'
                : 'Nao consegui reservar a venda com seguranca. NADA foi alterado. Rode o SQL de setup e tente de novo.' });
            return true;
          }
        }

        // RECHECA COM O LEASE NA MAO: mesma janela que o /emitir-nf e o /recuperar-nf
        // ja fecham. Com a reserva ativa o cron de cancelamento adia sua gravacao, entao
        // os marcadores em cache nao mudam mais — so o ML revela o que surgiu durante a
        // aquisicao do lease.
        if (_resEd) {
          const _rcEd = await lcp.recheckAposReserva(orderId, _resEd.token);
          if (!_rcEd.ok) {
            if (_rcEd.motivo === 'estado_indeterminado' || _rcEd.motivo === 'estado_nao_gravado') {
              await lcp.liberarEmissao(orderId, _resEd.token);
              json(res, 503, { ok: false, erro: _rcEd.motivo, etapa: 'recheca', mensagem: _rcEd.mensagem });
              return true;
            }
            json(res, 409, { ok: false, erro: _rcEd.motivo, etapa: 'recheca', mensagem: _rcEd.mensagem });
            return true;
          }
        }

        // RENOVA a posse imediatamente antes da escrita irreversivel.
        if (_resEd && !(await lcp.renovarEmissao(orderId, _resEd.token))) {
          json(res, 409, { ok: false, erro: 'lease_perdido',
            mensagem: 'Outro processo assumiu esta venda enquanto eu preparava a montagem. NADA foi alterado. Recarregue o painel.' });
          return true;
        }
        let r;
        try {
          r = await bp.editarPedidoComGraos({
          orderId: idBuscaBling,
          graosEscolhidos,
          graosDisponiveis: graosResult.graos,
          unidadesPorPacote: graosResult.unidades_por_pacote,
          descricaoBase: graosResult.descricao,
          dataVenda,
          skuACombinar: v.sku_a_combinar || null,
          graosDaFamilia: graosResult.graos_todos, trocaManual: true,   // gente clicando: pode trocar o grao ja montado
          dryRun
          });
        } catch (eEd) {
          if (_resEd) await lcp.liberarEmissao(orderId, _resEd.token);
          throw eEd;
        }

        if (!r.ok) {
          if (_resEd) await lcp.liberarEmissao(orderId, _resEd.token);
          // Atualiza tabela com erro
          await lcp.atualizarVenda(orderId, {
            bling_erro: `${r.etapa}: ${r.erro || JSON.stringify(r).slice(0,200)}`.slice(0, 500)
          });
          json(res, 500, { ok: false, ...r });
          return true;
        }

        // Sucesso (ou dryRun)
        // IMPORTANTE: montar NAO fecha o pedido. So gravamos que foi editado no Bling.
        // O status 'processado' so e setado quando a NF for REALMENTE emitida (rota emitir-nf).
        // Assim o card continua na lista de pendentes com o botao "Emitir NF" visivel.
        if (!dryRun) {
          // Grava o resultado e libera o lease na MESMA escrita (so se ainda for nosso).
          const _pEd = await lcp.atualizarVenda(orderId, {
            bling_pedido_id: String(r.pedidoId),
            bling_editado_em: new Date().toISOString(),
            bling_erro: null,
            nf_emitindo_em: null, nf_emitindo_por: null
          }, _resEd ? lcp.fecharLease(_resEd.token) : undefined);
          // O pedido JA foi reescrito no Bling. Sem registro, o fluxo composto falha ao
          // emitir logo em seguida e o painel oferece editar de novo — com o lease preso.
          if (!_pEd.ok || (Array.isArray(_pEd.data) && _pEd.data.length !== 1)) {
            // A edicao acabou; sem liberar, o lease bloquearia cancelamento e novas
            // tentativas por ate 10 min. Nao ha finally nesta rota.
            if (_resEd) await lcp.liberarEmissao(orderId, _resEd.token);
            console.error(`[lixas-combinar editar-bling] order ${orderId} 🚨 pedido ${r.pedidoId} EDITADO mas NAO gravado`);
            json(res, 207, { ok: false, erro: 'edicao_sem_registro', pedidoId: r.pedidoId,
              mensagem: `O pedido ${r.pedidoId} FOI montado no Bling, mas nao consegui registrar isso no painel. NAO monte de novo — confira no Bling e use o Verificar ML pra reconciliar.` });
            return true;
          }
        }

        json(res, 200, { ok: true, ...r });
      } catch (e) {
        console.error('[lixas-combinar editar-bling]', e);
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // POST /lixas-combinar/api/pedido/:orderId/emitir-nf  → gera NF-e do pedido
    // Pode ser chamado manualmente (botao painel) ou automaticamente apos edicao OK
    if (method === 'POST' && p.startsWith('/lixas-combinar/api/pedido/') && p.endsWith('/emitir-nf')) {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      const orderId = p.replace('/lixas-combinar/api/pedido/', '').replace('/emitir-nf', '');
      try {
        const lcp = require('../auto-mensagens/lixasCombinarPendentes');
        const venda = await lcp.buscar(orderId);
        if (!venda.ok || !venda.data) {
          json(res, 404, { ok: false, erro: 'venda_nao_encontrada', orderId });
          return true;
        }

        const v = venda.data;
        // Venda CANCELADA (ou em quarentena, cancelamento ja confirmado no ML): montar
        // ou faturar aqui gera pedido/NF de algo que o cliente cancelou.
        if (v.venda_cancelada_em || v.status === 'venda_cancelada' || v.status === 'cancelado' || v.status === 'cancelada_quarentena') {
          json(res, 409, { ok: false, erro: 'venda_cancelada',
            mensagem: 'Esta venda esta CANCELADA no Mercado Livre. Nao da pra montar nem emitir NF. Se ja houver nota, cancele/estorne no Bling.' });
          return true;
        }
        // Etiqueta ja gerada/postada: montar ou faturar agora mexeria num pedido que
        // ja saiu (ou esta pronto pra sair) — mesmo criterio da Guarda 1.6 do fluxo.
        if (v.ml_etiqueta_em) {
          json(res, 409, { ok: false, erro: 'etiqueta_ja_gerada',
            mensagem: `Esta venda ja tem etiqueta no ML (${v.ml_shipment_status || '?'}). Nao da pra montar nem emitir NF por aqui — se faltar nota, resolva no Bling.` });
          return true;
        }
        if (v.processado_manual_em) {
          json(res, 409, { ok: false, erro: 'conclusao_manual',
            mensagem: 'Esta venda foi concluida na mao (NF provavelmente emitida por fora do painel). Emitir aqui criaria uma segunda NF.' });
          return true;
        }
        if (!v.bling_pedido_id) {
          json(res, 400, {
            ok: false,
            erro: 'pedido_bling_nao_identificado',
            mensagem: 'Edite o pedido no Bling primeiro (botao Editar Bling) - precisamos do bling_pedido_id salvo.'
          });
          return true;
        }

        const bp = require('./blingPedidos');

        // RESERVA a linha antes da operacao IRREVERSIVEL. Checar e depois emitir sao
        // duas coisas: o cron podia gravar venda_cancelada entre a guarda acima e o
        // gerarNFe, e a nota saia mesmo assim. Este PATCH condicional so passa se a
        // venda continua viva NESTE instante — e como o cron usa o mesmo campo pra
        // gravar o cancelamento, um dos dois perde a corrida no proprio Postgres.
        // Mesma checagem ao vivo do /editar-bling: o pedido pode ter sido montado ha
        // horas, e cancelamento/etiqueta surgidos depois do ultimo poll deixariam os
        // marcadores nulos — a reserva passaria e a nota sairia mesmo assim.
        const _chkNf = await checarMlAntesDeEscrever(orderId, lcp);
        if (!_chkNf.ok) { json(res, _chkNf.http, _chkNf.corpo); return true; }

        const reserva = await lcp.reservarEmissao(orderId);
        // FAIL CLOSED: so segue com reserva CONFIRMADA (ok + exatamente 1 linha). Com
        // {ok:false} — falha transiente do Supabase, ou coluna nf_emitindo_em ainda nao
        // migrada — a rota emitia sem reserva nenhuma, ou seja, sem a serializacao que
        // este bloco existe pra garantir.
        if (!reserva.ok) {
          const zero = reserva.motivo === 'estado_mudou';
          json(res, zero ? 409 : 503, { ok: false, erro: zero ? 'estado_mudou' : 'reserva_falhou',
            mensagem: zero
              ? 'O estado da venda mudou agora (cancelamento ou NF detectados). Nada foi emitido. Recarregue o painel e confira.'
              : 'Nao consegui reservar a venda pra emitir com seguranca (banco indisponivel ou coluna nf_emitindo_em nao migrada). NADA foi emitido. Rode o SQL de setup e tente de novo.' });
          return true;
        }

        // RECHECA APOS A RESERVA: com o lease ativo o cron de cancelamento ADIA sua
        // gravacao, entao os marcadores locais congelam e nenhum predicado pararia este
        // worker. Cancelamento ou etiqueta surgidos entre a checagem inicial e a reserva
        // so aparecem perguntando ao ML de novo — mesmo padrao do recuperar-nf e da escada.
        {
          // helper compartilhado (mesma logica dos outros caminhos)
          const _rc2 = await lcp.recheckAposReserva(orderId, reserva.token);
          if (!_rc2.ok) {
            if (_rc2.motivo === 'estado_indeterminado' || _rc2.motivo === 'estado_nao_gravado') {
              await lcp.liberarEmissao(orderId, reserva.token);
              
              json(res, 503, { ok: false, erro: _rc2.motivo, etapa: 'recheca', mensagem: _rc2.mensagem });
              return true;
            }
            
            json(res, 409, { ok: false, erro: _rc2.motivo, etapa: 'recheca', mensagem: _rc2.mensagem });
            return true;
          }
        }

        console.log(`[lixas-combinar emitir-nf] orderId=${orderId} pedidoBling=${v.bling_pedido_id}`);
        // Excecao do gerarNFe (rede rejeitada, etc) pulava direto pro catch externo e
        // deixava o lease preso ate vencer, bloqueando cancelamento e novas tentativas
        // sem ninguem em curso. Libera aqui e repropaga.
        if (!(await lcp.renovarEmissao(orderId, reserva.token))) {
          json(res, 409, { ok: false, erro: 'lease_perdido',
            mensagem: 'Outro processo assumiu esta venda. NENHUMA nota foi emitida. Recarregue o painel.' });
          return true;
        }
        let r;
        try {
          r = await bp.gerarNFe(v.bling_pedido_id);
        } catch (eNf) {
          await lcp.liberarEmissao(orderId, reserva.token);
          throw eNf;
        }

        if (!r.ok) {
          // NAO solta o lease ainda: o code 74 abaixo e um desfecho TERMINAL (a NF ja
          // existe) e precisa gravar nf_emitida_em/status na MESMA escrita que libera a
          // reserva. Soltar antes abriria uma janela pro cron gravar cancelamento e o
          // ramo do 74 sobrescrever com 'processado' + confirmacao pro cliente.
          // Bling code 74 = "Esta venda possui nota fiscal referenciada" → a NF JA EXISTE
          // (saiu por fora do painel: emissao direta no Bling, F3, etc). Trata como
          // JA-EMITIDA (idempotente): grava nf_emitida_em pra o botao sumir, em vez de
          // mostrar erro ou tentar emitir de novo (o Bling nunca deixaria duplicar mesmo).
          const campos = (r.detalhe && r.detalhe.error && r.detalhe.error.fields) || [];
          const jaTemNF = Array.isArray(campos) && campos.some(f =>
            Number(f.code) === 74 || /nota fiscal referenciada/i.test(String(f.msg || ''))
          );
          if (jaTemNF) {
            const p74 = await lcp.atualizarVenda(orderId, {
              nf_emitida_em: new Date().toISOString(),
              nf_erro: null,
              nf_emitindo_em: null, nf_emitindo_por: null,   // lease liberado com o terminal
              status: 'processado'
            }, lcp.fecharLease(reserva.token));
            if (!p74.ok || (Array.isArray(p74.data) && p74.data.length !== 1)) {
              // A NF ja existe e nada mais esta em curso: segurar o lease so faria
              // cancelamento e reconciliacao adiarem a toa. O predicado de token
              // preserva a reserva de um worker mais novo, se houver.
              await lcp.liberarEmissao(orderId, reserva.token);
              console.error(`[lixas-combinar emitir-nf] order ${orderId} 🚨 code 74 (NF ja existe) mas NAO gravei no banco`);
              json(res, 207, { ok: false, emitida: true, erro: 'nf_existente_sem_registro',
                mensagem: 'Esta venda JA POSSUI NF no Bling, mas nao consegui registrar isso no painel. Use o Verificar ML pra reconciliar.' });
              return true;
            }
            console.log(`[lixas-combinar emitir-nf] orderId=${orderId} JA possuia NF referenciada (code 74) — marcado como emitida`);
            const confJa = await enviarConfirmacaoPedido(v, orderId);
            json(res, 200, { ok: true, jaEmitida: true, mensagem: 'Esta venda ja possui NF-e referenciada no Bling. Registrado como emitida.', confirmacao_cliente: confJa });
            return true;
          }
          const _pErr = await lcp.atualizarVenda(orderId, {
            nf_erro: `${r.status || ''}: ${r.erro || JSON.stringify(r.detalhe || {}).slice(0,200)}`.slice(0,500),
            nf_emitindo_em: null, nf_emitindo_por: null   // falha nao-terminal: libera agora
          }, lcp.fecharLease(reserva.token));
          // Se o PATCH nao gravou, o lease continua ativo e bloquearia cancelamento e
          // novas tentativas por ate 10 min sem nada em curso — libera explicitamente.
          if (!_pErr || !_pErr.ok || (Array.isArray(_pErr.data) && _pErr.data.length !== 1)) {
            await lcp.liberarEmissao(orderId, reserva.token);
          }
          json(res, 200, { ok: false, ...r });
          return true;
        }

        // Sucesso - grava na Supabase. NF emitida = pedido REALMENTE concluido.
        // A NF JA SAIU (irreversivel). Se este PATCH falhar, o painel nao sabe da nota
        // e o lease fica preso ate vencer — entao a resposta precisa dizer isso em vez
        // de fingir sucesso, e a confirmacao ao cliente nao pode sair sobre um estado
        // que nao foi registrado.
        // fecharLease(token): se o lease venceu e outro worker assumiu, este write nao
        // pode limpar a reserva dele nem carimbar por cima.
        const persist = await lcp.atualizarVenda(orderId, {
          nf_emitida_em: new Date().toISOString(),
          nf_id: r.nfeId,
          nf_numero: r.numero,
          nf_serie: r.serie,
          nf_chave: r.chave || null,
          nf_erro: null,
          nf_emitindo_em: null, nf_emitindo_por: null,   // reserva liberada
          status: 'processado'
        }, lcp.fecharLease(reserva.token));
        if (!persist.ok || (Array.isArray(persist.data) && persist.data.length !== 1)) {
          // A NF ja saiu e nada mais esta em curso. Segurar o lease adiaria o registro
          // de cancelamento e a reconciliacao justo quando ha uma nota irreversivel
          // emitida sem registro — o pior momento pra ficar bloqueado.
          await lcp.liberarEmissao(orderId, reserva.token);
          console.error(`[lixas-combinar emitir-nf] order ${orderId} 🚨 NF ${r.numero || '?'} EMITIDA mas NAO gravada no banco`);
          json(res, 207, { ok: false, emitida: true, erro: 'nf_emitida_sem_registro', nfNumero: r.numero, nfSerie: r.serie,
            mensagem: `A NF ${r.numero || '?'} FOI EMITIDA no Bling, mas nao consegui registrar isso no painel. NAO emita de novo — confira no Bling e use o Verificar ML pra reconciliar.` });
          return true;
        }

        const conf = await enviarConfirmacaoPedido(v, orderId);
        json(res, 200, { ok: true, ...r, confirmacao_cliente: conf });
      } catch (e) {
        console.error('[lixas-combinar emitir-nf]', e);
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // ════════════════════════════════════════════════════════════════
    // POST /lixas-combinar/api/pedido/:orderId/confirmar-cliente
    //   Reenvia (ou envia) ao cliente a confirmacao do pedido — usado pelo botao
    //   "Confirmar cliente" do painel, pros casos ja processados onde nao ha mais
    //   botao de NF. Reusa o mesmo helper da emissao (so dispara em pedido claro,
    //   idempotente, best-effort).
    if (method === 'POST' && p.startsWith('/lixas-combinar/api/pedido/') && p.endsWith('/confirmar-cliente')) {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      const orderId = p.replace('/lixas-combinar/api/pedido/', '').replace('/confirmar-cliente', '');
      try {
        const lcp = require('../auto-mensagens/lixasCombinarPendentes');
        const venda = await lcp.buscar(orderId);
        if (!venda.ok || !venda.data) { json(res, 404, { ok: false, erro: 'venda_nao_encontrada', orderId }); return true; }
        // Venda cancelada: mandar "pedido confirmado, sera postado em breve" pro cliente
        // que acabou de cancelar e o oposto do que a situacao pede — e quem esta no card
        // esta justamente tratando o alerta de NAO despachar.
        {
          const vc = venda.data;
          if (vc.venda_cancelada_em || vc.status === 'venda_cancelada' || vc.status === 'cancelado' || vc.status === 'cancelada_quarentena') {
            json(res, 409, { ok: false, erro: 'venda_cancelada',
              mensagem: 'Esta venda esta CANCELADA no Mercado Livre. Nao da pra mandar confirmacao de pedido pro cliente.' });
            return true;
          }
        }

        // Status AO VIVO antes de falar com a cliente: os marcadores locais podem ter
        // ate 1h, e mandar "pedido confirmado, sera postado" pra quem acabou de
        // cancelar e o pior desfecho possivel desta rota.
        try {
          const mlC = require('../auto-mensagens/mlApi');
          const stC = await mlC.getOrderStatusResumo(String(orderId));
          if (!stC || !stC.ok) {
            json(res, 503, { ok: false, erro: 'estado_indeterminado',
              mensagem: 'Nao consegui confirmar no Mercado Livre se a venda continua ativa. NADA foi enviado a cliente.' });
            return true;
          }
          if (stC.cancelada) {
            // Respeita lease ativo: com um worker dentro do gerarNFe, gravar o
            // cancelamento aqui faria a escrita terminal dele ser rejeitada — NF
            // emitida sem registro.
            const _limC = new Date(Date.now() - (Number(process.env.LIXAS_NF_LEASE_MIN) || 10) * 60 * 1000).toISOString();
            const _uC = await lcp.atualizarVenda(orderId, {
              status: 'venda_cancelada', ml_status: stC.status,
              ml_status_atualizado_em: new Date().toISOString(),
              venda_cancelada_em: new Date().toISOString()
            }, { forcar: true, somenteSe: `or=(nf_emitindo_em.is.null,nf_emitindo_em.lt.${_limC})` });
            if (_uC && _uC.ok && Array.isArray(_uC.data) && _uC.data.length === 0) {
              json(res, 409, { ok: false, erro: 'venda_cancelada_emissao_em_curso',
                mensagem: 'Esta venda foi CANCELADA no Mercado Livre, mas ha uma emissao em curso agora. NADA foi enviado a cliente. Aguarde e recarregue — NAO DESPACHE.' });
              return true;
            }
            // atualizarVenda resolve com {ok:false} em vez de lancar. Sem conferir, o
            // card seguiria em Resolvidos sem alerta — e esta rota so aparece em venda
            // com NF emitida, ou seja, justamente onde e preciso parar o despacho e
            // cancelar a nota.
            if (!_uC || !_uC.ok || (Array.isArray(_uC.data) && _uC.data.length !== 1)) {
              console.error(`[lixas-combinar confirmar-cliente] order ${orderId} 🚨 cancelada no ML mas NAO gravei`);
              json(res, 503, { ok: false, erro: 'cancelamento_nao_gravado',
                mensagem: 'Esta venda foi CANCELADA no Mercado Livre, mas nao consegui registrar isso — o card continua como se estivesse tudo certo. NAO DESPACHE, confira a NF no Bling e tente de novo.' });
              return true;
            }
            json(res, 409, { ok: false, erro: 'venda_cancelada',
              mensagem: 'Esta venda foi CANCELADA no Mercado Livre. NADA foi enviado a cliente. Se houver NF emitida, cancele/estorne no Bling e NAO despache.' });
            return true;
          }
        } catch (e) {
          json(res, 503, { ok: false, erro: 'estado_indeterminado',
            mensagem: `Nao consegui confirmar o estado da venda (${e.message}). NADA foi enviado a cliente.` });
          return true;
        }

        const conf = await enviarConfirmacaoPedido(venda.data, orderId);
        json(res, 200, conf);
      } catch (e) {
        console.error('[lixas-combinar confirmar-cliente]', e);
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // ════════════════════════════════════════════════════════════════
    // POST /lixas-combinar/api/pedido/:orderId/recuperar-nf
    //   RECUPERACAO: pedidos que ficaram presos em 'processado' SEM NF
    //   (marcados na mao pelo botao "Processado", ou pelo bug antigo do montar).
    //   Monta (se ainda nao montou) + emite a NF, e so fecha como processado
    //   quando a NF sair de verdade. Idempotente (code 74 = ja tem NF → fecha).
    if (method === 'POST' && p.startsWith('/lixas-combinar/api/pedido/') && p.endsWith('/recuperar-nf')) {
      const sessao = requerAuth();
      if (!sessao.ok) { json(res, 401, { ok: false, erro: 'nao_autenticado' }); return true; }

      const orderId = p.replace('/lixas-combinar/api/pedido/', '').replace('/recuperar-nf', '');
      try {
        const lcp = require('../auto-mensagens/lixasCombinarPendentes');
        const bp = require('./blingPedidos');
        const venda = await lcp.buscar(orderId);
        if (!venda.ok || !venda.data) {
          json(res, 404, { ok: false, erro: 'venda_nao_encontrada', orderId });
          return true;
        }
        const v = venda.data;

        // Conclusao manual e autoritativa (NF emitida POR FORA do painel): emitir aqui
        // geraria uma SEGUNDA nota. Mesma guarda que o recuperarFalsosProcessados.
        // Venda CANCELADA (ou em quarentena, cancelamento ja confirmado no ML): montar
        // ou faturar aqui gera pedido/NF de algo que o cliente cancelou.
        if (v.venda_cancelada_em || v.status === 'venda_cancelada' || v.status === 'cancelado' || v.status === 'cancelada_quarentena') {
          json(res, 409, { ok: false, erro: 'venda_cancelada',
            mensagem: 'Esta venda esta CANCELADA no Mercado Livre. Nao da pra montar nem emitir NF. Se ja houver nota, cancele/estorne no Bling.' });
          return true;
        }
        // Etiqueta ja gerada/postada: montar ou faturar agora mexeria num pedido que
        // ja saiu (ou esta pronto pra sair) — mesmo criterio da Guarda 1.6 do fluxo.
        if (v.ml_etiqueta_em) {
          json(res, 409, { ok: false, erro: 'etiqueta_ja_gerada',
            mensagem: `Esta venda ja tem etiqueta no ML (${v.ml_shipment_status || '?'}). Nao da pra montar nem emitir NF por aqui — se faltar nota, resolva no Bling.` });
          return true;
        }
        if (v.processado_manual_em) {
          json(res, 409, { ok: false, erro: 'conclusao_manual',
            mensagem: 'Esta venda foi concluida na mao (NF provavelmente emitida por fora do painel). Emitir aqui criaria uma segunda NF. Se a nota NAO saiu, desfaca a conclusao manual antes.' });
          return true;
        }

        // Ja tem NF? nada a fazer.
        if (v.nf_emitida_em) {
          json(res, 200, { ok: true, jaEmitida: true, mensagem: 'Pedido ja tem NF emitida.' });
          return true;
        }

        // RESERVA ANTES DE MONTAR: a etapa 1 abaixo pode reescrever os itens no Bling.
        // Reservar so antes do gerarNFe protegia a nota, mas nao o pedido.
        // Mesma checagem ao vivo dos outros caminhos: os marcadores em cache podem ter
        // ate 1h, e este caminho monta o pedido antes de emitir.
        const _chkR = await checarMlAntesDeEscrever(orderId, lcp);
        if (!_chkR.ok) { json(res, _chkR.http, _chkR.corpo); return true; }

        const reservaR = await lcp.reservarEmissao(orderId);
        if (!reservaR.ok) {
          const zeroR = reservaR.motivo === 'estado_mudou';
          json(res, zeroR ? 409 : 503, { ok: false, erro: zeroR ? 'estado_mudou' : 'reserva_falhou', etapa: 'reserva',
            mensagem: zeroR
              ? 'O estado da venda mudou (cancelamento, etiqueta ou NF detectados). NADA foi montado nem emitido. Recarregue o painel.'
              : 'Nao consegui reservar a venda com seguranca. NADA foi montado nem emitido. Rode o SQL de setup e tente de novo.' });
          return true;
        }

        // try/finally cobrindo TUDO apos a reserva: a consulta de estoque e o
        // editarPedidoComGraos podem lancar, e ate agora so as saidas explicitas
        // liberavam — excecao deixava o lease preso por ate 10 min.
        let _liberado = false;
        try {
          // RECHECA ao vivo APOS a reserva: o lease faz o cron de cancelamento adiar a
        // gravacao, entao os marcadores locais nao mudam mais — os predicados nao
        // conseguem parar este worker. Um cancelamento ou etiqueta surgidos entre a
        // checagem inicial e aqui so aparecem perguntando ao ML de novo. Mesmo padrao
        // da escada (que rele o envio depois de reservar).
        {
          // helper compartilhado (mesma logica dos outros caminhos)
          const _rc2 = await lcp.recheckAposReserva(orderId, reservaR && reservaR.token);
          if (!_rc2.ok) {
            if (_rc2.motivo === 'estado_indeterminado' || _rc2.motivo === 'estado_nao_gravado') {
              await lcp.liberarEmissao(orderId, reservaR && reservaR.token);
              _liberado = true;
              json(res, 503, { ok: false, erro: _rc2.motivo, etapa: 'recheca', mensagem: _rc2.mensagem });
              return true;
            }
            _liberado = true;
            json(res, 409, { ok: false, erro: _rc2.motivo, etapa: 'recheca', mensagem: _rc2.mensagem });
            return true;
          }
        }

        let pedidoBlingId = v.bling_pedido_id;

          // ETAPA 1 — montar, se ainda nao foi montado
          if (!v.bling_editado_em) {
            let graosEscolhidos;
            if (v.ia_pedido_estruturado) {
              try { graosEscolhidos = JSON.parse(v.ia_pedido_estruturado); }
              catch (_) { await lcp.liberarEmissao(orderId, reservaR && reservaR.token); json(res, 400, { ok: false, etapa: 'montar', erro: 'ia_pedido_estruturado invalido — trate manual' }); return true; }
            }
            if (!Array.isArray(graosEscolhidos) || graosEscolhidos.length === 0) {
              await lcp.liberarEmissao(orderId, reservaR && reservaR.token);
              json(res, 400, { ok: false, etapa: 'montar', erro: 'sem graos estruturados — trate manual' });
              return true;
            }
            const lixasService = require('./lixasService');
            const graosResult = await lixasService.getGraosDisponiveisPorSkuACombinar(v.sku_a_combinar);
            if (!graosResult.ok) {
              await lcp.liberarEmissao(orderId, reservaR && reservaR.token);
              json(res, 500, { ok: false, etapa: 'montar', erro: 'erro_consultar_graos_bling', detalhe: graosResult.erro });
              return true;
            }
            let dataVenda = null;
            if (v.data_venda) dataVenda = String(v.data_venda).split('T')[0];
            const idBuscaBling = v.pack_id || orderId;

            // RECHECA DE NOVO, colada na primeira escrita: a consulta de estoque acima e
          // uma ida a rede, e com o lease ativo a gravacao do cancelamento fica adiada —
          // entao a recheca anterior ja pode estar velha aqui.
          {
            const _rc3 = await lcp.recheckAposReserva(orderId, reservaR && reservaR.token);
            if (!_rc3.ok) {
              if (_rc3.motivo === 'estado_indeterminado' || _rc3.motivo === 'estado_nao_gravado') {
                await lcp.liberarEmissao(orderId, reservaR && reservaR.token);
              }
              _liberado = true;
              const _http = (_rc3.motivo === 'estado_indeterminado' || _rc3.motivo === 'estado_nao_gravado') ? 503 : 409;
              json(res, _http, { ok: false, erro: _rc3.motivo, etapa: 'recheca_pos_estoque', mensagem: _rc3.mensagem });
              return true;
            }
          }

          // RENOVA a posse imediatamente antes da escrita irreversivel.
          if (!(await lcp.renovarEmissao(orderId, reservaR && reservaR.token))) {
            _liberado = true;
            json(res, 409, { ok: false, erro: 'lease_perdido', etapa: 'montar',
              mensagem: 'Outro processo assumiu esta venda enquanto eu preparava a montagem. NADA foi montado nem emitido.' });
            return true;
          }
          const edit = await bp.editarPedidoComGraos({
              orderId: idBuscaBling,
              graosEscolhidos,
              graosDisponiveis: graosResult.graos,
              unidadesPorPacote: graosResult.unidades_por_pacote,
              descricaoBase: graosResult.descricao,
              dataVenda,
              skuACombinar: v.sku_a_combinar || null,
              graosDaFamilia: graosResult.graos_todos, trocaManual: true,
              dryRun: false
            });
            if (!edit.ok) {
              await lcp.atualizarVenda(orderId, {
                status: 'precisa_atencao_humano',
                bling_erro: `recuperar montar ${edit.etapa || ''}: ${edit.erro || ''}`.slice(0, 500)
              });
              await lcp.liberarEmissao(orderId, reservaR && reservaR.token);
              json(res, 500, { ok: false, etapa: 'montar', ...edit });
              return true;
            }
            pedidoBlingId = edit.pedidoId;
            await lcp.atualizarVenda(orderId, {
              bling_pedido_id: String(edit.pedidoId),
              bling_editado_em: new Date().toISOString(),
              bling_erro: null
            });
          }

          // ETAPA 2 — emitir a NF
          if (!pedidoBlingId) {
            await lcp.liberarEmissao(orderId, reservaR && reservaR.token);
            json(res, 400, { ok: false, etapa: 'nf', erro: 'sem bling_pedido_id apos montar' });
            return true;
          }
          if (!(await lcp.renovarEmissao(orderId, reservaR && reservaR.token))) {
            _liberado = true;
            json(res, 409, { ok: false, erro: 'lease_perdido', etapa: 'nf',
              mensagem: 'Outro processo assumiu esta venda. NENHUMA nota foi emitida.' });
            return true;
          }
          let nf;
          try {
            nf = await bp.gerarNFe(pedidoBlingId);
          } catch (eNf) {
            await lcp.liberarEmissao(orderId, reservaR && reservaR.token);
            throw eNf;
          }
          if (!nf.ok) {
            const campos = (nf.detalhe && nf.detalhe.error && nf.detalhe.error.fields) || [];
            const jaTemNF = Array.isArray(campos) && campos.some(f =>
              Number(f.code) === 74 || /nota fiscal referenciada/i.test(String(f.msg || ''))
            );
            if (jaTemNF) {
              const p74r = await lcp.atualizarVenda(orderId, {
                nf_emitida_em: new Date().toISOString(), nf_erro: null,
                nf_emitindo_em: null, nf_emitindo_por: null, status: 'processado'
              }, lcp.fecharLease(reservaR && reservaR.token));
              if (!p74r.ok || (Array.isArray(p74r.data) && p74r.data.length !== 1)) {
                await lcp.liberarEmissao(orderId, reservaR && reservaR.token);
                _liberado = true;
                console.error(`[lixas-combinar recuperar-nf] order ${orderId} 🚨 code 74 mas NAO gravei no banco`);
                json(res, 207, { ok: false, emitida: true, erro: 'nf_existente_sem_registro',
                  mensagem: 'Esta venda JA POSSUI NF no Bling, mas nao consegui registrar isso no painel. Use o Verificar ML pra reconciliar.' });
                return true;
              }
              _liberado = true;
            const confR1 = await enviarConfirmacaoPedido(v, orderId);
              json(res, 200, { ok: true, jaEmitida: true, mensagem: 'Bling ja tinha NF referenciada — registrado como emitida.', confirmacao_cliente: confR1 });
              return true;
            }
            await lcp.atualizarVenda(orderId, {
              status: 'precisa_atencao_humano',
              nf_emitindo_em: null, nf_emitindo_por: null,
              nf_erro: `recuperar nf ${nf.status || ''}: ${nf.erro || JSON.stringify(nf.detalhe || {}).slice(0,200)}`.slice(0, 500)
            }, lcp.fecharLease(reservaR && reservaR.token));
            json(res, 200, { ok: false, etapa: 'nf', ...nf });
            return true;
          }

          // Sucesso total
          const persistR = await lcp.atualizarVenda(orderId, {
            nf_emitida_em: new Date().toISOString(),
            nf_id: nf.nfeId, nf_numero: nf.numero, nf_serie: nf.serie,
            nf_chave: nf.chave || null, nf_erro: null,
            nf_emitindo_em: null, nf_emitindo_por: null,   // reserva liberada
            status: 'processado'
          }, lcp.fecharLease(reservaR && reservaR.token));
          if (!persistR.ok || (Array.isArray(persistR.data) && persistR.data.length !== 1)) {
            // NF irreversivel ja emitida e nao registrada: nao segurar o lease, que
            // adiaria justamente o cancelamento e a reconciliacao que resolvem o caso.
            await lcp.liberarEmissao(orderId, reservaR && reservaR.token);
            _liberado = true;
            console.error(`[lixas-combinar recuperar-nf] order ${orderId} 🚨 NF ${nf.numero || '?'} EMITIDA mas NAO gravada`);
            json(res, 207, { ok: false, emitida: true, erro: 'nf_emitida_sem_registro', nfNumero: nf.numero, nfSerie: nf.serie,
              mensagem: `A NF ${nf.numero || '?'} FOI EMITIDA no Bling, mas nao consegui registrar no painel. NAO emita de novo — use o Verificar ML pra reconciliar.` });
            return true;
          }
          _liberado = true;
          const confR2 = await enviarConfirmacaoPedido(v, orderId);
          json(res, 200, { ok: true, recuperado: true, pedidoId: pedidoBlingId, nfNumero: nf.numero, nfSerie: nf.serie, confirmacao_cliente: confR2 });

        } finally {
          if (!_liberado) await lcp.liberarEmissao(orderId, reservaR && reservaR.token);
        }
      } catch (e) {
        console.error('[lixas-combinar recuperar-nf]', e);
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // ════════════════════════════════════════════════════════════════

    // Rota /lixas-combinar (raiz) → redireciona pra setup
    if (method === 'GET' && p === '/lixas-combinar') {
      res.writeHead(302, { Location: '/lixas-combinar/setup' });
      res.end();
      return true;
    }

    return false;
  };
}

// ── Bootstrap ────────────────────────────────────────────────────────
function bootstrap() {
  setTimeout(() => {
    const st = tokenMgr.getStatus();
    console.log(`[lixas-combinar] Pronto. Bling configurado=${st.configurado} tokens_ok=${st.tokens_ok}`);
    if (!st.configurado) {
      console.warn('[lixas-combinar] ⚠️ Defina LIXAS_BLING_CLIENT_ID e LIXAS_BLING_CLIENT_SECRET no Render');
    } else if (!st.tokens_ok) {
      console.warn('[lixas-combinar] ⚠️ Tokens Bling não obtidos — acessar /lixas-combinar/setup');
    }
  }, 3000);
}

// ── Exporta (interface igual respostas-rapidas) ──────────────────────
module.exports = {
  id: 'lixas-combinar',
  nome: 'Lixas A COMBINAR',
  rotinas: {},
  routes,
  crons: {},
  bootstrap
};
