'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-relatorio-dia.js — O RELATÓRIO DE TODO DIA DO MERCADO LIVRE (27/12/2026; docs/NORTE-INDICADORES-ML.md).

   O dono: "todo dia tem q ter relatório, análise, estudo, conferência, pesquisa e entendimento do que aconteceu" · "de repente pegarem 2 itens similares, e cada um praticar uma
   tática, aí ver qual vira mais". Sai depois da leitura da madrugada, do que já está no disco (o diário, as fotos dos anúncios, das promoções e do Ads): nenhuma chamada ao ML.

   O QUE TEM, sobre o dia de ontem:
     numeros   as vendas, o lucro e o Ads de ontem, contra o NORMAL do mesmo dia da semana (as 4 últimas semanas); as visitas, de anteontem (o ML fecha em até 48 horas)
     mudou     o que mudou no anúncio desde a foto anterior: preço, promoção, estoque que acabou ou voltou, anúncio que entrou ou saiu do ar
     loja      a conta inteira na mesma janela, e as datas do calendário dentro dela (Natal, Black Friday)
     subiu / caiu   o anúncio cujas vendas dos últimos 7 dias fogem dos 28 anteriores, com o que mudou junto. É coincidência no tempo, não causa: o texto diz "no mesmo período".
                    Quem só acompanhou a loja não entra: no 1º relatório de verdade (Natal) cinco anúncios apareciam como "caiu" quando a loja inteira tinha caído. Vira uma contagem
     testes    cada mudança de preço dos últimos 35 dias e o que ela deu (lib/ml-diario › veredito)
     irmaos    os anúncios do MESMO produto lado a lado, 30 dias
     estoque   o que acaba em até 15 dias, no ritmo dos últimos 30

   SÓ FALA DO QUE NÃO É SORTE. Com dezenas de anúncios, a régua de 90% apontaria uns cinco por dia à toa: subiu e caiu usam 99%. O que falta vira aviso, nunca zero.
   <CACHE>/agentes-preco/diario-ml/relatorios/AAAA-MM-DD.json = o relatório daquele dia (refeito por 7 dias, enquanto os números fecham)
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const DI = require('./ml-diario'), LA = require('./ml-anuncios-leitura'), PROMO = require('./ml-promocoes-leitura'), CAL = require('./checkout/chat-calendario');

const PASTA = path.join(DI.PASTA, 'relatorios'), SEMANAS = 4, MIN_SEMANAS = 3, RITMO = 7, BASE = 28, CERTO = 2.58, NORMAL = 1.64, MIN_VENDAS = 8, TESTE_DIAS = 35, IRMAOS_DIAS = 30, ACABA = 15, MUITA_VISITA = 0.3, LOJA_VENDAS = 30, REFAZ = 7;
const { mais, diaSP } = DI, cent = (v) => Math.round(v * 100) / 100;
const lerJson = (a) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return null; } };
const R = (v) => (v < 0 ? '−' : '') + 'R$\u00a0' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), N = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 }), br = (d) => d.slice(8) + '/' + d.slice(5, 7);
const guardados = (cache) => { try { return fs.readdirSync(path.join(cache, PASTA)).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).map((f) => f.slice(0, 10)).sort().reverse(); } catch (e) { return []; } };

/* a foto de um dia, ou a mais perto antes dele (até 3 dias). A leitura é de madrugada: a foto do dia seguinte é o que valeu no fim do dia */
function fotoPerto(cache, pasta, dia, lista) { for (let i = 0; i <= 3; i++) { const f = lerJson(path.join(cache, pasta, mais(dia, -i) + '.json')); if (f && Array.isArray(f[lista])) return Object.assign({ em: mais(dia, -i) }, f); } return null; }
/* em que promoções cada anúncio está: { MLB: Set(nomes) } */
function dentroDe(f) { const m = new Map(); for (const p of f.promocoes) if (p) for (const x of PROMO.umPorAnuncio(p.anuncios)) if (x && x.status === 'started') { const s = m.get(x.id) || new Set(); s.add(p.name || require('./agentes-painel').TIPOS[p.type] || p.type || 'promoção'); m.set(x.id, s); } return m; }

