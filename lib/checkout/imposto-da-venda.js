'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/imposto-da-venda.js — O IMPOSTO DE CADA VENDA NO MÊS EM QUE A EMPRESA ESTÁ NO LUCRO PRESUMIDO (01/01/2027)

   O dono, no primeiro dia da Girassol fora do Simples: "o dashboard da girassol não é um a alíquota única agora, é lucro presumido. veja o DRE".
   Até 31/12/2026 todo mês tinha UMA alíquota (a do Simples) e o dashboard multiplicava a venda por ela. No Presumido o imposto muda de venda pra venda,
   com o estado do cliente: o ICMS mais o DIFAL dão a alíquota interna do destino (18% em SP e MG, 20% mais 2% de FCP no RJ, 22,5% no PI), e o PIS e a
   Cofins saem do que sobra. De março em diante entram a CBS e o IBS no lugar deles.

   NADA É CADASTRADO AQUI: o regime do mês, os percentuais e a alíquota de cada estado são os da Configuração do DRE (lib/dre-config, lib/dre-tributos,
   lib/dre-uf) e a conta é a da tela "Imposto da venda" (lib/dre-venda-imposto). Mudou lá, muda no dashboard, na hora. A empresa sem o regime Presumido
   no mês não passa por aqui: segue com a alíquota do mês, como sempre.

   Produto importado ou nacional dá o MESMO total: o que muda é quanto é ICMS próprio e quanto é DIFAL. Por isso só se precisa do estado.
   SEM O ESTADO DO CLIENTE (a venda de agora há pouco, antes da nota) usa-se o de SP e diz-se que foi assim (`uf: null`): quando o estado chega, acerta.
   Percentual que falta, ou arquivo do DRE que não se lê: `pct: null` e o motivo — nunca a alíquota do Simples no lugar.
   O IPI (02/01/2027) é o da NOTA da venda (lib/dre-ipi-das-vendas): a proporção dele no total da nota, com a conta do DRE — o ICMS incide sobre ele, o PIS e a Cofins não.
   Só com o número do pedido, e só enquanto o IPI se destaca (até fevereiro). Sem a nota (ela chega na noite seguinte): a conta sai sem ele, e diz `sem_nota`.
   FORA DA CONTA, e as telas dizem: IRPJ e CSLL (são do trimestre, no DRE), ST (só a nota diz) e o crédito da importação.

     criar(CACHE_DIR) → {
       da(dia 'AAAA-MM-DD', uf, pedido?) → null (o mês não é do Presumido) | { pct, uf, partes: { icms, fcp, pis_cofins, cbs_ibs, ipi? }, sem_nota? } | { pct: null, uf, motivo }
         pct: quanto da venda é imposto, em % (20.993 = 20,993%)
       paraTela(hoje) → null (a empresa nunca esteve no Presumido) | [{ de: 'AAAA-MM-DD', regime: 'presumido', estados: { UF: { pct, … } } | null, motivo? } | { de, regime: 'simples' }]
         cada trecho vale de `de` até o começo do seguinte; antes do primeiro, a alíquota do mês
       ipiParaTela(hoje) → o que as notas dos últimos 20 dias dizem das vendas | null: { pedido: 'RJ' } sem IPI na nota (serve pelo estado, pra venda que ainda não tem o dela) ou
         { pedido: [{ de, uf, pct, icms, fcp, pis_cofins, cbs_ibs, ipi }] } com IPI — um por trecho de regra em que a venda pode ter caído: quem sabe o dia dela é a tela
       marca → texto que muda quando alguém muda a configuração do DRE ('' se a empresa nunca esteve no Presumido): vai na chave do cache de quem soma
     }
     praGravar(CACHE_DIR, ate, falhou) → (dia, uf, doMes, pedido) → o % de cada venda pro backfill; a conta que não sai chama `falhou`, e nada é trocado
     ufDoPedido(pedido do Bling) · ufDoEnvio(envio do Mercado Livre) → a sigla do estado do cliente, ou null: as vendas de hoje, antes da bipagem, guardam só ela
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const DC = require('../dre-config'), DT = require('../dre-tributos'), DU = require('../dre-uf');
const { calcular, PARADO } = require('../dre-venda-imposto'), { UFS } = require('../dre-ie'), IPI = require('../dre-ipi-das-vendas');

