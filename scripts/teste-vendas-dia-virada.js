'use strict';
/* scripts/teste-vendas-dia-virada.js — A PROVA DA VENDA DO DIA NÃO CAI NA VIRADA DO DIA (03/12/2026)

   O scripts/teste-vendas-dia-peca.js roda a venda do dia ANTIGA e a PEÇA uma depois da outra e compara as chamadas, e a
   janela pedida ao Bling (dataInicial/dataFinal) sai da data de hoje. Colado na virada (0h UTC = 21h de Brasília), uma
   pedia a janela de um dia e a outra a do dia seguinte: a verificação do PR ficava vermelha sem nada estar errado.
   Rodando a bateria INTEIRA com o relógio 0,3 s antes da meia-noite, só ele caía. Ele agora põe o relógio dele no
   meio-dia (UTC) de hoje.

   Aqui ele roda de verdade com o relógio a poucos segundos da meia-noite. Pra não esperar os ~17 s das pausas da venda do
   dia (as do ritmo do Bling), cada pausa vira 0 e o relógio ANDA o tanto dela — o relógio passa como na rodada de
   verdade, sem a espera (conferido: sem o conserto, cai nos mesmos pontos em que caía com o relógio de verdade). Quatro
   pontos da virada, em que a prova sem o conserto cai — com ele, passa nos quatro. */
const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');

const alvo = path.join(__dirname, 'teste-vendas-dia-peca.js');
/* o relógio de mentira: começa ANTES ms antes da próxima meia-noite (UTC) e anda o tempo de verdade + as pausas */
const relogio = (antes) => '{ let pausas = 0; const st = global.setTimeout;' +
  ' global.setTimeout = (f, ms, ...a) => { pausas += Math.max(0, Number(ms) || 0); return st(f, 0, ...a); };' +
  ' const Real = Date, agora = Real.now(), virada = new Real(agora); virada.setUTCHours(24, 0, 0, 0);' +
  ' const desvio = (virada.getTime() - ' + Number(antes) + ') - agora;' +
  ' global.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + desvio + pausas); } static now() { return Real.now() + desvio + pausas; } }; }' +
  ' require(' + JSON.stringify(alvo) + ');';

for (const antes of [300, 1000, 4000, 8000]) {
  const r = spawnSync(process.execPath, ['-e', relogio(antes)], { encoding: 'utf8', timeout: 60000 });
  const saida = (r.stdout || '') + (r.stderr || '');
  assert.strictEqual(r.status, 0, 'a prova da venda do dia caiu com o relógio ' + antes + ' ms antes da meia-noite (UTC):\n' + saida.split('\n').filter((l) => !/^\[VENDAS-SYNC\]/.test(l)).slice(0, 12).join('\n'));
  assert.ok(/^ok — venda do dia:/m.test(saida), 'a prova da venda do dia não chegou ao fim (' + antes + ' ms antes da meia-noite)');
}
console.log('ok — a prova da venda do dia passa colada na virada do dia (0,3 s, 1 s, 4 s e 8 s antes da meia-noite UTC)');
