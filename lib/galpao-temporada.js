'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/galpao-temporada.js — A TEMPORADA: O MESMO PERÍODO DO ANO PASSADO (18/12/2026 — passo 6d4 do norte do estoque,
   docs/NORTE-ESTOQUE-INTELIGENTE.md)

   O norte, 6d: "produto C que a previsão diz que vai virar A (festa, volta às aulas) é tratado como A antes de virar". A previsão do
   dashboard não enxerga data comemorativa (ela mistura o ritmo dos últimos 30 dias com a média do período — o que o giro já mostra):
   o sinal da temporada é o MESMO PERÍODO DO ANO PASSADO. O dono, 16/12: "Se vc quiser saber pra tratar janeiro, pega do dashboard
   da girassol e da good o q vendeu de itens" e "É só tem q ver se tem estoque ainda".

   A CONTA (de madrugada, dentro da etapa do giro — lib/galpao-giro):
     · a JANELA: os próximos DIAS_TEMPORADA dias, um ano antes (hoje 18/12/2026 → de 18/12/2025 a 16/01/2026). O 29/02 vira 28/02;
     · as vendas da janela, do histórico de vendas da empresa (o Supabase do dashboard, `vendas_historico` — lib/galpao-vendas): cada
       linha é um item do PEDIDO do Bling. O kit vem como kit e é desmontado nos produtos únicos (lib/galpao-kits › explodir, como no
       giro). O Full vai junto: no histórico não dá pra separar (o norte, decisão de 16/12);
     · as VISITAS (um pedido com o produto = uma visita, como no giro) e as PEÇAS de cada produto; a classe ABC por visitas e os
       números por dia pela MESMA conta do giro (lib/galpao-giro › classificar);
     · só fica o produto A ou B no ano passado que AINDA TEM ESTOQUE contado no galpão (fora a área de defeito) — o que vendeu mas não
       tem nada contado não ganha casa por temporada;
     · O HISTÓRICO TEM QUE TER O ANO PASSADO INTEIRO: o histórico começa em jan/2026 — a janela que começa antes do 1º dia guardado
       não é calculada (a conta com o período pela metade diria que o produto vende menos do que vendeu: número errado é pior que
       número ausente). Dita (`sem_ano_passado`), nunca vazia calada.
   O USO (`aplicar`): o produto cuja classe do ano passado é MELHOR que a de hoje (A > B > C > sem classe) passa a valer a do ano
   passado, com os números por dia do maior dos dois (visitas, peças, o maior pedido comum, o fluxo) — e vai marcado `temporada`
   ({ classe, classe_hoje, visitas_dia, pecas_dia }, pra a tela dizer o porquê). O produto que hoje já é igual ou melhor fica como
   está. Quem lê o giro (as 🏠 casas, o 📌 fixar, o 📥 onde guardar) já recebe a classe da temporada.

   janela(agoraMs, dias?) → { hoje, de, ate, dias }   (pura; os dias de São Paulo)
   contar(linhas, kits) → { pedidos, produtos: { SKU: { visitas, pecas, pecas_visita } }, sem_pedido, nao_sabidos }   (pura; `linhas`:
     [{ numero_pedido, sku, quantidade }])
   calcular({ linhas, kits, inicio, janela, comEstoque, volumeDe? }) → { ok: true, de, ate, inicio, sem_ano_passado?, motivo?, pedidos,
     classes, produtos: { SKU: { classe, visitas_dia, pecas_dia, pecas_visita_p95, fluxo_cm3_dia, volume_peca_cm3, volume_fonte } },
     sem_estoque, sem_pedido, nao_sabidos }   (pura; `comEstoque`: Set dos SKU com estoque)
   aplicar(produtosDoGiro, temporada) → { produtos, elevados }   (pura; não mexe no que recebe)
   lerVendidos({ empresa, agora, ler? }) → o que lib/galpao-kits lê: os vendidos dos últimos 90 dias E os da janela do ano passado (o kit
     vendido só na temporada também precisa ser desmontado)
   ═══════════════════════════════════════════════════════════════════════════════ */
