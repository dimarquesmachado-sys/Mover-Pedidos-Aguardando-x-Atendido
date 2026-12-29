'use strict';
/* A FOTO DO FINANCEIRO (29/12/2026 — lib/financas-foto, lib/financas-arquivo › daFoto, a rota /financas-foto e a tela). O dono: "Pq o sistema nao lê foto? Faz conseguir ler ué."
   Quem lê a foto é o navegador (public/comum/leitor-de-foto); aqui se prova o que o servidor faz com o texto, e a fila da tela. A: o que a leitura pode dizer · B: guardar e reconhecer ·
   C: o que não deu · D: a rota · E: a tela. Nomes, CNPJ, valores e códigos inventados. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const F = require('../lib/financas-arquivo'), FOTO = require('../lib/financas-foto'), T0 = Date.parse('2026-12-29T12:00:00Z'), HOJE = '2026-12';
const foto = (n) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('foto inventada numero ' + n)]), CEL = 'WhatsApp Image 2026-11-25 at 10.11.12.jpg';
/* os conferidores, contados aqui de outro jeito */
const dez = (s) => { let t = 0; [...s].reverse().forEach((c, i) => { let x = +c * (i % 2 ? 1 : 2); if (x > 9) x -= 9; t += x; }); return String((10 - t % 10) % 10); };
const onze = (s) => [...s].reverse().reduce((t, c, i) => t + +c * (2 + i % 8), 0) % 11;
const boleto = (fator) => { const livre = '1234567890123456789012345', c1 = '9999' + livre.slice(0, 5), c2 = livre.slice(5, 15), c3 = livre.slice(15), fim = fator + '0000012345', k = 11 - onze('9999' + fim + livre); return c1 + dez(c1) + c2 + dez(c2) + c3 + dez(c3) + (k > 9 ? 1 : k) + fim; };
const conta = (seg, base) => ('8' + seg + '6' + '0' + '00000012345' + '7777' + '2'.repeat(25)).match(/\d{11}/g).map((b) => b + (base === 11 ? 'x' : dez(b))).join(' ');
const conta11 = (seg) => ('8' + seg + '8' + '0' + '00000012345' + '7777' + '2'.repeat(25)).match(/\d{11}/g).map((b) => { const r = onze(b); return b + (r < 2 ? 0 : 11 - r); }).join(' ');
const AVISO = 'AVISO DE FÉRIAS\nCIDADE, 31 de Agosto de 2026\nSr.: FULANO DE TAL\nPeríodo Aquisitivo: 01/11/2024 - 31/10/2025\nPeríodo de Gozo: 30/09/2026 - 29/10/2026\nRetorno ao trabalho: 30/10/2026\npoderá ser recebida em 28/09/2026';
const RECIBO = 'AVISO E RECIBO DE FERIAS\nNOTIFICAÇÃO nome do empregado FULANO DE TAL\n01/11/2024 A 31/10/2025 30/09/2026 A 29/10/2026 = 30 Dias\nSalário Base: 1.000,00\nCiente, Data: 31/08/2026';

