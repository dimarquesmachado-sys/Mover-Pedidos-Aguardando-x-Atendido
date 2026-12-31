'use strict';
/* lib/ml-anuncio-bling.js — CADASTRA UM ANÚNCIO DO MERCADO LIVRE PELO BLING, SEM PLANILHA (29/12/2026, todas as empresas).
   O dono: "tenta deixar o q precisa ali no painel, sem eu ter q cadastrar algo via planilha subir etc … Eu clico, e me abrisse os campos pra preenchimento necessários".
   A API oficial do Bling (developer.bling.com.br, lida em 29/12): POST /anuncios cria (nasce rascunho), GET /anuncios/{id} lê, POST /anuncios/{id}/publicar publica, DELETE apaga.
   O que ela não documenta, e por isso nada é dado como certo sem ler de volta:
     · o campo de lista vai pelo código do valor no ML ("Sim" = 242085): é assim que o Bling guarda nos anúncios que já existem (lidos em 28/12); o de texto vai escrito;
     · as medidas da embalagem e a condição são campos do anúncio (SELLER_PACKAGE_*, ITEM_CONDITION);
     · não há onde pôr a garantia nem "retirada em mãos": acerta-se no Mercado Livre depois de publicar (garantia de fábrica 3 meses, sem retirada), e confere.
   29/12, o 1º anúncio de verdade (o K10G da AMBTotal) mostrou duas coisas:
     · o rascunho foi SEM O MÉTODO DE ENVIO, e o Bling só cobra isso ao publicar ("Obrigatório informar o Método de Envio"). O campo é mercadoLivre.frete.tipo, um número que a
       documentação não explica. O modelo de planilha do próprio Bling só oferece ME1 e ME2 (a casa usa ME2, o Mercado Envios): vai 2. O que PROVA é a leitura no Mercado Livre
       depois de publicar (shipping.mode tem que ser me2) — até o 1º publicado, o número é hipótese, e por isso é conferido toda vez;
     · a leitura do rascunho (GET /anuncios/{id}) NÃO devolve o tipo, o frete grátis nem a categoria (a documentação confirma: a resposta não tem esses campos). A tela mandava
       "confira lá antes de publicar", e o dono: "complica se eu tenho que ficar conferindo esse rascunho, que eu não sei nem aonde tem que conferir". Quem confere é o sistema, no
       Mercado Livre, logo depois de publicar, contra o que foi pedido (guardado em lib/ml-anuncio-memoria: ao publicar, a Toolbox só manda o id).
   Dois passos, com a pessoa no meio: `criar` deixa o rascunho e diz o que o Bling não guardou igual; `publicar` só no clique. O que vai (fotos, descrição, SKU, EAN) é lido do Bling aqui, não vem da tela.
   A resposta perdida não se repete: procura o rascunho antes de dizer que falhou.
     criar({ bling, pedir, lojas, pedido, guarda }) → { ok, id, faltas } | { ok: false, erro, rascunho? }
     publicar({ bling, pedir, muda, lojas, pedido, guarda }) → { ok, mlb, faltas, conferido } | { ok, aguardando: true } | { ok: false, erro }     (pedido.so_ver: só olha, não muda nada em lugar nenhum)
     apagar({ bling, lojas, pedido, guarda }) → { ok }     só rascunho
   29/12 (3) — depois do 1º publicado, o dono pediu três coisas, e as três são daqui:
     · "Se a gente quiser deletar, vai que a gente errou … você consegue excluir esse anúncio no Mercado Livre e excluir também esse registro do anúncio lá dentro do vínculo
       multiloja no Bling … você tem que liberar de novo para a gente … publicar novamente" → `excluir`;
     · "Teria que resolver uma forma do esteira consultar, ver o que tem de anúncio linkado, se tem algum publicado … e ele entender que esse clássico que ele está mostrando aqui
       na tela já foi excluído" (eles tinham excluído o Clássico pelo Bling e pelo Mercado Livre, e a tela seguia dizendo "publicado") → `situacao`;
     · "continua mostrando como pausado aqui … colocar alguma inteligência nessa telinha para ele entender se está realmente pausado ou não, senão a informação não procede" (o
       anúncio novo nasce pausado enquanto o Mercado Livre baixa as fotos, e ativa sozinho em minutos) → a situação é lida NA HORA e dita em português (`dizSituacao`).
     situacao({ bling, pedir, lojas, pedido: { produto, loja, de? }, guarda }) → { ok, completo, anuncios, avisos } | { ok: false, erro }     só lê
     excluir({ bling, pedir, muda, lojas, pedido: { produto, loja, id?, mlb? }, guarda }) → { ok, mlb, no_ml, no_bling } | { ok: false, erro, parcial? }
   30/12 — O FRETE GRÁTIS ABAIXO DE R$ 79 É ESCOLHA DA LOJA. Até aqui o anúncio saía com ele ligado só de R$ 79 pra cima (aí o Mercado Livre obriga) e desligado abaixo, sem
     perguntar. O dono, vendo a tela: "e como vc sabe se é frete grátis ou não? pq da pra escolher qdo abaixo de 79 reais, se o frete é pago pelo vendedor ou se sem frete grátis,
     paga pelo comprador" · "pode ser q usemos. é bom deixar, se existe essa possibilidade, deixa a gente escolher". É o "frete grátis rápido" opcional: com ele a loja paga a
     coluna de R$ 79 a R$ 99,99 da tabela do Custo dos Envios (docs/ML-COBRANCAS.md) — quanto, quem diz à tela é lib/ml-anuncio-novo › custoDoEnvio. O pedido leva
     `frete_gratis: true` quando a pessoa ligou; sem ele, como sempre. NÃO ESTÁ PROVADO que o Bling repassa o frete grátis de um anúncio abaixo de R$ 79 (a documentação dele não
     diz): por isso nada muda na conferência — depois de publicar, o `free_shipping` do Mercado Livre é lido e comparado com o que foi pedido (`contraOPedido`), e a diferença é dita.
   guarda: lib/ml-anuncio-memoria › criar(pasta). Sem ela (ou com ela falhando) nada é dado por conferido: o que o Bling não mostra volta a ser dito. */
