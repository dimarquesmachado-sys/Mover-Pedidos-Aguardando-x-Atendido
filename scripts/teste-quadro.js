'use strict';
/* scripts/teste-quadro.js — O QUADRO DAS CONVERSAS (scripts/quadro.js, 23/12/2026).
   O dono: "De um jeito de fazer q nao colida e q sempre as conversas se leiam, e saibam o q uma fez no projeto ou esta fazendo,
   antes de avançar." As contas de PRODUÇÃO do quadro (puras), sem rede:
     A  o que colide: o mesmo arquivo, a pasta com o que está dentro, a mesma ficha — e só no mesmo repositório;
     B  o registro (a issue): o que se grava é o que se relê; "@" não passa (acordaria o robô); o que não é registro é ignorado;
     C  o quadro: registro parado (12 h) dito; PR aberto com os arquivos e as fichas do título; o que entrou;
     D  as colisões: com registro, com PR aberto, com a ficha que JÁ ENTROU; não colido comigo; PR sem os arquivos lidos = não se sabe. */
const assert = require('assert');
const Q = require('./quadro');

/* ═══ A ═══ */
assert.strictEqual(Q.itensColidem('lib/a.js', 'lib/a.js'), true, 'o mesmo arquivo');
assert.strictEqual(Q.itensColidem('./lib/a.js', 'lib\\a.js'), true, 'o mesmo, escrito de outro jeito');
assert.strictEqual(Q.itensColidem('lib/a.js', 'lib/b.js'), false);
assert.strictEqual(Q.itensColidem('lib/checkout/', 'lib/checkout/painel/guardar.html'), true, 'a pasta e o que está dentro');
assert.strictEqual(Q.itensColidem('lib/checkout/painel/guardar.html', 'lib/checkout'), true, 'nas duas ordens, com ou sem a barra');
assert.strictEqual(Q.itensColidem('lib/check', 'lib/checkout/x.js'), false, 'pedaço de nome não é pasta');
assert.strictEqual(Q.itensColidem('a086', 'A086'), true, 'a mesma ficha, sem olhar a caixa');
assert.strictEqual(Q.itensColidem('A086', 'A087'), false);
assert.strictEqual(Q.itensColidem('A086', 'docs/A086.md'), false, 'ficha não é arquivo');
assert.strictEqual(Q.itensColidem('', 'lib/a.js'), false, 'vazio não colide com nada');
assert.deepStrictEqual(Q.fichasDoTitulo('PR #1500 — Toolbox 2.1.34 (Codex A324 + A325): x; R08 e a324'), ['A324', 'A325', 'R08'], 'as fichas do título (o #1500 não é ficha)');
assert.deepStrictEqual([Q.repoDe('mover'), Q.repoDe('https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING.git'), Q.repoDe('outro')], ['mover', 'devolucoes', null]);

/* ═══ B ═══ */
const corpo = Q.corpoDoRegistro({ repo: 'mover', conversa: '9 - Bling @claude Checkout', branch: 'wms-x', oQue: 'A guardar:\n pesquisa @codex', itens: ['./lib/a.js', 'a150', '', 'lib/checkout/'] });
assert.ok(corpo.startsWith(Q.MARCA + '\n') && !corpo.includes('@'), 'a marca, e nenhum "@": ' + corpo);
const lido = Q.lerRegistro({ number: 7, body: corpo, created_at: '2026-12-23T10:00:00Z', updated_at: '2026-12-23T11:00:00Z', html_url: 'u' });
assert.deepStrictEqual(lido, { numero: 7, repo: 'mover', conversa: '9 - Bling (a)claude Checkout', branch: 'wms-x', oQue: 'A guardar: pesquisa (a)codex', itens: ['lib/a.js', 'A150', 'lib/checkout/'], desde: '2026-12-23T10:00:00Z', mexido: '2026-12-23T11:00:00Z', url: 'u' }, 'o que se grava é o que se relê');
assert.ok(Q.corpoDoRegistro({ repo: 'mover', oQue: 'x', itens: ['a.js'], mesmoAssim: 'seção nova' }).includes('\nmesmo assim: seção nova\nitens:\n- a.js\n'), 'o motivo do "mesmo assim" fica escrito');
assert.deepStrictEqual(Q.lerRegistro({ number: 8, body: Q.corpoDoRegistro({ repo: 'mover', oQue: 'x', itens: ['a.js'], mesmoAssim: 'm' }) }).itens, ['a.js'], 'e não vira item');
assert.strictEqual(Q.lerRegistro({ number: 1, body: 'uma issue qualquer\nrepo: mover\nitens:\n- lib/a.js' }), null, 'sem a marca: não é registro');
assert.strictEqual(Q.lerRegistro({ number: 1, body: Q.MARCA + '\nrepo: inventado\nitens:\n- a.js' }), null, 'repositório que não existe: não é registro');
assert.strictEqual(Q.lerRegistro(null), null);

