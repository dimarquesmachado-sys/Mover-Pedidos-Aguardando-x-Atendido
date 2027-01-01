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
     juntar(partes, de, ate) → as de várias empresas numa só (mais vezes primeiro; os dias em ordem, sem buraco — do 1º ao
                            último dia, o do período pedido ou o que tem saída: dia com saída NUNCA fica fora da série)
   "Vezes" = quantas vezes alguém foi buscar aquele produto naquela posição (uma linha do histórico); "unidades" = quantas peças
   saíram. A linha que não dá pra ler (sem posição, sem quantidade) NÃO entra — e é CONTADA (`ignoradas`): número a menos calado é
   pior que o aviso.
   01/01/2027 (auditoria do GPT, GW09) — a linha INCOMPLETA que diz o produto é prova de que ele SAIU: sem ela, o 🧊 parado carimbava "nunca
   saiu" em produto separado ontem. Ela continua fora das `saidas` (não se sabe de onde saiu), e vai em `incompletas`: [{ sku, vezes, unidades,
   sem_qtd (linhas sem a quantidade), sem_dia (sem a data), ultima | null, empresa?, empresa_nome? }] — só quando há. A que não diz nem o
   produto fica só em `ignoradas`.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const DIA_MS = 86400000;
const FUSO_MS = -3 * 3600000;   /* Brasília: UTC−3 o ano todo (sem horário de verão desde 2019) */
const DIAS_MAX = 366;
/* a trava da série (100 anos): só pra data absurda não virar um laço de milhões de dias — NÃO é teto que corta (Codex, 13/12/2026:
   o "tudo" não perde o fim): acima disso a série sai sem o zero dos dias parados, com todos os dias que têm saída (ver juntar) */
const SERIE_MAX = 36600;

