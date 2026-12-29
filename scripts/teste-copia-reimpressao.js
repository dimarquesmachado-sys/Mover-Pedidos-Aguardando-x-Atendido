'use strict';
/* 28/12/2026 — A ETIQUETA DO FINALIZADO NÃO SE PERDE (auditoria do Codex A159). A cópia pra reimpressão parava na 1ª falha, e no ciclo seguinte a pasta
   ativa era apagada. Com as peças de produção:
     A  a cópia: um documento que falha não impede os outros, a cópia pela metade não toma o lugar da boa, e a 2ª tentativa só copia o que falta;
     B  quem apaga pergunta antes (o finalizado, sim; quem não foi finalizado, não) — inclusive a purga dos 7 dias;
     C  o ciclo de verdade da AMB: a pasta fica enquanto a cópia não está inteira, e sai no ciclo em que ela fica pronta, sem mudar nada no Bling;
     D  a reimpressão (rota e e-mail) lê de onde está tudo. */
require('./_relogio-parado').em('2026-12-28T12:00:00-03:00');   /* 29/12: a cena tem data escrita, e o código olha o relógio — sem isto o teste vence sozinho */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'copia-')), CACHE = path.join(dir, 'cache'), ARQ = path.join(dir, 'arq');
process.env.AMBBKP_CACHE_DIR = CACHE; process.env.AMBBKP_ARQUIVO_DIR = ARQ; process.env.AMBBKP_SYNC_ON = '1'; process.env.AMBBKP_PAUSA_MS = '1';
let fim = false; process.exitCode = 1; process.on('exit', () => { fs.rmSync(dir, { recursive: true, force: true }); if (!fim) console.error('FALHOU: o teste não chegou ao fim'); });
const poe = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); }, tem = (d) => (fs.existsSync(d) ? fs.readdirSync(d).sort() : null);
const cp = fs.copyFileSync, falha = (re, como) => { fs.copyFileSync = (a, b, ...x) => { if (re.test(String(a))) { if (como) return como(a, b); const e = new Error('disco cheio'); e.code = 'ENOSPC'; throw e; } return cp(a, b, ...x); }; }, volta = () => { fs.copyFileSync = cp; };
const calado = async (f) => { const g = [console.log, console.error, console.warn], l = []; console.log = console.error = console.warn = (...x) => l.push(x.join(' ')); try { await f(); } finally { [console.log, console.error, console.warn] = g; } return l; };

