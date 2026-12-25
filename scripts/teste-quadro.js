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
/* (Codex #1505, 4ª) o caminho num jeito só — e a pasta sem barra é pasta, não ficha */
for (const jeito of ['lib/./galpao-planta.js', 'lib/checkout/../galpao-planta.js', 'lib//galpao-planta.js', './lib/galpao-planta.js', 'lib\\galpao-planta.js', ' lib/galpao-planta.js '])
  assert.deepStrictEqual([Q.normalizar(jeito), Q.itensColidem(jeito, 'lib/galpao-planta.js')], ['lib/galpao-planta.js', true], jeito);
assert.deepStrictEqual([Q.normalizar('lib/checkout/./'), Q.normalizar('lib//checkout//'), Q.normalizar('../fora/a.js'), Q.normalizar('./'), Q.normalizar('a/..')], ['lib/checkout/', 'lib/checkout/', '../fora/a.js', '', ''], 'a barra do fim fica; o que sai do repositório fica como veio; o que dá em nada é nada');
assert.deepStrictEqual([Q.ehFicha('A086'), Q.ehFicha('r08'), Q.ehFicha('D16'), Q.ehFicha('docs'), Q.ehFicha('Makefile'), Q.ehFicha('lib/a.js'), Q.ehFicha('A086.md')], [true, true, true, false, false, false, false]);
assert.strictEqual(Q.itensColidem('docs', 'docs/NORTE.md'), true, '`docs` sem barra é a pasta docs');
assert.strictEqual(Q.itensColidem('docs', 'docsx/a.md'), false);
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
    mover: { abertos: [{ number: 1499, title: 'PR #1499 — Notas da Magalu (auditoria A090)', head: { ref: 'audit-a090', repo: { full_name: 'dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido' } }, arquivos: ['magalu-oauth/index.js'], updated_at: '2026-12-23T11:00:00Z' },
      { number: 1502, title: 'docs', head: { ref: 'docs-x' }, draft: true }],
    fechados: [{ number: 1491, title: 'ML Full (auditoria A086)', merged_at: '2026-12-23T02:00:00Z' }, { number: 1300, title: 'velho R08', merged_at: '2026-12-21T02:00:00Z' }, { number: 900, title: 'de janeiro A777 (mexido ontem)', merged_at: '2026-01-10T02:00:00Z', updated_at: '2026-12-22T02:00:00Z' }, { number: 1290, title: 'fechado sem merge A999', merged_at: null }] },
    devolucoes: { abertos: [], fechados: [] } },
  falhas: ['shopee'] });
const q = Q.montarQuadro(dados(), AGORA);
assert.deepStrictEqual(q.registros.map((r) => [r.numero, r.repo, r.parado, r.horas]), [[10, 'mover', false, 1], [11, 'mover', true, 16], [12, 'devolucoes', false, 0]], 'os registros, o de 16 h parado; a issue que não é do quadro fora');
assert.deepStrictEqual(q.prs.map((p) => [p.numero, p.itens, p.arquivosLidos, p.rascunho]), [[1499, ['magalu-oauth/index.js', 'A090'], true, false], [1502, [], false, true]], 'os PRs abertos: arquivos + ficha do título; o sem arquivos lidos');
assert.deepStrictEqual(q.entraram.map((p) => [p.numero, p.recente, p.fichas]), [[1491, true, ['A086']], [1300, false, ['R08']]], 'o que entrou (o fechado sem merge não; o de janeiro, mexido ontem, também não — Codex #1505, 3ª): o de 2 dias não é "recente" mas a ficha vale');
assert.deepStrictEqual(Q.colisoes(q, 'mover', ['A777']), [], 'a ficha de um merge de fora dos 3 dias não entra na conta');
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
/* (Codex #1505) o MEU registro é o do NÚMERO — o da mesma branch pode ser de outra conversa, e vale */
assert.deepStrictEqual(col('mover', ['lib/checkout/painel/guardar.html', 'magalu-oauth/index.js'], { branch: 'minha' }), [['registro', 10, ['lib/checkout/painel/guardar.html'], false, false], ['pr', 1499, ['magalu-oauth/index.js'], false, false], ['pr', 1502, [], true, false]], 'a mesma branch NÃO isenta o registro');
assert.deepStrictEqual(col('mover', ['lib/checkout/painel/guardar.html', 'magalu-oauth/index.js'], { branch: 'minha', registro: 10 }), [['pr', 1499, ['magalu-oauth/index.js'], false, false], ['pr', 1502, [], true, false]], 'o número isenta: não colido com o MEU registro');
assert.deepStrictEqual(col('mover', ['magalu-oauth/index.js'], { branch: 'audit-a090' }), [['pr', 1502, [], true, false]], 'com o PR da MINHA branch não colido (é o PR em que estou)');
/* (Codex #1505, 3ª) o PR de um FORK com o mesmo nome de branch não é o meu */
{ const d2 = dados(); d2.repos.mover.abertos.push({ number: 1600, title: 'de fora', head: { ref: 'audit-a090', repo: { full_name: 'outra-pessoa/Mover-Pedidos-Aguardando-x-Atendido' } }, arquivos: ['index.js'] }, { number: 1601, title: 'sem repo', head: { ref: 'audit-a090' }, arquivos: ['index.js'] });
  const c2 = Q.colisoes(Q.montarQuadro(d2, AGORA), 'mover', ['index.js', 'magalu-oauth/index.js'], { branch: 'audit-a090' }).map((c) => c.numero);
  assert.deepStrictEqual(c2, [1502, 1600, 1601], 'o meu (#1499, deste repositório) isento; o do fork e o sem repositório, não'); }
