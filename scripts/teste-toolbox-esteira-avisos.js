'use strict';
/* TOOLBOX 2.1.55 — OS AVISOS DA ESTEIRA NO ALTO DO QUADRO (o dono, 28/12/2026: "cada acção q eu executo, o log vai lá embaixão e não consigo ler... o ideal é sempre vir
   aparecendo por cima"). O log() e a pergunta do robô de produção, com um DOM mínimo, e onde o quadro põe os avisos. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'ct-esteira.js'), 'utf8'), pedaco = (a, z) => { const i = src.indexOf(a), f = src.indexOf(z, i); assert.ok(i > 0 && f > i, 'sumiu: ' + a); return src.slice(i, f); };
function no() {
  const n = { style: {}, filhos: [], parentNode: null, scrollTop: 0, textContent: '', ouve: {}, addEventListener(t, f) { n.ouve[t] = f; }, remove() { n.parentNode.filhos.splice(n.parentNode.filhos.indexOf(n), 1); n.parentNode = null; },
    get firstChild() { return n.filhos[0] || null; }, get nextSibling() { return n.parentNode.filhos[n.parentNode.filhos.indexOf(n) + 1] || null; }, appendChild(x) { return n.insertBefore(x, null); },
    insertBefore(x, antes) { if (antes && !n.filhos.includes(antes)) throw new Error('NotFoundError'); n.filhos.splice(antes ? n.filhos.indexOf(antes) : n.filhos.length, 0, x); x.parentNode = n; return x; } };
  return n;
}
const monta = () => { const logEl = no(), painel = no(); painel.appendChild(logEl); return Object.assign({ logEl, painel }, new Function('logEl', 'painel', 'document', pedaco('  var ultimoAviso = null;', '  function lojasEscolhidas()') + pedaco('  function confirmarRobo(', '  async function rodarRoboPreenchimento') + ';return { log, confirmarRobo };')(logEl, painel, { createElement: no })); };
const linhas = (m) => m.logEl.filhos.map((x) => x.textContent);

(async () => {
  let m = monta(); m.log('Pronto.'); m.log('K50G'); m.log('deu erro', 'erro'); m.log('resposta 1', 'bruto'); m.log('resposta 2', 'detalhe'); m.log('K25G', 'ok');
  assert.deepStrictEqual(linhas(m), ['K25G', 'deu erro', 'resposta 1', 'resposta 2', 'K50G', 'Pronto.'], 'o mais novo em cima, e o detalhe embaixo do aviso dele');
  assert.strictEqual(m.logEl.filhos[1].style.color, '#ff7b72');
  m = monta(); m.log('solto', 'detalhe'); assert.deepStrictEqual(linhas(m), ['solto'], 'detalhe sem aviso antes não se perde');
  m.logEl.scrollTop = 5; m.log('a'); assert.strictEqual(m.logEl.scrollTop, 0, 'no alto, continua no alto'); m.logEl.scrollTop = 60; m.log('b'); assert.strictEqual(m.logEl.scrollTop, 60, 'quem está lendo os antigos não é puxado');

  /* a pergunta do robô da planilha: com os avisos dentro de outro quadro ela dava erro e o robô nem começava */
  m = monta(); const dentro = no(); m.painel.filhos.length = 0; m.painel.appendChild(dentro); dentro.appendChild(m.logEl); const r = m.confirmarRobo('Preencher?');
  const caixa = dentro.filhos[0]; assert.ok(dentro.filhos[1] === m.logEl && caixa.filhos[0].textContent === 'Preencher?', 'a pergunta aparece em cima dos avisos'); caixa.filhos[1].filhos[0].ouve.click(); assert.strictEqual(await r, true); assert.strictEqual(dentro.filhos.length, 1);

  /* o quadro: título, avisos, e só depois o que rola */
  const ordem = ['painel.appendChild(cabecalho);', 'painel.appendChild(logEl);', 'painel.appendChild(corpo);'].map((x) => { assert.strictEqual(src.split(x).length, 2, x); return src.indexOf(x); });
  assert.ok(ordem[0] < ordem[1] && ordem[1] < ordem[2] && !/corpo\.appendChild\(logEl\)/.test(src) && /matrizEl\]\.forEach\(/.test(src), 'os avisos ficam logo abaixo do título, fora do que rola');
  /* 2.1.58 (o dono, 28/12: "toda essa área aí embaixo … totalmente desperdiçada, e em cima … os logs … esmagado"): a sobra do quadro é dos avisos; faltou lugar, encolhe primeiro o corpo, que rola */
  assert.ok(/logEl\.style\.cssText = 'flex:1 1 110px;min-height:44px;[^']*overflow:auto;/.test(src) && !/logEl\.style\.cssText = '[^']*max-height/.test(src), 'os avisos crescem com o quadro');
  assert.ok(/corpo\.style\.cssText = 'flex:0 1000 auto;min-height:max\(0px,min\(45%,100% - 104px\)\);overflow:auto;/.test(src), 'no quadro pequeno os avisos não tomam o lugar dos botões');
  console.log('ok — Toolbox 2.1.55: os avisos da Esteira no alto, o mais novo em cima');
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