(async () => {
  const R = require('../lib/checkout/copia-reimpressao'), DOCS = ['etiqueta.zpl', 'etiqueta-correios.zpl', 'pedido.json', 'nf-simp.json'];
  /* ═══ A ═══ */
  {
    assert.deepStrictEqual([R.documentos('ZPL'), R.documentos('PDF'), R.documentos()], [['etiqueta.zpl', 'etiqueta.pdf', 'etiqueta-correios.zpl', 'pedido.json', 'nf-simp.json'], ['etiqueta.pdf', 'etiqueta-correios.zpl', 'pedido.json', 'nf-simp.json'], R.documentos('ZPL')]);
    const de = path.join(dir, 'a', 'de'), para = path.join(dir, 'a', 'para'); fs.mkdirSync(para, { recursive: true }); for (const d of DOCS) poe(path.join(de, d), d); poe(path.join(de, 'outro.txt'), 'x');
    falha(/etiqueta-correios/); let r = R.copiar(de, para, 'ZPL'); volta(); assert.deepStrictEqual([r, tem(para)], [{ ok: false, falhas: [{ doc: 'etiqueta-correios.zpl', erro: 'disco cheio' }] }, ['etiqueta.zpl', 'nf-simp.json', 'pedido.json']], 'os outros foram, e não sobrou pedaço');
    /* a 2ª tentativa: só o que falta */
    const copiou = []; fs.copyFileSync = (a, b) => { copiou.push(path.basename(a)); return cp(a, b); }; r = R.copiar(de, para, 'ZPL'); volta(); assert.deepStrictEqual([r, copiou, tem(para)], [{ ok: true, falhas: [] }, ['etiqueta-correios.zpl'], DOCS.slice().sort()]);
    /* a cópia que saiu pela metade não toma o lugar da boa */
    poe(path.join(de, 'etiqueta.zpl'), 'etiqueta nova, maior'); falha(/etiqueta\.zpl$/, (a, b) => fs.writeFileSync(b, 'met')); r = R.copiar(de, para, 'ZPL'); volta(); assert.deepStrictEqual([r.falhas, fs.readFileSync(path.join(para, 'etiqueta.zpl'), 'utf8'), tem(para)], [[{ doc: 'etiqueta.zpl', erro: 'a cópia saiu incompleta' }], 'etiqueta.zpl', DOCS.slice().sort()]);
    /* a origem que mudou depois (reabriu e finalizou de novo), do mesmo tamanho: copia */
    assert.strictEqual(R.copiar(de, para, 'ZPL').ok, true); poe(path.join(de, 'pedido.json'), 'PEDIDO.JSON'); const t = fs.statSync(path.join(para, 'pedido.json')).mtimeMs / 1000 + 60; fs.utimesSync(path.join(de, 'pedido.json'), t, t); R.copiar(de, para, 'ZPL'); assert.strictEqual(fs.readFileSync(path.join(para, 'pedido.json'), 'utf8'), 'PEDIDO.JSON');
    /* não dá pra olhar a origem: é falha, não "não existe" */
    const st = fs.statSync; fs.statSync = (a, ...x) => { if (/nf-simp\.json$/.test(a) && a.includes(path.sep + 'de' + path.sep)) { const e = new Error('EIO'); e.code = 'EIO'; throw e; } return st(a, ...x); }; try { r = R.copiar(de, para, 'ZPL'); } finally { fs.statSync = st; } assert.deepStrictEqual(r.falhas.map((x) => x.doc), ['nf-simp.json']);
    assert.deepStrictEqual(R.copiar(path.join(dir, 'nada'), para, 'ZPL'), { ok: true, falhas: [] });
  }
  /* o Bling de mentira entra antes das peças da AMB (elas o pegam ao carregar) */
  const chamadas = []; let lista = [], situacao = 24;
  {
    const resp = (data) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ data }), text: async () => JSON.stringify({ data }) });
    const fake = async (u, op) => { u = String(u); chamadas.push((op && op.method || 'GET') + ' ' + u.replace(/^https:\/\/[^/]+/, '')); if (/\/pedidos\/vendas\?/.test(u)) return resp(/pagina=1\b/.test(u) || !/pagina=/.test(u) ? lista : []); const m = /\/pedidos\/vendas\/(\d+)$/.exec(u); return m ? resp({ id: Number(m[1]), numero: m[1], situacao: { id: lista.some((x) => String(x.id) === m[1]) ? 9 : situacao }, loja: { id: 1 }, itens: [], transporte: {} }) : resp([]); };
    const nf = require.resolve('node-fetch'); require.cache[nf] = { id: nf, filename: nf, loaded: true, exports: fake }; global.fetch = fake; const tm = require.resolve('../ambtotal/tokenManager'); require.cache[tm] = { id: tm, filename: tm, loaded: true, exports: { garantirToken: async () => 't', renovarToken: async () => 't' } };
  }
  /* ═══ B ═══ */
  const base = require('../amb-checkout-offline/base.js'), M = require('../amb-checkout-offline/arquivo.js'); assert.deepStrictEqual([base.CACHE_DIR, base.ARQUIVO_DIR], [CACHE, ARQ]);
  const conferidos = (o) => fs.writeFileSync(base.CONFERIDOS_FILE, JSON.stringify(o)), pedido = (id) => { for (const d of DOCS) poe(path.join(CACHE, String(id), d), d === 'pedido.json' ? JSON.stringify({ id, numero: String(id), itens: [], marketplace: 'magalu', nf: { id: 5 } }) : d + ' ' + id); };
  fs.mkdirSync(CACHE, { recursive: true });
  {
    pedido(1); pedido(2); conferidos({ 1: { sincronizado: true } }); let l;
    falha(/pedido\.json$/); try { l = await calado(async () => { const r = M.arquivarFinalizado(1); assert.deepStrictEqual([r.ok, r.falhas.map((x) => x.doc)], [false, ['pedido.json']]); assert.deepStrictEqual([M.podeApagar(1), M.podeApagar('1'), M.podeApagar(2), M.podeApagar(3)], [false, false, true, true], 'o finalizado sem a cópia fica; o não finalizado e o que nem tem pasta, tanto faz'); }); } finally { volta(); }
    assert.ok(l.every((x) => /^\[AMBBKP\] falha ao arquivar 1 pedido\.json: disco cheio$/.test(x)) && l.length === 3, l.join('\n')); assert.deepStrictEqual([M.copiasPendentes(), tem(path.join(ARQ, '2'))], [[{ id: '1', faltam: ['pedido.json'] }], null]);
    /* a purga dos velhos respeita; com a cópia pronta, sai */
    const velho = new Date(Date.now() - 30 * 86400000).toISOString(), man = () => ({ 1: { cacheado_em: velho }, 2: { cacheado_em: velho } }); let m = man(); falha(/pedido\.json$/); try { l = await calado(async () => M.purgar(m)); } finally { volta(); }
    assert.deepStrictEqual([Object.keys(m), tem(CACHE).filter((x) => /^\d+$/.test(x))], [['1'], ['1']]); assert.ok(l.some((x) => /a cópia pra reimpressão não ficou pronta, a pasta fica \(tento de novo no próximo ciclo\) 1 pedido\(s\): 1$/.test(x)), l.join('\n'));
    M.purgar(m); assert.deepStrictEqual([Object.keys(m), tem(CACHE).filter((x) => /^\d+$/.test(x)), tem(path.join(ARQ, '1')), M.copiasPendentes()], [[], [], DOCS.slice().sort(), []]);
    /* a lista de finalizados que não abre: não se sabe — copia antes; o que foi reaberto deixa de ser pendente */
    pedido(4); const rj = base.readJson; assert.strictEqual(typeof rj, 'function'); const A = require('../lib/checkout/arquivo-empresa').criar({ empresa: 'amb', base: Object.assign({}, base, { readJson: (f, p) => { if (f === base.CONFERIDOS_FILE) throw new Error('ilegível'); return rj(f, p); } }) });
    falha(/etiqueta\.zpl$/); await calado(async () => assert.strictEqual(A.podeApagar(4), false)); volta(); assert.strictEqual(A.podeApagar(4), true); assert.deepStrictEqual(tem(path.join(ARQ, '4')), DOCS.slice().sort());
    conferidos({ 4: {} }); fs.rmSync(path.join(ARQ, '4'), { recursive: true }); falha(/etiqueta\.zpl$/); await calado(async () => M.podeApagar(4)); volta(); assert.strictEqual(M.copiasPendentes().length, 1); conferidos({}); assert.deepStrictEqual([M.podeApagar(4), M.copiasPendentes()], [true, []]); fs.rmSync(path.join(CACHE, '4'), { recursive: true });
    /* o disco recusa até criar a pasta */
    { pedido(6); conferidos({ 6: {} }); const Z = require('../lib/checkout/arquivo-empresa').criar({ empresa: 'amb', base: Object.assign({}, base, { ensureDir: () => { throw new Error('EROFS'); } }) }); const l6 = await calado(async () => assert.strictEqual(Z.podeApagar(6), false)); assert.deepStrictEqual([l6, Z.copiasPendentes()], [['[AMBBKP] falha ao arquivar 6 EROFS'], [{ id: '6', faltam: ['a pasta'] }]]); fs.rmSync(path.join(CACHE, '6'), { recursive: true }); }
    /* o arquivo do pedido não nasce (há um arquivo no lugar da pasta): também não apaga */
    pedido(5); conferidos({ 5: {} }); poe(path.join(ARQ, '5'), 'x'); await calado(async () => assert.strictEqual(M.podeApagar(5), false)); fs.rmSync(path.join(ARQ, '5')); assert.strictEqual(M.podeApagar(5), true); fs.rmSync(path.join(CACHE, '5'), { recursive: true });
  }
  /* ═══ C ═══ o ciclo de produção da AMB: o Bling responde que o pedido saiu do ATENDIDO */
  {
    /* o ciclo como a AMB o monta; e a mesma montagem sem a pergunta um por um (`confirmarSempre: false`), que limpa todos de uma vez */
    const CE = require('../lib/checkout/ciclo-empresa'), criarCiclo = CE.criarCiclo; let montagem; CE.criarCiclo = (o) => { montagem = o; return criarCiclo(o); }; const umPorUm = require('../amb-checkout-offline/ciclo.js'); CE.criarCiclo = criarCiclo; const manifesto = () => JSON.parse(fs.readFileSync(base.MANIFEST_FILE, 'utf8')), agora = new Date().toISOString();
    const semear = (ids) => { for (const id of ids) pedido(id); fs.writeFileSync(base.MANIFEST_FILE, JSON.stringify(Object.fromEntries(ids.map((id) => [id, { numero: String(id), tem_etiqueta: true, cacheado_em: agora }])))); };
    /* 71: finalizado, a cópia falhou; 72: saiu do ATENDIDO sem passar por aqui (não é finalizado) */
    for (const [modo, com, C] of [['um por um', [], umPorUm], ['todos de uma vez', [900, 901, 902], criarCiclo(Object.assign({}, montagem, { confirmarSempre: false }))]]) {
      const ids = [71, 72].concat(com); semear(ids); conferidos({ 71: { sincronizado: true, sincronizado_em: '2026-12-01T00:00:00Z', conferido_em: agora, numero: '71' } }); fs.rmSync(path.join(ARQ, '71'), { recursive: true, force: true }); chamadas.length = 0; lista = com.map((id) => ({ id, numero: String(id), situacao: { id: 9 }, loja: { id: 1 } }));
      falha(/71.etiqueta\.zpl$/); let r; const l = await calado(async () => { r = await C.rodarCiclo('t'); }); volta(); assert.strictEqual(r.blingOk, true, l.join('\n'));
      assert.deepStrictEqual([fs.existsSync(path.join(CACHE, '71', 'etiqueta.zpl')), fs.existsSync(path.join(CACHE, '72')), '71' in manifesto(), '72' in manifesto(), r.copiasPendentes], [true, false, true, false, [{ id: '71', faltam: ['etiqueta.zpl'] }]], modo + ': ' + l.filter((x) => /reconc|limpeza|arquivar/.test(x)).join(' | '));
      await calado(async () => { r = await C.rodarCiclo('t2'); }); assert.deepStrictEqual([fs.existsSync(path.join(CACHE, '71')), '71' in manifesto(), tem(path.join(ARQ, '71')), r.copiasPendentes], [false, false, DOCS.slice().sort(), []], modo + ': a cópia ficou pronta e a pasta saiu');
      assert.ok(!chamadas.some((c) => /^(PATCH|PUT|POST|DELETE)/.test(c)), modo + ': mexeu no Bling: ' + chamadas.filter((c) => !/^GET/.test(c)).join(' | '));
    }
  }
  /* ═══ D ═══ de onde lê */
  {
    const cfg = { ARQUIVO_DIR: ARQ, CACHE_DIR: CACHE, ETIQ_FORMATO: 'ZPL' }, onde = (id) => path.relative(dir, R.pastaDoPedido(cfg, id)), so = (d, l) => { for (const x of l) poe(path.join(d, x), x); };
    so(path.join(CACHE, '81'), DOCS); assert.strictEqual(onde(81), 'cache/81', 'na fila'); so(path.join(ARQ, '81'), ['pedido.json']); assert.strictEqual(onde(81), 'cache/81', 'cópia pela metade'); so(path.join(ARQ, '81'), DOCS); assert.strictEqual(onde(81), 'arq/81', 'cópia inteira');
    so(path.join(ARQ, '82'), DOCS); so(path.join(CACHE, '82'), ['pedido.json']); assert.strictEqual(onde(82), 'arq/82'); so(path.join(ARQ, '83'), ['etiqueta.pdf']); so(path.join(CACHE, '83'), DOCS); assert.strictEqual(onde(83), 'arq/83', 'cada uma tem um que a outra não tem: fica o arquivo'); so(path.join(CACHE, '84'), ['etiqueta.zpl']); assert.strictEqual(onde(84), 'arq/84');
    /* a rota da reimpressão: só o finalizado lê da ativa */
    const { criarRotasComuns, PECAS } = require('../lib/checkout/rotas-comuns'), o = { prefixo: '/amb-checkout-offline', tag: 'AMBBKP', empresa: 'amb' }; for (const k of PECAS) o[k] = () => undefined; const pastas = [];
    Object.assign(o, { CACHE_DIR: CACHE, ARQUIVO_DIR: ARQ, CONFERIDOS_FILE: base.CONFERIDOS_FILE, ETIQ_FORMATO: 'ZPL', readJson: base.readJson, writeJson: base.writeJson, json: (res, code, b) => { res.c = code; res.b = b; }, validarSessao: () => 'ygor', etiquetaPdf: async (id, d) => { pastas.push(path.relative(dir, d)); return null; }, baixarDanfe: async (id) => { pastas.push('nf ' + id); return null; } });
    const rc = criarRotasComuns(o), chama = async (p) => { const res = { writeHead() {}, setHeader() {}, end() {} }; await rc.handle({ method: 'GET', headers: { host: 'x' } }, res, '/amb-checkout-offline' + p, 'GET', new URL('http://x/amb-checkout-offline' + p)); return res.b; };
    pedido(91); fs.mkdirSync(path.join(ARQ, '91'), { recursive: true }); fs.copyFileSync(path.join(CACHE, '91', 'nf-simp.json'), path.join(ARQ, '91', 'nf-simp.json')); conferidos({});
    let i = await chama('/arq-info/91'); assert.deepStrictEqual([i.arquivado, i.tem_etiqueta], [false, false], 'ainda na fila: não está arquivado'); conferidos({ 91: {} }); i = await chama('/arq-info/91'); assert.deepStrictEqual([i.arquivado, i.tem_etiqueta, i.numero], [true, true, '91']); await chama('/arq-etiqueta-pdf/91'); await chama('/arq-danfe/91'); assert.deepStrictEqual(pastas, ['cache/91', 'nf 5']);
    /* o e-mail: o pedido arquivou, a etiqueta não — sai com a da pasta ativa */
    fs.rmSync(path.join(ARQ, '91'), { recursive: true }); poe(path.join(ARQ, '91', 'pedido.json'), fs.readFileSync(path.join(CACHE, '91', 'pedido.json'))); const lidas = [], S = require('../lib/email-smtp'), real = S.enviar; let foi = null; S.enviar = async (e, m) => { foi = m.attachments.length; };
    const D = require('../lib/checkout/email-docs').criar({ tag: 'T', base: Object.assign({}, cfg, { SMTP_HOST: 'h', SMTP_PORT: 465, EMAIL_USER: 'u', EMAIL_PASS: 'p', EMAIL_DEST: 'd@x', MKT_NOME: {}, CONFERIDOS_FILE: base.CONFERIDOS_FILE, readJson: base.readJson }), pecas: { nf: { dadosNFSimp: async () => null, nfDoPedido: async () => null }, etiquetas: { etiquetaPdf: async (id, d) => { lidas.push(path.relative(dir, d)); return Buffer.from('%PDF'); }, zplParaPdf: async () => null }, 'danfe-simplificado': { gerarDanfeSimplificado: async () => null, gerarTiraNF: () => null }, 'fusao-etiqueta': { fundirEtiquetaComDanfe: () => null } } });
    let env; await calado(async () => { env = await D.enviarEmailDocs('91', 'eu'); }); S.enviar = real; assert.deepStrictEqual([lidas, env.ok, foi >= 1], [['cache/91'], true, true], JSON.stringify(env));
  }
  fim = true; process.exitCode = 0;
  console.log('ok — a cópia pra reimpressão: documento por documento, conferida, tentada de novo; a pasta ativa só sai com ela inteira; e a reimpressão lê de onde está tudo');
  process.exit(0);
})().catch((e) => { fim = true; volta(); console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
