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
   da loja (o ML não sabe o que ela custou); a que o ML não mostra (403); o ML não achou ou não disse o valor; e o zero de venda recente que não é Flex — desde 02/03/2026 todo envio
   do ML tem custo (docs/ML-COBRANCAS.md), então zero ali é fatura que ainda não chegou.

   O CARRINHO: as vendas dele que têm o MESMO envio dividem o custo (as que estão sem frete); se uma já leva, as outras levam zero. No Flex cada envio
   é um motoboy: o do carrinho em partes iguais, e a parte (`motoboy`, só quando não é um inteiro) fica no livro, de onde o flex-historico-acerto e o motor a tiram.
   A VENDA é o número dela no ML: o da loja no pedido do Bling (que pode ser o do carrinho); na linha que veio direto do ML, o de `ML-<venda>`.

   O livro: <CACHE>/_ml_frete/AAAA-MM.json = { venda: { dia, frete | flex (e o motoboy, se dividido) | motivo, de, em, n, irmas? } } — sem dado de comprador. O motor o lê quando refaz o dia
   (backfill-motor, nos dois caminhos), então a venda não volta a "não sei". O que muda é guardado ANTES em `_ml-frete-antes.jsonl`; sem conseguir guardar, nada muda.

     criar({ empresa, CACHE_DIR, supaReq, readJson, garantirTokenML, fetch, depois?, pausaMs?, agora? }) → { acertar({ de, ate, minutos }), rodar({ minutos }) }
     registrar(peca) + depoisDoDeploy(): a 1ª rodada desta regra sai sozinha depois do deploy · doLivro(CACHE_DIR, de, ate, folga?) → Map ·
     naVendaDireta(pendentes, livro, motoboy, fatura): a venda que o motor acrescenta direto do ML usa o livro quando a fatura e o envio não disseram */
const fs = require('fs'), path = require('path');
const { novas } = require('./flex-historico-acerto'), { motoboyDe } = require('./flex-repasse-mp'), { repartir } = require('./magalu-historico-acerto');
const { gravarAtomico } = require('../escrita-atomica'), { disse } = require('../ads-coleta');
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
/* a fatura chegou depois da resposta e pôs o envio numa das vendas que o dividem: ele está pago lá, e esta leva zero (Codex #2168) */
const pagoNaIrma = (x, fatura) => !!x && Array.isArray(x.irmas) && x.irmas.some((k) => num((fatura || {})[k]) > 0);
/* pendentes: as vendas diretas do motor, com o frete já decidido (`fr`) — venda-direta-ml. A antiga sem linha na fatura e a que ninguém respondeu valem o livro */
function naVendaDireta(pendentes, livro, motoboy, fatura) {
  for (const p of pendentes) {
    const x = livro.get(String(p.oid)), de = (p.fr || {}).freFonte; if (!sabida(x) || x.de === 'outra_linha') continue;   /* o zero da outra linha só vale com ela presente: quem confere é a madrugada */
    /* o envio que a irmã do Bling já leva: quando ele foi DIVIDIDO, ela leva só a parte dela, e esta tem a sua (Codex #2168) */
    const semSaber = de === 'fatura_sem_frete' || de === 'nao_sei' || (de === 'envio_no_bling' && x.de === 'carrinho');
    if (x.flex) { if ((semSaber || de === 'envio_sem_custo') && motoboy >= 0) p.fr = { frete: num(x.motoboy) != null ? num(x.motoboy) : motoboy, freFonte: 'flex_motoboy' }; } else if (semSaber) p.fr = { frete: pagoNaIrma(x, fatura) ? 0 : num(x.frete), freFonte: 'envio' };
  }
}

