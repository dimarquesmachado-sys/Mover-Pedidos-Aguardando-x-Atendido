'use strict';
/* lib/checkout/ml-frete-que-faltava.js — O FRETE DA VENDA DO MERCADO LIVRE QUE FICOU SEM FRETE (27/12/2026). As três empresas.

   O dono, sobre as vendas fora da conta do lucro: "Tem q achar solução e as respostas, e configurar o motor corretamente pra pegar esses cálculos".
   Medido no Ano (27/12): ~2.300 vendas da Girassol e ~1.300 da GOOD do ML com comissão, custo e imposto certos e SEM LUCRO, porque ninguém sabia dizer
   se a loja pagou frete. Em janeiro a fatura da Girassol tem 557 cobranças de envio pra 1.522 vendas: abaixo de R$ 79 quem pagava era o comprador, e o
   ML não manda linha nenhuma. Sem linha, o motor gravava "não sei" (o certo: podia ser zero, podia ser um Flex, podia ser a fatura atrasada) — e nunca
   mais perguntava, porque a madrugada só refaz os 3 últimos dias.

   AQUI SE PERGUNTA, e a linha é corrigida no lugar, sem o Bling. Pra cada venda, na ordem:
     1. a fatura do ML tem o envio dela                 → vale a fatura, inclusive a que cobrou e o comprador pagou inteiro (zero de verdade)
     2. já foi perguntado antes (o livro)               → vale o que o ML disse
     3. outra linha da mesma venda já leva o frete      → esta leva zero (o envio é um só)
     4. o ML: a venda → o envio → `/costs`, o "por sua conta" da tela (`senders[].cost`). Só leitura.
   O valor é o da VENDA: o que alguma linha dela já leva é descontado, e só o resto é repartido entre as que faltam (a gravação que caiu no meio fecha a conta).
   Envio Flex: o motoboy da ⚙️, "estimado" — e o flex-historico-acerto, que roda logo depois, desconta o que o ML repassou.

   O QUE NÃO SE ADIVINHA segue fora da conta, com o motivo contado: a venda que o ML diz CANCELADA; a que não tem envio do ML ou vai por transportadora
   da loja (o ML não sabe o que ela custou); o ML não achou ou não disse o valor; e o zero de venda recente que não é Flex — desde 02/03/2026 todo envio
   do ML tem custo (docs/ML-COBRANCAS.md), então zero ali é fatura que ainda não chegou.

   O CARRINHO: as vendas dele que têm o MESMO envio dividem o custo (as que estão sem frete); se uma já leva, as outras levam zero. No Flex é uma entrega,
   um motoboy: em partes iguais, e a parte de cada venda vai pro livro do Flex, que é de onde o flex-historico-acerto tira o motoboy.
   A VENDA é o número dela no ML: o da loja no pedido do Bling (que pode ser o do carrinho); na linha que veio direto do ML, o de `ML-<venda>`.

   O livro: <CACHE>/_ml_frete/AAAA-MM.json = { venda: { dia, frete | flex (e o motoboy, se dividido) | motivo, de, em, n } } — sem dado de comprador. O motor o lê quando refaz o dia
   (backfill-motor, nos dois caminhos), então a venda não volta a "não sei". O que muda é guardado ANTES em `_ml-frete-antes.jsonl`; sem conseguir guardar, nada muda.

     criar({ empresa, CACHE_DIR, supaReq, readJson, garantirTokenML, fetch, depois?, pausaMs?, agora? }) → { acertar({ de, ate, minutos }), rodar({ minutos }) }
     registrar(peca) + depoisDoDeploy(): a 1ª rodada desta regra sai sozinha depois do deploy · doLivro(CACHE_DIR, de, ate, folga?) → Map ·
     naVendaDireta(pendentes, livro, motoboy): a venda que o motor acrescenta direto do ML usa o livro quando a fatura e o envio não disseram */
