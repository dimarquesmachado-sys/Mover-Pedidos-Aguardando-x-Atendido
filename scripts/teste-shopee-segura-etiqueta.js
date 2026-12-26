'use strict';
/* 15/12 — A SHOPEE SEGURA A ETIQUETA ATÉ UM HORÁRIO DELA (o dono, AMB, 7 pedidos "sem etiqueta" que eram isso: "esses
   pedidos shopee, não dá pra criar um buffered […] igual no MLivre?" e "a partir desse horário, coloca o sistema pra ficar
   perguntando nesse esquema de 12 em 12min ate conseguir a etiqueta"). Prova, com o código de produção:
   (1) shopeeSegura (lib/checkout/freio-etiqueta-shopee): reconhece "logistics.package_can_not_print" no corpo INTEIRO da
       resposta do serviço da Shopee (o real do dono, em que o motivo vem depois dos 1.200 caracteres do log); chave recusada
       e outros erros não são;
   (2) o freio: a espera da Shopee segurando é FIXA de 12 min (não dobra como falha), e o "🔄 Bling agora" zera;
   (3) o ciclo das três empresas (a peça como cada uma roda): marca o pedido (aguardando_disp, fora da fila) com a resposta,
       usa a espera de 12 min, e qualquer outra resposta da Shopee tira a marca;
   (4) a /lista de produção põe o pedido da Shopee no aviso à parte, e o painel servido mostra "aguardando a Shopee". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const F = require('../lib/checkout/freio-etiqueta-shopee');

/* ═══ (1) a resposta real do dono (AMB, 261214UGVBYCC1, 15/12): o motivo aparece depois de 1.200 caracteres ═══ */
const passo = (tipo) => ({ passo: 'download-direto', tipo, http: 200, bytes: 234, formato: null, arquivo: null, conteudo_bytes: 0, motivo: 'formato nao reconhecido', amostra: '{"error":"logistics.shipping_document_should_print_first","message":"The package should print first. Detail: these orders: 261214UGVBYCC1 should print","request_id":"e3e3e7f362a67c6ef4e8ce6e78a7c500:0' });
const criar = (tipo) => ({ passo: 'create', tipo, erro: 'common.batch_api_all_failed', itens: '[{"order_sn":"261214UGVBYCC1","package_number":"OFG250945844870896","fail_error":"logistics.package_can_not_print","fail_message":"The package can not print now. "}]' });
const real = JSON.stringify({ ok: false, loja: 'amb', order_sn: '261214UGVBYCC1', erro: 'nao consegui a etiqueta na Shopee (veja os passos)',
  passos: [{ passo: 'parameter', sugerido: 'THERMAL_AIR_WAYBILL', selecionaveis: ['NORMAL_AIR_WAYBILL', 'THERMAL_AIR_WAYBILL'], cru: '{"error":"","message":"","response":{"result_list":[{"order_sn":"261214UGVBYCC1","suggest_shipping_document_type":"THERMAL_AIR_WAYBILL","selectable_shipping_document_type":["NORMAL_AIR_WAYBILL","THERMAL_AIR_WAYBILL"]}]},"warning":null,"request_id":"e3e3e7f362a67c4ee4cc4073dbeed200:0400000898afe082:030000339eb90523"}' },
    { passo: 'pacotes', encontrados: ['OFG250945844870896'] }, passo('THERMAL_AIR_WAYBILL +pkg'), criar('THERMAL_AIR_WAYBILL +pkg')] });
assert.ok(real.indexOf('package_can_not_print') > 1200, 'o caso real: o motivo vem depois dos 1.200 caracteres (' + real.indexOf('package_can_not_print') + ')');
assert.strictEqual(F.shopeeSegura(502, real), true, 'a resposta real do dono: a Shopee está segurando');
assert.strictEqual(F.shopeeSegura(502, real.slice(0, 1200)), false, '(o recorte do log não basta — por isso o ciclo lê a resposta inteira)');
assert.strictEqual(F.shopeeSegura(401, real), false, 'chave recusada nunca é "a Shopee segurando"');
assert.strictEqual(F.shopeeSegura(403, real), false, 'chave recusada nunca é "a Shopee segurando"');
assert.strictEqual(F.shopeeSegura(502, real.split('package_can_not_print').join('package_xx')), false, 'outro erro da Shopee não é');
assert.strictEqual(F.shopeeSegura(502, ''), false, 'sem corpo não é');

