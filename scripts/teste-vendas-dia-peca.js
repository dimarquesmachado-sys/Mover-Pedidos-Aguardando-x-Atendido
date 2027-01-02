'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 17/10 — a venda do dia virou peça única (lib/checkout/vendas-dia.js), nascida da versão da Girassol. Prova de que,
   pra Girassol, NADA muda: roda a função ORIGINAL (recortada do gbo-app.js de antes da migração, guardada em
   scripts/fixtures, como .txt) e a PEÇA com a configuração da Girassol, no MESMO cenário de mentira (Bling, ML, Shopee, Magalu,
   arquivos), e compara: as chamadas externas, na ordem, e tudo o que foi gravado. Dois cenários: dia vazio e um dia
   com pedidos de ML, Shopee e Magalu passando pelas fases. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const { criarVendasSync, criarVendasSyncDaEmpresa } = require('../lib/checkout/vendas-dia');

/* 03/12 — O RELÓGIO DO TESTE NO MEIO-DIA (UTC). A prova roda a função antiga e a peça uma depois da outra e compara as
   chamadas — e a janela pedida ao Bling (dataInicial/dataFinal) sai da data de HOJE. Rodando colado na virada do dia
   (0h UTC = 21h de Brasília), a antiga pedia uma janela e a peça a do dia seguinte: o teste caía sem nada estar errado
   (achado rodando a bateria INTEIRA com o relógio 0,3 s antes da meia-noite: só este teste cai). Aqui o relógio anda
   normal, só que a partir do meio-dia (UTC) de hoje: a data é a de hoje e a virada fica a 12 horas */
{ const Real = Date, agora = Real.now(), meioDia = new Real(agora);
  meioDia.setUTCHours(12, 0, 0, 0);
  const desvio = meioDia.getTime() - agora;
  global.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + desvio); }
    static now() { return Real.now() + desvio; }
  }; }

/* .txt de propósito: é a função antiga SOLTA (sem o módulo em volta) — como .js, o checador de órfãos a leria como código do repo */
const ORIG = fs.readFileSync(path.join(__dirname, 'fixtures', 'vendasSync-girassol-antes.txt'), 'utf8');
const ISO = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g;
const limpa = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x).replace(ISO, '<ts>'));

function ambiente(cen) {
  const log = [], disco = {};
  const tkML = { garantirTokenML: async () => 'tk-ml' };
  const resp = (ok, corpo) => ({ ok, status: ok ? 200 : 404, json: async () => corpo, text: async () => JSON.stringify(corpo) });
  const d = {
    CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conferidos.json', LOJA_MKT: { '1': 'ml', '2': 'shopee', '3': 'magalu' }, path,
    _vsy: {},
    _inferCanal: (nl) => /^2\d{15}$/.test(String(nl)) ? 'ml' : 'outro',
    readJson: (p, def) => (p in disco ? JSON.parse(JSON.stringify(disco[p])) : (cen.disco && p in cen.disco ? JSON.parse(JSON.stringify(cen.disco[p])) : def)),
    writeJson: (p, v) => { log.push(['grava', p]); disco[p] = JSON.parse(JSON.stringify(v)); return true; },
    blingGet: async (u) => { log.push(['bling', u]); return (cen.bling && cen.bling(u)) || { ok: true, data: { data: [] } }; },
    json: () => {},
    _faseDireta: async () => { log.push(['fase-direta']); },
    pescarDadosML: async (nl) => { log.push(['pesca-ml', nl]); return (cen.pesca && cen.pesca(nl)) || null; },
    buscarDevolucoesML: async () => { log.push(['devolucoes-ml']); return []; },
    nfDoPedido: async (id) => { log.push(['nf-do-pedido', id]); return null; },
    magaluFreteProvisorio: async (v) => { log.push(['frete-prov', v && v.numero]); return null; },
    magaluFreteSkuGravar: (sku) => { log.push(['frete-sku', sku]); },
  };
  const fetch = async (u) => { log.push(['fetch', String(u).replace(/k=[^&]*/, 'k=<k>')]); const r = cen.fetch && cen.fetch(String(u)); return r || resp(false, null); };
  return { d, fetch, log, disco, tkML };
}

