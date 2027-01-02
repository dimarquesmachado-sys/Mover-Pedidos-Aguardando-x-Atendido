'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-condicoes-venda.js — AS CONDIÇÕES DE VENDA DE UM ANÚNCIO DO MERCADO LIVRE, COM O LUCRO (01/01/2027).

   O dono, com a tela de edição do ML aberta na luminária (R$ 177,90, "PERDENDO", "Preço para ganhar no Mercado Livre R$ 164"): "Vc não consegue espelhar isso não pra dentro do nosso ap? E trazer essa
   inteligência pra dentro da nossa casa?" E sobre quem está ganhando: "às vezes é briga com meu próprio anúncio no clássico x premium... não? tem q ver isso".
   O que a tela do ML não diz e a nossa diz: quanto SOBRA em cada preço, e se quem ganha é outro vendedor ou um anúncio da própria loja (aí baixar o preço é brigar com ele mesmo).

   SÓ LÊ, na hora do clique (GET, com o token da empresa):
     GET /items/{id}/price_to_win?version=v2    a disputa do catálogo: `status` (winning, sharing_first_place, competing, listed), `current_price`, `price_to_win`, `boosts` (o que ele tem e o que falta), `reason`
                                                e `winner` { item_id, price } (developers.mercadolivre.com.br/pt_br/concorrencia-em-catalogo, lida pela busca em 01/01: a página não abre daqui)
     GET listing_prices                         a tarifa em cada preço que a foto do dia ainda não tem (lib/ml-tarifas-do-preco-novo › umaTarifa). Não grava na foto.
   O lucro é a conta da aba Promoções (lib/ml-promocoes-margem › conta): o mesmo número das outras abas. O que não se sabe vem em `falta`, nunca como zero.
   No mesmo dia, o botão de mudar o preço daqui (`mudar` em cada preço): quem escreve é lib/ml-preco-envio › comecarDoQuadro, no clique dele, com as conferências de lá. O que já se sabe que não iria não tem botão.
   E o atacado no preço novo (`atacado_novo`, lib/ml-promocoes-margem › atacado): baixar o preço baixa o atacado junto. Se aí algum pedido desse prejuízo, não tem botão: primeiro se ajusta o atacado.
   O preço que acabou de ser mudado por aqui vale mais que o `current_price`, que demora a acompanhar.
   O anúncio que não é de catálogo não tem disputa: o quadro mostra só os preços. "O ML não respondeu" não é "não disputa".
   23:44, o dono, com a luminária MLB4621642949: "e isso q nao conseguiu ler?" ("ele respondeu num formato que eu não conheço"). O de fora do catálogo nem sempre vem com 404: a documentação põe o motivo `item_not_opted_in`
   numa resposta 200. E quando a resposta não se entende, pergunta-se ao próprio anúncio se ele é de catálogo (GET /items/{id}?attributes=id,catalog_listing): só o `false` dele diz que não é. Sem isso, a tela mostra o que o ML respondeu.
   ═════════════════════════════════════════════════════════════════════ */
const path = require('path');
const LEITURA = require('./ml-anuncios-leitura'), PM = require('./ml-promocoes-margem'), { umaTarifa } = require('./ml-tarifas-do-preco-novo'), { transporteML } = require('./ads-coleta');
const API = 'https://api.mercadolibre.com', ITEM = /^MLB\d{5,15}$/, RAPIDO = 79, VALE_MS = 60000, FRESCA_MS = 10 * 60000, TIPOS = { gold_special: 'Clássico', gold_pro: 'Premium' };
const SITUACAO = { winning: 'ganhando', sharing_first_place: 'dividindo', competing: 'perdendo', listed: 'nao_compete' };
/* os motivos da documentação, em português (o que não está aqui vai como veio) */
const MOTIVO = { non_trusted_seller: 'a conta não está habilitada pra ganhar', reputation_below_threshold: 'a reputação da conta está baixa pra ganhar', item_reputation_below_threshold: 'a reputação deste anúncio está baixa pra ganhar', winner_has_better_reputation: 'quem está ganhando tem reputação melhor',
  manufacturing_time: 'ele tem prazo de fabricação, e quem ganha tem pronta entrega', temporarily_winning_manufacturing_time: 'ganha por enquanto, porque ninguém tem pronta entrega', temporarily_competing_manufacturing_time: 'compete por enquanto: quem ganha também tem prazo de fabricação',
  temporarily_winning_best_reputation_available: 'ganha por enquanto, até aparecer alguém com reputação melhor', temporarily_competing_best_reputation_available: 'compete por enquanto: quem ganha tem a mesma reputação', item_paused: 'o anúncio está pausado', shipping_mode: 'a forma de envio é pior que a de quem ganha', newbie_program_seller: 'a conta nova chegou ao limite de vendas' };
