'use strict';
/* 15/12 — 📏 AS MEDIDAS DO GALPÃO. O dono: "criar uma tela no sistema, q copie exatamente os porta paletes e estantes hoje q ja tem
   cadastrados, e o funcionario clica em algum no mapa, e abre o porta paletes selecionado embaixo onde ele preenche as medidas q
   precisa … em centímetros … Tudo podendo ser editado alterado, bastando clicar em cima informar alguma medida e ok pra salvar".
   Prova, com as peças de produção (arquivos temporários):
     A  o arquivo e as contas (lib/galpao-medidas): o ponto de partida (só o vão e a coluna das ruas A e B — as alturas das
        longarinas da medição de 15/12 NÃO entram: "As medidas da longarina nao estao corretas"); salvar por cima, apagar (também
        o do ponto de partida), tudo ou nada; o que o prédio não tem (o nível que não existe, o chão do porta-palete, a
        profundidade do porta-palete); medida inválida; a altura livre de cada nível e a largura de cada posição (o nível em
        chapa: o vão inteiro); medida que falta fica SEM número (nunca zero); a conta impossível sai pra conferir; o arquivo que
        não lê (o ponto de partida com aviso, salvar recusado sem gravar por cima); o histórico de quem mudou; (Codex #1330) a
        medida ZERO onde não pode (o vão, a coluna, a profundidade da estante, a altura da longarina) sai pra conferir — o chão
        do porta-palete continua em 0
     B  as rotas (lib/checkout/rotas-galpao-medidas): sem sessão 401; qualquer pessoa logada lê e salva (quem mede é a equipe);
        a tela sai inteira (sem marcador sobrando, com o mapa da planta e as peças); o menu do WMS tem a tela
     C  a ligação: a tela entra na conta da versão do WMS e na lista das telas que abrem com a tela de entrar
     D  a tela rodando, no celular (o JS que o navegador roda, num DOM falso): abre na PLANTA; o toque no prédio desenha o
        porta-palete de frente com as medidas NUMERADAS na ordem em que se mede (o dono, 15/12: "Você devia deixar numerado esse
        porta-pallet … ele clica em cima e aí só coloca a medida e bate OK"), o campo do 1º que falta aberto embaixo dele; o OK salva
        só ela e abre a próxima; o "pular"; o "Copiar de" com a confirmação. (Codex #1330) tocar de novo no prédio ou no número
        aberto NÃO apaga o digitado; trocar de número com o digitado pergunta; com o OK andando, a ficha fica parada e o toque em
        outro prédio não troca; não salvou, volta com o digitado
     E  (15/12) o sentido de cada rua, lido do desenho da planta, nas fileiras ("na nossa planta a rua é da direita para a
        esquerda … você tinha que fazer esse mesmo fluxo"); sem o sentido, o mapa de sempre */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-medidas-'));
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
const GM = require('../lib/galpao-medidas');
const P = require('../lib/galpao-planta');
const RM = require('../lib/checkout/rotas-galpao-medidas');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 400)); return r; };
const T = Date.UTC(2026, 11, 15, 15, 0, 0);
const niv = (m, n) => m.niveis_med.find((x) => x.nivel === n);

