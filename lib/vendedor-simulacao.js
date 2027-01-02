'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/vendedor-simulacao.js — O VENDEDOR PILOTO EM SIMULAÇÃO (27/12/2026; docs/NORTE-INDICADORES-ML.md, passo 10).

   A pergunta feita ao dono: "Posso ligar o Vendedor Piloto em simulação na AMBTotal, só escrevendo propostas no painel, sem mudar preço, promoção nem Ads?" — "Sim".
   Ele olha os anúncios e escreve o que faria e por quê; o dono marca se concorda. NADA vai pro Mercado Livre: esta peça não recebe token nem fetch, só lê as fotos
   que a madrugada guardou e grava as propostas e as respostas na pasta da empresa.

   AS PROPOSTAS (no máximo uma por anúncio, nesta ordem — a casa muda uma coisa por vez, pra saber o que deu resultado):
     sair_promo    está numa promoção abaixo da margem mínima, e fora dela o preço cheio paga a mínima
     baixar_preco  logo abaixo de um degrau do frete (R$ 79, 100, 120, 150, 200) sobra MAIS que hoje: mais barato pro cliente e melhor pra loja
     subir_preco   o preço de hoje não paga a mínima: o menor preço terminado em ,90 que paga E sobra mais do que qualquer preço menor (a mesma conta da aba Promoções)
     tirar_ads     o Ads dele não se paga (a régua da aba Ads), e ele ainda gastou nos últimos dias lidos
     entrar_promo  a oferta paga a mínima (na Coleta/Full e também no pior caso do Flex) E há motivo: o ML paga pelo menos METADE do desconto, ou o produto está parado
     por_ads       quase ninguém vê o anúncio, e o que sobra por venda paga os cliques que o Ads da loja costuma levar naquela categoria
     atacado       FORA da conta de uma por anúncio (não mexe no preço de 1 unidade): alguma quantidade dele fica abaixo da mínima do atacado, ou ele está sem atacado e o que o ML recomenda paga. O dono, 28/12:
                   "deixar o atacado só onde compensa e acima de X margem". Trocar, deixar só o que compensa ou tirar: quem decide é lib/ml-atacado-regra. Desde 01/01/2027, também o que paga mas está bem mais barato que o recomendado
   O PERFIL MANDA NA TÁTICA (lib/ml-perfil-anuncio; o dono, 27/12: "Aumentar preco em anuncio q ng vê é meio ruim … conforme cada perfil"):
     novo          não sobe o preço nem sai da promoção, mesmo abaixo da mínima (só se a venda der prejuízo em alguma entrega). Entra na promoção que mais deixa, sem prejuízo em nenhuma entrega; sem promoção, Ads
     escondido     também não sobe: primeiro ser visto (Ads; sem ele, uma promoção que paga a mínima)
   As contas são as das abas (lib/ml-anuncios-margem, lib/ml-promocoes-margem, lib/ads-por-anuncio): aqui não há tarifa, frete nem média.
   Quanto a venda vai reagir não se sabe: nenhuma proposta promete ganho. O que se sabe é o empate: até quanto a venda pode cair (subir o preço, sair da promoção) ou quanto
   ela precisa crescer (entrar) pra o lucro total ficar igual.
   A 1ª RODADA (27/12/2026, 18 propostas) ensinou: ele mandava entrar em promoção em que o ML pagava R$ 2,27 dos R$ 11,34 do desconto, e numa relâmpago com o produto vendendo
   no mesmo dia; e nas lâmpadas não dizia que, no Flex, a venda de hoje podia dar prejuízo.

   NÃO SEI ≠ NÃO PRECISA: foto velha, sem mínima ou Ads com poucos dias lidos = aquela regra não roda, e o motivo vai em `avisos`.
   É OUTRA PEÇA que o cartão completo (lib/vendedor-piloto): aquele pede visitas, prazo de reposição e a lista de SKUs liberados, que ainda não temos de verdade.

   <CACHE>/agentes-preco/propostas-ml/AAAA-MM-DD.json = { dia, feito_em, analisados, avisos, propostas } · _respostas.json = { lista: [{ chave, para, resposta, em, quem, sugestao? }] }

   A 3ª VIA (o dono, 27/12/2026): "acho q seria legal ao invés de concordar ou discordar, ter tb uma outra via, a de propor … ele diga pra fixar o preço em 299 reais, e eu ache
   melhor 279". A resposta 'outro' guarda a sugestão dele: um preço, ou uma margem (vira o menor preço terminado em ,90 que dá aquela margem), com o lucro naquele preço e o porquê.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const EMPRESAS = require('./empresas'), ANUNCIOS = require('./ml-anuncios-leitura'), PROMO = require('./ml-promocoes-leitura');

/* o último preço ,90 de cada faixa da tabela oficial do frete */
const DEGRAUS = require('./ml-custo-envios-tabela.json').faixas_de_preco.filter((v) => v != null).map((v) => Math.floor(v) + 0.9), QUEDA_MAX = 0.15, RAPIDO = 79;
const PASTA = path.join('agentes-preco', 'propostas-ml'), RESPOSTAS = '_respostas.json';
const AUTORIZADAS = ['ambtotal'];      /* o sim do dono, 27/12/2026: só ela */
const PARADO_DIAS = 15, VALE_DIAS = 30, PERTO = 2, RETENCAO_DIAS = 396, MAX_RESPOSTAS = 5000, ADS_DIAS = 30, PARTE_MINIMA_DO_ML = 0.5, ADS_MINIMO = 14, FOTO_VELHA_DIAS = 1, TETO_AUMENTO = 1.5;
const SEM_PRECO = ['VOLUME', 'SELLER_COUPON_CAMPAIGN'];   /* desconto por quantidade e cupom: não têm um preço de oferta */
const TIPOS = ['sair_promo', 'baixar_preco', 'subir_preco', 'tirar_ads', 'entrar_promo', 'por_ads', 'atacado'], SO_TEXTO = ['tirar_ads', 'por_ads', 'atacado'];   /* no Ads e no atacado não há um preço pra sugerir */
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const diaSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const cent = (v) => Math.round(v * 100) / 100;
const R = (v) => 'R$\u00a0' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const P = (v) => String(Math.round(v * 10) / 10).replace('.', ',') + '%';
const br = (d) => d.slice(8) + '/' + d.slice(5, 7);
const lerJson = (a) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return null; } };
const dirDe = (cache) => path.join(cache, PASTA);
function gravar(arq, x) { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq + '.tmp', JSON.stringify(x)); fs.renameSync(arq + '.tmp', arq); }

