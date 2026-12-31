'use strict';
/* 31/12/2026 — a SONDA das fotos no kit de variações (lib/drive-imagens-kit-sonda). O dono, com as fotos que não copiavam ("não tá conseguindo copiar as imagens, pq será?"): o
   Bling aceita o PATCH da foto pelos dois campos e não grava, no pai do kit e nas variações. Antes de tentar a alteração completa (PUT) num kit de verdade — ela regrava o
   cadastro inteiro —, a sonda tenta em produtos de TESTE que ela cria e apaga.
   A peça de produção (a sonda, o `montarCorpo` do Criar kits e a peça que fala com o Bling), com a rede do Bling falsa e sem o porteiro. O que este teste cobra é a SONDA: que
   ela só mexe no que criou, apaga no fim (também quando quebra), conta as fotos e acusa o campo que mudou — em Blings que se comportam de jeitos diferentes.
   Marcador estável [KIT-SONDA]. */
const assert = require('assert');
const { criar: criarBling } = require('../lib/drive-imagens-bling');
const sonda = require('../lib/drive-imagens-kit-sonda');
const { montarCorpo } = require('../lib/drive-imagens-kit');
const T = (t) => '[KIT-SONDA] ' + t;
const LINK = 'https://fotos.exemplo/lixa-1.jpg';
const copia = (x) => JSON.parse(JSON.stringify(x));
const LIXA = { id: 50, codigo: '5xLIXA-600', nome: '5 x Lixas Folha D\'Água 225x275mm GRÃO:600', formato: 'S', situacao: 'A', tipo: 'P', preco: 16.5, unidade: 'KIT', marca: 'Magazine Girassol', descricaoCurta: 'São 5 lixas.',
  pesoBruto: 0.1, pesoLiquido: 0.1, dimensoes: { altura: 1, largura: 23, profundidade: 28, unidadeMedida: 1 }, categoria: { id: 9 }, tributacao: { origem: 1, ncm: '6805.20.00', cest: '' },
  midia: { imagens: { externas: [{ link: 'https://fotos.exemplo/da-lixa.jpg' }], internas: [] } } };

/* Um Bling de mentira. `o` diz como ESTE Bling se comporta:
   postFoto: false (a foto mandada na criação não entra) | 'interna' (entra, mas o Bling a guarda como foto DELE, por upload) · postSemFilhas: a criação não devolve os ids das
   variações · ean: 'recusa' (a criação com EAN dá 400) | 'some' (cria e não guarda o EAN) ·
   put: 'grava' (o PUT regrava o produto com o que veio e a foto entra) | 'perde' (regrava e ZERA o preço e a composição) | 'bagunca' (regrava e põe 70 campos novos) | 'perde-ean' (regrava e apaga o EAN) | 'recusa' (400, repetindo o link) | 'ignora' (200, nada muda)
   putPaiSemLista: 'apaga' (as variações que não vieram somem) | 'mantem' · resumo: o pai devolve as variações só com o id
   apagar: 'tudo' (apagar o pai leva as variações) | 'so-ele' | 'filhas-antes' (o pai só sai depois das variações) | 'nada' (recusa) · intruso: o pai devolve, entre as variações, um produto que NÃO é da sonda — true: o
     componente (id 50); 'parecido': o id 60, com um SKU do mesmo tamanho e o mesmo fim ("…-S1"), mas de outro começo
   putPaiRecria: o PUT do pai com a lista APAGA as variações e cria outras, com outro id */
