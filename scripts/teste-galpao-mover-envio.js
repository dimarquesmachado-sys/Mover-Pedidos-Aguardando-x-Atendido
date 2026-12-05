'use strict';
/* scripts/teste-galpao-mover-envio.js — O MOVER NÃO SE REPETE (05/12/2026)

   Achado da revisão do GPT, conferido no código: o ➡️ Mover gravou, a resposta se perdeu (a internet caiu), a tela disse
   "tente de novo" e o 2º envio moveu OUTRA VEZ. Agora a tela manda um `envio` (o mesmo enquanto tenta o mesmo movimento) e a
   contagem (lib/galpao-estoque) guarda, NA MESMA gravação do movimento, o envio e o que ele fez. Aqui, a peça:
     A. o 1º move; o mesmo envio de novo devolve o de antes (repetido) sem mover, nem uma 2ª linha no 🕘 Histórico, nem um
        2º ↩️ Desfazer; o mesmo envio pra outro movimento é recusado; sem envio, como sempre; envio torto, recusado;
     B. reiniciar (outra peça no mesmo arquivo) reconhece; contar e juntar depois não apagam os envios guardados;
     C. "mover tudo" (sem quantidade) e a quantidade escrita: o mesmo movimento é o mesmo;
     D. a memória tem prazo (2 dias) e teto (os 500 mais novos);
     E. moverJaFeito (a pergunta da rota, antes de conferir a planta): o de antes | recusa | null.
   A rota e a tela: scripts/teste-galpao-localizacao.js, teste-galpao-inventario.js e teste-galpao-vizinha.js */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GE = require('../lib/galpao-estoque');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-envio-'));
const arq = path.join(dir, 'galpao-estoque.json');
const T0 = Date.UTC(2026, 11, 5, 12, 0, 0);

let e = GE.criar({ arquivo: arq });
const onde = (x) => (x || e).ondeEsta('p-1').locais.map((l) => l.endereco + ':' + l.qtd).join(' ');
const hist = () => (e.historico ? e.historico({}).linhas || e.historico({}).itens || [] : []);
e.definir({ endereco: 'A-01-01-01', sku: 'p-1', qtd: 10, quem: 'joao', agora: T0 });

/* ═══ A ═══ */
let r = e.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 3, quem: 'joao', agora: T0 + 1, envio: 'tela-aaaa-0001' });
assert.deepStrictEqual([r.ok, r.repetido, r.de, r.para, onde()], [true, undefined, { endereco: 'A-01-01-01', qtd: 7 }, { endereco: 'A-01-01-02', qtd: 3 }, 'A-01-01-01:7 A-01-01-02:3']);
const lanc = r.lancamento;
const linhas0 = hist().length, desf0 = e.desfaziveisDe('joao').lista.length;
assert.ok(linhas0 >= 2 && desf0 >= 1, 'o histórico e o desfazer têm o 1º movimento: ' + linhas0 + '/' + desf0);
r = e.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'P-1', qtd: '3', quem: 'joao', agora: T0 + 2, envio: 'tela-aaaa-0001' });
assert.deepStrictEqual([r.ok, r.repetido, r.de, r.para, r.lancamento, onde()], [true, true, { endereco: 'A-01-01-01', qtd: 7 }, { endereco: 'A-01-01-02', qtd: 3 }, lanc, 'A-01-01-01:7 A-01-01-02:3'], 'a repetição: o de antes, sem mover');
assert.deepStrictEqual([hist().length, e.desfaziveisDe('joao').lista.length], [linhas0, desf0], 'nem histórico nem desfazer em dobro');
assert.deepStrictEqual(r.locais.map((l) => l.endereco + ':' + l.qtd), ['A-01-01-01:7', 'A-01-01-02:3'], 'os lugares de AGORA');
r = e.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 2, quem: 'joao', agora: T0 + 3, envio: 'tela-aaaa-0001' });
assert.deepStrictEqual([r.ok, r.erro, onde()], [false, 'este envio já foi usado em outro movimento — atualize a tela e mova de novo', 'A-01-01-01:7 A-01-01-02:3']);
for (const torto of ['curto', 'com espaço aqui', 'x'.repeat(65), 12345678, { a: 1 }]) {
  r = e.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 1, quem: 'joao', agora: T0 + 3, envio: torto });
  assert.deepStrictEqual([r.ok, r.erro, onde()], [false, 'envio inválido', 'A-01-01-01:7 A-01-01-02:3'], JSON.stringify(torto));
}
r = e.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 1, quem: 'joao', agora: T0 + 4 });
assert.deepStrictEqual([r.ok, onde()], [true, 'A-01-01-01:6 A-01-01-02:4'], 'sem envio: como sempre');
r = e.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 1, quem: 'joao', agora: T0 + 5, envio: '' });
assert.deepStrictEqual([r.ok, onde()], [true, 'A-01-01-01:5 A-01-01-02:5'], 'envio vazio: como sem');
/* o movimento recusado não guarda o envio: o mesmo envio vale pro movimento certo depois */
r = e.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 99, quem: 'joao', agora: T0 + 6, envio: 'tela-aaaa-0002' });
assert.strictEqual(r.ok, false);
r = e.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 99, quem: 'joao', agora: T0 + 6, envio: 'tela-aaaa-0002' });
assert.deepStrictEqual([r.ok, r.repetido, /não dá pra mover 99/.test(r.erro)], [false, undefined, true], 'recusado não vira "já feito"');