/** O que mudou entre duas fotos. → [{ tipo, anuncio | null, n, texto, nivel }] */
function mudancas(cache, dia) {
  let mudos = 0; const l = [], hoje = lerJson(path.join(cache, LA.PASTA, mais(dia, 1) + '.json')), antes = fotoPerto(cache, LA.PASTA, dia, 'anuncios'), poe = (tipo, a, texto, nivel) => l.push({ tipo, anuncio: a ? a.id : null, titulo: a ? a.titulo || a.id : null, sku: a ? (a.skus || []).join(', ') || null : null, texto, nivel: nivel || 'nd' });
  if (hoje && Array.isArray(hoje.anuncios) && antes) {
    const A = new Map(antes.anuncios.map((a) => [a.id, a])), H = new Map(hoje.anuncios.map((a) => [a.id, a]));
    /* o anúncio que o ML não respondeu fica em `nao_lidos`: não saiu do ar, nem entrou no dia seguinte (Codex #2158) */
    const mudoA = new Set(antes.nao_lidos || []), mudoH = new Set(hoje.nao_lidos || []); mudos = mudoH.size;
    for (const a of hoje.anuncios) {
      const x = A.get(a.id); if (!x) { if (!mudoA.has(a.id)) poe('entrou', a, 'entrou no ar'); continue; }
      if (x.preco > 0 && a.preco > 0 && x.preco !== a.preco) poe('preco', a, 'preço de ' + R(x.preco) + ' pra ' + R(a.preco));
      if (x.estoque > 0 && a.estoque === 0) poe('zerou', a, 'o estoque acabou', 'ruim'); if (x.estoque === 0 && a.estoque > 0) poe('voltou', a, 'voltou a ter estoque (' + a.estoque + ')', 'bom');
    }
    for (const a of antes.anuncios) if (!H.has(a.id) && !mudoH.has(a.id)) poe('saiu', a, 'saiu do ar', 'atencao');
  }
  const ph = lerJson(path.join(cache, PROMO.PASTA, mais(dia, 1) + '.json')), pa = fotoPerto(cache, PROMO.PASTA, dia, 'promocoes');
  if (ph && Array.isArray(ph.promocoes) && pa) {
    const H = dentroDe(ph), A = dentroDe(pa), conta = (x, y) => { const m = new Map(); for (const [id, s] of x) for (const nome of s) if (!(y.get(id) || new Set()).has(nome)) m.set(nome, (m.get(nome) || 0) + 1); return m; };
    for (const [nome, n] of conta(H, A)) l.push({ tipo: 'promo', anuncio: null, titulo: nome, sku: null, nivel: 'nd', texto: n + (n === 1 ? ' anúncio entrou' : ' anúncios entraram') + ' na promoção' }); for (const [nome, n] of conta(A, H)) l.push({ tipo: 'promo', anuncio: null, titulo: nome, sku: null, nivel: 'nd', texto: n + (n === 1 ? ' anúncio saiu' : ' anúncios saíram') + ' da promoção' });
  }
  return { lista: l, desde: antes ? antes.em : null, sem_foto: !hoje || !antes, sem_promo: !ph || !pa, mudos };
}

