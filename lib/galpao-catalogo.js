'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-catalogo.js — A TABELA DE PRODUTOS DO BLING DE CADA EMPRESA, GUARDADA (12/12/2026)

   O dono, depois da planilha de produtos subir só pelos pesos: "Mas vc percebe o qto de dados eu mandei? Peso, medidas, preco
   de custo, identificador no Bling, sku, fornecedor, ean, vc ja nao consegue usar esses dados? Nao limite a tabela". A mesma
   planilha que a ⚙️ Configurações sobe pros pesos (o .xls ou o .csv da exportação de produtos do Bling) fica guardada aqui
   INTEIRA, por produto (o ID do Bling), no CACHE_DIR da empresa — a fonte desses dados sem gastar a cota do Bling.

   O QUE NÃO FICA: os 4 textos longos (LONGOS — a Descrição Curta, que é a descrição HTML do anúncio, a Complementar, as
   Observações e as Informações Adicionais). No .csv do dono (12/12, 259 produtos) a Descrição Curta sozinha era 82% dos bytes
   (504 KB de 613 KB): guardada, a tabela da Girassol (~9.000 produtos) passaria de ~5 MB pra ~25 MB na memória do servidor —
   o mesmo que roda o checkout. O Bling continua com eles. Todas as outras colunas ficam, até as vazias.

   A JUNTA: cada planilha atualiza os produtos que ela tem (os blocos de 1.000 se somam); o produto guardado de uma planilha
   exportada DEPOIS desta fica como está (a hora da exportação manda, como nos pesos); a coluna que esta planilha não tem fica
   como estava. O valor fica como o Bling escreveu — o número com vírgula é texto ("3,100"; no .xls vem número) —, sem o TAB
   que o Bling põe no código e no EAN (pro Excel não virar número) e sem os espaços das pontas; o vazio é null.

   colunasGuardadas(linha) → [índices] | null — o cabeçalho (a linha com "ID" e "Código") → as colunas que ficam (pro
     lib/planilha-csv › ler(buf, { colunas }): do .csv grande só elas viram texto)
   importar(CACHE_DIR, linhas, { quando, quem, arquivo }) → { ok, produtos, gravados, mais_novos, sem_id, repetidos, colunas,
     total } | { ok: false, erro } — linhas como os leitores devolvem; quando: a hora da exportação (ms)
   doDetalhe(CACHE_DIR, produtos, quando?) → { ok, gravados } — `_lido_em` no produto: a hora em que ELE foi lido no Bling (senão, `quando`). 30/12: o DETALHE do produto lido no Bling (o bipe, e lib/checkout/completar-tabela-wms) entra na
     mesma tabela: o código, o nome, o EAN, o peso e a medida; o custo, só se a tabela não tem. Nada mudou = só a hora, e de hora em hora. `d` na linha: a hora dele, e
     `dc`: as colunas que ele respondeu, vazias ou não (a planilha exportada antes não desfaz o que ele trouxe, nem o detalhe lido antes: `quando`)
   pesos(CACHE_DIR) → { CHAVE: { id, bruto, liquido, em } } — os pesos da tabela pelo código (o código em dois produtos fica fora), pro lib/galpao-pesos
   ler(CACHE_DIR) → { ok, colunas, produtos: { id: { em, v: [valor por coluna] } }, planilha } | { ok: false, erro } — guardado na
     memória enquanto o arquivo não muda; o arquivo que não existe = a tabela vazia
   estado(CACHE_DIR) → { ok, produtos, colunas, planilha } | { ok: false, erro }
   produto(CACHE_DIR, idOuCodigo) → { ok, produto: { coluna: valor } | null } | { ok: false, erro } — sem o Fornecedor (dado pessoal)
   porId(CACHE_DIR) → { ok, porId: { id: { m3, custo } } } | { ok: false, erro } — o volume e o custo de uma peça, pro 🗺️ Mapa
   acharId(CACHE_DIR, código, tipo?) → id | null — o atalho do bipe (o EAN, o da embalagem ou o código → o ID; quem chama confere no Bling)
   volumeNaPosicao(lugar, m3DaPeca) → { m3, falta } — o volume do que está numa posição: a caixa master pela 📏 dela, o solto pela peça
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const arquivoExiste = require('./arquivo-existe');   /* (29/12: o disco que falha não é "não existe") */
const path = require('path');

const ARQUIVO = 'galpao-catalogo.json';
const semAcento = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const LONGOS = new Set(['descricao curta', 'descricao complementar', 'observacoes', 'informacoes adicionais']);
const ehCabecalho = (l) => Array.isArray(l) && l.some((v) => semAcento(v) === 'id') && l.some((v) => semAcento(v) === 'codigo');

