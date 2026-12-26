'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   OS LANÇAMENTOS DO FINANCEIRO DO MAGALU, um por um (26/12/2026)

   O dono, antes de deixar mudar a margem do Magalu: "Apenas confere se realmente ta certo … pra nao ser um tiro no pé e ter q desfazer tudo depois". A dúvida
   (docs/MAGALU-COBRANCAS.md): a parte do Magalu no desconto volta pra loja? e o reembolso do Vapt? A leitura que já existe (lib/magalu-financeiro-leitura) vai
   PEDIDO a pedido, pela data da compra. A API tem outra consulta, a de Transações, pela data em que o lançamento foi CRIADO: é ali que apareceria um crédito
   que chega dias depois ou que não é de pedido nenhum.
     GET https://api.magalu.com/seller/v1/financial-analysis/transactions?created_at__gte=&created_at__lte=   (as duas datas, até 15 dias)

   Só leitura, nada é guardado. A página do Magalu não diz os campos da resposta: `campos` devolve os NOMES do que veio, nunca o valor do que não se conhece.
   Do lançamento saem os dois dias (criado e ocorrido), as categorias, o tipo, o valor, a descrição (sem número comprido: documento, telefone) e o número do pedido. Nada do comprador.
   26/12, a 1ª leitura de verdade: o Magalu não manda o número do pedido nestes lançamentos, só um código interno dele (`order_id`). Ele e o do lote são compridos e não
   servem pra mais nada: saem como números da ordem em que aparecem (`grupo` 1, 2… = a mesma venda; `lote` idem), que só valem dentro da mesma consulta.
   `situacao` é a do manual do Magalu: ready (pronto), payment_requested (pagamento pedido), concluded (concluído).
   Resposta pela metade não vira total: qualquer página que falhe derruba a consulta, com o motivo.

     ler({ empresa, de, ate, token, fetch }) → { ok, lancamentos: [{ criado_em, ocorreu_em, categoria, sub, tipo, valor, descricao, pedido, situacao, lote, grupo }], resumo, campos } | { ok: false, erro }
   ───────────────────────────────────────────────────────────────────────────── */
const { valorDe } = require('./magalu-financeiro-leitura');
const URL_API = 'https://api.magalu.com/seller/v1/financial-analysis/transactions', MAX_DIAS = 15, POR_PAGINA = 50, MAX_PAGINAS = 40, PRAZO_MS = 20000, DIA_MS = 86400000;
const cent = (v) => Math.round(v * 100) / 100, texto = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const semNumero = (v) => { const t = texto(v); return t ? t.replace(/\S+@\S+/g, '…').replace(/\d[\d.\-/ ]{6,}\d/g, '…').slice(0, 90) : null; };
const diaDe = (v) => { const t = Date.parse(String(v || '')); return Number.isNaN(t) ? null : new Date(t - 3 * 3600000).toISOString().slice(0, 10); };   /* o dia de Brasília */
const codigoDe = (...l) => { for (const v of l) { const c = String(v == null ? '' : v).replace(/^LU-/i, ''); if (/^\d{10,25}$/.test(c)) return c; } return null; };

const SITUACAO = /^[a-z_]{2,30}$/i;
function lancamentoDe(t, pai, nums) {
  const x = t.extras || {}, o = t.order && typeof t.order === 'object' ? t.order : {}, p = pai || {};
  /* (Codex #2010) as duas datas: a procura é pela criação, e o que o Magalu lança dias depois tem a ocorrência lá atrás */
  return { criado_em: diaDe(t.created_at), ocorreu_em: diaDe(t.transaction_at), categoria: texto(t.category), sub: texto(t.subcategory), tipo: texto(t.type),
    valor: t.value == null || !isFinite(Number(t.value)) ? null : cent(valorDe(t)), descricao: semNumero(t.description),
    pedido: codigoDe(x.order_code, t.order_code, o.code, (p.extras || {}).order_code, p.order_code, p.external_id),
    situacao: SITUACAO.test(String(t.status || '')) ? t.status : null, lote: nums.lote(t.batch_id), grupo: nums.grupo(t.order_id == null ? p.order_id : t.order_id) };
}
/* o código comprido → 1, 2, 3… na ordem em que aparece; o que não veio é null, e nunca se junta com outro que também não veio */
const numerador = () => { const m = new Map(); return (v) => { if (v == null || v === '') return null; const k = String(v); if (!m.has(k)) m.set(k, m.size + 1); return m.get(k); }; };
/* por categoria e tipo; valor que não veio é contado à parte (não vira zero) */
function resumir(l) {
  const m = new Map();
  for (const x of l) {
    const k = [x.categoria, x.sub, x.tipo].join('|'), r = m.get(k) || { categoria: x.categoria, sub: x.sub, tipo: x.tipo, lancamentos: 0, valor: 0, sem_pedido: 0 };
    r.lancamentos++; if (x.valor == null) r.sem_valor = (r.sem_valor || 0) + 1; else r.valor = cent(r.valor + x.valor); if (!x.pedido) r.sem_pedido++; m.set(k, r);
  }
  return [...m.values()].sort((a, b) => b.lancamentos - a.lancamentos);
}

