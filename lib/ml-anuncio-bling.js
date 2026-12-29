'use strict';
/* lib/ml-anuncio-bling.js — CADASTRA UM ANÚNCIO DO MERCADO LIVRE PELO BLING, SEM PLANILHA (29/12/2026, todas as empresas).
   O dono: "tenta deixar o q precisa ali no painel, sem eu ter q cadastrar algo via planilha subir etc … Eu clico, e me abrisse os campos pra preenchimento necessários".
   A API oficial do Bling (developer.bling.com.br, lida em 29/12): POST /anuncios cria (nasce rascunho), GET /anuncios/{id} lê, POST /anuncios/{id}/publicar publica, DELETE apaga.
   O que ela não documenta, e por isso nada é dado como certo sem ler de volta:
     · o campo de lista vai pelo código do valor no ML ("Sim" = 242085): é assim que o Bling guarda nos anúncios que já existem (lidos em 28/12); o de texto vai escrito;
     · as medidas da embalagem e a condição são campos do anúncio (SELLER_PACKAGE_*, ITEM_CONDITION);
     · não há onde pôr a garantia nem "retirada em mãos": acerta-se no Mercado Livre depois de publicar (garantia de fábrica 3 meses, sem retirada), e confere.
   Dois passos, com a pessoa no meio: `criar` deixa o rascunho e diz o que o Bling não guardou igual; `publicar` só no clique. O que vai (fotos, descrição, SKU, EAN) é lido do Bling aqui, não vem da tela.
   A resposta perdida não se repete: procura o rascunho antes de dizer que falhou.
     criar({ bling, pedir, lojas, pedido }) → { ok, id, faltas } | { ok: false, erro, rascunho? }
     publicar({ bling, pedir, muda, lojas, pedido }) → { ok, mlb, faltas } | { ok, aguardando: true } | { ok: false, erro }     (pedido.so_ver: só olha, não muda nada em lugar nenhum)
     apagar({ bling, lojas, pedido }) → { ok }     só rascunho */
const N = require('./ml-anuncio-novo');
const TIPO = 'MercadoLivre', MODALIDADE = { c: 'gold_special', p: 'gold_pro' }, NOVO = '2230284', FABRICA = '2230279', TRES_MESES = '3 meses', GRATIS_DE = 79, RASCUNHO = 2;
const PACOTE = [['largura', 'SELLER_PACKAGE_WIDTH', ' cm'], ['altura', 'SELLER_PACKAGE_HEIGHT', ' cm'], ['profundidade', 'SELLER_PACKAGE_LENGTH', ' cm'], ['peso_g', 'SELLER_PACKAGE_WEIGHT', ' g']];
const txt = (v) => String(v == null ? '' : v).trim(), preco = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 1e6 ? Math.round(n * 100) / 100 : null; };
/* sem preço é uma coisa (null: usa o do anúncio); preço que veio e não serve é outra, e nunca vira o preço de outro lugar (Codex #2471) */
const precoPedido = (v, quem) => { if (v == null || txt(v) === '') return null; const n = preco(v); if (!n) throw falha('o preço ' + quem + ' não serve: "' + txt(v).slice(0, 20) + '"'); return n; };
const falha = (m) => Object.assign(new Error(m), { dito: true });
/* a recusa de verdade (4xx menos 408 e 429): não gravou. Qualquer outra falha: não se sabe */
const recusou = (e) => !!e && e.status >= 400 && e.status < 500 && ![408, 429].includes(e.status);
/* o motivo que o Bling dá vem em error.fields[].msg; sem ele, a descrição */
function motivo(e) { const x = (e && e.corpo && e.corpo.error) || {}, l = (Array.isArray(x.fields) ? x.fields : Object.values(x.fields || {})).map((f) => txt(f && f.msg)).filter(Boolean); return (l.length ? l.join('; ') : txt(x.description) || txt(e && e.message)).slice(0, 500); }

