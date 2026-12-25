'use strict';
/* 25/12/2026 — Toolbox 2.1.40: A GRADE DA ESTEIRA EM OUTRA ABA. O dono: "ele abre na mesma aba, me tirando da tela de produto do
   Bling. Vc não consegue fazer abrir uma NOVA aba pra abrir essa grade?". O perigo é o SALVAR: o robô clica nas linhas da LISTA,
   então a aba da grade pede e a da lista executa — e "não foi salvo" tem que ser verdade. */
const assert = require('assert'); const fs = require('fs'), path = require('path');
const T = path.join(__dirname, '..', 'toolbox-extensao');
const A = require('../toolbox-extensao/ct-esteira-aba.js'), F = require('../toolbox-extensao/bg-esteira-aba.js');
const ct = fs.readFileSync(path.join(T, 'ct-esteira.js'), 'utf8'), manifesto = JSON.parse(fs.readFileSync(path.join(T, 'manifest.json'), 'utf8'));
let _fim = false; process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const volta = () => new Promise((r) => setImmediate(r));

/* um storage só, visto pelas duas abas; o relógio anda à mão */
function mundo() {
  const g = {}, ouvintes = [], esperas = []; let agora = 1000000, falhaGravar = null, n = 0;
  const amb = { get: async (k) => { if (k == null) return Object.assign({}, g); const o = {}; [].concat(k).forEach((x) => { if (x in g) o[x] = JSON.parse(JSON.stringify(g[x])); }); return o; },
    set: async (o) => { if (falhaGravar && Object.keys(o).some((k) => falhaGravar.test(k))) throw new Error('cota'); const m = {}; Object.keys(o).forEach((k) => { g[k] = JSON.parse(JSON.stringify(o[k])); m[k] = { newValue: g[k] }; }); ouvintes.slice().forEach((f) => f(m)); },
    remove: async (k) => { const m = {}; [].concat(k).forEach((x) => { if (x in g) { m[x] = { oldValue: g[x] }; delete g[x]; } }); ouvintes.slice().forEach((f) => f(m)); },
    aoMudar: (f) => ouvintes.push(f), agora: () => agora, sortear: () => (n = (n * 7 + 3) % 97, (n + 1) / 100), depois: (f, ms) => { const e = { f, em: agora + ms }; esperas.push(e); return e; }, cancelar: (e) => { const i = esperas.indexOf(e); if (i >= 0) esperas.splice(i, 1); } };
  return { g, amb, ouvintes, falhar: (r) => { falhaGravar = r; }, async andar(ms) { agora += ms; for (const e of esperas.slice()) if (e.em <= agora) { esperas.splice(esperas.indexOf(e), 1); e.f(); } await volta(); await volta(); }, mudo(f) { const o = ouvintes.splice(0); return f().then((r) => { ouvintes.push(...o); return r; }); } };
}
const TK = 'abcdefghij0123456789', PLANO = [{ idp: '101', sku: 'A', itens: [{}] }];

