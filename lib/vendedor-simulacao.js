'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/vendedor-simulacao.js — O VENDEDOR PILOTO EM SIMULAÇÃO (27/12/2026; docs/NORTE-INDICADORES-ML.md, passo 10).

   A pergunta feita ao dono: "Posso ligar o Vendedor Piloto em simulação na AMBTotal, só escrevendo propostas no painel, sem mudar preço, promoção nem Ads?" — "Sim".
   Ele olha os anúncios e escreve o que faria e por quê; o dono marca se concorda. NADA vai pro Mercado Livre: esta peça não recebe token nem fetch, só lê as fotos
   que a madrugada guardou e grava as propostas e as respostas na pasta da empresa.

   AS CINCO PROPOSTAS (no máximo uma por anúncio, nesta ordem — a casa muda uma coisa por vez, pra saber o que deu resultado):
     sair_promo    está numa promoção abaixo da margem mínima, e fora dela o preço cheio paga a mínima
     baixar_preco  logo abaixo de um degrau do frete (R$ 79, 100, 120, 150, 200) sobra MAIS que hoje: mais barato pro cliente e melhor pra loja
     subir_preco   o preço de hoje não paga a mínima: o menor preço terminado em ,90 que paga E sobra mais do que qualquer preço menor (a mesma conta da aba Promoções)
     tirar_ads     o Ads dele não se paga (a régua da aba Ads), e ele ainda gastou nos últimos dias lidos
     entrar_promo  a oferta paga a mínima (na Coleta/Full e também no pior caso do Flex) E há motivo: o ML paga pelo menos METADE do desconto, ou o produto está parado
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
const PARADO_DIAS = 15, VALE_DIAS = 30, RETENCAO_DIAS = 396, MAX_RESPOSTAS = 5000, ADS_DIAS = 30, PARTE_MINIMA_DO_ML = 0.5, ADS_MINIMO = 14, FOTO_VELHA_DIAS = 1, TETO_AUMENTO = 1.5;
const SEM_PRECO = ['VOLUME', 'SELLER_COUPON_CAMPAIGN'];   /* desconto por quantidade e cupom: não têm um preço de oferta */
const TIPOS = ['sair_promo', 'baixar_preco', 'subir_preco', 'tirar_ads', 'entrar_promo'];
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