const SEM_ESTADO = 'SP', CENTAVOS = 1e8;   /* a conta sobre R$ 1 milhão: o % sai com 6 casas */
const GRUPO = Object.freeze({ icms: 'icms', difal: 'icms', fcp: 'fcp', pis: 'pis_cofins', cofins: 'pis_cofins', cbs: 'cbs_ibs', ibs: 'cbs_ibs', ipi: 'ipi' });
const ufDe = (v) => { const s = String(v == null ? '' : v).trim().toUpperCase(); return UFS.includes(s) ? s : null; };
/* os mesmos lugares, na mesma ordem, do backfill (lib/checkout/backfill-motor): a etiqueta, a entrega e o cadastro do cliente */
function ufDoPedido(det) {
  const d = det || {}, t = d.transporte || {}, c = (d.contato && d.contato.endereco) || {};
  return ufDe((t.etiqueta && t.etiqueta.uf) || (t.endereco && t.endereco.uf) || c.uf || c.estado || (d.cliente && d.cliente.uf));
}
/* `receiver_address` ou, no formato novo, `destination.shipping_address` (como lib/fiscal/nf-conserto-endereco); o estado vem "BR-SP" */
function ufDoEnvio(envio) {
  const e = envio || {}, r = e.receiver_address || (e.destination && e.destination.shipping_address) || {};
  return ufDe(String((r.state && r.state.id) || '').replace(/^BR-/i, ''));
}
const ehDia = (d) => typeof d === 'string' && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d);
const seguinte = (m) => (m.slice(5) === '12' ? (+m.slice(0, 4) + 1) + '-01' : m.slice(0, 5) + String(+m.slice(5) + 1).padStart(2, '0'));
const porFora = (n) => n.ipi / (n.nota - n.ipi) * 100;   /* o IPI por fora do produto, em % (o que a conta do DRE espera) */
const mesAtual = () => new Date(Date.now() + 864e5).toISOString().slice(0, 7), DIAS_TELA = 20;   /* (a tela guarda 6 dias; a folga é pra nota que sai dias depois) */
const pctDe = (centavos) => Math.round(centavos / CENTAVOS * 1e8) / 1e6;

