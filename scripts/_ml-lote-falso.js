'use strict';
/* 27/12/2026 — o Mercado Livre de mentira na API nova do lote (lib/ml-lote-notas), pros testes que montam o zip com as pastas de sempre: cada pedido (POST /archives)
   recebe só o que o filtro dele pede. O corpo do pedido é conferido contra o schema do manual (invoice-bra, versão 2): campo que o ML não aceita derruba o teste.
     lote(zip, url, opções) → a resposta, ou null se o endereço não é do lote */
const assert = require('assert'), AdmZip = require('adm-zip');
const TIPOS = ['sale', 'symbolic_inbound_return', 'mutual_return', 'sale_return', 'sale_devolution', 'devolution', 'removal', 'symbolic_removal', 'inbound_return', 'inbound_devolution', 'inbound', 'symbolic_inbound', 'mutual'];
const pedidos = new Map(); let n = 0;
const R = (st, o, h) => ({ status: st, headers: { get: (k) => (h && h[k]) || null }, text: async () => (Buffer.isBuffer(o) ? o.toString() : JSON.stringify(o)), buffer: async () => (Buffer.isBuffer(o) ? o : Buffer.from(JSON.stringify(o))) });
function conferePedido(p) {
  assert.deepStrictEqual(Object.keys(p).sort(), ['body', 'process_name', 'process_version']); assert.deepStrictEqual([p.process_name, p.process_version], ['invoice-bra', 2]);
  const b = p.body; for (const k of ['site', 'start', 'end', 'type_of_receipt', 'file_types']) assert.ok(k in b, 'falta ' + k); for (const k of Object.keys(b)) assert.ok(['site', 'start', 'end', 'type_of_receipt', 'file_types', 'status', 'fiscal_data_transaction_type'].includes(k), 'o ML não aceita ' + k);
  assert.deepStrictEqual([b.site, b.type_of_receipt, b.file_types], ['MLB', ['NFE'], ['xml']]); for (const k of ['start', 'end']) assert.ok(/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(b[k]), k + ': ' + b[k]);
  assert.ok(Date.parse(b.end) >= Date.parse(b.start) && Date.parse(b.end) - Date.parse(b.start) < 31 * 864e5, 'o intervalo é de até 31 dias'); for (const t of b.fiscal_data_transaction_type || []) assert.ok(TIPOS.includes(t), t); assert.ok(b.status.length === 1 && ['authorized', 'canceled'].includes(b.status[0]));
}
/* o que o filtro pede, das pastas antigas */
function parte(zip, b) {
  const s = new AdmZip(); let tem = 0;
  for (const e of zip.getEntries()) { const canc = /(^|\/)Canceladas\//i.test(e.entryName), fora = /simb[oó]lic|transfer[eê]ncia|retiro/i.test(e.entryName); if (b.status[0] === 'canceled' ? canc : !canc && (!b.fiscal_data_transaction_type || fora)) { s.addFile(e.entryName, e.getData()); tem++; } }
  return tem ? s.toBuffer() : null;
}
function lote(zip, url, op) {
  const u = new URL(url), m = u.pathname.match(/^\/archives(?:\/([^/]+)(\/download)?)?$/); if (!m || u.host !== 'api.mercadolibre.com') return null;
  if (!m[1]) { assert.strictEqual(op && op.method, 'POST'); assert.strictEqual(op.headers['Content-Type'], 'application/json'); const p = JSON.parse(op.body); conferePedido(p); const id = 'arquivo-' + (++n); pedidos.set(id, p.body); return R(201, { archive_id: id, status: 'PROCESSING' }); }
  assert.deepStrictEqual([u.searchParams.get('process_name'), u.searchParams.get('version')], ['invoice-bra', '2']); const b = pedidos.get(m[1]); if (!b) return R(404, { error: 'archive_not_found', status: 404 });
  const buf = parte(zip, b); if (m[2]) { assert.strictEqual(u.searchParams.get('zip_id'), '77'); return R(200, buf); }
  return R(200, buf ? { archive_id: m[1], status: 'READY', zip_ids: [77] } : { archive_id: m[1], status: 'EMPTY' });
}
module.exports = { lote, R, conferePedido, TIPOS };
