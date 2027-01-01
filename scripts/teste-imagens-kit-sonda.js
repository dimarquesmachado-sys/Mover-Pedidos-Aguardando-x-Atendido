'use strict';
/* 31/12/2026 — a SONDA das fotos no kit (lib/drive-imagens-kit-sonda). O dono, com as fotos que não copiavam ("não tá conseguindo copiar as imagens, pq será?"): o Bling aceita
   o PATCH da foto e não grava. A 1ª versão só mediu o campo oficial da API (não grava de jeito nenhum) e não conseguiu apagar o que criou. Esta mede PELO CAMINHO DO PAINEL
   (o `atualizarImagens` de produção), tipo por tipo — o dono: "acho q por ser variação, o caminho é diferente" … "composição" —, em produto recém-criado e numa família de
   teste antiga; e apaga o que sobrou (o DELETE e, recusado, a lixeira antes). A 3ª (31/12): os produtos de teste podem nascer ATIVOS (os de antes eram inativos, e os que se
   sabe que gravaram são ativos), e um produto simples é criado JÁ COM A FOTO pelo campo do painel.
   A peça de produção (a sonda, o `montarCorpo` do Criar kits e a peça que fala com o Bling, com o `atualizarImagens` dela), com a rede do Bling falsa e sem o porteiro. O que
   este teste cobra é a SONDA: que ela só mexe em produto de teste, apaga no fim (também quando quebra) e nunca diz que apagou sem conferir, e que diz certo o que gravou, o que
   não gravou e o que NÃO SABE — em Blings que se comportam de jeitos diferentes.
   Marcador estável [KIT-SONDA]. */
const assert = require('assert');
const { criar: criarBling } = require('../lib/drive-imagens-bling');
const sonda = require('../lib/drive-imagens-kit-sonda');
const { montarCorpo } = require('../lib/drive-imagens-kit');
const T = (t) => '[KIT-SONDA] ' + t;
const LINK = 'https://fotos.exemplo/lixa-1.jpg';
const MARCA = 'TESTE SONDA FOTOS (pode apagar) ';
const copia = (x) => JSON.parse(JSON.stringify(x));
const LIXA = { id: 50, codigo: '5xLIXA-600', nome: '5 x Lixas Folha D\'Água 225x275mm GRÃO:600', formato: 'S', situacao: 'A', tipo: 'P', preco: 16.5, unidade: 'KIT', marca: 'Magazine Girassol', descricaoCurta: 'São 5 lixas.',
  pesoBruto: 0.1, pesoLiquido: 0.1, dimensoes: { altura: 1, largura: 23, profundidade: 28, unidadeMedida: 1 }, categoria: { id: 9 }, tributacao: { origem: 1, ncm: '6805.20.00', cest: '' },
  midia: { imagens: { externas: [{ link: 'https://fotos.exemplo/da-lixa.jpg' }], internas: [] } } };
const VELHA = 'ZZSONDAVELHA123C';
/* uma família de teste que sobrou de uma rodada de antes (ids 900, 901 e 902) — `sit`: a situação do pai e das variações; `tem`: os links das fotos que cada um já tem */
const comVelha = (sit = 'I', tem = []) => (banco) => { const semFoto = () => ({ imagens: { externas: tem.map((link) => ({ link })), internas: [] } }), um = (id, a, mais) => { banco[id] = Object.assign({ id, codigo: VELHA + '-' + a, nome: MARCA + VELHA + '-' + a, situacao: sit, preco: 12.34, midia: semFoto() }, mais); };
  um(900, 'PAI', { formato: 'V' }); um(901, 'E1', { formato: 'E', estrutura: { tipoEstoque: 'V', lancamentoEstoque: 'P', componentes: [{ produto: { id: 50 }, quantidade: 2 }] }, variacao: { nome: 'TESTE:E1', ordem: 1, produtoPai: { id: 900, cloneInfo: false } } });
  um(902, 'S1', { formato: 'S', variacao: { nome: 'TESTE:S1', ordem: 2, produtoPai: { id: 900, cloneInfo: false } } }); };

/* Um Bling de mentira. `o` diz como ESTE Bling se comporta:
   patch (a foto): nada dito = aceita e NÃO grava (o que se vê no de verdade) | 'grava' (o "externa" entra) | 'so-oficial' (só o "imagensURL" entra) | 'so-solto' (entra no produto
     solto; no pai com variações e na variação, não) | 'so-pai-antes' (a variação só guarda a foto que o pai já tem) | 'so-novo' (entra no que foi criado agora; no antigo, não) |
     'recusa' (400, repetindo o link) | 'cai' (500) | 'interna' (entra, mas o Bling a guarda como foto DELE, por upload) | 'avisa' (não grava, e o aviso dele repete o link) |
     'so-a-primeira' (troca a 1ª foto e deixa as outras que o produto tinha) | 'outra' (aceita e põe OUTRA foto no lugar da mandada)
   apagar: nada dito = o DELETE apaga o produto e as variações dele | 'so-ele' | 'filhas-antes' (o pai só sai depois das variações) | 'so-da-lixeira' (o DELETE só vale no que
     já está na lixeira) | 'nada' (recusa sempre) | 'cai' (500) · lixeira: 'recusa' (não deixa mandar pra lixeira) | 'so-ele' (as variações não vão junto com o pai)
   postFoto: 'grava' (a foto mandada NA CRIAÇÃO, pelo "externa", entra; sem dizer, a criação ignora a foto) ·
   ean: 'recusa' (a criação com EAN dá 400) | 'some' (cria e não guarda o EAN) · postSemFilhas: a criação não devolve os ids das variações · postCai: N (a Nª criação CRIA e
     responde 500) · resumo: o pai devolve as variações só com o id · intruso: o pai devolve, entre as variações, um produto que NÃO é da sonda — true: o componente (id 50);
     'parecido': o id 60, com um SKU do mesmo tamanho e o mesmo fim ("…-S1"), mas de outro começo
   semear: põe produtos no Bling antes (a família antiga) · antes: (método, id, corpo, nº da chamada) → [status, corpo] pra responder no lugar */
