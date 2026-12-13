'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-saidas.js — 📊 RELATÓRIOS DO WMS · 10b: O QUE MAIS SAI (13/12/2026)

   O dono: "mapa de onde as caixas q mais saem e caminho q o estoquista mais percorre … pense td q da pra bolar e entregar de
   relatorio e dados e apresentar nessa tela de relatórios".

   As SAÍDAS são as separações do WMS (lib/galpao-estoque › separar): cada uma é uma linha 'separacao' no histórico da empresa
   DONA do produto (lib/galpao-historico) — { quando, sku, chave, nome, celulas: [{ endereco, antes, depois }], qtd, lista? }.
   Elas existem desde 05/12/2026 (os passos 1+2 do WMS): de antes disso não há saída registrada — o relatório diz.

   Aqui só a CONTA (pura; quem lê o histórico das duas empresas do galpão é a rota — lib/checkout/rotas-galpao-relatorios):
     desdeDe(dias, agora) → o começo do período: a meia-noite de Brasília de (hoje − (dias − 1)), em ISO | null (desde o começo)
     diaDe(iso)           → o dia de Brasília daquele instante ('2026-12-13') | ''
     somar(linhas, dona)  → as saídas de UMA empresa → { saidas: [{ sku, nome, endereco, vezes, unidades, ultima, empresa?,
                            empresa_nome? }], por_dia: { '2026-12-13': { vezes, unidades } }, listas, sem_lista, ignoradas }
                            `dona`: { id, nome } pra carimbar (o produto da vizinha, como no /localizacao-tudo) | null (o daqui)
     juntar(partes)       → as de várias empresas numa só (mais vezes primeiro; os dias em ordem, sem buraco)
   "Vezes" = quantas vezes alguém foi buscar aquele produto naquela posição (uma linha do histórico); "unidades" = quantas peças
   saíram. A linha que não dá pra ler (sem posição, sem quantidade) NÃO entra — e é CONTADA (`ignoradas`): número a menos calado é
   pior que o aviso.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const DIA_MS = 86400000;
const FUSO_MS = -3 * 3600000;   /* Brasília: UTC−3 o ano todo (sem horário de verão desde 2019) */
const DIAS_MAX = 366;
/* trava da série (100 anos): só pra data absurda não travar o laço. O "tudo" não corta o fim (Codex, 13/12/2026) */
const SERIE_MAX = 36600;

/* o dia de Brasília de um instante → 'AAAA-MM-DD' ('' quando não é data) */
function diaDe(iso) {
  const t = typeof iso === 'number' ? iso : Date.parse(String(iso || ''));
  return isFinite(t) ? new Date(t + FUSO_MS).toISOString().slice(0, 10) : '';
}
/* os dias pedidos, limpos: 1 a DIAS_MAX | null (sem período: desde o começo) */
function diasDe(v) {
  const n = Math.floor(Number(v));
  return n >= 1 ? Math.min(n, DIAS_MAX) : null;
}
/* o começo do período de `dias` dias contando HOJE: a meia-noite de Brasília de (hoje − (dias − 1)) → ISO | null */
function desdeDe(dias, agora) {
  const n = diasDe(dias);
  if (n === null) return null;
  const t = Number(agora);
  if (!isFinite(t)) return null;
  const hoje = Date.parse(diaDe(t) + 'T00:00:00.000Z') - FUSO_MS;   /* a meia-noite de hoje em Brasília, em UTC */
  return new Date(hoje - (n - 1) * DIA_MS).toISOString();
}
/* quantas peças saíram numa linha: o `qtd` dela; sem ele, o que a posição perdeu (antes − depois) | 0 (não dá pra saber) */
function qtdDa(l, c) {
  const q = Number(l.qtd);
  if (q > 0 && isFinite(q)) return q;
  const a = Number(c.antes), d = Number(c.depois);
  return c.antes != null && c.depois != null && isFinite(a) && isFinite(d) && a > d ? a - d : 0;
}

