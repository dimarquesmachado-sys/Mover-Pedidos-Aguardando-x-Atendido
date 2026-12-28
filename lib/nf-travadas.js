'use strict';

/**
 * lib/nf-travadas.js — NFs que o marketplace recusa e SÓ MÃO HUMANA resolve (04/09).
 *
 * O caso que motivou: o Bling importa o CEP errado de uma venda do ML, a NF sai com esse
 * CEP, e o ML recusa o envio com "NFe receiver zipcode must be the same as the sale". O
 * conserto é manual e trabalhoso — o dono precisa cancelar a NF, emitir outra e subir o XML
 * à mão no ML.
 *
 * A rotina F3 não sabia disso e retransmitia a cada 10 minutos, para sempre: nos logs de
 * 04/09 a mesma NF 126595 aparece de 04:22 a 08:31, dezenas de tentativas idênticas. Nunca
 * ia passar, e ninguém ficava sabendo — o erro só existia no log.
 *
 * Esta lista guarda essas NFs pra: (1) a F3 parar de tentar, e (2) o checkout mostrar quais
 * precisam de intervenção. Multi-empresa: o arquivo fica no cache de cada uma.
 */

const fs = require('fs');
const path = require('path');

/* Erros que NUNCA passam sozinhos — dado o mesmo pedido e a mesma NF, tentar de novo dá o
   mesmo resultado. Só entram aqui os que exigem AÇÃO no Bling/marketplace. */
const PERMANENTES = [
  /* 20/11: `conserto` diz qual conserto automático resolve este motivo — só o de ENDEREÇO existe (lib/checkout/rota-nf-conserto);
     documento inválido não tem: clonar a nota com outro endereço repetiria o mesmo documento */
  { re: /wrong_receiver_zipcode|zipcode must be the same/i, conserto: 'endereco', motivo: 'CEP da NF diferente do CEP da venda no ML',
    comoResolver: 'o Bling importou o CEP errado do pedido. Cancele a NF, corrija o endereço e emita outra no Bling -- a nota nova vai SOZINHA pro ML (em até ~10 min) e este aviso some quando o ML aceitar.' },
  { re: /invalid_cnpj|cnpj.*inv[áa]lid/i, motivo: 'CNPJ/CPF do destinatário inválido',
    comoResolver: 'corrija o documento do cliente no Bling, cancele e reemita a NF -- a nota nova vai sozinha pro ML e este aviso some quando ele aceitar.' },
  { re: /invalid_document|documento.*inv[áa]lid/i, motivo: 'documento do destinatário inválido',
    comoResolver: 'corrija o documento no Bling, cancele e reemita a NF -- a nota nova vai sozinha pro ML e este aviso some quando ele aceitar.' },
];

function classificar(msg) {
  const t = String(msg || '');
  for (const p of PERMANENTES) if (p.re.test(t)) return p;
  return null;
}

function arquivo(cacheDir) { return path.join(cacheDir, '_nf_travadas.json'); }

/* 22/12 (Codex A079) — LEITURA ESTRITA. Antes, qualquer falha (arquivo cortado no meio de uma gravação, disco que não leu)
   virava "nenhuma nota travada": a tela ficava limpa e a gravação seguinte regravava o arquivo SÓ com o registro novo,
   apagando os outros avisos. Agora só o arquivo que NÃO EXISTE é lista vazia; o que existe e não dá pra ler LANÇA
   (`ilegivel`) — "não sei" não é "não tem". Quem grava não grava por cima; quem mostra diz que não leu. */
function ler(cacheDir) {
  let txt;
  try { txt = fs.readFileSync(arquivo(cacheDir), 'utf8'); }
  catch (e) { if (e && e.code === 'ENOENT') return {}; throw ilegivel(e); }
  let j;
  try { j = JSON.parse(txt); } catch (e) { throw ilegivel(e); }
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw ilegivel(new Error('o conteúdo não é a lista'));
  return j;
}
function ilegivel(e) {
  const err = new Error('não consegui ler a lista de NFs travadas (' + String((e && (e.code || e.message)) || e).slice(0, 80) + ')');
  err.ilegivel = true;
  return err;
}
/* toda gravação é atômica (temporário + troca): interrompida no meio, o arquivo anterior fica inteiro. Lança se não gravou. */
function gravar(cacheDir, todas) {
  require('./escrita-atomica').gravarAtomico(arquivo(cacheDir), JSON.stringify(todas, null, 2));
}

