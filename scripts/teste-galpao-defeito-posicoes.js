'use strict';
/* scripts/teste-galpao-defeito-posicoes.js — A ÁREA DE DEFEITO EM POSIÇÕES (05/12/2026)

   O dono: "quero designar um prédio inteiro pra defeitos, igual é hoje o J-13. então acha q consegue adicionar essa
   possibilidade de eu editar e criar uma área ou posições em um prédio específicas, pra tornar espaço de defeito?". O prédio
   inteiro já tinha a chave (scripts/teste-galpao-defeito.js); agora também posição por posição. Confere:
     A. a planta (lib/galpao-planta): marcar e desmarcar uma posição (nos ajustes, com quem e quando); ehDefeito da posição
        (e não das vizinhas, nem do prédio); o prédio lista as dele (defeitoPos); o que não vale (posição fora da planta,
        prédio inteiro de defeito, sem sim/não); ligar o prédio inteiro leva as marcas dele; a posição que sai da planta
        continua de defeito (o que ficou contado nela não troca de conta); o prédio acrescentado com posição marcada não sai;
        o ↩️ Desfazer de antes da marca enxerga a mudança (defeitoMudouDesde); o arquivo com marca estranha é ilegível;
     B. a rota (lib/checkout/rotas-enderecos): só com a POSIÇÃO vazia nas empresas do galpão — o resto do prédio não segura;
        sem dar pra conferir, não muda;
     C. as telas: o prédio com algumas posições ganha a marca no mapa (mapa-galpao.marcarDefeito) e o card do prédio no
        Mapeamento risca as posições (inventario-galpao.vistaPredio). A grade da ✏️ Editar planta: scripts/teste-galpao-planta-tela.js */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-defpos-'));
