'use strict';
/* scripts/teste-galpao-nivel-chapa.js — O NÍVEL EM CHAPA DO PORTA-PALETE (03/12/2026)

   O dono: "se eu tenho um nível no chão com 2 apartamentos no porta paletes, mas no nível acima, é 1 prateleira chapa de
   madeira que ocupa todo espaço, eu sigo considerando como 01 e 02, ou aí vira só 01" e depois "existe a possibilidade de
   eu só definir aqui no sistema sem precisar ficar pedindo pra vc? de marcar um porta paletes, escolhendo se algum nível
   dele é uma chapa de madeira sendo tudo 01? sem prejudicar o estoque? se tiver estoque nos dois apartamentos, o sistema
   ajusta e entende q vira tudo apartamento 01 naquele nível? e tem como eu tb fazer o inverso, tudo aqui num clique eu
   mesmo? refletindo essas implicações e outras partes q se relacionam e ficam afetadas?". Confere:
     A. os ajustes (lib/galpao-planta-ajustes): `chapas` lido, conferido e gravado; o que não serve deixa o arquivo ilegível;
     B. a planta (lib/galpao-planta): mudar({ acao: 'chapa' }) liga e desliga, com quem e quando; o nível em chapa tem um
        lugar só (posições, impressão, totais, posicaoNaPlanta); as medidas novas levam junto; tirar o prédio leva junto;
     C. a contagem (lib/galpao-estoque.juntar): o que está nos outros apartamentos vai pro 01, somando; tudo ou nada; o
        conferir não grava; o 🕘 Histórico com o motivo e quem; não fica pra desfazer e encerra o desfazer do produto;
     D. a rota da planta (lib/checkout/rotas-enderecos): junta nas DUAS empresas do galpão antes de mudar a planta (confere
        as duas primeiro); sem conseguir, nada muda; desligar não mexe no estoque;
     E. a rota da Localização (lib/checkout/rotas-galpao-local): lançar ou mover PRA a posição que saiu da planta é recusado
        (com o lugar certo); tirar dela vale; o desfazer que devolveria pra ela é parado; a planta ilegível não recusa nada;
        juntarPosicoes sobe a localização do Bling de quem mudou de lugar;
     F. as telas: o desenho do prédio, o nome do apartamento, as listas de posições, o aviso no card, a ✏️ Planta. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-chapa-'));
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'ajustes.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const P = require('../lib/galpao-planta');
const A = require('../lib/galpao-planta-ajustes');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const M = require('../lib/checkout/painel/mapa-galpao');
const INV = require('../lib/checkout/painel/inventario-galpao');
const T0 = Date.UTC(2026, 11, 3, 22, 0, 0);
const limpar = () => { try { fs.unlinkSync(process.env.GALPAO_PLANTA_FILE); } catch (e) { /* já não tinha */ } P.recarregar(); };

/* ═══ A — os ajustes ═══ */
limpar();
assert.deepStrictEqual(A.ler().ajustes.chapas, {}, 'sem arquivo: nenhum nível em chapa');
for (const [txt, re] of [['{"chapas":[]}', /formato desconhecido/], ['{"chapas":{"D-03":2}}', /nível em chapa inválido: D-03/], ['{"chapas":{"D-03":[0]}}', /nível em chapa inválido/],
  ['{"chapas":{"D-03":[13]}}', /nível em chapa inválido/], ['{"chapas":{"D-03":[2.5]}}', /nível em chapa inválido/], ['{"chapas":{"D-03":["2"]}}', /nível em chapa inválido/],
  ['{"chapas":{"D-03":[2,2]}}', /nível em chapa inválido/], ['{"chapas":{"d3":[2]}}', /nível em chapa inválido: d3/]]) {
  fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, txt);
  const r = A.ler();
  assert.ok(r.ok === false && re.test(r.erro), txt + ' → ' + JSON.stringify(r));
}
fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, JSON.stringify({ chapas: { 'D-03': [4, 2], 'D-05': [] } }));
assert.deepStrictEqual(A.ler().ajustes.chapas, { 'D-03': [2, 4] }, 'em ordem; a lista vazia não fica');
assert.deepStrictEqual(A.gravar({ predios: {}, novos: {}, chapas: { 'D-03': [2] } }), { ok: true });
assert.deepStrictEqual(JSON.parse(fs.readFileSync(process.env.GALPAO_PLANTA_FILE, 'utf8')).chapas, { 'D-03': [2] }, 'grava');

