'use strict';
/* A PLANTA MUDADA PELO PAINEL (02/12/2026). O dono, depois de três mudanças na planta no mesmo dia: "depois tinha q ver uma
   forma de eu conseguir editar isso já lá dentro do painel não? menos trabalho pra vc, mais autonomia aqui pra mim".
   A. lib/galpao-planta-ajustes: sem arquivo = nenhum ajuste; arquivo ilegível ou com número fora da faixa = ERRO (nunca
      "sem ajustes"); gravar troca o arquivo inteiro de uma vez
   B. lib/galpao-planta › mudar: editar as medidas (o que sai e o que entra), voltar à planta medida apaga o ajuste, igual não
      grava, prédio novo no fim do lado (número seguinte, a estrutura da rua), editar o novo, tirar só o novo e só o último;
      os ajustes ilegíveis travam o salvar (409) sem tocar no arquivo; disco que falha = 500 e nada muda
   C. a rota: só o admin muda (a mesma regra do ✅ Aprovar), o estoquista recebe 403, sem a regra ninguém muda; a planta da
      tela leva o aviso e a última mudança
   D. o desenho: cada prédio da planta tem UM rótulo marcado (data-rotulo) e o texto dele bate com a planta medida; o
      rotuloHtml reescreve os níveis e os paletes em todos os formatos do desenho, e o novosHtml lista os acrescentados */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'planta-mudar-'));
process.env.GALPAO_PLANTA_FILE = path.join(dir, 'ajustes.json');
const A = require('../lib/galpao-planta-ajustes');
const P = require('../lib/galpao-planta');
const M = require('../lib/checkout/painel/mapa-galpao');
const ARQ = process.env.GALPAO_PLANTA_FILE;
const base = JSON.stringify(P.ruas());
const limpar = () => { try { fs.unlinkSync(ARQ); } catch (e) { /* já não tinha */ } P.recarregar(); };
const T0 = Date.UTC(2026, 11, 2, 20, 0, 0);

