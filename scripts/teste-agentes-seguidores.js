'use strict';
/* A Publicidade de Seguidores no painel dos agentes (25/12/2026), com o código de produção: diz pela fatura se está cobrando, abre a chave no ML, e não escreve em lugar nenhum. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const S = require('../lib/agentes-seguidores'), P = require('../lib/agentes-painel');
const dirs = [], readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } }, HOJE = '2026-12-25';
const com = (l) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'seguidores-')); dirs.push(d); if (l) fs.writeFileSync(path.join(d, '_ml_billing.json'), JSON.stringify({ atualizado: 'x', tarifas: Object.fromEntries(l.map(([dia, v, t], i) => ['k' + i, { d: dia, v, t: t || 'Tarifa por campanha de Publicidade de Seguidores', c: t && /venda/.test(t) ? 'comissao' : 'ads' }])) })); return d; };
const ver = (l, o) => S.montar(Object.assign({ empresa: 'ambtotal', CACHE_DIR: com(l), readJson, hoje: HOJE }, o)), V = 'Tarifa de venda', C = 'Cancelamento da tarifa por campanha de Publicidade de Seguidores';
(async () => {
  let x = ver([['2026-12-23', 28], ['2026-12-24', 28.5], ['2026-12-24', -3, C], ['2026-12-25', 9, V], ['2026-11-20', 99]]);
  assert.deepStrictEqual(x, { link: 'https://vendedores.mercadolivre.com.br/publicidade/sponsor-follow/campaign/317249', cobrando: true, ultima: { dia: '2026-12-24', valor: 25.5 }, total: 53.5, dias: 30, cobre_ate: '2026-12-25' });
  assert.strictEqual(ver([['2026-12-23', 28], ['2026-12-25', 9, V]]).cobrando, false, 'dois dias de fatura sem cobrança: parou');
  assert.strictEqual(ver([['2026-12-20', 28], ['2026-12-21', 9, V]]).cobrando, true, 'a fatura atrasada: vale o último dia que ela cobre');
  assert.deepStrictEqual([ver([['2026-12-25', 9, V]]).ultima, ver([['2026-12-25', 28], ['2026-12-25', -28, C]]).cobrando], [null, false], 'devolvida inteira não é cobrança');
  assert.deepStrictEqual([ver([['2026-11-20', 28]]), ver([['2026-12-17', 28]]), ver([['2026-12-18', 28]]).cobrando], [{ link: x.link, sem_fatura: true, cobre_ate: '2026-11-20' }, { link: x.link, sem_fatura: true, cobre_ate: '2026-12-17' }, true], 'a fatura parada não prova nada');
  assert.deepStrictEqual([ver([['2026-12-21', 28], ['2026-12-25', 9, V]]).dias, ver([['2026-12-01', 9, V], ['2026-12-22', 28]]).dias], [5, 22], 'só os dias que a fatura cobre');
  assert.deepStrictEqual(ver(null), { link: S.link('amb'), sem_fatura: true }); assert.deepStrictEqual([S.link('girassol'), S.link('good'), S.link(null)], [null, null, null], 'empresa sem campanha não ganha o endereço de outra');
  const agora = Date.parse('2026-12-25T22:00:00-03:00'), dc = com([['2026-12-25', 28]]), f = P.publicidadeDaFatura({ empresa: 'ambtotal', CACHE_DIR: dc, readJson, agora }, 7); assert.deepStrictEqual([f.seguidores.cobrando, P.publicidadeDaFatura({ empresa: 'ambtotal', CACHE_DIR: com(null), readJson, agora }, 7).seguidores.sem_fatura], [true, true]);
  /* a tela: o aviso na Geral, a linha na aba Ads, e só um endereço pra abrir (nada é mandado ao ML) */
  const js = /<script>\n'use strict';([\s\S]*)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'))[1], el = {}, pediu = [];
  const doc = { getElementById: (i) => el[i] || (el[i] = { addEventListener(t, fn) { this[t] = fn; } }), querySelectorAll: () => [], addEventListener: (t, fn) => { doc[t] = fn; } }, geral = P.montar({ empresa: 'ambtotal', CACHE_DIR: dc, readJson, agora, env: {}, dias: 7 }); let seg = x;
  new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js)(doc, { search: '', pathname: '/' }, {}, async (u, o) => { pediu.push(o.method + ' ' + u.replace(/^.*(?=\/agentes)/, '')); return { status: 200, json: async () => JSON.parse(JSON.stringify(/fatura/.test(u) ? Object.assign({}, f, { seguidores: seg }) : Object.assign({ ok: true }, geral))) }; }, () => 1, () => {});
  const folga = async () => { for (let i = 0; i < 8; i++) await new Promise((y) => setImmediate(y)); }, aba = async (a) => { doc.click({ target: { closest: () => ({ dataset: { aba: a } }) } }); await folga(); return el.vista.innerHTML; };
  await folga(); let h = el.vista.innerHTML; assert.ok(/está cobrando: R\$\u00a025,50 em 24\/12, R\$\u00a053,50 em 30 dias/.test(h) && h.includes('href="' + x.link + '"'), h.slice(0, 900));
  h = await aba('ads'); assert.ok(/Publicidade de Seguidores<\/b>: <span class="atencao">cobrando/.test(h) && h.includes(x.link)); assert.deepStrictEqual(pediu, ['GET /agentes-ler?dias=30', 'GET /agentes-fatura?dias=30'], 'a fatura é pedida uma vez só');
  seg = { link: x.link, sem_fatura: true, cobre_ate: '2026-11-20' }; el.per.value = '7'; el.per.change(); await folga(); h = el.vista.innerHTML; assert.ok(/a fatura guardada parou em 20\/11, não dá pra saber/.test(h) && !/nenhuma cobrança em/.test(h) && h.includes(x.link), h.slice(-900));
  console.log('ok — a Publicidade de Seguidores: a fatura diz se está cobrando, o painel avisa e abre a chave dela no Mercado Livre, e nada é mandado ao ML');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exitCode = 1; }).finally(() => { for (const x of dirs) fs.rmSync(x, { recursive: true, force: true }); });