const FORA = 'item_not_opted_in', codigo = (v) => (typeof v === 'string' && /^\w{1,60}$/.test(v) ? v : null);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e6 ? Math.round(v * 100) / 100 : null), texto = (v, n) => (typeof v === 'string' && v.trim() ? v.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : null), tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const erro = (status, m) => Object.assign(new Error(m), { status });

/** A disputa do catálogo. meus: Map dos anúncios ativos da loja → { situacao, preco_hoje, preco_pra_ganhar, quem: { meu, anuncio, tipo, preco } | null, faltam: [texto], motivos: [texto] } | null (não entendi) */
function disputaDe(c, id, meus) {
  if (!c || typeof c !== 'object' || (c.item_id != null && c.item_id !== id)) return null; if (Array.isArray(c.reason) && c.reason.includes(FORA)) return { situacao: 'fora_do_catalogo' };
  if (!tem(SITUACAO, String(c.status)) || (c.currency_id != null && c.currency_id !== 'BRL')) return null;
  const w = c.winner && typeof c.winner === 'object' && ITEM.test(String(c.winner.item_id)) ? c.winner : null, meu = w && meus.get(w.item_id);
  return { situacao: SITUACAO[c.status], preco_hoje: num(c.current_price), preco_pra_ganhar: num(c.price_to_win), quem: w && w.item_id !== id ? { meu: !!meu, anuncio: w.item_id, tipo: meu ? TIPOS[meu.tipo] || null : null, preco: num(w.price) } : null,
    faltam: (Array.isArray(c.boosts) ? c.boosts : []).filter((b) => b && b.status === 'opportunity').map((b) => texto(b.description, 80) || texto(b.id, 40)).filter(Boolean), motivos: (Array.isArray(c.reason) ? c.reason : []).map((x) => (tem(MOTIVO, String(x)) ? MOTIVO[x] : texto(x, 120))).filter(Boolean) };
}
/* a resposta que não se entendeu: o anúncio diz se é de catálogo. Só o `false` dele, com o id dele, é resposta */
async function naoEntendi(c, id, get) {
  const r = await get({ metodo: 'GET', url: API + '/items/' + id + '?attributes=id,catalog_listing' }).catch(() => ({})), x = r.status === 200 && r.body; if (x && x.id === id && x.catalog_listing === false) return { lida: true, situacao: 'fora_do_catalogo' };
  const veio = (c && typeof c === 'object' ? [c.status, ...(Array.isArray(c.reason) ? c.reason : [])] : []).map(codigo).filter(Boolean).slice(0, 3); return { lida: false, motivo: 'ele respondeu de um jeito que eu não conheço' + (veio.length ? ' (' + veio.join(', ') + ')' : '') };
}

