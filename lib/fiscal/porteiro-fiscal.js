'use strict';
// 13/10 — a FABRICA FISCAL (F1 expediente a cada 3 min, F2, Corrigir-NFs a cada 5 min, F3 NF->ML a cada 10 min, das
// 3 empresas) chamava o Bling SEM pedir a vez ao porteiro: o /girassol/porteiro mostrou 8 avisos de 429 "com o porteiro
// folgado" no horario do galpao — a conta estourando por consumo de fora dele. Agora cada chamada da fabrica pede a vez
// como OPERACAO (e o pipeline do galpao: move pedido, emite e manda NF), no mesmo processo (sem HTTP), com o nome da
// rotina que esta rodando (ex.: girassol.expediente) — e avisa ok/429 com a ficha.
// Nunca segura uma chamada mais de 20 s (operacao nao espera rotina): passou disso, segue (falha aberta). Porteiro fora
// do ar (excecao) -> segue na hora, no ritmo local de sempre.
// 22/12 (Codex A085) — o MESMO passo serve ao trabalho de FUNDO (a varredura do ML Full): `opcoes.prioridade: 'fundo'`
// pede a vez na classe do fundo; `opcoes.negarEmPausa: true` faz a vez NEGADA (a conta em pausa pro fundo, a cota diária do
// fundo esgotada, ou o tempo de espera acabou sem ficha) voltar como `NEGADO` em vez de seguir — fundo ESPERA, não fura.
// `opcoes.servico` fixa o nome que aparece no /bling-ritmo/estado; `opcoes.esperaMs` muda os 20 s. Sem opções, nada muda.
const { contexto } = require('../checkout/contexto-fundo');
const NEGADO = Object.freeze({ negado: true });

function criarPorteiroFiscal(rotulo, opcoes) {
  const o = opcoes || {};
  const prioridade = o.prioridade === 'fundo' ? 'fundo' : 'operacao';
  const esperaMs = o.esperaMs > 0 ? o.esperaMs : 20000;
  const sleep = o.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const agora = o.agora || (() => Date.now());
  const P = () => { try { return require('../../bling-ritmo')._interno; } catch (e) { return null; } };
  const conta = () => { const p = P(); return p ? p.contaCanonica(String(rotulo || '').toLowerCase()) : null; };
  const servico = () => { if (o.servico) return o.servico; const st = contexto.getStore(); return (st && st.servico) || (String(rotulo || 'fiscal').toLowerCase() + '.fiscal'); };

  // devolve a FICHA (ou null); nunca lanca. Com `negarEmPausa`, devolve NEGADO quando o porteiro RESPONDEU que não é a vez
  // (porteiro fora do ar continua sendo null: segue no ritmo local, como sempre)
  async function vez() {
    const p = P(); const c = conta(); if (!p || !c) return null;
    const nome = servico();
    const ate = agora() + esperaMs;
    while (agora() < ate) {
      let r; try { r = p.permissao(c, prioridade, nome); } catch (e) { return null; }
      if (r && r.ok) return r.ficha || null;
      /* pausa que não cabe no que resta de espera: negar já (esperar à toa segurava a fila inteira) */
      if (o.negarEmPausa && r && r.pausa_s && r.pausa_s * 1000 > ate - agora()) return Object.assign({ pausa_s: r.pausa_s }, NEGADO);
      const ms = (r && (r.esperar_ms || (r.pausa_s ? r.pausa_s * 1000 : 0))) || 300;
      await sleep(Math.min(Math.max(ms, 50), 2000));
    }
    return o.negarEmPausa ? NEGADO : null;
  }
  const negado = (ficha) => !!(ficha && ficha.negado === true);
  function ok(ficha) {
    if (!ficha || negado(ficha)) return;
    const p = P(); const c = conta(); if (!p || !c) return;
    try { p.avisoOk(c, ficha); } catch (e) { /* aviso nunca atrapalha */ }
  }
  function aviso429(ficha, resp) {
    const p = P(); const c = conta(); if (!p || !c) return;
    const ra = resp && resp.headers && resp.headers.get ? resp.headers.get('retry-after') : '';
    try { p.aviso429(c, ra || '', prioridade, servico(), (ficha && !negado(ficha)) ? ficha : undefined); } catch (e) { /* idem */ }
  }
  // um passo so pros fetch soltos: pede a vez, chama, avisa
  async function chamar(fn) {
    const ficha = await vez();
    const resp = await fn();
    if (resp && resp.status === 429) aviso429(ficha, resp);
    else if (resp && resp.status >= 200 && resp.status < 300) ok(ficha);
    return resp;
  }
  return { vez, ok, aviso429, chamar, negado };
}

module.exports = { criarPorteiroFiscal, NEGADO };
