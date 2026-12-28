'use strict';
/* 28/12/2026 — o TikTok só aceita 9 fotos. O dono: "seja excluindo e logo depois já reinserindo as imagens". A peça de produção (lib/checkout/rotas-fotos-tiktok, com o
   cliente do Bling de verdade, lib/drive-imagens-bling, sobre um Bling de mentira) e o lado da Esteira. O que não pode acontecer: perder foto. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = require('../lib/checkout/rotas-fotos-tiktok'), X = require('../toolbox-extensao/ct-esteira-fotos-tiktok'), BG = require('../toolbox-extensao/bg-fotos-tiktok');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-')), arq = path.join(dir, T.ARQ), F = (n, p = 'f') => Array.from({ length: n }, (_, i) => 'https://x/' + p + (i + 1));
const banco = {}; let cai = null, muda = null, semLer = false, meia = false, patches = [], agora = 1e12;
const buscar = async (url, op) => {
  const id = /produtos\/(\d+)/.exec(url)[1], p = banco[id];
  if (op.method === 'PATCH') {
    const c = JSON.parse(op.body); patches.push([id, fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : {}, c]);
    if (cai && cai(patches.length)) return { ok: false, status: 500, text: async () => '{"error":"caiu"}' };
    p.ext = c.midia.imagens.externa.map((x) => x.link).filter(Boolean); if (muda) p.ext = p.ext.map(muda); if (meia) p.ext = p.ext.slice(0, 10); return { ok: true, status: 200, text: async () => '{}' };
  }
  if (semLer && patches.length) return { ok: false, status: 503, text: async () => '{}' };
  return { ok: true, status: 200, text: async () => JSON.stringify({ data: p ? { id, formato: p.kit ? 'E' : 'S', estrutura: p.kit, midia: { imagens: { externas: p.ext.map((link) => ({ link })), internas: Array(p.int || 0).fill({ link: 'i' }) } } } : null }) };
};
const cliente = require('../lib/drive-imagens-bling').criar({ tokens: { garantirToken: async () => 't', renovarToken: async () => 't', lerTokens: () => ({}) }, conta: 'girassol', rotulo: 'teste', pausaMs: 0, buscar, porteiro: { chamar: (f) => f() } });
const nova = () => T.criarPeca({ empresa: 'girassol', dir, bling: () => cliente, agora: () => agora }), guardado = () => (fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : {});
(async () => {
  const P = nova();
  /* o caminho normal: 12 → 9 → 12, na ordem, e a lista está no disco ANTES do corte */
  banco[1] = { ext: F(12), kit: { tipoEstoque: 'V', componentes: [{ produto: { id: 5 }, quantidade: 2 }] } };
  assert.deepStrictEqual(await P.cortar('1'), { ok: true, cortou: true, fotos: 12, ficou: 9 }); assert.deepStrictEqual(banco[1].ext, F(9)); assert.deepStrictEqual(patches[0][1][1].links, F(12), 'guardou antes de tirar');
  assert.strictEqual(patches[0][2].estrutura.componentes[0].quantidade, 2, 'o kit vai com a composição');
  /* cortar de novo sem ter devolvido não troca a lista de 12 pela de 9 */
  assert.strictEqual((await P.cortar('1')).fotos, 12); assert.deepStrictEqual(guardado()[1].links, F(12));
  assert.deepStrictEqual(await P.devolver('1'), { ok: true, fotos: 12 }); assert.deepStrictEqual([banco[1].ext, guardado()], [F(12), {}]); assert.deepStrictEqual(await P.devolver('1'), { ok: true, nada: true });
  /* até 9, não mexe */
  patches = []; banco[2] = { ext: F(9) }; assert.deepStrictEqual(await P.cortar('2'), { ok: true, cortou: false, fotos: 9 }); assert.strictEqual(patches.length, 0);
  /* as fotos de dentro do Bling contam, e não são tocadas */
  banco[3] = { ext: F(10), int: 2 }; assert.strictEqual((await P.cortar('3')).cortou, true); assert.strictEqual(banco[3].ext.length, 7); await P.devolver('3'); assert.strictEqual(banco[3].ext.length, 10);
  patches = []; banco[4] = { ext: F(3), int: 9 }; assert.ok(/direto no Bling/.test((await P.cortar('4')).erro)); assert.strictEqual(patches.length, 0);
  /* o corte falhou: volta na hora; e se nem voltar dá, fica guardado e a vigia devolve, na hora certa, mesmo num processo novo */
  patches = []; cai = (n) => n === 1; assert.strictEqual((await P.cortar('1')).ok, false); assert.deepStrictEqual([banco[1].ext, guardado()], [F(12), {}]); cai = null;
  assert.strictEqual((await P.cortar('1')).cortou, true); const Q = nova(); assert.deepStrictEqual(Q.pendentes().map((x) => [x.id, x.fotos]), [['1', 12]]);
  assert.strictEqual(await Q.ronda(), 0, 'cedo: a exportação pode estar rodando'); assert.strictEqual(banco[1].ext.length, 9);
  agora += T.GUARDA_MS; cai = () => true; assert.strictEqual(await Q.ronda(), 0); assert.deepStrictEqual([guardado()[1].tentativas, guardado()[1].links.length], [1, 12], 'falhou: continua guardado'); cai = null;
  agora += 3600000; assert.strictEqual(await Q.ronda(), 1); assert.deepStrictEqual([banco[1].ext, guardado()], [F(12), {}]);
  /* trocaram as fotos no meio: valem as novas */
  await P.cortar('1'); banco[1].ext = F(6, 'nova'); assert.strictEqual((await P.devolver('1')).trocadas, true); assert.deepStrictEqual([banco[1].ext, guardado()], [F(6, 'nova'), {}]);
  /* apagaram ou trocaram de ordem: também é escolha da pessoa (Codex #2402) */
  for (const l of [F(9).slice(1), F(9).reverse()]) { banco[1].ext = F(12); await P.cortar('1'); banco[1].ext = l; assert.strictEqual((await P.devolver('1')).trocadas, true); assert.deepStrictEqual([banco[1].ext, guardado()], [l, {}]); }
  /* a devolução que o Bling fez pela metade não é "trocaram": a vigia termina */
  banco[1].ext = F(12); await P.cortar('1'); meia = true; await assert.rejects(P.devolver('1')); meia = false; assert.strictEqual(banco[1].ext.length, 10); agora += T.GUARDA_MS; assert.strictEqual(await P.ronda(), 1); assert.deepStrictEqual(banco[1].ext, F(12));
  /* o Bling reescreveu os links: não é "trocaram as fotos" — volta tudo na hora */
  banco[1].ext = F(12); muda = (l) => l + '?v=2'; assert.ok(/mudou os links/.test((await P.cortar('1')).erro)); assert.strictEqual(banco[1].ext.length, 12); muda = null;
  banco[1].ext = F(12); patches = []; muda = (l) => l + '?v=2'; cai = (n) => n === 2; await P.cortar('1'); assert.strictEqual(banco[1].ext.length, 9); cai = null; muda = null; agora += T.GUARDA_MS; assert.strictEqual(await P.ronda(), 1); assert.deepStrictEqual(banco[1].ext, F(12));
  /* caiu tudo logo depois do corte (nem conferir, nem desfazer): a vigia não confunde com "trocaram as fotos" (Codex #2402) */
  banco[1].ext = F(12); patches = []; muda = (l) => l + '?v=2'; cai = (n) => n === 2; semLer = true; await P.cortar('1'); semLer = false; cai = muda = null; assert.strictEqual(banco[1].ext.length, 9); agora += T.GUARDA_MS; assert.strictEqual(await P.ronda(), 1); assert.deepStrictEqual(banco[1].ext, F(12));
  /* duas abas: a 2ª não corta nem devolve o da 1ª; vencida a guarda, pode */
  await P.cortar('1', 'aba1'); assert.deepStrictEqual([(await P.cortar('1', 'aba2')).ocupado, await P.devolver('1', 'aba2'), banco[1].ext.length], [true, { ok: true, nada: true }, 9]); agora += T.GUARDA_MS; assert.strictEqual((await P.cortar('1', 'aba2')).fotos, 12); assert.strictEqual((await P.devolver('1', 'aba2')).fotos, 12);
  /* lote demorado: enquanto a mesma exportação corta, a vigia não devolve os primeiros; parou, devolve */
  banco[7] = { ext: F(12) }; banco[8] = { ext: F(3) }; await P.cortar('1', 'lote'); agora += T.GUARDA_MS - 1000; await P.cortar('7', 'lote'); agora += T.GUARDA_MS - 1000; await P.cortar('8', 'lote'); agora += 5000; assert.deepStrictEqual([await P.ronda(), banco[1].ext.length, banco[7].ext.length], [0, 9, 9]);
  agora += T.GUARDA_MS; assert.strictEqual(await P.ronda(), 2); assert.deepStrictEqual([banco[1].ext.length, banco[7].ext.length, guardado()], [12, 12, {}]);
  /* antes de exportar de novo, pra qualquer loja: o que o Bling pode ainda estar exportando espera; o que já acabou e não tinha voltado volta ali */
  await P.cortar('1', 'z'); assert.deepStrictEqual(await P.conferir(['1', '2']), { ok: true, presas: ['1'] }); assert.strictEqual(banco[1].ext.length, 9);
  cai = () => true; await assert.rejects(P.devolver('1', 'z')); assert.deepStrictEqual((await P.conferir(['1'])).presas, ['1']); cai = null; assert.deepStrictEqual((await P.conferir(['1'])).presas, []); assert.strictEqual(banco[1].ext.length, 12);
  await P.cortar('1', 'z'); cai = () => true; await assert.rejects(P.devolver('1', 'z')); cai = null; assert.strictEqual((await P.cortar('1', 'y')).cortou, true, 'a outra já acabou'); cai = () => true; await assert.rejects(P.devolver('1', 'y')); cai = null; assert.strictEqual(await P.ronda(), 1, 'pediram de volta: a vigia não espera os 20 minutos');
  /* a vigia do servidor: passa pelas empresas do contrato, sem depender de rota nenhuma */
  await P.cortar('1'); agora += T.GUARDA_MS; assert.strictEqual(await T.passada({ dirDe: (id) => (id === 'girassol' ? dir : path.join(dir, id)), bling: () => cliente, agora: () => agora }), 1); assert.strictEqual(banco[1].ext.length, 12);
  assert.ok(/require\('\.\/lib\/checkout\/rotas-fotos-tiktok'\)\.iniciarVigia\(\)/.test(fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8')));

  /* arquivo estragado não é "nada guardado": não corta */
  fs.writeFileSync(arq, '{"1":'); patches = []; await assert.rejects(P.cortar('1')); assert.strictEqual(patches.length, 0); fs.unlinkSync(arq);

  /* a rota: só o admin, e o pedido certo */
  process.env.ADMIN_KEY = 'chave-de-mentira'; const rota = T.criar({ EMPRESA: 'amb', PREFIXO: '/x', json: (z, s, c) => { z.s = s; z.c = c; }, lerChaveAdmin: (q) => q.headers['x-admin-key'], validarSessao: () => null, deps: () => ({ CACHE_DIR: dir, readBody: async (q) => q.b }), bling: () => cliente, agora: () => agora });
  const vai = async (b, k = 'chave-de-mentira', m = 'POST') => { const z = {}; assert.strictEqual(await rota({ headers: { 'x-admin-key': k }, b }, z, '/x/fotos-tiktok', m, null), true); return z; };
  assert.strictEqual((await vai({ acao: 'cortar', id: '1' }, 'outra')).s, 404); assert.strictEqual(banco[1].ext.length, 12); for (const b of [{ acao: 'apagar', id: '1' }, { acao: 'cortar', id: '1/2' }, null]) assert.strictEqual((await vai(b)).s, 400);
  assert.deepStrictEqual((await vai({ acao: 'conferir', ids: ['1'] })).c, { empresa: 'amb', ok: true, presas: [] }); assert.strictEqual((await vai({ acao: 'conferir', ids: ['x'] })).s, 400);
  assert.strictEqual((await vai({ acao: 'cortar', id: '1' })).c.cortou, true); assert.strictEqual((await vai(null, undefined, 'GET')).c.pendentes.length, 1); assert.strictEqual((await vai({ acao: 'devolver', id: '1' })).c.fotos, 12);
  assert.strictEqual(await rota({ headers: {} }, {}, '/x/outra', 'GET', null), false);
  /* as três empresas têm o acesso */
  for (const e of ['girassol', 'good', 'ambtotal']) assert.strictEqual(typeof require('../lib/drive-imagens-da-empresa').blingDe(e).atualizarImagens, 'function'); assert.strictEqual(require('../lib/drive-imagens-da-empresa').blingDe('nova'), null);

  /* a Esteira: corta, exporta, devolve — também quando a exportação falha ou a pessoa para */
  const passo = []; const est = (o) => X.esteiraComNoveFotos(Object.assign({ loja: 'TikTok Shop', produtos: [{ id: 1, rotulo: 'K5G' }, { id: 2, rotulo: 'E14' }], log: (t) => passo.push(t), espera: async () => {}, pedir: async (a, id) => { passo.push(a + id); return { ok: true, cortou: id === 1 }; }, exportar: async () => { passo.push('exportou'); return 'r'; } }, o)), so = () => passo.splice(0).filter((x) => /^(cortar|devolver|exportou)/.test(x));
  const presas = (r = null) => X.esteiraFotosPresas({ produtos: [{ id: 1, rotulo: 'K5G' }, { id: 2, rotulo: 'E14' }], pedir: async () => r });
  assert.strictEqual(await est({}), 'r'); assert.ok(passo.some((x) => /K5G: todas as fotos de volta/.test(x))); assert.deepStrictEqual(so(), ['cortar1', 'cortar2', 'exportou', 'devolver1']);
  assert.strictEqual(await est({ loja: 'Shopee' }), 'r'); assert.deepStrictEqual(so(), ['exportou'], 'só o TikTok');
  await assert.rejects(est({ exportar: async () => { throw new Error('caiu'); } }), /caiu/); assert.deepStrictEqual(so(), ['cortar1', 'cortar2', 'devolver1']);
  await assert.rejects(est({ exportar: async () => { throw Object.assign(new Error('interrompido'), { saiu: true }); } }), /interrompido/); assert.deepStrictEqual(so(), ['cortar1', 'cortar2'], 'o Bling pode seguir exportando: quem devolve é a vigia');
  { const ps = [{ id: 1, rotulo: 'K5G' }, { id: 2, rotulo: 'E14' }], q = (r) => X.esteiraFotosPresas({ produtos: ps, pedir: async () => r }); assert.strictEqual(await q(null), 'K5G', 'sem o servidor, vale o que a aba viu: o K5G ficou preso'); assert.strictEqual(await q({ ok: true, presas: ['2'] }), 'E14'); assert.strictEqual(await q({ ok: true, presas: [] }), ''); assert.strictEqual(await q({ ok: false }), ''); }
  let n = 0; await assert.rejects(est({ parou: () => n++ > 0 }), /interrompido/); assert.deepStrictEqual(so(), ['cortar1', 'devolver1']);
  await est({ pedir: async (a, id) => { passo.push(a + id); return null; } }); assert.ok(passo.some((x) => /pode recusar/.test(x)) && passo.some((x) => /servidor devolve sozinho/.test(x))); assert.deepStrictEqual(so(), ['cortar1', 'cortar2', 'exportou', 'devolver1', 'devolver1', 'devolver1', 'devolver2', 'devolver2', 'devolver2'], 'sem resposta: exporta e pede a devolução assim mesmo');
  await est({ pedir: async (a) => (a === 'cortar' ? { ok: true, cortou: true } : null) }); assert.strictEqual(await presas(), 'K5G, E14', 'as fotos não voltaram: as outras lojas param'); await presas({ ok: true, presas: [] }); passo.length = 0;
  await est({ pedir: async (a, id) => { passo.push(a + id); return { ok: false, intacto: true, erro: 'x' }; } }); assert.deepStrictEqual([await presas(), so()], ['', ['cortar1', 'cortar2', 'exportou']], 'não mexeu: nada a devolver, e as outras lojas seguem');
  await assert.rejects(est({ pedir: async (a, id) => { passo.push(a + id); return a === 'cortar' && id === 2 ? { ok: false, intacto: true, ocupado: true, erro: 'outra aba' } : { ok: true, cortou: true }; } }), /E14: outra aba/); assert.strictEqual(await presas(), 'E14'); await presas({ ok: true, presas: [] }); assert.deepStrictEqual(so(), ['cortar1', 'cortar2', 'devolver1'], 'a outra aba está com ele: não exporta');
  const donos = new Set(); await est({ pedir: async (a, id, d) => { donos.add(d); return { ok: true, cortou: true }; } }); assert.ok(donos.size === 1 && [...donos][0].length > 8); passo.length = 0;

  /* o fundo: a chave vai no cabeçalho, e só pro servidor */
  const feito = []; const amb = (r) => ({ ler: async () => ({ tb_empresa: 'amb', sceKey: 'CH' }), ficha: () => ({ checkout: 'amb-checkout-offline' }), fetch: async (u, o) => { feito.push([u, o.headers['X-Admin-Key'], o.body]); return r; } });
  assert.deepStrictEqual(await BG.pedir({ acao: 'cortar', id: 7, dono: 'd1' }, amb({ status: 200, json: async () => ({ ok: true, cortou: true, fotos: 12 }) })), { ok: true, cortou: true, nada: false, fotos: 12 });
  assert.deepStrictEqual(feito[0], ['https://mover-pedidos-aguardando-x-atendido.onrender.com/amb-checkout-offline/fotos-tiktok', 'CH', '{"acao":"cortar","id":"7","dono":"d1"}']); assert.ok(/não foi aceita/.test((await BG.pedir({ acao: 'cortar', id: 7 }, amb({ status: 404, json: async () => ({}) }))).erro)); assert.strictEqual((await BG.pedir({ acao: 'x', id: 7 }, amb({}))).ok, false);
  assert.deepStrictEqual(await BG.pedir({ acao: 'conferir', ids: [7, 8] }, amb({ status: 200, json: async () => ({ ok: true, presas: [8] }) })), { ok: true, presas: ['8'] }); assert.strictEqual(feito[feito.length - 1][2], '{"acao":"conferir","ids":["7","8"]}');
  { const f = fs.readFileSync(path.join(__dirname, '../toolbox-extensao/ct-esteira.js'), 'utf8'), laco = f.slice(f.indexOf('for (var i = 0; i < marcadas.length; i++) {\n      if (pararPedido)')); assert.ok(laco.indexOf('await esteiraFotosPresas(') > 0 && laco.indexOf('await esteiraFotosPresas(') < laco.indexOf('await esteiraComNoveFotos('), 'pergunta antes de cada loja'); }
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, '../toolbox-extensao/manifest.json'), 'utf8')), js = m.content_scripts.map((c) => c.js).find((l) => l.includes('ct-esteira.js')); assert.ok(js.indexOf('ct-esteira-fotos-tiktok.js') >= 0 && js.indexOf('ct-esteira-fotos-tiktok.js') < js.indexOf('ct-esteira.js') && m.background.scripts.includes('bg-fotos-tiktok.js') && /'bg-fotos-tiktok\.js'/.test(fs.readFileSync(path.join(__dirname, '../toolbox-extensao/bg-toolbox.js'), 'utf8')));
  assert.ok(/await esteiraComNoveFotos\(\{ loja: nome/.test(fs.readFileSync(path.join(__dirname, '../toolbox-extensao/ct-esteira.js'), 'utf8')));
  assert.ok(/'resultado da exportacao ' \+ nomeLoja\)\.catch\(function \(e\) \{ e\.saiu = true; throw e; \}\)/.test(fs.readFileSync(path.join(__dirname, '../toolbox-extensao/ct-esteira.js'), 'utf8')));
  fs.rmSync(dir, { recursive: true, force: true }); console.log('✓ TikTok com 9 fotos: tira, exporta e devolve; nada se perde se cair no meio'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