function autorizada(empresa) { const c = empresa ? EMPRESAS.canonico(String(empresa)) : null; return !!c && AUTORIZADAS.includes(c) && process.env.VENDEDOR_SIMULACAO !== 'desligada'; }

/* o menor preço terminado em ,90 que paga a mínima. `conta(preço)` é a da aba Promoções: onde a tarifa não se sabe, não há número. Um preço maior que sobra menos (o frete subiu de degrau) não
   serve, mesmo pagando a mínima: era melhor ficar no de baixo */
function precoQuePaga(preco, paga, conta, sobraHoje) {
  let maior = sobraHoje == null ? -Infinity : sobraHoje;
  for (let p = Math.floor(preco) + 0.9; p <= preco * TETO_AUMENTO; p = cent(p + 1)) { if (p <= preco) continue; const c = conta(p); if (paga(c) && !(c.sobra <= maior)) return { preco: p, conta: c }; if (c.ok && c.sobra > maior) maior = c.sobra; }
  return null;
}

/* 27/12, o dono: "tá faltando falar a R$19,90 o valor do lucro no Flex a R$19,90" e "pra ficar fácil e mm linguagem … no Flex de R$ a R$... tenta manter o modelinho … a gente tá acostumado a esperar
   2 valores, o menor e o maior". É UM modelo só, em toda proposta, na sugestão dele e no que o botão diz depois: uma linha por preço (o de hoje e o novo), e em cada uma o frete, o lucro e o Flex.
   (O "a partir de R$ -0,10" que ele não entendeu era um valor só: aqui vão sempre os dois, da entrega perto à distante.) */
const noFlex = (f) => (!f ? '' : ' No Flex, ' + (f.ate == null || f.ate === f.de ? R(f.de) : 'de ' + R(f.de) + ' a ' + R(f.ate)) + '.');
/* o Flex de uma conta: a de hoje (a linha da aba Margem) ou a do preço novo. O que só entrega pelo Flex já é a conta dele */
const doFlex = (x) => (x.logistica === 'Flex' ? '' : x.flex && x.flex.ok !== false ? noFlex(x.flex) : x.flex || x.flex_sem_conta ? ' No Flex, ainda não dá pra saber.' : '');
/** Uma linha: "Hoje, a R$ 19,90: frete de R$ 6,85, lucro de R$ 3,78 (19%). No Flex, de R$ -0,83 a R$ 0,97." */
const linhaDoPreco = (inicio, preco, x, mais) => inicio + ' ' + R(preco) + ': ' + (x.partes && x.partes.frete != null ? 'frete de ' + R(x.partes.frete) + ', ' : '') + 'lucro de ' + R(x.sobra) + ' (' + P(x.sobra_pct) + ')' + (mais || '') + '.' + doFlex(x);
const listaE = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]);
/** "No mínimo do ML, levando 2 a R$ 87,62 cada: lucro de R$ 35,45 (20,2%). No Flex, R$ 45,60." O lucro é o do pedido inteiro. x: a linha da aba Margem; f: uma faixa dela (lib/ml-anuncios-margem › faixasDeAtacado).
    A faixa que só cai abaixo da mínima numa quantidade maior diz qual */
function linhaDoAtacado(inicio, x, f, min) {
  const lucro = (r) => 'lucro de ' + R(r.sobra) + (r.sobra_ate == null || r.sobra_ate === r.sobra ? ' (' + P(r.sobra_pct) + ')' : ' a ' + R(r.sobra_ate)), onde = x.logistica === 'Full' ? 'no Full' : 'na Coleta', e = f.envio || null, q = f.flex || null, naoSei = 'ainda não dá pra saber';
  return inicio + ', levando ' + f.min + ' a ' + R(f.preco) + ' cada: ' + (e ? (!e.falta ? lucro(e) : e.pior ? 'lucro de pelo menos ' + R(e.pior.sobra) : onde + ', ' + naoSei) : q && !q.falta ? lucro(q) : naoSei) + '.' + (e && q ? (q.falta ? ' No Flex, ' + naoSei + '.' : noFlex({ de: q.sobra, ate: q.sobra_ate })) : '')
    + (f.passa_em > f.min ? ' Levando ' + f.passa_em + ', fica abaixo de ' + P(min) + '.' : '');
}
const frases = (...l) => l.map((t) => String(t || '').trim()).filter(Boolean).join(' '), emLinhas = (...l) => l.filter(Boolean).join('\n');   /* a quebra é da tela também: `.diz` respeita */
/* logo abaixo de um degrau do frete, até 15% mais barato: o preço que mais sobra, se sobra mais que hoje. No Flex, a perda não pode ser maior que o ganho. → { preco, conta, desliga } | null */
function abaixoDoDegrau(c, conta) {
  let melhor = null;
  for (const p of DEGRAUS) {
    if (!(p < c.preco) || p < c.preco * (1 - QUEDA_MAX)) continue; const desliga = c.preco >= RAPIDO && p < RAPIDO, n = conta(p, { sem_rapido: desliga }); if (!n.ok || n.variacoes > 1 || !(n.sobra > c.sobra)) continue;
    const f = c.logistica !== 'Flex' && c.flex && c.flex.ok ? c.flex : null; if (f && (!n.flex || f.de - n.flex.de > n.sobra - c.sobra)) continue;
    if (!melhor || n.sobra > melhor.conta.sobra) melhor = { preco: p, conta: n, desliga };
  }
  return melhor;
}

/* o empate. Os lucros vêm em pares { antes, depois } (na Coleta/Full e, quando se sabem os dois, no Flex): vale o par mais apertado.
   podeCair: de cada 100 vendas, quantas dá pra perder (o par que hoje já não dá lucro não aperta: perder essa venda não custa nada) · precisaCrescer: quantas a mais. null = não há essa conta (não dá lucro num dos lados, ou o lucro não muda) */
function podeCair(pares) { const l = pares.filter((x) => x.antes > 0); if (!l.length || pares.some((x) => !(x.depois > x.antes))) return null; const n = Math.min(...l.map((x) => Math.floor((1 - x.antes / x.depois) * 100 + 1e-9))); return n >= 1 ? n : null; }
function precisaCrescer(pares) { if (!pares.length || pares.some((x) => !(x.depois > 0 && x.antes > x.depois))) return null; return Math.max(...pares.map((x) => Math.ceil((x.antes / x.depois - 1) * 100 - 1e-9))); }
/* com variações, a conta traz só a que sobra menos, e o empate mais apertado é o de outra (Codex #2143: 88% numa, 30% na outra): sem os pares de todas, não se diz.
   Também não quando o Flex só se sabe no preço novo */