function erro(e) { return { ok: false, erro: e }; }

function colunasGuardadas(l) {
  if (!ehCabecalho(l)) return null;
  const r = [];
  l.forEach((v, k) => { const s = semAcento(v); if (s && !LONGOS.has(s)) r.push(k); });
  return r;
}

function valor(v) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v;
  const t = String(v).trim();
  return t === '' ? null : t;
}
/* o ID do Bling: o número (no .xls) ou o texto só de dígitos (no .csv), sem o ".0" */
function idDe(v) {
  if (typeof v === 'number') return Number.isInteger(v) && v > 0 ? String(v) : null;
  const t = String(v == null ? '' : v).trim().replace(/\.0+$/, '');
  return /^\d+$/.test(t) ? t : null;
}

const COL_MEDIDA = ['largura do produto', 'altura do produto', 'profundidade do produto', 'unidade de medida'];
/* a linha de antes do `emPeso`: a planilha dela tinha o peso (a ⚙️ só aceita a que tem) */
const horaDoPeso = (x) => Number(x.emPeso === undefined ? x.em : x.emPeso) || 0;
const vazia = () => ({ v: 1, colunas: [], produtos: {} });
const valida = (d) => d && Array.isArray(d.colunas) && d.produtos && typeof d.produtos === 'object' && !Array.isArray(d.produtos);

