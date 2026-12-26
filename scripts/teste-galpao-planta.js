'use strict';
/* 01/12 — O MAPA DO GALPÃO NA TELA DE ENDEREÇOS. O dono: "ter esse mapinha na tela… ou só selecionar o A-02 e o A-03 e
   bater pra imprimir que já vem todas as posições desses 2 prédios" — e o que já existia vai pra baixo, "pra caso o
   estoquista quiser 1 endereço só". Prova, com as peças de produção:
   A. a planta (lib/galpao-planta) é a que a equipe mediu em 30/11: os totais da legenda (706 posições de palete, 160 de
      estante, rua por rua), ímpares 01, 03… e pares 02, 04… em cada lado, os níveis de prédios conferidos um a um, o B-01
      e o D-01 com 1 palete, estante sempre 1; quem lê a planta não consegue mexer nela;
   B. os prédios escolhidos → todas as posições, iguais às da faixa digitada (o mesmo formato, a mesma seta), em ordem,
      sem repetir; prédio fora da planta, lista vazia, tetos — recusa com o motivo;
   C. o endereço avulso: existe na planta → sai; nível ou apartamento além do prédio, prédio fora, torto → recusa dizendo
      quantos níveis e apartamentos o prédio tem;
   D. as rotas: a planta com sessão; prévia pelos prédios não cadastra, imprimir cadastra; conflito com o que já está
      colado é recusado nos prédios E no avulso; prédio fora = 400; sem sessão = 401;
   E. o mapa na tela (mapa-galpao.js): marcar/desmarcar, lado e rua inteira (de novo = desmarca), o resumo, o desenho com
      todos os prédios, o marcado aceso, lado sem estrutura, o palete de 1 apartamento avisado;
   F. a página leva o mapa inteiro (o arquivo de produção), carrega a planta ao abrir, e a faixa e o "um endereço só"
      continuam lá embaixo. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-planta-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const G = require('../lib/galpao-enderecos');
const P = require('../lib/galpao-planta');
const M = require('../lib/checkout/painel/mapa-galpao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A ═══ */
  const t = P.totais();
  assert.deepStrictEqual([t.palete, t.estante, t.predios], [710, 165, 137], 'os totais da legenda da planta'   /* 02/12: + o D-22, a estante fina da rua D (6 bandejas); as ruas L, M e N (o L-01 novo, a bandeja no chão) */);
  assert.deepStrictEqual(t.porRua, { A: 168, B: 149, C: 125, D: 139, E: 36, F: 10, G: 34, H: 32, J: 86, K: 18, L: 9, M: 31, N: 35, MZ: 3 });
  const ruas = P.ruas();
  assert.deepStrictEqual(ruas.map((r) => r.rua + ':' + r.tipo).join(' '), 'A:palete B:palete C:palete D:palete E:palete F:palete G:estante H:estante J:palete K:estante L:estante M:estante N:estante MZ:palete', 'sem a rua I');
  for (const r of ruas) {
    /* 22/12 — o PRÉDIO 00 (o C-00: o palete no chão ANTES do C-01, à esquerda): só a rua C tem, é o primeiro do lado ímpar e NÃO empurra
       a numeração — o C-01 continua C-01 (o galpão já está etiquetado) */
    const zero = r.impar.concat(r.par).filter((p) => p.predio === 0);
    assert.deepStrictEqual(zero.map((p) => [p.codigo, p.lado, p.niveis, p.aptos, p.posicoes, p.tipo, r.impar[0].codigo]), r.rua === 'C' ? [['C-00', 'impar', 1, 1, 1, 'palete', 'C-00']] : [], 'o prédio 00 da rua ' + r.rua);
    r.impar.filter((p) => p.predio !== 0).forEach((p, i) => assert.deepStrictEqual([p.predio, p.lado, p.codigo, p.rua, p.tipo], [1 + 2 * i, 'impar', r.rua + '-' + String(1 + 2 * i).padStart(2, '0'), r.rua, r.tipo], 'ímpares em sequência: ' + p.codigo));
    r.par.forEach((p, i) => assert.deepStrictEqual([p.predio, p.lado, p.codigo], [2 + 2 * i, 'par', r.rua + '-' + String(2 + 2 * i).padStart(2, '0')], 'pares em sequência: ' + p.codigo));
    for (const p of r.impar.concat(r.par)) {
      const aptos = r.rua === 'MZ' ? 1 : ['B-01', 'C-00', 'D-01', 'J-02', 'J-08', 'J-10', 'J-15'].includes(p.codigo) ? 1 : p.codigo === 'J-13' ? 3 : P.APTOS_PADRAO[p.tipo];   /* 02/12: o J-02, o J-10 e os paletes no chão J-08 e J-15 têm 1 palete; o J-13, 3 */
      assert.deepStrictEqual([p.aptos, p.posicoes], [aptos, p.niveis * aptos], p.codigo + ': apartamentos');
    }
  }
  assert.deepStrictEqual([P.APTOS_PADRAO.palete, P.APTOS_PADRAO.estante], [2, 1]);
  /* os níveis medidos (30/11), lado a lado com o que a equipe mandou */
  const niveis = (rua, lado) => ruas.find((r) => r.rua === rua)[lado].map((p) => p.niveis).join(',');
  assert.deepStrictEqual([niveis('A', 'impar'), niveis('A', 'par')], ['5,5,5,5,5,5,5,5,3', '6,6,5,5,5,5,2,2,2,3']);   /* 02/12: A-14, A-16 e A-18 com 2 níveis, A-20 com 3 (o dono) */
  assert.deepStrictEqual([niveis('B', 'impar'), niveis('B', 'par')], ['5,5,5,5,5,3,4,3,3,3', '6,6,5,5,5,3,3,3']   /* 02/12: o lado ímpar como o dono conferiu ("Coluna 1 5 níveis … Coluna 10 3 niveis") e o B-04 com 6 níveis (era 7) */);
  assert.deepStrictEqual([niveis('C', 'impar'), niveis('C', 'par')], ['1,4,4,3,3,3,3,3,3,3', '4,4,4,3,3,3,3,3,3,3']);
  assert.deepStrictEqual([niveis('D', 'impar'), niveis('D', 'par')], ['5,4,3,3,3,3,3,3,3,3,3', '4,4,4,3,3,3,3,3,3,3,6']);   /* 02/12: o D-22 (estante, 6 bandejas) */
  assert.deepStrictEqual([niveis('E', 'impar'), niveis('E', 'par'), niveis('F', 'impar'), niveis('F', 'par')], ['6,6', '6', '5', '']);
  /* a seta da E desce (01/12): a fileira do banheiro é a esquerda de quem desce — E-01 e E-03; o porta-palete é o E-02 */
  assert.deepStrictEqual(['E-01', 'E-02', 'E-03', 'E-04'].map((c) => { const p = P.predio(c); return p && p.lado + ':' + p.niveis + 'x' + p.aptos; }), ['impar:6x2', 'par:6x2', 'impar:6x2', null]);
  assert.deepStrictEqual([niveis('G', 'impar'), niveis('G', 'par'), niveis('H', 'impar'), niveis('H', 'par')], ['4,5,5,4', '4,4,4,4', '4,4,4,4', '4,4,4,4']);
  assert.deepStrictEqual([niveis('J', 'impar'), niveis('J', 'par')], ['3,3,3,3,3,3,2,1', '3,3,3,1,3,3,3,3,3'])   /* 02/12: o J-13 (2 níveis) e o J-15 (o palete no chão); no par, o palete no chão é o J-08 e o resto andou uma casa */;
  assert.deepStrictEqual([niveis('K', 'impar'), niveis('K', 'par'), niveis('L', 'impar'), niveis('L', 'par'), niveis('M', 'impar'), niveis('M', 'par'), niveis('N', 'impar'), niveis('N', 'par')],
    ['6,6,6', '', '1,4,4', '', '5,4,4', '6,6,6', '6,6,6', '6,5,6']);
  /* 02/12 — "L-08 e L-10 o estoquista marcou errado, na verdade tá em outra rua … aí vai ser rua L, M mudando de posição, e uma
     nova N embaixo" … "tem um chão antes … ele então é o L-01. Daí vem depois as duas estantes L-03, e L-05 ambas com 4 níveis":
     a L nova só tem o lado ímpar (a bandeja no chão + as duas estantes de 4); a M é a L de antes sem o L-08/L-10; a N é a M de antes */
  assert.deepStrictEqual(['L-01', 'L-03', 'L-05', 'M-01', 'M-02', 'M-06', 'N-01', 'N-04'].map((c) => { const p = P.ruas().flatMap((r) => r.impar.concat(r.par)).find((x) => x.codigo === c); return c + ':' + p.niveis + 'x' + p.aptos + ':' + p.tipo; }),
    ['L-01:1x1:estante', 'L-03:4x1:estante', 'L-05:4x1:estante', 'M-01:5x1:estante', 'M-02:6x1:estante', 'M-06:6x1:estante', 'N-01:6x1:estante', 'N-04:5x1:estante']);
  assert.deepStrictEqual(['L-02', 'L-07', 'M-08', 'M-10', 'N-07'].map((c) => P.enderecosDosPredios([c]).erro), ['L-02', 'L-07', 'M-08', 'M-10', 'N-07'].map((c) => 'não está na planta do galpão: ' + c), 'o L-02 (agora M-02), o M-08/M-10 (eram L-08/L-10, agora L-03/L-05): não existem');
  assert.deepStrictEqual(P.enderecosDosCodigos(['L-01-02-01']).erro, 'L-01-02-01 não existe: o prédio L-01 tem 1 nível e 1 apartamento por nível', 'o L-01 é a bandeja no chão');
  /* quem lê não mexe na planta */
  ruas[0].impar[0].niveis = 99; ruas[0].impar.length = 0;
  assert.deepStrictEqual([P.ruas()[0].impar[0].niveis, P.predio('A-01').niveis], [5, 5]);
  const pa = P.predio('a-1'); pa.niveis = 1;
  assert.strictEqual(P.predio('A-01').niveis, 5);
  assert.deepStrictEqual([P.predio('A-1').codigo, P.predio(' b-04 ').niveis, P.predio('A-99'), P.predio('A-01-01-01'), P.predio(null), P.predio('I-01')], ['A-01', 6, null, null, null, null]);   /* 02/12: o B-04 com 6 níveis */

  /* ═══ B ═══ */
  let r = P.enderecosDosPredios(['a-2', 'A-03', 'B-01']);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.enderecos.length, 6 * 2 + 5 * 2 + 5 * 1, 'A-02 (6×2) + A-03 (5×2) + B-01 (5×1)');
  assert.deepStrictEqual(r.enderecos.slice(0, 4).map((e) => e.codigo + ' ' + e.seta), ['A-02-01-01 baixo', 'A-02-01-02 baixo', 'A-02-02-01 cima', 'A-02-02-02 cima'], 'de baixo pra cima, esquerda e direita; o chão do porta-palete com ▼');
  assert.deepStrictEqual(r.enderecos.filter((e) => e.rua === 'B').map((e) => e.codigo), ['B-01-01-01', 'B-01-02-01', 'B-01-03-01', 'B-01-04-01', 'B-01-05-01'], 'B-01: 1 palete só');
  /* o mesmo formato da faixa digitada (as peças de impressão e o cadastro não distinguem de onde veio) */
  assert.deepStrictEqual(P.enderecosDosPredios(['C-05']).enderecos, G.gerarFaixa({ tipo: 'palete', rua: 'C', predioDe: 5, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos);
  assert.deepStrictEqual(P.enderecosDosPredios(['G-03']).enderecos, G.gerarFaixa({ tipo: 'estante', rua: 'G', predioDe: 3, nivelDe: 1, nivelAte: 5 }).enderecos, 'estante: 1 por bandeja, ▲');
  /* em ordem de rua e prédio, seja qual for a ordem dos toques; tocado duas vezes conta uma */
  r = P.enderecosDosPredios(['M-02', 'B-01', 'A-20', 'a-20', 'A-02']);
  assert.deepStrictEqual([...new Set(r.enderecos.map((e) => e.rua + '-' + String(e.predio).padStart(2, '0')))], ['A-02', 'A-20', 'B-01', 'M-02']);
  assert.strictEqual(r.enderecos.length, 12 + 6 + 5 + 6);   /* A-02 6×2 · A-20 3×2 (02/12: era 6 níveis) · B-01 5×1 · M-02 6×1 (02/12: era o L-02) */
  assert.deepStrictEqual(P.enderecosDosPredios(['A-02', 'Z-01', 'A-99', 'I-01']), { ok: false, erro: 'não está na planta do galpão: Z-01, A-99, I-01' }, 'nada sai se um prédio está fora');
  assert.deepStrictEqual(P.enderecosDosPredios(['Z-1', 'Z-2', 'Z-3', 'Z-4', 'Z-5', 'Z-6', 'Z-7']).erro, 'não está na planta do galpão: Z-1, Z-2, Z-3, Z-4, Z-5 (e mais 2)');
  for (const x of [[], null, 'A-02', { 0: 'A-02' }]) assert.deepStrictEqual(P.enderecosDosPredios(x), { ok: false, erro: 'escolha pelo menos um prédio no mapa' });
  assert.ok(/mais de 200 prédios/.test(P.enderecosDosPredios(new Array(201).fill('A-02')).erro), 'teto de prédios');
  const abc = P.ruas().filter((x) => 'ABC'.includes(x.rua)).flatMap((x) => x.impar.concat(x.par)).map((p) => p.codigo);
  assert.ok(/mais de 400 etiquetas/.test(P.enderecosDosPredios(abc).erro), 'teto de etiquetas (A+B+C = 441)');
  assert.strictEqual(P.enderecosDosPredios(abc.filter((c) => c[0] !== 'C')).enderecos.length, 317, 'A+B = 317 cabe');

  /* ═══ C ═══ */
  assert.deepStrictEqual(P.enderecosDosCodigos(['a-2-6-2', 'LOC-A-02-06-02']), { ok: true, enderecos: [{ rua: 'A', predio: 2, nivel: 6, apto: 2, codigo: 'A-02-06-02', tipo: 'palete', seta: 'cima' }] });
  assert.deepStrictEqual(P.enderecosDosCodigos(['M-04-05-01']).enderecos[0].tipo, 'estante');
  assert.deepStrictEqual(P.enderecosDosCodigos(['B-04-07-01']), { ok: false, erro: 'B-04-07-01 não existe: o prédio B-04 tem 6 níveis e 2 apartamentos por nível' }, '02/12: o nível 07 do B-04 saiu');
  assert.strictEqual(P.enderecosDosCodigos(['B-04-06-02']).enderecos[0].codigo, 'B-04-06-02');
  /* 02/12: o lado ímpar da B com 10 prédios (o B-09 com 5 níveis, o B-19 com 3) e o J-02 com 1 palete só */
  assert.deepStrictEqual(['B-09', 'B-13', 'B-19', 'J-02'].map((c) => { const p = P.predio(c); return [p.lado, p.niveis, p.aptos, p.posicoes]; }), [['impar', 5, 2, 10], ['impar', 4, 2, 8], ['impar', 3, 2, 6], ['par', 3, 1, 3]]);
  assert.deepStrictEqual(P.enderecosDosCodigos(['B-09-05-02', 'B-19-03-02']).enderecos.map((e) => e.codigo), ['B-09-05-02', 'B-19-03-02']);
  assert.deepStrictEqual(P.enderecosDosCodigos(['B-19-04-01']), { ok: false, erro: 'B-19-04-01 não existe: o prédio B-19 tem 3 níveis e 2 apartamentos por nível' });
  assert.deepStrictEqual(P.enderecosDosCodigos(['J-02-01-02']), { ok: false, erro: 'J-02-01-02 não existe: o prédio J-02 tem 3 níveis e 1 apartamento por nível' });
  assert.deepStrictEqual(P.enderecosDosCodigos(['J-10-03-02', 'L-05-05-01']).erro, 'J-10-03-02 não existe: o prédio J-10 tem 3 níveis e 1 apartamento por nível', '02/12: o J-10 (era o J-08) com 1 palete');
  assert.deepStrictEqual([P.enderecosDosPredios(['J-08']).enderecos.map((e) => e.codigo), P.predio('J-18').niveis], [['J-08-01-01'], 3], '02/12: o J-08 é o palete no chão; o lado par vai até o J-18');
  assert.deepStrictEqual(P.enderecosDosCodigos(['L-05-05-01']).erro, 'L-05-05-01 não existe: o prédio L-05 tem 4 níveis e 1 apartamento por nível', '02/12: o L-05 com 4 níveis');
  assert.deepStrictEqual(P.enderecosDosPredios(['J-02']).enderecos.map((e) => e.codigo), ['J-02-01-01', 'J-02-02-01', 'J-02-03-01']);
  /* 02/12: depois do J-11, o J-13 (2 níveis × 3 paletes) e o J-15 (o palete no chão, no fundo: 1 nível, 1 palete) */
  assert.deepStrictEqual(P.enderecosDosPredios(['J-13', 'J-15']).enderecos.map((e) => e.codigo), ['J-13-01-01', 'J-13-01-02', 'J-13-01-03', 'J-13-02-01', 'J-13-02-02', 'J-13-02-03', 'J-15-01-01']);
  assert.deepStrictEqual(P.enderecosDosCodigos(['J-15-02-01']).erro, 'J-15-02-01 não existe: o prédio J-15 tem 1 nível e 1 apartamento por nível'   /* o palete no chão: "1 nível" */);
  assert.deepStrictEqual(P.enderecosDosCodigos(['D-21-01-02']).enderecos[0].seta, 'baixo');
  assert.deepStrictEqual(P.enderecosDosCodigos(['A-02-07-01']).erro, 'A-02-07-01 não existe: o prédio A-02 tem 6 níveis e 2 apartamentos por nível');
  assert.deepStrictEqual(P.enderecosDosCodigos(['B-01-01-02']).erro, 'B-01-01-02 não existe: o prédio B-01 tem 5 níveis e 1 apartamento por nível');
  assert.deepStrictEqual(P.enderecosDosCodigos(['G-01-01-02']).erro, 'G-01-01-02 não existe: o prédio G-01 tem 4 níveis e 1 apartamento por nível', 'estante: só apartamento 01');
  assert.deepStrictEqual(P.enderecosDosCodigos(['Z-09-01-01']).erro, 'o prédio Z-09 não está na planta do galpão');
  assert.deepStrictEqual(P.enderecosDosCodigos(['A-02-01-01', 'torto']).erro, 'endereço inválido (ex.: A-03-02-01)', 'um torto recusa o pedido inteiro');
  for (const x of [[], null, 'A-02-01-01']) assert.deepStrictEqual(P.enderecosDosCodigos(x).erro, 'diga o endereço (ex.: A-03-02-01)');
  assert.ok(/mais de 400/.test(P.enderecosDosCodigos(new Array(401).fill('A-02-01-01')).erro));

  /* ═══ D ═══ */
  const R = require('../lib/checkout/rotas-enderecos');
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, JSON.stringify({ enderecos: {} }));
    const marca = require(path.join(raiz, pasta, 'painel-marca.js'));
    const prefixo = '/' + pasta;
    const h = R.criar({ prefixo, marca, readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'ok' ? { nome: 'ana' } : null),
      json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => Date.parse('2026-12-01T12:00:00Z') });
    const chama = async (method, caminho, cookie, corpo) => {
      const res = { writeHead(st) { this.st = st; }, end(b) { this.corpo = b; } };
      await h({ headers: { cookie }, corpo }, res, new URL('http://x' + caminho), method);
      return res;
    };
    let x = await chama('GET', prefixo + '/enderecos-planta', null);
    assert.deepStrictEqual([x.st, x.o.erro], [401, 'precisa estar logado'], pasta + ': a planta pede sessão');
    x = await chama('GET', prefixo + '/enderecos-planta', 'ok');
    assert.deepStrictEqual([x.st, x.o.ok, x.o.ruas, x.o.totais], [200, true, P.ruas(), P.totais()], pasta + ': a planta inteira');
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { predios: ['A-03'] });
    assert.deepStrictEqual([x.st, x.o.enderecos.length, 'novos' in x.o, G.buscar('A-03-01-01').endereco], [200, 10, false, null], pasta + ': a prévia pelos prédios não cadastra');
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { predios: ['A-03', 'G-01'], registrar: true });
    assert.deepStrictEqual([x.st, x.o.enderecos.length, x.o.novos, x.o.ja], [200, 14, 14, 0], pasta + ': imprimir pelos prédios cadastra');
    assert.deepStrictEqual([G.buscar('A-03-05-02').endereco.criado_por, G.buscar('G-01-04-01').endereco.tipo], ['ana', 'estante']);
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { predios: ['A-03', 'A-05'], registrar: true });
    assert.deepStrictEqual([x.o.novos, x.o.ja], [10, 10], pasta + ': o que já existe fica');
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { predios: ['A-03', 'Q-01'] });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'não está na planta do galpão: Q-01'], pasta + ': prédio fora');
    /* um prédio colado como outra estrutura (pela faixa digitada) recusa nos prédios E no avulso, na prévia e no imprimir */
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { registrar: true, faixa: { tipo: 'estante', rua: 'C', predioDe: 7, nivelDe: 1 } });
    assert.strictEqual(x.st, 200);
    for (const corpo of [{ predios: ['C-07'] }, { predios: ['C-07'], registrar: true }, { codigos: ['C-07-02-02'] }, { codigos: ['C-07-02-02'], registrar: true }]) {
      x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', corpo);
      assert.deepStrictEqual([x.st, x.o.conflitos, 'enderecos' in x.o], [409, ['o prédio C-07 já está cadastrado como ESTANTE'], false], pasta + ': conflito ' + JSON.stringify(corpo));
    }
    assert.strictEqual(G.buscar('C-07-02-02').endereco, null, 'o conflito não cadastrou');
    /* o avulso: existe na planta → prévia e imprimir; fora da planta → 400 */
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { codigos: ['D-20-03-02'] });
    assert.deepStrictEqual([x.st, x.o.enderecos.map((e) => e.codigo), G.buscar('D-20-03-02').endereco], [200, ['D-20-03-02'], null], pasta + ': prévia do avulso');
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { codigos: ['D-20-03-02'], registrar: true });
    assert.deepStrictEqual([x.st, x.o.novos, G.buscar('D-20-03-02').endereco.tipo], [200, 1, 'palete'], pasta + ': imprimir o avulso cadastra só ele');
    assert.strictEqual(G.buscar('D-20-03-01').endereco, null, 'só ele');
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { codigos: ['D-20-04-01'] });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'D-20-04-01 não existe: o prédio D-20 tem 3 níveis e 2 apartamentos por nível']);
    /* a faixa digitada continua igual */
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { faixa: { tipo: 'palete', rua: 'C', predioDe: 1, nivelDe: 1, aptos: 1 } });
    assert.deepStrictEqual([x.st, x.o.enderecos.map((e) => e.codigo)], [200, ['C-01-01-01']], pasta + ': a faixa');
  }

  /* ═══ E ═══ */
  const pr = P.ruas();
  assert.deepStrictEqual(M.grupo(pr, 'E', 'impar'), ['E-01', 'E-03']);
  assert.deepStrictEqual(M.grupo(pr, 'E', 'par'), ['E-02']);
  assert.deepStrictEqual(M.grupo(pr, 'E', 'todos'), ['E-01', 'E-03', 'E-02']);
  assert.deepStrictEqual([M.grupo(pr, 'F', 'par'), M.grupo(pr, 'I', 'todos'), M.grupo(null, 'A', 'todos')], [[], [], []]);
  let sel = M.alternar([], 'A-02');
  sel = M.alternar(sel, 'A-04');
  assert.deepStrictEqual(sel, ['A-02', 'A-04']);
  assert.deepStrictEqual(M.alternar(sel, 'A-02'), ['A-04'], 'tocar de novo desmarca');
  assert.deepStrictEqual(sel, ['A-02', 'A-04'], 'sem mexer na seleção anterior');
  sel = M.marcarGrupo(['A-02'], M.grupo(pr, 'E', 'impar'));
  assert.deepStrictEqual(sel, ['A-02', 'E-01', 'E-03'], 'o lado marca o que falta');
  assert.deepStrictEqual(M.marcarGrupo(['E-01'], M.grupo(pr, 'E', 'impar')), ['E-01', 'E-03'], 'meio marcado: completa');
  assert.deepStrictEqual(M.marcarGrupo(sel, M.grupo(pr, 'E', 'impar')), ['A-02'], 'todo marcado: o mesmo botão desmarca');
  assert.deepStrictEqual(M.marcarGrupo(['A-02'], []), ['A-02']);
  assert.deepStrictEqual(M.resumo(pr, ['A-02', 'A-03', 'B-01', 'Z-01']), { predios: 3, posicoes: 27 }, 'o resumo bate com o que o servidor gera');
  assert.deepStrictEqual([M.texto(M.resumo(pr, [])), M.texto({ predios: 1, posicoes: 1 }), M.texto(M.resumo(pr, ['A-02', 'A-03']))], ['nenhum prédio escolhido', '1 prédio · 1 posição', '2 prédios · 22 posições']);
  assert.deepStrictEqual(M.resumo(pr, M.grupo(pr, 'A', 'todos')).posicoes, 168, 'a rua inteira');
  /* o formato que a escolha pede: só estante → a pequena 4×2,5 (01/12); porta-palete, misturado ou nada → 10×15 */
  assert.deepStrictEqual([M.tamanhoPadrao(pr, ['G-01', 'K-03', 'M-06']), M.tamanhoPadrao(pr, ['G-01', 'A-02']), M.tamanhoPadrao(pr, ['A-02']),
    M.tamanhoPadrao(pr, []), M.tamanhoPadrao(pr, ['G-01', 'Z-01']), M.tamanhoPadrao(null, ['G-01'])], ['4x2.5', '10x15', '10x15', '10x15', '10x15', '10x15']);
  const hm = M.html(pr, ['A-02', 'B-01']);
  const botoes = [...hm.matchAll(/data-predio="([^"]+)" aria-pressed="(true|false)"/g)];
  assert.deepStrictEqual(botoes.length, 137, 'um botão por prédio');   /* (22/12: + o C-00, o palete no chão antes do C-01) */
  assert.deepStrictEqual(botoes.filter((b) => b[2] === 'true').map((b) => b[1]), ['A-02', 'B-01'], 'aceso só o que está marcado');
  assert.deepStrictEqual([...hm.matchAll(/data-grupo="([^"]+)"/g)].map((m) => m[1]).filter((g) => g[0] === 'F' || g[0] === 'E'), ['E:todos', 'E:impar', 'E:par', 'F:todos', 'F:impar'], 'lado vazio não tem botão');
  assert.ok(/direita · pares: sem estrutura deste lado/.test(hm.slice(hm.indexOf('data-rua="F"'), hm.indexOf('data-rua="G"'))), 'a rua F avisa o lado vazio');
  assert.ok(/data-predio="B-01"[^>]*><b>B-01<\/b><small>5 nív · 1 pal<\/small>/.test(hm) && /data-predio="B-03"[^>]*><b>B-03<\/b><small>5 nív<\/small>/.test(hm), 'o palete de 1 apartamento avisado');
  assert.ok(/data-predio="G-03"[^>]*><b>G-03<\/b><small>5 nív<\/small>/.test(hm), 'estante sem aviso');
  assert.ok(hm.indexOf('data-predio="A-01"') < hm.indexOf('RUA A ▶') && hm.indexOf('RUA A ▶') < hm.indexOf('data-predio="A-02"'), 'ímpares em cima do corredor, pares embaixo');
  assert.ok(/title="A-02: 6 níveis × 2 = 12 posições"/.test(hm));
  assert.strictEqual(M.html([{ rua: '<b>', tipo: 'palete', posicoes: 0, impar: [], par: [] }], []).includes('<b>RUA <b>'), false, 'escapa');

  /* ═══ F ═══ */
  const tela = require('../lib/checkout/painel/enderecos');
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const html = tela.renderizar(require(path.join(raiz, pasta, 'painel-marca.js')));
    assert.ok(html.includes(fs.readFileSync(path.join(raiz, 'lib/checkout/painel/mapa-galpao.js'), 'utf8')), pasta + ': o mapa é o arquivo de produção inteiro');
    assert.strictEqual(html.split('raiz.MapaGalpao = api').length - 1, 1, pasta + ': uma vez');
    assert.ok(!html.includes('{{MAPA_JS}}') && html.includes('id="mapa"') && /\ncarregarMapa\(\);\n/.test(html), pasta + ': a tela abre carregando a planta');
    /* 02/12 — os quadros viraram ABAS (o esquema do Mapeamento): o mapa é a primeira e é a que abre; a faixa e o um-só são as seguintes */
    const iMapa = html.indexOf('<div class="carta" data-painel="mapa">'), iFaixa = html.indexOf('<div class="carta" data-painel="faixa" hidden>'), iUm = html.indexOf('<div class="carta" data-painel="um" hidden>');
    assert.ok(iMapa > 0 && iMapa < iFaixa && iFaixa < iUm && html.indexOf('✍️ Gerar por faixa') > iFaixa && html.indexOf('🔁 Um endereço só') > iUm, pasta + ': o mapa primeiro (aberto), a faixa e o um-só nas abas seguintes');
    /* o "um endereço só" que ainda não foi cadastrado sai pela planta (e o imprimir cadastra antes); a ordem das respostas
       atrasadas é a scripts/teste-galpao-planta-tela.js, rodando este mesmo script */
    assert.ok(/api\('\/enderecos-gerar', \{ codigos: \[j\.codigo\], registrar: false \}\)/.test(html) && /if \(novo\) \{ await api\('\/enderecos-gerar', \{ codigos: \[alvo\.codigo\], registrar: true \}\)/.test(html), pasta + ': o avulso pela planta');
    assert.ok(/const corpo = \{ predios: selecao\.slice\(\) \}/.test(html) && /const \{ corpo, tamanho \} = mapaAtual;[\s\S]{0,200}gerarEImprimir\(corpo, tamanho, UI_MAPA\)/.test(html), pasta + ': o mapa imprime os prédios marcados');
  }
  /* um "</script" dentro do mapa ou da etiqueta fecharia o <script> da página no meio: a montagem recusa (a peça de produção
     lendo um arquivo com o texto a mais — o require novo não leva o que a de cima já guardou) */
  { const caminho = require.resolve('../lib/checkout/painel/enderecos'), marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
    for (const [qual, erro] of [['mapa-galpao.js', /o mapa do galpão fecharia o <script> da tela/], ['etiqueta-endereco.js', /o desenho da etiqueta fecharia o <script> da tela/],
      ['planta-galpao.html', /o desenho da planta tem <script> ou marcador/]]) {
      const ler = fs.readFileSync;
      delete require.cache[caminho];
      fs.readFileSync = function (f, ...resto) { const t = ler.call(fs, f, ...resto); return path.basename(String(f)) === qual ? t + '\n/* </script> */' : t; };
      try { assert.throws(() => require(caminho).renderizar(marca), erro, qual); }
      finally { fs.readFileSync = ler; delete require.cache[caminho]; }
    }
    assert.ok(require(caminho).renderizar(marca).includes('raiz.MapaGalpao = api'), 'sem o texto a mais, monta');
  }

  /* ═══ G ═══ a planta clicável (01/12): o desenho gerado tem UM botão por prédio da planta em dados (e nenhum a mais), cada um
     dentro da moldura do galpão, e um botão por nome de rua; a página leva o desenho uma vez */
  { const des = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/planta-galpao.html'), 'utf8');
    const bts = [...des.matchAll(/<button type="button" class="pl" data-predio="([^"]+)" aria-label="([^"]+)" aria-pressed="false" style="left: (\d+)px; top: (\d+)px; width: (\d+)px; height: (\d+)px"><\/button>/g)];
    const doDesenho = bts.map((m) => m[1]).sort(), dosDados = P.ruas().flatMap((r) => r.impar.concat(r.par)).map((p) => p.codigo).sort();
    assert.deepStrictEqual(doDesenho, dosDados, 'o desenho e a planta em dados têm os mesmos prédios, uma vez cada');
    assert.strictEqual((des.match(/class="pl"/g) || []).length, bts.length, 'nenhum botão de prédio fora do formato');
    const [mx, my, mw, mh] = /data-moldura="(\d+) (\d+) (\d+) (\d+)"/.exec(des).slice(1).map(Number);
    const fora = bts.filter((m) => { const [x, y, w, h] = m.slice(3).map(Number); return m[2] !== m[1] || w < 20 || h < 20 || x < mx || y < my || x + w > mx + mw || y + h > my + mh; }).map((m) => m[1]);
    assert.deepStrictEqual(fora, [], 'cada botão dentro do galpão e grande o bastante');
    /* 03/12 — o dono: "arruma esse canto direito, tá sobrando a lateral direita": a moldura acaba logo depois do que está
       desenhado mais à direita (o estacionamento e os portões), com a mesma folga do lado esquerdo */
    { const cx = [...des.matchAll(/left: (-?[\d.]+)px; top: (-?[\d.]+)px; width: ([\d.]+)px; height: ([\d.]+)px/g)].map((m) => m.slice(1).map(Number)).filter(([x, , w]) => !(x === mx && w === mw));
      const dir = mx + mw - Math.max(...cx.map((c) => c[0] + c[2])), esq = Math.min(...cx.map((c) => c[0])) - mx;
      assert.ok(dir >= 4 && dir <= 16 && Math.abs(dir - esq) <= 4, 'a folga da direita (' + dir + ') como a da esquerda (' + esq + ')'); }
    /* 03/12 — o dono: "faz esse tracinho verde da rua C começar ali a partir da lateral direita de C-02, q aí fica igual ao
       início da rua B": a seta da C começa na lateral direita do C-02 do MESMO jeito que a da B na do B-01 */
    { const seta = (r) => { const m = new RegExp('aria-label="Rua ' + r + ': a numeração cresce para a esquerda"[^>]*style="position: absolute; left: (\\d+)px; top: \\d+px; width: (\\d+)px').exec(des); return Number(m[1]) + Number(m[2]); };
      const direita = (c) => { const m = bts.find((b) => b[1] === c); return Number(m[3]) + Number(m[5]); };
      const b = seta('B') - direita('B-01'), c = seta('C') - direita('C-02');
      assert.ok(Math.abs(b - c) <= 1 && Math.abs(c) <= 6, 'o começo da seta: B ' + b + ' do B-01, C ' + c + ' do C-02'); }
    assert.deepStrictEqual([...des.matchAll(/class="pl-rua" data-grupo="([^"]+):todos"/g)].map((m) => m[1]).sort(), P.ruas().map((r) => r.rua).sort(), 'um nome clicável por rua');
    assert.ok(!/<\/?script|\{\{|Planta de endereçamento do galpão<\/h1>|COMO LER O ENDEREÇO/.test(des), 'sem script, sem marcador, sem título e sem legenda');
    /* 01/12 — no tema escuro (opção 3): nenhuma cor clara do desenho; o que é fora do estoque (6 áreas) listrado */
    const TEMA = require('./gerar-planta-tela').TEMA;
    assert.deepStrictEqual(Object.keys(TEMA).filter((c) => TEMA[c] !== c && des.toUpperCase().includes(c)), [], 'o desenho gerado está no tema escuro');
    assert.strictEqual((des.match(/repeating-linear-gradient\(135deg, rgba\(141,154,184,\.15\)/g) || []).length, 6, 'estacionamento, portão, 2 portões, insumos e banheiro listrados');
    /* 02/12 — e o mezanino (do A-17 até o C-17) riscado de outro jeito, pra não confundir com o que é fora do estoque */
    assert.strictEqual((des.match(/repeating-linear-gradient\(135deg, #33405e 0 2px/g) || []).length, 1, 'o mezanino riscado');
    /* 01/12 — a conta do zoom da planta (as duas telas usam a mesma): sem escolha, a automática de sempre (nunca abaixo de
       55%); 'inteira' = o galpão todo na largura; número = entre a largura da tela e 160% */
    { const M2 = require('../lib/checkout/painel/mapa-galpao');
      /* (sem a altura da tela: como era — só a largura, sem passar do tamanho natural e sem achatar; sobrando largura,
         estica até 160%) */
      assert.deepStrictEqual([M2.escalaPlanta(946, 1184, null), M2.escalaPlanta(360, 1184, null), M2.escalaPlanta(2000, 1184, null), M2.escalaPlanta(1500, 1184, null)],
        [{ k: 946 / 1184, caber: 946 / 1184, ex: 1, ey: 1 }, { k: 0.55, caber: 360 / 1184, ex: 1, ey: 1 }, { k: 1, caber: 1, ex: 1.6, ey: 1 }, { k: 1, caber: 1, ex: 1500 / 1184, ey: 1 }], 'automática');
      assert.deepStrictEqual([M2.escalaPlanta(360, 1184, 'inteira').k, M2.escalaPlanta(2000, 1184, 'inteira').k], [360 / 1184, 1], 'inteira: a largura da tela, nunca maior que o desenho');
      assert.deepStrictEqual([M2.escalaPlanta(360, 1184, 0.44).k, M2.escalaPlanta(360, 1184, 0.1).k, M2.escalaPlanta(360, 1184, 9).k, M2.escalaPlanta(360, 1184, NaN).k, M2.ZOOM_MAX],
        [0.44, 360 / 1184, 1.6, 0.55, 1.6], 'número: preso entre a largura da tela e o teto; lixo = automática');
      /* ═══ 01/12 (6) — o dono, no notebook: "tenta fazer a planta caber na tela. sem precisar rolar pra baixo. tem como?
         e deixar ela mais larga também" ═══ */
      { const MW = 1184, MH = 947, E = (W, zoom, livre) => M2.escalaPlanta(W, MW, zoom, livre, MH), perto = (a, b) => Math.abs(a - b) < 1e-9;
        assert.deepStrictEqual([M2.ESTICA_MAX, M2.ACHATA_MIN, M2.ZOOM_MAX], [1.6, 0.87, 1.6]);
        /* falta POUCA altura (até 13%): só achata — as letras ficam no tamanho natural (k = 1) — e estica na largura */
        assert.deepStrictEqual(E(2128, 'inteira', 900), { k: 1, caber: 1, ex: 1.6, ey: 900 / MH });
        /* falta mais: achata até o limite e o resto encolhe tudo junto. A tela dele (801 livres de 947) */
        let r = E(2128, 'inteira', 801);
        assert.ok(r.ey === 0.87 && perto(r.k, 801 / MH / 0.87) && r.caber === r.k && r.ex === 1.6, JSON.stringify(r));
        /* sobra altura: nada achata e a planta CRESCE além do natural, até 160% — ou até a largura acabar */
        assert.deepStrictEqual([E(4000, 'inteira', 1500), E(4000, 'inteira', 3000), E(1500, 'inteira', 3000)],
          [{ k: 1500 / MH, caber: 1500 / MH, ex: 1.6, ey: 1 }, { k: 1.6, caber: 1.6, ex: 1.6, ey: 1 }, { k: 1500 / MW, caber: 1500 / MW, ex: 1, ey: 1 }]);
        /* a largura manda quando é ela que falta: não estica */
        r = E(1000, 'inteira', 801);
        assert.ok(perto(r.k, 1000 / MW) && r.ex === 1 && r.ey === 0.87, JSON.stringify(r));
        /* o automático não desce de 55% (aí rola); o zoom escolhido fica entre o "cabe" e 160% — e o que estica diminui
           conforme a planta vai ocupando a largura */
        assert.deepStrictEqual([E(700, null, 300).k, E(700, null, 300).ex, E(2128, 1.3, 801).k, E(2128, 1.3, 801).ex, E(2128, 0.2, 801).k === E(2128, 'inteira', 801).k, E(2128, 9, 801)],
          [0.55, 700 / MW / 0.55, 1.3, 2128 / MW / 1.3, true, { k: 1.6, caber: 801 / MH / 0.87, ex: 2128 / MW / 1.6, ey: 0.87 }]);
        /* a planta fora da tela (largura 0): nada de NaN indo pro desenho */
        assert.deepStrictEqual([M2.escalaPlanta(0, MW, 'inteira'), E(0, 'inteira', 801).ex], [{ k: 0, caber: 0, ex: 1, ey: 1 }, 1]);
        /* A PROPRIEDADE: em "inteira", com altura, a planta desenhada (largura × ex × k por altura × ey × k) cabe SEMPRE no
           espaço dado — e encosta em pelo menos um dos dois lados quando não bateu no teto de 160% */
        for (const W of [900, 1184, 1300, 1854, 2128, 3000, 5000]) for (const L of [460, 520, 586, 700, 801, 947, 1100, 1600, 2400]) {
          const x = E(W, 'inteira', L), larg = MW * x.ex * x.k, alt = MH * x.ey * x.k;
          assert.ok(larg <= W + 1e-6 && alt <= L + 1e-6, 'não cabe: ' + W + '×' + L + ' → ' + larg + '×' + alt);
          assert.ok(x.k === 1.6 || Math.abs(alt - L) < 1e-6 || Math.abs(MW * x.k - W) < 1e-6, 'sobrou espaço sem motivo: ' + W + '×' + L + ' ' + JSON.stringify(x));
          assert.ok(x.ex >= 1 && x.ex <= 1.6 && x.ey >= 0.87 && x.ey <= 1 && x.k <= 1.6, JSON.stringify(x));
        }
        /* quanta altura a planta tem: só na tela larga (900 pra cima); o que sobra da 1ª tela se der pra caber legível
           (55% × 87% do desenho = 453 px); senão uma tela inteira; nem isso, 0 (= só a largura). A folga do fim é 64 */
        const A = (jan, topo, larg) => M2.alturaLivre(jan, topo, MH, larg);
        assert.deepStrictEqual([A(1173, 308, 2194), A(950, 308, 1920), A(650, 308, 1366), A(480, 308, 1366), A(1000, 2500, 1400), A(826, 308, 1280), A(825, 308, 1280), A(517, 0, 1280), A(518, 0, 1280)],
          [801, 578, 586, 0, 936, 454, 761, 0, 454], 'tela larga (as viradas: 454 livres embaixo do título já servem; 453 não — aí é a tela inteira; janela de 517 nem isso)');
        assert.deepStrictEqual([A(1173, 308, 899), A(800, 300, 390), A(1173, 308, undefined), A(undefined, 308, 1400), A(1173, undefined, 1400), A(1173, 308, 900)], [0, 0, 0, 0, 1109, 801], 'tela estreita ou medida que não veio');
      }
      /* o desenho que ESTICA e ACHATA: posição e tamanho na horizontal × --ex, na vertical × --ey; o resto igual */
      { const e = M2.esticavel(des), n = (s, re) => (s.match(re) || []).length;
        assert.deepStrictEqual([n(des, /[\s;"]left: -?\d+px/g), n(des, /[\s;"]width: \d+px/g), n(des, /[\s;"]top: -?\d+px/g), n(des, /[\s;"]height: \d+px/g)], [474, 475, 474, 475], 'o desenho gerado tem tudo em px'   /* 02/12: o B-19 (a divisória, o rótulo e o botão); o J-13 e o J-15 (duas divisórias, dois rótulos, dois botões); as ruas L/M/N (+3 divisórias −4, +3 rótulos −2, o corredor da L nova com faixa, seta e nome, o botão do L-01 e o da rua N; a parede de trás da J par; o mezanino, o corredor do A-17, a 2ª estrutura da A ímpar −1 divisória, a passagem pra G/H, rótulo e seta; 03/12: a parede da frente) */);
        assert.deepStrictEqual([n(e, /(?:left|width): calc\(var\(--ex, 1\) \* -?\d+px\)/g), n(e, /(?:top|height): calc\(var\(--ey, 1\) \* -?\d+px\)/g), n(e, /[\s;"](?:left|width|top|height): -?\d/g)], [949, 949, 0], 'cada posição e cada tamanho, no eixo certo; nenhum px fixo sobrou');
        assert.strictEqual(e.replace(/calc\(var\(--e[xy], 1\) \* (-?\d+px)\)/g, '$1'), des, 'tirando o multiplicador, é o MESMO desenho (nada mais mudou)');
        assert.deepStrictEqual([n(e, /stroke-width: \d/g), n(e, /(?:padding-(?:left|top|right|bottom)|line-height|stroke-width|font-size|border-radius): calc/g), M2.esticavel(e) === e], [n(des, /stroke-width: \d/g), 0, true], 'traço, letra, espaçamento e raio ficam como são; passar duas vezes não muda');
        assert.ok(e.includes('<div class="pl-desenho" style="width: calc(var(--ex, 1) * 1587px); height: calc(var(--ey, 1) * 1123px);') && e.includes('data-moldura="48 128 1146 947"'), 'a folha do desenho também; a moldura continua nas medidas naturais');
        assert.deepStrictEqual([M2.esticavel('x: 1px; left: -3px;top: 2.5px;width:4px'), M2.esticavel(''), M2.esticavel(null)], ['x: 1px; left: calc(var(--ex, 1) * -3px);top: calc(var(--ey, 1) * 2.5px);width:4px', '', 'null']); }
      const c = 360 / 1184;
      assert.deepStrictEqual([M2.passoZoom(0.55, c, 'menos'), M2.passoZoom(0.44, c, 'menos'), M2.passoZoom(0.35, c, 'menos'), M2.passoZoom(c, c, 'menos'), M2.passoZoom(c, c, 'mais'), M2.passoZoom(1.5, c, 'mais'), M2.passoZoom(1.6, c, 'mais')],
        [0.44, 0.35, 'inteira', 'inteira', 0.38, 1.6, 1.6], '− e +: 25% por toque; chegando na largura da tela vira inteira; teto');
      assert.deepStrictEqual(['inteira', '0.44', '1', '', null, undefined, 'lixo', '0', '-1'].map(M2.lerZoom), ['inteira', 0.44, 1, null, null, null, null, null, null], 'o guardado');
      /* ═══ 02/12 — ZOOM DE PINÇA no celular. O dono: "não só dar zoom in e out clicando em + e −, teria como dar zoom fazendo
         pinça no mapa no celular, com os dedos aumentando e diminuindo o zoom?" ═══ */
      /* a escala: a do começo × o quanto os dedos abriram; os limites do − e do + (o "ver inteira" e o teto) */
      assert.deepStrictEqual([M2.zoomPinca(0.5, c, 1.5), M2.zoomPinca(0.5, c, 2), M2.zoomPinca(0.5, c, 4), M2.zoomPinca(0.5, c, 0.8), M2.zoomPinca(0.5, c, 0.62), M2.zoomPinca(0.5, c, 0.3), M2.zoomPinca(c, c, 1.3), M2.zoomPinca(1.6, c, 1.2)],
        [0.75, 1, 1.6, 0.4, 'inteira', 'inteira', 0.4, 1.6], 'abrir aumenta, fechar diminui; chegando na largura da tela vira inteira; teto');
      assert.deepStrictEqual([M2.zoomPinca(0, c, 2), M2.zoomPinca(0.5, c, 0), M2.zoomPinca(0.5, c, NaN), M2.zoomPinca(0.5, c, -1), M2.zoomPinca(NaN, c, 2), M2.zoomPinca(0.5, c, Infinity)], [null, null, null, null, null, null], 'gesto sem medida: não mexe');
      /* o ponto entre os dedos fica debaixo deles: estava a 600 px do começo do desenho e a 180 px da borda da área */
      assert.deepStrictEqual([M2.rolagemPinca(600, 180, 0.5, 1), M2.rolagemPinca(600, 180, 1, 0.5), M2.rolagemPinca(600, 180, 0.5, 0.5), M2.rolagemPinca(100, 180, 1, 0.5), M2.rolagemPinca(600, 180, 0, 1), M2.rolagemPinca(600, 180, 1, 0)], [1020, 120, 420, 0, 0, 0]);
      { /* a peça ligada numa área (os ouvintes de toque): dois dedos, a folga de 4%, o preventDefault só quando é zoom, guardar uma vez */
        const ouv = {}, opc = {}, area = { scrollLeft: 300, addEventListener(n, f, o) { ouv[n] = f; opc[n] = o; }, getBoundingClientRect: () => ({ left: 20 }) };
        let escala = { k: 0.5, caber: c }, postos = [], guardou = 0, semPlanta = false;
        M2.ligarPinca(area, { escala: () => (semPlanta ? null : escala), por: (z) => { postos.push(z); escala = { k: z === 'inteira' ? c : z, caber: c }; return escala; }, guardar: () => { guardou++; } });
        assert.deepStrictEqual([Object.keys(ouv).sort(), opc.touchmove, opc.touchstart], [['touchcancel', 'touchend', 'touchmove', 'touchstart'], { passive: false }, { passive: true }], 'o touchmove pode segurar o zoom do navegador');
        const dedos = (x1, x2) => [{ clientX: x1, clientY: 400 }, { clientX: x2, clientY: 400 }];
        const mover = (t) => { let parou = 0; ouv.touchmove({ touches: t, preventDefault() { parou++; } }); return parou; };
        /* um dedo: não é com a pinça (a página rola, o prédio é tocado) */
        ouv.touchstart({ touches: [{ clientX: 100, clientY: 400 }] });
        assert.deepStrictEqual([mover([{ clientX: 160, clientY: 400 }]), postos, area.scrollLeft], [0, [], 300]);
        /* dois dedos a 100 px (o meio em x=200 → a 180 px da borda, a 480 px do começo do desenho) */
        ouv.touchstart({ touches: dedos(150, 250) });
        assert.deepStrictEqual([mover(dedos(149, 252)), postos], [0, []], 'abriu 3%: ainda não é zoom (dois dedos rolando)');
        assert.deepStrictEqual([mover(dedos(100, 300)), postos, area.scrollLeft], [1, [1], 780], 'abriu o dobro: 0,5 → 1, e o ponto continua debaixo dos dedos');
        assert.deepStrictEqual([mover(dedos(149, 252)), postos, area.scrollLeft], [1, [1, 0.52], 319], 'depois que virou zoom, voltar perto do começo também vale (sem a folga)');
        assert.deepStrictEqual([mover(dedos(190, 210)), postos, area.scrollLeft], [1, [1, 0.52, 'inteira'], 112], 'fechou até caber: inteira');
        assert.strictEqual(guardou, 0, 'com os dedos na tela ainda não guarda');
        ouv.touchend({ touches: dedos(190, 210) }); assert.strictEqual(guardou, 0, 'um terceiro dedo saiu, os dois continuam: nada');
        ouv.touchend({ touches: [{ clientX: 190, clientY: 400 }] });
        assert.strictEqual(guardou, 1, 'um dos dois saiu: guarda');
        ouv.touchend({ touches: [] }); assert.deepStrictEqual([guardou, mover(dedos(100, 300)), postos.length], [1, 0, 3], 'acabou: não guarda de novo, e mexer sem começar não faz nada');
        /* pinça que não mudou nada não guarda; o toque cancelado conta como fim; três dedos e a planta fora da tela não começam */
        ouv.touchstart({ touches: dedos(150, 250) }); mover(dedos(150, 251)); ouv.touchcancel({ touches: [] });
        ouv.touchstart({ touches: dedos(150, 250).concat([{ clientX: 300, clientY: 300 }]) }); const n3 = mover(dedos(100, 300).concat([{ clientX: 300, clientY: 300 }]));
        semPlanta = true; ouv.touchstart({ touches: dedos(150, 250) }); const nSem = mover(dedos(100, 300)); semPlanta = false;
        ouv.touchstart({ touches: dedos(200, 200) }); const nZero = mover(dedos(100, 300));
        assert.deepStrictEqual([guardou, n3, nSem, nZero, postos.length], [1, 0, 0, 0, 3]);
        /* começou com três dedos e um saiu: não vira pinça no meio; e um terceiro dedo entrando encerra a que estava começando */
        ouv.touchstart({ touches: dedos(150, 250).concat([{ clientX: 300, clientY: 300 }]) }); const n3para2 = mover(dedos(100, 300));
        ouv.touchstart({ touches: dedos(150, 250) }); ouv.touchstart({ touches: dedos(150, 250).concat([{ clientX: 300, clientY: 300 }]) }); const n2para3 = mover(dedos(100, 300));
        assert.deepStrictEqual([n3para2, n2para3, postos.length, guardou], [0, 0, 3, 1]);
        /* Codex #1065 — o gesto ASSIMÉTRICO: um dedo parado em 120 e o outro indo de 220 pra 320 (dobra): o meio anda de 170
           pra 220, e o ponto do desenho que estava no meio (a 150 px da borda, 450 do começo) fica debaixo do meio de AGORA */
        escala = { k: 0.5, caber: c }; area.scrollLeft = 300; postos.length = 0;
        ouv.touchstart({ touches: dedos(120, 220) });
        assert.deepStrictEqual([mover(dedos(120, 320)), postos, area.scrollLeft], [1, [1], 450 * 2 - 200], 'a rolagem segue o meio dos dedos de agora');
        /* Codex #1065 — um TERCEIRO dedo no meio de uma pinça que já mudou o zoom: o gesto encerra E o zoom é guardado (não
           some); os dedos saindo depois não guardam de novo */
        const g0 = guardou;
        ouv.touchstart({ touches: dedos(120, 320).concat([{ clientX: 300, clientY: 300 }]) });
        assert.strictEqual(guardou, g0 + 1, 'o terceiro dedo encerra e guarda');
        ouv.touchend({ touches: dedos(120, 320) }); ouv.touchend({ touches: [] });
        assert.deepStrictEqual([guardou, mover(dedos(100, 340))], [g0 + 1, 0], 'sem guardar duas vezes; o gesto acabou');
        /* e uma pinça nova começando por cima de outra que mudou (o navegador não avisou o fim): guarda a primeira e segue */
        escala = { k: 0.5, caber: c }; ouv.touchstart({ touches: dedos(150, 250) }); mover(dedos(100, 300));
        ouv.touchstart({ touches: dedos(150, 250) });
        assert.strictEqual(guardou, g0 + 2, 'gesto novo por cima: o anterior é guardado');
        mover(dedos(100, 300)); ouv.touchcancel({ touches: [] });
        assert.strictEqual(guardou, g0 + 3);
        /* Codex #1065 — na TELA LARGA o desenho estica pros lados (ex) e o esticar muda com o zoom: a largura de um px do
           desenho na tela é k × ex. De "inteira" (k 0,5 × ex 1,3 = 0,65) pra k 1 × ex 1: o ponto a 450 px do começo vai pra
           450 × 1/0,65 ≈ 692 — e não pros 900 que só o k daria */
        { const ov = {}, ar = { scrollLeft: 300, addEventListener(n, f) { ov[n] = f; }, getBoundingClientRect: () => ({ left: 20 }) }; let esc2 = { k: 0.5, caber: 0.5, ex: 1.3 };
          M2.ligarPinca(ar, { escala: () => esc2, por: (z) => (esc2 = { k: z === 'inteira' ? 0.5 : z, caber: 0.5, ex: z === 'inteira' ? 1.3 : 1 }), guardar: () => {} });
          ov.touchstart({ touches: dedos(120, 220) });   /* o meio a 150 da borda → 450 do começo */
          ov.touchmove({ touches: dedos(70, 270), preventDefault() {} });   /* dobra, o meio no mesmo lugar */
          assert.deepStrictEqual([esc2.k, ar.scrollLeft], [1, Math.round(450 * (1 / 0.65) - 150)], 'o esticar entra na conta da âncora');
          /* escala sem `ex` (tela estreita, ou quem liga não manda): vale 1 */
          const ov2 = {}, ar2 = { scrollLeft: 300, addEventListener(n, f) { ov2[n] = f; }, getBoundingClientRect: () => ({ left: 20 }) }; let e3 = { k: 0.5, caber: 0.3, ex: 0 };
          M2.ligarPinca(ar2, { escala: () => e3, por: (z) => (e3 = { k: z, caber: 0.3 }), guardar: () => {} });
          ov2.touchstart({ touches: dedos(120, 220) }); ov2.touchmove({ touches: dedos(70, 270), preventDefault() {} });
          assert.strictEqual(ar2.scrollLeft, 450 * 2 - 150); }
        /* o `por` que não aplicou (a planta saiu da tela no meio) não mexe na rolagem nem conta como mudança */
        escala = { k: 0.5, caber: c }; area.scrollLeft = 300;
        const semAplicar = {}; const a2 = { scrollLeft: 300, addEventListener(n, f) { semAplicar[n] = f; }, getBoundingClientRect: () => ({ left: 0 }) }; let g2 = 0;
        M2.ligarPinca(a2, { escala: () => ({ k: 0.5, caber: c }), por: () => null, guardar: () => { g2++; } });
        semAplicar.touchstart({ touches: dedos(150, 250) }); semAplicar.touchmove({ touches: dedos(100, 300), preventDefault() {} }); semAplicar.touchend({ touches: [] });
        assert.deepStrictEqual([a2.scrollLeft, g2], [300, 0]); }
      /* as duas telas ligam a MESMA peça na área que rola a planta, e essa área deixa o navegador só rolar (sem ampliar a página).
         A de Endereços guarda o zoom como o − e o +; a do Mapeamento (14/12) não guarda — ela abre sempre com o galpão inteiro */
      const pinca = (guardar) => "M.ligarPinca($('plantaRolagem'), { escala: ajustarPlanta, por: (z) => { zoomPl = z; return ajustarPlanta(); }," + guardar + '});\n';
      for (const [arq, regra, guardar] of [['localizacao.html', '  .pl-rolagem{overflow-x:auto;border-radius:10px;margin-top:10px;touch-action:pan-x pan-y}\n', ' guardar: () => {} '],
        ['enderecos.html', '  .pl-rolagem{overflow-x:auto;border-radius:10px;touch-action:pan-x pan-y}\n', "\n  guardar: () => { try { localStorage.setItem('galpao_planta_zoom', String(zoomPl)); } catch (x) { /* sem armazenamento: só não lembra */ } } "]]) {
        const h = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', arq), 'utf8');
        assert.ok(h.includes(pinca(guardar)), arq + ': a pinça ligada na planta');
        assert.ok(h.includes(regra), arq + ': a área da planta com touch-action'); }
    }
    const pe = tela.renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
    assert.ok(pe.includes('.pl-quadro{position:relative;overflow:hidden;border-radius:10px;background:#0b1020;margin:0 auto}') &&
      /\.pl-desenho button\.pl\[aria-pressed="true"\]\{background:rgba\(255,200,0,\.42\);border:3px solid #FFD60A;\s*box-shadow:[^}]*0 0 16px rgba\(255,214,10,\.8\)\}/.test(pe), 'Endereços: fundo escuro e o escolhido em amarelo vivo');
    for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
      const html = tela.renderizar(require(path.join(raiz, pasta, 'painel-marca.js')));
      /* 01/12 (6) — o que entra na página é o desenho passado pelo esticavel (é ele que deixa a planta esticar/achatar) */
      const desTela = require('../lib/checkout/painel/mapa-galpao').esticavel(des);
      assert.deepStrictEqual([html.split(desTela).length - 1, html.split(des).length - 1], [1, 0], pasta + ': o desenho (o que estica) entra inteiro, uma vez; o de px fixo, nenhuma');
      assert.ok(html.indexOf('id="planta"') < html.indexOf(desTela) && html.indexOf(desTela) < html.indexOf('id="mapa"'), pasta + ': dentro da caixa da planta, antes da lista');
    }
  }

  /* ═══ H ═══ o ✍️ Gerar por faixa TODO EM LISTA (01/12 (7) — o dono: "Prédio de: até prédio. Faz também selecionando dropdown.
     Mesma coisa níveis. Enfim, esse gerar por faixa, faz sendo tudo lista selecionável"): as contas das listas, contra a
     planta em dados e contra o gerador de verdade (a tela rodando está em scripts/teste-galpao-planta-tela.js) */
  { const ruas = P.ruas(), T99 = Array.from({ length: 99 }, (x, i) => i + 1);
    /* as listas oferecem o que o servidor aceita, nem mais nem menos: 1 a FAIXA_MAX em prédio, nível e quantos por nível */
    assert.strictEqual(M.FAIXA_MAX, 99);
    for (const campo of ['predio', 'nivel', 'aptos']) {
      const faixa = (n) => Object.assign({ tipo: 'palete', rua: 'Z', predioDe: 1, predioAte: 1, nivelDe: 1, nivelAte: 1, aptos: 1 }, campo === 'aptos' ? { aptos: n } : campo === 'nivel' ? { nivelDe: n, nivelAte: n } : { predioDe: n, predioAte: n });
      assert.deepStrictEqual([G.gerarFaixa(faixa(M.FAIXA_MAX)).ok, G.gerarFaixa(faixa(M.FAIXA_MAX + 1)).ok], [true, false], campo + ': o teto da lista é o do servidor');
    }
    /* UM prédio da planta: as listas vêm com os níveis e quantos por nível DELE — e a faixa com esse padrão gera exatamente
       as posições que a planta diz que ele tem (o mesmo que tocar nele no mapa). Em todos os prédios do galpão */
    let conferidos = 0;
    for (const r of ruas) {
      const nums = r.impar.concat(r.par).map((p) => p.predio).sort((x, y) => x - y);
      for (const p of r.impar.concat(r.par)) {
        const L = M.listasFaixa(ruas, { rua: r.rua, tipo: r.tipo === 'palete' ? 'estante' : 'palete', predioDe: p.predio, predioAte: p.predio, lado: 'todos' });
        assert.deepStrictEqual([L.rua, L.naPlanta, L.tipo, L.predioDe, L.predioAte, L.padrao, L.predios.planta, L.niveis.planta, L.aptos.planta],
          [r.rua, true, p.tipo, p.predio, p.predio, { nivelAte: p.niveis, aptos: p.aptos }, nums, T99.slice(0, p.niveis), T99.slice(0, p.aptos)], p.codigo + ': as listas pela planta (a estrutura é a do prédio — a da rua, salvo o D-22 —, não a que veio do formulário)');
        /* (22/12) a lista dos PRÉDIOS da rua que tem o prédio 00 (a C) começa no 00 — só o que está na planta; o nível e quantos por nível, de 1 em diante */
        for (const l of [L.predios, L.niveis, L.aptos]) assert.deepStrictEqual(l.planta.concat(l.fora).sort((x, y) => x - y), l === L.predios && nums[0] === 0 ? [0].concat(T99) : T99, p.codigo + ': cada lista tem de 1 a 99, uma vez cada (planta + fora)');
        const g = G.gerarFaixa({ tipo: L.tipo, rua: L.rua, predioDe: L.predioDe, predioAte: L.predioAte, lado: 'todos', nivelDe: 1, nivelAte: L.padrao.nivelAte, aptos: L.padrao.aptos });
        assert.deepStrictEqual(g.enderecos, P.enderecosDosPredios([p.codigo]).enderecos, p.codigo + ': a faixa com o padrão das listas = as posições do prédio na planta');
        const u = p.tipo === 'estante' ? [' bandeja', ' bandejas', ' lugar por bandeja', ' lugares por bandeja'] : [' nível', ' níveis', ' palete por nível', ' paletes por nível'];
        assert.strictEqual(L.dica, 'Pela planta, o ' + p.codigo + ' tem ' + p.niveis + u[p.niveis === 1 ? 0 : 1] + ' e ' + p.aptos + u[p.aptos === 1 ? 2 : 3] + '.', p.codigo + ': a frase');
        conferidos++;
      }
    }
    assert.strictEqual(conferidos, P.totais().predios, 'todos os prédios da planta');
    /* VÁRIOS prédios: o padrão é o que TODOS têm (nunca gera posição que algum deles não tem); a lista mostra até o maior */
    for (const r of ruas) for (const lado of ['todos', 'impar', 'par']) {
      const todos = r.impar.concat(r.par).sort((x, y) => x.predio - y.predio), ult = todos[todos.length - 1].predio;
      const sel = todos.filter((p) => p.predio >= 1 && (lado === 'todos' || (lado === 'impar') === (p.predio % 2 === 1)));   /* (22/12: a faixa aqui é do 01 em diante — o prédio 00, o C-00, fica fora dela) */
      const L = M.listasFaixa(ruas, { rua: r.rua, predioDe: 1, predioAte: ult, lado });
      if (!sel.length) {   /* nenhum prédio DA PLANTA desse lado (ex.: a K só tem ímpares): os números da faixa são de fora — a frase diz quais */
        const nums = Array.from({ length: ult }, (z, i) => i + 1).filter((n) => lado === 'todos' || (lado === 'impar') === (n % 2 === 1)).map((n) => r.rua + '-' + String(n).padStart(2, '0'));
        const frase = nums.length ? 'Fora da planta: ' + nums.slice(0, 4).join(', ') + (nums.length > 4 ? ' e mais ' + (nums.length - 4) : '') + '. Confira os níveis e quantos por nível antes de imprimir.' : 'Nenhum prédio nessa faixa: confira o lado (pares / ímpares).';
        assert.deepStrictEqual([L.dica, L.padrao, L.niveis.planta, L.aptos.planta], [frase, r.tipo === 'estante' ? { nivelAte: 6, aptos: 1 } : { nivelAte: 4, aptos: 2 }, [], []], r.rua + ' ' + lado); continue; }
      const nv = sel.map((p) => p.niveis), ap = sel.map((p) => p.aptos);
      assert.deepStrictEqual([L.padrao, L.niveis.planta.length, L.aptos.planta.length], [{ nivelAte: Math.min(...nv), aptos: Math.min(...ap) }, Math.max(...nv), Math.max(...ap)], r.rua + ' ' + lado + ': o padrão de vários prédios');
      const pedidos = new Set(G.gerarFaixa({ tipo: L.tipo, rua: r.rua, predioDe: 1, predioAte: ult, lado, nivelDe: 1, nivelAte: L.padrao.nivelAte, aptos: L.padrao.aptos }).enderecos.map((e) => e.codigo));
      const existem = new Set(P.enderecosDosPredios(sel.map((p) => p.codigo)).enderecos.map((e) => e.codigo));
      const semLugar = [...pedidos].filter((c) => !existem.has(c) && sel.some((p) => c.indexOf(p.codigo + '-') === 0));
      assert.deepStrictEqual(semLugar, [], r.rua + ' ' + lado + ': o padrão das listas pediu etiqueta de posição que o prédio (da planta) não tem');
    }
    /* as frases de vários prédios, e o que está fora da planta */
    const dica = (e) => M.listasFaixa(ruas, e).dica;
    assert.strictEqual(dica({ rua: 'C', predioDe: 7, predioAte: 11 }), 'Pela planta, C-07 a C-11 (5 prédios) têm 3 níveis e 2 paletes por nível.');
    assert.strictEqual(dica({ rua: 'H', predioDe: 1, predioAte: 8, lado: 'par' }), 'Pela planta, H-02 a H-08 (4 prédios) têm 4 bandejas e 1 lugar por bandeja.');
    assert.strictEqual(dica({ rua: 'a', predioDe: '1', predioAte: '4' }), 'Pela planta, os 4 prédios escolhidos não são iguais (de 5 a 6 níveis; 2 paletes por nível): as listas vêm com o que TODOS têm. Pra cada um sair do tamanho dele, use o 🗺️ mapa aqui em cima.');
    assert.strictEqual(dica({ rua: 'B', predioDe: 1, predioAte: 3, lado: 'impar' }), 'Pela planta, os 2 prédios escolhidos não são iguais (5 níveis; de 1 a 2 paletes por nível): as listas vêm com o que TODOS têm. Pra cada um sair do tamanho dele, use o 🗺️ mapa aqui em cima.');
    assert.strictEqual(dica({ rua: 'D', predioDe: 1, predioAte: 3, lado: 'impar' }), 'Pela planta, os 2 prédios escolhidos não são iguais (de 4 a 5 níveis; de 1 a 2 paletes por nível): as listas vêm com o que TODOS têm. Pra cada um sair do tamanho dele, use o 🗺️ mapa aqui em cima.');
    assert.strictEqual(dica({ rua: 'F', predioDe: 1, predioAte: 2 }), 'Pela planta, o F-01 tem 5 níveis e 2 paletes por nível. Fora da planta: F-02.');
    assert.strictEqual(dica({ rua: 'F', predioDe: 2, predioAte: 9 }), 'Fora da planta: F-02, F-03, F-04, F-05 e mais 4. Confira os níveis e quantos por nível antes de imprimir.');
    assert.strictEqual(dica({ rua: 'F', predioDe: 1, predioAte: 1, lado: 'par' }), 'Nenhum prédio nessa faixa: confira o lado (pares / ímpares).');
    assert.strictEqual(dica({ rua: 'A', predioDe: 4, predioAte: 4, lado: 'impar' }), 'Nenhum prédio nessa faixa: confira o lado (pares / ímpares).');
    assert.strictEqual(dica({ rua: 'F', predioDe: 2, predioAte: 5 }), 'Fora da planta: F-02, F-03, F-04, F-05. Confira os níveis e quantos por nível antes de imprimir.');
    /* 02/12: o D-22 é estante na rua D (porta-palete): só ele = estante; misturado com o D-20 = porta-palete, com o aviso */
    assert.deepStrictEqual([M.listasFaixa(ruas, { rua: 'D', predioDe: 22, predioAte: 22 }).tipo, dica({ rua: 'D', predioDe: 22, predioAte: 22 })], ['estante', 'Pela planta, o D-22 tem 6 bandejas e 1 lugar por bandeja.']);
    assert.deepStrictEqual([M.listasFaixa(ruas, { rua: 'D', predioDe: 20, predioAte: 22, lado: 'par' }).tipo, dica({ rua: 'D', predioDe: 20, predioAte: 22, lado: 'par' })],
      ['palete', 'Pela planta, os 2 prédios escolhidos não são iguais (de 3 a 6 níveis; de 1 a 2 paletes por nível): as listas vêm com o que TODOS têm. Pra cada um sair do tamanho dele, use o 🗺️ mapa aqui em cima. Atenção: D-22 é estante — pra sair no formato dele, use o 🗺️ mapa aqui em cima.']);
    assert.strictEqual(dica({ rua: 'A', predioDe: 18, predioAte: 20 }), 'Pela planta, os 2 prédios escolhidos não são iguais (de 2 a 3 níveis; 2 paletes por nível): as listas vêm com o que TODOS têm. Pra cada um sair do tamanho dele, use o 🗺️ mapa aqui em cima. Fora da planta: A-19.');
    /* com prédio de fora junto, o padrão é o dos que ESTÃO na planta */
    assert.deepStrictEqual(M.listasFaixa(ruas, { rua: 'F', predioDe: 1, predioAte: 2 }).padrao, { nivelAte: 5, aptos: 2 });
    /* rua de fora da planta (ou sem a planta): a estrutura é a do formulário, o padrão é o dela, as listas sem grupo */
    for (const [e, tipo, padrao, frase] of [[{ rua: 'p', tipo: 'estante' }, 'estante', { nivelAte: 6, aptos: 1 }, 'A rua P não está na planta do galpão: confira os níveis e quantos por nível antes de imprimir.'],
      [{ rua: ' ab ', tipo: 'palete' }, 'palete', { nivelAte: 4, aptos: 2 }, 'A rua AB não está na planta do galpão: confira os níveis e quantos por nível antes de imprimir.'], [{ rua: 'P', tipo: 'outro' }, 'palete', { nivelAte: 4, aptos: 2 }, null], [{ rua: '' }, 'palete', { nivelAte: 4, aptos: 2 }, ''], [undefined, 'palete', { nivelAte: 4, aptos: 2 }, '']]) {
      for (const pl of [ruas, null, []]) {
        const L = M.listasFaixa(pl, e);
        assert.deepStrictEqual([L.naPlanta, L.tipo, L.padrao, L.predioDe, L.predioAte, L.predios, L.niveis, L.aptos], [false, tipo, padrao, 1, 1, { planta: [], fora: T99 }, { planta: [], fora: T99 }, { planta: [], fora: T99 }], JSON.stringify(e));
        if (frase !== null) assert.strictEqual(L.dica, frase);
      }
    }
    assert.deepStrictEqual([M.listasFaixa(null, { rua: 'A', predioDe: 3, predioAte: 7 }).naPlanta, M.listasFaixa(null, { rua: 'A', predioDe: 3, predioAte: 7 }).predioAte], [false, 7], 'sem a planta, a rua A é como uma de fora');
    /* prédio vazio = o 1º da rua; "até" menor que o "de" = o "de"; lixo = o 1º */
    assert.deepStrictEqual(['E', 'F', 'K'].map((rua) => { const L = M.listasFaixa(ruas, { rua, predioDe: '', predioAte: '' }); return [L.predioDe, L.predioAte]; }), [[1, 1], [1, 1], [1, 1]]);
    assert.deepStrictEqual([[7, 3], ['x', 3], [0, 100], [2.5, 2]].map(([de, ate]) => { const L = M.listasFaixa(ruas, { rua: 'A', predioDe: de, predioAte: ate }); return [L.predioDe, L.predioAte]; }), [[7, 7], [1, 3], [1, 1], [1, 2]]);
    /* o par "de / até": quem foi mexido manda */
    assert.deepStrictEqual([M.parFaixa('5', '3', 'de'), M.parFaixa('5', '3', 'ate'), M.parFaixa('3', '5', 'ate'), M.parFaixa('', '', 'de'), M.parFaixa('100', '0'), M.parFaixa('99', '99'), M.parFaixa('4'), M.parFaixa(null, '6'), M.parFaixa('1.5', '2')],
      [[5, 5], [3, 3], [3, 5], [1, 1], [1, 1], [99, 99], [4, 4], [1, 6], [1, 2]]);
    /* o texto das listas */
    assert.strictEqual(M.opcoesFaixa({ planta: [1, 2], fora: [3, 10] }), '<optgroup label="Na planta"><option value="1">01</option><option value="2">02</option></optgroup><optgroup label="Fora da planta"><option value="3">03</option><option value="10">10</option></optgroup>');
    assert.strictEqual(M.opcoesFaixa({ planta: [], fora: [1, 12] }), '<option value="1">01</option><option value="12">12</option>', 'sem planta: uma lista só');
    assert.strictEqual(M.opcoesFaixa({ planta: [1], fora: [] }), '<optgroup label="Na planta"><option value="1">01</option></optgroup>');
    assert.strictEqual(M.opcoesFaixa({ planta: [1, 2], fora: [3] }, true), '<optgroup label="Na planta"><option value="1">1</option><option value="2">2</option></optgroup><optgroup label="Fora da planta"><option value="3">3</option></optgroup>', 'quantos por nível: a contagem, sem o zero');
    assert.strictEqual(M.opcoesRuas([{ rua: 'A', tipo: 'palete', impar: [1, 2], par: [1] }, { rua: 'G', tipo: 'estante', impar: [1], par: [] }, { rua: '<x>', tipo: 'palete', impar: [], par: [] }]),
      '<option value="">— escolha a rua —</option><option value="A">A · porta-palete (3 prédios)</option><option value="G">G · estante (1 prédio)</option><option value="&lt;x&gt;">&lt;x&gt; · porta-palete (0 prédios)</option><option value="+">✏️ Outra rua (digitar)…</option>');
    assert.strictEqual(M.opcoesRuas(null), '<option value="">— escolha a rua —</option><option value="+">✏️ Outra rua (digitar)…</option>', 'sem a planta: só o "escolha" e a "outra"');
    assert.ok(M.RUA_OUTRA === '+' && !G.gerarFaixa({ tipo: 'palete', rua: M.RUA_OUTRA, predioDe: 1, nivelDe: 1 }).ok, 'o valor da "outra rua" não pode ser uma rua que o servidor aceite');

    /* a tela: TODO campo da faixa é lista; cada lista avisa a peça que mexeu; só a "outra rua" se digita, e começa escondida */
    const html = tela.renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
    const ini = html.indexOf('<h2>✍️ Gerar por faixa (escolhendo nas listas)</h2>'), carta = html.slice(ini, html.indexOf('<h2>🔁 Um endereço só', ini));
    assert.ok(ini > 0 && carta.length > 500, 'não achei o quadro do Gerar por faixa');
    const campos = [...carta.matchAll(/<(select|input) id="(\w+)"([^>]*)>/g)].map((m) => m[1] + ' ' + m[2] + ' ' + ((/on(?:change|input)="([^"]+)"/.exec(m[3]) || [])[1] || ''));
    assert.deepStrictEqual(campos, ['select fRua faixaMudou(\'rua\')', 'input fRuaOutra faixaMudou(\'outra\')', 'select fTipo faixaMudou(\'tipo\')', 'select fPDe faixaMudou(\'pde\')', 'select fPAte faixaMudou(\'pate\')', 'select fLado faixaMudou(\'lado\')',
      'select fNDe faixaMudou(\'nde\')', 'select fNAte faixaMudou(\'nate\')', 'select fAptos faixaMudou(\'aptos\')', 'select fTam faixaVelha()'], 'os campos do Gerar por faixa');
    assert.ok(/<label id="lRuaOutra" hidden>[^<]*<input id="fRuaOutra" maxlength="2"/.test(carta), 'a "outra rua" começa escondida, e são no máximo 2 letras');
    assert.ok(carta.includes('<select id="fRua" onchange="faixaMudou(\'rua\')"><option value="">— escolha a rua —</option><option value="' + M.RUA_OUTRA + '">✏️ Outra rua (digitar)…</option></select>'), 'antes de a planta chegar a lista das ruas já tem o "escolha" e a "outra"');
    assert.ok(carta.indexOf('id="dicaFaixa"') > carta.indexOf('id="fTam"') && carta.indexOf('id="dicaFaixa"') < carta.indexOf('onclick="previa()"'), 'a frase da planta fica entre as listas e os botões');
    assert.ok(/\nfaixaMudou\('planta'\);\nmostrarImpressoras\(\);/.test(html) && /\$\('fRua'\)\.innerHTML = M\.opcoesRuas\(planta\); \$\('fRua'\)\.value = antes; faixaMudou\('planta'\);/.test(html), 'a tela abre com as listas montadas e refaz quando a planta chega');
  }

  _fim = true;
  /* 02/12 — o dono: "tenta meio q deixar no mesmo tamanho os porta paletes, digo, os quadradinhos deles q tem 2 apartamentos,
     e um pouco menos largo os q tem 1 so apartamento tb": nas fileiras de porta-palete (A a D), o botão de cada prédio de 2
     paletes por nível tem a mesma largura (± 2 px da divisória) e o de 1 (o B-01, o D-01, a estante fina D-22) é um pouco
     mais estreito */
  { const tela = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/planta-galpao.html'), 'utf8'), pr = {};
    for (const r of P.ruas()) for (const p of r.impar.concat(r.par)) pr[p.codigo] = p;
    /* (22/12) o C-00 (avulso: a madeira no chão, "uns 30% so da largura") não é dessa régua; e a fileira dele — o lado esquerdo da C — foi
       ESPREMIDA de leve pra ele caber ("da uma leve espremida em todos os outros porta paletes pra caber tudo na fileira"): os 9 dela iguais
       entre si e no máximo 4 px mais estreitos que os das outras fileiras */
    const larg = { 1: [], 2: [] }, espremida = [];
    for (const m of tela.matchAll(/data-predio="([A-D]-\d\d)"[^>]*width: (\d+)px/g)) { const q = pr[m[1]]; if (q.avulso) continue; if (q.rua === 'C' && q.lado === 'impar') espremida.push(+m[2]); else larg[q.aptos].push(+m[2]); }
    assert.deepStrictEqual([larg[2].length, espremida.length, larg[1].length], [66, 9, 3], 'os prédios das fileiras A a D (o C-00 fora; a fileira dele à parte)');
    const mx = Math.max(...larg[2]), mn = Math.min(...larg[2]);
    assert.ok(mx - mn <= 2 && Math.max(...larg[1]) <= mn - 6 && Math.min(...larg[1]) >= 0.7 * mn, 'os de 2 paletes do mesmo tamanho, os de 1 um pouco mais estreitos: ' + JSON.stringify([mn, mx, larg[1]]));
    assert.ok(Math.max(...espremida) - Math.min(...espremida) <= 1 && Math.min(...espremida) >= mn - 4 && Math.max(...espremida) <= mx, 'a fileira do C-00: espremida de leve, por igual — ' + JSON.stringify([mn, mx, espremida])); }
  /* 02/12 — o dono: "depois do B-16 e do C-17 coloca como área sombreada, riscadinha, pq tem uma construção lá" e, logo depois,
     "descobri o q é. onde seria entre o A-17 e o A-15 tem um corredozinho. coisa de 1,5m de largura. daí o B-16 fica na
     altura do A-15. Embaixo do A-17 até o C-17 é um mezanino. Já o D-22, D-21 são iguais ao A-20 e o A-17 pq eles encostam
     na parede do fundo do galpão principal. O B-01 e toda sua fileira, assim como o C-02 e toda sua fileira, eles são um
     pouco mais pra frente na direção do portão mm por conta lá do mezanino no fundo"; e mais: "os porta paletes ali embaixo
     D-01 eles tão mto compridos em relação aos quadradinhos dos outros porta paletes"; "não faz essa curva na seta da rua
     D"; "o porta paletes e-01 E-03 ele chega a pegar um pouco o espaço até ali o B-01" (em cima dele, perto do banheiro, a
     passagem estreita pra rua H) e "o portão q fica na frente do C-02 e do B-01 é metade do tamanho" */
  { const tela = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/planta-galpao.html'), 'utf8'), bt = {};
    for (const m of tela.matchAll(/data-predio="([A-Z]{1,2}-\d\d)"[^>]*style="left: (\d+)px; top: (\d+)px; width: (\d+)px; height: (\d+)px"/g)) bt[m[1]] = { x: +m[2], y: +m[3], w: +m[4], h: +m[5] };
    const dir = (c) => bt[c].x + bt[c].w, baixo = (c) => bt[c].y + bt[c].h;
    const caixa = (rotulo) => { const m = new RegExp('aria-label="' + rotulo + '[^"]*" style="position: absolute; left: (\\d+)px; top: (\\d+)px; width: (\\d+)px; height: (\\d+)px;([^"]*)"').exec(tela); return m && { x: +m[1], y: +m[2], w: +m[3], h: +m[4], estilo: m[5] }; };
    assert.deepStrictEqual(['A-20', 'A-17', 'D-22', 'D-21'].map((c) => bt[c].x), [234, 234, 234, 234], 'o A-20, o A-17, o D-22 e o D-21 encostam na parede do fundo');
    assert.deepStrictEqual([bt['B-16'].x - bt['A-15'].x, bt['C-17'].x - bt['D-18'].x, dir('B-02') - dir('A-01'), dir('C-00') - dir('D-02')].map((d) => Math.abs(d) <= 2), [true, true, true, true], 'costas com costas, fileira com fileira (± a divisória): o B-16 na altura do A-15, o C-17 na do D-18; o B-02 com o A-01, e a ponta da fileira da C (22/12: agora o C-00, com os 9 espremidos) com o D-02');
    const co = caixa('Corredor estreito');
    assert.ok(co && co.x >= dir('A-17') && co.x + co.w <= bt['A-15'].x && co.w >= 30, 'o corredorzinho entre o A-17 e o A-15: ' + JSON.stringify([co, bt['A-17'], bt['A-15']]));
    const mz = caixa('Mezanino');
    assert.ok(mz && /repeating-linear-gradient/.test(mz.estilo), 'o mezanino, riscado');
    assert.ok(mz.x <= bt['A-17'].x && mz.y >= baixo('A-17') && mz.y <= bt['B-16'].y && mz.y + mz.h >= bt['B-19'].y && mz.y + mz.h <= bt['MZ-01'].y, 'o mezanino riscado vai de baixo do A-17 até a sala usada como estoque: ' + JSON.stringify(mz));
    /* 24/12 — a sala MZ ("a parte do mezanino entre o J-08 e C-20, daí desce até o fim dele … até o C-17"): MZ-01 do lado da J, MZ-02 no fundo, MZ-03 do lado da C */
    assert.ok(['MZ-01', 'MZ-02', 'MZ-03'].every((c) => bt[c].x >= mz.x && dir(c) <= mz.x + mz.w && baixo(c) === baixo('C-17') && baixo(c) <= bt['D-22'].y) && bt['MZ-01'].y <= bt['C-20'].y && dir('MZ-01') <= bt['MZ-02'].x && dir('MZ-02') <= bt['MZ-03'].x, 'as três paredes da sala, do C-20 ao C-17: ' + JSON.stringify(['MZ-01', 'MZ-02', 'MZ-03'].map((c) => bt[c])));
    const fimMz = mz.x + mz.w;
    assert.ok(['B-16', 'B-19', 'C-20', 'C-17'].every((c) => bt[c].x >= fimMz && bt[c].x <= fimMz + 6), 'a B (os dois lados) e a C (os dois lados) começam depois do mezanino, mais pra frente: ' + JSON.stringify([fimMz, ['B-16', 'B-19', 'C-20', 'C-17'].map((c) => bt[c].x)]));
    /* (22/12) O C-00 NA FILEIRA (o dono, com o print: "teria q ta ANTES do c-01, da uma leve espremida em todos os outros porta paletes pra
       caber tudo na fileira. No F-01 vc nao mexe em nada. A altura do c-00 é igual a todos os outros prédios do c01 em diante. ele só é
       mais … fino, uns 30% so da largura"): na mesma fileira e da mesma altura do C-01, entre ele e o F-01, estreito; os 9 da fileira
       espremidos por igual, sem sair do lugar onde a fileira começa (o C-17 depois do mezanino); o F-01 onde estava */
    const alt = Object.keys(bt).filter((c) => /^[A-D]-/.test(c)).map((c) => bt[c].h);
    assert.ok(alt.length > 60 && Math.max(...alt) <= 1.25 * Math.min(...alt), 'da A à D, os porta-paletes na mesma proporção, nenhum comprido (o dono: "D-01 eles tão mto compridos em relação aos quadradinhos dos outros"): ' + JSON.stringify([alt.length, Math.min(...alt), Math.max(...alt)]));
    const fil = ['C-17', 'C-15', 'C-13', 'C-11', 'C-09', 'C-07', 'C-05', 'C-03', 'C-01', 'C-00'].map((c) => bt[c]);
    assert.ok(fil.every((r) => r && r.y === bt['C-01'].y && r.h === bt['C-01'].h), 'a fileira inteira (com o C-00) na mesma linha e da mesma altura: ' + JSON.stringify(fil));
    assert.ok(fil.every((r, i) => !i || (r.x >= fil[i - 1].x + fil[i - 1].w && r.x <= fil[i - 1].x + fil[i - 1].w + 6)), 'um depois do outro, do C-17 ao C-00, sem buraco nem um em cima do outro');
    assert.ok(bt['C-00'].x >= dir('C-01') && dir('C-00') <= bt['F-01'].x, 'o C-00 entre o C-01 e o F-01');
    assert.ok(bt['C-00'].w <= 0.5 * bt['C-01'].w && bt['C-00'].w >= 0.25 * bt['C-01'].w, 'o C-00 estreito (uns 30 a 45% de um prédio): ' + bt['C-00'].w + ' de ' + bt['C-01'].w);
    { const ls = fil.slice(0, 9).map((r) => r.w); assert.ok(Math.max(...ls) - Math.min(...ls) <= 1 && Math.min(...ls) >= 0.9 * bt['D-02'].w, 'os 9 espremidos por igual, e pouco (perto do tamanho dos da fileira de baixo): ' + ls.join()); }
    assert.deepStrictEqual([bt['F-01'].x, bt['F-01'].y, bt['F-01'].w, bt['F-01'].h], [885, 694, 54, 138], 'o F-01 onde estava');
    const d = /aria-label="Rua D: [^"]*"[^>]*>(?:(?!<\/svg>).)*?<path d="M (\d+) (\d+) L (\d+) (\d+)" marker-end/.exec(tela);
    assert.ok(d && d[2] === d[4] && +d[3] < +d[1], 'a seta da rua D reta pro fundo do galpão, sem virar: ' + (d && d[0].slice(-60)));
    /* 02/12 (depois da prévia) — "reduz um pouco o E-03 e o E-01, ficaram mto compridos e não deixa a seta da Rua E quase
       colidir com a seta da Rua B. O E-01 ele fica um pouco acima do E-02 entende? a passagem p G e H é um pouco menor do q
       vc fez, uns 40% menor" */
    const ban = /top: (\d+)px; width: \d+px; height: (\d+)px;[^>]*>BANHEIRO</.exec(tela), fimBan = +ban[1] + +ban[2];
    const seta = (r) => { const m = new RegExp('aria-label="Rua ' + r + ':[^"]*"[^>]*style="position: absolute; left: \\d+px; top: (\\d+)px; width: \\d+px; height: (\\d+)px').exec(tela); return { y: +m[1], h: +m[2] }; };
    assert.ok(bt['E-01'].y < bt['E-02'].y && bt['E-01'].y >= bt['E-02'].y - 30, 'o E-01 começa um pouco acima do E-02: ' + JSON.stringify([bt['E-01'], bt['E-02']]));
    assert.ok(bt['E-01'].h <= 92 && bt['E-03'].h <= 92, 'o E-01 e o E-03 sem ficar compridos demais: ' + JSON.stringify([bt['E-01'].h, bt['E-03'].h]));
    assert.ok(bt['E-01'].y - fimBan >= 30 && bt['E-01'].y - fimBan <= 55, 'a passagem pra G/H estreita, entre o banheiro e o E-01: ' + (bt['E-01'].y - fimBan));
    assert.ok(seta('E').y + seta('E').h <= seta('B').y - 30, 'a seta da rua E acaba longe da seta da rua B: ' + JSON.stringify([seta('E'), seta('B')]));
    /* "O F-01 é da medida do C-01 ao D-02 … o porta palete E-02 ele pode ser mais encostado aos A-01 e B-02, tipo como vc
       deixou encostado o F-01 no C-01 e D-02" */
    assert.ok(bt['F-01'].y === bt['C-01'].y && Math.abs(baixo('F-01') - baixo('D-02')) <= 2 && bt['F-01'].x - dir('C-00') <= 6 && bt['F-01'].x - dir('C-00') >= 0 && bt['F-01'].x - dir('D-02') <= 6, 'o F-01 da fileira da C (22/12: a ponta dela é o C-00) ao D-02, encostado neles: ' + JSON.stringify([bt['F-01'], bt['C-00'], bt['D-02']]));
    assert.ok(bt['E-02'].y === bt['A-01'].y && Math.abs(baixo('E-02') - baixo('B-02')) <= 2 && bt['E-02'].x - dir('A-01') <= 6, 'o E-02 do A-01 ao B-02, encostado neles: ' + JSON.stringify([bt['E-02'], bt['A-01'], bt['B-02']]));
    /* 03/12 — o dono: "a parte debaixo do expedição e de insumos … e coloquei a parede tb. essa parede vem do banheiro lá de
       cima, passando atrás do E-01, E-03, aí passa atrás do primeiro portão, depois 2o portão, e desce até embaixo" */
    const caixaTxt = (re) => { const m = new RegExp('left: (\\d+)px; top: (\\d+)px; width: (\\d+)px; height: (\\d+)px;[^>]*>(?:<[^>]+>)*' + re).exec(tela); return m && { x: +m[1], y: +m[2], w: +m[3], h: +m[4] }; };
    const par = /aria-label="Parede: do banheiro até embaixo[^"]*" style="position: absolute; left: (\d+)px; top: (\d+)px; width: (\d+)px; height: (\d+)px/.exec(tela);
    assert.ok(par, 'a parede da frente');
    const pd = { x: +par[1], y: +par[2], w: +par[3], h: +par[4] }, ban2 = caixaTxt('BANHEIRO'), portao = caixaTxt('PORTÃO<'), exp = [...tela.matchAll(/left: (\d+)px; top: (\d+)px; width: (\d+)px; height: (\d+)px;[^>]*>EXPEDIÇÃO</g)].map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4] })).sort((a, b) => b.y - a.y)[0], ins = caixaTxt('INSUMOS<');
    const portoes = [...tela.matchAll(/left: (\d+)px; top: (\d+)px; width: (\d+)px; height: (\d+)px;[^>]*><span[^>]*>PORTÕES</g)].map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4] })).sort((a, b) => a.x - b.x);
    assert.ok(pd.y >= ban2.y + ban2.h && pd.y <= bt['E-01'].y && pd.y + pd.h >= 1070, 'do banheiro (embaixo da passagem) até embaixo: ' + JSON.stringify(pd));
    assert.ok(dir('E-01') <= pd.x && dir('E-03') <= pd.x && bt['E-01'].x + bt['E-01'].w >= pd.x - 8, 'atrás do E-01 e do E-03 (encostada neles)');
    assert.ok(portao.x >= pd.x + pd.w && portoes[0].x >= pd.x + pd.w, 'atrás do 1º portão e do 2º (do lado de lá)');
    assert.ok(exp.x >= dir('D-01') && exp.x + exp.w <= pd.x && exp.y >= bt['D-01'].y - 2 && exp.y + exp.h <= baixo('D-01') + 2, 'a expedição ao lado do D-01, antes da parede: ' + JSON.stringify(exp));
    assert.ok(ins.x >= pd.x + pd.w && ins.x <= portoes[0].x + portoes[0].w && ins.y >= portoes[0].y + portoes[0].h && ins.y - (portoes[0].y + portoes[0].h) <= 30 && ins.x + ins.w <= portoes[1].x, 'os insumos do lado de lá da parede, logo embaixo do 2º portão: ' + JSON.stringify(ins));
    const ruaC = /left: (\d+)px; top: 618px; width: (\d+)px; height: 68px;/.exec(tela);
    assert.ok(+ruaC[1] + +ruaC[2] <= pd.x && seta('C').y > 0, 'a rua C acaba na parede');
    assert.ok(tela.includes('aria-label="Passagem estreita (portinha) pra área das ruas G e H"'), 'a passagem pra G e H');
    const pt = /left: 1005px; top: (\d+)px; width: 34px; height: (\d+)px;[^>]*><span[^>]*>PORTÃO</.exec(tela);
    assert.ok(pt && +pt[2] <= 70 && +pt[1] >= baixo('E-03') && +pt[1] + +pt[2] <= baixo('C-02') + 2, 'o portão da frente do B-01/C-02 com metade do tamanho, depois do E-03: ' + (pt && pt.slice(1)));
  }
  console.log('ok — mapa do galpão: a planta medida (707 de palete, 165 de estante), prédios → todas as posições no formato da faixa, o avulso que existe na planta, rotas com sessão e conflito nas três empresas; o mapa na tela marca/desmarca e a página o leva inteiro');
})().catch((e) => { console.error(e); process.exit(1); });
