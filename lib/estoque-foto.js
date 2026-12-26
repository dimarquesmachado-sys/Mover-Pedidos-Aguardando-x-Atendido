'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/estoque-foto.js — A FOTO DO ESTOQUE NO FIM DE CADA DIA (24/12/2026), de cada empresa.

   O dono: "acho legal termos depois, sempre uma foto do estoque no fim do dia, localização, custo, quantidade, valor, m³, etc,
   posições, o máximo q pudermos, SKU, EAN título, de cada um, pra sempre q precisar, termos à mão". E tem data: a de 31/12/2026 é a
   base do inventário da Girassol, que sai do Simples (docs/NORTE-DRE-PRESUMIDO.md, P7) — depois que vira o dia, o Bling só sabe o agora.

   DE ONDE VEM CADA COISA (só leitura):
     · a QUANTIDADE: o saldo FÍSICO do Bling, por depósito (`/estoques/saldos`, 40 por chamada) — o disponível (virtual) já desconta o
       pedido reservado e não é o que está na prateleira; vai junto, à parte;
     · o CONTADO e as POSIÇÕES: o WMS (lib/galpao-estoque) — ao lado do Bling, nunca no lugar dele. Produto que o WMS não tem é
       "não contado", não é zero. A empresa sem WMS: `wms: null`;
     · o CUSTO: o que vale no dashboard no dia (`_custos-vigencia.json` — o do Bling, e o lançado à mão, que vence); senão o da lista de
       produtos do Bling; senão o da tabela de produtos (lib/galpao-catalogo). `custo_de` diz qual. Sem nenhum: null, contado em `sem_custo`;
     · o m³ e o peso de uma peça: a tabela de produtos e os pesos do WMS; onde faltam, o cadastro do Bling (25/12, lib/estoque-foto-cadastro). O EAN: o índice do catálogo.
   KIT e produto PAI ficam de fora: o saldo deles é o dos componentes/variações, que já estão na foto (contaria duas vezes).
   A CAIXA 2 em diante do produto em volumes (GH1T-parte2) aparece com a posição dela, sem quantidade nem valor do Bling: é o mesmo produto.

   O VALOR do total soma só o saldo POSITIVO; o negativo (furo de estoque) vai à parte (`negativos`). Dinheiro em centavos inteiros.

   A GUARDA: <cache da empresa>/estoque-fotos/AAAA-MM-DD.resumo.json (os totais, o que a lista lê) e o arquivo dos produtos que ELE aponta
   (AAAA-MM-DD.<versão>.json.gz). O resumo entra por último e é a troca: até ele, vale a foto de antes inteira; nunca os totais de uma
   com os produtos da outra. A foto do FIM do dia (23h45 em diante) de um dia que passou NUNCA é trocada; a tirada à mão mais cedo é
   PROVISÓRIA, e o relógio a troca (naquela noite ou na madrugada). Ficam 400 dias, e o último dia
   guardado de cada mês fica pra sempre.
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { gravarAtomico } = require('./escrita-atomica');
const { volumeNaPosicao } = require('./galpao-catalogo');

