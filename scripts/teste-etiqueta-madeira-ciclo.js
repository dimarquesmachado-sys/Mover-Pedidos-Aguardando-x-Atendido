'use strict';
/* 23/10 — dois pedidos do Madeira da GOOD com a etiqueta emitida e no mapa ficavam "sem etiqueta": o ciclo só olhava o
   PDF do lote (com token), que dava timeout de 30 s, enquanto a impressão usa o ZPL PÚBLICO do portal. Prova, com a
   peça de produção (lib/checkout/etiqueta-madeira) e um mapa de mentira:
   · ZPL primeiro (o PDF nem é chamado) e cacheado no MESMO arquivo que a impressão usa; volumes = nº de etiquetas;
   · ZPL falhou → PDF de reserva; os dois falharam → motivo "achei o lote, mas não baixou";
   · lote fora do mapa → motivo "a Toolbox ainda não trouxe o lote";
   · NF com o zero da frente (Bling 080809 × Madeira 80809) acha;
   · cache: com o arquivo já baixado, não pergunta nada ao Madeira;
   · empresa sem módulo do Madeira: sem etiqueta e sem motivo (não vende lá);
   · os três ciclos usam a peça e não sobra a cópia antiga. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const { etiquetaMadeiraNoCiclo, pdfDaEtiquetaMadeira, limparBackoff, ARQ_ZPL, ARQ_PDF } = require('../lib/checkout/etiqueta-madeira');

const ZPL2 = '^XA^FDvol1^FS^XZ\n^XA^FDvol2^FS^XZ\n';
/* 16/12/2026 (Codex A037): o mapa responde por ÍNDICES SEPARADOS — pedido (o.pedidos) e NF (o.nfs, sem zero) — e diz quantos
   pedidos o lote tem (o.nPedidos, Codex A036). Consultar o mapa é local (não é o Madeira): não entra no log. */
