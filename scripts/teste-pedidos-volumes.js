'use strict';
/* scripts/teste-pedidos-volumes.js — 22/12/2026 — as caixas de cada pedido (lib/pedidos-volumes) e a rota dos serviços irmãos
   (lib/pedidos-volumes-servico), o código de produção. Roda com: node scripts/teste-pedidos-volumes.js */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const VOL = require('../lib/produto-volumes');
const PED = require('../lib/pedidos-volumes');
const S = require('../lib/pedidos-volumes-servico');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ped-vol-'));
const T0 = Date.parse('2026-12-22T12:00:00Z');
VOL.marcar(dir, 'GH1T', 2, 'Diego', T0);
VOL.marcar(dir, 'TRIO', 3, 'Diego', T0);

/* ── a conta das caixas ── */
assert.strictEqual(PED.caixasDosItens(dir, [{ sku: 'CABO', qtd: 5 }]), 0, 'só produto de 1 volume: nenhuma caixa a mais');
assert.strictEqual(PED.caixasDosItens(dir, [{ sku: 'gh1t', qtd: 1 }]), 2, '1 GH1T = 2 caixas (o SKU sem diferença de maiúscula)');
assert.strictEqual(PED.caixasDosItens(dir, [{ sku: 'GH1T', qtd: 2 }, { sku: 'CABO', qtd: 3 }, { sku: 'TRIO', qtd: 1 }]), 7, '2 GH1T (4) + 1 TRIO (3) = 7; o de 1 volume não soma');
assert.strictEqual(PED.caixasDosItens(dir, [{ sku: 'KIT-X', qtd: 2, tipo: 'kit', componentes: [{ sku: 'GH1T', qtd: 2 }, { sku: 'CABO', qtd: 4 }] }]), 4, 'o kit conta pelos componentes (a qtd já vem × a do kit)');
assert.strictEqual(PED.caixasDosItens(dir, [{ sku: 'GH1T', qtd: 0 }, { sku: 'GH1T', qtd: 'x' }, null, { sku: '', qtd: 3 }]), 0, 'quantidade inválida / item torto: não soma');
assert.strictEqual(PED.caixasDosItens(dir, null), 0, 'sem itens: 0');

/* ── o registro ── */
let r = PED.registrarDoPedido(dir, { id: 111, numero: 5001, itens: [{ sku: 'GH1T', qtd: 1 }] }, T0);
assert.deepStrictEqual(r, { ok: true, mudou: true, caixas: 2 });
assert.deepStrictEqual(PED.ler(dir), { ok: true, pedidos: { 111: { caixas: 2, numero: '5001', em: T0 } } });
const antes = fs.statSync(PED.arquivo(dir)).mtimeMs;
r = PED.registrarDoPedido(dir, { id: 111, numero: 5001, itens: [{ sku: 'GH1T', qtd: 1 }] }, T0 + 1000);
assert.deepStrictEqual([r.mudou, fs.statSync(PED.arquivo(dir)).mtimeMs], [false, antes], 'igual: não regrava');
r = PED.registrarDoPedido(dir, { id: 222, numero: 5002, itens: [{ sku: 'CABO', qtd: 1 }] }, T0);
assert.deepStrictEqual([r.mudou, r.caixas, Object.keys(PED.ler(dir).pedidos)], [false, 0, ['111']], 'o pedido sem produto de 2+ volumes não entra');
r = PED.registrarDoPedido(dir, { id: 111, numero: 5001, itens: [{ sku: 'CABO', qtd: 1 }] }, T0 + 2000);
assert.deepStrictEqual([r.mudou, r.caixas, PED.ler(dir).pedidos], [true, 0, {}], 'o pedido que deixou de ter (o item mudou): sai');
assert.strictEqual(PED.registrarDoPedido(dir, { id: 'abc', itens: [] }, T0).ok, false, 'pedido sem id numérico: recusa');
/* a anotação velha sai na gravação seguinte */
PED.registrarDoPedido(dir, { id: 1, itens: [{ sku: 'GH1T', qtd: 1 }] }, T0);
PED.registrarDoPedido(dir, { id: 2, itens: [{ sku: 'GH1T', qtd: 1 }] }, T0 + PED.VALIDADE_MS + 1000);
assert.deepStrictEqual(Object.keys(PED.ler(dir).pedidos), ['2'], 'mais de 60 dias: sai');
/* "não sei": o registro dos volumes dos produtos ilegível — o anotado fica como estava */
const volOk = fs.readFileSync(VOL.arquivo(dir), 'utf8');
fs.writeFileSync(VOL.arquivo(dir), '{');
assert.strictEqual(PED.caixasDosItens(dir, [{ sku: 'GH1T', qtd: 1 }]), null, 'os volumes dos produtos ilegíveis: não sei (null), nunca 0');
r = PED.registrarDoPedido(dir, { id: 2, itens: [{ sku: 'CABO', qtd: 1 }] }, T0);
assert.deepStrictEqual([r.nao_sei, Object.keys(PED.ler(dir).pedidos)], [true, ['2']], 'sem saber, não mexe no que estava anotado');
fs.writeFileSync(VOL.arquivo(dir), volOk);
/* o arquivo das caixas ilegível não é sobrescrito */
const pedOk = fs.readFileSync(PED.arquivo(dir), 'utf8');
for (const ruim of ['{', '[]', '{"pedidos":{"x":{"caixas":2}}}', '{"pedidos":{"5":{"caixas":1}}}']) {
  fs.writeFileSync(PED.arquivo(dir), ruim);
  assert.strictEqual(PED.ler(dir).ok, false, 'ilegível/inválido: ' + ruim);
  r = PED.registrarDoPedido(dir, { id: 9, itens: [{ sku: 'GH1T', qtd: 1 }] }, T0);
  assert.deepStrictEqual([r.ok, fs.readFileSync(PED.arquivo(dir), 'utf8')], [false, ruim], 'o ilegível não é sobrescrito');
}
fs.writeFileSync(PED.arquivo(dir), pedOk);

