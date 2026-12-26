'use strict';
/* 25/12/2026 — a mensagem do envio no Financeiro fala do arquivo que a pessoa subiu, pelo nome. O dono: "eu subi 1 só arquivo e retornou assim: 2 já estavam aqui …
   tem q falar, arquivo tal upado, já tinha sido upado antes, repetido" e "todas vendas, valores, status?". A tela de produção, com as respostas da rota. */
const assert = require('assert');
const h = require('../lib/checkout/painel/financas').renderizar({ LOGO: 'x', PREFIXO: '/g', NOME: 'L' }), js = h.slice(h.indexOf('<script>') + 8, h.lastIndexOf('</script>'));
const d = (nome, situacao, x) => Object.assign({ nome, situacao, avisos: [], tipo: 'relatorio', origem: 'magalu', de: '2026-12', ate: '2026-12' }, x);
async function envia(respostas, arquivos, docs) {
  const els = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', click() {} }), fila = respostas.slice();
  const { enviar } = new Function('document', 'location', 'history', 'fetch', 'addEventListener', 'matchMedia', js + '\nreturn { enviar };')({ getElementById: el, addEventListener() {}, body: { classList: { add() {}, remove() {} } } }, { search: '', pathname: '/g/financas' }, { replaceState() {} },
    async (u) => { const x = u.startsWith('/g/financas-ler') ? { ok: true, ano: '2026', anos: ['2026'], hoje: '2026-12', origens: {}, tipos: {}, docs: docs || [], quadro: [], tirados: [], magalu: null } : fila.shift(); return { status: x.ok ? 200 : 400, json: async () => x }; }, () => {}, () => ({ matches: false }));
  await new Promise((k) => setTimeout(k, 15)); await enviar(arquivos.map((name) => ({ name, size: name === 'gigante.pdf' ? 41 * 1024 * 1024 : name === 'nada.pdf' ? 0 : 9 })));
  const limpo = (s) => s.replace(/<\/?(span|b|ul|summary)[^>]*>/g, '').replace(/<\/li>/g, '').split('<li>').map((x) => x.trim()).filter(Boolean).slice(1), msg = Object.values(els).find((e) => /guardado|repetido|problema|servidor/.test(e.textContent)) || {};
  return { linhas: limpo(els.resultado.innerHTML), msg: msg.textContent, classe: msg.className, html: els.resultado.innerHTML, lista: els.lista.innerHTML, aberto: els.resultado.open };
}
(async () => {
  const par = (s, x) => [d('pedidos.csv', s, x), d('pacotes.csv', s, x)];
  /* o caso dele: um zip repetido é UM arquivo repetido */
  let r = await envia([{ ok: true, arquivos: par('ja'), vendas: null }], ['novembro.zip']);
  assert.deepStrictEqual([r.linhas, r.msg, r.aberto, /erro/.test(r.classe)], [['novembro.zip: repetido, já tinha subido antes. Nada mudou'], '1 repetido', true, false]);
  /* o zip novo diz o mês e o que mudou nas vendas */
  r = await envia([{ ok: true, arquivos: par('guardado'), vendas: { novas: 1234, mudaram: 1 } }], ['dezembro.zip']); assert.deepStrictEqual([r.linhas, r.msg], [['dezembro.zip: guardado (2 arquivos de dentro, dez/2026). Vendas do Magalu: 1.234 novas, 1 atualizada'], '1 arquivo guardado']);
  r = await envia([{ ok: true, arquivos: par('guardado'), vendas: { novas: 0, mudaram: 0 } }], ['dezembro.zip']); assert.ok(/conferi todas, nenhuma nova e nada mudou$/.test(r.linhas[0]), r.linhas[0]);
  /* vários de uma vez: cada um com o seu nome, e o arquivo solto não fala de "dentro" */
  r = await envia([{ ok: true, arquivos: [d('a.pdf', 'guardado', { tipo: 'guia' })], vendas: null }, { ok: true, arquivos: par('ja'), vendas: null }, { ok: false, erro: 'o arquivo veio vazio' }, { ok: true, arquivos: [], vendas: null }, { ok: true, arquivos: [d('x.csv', 'guardado'), d('y.csv', 'ja'), d('z<.csv', 'recusado', { erro: 'veio vazio' })], vendas: null }],
    ['a.pdf', 'b.zip', 'c<.csv', 'gigante.pdf', 'nada.pdf', 'oco.zip', 'misto.zip']);
  assert.deepStrictEqual(r.linhas, ['c&lt;.csv: não entrou: o arquivo veio vazio', 'gigante.pdf: não entrou: passa de 40 MB', 'nada.pdf: não entrou: está vazio', 'oco.zip: não entrou: o zip está vazio', 'misto.zip: guardado (1 arquivo de dentro, dez/2026), 1 de dentro já tinha subido antes', 'z&lt;.csv, de dentro dele: veio vazio', 'a.pdf: guardado (dez/2026)', 'b.zip: repetido, já tinha subido antes. Nada mudou']);
  assert.deepStrictEqual([r.msg, /erro/.test(r.classe), /<\.csv|c<\./.test(r.html)], ['1 arquivo guardado, 1 repetido, 5 com problema', true, false]);
  /* (Codex #1926) nada do zip entrou: cada arquivo de dentro com o motivo dele */
  r = await envia([{ ok: true, arquivos: [d('g.csv', 'recusado', { erro: 'passa de 25 MB' }), d('n.zip', 'recusado', { erro: 'zip dentro de zip' })], vendas: null }], ['ruim.zip']); assert.deepStrictEqual([r.linhas, r.msg], [['ruim.zip: não entrou', 'g.csv, de dentro dele: passa de 25 MB', 'n.zip, de dentro dele: zip dentro de zip'], '1 com problema']);
  /* o que falta a pessoa resolver aparece; o repetido que ela tinha tirado diz onde está */
  r = await envia([{ ok: true, arquivos: [d('solto.csv', 'guardado', { de: null, ate: null })], vendas: null }, { ok: true, arquivos: [d('t.pdf', 'ja', { tirado: true })], vendas: null }], ['solto.csv', 't.pdf']);
  assert.deepStrictEqual(r.linhas, ['solto.csv: guardado (sem mês)', 'não sei de que mês é', 't.pdf: repetido, já tinha subido antes', 'está em "arquivos tirados" e não conta. Pra usar de novo, volte ele por lá']);
  /* (Codex #1926) o tirado no meio dos outros também é dito, pelo nome */
  for (const s of ['ja', 'guardado']) { r = await envia([{ ok: true, arquivos: [d('vivo.csv', s), d('fora<.csv', 'ja', { tirado: true })], vendas: null }], ['m.zip']); assert.strictEqual(r.linhas[1], 'fora&lt;.csv, de dentro dele: está em "arquivos tirados" e não conta. Pra usar de novo, volte ele por lá'); }
  /* (Codex #1926) muitos arquivos: o que deu problema vem primeiro e nenhum some */
  { const nomes = Array.from({ length: 230 }, (_, i) => 'n' + i + '.csv'); r = await envia(nomes.map((x, i) => (i === 229 ? { ok: false, erro: 'tipo não aceito' } : { ok: true, arquivos: [d(x, 'guardado')], vendas: null })), nomes); assert.deepStrictEqual([r.linhas.length, r.linhas[0], r.linhas[1]], [230, 'n229.csv: não entrou: tipo não aceito', 'n0.csv: guardado (dez/2026)']); }
  /* o servidor caiu no meio: para, e diz o que já tinha entrado */
  r = await envia([{ ok: true, arquivos: [d('a.pdf', 'guardado')], vendas: null }, { ok: false, erro: 'o servidor não respondeu' }], ['a.pdf', 'b.pdf']); assert.deepStrictEqual([r.msg, r.linhas.length], ['o servidor não respondeu. Antes disso: 1 arquivo guardado', 1]);
  /* a lista: o aviso velho do nome some no relatório do Magalu (a data do nome é a de quando foi baixado) e fica nos outros; os botões vão juntos */
  { const doc = (id, origem, tipo, avisos) => ({ id, rev: 1, nome: id + '.csv', de: '2026-11', ate: '2026-11', origem, tipo, bytes: 1, avisos, obs: '', geral: false }), velho = 'o nome diz 12/2026, mas as datas de dentro são de 11/2026: guardei pelas datas';
    const { lista } = await envia([{ ok: true, arquivos: [d('a.pdf', 'guardado')], vendas: null }], ['a.pdf'], [doc('F1', 'magalu', 'relatorio', [velho, 'outro aviso']), doc('F2', 'magalu-pay', 'extrato', [velho])]); const [, um, dois] = lista.split('<div class="it">');
    assert.deepStrictEqual([um.includes('o nome diz'), um.includes('outro aviso'), dois.includes('o nome diz')], [false, true, true]); assert.ok(/<span class="bt"><a [^>]*>⬇<\/a><button[^>]*data-ed="F1"[^>]*>✏️<\/button><button[^>]*data-tirar="F1"[^>]*>✕<\/button><\/span>/.test(um), um); }
  /* 26/12 — o ✏️ do resultado abre ALI. O dono: "mostra esse lápis mas não deixa eu editar lá em cima. e nem deixa eu dizer de qual marketplace é aquilo" */
  { const ORI = { magalu: 'Magalu', outro: 'Outro' }, TIP = { nf: 'Nota fiscal', relatorio: 'Relatório', outro: 'Outro' }, docs = [{ id: 'F1', rev: 3, nome: '6b2f<.xlsx', de: null, ate: null, origem: 'outro', tipo: 'outro', bytes: 1, avisos: [], obs: '', geral: false }, { id: 'F2', rev: 1, nome: 'da empresa.pdf', de: null, ate: null, origem: 'magalu', tipo: 'nf', bytes: 1, avisos: [], obs: '', geral: true }];
    const els = {}, ouve = {}, idas = [], el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', click() {} }); let falha = false;
    const { enviar } = new Function('document', 'location', 'history', 'fetch', 'addEventListener', 'matchMedia', js + '\nreturn { enviar };')({ getElementById: el, addEventListener: (t, f) => { ouve[t] = f; }, body: { classList: { add() {}, remove() {} } } }, { search: '', pathname: '/g/financas' }, { replaceState() {} }, async (u, op) => {
      if (u.startsWith('/g/financas-ler')) return { status: 200, json: async () => ({ ok: true, ano: '2026', anos: ['2026'], hoje: '2026-12', origens: ORI, tipos: TIP, docs: JSON.parse(JSON.stringify(docs)), quadro: [], tirados: [], magalu: null }) };
      if (u.startsWith('/g/financas-mudar')) { const c = JSON.parse(op.body); idas.push(c); if (falha) return { status: 409, json: async () => ({ ok: false, erro: 'alguém mudou' }) }; Object.assign(docs[0], { rev: 4, origem: c.origem, tipo: c.tipo, de: c.de, ate: c.ate }); return { status: 200, json: async () => ({ ok: true, doc: Object.assign({}, docs[0]) }) }; }
      return { status: 200, json: async () => ({ ok: true, vendas: null, arquivos: [d('6b2f<.xlsx', 'guardado', { id: 'F1', de: null, ate: null, origem: 'outro', tipo: 'outro' })] }) }; }, () => {}, () => ({ matches: false }));
    const espera = () => new Promise((k) => setTimeout(k, 15)), clica = (id, data) => { const b = { id: id || '', dataset: data || {} }; ouve.click({ target: { closest: () => b }, preventDefault() {} }); }, lapis = '<button type="button" data-ed="F1" data-cima="1"';
    await espera(); await enviar([{ name: '6b2f<.xlsx', size: 9 }]); let c = els.resultado.innerHTML; assert.ok(c.includes('não sei de quem é, o que é nem de que mês é ' + lapis) && c.includes('guardado</span> (sem mês)') && !c.includes('<form') && !c.includes('6b2f<'), c);
    assert.ok(/1 arquivo sem mês: não aparece no quadro\. <a href="#" id="versoltos">/.test(els.quadro.innerHTML), els.quadro.innerHTML);
    /* o lápis de cima abre o formulário em cima (e não na lista); o da lista, na lista; cancelar fecha */
    clica('', { ed: 'F1', cima: '1' }); assert.ok(/<form class="ed" data-id="F1">.*name="origem".*name="tipo".*name="de"/.test(els.resultado.innerHTML)); clica('versoltos'); assert.ok(!els.lista.innerHTML.includes('<form') && /data-ed="F1">✏️ Dizer de que mês é</.test(els.lista.innerHTML)); clica('desiste'); assert.ok(!els.resultado.innerHTML.includes('<form') && els.resultado.innerHTML.includes(lapis));
    clica('', { ed: 'F1' }); assert.ok(els.lista.innerHTML.includes('<form') && !els.resultado.innerHTML.includes('<form')); clica('desiste');
    /* salvar: a linha de cima passa a dizer o que foi dito, e o que falhou continua pedindo */
    const salva = async () => { clica('', { ed: 'F1', cima: '1' }); const e = { origem: { value: 'magalu' }, tipo: { value: 'nf' }, de: { value: '2026-11' }, ate: { value: '' }, obs: { value: '' }, geral: { checked: false } }; ouve.submit({ target: { closest: () => ({ dataset: { id: 'F1' }, elements: e }) }, preventDefault() {} }); await espera(); };
    falha = true; await salva(); assert.ok(els.msg.textContent === 'alguém mudou' && !els.resultado.innerHTML.includes('nov/2026')); falha = false; await salva(); c = els.resultado.innerHTML;
    assert.deepStrictEqual(idas[1], { id: 'F1', rev: 3, acao: 'mudar', origem: 'magalu', tipo: 'nf', geral: false, de: '2026-11', ate: '2026-11', obs: '' }); assert.ok(c.includes('guardado</span> (Magalu · Nota fiscal, nov/2026)') && !c.includes('não sei') && !c.includes('<form'), c); assert.ok(!els.quadro.innerHTML.includes('sem mês') && els.quadro.innerHTML.includes('1 da empresa'), els.quadro.innerHTML); }
  console.log('✓ teste-financas-envio: a mensagem do envio fala do arquivo que a pessoa subiu, pelo nome');
})().catch((e) => { console.error(e); process.exit(1); });