function mundo(o = {}) {
  const banco = { 50: copia(LIXA) }, feitos = []; let prox = 100, chamadas = 0, posts = 0;
  if (o.semear) o.semear(banco);
  const resp = (st, c) => ({ ok: st < 300, status: st, headers: { get: () => null }, text: async () => (c === undefined ? '' : JSON.stringify(c)) });
  const filhasDe = (id) => Object.values(banco).filter((p) => p.variacao && p.variacao.produtoPai && p.variacao.produtoPai.id === id).sort((a, b) => a.variacao.ordem - b.variacao.ordem);
  const guarda = (c, id, pai) => { const veio = o.postFoto === 'grava' ? ((((c.midia || {}).imagens || {}).externa) || []).filter((x) => x.link) : [], p = Object.assign({}, c, { id, midia: { imagens: { externas: veio, internas: [] } } }); delete p.variacoes;
    if (pai) p.variacao = Object.assign({}, c.variacao, { produtoPai: Object.assign({}, (c.variacao || {}).produtoPai, { id: pai }) }); return p; };
  const mostra = (p) => { const r = copia(p); if (r.formato === 'V') { r.variacoes = filhasDe(p.id).map((f) => (o.resumo ? { id: f.id } : copia(f)));
      if (o.intruso === 'parecido') banco[60] = { id: 60, codigo: 'Q'.repeat(p.codigo.length - 4) + '-S1', nome: 'de outro dono', formato: 'S', situacao: 'A', preco: 99, midia: { imagens: { externas: [], internas: [] } } };
      if (o.intruso) { const x = banco[o.intruso === 'parecido' ? 60 : 50]; r.variacoes.push(o.resumo ? { id: x.id } : copia(x)); } } return r; };
  const rede = async (url, op) => {
    const u = new URL(url), m = op.method, partes = u.pathname.split('/'), situ = partes[partes.length - 1] === 'situacoes', id = Number(partes[partes.length - (situ ? 2 : 1)]) || null, c = op.body ? JSON.parse(op.body) : null; chamadas++;
    if (o.antes) { const r = o.antes(m, id, c, chamadas, situ); if (r) return resp(r[0], r[1]); }
    /* a busca pelo SKU, como a de verdade: sem `criterio=5` só vê o produto ATIVO */
    if (m === 'GET' && !id) { const q = u.searchParams.get('codigo').toUpperCase(), todos = u.searchParams.get('criterio') === '5'; return resp(200, { data: Object.values(banco).filter((p) => p.codigo.toUpperCase() === q && (todos || p.situacao === 'A')).map((p) => ({ id: p.id, codigo: p.codigo, nome: p.nome })) }); }
    if (m === 'GET') return banco[id] ? resp(200, { data: mostra(banco[id]) }) : resp(404, { error: { type: 'RESOURCE_NOT_FOUND' } });
    feitos.push({ m, id, c, situ });
    if (m === 'POST') {
      if (o.ean === 'recusa' && (c.variacoes || []).some((v) => v.gtin)) return resp(400, { error: { type: 'VALIDATION_ERROR', description: 'GTIN inválido' } });
      const pai = prox++; banco[pai] = guarda(c, pai); const salvas = (c.variacoes || []).map((v) => { const f = prox++; banco[f] = guarda(v, f, pai); if (o.ean === 'some') { delete banco[f].gtin; delete banco[f].gtinEmbalagem; } return { id: f, nomeVariacao: v.variacao.nome }; });
      if (++posts === o.postCai) return resp(500, {});
      return resp(201, { data: Object.assign({ id: pai, warnings: [] }, o.postSemFilhas ? {} : { variations: { saved: salvas } }) }); }
    if (!banco[id]) return resp(404, { error: { type: 'RESOURCE_NOT_FOUND' } });
    const p = banco[id];
    if (situ) { if (m !== 'PATCH' || o.lixeira === 'recusa') return resp(400, { error: { description: 'a situação não pode ser alterada' } }); p.situacao = c.situacao; if (o.lixeira !== 'so-ele') filhasDe(id).forEach((f) => { f.situacao = c.situacao; }); return resp(204); }
    if (m === 'PATCH') {
      const im = (c.midia || {}).imagens || {}, campo = im.externa ? 'externa' : im.imagensURL ? 'imagensURL' : null, links = ((campo && im[campo]) || []).map((x) => x.link).filter(Boolean);
      if (p.formato === 'E' && !c.estrutura) return resp(400, { error: { description: 'Obrigatório informar a estrutura' } });   /* como o de verdade */
      if (o.patch === 'recusa') return resp(400, { error: { type: 'VALIDATION_ERROR', description: 'não aceitei a imagem ' + links[0] } });
      if (o.patch === 'cai') return resp(500, {});
      const emFamilia = p.formato === 'V' || !!p.variacao, doPai = p.variacao ? banco[p.variacao.produtoPai.id].midia.imagens.externas.map((x) => x.link) : null;
      const entra = { grava: campo === 'externa', 'so-oficial': campo === 'imagensURL', 'so-solto': campo === 'externa' && !emFamilia, 'so-pai-antes': campo === 'externa' && (!doPai || links.every((l) => doPai.includes(l))), 'so-novo': campo === 'externa' && id >= 100 && id < 900 }[o.patch];
      if (entra) p.midia.imagens.externas = links.map((link) => ({ link }));
      if (o.patch === 'so-a-primeira' && campo === 'externa') p.midia.imagens.externas = [{ link: links[0] }].concat(p.midia.imagens.externas.slice(1));
      if (o.patch === 'outra' && campo === 'externa') p.midia.imagens.externas = [{ link: 'https://fotos.exemplo/a-que-o-bling-pos.jpg' }];
      if (o.patch === 'interna' && campo === 'externa') p.midia.imagens.internas = links.map(() => ({ link: 'https://bling.s3/vence' }));
      return resp(200, { data: { id, variations: null, warnings: o.patch === 'avisa' ? ['imagem ignorada: ' + links[0]] : [] } }); }
    if (m === 'DELETE') {
      if (o.apagar === 'cai') return resp(500, {});
      if (o.apagar === 'nada' || (o.apagar === 'so-da-lixeira' && p.situacao !== 'E') || (o.apagar === 'filhas-antes' && filhasDe(id).length)) return resp(400, { error: { description: 'O produto não pode ser removido' } });
      if (o.apagar !== 'so-ele') filhasDe(id).forEach((f) => { delete banco[f.id]; }); delete banco[id]; return resp(204); }
    return resp(405, {});
  };
  const BL = criarBling({ tokens: { garantirToken: async () => 't', renovarToken: async () => 't', lerTokens: () => ({ access_token: 't' }) }, conta: 'teste', rotulo: 'imagens-teste', pausaMs: 0, buscar: rede, porteiro: { chamar: (f) => f() } });
  const S = sonda.criar({ bling: BL, rotulo: 'imagens-teste', montarCorpo: o.montar || montarCorpo, arquivo: o.arquivo, pausaMs: 0 });
  const pede = (corpo, perfil = 'admin') => S.rota({ corpo, quem: 'diego', perfil });
  const acaba = async () => { for (let i = 0; i < 4000 && S.estado().rodando; i++) await new Promise((ok) => setTimeout(ok, 1)); assert.strictEqual(S.estado().rodando, false, T('a sonda não acabou')); return (await pede({ ver: true })).r; };
  /* começa e espera acabar → o que a rota mostra no fim */
  const roda = async (mais = {}) => { const r = await pede(Object.assign({ componente: '5xLIXA-600', link: LINK }, mais)); assert.deepStrictEqual([r.st, r.r.comecou], [200, true], T(JSON.stringify(r))); return acaba(); };
  const limpa = async (ids) => { const r = await pede({ limpar: ids }); assert.deepStrictEqual([r.st, r.r.comecou], [200, true], T(JSON.stringify(r))); return acaba(); };
  return { banco, feitos, pede, roda, limpa, acaba, S };
}
/* os passos que gravam foto → [[família (a letra), produto, gravou]] */
const gravacoes = (e) => e.passos.filter((p) => p.produto).map((p) => [p.familia.slice(-1), p.produto, p.gravou]);
const passoDe = (e, fam, prod) => { const p = e.passos.filter((x) => x.produto === prod && x.familia.endsWith(fam)); assert.strictEqual(p.length, 1, T('um passo de ' + fam + '/' + prod + ': ' + e.passos.map((x) => x.passo).join(' | '))); return p[0]; };
const TODOS = [['A', 'PAI'], ['B', 'PAI'], ['C', 'PAI'], ['C', 'E1'], ['C', 'S1'], ['D', 'E1'], ['D', 'S1']];
const esperado = (...gs) => TODOS.map((x, i) => x.concat([gs[i]]));
const soTeste = (banco) => Object.values(banco).every((p) => p.id === 50 || p.id === 60);
/* a trava, conferida em TODO mundo: a sonda só grava foto e apaga o que é de TESTE (o que ela criou, ou a família antiga); cria só "ZZSONDA…", inativo; o componente fica
   como era; a resposta não leva o link nem credencial */
function travas(m, e) {
  for (const f of m.feitos.filter((x) => x.m === 'POST')) for (const c of [f.c].concat(f.c.variacoes || [])) assert.ok(/^ZZSONDA[0-9A-Z]+[ABCDE]-(PAI|[ES]1)$/.test(c.codigo) && c.situacao === (e.ativos ? 'A' : 'I') && c.nome === MARCA + c.codigo, T('criou fora do combinado: ' + c.codigo + ' ' + c.situacao));
  m.feitos.filter((x) => x.m !== 'POST').forEach((x) => assert.ok((x.id >= 100 && x.id < 800) || [900, 901, 902].includes(x.id), T('mexeu no que não é de teste: ' + x.m + ' ' + x.id)));
  assert.ok(m.feitos.every((x) => x.m !== 'PUT'), T('a sonda não regrava cadastro (PUT)'));
  assert.deepStrictEqual(m.banco[50], LIXA, T('o componente só é lido')); if (m.banco[60]) assert.deepStrictEqual([m.banco[60].situacao, m.banco[60].preco, m.banco[60].midia.imagens.externas], ['A', 99, []], T('o produto de outro dono fica como era'));
  assert.ok(!JSON.stringify(e).includes(LINK) && !/Bearer|access_token/.test(JSON.stringify(e)), T('a resposta não leva o link da foto nem credencial: ' + JSON.stringify(e).slice(0, 300)));
}