/* ── o Mercado Livre ── */
class Parar extends Error {}   /* o ML pediu pausa ou recusou o login: a rodada para aqui */
class Falhou extends Error {}  /* não respondeu ESTA venda: tenta na próxima rodada */
class Negou extends Error {}   /* (29/12) respondeu que NÃO mostra esta venda (403 e os outros 4xx): é resposta, não queda. Pergunta de novo só de tempos em tempos */
/* 31/12/2026 — a resposta PARCIAL (HTTP 206: o ML responde, e avisa que falta um pedaço). As mesmas 5 vendas (2 na Girassol, 3 na GOOD) voltavam "sem
   resposta" toda madrugada. O que falta pode ser o que esta conta nem usa: a parcial vale quando traz o que se lê dela; senão o texto diz O QUE faltou
   e o que o ML diz que falta (`diz`: o cabeçalho X-Content-Missing dele). A venda sem número de carrinho só vale se ele disser o que falta e não for
   isso: o envio dividido sairia inteiro nesta. A lista do carrinho e o custo, pela metade, não valem nunca: seria dividir errado, ou um zero que não é zero */
const faltaNaVenda = (x, diz) => (x.id == null ? 'o número da venda' : typeof x.status !== 'string' || !x.status ? 'a situação da venda' : x.status === 'cancelled' ? '' : !x.shipping || x.shipping.id == null ? 'o envio'
  : x.pack_id == null && (!diz || /pack/i.test(diz)) ? 'o carrinho' : '');
const faltaNoEnvio = (x) => (!((x.logistic || {}).mode || x.mode) ? 'a modalidade do envio' : !((x.logistic || {}).type || x.logistic_type) ? 'o tipo do envio' : '');
/* a venda → { flex, pacote, envios: [{ custo, irmas (os outros números deste envio) }] } | { motivo }; `get` é o transporte (só GET, com ritmo). Com `op.flex`, o envio do Flex traz também a resposta
   dele e a do custo (`envio`, `custos`): é de onde sai o que o ML paga à loja (lib/checkout/flex-repasse-envio) */
