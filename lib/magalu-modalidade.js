'use strict';
/* lib/magalu-modalidade.js — A MODALIDADE DA ENTREGA NOS PEDIDOS DO MAGALU (25/12/2026).

   O frete previsto conta tudo como Agência, e a modalidade muda tudo: numa luminária de tabela R$ 50,90, a Agência cobra 50,90, o Full 12,73 e o Vapt
   nada (o dono, 25/12: "O que falta no previsto: a MODALIDADE DE ENTREGA … Ver se o pedido na API do Magalu (deliveries) diz a modalidade"). A
   documentação do Magalu não mostra os campos da entrega, então a sonda olha os pedidos de verdade e conta os valores que aparecem nos
   campos com cara de transporte.

   NENHUM DADO DE COMPRADOR SAI: só passam os campos da lista abaixo, nunca o que está dentro de destinatário, endereço, contato ou documento, e
   nunca um texto livre comprido, um UUID, um e-mail ou um número com cara de documento ou telefone.

   26/12: a leitura dos pedidos (`ler`) saiu da rota pra cá, porque o conector de leitura também a usa: o dono não precisa mais abrir link com a chave no
   endereço (o pedido dele de 23/12: "daria pra alguém pegar na URL histórico algo assim?"). Só leitura, com teto de páginas.
     ler({ empresa, dias, token, fetch }) → { ok, dias, aviso, pedidos, entregas, campos, valores, exemplos } | { ok: false, sem_acesso: true, erro } */
const PODE = /provider|carrier|method|modal|type|service|fulfil|logist|agenc|warehouse/i;
const NUNCA = /recipient|address|customer|receiver|buyer|person|contact|phone|mail|document|cpf|cnpj|name_?full|zip|street|city|district|complement|reference|note|instruction|tracking|url|label|invoice|item|return|event|payment/i;
const PESSOAL = /@|https?:|^[0-9a-f]{8}-[0-9a-f]{4}-/i;
/* (Codex #1947) telefone, CPF, CNPJ e CEP vêm escritos de muitos jeitos ("(11) 98765-4321"): sem a pontuação, 8 algarismos seguidos já é número de alguém */
const temNumeroDeAlguem = (s) => /\d{8}/.test(s.replace(/[\s().,/+_-]/g, ''));

const valorOk = (v) => (typeof v === 'boolean' || (typeof v === 'number' && Math.abs(v) < 1e6) || (typeof v === 'string' && v.trim() !== '' && v.length <= 60 && !PESSOAL.test(v) && !temNumeroDeAlguem(v)));

/* os campos de transporte de um objeto → { 'shipping.provider.name': ['Magalu Entregas'] } — uma lista, porque um campo dentro de lista tem vários valores
   (Codex #1947) — e, em `campos`, o nome de todos (sem valor) */
function camposDe(o, prefixo, saida, campos, fundo) {
  if (!o || typeof o !== 'object' || fundo > 5) return;
  for (const [k, v] of Object.entries(o)) {
    if (Array.isArray(o) ? false : NUNCA.test(k)) { campos.add(prefixo + k + ' (não mostrado)'); continue; }
    const caminho = prefixo + (Array.isArray(o) ? '[]' : k);
    if (v && typeof v === 'object') { camposDe(v, caminho + '.', saida, campos, fundo + 1); continue; }
    campos.add(caminho);
    if (PODE.test(caminho) && valorOk(v)) { const x = typeof v === 'string' ? v.trim() : v, l = saida[caminho] = saida[caminho] || []; if (!l.includes(x)) l.push(x); }
  }
}

/** pedidos: a lista da API (com deliveries) → { pedidos, entregas, campos: [...], valores: { campo: { valor: quantas } }, exemplos: [{ pedido, dia, valores }] } */
function resumir(pedidos) {
  const campos = new Set(), valores = {}, exemplos = []; let entregas = 0, vistos = 0;
  for (const p of Array.isArray(pedidos) ? pedidos : []) {
    if (!p || typeof p !== 'object') continue; vistos++;
    for (const d of Array.isArray(p.deliveries) ? p.deliveries : []) {
      if (!d || typeof d !== 'object') continue; entregas++;
      const v = {}; camposDe(d, '', v, campos, 0);
      for (const [k, l] of Object.entries(v)) { valores[k] = valores[k] || {}; for (const x of l) valores[k][String(x)] = (valores[k][String(x)] || 0) + 1; v[k] = l.length === 1 ? l[0] : l; }
      const codigo = String(p.code || '').replace(/^LU-/i, '');
      exemplos.push({ pedido: /^\d{6,20}$/.test(codigo) ? codigo : null, dia: /^\d{4}-\d{2}-\d{2}/.test(String(p.purchased_at || '')) ? String(p.purchased_at).slice(0, 10) : null, valores: v });
    }
  }
  return { pedidos: vistos, entregas, campos: Array.from(campos).sort(), valores, exemplos };
}

const PAGINAS = 6, POR_PAGINA = 50, PRAZO_MS = 20000, DIAS_PADRAO = 40, DIAS_MAX = 120;
async function ler({ empresa, dias, token, fetch: busca }) {
  const n = Math.min(DIAS_MAX, Math.max(1, Math.round(Number(dias)) || DIAS_PADRAO)), lista = []; let tok, parou = null;
  try { tok = await token(empresa); } catch (e) { return { ok: false, sem_acesso: true, erro: 'o acesso ao Magalu desta empresa não está disponível' }; }   /* o erro do login não sai daqui */
  const desde = new Date(Date.now() - n * 86400000).toISOString();
  for (let i = 0; i < PAGINAS; i++) {
    let r = null, d = null;
    try { r = await busca('https://api.magalu.com/seller/v1/orders?_limit=' + POR_PAGINA + '&_offset=' + (i * POR_PAGINA) + '&purchased_at__gte=' + encodeURIComponent(desde), { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' }, signal: AbortSignal.timeout(PRAZO_MS) }); d = r.ok ? await r.json() : null; }
    catch (e) { parou = 'o Magalu não respondeu na página ' + (i + 1); break; }
    if (!r.ok) { parou = 'o Magalu respondeu HTTP ' + r.status + ' na página ' + (i + 1); break; }
    /* (Codex #1947) HTTP 200 sem a lista não é "nenhum pedido" */
    const pg = Array.isArray(d) ? d : [d && d.results, d && d.data, d && d.orders].find(Array.isArray);
    if (!pg) { parou = 'o Magalu respondeu sem a lista de pedidos na página ' + (i + 1); break; }
    lista.push(...pg); if (pg.length < POR_PAGINA) break;
    if (i === PAGINAS - 1) parou = 'parei em ' + lista.length + ' pedidos (pode haver mais no período)';
  }
  const s = resumir(lista);
  return Object.assign({ ok: s.pedidos > 0 || !parou, dias: n, aviso: parou }, s);
}

module.exports = { resumir, ler, DIAS_MAX };
