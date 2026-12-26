'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 23/12/2026 (Codex A090) — UMA EMPRESA LENTA NÃO PARA A ROTINA DAS NOTAS DA MAGALU DAS OUTRAS.
   A rodada vai empresa por empresa, com uma trava só. O "teto" que existia somava apenas as esperas ENTRE as tentativas:
   um pacote cujo corpo nunca terminava prendia a rodada na 1ª empresa pra sempre — a 2ª não era atendida e nem a
   recuperação entrava (a trava é a mesma). Aqui, com a rotina de produção (magalu-oauth › nfRotina / nfDisparar /
   nfRecuperarSeDevido) e só a Magalu simulada (o `fetch`), com os prazos encurtados:
     A. o corpo do pacote da 1ª empresa nunca termina: ela sai como FALHA por prazo, a chamada é abortada, e a 2ª é atendida;
     B. a resposta do pedido do link nunca chega: cada tentativa tem prazo, a empresa tem um teto e a rodada segue;
     C. a trava solta — nova rodada entra — e a recuperação busca SÓ a empresa que ficou sem verificação boa;
     D. a peça do prazo: aborta quem respeita o sinal e larga quem não respeita. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const AdmZip = require('adm-zip');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-nf-prazo-'));
process.env.MAGALU_NF_DIR = dir;
process.env.MAGALU_DATA_DIR = path.join(dir, 'dados');
delete process.env.BLING_IMPORT_AUTO;
delete process.env.MAGALU_NF_EMPRESAS;
const I = require('../magalu-oauth')._interno;
const vigia = setTimeout(() => { console.error('✗ FALHOU: o teste não terminou em 15 s — alguma espera ficou sem prazo'); process.exit(1); }, 15000);

const zip = (() => { const z = new AdmZip(); z.addFile('n1.xml', Buffer.from('<nfeProc><NFe><infNFe Id="NFe35260912345678000190550010000000011000000011"><ide><tpNF>1</tpNF></ide></infNFe></NFe></nfeProc>')); return z.toBuffer(); })();
const nunca = (sinal) => new Promise((_, rej) => { if (sinal) sinal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))); });
const nuncaMesmo = () => new Promise(() => {});   /* nem abortando */
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/* a Magalu de mentira: o link sai na hora; o que acontece com cada empresa é escolhido pelo teste */
let modo = {}, idas = [], abortadas = [];
I._nfDeps.token = async (e) => 'tok-' + e;
I._nfDeps.dormir = () => Promise.resolve();
I._nfDeps.fetch = async (url, op) => {
  const sinal = op && op.signal;
  const emp = /Bearer tok-(\w+)/.exec(JSON.stringify((op && op.headers) || {})) ? /Bearer tok-(\w+)/.exec(JSON.stringify(op.headers))[1] : (/zip-(\w+)$/.exec(url) || [])[1];
  idas.push((/zip-/.test(url) ? 'zip ' : 'link ') + emp);
  if (sinal) sinal.addEventListener('abort', () => abortadas.push((/zip-/.test(url) ? 'zip ' : 'link ') + emp));
  if (!/zip-/.test(url)) {
    if (modo[emp] === 'link-mudo') { await nunca(sinal); }
    return { status: 200, ok: true, text: async () => JSON.stringify({ signed_url: 'https://storage.exemplo/zip-' + emp }) };
  }
  return { status: 200, ok: true, arrayBuffer: () => (modo[emp] === 'corpo-mudo' ? nunca(sinal) : modo[emp] === 'corpo-surdo' ? nuncaMesmo() : Promise.resolve(zip)) };
};
Object.assign(I.NF_PRAZOS, { tentativaMs: 150, downloadMs: 200, empresaMs: 1500, entreEmpresasMs: 0 });

