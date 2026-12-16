'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-giro.js — O GIRO E A CLASSE DE CADA PRODUTO ÚNICO (16/12/2026 — passo 6d do norte do estoque,
   docs/NORTE-ESTOQUE-INTELIGENTE.md)

   É a base de "o que sai muito fica embaixo e perto" (o dono, 15/12: "evitar cagada do funcionário guardando coisa em lugar alto,
   que sai mto"). Pra cada produto ÚNICO da empresa (o kit é virtual — o dono, 16/12: "Kit é virtual no bling"):
     · VISITAS: quantas vezes alguém foi buscar o produto pra um pedido (um pedido com 3 peças = 1 visita, 3 peças; o mesmo produto
       por dois kits no mesmo pedido = 1 visita). É por visita e não por peça porque o que cansa é ir buscar;
     · PEÇAS: quantas saíram; e as peças de UMA visita no percentil 95 (o "maior pedido comum" — o 6f dimensiona a casa por ele);
     · a CLASSE ABC por visitas: A = os que fazem os primeiros 80% das visitas, B até 95%, C o resto;
     · o FLUXO (cm³ por dia): as peças por dia × o volume de uma peça (a caixa master ÷ as peças dela, ou a peça na caixa dela, da
       tabela do Bling) — o que dimensiona a casa (6f). Sem o volume: sem fluxo (null, nunca zero).

   DE ONDE VÊM AS VISITAS: os pedidos CONFERIDOS no checkout da empresa (`conferidos.json`: o que a equipe separou e conferiu de
   verdade no galpão — guardado 30 dias). Não o histórico de vendas: nele a venda do Full (que sai do galpão do Mercado Livre, não
   do nosso) não dá pra separar, e contaria como visita que ninguém fez. E o Full que chegou a ser finalizado no checkout também sai
   (Codex #1363): o marcado no conferido (`full_ml`, desde 16/12) ou encerrado como Full despachado (`sync_resolvido`). O conferido guarda o item do PEDIDO (o kit inteiro): ele é
   desmontado nos produtos únicos pela composição dos kits (lib/galpao-kits › explodir, a etapa da madrugada antes desta).

   O QUE NÃO SE SABE é dito, nunca vira número: o item que não dá pra desmontar (o kit não lido ainda, sem a composição, o pai, o
   não achado) fica fora da conta e é contado em `nao_sabidos` (os pedidos e os itens, por motivo, com exemplos). Com menos de
   MIN_DIAS dias de conferidos, ninguém tem classe ainda ("—": pouco dado). O produto sem visita na janela não entra (não vira C:
   pode ser novo, ou ter chegado agora).

   contar(conferidos, kits, { agora, dias? }) → { de, ate, dias, pedidos, produtos: { SKU: { visitas, pecas, pecas_visita } },
     nao_sabidos: { pedidos, itens, por_motivo, exemplos } }   (pura)
   classificar(contagem, { volumeDe? }) → { …, produtos: { SKU: { visitas, visitas_dia, pecas, pecas_dia, pecas_visita_p95, classe,
     fluxo_cm3_dia, volume_peca_cm3, volume_fonte } }, classes: { A, B, C } }   (pura)
   criar({ CACHE_DIR, CONFERIDOS_FILE?, agora?, estoque? }) → { rodar, estado, ler } — a etapa da madrugada: grava `galpao-giro.json`
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const GK = require('./galpao-kits');

const ARQUIVO = 'galpao-giro.json';
const DIAS = 30;       /* (o checkout guarda os conferidos 30 dias — lib/checkout/arquivo-empresa › purgarConferidos) */
const MIN_DIAS = 14;   /* (o norte, 6d: "até ter 14 dias de dado") */
const CORTE_A = 0.8, CORTE_B = 0.95;
const MAX_EXEMPLOS = 20;
const DIA_MS = 86400000;
const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const chaveDe = (s) => String(s == null ? '' : s).trim().toUpperCase();
const objeto = (x) => !!(x && typeof x === 'object' && !Array.isArray(x));

/* o percentil 95 de uma lista de números (o valor da posição ⌈0,95·n⌉, sem interpolar) | null */
function p95(lista) {
  const v = (lista || []).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return v.length ? v[Math.min(v.length - 1, Math.ceil(0.95 * v.length) - 1)] : null;
}

/* A CONTA DOS CONFERIDOS. `conferidos`: { id: { conferido_em, itens: [{ sku, qtd }] } }; `kits`: o guardado de lib/galpao-kits */
function contar(conferidos, kits, op) {
  const o = op || {}, agora = Number.isFinite(o.agora) ? o.agora : Date.now();
  const dias = Number(o.dias) >= 1 ? Math.floor(Number(o.dias)) : DIAS;
  const ate = diaSP(agora), de = diaSP(Date.parse(ate + 'T12:00:00Z') - (dias - 1) * DIA_MS);
  const produtos = {}, ns = { pedidos: 0, itens: 0, por_motivo: {}, exemplos: [] };
  let pedidos = 0, primeiro = null, full = 0;
  for (const id of Object.keys(objeto(conferidos) ? conferidos : {})) {
    const c = conferidos[id];
    if (!objeto(c) || !Array.isArray(c.itens)) continue;
    const t = Date.parse(c.conferido_em);
    if (!Number.isFinite(t)) continue;
    const dia = diaSP(t);
    if (dia < de || dia > ate) continue;
    /* Codex #1363: a venda FULL do ML pode chegar a ser finalizada no checkout (lib/checkout/rotas-conferido) — ela sai do galpão do
       ML, não do nosso: não é visita. Marcada no conferido (`full_ml`) ou encerrada como Full despachado (`sync_resolvido`) */
    if (c.full_ml === true || c.sync_resolvido === 'full-ml-despachado') { full++; continue; }
    const doPedido = new Map();
    let falhou = false;
    for (const it of c.itens) {
      if (!it || !chaveDe(it.sku)) continue;
      const x = GK.explodir(kits, it.sku, Number(it.qtd) > 0 ? Number(it.qtd) : 1);
      if (!x.sabido) {
        ns.itens++; falhou = true;
        ns.por_motivo[x.motivo] = (ns.por_motivo[x.motivo] || 0) + 1;
        if (ns.exemplos.length < MAX_EXEMPLOS && !ns.exemplos.some((e) => e.sku === chaveDe(it.sku))) ns.exemplos.push({ sku: chaveDe(it.sku), motivo: x.motivo });
        continue;
      }
      for (const p of x.itens) doPedido.set(p.sku, (doPedido.get(p.sku) || 0) + p.qtd);
    }
    if (falhou) ns.pedidos++;
    if (!doPedido.size) continue;   /* (o pedido sem nenhum produto sabido não é visita a nada) */
    pedidos++;
    if (primeiro === null || dia < primeiro) primeiro = dia;
    for (const [sku, q] of doPedido) {
      const p = produtos[sku] || (produtos[sku] = { visitas: 0, pecas: 0, pecas_visita: [] });
      p.visitas++; p.pecas += q; p.pecas_visita.push(q);
    }
  }
  /* os dias de dado: do 1º dia com conferido na janela até hoje (a janela inteira quando o 1º está no começo dela) */
  const diasDeDado = primeiro ? Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(primeiro + 'T12:00:00Z')) / DIA_MS) + 1 : 0;
  return { de, ate, dias, dias_de_dado: diasDeDado, pedidos, full, produtos, nao_sabidos: ns };
}