function pares(hoje, conta) {
  if (conta.variacoes > 1 || (hoje.logistica !== 'Flex' && conta.flex && !(hoje.flex && hoje.flex.ok))) return [];
  const l = [{ antes: hoje.sobra, depois: conta.sobra }], a = hoje.logistica !== 'Flex' && hoje.flex && hoje.flex.ok ? hoje.flex : null, d = conta.flex;
  if (a && d) { l.push({ antes: a.de, depois: d.de }); l.push({ antes: a.ate == null ? a.de : a.ate, depois: d.ate == null ? d.de : d.ate }); }
  return l;
}

/** Só pensa, sem gravar. o: { empresa, CACHE_DIR, readJson, agora?, env? } → { dia, feito_em, analisados, piso_pct, avisos, propostas } */
function pensar(o) {
  const PM = require('./ml-promocoes-margem'), MARGEM = require('./ml-anuncios-margem'), PORANUNCIO = require('./ads-por-anuncio'), PERFIL = require('./ml-perfil-anuncio');
  const agora = o.agora == null ? Date.now() : o.agora, hoje = diaSP(agora), ctx = Object.assign({}, o, { agora }), B = PM.preparar(ctx), avisos = [], saida = { dia: hoje, feito_em: new Date(agora).toISOString(), analisados: 0, piso_pct: B.piso_pct, avisos, propostas: [], conferir: [] };   /* conferir: [{ anuncio, para }], os preços de promoção marcada, pra a leitura perguntar a tarifa */
  const velha = (dia) => !DIA.test(String(dia)) || dia < mais(hoje, -FOTO_VELHA_DIAS);
  if (!B.foto || velha(B.foto.dia)) { avisos.push(B.foto ? 'A leitura dos anúncios é do dia ' + br(B.foto.dia) + ': sem uma de hoje ou de ontem, não proponho nada.' : 'Os anúncios ainda não foram lidos (aba Margem).'); return saida; }
  const piso = B.piso_pct, minimaRs = B.piso_rs > 0 ? B.piso_rs : null; if (piso == null) avisos.push('Falta a margem mínima (aba Margem): sem ela só dá pra olhar o Ads.');   /* (0% é uma mínima: não pode dar prejuízo) */
  const pagaCom = (sobra, pct) => pct >= piso && !(minimaRs != null && sobra < minimaRs), paga = (c) => c.ok && pagaCom(c.sobra, c.sobra_pct), MINIMA = 'abaixo da mínima de ' + P(piso || 0) + (minimaRs != null ? ' ou ' + R(minimaRs) : '');
  const naoLida = (conta) => (conta.tarifa_lida ? '' : ' A tarifa neste preço ainda não foi conferida no Mercado Livre: entra na próxima leitura.');
  const seCair = (c, conta) => { const n = podeCair(pares(c, conta)); return 'Mais caro pode vender menos: ' + (n ? 'vendendo até ' + n + '% menos, o lucro total não cai' + (conta.flex_sem_conta ? ' (fora do Flex)' : '') : 'quanto, não dá pra saber antes') + '.'; };
  const linhas = MARGEM.montar({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, agora, piso_pct: B.piso_pct, piso_rs: B.piso_rs }).linhas, porAnuncio = new Map();
  for (const x of linhas) { const l = porAnuncio.get(x.anuncio) || []; l.push(x); porAnuncio.set(x.anuncio, l); }
  saida.analisados = porAnuncio.size;
  const perfis = PERFIL.perfis({ CACHE_DIR: o.CACHE_DIR, foto: B.foto, hoje, agora }), querAds = []; let protegidos = 0;
  const achadas = new Map(), poe = (id, tipo, p) => { const l = porAnuncio.get(id); if (!l) return; const a = l[0], f = achadas.get(id) || []; f.push(Object.assign({ chave: [tipo, id, p.promo || ''].join('|'), tipo, anuncio: id, titulo: a.titulo || null, foto: a.foto || null, sku: a.sku || null, tipo_anuncio: a.tipo || null, estoque: a.estoque == null ? null : a.estoque, de: a.preco, para: null, promo: null, perfil: perfis.has(id) ? { id: perfis.get(id).id, diz: perfis.get(id).diz } : null }, p)); achadas.set(id, f); };

  /* ── promoções: onde cada anúncio está e pode entrar ── */
  /* 27/12, o dono: "se 1 anúncio tá participando de alguma promoção campanha, e eu tento subir o preço dele, acaba não me deixando … a gente sai da campanha, altera o valor, e depois tenta ver se a
     campanha ainda deixa a gente entrar … pq mtas vezes acaba não deixando". `todas` leva também a de quantidade e o cupom, que não têm preço de oferta */
  const todas = new Map(), onde = new Map(), dentro = new Map(), convites = new Map(), SAI = require('./ml-promocoes-envio').TIPOS;   /* onde: anúncio → [{ promo, nome, vai (só entrada marcada), da (dá pra sair por aqui) }] */
  const ultimaP = ultimaFoto(path.join(o.CACHE_DIR, PROMO.PASTA));
  if (!ultimaP || velha(ultimaP.dia)) avisos.push(ultimaP ? 'A leitura das promoções é do dia ' + br(ultimaP.dia) + ': não olhei as promoções.' : 'As promoções ainda não foram lidas.');
  else for (const p of ultimaP.foto.promocoes || []) {
    if (!p) continue; const acaba = typeof p.finish_date === 'string' && isFinite(Date.parse(p.finish_date)) ? diaSP(Date.parse(p.finish_date)) : null;
    if (!(acaba && acaba < hoje)) for (const x of PROMO.umPorAnuncio(p.anuncios)) if (x && ['started', 'pending'].includes(x.status)) { const n = p.name || require('./agentes-painel').TIPOS[p.type] || p.type, l = todas.get(x.id) || []; if (!l.includes(n)) l.push(n); todas.set(x.id, l); onde.set(x.id, (onde.get(x.id) || []).concat({ promo: p.id, nome: n, vai: x.status === 'pending', da: SAI.includes(p.type) })); }
    if (SEM_PRECO.includes(p.type)) continue;
    const L = PM.listar(Object.assign({ promo: p.id }, ctx)); if (!L || (L.promocao.ate && L.promocao.ate < hoje)) continue;
    const nome = L.promocao.nome || require('./agentes-painel').TIPOS[p.type] || p.type;
    for (const x of L.itens) { const m = x.situacao === 'dentro' || x.situacao === 'vai' ? dentro : x.situacao === 'pode' ? convites : null; if (!m) continue; const l = m.get(x.anuncio) || []; l.push(Object.assign({ promo: p.id, nome, ate: L.promocao.ate, quando: L.promocao.quando }, x)); m.set(x.anuncio, l); }
  }
  const semPromo = !ultimaP || velha(ultimaP.dia);
  /* o que tem que acontecer antes de mudar o preço */
  const travaPromo = (id) => { const l = todas.get(id) || [], q = onde.get(id) || [], sai = q.every((x) => x.da); return l.length ? ' Ele está em promoção (' + l.map((n) => '"' + n + '"').join(', ') + '): ' + (!sai ? 'pra mudar o preço, saia dela antes.' : q.every((x) => x.vai) ? 'o botão tira ele dela e em seguida muda o preço.' : 'o botão tira ele dela, e o preço volta pro cheio. Depois, Ler agora e Simular agora dizem o preço novo.') + ' O Mercado Livre pode não deixar entrar de novo com o preço novo.' : semPromo ? ' Não sei se ele está em alguma promoção: se estiver, o Mercado Livre não deixa mudar o preço.' : ''; };

  const ajudaBoa = (x) => !!x.ml_paga && Math.round(x.ml_paga.rs * 100) >= Math.round(x.ml_paga.desconto * 100 * PARTE_MINIMA_DO_ML);
  const seCrescer = (c, conta, parado) => { const n = parado ? null : precisaCrescer(pares(c, conta)); return n ? 'Pra dar o mesmo lucro total, precisa vender ' + n + '% mais.' : ''; };
  const entrar = (id, c, x, porque, naHoje, naOferta, fim) => poe(id, 'entrar_promo', { promo: x.promo, para: x.preco, nivel: 'oportunidade', fazer: 'Entrar na promoção "' + x.nome + '" a ' + R(x.preco),
    motivo: emLinhas(porque, linhaDoPreco('Hoje, a', c.preco, c, naHoje), linhaDoPreco('Na oferta, a', x.preco, x.conta, naOferta), frases(fim, x.quando)) });
  const flexPaga = (x) => !x.conta.flex || pagaCom(x.conta.flex.de, x.conta.flex.de / x.preco * 100);
  const semPerda = (x) => x.preco > 0 && x.conta.ok && x.conta.sobra > 0 && !x.conta.flex_sem_conta && (!x.conta.flex || x.conta.flex.de >= 0), melhorOferta = (a, b) => b.conta.sobra - a.conta.sobra || (b.ml_paga ? b.ml_paga.rs : 0) - (a.ml_paga ? a.ml_paga.rs : 0) || (a.promo < b.promo ? -1 : 1);
  let semConta = 0; const ABAIXO = ', ' + MINIMA;
  for (const [id, linhasDele] of piso != null ? porAnuncio : []) {
    /* a linha que decide: com variações, a que sobra menos (a conta da oferta faz o mesmo) */
    /* o que só entrega pelo Flex: a conta dele é a do Flex */
    const l = linhasDele.map((x) => (x.logistica === 'Flex' && x.flex && x.flex.ok ? Object.assign({}, x, { ok: true, sobra: x.flex.de, sobra_pct: x.flex.de_pct }) : x));
    if (l.some((x) => !x.ok)) { semConta++; continue; } const c = l.slice().sort((a, b) => a.sobra_pct - b.sobra_pct)[0];
    const abaixo = !paga(c), ativa = (dentro.get(id) || []).find((x) => x.situacao === 'dentro' && x.preco === c.preco);
    const b = c.preco_cheio == null && !todas.has(id) ? abaixoDoDegrau(c, (p, opc) => B.conta(id, p, null, opc)) : null;
    const subir = abaixo ? precoQuePaga(c.preco, paga, (p) => B.conta(id, p), c.sobra) : null;
    /* o novo e o que quase ninguém vê: subir o preço (ou sair da promoção) não é a tática. Só se a venda dá prejuízo em alguma entrega (Codex #2182) */
    const perfil = perfis.get(id) || null, naPior = PORANUNCIO.sobraDe(linhasDele).de, aparecer = !!perfil && ['novo', 'escondido'].includes(perfil.id) && c.sobra > 0 && !(naPior <= 0), livre = !semPromo && !(dentro.get(id) || []).length;
    if (b && (!abaixo || aparecer || paga(b.conta) || !subir || !(subir.conta.sobra > b.conta.sobra))) {
      poe(id, 'baixar_preco', { para: b.preco, fazer: 'Baixar o preço de ' + R(c.preco) + ' pra ' + R(b.preco), nivel: abaixo ? (c.sobra < 0 ? 'ruim' : 'atencao') : 'oportunidade',
        motivo: emLinhas(linhaDoPreco('Hoje, a', c.preco, c, abaixo ? ABAIXO : ''), linhaDoPreco('A', b.preco, b.conta, paga(b.conta) ? '' : abaixo ? ', ainda abaixo' : ABAIXO),
          frases(b.desliga ? 'Abaixo de R$ 79 o frete grátis rápido é opcional: ele tem que ficar desligado no anúncio, senão o frete não cai.' : '', travaPromo(id), naoLida(b.conta))) });
    } else if (aparecer) {
      if (abaixo) protegidos++;
      const chamou = livre ? convites.get(id) || [] : [], hojeDa = abaixo ? ABAIXO : '';
      /* no lançamento, a promoção de preço livre entra pelo MAIOR preço que o ML aceita: o menor desconto que já dá a vitrine */
      const lancar = perfil.id === 'novo' ? chamou.map((x) => (x.livre && x.max > 0 ? Object.assign({}, x, { preco: x.max, conta: B.conta(id, x.max) }) : x)).filter((x) => x.preco < c.preco && semPerda(x)).sort(melhorOferta)[0] : null;
      if (lancar) { entrar(id, c, lancar, 'A promoção é pra ele ser visto e começar a vender.', hojeDa, paga(lancar.conta) ? '' : ABAIXO + ', só enquanto é novo'); continue; }
      const boas = chamou.filter((x) => x.preco < c.preco && semPerda(x) && paga(x.conta) && flexPaga(x)).sort(melhorOferta), ajuda = boas.find(ajudaBoa), x = ajuda || boas[0];
      const vaiPraPromo = x ? () => entrar(id, c, x, ajuda ? 'O Mercado Livre paga ' + R(x.ml_paga.rs) + ' dos ' + R(x.ml_paga.desconto) + ' do desconto (fora da conta abaixo).' : 'A promoção é pra ele aparecer.', hojeDa) : null;
      if (ajuda) vaiPraPromo(); else querAds.push({ id, sobra: naPior, abaixo, c, vaiPraPromo });
    } else if (abaixo) {
      const cheio = ativa && c.preco_cheio > c.preco ? B.conta(id, c.preco_cheio) : null;
      if (cheio && paga(cheio)) { poe(id, 'sair_promo', { promo: ativa.promo, para: c.preco_cheio, fazer: 'Sair da promoção "' + ativa.nome + '"', motivo: emLinhas(linhaDoPreco('Hoje, na oferta, a', c.preco, c, ABAIXO), linhaDoPreco('Fora dela, a', c.preco_cheio, cheio), seCair(c, cheio)), nivel: c.sobra < 0 ? 'ruim' : 'atencao' }); }
      else {
        const novo = subir;
        poe(id, 'subir_preco', { para: novo ? novo.preco : null, ...(onde.has(id) ? { sai_de: onde.get(id) } : {}), fazer: novo ? (todas.has(id) ? 'Sair da promoção e subir o preço de ' : 'Subir o preço de ') + R(c.preco) + ' pra ' + R(novo.preco) : 'Rever o preço ou o custo', nivel: c.sobra < 0 ? 'ruim' : 'atencao',
          motivo: emLinhas(linhaDoPreco('Hoje, a', c.preco, c, ABAIXO), novo ? linhaDoPreco('A', novo.preco, novo.conta) : '',
            novo ? frases(c.preco < RAPIDO && novo.preco >= RAPIDO ? 'Passa dos R$ 79: o frete grátis rápido vira obrigatório, por sua conta.' : '', seCair(c, novo.conta), naoLida(novo.conta), travaPromo(id))
            : frases('Não achei um preço que pague a mínima' + (c.preco < 79 && c.preco * TETO_AUMENTO >= 79 ? ' abaixo de R$ 79; dali pra cima o frete e a tarifa são outros e esta conta não sabe' : ', mesmo subindo 50%') + '.', travaPromo(id))) });
      }
    } else if (livre) {
      const un = l.length === 1 ? c.estoque : null, v = c.ultima_venda, dias = v ? Math.round((Date.parse(hoje) - Date.parse(v)) / 864e5) : null, parado = un > 0 && ((v !== undefined && (v === null || dias >= PARADO_DIAS)) || (!!perfil && perfil.id === 'nao_vende'));
      const boas = (convites.get(id) || []).filter((x) => x.preco > 0 && x.preco < c.preco && paga(x.conta) && !x.conta.flex_sem_conta && flexPaga(x) && (ajudaBoa(x) || parado))
        .sort((a, b) => b.conta.sobra - a.conta.sobra || (b.ml_paga ? b.ml_paga.rs : 0) - (a.ml_paga ? a.ml_paga.rs : 0) || (a.promo < b.promo ? -1 : 1)), x = boas[0];
      if (x) entrar(id, c, x, [x.ml_paga ? 'O Mercado Livre paga ' + R(x.ml_paga.rs) + ' dos ' + R(x.ml_paga.desconto) + ' do desconto (fora da conta abaixo)' : '', parado ? (perfil && perfil.id === 'nao_vende' ? 'tem visita e não vendeu' : v === null ? 'não vende no ML há mais de ' + ANUNCIOS.DIAS_DE_VENDA + ' dias' : 'não vende no ML há ' + dias + ' dias') + ', com ' + un + ' em estoque' : ''].filter(Boolean).join(', e ').replace(/^./, (q) => q.toUpperCase())
        + '.', '', '', seCrescer(c, x.conta, parado));
    }
  }

  /* ── a entrada marcada que não paga ── 28/12: o K5G entrou no "Anittaço" (começa em 05/01) a R$ 17,30 com o custo de 1 gancho; o custo certo, o dos 5, chegou depois, e a venda ia dar prejuízo no
     Flex sem ninguém avisar. A promoção que ainda não começou é a hora de sair. O anúncio novo pode ficar abaixo da mínima (é a tática dele), no prejuízo não */
  for (const [id, l] of piso != null ? dentro : []) for (const x of l) {
    if (x.situacao === 'vai' && x.preco > 0) saida.conferir.push({ anuncio: id, para: x.preco });   /* todas, e não só as que já viraram proposta: sem a tarifa, o prejuízo no Flex não aparece (Codex #2351) */
    if (x.situacao !== 'vai' || !x.conta.ok || !porAnuncio.has(id)) continue; const f = x.conta.flex, naBase = x.conta.sobra <= 0, noF = !!f && f.de < 0, perde = naBase || noF, novo = perfis.has(id) && perfis.get(id).id === 'novo';
    if (!perde && (paga(x.conta) || (novo && semPerda(x)))) continue;
    const naPromo = linhaDoPreco('Na promoção "' + x.nome + '", a', x.preco, x.conta, paga(x.conta) ? '' : ABAIXO), fim = frases(perde ? 'Cada venda' + (naBase ? '' : ' no Flex') + ' vai dar prejuízo.' : '', x.quando);
    /* a de subir o preço já sai dela: é uma proposta só, e diz também o que a promoção faria. Sem preço pra pôr, ou com outra promoção que não se tira por aqui, ela não tem botão: aí a de sair fica (Codex #2351) */
    const ja = (achadas.get(id) || []).find((p) => p.para > 0 && (p.sai_de || []).some((s) => s.promo === x.promo) && p.sai_de.every((s) => s.da)); if (ja) { ja.motivo = emLinhas(ja.motivo, naPromo, fim); if (perde) ja.nivel = 'ruim'; continue; }
    const c = porAnuncio.get(id).slice().sort((a, b) => a.sobra_pct - b.sobra_pct)[0];
    poe(id, 'sair_promo', { promo: x.promo, nivel: perde ? 'ruim' : 'atencao', fazer: 'Sair da promoção "' + x.nome + '" antes que ela comece',
      motivo: emLinhas(c.ok ? linhaDoPreco('Hoje, a', c.preco, c) : '', naPromo, fim) });
  }

  if (semConta) avisos.push(semConta + (semConta === 1 ? ' anúncio está sem conta' : ' anúncios estão sem conta') + ' (na aba Margem, a faixa "Sem conta" diz o que falta): não olhei o preço nem as promoções ' + (semConta === 1 ? 'dele' : 'deles') + '.');

  if (protegidos) avisos.push(protegidos + (protegidos === 1 ? ' anúncio está abaixo da mínima, mas é novo ou quase ninguém vê: não proponho subir o preço dele agora.' : ' anúncios estão abaixo da mínima, mas são novos ou quase ninguém vê: não proponho subir o preço deles agora.'));

  /* ── Ads: a régua da aba Ads, nos últimos 30 dias fechados; quem parou de gastar já foi tirado ── */
  let escolha = null; const ate = mais(hoje, -2), ads = PORANUNCIO.montar({ CACHE_DIR: o.CACHE_DIR, de: mais(ate, 1 - ADS_DIAS), ate, linhas, agora });
  if (ads.dias < ADS_MINIMO || !(ads.ultimo >= mais(hoje, -4))) avisos.push('O Ads tem só ' + ads.dias + ' de ' + ADS_DIAS + ' dias lidos' + (ads.ultimo ? ' (o último, ' + br(ads.ultimo) + ')' : '') + ': não olhei o Ads.');
  else {
    const k = (a) => a.anuncios.map((q) => q.anuncio).join(','), recentes = PORANUNCIO.montar({ CACHE_DIR: o.CACHE_DIR, de: mais(ads.ultimo, -2), ate: ads.ultimo, linhas, agora }).lista, gastando = new Set(recentes.map(k));
    /* `grupos` do mapa é o histórico (os dias já lidos são deles); se ele está no Ads HOJE quem diz é `atuais`, da última pergunta, ou o gasto dos últimos dias. O que o mapa ainda não perguntou não
       entra: pode já estar. E quem gastou nestes 30 dias sem se pagar não volta */
    const M = PORANUNCIO.mapa(o.CACHE_DIR), deles = (l) => new Set(l.flatMap((a) => a.anuncios.map((q) => q.anuncio))), agoraGasta = deles(recentes), naoPagou = deles(ads.lista.filter((a) => a.situacao.nivel === 'ruim'));
    if (querAds.length) escolha = PERFIL.escolherAds({ candidatos: querAds.filter((x) => M[x.id] && !naoPagou.has(x.id)), anuncios: B.foto.anuncios, perfis, lista: ads.lista, noAds: (id) => agoraGasta.has(id) || !!(M[id] && (M[id].atuais || M[id].grupos || []).length) });
    for (const a of ads.lista) {
      if (a.situacao.nivel !== 'ruim' || !gastando.has(k(a))) continue; const dono = a.anuncios.find((q) => porAnuncio.has(q.anuncio)); if (!dono) continue;
      poe(dono.anuncio, 'tirar_ads', { nivel: 'ruim', fazer: 'Tirar do Ads' + (a.anuncios.length > 1 ? ' (o grupo dele tem ' + a.anuncios.length + ' anúncios)' : ''), motivo: 'Em ' + ads.dias + ' dias gastou ' + R(a.gasto) + (a.unidades > 0 ? ' e vendeu ' + a.unidades + (a.unidades === 1 ? ' unidade' : ' unidades') + ' pelo Ads: o lucro delas não paga o anúncio, ' + (a.depois_de === a.depois_ate ? 'faltam ' + R(-a.depois_ate) : 'faltam de ' + R(-a.depois_ate) + ' a ' + R(-a.depois_de)) + '.' : ' e não vendeu nada pelo Ads.') });
    }
  }
  for (const x of querAds) {
    const e = escolha && escolha.escolhidos.find((q) => q.id === x.id); if (!e) { if (x.vaiPraPromo) x.vaiPraPromo(); continue; }
    poe(x.id, 'por_ads', { nivel: 'oportunidade', fazer: 'Pôr no Ads, pra ser visto', motivo: 'Nos seus anúncios ' + (e.onde === 'categoria' ? 'desta categoria' : 'da conta toda (nesta categoria ainda há poucos cliques)') + ', em ' + ads.dias + ' dias de Ads, o clique custou ' + R(e.clique) + ' e saiu 1 venda a cada ' + (e.por_venda === 1 ? 'clique' : e.por_venda + ' cliques') + '. Aqui sobram ' + R(x.sobra) + ' por venda' + (x.sobra < x.c.sobra ? ', no pior caso da entrega' : '') + ': o Ads se paga se vender 1 a cada ' + e.aguenta + ' cliques ou menos.'
      + (x.abaixo ? ' A margem de hoje (' + P(x.c.sobra_pct) + ') está ' + MINIMA + ': o preço se revê depois que ele for visto.' : '') + ' Comece com verba pequena: este anúncio pode vender menos que os outros.' });
  }
  if (escolha && escolha.esperam) avisos.push('Mais ' + escolha.esperam + (escolha.esperam === 1 ? ' anúncio que quase ninguém vê espera' : ' anúncios que quase ninguém vê esperam') + ' a vez no Ads: são ' + PERFIL.ADS_POR_VEZ + ' por rodada, pra dar pra medir.');
  if (escolha && escolha.ja_no_ads) avisos.push(escolha.ja_no_ads + (escolha.ja_no_ads === 1 ? ' anúncio já está' : ' anúncios já estão') + ' no Ads e mesmo assim quase ninguém vê: confira a campanha no Mercado Livre.');
  /* ── o atacado: a regra é de lib/ml-atacado-regra; aqui só se escreve ── */
  const REGRA = require('./ml-atacado-regra'), minA = REGRA.minima(o.CACHE_DIR); let naoLidos = 0, semTarifa = 0;
  if (minA == null) avisos.push('Não consegui ler a margem mínima do atacado (aba Margem): não olhei o atacado.');
  else for (const [id, l] of porAnuncio) {
    const q0 = l[0].plano_atacado; if (!q0) continue; if (q0.modo === 'nao_sei') { if (q0.falta === 'preco') semTarifa++; else naoLidos++; continue; }
    /* com variações, quem conta é a que sobra menos em cada faixa */
    const pior = (campo) => (f0) => l.map((x) => ({ x, f: (campo === 'hoje' ? x.atacado : x.plano_atacado.faixas).find((f) => f.min === f0.min) })).filter((y) => y.f).sort((m, n) => (m.f.margem == null) - (n.f.margem == null) || m.f.margem - n.f.margem)[0];
    const c = l[0], tem = c.atacado.length > 0, ruins = c.atacado.map(pior('hoje')).filter((y) => y.f.passa === 'nao'), ficam = q0.faixas.map(pior('plano')), perde = l.some((x) => x.atacado.some((f) => f.prejuizo)), barato = q0.porque === 'barato', un = (n) => listaE(n) + (n.length === 1 && n[0] === 1 ? ' unidade' : ' unidades');
    const FAZER = { minimo: tem ? 'Trocar o atacado pelo que compensa' : 'Preencher o atacado que compensa', fica: 'Deixar no atacado só o que compensa', tira: 'Tirar o atacado' }, EM = { minimo: 'No mínimo do ML', fica: 'Fica' };
    saida.propostas.push({ chave: ['atacado', id, REGRA.codigo(q0)].join('|'), tipo: 'atacado', anuncio: id, titulo: c.titulo || null, foto: c.foto || null, sku: c.sku || null, tipo_anuncio: c.tipo || null, estoque: c.estoque == null ? null : c.estoque, de: c.preco, para: null, promo: null, perfil: null, depois: [],
      plano: REGRA.codigo(q0), nivel: perde ? 'ruim' : tem && !barato ? 'atencao' : 'oportunidade', fazer: barato ? 'Trocar o atacado pelo recomendado: o de hoje está barato demais' : FAZER[q0.modo],
      motivo: emLinhas(...(barato ? ['O desconto dele é bem maior do que o Mercado Livre pede.', ...c.atacado.map(pior('hoje')).map((y) => linhaDoAtacado('Hoje', y.x, y.f, minA))] : []), barato ? '' : ruins.length ? linhaDoAtacado('Hoje', ruins[0].x, ruins[0].f, minA) : 'Ele está sem preço de atacado, e ter um ajuda o anúncio a aparecer.', ...ficam.map((y) => linhaDoAtacado(EM[q0.modo], y.x, y.f, minA)),
        barato ? 'Mais caro pode vender menos em quantidade. Se o desconto é de propósito, clique em Não quero.' : q0.modo === 'tira' ? 'Nenhuma quantidade dá ' + P(minA) + ' de margem em todas as entregas: ele fica sem atacado.' : q0.fora.length ? 'Fica de fora: ' + un(q0.fora) + ', abaixo de ' + P(minA) + ' em alguma entrega.' : '') });
  }
  if (semTarifa) avisos.push(semTarifa + (semTarifa === 1 ? ' anúncio está' : ' anúncios estão') + ' com o atacado abaixo da mínima, e não deu pra fechar a conta do que ficaria: mude pelo Mercado Livre.');
  if (naoLidos) avisos.push(naoLidos + (naoLidos === 1 ? ' anúncio está' : ' anúncios estão') + ' com o atacado abaixo da mínima, e eu ainda não li o que o Mercado Livre recomenda pra ' + (naoLidos === 1 ? 'ele' : 'eles') + ': clique em Ler agora, na aba Margem.');
  const NOME = { por_ads: 'pôr no Ads', sair_promo: 'sair da promoção', baixar_preco: 'baixar o preço', subir_preco: 'rever o preço', tirar_ads: 'tirar do Ads', entrar_promo: 'entrar numa promoção' }, peso = { ruim: 0, atencao: 1, oportunidade: 2 };
  for (const f of achadas.values()) { f.sort((a, b) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo)); saida.propostas.push(Object.assign(f[0], { depois: f.slice(1).map((q) => NOME[q.tipo]) })); }
  saida.propostas.sort((a, b) => peso[a.nivel] - peso[b.nivel] || TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo) || (a.anuncio < b.anuncio ? -1 : 1));
  return saida;
}