/* ═══ (2) o freio: 12 min fixos, sem dobrar ═══ */
let agora = 1e12;
const fr = F.criarFreio(() => agora);
assert.strictEqual(F.SHOPEE_SEGURA_MS, 12 * 60000, 'de 12 em 12 min');
fr.aguardar('sh:X', 'a Shopee ainda segura', F.SHOPEE_SEGURA_MS);
assert.deepStrictEqual(fr.estado('sh:X'), { n: 0, ultimo: 'a Shopee ainda segura', faltaMin: 12 }, 'espera 12 min');
agora += 11 * 60000; assert.ok(fr.estado('sh:X'), 'aos 11 min ainda espera');
agora += 60000; assert.strictEqual(fr.estado('sh:X'), null, 'aos 12 min pergunta de novo');
for (let i = 0; i < 5; i++) { fr.aguardar('sh:X', 'm', F.SHOPEE_SEGURA_MS); agora += 12 * 60000; assert.strictEqual(fr.estado('sh:X'), null, 'a 12 min de novo, sempre (não dobra como falha): volta ' + i); }
fr.aguardar('sh:X', 'm', F.SHOPEE_SEGURA_MS); assert.strictEqual(fr.zerar(), 1); assert.strictEqual(fr.estado('sh:X'), null, 'o "Bling agora" zera');
/* o que NÃO muda: a falha comum continua dobrando */
fr.falhou('sh:Y'); fr.falhou('sh:Y'); assert.strictEqual(fr.estado('sh:Y'), null); fr.falhou('sh:Y'); assert.strictEqual(fr.estado('sh:Y').faltaMin, 5);