/** Monta o relatório de um dia. o: { CACHE_DIR, dia, agora?, mem? (lib/ml-diario › memoria) } → o relatório | null (as vendas daquele dia não foram lidas) */
function montar(o) {
  const { CACHE_DIR: c, dia } = o, mem = o.mem || DI.memoria(c), D = DI.carregar(c, mais(dia, -89), dia, mem); if (!D.lidos.includes(dia)) return null;
  const tem = new Set(D.lidos), foto = lerJson(path.join(c, LA.PASTA, mais(dia, 1) + '.json')) || fotoPerto(c, LA.PASTA, dia, 'anuncios'), ativos = foto && Array.isArray(foto.anuncios) ? foto.anuncios : [], ids = [...new Set(D.ids.concat(ativos.map((a) => a.id)))];
  const soma = (dias, l) => DI.fechar(dias.reduce((s, d) => l.reduce((t, id) => { const x = D.dia(id, d); t.un += x.un; t.valor = cent(t.valor + x.valor); t.canceladas += x.canceladas; t.lucro = cent(t.lucro + x.lucro); t.un_lucro += x.un_lucro; return t; }, s), Object.assign(DI.zero(), { dias: dias.length }))), corrido = (ate, n) => { const l = []; for (let i = n - 1; i >= 0; i--) if (tem.has(mais(ate, -i))) l.push(mais(ate, -i)); return l; };
  const nome = (a) => ({ anuncio: a.id, titulo: a.titulo || a.id, sku: (a.skus || []).join(', ') || null });

  /* ── os números de ontem contra o mesmo dia da semana ── */
  const semanas = Array.from({ length: SEMANAS }, (x, i) => mais(dia, -7 * (i + 1))).filter((d) => tem.has(d)), T = soma([dia], ids), J = semanas.length >= MIN_SEMANAS ? soma(semanas, ids) : null, n = semanas.length;
  const foge = J && J.un > 0 ? (T.un - J.un / n) / Math.sqrt(J.un / n + J.un / n ** 2) : null;
  /* o gasto fechado sai 2 dias depois. Até lá vale o parcial, se foi lido com o dia já terminado (Codex #2158) */
  const ADS = require('./ads-coleta'), fechado = lerJson(path.join(c, ADS.PASTA, dia + '.json')), parcial = fechado ? null : ADS.lerParciaisGuardados(c)[dia];
  const gasto = () => { const f = fechado || (parcial && Date.parse(parcial.lido_em) > 0 && diaSP(Date.parse(parcial.lido_em)) > dia ? parcial : null); if (!f || !Array.isArray(f.campanhas)) return null; const l = f.campanhas.map((x) => x && x.metricas && x.metricas.cost); return l.some((v) => typeof v !== 'number') ? null : cent(l.reduce((s, v) => s + v, 0)); };
  const vd = mais(dia, -1), visitasDe = (d) => { const l = ativos.map((a) => D.visitas(a.id, d)); return !l.length || l.some((v) => v == null) ? null : l.reduce((s, v) => s + v, 0); }, vn = [1, 2, 3, 4].map((i) => visitasDe(mais(vd, -7 * i))).filter((v) => v != null);
  const numeros = { un: T.un, valor: T.valor, canceladas: T.canceladas, lucro: T.sem_lucro ? null : T.lucro, sem_lucro: T.sem_lucro, ads: gasto(), ads_parcial: !fechado, semanas: n, normal: J ? { un: cent(J.un / n), valor: cent(J.valor / n), lucro: J.sem_lucro ? null : cent(J.lucro / n) } : null,
    diz: foge == null ? null : Math.abs(foge) < NORMAL ? 'normal' : foge > 0 ? 'acima' : 'abaixo', visitas: { dia: vd, total: visitasDe(vd), normal: vn.length >= MIN_SEMANAS ? Math.round(vn.reduce((s, v) => s + v, 0) / vn.length) : null } };

  const mudou = mudancas(c, dia);
  /* ── subiu e caiu: 7 dias contra os 28 anteriores ── */
  const ag = corrido(dia, RITMO), an = corrido(mais(dia, -RITMO), BASE), inteiro = ag.length === RITMO && an.length === BASE, movimento = [];
  const vj = (id, dias) => { let s = 0; for (const d of dias) { const v = D.visitas(id, d); if (v == null) return null; s += v; } return s / dias.length; };
  const LA7 = inteiro ? soma(ag, ids) : null, LA28 = inteiro ? soma(an, ids) : null, zl = inteiro ? DI.difere(LA28, LA7) : 0, juntos = { subiu: 0, caiu: 0 }, datas = (l) => CAL.calendario(l[0], l[l.length - 1]).map((x) => ({ dia: x.dia, nome: x.eventos.map((e) => e.nome.split(' — ')[0]).join(', ') }));
  /* o ritmo dos OUTROS anúncios (o próprio não entra: ele não pode explicar a si mesmo): 0,6 = venderam 40% menos. 1 quando são poucas vendas, ou quando a diferença pode ser sorte; 0 = os outros não venderam nada (Codex #2173) */
  const ritmoDosOutros = (x, y) => { const p = { un: LA28.un - y.un, dias: y.dias }, q = { un: LA7.un - x.un, dias: x.dias }; return p.un >= LOJA_VENDAS && Math.abs(DI.difere(p, q)) >= NORMAL ? (q.un / q.dias) / (p.un / p.dias) : 1; };
  if (inteiro) for (const a of ativos) {
    const x = soma(ag, [a.id]), y = soma(an, [a.id]); if (x.un + y.un < MIN_VENDAS) continue; const z = DI.difere(y, x); if (Math.abs(z) < CERTO) continue;
    const rt = ritmoDosOutros(x, y); if (rt > 0 ? DI.difere({ un: y.un, dias: y.dias / rt }, x) * Math.sign(z) < CERTO : z < 0) { juntos[z > 0 ? 'subiu' : 'caiu']++; continue; }
    /* o que mudou no mesmo período. As visitas dos 2 últimos dias ainda não fecharam: compara as dos 5 anteriores */
    const junto = [], v7 = vj(a.id, ag.slice(0, RITMO - DI.FECHA_DIAS)), v28 = vj(a.id, an); if (v7 != null && v28 > 0 && Math.abs(v7 / v28 - 1) >= MUITA_VISITA) junto.push('as visitas foram de ' + N(v28) + ' pra ' + N(v7) + ' por dia');
    const F = DI.fases(c, a.id, an.concat(ag), (d) => D.dia(a.id, d), mem), u = F[F.length - 1]; if (F.length > 1) junto.push('o preço foi de ' + R(F[F.length - 2].preco) + ' pra ' + R(u.preco) + ' em ' + br(u.de)); if (a.estoque === 0) junto.push('o estoque acabou');
    movimento.push(Object.assign(nome(a), { sentido: z > 0 ? 'subiu' : 'caiu', antes: y.un_dia, agora: x.un_dia, lucro_antes: y.lucro_dia, lucro_agora: x.lucro_dia, junto }));
  }
  const loja = inteiro ? { antes: LA28.un_dia, agora: LA7.un_dia, foi: Math.abs(zl) < NORMAL ? null : zl > 0 ? 'subiu' : 'caiu', juntos, datas: datas(ag), datas_antes: datas(an) } : null;
  movimento.sort((p, q) => Math.abs(q.agora - q.antes) - Math.abs(p.agora - p.antes) || (p.anuncio < q.anuncio ? -1 : 1));

  /* ── as mudanças de preço em teste ── */
  const testes = []; for (const a of ativos) { const P = DI.compararPreco(c, a.id, D.lidos, (d) => D.dia(a.id, d), mem), u = P.fases[P.fases.length - 1], p = P.fases[P.fases.length - 2]; if (p && P.veredito && u.de >= mais(dia, -TESTE_DIAS)) testes.push(Object.assign(nome(a), { de: p.preco, para: u.preco, desde: u.de, dias: u.dias, un: u.un, veredito: P.veredito })); }
  testes.sort((p, q) => (p.veredito.resultado === 'cedo') - (q.veredito.resultado === 'cedo') || q.un - p.un || (p.anuncio < q.anuncio ? -1 : 1));

  /* ── os anúncios do mesmo produto ── */
  const mes = corrido(dia, IRMAOS_DIAS), fechados = mes.filter((d) => d <= mais(dia, 1 - DI.FECHA_DIAS)), porSku = new Map(), irmaos = [];
  for (const a of ativos) if (a.skus && a.skus.length === 1 && !a.sem_sku) porSku.set(a.skus[0], (porSku.get(a.skus[0]) || []).concat(a));
  if (mes.length === IRMAOS_DIAS) for (const [sku, l] of porSku) {
    if (l.length < 2) continue; const x = l.map((a) => { const t = soma(mes, [a.id]), v = vj(a.id, fechados), un = soma(fechados, [a.id]).un; return { anuncio: a.id, titulo: a.titulo || a.id, tipo: require('./ml-margem-no-preco').TIPOS[a.tipo] || null, logistica: require('./ml-margem-no-preco').LOGISTICAS_DA_TABELA[a.logistica] || (a.logistica === 'self_service' ? 'Flex' : null), preco: a.preco, un: t.un, un_fechado: un, lucro_dia: t.lucro_dia, visitas_dia: v == null ? null : cent(v), conversao: v > 0 ? cent(un / (v * fechados.length) * 100) : null }; }).sort((p, q) => (q.lucro_dia == null ? -Infinity : q.lucro_dia) - (p.lucro_dia == null ? -Infinity : p.lucro_dia) || q.un - p.un || (p.anuncio < q.anuncio ? -1 : 1));
    if (!x.some((y) => y.un)) continue; irmaos.push({ sku, anuncios: x, diz: entreIrmaos(x, fechados.length) });
  }
  const vende = (g) => g.anuncios.reduce((s, y) => s + y.un, 0); irmaos.sort((p, q) => vende(q) - vende(p) || (p.sku < q.sku ? -1 : 1));

  /* ── o estoque: os anúncios do mesmo produto no galpão dividem o mesmo saldo; o do Full é à parte ── */
  const estoque = [], saldos = new Map(); if (mes.length === IRMAOS_DIAS) { for (const a of ativos) { if (!Number.isInteger(a.estoque) || !a.skus || a.skus.length !== 1 || a.sem_sku) continue; const full = a.logistica === 'fulfillment', k = a.skus[0] + '|' + full, t = saldos.get(k) || { sku: a.skus[0], full, titulo: a.titulo || a.id, anuncio: a.id, estoque: 0, un: 0 }; t.estoque = Math.max(t.estoque, a.estoque); t.un += soma(mes, [a.id]).un; saldos.set(k, t); }
    for (const t of saldos.values()) if (t.un > 0 && t.estoque > 0) { const d = Math.floor(t.estoque / (t.un / IRMAOS_DIAS)); if (d <= ACABA) { const g = t.full ? saldos.get(t.sku + '|false') : null; estoque.push(Object.assign(t, { dias: d, por_dia: cent(t.un / IRMAOS_DIAS) }, g && g.estoque > 0 ? { no_galpao: g.estoque } : {})); } } estoque.sort((p, q) => p.dias - q.dias || (p.sku < q.sku ? -1 : 1)); }

  const falta = []; if (T.sem_lucro) falta.push('o lucro de ' + T.sem_lucro + (T.sem_lucro === 1 ? ' unidade vendida' : ' unidades vendidas') + ' ontem ainda não entrou no histórico'); if (!J) falta.push('faltam semanas lidas pra dizer o que é normal'); if (mudou.sem_foto) falta.push('sem duas leituras dos anúncios, não dá pra ver o que mudou'); if (mudou.mudos) falta.push('o Mercado Livre não respondeu sobre ' + mudou.mudos + (mudou.mudos === 1 ? ' anúncio' : ' anúncios') + ' na última leitura'); if (mudou.sem_promo) falta.push('sem duas leituras das promoções'); if (!inteiro) falta.push('faltam dias lidos pra dizer quem subiu e quem caiu');
  return { dia, feito_em: new Date(o.agora == null ? Date.now() : o.agora).toISOString(), numeros, mudou: mudou.lista, desde: mudou.desde, loja, subiu: movimento.filter((x) => x.sentido === 'subiu'), caiu: movimento.filter((x) => x.sentido === 'caiu'), testes, irmaos, estoque, falta };
}

