'use strict';

/* 14/09 (auditoria, P2): a chave passa a ser lida do HEADER primeiro; a query
   continua aceita porque há dezenas de URLs salvas com &k= — cortar de uma vez
   quebraria o trabalho de quem opera pelo navegador. */
const { lerChaveAdmin } = require('../http/chave-admin');
// ════════════════════════════════════════════════════════════════════════
//  ROTINA NOTURNA — o dashboard se mantém sozinho (05/08/2026)
// ════════════════════════════════════════════════════════════════════════
//  PEDIDO DO DIEGO, repetido várias vezes: "tem que rodar sem minha ação".
//  Hoje ele dispara na mão: billing, backfill, pescaria, varredura de
//  cancelados, poda do bucket. Cada um desses é uma URL que alguém precisa
//  lembrar de abrir — e o que depende de memória humana falha calado.
//
//  Esta rotina encadeia tudo, uma etapa por vez, com pausa entre elas, e
//  guarda o resultado de cada uma. Se uma falhar, as outras seguem.
//
//  ORDEM (não é arbitrária):
//   1. BILLING do ML      → traz o extrato novo. Vem PRIMEIRO porque é dele
//                           que a cascata do backfill tira comissão e frete.
//   2. BACKFILL 3 dias    → regrava o histórico recente já com o billing fresco
//   3. PESCA 60 dias      → preenche a tarifa REAL nos pedidos bipados. O cron
//                           antigo só olhava 14 dias, então pedido de 15 dias
//                           atrás nunca mais era revisitado — era isso que
//                           deixava a pílula "tarifa real" em 86% no mês anterior
//   4. CANCELADOS         → varre e abate venda cancelada do histórico
//   5. PODA DO BUCKET     → apaga imagem de expedição com mais de 45 dias
//   6. CANÁRIO            → confere se as APIs ainda respondem o que a gente espera
//
//  HORÁRIO: 03:30. Escolhido de propósito — o F2-Virada roda 00:10, o backup
//  do cache e o backfill de NF ficam pelas 4h, e o expediente só volta às 6h.
//  Às 3:30 o token do Bling está livre, que é o que já mordeu a gente antes.
//  17/11: o horário é o DA EMPRESA (config-empresa `madrugada`: Girassol 03:30, AMB 03:45, GOOD 04:00) — o mesmo
//  que o arquivo dela agenda e que o status mostra (o status dizia 03:30 pras três).
// ════════════════════════════════════════════════════════════════════════


const hojeMenos = d => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
/* (12/12) a planilha de produtos do Bling que o admin sobe. O .csv pode ser o cadastro inteiro (o dono: "deixa eu subir arquivo
   grande se precisar"): ~2,4 KB por produto no .csv do Bling (o do dono, 259 produtos) → os ~9.000 da Girassol ≈ 22 MB; é lido
   pelos bytes, só as colunas guardadas viram texto (lib/planilha-csv; as da tabela, lib/galpao-catalogo — sem os textos longos).
   O .xls vem do Bling em blocos de 1.000 (o maior ~9 MB) e o leitor dele monta a planilha inteira na memória: fica nos 16 MB. */