assert.deepStrictEqual(col('mover', ['lib/galpao-planta.js'], { registro: 11 }).filter((c) => c[0] === 'registro'), [], 'nem com o meu registro pelo número');
const tc = Q.textoDasColisoes(Q.colisoes(q, 'mover', ['lib/galpao-planta.js', 'A086']));
assert.ok(tc.includes('✋ registro #11') && tc.includes('parado há 16 h: pergunte ao dono') && tc.includes('✅ JÁ ENTROU no PR #1491') && tc.includes('❓ PR #1502'), tc);
/* (Codex #1505) DOIS PEGARAM JUNTO: vale o registro de número menor, e as duas conversas chegam à mesma resposta */
{ const r = (numero, repo, itens) => ({ numero, repo, itens, oQue: 'x', conversa: 'c' });
  const depois = [r(10, 'mover', ['index.js']), r(20, 'mover', ['index.js']), r(21, 'mover', ['index.js']), r(22, 'devolucoes', ['index.js']), r(23, 'mover', ['outro.js'])];
  const nums = (l) => l.map((x) => x.numero);
  assert.deepStrictEqual(nums(Q.quemPegouAntes(21, [10], depois, 'mover', ['index.js'])), [20], 'eu sou o 21: o 20 pegou junto e antes — perco (o 10 já estava no quadro que eu li: foi sabido)');
  assert.deepStrictEqual(nums(Q.quemPegouAntes(20, [10], depois, 'mover', ['index.js'])), [], 'eu sou o 20: o 21 veio depois — é meu (ele é quem perde)');
  assert.deepStrictEqual(nums(Q.quemPegouAntes(24, [10], depois, 'mover', ['lib/x.js'])), [], 'os de junto que não colidem comigo (outro arquivo, outro repositório): é meu');
  assert.deepStrictEqual(nums(Q.quemPegouAntes(24, [], depois, 'mover', ['index.js'])), [10, 20, 21], 'sem a leitura de antes, todo menor que colide ganha');
  assert.deepStrictEqual(nums(Q.quemPegouAntes(24, [10], depois, 'mover', ['./'.concat('index.js')])), [20, 21]); }
/* (Codex #1505) TODAS AS PÁGINAS: a lista que passa de 100 é lida até o fim; a que não acaba no teto NÃO é dita completa */
{ const pag = (total) => { const pedidos = []; return { pedidos, pedir: (args) => { pedidos.push(args[0]); const pg = Number(args[0].match(/[?&]page=(\d+)/)[1]); const de = (pg - 1) * Q.POR_PAGINA; return Array.from({ length: Math.max(0, Math.min(Q.POR_PAGINA, total - de)) }, (_, k) => 'f' + (de + k)); } }; };
  let f = pag(250);
  const l = Q.ghTodas('repos/x/pulls/1/files', f.pedir);
  assert.deepStrictEqual([l.length, l[0], l[249], f.pedidos], [250, 'f0', 'f249', ['repos/x/pulls/1/files?per_page=100&page=1', 'repos/x/pulls/1/files?per_page=100&page=2', 'repos/x/pulls/1/files?per_page=100&page=3']], 'as 3 páginas');
  f = pag(100); assert.deepStrictEqual([Q.ghTodas('repos/x/pulls?state=open', f.pedir).length, f.pedidos.length, f.pedidos[0]], [100, 2, 'repos/x/pulls?state=open&per_page=100&page=1'], '100 justos: pede a 2ª pra saber que acabou');
  f = pag(7); assert.deepStrictEqual([Q.ghTodas('a', f.pedir).length, f.pedidos.length], [7, 1]);
  assert.throws(() => Q.ghTodas('a', pag(Q.POR_PAGINA * Q.PAGINAS_MAX + 1).pedir), /não deu pra ler até o fim/, 'passou do teto: não é lista completa');
  assert.throws(() => Q.ghTodas('a', () => ({ message: 'Not Found' })), /não é lista/, 'o erro que vem como objeto não vira lista vazia'); }