const N = require('./ml-anuncio-novo');
const TIPO = 'MercadoLivre', MODALIDADE = { c: 'gold_special', p: 'gold_pro' }, NOME_DO_TIPO = { gold_special: 'Clássico', gold_pro: 'Premium' }, NOVO = '2230284', FABRICA = '2230279', TRES_MESES = '3 meses', GRATIS_DE = 79, RASCUNHO = 2;
/* o método de envio (mercadoLivre.frete.tipo): 2 = ME2, o Mercado Envios — ver o cabeçalho; no Mercado Livre o anúncio tem que sair com shipping.mode 'me2' */
const ENVIO_ME2 = 2, MODO_ME2 = 'me2';
const MLB_RE = /^MLB\d{5,15}$/, LETRA = { gold_special: 'c', gold_pro: 'p' };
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
  /* de R$ 79 pra cima o frete grátis é obrigação; abaixo, é a escolha que veio no pedido (30/12 — ver o cabeçalho). Com variações, sem a escolha, só liga se TODAS custam R$ 79
     ou mais: ligado no anúncio, vale também pras baratas. A escolha que veio e não é sim nem não não é tomada por "não" (Codex #2471) */
  if (p.frete_gratis != null && typeof p.frete_gratis !== 'boolean') throw falha('a escolha do frete grátis veio de um jeito que não dá pra entender');
  const gratis = p.frete_gratis === true || (vars.length ? vars.every((v) => v.preco.valor >= GRATIS_DE) : vale >= GRATIS_DE);
  return Object.assign(base(ficha.id), { nome: titulo, descricao: ficha.descricao, preco: { valor: vale }, categoria: { id: cat.id }, atributos: atributos(doProduto, ficha.sku, ficha.gtin, !temVar).concat(fixos),
    imagens: fotos(ficha.fotos.links.length ? ficha.fotos.links : vars.flatMap((v) => v.imagens.map((i) => i.url))), mercadoLivre: { modalidade, frete: { gratis, tipo: ENVIO_ME2 } } }, vars.length ? { variacoes: vars } : null);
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
/* Cada campo do corpo de `montar` tem a conferência dele aqui (produto e loja: na leitura, `ler`) ou em `contraOPedido`, no Mercado Livre. Campo novo lá = conferência nova.
   o que o Bling guardou × o que foi mandado → [texto] do que não bate. O que a leitura dele não mostra (o tipo, o frete grátis, a categoria; e de cada variação o preço, os campos, o
   SKU, o EAN e as fotos) nunca é dado como certo: com `depois` (o pedido que ficou GUARDADO — `pedidoDe`), é conferido no Mercado Livre ao publicar (`contraOPedido`); sem ele, é dito
   aqui. Das fotos de cada variação o Mercado Livre só deixa conferir quantas ficaram (lá elas têm outro endereço). */
function diferencas(corpo, lido, depois) {
  const f = [], diz = (x, quem) => { if (x.sem.length) f.push(quem + 'não ficaram: ' + x.sem.join(', ')); f.push(...x.outros.map((t) => quem + t)); };
  if (txt(lido.titulo) !== corpo.nome) f.push('o título ficou "' + txt(lido.titulo).slice(0, 80) + '"');
  if (!mesmoPreco(lido, corpo.preco.valor)) f.push('o preço ficou ' + (precoLido(lido) || 'vazio')); diz(dosCampos(corpo.atributos, lido.atributos), '');
  if (lido.descricao == null) f.push('o Bling não mostrou a descrição'); else if (soTexto(lido.descricao) !== soTexto(corpo.descricao)) f.push(soTexto(lido.descricao) ? 'a descrição ficou diferente da do cadastro' : 'a descrição ficou vazia');
  const fotos = dasFotos(corpo.imagens, lido.imagens); if (fotos) f.push(fotos);
  const ml = lido.mercadoLivre || {}, m = ml.modalidade, g = ml.frete && ml.frete.gratis, c = lido.categoria && txt(lido.categoria.id), naoVi = [];
  if (!m) naoVi.push('o tipo (Clássico ou Premium)'); else if (m !== corpo.mercadoLivre.modalidade) f.push('o tipo ficou outro (Clássico no lugar do Premium, ou o contrário)');
  if (typeof g !== 'boolean') naoVi.push('o frete grátis'); else if (g !== corpo.mercadoLivre.frete.gratis) f.push('o frete grátis ficou ' + (g ? 'ligado' : 'desligado'));
  if (!c) naoVi.push('a categoria'); else if (c !== corpo.categoria.id) f.push('a categoria ficou ' + c.slice(0, 20));
  if (naoVi.length && !depois) f.push('o Bling não mostrou ' + naoVi.join(', ') + ': confira lá antes de publicar');
  const vs = corpo.variacoes || [], lv = lido.variacoes || []; if (lv.length !== vs.length) { f.push('ficaram ' + lv.length + ' de ' + vs.length + ' variações'); return f; }
  let cegas = 0; for (const v of vs) {
    const x = lv.find((y) => y && y.produto && String(y.produto.id) === String(v.produto.id)); if (!x || Number.isNaN(precoLido(x)) || !Array.isArray(x.atributos)) { cegas++; continue; }
    const quem = v.nome.split(' - ').pop() + ': '; const nome = txt(x.titulo || x.nome); if (nome && nome !== v.nome) f.push(quem + 'o título ficou "' + nome.slice(0, 80) + '"'); if (!mesmoPreco(x, v.preco.valor)) f.push(quem + 'o preço ficou ' + precoLido(x)); diz(dosCampos(v.atributos, x.atributos), quem); const ft = dasFotos(v.imagens, x.imagens); if (ft) f.push(quem + ft);
  }
  /* só se cala quando o que ficou guardado leva CADA variação, com o SKU dela: é por ele que ela é achada no Mercado Livre. Guardado sem isso não confere nada (Codex #2506) */
  const levaCadaUma = !!depois && Array.isArray(depois.variacoes) && depois.variacoes.length === vs.length && depois.variacoes.every((v) => v && txt(v.sku));
  if (cegas && !levaCadaUma) f.push('o Bling não mostrou o preço e os campos de ' + cegas + ' variação(ões): confira lá antes de publicar'); return f;
}

