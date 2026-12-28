'use strict';
/* 28/12/2026 — AUDITORIA DO CODEX DE DEZ/2026, FICHA A251: "Nova loja Full herda a loja e a unidade da AMB na extensão".
   O importador de NF-e do Full (ct-nf.js) de produção, num navegador de mentira: o Bling (a tela do importador, o upload e o processar) e os dois
   servidores respondidos aqui. O que se confere é o que CHEGA ao Bling:
     A. a AMBTotal e a GOOD importam como sempre, com os números delas;
     B. empresa sem os números do Full na ficha: nada vai pro Bling, e a tela diz o que falta cadastrar;
     C. outra conta do Bling aberta — já na 1ª vez, num navegador novo, e também quando ela muda entre a checagem e o clique: nada vai;
     D. o servidor respondendo por outra loja: nada vai;
     E. (A250) o servidor não deu baixa: a tela diz quais notas não entraram, ou que foi o registro que falhou.
   Rodar: node scripts/teste-toolbox-full-cadastro.js */
const assert = require('assert');
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', f), 'utf8');
const AMB = '14901993834', GOOD = '4956030980';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function navegador(o) {
  o = Object.assign({ tbEmpresa: 'amb', conta: AMB, storage: {}, ficha: null, shopee: {}, magalu: null, automatico: true, registro: [200, { ok: true }] }, o);
  const guardado = Object.assign({ tb_empresa: o.tbEmpresa, sp_automatico: o.automatico, automatico: o.automatico }, o.storage);
  const chamadas = []; let conta = o.conta;
  const paineis = {}; const teclas = [];
  const mk = () => {
    const e = { _cls: new Set(), _h: {}, _q: {}, style: {}, textContent: '', value: '', checked: false, disabled: false, innerHTML: '', id: '' };
    e.classList = { add: (...c) => c.forEach((x) => e._cls.add(x)), remove: (...c) => c.forEach((x) => e._cls.delete(x)), toggle: (c) => (e._cls.has(c) ? e._cls.delete(c) : e._cls.add(c)), contains: (c) => e._cls.has(c) };
    e.addEventListener = (t, f) => { e._h[t] = f; };
    e.appendChild = () => {};
    e.querySelector = (s) => e._q[s] || (e._q[s] = mk());
    return e;
  };
  const resp = (status, corpo) => ({ ok: status < 300, status, redirected: false, url: '', headers: { get: () => null }, text: async () => (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)), json: async () => (typeof corpo === 'string' ? JSON.parse(corpo) : corpo), blob: async () => ({ size: 1200 }) });
  const ctx = {
    console, setTimeout, clearTimeout, Date, JSON, String, Number, Math, Promise, Error, Map, Set, RegExp, Object, Array, encodeURIComponent, decodeURIComponent, URLSearchParams,
    FormData: class { append() {} }, confirm: () => { throw new Error('nada mais pergunta por vínculo'); },
    location: { href: 'https://www.bling.com.br/', hostname: 'www.bling.com.br', pathname: '/' },
    document: { getElementById: (id) => paineis[id] || null, createElement: () => mk(), body: { appendChild: (e) => { paineis[e.id] = e; } }, addEventListener: (t, f) => { if (t === 'keydown') teclas.push(f); }, querySelector: () => null },
    chrome: { storage: { local: {
      get: (k, cb) => { const out = {}; if (Array.isArray(k)) k.forEach((x) => { if (x in guardado) out[x] = guardado[x]; }); else Object.keys(k).forEach((x) => { out[x] = x in guardado ? guardado[x] : k[x]; }); if (cb) cb(out); return Promise.resolve(out); },
      set: (v, cb) => { Object.assign(guardado, v); if (cb) cb(); return Promise.resolve(); },
    } }, runtime: { getManifest: () => ({ version: '0' }), sendMessage: () => {} } },
    fetch: async (url, op) => {
      url = String(url); chamadas.push({ url, corpo: op && op.body });
      if (url === '/importador.notas.fiscais.lote.php') return resp(200, '<script>initForm(' + conta + ')</script>');
      if (url.startsWith('/upload.restore.php')) return resp(200, { success: true, tmp: 'tmp1' });
      if (url.startsWith('/services/importador.notas.fiscais.lote.server.php')) return resp(200, 'Nota 1 importada com sucesso.');
      if (/\/fbs\/ext\/estado/.test(url)) return resp(200, Object.assign({ ok: true, empresa: decodeURIComponent(/onrender\.com\/([^/]+)\//.exec(url)[1]), precisa: true, novas_saida: 2, arquivo: 'fbs.zip', url_zip_saida: '/x/fbs/zip/saida.zip?t=1' }, o.shopee));
      if (/\/magalu\/nf-full\/ext\/estado/.test(url)) return o.magalu ? resp(200, Object.assign({ ok: true, precisa: true, novas_saida: 1, arquivo: 'mg.zip', url_zip_saida: '/magalu/zip', verificado_em: new Date().toISOString() }, o.magalu)) : resp(404, { ok: false, erro: 'idEmpresa não reconhecido' });
      if (/ext\/registrar/.test(url)) { if (!o.registro) throw new Error('sem rede'); return resp(...o.registro); }
      if (/zip|\/fbs\/ext\/buscar/.test(url)) return resp(200, { ok: true });
      throw new Error('não previsto: ' + url);
    },
  };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(ler('tb-empresas.js') + '\n' + (o.ficha || ''), ctx);
  for (const f of ['tb-importacao.js', 'ct-nf.js']) vm.runInContext(ler(f), ctx, { filename: f });
  const painel = (id) => { const p = paineis[id + '-painel']; return { msg: p.querySelector('#' + id + '-msg').textContent, btn: p.querySelector('#' + id + '-btn'), aberto: p._cls.has('visivel') }; };
  return {
    chamadas, guardado, trocarConta: (c) => { conta = c; },
    shopee: () => painel('nfshopee'), magalu: () => painel('nfmagalu'),
    chamarPainel: (k) => teclas.forEach((f) => f({ ctrlKey: true, altKey: true, key: k, preventDefault() {} })),
    noBling: () => chamadas.filter((c) => /^\/(upload|services)/.test(c.url)).map((c) => (/^\/upload/.test(c.url) ? 'upload ' + /idEmpresa=(\d*)/.exec(c.url)[1] : 'processar ' + decodeURIComponent(c.corpo).split('&xajaxargs[]=').slice(2, 6).join(' '))),
  };
}
/* a empresa que ainda não existe */
const LIRIO = (full) => "TB_EMPRESAS.lirio = { nome: 'Lírio Casa', curto: 'Lírio', emoji: '🌷', canonico: 'lirio', aliases: [], sem: [], blingFull: " + JSON.stringify(full) + " }; TB_ORDEM.push('lirio');";
const chaveSp = { tbSpKey: 'K', sp_chave: 'K', sceKey: 'K', tbBlingKey: 'K', chave: 'K', tbFbsKey: 'K', shopeeKey: 'K' };

(async () => {
  /* ═══ A — o de sempre ═══ */
  let n = navegador({ storage: chaveSp }); await espera(120);
  assert.deepStrictEqual(n.noBling(), ['upload ' + AMB, 'processar S 206017368 2920348 true'], 'AMBTotal, Shopee Full: a loja e a unidade dela, contas sim — ' + n.shopee().msg);
  assert.ok(/Pronto/.test(n.shopee().msg) && n.chamadas.some((c) => /\/amb\/fbs\/ext\/registrar/.test(c.url)));
  n = navegador({ storage: Object.assign({ sp_loja: 'amb' }, chaveSp), shopee: { precisa: false }, magalu: { empresa: 'amb' } }); await espera(120);
  assert.deepStrictEqual(n.noBling(), ['upload ' + AMB, 'processar S 206018666 2920232 true'], 'AMBTotal, Magalu Full — ' + n.magalu().msg);
  n = navegador({ tbEmpresa: 'good', conta: GOOD, storage: chaveSp, magalu: { empresa: 'good', novas_entrada: 1, url_zip_entrada: '/magalu/zip2' } }); await espera(120);
  assert.deepStrictEqual(n.noBling(), ['upload ' + GOOD, 'processar S 203381869 1726045 true', 'upload ' + GOOD, 'processar E 203381869 1726045 false'], 'GOOD, Magalu Full, saída e entrada');
  assert.deepStrictEqual([n.shopee().aberto, /As notas são da AMBTotal .* e esta aba está na GOOD Import/.test(n.shopee().msg)], [false, true], 'e o Shopee Full (da AMBTotal) fica quieto na aba da GOOD');

  /* ═══ B — a loja nova sem os números dela ═══ */
  const semShopee = { conta: '777', magalu: { loja: '1', unidade: '2' } };
  n = navegador({ tbEmpresa: 'lirio', conta: '777', ficha: LIRIO(semShopee), storage: Object.assign({ sp_loja: 'lirio' }, chaveSp) }); await espera(120);
  assert.deepStrictEqual(n.noBling(), [], 'A251: nada vai com a loja e a unidade da AMBTotal');
  let s = n.shopee();
  assert.ok(s.aberto && /Lírio Casa: falta cadastrar na Toolbox a loja e a unidade de negócio do Shopee Full no Bling/.test(s.msg) && /continuam esperando/.test(s.msg) && /2 de saída/.test(s.msg), 'e a tela diz o que falta e quantas esperam: ' + s.msg);
  s.btn._h.click(); await espera(60);
  assert.deepStrictEqual([n.noBling(), n.chamadas.some((c) => /registrar/.test(c.url))], [[], false], 'o botão confere de novo, sem importar nem dar baixa');
  n = navegador({ tbEmpresa: 'lirio', conta: '777', ficha: LIRIO(semShopee), storage: Object.assign({ sp_loja: 'lirio' }, chaveSp), shopee: { precisa: false } }); await espera(80);
  assert.strictEqual(n.shopee().aberto, false, 'sem nota esperando, não incomoda');
  n.chamarPainel('s'); await espera(80);
  assert.ok(n.shopee().aberto && /falta cadastrar/.test(n.shopee().msg) && !n.chamadas.some((c) => /ext\/buscar/.test(c.url)), 'chamou na mão: diz o que falta, sem disparar a busca');
  n = navegador({ tbEmpresa: 'lirio', conta: '777', ficha: LIRIO({ magalu: { loja: '1', unidade: '2' }, shopee: { loja: '3', unidade: '4' } }), storage: Object.assign({ sp_loja: 'lirio' }, chaveSp), magalu: { empresa: 'lirio' } }); await espera(120);
  assert.deepStrictEqual([n.noBling(), /falta cadastrar na Toolbox o número da conta do Bling do Shopee Full/.test(n.shopee().msg), /número da conta do Bling do Magalu Full/.test(n.magalu().msg), n.magalu().btn.disabled], [[], true, true, true], 'sem a conta: não dá pra saber se a aba é a dela — ' + n.shopee().msg);
  n = navegador({ tbEmpresa: 'lirio', conta: '777', ficha: LIRIO({ conta: '777', shopee: { loja: '3', unidade: '4' } }), storage: Object.assign({ sp_loja: 'lirio' }, chaveSp), magalu: { empresa: 'lirio' } }); await espera(120);
  assert.deepStrictEqual([n.noBling(), /falta cadastrar na Toolbox a loja e a unidade de negócio do Magalu Full/.test(n.magalu().msg)], [['upload 777', 'processar S 3 4 true'], true], 'cadastro completo do Shopee: importa com os números DELA; o Magalu, que falta, não');
  n = navegador({ storage: Object.assign({ sp_loja: 'loja-que-nao-existe' }, chaveSp) }); await espera(120);
  assert.deepStrictEqual([n.noBling(), /"loja-que-nao-existe" não está no cadastro/.test(n.shopee().msg)], [[], true], n.shopee().msg);

  /* ═══ C — a conta aberta ═══ */
  n = navegador({ conta: GOOD, storage: chaveSp }); await espera(120);
  assert.deepStrictEqual([n.noBling(), n.shopee().aberto], [[], false], 'navegador novo, na conta da GOOD: nada vai (antes, a 1ª importação ia e ainda "aprendia" a conta errada)');
  n.chamarPainel('s'); await espera(80);
  assert.ok(n.shopee().aberto && /Entre no Bling da AMBTotal/.test(n.shopee().msg) && /Nada foi importado/.test(n.shopee().msg));
  n.trocarConta(AMB); n.shopee().btn._h.click(); await espera(120);
  assert.deepStrictEqual(n.noBling(), ['upload ' + AMB, 'processar S 206017368 2920348 true'], 'entrou na certa: importa');
  n = navegador({ conta: '123', storage: chaveSp }); await espera(80); n.chamarPainel('s'); await espera(80);
  assert.ok(/esta aba está na conta 123\./.test(n.shopee().msg), 'conta que não é de nenhuma: ' + n.shopee().msg);
  n = navegador({ storage: chaveSp, automatico: false, magalu: { empresa: 'amb' } }); await espera(80);
  n.chamarPainel('s'); await espera(80);
  assert.deepStrictEqual([n.noBling(), n.shopee().btn.textContent], [[], 'Importar agora']);
  n.trocarConta(GOOD); n.shopee().btn._h.click(); n.magalu().btn._h.click(); await espera(120);
  assert.deepStrictEqual([n.noBling(), /esta aba está na GOOD Import/.test(n.shopee().msg), /esta aba está na GOOD Import/.test(n.magalu().msg), n.chamadas.some((c) => /registrar/.test(c.url))], [[], true, true, false], 'a conta mudou entre a checagem e o clique: nada vai, nos dois canais — ' + n.shopee().msg);

  /* ═══ D — o servidor respondendo por outra ═══ */
  n = navegador({ storage: chaveSp, shopee: { empresa: 'good' } }); await espera(80); n.chamarPainel('s'); await espera(80);
  assert.deepStrictEqual([n.noBling(), /respondeu pela loja "good"/.test(n.shopee().msg)], [[], true], n.shopee().msg);

  /* ═══ E — a baixa que o servidor recusou ═══ */
  const casos = [
    [[409, { ok: false, nao_estao: ['NF 12/2'], erro: '1 de 2 nota(s) NÃO estão no Bling (NF 12/2): a importação não as gravou. Elas continuam pendentes' }], (t) => /^⚠ 1 de 2 nota\(s\) NÃO estão no Bling \(NF 12\/2\).*Importe de novo\.$/.test(t) && !/Importadas no Bling/.test(t)],
    [[409, { ok: false, erro: 'o lote expirou' }], (t) => /Importadas no Bling, mas o REGISTRO no servidor falhou \(HTTP 409: o lote expirou\)/.test(t)],
    [[500, 'página de erro'], (t) => /falhou \(HTTP 500\)/.test(t)],
    [null, (t) => /falhou \(sem rede\)/.test(t)],
  ];
  for (const [registro, certo] of casos) {
    n = navegador({ storage: chaveSp, magalu: { empresa: 'amb' }, registro }); await espera(150);
    for (const canal of ['shopee', 'magalu']) { const t = n[canal](); assert.ok(certo(t.msg) && t.aberto && t.btn.textContent === 'Importar de novo', canal + ' ' + JSON.stringify(registro) + ' → ' + t.msg); }
  }

  /* os números da ficha são os que o servidor já usa */
  const mg = fs.readFileSync(path.join(__dirname, '..', 'magalu-oauth', 'index.js'), 'utf8');
  const { TB_EMPRESAS } = require('../toolbox-extensao/tb-empresas.js');
  for (const [k, env] of [['good', 'GOOD'], ['amb', 'AMB']]) {
    const de = (x) => new RegExp('process\\.env\\.BLING_' + x + '_' + env + "\\s*\\|\\| '(\\d+)'").exec(mg)[1], b = TB_EMPRESAS[k].blingFull;
    assert.deepStrictEqual([b.conta, b.magalu.loja, b.magalu.unidade], [de('EMPRESA'), de('LOJA'), de('UNIDADE')], k + ': a ficha e o magalu-oauth dizem o mesmo');
  }
  console.log('✅ teste-toolbox-full-cadastro: cada empresa com os números dela, e a conta conferida antes');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
