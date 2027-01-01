/* 01/01/2027 — A HORA QUE A TOOLBOX MOSTRA É A DE SÃO PAULO, NÃO A DO COMPUTADOR (2.1.73). O dono: "A hora mostrada na Toolbox usa o fuso do computador. Trocar pra hora de São Paulo".
   Roda com o computador em Xangai e confere as telas de produção. E a regra pra toda a Toolbox: data formatada sem `timeZone`, ou montada com getHours/getMinutes, não entra.
   Marcador estável [TOOLBOX-HORA-SP]. */
process.env.TZ = 'Asia/Shanghai';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const D = path.join(__dirname, '..', 'toolbox-extensao'), ler = (n) => fs.readFileSync(path.join(D, n), 'utf8'), T = (t) => '[TOOLBOX-HORA-SP] ' + t;
const Q = '2027-01-01T01:05:00.000Z';   /* 31/12 22:05 em São Paulo; 01/01 09:05 em Xangai */
assert.strictEqual(new Date(Q).getHours(), 9, T('o computador do teste está em Xangai'));
const abrir = (nome, resto) => { const nos = {}, no = (id) => nos[id] || (nos[id] = { value: '', textContent: '', innerHTML: '', addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} }, style: {}, dataset: {}, appendChild() {} });
  const c = vm.createContext({ console, setTimeout() {}, document: { getElementById: no, querySelector: no, querySelectorAll: () => [], addEventListener() {}, createElement: () => no('x' + Math.random()) }, chrome: { storage: { local: { get() {}, set() {} }, onChanged: { addListener() {} } }, runtime: { sendMessage() {}, onMessage: { addListener() {} } } } });
  vm.runInContext(ler(nome) + '\n;' + resto, c); return { c, nos }; };
/* a coleta */
{ const a = abrir('coleta.js', ''); a.c.chrome.storage.local.get = (_, f) => f({ tb_empresa: 'girassol', coleta_status: { ok: true, quando: Q, msg: 'foi' } }); vm.runInContext('mostrar()', a.c); assert.ok(/✅ 31\/12\/2026, 22:05:00 — foi/.test(a.nos.status.textContent), T(a.nos.status.textContent)); }
/* as etiquetas do Madeira Madeira */
{ const a = abrir('mm.js', `mostrarStatus({ etapa: 'sync', ok: true, quando: '${Q}', lidos: 1, prontos: 1 })`); assert.ok(a.nos.status.textContent.includes('31/12/2026, 22:05:00'), T(a.nos.status.textContent)); }
/* as opções do Alerta Frágil */
{ const a = abrir('options.js', `atualizarResumo({}, '${Q}', '')`), h = Object.values(a.nos).map((n) => n.innerHTML).join(' '); assert.ok(h.includes('31/12/2026, 22:05:00'), T(h)); }
/* o aviso da NF da Magalu: a linha de produção */
{ const l = ler('ct-nf.js').split('\n').find((x) => /const quando = referencia\./.test(x)); assert.ok(l, T('a linha do aviso da Magalu')); assert.strictEqual(new Function('referencia', l + '\nreturn quando;')(new Date(Q)), '31/12/2026, 22:05:00'); }
/* Anunciar no Mercado Livre: o "salvo em" e o "conferido em"; meia-noite é 00, e o que não é data não vira data */
{ const l = ler('ct-esteira-ml-novo.js').split('\n').find((x) => /^ {2}function quandoFoi\(/.test(x)), f = new Function(l + '\nreturn quandoFoi;')(); assert.deepStrictEqual([f(Q), f('2027-01-01T03:07:00Z'), f(''), f('x'), f(null)], ['31/12 22:05', '01/01 00:07', '', '', '']); }
/* a regra: nenhum arquivo da Toolbox mostra hora pelo relógio do computador */
const ruins = [];
for (const n of fs.readdirSync(D).filter((x) => /\.(js|html)$/.test(x))) ler(n).split('\n').forEach((l, i) => {
  if (/\.get(Hours|Minutes)\(|toLocaleTimeString\(|toLocaleDateString\(|new Date\([^;]*?\)\.toLocaleString\(|DateTimeFormat\(|referencia\.toLocaleString\(/.test(l) && !/timeZone: ?['"]America\/Sao_Paulo['"]/.test(l)) ruins.push(n + ':' + (i + 1)); });
assert.deepStrictEqual(ruins, [], T('hora pelo relógio do computador'));
console.log('[TOOLBOX-HORA-SP] ok — com o computador em Xangai, a Toolbox mostra a hora de São Paulo'); process.exit(0);