async function ler({ empresa, de, ate, token, fetch: busca }) {
  const nao = (erro) => ({ ok: false, erro }), ini = Date.parse(de + 'T03:00:00Z'), fim = Date.parse(ate + 'T03:00:00Z') + DIA_MS;   /* 0h de Brasília até a 0h do dia seguinte */
  if (!(fim > ini)) return nao('`ate` vem antes de `de`');
  if (fim - ini > MAX_DIAS * DIA_MS) return nao('o Magalu entrega os lançamentos de até ' + MAX_DIAS + ' dias por vez — peça em partes');
  let tok; try { tok = await token(empresa); } catch (e) { return nao('o acesso ao Magalu desta empresa não está disponível'); }   /* o erro do login não sai daqui */
  const janela = 'created_at__gte=' + encodeURIComponent(new Date(ini).toISOString()) + '&created_at__lte=' + encodeURIComponent(new Date(fim - 1).toISOString());
  const l = [], campos = new Set(), vistos = new Set(), nums = { lote: numerador(), grupo: numerador() };
  for (let i = 0; ; i++) {
    if (i >= MAX_PAGINAS) return nao('passou de ' + MAX_PAGINAS * POR_PAGINA + ' lançamentos — peça menos dias');
    const onde = ' (página ' + (i + 1) + ')'; let r, j;
    try { r = await busca(URL_API + '?' + janela + '&_limit=' + POR_PAGINA + '&_offset=' + i * POR_PAGINA, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' }, signal: AbortSignal.timeout(PRAZO_MS) }); }
    catch (e) { return nao('o Magalu não respondeu' + onde); }
    if (r.status !== 200) return nao('o Magalu respondeu HTTP ' + r.status + onde + (r.status === 401 || r.status === 403 ? ': o nosso acesso não tem permissão pra esta consulta' : ''));
    try { j = await r.json(); } catch (e) { return nao('o Magalu respondeu algo que não dá pra ler' + onde); }
    const pg = Array.isArray(j) ? j : [j && j.results, j && j.data].find(Array.isArray); if (!pg) return nao('o Magalu respondeu sem a lista de lançamentos' + onde);
    for (const x of pg) {
      if (!x || typeof x !== 'object') return nao('o Magalu mandou um lançamento que não dá pra ler' + onde);
      const dentro = x.transactions == null ? null : x.transactions;   /* se vier por pedido, abre; um que não dá pra ler lá dentro derruba igual (Codex #2010) */
      if (dentro && (!Array.isArray(dentro) || dentro.some((t) => !t || typeof t !== 'object'))) return nao('o Magalu mandou um lançamento que não dá pra ler' + onde);
      for (const t of dentro || [x]) {
        for (const k of Object.keys(t)) campos.add(k); for (const k of Object.keys(t.extras || {})) campos.add('extras.' + k);
        if (t.id != null) { const id = String(t.id); if (vistos.has(id)) continue; vistos.add(id); }   /* entrou lançamento novo no meio da leitura: a página anda e repete */
        l.push(lancamentoDe(t, dentro ? x : null, nums));
      }
    }
    if (pg.length < POR_PAGINA) break;
  }
  l.sort((a, b) => String(a.criado_em || a.ocorreu_em).localeCompare(String(b.criado_em || b.ocorreu_em)));
  return { ok: true, lancamentos: l, resumo: resumir(l), campos: [...campos].sort() };
}
module.exports = { ler, resumir, MAX_DIAS };