const PASTA = 'estoque-fotos', DIAS = 400, V = 1, HORA = 23, MINUTO = 45;   /* (a hora do relógio — lib/checkout/rotas-estoque-foto) */
const chave = (s) => String(s == null ? '' : s).trim().toUpperCase();
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const mais = (v) => { const n = num(v); return n > 0 ? n : null; };
const arred = (v, c) => Math.round(v * Math.pow(10, c)) / Math.pow(10, c);
const ehDia = (d) => typeof d === 'string' && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d);
const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const vespera = (dia) => new Date(Date.parse(dia + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);

/* o saldo de um produto como o Bling responde → { fis, vir, dep: { id: físico } } | null (sem número legível) */
function saldoDoBling(e) {
  if (!e || typeof e !== 'object') return null;
  const deps = Array.isArray(e.depositos) ? e.depositos : [], dep = {};
  let soma = 0, todos = deps.length > 0;
  for (const d of deps) {
    const f = d && d.id != null ? num(d.saldoFisico) : null;
    if (f === null) { todos = false; continue; }
    if (f !== 0) dep[String(d.id)] = f;
    soma += f;
  }
  const fis = num(e.saldoFisicoTotal) !== null ? num(e.saldoFisicoTotal) : todos ? soma : null;
  return fis === null ? null : { fis, vir: num(e.saldoVirtualTotal), dep };
}

/* quem entra na leitura do saldo: o produto (não o serviço) que não é kit, nem pai, nem excluído */
function motivoFora(p) {
  const f = String(p.formato || '').toUpperCase();
  return String(p.tipo || 'P').toUpperCase() === 'S' ? 'servico' : String(p.situacao || '').toUpperCase() === 'E' ? 'excluido' : f === 'E' ? 'kit' : f === 'V' ? 'pai' : null;
}

/* o: { dia, em (ms), atrasada, origem, produtos: [os da lista do Bling], saldos: Map(id → saldoDoBling), depositos: [{ id, nome }],
     wms: { produtos } (galpao-estoque › resumo(null, { caixas: true })) | null, wms_erro, ehDefeito(posição), caixaDe(sku) → { base, parte } | null,
     custoDe(sku), daPeca(id) → { m3, custo } | null, kgDe(sku, id), eanDe(sku), avisos } → { resumo, itens } */
function montar(o) {
  const itens = [], porId = new Map(), porSku = new Map(), deFora = new Map(), fora = { kit: 0, pai: 0, servico: 0, excluido: 0 }, comWms = !!o.wms;
  const novo = (id, sku, nome, situacao, precoCusto) => {
    const it = { id: id == null ? null : String(id), sku: String(sku || '').trim(), ean: null, nome: String(nome || '').trim(), fis: null, vir: null, custo: null, custo_de: null, valor: null, m3: null, kg: null };
    if (situacao && String(situacao).toUpperCase() !== 'A') it.situacao = String(situacao).toUpperCase();
    const s = it.id && o.saldos.get(it.id), peca = (it.id && o.daPeca(it.id)) || {};
    if (s) { it.fis = s.fis; it.vir = s.vir; if (Object.keys(s.dep).length) it.dep = s.dep; }
    for (const [de, v] of [['dashboard', o.custoDe(it.sku)], ['bling', precoCusto], ['tabela', peca.custo]]) if (it.custo === null && mais(v)) { it.custo = mais(v); it.custo_de = de; }
    it.m3 = mais(peca.m3); it.kg = mais(o.kgDe(it.sku, it.id)); it.ean = o.eanDe(it.sku) || null;
    if (it.fis !== null && it.custo !== null) it.valor = Math.round(it.fis * it.custo * 100);
    return it;
  };
  for (const p of o.produtos) {
    const f = motivoFora(p);
    if (f) { fora[f]++; deFora.set(String(p.id), f); continue; }
    if (porId.has(String(p.id))) continue;
    const it = novo(p.id, p.codigo, p.nome, p.situacao, p.precoCusto), k = chave(it.sku);
    itens.push(it); porId.set(it.id, it);
    if (k && !porSku.has(k)) porSku.set(k, it);
  }
  const posicoes = new Set(); let m3Wms = 0, m3Falta = false;
  for (const w of (o.wms && o.wms.produtos) || []) {
    const cx = o.caixaDe(w.sku), id = w.id == null ? null : String(w.id);
    let it = cx ? null : (id && porId.get(id)) || porSku.get(chave(w.sku)) || null;
    if (!it) { it = novo(cx ? null : id, w.sku, w.nome); if (cx) { it.caixa_de = cx.base; it.custo = it.custo_de = it.m3 = it.kg = null; } else if (id && deFora.has(id)) { it.fora = deFora.get(id); it.fis = it.vir = it.valor = null; delete it.dep; } itens.push(it); if (it.id) porId.set(it.id, it); }
    if (!it.ean && !cx) it.ean = w.ean || null;
    if (!it.nome) it.nome = String(w.nome || '');
    it.contado = it.contado || 0; it.pos = it.pos || [];
    if (w.ultimo_em && !(it.contado_em > w.ultimo_em)) it.contado_em = w.ultimo_em;
    for (const l of w.locais || []) {
      const vol = volumeNaPosicao(l, it.m3), def = !!o.ehDefeito(l.endereco);
      const pos = { e: l.endereco, q: l.qtd, em: l.contado_em || null, por: l.contado_por || null };
      if (l.master === true) { pos.master = true; if (l.por_caixa > 0) pos.por_caixa = l.por_caixa; }
      if (def) { pos.defeito = true; it.defeito = (it.defeito || 0) + l.qtd; }
      if (vol.m3 > 0 && !vol.falta) { pos.m3 = vol.m3; m3Wms += vol.m3; } else m3Falta = true;
      it.contado += l.qtd; it.pos.push(pos); posicoes.add(l.endereco);
    }
    it.pos.sort((a, b) => (a.e < b.e ? -1 : a.e > b.e ? 1 : 0));
  }
  /* a linha existe se há o que dizer: saldo (também o que se anula entre dois depósitos: +5 e −5), reserva, contagem — ou o saldo que não veio */
  const linhas = itens.filter((it) => it.fis !== 0 || it.dep || it.vir || it.contado !== undefined);
  linhas.sort((a, b) => (a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0));
  const r = { v: V, dia: o.dia, em: new Date(o.em).toISOString(), origem: o.origem || 'relogio', skus: 0, pecas: 0, valor: 0, m3: 0, kg: 0, sem_custo: 0, sem_m3: 0, sem_peso: 0, sem_saldo: 0, negativos: { skus: 0, pecas: 0, valor: 0 },
    zerados: itens.length - linhas.length, fora, depositos: [], wms: comWms ? { skus: 0, pecas: 0, posicoes: posicoes.size, m3: arred(m3Wms, 3), m3_incompleto: m3Falta, nao_contados: 0, valor_nao_contado: 0, diferentes: 0 } : null };
  /* o pai com saldo e nenhuma variação dele na lista: as peças das variações não estariam na foto — dito, nunca calado */
  const comFilho = new Set(o.produtos.filter((p) => p.idProdutoPai && !motivoFora(p)).map((p) => String(p.idProdutoPai)));
  const orfaos = o.produtos.filter((p) => motivoFora(p) === 'pai' && !comFilho.has(String(p.id)) && (o.saldos.get(String(p.id)) || {}).fis > 0);
  const avisos = (o.avisos || []).concat(orfaos.length ? [orfaos.length + ' produto(s) com variação têm saldo no Bling (' + orfaos.reduce((s, p) => s + o.saldos.get(String(p.id)).fis, 0) + ' peças) e as variações não vieram na lista: não estão somados. Ex.: ' + orfaos.slice(0, 3).map((p) => p.codigo || p.id).join(', ')] : []);
  if (o.atrasada) r.atrasada = true;
  if (o.wms_erro) r.wms_erro = String(o.wms_erro);
  if (avisos.length) r.avisos = avisos;
  const deps = new Map((o.depositos || []).map((d) => [String(d.id), { id: String(d.id), nome: d.nome, skus: 0, pecas: 0, valor: 0 }]));
  for (const it of linhas) {
    if (it.contado !== undefined && !it.caixa_de) { r.wms.pecas += it.contado; if (it.contado > 0) r.wms.skus++; }
    if (it.caixa_de || it.fora) continue;   /* (o kit contado no WMS: o saldo dele nem é perguntado) */
    if (it.fis === null) { r.sem_saldo++; continue; }
    if (comWms) {
      if (it.contado === undefined) { if (it.fis > 0) { r.wms.nao_contados++; r.wms.valor_nao_contado += it.valor || 0; } }
      else if (it.contado !== it.fis) { r.wms.diferentes++; }
    }
    if (it.fis < 0) { r.negativos.skus++; r.negativos.pecas += it.fis; r.negativos.valor += it.valor || 0; continue; }
    if (it.fis === 0) continue;
    r.skus++; r.pecas += it.fis;
    if (it.valor === null) r.sem_custo++; else r.valor += it.valor;
    if (it.m3 === null) r.sem_m3++; else r.m3 += it.fis * it.m3;
    if (it.kg === null) r.sem_peso++; else r.kg += it.fis * it.kg;
  }
  /* por depósito: o que cada um tem (o positivo dele), com o custo da peça; o negativo vai à parte (`negativas`) — e o depósito que só tem negativo fica, senão a planilha perde a coluna dele */
  for (const it of linhas) for (const id of Object.keys(it.dep || {})) {
    const q = it.dep[id];
    const d = deps.get(id) || deps.set(id, { id, nome: 'depósito ' + id, skus: 0, pecas: 0, valor: 0 }).get(id);
    if (q < 0) { d.negativas = (d.negativas || 0) + q; continue; }
    d.skus++; d.pecas += q; d.valor += it.custo === null ? 0 : Math.round(q * it.custo * 100);
  }
  r.depositos = Array.from(deps.values()).filter((d) => d.skus || d.negativas).sort((a, b) => b.pecas - a.pecas);
  r.m3 = arred(r.m3, 3); r.kg = arred(r.kg, 1); r.pecas = arred(r.pecas, 3);
  return { resumo: r, itens: linhas };
}

/* ── a guarda ── */
const arq = (dir, dia, fim) => { if (!ehDia(dia)) throw new Error('estoque-foto: dia inválido'); return path.join(dir, PASTA, dia + fim); };
const doDia = (dir, dia) => { try { return fs.readdirSync(path.join(dir, PASTA)).filter((x) => x.startsWith(dia + '.') && x.endsWith('.json.gz')); } catch (e) { return []; } };
const tirarArq = (dir, x) => { try { fs.unlinkSync(path.join(dir, PASTA, x)); } catch (e) { /* o próximo passa de novo */ } };
/* tirada antes da hora do relógio (ou o resumo não lê): não é a do fim do dia */
const provisoria = (r) => !!r.erro || !(Date.parse(r.em) >= Date.parse(r.dia + 'T' + HORA + ':' + MINUTO + ':00-03:00'));
function gravar(dir, foto, hoje) {
  const dia = foto.resumo.dia;
  if (dia !== hoje && existe(dir, dia) && !provisoria(resumoDe(dir, dia))) return { ok: false, erro: 'a foto de um dia que já passou não é trocada' };
  const arquivo = dia + '.' + crypto.randomBytes(5).toString('hex') + '.json.gz';
  try {
    gravarAtomico(path.join(dir, PASTA, arquivo), zlib.gzipSync(Buffer.from(JSON.stringify({ v: V, itens: foto.itens }), 'utf8')), { sincronizar: true });
    gravarAtomico(arq(dir, dia, '.resumo.json'), JSON.stringify(Object.assign({}, foto.resumo, { arquivo })), { sincronizar: true });
  } catch (e) { tirarArq(dir, arquivo); return { ok: false, erro: 'não consegui guardar a foto (' + ((e && e.code) || 'disco') + ')' }; }
  for (const x of doDia(dir, dia)) if (x !== arquivo) tirarArq(dir, x);   /* (a versão de antes e a que sobrou de uma queda) */
  return { ok: true };
}
function existe(dir, dia) { return fs.existsSync(arq(dir, dia, '.resumo.json')); }
function dias(dir) {
  let n; try { n = fs.readdirSync(path.join(dir, PASTA)); } catch (e) { if (e && e.code === 'ENOENT') return []; throw e; }
  return n.map((x) => /^(.+)\.resumo\.json$/.exec(x)).filter((m) => m && ehDia(m[1])).map((m) => m[1]).sort().reverse();
}
/* os resumos, do mais novo; o que não lê aparece com o erro (nunca some calado) */
function lista(dir) { return dias(dir).map((dia) => resumoDe(dir, dia)); }
function resumoDe(dir, dia) {
  try { const r = JSON.parse(fs.readFileSync(arq(dir, dia, '.resumo.json'), 'utf8')); if (r && r.dia === dia) return r; } catch (e) { /* cai no erro */ }
  return { dia, erro: 'não consegui ler esta foto' };
}
function ler(dir, dia) {
  if (!ehDia(dia) || !existe(dir, dia)) return { ok: false, status: 404, erro: 'não há foto desse dia' };
  const r = resumoDe(dir, dia);
  try { if (!r.erro && new RegExp('^' + dia + '\\.[0-9a-f]{10}\\.json\\.gz$').test(r.arquivo)) { const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, PASTA, r.arquivo))).toString('utf8')); if (d && Array.isArray(d.itens)) return { ok: true, resumo: r, itens: d.itens }; } } catch (e) { /* ilegível */ }
  return { ok: false, status: 500, erro: 'não consegui ler a foto desse dia' };
}
/* tira as velhas: mais de DIAS dias, menos a última guardada de cada mês → os dias tirados */
function podar(dir, hoje) {
  const todos = dias(dir), limite = new Date(Date.parse(hoje + 'T12:00:00Z') - DIAS * 864e5).toISOString().slice(0, 10), visto = new Set(), sairam = [];
  for (const d of todos) {
    const ultimo = !visto.has(d.slice(0, 7)); visto.add(d.slice(0, 7));
    if (d >= limite || ultimo) continue;
    try { fs.unlinkSync(arq(dir, d, '.resumo.json')); doDia(dir, d).forEach((x) => tirarArq(dir, x)); sairam.push(d); } catch (e) { /* tenta de novo amanhã */ }
  }
  return sairam;
}