/** Registra uma NF travada. Devolve true se é NOVA (pra avisar só uma vez). */
function registrar(cacheDir, dados) {
  const p = classificar(dados.erro);
  if (!p) return { permanente: false };
  const chave = String(dados.nfeId || dados.numero);
  let todas;
  /* A079: lista ilegível = não grava por cima (apagaria os outros avisos) e diz `gravou: false` — a nota fica com quem chamou */
  try { todas = ler(cacheDir); }
  catch (e) { return { permanente: true, nova: false, gravou: false, registro: { nfe_id: dados.nfeId || null, numero: dados.numero || null, motivo: p.motivo, como_resolver: p.comoResolver } }; }
  const nova = !todas[chave];
  todas[chave] = {
    nfe_id: dados.nfeId || null, numero: dados.numero || null,
    pedido_ml: dados.pedidoML || null, shipment: dados.shipment || null,
    motivo: p.motivo, como_resolver: p.comoResolver,
    erro_do_ml: String(dados.erro || '').slice(0, 300),
    desde: (todas[chave] && todas[chave].desde) || new Date().toISOString(),
    tentativas: ((todas[chave] && todas[chave].tentativas) || 0) + 1,
    ultima: new Date().toISOString(),
  };
  /* 17/10 (Codex #707): diz se GRAVOU — quem chama só pode largar a nota (marcar processada / tirar da lista de espera)
     se o registro que o operador vai ver no checkout existe de fato */
  let gravou = false;
  try { gravar(cacheDir, todas); gravou = true; } catch (e) {}
  return { permanente: true, nova, registro: todas[chave], gravou };
}

/** Já está travada? A F3 usa isso pra nem tentar. */
function estaTravada(cacheDir, nfeId) {
  return !!ler(cacheDir)[String(nfeId)];
}

/** 04/11 -- SOME SOZINHA quando o problema foi resolvido. O dono cancela a NF travada, corrige o endereço e emite OUTRA no
    Bling; a rotina F3 manda essa nota nova ao ML (ela tem outro id, não está na lista) e, se o ML aceitar, as travadas
    do MESMO pedido do ML saem daqui -- antes o aviso ficava no checkout pra sempre, mesmo com tudo resolvido.
    Devolve quantas saíram. `aceitaId` = o id da nota que o ML acabou de aceitar (nunca é tirada por engano).
    28/12 (auditoria do Codex A061): a recusada que tem CONSERTO ABERTO não sai — é este aviso que lembra de terminar. O aceite da nota nova é gravado
    aqui, ANTES de tirar o aviso, venha de onde vier (a tela do conserto, a rotina F3, o reenvio à mão); não gravou, o aviso fica. E quem chega sem saber
    qual nota o ML aceitou (a etiqueta saiu, o envio foi embora) não fecha o conserto por dedução: a aceita podia ser a antiga, e cancelar a nota
    errada deixa a venda sem nota. */
function resolverPorPedido(cacheDir, pedidoML, aceitaId) {
  const ped = String(pedidoML || '').trim();
  if (!ped) return 0;
  const Reg = require('./fiscal/nf-conserto-registro');
  if (aceitaId) { try { Reg.aceita(cacheDir, aceitaId); } catch (e) { console.warn('[nf-travadas] o ML aceitou a nota ' + aceitaId + ' e não consegui gravar isso no registro do conserto (' + String((e && (e.code || e.message)) || e).slice(0, 80) + ') — o aviso fica'); return 0; } }
  const terminou = (id) => { try { return !Reg.aberto(cacheDir, id); } catch (e) { return false; } };   /* registro ilegível: não sei se há conserto aberto — o aviso fica */
  const todas = ler(cacheDir);
  let n = 0;
  for (const k of Object.keys(todas)) {
    const t = todas[k] || {};
    if (String(t.pedido_ml || '') === ped && String(t.nfe_id || k) !== String(aceitaId || '') && terminou(t.nfe_id || k)) { delete todas[k]; n++; }
  }
  if (!n) return 0;
  try { gravar(cacheDir, todas); } catch (e) { return 0; }
  return n;
}
/** Some da lista -- o dono resolveu (cancelou e reemitiu). true = saiu E ficou gravado; false = não estava na lista.
    A079: se a gravação falha (ou a lista não dá pra ler), LANÇA — antes respondia "saiu" com o aviso ainda no arquivo. */
function resolver(cacheDir, nfeId) {
  const todas = ler(cacheDir);
  if (!todas[String(nfeId)]) return false;
  delete todas[String(nfeId)];
  gravar(cacheDir, todas);
  return true;
}