const GK = require('./galpao-kits');

const DIAS_TEMPORADA = 30;
const DIA_MS = 86400000;
const RANK = { A: 0, B: 1, C: 2 };
const SEM_CLASSE = 3;
const MAX_EXEMPLOS = 20;
const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const chaveDe = (s) => String(s == null ? '' : s).trim().toUpperCase();
const numero = (x) => typeof x === 'number' && Number.isFinite(x);
const maior = (a, b) => (numero(a) && numero(b) ? Math.max(a, b) : numero(a) ? a : numero(b) ? b : null);
const rank = (c) => (c in RANK ? RANK[c] : SEM_CLASSE);

function janela(agoraMs, dias) {
  const n = Number(dias) >= 1 ? Math.floor(Number(dias)) : DIAS_TEMPORADA;
  const hoje = diaSP(Number.isFinite(agoraMs) ? agoraMs : Date.now());
  const [y, m, d] = hoje.split('-').map(Number);
  const de = String(y - 1).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' + String(m === 2 && d === 29 ? 28 : d).padStart(2, '0');
  const ate = new Date(Date.parse(de + 'T12:00:00Z') + (n - 1) * DIA_MS).toISOString().slice(0, 10);
  return { hoje, de, ate, dias: n };
}

/* AS VISITAS DO ANO PASSADO: as linhas do histórico juntas pelo pedido; o kit desmontado; o que não se sabe, dito */
function contar(linhas, kits) {
  const porPedido = new Map(), ns = { pedidos: 0, itens: 0, por_motivo: {}, exemplos: [] };
  let semPedido = 0;
  for (const l of Array.isArray(linhas) ? linhas : []) {
    if (!l || !chaveDe(l.sku)) continue;
    const ped = String(l.numero_pedido == null ? '' : l.numero_pedido).trim();
    if (!ped) { semPedido++; continue; }   /* (sem o pedido não dá pra contar a visita) */
    (porPedido.get(ped) || porPedido.set(ped, []).get(ped)).push(l);
  }
  const produtos = {};
  let pedidos = 0;
  for (const ls of porPedido.values()) {
    const doPedido = new Map();
    let falhou = false;
    for (const l of ls) {
      const x = GK.explodir(kits, l.sku, Number(l.quantidade) > 0 ? Number(l.quantidade) : 1);
      if (!x.sabido) {
        ns.itens++; falhou = true;
        ns.por_motivo[x.motivo] = (ns.por_motivo[x.motivo] || 0) + 1;
        if (ns.exemplos.length < MAX_EXEMPLOS && !ns.exemplos.some((e) => e.sku === chaveDe(l.sku))) ns.exemplos.push({ sku: chaveDe(l.sku), motivo: x.motivo });
        continue;
      }
      for (const p of x.itens) doPedido.set(p.sku, (doPedido.get(p.sku) || 0) + p.qtd);
    }
    if (falhou) ns.pedidos++;
    if (!doPedido.size) continue;
    pedidos++;
    for (const [sku, q] of doPedido) {
      const p = produtos[sku] || (produtos[sku] = { visitas: 0, pecas: 0, pecas_visita: [] });
      p.visitas++; p.pecas += q; p.pecas_visita.push(q);
    }
  }
  return { pedidos, produtos, sem_pedido: semPedido, nao_sabidos: ns };
}