/* o que a tela filtra: 'nao_contados' | 'diferentes' | 'sem_custo' | 'negativos' | '' (todos), e a busca (SKU, EAN, título ou posição) */
const FILTROS = {
  nao_contados: (it) => it.fis > 0 && it.contado === undefined && !it.caixa_de,
  diferentes: (it) => it.fis !== null && it.contado !== undefined && it.contado !== it.fis && !it.caixa_de,
  sem_custo: (it) => it.fis > 0 && it.custo === null, negativos: (it) => it.fis < 0 };
const limpo = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function filtrar(itens, so, q) {
  const f = Object.prototype.hasOwnProperty.call(FILTROS, so) ? FILTROS[so] : null, ps = limpo(q).split(/\s+/).filter(Boolean);
  return itens.filter((it) => (!f || f(it)) && (!ps.length || ((t) => ps.every((p) => t.includes(p)))(limpo([it.sku, it.ean, it.nome].concat((it.pos || []).map((x) => x.e)).join(' ')))));
}

/* a planilha: os produtos, as posições e o resumo */
function abas(foto) {
  const r = foto.resumo, wms = !!r.wms, br = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : null);
  const DE = { dashboard: 'custo do dashboard', bling: 'cadastro do Bling', tabela: 'tabela de produtos' }, SIT = { I: 'inativo' }, c = (titulo, largura, casas) => ({ titulo, largura, casas });
  const real = (v) => (v === null || v === undefined ? null : v / 100), xq = (v, q) => (v === null || q === null ? null : arred(v * q, 6));
  const produtos = { nome: 'Produtos', colunas: [c('SKU', 18), c('EAN', 16), c('Título', 60), c('Posições', 34), c('Quantidade (Bling)', 14, 0), c('Disponível (Bling)', 14, 0)].concat(r.depositos.map((d) => c('Depósito: ' + d.nome, 16, 0)),
    wms ? [c('Contado no WMS', 14, 0), c('Área de defeito', 12, 0), c('Diferença (WMS − Bling)', 14, 0), c('Última contagem', 17)] : [], [c('Custo un. (R$)', 12, 2), c('Custo de onde', 20), c('Valor (R$)', 14, 2), c('m³ da peça', 12, 6), c('m³ total', 12, 6), c('Peso da peça (kg)', 12, 2), c('Peso total (kg)', 12, 2), c('ID no Bling', 14), c('Observação', 30)]),
    linhas: foto.itens.map((it) => [it.sku, it.ean, it.nome, (it.pos || []).map((p) => p.e + ' (' + p.q + ')').join(', '), it.fis, it.vir].concat(r.depositos.map((d) => (it.fis === null ? null : (it.dep || {})[d.id] || 0)),
      wms ? [it.contado === undefined ? null : it.contado, it.defeito || null, it.contado === undefined || it.fis === null ? null : it.contado - it.fis, br(it.contado_em)] : [], [it.custo, DE[it.custo_de] || null, real(it.valor), it.m3, xq(it.m3, it.fis), it.kg, xq(it.kg, it.fis), it.id,
        [it.caixa_de ? 'caixa do produto ' + it.caixa_de : null, it.fora ? 'no Bling é ' + ({ kit: 'kit', pai: 'produto pai de variação', servico: 'serviço', excluido: 'produto excluído' })[it.fora] + ': o saldo não entra' : null, !it.caixa_de && !it.fora && it.fis === null ? 'saldo não lido no Bling' : null, wms && FILTROS.nao_contados(it) ? 'não contado no WMS' : null, SIT[it.situacao] || null].filter(Boolean).join('; ')])) };
  const linhasPos = [];
  for (const it of foto.itens) for (const p of it.pos || []) linhasPos.push([p.e, it.sku, it.ean, it.nome, p.q, p.master ? (p.por_caixa ? 'sim, ' + p.por_caixa + ' por caixa' : 'sim') : null, p.defeito ? 'sim' : null, it.custo, it.custo === null ? null : real(Math.round(it.custo * p.q * 100)), p.m3 === undefined ? null : p.m3, br(p.em), p.por]);
  linhasPos.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1));
  const posicoes = { nome: 'Posições', colunas: [c('Posição', 14), c('SKU', 18), c('EAN', 16), c('Título', 60), c('Quantidade', 12, 0), c('Caixa master', 18), c('Defeito', 9), c('Custo un. (R$)', 12, 2), c('Valor (R$)', 14, 2), c('m³', 12, 6), c('Contado em', 17), c('Contado por', 16)], linhas: linhasPos };
  const l = [['Dia', r.dia.split('-').reverse().join('/')], ['Lido no Bling em', br(r.em) + (r.atrasada ? ' (depois da meia-noite: já é o dia seguinte)' : '')], ['SKUs com estoque', r.skus], ['Peças', r.pecas], ['Valor em estoque (R$)', real(r.valor)], ['m³', r.m3], ['Peso (kg)', r.kg],
    ['SKUs sem custo (não entram no valor)', r.sem_custo], ['SKUs sem medida (não entram no m³)', r.sem_m3], ['SKUs sem peso (não entram no peso)', r.sem_peso], ['SKUs com o saldo não lido', r.sem_saldo], ['SKUs com saldo negativo (não entram no valor)', r.negativos.skus]];
  for (const d of r.depositos) l.push(['Depósito ' + d.nome + ': peças', d.pecas], ['Depósito ' + d.nome + ': valor (R$)', real(d.valor)], ...(d.negativas ? [['Depósito ' + d.nome + ': saldo negativo (não entra no valor)', d.negativas]] : []));
  if (wms) l.push(['Peças contadas no WMS', r.wms.pecas], ['SKUs com estoque no Bling e não contados no WMS', r.wms.nao_contados], ['Valor não contado (R$)', real(r.wms.valor_nao_contado)], ['SKUs com o contado diferente do Bling', r.wms.diferentes]);
  if (r.wms_erro) l.push(['WMS', r.wms_erro]);
  for (const a of r.avisos || []) l.push(['Aviso', a]);
  const resumo = { nome: 'Resumo', colunas: [c('O quê', 50), c('Valor', 40)], linhas: l };
  return (wms ? [produtos, posicoes, resumo] : [produtos, resumo]);
}

module.exports = { HORA, MINUTO, provisoria, montar, saldoDoBling, motivoFora, gravar, existe, dias, lista, resumoDe, ler, podar, filtrar, abas, FILTROS, DIAS, PASTA, ehDia, diaSP, vespera };