const _disputas = new Map();
/* a disputa muda de minuto em minuto: a pergunta repetida em seguida (ele testando preços) não gasta outra chamada */
async function disputa(o, get, meus, mudouEm) {
  const k = path.resolve(o.CACHE_DIR) + '|' + o.anuncio, agora = o.agora == null ? Date.now() : o.agora, g = _disputas.get(k); if (g && agora - g.em < VALE_MS && !(mudouEm >= g.em)) return g.r;
  const r = await get({ metodo: 'GET', url: API + '/items/' + o.anuncio + '/price_to_win?version=v2' }); let d;
  if (r.status === 200) { const x = disputaDe(r.body, o.anuncio, meus); d = x ? Object.assign({ lida: true }, x) : await naoEntendi(r.body, o.anuncio, get); }
  else if ([400, 404].includes(r.status)) d = { lida: true, situacao: 'fora_do_catalogo' };
  else return { lida: false, motivo: r.status == null ? 'ele não respondeu' : 'ele respondeu ' + r.status };   /* a queda não se guarda: o clique seguinte pergunta de novo */
  if (_disputas.size > 200) _disputas.clear(); _disputas.set(k, { em: agora, r: d }); return d;
}

const atacadoNovo = (l) => (!l ? { nao_sei: true } : !l.length ? null : { faixas: l.map((f) => ({ min: f.min, preco: f.preco })), margem: l.some((f) => f.margem == null) ? null : Math.min(...l.map((f) => f.margem)),
  passa: l.some((f) => f.passa === 'nao') ? 'nao' : l.every((f) => f.passa === 'sim') ? 'sim' : 'nao_sei', prejuizo: l.some((f) => f.prejuizo) });
/** o: { empresa, CACHE_DIR, readJson, env?, anuncio, valor? (o preço que ele quer testar), garantirTokenML, fetch, agora?, dorme?, pausaMs? }
    → { anuncio, titulo, sku, tipo, lido_em (a leitura da aba Margem), disputa, precos: [{ qual: 'hoje' | 'ganhar' | 'outro', preco, ok, desliga_rapido, sobra, sobra_ate (só Flex: a entrega distante), so_flex, sobra_pct, frete, tarifa, imposto, flex: { de, ate } | null, flex_sem_conta, situacao, falta, atacado_novo: { faixas: [{ min, preco }], margem (a do pior pedido, null = não se sabe), passa, prejuizo } | { nao_sei } | null (sem atacado), mudar (tem o botão) }], muda, nao_muda (por que nenhum tem), atacado, irmaos: [{ anuncio, tipo, preco }] }
    Lança { status } quando não dá pra montar. */