/* o que se guarda de cada rascunho criado, pra conferir no Mercado Livre depois de publicar. De cada variação: o SKU (é por ele que ela é achada lá), o preço, os campos que a
   distinguem, o EAN e quantas fotos foram — tudo o que a leitura do rascunho no Bling não mostra (Codex #2506) */
const FORA_DA_VARIACAO = ['GTIN', 'EMPTY_GTIN_REASON', 'SELLER_SKU'], attr = (l, id) => (l.find((a) => a.id === id) || {}).valor || '';
const pedidoDe = (corpo) => ({ tipo: corpo.mercadoLivre.modalidade, gratis: !!corpo.mercadoLivre.frete.gratis, categoria: corpo.categoria.id, titulo: corpo.nome, preco: corpo.preco.valor,
  variacoes: corpo.variacoes ? corpo.variacoes.map((v) => ({ sku: attr(v.atributos, 'SELLER_SKU'), preco: v.preco.valor, campos: v.atributos.filter((a) => !FORA_DA_VARIACAO.includes(a.id)).map((a) => [a.id, a.valor]), gtin: attr(v.atributos, 'GTIN'), fotos: v.imagens.length })) : null });
/* a memória é um apoio: quando falha, quem chama fica sem saber (null) e diz isso — nunca derruba o criar nem o publicar */
function lembrado(guarda, id) { if (!guarda) return null; try { return guarda.ler(id) || null; } catch (e) { console.error('[ml-anuncio] não li o que foi pedido no anúncio ' + txt(id).slice(0, 20) + ': ' + txt(e && e.message).slice(0, 160)); return null; } }
function guardar(guarda, reg) { if (!guarda) return false; try { guarda.salvar(reg); return true; } catch (e) { console.error('[ml-anuncio] não guardei o que foi pedido no anúncio ' + txt(reg.id).slice(0, 20) + ': ' + txt(e && e.message).slice(0, 160)); return false; } }
const centavos = (v) => Math.round(Number(v) * 100), reais = (v) => 'R$ ' + (centavos(v) / 100).toFixed(2).replace('.', ',');
/* o anúncio no Mercado Livre × o que foi pedido → [texto] do que não bate. O que o Mercado Livre não diz é dito como não visto, nunca como certo */
function contraOPedido(x, e) {
  const f = [], t = txt(x.listing_type_id), c = txt(x.category_id), s = x.shipping;
  if (!t) f.push('o Mercado Livre não disse o tipo do anúncio'); else if (t !== e.tipo) f.push('o tipo ficou ' + (NOME_DO_TIPO[t] || t.slice(0, 20)) + ' no Mercado Livre, e era ' + (NOME_DO_TIPO[e.tipo] || txt(e.tipo).slice(0, 20)));
  if (!c) f.push('o Mercado Livre não disse a categoria'); else if (c !== txt(e.categoria)) f.push('a categoria ficou ' + c.slice(0, 20) + ' no Mercado Livre, e era ' + txt(e.categoria).slice(0, 20));
  if (!s || typeof s !== 'object') f.push('o Mercado Livre não disse como é o envio'); else {
    if (txt(s.mode) !== MODO_ME2) f.push('o envio não ficou pelo Mercado Envios (no Mercado Livre está "' + (txt(s.mode).slice(0, 20) || 'sem dizer') + '")');
    if (typeof s.free_shipping !== 'boolean') f.push('o Mercado Livre não disse se o frete é grátis'); else if (s.free_shipping !== !!e.gratis) f.push('o frete grátis ficou ' + (s.free_shipping ? 'ligado' : 'desligado') + ' no Mercado Livre, e era pra ficar ' + (e.gratis ? 'ligado: a escolha não chegou lá — ligue no próprio anúncio, pelo "↗ Ver"' : 'desligado'));   /* 30/12: o que fazer quando a escolha da loja não chega (não está provado que o Bling a repassa abaixo de R$ 79) */
  }
  if (Array.isArray(e.variacoes)) f.push(...dasVariacoesNoML(x.variations, e.variacoes));
  else if (!temPreco(x.price)) f.push('o Mercado Livre não disse o preço'); else if (centavos(x.price) !== centavos(e.preco)) f.push('o preço ficou ' + reais(x.price) + ' no Mercado Livre, e era ' + reais(e.preco));
  return f;
}
/* cada variação pedida × a de mesmo SKU no Mercado Livre: o preço, os campos, o EAN e as fotos. É a variação CERTA com o preço CERTO: a ordem não diz nada (Codex #2506) */
const temPreco = (v) => v != null && v !== '' && Number.isFinite(Number(v)), doML = (v, id) => (Array.isArray(v.attributes) ? v.attributes : []).find((a) => a && a.id === id);
const skuNoML = (v) => txt((doML(v, 'SELLER_SKU') || {}).value_name || v.seller_custom_field);   /* o atributo; depois o campo antigo (como lib/ml-anuncios-leitura › skusDe) */
function dasVariacoesNoML(lidas, pedidas) {
  if (!Array.isArray(lidas)) return ['o Mercado Livre não disse as variações']; const l = lidas.filter((v) => v && typeof v === 'object'), f = [];
  if (l.length !== pedidas.length) f.push('ficaram ' + l.length + ' de ' + pedidas.length + ' variações no Mercado Livre');
  const semSku = l.filter((v) => !skuNoML(v)).length; if (semSku) f.push('o Mercado Livre não disse o SKU de ' + semSku + ' variação(ões): não dá pra saber qual é qual');
  for (const q of pedidas) {
    if (!txt(q.sku)) { f.push('uma variação foi pedida sem SKU: não dá pra achar ela no Mercado Livre'); continue; }   /* sem isso ela casaria com qualquer uma que o ML devolvesse sem SKU */
    const minhas = l.filter((v) => skuNoML(v) === q.sku), v = minhas[0], quem = q.sku + ': ';
    if (!v) { if (!semSku) f.push('a variação ' + q.sku + ' não está no anúncio do Mercado Livre'); continue; }
    if (minhas.length > 1) f.push(quem + 'aparece ' + minhas.length + ' vezes no Mercado Livre');
    if (!temPreco(v.price)) f.push(quem + 'o Mercado Livre não disse o preço'); else if (centavos(v.price) !== centavos(q.preco)) f.push(quem + 'o preço ficou ' + reais(v.price) + ' no Mercado Livre, e era ' + reais(q.preco));
    /* o campo que distingue a variação fica em attribute_combinations; o que o ML não trata como eixo fica nos atributos dela */
    const la = [].concat(Array.isArray(v.attribute_combinations) ? v.attribute_combinations : [], Array.isArray(v.attributes) ? v.attributes : []);
    for (const [id, valor] of q.campos || []) { const c = la.find((a) => a && a.id === id); if (!c) f.push(quem + id + ' não ficou no Mercado Livre'); else if (txt(c.value_id) !== txt(valor) && plano(c.value_name) !== plano(valor)) f.push(quem + id + ' ficou "' + txt(c.value_name).slice(0, 60) + '" no Mercado Livre'); }
    if (q.gtin) { const g = txt((doML(v, 'GTIN') || {}).value_name); if (!g) f.push(quem + 'o EAN não ficou no Mercado Livre'); else if (g.replace(/\D/g, '') !== String(q.gtin).replace(/\D/g, '')) f.push(quem + 'o EAN ficou ' + g.slice(0, 20) + ' no Mercado Livre'); }
    if (!Array.isArray(v.picture_ids)) f.push(quem + 'o Mercado Livre não disse as fotos'); else if (v.picture_ids.length !== q.fotos) f.push(quem + 'ficaram ' + v.picture_ids.length + ' de ' + q.fotos + ' fotos no Mercado Livre');
  }
  return f;
}

