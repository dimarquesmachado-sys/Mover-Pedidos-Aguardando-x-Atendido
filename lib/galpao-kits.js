'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-kits.js — A COMPOSIÇÃO DOS KITS VENDIDOS (16/12/2026 — passo 6d do norte do estoque, docs/NORTE-ESTOQUE-INTELIGENTE.md)

   O dono, 16/12: "Kit é virtual no bling. Nao conta como produto mesmo, tanto q na Nf lança os produtos únicos qdo vende". O galpão
   guarda e separa os PRODUTOS ÚNICOS; o histórico de vendas (lib/galpao-vendas) tem o item do PEDIDO — o SKU do kit. Pra saber
   quanto cada produto único sai (o giro, 6d), cada kit vendido vira os produtos dele × a quantidade, como a separação já faz
   (lib/checkout/ciclo-empresa). Aqui fica, por SKU, o que ele é:
     · `kit: false` — o produto único (sai ele mesmo);
     · `kit: true, comps: [{ sku, qtd, id? }]` — o kit e os produtos dele (quantos de cada num kit);
     · `kit: true, comps: []` + `sem_composicao` — o Bling diz que é kit (formato E) e não diz de quê: não dá pra desmontar;
     · `pai: true` — o pai de variação (grade): o estoque mora nas variações;
     · `nao_achado` — o Bling não conhece o código (o cadastro apagado, excluído ou renomeado).

   QUAIS SKUs: os vendidos nos últimos DIAS_VENDAS dias (o histórico da empresa) e — Codex #1361 — os COMPONENTES dos kits (um kit
   pode ter outro kit dentro: o de dentro também é lido, até chegar nos produtos únicos). 18/12 (6d4): e os vendidos no MESMO PERÍODO
   DO ANO PASSADO (lib/galpao-temporada › lerVendidos — o kit que só vende na temporada também é desmontado); essa parte que não lê
   não derruba a noite: vai dita (`temporada_erro`).

   DE ONDE VEM, gastando o mínimo da cota do Bling (a cota é da conta):
     1. o produto CONTADO no galpão é produto único (o WMS não deixa contar kit nem pai — lib/checkout/rotas-contagem): sem Bling;
     2. o que já foi lido e está dentro da VALIDADE_DIAS: o guardado;
     3. o kit NUNCA lido que já passou pelo checkout: a composição dele está guardada (`kit-estrutura.json`, pelo ID do Bling —
        gravada por lib/checkout/ciclo-empresa), e o ID sai do código pela tabela de produtos do Bling que o admin sobe
        (lib/galpao-catalogo › acharId): sem Bling. Ele vale VALIDADE_CHECKOUT_DIAS e é RELIDO no Bling (Codex #1361: o checkout
        reaproveita a composição guardada pra sempre — não é a prova de que ela ainda vale — e a tabela pode estar velha);
     4. o resto, no Bling: o código → o cadastro pela MESMA regra dos checkouts (lib/checkout/produto-ativo › resolverProdutoPorSku —
        nunca o cadastro excluído, o ativo antes do inativo, as três caixas do código; Codex #1361), e o detalhe (`/produtos/{id}`:
        `estrutura.componentes` decide, não o `formato` da lista). O ID que veio da tabela é conferido pelo código do detalhe: o que não
        bate (renomeado, passado pra outro cadastro) ou não existe mais é buscado pelo código. O código de cada componente: o que vier nele,
        ou o do produto contado com aquele ID, ou o detalhe dele no Bling (nunca a tabela: o código de hoje é o do detalhe). De
        madrugada, pelo porteiro, no máximo MAX_POR_NOITE chamadas por noite (o resto, na próxima — o teto não é erro). O que o Bling não responde (sem rede, 429, 5xx, a busca que não conclui) PÁRA a
        noite: o lido fica, e a etapa diz.
   O nunca lido vem antes do vencido; o vencido, do mais velho pro mais novo. A empresa com o WMS desligado (a ficha `galpao: false`)
   não gasta cota com isso (a etapa diz).

   explodir(guardado, sku, qtd) → { sabido: true, itens: [{ sku, qtd }] } | { sabido: false, motivo } — o consumidor (o giro, 6d):
     o produto único vira ele mesmo; o kit, os produtos dele × a quantidade, descendo pelos kits de dentro (até MAX_NIVEIS, sem
     andar em círculo); o que não se sabe é "não sei" (nunca zero calado nem o kit de dentro contado como produto).
   criar({ CACHE_DIR, blingGet, empresa, estoque?, lerVendidos?, agora?, dorme?, pausaMs?, maxPorNoite? }) → { rodar, estado, ler }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');

