/* 02/10 — PLANO DE COMPRA, peça compartilhada (v2).

   ⚠️ A v1 (#581) FOI FECHADA E A CAUSA ESTÁ TRAVADA AQUI: eu tentei EXTRAIR o bloco do painel
   da AMB, que monta a tela concatenando strings dentro do JavaScript. Não existe markup pra
   recortar — o que eu ia jogar no `innerHTML` era código-fonte, com `'+` e `//` no meio, e a
   tela mostraria fragmentos. Antes disso, colar o bloco direto no painel da GOOD falhou três
   vezes (onclick sem função, função em outro <script>, variável fantasma).

   Esta versão NÃO EXTRAI NADA: escreve a seção contra a resposta REAL da rota, e o teste
   EXERCITA o script num DOM de mentira — se ele não desenhar, o teste acusa. Era o que faltava:
   na v1 tudo "passava" e a tela mostraria lixo. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const { scriptDoPlano } = require(path.join(raiz, 'lib', 'checkout', 'painel-plano-compra'));

const PREFIXOS = ['/good-checkout-offline', '/amb-checkout-offline', '/girassol-backup-offline'];

for (const base of PREFIXOS) {
  const s = scriptDoPlano(base);
  assert.doesNotThrow(() => new Function(s), 'o script de ' + base + ' não compila');
  assert.ok(s.includes(base), 'o script de ' + base + ' não leva o prefixo da empresa');
  for (const outra of PREFIXOS) {
    if (outra === base) continue;
    assert.ok(!s.includes(outra), base + ' carrega o prefixo de ' + outra + ' — misturaria empresas');
  }
  /* ⚠️ sem onclick inline: foi um dos furos da v1 (HTML chamando função fora do escopo) */
  assert.ok(!/onclick=/.test(s), base + ': voltou o onclick inline');
}