(async () => {
  /* ═══ A — o arquivo e as contas ═══ */
  assert.strictEqual(GM.ARQUIVO(), path.join(tmp, 'medidas.json'));
  let t = GM.todas();
  assert.ok(t.ok && !t.aviso, 'sem arquivo: nada preenchido pela tela ainda, sem aviso');
  /* todos os prédios da planta têm medida (mesmo vazia) — a tela copia o cadastro */
  const todos = []; P.ruas().forEach((r) => r.impar.concat(r.par).forEach((p) => todos.push(p.codigo)));
  assert.deepStrictEqual(Object.keys(t.medidas).sort(), todos.slice().sort(), 'um por prédio da planta');
  /* o ponto de partida: o vão e a coluna das ruas A e B (15/12) — e nenhuma altura */
  const a02 = t.medidas['A-02'];
  assert.deepStrictEqual([a02.vao, a02.montante, a02.folga, a02.prof, a02.prof_fixa, a02.iniciais.sort(), a02.origem_inicial],
    [229, 8, null, 120, true, ['montante', 'perfil2', 'perfil3', 'perfil4', 'perfil5', 'perfil6', 'vao'], GM.ORIGEM_INICIAL], 'a rua A (a 2ª medição, 15/12): o vão de 2,29 m, a coluna e as longarinas');
  /* (15/12) a altura de cada longarina da rua A, de baixo pra cima: o E1 é a do nível 02 (o 01 é o chão) */
  assert.deepStrictEqual(a02.niveis_med.map((n) => [n.nivel, n.perfil]), [[6, 11.5], [5, 11.5], [4, 11.5], [3, 11], [2, 11], [1, null]], 'A-02: E1 = 11 (nível 02) … E5 = 11,5 (nível 06)');
  assert.deepStrictEqual(t.medidas['A-17'].niveis_med.map((n) => [n.nivel, n.perfil]), [[3, 11], [2, 11], [1, null]]);
  assert.deepStrictEqual(t.medidas['A-09'].niveis_med.map((n) => n.perfil), [11, 11, 11.5, 11.5, null]);
  /* a conta das longarinas de cada prédio da rua A bate com os níveis da planta (uma por nível, menos o chão) — e toda a rua tem */
  { const ra = P.ruas().find((r) => r.rua === 'A'), cods = ra.impar.concat(ra.par).map((p) => p.codigo).sort();
    assert.deepStrictEqual(Object.keys(GM.LONGARINAS_A).sort(), cods, 'todo prédio da rua A, e só eles');
    for (const c of cods) assert.strictEqual(GM.LONGARINAS_A[c].length, P.predio(c).niveis - 1, c + ': uma longarina por nível (menos o chão)'); }
  assert.deepStrictEqual([t.medidas['B-02'].vao, t.medidas['B-04'].vao, t.medidas['B-06'].vao, t.medidas['B-01'].vao, t.medidas['B-03'].vao, t.medidas['B-01'].montante], [232, 232, 230, 120, 230, 9]);
  assert.deepStrictEqual([t.medidas['C-01'].vao, t.medidas['C-01'].montante, t.medidas['C-01'].iniciais], [null, null, []], 'a rua C: nada (não foi medida)');
  assert.ok(t.medidas['B-02'].niveis_med.every((n) => n.perfil === null), 'a rua B: as longarinas não vieram (só o vão e a coluna da 1ª medição)');
  for (const c of todos) {
    const m = t.medidas[c];
    if (m.sala) { assert.deepStrictEqual([m.vao, m.prof, m.folga, m.situacao, m.iniciais, m.niveis_med[0].carga], [null, null, null, 'vazio', [], { largura: null, fundo: null, altura: null, cabe_largura: null, cabe_altura: null }], c + ': a parede do mezanino espera a equipe medir (24/12)'); continue; }
    if (m.avulso) { assert.deepStrictEqual([c, m.folga], ['C-00', 640], 'o avulso é o C-00, com a altura que o Lucas mediu (22/12)'); continue; }   /* (a madeira no chão: scripts/teste-galpao-predio-zero.js) */
    assert.ok(m.niveis_med.every((n) => n.altura === null || n.chao || (m.tipo === 'estante' && n.nivel === 1)) && m.folga === null, c + ': nenhuma altura de longarina veio da medição de 15/12 (o dono: "deixa as alturas das longarinas pra eles preencherem d novo")');
    assert.ok(m.niveis_med.every((n) => n.livre === null), c + ': sem altura, a altura livre fica SEM número (nunca zero)');
    /* (23/12) a bandeja do chão da estante: o topo dela é a altura dela (3,2 cm) — a única "altura" que não se mede com a trena no chão */
    if (m.tipo === 'estante') assert.deepStrictEqual([m.niveis_med.find((n) => n.nivel === 1).altura, m.niveis_med.find((n) => n.nivel === 1).chao], [3.2, false], c + ': a bandeja do chão');
  }
  /* os campos de cada prédio: o porta-palete de 6 níveis — vão, coluna, a longarina e a altura dela do 02 ao 06, a folga; o chão não */
  assert.deepStrictEqual(GM.camposDe(P.predio('A-02')).map((c) => c.campo + (c.nivel || '')), ['vao', 'montante', 'altura2', 'perfil2', 'altura3', 'perfil3', 'altura4', 'perfil4', 'altura5', 'perfil5', 'altura6', 'perfil6', 'folga']);
  /* a estante: a profundidade e a bandeja do 01 — a do chão: só a altura DELA (o perfil), sem "do chão até o topo" (23/12) */
  const est = P.predio('G-01');
  assert.strictEqual(est.tipo, 'estante');
  /* 15/12 — A BANDEJA DA ESTANTE TEM 3,2 CM, em toda estante do galpão (o dono: "aproveita e sobe essa informação pra todas alturas de
     bandejas de estantes no nosso galpão, pq são padrões" … "era 3,2cm a altura das bandejas no galpão das estantes"): a altura de
     cada bandeja do 02 pra cima (a que a tela pede) já começa em 3,2 cm, com o "de onde veio" da estante */
  { const estantes = P.ruas().reduce((l, r) => l.concat(r.impar, r.par), []).filter((x) => x.tipo === 'estante');
    assert.ok(estantes.length >= 10, 'as estantes da planta: ' + estantes.length);
    for (const e of estantes) {
      const v = t.medidas[e.codigo];
      assert.deepStrictEqual(v.niveis_med.map((n) => n.perfil), Array(e.niveis).fill(3.2), e.codigo + ': a bandeja de 3,2 cm em cada nível — a do chão também (23/12, o dono: "a medida da estante teria q tá em 3,2cm do lado direito em roxo")');
      assert.deepStrictEqual([v.iniciais.slice().sort(), v.origem_inicial], [Array.from({ length: e.niveis }, (x, i) => 'perfil' + (i + 1)).sort(), GM.ORIGEM_BANDEJA], e.codigo + ': o ponto de partida, de onde veio');
      assert.strictEqual(v.niveis_med.filter((n) => n.nivel >= 2 && n.altura != null).length, 0, e.codigo + ': as alturas do chão (do 02 pra cima) continuam pra medir');
    } }
  assert.ok(t.medidas['C-01'].niveis_med.every((n) => n.perfil === null), 'o porta-palete fora da rua A: as longarinas não vêm (os 3,2 cm são só da bandeja da estante)');
  assert.deepStrictEqual(GM.camposDe(est).map((c) => c.campo + (c.nivel || '')).slice(0, 6), ['vao', 'montante', 'prof', 'perfil1', 'altura2', 'perfil2'], 'a estante: a bandeja do chão só com a altura dela; do chão até o topo, do 02 pra cima');
  assert.deepStrictEqual([a02.situacao, a02.total, a02.faltam], ['parcial', 13, 6], 'o A-02 já tem 7 de 13 (o vão, a coluna e as 5 longarinas)');
  assert.deepStrictEqual([t.medidas['C-01'].situacao, t.medidas['C-01'].faltam], ['vazio', t.medidas['C-01'].total]);
  /* o chão do porta-palete: nível 01, apoia em 0, sem campo */
  assert.deepStrictEqual([niv(a02, 1).chao, niv(a02, 1).altura], [true, 0]);
  assert.deepStrictEqual(a02.niveis_med.map((n) => n.nivel), [6, 5, 4, 3, 2, 1], 'de cima pra baixo (como o prédio é visto de frente)');
  assert.deepStrictEqual([niv(a02, 3).largura, niv(a02, 3).aptos], [114.5, 2], 'a largura de cada posição: o vão ÷ os paletes do nível');

  /* SALVAR: o A-02 inteiro */
  const mud = [{ campo: 'altura', nivel: 2, valor: '80' }, { campo: 'perfil', nivel: 2, valor: '11' }, { campo: 'altura', nivel: 3, valor: 139 }, { campo: 'perfil', nivel: 3, valor: '11,5' },
    { campo: 'altura', nivel: 4, valor: '206' }, { campo: 'perfil', nivel: 4, valor: '11' }, { campo: 'altura', nivel: 5, valor: '320' }, { campo: 'perfil', nivel: 5, valor: '11' },
    { campo: 'altura', nivel: 6, valor: '427' }, { campo: 'perfil', nivel: 6, valor: '11' }, { campo: 'folga', valor: '180' }];
  let r = ok(GM.salvar({ codigo: 'a-2', mudancas: mud }, 'adriano', T), 'o código como a pessoa digita');
  assert.deepStrictEqual([r.codigo, r.mudou, r.medida.situacao, r.medida.faltam, r.medida.ultima], ['A-02', 10, 'completo', 0, { em: '2026-12-15T15:00:00.000Z', por: 'adriano' }], 'a longarina do 02 igual à do ponto de partida (11) não conta como mudança');
  /* a altura livre: a de cima − a altura dela − esta; a do último: a folga */
  assert.deepStrictEqual(r.medida.niveis_med.map((n) => [n.nivel, n.livre]), [[6, 180], [5, 96], [4, 103], [3, 56], [2, 47.5], [1, 69]]);
  assert.strictEqual(niv(r.medida, 3).perfil, 11.5, 'a vírgula: 11,5');
  /* gravado e relido do disco */
  assert.strictEqual(GM.todas().medidas['A-02'].situacao, 'completo');
  const disco = JSON.parse(fs.readFileSync(GM.ARQUIVO(), 'utf8'));
  assert.deepStrictEqual([disco.predios['A-02'].folga, disco.predios['A-02'].niveis['2'], disco.predios['A-02'].niveis['4'], disco.predios['A-02'].vao, disco.historico.length], [180, { altura: 80 }, { altura: 206, perfil: 11 }, undefined, 10],
    'no arquivo só o que a tela mudou (o vão continua o do ponto de partida)');
  assert.deepStrictEqual(disco.historico[0], { em: '2026-12-15T15:00:00.000Z', por: 'adriano', codigo: 'A-02', campo: 'altura', nivel: 2, de: null, para: 80 });
  /* o mesmo valor de novo: nada muda, nada gravado */
  const antes = fs.readFileSync(GM.ARQUIVO(), 'utf8');
  r = ok(GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'folga', valor: '180' }, { campo: 'vao', valor: '229' }, { campo: 'perfil', nivel: 2, valor: '11' }] }, 'x', T + 1));
  assert.deepStrictEqual([r.mudou, fs.readFileSync(GM.ARQUIVO(), 'utf8') === antes], [0, true], 'igual: nada gravado');
  /* corrigir o do ponto de partida: vale por cima */
  r = ok(GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'vao', valor: '230' }] }, 'lucas', T + 2));
  assert.deepStrictEqual([r.medida.vao, r.medida.iniciais, niv(r.medida, 4).largura], [230, ['montante', 'perfil2'], 115]);
  /* APAGAR (vazio): o do ponto de partida fica apagado por cima (null), e a medida volta a faltar — nunca zero */
  r = ok(GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'montante', valor: '' }, { campo: 'altura', nivel: 4, valor: null }] }, 'lucas', T + 3));
  assert.deepStrictEqual([r.medida.montante, r.medida.iniciais, r.medida.situacao, r.medida.faltam, niv(r.medida, 4).livre, niv(r.medida, 3).livre, niv(r.medida, 4).altura],
    [null, ['perfil2'], 'parcial', 2, null, null, null], 'o apagado não volta pro ponto de partida; as alturas livres que dependiam dele ficam sem número');
  assert.strictEqual(JSON.parse(fs.readFileSync(GM.ARQUIVO(), 'utf8')).predios['A-02'].montante, null, 'o apagado do ponto de partida fica como null no arquivo');
  /* (15/12) apagar a LONGARINA do ponto de partida: fica o null por cima (não volta pra ela); preencher de novo vale */
  r = ok(GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'perfil', nivel: 2, valor: '' }] }, 'lucas', T + 3));
  assert.deepStrictEqual([niv(r.medida, 2).perfil, r.medida.iniciais, JSON.parse(fs.readFileSync(GM.ARQUIVO(), 'utf8')).predios['A-02'].niveis['2'].perfil], [null, [], null], 'a longarina apagada fica apagada');
  r = ok(GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'perfil', nivel: 2, valor: '11' }] }, 'lucas', T + 3));
  assert.strictEqual(niv(r.medida, 2).perfil, 11);
  /* apagar o que só a tela tinha: sai do arquivo */
  ok(GM.salvar({ codigo: 'C-01', mudancas: [{ campo: 'vao', valor: '225' }] }, 'ana', T + 4));
  ok(GM.salvar({ codigo: 'C-01', mudancas: [{ campo: 'vao', valor: '' }] }, 'ana', T + 5));
  assert.ok(!JSON.parse(fs.readFileSync(GM.ARQUIVO(), 'utf8')).predios['C-01'], 'o C-01 sem nada: fora do arquivo');
  assert.strictEqual(GM.todas().medidas['C-01'].situacao, 'vazio');

  /* o que o prédio NÃO tem e a medida inválida: 400, TUDO OU NADA (nada gravado) */
  const fixo = fs.readFileSync(GM.ARQUIVO(), 'utf8');
  for (const [pedido, erro] of [
    [{ codigo: 'Z-99', mudancas: [{ campo: 'vao', valor: 1 }] }, /^o prédio Z-99 não está na planta do galpão$/],
    [{ codigo: 'A-02', mudancas: [] }, /^nenhuma medida pra salvar$/],
    [{ codigo: 'A-02' }, /^nenhuma medida pra salvar$/],
    [{ codigo: 'A-02', mudancas: [{ campo: 'altura', nivel: 7, valor: 500 }] }, /^o A-02 não tem altura da longarina no nível 07$/],
    [{ codigo: 'A-02', mudancas: [{ campo: 'altura', nivel: 1, valor: 0 }] }, /^o A-02 não tem altura da longarina no nível 01$/],   /* (o chão do porta-palete) */
    [{ codigo: 'A-02', mudancas: [{ campo: 'prof', valor: 110 }] }, /^o A-02 não tem a medida "prof"$/],   /* (a profundidade é a do palete) */
    [{ codigo: 'A-02', mudancas: [{ campo: 'peso', valor: 1 }] }, /^o A-02 não tem a medida "peso"$/],
    [{ codigo: 'A-02', mudancas: [{ campo: 'folga', valor: '1,2,3' }] }, /^folga até o ferro: "1,2,3" não é uma medida em centímetros/],
    [{ codigo: 'A-02', mudancas: [{ campo: 'folga', valor: -5 }] }, /não é uma medida em centímetros/],
    [{ codigo: 'A-02', mudancas: [{ campo: 'folga', valor: '6200' }] }, /não é uma medida em centímetros \(de 0 a 1500\)/],
    [{ codigo: 'A-02', mudancas: [{ campo: 'folga', valor: '100' }, { campo: 'altura', nivel: 2, valor: 'oito' }] }, /^altura da longarina do nível 02: "oito"/],
  ]) {
    const x = GM.salvar(pedido, 'x', T + 6);
    assert.ok(!x.ok && x.status === 400 && erro.test(x.erro), JSON.stringify(pedido) + ' → ' + JSON.stringify(x));
  }
  assert.strictEqual(fs.readFileSync(GM.ARQUIVO(), 'utf8'), fixo, 'nada gravado: nem a folga boa que veio junto da medida ruim');
  assert.strictEqual(GM.salvar({ codigo: 'A-02', mudancas: new Array(61).fill({ campo: 'folga', valor: 1 }) }, 'x').erro, 'medidas demais de uma vez');
  /* a medida com mais de uma casa: arredonda pra uma */
  assert.deepStrictEqual([GM.cm('11,46'), GM.cm(' 228 '), GM.cm(''), GM.cm(null), GM.cm('abc'), GM.cm(1501), GM.cm(0)], [11.5, 228, null, null, undefined, undefined, 0]);

  /* A CONTA IMPOSSÍVEL sai pra CONFERIR (nunca escondida): a longarina de cima abaixo da de baixo; o prédio mais alto que o galpão */
  r = ok(GM.salvar({ codigo: 'A-04', mudancas: [{ campo: 'altura', nivel: 2, valor: 139 }, { campo: 'perfil', nivel: 3, valor: 11 }, { campo: 'altura', nivel: 3, valor: 80 }] }, 'x', T + 7));
  assert.deepStrictEqual([r.medida.situacao, niv(r.medida, 2).livre, niv(r.medida, 2).conferir, r.medida.conferir.length], ['conferir', -70, true, 1]);
  assert.ok(/nível 02: a altura livre dá -70 cm/.test(r.medida.conferir[0]), r.medida.conferir[0]);
  r = ok(GM.salvar({ codigo: 'A-17', mudancas: [{ campo: 'altura', nivel: 3, valor: 377 }, { campo: 'folga', valor: 360 }] }, 'x', T + 8));
  assert.deepStrictEqual([r.medida.situacao, /dá 737 cm — o galpão tem no máximo ~670 cm/.test(r.medida.conferir.join(' '))], ['conferir', true], 'a soma que passa do galpão (o caso da medição de 15/12)');

  /* (Codex #1330) A MEDIDA ZERO onde ela não pode ser zero: o prédio NÃO fica verde — sai pra conferir, e a largura de 0 cm fica sem número */
  /* 29/12 — a medida no campo errado (o C-12 e o C-06 de verdade): sai pra conferir, dizendo qual, e a largura não entra na conta */
  { const salvo = fs.readFileSync(GM.ARQUIVO(), 'utf8'), P9 = P.predio('C-12'), nv = (o) => Object.fromEntries(Array.from({ length: P9.niveis - 1 }, (_, k) => [k + 2, Object.assign({ altura: 200 * (k + 1), perfil: 14 }, o)]));
    const v = (o, n) => GM.vista(P9, Object.assign({ vao: 230, montante: 9, folga: 200, niveis: nv(n) }, o));
    assert.deepStrictEqual([v({}).situacao, v({}).conferir, v({}).niveis_med[0].carga.largura > 100], ['completo', [], true], 'a medida boa segue verde');
    const c12 = v({ vao: 9, montante: 202 });
    assert.deepStrictEqual([c12.situacao, c12.conferir, c12.niveis_med.map((n) => [n.largura, n.carga.largura, n.carga.cabe_largura])], ['conferir', ['vão livre de 9 cm — não cabe nem um palete (100 cm) — parece que o vão e a coluna estão trocados', 'coluna de 202 cm — a coluna do galpão tem menos de 10 — parece que o vão e a coluna estão trocados'], Array(P9.niveis).fill([null, null, null])]);
    assert.deepStrictEqual([v({ montante: 229 }).conferir, v({ montante: 229 }).niveis_med[0].largura], [['coluna de 229 cm — a coluna do galpão tem menos de 10: é a medida do vão?'], 115], 'o C-06: o vão está certo e segue na conta');
    assert.deepStrictEqual(v({ vao: 99.5 }).conferir, ['vão livre de 99,5 cm — não cabe nem um palete (100 cm): é a medida da coluna?']);
    assert.deepStrictEqual([v({ vao: 100 }).conferir, v({ montante: 30 }).conferir, v({}, { perfil: 30 }).conferir], [[], [], []], 'no limite: vale');
    assert.ok(/^nível 02: a longarina com 200 cm de altura — a longarina tem uns 14/.test(v({}, { altura: 230, perfil: 200 }).conferir[0]));
    const est = P.ruas().flatMap((r) => r.impar.concat(r.par)).find((x) => x.tipo === 'estante' && !x.avulso);
    assert.deepStrictEqual([GM.vista(est, { vao: 3 }).conferir, GM.vista(est, { vao: 84.5, montante: 3 }).conferir], [['vão livre de 3 cm — é menor que o de qualquer estante: é a medida da coluna?'], []]);
    assert.deepStrictEqual(GM.vista(P.predio('C-00'), {}).conferir, [], 'a madeira do C-00 (47 cm) não é porta-palete');
    assert.strictEqual(fs.readFileSync(GM.ARQUIVO(), 'utf8'), salvo); }
  { const tudo = [{ campo: 'montante', valor: 9 }, { campo: 'folga', valor: 200 }];
    for (let n = 2; n <= 4; n++) tudo.push({ campo: 'altura', nivel: n, valor: 80 * (n - 1) }, { campo: 'perfil', nivel: n, valor: 11 });
    r = ok(GM.salvar({ codigo: 'C-01', mudancas: tudo.concat([{ campo: 'vao', valor: 228 }]) }, 'x', T + 8));
    assert.deepStrictEqual([r.medida.situacao, r.medida.conferir], ['completo', []], 'o C-01 medido direito: verde');
    r = ok(GM.salvar({ codigo: 'C-01', mudancas: [{ campo: 'vao', valor: '0' }] }, 'x', T + 8));
    assert.deepStrictEqual([r.medida.situacao, r.medida.faltam, r.medida.niveis_med.map((n) => n.largura), r.medida.conferir], ['conferir', 0, [null, null, null, null],
      ['vão livre de 0 cm — o espaço entre as colunas não pode ser zero']], 'o vão zerado: pra conferir, a largura sem número (nunca verde com 0 cm)');
    r = ok(GM.salvar({ codigo: 'C-01', mudancas: [{ campo: 'vao', valor: 228 }, { campo: 'montante', valor: 0 }, { campo: 'perfil', nivel: 3, valor: 0 }] }, 'x', T + 8));
    assert.deepStrictEqual([r.medida.situacao, r.medida.conferir], ['conferir', ['coluna de 0 cm — a coluna não pode ter largura zero', 'nível 03: a longarina com 0 cm de altura — a longarina não pode ter altura zero']]);
    r = ok(GM.salvar({ codigo: 'C-01', mudancas: [{ campo: 'montante', valor: 9 }, { campo: 'perfil', nivel: 3, valor: 11 }] }, 'x', T + 8));
    assert.deepStrictEqual([r.medida.situacao, niv(r.medida, 1).altura, niv(r.medida, 1).chao], ['completo', 0, true], 'o chão do porta-palete em 0 é o certo (não sai pra conferir)');
    r = ok(GM.salvar({ codigo: 'G-03', mudancas: [{ campo: 'prof', valor: 0 }] }, 'x', T + 8));
    assert.deepStrictEqual([r.medida.situacao, r.medida.conferir], ['conferir', ['profundidade de 0 cm — a bandeja não pode ter profundidade zero']], 'a estante com profundidade zero'); }

  /* o NÍVEL EM CHAPA (um lugar só): a largura da posição é o vão inteiro */
  ok(P.mudar({ acao: 'chapa', codigo: 'A-06', nivel: 3, chapa: true }, 'diego'));
  const a06 = GM.todas().medidas['A-06'];
  assert.deepStrictEqual([niv(a06, 3).largura, niv(a06, 3).aptos, niv(a06, 2).largura], [229, 1, 114.5]);
  /* a ESTANTE: a profundidade se mede; a bandeja do 01 é a do chão — o nível 01 vai do topo dela (3,2) até embaixo da 2ª (50 − 3) */
  r = ok(GM.salvar({ codigo: 'G-01', mudancas: [{ campo: 'prof', valor: 60 }, { campo: 'altura', nivel: 2, valor: 50 }, { campo: 'perfil', nivel: 2, valor: 3 }] }, 'x', T + 9));
  assert.deepStrictEqual([r.medida.prof, r.medida.prof_fixa, niv(r.medida, 1).livre, niv(r.medida, 1).chao], [60, false, 43.8, false]);
  /* 23/12 — A BANDEJA DO CHÃO (o dono, com a G-03 dando "livre: -132,2 cm"): "do chão até o topo" dela não se pede mais (recusado, com
     o motivo); a altura dela (a roxa) se muda, e o nível 01 acompanha; a `altura` do 01 que já estava no arquivo não entra na conta */
  { const rec = GM.salvar({ codigo: 'G-01', mudancas: [{ campo: 'altura', nivel: 1, valor: 53.5 }] }, 'x', T + 9);
    assert.deepStrictEqual([rec.ok, rec.status, rec.erro], [false, 400, 'o G-01 não tem altura da longarina no nível 01'], 'a laranja da bandeja do chão não existe mais');
    const r4 = ok(GM.salvar({ codigo: 'G-01', mudancas: [{ campo: 'perfil', nivel: 1, valor: 4 }] }, 'x', T + 9));
    assert.deepStrictEqual([niv(r4.medida, 1).perfil, niv(r4.medida, 1).altura, niv(r4.medida, 1).livre], [4, 4, 43], 'a bandeja do chão de 4 cm: o topo dela é 4, e o nível 01 fica com 50 − 3 − 4');
    const r0 = ok(GM.salvar({ codigo: 'G-01', mudancas: [{ campo: 'perfil', nivel: 1, valor: 0 }] }, 'x', T + 9));
    assert.ok(r0.medida.situacao === 'conferir' && r0.medida.conferir.some((x) => /^nível 01: a longarina com 0 cm de altura/.test(x)), 'a bandeja do chão com 0 cm: pra conferir (nunca verde)');
    ok(GM.salvar({ codigo: 'G-01', mudancas: [{ campo: 'perfil', nivel: 1, valor: 3.2 }] }, 'x', T + 9));
    /* a G-03 do print: as medidas no lugar certo (53,5 · 100 · 151 · 199 do 02 ao 05, 70 até o telhado) fecham sem nada pra conferir */
    const g3 = P.predio('G-03'), alt = [53.5, 100, 151, 199, 247].slice(0, g3.niveis - 1);
    const r5 = ok(GM.salvar({ codigo: 'G-03', mudancas: alt.map((v, i) => ({ campo: 'altura', nivel: i + 2, valor: v })).concat([{ campo: 'folga', valor: 70 }, { campo: 'prof', valor: 58 }, { campo: 'vao', valor: 84.5 }]) }, 'x', T + 9));
    assert.deepStrictEqual([r5.medida.conferir, niv(r5.medida, 1).livre, niv(r5.medida, 2).livre], [[], 47.1, 43.3], 'a G-03: nível 01 = 53,5 − 3,2 − 3,2; nível 02 = 100 − 3,2 − 53,5');
    /* o arquivo de antes (a `altura` do 01 gravada, como os 53,5 do print): fica lá, sem uso — a conta é a mesma */
    const arq = JSON.parse(fs.readFileSync(process.env.GALPAO_MEDIDAS_FILE, 'utf8'));
    arq.predios['G-03'].niveis['1'] = { altura: 53.5 };
    fs.writeFileSync(process.env.GALPAO_MEDIDAS_FILE, JSON.stringify(arq));
    const v3 = GM.todas().medidas['G-03'];
    assert.deepStrictEqual([niv(v3, 1).altura, niv(v3, 1).livre, v3.situacao === 'conferir'], [3.2, 47.1, false], 'a altura antiga do 01 não entra na conta'); }
  /* a bandeja que não é de 3,2 cm: a medida da tela vale por cima; a apagada fica apagada (não volta pros 3,2) */
  r = ok(GM.salvar({ codigo: 'G-01', mudancas: [{ campo: 'perfil', nivel: 3, valor: '4,5' }, { campo: 'perfil', nivel: 4, valor: '' }] }, 'x', T + 9));
  assert.deepStrictEqual([niv(r.medida, 2).perfil, niv(r.medida, 3).perfil, niv(r.medida, 4).perfil], [3, 4.5, null], 'a medida da tela por cima dos 3,2 cm (o 02 salvo com 3); a apagada fica apagada');

  /* 15/12 — A CARGA DE CADA POSIÇÃO DO PORTA-PALETE (o dono): palete PBR (1,00 × 1,20, base 14,4 cm), 5 cm de sobra no fundo, 7,5 cm
     de folga de cada lado ("7,5 então. Que é o mínimo de padrão que pede") e 10 cm em cima ("pelo menos uns 10 centímetros de folga
     afastado do alto da longarina"). Pela função de produção: */
  assert.deepStrictEqual(GM.cargaPalete(229, 2, 101), { largura: 103.3, fundo: 125, altura: 76.6, cabe_largura: true, cabe_altura: true }, 'o vão de 229 com 2 paletes: 103,3 cada (229 − 3 × 7,5, ÷ 2); 101 livres − 14,4 − 10');
  assert.deepStrictEqual([GM.cargaPalete(232, 2, 50).largura, GM.cargaPalete(120, 1, 30).largura, GM.cargaPalete(120, 1, 30).altura], [104.8, 105, 5.6], 'o B-02 (232) e o B-01 (120, 1 palete)');
  assert.deepStrictEqual(GM.cargaPalete(210, 2, 20), { largura: 93.8, fundo: 125, altura: -4.4, cabe_largura: false, cabe_altura: false }, 'o vão que não cabe 2 paletes de 1 m com a folga, e o nível sem altura pra palete');
  assert.deepStrictEqual(GM.cargaPalete(null, 2, null), { largura: null, fundo: 125, altura: null, cabe_largura: null, cabe_altura: null }, 'sem a medida: sem número (nunca zero)');
  r = ok(GM.salvar({ codigo: 'C-04', mudancas: [{ campo: 'vao', valor: 229 }, { campo: 'altura', nivel: 2, valor: 100 }, { campo: 'perfil', nivel: 2, valor: 11 }, { campo: 'altura', nivel: 3, valor: 200 }, { campo: 'perfil', nivel: 3, valor: 11 }] }, 'x', T + 9));
  assert.deepStrictEqual([niv(r.medida, 1).carga, niv(r.medida, 2).carga.altura, niv(r.medida, 4).carga.altura], [{ largura: 103.3, fundo: 125, altura: 64.6, cabe_largura: true, cabe_altura: true }, 64.6, null],
    'no prédio: o chão (89 livres → 64,6 de carga), o 02 (89 → 64,6), o de cima sem a folga medida (sem número)');
  assert.strictEqual(GM.todas().medidas['G-01'].niveis_med[0].carga, undefined, 'a estante não tem palete: sem a carga do palete');

  /* O ARQUIVO QUE NÃO LÊ: o ponto de partida com o aviso — e salvar recusado (409), sem gravar por cima */
  const bom = fs.readFileSync(GM.ARQUIVO(), 'utf8');
  for (const txt of ['{x', 'null', '[]', '{"predios":[]}', '{"predios":{"A-02":{"vao":"228"}}}', '{"predios":{"A-02":{"peso":1}}}', '{"predios":{"A-02":{"niveis":{"30":{"altura":1}}}}}',
    '{"predios":{"A-02":{"niveis":{"2":{"altura":-1}}}}}', '{"predios":{"xx":{}}}', '{"predios":{"A-02":{"vao":99999}}}']) {
    fs.writeFileSync(GM.ARQUIVO(), txt);
    const l = GM.ler();
    assert.ok(!l.ok && /medidas do galpão/.test(l.erro), txt + ': ' + JSON.stringify(l));
    const tt = GM.todas();
    assert.ok(tt.ok && /salvar está travado/.test(tt.aviso) && tt.medidas['A-02'].vao === 229 && tt.medidas['A-02'].folga === null, txt + ': o ponto de partida, com o aviso');
    const s = GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'folga', valor: 100 }] }, 'x');
    assert.deepStrictEqual([s.ok, s.status, /nada foi salvo/.test(s.erro), fs.readFileSync(GM.ARQUIVO(), 'utf8')], [false, 409, true, txt], txt + ': salvar não grava por cima');
  }
  fs.writeFileSync(GM.ARQUIVO(), bom);
  /* a gravação que falha: nada muda (o arquivo vira uma pasta no caminho do temporário não dá; o diretório sem escrita) */
  { const dir = path.join(tmp, 'sem-escrita'); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'm.json'), '{}');
    process.env.GALPAO_MEDIDAS_FILE = path.join(dir, 'm.json', 'dentro.json');   /* (o "diretório" é um arquivo: não grava) */
    const s = GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'folga', valor: 100 }] }, 'x');
    assert.ok(!s.ok && /não deu pra (ler|gravar)/.test(s.erro), JSON.stringify(s));
    process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json'); }

  /* ═══ B — as rotas ═══ */
  assert.throws(() => RM.criar({ prefixo: '/g' }), /rotas-galpao-medidas: falta json/);
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
  const h = RM.criar({ prefixo: '/g', json, readBody: async (req) => { if (req.corpo === 'torto') throw new Error('json'); return req.corpo; }, validarSessao: (c) => (c ? { nome: c } : null), marca, souAdmin: (n) => n === 'chefe', agora: () => T + 100 });
  const chamar = async (method, rota, quem, corpo) => {
    const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(b) { this.html = b; } };
    const atendeu = await h({ headers: { cookie: quem }, corpo }, res, new URL('http://x/g' + rota), method);
    return Object.assign(res, { atendeu });
  };
  assert.strictEqual((await chamar('GET', '/galpao-medidas-x', 'lucas')).atendeu, false, 'outra rota: não é com ela');
  for (const rota of ['/galpao-medidas', '/galpao-medidas-ler', '/galpao-medidas-salvar']) assert.strictEqual((await chamar('GET', rota, '')).st, 401, rota + ': sem sessão');
  let x = await chamar('GET', '/galpao-medidas-ler', 'lucas');
  assert.ok(x.st === 200 && x.corpo.ok && Array.isArray(x.corpo.ruas) && x.corpo.medidas['A-02'].vao === 230 && !x.corpo.aviso, 'o estoquista lê (a planta e as medidas)');
  x = await chamar('POST', '/galpao-medidas-salvar', 'lucas', { codigo: 'B-02', mudancas: [{ campo: 'folga', valor: '250' }] });
  assert.deepStrictEqual([x.st, x.corpo.codigo, x.corpo.mudou, x.corpo.medida.folga, x.corpo.medida.ultima.por], [200, 'B-02', 1, 250, 'lucas'], 'o estoquista salva (quem mede é a equipe)');
  x = await chamar('POST', '/galpao-medidas-salvar', 'lucas', { codigo: 'B-02', mudancas: [{ campo: 'folga', valor: 'x' }] });
  assert.deepStrictEqual([x.st, x.corpo.ok, /não é uma medida/.test(x.corpo.erro)], [400, false, true]);
  assert.deepStrictEqual([(await chamar('POST', '/galpao-medidas-salvar', 'lucas', 'torto')).st, (await chamar('GET', '/galpao-medidas-salvar', 'lucas')).st, (await chamar('POST', '/galpao-medidas-ler', 'lucas')).st], [400, 405, 405]);
  /* o arquivo que não lê: ler 200 com o aviso (a tela mostra e trava), salvar 409 */
  { const salvo = fs.readFileSync(GM.ARQUIVO(), 'utf8'); fs.writeFileSync(GM.ARQUIVO(), '{x');
    x = await chamar('GET', '/galpao-medidas-ler', 'lucas');
    assert.ok(x.st === 200 && /travado/.test(x.corpo.aviso), JSON.stringify(x.corpo).slice(0, 200));
    x = await chamar('POST', '/galpao-medidas-salvar', 'lucas', { codigo: 'B-02', mudancas: [{ campo: 'folga', valor: '1' }] });
    assert.deepStrictEqual([x.st, fs.readFileSync(GM.ARQUIVO(), 'utf8')], [409, '{x']);
    fs.writeFileSync(GM.ARQUIVO(), salvo); }
  /* a tela: inteira, com a marca, o mapa da planta e as peças; o menu com ela acesa; o admin vê os itens dele, o estoquista não */
  x = await chamar('GET', '/galpao-medidas', 'lucas');
  assert.ok(x.st === 200 && x.h['Cache-Control'] === 'no-store' && x.html.includes('<h1>📏 Medidas do galpão</h1>') && x.html.includes("const MOD = '" + marca.PREFIXO + "';"), 'a tela');
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(x.html) && !x.html.includes('/*{{'), 'sem marcador sobrando');
  assert.ok(x.html.includes('<span aria-current="page">📏 Medidas do galpão</span>') && x.html.includes('id="plantaDesenho"') && x.html.includes('id="plantaBotoes"') && /const GEO = \{"moldura":/.test(x.html), 'o menu aceso e a planta');
  assert.ok(x.html.includes('root.MapaGalpao') || x.html.includes('raiz.MapaGalpao'), 'o mapa das ruas');
  assert.ok(x.html.includes('raiz.RelatorioPlanta'), 'as peças da planta');
  assert.ok(!x.html.includes('/galpao-aprovar"'), 'o estoquista não vê o ✅ Aprovar');
  assert.ok((await chamar('GET', '/galpao-medidas', 'chefe')).html.includes('/galpao-aprovar"'), 'o admin vê');
  /* o JS da tela compila (o que o navegador roda) */
  for (const m of x.html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]);

  /* ═══ D — a tela rodando (Codex #1330) ═══ */
  {
    /* o DOM falso: cada elemento por id; o innerHTML da ficha vira os campos, os botões e o select dela (o que a tela lê de volta) */
    const els = {}, retangulos = {};   /* (onde cada elemento está na tela, por id — o campo aberto, no teste do teclado) */
    const attrs = (t) => { const a = {}; t.replace(/([\w-]+)(?:="([^"]*)")?/g, (x, k, v) => { a[k] = v === undefined ? true : v.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); return x; }); return a; };
    const elemento = (id, tag, a) => {
      const e = { attrs: a || {}, id, tag: tag || 'div', textContent: '', className: (a && a.class) || '', hidden: false, value: a && a.value != null ? a.value : '', disabled: !!(a && a.disabled), rolou: 0, sets: 0, filhos: [],
        dataset: {}, style: { setProperty() {} }, clientWidth: 0, classes: new Set(),
        classList: { toggle(c, sim) { if (sim) e.classes.add(c); else e.classes.delete(c); } },
        addEventListener() {}, setAttribute() {}, focus() {}, scrollIntoView() { e.rolou++; }, getBoundingClientRect() { return (id && retangulos[id]) || { left: 0 }; },
        get innerHTML() { return e._h || ''; },
        set innerHTML(h) {
          e._h = h; e.sets++; e.filhos = [];
          String(h).replace(/<(input|button|select|div)\b([^>]*)>/g, (x, tg, at) => {
            const aa = attrs(at);
            if (tg === 'div' && !aa.id) return x;
            const f = elemento(aa.id || null, tg, aa);
            for (const k of Object.keys(aa)) if (k.indexOf('data-') === 0) f.dataset[k.slice(5).replace(/-(\w)/g, (y, c) => c.toUpperCase())] = aa[k];
            e.filhos.push(f); if (aa.id) els[aa.id] = f;
            return x;
          });
        },
        querySelectorAll(sel) {
          if (sel === 'input[data-campo]') return e.filhos.filter((f) => f.tag === 'input' && f.dataset.campo);
          if (sel === 'input,button,select') return e.filhos.filter((f) => f.tag === 'input' || f.tag === 'button' || f.tag === 'select');
          return [];
        },
      };
      return e;
    };
    const pedidos = [], ouvintes = {}, rolagens = [];
    /* o toque num botão da ficha, pelo ouvinte de verdade da tela (o `click` do documento) */
    const tocar = (dataset) => (ouvintes.click || []).forEach((fn) => fn({ target: { closest: () => ({ dataset }) } }));
    const caixa = {
      console, setTimeout, clearTimeout, Promise, JSON, Math, Number, String, Object, Array, Date, isNaN, isFinite, encodeURIComponent,
      document: { getElementById: (id) => els[id] || (els[id] = elemento(id)), addEventListener(ev, fn) { (ouvintes[ev] = ouvintes[ev] || []).push(fn); },
        body: { style: {} }, documentElement: { clientHeight: 780 }, activeElement: null },
      /* o pedaço da página que se vê (o teclado do celular o encolhe) e a rolagem da página */
      visualViewport: { height: 780, offsetTop: 0, scale: 1, ouvintes: {}, addEventListener(ev, fn) { this.ouvintes[ev] = fn; } },
      scrollBy(x, y) { rolagens.push(y); },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      location: { reload() {} }, confirm: () => true,
      innerWidth: 360, innerHeight: 780, addEventListener() {},   /* (o celular: é nele que a equipe mede — 15/12) */
      fetch: (url, op) => new Promise((resolve, reject) => { pedidos.push({ url, corpo: op && op.body ? JSON.parse(op.body) : null, resolve, reject }); }),
    };
    caixa.window = caixa;
    vm.createContext(caixa);
    const pagina = (await chamar('GET', '/galpao-medidas', 'lucas')).html;
    for (const m of pagina.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(m[1], caixa);
    const folga = async () => { for (let i = 0; i < 12; i++) await new Promise((rr) => setImmediate(rr)); };
    const responder = (i, st, corpo) => pedidos[i].resolve({ status: st, ok: st >= 200 && st < 300, json: async () => JSON.parse(JSON.stringify(corpo)) });
    assert.deepStrictEqual(pedidos.map((x) => x.url), [marca.PREFIXO + '/galpao-medidas-ler'], 'a tela pede a planta e as medidas');
    responder(0, 200, Object.assign({ ruas: P.ruas() }, GM.todas()));
    await folga();
    const ficha = els.ficha;
    assert.deepStrictEqual([vm.runInContext('modoMapa', caixa), els.plantaCaixa.hidden, els.ruas.hidden], ['planta', false, true], 'a tela abre na PLANTA, no celular também (o dono, 15/12: "Começando já na planta")');
    const nums = () => ficha.filhos.filter((f) => f.dataset.ponto != null).sort((x, y) => Number(x.dataset.ponto) - Number(y.dataset.ponto));   /* (pelo número — no desenho vêm de cima pra baixo) */
    const html = () => ficha.innerHTML;
    vm.runInContext("abrir('A-08')", caixa);
    /* o PRÉDIO DE FRENTE com as medidas, na ordem em que se mede (de baixo pra cima: o vão, a coluna, as longarinas, a folga) */
    assert.ok(/<h2>A-08<\/h2>/.test(html()) && html().includes('<div class="pd palete" style="--pn:42px">') && html().includes('ferro do telhado') && html().includes('<div class="pd-chao">chão</div>'), 'o desenho do porta-palete');
    /* (15/12) O VÃO E A COLUNA EMBAIXO, perto do chão (o dono: "O vão acho legal colocar em baixo" … "A largura da coluna M, coloca lá
       embaixão perto do chão ali mais embaixo do E1"): no nível de baixo, em cima dos paletes, a cota do vão de uma coluna à outra e,
       embaixo dela, a coluna com a setinha */
    const nivelLinha = (n) => html().indexOf('<span class="pd-n"><b>' + n + '</b>');
    assert.ok(html().indexOf('data-ponto="0"') > nivelLinha('01') && html().indexOf('data-ponto="1"') > nivelLinha('01') && html().indexOf('data-ponto="1"') < html().indexOf('<div class="pd-chao">') &&
      /<div class="pd-baixo"><span class="pd-cota">◂<i><\/i><button[^>]*data-ponto="0"[\s\S]*?<\/button><i><\/i>▸<\/span><span class="pd-col pd-m"><button[^>]*data-ponto="1"[\s\S]*?<\/button><i class="pd-mseta"><\/i><\/span><\/div><div class="pd-pals">/.test(html()),
      'no nível de baixo (embaixo da longarina do 02), em cima dos paletes: a cota do vão de coluna a coluna e a coluna com a setinha');
    /* (15/12) a FOLGA: no nível de cima, a setinha do topo da última longarina até o ferro (o dono: "E onde é o FOlga, é a medida do
       topo da última longarina, até o teto (onde tá ferro do telhado = topo do galpão)") */
    assert.ok(/<span class="pd-n"><b>05<\/b>[\s\S]*?<div class="pd-folga"><button[^>]*data-ponto="10"[\s\S]*?<\/button><\/div><i class="pd-fseta"><\/i>/.test(html()) && (html().match(/pd-fseta/g) || []).length === 1,
      'a folga no nível de cima, com a setinha até o ferro (uma só)');
    assert.ok(html().indexOf('<div class="pd-folga">') < html().indexOf('<div class="pd-viga">'), 'a folga ANTES da 1ª longarina (no nível de cima, não no de baixo)');
    /* (15/12) AS SETAS DO N (o dono: "onde seria o q chama de N1, N2, tb uma setinha do chão até eles" … "até o topo da longarina"): à
       esquerda, uma por longarina (o A-08: 4), do chão até o topo dela — a da longarina de baixo colada no prédio. Linha a linha, de
       cima pra baixo, da seta de fora pra de dentro: c = começa ali (no topo da longarina), p = passa */
    const setas = () => [...html().matchAll(/<span class="pd-n(?: pd-n-chao)?"><b>([^<]*)<\/b><span class="pd-setas">((?:<i[^>]*><\/i>)*)<\/span><\/span>/g)]
      .map((x) => (x[1] || '__') + ':' + [...x[2].matchAll(/<i(?: class="([^"]*)")?><\/i>/g)].map((y) => (y[1] || '.').replace(' ab', '*')).join(''));
    assert.deepStrictEqual(setas(), ['05:....', '__:c...', '04:p...', '__:pc..', '03:pp..', '__:ppc.', '02:ppp.', '__:pppc*', '01:pppp*', '__:....'],
      'cada nível e cada longarina; a da longarina do 02 (a aberta) começa nela, branca, e desce até o chão');
    /* o E: a setinha de cima a baixo dentro da longarina, do lado do botão dele (uma por longarina) */
    assert.strictEqual((html().match(/<span class="pd-ee"><button[^>]*aria-label="Nível \d\d: a altura da própria longarina[^"]*"[\s\S]*?<\/button><i class="pd-e"><\/i><\/span>/g) || []).length, 4, 'a setinha do E dentro de cada longarina, do lado do botão dele');
    /* (15/12) o botão com SÓ O VALOR (o dono: "a altura da longarina, nem precisa de E1, E2, visualmente é fácil entender. dá pra tirar e
       poluir menos. acho q mesma coisa com os N1, V, F todos demais"): o que é cada um, a seta diz (e o leitor de tela, o nome inteiro) */
    assert.deepStrictEqual(nums().map((b) => b.attrs['aria-label']), ['Vão livre: 229 cm', 'Largura da coluna: 8 cm',
      'Nível 02: do chão até o TOPO da longarina: falta medir', 'Nível 02: a altura da própria longarina: 11,5 cm',
      'Nível 03: do chão até o TOPO da longarina: falta medir', 'Nível 03: a altura da própria longarina: 11,5 cm',
      'Nível 04: do chão até o TOPO da longarina: falta medir', 'Nível 04: a altura da própria longarina: 11 cm',
      'Nível 05: do chão até o TOPO da longarina: falta medir', 'Nível 05: a altura da própria longarina: 11 cm',
      'Folga: do topo da última longarina até o ferro do telhado: falta medir'], 'cada medida, o que falta em amarelo (o A-08: 5 níveis; as longarinas da 2ª medição)');
    { const dentro = {}; for (const x of html().matchAll(/<button[^>]*data-ponto="(\d+)"[^>]*>([\s\S]*?)<\/button>/g)) dentro[x[1]] = x[2];
      for (const b of nums()) { const r = b.attrs['aria-label'], v = /falta medir$/.test(r) ? '?' : / ([\d,]+) cm$/.exec(r)[1];
        /* (15/12 — o dono: "se possível, coloca o cm ao lado do número") o "cm" do lado do valor; no "?", não */
        assert.strictEqual(dentro[b.dataset.ponto], '<b class="v">' + v + '</b>' + (v === '?' ? '' : '<small>cm</small>'), 'no botão, só o valor com o cm (ou o "?"): ' + r); } }
    /* (15/12 — o dono: "a bolinha da esquerda que é das setinhas laranja, deixa então meio q na mm cor. já as setinhas do lado direito e
       onde clica pra colocar a medida, faz em outra cor tb conversando") o botão na cor da seta dele: pt-n o do chão (coral, como a seta
       da esquerda), pt-e a altura da longarina (violeta, como a setinha dentro dela), o resto sem (cinza-claro, como as setas claras) */
    /* (15/12 — o dono: "lá em cimão, deixa uma cor exclusiva, pra medida do q vai do topo da longarina do alto até o teto do galpão")
       a folga com a cor dela (pt-f, verde) */
    assert.deepStrictEqual(nums().map((b) => (/ pt-(n|e|f)\b/.exec(b.className) || [])[1] || '-').join(''), '--nenenenef', 'a cor de cada botão (o vão, a coluna; do chão/altura de cada longarina; a folga)');
    /* (15/12 — o dono: "No rodapé, coloca as instruções, seta laranja: medida do chão até o topo da longarina. Por isto q por cor é
       legal. Vc pode mencionar se referir por cor … e a instrução por cor") a legenda por cor no pé do desenho, e o campo aberto
       falando a cor da seta */
    const leg = () => [...html().matchAll(/<div class="lg-(\w+)"><i><\/i><b>([^<]*)<\/b> ([^<]*)<\/div>/g)].map((x) => x[1] + '|' + x[2] + ' ' + x[3]);
    assert.deepStrictEqual(leg(), ['n|Seta laranja: do chão até o TOPO de cada longarina', 'e|Seta roxa: a altura da própria longarina', 'f|Seta verde: do topo da última longarina até o teto (o ferro do telhado)',
      'f|Seta branca: o vão (de uma coluna à outra) e a largura da coluna'.replace('f|', 'c|')], 'a legenda: uma linha por cor');
    assert.ok(html().includes('<div class="lg-falta"><b>?</b> amarelo: falta medir</div></div>') && html().indexOf('<div class="pd-leg">') > html().indexOf('<div class="pd-chao">'), 'o "?" amarelo, e tudo no pé do desenho (depois do chão)');
    assert.ok(html().includes('<div class="ed-como">Seta laranja: Trena no chão, até a parte de CIMA da longarina onde o nível 02 apoia.</div>'), 'o campo aberto fala a cor da seta');
    assert.deepStrictEqual(nums().map((b) => b.className.indexOf('falta') >= 0), [false, false, true, false, true, false, true, false, true, false, true]);
    /* abre já no 1º que falta, com o campo logo embaixo da longarina dele (entre a longarina do 02 e o nível 01) */
    assert.deepStrictEqual([els.edValor.dataset.campo, els.edValor.dataset.nivel, els.edValor.value], ['altura', '2', '']);
    assert.ok(html().indexOf('id="ed"') > html().indexOf('data-ponto="2"') && html().indexOf('id="ed"') < html().indexOf('<span class="pd-n"><b>01</b>'), 'o campo embaixo do número tocado');
    assert.ok(html().includes('Trena no chão, até a parte de CIMA da longarina onde o nível 02 apoia.'), 'o que medir, escrito');
    const desenhos = ficha.sets;
    els.edValor.value = '81';
    /* (Codex #1330) tocar de novo no prédio aberto — ou no número aberto: a ficha fica como está (o digitado não se perde) */
    vm.runInContext("abrir('A-08')", caixa); vm.runInContext('abrirPonto(2)', caixa);
    assert.deepStrictEqual([ficha.sets, els.edValor.value], [desenhos, '81'], 'o 2º toque no mesmo prédio ou no mesmo número não refaz a ficha');
    /* outro número com o digitado sem OK: pergunta — e o "não" fica onde estava */
    caixa.confirm = () => false;
    vm.runInContext('abrirPonto(10)', caixa);
    assert.deepStrictEqual([ficha.sets, els.edValor.value, els.edValor.dataset.campo], [desenhos, '81', 'altura'], 'trocar de número com medida digitada pergunta (o "não" fica)');
    caixa.confirm = () => true;
    /* o OK: manda SÓ a medida aberta; com ele andando a ficha fica PARADA e o toque em outro prédio (ou número) não troca */
    vm.runInContext('salvar()', caixa); await folga();
    assert.strictEqual(pedidos.length, 2, 'o OK manda');
    assert.deepStrictEqual(pedidos[1].corpo, { codigo: 'A-08', mudancas: [{ campo: 'altura', valor: '81', nivel: 2 }] }, 'só a medida aberta');
    const travados = () => ficha.querySelectorAll('input,button,select').map((x) => x.disabled);
    assert.ok(travados().length > 10 && travados().every((d) => d === true), 'com o OK andando, nada se mexe na ficha (o campo, o OK e os números): ' + JSON.stringify(travados()));
    vm.runInContext("abrir('A-10')", caixa); vm.runInContext('abrirPonto(9)', caixa);
    assert.deepStrictEqual([vm.runInContext('sel', caixa), ficha.sets, els.edValor.dataset.campo], ['A-08', desenhos, 'altura'], 'com o OK andando, não troca de prédio nem de número');
    /* não salvou: tudo volta, com o digitado */
    responder(1, 500, { ok: false, erro: 'disco cheio' }); await folga();
    assert.deepStrictEqual([travados().every((d) => d === false), els.edValor.value, els.fMsg.textContent, ficha.sets], [true, '81', 'Não salvou: disco cheio', desenhos], 'não salvou: volta, com o digitado');
    /* (15/12 — o dono: "funcionário falou q nao ta salvando") o aviso TAMBÉM dentro do campo aberto, embaixo do OK — no pé da ficha, com
       o teclado aberto, ninguém via */
    assert.deepStrictEqual([els.edMsg.textContent, els.edMsg.className], ['Não salvou: disco cheio', 'ed-msg msg erro'], 'o "não salvou" perto do OK');
    /* o que não é número em cm: recusado ali mesmo, sem mandar — e o que parece metro, com a conta pronta */
    els.edValor.value = '2,29';
    vm.runInContext('salvar()', caixa); await folga();
    assert.deepStrictEqual([pedidos.length, els.edMsg.textContent, els.edMsg.className, els.edValor.value],
      [2, 'Não salvou: só números em centímetros, com no máximo uma casa depois da vírgula (ex.: 228 ou 11,5). Parece metro: 2,29 m = 229 cm.', 'ed-msg msg erro', '2,29'], 'o metro: recusado perto do OK, com a conta');
    els.edValor.value = '8x';
    vm.runInContext('salvar()', caixa); await folga();
    assert.deepStrictEqual([pedidos.length, els.edMsg.textContent], [2, 'Não salvou: só números em centímetros, com no máximo uma casa depois da vírgula (ex.: 228 ou 11,5).'], 'o que não é número: sem a conta do metro');
    els.edValor.value = '81';
    /* salvou: a ficha com o gravado (pela peça de produção) e o campo já no PRÓXIMO que falta — a longarina do 03, do chão (a altura
       da do 02 já veio da medição) */
    vm.runInContext('salvar()', caixa); await folga();
    responder(2, 200, GM.salvar(pedidos[2].corpo, 'lucas', T + 200)); await folga();
    assert.deepStrictEqual([ficha.sets, els.edValor.dataset.campo, els.edValor.dataset.nivel, els.edValor.value, (/id="fMsg">([^<]*)</.exec(html()) || [])[1], travados().every((d) => d === false)],
      [desenhos + 1, 'altura', '3', '', '✓ salvo — segue na próxima', true], 'salvou: o próximo que falta, aberto');
    assert.ok(/id="edMsg" role="status">✓ salvo — segue na próxima<\/div>/.test(html()) && /class="ed-msg msg ok"/.test(html()), 'o "salvo" também no campo que abriu (perto do OK)');
    assert.strictEqual(nums()[2].attrs['aria-label'], 'Nível 02: do chão até o TOPO da longarina: 81 cm', 'a medida com o valor');
    els.edValor.value = '150';
    vm.runInContext('salvar()', caixa); await folga();
    responder(3, 200, GM.salvar(pedidos[3].corpo, 'lucas', T + 201)); await folga();
    assert.deepStrictEqual([els.edValor.dataset.campo, els.edValor.dataset.nivel], ['altura', '4'], 'e segue subindo: a longarina do 04');
    /* (15/12) a CARGA do lado do livre: o 01 (81 − 11,5 = 69,5 livres → 45,1 de carga) e o 02 (150 − 11,5 − 81 = 57,5 → 33,1); e, embaixo,
       a posição e o palete com as caixas */
    assert.ok(html().includes('<small class="pd-livre">livre: 69,5 cm<span>carga até 45,1 cm</span></small>') && html().includes('<small class="pd-livre">livre: 57,5 cm<span>carga até 33,1 cm</span></small>') && html().includes('<small class="pd-livre">livre: ?</small>'),
      'a carga de cada nível medido (e o que falta medir, sem número)');
    assert.ok(html().includes('Cada posição tem <b>114,5 cm</b>: o palete com as caixas vai até <b>103,3 cm</b> de largura (7,5 cm de folga dos lados) e 125 cm de fundo (5 cm passando atrás)') && !/não cabe/.test(html()), 'a posição e o palete com as caixas');
    /* o "pular ▸": a próxima que falta, sem salvar nada */
    vm.runInContext('pular()', caixa);
    assert.deepStrictEqual([els.edValor.dataset.campo, els.edValor.dataset.nivel, pedidos.length], ['altura', '5', 4]);
    /* o "◂ voltar" (15/12 — o dono: "Faz um botaozinho voltar, pra sair da.telinha. só tem.pular pro proximo"): fecha o campo, sem
       salvar o que foi digitado; o desenho fica, e o toque numa medida abre de novo */
    assert.ok(/<div class="ed-tit">[\s\S]*?data-acao="ed-voltar">◂ voltar<\/button><\/div>/.test(html()), 'o "◂ voltar" no alto do campo aberto');
    els.edValor.value = '99';
    tocar({ acao: 'ed-voltar' });
    assert.deepStrictEqual([/id="ed"/.test(html()), /id="edValor"/.test(html()), vm.runInContext('aberto', caixa), pedidos.length, html().includes('<div class="pd palete" '), vm.runInContext('sel', caixa)],
      [false, false, null, 4, true, 'A-08'], 'o voltar fecha o campo (sem mandar nada) e o prédio fica na tela');
    vm.runInContext('abrirPonto(8)', caixa);
    assert.deepStrictEqual([els.edValor.dataset.campo, els.edValor.dataset.nivel, els.edValor.value], ['altura', '5', ''], 'o toque abre de novo (o 99 não foi salvo)');
    /* 📋 copiar de outro prédio igual: as medidas dele, com a confirmação, de uma vez */
    vm.runInContext("abrir('A-10')", caixa);
    assert.ok(/<option value="A-08">A-08<\/option>/.test(html()), 'o A-08 (5 níveis, com medida) aparece pra copiar no A-10');
    vm.runInContext("copiar('A-08')", caixa); await folga();
    assert.deepStrictEqual(pedidos[4].corpo, { codigo: 'A-10', mudancas: [{ campo: 'altura', valor: '81', nivel: 2 }, { campo: 'altura', valor: '150', nivel: 3 }, { campo: 'perfil', valor: '11', nivel: 5 }] },
      'copia o que o A-08 tem de diferente (a longarina do 05 do A-10 é 11,5 na medição; a do A-08, 11)');
    responder(4, 200, GM.salvar(pedidos[4].corpo, 'lucas', T + 202)); await folga();
    assert.deepStrictEqual([GM.todas().medidas['A-10'].niveis_med.find((n) => n.nivel === 2).altura, els.edValor.dataset.campo, els.edValor.dataset.nivel], [81, 'altura', '4'], 'copiado e gravado; o campo no 1º que falta');
    /* (Codex #1333) copiar com uma medida digitada e sem OK: pergunta antes (o "não": nada copiado, o digitado fica) */
    els.edValor.value = '150';
    caixa.confirm = (t) => !/não foi salva/.test(String(t));   /* (o "não" só pra perder o digitado; o "copiar?" seria sim) */
    vm.runInContext("copiar('A-04')", caixa); await folga();
    assert.deepStrictEqual([pedidos.length, els.edValor.value], [5, '150'], 'copiar com o digitado sem OK pergunta');
    caixa.confirm = () => true;
    els.edValor.value = '';
    /* (Codex #1333) APAGAR uma medida num prédio completo: o OK deixa ela faltando — o campo fica nela, nunca "todas preenchidas" */
    { const tudo = [{ campo: 'vao', valor: 228 }, { campo: 'montante', valor: 8 }, { campo: 'folga', valor: 120 }];
      for (let n = 2; n <= 5; n++) tudo.push({ campo: 'altura', nivel: n, valor: 90 * (n - 1) }, { campo: 'perfil', nivel: n, valor: 11 });
      caixa.__m = ok(GM.salvar({ codigo: 'A-06', mudancas: tudo }, 'x', T + 300)).medida;
      assert.strictEqual(caixa.__m.situacao, 'completo');
      vm.runInContext("med['A-06'] = __m; abrir('A-06')", caixa);
      assert.ok(!els.edValor || !/id="edValor"/.test(html()), 'o prédio completo abre sem campo aberto');
      vm.runInContext('abrirPonto(0)', caixa);
      assert.strictEqual(els.edValor.dataset.campo, 'vao');
      assert.ok(html().indexOf('id="ed"') > html().indexOf('data-ponto="1"') && html().indexOf('id="ed"') > html().indexOf('<span class="pd-n"><b>01</b>') && html().indexOf('id="ed"') < html().indexOf('<div class="pd-chao">'), 'o campo do vão abre logo embaixo dele, perto do chão');
      assert.ok(/<span class="pd-cota ab">◂/.test(html()) && /<span class="pd-col pd-m"><button[^>]*data-ponto="1"/.test(html()) && !/pd-m ab/.test(html()), 'o vão aberto: a cota dele em branco, a coluna sem destaque');
      vm.runInContext('abrirPonto(1)', caixa);
      assert.ok(/<span class="pd-col pd-m ab">[\s\S]*?<i class="pd-mseta ab"><\/i><\/span>/.test(html()), 'a coluna aberta: as setinhas dela em branco');
      assert.ok(html().indexOf('id="ed"') > html().indexOf('<span class="pd-n"><b>01</b>') && html().indexOf('id="ed"') < html().indexOf('<div class="pd-chao">'), 'o campo da coluna abre embaixo dela, perto do chão');
      vm.runInContext('abrirPonto(3)', caixa);
      assert.ok(/<span class="pd-ee"><button[^>]*aria-label="Nível 02: a altura[\s\S]*?<\/button><i class="pd-e ab"><\/i><\/span>/.test(html()) && (html().match(/class="pd-e ab"/g) || []).length === 1, 'o E1 aberto: a marquinha dele em branco (só ela)');
      /* (15/12) a folga aberta: a setinha dela em branco, e o campo logo embaixo do nível de cima (antes da longarina dele) */
      vm.runInContext('abrirPonto(10)', caixa);
      assert.ok(/<i class="pd-fseta ab"><\/i>/.test(html()) && html().indexOf('id="ed"') > html().indexOf('<span class="pd-n"><b>05</b>') && html().indexOf('id="ed"') < html().indexOf('<div class="pd-viga">'), 'a folga aberta: a setinha em branco, o campo embaixo do nível de cima');
      vm.runInContext('abrirPonto(0)', caixa);
      els.edValor.value = '';
      vm.runInContext('salvar()', caixa); await folga();
      responder(5, 200, GM.salvar(pedidos[5].corpo, 'lucas', T + 301)); await folga();
      assert.deepStrictEqual([els.edValor.dataset.campo, els.edValor.value, (/id="fMsg">([^<]*)</.exec(html()) || [])[1]], ['vao', '', '✓ salvo — segue na próxima'], 'a apagada fica faltando: o campo continua nela');
      /* o "pular ▸" com ela sendo a única que falta: vai pra seguinte (não fica parado nela) */
      vm.runInContext('pular()', caixa);
      assert.strictEqual(els.edValor.dataset.campo, 'montante', 'o pular sai da única que falta');
      vm.runInContext('abrirPonto(0)', caixa);
      els.edValor.value = '230';
      vm.runInContext('salvar()', caixa); await folga();
      responder(6, 200, GM.salvar(pedidos[6].corpo, 'lucas', T + 302)); await folga();
      assert.deepStrictEqual([/id="edValor"/.test(html()), (/id="fMsg">([^<]*)</.exec(html()) || [])[1]], [false, '✓ salvo — todas as medidas do A-06 preenchidas'], 'completo de novo: aí sim'); }
    /* 15/12 — O TECLADO NÃO COBRE OS BOTÕES (o dono: "vê um jeito do teclado não ficar em cima também dos botões aí"): com o teclado
       subindo (o pedaço que se vê encolhe de 780 pra 380), a página ganha embaixo o espaço do teclado e rola até o FIM do quadro (o OK,
       o pular) ficar acima dele */
    {
      const vv = caixa.visualViewport;
      els.ed.getBoundingClientRect = () => ({ top: 300, bottom: 520, left: 0 });   /* (o campo aberto em 300-520 da tela) */
      caixa.document.activeElement = els.edValor;
      vv.height = 380; rolagens.length = 0;
      vv.ouvintes.resize();
      assert.deepStrictEqual([rolagens, caixa.document.body.style.paddingBottom], [[148], 'calc(72px + 400px)'], 'o fim do quadro (520) sobe pra 8 acima do teclado (380): rola 148; e a página ganha o espaço do teclado embaixo');
      /* o quadro inteiro já acima do teclado: não rola */
      els.ed.getBoundingClientRect = () => ({ top: 100, bottom: 300, left: 0 }); rolagens.length = 0;
      vv.ouvintes.resize();
      assert.deepStrictEqual(rolagens, [], 'já cabe: fica');
      /* o quadro maior que o que sobra acima do teclado: o COMEÇO dele em cima (o título e o campo), não passa dele */
      els.ed.getBoundingClientRect = () => ({ top: 200, bottom: 700, left: 0 }); rolagens.length = 0;
      vv.ouvintes.resize();
      assert.deepStrictEqual(rolagens, [192], 'maior que a sobra: o começo do quadro a 8 do alto');
      /* o teclado fecha: o espaço sai */
      caixa.document.activeElement = null; vv.height = 780;
      vv.ouvintes.resize();
      assert.strictEqual(caixa.document.body.style.paddingBottom, '', 'teclado fechado: sem o espaço');
      /* o zoom de pinça (o pedaço que se vê encolhe, mas é o zoom, não o teclado): nada */
      caixa.document.activeElement = els.edValor; vv.height = 390; vv.scale = 2; rolagens.length = 0;
      vv.ouvintes.resize();
      assert.deepStrictEqual([rolagens, caixa.document.body.style.paddingBottom], [[], ''], 'o zoom não é teclado');
      /* com o teclado aberto, o OK abre o próximo campo (a ficha redesenhada, com o foco nele): ele também sobe pra cima do teclado */
      vv.scale = 1; vv.height = 380; retangulos.ed = { top: 300, bottom: 520, left: 0 }; rolagens.length = 0;
      vm.runInContext("abrir('A-02'); desenharFicha('✓ salvo', 'ok', true)", caixa);
      assert.deepStrictEqual(rolagens, [148], 'o campo seguinte, depois do OK, acima do teclado');
      delete retangulos.ed; vv.height = 780; caixa.document.activeElement = null; vv.ouvintes.resize();
    }
    /* o porta-palete de um nível só (sem longarina): a folga é do chão até o ferro; o vão, a coluna e a folga no mesmo nível */
    { const um = P.ruas().reduce((l, r) => l.concat(r.impar, r.par), []).find((x) => x.tipo === 'palete' && x.niveis === 1 && !x.avulso);   /* (22/12: o C-00, avulso, tem a ficha dele — mais abaixo) */
      assert.ok(um, 'há porta-palete de um nível só na planta');
      vm.runInContext("abrir('" + um.codigo + "')", caixa);
      assert.deepStrictEqual(nums().map((b) => b.attrs['aria-label'].replace(/: (falta medir|[\d,]+ cm)$/, '')), ['Vão livre', 'Largura da coluna', 'Folga: do chão até o ferro do telhado'], um.codigo + ': o vão, a coluna e a folga (do chão)');
      assert.ok(/<div class="pd-esp so1">[\s\S]*?<div class="pd-folga">[\s\S]*?<i class="pd-fseta"><\/i><div class="pd-baixo">/.test(html()), 'a folga (na esquerda: so1) e, embaixo, o vão e a coluna');
      assert.deepStrictEqual(leg(), ['f|Seta verde: do chão até o teto (o ferro do telhado)', 'c|Seta branca: o vão (de uma coluna à outra) e a largura da coluna'], 'a legenda do prédio sem longarina: só as cores que ele tem'); }
    vm.runInContext("abrir('A-08')", caixa);
    assert.ok(!/ so1"/.test(html()), 'o prédio de vários níveis: a folga na direita, como sempre');
    /* a ESTANTE: a 1ª bandeja de baixo é a do nível 01 (N1, sem E1 — a conta não usa a altura dela), a profundidade é o P */
    vm.runInContext("abrir('G-01')", caixa);
    assert.deepStrictEqual(nums().map((b) => b.dataset.ponto && b.attrs['aria-label'].split(':')[0]).slice(0, 6), ['Vão livre', 'Profundidade da bandeja', 'Largura da coluna', 'Nível 01', 'Nível 02', 'Nível 02'],
      'a estante: o vão, a profundidade e a coluna (embaixo), a bandeja do 01 (só a altura dela), a do 02 (do chão e a altura dela)…');
    /* 23/12 — a BANDEJA DO CHÃO (o dono: "a medida da estante teria q tá em 3,2cm do lado direito em roxo" … "a 1a setinha laranja, era
       pra ta pedindo a altura do nível 1"): nela só a roxa (3,2), do lado direito como as outras; a 1ª laranja é a da bandeja do 02 */
    { const rot = nums().filter((b) => b.dataset.ponto).map((b) => [b.attrs['aria-label'].replace(/: (falta medir|[\d,]+ cm)$/, ''), /\bpt-n\b/.test(b.attrs.class) ? 'laranja' : /\bpt-e\b/.test(b.attrs.class) ? 'roxa' : '']);
      assert.deepStrictEqual(rot.slice(3, 6), [['Nível 01: a altura da própria bandeja (a do chão)', 'roxa'], ['Nível 02: do chão até o TOPO da bandeja', 'laranja'], ['Nível 02: a altura da própria bandeja', 'roxa']], 'a bandeja do chão: só a roxa');
      assert.ok(!rot.some((x) => /^Nível 01/.test(x[0]) && x[1] === 'laranja'), 'nenhuma laranja no nível 01');
      const vigas = html().match(/<div class="pd-viga">[\s\S]*?<\/div><\/div>/g), doChao = vigas[vigas.length - 1];
      assert.ok(/^<div class="pd-viga"><span class="pd-ee"><button[^>]*class="pt pt-e[^"]*"[^>]*aria-label="Nível 01: a altura da própria bandeja \(a do chão\): 3,2 cm"/.test(doChao), 'a bandeja do chão: a roxa de 3,2 do lado direito (pd-ee), sem botão antes: ' + doChao.slice(0, 200)); }
    assert.ok(/<button[^>]*aria-label="Profundidade da bandeja[^"]*"[^>]*><span>fundo<\/span><b class="v">/.test(html()), 'a profundidade (sem seta) com a palavra "fundo"');
    assert.deepStrictEqual(leg().map((x) => x.split(':')[0]), ['n|Seta laranja', 'e|Seta roxa', 'f|Seta verde', 'c|Seta branca'], 'a legenda da estante');
    assert.ok(leg()[0].endsWith('do chão até o TOPO de cada bandeja') && leg()[1].endsWith('a altura da própria bandeja'), 'na estante, "bandeja"');
    /* as setas da estante: a 1ª é a da bandeja do 02 (23/12: a do chão não tem seta — as três passam por ela, vindo do chão) */
    assert.deepStrictEqual(setas(), ['04:...', '__:c..', '03:p..', '__:pc.', '02:pp.', '__:ppc', '01:ppp', '__:ppp', '__:...'], 'a estante: uma seta por bandeja do 02 pra cima, a do 02 colada no prédio');
    /* (15/12) o vão que não cabe 2 paletes de 1 m com 7,5 cm de folga de cada lado, e o nível sem altura pra palete: avisa */
    caixa.__m = ok(GM.salvar({ codigo: 'D-10', mudancas: [{ campo: 'vao', valor: 210 }, { campo: 'altura', nivel: 2, valor: 30 }, { campo: 'perfil', nivel: 2, valor: 11 }] }, 'x', T + 400)).medida;
    vm.runInContext("med['D-10'] = __m; abrir('D-10')", caixa);
    assert.ok(/⚠️ Com 7,5 cm de folga de cada lado, o palete de 1 m não cabe no nível 03 \(2 paletes: 93,8 cm cada\), no nível 02 \(2 paletes: 93,8 cm cada\), no nível 01 \(2 paletes: 93,8 cm cada\)\./.test(html()) &&
      html().includes('<small class="pd-livre">livre: 19 cm<span>não cabe palete</span></small>'), 'o aviso da largura e o nível sem altura');
    /* as ruas em fileiras no MESMO sentido da planta (o dono: "na nossa planta a rua é da direita para a esquerda") */
    vm.runInContext("modoMapa = 'ruas'; desenharMapa()", caixa);
    const ra = /<section class="rua" data-rua="A">[\s\S]*?<\/section>/.exec(els.ruas.innerHTML)[0];
    assert.ok(ra.indexOf('data-grupo="A:par"') < ra.indexOf('data-grupo="A:impar"') && /class="cels inv"/.test(ra) && ra.includes('<span>◀ ENTRADA</span>'), 'a rua A: o par em cima, da direita pra esquerda, a entrada à direita');
    /* 22/12 — O C-00 (o prédio avulso: a madeira no chão, com a medição do Lucas — 47 de largura, 120 de fundo, 640 de altura): a ficha
       fala de madeira, não de porta-palete; três medidas só (sem coluna, sem longarina); a legenda e a explicação são as dele */
    vm.runInContext("abrir('C-00')", caixa);
    { const h0 = html(), pts = vm.runInContext('pontos(med["C-00"]).map((x) => [x.campo, x.rot, x.v])', caixa);
      assert.deepStrictEqual(JSON.parse(JSON.stringify(pts)), [['vao', 'Largura da madeira', 47], ['prof', 'Fundo da madeira', 120], ['folga', 'Altura: do chão até onde dá pra empilhar', 640]], 'as três medidas do C-00, com os nomes dele');
      assert.ok(h0.includes('<h2>C-00</h2><small>no chão (sem porta-palete) · 1 nível</small>'), 'o título: no chão, sem "× 1 palete"');
      assert.ok(h0.includes('É uma madeira no chão, sem porta-palete: as caixas ocupam <b>47 cm</b> de largura por <b>120 cm</b> de fundo, empilhadas até <b>640 cm</b>. Se na prática empilha menos que isso, coloque na altura o que empilha.'), 'a explicação com os números da madeira');
      assert.ok(!h0.includes('7,5 cm de folga') && !h0.includes('o palete de 1 m não cabe') && !h0.includes('base do palete'), 'nada da régua do palete PBR');
      assert.ok(h0.includes('<b>Seta verde:</b> do chão até onde dá pra empilhar') && h0.includes('<b>Seta branca:</b> a largura da madeira') && !h0.includes('largura da coluna'), 'a legenda sem coluna nem vão');
      assert.ok(h0.includes('As medidas já preenchidas vieram da medição do Lucas, 22/12 — confira.') && !h0.includes('Copiar de outro prédio'), 'de onde vieram; sem "copiar de outro igual"');
      /* o outro porta-palete de um nível só (o de verdade), com medida: o C-00 não copia dele, nem ele do C-00 (as medidas são outra coisa) */
      const copia = JSON.parse(JSON.stringify(vm.runInContext(`(() => { const um = predios().find((p) => med[p.codigo] && med[p.codigo].tipo === 'palete' && med[p.codigo].niveis === 1 && !med[p.codigo].avulso);
        if (!um) return null; med[um.codigo].situacao = 'parcial'; med['C-00'].situacao = 'completo';
        sel = 'C-00'; const doC00 = iguais().map((p) => p.codigo); sel = um.codigo; const doOutro = iguais().map((p) => p.codigo); return { um: um.codigo, doC00, temC00: doOutro.indexOf('C-00') >= 0 }; })()`, caixa)));
      assert.ok(copia && copia.um, 'há outro porta-palete de um nível só');
      assert.deepStrictEqual([copia.doC00, copia.temC00], [[], false], 'o C-00 não copia de ninguém e ninguém copia dele: ' + JSON.stringify(copia)); }
  }

  /* ═══ E — o sentido de cada rua, lido do desenho da planta (15/12) ═══ */
  {
    const PL = require('../lib/checkout/painel/relatorio-planta-galpao'), MG = require('../lib/checkout/painel/mapa-galpao');
    const geo = PL.geometria(fs.readFileSync(path.join(raiz, 'lib/checkout/painel/planta-galpao.html'), 'utf8')), sen = PL.sentidos(geo);
    assert.deepStrictEqual(sen, { A: { inverte: true, parEmCima: true }, B: { inverte: true, parEmCima: true }, C: { inverte: true, parEmCima: true }, D: { inverte: true, parEmCima: true },
      G: { inverte: false, parEmCima: false }, H: { inverte: false, parEmCima: false }, L: { inverte: true, parEmCima: false }, M: { inverte: true, parEmCima: true }, N: { inverte: true, parEmCima: true }, MZ: { inverte: false, parEmCima: false } },
      'A a D e L a N correm da direita pra esquerda (o 01 do lado da entrada); G e H da esquerda pra direita; a J, a E e a K (em pé no desenho) e a F (um prédio) ficam como sempre');
    const ruas = P.ruas();
    assert.strictEqual(MG.html(ruas, ['A-02']), MG.html(ruas, ['A-02'], {}), 'sem os sentidos: o mapa de sempre (os 🏷️ Endereços e os 📊 Relatórios não mudam)');
    const com = MG.html(ruas, [], sen), sem = MG.html(ruas, []);
    const rua = (h, r) => new RegExp('<section class="rua" data-rua="' + r + '">[\\s\\S]*?</section>').exec(h)[0];
    assert.strictEqual(rua(com, 'J'), rua(sem, 'J'), 'a J (em pé): igual');
    assert.ok(!/cels inv/.test(rua(com, 'G')) && rua(com, 'G').indexOf(':impar"') < rua(com, 'G').indexOf(':par"'), 'a G: como sempre');
    assert.ok(/cels inv/.test(rua(com, 'L')) && rua(com, 'L').includes('◀ ENTRADA'), 'a L: da direita pra esquerda');
    assert.deepStrictEqual(PL.sentidos(null), {});
  }

  /* ═══ C — a ligação ═══ */
  const TELAS = require('../lib/checkout/painel/atalhos-galpao').TELAS;
  assert.ok(TELAS.some((tl) => tl[0] === 'medidas' && tl[2] === '/galpao-medidas' && !tl[3]), 'no menu do WMS, pra todos (no celular o nome; na barra larga o ícone 📏 — 15/12, o dono: "cade o caminho no desktop?")');
  { const A = require('../lib/checkout/painel/atalhos-galpao');
    for (const adm of [false, true]) { const b = A.html('/g', 'localizacao', adm); assert.ok(b.slice(0, b.indexOf('</nav>')).includes('<em>Galpão</em><a href="/g/enderecos">🏷️ Endereços</a><a href="/g/galpao-medidas">📏 Medidas do galpão</a>'), 'o 📏 na barra larga de todas as telas: (22/12) com o nome, no "Mais ▾" (admin=' + adm + ')'); } }
  const arqs = require('../lib/galpao-versao').arquivos().map((a) => a.replace(/\\/g, '/'));
  for (const a of ['lib/galpao-medidas.js', 'lib/checkout/rotas-galpao-medidas.js', 'lib/checkout/painel/medidas-galpao.html', 'lib/checkout/painel/medidas-galpao.js']) {
    assert.ok(arqs.some((f) => f.endsWith(a)), a + ' entra na conta da versão do WMS');
  }
  const ro = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8');
  assert.ok(/require\('\.\/rotas-galpao-medidas'\)\.criar\(/.test(ro) && /await _rotasGalpaoMedidas\(req, res, urlObj, method\)/.test(ro), 'ligada nas empresas do galpão');

  _fim = true;
  console.log('✅ teste-galpao-medidas: OK');
})().catch((e) => { console.error(e); process.exit(1); });