process.env.GALPAO_PLANTA_FILE = path.join(dir, 'ajustes.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'enderecos.json');   /* (a chapa cadastra o 01 quando tem o que juntar: nunca no /data de verdade) */
const P = require('../lib/galpao-planta');
const A = require('../lib/galpao-planta-ajustes');
const M = require('../lib/checkout/painel/mapa-galpao');
const INV = require('../lib/checkout/painel/inventario-galpao');
const T0 = Date.UTC(2026, 11, 5, 12, 0, 0);

let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* ═══ A — a planta ═══ */
P.recarregar();
let r = P.mudar({ acao: 'defeito', codigo: 'a-05-02-01', defeito: true }, 'Diego', T0);
assert.deepStrictEqual([r.ok, r.acao, r.codigo, r.predio.defeito, r.predio.defeitoPos, r.saiu, r.entrou], [true, 'defeito', 'A-05-02-01', undefined, ['A-05-02-01'], [], []], 'marcou só ela');
assert.deepStrictEqual([P.ehDefeito('A-05-02-01'), P.ehDefeito('a-05-02-01'), P.ehDefeito('A-05-02-02'), P.ehDefeito('A-05-01-01'), P.ehDefeito('A-05'), P.ehDefeito('A-07-02-01')],
  [true, true, false, false, false, false], 'a posição é; as vizinhas e o prédio não');
let aj = A.ler().ajustes;
assert.deepStrictEqual([aj.defeitoPos, aj.defeito, aj.historico[aj.historico.length - 1]],
  [{ 'A-05-02-01': true }, {}, { em: new Date(T0).toISOString(), por: 'Diego', acao: 'defeito', codigo: 'A-05-02-01', de: { defeito: false }, para: { defeito: true } }], 'nos ajustes, com quem e quando');
assert.strictEqual(P.mudar({ acao: 'defeito', codigo: 'A-05-02-01', defeito: true }, 'Diego', T0).igual, true, 'já é: nada muda');
P.mudar({ acao: 'defeito', codigo: 'A-05-02-02', defeito: true }, 'Diego', T0 + 1);
P.mudar({ acao: 'defeito', codigo: 'A-05-05-02', defeito: true }, 'Diego', T0 + 2);
assert.deepStrictEqual(P.predio('A-05').defeitoPos, ['A-05-02-01', 'A-05-02-02', 'A-05-05-02'], 'o prédio lista as dele, de baixo pra cima');
assert.ok(P.ruas().find((x) => x.rua === 'A').impar.find((p) => p.codigo === 'A-05').defeitoPos.length === 3 && !('defeitoPos' in P.predio('A-07')), 'a tela recebe (e quem não tem não leva)');
r = P.mudar({ acao: 'defeito', codigo: 'A-05-02-02', defeito: false }, 'Diego', T0 + 3);
assert.deepStrictEqual([r.ok, P.ehDefeito('A-05-02-02'), A.ler().ajustes.defeitoPos], [true, false, { 'A-05-02-01': true, 'A-05-05-02': true }], 'desmarcou: a chave sai');
/* o que não vale */
for (const [o, re] of [[{ acao: 'defeito', codigo: 'A-05-06-01', defeito: true }, /^A-05-06-01 não existe: o prédio A-05 tem 5 níveis/], [{ acao: 'defeito', codigo: 'Z-01-01-01', defeito: true }, /o prédio Z-01 não está na planta/],
  [{ acao: 'defeito', codigo: 'J-13-01-01', defeito: true }, /^o J-13 inteiro já é área de defeito — pra marcar só algumas posições, desligue o prédio inteiro antes$/],
  [{ acao: 'defeito', codigo: 'A-05-03-01' }, /diga se o A-05-03-01 é área de defeito/], [{ acao: 'defeito', codigo: 'A-05-03-01', defeito: 'sim' }, /diga se o A-05-03-01 é área de defeito/]]) {
  const x = P.mudar(o, 'Diego', T0);
  assert.ok(!x.ok && x.status === 400 && re.test(x.erro), JSON.stringify(o) + ' → ' + JSON.stringify(x));
}
assert.deepStrictEqual(A.ler().ajustes.defeitoPos, { 'A-05-02-01': true, 'A-05-05-02': true }, 'nada gravado pelos recusados');
/* o nível em chapa: a posição que existe é a 01 do nível (a 02 não) */
assert.strictEqual(P.mudar({ acao: 'chapa', codigo: 'A-07', nivel: 3, chapa: true }, 'Diego', T0).ok, true);
assert.ok(/não existe: o nível 03 do A-07 é chapa/.test(P.mudar({ acao: 'defeito', codigo: 'A-07-03-02', defeito: true }, 'Diego', T0).erro));
assert.strictEqual(P.mudar({ acao: 'defeito', codigo: 'A-07-03-01', defeito: true }, 'Diego', T0).ok, true);
assert.deepStrictEqual(P.predio('A-07').defeitoPos, ['A-07-03-01']);
P.mudar({ acao: 'defeito', codigo: 'A-07-03-01', defeito: false }, 'Diego', T0); P.mudar({ acao: 'chapa', codigo: 'A-07', nivel: 3, chapa: false }, 'Diego', T0);
/* o ↩️ Desfazer de antes da marca: a conta da posição mudou (a do prédio também conta; outra posição, não) */
assert.deepStrictEqual([P.defeitoMudouDesde('A-05-02-01', new Date(T0 - 1).toISOString()), P.defeitoMudouDesde('A-05-02-01', new Date(T0 + 1).toISOString()),
  P.defeitoMudouDesde('A-05-03-01', new Date(T0 - 1).toISOString()), P.defeitoMudouDesde('A-05-02-02', new Date(T0 + 2).toISOString())], [true, false, false, true], 'defeitoMudouDesde por posição');
/* a posição que sai da planta (o prédio perdeu o nível 05) continua de defeito: o que ficou contado nela não troca de conta
   sozinho; o prédio não lista (ela não existe hoje) e, voltando o nível, ela volta marcada */
assert.strictEqual(P.mudar({ acao: 'editar', codigo: 'A-05', niveis: 4, aptos: 2 }, 'Diego', T0 + 4).ok, true);
assert.deepStrictEqual([P.ehDefeito('A-05-05-02'), P.predio('A-05').defeitoPos, A.ler().ajustes.defeitoPos['A-05-05-02']], [true, ['A-05-02-01'], true], 'saiu da planta: continua de defeito');
assert.strictEqual(P.mudar({ acao: 'defeito', codigo: 'A-05-05-02', defeito: false }, 'Diego', T0).ok, false, 'e não dá pra desmarcar uma que não existe hoje');
P.mudar({ acao: 'editar', codigo: 'A-05', niveis: 5, aptos: 2 }, 'Diego', T0 + 5);
assert.deepStrictEqual(P.predio('A-05').defeitoPos, ['A-05-02-01', 'A-05-05-02'], 'o nível voltou: ela volta marcada');
/* ligar o prédio inteiro leva as marcas dele (o prédio todo cobre); desligar deixa o prédio todo fora */
r = P.mudar({ acao: 'defeito', codigo: 'A-05', defeito: true }, 'Diego', T0 + 6);
aj = A.ler().ajustes;
assert.deepStrictEqual([r.ok, r.predio.defeito, r.predio.defeitoPos, aj.defeito, aj.defeitoPos, aj.historico[aj.historico.length - 1].posicoes, P.ehDefeito('A-05-03-01')],
  [true, true, undefined, { 'A-05': true }, {}, ['A-05-02-01', 'A-05-05-02'], true], 'o prédio inteiro cobre (e o histórico diz quais saíram)');
P.mudar({ acao: 'defeito', codigo: 'A-05', defeito: false }, 'Diego', T0 + 7);
assert.deepStrictEqual([P.ehDefeito('A-05-02-01'), P.ehDefeito('A-05-03-01'), A.ler().ajustes.defeito, A.ler().ajustes.defeitoPos], [false, false, {}, {}], 'desligado: nada fica');
/* desligar o prédio NÃO mexe nas posições marcadas depois (de outro prédio, por exemplo) */
P.mudar({ acao: 'defeito', codigo: 'B-04-01-01', defeito: true }, 'Diego', T0 + 8);
P.mudar({ acao: 'defeito', codigo: 'B-04-01-01', defeito: false }, 'Diego', T0 + 9);
/* o prédio acrescentado com posição marcada não sai (o próximo com o número herdaria a marca) */
assert.strictEqual(P.mudar({ acao: 'novo', rua: 'K', lado: 'impar', niveis: 3, aptos: 1 }, 'Diego', T0).codigo, 'K-07');
assert.strictEqual(P.mudar({ acao: 'defeito', codigo: 'K-07-02-01', defeito: true }, 'Diego', T0).ok, true);
r = P.mudar({ acao: 'tirar', codigo: 'K-07' }, 'Diego', T0);
assert.deepStrictEqual([r.ok, r.erro, P.predio('K-07') && P.predio('K-07').codigo], [false, 'o K-07 tem posição de área de DEFEITO (K-07-02-01) — desmarque antes de tirar', 'K-07'], 'não sai');
P.mudar({ acao: 'defeito', codigo: 'K-07-02-01', defeito: false }, 'Diego', T0);
assert.strictEqual(P.mudar({ acao: 'tirar', codigo: 'K-07' }, 'Diego', T0).ok, true, 'desmarcada: sai');
/* arquivo com marca estranha: ilegível (a planta usa a do código; mudar é recusado) */
const bom = fs.readFileSync(process.env.GALPAO_PLANTA_FILE, 'utf8');
for (const estranho of [{ defeitoPos: { 'A-05-02-01': 'sim' } }, { defeitoPos: { 'A-05-02-01': false } }, { defeitoPos: { 'A-05': true } }, { defeitoPos: { torto: true } }, { defeitoPos: [] },
  { defeitoPos: Object.fromEntries(Array.from({ length: A.MAX_DEFEITO_POS + 1 }, (x, i) => ['A-01-01-' + String(i).padStart(2, '0'), true])) }]) {
  fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, JSON.stringify(estranho));
  const l = A.ler();
  assert.ok(!l.ok && /posição de defeito inválida|formato desconhecido/.test(l.erro), JSON.stringify(estranho).slice(0, 80) + ' → ' + JSON.stringify(l));
  P.recarregar();
  assert.strictEqual(P.mudar({ acao: 'defeito', codigo: 'A-05-02-01', defeito: true }, 'Diego', T0).status, 409, 'e nada é gravado por cima');
}
fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, bom); P.recarregar();
assert.deepStrictEqual(A.ler().ajustes.defeitoPos, {}, 'o arquivo bom de volta');
/* gravar e ler: a marca vai e volta */
P.mudar({ acao: 'defeito', codigo: 'A-05-02-01', defeito: true }, 'Diego', T0 + 10);
assert.deepStrictEqual(JSON.parse(fs.readFileSync(process.env.GALPAO_PLANTA_FILE, 'utf8')).defeitoPos, { 'A-05-02-01': true });