const emCurso = new Set();
async function naVez(chave, faz) { if (emCurso.has(chave)) return { ok: false, erro: 'este anúncio já está sendo gravado: espere terminar' }; emCurso.add(chave); try { return await faz(); } catch (e) { if (e.dito) return { ok: false, erro: e.message }; return { ok: false, erro: motivo(e) }; } finally { emCurso.delete(chave); } }
function alvo(p, lojas) { if (!p || !/^\d{1,20}$/.test(txt(p.produto))) throw falha('o id do produto está errado'); if (!(lojas || []).map(String).includes(txt(p.loja))) throw falha('esta loja não é do Mercado Livre desta empresa'); return 'tipoIntegracao=' + TIPO + '&idLoja=' + txt(p.loja); }
async function ler(bling, id, q, produto) {
  if (!/^\d{1,20}$/.test(txt(id))) throw falha('o id do anúncio está errado'); const d = await bling.blingReq('GET', '/anuncios/' + txt(id) + '?' + q), a = d && d.data;
  if (!a || String(a.id) !== txt(id)) throw falha('o Bling não devolveu o anúncio'); if (String((a.produto || {}).id) !== txt(produto)) throw falha('este anúncio é de outro produto'); return a;
}
const rascunhos = async (bling, q, produto, titulo) => { const d = await bling.blingReq('GET', '/anuncios?' + q + '&idProduto=' + txt(produto) + '&situacao=' + RASCUNHO + '&pagina=1&limite=100'); if (!d || !Array.isArray(d.data)) throw falha('o Bling não disse os rascunhos deste produto'); return d.data.filter((a) => txt(a.titulo) === titulo); };

