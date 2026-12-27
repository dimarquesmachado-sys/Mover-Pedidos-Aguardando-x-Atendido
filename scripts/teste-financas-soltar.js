'use strict';
/* 27/12/2026 — arrastar e soltar no Financeiro. O dono: "cria uma possibilidade de arrastar tb os arquivos lá pra dentro, ao invés de só abrir a pastinha … Assim arrasto tb e jogo tudo la dentro de uma área".
   A tela de produção, com o que o navegador entrega ao soltar: arquivos soltos, pastas (e pastas delas), o lixo do Windows e do Mac, e o que falha no meio. */
const assert = require('assert');
const h = require('../lib/checkout/painel/financas').renderizar({ LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' }), js = h.slice(h.indexOf('<script>') + 8, h.lastIndexOf('</script>'));
const arq = (name) => ({ name, size: 9 }), eArq = (name, ruim) => ({ name, isDirectory: false, file: (ok, nao) => (ruim ? nao(new Error('x')) : ok(arq(name))) });
/* o navegador entrega a pasta aos poucos (de 100 em 100) e diz que acabou com uma lista vazia */
const ePasta = (name, filhos, o) => ({ name, isDirectory: true, createReader: () => { let i = 0; return { readEntries: (ok, nao) => setTimeout(() => { if (o && o.ruim) return nao(new Error('x')); const l = filhos.slice(i, i + 100); i += 100; ok(l); }, 0) }; } });
const solta = (entradas, o) => ({ types: ['Files'], files: entradas.map((e) => arq(e.name)), items: (o && o.semItens) ? undefined : entradas.map((e) => ({ kind: 'file', webkitGetAsEntry: () => e })) });
async function abre(o) {
  const els = {}, ouve = {}, doc = {}, foram = [], corpo = new Set(), subiu = [], el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', cliques: 0, click() { this.cliques++; } });
  new Function('document', 'location', 'history', 'fetch', 'addEventListener', 'matchMedia', js)({ getElementById: el, querySelectorAll: () => [], addEventListener: (n, f) => { doc[n] = f; }, body: { classList: { add: (c) => corpo.add(c), remove: (c) => corpo.delete(c) } } }, { search: '', pathname: '/g/financas' }, { replaceState() {} },
    async (u, op) => { foram.push(u); if (o && o.cai && o.cai(u)) throw new Error('caiu'); if (o && o.trava && u.startsWith(o.trava)) await o.ate; if (u.startsWith('/g/financas-enviar')) subiu.push(JSON.parse(decodeURIComponent(op.headers['x-financas'])).nome);
      const x = u.startsWith('/g/financas-ler') ? Object.assign({ ok: true, ano: '2026', anos: ['2026'], hoje: '2026-12', origens: {}, tipos: {}, docs: [], quadro: [], tirados: [], magalu: null }, o && o.ler) : { ok: true, arquivos: [{ nome: 'x', situacao: 'guardado', avisos: [], origem: 'magalu', tipo: 'relatorio', de: '2026-12', ate: '2026-12' }], vendas: null }; return { status: 200, json: async () => x }; },
    (t, f) => { ouve[t] = f; }, () => ({ matches: false }));
  const ev = (dt, x) => Object.assign({ dataTransfer: dt, parou: false, preventDefault() { this.parou = true; } }, x); await new Promise((k) => setTimeout(k, 10));
  return { els, corpo, subiu, ouve, doc, foram, ev, espera: (ms) => new Promise((k) => setTimeout(k, ms || 40)) };
}
(async () => {
  let t = await abre(), e;
  /* a faixa existe, abre a janela de escolher, e a tela diz em que empresa vai cair */
  assert.ok(/<button type="button" id="soltar">📥 Arraste os arquivos pra cá/.test(h) && /Solte aqui pra guardar no Financeiro da Loja/.test(h)); t.els.soltar.onclick(); assert.strictEqual(t.els.arquivos.cliques, 1);
  /* com arquivo no ar a tela avisa; com texto ou link, nem se mexe */
  t.ouve.dragover(e = t.ev({ types: ['Files'] })); assert.deepStrictEqual([e.parou, t.corpo.has('solta')], [true, true]); t.ouve.dragleave({ relatedTarget: {} }); assert.ok(t.corpo.has('solta'), 'passar por cima de um botão não é sair da tela'); t.ouve.dragleave({ relatedTarget: null }); assert.ok(!t.corpo.has('solta'));
  t.ouve.dragover(e = t.ev({ types: ['text/plain'] })); assert.deepStrictEqual([e.parou, t.corpo.has('solta')], [false, false]); await t.ouve.drop(e = t.ev({ types: ['text/plain'], files: [], items: [] })); assert.deepStrictEqual([e.parou, t.subiu], [false, []]);
  /* vários arquivos soltos; e o navegador que não sabe de pastas */
  t.ouve.dragover(t.ev({ types: ['Files'] })); await t.ouve.drop(t.ev(solta([eArq('a.pdf'), eArq('b.zip')]))); await t.espera(); assert.deepStrictEqual([t.subiu, t.corpo.has('solta')], [['a.pdf', 'b.zip'], false]);
  t = await abre(); await t.ouve.drop(t.ev(solta([eArq('c.pdf')], { semItens: true }))); await t.espera(); assert.deepStrictEqual(t.subiu, ['c.pdf']);
  /* a pasta: tudo de dentro, as pastas dela também, mais de 100 (o navegador entrega em partes), sem o lixo do sistema */
  t = await abre(); const cem = Array.from({ length: 130 }, (_, i) => eArq('n' + i + '.csv')); await t.ouve.drop(t.ev(solta([ePasta('2026', [ePasta('nov', cem), eArq('Thumbs.db'), eArq('.DS_Store'), ePasta('__MACOSX', [eArq('lixo')]), eArq('fim.pdf')]), eArq('solto.pdf')]))); await t.espera(400);
  assert.deepStrictEqual([t.subiu.length, t.subiu[0], t.subiu[129], t.subiu.slice(130)], [132, 'n0.csv', 'n129.csv', ['fim.pdf', 'solto.pdf']]);
  /* o que falha no meio não guarda metade calado: não abriu a pasta, um arquivo dela, vazia, ou arquivos demais */
  const diz = async (x) => { t = await abre(); await t.ouve.drop(t.ev(solta(x))); await t.espera(); return [t.els.msg.textContent, t.subiu.length]; }, ABRIR = 'Nada foi guardado: não consegui abrir a pasta que você soltou';
  assert.deepStrictEqual([await diz([ePasta('p', [], { ruim: true })]), await diz([ePasta('p', [eArq('a'), eArq('b', true)])]), await diz([ePasta('p', [])]), await diz([ePasta('p', Array.from({ length: 501 }, (_, i) => eArq('' + i)))])], [[ABRIR, 0], [ABRIR, 0], ['A pasta que você soltou está vazia', 0], ['Nada foi guardado: são mais de 500 arquivos de uma vez: mande em partes', 0]]);
  /* depois da falha, soltar de novo funciona */
  await t.ouve.drop(t.ev(solta([eArq('ok.pdf')]))); await t.espera(); assert.deepStrictEqual(t.subiu, ['ok.pdf']);
  /* soltou outra coisa enquanto a primeira ainda está indo (ou a pasta ainda está sendo lida): avisa, em vez de sumir com ela */
  let vai; t = await abre({ trava: '/g/financas-enviar', ate: new Promise((k) => { vai = k; }) }); t.ouve.drop(t.ev(solta([eArq('1.pdf')]))); await t.espera(); assert.deepStrictEqual([t.els.soltar.disabled, t.els.subir.disabled], [true, true]); await t.ouve.drop(t.ev(solta([eArq('2.pdf')]))); assert.ok(/Ainda estou guardando os outros/.test(t.els.msg.textContent)); vai(); await t.espera(); assert.deepStrictEqual([t.subiu, t.els.soltar.disabled], [['1.pdf'], false]);
  t = await abre(); const p1 = t.ouve.drop(t.ev(solta([ePasta('p', [eArq('p1.pdf')])]))); await t.ouve.drop(t.ev(solta([eArq('p2.pdf')]))); assert.ok(/Ainda estou guardando/.test(t.els.msg.textContent)); await p1; await t.espera(); assert.deepStrictEqual(t.subiu, ['p1.pdf']);
  /* (Codex #2157) a pasta sendo lida trava TODOS os jeitos de mandar: os botões, a janela de escolher que já estava aberta, e o "mandar pra" */
  { const S = { suspeitos: [{ id: 'F1', rev: 1, nome: 's.pdf', outra: { id: 'gi', nome: 'Outra', como: 'x' } }], empresas: [{ id: 'gi', nome: 'Outra', prefixo: '/x' }] }; t = await abre({ ler: S }); const lendo = t.ouve.drop(t.ev(solta([ePasta('p', [eArq('d1.pdf')])]))); assert.deepStrictEqual([t.els.soltar.disabled, t.els.subir.disabled], [true, true]);
    for (const outro of [() => { t.els.arquivos.files = [arq('escolhido.pdf')]; t.els.arquivos.onchange(); }, () => t.doc.click({ preventDefault() {}, target: { closest: () => ({ id: '', dataset: { manda: 'gi' } }) } }), () => t.doc.click({ preventDefault() {}, target: { closest: () => ({ id: '', dataset: { daqui: 'gi' } }) } })]) { t.els.msg.textContent = ''; outro(); assert.ok(/Ainda estou guardando os outros/.test(t.els.msg.textContent), String(outro)); }
    assert.strictEqual(t.els.arquivos.value, '', 'o mesmo arquivo pode ser escolhido de novo'); await lendo; await t.espera(); assert.deepStrictEqual([t.subiu, t.els.soltar.disabled, t.foram.filter((u) => /mudar|arquivo\?|^\/x/.test(u))], [['d1.pdf'], false, []]);
    t.els.arquivos.onchange(); await t.espera(); assert.deepStrictEqual(t.subiu, ['d1.pdf', 'escolhido.pdf']); }
  /* a lista não recarregou depois do envio: os botões não ficam presos */
  { let n = 0; t = await abre({ cai: (u) => u.startsWith('/g/financas-ler') && ++n > 1 }); await t.ouve.drop(t.ev(solta([eArq('q.pdf')]))); await t.espera(); assert.deepStrictEqual([t.subiu, t.els.soltar.disabled, t.els.subir.disabled], [['q.pdf'], false, false]); }
  /* a tela ainda abrindo */
  t = await abre({ trava: '/g/financas-ler', ate: new Promise((k) => { vai = k; }) }); await t.ouve.drop(t.ev(solta([eArq('cedo.pdf')]))); assert.deepStrictEqual([t.els.msg.textContent, t.subiu], ['A tela ainda está abrindo: solte de novo daqui a pouco', []]); vai(); await t.espera();
  console.log('✓ teste-financas-soltar: arrastar arquivos e pastas pro Financeiro guarda tudo, e o que não dá é dito');
})().catch((e) => { console.error(e); process.exit(1); });