/** 12/11 — AVISO DE OUTRO TIPO na MESMA lista que o checkout do admin mostra (hoje: nota parada em "Consultar situação" que a
    consulta automática não destravou — pedido do dono: "se der erro e não resolver, vale um alerta no checkout do admin,
    igual ao do CEP"). A chave é própria (`<tipo>:<id>`): `estaTravada(nfeId)` continua respondendo SÓ pelas recusadas do
    Mercado Livre (a F3 não pode deixar de mandar uma nota por causa de um aviso de outro assunto), e as rotinas que olham
    `pedido_ml` passam reto por estes registros. Regrava com o texto novo a cada chamada (o motivo muda com o tempo).
    Devolve { nova, gravou }. */
function registrarAviso(cacheDir, a) {
  const tipo = String((a && a.tipo) || '').trim(), id = String((a && a.nfeId) || '').trim();
  if (!tipo || !id) return { nova: false, gravou: false };
  const chave = tipo + ':' + id;
  const limpo = (t, n) => String(t == null ? '' : t).replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  let todas;
  try { todas = ler(cacheDir); } catch (e) { return { nova: false, gravou: false }; }   /* A079: ilegível = não grava por cima */
  const agora = new Date().toISOString();
  const nova = !todas[chave];
  todas[chave] = {
    tipo, nfe_id: id, numero: a.numero || null,
    motivo: limpo(a.motivo, 400), como_resolver: limpo(a.comoResolver, 400), detalhe: limpo(a.detalhe, 300),
    desde: nova ? (a.desde || agora) : (todas[chave].desde || a.desde || agora),
    ultima: agora,
  };
  let gravou = false;
  try { gravar(cacheDir, todas); gravou = true; } catch (e) {}
  return { nova, gravou };
}
/** o aviso deixou de valer (a nota saiu de "Consultar situação"). Devolve true se havia. */
function resolverAviso(cacheDir, tipo, nfeId) {
  const chave = String(tipo || '') + ':' + String(nfeId || '');
  let todas;
  try { todas = ler(cacheDir); } catch (e) { return false; }   /* A079: ilegível = não saiu (quem mantém confere de novo) */
  if (!todas[chave]) return false;
  delete todas[chave];
  try { gravar(cacheDir, todas); } catch (e) { return false; }
  return true;
}
/** os avisos de um tipo (pra quem os mantém conferir o que ainda está registrado) */
function avisosDoTipo(cacheDir, tipo) {
  return Object.values(ler(cacheDir)).filter((t) => t && t.tipo === tipo);
}

/* 28/12 (A061): o aviso da recusada que já tem nota nova diz isso, em vez de mandar emitir outra */
function consertoAberto(cacheDir, nfeId) {
  let a = null; try { a = require('./fiscal/nf-conserto-registro').aberto(cacheDir, nfeId); } catch (e) { a = null; }
  if (!a) return {};
  return { conserto_aberto: a, como_resolver: a.estado === 'criada'
    ? 'a nota nova' + (a.nova_numero ? ' ' + a.nova_numero : '') + ' desta venda já existe e o conserto não terminou. Clique em Terminar o conserto: não cria outra, e confere se o ML já tem a nota nova.'
    : 'não sei se a nota nova desta venda chegou a ser criada. Confira no Bling (notas pendentes, mesmo cliente e valor) antes de emitir outra.' };
}

function lista(cacheDir) {
  /* 20/11: cada nota recusada pelo ML sai dizendo qual conserto automático serve pra ela (`conserto`) — tirado, na hora,
     do erro do ML que a entrada guardou; assim vale também pras entradas gravadas antes de isto existir */
  return Object.values(ler(cacheDir)).map((t) => (t && !t.tipo ? Object.assign({}, t, { conserto: (classificar(t.erro_do_ml) || {}).conserto || null }, consertoAberto(cacheDir, t.nfe_id)) : t))
    .sort((a, b) => String(b.ultima).localeCompare(String(a.ultima)));
}

/** 08/11 -- O PEDIDO JÁ FOI EMBORA? Caso real (NF 130031, Girassol): o pedido saiu do galpão e o aviso continuou no
    checkout, porque as saídas automáticas dependiam de o ciclo VER o pedido com a etiqueta do ML (e etiqueta anexada à
    mão não vale como prova — Codex #798). Aqui a pergunta vai direto ao ML: o envio do pedido está enviado, entregue,
    não entregue ou cancelado? Então a NF travada não tem mais o que resolver — sai do aviso.
    `perguntar(pedidoML, shipmentGuardado)` devolve { status } do envio, ou lança quando não tem certeza (sem token, 429,
    timeout...) — "não sei" NUNCA tira do aviso: só a resposta conclusiva do ML. Cada pedido é perguntado no máximo uma
    vez a cada `intervaloMs` (padrão 30 min) depois de uma resposta; erro tenta de novo na próxima rodada.
    Devolve { conferidos, resolvidas, detalhes: [{ pedido_ml, status, saiu }] }. */