/* (Codex #1505, 2ª) o arquivo RENOMEADO vale pelos dois nomes; o comum, pelo dele */
assert.deepStrictEqual([Q.caminhosDoArquivo({ filename: 'lib/novo.js', previous_filename: 'lib/velho.js', status: 'renamed' }), Q.caminhosDoArquivo({ filename: 'lib/a.js' }), Q.caminhosDoArquivo(null)], [['lib/novo.js', 'lib/velho.js'], ['lib/a.js'], []]);
/* (Codex #1505, 2ª) OS QUE ENTRARAM: lê até passar do corte — o merge de dentro da janela não se perde num dia de muito PR */
{ const CORTE = Date.parse('2026-12-20T12:00:00Z'), iso = (min) => new Date(Date.parse('2026-12-23T12:00:00Z') - min * 60000).toISOString();
  const fonte = (total, passoMin) => { const pedidos = []; return { pedidos, pedir: (args) => { pedidos.push(args[0]); const pg = Number(args[0].match(/[?&]page=(\d+)/)[1]), de = (pg - 1) * Q.POR_PAGINA; return Array.from({ length: Math.max(0, Math.min(Q.POR_PAGINA, total - de)) }, (_, k) => ({ number: de + k, updated_at: iso((de + k) * passoMin) })); } }; };
  let f = fonte(1000, 20);   /* um PR a cada 20 min: os 3 dias (4.320 min) acabam no 216º */
  let l = Q.lerFechadosAte('repos/x/pulls?state=closed', CORTE, f.pedir);
  assert.deepStrictEqual([l.length, f.pedidos], [300, ['repos/x/pulls?state=closed&per_page=100&page=1', 'repos/x/pulls?state=closed&per_page=100&page=2', 'repos/x/pulls?state=closed&per_page=100&page=3']], 'leu até a página que passa do corte (a 3ª) e parou');
  assert.ok(l.some((x) => x.number === 215) && Date.parse(l[299].updated_at) < CORTE, 'o último de dentro da janela veio');
  f = fonte(41, 1); l = Q.lerFechadosAte('a?b=1', CORTE, f.pedir); assert.deepStrictEqual([l.length, f.pedidos.length], [41, 1], '41 no dia: os 41');
  f = fonte(250, 1); assert.deepStrictEqual([Q.lerFechadosAte('a?b=1', CORTE, f.pedir).length, f.pedidos.length], [250, 3], '250 dentro da janela: as 3 páginas, até acabar');
  assert.throws(() => Q.lerFechadosAte('a?b=1', CORTE, fonte(Q.POR_PAGINA * Q.PAGINAS_MAX + 5, 0).pedir), /até o corte/, 'o teto de páginas sem chegar ao corte: não se sabe o resto');
  assert.throws(() => Q.lerFechadosAte('a?b=1', CORTE, () => ({ message: 'x' })), /não é lista/);
  assert.strictEqual(Q.FICHAS_MS, 72 * 3600000); }