const MAX_PLANILHA = 50 * 1024 * 1024, MAX_XLS = 16 * 1024 * 1024;
/* 17/11: o horário de um cron diário ('45 3 * * *' → '03:45'); outro formato volta como veio (nunca um horário inventado) */
function horaDoCron(cron) {
  const m = /^\s*(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+\*\s*$/.exec(String(cron || ''));
  if (!m || Number(m[1]) > 59 || Number(m[2]) > 23) return cron ? 'cron ' + String(cron).trim() : null;
  return String(m[2]).padStart(2, '0') + ':' + String(m[1]).padStart(2, '0');
}

/* 26/12 (Codex A161) — o que a pesca de tarifas do ML (lib/checkout/ml-sync-fees) devolveu, dito como é. Lança quando ela não trouxe nada;
   'PARCIAL:' quando algum pedido ficou sem resposta (volta na próxima noite: a janela é de 60 dias). O 404 é resposta (nem ordem nem carrinho: a pesca só o
   anota com os dois) — a venda não existe no Mercado Livre com aquele número —, e o mesmo pedido o daria por 60 noites: é contado no texto e não acende ressalva. */
function textoDaPesca(r) {
  if (!r) throw new Error('a pesca de tarifas não respondeu');
  if (r.nada) return 'nada a pescar';
  if (r.rodando) return 'PULADO: já tem uma pesca de tarifas em andamento (' + (r.feitos || 0) + ' de ' + (r.total || 0) + ')';
  const ok = r.ok || 0, total = r.total || 0, falhas = r.falhas || 0, fora = Math.min(falhas, (r.erros && r.erros['404']) || 0), semResposta = falhas - fora;
  const motivos = Object.entries(r.erros || {}).filter(([k]) => k !== '404').map(([k, n]) => (k === 'exc' ? 'sem conexão' : k === 'ilegivel' ? 'resposta ilegível' : 'HTTP ' + k) + ': ' + n).join(', ');
  const txt = ok + ' pescados de ' + total + ', ' + falhas + ' falhas' + (fora ? ' · ' + fora + ' não existe(m) no Mercado Livre' : '') + (motivos ? ' · ' + motivos : '');
  if (total && ok + falhas < total) throw new Error('a pesca parou antes do fim (sem acesso ao Mercado Livre?) — ' + txt);
  if (total && !ok) throw new Error('nenhuma tarifa veio — ' + txt);
  return (semResposta ? 'PARCIAL: ' : '') + txt;
}

function criarNoturna(ctx) {
  /* 26/10: a MADRUGADA ÚNICA (lib/checkout/noturna-empresa) — a empresa e o prefixo das rotas vêm do contexto */
  const EMP = String((arguments[0] && arguments[0].empresa) || '').trim();
  const PREFIXO = String((arguments[0] && arguments[0].prefixo) || '').trim();
  if (!EMP || !PREFIXO) throw new Error('lib/checkout/noturna-empresa: falta a empresa ou o prefixo das rotas');
  /* Codex #748 (P1): o ESTADO da madrugada (rodando, etapas, resumo) é DE CADA EMPRESA — fora da fábrica, a Girassol e a
     AMB carregam o mesmo módulo e dividiriam a trava: a das 03:45 voltaria na hora se a outra ainda estivesse rodando,
     e o status de uma mostraria a rodada da outra. */
  let _adsAgora = null;
  let _promoAgora = null;   /* 23/12: a leitura de Ads disparada na mão pela rota /ads-leitura (o andamento dela) */
  let _not = {
    rodando: false, inicio: null, fim: null, disparo: null,
    etapas: [], resumo: ''
  };
  /* 27/10: a ÚLTIMA madrugada fica gravada em disco (<cache da empresa>/_noturna_ultima.json) — o estado vivia só na
     memória e todo deploy/reinício apagava: a tela de status voltava vazia e não dava pra saber se a noite rodou.
     Grava a cada etapa (um reinício no MEIO preserva o que já rodou) e no fim; ao subir, mostra a última — marcada como
     de antes do reinício, e como INTERROMPIDA se o processo caiu com ela rodando. */
  const _arqUltima = (ctx && ctx.cacheDir) ? require('path').join(ctx.cacheDir, '_noturna_ultima.json') : null;
  /* 28/12 (Codex A162): a gravação que falha não derruba a madrugada, mas aparece na tela e no log. O arquivo que não abre ao subir também: antes contava
     como "primeira vez", e a noite perdida não era dita. Ele fica guardado ao lado, com o nome .ilegivel */
  let _regFalhou = null, _regIlegivel = null;
  const _gravarUltima = () => {
    if (!_arqUltima) return;
    try { require('../escrita-atomica').gravarAtomico(_arqUltima, JSON.stringify(_not)); if (_regFalhou) console.log('[NOTURNA] ' + EMP + ': o registro da noite voltou a gravar'); _regFalhou = null; }
    catch (e) {
      if (!_regFalhou) console.error('[NOTURNA] ' + EMP + ': ✗ o registro da noite não gravou (' + ((e && (e.code || e.message)) || e) + ') — um reinício agora mostraria a última etapa gravada');
      _regFalhou = { desde: (_regFalhou && _regFalhou.desde) || new Date().toISOString(), erro: String((e && (e.code || e.message)) || e).slice(0, 120) };
    }
  };
  if (_arqUltima) {
    const ilegivel = (e) => { _regIlegivel = { em: new Date().toISOString(), motivo: String((e && (e.code || e.message)) || e).slice(0, 120) }; console.error('[NOTURNA] ' + EMP + ': ✗ não consegui ler o registro da última madrugada (' + _regIlegivel.motivo + ')');
      if (!(e && e.code)) try { require('fs').renameSync(_arqUltima, _arqUltima + '.ilegivel'); } catch (x) { /* fica onde está */ } };
    try {
      const u = JSON.parse(require('fs').readFileSync(_arqUltima, 'utf8'));
      if (!u || !Array.isArray(u.etapas)) throw new Error('conteúdo inesperado');
      else {
        _not = Object.assign({}, u, { rodando: false, antes_do_reinicio: true });
        if (u.rodando) { _not.interrompida = true; _not.resumo = '⚠️ interrompida — o serviço reiniciou no meio (' + u.etapas.length + ' etapa(s) registradas)'; }
      }
    } catch (e) { if (!(e && e.code === 'ENOENT')) ilegivel(e); /* sem arquivo: primeira vez */ }
  }
  const { mlBillingSync, backfillVendas, backfillEstado, mlSyncFees, varrerCancelados, canarioCron, podarExpedicao, resgatarHistorico,
          coletarDevolucoes, coletarDevolucoesML, coletarCarteira, coletarAds, conferirMarketplaces, consertarDoCanario, coletarFinanceiroTikTok, completarTarifaTikTok, VERSAO, validarSessao, ehAdmin, json } = ctx;
  /* 27/12 — a retomada (lib/checkout/noturna-fila): o que já rodou antes do corte não roda de novo, nem espera; a etapa que estava no meio tenta mais uma vez */
  let _feitas = new Map(), _pulando = false;
  const dorme = ms => (_pulando ? Promise.resolve() : new Promise(r => setTimeout(r, ms)));

  async function etapa(nome, fn) {
    if (_feitas.has(nome)) return _feitas.get(nome);
    _pulando = false;
    const t0 = Date.now();
    const reg = { nome, estado: 'rodando', detalhe: '', ms: 0 };
    _not.etapas.push(reg);
    _gravarUltima();
    try {
      const cortes = (_not.cortes && _not.cortes[nome]) || 0;
      if (cortes >= 2) throw new Error('o serviço caiu ' + cortes + ' vezes no meio desta etapa: fica pra próxima noite');
      const r = await fn();
      // Codex (P2): retorno 'PULADO: ...' virava 'ok' aqui, e o resumo final só olha
      // 'erro' — a noite dizia "tudo concluído" sem ter rodado a etapa. Agora fica
      // como estado próprio, visível no resumo.
      // 26/12 (Codex A161): e 'PARCIAL: ...' é a que rodou mas deixou alguma coisa pra trás — não é erro nem "tudo concluído"
      const comeca = (p) => typeof r === 'string' && r.startsWith(p);
      reg.estado = comeca('PULADO:') ? 'pulado' : comeca('PARCIAL:') ? 'parcial' : 'ok';
      reg.detalhe = (typeof r === 'string') ? r : (r ? JSON.stringify(r).slice(0, 300) : 'ok');
    } catch (e) {
      reg.estado = 'erro';
      reg.detalhe = String((e && e.message) || e).slice(0, 300);
      console.log('[NOTURNA] ✗ ' + nome + ': ' + reg.detalhe);
    }
    reg.ms = Date.now() - t0;
    _gravarUltima();
    const icone = { ok: '✓', pulado: '⏭️', parcial: '◐' }[reg.estado] || '✗';
    console.log('[NOTURNA] ' + icone + ' ' + nome + ' (' + Math.round(reg.ms / 1000) + 's) ' + reg.detalhe.slice(0, 120));
    return reg;
  }

  /* 27/12: com a de outra empresa rodando, espera a vez (`ctx.fila`; sem ela, roda direto). Esperando já conta como rodando: o segundo disparo é ignorado, e o serviço que
     reinicia nessa hora retoma do começo */
  /* o que escapar das etapas não deixa a madrugada "rodando" pra sempre (as noites seguintes seriam ignoradas) */
  const _comecar = (manual) => {
    const esperou = !!(ctx && ctx.fila && ctx.fila.quemEsta());
    const f = () => (esperou && !manual && require('./noturna-fila').naOperacao(((ctx && ctx.agora) || Date.now)()) ? _ficaPraProxima() : _rodar().catch((e) => { _not.rodando = false; _not.fim = new Date().toISOString(); _not.resumo = '⚠️ parou no meio: ' + String((e && e.message) || e).slice(0, 200); _gravarUltima(); throw e; }));
    return ctx && ctx.fila ? ctx.fila.naVez(ctx.nomeEmpresa || EMP, f) : f();
  };
  /* a vez chegou com a operação começando: o que já tinha rodado fica como está, e a tela diz por que parou aí */
  function _ficaPraProxima() {
    const cortada = !!_not.retomadas;
    Object.assign(_not, { rodando: false, resumo: '⚠️ ' + (cortada ? 'interrompida pelo reinício do serviço' : 'não rodou') + ' — a vez dela chegou depois das 5h45, com a operação começando: fica pra próxima noite' }, cortada ? { interrompida: true } : {});
    _gravarUltima(); console.log('[NOTURNA] ' + EMP + ': ' + _not.resumo);
    return _not;
  }
  async function rotinaNoturna(disparo) {
    if (_not.rodando) { console.log('[NOTURNA] já está rodando — ignorando'); return _not; }
    const na = ctx && ctx.fila ? ctx.fila.quemEsta() : null;
    _feitas = new Map(); _pulando = false;
    _not = { rodando: true, inicio: new Date().toISOString(), fim: null, disparo: disparo || 'cron', etapas: [], resumo: na ? 'esperando a madrugada de ' + na + ' terminar' : '' };
    _gravarUltima();
    return _comecar(disparo === 'manual');
  }
  /* 27/12: a madrugada desta noite foi cortada, ou nem começou? → 'retomada' | 'perdida' | null (não espera terminar) */
  /* 01/01/2027: a leitura dos anúncios do ML que um deploy cortou (o "Ler agora" do dia). Só quando a madrugada não tem o que continuar: ela relê os anúncios na vez dela */
  function _retomarAnuncios(agora) {
    const LA = require('../ml-anuncios-leitura'), dir = (ctx && ctx.cacheDir) || null; if (!dir || typeof ctx.garantirTokenML !== 'function' || !LA.autorizada(EMP) || !LA.vaiRetomar(dir, agora)) return null;
    const r = require('./contexto-fundo').emFundo(EMP + '.anuncios', () => LA.retomar({ empresa: EMP, CACHE_DIR: dir, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') }));
    if (!r || r.adiado) return null;
    r.then((t) => console.log('[' + EMP.toUpperCase() + ' anúncios] retomada: ' + t), (e) => console.error('[' + EMP.toUpperCase() + ' anúncios] retomada ✗ ' + ((e && e.message) || e)));
    return 'anuncios';
  }
  function retomar(agora) {
    if (_not.rodando) return null;
    const o = require('./noturna-fila').pendente(_not, horaDoCron(ctx && ctx.madrugada), agora == null ? Date.now() : agora);
    if (!o) return _retomarAnuncios(agora);
    /* rotina de fundo, como a do relógio: o porteiro do Bling a conhece pelo nome, e o serviço que está saindo não a começa */
    const r = require('./contexto-fundo').emFundo(EMP + '.noturna', () => (o === 'perdida' ? rotinaNoturna('o horário passou com o serviço reiniciando') : _continuar()));
    if (r && r.adiado) return null;
    r.catch((e) => console.error('[NOTURNA] ' + EMP + ' (' + o + '):', (e && e.message) || e));
    return o;
  }
  function _continuar() {
    const prontas = _not.etapas.filter((e) => e.estado !== 'rodando'), cortada = _not.etapas.find((e) => e.estado === 'rodando'), cortes = Object.assign({}, _not.cortes);
    if (cortada) cortes[cortada.nome] = (cortes[cortada.nome] || 0) + 1;
    _feitas = new Map(prontas.map((e) => [e.nome, e])); _pulando = true;
    _not = { rodando: true, inicio: _not.inicio, fim: null, disparo: _not.disparo, etapas: prontas, cortes, retomadas: (_not.retomadas || 0) + 1, retomada_em: new Date().toISOString(),
      resumo: 'o serviço reiniciou no meio' + (cortada ? ' de "' + cortada.nome + '"' : '') + ' — continuando de onde parou' };
    _gravarUltima();
    return _comecar();
  }

  async function _rodar() {
    if (!_not.retomadas) _not.inicio = new Date().toISOString();
    if (/^esperando/.test(_not.resumo)) _not.resumo = '';
    _gravarUltima();
    console.log('[NOTURNA] ═══ começando (' + _not.disparo + ') ═══');

    // 1. extrato oficial do ML — a fonte da cascata
    await etapa('billing do ML', async () => {
      /* 24/12 (Codex #1746): pela vez da fatura — com o "Refazer tudo" lendo, esta cede (ele relê todos os períodos) */
      const r = await require('./refazer-historico').lerAgendada(EMP, () => mlBillingSync(2));
      if (r === 'adiada') return 'PULADO: o "Refazer tudo" está lendo a fatura inteira';
      return r && (r.linhas != null ? (r.linhas + ' tarifas') : 'ok');
    });
    await dorme(4000);

    // 16/08 (Codex #105) — FINANCEIRO DO TIKTOK, ANTES do backfill: o backfill lê este cache
    // para gravar a tarifa real e a hora da venda. Se rodasse depois, o dado novo só entraria
    // no histórico na noite seguinte — e o pedido já teria saído da janela de 3 dias.
    // Sem isto o cache só era atualizado quando
    // alguém abria a URL na mão: pedido novo ficava sem tarifa real E sem hora da venda no
    // painel, e o recurso ia silenciosamente parando de funcionar conforme o cache envelhecia.
    /* 30/08 — JANELA LONGA (o dono cobrou o retrabalho manual): 35 dias não alcança a ação
       tardia do TikTok — mediação e estorno chegam semanas depois da venda. 120 cobre o
       ciclo real; a coleta é por id, então repetir não duplica. */
    const DIAS_TIKTOK = Number(process.env.TIKTOK_FINANCEIRO_DIAS) || 120;
    if (typeof coletarFinanceiroTikTok === 'function') {
      await etapa('financeiro do TikTok (' + DIAS_TIKTOK + ' dias)', async () => {
        const r = await coletarFinanceiroTikTok(DIAS_TIKTOK);
        if (!r || r.ok === false) throw new Error('coleta do TikTok falhou' + (r && r.erro ? ': ' + r.erro : ''));
        return r.pedidos_novos + ' pedido(s) novo(s) · ' + r.guardados + ' no total' +
               (r.nao_fecharam ? ' ⚠️ ' + r.nao_fecharam + ' não fecharam a identidade' : '');
      });
      await dorme(2000);
    }

    /* 29/12 — OS PAGAMENTOS DO TIKTOK (lib/tiktok-pagamentos): o que ele diz que pagou, pra conferir com o extrato do banco no Financeiro */
    try {
      const pagTk = require('../tiktok-pagamentos');
      await etapa('pagamentos do TikTok', async () => { const r = await pagTk.coletar(EMP); if (r.erro) throw new Error(r.erro); return pagTk.texto(r); });
      await dorme(2000);
    } catch (e) {
      console.error('[noturna] pagamentos do TikTok não rodaram:', e.message);
    }

    /* 30/12 — A VENDA ANTIGA DO TIKTOK QUE NUNCA FOI PAGA (lib/tiktok-sem-pagamento): perdida, cancelada, entregue ou já compensada — depois do financeiro, que é de onde se sabe o que foi pago */
    try {
      const semPg = require('../tiktok-sem-pagamento');
      if (semPg.ligado(EMP)) {
        await etapa('vendas do TikTok sem pagamento', async () => { const r = await semPg.coletar(EMP); if (r.erro && r.vendas === undefined) throw new Error(r.erro); return semPg.texto(r); });
        await dorme(2000);
      }
    } catch (e) {
      console.error('[noturna] vendas do TikTok sem pagamento não rodaram:', e.message);
    }

    /* 30/12 — O EXTRATO DO MERCADO PAGO (lib/financas-mp-api): o mês que fechou entra sozinho no Financeiro, pela API, com a prova do saldo */
    try {
      const mpApi = require('../financas-mp-api');
      if (mpApi.ligado(EMP)) {
        await etapa('extrato do Mercado Pago', async () => { const r = await mpApi.coletar(EMP); if (r.erro) throw new Error(r.erro); return mpApi.texto(r); });
        await dorme(2000);
      }
    } catch (e) {
      console.error('[noturna] extrato do Mercado Pago não rodou:', e.message);
    }

    /* 30/12 — O EXTRATO DO BANCO DO BRASIL (lib/financas-bb-api): igual, com a credencial da empresa no Render. Cada consulta é cobrada: o mês guardado não é pedido de novo */
    try {
      const bbApi = require('../financas-bb-api');
      if (bbApi.ligado(EMP)) {
        await etapa('extrato do Banco do Brasil', async () => { const r = await bbApi.coletar(EMP); if (r.erro) throw new Error(r.erro); return bbApi.texto(r); });
        await dorme(2000);
      }
    } catch (e) {
      console.error('[noturna] extrato do Banco do Brasil não rodou:', e.message);
    }

    /* 30/08 — DEVOLUÇÕES DO TIKTOK, AUTOMÁTICAS (antes era tudo na mão: o dono tinha que
       chamar coletar, depois eventos, 25 por vez, toda vez que quisesse o número). Agora a
       noturna faz as duas coisas: coleta as devoluções da janela e completa a linha do
       tempo (postagem, reembolso, revelia) das que ainda não têm. Sem isso, a linha do
       dashboard envelhece sozinha e volta a exigir trabalho manual. */
    /* 26/10: a coleta e a linha do tempo das devoluções do TikTok são a peça única lib/tiktok-devolucoes-rotina (o mesmo
       código que estava aqui e na outra madrugada — e que a GOOD agora também roda); as etapas e os textos são os mesmos */
    try {
      const rotDev = require('../tiktok-devolucoes-rotina');
      await etapa('devoluções do TikTok (' + DIAS_TIKTOK + ' dias)', async () => {
        const r = await rotDev.coletar(EMP, DIAS_TIKTOK);
        if (!r || r.erro) throw new Error('coleta de devoluções falhou' + (r && r.erro ? ': ' + r.erro : ''));
        return rotDev.textoColeta(r);
      });
      await dorme(2000);
      await etapa('linha do tempo das devoluções do TikTok', async () => rotDev.textoLinha(await rotDev.completarLinhaDoTempo(EMP)));
      await dorme(2000);
    } catch (e) {
      console.error('[noturna] devoluções do TikTok não rodaram:', e.message);
    }

    /* 30/08 — CANCELAMENTOS DO MAGALU (o card do dashboard dependia de coleta MANUAL, e
       dado que só existe se alguém lembrar de rodar foi o problema que passamos o dia
       consertando). 120 dias: o estorno do Magalu chega semanas depois da venda, e a data
       que vale é a dele, não a da compra. */
    try {
      const magalu = require('../../magalu-oauth');
      if (typeof magalu.coletarCancelados === 'function') {
        const DIAS_MG = Number(process.env.MAGALU_CANCELADOS_DIAS) || 120;
        await etapa('cancelamentos do Magalu (' + DIAS_MG + ' dias)', async () => {
          const r = await magalu.coletarCancelados(EMP, DIAS_MG);
          if (!r || r.ok === false) throw new Error('coleta falhou' + (r && r.erro ? ': ' + r.erro : ''));
          return r.vistos + ' visto(s) · ' + r.novos + ' novo(s)' + (r.truncou ? ' ⚠️ varredura truncada' : '');
        });
        await dorme(2000);
      }
    } catch (e) {
      console.error('[noturna] cancelamentos do Magalu não rodaram:', e.message);
    }


    // 2. histórico dos últimos 3 dias, já com o billing fresco
    await etapa('backfill dos últimos 3 dias', async () => {
      /* 05/09 — A NOTURNA CEDE. Ela roda às 3:30 e faz o backfill dos últimos 3 dias; quando
         o dono está rodando um MÊS de histórico à noite (o único horário em que pode, por
         causa da cota do Bling), ela assumia o estado e matava a rodada dele no meio. Hoje
         isso aconteceu: julho morreu aos 20 minutos porque a noturna começou. Ela roda todo
         dia — o mês de histórico não. Havendo backfill em curso, esta etapa se declara
         pulada e a noite segue nas outras. */
      const _est = (typeof backfillEstado === 'function') ? backfillEstado() : null;
      if (_est && _est.rodando) {
        console.log('[noturna] backfill de ' + _est.de + ' a ' + _est.ate + ' em curso — pulei os 3 dias pra não atropelar');
        return 'PULADO: backfill manual em curso (' + _est.de + ' a ' + _est.ate + ')';
      }
      const rB = await backfillVendas(hojeMenos(3), hojeMenos(0), EMP);
      // Codex (#105): o retorno era ignorado — se a trava do canário adiasse o backfill, a
      // etapa dizia "concluída" e a única atualização diária do histórico sumia em silêncio.
      if (rB && rB.ok === false) throw new Error('backfill ADIADO: ' + (rB.msg || 'motivo não informado'));
      return 'periodo ' + hojeMenos(3) + ' a ' + hojeMenos(0);
    });
    await dorme(4000);

    /* 14/10 — RESGATE: pedido que nasce hoje com data de venda de 3+ dias atrás (boleto/Pix que
       demorou a aprovar; o Bling copia do ML a data do clique) fica fora da janela acima PARA
       SEMPRE. Caso real: venda ML 2000018908624178, pedido 123645, R$ 6.997,90. Toda noite:
       lista o Bling por data de ALTERAÇÃO dos últimos 3 dias e, dos pedidos com data de venda
       anterior à janela, confere quais não estão no histórico — cada dia desses roda o backfill
       de produção de novo. Domingo: 60 dias por data da venda, pra pegar quem já ficou de fora. */
    if (typeof resgatarHistorico === 'function') {
      const _plano = require('./backfill-resgate').planoDaNoturna();
      /* Codex #683 r6 (P2): no modo alteracao a janela tem que ser a MESMA do backfill acima
         (hojeMenos, UTC) — entre 21h e 0h em SP os dois calendarios divergem e um dia ficaria
         fora dos dois. A varredura de domingo segue no calendario de SP */
      if (_plano.por === 'alteracao') { _plano.de = hojeMenos(3); _plano.ate = hojeMenos(0); }
      await etapa('resgate do histórico (' + _plano.rotulo + ')', async () => {
        const r = await resgatarHistorico(_plano);
        if (!r || r.ok === false) throw new Error('não deu pra resgatar: ' + ((r && r.erro) || 'sem resposta') + (r && r.adiados && r.adiados.length ? ' | adiados: ' + r.adiados.length + ' dia(s)' : ''));
        /* Codex #683 r3 (P2): dia que veio so do memo de adiados nao conta em `faltando` — o
           "nada faltando" so vale se tambem nao sobrou nada adiado */
        const _adi = (r.adiados || []).length;
        if (!r.faltando && !_adi && !(r.resgatados || []).length) return 'nada faltando (' + r.candidatos + ' pedido(s) conferido(s))';
        const txt = r.faltando + ' pedido(s) novo(s)' + (r.adiados_do_memo ? ' + ' + r.adiados_do_memo + ' dia(s) do memo' : '') + ' em ' + (r.dias || []).length + ' dia(s): resgatados ' + ((r.resgatados || []).join(', ') || 'nenhum');
        if (r.adiados && r.adiados.length) throw new Error(txt + ' | ADIADOS ' + r.adiados.join(', ') + (r.ultimo_erro ? ' (' + r.ultimo_erro + ')' : ' (teto da noite)'));
        return txt;
      });
      await dorme(4000);
    }

    /* 27/12 — A VENDA DO MERCADO LIVRE QUE FICOU SEM FRETE (lib/checkout/ml-frete-que-faltava): pergunta ao ML quanto a loja pagou no envio dela e corrige a
       linha, sem o Bling. Vem ANTES do Flex: a que o ML diz que é Flex sai daqui com o motoboy, e a etapa seguinte desconta o repasse */
    if (ctx && ctx.freteMl) {
      await etapa('frete que faltava do Mercado Livre', () => ctx.freteMl.rodar());
      await dorme(1000);
    }

    /* 27/12 — O FLEX DO MERCADO LIVRE CERTO NO HISTÓRICO (lib/checkout/flex-historico-acerto): o que o ML repassou entra no frete de cada venda, corrigido
       na linha, sem o Bling. Até 26/12 esta etapa vinha depois de tudo e mandava o Bling refazer 3 dias por noite: não dava conta, e na noite em que o
       serviço reinicia às 4h nem terminava. Agora é logo depois dos 3 dias, que é quando a venda nova entra */
    if (ctx && ctx.flexHistorico) {
      await etapa('repasse do Flex do Mercado Livre', () => ctx.flexHistorico.rodar());
      await dorme(1000);
    }

    /* 27/12 — O FRETE QUE A LOJA CONTRATA (lib/checkout/etiqueta-frete-bling): nas vendas da Leroy, o custo é o da etiqueta comprada pelo Bling (Melhor Envio) */
    if (ctx && ctx.freteDaEtiqueta) {
      await etapa('valor da etiqueta nas vendas da Leroy', () => ctx.freteDaEtiqueta.rodar());
      await dorme(1000);
    }

    /* 27/12 — O EXTRATO DO PORTAL DA LEROY (lib/checkout/mirakl-extrato): a comissão cobrada de verdade nas vendas, pela API (só leitura). Só na empresa com a chave no Render */
    if (ctx && ctx.extratoMirakl) {
      await etapa('extrato da Leroy', () => ctx.extratoMirakl.rodar());
      await dorme(1000);
    }

    /* 27/12 — O FRETE DA AMAZON PELA TABELA DELA (lib/checkout/amazon-frete): a venda sem frete volta pra conta, e o frete do comprador deixa de ser custo */
    if (ctx && ctx.freteAmazon) {
      await etapa('frete da Amazon', () => ctx.freteAmazon.rodar());
      await dorme(1000);
    }

    /* 27/12 — O PESO E A MEDIDA DOS PRODUTOS DO MAGALU (lib/checkout/medidas-da-noite): a venda de R$ 79 pra cima precisa deles pro frete previsto; a tela só buscava 8 por vez */
    if (ctx && ctx.medidasDaNoite) {
      await etapa('peso e medida dos produtos do Magalu', () => ctx.medidasDaNoite.rodar());
      await dorme(1000);
    }

    /* 01/01/2027 — PRA QUE ESTADOS A LOJA VENDE (lib/checkout/imposto-medio): no Lucro Presumido o imposto é o do estado do cliente, e as calculadoras de preço usam a média. Só na empresa que
       está nele; lê o histórico (nada vai ao Bling), depois do backfill da noite */
    if (ctx && ctx.impostoMedio && ctx.impostoMedio.precisa()) {
      await etapa('vendas por estado (imposto médio)', () => ctx.impostoMedio.rodar());
      await dorme(1000);
    }

    // 3. tarifa REAL nos bipados — janela LARGA (o cron antigo só via 14 dias)
    await etapa('pesca de tarifas do ML (60 dias)', async () => {
      return textoDaPesca(await mlSyncFees(60));
    });
    await dorme(4000);

    // 4. venda cancelada sai do histórico
    await etapa('varredura de cancelados (45 dias)', async () => {
      await varrerCancelados(45, EMP);
      return 'disparada';
    });
    await dorme(4000);

    // 4a. MERCADO LIVRE: devoluções (13/12 — Codex, revisão de 13/12, 6.1). A Shopee e o TikTok já tinham a etapa; a do ML
    // só rodava quando alguém abria a URL (/ml-devolucoes-coletar) — e o painel envelhecia calado. A coleta é por id da
    // reclamação: repetir não duplica. É aqui também que o que estava guardado pela regra antiga do valor (o 1º item ×
    // a quantidade comprada) é refeito, até 400 por noite — o texto da etapa traz o antes e o depois (lib/ml-devolucoes).
    if (typeof coletarDevolucoesML === 'function') {
      await etapa('devoluções do Mercado Livre (60 dias)', async () => {
        const r = await coletarDevolucoesML(60);
        const txt = require('../ml-devolucoes').textoDaColeta(r);
        if (!r || !r.ok) throw new Error('coleta incompleta — ' + txt + ' | ' + ((r && r.erro) || 'sem resposta'));
        return txt;
      });
      await dorme(3000);
    }

    // 4b. SHOPEE: devoluções e carteira (06/08)
    // A Shopee so aceita janela de 15 dias, entao os coletores varrem em janelas e
    // guardam no disco por chave unica — rodar de novo nao duplica. Devolucoes trazem
    // SKU e motivo; a carteira traz ads, ajustes e reembolsos, que nao passam pelo Bling.
    if (typeof coletarDevolucoes === 'function') {
      await etapa('devoluções da Shopee (45 dias)', async () => {
        const r = await coletarDevolucoes(45);
        /* 14/11 — PEGO NA MADRUGADA REAL (Girassol e AMB): a coleta voltou "0 novas de 0 vistas … | janela … pagina 0: sem
           resposta" e a etapa saiu como OK — o resumo da AMB dizia "✅ todas as etapas concluídas" com uma coleta que não
           trouxe nada. Os coletores da Shopee não lançam: devolvem `erro` quando uma janela fica sem resposta. Mesma regra
           que os ads já seguem, logo abaixo (qualquer erro reprova): a etapa vira ERRO e entra no resumo, com a contagem do
           que conseguiu ler junto. O que foi lido já está gravado — nada se perde por acusar. */
        if (r && r.erro) throw new Error('coleta incompleta — ' + r.novas + ' novas de ' + r.vistas + ' vistas · ' + r.guardadas + ' no total | ' + r.erro);
        return r ? (r.novas + ' novas de ' + r.vistas + ' vistas · ' + r.guardadas + ' no total') : 'ok';
      });
      await dorme(3000);
    }
    if (typeof coletarCarteira === 'function') {
      await etapa('carteira da Shopee (30 dias)', async () => {
        const r = await coletarCarteira(30);
        if (r && r.erro) throw new Error('coleta incompleta — ' + r.novas + ' novas de ' + r.vistas + ' vistas · ' + r.guardadas + ' no total | ' + r.erro);   /* 14/11: idem */
        /* 28/12 (F6 do Financeiro): a tela mostra os saques do ano. Enquanto a coleta não garante uns 6 meses, pergunta os 180 dias; quando vem, os 30 de cada noite
           emendam e ele não pergunta mais (Codex #2299: parar com 45 dias desistia do histórico). O que não vier não reprova a etapa: os 30 dias estão certos, e amanhã tenta de novo */
        let antes = ''; if (r && r.desde && Date.now() - Date.parse(r.desde) < 170 * 86400000) { const h = await coletarCarteira(180).catch((e) => ({ erro: String((e && e.message) || e).slice(0, 120) })); antes = h && h.erro ? ' · histórico: ' + h.erro : ' · histórico de 180 dias lido'; }
        return r ? (r.novas + ' novas de ' + r.vistas + ' vistas · ' + r.guardadas + ' no total' + antes) : 'ok';
      });
      await dorme(3000);
    }
    /* 31/12: as vendas que a Shopee desfez (devolvidas ou canceladas), pelo repasse de cada uma (lib/shopee-vendas-desfeitas): as devolvidas inteiras e as canceladas saem do faturamento e do lucro. Nada vai ao Bling */
    if (ctx && ctx.desfeitasShopee) {
      await etapa('vendas desfeitas da Shopee', () => ctx.desfeitasShopee.rodar());
      await dorme(1000);
    }
    /* 01/01/2027: e as do TikTok, pelo extrato que esta madrugada já guardou (lib/tiktok-vendas-desfeitas); só a situação das que faltam é perguntada a ele */
    if (ctx && ctx.desfeitasTikTok && ctx.desfeitasTikTok.ligado()) {
      await etapa('vendas desfeitas do TikTok', () => ctx.desfeitasTikTok.rodar());
      await dorme(1000);
    }
    // 14/08 (Codex no PR#70): o card de Ads lia só o arquivo, e nenhuma rotina o atualizava —
    // o número ficaria congelado na última coleta manual enquanto o resto da Shopee seguia
    // fresco. Agora a coleta de ads é etapa da noturna, como devoluções e carteira.
    // 18/08 — corrige a tarifa do TikTok das vendas que JÁ liquidaram. Roda depois do
    // backfill de propósito: o backfill grava a venda nova (com a tarifa do Bling, porque o
    // extrato ainda não existe) e esta etapa volta nas antigas cujo extrato já saiu. Sem
    // isso, a única correção era rodar o backfill do período inteiro de novo.
    if (typeof completarTarifaTikTok === 'function') {
      /* 29/12 — a mesma janela da coleta (DIAS_TIKTOK): eram 45 dias, e a venda que o TikTok só pagou depois disso (mediação, estorno)
         ficava sem a tarifa, e a margem dela em aberto, pra sempre — com o extrato já guardado aqui */
      await etapa('completar tarifa do TikTok (' + DIAS_TIKTOK + ' dias)', async () => {
        /* Codex #749: a correção lê os ids das linhas do histórico e corrige uma a uma; um backfill da empresa rodando ao
           mesmo tempo TROCA essas linhas (ids novos, correção perdida). Com backfill em curso, pula pro próximo dia — a
           GOOD tinha esse cuidado nas tarefas soltas; agora vale pras três. */
        const _estC = (typeof backfillEstado === 'function') ? backfillEstado() : null;
        if (_estC && _estC.rodando) return 'PULADO: backfill em curso (' + (_estC.de || '?') + ' a ' + (_estC.ate || '?') + ') — a correção mexe no histórico, fica pro próximo dia';
        const r = await completarTarifaTikTok(DIAS_TIKTOK);
        if (!r || r.ok === false) throw new Error((r && r.erro) || 'falhou');
        if (r.falhas) throw new Error(r.falhas + ' linha(s) não gravaram' + (r.pedidos_pela_metade ? ' (' + r.pedidos_pela_metade + ' pedido(s) pela metade)' : '') + '; gravaram ' + (r.linhas_atualizadas || 0) + ', e as que faltam voltam na próxima');
        return r.pedidos_corrigidos + ' pedido(s) corrigido(s) · R$ ' + r.tarifa_a_mais_reconhecida.toFixed(2) +
               ' de tarifa reconhecida · ' + r.sem_financeiro_ainda + ' ainda sem extrato' +
               (r.com_o_frete_previsto ? ' (' + r.com_o_frete_previsto + ' entraram no lucro com o frete previsto)' : '') +
               (r.sairam_da_espera ? ' · ' + r.sairam_da_espera + ' passaram de 45 dias sem extrato e saíram do lucro' : '') +
               (r.mudaram_no_meio ? ' · ' + r.mudaram_no_meio + ' mudaram durante a leitura (ficam pra próxima)' : '');
      });
      await dorme(2000);
    }

    // 16/08 — CANÁRIO MARKETPLACE × BLING. Pedido do Diego depois do token Bling↔Shopee
    // vencer em silêncio e esconder 28 pedidos: "o Bling não é o rei, quem manda é o
    // marketplace". A etapa FALHA quando há venda que não chegou ao Bling — assim o alerta
    // aparece no resumo da noturna em vez de depender de alguém abrir uma URL.
    if (typeof conferirMarketplaces === 'function') {
      /* 13/10: 3 dias toda noite e 30 no domingo — a regra mora em lib/canario-marketplace.js */
      const _diasCan = require('../canario-marketplace').diasDaNoturna();
      await etapa('canário marketplace × Bling (' + _diasCan + ' dias)', async () => {
        const r = await conferirMarketplaces(_diasCan);
        if (!r || r.ok === false) throw new Error('não deu pra conferir: ' + ((r && r.erro) || 'sem resposta'));
        /* 26/10: o RESULTADO desta conferência vai pro conserto (recoloca no Bling as poucas vendas do ML que faltam e grava
           o histórico de onde o aviso do painel lê) — como a AMB. Antes o conserto estava ligado ao canário das INTEGRAÇÕES,
           que não devolve resultado nenhum: recebia nada, e o conserto da Girassol nunca rodou nem gravou histórico. */
        if (typeof consertarDoCanario === 'function') { try { await consertarDoCanario(r); } catch (e) { console.error('[' + EMP.toUpperCase() + ' canário] conserto:', e.message); } }
        const partes = Object.keys(r.por_canal || {}).map(k => {
          const v = r.por_canal[k] || {};
          if (v.verificado === false) return k + ': não verificado' + (v.erro ? ' (' + v.erro + ')' : '');
          /* 29/12: quantas ficaram sem confirmação, e por quê — "INDETERMINADO" sozinho não dizia o que consertar */
          const pq = Object.entries(v.por_que_nao_confirmadas || {}).map(([m, n]) => m + ': ' + n).join(', ');
          return k + ': ' + (v.faltando_no_bling || 0) + ' de ' + (v.no_marketplace || 0) + (v.nao_confirmadas ? ' · ' + v.nao_confirmadas + ' sem confirmação (' + pq + ')' : '');
        });
        if ((r.alertas || []).length) {
          throw new Error('VENDA FORA DO BLING → ' + r.alertas.map(a => a.canal + ': ' + a.faltando + ' pedido(s)').join(' · ') +
                          ' | reautorize a integração no Bling e rode o backfill do período');
        }
        // Codex (P1): canal NÃO VERIFICADO (erro, credencial ausente, lista truncada) não pode
        // sair como etapa cumprida — a noturna diria "tudo conferido" sem ter conferido.
        if ((r.nao_verificados || []).length) {
          throw new Error('INDETERMINADO — não consegui conferir: ' + r.nao_verificados.join(', ') +
                          ' (o resto: ' + partes.join(' · ') + ')');
        }
        return partes.join(' · ');
      });
      await dorme(2000);
    }
    if (typeof coletarAds === 'function') {
      await etapa('ads da Shopee (35 dias)', async () => {
        const r = await coletarAds(35);
        // Codex: `coletarAds` devolve {ok:false} em vez de lançar, e o `etapa` marcaria a
        // rodada como bem-sucedida — a noturna diria "conferido" com dado velho na tela.
        // Codex (2ª rodada): 35 dias = DUAS janelas, e `ok` fica true se qualquer uma trouxer
        // linhas — a etapa passaria com metade do período velho. Qualquer erro reprova.
        if (!r || r.ok === false || r.erro) throw new Error('coleta de ads incompleta' + (r && r.erro ? ': ' + r.erro : ''));
        return r.dias_novos + ' dia(s) novo(s) de ' + r.dias_vistos + ' vistos' + (r.erro ? ' | ' + r.erro : '');
      });
      await dorme(3000);
    }

    // 5. o bucket de imagens se mantém sozinho
    if (typeof podarExpedicao === 'function') {
      await etapa('poda do bucket de expedição (45 dias)', async () => {
        const r = await podarExpedicao(45, 3000);
        /* 14/11: a AMB entrega uma poda que só responde `{ pulado: '…roda na noturna da Girassol' }` (o bucket é um só) — e o
           status mostrava "undefined arquivos, undefined MB liberados". Diz o que é: não roda nesta empresa, e por quê. */
        if (r && r.pulado) return 'não roda nesta empresa — ' + r.pulado;
        if (!r) throw new Error('a poda não respondeu');
        const txt = r.apagados + ' arquivos, ' + r.mb + ' MB liberados';
        /* 26/12 (Codex A160/A161): sem a poda o depósito enche (1 GB) e a foto nova da Expedição para de subir — a noite tem que acusar */
        if (r.erro) throw new Error(txt + (r.candidatos ? ' (eram ' + r.candidatos + ' pra apagar)' : '') + ' | ' + r.erro);
        return txt + (r.teto ? ' · chegou no máximo da noite, o resto sai na próxima' : '');
      });
      await dorme(2000);
    }

    // 6. as APIs ainda respondem o que esperamos?
    if (typeof canarioCron === 'function') {
      await etapa('canário das integrações', async () => { await canarioCron(); return 'conferido'; });
    }
    /* 27/10 — os dias da Shopee que ficaram SEM REPASSE (o backfill anota; lib/checkout/repasse-pendente): refaz os
       mais antigos, até 3 por noite. Depois do canário das integrações de propósito: a prova da chave é desta noite —
       se a Shopee está recusando a chave, refazer só gastaria cota do Bling. 7 tentativas e o dia sai da lista. */
    /* o CONTEXTO da empresa (o `ctx` da fábrica — aqui dentro `arguments` seria o da rotina, não o da empresa) */
    const _cacheDirN = (ctx && ctx.cacheDir) || null;
    /* 14/11 — FOTO DA REPUTAÇÃO DO MERCADO LIVRE (lib/checkout/reputacao-ml). O ML só diz como a reputação está AGORA;
       pra o chat de análise responder "mudou? caiu?" é preciso ter guardado como estava. Uma leitura por noite (uma
       chamada ao ML, nenhuma ao Bling), gravada no cache da empresa. Só roda pra empresa que passou o token do ML dela.
       Se a leitura falha, a etapa aparece como ERRO: noite sem foto é dia sem histórico. */
    if (_cacheDirN && ctx && typeof ctx.garantirTokenML === 'function') {
      await etapa('foto da reputação do Mercado Livre', async () => {
        const _fsR = require('fs');
        return require('./reputacao-ml').fotoDaMadrugada({ CACHE_DIR: _cacheDirN, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch'),
          readJson: (f, pad) => { try { return JSON.parse(_fsR.readFileSync(f, 'utf8')); } catch (e) { return pad; } },
          writeJson: (f, o) => { const tmp = f + '.tmp'; _fsR.writeFileSync(tmp, JSON.stringify(o)); _fsR.renameSync(tmp, f); } });
      });
      await dorme(1000);
    }
    /* 15/11 — AS FOTOS DA CONTA: os anúncios do Mercado Livre (lib/checkout/anuncios-ml — quantos ativos, pausados,
       inativos, no Full) e a saúde da conta na Shopee (lib/checkout/saude-shopee — as métricas contra a meta,
       penalidades, punições). Como a reputação: os marketplaces só dizem o AGORA, e sem a foto de cada dia o chat não
       tem como responder "o que mudou". Poucas leituras por noite (5 ao ML, 8 à Shopee, nenhuma ao Bling). Cada uma só
       roda pra empresa que passou a peça dela; se a leitura falha, a etapa aparece como ERRO e a noite segue. */
    const _fotoDaConta = (peca, extra) => {
      const _fsC = require('fs');
      return require(peca).fotoDaMadrugada(Object.assign({ CACHE_DIR: _cacheDirN,
        readJson: (f, pad) => { try { return JSON.parse(_fsC.readFileSync(f, 'utf8')); } catch (e) { return pad; } },
        writeJson: (f, o) => { const tmp = f + '.tmp'; _fsC.writeFileSync(tmp, JSON.stringify(o)); _fsC.renameSync(tmp, f); } }, extra));
    };
    if (_cacheDirN && ctx && typeof ctx.garantirTokenML === 'function') {
      await etapa('foto dos anúncios do Mercado Livre', () => _fotoDaConta('./anuncios-ml', { garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') }));
      await dorme(1000);
    }
    /* 23/12/2026 — PRODUCT ADS DO MERCADO LIVRE, a leitura real de um dia (lib/ads-coleta). O dono autorizou na
       Girassol e na AMBTotal (docs/PRODUCT-ADS-LEITURA-AUTORIZACAO.md); nas outras empresas a etapa nem aparece. Só GET na API oficial,
       poucas chamadas, sem insistir no erro: "Só nao podemos ferir as normas do mlivre". */
    if (_cacheDirN && ctx && typeof ctx.garantirTokenML === 'function' && require('../ads-leitura').leituraRealAutorizada(EMP)) {
      await etapa('Product Ads do Mercado Livre (leitura do dia)', () => require('../ads-coleta').fotoDaMadrugada({ empresa: EMP, CACHE_DIR: _cacheDirN,
        garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') }));
      await dorme(1000);
      /* 25/12: e os dias que faltam pra trás, uns poucos por noite, do mais antigo (o que o ML vai apagar primeiro) */
      await etapa('Product Ads do Mercado Livre (dias que faltam)', async () => { const AC = require('../ads-coleta'); return AC.textoCompletar(await AC.completar({ empresa: EMP, CACHE_DIR: _cacheDirN, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch'), dorme, max: AC.POR_NOITE })); });
      await dorme(1000);
      /* 25/12: em que grupo de Ads está cada anúncio (só os novos e os perguntados há mais de uma semana) */
      await etapa('Product Ads do Mercado Livre (o grupo de cada anúncio)', async () => { const PA = require('../ads-por-anuncio'); return PA.texto(await PA.mapear({ empresa: EMP, CACHE_DIR: _cacheDirN, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch'), dorme })); });
      await dorme(1000);
    }
    if (_cacheDirN && ctx && typeof ctx.pedirAoSync === 'function') {
      await etapa('foto da saúde da conta na Shopee', () => _fotoDaConta('./saude-shopee', { pedirAoSync: ctx.pedirAoSync }));
      await dorme(1000);
    }
    /* 23/12 — as promoções do ML (o dono: "veja aí tb a central de promoções do MLivre … tentar entender o q já foi feito"):
       a foto do dia das promoções e dos anúncios de cada uma — só leitura (lib/ml-promocoes-leitura) */
    if (_cacheDirN && ctx && typeof ctx.garantirTokenML === 'function' && require('../ml-promocoes-leitura').ligada()) {
      await etapa('promoções do Mercado Livre (foto do dia)', () => require('../ml-promocoes-leitura').fotoDoDia({ empresa: EMP, CACHE_DIR: _cacheDirN,
        garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') }));
      await dorme(1000);
    }
    /* 25/12 — os anúncios ativos do ML com o que a margem precisa (lib/ml-anuncios-leitura): só leitura, só nas empresas liberadas lá */
    if (_cacheDirN && ctx && typeof ctx.garantirTokenML === 'function' && require('../ml-anuncios-leitura').autorizada(EMP)) {
      await etapa('anúncios do Mercado Livre (margem no preço de hoje)', () => require('../ml-anuncios-leitura').fotoDoDia({ empresa: EMP, CACHE_DIR: _cacheDirN,
        garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') }));
      await dorme(1000);
    }
    if (_cacheDirN) {
      const _bfDia = (ctx && typeof ctx.backfillDia === 'function') ? ctx.backfillDia : ((d) => backfillVendas(d, d, EMP));
      await etapa('refazer dias da Shopee sem repasse', async () => {
        const rp = require('./repasse-pendente');
        const pend = rp.listar(_cacheDirN);
        if (!pend.length) return 'nenhum dia pendente';
        let prova = null;
        try { prova = JSON.parse(require('fs').readFileSync(require('path').join(_cacheDirN, require('./aviso-chave-shopee').ARQ_PROVA), 'utf8')); } catch (e) { prova = null; }
        if (prova && prova.recusou) return 'PULADO: a Shopee está recusando a chave (' + String(prova.recusou).slice(0, 60) + ') — ' + pend.length + ' dia(s) seguem pendentes';
        const est = (typeof backfillEstado === 'function') ? backfillEstado() : null;
        if (est && est.rodando) return 'PULADO: backfill em curso — ' + pend.length + ' dia(s) seguem pendentes';
        const desisti = [];
        for (const pd of pend) if (Number(pd.tentativas || 0) >= rp.MAX_TENTATIVAS) { rp.desistir(_cacheDirN, pd.dia); desisti.push(pd.dia); }
        if (desisti.length) console.error('[' + EMP.toUpperCase() + ' noturna] repasse da Shopee: desisti de ' + desisti.join(', ') + ' (' + rp.MAX_TENTATIVAS + ' tentativas)');
        const feitos = [];
        let falhas = 0;
        /* Codex #755: a tentativa conta ANTES de rodar (a que aborta também) e a escolha vai por quem foi tentado há mais
           tempo — dias que sempre abortam não travam os outros; e se algum dia não foi refeito, a etapa ACUSA (erro) */
        for (const pd of rp.paraRefazer(_cacheDirN, rp.MAX_POR_NOITE)) {
          rp.marcarTentativa(_cacheDirN, pd.dia);
          let r = null;
          try { r = await _bfDia(pd.dia); } catch (e) { r = { ok: false, msg: e.message }; }
          const ok = !!(r && r.ok !== false && r.desfecho !== 'abortado' && r.desfecho !== 'com_erros' && r.desfecho !== 'erro');
          if (!ok) falhas++;
          feitos.push(pd.dia + ': ' + (ok ? 'refeito' : ('não rodou (' + ((r && (r.msg || r.desfecho)) || 'sem resposta') + ')')));
          await dorme(2000);
        }
        const txt = feitos.join(' · ') + (desisti.length ? ' · desisti de ' + desisti.join(', ') : '') + ' · restam ' + rp.listar(_cacheDirN).length;
        if (falhas) throw new Error(falhas + ' de ' + feitos.length + ' dia(s) não refeito(s) — ' + txt);
        return txt;
      });
    }
    /* 16/12 (passo 6c2 do norte do estoque) — O QUE JÁ COUBE NO GALPÃO (lib/galpao-ja-coube; o dono: "aprender já do que o nosso
       estoquista já fazem hoje em dia"): o que a contagem achou em cada posição vira a capacidade observada daquela caixa naquele
       lugar, e só sobe. Só arquivos locais (nada do Bling): antes dos pesos e das fotos, que usam o Bling. Não leu (a contagem, as
       medidas, o arquivo do que já coube): a etapa diz o erro e nada é gravado por cima */
    if (ctx && ctx.jaCoubeGalpao) {
      await etapa('o que já coube no galpão', async () => {
        const J = require('../galpao-ja-coube'), r = await ctx.jaCoubeGalpao.rodar();
        if (!r || r.ok !== true) throw new Error(J.texto(r));
        return J.texto(r);
      });
    }
    /* 16/12 (passo 6d do norte do estoque) — A COMPOSIÇÃO DOS KITS VENDIDOS (lib/galpao-kits; o dono: "Kit é virtual no bling. Nao
       conta como produto mesmo, tanto q na Nf lança os produtos únicos qdo vende"): cada SKU vendido nos últimos 90 dias (o histórico
       de vendas da empresa) — produto único ou kit, e os produtos do kit — pro giro de cada produto único. O contado no galpão e o kit
       que já passou pelo checkout saem sem o Bling; o resto, pelo porteiro, com teto por noite. O Bling que pára no meio: o lido fica,
       e a etapa diz (erro). A empresa com o WMS desligado (a ficha) não gasta cota com isso. Antes dos pesos e das fotos */
    if (ctx && ctx.kitsGalpao) {
      await etapa('a composição dos kits vendidos', async () => {
        if (ctx.galpao === false) return 'o WMS está desligado pra esta empresa (a ficha) — nada a desmontar';
        const K = require('../galpao-kits'), r = await ctx.kitsGalpao.rodar();
        if (!r || r.ok !== true || r.parou) throw new Error(K.texto(r));
        return K.texto(r);
      });
    }
    /* 16/12 (passo 6d do norte do estoque) — O GIRO E A CLASSE DE CADA PRODUTO ÚNICO (lib/galpao-giro): as visitas e as peças dos
       pedidos CONFERIDOS no checkout (o que saiu do galpão de verdade — a venda do Full não passa por aqui), com os kits desmontados
       pela composição da etapa de cima, e a classe A/B/C por visitas. Só arquivos locais. A empresa com o WMS desligado: nada */
    if (ctx && ctx.giroGalpao) {
      await etapa('o giro de cada produto', async () => {
        if (ctx.galpao === false) return 'o WMS está desligado pra esta empresa (a ficha) — sem giro';
        const G = require('../galpao-giro'), r = await ctx.giroGalpao.rodar();
        if (!r || r.ok !== true) throw new Error(G.texto(r));
        return G.texto(r);
      });
    }
    /* 19/12 (passo 8b3b do norte do estoque) — A LISTA DAS 🔁 TROCAS DE LUGAR DA SEMANA (lib/galpao-troca; o norte, 8b3: "a lista é de
       madrugada, nunca no horário do galpão"; D8: no sábado): o WMS da empresa calcula e guarda só no sábado (São Paulo) — nos outros
       dias, a da semana fica. Depois do giro (a classe nova); só arquivos locais. A conta que falha: a etapa diz, e a lista da semana
       passada fica. A empresa com o WMS desligado: nada */
    if (ctx && ctx.trocasGalpao) {
      await etapa('as 🔁 trocas de lugar da semana', async () => {
        if (ctx.galpao === false) return 'o WMS está desligado pra esta empresa (a ficha) — sem troca';
        const r = await ctx.trocasGalpao.rodar();
        if (!r || r.ok !== true) throw new Error((r && r.erro) || 'sem resposta');
        return String(r.texto || '');
      });
    }
    /* 19/12 (passo 10e1 do norte do estoque) — 📈 O RESULTADO DO GALPÃO, O DIA DE ONTEM (lib/galpao-resultado; o norte, 10e: "o galpão
       está melhorando?" — a semana contra a anterior): as visitas da separação por zona, as descidas da empilhadeira, as reposições
       (🔴/🟡), o guardado fora da sugestão e as recontagens que mudaram o número, gravados por dia (ontem; anteontem refeito). Só
       arquivos locais. O que não lê: a etapa diz, e nada é gravado por cima. A empresa com o WMS desligado: nada */
    if (ctx && ctx.resultadoGalpao) {
      await etapa('o 📈 resultado do galpão (ontem)', async () => {
        if (ctx.galpao === false) return 'o WMS está desligado pra esta empresa (a ficha) — sem resultado';
        const R = require('../galpao-resultado'), r = await ctx.resultadoGalpao.rodar();
        if (!r || r.ok !== true) throw new Error(R.texto(r));
        return R.texto(r);
      });
    }
    /* 12/12 — O PESO DE CADA PRODUTO CONTADO NO GALPÃO (lib/galpao-pesos; o dono: "Hj ja da pra saber os pesos e termos uma noção de
       cada predio? Depois a gente define os limites?"): o detalhe do produto no Bling, um por vez, só os contados — os nunca lidos, e
       depois só os que o Bling dá como alterados (o dono: "vai pegar mta cota … Nao da pra fazer igual?" às fotos). O Bling que pára no
       meio (o detalhe ou a lista dos alterados): o lido fica, e a etapa diz (erro). Antes das fotos, que ficam por último */
    if (ctx && ctx.pesosGalpao) {
      await etapa('pesos dos produtos do galpão', async () => {
        const G = require('../galpao-pesos'), r = await ctx.pesosGalpao.rodar();
        if (r && typeof r === 'object' && (r.parou || r.alterados_parou)) throw new Error(G.texto(r));
        return G.texto(r);
      });
    }
    /* 07/12 — AS FOTOS DOS PRODUTOS, DE UMA FONTE SÓ (lib/checkout/fotos-catalogo; o dono: "criar um mecanismo q atualize essas
       imagens, pra ficar sempre atualizado"): toda noite os produtos alterados no Bling, de 15 em 15 dias todos — a foto nova vai
       pro índice do catálogo (o WMS e a busca) e pro cache do dashboard e do Plano de Compra. Por último: as outras etapas da
       noite usam o Bling antes */
    if (ctx && ctx.fotosCatalogo) {
      await etapa('fotos do catálogo', async () => require('./fotos-catalogo').texto(await ctx.fotosCatalogo.rodar()));
    }

    const erros = _not.etapas.filter(e => e.estado === 'erro');
    const pulados = _not.etapas.filter(e => e.estado === 'pulado');
    const parciais = _not.etapas.filter(e => e.estado === 'parcial');
    const partesResumo = [], ressalva = parciais.length + ' etapa(s) com ressalva: ' + parciais.map(e => e.nome).join(', ');
    if (erros.length) partesResumo.push(erros.length + ' etapa(s) com erro: ' + erros.map(e => e.nome).join(', '));
    if (pulados.length) partesResumo.push(pulados.length + ' etapa(s) pulada(s): ' + pulados.map(e => e.nome).join(', '));
    if (parciais.length && partesResumo.length) partesResumo.push(ressalva);
    _not.resumo = partesResumo.length ? ('⚠️ ' + partesResumo.join(' · ')) : parciais.length ? '✅ todas as etapas rodaram · ' + ressalva : '✅ todas as etapas concluídas';
    _not.rodando = false;
    _not.fim = new Date().toISOString();
    _gravarUltima();
    console.log('[NOTURNA] ═══ fim — ' + _not.resumo + ' ═══');
    return _not;
  }

  const _promocoes = require('./rotas-promocoes-envio').criar({ prefixo: PREFIXO, empresa: EMP, json, ctx }), _anunciosProblema = require('./rotas-anuncios-problema').criar({ prefixo: PREFIXO, json, ctx }), _condicoes = require('./rotas-condicoes-venda').criar({ prefixo: PREFIXO, empresa: EMP, json, ctx });
  function rotas(req, res, urlObj) {
    const { method } = req;
    const p = urlObj.pathname;
    const k = lerChaveAdmin(req, urlObj);
    const s = validarSessao(req.headers['cookie']);
    const adm = (process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) || (s && ehAdmin(s));

    if (method === 'GET' && p === PREFIXO + '/noturna-status') {
      if (!adm) { json(res, 404, { error: 'not found' }); return true; }
      /* 17/11: o horário DESTA empresa (o contexto traz o cron do contrato); sem ele, não informa — dizia 03:30 pras três */
      const _h = horaDoCron(ctx && ctx.madrugada);
      json(res, 200, Object.assign({ ok: true, versao: VERSAO, horario: _h ? _h + ' (America/Sao_Paulo)' : null, registro: { grava: !_regFalhou, nao_grava_desde: _regFalhou && _regFalhou.desde, erro: _regFalhou && _regFalhou.erro, ilegivel_ao_subir: _regIlegivel } }, _not));
      return true;
    }

    /* 07/12 — AS FOTOS DO CATÁLOGO (lib/checkout/fotos-catalogo), na hora, pelo admin: o andamento e a última rodada; `?agora=1`
       roda já (os alterados e a varredura completa — o dono: "tem como rodar a varredura agora já pra testar?"), em segundo plano;
       `?alterados=AAAA-MM-DD` só mostra o que o Bling dá como alterado desde o dia, sem gravar (o dono: "acabei de alterar a
       foto no CM5 … consegue pesquisar e ver se o Bling sinalizou?") */
    if (method === 'GET' && p === PREFIXO + '/fotos-catalogo' && ctx && ctx.fotosCatalogo) {
      if (!adm) { json(res, 404, { error: 'not found' }); return true; }
      const F = ctx.fotosCatalogo, dia = urlObj.searchParams.get('alterados');
      if (dia != null) { F.alteradosDesde(dia).then((r) => json(res, r.ok ? 200 : 502, r), (e) => json(res, 500, { ok: false, erro: String((e && e.message) || e).slice(0, 200) })); return true; }
      if (urlObj.searchParams.get('agora') === '1') {
        if (F.estado().rodando) { json(res, 409, { ok: false, erro: 'já está rodando', estado: F.estado() }); return true; }
        const v = require('./varredura-a-mao').disparar({ empresa: EMP, servico: 'fotos-do-catalogo-a-mao', rodar: () => F.rodar({ completa: true }), texto: require('./fotos-catalogo').texto, mesmoNoGalpao: urlObj.searchParams.get('no_galpao') === '1' });
        json(res, v.status, v.corpo.ok ? Object.assign({ msg: 'atualizando as fotos do catálogo em segundo plano (os alterados e todos) — veja o resultado em ' + PREFIXO + '/fotos-catalogo' }, v.corpo) : v.corpo);
        return true;
      }
      json(res, 200, Object.assign({ ok: true }, F.estado()));
      return true;
    }
    /* 12/12 — OS PESOS DOS PRODUTOS DO GALPÃO (lib/galpao-pesos), pelo admin: o andamento (quantos contados, com peso, sem peso no
       Bling, a ler) e a última rodada; `?agora=1` roda já, em segundo plano (é a cota do Bling da conta: fora do horário do galpão) */
    if (method === 'GET' && p === PREFIXO + '/galpao-pesos' && ctx && ctx.pesosGalpao) {
      if (!adm) { json(res, 404, { error: 'not found' }); return true; }
      const G = ctx.pesosGalpao, e0 = G.estado();
      if (urlObj.searchParams.get('agora') === '1') {
        if (e0.ok && e0.rodando) { json(res, 409, { ok: false, erro: 'já está rodando', estado: e0 }); return true; }
        const v = require('./varredura-a-mao').disparar({ empresa: EMP, servico: 'pesos-do-galpao-a-mao', rodar: () => G.rodar(), texto: require('../galpao-pesos').texto, mesmoNoGalpao: urlObj.searchParams.get('no_galpao') === '1' });
        json(res, v.status, v.corpo.ok ? Object.assign({ msg: 'lendo os pesos dos produtos contados em segundo plano — veja o andamento em ' + PREFIXO + '/galpao-pesos' }, v.corpo) : v.corpo);
        return true;
      }
      /* (12/12) e a tabela do Bling guardada (lib/galpao-catalogo): quantos produtos e colunas, de quando (a empresa tem sempre a
         pasta; sem ela — só nos testes — não há tabela pra dizer) */
      const t = ctx.cacheDir ? require('../galpao-catalogo').estado(ctx.cacheDir) : null;
      json(res, e0.ok ? 200 : 500, Object.assign({}, e0, !t ? {} : t.ok ? { tabela: { produtos: t.produtos, colunas: t.colunas, planilha: t.planilha } } : { tabela_erro: t.erro }));
      return true;
    }
    /* 12/12 — A TABELA DO BLING GUARDADA (lib/galpao-catalogo — o dono: "Nao limite a tabela"), pelo admin: `?produto=` o ID do
       Bling ou o código → as colunas dele, como a planilha trouxe; sem `produto`, quantos produtos e colunas */
    if (method === 'GET' && p === PREFIXO + '/galpao-catalogo' && ctx && ctx.cacheDir) {
      if (!adm) { json(res, 404, { error: 'not found' }); return true; }
      const CAT = require('../galpao-catalogo'), q = String(urlObj.searchParams.get('produto') || '').trim().slice(0, 100);
      if (!q) { const t = CAT.estado(ctx.cacheDir); json(res, t.ok ? 200 : 500, t); return true; }
      const r = CAT.produto(ctx.cacheDir, q);
      if (!r.ok) { json(res, 500, r); return true; }
      json(res, r.produto ? 200 : 404, r.produto ? r : { ok: false, erro: 'o produto ' + q + ' não está na tabela guardada' });
      return true;
    }
    /* 12/12 — A PLANILHA DE PRODUTOS DO BLING (o dono: "Baixa a planilha do bling q ja vem com peso"), pelo admin (a ⚙️
       Configurações do WMS sobe): o .xls (ou o .csv — o dono, 12/12: "Pq nao ta deixando eu subir os csv?") como veio do Bling
       no corpo, `?nome=` o nome do arquivo (a hora da exportação) e `?quando=` a hora do arquivo no computador (quando o nome não tem). Lê (lib/planilha-xls, ou lib/planilha-csv), tira os produtos
       (galpao-pesos › daPlanilha) e grava (› importar). O .csv até 50 MB, o .xls até 16 MB (ver MAX_PLANILHA). */
    if (method === 'POST' && p === PREFIXO + '/galpao-pesos-planilha' && ctx && ctx.pesosGalpao) {
      if (!adm) { json(res, 404, { error: 'not found' }); return true; }
      const nome = String(urlObj.searchParams.get('nome') || '').slice(0, 200), G = require('../galpao-pesos');
      const quando = G.quandoDoNome(nome) || Number(urlObj.searchParams.get('quando')) || null;
      const quem = (s && String(s.nome || s)) || 'admin';
      const forcar = urlObj.searchParams.get('forcar') === '1';   /* (12/12: o "Subir mesmo assim" da que só parece de outra empresa) */
      /* o corpo direto num Buffer do tamanho que o navegador disse (Content-Length): o arquivo grande ocupa a memória uma vez só
         (o Buffer.concat dos pedaços tinha os dois juntos); sem o tamanho, ou se vier mais que o dito, os pedaços e o concat */
      const dito = Number(req.headers && req.headers['content-length']);
      let corpo = Number.isInteger(dito) && dito > 0 && dito <= MAX_PLANILHA ? Buffer.allocUnsafe(dito) : null, usado = 0;
      const partes = []; let tam = 0, grande = false;
      req.on('data', (c) => {
        if (grande) return;
        tam += c.length;
        if (tam > MAX_PLANILHA) { grande = true; partes.length = 0; corpo = null; return; }
        if (corpo && usado + c.length <= corpo.length) { c.copy(corpo, usado); usado += c.length; return; }
        if (corpo) { partes.push(corpo.subarray(0, usado)); corpo = null; }
        partes.push(c);
      });
      req.on('error', () => { if (!res.headersSent) json(res, 400, { ok: false, erro: 'o envio da planilha caiu no meio — tente de novo' }); });
      /* (Codex #1262: isto roda depois de rotas() responder — o que tombar aqui não tem quem pegue e derrubaria o processo; vira
         a resposta 500 dita) */
      req.on('end', () => {
        try {
          if (grande) { json(res, 413, { ok: false, erro: 'o arquivo passa de 50 MB — exporte do Bling em mais de um arquivo' }); return; }
          const buf = corpo ? corpo.subarray(0, usado) : Buffer.concat(partes), CSV = require('../planilha-csv'), CAT = require('../galpao-catalogo');
          const csv = CSV.pareceCsv(buf);
          if (!csv && buf.length > MAX_XLS) { json(res, 413, { ok: false, erro: 'o .xls passa de 16 MB — o Bling exporta o .xls em blocos de 1.000 produtos; pro arquivo grande, exporte em .csv' }); return; }
          const x = csv ? CSV.ler(buf, { colunas: CAT.colunasGuardadas }) : require('../planilha-xls').ler(buf);   /* (do .csv, as colunas da tabela — que têm as do peso) */
          if (!x.ok) { json(res, 400, { ok: false, erro: x.erro }); return; }
          const pl = G.daPlanilha(x.linhas);
          if (!pl.ok) { json(res, 400, { ok: false, erro: pl.erro }); return; }
          const r = ctx.pesosGalpao.importar(pl.produtos, { quando, quem, forcar });
          if (!r.ok) { json(res, r.status || 500, Object.assign({ ok: false, erro: r.erro }, r.confirmar ? { confirmar: true } : {})); return; }
          /* (12/12) a tabela inteira (lib/galpao-catalogo — o dono: "Nao limite a tabela"), depois dos pesos: a planilha recusada
             (de outra empresa, ou a que só parece e não foi confirmada) não chega aqui */
          let t = null;
          if (ctx.cacheDir) {
            try { t = CAT.importar(ctx.cacheDir, x.linhas, { quando, quem, arquivo: nome }); } catch (e) { t = { ok: false, erro: 'não consegui guardar a tabela (' + String((e && e.message) || e).slice(0, 120) + ')' }; }
          }
          console.log('[PESOS] ' + quem + ' subiu a planilha ' + nome + ': ' + r.gravados + ' de ' + r.produtos + ' produtos gravados' + (!t ? '' : t.ok ? ' · tabela: ' + t.gravados + ' produtos' : ' · ✗ tabela: ' + t.erro));
          json(res, 200, Object.assign({ arquivo: nome, linhas: pl.linhas, sem_codigo: pl.sem_codigo, repetidos: pl.repetidos }, r,
            !t ? {} : t.ok ? { tabela: { gravados: t.gravados, produtos: t.total, colunas: t.colunas } } : { tabela_erro: t.erro }));
        } catch (e) {
          console.log('[PESOS] ✗ a planilha ' + nome + ': ' + ((e && e.message) || e));
          if (!res.headersSent) json(res, 500, { ok: false, erro: 'não consegui gravar a planilha (' + String((e && e.message) || e).slice(0, 120) + ')' });
        }
      });
      return true;
    }

    /* 23/12/2026 — PRODUCT ADS NA HORA (o dono: "bora tentar agora, sem esperar madrugada"). Roda SÓ a leitura de Ads
       (lib/ads-coleta), não a madrugada inteira — que gasta cota do Bling no horário do galpão. As mesmas regras da etapa:
       só na empresa autorizada, uma tentativa por dia lido (a madrugada seguinte lê o dia seguinte). Sem `?agora=1` só mostra
       o que já foi lido — nada vai ao ML. Só admin. */
    /* 23/12 — as promoções do ML (só admin, só leitura): sem `agora`, a última foto resumida; `?agora=1` lê hoje em segundo
       plano (uma vez por dia — a madrugada também lê). `&dia=AAAA-MM-DD` devolve a foto inteira guardada daquele dia. */
    if (method === 'GET' && p === PREFIXO + '/promocoes-leitura') {
      if (!adm) { json(res, 404, { error: 'not found' }); return true; }
      const PL = require('../ml-promocoes-leitura');
      const _dirP = (ctx && ctx.cacheDir) || null;
      if (!_dirP || !ctx || typeof ctx.garantirTokenML !== 'function') { json(res, 503, { ok: false, erro: 'esta empresa está sem a pasta ou sem o token do Mercado Livre' }); return true; }
      const _diaP = urlObj.searchParams.get('dia');
      if (_diaP != null) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(_diaP)) { json(res, 400, { ok: false, erro: 'dia no formato AAAA-MM-DD' }); return true; }
        let fotoP = null;
        try { fotoP = JSON.parse(require('fs').readFileSync(require('path').join(_dirP, PL.PASTA, _diaP + '.json'), 'utf8')); } catch (e) { fotoP = null; }
        json(res, fotoP ? 200 : 404, fotoP ? Object.assign({ ok: true }, fotoP) : { ok: false, erro: 'sem foto das promoções de ' + _diaP });
        return true;
      }
      if (urlObj.searchParams.get('agora') === '1') {
        if (!PL.ligada()) { json(res, 403, { ok: false, erro: 'a leitura de promoções está desligada (ML_PROMOCOES_LEITURA)' }); return true; }
        if (_promoAgora && _promoAgora.rodando) { json(res, 409, { ok: false, erro: 'a leitura já está rodando', agora: _promoAgora }); return true; }
        _promoAgora = { rodando: true, inicio: new Date().toISOString(), resultado: null, erro: null };
        PL.fotoDoDia({ empresa: EMP, CACHE_DIR: _dirP, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') })
          .then((r) => { _promoAgora = Object.assign({}, _promoAgora, { rodando: false, fim: new Date().toISOString(), resultado: r }); },
            (e) => { _promoAgora = Object.assign({}, _promoAgora, { rodando: false, fim: new Date().toISOString(), erro: String((e && e.message) || e).slice(0, 300) }); });
        json(res, 202, { ok: true, msg: 'leitura das promoções disparada em segundo plano — abra de novo sem ?agora=1 pra ver o resultado', status: PREFIXO + '/promocoes-leitura' });
        return true;
      }
      json(res, 200, Object.assign({ ok: true, agora: _promoAgora }, PL.estado(_dirP)));
      return true;
    }
    /* 25/12 — o "Ler agora" da aba Margem (🤖 Agentes): a mesma leitura da madrugada, em segundo plano. Só admin; de novo só depois de 10 min */
    if (method === 'POST' && p === PREFIXO + '/agentes-margem-ler') {
      if (!adm) { json(res, 404, { ok: false, erro: 'não encontrado' }); return true; }
      const _csrfM = require('../http/acao-segura').recusaCsrf(req, method); if (_csrfM) { json(res, 403, { ok: false, erro: _csrfM }); return true; }
      const LA = require('../ml-anuncios-leitura'), _dirM = (ctx && ctx.cacheDir) || null;
      if (!LA.autorizada(EMP)) { json(res, 403, { ok: false, erro: 'a leitura dos anúncios ainda não está liberada pra esta empresa' }); return true; }
      if (!_dirM || typeof ctx.garantirTokenML !== 'function') { json(res, 503, { ok: false, erro: 'esta empresa está sem o acesso ao Mercado Livre' }); return true; }
      if (LA.rodando(_dirM)) { json(res, 409, { ok: false, erro: 'já está lendo' }); return true; }
      const _tM = LA.estado(_dirM).tentativa; if (_tM && !LA.cortada(_dirM) && Date.now() - Date.parse(_tM.inicio) < LA.REPETIR_MS) { json(res, 409, { ok: false, erro: 'acabou de ser lido: espere 10 minutos pra ler de novo' }); return true; }
      LA.fotoDoDia({ empresa: EMP, CACHE_DIR: _dirM, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') })
        .then((r) => console.log('[' + EMP.toUpperCase() + ' anúncios] ' + r), (e) => console.error('[' + EMP.toUpperCase() + ' anúncios] ✗ ' + ((e && e.message) || e)));
      json(res, 202, { ok: true }); return true;
    }
    /* 25/12 — a aba Ads: `-faltam` lê em segundo plano os dias que faltam (o botão); `-parcial` lê hoje e ontem agora (abrir "Hoje", "Ontem" ou "3 dias"),
       no máximo uma vez a cada 15 minutos. Só GET no ML, só admin, só onde a leitura de Ads está autorizada */
    if (method === 'POST' && (p === PREFIXO + '/agentes-ads-faltam' || p === PREFIXO + '/agentes-ads-parcial')) {
      if (!adm) { json(res, 404, { ok: false, erro: 'não encontrado' }); return true; }
      const _csrfF = require('../http/acao-segura').recusaCsrf(req, method); if (_csrfF) { json(res, 403, { ok: false, erro: _csrfF }); return true; }
      const AC = require('../ads-coleta'), _dirF = (ctx && ctx.cacheDir) || null;
      const _podeAds = require('../ads-leitura').leituraRealAutorizada(EMP); if (!_podeAds) { json(res, 403, { ok: false, erro: 'a leitura de Ads não está liberada pra esta empresa' }); return true; }
      if (!_dirF || typeof ctx.garantirTokenML !== 'function') { json(res, 503, { ok: false, erro: 'esta empresa está sem o acesso ao Mercado Livre' }); return true; }
      const _op = { empresa: EMP, CACHE_DIR: _dirF, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') };
      if (p === PREFIXO + '/agentes-ads-parcial') {
        AC.lerParciais(_op).then((r) => json(res, 200, Object.assign({ ok: true }, r)), (e) => json(res, 502, { ok: false, erro: 'o Mercado Livre não respondeu o Ads de hoje e ontem (' + String((e && e.message) || e).slice(0, 160) + ')' }));
        return true;
      }
      const PA = require('../ads-por-anuncio');
      if (AC.completando(_dirF) || PA.rodando(_dirF)) { json(res, 409, { ok: false, erro: 'já está lendo' }); return true; }
      if (AC.recusaRecente(_dirF)) { json(res, 429, { ok: false, erro: 'a última leitura no Mercado Livre falhou há pouco: espere 15 minutos e clique de novo' }); return true; }
      AC.completar(Object.assign({ max: AC.POR_CLIQUE }, _op)).then((r) => { console.log('[' + EMP.toUpperCase() + ' Ads] ' + AC.textoCompletar(r)); return PA.mapear(_op); }).then((r) => console.log('[' + EMP.toUpperCase() + ' Ads] ' + PA.texto(r))).catch((e) => console.error('[' + EMP.toUpperCase() + ' Ads] ✗ ' + ((e && e.message) || e)));
      json(res, 202, { ok: true }); return true;
    }
    /* 26/12 — o "Ler agora" da aba Promoções: a mesma leitura da madrugada, em segundo plano (a promoção nova do ML, ou a noite que falhou). Só admin */
    if (method === 'POST' && p === PREFIXO + '/agentes-promo-ler') {
      if (!adm) { json(res, 404, { ok: false, erro: 'não encontrado' }); return true; }
      const _csrfL = require('../http/acao-segura').recusaCsrf(req, method); if (_csrfL) { json(res, 403, { ok: false, erro: _csrfL }); return true; }
      const PL = require('../ml-promocoes-leitura'), _dirL = (ctx && ctx.cacheDir) || null;
      if (!_dirL || typeof ctx.garantirTokenML !== 'function') { json(res, 503, { ok: false, erro: 'esta empresa está sem o acesso ao Mercado Livre' }); return true; }
      const _naoL = PL.naoPodeLer(_dirL); if (_naoL) { json(res, 409, { ok: false, erro: _naoL }); return true; }
      PL.fotoDoDia({ refazer: true, empresa: EMP, CACHE_DIR: _dirL, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') })
        .then((r) => console.log('[' + EMP.toUpperCase() + ' promoções] ' + r), (e) => console.error('[' + EMP.toUpperCase() + ' promoções] ✗ ' + ((e && e.message) || e)));
      json(res, 202, { ok: true }); return true;
    }
    /* 25 e 26/12 — promoções do ML: a revisão (só lê) e o envio (escreve, com o clique do dono) */
    if (_anunciosProblema(req, res, urlObj, adm) || _condicoes(req, res, urlObj, adm)) return true;
    if (_promocoes(req, res, urlObj, { adm, quem: s ? String((s && s.nome) || s) : 'chave de admin' })) return true;
    /* 25/12 — a margem mínima da empresa, digitada na aba Margem: só grava a mínima (não liga agente nenhum). Só admin */
    if (method === 'POST' && p === PREFIXO + '/agentes-margem-minima') {
      if (!adm) { json(res, 404, { ok: false, erro: 'não encontrado' }); return true; }
      const _csrfN = require('../http/acao-segura').recusaCsrf(req, method); if (_csrfN) { json(res, 403, { ok: false, erro: _csrfN }); return true; }
      const _dirN = (ctx && ctx.cacheDir) || null, _n = (k) => { const t = urlObj.searchParams.get(k); return /^\d{1,6}(\.\d{1,2})?$/.test(t || '') ? Number(t) : null; };
      if (!_dirN) { json(res, 503, { ok: false, erro: 'esta empresa está sem a pasta dela' }); return true; }
      /* 26/12, o dono: "não dá pra informar o valor em reais mínimo, pq depende do produto, alguns mto baratos em R$ vai ser menor o lucro" → sem reais = 0 = só a porcentagem */
      const _rsN = urlObj.searchParams.get('rs') ? _n('rs') : 0;
      if (_n('pct') == null || _rsN == null || _n('pct') > 90) { json(res, 400, { ok: false, erro: 'escreva a porcentagem, de 0 a 90' }); return true; }
      try { json(res, 200, Object.assign({ ok: true }, require('../agente-preco-config').gravarMinima(_dirN, { empresa: EMP, pct: _n('pct'), rs: _rsN }))); }
      catch (e) { console.error('[' + EMP.toUpperCase() + ' margem mínima] ✗ ' + ((e && e.message) || e)); json(res, 409, { ok: false, erro: 'não gravei: ' + String((e && e.message) || e).slice(0, 200) }); }
      return true;
    }
    if (method === 'GET' && p === PREFIXO + '/ads-leitura') {
      if (!adm) { json(res, 404, { error: 'not found' }); return true; }
      const AC = require('../ads-coleta');
      if (!require('../ads-leitura').leituraRealAutorizada(EMP)) { json(res, 403, { ok: false, erro: 'a leitura real de Ads não está autorizada pra esta empresa (docs/PRODUCT-ADS-LEITURA-AUTORIZACAO.md) ou está desligada (ADS_LEITURA_REAL)' }); return true; }
      const _dirA = (ctx && ctx.cacheDir) || null;
      if (!_dirA || !ctx || typeof ctx.garantirTokenML !== 'function') { json(res, 503, { ok: false, erro: 'esta empresa está sem a pasta ou sem o token do Mercado Livre' }); return true; }
      if (urlObj.searchParams.get('agora') === '1') {
        /* 23/12 — o dono: "amanhã não, vamos resolver isso hoje, testar hoje". `&dia=AAAA-MM-DD` escolhe o dia lido (até
           ontem, dentro dos 90 dias da API); cada dia continua com UMA tentativa só. Sem `dia`, D-2, como a madrugada. */
        const _diaQ = urlObj.searchParams.get('dia');
        const _ontemSP = new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
        /* (Codex #1545) a MESMA conferência da leitura: dia que existe no calendário, dentro dos 90 dias — e até ontem */
        if (_diaQ != null && (!require('../ads-leitura').diaLegivel(_diaQ, Date.now()) || _diaQ > _ontemSP)) { json(res, 400, { ok: false, erro: 'dia no formato AAAA-MM-DD, que exista, dos últimos ' + require('../ads-leitura').JANELA_DIAS + ' dias e até ontem (' + _ontemSP + ')' }); return true; }
        /* 23/12 — UM PERÍODO (o dono: "30 dias pra trás … bora agir agora"): `&de=…&ate=…` lê dia a dia (lib/ads-coleta ›
           lerPeriodo), cada dia com uma tentativa só, parando no 1º erro. Os dois juntos, até ontem, dentro dos 90 dias. */
        const _deQ = urlObj.searchParams.get('de'), _ateQ = urlObj.searchParams.get('ate');
        if ((_deQ != null || _ateQ != null) && (_diaQ != null || _deQ == null || _ateQ == null || !require('../ads-leitura').diaLegivel(_deQ, Date.now()) || !require('../ads-leitura').diaLegivel(_ateQ, Date.now()) || _deQ > _ateQ || _ateQ > _ontemSP)) {
          json(res, 400, { ok: false, erro: 'período: de=AAAA-MM-DD e ate=AAAA-MM-DD juntos (sem dia=), dias que existam, dos últimos ' + require('../ads-leitura').JANELA_DIAS + ' dias, até ontem (' + _ontemSP + ')' }); return true;
        }
        /* 23/12 — `&refazer=1` (só com dia= ou de/ate): lê de novo o dia SEM foto cuja tentativa falhou ou foi cortada */
        const _refazer = urlObj.searchParams.get('refazer') === '1';
        if (_refazer && _diaQ == null && _deQ == null) { json(res, 400, { ok: false, erro: 'refazer=1 só com o dia (dia=) ou o período (de= e ate=)' }); return true; }
        if (_adsAgora && _adsAgora.rodando) { json(res, 409, { ok: false, erro: 'a leitura já está rodando', agora: _adsAgora }); return true; }
        _adsAgora = { rodando: true, inicio: new Date().toISOString(), resultado: null, erro: null };
        if (_deQ != null) {
          AC.lerPeriodo({ refazer: _refazer, empresa: EMP, CACHE_DIR: _dirA, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch'), de: _deQ, ate: _ateQ })
            .then((r) => { _adsAgora = Object.assign({}, _adsAgora, { rodando: false, fim: new Date().toISOString(), resultado: AC.textoPeriodo(r), erro: r.falhou ? r.falhou.erro : null, periodo: r }); },
              (e) => { _adsAgora = Object.assign({}, _adsAgora, { rodando: false, fim: new Date().toISOString(), erro: String((e && e.message) || e).slice(0, 300) }); });
          json(res, 202, { ok: true, msg: 'leitura de Ads de ' + _deQ + ' a ' + _ateQ + ' disparada em segundo plano — abra de novo sem ?agora=1 pra ver o andamento', status: PREFIXO + '/ads-leitura' });
          return true;
        }
        AC.fotoDaMadrugada({ refazer: _refazer, empresa: EMP, CACHE_DIR: _dirA, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch'), dia: _diaQ || undefined })
          .then((r) => { _adsAgora = Object.assign({}, _adsAgora, { rodando: false, fim: new Date().toISOString(), resultado: r }); },
            (e) => { _adsAgora = Object.assign({}, _adsAgora, { rodando: false, fim: new Date().toISOString(), erro: String((e && e.message) || e).slice(0, 300) }); });
        json(res, 202, { ok: true, msg: 'leitura de Ads disparada em segundo plano — abra de novo sem ?agora=1 pra ver o resultado', status: PREFIXO + '/ads-leitura' });
        return true;
      }
      json(res, 200, Object.assign({ ok: true, agora: _adsAgora }, AC.estado(_dirA)));
      return true;
    }

    // dispara na mão a MESMA rotina do cron — serve pra testar sem esperar a madrugada
    if (method === 'GET' && p === PREFIXO + '/rodar-noturna') {
      if (!adm) { json(res, 404, { error: 'not found' }); return true; }
      if (_not.rodando) { json(res, 409, { ok: false, erro: 'já está rodando', status: _not }); return true; }
      rotinaNoturna('manual').catch(e => { _not.rodando = false; _gravarUltima(); console.log('[NOTURNA] ✗ ' + e.message); });
      json(res, 202, { ok: true, msg: 'rotina noturna disparada em segundo plano', status: PREFIXO + '/noturna-status' });
      return true;
    }

    return false;
  }

  return { rotinaNoturna, retomar, rotas };
}

/* 17/11 — NORTE C, `montarCheckout(empresa)`, passo 12: O CONTEXTO DA MADRUGADA DA EMPRESA É A PEÇA.

   A madrugada já era uma só (criarNoturna, acima), mas cada arquivo de entrada montava o contexto dela à mão — ~25 campos,
   os mesmos nas três (a Girassol e a AMB por um embrulho de uma linha que só punha a empresa e o prefixo). Agora
   `criar({ empresa, pecas, historico? })` monta o contexto com o que é da empresa:
     · do CONTRATO (config-empresa): o prefixo das rotas (`/` + o módulo) e o token do ML da empresa (a foto da reputação e
       dos anúncios);
     · das PEÇAS da empresa (`pecas`, ACESSORES lidos na hora — várias nascem depois da madrugada no arquivo):
         backfill (lib/checkout/backfill-empresa: o histórico dos últimos dias e o resgate), canario (canario-empresa: a
         conferência marketplace × Bling e o conserto), cancelados (cancelados-empresa), mlBilling (ml-billing), vendasDia
         (vendas-dia-empresa: a pesca das tarifas), shopee (o módulo da Shopee da empresa: pedirAoSync, devoluções,
         carteira), tiktokFinanceiro e tiktokCompletar (as funções das peças do TikTok), canarioCron (o canário das
         integrações da empresa), podarExpedicao (função, ou null: o bucket de expedição é um só e quem poda é a Girassol;
         as outras mostram a etapa dizendo onde ela roda — a AMB já mostrava, a GOOD passa a mostrar), fotosCatalogo (07/12:
         lib/checkout/fotos-catalogo montada com o Bling e o índice da empresa), pesosGalpao (12/12: lib/galpao-pesos montada com o
         Bling e o CACHE_DIR da empresa), jaCoubeGalpao (16/12: lib/galpao-ja-coube montada com o CACHE_DIR da empresa — o que já
         coube em cada posição), kitsGalpao (16/12: lib/galpao-kits montada com o Bling, o CACHE_DIR e a empresa — a composição dos
         kits vendidos), giroGalpao (16/12: lib/galpao-giro montada com o CACHE_DIR e os conferidos da empresa — o giro e a classe de cada
         produto), CACHE_DIR, readJson, writeJson, VERSAO,
         validarSessao, ehAdmin, json;
     · e o que é igual pras três sai daqui: os Ads da Shopee (lib/shopee-ads, com o pedido à Shopee da empresa), o
       andamento do backfill (o registro por empresa, backfill-estado) e as janelas da Shopee (45 dias de devoluções, 30
       de carteira).
   `historico` (opcional) troca as etapas do histórico quando a empresa roda o dela de outro jeito — a GOOD roda a rotina
   diária dela (que já faz o resgate) e tem andamento próprio: { backfillVendas, backfillEstado, backfillDia,
   resgatarHistorico } (null tira a etapa). Devolve a madrugada ({ rotinaNoturna, rotas }) e o `contexto` montado. */
const PECAS_NOTURNA = ['backfill', 'canario', 'cancelados', 'mlBilling', 'vendasDia', 'shopee', 'tiktokFinanceiro', 'tiktokCompletar', 'canarioCron',
  'podarExpedicao', 'fotosCatalogo', 'pesosGalpao', 'jaCoubeGalpao', 'kitsGalpao', 'giroGalpao', 'CACHE_DIR', 'readJson', 'writeJson', 'VERSAO', 'validarSessao', 'ehAdmin', 'json'];
const HISTORICO_NOTURNA = ['backfillVendas', 'backfillEstado', 'backfillDia', 'resgatarHistorico'];
const PODA_EM_OUTRA = 'poda do bucket roda na noturna da Girassol';

function criar(o) {
  if (!o || !o.empresa) throw new Error('lib/checkout/noturna-empresa: falta empresa');
  const P = o.pecas;
  if (!P || typeof P !== 'object') throw new Error('lib/checkout/noturna-empresa: falta pecas');
  for (const n of PECAS_NOTURNA) if (!(n in P)) throw new Error('lib/checkout/noturna-empresa: falta ' + n);
  const H = o.historico == null ? null : o.historico;
  if (H !== null && typeof H !== 'object') throw new Error('lib/checkout/noturna-empresa: historico inválido');
  if (H) for (const k of Object.keys(H)) if (!HISTORICO_NOTURNA.includes(k)) throw new Error('lib/checkout/noturna-empresa: historico não tem ' + k);
  const empresa = String(o.empresa);
  const cfg = require('./config-empresa').configCheckout(empresa);   /* empresa fora do contrato derruba no boot */
  const path = require('path');
  const RAIZ = path.join(__dirname, '..', '..');
  const ESTADO = require('./backfill-estado'), FLEX = require('./flex-historico-acerto'), FRETE_ML = require('./ml-frete-que-faltava'), FRETE_AMZ = require('./amazon-frete'), MEDIDAS = require('./medidas-da-noite');
  const daPeca = {
    backfillVendas: (de, ate) => P.backfill.backfillVendas(de, ate),
    backfillEstado: () => ESTADO.foto(empresa),
    resgatarHistorico: (plano) => P.backfill.resgatarHistorico(plano),
  };
  const hist = (k) => (H && k in H) ? H[k] : daPeca[k];
  const pedirAoSync = (...a) => P.shopee.pedirAoSync(...a);
  const c = {
    empresa, prefixo: '/' + cfg.modulo,
    garantirTokenML: () => cfg.carregarMlTokenManager().garantirTokenML(),
    pedirAoSync,
    mlBillingSync: (...a) => P.mlBilling.mlBillingSync(...a),
    mlSyncFees: (...a) => P.vendasDia.mlSyncFees(...a),
    varrerCancelados: (dias) => P.cancelados.varrerCancelados(dias),
    coletarFinanceiroTikTok: (...a) => P.tiktokFinanceiro(...a),
    completarTarifaTikTok: (...a) => P.tiktokCompletar(...a),
    conferirMarketplaces: (dias, canais, opts) => P.canario.conferir(dias, canais, opts),
    consertarDoCanario: (r) => P.canario.consertar(r),
    canarioCron: () => P.canarioCron({ VERSAO: P.VERSAO, validarSessao: P.validarSessao }),
    coletarDevolucoes: (d) => P.shopee.coletarDevolucoes(d || 45, pedirAoSync),
    /* 13/12 (Codex 6.1): as devoluções do Mercado Livre — o token da empresa (do contrato) e o cache dela, os mesmos da rota */
    coletarDevolucoesML: async (d) => require('../ml-devolucoes').coletarDevolucoesML({ CACHE_DIR: P.CACHE_DIR, path, readJson: P.readJson, writeJson: P.writeJson, token: await c.garantirTokenML() }, d || 60, { lote: 400, esperar: true }),   /* (à noite cabe mais: até 400 detalhes por coleta; pela rota são 120) */
    coletarCarteira: (d) => P.shopee.coletarCarteira(d || 30, pedirAoSync),
    coletarAds: (dias) => require('../shopee-ads').coletarAds({ CACHE_DIR: P.CACHE_DIR, readJson: P.readJson, writeJson: P.writeJson, path, pedirAoSync }, dias),
    podarExpedicao: async (...a) => {
      const f = P.podarExpedicao;
      if (typeof f !== 'function') return { ok: true, pulado: PODA_EM_OUTRA };
      return f(...a);
    },
    /* 07/12: as fotos do catálogo da empresa (lib/checkout/fotos-catalogo, montada no arquivo dela com o Bling e o índice dela) */
    fotosCatalogo: { rodar: (op) => P.fotosCatalogo.rodar(op), estado: () => P.fotosCatalogo.estado(), alteradosDesde: (dia) => P.fotosCatalogo.alteradosDesde(dia) },
    /* 12/12: os pesos dos produtos contados no galpão da empresa (lib/galpao-pesos, montada no arquivo dela com o Bling dela) */
    pesosGalpao: { rodar: () => P.pesosGalpao.rodar(), estado: () => P.pesosGalpao.estado(), importar: (produtos, op) => P.pesosGalpao.importar(produtos, op) },
    /* 16/12 (passo 6c2): o que já coube em cada posição do galpão, da contagem da empresa (lib/galpao-ja-coube) */
    jaCoubeGalpao: { rodar: () => P.jaCoubeGalpao.rodar(), estado: () => P.jaCoubeGalpao.estado() },
    /* 16/12 (passo 6d): a composição dos kits vendidos da empresa (lib/galpao-kits); `galpao`: a ficha liga o WMS (false: a etapa não
       gasta cota) */
    kitsGalpao: { rodar: () => P.kitsGalpao.rodar(), estado: () => P.kitsGalpao.estado() },
    /* 16/12 (passo 6d): o giro e a classe de cada produto único da empresa (lib/galpao-giro) */
    giroGalpao: { rodar: () => P.giroGalpao.rodar(), estado: () => P.giroGalpao.estado() },
    /* 19/12 (passo 8b3b): a lista das 🔁 trocas de lugar da semana — o WMS da empresa, como ele se apresentou (lib/checkout/galpao-vizinha
       › propria; só no sábado ele calcula). O WMS que não está montado neste processo: dito, sem troca */
    trocasGalpao: {
      rodar: async () => {
        const p = require('./galpao-vizinha').propria(empresa), f = p && p.local ? p.local.trocasDaNoite : null;
        if (typeof f !== 'function') return { ok: true, texto: 'o WMS desta empresa não está montado neste processo — sem troca' };
        return f();
      },
    },
    /* 19/12 (passo 10e1): o 📈 resultado de ontem — o WMS da empresa (galpao-vizinha › propria). O que não está montado: dito, nada gravado */
    resultadoGalpao: {
      rodar: async () => {
        const p = require('./galpao-vizinha').propria(empresa), f = p && p.local ? p.local.resultadoDaNoite : null;
        if (typeof f !== 'function') return { ok: true, gravados: {}, faltou: [{ dia: '—', motivo: 'o WMS desta empresa não está montado neste processo' }] };
        return f();
      },
    },
    /* 01/01/2027: quantas linhas o banco desta empresa devolve por resposta (lib/checkout/supabase-teto), medido depois de cada deploy */
    tetoDoBanco: ((T, S) => T.registrar(T.criar({ empresa, supaReq: (...a) => S.para(empresa).req(...a), contar: (...a) => S.para(empresa).count(...a) })))(require('./supabase-teto'), require('../supabase')),
    /* 27/12: o frete que a loja contrata (lib/checkout/etiqueta-frete-bling), com o Bling da empresa; registrado, sai sozinho uma vez depois do deploy */
    freteDaEtiqueta: P.CACHE_DIR && P.blingGet ? ((E) => E.registrar(E.criar({ empresa, CACHE_DIR: P.CACHE_DIR, readJson: P.readJson, supaReq: (...a) => require('../supabase').para(empresa).req(...a), blingGet: (...a) => P.blingGet(...a) })))(require('./etiqueta-frete-bling')) : null,
    /* 27/12: o extrato do portal da Leroy (lib/checkout/mirakl-extrato); sem as variáveis da empresa no Render, não há rotina */
    extratoMirakl: P.CACHE_DIR ? ((X) => X.registrar(X.daEmpresa({ empresa, CACHE_DIR: P.CACHE_DIR, readJson: P.readJson, supaReq: (...a) => require('../supabase').para(empresa).req(...a) })))(require('./mirakl-extrato')) : null,
    /* 27/12: o Flex do ML no histórico da empresa (lib/checkout/flex-historico-acerto); registrado, sai sozinho uma vez depois do deploy que mudar a regra */
    flexHistorico: P.CACHE_DIR ? FLEX.registrar(FLEX.criar({ empresa, CACHE_DIR: P.CACHE_DIR, readJson: P.readJson, supaReq: (...a) => require('../supabase').para(empresa).req(...a),
      garantirTokenML: () => c.garantirTokenML(), fetchML: require('node-fetch') })) : null,   /* 31/12: o que o ML paga pelo envio, perguntado na hora (lib/checkout/flex-repasse-envio) */
    /* 27/12: a venda do ML sem frete (lib/checkout/ml-frete-que-faltava), com o login do ML da empresa; na rodada de depois do deploy, o Flex vem em seguida */
    freteMl: P.CACHE_DIR ? FRETE_ML.registrar(FRETE_ML.criar({ empresa, CACHE_DIR: P.CACHE_DIR, readJson: P.readJson, supaReq: (...a) => require('../supabase').para(empresa).req(...a),
      garantirTokenML: () => c.garantirTokenML(), fetch: require('node-fetch'), depois: () => c.flexHistorico && c.flexHistorico.rodar() })) : null,
    /* 27/12: o frete da Amazon (lib/checkout/amazon-frete); a medida que falta vem do cadastro do Bling, pelo mesmo caminho (e cache) do frete do Magalu */
    freteAmazon: P.CACHE_DIR ? FRETE_AMZ.registrar(FRETE_AMZ.criar({ empresa, CACHE_DIR: P.CACHE_DIR, readJson: P.readJson, supaReq: (...a) => require('../supabase').para(empresa).req(...a), medidaSku: (...a) => P.vendasDia.magaluMedidaSku(...a) })) : null,
    /* 27/12: as medidas do Magalu (lib/checkout/medidas-da-noite), com o SKU de hoje pelo de-para da empresa */
    medidasDaNoite: P.CACHE_DIR ? MEDIDAS.registrar(MEDIDAS.criar({ empresa, CACHE_DIR: P.CACHE_DIR, readJson: P.readJson, supaReq: (...a) => require('../supabase').para(empresa).req(...a), medidaSku: (...a) => P.vendasDia.magaluMedidaSku(...a),
      resolver: (sku) => require('../custo').resolverDeParaSku({ CACHE_DIR: P.CACHE_DIR, readJson: P.readJson, path }, sku) })) : null,
    /* 01/01/2027: pra que estados a loja vende (lib/checkout/imposto-medio), pra média do imposto no Lucro Presumido */
    impostoMedio: P.CACHE_DIR ? ((M) => M.registrar(M.criar({ empresa, CACHE_DIR: P.CACHE_DIR, supaReq: (...a) => require('../supabase').para(empresa).req(...a) })))(require('./imposto-medio')) : null,
    /* 31/12: as vendas desfeitas da Shopee (lib/shopee-vendas-desfeitas), pelo serviço que tem o login dela */
    desfeitasShopee: P.CACHE_DIR ? ((D) => D.registrar(D.criar({ empresa, CACHE_DIR: P.CACHE_DIR, readJson: P.readJson, supaReq: (...a) => require('../supabase').para(empresa).req(...a), pedirAoSync,
      coletarAno: () => require('../shopee-devolucoes').coletarAno({ readJson: P.readJson, writeJson: P.writeJson, ARQ_DEV: () => path.join(P.CACHE_DIR, '_shopee_devolucoes.json'), ARQ_CAR: () => path.join(P.CACHE_DIR, '_shopee_carteira.json') }, pedirAoSync),   /* os mesmos arquivos da coleta de cada noite (shopee-empresa) */
      /* o que tira a venda da conta e o que a traz de volta (cancelados-empresa), e o motoboy da Entrega Direta: o da configuração da empresa, como no backfill-motor */
      marcas: { marcar: (...a) => P.cancelados.desfeitas.marcar(...a), desmarcar: (...a) => P.cancelados.desfeitas.desmarcar(...a), limparCache: () => P.cancelados.desfeitas.limparCache() },
      motoboy: () => { const f = (P.readJson(path.join(P.CACHE_DIR, '_config-fiscal.json'), {}) || {}).flex || {}; return f.shopee != null ? f.shopee : f.geral != null ? f.geral : 9; } })))(require('../shopee-vendas-desfeitas')) : null,
    /* 01/01/2027: as do TikTok (lib/tiktok-vendas-desfeitas), com as mesmas marcas */
    desfeitasTikTok: P.CACHE_DIR ? ((D) => D.registrar(D.criar({ empresa, conta: cfg.tiktokConta || empresa, supaReq: (...a) => require('../supabase').para(empresa).req(...a),
      marcas: { marcar: (...a) => P.cancelados.desfeitas.marcar(...a), desmarcar: (...a) => P.cancelados.desfeitas.desmarcar(...a), limparCache: () => P.cancelados.desfeitas.limparCache() } })))(require('../tiktok-vendas-desfeitas')) : null,
    galpao: cfg.galpao !== false,
    cacheDir: P.CACHE_DIR,
    madrugada: cfg.madrugada,   /* 17/11: o horário da madrugada da empresa (o status mostra) */
    fila: require('./noturna-fila').FILA, nomeEmpresa: cfg.nomeEmpresa,   /* 27/12: uma empresa de cada vez */
    VERSAO: P.VERSAO, validarSessao: P.validarSessao, ehAdmin: P.ehAdmin, json: P.json,
  };
  for (const k of HISTORICO_NOTURNA) {
    const f = hist(k);
    if (f != null && typeof f !== 'function') throw new Error('lib/checkout/noturna-empresa: historico.' + k + ' não é função');
    if (f) c[k] = f;
  }
  return require('./noturna-fila').registrar(Object.assign(criarNoturna(c), { contexto: c, empresa, horario: horaDoCron(cfg.madrugada) }));
}

module.exports = { criarNoturna, criar, horaDoCron, PECAS_NOTURNA, HISTORICO_NOTURNA, MAX_PLANILHA, MAX_XLS };
