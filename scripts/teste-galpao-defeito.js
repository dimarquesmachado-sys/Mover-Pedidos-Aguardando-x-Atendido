'use strict';
/* scripts/teste-galpao-defeito.js — A ÁREA DE DEFEITO DO GALPÃO (02/12/2026)

   O dono: "hj no estoque, tanto na good qto na girassol tem umas áreas q ficam so os defeitos … como tipo mudar a chave e
   indicar onde e qdo serão produtos defeitos?" e "o da GOOD, o J-13 todo já pode deixar como DEFEITO". Confere:
     A. a planta (lib/galpao-planta): o J-13 é área de defeito de saída; ehDefeito(posição | prédio); o admin liga e desliga
        (mudar, acao 'defeito' — nos ajustes, com quem e quando; voltar ao do código apaga o ajuste); o prédio acrescentado
        que é área de defeito não sai (desliga primeiro); o arquivo com uma marca estranha é ilegível (não "sem defeito");
     B. a contagem (lib/galpao-estoque): resumo / fixarReferencias / deslocarReferencias com o filtro da CONTA — sem filtro,
        tudo como sempre; com ele, só os endereços dela, e o produto que só tem "não está aqui" nela entra com 0; filtro que
        estoura não deixa passar nada;
     C. a tela: o desenho marca o prédio (mapa-galpao.marcarDefeito), a ✏️ Planta tem a chave, o Mapeamento avisa na posição
        e no lugar do produto, a ✅ Aprovação mostra a lista à parte.
   (a rota da Localização — mover recusado — e a da aprovação — fora do GERAL — estão em teste-galpao-localizacao e
   teste-galpao-aprovar) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-defeito-'));
process.env.GALPAO_PLANTA_FILE = path.join(dir, 'ajustes.json');
const P = require('../lib/galpao-planta');
const A = require('../lib/galpao-planta-ajustes');
const GE = require('../lib/galpao-estoque');
const M = require('../lib/checkout/painel/mapa-galpao');
const T0 = Date.UTC(2026, 11, 2, 12, 0, 0);

/* ═══ A — a planta ═══ */
P.recarregar();
const defeitos = () => P.ruas().flatMap((r) => r.impar.concat(r.par)).filter((p) => p.defeito).map((p) => p.codigo);
assert.deepStrictEqual(defeitos(), ['J-13'], 'de saída, o J-13 (o dono: "o J-13 todo já pode deixar como DEFEITO")');
assert.deepStrictEqual([P.ehDefeito('J-13-01-01'), P.ehDefeito('J-13-02-03'), P.ehDefeito('J-13'), P.ehDefeito('j-13-01-02'), P.ehDefeito('J-11-01-01'), P.ehDefeito('J-15-01-01'), P.ehDefeito('A-20'), P.ehDefeito('torto'), P.ehDefeito(null)],
  [true, true, true, true, false, false, false, false, false], 'toda posição do prédio; o resto, não');