/* ═══ (3) o ciclo das três (a peça como cada empresa roda) ═══ */
const parte3 = async () => { for (const [emp, ciclo] of [['AMB', 'amb-checkout-offline/ciclo.js'], ['GOOD', 'good-checkout-offline/ciclo.js'], ['Girassol', 'girassol-backup-offline/ciclo.js']]) {
  const src = require('./_fonte-ciclo').ler(raiz, ciclo);
  const i0 = src.indexOf('const urlEtq = SH_URL'), i1 = src.indexOf('let etiquetaMM = false', i0);
  assert.ok(i0 > 0 && i1 > i0, emp + ': os marcadores do bloco da Shopee'); const bloco = src.slice(i0, i1);
  assert.ok(/aguardando_disp: !!_aguardaDispML && !\(temEtiqueta \|\| etiquetaMM\),/.test(src), emp + ': a marca não vai pro pedido');
  /* RODA o bloco da Shopee de produção (recortado entre dois marcadores do ciclo da empresa), com o fetch, o disco e o
     freio simulados, e olha a marca que sai. Codex #1321: a leitura do corpo que cai no meio (rede) não decide nada — fica a
     marca da rodada anterior, como na falha de rede do fetch. */
  const j0 = src.indexOf("if (!_shFreado && !temEtiqueta && mkt === 'shopee'"), j1 = src.indexOf('/* 15/12: a Shopee segurando = 12 em 12 min */', j0);
  assert.ok(j0 > 0 && j1 > j0, emp + ': os marcadores do bloco da Shopee (execução)');
  const AsyncFunction = (async () => {}).constructor;
  const roda = new AsyncFunction('fetch', 'require', 'fs', '_freioSh', 'antes',
    "let _shFreado = false, temEtiqueta = false, etqEhPdf = false, _motivoEtq = null, _aguardaDispML = antes; const mkt = 'shopee', ped = { numero: 8000, numeroLoja: 'SN1' }, LOJA_SHOPEE = 'amb', LOG = 'T', _shKey = 'sh:SN1', _etqPath = '/x/e.zpl', _etqPdfPath = '/x/e.pdf'; const _semSegredo = (x) => String(x || '');\n"
    + src.slice(j0, j1) + '\n}   /* fecha o if do bloco */\nreturn { aguarda: _aguardaDispML, temEtiqueta, motivo: _motivoEtq };');
  const reqCiclo = (m) => (m === '../escrita-atomica' ? { gravarAtomico() {} } : null) || require(m.replace(/^\.\//, '../lib/checkout/').replace(/^\.\.\/lib\/checkout\//, '../lib/checkout/'));
  const caso = async (antes, resposta) => {
    const freio = { quem: null, aguardar(k, m, ms) { this.quem = 'aguardar:' + ms; }, falhou() { this.quem = 'falhou'; }, ok() { this.quem = 'ok'; } };
    const fetch = async () => { if (resposta === 'rede') throw new Error('socket hang up'); return resposta; };
    const log = console.log; console.log = () => {};
    try { const r = await roda(fetch, reqCiclo, { writeFileSync() {} }, freio, antes); r.freio = freio.quem; return r; } finally { console.log = log; }
  };
  const erro = (status, corpo) => ({ ok: false, status, headers: { get: () => null }, text: async () => { if (corpo instanceof Error) throw corpo; return corpo; } });
  const doc = (buf) => ({ ok: true, status: 200, headers: { get: () => 'zpl' }, buffer: async () => { if (buf instanceof Error) throw buf; return buf; } });
  const process_ = process.env.SHOPEE_SYNC_KEY; process.env.SHOPEE_SYNC_KEY = 'k';
  let r = await caso(false, erro(502, real));
  assert.ok(r.aguarda === true && r.freio === 'aguardar:' + F.SHOPEE_SEGURA_MS && /segura a etiqueta/.test(r.motivo), emp + ': a resposta real marca e espera 12 min ' + JSON.stringify(r));
  r = await caso(true, erro(502, real.split('package_can_not_print').join('outro_erro')));
  assert.ok(r.aguarda === false && r.freio === 'falhou', emp + ': outra resposta da Shopee tira a marca ' + JSON.stringify(r));
  r = await caso(true, erro(502, new Error('corpo cortado')));
  assert.ok(r.aguarda === true && r.freio === 'aguardar:' + F.SHOPEE_SEGURA_MS, emp + ': a leitura do corpo caiu e a marca saiu (Codex #1321) ' + JSON.stringify(r));
  r = await caso(false, erro(502, new Error('corpo cortado')));
  assert.ok(r.aguarda === false && r.freio === 'falhou', emp + ': sem marca antes, a leitura que cai não inventa marca ' + JSON.stringify(r));
  r = await caso(true, doc(new Error('corpo cortado')));
  assert.ok(r.aguarda === true && r.temEtiqueta === false, emp + ': o documento que não chegou inteiro tirou a marca (Codex #1321) ' + JSON.stringify(r));
  r = await caso(true, doc(Buffer.from('^XA' + 'x'.repeat(400) + '^XZ')));
  assert.ok(r.aguarda === false && r.temEtiqueta === true && r.freio === 'ok', emp + ': a etiqueta chegou e a marca não saiu ' + JSON.stringify(r));
  r = await caso(true, 'rede');
  assert.ok(r.aguarda === true, emp + ': a falha de rede tirou a marca ' + JSON.stringify(r));
  if (process_ === undefined) delete process.env.SHOPEE_SYNC_KEY; else process.env.SHOPEE_SYNC_KEY = process_;
} };

/* ═══ (4) a /lista de produção e o painel servido ═══ */
let _fim = false;
process.on('beforeExit', () => { if (!_fim) { console.error('FALHOU: o teste terminou sem chegar ao fim'); process.exitCode = 1; } });
(async () => {
  await parte3();
  process.env.ADMIN_KEY = 'chave-teste';
  require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async () => { throw new Error('sem rede'); } };
  for (const [emp, arq, pref, envDir, painel] of [['AMB', 'amb-checkout-offline/index.js', '/amb-checkout-offline', 'AMBBKP_CACHE_DIR', 'amb-checkout-offline/painel.html'],
                                                  ['GOOD', 'good-checkout-offline/index.js', '/good-checkout-offline', 'GOODBKP_CACHE_DIR', 'good-checkout-offline/painel.html'],
                                                  ['Girassol', 'girassol-backup-offline/gbo-app.js', '/girassol-backup-offline', 'GIRABKP_CACHE_DIR', 'girassol-backup-offline/painel.html']]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shsegura-' + emp + '-')); process.env[envDir] = dir;
    const base = { cliente: 'K', nf_emissao: '2026-12-14', nf_id: 1, tem_etiqueta: false, visto_em: '2026-12-14T11:00:00.000Z' };
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({
      '800': Object.assign({ numero: 8000, nf_numero: '006902', marketplace: 'shopee', numero_loja: '261214UGVBYCC1', aguardando_disp: true, etq_motivo: 'a Shopee ainda segura a etiqueta' }, base),
      '801': Object.assign({ numero: 8001, nf_numero: '006903', marketplace: 'shopee', numero_loja: '261214UH49JPM4', etq_motivo: 'a Shopee não entregou a etiqueta (HTTP 502)' }, base) }));
    const mod = require(path.join(raiz, arq));
    const h = mod.routes(async () => ({}));
    const u = new URL('http://x' + pref + '/lista?k=chave-teste');
    const res = { _s: 0, _b: '', writeHead(st) { this._s = st; }, setHeader() {}, end(b) { this._b = String(b || ''); } };
    await h({ method: 'GET', url: u.pathname + u.search, headers: {} }, res, u);
    const o = JSON.parse(res._b);
    assert.deepStrictEqual([o.sem_etiqueta_pedidos.map((x) => String(x.numero)), o.sem_etiqueta, (o.aguardando_disp_pedidos || []).map((x) => String(x.numero) + ':' + x.marketplace)],
      [['8001'], 1, ['8000:shopee']], emp + ': o da Shopee segurando sai da fila de sem etiqueta e vai pro aviso à parte');
    const pn = require('./_fonte-painel').ler(raiz, painel);
    const fn = (nome) => { const m = new RegExp('\\nfunction ' + nome + '\\([^)]*\\)\\{[\\s\\S]*?\\n\\}').exec(pn); assert.ok(m, emp + ': não achei ' + nome); return m[0]; };
    const ramo = /\n  if\(filtroMkt==='aguardandoml'\)\{[\s\S]*?\n    return;\n  \}/.exec(pn); assert.ok(ramo, emp + ': a lista do aguardando');
    const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
    const desenhar = (lista) => { const box = { innerHTML: '' };
      const api = new Function('box', 'souAdmin', 'abrirDanfe', 'toast', 'MKT', 'esc', 'linkBlingPedido', 'linkBlingNF', 'blocoHora', 'filtroMkt', 'aguardaMLCache',
        fn('_avisoDispML') + '\nfunction desenha(){' + ramo[0] + '\n box.innerHTML = "FILA"; }\nreturn { _avisoDispML, desenha };')(
        box, () => true, () => {}, () => {}, { ml: { n: 'ML', c: '#ffe600' }, shopee: { n: 'Shopee', c: '#ee4d2d' }, outro: { n: 'Outro', c: '#999' } }, esc, () => '', () => '', () => '', 'aguardandoml', lista);
      api.desenha(); return { html: box.innerHTML, aviso: api._avisoDispML({ aguardando_disp_pedidos: lista }) }; };
    let t = desenhar(o.aguardando_disp_pedidos);
    assert.ok(/⏳ aguardando a Shopee/.test(t.html) && /a Shopee ainda segura a etiqueta/.test(t.html) && /12 em 12 min/.test(t.html) && !/aguardando o ML|ML ainda não liberou/.test(t.html), emp + ': o card da Shopee — ' + t.html.slice(0, 300));
    assert.ok(/⏳ 1 aguardando a Shopee liberar: 8000/.test(t.aviso), emp + ': o aviso — ' + t.aviso.slice(-120));
    t = desenhar([{ id: '1', numero: 5, marketplace: 'ml' }, { id: '2', numero: 6, marketplace: 'shopee' }]);
    assert.ok(/⏳ 2 aguardando o ML\/a Shopee liberar: 5, 6/.test(t.aviso) && /⏳ aguardando o ML/.test(t.html) && /⏳ aguardando a Shopee/.test(t.html), emp + ': ML e Shopee juntos');
    t = desenhar([{ id: '1', numero: 5, marketplace: 'ml' }]);
    assert.ok(/⏳ 1 aguardando o ML liberar: 5/.test(t.aviso) && /o ML ainda não liberou a etiqueta/.test(t.html), emp + ': só o ML continua como era');
  }
  _fim = true;
  console.log('ok — a Shopee segurando a etiqueta: reconhecida na resposta inteira, sai da fila pro aviso "aguardando a Shopee" e é perguntada de 12 em 12 min, nas três empresas');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