function calcular(o) {
  const x = o || {}, jan = x.janela || {};
  const base = { ok: true, de: jan.de || null, ate: jan.ate || null, inicio: x.inicio || null };
  if (!x.inicio) return Object.assign(base, { sem_ano_passado: true, motivo: 'o histórico de vendas da empresa está vazio' });
  if (x.inicio > jan.de) return Object.assign(base, { sem_ano_passado: true, motivo: 'o histórico de vendas começa em ' + x.inicio + ': o mesmo período do ano passado (de ' + jan.de + ' a ' + jan.ate + ') não está inteiro nele' });
  const GG = require('./galpao-giro');
  const c = contar(x.linhas, x.kits);
  const cl = GG.classificar({ de: jan.de, ate: jan.ate, dias: jan.dias, dias_de_dado: jan.dias, pedidos: c.pedidos, full: 0, produtos: c.produtos, juntos: {}, nao_sabidos: c.nao_sabidos },
    { volumeDe: x.volumeDe });
  const comEstoque = x.comEstoque instanceof Set ? x.comEstoque : new Set();
  const produtos = {};
  let semEstoque = 0;
  for (const sku of Object.keys(cl.produtos)) {
    const p = cl.produtos[sku];
    if (p.classe !== 'A' && p.classe !== 'B') continue;
    if (!comEstoque.has(sku)) { semEstoque++; continue; }
    produtos[sku] = { classe: p.classe, visitas_dia: p.visitas_dia, pecas_dia: p.pecas_dia, pecas_visita_p95: p.pecas_visita_p95, fluxo_cm3_dia: p.fluxo_cm3_dia,
      volume_peca_cm3: p.volume_peca_cm3, volume_fonte: p.volume_fonte };
  }
  return Object.assign(base, { pedidos: c.pedidos, classes: cl.classes, produtos, sem_estoque: semEstoque, sem_pedido: c.sem_pedido, nao_sabidos: c.nao_sabidos });
}

function aplicar(produtosDoGiro, t) {
  const out = Object.assign({}, produtosDoGiro && typeof produtosDoGiro === 'object' ? produtosDoGiro : {});
  const tp = t && t.produtos && typeof t.produtos === 'object' ? t.produtos : {};
  let elevados = 0;
  for (const sku of Object.keys(tp)) {
    const s = tp[sku], g = out[sku] || null;
    if (!s || (s.classe !== 'A' && s.classe !== 'B') || rank(s.classe) >= rank(g && g.classe)) continue;   /* (só o A e o B do ano passado: o C não ganha nada) */
    out[sku] = Object.assign({}, g || { visitas: null, pecas: null, afins: [] }, {
      classe: s.classe,
      visitas_dia: maior(g && g.visitas_dia, s.visitas_dia), pecas_dia: maior(g && g.pecas_dia, s.pecas_dia),
      pecas_visita_p95: maior(g && g.pecas_visita_p95, s.pecas_visita_p95), fluxo_cm3_dia: maior(g && g.fluxo_cm3_dia, s.fluxo_cm3_dia),
      volume_peca_cm3: g && numero(g.volume_peca_cm3) ? g.volume_peca_cm3 : numero(s.volume_peca_cm3) ? s.volume_peca_cm3 : null,
      volume_fonte: g && numero(g.volume_peca_cm3) ? g.volume_fonte || null : numero(s.volume_peca_cm3) ? s.volume_fonte || null : null,
      temporada: { classe: s.classe, classe_hoje: g && g.classe ? g.classe : null, visitas_dia: numero(s.visitas_dia) ? s.visitas_dia : null, pecas_dia: numero(s.pecas_dia) ? s.pecas_dia : null },
    });
    elevados++;
  }
  return { produtos: out, elevados };
}

/* o que lib/galpao-kits desmonta: os vendidos dos últimos 90 dias e os da janela do ano passado. A janela que não lê não derruba os
   90 dias: vai dita (`temporada_erro`) */
async function lerVendidos(o) {
  const op = o || {}, ler = typeof op.ler === 'function' ? op.ler : (a) => require('./galpao-vendas').lerVendas(a);
  const agora = Number.isFinite(op.agora) ? op.agora : Date.now();
  const v = await ler({ empresa: op.empresa, agora });
  if (!v || v.ok !== true || !Array.isArray(v.linhas)) return v;
  const j = janela(agora);
  const t = await ler({ empresa: op.empresa, de: j.de, ate: j.ate });
  if (!t || t.ok !== true || !Array.isArray(t.linhas)) return Object.assign({}, v, { temporada_erro: (t && t.erro) || 'sem resposta' });
  return Object.assign({}, v, { linhas: v.linhas.concat(t.linhas), temporada: { de: j.de, ate: j.ate } });
}

module.exports = { DIAS_TEMPORADA, janela, contar, calcular, aplicar, lerVendidos };