/* ═══ E — auditoria de 25/12/2026, item 23: o que não foi lido é DESCONHECIDO, e o PR × o registro dele ═══ */
{ const vazio = { issues: [], repos: { mover: { abertos: [], fechados: [] } } };
  const t0 = Q.textoDoQuadro(Q.montarQuadro(vazio, AGORA));
  assert.ok(/ainda não entregou\): nada\n/.test(t0) && /pra entrar\): nenhum\n/.test(t0) && /24 h: nada/.test(t0) && !t0.includes('DESCONHECIDO'), 'leu tudo e não há nada: aí sim "nada"');
  /* a leitura DE PRODUÇÃO com o GitHub fora: nenhuma parte vira "nada" */
  const morto = Q.lerTudo(() => { throw new Error('sem rede'); });
  assert.deepStrictEqual([morto.falhas, morto.semAbertos, morto.semFechados], [['registros', 'mover', 'expedicao', 'devolucoes', 'shopee'], ['mover', 'expedicao', 'devolucoes', 'shopee'], ['mover', 'expedicao', 'devolucoes', 'shopee']]);
  const t1 = Q.textoDoQuadro(Q.montarQuadro(morto, AGORA));
  assert.ok(/ainda não entregou\): DESCONHECIDO \(não deu pra ler\)\n/.test(t1) && /pra entrar\): DESCONHECIDO \(não deu pra ler: mover, expedicao, devolucoes, shopee\)/.test(t1) && /24 h: DESCONHECIDO/.test(t1) && !/: (nada|nenhum)\b/.test(t1), t1);
  /* só os FECHADOS de um repositório falham: os abertos dele continuam no quadro, e o que falta é dito */
  const meio = Q.lerTudo((a) => { const u = a[0]; if (u.includes('state=closed') && u.includes('/Mover')) throw new Error('503'); if (u.includes('/files')) return [{ filename: 'lib/a.js' }];
    if (u.includes('/Mover') && u.includes('/pulls?state=open')) return [{ number: 5, title: 't', head: { ref: 'x' } }]; return []; });
  assert.deepStrictEqual([meio.falhas, meio.semAbertos, meio.semFechados, meio.repos.mover.abertos.map((p) => [p.number, p.arquivos])], [['mover'], [], ['mover'], [[5, ['lib/a.js']]]]);
  const t2 = Q.textoDoQuadro(Q.montarQuadro(meio, AGORA));
  assert.ok(/pra entrar\): 1\n/.test(t2) && t2.includes('#5 t') && /24 h: DESCONHECIDO \(não deu pra ler: mover\)/.test(t2), t2);
  /* parte lida, parte não: diz as duas coisas */
  const t3 = Q.textoDoQuadro(Q.montarQuadro(Object.assign(dados(), { semAbertos: ['shopee'] }), AGORA));
  assert.ok(/pra entrar\): 2 lidos; DESCONHECIDO \(não deu pra ler: shopee\)/.test(t3), t3); }