async function rodar(qual, cen) {
  const amb = ambiente(cen);
  let vs;
  if (qual === 'original') {
    const i = ORIG.indexOf('\nasync function vendasSync'), j = ORIG.lastIndexOf('\n}');
    const corpo = ORIG.slice(i + 1, j + 2);
    const req = (m) => (m === '../girassol/mlTokenManager' ? amb.tkML : m === '../tiktok-oauth' ? require('../tiktok-oauth') : require(m));
    const nomes = Object.keys(amb.d);
    vs = new Function(...nomes, 'fetch', 'require', 'ML_REAL_V', corpo + '\nreturn vendasSync;')(...nomes.map(n => amb.d[n]), amb.fetch, req, 2);
  } else {
    /* 19/10 (Fase 3): a peça montada pela configuração ÚNICA (config-empresa) — a equivalência prova que ela dá o mesmo */
    vs = criarVendasSyncDaEmpresa('girassol', { mlTokenManager: () => amb.tkML, deps: () => amb.d, fetch: amb.fetch });

  }
  let erro = null; try { await vs(); } catch (e) { erro = String(e && e.message); }
  return { log: amb.log, disco: limpa(amb.disco), vsy: limpa(amb.d._vsy), erro };
}

const hojeBling = new Date().toISOString().slice(0, 10);
const CENARIOS = {
  'dia vazio': {},
  'dia com ML, Shopee e Magalu': {
    disco: { '/c/conferidos.json': { '501': { conferido_em: '2026-10-17T10:00:00Z' } } },
    bling: (u) => {
      if (/^\/pedidos\/vendas\?/.test(u) && /pagina=1&/.test(u)) return { ok: true, data: { data: [
        { id: 501, numero: 9001, numeroLoja: '2000019000000001', data: hojeBling, total: 150, loja: { id: 1 }, situacao: { id: 9 }, contato: { nome: 'A' } },
        { id: 502, numero: 9002, numeroLoja: '251017ABCDEF', data: hojeBling, total: 80, loja: { id: 2 }, situacao: { id: 6 }, contato: { nome: 'B' } },
        { id: 503, numero: 9003, numeroLoja: 'LU-123', data: hojeBling, total: 60, loja: { id: 3 }, situacao: { id: 6 }, contato: { nome: 'C' } } ] } };
      if (/^\/pedidos\/vendas\/50\d$/.test(u)) { const id = Number(u.split('/').pop());
        return { ok: true, data: { data: { id, loja: { id: id - 500 }, itens: [{ codigo: 'SKU' + id, quantidade: 1, valor: 50, descricao: 'X' }], taxas: { taxaComissao: 5, custoFrete: 3 } } } }; }
      return null;
    },
    fetch: (u) => /api\.mercadolibre\.com\/orders\//.test(u) ? { ok: true, status: 200, json: async () => ({ id: 1, date_created: '2026-10-17T09:00:00.000-03:00', shipping: { id: 77 } }) } : null,
    pesca: () => ({ comissao: 10, frete: 5, costs_ok: true, ship_ok: true }),
  },
};

/* 22/12 (auditoria A043): a ÚNICA diferença nova da peça pro original — cada venda guarda de onde veio o canal (`canal_fonte`:
   'loja' = o mapa oficial das lojas · 'inferido' = o formato do número). O comportamento é provado em
   scripts/teste-canal-oficial-substitui.js; aqui o campo sai da comparação (e tem que ter aparecido). */
let viuFonte = false;
/* 26/12: a peça também deixa escrito quando leu a lista do Bling até o fim (lib/checkout/cancelamentos-aviso; o comportamento é provado em
   scripts/teste-cancelamentos-aviso.js): essa gravação sai da comparação — e tem que ter aparecido, com o nº de vendas certo */