function importar(dir, linhas, op) {
  if (!dir) return erro('a pasta da empresa não está montada — a tabela não foi guardada');
  if (!Array.isArray(linhas)) return erro('a planilha não veio');
  const quando = Number(op && op.quando);
  if (!(quando > 0)) return erro('não sei a hora da planilha — a tabela não foi guardada');
  const iCab = linhas.findIndex(ehCabecalho);
  if (iCab < 0) return erro('não achei o cabeçalho (as colunas "ID" e "Código") — a tabela não foi guardada');
  const arq = path.join(String(dir), ARQUIVO);
  let d;
  try { d = arquivoExiste(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : vazia(); } catch (e) { d = null; }
  if (!valida(d)) return erro('não consegui ler a tabela guardada (' + ARQUIVO + ') — nada foi gravado nela');
  /* as colunas desta planilha → a posição de cada uma na tabela (a nova entra no fim) */
  const chaves = d.colunas.map(semAcento), mapa = [];
  let iId = -1;
  linhas[iCab].forEach((nome, k) => {
    const s = semAcento(nome);
    if (!s || LONGOS.has(s)) return;
    if (s === 'id' && iId < 0) iId = k;
    let j = chaves.indexOf(s);
    if (j < 0) { j = d.colunas.length; d.colunas.push(String(nome).trim()); chaves.push(s); }
    mapa.push([k, j]);
  });
  const r = { ok: true, produtos: 0, gravados: 0, mais_novos: 0, sem_id: 0, repetidos: 0 };
  /* 24/12 (o Codex, #1738) — a hora da MEDIDA é à parte (`emMedida`): a planilha sem as colunas dela mantém a de antes, e não é notícia nova dela */
  /* (30/12, o Codex no #2536) e a do PESO (`emPeso`): a planilha sem as colunas dele não faz o de antes parecer novo (galpao-pesos compara com o da madrugada) */
  const comPeso = ['peso bruto (kg)', 'peso liquido (kg)'].some((c) => mapa.some(([, j]) => chaves[j] === c));
  const comMedida = COL_MEDIDA.every((c) => mapa.some(([, j]) => chaves[j] === c));
  const vistos = new Set();
  for (let i = iCab + 1; i < linhas.length; i++) {
    const l = linhas[i];
    if (!Array.isArray(l) || !l.some((v) => v != null && String(v).trim() !== '')) continue;   /* (a linha vazia) */
    r.produtos++;
    const id = idDe(l[iId]);
    if (!id) { r.sem_id++; continue; }
    if (vistos.has(id)) { r.repetidos++; continue; }
    vistos.add(id);
    const x = d.produtos[id] && typeof d.produtos[id] === 'object' ? d.produtos[id] : null;
    if (x && Number(x.em) > quando) { r.mais_novos++; continue; }   /* (a guardada é de uma exportação mais nova) */
    const v = x && Array.isArray(x.v) ? x.v.slice() : [];
    for (const [k, j] of mapa) v[j] = k === iId ? id : k < l.length ? valor(l[k]) : null;   /* (o ID sempre o texto — no .xls vem número) */
    for (let j = 0; j < d.colunas.length; j++) if (v[j] === undefined) v[j] = null;
    /* 30/12 — a coluna que o Bling respondeu DEPOIS desta exportação (doDetalhe) manda. Cada coluna com a hora dela (Codex #2536): a resposta só com o peso não faz a medida de antes parecer confirmada */
    const dc = (x && x.dc) || {}, depois = (c) => Number(dc[c]) > quando;
    for (const c of Object.keys(dc).filter(depois)) { const j = chaves.indexOf(c); if (j >= 0 && c !== 'preco de custo') v[j] = x.v[j] === undefined ? null : x.v[j]; }   /* (Codex #2536: o que o Bling respondeu vazio também é resposta) */
    const emMedida = depois('unidade de medida') ? x.emMedida : comMedida ? quando : x && x.emMedida;
    const emPeso = depois('peso bruto (kg)') ? x.emPeso : comPeso ? quando : x ? horaDoPeso(x) : 0;
    d.produtos[id] = Object.assign({ em: quando, v }, emMedida ? { emMedida } : {}, { emPeso }, x && x.d ? { d: x.d } : {}, x && x.dc ? { dc: x.dc } : {});
    r.gravados++;
  }
  d.planilha = { em: new Date().toISOString(), quem: String((op && op.quem) || ''), arquivo: String((op && op.arquivo) || ''),
    exportada_em: new Date(quando).toISOString(), produtos: r.produtos, gravados: r.gravados };
  const g = gravarTabela(arq, d);
  return g || Object.assign(r, { colunas: d.colunas.length, total: Object.keys(d.produtos).length });
}
/* 30/12 (Codex #2539) — O CÓDIGO TROCADO NO BLING na tabela, pra gravar junto com a contagem (lib/galpao-sku-trocado): o peso é achado pelo código, e com o velho na tabela o contado com
   o novo ficava sem peso até o próximo detalhe. `codigos`: Map(id → o código de agora) — o outro produto que ainda aparece aqui com o código novo também vai pro dele (o mesmo código
   em dois cadastros não diz o peso de nenhum). A hora da coluna anda: a planilha exportada antes não devolve o velho. Só lê → { arq, antes, depois } | null (nada muda) | lança (não leu) */
function trocaDeCodigo(dir, id, codigos, agora) {
  const arq = path.join(String(dir), ARQUIVO);
  let antes;
  try { antes = fs.readFileSync(arq, 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return null; throw new Error('não consegui ler ' + ARQUIVO); }
  let d = null;
  try { d = JSON.parse(antes); } catch (e) { d = null; }
  if (!valida(d)) throw new Error('não consegui ler ' + ARQUIVO);
  const j = d.colunas.map(semAcento).indexOf('codigo'), igual = (a, b) => String(a == null ? '' : a).trim().toUpperCase() === String(b == null ? '' : b).trim().toUpperCase(), novo = codigos.get(String(id));
  if (j < 0) return null;
  let mudou = false;
  for (const i of Object.keys(d.produtos)) {
    const x = d.produtos[i], cod = codigos.get(i);
    if (!x || !Array.isArray(x.v) || !cod || !(i === String(id) || igual(x.v[j], novo)) || String(x.v[j]) === cod) continue;
    x.v[j] = cod; x.dc = Object.assign({}, x.dc, { codigo: agora }); mudou = true;
  }
  return mudou ? { arq, antes, depois: JSON.stringify(d) } : null;
}
/* a gravação num arquivo ao lado e depois a troca: o de antes fica inteiro se o disco falhar → null | o erro */
function gravarTabela(arq, d) {
  try {
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    const tmp = arq + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(d));
    fs.renameSync(tmp, arq);
    return null;
  } catch (e) { return erro('não consegui gravar a tabela (' + String((e && e.message) || e).slice(0, 120) + ') — nada foi gravado nela'); }
}

/* 30/12 — O DETALHE DO PRODUTO, LIDO NO BLING, NA MESMA TABELA. O dono, com 37 produtos contados logo depois do cadastro aparecendo "sem peso": "WMS tem q pegar
   os dados do BLING, puxar, consultar … só então se não tiver mesmo, aí sim pedir pro estoquista preencher". O bipe já lia o detalhe (e por isso não pedia o
   peso), mas nada ficava: a tabela só mudava quando alguém subia a planilha.
   O campo que o detalhe não trouxe fica como estava; a medida e o peso zerados no Bling ficam vazios (sem medida, nunca a de antes). O custo é o do fornecedor
   (o mesmo de lib/custo-composicao) e só entra onde a tabela não tem: quem manda nele é a planilha. Kit e pai de variação não entram: o estoque é dos outros */
const CONFIRMA_MS = 3600000;
const COLUNAS_DETALHE = ['ID', 'Código', 'Descrição', 'GTIN/EAN', 'Peso líquido (Kg)', 'Peso bruto (Kg)', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida', 'Preço de custo'];
function linhaDoDetalhe(p) {
  const { dimDoBling } = require('./checkout/medida-produto'), { pesoDe } = require('./galpao-pesos'), f = p.fornecedor || {}, l = {};
  const poe = (c, v) => { l[semAcento(c)] = v; };
  poe('Código', valor(p.codigo)); poe('Descrição', valor(p.nome));
  if (p.gtin !== undefined) poe('GTIN/EAN', valor(p.gtin));
  if (p.pesoBruto !== undefined) poe('Peso bruto (Kg)', pesoDe(p.pesoBruto));
  if (p.pesoLiquido !== undefined) poe('Peso líquido (Kg)', pesoDe(p.pesoLiquido));
  if (p.dimensoes && typeof p.dimensoes === 'object') {
    const d = dimDoBling(p), m = d && d.u === 1 ? d : null;   /* (1 = centímetro; outra unidade: sem medida, nunca um volume adivinhado) */
    poe('Largura do produto', m && m.l); poe('Altura do Produto', m && m.a); poe('Profundidade do produto', m && m.p); poe('Unidade de Medida', m && 'Centímetro');
  }
  const custo = [f.precoCusto, f.precoCompra, p.precoCusto].map(Number).find((n) => n > 0);
  if (custo) poe('Preço de custo', custo);
  return l;
}
function doDetalhe(dir, produtos, quando) {
  const t = Number(quando) > 0 ? Number(quando) : Date.now();
  const bons = (Array.isArray(produtos) ? produtos : [produtos]).filter((p) => p && idDe(p.id) && valor(p.codigo) && !['E', 'V'].includes(String(p.formato || '').toUpperCase()));
  if (!dir || !bons.length) return { ok: true, gravados: 0 };
  const lida = ler(dir);
  if (!lida.ok) return lida;
  const ch0 = lida.colunas.map(semAcento), igual = (a, b) => (a == null || b == null ? (a == null) === (b == null) : typeof b === 'number' ? numero(a) === b : String(a) === String(b));
  const vazio = (v) => v == null || !(numero(v) > 0);
  /* só quem tem o que mudar (a leitura é a da memória: o bipe do produto que já está certo não toca no disco) */
  const mudam = bons.map((p) => ({ id: idDe(p.id), t: Number(p._lido_em) > 0 ? Number(p._lido_em) : t, l: linhaDoDetalhe(p) })).filter((x) => {
    const y = lida.produtos[x.id], v = (y && Array.isArray(y.v) && y.v) || null;
    if (y && Math.max(Number(y.d) || 0, Number(y.em) || 0) > x.t) return false;   /* (Codex #2536: lido no Bling antes do detalhe ou da planilha que já está aqui — o guardado na memória, o da fila) */
    for (const c of Object.keys(x.l)) if (Number(((y && y.dc) || {})[c]) > x.t) delete x.l[c];   /* (Codex #2539: a coluna com notícia mais nova fica — o código trocado enquanto o detalhe esperava na fila) */
    if (v && !vazio(v[ch0.indexOf('preco de custo')])) delete x.l['preco de custo'];
    /* (Codex #2536) nada mudou, mas o Bling confirmou agora: a hora anda (a planilha exportada antes não desfaz o confirmado) — no máximo de hora em hora por produto, o arquivo é grande */
    return !v || Object.keys(x.l).some((c) => !igual(v[ch0.indexOf(c)], x.l[c])) || Object.keys(x.l).some((c) => x.t - (Number((y.dc || {})[c]) || 0) >= CONFIRMA_MS);
  });
  if (!mudam.length) return { ok: true, gravados: 0 };
  const d = { v: 1, colunas: lida.colunas.slice(), produtos: Object.assign({}, lida.produtos), planilha: lida.planilha }, chaves = ch0.slice();
  for (const c of COLUNAS_DETALHE) if (chaves.indexOf(semAcento(c)) < 0) { chaves.push(semAcento(c)); d.colunas.push(c); }
  for (const x of mudam) {
    const y = d.produtos[x.id], v = y && Array.isArray(y.v) ? y.v.slice() : [];
    v[chaves.indexOf('id')] = x.id;
    for (const c of Object.keys(x.l)) v[chaves.indexOf(c)] = x.l[c];
    for (let j = 0; j < d.colunas.length; j++) if (v[j] === undefined) v[j] = null;
    d.produtos[x.id] = Object.assign({}, y, { em: (y && y.em) || 0, v, d: x.t, dc: Object.assign({}, y && y.dc, Object.fromEntries(Object.keys(x.l).map((c) => [c, x.t]))) }, 'unidade de medida' in x.l ? { emMedida: x.t } : {}, 'peso bruto (kg)' in x.l ? { emPeso: x.t } : { emPeso: y ? horaDoPeso(y) : 0 });
  }
  return gravarTabela(path.join(String(dir), ARQUIVO), d) || { ok: true, gravados: mudam.length };
}

/* a leitura, guardada na memória enquanto o arquivo não muda (a gravação troca o arquivo inteiro: outro inode) */
const _lidos = new Map();
function ler(dir) {
  if (!dir) return erro('a pasta da empresa não está montada');
  const arq = path.join(String(dir), ARQUIVO);
  let st;
  try { st = fs.statSync(arq); } catch (e) { return e && e.code === 'ENOENT' ? Object.assign({ ok: true, planilha: null }, vazia()) : erro('não consegui ler a tabela guardada'); }
  const c = _lidos.get(arq);
  if (c && c.ino === st.ino && c.mtime === st.mtimeMs && c.tam === st.size) return c.r;
  let d = null;
  try { d = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { d = null; }
  if (!valida(d)) return erro('não consegui ler a tabela guardada');
  const r = { ok: true, colunas: d.colunas, produtos: d.produtos, planilha: d.planilha || null };
  _lidos.set(arq, { ino: st.ino, mtime: st.mtimeMs, tam: st.size, r });
  return r;
}

/* 12/12 — O VOLUME E O VALOR DE UMA PEÇA, pro 🗺️ Mapa (o dono: "Faz tudo" — o volume ocupado de cada posição, pelas medidas; e
   quanto vale o que está parado, pelo preço de custo), por ID do Bling → { ok, porId: { id: { m3, custo } } } | { ok: false, erro }
   (feito uma vez por versão do arquivo). m3: largura × altura × profundidade na unidade de medida do produto (o Bling diz:
   "Centímetro", "Metros", "Milímetro") — a medida zerada, a que falta ou a unidade que não conheço: null (sem medida; nunca
   um volume inventado). custo: o Preço de custo do Bling (o "0,00" é sem custo: null). */
const MAX_M3_PECA = 3;   /* (uma peça maior que um palete cheio — 1,2 × 1 × 1,6 m ≈ 2 m³ — é a medida ou a unidade errada no Bling:
                            20 × 32 × 36 em "Metros" seriam 23 mil m³; sem medida, nunca esse número no mapa) */
const UNIDADE = { centimetro: 0.01, centimetros: 0.01, cm: 0.01, metro: 1, metros: 1, m: 1, milimetro: 0.001, milimetros: 0.001, mm: 0.001 };
function numero(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = String(v == null ? '' : v).replace(/\s/g, '');
  if (!t) return null;
  const n = Number(t.indexOf(',') >= 0 ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) ? n : null;
}
function porId(dir) {
  const t = ler(dir);
  if (!t.ok) return t;
  if (t._porId) return { ok: true, porId: t._porId };
  const ch = t.colunas.map(semAcento), col = (n) => ch.indexOf(n);
  const iL = col('largura do produto'), iA = col('altura do produto'), iP = col('profundidade do produto'), iU = col('unidade de medida'), iC = col('preco de custo');
  const m = {};
  for (const id of Object.keys(t.produtos)) {
    const v = t.produtos[id] && Array.isArray(t.produtos[id].v) ? t.produtos[id].v : [];
    const f = iU >= 0 ? UNIDADE[semAcento(v[iU])] : undefined;
    const L = iL >= 0 ? numero(v[iL]) : null, A = iA >= 0 ? numero(v[iA]) : null, P = iP >= 0 ? numero(v[iP]) : null;
    const m3 = f && L > 0 && A > 0 && P > 0 ? Math.round(L * f * A * f * P * f * 1e9) / 1e9 : null;
    const c = iC >= 0 ? numero(v[iC]) : null;
    const ok = m3 > 0 && m3 <= MAX_M3_PECA, cm = (x) => Math.round(x * f * 100 * 10) / 10;
    /* 16/12 — e a MEDIDA da embalagem de UMA peça, em cm (o dono: "Da pra paletizar tb produto sem estar na caixa mae. Marteletes,
       plantadeiras, tem mtos itens q vem só a caixa unitaria sem estar em caixa mae"): a largura, a altura (a de cima) e a
       profundidade do Bling, pela unidade dele — a mesma que o volume confere (a medida errada fica sem as duas) */
    m[id] = Object.assign({ m3: ok ? m3 : null, custo: c > 0 ? Math.round(c * 1e4) / 1e4 : null }, ok ? { medida: { l: cm(L), a: cm(A), p: cm(P) } } : {});
  }
  Object.defineProperty(t, '_porId', { value: m, enumerable: false });   /* (guardado junto da leitura: some quando o arquivo muda) */
  return { ok: true, porId: m };
}

/* 30/12 — os pesos da tabela pelo código do produto (lib/galpao-pesos › lerArquivo completa com eles o que a madrugada ainda não leu) */
function pesos(dir) {
  const t = ler(dir);
  if (!t.ok) return {};
  if (t._pesos) return t._pesos;
  const { pesoDe } = require('./galpao-pesos'), ch = t.colunas.map(semAcento), iC = ch.indexOf('codigo'), iB = ch.indexOf('peso bruto (kg)'), iL = ch.indexOf('peso liquido (kg)'), m = Object.create(null), rep = new Set();
  if (iC >= 0) for (const id of Object.keys(t.produtos)) {
    const x = t.produtos[id], v = x && Array.isArray(x.v) ? x.v : [], k = String(v[iC] == null ? '' : v[iC]).trim().toUpperCase();
    if (!k) continue;
    if (m[k]) rep.add(k);
    m[k] = { id, bruto: iB >= 0 ? pesoDe(numero(v[iB])) : null, liquido: iL >= 0 ? pesoDe(numero(v[iL])) : null, em: new Date(horaDoPeso(x)).toISOString(), respondeu: Number(x.emPeso) > 0 };
  }
  for (const k of rep) delete m[k];   /* (o mesmo código em dois cadastros: não se sabe de qual é) */
  Object.defineProperty(t, '_pesos', { value: m, enumerable: false });
  return m;
}

/* 12/12 — O ATALHO DO BIPE (o dono: "Faz tudo"; e "E se eu atualizar algum EAN no bling?"): o código bipado ou digitado → o ID
   do Bling na tabela, pra busca do WMS ler o detalhe DIRETO (lib/checkout/rotas-catalogo), sem varrer o Bling atrás dele. É só
   um atalho: quem chama confere o detalhe que o Bling dá AGORA (o EAN de agora, o código de agora) — a tabela velha nunca decide
   sozinha; não bateu (o EAN trocado no Bling), a busca segue como sempre. O EAN (o GTIN/EAN e o da embalagem) que está em MAIS
   de um produto não é atalho (o catálogo tem EAN repetido): a busca de sempre decide. O código, na caixa exata (o ?codigo= do Bling
   distingue maiúscula: o atalho nunca troca o que a busca de sempre acharia). `tipo`: 'ean' só pelos EANs, 'codigo' só pelo
   código; sem ele, o EAN e depois o código. → id | null (feito uma vez por versão) */
const ehEan = (t) => /^\d{8,14}$/.test(t);
function acharId(dir, q, tipo) {
  const s = String(q == null ? '' : q).trim();
  if (!s) return null;
  const t = ler(dir);
  if (!t.ok) return null;
  if (!t._codigos) {
    const ch = t.colunas.map(semAcento), iC = ch.indexOf('codigo'), iE = [ch.indexOf('gtin/ean'), ch.indexOf('gtin/ean da embalagem')].filter((k) => k >= 0);
    const ean = new Map(), cod = new Map(), REP = '';   /* (REP: o que está em mais de um produto) */
    const poe = (m, k, id) => { if (!k) return; const x = m.get(k); m.set(k, x === undefined || x === id ? id : REP); };
    for (const id of Object.keys(t.produtos)) {
      const v = t.produtos[id] && Array.isArray(t.produtos[id].v) ? t.produtos[id].v : [];
      if (iC >= 0 && v[iC] != null) poe(cod, String(v[iC]), id);   /* (o valor já foi guardado sem o TAB) */
      for (const k of iE) { const d = String(v[k] == null ? '' : v[k]).replace(/\D/g, ''); if (ehEan(d)) poe(ean, d, id); }
    }
    Object.defineProperty(t, '_codigos', { value: { ean, cod }, enumerable: false });   /* (some quando o arquivo muda) */
  }
  const d = s.replace(/\s/g, '');
  const id = (tipo !== 'codigo' && ehEan(d) ? t._codigos.ean.get(d) : null) || (tipo !== 'ean' ? t._codigos.cod.get(s) : null);
  return id || null;
}

/* 12/12 — O VOLUME DO QUE ESTÁ NUMA POSIÇÃO (o dono: "Mapa de volume é o q tiver na posicao, seja caixa master ou produto
   unitario"): a caixa master com a 📏 medida (cm) ocupa o volume DELA (o papelão e o ar junto); o que não está numa caixa medida,
   o de uma peça (porId) × quantas. `l` = o lugar do galpao-estoque › resumo(filtro, { caixas: true }) — { qtd, master, por_caixa,
   medida, caixas: [{ pecas, medida }] } —; `m3Peca` = o de uma peça ou null → { m3, falta }. `falta`: parte do que está ali não tem
   volume (a peça sem medida na tabela; a caixa com código sem 📏 e sem as peças) — o mapa diz "+ ?", nunca um número a menos calado.
   A 📏 que dá mais que MAX_M3_PECA é a medida errada: vale como caixa sem 📏 */
const m3DaCaixa = (m) => { const v = m && m.l > 0 && m.a > 0 && m.p > 0 ? (m.l * m.a * m.p) / 1e6 : 0; return v > 0 && v <= MAX_M3_PECA ? v : null; };
function volumeNaPosicao(l, m3Peca) {
  const peca = m3Peca > 0 ? m3Peca : null, qtd = l && l.qtd > 0 ? l.qtd : 0;
  let m3 = 0, falta = false;
  const soltas = (n) => { if (!(n > 0)) return; if (peca) m3 += n * peca; else falta = true; };
  if (l && Array.isArray(l.caixas) && l.caixas.length) {   /* as 📦 caixas com código: cada uma com a 📏 dela */
    let nelas = 0, semPecas = false;
    for (const c of l.caixas) {
      const v = m3DaCaixa(c && c.medida), p = c && Number.isInteger(c.pecas) && c.pecas >= 0 ? c.pecas : null;
      if (p == null) semPecas = true; else nelas += p;
      if (v) m3 += v; else if (p != null) soltas(p); else falta = true;
    }
    if (!semPecas) soltas(qtd - nelas);   /* (sem as peças de uma, o resto não se sabe: não conta solto) */
  } else if (l && l.master === true && l.por_caixa > 0 && m3DaCaixa(l.medida)) {   /* as caixas master iguais: as cheias pela 📏; o resto, solto */
    /* (24/12, 6g4e — D22) com peças soltas junto das caixas, as cheias são as de (qtd − soltas) — 30 + 12 soltas são 3 caixas, não 4 */
    const sJ = Number.isInteger(l.soltas) && l.soltas > 0 && l.soltas < qtd ? l.soltas : 0;
    const cheias = Math.floor((qtd - sJ) / l.por_caixa);
    m3 += cheias * m3DaCaixa(l.medida); soltas(qtd - cheias * l.por_caixa);
  } else soltas(qtd);
  return { m3: Math.round(m3 * 1e6) / 1e6, falta };
}

function estado(dir) {
  const t = ler(dir);
  if (!t.ok) return t;
  return { ok: true, produtos: Object.keys(t.produtos).length, colunas: t.colunas.length, planilha: t.planilha };
}

/* um produto, pelo ID do Bling ou pelo código (sem diferença de maiúscula) → { coluna: valor } com as colunas que têm valor. O
   Fornecedor fica guardado mas NÃO sai pela consulta (é a rota do admin): no Bling ele pode ser o nome de uma pessoa — e rota não
   devolve dado pessoal (CLAUDE.md; no .csv do dono de 12/12, os 4 preenchidos eram o nome de uma pessoa) */
const NAO_SAI = new Set(['fornecedor']);
function produto(dir, chave) {
  const t = ler(dir);
  if (!t.ok) return t;
  const k = String(chave == null ? '' : chave).trim();
  if (!k) return { ok: true, produto: null };
  let x = /^\d+$/.test(k) ? t.produtos[k] : null;
  if (!x) {
    const iCod = t.colunas.map(semAcento).indexOf('codigo'), K = k.toUpperCase();
    if (iCod >= 0) for (const id of Object.keys(t.produtos)) { const y = t.produtos[id]; if (y && Array.isArray(y.v) && String(y.v[iCod] == null ? '' : y.v[iCod]).toUpperCase() === K) { x = y; break; } }
  }
  if (!x || !Array.isArray(x.v)) return { ok: true, produto: null };
  const o = {};
  t.colunas.forEach((c, j) => { if (x.v[j] != null && !NAO_SAI.has(semAcento(c))) o[c] = x.v[j]; });
  return { ok: true, produto: o, exportada_em: Number(x.em) > 0 ? new Date(Number(x.em)).toISOString() : null };   /* (30/12: null = nunca veio numa planilha) */
}

/* 16/12 — A MEDIDA DA EMBALAGEM DE UMA PEÇA pelo código do produto (o SKU) ou pelo ID do Bling → { l, a, p } (cm) | null: o atalho
   do código (acharId, na caixa exata) e a medida do porId. Sem a tabela, sem o produto, ou a medida errada no Bling: null */
/* o ID pelo código sem diferença de maiúscula → id | null (não está na tabela) | false (mais de um produto). Feito uma vez por versão */
function idSemCaixa(dir, codigo) {
  const t = ler(dir), K = String(codigo).trim().toUpperCase();
  if (!t.ok || !K) return null;
  if (!t._semCaixa) {
    const iC = t.colunas.map(semAcento).indexOf('codigo'), m = new Map();
    if (iC >= 0) for (const id of Object.keys(t.produtos)) { const y = t.produtos[id], c = y && Array.isArray(y.v) && y.v[iC] != null ? String(y.v[iC]).trim().toUpperCase() : ''; if (c) m.set(c, m.has(c) ? false : id); }
    Object.defineProperty(t, '_semCaixa', { value: m, enumerable: false });   /* (some quando o arquivo muda) */
  }
  return t._semCaixa.has(K) ? t._semCaixa.get(K) : null;
}
/* 24/12 — a medida do produto que NÃO COUBE no carrinho, tirada no checkout (lib/produto-nao-coube), passa na frente da do Bling → { l, a, p } | null */
function medidoNoWms(dir, o) {
  const NC = require('./produto-nao-coube'), l = NC.ler(dir);
  if (!o || !l.ok || !Object.keys(l.skus).length) return null;
  if (o.codigo != null) return NC.medidaDe(dir, o.codigo);
  const t = ler(dir), iC = t.ok ? t.colunas.map(semAcento).indexOf('codigo') : -1, y = iC >= 0 && o.id != null ? t.produtos[String(o.id)] : null;
  return y && Array.isArray(y.v) && y.v[iC] != null ? NC.medidaDe(dir, y.v[iC]) : null;
}
function medidaDaPeca(dir, o) { return medidoNoWms(dir, o) || medidaDoCadastro(dir, o); }
function medidaDoCadastro(dir, o) {
  let id = o && o.id != null && String(o.id) ? String(o.id) : (o && o.codigo != null ? acharId(dir, o.codigo, 'codigo') : null);
  /* (24/12, o Codex no #1687) o código em outra caixa (as contas do WMS usam maiúsculas; no Bling, "comp-x"): se o Bling tem a
     medida dele, a informada no WMS não vale — null, como sempre foi (o código aqui é exato; quem procura sem olhar a caixa, o giro, segue
     dali). Dois códigos que só diferem na caixa: não se sabe de qual é o informado */
  if (!id && o && o.codigo != null) {
    id = idSemCaixa(dir, o.codigo);
    if (id === false) return null;
    const t0 = id ? porId(dir) : null;
    if (t0 && t0.ok && t0.porId[id] && t0.porId[id].medida) return null;
  }
  const t = id ? porId(dir) : null, x = t && t.ok && t.porId[id];
  if (x && x.medida) return Object.assign({}, x.medida);
  /* 24/12 — sem a medida no Bling: a que o estoquista informou no WMS (lib/produto-peso-medida) */
  return o ? require('./produto-peso-medida').medidaDe(dir, id ? { id } : { codigo: o.codigo }) || (id && o.codigo != null ? require('./produto-peso-medida').medidaDe(dir, { codigo: o.codigo, id }) : null) : null;
}

/* 24/12 — a medida que o Bling tem do produto, só pela tabela guardada (nada do que foi medido no WMS) → { l, a, p } | null (está na tabela, sem medida
   boa) | undefined (não está na tabela, ou ela não lê: não se sabe) */
function medidaNaTabela(dir, codigo) { const x = linhaDaTabela(dir, codigo); return x ? x.medida : undefined; }
/* a linha do produto na tabela → { medida | null, em: a hora em que a MEDIDA saiu do Bling (ms) | 0: não se sabe } | null */
function linhaDaTabela(dir, codigo) {
  const id = acharId(dir, codigo, 'codigo') || idSemCaixa(dir, codigo), t = id ? porId(dir) : null, x = t && t.ok ? t.porId[id] : null;
  return x ? { medida: x.medida ? Object.assign({}, x.medida) : null, em: Number(ler(dir).produtos[id].emMedida) || 0 } : null;
}

module.exports = { medidaNaTabela, linhaDaTabela, ARQUIVO, LONGOS, colunasGuardadas, importar, doDetalhe, trocaDeCodigo, pesos, ler, estado, produto, porId, acharId, volumeNaPosicao, medidaDaPeca };