/* ═══ B — a planta ═══ */
limpar();
const base = P.predio('D-03'), totalD = P.totais().porRua.D;
assert.deepStrictEqual([base.niveis, base.aptos, base.posicoes, 'chapas' in base, P.aptosNoNivel(base, 2)], [4, 2, 8, false, 2], 'de saída: 4 níveis × 2, sem chapa');
for (const [o, re] of [[{ acao: 'chapa', codigo: 'Z-01', nivel: 2, chapa: true }, /Z-01 não está na planta/], [{ acao: 'chapa', codigo: 'G-01', nivel: 2, chapa: true }, /G-01 é estante: cada bandeja já é um lugar só/],
  [{ acao: 'chapa', codigo: 'B-01', nivel: 2, chapa: true }, /B-01 tem 1 palete por nível: cada nível já é um lugar só/], [{ acao: 'chapa', codigo: 'D-03', nivel: 5, chapa: true }, /o nível tem que ser de 01 a 04 \(o D-03 tem 4 níveis\)/],
  [{ acao: 'chapa', codigo: 'D-03', nivel: 0, chapa: true }, /de 01 a 04/], [{ acao: 'chapa', codigo: 'D-03', nivel: '2', chapa: true }, /de 01 a 04/], [{ acao: 'chapa', codigo: 'D-03', nivel: 2 }, /diga se o nível 02 do D-03 é chapa/],
  [{ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: 'sim' }, /diga se o nível 02 do D-03 é chapa/]]) {
  const x = P.mudar(o, 'Diego', T0);
  assert.ok(x.ok === false && x.status === 400 && re.test(x.erro), JSON.stringify(o) + ' → ' + JSON.stringify(x));
}
assert.ok(!fs.existsSync(process.env.GALPAO_PLANTA_FILE), 'o que não vale não grava nada');
/* liga o nível 02 do D-03: um lugar só, o D-03-02-01 */
let r = P.mudar({ acao: 'chapa', codigo: 'd-3', nivel: 2, chapa: true }, 'Diego', T0);
assert.deepStrictEqual([r.ok, r.acao, r.codigo, r.nivel, r.saiu, r.entrou, r.predio.chapas, r.predio.posicoes], [true, 'chapa', 'D-03', 2, ['D-03-02-02'], [], [2], 7]);
assert.deepStrictEqual(A.ler().ajustes.historico.slice(-1), [{ em: new Date(T0).toISOString(), por: 'Diego', acao: 'chapa', codigo: 'D-03', nivel: 2, de: { chapa: false }, para: { chapa: true } }], 'com quem e quando');
assert.deepStrictEqual([P.aptosNoNivel(P.predio('D-03'), 2), P.aptosNoNivel(P.predio('D-03'), 3), P.totais().porRua.D], [1, 2, totalD - 1], 'o nível tem um lugar só; a rua, uma posição a menos');
assert.deepStrictEqual(P.enderecosDosPredios(['D-03']).enderecos.map((e) => e.codigo), ['D-03-01-01', 'D-03-01-02', 'D-03-02-01', 'D-03-03-01', 'D-03-03-02', 'D-03-04-01', 'D-03-04-02'], 'a impressão do prédio: só o 01 do nível em chapa');
assert.deepStrictEqual(P.enderecosDosCodigos(['D-03-02-02']), { ok: false, erro: 'D-03-02-02 não existe: o nível 02 do D-03 é chapa — um lugar só, o D-03-02-01' }, 'o "um endereço só" também');
assert.deepStrictEqual(P.enderecosDosCodigos(['D-03-02-01']).ok, true);
assert.deepStrictEqual([P.posicaoNaPlanta('D-03-02-02'), P.posicaoNaPlanta('d-03-02-01'), P.posicaoNaPlanta('D-03-09-01'), P.posicaoNaPlanta('Z-01-01-01'), P.posicaoNaPlanta('torto')],
  [{ existe: false, erro: 'D-03-02-02 não existe: o nível 02 do D-03 é chapa — um lugar só, o D-03-02-01', certo: 'D-03-02-01' }, { existe: true },
    { existe: false, erro: 'D-03-09-01 não existe: o prédio D-03 tem 4 níveis e 2 apartamentos por nível' }, null, null], 'a posição na planta de hoje');
assert.deepStrictEqual(P.mudar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true }, 'Diego', T0).igual, true, 'já é: nada muda');
assert.strictEqual(A.ler().ajustes.historico.length, 1, 'o "igual" não entra no histórico');
/* outro nível; o J-13 (3 paletes): a chapa tira o 02 e o 03 */
r = P.mudar({ acao: 'chapa', codigo: 'D-03', nivel: 4, chapa: true }, 'Diego', T0 + 1);
assert.deepStrictEqual([r.saiu, P.predio('D-03').chapas, A.ler().ajustes.chapas], [['D-03-04-02'], [2, 4], { 'D-03': [2, 4] }]);
r = P.mudar({ acao: 'chapa', codigo: 'J-13', nivel: 1, chapa: true }, 'Diego', T0 + 2);
assert.deepStrictEqual([r.saiu, r.predio.posicoes, r.predio.defeito], [['J-13-01-02', 'J-13-01-03'], 4, true], '3 paletes: saem o 02 e o 03; a área de defeito continua');
/* desliga: o 02 volta */
r = P.mudar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: false }, 'Diego', T0 + 3);
assert.deepStrictEqual([r.ok, r.saiu, r.entrou, r.predio.chapas, A.ler().ajustes.historico.slice(-1)[0].para], [true, [], ['D-03-02-02'], [4], { chapa: false }]);
P.mudar({ acao: 'chapa', codigo: 'D-03', nivel: 4, chapa: false }, 'Diego', T0 + 4);
assert.deepStrictEqual(['chapas' in P.predio('D-03'), A.ler().ajustes.chapas], [false, { 'J-13': [1] }], 'sem nenhum: sai dos ajustes');
/* as medidas novas levam junto */
P.mudar({ acao: 'chapa', codigo: 'D-05', nivel: 3, chapa: true }, 'Diego', T0);
r = P.mudar({ acao: 'editar', codigo: 'D-05', niveis: 3, aptos: 3 }, 'Diego', T0);
assert.deepStrictEqual([r.saiu, r.entrou, P.predio('D-05').chapas], [[], ['D-05-01-03', 'D-05-02-03'], [3]], '3 paletes: o nível em chapa continua um lugar só');
r = P.mudar({ acao: 'editar', codigo: 'D-05', niveis: 2, aptos: 3 }, 'Diego', T0);
assert.deepStrictEqual([r.saiu, 'chapas' in P.predio('D-05'), A.ler().ajustes.chapas['D-05']], [['D-05-03-01'], false, undefined], 'o nível que deixou de existir sai da lista');
P.mudar({ acao: 'chapa', codigo: 'D-05', nivel: 1, chapa: true }, 'Diego', T0);
r = P.mudar({ acao: 'editar', codigo: 'D-05', niveis: 2, aptos: 1 }, 'Diego', T0);
assert.deepStrictEqual([r.saiu, 'chapas' in P.predio('D-05'), A.ler().ajustes.chapas['D-05']], [['D-05-02-02', 'D-05-02-03'], false, undefined], 'com 1 palete por nível não há chapa');
/* o prédio acrescentado que sai leva a chapa dele: o próximo com o mesmo número nasce sem */
r = P.mudar({ acao: 'novo', rua: 'F', lado: 'impar', niveis: 3, aptos: 2 }, 'Diego', T0);
P.mudar({ acao: 'chapa', codigo: r.codigo, nivel: 2, chapa: true }, 'Diego', T0);
P.mudar({ acao: 'tirar', codigo: r.codigo }, 'Diego', T0);
assert.strictEqual(A.ler().ajustes.chapas[r.codigo], undefined, 'tirou: a chapa sai junto');
r = P.mudar({ acao: 'novo', rua: 'F', lado: 'impar', niveis: 3, aptos: 2 }, 'Diego', T0);
assert.strictEqual('chapas' in P.predio(r.codigo), false, 'o novo com o mesmo número nasce sem');
P.mudar({ acao: 'tirar', codigo: r.codigo }, 'Diego', T0);
/* o nível em chapa que o prédio não tem (o arquivo mexido à mão): não vale */
const ajTxt = fs.readFileSync(process.env.GALPAO_PLANTA_FILE, 'utf8'), ajX = JSON.parse(ajTxt);
fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, JSON.stringify(Object.assign({}, ajX, { chapas: { 'D-03': [9] } }))); P.recarregar();
assert.deepStrictEqual(['chapas' in P.predio('D-03'), P.predio('D-03').posicoes], [false, 8], 'o nível 09 do D-03 (4 níveis): fora');
fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, ajTxt); P.recarregar();
/* a planta mudada ilegível: não muda nada */
const salvo = fs.readFileSync(process.env.GALPAO_PLANTA_FILE, 'utf8');
fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, '{'); P.recarregar();
r = P.mudar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true }, 'Diego', T0);
assert.deepStrictEqual([r.ok, r.status, fs.readFileSync(process.env.GALPAO_PLANTA_FILE, 'utf8')], [false, 409, '{'], 'ilegível: recusado, nada gravado por cima');
fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, salvo); P.recarregar();

