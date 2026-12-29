'use strict';
/* 29/12/2026 — O ARQUIVO ZIPADO DA ETIQUETA COM MAIS DE UMA DENTRO FICA ANOTADO (auditoria do Codex A042, 1ª parte). O checkout usa o 1º PDF do ZIP do Bling; se
   vier um segundo, ele ficava pra trás sem ninguém saber. A etiqueta que sai é a MESMA de antes; o que muda é que agora dá pra ver se acontece, e com que arquivo.
   Prova, com a peça de produção (lib/checkout/etiquetas) baixando de um Bling de mentira: um só não é caso; dois são, com a medida de cada; a cópia é dita;
   o pedido baixado de novo é uma linha; nada de conteúdo nem nome no registro; a anotação que falha não atrapalha a etiqueta; e a saúde do conector mostra. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const AdmZip = require('adm-zip');
const Z = require('../lib/checkout/etiqueta-zip-registro');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'etqzip-'));
process.on('exit', () => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

(async () => {
  const { PDFDocument } = require('pdf-lib');
  const pdf = async (...paginas) => { const d = await PDFDocument.create(); for (const [l, a] of paginas) d.addPage([l * 72 / 25.4, a * 72 / 25.4]); return Buffer.from(await d.save()); };
  const zip = (...arqs) => { const z = new AdmZip(); for (const [n, b] of arqs) z.addFile(n, Buffer.isBuffer(b) ? b : Buffer.from(b)); return z.toBuffer(); };
  let servir = null, n = 0;
  const pecas = (CACHE_DIR) => require('../lib/checkout/etiquetas').criar({ tag: 'T', mm: null, base: { fs, path, ETIQ_FORMATO: 'ZPL', CACHE_DIR, sleep: async () => {}, readJson: (f, p) => p,
    fetch: async () => ({ ok: true, buffer: async () => servir, arrayBuffer: async () => servir }), blingGet: async () => ({ ok: true, data: { data: [{ link: 'http://x/etq' }] } }) } });
  const pasta = () => { const d = path.join(TMP, 'c' + (++n)); fs.mkdirSync(d); return d; };
  const lido = (d) => { try { return JSON.parse(fs.readFileSync(path.join(d, Z.ARQUIVO), 'utf8')); } catch (e) { return null; } };
  const A = await pdf([100, 150]), B = await pdf([100, 150], [210, 297]);

  /* um só: a etiqueta de sempre, contada, sem caso */
  { const d = pasta(), E = pecas(d);
    servir = zip(['Maria-da-Silva.pdf', A], ['leia.txt', 'oi']); assert.ok((await E.baixarEtiquetaPDF(11)).equals(A));
    assert.deepStrictEqual([lido(d).arquivos, lido(d).casos], [{ pdf: { com_um: 1, com_mais_de_um: 0 } }, []], 'um PDF (e um texto junto) não é caso');
    servir = A; await E.baixarEtiquetaPDF(12); assert.strictEqual(lido(d).arquivos.pdf.com_um, 1, 'o que não veio zipado não conta'); }

  /* dois: sai a 1ª, como antes, e o caso fica anotado com a medida de cada */
  { const d = pasta(), E = pecas(d);
    servir = zip(['Maria-da-Silva-1.pdf', A], ['Maria-da-Silva-2.pdf', B], ['Maria-da-Silva-3.pdf', A]);
    assert.ok((await E.baixarEtiquetaPDF(21)).equals(A), 'A042: a etiqueta que sai não mudou');
    const c = lido(d).casos[0];
    assert.deepStrictEqual([c.tipo, c.pedido_bling, c.documentos.map((x) => [x.paginas, x.tamanhos_mm, x.copia_do || null])], ['pdf', '21', [[1, ['100x150'], null], [2, ['100x150', '210x297'], null], [1, ['100x150'], 1]]]);
    assert.ok(Math.abs(Date.now() - Date.parse(c.em)) < 60000 && c.documentos.every((x) => x.kb > 0) && lido(d).desde);
    assert.ok(!/Maria|Silva|\.pdf/.test(fs.readFileSync(path.join(d, Z.ARQUIVO), 'utf8')), 'o nome do arquivo (que pode ter o do comprador) não é guardado');
    /* o ciclo baixa de novo: uma linha só; outro pedido: outra, a mais nova em cima */
    await E.baixarEtiquetaPDF(21); servir = zip(['a.pdf', A], ['b.pdf', 'isto não é PDF']); await E.baixarEtiquetaPDF(22);
    assert.deepStrictEqual([lido(d).casos.map((x) => x.pedido_bling), lido(d).arquivos.pdf], [['22', '21'], { com_um: 0, com_mais_de_um: 3 }]);
    assert.deepStrictEqual([lido(d).casos[0].documentos[1].paginas, lido(d).casos[0].documentos[1].motivo], [null, 'o PDF não abre'], 'o que não abre: sem dado, nunca zero');
    for (let i = 0; i < Z.CASOS + 5; i++) await E.baixarEtiquetaPDF(100 + i);
    assert.deepStrictEqual([lido(d).casos.length, lido(d).casos[0].pedido_bling], [Z.CASOS, String(100 + Z.CASOS + 4)], 'guarda os últimos'); }

  /* a etiqueta da Zebra (ZPL): o PDF que acompanha não conta como segunda */
  { const d = pasta(), E = pecas(d), z1 = '^XA^FDa^FS^XZ', z2 = '^XA^FDb^FS^XZ^XA^FDc^FS^XZ';
    servir = zip(['Etiqueta.txt', z1], ['Controle.pdf', A]); assert.strictEqual(await E.baixarEtiqueta(31), z1);
    servir = zip(['1.zpl', z1], ['2.TXT', z2]); assert.strictEqual(await E.baixarEtiqueta(32), z1);
    assert.deepStrictEqual([lido(d).arquivos, lido(d).casos.map((c) => [c.tipo, c.documentos.map((x) => x.etiquetas)])], [{ zpl: { com_um: 1, com_mais_de_um: 1 } }, [['zpl', [1, 2]]]]); }

  /* duas ao mesmo tempo: as duas anotadas */
  { const d = pasta(), e = (nome, b) => ({ entryName: nome, getData: () => b });
    await Promise.all([41, 42, 43].map((id) => Z.anotar(d, 'pdf', id, [e('a.pdf', A), e('b.pdf', B)])));
    assert.deepStrictEqual([lido(d).casos.map((x) => x.pedido_bling).sort(), lido(d).arquivos.pdf.com_mais_de_um], [['41', '42', '43'], 3]);
    /* registro estragado: recomeça; pasta que não grava, ou sem pasta: a etiqueta sai do mesmo jeito */
    fs.writeFileSync(path.join(d, Z.ARQUIVO), '{cort'); await Z.anotar(d, 'pdf', 44, [e('a.pdf', A)]); assert.deepStrictEqual(lido(d).arquivos, { pdf: { com_um: 1, com_mais_de_um: 0 } });
    const erro = console.error, ditos = []; console.error = (t) => ditos.push(String(t));
    try {
      const preso = path.join(TMP, 'arquivo-no-lugar-da-pasta'); fs.writeFileSync(preso, 'x'); servir = zip(['a.pdf', A], ['b.pdf', B]);
      assert.ok((await pecas(path.join(preso, 'x')).baixarEtiquetaPDF(51)).equals(A), 'a anotação que falha não segura a etiqueta');
      assert.ok(ditos.length === 1 && /etiqueta-zip/.test(ditos[0]), 'e é dita no log');
      assert.ok((await pecas(undefined).baixarEtiquetaPDF(52)).equals(A)); assert.strictEqual(ditos.length, 1);
    } finally { console.error = erro; } }

  /* a leitura por empresa e a saúde do conector */
  { const raiz = path.join(TMP, 'raiz'), CE = require('../lib/checkout/config-empresa'), dir = {};
    for (const id of ['girassol', 'good', 'ambtotal']) { const m = CE.configCheckout(id).modulo; dir[id] = path.join(raiz, m, 'cache'); fs.mkdirSync(dir[id], { recursive: true }); fs.writeFileSync(path.join(raiz, m, 'base.js'), 'module.exports = { CACHE_DIR: ' + JSON.stringify(dir[id]) + ' };'); }
    servir = zip(['a.pdf', A], ['b.pdf', B]); await pecas(dir.good).baixarEtiquetaPDF(61); fs.writeFileSync(path.join(dir.ambtotal, Z.ARQUIVO), '{cort');
    const S = require('../lib/conector-leitura-consultas').criarSaude({ etiquetaZip: (id) => Z.daEmpresa(id, { raiz }) });
    const e = (await S(['girassol', 'good', 'ambtotal'].map((id) => ({ id })))).etiquetas_em_zip;
    assert.deepStrictEqual([e.por_empresa.girassol, e.por_empresa.good.casos[0].pedido_bling, e.por_empresa.ambtotal.disponivel], [null, '61', false], 'sem arquivo: null; ilegível: diz, e não derruba as outras');
    assert.ok(/primeira/.test(e.leia));
    fs.writeFileSync(path.join(dir.ambtotal, Z.ARQUIVO), '{"casos":3}'); assert.throws(() => Z.daEmpresa('ambtotal', { raiz }), /ilegível/, 'fora do formato também é ilegível, nunca "nenhum caso"');
    const real = (await require('../lib/conector-leitura-consultas').criarSaude()([{ id: 'good' }])).etiquetas_em_zip; assert.deepStrictEqual(Object.keys(real.por_empresa), ['good'], 'a de produção responde pelos ids do conector: ' + JSON.stringify(real).slice(0, 200)); }

  console.log('ok — o arquivo zipado da etiqueta com mais de uma dentro fica anotado (medidas, sem nome nem conteúdo) e a saúde do conector mostra; a etiqueta que sai é a de sempre.');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