function criar({ bling, pedir, lojas, pedido: p, guarda }) {
  /* um rascunho por produto de cada vez, Clássico e Premium juntos: com a resposta de um perdida, o do outro seria tomado por ele (Codex #2481) */
  return naVez('criar:' + txt(p && p.produto), async () => {
    const q = alvo(p, lojas), ficha = await N.fichaDoProduto(bling, txt(p.produto)), cat = await N.fichaDaCategoria(pedir, txt(p.categoria)), corpo = montar(p, ficha, cat);
    const pd = pedidoDe(corpo);   /* montado ANTES de ir ao Bling: nada do que se guarda pode falhar depois de o rascunho já existir lá */
    /* o que já existia ANTES não é o que este pedido criou */
    const antes = await rascunhos(bling, q, p.produto, corpo.nome), velhos = new Set(antes.map((a) => String(a.id)));
    /* o Clássico não impede o Premium de mesmo título e preço. O Bling pode não dizer o tipo: aí avisa, e a pessoa decide (`mesmo_assim`) */
    if (!p.mesmo_assim) for (const a of antes.filter((x) => mesmoPreco(x, corpo.preco.valor))) { const x = await ler(bling, a.id, q, p.produto), t = (x.mercadoLivre && x.mercadoLivre.modalidade) || (lembrado(guarda, a.id) || {}).tipo; if (t && t !== corpo.mercadoLivre.modalidade) continue;   /* o Bling não diz o tipo: vale o que ficou guardado quando o rascunho foi criado por aqui */
      return { ok: false, rascunho: String(a.id), erro: 'já existe um rascunho com este título e este preço no Bling' + (t ? '' : ' (ele não diz se é Clássico ou Premium)') }; }
    let id = null; try { const d = await bling.blingReq('POST', '/anuncios', corpo); id = d && d.data && d.data.id; }
    catch (e) { if (recusou(e)) return { ok: false, erro: 'o Bling não aceitou: ' + motivo(e) }; }
    if (!id) { let l; try { l = (await rascunhos(bling, q, p.produto, corpo.nome)).filter((a) => !velhos.has(String(a.id))); } catch (e) { l = null; } if (!l || l.length !== 1) return { ok: false, incerto: true, erro: 'não sei se o Bling criou: veja os rascunhos deste produto lá antes de tentar de novo' }; id = l[0].id; }
    /* guardado, o pedido é conferido no Mercado Livre ao publicar; se não deu pra guardar, o que o Bling não mostra é dito agora */
    const lembra = guardar(guarda, Object.assign({ id: String(id), produto: txt(p.produto), sku: ficha.sku, nome: ficha.nome, quando: new Date().toISOString() }, pd));
    let faltas; try { faltas = diferencas(corpo, await ler(bling, id, q, p.produto), lembra ? pd : null); } catch (e) { faltas = ['não consegui ler de volta no Bling (' + motivo(e) + ')']; }
    return { ok: true, id: String(id), faltas };
  });
}

/* como ficou no Mercado Livre; a garantia que falta e a retirada ligada são acertadas (uma vez) e lidas de novo. `pedido` (o que ficou guardado ao criar): o tipo, a categoria,
   o envio, o frete grátis e o preço são conferidos contra ele — é a conferência que o rascunho do Bling não deixa fazer. Sem ele, `conferido: false` e a tela é avisada */