function criar(CACHE_DIR) {
  const arquivos = [DC.arquivo(CACHE_DIR), DT.arquivo(CACHE_DIR), DU.arquivo(CACHE_DIR)];
  const c = DC.ler(arquivos[0]), t = DT.ler(arquivos[1]), e = DU.ler(arquivos[2]);
  const usa = !c.ok || c.config.regimes.some((r) => r.regime === 'presumido');   /* a configuração que não se lê pode ser a do Presumido: não se sabe o regime */
  const meses = new Map(), contas = new Map(), daNota = IPI.abrir(CACHE_DIR);

  function doMes(mes) {
    if (!meses.has(mes)) {
      const g = DC.regimeDoMes(c.config, mes);
      meses.set(mes, !g.ok || g.regime !== 'presumido' ? null : !t.ok ? { motivo: t.erro } : !e.ok ? { motivo: e.erro } : { tributos: DT.doMes(c.config, t.estado, mes) });
    }
    return meses.get(mes);
  }
  const temIpi = (m) => !m.motivo && !PARADO.includes(m.tributos.ipi.modo);
  function conta(dia, uf, ipi) {
    const k = dia + uf + (ipi || '');
    if (!contas.has(k)) {
      const m = doMes(dia.slice(0, 7)), est = DU.em(e.estado, uf, dia), r = calcular({ preco: CENTAVOS, uf, importado: true, ipi: ipi || null, tributos: m.tributos, interna: est.interna, fcp: est.fcp });
      if (!r.ok) contas.set(k, { pct: null, motivo: r.motivo });
      else { const partes = { icms: 0, fcp: 0, pis_cofins: 0, cbs_ibs: 0 }; if (ipi) partes.ipi = 0; for (const x of r.itens) partes[GRUPO[x.id]] += x.centavos; for (const p of Object.keys(partes)) partes[p] = pctDe(partes[p]); contas.set(k, { pct: pctDe(r.total), partes }); }
    }
    return contas.get(k);
  }
  function da(dia, uf, pedido) {
    if (!usa || !ehDia(dia)) return null;
    if (!c.ok) return { pct: null, uf: ufDe(uf), motivo: c.erro };
    const m = doMes(dia.slice(0, 7)); if (!m) return null;
    if (m.motivo) return { pct: null, uf: ufDe(uf), motivo: m.motivo };
    const n = pedido != null && temIpi(m) ? daNota(pedido, dia) : undefined, u = ufDe(uf) || (n && ufDe(n.uf)) || null;   /* (a nota também diz o estado) */
    return Object.assign({ uf: u }, conta(dia, u || SEM_ESTADO, n ? porFora(n) : 0), n === null ? { sem_nota: true } : {});
  }
  function paraTela(hoje) {
    if (!usa) return null;
    if (!c.ok) return [{ de: '2020-01-01', regime: 'presumido', estados: null, motivo: c.erro }];
    const fim = hoje.slice(0, 4) + '-12', saida = []; let ultimo = null;
    for (let mes = c.config.regimes.find((r) => r.regime === 'presumido').de; mes <= fim; mes = seguinte(mes)) {
      const m = doMes(mes);
      /* o estado muda a alíquota num dia qualquer do mês (o MS, em 11/03/2027) */
      const dias = [mes + '-01']; if (m && !m.motivo) for (const uf of UFS) for (let d = mes + '-01'; d;) { const x = DU.em(e.estado, uf, d).muda; d = x && x.de.slice(0, 7) === mes ? x.de : null; if (d) dias.push(d); }
      for (const de of [...new Set(dias)].sort()) {
        const x = !m ? { regime: 'simples' } : { regime: 'presumido', estados: null }; if (m && temIpi(m)) x.ipi = true;   /* (a tela diz que o IPI vem com a nota) */
        if (m && m.motivo) x.motivo = m.motivo;
        else if (m) { const l = UFS.map((uf) => [uf, conta(de, uf)]); if (l.every(([, v]) => v.pct === null)) x.motivo = l[0][1].motivo; else x.estados = Object.fromEntries(l.map(([uf, v]) => [uf, v.pct === null ? v : Object.assign({ pct: v.pct }, v.partes)])); }
        const s = JSON.stringify(x); if (s !== ultimo) saida.push(Object.assign({ de }, x)); ultimo = s;
      }
    }
    return saida.length ? saida : null;
  }
  function ipiParaTela(hoje) {
    if (!usa || !c.ok) return null;
    const de = new Date(Date.parse(hoje + 'T12:00:00Z') - DIAS_TELA * 864e5).toISOString().slice(0, 10), l = {};
    const trechos = paraTela(hoje) || [];
    for (const x of IPI.dosDias(CACHE_DIR, de, hoje)) {
      if (!x.ipi) { const u = ufDe(x.uf); if (u) l[x.pedido] = u; continue; }
      /* a venda é do dia da nota ou de antes, e a regra é a do dia da VENDA (Codex, PR #2848): a de 28/02 com a nota de 01/03 ainda tem IPI */
      const ini = new Date(Date.parse(x.dia + 'T12:00:00Z') - DIAS_TELA * 864e5).toISOString().slice(0, 10), vs = [];
      trechos.forEach((t, n) => { if (!t.ipi || t.de > x.dia || (trechos[n + 1] && trechos[n + 1].de <= ini)) return; const i = da(t.de > ini ? t.de : ini, x.uf, x.pedido); if (i && i.pct !== null && i.partes.ipi) vs.push(Object.assign({ de: t.de, uf: i.uf, pct: i.pct }, i.partes)); });
      if (vs.length) l[x.pedido] = vs;
    }
    return l;
  }
  const marca = !usa ? '' : arquivos.map((a) => { try { const s = fs.statSync(a); return s.mtimeMs + ':' + s.size; } catch (x) { return '-'; } }).join('/') + (c.ok ? '/' + seloDoIpi() : '');
  /* a nota que entra (ou cai) muda a conta das vendas do mês: o agregado guardado deixa de servir */
  function seloDoIpi() { const de = c.config.regimes.find((r) => r.regime === 'presumido').de, ms = []; for (let m = de, n = 0; n < 36 && m <= mesAtual() && !(doMes(m) && !temIpi(doMes(m))); m = seguinte(m), n++) ms.push(m); return ms.length ? IPI.selo(CACHE_DIR, ms[0], seguinte(ms[ms.length - 1])) : ''; }
  return { da, paraTela, ipiParaTela, marca };
}

/* pro backfill, que troca o período inteiro no histórico → (dia, uf, doMes(mes)) → o % da venda: o do Presumido ou o de `doMes`. A conta do Presumido que não sai (falta percentual,
   arquivo ilegível) chama `falhou(porquê)`, já aqui se é a do último dia pedido: a alíquota do Simples no lugar apagaria o imposto certo que está gravado (Codex #2699) */
function praGravar(CACHE_DIR, ate, falhou) {
  const I = criar(CACHE_DIR);
  const pct = (dia, uf, doMes, pedido) => { const i = I.da(dia, uf, pedido); if (i && i.pct === null) falhou('o imposto do Lucro Presumido não saiu (' + i.motivo + '): acerte a Configuração do DRE'); return i ? i.pct : doMes(String(dia || '').slice(0, 7)); };
  pct(ate, null, () => null); return pct;
}

module.exports = { criar, praGravar, ufDe, ufDoPedido, ufDoEnvio, SEM_ESTADO };