/* ═══ C — as telas (antes da rota, que mexe na planta) ═══ */
{ /* o mapa: o prédio com algumas posições ganha a pl-defeito-parte e o título diz quantas; o inteiro, como sempre */
  const el = (cod, titulo) => { const a = { 'data-predio': cod }; if (titulo) a.title = titulo; const cls = new Set();
    return { cls, getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = v; }, classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) }, a }; };
  const els = [el('J-13', 'J-13'), el('A-05', 'A-05'), el('A-07', 'A-07')];
  const raizDom = { querySelectorAll: (q) => (q === '[data-predio]' ? els : []) };
  P.mudar({ acao: 'defeito', codigo: 'A-05-01-02', defeito: true }, 'Diego', T0 + 11);
  let ruas = P.ruas();
  assert.strictEqual(M.marcarDefeito(raizDom, ruas), 1, 'conta só o prédio inteiro');
  const ver = () => els.map((x) => [x.cls.has('pl-defeito'), x.cls.has('pl-defeito-parte'), x.a.title]);
  assert.deepStrictEqual(ver(), [[true, false, 'J-13 · 🛠️ área de defeito'], [false, true, 'A-05 · 🛠️ área de defeito em 2 posições'], [false, false, 'A-07']]);
  M.marcarDefeito(raizDom, ruas);
  assert.deepStrictEqual(ver()[1], [false, true, 'A-05 · 🛠️ área de defeito em 2 posições'], 'de novo: o título não acumula');
  ruas.find((x) => x.rua === 'A').impar.find((p) => p.codigo === 'A-05').defeitoPos = ['A-05-02-01'];
  M.marcarDefeito(raizDom, ruas);
  assert.strictEqual(els[1].a.title, 'A-05 · 🛠️ área de defeito em 1 posição', 'uma: no singular, trocando o texto de antes');
  ruas.find((x) => x.rua === 'A').impar.find((p) => p.codigo === 'A-05').defeito = true;
  M.marcarDefeito(raizDom, ruas);
  assert.deepStrictEqual(ver()[1], [true, false, 'A-05 · 🛠️ área de defeito'], 'virou inteiro: a marca do inteiro, sem a de parte');
  delete ruas.find((x) => x.rua === 'A').impar.find((p) => p.codigo === 'A-05').defeito;
  delete ruas.find((x) => x.rua === 'A').impar.find((p) => p.codigo === 'A-05').defeitoPos;
  M.marcarDefeito(raizDom, ruas);
  assert.deepStrictEqual(ver()[1], [false, false, 'A-05'], 'deixou de ser: perde a marca');
  /* o card do prédio no Mapeamento: as posições marcadas riscadas (e o rótulo diz); no prédio inteiro, todas */
  ruas = P.ruas();
  const a05 = ruas.find((x) => x.rua === 'A').impar.find((p) => p.codigo === 'A-05'), j13 = ruas.find((x) => x.rua === 'J').impar.find((p) => p.codigo === 'J-13');
  const ix = INV.indexar([{ sku: 'P-1', nome: 'P', total: 3, locais: [{ endereco: 'A-05-02-01', qtd: 3 }] }]);
  const pos = (h) => [...h.matchAll(/<button type="button" class="pp-pos([^"]*)" data-acao="abrir" data-end="([^"]+)" title="([^"]*)" aria-label="([^"]*)"/g)].map((m) => ({ c: m[2], cls: m[1].trim().split(' ').filter(Boolean), t: m[3], l: m[4] }));
  const v = pos(INV.vistaPredio(a05, ix));
  assert.deepStrictEqual(v.filter((x) => x.cls.indexOf('defeito') >= 0).map((x) => x.c), ['A-05-02-01', 'A-05-01-02'], 'só as marcadas, riscadas');
  const m1 = v.find((x) => x.c === 'A-05-02-01'), m2 = v.find((x) => x.c === 'A-05-02-02');
  assert.deepStrictEqual([m1.cls, m1.t, /^A-05-02-01 · .* · área de defeito · /.test(m1.l), m2.cls, m2.t, /área de defeito/.test(m2.l)],
    [['tem', 'defeito'], 'A-05-02-01 · 🛠️ área de defeito', true, [], 'A-05-02-02', false], 'a classe, o título e o rótulo (a com produto continua com o "tem")');
  const vj = pos(INV.vistaPredio(j13, null));
  assert.ok(vj.length === 6 && vj.every((x) => x.cls.indexOf('defeito') >= 0), 'J-13 inteiro: todas');
  const lh = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/localizacao.html'), 'utf8'), eh = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/enderecos.html'), 'utf8');
  const css = (h) => h.slice(h.indexOf('<style>'), h.indexOf('</style>'));
  assert.ok(css(lh).includes('\n  .pp-pos.defeito{outline:2px dashed var(--difere);') && css(lh).includes("\n  .pl-desenho button.pl.pl-defeito-parte::after{content:'🛠️';") && css(eh).includes("\n  .pl-desenho button.pl.pl-defeito-parte::after,.cel.pl-defeito-parte::after{content:'🛠️';"),
    'as duas telas pintam a posição e o prédio com parte de defeito');
  P.mudar({ acao: 'defeito', codigo: 'A-05-01-02', defeito: false }, 'Diego', T0 + 12);
}