function valorDe(c, v) {
  const x = txt(v); if (!x) return null; if (!c.so_da_lista || !c.valores.length) return c.max && !c.so_da_lista ? (x.length <= c.max ? x : nao(c, x)) : x;
  const i = c.valores.indexOf(x); return i < 0 ? nao(c, x) : (c.ids && c.ids[i]) || x;
}
function nao(c, x) { throw falha(c.nome + ': "' + x.slice(0, 40) + '" não serve neste campo do Mercado Livre'); }

/* o corpo do POST. ficha: lib/ml-anuncio-novo › fichaDoProduto; cat: › fichaDaCategoria */
function montar(p, ficha, cat) {
  if (!cat.folha) throw falha('escolha uma categoria mais específica');
  const modalidade = MODALIDADE[p.tipo], titulo = txt(p.titulo), valor = precoPedido(p.preco, 'do anúncio'), por = new Map(cat.campos.map((c) => [c.id, c])), campos = p.campos || {}, m = p.medidas || {};
  if (!modalidade) throw falha('diga se é Clássico ou Premium');
  if (!titulo) throw falha('falta o título'); if (cat.titulo_max && titulo.length > cat.titulo_max) throw falha('o título passou de ' + cat.titulo_max + ' letras');
  if (!ficha.descricao) throw falha('falta a descrição no cadastro do Bling');
  const doPacote = PACOTE.map(([n, id, un]) => { const v = Math.ceil(Number(m[n])); if (!(v > 0 && v < 1e6)) throw falha('faltam as medidas e o peso da embalagem'); return { id, valor: v + un }; });
  const pedidas = Array.isArray(p.variacoes) ? p.variacoes : [], temVar = ficha.variacoes.length > 0; if (temVar && !pedidas.length) throw falha('marque pelo menos uma variação');
  if (!temVar && pedidas.length) throw falha('este produto não tem variações no Bling'); if (new Set(pedidas.map((v) => v && v.sku)).size !== pedidas.length) throw falha('a mesma variação veio duas vezes');
  const eixos = [...new Set(pedidas.flatMap((v) => Object.keys((v && v.campos) || {})))]; if (temVar && !eixos.length) throw falha('diga em qual campo do Mercado Livre cada variação entra');
  for (const id of [...Object.keys(campos), ...eixos]) if (!por.has(id)) throw falha('o campo ' + id.slice(0, 40) + ' não é desta categoria');
  const atributos = (lista, sku, gtin, f) => {
    const l = []; for (const [id, v] of lista) { if (id === 'GTIN' || id === 'EMPTY_GTIN_REASON') continue; const x = valorDe(por.get(id), v); if (x) l.push({ id, valor: x }); }
    if (f) { if (gtin) { if (por.has('GTIN')) l.push({ id: 'GTIN', valor: gtin }); } else { const c = por.get('EMPTY_GTIN_REASON'), i = c ? c.valores.findIndex((x) => /n[ãa]o tem c[óo]digo/i.test(x)) : -1; if (i >= 0) l.push({ id: c.id, valor: (c.ids && c.ids[i]) || c.valores[i] }); } }
    return l.concat({ id: 'SELLER_SKU', valor: sku });
  };
  const obrigatorios = (tem, quem) => { for (const c of cat.campos) if (c.obrigatorio && !['GTIN', 'EMPTY_GTIN_REASON'].includes(c.id) && !tem.has(c.id)) throw falha('falta ' + c.nome + (quem ? ' na variação ' + quem : '')); };
  const fotos = (l) => { const x = l.slice(0, cat.fotos_max || 12).map((url, i) => ({ url, ordem: i + 1 })); if (!x.length) throw falha('falta foto por link no Bling'); return x; };
  const base = (id) => ({ produto: { id: Number(id) }, integracao: { tipo: TIPO }, loja: { id: Number(p.loja) } });
  const doProduto = Object.entries(campos).filter(([id, v]) => txt(v) && !eixos.includes(id)), fixos = doPacote.concat({ id: 'ITEM_CONDITION', valor: NOVO });
  const vars = pedidas.map((v) => {
    const f = ficha.variacoes.find((x) => x.sku === v.sku); if (!f || !f.id) throw falha('a variação ' + txt(v.sku).slice(0, 60) + ' não está neste produto no Bling');
    const pv = precoPedido(v.preco, 'da ' + f.sku) || valor; if (!pv) throw falha('falta o preço da ' + f.sku); const meus = eixos.map((id) => [id, (v.campos || {})[id]]); for (const [id, x] of meus) if (!txt(x)) throw falha('falta ' + por.get(id).nome + ' na variação ' + f.sku);
    obrigatorios(new Set([...doProduto.map((x) => x[0]), ...eixos]), f.sku);
    const nome = N.tituloDaVariacao(titulo, meus.map((x) => txt(x[1])).join(' '), cat.titulo_max || 60);
    return Object.assign(base(f.id), { nome, preco: { valor: pv }, atributos: atributos(meus, f.sku, f.gtin, true), imagens: fotos(f.fotos.links.length ? f.fotos.links : ficha.fotos.links) });
  });
  const chaves = pedidas.map((v) => eixos.map((id) => txt(v.campos[id]).toLowerCase()).join('|')); if (new Set(chaves).size !== chaves.length) throw falha('duas variações estão iguais');
  if (!temVar) obrigatorios(new Set(doProduto.map((x) => x[0]))); const vale = valor || (vars[0] && vars[0].preco.valor); if (!vale) throw falha('falta o preço');
  const gratis = vars.length ? vars.every((v) => v.preco.valor >= GRATIS_DE) : vale >= GRATIS_DE;
  return Object.assign(base(ficha.id), { nome: titulo, descricao: ficha.descricao, preco: { valor: vale }, categoria: { id: cat.id }, atributos: atributos(doProduto, ficha.sku, ficha.gtin, !temVar).concat(fixos),
    imagens: fotos(ficha.fotos.links.length ? ficha.fotos.links : vars.flatMap((v) => v.imagens.map((i) => i.url))), mercadoLivre: { modalidade, frete: { gratis } } }, vars.length ? { variacoes: vars } : null);
}
/* o preço vem solto na lista (24.9, lido em 29/12) e dentro de `valor` no detalhe */
const precoLido = (x) => { const v = x && typeof x.preco === 'object' && x.preco ? x.preco.valor : x && x.preco; return v == null || v === '' ? NaN : Number(v); }, mesmoPreco = (x, n) => Math.round(precoLido(x) * 100) === Math.round(n * 100);   /* 24.899999618 é 24,90; 24,89 não é */
/* os campos mandados × os guardados → { sem: [id], outros: ["Marca ficou …"] }. Só o espaço, a maiúscula e a vírgula do número não contam como diferença */
const plano = (v) => txt(v).toLowerCase().replace(/(\d),(\d)/g, '$1.$2').replace(/\s+/g, '');
function dosCampos(mandou, guardou) {
  const por = new Map((guardou || []).map((a) => [a && (a.id_externo || a.id), txt(a && a.valor)])), sem = [], outros = [];
  for (const a of mandou) { const v = por.get(a.id); if (!v) sem.push(a.id); else if (plano(v) !== plano(a.valor)) outros.push(a.id + ' ficou "' + v.slice(0, 60) + '"'); } return { sem, outros };
}
/* as fotos mandadas × as guardadas → texto ou ''. A ordem é a do campo `ordem` quando ele diz (nos anúncios antigos vem tudo 0: aí vale a da lista) */
function dasFotos(mandou, guardou) {
  if (!Array.isArray(guardou)) return 'o Bling não mostrou as fotos'; if (guardou.length !== mandou.length) return 'ficaram ' + guardou.length + ' de ' + mandou.length + ' fotos';
  const l = guardou.map((x, i) => ({ url: txt(x && x.url), n: Number(x && x.ordem) || 0, i })).sort((a, b) => a.n - b.n || a.i - b.i); return l.some((x, i) => x.url !== mandou[i].url) ? 'as fotos estão com outro endereço ou em outra ordem no Bling: confira se são as certas' : '';
}
/* a descrição sem a roupa do HTML: "<br>" e "<br />" são a mesma coisa */
const soTexto = (v) => txt(v).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/* Cada campo do corpo de `montar` tem a conferência dele aqui (produto e loja: na leitura, `ler`). Campo novo lá = conferência nova aqui.
   o que o Bling guardou × o que foi mandado → [texto] do que não bate. O que a leitura dele não mostra é dito como não conferido, nunca como certo */