const fs = require('fs'), path = require('path');
const { novas } = require('./flex-historico-acerto'), { motoboyDe } = require('./flex-repasse-mp'), FLEX = require('./flex-repasse-livro'), { repartir } = require('./magalu-historico-acerto');
const { gravarAtomico } = require('../escrita-atomica');
const REGRA = 1;   /* mudou a regra: aumente, e o ano é perguntado de novo depois do deploy */
const API = 'https://api.mercadolibre.com', PASTA = '_ml_frete';
const VOLTA_DIAS = 400, RECENTE_DIAS = 45, LOTE = 25, TODO_ENVIO_TEM_CUSTO = '2026-03-02';
const DE_NOVO = { recente: 7, antiga: 30 };   /* de quantos em quantos dias se pergunta outra vez a que ficou sem resposta */
const cent = (v) => Math.round(v * 100) / 100, num = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v));
const DIA = /^\d{4}-\d{2}-\d{2}$/, mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const entre = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x), VENDA = /^\d{6,30}$/;
const CAMPOS = 'id,numero_pedido,numero_loja,data_venda,sku,quantidade,valor_produto,valor_nota,custo,comissao,frete_vendedor,imposto,margem,comissao_fonte,frete_fonte';
const semFrete = (l) => l.frete_fonte !== 'real' && l.frete_fonte !== 'estimado' && !(num(l.frete_vendedor) > 0);
const nlDe = (l) => String(l.numero_loja || '').trim(), vendaDe = (l) => (/^ML-(\d+)$/.exec(String(l.numero_pedido || '')) || [])[1] || nlDe(l), diaDe = (l) => String(l.data_venda || '').slice(0, 10);
const jaLeva = (ls) => cent(ls.reduce((s, l) => s + (semFrete(l) ? 0 : num(l.frete_vendedor) || 0), 0));
const valorDe = (ls) => ls.reduce((s, l) => s + (num(l.valor_produto) || 0), 0);

/* ── o livro ── */
const arqLivro = (dir, mes) => path.join(dir, PASTA, mes + '.json');
function lerMes(dir, mes) { try { const j = JSON.parse(fs.readFileSync(arqLivro(dir, mes), 'utf8')); return ehObj(j) ? j : {}; } catch (e) { return {}; } }   /* não existe ou ilegível: pergunta de novo */
function doLivro(dir, de0, ate0, folga) {   /* `folga`: dias a mais de cada lado (o pedido do Bling e a venda podem ter datas vizinhas) */
  const m = new Map(), de = mais(de0, -(folga || 0)), ate = mais(ate0, folga || 0);
  for (let mes = de.slice(0, 7); mes <= ate.slice(0, 7); mes = mais(mes + '-28', 5).slice(0, 7)) for (const [v, x] of Object.entries(lerMes(dir, mes))) if (ehObj(x) && x.dia >= de && x.dia <= ate) m.set(v, x);
  return m;
}
function anotar(dir, fichas) {   /* fichas: Map(venda → { dia, … }) */
  const meses = new Map(); for (const [v, x] of fichas) { const k = x.dia.slice(0, 7); if (!meses.has(k)) meses.set(k, {}); meses.get(k)[v] = x; }
  for (const [mes, novo] of meses) { fs.mkdirSync(path.join(dir, PASTA), { recursive: true }); gravarAtomico(arqLivro(dir, mes), JSON.stringify(Object.assign(lerMes(dir, mes), novo))); }
}
const sabida = (x) => !!x && (x.flex === true || num(x.frete) != null);
/* pendentes: as vendas diretas do motor, com o frete já decidido (`fr`) — venda-direta-ml. A antiga sem linha na fatura e a que ninguém respondeu valem o livro */
function naVendaDireta(pendentes, livro, motoboy) {
  for (const p of pendentes) {
    const x = livro.get(String(p.oid)), de = (p.fr || {}).freFonte, semSaber = de === 'fatura_sem_frete' || de === 'nao_sei'; if (!sabida(x)) continue;
    if (x.flex) { if ((semSaber || de === 'envio_sem_custo') && motoboy >= 0) p.fr = { frete: num(x.motoboy) != null ? num(x.motoboy) : motoboy, freFonte: 'flex_motoboy' }; } else if (semSaber) p.fr = { frete: num(x.frete), freFonte: 'envio' };
  }
}