function ultimaFoto(dir) {
  let l = []; try { l = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse(); } catch (e) { l = []; }
  for (const f of l) { const x = lerJson(path.join(dir, f)); if (x) return { dia: f.slice(0, 10), foto: x }; }
  return null;
}

/** Pensa e guarda (a última do dia vence) → o que guardou. Lança se não conseguiu. */
function rodar(o) {
  if (!autorizada(o.empresa)) throw new Error('a simulação não está liberada pra esta empresa');
  const s = pensar(o), dir = dirDe(o.CACHE_DIR); delete s.conferir; gravar(path.join(dir, s.dia + '.json'), s);
  const corte = mais(s.dia, -RETENCAO_DIAS); for (const f of fs.readdirSync(dir)) if (/^\d{4}-\d{2}-\d{2}\.json$/.test(f) && f.slice(0, 10) < corte) fs.unlinkSync(path.join(dir, f));
  return s;
}

/** O que sobra no que ELE sugere. o: { empresa, CACHE_DIR, readJson, agora?, anuncio, valor: '279' | '279.90' | '15%' } → { preco, pct, ok, sobra, sobra_pct, abaixo, diz }. Lança 400 quando não dá pra entender ou achar */
function contaDaSugestao(o) {
  const nao = (m) => { throw Object.assign(new Error(m), { status: 400 }); }, m = /^(\d{1,6}(?:\.\d{1,2})?)(%?)$/.exec(String(o.valor || '')), n = m ? Number(m[1]) : 0;
  if (!(n > 0)) nao('escreva um preço (279,90) ou uma margem (15)'); const pct = m[2] ? n : null; if (pct != null && pct >= 100) nao('a margem tem que ser menor que 100%');
  const B0 = require('./ml-promocoes-margem').preparar(o), a = B0.porId.get(o.anuncio), desliga = (p) => !!a && a.preco >= RAPIDO && p < RAPIDO, B = { conta: (id, p) => B0.conta(id, p, null, { sem_rapido: desliga(p) }) }; let preco = pct == null ? n : null, c = null;
  if (pct != null) {
    if (!a || !(a.preco > 0)) nao('não sei o preço de hoje deste anúncio: escreva um preço');
    for (let p = Math.max(0.9, Math.floor(a.preco / TETO_AUMENTO) + 0.9); p <= a.preco * TETO_AUMENTO; p = cent(p + 1)) { const x = B.conta(o.anuncio, p); if (x.ok && x.sobra_pct >= pct) { preco = p; c = x; break; } }
    if (preco == null) nao('não achei um preço que dê ' + P(pct) + ' perto do de hoje: escreva o preço');
  } else c = B.conta(o.anuncio, preco);
  const abaixo = c.ok && c.situacao !== 'ok';
  return { preco, pct, ok: c.ok, sobra: c.ok ? c.sobra : null, sobra_pct: c.ok ? c.sobra_pct : null, abaixo, diz: c.ok ? linhaDoPreco('A', preco, c, c.situacao === 'prejuizo' ? ': dá prejuízo' : abaixo ? ', abaixo da sua mínima' : '') + (desliga(preco) ? ' O frete é com o grátis rápido desligado.' : '') + (c.variacoes > 1 ? ' É a variação que sobra menos.' : '')
    : 'A ' + R(preco) + (', não sei quanto sobra: falta ' + c.falta.join(', ') + '.') };
}
const limpo = (t) => String(t || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 300);