/* ═══ C ═══ */
const AGORA = Date.parse('2026-12-23T12:00:00Z');
const reg = (n, repo, itens, mexido, extra) => ({ number: n, body: Q.corpoDoRegistro(Object.assign({ repo, conversa: 'conversa ' + n, oQue: 'trabalho ' + n, itens }, extra || {})), created_at: mexido, updated_at: mexido });
const dados = () => ({
  issues: [reg(10, 'mover', ['lib/checkout/painel/guardar.html', 'A150'], '2026-12-23T11:00:00Z', { branch: 'minha' }), reg(11, 'mover', ['lib/galpao-planta.js'], '2026-12-22T20:00:00Z'),
    reg(12, 'devolucoes', ['server.js'], '2026-12-23T11:30:00Z'), { number: 13, body: 'não é do quadro' }],
  repos: {
    mover: { abertos: [{ number: 1499, title: 'PR #1499 — Notas da Magalu (auditoria A090)', head: { ref: 'audit-a090' }, arquivos: ['magalu-oauth/index.js'], updated_at: '2026-12-23T11:00:00Z' },
      { number: 1502, title: 'docs', head: { ref: 'docs-x' }, draft: true }],
    fechados: [{ number: 1491, title: 'ML Full (auditoria A086)', merged_at: '2026-12-23T02:00:00Z' }, { number: 1300, title: 'velho R08', merged_at: '2026-12-20T02:00:00Z' }, { number: 1290, title: 'fechado sem merge A999', merged_at: null }] },
    devolucoes: { abertos: [], fechados: [] } },
  falhas: ['shopee'] });
const q = Q.montarQuadro(dados(), AGORA);
assert.deepStrictEqual(q.registros.map((r) => [r.numero, r.repo, r.parado, r.horas]), [[10, 'mover', false, 1], [11, 'mover', true, 16], [12, 'devolucoes', false, 0]], 'os registros, o de 16 h parado; a issue que não é do quadro fora');
assert.deepStrictEqual(q.prs.map((p) => [p.numero, p.itens, p.arquivosLidos, p.rascunho]), [[1499, ['magalu-oauth/index.js', 'A090'], true, false], [1502, [], false, true]], 'os PRs abertos: arquivos + ficha do título; o sem arquivos lidos');
assert.deepStrictEqual(q.entraram.map((p) => [p.numero, p.recente, p.fichas]), [[1491, true, ['A086']], [1300, false, ['R08']]], 'o que entrou (o fechado sem merge não): o de 3 dias não é "recente" mas a ficha vale');
assert.deepStrictEqual(q.falhas, ['shopee']);
const txt = Q.textoDoQuadro(q);
assert.ok(txt.includes('#11 [mover] trabalho 11 — conversa 11') && txt.includes('⏳ PARADO há 16 h') && txt.includes('[mover] #1502 (rascunho) docs\n      os arquivos não deram pra ler') && txt.includes('ENTRARAM NAS ÚLTIMAS 24 h: 1\n') && !txt.includes('#1300') && txt.includes('os PRs de shopee'), txt);

/* ═══ D ═══ */
const col = (repo, itens, meu) => Q.colisoes(q, repo, itens, meu).map((c) => [c.tipo, c.numero, c.em, !!c.incerto, !!c.parado]);
assert.deepStrictEqual(col('mover', ['lib/checkout/painel/guardar.html']), [['registro', 10, ['lib/checkout/painel/guardar.html'], false, false], ['pr', 1502, [], true, false]], 'o arquivo que outra conversa pegou; e o PR sem arquivos lidos: não se sabe');
assert.deepStrictEqual(col('mover', ['lib/checkout/']), [['registro', 10, ['lib/checkout/'], false, false], ['pr', 1502, [], true, false]], 'a pasta pega o arquivo de dentro');
assert.deepStrictEqual(col('mover', ['lib/galpao-planta.js'])[0], ['registro', 11, ['lib/galpao-planta.js'], false, true], 'o registro parado continua valendo, e é dito parado');
assert.deepStrictEqual(col('mover', ['A090']), [['pr', 1499, ['A090'], false, false]], 'a ficha do título do PR aberto (só fichas: o PR sem arquivos não entra)');
assert.deepStrictEqual(col('mover', ['A086', 'R08', 'a150']), [['registro', 10, ['A150'], false, false], ['entrou', 1491, ['A086'], false, false], ['entrou', 1300, ['R08'], false, false]], 'a ficha registrada e as que JÁ ENTRARAM (mesmo há mais de 24 h)');
assert.deepStrictEqual(col('mover', ['A151', 'A999']), [], 'ficha livre; a do PR fechado sem merge não entrou');
assert.deepStrictEqual(col('devolucoes', ['lib/checkout/painel/guardar.html', 'A090', 'A086']), [], 'outro repositório: não colide');
assert.deepStrictEqual(col('devolucoes', ['server.js']), [['registro', 12, ['server.js'], false, false]]);
assert.deepStrictEqual(col('mover', ['lib/checkout/painel/guardar.html', 'magalu-oauth/index.js'], { branch: 'minha' }), [['pr', 1499, ['magalu-oauth/index.js'], false, false], ['pr', 1502, [], true, false]], 'não colido com o MEU registro (a minha branch)');
assert.deepStrictEqual(col('mover', ['magalu-oauth/index.js'], { branch: 'audit-a090' }), [['pr', 1502, [], true, false]], 'nem com o MEU PR');
assert.deepStrictEqual(col('mover', ['lib/galpao-planta.js'], { registro: 11 }).filter((c) => c[0] === 'registro'), [], 'nem com o meu registro pelo número');
const tc = Q.textoDasColisoes(Q.colisoes(q, 'mover', ['lib/galpao-planta.js', 'A086']));
assert.ok(tc.includes('✋ registro #11') && tc.includes('parado há 16 h: pergunte ao dono') && tc.includes('✅ JÁ ENTROU no PR #1491') && tc.includes('❓ PR #1502'), tc);
/* os argumentos da linha de comando */
assert.deepStrictEqual(Q.argumentos(['--o-que', 'fazer x', 'lib/a.js', '--mesmo-assim', 'seção nova', 'A150', '--branch']), { _: ['lib/a.js', 'A150'], 'o-que': 'fazer x', 'mesmo-assim': 'seção nova', branch: true });
console.log('ok — o quadro das conversas: o que colide, o registro que se relê, o parado, o PR aberto, a ficha que já entrou, e não colido comigo');
