'use strict';
/* lib/drive-imagens-kit-sonda.js — (31/12/2026) A SONDA DAS FOTOS NO KIT DE VARIAÇÕES. É diagnóstico: mexe só em produtos de TESTE que ela mesma cria no Bling (SKU "ZZSONDA…",
   inativos) e apaga no fim.
   O dono, com as fotos que não copiavam pro kit de variações ("não tá conseguindo copiar as imagens, pq será?"): o Bling ACEITA o PATCH da foto — pelo "externa" de sempre e
   pelo "imagensURL" da referência da API — e não grava: nem no pai do kit, nem nas variações com composição, nem na extra. A tela do Bling grava, mas por uma porta que só
   existe dentro do navegador logado. O que sobra na API é a alteração COMPLETA (PUT), que regrava o cadastro inteiro: faltou um campo no envio, o Bling pode apagar (a
   composição, a variação, o EAN). Isso não se tenta às cegas num produto de verdade.
   A sonda cria famílias de teste DO JEITO que o Criar kits cria (o `montarCorpo` de produção, a partir do produto que o dono indicar como componente), tenta cada jeito de gravar
   a foto e, a cada passo, lê TODOS de volta: quantas fotos cada um tem e se algum campo mudou. No fim apaga o que criou e diz o que sobrou.
   · as variações de teste nascem com EAN de teste (faixa 29, de uso interno: não bate com EAN de produto de verdade) — sem EAN, o PUT que APAGA o EAN passaria por bom;
     se o Bling recusar a criação com eles, a família nasce sem, e a sonda diz que ali não mede o EAN;
   · NUNCA diz que apagou sem conferir: cada SKU criado termina em `apagou` (relido, não existe mais) ou em `sobrou` (vivo, não deu pra reler, ou nem achei o id);
   · roda em segundo plano (são umas 100 consultas ao Bling, pela fila da conta): a rota começa e depois só mostra o andamento; o andamento também vai pro disco — se o
     serviço reiniciar no meio, a rota diz que a rodada foi interrompida e que pode ter ficado produto "ZZSONDA" no Bling;
   · só o admin, uma por vez; a resposta não leva link de foto nem credencial — os jeitos, os números e o que o Bling respondeu;
   · TRAVA: só altera e apaga o que está em `ids` da família — e ali só entra o pai que ela acabou de criar e a variação DELE cujo SKU é o desta rodada; o componente indicado é
     só lido. */
const fs = require('fs');
const { oQueDisse } = require('./drive-imagens-bling');
const { gravarAtomico } = require('./escrita-atomica');

const MAX_MUDOU = 60;   /* por passo: o que mudou, até aqui; o resto vira "… e mais N" */
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const J = (x) => JSON.stringify(x === undefined ? null : x);
const linksDe = (p) => ((((p && p.midia) || {}).imagens || {}).externas || []).map((x) => x && x.link).filter(Boolean);
const fotosDe = (p) => linksDe(p).length + ((((p && p.midia) || {}).imagens || {}).internas || []).length;
const idDoComp = (c) => (c && ((c.produto && c.produto.id) || (c.componente && c.componente.id))) || null;
/** EAN-13 a partir de 12 dígitos (põe o verificador). Os de teste começam em 29: a faixa 020–029 da GS1 é de uso interno das lojas, nenhuma empresa a recebe. */
const ean13 = (doze) => doze + String((10 - [...doze].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0) % 10) % 10);
/* o Bling RECUSOU (4xx) — diferente de ficar sem resposta (queda, 408, 429, 5xx), em que não se sabe o que aconteceu */
const recusou = (e) => !!e && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;

/** O cadastro INTEIRO do produto, campo por campo ("estrutura.tipoEstoque": "V"), menos a foto — que é o que se quer mudar. É o que NÃO pode mudar quando só a foto é mexida:
    o PUT regrava tudo, então a conferência olha tudo o que o Bling devolve, não uma lista de campos escolhidos. A composição vira [[id, quantidade]]; as variações, quantas são. */