async function perguntar(get, nl, op) {
  const pedir = async (rota, falta) => {
    let r = null; try { r = await get({ metodo: 'GET', url: API + rota }); } catch (e) { throw new Falhou(String((e && e.message) || e).slice(0, 80)); }
    const s = r && r.status;
    if (s === 200 && ehObj(r.body)) return r.body;
    if (s === 206) {
      const diz = String(r.faltando || '').replace(/[^\w .,-]/g, ''), f = !ehObj(r.body) ? 'nada' : typeof falta === 'function' ? falta(r.body, diz) : falta;
      if (!f) return r.body; throw new Falhou((f === 'nada' ? 'HTTP 206 vazio' : 'HTTP 206 sem ' + f) + (diz ? ' (o ML diz que falta: ' + diz.slice(0, 60) + ')' : ''));
    }
    if (s === 404) return null;
    if (s === 429 || s === 401) throw new Parar(s === 429 ? 'o Mercado Livre pediu pausa (429)' : 'o Mercado Livre recusou o login (401)');
    if (s >= 400 && s < 500 && s !== 408) throw new Negou('HTTP ' + s + disse(r.body));
    throw new Falhou(s ? 'HTTP ' + s : 'sem resposta');
  };
  let vendas = [], pacote = null; const v = await pedir('/orders/' + nl, faltaNaVenda);
  if (v) { vendas = [v]; pacote = v.pack_id != null && String(v.pack_id) !== nl ? String(v.pack_id) : null; } else {   /* o Bling guarda o número do carrinho */
    const c = await pedir('/packs/' + nl, 'a lista do carrinho'); if (!c || !Array.isArray(c.orders) || !c.orders.length) return { motivo: 'nao_achou' };
    for (const x of c.orders) { const y = await pedir('/orders/' + String((x && x.id) || x), faltaNaVenda); if (!y) return { motivo: 'nao_achou' }; vendas.push(y); }
  }
  const valem = vendas.filter((x) => String(x.status || '') !== 'cancelled'); if (!valem.length) return { motivo: 'cancelada' };
  const envios = new Map(); let total = 0, flex = 0;
  for (const x of valem) { if (!x.shipping || x.shipping.id == null) return { motivo: 'sem_envio' }; const k = String(x.shipping.id), e = envios.get(k) || { custo: 0, irmas: [] }; envios.set(k, e); if (String(x.id) !== nl) e.irmas.push(String(x.id)); }
  for (const [id, este] of envios) {
    const e = await pedir('/shipments/' + id, faltaNoEnvio); if (!e) return { motivo: 'nao_achou' };
    const lg = e.logistic || {}, modo = lg.mode || e.mode, tipo = lg.type || e.logistic_type;
    if (modo && modo !== 'me2') return { motivo: 'transportadora' };
    if (!tipo) return { motivo: 'sem_valor' };
    if (tipo === 'self_service') { flex++; if (op && op.flex) { este.envio = e; este.custos = await pedir('/shipments/' + id + '/costs', 'o custo inteiro'); } continue; }
    const c = await pedir('/shipments/' + id + '/costs', 'o custo inteiro'), quem = c && Array.isArray(c.senders) ? c.senders : [], eu = valem[0].seller && valem[0].seller.id;
    if (quem.length > 1 && eu == null) throw new Falhou('a venda veio sem a loja, e o envio tem mais de um remetente');   /* (Codex #2617) não é "sem o valor": pergunta de novo na próxima noite */
    const s = quem.length === 1 ? quem[0] : quem.find((x) => x && eu != null && String(x.user_id) === String(eu));
    if (!s || typeof s.cost !== 'number' || !(s.cost >= 0)) return { motivo: 'sem_valor' };
    este.custo = s.cost; total = cent(total + s.cost);
  }
  if (flex && flex !== envios.size) return { motivo: 'sem_valor' };
  if (pacote && (flex || total > 0)) {   /* só a que tem o MESMO envio divide: o carrinho pode sair em mais de um (Codex #2168) */
    const c = await pedir('/packs/' + pacote, 'a lista do carrinho'); if (!c || !Array.isArray(c.orders)) return { motivo: 'nao_achou' };
    for (const x of c.orders) { const k = String((x && x.id) || x); if (k === nl) continue; const y = await pedir('/orders/' + k, faltaNaVenda); if (!y) return { motivo: 'nao_achou' }; const e = y.shipping && envios.get(String(y.shipping.id)); if (e && String(y.status || '') !== 'cancelled') e.irmas.push(k); }
  }
  return { flex: flex > 0, pacote, envios: [...envios.values()] };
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
    const hoje = hojeSP(), res = { de, ate, vendas: 0, da_fatura: 0, do_livro: 0, perguntadas: 0, com_frete: 0, sem_cobranca: 0, flex: 0, motivos: {}, recusas: {}, sem_resposta: 0, esperam: 0, restam: 0, mudadas: 0, sumiram: 0, falhas: 0, voltaram_pra_conta: 0, lucro: 0 };
    const motoboy = motoboyDe(o.readJson(path.join(o.CACHE_DIR, '_config-fiscal.json'), {})), fatura = (await require('../ml-billing-mapa').mapas(o.CACHE_DIR)).fre || {}, livro = doLivro(o.CACHE_DIR, de, ate), livroFlex = require('./flex-repasse-livro').vendasDe(o.CACHE_DIR, de, ate);
    const daFatura = (v) => (Object.prototype.hasOwnProperty.call(fatura, v) ? num(fatura[v]) : null);
    const achadas = (await ler('&data_venda=gte.' + de + '&data_venda=lte.' + ate + '&or=(frete_fonte.is.null,frete_fonte.eq.ausente)')).filter((l) => semFrete(l) && VENDA.test(nlDe(l)) && DIA.test(diaDe(l)));
    const dia = new Map(), loja = new Map(); for (const l of achadas) { dia.set(vendaDe(l), diaDe(l)); loja.set(vendaDe(l), nlDe(l)); }
    res.vendas = dia.size; if (!dia.size) return res;
    /* a que nunca foi perguntada primeiro; a que falhou vai pro fim da fila, pra não segurar as outras */
    const tentou = (v) => ((livro.get(v) || {}).n || 0), fila = [...dia.keys()].sort((a, b) => tentou(a) - tentou(b) || (dia.get(a) < dia.get(b) ? 1 : -1));
    let get = transporte(), seguidas = 0;
    let fichas = new Map(); const anota = (k, x) => { fichas.set(k, x); livro.set(k, x); };   /* o que se decide vale na hora pras irmãs do carrinho, e vai pro disco antes de a linha mudar */

    /* uma venda → { frete, de } | { flex, de } | { motivo } | null (deixa pra depois) */
    async function saber(v, linhas) {
      const f = daFatura(v); if (f != null) { res.da_fatura++; return { frete: f, de: 'fatura' }; }
      const x = livro.get(v); if (sabida(x) && (x.de !== 'outra_linha' || jaLeva(linhas) > 0)) {   /* a outra linha perdeu o frete: pergunta */
        res.do_livro++; return x.flex ? { flex: true, motoboy: num(x.motoboy), de: x.de } : { frete: pagoNaIrma(x, fatura) ? 0 : num(x.frete), de: x.de, irmas: x.irmas }; }
      if (jaLeva(linhas) > 0) return { frete: 0, de: 'outra_linha' };
      const recente = entre(dia.get(v), hoje) <= RECENTE_DIAS;
      if (x && x.motivo && entre(x.em, hoje) < (recente ? DE_NOVO.recente : DE_NOVO.antiga)) { res.motivos[x.motivo] = (res.motivos[x.motivo] || 0) + 1; return null; }
      if (res.perguntadas && res.perguntadas % 300 === 0) get = transporte();   /* o login do ML vale 6 h */
      res.perguntadas++; const r = await perguntar(get, v); if (r.motivo) return r;
      if (r.flex && !(motoboy >= 0)) return { flex: true };
      if (!r.flex && !r.envios.some((e) => e.custo > 0)) return recente && dia.get(v) >= TODO_ENVIO_TEM_CUSTO ? { motivo: 'esperando_a_fatura' } : { frete: 0, de: 'envio' };
      /* o carrinho: um envio, várias vendas (a linha que veio direto do ML guarda o número do carrinho na loja). Envio por envio: uma irmã já leva este → zero; senão, é
         dividido com as que também estão sem frete. O pedido do carrinho INTEIRO só conta se já leva: quem divide são as vendas */
      const outras = r.envios.flatMap((e) => e.irmas).concat(r.pacote || []), irmas = outras.length ? await linhasDe([...new Set(outras.concat(loja.get(v)))]) : new Map();
      /* (no Flex, o repasse pode ter coberto o motoboy da irmã: o frete dela é zero ou menos, e a entrega está paga lá — quem diz é o livro do Flex) */
      const noLivro = (x) => sabida(x) && (x.flex ? x.motoboy !== 0 : num(x.frete) > 0);
      const leva = (k) => k !== v && irmas.has(k) && (jaLeva(irmas.get(k)) > 0 || daFatura(k) > 0 || noLivro(livro.get(k)) || (r.flex && num((livroFlex.get(k) || {}).motoboy) > 0)); let meu = 0, dividido = false;
      for (const e of r.envios) {
        const valor = r.flex ? motoboy : e.custo; if (leva(r.pacote) || e.irmas.some(leva)) { dividido = true; continue; }
        const grupo = [[v, linhas]].concat(e.irmas.filter((k) => k !== v && irmas.has(k) && irmas.get(k).some(semFrete)).map((k) => [k, irmas.get(k)])).sort((a, b) => (a[0] < b[0] ? -1 : 1));
        const partes = repartir(valor, grupo.map(([, ls]) => ({ valor_produto: r.flex ? 1 : valorDe(ls) })));
        grupo.forEach(([k, ls], i) => { if (k === v) meu = cent(meu + partes[i]); else { dividido = true; anota(k, Object.assign({ dia: diaDe(ls[0]), de: 'carrinho', em: hoje, n: 1 }, r.flex ? { flex: true, motoboy: partes[i] } : { frete: partes[i], irmas: [v].concat(e.irmas).filter((q) => q !== k) })); } });
      }
      const de = dividido ? 'carrinho' : 'envio'; return r.flex ? Object.assign({ flex: true, de }, dividido || r.envios.length > 1 ? { motoboy: meu } : {}) : { frete: meu, de, irmas: r.envios.flatMap((e) => e.irmas) };
    }

    for (let i = 0; i < fila.length && !res.parou; i += LOTE) {
      const lote = fila.slice(i, i + LOTE), linhas = await linhasDe([...new Set(lote.map((v) => loja.get(v)))]), mudam = []; fichas = new Map();
      for (const [n, v] of lote.entries()) {
        if (agora() >= prazo) { res.parou = 'o tempo desta rodada acabou'; res.restam = fila.length - i - n; break; }
        const ls = linhas.get(v) || [], faltam = ls.filter(semFrete); if (!faltam.length) continue;
        let r = null;
        try { r = await saber(v, ls); if (r) seguidas = 0; } catch (e) {
          if (e instanceof Parar) { res.parou = e.message; res.restam = fila.length - i - n; break; }
          const negou = e instanceof Negou; if (!negou && !(e instanceof Falhou)) throw e;
          res.recusas[e.message] = (res.recusas[e.message] || 0) + 1;   /* o que o ML respondeu, contado: vai no texto da madrugada */
          if (negou) { res.motivos.negou = (res.motivos.negou || 0) + 1; res.esperam++; } else res.sem_resposta++;
          anota(v, Object.assign({ dia: dia.get(v), falhou: e.message, em: hoje, n: tentou(v) + 1 }, negou ? { motivo: 'negou' } : {}));
          if (++seguidas >= 10) { res.parou = 'o Mercado Livre não respondeu 10 vendas seguidas (' + e.message + ')'; res.restam = fila.length - i - n - 1; break; }
          continue;
        }
        if (!r) { res.esperam++; continue; }
        if (r.motivo) { res.motivos[r.motivo] = (res.motivos[r.motivo] || 0) + 1; res.esperam++; anota(v, { dia: dia.get(v), motivo: r.motivo, em: hoje, n: tentou(v) + 1 }); continue; }
        if (r.flex && !(motoboy >= 0)) { res.esperam++; continue; }
        if (r.de !== 'fatura') anota(v, Object.assign({ dia: dia.get(v), em: hoje, n: 1, de: r.de }, r.flex ? Object.assign({ flex: true }, r.motoboy != null ? { motoboy: r.motoboy } : {}) : Object.assign({ frete: r.frete }, r.irmas && r.irmas.length ? { irmas: r.irmas } : {})));
        /* o que a venda já leva noutra linha (de outro pedido, ou desta mesma rodada que caiu no meio) sai do total: só o resto é repartido (Codex #2168) */
        const total = r.flex ? (r.motoboy != null ? r.motoboy : motoboy) : r.frete, resto = Math.min(total, Math.max(0, cent(total - jaLeva(ls))));
        res[r.flex ? 'flex' : resto > 0 ? 'com_frete' : 'sem_cobranca']++;
        mudam.push(...novas(faltam, { frete: resto, estado: r.flex ? 'sem_dado' : 'final' }));
      }
      if (mudam.length) (o.guardarAntes || ((t) => fs.appendFileSync(path.join(o.CACHE_DIR, '_ml-frete-antes.jsonl'), t)))(mudam.map((m) => JSON.stringify({ em: new Date(agora()).toISOString(), empresa: o.empresa, antes: m.antes, depois: m.depois })).join('\n') + '\n');
      if (fichas.size) anotar(o.CACHE_DIR, fichas);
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

  const arqFeito = path.join(o.CACHE_DIR, '_ml-frete.json'), MOTIVO = { cancelada: 'cancelada(s) no Mercado Livre', sem_envio: 'sem envio do Mercado Livre', transportadora: 'por transportadora da loja', sem_valor: 'sem o valor do envio', nao_achou: 'que o Mercado Livre não achou', esperando_a_fatura: 'esperando a fatura', negou: 'que o Mercado Livre não mostra' };
  const texto = (r) => r.vendas + ' venda(s) do ML sem frete · ' + r.com_frete + ' com frete · ' + r.sem_cobranca + ' sem frete a pagar · ' + r.flex + ' do Flex · ' + r.voltaram_pra_conta + ' linha(s) de volta à conta (lucro R$ ' + r.lucro.toFixed(2).replace('.', ',') + ')'
    + Object.entries(r.motivos).map(([k, n]) => ' · ' + n + ' ' + (MOTIVO[k] || k)).join('') + (r.sem_resposta ? ' · ' + r.sem_resposta + ' sem resposta' : '') + (Object.keys(r.recusas).length ? ' [' + Object.entries(r.recusas).map(([m, n]) => m + ': ' + n).join(', ') + ']' : '') + (r.restam ? ' · faltam ' + r.restam : '');
  /* a rodada inteira → o texto da etapa; lança se algo ficou pra trás */
  async function rodar(q) {
    const hoje = hojeSP(), r = await acertar({ de: mais(hoje, -VOLTA_DIAS), ate: hoje, minutos: (q && q.minutos) || 20 });
    if (r.ocupado) return 'PULADO: já está rodando nesta empresa';
    if (!r.parou && !r.falhas) gravarAtomico(arqFeito, JSON.stringify({ regra: REGRA, em: new Date(agora()).toISOString(), resumo: r }));
    if (r.falhas || (r.parou && !/tempo/.test(r.parou))) throw new Error((r.falhas ? r.falhas + ' linha(s) não gravada(s) — ' : '') + (r.parou ? r.parou + ' — ' : '') + texto(r));
    return (r.parou || r.sem_resposta ? 'PARCIAL: ' : '') + texto(r);   /* o tempo da rodada acabou, ou o ML não respondeu por alguma: a próxima continua */
  }
  const jaRodou = () => { try { return JSON.parse(fs.readFileSync(arqFeito, 'utf8')).regra === REGRA; } catch (e) { return false; } };
  return { empresa: o.empresa, acertar, rodar, jaRodou, depois: o.depois || null };
}

function registrar(peca) { _pecas.set(peca.empresa, peca); return peca; }
/* uma empresa depois da outra; a que falha não segura a próxima, e a madrugada continua de onde parou */
async function depoisDoDeploy() {
  const feito = {}, diz = (p, t) => { feito[p.empresa] = t; console.log('[frete do ML] ' + p.empresa + ': ' + t); require('./rotinas-do-deploy').anotar('frete que faltava do Mercado Livre', p.empresa, t); };
  for (const p of _pecas.values()) {
    if (p.jaRodou()) continue;
    try { diz(p, await p.rodar({ minutos: 120 })); } catch (e) { diz(p, 'erro: ' + ((e && e.message) || e)); }
    if (p.depois) try { await p.depois(); } catch (e) { console.error('[frete do ML] ' + p.empresa + ', o Flex:', (e && e.message) || e); }   /* o repasse das que eram Flex */
  }
  return feito;
}
module.exports = { criar, perguntar, Parar, Falhou, Negou, vendaDe, doLivro, pagoNaIrma, naVendaDireta, anotar, sabida, registrar, depoisDoDeploy, REGRA, _limpar: () => _pecas.clear() };
