'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-kits.js — A COMPOSIÇÃO DOS KITS VENDIDOS (16/12/2026 — passo 6d do norte do estoque, docs/NORTE-ESTOQUE-INTELIGENTE.md)

   O dono, 16/12: "Kit é virtual no bling. Nao conta como produto mesmo, tanto q na Nf lança os produtos únicos qdo vende". O galpão
   guarda e separa os PRODUTOS ÚNICOS; o histórico de vendas (lib/galpao-vendas) tem o item do PEDIDO — o SKU do kit. Pra saber
   quanto cada produto único sai (o giro, 6d), cada kit vendido vira os produtos dele × a quantidade, como a separação já faz
   (lib/checkout/ciclo-empresa). Aqui fica, por SKU vendido, o que ele é:
     · `kit: false` — o produto único (sai ele mesmo);
     · `kit: true, comps: [{ sku, qtd }]` — o kit e os produtos dele (quantos de cada num kit);
     · `kit: true, comps: []` + `sem_composicao` — o Bling diz que é kit (formato E) e não diz de quê: não dá pra desmontar;
     · `pai: true` — o pai de variação (grade): o estoque mora nas variações;
     · `nao_achado` — o Bling não conhece o código (o cadastro apagado ou renomeado).

   DE ONDE VEM, gastando o mínimo da cota do Bling (a cota é da conta):
     1. o produto CONTADO no galpão é produto único (o WMS não deixa contar kit nem pai — lib/checkout/rotas-contagem): sem Bling;
     2. o kit que já passou pelo checkout: a composição dele já está guardada (`kit-estrutura.json`, pelo ID do Bling — gravada por
        lib/checkout/ciclo-empresa), e o ID sai do código pela tabela de produtos do Bling que o admin sobe (lib/galpao-catalogo ›
        acharId): sem Bling;
     3. o resto, no Bling: o código → o ID (`/produtos?codigo=`, como a trava do lançamento — lib/checkout/rotas-contagem ›
        ehKitNoBling) e o detalhe (`/produtos/{id}`: `estrutura.componentes` decide, não o `formato` da lista). O código de cada
        componente: o que vier nele, ou a tabela de produtos, ou o detalhe dele no Bling. De madrugada, pelo porteiro, no máximo
        MAX_POR_NOITE chamadas por noite (o resto, na próxima). O que o Bling não responde (sem rede, 429, 5xx) PÁRA a noite: o lido
        fica, e a etapa diz.
   O guardado vale VALIDADE_DIAS: depois disso o kit é relido (a composição pode ter mudado no Bling). O nunca lido vem antes.
   SÓ OS VENDIDOS: os SKUs que aparecem no histórico de vendas da empresa nos últimos DIAS_VENDAS dias. A empresa com o WMS desligado
   (a ficha `galpao: false`) não gasta cota com isso (a etapa diz que pulou).

   explodir(guardado, sku, qtd) → { sabido: true, itens: [{ sku, qtd }] } | { sabido: false, motivo } — o consumidor (o giro, 6d):
     o produto único vira ele mesmo; o kit, os produtos dele × a quantidade; o resto é "não sei" (nunca zero calado).
   criar({ CACHE_DIR, blingGet, empresa, estoque?, lerVendidos?, agora?, dorme?, pausaMs?, maxPorNoite? }) → { rodar, estado, ler }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');

const ARQUIVO = 'galpao-kits.json';
const MAX_POR_NOITE = 1500;   /* (chamadas ao Bling por noite — a mesma régua dos pesos, lib/galpao-pesos) */
const VALIDADE_DIAS = 30;
const DIA_MS = 86400000;
const DEFINITIVO = new Set([400, 404, 422]);
const chaveDe = (s) => String(s == null ? '' : s).trim().toUpperCase();
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/* os componentes do detalhe do Bling (os nomes que a trava do lançamento lê — lib/checkout/rotas-contagem) */
function componentesDe(prod) {
  const c = (prod && ((prod.estrutura && (prod.estrutura.componentes || prod.estrutura.itens)) || prod.composicao || prod.componentes)) || [];
  return Array.isArray(c) ? c : [];
}