assert.strictEqual('defeito' in P.predio('J-11'), false, 'quem não é não leva a marca');
/* o admin liga: fica nos ajustes, com quem e quando */
let r = P.mudar({ acao: 'defeito', codigo: 'A-20', defeito: true }, 'Diego', T0);
assert.deepStrictEqual([r.ok, r.acao, r.codigo, r.predio.defeito, r.saiu, r.entrou], [true, 'defeito', 'A-20', true, [], []]);
assert.deepStrictEqual([P.ehDefeito('A-20-03-02'), defeitos()], [true, ['A-20', 'J-13']]);
let aj = A.ler().ajustes;
assert.deepStrictEqual([aj.defeito, aj.historico[aj.historico.length - 1]], [{ 'A-20': true }, { em: new Date(T0).toISOString(), por: 'Diego', acao: 'defeito', codigo: 'A-20', de: { defeito: false }, para: { defeito: true } }], 'com quem e quando');
assert.deepStrictEqual([P.predio('A-20').niveis, P.predio('A-20').aptos], [3, 2], 'as medidas não mudam');
assert.deepStrictEqual(P.mudar({ acao: 'defeito', codigo: 'A-20', defeito: true }, 'Diego', T0).igual, true, 'já é: nada muda');
/* desliga o do código: o ajuste guarda o false; religa: o ajuste some (voltou ao do código) */
r = P.mudar({ acao: 'defeito', codigo: 'J-13', defeito: false }, 'Diego', T0 + 1);
assert.deepStrictEqual([r.ok, P.ehDefeito('J-13-01-01'), A.ler().ajustes.defeito], [true, false, { 'A-20': true, 'J-13': false }]);
P.mudar({ acao: 'defeito', codigo: 'J-13', defeito: true }, 'Diego', T0 + 2);
assert.deepStrictEqual([P.ehDefeito('J-13-01-01'), A.ler().ajustes.defeito], [true, { 'A-20': true }], 'voltou ao do código: o ajuste some');
P.mudar({ acao: 'defeito', codigo: 'A-20', defeito: false }, 'Diego', T0 + 3);
assert.deepStrictEqual([defeitos(), A.ler().ajustes.defeito], [['J-13'], {}]);
/* o que não vale */
for (const [o, re] of [[{ acao: 'defeito', codigo: 'Z-01', defeito: true }, /Z-01 não está na planta/], [{ acao: 'defeito', codigo: 'A-20' }, /diga se o A-20 é área de defeito/],
  [{ acao: 'defeito', codigo: 'A-20', defeito: 'sim' }, /diga se o A-20 é área de defeito/]]) {
  const x = P.mudar(o, 'Diego', T0);
  assert.ok(!x.ok && x.status === 400 && re.test(x.erro), JSON.stringify(o) + ' → ' + JSON.stringify(x));
}
/* o prédio acrescentado pelo painel que é área de defeito NÃO sai (Codex #1094: o contado nele entraria no GERAL sem
   ninguém decidir): desligar o defeito é a decisão; depois ele sai, e o próximo com o mesmo número nasce sem */
r = P.mudar({ acao: 'novo', rua: 'K', lado: 'impar', niveis: 3, aptos: 1 }, 'Diego', T0);
assert.strictEqual(r.codigo, 'K-07');
assert.strictEqual(P.mudar({ acao: 'defeito', codigo: 'K-07', defeito: true }, 'Diego', T0).ok, true);
assert.deepStrictEqual([P.ehDefeito('K-07-01-01'), A.ler().ajustes.defeito], [true, { 'K-07': true }]);
r = P.mudar({ acao: 'tirar', codigo: 'K-07' }, 'Diego', T0);
assert.deepStrictEqual([r.ok, r.status, r.erro, P.ehDefeito('K-07-01-01'), A.ler().ajustes.defeito, P.predio('K-07') && P.predio('K-07').codigo],
  [false, 400, 'o K-07 é área de DEFEITO — desligue o defeito dele antes de tirar (o que estiver contado nele só passa pro GERAL com essa decisão)', true, { 'K-07': true }, 'K-07'], 'área de defeito não sai');
assert.strictEqual(P.mudar({ acao: 'defeito', codigo: 'K-07', defeito: false }, 'Diego', T0).ok, true);
assert.deepStrictEqual(A.ler().ajustes.defeito, {}, 'desligado: a marca sai (o K-07 acrescentado é "sem" de saída)');
assert.strictEqual(P.mudar({ acao: 'tirar', codigo: 'K-07' }, 'Diego', T0).ok, true);
P.mudar({ acao: 'novo', rua: 'K', lado: 'impar', niveis: 3, aptos: 1 }, 'Diego', T0);
assert.strictEqual(P.ehDefeito('K-07-01-01'), false, 'o K-07 novo nasce sem');
P.mudar({ acao: 'tirar', codigo: 'K-07' }, 'Diego', T0);
/* arquivo com uma marca estranha: ilegível (a planta usa a do código, com o aviso; mudar é recusado) */
const bom = fs.readFileSync(process.env.GALPAO_PLANTA_FILE, 'utf8');
for (const estranho of [{ defeito: { 'J-13': 'sim' } }, { defeito: { 'torto': true } }, { defeito: [] }]) {
  fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, JSON.stringify(estranho));
  const l = A.ler();
  assert.ok(!l.ok && /área de defeito inválida|formato desconhecido/.test(l.erro), JSON.stringify(estranho) + ' → ' + JSON.stringify(l));
  P.recarregar();
  assert.strictEqual(P.ehDefeito('J-13-01-01'), true, 'ilegível: a planta do código (o J-13 continua)');
  assert.strictEqual(P.mudar({ acao: 'defeito', codigo: 'A-20', defeito: true }, 'Diego', T0).status, 409, 'e nada é gravado por cima');
}
fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, bom); P.recarregar();

