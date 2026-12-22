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
       tabela do Bling) — o que dimensiona a casa (6f). Sem o volume: sem fluxo (null, nunca zero);
     · os que SAEM JUNTOS (a afinidade, 6d3): pra cada par de produtos, os pedidos com os dois ÷ os pedidos com um OU o outro (a medida
       dos WMS — o norte, seção 8). O par que sai junto fica com as casas perto (6f, 8b3): o pedido que leva os dois vira uma parada.
       Só conta o par com MIN_JUNTOS pedidos juntos ou mais (D15: menos que isso pode ser acaso); o kit desmontado conta (os produtos
       dele são separados juntos). Cada produto guarda os MAX_AFINS pares mais fortes.

   DE ONDE VÊM AS VISITAS: os pedidos CONFERIDOS no checkout da empresa (`conferidos.json`: o que a equipe separou e conferiu de
   verdade no galpão — guardado 30 dias). Não o histórico de vendas: nele a venda do Full (que sai do galpão do Mercado Livre, não
   do nosso) não dá pra separar, e contaria como visita que ninguém fez. E o Full que chegou a ser finalizado no checkout também sai
   (Codex #1363): o marcado no conferido (`full_ml`, desde 16/12) ou encerrado como Full despachado (`sync_resolvido`). O conferido guarda o item do PEDIDO (o kit inteiro): ele é
   desmontado nos produtos únicos pela composição dos kits (lib/galpao-kits › explodir, a etapa da madrugada antes desta).

   O QUE NÃO SE SABE é dito, nunca vira número: o item que não dá pra desmontar (o kit não lido ainda, sem a composição, o pai, o
   não achado) fica fora da conta e é contado em `nao_sabidos` (os pedidos e os itens, por motivo, com exemplos). Com menos de
   MIN_DIAS dias de conferidos, ninguém tem classe ainda ("—": pouco dado). O produto sem visita na janela não entra (não vira C:
   pode ser novo, ou ter chegado agora).

   22/12 — 📦 O PRODUTO EM MAIS DE UM VOLUME (docs/PRODUTO-VOLUMES.md; lib/galpao-volume): no estoque do galpão cada caixa 2+ é uma linha
   própria (`GH1T-PARTE2`), numa posição dela, e a lista de separação manda buscar cada uma. Pro giro, cada pedido com o produto é uma
   VISITA também a cada caixa dele, com as mesmas peças (`volumesDe(SKU)` → quantos volumes; a etapa passa o registro da empresa): a
   caixa 2 fica com a classe do produto (não vira "sem visita", que a 🔁 troca mandaria subir) e sai JUNTO dele (a afinidade: as casas
   perto). A CLASSE da caixa é a DO PRODUTO, herdada — não a da conta (Codex #1459: com as mesmas visitas, perto de um corte do ABC a
   caixa caía numa classe abaixo do produto): a caixa fica FORA do acumulado do ABC (ela não muda a classe de ninguém, e o total de
   visitas é o dos produtos), e depois recebe a classe do produto dela — também a da 🌦️ temporada (`contar` diz quem é caixa de quem em
   `caixas`; `herdarClasse`). O volume da caixa é o da medida informada dela (lib/produto-volumes-caixas); sem informar, sem fluxo (null). O registro dos
   volumes que não lê: o giro sai sem as caixas, e o resumo diz (`volumes_erro`).

   contar(conferidos, kits, { agora, dias?, volumesDe? }) → { de, ate, dias, pedidos, produtos: { SKU: { visitas, pecas, pecas_visita } },
     juntos: { SKU_A: { SKU_B: pedidos } } (o par na ordem do código, A < B), nao_sabidos: { pedidos, itens, por_motivo, exemplos } }   (pura)
   classificar(contagem, { volumeDe? }) → { …, produtos: { SKU: { visitas, visitas_dia, pecas, pecas_dia, pecas_visita_p95, classe,
     fluxo_cm3_dia, volume_peca_cm3, volume_fonte, afins: [{ sku, afinidade, juntos }] } }, classes: { A, B, C }, pares }   (pura)
   criar({ CACHE_DIR, CONFERIDOS_FILE?, agora?, estoque?, empresa?, lerVendas?, lerInicio?, ehDefeito? }) → { rodar, estado, ler } — a etapa
     da madrugada: grava `galpao-giro.json`

   18/12 (6d4) — A TEMPORADA (lib/galpao-temporada): com a `empresa`, a etapa lê também as vendas do MESMO PERÍODO DO ANO PASSADO (os
   próximos 30 dias, um ano antes — o histórico de vendas) e o produto que lá era A ou B, ainda tem estoque e hoje está abaixo disso
   passa a valer a classe do ano passado (marcado `temporada`). O que se grava em `produtos` já é a classe que vale — quem lê o giro não
   muda. A temporada que não lê (ou o ano passado que não está inteiro no histórico) NÃO derruba o giro dos conferidos: vai dita no
   resumo (`temporada`: { de, ate, inicio, elevados, … } | { erro } | { sem_ano_passado, motivo }).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const GK = require('./galpao-kits');

const ARQUIVO = 'galpao-giro.json';
const DIAS = 30;       /* (o checkout guarda os conferidos 30 dias — lib/checkout/arquivo-empresa › purgarConferidos) */
const MIN_DIAS = 14;   /* (o norte, 6d: "até ter 14 dias de dado") */
const CORTE_A = 0.8, CORTE_B = 0.95;
const MIN_JUNTOS = 10; /* (o norte, D15: "10 pedidos" juntos pra contar como afinidade — na janela dos conferidos, 30 dias) */
const MAX_AFINS = 10;  /* (os pares mais fortes de cada produto: o 6f olha o de maior afinidade) */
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
  const produtos = {}, juntos = {}, caixas = {}, ns = { pedidos: 0, itens: 0, por_motivo: {}, exemplos: [] };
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
    /* (22/12) 📦 cada caixa 2+ do produto em mais de um volume: a mesma visita, as mesmas peças */
    if (typeof o.volumesDe === 'function') for (const [sku, q] of [...doPedido]) { const n = Number(o.volumesDe(sku)); if (Number.isInteger(n) && n >= 2 && n <= 9) for (let i = 2; i <= n; i++) { doPedido.set(sku + '-PARTE' + i, q); caixas[sku + '-PARTE' + i] = sku; } }
    if (!doPedido.size) continue;   /* (o pedido sem nenhum produto sabido não é visita a nada) */
    pedidos++;
    if (primeiro === null || dia < primeiro) primeiro = dia;
    for (const [sku, q] of doPedido) {
      const p = produtos[sku] || (produtos[sku] = { visitas: 0, pecas: 0, pecas_visita: [] });
      p.visitas++; p.pecas += q; p.pecas_visita.push(q);
    }
    /* 6d3 — OS QUE SAEM JUNTOS: cada par de produtos do pedido, uma vez por pedido, guardado na ordem do código (o mesmo par vindo
       em outra ordem noutro pedido soma no mesmo lugar) */
    const doMesmo = [...doPedido.keys()].sort();
    for (let i = 0; i < doMesmo.length; i++) {
      for (let j = i + 1; j < doMesmo.length; j++) {
        const a = juntos[doMesmo[i]] || (juntos[doMesmo[i]] = {});
        a[doMesmo[j]] = (a[doMesmo[j]] || 0) + 1;
      }
    }
  }
  /* os dias de dado: do 1º dia com conferido na janela até hoje (a janela inteira quando o 1º está no começo dela) */
  const diasDeDado = primeiro ? Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(primeiro + 'T12:00:00Z')) / DIA_MS) + 1 : 0;
  return Object.assign({ de, ate, dias, dias_de_dado: diasDeDado, pedidos, full, produtos, juntos, nao_sabidos: ns }, Object.keys(caixas).length ? { caixas } : {});
}

