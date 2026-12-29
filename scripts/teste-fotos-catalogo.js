'use strict';
/* AS FOTOS DOS PRODUTOS, DE UMA FONTE SÓ (07/12/2026 — lib/checkout/fotos-catalogo). O dono (AMB, SKU CM5: a foto trocada no
   Bling e o dashboard com a antiga): "criar um mecanismo q atualize essas imagens, pra ficar sempre atualizado nessas frentes";
   "ahh gostei, todo dia"; "será q não é bom ter 1 rotina a cada 15 dias só pra garantir tb".
   Com a peça de produção, um Bling de mentira e arquivos de verdade numa pasta do teste:
   A. a 1ª vez: os alterados desde ontem e a varredura completa — a foto nova vai pro índice (todas as chaves do produto) e pro
      cache do dashboard (com o carimbo, o saldo do Plano de Compra intacto); sem foto não apaga; o que o dashboard não pediu
      não nasce lá; SKU sem diferença de maiúscula; o mesmo SKU em dois cadastros: o 1º com foto; link que não é http(s): não
   B. a noite seguinte: só os alterados (desde a véspera da última); 15 dias depois: a completa de novo; pedida na hora: já
   C. as páginas de 100 (a pausa entre elas), o teto (a completa que não termina não conta como feita)
   D. o Bling que não responde (ou responde sem a lista — Codex #1171): nada daquela passada é gravado e a noite não avança; os
      alterados que param no teto não avançam a noite; a completa que falha depois dos alterados guarda os alterados; o disco que
      não grava: erro; rodando: pulada
   E. o que o Bling dá como alterado desde um dia (sem gravar), o andamento e a linha da madrugada
   F. na madrugada da empresa (lib/checkout/noturna-empresa): a etapa "fotos do catálogo", por último, com a linha da peça; e a
      rota do admin — o andamento, `?agora=1` (os alterados e todos, em segundo plano; rodando: 409) e `?alterados=dia`; sem
      admin, 404 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const FC = require('../lib/checkout/fotos-catalogo');

const DIA = 86400000;
/* a promessa que nunca termina (a rodada em cima da outra que ficou esperando) sai sem erro — não pode passar por certo */
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-cat-'));
  try {
    const IDX = path.join(dir, 'ean-indice.json'), DASH = path.join(dir, '_prod_compra.json'), EST = path.join(dir, FC.ARQ_ESTADO);
    const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
    let discoRuim = null;
    const writeJson = (f, v) => { if (discoRuim && discoRuim(f)) return false; fs.writeFileSync(f, JSON.stringify(v)); return true; };
    const ler = (f) => readJson(f, null);
    /* o Bling de mentira: o catálogo inteiro e os alterados (com o filtro de data) */
    let catalogo = [], alterados = [], falhar = null, semLista = null;
    const pedidos = [];
    const blingGet = async (u) => {
      pedidos.push(u);
      if (falhar && falhar(u)) return { ok: false, status: 429 };
      if (semLista && semLista(u)) return semLista(u);   /* (o JSON que não lê: o blingGet de produção devolve `ok` com `data: null`) */
      const q = new URL('http://b' + u).searchParams, pg = Number(q.get('pagina')), lim = Number(q.get('limite'));
      const lista = q.get('dataAlteracaoInicial') ? alterados : catalogo;
      return { ok: true, status: 200, data: { data: lista.slice((pg - 1) * lim, pg * lim) } };
    };
    let relogio = Date.parse('2026-12-07T06:30:00Z'), pausas = 0;
    const mk = (o) => FC.criar(Object.assign({ blingGet, primeiraImagem: (p) => (p && p.imagemURL) || null, lerIndice: () => readJson(IDX, {}), EAN_INDEX_FILE: IDX,
      CACHE_DIR: dir, readJson, writeJson, agora: () => relogio, dorme: async () => { pausas++; } }, o));

    /* a peça sem o que precisa: derruba */
    for (const n of ['blingGet', 'primeiraImagem', 'lerIndice', 'EAN_INDEX_FILE', 'CACHE_DIR', 'readJson', 'writeJson']) {
      const o = { blingGet, primeiraImagem: () => null, lerIndice: () => ({}), EAN_INDEX_FILE: IDX, CACHE_DIR: dir, readJson, writeJson }; delete o[n];
      assert.throws(() => FC.criar(o), new RegExp('falta ' + n + '$'));
    }

    /* ── A ── a 1ª vez */
    fs.writeFileSync(IDX, JSON.stringify({
      7898978766201: { sku: 'CM5', nome: 'CM5', img: 'https://velha/cm5.jpg', ean: '7898978766201', kit: false }, 'sku:CM5': { sku: 'CM5', img: 'https://velha/cm5.jpg' },
      'sku:KIT1': { sku: 'KIT1', img: 'https://componente/kit1.jpg', kit: true }, 'sku:CM6': { sku: 'CM6', img: '' }, 'sku:DUP': { sku: 'DUP', img: '' },
      'sku:RUIM': { sku: 'RUIM', img: 'https://boa/ruim.jpg' }, 'sku:IGUAL': { sku: 'IGUAL', img: 'https://mesma/igual.jpg' } }));
    fs.writeFileSync(DASH, JSON.stringify({ CM5: { img: 'https://velha/cm5.jpg', ts_img: 1, foto_v: 6, saldo: 3, ts: 111, nome: 'CM5' }, kit1: { img: 'https://componente/kit1.jpg', ts_img: 5 },
      IGUAL: { img: 'https://mesma/igual.jpg', ts_img: 7 }, SALDO: { saldo: 9, ts: 222 } }));
    catalogo = [{ codigo: 'CM5', imagemURL: 'https://nova/cm5.jpg' }, { codigo: 'KIT1', imagemURL: '' }, { codigo: 'cm6', imagemURL: 'https://nova/cm6.jpg' },
      { codigo: 'DUP', imagemURL: 'https://dup/primeira.jpg' }, { codigo: 'DUP', imagemURL: 'https://dup/segunda.jpg' }, { codigo: 'RUIM', imagemURL: 'javascript:alert(1)' },
      { codigo: 'NOVO', imagemURL: 'https://nova/novo.jpg' }, { codigo: 'IGUAL', imagemURL: 'https://mesma/igual.jpg' }, null, { imagemURL: 'https://sem/sku.jpg' }];
    alterados = [catalogo[0]];
    const F = mk();
    assert.deepStrictEqual(F.estado(), { rodando: false, alterados_em: null, completa_em: null, proxima_completa: null, ultima: null });
    let r = await F.rodar();
    assert.deepStrictEqual(pedidos, ['/produtos?pagina=1&limite=100&dataAlteracaoInicial=' + encodeURIComponent('2026-12-06 00:00:00'), '/produtos?pagina=1&limite=100'],
      'os alterados desde ontem (o dia de São Paulo) e, na 1ª vez, todos');
    assert.deepStrictEqual(r.alterados, { desde: '2026-12-06', produtos: 1, com_foto: 1, paginas: 1, inteira: true, indice: 1, dashboard: 1 });
    assert.deepStrictEqual(r.completa, { produtos: 9, com_foto: 5, paginas: 1, inteira: true, indice: 2, dashboard: 0 }, 'a completa: o CM5 já veio nos alterados; o CM6 e o DUP são novos no índice');
    const idx = ler(IDX);
    assert.deepStrictEqual(Object.fromEntries(Object.entries(idx).map(([k, v]) => [k, v.img])), { 7898978766201: 'https://nova/cm5.jpg', 'sku:CM5': 'https://nova/cm5.jpg',
      'sku:KIT1': 'https://componente/kit1.jpg', 'sku:CM6': 'https://nova/cm6.jpg', 'sku:DUP': 'https://dup/primeira.jpg', 'sku:RUIM': 'https://boa/ruim.jpg', 'sku:IGUAL': 'https://mesma/igual.jpg' },
      'o índice: a foto nova em todas as chaves; o kit sem foto na listagem e o link que não é http(s) não apagam; o 1º cadastro do SKU');
    assert.deepStrictEqual([idx['7898978766201'].kit, idx['7898978766201'].ean, idx['7898978766201'].nome, idx['sku:KIT1'].kit, Object.keys(idx).length], [false, '7898978766201', 'CM5', true, 7], 'só a foto muda no índice');
    const dash = ler(DASH);
    assert.deepStrictEqual([dash.CM5, dash.kit1, dash.IGUAL.ts_img, dash.SALDO, 'NOVO' in dash, 'CM6' in dash],
      [{ img: 'https://nova/cm5.jpg', ts_img: relogio, foto_v: 6, saldo: 3, ts: 111, nome: 'CM5', foto_cod: true }, { img: 'https://componente/kit1.jpg', ts_img: 5 }, relogio, { saldo: 9, ts: 222 }, false, false],
      'o dashboard: a foto nova com o carimbo (o saldo intacto); a confirmada ganha o carimbo; sem foto não apaga; o que ele não pediu não nasce');
    assert.deepStrictEqual(ler(EST), { diaria_em: '2026-12-07T06:30:00.000Z', ultima: r, completa_em: '2026-12-07T06:30:00.000Z' });
    assert.strictEqual(FC.texto(r), 'alterados no Bling desde 06/12/2026: 1 produto(s), 1 foto(s) nova(s) no catálogo, 1 no dashboard · varredura completa (15 dias): 9 produto(s), 2 foto(s) nova(s) no catálogo e 0 no dashboard que a lista dos alterados não trouxe');

    /* ── B ── a noite seguinte: só os alterados, desde a véspera da última */
    pedidos.length = 0; relogio += DIA; alterados = [];
    r = await F.rodar();
    assert.deepStrictEqual([pedidos, r.completa, r.alterados.desde], [['/produtos?pagina=1&limite=100&dataAlteracaoInicial=' + encodeURIComponent('2026-12-06 00:00:00')], undefined, '2026-12-06']);
    assert.strictEqual(FC.texto(r), 'alterados no Bling desde 06/12/2026: 0 produto(s), 0 foto(s) nova(s) no catálogo, 0 no dashboard');
    assert.deepStrictEqual(F.estado(), { rodando: false, alterados_em: '2026-12-08T06:30:00.000Z', completa_em: '2026-12-07T06:30:00.000Z', proxima_completa: '2026-12-22T06:30:00.000Z', ultima: r });
    /* 15 dias depois da completa: de novo (a 14 dias, não) */
    relogio = Date.parse('2026-12-21T06:30:00Z'); pedidos.length = 0;
    assert.strictEqual((await F.rodar()).completa, undefined, '14 dias: ainda não');
    assert.strictEqual(pedidos[0], '/produtos?pagina=1&limite=100&dataAlteracaoInicial=' + encodeURIComponent('2026-12-07 00:00:00'), 'desde a véspera da última noite');
    relogio = Date.parse('2026-12-22T06:30:00Z');
    assert.ok((await F.rodar()).completa, '15 dias: a completa');
    /* pedida na hora: já */
    relogio += DIA; catalogo[0].imagemURL = 'https://outra/cm5.jpg';
    r = await F.rodar({ completa: true });
    assert.deepStrictEqual([r.completa && r.completa.indice, r.completa && r.completa.dashboard, ler(IDX)['sku:CM5'].img, ler(DASH).CM5.img], [1, 1, 'https://outra/cm5.jpg', 'https://outra/cm5.jpg'],
      'pedida na hora: todos — a foto trocada no Bling que a lista dos alterados não trouxe');

    /* ── C ── as páginas de 100 */
    catalogo = Array.from({ length: 250 }, (_, i) => ({ codigo: 'P' + i, imagemURL: 'https://p/' + i + '.jpg' })); alterados = [];
    pedidos.length = 0; pausas = 0;
    r = await F.rodar({ completa: true });
    assert.deepStrictEqual([r.completa.paginas, r.completa.produtos, r.completa.inteira, pedidos.filter((u) => !/dataAlteracao/.test(u)).length, pausas], [3, 250, true, 3, 3],
      '3 páginas (100, 100, 50) e a pausa antes de cada uma depois da 1ª passada');
    /* o teto: a completa que não termina não conta como feita (a próxima noite faz de novo) */
    const completaAntes = ler(EST).completa_em;
    catalogo = Array.from({ length: FC.MAX_PAGINAS * 100 }, (_, i) => ({ codigo: 'T' + i, imagemURL: '' }));
    relogio += DIA;
    r = await F.rodar({ completa: true });
    assert.deepStrictEqual([r.completa.paginas, r.completa.inteira, ler(EST).completa_em], [FC.MAX_PAGINAS, false, completaAntes]);
    assert.ok(/⚠️ parou no teto de 500 páginas$/.test(FC.texto(r)), FC.texto(r));

    /* ── D ── o Bling que não responde: nada daquela passada é gravado, e a noite não avança */
    catalogo = [{ codigo: 'CM5', imagemURL: 'https://ultima/cm5.jpg' }];
    alterados = Array.from({ length: 100 }, (_, i) => ({ codigo: i ? 'A' + i : 'CM5', imagemURL: i ? '' : 'https://ultima/cm5.jpg' }));
    const est0 = JSON.stringify(ler(EST)), idx0 = fs.readFileSync(IDX, 'utf8'), dash0 = fs.readFileSync(DASH, 'utf8');
    falhar = (u) => /pagina=2&/.test(u);
    relogio += DIA;
    await assert.rejects(F.rodar(), /^Error: o Bling não respondeu a página 2 \(HTTP 429\) — nenhuma foto trocada nesta passada$/);
    assert.deepStrictEqual([JSON.stringify(ler(EST)), fs.readFileSync(IDX, 'utf8'), fs.readFileSync(DASH, 'utf8')], [est0, idx0, dash0], 'a página 1 tinha a foto do CM5 — nada gravado, a noite não avança');
    /* a completa que falha depois dos alterados: os alterados ficam (e a noite avança); a completa, não */
    falhar = (u) => !/dataAlteracao/.test(u); alterados = [{ codigo: 'CM5', imagemURL: 'https://ultima/cm5.jpg' }];
    await assert.rejects(F.rodar({ completa: true }), /página 1/);
    assert.deepStrictEqual([ler(IDX)['sku:CM5'].img, ler(EST).diaria_em, ler(EST).completa_em], ['https://ultima/cm5.jpg', new Date(relogio).toISOString(), completaAntes]);
    falhar = null;
    /* (Codex #1171) o Bling que responde sem a lista: não é o fim do catálogo — nada gravado, a noite não avança; e na completa,
       os alterados ficam e a completa não conta como feita */
    const est1 = JSON.stringify(ler(EST)), idx2 = fs.readFileSync(IDX, 'utf8'), dash2 = fs.readFileSync(DASH, 'utf8');
    alterados = Array.from({ length: 100 }, (_, i) => ({ codigo: i ? 'B' + i : 'CM5', imagemURL: i ? '' : 'https://semlista/cm5.jpg' }));
    for (const resp of [{ ok: true, status: 200, data: null }, { ok: true, status: 200, data: { erro: 'x' } }, { ok: true, status: 200, data: { data: 'x' } }]) {
      semLista = (u) => (/pagina=2&/.test(u) ? resp : null);
      await assert.rejects(F.rodar(), /^Error: o Bling respondeu a página 2 sem a lista de produtos — nenhuma foto trocada nesta passada$/, JSON.stringify(resp));
      assert.deepStrictEqual([JSON.stringify(ler(EST)), fs.readFileSync(IDX, 'utf8'), fs.readFileSync(DASH, 'utf8')], [est1, idx2, dash2], 'sem a lista: nada gravado, a noite não avança');
    }
    semLista = (u) => (!/dataAlteracao/.test(u) ? { ok: true, status: 200, data: null } : null); alterados = [{ codigo: 'CM5', imagemURL: 'https://semlista/cm5.jpg' }];
    relogio += DIA;
    await assert.rejects(F.rodar({ completa: true }), /página 1 sem a lista/);
    assert.deepStrictEqual([ler(IDX)['sku:CM5'].img, ler(EST).diaria_em, ler(EST).completa_em], ['https://semlista/cm5.jpg', new Date(relogio).toISOString(), completaAntes]);
    semLista = null;
    /* os alterados que param no teto: o que leu fica, mas a noite não avança (a próxima lê de novo desde o mesmo dia) */
    { const diaria0 = ler(EST).diaria_em;
      alterados = Array.from({ length: FC.MAX_PAGINAS * 100 }, (_, i) => ({ codigo: i ? 'U' + i : 'CM5', imagemURL: i ? '' : 'https://teto/cm5.jpg' }));
      relogio += DIA;
      r = await F.rodar();
      assert.deepStrictEqual([r.alterados.paginas, r.alterados.inteira, ler(EST).diaria_em, ler(IDX)['sku:CM5'].img], [FC.MAX_PAGINAS, false, diaria0, 'https://teto/cm5.jpg']);
      assert.ok(/no dashboard ⚠️ parou no teto de 500 páginas \(a próxima noite lê de novo\)$/.test(FC.texto(r)), FC.texto(r));
      alterados = []; r = await F.rodar();
      assert.deepStrictEqual([r.alterados.desde, r.alterados.inteira, ler(EST).diaria_em], [new Date(Date.parse(diaria0) - DIA).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), true, new Date(relogio).toISOString()],
        'a noite seguinte lê desde o mesmo dia e, inteira, avança'); }
    /* o disco que não grava: erro (não "tudo certo") */
    for (const [arq, msg] of [[IDX, /não consegui gravar o índice do catálogo/], [DASH, /não consegui gravar as fotos do dashboard/], [EST, /não consegui gravar o andamento das fotos/]]) {
      alterados = [{ codigo: 'CM5', imagemURL: 'https://disco/' + path.basename(arq) + '.jpg' }];
      discoRuim = (f) => f === arq;
      try { await assert.rejects(F.rodar(), msg, path.basename(arq)); } finally { discoRuim = null; }
    }
    /* rodando: a outra chamada é pulada (e a etapa da madrugada diz) */
    let solta;
    const Fp = mk({ blingGet: () => new Promise((ok) => { solta = ok; }) });
    const p1 = Fp.rodar();
    assert.deepStrictEqual([await Fp.rodar(), Fp.estado().rodando], ['PULADO: as fotos do catálogo já estão sendo atualizadas', true]);
    solta({ ok: true, data: { data: [] } });
    await new Promise((ok) => setImmediate(ok)); solta({ ok: true, data: { data: [] } });
    await p1;
    assert.strictEqual(Fp.estado().rodando, false);
    assert.strictEqual(FC.texto('PULADO: x'), 'PULADO: x');

    /* ── E ── o que o Bling dá como alterado desde um dia, sem gravar nada */
    const idx1 = fs.readFileSync(IDX, 'utf8');
    alterados = [{ codigo: 'CM5', imagemURL: 'https://alt/cm5.jpg' }, { codigo: 'X1', imagemURL: '' }]; pedidos.length = 0;
    assert.deepStrictEqual(await F.alteradosDesde('2026-12-07'), { ok: true, desde: '2026-12-07', skus: [{ sku: 'CM5', foto: 'https://alt/cm5.jpg' }, { sku: 'X1', foto: null }], mais: false });
    assert.deepStrictEqual([pedidos, fs.readFileSync(IDX, 'utf8')], [['/produtos?pagina=1&limite=100&dataAlteracaoInicial=' + encodeURIComponent('2026-12-07 00:00:00')], idx1], 'uma chamada, nada gravado');
    assert.deepStrictEqual([await F.alteradosDesde('07/12'), await F.alteradosDesde('')], [{ ok: false, erro: 'a data é AAAA-MM-DD' }, { ok: false, erro: 'a data é AAAA-MM-DD' }]);
    alterados = Array.from({ length: 400 }, (_, i) => ({ codigo: 'M' + i })); pedidos.length = 0;
    const m = await F.alteradosDesde('2026-12-01');
    assert.deepStrictEqual([m.ok, m.skus.length, m.mais, pedidos.length], [true, 300, true, 3], 'até 3 páginas');
    falhar = () => true;
    assert.deepStrictEqual(await F.alteradosDesde('2026-12-01'), { ok: false, erro: 'o Bling não respondeu (HTTP 429)', desde: '2026-12-01', skus: [] });
    falhar = null;
    /* (Codex #1171) sem a lista na 2ª página: não é "só esses" */
    semLista = (u) => (/pagina=2&/.test(u) ? { ok: true, status: 200, data: null } : null);
    const m2 = await F.alteradosDesde('2026-12-01');
    assert.deepStrictEqual([m2.ok, m2.erro, m2.skus.length], [false, 'o Bling respondeu sem a lista de produtos', 100]);
    semLista = null;

    /* ── F ── na madrugada da empresa */
    { const NE = require('../lib/checkout/noturna-empresa'), { pecasFalsas } = require('./_fonte-noturna');
      const chamadas = [];
      let rodando = false, resultado = { em: 'x', alterados: { desde: '2026-12-06', produtos: 2, indice: 1, dashboard: 0 } };
      const fotos = { rodar: async (op) => { chamadas.push(['rodar', op]); return resultado; }, estado: () => ({ rodando, alterados_em: 'a', completa_em: 'c', proxima_completa: 'p', ultima: null }),
        alteradosDesde: async (dia) => { chamadas.push(['alterados', dia]); return dia === 'ruim' ? { ok: false, erro: 'o Bling não respondeu (HTTP 429)' } : { ok: true, desde: dia, skus: [{ sku: 'CM5', foto: null }], mais: false }; } };
      process.env.ADMIN_KEY = process.env.ADMIN_KEY || 'adm-fotos';
      const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);
      const _l = console.log, _e = console.error; console.log = () => {}; console.error = () => {};
      const bloq = (m) => { const M = require(m); const o = { request: M.request, get: M.get }; M.request = () => { throw new Error('rede bloqueada'); }; M.get = M.request; return () => Object.assign(M, o); };
      const solta = [bloq('http'), bloq('https')];
      const n = NE.criar({ empresa: 'amb', pecas: pecasFalsas({ fotosCatalogo: fotos }) });
      const rota = async (q, adm) => { const res = { c: 0, b: null }; const ok = await n.rotas({ method: 'GET', headers: {} }, res, new URL('http://h/amb-checkout-offline/fotos-catalogo' + q + (adm === false ? '' : (q ? '&' : '?') + 'k=' + encodeURIComponent(process.env.ADMIN_KEY)))); await new Promise((r2) => setImmediate(r2)); return [ok, res.c, res.b]; };
      let st, R1, R2, R3, R4, R5, R6, R7, R8, cAgora, cGalpao;
      const FU = require('../lib/checkout/contexto-fundo'), jan = FU.janelaRotinaPesada; FU.janelaRotinaPesada = () => ({ ok: true });   /* (28/12, Codex A148) o teste não depende da hora em que roda */
      try {
        const not = await n.rotinaNoturna('teste');
        st = not.etapas[not.etapas.length - 1];
        R1 = await rota('', false); R2 = await rota('');
        chamadas.length = 0; R3 = await rota('?agora=1'); cAgora = chamadas.slice();
        rodando = true; R4 = await rota('?agora=1'); rodando = false;
        R5 = await rota('?alterados=2026-12-07'); R6 = await rota('?alterados=ruim');
        const guarda = chamadas.length; FU.janelaRotinaPesada = () => ({ ok: false, esperaMs: 60000 }); R7 = await rota('?agora=1'); cGalpao = chamadas.length - guarda; R8 = await rota('?agora=1&no_galpao=1'); cGalpao = [cGalpao, chamadas.length - guarda]; chamadas.length = guarda;
      } finally { FU.janelaRotinaPesada = jan; solta.forEach((f) => f()); console.log = _l; console.error = _e; global.setTimeout = _st; }
      assert.deepStrictEqual([st.nome, st.estado, st.detalhe], ['fotos do catálogo', 'ok', FC.texto(resultado)], 'a etapa das fotos é a última da madrugada, com a linha da peça');
      assert.deepStrictEqual([R1[0], R1[1]], [true, 404], 'sem admin: 404');
      assert.deepStrictEqual([R2[1], R2[2]], [200, { ok: true, rodando: false, alterados_em: 'a', completa_em: 'c', proxima_completa: 'p', ultima: null }]);
      assert.deepStrictEqual([R3[1], R3[2].ok, cAgora], [202, true, [['rodar', { completa: true }]]], 'na hora: os alterados e todos');
      assert.deepStrictEqual([R4[1], R4[2].erro], [409, 'já está rodando']);
      assert.deepStrictEqual([R7[1], R7[2].ok, /galpão está em operação/.test(R7[2].erro), R8[1], R8[2].ok, cGalpao], [409, false, true, 202, true, [0, 1]], 'com o galpão trabalhando não roda; com &no_galpao=1, sim');
      assert.deepStrictEqual([R5[1], R5[2], R6[1], R6[2].ok], [200, { ok: true, desde: '2026-12-07', skus: [{ sku: 'CM5', foto: null }], mais: false }, 502, false]);
      assert.deepStrictEqual(chamadas.slice(1), [['alterados', '2026-12-07'], ['alterados', 'ruim']]); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  _fim = true;
  console.log('ok — as fotos do catálogo (de uma fonte só): toda noite os alterados no Bling, de 15 em 15 dias (e na hora) todos; a foto nova no índice e no dashboard, só a foto, sem apagar; o Bling que não responde não grava nem avança; o disco que não grava é erro; o que o Bling dá como alterado, sem gravar');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