/* o que separa dois anúncios do mesmo produto: a visita, ou o quanto vende por visita. Tudo nos mesmos dias, os de visita já fechada (`un_fechado`): a venda de ontem, sem a visita de
   ontem, invertia o vencedor (Codex #2158) */
function entreIrmaos(x, dias) {
  const [a, b] = [...x].sort((p, q) => q.un_fechado - p.un_fechado); if (a.un_fechado + b.un_fechado < DI.CEDO_VENDAS) return { nivel: 'nd', texto: 'Poucas vendas ainda pra comparar.' };
  if (a.visitas_dia == null || b.visitas_dia == null) return { nivel: 'nd', texto: 'Faltam dias de visita pra comparar.' };
  if (Math.abs(DI.difere({ un: b.un_fechado, dias: 1 }, { un: a.un_fechado, dias: 1 })) < NORMAL) return { nivel: 'nd', texto: 'Os dois que mais vendem estão empatados.' };
  if (!(a.visitas_dia > 0)) return { nivel: 'nd', texto: 'O que mais vende não tem visita contada: não dá pra comparar.' };
  const va = a.visitas_dia * dias, vb = b.visitas_dia * dias; if (!(vb > 0) || va / vb >= 1.5) return { nivel: 'atencao', texto: a.anuncio + ' vende mais porque é mais visto: ' + N(a.visitas_dia) + ' visitas por dia contra ' + N(b.visitas_dia) + '.' + (b.conversao > a.conversao && vb >= 100 ? ' Por visita, ' + b.anuncio + ' vende mais: vale dar visita a ele.' : '') };
  return { nivel: 'bom', texto: a.anuncio + ' vende mais com visitas parecidas: ' + N(a.conversao) + ' vendas a cada 100 visitas contra ' + N(b.conversao) + '.' + (a.preco < b.preco ? ' Ele é ' + R(cent(b.preco - a.preco)) + ' mais barato.' : a.preco > b.preco ? ' Mesmo sendo ' + R(cent(a.preco - b.preco)) + ' mais caro.' : '') };
}