function diferencas(corpo, lido) {
  const f = [], diz = (x, quem) => { if (x.sem.length) f.push(quem + 'não ficaram: ' + x.sem.join(', ')); f.push(...x.outros.map((t) => quem + t)); };
  if (txt(lido.titulo) !== corpo.nome) f.push('o título ficou "' + txt(lido.titulo).slice(0, 80) + '"');
  if (!mesmoPreco(lido, corpo.preco.valor)) f.push('o preço ficou ' + (precoLido(lido) || 'vazio')); diz(dosCampos(corpo.atributos, lido.atributos), '');
  if (lido.descricao == null) f.push('o Bling não mostrou a descrição'); else if (soTexto(lido.descricao) !== soTexto(corpo.descricao)) f.push(soTexto(lido.descricao) ? 'a descrição ficou diferente da do cadastro' : 'a descrição ficou vazia');
  const fotos = dasFotos(corpo.imagens, lido.imagens); if (fotos) f.push(fotos);
  const ml = lido.mercadoLivre || {}, m = ml.modalidade, g = ml.frete && ml.frete.gratis, c = lido.categoria && txt(lido.categoria.id), naoVi = [];
  if (!m) naoVi.push('o tipo (Clássico ou Premium)'); else if (m !== corpo.mercadoLivre.modalidade) f.push('o tipo ficou outro (Clássico no lugar do Premium, ou o contrário)');
  if (typeof g !== 'boolean') naoVi.push('o frete grátis'); else if (g !== corpo.mercadoLivre.frete.gratis) f.push('o frete grátis ficou ' + (g ? 'ligado' : 'desligado'));
  if (!c) naoVi.push('a categoria'); else if (c !== corpo.categoria.id) f.push('a categoria ficou ' + c.slice(0, 20));
  if (naoVi.length) f.push('o Bling não mostrou ' + naoVi.join(', ') + ': confira lá antes de publicar');
  const vs = corpo.variacoes || [], lv = lido.variacoes || []; if (lv.length !== vs.length) { f.push('ficaram ' + lv.length + ' de ' + vs.length + ' variações'); return f; }
  let cegas = 0; for (const v of vs) {
    const x = lv.find((y) => y && y.produto && String(y.produto.id) === String(v.produto.id)); if (!x || Number.isNaN(precoLido(x)) || !Array.isArray(x.atributos)) { cegas++; continue; }
    const quem = v.nome.split(' - ').pop() + ': '; const nome = txt(x.titulo || x.nome); if (nome && nome !== v.nome) f.push(quem + 'o título ficou "' + nome.slice(0, 80) + '"'); if (!mesmoPreco(x, v.preco.valor)) f.push(quem + 'o preço ficou ' + precoLido(x)); diz(dosCampos(v.atributos, x.atributos), quem); const ft = dasFotos(v.imagens, x.imagens); if (ft) f.push(quem + ft);
  }
  if (cegas) f.push('o Bling não mostrou o preço e os campos de ' + cegas + ' variação(ões): confira lá antes de publicar'); return f;
}

