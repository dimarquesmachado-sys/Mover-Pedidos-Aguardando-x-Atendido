/* 01/10 — O "Período…" NÃO PODE VARRER O BANCO SOZINHO.

   O dono clicou em "Período…" no painel da Girassol, não digitou nada, e os cards vieram
   preenchidos com 01/01/2000 → hoje: 26.172 pedidos buscados sem ninguém pedir. A causa era
   literal — `de = pDe || '2000-01-01'` —, um padrão de "sem filtro" que nessa tela vira
   varredura do histórico inteiro a cada clique.

   ⚠️ O QUE ESTE TESTE REALMENTE PROTEGE: a guarda ficar na FONTE. `intervalo()` é consumido em
   16 lugares em cada painel. Minha primeira tentativa foi pôr `if(!de) return` nos chamadores —
   consertei três e os outros treze seguiriam varrendo o banco. É o padrão de errar que já
   custou caro aqui: tratar sintoma em vez de causa. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

for (const arq of ['girassol-backup-offline/dashboard.html', 'lib/checkout/painel/dashboard.html']) {
  const html = require('./_tela-empresa').lerTela(arq);
  const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');
  const quem = arq.split('/')[0];

  /* a varredura total não pode voltar, em NENHUMA das duas funções de janela */
  assert.ok(!/(pDe|anPDe)\s*\|\|\s*'2000-01-01'/.test(js),
    quem + ': voltou o `|| \'2000-01-01\'` — clicar em "Período…" varreria o histórico inteiro');

  /* a guarda está na fonte, com o período como parâmetro */
  assert.ok(/function intervaloDe\(periodo\)/.test(js),
    quem + ': sumiu `intervaloDe(periodo)` — é ela que permite devolver a janela do período ' +
    'anterior sem repetir guarda nos 16 chamadores');
  assert.ok(/function intervalo\(\)\{ return intervaloDe\(periodo\); \}/.test(js),
    quem + ': `intervalo()` deixou de delegar — os chamadores veriam comportamentos diferentes');
  assert.ok(/_perAnterior/.test(js), quem + ': sumiu a memória do período anterior');

  /* e o comportamento, exercitado na função DE PRODUÇÃO recortada da página */
  const i = js.indexOf('function intervalo(){');
  const fim = js.indexOf('\n}', js.indexOf('function intervaloDe(periodo){')) + 2;
  const corpo = js.slice(i, fim);
  /* ⚠️ ESTE TESTE QUEBROU SOZINHO NA VIRADA DO DIA, e o bug era meu: eu fixava `hojeSP()` em
     2026-10-01 mas deixava `spDate` usar o RELÓGIO REAL. Enquanto "hoje" era mesmo 01/10 os
     dois coincidiam e passava; no dia seguinte "Ontem" passou a devolver a data de verdade e
     o teste acusou mudança que não houve — vermelho na main sem ninguém ter mexido no código.
     Agora `spDate` também é fixo e deriva do mesmo instante, então o teste é estável em
     qualquer dia. Teste que quebra sozinho ensina a ignorar o vermelho. */
  /* O código chama `spDate(Date.now() - 86400000)`, ou seja, parte do relógio REAL. O stub
     precisa ancorar isso no mesmo "hoje" que `hojeSP()` finge, senão "Ontem" devolve a data de
     verdade e o teste acusa mudança que não houve. Desloca o instante recebido para a linha do
     tempo fixa: a DIFERENÇA (um dia, seis dias) é o que o teste exercita. */
  const AGORA = Date.now();
  const FIXO = Date.UTC(2026, 9, 1, 12);   // 2026-10-01, o mesmo dia que hojeSP() devolve
  const montar = (periodo, pDe, pAte, ant) => new Function('periodo', 'pDe', 'pAte', '_perAnterior', 'hojeSP', 'spDate',
    corpo + '; return intervalo;')(periodo, pDe, pAte, ant, () => '2026-10-01',
    (t) => new Date(FIXO + (Number(t) - AGORA)).toISOString().slice(0, 10));

  /* clicar em Período sem digitar: segue no período de onde veio */
  {
    const vindoDoAno = montar('custom', '', '', 'ano')();
    assert.strictEqual(vindoDoAno.de, '2026-01-01',
      quem + ': clicar em "Período…" sem digitar não manteve a janela anterior');
    assert.notStrictEqual(vindoDoAno.de, '2000-01-01', quem + ': varreu desde 2000');
  }

  /* com UMA data só, ainda não busca o período novo */
  {
    const meio = montar('custom', '2026-01-01', '', 'mes')();
    assert.strictEqual(meio.de, '2026-10-01',
      quem + ': começou a buscar com só uma data preenchida — o dono ainda está digitando');
  }

  /* com as duas, respeita */
  {
    const pronto = montar('custom', '2026-01-01', '2026-01-31', 'mes')();
    assert.deepStrictEqual(pronto, { de: '2026-01-01', ate: '2026-01-31' },
      quem + ': não respeitou as datas escolhidas');
  }

  /* e os períodos de sempre não podem ter mudado */
  assert.strictEqual(montar('ontem', '', '', 'mes')().de, '2026-09-30', quem + ': "Ontem" mudou');
  assert.strictEqual(montar('ano', '', '', 'mes')().de, '2026-01-01', quem + ': "Ano" mudou');

  /* 01/01/2027 — o botão do ANO PASSADO INTEIRO. O dono: "um botao atalho rápido no dashboard 2026. Q mostra o ano passado todo" (na virada, "Ano" passou a ser só 1º de janeiro).
     As funções de produção da página, com o "hoje" do teste: a conta, o nome do botão, o seletor do celular e a Análise de Vendas, que segue o topo. */
  {
    const acha = (ini, fim2) => { const x = js.indexOf(ini), y = js.indexOf(fim2, x); assert.ok(x >= 0 && y > x, quem + ': não achei ' + ini); return js.slice(x, y); };
    const fonte = corpo + '\n' + acha('function espelharPeriodoNaAnalise(){', '\n}') + '\n}\n' + acha('function anIntervalo(){', 'function renderAnalise(){') + '\nfunction botoes(){\n' + acha("  const defs = [['dia','Hoje']", "  $('custom').style.display") + '}';
    const pagina = (hoje, periodo, ant) => { const el = { chips: {}, selPeriodo: {} };
      const r = new Function('hojeSP', 'spDate', '$', "let periodo=" + JSON.stringify(periodo) + ", pDe='', pAte='', _perAnterior=" + JSON.stringify(ant || 'mes') + ", anPer='dia', anPDe='', anPAte='', anPage=3;\n" + fonte + '\nespelharPeriodoNaAnalise(); botoes(); return { topo: intervalo(), analise: anIntervalo(), anPage };')(() => hoje, () => hoje, (id) => el[id]);
      return Object.assign(r, { chips: [...el.chips.innerHTML.matchAll(/<button class="chip( on)?" onclick="setPeriodo\('(\w+)'\)">([^<]+)</g)].map((m) => [m[2], m[3], !!m[1]]), celular: [...el.selPeriodo.innerHTML.matchAll(/<option value="(\w+)"( selected)?>([^<]+)</g)].map((m) => [m[1], m[3], !!m[2]]) }); };
    const v = pagina('2027-01-01', 'anoant'), todo = { de: '2026-01-01', ate: '2026-12-31' };
    assert.deepStrictEqual([v.topo, v.analise, v.anPage], [todo, todo, 0], quem + ': o ano passado inteiro, no topo e na Análise');
    assert.deepStrictEqual(v.chips.slice(-3), [['ano', 'Ano', false], ['anoant', '2026', true], ['custom', 'Período…', false]], quem + ': o botão diz o ano, ao lado do Ano');
    assert.deepStrictEqual(v.celular, v.chips, quem + ': no celular, a mesma lista');
    assert.deepStrictEqual(pagina('2027-01-01', 'ano').topo, { de: '2027-01-01', ate: '2027-01-01' }, quem + ': "Ano" continua sendo o ano corrente');
    const dez = pagina('2027-12-31', 'anoant'), vira = pagina('2028-01-01', 'anoant');
    assert.deepStrictEqual([dez.topo, dez.chips[7][1], vira.topo, vira.chips[7][1]], [todo, '2026', { de: '2027-01-01', ate: '2027-12-31' }, '2027'], quem + ': vira sozinho em 1º de janeiro');
    const clicou = pagina('2027-01-01', 'custom', 'anoant'); assert.deepStrictEqual([clicou.topo, clicou.analise], [todo, todo], quem + ': clicar em "Período…" sem digitar mantém o ano passado');
  }
}

console.log('OK: "Periodo..." nao varre o banco sozinho, guarda na FONTE, periodos antigos intactos');
