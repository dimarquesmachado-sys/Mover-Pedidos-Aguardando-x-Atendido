'use strict';
/* A PORTA DE CADA TESTE (25/12/2026 — docs/OTIMIZACAO-ACTIONS.md, etapa 4). Os testes que sobem o servidor de verdade sorteavam a porta,
   quase todos entre 39000 e 40900: com a bateria em paralelo, dois sorteavam a mesma. Medido no CI: `EADDRINUSE` nas portas 39862 e
   39396 (13 e 23/12); outros quatro testes que sorteavam caíram com "o servidor não subiu" (sem o motivo no log). E a faixa sorteada fica DENTRO da que o Linux dá sozinho às conexões
   e ao listen(0) (32768 a 60999): colidia também com quem não sorteou nada.
   Aqui a porta sai de fora dessa faixa e de um lote que é do PROCESSO (o número dele): dois testes vivos ao mesmo tempo começam em lotes
   diferentes. Antes de devolver, confere se está livre — ocupada, passa pra seguinte. Nunca devolve a mesma duas vezes ao mesmo teste.
   const { portaDeTeste } = require('./_porta-de-teste');  const porta = await portaDeTeste(); */
const net = require('net');

const INICIO = 20000, FIM = 30000, LOTE = 8;   /* [INICIO, FIM): abaixo de 32768 */
const TOTAL = FIM - INICIO;
const loteDo = (pid) => INICIO + (pid * LOTE) % TOTAL;

/* livre = dá pra ouvir nela como o index.js ouve (sem endereço: todas as interfaces) */
function livre(porta) {
  return new Promise((ok, erro) => {
    const s = net.createServer();
    s.once('error', (e) => { if (e.code === 'EADDRINUSE' || e.code === 'EACCES') ok(false); else erro(e); });
    s.listen(porta, () => s.close(() => ok(true)));
  });
}

let proxima = loteDo(process.pid), dadas = 0;
async function portaDeTeste() {
  while (dadas < TOTAL) {
    const porta = proxima;
    proxima = INICIO + (proxima + 1 - INICIO) % TOTAL; dadas++;
    if (await livre(porta)) return porta;
  }
  throw new Error('nenhuma porta de teste livre entre ' + INICIO + ' e ' + (FIM - 1));
}

module.exports = { portaDeTeste, livre, loteDo, INICIO, FIM, LOTE };