const emCurso = new Set();
async function naVez(chave, faz) { if (emCurso.has(chave)) return { ok: false, erro: 'este anúncio já está sendo gravado: espere terminar' }; emCurso.add(chave); try { return await faz(); } catch (e) { if (e.dito) return { ok: false, erro: e.message }; return { ok: false, erro: motivo(e) }; } finally { emCurso.delete(chave); } }
function alvo(p, lojas) { if (!p || !/^\d{1,20}$/.test(txt(p.produto))) throw falha('o id do produto está errado'); if (!(lojas || []).map(String).includes(txt(p.loja))) throw falha('esta loja não é do Mercado Livre desta empresa'); return 'tipoIntegracao=' + TIPO + '&idLoja=' + txt(p.loja); }
async function ler(bling, id, q, produto) {
  if (!/^\d{1,20}$/.test(txt(id))) throw falha('o id do anúncio está errado'); const d = await bling.blingReq('GET', '/anuncios/' + txt(id) + '?' + q), a = d && d.data;
  if (!a || String(a.id) !== txt(id)) throw falha('o Bling não devolveu o anúncio'); if (String((a.produto || {}).id) !== txt(produto)) throw falha('este anúncio é de outro produto'); return a;
}
const rascunhos = async (bling, q, produto, titulo) => { const d = await bling.blingReq('GET', '/anuncios?' + q + '&idProduto=' + txt(produto) + '&situacao=' + RASCUNHO + '&pagina=1&limite=100'); if (!d || !Array.isArray(d.data)) throw falha('o Bling não disse os rascunhos deste produto'); return d.data.filter((a) => txt(a.titulo) === titulo); };