async function ler(o) {
  if (!LEITURA.autorizada(o.empresa)) throw erro(403, 'a leitura dos anúncios começou pela AMBTotal; aqui ainda não está liberada');
  if (!ITEM.test(String(o.anuncio))) throw erro(400, 'anúncio inválido'); const valor = o.valor == null ? null : num(o.valor); if (o.valor != null && !valor) throw erro(400, 'escreva um preço, por exemplo 279,90');
  const B = PM.preparar(o), a = B.porId.get(o.anuncio); if (!a) throw erro(404, 'este anúncio não está na leitura da aba Margem: clique em Ler agora');
  const get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs }), ENVIO = require('./ml-preco-envio'), mudou = ENVIO.ultimaMudanca(o.CACHE_DIR, a.id), D = await disputa(o, get, B.porId, mudou ? Date.parse(mudou.em) : null).catch(() => ({ lida: false, motivo: 'ele não respondeu' }));
  /* o preço de hoje é o que o ML disse agora; sem ele, o que foi mudado por aqui, ou o da leitura */
  const recente = mudou && (o.agora == null ? Date.now() : o.agora) - Date.parse(mudou.em) < FRESCA_MS, hoje = (recente && mudou.para) || (D.lida && D.preco_hoje) || (mudou && mudou.para) || a.preco, lista = [['hoje', hoje], ['ganhar', D.lida && D.situacao !== 'ganhando' ? D.preco_pra_ganhar : null], ['outro', valor]].filter(([, p], i, l) => p > 0 && !l.slice(0, i).some((q) => q[1] === p));
  const vivas = {}, foto = { site: B.foto.site, tarifas: Object.assign({}, B.foto.tarifas) };
  for (const [, preco] of lista) { const antes = new Set(Object.keys(foto.tarifas)); try { await umaTarifa({ get, foto, a, preco, conta: () => {} }); } catch (e) { /* sem a tarifa dele, a conta usa a regra dela e diz `calculada` */ } for (const k of Object.keys(foto.tarifas)) if (!antes.has(k)) vivas[k] = foto.tarifas[k]; }
  /* a mudança de antes, por aqui, já desligou o frete grátis rápido: não é mais condição (a mesma conta de lib/ml-preco-envio › conferir, Codex #2786) */
  const ja_desligado = !!mudou && mudou.resultado === 'confirmado' && mudou.para === hoje && hoje < RAPIDO;
  const precos = lista.map(([qual, preco]) => {
    /* abaixo de R$ 79 o frete grátis rápido não se desliga sozinho: a conta é a de desligar junto (o que o botão de preço faz), e a tela diz. Quem só entrega pelo Flex tem os dois valores, perto e longe (Codex #2767) */
    const desceu = [a.preco, hoje].some((v) => ENVIO.desceDosRapidos(v, preco)), desliga = desceu && !ja_desligado, c = B.conta(a.id, preco, vivas, { sem_rapido: desceu }); if (!c.ok) return { qual, preco, ok: false, desliga_rapido: desliga, falta: c.falta };
    return { qual, preco, ok: true, desliga_rapido: desliga, sobra: c.sobra, sobra_ate: c.so_flex ? c.so_flex.ate : null, so_flex: !!c.so_flex, sobra_pct: c.sobra_pct, frete: c.partes ? c.partes.frete : null, tarifa: c.partes ? c.partes.tarifa : null, imposto: c.partes ? c.partes.imposto : null, calculada: !c.tarifa_lida, flex: c.flex, flex_sem_conta: c.flex_sem_conta, situacao: c.situacao, falta: [], atacado_novo: qual === 'hoje' ? null : atacadoNovo(B.atacado(a.id, preco, vivas, { sem_rapido: desceu, hoje })) };
  });
  /* o botão: só no preço que passaria. Abaixo da mínima, só se sobrar mais que hoje (a regra de lá) */
  const pode = ENVIO.autorizada(o.empresa), nao_muda = !pode ? null : a.preco_cheio > a.preco ? 'ele está em promoção: pra mudar o preço, tire da promoção primeiro, na aba Promoções' : B.piso_pct == null ? 'pra mudar o preço por aqui, preencha a margem mínima, na aba Margem' : null, h = precos[0];
  for (const x of precos) x.mudar = pode && !nao_muda && x.qual !== 'hoje' && x.ok && Math.abs(x.preco - hoje) <= hoje * ENVIO.MUDANCA_MAX && (x.situacao === 'ok' || (x.situacao === 'abaixo' && h.ok && x.sobra > h.sobra)) && !(x.preco < hoje && x.atacado_novo && x.atacado_novo.prejuizo);
  const M = require('./ml-anuncios-margem').montar({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, agora: o.agora == null ? Date.now() : o.agora }), x = (M.linhas || []).filter((y) => y.anuncio === a.id);
  const skus = new Set((a.skus || []).map((s) => String(s).trim().toUpperCase()));
  return { anuncio: a.id, titulo: a.titulo || null, sku: (a.skus || []).join(' + ') || null, tipo: TIPOS[a.tipo] || null, lido_em: B.foto.lido_em, piso_pct: B.piso_pct, disputa: D, precos, muda: pode, nao_muda, atacado: hoje !== a.preco ? B.atacado(a.id, hoje, vivas, { sem_rapido: ENVIO.desceDosRapidos(a.preco, hoje), hoje }) : x.length === 1 ? x[0].atacado || null : null,
    irmaos: B.foto.anuncios.filter((y) => y.id !== a.id && (y.skus || []).some((s) => skus.has(String(s).trim().toUpperCase()))).map((y) => ({ anuncio: y.id, tipo: TIPOS[y.tipo] || null, preco: y.preco })) };
}
module.exports = { ler, disputaDe, SITUACAO, VALE_MS };