/* A CLASSE E OS NÚMEROS POR DIA. `volumeDe(sku)` → { cm3, fonte } | null (o volume de uma peça) */
function classificar(cont, op) {
  const o = op || {}, volumeDe = typeof o.volumeDe === 'function' ? o.volumeDe : () => null;
  const d = cont.dias_de_dado, temDado = d >= MIN_DIAS;
  const lista = Object.keys(cont.produtos).map((sku) => [sku, cont.produtos[sku]]).sort((a, b) => b[1].visitas - a[1].visitas || (a[0] < b[0] ? -1 : 1));
  /* (22/12, Codex #1459) 📦 a caixa 2+ de um produto em mais de um volume fica FORA do ABC: herda a classe do produto (herdarClasse) */
  const cxs = objeto(cont.caixas) ? cont.caixas : {}, ehCaixa = (sku) => typeof cxs[sku] === 'string' && !!cont.produtos[cxs[sku]];
  const total = lista.reduce((s, [sku, p]) => s + (ehCaixa(sku) ? 0 : p.visitas), 0);
  /* 6d3 — A AFINIDADE de cada par: os pedidos com os dois ÷ os pedidos com um OU o outro (os com A + os com B − os com os dois).
     Só o par com MIN_JUNTOS pedidos juntos ou mais (D15); cada produto fica com os MAX_AFINS mais fortes */
  const afins = {}, jt = objeto(cont.juntos) ? cont.juntos : {};
  let pares = 0;
  for (const a of Object.keys(jt)) {
    for (const b of Object.keys(objeto(jt[a]) ? jt[a] : {})) {
      const n = jt[a][b], pa = cont.produtos[a], pb = cont.produtos[b];
      if (!(n >= MIN_JUNTOS) || !pa || !pb) continue;   /* (o par de um produto que não está na conta não tem com o que dividir) */
      const afinidade = Math.round((n / (pa.visitas + pb.visitas - n)) * 1000) / 1000;
      pares++;
      (afins[a] || (afins[a] = [])).push({ sku: b, afinidade, juntos: n });
      (afins[b] || (afins[b] = [])).push({ sku: a, afinidade, juntos: n });
    }
  }
  const maisForte = (x, y) => y.afinidade - x.afinidade || y.juntos - x.juntos || (x.sku < y.sku ? -1 : 1);
  const produtos = {}, classes = { A: 0, B: 0, C: 0 };
  let antes = 0;
  for (const [sku, p] of lista) {
    /* a classe pelo acumulado ANTES deste produto: o que começa dentro dos 80% é A (o que atravessa a linha ainda é A) */
    const cx = ehCaixa(sku);
    const classe = cx || !temDado || !total ? null : antes / total < CORTE_A ? 'A' : antes / total < CORTE_B ? 'B' : 'C';
    if (cx) antes -= p.visitas;   /* (a caixa não anda o acumulado: tira aqui o que a linha de baixo põe) */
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
      afins: (afins[sku] || []).sort(maisForte).slice(0, MAX_AFINS),
    };
  }
  herdarClasse(produtos, cxs);
  return Object.assign({ de: cont.de, ate: cont.ate, dias: cont.dias, dias_de_dado: d, com_classe: temDado, pedidos: cont.pedidos, full: cont.full || 0, visitas: total, produtos, classes, pares, nao_sabidos: cont.nao_sabidos },
    Object.keys(cxs).length ? { caixas: cxs } : {});
}