/* 27/12, o dono, lendo "No Flex, a partir de R$ -0,10": "Para entender esse texto" — quem entrega é o motoboy da loja, os dois valores são da entrega perto à distante, e prejuízo se chama prejuízo */
const noFlex = (f) => (!f ? '' : f.ate == null ? ' Se sair pelo Flex (seu motoboy), ' + (f.de < 0 ? 'prejuízo' : 'lucro') + ' de ' + R(Math.abs(f.de)) + '.'
  : ' Se sair pelo Flex (seu motoboy), ' + (f.de >= 0 ? 'lucro de ' + R(f.de) + ' na entrega perto a ' + R(f.ate) + ' na distante' : f.ate < 0 ? 'prejuízo de ' + R(-f.ate) + ' na entrega distante a ' + R(-f.de) + ' na perto' : 'vai de prejuízo de ' + R(-f.de) + ' na entrega perto a lucro de ' + R(f.ate) + ' na distante') + '.');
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
  const PM = require('./ml-promocoes-margem'), MARGEM = require('./ml-anuncios-margem'), PORANUNCIO = require('./ads-por-anuncio');
  const agora = o.agora == null ? Date.now() : o.agora, hoje = diaSP(agora), ctx = Object.assign({}, o, { agora }), B = PM.preparar(ctx), avisos = [], saida = { dia: hoje, feito_em: new Date(agora).toISOString(), analisados: 0, piso_pct: B.piso_pct, avisos, propostas: [] };
  const velha = (dia) => !DIA.test(String(dia)) || dia < mais(hoje, -FOTO_VELHA_DIAS);
  if (!B.foto || velha(B.foto.dia)) { avisos.push(B.foto ? 'A leitura dos anúncios é do dia ' + br(B.foto.dia) + ': sem uma de hoje ou de ontem, não proponho nada.' : 'Os anúncios ainda não foram lidos (aba Margem).'); return saida; }
  const piso = B.piso_pct, minimaRs = B.piso_rs > 0 ? B.piso_rs : null; if (piso == null) avisos.push('Falta a margem mínima (aba Margem): sem ela só dá pra olhar o Ads.');   /* (0% é uma mínima: não pode dar prejuízo) */
  const pagaCom = (sobra, pct) => pct >= piso && !(minimaRs != null && sobra < minimaRs), paga = (c) => c.ok && pagaCom(c.sobra, c.sobra_pct), MINIMA = 'abaixo da mínima de ' + P(piso || 0) + (minimaRs != null ? ' ou ' + R(minimaRs) : '');
  /* no preço novo: com a conta do Flex, ela; sem (abaixo de R$ 79 a tarifa do Flex tem uma parte fixa que só vem do ML), a de hoje, dizendo que falta a nova */
  const flexNoNovo = (c, conta) => { const f = c.logistica !== 'Flex' && c.flex && c.flex.ok ? c.flex : null; return conta.flex ? noFlex(conta.flex) : !conta.flex_sem_conta ? '' : (f ? ' No Flex, hoje, ' + (f.ate == null ? R(f.de) : 'de ' + R(f.de) + ' a ' + R(f.ate) + ' (pela distância)') + '; no preço novo' : ' No Flex') + ' ainda não dá pra saber.'; };
  const freteDe = (x) => (x.partes && x.partes.frete != null ? x.partes.frete : null), naoLida = (conta) => (conta.tarifa_lida ? '' : ' A tarifa neste preço ainda não foi conferida no Mercado Livre: entra na próxima leitura.');
  const fretes = (c, conta) => { const a = freteDe(c), d = freteDe(conta); return d == null ? '' : ' Frete já descontado: ' + (a == null || a === d ? R(d) : R(a) + ' hoje, ' + R(d) + ' no preço novo') + '.'; };
  const faixaFlex = (f) => (f.ate == null ? R(f.de) : 'de ' + R(f.de) + ' a ' + R(f.ate)), flexDosDois = (c, conta) => { const f = c.logistica !== 'Flex' && c.flex && c.flex.ok ? c.flex : null; return f && conta.flex ? ' No Flex, ' + faixaFlex(conta.flex) + ' (hoje, ' + faixaFlex(f) + ').' : ''; };
  const seCair = (c, conta) => { const n = podeCair(pares(c, conta)); return ' Mais caro pode vender menos: ' + (n ? 'vendendo até ' + n + '% menos, o lucro total não cai' + (conta.flex_sem_conta ? ' (fora do Flex)' : '') : 'quanto, não dá pra saber antes') + '.'; };
  const linhas = MARGEM.montar({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, agora, piso_pct: B.piso_pct, piso_rs: B.piso_rs }).linhas, porAnuncio = new Map();
  for (const x of linhas) { const l = porAnuncio.get(x.anuncio) || []; l.push(x); porAnuncio.set(x.anuncio, l); }
  saida.analisados = porAnuncio.size;
  const achadas = new Map(), poe = (id, tipo, p) => { const l = porAnuncio.get(id); if (!l) return; const a = l[0], f = achadas.get(id) || []; f.push(Object.assign({ chave: [tipo, id, p.promo || ''].join('|'), tipo, anuncio: id, titulo: a.titulo || null, foto: a.foto || null, sku: a.sku || null, tipo_anuncio: a.tipo || null, estoque: a.estoque == null ? null : a.estoque, de: a.preco, para: null, promo: null }, p)); achadas.set(id, f); };

  /* ── promoções: onde cada anúncio está e pode entrar ── */
  /* 27/12, o dono: "se 1 anúncio tá participando de alguma promoção campanha, e eu tento subir o preço dele, acaba não me deixando … a gente sai da campanha, altera o valor, e depois tenta ver se a
     campanha ainda deixa a gente entrar … pq mtas vezes acaba não deixando". `todas` leva também a de quantidade e o cupom, que não têm preço de oferta */
  const todas = new Map(), dentro = new Map(), convites = new Map();
  const ultimaP = ultimaFoto(path.join(o.CACHE_DIR, PROMO.PASTA));
  if (!ultimaP || velha(ultimaP.dia)) avisos.push(ultimaP ? 'A leitura das promoções é do dia ' + br(ultimaP.dia) + ': não olhei as promoções.' : 'As promoções ainda não foram lidas.');
  else for (const p of ultimaP.foto.promocoes || []) {
    if (!p) continue; const acaba = typeof p.finish_date === 'string' && isFinite(Date.parse(p.finish_date)) ? diaSP(Date.parse(p.finish_date)) : null;
    if (!(acaba && acaba < hoje)) for (const x of PROMO.umPorAnuncio(p.anuncios)) if (x && ['started', 'pending'].includes(x.status)) { const n = p.name || require('./agentes-painel').TIPOS[p.type] || p.type, l = todas.get(x.id) || []; if (!l.includes(n)) l.push(n); todas.set(x.id, l); }
    if (SEM_PRECO.includes(p.type)) continue;
    const L = PM.listar(Object.assign({ promo: p.id }, ctx)); if (!L || (L.promocao.ate && L.promocao.ate < hoje)) continue;
    const nome = L.promocao.nome || require('./agentes-painel').TIPOS[p.type] || p.type;
    for (const x of L.itens) { const m = x.situacao === 'dentro' || x.situacao === 'vai' ? dentro : x.situacao === 'pode' ? convites : null; if (!m) continue; const l = m.get(x.anuncio) || []; l.push(Object.assign({ promo: p.id, nome, ate: L.promocao.ate }, x)); m.set(x.anuncio, l); }
  }
  const semPromo = !ultimaP || velha(ultimaP.dia);
  /* o que tem que acontecer antes de mudar o preço */
  const travaPromo = (id) => { const l = todas.get(id) || []; return l.length ? ' Ele está em promoção (' + l.map((n) => '"' + n + '"').join(', ') + '): pra mudar o preço, saia dela antes. O Mercado Livre pode não deixar entrar de novo com o preço novo.' : semPromo ? ' Não sei se ele está em alguma promoção: se estiver, o Mercado Livre não deixa mudar o preço.' : ''; };

  const ajudaBoa = (x) => !!x.ml_paga && Math.round(x.ml_paga.rs * 100) >= Math.round(x.ml_paga.desconto * 100 * PARTE_MINIMA_DO_ML);
  const seCrescer = (c, conta, parado) => { const n = parado ? null : precisaCrescer(pares(c, conta)); return n ? ' Pra dar o mesmo lucro total, precisa vender ' + n + '% mais.' : ''; };
  let semConta = 0;
  for (const [id, linhasDele] of piso != null ? porAnuncio : []) {
    /* a linha que decide: com variações, a que sobra menos (a conta da oferta faz o mesmo) */
    /* o que só entrega pelo Flex: a conta dele é a do Flex */
    const l = linhasDele.map((x) => (x.logistica === 'Flex' && x.flex && x.flex.ok ? Object.assign({}, x, { ok: true, sobra: x.flex.de, sobra_pct: x.flex.de_pct }) : x));
    if (l.some((x) => !x.ok)) { semConta++; continue; } const c = l.slice().sort((a, b) => a.sobra_pct - b.sobra_pct)[0];
    const abaixo = !paga(c), sobra = 'lucro de ' + R(c.sobra) + ' (' + P(c.sobra_pct) + ')', ativa = (dentro.get(id) || []).find((x) => x.situacao === 'dentro' && x.preco === c.preco);
    const b = c.preco_cheio == null && !todas.has(id) ? abaixoDoDegrau(c, (p, opc) => B.conta(id, p, null, opc)) : null;
    const subir = abaixo ? precoQuePaga(c.preco, paga, (p) => B.conta(id, p), c.sobra) : null;
    if (b && (!abaixo || paga(b.conta) || !subir || !(subir.conta.sobra > b.conta.sobra))) {
      const antes = freteDe(c), depois = freteDe(b.conta);
      poe(id, 'baixar_preco', { para: b.preco, fazer: 'Baixar o preço de ' + R(c.preco) + ' pra ' + R(b.preco), nivel: abaixo ? (c.sobra < 0 ? 'ruim' : 'atencao') : 'oportunidade',
        motivo: 'Hoje, a ' + R(c.preco) + (antes != null ? ', você paga ' + R(antes) + ' de frete e o lucro é de ' : ', o lucro é de ') + R(c.sobra) + ' (' + P(c.sobra_pct) + '). A ' + R(b.preco) + (depois != null ? ' o frete cai pra ' + R(depois) + ' e' : '') + ' o lucro sobe pra ' + R(b.conta.sobra) + ' (' + P(b.conta.sobra_pct) + ')' + (paga(b.conta) ? '' : ', ainda ' + MINIMA) + '.' + flexDosDois(c, b.conta)
          + (b.desliga ? ' Abaixo de R$ 79 o frete grátis rápido é opcional: ele tem que ficar desligado no anúncio, senão o frete não cai.' : '') + travaPromo(id) + naoLida(b.conta) });
    } else if (abaixo) {
      const cheio = ativa && c.preco_cheio > c.preco ? B.conta(id, c.preco_cheio) : null;
      if (cheio && paga(cheio)) { poe(id, 'sair_promo', { promo: ativa.promo, para: c.preco_cheio, fazer: 'Sair da promoção "' + ativa.nome + '"', motivo: 'Na oferta, a ' + R(c.preco) + ', ' + sobra + ', ' + MINIMA + '. Fora dela, a ' + R(c.preco_cheio) + ', lucro de ' + R(cheio.sobra) + ' (' + P(cheio.sobra_pct) + ').' + flexNoNovo(c, cheio) + fretes(c, cheio) + seCair(c, cheio), nivel: c.sobra < 0 ? 'ruim' : 'atencao' }); }
      else {
        const novo = subir;
        poe(id, 'subir_preco', { para: novo ? novo.preco : null, fazer: novo ? (todas.has(id) ? 'Sair da promoção e subir o preço de ' : 'Subir o preço de ') + R(c.preco) + ' pra ' + R(novo.preco) : 'Rever o preço ou o custo', nivel: c.sobra < 0 ? 'ruim' : 'atencao',
          motivo: 'Hoje, a ' + R(c.preco) + ', ' + sobra + ', ' + MINIMA + '. ' + (novo ? 'A ' + R(novo.preco) + ' o lucro é de ' + R(novo.conta.sobra) + ' (' + P(novo.conta.sobra_pct) + ').' + flexNoNovo(c, novo.conta) + fretes(c, novo.conta) + (c.preco < RAPIDO && novo.preco >= RAPIDO ? ' Passa dos R$ 79: o frete grátis rápido vira obrigatório, por sua conta.' : '') + seCair(c, novo.conta) + naoLida(novo.conta)
            : 'Não achei um preço que pague a mínima' + (c.preco < 79 && c.preco * TETO_AUMENTO >= 79 ? ' abaixo de R$ 79; dali pra cima o frete e a tarifa são outros e esta conta não sabe' : ', mesmo subindo 50%') + '.') + travaPromo(id) });
      }
    } else if (!semPromo && !(dentro.get(id) || []).length) {
      const un = l.length === 1 ? c.estoque : null, v = c.ultima_venda, dias = v ? Math.round((Date.parse(hoje) - Date.parse(v)) / 864e5) : null, parado = v !== undefined && un > 0 && (v === null || dias >= PARADO_DIAS);
      const boas = (convites.get(id) || []).filter((x) => x.preco > 0 && x.preco < c.preco && paga(x.conta) && !x.conta.flex_sem_conta && (!x.conta.flex || pagaCom(x.conta.flex.de, x.conta.flex.de / x.preco * 100)) && (ajudaBoa(x) || parado))
        .sort((a, b) => b.conta.sobra - a.conta.sobra || (b.ml_paga ? b.ml_paga.rs : 0) - (a.ml_paga ? a.ml_paga.rs : 0) || (a.promo < b.promo ? -1 : 1)), x = boas[0];
      if (x) poe(id, 'entrar_promo', { promo: x.promo, para: x.preco, nivel: 'oportunidade', fazer: 'Entrar na promoção "' + x.nome + '" a ' + R(x.preco), motivo: [x.ml_paga ? 'O Mercado Livre paga ' + R(x.ml_paga.rs) + ' dos ' + R(x.ml_paga.desconto) + ' do desconto (fora da conta abaixo)' : '', parado ? (v === null ? 'não vende no ML há mais de ' + ANUNCIOS.DIAS_DE_VENDA + ' dias' : 'não vende no ML há ' + dias + ' dias') + ', com ' + un + ' em estoque' : ''].filter(Boolean).join(', e ').replace(/^./, (q) => q.toUpperCase())
        + '. Na oferta, lucro de ' + R(x.conta.sobra) + ' (' + P(x.conta.sobra_pct) + '); hoje, ' + sobra + '.' + noFlex(x.conta.flex) + fretes(c, x.conta) + seCrescer(c, x.conta, parado) + (x.ate ? ' Acaba em ' + br(x.ate) + '.' : '') });
    }
  }

  if (semConta) avisos.push(semConta + (semConta === 1 ? ' anúncio está sem conta' : ' anúncios estão sem conta') + ' (na aba Margem, a faixa "Sem conta" diz o que falta): não olhei o preço nem as promoções ' + (semConta === 1 ? 'dele' : 'deles') + '.');

  /* ── Ads: a régua da aba Ads, nos últimos 30 dias fechados; quem parou de gastar já foi tirado ── */
  const ate = mais(hoje, -2), ads = PORANUNCIO.montar({ CACHE_DIR: o.CACHE_DIR, de: mais(ate, 1 - ADS_DIAS), ate, linhas, agora });
  if (ads.dias < ADS_MINIMO || !(ads.ultimo >= mais(hoje, -4))) avisos.push('O Ads tem só ' + ads.dias + ' de ' + ADS_DIAS + ' dias lidos' + (ads.ultimo ? ' (o último, ' + br(ads.ultimo) + ')' : '') + ': não olhei o Ads.');
  else {
    const k = (a) => a.anuncios.map((q) => q.anuncio).join(','), gastando = new Set(PORANUNCIO.montar({ CACHE_DIR: o.CACHE_DIR, de: mais(ads.ultimo, -2), ate: ads.ultimo, linhas, agora }).lista.map(k));
    for (const a of ads.lista) {
      if (a.situacao.nivel !== 'ruim' || !gastando.has(k(a))) continue; const dono = a.anuncios.find((q) => porAnuncio.has(q.anuncio)); if (!dono) continue;
      poe(dono.anuncio, 'tirar_ads', { nivel: 'ruim', fazer: 'Tirar do Ads' + (a.anuncios.length > 1 ? ' (o grupo dele tem ' + a.anuncios.length + ' anúncios)' : ''), motivo: 'Em ' + ads.dias + ' dias gastou ' + R(a.gasto) + (a.unidades > 0 ? ' e vendeu ' + a.unidades + (a.unidades === 1 ? ' unidade' : ' unidades') + ' pelo Ads: o lucro delas não paga o anúncio, ' + (a.depois_de === a.depois_ate ? 'faltam ' + R(-a.depois_ate) : 'faltam de ' + R(-a.depois_ate) + ' a ' + R(-a.depois_de)) + '.' : ' e não vendeu nada pelo Ads.') });
    }
  }
  const NOME = { sair_promo: 'sair da promoção', baixar_preco: 'baixar o preço', subir_preco: 'rever o preço', tirar_ads: 'tirar do Ads', entrar_promo: 'entrar numa promoção' }, peso = { ruim: 0, atencao: 1, oportunidade: 2 };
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
  const s = pensar(o), dir = dirDe(o.CACHE_DIR); gravar(path.join(dir, s.dia + '.json'), s);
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
  return { preco, pct, ok: c.ok, sobra: c.ok ? c.sobra : null, sobra_pct: c.ok ? c.sobra_pct : null, abaixo, diz: 'A ' + R(preco) + (c.ok ? ', lucro de ' + R(c.sobra) + ' (' + P(c.sobra_pct) + ')' + (c.situacao === 'prejuizo' ? ': dá prejuízo' : abaixo ? ', abaixo da sua mínima' : '') + '.' + (c.partes && c.partes.frete != null ? ' Frete já descontado: ' + R(c.partes.frete) + (desliga(preco) ? ', com o frete grátis rápido desligado' : '') + '.' : '')
    + (c.variacoes > 1 ? ' É a variação que sobra menos.' : '') + (c.flex ? noFlex(c.flex) : c.flex_sem_conta ? ' No Flex, ainda não dá pra saber.' : '') : ', não sei quanto sobra: falta ' + c.falta.join(', ') + '.') };
}
const limpo = (t) => String(t || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 300);