function criar({ bling, pedir, lojas, pedido: p }) {
  /* um rascunho por produto de cada vez, Clássico e Premium juntos: com a resposta de um perdida, o do outro seria tomado por ele (Codex #2481) */
  return naVez('criar:' + txt(p && p.produto), async () => {
    const q = alvo(p, lojas), ficha = await N.fichaDoProduto(bling, txt(p.produto)), cat = await N.fichaDaCategoria(pedir, txt(p.categoria)), corpo = montar(p, ficha, cat);
    /* o que já existia ANTES não é o que este pedido criou */
    const antes = await rascunhos(bling, q, p.produto, corpo.nome), velhos = new Set(antes.map((a) => String(a.id)));
    /* o Clássico não impede o Premium de mesmo título e preço. O Bling pode não dizer o tipo: aí avisa, e a pessoa decide (`mesmo_assim`) */
    if (!p.mesmo_assim) for (const a of antes.filter((x) => mesmoPreco(x, corpo.preco.valor))) { const x = await ler(bling, a.id, q, p.produto), t = x.mercadoLivre && x.mercadoLivre.modalidade; if (t && t !== corpo.mercadoLivre.modalidade) continue;
      return { ok: false, rascunho: String(a.id), erro: 'já existe um rascunho com este título e este preço no Bling' + (t ? '' : ' (ele não diz se é Clássico ou Premium)') }; }
    let id = null; try { const d = await bling.blingReq('POST', '/anuncios', corpo); id = d && d.data && d.data.id; }
    catch (e) { if (recusou(e)) return { ok: false, erro: 'o Bling não aceitou: ' + motivo(e) }; }
    if (!id) { let l; try { l = (await rascunhos(bling, q, p.produto, corpo.nome)).filter((a) => !velhos.has(String(a.id))); } catch (e) { l = null; } if (!l || l.length !== 1) return { ok: false, incerto: true, erro: 'não sei se o Bling criou: veja os rascunhos deste produto lá antes de tentar de novo' }; id = l[0].id; }
    let faltas; try { faltas = diferencas(corpo, await ler(bling, id, q, p.produto)); } catch (e) { faltas = ['não consegui ler de volta no Bling (' + motivo(e) + ')']; }
    return { ok: true, id: String(id), faltas };
  });
}