/* (22/12, Codex #1459) 📦 a caixa 2+ com a CLASSE DO PRODUTO dela (e a marca da temporada, se ele tem): muda o `produtos` recebido.
   `caixas` = { 'GH1T-PARTE2': 'GH1T' }. A caixa sem o produto na conta fica como está (sem classe) */
function herdarClasse(produtos, caixas) {
  if (!objeto(produtos) || !objeto(caixas)) return produtos;
  for (const cx of Object.keys(caixas)) {
    const b = produtos[caixas[cx]], c = produtos[cx];
    if (!objeto(b) || !objeto(c)) continue;
    c.classe = b.classe == null ? null : b.classe;
    c.do_volume = caixas[cx];
    if (b.temporada !== undefined) c.temporada = b.temporada; else delete c.temporada;
  }
  return produtos;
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
  const lerVendas = typeof o.lerVendas === 'function' ? o.lerVendas : (a) => require('./galpao-vendas').lerVendas(a);
  const lerInicio = typeof o.lerInicio === 'function' ? o.lerInicio : (a) => require('./galpao-vendas').lerInicio(a);
  const ehDefeito = typeof o.ehDefeito === 'function' ? o.ehDefeito : (e) => require('./galpao-planta').ehDefeito(e);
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
      /* (22/12) 📦 a caixa do produto em mais de um volume: a medida informada DELA (a caixa 2+ sem informar: sem volume — nunca o do
         produto inteiro); `undefined` = não é caso de caixa: a tabela do Bling, como sempre */
      let daCaixa;
      try { daCaixa = require('./produto-volumes-caixas').medidaDaPeca(dir, sku, () => undefined); } catch (e) { daCaixa = undefined; }
      if (daCaixa === null) return null;
      if (daCaixa) { const vc = ['l', 'a', 'p'].reduce((s, k) => s * Number(daCaixa[k]), 1); return vc > 0 ? { cm3: vc, fonte: 'caixa_volume' } : null; }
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

  /* 18/12 (6d4) — as vendas do mesmo período do ano passado (o que precisa de rede; a conta é na rodada) → { ok, janela, inicio,
     linhas? } | { ok: false, erro, janela } | null (sem a empresa: sem temporada) */
  async function lerTemporada() {
    if (!o.empresa) return null;
    const GT = require('./galpao-temporada'), jan = GT.janela(agora());
    try {
      const ini = await lerInicio({ empresa: o.empresa });
      if (!ini || ini.ok !== true) return { ok: false, janela: jan, erro: (ini && ini.erro) || 'sem resposta' };
      if (!ini.inicio || ini.inicio > jan.de) return { ok: true, janela: jan, inicio: ini.inicio || null, linhas: [] };   /* (o ano passado não está inteiro: nem lê) */
      const v = await lerVendas({ empresa: o.empresa, de: jan.de, ate: jan.ate, campos: ['numero_pedido', 'sku', 'quantidade'] });
      if (!v || v.ok !== true || !Array.isArray(v.linhas)) return { ok: false, janela: jan, erro: (v && v.erro) || 'sem resposta' };
      return { ok: true, janela: jan, inicio: ini.inicio, linhas: v.linhas };
    } catch (e) { return { ok: false, janela: jan, erro: String((e && e.message) || e).slice(0, 300) }; }
  }
  /* os produtos com estoque contado no galpão, fora a área de defeito → Set | null (não leu) */
  function comEstoque() {
    let r;
    try { r = estoque().resumo((e) => { try { return ehDefeito(e) !== true; } catch (x) { return true; } }); } catch (e) { r = null; }
    if (!r || !r.ok || !Array.isArray(r.produtos)) return null;
    return new Set(r.produtos.filter((p) => p && p.total > 0).map((p) => String(p.chave == null ? '' : p.chave).trim().toUpperCase()).filter(Boolean));
  }
  async function rodar() {
    try { const t = await lerTemporada(); ultima = Object.assign(rodada(t), { fim: new Date(agora()).toISOString() }); }
    catch (e) { ultima = { ok: false, erro: String((e && e.message) || e).slice(0, 300), fim: new Date(agora()).toISOString() }; }
    return ultima;
  }
  /* a temporada sobre o giro dos conferidos → { produtos (com a da temporada), resumo } */
  function comTemporada(t, kits, produtos) {
    if (!t) return { produtos, resumo: null };
    const j = t.janela || {}, base = { de: j.de || null, ate: j.ate || null };
    if (!t.ok) return { produtos, resumo: Object.assign(base, { erro: String(t.erro || 'sem resposta').slice(0, 300) }) };
    const GT = require('./galpao-temporada');
    let c;
    if (!t.inicio || t.inicio > j.de) c = GT.calcular({ inicio: t.inicio, janela: j });
    else {
      const ce = comEstoque();
      if (!ce) return { produtos, resumo: Object.assign(base, { erro: 'não consegui ler a contagem do galpão (quem ainda tem estoque)' }) };
      /* (o Codex, #1397) o volume de quem TEM ESTOQUE — o produto que no ano passado só saiu dentro de um kit não está nas linhas (o kit
         está): sem ele aqui, a caixa master medida dele não era carregada e ele ficava sem fluxo, fora das casas */
      c = GT.calcular({ linhas: t.linhas, kits, inicio: t.inicio, janela: j, comEstoque: ce, volumeDe: volumes([...ce].concat(Object.keys(produtos))) });
    }
    if (c.sem_ano_passado) return { produtos, resumo: Object.assign(base, { inicio: c.inicio, sem_ano_passado: true, motivo: c.motivo }) };
    const a = GT.aplicar(produtos, c);
    return { produtos: a.produtos, resumo: Object.assign(base, { inicio: c.inicio, pedidos: c.pedidos, produtos: Object.keys(c.produtos).length, elevados: a.elevados,
      sem_estoque: c.sem_estoque, sem_pedido: c.sem_pedido, nao_sabidos: { pedidos: c.nao_sabidos.pedidos, itens: c.nao_sabidos.itens } }) };
  }
  function rodada(t) {
    let conf;
    try { conf = JSON.parse(fs.readFileSync(arqConf, 'utf8')); } catch (e) { return { ok: false, erro: e && e.code === 'ENOENT' ? 'ainda não há pedido conferido nesta empresa' : 'não consegui ler os pedidos conferidos' }; }
    if (!objeto(conf)) return { ok: false, erro: 'os pedidos conferidos estão num formato desconhecido' };
    const k = GK.lerArquivo(dir);
    if (!k.ok) return { ok: false, erro: k.erro };
    /* (22/12) 📦 os volumes de cada produto (lib/produto-volumes): o que não lê não derruba o giro — sai sem as caixas, e dito */
    const vreg = require('./produto-volumes').ler(dir);
    const volumesDe = vreg.ok ? (s) => (vreg.skus[s] ? vreg.skus[s].volumes : 1) : undefined;
    const cont = contar(conf, k.dados, { agora: agora(), volumesDe });
    const r = classificar(cont, { volumeDe: volumes(Object.keys(cont.produtos)) });
    const tp = comTemporada(t, k.dados, r.produtos);
    r.produtos = tp.produtos;
    herdarClasse(r.produtos, r.caixas);   /* (22/12: a 🌦️ temporada elevou o produto — a caixa dele vai junto) */
    gravarAtomico(path.join(dir, ARQUIVO), JSON.stringify(Object.assign({ versao: 1, em: new Date(agora()).toISOString(), fonte: 'conferidos' }, r, tp.resumo ? { temporada: tp.resumo } : {})));
    return Object.assign({ ok: true, de: r.de, ate: r.ate, dias_de_dado: r.dias_de_dado, com_classe: r.com_classe, pedidos: r.pedidos, full: r.full, visitas: r.visitas, produtos: Object.keys(r.produtos).length,
      classes: r.classes, pares: r.pares, nao_sabidos: { pedidos: r.nao_sabidos.pedidos, itens: r.nao_sabidos.itens, por_motivo: r.nao_sabidos.por_motivo } }, tp.resumo ? { temporada: tp.resumo } : {},
      vreg.ok ? {} : { volumes_erro: String(vreg.erro).slice(0, 200) });
  }
  return { rodar, estado: () => ({ ok: true, ultima }), ler: () => lerArquivo(dir) };
}