/* ═══ C — a contagem: juntar ═══ */
{ const arq = path.join(tmp, 'c', 'galpao-estoque.json'), est = GE.criar({ arquivo: arq });
  const p = (o) => Object.assign({ quem: 'joao', agora: T0 }, o);
  assert.ok(est.definir(p({ endereco: 'D-03-02-01', sku: 'lixa-80', qtd: 5, produto: { nome: 'Lixa 80' } })).ok);
  assert.ok(est.definir(p({ endereco: 'D-03-02-02', sku: 'LIXA-80', qtd: 3 })).ok);
  assert.ok(est.definir(p({ endereco: 'D-03-02-02', sku: 'P2', qtd: 7, produto: { nome: 'Pincel', ean: '789' }, quem: 'maria' })).ok);
  assert.ok(est.definir(p({ endereco: 'A-01-01-01', sku: 'OUTRO', qtd: 1, quem: 'maria' })).ok);
  const antes = fs.readFileSync(arq, 'utf8');
  /* conferir: a mesma conta, sem gravar nada */
  let j = est.juntar({ de: ['D-03-02-02'], para: 'D-03-02-01', quem: 'Diego', agora: T0 + 10, motivo: 'chapa', conferir: true });
  assert.deepStrictEqual([j.ok, j.juntados, j.lancamentos, fs.readFileSync(arq, 'utf8')], [true, [{ sku: 'lixa-80', chave: 'LIXA-80', de: 'D-03-02-02', qtd: 3 }, { sku: 'P2', chave: 'P2', de: 'D-03-02-02', qtd: 7 }], [], antes], 'conferir não grava');
  /* travado pela aprovação: nada muda (nem o outro produto) */
  assert.ok(est.travar('P2'));
  j = est.juntar({ de: ['D-03-02-02'], para: 'D-03-02-01', quem: 'Diego', motivo: 'chapa' });
  assert.deepStrictEqual([j.ok, j.travado, j.erro, fs.readFileSync(arq, 'utf8')], [false, true, 'o admin está lançando P2 no Bling agora — espere uns segundos e tente de novo', antes], 'tudo ou nada');
  est.soltar('P2');
  /* o teto no destino: nada muda */
  const e2 = GE.criar({ arquivo: path.join(tmp, 'c2', 'galpao-estoque.json') });
  e2.definir(p({ endereco: 'X-01-01-01', sku: 'A', qtd: 1 })); e2.definir(p({ endereco: 'X-01-01-02', sku: 'B', qtd: GE.MAX_QTD }));
  e2.definir(p({ endereco: 'X-01-01-01', sku: 'B', qtd: 1 }));
  const a2 = fs.readFileSync(path.join(tmp, 'c2', 'galpao-estoque.json'), 'utf8');
  j = e2.juntar({ de: ['X-01-01-02'], para: 'X-01-01-01', quem: 'Diego' });
  assert.deepStrictEqual([j.ok, j.erro, fs.readFileSync(path.join(tmp, 'c2', 'galpao-estoque.json'), 'utf8')], [false, 'B: a quantidade no destino passaria de ' + GE.MAX_QTD, a2]);
  /* nada pra juntar / pedido vazio / arquivo que não lê */
  assert.deepStrictEqual(est.juntar({ de: ['D-03-04-02'], para: 'D-03-04-01', quem: 'Diego' }), { ok: true, juntados: [], lancamentos: [] }, 'vazio: nada');
  assert.deepStrictEqual([est.juntar({ de: [], para: 'D-03-02-01' }).erro, est.juntar({ de: ['D-03-02-01'], para: 'D-03-02-01' }).erro, est.juntar({ de: ['x'] }).erro],
    ['falta de onde e pra onde juntar', 'falta de onde e pra onde juntar', 'falta de onde e pra onde juntar']);
  const ruim = path.join(tmp, 'c3', 'galpao-estoque.json'); fs.mkdirSync(path.dirname(ruim), { recursive: true }); fs.writeFileSync(ruim, '{');
  assert.deepStrictEqual(GE.criar({ arquivo: ruim }).juntar({ de: ['a'], para: 'b' }).ok, false, 'ilegível: nada');
  /* junta de verdade: soma no 01, o 02 esvazia, o resto não muda */
  const desfAntes = [est.desfaziveisDe('joao').lista.map((x) => x.sku), est.desfaziveisDe('maria').lista.map((x) => x.sku)];
  assert.deepStrictEqual(desfAntes, [['lixa-80'], ['OUTRO', 'P2']]);
  j = est.juntar({ de: ['D-03-02-02'], para: 'D-03-02-01', quem: 'Diego', agora: T0 + 10, motivo: 'chapa' });
  assert.strictEqual(j.ok, true);
  const d = JSON.parse(fs.readFileSync(arq, 'utf8'));
  assert.deepStrictEqual([d.itens['D-03-02-02'], d.itens['D-03-02-01']['LIXA-80'].qtd, d.itens['D-03-02-01'].P2.qtd, d.itens['D-03-02-01'].P2.nome, d.itens['D-03-02-01'].P2.ean, d.itens['A-01-01-01'].OUTRO.qtd],
    [undefined, 8, 7, 'Pincel', '789', 1], 'somou no 01; o 02 sumiu; o produto leva o nome e o EAN');
  assert.deepStrictEqual([d.itens['D-03-02-01'].P2.contado_por, d.itens['D-03-02-01'].P2.contado_em], ['Diego', new Date(T0 + 10).toISOString()], 'como o mover: quem juntou e quando');
  assert.deepStrictEqual(j.lancamentos.map((l) => [l.tipo, l.sku, l.qtd, l.quem, l.motivo, l.celulas]),
    [['mover', 'lixa-80', 3, 'Diego', 'chapa', [{ endereco: 'D-03-02-02', antes: 3, depois: 0 }, { endereco: 'D-03-02-01', antes: 5, depois: 8 }]],
      ['mover', 'P2', 7, 'Diego', 'chapa', [{ endereco: 'D-03-02-02', antes: 7, depois: 0 }, { endereco: 'D-03-02-01', antes: 0, depois: 7 }]]], 'uma linha por produto, com o motivo e quem');
  const h = est.historico({}).linhas;
  assert.deepStrictEqual([h[0].motivo, h[0].sku, h[1].motivo, h[1].sku, h[2].motivo], ['chapa', 'P2', 'chapa', 'lixa-80', undefined], 'no 🕘 Histórico, com o motivo');
  assert.deepStrictEqual(est.historico({ filtro: 'chapa' }).linhas.map((l) => l.sku), ['P2', 'lixa-80'], 'a busca "chapa" acha');
  /* o desfazer: quem juntou não ganha nada pra desfazer; o desfazer guardado de quem mexeu nos produtos juntados acaba; o resto fica */
  assert.deepStrictEqual([est.desfaziveisDe('Diego').lista, est.desfaziveisDe('joao').lista, est.desfaziveisDe('maria').lista.map((x) => x.sku)], [[], [], ['OUTRO']]);
  /* a referência da contagem vai junto, como no mover (duas contagens com fotos diferentes no mesmo lugar: "misto") */
  assert.strictEqual(d.itens['D-03-02-01']['LIXA-80'].ref.misto, true);
  assert.deepStrictEqual(d.itens['D-03-02-01'].P2.ref.id, JSON.parse(antes).itens['D-03-02-02'].P2.ref.id, 'sozinho no destino: a mesma referência');
}