/* ── a rota dos serviços irmãos ── */
const deps = { contaCanonica: (c) => ({ girassol: 'girassol', gira: 'girassol', good: 'good' }[String(c || '').toLowerCase()] || null), pastaDe: (id) => (id === 'girassol' ? dir : path.join(dir, 'vazia-' + id)) };
const pedir = (url, headers, metodo) => { const res = {}; const tratou = S.tratar({ method: metodo || 'GET', headers: headers || {} }, res, new URL('http://h' + url), (x, st, o) => { x.st = st; x.o = o; }, deps); return Object.assign(res, { tratou }); };
const CHAVE = 'chave-dos-servicos-de-teste-0123456789', H = { 'x-ritmo-key': CHAVE }, U = (c) => '/servico/pedidos-volumes?conta=' + c;
delete process.env.BLING_RITMO_KEY;
assert.strictEqual(pedir('/outra/rota', H).tratou, false, 'outro caminho: não é desta peça');
assert.strictEqual(pedir(U('girassol'), H).st, 503, 'sem a chave configurada no serviço: desligada (503)');
process.env.BLING_RITMO_KEY = CHAVE; process.env.ADMIN_KEY = 'a-chave-de-admin-de-teste-0123456789';
r = pedir(U('gira'), H);
assert.deepStrictEqual([r.st, r.o], [200, { ok: true, conta: 'girassol', pedidos: { 2: 2 } }], 'os pedidos e as caixas de cada um (o apelido da conta vale)');
assert.strictEqual(pedir(U('girassol'), {}).st, 404, 'sem a chave: 404, como o porteiro');
assert.strictEqual(pedir(U('girassol'), { 'x-ritmo-key': 'errada' }).st, 404, 'chave errada: 404');
assert.strictEqual(pedir(U('girassol'), { 'x-admin-key': process.env.ADMIN_KEY }).st, 404, 'a ADMIN_KEY não abre esta rota');
assert.strictEqual(pedir(U('girassol') + '&k=' + CHAVE, H).st, 400, 'credencial na URL não é aceita');
assert.strictEqual(pedir(U('girassol'), H, 'POST').st, 405, 'só GET');
assert.strictEqual(pedir(U('marte'), H).st, 400, 'conta desconhecida');
r = pedir(U('good'), H);
assert.deepStrictEqual([r.st, r.o.pedidos], [200, {}], 'a conta sem registro ainda: nenhum — e os da Girassol não vazam pra GOOD');
fs.writeFileSync(PED.arquivo(dir), '{');
r = pedir(U('girassol'), H);
assert.deepStrictEqual([r.st, r.o.ok, r.o.nao_sei, r.o.pedidos], [409, false, true, undefined], 'o registro ilegível: "não sei" (409), nunca "nenhum pedido"');
for (const x of [r, pedir(U('girassol'), {})]) assert.ok(JSON.stringify(x.o).indexOf(CHAVE) === -1 && JSON.stringify(x.o).indexOf(process.env.ADMIN_KEY) === -1, 'nenhuma resposta leva chave');
/* a montagem de verdade */
const real = {}; S.tratar({ method: 'GET', headers: H }, real, new URL('http://h' + U('girassol')), (x, st, o) => { x.st = st; x.o = o; });
assert.ok(real.st === 200 || real.st === 409, 'com o contrato e a pasta de verdade da Girassol a rota responde: ' + real.st);
const idx = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
assert.ok(idx.includes("if (path === '/servico/pedidos-volumes') {") && idx.includes("require('./lib/pedidos-volumes-servico').tratar(req, res, urlObj, json)"), 'o index.js monta a rota');
const ciclo = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'ciclo-empresa.js'), 'utf8');
assert.ok(ciclo.includes("require('../pedidos-volumes').registrarDoPedido(CACHE_DIR, { id, numero: ped.numero, itens });"), 'o ciclo anota as caixas ao guardar o pedido');
fs.rmSync(dir, { recursive: true, force: true });
console.log('ok — 📦 as caixas de cada pedido: unidades × volumes dos produtos de 2+ (o kit pelos componentes); "não sei" não mexe; e a rota dos serviços irmãos só com a chave dedicada no header');