function mapa(o) {
  const log = [];
  const semZero = (v) => String(v).trim().replace(/^0+/, '');
  return { log,
    acharLotePorPedido: (c) => ((o.lote && (o.pedidos || []).includes(String(c))) ? { batch: o.lote, nf: o.nfDoLote || null } : null),
    acharLotePorNf: (c) => ((o.lote && (o.nfs || []).includes(semZero(c))) ? { batch: o.lote, nf: o.nfDoLote || null } : null),
    pedidosDoLote: () => Array.from({ length: o.nPedidos || 1 }, (_, i) => 'P' + i),
    zplPorBatch: async (b) => { log.push(['zpl', b]); return o.zpl; },
    pdfPorBatch: async (b) => { log.push(['pdf', b]); return o.pdf; } };
}
(async () => {
  const novoDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mm-'));
  const PDF2 = Buffer.from(await (async () => { const { PDFDocument } = require('pdf-lib'); const d = await PDFDocument.create(); d.addPage(); d.addPage(); return d.save(); })());

  // ZPL primeiro, cacheado no arquivo da impressão; o PDF nem é chamado
  let dir = novoDir(); let m = mapa({ lote: '304893', pedidos: ['10051765'], zpl: ZPL2, pdf: PDF2 });
  let r = await etiquetaMadeiraNoCiclo({ dir, ped: { numeroLoja: '10051765' }, nf: { numero: '080809' }, mmEtq: m });
  assert.ok(r.ok && r.via === 'zpl' && r.volumes === 2, 'ZPL primeiro: ' + JSON.stringify(r));
  assert.ok(!m.log.some(l => l[0] === 'pdf'), 'o PDF (com token, que dava timeout) não podia ser chamado com o ZPL bom');
  assert.strictEqual(fs.readFileSync(path.join(dir, ARQ_ZPL), 'utf8'), ZPL2, 'não cacheou no arquivo que a impressão usa');
  // cache: de novo, sem perguntar nada
  m.log.length = 0; r = await etiquetaMadeiraNoCiclo({ dir, ped: { numeroLoja: '10051765' }, nf: null, mmEtq: m });
  assert.ok(r.ok && r.via === 'cache-zpl' && m.log.length === 0, 'com o cache, perguntou ao Madeira de novo');

  // ZPL falhou → PDF de reserva (volumes pelas páginas)
  dir = novoDir(); m = mapa({ lote: '304892', pedidos: ['10052974'], zpl: null, pdf: PDF2 });
  r = await etiquetaMadeiraNoCiclo({ dir, ped: { numeroLoja: '10052974' }, nf: null, mmEtq: m });
  assert.ok(r.ok && r.via === 'pdf' && r.volumes === 2, 'PDF de reserva: ' + JSON.stringify(r));

  // os dois falharam → motivo com o lote
  dir = novoDir(); m = mapa({ lote: '304892', pedidos: ['10052974'], zpl: '<html>erro</html>', pdf: null });
  r = await etiquetaMadeiraNoCiclo({ dir, ped: { numeroLoja: '10052974' }, nf: null, mmEtq: m });
  assert.ok(!r.ok && /achei o lote 304892/.test(r.motivo), 'motivo do download: ' + JSON.stringify(r));

  // backoff: lote que acabou de falhar nos dois caminhos não é tentado de novo na hora (watchdog do ciclo)
  m.log.length = 0; r = await etiquetaMadeiraNoCiclo({ dir, ped: { numeroLoja: '10052974' }, nf: null, mmEtq: m });
  assert.ok(!r.ok && /achei o lote 304892/.test(r.motivo) && !m.log.some(l => l[0] === 'zpl' || l[0] === 'pdf'), 'sem backoff: baixou de novo logo após falhar');
  limparBackoff(); m.log.length = 0; await etiquetaMadeiraNoCiclo({ dir, ped: { numeroLoja: '10052974' }, nf: null, mmEtq: m });
  assert.ok(m.log.some(l => l[0] === 'zpl'), 'limparBackoff não liberou nova tentativa');
  limparBackoff();

  /* 22/12/2026 (auditoria do Codex de 12/2026, A040): A ESPERA É POR CONTA E LOTE. A conta A falha no lote Q; logo depois a conta B
     (outra pasta de checkout, outro adaptador) tem o MESMO número de lote, com o arquivo disponível: a B recebe na hora — e a A
     segue respeitando a espera (inclusive em OUTRO pedido do mesmo lote dela) */
  { const raizA = path.join(novoDir(), 'conta-a'), raizB = path.join(novoDir(), 'conta-b');
    const ped = (raiz, id) => { const d = path.join(raiz, id); fs.mkdirSync(d, { recursive: true }); return d; };
    const mA = mapa({ lote: 'Q777', pedidos: ['A1', 'A2'], zpl: null, pdf: null }), mB = mapa({ lote: 'Q777', pedidos: ['B1'], zpl: ZPL2, pdf: PDF2 });
    let x = await etiquetaMadeiraNoCiclo({ dir: ped(raizA, '901'), ped: { numeroLoja: 'A1' }, nf: null, mmEtq: mA });
    assert.ok(!x.ok && /achei o lote Q777/.test(x.motivo) && mA.log.length === 2, 'a conta A falhou no lote Q777 (ZPL e PDF tentados): ' + JSON.stringify([x, mA.log]));
    x = await etiquetaMadeiraNoCiclo({ dir: ped(raizB, '901'), ped: { numeroLoja: 'B1' }, nf: null, mmEtq: mB });
    assert.deepStrictEqual([x.ok, x.via, x.volumes, mB.log], [true, 'zpl', 2, [['zpl', 'Q777']]], 'a conta B, com o MESMO número de lote, recebe o arquivo na hora (a espera da A não é dela): ' + JSON.stringify(x));
    mA.log.length = 0;
    x = await etiquetaMadeiraNoCiclo({ dir: ped(raizA, '901'), ped: { numeroLoja: 'A1' }, nf: null, mmEtq: mA });
    assert.ok(!x.ok && /achei o lote Q777/.test(x.motivo) && mA.log.length === 0, 'a conta A segue na espera (não tenta de novo na hora)');
    x = await etiquetaMadeiraNoCiclo({ dir: ped(raizA, '902'), ped: { numeroLoja: 'A2' }, nf: null, mmEtq: mA });
    assert.ok(!x.ok && mA.log.length === 0, 'outro pedido da conta A no MESMO lote também espera (a espera é do lote na conta, não do pedido)');
    /* e OUTRO lote da mesma conta A não espera por causa do Q777 */
    const mA2 = mapa({ lote: 'Q778', pedidos: ['A3'], zpl: ZPL2, pdf: PDF2 });
    x = await etiquetaMadeiraNoCiclo({ dir: ped(raizA, '903'), ped: { numeroLoja: 'A3' }, nf: null, mmEtq: mA2 });
    assert.deepStrictEqual([x.ok, x.via, mA2.log], [true, 'zpl', [['zpl', 'Q778']]], 'outro lote da conta A baixa na hora');
    limparBackoff(); }

  // fora do mapa → motivo da Toolbox
  dir = novoDir(); m = mapa({ lote: null });
  r = await etiquetaMadeiraNoCiclo({ dir, ped: { numeroLoja: '1' }, nf: { numero: '1' }, mmEtq: m });
  assert.ok(!r.ok && /a Toolbox ainda não trouxe o lote/.test(r.motivo), 'motivo do mapa: ' + JSON.stringify(r));

  // NF com o zero da frente: o Bling 080809 × o Madeira 80809
  dir = novoDir(); m = mapa({ lote: '304893', nfs: ['80809'], zpl: ZPL2 });
  r = await etiquetaMadeiraNoCiclo({ dir, ped: { numeroLoja: 'outro' }, nf: { numero: '080809' }, mmEtq: m });
  assert.ok(r.ok, 'a NF com zero na frente não achou o lote: ' + JSON.stringify(m.log));

  // empresa sem módulo do Madeira
  dir = novoDir(); r = await etiquetaMadeiraNoCiclo({ dir, ped: {}, nf: null, mmEtq: null });
  assert.ok(!r.ok && r.motivo === null, 'sem módulo do Madeira não pode inventar motivo');

  // os três ciclos usam a peça, sem a cópia
  for (const arq of ['good-checkout-offline/ciclo.js', 'girassol-backup-offline/ciclo.js', 'amb-checkout-offline/ciclo.js']) {
    const s = require('./_fonte-ciclo').ler(raiz, arq);   /* 30/10: o ciclo como a empresa o roda (peça única) */
    assert.ok(/require\('\.\.\/lib\/checkout\/etiqueta-madeira'\)\.etiquetaMadeiraNoCiclo\(\{ dir, ped, nf, mmEtq \}\)/.test(s), arq + ': não usa a peça');
    assert.ok(!/pdfPorBatch\(regMM\.batch\)/.test(s), arq + ': sobrou a cópia antiga (só o PDF)');
    assert.ok(/if \(!_mm\.ok && _mm\.motivo\) _motivoEtq = _mm\.motivo;/.test(s), arq + ': o motivo não vai pro card');
  }
  /* Codex #729: a impressão em A4 (/etiqueta-pdf) com a etiqueta só em ZPL — converte com o zplParaPdf do A4 e guarda */
  { const conv = []; const zplParaPdf = async (z) => { conv.push(z); return PDF2; };
    // ZPL que o ciclo guardou → converte, guarda o PDF; o PDF com token nem é chamado
    let d2 = novoDir(); fs.writeFileSync(path.join(d2, ARQ_ZPL), ZPL2);
    let m2 = mapa({ lote: '304893', pedidos: ['10051765'], zpl: null, pdf: null });
    let p2 = await pdfDaEtiquetaMadeira({ dir: d2, snap: { marketplace: 'madeira', numero_loja: '10051765', nf: { numero: '080809' } }, mmEtq: m2, zplParaPdf });
    const { PDFDocument } = require('pdf-lib');
    assert.ok(p2 && conv.length === 2 && conv[0] === '^XA^FDvol1^FS^XZ' && conv[1] === '^XA^FDvol2^FS^XZ', 'A4: não converteu cada volume do ZPL do ciclo (Labelary /0/ só traz o 1º)');
    assert.strictEqual((await PDFDocument.load(p2)).getPageCount(), 4, 'A4: o PDF não juntou os volumes (2 volumes × 2 páginas do mock)');
    // um volume falhou na conversão → não guarda PDF incompleto
    { const d3 = novoDir(); fs.writeFileSync(path.join(d3, ARQ_ZPL), ZPL2); let n = 0;
      const p3 = await pdfDaEtiquetaMadeira({ dir: d3, snap: { marketplace: 'madeira', numero_loja: '10051765' }, mmEtq: mapa({ lote: '304893', pedidos: ['10051765'], zpl: null, pdf: null }), zplParaPdf: async () => (++n === 1 ? PDF2 : null) });
      assert.ok(p3 === null && !fs.existsSync(path.join(d3, ARQ_PDF)), 'A4: guardou PDF com volume faltando'); }
    assert.ok(fs.existsSync(path.join(d2, ARQ_PDF)) && !m2.log.some(l => l[0] === 'pdf'), 'A4: não guardou o PDF ou chamou o PDF com token');
    // sem nada guardado: ZPL público → converte (e guarda os dois)
    d2 = novoDir(); m2 = mapa({ lote: '304893', nfs: ['80809'], zpl: ZPL2, pdf: null });
    p2 = await pdfDaEtiquetaMadeira({ dir: d2, snap: { marketplace: 'madeira', numero_loja: 'x', nf: { numero: '080809' } }, mmEtq: m2, zplParaPdf });
    assert.ok(p2 && fs.existsSync(path.join(d2, ARQ_ZPL)) && fs.existsSync(path.join(d2, ARQ_PDF)), 'A4: sem cache, não buscou o ZPL público (com a NF sem zero)');
    // ZPL indisponível → PDF com token por último
    d2 = novoDir(); m2 = mapa({ lote: '304893', pedidos: ['10051765'], zpl: null, pdf: PDF2 });
    p2 = await pdfDaEtiquetaMadeira({ dir: d2, snap: { marketplace: 'madeira', numero_loja: '10051765' }, mmEtq: m2, zplParaPdf });
    assert.ok(p2 && m2.log.some(l => l[0] === 'pdf'), 'A4: sem ZPL, não tentou o PDF com token');
    // outro canal: não é com ela
    assert.strictEqual(await pdfDaEtiquetaMadeira({ dir: d2, snap: { marketplace: 'ml' }, mmEtq: m2, zplParaPdf }), null);
    const fe = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'etiquetas.js'), 'utf8');
    assert.ok(/require\('\.\/etiqueta-madeira'\)\.pdfDaEtiquetaMadeira\(\{ dir, snap, mmEtq: mmEtiquetas, zplParaPdf \}\)/.test(fe), 'o A4 (/etiqueta-pdf) não usa a peça do Madeira');
    assert.ok(!/mmEtiquetas\.pdfPorBatch\(reg\.batch\)/.test(fe), 'sobrou o A4 dependendo só do PDF com token'); }

  // arquivo: a finalização copia o ZPL do Madeira (o A4 arquivado converte dele)
  /* 17/11 (montarCheckout, passo 14): o arquivo.js das três é a fachada da peça lib/checkout/arquivo-empresa — o ZPL é copiado lá
     (e o scripts/teste-arquivo-empresa.js prova, rodando, que a cópia acontece nas três) */
  assert.ok(require('../lib/checkout/copia-reimpressao').documentos('ZPL').includes('etiqueta-correios.zpl') && /require\('\.\/copia-reimpressao'\)\.copiar\(/.test(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'arquivo-empresa.js'), 'utf8')),
    'lib/checkout/arquivo-empresa.js: não arquiva o ZPL do Madeira');
  for (const [arq, emp] of [['good-checkout-offline/arquivo.js', 'good'], ['girassol-backup-offline/arquivo.js', 'girassol'], ['amb-checkout-offline/arquivo.js', 'amb']])
    assert.ok(fs.readFileSync(path.join(raiz, arq), 'utf8').includes("require('../lib/checkout/arquivo-empresa').criar({ empresa: '" + emp + "',"), arq + ': não arquiva pela peça (o ZPL do Madeira)');

  /* ═══ 16/12/2026 — auditoria do Codex ═══ */
  limparBackoff();
  /* A036: lote com DOIS pedidos — o arquivo é do lote inteiro: nada vai pro cache de nenhum dos dois, o card pede conferência,
     e o cache antigo (de antes do conserto, com o lote inteiro) sai do caminho */
  { const ZPL_AB = '^XA^FDpedidoA^FS^XZ\n^XA^FDpedidoB^FS^XZ\n';
    const dA = novoDir(), dB = novoDir();
    fs.writeFileSync(path.join(dB, ARQ_ZPL), ZPL_AB);   /* o B já tinha o lote inteiro guardado (versão anterior) */
    const mA = mapa({ lote: 'P', pedidos: ['A'], nPedidos: 2, zpl: ZPL_AB }), mB = mapa({ lote: 'P', pedidos: ['B'], nPedidos: 2, zpl: ZPL_AB });
    const rA = await etiquetaMadeiraNoCiclo({ dir: dA, ped: { numeroLoja: 'A' }, nf: null, mmEtq: mA });
    const rB = await etiquetaMadeiraNoCiclo({ dir: dB, ped: { numeroLoja: 'B' }, nf: null, mmEtq: mB });
    for (const [rr, dd, nome] of [[rA, dA, 'A'], [rB, dB, 'B']]) {
      assert.ok(!rr.ok && rr.conferir === true && /tem 2 pedidos juntos/.test(rr.motivo), 'Codex A036: o pedido ' + nome + ' ficou com a etiqueta do lote inteiro: ' + JSON.stringify(rr));
      assert.ok(!fs.existsSync(path.join(dd, ARQ_ZPL)) && !fs.existsSync(path.join(dd, ARQ_PDF)), 'Codex A036: o lote inteiro ficou no cache do pedido ' + nome);
    }
    assert.ok(fs.readdirSync(dB).some((f) => f.startsWith(ARQ_ZPL + '.defeito-')), 'o cache antigo (lote inteiro) fica ao lado, pra diagnóstico');
    assert.ok(!mA.log.some((l) => l[0] === 'zpl' || l[0] === 'pdf'), 'lote de vários pedidos nem baixa');
    assert.strictEqual(await pdfDaEtiquetaMadeira({ dir: dA, snap: { marketplace: 'madeira', numero_loja: 'A' }, mmEtq: mA, zplParaPdf: async () => PDF2 }), null, 'Codex A036: o A4 não sai com o lote inteiro');
    /* vários volumes do MESMO pedido (lote de um pedido só) seguem como sempre */
    const dC = novoDir();
    const rC = await etiquetaMadeiraNoCiclo({ dir: dC, ped: { numeroLoja: 'C' }, nf: null, mmEtq: mapa({ lote: 'Q', pedidos: ['C'], nPedidos: 1, zpl: ZPL_AB }) });
    assert.ok(rC.ok && rC.volumes === 2, 'dois volumes do mesmo pedido continuam dois volumes'); }

  /* Codex #1362: a guarda das portas de impressão */
  { const { barrarMadeira } = require('../lib/checkout/etiqueta-madeira');
    const d = novoDir(); fs.writeFileSync(path.join(d, ARQ_PDF), PDF2); fs.writeFileSync(path.join(d, ARQ_ZPL), ZPL2);
    const mmV = mapa({ lote: 'AB', pedidos: ['A'], nPedidos: 2 });
    assert.strictEqual(barrarMadeira({ dir: d, snap: { marketplace: 'ml', numero_loja: 'A' }, mmEtq: mmV }), null, 'outro canal: a guarda não mexe');
    assert.ok(/tem 2 pedidos/.test(barrarMadeira({ dir: d, snap: { marketplace: 'madeira', numero_loja: 'A' }, mmEtq: mmV }) || ''), 'Codex #1362: a guarda não barrou o lote de vários pedidos');
    assert.ok(!fs.existsSync(path.join(d, ARQ_PDF)) && !fs.existsSync(path.join(d, ARQ_ZPL)), 'a guarda tira os dois arquivos do caminho');
    fs.writeFileSync(path.join(d, ARQ_PDF), PDF2);
    assert.strictEqual(barrarMadeira({ dir: d, snap: { marketplace: 'madeira', numero_loja: 'A' }, mmEtq: mapa({ lote: 'A1', pedidos: ['A'], nPedidos: 1 }) }), null, 'lote de um pedido: liberado');
    assert.ok(fs.existsSync(path.join(d, ARQ_PDF)), 'liberado: o arquivo fica');
    /* Codex #1362: a etiqueta ANEXADA pelo admin (o conserto do lote de vários) é a deste pedido — nem a guarda nem o ciclo a tiram */
    assert.strictEqual(barrarMadeira({ dir: d, snap: { marketplace: 'madeira', numero_loja: 'A', etiqueta_anexada: true }, mmEtq: mmV }), null, 'Codex #1362: a guarda barrou a etiqueta anexada pelo admin');
    assert.ok(fs.existsSync(path.join(d, ARQ_PDF)), 'a anexada ficou no lugar');
    fs.writeFileSync(path.join(d, 'pedido.json'), JSON.stringify({ etiqueta_anexada: true }));
    const ra = await etiquetaMadeiraNoCiclo({ dir: d, ped: { numeroLoja: 'A' }, nf: null, mmEtq: mmV });
    assert.ok(ra.ok && ra.via === 'cache-pdf' && fs.existsSync(path.join(d, ARQ_PDF)), 'Codex #1362: o ciclo tirou do caminho a etiqueta anexada pelo admin: ' + JSON.stringify(ra)); }

  /* A037: a NF 88 nunca usa a etiqueta da NF 51 — o lote achado pelo pedido é de OUTRA NF, ou pedido e NF apontam lotes diferentes */
  { const d = novoDir();
    const r1 = await etiquetaMadeiraNoCiclo({ dir: d, ped: { numeroLoja: '88' }, nf: { numero: '88' }, mmEtq: mapa({ lote: 'L51', pedidos: ['88'], nfDoLote: '51', zpl: ZPL2 }) });
    assert.ok(!r1.ok && r1.conferir && /é da NF 51, não da 88/.test(r1.motivo) && !fs.existsSync(path.join(d, ARQ_ZPL)), 'Codex A037: a NF 88 usou a etiqueta da NF 51: ' + JSON.stringify(r1));
    /* Codex #1362: com a etiqueta da NF 51 JÁ guardada, a NF 88 não a aceita do cache — vai pra conferência e o cache sai */
    const dg = novoDir(); fs.writeFileSync(path.join(dg, ARQ_ZPL), ZPL2);
    const rg = await etiquetaMadeiraNoCiclo({ dir: dg, ped: { numeroLoja: '88' }, nf: { numero: '88' }, mmEtq: mapa({ lote: 'L51', pedidos: ['88'], nfDoLote: '51', zpl: ZPL2 }) });
    assert.ok(!rg.ok && rg.conferir && !fs.existsSync(path.join(dg, ARQ_ZPL)), 'Codex #1362: o cache da NF 51 valeu pra NF 88: ' + JSON.stringify(rg));
    const { loteDoPedido } = require('../lib/checkout/etiqueta-madeira');
    const fake = { acharLotePorPedido: (c) => (c === 'A1' ? { batch: 'X', nf: null } : null), acharLotePorNf: (n) => (String(n).replace(/^0+/, '') === '88' ? { batch: 'Y', nf: '88' } : null) };
    const c2 = loteDoPedido(fake, 'A1', '088');
    assert.ok(!c2.reg && /lote X e a NF 088 pro lote Y/.test(c2.conflito), 'Codex A037: pedido e NF em lotes diferentes não pode escolher um: ' + JSON.stringify(c2));
    assert.strictEqual(loteDoPedido(fake, 'outro', '0088').reg.batch, 'Y', 'pela NF (sem zero) quando o pedido não está no mapa'); }

  /* A041: arquivo cortado não é etiqueta — o cache defeituoso sai do caminho e baixa de novo; download cortado não é aceito */
  { const d = novoDir();
    fs.writeFileSync(path.join(d, ARQ_ZPL), '^XA^FDvol1^FS^XZ\n^XA^FDvol2');   /* cortado no 2º volume */
    let mm = mapa({ lote: 'T', pedidos: ['T1'], zpl: ZPL2 });
    let rr = await etiquetaMadeiraNoCiclo({ dir: d, ped: { numeroLoja: 'T1' }, nf: null, mmEtq: mm });
    assert.ok(rr.ok && rr.via === 'zpl' && rr.volumes === 2, 'Codex A041: o ZPL cortado valeu como 1 volume em vez de baixar de novo: ' + JSON.stringify(rr));
    assert.ok(fs.readdirSync(d).some((f) => f.startsWith(ARQ_ZPL + '.defeito-')), 'o cortado fica ao lado pra diagnóstico');
    const d2 = novoDir();
    fs.writeFileSync(path.join(d2, ARQ_PDF), Buffer.from('%PDF-1.4\n%cortad'));   /* 17 bytes, começa certo */
    mm = mapa({ lote: 'T2', pedidos: ['T2'], zpl: null, pdf: PDF2 });
    rr = await etiquetaMadeiraNoCiclo({ dir: d2, ped: { numeroLoja: 'T2' }, nf: null, mmEtq: mm });
    assert.ok(rr.ok && rr.via === 'pdf' && rr.volumes === 2, 'Codex A041: o PDF cortado do cache valeu: ' + JSON.stringify(rr));
    limparBackoff();
    const d3 = novoDir();
    mm = mapa({ lote: 'T3', pedidos: ['T3'], zpl: '^XA^FDvol1^FS^XZ^XA^FDcortado', pdf: Buffer.from('%PDF-1.4\n%cortad') });
    rr = await etiquetaMadeiraNoCiclo({ dir: d3, ped: { numeroLoja: 'T3' }, nf: null, mmEtq: mm });
    assert.ok(!rr.ok && !fs.existsSync(path.join(d3, ARQ_ZPL)) && !fs.existsSync(path.join(d3, ARQ_PDF)), 'Codex A041: download cortado virou etiqueta: ' + JSON.stringify(rr));
    limparBackoff(); }

  console.log('ok — etiqueta do Madeira no ciclo: ZPL público primeiro (o PDF com token de reserva), NF sem zero, motivo no card — nas três; lote de vários pedidos vai pra conferência, pedido e NF por índices separados, e só arquivo inteiro vale');
  process.exit(0);
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
