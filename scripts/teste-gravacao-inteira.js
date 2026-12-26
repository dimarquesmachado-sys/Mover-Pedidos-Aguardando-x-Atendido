'use strict';
/* 26/12 — A GRAVAÇÃO INTEIRA (revisão geral). Escrever direto por cima do arquivo o esvazia antes: uma queda ou um deploy no meio deixava o token, a lista ou a
   etiqueta pela metade. E a lista ilegível, lida como vazia, era gravada de volta por cima da boa.
   A. nenhum arquivo do serviço escreve direto no destino: ou lib/escrita-atomica, ou um temporário trocado no fim (as exceções estão ditas aqui);
   B. as respostas rápidas e os frágeis: com o arquivo ilegível, nada é gravado e a tela recebe o motivo; com o disco falhando no meio, o de antes fica inteiro. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const raiz = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gravacao-'));

/* ═══ A ═══ (arquivo → por que pode; `tira` quando a pendência for resolvida) */
const PODE = {
  'lib/backup-cifra.js': 'a cópia nasce numa pasta temporária',
  'lib/backup-fotos.js': 'a pasta temporária do pacote', 'girassol/stagingImport.js': 'sonda manual', 'index.js': 'o cache do TikTok, refeito a cada rodada',
  'lib/checkout/backfill-motor.js': 'o checkpoint do histórico, refeito', 'lib/checkout/backfill-resgate.js': 'o checkpoint do histórico, refeito', 'lib/checkout/rotas-lote.js': 'idem', 'lib/checkout/diagnostico-empresa.js': 'idem',
  'lib/checkout/rotas-comuns.js': 'o PDF da nota e da etiqueta, baixado de novo se faltar',
};
const achados = {};
(function andar(d) {
  for (const x of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', '.git', 'scripts', 'test', 'docs', 'public', 'toolbox-extensao'].includes(x.name)) continue;
    const f = path.join(d, x.name); if (x.isDirectory()) { andar(f); continue; } if (!/\.js$/.test(x.name)) continue;
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { for (const m of l.matchAll(/(?<!`)\b(?:fs\w*|_fs|require\('fs'\))\.writeFileSync\(([^,]+),/g)) if (!/tmp/i.test(m[1]) && m[1].trim() !== 't') (achados[path.relative(raiz, f)] = achados[path.relative(raiz, f)] || []).push((i + 1) + ': ' + m[1]); });
  }
})(raiz);
assert.deepStrictEqual(Object.keys(achados).filter((f) => !PODE[f]).map((f) => f + ' ' + achados[f].join(' | ')), [], 'escrita direta no destino: use lib/escrita-atomica');
assert.deepStrictEqual(Object.keys(PODE).filter((f) => !achados[f]), [], 'exceção que não existe mais: tire da lista');

/* ═══ B ═══ */
process.env.RESPOSTAS_DATA_DIR = path.join(tmp, 'resp'); process.env.RESPOSTAS_USUARIOS = 'Diego:s'; process.env.FRAGIL_DATA_DIR = path.join(tmp, 'fragil');
fs.mkdirSync(process.env.RESPOSTAS_DATA_DIR); fs.mkdirSync(process.env.FRAGIL_DATA_DIR);
(async () => {
  let corpo = {}; const rota = require('../respostas-rapidas').routes(async () => corpo);
  const pedir = async (method, p, b, tok) => { corpo = b || {}; const r = { st: 0, b: '' }; const res = { setHeader() {}, writeHead(c) { r.st = c; }, end(x) { r.b = String(x || ''); } }; await rota({ method, headers: tok ? { 'x-session-token': tok } : {}, socket: {} }, res, new URL('http://h' + p)); try { r.j = JSON.parse(r.b); } catch (e) { r.j = null; } return r; };
  const tok = (await pedir('POST', '/respostas-rapidas/api/login', { usuario: 'Diego', senha: 's' })).j.token; assert.ok(tok);
  const nova = { loja: 'GIRASSOL', categoria: 'mensagens', titulo: 'Oi', texto: 'olá' }; let r;
  r = await pedir('POST', '/respostas-rapidas/api/admin/criar', nova, tok);
  assert.strictEqual(r.st, 200, r.b); const id = r.j.resposta.id, ARQ = path.join(process.env.RESPOSTAS_DATA_DIR, fs.readdirSync(process.env.RESPOSTAS_DATA_DIR).find((x) => /\.json$/.test(x))), boa = fs.readFileSync(ARQ, 'utf8'); assert.ok(/olá/.test(boa));
  /* o disco cai no meio da escrita: o de antes fica inteiro, e a tela sabe */
  const escreve = fs.writeSync; fs.writeSync = (fd, b, o) => { if (o > 0) throw new Error('ENOSPC'); return escreve(fd, b, 0, 5); };
  const direta = fs.writeFileSync; fs.writeFileSync = (f, c) => { direta(f, String(c).slice(0, 5)); throw new Error('ENOSPC'); };
  try { r = await pedir('PUT', '/respostas-rapidas/api/admin/editar/' + id, { texto: 'mudou' }, tok); } finally { fs.writeSync = escreve; fs.writeFileSync = direta; }
  assert.ok(r.st === 500 && /nada foi salvo/.test(r.b), r.st + r.b); assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), boa); assert.deepStrictEqual(fs.readdirSync(process.env.RESPOSTAS_DATA_DIR).filter((x) => /tmp/.test(x)), []);
  /* o arquivo ilegível não é trocado pela lista vazia */
  for (const ruim of [boa.slice(0, -9), 'null', '[]']) { fs.writeFileSync(ARQ, ruim); r = await pedir('POST', '/respostas-rapidas/api/admin/criar', nova, tok); assert.ok(r.st === 500, ruim + r.b); assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), ruim); }

  const F = require('../fragil/data'); F.salvarDados({ config: {}, skus: { VASO: { x: 1 } } }, 'Diego', 'good');
  const FA = path.join(process.env.FRAGIL_DATA_DIR, fs.readdirSync(process.env.FRAGIL_DATA_DIR).find((x) => /good/.test(x))); assert.ok(/VASO/.test(fs.readFileSync(FA, 'utf8')));
  fs.writeFileSync(FA, '{"skus":{"VASO"'); assert.throws(() => F.salvarDados(F.lerDados('good'), 'Diego', 'good'), /ilegível/); assert.strictEqual(fs.readFileSync(FA, 'utf8'), '{"skus":{"VASO"');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('ok — nenhum arquivo do serviço é escrito por cima, e a lista ilegível nunca é trocada pela vazia'); process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