const ARQUIVO = 'galpao-kits.json';
const MAX_POR_NOITE = 1500;   /* (chamadas ao Bling por noite — a mesma régua dos pesos, lib/galpao-pesos) */
const VALIDADE_DIAS = 30;
const VALIDADE_CHECKOUT_DIAS = 7;   /* (o kit tirado do checkout pelo ID da tabela: conferido no Bling em até uma semana) */
const MAX_OUTROS_SEGUIDOS = 20;   /* (códigos seguidos em que o Bling devolveu só outros produtos: aí ele não está filtrando, e a noite para) */
const MAX_NIVEIS = 5;         /* (kit dentro de kit dentro de kit…: mais fundo que isso é cadastro em círculo) */
const DIA_MS = 86400000;
const DEFINITIVO = new Set([400, 404, 422]);
const chaveDe = (s) => String(s == null ? '' : s).trim().toUpperCase();
const objeto = (x) => !!(x && typeof x === 'object' && !Array.isArray(x));

/* os componentes do detalhe do Bling (os nomes que a trava do lançamento lê — lib/checkout/rotas-contagem) */
function componentesDe(prod) {
  const c = (prod && ((prod.estrutura && (prod.estrutura.componentes || prod.estrutura.itens)) || prod.composicao || prod.componentes)) || [];
  return Array.isArray(c) ? c : [];
}
const compsValidos = (cs) => Array.isArray(cs) && cs.length > 0 && cs.every((c) => c && chaveDe(c.sku) && Number(c.qtd) > 0);

/* O PRODUTO DESMONTADO: `guardado` = o arquivo ({ skus }); → { sabido: true, itens } | { sabido: false, motivo } */
function explodir(guardado, sku, qtd) {
  const q = Number(qtd);
  if (!(q > 0)) return { sabido: false, motivo: 'sem_quantidade' };
  const soma = new Map();
  const r = descer(guardado, chaveDe(sku), q, 0, soma);
  return r.sabido ? { sabido: true, itens: [...soma].map(([s, n]) => ({ sku: s, qtd: n })) } : r;
}
/* (o círculo — o kit A dentro do B dentro do A — pára no limite de níveis, como o kit fundo demais: "não sei") */
function descer(g, k, q, nivel, soma) {
  const pre = nivel ? 'componente_' : '';
  const e = k && g && objeto(g.skus) ? g.skus[k] : null;
  if (!objeto(e)) return { sabido: false, motivo: pre + 'nao_lido' };
  if (e.nao_achado) return { sabido: false, motivo: pre + 'nao_achado' };
  if (e.pai) return { sabido: false, motivo: pre + 'pai' };
  if (e.kit === false) { soma.set(k, (soma.get(k) || 0) + q); return { sabido: true }; }
  if (e.kit !== true || !compsValidos(e.comps)) return { sabido: false, motivo: pre + 'sem_composicao' };
  if (nivel >= MAX_NIVEIS) return { sabido: false, motivo: 'kit_em_circulo' };
  for (const c of e.comps) {
    const s = descer(g, chaveDe(c.sku), q * Number(c.qtd), nivel + 1, soma);
    if (!s.sabido) return s;
  }
  return { sabido: true };
}

/* o arquivo → { ok, dados } | { ok: false, erro } (o que não existe: nada lido ainda) */
function lerArquivo(dir) {
  const arq = path.join(dir, ARQUIVO);
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, dados: { skus: {} } } : { ok: false, erro: 'não deu pra ler a composição dos kits (' + ((e && e.message) || e) + ')' }; }
  let j;
  try { j = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'o arquivo da composição dos kits está ilegível' }; }
  if (!objeto(j) || !objeto(j.skus)) return { ok: false, erro: 'o arquivo da composição dos kits está num formato desconhecido' };
  return { ok: true, dados: j };
}