/* O PRODUTO DESMONTADO: `guardado` = o arquivo ({ skus }); → { sabido: true, itens } | { sabido: false, motivo } */
function explodir(guardado, sku, qtd) {
  const q = Number(qtd);
  if (!(q > 0)) return { sabido: false, motivo: 'sem_quantidade' };
  const k = chaveDe(sku);
  const e = k && guardado && guardado.skus ? guardado.skus[k] : null;
  if (!e) return { sabido: false, motivo: 'nao_lido' };
  if (e.nao_achado) return { sabido: false, motivo: 'nao_achado' };
  if (e.pai) return { sabido: false, motivo: 'pai' };
  if (e.kit === false) return { sabido: true, itens: [{ sku: k, qtd: q }] };
  if (e.kit === true && Array.isArray(e.comps) && e.comps.length && e.comps.every((c) => c && chaveDe(c.sku) && Number(c.qtd) > 0)) {
    return { sabido: true, itens: e.comps.map((c) => ({ sku: chaveDe(c.sku), qtd: q * Number(c.qtd) })) };
  }
  return { sabido: false, motivo: 'sem_composicao' };
}

/* o arquivo → { ok, dados } | { ok: false, erro } (o que não existe: nada lido ainda) */
function lerArquivo(dir) {
  const arq = path.join(dir, ARQUIVO);
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, dados: { skus: {} } } : { ok: false, erro: 'não deu pra ler a composição dos kits (' + ((e && e.message) || e) + ')' }; }
  let j;
  try { j = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'o arquivo da composição dos kits está ilegível' }; }
  if (!j || typeof j !== 'object' || !j.skus || typeof j.skus !== 'object' || Array.isArray(j.skus)) return { ok: false, erro: 'o arquivo da composição dos kits está num formato desconhecido' };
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
  const lerVendidos = typeof o.lerVendidos === 'function' ? o.lerVendidos : () => require('./galpao-vendas').lerVendas({ empresa: o.empresa, agora: agora() });
  const GCAT = require('./galpao-catalogo');
  let rodando = false, ultima = null;

  /* a composição guardada pelo checkout (pelo ID do Bling) → { id: [{ sku, qtd }] } (o componente sem SKU invalida o kit inteiro) */
  function kitsDoCheckout() {
    let j = null;
    try { j = JSON.parse(fs.readFileSync(path.join(dir, 'kit-estrutura.json'), 'utf8')); } catch (e) { j = null; }
    const r = {};
    const kits = j && j.kits && typeof j.kits === 'object' && !Array.isArray(j.kits) ? j.kits : {};
    for (const id of Object.keys(kits)) {
      const cs = kits[id];
      if (Array.isArray(cs) && cs.length && cs.every((c) => c && chaveDe(c.sku) && Number(c.qtd) > 0)) r[String(id)] = cs.map((c) => ({ sku: chaveDe(c.sku), qtd: Number(c.qtd) }));
    }
    return r;
  }
  /* o ID do Bling de um código, pela tabela de produtos guardada (o código exato) | null */
  const idDaTabela = (sku) => { try { return GCAT.acharId(dir, sku, 'codigo') || null; } catch (e) { return null; } };
  /* o código de um ID, pela tabela | null */
  function codigoDaTabela(id) {
    let p = null;
    try { p = GCAT.produto(dir, String(id)); } catch (e) { p = null; }
    const pr = p && p.ok && p.produto;
    if (!pr) return null;
    const col = Object.keys(pr).find((c) => semAcento(c) === 'codigo');
    return col && chaveDe(pr[col]) ? chaveDe(pr[col]) : null;
  }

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
    for (const p of res.produtos) if (p && p.id != null && String(p.id).trim()) idsContados.set(String(p.id).trim(), chaveDe(p.chave));
    const doCheckout = kitsDoCheckout();
    /* cada SKU vendido (a chave: sem espaço nas pontas, em maiúsculas) e como ele veio escrito (o Bling compara o código exato) */
    const comoVeio = new Map();
    for (const l of v.linhas) {
      const k = chaveDe(l && l.sku);
      if (!k) continue;
      if (!comoVeio.has(k)) comoVeio.set(k, new Set());
      comoVeio.get(k).add(String(l.sku).trim());
    }
    const vendidos = [...comoVeio.keys()].sort();
    const r = { ok: true, de: v.de || null, ate: v.ate || null, vendidos: vendidos.length, do_galpao: 0, do_checkout: 0, guardados: 0, chamadas: 0, lidos: 0, kits: 0, simples: 0, pais: 0,
      nao_achados: 0, sem_composicao: 0, faltam: 0 };
    let mudou = false;
    const fila = [];
    const validade = VALIDADE_DIAS * DIA_MS;
    for (const k of vendidos) {
      const e = d.skus[k];
      if (contados.has(k)) {
        if (!e || e.kit !== false || e.fonte !== 'galpao') { d.skus[k] = { kit: false, fonte: 'galpao', em: em() }; mudou = true; }
        r.do_galpao++; continue;
      }
      const id = [...comoVeio.get(k)].map(idDaTabela).find(Boolean) || idDaTabela(k);   /* (como veio escrito; senão, em maiúsculas) */
      if (id && doCheckout[String(id)]) {
        const novo = { id: String(id), kit: true, comps: doCheckout[String(id)], fonte: 'checkout' };
        if (!e || JSON.stringify([e.id, e.kit, e.comps, e.fonte]) !== JSON.stringify([novo.id, novo.kit, novo.comps, novo.fonte])) { d.skus[k] = Object.assign(novo, { em: em() }); mudou = true; }
        r.do_checkout++; continue;
      }
      const t = e && Date.parse(e.em);
      if (e && e.fonte === 'bling' && Number.isFinite(t) && agora() - t < validade) { r.guardados++; continue; }
      fila.push({ k, id: id ? String(id) : null, lido: e && e.fonte === 'bling' && Number.isFinite(t) ? t : null });
    }
    /* os nunca lidos primeiro (sem hora: 0); depois os vencidos, do mais velho */
    fila.sort((a, b) => (a.lido || 0) - (b.lido || 0) || (a.k < b.k ? -1 : 1));
    /* uma chamada ao Bling, contada no teto → { ok, status, data } | { teto: true } */
    const chamar = async (rota) => {
      if (r.chamadas >= max) return { teto: true };
      if (r.chamadas > 0) await dorme(pausa);
      r.chamadas++;
      try { return (await o.blingGet(rota)) || { ok: false, status: 0 }; } catch (e) { return { ok: false, status: 0, erro: String((e && e.message) || e) }; }
    };
    const pararCom = (txt) => { r.parou = txt + ' — o resto fica pra próxima noite'; };
    let i = 0;
    for (; i < fila.length; i++) {
      const it = fila[i];
      let id = it.id;
      if (!id) {
        /* o código → o ID: como veio escrito no histórico, em maiúsculas e em minúsculas (o Bling compara o código exato) */
        let achou = null, falhou = null;
        for (const c of [...new Set([...comoVeio.get(it.k), it.k, it.k.toLowerCase()])]) {
          const resp = await chamar('/produtos?codigo=' + encodeURIComponent(c) + '&limite=1');
          if (resp.teto) { falhou = 'teto'; break; }
          if (!resp.ok) { falhou = 'o Bling não respondeu o código ' + it.k + ' (HTTP ' + (resp.status || '?') + ')'; break; }
          const lista = resp.data && Array.isArray(resp.data.data) ? resp.data.data : null;
          if (!lista) { falhou = 'o Bling respondeu o código ' + it.k + ' sem a lista de produtos'; break; }
          if (lista[0] && lista[0].id != null) { achou = String(lista[0].id); break; }
        }
        if (falhou === 'teto') break;
        if (falhou) { pararCom(falhou); break; }
        if (!achou) { d.skus[it.k] = { nao_achado: true, fonte: 'bling', em: em() }; r.nao_achados++; r.lidos++; mudou = true; continue; }
        id = achou;
      }
      const det = await chamar('/produtos/' + encodeURIComponent(id));
      if (det.teto) break;
      if (!det.ok && DEFINITIVO.has(det.status)) { d.skus[it.k] = { id, nao_achado: true, fonte: 'bling', em: em() }; r.nao_achados++; r.lidos++; mudou = true; continue; }
      const prod = det.ok && det.data && det.data.data && typeof det.data.data === 'object' && !Array.isArray(det.data.data) ? det.data.data : null;
      if (!prod) { pararCom('o Bling não respondeu o produto ' + it.k + ' (HTTP ' + (det.status || '?') + ')'); break; }
      const cs = componentesDe(prod), fmt = String(prod.formato || '').toUpperCase();
      if (cs.length) {
        const comps = [];
        let falhou = null;
        for (const c of cs) {
          const cid = c && ((c.produto && c.produto.id) || c.idProduto || c.id);
          let sku = chaveDe(c && c.produto && c.produto.codigo) || (cid != null ? (idsContados.get(String(cid)) || codigoDaTabela(cid)) : null);
          if (!sku && cid != null) {
            const dc = await chamar('/produtos/' + encodeURIComponent(cid));
            if (dc.teto) { falhou = 'teto'; break; }
            const pc = dc.ok && dc.data && dc.data.data && typeof dc.data.data === 'object' && !Array.isArray(dc.data.data) ? dc.data.data : null;
            if (!pc) { falhou = 'o Bling não respondeu o componente ' + cid + ' do kit ' + it.k + ' (HTTP ' + (dc.status || '?') + ')'; break; }
            sku = chaveDe(pc.codigo) || null;
          }
          if (!sku) { falhou = 'o componente ' + (cid == null ? '?' : cid) + ' do kit ' + it.k + ' veio sem código'; break; }
          comps.push({ sku, qtd: Number(c.quantidade) > 0 ? Number(c.quantidade) : 1 });
        }
        if (falhou === 'teto') break;
        if (falhou) { pararCom(falhou); break; }
        d.skus[it.k] = { id, kit: true, comps, fonte: 'bling', em: em() }; r.kits++;
      } else if (fmt === 'E') { d.skus[it.k] = { id, kit: true, comps: [], sem_composicao: true, fonte: 'bling', em: em() }; r.sem_composicao++; }
      else if (fmt === 'V') { d.skus[it.k] = { id, pai: true, fonte: 'bling', em: em() }; r.pais++; }
      else { d.skus[it.k] = { id, kit: false, fonte: 'bling', em: em() }; r.simples++; }
      r.lidos++; mudou = true;
      if (r.lidos % 50 === 0) gravarAtomico(arq, JSON.stringify(d));
    }
    r.faltam = fila.length - r.lidos;
    if (mudou) gravarAtomico(arq, JSON.stringify(d));
    return r;
  }

  return {
    rodar,
    estado: () => ({ ok: true, rodando, ultima }),
    ler: () => lerArquivo(dir),
  };
}