/* ═══ B — reiniciou ═══ */
e = GE.criar({ arquivo: arq });
r = e.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 3, quem: 'joao', agora: T0 + 7, envio: 'tela-aaaa-0001' });
assert.deepStrictEqual([r.ok, r.repetido, onde()], [true, true, 'A-01-01-01:5 A-01-01-02:5'], 'outra peça no mesmo arquivo reconhece');
e.definir({ endereco: 'A-01-01-03', sku: 'p-1', qtd: 1, quem: 'joao', agora: T0 + 8 });
e.juntar({ de: ['A-01-01-03'], para: 'A-01-01-02', quem: 'diego', agora: T0 + 9, motivo: 'chapa' });
r = e.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 3, quem: 'joao', agora: T0 + 10, envio: 'tela-aaaa-0001' });
assert.deepStrictEqual([r.ok, r.repetido, onde()], [true, true, 'A-01-01-01:5 A-01-01-02:6'], 'contar e juntar depois não apagam o que foi guardado');

/* ═══ C — "mover tudo" ═══ */
e.definir({ endereco: 'B-01-01-01', sku: 'p-2', qtd: 4, quem: 'joao', agora: T0 + 11 });
r = e.mover({ de: 'B-01-01-01', para: 'B-01-01-02', sku: 'p-2', quem: 'joao', agora: T0 + 12, envio: 'tela-tudo-0001' });
assert.deepStrictEqual([r.ok, r.para], [true, { endereco: 'B-01-01-02', qtd: 4 }]);
r = e.mover({ de: 'B-01-01-01', para: 'B-01-01-02', sku: 'p-2', quem: 'joao', agora: T0 + 13, envio: 'tela-tudo-0001' });
assert.deepStrictEqual([r.ok, r.repetido, r.para], [true, true, { endereco: 'B-01-01-02', qtd: 4 }], 'tudo de novo: o de antes (a origem vazia não vira erro)');
r = e.mover({ de: 'B-01-01-01', para: 'B-01-01-02', sku: 'p-2', qtd: 4, quem: 'joao', agora: T0 + 13, envio: 'tela-tudo-0001' });
assert.deepStrictEqual([r.ok, /outro movimento/.test(r.erro)], [false, true], '"tudo" e "4" são pedidos diferentes');