assert.deepStrictEqual(['x\nQuadro: #1768\n', 'Quadro: #10 e #11, #12', '**Quadro:** #7', 'quadro: #9', 'o #55 e o Quadro novo', null].map(Q.registrosDoCorpo), [[1768], [10, 11, 12], [7], [9], [], []]);
{ const d3 = { issues: [reg(20, 'mover', ['lib/a.js', 'docs/', 'A150'], '2026-12-23T11:00:00Z', { branch: 'minha-a' }), reg(21, 'mover', ['lib/b.js'], '2026-12-23T11:00:00Z'), reg(22, 'devolucoes', ['lib/c.js'], '2026-12-23T11:00:00Z')], falhas: [],
    repos: { mover: { fechados: [], abertos: [] } } };
  const pr = (o) => Object.assign({ number: 1, title: 'x', head: { ref: 'b', repo: { full_name: 'dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido' } }, arquivos: [] }, o);
  const conf = (o, falhas) => { d3.repos.mover.abertos = [pr(o)]; d3.falhas = falhas || []; const q3 = Q.montarQuadro(d3, AGORA); return Q.conferirPr(q3, q3.prs[0]); };
  assert.deepStrictEqual(conf({ body: 'Quadro: #20', arquivos: ['lib/a.js', 'docs/MODULOS.md'] }), { situacao: 'ok', registros: [20], soltos: [], fora: [], deOutro: [] }, 'tudo reservado (a pasta cobre o que está dentro)');
  assert.deepStrictEqual(conf({ body: 'Quadro: #20', arquivos: ['lib/a.js', 'lib/b.js', 'lib/c.js'] }), { situacao: 'ok', registros: [20], soltos: [], fora: ['lib/b.js', 'lib/c.js'], deOutro: [{ numero: 21, em: ['lib/b.js'] }] }, 'o que ficou fora, e o que é de outra conversa (a do outro repositório não conta)');
  assert.deepStrictEqual(conf({ head: { ref: 'minha-a', repo: { full_name: 'dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido' } }, arquivos: ['lib/a.js'] }).registros, [20], 'sem o "Quadro:", vale o da mesma branch');
  /* (Codex #1819) o corpo DIZ o registro: o de outra conversa na mesma branch não vem junto. Sem dizer, com dois na branch: ambíguo */
  { const issues = d3.issues, b = { ref: 'junta', repo: { full_name: 'dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido' } };
    d3.issues = [reg(30, 'mover', ['a.js'], '2026-12-23T11:00:00Z', { branch: 'junta' }), reg(31, 'mover', ['b.js'], '2026-12-23T11:00:00Z', { branch: 'junta' })];
    assert.deepStrictEqual(conf({ head: b, body: 'Quadro: #30', arquivos: ['a.js', 'b.js'] }), { situacao: 'ok', registros: [30], soltos: [], fora: ['b.js'], deOutro: [{ numero: 31, em: ['b.js'] }] });
    assert.strictEqual(conf({ head: b, body: 'Quadro: #99', arquivos: ['a.js'] }).situacao, 'registro solto', 'disse um que não está aberto: a branch não responde por ele');
    const amb = conf({ head: b, arquivos: ['a.js', 'b.js'] });
    assert.deepStrictEqual(amb, { situacao: 'ambíguo', registros: [30, 31], soltos: [], fora: [], deOutro: [] });
    assert.ok(/mais de um registro nesta branch \(#30, #31\)/.test(Q.textoDaConferencia(amb)[0]));
    d3.issues = issues; }
  assert.strictEqual(conf({ head: { ref: 'minha-a', repo: { full_name: 'outro/x' } }, arquivos: ['lib/a.js'] }).situacao, 'sem registro', 'a branch de um fork não é a minha');
  assert.deepStrictEqual(conf({ arquivos: ['lib/b.js'] }), { situacao: 'sem registro', registros: [], soltos: [], fora: [], deOutro: [{ numero: 21, em: ['lib/b.js'] }] });
  assert.strictEqual(conf({ body: 'Quadro: #99', arquivos: ['z.js'] }).situacao, 'registro solto');
  { const c = conf({ body: 'Quadro: #20 e #99', arquivos: ['lib/a.js'] });   /* (Codex #1819, 2ª) um aberto e um que não está */
    assert.deepStrictEqual([c.situacao, c.registros, c.soltos, Q.textoDaConferencia(c)], ['ok', [20], [99], ['⚠️ cita registro que não está aberto neste repositório: #99']]);
    assert.deepStrictEqual(Q.textoDaConferencia(conf({ body: 'Quadro: #98, #99', arquivos: ['z.js'] })), ['⚠️ cita registro que não está aberto neste repositório: #98, #99']); }
  assert.strictEqual(conf({ body: 'Quadro: #22', arquivos: ['lib/c.js'] }).situacao, 'registro solto', 'o registro é de outro repositório');
  assert.strictEqual(conf({ body: 'Quadro: #20', arquivos: undefined }).situacao, 'desconhecido', 'os arquivos não vieram: não se diz que bate');
  assert.strictEqual(conf({ body: 'Quadro: #20', arquivos: ['lib/a.js'] }, ['registros']).situacao, 'desconhecido', 'os registros não vieram: não se diz "sem registro"');
  const L = Q.textoDaConferencia(conf({ body: 'Quadro: #20', arquivos: ['lib/b.js', 'z/1.js', 'z/2.js', 'z/3.js', 'z/4.js', 'z/5.js', 'z/6.js'] }));
  assert.deepStrictEqual(L, ['⚠️ fora do registro #20: lib/b.js, z/1.js, z/2.js, z/3.js, z/4.js, z/5.js … +1', '✋ reservado por OUTRO registro (#21): lib/b.js']);
  assert.deepStrictEqual(Q.textoDaConferencia(conf({ body: 'Quadro: #20', arquivos: ['lib/a.js'] })), [], 'bate: nenhuma linha a mais no quadro');
  d3.repos.mover.abertos = [pr({ body: 'Quadro: #20', arquivos: ['lib/b.js'] })]; d3.falhas = [];
  assert.ok(Q.textoDoQuadro(Q.montarQuadro(d3, AGORA)).includes('\n      ✋ reservado por OUTRO registro (#21): lib/b.js'), 'e aparece no quadro, embaixo do PR'); }
/* (Codex #1819) os arquivos de UM PR que não vieram também deixam o quadro incompleto (o `ver` sai com 3) */
{ const ler = (quebra) => Q.incompleto(Q.montarQuadro(Q.lerTudo((a) => { const u = a[0]; if (quebra && quebra.test(u)) throw new Error('503'); if (u.includes('/files')) return [{ filename: 'a.js' }];
    return u.includes('/Mover') && u.includes('/pulls?state=open') ? [{ number: 5, title: 't', head: { ref: 'x' } }] : []; }), AGORA));
  assert.deepStrictEqual([ler(null), ler(/\/files/), ler(/issues/), ler(/state=closed/)], [false, true, true, true]); }
/* os argumentos da linha de comando */
assert.deepStrictEqual(Q.argumentos(['--o-que', 'fazer x', 'lib/a.js', '--mesmo-assim', 'seção nova', 'A150', '--branch']), { _: ['lib/a.js', 'A150'], 'o-que': 'fazer x', 'mesmo-assim': 'seção nova', branch: true });
console.log('ok — o quadro das conversas: o que colide, o registro que se relê, o parado, o PR aberto, a ficha que já entrou, e não colido comigo');