/* a linha da etapa da madrugada */
function texto(r) {
  if (!r || typeof r !== 'object') return '✗ sem resposta';
  if (!r.ok) return '✗ ' + (r.erro || 'sem resposta');
  return r.vendidos + ' SKU(s) vendido(s)' + (r.de && r.ate ? ' de ' + r.de + ' a ' + r.ate : '') + ': ' + r.do_galpao + ' contado(s) no galpão, ' + r.do_checkout + ' kit(s) do checkout, ' +
    r.guardados + ' já lido(s); do Bling, ' + r.lidos + ' lido(s) (' + r.kits + ' kit(s), ' + r.simples + ' único(s)' + (r.pais ? ', ' + r.pais + ' pai(s) de variação' : '') +
    (r.nao_achados ? ', ' + r.nao_achados + ' não achado(s)' : '') + (r.sem_composicao ? ', ' + r.sem_composicao + ' kit(s) sem a composição' : '') + ') em ' + r.chamadas + ' chamada(s)' +
    (r.faltam ? ' · faltam ' + r.faltam : '') + (r.parou ? ' · ⚠️ ' + r.parou : '');
}

module.exports = { ARQUIVO, MAX_POR_NOITE, VALIDADE_DIAS, componentesDe, explodir, lerArquivo, criar, texto };