/* como ficou no Mercado Livre; a garantia que falta e a retirada ligada são acertadas (uma vez) e lidas de novo */
async function noML(pedir, muda, mlb, dorme, soVer) {
  const le = () => pedir('/items/' + mlb + '?attributes=id,status,sub_status,price,listing_type_id,sale_terms,shipping'), termo = (x, id) => (x.sale_terms || []).find((t) => t && t.id === id) || {};
  const garantia = (x) => String(termo(x, 'WARRANTY_TYPE').value_id) === FABRICA && /^(3 meses|90 dias)$/.test(txt(termo(x, 'WARRANTY_TIME').value_name)), retira = (x) => !!(x.shipping && x.shipping.local_pick_up);
  let x = await le(); if (!x || x.id !== mlb) throw falha('o Mercado Livre não devolveu o anúncio'); const c = {};
  if (!garantia(x)) c.sale_terms = (x.sale_terms || []).filter((t) => t && !['WARRANTY_TYPE', 'WARRANTY_TIME'].includes(t.id)).map((t) => ({ id: t.id, value_id: t.value_id, value_name: t.value_name })).concat({ id: 'WARRANTY_TYPE', value_id: FABRICA }, { id: 'WARRANTY_TIME', value_name: TRES_MESES });
  if (retira(x)) c.shipping = { local_pick_up: false };
  if (Object.keys(c).length && !soVer) { await muda(mlb, c); await dorme(2000); x = await le(); }
  const f = []; if (!garantia(x)) f.push('a garantia de fábrica de 3 meses não ficou no Mercado Livre'); if (retira(x)) f.push('a retirada em mãos ficou ligada no Mercado Livre');
  return { situacao: x.status || null, preco: x.price, tipo: x.listing_type_id || null, frete_gratis: !!(x.shipping && x.shipping.free_shipping), faltas: f };
}
function publicar({ bling, pedir, muda, lojas, pedido: p, dorme = (ms) => new Promise((r) => setTimeout(r, ms)), vezes = 6 }) {
  return naVez('publicar:' + txt(p && p.id), async () => {
    const q = alvo(p, lojas); let a = await ler(bling, p.id, q, p.produto); const mlb = (x) => { const m = txt(x.anuncioLoja && x.anuncioLoja.id); return /^MLB\d{5,15}$/.test(m) ? m : null; };
    if (!mlb(a) && !p.so_ver) {
      try { await bling.blingReq('POST', '/anuncios/' + txt(p.id) + '/publicar?' + q); } catch (e) { if (recusou(e)) return { ok: false, erro: 'o Bling não publicou: ' + motivo(e) }; }   /* sem resposta: quem decide é a leitura */
      for (let i = 0; i < vezes && !mlb(a); i++) { await dorme(4000); try { a = await ler(bling, p.id, q, p.produto); } catch (e) { /* tenta na próxima volta */ } }
    }
    if (!mlb(a)) return { ok: true, aguardando: true, situacao: a.status, aviso: a.status === 3 ? 'o Bling marcou o anúncio com problema: abra ele lá pra ver o motivo' : 'o Mercado Livre ainda não devolveu o anúncio' };
    let ml; try { ml = await noML(pedir, muda, mlb(a), dorme, !!p.so_ver); } catch (e) { ml = { faltas: ['publicado, mas não consegui conferir no Mercado Livre (' + motivo(e) + ')'] }; }
    return Object.assign({ ok: true, mlb: mlb(a) }, ml);
  });
}
function apagar({ bling, lojas, pedido: p }) {
  return naVez('publicar:' + txt(p && p.id), async () => {
    /* já não existe (alguém apagou, ou a resposta da vez anterior se perdeu): é o que se queria. Só o 404 diz isso */
    const q = alvo(p, lojas), sumiu = async () => { try { return { a: await ler(bling, p.id, q, p.produto) }; } catch (e) { if (e.status === 404) return { nao: true }; throw e; } }, l = await sumiu(); if (l.nao) return { ok: true, ja: true };
    const a = l.a; if (txt(a.anuncioLoja && a.anuncioLoja.id) || a.status !== RASCUNHO) throw falha('só apago rascunho: este já foi pro Mercado Livre ou não é rascunho');
    try { await bling.blingReq('DELETE', '/anuncios/' + txt(p.id) + '?' + q); } catch (e) { if (recusou(e) && e.status !== 404) throw e; if (!(await sumiu()).nao) throw falha('não sei se o Bling apagou: tente de novo'); }
    return { ok: true };
  });
}
module.exports = { criar, publicar, apagar, montar, diferencas, noML };