/* as respostas do dono. Arquivo ilegível NÃO é "nenhuma": quem lê recebe null, e gravar por cima é recusado */
function respostas(cache) {
  const arq = path.join(dirDe(cache), RESPOSTAS); if (!fs.existsSync(arq)) return [];
  const j = lerJson(arq); return j && Array.isArray(j.lista) ? j.lista : null;
}
/* a resposta vale pra MESMA proposta (o mesmo preço de hoje e o mesmo proposto) por 30 dias; mudou o preço ou passou o prazo, ele pergunta de novo.
   O "não quero" vale também se o preço proposto só andou um pouco (até PERTO %: a tarifa ou o custo mexem nele de um dia pro outro), com o preço de hoje igual. O dono, 01/01/2027: "Mesmo eu já tendo marcado q não quero
   seguir a proposta. Pq ainda assim fica aparecendo?" */
const perto = (a, b) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= b * PERTO / 100);
function respostaDe(l, p, agora) { for (let i = l.length - 1; i >= 0; i--) { const r = l[i]; if (r.chave === p.chave) return r.resposta && (r.resposta === 'nao' ? perto(p.para, r.para) : r.para === p.para) && r.de === p.de && agora - Date.parse(r.em) < VALE_DIAS * 864e5 ? r : null; } return null; }