/* as respostas do dono. Arquivo ilegível NÃO é "nenhuma": quem lê recebe null, e gravar por cima é recusado */
function respostas(cache) {
  const arq = path.join(dirDe(cache), RESPOSTAS); if (!fs.existsSync(arq)) return [];
  const j = lerJson(arq); return j && Array.isArray(j.lista) ? j.lista : null;
}
/* a resposta vale pra MESMA proposta (o mesmo preço de hoje e o mesmo proposto) por 30 dias; mudou o preço ou passou o prazo, ele pergunta de novo */
function respostaDe(l, p, agora) { for (let i = l.length - 1; i >= 0; i--) { const r = l[i]; if (r.chave === p.chave) return r.resposta && r.para === p.para && r.de === p.de && agora - Date.parse(r.em) < VALE_DIAS * 864e5 ? r : null; } return null; }

/** Pra tela. o: { empresa, CACHE_DIR, agora? } → { autorizada, dia, feito_em, analisados, avisos, propostas (com `resposta`), esperando, placar: { sim, nao, outro } | null } */
function paraTela(o) {
  const agora = o.agora == null ? Date.now() : o.agora, base = { autorizada: autorizada(o.empresa), dia: null, feito_em: null, analisados: 0, avisos: [], propostas: [], esperando: 0, placar: null };
  const u = base.autorizada ? ultimaFoto(dirDe(o.CACHE_DIR)) : null, l = respostas(o.CACHE_DIR); if (!base.autorizada) return base;
  if (l) { const vale = new Map(); for (const r of l) vale.set([r.chave, r.de, r.para].join('|'), r.resposta); const v = [...vale.values()]; base.placar = { sim: v.filter((q) => q === 'sim').length, nao: v.filter((q) => q === 'nao').length, outro: v.filter((q) => q === 'outro').length }; }
  if (!u || !Array.isArray(u.foto.propostas)) return base;
  const propostas = u.foto.propostas.map((p) => { const r = l && respostaDe(l, p, agora); return Object.assign({}, p, { resposta: r ? r.resposta : null, respondida_em: r ? r.em : null, sugestao: (r && r.sugestao) || null }); });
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
    if (o.valor && p.tipo === 'tirar_ads') nao('aqui a sugestão é só o texto', 400); const c = o.valor ? contaDaSugestao(Object.assign({}, o, { anuncio: p.anuncio })) : null;
    if (c && c.preco === p.para) nao('é o mesmo preço da proposta: clique em Concordo', 400); sugestao = Object.assign({}, c, nota ? { nota } : {});
  }
  l.push({ chave: p.chave, para: p.para, resposta: o.resposta, em: new Date(o.agora == null ? Date.now() : o.agora).toISOString(), quem: String(o.quem || '').slice(0, 40), tipo: p.tipo, de: p.de, dia: u.dia, ...(sugestao ? { sugestao } : {}) });
  gravar(path.join(dirDe(o.CACHE_DIR), RESPOSTAS), { lista: l.slice(-MAX_RESPOSTAS) });
  return paraTela(o);
}

module.exports = { noFlex, autorizada, pensar, rodar, paraTela, responder, contaDaSugestao, respostas, precoQuePaga, abaixoDoDegrau, podeCair, precisaCrescer, pares, AUTORIZADAS, PASTA, PARADO_DIAS, VALE_DIAS, TIPOS };