function somar(linhas, dona) {
  const por = new Map(), porDia = {}, listas = new Set();
  let semLista = 0, ignoradas = 0;
  const carimbo = dona && dona.id ? { empresa: String(dona.id), empresa_nome: String(dona.nome || dona.id) } : null;
  for (const l of Array.isArray(linhas) ? linhas : []) {
    if (!l || l.tipo !== 'separacao') continue;
    const c = Array.isArray(l.celulas) ? l.celulas[0] : null;
    const endereco = c && typeof c.endereco === 'string' ? c.endereco.trim().toUpperCase() : '';
    const chave = String(l.chave || l.sku || '').trim().toUpperCase();
    const qtd = c ? qtdDa(l, c) : 0;
    const dia = diaDe(l.quando);
    if (!endereco || !chave || !qtd || !dia) { ignoradas++; continue; }
    const k = chave + '|' + endereco;
    let r = por.get(k);
    if (!r) { r = Object.assign({ sku: String(l.sku || chave), nome: null, endereco, vezes: 0, unidades: 0, ultima: '' }, carimbo); por.set(k, r); }
    r.vezes++; r.unidades += qtd;
    if (String(l.quando) >= r.ultima) { r.ultima = String(l.quando); if (l.nome) r.nome = String(l.nome); if (l.sku) r.sku = String(l.sku); }
    else if (!r.nome && l.nome) r.nome = String(l.nome);
    const d = porDia[dia] || (porDia[dia] = { vezes: 0, unidades: 0 });
    d.vezes++; d.unidades += qtd;
    if (l.lista) listas.add(String(l.lista)); else semLista++;
  }
  return { saidas: Array.from(por.values()), por_dia: porDia, listas: listas.size, sem_lista: semLista, ignoradas };
}

/* as partes (uma por empresa) numa só: as saídas juntas (a de mais vezes primeiro; no empate, a de mais unidades, depois a
   posição e o SKU — a ordem não muda de uma leitura pra outra), os dias somados e em ordem — `de`/`ate` (dias 'AAAA-MM-DD')
   fecham o período: o dia sem saída entra com zero (o gráfico não esconde o dia parado) */
function juntar(partes, de, ate) {
  const saidas = [], porDia = {};
  let listas = 0, semLista = 0, ignoradas = 0;
  for (const p of Array.isArray(partes) ? partes : []) {
    if (!p) continue;
    for (const s of p.saidas || []) saidas.push(s);
    for (const dia of Object.keys(p.por_dia || {})) {
      const d = porDia[dia] || (porDia[dia] = { vezes: 0, unidades: 0 });
      d.vezes += p.por_dia[dia].vezes; d.unidades += p.por_dia[dia].unidades;
    }
    listas += Number(p.listas) || 0; semLista += Number(p.sem_lista) || 0; ignoradas += Number(p.ignoradas) || 0;
  }
  saidas.sort((a, b) => b.vezes - a.vezes || b.unidades - a.unidades || (a.endereco < b.endereco ? -1 : a.endereco > b.endereco ? 1 : 0) ||
    (String(a.empresa || '') + '|' + a.sku < String(b.empresa || '') + '|' + b.sku ? -1 : 1));
  const dias = Object.keys(porDia).sort();
  const ini = /^\d{4}-\d{2}-\d{2}$/.test(String(de || '')) ? String(de) : dias[0], fim = /^\d{4}-\d{2}-\d{2}$/.test(String(ate || '')) ? String(ate) : dias[dias.length - 1];
  const serie = [];
  if (ini && fim && ini <= fim) {
    for (let t = Date.parse(ini + 'T00:00:00.000Z'), n = 0; t <= Date.parse(fim + 'T00:00:00.000Z') && n < SERIE_MAX; t += DIA_MS, n++) {
      const dia = new Date(t).toISOString().slice(0, 10), d = porDia[dia];
      serie.push({ dia, vezes: d ? d.vezes : 0, unidades: d ? d.unidades : 0 });
    }
  }
  return { saidas, por_dia: serie, listas, sem_lista: semLista, ignoradas };
}

module.exports = { desdeDe, diaDe, diasDe, somar, juntar, DIAS_MAX };