/** Pra tela. o: { empresa, CACHE_DIR, agora? } → { autorizada, dia, feito_em, analisados, avisos, propostas (com `resposta`), esperando, placar: { sim, nao, outro } | null } */
function paraTela(o) {
  const agora = o.agora == null ? Date.now() : o.agora, base = { autorizada: autorizada(o.empresa), dia: null, feito_em: null, analisados: 0, avisos: [], propostas: [], esperando: 0, placar: null };
  const u = base.autorizada ? ultimaFoto(dirDe(o.CACHE_DIR)) : null, l = respostas(o.CACHE_DIR); if (!base.autorizada) return base;
  if (l) { const vale = new Map(); for (const r of l) vale.set([r.chave, r.de, r.para].join('|'), r.resposta); const v = [...vale.values()]; base.placar = { sim: v.filter((q) => q === 'sim').length, nao: v.filter((q) => q === 'nao').length, outro: v.filter((q) => q === 'outro').length }; }
  base.muda = require('./ml-preco-envio').autorizada(o.empresa); { const e = Object.assign({}, o, { agora }), preco = require('./ml-preco-envio').mudados(e), at = require('./ml-atacado-envio').mudados(e) || []; base.mudados = preco || at.length ? (preco || []).concat(at).sort((x, y) => Date.parse(y.em) - Date.parse(x.em)) : null; }   /* os preços e os atacados que ele mudou por aqui: é de onde se volta atrás */
  if (!u || !Array.isArray(u.foto.propostas)) return base;
  const propostas = u.foto.propostas.map((p) => { const r = l && respostaDe(l, p, agora); return Object.assign({}, p, { resposta: r ? r.resposta : null, respondida_em: r ? r.em : null, sugestao: (r && r.sugestao) || null }); });
  require('./ml-preco-envio').naTela(propostas, o);   /* o botão Mudar no Mercado Livre, e o que já foi mudado por ele */
  require('./ml-promocoes-proposta').naTela(propostas, o);   /* e o Entrar na promoção */
  require('./ml-atacado-envio').naProposta(propostas, o);   /* e o atacado mínimo */
  return Object.assign(base, { dia: u.dia, feito_em: u.foto.feito_em, analisados: u.foto.analisados, avisos: (u.foto.avisos || []).concat(l ? [] : ['O arquivo das suas respostas não deu pra ler: nada foi apagado, mas as respostas não aparecem.']), propostas, esperando: propostas.filter((p) => !p.resposta).length });
}