async function noML(pedir, muda, mlb, dorme, soVer, pedido) {
  const le = () => pedir('/items/' + mlb + '?attributes=id,status,sub_status,price,listing_type_id,category_id,sale_terms,shipping,variations&include_attributes=all'),   /* include_attributes=all: o SKU e o EAN de cada variação */ termo = (x, id) => (x.sale_terms || []).find((t) => t && t.id === id) || {};
  const garantia = (x) => String(termo(x, 'WARRANTY_TYPE').value_id) === FABRICA && /^(3 meses|90 dias)$/.test(txt(termo(x, 'WARRANTY_TIME').value_name)), retira = (x) => !!(x.shipping && x.shipping.local_pick_up);
  let x = await le(); if (!x || x.id !== mlb) throw falha('o Mercado Livre não devolveu o anúncio'); const c = {};
  if (!garantia(x)) c.sale_terms = (x.sale_terms || []).filter((t) => t && !['WARRANTY_TYPE', 'WARRANTY_TIME'].includes(t.id)).map((t) => ({ id: t.id, value_id: t.value_id, value_name: t.value_name })).concat({ id: 'WARRANTY_TYPE', value_id: FABRICA }, { id: 'WARRANTY_TIME', value_name: TRES_MESES });
  if (retira(x)) c.shipping = { local_pick_up: false };
  if (Object.keys(c).length && !soVer) { await muda(mlb, c); await dorme(2000); x = await le(); }
  const f = []; if (!garantia(x)) f.push('a garantia de fábrica de 3 meses não ficou no Mercado Livre'); if (retira(x)) f.push('a retirada em mãos ficou ligada no Mercado Livre');
  /* sem o pedido guardado nada foi comparado: a pessoa é avisada de TUDO o que ficou sem conferir — das variações também, se o anúncio tem (ou se o Mercado Livre não disse) */
  const dasVar = !Array.isArray(x.variations) ? ', e as variações (o Mercado Livre não disse se tem)' : x.variations.length ? ', e o preço, o campo e as fotos de cada variação' : '';
  if (pedido) f.push(...contraOPedido(x, pedido)); else f.push('não tenho guardado o que foi pedido neste anúncio: abra ele no Mercado Livre e veja o tipo (Clássico ou Premium), a categoria e o frete' + dasVar);
  return { situacao: x.status || null, diz: dizSituacao(x.status, x.sub_status), preco: x.price, tipo: x.listing_type_id || null, categoria: x.category_id || null, envio: (x.shipping && x.shipping.mode) || null, frete_gratis: !!(x.shipping && x.shipping.free_shipping), conferido: !!pedido, faltas: f };
}
function publicar({ bling, pedir, muda, lojas, pedido: p, guarda, dorme = (ms) => new Promise((r) => setTimeout(r, ms)), vezes = 6 }) {
  return naVez('publicar:' + txt(p && p.id), async () => {
    const q = alvo(p, lojas); let a = await ler(bling, p.id, q, p.produto); const mlb = (x) => { const m = txt(x.anuncioLoja && x.anuncioLoja.id); return /^MLB\d{5,15}$/.test(m) ? m : null; };
    if (!mlb(a) && !p.so_ver) {
      try { await bling.blingReq('POST', '/anuncios/' + txt(p.id) + '/publicar?' + q); } catch (e) {
        /* o rascunho criado antes de 29/12 foi sem o método de envio, e não há como pôr nele: apagar e criar de novo (o novo já vai certo) */
        if (recusou(e)) { const m = motivo(e); return { ok: false, erro: /m[ée]todo de envio/i.test(m) ? 'este rascunho ficou sem o método de envio. Clique em Apagar e crie de novo: o novo já vai com ele' : 'o Bling não publicou: ' + m }; }
      }   /* sem resposta: quem decide é a leitura */
      for (let i = 0; i < vezes && !mlb(a); i++) { await dorme(4000); try { a = await ler(bling, p.id, q, p.produto); } catch (e) { /* tenta na próxima volta */ } }
    }
    if (!mlb(a)) return { ok: true, aguardando: true, situacao: a.status, aviso: a.status === RASCUNHO ? 'o Mercado Livre ainda não devolveu o anúncio' : 'o Bling ainda não tem o número deste anúncio no Mercado Livre e não o mostra mais como rascunho: abra o anúncio no Bling pra ver se ele diz o motivo' };
    let ml; try { ml = await noML(pedir, muda, mlb(a), dorme, !!p.so_ver, lembrado(guarda, p.id)); } catch (e) { ml = { conferido: false, faltas: ['publicado, mas não consegui conferir no Mercado Livre (' + motivo(e) + ')'] }; }
    return Object.assign({ ok: true, mlb: mlb(a) }, ml);
  });
}
function apagar({ bling, lojas, pedido: p, guarda }) {
  return naVez('publicar:' + txt(p && p.id), async () => {
    /* já não existe (alguém apagou, ou a resposta da vez anterior se perdeu): é o que se queria. Só o 404 diz isso */
    const q = alvo(p, lojas), sumiu = async () => { try { return { a: await ler(bling, p.id, q, p.produto) }; } catch (e) { if (e.status === 404) return { nao: true }; throw e; } }, l = await sumiu();
    const esquece = () => { if (guarda) try { guarda.tirar(p.id); } catch (e) { /* o rascunho já foi: a lembrança que sobra não faz mal */ } }; if (l.nao) { esquece(); return { ok: true, ja: true }; }
    const a = l.a; if (txt(a.anuncioLoja && a.anuncioLoja.id) || a.status !== RASCUNHO) throw falha('só apago rascunho: este já foi pro Mercado Livre ou não é rascunho');
    try { await bling.blingReq('DELETE', '/anuncios/' + txt(p.id) + '?' + q); } catch (e) { if (recusou(e) && e.status !== 404) throw e; if (!(await sumiu()).nao) throw falha('não sei se o Bling apagou: tente de novo'); }
    esquece(); return { ok: true };
  });
}
/* ── 29/12 (3): o que existe de verdade, e excluir o publicado ── */
/* a situação do anúncio no Mercado Livre, dita pra quem não é do ramo. A documentação dele (lida em 29/12): o anúncio novo fica `paused` com o sub-estado das fotos "até que a
   imagem seja baixada, e será ativado quando isso aconteça"; `closed` é o fim (não reativa), e com `deleted` foi excluído. O que não se conhece é dito como veio */
function dizSituacao(status, sub) {
  const s = txt(status), l = (Array.isArray(sub) ? sub : []).map(txt); if (!s) return 'o Mercado Livre não disse a situação';
  if (s === 'active') return 'ativo';
  if (s === 'paused') return l.some((x) => /picture/.test(x)) ? 'o Mercado Livre está baixando as fotos: ativa sozinho em alguns minutos' : l.includes('out_of_stock') ? 'pausado: sem estoque' : 'pausado';
  if (s === 'closed') return l.includes('deleted') ? 'excluído' : 'finalizado';
  if (s === 'under_review') return 'em revisão no Mercado Livre';
  if (s === 'inactive') return 'inativo: o Mercado Livre pede uma correção';
  return s.slice(0, 30);
}
/* os SKUs que o anúncio diz ter no Mercado Livre: o dele e o de cada variação */
const skusNoML = (x) => [...new Set([x].concat(Array.isArray(x.variations) ? x.variations.filter((v) => v && typeof v === 'object') : []).map(skuNoML).filter(Boolean))];
/* um anúncio no Mercado Livre, agora → { existe: false } | { existe: true, situacao, sub, diz, fora, tipo, preco, vendidos, skus }. `fora`: finalizado (não vende mais).
   Só o 404 diz que não existe; qualquer outra falha é "não sei", e sobe como erro */
async function umNoML(pedir, mlb) {
  let x; try { x = await pedir('/items/' + mlb + '?attributes=id,status,sub_status,price,listing_type_id,sold_quantity,variations,attributes,seller_custom_field&include_attributes=all'); }
  catch (e) { if (/respondeu 404$/.test(txt(e && e.message))) return { existe: false }; throw e; }
  if (!x || x.id !== mlb) throw falha('o Mercado Livre não devolveu o anúncio ' + mlb);
  const sub = Array.isArray(x.sub_status) ? x.sub_status.map(txt) : [], n = x.sold_quantity;
  return { existe: true, situacao: txt(x.status) || null, sub, diz: dizSituacao(x.status, sub), fora: x.status === 'closed', tipo: LETRA[x.listing_type_id] || '', preco: temPreco(x.price) ? Number(x.price) : null, vendidos: typeof n === 'number' && n >= 0 ? n : null, skus: skusNoML(x) };
}
/* O QUE EXISTE AGORA deste produto. A lista do Bling SEM o filtro de situação traz todos (lido em 29/12: o K5G com três publicados, situação 1; o K10G com um publicado,
   situação 3, e dois rascunhos, situação 2 — a documentação diz que sem o filtro viria só a 1, e não é o que ele faz). A situação que o Bling guarda fica velha (o K10G
   ativo no Mercado Livre seguia "Pausado" na tela dele): de cada anúncio que já tem número, a situação, o tipo e o preço são lidos NO MERCADO LIVRE, agora. Do rascunho o
   Bling não diz o tipo: vale o que ficou guardado ao criar. `de`: [{ id, mlb }] que a tela lembra — o que não está mais no Bling é procurado no Mercado Livre pelo número
   (é assim que se sabe que o excluído por fora acabou). O que não se leu é dito (`erro` no anúncio): nunca vira "não existe" */