/** Gera o de ontem e refaz os dias antes: a tarifa, o frete, o Ads e as visitas de verdade entram depois, e o relatório guardado ficaria com o número provisório.
    o: { CACHE_DIR, agora? } → o texto da etapa */
async function gerar(o) {
  const agora = o.agora == null ? Date.now() : o.agora, ontem = mais(diaSP(agora), -1), dir = path.join(o.CACHE_DIR, PASTA), mem = DI.memoria(o.CACHE_DIR); let r = null; fs.mkdirSync(dir, { recursive: true });
  for (let i = REFAZ - 1; i >= 0; i--) { await new Promise((ok) => setImmediate(ok)); r = montar({ CACHE_DIR: o.CACHE_DIR, dia: mais(ontem, -i), agora, mem }); if (r) { const arq = path.join(dir, r.dia + '.json'); fs.writeFileSync(arq + '.tmp', JSON.stringify(r)); fs.renameSync(arq + '.tmp', arq); } }
  if (!r) return 'relatório: as vendas de ontem não foram lidas';
  return 'relatório de ' + br(r.dia) + ': ' + r.numeros.un + ' un, ' + r.mudou.length + ' mudança(s), ' + r.subiu.length + ' subiu, ' + r.caiu.length + ' caiu';
}
/** Pra tela. o: { CACHE_DIR, dia? } → { dias: [os guardados, o mais novo primeiro], relatorio | null } */
function ler(o) { const dias = guardados(o.CACHE_DIR), d = o.dia || dias[0]; return { dias, relatorio: d && dias.includes(d) ? lerJson(path.join(o.CACHE_DIR, PASTA, d + '.json')) : null }; }

module.exports = { montar, gerar, ler, mudancas, entreIrmaos, PASTA };