/* ═══ D — a rota da planta: junta nas duas empresas, antes ═══ */
(async () => {
  const RE = require('../lib/checkout/rotas-enderecos');
  limpar();
  const log = [];
  const conta = { minha: 'ok', dela: 'ok', viz: 'ok' };
  const peca = (quem, chave) => (o) => {
    log.push([quem, o.conferir, o.de, o.para, o.quem, o.motivo]);
    const modo = conta[chave];
    if (modo === 'estoura') throw new Error('caiu');
    if (modo === 'vazio') return { ok: true, juntados: [], lancamentos: [] };
    if (modo === 'recusa' || (modo === 'recusa-depois' && !o.conferir)) return { ok: false, erro: 'o admin está lançando P2 no Bling agora' };
    return { ok: true, juntados: [{ sku: quem === 'minha' ? 'LIXA' : 'G1', chave: quem === 'minha' ? 'LIXA' : 'G1', de: o.de[0], qtd: 2 }], lancamentos: [] };
  };
  const vizinha = () => (conta.viz === null ? null : { id: 'good', nome: 'GOOD', local: conta.viz === 'sem' ? {} : { juntarPosicoes: peca('dela', 'dela') } });
  const rodar = async (corpo, semPeca) => {
    let saida = null;
    const hd = RE.criar(Object.assign({ prefixo: '/x', marca: { LOGO: 'l', PREFIXO: '/x', NOME: 'n' }, agora: () => T0, souAdmin: () => true, vizinha,
      json: (res, st, obj) => { saida = { st, obj }; }, readBody: async () => corpo, validarSessao: () => ({ nome: 'Diego' }) },
      semPeca ? {} : { juntarPosicoes: peca('minha', 'minha') }));
    await hd({ headers: {} }, {}, new URL('http://h/x/enderecos-planta-mudar'), 'POST');
    return saida;
  };
  /* liga: confere as duas, junta as duas, muda a planta */
  let s = await rodar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true });
  assert.deepStrictEqual([s.st, s.obj.ok, s.obj.saiu, s.obj.juntou], [200, true, ['D-03-02-02'], [{ sku: 'LIXA', chave: 'LIXA', de: 'D-03-02-02', qtd: 2 }, { sku: 'G1', chave: 'G1', de: 'D-03-02-02', qtd: 2, empresa: 'GOOD' }]]);
  assert.deepStrictEqual(log, [['minha', true, ['D-03-02-02'], 'D-03-02-01', 'Diego', 'chapa'], ['dela', true, ['D-03-02-02'], 'D-03-02-01', 'Diego', 'chapa'],
    ['minha', false, ['D-03-02-02'], 'D-03-02-01', 'Diego', 'chapa'], ['dela', false, ['D-03-02-02'], 'D-03-02-01', 'Diego', 'chapa']], 'confere as duas antes de juntar em qualquer uma');
  /* Codex #1106 (P2): o 01 que não estava no cadastro de endereços entra nele ANTES de juntar (senão o Mapeamento não abriria
     o que foi pra lá) — e a resposta diz, pra imprimir a etiqueta */
  assert.deepStrictEqual([s.obj.cadastrou, (G.buscar('D-03-02-01').endereco || {}).codigo, (G.buscar('D-03-02-01').endereco || {}).criado_por], ['D-03-02-01', 'D-03-02-01', 'Diego'], 'o 01 cadastrado');
  /* já é chapa: não junta de novo; desligar não mexe no estoque */
  log.length = 0;
  s = await rodar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true });
  assert.deepStrictEqual([s.st, s.obj.igual, log, 'juntou' in s.obj], [200, true, [], false]);
  s = await rodar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: false });
  assert.deepStrictEqual([s.st, s.obj.entrou, log], [200, ['D-03-02-02'], []], 'desligar: o 01 fica como está');
  /* 3 paletes: junta o 02 e o 03 */
  s = await rodar({ acao: 'chapa', codigo: 'J-13', nivel: 2, chapa: true });
  assert.deepStrictEqual([s.st, log[0][2], log[0][3]], [200, ['J-13-02-02', 'J-13-02-03'], 'J-13-02-01']);
  P.mudar({ acao: 'chapa', codigo: 'J-13', nivel: 2, chapa: false }, 'Diego', T0);
  /* sem conseguir juntar: nada muda */
  const casos = [['recusa', 'ok', 'ok', false, 'o admin está lançando P2 no Bling agora', 1], ['ok', 'recusa', 'ok', false, 'GOOD: o admin está lançando P2 no Bling agora', 2],
    ['ok', 'estoura', 'ok', false, 'GOOD: caiu', 2], ['ok', 'ok', 'sem', false, 'o WMS da GOOD não está no ar', 0], ['ok', 'ok', 'ok', true, 'a contagem do galpão não está ligada aqui', 0]];
  for (const [minha, dela, viz, semPeca, motivo, chamadas] of casos) {
    Object.assign(conta, { minha, dela, viz }); log.length = 0;
    s = await rodar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true }, semPeca);
    assert.deepStrictEqual([s.st, s.obj.erro, log.length, log.every((x) => x[1] === true), P.aptosNoNivel(P.predio('D-03'), 2)],
      [409, 'não deu pra juntar no D-03-02-01 o que está contado no nível 02 do D-03 (' + motivo + ') — nada foi mudado', chamadas, true, 2], [minha, dela, viz, semPeca].join('/'));
  }
  /* Codex #1106: sem conseguir cadastrar o 01, nada é juntado (só conferido) e a planta não muda */
  Object.assign(conta, { minha: 'ok', dela: 'ok', viz: 'ok' }); log.length = 0;
  const cad = fs.readFileSync(process.env.GALPAO_ENDERECOS_FILE, 'utf8');
  fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, '{');
  s = await rodar({ acao: 'chapa', codigo: 'D-05', nivel: 2, chapa: true });
  assert.deepStrictEqual([s.st, /^não deu pra juntar no D-05-02-01 o que está contado no nível 02 do D-05 \(o cadastro de endereços: .+\) — nada foi mudado$/.test(s.obj.erro), log.map((x) => x[1]), P.aptosNoNivel(P.predio('D-05'), 2)],
    [409, true, [true, true], 2], JSON.stringify(s.obj));
  fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, cad);
  /* sem nada pra juntar, nada é cadastrado (o 01 entra quando a etiqueta dele for impressa, como sempre) */
  Object.assign(conta, { minha: 'vazio', dela: 'vazio' }); log.length = 0;
  s = await rodar({ acao: 'chapa', codigo: 'D-05', nivel: 1, chapa: true });
  assert.deepStrictEqual([s.st, s.obj.juntou, 'cadastrou' in s.obj, G.buscar('D-05-01-01').endereco, log.map((x) => x[1])], [200, [], false, null, [true, true, false, false]], 'nada pra juntar: nada cadastrado');
  P.mudar({ acao: 'chapa', codigo: 'D-05', nivel: 1, chapa: false }, 'Diego', T0);
  /* a 2ª empresa falha DEPOIS de a 1ª juntar (o disco): diz o que já foi, e a planta não muda */
  Object.assign(conta, { minha: 'ok', dela: 'recusa-depois', viz: 'ok' }); log.length = 0;
  s = await rodar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true });
  assert.deepStrictEqual([s.st, s.obj.erro, P.aptosNoNivel(P.predio('D-03'), 2)],
    [409, 'não deu pra juntar no D-03-02-01 o que está contado no nível 02 do D-03 (GOOD: o admin está lançando P2 no Bling agora) — 1 produto já foi pro D-03-02-01, mas a planta não mudou: tente de novo', 2]);
  /* sem vizinha (empresa sozinha no galpão): só a desta */
  Object.assign(conta, { minha: 'ok', dela: 'ok', viz: null }); log.length = 0;
  s = await rodar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true });
  assert.deepStrictEqual([s.st, log.map((x) => x[0]), s.obj.juntou.length, 'cadastrou' in s.obj], [200, ['minha', 'minha'], 1, false], 'o 01 já cadastrado: nada a cadastrar');
  P.mudar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: false }, 'Diego', T0);
  /* o pedido que não vale e a planta ilegível: não junta nada (a planta responde) */
  conta.viz = 'ok';
  for (const [corpo, st] of [[{ acao: 'chapa', codigo: 'D-03', nivel: 9, chapa: true }, 400], [{ acao: 'chapa', codigo: 'G-01', nivel: 2, chapa: true }, 400], [{ acao: 'chapa', codigo: 'B-01', nivel: 2, chapa: true }, 400]]) {
    log.length = 0; s = await rodar(corpo);
    assert.deepStrictEqual([s.st, log], [st, []], JSON.stringify(corpo));
  }
  const ok = fs.readFileSync(process.env.GALPAO_PLANTA_FILE, 'utf8');
  fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, '{'); P.recarregar(); log.length = 0;
  s = await rodar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true });
  assert.deepStrictEqual([s.st, log], [409, []], 'ilegível: nem junta');
  fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, ok); P.recarregar();
  /* o disco da planta falha DEPOIS de juntar (lê, mas não grava): a resposta diz que o estoque já foi pro 01 */
  const passagem = process.env.GALPAO_PLANTA_FILE + '.novo-' + process.pid;
  fs.mkdirSync(passagem); P.recarregar(); log.length = 0;
  s = await rodar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true });
  assert.ok(s.st === 500 && / — o que estava contado no nível já foi pro D-03-02-01 \(lá está certo\); tente de novo$/.test(s.obj.erro) && s.obj.juntou.length === 2 && log.length === 4, JSON.stringify(s));
  assert.strictEqual(P.aptosNoNivel(P.predio('D-03'), 2), 2, 'a planta não mudou');
  fs.rmdirSync(passagem); P.recarregar();
  /* só o admin */
  { let saida = null;
    const hd = RE.criar({ prefixo: '/x', marca: { LOGO: 'l', PREFIXO: '/x', NOME: 'n' }, souAdmin: () => false, juntarPosicoes: peca('minha', 'minha'), vizinha,
      json: (res, st, obj) => { saida = { st, obj }; }, readBody: async () => ({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true }), validarSessao: () => ({ nome: 'joao' }) });
    log.length = 0; await hd({ headers: {} }, {}, new URL('http://h/x/enderecos-planta-mudar'), 'POST');
    assert.deepStrictEqual([saida.st, log], [403, []]); }

  /* ═══ E — a rota da Localização ═══ */
  const R = require('../lib/checkout/rotas-galpao-local');
  limpar();
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'D', predioDe: 3, nivelDe: 1, nivelAte: 4, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'Q', predioDe: 1, nivelDe: 1, nivelAte: 1, aptos: 2 }).enderecos, 'x');   /* (rua fora da planta) */
  const cache = path.join(tmp, 'girassol-backup-offline'), locBling = [], kits = [];
  let erroPlanta = null;
  const ctx = {
    prefixo: '/g', marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), readJson: () => null, CACHE_DIR: cache,
    MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'joao' }), json: (res, st, obj) => { res.st = st; res.o = obj; },
    agora: () => T0, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }), produtoDetalhe: async () => null,
    salvarLocalizacao: async (sku, loc) => { locBling.push([sku, loc]); return { ok: true }; }, blingEsperaMs: 300, blingPrazoMs: 2000,
    erroDaPlanta: () => erroPlanta,
    /* Codex #1106 (P2): o 1º lançamento de um produto pergunta ao Bling se é kit — enquanto isso, o admin liga a chapa */
    ehKitNoBling: async (sku) => { kits.push(sku); if (sku === 'CORRIDA') P.mudar({ acao: 'chapa', codigo: 'D-03', nivel: 4, chapa: true }, 'Diego', T0); return { kit: false, sabido: true }; },
  };
  const L = R.criar(ctx);
  const chama = async (method, caminho, corpo) => { const res = {}; await L({ headers: { cookie: 'ok' }, corpo }, res, new URL('http://x/g' + caminho), method); return res; };
  let x = await chama('POST', '/localizacao-definir', { codigo: 'D-03-02-02', sku: 'P2', qtd: 4 });
  assert.strictEqual(x.st, 200, 'antes da chapa: o 02 existe');
  x = await chama('POST', '/localizacao-definir', { codigo: 'D-03-02-01', sku: 'P3', qtd: 1 });
  P.mudar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true }, 'Diego', T0);
  /* lançar no 02 (a etiqueta velha): recusado, com o lugar certo; o 0 (tirar dele) vale */
  x = await chama('POST', '/localizacao-definir', { codigo: 'D-03-02-02', sku: 'P2', qtd: 5 });
  assert.deepStrictEqual([x.st, x.o.fora, x.o.certo, x.o.erro], [400, true, 'D-03-02-01', 'D-03-02-02 não existe: o nível 02 do D-03 é chapa — um lugar só, o D-03-02-01 (a etiqueta do D-03-02-02 saiu de uso: lance no D-03-02-01)']);
  kits.length = 0;
  x = await chama('POST', '/localizacao-definir', { codigo: 'D-03-02-02', sku: 'NOVO-1', qtd: 5 });
  assert.deepStrictEqual([x.st, x.o.fora, kits], [400, true, []], 'o produto novo na posição que saiu: recusado antes de perguntar ao Bling se é kit');
  x = await chama('POST', '/localizacao-definir', { codigo: 'D-03-09-01', sku: 'P2', qtd: 5 });
  assert.deepStrictEqual([x.st, x.o.erro], [400, 'D-03-09-01 não está cadastrado — imprima a etiqueta em 🏷️ Endereços primeiro'], 'o que nem está cadastrado continua o de sempre');
  x = await chama('POST', '/localizacao-definir', { codigo: 'Q-01-01-02', sku: 'P2', qtd: 1 });
  assert.strictEqual(x.st, 200, 'rua fora da planta: quem decide é o cadastro, como sempre');
  /* mover PRA ele: recusado; DELE pro 01: vale */
  x = await chama('POST', '/localizacao-mover', { de: 'D-03-02-01', para: 'D-03-02-02', sku: 'P3', qtd: 1 });
  assert.deepStrictEqual([x.st, x.o.fora, x.o.certo], [400, true, 'D-03-02-01']);
  x = await chama('POST', '/localizacao-mover', { de: 'D-03-02-02', para: 'D-03-02-01', sku: 'P2', qtd: 1 });
  assert.deepStrictEqual([x.st, x.o.de, x.o.para], [200, { endereco: 'D-03-02-02', qtd: 3 }, { endereco: 'D-03-02-01', qtd: 1 }], 'tirar de lá vale');
  /* o desfazer que devolveria pro 02: parado; o que devolve pro 01, não */
  x = await chama('POST', '/localizacao-desfazer', { id: (await chama('GET', '/localizacao-desfazer')).o.ultimo.id });
  assert.deepStrictEqual([x.st, x.o.fora, x.o.erro], [409, true, 'D-03-02-02 saiu da planta depois do seu lançamento (D-03-02-02 não existe: o nível 02 do D-03 é chapa — um lugar só, o D-03-02-01 (a etiqueta do D-03-02-02 saiu de uso: lance no D-03-02-01)) — não dá mais pra desfazer: lance a correção']);
  x = await chama('POST', '/localizacao-definir', { codigo: 'D-03-02-02', sku: 'P2', qtd: 0 });
  assert.strictEqual(x.st, 200, 'o 🗑️ dele vale');
  x = await chama('POST', '/localizacao-desfazer', { id: x.o.lancamento.id });
  assert.deepStrictEqual([x.st, x.o.fora], [409, true], 'desfazer o 🗑️ devolveria pro 02: parado');
  x = await chama('POST', '/localizacao-definir', { codigo: 'D-03-02-01', sku: 'P3', qtd: 2 });
  x = await chama('POST', '/localizacao-desfazer', { id: x.o.lancamento.id });
  assert.strictEqual(x.st, 200, 'o do 01: desfaz');
  /* Codex #1106 (P2): a chapa ligada ENQUANTO o Bling respondia se é kit — confere de novo depois, e recusa */
  x = await chama('POST', '/localizacao-definir', { codigo: 'D-03-04-02', sku: 'CORRIDA', qtd: 3 });
  assert.deepStrictEqual([x.st, x.o.fora, x.o.certo, (await chama('GET', '/localizacao-ver?codigo=D-03-04-02')).o.itens], [400, true, 'D-03-04-01', []], 'a chapa ligada no meio: recusado, nada gravado');
  P.mudar({ acao: 'chapa', codigo: 'D-03', nivel: 4, chapa: false }, 'Diego', T0);
  /* com a planta mudada ilegível, nada é recusado no escuro */
  erroPlanta = 'ilegível';
  x = await chama('POST', '/localizacao-definir', { codigo: 'D-03-02-02', sku: 'P9', qtd: 1 });
  assert.strictEqual(x.st, 200, 'planta ilegível: não recusa');
  erroPlanta = null;
  /* juntarPosicoes: junta, e a localização no Bling de quem mudou de lugar sobe sozinha; conferir não */
  locBling.length = 0;
  let jp = L.juntarPosicoes({ de: ['D-03-02-02'], para: 'D-03-02-01', quem: 'Diego', agora: T0, motivo: 'chapa', conferir: true });
  assert.deepStrictEqual([jp.ok, jp.juntados.map((z) => z.chave), 'bling' in jp], [true, ['P9'], false]);
  await new Promise((ok) => setTimeout(ok, 30));
  assert.deepStrictEqual(locBling, [], 'conferir não sobe nada');
  jp = L.juntarPosicoes({ de: ['D-03-02-02'], para: 'D-03-02-01', quem: 'Diego', agora: T0, motivo: 'chapa' });
  assert.deepStrictEqual([jp.ok, jp.bling, jp.lancamentos[0].motivo], [true, 1, 'chapa']);
  await new Promise((ok) => setTimeout(ok, 30));
  assert.deepStrictEqual(locBling, [['P9', 'D-03-02-01']], 'a localização no Bling: o 01');
  const ver = await chama('GET', '/localizacao-ver?codigo=D-03-02-02');
  assert.deepStrictEqual(ver.o.itens, [], 'o 02 ficou vazio');

  /* ═══ F — as telas ═══ */
  limpar();
  P.mudar({ acao: 'chapa', codigo: 'D-03', nivel: 2, chapa: true }, 'Diego', T0);
  const pr = P.predio('D-03');
  assert.deepStrictEqual([M.aptosNoNivel(pr, 2), M.aptosNoNivel(pr, 1), M.textoChapas(pr), M.textoChapas(P.predio('D-05')), M.textoChapas(Object.assign({}, pr, { chapas: [2, 3, 4] }))],
    [1, 2, ' · nível 02 em chapa', '', ' · níveis 02, 03 e 04 em chapa']);
  assert.deepStrictEqual(INV.posicoesDe(pr), ['D-03-01-01', 'D-03-01-02', 'D-03-02-01', 'D-03-03-01', 'D-03-03-02', 'D-03-04-01', 'D-03-04-02'], 'a tela: as mesmas posições do servidor');
  assert.deepStrictEqual([INV.nomeApto(pr, 1, true, 2), INV.nomeApto(pr, 1, true, 3), INV.nomeApto(pr, 2, true), INV.nomeApto(pr, 1, false, 2)],
    ['Apto 01 (chapa)', 'Apto 01 (esquerda)', 'Apto 02 (direita)', 'apartamento 01 (chapa)'], 'o nome do lugar');
  assert.strictEqual(INV.nomeApto(pr, 2, true, 2), 'Apto 02', 'o 02 do nível em chapa (a etiqueta velha): sem lado nenhum');
  const v = INV.vistaPredio(pr, INV.indexar([{ sku: 'X', total: 3, locais: [{ endereco: 'D-03-02-01', qtd: 3 }] }]), {});
  const linhaN = (n) => v.slice(v.indexOf('data-nivel="' + n + '"'), v.indexOf('</div></div>', v.indexOf('data-nivel="' + n + '"')));
  assert.deepStrictEqual([(linhaN(2).match(/class="pp-pos/g) || []).length, (linhaN(3).match(/class="pp-pos/g) || []).length], [1, 2], 'o nível em chapa: um vão só');
  assert.ok(/class="pp-pos tem chapa" data-acao="abrir" data-end="D-03-02-01" title="D-03-02-01" aria-label="D-03-02-01 · apartamento 01 \(chapa\) · 1 SKU · 3 un\."/.test(linhaN(2)) && linhaN(2).includes('<span class="pp-tag">🪵 chapa</span>'), linhaN(2));
  const naViga = (v.match(/class="etq" data-acao="abrir" data-end="(D-03-\d\d-\d\d)">([▲▼])/g) || []).map((z) => /data-end="([^"]+)">(.)/.exec(z).slice(1).join(''));
  assert.deepStrictEqual(naViga.filter((z) => /^D-03-0[12]/.test(z)).sort(), ['D-03-01-01▼', 'D-03-01-02▼', 'D-03-02-01▲'], 'a viga do 02 (chapa): o ▼ dos dois do chão e UM ▲ — o do 01');
  assert.ok(v.includes('porta-palete · 4 níveis × 2 apartamentos · nível 02 em chapa · '), 'o resumo do prédio');
  /* o chão em chapa: um ▼ só na viga do 02 */
  const chao = INV.vistaPredio(Object.assign({}, pr, { chapas: [1] }), null, {});
  assert.deepStrictEqual((chao.match(/data-end="(D-03-01-\d\d)">▼/g) || []).length, 1, 'o chão em chapa: uma etiqueta');
  assert.deepStrictEqual(INV.opcoesPosicoes(pr).match(/value="D-03-02-\d\d"/g), ['value="D-03-02-01"'], 'o ➡️ Mover só oferece o lugar que existe');
  assert.ok(INV.historicoHtml([{ id: '1', tipo: 'mover', quando: 'x', quem: 'Diego', sku: 'P2', qtd: 7, motivo: 'chapa', celulas: [{ endereco: 'D-03-02-02', antes: 7, depois: 0 }, { endereco: 'D-03-02-01', antes: 0, depois: 7 }] }])
    .includes('<span class="hi-tipo">➡️ Mover 7 un. · o nível virou chapa</span>'), 'o 🕘 Histórico diz por quê');
  /* o Mapeamento: o aviso no card da posição que saiu da planta; o título do prédio no mapa */
  const loc = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/localizacao.html'), 'utf8');
  assert.ok(loc.includes("if (prA && INV.posicoesDe(prA).indexOf(e.codigo) < 0) {") && loc.includes("'o nível ' + nv + ' do ' + esc(prA.codigo) + ' é chapa, um lugar só: o <button type=\"button\" class=\"etq\" data-acao=\"abrir\" data-end=\"' + esc(certo) + '\">'"), 'o aviso no card');
  assert.ok(loc.includes("INV.nomeApto(porCodigo[INV.predioDe(e.codigo)] || null, e.apto, true, e.nivel)") && loc.includes("' apartamentos') + M.textoChapas(p) : b.dataset.predio"), 'o nome com o nível; o título');
  assert.ok(loc.includes('  .pp-pos.chapa{grid-column:1/-1} '), 'o vão da largura toda');
  /* a ✏️ Planta: as caixinhas por nível, as perguntas, o que sai com as medidas novas */
  const end = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/enderecos.html'), 'utf8');
  const fn = (nome) => { const i = end.indexOf('function ' + nome + '('); return end.slice(i, end.indexOf('\n}\n', i) + 2); };
  const saem = new Function('M', fn('posicoesQueSaem') + '; return posicoesQueSaem;')(M);
  assert.deepStrictEqual([saem(pr, 4, 2), saem(pr, 3, 2), saem(pr, 4, 1), saem(pr, 4, 3)], [[], ['D-03-04-01', 'D-03-04-02'], ['D-03-01-02', 'D-03-03-02', 'D-03-04-02'], []], 'o que sai com as medidas novas');
  const feita = new Function(fn('textoChapaFeita') + '; return textoChapaFeita;')();
  assert.strictEqual(feita({ codigo: 'D-03', nivel: 2, predio: pr, saiu: ['D-03-02-02'], entrou: [], juntou: [{ sku: 'A' }, { sku: 'B' }] }),
    '✅ D-03: o nível 02 agora é chapa (um lugar só, o D-03-02-01) · 2 produtos foram pro D-03-02-01 (está no 🕘 Histórico) · tire a etiqueta de D-03-02-02');
  assert.strictEqual(feita({ codigo: 'D-03', nivel: 2, predio: pr, saiu: ['D-03-02-02'], entrou: [], juntou: [{ sku: 'A' }], cadastrou: 'D-03-02-01' }),
    '✅ D-03: o nível 02 agora é chapa (um lugar só, o D-03-02-01) · 1 produto foi pro D-03-02-01 (está no 🕘 Histórico) · tire a etiqueta de D-03-02-02 · imprima a etiqueta do D-03-02-01 na aba 🗺️ Mapa', 'o 01 cadastrado agora: imprimir');
  assert.strictEqual(feita({ codigo: 'D-03', nivel: 2, predio: pr, saiu: ['D-03-02-02'], entrou: [], juntou: [] }), '✅ D-03: o nível 02 agora é chapa (um lugar só, o D-03-02-01) · não tinha nada contado no resto do nível · tire a etiqueta de D-03-02-02');
  assert.strictEqual(feita({ codigo: 'D-03', nivel: 2, predio: P.predio('D-05'), saiu: [], entrou: ['D-03-02-02'] }),
    '✅ D-03: o nível 02 voltou a ter 2 paletes · o que estava contado continua no D-03-02-01 · imprima a etiqueta de D-03-02-02 na aba 🗺️ Mapa');
  assert.ok(end.includes("mudarPlanta({ acao: 'chapa', codigo: p.codigo, nivel: n, chapa: v });") && end.includes("if (!confirm(pergunta)) { el.checked = !v; return; }"), 'a caixinha pergunta antes e volta se desistir');
  assert.ok(end.includes('  .chk{display:flex;flex-direction:row;'), 'a caixinha do lado do texto');
  assert.ok(end.includes("const comChapa = !!(p && p.tipo === 'palete' && p.aptos >= 2);") && end.includes("j.acao === 'chapa' ? textoChapaFeita(j) :"), 'só no porta-palete de 2 ou mais');
  const pag = require('../lib/checkout/painel/enderecos').renderizar({ LOGO: 'l.png', PREFIXO: '/g', NOME: 'Girassol' }, { admin: true });
  assert.ok(pag.includes('<div id="eChapas" hidden>') && pag.includes('<div id="eChapasNiveis" class="acoes"></div>'), 'a ✏️ Planta tem o lugar das caixinhas');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('✓ teste-galpao-nivel-chapa: o admin marca um nível do porta-palete como chapa (um lugar só, o 01) e desmarca — o estoque dos outros apartamentos vai pro 01 nas duas empresas antes (tudo ou nada, no 🕘 Histórico), a etiqueta velha é recusada com o lugar certo, o desenho, a impressão e as listas seguem');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