function criar(o) {
  if (!o || !o.CACHE_DIR || typeof o.blingGet !== 'function' || !o.empresa) throw new Error('lib/galpao-kits: falta CACHE_DIR, blingGet ou empresa');
  const dir = o.CACHE_DIR, arq = path.join(dir, ARQUIVO);
  const agora = typeof o.agora === 'function' ? o.agora : () => Date.now();
  const dorme = typeof o.dorme === 'function' ? o.dorme : (ms) => new Promise((ok) => setTimeout(ok, ms));
  const pausa = Number(o.pausaMs) >= 0 ? Number(o.pausaMs) : 400;
  const max = Number(o.maxPorNoite) > 0 ? Math.floor(Number(o.maxPorNoite)) : MAX_POR_NOITE;
  const estoque = () => o.estoque || require('./galpao-estoque').criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const lerVendidos = typeof o.lerVendidos === 'function' ? o.lerVendidos : () => require('./galpao-temporada').lerVendidos({ empresa: o.empresa, agora: agora() });
  const GCAT = require('./galpao-catalogo');
  const { resolverProdutoPorSku } = require('./checkout/produto-ativo');
  let rodando = false, ultima = null;

  /* a composição guardada pelo checkout (pelo ID do Bling) → { kits: { id: [{ sku, qtd }] }, escritos: [[chave, como está escrito]] } (o
     componente sem SKU invalida o kit inteiro; Codex #1361: o código como o checkout guardou — o Bling compara o código exato) */
  function kitsDoCheckout() {
    let j = null;
    try { j = JSON.parse(fs.readFileSync(path.join(dir, 'kit-estrutura.json'), 'utf8')); } catch (e) { j = null; }
    const r = {}, escritos = [];
    const kits = j && objeto(j.kits) ? j.kits : {};
    for (const id of Object.keys(kits)) {
      if (!compsValidos(kits[id])) continue;
      r[String(id)] = kits[id].map((c) => ({ sku: chaveDe(c.sku), qtd: Number(c.qtd) }));
      for (const c of kits[id]) escritos.push([chaveDe(c.sku), String(c.sku).trim()]);
    }
    return { kits: r, escritos };
  }
  /* o ID do Bling de um código, pela tabela de produtos guardada (o código exato) | null */
  const idDaTabela = (sku) => { try { return GCAT.acharId(dir, sku, 'codigo') || null; } catch (e) { return null; } };
  async function rodar() {
    if (rodando) return { ok: false, erro: 'já está rodando' };
    rodando = true;
    try { ultima = Object.assign(await rodada(), { fim: new Date(agora()).toISOString() }); }
    catch (e) { ultima = { ok: false, erro: String((e && e.message) || e).slice(0, 300), fim: new Date(agora()).toISOString() }; }
    finally { rodando = false; }
    return ultima;
  }

  async function rodada() {
    const v = await lerVendidos();
    if (!v || v.ok !== true || !Array.isArray(v.linhas)) return { ok: false, erro: (v && v.erro) || 'não consegui ler o histórico de vendas' };
    const g = lerArquivo(dir);
    if (!g.ok) return { ok: false, erro: g.erro };
    const res = estoque().resumo();
    if (!res || !res.ok || !Array.isArray(res.produtos)) return { ok: false, erro: (res && res.erro) || 'não consegui ler a contagem do galpão' };
    const d = g.dados, em = () => new Date(agora()).toISOString();
    const contados = new Set(res.produtos.map((p) => chaveDe(p && p.chave)).filter(Boolean));
    const idsContados = new Map();
    /* (22/12, Codex #1452) a 📦 caixa 2+ do produto em mais de um volume (lib/galpao-volume) não é o produto do ID: fora desta volta */
    for (const p of res.produtos) if (p && p.id != null && String(p.id).trim() && !require('./galpao-volume').parte(dir, p.chave)) idsContados.set(String(p.id).trim(), chaveDe(p.chave));
    const ck = kitsDoCheckout(), doCheckout = ck.kits;
    /* cada SKU (a chave: sem espaço nas pontas, em maiúsculas) e como ele está ESCRITO (o Bling compara o código exato — Codex #1361):
       o do histórico de vendas, o do componente guardado pelo checkout e o que o Bling mandar no componente */
    const comoEscrito = new Map(), vendidos = [];
    const escrito = (k, s) => { if (k && !comoEscrito.has(k)) comoEscrito.set(k, s); };
    for (const l of v.linhas) {
      const k = chaveDe(l && l.sku);
      if (!k) continue;
      if (!comoEscrito.has(k)) vendidos.push(k);
      escrito(k, String(l.sku).trim());
    }
    vendidos.sort();
    for (const [k, s] of ck.escritos) escrito(k, s);
    const r = { ok: true, de: v.de || null, ate: v.ate || null, vendidos: vendidos.length, componentes: 0, do_galpao: 0, do_checkout: 0, guardados: 0, chamadas: 0, lidos: 0, kits: 0, simples: 0,
      pais: 0, nao_achados: 0, sem_composicao: 0, sem_certeza: 0, faltam: 0 };
    let mudou = false, outrosSeguidos = 0, lidosAteAqui = 0;
    /* (02/01/2027, Codex #2851) o 📥 Guardar pode ter aprendido um kit (`aprender`) enquanto esta volta esperava o Bling: o do disco, mais novo, fica */
    const salvar = () => { const x = lerArquivo(dir); if (x.ok) for (const k of Object.keys(x.dados.skus)) { const e = x.dados.skus[k], m = d.skus[k]; if (objeto(e) && Date.parse(e.em) > (objeto(m) ? Date.parse(m.em) || 0 : 0)) d.skus[k] = e; } gravarAtomico(arq, JSON.stringify(d)); };
    /* guarda o que o SKU é; `relido` (o que veio do Bling agora): a hora é renovada mesmo sem mudança (Codex #1361 — sem isso o igual
       ficava vencido e era relido toda noite, gastando o teto na frente dos outros) */
    const por = (k, novo, relido) => {
      const e = d.skus[k], semEm = (x) => { const y = Object.assign({}, x); delete y.em; return JSON.stringify(y); };
      if (relido || !objeto(e) || semEm(e) !== semEm(novo)) { d.skus[k] = Object.assign(novo, { em: em() }); mudou = true; }
    };
    /* (o do checkout vale menos: o ID dele veio da tabela, que pode estar velha — logo é conferido no Bling, Codex #1361) */
    const fresco = (e) => objeto(e) && Number.isFinite(Date.parse(e.em)) && agora() - Date.parse(e.em) < (e.fonte === 'checkout' ? VALIDADE_CHECKOUT_DIAS : VALIDADE_DIAS) * DIA_MS;
    const vistos = new Set(), fila = [], vendidoSet = new Set(vendidos);
    /* O QUE DÁ PRA SABER SEM O BLING (o contado, o guardado na validade, o kit nunca lido do checkout); o resto vai pra fila. Os
       componentes de um kit sabido entram também (o kit de dentro) */
    const semBling = (k, idConhecido, componente) => {
      if (!k || vistos.has(k)) return;
      vistos.add(k);
      if (componente && !vendidoSet.has(k)) r.componentes++;   /* (os componentes que ninguém vendeu sozinhos) */
      const e = d.skus[k];
      if (contados.has(k)) { por(k, { kit: false, fonte: 'galpao' }); r.do_galpao++; return; }
      if (fresco(e)) { r.guardados++; dosComponentes(e); return; }
      const id = idConhecido || idDaTabela(comoEscrito.get(k) || k) || idDaTabela(k);   /* (como está escrito; senão, em maiúsculas) */
      if (!objeto(e) && id && doCheckout[String(id)]) { por(k, { id: String(id), kit: true, comps: doCheckout[String(id)], fonte: 'checkout' }); r.do_checkout++; dosComponentes(d.skus[k]); return; }
      fila.push({ k, id: id ? String(id) : null, lido: objeto(e) && Number.isFinite(Date.parse(e.em)) ? Date.parse(e.em) : 0 });
    };
    const dosComponentes = (e) => { if (e && e.kit === true && Array.isArray(e.comps)) for (const c of e.comps) semBling(chaveDe(c && c.sku), c && c.id != null ? String(c.id) : null, true); };
    for (const k of vendidos) semBling(k, null, false);
    /* os nunca lidos primeiro (sem hora: 0); depois os vencidos, do mais velho */
    fila.sort((a, b) => a.lido - b.lido || (a.k < b.k ? -1 : 1));
    /* uma chamada ao Bling, contada no teto → { ok, status, data } (o teto: { ok: false, teto: true }) */
    let noTeto = false;
    const chamar = async (rota) => {
      if (r.chamadas >= max) { noTeto = true; return { ok: false, status: 0, teto: true }; }
      if (r.chamadas > 0) await dorme(pausa);
      r.chamadas++;
      try { return (await o.blingGet(rota)) || { ok: false, status: 0 }; } catch (e) { return { ok: false, status: 0, erro: String((e && e.message) || e) }; }
    };
    const pararCom = (txt) => { r.parou = txt + ' — o resto fica pra próxima noite'; };
    const produtoDe = (resp) => (resp && resp.ok && resp.data && objeto(resp.data.data) ? resp.data.data : null);
    filaToda: for (let i = 0; i < fila.length; i++) {   /* (a fila cresce: os componentes dos kits lidos no Bling entram no fim) */
      const it = fila[i];
      let id = it.id, conferir = !!id, prod = null;   /* (o ID que não veio da busca desta vez — da tabela ou do componente — é conferido) */
      for (;;) {
        if (!id) {
          /* o código → o cadastro: a regra dos checkouts (nunca o excluído; o ativo antes; as três caixas do código) */
          const rp = await resolverProdutoPorSku(comoEscrito.get(it.k) || it.k, chamar);
          if (noTeto) break filaToda;
          /* Codex #1361: o inativo (ou sem situação) só vale com a busca INTEIRA — com uma caixa do código que falhou, o ativo pode
             estar nela: não conclui, fica pra próxima */
          if (!rp.produto || (rp.inconclusivo && !rp.ativo)) {
            /* 29/12 — o Bling respondeu, mas com outros produtos (não filtrou por este código): o código fica pra próxima noite e a fila segue.
               Parar aqui prenderia todos os de trás, noite após noite, no mesmo código. Vários seguidos: o Bling é que não está filtrando — para */
            if (rp.soOutros) {
              if (r.lidos !== lidosAteAqui) { outrosSeguidos = 0; lidosAteAqui = r.lidos; }   /* (leu algum no meio, por qualquer caminho: a conta recomeça) */
              if (++outrosSeguidos < MAX_OUTROS_SEGUIDOS) { r.sem_certeza++; continue filaToda; }
            }
            if (rp.inconclusivo) { pararCom('o Bling não respondeu a busca do código ' + it.k + ' (' + (rp.motivo || 'sem resposta') + ')'); break filaToda; }
            por(it.k, { nao_achado: true, fonte: 'bling' }, true); r.nao_achados++; r.lidos++;
            continue filaToda;
          }
          if (rp.produto.id == null || !String(rp.produto.id).trim()) { pararCom('o Bling achou o código ' + it.k + ' sem o ID do cadastro'); break filaToda; }
          id = String(rp.produto.id);
        }
        const det = await chamar('/produtos/' + encodeURIComponent(id));
        if (noTeto) break filaToda;
        const sumiu = !det.ok && DEFINITIVO.has(det.status);
        prod = sumiu ? null : produtoDe(det);
        /* Codex #1361: o ID que veio da TABELA de produtos (a planilha exportada antes) pode ser de outro cadastro hoje — o código
           renomeado ou passado pra outro. Confere o código do detalhe (como lib/checkout/rotas-catalogo): o cadastro que não existe
           mais ou o código que não bate → busca pelo código, uma vez (a busca é a última palavra) */
        if (conferir && (sumiu || (prod && chaveDe(prod.codigo) !== it.k))) { id = null; conferir = false; continue; }
        if (sumiu) { por(it.k, { id, nao_achado: true, fonte: 'bling' }, true); r.nao_achados++; r.lidos++; continue filaToda; }
        if (!prod) { pararCom('o Bling não respondeu o produto ' + it.k + ' (HTTP ' + (det.status || '?') + ')'); break filaToda; }
        break;
      }
      const cs = componentesDe(prod), fmt = String(prod.formato || '').toUpperCase();
      if (cs.length) {
        const comps = [];
        let falhou = null;
        for (const c of cs) {
          const cid = c && ((c.produto && c.produto.id) || c.idProduto || c.id);
          /* o código do componente: o que veio nele, ou o do produto contado com esse ID, ou o detalhe dele no Bling — nunca a tabela de
             produtos (Codex #1361: o código que estava na planilha pode ter mudado; o do detalhe é o de hoje) */
          let sku = chaveDe(c && c.produto && c.produto.codigo) || (cid != null ? (idsContados.get(String(cid)) || null) : null);
          if (sku && c && c.produto && chaveDe(c.produto.codigo) === sku) escrito(sku, String(c.produto.codigo).trim());
          if (!sku && cid != null) {
            const pc = produtoDe(await chamar('/produtos/' + encodeURIComponent(cid)));
            if (noTeto) { falhou = 'teto'; break; }
            if (!pc) { falhou = 'o Bling não respondeu o componente ' + cid + ' do kit ' + it.k; break; }
            sku = chaveDe(pc.codigo) || null;
            if (sku) escrito(sku, String(pc.codigo).trim());
          }
          if (!sku) { falhou = 'o componente ' + (cid == null ? '?' : cid) + ' do kit ' + it.k + ' veio sem código'; break; }
          comps.push(Object.assign({ sku, qtd: Number(c.quantidade) > 0 ? Number(c.quantidade) : 1 }, cid != null ? { id: String(cid) } : {}));
        }
        if (falhou === 'teto') break;
        if (falhou) { pararCom(falhou); break; }
        por(it.k, { id, kit: true, comps, fonte: 'bling' }, true); r.kits++;
        dosComponentes(d.skus[it.k]);   /* (o kit de dentro também: o componente que ninguém sabe o que é vai pro fim da fila) */
      } else if (fmt === 'E') { por(it.k, { id, kit: true, comps: [], sem_composicao: true, fonte: 'bling' }, true); r.sem_composicao++; }
      else if (fmt === 'V') { por(it.k, { id, pai: true, fonte: 'bling' }, true); r.pais++; }
      else { por(it.k, { id, kit: false, fonte: 'bling' }, true); r.simples++; }
      r.lidos++;
      if (r.lidos % 50 === 0 && mudou) salvar();
    }
    r.faltam = fila.length - r.lidos;
    if (v.temporada) r.temporada = v.temporada;
    if (v.temporada_erro) r.temporada_erro = String(v.temporada_erro).slice(0, 200);
    if (mudou) salvar();
    return r;
  }

  return {
    rodar,
    estado: () => ({ ok: true, rodando, ultima }),
    ler: () => lerArquivo(dir),
  };
}