/* ── o Mercado Livre ── */
class Parar extends Error {}   /* o ML pediu pausa ou recusou o login: a rodada para aqui */
class Falhou extends Error {}  /* não respondeu ESTA venda: tenta na próxima rodada */
/* a venda → { frete, irmas (os outros números que dividem este envio) } | { flex: true, irmas } | { motivo }; `get` é o transporte (só GET, com ritmo) */
async function perguntar(get, nl) {
  const pedir = async (rota) => {
    let r = null; try { r = await get({ metodo: 'GET', url: API + rota }); } catch (e) { throw new Falhou(String((e && e.message) || e).slice(0, 80)); }
    const s = r && r.status;
    if (s === 200 && ehObj(r.body)) return r.body;
    if (s === 404) return null;
    if (s === 429 || s === 401) throw new Parar(s === 429 ? 'o Mercado Livre pediu pausa (429)' : 'o Mercado Livre recusou o login (401)');
    throw new Falhou('HTTP ' + (s || 'sem resposta'));
  };
  let vendas = [], pacote = null; const v = await pedir('/orders/' + nl);
  if (v) { vendas = [v]; pacote = v.pack_id != null && String(v.pack_id) !== nl ? String(v.pack_id) : null; } else {   /* o Bling guarda o número do carrinho */
    const c = await pedir('/packs/' + nl); if (!c || !Array.isArray(c.orders) || !c.orders.length) return { motivo: 'nao_achou' };
    for (const x of c.orders) { const y = await pedir('/orders/' + String((x && x.id) || x)); if (!y) return { motivo: 'nao_achou' }; vendas.push(y); }
  }
  const valem = vendas.filter((x) => String(x.status || '') !== 'cancelled'); if (!valem.length) return { motivo: 'cancelada' };
  const envios = new Set(); for (const x of valem) { if (!x.shipping || x.shipping.id == null) return { motivo: 'sem_envio' }; envios.add(String(x.shipping.id)); }
  let total = 0, flex = 0;
  for (const id of envios) {
    const e = await pedir('/shipments/' + id); if (!e) return { motivo: 'nao_achou' };
    const lg = e.logistic || {}, modo = lg.mode || e.mode, tipo = lg.type || e.logistic_type;
    if (modo && modo !== 'me2') return { motivo: 'transportadora' };
    if (!tipo) return { motivo: 'sem_valor' };
    if (tipo === 'self_service') { flex++; continue; }
    const c = await pedir('/shipments/' + id + '/costs'), quem = c && Array.isArray(c.senders) ? c.senders : [], eu = valem[0].seller && valem[0].seller.id;
    const s = quem.length === 1 ? quem[0] : quem.find((x) => x && eu != null && String(x.user_id) === String(eu));
    if (!s || typeof s.cost !== 'number' || !(s.cost >= 0)) return { motivo: 'sem_valor' };
    total = cent(total + s.cost);
  }
  if (flex && flex !== envios.size) return { motivo: 'sem_valor' };
  let irmas = String(vendas[0].id) === nl ? [] : valem.map((x) => String(x.id));
  if (pacote && (flex || total > 0)) {
    const c = await pedir('/packs/' + pacote); if (!c || !Array.isArray(c.orders)) return { motivo: 'nao_achou' };
    irmas = [pacote];   /* só a que tem o MESMO envio divide: o carrinho pode sair em mais de um (Codex #2168) */
    for (const x of c.orders) { const k = String((x && x.id) || x); if (k === nl) continue; const y = await pedir('/orders/' + k); if (!y) return { motivo: 'nao_achou' }; if (String(y.status || '') !== 'cancelled' && y.shipping && envios.has(String(y.shipping.id))) irmas.push(k); }
  }
  return flex ? { flex: true, irmas } : { frete: total, irmas };
}