(async () => {
  const fala = console.log, ditos = []; console.log = (...a) => ditos.push(a.join(' '));
  try {
    /* ═ quem pode, e o que se pede ═ */
    { const m = mundo({ semear: comVelha() }), so = { erro: 'a sonda é só do administrador' };
      for (const c of [{ componente: '5xLIXA-600', link: LINK }, { ver: true }, { limpar: [900] }]) assert.deepStrictEqual(await m.pede(c, 'funcionario'), { st: 403, r: so });
      assert.deepStrictEqual(await m.pede({ ver: true }), { st: 200, r: { nunca: true } });
      for (const link of ['', 'http://fotos.exemplo/a.jpg', 'https://x', 'https://fotos.exemplo/a b.jpg', 'javascript:alert(1)']) assert.strictEqual((await m.pede({ componente: '5xLIXA-600', link })).st, 400, T('link ' + link));
      assert.deepStrictEqual([await m.pede({ link: LINK }), await m.pede({ componente: 'NAO-EXISTE', link: LINK })], [{ st: 400, r: { erro: 'mande o SKU de um produto simples pra servir de componente do kit de teste (ele só é lido)' } }, { st: 400, r: { erro: 'o SKU "NAO-EXISTE" não existe no Bling' } }]);
      for (const velha of ['abc', 0, -3, 1.5, '']) assert.deepStrictEqual(await m.pede({ componente: '5xLIXA-600', link: LINK, velha }), { st: 400, r: { erro: 'em "velha" vai o id (no Bling) do produto PAI de uma família de teste que sobrou' } }, T('velha ' + velha));
      for (const limpar of [[], 'tudo', null, [0], [1.5], ['x'], [-900], true, Array.from({ length: 41 }, (x, i) => i + 1)]) assert.deepStrictEqual(await m.pede({ limpar }), { st: 400, r: { erro: 'mande em "limpar" a lista dos ids (no Bling) dos produtos PAI de teste pra apagar — até 40' } }, T('limpar ' + JSON.stringify(limpar).slice(0, 30)));
      assert.deepStrictEqual([m.feitos, m.S.estado()], [[], null], T('pedido recusado não encosta no Bling nem vira rodada')); }

    /* ═ o Bling de hoje: ACEITA a foto e não grava — em nenhum tipo. A sonda diz "não gravou" com o que o Bling respondeu, e apaga o que criou ═ */
    { const m = mundo(), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.rodando, e.quem, e.componente, e.quebrou, e.passos.length, e.sobrou, e.naoApagouPorque, gravacoes(e)], [false, 'diego', '5xLIXA-600', undefined, 12, [], [], esperado(false, false, false, false, false, false, false)], T(JSON.stringify(e).slice(0, 700)));
      assert.deepStrictEqual(e.apagou.map((s) => s.replace(/^ZZSONDA[0-9A-Z]+(?=[ABCDE]-)/, '')), ['A-PAI', 'B-PAI', 'C-PAI', 'C-E1', 'C-S1', 'D-PAI', 'D-E1', 'D-S1', 'E-PAI'], T('apagou: ' + e.apagou)); assert.ok(soTeste(m.banco), T('nada de teste ficou no Bling'));
      for (const p of e.passos.filter((x) => x.produto)) assert.ok(/^o Bling aceitou, mas ficou com 0 foto\(s\) em vez de 1, pelos dois campos de foto da API dele/.test(p.bling) && p.mudou.length === 0 && Object.values(p.fotos).every((n) => n === 0), T(JSON.stringify(p)));
      assert.deepStrictEqual([e.passos.map((p) => p.passo.replace(/ZZSONDA[0-9A-Z]+(?=[ABCDE]\))/, 'Z')), Object.keys(passoDe(e, 'C', 'S1').fotos), Object.keys(passoDe(e, 'A', 'PAI').fotos)], [['criar um produto SIMPLES solto (ZA)', 'o produto SIMPLES solto, recém-criado', 'criar um KIT (composição) solto (ZB)', 'o KIT (composição) solto, recém-criado',
        'criar uma família (o pai, uma variação com composição e uma simples) (ZC)', 'o PAI com variações, recém-criado', 'a variação COM composição, recém-criada', 'a variação simples, recém-criada',
        'criar outra família, pra gravar nas variações ANTES do pai (ZD)', 'a variação COM composição, recém-criada, com o pai ainda SEM foto', 'a variação simples, recém-criada, com o pai ainda SEM foto',
        'criar um produto SIMPLES solto JÁ COM A FOTO (o campo do painel, na criação) (ZE)'], ['PAI', 'E1', 'S1'], ['PAI']]);
      /* o que foi criado: o solto simples (sem composição nem variações), o kit solto (com a composição de produção) e as duas famílias como o Criar kits cria — o pai sem EAN, as
         variações com EAN de teste (válido, da faixa 29, um por variação) e SEM clonar os dados do pai */
      const cs = m.feitos.filter((x) => x.m === 'POST').map((x) => x.c), eans = cs.flatMap((c) => (c.variacoes || []).map((v) => v.gtin));
      assert.deepStrictEqual(cs.map((c) => [c.codigo.slice(-5), c.formato, !!c.estrutura, (c.variacoes || []).map((v) => [v.codigo.slice(-2), v.formato, !!v.estrutura, v.variacao])]), [['A-PAI', 'S', false, []], ['B-PAI', 'E', true, []],
        ['C-PAI', 'V', false, [['E1', 'E', true, { nome: 'TESTE:E1', ordem: 1, produtoPai: { cloneInfo: false } }], ['S1', 'S', false, { nome: 'TESTE:S1', ordem: 2, produtoPai: { cloneInfo: false } }]]], ['D-PAI', 'V', false, [['E1', 'E', true, { nome: 'TESTE:E1', ordem: 1, produtoPai: { cloneInfo: false } }], ['S1', 'S', false, { nome: 'TESTE:S1', ordem: 2, produtoPai: { cloneInfo: false } }]]], ['E-PAI', 'S', false, []]]);
      assert.deepStrictEqual([cs[1].estrutura.componentes, cs[0].preco, cs[0].tributacao.ncm, cs.every((c) => !c.gtin), cs.map((c) => 'variacoes' in c), cs.map((c) => c.midia), e.ativos, e.passos[11].nasceuComFoto, e.passos[11].fotos, e.passos[0].nasceuComFoto], [[{ produto: { id: 50 }, componente: { id: 50 }, quantidade: 2 }], 12.34, '6805.20.00', true, [false, false, true, true, false],
        [undefined, undefined, undefined, undefined, { imagens: { externa: [{ link: LINK }] } }], false, false, { PAI: 0 }, undefined], T('o produto solto vai sem a lista de variações; só o último nasce com a foto (pelo campo do painel) — e neste Bling ela não fica'));
      assert.ok(eans.length === 4 && new Set(eans).size === 4 && eans.every((g) => /^29\d{11}$/.test(g) && sonda.ean13(g.slice(0, 12)) === g), T('EANs: ' + eans));
      assert.deepStrictEqual([sonda.ean13('789123456789'), sonda.ean13('789000000001'), sonda.ean13('400638133393'), passoDe(e, 'C', 'PAI') && e.passos[4].eans, e.passos[0].eans], ['7891234567895', '7890000000017', '4006381333931', 'os 2 EANs de teste ficaram gravados', undefined]);
      /* a foto vai PELO CAMINHO DO PAINEL: o "externa" e, como não gravou, o oficial — 2 pedidos por produto; no que tem composição, com a estrutura junto (sem ela o Bling recusa) */
      const ps = m.feitos.filter((x) => x.m === 'PATCH');
      assert.deepStrictEqual([ps.length, ps.slice(0, 4).map((x) => Object.keys(x.c.midia.imagens)[0]), ps[0].c, Object.keys(ps[2].c), ps[2].c.estrutura.componentes], [14, ['externa', 'imagensURL', 'externa', 'imagensURL'], { midia: { imagens: { externa: [{ link: LINK }] } } }, ['midia', 'estrutura'], [{ componente: { id: 50 }, quantidade: 2 }]]);
      assert.ok(ditos.some((t) => t === '[imagens-teste SONDA] diego começou a sonda das fotos (componente 5xLIXA-600)') && ditos.some((t) => /^\[imagens-teste SONDA\] a rodada acabou: 12 passo\(s\), apagou 9, sobrou 0$/.test(t)), T(ditos.join(' | '))); }

    /* ═ o Bling que grava: "gravou", por qual campo, e as fotos de cada um a cada passo (na 2ª família, as variações ganham a foto com o pai ainda sem) ═ */
    { const m = mundo({ patch: 'grava' }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([gravacoes(e), e.passos.filter((p) => p.produto).map((p) => p.bling), e.sobrou], [esperado(true, true, true, true, true, true, true), Array(7).fill('gravou, pelo campo "externa"'), []]);
      assert.deepStrictEqual([passoDe(e, 'A', 'PAI').fotos, passoDe(e, 'C', 'PAI').fotos, passoDe(e, 'C', 'E1').fotos, passoDe(e, 'C', 'S1').fotos, passoDe(e, 'D', 'E1').fotos, passoDe(e, 'D', 'S1').fotos, e.passos.filter((p) => p.produto).flatMap((p) => p.mudou)],
        [{ PAI: 1 }, { PAI: 1, E1: 0, S1: 0 }, { PAI: 1, E1: 1, S1: 0 }, { PAI: 1, E1: 1, S1: 1 }, { PAI: 0, E1: 1, S1: 0 }, { PAI: 0, E1: 1, S1: 1 }, []], T('só a foto muda'));
      assert.strictEqual(m.feitos.filter((x) => x.m === 'PATCH').length, 7, T('gravou de primeira: um pedido por produto')); }
    { const m = mundo({ patch: 'so-oficial' }), e = await m.roda(); travas(m, e); assert.deepStrictEqual([gravacoes(e), passoDe(e, 'B', 'PAI').bling], [esperado(true, true, true, true, true, true, true), 'gravou, pelo campo "imagensURL"']); }

    /* a foto que o Bling guarda como DELE (por upload): o painel, que só conta o link, diz que não gravou — e as fotos da sonda, que contam as duas, mostram que entrou */
    { const m = mundo({ patch: 'interna' }), e = await m.roda(); travas(m, e); assert.deepStrictEqual([passoDe(e, 'A', 'PAI').gravou, passoDe(e, 'A', 'PAI').fotos, passoDe(e, 'C', 'E1').fotos], [false, { PAI: 1 }, { PAI: 1, E1: 1, S1: 0 }]); }
    /* o aviso do Bling que repete o link da foto: o que a sonda mostra não leva o link */
    { const m = mundo({ patch: 'avisa' }), e = await m.roda(); travas(m, e); assert.strictEqual(passoDe(e, 'A', 'PAI').bling, 'o Bling aceitou, mas ficou com 0 foto(s) em vez de 1, pelos dois campos de foto da API dele — o Bling respondeu: imagem ignorada: (o link da foto)'); }

    /* ═ (3ª versão) `ativos: true`: os produtos de teste nascem ATIVOS (a `travas` confere cada um) — e vão embora no fim do mesmo jeito. Só o `true` liga ═ */
    { const m = mundo({ patch: 'grava' }), e = await m.roda({ ativos: true }); travas(m, e); const cs = m.feitos.filter((x) => x.m === 'POST').flatMap((x) => [x.c].concat(x.c.variacoes || []));
      assert.deepStrictEqual([e.ativos, cs.length, cs.every((c) => c.situacao === 'A'), e.sobrou, e.apagou.length, soTeste(m.banco), gravacoes(e)], [true, 9, true, [], 9, true, esperado(true, true, true, true, true, true, true)]);
      assert.ok(ditos.includes('[imagens-teste SONDA] diego começou a sonda das fotos (componente 5xLIXA-600, produtos de teste ATIVOS)'), T(ditos.slice(-4).join(' | '))); }
    for (const ativos of ['sim', 1, 'true', {}, null, undefined, false]) { const m = mundo(), e = await m.roda({ ativos }); travas(m, e); assert.strictEqual(e.ativos, false, T('ativos ' + JSON.stringify(ativos))); }
    /* ═ o produto simples criado JÁ COM A FOTO (pelo campo do painel): no Bling em que a criação guarda a foto, a sonda diz que nasceu com ela — pela foto, não pela contagem ═ */
    { const m = mundo({ postFoto: 'grava' }), e = await m.roda(); travas(m, e); const p = e.passos[11];
      assert.deepStrictEqual([p.nasceuComFoto, p.fotos, p.aceito, e.passos.filter((x) => 'nasceuComFoto' in x).length, m.feitos.filter((x) => x.m === 'POST').map((x) => !!x.c.midia)], [true, { PAI: 1 }, true, 1, [false, false, false, false, true]], T(JSON.stringify(p))); }
    /* o produto que nasce com OUTRA foto (o Bling pôs uma dele) não nasceu com a NOSSA */
    { const m = mundo({ antes: (me, id) => { if (me === 'GET' && id === 108 && m.banco[108]) m.banco[108].midia.imagens.externas = [{ link: 'https://fotos.exemplo/padrao-do-bling.jpg' }]; return null; } }), e = await m.roda(); travas(m, e); assert.deepStrictEqual([e.passos[11].nasceuComFoto, e.passos[11].fotos], [false, { PAI: 1 }]); }

    /* ═ O QUE A SONDA EXISTE PRA SEPARAR — cada Bling dá um desenho diferente ═ */
    /* só o produto solto grava: o defeito é da família de variações */
    { const m = mundo({ patch: 'so-solto' }), e = await m.roda(); travas(m, e); assert.deepStrictEqual(gravacoes(e), esperado(true, true, false, false, false, false, false)); }
    /* a variação só guarda a foto que o pai já tem: na 1ª família entra (o pai foi antes); na 2ª, não */
    { const m = mundo({ patch: 'so-pai-antes' }), e = await m.roda(); travas(m, e); assert.deepStrictEqual(gravacoes(e), esperado(true, true, true, true, true, false, false)); }
    /* só o recém-criado grava: a família antiga (a `velha`, conferida como de teste) não — e ela NÃO é apagada pela rodada */
    { const m = mundo({ patch: 'so-novo', semear: comVelha() }), e = await m.roda({ velha: 900 }); travas(m, e); const a = e.passos[11];
      assert.deepStrictEqual([gravacoes(e), e.passos.length, a, e.familias[4], e.sobrou, e.apagou.length, [900, 901, 902].map((id) => m.banco[id].situacao)],
        [esperado(true, true, true, true, true, true, true).concat([['C', 'PAI', false], ['C', 'E1', false], ['C', 'S1', false]]), 16, { passo: 'achar a família de teste antiga (o pai é o id 900)', familia: VELHA, aceito: true, bling: 'é de teste: PAI, E1, S1', fotos: { PAI: 0, E1: 0, S1: 0 } }, { sku: VELHA, ids: { PAI: 900, E1: 901, S1: 902 }, antiga: true }, [], 9, ['I', 'I', 'I']], T(JSON.stringify(e.passos.slice(11))));
      assert.deepStrictEqual(e.passos.slice(12, 15).map((p) => p.passo), ['o PAI com variações, de uma família criada há horas', 'a variação COM composição, de uma família criada há horas', 'a variação simples, de uma família criada há horas']); }
    /* e no Bling que grava em tudo, a antiga também ganha a foto */
    { const m = mundo({ patch: 'grava', semear: comVelha(), resumo: true }), e = await m.roda({ velha: 900 }); travas(m, e); assert.deepStrictEqual([e.passos.slice(12, 15).map((p) => p.gravou), e.passos[14].fotos, m.banco[901].midia.imagens.externas], [[true, true, true], { PAI: 1, E1: 1, S1: 1 }, [{ link: LINK }]]); }

    /* ═ A TRAVA da `velha`: o id que NÃO é o pai de uma família de teste — a sonda lê, diz e não mexe (e a rodada segue) ═ */
    { const m = mundo({ patch: 'grava', semear: comVelha() }), e = await m.roda({ velha: 50 }); travas(m, e);
      assert.deepStrictEqual([e.passos.length, e.passos[11], m.feitos.filter((x) => x.id === 50 || x.id >= 900)], [13, { passo: 'achar a família de teste antiga (o pai é o id 50)', familia: null, aceito: false, bling: 'o id 50 não é o pai de uma família de teste da sonda (o SKU, o nome ou a situação não batem): não mexo' }, []]); }
    { const m = mundo({ patch: 'grava' }), e = await m.roda({ velha: 777 }); travas(m, e); assert.deepStrictEqual([e.passos.length, e.passos[11].bling], [13, 'o id 777 não existe no Bling']); }
    /* a variação (não o pai), o que já está na lixeira, e o que tem o SKU de teste com outro nome (ou o nome com outro SKU): nenhum serve */
    for (const [semear, id] of [[comVelha(), 901], [comVelha('E'), 900], [(b) => { comVelha()(b); b[900].nome = 'Lixa de verdade'; }, 900], [(b) => { comVelha()(b); b[900].codigo = 'LIXA-PAI'; }, 900]]) { const m = mundo({ patch: 'grava', semear }), e = await m.roda({ velha: id });
      assert.deepStrictEqual([e.passos[11].aceito, /não é o pai de uma família de teste/.test(e.passos[11].bling), m.feitos.filter((x) => x.id >= 900), m.banco[900].midia.imagens.externas], [false, true, [], []], T('velha ' + id)); }
    /* a família antiga ATIVA (a sonda que cria ativo pode ter deixado assim) também é de teste: é medida */
    { const m = mundo({ patch: 'grava', semear: comVelha('A') }), e = await m.roda({ velha: 900 }); assert.deepStrictEqual([e.passos[11].aceito, e.passos.slice(12, 15).map((p) => p.gravou), m.banco[900].situacao], [true, [true, true, true], 'A']); }
    /* a antiga com uma variação que não se deixa ler (o pai só diz os ids): a família inteira ou nada — a sonda diz e não mede pela metade */
    { const m = mundo({ patch: 'grava', resumo: true, semear: comVelha(), antes: (me, id) => (me === 'GET' && id === 901 ? [500, {}] : null) }), e = await m.roda({ velha: 900 }); travas(m, e);
      assert.deepStrictEqual([e.passos.length, e.passos[11].aceito, e.passos[11].bling, m.feitos.filter((x) => x.id >= 900), e.familias.length], [13, false, 'não consegui ler a família inteira (alguma variação dela não se deixou ler): não mexo nela', [], 5]); }
    /* a antiga que não deu pra ler: dito, e nada é mexido nela */
    { const m = mundo({ patch: 'grava', semear: comVelha(), antes: (me, id) => (me === 'GET' && id === 900 ? [500, { erro: LINK }] : null) }), e = await m.roda({ velha: 900 }); travas(m, e);
      assert.deepStrictEqual([e.passos.length, e.passos[11].aceito, e.passos[11].bling, m.feitos.filter((x) => x.id >= 900)], [13, false, 'não consegui ler: HTTP 500: {"erro":"(o link da foto)"}', []]); }

    /* ═ "NÃO SEI" não é "não gravou": o Bling que RECUSA a foto (400, repetindo o link — a resposta da sonda não leva) × o que CAI no meio ═ */
    { const m = mundo({ patch: 'recusa' }), e = await m.roda(); travas(m, e); const p = passoDe(e, 'A', 'PAI');
      assert.deepStrictEqual([gravacoes(e), p.bling, p.fotos], [esperado(false, false, false, false, false, false, false), 'recusou — HTTP 400: {"error":{"type":"VALIDATION_ERROR","description":"não aceitei a imagem (o link da foto)"}}', { PAI: 0 }]); }
    { const m = mundo({ patch: 'cai' }), e = await m.roda(); travas(m, e); assert.deepStrictEqual([gravacoes(e), passoDe(e, 'C', 'E1').bling, e.sobrou], [esperado(null, null, null, null, null, null, null), 'não sei se gravou — HTTP 500: {}', []]); }
    /* ═ `gravou` é o que a LEITURA DE VOLTA da sonda mostra (ESTA foto está no produto?), não o que o painel achou ═ */
    /* o Bling gravou e a leitura do painel caiu (ou foi recusada — um 4xx que não é do pedido da foto): o painel não sabe; a sonda lê de novo, vê a foto e diz que gravou */
    for (const st of [500, 403]) { let n = 0; const m = mundo({ patch: 'grava', antes: (me, id) => (me === 'GET' && id === 100 && ++n === 4 ? [st, {}] : null) }), e = await m.roda(); travas(m, e); const p = passoDe(e, 'A', 'PAI');
      assert.deepStrictEqual([p.gravou, p.bling, p.fotos], [true, 'não sei se gravou — HTTP ' + st + ': {} — mas, lida de volta, a foto ESTÁ no produto', { PAI: 1 }], T(JSON.stringify(p))); }
    /* (Codex, #2678) o produto que JÁ TINHA OUTRA foto, no Bling que ignora o pedido: a contagem bate (1 e 1). Desde 01/01/2027 o próprio painel vê que as fotos ficaram as
       de antes e diz que não trocou; a sonda, que confere a foto, diz que NÃO gravou */
    { const outra = 'https://fotos.exemplo/de-antes.jpg', m = mundo({ semear: comVelha('I', [outra]) }), e = await m.roda({ velha: 900 }); travas(m, e);
      assert.deepStrictEqual([e.passos.slice(12, 15).map((p) => [p.gravou, /^o Bling aceitou, mas NÃO trocou as fotos: o produto continua com a\(s\) mesma\(s\) 1 de antes/.test(p.bling)]), e.passos[14].fotos, [900, 901, 902].map((id) => m.banco[id].midia.imagens.externas)],
        [Array(3).fill([false, true]), { PAI: 1, E1: 1, S1: 1 }, Array(3).fill([{ link: outra }])], T(JSON.stringify(e.passos.slice(12, 15)))); }
    /* o Bling que aceita e põe OUTRA foto no lugar: pro painel a contagem bate (e algo mudou) — ele dá por gravado; a sonda confere ESTA foto e diz que não gravou */
    { const m = mundo({ patch: 'outra' }), e = await m.roda(); travas(m, e); const p = passoDe(e, 'A', 'PAI');
      assert.deepStrictEqual([gravacoes(e), p.bling, p.fotos], [esperado(false, false, false, false, false, false, false), 'o painel deu por gravado (a contagem de fotos bateu), mas ESTA foto não está no produto: o Bling ignorou o pedido', { PAI: 1 }], T(JSON.stringify(p))); }
    /* e no Bling que grava, a foto de antes é trocada: gravou */
    { const m = mundo({ patch: 'grava', semear: comVelha('I', ['https://fotos.exemplo/de-antes.jpg']) }), e = await m.roda({ velha: 900 }); travas(m, e); assert.deepStrictEqual([e.passos.slice(12, 15).map((p) => p.gravou), m.banco[900].midia.imagens.externas], [[true, true, true], [{ link: LINK }]]); }
    /* o produto que já tinha ESTA foto não mede nada: a sonda diz, e nem o mexe */
    { const m = mundo({ patch: 'grava', semear: comVelha('I', [LINK]) }), e = await m.roda({ velha: 900 }); travas(m, e);
      assert.deepStrictEqual([e.passos.slice(12, 15).map((p) => [p.gravou, p.bling, p.mudou]), e.passos[12].fotos, m.feitos.filter((x) => x.id >= 900)], [Array(3).fill([null, 'este produto já tinha esta foto antes do passo: nele não dá pra medir (não mexi)', []]), { PAI: 1, E1: 1, S1: 1 }, []]); }
    /* o painel diz que não gravou (a contagem não bateu: o Bling trocou a 1ª e deixou a outra que havia) — e a foto ESTÁ lá: gravou, e fica dito */
    { const m = mundo({ patch: 'so-a-primeira', semear: comVelha('I', ['https://fotos.exemplo/a.jpg', 'https://fotos.exemplo/b.jpg']) }), e = await m.roda({ velha: 900 }); travas(m, e); const p = e.passos[12];
      assert.deepStrictEqual([p.gravou, /^o Bling aceitou, mas ficou com 2 foto\(s\) em vez de 1.* — mas, lida de volta, a foto ESTÁ no produto$/.test(p.bling), p.fotos.PAI], [true, true, 2], T(JSON.stringify(p))); }
    /* a leitura de volta DA SONDA que cai: sem ela não se afirma nada — nem quando o painel deu por gravado, nem quando disse que não gravou (o que ele disse fica em `bling`) */
    { let n = 0; const m = mundo({ patch: 'grava', antes: (me, id) => (me === 'GET' && id === 100 && ++n === 5 ? [500, {}] : null) }), e = await m.roda(); travas(m, e); const p = passoDe(e, 'A', 'PAI');
      assert.deepStrictEqual([p.gravou, p.bling, p.leitura, p.fotos], [null, 'gravou, pelo campo "externa"', 'não consegui ler de volta: HTTP 500: {}', undefined], T(JSON.stringify(p))); }
    { let n = 0; const m = mundo({ antes: (me, id) => (me === 'GET' && id === 100 && ++n === 6 ? [500, {}] : null) }), e = await m.roda(); travas(m, e); const p = passoDe(e, 'A', 'PAI');
      assert.deepStrictEqual([p.gravou, /^o Bling aceitou, mas ficou com 0/.test(p.bling), p.leitura], [null, true, 'não consegui ler de volta: HTTP 500: {}'], T(JSON.stringify(p))); }
    { let n = 0; const m = mundo({ patch: 'cai', antes: (me, id) => (me === 'GET' && id === 100 && ++n === 4 ? [500, {}] : null) }), e = await m.roda(); travas(m, e); assert.strictEqual(passoDe(e, 'A', 'PAI').gravou, null); }

    /* ═ APAGAR: o Bling em que o DELETE só vale no que já está na lixeira — a sonda manda pra lixeira e apaga; e diz o que ele respondeu na 1ª recusa (sem o link) ═ */
    { const m = mundo({ apagar: 'so-da-lixeira' }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.sobrou, e.apagou.length, e.apagou.some((s) => /lixeira/.test(s)), e.naoApagouPorque, soTeste(m.banco)], [[], 9, false, ['o DELETE — HTTP 400: {"error":{"description":"O produto não pode ser removido"}}'], true], T(JSON.stringify([e.sobrou, e.apagou, e.naoApagouPorque])));
      const a = m.feitos.filter((x) => x.id === 100).map((x) => x.m + (x.situ ? ' situacoes ' + JSON.stringify(x.c) : '')); assert.deepStrictEqual(a.slice(-3), ['DELETE', 'PATCH situacoes {"situacao":"E"}', 'DELETE'], T('a ordem: ' + a)); }
    /* a recusa do DELETE que repete o link da foto: o porquê fica dito sem ele */
    { const m = mundo({ antes: (me) => (me === 'DELETE' ? [400, { error: { description: 'não removo o produto da imagem ' + LINK } }] : null) }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.naoApagouPorque[0], e.sobrou, e.apagou.length], ['o DELETE — HTTP 400: {"error":{"description":"não removo o produto da imagem (o link da foto)"}}', [], 9]); }
    /* o Bling em que a lixeira é um por um (as variações não vão junto com o pai): cada variação vai pra lixeira e é apagada de vez */
    { const m = mundo({ apagar: 'so-da-lixeira', lixeira: 'so-ele' }), e = await m.roda(); travas(m, e); assert.deepStrictEqual([e.sobrou, e.apagou.length, e.apagou.some((s) => /lixeira/.test(s)), soTeste(m.banco)], [[], 9, false, true], T(JSON.stringify(e.apagou))); }
    /* o Bling que manda pra lixeira e NÃO apaga de vez: fica dito que está na lixeira — saiu das listas, e não é dado por sumido */
    { const m = mundo({ apagar: 'nada' }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.sobrou, e.apagou.length, e.apagou.every((s) => / \(na lixeira do Bling\)$/.test(s)), e.naoApagouPorque.map((t) => t.split(' — ')[0]), Object.values(m.banco).filter((p) => p.id >= 100).every((p) => p.situacao === 'E')], [[], 9, true, ['o DELETE', 'o DELETE do que já está na lixeira'], true], T(JSON.stringify([e.apagou, e.naoApagouPorque]))); }
    /* o que não deixa apagar nem mandar pra lixeira: a sonda diz o que sobrou, pelo SKU, e por quê */
    { const m = mundo({ apagar: 'nada', lixeira: 'recusa' }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.apagou, e.sobrou.length, e.sobrou.every((s) => /^ZZSONDA\w+-(PAI|[ES]1)$/.test(s)), e.naoApagouPorque.map((t) => t.split(' — ')[0]), Object.values(m.banco).filter((p) => p.id >= 100).every((p) => p.situacao === 'I')], [[], 9, true, ['o DELETE', 'mandar pra lixeira'], true], T('sobrou: ' + e.sobrou)); }
    /* o DELETE que fica SEM RESPOSTA (500): não se manda pra lixeira no escuro — sobra, e é dito */
    { const m = mundo({ apagar: 'cai' }), e = await m.roda(); travas(m, e); assert.deepStrictEqual([e.apagou, e.sobrou.length, m.feitos.filter((x) => x.situ).length, e.naoApagouPorque], [[], 9, 0, ['o DELETE — HTTP 500: {}']]); }
    /* o Bling que só apaga um de cada vez (a sonda apaga as variações e o pai) e o que só deixa apagar o pai depois das variações */
    for (const apagar of ['so-ele', 'filhas-antes']) { const m = mundo({ apagar }), e = await m.roda(); travas(m, e); assert.deepStrictEqual([e.sobrou, e.apagou.length, e.apagou.some((s) => /lixeira/.test(s)), soTeste(m.banco), e.naoApagouPorque.length], [[], 9, false, true, apagar === 'so-ele' ? 0 : 2], T(apagar + ': ' + e.sobrou + ' · ' + e.naoApagouPorque)); }

    /* ═ LIMPAR o que sobrou de rodadas de antes: cada id é LIDO, e só o pai de um produto de teste (com as variações dele) é apagado ═ */
    { const m = mundo({ semear: comVelha() }), e = await m.limpa([900, 50, 777, 901, 900]); travas(m, e);
      assert.deepStrictEqual([e.limpando, e.rodando, e.quem, e.apagou, e.sobrou, e.familias, e.naoApagouPorque, soTeste(m.banco), m.feitos.map((x) => x.m + ' ' + x.id)], [true, false, 'diego', [VELHA + '-PAI', VELHA + '-E1', VELHA + '-S1'], [], [{ sku: VELHA, ids: { PAI: 900, E1: 901, S1: 902 } }], [], true, ['DELETE 900']], T(JSON.stringify(e)));
      assert.deepStrictEqual(e.recusados, ['id 50: não é o pai de um produto de teste da sonda (o SKU, o nome ou a situação não batem) — não mexo', 'id 777: não existe (mais) no Bling', 'id 901: não existe (mais) no Bling']);
      assert.ok(ditos.some((t) => t === '[imagens-teste SONDA] diego mandou apagar 4 produto(s) de teste') && ditos.some((t) => t === '[imagens-teste SONDA] a limpeza acabou: 0 passo(s), apagou 3, sobrou 0'), T(ditos.slice(-3).join(' | '))); }
    /* a variação mandada no lugar do pai, o de nome trocado e o de SKU trocado: não são apagados (precisa do SKU E do nome de teste) */
    for (const [semear, id] of [[comVelha(), 901], [(b) => { comVelha()(b); b[900].nome = 'Lixa de verdade'; }, 900], [(b) => { comVelha()(b); b[900].codigo = 'ZZSONDA-PAI'; }, 900], [(b) => { comVelha()(b); b[900].codigo = 'LIXA-PAI'; }, 900]]) { const m = mundo({ semear }), e = await m.limpa([id]);
      assert.deepStrictEqual([e.apagou, e.recusados.length, m.feitos, Object.keys(m.banco).length], [[], 1, [], 4], T('limpar ' + id + ': ' + JSON.stringify(e.recusados))); }
    /* o de teste que ficou ATIVO (a rodada com `ativos` interrompida) é de teste do mesmo jeito: sai */
    { const m = mundo({ semear: comVelha('A') }), e = await m.limpa([900]); travas(m, e); assert.deepStrictEqual([e.apagou.length, e.recusados, soTeste(m.banco)], [3, [], true]); }
    /* o que já está na lixeira é de teste e sai de vez; no Bling em que o DELETE só vale na lixeira, o inativo vai pra lá antes */
    { const m = mundo({ semear: comVelha('E'), apagar: 'so-da-lixeira' }), e = await m.limpa([900]); travas(m, e); assert.deepStrictEqual([e.apagou.length, e.sobrou, soTeste(m.banco), m.feitos.map((x) => x.m)], [3, [], true, ['DELETE']]); }
    { const m = mundo({ semear: comVelha(), apagar: 'so-da-lixeira' }), e = await m.limpa([900]); travas(m, e); assert.deepStrictEqual([e.apagou, e.sobrou, soTeste(m.banco), m.feitos.map((x) => x.m + (x.situ ? ' lixeira' : ''))], [[VELHA + '-PAI', VELHA + '-E1', VELHA + '-S1'], [], true, ['DELETE', 'PATCH lixeira', 'DELETE']]); }
    /* (Codex, #2678) o pai lido uma vez e que NÃO responde na 2ª, num Bling que apaga um de cada vez: as variações saem da 1ª leitura — nada fica pra trás sem ser dito */
    { let n = 0; const m = mundo({ semear: comVelha(), apagar: 'so-ele', antes: (me, id) => (me === 'GET' && id === 900 && ++n === 2 ? [500, {}] : null) }), e = await m.limpa([900]); travas(m, e);
      assert.deepStrictEqual([e.apagou, e.sobrou, soTeste(m.banco)], [[VELHA + '-PAI', VELHA + '-E1', VELHA + '-S1'], [], true], T(JSON.stringify([e.apagou, e.sobrou]))); }
    /* o pai que só diz os ids e uma variação que não se deixa ler: NADA da família é apagado (sem o pai, a variação que ficasse não seria mais achada), e fica dito */
    { const m = mundo({ semear: comVelha(), resumo: true, apagar: 'so-ele', antes: (me, id) => (me === 'GET' && id === 902 ? [500, {}] : null) }), e = await m.limpa([900]);
      assert.deepStrictEqual([e.apagou, e.sobrou, e.familias, m.feitos, Object.keys(m.banco).length], [[], [VELHA + '-PAI (não consegui ler todas as variações dele: não apaguei nada desta família — mande de novo)'], [], [], 4], T(JSON.stringify(e))); }
    /* o id que não deu pra ler: não se sabe o que é — fica em `sobrou`, não em `recusados`, e nada é apagado */
    { const m = mundo({ semear: comVelha(), antes: (me, id) => (me === 'GET' && id === 900 ? [500, {}] : null) }), e = await m.limpa([900]); assert.deepStrictEqual([e.sobrou, e.recusados, e.apagou, m.feitos], [['id 900 (não consegui ler: HTTP 500: {})'], [], [], []]); }
    /* uma por vez: a limpeza não começa com uma rodada em curso, nem a rodada com a limpeza */
    { const m = mundo({ semear: comVelha() }), r1 = await m.pede({ componente: '5xLIXA-600', link: LINK }), r2 = await m.pede({ limpar: [900] }); assert.deepStrictEqual([r1.st, r2.st, /^já tem uma sonda rodando/.test(r2.r.erro)], [200, 409, true]); await m.acaba(); assert.ok(m.banco[900], T('a limpeza recusada não apagou'));
      const r3 = await m.pede({ limpar: [900] }), r4 = await m.pede({ componente: '5xLIXA-600', link: LINK }); assert.deepStrictEqual([r3.st, r4.st], [200, 409]); await m.acaba(); assert.ok(!m.banco[900]); }

    /* ═ o EAN: o Bling que RECUSA a criação com o EAN de teste — a família nasce sem (um pedido a mais, só depois da recusa) e a sonda diz que ali não mede o EAN ═ */
    { const m = mundo({ ean: 'recusa' }), e = await m.roda(); travas(m, e); const p = e.passos[4], posts = m.feitos.filter((x) => x.m === 'POST');
      assert.deepStrictEqual([posts.length, posts.map((x) => (x.c.variacoes || []).some((v) => v.gtin)), p.aceito, p.eans, /^o Bling recusou a criação com os EANs de teste \(HTTP 400: .*GTIN inválido.*\): criada SEM EAN — nesta família a sonda não mede se o EAN se perde$/.test(p.semEan), e.passos.length, e.sobrou],
        [7, [false, false, true, false, true, false, false], true, undefined, true, 12, []], T(JSON.stringify(p))); }
    /* o Bling que cria e NÃO guarda o EAN: dito, com as variações em que faltou */
    { const m = mundo({ ean: 'some' }), e = await m.roda(); travas(m, e); assert.strictEqual(e.passos[4].eans, 'o Bling NÃO guardou o EAN de teste em E1, S1: nessa(s) a sonda não mede se o EAN se perde'); }

    /* ═ A TRAVA: o pai que devolve, entre as variações, um produto que NÃO é da sonda — ela não o conta como dela, não grava foto nele e não o apaga ═ */
    for (const resumo of [false, true]) for (const intruso of [true, 'parecido']) for (const apagar of [undefined, 'so-ele']) { const m = mundo({ intruso, resumo, apagar, patch: 'grava' }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([Object.keys(e.passos[4].fotos), e.sobrou, m.banco[50].situacao], [['PAI', 'E1', 'S1'], [], 'A'], T('o intruso ficou de fora (' + [resumo, intruso, apagar] + ')')); }

    /* ═ a criação que não se sabe se aconteceu (o Bling caiu sem responder e o SKU não aparece na busca): fica dito pra procurar, pelo SKU; sem resposta não se cria de novo ═ */
    { let n = 0; const m = mundo({ antes: (me, id) => (me === 'POST' && ++n === 2 ? [500, {}] : null) }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.sobrou.length, /^ZZSONDA\w+B-PAI \(não sei se foi criada: procure no Bling\)$/.test(e.sobrou[0]), m.feitos.filter((x) => x.m === 'POST').length, e.apagou.length], [1, true, 4, 8], T('sobrou: ' + e.sobrou)); }
    /* a criação que o Bling FEZ e respondeu 500: o produto de teste é inativo, e a busca de sempre só vê o ativo — a sonda procura entre TODOS, acha, mede e apaga */
    { const m = mundo({ postCai: 3 }), e = await m.roda(); travas(m, e); assert.deepStrictEqual([e.sobrou, e.apagou.length, e.passos[4].aceito, gravacoes(e).length, soTeste(m.banco), m.feitos.filter((x) => x.m === 'POST').length], [[], 9, true, 7, true, 5], T('sobrou: ' + e.sobrou + ' — sem resposta não se cria de novo (podia criar duas)')); }
    /* ═ o pai que NÃO SE LÊ (nem na criação, nem na hora de apagar), num Bling que apaga um de cada vez: as variações são achadas pelos ids que a criação devolveu (conferidos
       pelo SKU) e apagadas; o pai, que não deu pra reler, não é dado por apagado ═ */
    { const m = mundo({ apagar: 'so-ele', antes: (me, id) => (me === 'GET' && id === 102 ? [500, {}] : null) }), e = await m.roda(); travas(m, e); const C = e.passos[4].familia;
      assert.deepStrictEqual([e.sobrou, [103, 104].map((id) => !!m.banco[id]), e.apagou.filter((t) => t.startsWith(C)).map((t) => t.slice(-2)).sort()], [[C + '-PAI (não consegui conferir)'], [false, false], ['E1', 'S1']], T(JSON.stringify([e.sobrou, e.apagou]))); }
    /* e se nem a criação disse os ids: as variações ficam no Bling — e a sonda DIZ, pelo SKU, em vez de dar a limpeza por feita */
    { const m = mundo({ apagar: 'so-ele', postSemFilhas: true, antes: (me, id) => (me === 'GET' && id === 102 ? [500, {}] : null) }), e = await m.roda(); travas(m, e); const C = e.passos[4].familia;
      assert.deepStrictEqual([e.sobrou, m.banco[103].situacao, /não achei no Bling a\(s\) variação\(ões\) E1, S1/.test(e.passos[4].leitura)], [[C + '-PAI (não consegui conferir)', C + '-E1 (não achei pra apagar: procure no Bling)', C + '-S1 (não achei pra apagar: procure no Bling)'], 'I', true], T(JSON.stringify(e.sobrou))); }

    /* ═ quebrou no meio (o Bling cai em metade das leituras depois do 1º pedido de foto): o que foi criado é apagado do mesmo jeito, e o que não deu pra reler NÃO é dado por apagado ═ */
    { let caiu = false; const m = mundo({ antes: (me, id, c, n) => { if (me === 'PATCH') caiu = true; return caiu && me === 'GET' && n % 2 ? [500, {}] : null; } }), e = await m.roda(); travas(m, e);
      assert.ok(m.feitos.some((x) => x.m === 'DELETE') && e.rodando === false && e.fim && e.passos.some((p) => /não consegui ler/.test(p.leitura || '')), T('o Bling caiu e a sonda foi até o fim: ' + JSON.stringify(e).slice(0, 400)));
      assert.ok(e.sobrou.some((t) => / \(não consegui conferir\)$/.test(t)) && e.apagou.length > 0, T('sobrou: ' + e.sobrou + ' · apagou: ' + e.apagou)); }
    /* ═ QUEBROU de verdade (a montagem do corpo do 2º produto lança — é código nosso): a rodada para, diz que quebrou (sem o link) e APAGA o que já tinha criado ═ */
    { const m = mundo({ montar: (base, k) => { if (/B-/.test(k.sku)) throw new Error('montagem quebrou em ' + LINK); return montarCorpo(base, k); } }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.quebrou, e.rodando, e.sobrou, e.apagou.length, m.feitos.filter((x) => x.m === 'POST').length, soTeste(m.banco)], ['montagem quebrou em (o link da foto)', false, [], 1, 1, true], T(JSON.stringify(e).slice(0, 500))); }
    /* a criação recusada: nada foi criado, nada é alterado nem apagado */
    { const m = mundo({ antes: (me) => (me === 'POST' ? [400, { error: { description: 'situação inválida' } }] : null) }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.passos.map((p) => p.aceito), e.passos[0].bling, m.feitos.filter((x) => x.m !== 'POST'), e.apagou, e.sobrou], [[false, false, false, false, false], 'HTTP 400: {"error":{"description":"situação inválida"}}', [], [], []]); }

    /* ═ uma por vez: duas que chegam JUNTAS — só uma começa ═ */
    { const m = mundo(), x = { componente: '5xLIXA-600', link: LINK }, r = await Promise.all([m.pede(x), m.pede(x)]);
      assert.deepStrictEqual(r.map((y) => y.st).sort(), [200, 409], T(JSON.stringify(r))); await m.acaba();
      assert.strictEqual(m.feitos.filter((y) => y.m === 'POST').length, 5, T('só uma rodada criou produto')); travas(m, m.S.estado()); }
    /* a 2ª que chega com a 1ª rodando é recusada, e a 1ª segue */
    { const m = mundo(), r1 = await m.pede({ componente: '5xLIXA-600', link: LINK }), r2 = await m.pede({ componente: '5xLIXA-600', link: LINK }), meio = (await m.pede({ ver: true })).r;
      assert.deepStrictEqual([r1.st, r2.st, /^já tem uma sonda rodando/.test(r2.r.erro), meio.rodando], [200, 409, true, true]); await m.acaba();
      assert.deepStrictEqual([m.S.estado().rodando, m.feitos.filter((x) => x.m === 'POST').length], [false, 5], T('só uma rodada criou produto')); travas(m, m.S.estado()); }

    /* ═ o andamento no disco: a rodada fica guardada (sem o link); o serviço que reinicia no meio não deixa o que foi criado sem registro, e não trava a próxima ═ */
    { const fs = require('fs'), arq = require('path').join(require('os').tmpdir(), 'sonda-teste-' + process.pid + '.json'); try { fs.unlinkSync(arq); } catch (x) { /* não existia */ }
      const m = mundo({ arquivo: arq, patch: 'recusa' }), e = await m.roda(), noDisco = JSON.parse(fs.readFileSync(arq, 'utf8'));
      assert.deepStrictEqual([noDisco, fs.readFileSync(arq, 'utf8').includes(LINK), noDisco.familias.map((f) => Object.keys(f.ids).length)], [JSON.parse(JSON.stringify(e)), false, [1, 1, 3, 3, 1]], T('o que está no disco é o que a rota mostra'));
      /* outro processo (o serviço reiniciou): o que acabou é mostrado como acabou */
      assert.deepStrictEqual((await mundo({ arquivo: arq }).pede({ ver: true })).r, noDisco);
      /* o que estava RODANDO quando o serviço caiu: a rota diz que foi interrompida e o que ela já tinha criado — e uma rodada nova pode começar */
      fs.writeFileSync(arq, JSON.stringify({ rodando: true, quem: 'diego', desde: '2026-12-31T23:00:00.000Z', passos: [{ passo: 'criar um produto SIMPLES solto (ZZSONDAXA)' }], familias: [{ sku: 'ZZSONDAXA', ids: { PAI: 900 } }] }));
      const m2 = mundo({ arquivo: arq }), v = (await m2.pede({ ver: true })).r;
      assert.deepStrictEqual([v.rodando, v.interrompida, v.familias], [false, 'o serviço reiniciou no meio desta rodada (começou 2026-12-31T23:00:00.000Z): o que ela já tinha criado pode ter ficado no Bling — procure por "ZZSONDA" lá e apague o que achar', [{ sku: 'ZZSONDAXA', ids: { PAI: 900 } }]]);
      const e2 = await m2.roda(); travas(m2, e2); assert.deepStrictEqual([e2.interrompida, e2.passos.length, JSON.parse(fs.readFileSync(arq, 'utf8')).rodando], [undefined, 12, false]);
      /* a limpeza também fica no disco */
      const m3 = mundo({ arquivo: arq, semear: comVelha() }), e3 = await m3.limpa([900]); assert.deepStrictEqual(JSON.parse(fs.readFileSync(arq, 'utf8')), JSON.parse(JSON.stringify(e3)));
      fs.writeFileSync(arq, '{quebrado'); assert.deepStrictEqual((await mundo({ arquivo: arq }).pede({ ver: true })).r, { nunca: true }); fs.unlinkSync(arq); }

    /* ═ as peças: o que é "de teste", o retrato e o que mudou ═ */
    { const t = { codigo: 'ZZSONDAMYC7XBNCA-PAI', nome: MARCA + 'ZZSONDAMYC7XBNCA-PAI', situacao: 'I' }, com = (x) => Object.assign({}, t, x);
      assert.deepStrictEqual([sonda.deTeste(t), sonda.deTeste(com({ situacao: 'E' })), sonda.deTeste(com({ situacao: 'E' }), true), sonda.deTeste(com({ situacao: 'A' }), true), sonda.deTeste(com({ codigo: 'ZZSONDAMYC7XBNCA-S1' })), sonda.deTeste(com({ codigo: 'XZZSONDAMYC7XBNCA-PAI' })),
        sonda.deTeste(com({ codigo: 'ZZSONDAMYC7XBNCF-PAI-X' })), sonda.deTeste(com({ codigo: 'ZZSONDA-PAI' })), sonda.deTeste(com({ nome: 'x ' + t.nome })), sonda.deTeste(com({ nome: undefined })), sonda.deTeste(null), sonda.deTeste(com({ codigo: 'ZZSONDAMYC8GMZFE-PAI' }))],
        [true, false, true, true, false, false, false, false, false, false, false, true]);
      assert.deepStrictEqual([sonda.deTeste(com({ situacao: 'A' })), sonda.deTeste(com({ situacao: 'E', nome: 'x' }), true), sonda.deTeste(com({ situacao: undefined }))], [true, false, true], T('a situação não decide; só o que está na lixeira não serve pra medir'));
      const p = { id: 7, codigo: 'X', variacoes: [{ id: 8 }], midia: { video: { url: 'v' }, imagens: { externas: [{ link: 'a' }], internas: [{ link: 'i' }] } }, estrutura: { tipoEstoque: 'V', componentes: [{ produto: { id: 3 }, quantidade: 4 }, { componente: { id: 5 }, quantidade: 1 }] } };
      assert.deepStrictEqual([sonda.mudou(null, {}), sonda.mudou(sonda.retrato(p), null), sonda.mudou(sonda.retrato(p), sonda.retrato(p)), sonda.mudou(sonda.retrato(p), sonda.retrato(Object.assign({}, p, { codigo: 'Y', variacoes: [] })))], [[], ['SUMIU (não se lê mais no Bling)'], [], ['codigo: "X" → "Y"', 'variacoes: 1 → 0']]);
      assert.deepStrictEqual(sonda.retrato(p), { id: 7, codigo: 'X', variacoes: 1, 'estrutura.tipoEstoque': 'V', 'estrutura.componentes': [[3, 4], [5, 1]] });
      /* o retrato é o cadastro INTEIRO: o campo que ninguém listou também é conferido — o que some, o que aparece, o de dentro; só a foto fica de fora */
      const q = { id: 1, tributacao: { ncm: '1', origem: 0 }, fornecedor: { id: 3, contato: { nome: 'F' } }, camposCustomizados: [{ id: 1, valor: 'a' }], observacoes: '', imagemURL: 'capa', midia: { imagens: { externas: [{ link: 'a' }] } } };
      assert.deepStrictEqual(sonda.retrato(q), { id: 1, 'tributacao.ncm': '1', 'tributacao.origem': 0, 'fornecedor.id': 3, 'fornecedor.contato.nome': 'F', camposCustomizados: [{ id: 1, valor: 'a' }], observacoes: '' });
      assert.deepStrictEqual(sonda.mudou(sonda.retrato(q), sonda.retrato({ id: 1, tributacao: { ncm: '1', origem: 0, cest: '9' }, camposCustomizados: [], observacoes: '', imagemURL: 'outra', midia: {} })), ['fornecedor.id: 3 → (sem)', 'fornecedor.contato.nome: "F" → (sem)', 'camposCustomizados: [{"id":1,"valor":"a"}] → []', 'tributacao.cest: (sem) → "9"']); }
    /* o campo que muda junto com a foto é dito, com o teto por passo */
    { let mexeu = false; const m = mundo({ patch: 'grava', antes: (me, id) => { if (me === 'PATCH' && id === 100 && !mexeu) { mexeu = true; m.banco[100].preco = 0; for (let i = 0; i < 70; i++) m.banco[100]['novo' + i] = i; } return null; } }), e = await m.roda(), q = passoDe(e, 'A', 'PAI').mudou;
      assert.deepStrictEqual([q.length, q[0], q[1], q[60]], [61, 'PAI — preco: 12.34 → 0', 'PAI — novo0: (sem) → 0', '… e mais 11 campo(s)']); }

    /* ═ pela rota do módulo de verdade, nas três empresas: ligada, só com sessão e só do admin; o pedido torto não encosta no Bling ═ */
    { const { montar } = require('./_kit-bling-falso');
      for (const pasta of ['amb-drive-imagens', 'good-drive-imagens', 'girassol-drive-imagens']) { const m = montar(pasta), R = '/api/kit-sonda-fotos';
        const r = [await m.pedir(R, { ver: true }), await m.pedir(R, { ver: true }, 'f'), await m.pedir(R, { ver: true }, 'ninguem'), await m.pedir(R, { componente: 'K5G', link: 'ftp://x' }), await m.pedir(R, { ver: true }, 't', 'GET'), await m.pedir(R, { limpar: [] }), await m.pedir(R, { limpar: [5] }, 'f')];
        assert.deepStrictEqual([r[0].st, r[0].j, r[1].st, r[1].j, r[2].st, r[3].st, r[4].st, r[5].st, r[6].st, m.posts], [200, { nunca: true }, 403, { erro: 'a sonda é só do administrador' }, 401, 400, 404, 400, 403, []], T(pasta + ': ' + JSON.stringify(r.map((x) => [x.st, x.j])))); } }
  } finally { console.log = fala; }
  console.log('[KIT-SONDA] ok — a sonda das fotos só mexe em produto de teste (o que ela cria, ou o antigo conferido), mede pelo caminho do painel tipo por tipo e diz o que gravou, o que não gravou e o que não sabe; apaga no fim (o DELETE e, recusado, a lixeira antes) sem dar por apagado o que não conferiu; só o admin, uma por vez, sem link na resposta');
})().catch((e) => { console.error('FALHOU', e.stack); process.exit(1); });