/* 02/01/2027 — UM SKU, AGORA (o 1º lugar dele no galpão, vindo de uma nota — lib/checkout/rotas-galpao-entradas): é kit? → { kit: true, comps } (e fica guardado, com a mesma régua da
   madrugada) | { kit: false } | null (o Bling não disse: não segura o galpão). O kit sem a composição: comps [] */
async function aprender(dir, sku, blingGet, op) {
  const k = chaveDe(sku), o = op || {}, t0 = o.agora == null ? Date.now() : o.agora; if (!k || typeof blingGet !== 'function') return null;
  const g = lerArquivo(dir), ja = g.ok && Object.prototype.hasOwnProperty.call(g.dados.skus, k) ? g.dados.skus[k] : null; if (objeto(ja) && typeof ja.kit === 'boolean' && t0 - Date.parse(ja.em) < VALIDADE_DIAS * DIA_MS) return { kit: ja.kit, comps: ja.comps || [] };
  const ler = async () => {
    const { resolverProdutoPorSku } = require('./checkout/produto-ativo'), rp = await resolverProdutoPorSku(String(sku).trim(), blingGet), id = rp && rp.produto && rp.produto.id; if (id == null || (rp.inconclusivo && !rp.ativo)) return null;   /* (o inativo só vale com a busca inteira, como na madrugada — Codex #1361, #2851) */
    const det = async (i) => { const r = await blingGet('/produtos/' + encodeURIComponent(i)); return r && r.ok && r.data && objeto(r.data.data) ? r.data.data : null; }, prod = await det(id); if (!prod) return null;
    const cs = componentesDe(prod), comps = []; if (!cs.length) return String(prod.formato || '').toUpperCase() === 'E' ? { id: String(id), kit: true, comps: [], sem_composicao: true } : { id: String(id), kit: false };
    for (const c of cs) { const cid = c && ((c.produto && c.produto.id) || c.idProduto || c.id), p = (c && c.produto && c.produto.codigo) || (cid != null ? ((await det(cid)) || {}).codigo : null); if (!chaveDe(p)) return null; comps.push(Object.assign({ sku: chaveDe(p), qtd: Number(c.quantidade) > 0 ? Number(c.quantidade) : 1 }, cid != null ? { id: String(cid) } : {})); }
    return { id: String(id), kit: true, comps };
  };
  let tm = null, e = null; try { e = await Promise.race([ler(), new Promise((ok) => { tm = setTimeout(() => ok(null), Number(o.esperaMs) > 0 ? Number(o.esperaMs) : 15000); })]); } catch (x) { e = null; } finally { clearTimeout(tm); }
  if (!e) return null;
  const d = lerArquivo(dir); if (d.ok) { d.dados.skus[k] = Object.assign(e, { fonte: 'bling', em: new Date(t0).toISOString() }); try { gravarAtomico(path.join(dir, ARQUIVO), JSON.stringify(d.dados)); } catch (x) { /* (a próxima pergunta lê de novo) */ } }
  return { kit: e.kit, comps: e.comps || [] };
}