const _rodando = new Set(), _pecas = new Map();
function criar(o) {
  for (const n of ['empresa', 'CACHE_DIR', 'supaReq', 'readJson', 'garantirTokenML', 'fetch']) if (!o || !o[n]) throw new Error('ml-frete-que-faltava: falta ' + n);
  const agora = o.agora || (() => Date.now()), hojeSP = () => new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), pausa = o.pausaMs == null ? 250 : o.pausaMs;
  const dorme = (ms) => new Promise((r) => setTimeout(r, pausa ? ms : 0)), base = 'vendas_historico?empresa=eq.' + encodeURIComponent(o.empresa) + '&canal=eq.ml';
  const transporte = () => require('../ads-coleta').transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, pausaMs: pausa });

  async function ler(filtro) {
    const out = [];
    for (let pg = 0; ; pg++) {
      if (pg >= 100) throw new Error('mais de 100 mil linhas: peça um período menor');
      const r = await o.supaReq(o.empresa, 'GET', base + filtro + '&select=' + CAMPOS + '&order=id.asc&limit=1000&offset=' + pg * 1000, null);
      let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
      if (!Array.isArray(l)) throw new Error('não li o histórico (' + ((r && r.status) || 'sem resposta') + ')');
      out.push(...l); if (l.length < 1000) return out;
    }
  }
  /* os números da loja → Map(venda → as linhas dela) */
  async function linhasDe(lojas) {
    const m = new Map();
    for (let i = 0; i < lojas.length; i += 60) for (const l of await ler('&numero_loja=in.(' + lojas.slice(i, i + 60).join(',') + ')')) if (DIA.test(diaDe(l))) { const k = vendaDe(l); if (!m.has(k)) m.set(k, []); m.get(k).push(l); }
    return m;
  }

  async function acertar(q) {
    const { de, ate, minutos } = q || {};
    if (!DIA.test(String(de || '')) || !DIA.test(String(ate || '')) || de > ate) throw new Error('período inválido');
    if (_rodando.has(o.empresa)) return { ocupado: true };
    _rodando.add(o.empresa);
    try { return await _acertar(de, ate, minutos > 0 ? agora() + minutos * 60000 : Infinity); } finally { _rodando.delete(o.empresa); }
  }
  async function _acertar(de, ate, prazo) {
    const hoje = hojeSP(), res = { de, ate, vendas: 0, da_fatura: 0, do_livro: 0, perguntadas: 0, com_frete: 0, sem_cobranca: 0, flex: 0, motivos: {}, sem_resposta: 0, esperam: 0, restam: 0, mudadas: 0, sumiram: 0, falhas: 0, voltaram_pra_conta: 0, lucro: 0 };
    const motoboy = motoboyDe(o.readJson(path.join(o.CACHE_DIR, '_config-fiscal.json'), {})), fatura = (await require('../ml-billing-mapa').mapas(o.CACHE_DIR)).fre || {}, livro = doLivro(o.CACHE_DIR, de, ate);
    const daFatura = (v) => (Object.prototype.hasOwnProperty.call(fatura, v) ? num(fatura[v]) : null);
    const achadas = (await ler('&data_venda=gte.' + de + '&data_venda=lte.' + ate + '&or=(frete_fonte.is.null,frete_fonte.eq.ausente)')).filter((l) => semFrete(l) && VENDA.test(nlDe(l)) && DIA.test(diaDe(l)));
    const dia = new Map(), loja = new Map(); for (const l of achadas) { dia.set(vendaDe(l), diaDe(l)); loja.set(vendaDe(l), nlDe(l)); }
    res.vendas = dia.size; if (!dia.size) return res;
    /* a que nunca foi perguntada primeiro; a que falhou vai pro fim da fila, pra não segurar as outras */
    const tentou = (v) => ((livro.get(v) || {}).n || 0), fila = [...dia.keys()].sort((a, b) => tentou(a) - tentou(b) || (dia.get(a) < dia.get(b) ? 1 : -1));
    let get = transporte(), seguidas = 0;
    const antes = new Map();   /* o que esta rodada já decidiu pras irmãs do carrinho */

    /* uma venda → { frete, de } | { flex, de } | { motivo } | null (deixa pra depois) */
    async function saber(v, linhas) {
      const f = daFatura(v); if (f != null) { res.da_fatura++; return { frete: f, de: 'fatura' }; }
      const x = antes.get(v) || livro.get(v); if (sabida(x) && (x.de !== 'outra_linha' || jaLeva(linhas) > 0)) {   /* a outra linha perdeu o frete: pergunta */
        res.do_livro++; return x.flex ? { flex: true, motoboy: num(x.motoboy), de: x.de } : { frete: num(x.frete), de: x.de }; }
      if (jaLeva(linhas) > 0) return { frete: 0, de: 'outra_linha' };
      const recente = entre(dia.get(v), hoje) <= RECENTE_DIAS;
      if (x && x.motivo && entre(x.em, hoje) < (recente ? DE_NOVO.recente : DE_NOVO.antiga)) { res.motivos[x.motivo] = (res.motivos[x.motivo] || 0) + 1; return null; }
      if (res.perguntadas && res.perguntadas % 300 === 0) get = transporte();   /* o login do ML vale 6 h */
      res.perguntadas++; const r = await perguntar(get, v); if (r.motivo) return r;
      if (r.frete === 0) return recente && dia.get(v) >= TODO_ENVIO_TEM_CUSTO ? { motivo: 'esperando_a_fatura' } : { frete: 0, de: 'envio' };
      const sozinha = r.flex ? { flex: true, de: 'envio' } : { frete: r.frete, de: 'envio' }; if (!r.irmas.length) return sozinha;
      /* o carrinho: um envio, várias vendas (a linha que veio direto do ML guarda o número do carrinho na loja) */
      const irmas = [...await linhasDe([...new Set(r.irmas.concat(loja.get(v)))])].filter(([k]) => k !== v && r.irmas.includes(k)); if (!irmas.length) return sozinha;
      if (irmas.some(([k, ls]) => jaLeva(ls) > 0 || daFatura(k) > 0 || num((livro.get(k) || {}).frete) > 0)) return r.flex ? { flex: true, motoboy: 0, de: 'carrinho' } : { frete: 0, de: 'carrinho' };
      const grupo = [[v, linhas]].concat(irmas.filter(([, ls]) => ls.some(semFrete))).sort((a, b) => (a[0] < b[0] ? -1 : 1)), partes = r.flex ? null : repartir(r.frete, grupo.map(([, ls]) => ({ valor_produto: valorDe(ls) })));
      if (r.flex && !(motoboy >= 0)) return sozinha;
      grupo.forEach(([k, ls], i) => antes.set(k, Object.assign({ dia: diaDe(ls[0]), de: 'carrinho', em: hoje, n: 1 }, r.flex ? { flex: true, motoboy: cent(motoboy / grupo.length) } : { frete: partes[i] })));
      const x2 = antes.get(v); return r.flex ? { flex: true, motoboy: x2.motoboy, de: x2.de } : { frete: x2.frete, de: x2.de };
    }

    for (let i = 0; i < fila.length && !res.parou; i += LOTE) {
      const lote = fila.slice(i, i + LOTE), linhas = await linhasDe([...new Set(lote.map((v) => loja.get(v)))]), fichas = new Map(), mudam = [];
      for (const [n, v] of lote.entries()) {
        if (agora() >= prazo) { res.parou = 'o tempo desta rodada acabou'; res.restam = fila.length - i - n; break; }
        const ls = linhas.get(v) || [], faltam = ls.filter(semFrete); if (!faltam.length) continue;
        let r = null;
        try { r = await saber(v, ls); if (r) seguidas = 0; } catch (e) {
          if (e instanceof Parar) { res.parou = e.message; res.restam = fila.length - i - n; break; }
          if (!(e instanceof Falhou)) throw e;
          res.sem_resposta++; fichas.set(v, { dia: dia.get(v), falhou: e.message, em: hoje, n: tentou(v) + 1 });
          if (++seguidas >= 10) { res.parou = 'o Mercado Livre não respondeu 10 vendas seguidas (' + e.message + ')'; res.restam = fila.length - i - n - 1; break; }
          continue;
        }
        if (!r) { res.esperam++; continue; }
        if (r.motivo) { res.motivos[r.motivo] = (res.motivos[r.motivo] || 0) + 1; res.esperam++; fichas.set(v, { dia: dia.get(v), motivo: r.motivo, em: hoje, n: tentou(v) + 1 }); continue; }
        if (r.flex && !(motoboy >= 0)) { res.esperam++; continue; }
        if (r.de !== 'fatura') fichas.set(v, Object.assign({ dia: dia.get(v), em: hoje, n: 1, de: r.de }, r.flex ? Object.assign({ flex: true }, r.motoboy != null ? { motoboy: r.motoboy } : {}) : { frete: r.frete }));
        /* o que a venda já leva noutra linha (de outro pedido, ou desta mesma rodada que caiu no meio) sai do total: só o resto é repartido (Codex #2168) */
        const total = r.flex ? (r.motoboy != null ? r.motoboy : motoboy) : r.frete, resto = Math.min(total, Math.max(0, cent(total - jaLeva(ls))));
        res[r.flex ? 'flex' : resto > 0 ? 'com_frete' : 'sem_cobranca']++;
        mudam.push(...novas(faltam, { frete: resto, estado: r.flex ? 'sem_dado' : 'final' }));
      }
      for (const [k, x] of antes) if (!fichas.has(k)) fichas.set(k, x);   /* a parte da irmã entra no livro junto: caindo aqui, ninguém paga o envio inteiro */
      antes.clear(); for (const [k, x] of fichas) livro.set(k, x);
      if (mudam.length) (o.guardarAntes || ((t) => fs.appendFileSync(path.join(o.CACHE_DIR, '_ml-frete-antes.jsonl'), t)))(mudam.map((m) => JSON.stringify({ em: new Date(agora()).toISOString(), empresa: o.empresa, antes: m.antes, depois: m.depois })).join('\n') + '\n');
      if (fichas.size) anotar(o.CACHE_DIR, fichas);
      /* (a direta que leva zero divide o número da loja com a que leva: o livro do Flex é por número da loja, e zerar tiraria o motoboy da outra) */
      const divididas = [...fichas].filter(([k, x]) => x.flex && x.motoboy != null && (x.motoboy > 0 || loja.get(k) === k)).map(([k, x]) => ({ venda: loja.get(k) || k, dia: x.dia, motoboy: x.motoboy, repasse: null, estorno: null, frete: x.motoboy, estado: 'sem_dado', a_gravar: true }));
      if (divididas.length) FLEX.anotar(o.CACHE_DIR, divididas);
      for (const m of mudam) {
        const r = await o.supaReq(o.empresa, 'PATCH', base + '&id=eq.' + encodeURIComponent(m.antes.id), m.depois);
        let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
        if (!Array.isArray(l)) res.falhas++; else if (!l.length) res.sumiram++;   /* sumiu: o dia foi refeito no meio, e o motor já leu o livro */
        else { res.mudadas++; if (m.antes.margem == null && m.depois.margem != null) { res.voltaram_pra_conta++; res.lucro = cent(res.lucro + m.depois.margem); } }
        await dorme(60);
      }
    }
    return res;
  }

  const arqFeito = path.join(o.CACHE_DIR, '_ml-frete.json'), MOTIVO = { cancelada: 'cancelada(s) no Mercado Livre', sem_envio: 'sem envio do Mercado Livre', transportadora: 'por transportadora da loja', sem_valor: 'sem o valor do envio', nao_achou: 'que o Mercado Livre não achou', esperando_a_fatura: 'esperando a fatura' };
  const texto = (r) => r.vendas + ' venda(s) do ML sem frete · ' + r.com_frete + ' com frete · ' + r.sem_cobranca + ' sem frete a pagar · ' + r.flex + ' do Flex · ' + r.voltaram_pra_conta + ' linha(s) de volta à conta (lucro R$ ' + r.lucro.toFixed(2).replace('.', ',') + ')'
    + Object.entries(r.motivos).map(([k, n]) => ' · ' + n + ' ' + (MOTIVO[k] || k)).join('') + (r.sem_resposta ? ' · ' + r.sem_resposta + ' sem resposta' : '') + (r.restam ? ' · faltam ' + r.restam : '');
  /* a rodada inteira → o texto da etapa; lança se algo ficou pra trás */
  async function rodar(q) {
    const hoje = hojeSP(), r = await acertar({ de: mais(hoje, -VOLTA_DIAS), ate: hoje, minutos: (q && q.minutos) || 20 });
    if (r.ocupado) return 'já está rodando nesta empresa';
    if (!r.parou && !r.falhas) gravarAtomico(arqFeito, JSON.stringify({ regra: REGRA, em: new Date(agora()).toISOString(), resumo: r }));
    if (r.falhas || (r.parou && !/tempo/.test(r.parou))) throw new Error((r.falhas ? r.falhas + ' linha(s) não gravada(s) — ' : '') + (r.parou ? r.parou + ' — ' : '') + texto(r));
    return texto(r);
  }
  const jaRodou = () => { try { return JSON.parse(fs.readFileSync(arqFeito, 'utf8')).regra === REGRA; } catch (e) { return false; } };
  return { empresa: o.empresa, acertar, rodar, jaRodou, depois: o.depois || null };
}

function registrar(peca) { _pecas.set(peca.empresa, peca); return peca; }
/* uma empresa depois da outra; a que falha não segura a próxima, e a madrugada continua de onde parou */
async function depoisDoDeploy() {
  const feito = {}, diz = (p, t) => { feito[p.empresa] = t; console.log('[frete do ML] ' + p.empresa + ': ' + t); };
  for (const p of _pecas.values()) {
    if (p.jaRodou()) continue;
    try { diz(p, await p.rodar({ minutos: 120 })); } catch (e) { diz(p, 'erro: ' + ((e && e.message) || e)); }
    if (p.depois) try { await p.depois(); } catch (e) { console.error('[frete do ML] ' + p.empresa + ', o Flex:', (e && e.message) || e); }   /* o repasse das que eram Flex */
  }
  return feito;
}
module.exports = { criar, perguntar, doLivro, naVendaDireta, anotar, sabida, registrar, depoisDoDeploy, REGRA, _limpar: () => _pecas.clear() };