async function situacao({ bling, pedir, lojas, pedido: p, guarda }) {
  try {
    const q = alvo(p, lojas), d = await bling.blingReq('GET', '/anuncios?' + q + '&idProduto=' + txt(p.produto) + '&pagina=1&limite=100');
    if (!d || !Array.isArray(d.data)) throw falha('o Bling não disse os anúncios deste produto');
    const avisos = [], saida = [], vistos = new Set(); if (d.data.length >= 100) avisos.push('este produto tem 100 anúncios ou mais no Bling: só os 100 primeiros aparecem aqui');
    const doML = async (base) => {
      try { const x = await umNoML(pedir, base.mlb); return x.existe ? Object.assign(base, { tipo: x.tipo || base.tipo, situacao: x.situacao, diz: x.diz, fora: x.fora, vendidos: x.vendidos }, x.preco ? { preco: x.preco } : null) : Object.assign(base, { fora: true, diz: 'não existe mais no Mercado Livre' }); }
      catch (e) { return Object.assign(base, { erro: 'não consegui ler no Mercado Livre (' + motivo(e).slice(0, 80) + ')' }); }
    };
    for (const a of d.data) {
      if (!a || a.id == null) continue; const id = String(a.id), m = txt(a.anuncioLoja && a.anuncioLoja.id), mlb = MLB_RE.test(m) ? m : '', v = precoLido(a);
      const base = { id, mlb, rascunho: !mlb && Number(a.situacao) === RASCUNHO, tipo: LETRA[(lembrado(guarda, id) || {}).tipo] || '', titulo: txt(a.titulo).slice(0, 120), preco: v > 0 ? Math.round(v * 100) / 100 : null, situacao: null, diz: '', fora: false, vendidos: null };
      if (mlb) { vistos.add(mlb); saida.push(await doML(base)); } else saida.push(Object.assign(base, { diz: base.rascunho ? 'rascunho' : 'o Bling ainda não tem o número dele no Mercado Livre' }));
    }
    /* `de`: os anúncios que a tela conhece (os que ela publicou, os que a grade leu ao abrir). O que o Bling não listou é lido no Mercado Livre — o vínculo pode ter saído do Bling e
       o anúncio seguir no ar, e aí publicar outro seria repetir (Codex #2513). Até 10 leituras por vez (só as que faltam contam); o que passar disso volta dito como NÃO LIDO: quem
       conta os anúncios no ar não toma "não li" por "não tem" */
    let lidos = 0;
    for (const x of (Array.isArray(p.de) ? p.de : []).slice(0, 60)) {
      const m = txt(x && x.mlb); if (!MLB_RE.test(m) || vistos.has(m)) continue; vistos.add(m); const base = { id: '', mlb: m, rascunho: false, tipo: '', titulo: '', preco: null, situacao: null, diz: '', fora: false, vendidos: null };
      saida.push(lidos++ < 10 ? await doML(base) : Object.assign(base, { erro: 'não li no Mercado Livre: são muitos anúncios pra conferir de uma vez' }));
    }
    return { ok: true, completo: d.data.length < 100, anuncios: saida, avisos };   /* `completo`: a lista do Bling veio inteira — só aí o que não está nela não existe */
  } catch (e) { return { ok: false, erro: e && e.dito ? e.message : motivo(e) }; }
}
/* os SKUs do produto no Bling, o dele e o de cada variação → { skus (em maiúsculas), cegas }. Só o código interessa aqui: não passa pela ficha inteira do anúncio (que recusa o
   produto por motivos que não têm a ver com excluir). A variação cujo código não se leu é contada (`cegas`): quem compara sabe que não viu tudo */
async function skusDoProduto(bling, id) {
  const p = await bling.buscarProdutoPorId(id); if (!p || !txt(p.codigo)) throw falha('o Bling não devolveu o produto, ou ele está sem SKU');
  const skus = [txt(p.codigo).toUpperCase()]; let cegas = 0;
  for (const v of Array.isArray(p.variacoes) ? p.variacoes : []) {
    let c = txt(v && v.codigo); if (!c && v && v.id != null) try { c = txt(((await bling.buscarProdutoPorId(v.id)) || {}).codigo); } catch (e) { c = ''; }
    if (c) skus.push(c.toUpperCase()); else cegas++;
  }
  return { skus, cegas };
}
/* EXCLUIR O ANÚNCIO PUBLICADO, nos dois lugares. A ordem é a que nunca deixa um anúncio vendendo sem o Bling por trás (o estoque dele pararia de acompanhar):
     1º finaliza no Mercado Livre (status closed) e LÊ que finalizou; 2º tira o registro do Bling (DELETE /anuncios/{id}) e LÊ que saiu; 3º exclui de vez no Mercado Livre
     (`deleted`, só com o anúncio já finalizado — a documentação dele: é irreversível, e o segundo passo pode pedir uns segundos). O 3º é capricho: sem ele o anúncio já não
     vende, só fica entre os finalizados de lá, e o Mercado Livre o descarta sozinho depois.
   O que a documentação do Bling NÃO diz: se o DELETE de um anúncio publicado mexe no Mercado Livre, ou se ele recusa. A ordem não depende disso, e a recusa é DITA com o
   motivo dele (`parcial`: saiu do Mercado Livre, o registro ficou no Bling) — o mesmo clique, de novo, só termina o que faltou: cada passo olha antes o que já está feito.
   Só exclui o anúncio que é DESTE produto: o Bling liga os dois, e no Mercado Livre o SKU do anúncio tem que ser o do produto (em 28/12 o anúncio de 180 mm estava ligado
   também no produto de 125 mm). O registro que sobrou de um anúncio já finalizado sai do Bling sem essa prova: no Mercado Livre nada mais é mexido */