/** O dono responde. o: { empresa, CACHE_DIR, chave, de, para (os preços que ele VIU: a proposta refeita noutra aba não herda o clique), resposta: 'sim' | 'nao' | 'outro' (com `valor`, `nota` ou os dois) | '' (desfaz), quem, agora? } → paraTela(o). Lança com `status` quando recusa. */
function responder(o) {
  const nao = (m, status) => { throw Object.assign(new Error(m), { status }); };
  if (!autorizada(o.empresa)) nao('a simulação não está liberada pra esta empresa', 403);
  if (!['sim', 'nao', 'outro', ''].includes(o.resposta)) nao('resposta desconhecida', 400);
  const u = ultimaFoto(dirDe(o.CACHE_DIR)), p = u && Array.isArray(u.foto.propostas) ? u.foto.propostas.find((x) => x.chave === o.chave && x.de === o.de && x.para === o.para) : null; if (!p) nao('esta proposta mudou: atualize a página', 409);
  const l = respostas(o.CACHE_DIR); if (!l) nao('o arquivo das respostas não deu pra ler: não gravei por cima', 500);
  let sugestao = null;
  if (o.resposta === 'outro') {
    const nota = limpo(o.nota); if (!o.valor && !nota) nao('escreva o que você faria', 400);
    if (o.valor && SO_TEXTO.includes(p.tipo)) nao('aqui a sugestão é só o texto', 400); const c = o.valor ? contaDaSugestao(Object.assign({}, o, { anuncio: p.anuncio })) : null;
    if (c && c.preco === p.para) nao('é o mesmo preço da proposta: clique em Concordo', 400); sugestao = Object.assign({}, c, nota ? { nota } : {});
  }
  l.push({ chave: p.chave, para: p.para, resposta: o.resposta, em: new Date(o.agora == null ? Date.now() : o.agora).toISOString(), quem: String(o.quem || '').slice(0, 40), tipo: p.tipo, de: p.de, dia: u.dia, ...(sugestao ? { sugestao } : {}) });
  gravar(path.join(dirDe(o.CACHE_DIR), RESPOSTAS), { lista: l.slice(-MAX_RESPOSTAS) });
  return paraTela(o);
}

module.exports = { noFlex, doFlex, autorizada, pensar, rodar, paraTela, responder, contaDaSugestao, respostas, precoQuePaga, abaixoDoDegrau, podeCair, precisaCrescer, pares, AUTORIZADAS, PASTA, PARADO_DIAS, VALE_DIAS, TIPOS };