(async () => {
  /* D — a peça do prazo */
  let abortou = false;
  await assert.rejects(I.nfComPrazo((s) => new Promise((_, rej) => s.addEventListener('abort', () => { abortou = true; rej(new Error('x')); })), 50, 'a coisa'), (e) => e.prazo === true && /a coisa não terminou em/.test(e.message), 'D: estourou o prazo');
  assert.strictEqual(abortou, true, 'D: quem respeita o sinal é abortado');
  await assert.rejects(I.nfComPrazo(nuncaMesmo, 50, 'a surda'), (e) => e.prazo === true, 'D: quem ignora o sinal é largado no prazo');
  assert.strictEqual(await I.nfComPrazo(async () => 7, 50, 'a rápida'), 7, 'D: quem termina a tempo devolve o valor');
  await assert.rejects(I.nfComPrazo(async () => { throw new Error('erro dela'); }, 50, 'a que falha'), /erro dela/, 'D: o erro de quem falha passa como é');
  { const fora = new AbortController(); fora.abort(); let rodou = false; await assert.rejects(I.nfComPrazo(async () => { rodou = true; }, 5000, 'a tardia', fora.signal), (e) => e.prazo === true, 'D: com o teto já estourado, lança'); assert.strictEqual(rodou, false, 'D: e nem começa a chamada'); }
  { const fora = new AbortController(); const p = I.nfComPrazo(nuncaMesmo, 5000, 'a longa', fora.signal); fora.abort(); await assert.rejects(p, (e) => e.prazo === true && /prazo da empresa/.test(e.message), 'D: o sinal de fora (o teto da empresa) interrompe na hora'); }

  /* A — o corpo do pacote da GOOD nunca termina */
  for (const m of ['corpo-mudo', 'corpo-surdo']) {
    modo = { good: m }; idas = []; abortadas = [];
    const t0 = Date.now();
    const r = await I.nfRotina('teste', ['good', 'amb']);
    const g = r.resultado.find((x) => x.empresa === 'good'), a = r.resultado.find((x) => x.empresa === 'amb');
    assert.ok(g && g.ok === false && g.prazo === true && /download do pacote/.test(g.erro), 'A (' + m + '): a GOOD sai como falha por PRAZO: ' + JSON.stringify(g));
    assert.ok(a && a.ok === true && a.arquivo && fs.existsSync(path.join(dir, a.arquivo)), 'A (' + m + '): a AMB foi atendida e o pacote dela está no disco: ' + JSON.stringify(a));
    assert.ok(Date.now() - t0 < 1200, 'A (' + m + '): a rodada não ficou presa (' + (Date.now() - t0) + ' ms)');
    assert.ok(abortadas.includes('zip good'), 'A (' + m + '): a chamada presa foi abortada');
    assert.ok(!fs.readdirSync(dir).some((n) => /^good-.*\.zip$/.test(n)), 'A (' + m + '): nenhum pacote da GOOD gravado pela metade');
  }

  /* B — o pedido do link da GOOD nunca responde: cada tentativa estoura, o teto da empresa encerra, a AMB é atendida */
  modo = { good: 'link-mudo' }; idas = []; abortadas = [];
  let t0 = Date.now();
  let r = await I.nfRotina('teste', ['good', 'amb']);
  let g = r.resultado.find((x) => x.empresa === 'good');
  assert.ok(g.ok === false && /sem resposta/.test(g.erro), 'B: a GOOD falha dizendo que a Magalu não respondeu: ' + JSON.stringify(g));
  assert.strictEqual(idas.filter((x) => x === 'link good').length, 7, 'B: as 7 tentativas, cada uma com o prazo dela');
  assert.ok(r.resultado.find((x) => x.empresa === 'amb').ok === true && Date.now() - t0 < 1500, 'B: a AMB foi atendida (' + (Date.now() - t0) + ' ms)');
  /* e o TETO da empresa: com o teto menor que as tentativas, ela para no meio (não faz as 7) */
  I.NF_PRAZOS.empresaMs = 320; idas = [];
  r = await I.nfRotina('teste', ['good', 'amb']);
  g = r.resultado.find((x) => x.empresa === 'good');
  const tent = idas.filter((x) => x === 'link good').length;
  assert.ok(g.ok === false && g.prazo === true && /prazo da empresa/.test(g.erro) && tent >= 2 && tent < 7, 'B: o teto da empresa interrompe as tentativas (fez ' + tent + '): ' + JSON.stringify(g));
  assert.ok(r.resultado.find((x) => x.empresa === 'amb').ok === true, 'B: e a AMB segue atendida');
  I.NF_PRAZOS.empresaMs = 1500;

  /* C — pela porta de produção: a trava solta, e a recuperação busca só quem ficou atrasado */
  modo = { good: 'corpo-surdo' }; idas = [];
  assert.deepStrictEqual(I.nfDisparar('teste', ['good', 'amb']), { disparou: true });
  assert.strictEqual(I.nfDisparar('teste', ['amb']).disparou, false, 'C: com a rodada em andamento, a trava segura');
  for (let k = 0; k < 300 && I.nfRodando(); k++) await espera(10);
  assert.strictEqual(I.nfRodando(), false, 'C: a rodada TERMINA mesmo com a GOOD presa (a trava solta)');
  const est = I.nfLerEstado();
  assert.ok(est.fim && est.resultado.find((x) => x.empresa === 'good').ok === false && est.resultado.find((x) => x.empresa === 'amb').ok === true, 'C: o estado registra a falha de uma e o sucesso da outra');
  modo = {}; idas = [];
  const d = I.nfRecuperarSeDevido();
  assert.ok(d.recuperar === true && d.quais.join() === 'good' && d.disparou === true, 'C: a recuperação busca SÓ a GOOD: ' + JSON.stringify(d));
  for (let k = 0; k < 300 && I.nfRodando(); k++) await espera(10);
  assert.ok(idas.includes('link good') && !idas.includes('link amb'), 'C: e só a GOOD foi à Magalu na recuperação (' + idas.join(', ') + ')');
  assert.ok(I.nfLerEstado().resultado.find((x) => x.empresa === 'good').ok === true, 'C: desta vez a GOOD fechou');

  /* E — o prazo estoura NO MEIO da importação no Bling: o upload (que ignora o sinal) volta depois, e a importação
     fiscal NÃO pode ser submetida (Codex, PR #1499) */
  process.env.GOOD_BLING_COOKIE = 'a=b';
  const fetchReal = global.fetch; const chamadasBling = [];
  global.fetch = async (url) => {
    chamadasBling.push(String(url).includes('upload.restore') ? 'upload' : 'processar');
    await espera(150);   /* "demora": ignora o sinal */
    return { status: 200, text: async () => JSON.stringify({ success: true, tmp: 'x' }) };
  };
  const acE = new AbortController();
  setTimeout(() => acE.abort(), 40);
  await assert.rejects(I.blingImportar('good', zip, 'S', acE.signal), /interrompida/, 'E: vencido o prazo, a importação para');
  assert.deepStrictEqual(chamadasBling, ['upload'], 'E: o upload tardio NÃO é seguido da importação fiscal: ' + chamadasBling.join());
  chamadasBling.length = 0; const acE2 = new AbortController(); acE2.abort();
  await assert.rejects(I.blingImportar('good', zip, 'S', acE2.signal), /interrompida/);
  assert.strictEqual(chamadasBling.length, 0, 'E: sinal já vencido: nada é enviado');
  global.fetch = fetchReal;

  clearTimeout(vigia);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — notas da Magalu: prazo por tentativa, no download (com o corpo) e por empresa — a lenta sai como falha, a seguinte é atendida, a trava solta e a recuperação busca só a atrasada');
  process.exit(0);   /* o módulo agenda um cron ao carregar */
})().catch((e) => { console.error('✗', e && e.stack || e); process.exit(1); });