const LIDA = '/c/_vendas_dia_lida.json'; const viuLida = new Set();
/* 28/12 (Codex A108): a peça também guarda, por pedido, o Ads que a Shopee desconta do repasse — acréscimo de propósito; o valor dele é provado em
   teste-shopee-custo-certo, e aqui só que ela guarda, e ANTES da última gravação (a que já saiu podada) */
const REPASSE = '/c/_shopee_ads_repasse.json'; let guardouRepasse = 0;
const semLida = (r) => { const l = r.disco[LIDA]; if (l) viuLida.add(l.vendas); delete r.disco[LIDA];
  if (r.disco[REPASSE]) { const g = r.log.filter((x) => x[0] === 'grava'), i = g.findIndex((x) => x[1] === REPASSE); assert.ok(i >= 0 && g.slice(i + 1).some((x) => /_vendas_dia\.json$/.test(x[1])), 'o Ads do repasse é guardado antes da poda'); guardouRepasse++; delete r.disco[REPASSE]; }
  r.log = r.log.filter((x) => !(x[0] === 'grava' && (x[1] === LIDA || x[1] === REPASSE))); return r; };
/* 02/01/2027: e a entrega do pedido (`servico` e `flex`: o motoboy da venda ainda não bipada) — provada em teste-venda-dia-motoboy */
let viuEntrega = false;
const semFonte = (d) => JSON.parse(JSON.stringify(d), (k, v) => { if (k === 'canal_fonte') { viuFonte = true; return undefined; } if (k === 'servico' || k === 'flex') { viuEntrega = true; return undefined; } return v; });

