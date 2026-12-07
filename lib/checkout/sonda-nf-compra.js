'use strict';
/* ────────────────────────────────────────────────────────────────────────────
   SONDA: A NOTA DE COMPRA (ENTRADA) COMO A API E O XML DO BLING A TRAZEM (07/12/2026 — só leitura, só admin)

   O passo 4 do WMS (docs/NORTE-WMS.md: "tudo que entra, entra numa posição") começa pela compra. O dono: "As nfs d compra,
   quase 99% sao de importacao, entao a gte ja lança antes sim" — a nota já está no Bling quando o estoquista vai guardar, e
   o WMS pode mostrar "📥 A guardar: 200 × SKU (NF 1234)". Antes de montar essa lista, VER O DADO numa nota de verdade:
     1. a nota pelo número (`/nfe?numero=&tipo=0`, com e sem os zeros à frente; sem achar, a das recentes com esse número):
        quais notas de entrada com esse número existem, de que tipo e situação;
     2. o detalhe da de ENTRADA (tipo 0): situação, finalidade, natureza, datas, os NOMES dos campos e os itens — código,
        unidade, quantidade, o id do produto (é por ele que o resto do sistema acha o produto) e o CFOP;
     3. o XML dela (o link é do próprio Bling): a finalidade (<finNFe>), o tipo (<tpNF>), os CFOPs, se é importação (<DI>)
        e, por item, a unidade e a quantidade COMERCIAL e a TRIBUTÁVEL (a nota de importação pode trazer uma e outra
        diferentes — a que o estoque soma tem que ser a certa);
     4. as notas de entrada dos últimos dias (uma situação por vez, como o resto do sistema lista) e, de algumas, a finalidade
        e a natureza — pra saber o que separa a compra da devolução na lista.

   A resposta leva os dados da NOTA e dos PRODUTOS dela — nunca o contato (fornecedor ou cliente: nome, documento, endereço).

   sondar({ blingGet, numero, fetch?, agora? }) → objeto pronto pra resposta
   ──────────────────────────────────────────────────────────────────────────── */
const { varrer } = require('./sonda-devolucao-nf');

const ITENS_MAX = 60;          /* itens mostrados de uma nota */
const RECENTES_DIAS = 45;      /* a janela das notas de entrada recentes */
const RECENTES_DETALHE = 8;    /* de quantas das recentes ler o detalhe (finalidade e natureza) */
const semZeros = (v) => String(v == null ? '' : v).replace(/^0+/, '');
const valorDe = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? (v.valor != null ? v.valor : v.id != null ? v.id : null) : v == null ? null : v);
const curto = (v, n) => (v == null || String(v).trim() === '' ? null : String(v).slice(0, n || 80));
const dia = (t) => new Date(t).toISOString().slice(0, 10);

/* uma ida ao Bling: { d } (o `data` da resposta) | { http } (não veio) */
async function le(blingGet, caminho) {
  try { const r = await blingGet(caminho); return r && r.ok && r.data ? { d: r.data.data } : { http: (r && r.status) || 0 }; }
  catch (e) { return { http: 0 }; }
}

/* o que interessa de um item da nota (o produto, a unidade e a quantidade — dado de produto, não de gente) */
function itemDaNota(it) {
  const p = it && it.produto && typeof it.produto === 'object' ? it.produto : {};
  return { codigo: curto(it.codigo != null ? it.codigo : p.codigo, 60), descricao: curto(it.descricao != null ? it.descricao : p.nome, 120),
    unidade: curto(it.unidade, 10), quantidade: it.quantidade != null ? it.quantidade : null, produto_id: p.id != null ? String(p.id) : null,
    cfop: curto(it.cfop, 10), gtin: curto(it.gtin, 20) };
}

/* o resumo de uma nota (sem o contato) */
function resumoDaNota(n) {
  return { id: n.id != null ? String(n.id) : null, numero: n.numero != null ? String(n.numero) : null, serie: n.serie != null ? String(n.serie) : null,
    tipo: n.tipo != null ? n.tipo : null, situacao: valorDe(n.situacao), data_emissao: n.dataEmissao || null };
}

/* o XML de uma NF-e: a finalidade, o tipo, os CFOPs, a importação e, por item, a unidade e a quantidade comercial e tributável.
   → objeto com `lido` (falha nunca vira "não tem") */
