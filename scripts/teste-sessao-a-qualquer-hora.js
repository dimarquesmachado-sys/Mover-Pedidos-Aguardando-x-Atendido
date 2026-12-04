'use strict';
/* scripts/teste-sessao-a-qualquer-hora.js — OS TESTES DA SESSÃO PASSAM A QUALQUER HORA DO DIA (04/12/2026)

   Desde o #1108 a sessão cai à meia-noite de Brasília: lib/checkout/sessao-operador sabe a hora em que a pessoa entrou pelo
   vencimento do cookie menos as 14 h (o cookie sempre nasce com as 14 h). Cinco testes montavam o cookie na mão com
   vencimento de 10 MINUTOS — pra sessão, a pessoa tinha "entrado" 13h50 antes. Da meia-noite às 13h50 de Brasília isso
   caía no dia anterior, a sessão era recusada e os testes ficavam vermelhos (e o teste-admin-nao-se-declara passava sem
   provar nada: o operador era barrado antes de a regra do admin ser conferida). Achado rodando a bateria inteira à 01h20 de
   Brasília. Os cinco agora montam o cookie com as 14 h da peça (SESS_TTL), como o login de verdade.

   Aqui os cinco rodam de verdade com o relógio em quatro horas de Brasília — 08h (o estoquista entrando de manhã), 13h,
   20h e 23h30 — e têm que passar em todas. */
const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');

const TESTES = ['teste-admin-nao-se-declara', 'teste-portao-sessao', 'teste-rotas-operacao-respondem', 'teste-auth-caminhos-reais', 'teste-chat-analise-nas-tres'];
/* o relógio de mentira: hoje (UTC), na hora de Brasília pedida (UTC−3), andando normal */
const relogio = ([h, m], alvo) => '{ const Real = Date, agora = Real.now(), d = new Real(agora); d.setUTCHours(' + (h + 3) + ', ' + m + ', 0, 0);' +
  ' const desvio = d.getTime() - agora;' +
  ' global.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + desvio); } static now() { return Real.now() + desvio; } }; }' +
  ' require(' + JSON.stringify(alvo) + ');';

for (const hora of [[8, 0], [13, 0], [20, 0], [23, 30]]) {
  for (const t of TESTES) {
    const alvo = path.join(__dirname, t + '.js');
    const r = spawnSync(process.execPath, ['-e', relogio(hora, alvo)], { encoding: 'utf8', timeout: 120000, cwd: path.join(__dirname, '..') });
    const saida = ((r.stdout || '') + (r.stderr || '')).split('\n').filter((l) => /FALHOU|Error|assert/i.test(l)).slice(0, 6).join('\n');
    const hh = String(hora[0]).padStart(2, '0') + 'h' + (hora[1] ? String(hora[1]) : '');
    assert.strictEqual(r.status, 0, t + ' caiu com o relógio às ' + hh + ' de Brasília:\n' + saida);
  }
}
console.log('ok — os ' + TESTES.length + ' testes da sessão passam às 08h, 13h, 20h e 23h30 de Brasília');