function mundo(o = {}) {
  const banco = { 50: copia(LIXA) }, feitos = []; let prox = 100, chamadas = 0;
  const resp = (st, c) => ({ ok: st < 300, status: st, headers: { get: () => null }, text: async () => (c === undefined ? '' : JSON.stringify(c)) });
  const filhasDe = (id) => Object.values(banco).filter((p) => p.variacao && p.variacao.produtoPai && p.variacao.produtoPai.id === id).sort((a, b) => a.variacao.ordem - b.variacao.ordem);
  const guarda = (c, id, pai) => { const p = Object.assign({}, c, { id }); delete p.variacoes; const im = (c.midia || {}).imagens || {}; const nova = !banco[id], l = (im.imagensURL || []).filter((f) => f.link); p.midia = { imagens: { externas: nova && o.postFoto !== undefined ? [] : l, internas: nova && o.postFoto === 'interna' ? l.map(() => ({ link: 'https://bling.s3/vence' })) : [] } };
    if (pai) p.variacao = Object.assign({}, c.variacao, { produtoPai: Object.assign({}, (c.variacao || {}).produtoPai, { id: pai }) }); return p; };
  const mostra = (p) => { if (!p) return null; const r = copia(p); if (r.formato === 'V') { r.variacoes = filhasDe(p.id).map((f) => (o.resumo ? { id: f.id } : copia(f)));
      if (o.intruso === 'parecido') banco[60] = { id: 60, codigo: 'Q'.repeat(p.codigo.length - 4) + '-S1', nome: 'de outro dono', formato: 'S', situacao: 'A', preco: 99, midia: { imagens: { externas: [], internas: [] } } };
      if (o.intruso) { const x = banco[o.intruso === 'parecido' ? 60 : 50]; r.variacoes.push(o.resumo ? { id: x.id } : copia(x)); } } return r; };
  const rede = async (url, op) => {
    const u = new URL(url), m = op.method, id = Number(u.pathname.split('/').pop()) || null, c = op.body ? JSON.parse(op.body) : null; chamadas++;
    if (o.antes) { const r = o.antes(m, id, c, chamadas); if (r) return resp(r[0], r[1]); }
    if (m === 'GET' && !id) { const q = u.searchParams.get('codigo').toUpperCase(); return resp(200, { data: Object.values(banco).filter((p) => p.codigo.toUpperCase() === q && p.situacao !== 'E').map((p) => ({ id: p.id, codigo: p.codigo, nome: p.nome })) }); }
    if (m === 'GET') return banco[id] ? resp(200, { data: mostra(banco[id]) }) : resp(404, { error: { type: 'RESOURCE_NOT_FOUND' } });
    feitos.push({ m, id, c });
    if (m === 'POST') {
      if (o.ean === 'recusa' && (c.variacoes || []).some((v) => v.gtin)) return resp(400, { error: { type: 'VALIDATION_ERROR', description: 'GTIN inválido' } });
      const pai = prox++; banco[pai] = guarda(c, pai); const salvas = (c.variacoes || []).map((v) => { const f = prox++; banco[f] = guarda(v, f, pai); if (o.ean === 'some') { delete banco[f].gtin; delete banco[f].gtinEmbalagem; } return { id: f, nomeVariacao: v.variacao.nome }; });
      return resp(201, { data: Object.assign({ id: pai, warnings: [] }, o.postSemFilhas ? {} : { variations: { saved: salvas } }) }); }
    if (!banco[id]) return resp(404, { error: { type: 'RESOURCE_NOT_FOUND' } });
    if (m === 'PATCH') return resp(200, { data: { id, variations: null, warnings: [] } });   /* como o de verdade: aceita e não grava a foto */
    if (m === 'DELETE') { if (o.apagar === 'nada' || (o.apagar === 'filhas-antes' && filhasDe(id).some((f) => f.situacao !== 'E'))) return resp(400, { error: { description: 'não pode apagar' } }); const some = (x) => { banco[x].situacao = 'E'; }; if (o.apagar !== 'so-ele') filhasDe(id).forEach((f) => some(f.id)); some(id); return resp(204); }
    /* PUT */
    if (o.put === 'recusa') return resp(400, { error: { type: 'VALIDATION_ERROR', description: 'não aceitei a imagem ' + ((((c.midia || {}).imagens || {}).imagensURL || [{}])[0] || {}).link } });
    if (o.put === 'ignora') return resp(200, { data: { id } });
    const regrava = (x, corpo) => { const pai = banco[x].variacao && banco[x].variacao.produtoPai.id; banco[x] = guarda(corpo, x, pai); if (o.put === 'perde') { banco[x].preco = 0; delete banco[x].estrutura; } if (o.put === 'bagunca') for (let i = 0; i < 70; i++) banco[x]['novo' + i] = i; if (o.put === 'perde-ean') { banco[x].gtin = ''; banco[x].gtinEmbalagem = ''; } };
    if (banco[id].formato === 'V') {
      const antes = filhasDe(id).map((f) => f.id), vieram = Array.isArray(c.variacoes) ? c.variacoes.map((v) => v.id) : null;
      if (vieram && o.putPaiRecria) { antes.forEach((x) => { delete banco[x]; }); c.variacoes.forEach((v) => { const f = prox++; banco[f] = guarda(v, f, id); }); regrava(id, c); return resp(200, { data: { id } }); }
      if (vieram) c.variacoes.forEach((v) => regrava(v.id, v));
      if (vieram ? true : o.putPaiSemLista !== 'mantem') antes.filter((x) => !(vieram || []).includes(x)).forEach((x) => { delete banco[x]; });
    }
    regrava(id, c); return resp(200, { data: { id, warnings: [] } });
  };
  const BL = criarBling({ tokens: { garantirToken: async () => 't', renovarToken: async () => 't', lerTokens: () => ({ access_token: 't' }) }, conta: 'teste', rotulo: 'imagens-teste', pausaMs: 0, buscar: rede, porteiro: { chamar: (f) => f() } });
  const S = sonda.criar({ bling: BL, rotulo: 'imagens-teste', montarCorpo: o.montar || montarCorpo, arquivo: o.arquivo, pausaMs: 0 });
  const pede = (corpo, perfil = 'admin') => S.rota({ corpo, quem: 'diego', perfil });
  /* começa e espera acabar → o que a rota mostra no fim */
  const roda = async (corpo = { componente: '5xLIXA-600', link: LINK }) => { const r = await pede(corpo); assert.deepStrictEqual([r.st, r.r.comecou], [200, true], T(JSON.stringify(r)));
    for (let i = 0; i < 4000 && S.estado().rodando; i++) await new Promise((ok) => setTimeout(ok, 1)); assert.strictEqual(S.estado().rodando, false, T('a sonda não acabou')); return (await pede({ ver: true })).r; };
  return { banco, feitos, pede, roda, S };
}
const passoDe = (e, trecho) => { const p = e.passos.filter((x) => x.passo.includes(trecho)); assert.strictEqual(p.length, 1, T('um passo com "' + trecho + '": ' + e.passos.map((x) => x.passo).join(' | '))); return p[0]; };
/* a trava, conferida em TODO mundo: a sonda só altera e apaga o que ELA criou; cria só "ZZSONDA…", inativo; o componente fica como era; a resposta não leva o link */
function travas(m, e) {
  const criados = new Set();
  for (const f of m.feitos.filter((x) => x.m === 'POST')) for (const c of [f.c].concat(f.c.variacoes || [])) assert.ok(/^ZZSONDA[0-9A-Z]+[ABC]-(PAI|[ES]\d)$/.test(c.codigo) && c.situacao === 'I' && /^TESTE SONDA FOTOS \(pode apagar\)/.test(c.nome), T('criou fora do combinado: ' + c.codigo + ' ' + c.situacao));
  Object.values(m.banco).forEach((p) => { if (/^ZZSONDA/.test(p.codigo)) criados.add(p.id); });
  m.feitos.filter((x) => x.m !== 'POST').forEach((x) => assert.ok(x.id !== 50 && x.id !== 60 && (criados.has(x.id) || x.id >= 100), T('mexeu no que não criou: ' + x.m + ' ' + x.id)));
  assert.deepStrictEqual(m.banco[50], LIXA, T('o componente só é lido')); if (m.banco[60]) assert.deepStrictEqual([m.banco[60].situacao, m.banco[60].preco, m.banco[60].midia.imagens.externas], ['A', 99, []], T('o produto de outro dono fica como era'));
  assert.ok(!JSON.stringify(e).includes(LINK) && !/Bearer|access_token/.test(JSON.stringify(e)), T('a resposta não leva o link da foto nem credencial'));
}