(async () => {
  for (const [nome, cen] of Object.entries(CENARIOS)) {
    for (const env of [{}, { SHOPEE_SYNC_KEY: 'chave', ADMIN_KEY: 'adm' }]) {
      const salvo = {}; for (const k of Object.keys(env)) { salvo[k] = process.env[k]; process.env[k] = env[k]; }
      const a = await rodar('original', cen), b = semLida(await rodar('peca', cen));
      for (const k of Object.keys(env)) { if (salvo[k] === undefined) delete process.env[k]; else process.env[k] = salvo[k]; }
      const rot = nome + (Object.keys(env).length ? ' (com Shopee e Magalu ligados)' : '');
      assert.strictEqual(b.erro, a.erro, rot + ': erro diferente: ' + b.erro + ' x ' + a.erro);
      assert.deepStrictEqual(b.log, a.log, rot + ': as chamadas externas mudaram');
      assert.deepStrictEqual(semFonte(b.disco), a.disco, rot + ': o que foi gravado mudou (além da origem do canal)');
      assert.deepStrictEqual(b.vsy, a.vsy, rot + ': o estado da rodada (_vsy) mudou');
      assert.ok(a.log.length > 0, rot + ': o cenário não exercitou nada');
    }
  }
  /* 17/10 — a AMB também: a função ORIGINAL dela x a peça com a configuração dela. A ÚNICA diferença permitida é a
     melhoria que só a Girassol tinha — a versão do custo real do ML (a AMB gravava ml_real = 1; a peça grava 2 quando
     o custo E a classificação do envio vieram) — e ela tem que aparecer no cenário com pedido do ML. */
  const ORIG_AMB = fs.readFileSync(path.join(__dirname, 'fixtures', 'vendasSync-amb-antes.txt'), 'utf8');
  const rodarAmb = async (qual, cen) => {
    const amb = ambiente(cen); let vs;
    if (qual === 'original') {
      const i = ORIG_AMB.indexOf('\nasync function vendasSync'), j = ORIG_AMB.lastIndexOf('\n}');
      const req = (m) => (m === '../ambtotal/mlTokenManager' ? amb.tkML : m === '../tiktok-oauth' ? require('../tiktok-oauth') : require(m));
      const nomes = Object.keys(amb.d);
      vs = new Function(...nomes, 'fetch', 'require', ORIG_AMB.slice(i + 1, j + 2) + '\nreturn vendasSync;')(...nomes.map(n => amb.d[n]), amb.fetch, req);
    } else {
      vs = criarVendasSyncDaEmpresa('amb', { mlTokenManager: () => amb.tkML, deps: () => amb.d, fetch: amb.fetch });

    }
    let erro = null; try { await vs(); } catch (e) { erro = String(e && e.message); }
    return { log: amb.log, disco: limpa(amb.disco), vsy: limpa(amb.d._vsy), erro };
  };
  let viuMelhoria = false;
  for (const [nome, cen] of Object.entries(CENARIOS)) {
    for (const env of [{}, { AMBBKP_SHOPEE_SYNC_KEY: 'chave', ADMIN_KEY: 'adm' }]) {
      const salvo = {}; for (const k of Object.keys(env)) { salvo[k] = process.env[k]; process.env[k] = env[k]; }
      const a = await rodarAmb('original', cen), b = semLida(await rodarAmb('peca', cen));
      for (const k of Object.keys(env)) { if (salvo[k] === undefined) delete process.env[k]; else process.env[k] = salvo[k]; }
      const rot = 'AMB · ' + nome + (Object.keys(env).length ? ' (com Shopee e Magalu ligados)' : '');
      // a melhoria documentada: ml_real 1 (AMB) → 2 (peça). Qualquer outra diferença derruba.
      const norm = (d) => JSON.parse(JSON.stringify(d).replace(/"ml_real":2/g, () => { viuMelhoria = true; return '"ml_real":1'; }));
      assert.strictEqual(b.erro, a.erro, rot + ': erro diferente');
      assert.deepStrictEqual(b.log, a.log, rot + ': as chamadas externas mudaram');
      assert.deepStrictEqual(semFonte(norm(b.disco)), a.disco, rot + ': o que foi gravado mudou além da versão do custo real do ML (e da origem do canal)');
      assert.deepStrictEqual(b.vsy, a.vsy, rot + ': o estado da rodada mudou');
    }
  }
  assert.ok(viuMelhoria, 'o cenário com pedido do ML não mostrou a melhoria do custo real (ml_real 2)');
  assert.ok(guardouRepasse > 0, 'a peça não guardou o Ads do repasse da Shopee');
  assert.deepStrictEqual([...viuLida].sort(), [0, 3], 'a peça não marcou a leitura da lista do Bling (dia vazio e dia com 3 vendas)');
  assert.ok(viuEntrega, 'a peça não gravou a entrega do pedido (servico, flex)');
  assert.ok(viuFonte, 'a peça não gravou a origem do canal (canal_fonte) — auditoria A043');
  const am = fs.readFileSync(path.join(raiz, 'amb-checkout-offline', 'index.js'), 'utf8');
  /* 16/11 (montarCheckout, passo 8): as três montam a venda do dia pela peça lib/checkout/vendas-dia-empresa (a mesma montagem,
     com a empresa de cada uma) */
  const pecaVD = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'vendas-dia-empresa.js'), 'utf8');
  const usaPeca = (src, emp) => new RegExp("require\\('\\.\\./lib/checkout/vendas-dia-empresa'\\)\\.criar\\(\\{\\n  empresa: '" + emp + "',").test(src) && /require\('\.\/vendas-dia'\)\.criarVendasSyncDaEmpresa\(empresa, \{/.test(pecaVD) && /const \{[^}]*\bvendasSync\b[^}]*\} = _rotVendas;/.test(src);
  assert.ok(usaPeca(am, 'amb'), 'a AMB não usa a peça');
  /* a configuração que o teste usou é a MESMA que está nos módulos (senão a prova valeria pra outra coisa) */
  /* 19/10 (Fase 3): a configuração NÃO mora mais nos módulos (vem de lib/checkout/config-empresa, conferida linha a linha
     em scripts/teste-config-empresa-checkout.js). Se alguém voltar a escrever à mão numa pasta, cai aqui. */
  for (const arq of ['girassol-backup-offline/gbo-app.js', 'amb-checkout-offline/index.js', 'good-checkout-offline/index.js']) {
    const src = fs.readFileSync(path.join(raiz, arq), 'utf8');
    assert.ok(!/criarVendasSync\(\{\s*\n\s*tag:/.test(src), arq + ': a configuração da venda do dia voltou a ser escrita à mão na pasta');
  }
  /* Codex #711 (P1 ×2): a repesca do custo real (ml_real 1 → 2) NÃO apaga o crédito do billing (que no cache do dia
     pode estar SEM credito_fonte) e LIMPA o frete velho quando a leitura completa diz que não há frete do vendedor */
  { const hojeB = new Date().toISOString().slice(0, 10);
    const linha = (extra) => Object.assign({ id: 601, numero: 9601, numero_loja: '2000019000000601', data: hojeB, marketplace: 'ml', ml_real: 1, credito_ml: 5, frete_ml: 10 }, extra);
    const cen = { disco: { '/c/_vendas_dia.json': { '601': linha({}), '602': linha({ id: 602, numero: 9602, numero_loja: '2000019000000602', credito_fonte: 'costs' }) } },
      pesca: () => ({ costs_ok: true, ship_ok: true, credito: null, frete: null }) };
    const r = await rodar('peca', cen);
    const dia = r.disco['/c/_vendas_dia.json'] || {};
    const a601 = Object.values(dia).find(v => String(v.numero) === '9601'), a602 = Object.values(dia).find(v => String(v.numero) === '9602');
    assert.ok(a601 && a602, 'o cenário da repesca não gravou as linhas: ' + JSON.stringify(Object.keys(dia)));
    assert.strictEqual(a601.credito_ml, 5, 'a repesca apagou o crédito do billing (sem fonte no cache do dia)');
    assert.ok(!('credito_ml' in a602), 'crédito que a própria pesca pôs (fonte costs) e o ML não confirma tinha que sair');
    assert.ok(!('frete_ml' in a601), 'leitura completa sem frete do vendedor e o frete velho ficou na margem');
    assert.strictEqual(a601.ml_real, 2, 'a linha não avançou pra versão 2'); }
  /* 26/12: o carrinho do ML com uma das vendas sem resposta (`parcial`): a tarifa não entra, o frete entra, e o pedido VOLTA pra fila
     (ml_real 1); com o carrinho inteiro, grava e sai dela */
  for (const [reg, tarifa, versao] of [[{ fee: null, parcial: true }, undefined, 1], [{ fee: 34 }, 34, 2]]) {
    const r = await rodar('peca', { disco: { '/c/_vendas_dia.json': { '603': { id: 603, numero: 9603, numero_loja: '2000019000000603', data: new Date().toISOString().slice(0, 10), marketplace: 'ml', ml_real: 1 } } },
      pesca: () => Object.assign({ costs_ok: true, ship_ok: true, frete: 12.5 }, reg) });
    const v = Object.values(r.disco['/c/_vendas_dia.json'] || {}).find((x) => String(x.numero) === '9603');
    assert.ok(v && v.tarifa_ml === tarifa && v.frete_ml === 12.5 && v.ml_real === versao, 'carrinho ' + JSON.stringify(reg) + ': ' + JSON.stringify(v)); }
  /* 19/10 — a GOOD também (ela não tinha venda do dia): a peça com a configuração dela roda o dia com pedidos de ML,
     Shopee e Magalu, grava o _vendas_dia.json e chama o serviço da Shopee pela loja DELA */
  { const amb = ambiente(CENARIOS['dia com ML, Shopee e Magalu']);
    const antesK = process.env.GOODBKP_SHOPEE_SYNC_KEY; process.env.GOODBKP_SHOPEE_SYNC_KEY = 'chave-good';
    const vsG = criarVendasSyncDaEmpresa('good', { mlTokenManager: () => amb.tkML, deps: () => amb.d, fetch: amb.fetch });

    let erroG = null; try { await vsG(); } catch (e) { erroG = e.message; }
    if (antesK === undefined) delete process.env.GOODBKP_SHOPEE_SYNC_KEY; else process.env.GOODBKP_SHOPEE_SYNC_KEY = antesK;
    assert.strictEqual(erroG, null, 'GOOD: a venda do dia estourou: ' + erroG);
    const diaG = amb.disco['/c/_vendas_dia.json'] || {};
    assert.ok(Object.keys(diaG).length >= 3, 'GOOD: a venda do dia não gravou as vendas do dia: ' + JSON.stringify(Object.keys(diaG)));
    assert.ok(amb.log.some(l => l[0] === 'fetch' && /\/good\/interno\/margem-pedidos\?k=/.test(l[1])), 'GOOD: a Shopee não foi chamada pela loja da GOOD');
    const g = fs.readFileSync(path.join(raiz, 'good-checkout-offline', 'index.js'), 'utf8');
    assert.ok(usaPeca(g, 'good'), 'a GOOD não usa a peça');
    assert.ok(/vendasSync: \(\.\.\.a\) => vendasSync\(\.\.\.a\), _inferCanal: \(\.\.\.a\) => _inferCanal\(\.\.\.a\),/.test(g), 'GOOD: a fábrica do painel não recebe a venda do dia (a rota /vendas-sync responderia semPeca)');
    /* 16/11 (montarCheckout, passo 7): o relógio da GOOD é o agendador das três — ele agenda a venda do dia a cada 5 min */
    { const k = g.indexOf("const bootstrap = require('../lib/checkout/agendador').criarAgendador({"), b = k > 0 ? g.slice(k, g.indexOf('\n});', k)) : '';
      const ag = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'agendador.js'), 'utf8');
      assert.ok(/vendasSync: \(\.\.\.a\) => vendasSync\(\.\.\.a\),/.test(b) && /_si\(\(\) => \{ try \{ return vendasSync\(\)\.catch\(\(\) => \{\}\); \} catch \(e\) \{\} \}, 5 \* 60 \* 1000\);/.test(ag), 'GOOD: a venda do dia não está agendada a cada 5 min'); } }
  /* o canal pelo nº do pedido (peça da lib) é o MESMO nas três — 15/11: a AMB e a Girassol usam a peça (a cópia saiu) */
  { const { inferirCanal } = require('../lib/checkout/inferir-canal');
    for (const arq of ['amb-checkout-offline/index.js', 'girassol-backup-offline/gbo-app.js']) {
      const srcA = fs.readFileSync(path.join(raiz, arq), 'utf8');
      assert.ok(/const _inferCanal = require\('\.\/inferir-canal'\)\.inferirCanal;/.test(pecaVD) && /const \{[^}]*\b_inferCanal\b[^}]*\} = _rotVendas;/.test(srcA) && !/function _inferCanal\(/.test(srcA), arq + ': o canal pelo número tem que vir da peça (sem cópia)');
    }
    const esperado = { '': 'outro', '2000019040179196': 'ml', '251017ABCDEF': 'shopee', '585123': 'tiktok', '1512345': 'magalu', '111-2222222-3333333': 'amazon', '99999': 'outro' };
    for (const [nl, canal] of Object.entries(esperado)) assert.strictEqual(inferirCanal(nl), canal, 'canal errado pra ' + nl); }
  // a Girassol usa a peça, com a configuração dela
  const g = fs.readFileSync(path.join(raiz, 'girassol-backup-offline', 'gbo-app.js'), 'utf8');
  assert.ok(usaPeca(g, 'girassol'), 'a Girassol não usa a peça');
  assert.ok(!/\nasync function vendasSync\(\) \{\n  const MAG_EMPRESA/.test(g), 'a cópia antiga da venda do dia continua na Girassol');
  console.log('ok — venda do dia: a peça única faz o que a função da Girassol fazia, e o que a da AMB fazia mais a melhoria do custo real do ML (chamadas, gravações e estado)');
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