function retrato(p) {
  if (!p) return null;
  const r = {}, c = Object.assign({}, p); delete c.midia; delete c.imagemURL;
  if (Array.isArray(c.variacoes)) c.variacoes = c.variacoes.length;
  if (c.estrutura && Array.isArray(c.estrutura.componentes)) c.estrutura = Object.assign({}, c.estrutura, { componentes: c.estrutura.componentes.map((x) => [idDoComp(x), x.quantidade]) });
  const anda = (x, cam) => { if (x && typeof x === 'object' && !Array.isArray(x)) for (const k of Object.keys(x)) anda(x[k], cam ? cam + '.' + k : k); else r[cam] = x; };
  anda(c, ''); return r;
}
/** O que mudou de um retrato pro outro → ['preco: 12.34 → 0', 'estrutura.componentes: [[50,2]] → (sem)', …]; o produto que não se lê mais: ['SUMIU']. */
function mudou(antes, depois) {
  if (!antes) return [];
  if (!depois) return ['SUMIU (não se lê mais no Bling)'];
  const diz = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined ? J(o[k]) : '(sem)');
  return [...new Set(Object.keys(antes).concat(Object.keys(depois)))].filter((k) => diz(antes, k) !== diz(depois, k)).map((k) => k + ': ' + diz(antes, k) + ' → ' + diz(depois, k));
}

/** O corpo do PUT de UM produto a partir do que o Bling devolveu dele, só com as fotos trocadas. `filhas`: null = manda SEM a lista das variações; lista = manda essa lista;
    sem o argumento = a lista como o Bling devolveu. A composição vai com os dois nomes do componente (`produto`, o da leitura; `componente`, o que a gravação das fotos provou).
    Sai do envio o que é só de leitura ou MANDA FAZER alguma coisa: `actionEstoque` (zerar/transferir estoque — a foto não mexe em estoque), a capa pronta (`imagemURL`), o saldo
    e a validade vazia. */
function corpoPut(p, links, filhas) {
  const c = JSON.parse(JSON.stringify(p));
  delete c.actionEstoque; delete c.imagemURL; if (c.estoque) delete c.estoque.saldoVirtualTotal; if (!c.dataValidade || /^0000/.test(c.dataValidade)) delete c.dataValidade;
  c.midia = Object.assign({}, c.midia, { imagens: { imagensURL: links.map((link) => ({ link })) } });
  if (c.estrutura && Array.isArray(c.estrutura.componentes)) c.estrutura.componentes = c.estrutura.componentes.map((x) => ({ produto: { id: idDoComp(x) }, componente: { id: idDoComp(x) }, quantidade: x.quantidade }));
  if (filhas === null) delete c.variacoes; else if (filhas) c.variacoes = filhas;
  return c;
}

