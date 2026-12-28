'use strict';
/* 26/12/2026 — O PACOTE DE NOTAS DO MAGALU FULL: as fichas A087 e A088 da auditoria do Codex, com a rotina e as rotas de produção (magalu-oauth) e só o Magalu de
   mentira (o `fetch`).
     A087  o ZIP quebrado virava o arquivo mais novo, e a rodada contava como boa;
     A088  duas rodadas no mesmo minuto usavam o mesmo nome: o recibo do lote que a Toolbox levou marcava como importada a nota que só estava no segundo. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { Readable } = require('stream'), AdmZip = require('adm-zip');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-nf-lote-')); process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
Object.assign(process.env, { MAGALU_NF_DIR: dir, MAGALU_DATA_DIR: path.join(dir, 'dados'), ADMIN_KEY: 'chave-de-teste-do-lote-0123456789', BLING_EMPRESA_GOOD: '4956030980' }); delete process.env.BLING_IMPORT_AUTO; delete process.env.MAGALU_NF_EMPRESAS;
const M = require('../magalu-oauth'), I = M._interno, P = require('../lib/magalu-nf-pacote');
let fim = false; process.on('exit', () => { if (!fim) { process.stderr.write('FALHOU: o teste não chegou ao fim\n'); process.exitCode = 1; } });
const erros = []; console.error = (...a) => erros.push(a.join(' '));

const chave = (i) => '3526121234567800019055001' + String(100000000 + i) + '1' + String(100000000 + i);
const xml = (i, tp) => '<nfeProc><NFe><infNFe Id="NFe' + chave(i) + '"><ide><tpNF>' + tp + '</tpNF></ide><x>' + 'abc'.repeat(300) + '</x></infNFe></NFe></nfeProc>';
const pacote = (notas) => { const z = new AdmZip(); for (const [nome, texto] of notas) z.addFile(nome, Buffer.from(texto)); return z.toBuffer(); };
const S = (...l) => l.map((i) => ['NfeVenda/v' + i + '.xml', xml(i, 1)]);
const cortado = (b) => b.subarray(0, b.length - 40), trocado = (b) => { const c = Buffer.from(b), p = c.indexOf('NfeVenda/v1.xml') + 60; for (let k = 0; k < 6; k++) c[p + k] ^= 255; return c; };   /* no meio do conteúdo da 1ª nota */
/* sem compressão: só a conferência do ZIP pega o byte trocado (não há o que desempacotar errado) */
const semCompressao = () => { const z = new AdmZip(); z.addFile('v1.xml', Buffer.from(xml(1, 1))); z.getEntries()[0].header.method = 0; const b = Buffer.from(z.toBuffer()); b[b.indexOf('abcabc') + 5] ^= 1; return b; };

let entregas = []; const idas = [];   /* cada download leva o próximo; o último se repete */
I._nfDeps.token = async (e) => 'tok-' + e; I._nfDeps.dormir = () => Promise.resolve();
I._nfDeps.fetch = async (url) => { if (!/zip-/.test(url)) return { status: 200, ok: true, text: async () => JSON.stringify({ signed_url: 'https://storage.exemplo/zip-x' }) };
  idas.push(1); const b = entregas.length > 1 ? entregas.shift() : entregas[0]; return { status: 200, ok: true, arrayBuffer: async () => b }; };
const rodar = async (...l) => { entregas = l; idas.length = 0; const r = await I.nfRotina('teste', ['good']); return r.resultado[0]; };
const zips = () => fs.readdirSync(dir).filter((n) => /^good-.*\.zip$/.test(n)).sort(), limpa = () => { for (const n of fs.readdirSync(dir)) fs.rmSync(path.join(dir, n), { recursive: true, force: true }); };
const envelhece = (nome, min) => { const t = new Date(Date.now() - min * 60000); fs.utimesSync(path.join(dir, nome), t, t); };
async function chamar(method, caminho, corpo) {
  const url = new URL('http://localhost' + caminho + (caminho.includes('?') ? '&' : '?') + 'k=' + process.env.ADMIN_KEY), req = Readable.from(corpo ? [Buffer.from(JSON.stringify(corpo))] : []);
  req.method = method; req.url = url.pathname + url.search; req.headers = { 'content-type': 'application/json' };
  return new Promise((ok, falha) => { const res = { statusCode: 200, setHeader() {}, writeHead(s) { this.statusCode = s; return this; }, end(c) { let j = null; try { j = JSON.parse(String(c || 'null')); } catch (e) { j = null; } ok({ status: this.statusCode, j, cru: c }); } };
    Promise.resolve(M.tratar(req, res, url)).then((t) => { if (!t) falha(new Error('a rota não tratou ' + caminho)); }, falha); });
}
const estado = async () => (await chamar('GET', '/magalu/nf-full/ext/estado?idEmpresa=4956030980')).j;
require('../ml-full').notaNoBling = async () => ({ e: 'sim' });   /* 28/12: o Bling confirma todas (a conferência tem o teste dela: teste-magalu-nf-conciliar) */
const recibo = (arquivo, tipo, empresa) => chamar('POST', '/magalu/nf-full/ext/registrar', { empresa: empresa || 'good', arquivo, tipo: tipo || 'S', resumo: {} });
const chavesDo = async (url) => new AdmZip((await chamar('GET', url)).cru).getEntries().map((e) => P.separar(pacote([[e.entryName, e.getData()]])).saida[0].chave).sort();