function excluir({ bling, pedir, muda, lojas, pedido: p, guarda, dorme = (ms) => new Promise((r) => setTimeout(r, ms)), vezes = 4 }) {
  return naVez(txt(p && p.id) ? 'publicar:' + txt(p.id) : 'excluir:' + txt(p && p.mlb), async () => {
    const q = alvo(p, lojas), dito = txt(p.mlb); if (dito && !MLB_RE.test(dito)) throw falha('o número do anúncio no Mercado Livre está errado');
    const noBling = async () => { if (!txt(p.id)) return null; try { return await ler(bling, p.id, q, p.produto); } catch (e) { if (e.status === 404) return null; throw e; } };
    const a = await noBling(), doBling = a ? txt(a.anuncioLoja && a.anuncioLoja.id) : '';
    if (a && !MLB_RE.test(doBling)) throw falha(a.status === RASCUNHO ? 'este ainda é um rascunho: use Apagar' : 'o Bling ainda não tem o número deste anúncio no Mercado Livre: espere ele aparecer, ou tire pelo Bling');
    if (a && dito && dito !== doBling) throw falha('este registro do Bling é de outro anúncio (' + doBling + ')');
    const mlb = doBling || dito; if (!mlb) throw falha('este anúncio não está mais no Bling, e sem o número dele não dá pra procurar no Mercado Livre');
    let x = await umNoML(pedir, mlb), meu = false; const leDeNovo = async () => { try { return await umNoML(pedir, mlb); } catch (e) { return null; } };
    const manda = async (corpo) => { try { return (await muda(mlb, corpo)) || null; } catch (e) { return null; } };   /* quem diz se ficou é a leitura de depois */
    if (x.existe) {
      const meus = await skusDoProduto(bling, txt(p.produto)); meu = x.skus.some((s) => meus.skus.includes(s.toUpperCase()));
      if (!x.fora && !meu) throw falha(!x.skus.length ? 'o Mercado Livre não disse de que SKU é o anúncio ' + mlb + ': não excluí. Exclua por lá'
        : meus.cegas ? 'não consegui ler no Bling o SKU de ' + meus.cegas + ' variação(ões) deste produto, então não dá pra provar que o anúncio ' + mlb + ' é dele: não excluí'
          : 'no Mercado Livre o anúncio ' + mlb + ' é do SKU ' + x.skus[0].slice(0, 40) + ', e não deste produto: não excluí');
    }
    /* 1º */
    if (x.existe && !x.fora) {
      const r = await manda({ status: 'closed' }); let y = null;
      for (let i = 0; i < vezes; i++) { y = await leDeNovo(); if (y && (!y.existe || y.fora)) break; await dorme(1500); }
      if (!y) return { ok: false, erro: 'mandei finalizar o anúncio ' + mlb + ' no Mercado Livre, mas não consegui ler se finalizou. Nada saiu do Bling: clique de novo' };
      if (y.existe && !y.fora) return { ok: false, erro: 'o Mercado Livre não finalizou o anúncio ' + mlb + (r && r.status ? ' (respondeu ' + r.status + (r.dito ? ': ' + txt(r.dito).slice(0, 120) : '') + ')' : '') + '. Nada saiu do Bling' };
      x = y;
    }
    /* 2º */
    let noBlingDiz = 'já não estava';
    if (a) {
      try { await bling.blingReq('DELETE', '/anuncios/' + txt(p.id) + '?' + q); }
      catch (e) { if (recusou(e) && e.status !== 404) return { ok: false, parcial: true, mlb, erro: 'o anúncio saiu do Mercado Livre, mas o Bling não tirou o registro dele: ' + motivo(e) + '. Tire pelo Bling (a lixeira do anúncio, no produto)' }; }
      let saiu = false; try { saiu = !(await noBling()); } catch (e) { saiu = false; }
      if (!saiu) return { ok: false, parcial: true, mlb, erro: 'o anúncio saiu do Mercado Livre, mas não sei se o Bling tirou o registro dele: clique de novo' };
      noBlingDiz = 'tirado';
    }
    if (txt(p.id) && guarda) try { guarda.tirar(p.id); } catch (e) { /* o anúncio já foi: a lembrança que sobra não faz mal */ }
    /* 3º */
    if (x.existe && meu) for (let i = 0; i < 3 && x.existe && !x.sub.includes('deleted'); i++) { await manda({ deleted: 'true' }); await dorme(1500); x = (await leDeNovo()) || x; }
    return { ok: true, mlb, no_ml: !x.existe ? 'não existe mais' : x.sub.includes('deleted') ? 'excluído' : 'finalizado', no_bling: noBlingDiz };
  });
}
module.exports = { criar, publicar, apagar, situacao, excluir, dizSituacao, montar, diferencas, noML, contraOPedido, pedidoDe, ENVIO_ME2 };
