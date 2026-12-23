'use strict';
/* O PEDIDO POR DENTRO (23/12/2026): ao PRÓPRIO processo (127.0.0.1), com a chave de admin só no cabeçalho — nunca sai da máquina, nunca vai
   no endereço nem na resposta. É como uma peça lê o MESMO número que uma tela mostra, sem refazer a conta: o conector de leitura
   (lib/conector-leitura, de onde saiu) e o DRE do mês (lib/dre-mes).
   chamar(metodo, caminho, corpo, prazoMs) → { status, corpo } — nunca rejeita: sem chave, fora do ar ou fora do prazo, status 0 e o erro */
const http = require('http');
const MAX_RESPOSTA = 8 * 1024 * 1024;
function chamar(metodo, caminho, corpo, prazoMs) {
  return new Promise((resolve) => {
    const chave = String(process.env.ADMIN_KEY || '');
    if (!chave) { resolve({ status: 0, corpo: { erro: 'o serviço está sem a chave de admin: as consultas das empresas não estão disponíveis' } }); return; }
    const dados = corpo == null ? null : Buffer.from(JSON.stringify(corpo));
    const req = http.request({ host: '127.0.0.1', port: Number(process.env.PORT) || 3000, method: metodo, path: caminho,
      headers: Object.assign({ 'x-admin-key': chave, Accept: 'application/json' }, dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {}) }, (r) => {
      const partes = []; let tam = 0;
      r.on('data', (c) => { tam += c.length; if (tam > MAX_RESPOSTA) { req.destroy(new Error('resposta grande demais')); return; } partes.push(c); });
      r.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(partes).toString('utf8')); } catch (e) { j = null; } resolve({ status: r.statusCode, corpo: j }); });
      r.on('error', (e) => resolve({ status: 0, corpo: { erro: String((e && e.message) || e).slice(0, 120) } }));
    });
    /* o prazo é da resposta INTEIRA, não do silêncio entre dois pedaços */
    const relogio = setTimeout(() => req.destroy(new Error('a loja não respondeu a tempo')), prazoMs || 170000);
    req.on('close', () => clearTimeout(relogio));
    req.on('error', (e) => resolve({ status: 0, corpo: { erro: String((e && e.message) || e).slice(0, 120) } }));
    if (dados) req.write(dados);
    req.end();
  });
}
module.exports = { chamar };