/* ═══ B — a contagem, por CONTA ═══ */
{ const arq = path.join(dir, 'est.json');
  const e = GE.criar({ arquivo: arq });
  const ehDef = (x) => /^J-13-/.test(x), geral = (x) => !ehDef(x);
  e.definir({ endereco: 'A-01-01-01', sku: 'p-1', qtd: 3, produto: { nome: 'P1', id: 1 }, quem: 'joao', agora: T0 });
  e.definir({ endereco: 'J-13-01-01', sku: 'P-1', qtd: 2, quem: 'joao', agora: T0 + 1 });
  e.definir({ endereco: 'A-01-01-02', sku: 'p-2', qtd: 5, produto: { nome: 'P2', id: 2 }, quem: 'joao', agora: T0 + 2 });
  e.definir({ endereco: 'J-13-01-02', sku: 'p-2', qtd: 5, quem: 'joao', agora: T0 + 3 });
  e.definir({ endereco: 'A-01-01-02', sku: 'p-2', qtd: 0, quem: 'ana', agora: T0 + 4 });    /* levou pra área de defeito e zerou onde estava */
  e.definir({ endereco: 'J-13-01-03', sku: 'p-3', qtd: 0, produto: { nome: 'P3' }, quem: 'ana', agora: T0 + 5 });   /* "contado 0" só na área de defeito */
  const fotos = (rs) => rs.produtos.map((p) => [p.chave, p.total, p.locais.map((l) => l.endereco), p.refs.map((x) => x.endereco + (x.zero ? ':0' : '')), !!p.zerado]);
  /* sem filtro: como sempre (o que é de um lugar e de outro, junto) */
  assert.deepStrictEqual(fotos(e.resumo()), [['P-1', 5, ['A-01-01-01', 'J-13-01-01'], ['A-01-01-01', 'J-13-01-01'], false], ['P-2', 5, ['J-13-01-02'], ['J-13-01-02', 'A-01-01-02:0'], false],
    ['P-3', 0, [], ['J-13-01-03:0'], true]], 'sem filtro: tudo como sempre foi');
  assert.deepStrictEqual(fotos(e.resumo(geral)), [['P-1', 3, ['A-01-01-01'], ['A-01-01-01'], false], ['P-2', 0, [], ['A-01-01-02:0'], true]],
    'o GERAL: só fora da área de defeito; o P-2 (levado pra lá, zerado aqui) entra com 0; o P-3 (só zerado na área de defeito) não é do GERAL');
  const p2 = e.resumo(geral).produtos[1];
  assert.deepStrictEqual([p2.sku, p2.nome, p2.id, p2.ultimo_em, p2.zerado], ['p-2', 'P2', '2', new Date(T0 + 4).toISOString(), { em: 'A-01-01-02', por: null }], 'o 0 do GERAL com o produto e a hora do "não está aqui"');
  assert.deepStrictEqual(fotos(e.resumo(ehDef)), [['P-1', 2, ['J-13-01-01'], ['J-13-01-01'], false], ['P-2', 5, ['J-13-01-02'], ['J-13-01-02'], false], ['P-3', 0, [], ['J-13-01-03:0'], true]], 'a área de defeito, só ela');
  assert.deepStrictEqual(e.resumo(() => { throw new Error('x'); }).produtos, [], 'filtro que estoura não deixa passar nada (nunca "tudo")');
  /* fixar a referência no GERAL não mexe na área de defeito; e o "não está aqui" de lá fica */
  assert.strictEqual(e.fixarReferencias('p-1', 3, T0 + 10, geral).ok, true);
  let d = JSON.parse(fs.readFileSync(arq, 'utf8'));
  assert.deepStrictEqual([d.itens['A-01-01-01']['P-1'].ref.aprovado, d.itens['J-13-01-01']['P-1'].ref.aprovado], [true, undefined], 'só a referência do GERAL vira a aprovada');
  assert.strictEqual(e.fixarReferencias('p-2', 0, T0 + 11, geral).ok, true);
  d = JSON.parse(fs.readFileSync(arq, 'utf8'));
  assert.deepStrictEqual([d.refZero['P-2'].map((z) => [z.endereco, z.bling, !!z.aprovado]), d.itens['J-13-01-02']['P-2'].ref.aprovado], [[['A-01-01-02', 0, true]], undefined],
    'o 0 aprovado no GERAL fica com um "não está aqui" aprovado; a área de defeito intacta');
  e.definir({ endereco: 'J-13-01-04', sku: 'p-2', qtd: 0, quem: 'ana', agora: T0 + 12 });   /* um "não está aqui" na área de defeito */
  assert.strictEqual(e.fixarReferencias('p-2', 0, T0 + 13, geral).ok, true);
  d = JSON.parse(fs.readFileSync(arq, 'utf8'));
  assert.deepStrictEqual(d.refZero['P-2'].map((z) => z.endereco).sort(), ['A-01-01-02', 'J-13-01-04'], 'o "não está aqui" da outra conta fica');
  /* deslocar só na conta */
  e.referencia({ sku: 'p-1', id: d.itens['J-13-01-01']['P-1'].ref.id, bling: 7 });
  assert.strictEqual(e.deslocarReferencias('p-1', 2, new Date(T0 + 99).toISOString(), geral).ok, true);
  d = JSON.parse(fs.readFileSync(arq, 'utf8'));
  assert.deepStrictEqual([d.itens['A-01-01-01']['P-1'].ref.bling, d.itens['J-13-01-01']['P-1'].ref.bling], [5, 7], 'a diferença só nas referências do GERAL');
}