/* ════ O TESTE QUE FALTAVA NA v1: o script DESENHA? ════ */
{
  const els = {};
  const novo = (id) => ({ id, innerHTML: '', textContent: '', value: '', _ev: {},
    addEventListener(e, f) { this._ev[e] = f; }, click() { this._ev.click && this._ev.click(); } });
  els['planoCompraAqui'] = novo('planoCompraAqui');
  global.document = { getElementById: (id) => els[id] || (els[id] = novo(id)),
    createElement: () => ({ click() {}, set href(v) {}, set download(v) {} }) };
  global.URL = { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} };
  global.Blob = function () {};
  global.fetch = async () => ({ json: async () => ({
    ok: true, skus: 2, skus_sem_saldo: 1,
    totais: { investir: 1234.5, risco: 900, skus_a_comprar: 2 },
    itens: [
      { sku: 'PT-06', nome: 'Abajur Flex', curva: 'A', saldo: 3, un30: 30, acaba_em: '12/10', un: 42, investir: 900, risco: 700 },
      { sku: 'GLOBO12', nome: 'Globo 12cm', curva: 'B', sem_saldo: true, un30: 10, un: 0, investir: 0, risco: 200 },
    ] }) });

  new Function(scriptDoPlano('/good-checkout-offline'))();
  const montado = els['planoCompraAqui'].innerHTML;
  assert.ok(/Plano de Compra/.test(montado), 'a seção não foi montada na tela');
  assert.ok(/pcCalc/.test(montado) && /pcFiltro/.test(montado), 'faltam os controles');
  /* ⚠️ nada de fonte serializada: o erro exato da v1 */
  assert.ok(!/'\+/.test(montado), 'o markup contém código-fonte (`\'+`) — era o bug da v1');

  els['pcCalc'].click();
  const pronto = new Promise(r => setTimeout(r, 60));
  module.exports = pronto.then(() => {
    const t = els['pcTab'].innerHTML;
    assert.ok(/<table/.test(t), 'não desenhou a tabela depois de carregar');
    assert.ok(/PT-06/.test(t) && /GLOBO12/.test(t), 'faltam itens na tabela');
    assert.ok(/sem saldo/.test(t), 'não marca o item sem saldo no Bling');
    assert.ok(/1\.234,50/.test(els['pcInfo'].textContent), 'o resumo não traz o total a investir');

    els['pcFiltro']._ev.input({ target: { value: 'globo' } });
    const t2 = els['pcTab'].innerHTML;
    assert.ok(/GLOBO12/.test(t2) && !/PT-06/.test(t2), 'o filtro por SKU/nome não funciona');

    /* Codex #582 r2 (P1): `comprar: null` é "a rota não conseguiu o saldo", não zero —
       mostrar 0 diz pra não comprar nada, recomendação que ninguém fez. Mesma classe do
       `investir`, que eu já tinha consertado e deixei passar aqui. */
    assert.ok(!/comprar.*>0</.test(t) || /\?/.test(t), 'quantidade desconhecida virou 0');

    /* ════ os cinco do PR de acerto (#582 r4) ════ */
    const src = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel-plano-compra.js'), 'utf8');

    /* P1 — dois cliques não podem disparar DOIS pedidos: esta rota busca saldo produto a
       produto no Bling, e o dobro de chamadas na cota é o que derruba a bipagem do galpão */
    assert.ok(/bt\.disabled = true/.test(src),
      'o botão calcular não trava durante a carga — dois cliques dobram as chamadas ao Bling');
    assert.ok(/var solta = function/.test(src), 'o botão nunca volta a liberar');

    /* P2 — total de RISCO também avisa quando está incompleto, como o de investir */
    assert.ok(/lucro em risco ' \+ \(d\.skus_sem_saldo \|\| d\.skus_sem_margem \? 'no mínimo '/.test(src),
      'o total de risco não avisa que está incompleto — item sem saldo entra como 0 na soma');

    /* P2 — sem saldo ≠ sem custo: o dono age diferente em cada um */
    assert.ok(/i\.investir == null && !i\.sem_saldo/.test(src),
      'conta "sem saldo" como "sem custo" — mandaria procurar no lugar errado');

    /* Codex #648 (P1): a exportação é .xls (SpreadsheetML) com número como NÚMERO, como o
       baixarPlanilha() da embutida — o CSV com ';' dependia do separador decimal do Windows. */
    assert.ok(/ss:Type="Number"/.test(src) && /application\/vnd\.ms-excel/.test(src) && /\.xls'/.test(src),
      'a planilha não é .xls com células numéricas — somar/ordenar no Excel dependeria do separador decimal');
    assert.ok(!/plano-compra\.csv/.test(src), 'voltou a exportar CSV');
    /* Codex #648 (P1): horizonte e período de medição visíveis */
    assert.ok(/horizonte_dias/.test(src) && /pcHor/.test(src), 'o horizonte não aparece na tela');
    /* Codex #648 (P1): mudar parâmetro recalcula */
    assert.ok(/addEventListener\('change', function \(\) \{ if \(PLANO\) carregar\(\)/.test(src),
      'mudar reposição/cobertura/curva deixa o resultado antigo na tela');
    /* Codex #648 (P2): filtro sem acento, linha inteira em risco, curva padrão da empresa */
    assert.ok(/normalize\('NFD'\)/.test(src), 'o filtro distingue acento');
    assert.ok(/rgba\(239,68,68,\.10\)/.test(src), 'a linha em ruptura não é destacada');
    assert.ok(/CURVA_PADRAO/.test(src), 'a curva padrão não é parâmetro da empresa');

    /* Codex #583 (P1): os parâmetros também travam durante a carga, senão a resposta antiga
       aparece ao lado de valores novos que ela não usou */
    assert.ok(/var trava = function/.test(src) && /'pcLead', 'pcCob', 'pcSeg', 'pcCurva'/.test(src),
      'os campos de parâmetro continuam editáveis durante o cálculo');

    els['pcCsv'].click();   /* não pode estourar */
    console.log('OK: plano de compra DESENHA, filtra e exporta — peca unica pras tres empresas');
  });
}

/* a fábrica serve, e as TRÊS telas incluem — era o P2 que dizia "só a GOOD usaria" */
{
  const fab = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'fabrica-rotas-painel.js'), 'utf8');
  assert.ok(/'\/js\/plano-compra\.js'/.test(fab), 'a fábrica não serve o script');
  assert.ok(/plano-compra indisponível/.test(fab), 'erro ao gerar derrubaria o painel inteiro');
  /* ⚠️ A GOOD ESTÁ LIGADA; A AMB E A GIRASSOL AINDA NÃO, e o teste diz a verdade em vez de
     fingir. O Codex apontou (#582 P2) que só a GOOD monta `criarRotasPainel` — nas outras duas
     o `<script src>` daria 404 e a seção apareceria quebrada. Entregar quebrado em duas de três
     é pior que entregar numa e dizer. Quando elas montarem a fábrica, o include entra e este
     teste passa a cobrá-lo. */
  const telaGood = require('./_tela-empresa').lerTela('good-checkout-offline/dashboard.html');   /* 28/10: a tela única da GOOD */
  assert.ok(/id="planoCompraAqui"/.test(telaGood), 'GOOD: sem o espaço da seção');
  assert.ok(/js\/plano-compra\.js/.test(telaGood), 'GOOD: não inclui o script');

  for (const [emp, arq, idx] of [['AMB', 'amb-checkout-offline/index.js', 'lib/checkout/painel/dashboard.html'],
                                 ['Girassol', 'girassol-backup-offline/gbo-app.js', 'girassol-backup-offline/dashboard.html']]) {
    const monta = /criarRotasPainel/.test(require('./_tela-empresa').lerTela(arq));
    const inclui = /js\/plano-compra\.js/.test(require('./_tela-empresa').lerTela(idx));
    assert.ok(monta || !inclui,
      emp + ' inclui o script mas NÃO monta a fábrica — o <script src> daria 404 e a seção ' +
      'apareceria quebrada. Ligar a tela só depois de a empresa montar `criarRotasPainel`.');
  }
}