/* a linha da etapa da madrugada */
function texto(r) {
  if (!r || typeof r !== 'object') return '✗ sem resposta';
  if (!r.ok) return '✗ ' + (r.erro || 'sem resposta');
  return r.vendidos + ' SKU(s) vendido(s)' + (r.de && r.ate ? ' de ' + r.de + ' a ' + r.ate : '') + (r.componentes ? ' e ' + r.componentes + ' componente(s) de kit' : '') + ': ' +
    r.do_galpao + ' contado(s) no galpão, ' + r.do_checkout + ' kit(s) do checkout, ' + r.guardados + ' já lido(s); do Bling, ' + r.lidos + ' lido(s) (' + r.kits + ' kit(s), ' +
    r.simples + ' único(s)' + (r.pais ? ', ' + r.pais + ' pai(s) de variação' : '') + (r.nao_achados ? ', ' + r.nao_achados + ' não achado(s)' : '') +
    (r.sem_composicao ? ', ' + r.sem_composicao + ' kit(s) sem a composição' : '') + ') em ' + r.chamadas + ' chamada(s)' + (r.faltam ? ' · faltam ' + r.faltam : '') +
    (r.sem_certeza ? ' · ' + r.sem_certeza + ' código(s) em que o Bling respondeu com outro produto (de novo na próxima noite)' : '') +
    (r.parou ? ' · ⚠️ ' + r.parou : '') +
    (r.temporada ? ' · com os vendidos de ' + r.temporada.de + ' a ' + r.temporada.ate + ' (a temporada)' : '') +
    (r.temporada_erro ? ' · ⚠️ os vendidos do ano passado (a temporada) não leram: ' + r.temporada_erro : '');
}

module.exports = { ARQUIVO, MAX_POR_NOITE, MAX_OUTROS_SEGUIDOS, VALIDADE_DIAS, VALIDADE_CHECKOUT_DIAS, MAX_NIVEIS, componentesDe, explodir, lerArquivo, aprender, criar, texto };