(async () => {
  const fala = console.log, ditos = []; console.log = (...a) => ditos.push(a.join(' '));
  try {
    /* ═ quem pode, e o que se pede ═ */
    { const m = mundo();
      assert.deepStrictEqual(await m.pede({ componente: '5xLIXA-600', link: LINK }, 'funcionario'), { st: 403, r: { erro: 'a sonda é só do administrador' } });
      assert.deepStrictEqual(await m.pede({ ver: true }, 'funcionario'), { st: 403, r: { erro: 'a sonda é só do administrador' } });
      assert.deepStrictEqual(await m.pede({ ver: true }), { st: 200, r: { nunca: true } });
      for (const link of ['', 'http://fotos.exemplo/a.jpg', 'https://x', 'https://fotos.exemplo/a b.jpg', 'javascript:alert(1)']) assert.strictEqual((await m.pede({ componente: '5xLIXA-600', link })).st, 400, T('link ' + link));
      assert.deepStrictEqual([await m.pede({ link: LINK }), await m.pede({ componente: 'NAO-EXISTE', link: LINK })], [{ st: 400, r: { erro: 'mande o SKU de um produto simples pra servir de componente do kit de teste (ele só é lido)' } }, { st: 400, r: { erro: 'o SKU "NAO-EXISTE" não existe no Bling' } }]);
      assert.deepStrictEqual(m.feitos, [], T('pedido recusado não encosta no Bling')); }

    /* ═ o Bling em que o PUT grava e não perde nada; o PUT do pai sem a lista apaga as variações; a foto mandada na criação entra ═ */
    { const m = mundo(), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.rodando, e.quem, e.componente, e.quebrou, e.passos.length, e.sobrou], [false, 'diego', '5xLIXA-600', undefined, 9, []], T(JSON.stringify(e).slice(0, 600)));
      assert.strictEqual(e.apagou.length, 6 + 3 + 3, T('apagou as três famílias: ' + e.apagou));
      const z = { PAI: 0, E1: 0, E2: 0, S1: 0, S2: 0, S3: 0 };
      let p = passoDe(e, 'criar a família de teste'.concat(' ', e.passos[0].familia)); assert.deepStrictEqual([p.aceito, p.fotos, e.passos[0].familia.endsWith('A'), p.eans, p.semEan], [true, z, true, 'os 5 EANs de teste ficaram gravados', undefined]);
      /* as variações de teste nascem com EAN de teste — válido (o verificador confere), da faixa 29 (uso interno: não é de produto de verdade), um por variação; o pai, sem (como nos kits do dono) */
      { const cs = m.feitos.filter((x) => x.m === 'POST').map((x) => x.c), eans = cs.flatMap((c) => c.variacoes.map((v) => v.gtin));
        assert.ok(eans.length === 9 && new Set(eans).size === 9 && eans.every((g) => /^29\d{11}$/.test(g) && sonda.ean13(g.slice(0, 12)) === g) && cs.every((c) => !c.gtin && c.variacoes.every((v) => v.gtinEmbalagem === v.gtin)), T('EANs: ' + eans));
        assert.deepStrictEqual([sonda.ean13('789123456789'), sonda.ean13('789000000001'), sonda.ean13('400638133393')], ['7891234567895', '7890000000017', '4006381333931']); }
      p = passoDe(e, 'PATCH da variação simples S1'); assert.deepStrictEqual([p.aceito, p.fotos, p.mudou], [true, z, []], T('o PATCH é aceito e não grava (o que se vê no Bling de verdade)'));
      p = passoDe(e, 'PUT da variação simples S1'); assert.deepStrictEqual([p.aceito, p.fotos, p.mudou], [true, Object.assign({}, z, { S1: 1 }), []]);
      p = passoDe(e, 'PUT da variação com composição E1'); assert.deepStrictEqual([p.aceito, p.fotos, p.mudou], [true, Object.assign({}, z, { S1: 1, E1: 1 }), []], T('a composição não se perde'));
      p = passoDe(e, 'PUT do pai com TODAS as variações'); assert.deepStrictEqual([p.aceito, p.fotos, p.mudou], [true, { PAI: 1, E1: 1, E2: 1, S1: 1, S2: 0, S3: 1 }, []], T('as que já tinham foto seguem com ela'));
      p = passoDe(e, 'PATCH do pai com a lista das variações'); assert.deepStrictEqual([p.aceito, p.fotos.S2, p.mudou], [true, 0, []]);
      p = passoDe(e, 'PUT do pai SEM a lista das variações'); assert.deepStrictEqual([p.aceito, p.fotos, p.mudou], [true, { PAI: 1, S1: null, S2: null }, ['PAI — variacoes: 2 → 0', 'S1 — SUMIU (não se lê mais no Bling)', 'S2 — SUMIU (não se lê mais no Bling)']], T('a variação que some é dita'));
      p = e.passos[8]; assert.deepStrictEqual([/JÁ COM A FOTO/.test(p.passo), p.aceito, p.fotos], [true, true, { PAI: 1, E1: 1, S1: 1 }]);
      /* o que foi mandado: o PUT leva o cadastro inteiro como o Bling devolveu, com o id, a variação e a composição (os dois nomes do componente), e a foto pelo campo oficial */
      const puts = m.feitos.filter((x) => x.m === 'PUT'), s1 = puts[0].c, e1 = puts[1].c, pai = puts[2].c;
      assert.deepStrictEqual([s1.id, s1.codigo.slice(-3), s1.variacao.nome, s1.midia, s1.preco, s1.tributacao.ncm], [puts[0].id, '-S1', 'TESTE:S1', { imagens: { imagensURL: [{ link: LINK }] } }, 12.34, '6805.20.00']);
      assert.deepStrictEqual([e1.estrutura.tipoEstoque, e1.estrutura.componentes], ['V', [{ produto: { id: 50 }, componente: { id: 50 }, quantidade: 2 }]]);
      assert.deepStrictEqual([pai.formato, pai.variacoes.map((v) => [v.codigo.slice(-2), v.id > 0, (v.midia.imagens.imagensURL || []).length]), pai.midia.imagens.imagensURL.length], ['V', [['E1', true, 1], ['E2', true, 1], ['S1', true, 1], ['S2', true, 0], ['S3', true, 1]], 1]);
      assert.ok(!('variacoes' in puts[3].c), T('o PUT sem a lista vai sem a lista'));
      assert.deepStrictEqual(m.feitos.filter((x) => x.m === 'PATCH').map((x) => Object.keys(x.c)), [['midia'], ['variacoes']]);
      assert.ok(ditos.some((t) => /^\[imagens-teste SONDA\] diego começou/.test(t)) && ditos.some((t) => /^\[imagens-teste SONDA\] acabou: 9 passo\(s\), sobrou 0$/.test(t)), T(ditos.join(' | '))); }

    /* ═ o Bling em que o PUT REGRAVA PERDENDO (zera o preço, some a composição): a sonda acusa campo por campo — é o que ela existe pra pegar ═ */
    { const m = mundo({ put: 'perde' }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual(passoDe(e, 'PUT da variação simples S1').mudou, ['S1 — preco: 12.34 → 0']);
      assert.deepStrictEqual(passoDe(e, 'PUT da variação com composição E1').mudou, ['E1 — preco: 12.34 → 0', 'E1 — estrutura.tipoEstoque: "V" → (sem)', 'E1 — estrutura.componentes: [[50,2]] → (sem)']);
      assert.ok(passoDe(e, 'PUT do pai com TODAS as variações').mudou.includes('E2 — estrutura.componentes: [[50,2]] → (sem)')); assert.deepStrictEqual(e.sobrou, []); }

    /* ═ o EAN (Codex, #2674): o PUT que APAGA o EAN é pego — por isso a variação de teste nasce com EAN ═ */
    { const m = mundo({ put: 'perde-ean' }), e = await m.roda(); travas(m, e); const q = passoDe(e, 'PUT da variação simples S1').mudou;
      assert.ok(q.length === 2 && /^S1 — gtin: "29\d{11}" → ""$/.test(q[0]) && /^S1 — gtinEmbalagem: "29\d{11}" → ""$/.test(q[1]), T('mudou: ' + q)); }
    /* o Bling que RECUSA a criação com o EAN de teste: a família nasce sem EAN (um pedido a mais, só depois da recusa) e a sonda diz que ali não mede o EAN */
    { const m = mundo({ ean: 'recusa' }), e = await m.roda(); travas(m, e); const p = e.passos[0], posts = m.feitos.filter((x) => x.m === 'POST');
      assert.deepStrictEqual([posts.length, posts.map((x) => x.c.variacoes.some((v) => v.gtin)), p.aceito, p.eans, /^o Bling recusou a criação com os EANs de teste \(HTTP 400: .*GTIN inválido.*\): criada SEM EAN — nesta família a sonda não mede se o EAN se perde$/.test(p.semEan), e.passos.length, e.sobrou],
        [6, [true, false, true, false, true, false], true, undefined, true, 9, []], T(JSON.stringify(p))); }
    /* o Bling que cria e NÃO guarda o EAN: dito, com as variações em que faltou */
    { const m = mundo({ ean: 'some' }), e = await m.roda(); travas(m, e); assert.strictEqual(e.passos[0].eans, 'o Bling NÃO guardou o EAN de teste em E1, E2, S1, S2, S3: nessa(s) a sonda não mede se o EAN se perde'); }
    /* o PUT que mexe em campo demais: a lista do passo tem teto, e diz quantos ficaram de fora */
    { const m = mundo({ put: 'bagunca' }), e = await m.roda(); travas(m, e); const q = passoDe(e, 'PUT da variação simples S1').mudou; assert.deepStrictEqual([q.length, q[0], q[60]], [61, 'S1 — novo0: (sem) → 0', '… e mais 10 campo(s)']); }
    /* ═ o PUT recusado (o Bling repete o link na recusa: a resposta da sonda não leva) e o PUT aceito que não muda nada ═ */
    { const m = mundo({ put: 'recusa' }), e = await m.roda(); travas(m, e); const p = passoDe(e, 'PUT da variação simples S1');
      assert.deepStrictEqual([p.aceito, p.bling, p.fotos.S1, p.mudou], [false, 'HTTP 400: {"error":{"type":"VALIDATION_ERROR","description":"não aceitei a imagem (o link da foto)"}}', 0, []]); }
    { const m = mundo({ put: 'ignora' }), e = await m.roda(); travas(m, e); const p = passoDe(e, 'PUT do pai com TODAS as variações'); assert.deepStrictEqual([p.aceito, p.fotos.PAI, p.fotos.E2], [true, 0, 0]); }

    /* ═ o pai que mantém as variações sem a lista; a foto da criação que NÃO entra; o pai que devolve as variações só pelo id ═ */
    { const m = mundo({ putPaiSemLista: 'mantem', postFoto: false, resumo: true }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([passoDe(e, 'PUT do pai SEM a lista das variações').mudou, passoDe(e, 'PUT do pai SEM a lista das variações').fotos, e.passos[8].fotos, e.sobrou], [[], { PAI: 1, S1: 0, S2: 0 }, { PAI: 0, E1: 0, S1: 0 }, []]); }

    /* ═ A TRAVA: o pai que devolve, entre as variações, um produto que NÃO é da sonda — ela não o conta como dela, não altera e não apaga ═ */
    for (const resumo of [false, true]) for (const intruso of [true, 'parecido']) for (const apagar of ['tudo', 'so-ele']) { const m = mundo({ intruso, resumo, apagar }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([Object.keys(e.passos[0].fotos), e.sobrou, m.banco[50].situacao], [['PAI', 'E1', 'E2', 'S1', 'S2', 'S3'], [], 'A'], T('o intruso ficou de fora (' + [resumo, intruso, apagar] + ')')); }

    /* ═ o PUT do pai que RECRIA as variações com outro id (num kit de verdade, o anúncio perderia o vínculo): a sonda diz que as de antes sumiram, e apaga também as recriadas ═ */
    { const m = mundo({ putPaiRecria: true, apagar: 'so-ele' }), e = await m.roda(); travas(m, e); const p = passoDe(e, 'PUT do pai com TODAS as variações');
      assert.deepStrictEqual([p.mudou.filter((t) => /SUMIU/.test(t)).length, p.fotos.E1, e.sobrou, e.apagou.filter((t) => /recriada, id \d+/.test(t)).length], [5, null, [], 5], T(JSON.stringify([p.mudou, e.apagou])));
      assert.ok(Object.values(m.banco).every((x) => x.id === 50 || x.situacao === 'E'), T('nada de teste ficou vivo')); }
    /* a criação que não se sabe se aconteceu (o Bling caiu sem responder e o SKU não aparece na busca): fica dito pra procurar, pelo SKU */
    { let n = 0; const m = mundo({ antes: (me, id) => (me === 'POST' && ++n === 2 ? [500, {}] : me === 'GET' && !id && n === 2 ? [200, { data: [] }] : null) }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.sobrou.length, /^ZZSONDA\w+B-PAI \(não sei se foi criada: procure no Bling\)$/.test(e.sobrou[0]), m.feitos.filter((x) => x.m === 'POST').length], [1, true, 2], T('sobrou: ' + e.sobrou + ' — sem resposta não se cria de novo (podia criar duas)')); }
    /* ═ (Codex, #2674) o pai que NÃO SE LÊ (nem na criação, nem na hora de apagar), num Bling que apaga um de cada vez: as variações são achadas pelos ids que a criação devolveu
       (conferidos pelo SKU) e apagadas; o pai, que não deu pra reler, não é dado por apagado ═ */
    { const m = mundo({ apagar: 'so-ele', antes: (me, id) => (me === 'GET' && id === 100 ? [500, {}] : null) }), e = await m.roda(); travas(m, e); const A = e.passos[0].familia;
      assert.deepStrictEqual([e.sobrou, [101, 102, 103, 104, 105].map((id) => m.banco[id].situacao), e.apagou.filter((t) => t.startsWith(A)).map((t) => t.slice(-2)).sort()], [[A + '-PAI (não consegui conferir)'], ['E', 'E', 'E', 'E', 'E'], ['E1', 'E2', 'S1', 'S2', 'S3']], T(JSON.stringify([e.sobrou, e.apagou]))); }
    /* e se nem a criação disse os ids: as variações ficam no Bling — e a sonda DIZ, pelo SKU, em vez de dar a limpeza por feita */
    { const m = mundo({ apagar: 'so-ele', postSemFilhas: true, antes: (me, id) => (me === 'GET' && id === 100 ? [500, {}] : null) }), e = await m.roda(); travas(m, e); const A = e.passos[0].familia;
      assert.deepStrictEqual([e.sobrou, m.banco[101].situacao, /não achei no Bling a\(s\) variação\(ões\) E1, E2, S1, S2, S3/.test(e.passos[0].leitura)], [[A + '-PAI (não consegui conferir)'].concat(['E1', 'E2', 'S1', 'S2', 'S3'].map((a) => A + '-' + a + ' (não achei pra apagar: procure no Bling)')), 'I', true], T(JSON.stringify(e.sobrou))); }
    /* o pai que não se lê só duas vezes (na criação e na hora de apagar): tudo é apagado e conferido */
    { let n = 0; const m = mundo({ apagar: 'so-ele', postSemFilhas: true, antes: (me, id) => (me === 'GET' && id === 106 && ++n <= 1 ? [500, {}] : null) }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.sobrou, Object.values(m.banco).every((p) => p.id === 50 || p.situacao === 'E')], [[], true], T('a leitura que falhou na criação responde na hora de apagar: ' + e.sobrou)); }

    /* ═ apagar: o Bling que só apaga um de cada vez (a sonda apaga as variações e o pai); o que não deixa apagar (a sonda diz o que sobrou, pelo SKU) ═ */
    for (const apagar of ['so-ele', 'filhas-antes']) { const m = mundo({ apagar, putPaiSemLista: 'mantem' }), e = await m.roda(); travas(m, e); assert.deepStrictEqual([e.sobrou, e.apagou.length], [[], 12], T(apagar + ': ' + e.sobrou)); assert.ok(Object.values(m.banco).every((p) => p.id === 50 || p.situacao === 'E')); }
    /* a foto que o Bling guarda como DELE (por upload) também é foto: conta */
    { const m = mundo({ postFoto: 'interna' }), e = await m.roda(); travas(m, e); assert.deepStrictEqual(e.passos[8].fotos, { PAI: 1, E1: 1, S1: 1 }); }
    { const m = mundo({ apagar: 'nada' }), e = await m.roda(); travas(m, e);   /* (as duas da família B já tinham sumido no PUT do pai sem a lista: não se leem mais) */
      assert.deepStrictEqual([e.apagou.map((s) => s.slice(-4)), e.sobrou.length, e.sobrou.every((s) => /^ZZSONDA\w+-(PAI|[ES]\d)$/.test(s))], [['B-S1', 'B-S2'], 10, true], T('sobrou: ' + e.sobrou)); }

    /* ═ quebrou no meio (o Bling caiu na leitura de volta do 3º passo em diante): o que foi criado é apagado do mesmo jeito, e a rodada diz que quebrou ═ */
    { let caiu = false; const m = mundo({ antes: (me, id, c, n) => { if (me === 'PUT') caiu = true; return caiu && me === 'GET' && n % 2 ? [500, {}] : null; } }), e = await m.roda(); travas(m, e);
      assert.ok(m.feitos.some((x) => x.m === 'DELETE') && e.rodando === false && e.fim && e.passos.some((p) => /não consegui ler/.test(p.leitura || '')), T('o Bling caiu e a sonda foi até o fim: ' + JSON.stringify(e).slice(0, 400)));
      /* e o que não deu pra reler depois de apagar NÃO é dado por apagado */
      assert.ok(e.sobrou.some((t) => / \(não consegui conferir\)$/.test(t)) && e.apagou.length > 0, T('sobrou: ' + e.sobrou + ' · apagou: ' + e.apagou)); }
    /* ═ QUEBROU de verdade (a montagem do corpo da 2ª família lança — é código nosso): a rodada para, diz que quebrou e APAGA o que já tinha criado ═ */
    { const m = mundo({ montar: (base, k) => { if (/B-/.test(k.sku)) throw new Error('montagem quebrou em ' + LINK); return montarCorpo(base, k); } }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.quebrou, e.rodando, e.sobrou, e.apagou.length, m.feitos.filter((x) => x.m === 'POST').length, Object.values(m.banco).every((p) => p.id === 50 || p.situacao === 'E')], ['montagem quebrou em (o link da foto)', false, [], 6, 1, true], T(JSON.stringify(e).slice(0, 500))); }
    /* a criação recusada: nada foi criado, nada é alterado nem apagado */
    { const m = mundo({ antes: (me) => (me === 'POST' ? [400, { error: { description: 'situação inválida' } }] : null) }), e = await m.roda(); travas(m, e);
      assert.deepStrictEqual([e.passos.map((p) => p.aceito), e.passos[0].bling, m.feitos.filter((x) => x.m !== 'POST'), e.apagou, e.sobrou], [[false, false, false], 'HTTP 400: {"error":{"description":"situação inválida"}}', [], [], []]); }

    /* ═ uma por vez: duas que chegam JUNTAS — só uma começa ═ */
    { const m = mundo(), x = { componente: '5xLIXA-600', link: LINK }, r = await Promise.all([m.pede(x), m.pede(x)]);
      assert.deepStrictEqual(r.map((y) => y.st).sort(), [200, 409], T(JSON.stringify(r)));
      for (let i = 0; i < 4000 && m.S.estado().rodando; i++) await new Promise((ok) => setTimeout(ok, 1));
      assert.strictEqual(m.feitos.filter((y) => y.m === 'POST').length, 3, T('só uma rodada criou produto')); travas(m, m.S.estado()); }
    /* ═ uma por vez: a 2ª que chega com a 1ª rodando é recusada, e a 1ª segue ═ */
    { const m = mundo(), r1 = await m.pede({ componente: '5xLIXA-600', link: LINK }), r2 = await m.pede({ componente: '5xLIXA-600', link: LINK }), meio = (await m.pede({ ver: true })).r;
      assert.deepStrictEqual([r1.st, r2.st, /^já tem uma sonda rodando/.test(r2.r.erro), meio.rodando], [200, 409, true, true]);
      for (let i = 0; i < 4000 && m.S.estado().rodando; i++) await new Promise((ok) => setTimeout(ok, 1));
      assert.deepStrictEqual([m.S.estado().rodando, m.feitos.filter((x) => x.m === 'POST').length], [false, 3], T('só uma rodada criou produto')); travas(m, m.S.estado()); }

    /* ═ o andamento no disco: a rodada fica guardada (sem o link); o serviço que reinicia no meio não deixa o que foi criado sem registro, e não trava a próxima ═ */
    { const fs = require('fs'), arq = require('path').join(require('os').tmpdir(), 'sonda-teste-' + process.pid + '.json'); try { fs.unlinkSync(arq); } catch (x) { /* não existia */ }
      const m = mundo({ arquivo: arq, put: 'recusa' }), e = await m.roda(), noDisco = JSON.parse(fs.readFileSync(arq, 'utf8'));
      assert.deepStrictEqual([noDisco, fs.readFileSync(arq, 'utf8').includes(LINK), noDisco.familias.map((f) => Object.keys(f.ids).length)], [JSON.parse(JSON.stringify(e)), false, [6, 3, 3]], T('o que está no disco é o que a rota mostra'));
      /* outro processo (o serviço reiniciou): o que acabou é mostrado como acabou */
      assert.deepStrictEqual((await mundo({ arquivo: arq }).pede({ ver: true })).r, noDisco);
      /* o que estava RODANDO quando o serviço caiu: a rota diz que foi interrompida e o que ela já tinha criado — e uma rodada nova pode começar */
      fs.writeFileSync(arq, JSON.stringify({ rodando: true, quem: 'diego', desde: '2026-12-31T23:00:00.000Z', passos: [{ passo: 'criar a família de teste ZZSONDAXA' }], familias: [{ sku: 'ZZSONDAXA', ids: { PAI: 900 } }] }));
      const m2 = mundo({ arquivo: arq }), v = (await m2.pede({ ver: true })).r;
      assert.deepStrictEqual([v.rodando, v.interrompida, v.familias], [false, 'o serviço reiniciou no meio desta rodada (começou 2026-12-31T23:00:00.000Z): o que ela já tinha criado pode ter ficado no Bling — procure por "ZZSONDA" lá e apague o que achar', [{ sku: 'ZZSONDAXA', ids: { PAI: 900 } }]]);
      const e2 = await m2.roda(); travas(m2, e2); assert.deepStrictEqual([e2.interrompida, e2.passos.length, JSON.parse(fs.readFileSync(arq, 'utf8')).rodando], [undefined, 9, false]);
      fs.writeFileSync(arq, '{quebrado'); assert.deepStrictEqual((await mundo({ arquivo: arq }).pede({ ver: true })).r, { nunca: true }); fs.unlinkSync(arq); }

    /* ═ as peças: o corpo do PUT e o retrato ═ */
    { const p = { id: 7, codigo: 'X', variacoes: [{ id: 8 }], midia: { video: { url: 'v' }, imagens: { externas: [{ link: 'a' }], internas: [{ link: 'i' }] } }, estrutura: { tipoEstoque: 'V', componentes: [{ produto: { id: 3 }, quantidade: 4 }, { componente: { id: 5 }, quantidade: 1 }] } };
      /* o que só se lê, ou que MANDA FAZER (mexer no estoque), não volta no PUT */
      assert.deepStrictEqual(sonda.corpoPut({ id: 1, actionEstoque: 'Z', imagemURL: 'x', dataValidade: '0000-00-00', estoque: { minimo: 2, saldoVirtualTotal: 9 } }, []), { id: 1, estoque: { minimo: 2 }, midia: { imagens: { imagensURL: [] } } });
      assert.strictEqual(sonda.corpoPut({ dataValidade: '2027-05-01' }, []).dataValidade, '2027-05-01');
      assert.deepStrictEqual(sonda.corpoPut(p, ['n']), { id: 7, codigo: 'X', variacoes: [{ id: 8 }], midia: { video: { url: 'v' }, imagens: { imagensURL: [{ link: 'n' }] } }, estrutura: { tipoEstoque: 'V', componentes: [{ produto: { id: 3 }, componente: { id: 3 }, quantidade: 4 }, { produto: { id: 5 }, componente: { id: 5 }, quantidade: 1 }] } });
      assert.deepStrictEqual([sonda.corpoPut(p, [], null).variacoes, sonda.corpoPut(p, [], [{ id: 9 }]).variacoes, p.midia.imagens.externas.length], [undefined, [{ id: 9 }], 1], T('não mexe no que recebeu'));
      assert.deepStrictEqual([sonda.mudou(null, {}), sonda.mudou(sonda.retrato(p), null), sonda.mudou(sonda.retrato(p), sonda.retrato(p)), sonda.mudou(sonda.retrato(p), sonda.retrato(Object.assign({}, p, { codigo: 'Y', variacoes: [] })))], [[], ['SUMIU (não se lê mais no Bling)'], [], ['codigo: "X" → "Y"', 'variacoes: 1 → 0']]);
      /* o retrato é o cadastro INTEIRO (o PUT regrava tudo): o campo que ninguém listou também é conferido — o que some, o que aparece, o de dentro; só a foto fica de fora */
      const q = { id: 1, tributacao: { ncm: '1', origem: 0 }, fornecedor: { id: 3, contato: { nome: 'F' } }, camposCustomizados: [{ id: 1, valor: 'a' }], observacoes: '', imagemURL: 'capa', midia: { imagens: { externas: [{ link: 'a' }] } } };
      assert.deepStrictEqual(sonda.retrato(q), { id: 1, 'tributacao.ncm': '1', 'tributacao.origem': 0, 'fornecedor.id': 3, 'fornecedor.contato.nome': 'F', camposCustomizados: [{ id: 1, valor: 'a' }], observacoes: '' });
      assert.deepStrictEqual(sonda.mudou(sonda.retrato(q), sonda.retrato({ id: 1, tributacao: { ncm: '1', origem: 0, cest: '9' }, camposCustomizados: [], observacoes: '', imagemURL: 'outra', midia: {} })), ['fornecedor.id: 3 → (sem)', 'fornecedor.contato.nome: "F" → (sem)', 'camposCustomizados: [{"id":1,"valor":"a"}] → []', 'tributacao.cest: (sem) → "9"']); }
    /* ═ pela rota do módulo de verdade, nas três empresas: ligada, só com sessão e só do admin; o pedido torto não encosta no Bling ═ */
    { const { montar } = require('./_kit-bling-falso');
      for (const pasta of ['amb-drive-imagens', 'good-drive-imagens', 'girassol-drive-imagens']) { const m = montar(pasta), R = '/api/kit-sonda-fotos';
        const r = [await m.pedir(R, { ver: true }), await m.pedir(R, { ver: true }, 'f'), await m.pedir(R, { ver: true }, 'ninguem'), await m.pedir(R, { componente: 'K5G', link: 'ftp://x' }), await m.pedir(R, { ver: true }, 't', 'GET')];
        assert.deepStrictEqual([r[0].st, r[0].j, r[1].st, r[1].j, r[2].st, r[3].st, r[4].st, m.posts], [200, { nunca: true }, 403, { erro: 'a sonda é só do administrador' }, 401, 400, 404, []], T(pasta + ': ' + JSON.stringify(r.map((x) => [x.st, x.j])))); } }
  } finally { console.log = fala; }
  console.log('[KIT-SONDA] ok — a sonda das fotos só mexe no produto de teste que ela cria, apaga no fim (também quando quebra), conta as fotos de cada um a cada passo e acusa o campo que mudou; só o admin, uma por vez, sem link na resposta');
})().catch((e) => { console.error('FALHOU', e.stack); process.exit(1); });
