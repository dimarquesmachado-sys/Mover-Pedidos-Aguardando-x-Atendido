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
    assert.deepStrictEqual(await lendo, { ids: ['101', '102'], fotos: { 101: 'https://f/1.jpg' } });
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