/* ═══ E — a pergunta da rota ═══ */
assert.deepStrictEqual(e.moverJaFeito({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 3, envio: 'tela-aaaa-0001' }).repetido, true);
assert.deepStrictEqual(e.moverJaFeito({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 4, envio: 'tela-aaaa-0001' }).erro, 'este envio já foi usado em outro movimento — atualize a tela e mova de novo');
assert.deepStrictEqual([e.moverJaFeito({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 3, envio: 'tela-nunca-001' }), e.moverJaFeito({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'p-1', qtd: 3 }),
  e.moverJaFeito({ de: 'A', para: 'B', sku: 'p', qtd: 1, envio: 'x' }).erro], [null, null, 'envio inválido'], 'não é repetição: null; torto: recusa');

/* ═══ F — o 🕘 Histórico que não registrou (Codex #1135): a repetição avisa como a 1ª resposta; registrou, a repetição sem
   o aviso (e o guardado também — A já confere a resposta igual à 1ª) ═══ */
{ const dh = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-envio-hist-')), arqH = path.join(dh, 'est.json');
  const h = GE.criar({ arquivo: arqH, historico: dh });   /* (uma pasta no lugar do arquivo do histórico: a linha não grava) */
  h.definir({ endereco: 'A-01-01-01', sku: 'q1', qtd: 5, quem: 'joao', agora: T0 });
  const m1 = h.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'q1', qtd: 2, quem: 'joao', agora: T0 + 1, envio: 'tela-hist-0001' });
  const m2 = h.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'q1', qtd: 2, quem: 'joao', agora: T0 + 2, envio: 'tela-hist-0001' });
  const m3 = h.moverJaFeito({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'q1', qtd: 2, envio: 'tela-hist-0001' });
  assert.deepStrictEqual([m1.ok, m1.lancamento.sem_historico, m2.repetido, m2.lancamento.sem_historico, m3.lancamento.sem_historico, h.ondeEsta('q1').locais.map((l) => l.endereco + ':' + l.qtd).join(' ')],
    [true, true, true, true, true, 'A-01-01-01:3 A-01-01-02:2'], 'a repetição continua dizendo que o Histórico não registrou');
  fs.rmSync(dh, { recursive: true, force: true }); }
assert.strictEqual('sem_historico' in JSON.parse(fs.readFileSync(arq, 'utf8')).envios['tela-aaaa-0001'].r.lancamento, false, 'registrou: o guardado sem o aviso');

/* ═══ D — prazo e teto ═══ */
const guardados = () => Object.keys(JSON.parse(fs.readFileSync(arq, 'utf8')).envios || {});
assert.ok(guardados().indexOf('tela-aaaa-0001') >= 0);
const T3 = T0 + 3 * 86400000;
r = e.mover({ de: 'A-01-01-02', para: 'A-01-01-01', sku: 'p-1', qtd: 1, quem: 'joao', agora: T3, envio: 'tela-depois-001' });
assert.deepStrictEqual([r.ok, guardados()], [true, ['tela-depois-001']], 'depois de 2 dias, os velhos saem');
for (let i = 0; i < 505; i++) {
  const x = e.mover({ de: i % 2 ? 'A-01-01-02' : 'A-01-01-01', para: i % 2 ? 'A-01-01-01' : 'A-01-01-02', sku: 'p-1', qtd: 1, quem: 'joao', agora: T3 + 1 + i, envio: 'tela-teto-' + String(i).padStart(5, '0') });
  assert.strictEqual(x.ok, true, 'mover ' + i + ': ' + x.erro);
}
const g = guardados();
assert.deepStrictEqual([g.length, g.indexOf('tela-depois-001'), g.indexOf('tela-teto-00004'), g.indexOf('tela-teto-00005') >= 0, g.indexOf('tela-teto-00504') >= 0], [500, -1, -1, true, true], 'o teto: os 500 mais novos');

fs.rmSync(dir, { recursive: true, force: true });
console.log('ok — o mover não se repete: o mesmo envio devolve o de antes (sem mover, sem histórico nem desfazer em dobro), outro movimento é recusado, vale depois de reiniciar, "tudo" é um pedido, e a memória tem prazo e teto');
