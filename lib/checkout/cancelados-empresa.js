'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   VARREDURA DE CANCELADOS POR EMPRESA (19/10/2026) — ligador único (Fase 3 do plano multiloja).

   A regra da varredura já era peça única (lib/imposto-cancelados); o que ficava em CÓPIA era o contexto de cada empresa
   (o `_ctxImp` da AMB e o da Girassol, iguais byte a byte a menos das envs — e a GOOD não tinha nenhum). Agora o
   contexto nasce aqui, com a configuração de lib/checkout/config-empresa; a pasta entrega só as peças do módulo dela
   (deps, lidas NA HORA DA CHAMADA — muita coisa só nasce milhares de linhas depois no arquivo da empresa).

   Já com os pontos que o Codex achou ao ligar a GOOD (#716) — que valiam pras três:
   · a gravação do arquivo do dia (_vendas_dia.json) NÃO grava mais o retrato inteiro lido no começo: relê o arquivo e
     aplica SÓ as marcas de cancelamento (a venda do dia de 5 em 5 min pode ter gravado no meio — e o retrato velho
     apagaria o que ela trouxe). A venda do dia, do lado dela, preserva as marcas que achar no disco (vendas-dia.js);
   · o cancelamento vai também pros FINALIZADOS (conferidos.json, por número do pedido na loja), como a venda do dia já
     faz quando a Shopee cancela direto — senão a venda que já saiu do arquivo do dia seguia ativa no histórico.

   25/12/2026 — O MAGALU ENTRA NA VARREDURA. O que o Magalu cancelava semanas depois ficava pra sempre como venda: a varredura
   só perguntava ao Bling e à Shopee, e a caça do Magalu só olha os últimos 3 dias (os cancelados do ano da Girassol somavam no
   dashboard e no DRE). As duas fontes já estão no disco, sem chamada nova: a coleta diária dos cancelados
   (magalu-oauth › coletarCancelados) e o cofre do financeiro (o relatório do portal, o que a coleta não alcança).
   ───────────────────────────────────────────────────────────────────────────── */

/* 31/12/2026 — A DEVOLVIDA E A CANCELADA NA SHOPEE QUE SAEM DA CONTA (lib/shopee-vendas-desfeitas). A venda sai do histórico pelo rótulo da linha; aqui fica a marca que não deixa
   o backfill trazê-la de volta, a do arquivo do dia (Hoje e 7 dias) e a dos finalizados, com o nome certo: devolvida não é cancelada. `desmarcar` desfaz as três, pra que voltou a
   valer. Aqui o que não gravou LANÇA (ao contrário das marcas de cima): sem a marca, a venda não pode sair do histórico. */

const MARCAS = ['cancelado_mkt', 'situacao', 'escrow_final'];

/* A marca do Magalu no arquivo de cancelados nasce com este prefixo (`magalu:<nº na loja>`): o nº do pedido na loja de
   outro marketplace, igual ao dele, não é cancelado por causa disso (Codex #1862). A venda é "de outro canal" só quando a
   loja OFICIAL dela (o mapa do Bling) diz — o canal inferido do número erra o UUID e o LU- do Magalu. */
const PREFIXO_MAGALU = 'magalu:';
function cancelouNoMarketplace(marcas, numeroLoja, canalOficial) {
  const nl = String(numeroLoja || '').trim();
  if (!nl || !marcas) return false;
  if (marcas.has(nl)) return true;
  return marcas.has(PREFIXO_MAGALU + nl) && (!canalOficial || canalOficial === 'magalu');
}

/* os pedidos que o Magalu diz cancelados, das duas fontes que já estão no disco (a coleta diária e o cofre do financeiro) →
   { pedidos: [{ codigo, numeros, dia, marketplace }], avisos }. `numeros`: todos os jeitos com que o Bling pode ter gravado a venda —
   o code, o UUID e o code com o LU- do portal (Codex #1862). `dia`: o da compra em Brasília, ou null */
function lerCanceladosDoMagalu(loja) {
  const fs = require('fs'), path = require('path'), avisos = [], por = new Map(), pasta = process.env.MAGALU_DATA_DIR || '/data/magalu';
  const poe = (nums, dia) => { const cod = nums.find((n) => /^\d+$/.test(n)) || nums[0], ja = por.get(cod); por.set(cod, { codigo: cod, numeros: [...new Set((ja ? ja.numeros : []).concat(nums, /^\d+$/.test(cod) ? 'LU-' + cod : []))], dia: (ja && ja.dia) || dia || null, marketplace: 'magalu' }); };
  try {
    const g = JSON.parse(fs.readFileSync(path.join(pasta, 'cancelados-' + loja + '.json'), 'utf8'));
    if (!g || typeof g.pedidos !== 'object' || !g.pedidos) throw new Error('sem a lista de pedidos');
    const seller = require('../empresas').sellerMagalu(loja), { codigosCancelados } = require('../magalu-cancelados'), { diaSP } = require('./dia-venda-ml');
    for (const r of Object.values(g.pedidos)) { const nums = codigosCancelados([r], seller); if (nums.length) poe(nums, diaSP(String(r.comprado_em || ''))); }
    const horas = g.ok_em ? (Date.now() - Date.parse(g.ok_em)) / 3600000 : null;
    if (horas === null) avisos.push('a coleta dos cancelados nunca terminou bem');
    else if (!(horas <= 72)) avisos.push('a coleta dos cancelados está parada há ' + Math.floor(horas / 24) + ' dias');
  } catch (e) { avisos.push(e && e.code === 'ENOENT' ? 'ainda sem a coleta dos cancelados' : 'não li a coleta dos cancelados (' + String((e && e.message) || e).slice(0, 80) + ')'); }
  try { const cofre = require('../magalu-financeiro-cofre').criarCofre({ pasta }); for (const x of cofre.cancelados(loja)) poe([x], (cofre.ler(loja, x) || {}).dia); }
  catch (e) { avisos.push(String((e && e.message) || e).slice(0, 120)); }
  return { pedidos: [...por.values()], avisos };
}

function criarCanceladosDaEmpresa(empresa, extra) {
  const c = require('./config-empresa').configCheckout(empresa);
  const x = extra || {};
  if (typeof x.deps !== 'function') throw new Error('lib/checkout/cancelados-empresa: falta deps (as peças do módulo da empresa)');
  const D = () => x.deps();
  const lib = require('../imposto-cancelados');
  let _sitCancel = null;   /* o que a descoberta das situações achou (aparece no /varrer-cancelados-status) */
  const arqDia = () => D().path.join(D().CACHE_DIR, '_vendas_dia.json');

  const ctx = {
    /* 17/12/2026 (auditoria do Codex A266): o serviço já dizia quando a lista vinha INCOMPLETA (`truncado`: os trechos sem
       cobertura) e aqui só os números eram lidos. Agora a lista volta com `.incompleto` (os trechos, com ini/fim em epoch) e
       `trecho` ({ini, fim}) refaz SÓ um deles */
    canceladosNoMarketplace: async (dias, trecho) => {
      const url = c.ler(c.cancelados.shopeeUrl);
      const key = c.ler(c.cancelados.shopeeKey);
      if (!key) return [];
      const loja = c.ler(c.cancelados.shopeeLoja);
      const so = (trecho && trecho.ini && trecho.fim) ? '&ini=' + encodeURIComponent(trecho.ini) + '&fim=' + encodeURIComponent(trecho.fim) : '';
      const r = await D().fetch(url + '/' + loja + '/interno/cancelados?dias=' + Math.min(400, Number(dias) || 30) + so + '&k=' + encodeURIComponent(key), { timeout: 60000 });
      const j = await r.json().catch(() => null);
      if (!j || !j.ok) throw new Error((j && j.erro) || ('HTTP ' + r.status));
      if (!Array.isArray(j.order_sns)) throw new Error('o serviço respondeu sem a lista de cancelados');
      const lista = j.order_sns.slice();
      if (Array.isArray(j.truncado) && j.truncado.length) lista.incompleto = j.truncado;
      return lista;
    },
    /* o mapa é por ARRAY (Codex #391): o Bling pode ter mais de um pedido com o mesmo numero_loja */
    indicePorNumeroLoja: () => {
      const idx = {};
      try {
        const at = D().readJson(arqDia(), {});
        for (const v of Object.values(at)) { const nl = v && String(v.numero_loja || '').trim(); if (nl) (idx[nl] = idx[nl] || []).push(v); }
        idx.__arquivo = at;
      } catch (e) {}
      return idx;
    },
    /* Codex #716: relê e aplica SÓ as marcas — nunca o retrato inteiro */
    gravarIndice: (mapa) => {
      try {
        if (!mapa || !mapa.__arquivo) return;
        const disco = D().readJson(arqDia(), {});
        let mexeu = 0;
        for (const [k, v] of Object.entries(mapa.__arquivo)) {
          if (!v || !v.cancelado_mkt) continue;
          const d = disco[k];
          if (!d) continue;   /* a venda do dia podou no meio: não ressuscita a linha */
          for (const m of MARCAS) if (v[m] !== undefined && d[m] !== v[m]) { d[m] = v[m]; mexeu++; }
        }
        if (mexeu) D().writeJson(arqDia(), disco);
      } catch (e) {}
    },
    /* 25/12/2026: os cancelados do Magalu → { codigos, numeros, avisos } (`numeros`: todos os jeitos de achar a venda deles). O que não deu pra ler vira aviso: lista vazia só quando as
       fontes disseram que não há nenhum */
    canceladosNoMagalu: () => {
      const r = lerCanceladosDoMagalu(c.loja), codigos = r.pedidos.flatMap((x) => x.numeros.filter((n) => !/^LU-/.test(n)));
      return { codigos, numeros: codigos.concat(r.pedidos.flatMap((x) => x.numeros.filter((n) => /^LU-/.test(n)))), avisos: r.avisos };
    },
    /* tombstone por numero_loja (Codex #391) + espelho nos FINALIZADOS (Codex #716). Vários de uma vez: cada arquivo é lido e
       gravado uma vez só, e só se algo mudou (a lista do Magalu é a do ano inteiro, toda noite) */
    marcarCanceladosMkt: (lista, canal) => {
      const sns = [...new Set((lista || []).map((x) => String(x || '').trim()).filter(Boolean))]; if (!sns.length) return;
      try {
        const arq = D().path.join(D().CACHE_DIR, '_cancelados_shopee.json');   /* o nome é o da 1ª fonte; quem lê compara o nº do pedido na loja */
        const at = D().readJson(arq, {}), em = new Date().toISOString(); let mexeu = 0;
        for (const sn of sns) { const k = (canal === 'magalu' ? PREFIXO_MAGALU : '') + sn; if (!at[k]) { at[k] = em; mexeu++; } }
        if (mexeu) D().writeJson(arq, at);
      } catch (e) {}
      try {
        const F = D().CONFERIDOS_FILE; if (!F) return;
        const conf = D().readJson(F, {}), tem = new Set(sns); let mexeu = 0;
        for (const k of Object.keys(conf)) { const cf = conf[k]; if (cf && !cf.cancelado && !(canal === 'magalu' && require('../magalu-cancelados').deOutroCanal(cf)) && tem.has(String(cf.numero_loja || '').trim())) { cf.cancelado = 1; mexeu++; } }
        if (mexeu) D().writeJson(F, conf);
      } catch (e) {}
    },
    marcarCanceladoMkt: (numeroLoja) => {
      const sn = String(numeroLoja || '').trim(); if (!sn) return;
      try {
        const arq = D().path.join(D().CACHE_DIR, '_cancelados_shopee.json');
        const at = D().readJson(arq, {});
        at[sn] = new Date().toISOString();
        D().writeJson(arq, at);
      } catch (e) {}
      try {
        const F = D().CONFERIDOS_FILE;
        if (!F) return;
        const conf = D().readJson(F, {});
        let mexeu = 0;
        for (const k of Object.keys(conf)) { const cf = conf[k]; if (cf && String(cf.numero_loja || '').trim() === sn && !cf.cancelado) { cf.cancelado = 1; mexeu++; } }
        if (mexeu) D().writeJson(F, conf);
      } catch (e) {}
    },
    garantirSitCancel: async (bg) => { const r = await D().garantirSitCancel(bg); _sitCancel = r || _sitCancel; return r; },
    get blingGet()        { return D().blingGet; },
    get readJson()        { return D().readJson; },
    get garantirToken()   { return D().garantirToken; },
    get supaCfg()         { return D().supaCfg; },
    get CACHE_DIR()       { return D().CACHE_DIR; },
    get DEFAULT_ALIQ_BK() { const v = D().DEFAULT_ALIQ_BK; return v != null ? v : 0; },
    get histCache()       { return D().histCache || null; },
    get path()            { return D().path; },
    log: (...a) => console.log(...a),
  };

  const mexer = (arq, mudar) => {
    if (!arq) return;
    let at = D().readJson(arq, null); if (at === null) { if (require('fs').existsSync(arq)) throw new Error('não li ' + D().path.basename(arq)); at = {}; }
    if (mudar(at) && D().writeJson(arq, at) === false) throw new Error('não gravei ' + D().path.basename(arq));   /* o writeJson de produção não lança: devolve false (Codex #2676) */
  };
  const nasVendas = (sns, mudar) => { const tem = new Set(sns); return (at) => Object.values(at).filter((v) => v && tem.has(String(v.numero_loja || '').trim()) && mudar(v)).length; };
  const TOMBO = () => D().path.join(D().CACHE_DIR, '_cancelados_shopee.json');
  const desfeitas = {
    marcar(sns, texto) {
      mexer(TOMBO(), (at) => { let n = 0; for (const sn of sns) if (!at[sn]) { at[sn] = new Date().toISOString(); n++; } return n; });
      mexer(arqDia(), nasVendas(sns, (v) => { if (v.cancelado_mkt && v.situacao === texto) return false; v.cancelado_mkt = 1; v.situacao = texto; return true; }));
      mexer(D().CONFERIDOS_FILE, nasVendas(sns, (c2) => { if (c2.cancelado && c2.situacao_mkt === texto) return false; c2.cancelado = 1; c2.situacao_mkt = texto; return true; }));
    },
    desmarcar(sns) {
      mexer(TOMBO(), (at) => { let n = 0; for (const sn of sns) if (at[sn]) { delete at[sn]; n++; } return n; });
      mexer(arqDia(), nasVendas(sns, (v) => { if (!v.cancelado_mkt) return false; v.cancelado_mkt = 0; v.situacao = null; return true; }));
      mexer(D().CONFERIDOS_FILE, nasVendas(sns, (c2) => { if (!c2.cancelado) return false; c2.cancelado = 0; delete c2.situacao_mkt; return true; }));
    },
    /* os agregados guardados foram somados com elas dentro; e o que está sendo montado agora não pode ser guardado (a marca é a do custo: lib/vendas-ops) */
    limparCache() { const h = D().histCache; if (!h) return; for (const k of Object.keys(h)) delete h[k]; require('../vendas-ops').marcarHistoricoMexeu({ histCache: h }); },
  };

  /* 25/12/2026: depois da varredura, as NOTAS deles (lib/checkout/notas-cancelados-mkt): cancelada, devolvida ou ainda valendo. Vai atrás
     da varredura porque ela já roda nas três, todo dia e fora do horário do galpão; o que der errado aqui não muda o resultado dela */
  /* 30/12/2026: e as vendas do Mercado Livre com dinheiro devolvido em reclamação (lib/checkout/devolvidos-ml-extrato, pelo extrato do Mercado Pago). O que der errado nela vira
     aviso na tela e não tira os cancelados do Magalu da conferência */
  const devML = require('./devolvidos-ml-extrato').criar({ empresa: c.loja, cacheDir: () => D().CACHE_DIR, fetch: (...a) => D().fetch(...a), tokenML: async () => c.carregarMlTokenManager().garantirTokenML() });
  const canceladosEDevolvidos = async () => {
    const mg = lerCanceladosDoMagalu(c.loja); let ml;
    try { ml = await devML.ler(); } catch (e) { ml = { pedidos: [], avisos: ['Mercado Livre: não consegui ler as vendas com dinheiro devolvido (' + String((e && e.message) || e).slice(0, 100) + ')'] }; }
    /* 30/12/2026 (2º passo): e as do TikTok e da Shopee, lidas do que as coletas de cada noite já guardam (lib/checkout/devolvidos-tiktok-shopee, sem rede) */
    let ts; try { ts = require('./devolvidos-tiktok-shopee').ler({ empresa: c.loja, cacheDir: D().CACHE_DIR, tiktokConta: c.tiktokConta }); } catch (e) { ts = { pedidos: [], avisos: ['TikTok e Shopee: não consegui ler as vendas com dinheiro devolvido (' + String((e && e.message) || e).slice(0, 100) + ')'] }; }
    return { pedidos: mg.pedidos.concat(ml.pedidos, ts.pedidos), avisos: mg.avisos.concat(ml.avisos, ts.avisos) };
  };
  const notas = require('./notas-cancelados-mkt').criar({ empresa: c.loja, cacheDir: () => D().CACHE_DIR, blingGet: (...a) => D().blingGet(...a), cancelados: canceladosEDevolvidos,
    triagem: (l) => require('../devolucoes-triagem-pedido').criar({ empresa: c.id, url: process.env.DEVOLUCOES_URL || 'https://good-devolucoes-x-marketplaces-x-nfsbling.onrender.com', chave: process.env.DEVOLUCOES_KEY })(l) });
  async function varrerEConferir(dias) {
    const r = await lib.varrerCancelados(ctx, dias, c.loja);
    try { const n = await require('./contexto-fundo').emFundo(c.loja + '.notas-canceladas', () => notas.conferir()); console.log('[CANCEL] notas dos cancelados: ' + JSON.stringify(n)); }
    catch (e) { console.error('[CANCEL] notas dos cancelados: ' + String((e && e.message) || e).slice(0, 160)); }
    return r;
  }
  return {
    ctx,
    desfeitas,
    empresa: c.loja,
    conferirNotas: (op) => notas.conferir(op),
    varrerCancelados: varrerEConferir,
    reaplicarImposto: (meses) => lib.reaplicarImposto(ctx, meses, c.loja),
    estadoCancelados: () => lib.estadoVarrerCancelados(c.loja),
    estadoImposto: () => lib.estadoReaplicarImposto(c.loja),
    sitCancel: () => _sitCancel,
  };
}

module.exports = { criarCanceladosDaEmpresa, MARCAS, PREFIXO_MAGALU, cancelouNoMarketplace, lerCanceladosDoMagalu };