(async () => {
  /* ═══ a peça ═══ */
  const bom = pacote(S(1, 2).concat([['NfeRetornoSimbolico/r3.xml', xml(3, 0)], ['leiame.txt', 'oi']]));
  assert.deepStrictEqual(P.conferir(bom), { vazio: false, notas: { saida: 2, entrada: 1, indefinido: 0 } }); assert.deepStrictEqual(P.conferir(pacote([])), { vazio: true, notas: { saida: 0, entrada: 0, indefinido: 0 } });
  assert.deepStrictEqual(P.separar(bom).saida.map((x) => x.chave), [chave(1), chave(2)]);
  for (const [diz, b] of [['cortado', cortado(bom)], ['cortado no meio', bom.subarray(0, 300)], ['só o começo', Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(200)])], ['byte trocado', trocado(bom)], ['byte trocado sem compressão', semCompressao()], ['nada', Buffer.alloc(0)]]) assert.throws(() => P.conferir(b), (e) => e.quebrado === true && /veio quebrado/.test(e.message), diz + ' passou por bom');
  const usados = new Set(); for (const quer of ['good-2026-12-26-1200.zip', 'good-2026-12-26-120037.zip', 'good-2026-12-26-120038.zip']) { const n = P.nomeLivre((x) => usados.has(x), 'good', '2026-12-26', '120037'); assert.strictEqual(n, quer); assert.ok(P.NOME.test(n)); usados.add(n); }
  assert.throws(() => P.nomeLivre(() => true, 'good', '2026-12-26', '120037'), /não gravo por cima/);

  /* ═══ A087 ═══ o quebrado não vira o mais novo */
  let l = await rodar(bom); assert.ok(l.ok && l.notas.saida === 2 && l.notas.entrada === 1); const ANTES = zips()[0]; envelhece(ANTES, 600); assert.strictEqual((await estado()).arquivo, ANTES);
  for (const [diz, b] of [['cortado', cortado(bom)], ['byte trocado', trocado(bom)]]) {
    l = await rodar(b); assert.deepStrictEqual([l.ok, idas.length, zips()], [false, 2, [ANTES]], diz + ': ' + JSON.stringify(l)); assert.ok(/veio quebrado/.test(l.erro)); const e = await estado(); assert.deepStrictEqual([e.arquivo, e.novas_saida], [ANTES, 2], 'o anterior continua valendo');
  }
  l = await rodar(cortado(bom), pacote(S(1, 2, 4))); assert.ok(l.ok && l.notas.saida === 3 && idas.length === 2, 'quebrou uma vez: baixa de novo e segue'); for (const n of zips()) if (n !== ANTES) fs.unlinkSync(path.join(dir, n));
  /* o download à mão também não entrega o quebrado */
  { entregas = [cortado(bom)]; const r = await chamar('GET', '/magalu/nf-full/baixar?empresa=good&de=2026-12-01&ate=2026-12-20'); assert.ok(r.status === 502 && /veio quebrado/.test(r.j.erro), JSON.stringify(r.j)); }
  /* a rodada quebrada não renova a última verificação boa: a recuperação continua devendo a empresa */
  entregas = [cortado(bom)]; I.nfDisparar('teste', ['good']); while (I.nfRodando()) await new Promise((r) => setTimeout(r, 5)); assert.ok(!fs.existsSync(path.join(dir, '_verificado-por-empresa.json')) || !JSON.parse(fs.readFileSync(path.join(dir, '_verificado-por-empresa.json'), 'utf8')).good, 'a rodada quebrada contou como verificação boa');
  /* íntegro e sem nota: "sem notas", e não esconde o anterior */
  l = await rodar(pacote([])); assert.deepStrictEqual([l.ok, l.vazio, zips()], [true, true, [ANTES]]); assert.strictEqual((await estado()).novas_saida, 2);
  /* o XML que não serve fica de fora, contado e à vista; os outros seguem */
  limpa(); l = await rodar(pacote(S(1).concat([['NfeVenda/cortada.xml', xml(5, 1).slice(0, 200)], ['NfeVenda/sem-tipo.xml', xml(6, 1).replace(/<tpNF>1<\/tpNF>/, '')], ['NfeVenda/sem-chave.xml', '<nfeProc><NFe><tpNF>1</tpNF></NFe></nfeProc>']])));
  assert.deepStrictEqual([l.ok, l.notas], [true, { saida: 1, entrada: 0, indefinido: 3 }]); assert.ok(erros.some((x) => /3 nota\(s\) do pacote/.test(x))); { const e = await estado(); assert.deepStrictEqual([e.novas_saida, await chavesDo(e.url_zip_saida)], [1, [chave(1)]], 'a nota cortada ia junto pro Bling, e o lote inteiro voltava'); }
  I.nfDisparar('teste', ['good']); while (I.nfRodando()) await new Promise((r) => setTimeout(r, 5)); assert.ok(/⚠ 3 que não dá pra ler/.test(String((await chamar('GET', '/magalu/nf-full')).cru)), 'o painel das notas não mostra');
  { const s = (await require('../lib/conector-leitura-consultas').criarSaude()([{ id: 'good' }])).notas_do_magalu_full.por_empresa[0]; assert.deepStrictEqual([s.empresa, s.ok, s.notas_que_nao_da_pra_ler], ['good', true, 3], JSON.stringify(s)); }

  /* ═══ A088 ═══ duas rodadas no mesmo minuto: dois lotes, dois nomes */
  limpa(); const Hora = Date; const fixo = Hora.parse('2026-12-26T15:00:10Z'); let anda = 0; global.Date = class extends Hora { constructor(...a) { if (a.length) super(...a); else super(fixo + anda); } static now() { return fixo + anda; } };
  try { l = await rodar(pacote(S(1))); const A = l.arquivo, levado = await estado(); assert.strictEqual(levado.arquivo, A); assert.deepStrictEqual(await chavesDo(levado.url_zip_saida), [chave(1)]);   /* a Toolbox leva o lote A */
    anda = 20000; l = await rodar(pacote(S(1, 2))); const B = l.arquivo; assert.notStrictEqual(B, A, 'a 2ª rodada do minuto gravou por cima do lote que já tinha saído'); envelhece(A, 5); assert.deepStrictEqual(P.separar(fs.readFileSync(path.join(dir, A))).saida.length, 1);
    let r = await recibo(A); assert.deepStrictEqual([r.status, r.j.chaves_novas, r.j.guardadas_saida], [200, 1, 1], JSON.stringify(r.j)); let e = await estado(); assert.deepStrictEqual([e.arquivo, e.novas_saida, await chavesDo(e.url_zip_saida)], [B, 1, [chave(2)]], 'a nota que nunca foi ao Bling saiu da fila');
    r = await recibo(A); assert.deepStrictEqual([r.status, r.j.chaves_novas, r.j.guardadas_saida], [200, 0, 1], 'repetir o recibo não muda a conta');
    for (const [arq, emp] of [['amb-2026-12-26-1200.zip'], [A, 'amb'], ['../' + A], [''], [null], [A + '.json']]) { r = await recibo(arq, 'S', emp); assert.deepStrictEqual([r.status, r.j.recibo], [400, false], 'recibo de ' + arq + ' (' + (emp || 'good') + ')'); } e = await estado(); assert.strictEqual(e.novas_saida, 1);
    r = await recibo(B); assert.deepStrictEqual([r.j.chaves_novas, (await estado()).precisa], [1, false]);
    assert.strictEqual((await chamar('GET', '/magalu/nf-full/arquivo?nome=' + B)).status, 200, 'o nome com os segundos também se baixa');
  } finally { global.Date = Hora; }
  fim = true; console.log('ok — notas do Magalu Full: o pacote quebrado não vira o mais novo nem rodada boa, o XML que não serve fica de fora e à vista, e o recibo vale só pro lote que saiu'); process.exit(0);
})().catch((e) => { process.stderr.write('FALHOU: ' + (e && (e.stack || e)) + '\n'); process.exit(1); });