const STATUS_JA_FOI = new Set(['shipped', 'delivered', 'not_delivered', 'cancelled']);
/* Codex #810: espera com PRAZO — se a promessa não volta a tempo, quem espera segue (lança "sem resposta"); a operação de
   baixo NÃO é cancelada (ex.: a renovação do token do ML, que não pode ser abortada no meio), só deixa de segurar o ciclo. */
function comPrazo(promessa, ms, motivo) {
  let tm = null;
  const limite = new Promise((_, rej) => { tm = setTimeout(() => rej(new Error(motivo || ('sem resposta em ' + Math.round(ms / 1000) + 's'))), ms); });
  return Promise.race([Promise.resolve(promessa), limite]).finally(() => clearTimeout(tm));
}
async function conferirEnvios(cacheDir, perguntar, opcoes) {
  const intervalo = (opcoes && opcoes.intervaloMs) || 30 * 60 * 1000;
  const agora = (opcoes && opcoes.agora) || Date.now();
  /* Codex #810: teto da rodada inteira (relógio de verdade) — passou, os pedidos que faltam ficam pra próxima rodada */
  const prazoTotal = (opcoes && opcoes.prazoTotalMs) || 60000;
  const inicio = Date.now();
  const porPedido = new Map();
  for (const t of Object.values(ler(cacheDir))) {
    const ped = String((t && t.pedido_ml) || '').trim();
    if (!ped) continue;
    if (!porPedido.has(ped)) porPedido.set(ped, []);
    porPedido.get(ped).push(t);
  }
  let conferidos = 0, resolvidas = 0;
  const detalhes = [];
  /* Codex #810 (r2): RODÍZIO — quem foi tentado há mais tempo (ou nunca) vai primeiro. Cada tentativa, com resposta ou
     não, anota `envio_tentado_em`; sem isso, os primeiros pedidos que estouram o prazo comiam o teto de toda rodada e
     os de trás (talvez já entregues) nunca eram perguntados. */
  const _tentado = (regs) => Math.min(...regs.map((r) => Date.parse(r.envio_tentado_em || '') || 0));
  const fila = [...porPedido].sort((a, b) => _tentado(a[1]) - _tentado(b[1]));
  const _anotar = (ped, campos) => {
    let todas; try { todas = ler(cacheDir); } catch (e) { return; }   /* A079: ilegível no meio da rodada = não anota (não grava por cima) */
    let mexeu = false;
    for (const k of Object.keys(todas)) { if (String((todas[k] && todas[k].pedido_ml) || '') !== ped) continue; Object.assign(todas[k], campos); mexeu = true; }
    if (mexeu) { try { gravar(cacheDir, todas); } catch (e) {} }
  };
  for (const [ped, regs] of fila) {
    if (Date.now() - inicio > prazoTotal) break;
    const ult = Math.max(0, ...regs.map((r) => Date.parse(r.envio_conferido_em || '') || 0));
    if (agora - ult < intervalo) continue;
    let st = null;
    try {
      const r = await perguntar(ped, (regs.find((x) => x.shipment) || {}).shipment || null);
      st = r && r.status ? String(r.status) : null;
    } catch (e) { st = null; }
    if (!st) { _anotar(ped, { envio_tentado_em: new Date(Date.now()).toISOString() }); continue; }   /* não sei: fica, vai pro fim da fila e pergunta de novo na próxima rodada */
    conferidos++;
    if (STATUS_JA_FOI.has(st)) {
      let n = 0; try { n = resolverPorPedido(cacheDir, ped); } catch (e) { n = 0; }   /* A079: lista ilegível agora = não saiu; a próxima rodada pergunta de novo */
      resolvidas += n;
      if (n) { detalhes.push({ pedido_ml: ped, status: st, saiu: n }); continue; }
      /* 28/12 (A061): foi embora e o aviso ficou (conserto da nota aberto): anota a conferência, senão perguntaria ao ML a cada ciclo */
    }
    /* ainda não saiu: anota a conferência (relida agora — não apaga o que outra rotina gravou no meio) */
    _anotar(ped, { envio_conferido_em: new Date(agora).toISOString(), envio_status: st, envio_tentado_em: new Date(Date.now()).toISOString() });
    detalhes.push({ pedido_ml: ped, status: st, saiu: 0 });
  }
  return { conferidos, resolvidas, detalhes };
}

module.exports = { classificar, registrar, estaTravada, resolver, resolverPorPedido, conferirEnvios, comPrazo, lista, PERMANENTES, registrarAviso, resolverAviso, avisosDoTipo };