/* ═══ B — a rota: só com a POSIÇÃO vazia nas empresas do galpão ═══ */
(async () => {
  const RE = require('../lib/checkout/rotas-enderecos');
  const conta = { minhas: { ok: true, itens: [] }, dela: { ok: true, itens: [] }, viz: 'ok' };
  const vizinha = () => (conta.viz === null ? null : { id: 'good', nome: 'GOOD', local: conta.viz === 'sem' ? null : { contadoNoPredio: (pr) => { conta.pedidoDela = pr; return conta.dela; } } });
  const rodar = async (corpo, semPeca, extra) => {
    let saida = null;
    const h = RE.criar(Object.assign({ prefixo: '/x', marca: { LOGO: 'l', PREFIXO: '/x', NOME: 'n' }, agora: () => T0 + 100, souAdmin: () => true, vizinha,
      json: (res, st, obj) => { saida = { st, obj }; }, readBody: async () => corpo, validarSessao: () => ({ nome: 'diego' }) },
      semPeca ? {} : { contadoNoPredio: (pr) => { conta.pedidoMinhas = pr; return conta.minhas; } }, extra || {}));
    await h({ headers: {} }, {}, new URL('http://h/x/enderecos-planta-mudar'), 'POST');
    return saida;
  };
  P.recarregar();
  /* o resto do prédio com produto não segura: só a posição */
  conta.minhas = { ok: true, itens: [{ endereco: 'A-05-03-01', sku: 'LIXA-80', qtd: 5 }] };
  conta.dela = { ok: true, itens: [{ endereco: 'A-05-04-02', sku: 'G1', qtd: 1 }] };
  let s = await rodar({ acao: 'defeito', codigo: 'A-05-02-02', defeito: true });
  assert.deepStrictEqual([s.st, s.obj.ok, s.obj.codigo, conta.pedidoMinhas, conta.pedidoDela, P.ehDefeito('A-05-02-02')], [200, true, 'A-05-02-02', 'A-05', 'A-05', true], 'vazia: muda (o resto do prédio não importa)');
  /* com produto nela (desta empresa ou da vizinha): não muda, com a lista */
  conta.minhas = { ok: true, itens: [{ endereco: 'A-05-02-02', sku: 'DEF-1', qtd: 2 }, { endereco: 'A-05-03-01', sku: 'LIXA-80', qtd: 5 }] };
  s = await rodar({ acao: 'defeito', codigo: 'A-05-02-02', defeito: false });
  assert.deepStrictEqual([s.st, s.obj.erro, s.obj.contado, P.ehDefeito('A-05-02-02')],
    [409, 'o A-05-02-02 tem produto contado (DEF-1 ×2) — mova (➡️) ou apague (🗑️) o que está lá antes de mudar a área de defeito', [{ endereco: 'A-05-02-02', sku: 'DEF-1', qtd: 2 }], true], 'desmarcar com produto: não muda');
  conta.minhas = { ok: true, itens: [] }; conta.dela = { ok: true, itens: [{ endereco: 'A-05-03-02', sku: 'G2', qtd: 3 }] };
  s = await rodar({ acao: 'defeito', codigo: 'A-05-03-02', defeito: true });
  assert.deepStrictEqual([s.st, s.obj.erro, s.obj.contado[0].empresa, P.ehDefeito('A-05-03-02')],
    [409, 'o A-05-03-02 tem produto contado (G2 ×3 (GOOD)) — mova (➡️) ou apague (🗑️) o que está lá antes de mudar a área de defeito', 'GOOD', false], 'da vizinha também segura');
  /* sem dar pra conferir: não muda */
  conta.dela = { ok: true, itens: [] };
  for (const [viz, semPeca, motivo] of [['sem', false, 'o WMS da GOOD não está no ar'], ['ok', true, 'a contagem do galpão não está ligada aqui']]) {
    conta.viz = viz;
    s = await rodar({ acao: 'defeito', codigo: 'A-05-03-02', defeito: true }, semPeca);
    assert.deepStrictEqual([s.st, s.obj.erro, P.ehDefeito('A-05-03-02')], [409, 'não consegui conferir o que está contado no A-05-03-02 (' + motivo + ') — nada foi mudado', false], viz + '/' + semPeca);
  }
  conta.viz = 'ok';
  /* o que não muda nada, ou o planta recusa, não precisa da conferência */
  s = await rodar({ acao: 'defeito', codigo: 'A-05-02-01', defeito: true }, true);
  assert.deepStrictEqual([s.st, s.obj.igual], [200, true], 'já é: nada a conferir');
  s = await rodar({ acao: 'defeito', codigo: 'J-13-01-01', defeito: false }, true);
  assert.ok(s.st === 400 && /o J-13 inteiro já é área de defeito/.test(s.obj.erro), 'no prédio inteiro de defeito: a planta recusa (sem conferir) ' + JSON.stringify(s));
  s = await rodar({ acao: 'defeito', codigo: 'A-05-09-01', defeito: true }, true);
  assert.ok(s.st === 400 && /A-05-09-01 não existe/.test(s.obj.erro), JSON.stringify(s));
  /* e o prédio inteiro continua conferindo o prédio todo */
  conta.minhas = { ok: true, itens: [{ endereco: 'A-05-03-01', sku: 'LIXA-80', qtd: 5 }] };
  s = await rodar({ acao: 'defeito', codigo: 'A-05', defeito: true });
  assert.deepStrictEqual([s.st, /^o A-05 tem produto contado \(A-05-03-01 LIXA-80 ×5\)/.test(s.obj.erro), P.ehDefeito('A-05-03-01')], [409, true, false], 'o prédio inteiro: o prédio todo vazio');
  /* Codex #1133 (P1): o NÍVEL QUE VIRA CHAPA não junta entre as contas — com o A-05-02-02 de defeito e produto contado nele, juntar
     no A-05-02-01 (estoque bom) passava o defeito pro GERAL calado. Com produto na outra conta (desta empresa ou da vizinha):
     409, nada juntado, a planta igual; vazia, a chapa segue; sem conferir, não muda */
  { const juntados = [];
    const juntar = { juntarPosicoes: (o) => { if (!o.conferir) juntados.push(o); return { ok: true, juntados: [] }; } };
    conta.viz = null;
    P.mudar({ acao: 'defeito', codigo: 'A-05-02-01', defeito: false }, 'Diego', T0 + 150);   /* (só o 02 de defeito) */
    assert.ok(P.ehDefeito('A-05-02-02') && !P.ehDefeito('A-05-02-01'), 'o nível 02 do A-05 mistura as contas');
    conta.minhas = { ok: true, itens: [{ endereco: 'A-05-02-02', sku: 'DEF-1', qtd: 3 }, { endereco: 'A-05-03-01', sku: 'LIXA-80', qtd: 5 }] };
    s = await rodar({ acao: 'chapa', codigo: 'A-05', nivel: 2, chapa: true }, false, juntar);
    assert.deepStrictEqual([s.st, s.obj.contado, juntados.length, P.predio('A-05').chapas], [409, [{ endereco: 'A-05-02-02', sku: 'DEF-1', qtd: 3 }], 0, undefined], 'produto de defeito no 02: não junta no 01 (nem muda a planta)');
    assert.strictEqual(s.obj.erro, 'o nível 02 do A-05 mistura área de defeito e estoque bom, e tem produto contado na outra conta (A-05-02-02 DEF-1 ×3) — juntar no A-05-02-01 passaria de uma conta pra outra: apague (🗑️) o que está lá e conte de novo no lugar certo antes de virar chapa (nada foi mudado)');
    conta.viz = 'ok'; conta.minhas = { ok: true, itens: [] }; conta.dela = { ok: true, itens: [{ endereco: 'A-05-02-02', sku: 'G9', qtd: 1 }] };
    s = await rodar({ acao: 'chapa', codigo: 'A-05', nivel: 2, chapa: true }, false, Object.assign({}, juntar));
    assert.deepStrictEqual([s.st, s.obj.contado[0].empresa, juntados.length], [409, 'GOOD', 0], 'da vizinha também segura');
    conta.viz = 'sem';
    s = await rodar({ acao: 'chapa', codigo: 'A-05', nivel: 2, chapa: true }, false, juntar);
    assert.deepStrictEqual([s.st, /^não consegui conferir o que está contado no nível 02 do A-05 \(o WMS da GOOD não está no ar\)/.test(s.obj.erro), juntados.length, P.predio('A-05').chapas], [409, true, 0, undefined], 'sem conferir, não muda');
    /* a outra conta vazia (o produto está só no 01, da mesma conta dele): a chapa segue */
    conta.viz = null; conta.minhas = { ok: true, itens: [{ endereco: 'A-05-02-01', sku: 'BOM', qtd: 2 }] };
    s = await rodar({ acao: 'chapa', codigo: 'A-05', nivel: 2, chapa: true }, false, juntar);
    assert.deepStrictEqual([s.st, s.obj.ok, P.predio('A-05').chapas, juntados.length], [200, true, [2], 1], 'a outra conta vazia: vira chapa (e junta como sempre)');
    P.mudar({ acao: 'chapa', codigo: 'A-05', nivel: 2, chapa: false }, 'Diego', T0 + 200);
    /* o nível todo de uma conta só: segue como antes (sem a conferência extra) */
    conta.minhas = { ok: true, itens: [{ endereco: 'A-05-04-02', sku: 'X', qtd: 1 }] };
    s = await rodar({ acao: 'chapa', codigo: 'A-05', nivel: 4, chapa: true }, false, { juntarPosicoes: (o) => { if (!o.conferir) juntados.push(o); return { ok: true, juntados: o.conferir ? [{ sku: 'X', chave: 'X', de: 'A-05-04-02', qtd: 1 }] : [{ sku: 'X', chave: 'X', de: 'A-05-04-02', qtd: 1 }] }; } });
    assert.deepStrictEqual([s.st, juntados.length, P.predio('A-05').chapas], [200, 2, [4]], 'uma conta só: junta como sempre');
    P.mudar({ acao: 'chapa', codigo: 'A-05', nivel: 4, chapa: false }, 'Diego', T0 + 201); }
  fs.rmSync(dir, { recursive: true, force: true });
  _fim = true;
  console.log('ok — área de defeito em posições: marcar e desmarcar uma a uma (com quem e quando, só com a posição vazia nas empresas do galpão), o prédio inteiro leva as marcas, a que sai da planta continua de defeito, e as telas mostram');
})().catch((e) => { console.error('FALHOU:', e && e.stack ? e.stack : e); process.exit(1); });
