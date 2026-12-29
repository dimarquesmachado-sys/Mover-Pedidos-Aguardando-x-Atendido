'use strict';
/* lib/coletas-diarias.js — a coleta diária por EMPRESA (hoje: os cancelados do Magalu).

   Era um bloco dentro do boot do index.js (Codex #307: coleta por empresa, não por checkout — sem isso, empresa nova ficava
   sem coleta depois do embarque). 18/12/2026 (auditoria do Codex, A330) virou peça pra ser testada RODANDO: a lista que
   ela percorre (`lib/empresas.lista()`) pulava a empresa nova (era a fixa das três) e repetia a mesma conta quando dois
   nomes dela vinham na env. A seleção foi consertada na fonte; aqui cada nome é coletado uma vez só (o resultado é
   gravado por nome — uma repetição se escondia), e só quem tem Magalu no contrato é chamado.

   Sem estado próprio e sem relógio: quem agenda é o index.js (10 min depois do boot e a cada 24 h). */

/**
 * @param {object} o
 * @param {string[]} o.empresas      nomes de armazenamento das lojas ativas (`lib/empresas.lista()`)
 * @param {() => object} o.magalu     devolve o módulo `magalu-oauth` (lido na hora, por empresa, como era)
 * @param {(e: string) => string} o.sellerMagalu
 * @param {number} o.dias            janela dos cancelados
 * @param {(e: string) => boolean} [o.temMagalu]  a empresa declara Magalu no contrato? (sem a função: todas)
 * @param {number} [o.esperaMs]      folga entre uma empresa e outra (1 s, como era)
 */
async function rodar(o) {
  const { empresas, magalu, sellerMagalu, dias } = o || {};
  const esperaMs = o && o.esperaMs != null ? o.esperaMs : 1000;
  const feito = { em: new Date().toISOString(), empresas: {} };
  for (const emp of (Array.isArray(empresas) ? empresas : [])) {
    if (Object.prototype.hasOwnProperty.call(feito.empresas, emp)) continue;   /* o mesmo nome, uma vez */
    if (require('./checkout/contexto-fundo').encerrando()) { feito.empresas[emp] = { magalu: 'não começou: o serviço está reiniciando' }; continue; }   /* 28/12 (Codex A155) */
    const r = {};
    if (o.temMagalu && o.temMagalu(emp) === false) {
      r.magalu = 'sem Magalu no contrato';
      feito.empresas[emp] = r;
      continue;
    }
    try {
      const mag = magalu();
      const seller = sellerMagalu(emp);
      /* 25/12/2026: a 1ª vez de cada empresa olha o ano inteiro (o que já estava cancelado antes de a coleta existir). Não deu:
         segue com a janela de todo dia, e o ano é pedido de novo amanhã */
      let x = null;
      if (typeof mag.faltaOAnoDeCancelados === 'function' && mag.faltaOAnoDeCancelados(emp)) {
        try { x = await mag.coletarCancelados(emp, 365, { seller }); } catch (e) { x = null; }
        r.magalu_ano = x && x.ok && !x.truncou ? 'ok' : ('não completou' + (x && x.erro ? ': ' + x.erro : x && x.truncou ? ': lista truncada' : ''));
        if (!x || !x.ok || x.truncou) x = null;   /* o ano pela metade não substitui a janela de todo dia (Codex #1862) */
      }
      if (!x) x = await mag.coletarCancelados(emp, dias, { seller });
      r.magalu = x.ok ? (x.vistos + ' visto(s)' + (x.de_outra_loja ? ', ' + x.de_outra_loja + ' de outra loja' : '')) : ('falhou: ' + x.erro);
    } catch (e) { r.magalu = 'erro: ' + String(e.message || e).slice(0, 80); }
    feito.empresas[emp] = r;
    if (esperaMs) await new Promise(s => setTimeout(s, esperaMs));
  }
  return feito;
}

module.exports = { rodar };