/* ═══ C — as telas ═══ */
{ /* o desenho: a classe e o título (um DOM de mentira, do tamanho do que a função usa) */
  const el = (cod, titulo) => { const a = { 'data-predio': cod }; if (titulo) a.title = titulo; const cls = new Set();
    return { cls, getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = v; }, classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) }, a }; };
  const els = [el('J-13', 'J-13: 2 níveis'), el('J-11', 'J-11'), el('A-20')];
  const raizDom = { querySelectorAll: (q) => (q === '[data-predio]' ? els : []) };
  const ruas = P.ruas();
  assert.strictEqual(M.marcarDefeito(raizDom, ruas), 1);
  assert.deepStrictEqual(els.map((x) => [x.cls.has('pl-defeito'), x.a.title || null]), [[true, 'J-13: 2 níveis · 🛠️ área de defeito'], [false, 'J-11'], [false, null]]);
  assert.strictEqual(M.marcarDefeito(raizDom, ruas), 1, 'de novo: o título não acumula');
  assert.strictEqual(els[0].a.title, 'J-13: 2 níveis · 🛠️ área de defeito');
  ruas.forEach((rr) => rr.impar.concat(rr.par).forEach((p) => { delete p.defeito; }));
  assert.strictEqual(M.marcarDefeito(raizDom, ruas), 0);
  assert.deepStrictEqual([els[0].cls.has('pl-defeito'), els[0].a.title], [false, 'J-13: 2 níveis'], 'deixou de ser: perde a marca');
  assert.strictEqual(M.marcarDefeito(null, ruas), 0);
  /* a ✏️ Planta (só admin), o Mapeamento e a Aprovação */
  const en = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/enderecos.js'), 'utf8'), eh = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/enderecos.html'), 'utf8');
  assert.ok(en.includes('<input type="checkbox" id="eDefeito" onchange="plantaDefeito()" disabled>') && eh.includes("mudarPlanta({ acao: 'defeito', codigo: p.codigo, defeito: v });")
    && eh.includes("if (!confirm(pergunta)) { ePl('eDefeito').checked = !v; return; }"), 'a chave na ✏️ Planta: pergunta, e desistir volta a caixinha');
  assert.ok(eh.includes("ePl('eDefeito').disabled = !p || mudandoPlanta; ePl('eDefeito').checked = !!(p && p.defeito);"), 'a chave mostra o do prédio escolhido');
  assert.ok(eh.includes("M.marcarDefeito($('planta'), planta); M.marcarDefeito($('mapa'), planta);") && /\.pl-desenho button\.pl\.pl-defeito\{/.test(eh), 'o mapa dos Endereços marca');
  const lh = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/localizacao.html'), 'utf8');
  assert.ok(lh.includes("M.marcarDefeito($('planta'), planta);") && /\.pl-desenho button\.pl\.pl-defeito\{/.test(lh), 'a planta do Mapeamento marca');
  /* 04/12 — o J-13 COM produto contado (o dono: "ficou verde como outro qualquer. deixa o entorno dele aquela linha
     pontilhada, ao invés da cor amarelo, usa um tipo de vermelho"): a linha pontilhada em volta, no lugar do verde — 12/12
     BRANCA (o dono: "Tanto copo d agua qto cores, deixa o defeito em branco"), sem a água; o aberto com o brilho amarelo do
     copo. As três regras são mais específicas que as do prédio
     comum (verde .tem, amarelo [aria-pressed], amarelo :hover) — e o aberto vem DEPOIS do contado (os dois valem juntos
     no prédio aberto com produto: o aberto tem que ganhar) */
  { const css = lh.slice(lh.indexOf('<style>'), lh.indexOf('</style>'));
    const TEM = '  .pl-desenho button.pl.pl-defeito.tem{background:repeating-linear-gradient(135deg,rgba(255,255,255,.24) 0 3px,transparent 3px 8px);border:2px dashed #fff;outline:0}\n';
    const MOUSE = '  .pl-desenho button.pl.pl-defeito:hover,.pl-desenho button.pl.pl-defeito:focus-visible{border-color:#fff}\n';
    const ABERTO = '  .pl-desenho button.pl.pl-defeito[aria-pressed="true"]{background:rgba(255,255,255,.3);border:3px dashed #fff;outline:0;box-shadow:0 0 0 2px rgba(255,214,10,.45),0 0 16px rgba(255,214,10,.9)}\n';
    const SEM = "  .pl-desenho button.pl.pl-defeito{outline:2px dashed #fff;outline-offset:-3px;background:repeating-linear-gradient(135deg,rgba(255,255,255,.24) 0 3px,transparent 3px 8px)}\n";
    assert.deepStrictEqual([css.split(TEM).length, css.split(MOUSE).length, css.split(ABERTO).length, css.split(SEM).length], [2, 2, 2, 2], 'a área de defeito branca (com e sem produto): riscado e pontilhado brancos, sem a água; o mouse e o aberto também');
    assert.ok(css.indexOf(TEM) < css.indexOf(ABERTO), 'o aberto vem depois do contado (o prédio aberto com produto mostra que está aberto)');
    /* e o prédio comum continua verde (contado) e amarelo (aberto/mouse) */
    assert.ok(css.includes('  .pl-desenho button.pl.tem{background:linear-gradient(to top,rgba(61,220,132,.55) 0 var(--ocup,100%),rgba(61,220,132,.07) var(--ocup,100%) 100%);border-color:#3ddc84}') &&   /* (11/12: o verde é o copo d'água) */ css.includes('  .pl-desenho button.pl:hover,.pl-desenho button.pl:focus-visible{border-color:#FFD60A;outline:none}\n')
      && css.includes('  .pl-desenho button.pl[aria-pressed="true"]{background:rgba(255,200,0,.42);border:3px solid #FFD60A;\n'), 'o prédio comum não mudou'); }
  assert.ok(lh.includes("if (atual.defeito) h += '<div class=\"aviso-defeito\">🛠️ <b>ÁREA DE DEFEITO</b>") && lh.includes('defeito: j.defeito === true, ocupacao: j.ocupacao || null }; escolhido = null;'), 'a posição avisa');
  assert.ok(lh.includes("(l.defeito ? '<span class=\"tag-defeito\""), 'o lugar do produto avisa');
  const ap = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/galpao-aprovar.html'), 'utf8');
  assert.ok(ap.includes('<div class="carta" id="cartaDefeito" hidden>') && ap.includes("$('cartaDefeito').hidden = !def.length && !dados.erro_defeito;"), 'a Aprovação mostra a lista à parte');
}
/* ═══ E — 03/12 (Codex #1094, 5ª): o "não está aqui" e o "contado zero" guardam a CONTA em que nasceram ═══
   Esvaziar o J-13 (apagar o de defeito) e desligar o defeito dele: o zero continua na conta da área de defeito — senão
   virava uma baixa no GERAL que ninguém contou. O filtro com `conta` usa a guardada; sem conta (ou o registro sem a marca,
   de antes), o endereço */
{ const e = GE.criar({ arquivo: path.join(dir, 'est-conta.json') });
  let j13 = true;
  const ehDef = (x) => j13 && /^J-13-/.test(x), geral = (x) => !ehDef(x), daDef = (x) => ehDef(x);
  geral.conta = 'geral'; daDef.conta = 'defeito';
  const semConta = (x) => !ehDef(x);
  e.definir({ endereco: 'J-13-01-01', sku: 'z-1', qtd: 2, quem: 'joao', agora: T0, defeito: true });
  const rz = e.definir({ endereco: 'J-13-01-01', sku: 'z-1', qtd: 0, quem: 'joao', agora: T0 + 1, defeito: true });
  assert.strictEqual(e.referencia({ sku: 'z-1', id: rz.referencia.id, bling: 5, fila: {} }).ok, true);   /* a foto: o GERAL tinha 5 */
  e.definir({ endereco: 'J-13-01-02', sku: 'z-2', qtd: 1, quem: 'joao', agora: T0 + 2 });
  e.definir({ endereco: 'J-13-01-02', sku: 'z-2', qtd: 0, quem: 'joao', agora: T0 + 3 });                       /* sem a marca (de antes) */
  e.definir({ endereco: 'A-01-01-01', sku: 'z-3', qtd: 0, produto: { nome: 'Z3' }, quem: 'joao', agora: T0 + 4, defeito: false });
  const ks = (r) => r.produtos.map((p) => p.chave);
  assert.deepStrictEqual([ks(e.resumo(geral)), ks(e.resumo(daDef))], [['Z-3'], ['Z-1', 'Z-2']], 'com o J-13 de defeito: cada zero na conta dele');
  j13 = false;   /* o admin desligou o defeito do J-13 */
  assert.deepStrictEqual([ks(e.resumo(geral)), ks(e.resumo(daDef)), ks(e.resumo(semConta))], [['Z-2', 'Z-3'], ['Z-1'], ['Z-1', 'Z-2', 'Z-3']],
    'desligado: o zero marcado fica na área de defeito; o sem marca segue o endereço; o filtro sem conta segue o endereço');
  /* aprovar o GERAL: o "não está aqui" aprovado ganha a conta do GERAL; o de defeito não é tocado */
  assert.strictEqual(e.fixarReferencias('z-2', 0, T0 + 10, geral).ok, true);
  assert.strictEqual(e.fixarReferencias('z-1', 0, T0 + 11, geral).ok, true);
  const dz = JSON.parse(fs.readFileSync(path.join(dir, 'est-conta.json'), 'utf8')).refZero;
  assert.deepStrictEqual([dz['Z-2'].map((z) => [z.endereco, z.defeito, !!z.aprovado]), dz['Z-1'].map((z) => [z.endereco, z.defeito, !!z.aprovado])],
    [[['J-13-01-02', false, true]], [['J-13-01-01', true, false]]], 'o aprovado no GERAL com a conta dele; o zero de defeito intacto');
  assert.strictEqual(dz['Z-1'][0].bling, 5);
  /* deslocar no GERAL não mexe no zero de defeito */
  const antes = JSON.stringify(dz['Z-1']);
  assert.strictEqual(e.deslocarReferencias('z-1', 3, new Date(T0 + 99).toISOString(), geral).ok, true);
  assert.strictEqual(JSON.stringify(JSON.parse(fs.readFileSync(path.join(dir, 'est-conta.json'), 'utf8')).refZero['Z-1']), antes);
}

/* ═══ D — 03/12 (Codex #1094): a chave da área de defeito só muda com o prédio VAZIO nas empresas do galpão ═══
   O caso do Codex: 5 aprovados no A-20 e ligar o defeito — o GERAL perdia o produto calado (a aprovação não tinha o que
   lançar e o Bling ficava com os 5). Agora: o que está contado (esta empresa + a vizinha) recusa, com a lista; vazio, muda;
   sem dar pra conferir (sem a peça, a vizinha fora), não muda */
(async () => {
  const RE = require('../lib/checkout/rotas-enderecos');
  const conta = { minhas: { ok: true, itens: [] }, dela: { ok: true, itens: [] }, viz: 'ok' };
  const vizinha = () => (conta.viz === null ? null : { id: 'good', nome: 'GOOD', local: conta.viz === 'sem' ? null : { contadoNoPredio: (pr) => { conta.pedidoDela = pr; if (conta.viz === 'estoura') throw new Error('caiu'); return conta.dela; } } });
  const rodar = async (corpo, semPeca) => {
    let saida = null;
    const h = RE.criar(Object.assign({ prefixo: '/x', marca: { LOGO: 'l', PREFIXO: '/x', NOME: 'n' }, agora: () => T0, souAdmin: () => true, vizinha,
      json: (res, st, obj) => { saida = { st, obj }; }, readBody: async () => corpo, validarSessao: () => ({ nome: 'diego' }) },
      semPeca ? {} : { contadoNoPredio: (pr) => { conta.pedidoMinhas = pr; return conta.minhas; } }));
    await h({ headers: {} }, {}, new URL('http://h/x/enderecos-planta-mudar'), 'POST');
    return saida;
  };
  P.recarregar();
  conta.minhas = { ok: true, itens: [{ endereco: 'A-20-01-01', sku: 'LIXA-80', qtd: 5 }] };
  let s = await rodar({ acao: 'defeito', codigo: 'a-20', defeito: true });
  assert.deepStrictEqual([s.st, s.obj.erro, s.obj.contado, conta.pedidoMinhas, conta.pedidoDela, P.ehDefeito('A-20-01-01')],
    [409, 'o A-20 tem produto contado (A-20-01-01 LIXA-80 ×5) — mova (➡️) ou apague (🗑️) o que está lá antes de mudar a área de defeito', conta.minhas.itens, 'A-20', 'A-20', false], 'o caso do Codex: contado no A-20, a chave não muda');
  conta.minhas = { ok: true, itens: [] }; conta.dela = { ok: true, itens: [{ endereco: 'A-20-02-01', sku: 'G1', qtd: 1 }, { endereco: 'A-20-02-02', sku: 'G2', qtd: 2 }, { endereco: 'A-20-03-01', sku: 'G3', qtd: 3 }, { endereco: 'A-20-03-02', sku: 'G4', qtd: 4 }] };
  s = await rodar({ acao: 'defeito', codigo: 'A-20', defeito: true });
  assert.deepStrictEqual([s.st, s.obj.erro, s.obj.contado.map((x) => x.empresa)], [409, 'o A-20 tem produto contado (A-20-02-01 G1 ×1 (GOOD), A-20-02-02 G2 ×2 (GOOD), A-20-03-01 G3 ×3 (GOOD) e mais 1) — mova (➡️) ou apague (🗑️) o que está lá antes de mudar a área de defeito', ['GOOD', 'GOOD', 'GOOD', 'GOOD']], 'o contado da vizinha também (com o nome dela)');
  /* sem dar pra conferir: não muda */
  conta.dela = { ok: true, itens: [] };
  for (const [viz, semPeca, motivo] of [['sem', false, 'o WMS da GOOD não está no ar'], ['estoura', false, 'GOOD: caiu'], ['ok', true, 'a contagem do galpão não está ligada aqui']]) {
    conta.viz = viz;
    s = await rodar({ acao: 'defeito', codigo: 'A-20', defeito: true }, semPeca);
    assert.deepStrictEqual([s.st, s.obj.erro, P.ehDefeito('A-20-01-01')], [409, 'não consegui conferir o que está contado no A-20 (' + motivo + ') — nada foi mudado', false], viz + '/' + semPeca);
  }
  conta.viz = 'ok'; conta.minhas = { ok: false, erro: 'disco' };
  s = await rodar({ acao: 'defeito', codigo: 'A-20', defeito: true });
  assert.deepStrictEqual([s.st, s.obj.erro], [409, 'não consegui conferir o que está contado no A-20 (disco) — nada foi mudado']);
  /* vazio nas duas: muda; e desligar também confere */
  conta.minhas = { ok: true, itens: [] }; conta.viz = null;
  s = await rodar({ acao: 'defeito', codigo: 'A-20', defeito: true });
  assert.deepStrictEqual([s.st, s.obj.ok, P.ehDefeito('A-20-01-01')], [200, true, true], 'vazio (e sem vizinha): muda');
  conta.minhas = { ok: true, itens: [{ endereco: 'A-20-01-01', sku: 'DEF', qtd: 2 }] };
  s = await rodar({ acao: 'defeito', codigo: 'A-20', defeito: false });
  assert.deepStrictEqual([s.st, P.ehDefeito('A-20-01-01')], [409, true], 'desligar com produto (de defeito) contado também não muda');
  /* o que não muda nada nem é da chave não precisa da conferência: o mesmo estado, outro pedido, prédio que não existe */
  s = await rodar({ acao: 'defeito', codigo: 'A-20', defeito: true }, true);
  assert.deepStrictEqual([s.st, s.obj.igual], [200, true], 'já é: nada a conferir');
  s = await rodar({ acao: 'defeito', codigo: 'Z-01', defeito: true }, true);
  assert.ok(s.st === 400 && /Z-01 não está na planta/.test(s.obj.erro), JSON.stringify(s));
  conta.minhas = { ok: true, itens: [] };
  assert.strictEqual((await rodar({ acao: 'defeito', codigo: 'A-20', defeito: false })).st, 200);
  /* a peça da localização: só o que está contado (qtd > 0) nas posições DAQUELE prédio */
  { const L = require('../lib/checkout/rotas-galpao-local'), cache = path.join(dir, 'loc');
    fs.mkdirSync(cache, { recursive: true });
    const h = L.criar({ prefixo: '/x', json: () => {}, readBody: async () => ({}), validarSessao: () => null, marca: {}, readJson: (a, pd) => pd, CACHE_DIR: cache, MANIFEST_FILE: path.join(cache, 'm.json'), CONFERIDOS_FILE: path.join(cache, 'c.json') });
    const e = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
    e.definir({ endereco: 'A-20-01-01', sku: 'p-1', qtd: 3, quem: 'joao', agora: T0 });
    e.definir({ endereco: 'A-20-02-01', sku: 'p-2', qtd: 2, quem: 'joao', agora: T0 });
    e.definir({ endereco: 'A-20-02-01', sku: 'p-2', qtd: 0, quem: 'joao', agora: T0 + 1 });   /* "não está aqui": não é contado */
    e.definir({ endereco: 'A-02-01-01', sku: 'p-3', qtd: 4, quem: 'joao', agora: T0 });       /* o A-02 não é o A-20 */
    assert.deepStrictEqual(h.contadoNoPredio('a-20'), { ok: true, itens: [{ endereco: 'A-20-01-01', sku: 'p-1', qtd: 3 }] });
    assert.deepStrictEqual([h.contadoNoPredio('A-02').itens.map((x) => x.endereco), h.contadoNoPredio('torto'), h.contadoNoPredio('A-18').itens], [['A-02-01-01'], { ok: false, erro: 'prédio inválido' }, []]); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — área de defeito: o J-13 de saída, a chave do admin (com quem e quando, só com o prédio vazio nas empresas do galpão), a contagem por conta (o GERAL sem a área de defeito) e as telas');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