/** @param {{ bling: any, rotulo: string, montarCorpo: Function, arquivo?: string, pausaMs?: number }} o */
function criar({ bling, rotulo, montarCorpo, arquivo, pausaMs = Number(process.env.IMAGENS_BLING_PAUSA_MS || 400) }) {
  let estado = null;   /* a rodada de agora ou a última: { rodando, quem, desde, fim?, passos: [], familias: [], apagou?, sobrou? } — sem link nem credencial */
  /* o andamento no disco: se o serviço reiniciar no meio (um deploy), o que a rodada já tinha criado não fica sem registro */
  const guarda = (E) => { if (arquivo) try { gravarAtomico(arquivo, JSON.stringify(E)); } catch (e) { /* o disco não segura a sonda */ } };
  const doDisco = () => { let E; try { E = JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (e) { return null; }
    return E && E.rodando ? Object.assign(E, { rodando: false, interrompida: 'o serviço reiniciou no meio desta rodada (começou ' + E.desde + '): o que ela já tinha criado pode ter ficado no Bling — procure por "ZZSONDA" lá e apague o que achar' }) : E; };

  /* o produto de teste, como o Criar kits monta (o `montarCorpo` de produção), inativo e com valores que dá pra ver se sumiram */
  const peca = (base, sku, formato, foto, ean) => {
    const c = montarCorpo(base, { sku, nome: 'TESTE SONDA FOTOS (pode apagar) ' + sku, preco: 12.34, vezes: 2, peso: 0.123, altura: 3, largura: 4, profundidade: 5, ean: ean || '' });
    c.situacao = 'I'; c.formato = formato; if (formato !== 'E') delete c.estrutura;
    if (foto) c.midia = { imagens: { imagensURL: [{ link: foto }] } };
    return c;
  };
  /* a família: o pai (formato V, sem EAN — como nos kits do dono) e as variações — `filhas`: { apelido: 'E' (com composição) | 'S' (simples) }; `eans`: { apelido: EAN } ou nada */
  const familia = (base, pre, filhas, foto, eans) => Object.assign(peca(base, pre + '-PAI', 'V', foto, ''),
    { variacoes: Object.keys(filhas).map((a, i) => Object.assign(peca(base, pre + '-' + a, filhas[a], foto, eans && eans[a]), { variacao: { nome: 'TESTE:' + a, ordem: i + 1, produtoPai: { cloneInfo: false } } })) });

  async function rodar(base, foto, E) {
    const fams = [], incertas = [], carimbo = String(Date.now()).slice(-8); let nEan = 0;
    /* altera ou apaga UM produto de teste: sempre pelo apelido dentro da família (`f.ids`), nunca por um id solto */
    const mexer = (metodo, f, a, corpo) => bling.blingReq(metodo, '/produtos/' + f.ids[a], corpo);
    /* o que o Bling respondeu, sem o link da foto (se ele repetir o link numa recusa, a resposta da sonda não leva) */
    const semLink = (t) => String(t).split(foto).join('(o link da foto)');
    const dizErro = (e) => semLink(e.status ? 'HTTP ' + e.status + ': ' + J(e.corpo).slice(0, 500) : String(e.message).slice(0, 300));
    const ler = async (id) => { try { return await bling.buscarProdutoPorId(id); } catch (e) { if (e.status === 404) return null; throw e; } };
    /* lê a família inteira → { apelido: produto | null } */
    const lerTodos = async (f) => { const r = {}; for (const a of Object.keys(f.ids)) r[a] = await ler(f.ids[a]); return r; };
    /* um passo: faz, espera, lê todos de volta e diz as fotos de cada um e o que mudou no resto */
    const passo = async (f, nome, fazer) => {
      const p = { passo: nome, familia: f.pre }; E.passos.push(p);
      try { p.bling = semLink(oQueDisse(await fazer(f.agora))) || '(aceitou, sem aviso)'; p.aceito = true; } catch (e) { p.aceito = false; p.bling = dizErro(e); }
      await espera(pausaMs);
      try {
        const depois = await lerTodos(f); p.fotos = {}; p.mudou = [];
        for (const a of Object.keys(f.ids)) { p.fotos[a] = depois[a] ? fotosDe(depois[a]) : null; for (const m of mudou(retrato(f.agora[a]), retrato(depois[a]))) p.mudou.push(a + ' — ' + m); }
        if (p.mudou.length > MAX_MUDOU) p.mudou = p.mudou.slice(0, MAX_MUDOU).concat('… e mais ' + (p.mudou.length - MAX_MUDOU) + ' campo(s)');
        f.agora = depois;
      } catch (e) { p.leitura = 'não consegui ler de volta: ' + dizErro(e); }
      guarda(E); return p;
    };
    /* completa `f.ids` com o que dá pra PROVAR que é desta família: as variações que o pai tem agora e os ids que o Bling devolveu na criação — cada um só entra se o SKU
       dele é o desta rodada. A que tem o SKU de uma que já está na conta é uma RECRIADA (o PUT pode apagar a variação e criar outra, com outro id). Não lança. */
    const identificar = async (f) => {
      const cods = new Map(f.candidatas.map((id) => [id, '']));
      try { for (const v of ((await ler(f.ids.PAI)) || {}).variacoes || []) if (v && v.id) cods.set(Number(v.id), String(v.codigo || '')); } catch (e) { /* fica com os ids da criação */ }
      const tem = new Set(Object.values(f.ids).map(Number));
      for (const [id, visto] of cods) {
        if (tem.has(id)) continue;
        let cod = visto; if (!cod) { try { cod = String(((await ler(id)) || {}).codigo || ''); } catch (e) { continue; } }
        if (!cod.startsWith(f.pre + '-')) continue;
        const a = cod.slice(f.pre.length + 1); f.ids[f.esperadas.includes(a) && !f.ids[a] ? a : a + ' (recriada, id ' + id + ')'] = id; tem.add(id);
      }
    };
    /* cria a família e identifica as variações. Devolve a família (mesmo incompleta: o que foi criado tem que ser apagado) ou null se não criou. */
    const nasce = async (pre, filhas, comFoto) => {
      const eans = {}; for (const a of Object.keys(filhas)) eans[a] = ean13('29' + carimbo + String(++nEan).padStart(2, '0'));
      const f = { pre, ids: {}, agora: {}, esperadas: Object.keys(filhas), candidatas: [], eans }, p = { passo: 'criar a família de teste ' + pre + (comFoto ? ' JÁ COM A FOTO (pai e variações)' : ''), familia: pre }; E.passos.push(p);
      /* os dois corpos montados ANTES de pedir: se a montagem quebrar (é código nosso), a rodada para aqui e vai apagar o que já criou */
      const corpos = [true, false].map((comEan) => familia(base, pre, filhas, comFoto ? foto : null, comEan ? eans : null)), cria = (comEan) => bling.blingReq('POST', '/produtos', corpos[comEan ? 0 : 1]);
      let r = null, recusa = false;
      try { r = await cria(true); }
      catch (e) {
        recusa = recusou(e); p.bling = dizErro(e);
        /* RECUSOU com os EANs de teste: tenta sem eles — a sonda segue, só não mede o EAN nesta família. (Sem resposta não se tenta de novo: podia criar duas.) */
        if (recusa) try { r = await cria(false); f.eans = {}; recusa = false; p.semEan = 'o Bling recusou a criação com os EANs de teste (' + p.bling + '): criada SEM EAN — nesta família a sonda não mede se o EAN se perde'; } catch (e2) { recusa = recusou(e2); p.bling = dizErro(e2); }
      }
      let id = r && r.data && r.data.id;
      if (r) { p.bling = semLink(oQueDisse(r)) || '(criou, sem aviso)'; f.candidatas = ((((r.data || {}).variations || {}).saved) || []).map((v) => Number(v && v.id)).filter(Boolean); }
      if (!id && !recusa) { let a = null; try { a = await bling.buscarProdutoPorCodigo(pre + '-PAI'); } catch (e) { /* segue sem saber */ } id = a && a.encontrado ? a.id : null; }
      /* o Bling não recusou e não confirmou (queda, 5xx): pode ter criado — fica dito em `sobrou`, pelo SKU, pra ser procurado */
      if (!id) { p.aceito = false; if (!recusa) incertas.push(pre + '-PAI (não sei se foi criada: procure no Bling)'); guarda(E); return null; }
      f.ids.PAI = id; fams.push(f); E.familias.push({ sku: pre, ids: f.ids }); p.aceito = true; guarda(E);
      await espera(pausaMs);
      try {
        await identificar(f);
        const faltam = f.esperadas.filter((a) => !f.ids[a]); if (faltam.length) p.leitura = 'não achei no Bling a(s) variação(ões) ' + faltam.join(', ');
        f.agora = await lerTodos(f); p.fotos = {}; for (const a of Object.keys(f.ids)) p.fotos[a] = f.agora[a] ? fotosDe(f.agora[a]) : null;
        /* os EANs de teste ficaram gravados? Onde o Bling não guardou, a sonda não tem como medir se o PUT os preserva — e diz */
        const com = Object.keys(f.eans), sem = com.filter((a) => !f.agora[a] || String(f.agora[a].gtin || '') !== f.eans[a]);
        if (com.length) p.eans = sem.length ? 'o Bling NÃO guardou o EAN de teste em ' + sem.join(', ') + ': nessa(s) a sonda não mede se o EAN se perde' : 'os ' + com.length + ' EANs de teste ficaram gravados';
      } catch (e) { p.leitura = (p.leitura ? p.leitura + '; ' : '') + 'não consegui ler a família de volta: ' + dizErro(e); }
      guarda(E); return f;
    };
    const so = (links) => ({ midia: { imagens: { imagensURL: links.map((link) => ({ link })) } } });

    try {
      const pre = 'ZZSONDA' + Date.now().toString(36).toUpperCase();
      /* ── família 1: o pai, duas variações com composição e três simples (a extra "A COMBINAR" do dono é simples) ── */
      const f1 = await nasce(pre + 'A', { E1: 'E', E2: 'E', S1: 'S', S2: 'S', S3: 'S' }, false);
      if (f1 && ['E1', 'E2', 'S1', 'S2', 'S3'].every((a) => f1.ids[a])) {
        await passo(f1, 'PATCH da variação simples S1 (é o que o sistema faz hoje — o esperado é NÃO gravar)', () => mexer('PATCH', f1, 'S1', so([foto])));
        await passo(f1, 'PUT da variação simples S1 (o cadastro dela inteiro, como o Bling devolveu, com a foto)', (a) => mexer('PUT', f1, 'S1', corpoPut(a.S1, [foto])));
        await passo(f1, 'PUT da variação com composição E1 (o cadastro dela inteiro, com a foto)', (a) => mexer('PUT', f1, 'E1', corpoPut(a.E1, [foto])));
        await passo(f1, 'PUT do pai com TODAS as variações inteiras (foto no pai, na E2 e na S3; as outras como estão)', (a) => mexer('PUT', f1, 'PAI',
          corpoPut(a.PAI, [foto], ['E1', 'E2', 'S1', 'S2', 'S3'].map((x) => corpoPut(a[x], x === 'E2' || x === 'S3' ? [foto] : linksDe(a[x]))))));
        await passo(f1, 'PATCH do pai com a lista das variações só pelo id (foto só na S2)', () => mexer('PATCH', f1, 'PAI',
          { variacoes: ['E1', 'E2', 'S1', 'S2', 'S3'].map((x) => Object.assign({ id: f1.ids[x] }, x === 'S2' ? so([foto]) : {})) }));
      }
      /* ── família 2: o PUT do pai SEM a lista das variações apaga as variações? ── */
      const f2 = await nasce(pre + 'B', { S1: 'S', S2: 'S' }, false);
      if (f2 && f2.ids.S1 && f2.ids.S2) await passo(f2, 'PUT do pai SEM a lista das variações (com a foto do pai) — as variações somem?', (a) => mexer('PUT', f2, 'PAI', corpoPut(a.PAI, [foto], null)));
      /* ── família 3: criada JÁ com a foto (é o que o Criar kits poderia fazer nos kits novos) ── */
      await nasce(pre + 'C', { E1: 'E', S1: 'S' }, true);
    } finally {
      /* apaga o que criou — sempre, também se um passo quebrou: o pai primeiro (as variações vão junto); o que sobrar, um por um */
      E.apagou = []; E.sobrou = incertas.slice();
      for (const f of fams) {
        await identificar(f);   /* de novo: o PUT pode ter recriado variações, e a leitura que falhou na criação pode responder agora */
        const tenta = async (a) => { try { await mexer('DELETE', f, a); } catch (e) { /* o que não apagar aparece em `sobrou` */ } await espera(pausaMs); };
        /* 'sim' | 'nao' | 'nao sei' (a leitura falhou) */
        const vivo = async (a) => { try { const p = await ler(f.ids[a]); return p && p.situacao !== 'E' ? 'sim' : 'nao'; } catch (e) { return 'nao sei'; } };
        const filhas = Object.keys(f.ids).filter((a) => a !== 'PAI');
        await tenta('PAI');
        for (const a of filhas) if (await vivo(a) !== 'nao') await tenta(a);
        if (await vivo('PAI') !== 'nao') await tenta('PAI');   /* há Bling que só apaga o pai depois das variações */
        for (const a of ['PAI'].concat(filhas)) { const v = await vivo(a); if (v === 'nao') E.apagou.push(f.pre + '-' + a); else E.sobrou.push(f.pre + '-' + a + (v === 'nao sei' ? ' (não consegui conferir)' : '')); }
        /* a variação que foi criada e a sonda NÃO achou (nem na resposta da criação, nem no pai): não dá pra apagar nem conferir — nunca é dada por apagada */
        for (const a of f.esperadas) if (!f.ids[a]) E.sobrou.push(f.pre + '-' + a + ' (não achei pra apagar: procure no Bling)');
      }
    }
  }

  /** A rota (a sessão já conferida pelo módulo). `{ ver: true }` mostra o andamento; `{ componente, link }` começa. → { st, r } */
  async function rota({ corpo, quem, perfil }) {
    if (perfil !== 'admin') return { st: 403, r: { erro: 'a sonda é só do administrador' } };
    const c = corpo || {};
    if (c.ver) return { st: 200, r: estado || doDisco() || { nunca: true } };
    const link = String(c.link || '').trim(), sku = String(c.componente || '').trim();
    if (!/^https:\/\/[^\s"'<>\\]{8,400}$/.test(link)) return { st: 400, r: { erro: 'mande o link (https) de uma foto pública pra usar no teste' } };
    if (!sku) return { st: 400, r: { erro: 'mande o SKU de um produto simples pra servir de componente do kit de teste (ele só é lido)' } };
    let base;
    try { const a = await bling.buscarProdutoPorCodigo(sku); if (!a.encontrado) return { st: 400, r: { erro: 'o SKU "' + sku + '" não existe no Bling' } }; base = await bling.buscarProdutoPorId(a.id); }
    catch (e) { return { st: 502, r: { erro: 'o Bling não respondeu direito: ' + String(e.message).slice(0, 200) } }; }
    if (!base || !base.id) return { st: 502, r: { erro: 'não consegui ler o ' + sku + ' no Bling' } };
    /* uma por vez — conferido DEPOIS das leituras: duas que chegam juntas passam pelas leituras, e só uma começa */
    if (estado && estado.rodando) return { st: 409, r: { erro: 'já tem uma sonda rodando (começou ' + estado.desde + ')' } };
    const E = estado = { rodando: true, quem, desde: new Date().toISOString(), componente: base.codigo, passos: [], familias: [] }; guarda(E);
    console.log('[' + rotulo + ' SONDA] ' + quem + ' começou a sonda das fotos (componente ' + base.codigo + ')');
    rodar(base, link, E).catch((e) => { E.quebrou = String(e.message).split(link).join('(o link da foto)').slice(0, 300); })
      .then(() => { E.rodando = false; E.fim = new Date().toISOString(); guarda(E); console.log('[' + rotulo + ' SONDA] acabou: ' + E.passos.length + ' passo(s), sobrou ' + ((E.sobrou || []).length) + (E.quebrou ? ' — quebrou: ' + E.quebrou : '')); });
    return { st: 200, r: { comecou: true, desde: E.desde } };
  }
  return { rota, estado: () => estado };
}

module.exports = { criar, corpoPut, retrato, mudou, ean13 };