/* a linha da etapa da madrugada */
function texto(r) {
  if (!r || typeof r !== 'object') return '✗ sem resposta';
  if (!r.ok) return '✗ ' + (r.erro || 'sem resposta');
  return r.pedidos + ' pedido(s) conferido(s) de ' + r.de + ' a ' + r.ate + ' (' + r.dias_de_dado + ' dia(s) de dado' + (r.full ? '; ' + r.full + ' do Full fora' : '') + '): ' + r.produtos + ' produto(s), ' + r.visitas + ' visita(s)' +
    (r.com_classe ? ' — A ' + r.classes.A + ', B ' + r.classes.B + ', C ' + r.classes.C : ' — sem classe ainda (menos de ' + MIN_DIAS + ' dias de dado)') +
    (Number.isFinite(r.pares) ? ' · ' + r.pares + ' par(es) que saem juntos (' + MIN_JUNTOS + '+ pedidos)' : '') +
    (r.nao_sabidos && r.nao_sabidos.itens ? ' · ' + r.nao_sabidos.itens + ' item(ns) de ' + r.nao_sabidos.pedidos + ' pedido(s) sem dar pra desmontar (fora da conta)' : '') +
    textoTemporada(r.temporada);
}
/* (22/12) 📦 os volumes dos produtos que não leram: dito na linha da etapa */
const textoVolumes = (r) => (r && r.ok && r.volumes_erro ? ' · ⚠️ os volumes dos produtos não leram (' + r.volumes_erro + '): as caixas 2+ ficaram sem giro nesta noite' : '');
/* (18/12, 6d4) o pedaço da temporada na linha da etapa */
function textoTemporada(t) {
  if (!t || typeof t !== 'object') return '';
  const per = t.de && t.ate ? ' (' + t.de + ' a ' + t.ate + ')' : '';
  if (t.erro) return ' · ⚠️ a temporada' + per + ' não leu: ' + t.erro;
  if (t.sem_ano_passado) return ' · temporada' + per + ': ainda sem o ano passado — ' + t.motivo;
  return ' · temporada' + per + ': ' + t.pedidos + ' pedido(s) no ano passado, ' + t.produtos + ' produto(s) A/B com estoque, ' + t.elevados + ' sobe(m) de classe' +
    (t.sem_estoque ? ' (' + t.sem_estoque + ' sem estoque, fora)' : '') + (t.nao_sabidos && t.nao_sabidos.itens ? ' · ' + t.nao_sabidos.itens + ' item(ns) do ano passado sem dar pra desmontar' : '') +
    (t.sem_pedido ? ' · ' + t.sem_pedido + ' linha(s) sem o número do pedido (fora)' : '');
}

module.exports = { ARQUIVO, DIAS, MIN_DIAS, CORTE_A, CORTE_B, MIN_JUNTOS, MAX_AFINS, p95, contar, classificar, herdarClasse, lerArquivo, criar, texto: (r) => texto(r) + textoVolumes(r) };