(async () => {
  /* ═══ A ═══ */
  limpar();
  assert.deepStrictEqual(A.ler(), { ok: true, ajustes: { predios: {}, novos: {}, defeito: {}, defeitoPos: {}, chapas: {}, marcos: {}, pesos: {}, historico: [] } }, 'sem arquivo: nenhum ajuste');
  for (const [txt, re] of [['{', /ilegível/], ['[]', /formato desconhecido/], ['{"predios":[]}', /formato desconhecido/],
    ['{"predios":{"B-04":{"niveis":0,"aptos":2}}}', /medida inválida: B-04/], ['{"predios":{"B-04":{"niveis":13,"aptos":2}}}', /medida inválida/],
    ['{"predios":{"B-04":{"niveis":5,"aptos":5}}}', /medida inválida/], ['{"predios":{"B-04":{"niveis":"5","aptos":2}}}', /medida inválida/],
    ['{"predios":{"b4":{"niveis":5,"aptos":2}}}', /medida inválida: b4/], ['{"novos":{"B:meio":[]}}', /lado de rua inválido/],
    ['{"novos":{"B:impar":[{"niveis":5}]}}', /prédio novo com medida inválida/]]) {
    fs.writeFileSync(ARQ, txt);
    const r = A.ler();
    assert.ok(r.ok === false && re.test(r.erro), txt + ' → ' + JSON.stringify(r));
  }
  fs.writeFileSync(ARQ, JSON.stringify({ predios: { 'B-04': { niveis: 5, aptos: 2, lixo: 1 } }, novos: { 'B:impar': [{ niveis: 4, aptos: 2 }] }, historico: [1, { a: 1 }] }));
  assert.deepStrictEqual(A.ler(), { ok: true, ajustes: { predios: { 'B-04': { niveis: 5, aptos: 2 } }, novos: { 'B:impar': [{ niveis: 4, aptos: 2 }] }, defeito: {}, defeitoPos: {}, chapas: {}, marcos: {}, pesos: {}, historico: [{ a: 1 }] } }, 'só os números; histórico só com objetos');
  assert.deepStrictEqual(A.gravar({ predios: {}, novos: {}, historico: new Array(A.MAX_HIST + 5).fill({ x: 1 }) }), { ok: true });
  assert.strictEqual(JSON.parse(fs.readFileSync(ARQ, 'utf8')).historico.length, A.MAX_HIST, 'o histórico guarda os últimos');
  assert.deepStrictEqual(fs.readdirSync(dir), ['ajustes.json'], 'sem arquivo de passagem sobrando');

  /* ═══ B ═══ */
  limpar();
  assert.strictEqual(JSON.stringify(P.ruas()), base, 'sem ajuste: a planta medida');
  let r = P.mudar({ acao: 'editar', codigo: 'b-4', niveis: 5, aptos: 2 }, 'chefe', T0);
  assert.deepStrictEqual([r.ok, r.acao, r.codigo, r.saiu, r.entrou, r.predio.niveis, r.predio.mudado], [true, 'editar', 'B-04', ['B-04-06-01', 'B-04-06-02'], [], 5, true]);
  assert.deepStrictEqual(P.predio('B-04'), { codigo: 'B-04', rua: 'B', predio: 4, lado: 'par', tipo: 'palete', niveis: 5, aptos: 2, posicoes: 10, mudado: true }, 'quem lê a planta já vê');
  assert.deepStrictEqual(P.enderecosDosCodigos(['B-04-06-01']).erro, 'B-04-06-01 não existe: o prédio B-04 tem 5 níveis e 2 apartamentos por nível', 'a impressão também');
  assert.strictEqual(P.totais().porRua.B, JSON.parse(base).find((x) => x.rua === 'B').posicoes - 2);
  r = P.mudar({ acao: 'editar', codigo: 'B-04', niveis: 6, aptos: 1 }, 'chefe', T0 + 1000);
  assert.deepStrictEqual([r.saiu, r.entrou], [['B-04-01-02', 'B-04-02-02', 'B-04-03-02', 'B-04-04-02', 'B-04-05-02'], ['B-04-06-01']]);
  assert.deepStrictEqual(P.mudar({ acao: 'editar', codigo: 'B-04', niveis: 6, aptos: 1 }, 'chefe', T0), { ok: true, acao: 'editar', igual: true, codigo: 'B-04', predio: P.predio('B-04'), saiu: [], entrou: [] }, 'igual: nada a gravar');
  assert.strictEqual(A.ler().ajustes.historico.length, 2, 'o "igual" não entra no histórico');
  r = P.mudar({ acao: 'editar', codigo: 'B-04', niveis: 6, aptos: 2 }, 'chefe', T0);
  assert.ok(r.ok && !('mudado' in P.predio('B-04')) && !('B-04' in A.ler().ajustes.predios), 'voltou à planta medida: o ajuste some');
  assert.strictEqual(JSON.stringify(P.ruas()), base);
  for (const [o, re] of [[{ acao: 'apagar' }, /editar, novo, tirar, defeito, chapa, marco ou peso/], [null, /editar, novo, tirar, defeito, chapa, marco ou peso/], [{ acao: 'editar', codigo: 'Z-01', niveis: 3, aptos: 2 }, /Z-01 não está na planta/],
    [{ acao: 'editar', codigo: 'B-04', niveis: 0, aptos: 2 }, /níveis de 1 a 12/], [{ acao: 'editar', codigo: 'B-04', niveis: 13, aptos: 2 }, /níveis de 1 a 12/],
    [{ acao: 'editar', codigo: 'B-04', niveis: 3, aptos: 5 }, /paletes por nível de 1 a 4/], [{ acao: 'editar', codigo: 'B-04', niveis: 2.5, aptos: 2 }, /níveis de 1 a 12/],
    [{ acao: 'novo', rua: 'Z', lado: 'impar', niveis: 3, aptos: 2 }, /rua Z não está na planta/], [{ acao: 'novo', rua: 'B', lado: 'meio', niveis: 3, aptos: 2 }, /ímpar ou par/]]) {
    const x = P.mudar(o, 'chefe', T0);
    assert.ok(x.ok === false && x.status === 400 && re.test(x.erro), JSON.stringify(o) + ' → ' + JSON.stringify(x));
  }
  /* prédio novo: o número seguinte do lado, a estrutura da rua; o F (lado par vazio) começa no 02 */
  const ultimoImparB = JSON.parse(base).find((x) => x.rua === 'B').impar.slice(-1)[0].predio;
  r = P.mudar({ acao: 'novo', rua: 'b', lado: 'impar', niveis: 4, aptos: 2 }, 'chefe', T0);
  const novoB = 'B-' + String(ultimoImparB + 2).padStart(2, '0');
  assert.deepStrictEqual([r.codigo, r.predio.novo, r.predio.tipo, r.saiu, r.entrou.length], [novoB, true, 'palete', [], 8]);
  r = P.mudar({ acao: 'novo', rua: 'F', lado: 'par', niveis: 3, aptos: 1 }, 'chefe', T0);
  assert.deepStrictEqual([r.codigo, r.entrou], ['F-02', ['F-02-01-01', 'F-02-02-01', 'F-02-03-01']]);
  r = P.mudar({ acao: 'novo', rua: 'G', lado: 'par', niveis: 3, aptos: 1 }, 'chefe', T0);
  assert.strictEqual(r.predio.tipo, 'estante', 'a estrutura é a da rua');
  /* o prédio com estrutura própria (02/12: o D-22, estante na rua D de porta-palete): mudado pelo painel, continua estante —
     as posições dele seguem sendo de bandeja; e o acrescentado depois dele, no fim do lado, é da estrutura da rua */
  r = P.mudar({ acao: 'editar', codigo: 'D-22', niveis: 5, aptos: 1 }, 'chefe', T0);
  assert.deepStrictEqual([r.ok, r.predio.tipo, r.predio.niveis, r.saiu, P.enderecosDosPredios(['D-22']).enderecos.map((e) => e.tipo + ':' + e.codigo)],
    [true, 'estante', 5, ['D-22-06-01'], ['estante:D-22-01-01', 'estante:D-22-02-01', 'estante:D-22-03-01', 'estante:D-22-04-01', 'estante:D-22-05-01']]);
  r = P.mudar({ acao: 'novo', rua: 'D', lado: 'par', niveis: 3, aptos: 2 }, 'chefe', T0);
  assert.deepStrictEqual([r.codigo, r.predio.tipo, P.predio('D-22').tipo], ['D-24', 'palete', 'estante']);
  assert.ok(P.mudar({ acao: 'tirar', codigo: 'D-24' }, 'chefe', T0).ok && P.mudar({ acao: 'editar', codigo: 'D-22', niveis: 6, aptos: 1 }, 'chefe', T0).ok && !('D-22' in A.ler().ajustes.predios), 'voltou ao medido');
  /* editar o novo mexe na lista dos novos (não vira ajuste de prédio medido) */
  r = P.mudar({ acao: 'editar', codigo: 'F-02', niveis: 5, aptos: 2 }, 'chefe', T0);
  assert.deepStrictEqual([r.ok, A.ler().ajustes.novos['F:par'], 'F-02' in A.ler().ajustes.predios], [true, [{ niveis: 5, aptos: 2 }], false]);
  /* tirar: só o novo, só o último do lado */
  r = P.mudar({ acao: 'novo', rua: 'F', lado: 'par', niveis: 2, aptos: 2 }, 'chefe', T0);
  assert.strictEqual(r.codigo, 'F-04');
  assert.ok(/só sai o ÚLTIMO prédio do lado \(F-04\)/.test(P.mudar({ acao: 'tirar', codigo: 'F-02' }, 'chefe', T0).erro), 'o do meio não sai');
  assert.ok(/da planta medida/.test(P.mudar({ acao: 'tirar', codigo: 'B-01' }, 'chefe', T0).erro), 'o medido não sai pelo painel');
  r = P.mudar({ acao: 'tirar', codigo: 'F-04' }, 'chefe', T0);
  assert.deepStrictEqual([r.ok, r.predio, r.saiu.length, P.predio('F-04')], [true, null, 4, null]);
  r = P.mudar({ acao: 'tirar', codigo: 'F-02' }, 'chefe', T0);
  assert.ok(r.ok && !('F:par' in A.ler().ajustes.novos), 'o último que sai leva a lista do lado');
  assert.deepStrictEqual(A.ler().ajustes.historico.slice(-1)[0], { em: new Date(T0).toISOString(), por: 'chefe', acao: 'tirar', codigo: 'F-02', de: { niveis: 5, aptos: 2 }, para: null });
  /* ajustes ilegíveis: 409, e o arquivo fica como estava (gravar por cima apagaria o que o dono mudou) */
  fs.writeFileSync(ARQ, '{"predios":{"B-04":{"niveis":99,"aptos":2}}}'); P.recarregar();
  assert.deepStrictEqual(P.ajustesInfo().erro, 'a planta mudada pelo painel tem um prédio com medida inválida: B-04');
  assert.strictEqual(JSON.stringify(P.ruas()), base, 'ilegível: a planta medida (com o aviso)');
  r = P.mudar({ acao: 'editar', codigo: 'A-02', niveis: 3, aptos: 2 }, 'chefe', T0);
  assert.ok(r.ok === false && r.status === 409 && /nada foi mudado/.test(r.erro));
  assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), '{"predios":{"B-04":{"niveis":99,"aptos":2}}}', 'o arquivo não foi tocado');
  /* o disco que falha na hora de gravar: 500, nada muda (nem fica arquivo de passagem) */
  limpar();
  { const troca = fs.renameSync; fs.renameSync = () => { throw new Error('disco cheio'); };
    try { r = P.mudar({ acao: 'editar', codigo: 'A-02', niveis: 3, aptos: 2 }, 'chefe', T0); } finally { fs.renameSync = troca; } }
  assert.deepStrictEqual([r.ok, r.status, r.erro], [false, 500, 'não deu pra gravar a planta (disco cheio) — nada foi mudado']);
  assert.ok(P.predio('A-02').niveis !== 3 && !fs.existsSync(ARQ) && fs.readdirSync(dir).length === 0, 'nada mudou');
  /* a pasta do arquivo que nem dá pra ler (outro erro que não "não existe"): trava o salvar, como o ilegível */
  { const de = process.env.GALPAO_PLANTA_FILE; fs.writeFileSync(path.join(dir, 'nao-e-pasta'), 'x');
    process.env.GALPAO_PLANTA_FILE = path.join(dir, 'nao-e-pasta', 'ajustes.json'); P.recarregar();
    r = P.mudar({ acao: 'editar', codigo: 'A-02', niveis: 3, aptos: 2 }, 'chefe', T0);
    process.env.GALPAO_PLANTA_FILE = de; fs.unlinkSync(path.join(dir, 'nao-e-pasta')); limpar();
    assert.ok(r.ok === false && r.status === 409 && /não deu pra ler/.test(r.erro), JSON.stringify(r)); }

  /* ═══ C ═══ a rota */
  const rotas = require('../lib/checkout/rotas-enderecos');
  const rodar = async (souAdmin, metodo, caminho, corpo, comSessao) => {
    let saida = null;
    const h = rotas.criar(Object.assign({ prefixo: '/x', marca: { LOGO: 'l', PREFIXO: '/x', NOME: 'n' }, agora: () => T0,
      json: (res, st, obj) => { saida = { st, obj }; }, readBody: async () => corpo, validarSessao: () => (comSessao === false ? null : { nome: 'quem' }) }, souAdmin === undefined ? {} : { souAdmin }));
    await h({ headers: {} }, {}, new URL('http://h' + caminho), metodo);
    return saida;
  };
  let s = await rodar((n) => n === 'quem', 'POST', '/x/enderecos-planta-mudar', { acao: 'editar', codigo: 'A-02', niveis: 4, aptos: 2 });
  assert.deepStrictEqual([s.st, s.obj.ok, s.obj.codigo, P.predio('A-02').niveis], [200, true, 'A-02', 4], 'admin muda');
  assert.strictEqual(A.ler().ajustes.historico.slice(-1)[0].por, 'quem', 'quem mudou é o da sessão');
  for (const [adm, nome] of [[() => false, 'estoquista'], [undefined, 'sem a regra'], [() => 'sim', 'regra que não diz true']]) {
    s = await rodar(adm, 'POST', '/x/enderecos-planta-mudar', { acao: 'editar', codigo: 'A-02', niveis: 2, aptos: 2 });
    assert.deepStrictEqual([s.st, s.obj, P.predio('A-02').niveis], [403, { ok: false, erro: 'só o admin muda a planta do galpão' }, 4], nome);
  }
  s = await rodar(() => true, 'POST', '/x/enderecos-planta-mudar', { acao: 'editar', codigo: 'A-02', niveis: 40, aptos: 2 });
  assert.strictEqual(s.st, 400);
  s = await rodar(() => true, 'POST', '/x/enderecos-planta-mudar', {}, false);
  assert.strictEqual(s.st, 401, 'sem sessão');
  s = await rodar(() => false, 'GET', '/x/enderecos-planta');
  assert.deepStrictEqual([s.st, s.obj.ajustes.erro, s.obj.ajustes.ultima.codigo, s.obj.ruas.find((x) => x.rua === 'A').par[0].niveis], [200, null, 'A-02', 4], 'a planta da tela leva a última mudança');
  limpar();

  /* ═══ D ═══ o desenho */
  const desenho = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'planta-galpao.html'), 'utf8');
  const rotulos = [...desenho.matchAll(/ data-rotulo="([^"]+)">(.*)<\/div>$/gm)];
  const todos = P.ruas().flatMap((x) => x.impar.concat(x.par));
  assert.deepStrictEqual(rotulos.map((m) => m[1]).sort(), todos.map((p) => p.codigo).sort(), 'um rótulo por prédio da planta');
  for (const m of rotulos) assert.strictEqual(M.rotuloHtml(m[2], P.predio(m[1])), m[2], m[1] + ': o rótulo do desenho já é o da planta medida');
  const casos = [
    ['<span><b>B-04</b><br>6 níveis</span>', { niveis: 5, aptos: 2, tipo: 'palete' }, '<span><b>B-04</b><br>5 níveis</span>'],
    ['<span><b>B-04</b><br>6 níveis</span>', { niveis: 1, aptos: 2, tipo: 'palete' }, '<span><b>B-04</b><br>1 nível</span>'],
    ['<span><b>B-01</b><br>5 níveis<br>1 palete</span>', { niveis: 5, aptos: 2, tipo: 'palete' }, '<span><b>B-01</b><br>5 níveis</span>'],
    ['<span><b>B-03</b><br>5 níveis</span>', { niveis: 5, aptos: 1, tipo: 'palete' }, '<span><b>B-03</b><br>5 níveis<br>1 palete</span>'],
    ['<span><b>J-02</b><br>3<br>níveis<br>1<br>palete</span>', { niveis: 4, aptos: 3, tipo: 'palete' }, '<span><b>J-02</b><br>4<br>níveis<br>3<br>paletes</span>'],
    ['<span>PP<br><span style="font-size: 11px">6<br>níveis</span></span>', { niveis: 5, aptos: 1, tipo: 'palete' }, '<span>PP<br><span style="font-size: 11px">5<br>níveis<br>1<br>palete</span></span>'],
    ['<span><b>L-10</b><br>4 nív</span>', { niveis: 6, aptos: 2, tipo: 'estante' }, '<span><b>L-10</b><br>6 nív<br>2 lugares</span>'],
    ['<span><b>L-10</b><br>4 nív<br>2 lugares</span>', { niveis: 4, aptos: 1, tipo: 'estante' }, '<span><b>L-10</b><br>4 nív</span>'],
    ['<span><b>X-01</b></span>', { niveis: 4, aptos: 1, tipo: 'estante' }, '<span><b>X-01</b></span>'],
  ];
  for (const [de2, p, para] of casos) {
    assert.strictEqual(M.rotuloHtml(de2, p), para, de2);
    assert.strictEqual(M.rotuloHtml(para, p), para, 'de novo, igual: ' + para);
  }
  /* rotular: no elemento da tela, só os rótulos que mudam */
  const els = [{ attr: 'B-04', innerHTML: '<span><b>B-04</b><br>6 níveis</span>' }, { attr: 'A-02', innerHTML: '<span><b>A-02</b><br>6 níveis</span>' }, { attr: 'Q-01', innerHTML: 'x 3 níveis' }]
    .map((e) => Object.assign(e, { getAttribute: () => e.attr }));
  const raizEl = { querySelectorAll: (sel) => (sel === '[data-rotulo]' ? els : []) };
  const ruasMudadas = JSON.parse(base); ruasMudadas.find((x) => x.rua === 'B').par.find((p) => p.codigo === 'B-04').niveis = 5;
  assert.strictEqual(M.rotular(raizEl, ruasMudadas), 1);
  assert.deepStrictEqual(els.map((e) => e.innerHTML), ['<span><b>B-04</b><br>5 níveis</span>', '<span><b>A-02</b><br>6 níveis</span>', 'x 3 níveis'], 'prédio fora da planta fica como está');
  assert.deepStrictEqual([M.rotular(null, ruasMudadas), M.rotular({}, ruasMudadas)], [0, 0], 'sem desenho: nada');
  /* os acrescentados: uma fila de botões com o data-predio (o desenho não tem) */
  assert.strictEqual(M.novosHtml(JSON.parse(base), []), '', 'nenhum acrescentado: nada');
  const comNovos = JSON.parse(base);
  comNovos.find((x) => x.rua === 'B').impar.push({ codigo: 'B-21', tipo: 'palete', niveis: 4, aptos: 2, novo: true });
  comNovos.find((x) => x.rua === 'G').par.push({ codigo: 'G-10', tipo: 'estante', niveis: 3, aptos: 2, novo: true });
  assert.strictEqual(M.novosHtml(comNovos, ['G-10']), '<div class="pl-novos"><span>Prédios acrescentados pelo painel (ainda fora do desenho):</span>' +
    '<button type="button" class="pl-novo" data-predio="B-21" aria-pressed="false"><b>B-21</b> 4 nív</button>' +
    '<button type="button" class="pl-novo" data-predio="G-10" aria-pressed="true"><b>G-10</b> 3 nív · 2 lug</button></div>');

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('✓ teste-galpao-planta-mudar: o admin muda a planta pelo painel (medidas, prédio novo no fim, tirar o acrescentado) — o resto lê na hora, ajuste ilegível trava o salvar, o desenho reescreve os rótulos');
})().catch((e) => { console.error(e); process.exit(1); });