async function lerXml(link, busca) {
  if (typeof link !== 'string' || !/^https:\/\//.test(link)) return { tem_link: false };
  let host = null; try { host = new URL(link).host; } catch (e) { host = null; }
  const out = { tem_link: true, host };
  if (!host || !/(^|\.)bling\.com\.br$/.test(host)) { out.lido = false; out.motivo = 'link_de_fora'; return out; }
  let r = null;
  /* o redirecionamento NÃO é seguido (o destino escaparia da trava de host) — como a sonda das devoluções (Codex #1002) */
  try { r = await busca(link, { timeout: 15000, redirect: 'manual' }); } catch (e) { out.lido = false; out.motivo = 'rede'; return out; }
  out.http = (r && r.status) || 0;
  if (!r || !r.ok) { out.lido = false; return out; }
  let txt = ''; try { txt = String(await r.text()); } catch (e) { out.lido = false; out.motivo = 'corpo'; return out; }
  out.e_nfe = /<infNFe[\s>]/.test(txt) && /<\/infNFe>/.test(txt);
  if (!out.e_nfe) { out.lido = false; out.motivo = 'nao_e_nfe'; return out; }
  out.lido = true;
  const tag = (t, x) => { const m = new RegExp('<' + t + '>\\s*([^<]*?)\\s*</' + t + '>').exec(x); return m ? m[1] : null; };
  out.finalidade = tag('finNFe', txt);
  out.tipo = tag('tpNF', txt);
  out.natureza = curto(tag('natOp', txt), 80);
  out.importacao = /<DI[\s>]/.test(txt);
  const dets = [...txt.matchAll(/<det\b[^>]*>([\s\S]*?)<\/det>/g)].map((m) => m[1]);
  out.n_itens = dets.length;
  out.cfops = [...new Set(dets.map((d) => tag('CFOP', d)).filter(Boolean))].slice(0, 10);
  out.itens = dets.slice(0, ITENS_MAX).map((d) => ({ cProd: curto(tag('cProd', d), 60), uCom: curto(tag('uCom', d), 10), qCom: tag('qCom', d),
    uTrib: curto(tag('uTrib', d), 10), qTrib: tag('qTrib', d), cEAN: curto(tag('cEAN', d), 20) }));
  /* a unidade comercial e a tributável diferentes em algum item: a quantidade que o estoque soma precisa ser escolhida */
  out.unidade_diferente = out.itens.some((x) => x.uCom && x.uTrib && x.uCom.toUpperCase() !== x.uTrib.toUpperCase());
  return out;
}

async function sondar(o) {
  const numero = semZeros(String((o && o.numero) || '').replace(/\D/g, ''));
  const busca = (o && o.fetch) || require('node-fetch');
  const agora = (o && o.agora) || (() => Date.now());
  const out = { numero: numero || null, procura: null, nota: null, xml: null, recentes: null };
  if (!numero) { out.erro = 'falta o número da nota'; return out; }

  /* 1. as notas de ENTRADA com esse número. O Bling guarda o número com zeros à frente (6 dígitos) e o filtro dele é exato
     (lib/nf-pessoa do Devoluções, b237: ?numero=2447 voltou 0, ?numero=002447 achou — perguntando com tipo=1, a de saída).
     Sem o tipo, a 012648 da AMB (entrada, 07/12) não voltou em forma nenhuma, nem com os zeros: pergunta com tipo=0. Tenta a
     de 6, a crua, a de 7 e a de 9 até achar, e diz o que tentou. Uma que não veio e nenhuma achada: "não sei", nunca "não tem" */
  const tentativas = [];
  let achadas = [], falhou = null;
  for (const forma of [...new Set([numero.padStart(6, '0'), numero, numero.padStart(7, '0'), numero.padStart(9, '0')])]) {
    const p = await le(o.blingGet, '/nfe?numero=' + encodeURIComponent(forma) + '&tipo=0&limite=20');
    if (!Array.isArray(p.d)) { tentativas.push({ forma, veio: false, http: p.http || 0 }); if (!falhou) falhou = p; continue; }
    achadas = p.d.filter((n) => n && semZeros(n.numero) === numero);
    tentativas.push({ forma, veio: true, notas: p.d.length, com_o_numero: achadas.length });
    if (achadas.length) break;
  }
  if (!achadas.length && falhou) achadas = null;
  out.procura = achadas ? { veio: true, notas: achadas.map(resumoDaNota), tentativas } : { veio: false, http: falhou.http || 0, tentativas };

  /* 2. as notas de entrada recentes, uma situação por vez (5 autorizada, 6 emitida DANFE, 7 registrada); a janela folgada
     (véspera do início → dois dias à frente: o Bling completa a data sem hora com a hora da consulta — devolucoes-indice) */
  const t0 = agora(), de = dia(t0 - (RECENTES_DIAS + 1) * 864e5), ate = dia(t0 + 2 * 864e5);
  out.recentes = { janela: de + ' a ' + ate, por_situacao: {}, amostra: [] };
  const vistas = [];
  for (const sit of [5, 6, 7]) {
    const r = await le(o.blingGet, '/nfe?tipo=0&situacao=' + sit + '&dataEmissaoInicial=' + de + '&dataEmissaoFinal=' + ate + '&limite=100&pagina=1');
    if (!Array.isArray(r.d)) { out.recentes.por_situacao[sit] = { veio: false, http: r.http || 0 }; continue; }
    out.recentes.por_situacao[sit] = { veio: true, notas: r.d.length, pagina_cheia: r.d.length >= 100 };
    for (const n of r.d) if (n && n.id != null) vistas.push(n);
  }
  /* 3. o detalhe da de entrada (tipo 0; sem ela, a primeira que achou — e diz). O número não achou: a da lista das recentes com
     esse número (a lista, com tipo=0, acha a 012648 da AMB) */
  const daLista = vistas.filter((n) => semZeros(n.numero) === numero);
  if (daLista.length) out.procura.na_lista_recente = daLista.map(resumoDaNota);
  const alvo = (achadas && (achadas.find((n) => String(n.tipo) === '0') || achadas[0])) || daLista[0];
  if (!alvo) out.nota = { lida: false, motivo: achadas ? 'nenhuma nota com esse número' : 'a procura não veio' };
  else {
    const det = await le(o.blingGet, '/nfe/' + encodeURIComponent(String(alvo.id)));
    const n = det.d && typeof det.d === 'object' && !Array.isArray(det.d) ? det.d : null;
    if (!n) out.nota = { lida: false, http: det.http || 0 };
    else {
      const itens = Array.isArray(n.itens) ? n.itens : [];
      const semContato = Object.assign({}, n); delete semContato.contato; delete semContato.transporte;
      out.nota = Object.assign({ lida: true, e_de_entrada: String(n.tipo) === '0' }, resumoDaNota(n), {
        finalidade: valorDe(n.finalidade), natureza_operacao: n.naturezaOperacao && typeof n.naturezaOperacao === 'object' ? { id: n.naturezaOperacao.id != null ? String(n.naturezaOperacao.id) : null, descricao: curto(n.naturezaOperacao.descricao, 80) } : valorDe(n.naturezaOperacao),
        data_operacao: n.dataOperacao || null, campos: varrer(semContato, {}).caminhos,
        itens: { n: itens.length, campos: itens[0] ? varrer(itens[0], {}).caminhos : [], amostra: itens.slice(0, ITENS_MAX).map(itemDaNota),
          sem_codigo: itens.filter((it) => !itemDaNota(it).codigo).length, sem_produto_id: itens.filter((it) => !itemDaNota(it).produto_id).length } });
      /* o XML */
      out.xml = await lerXml(n.xml, busca);
    }
  }

  /* 4. o detalhe das recentes mais novas */
  vistas.sort((a, b) => String(b.dataEmissao || '').localeCompare(String(a.dataEmissao || '')));
  for (const n of vistas.slice(0, RECENTES_DETALHE)) {
    const linha = resumoDaNota(n);
    const det = await le(o.blingGet, '/nfe/' + encodeURIComponent(String(n.id)));
    const d = det.d && typeof det.d === 'object' && !Array.isArray(det.d) ? det.d : null;
    if (!d) linha.detalhe = { lido: false, http: det.http || 0 };
    else {
      const its = Array.isArray(d.itens) ? d.itens : [];
      linha.detalhe = { lido: true, finalidade: valorDe(d.finalidade), natureza_operacao: d.naturezaOperacao && typeof d.naturezaOperacao === 'object' ? (d.naturezaOperacao.id != null ? String(d.naturezaOperacao.id) : null) : valorDe(d.naturezaOperacao),
        n_itens: its.length, cfops: [...new Set(its.map((it) => curto(it && it.cfop, 10)).filter(Boolean))].slice(0, 5) };
    }
    out.recentes.amostra.push(linha);
  }
  out.recentes.total_visto = vistas.length;
  return out;
}

module.exports = { sondar, lerXml, itemDaNota };
