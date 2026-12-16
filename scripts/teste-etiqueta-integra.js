'use strict';
/* 16/12/2026 — auditoria do Codex A041: "um arquivo parcial fica marcado como etiqueta disponível". No caminho da Amazon bastava
   o arquivo começar com %PDF (17 bytes cortados passavam); o cache defeituoso no disco impedia o ciclo de baixar de novo.
   Prova, com o código de produção (lib/checkout/etiqueta-valida e lib/checkout/etiquetas):
   · PDF só vale se abre e tem página; ZPL só se cada ^XA fecha com o seu ^XZ (o logotipo antes do 1º ^XA é aceito);
   · o download do Bling (PDF direto ou dentro de ZIP) cortado não é etiqueta; o válido em ZIP continua funcionando;
   · o PDF cortado no cache sai do caminho (fica ao lado, .defeito-) e o A4 baixa de novo;
   · o ciclo das três empresas valida o arquivo no disco antes de dizer "tem etiqueta" e grava atômico. */
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const AdmZip = require('adm-zip');
const { pdfValido, zplCompleto, separarDefeito } = require('../lib/checkout/etiqueta-valida');
const raiz = path.join(__dirname, '..');

(async () => {
  const { PDFDocument } = require('pdf-lib');
  const PDF = Buffer.from(await (async () => { const d = await PDFDocument.create(); d.addPage(); return d.save(); })());
  const CORTADO = Buffer.from('%PDF-1.4\n%cortado');   /* 17 bytes, com a assinatura certa */
  assert.strictEqual(CORTADO.length, 17);

  /* a régua */
  assert.deepStrictEqual(await pdfValido(PDF), { ok: true, paginas: 1 });
  assert.ok(!(await pdfValido(CORTADO)).ok, 'PDF de 17 bytes não é etiqueta');
  assert.ok(!(await pdfValido(Buffer.from('oi'))).ok && !(await pdfValido(null)).ok);
  assert.deepStrictEqual(zplCompleto('^XA^FDa^FS^XZ^XA^FDb^FS^XZ'), { ok: true, blocos: 2 });
  assert.ok(zplCompleto('~DGR:LOGO.GRF,100,10,ffff\n^XA^XGR:LOGO.GRF^FS^XZ').ok, 'o logotipo antes do 1º ^XA continua valendo');
  assert.ok(!zplCompleto('^XA^FDa^FS^XZ^XA^FDcortado').ok, 'ZPL cortado no 2º volume não vale');
  assert.ok(!zplCompleto('^XA^FDa^FS').ok && !zplCompleto('').ok && !zplCompleto(null).ok);
  { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'etq-')); const f = path.join(d, 'etiqueta.pdf'); fs.writeFileSync(f, CORTADO);
    const dst = separarDefeito(f);
    assert.ok(!fs.existsSync(f) && dst && fs.readFileSync(dst).equals(CORTADO), 'o defeituoso sai do caminho e fica ao lado'); }

  /* o download do Bling (lib/checkout/etiquetas) */
  let servir = null;
  const fetch = async () => ({ ok: true, buffer: async () => servir, arrayBuffer: async () => servir });
  const base = { fs, path, fetch, ETIQ_FORMATO: 'ZPL', sleep: async () => {}, readJson: (f, p) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return p; } },
    blingGet: async () => ({ ok: true, data: { data: [{ link: 'http://x/etq' }] } }) };
  const E = require('../lib/checkout/etiquetas').criar({ tag: 'T', base, mm: null });
  servir = CORTADO; assert.strictEqual(await E.baixarEtiquetaPDF(1), null, 'Codex A041: o PDF cortado do Bling virou etiqueta');
  servir = PDF; assert.ok((await E.baixarEtiquetaPDF(1)).equals(PDF), 'o PDF inteiro segue');
  { const z = new AdmZip(); z.addFile('etiqueta.pdf', PDF); servir = z.toBuffer(); }
  assert.ok((await E.baixarEtiquetaPDF(1)).equals(PDF), 'o PDF válido dentro de ZIP continua funcionando (Amazon, 14/08)');
  { const z = new AdmZip(); z.addFile('etiqueta.pdf', CORTADO); servir = z.toBuffer(); }
  assert.strictEqual(await E.baixarEtiquetaPDF(1), null, 'Codex A041: o PDF cortado dentro do ZIP virou etiqueta');
  servir = Buffer.from('^XA^FDa^FS^XZ^XA^FDcort'); assert.strictEqual(await E.baixarEtiqueta(1), null, 'Codex A041: ZPL cortado do Bling virou etiqueta');
  servir = Buffer.from('^XA^FDa^FS^XZ'); assert.strictEqual(await E.baixarEtiqueta(1), '^XA^FDa^FS^XZ', 'o ZPL inteiro segue');

  /* o A4 com o PDF cortado no cache: sai do caminho e baixa de novo */
  { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'etq-')); fs.writeFileSync(path.join(d, 'etiqueta.pdf'), CORTADO);
    fs.writeFileSync(path.join(d, 'pedido.json'), '{}');
    servir = PDF;
    const p = await E.etiquetaPdf(1, d);
    assert.ok(p && p.equals(PDF), 'Codex A041: o A4 serviu o PDF cortado do cache');
    assert.ok(!fs.existsSync(path.join(d, 'etiqueta.pdf')) && fs.readdirSync(d).some((f) => f.startsWith('etiqueta.pdf.defeito-')), 'o cortado ficou no caminho'); }

  /* Codex #1362: pedido do Madeira de lote de vários pedidos com o PDF do lote guardado (versão anterior) — o A4 (e /imprimir,
     arquivo, e-mail, que passam pelo etiquetaPdf) não o serve, e ele sai do caminho */
  { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'etq-')); fs.writeFileSync(path.join(d, 'etiqueta.pdf'), PDF);
    fs.writeFileSync(path.join(d, 'pedido.json'), JSON.stringify({ marketplace: 'madeira', numero_loja: 'A' }));
    const mm = { acharLotePorPedido: (c) => (c === 'A' ? { batch: 'AB' } : null), acharLotePorNf: () => null, pedidosDoLote: () => ['A', 'B'], zplPorBatch: async () => null, pdfPorBatch: async () => PDF };
    const E2 = require('../lib/checkout/etiquetas').criar({ tag: 'T', base, mm });
    servir = PDF;
    assert.strictEqual(await E2.etiquetaPdf(1, d), null, 'Codex #1362: o PDF do lote inteiro saiu como etiqueta do pedido');
    assert.ok(!fs.existsSync(path.join(d, 'etiqueta.pdf')), 'o PDF do lote inteiro ficou no caminho');
    /* o mesmo pedido num lote de um pedido só: sai normal */
    fs.writeFileSync(path.join(d, 'etiqueta.pdf'), PDF); mm.pedidosDoLote = () => ['A'];
    assert.ok((await E2.etiquetaPdf(1, d)).equals(PDF), 'lote de um pedido só: o PDF guardado sai');
    const rc = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-comuns.js'), 'utf8');
    for (const porta of ["p.startsWith(PREFIXO + '/etiqueta-pdf/')", "p.startsWith(PREFIXO + '/imprimir/')"]) {
      const i = rc.indexOf(porta), j = rc.indexOf("fs.readFileSync(path.join(dir, 'etiqueta.pdf'))", i), g = rc.indexOf('_guardaMadeira(dir);', i);
      assert.ok(i > 0 && g > i && g < j, 'Codex #1362: a porta ' + porta + ' lê o etiqueta.pdf guardado sem a guarda do Madeira');
    }
    assert.ok(/if \(_ach\.conflito\) \{ json\(res, 409,/.test(rc), 'Codex #1362: o ?lote=1 libera o pedido × NF sem resposta');
    assert.ok(/if \(!_peloLote\) out \+= bannerVolumeZpl\(/.test(rc), 'Codex #1362: a Zebra do lote inteiro põe o adesivo de volume deste pedido nas etiquetas dos outros'); }

  /* o ciclo das três (peça única) valida o que está no disco antes de dizer "tem etiqueta", e grava atômico */
  const ciclo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'ciclo-empresa.js'), 'utf8');
  assert.ok(/if \(_t\.indexOf\('\^XA'\) >= 0 && !_valida\.zplCompleto\(_t\)\.ok\) _valida\.separarDefeito\(_etqPath\);/.test(ciclo), 'o ciclo aceita o ZPL cortado do disco');
  assert.ok(/if \(!\(await _valida\.pdfValido\(fs\.readFileSync\(_etqPdfPath\)\)\)\.ok\) _valida\.separarDefeito\(_etqPdfPath\);/.test(ciclo), 'o ciclo aceita o PDF cortado do disco');
  assert.ok(ciclo.indexOf('_valida.separarDefeito(_etqPdfPath)') < ciclo.indexOf('let temEtiqueta = fs.existsSync(_etqPath);'), 'a conferência vem ANTES do "tem etiqueta"');
  assert.ok(!/fs\.writeFileSync\(_etqPath, conteudoEtiqueta\)|fs\.writeFileSync\(_etqPdfPath, pdf\)/.test(ciclo), 'a etiqueta tem que ser gravada atômica (nunca pela metade no lugar)');

  console.log('ok — etiqueta inteira ou nada: PDF que abre (com página), ZPL com cada ^XA fechado; cortado do Bling, do ZIP ou do cache não vale, sai do caminho e baixa de novo');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.message); process.exit(1); });