/* A CLASSE E OS NÚMEROS POR DIA. `volumeDe(sku)` → { cm3, fonte } | null (o volume de uma peça) */
function classificar(cont, op) {
  const o = op || {}, volumeDe = typeof o.volumeDe === 'function' ? o.volumeDe : () => null;
  const d = cont.dias_de_dado, temDado = d >= MIN_DIAS;
  const lista = Object.keys(cont.produtos).map((sku) => [sku, cont.produtos[sku]]).sort((a, b) => b[1].visitas - a[1].visitas || (a[0] < b[0] ? -1 : 1));
  const total = lista.reduce((s, [, p]) => s + p.visitas, 0);
  const produtos = {}, classes = { A: 0, B: 0, C: 0 };
  let antes = 0;
  for (const [sku, p] of lista) {
    /* a classe pelo acumulado ANTES deste produto: o que começa dentro dos 80% é A (o que atravessa a linha ainda é A) */
    const classe = !temDado || !total ? null : antes / total < CORTE_A ? 'A' : antes / total < CORTE_B ? 'B' : 'C';
    antes += p.visitas;
    if (classe) classes[classe]++;
    let vol = null;
    try { vol = volumeDe(sku); } catch (e) { vol = null; }
    const cm3 = vol && Number(vol.cm3) > 0 ? Number(vol.cm3) : null;
    const pecasDia = d > 0 ? p.pecas / d : null;
    produtos[sku] = {
      visitas: p.visitas, visitas_dia: d > 0 ? Math.round((p.visitas / d) * 1000) / 1000 : null,
      pecas: p.pecas, pecas_dia: pecasDia === null ? null : Math.round(pecasDia * 1000) / 1000, pecas_visita_p95: p95(p.pecas_visita),
      classe, fluxo_cm3_dia: cm3 !== null && pecasDia !== null ? Math.round(cm3 * pecasDia) : null,
      volume_peca_cm3: cm3 === null ? null : Math.round(cm3), volume_fonte: cm3 === null ? null : vol.fonte || null,
    };
  }
  return { de: cont.de, ate: cont.ate, dias: cont.dias, dias_de_dado: d, com_classe: temDado, pedidos: cont.pedidos, full: cont.full || 0, visitas: total, produtos, classes, nao_sabidos: cont.nao_sabidos };
}