(async () => {
  /* o token e o endereço */
  assert.strictEqual(A.esteiraUrlDaGrade('https://www.bling.com.br', TK), 'https://www.bling.com.br/produtos.php?esteira_grade=' + TK);
  assert.deepStrictEqual(['?esteira_grade=' + TK, '?x=1&esteira_grade=' + TK + '&y=2', '', '?esteira_grade=', '?esteira_grade=curto', '?esteira_grade=<script>alert(1)', '?outra_esteira_grade=' + TK, null].map(A.esteiraTokenDaAba), [TK, TK, '', '', '', '', '', '']);
  /* a lista passa os produtos; a grade lê — mesmo abrindo antes de a gravação terminar; o velho sai */
  { const m = mundo(), a = A.criarEsteiraAba(m.amb), tk = a.novoToken(); assert.match(tk, /^[a-z0-9]{20}$/); assert.notStrictEqual(tk, a.novoToken());
    m.g['esteira_grade_aba_velha'] = { em: 1000000 - 25 * 3600 * 1000 }; m.g['esteira_grade_pedido_velho'] = {}; m.g.tb_empresa = 'girassol'; m.g['esteira_grade_mk_ocultos'] = { OLIST: true };
    const lendo = a.ler(tk); await volta(); await a.guardar(tk, [101, '102', 'x;1'], { 101: 'https://f/1.jpg' }); await m.andar(250); await volta();
    assert.deepStrictEqual(await lendo, { ids: ['101', '102'], fotos: { 101: 'https://f/1.jpg' }, lojas: [] });
    await a.guardar(tk, [101], {}, [{ texto: 'SHOPEE', valor: '3;x' }]); assert.deepStrictEqual((await a.ler(tk)).lojas, [{ texto: 'SHOPEE', valor: '3;x' }], 'as lojas vão junto'); await a.guardar(tk, [101, '102'], {}, []);
    await volta(); assert.deepStrictEqual(Object.keys(m.g).sort(), ['esteira_grade_aba_' + tk, 'esteira_grade_mk_ocultos', 'tb_empresa'], 'só o que é desta peça e venceu sai');
    assert.deepStrictEqual((await a.ler(tk)).ids, ['101', '102'], 'F5 na aba da grade monta de novo');
    const nada = a.ler('naoexiste0000000000', 3); for (let i = 0; i < 4; i++) { await volta(); await m.andar(250); } assert.strictEqual(await nada, null); }
  /* salvar: a lista aceita, responde e só então executa — uma vez */
  { const m = mundo(), lista = A.criarEsteiraAba(m.amb), grade = A.criarEsteiraAba(m.amb), feitos = []; lista.atender(TK, () => '', (p, modo) => feitos.push([p, modo]));
    assert.deepStrictEqual(await grade.pedirSalvar(TK, PLANO, 'sincronizar'), { ok: true }); await volta();
    assert.deepStrictEqual(feitos, [[PLANO, 'sincronizar']]); assert.deepStrictEqual(Object.keys(m.g), [], 'pedido e resposta não ficam guardados');
    /* o mesmo pedido chegando de novo não executa duas vezes */
    const ped = { id: 'x1', plano: PLANO, modo: 'salvar', vence: 1e15 }; await m.amb.set({ ['esteira_grade_pedido_' + TK]: ped }); await volta(); await volta(); await m.amb.set({ ['esteira_grade_pedido_' + TK]: ped }); await volta(); assert.strictEqual(feitos.length, 2);
    /* pedido de outra grade não é desta lista */
    await m.amb.set({ esteira_grade_pedido_outrotoken000000: ped }); await volta(); assert.strictEqual(feitos.length, 2); }
  /* recusa: o motivo volta e nada roda */
  { const m = mundo(), feitos = []; A.criarEsteiraAba(m.amb).atender(TK, (p) => 'a lista não mostra ' + p[0].sku, () => feitos.push(1)); const g = A.criarEsteiraAba(m.amb);
    assert.deepStrictEqual(await g.pedirSalvar(TK, PLANO, 'salvar'), { ok: false, motivo: 'a lista não mostra A' });
    assert.match((await g.pedirSalvar(TK, [], 'salvar')).motivo, /sem nada pra salvar/); await volta(); assert.deepStrictEqual(feitos, []); }
  { const m = mundo(), feitos = []; A.criarEsteiraAba(m.amb).atender(TK, () => { throw new Error('x'); }, () => feitos.push(1));
    assert.match((await A.criarEsteiraAba(m.amb).pedirSalvar(TK, PLANO, 'salvar')).motivo, /não conseguiu conferir/); assert.deepStrictEqual(feitos, []); }
  /* a lista fechada: a grade diz que não salvou; e a aba que acorda DEPOIS não executa o pedido vencido */
  { const m = mundo(), g = A.criarEsteiraAba(m.amb), p = g.pedirSalvar(TK, PLANO, 'salvar'); await volta(); const ped = JSON.parse(JSON.stringify(m.g['esteira_grade_pedido_' + TK]));
    await m.andar(A.ACEITA_MS); await m.andar(A.ESPERA_MS - A.ACEITA_MS); const r = await p; assert.ok(!r.ok && /não respondeu/.test(r.motivo) && /Nada foi salvo/.test(r.motivo)); assert.ok(A.ACEITA_MS < A.ESPERA_MS);
    const feitos = []; A.criarEsteiraAba(m.amb).atender(TK, () => '', () => feitos.push(1)); await m.amb.set({ ['esteira_grade_pedido_' + TK]: ped }); await volta(); assert.deepStrictEqual(feitos, [], 'o pedido vence'); }
  /* a resposta de OUTRO pedido (de antes) não confirma este */
  { const m = mundo(), p = A.criarEsteiraAba(m.amb).pedirSalvar(TK, PLANO, 'salvar'); await volta(); await m.amb.set({ ['esteira_grade_resposta_' + TK]: { id: 'outro', ok: true } }); await m.andar(A.ESPERA_MS); assert.strictEqual((await p).ok, false); }
  /* a resposta que não pôde ser gravada: a grade vai dizer "não salvou", então NÃO executa */
  { const m = mundo(), feitos = []; A.criarEsteiraAba(m.amb).atender(TK, () => '', () => feitos.push(1)); m.falhar(/resposta/); const p = A.criarEsteiraAba(m.amb).pedirSalvar(TK, PLANO, 'salvar'); await volta(); await m.andar(A.ESPERA_MS); assert.strictEqual((await p).ok, false); assert.deepStrictEqual(feitos, []);
    m.falhar(/pedido/); assert.match((await A.criarEsteiraAba(m.amb).pedirSalvar(TK, PLANO, 'salvar')).motivo, /não conseguiu mandar/); }
  /* (Codex #1823) duas grades da MESMA lista salvando juntas: a 2ª é recusada até a 1ª acabar — mesmo se ela falhar */
  { const m = mundo(), lista = A.criarEsteiraAba(m.amb), TK2 = 'zzzzzzzzzz0123456789', rodou = []; let acabar;
    for (const tk of [TK, TK2]) lista.atender(tk, () => '', () => { rodou.push(tk); return new Promise((ok, erro) => { acabar = { ok, erro }; }); });
    const g = A.criarEsteiraAba(m.amb), [r1, r2] = await Promise.all([g.pedirSalvar(TK, PLANO, 'salvar'), g.pedirSalvar(TK2, PLANO, 'salvar')]);
    assert.ok(r1.ok && !r2.ok && /ainda está salvando/.test(r2.motivo)); assert.deepStrictEqual(rodou, [TK]);
    await volta(); assert.strictEqual((await g.pedirSalvar(TK2, PLANO, 'salvar')).ok, false, 'a recusada não solta a vaga da que está salvando');
    acabar.erro(new Error('o robô caiu')); await volta(); assert.strictEqual((await g.pedirSalvar(TK2, PLANO, 'salvar')).ok, true, 'a vaga volta mesmo com falha');
    acabar.ok(); await volta(); m.falhar(/resposta/); const p = g.pedirSalvar(TK, PLANO, 'salvar'); await volta(); await m.andar(A.ESPERA_MS); await p; m.falhar(null); assert.strictEqual((await g.pedirSalvar(TK, PLANO, 'salvar')).ok, true, 'a resposta que não saiu também solta a vaga'); }
  /* a grade não aceita edição enquanto espera (e, aceita, não destrava) */
  assert.ok(/_salvandoNaLista = true;\n\s*gradeTravar\(true\);/.test(ct) && /if \(!rs\.ok\) \{ gradeTravar\(false\);/.test(ct) && (ct.slice(ct.indexOf('async function salvarGrade(')).match(/gradeTravar\(false\)/g) || []).length === 1);
  { const i = ct.indexOf('  function gradeTravar(sim) {'), f = ct.indexOf('\n  }\n', i) + 5, els = {}; ['gradeWrap', 'gradeAcoes', 'gradeSalvarBox'].forEach((k) => { els[k] = { style: {} }; });
    const tr = new Function('document', ct.slice(i, f) + 'return gradeTravar;')({ getElementById: (k) => els[k] }); tr(true); assert.ok(Object.values(els).every((e) => e.inert === true)); tr(false); assert.ok(Object.values(els).every((e) => e.inert === false)); }
  assert.ok(/async function rodarRoboPreenchimento\(plano\) \{\n\s*rodando = true;/.test(ct) && /return executarPlanoDaGrade\(plano, modo\); \}\);/.test(ct), 'o robô se diz ocupado desde o início, e a vaga espera ele acabar');
  /* o fundo: só mexe na aba que pediu, e só se é a de produtos do Bling */
  { const f = []; const abas = { update: (id, o) => f.push(['update', id, o]), remove: (id) => f.push(['remove', id]) }; const q = (url, id) => ({ url, tab: { id, url } }), B = 'https://www.bling.com.br/produtos.php?esteira_grade=' + TK;
    assert.deepStrictEqual([F.tbEsteiraAba({ tipo: 'TB_ESTEIRA_ABA', acao: 'frente' }, q(B, 5), abas), F.tbEsteiraAba({ tipo: 'TB_ESTEIRA_ABA', acao: 'fechar' }, q(B, 6), abas)], [true, true]);
    for (const [msg, quem] of [[{ tipo: 'X', acao: 'fechar' }, q(B, 5)], [{ tipo: 'TB_ESTEIRA_ABA', acao: 'outra' }, q(B, 5)], [{ tipo: 'TB_ESTEIRA_ABA', acao: 'fechar' }, q('https://evil.com/bling.com.br/produtos.php', 5)], [{ tipo: 'TB_ESTEIRA_ABA', acao: 'fechar' }, q('https://www.bling.com.br/pedidos.php', 5)], [{ tipo: 'TB_ESTEIRA_ABA', acao: 'fechar' }, {}], [null, q(B, 5)]]) assert.strictEqual(F.tbEsteiraAba(msg, quem, abas), false);
    assert.deepStrictEqual(f, [['update', 5, { active: true }], ['remove', 6]]); }
  /* 2.1.44 (25/12) — o Firefox do dono: "An unexpected error occurred" ao gravar. A grade abre, salva e responde pela MEMÓRIA do fundo */
  { const m = mundo(), disco = mundo(), falha = { set: async () => { throw new Error('An unexpected error occurred'); } }; const agora = 1000000; const mem = {}, avisos = [];
    const fundoAmb = { agora: () => agora, ler: async (k) => { const o = {}; (k == null ? Object.keys(mem) : k).forEach((x) => { if (x in mem) o[x] = mem[x]; }); return o; }, gravar: async (o) => { Object.assign(mem, JSON.parse(JSON.stringify(o))); }, apagar: async (k) => { [].concat(k).forEach((x) => delete mem[x]); }, avisar: (x) => { avisos.push(x); ouv.slice().forEach((f) => f(x)); } }, ouv = [];
    const Q = { url: 'https://www.bling.com.br/produtos.php?esteira_grade=' + TK, tab: { id: 5 } }, fala = async (acao, x) => { const r = await F.tbEsteiraMemoria(Object.assign({ tipo: 'TB_ESTEIRA_MEMORIA', acao }, x), Q, fundoAmb); if (!r.ok) throw new Error('fundo'); return r.dados || {}; };
    const fundo = { get: (k) => fala('ler', { chaves: [].concat(k) }), set: (o) => fala('guardar', { dados: o }), remove: (k) => fala('apagar', { chaves: [].concat(k) }), aoMudar: (f) => ouv.push(f) };
    const amb = (local) => Object.assign({}, m.amb, A.esteiraComReserva(local, fundo)), lista = A.criarEsteiraAba(amb(Object.assign({}, disco.amb, falha))), grade = A.criarEsteiraAba(amb(Object.assign({}, disco.amb, falha))), feitos = [];
    await lista.guardar(TK, [101], { 101: 'f' }, [{ texto: 'SHOPEE' }]); assert.deepStrictEqual(await grade.ler(TK), { ids: ['101'], fotos: { 101: 'f' }, lojas: [{ texto: 'SHOPEE' }] }); assert.deepStrictEqual(Object.keys(disco.g), []);
    lista.atender(TK, () => '', (p, modo) => feitos.push([p, modo])); assert.deepStrictEqual(await grade.pedirSalvar(TK, PLANO, 'salvar'), { ok: true }); for (let i = 0; i < 6; i++) await volta(); assert.deepStrictEqual(feitos, [[PLANO, 'salvar']]);
    assert.deepStrictEqual(Object.keys(mem), ['esteira_grade_aba_' + TK], 'pedido e resposta não ficam na memória');
    /* só uma das abas com o disco ruim também funciona; e com o disco bom a memória nem é usada */
    { const boa = A.criarEsteiraAba(amb(disco.amb)); assert.deepStrictEqual(await boa.pedirSalvar(TK, PLANO, 'salvar'), { ok: true }, 'a lista tem o disco ruim e a grade não: cada uma manda por onde consegue'); await volta(); }
    { const t2 = 'bbbbbbbbbb0123456789', b = A.criarEsteiraAba(amb(disco.amb)); avisos.length = 0; await b.guardar(t2, [7], {}); assert.deepStrictEqual([avisos.length, (await b.ler(t2)).ids], [0, ['7']]); }
    /* os dois falharam: diz o erro do navegador; ler sem resposta = nada (a tela diz que venceu), sem travar */
    { const morto = { get: async () => { throw new Error('x'); }, set: async () => { throw new Error('y'); }, remove: async () => { throw new Error('z'); }, aoMudar() {} }, x = A.criarEsteiraAba(Object.assign({}, m.amb, A.esteiraComReserva(Object.assign({}, morto, falha), morto)));
      await assert.rejects(() => x.guardar(TK, [1], {}), /An unexpected error occurred/); const l = x.ler(TK, 1); assert.strictEqual(await l, null); await A.esteiraComReserva(morto, morto).remove('a'); }
    /* a memória só aceita os recados da grade, vindos da tela de produtos do Bling, e joga fora o que passou de um dia */
    const M = (msg, q) => F.tbEsteiraMemoria(Object.assign({ tipo: 'TB_ESTEIRA_MEMORIA' }, msg), q || Q, fundoAmb), K1 = 'esteira_grade_aba_' + TK;
    assert.strictEqual(F.tbEsteiraMemoria({ tipo: 'OUTRO' }, Q, fundoAmb), null);
    for (const [msg, q] of [[{ acao: 'ler', chaves: ['sceKey'] }], [{ acao: 'ler', chaves: [K1, 'tb_empresa'] }], [{ acao: 'ler', chaves: [] }], [{ acao: 'ler' }], [{ acao: 'guardar', dados: { sceKey: 1 } }], [{ acao: 'guardar', dados: {} }], [{ acao: 'guardar' }], [{ acao: 'apagar', chaves: ['tb_empresa'] }], [{ acao: 'x', chaves: [K1] }],
      [{ acao: 'ler', chaves: [K1] }, { url: 'https://evil.com/?bling.com.br/produtos.php', tab: { id: 1 } }], [{ acao: 'ler', chaves: [K1] }, { url: Q.url }]]) assert.deepStrictEqual(await M(msg, q), { ok: false }, JSON.stringify(msg));
    mem[K1] = { em: agora - 25 * 3600 * 1000 }; mem.esteira_grade_mk_ocultos = 1; assert.ok((await M({ acao: 'guardar', dados: { ['esteira_grade_aba_cccccccccc0123456789']: { em: agora } } })).ok); assert.deepStrictEqual(Object.keys(mem).sort(), ['esteira_grade_aba_cccccccccc0123456789', 'esteira_grade_mk_ocultos']);
    assert.deepStrictEqual(await F.tbEsteiraMemoria({ tipo: 'TB_ESTEIRA_MEMORIA', acao: 'ler', chaves: [K1] }, Q, { ler: async () => { throw new Error('x'); } }), { ok: false }); }
  /* o ambiente de verdade, com o chrome de mentira: o lastError vira reserva, e o aviso do fundo chega na aba */
  { const antes = global.chrome, env = [], ouv = []; global.chrome = { runtime: { lastError: null, sendMessage: (m, cb) => { env.push(m); cb({ ok: true, dados: {} }); }, onMessage: { addListener: (f) => ouv.push(f) } }, storage: { onChanged: { addListener() {} }, local: { set(o, cb) { chrome.runtime.lastError = { message: 'An unexpected error occurred' }; cb(); chrome.runtime.lastError = null; }, get(k, cb) { cb({}); }, remove(k, cb) { cb(); } } } };
    try { const x = A.esteiraAbaDoNavegador(); await x.guardar(TK, [1], {}); assert.deepStrictEqual([env[0].tipo, env[0].acao, env[0].dados['esteira_grade_aba_' + TK].ids], ['TB_ESTEIRA_MEMORIA', 'guardar', ['1']]);
      const feitos = []; x.atender(TK, () => '', (p) => feitos.push(p)); assert.strictEqual(ouv[0]({ tipo: 'TB_ESTEIRA_MUDOU', mudancas: { ['esteira_grade_pedido_' + TK]: { newValue: { id: 'a', plano: PLANO, modo: 'salvar', vence: Date.now() + 9e5 } } } }), false); ouv[0]({ tipo: 'OUTRO', mudancas: {} }); for (let i = 0; i < 6; i++) await volta(); assert.deepStrictEqual(feitos, [PLANO]);
      chrome.runtime.sendMessage = (m, cb) => cb(null); await assert.rejects(() => x.guardar(TK, [1], {}), /An unexpected/);
      /* e o fundo de verdade: a sessão do navegador e as abas do Bling */
      const ses = {}, para = []; chrome.storage.session = { get: async (k) => (k == null ? Object.assign({}, ses) : Object.fromEntries(k.filter((q) => q in ses).map((q) => [q, ses[q]]))), set: async (o) => { Object.assign(ses, o); }, remove: async (k) => { k.forEach((q) => delete ses[q]); } };
      chrome.tabs = { query: (q, cb) => { assert.deepStrictEqual(q, { url: 'https://*.bling.com.br/*' }); cb([{ id: 1 }, { id: 2 }]); }, sendMessage: (id, m) => para.push([id, m.tipo]) }; const Q = { url: 'https://www.bling.com.br/produtos.php', tab: { id: 1 } }, K1 = 'esteira_grade_aba_' + TK;
      for (const sessao of [true, false]) { if (!sessao) delete chrome.storage.session; const mem = F.memoriaDoNavegador(); para.length = 0; assert.ok((await F.tbEsteiraMemoria({ tipo: 'TB_ESTEIRA_MEMORIA', acao: 'guardar', dados: { [K1]: { em: Date.now() } } }, Q, mem)).ok); assert.deepStrictEqual(para, [[1, 'TB_ESTEIRA_MUDOU'], [2, 'TB_ESTEIRA_MUDOU']]);
        assert.ok((await F.tbEsteiraMemoria({ tipo: 'TB_ESTEIRA_MEMORIA', acao: 'ler', chaves: [K1] }, Q, mem)).dados[K1]); await F.tbEsteiraMemoria({ tipo: 'TB_ESTEIRA_MEMORIA', acao: 'apagar', chaves: [K1] }, Q, mem); assert.deepStrictEqual((await F.tbEsteiraMemoria({ tipo: 'TB_ESTEIRA_MEMORIA', acao: 'ler', chaves: [K1] }, Q, mem)).dados, {}); }
    } finally { if (antes === undefined) delete global.chrome; else global.chrome = antes; } }
  /* a resposta que o navegador não deu (sem `r`) não para a grade no meio */
  assert.ok(!/function \(r\) \{\s*(res\()?r\./.test(ct) && /if \(d && d\.lojas\.length && !\(cacheLojas \|\| \[\]\)\.length\) cacheLojas = d\.lojas;/.test(ct) && /guardar\(token, ids, fotos, cacheLojas\)/.test(ct));
  assert.ok(/TB_ESTEIRA_MEMORIA'\) \{ if \(!_memoria\) _memoria = memoriaDoNavegador\(\); tbEsteiraMemoria\(msg, quem, _memoria\)\.then\(responder\); return true; \}/.test(fs.readFileSync(path.join(T, 'bg-esteira-aba.js'), 'utf8')));
  /* a cola: abre outra aba, barrada abre aqui; a aba da grade manda a LISTA salvar; a lista confere as linhas */
  assert.ok(/nova = window\.open\(esteiraUrlDaGrade\(location\.origin, token\), '_blank'\);/.test(ct) && /\n    montarGrade\(ids, fotos\);\n  }/.test(ct));
  assert.ok(/if \(_tokenDaAba\) \{[^}]*\n\s*if \(_salvandoNaLista\) return;[\s\S]{0,600}aba\(\)\.pedirSalvar\(_tokenDaAba, plano, modo\);[\s\S]{0,120}if \(!rs\.ok\) \{ gradeTravar\(false\); gradeAviso\('NAO foi salvo: '/.test(ct));
  { const i = ct.indexOf('  function conferirPlanoDaAba(plano) {'), j = ct.indexOf('  /* a aba da GRADE: le', i); assert.ok(i > 0 && j > i);
    const faz = (rodando, ocupado, ids) => new Function('rodando', 'ocupado', 'document', ct.slice(i, j) + 'return conferirPlanoDaAba;')(rodando, ocupado, { getElementById: (x) => (ids.includes(x) ? {} : null) });
    assert.deepStrictEqual([faz(false, false, ['101'])(PLANO), /outra operacao/.test(faz(true, false, ['101'])(PLANO)), /outra operacao/.test(faz(false, true, ['101'])(PLANO)), /nao esta mais mostrando A\./.test(faz(false, false, [])(PLANO))], ['', true, true, true]); }
  const js = manifesto.content_scripts.find((c) => c.js.includes('ct-esteira.js')).js;
  for (const f of ['ct-esteira-aba.js', 'ct-esteira-ml.js', 'ct-esteira-calc.js']) assert.ok(js.indexOf(f) >= 0 && js.indexOf(f) < js.indexOf('ct-esteira.js'), f + ' carrega antes da Esteira');
  assert.ok(manifesto.background.scripts.includes('bg-esteira-aba.js') && /importScripts\([^)]*'bg-esteira-aba\.js'\)/.test(fs.readFileSync(path.join(T, 'bg-toolbox.js'), 'utf8')));
  /* o botão da Esteira: no alto, sem "(beta)" */
  assert.ok(/GRADE DE PRE\\u00c7OS'/.test(ct) && !/textContent = '[^']*beta/.test(ct) && /\[contadorSkuEl, btnGrade,/.test(ct));
  _fim = true;
  console.log('ok — Toolbox 2.1.40: a grade abre em outra aba; quem salva é a aba da lista, que confere e responde antes de executar; sem resposta, nada é salvo (e o pedido vence)');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