/* o dia de Brasília de um instante → 'AAAA-MM-DD' ('' quando não é data) */
function diaDe(iso) {
  const t = typeof iso === 'number' ? iso : Date.parse(String(iso || ''));
  const d = new Date(t + FUSO_MS);
  if (!isFinite(t) || isNaN(d.getTime())) return '';   /* (a data na beira do que o relógio conta: menos 3 h já não é data) */
  const s = d.toISOString();
  return /^\d{4}-\d{2}-\d{2}T/.test(s) ? s.slice(0, 10) : '';   /* (o ano de 4 algarismos: fora disso não é dia que a série conte) */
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
  const por = new Map(), porDia = {}, listas = new Set(), meias = new Map();
  let semLista = 0, ignoradas = 0;
  const carimbo = dona && dona.id ? { empresa: String(dona.id), empresa_nome: String(dona.nome || dona.id) } : null;
  for (const l of Array.isArray(linhas) ? linhas : []) {
    if (!l || l.tipo !== 'separacao') continue;
    const c = Array.isArray(l.celulas) ? l.celulas[0] : null;
    const endereco = c && typeof c.endereco === 'string' ? c.endereco.trim().toUpperCase() : '';
    const chave = String(l.chave || l.sku || '').trim().toUpperCase();
    const qtd = c ? qtdDa(l, c) : 0;
    const dia = diaDe(l.quando);
    if (!endereco || !chave || !qtd || !dia) {
      ignoradas++;
      if (!chave) continue;
      const m = meias.get(chave) || Object.assign({ sku: String(l.sku || chave), vezes: 0, unidades: 0, sem_qtd: 0, sem_dia: 0, ultima: null }, carimbo), q = qtd || qtdDa(l, {});
      meias.set(chave, m); m.vezes++; m.unidades += q;
      if (!q) m.sem_qtd++;
      if (!dia) m.sem_dia++; else if (!m.ultima || String(l.quando) > m.ultima) m.ultima = String(l.quando);
      continue;
    }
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
  return Object.assign({ saidas: Array.from(por.values()), por_dia: porDia, listas: listas.size, sem_lista: semLista, ignoradas }, meias.size ? { incompletas: Array.from(meias.values()) } : {});
}

/* as partes (uma por empresa) numa só: as saídas juntas (a de mais vezes primeiro; no empate, a de mais unidades, depois a
   posição e o SKU — a ordem não muda de uma leitura pra outra), os dias somados e em ordem — `de`/`ate` (dias 'AAAA-MM-DD')
   abrem o período pedido: o dia sem saída entra com zero (o gráfico não esconde o dia parado).
   A SÉRIE NUNCA CORTA UM DIA QUE TEM SAÍDA (Codex #1287: o teto de 367 dias deixava os dias mais novos do "tudo" fora dela, e a
   média, o pico e o período da tela não batiam com o total): vai do menor ao maior dia entre os do período e os que têm saída,
   do tamanho que for — a soma da série é sempre a das saídas. (A trava de 100 anos — SERIE_MAX — não corta: tira só o zero dos dias
   parados, pra data absurda de uma linha não virar um laço de milhões de dias.) */
function juntar(partes, de, ate) {
  const saidas = [], porDia = {}, meias = [];
  let listas = 0, semLista = 0, ignoradas = 0;
  for (const p of Array.isArray(partes) ? partes : []) {
    if (!p) continue;
    for (const s of p.saidas || []) saidas.push(s);
    for (const m of p.incompletas || []) meias.push(m);
    for (const dia of Object.keys(p.por_dia || {})) {
      const d = porDia[dia] || (porDia[dia] = { vezes: 0, unidades: 0 });
      d.vezes += p.por_dia[dia].vezes; d.unidades += p.por_dia[dia].unidades;
    }
    listas += Number(p.listas) || 0; semLista += Number(p.sem_lista) || 0; ignoradas += Number(p.ignoradas) || 0;
  }
  saidas.sort((a, b) => b.vezes - a.vezes || b.unidades - a.unidades || (a.endereco < b.endereco ? -1 : a.endereco > b.endereco ? 1 : 0) ||
    (String(a.empresa || '') + '|' + a.sku < String(b.empresa || '') + '|' + b.sku ? -1 : 1));
  const dias = Object.keys(porDia).sort();
  const meiaNoite = (dia) => Date.parse(dia + 'T00:00:00.000Z');
  /* (o dia que não existe não é dia: o mês 00 não é data, e o 31 de novembro o motor lê como 1º de dezembro — o texto tem que voltar
     igual, o que também recusa o que não tem a cara 'AAAA-MM-DD') */
  const diaValido = (v) => { const s = String(v || ''), t = meiaNoite(s); return isFinite(t) && new Date(t).toISOString().slice(0, 10) === s ? s : ''; };
  const menor = (a, b) => (!a ? b : !b ? a : a < b ? a : b), maior = (a, b) => (!a ? b : !b ? a : a > b ? a : b);
  const ini = menor(diaValido(de), dias[0] || ''), fim = maior(diaValido(ate), dias[dias.length - 1] || '');
  const serie = [];
  if (ini && fim) {
    const t0 = meiaNoite(ini), n = Math.round((meiaNoite(fim) - t0) / DIA_MS) + 1;   /* (o período pedido ao contrário e sem saída: nenhum dia) */
    /* a data absurda (o relógio errado gravado numa linha): em vez de um laço de milhões de dias, a série sai só com os dias que têm
       saída — sem o zero dos parados, mas INTEIRA */
    if (n > SERIE_MAX) for (const dia of dias) serie.push({ dia, vezes: porDia[dia].vezes, unidades: porDia[dia].unidades });
    else for (let i = 0; i < n; i++) {
      const dia = new Date(t0 + i * DIA_MS).toISOString().slice(0, 10), d = porDia[dia];
      serie.push({ dia, vezes: d ? d.vezes : 0, unidades: d ? d.unidades : 0 });
    }
  }
  return Object.assign({ saidas, por_dia: serie, listas, sem_lista: semLista, ignoradas }, meias.length ? { incompletas: meias } : {});
}

module.exports = { desdeDe, diaDe, diasDe, qtdDa, somar, juntar, DIAS_MAX };