/* o arquivo → { ok, dados } | { ok: false, erro } (o que não existe: { ok: true, dados: null }) */
function lerArquivo(dir) {
  let txt;
  try { txt = fs.readFileSync(path.join(dir, ARQUIVO), 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, dados: null } : { ok: false, erro: 'não deu pra ler o giro (' + ((e && e.message) || e) + ')' }; }
  try { const j = JSON.parse(txt); return objeto(j) && objeto(j.produtos) ? { ok: true, dados: j } : { ok: false, erro: 'o arquivo do giro está num formato desconhecido' }; }
  catch (e) { return { ok: false, erro: 'o arquivo do giro está ilegível' }; }
}

function criar(o) {
  if (!o || !o.CACHE_DIR) throw new Error('lib/galpao-giro: falta CACHE_DIR');
  const dir = o.CACHE_DIR, arqConf = o.CONFERIDOS_FILE || path.join(dir, 'conferidos.json');
  const agora = typeof o.agora === 'function' ? o.agora : () => Date.now();
  const estoque = () => o.estoque || require('./galpao-estoque').criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const GCAT = require('./galpao-catalogo');
  let ultima = null;

  /* o volume de uma peça: a caixa master conhecida do produto (a medida ÷ as peças por caixa) ou a medida da peça na tabela do Bling */
  function volumes(skus) {
    let cx = null;
    try { cx = estoque().caixasDe(skus); } catch (e) { cx = null; }
    const caixas = cx && cx.ok && objeto(cx.caixas) ? cx.caixas : {};
    return (sku) => {
      const c = caixas[sku];
      if (c && c.medida && Number(c.por_caixa) > 0) {
        const v = ['l', 'a', 'p'].reduce((s, k) => s * Number(c.medida[k]), 1);
        if (v > 0) return { cm3: v / Number(c.por_caixa), fonte: 'caixa' };
      }
      /* (Codex #1363: a tabela compara o código exato — a chave aqui é em maiúsculas: sem achar assim, pelo ID do produto da tabela,
         achado sem olhar maiúsculas) */
      let m = null;
      try { m = GCAT.medidaDaPeca(dir, { codigo: sku }); } catch (e) { m = null; }
      if (!m) {
        try {
          const p = GCAT.produto(dir, sku), pr = p && p.ok && p.produto;
          const col = pr ? Object.keys(pr).find((c) => String(c).trim().toUpperCase() === 'ID') : null;
          if (col && pr[col] != null) m = GCAT.medidaDaPeca(dir, { id: String(pr[col]).trim() });
        } catch (e) { m = null; }
      }
      const v = m ? ['l', 'a', 'p'].reduce((s, k) => s * Number(m[k]), 1) : 0;
      return v > 0 ? { cm3: v, fonte: 'peca' } : null;
    };
  }

  async function rodar() {
    try { ultima = Object.assign(rodada(), { fim: new Date(agora()).toISOString() }); }
    catch (e) { ultima = { ok: false, erro: String((e && e.message) || e).slice(0, 300), fim: new Date(agora()).toISOString() }; }
    return ultima;
  }
  function rodada() {
    let conf;
    try { conf = JSON.parse(fs.readFileSync(arqConf, 'utf8')); } catch (e) { return { ok: false, erro: e && e.code === 'ENOENT' ? 'ainda não há pedido conferido nesta empresa' : 'não consegui ler os pedidos conferidos' }; }
    if (!objeto(conf)) return { ok: false, erro: 'os pedidos conferidos estão num formato desconhecido' };
    const k = GK.lerArquivo(dir);
    if (!k.ok) return { ok: false, erro: k.erro };
    const cont = contar(conf, k.dados, { agora: agora() });
    const r = classificar(cont, { volumeDe: volumes(Object.keys(cont.produtos)) });
    gravarAtomico(path.join(dir, ARQUIVO), JSON.stringify(Object.assign({ versao: 1, em: new Date(agora()).toISOString(), fonte: 'conferidos' }, r)));
    return { ok: true, de: r.de, ate: r.ate, dias_de_dado: r.dias_de_dado, com_classe: r.com_classe, pedidos: r.pedidos, full: r.full, visitas: r.visitas, produtos: Object.keys(r.produtos).length,
      classes: r.classes, nao_sabidos: { pedidos: r.nao_sabidos.pedidos, itens: r.nao_sabidos.itens, por_motivo: r.nao_sabidos.por_motivo } };
  }
  return { rodar, estado: () => ({ ok: true, ultima }), ler: () => lerArquivo(dir) };
}

/* a linha da etapa da madrugada */
function texto(r) {
  if (!r || typeof r !== 'object') return '✗ sem resposta';
  if (!r.ok) return '✗ ' + (r.erro || 'sem resposta');
  return r.pedidos + ' pedido(s) conferido(s) de ' + r.de + ' a ' + r.ate + ' (' + r.dias_de_dado + ' dia(s) de dado' + (r.full ? '; ' + r.full + ' do Full fora' : '') + '): ' + r.produtos + ' produto(s), ' + r.visitas + ' visita(s)' +
    (r.com_classe ? ' — A ' + r.classes.A + ', B ' + r.classes.B + ', C ' + r.classes.C : ' — sem classe ainda (menos de ' + MIN_DIAS + ' dias de dado)') +
    (r.nao_sabidos && r.nao_sabidos.itens ? ' · ' + r.nao_sabidos.itens + ' item(ns) de ' + r.nao_sabidos.pedidos + ' pedido(s) sem dar pra desmontar (fora da conta)' : '');
}

module.exports = { ARQUIVO, DIAS, MIN_DIAS, CORTE_A, CORTE_B, p95, contar, classificar, lerArquivo, criar, texto };