(async () => {
  /* ═══ A ═══ */
  assert.ok(FOTO.boletoConfere(boleto('1574')) && FOTO.contaConfere(conta('3').replace(/ /g, '')) && FOTO.contaConfere(conta11('2').replace(/ /g, '')));
  /* um número trocado em qualquer lugar do boleto ou da conta é pego */
  for (const [certo, confere] of [[boleto('1574'), FOTO.boletoConfere], [conta('3').replace(/ /g, ''), FOTO.contaConfere]]) for (let i = 1; i < certo.length; i++) assert.ok(!confere(certo.slice(0, i) + ((+certo[i] + 1) % 10) + certo.slice(i + 1)), 'passou com o ' + i + 'º trocado');
  assert.deepStrictEqual([FOTO.limpar('pague ' + boleto('1574') + ' já', HOJE), FOTO.limpar('pague ' + boleto('1574').replace('1574', '1674') + ' já', HOJE), FOTO.limpar('pague ' + conta('3') + ' já', HOJE)], ['pague ' + boleto('1574') + ' já', 'pague  …  já', 'pague ' + conta('3') + ' já']);
  /* o errado sai venha como vier (quebrado em linhas, com tabulação, com os pontos, com traço): o que a classificação aceitaria, aqui é conferido */
  { const e = boleto('1574').replace('1574', '1674'), q = [[0, 5], [5, 10], [10, 15], [15, 21], [21, 26], [26, 32], [32, 33], [33, 47]].map(([a, b]) => e.slice(a, b)); for (const x of [e, q.join(' ').replace(/^(\d+) (\d+) (\d+) (\d+) (\d+) (\d+)/, '$1.$2 $3.$4 $5.$6'), q.join('\n').replace(/^(\d+)\n(\d+)\n(\d+)\n(\d+)\n(\d+)\n(\d+)/, '$1.$2\n$3.$4\t$5.$6')]) { assert.ok(F.vencimentoDe(x), 'sem a conferência, este valeria'); assert.strictEqual(F.vencimentoDe(FOTO.limpar(x, HOJE)), null, x); } }
  { const e = conta('1').replace(/7777/, '7778'); for (const x of [e, e.replace(/ /g, '\n'), e.replace(/ /g, '')]) assert.ok(!/\d{11}/.test(FOTO.limpar(x, HOJE)), x); }
  /* a data que não existe, e a de um ano longe daqui, saem; a boa fica */
  assert.strictEqual(FOTO.limpar('a 31/02/2026 b 10/13/2026 c 10/10/2062 d 13/2026 e 08/2015 f 10/10/2026 g 08/2026 h 05/2027', HOJE), 'a … b … c 10/10/… d 13/2026 e 08/… f 10/10/2026 g 08/2026 h 05/2027');
  assert.strictEqual(FOTO.limpar('01-09-2062 2062-09-01 2026-02-31 31-02-2026 agosto de 2062 08 / 2062 | 2026-02-28 01-09-2026 agosto de 2026', HOJE), '01-09-… …-09-01 … … agosto de … 08 / … | 2026-02-28 01-09-2026 agosto de 2026');
  /* o extrato fotografado, com o ano lido errado: sem mês */
  { const p = async (a) => (await F.preparar({ nome: 'extrato Banco do Brasil.jpg', conteudo: foto('e'), daFoto: FOTO.limpar([1, 2, 3, 4].map((d) => '0' + d + '-09-' + a).join(' '), HOJE) })).de; assert.deepStrictEqual([await p('2062'), await p('2026')], [null, '2026-09']); }
  assert.deepStrictEqual([FOTO.legivel(AVISO, 92), FOTO.legivel(AVISO, 59), FOTO.legivel('ab cde 12 fgh', 95), FOTO.legivel(AVISO, NaN)], [true, false, false, false]);
  assert.deepStrictEqual([CEL, 'IMG_2026.jpg', 'IMG-20260901-WA0001.jpg', '20260901_101112.jpg', 'Screenshot 2026-09-01.png', 'image.png', 'férias setembro 2026.jpg', 'Imagem da conta 09-2026.jpg'].map(FOTO.nomeDeCelular), [true, true, true, true, true, true, false, false]);

  /* ═══ B ═══ */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foto-')), D = (n) => path.join(dir, n); let k = 0;
  const sobe = async (d, nome) => { const b = foto(++k), p = await F.preparar({ nome, conteudo: b }); return F.guardar(D(d), p, b, 'chefe', T0).doc; }, le = (d, id, texto, certeza = 92, casa) => F.daFoto(D(d), { id, texto, certeza }, T0, HOJE, casa), ficha = (x) => [x.origem, x.tipo, x.de, x.ate];
  { const x = await sobe('a', CEL); assert.deepStrictEqual([ficha(x), x.avisos, F.vaiLer(x), F.queFoto(x)], [['outro', 'outro', null, null], ['ainda não li esta foto: leio sozinho, com esta tela aberta'], true, true], 'a data do nome é a da foto, e não a do papel');
    const r = await le('a', x.id, AVISO); assert.deepStrictEqual([r.ok, r.mudou, ficha(r.doc), r.doc.avisos, r.doc.nome, r.doc.rev, F.queFoto(r.doc)], [true, true, ['contabilidade', 'folha', '2026-09', '2026-09'], ['li pela foto: confira se está certo'], CEL, 2, false]);
    /* o texto não fica guardado em lugar nenhum: tem nome e salário */
    assert.ok(!/FULANO|Aquisitivo/i.test(fs.readFileSync(D('a/financas/indice.json'), 'utf8')));
    /* a 2ª leitura da mesma foto (a tela aberta em dois aparelhos) não muda nada */
    assert.deepStrictEqual([(await le('a', x.id, 'outra coisa que se leu dela', 99)).mudou, F.lista(D('a')).docs[0].rev], [false, 2]); }
  { const x = await sobe('a', CEL); assert.deepStrictEqual(ficha((await le('a', x.id, RECIBO)).doc), ['contabilidade', 'folha', '2026-09', '2026-09']); }
  /* a data das férias lida errada quebra a conta dos dias: fica sem mês, e não num mês errado */
  { const x = await sobe('a', CEL), r = await le('a', x.id, AVISO.replace('30/09/2026 - 29', '30/03/2026 - 29')); assert.deepStrictEqual(ficha(r.doc), ['contabilidade', 'folha', null, null]); }
  { const x = await sobe('a', CEL), r = await le('a', x.id, 'Banco Inventado pagador loja beneficiário fornecedor vencimento valor autenticação mecânica documento ' + boleto('1574')); assert.deepStrictEqual(ficha(r.doc), ['fornecedor', 'boleto', '2026-09', '2026-09']); }
  /* o nome que a pessoa deu diz tudo: nem precisa ler. E o que diz só uma parte: a foto completa */
  { const x = await sobe('a', 'férias Fulano setembro 2026.jpg'); assert.deepStrictEqual([F.queFoto(x), x.avisos], [false, []]); assert.strictEqual((await le('a', x.id, AVISO)).mudou, false); }
  { const x = await sobe('a', 'férias Fulano.jpg'); assert.ok(F.queFoto(x)); assert.deepStrictEqual(ficha((await le('a', x.id, AVISO)).doc), ['contabilidade', 'folha', '2026-09', '2026-09']); }
  /* o que a pessoa já disse no ✏️ não é mexido, nem quando ela diz no meio da leitura */
  { const x = await sobe('a', CEL), indo = le('a', x.id, AVISO), m = F.mudar(D('a'), { id: x.id, rev: 1, acao: 'mudar', origem: 'fornecedor', tipo: 'nf', de: '2026-07' }, 'chefe', T0); assert.ok(m.ok, m.erro); const r = await indo; assert.deepStrictEqual([r.mudou, ficha(F.lista(D('a')).docs.find((d) => d.id === x.id))], [false, ['fornecedor', 'nf', '2026-07', '2026-07']]); }
  { const x = await sobe('a', CEL); { const m = F.mudar(D('a'), { id: x.id, rev: 1, acao: 'mudar', origem: 'fornecedor', tipo: 'outro', de: '2026-05' }, 'chefe', T0); assert.ok(m.ok, m.erro); } assert.strictEqual((await le('a', x.id, AVISO)).mudou, false, 'nem se ela só disse uma parte'); }
  /* o boleto com um número lido errado não diz o vencimento */
  { const x = await sobe('a', CEL), r = await le('a', x.id, 'Banco Inventado pagador loja beneficiário fornecedor vencimento valor autenticação mecânica documento ' + boleto('1574').replace('1574', '1674')); assert.deepStrictEqual(ficha(r.doc), ['outro', 'outro', null, null]); }
  /* a foto de papel de outra empresa fica à parte, como o PDF */
  { const x = await sobe('a', CEL), casa = { eu: 'a', empresas: [{ id: 'a', raiz: '11222333', nomes: ['Loja Aaa'], curtos: ['aaa'] }, { id: 'b', raiz: '44555666', nomes: ['Loja Bbb'], curtos: ['bbb'] }] }, r = await le('a', x.id, AVISO + '\nCNPJ 44.555.666/0001-81', 92, casa); assert.deepStrictEqual([r.doc.outra, r.doc.vista], [{ id: 'b', como: 'cnpj' }, F.VISTA]); }
  /* o nome dizia que era da outra, e o CNPJ de dentro diz que é daqui: volta a contar */
  { const casa = { eu: 'a', empresas: [{ id: 'a', raiz: '11222333', nomes: ['Loja Aaa'], curtos: ['aaa'] }, { id: 'b', raiz: '44555666', nomes: ['Loja Bbb'], curtos: ['bbb'] }] }, b = foto(++k), p = await F.preparar({ nome: 'bbb férias.jpg', conteudo: b, eu: casa.eu, empresas: casa.empresas }), x = F.guardar(D('a'), p, b, 'chefe', T0).doc; assert.strictEqual(x.outra.id, 'b'); const r = await le('a', x.id, AVISO + '\nCNPJ 11.222.333/0001-81', 92, casa); assert.deepStrictEqual([r.doc.outra, ficha(r.doc)], [undefined, ['contabilidade', 'folha', '2026-09', '2026-09']]); }
  /* a empresa é dita mesmo quando a foto não disse o mês que faltava */
  { const casa = { eu: 'a', empresas: [{ id: 'a', raiz: '11222333', nomes: ['Loja Aaa'], curtos: ['aaa'] }, { id: 'b', raiz: '44555666', nomes: ['Loja Bbb'], curtos: ['bbb'] }] }, x = await sobe('a', 'férias Fulano.jpg'), r = await le('a', x.id, 'AVISO DE FÉRIAS Sr.: FULANO DE TAL empregado da empresa abaixo assinada, conforme demonstrativo CNPJ 44.555.666/0001-81', 92, casa); assert.deepStrictEqual([r.doc.outra, r.doc.de, /não achei/.test(r.doc.avisos[0]), F.queFoto(r.doc)], [{ id: 'b', como: 'cnpj' }, null, true, false]); }
  /* a releitura de tempo em tempo não apaga o que a foto disse */
  { const antes = JSON.stringify(F.lista(D('a')).docs.map(ficha)); await F.reler(D('a'), T0); assert.strictEqual(JSON.stringify(F.lista(D('a')).docs.map(ficha)), antes); }

  /* ═══ C ═══ */
  { const x = await sobe('c', CEL), r = await le('c', x.id, 'x y z', 20); assert.deepStrictEqual([/não consegui ler esta foto/.test(r.doc.avisos[0]), F.queFoto(r.doc), F.vaiLer(r.doc), ficha(r.doc)], [true, false, false, ['outro', 'outro', null, null]]); }
  { const x = await sobe('c', CEL), r = await le('c', x.id, 'uma foto qualquer com bastante palavra mas que nada diz sobre conta'); assert.deepStrictEqual([/não achei nela o que falta/.test(r.doc.avisos[0]), F.queFoto(r.doc)], [true, false]); }
  { const x = await sobe('c', CEL), falha = () => F.daFoto(D('c'), { id: x.id, falhou: true }, T0, HOJE); for (let i = 0; i < 2; i++) { const r = await falha(); assert.deepStrictEqual([r.mudou, F.queFoto(r.doc)], [false, true], 'ainda tenta noutro aparelho'); } const r = await falha(); assert.deepStrictEqual([r.mudou, F.queFoto(r.doc), /não consegui ler/.test(r.doc.avisos[0])], [true, false, true]); }
  for (const b of [null, {}, { id: 'F1' }, { id: 'F1', texto: 'a' }, { id: 'F1', texto: 1, certeza: 9 }, { id: '../x', falhou: true }]) assert.strictEqual((await F.daFoto(D('c'), b, T0, HOJE)).status, 400); assert.strictEqual((await F.daFoto(D('c'), { id: 'F99', falhou: true }, T0, HOJE)).status, 404);

  /* ═══ D ═══ */
  const { Readable } = require('stream'), cache = D('r'), log = console.log, disse = []; fs.mkdirSync(cache); console.log = (...a) => disse.push(a.join(' '));
  const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, j) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(j)); }, readBody: async (q) => q.corpo, validarSessao: (s) => s, lerChaveAdmin: () => null, marca: { LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' }, souAdmin: (q) => q === 'chefe', CACHE_DIR: cache, ligado: true, cnpjDaEmpresa: () => '11222333000144', agora: () => T0 });
  const pede = async (u, met, corpo, h, cru) => { const req = Object.assign(cru ? Readable.from([cru]) : {}, { headers: Object.assign({ cookie: 'chefe', host: 'x' }, h), corpo }), res = { setHeader() {}, writeHead(s, c) { res.st = s; res.h = c; }, end(x) { res.html = x; } }; await rota(req, res, new URL('http://x/g' + u), met); return res; };
  const g = (await pede('/financas-enviar', 'POST', null, { 'x-financas': encodeURIComponent(JSON.stringify({ nome: CEL })) }, foto('rota'))).corpo.arquivos[0]; assert.deepStrictEqual([g.situacao, g.vai_ler], ['guardado', true]);
  assert.deepStrictEqual((await pede('/financas-ler', 'GET')).corpo.fotos, [{ id: g.id }]); assert.deepStrictEqual((await pede('/financas-ler?ano=2020', 'GET')).corpo.fotos, [{ id: g.id }], 'de qualquer ano');
  { const y = (await pede('/financas-enviar', 'POST', null, { 'x-financas': encodeURIComponent(JSON.stringify({ nome: 'papel 09-2025.jpg' })) }, foto('de 2025'))).corpo.arquivos[0]; assert.strictEqual(y.de, '2025-09'); assert.deepStrictEqual((await pede('/financas-ler?ano=2026', 'GET')).corpo.fotos.map((x) => x.id), [g.id, y.id], 'a que já tem mês, de outro ano, também'); await pede('/financas-foto', 'POST', { id: y.id, texto: 'x', certeza: 1 }); }
  { const r = await pede('/financas-foto', 'POST', { id: g.id, texto: AVISO, certeza: 92 }); assert.deepStrictEqual([r.st, ficha(r.corpo.doc), r.corpo.doc.sha], [200, ['contabilidade', 'folha', '2026-09', '2026-09'], undefined], JSON.stringify(r.corpo)); }
  assert.deepStrictEqual((await pede('/financas-ler', 'GET')).corpo.fotos, []); assert.strictEqual((await pede('/financas-foto', 'POST', { id: 'F99', falhou: true })).st, 404); assert.strictEqual((await pede('/financas-foto', 'GET')).st, 405);
  assert.strictEqual((await pede('/financas-foto', 'POST', { id: g.id, falhou: true }, { 'sec-fetch-site': 'cross-site', origin: 'https://outro.exemplo' })).st, 403); assert.strictEqual((await pede('/financas-foto', 'POST', { id: g.id, falhou: true }, { cookie: 'ninguem' })).st, 404, 'só admin');
  console.log = log; assert.ok(disse.some((x) => /foto lida/.test(x)) && !disse.some((x) => /FULANO|WhatsApp/.test(x)), 'o log não diz o nome nem o texto');
  { const h = (await pede('/financas', 'GET')).html; assert.ok(/src="\/comum\/leitor-de-foto\.js\?v=[0-9a-f]+"/.test(h), 'a tela carrega o leitor, com a versão dele'); }

  /* ═══ E — a fila da tela ═══ */
  const tela = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/financas.html'), 'utf8'), i = tela.indexOf('let lendoFotos = false'), f = tela.indexOf('/* o resultado do último envio, refeito'); assert.ok(i > 0 && f > i);
  const roda = async ({ fotos, ler, rede = true, editando = null, ENVIO = [] }) => {
    const c = { foi: [], abriu: 0, fechou: 0, disse: [] }, el = { set textContent(t) { c.disse.push(t); }, hidden: true }, janela = { LeitorDeFoto: { ler, fechar: () => { c.fechou++; } } }, J = { ano: '2026', fotos: fotos.map((id) => ({ id })) };
    const fx = new Function('globalThis', 'J', '$', 'fetch', 'MOD', 'COM_CHAVE', 'navigator', 'api', 'ENVIO', 'editando', 'ocupado', 'abrir', 'diz', tela.slice(i, f) + ' return lerFotos;')(janela, J, () => el, async (u) => ({ ok: !/F404/.test(u), blob: async () => u.split('=')[1] }), '/g', {}, { onLine: rede }, async (u, o) => { c.foi.push(JSON.parse(o.body)); if (/F500/.test(o.body)) throw new Error('caiu'); }, ENVIO, editando, () => false, async () => { c.abriu++; }, () => {});
    await Promise.all([fx(), fx()]); await fx(); return Object.assign(c, { hidden: el.hidden, ENVIO }); };
  const boa = async (b) => { if (b === 'F3') throw new Error('não deu'); return { texto: 't ' + b, certeza: 90 }; };
  { const c = await roda({ fotos: ['F1', 'F404', 'F3', 'F500', 'F5'], ler: boa }); assert.deepStrictEqual([c.foi, c.abriu, c.fechou, c.hidden], [[{ id: 'F1', texto: 't F1', certeza: 90 }, { id: 'F3', falhou: true }, { id: 'F500', texto: 't F500', certeza: 90 }, { id: 'F5', texto: 't F5', certeza: 90 }], 1, 1, false], 'uma vez cada, mesmo com a tela recarregando'); assert.strictEqual(c.disse[0], 'Lendo as fotos: 1 de 5…'); assert.ok(/^Não consegui ler 3 fotos aqui/.test(c.disse.pop())); }
  /* a que não deu (aqui, ou porque o servidor não respondeu) volta a ter o ✏️; a que deu espera o que o servidor disse */
  { const c = await roda({ fotos: ['F1', 'F3', 'F500'], ler: boa, ENVIO: [{ dentro: ['F1', 'F3', 'F500'].map((id) => ({ id, vai_ler: true, avisos: ['espera'] })) }] }); assert.deepStrictEqual(c.ENVIO[0].dentro.map((d) => [d.vai_ler, d.avisos[0]]), [[true, 'espera'], [false, 'não consegui ler esta foto neste aparelho'], [false, 'não consegui ler esta foto neste aparelho']]); assert.strictEqual((await roda({ fotos: ['F1'], ler: boa })).hidden, true, 'deu tudo certo: a frase some'); }
  /* o leitor não abriu: não culpa a foto, para, diz, e devolve o ✏️ */
  { const c = await roda({ fotos: ['F1', 'F2'], ler: async () => { throw Object.assign(new Error('x'), { semLeitor: true }); }, ENVIO: [{ dentro: [{ id: 'F1', vai_ler: true }, { id: 'F9', vai_ler: true }] }] }); assert.deepStrictEqual([c.foi, c.hidden, c.ENVIO[0].dentro.map((d) => d.vai_ler)], [[], false, [false, true]]); assert.ok(/Não consegui abrir o leitor/.test(c.disse.pop())); }
  assert.deepStrictEqual((await roda({ fotos: ['F3'], ler: boa, rede: false })).foi, [], 'sem rede não conta como foto ruim');
  assert.deepStrictEqual([(await roda({ fotos: ['F1'], ler: boa, editando: 'F7' })).abriu, (await roda({ fotos: [], ler: boa })).fechou], [0, 0], 'não recarrega por cima do ✏️; sem foto, nem abre o leitor');
  fs.rmSync(dir, { recursive: true, force: true }); console.log('✓ teste-financas-foto: a foto é lida no navegador, o servidor só aceita o que se confirma, e o que não deu é dito'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
