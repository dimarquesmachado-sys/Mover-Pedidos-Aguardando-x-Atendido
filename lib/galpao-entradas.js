'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-entradas.js — AS NOTAS DE ENTRADA A GUARDAR (07/12/2026 — passo 4 do WMS, docs/NORTE-WMS.md: "tudo que
   entra, entra numa posição")

   O dono: "As nfs d compra, quase 99% sao de importacao, entao a gte ja lança antes sim" (a nota já está no Bling quando a
   carga chega) e, sobre quais notas: "Acho q praticamente todas terão q dar entrada e guardar". A sonda (lib/checkout/
   sonda-nf-compra, caso real: a nota de importação 012648 da AMB, 07/12) mostrou como o Bling entrega a nota de entrada:
     · a lista por situação com `tipo=0` acha a nota (pelo número, só com o tipo e com os zeros da frente);
     · os itens trazem o CÓDIGO (o SKU — "3933398010054" é o SKU da luminária, o dono confirmou), a descrição, a quantidade,
       a unidade, o GTIN e o CFOP — e NÃO trazem o id do produto. O XML tira o acento do código ("CÚPULA" vira "CUPULA"):
       o código que vale é o da API;
     · a unidade comercial e a tributável vieram iguais (PC) — a quantidade do item é a de peças.

   Esta peça monta e guarda a lista: as notas de ENTRADA autorizadas (tipo=0; situações 5, 6 e 7, uma por vez — é assim que
   o resto do sistema lista notas) desde o começo do WMS, e de cada nota que ainda não conhece lê o detalhe (os itens). CADA
   NOTA É LIDA UMA VEZ: o que foi lido fica no arquivo. Só leitura no Bling.

   O TIPO DA NOTA sai do CFOP dos itens (o que a sonda mostrou separar uma da outra — a natureza da operação, não: a mesma
   natureza veio na importação e nas "outras entradas"): 3xxx importação; x101/x102 compra; x201/x202/x203/x204/x410/x411
   devolução de venda; o resto, outra entrada (o CFOP vai junto pra quem olha). (13/12) E cada ITEM diz se é devolução pelo CFOP
   dele (ehDevolucao) — a nota mista vale item por item.

   A nota que SAIU DA LISTA do Bling (cancelada) sai da lista daqui — mas só quando a lista veio INTEIRA (todas as situações,
   nenhuma página cheia no limite): lista que não veio não diz que a nota sumiu. Voltando, volta.

   O que não vira resposta: lista que não veio, detalhe que não veio. A nota fica SEM itens e é tentada de novo na rodada
   seguinte. (Codex #1179) O detalhe que não veio por um problema que passa (sem resposta, o prazo, o 429 — que também é a rede
   que caiu, lib/checkout/base-funcoes › blingGet —, o 5xx) não conta tentativa: fica pendente até vir. Só o que o Bling
   RESPONDE que não dá (o 404, o detalhe de outra nota) conta — e, em TENTATIVAS_MAX, a nota é deixada de lado (com o motivo),
   pra não gastar cota pra sempre. A rodada diz quantas ficaram pendentes assim (`a_ler_de_novo`) e por quê
   (`detalhe_incompleto`): a tela não diz "nenhuma nota" com nota faltando ler, e pergunta de novo.
   Nada de gente é guardado: a nota (id, número, série, data, situação, CFOPs) e os produtos dela.

   A ÚLTIMA LEITURA (Codex #1179): a rodada guarda como foi (`ultima`: quando, se a lista veio inteira, o motivo, quantas notas
   ficaram pra próxima rodada) e `atualizado_em` é só o da última lista que veio INTEIRA — a lista que não veio não vira
   "nenhuma nota" nem "lida agora" na tela.

   O QUE JÁ FOI GUARDADO (v119 — o 📥 Guardar: o estoquista bipa a posição e diz quantas peças de um produto da nota pôs ali; a
   posição soma — lib/galpao-estoque › guardar). Fica num arquivo À PARTE (ARQ_GUARDADOS): a rodada do Bling lê o arquivo das
   notas, espera o Bling e grava o dela inteiro — um guardado gravado nesse meio sumiria. Por nota: os guardados de cada item
   (a posição, quantas, quem, quando e o `envio` da tela — a resposta perdida, mandada de novo, não conta duas vezes) e, se ela
   "não vem pro galpão", quem disse e quando (volta pra lista quando alguém desfaz). A nota com tudo guardado (cada item com
   código e quantidade) é `completa`; a que não vem pro galpão tem `fora`.

   O RECIBO (14/12 — revisão do Codex de 14/12, R01: "a guarda que o servidor gravou e cuja resposta se perdeu, com o armazenamento
   do celular cheio: a repetição ganha outro identificador e a NF fecha com 2 + 1 boas quando só havia 2"). A tela guarda a
   tentativa sem resposta no navegador (guardar.html › gravarPend) pra mandar de novo com o MESMO envio — e, com o armazenamento
   cheio (ou recarregada, ou noutro celular), ela se perdia: a repetição saía com outro envio e somava de novo. Agora o servidor
   também guarda: cada guardado nasce `sem_recibo` e só perde a marca quando a tela diz que RECEBEU a resposta (darRecibo — a tela
   manda logo depois do ✓). A lista mostra os sem recibo de cada item (`sem_recibo`); a rota passa a cada pessoa só os DELA, e a
   tela volta neles como na tentativa do navegador: mandado de novo, o mesmo envio responde "já tinha ido". Duas guardas de
   verdade do mesmo produto continuam valendo (a primeira, com a resposta, ganhou o recibo). O guardado de antes não tem a marca.

   VOLTOU OUTRO PRODUTO (31/12/2026 — o dono: "no WMS, no A GUARDAR, refletisse os produtos que de fato vieram divergentes … No WMS o
   A GUARDAR vai entender que o produto q tá voltando é X, mas no caso é Y"): a nota de devolução sai com o produto da venda; quem
   chegou é o que a triagem do Devoluções diz. No fim da rodada, `trocas(ids)` pergunta pelas notas de devolução que ainda
   têm o que guardar, e a nota em que veio peça trocada ganha `veio` (os itens como chegaram — lib/galpao-devolucao-trocada; `itens`
   continua sendo o que a nota diz). Dali em diante a nota é o `veio` em tudo: a lista, o guardar, o registro. A linha que já
   tem peça guardada NUNCA muda (o guardado aponta pra ela): até 01/01/2027, a 1ª peça guardada congelava a nota inteira, e a troca
   descoberta depois deixava na lista um produto que não chegou (auditoria do GPT, GW10). Agora o que FALTA guardar se corrige; se o que
   já foi guardado não combina com o que a triagem diz que chegou, nada muda e a nota ganha `rever` ({ guardado, veio }: [{ codigo, qtd }])
   — quem confere é gente. O Devoluções que não respondeu não apaga o que já se sabia: `ultima.trocas_sem_resposta`
   diz quantas ficaram sem resposta, e a rota pergunta de novo logo.

   criar({ arquivo, guardados?, agora? }) → { atualizar({ ler, leituras, trocas? }), lista(), registrarGuarda(o), jaGuardado(o), darRecibo(o), foraDoGalpao(o), dispensarItem(o), ler, ARQ }
     `ler(caminho)` = uma ida ao Bling já com prazo; devolve o que o blingGet devolve ({ ok, status, data } — `prazo: true`
     quando passou do prazo: a rodada para ali).
     `trocas(ids)` → { ok, triagens: { id: { triada, itens } } } (o id que não vier: a nota sem triagem) | { ok: false } — pode trazer
     as que deu tempo; ausente (ou `sem_config`): a nota vale como está.
     `presas()` → os ids das notas com peça que já entrou na posição e a nota ainda não registrou (lib/galpao-estoque ›
     entradasPendentes) | null, não se sabe: essas não trocam (o que está pendente aponta pra linha — Codex #2651).

   A VENDA CANCELADA DEPOIS DE SEPARADA (01/01/2027, lib/galpao-venda-cancelada) entra na lista como uma entrada (`tipo: 'cancelada'`, `venda`) e se guarda igual. Se a
   mesma venda também tem NF de devolução, só UMA das duas fica a guardar — a outra sai sozinha (`fora.auto`), senão a peça contava duas vezes: a que já recebeu peça fica;
   sem nenhuma guardada, a venda que não saiu do galpão vale mais que a nota (a peça está aqui agora), e na que pode ter saído vale a nota (a triagem diz como voltou).
   `vendas` no criar: a peça dela (ausente: como antes). O arquivo dela que não lê não segura as notas (`vendas_erro`).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { itensQueVieram } = require('./galpao-devolucao-trocada');
const { chaveSku } = require('./galpao-estoque');

const ARQ = 'galpao-entradas.json';
const SITUACOES = [5, 6, 7];      /* autorizada, emitida DANFE, registrada — as que valem */
const PAGINAS_MAX = 10;           /* por situação (a lista no limite não diz que a nota sumiu — e a tela avisa) */
const TENTATIVAS_MAX = 5;         /* nota cujo detalhe não se deixa ler */
const INICIO = '2026-12-01';      /* o WMS começou: o que entrou antes foi contado na recontagem do galpão */
const JANELA_DIAS = 60;           /* a lista do Bling olha só os últimos dias (a nota mais velha continua no arquivo) */
const GUARDA_DIAS = 120;          /* a nota mais velha que isso sai do arquivo */
const ARQ_GUARDADOS = 'galpao-guardados.json';
const ENVIO_RE = /^[A-Za-z0-9_-]{8,64}$/;   /* (o código do envio da tela — o mesmo de lib/galpao-estoque) */

const dia = (t) => new Date(t).toISOString().slice(0, 10);
const curto = (v, n) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, n || 80));
const qtdDe = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : null; };

/* o CFOP de devolução de venda, num lugar só: o tipo da nota (tipoDoCfop) e o item (ehDevolucao) */
const CFOP_DEVOLUCAO = /^[12](20[1-4]|41[01])$/;

/* o tipo de uma nota pelo CFOP dos itens: a importação vale mais que a compra, que vale mais que a devolução */
function tipoDoCfop(cfops) {
  const cs = (Array.isArray(cfops) ? cfops : []).map((c) => String(c == null ? '' : c).replace(/\D/g, '')).filter((c) => c.length === 4);
  if (cs.some((c) => c[0] === '3')) return 'importacao';
  if (cs.some((c) => /^[12]10[12]$/.test(c))) return 'compra';
  if (cs.some((c) => CFOP_DEVOLUCAO.test(c))) return 'devolucao';
  return 'outra';
}
/* 21/12 — O RETORNO SIMBÓLICO DO FULFILLMENT DA AMAZON não é mercadoria chegando: o dono ("Retorno Simbolico de Deposito Temporario
   - Portaria CAT 31/2019 … Mercadorias depositadas nas instalacoes da AMAZON … CFOP 1949 da amazon série 3 são todas NFs de
   fullfilment de movimentação interna da Amazon, não tem nem q aparecer"). A nota de SÉRIE 3 com TODOS os itens no CFOP 1949 não
   aparece no 🚚 A guardar (continua lida e guardada no arquivo — só não entra na lista). Qualquer outro CFOP junto: aparece */
const so1949 = (n) => { const cs = (n && Array.isArray(n.cfops) ? n.cfops : []).map((c) => String(c == null ? '' : c).replace(/\D/g, '')); return cs.length > 0 && cs.every((c) => c === '1949'); };
function retornoSimbolicoAmazon(n) {
  return String((n && n.serie) == null ? '' : n.serie).replace(/^0+/, '') === '3' && so1949(n);
}
/* 13/12 — UM ITEM é devolução de venda? Pelo CFOP DELE (revisão do Codex de 13/12, 2.1: "tratar notas mistas por item"): na
   nota mista o tipo da nota é o que vale mais (a importação, a compra), e o item de devolução dentro dela continua sendo
   devolução. Quem usa: o 📥 Guardar, pra saber se a peça pode ir pra área de defeito (lib/checkout/rotas-galpao-entradas).
   Sem o CFOP, ou com um que não se lê: não é (nunca devolução no escuro) */
function ehDevolucao(cfop) { return CFOP_DEVOLUCAO.test(String(cfop).replace(/\D/g, '')); }

/* um item da nota: o produto e quanto entrou (dado de produto, não de gente) */
function itemDaNota(it) {
  const p = it && it.produto && typeof it.produto === 'object' ? it.produto : {};
  return { codigo: curto(it && it.codigo != null ? it.codigo : p.codigo, 60), descricao: curto(it && it.descricao != null ? it.descricao : p.nome, 160),
    quantidade: qtdDe(it && it.quantidade), unidade: curto(it && it.unidade, 10), gtin: curto(it && it.gtin, 20), cfop: curto(it && it.cfop, 10) };
}

function criar(o) {
  if (!o || !o.arquivo) throw new Error('lib/galpao-entradas: falta o arquivo');
  const arq = String(o.arquivo);
  const arqG = String(o.guardados || path.join(path.dirname(arq), ARQ_GUARDADOS));
  const agora = o.agora || (() => Date.now());

  /* o arquivo: o que não existe é a lista vazia; o que não lê é ERRO (nunca "nenhuma nota") */
  function ler() {
    let d;
    try { d = JSON.parse(fs.readFileSync(arq, 'utf8')); }
    catch (e) { if (e && e.code === 'ENOENT') return { notas: {} }; throw new Error('não consegui ler as notas de entrada (' + path.basename(arq) + ')'); }
    if (!d || typeof d !== 'object' || Array.isArray(d) || !d.notas || typeof d.notas !== 'object' || Array.isArray(d.notas)) throw new Error('as notas de entrada estão ilegíveis (' + path.basename(arq) + ')');
    return d;
  }
  function gravar(d) { const tmp = arq + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(d)); fs.renameSync(tmp, arq); }

  /* (01/01/2027) as notas e as vendas canceladas a guardar — pra ler; quem grava as notas (a rodada) usa o ler() */
  function lerTudo() {
    const d = ler();
    if (o.vendas) { try { d.notas = Object.assign({}, d.notas, o.vendas.notas()); } catch (e) { d.vendas_erro = e.message; } }
    if (o.vendas && !d.vendas_erro) { const g = lerGuardados(), p = pares(d, g); d.sozinhas = p.sai; for (const id of Object.keys(p.postas)) { const n = d.notas[id], c = Array.isArray(n.veio) ? 'veio' : 'itens'; d.notas[id] = Object.assign({}, n, { [c]: descontar(n[c], p.postas[id], (i) => guardasDe(g, id, i)), pela_venda: p.postas[id] }); } for (const id of Object.keys(p.grupo)) d.notas[id] = Object.assign({}, d.notas[id], p.grupo[id]); }
    return d;
  }
  const entrouPeca = (g, id) => Object.values((g.notas[id] && g.notas[id].itens) || {}).some((l) => soma(Array.isArray(l) ? l : []) > 0);
  /* A NF DE DEVOLUÇÃO E AS VENDAS CANCELADAS DELA: cada peça fica a guardar uma vez → { sai: { id: { quem, em, auto: o id da que ficou, numero } }, postas: { id: { SKU: [{ endereco, qtd }] } } }
     A conta é por GRUPO (as notas e as vendas ligadas entre si: uma nota pode ser de duas vendas, uma venda ter duas notas) e por produto:
       venderam = as peças das vendas · entraram = o que já foi guardado pelas vendas, mais o guardado por nota que saiu da lista (cancelada no Bling, ou removida) · notas = o que as notas da lista trazem
       · o que as notas trazem ALÉM do que ainda falta entrar já voltou pelas vendas: é descontado delas (`postas`, com o lugar: gasta a triagem da nota);
       · o que falta entrar e nota nenhuma traz (a NF de parte das peças) continua a guardar pela venda; a venda sem nada assim sai: quem fica é a nota, que a triagem conhece.
     A nota que TAMBÉM é de venda que não está aqui: o que ela traz a mais é dessa outra — só o que entrou pelas vendas é descontado, e as vendas saem.
     A nota sai e as vendas ficam quando a nota é só delas e (a) o pacote não saiu do galpão, (b) já entrou tudo, ou (c) as vendas já guardaram peça e a nota diz outro código (o kit): descontar não dá */
  function pares(idx, g) {
    const r = { sai: {}, postas: {}, grupo: {} }, de = (k) => g.notas[k] || {};
    if (!o.vendas || idx.vendas_erro) return r;
    const dados = o.vendas.ler(), N = {}, pai = {}, raiz = (k) => { while (pai[k] !== k) k = pai[k]; return k; };
    const tira = (sai, fica) => { r.sai[sai] = { quem: null, em: (idx.notas[sai].venda ? idx.notas[sai] : idx.notas[fica]).data_emissao, auto: fica, numero: idx.notas[fica].numero }; };
    for (const id of Object.keys(idx.notas)) {
      const n = idx.notas[id]; if (!n || n.venda || !Array.isArray(n.itens) || de(id).mesmo_assim) continue;
      const saiu = !!(n.fora_da_lista || de(id).fora); if (saiu && !entrouPeca(g, id)) continue;
      const v = o.vendas.daNota(id, dados, itensDe(n)), vs = v ? v.vendas.filter((k) => idx.notas[k] && !de(k).mesmo_assim && (!de(k).fora || entrouPeca(g, k))) : []; if (!vs.length) continue;
      N[id] = { saiu, vs, inteira: v.inteira }; for (const k of vs.concat(id)) if (!(k in pai)) pai[k] = k; for (const k of vs) pai[raiz(k)] = raiz(id);
    }
    const grupos = {}; for (const k of Object.keys(pai)) { const x = grupos[raiz(k)] || (grupos[raiz(k)] = { notas: [], sairam: [], vendas: [] }); (N[k] ? (N[k].saiu ? x.sairam : x.notas) : x.vendas).push(k); }
    /* as peças guardadas de uma entrada, por produto, com o lugar; e quantas ela traz */
    const guardou = (k, its) => { const m = {}; its.forEach((it, i) => { for (const x of guardasDe(g, k, i)) { const s = chaveSku(it.codigo); (m[s] = m[s] || []).push({ endereco: x.endereco, qtd: Number(x.qtd) || 0 }); } }); return m; };
    const traz = (its) => { const m = {}; for (const it of its) if (it && it.nao_veio !== true) { const s = chaveSku(it.codigo); m[s] = (m[s] || 0) + (Number(it.quantidade) || 0); } return m; };
    const some = (ms) => { const t = {}; for (const m of ms) for (const s of Object.keys(m)) t[s] = (t[s] || 0) + (Array.isArray(m[s]) ? soma(m[s]) : m[s]); return t; };
    for (const x of Object.values(grupos)) {
      const itsDe = (k) => itensDe(idx.notas[k]), vivas = x.vendas.filter((k) => !de(k).fora), G = {}; for (const k of x.notas.concat(x.sairam, x.vendas)) G[k] = guardou(k, itsDe(k));
      const venderam = some(x.vendas.map((k) => traz(itsDe(k)))), pelasVendas = some(x.vendas.map((k) => G[k])), entraram = some(x.vendas.concat(x.sairam).map((k) => G[k])), notas = some(x.notas.map((k) => traz(itsDe(k))));
      const inteira = x.notas.every((k) => N[k].inteira), outro = Object.keys(notas).concat(...x.sairam.map((k) => Object.keys(G[k]))).some((s) => !(s in venderam));
      const fica = x.vendas.find((k) => entrouPeca(g, k)) || vivas.find((k) => idx.notas[k].venda.como === 'sem_conferir' || idx.notas[k].venda.nao_saiu) || vivas[0], semPeca = !x.notas.some((k) => entrouPeca(g, k));
      const aqui = vivas.some((k) => idx.notas[k].venda.como === 'sem_conferir' || idx.notas[k].venda.nao_saiu), tudo = Object.keys(venderam).every((s) => (entraram[s] || 0) >= venderam[s]);
      if (x.notas.length && inteira && semPeca && !x.sairam.length && (aqui || (outro && Object.keys(pelasVendas).length))) { for (const k of x.notas) tira(k, fica); continue; }
      if (x.notas.length && inteira && semPeca && tudo) { for (const k of x.notas) tira(k, fica); x.notas = []; }
      if (outro) { for (const k of vivas) tira(k, x.notas[0] || x.sairam[0]); continue; }
      const vendaFica = new Set();
      for (const s of Object.keys(venderam)) {
        const nt = x.notas.length ? notas[s] || 0 : 0, en = entraram[s] || 0, livre = (k) => (traz(itsDe(k))[s] || 0) - soma(G[k][s] || []);
        let desc = Math.max(0, inteira ? Math.min(en, en + nt - venderam[s]) : en), falta = inteira || !nt ? Math.max(0, venderam[s] - en - nt) : 0;
        const pote = [].concat(...x.vendas.concat(x.sairam).map((k) => (G[k][s] || []).map((y) => Object.assign({}, y))));
        for (const k of x.notas) for (let cabe = Math.min(desc, Math.max(0, livre(k))); cabe > 0;) { const y = pote.find((z) => z.qtd > 0); if (!y) break; const q = Math.min(cabe, y.qtd), p = r.postas[k] || (r.postas[k] = {}); y.qtd -= q; cabe -= q; desc -= q; (p[s] = p[s] || []).push({ endereco: y.endereco, qtd: q }); }
        for (const k of vivas) { const dela = Math.max(0, livre(k)), q = Math.min(dela, falta); falta -= q; if (q) vendaFica.add(k); if (dela > q) { const p = r.postas[k] || (r.postas[k] = {}); p[s] = [{ endereco: null, qtd: dela - q }]; } }
      }
      /* (Codex #2817) duas NFs da mesma venda com peça já guardada por ela: uma pode ter voltado boa e a outra com defeito, e não se sabe de qual é a guardada — a triagem das duas
         vale junto, contra as peças descontadas delas (rotas-galpao-entradas › triagemDaNota, jaGuardadas). Só as descontadas (Codex #2845): a que entrou por outra nota, já removida,
         não é de nenhuma destas */
      const desc = {}; for (const k of x.notas) for (const s of Object.keys(r.postas[k] || {})) desc[s] = (desc[s] || []).concat(r.postas[k][s]);
      if (x.notas.length > 1 && Object.keys(desc).length) for (const k of x.notas) r.grupo[k] = { triagem_com: x.notas.filter((y) => y !== k), pela_venda: desc };
      if (x.notas.length) for (const k of vivas) if (!vendaFica.has(k)) { delete r.postas[k]; tira(k, x.notas.find((y) => N[y].vs.includes(k)) || x.notas[0]); }
    }
    return r;
  }
  /* os itens da nota sem as peças que já voltaram pela venda; a linha que zerou fica como a que não chegou (não se guarda, e não segura a nota) */
  function descontar(itens, postas, guardadas) {
    const resta = {}; for (const s of Object.keys(postas)) resta[s] = soma(postas[s]);
    return itens.map((it, i) => { const s = chaveSku(it && it.codigo), q = it && it.nao_veio !== true ? Math.min(resta[s] || 0, Math.max(0, (Number(it.quantidade) || 0) - soma(guardadas(i)))) : 0; if (!q) return it;
      resta[s] -= q; return Object.assign({}, it, q < it.quantidade ? { quantidade: it.quantidade - q } : { nao_veio: true }, { ja_voltou: q }); });
  }

  /* (31/12) os itens da nota: os que chegaram, quando a triagem disse que veio outro produto; senão, os da nota */
  const itensDe = (n) => (n && Array.isArray(n.veio) ? n.veio : n && n.itens);

  /* atualizar({ ler, leituras, trocas?, presas? }) → resumo. `leituras` = teto de DETALHES de nota lidos nesta rodada */
  async function atualizar(op) {
    if (!op || typeof op.ler !== 'function') return { ok: false, etapa: 'parametros' };
    const _t = Math.floor(Number(op.leituras)); const teto = _t >= 1 ? Math.min(200, _t) : 30;
    const t0 = agora();
    let idx;
    try { idx = ler(); } catch (e) { return { ok: false, erro: e.message }; }
    const resumo = { ok: true, listadas: 0, novas: 0, lidas: 0, sem_ler: 0, a_ler_de_novo: 0, ficaram_pra_proxima: 0, sairam: 0 };
    /* a janela FOLGADA (lib/checkout/devolucoes-indice: no /nfe o Bling completa a data SEM HORA com a hora da consulta — o
       que foi emitido no dia inicial antes dessa hora ficaria de fora): da véspera do começo a dois dias à frente */
    const comeco = [INICIO, dia(t0 - JANELA_DIAS * 864e5)].sort()[1];
    const de = dia(Date.parse(comeco + 'T12:00:00Z') - 864e5), ate = dia(t0 + 2 * 864e5);
    const corte = dia(t0 - GUARDA_DIAS * 864e5);
    for (const id of Object.keys(idx.notas)) { const n = idx.notas[id]; if (!n || String(n.data_emissao || '').slice(0, 10) < corte) delete idx.notas[id]; }
    const achadas = new Map();
    let inteira = true, parou = false;
    for (const sit of SITUACOES) {
      if (parou) break;
      for (let pag = 1; pag <= PAGINAS_MAX; pag++) {
        let r = null; try { r = await op.ler('/nfe?tipo=0&situacao=' + sit + '&dataEmissaoInicial=' + de + '&dataEmissaoFinal=' + ate + '&limite=100&pagina=' + pag); } catch (e) { r = null; }
        if (!r || !r.ok || !r.data || !Array.isArray(r.data.data)) {
          inteira = false; resumo.lista_incompleta = resumo.lista_incompleta || 'situação ' + sit + ', página ' + pag + ' (' + (r && r.prazo ? 'passou do prazo' : ((r && r.status) || 'sem resposta')) + ')';
          if (r && r.prazo) parou = true;
          break;
        }
        for (const n of r.data.data) {
          const id = n && n.id != null && /^\d{1,20}$/.test(String(n.id)) ? String(n.id) : null;
          if (id && String(n.dataEmissao || '').slice(0, 10) >= comeco) achadas.set(id, n);
        }
        if (r.data.data.length < 100) break;
        if (pag === PAGINAS_MAX) { inteira = false; resumo.lista_incompleta = resumo.lista_incompleta || 'situação ' + sit + ': mais de ' + (PAGINAS_MAX * 100) + ' notas'; }
      }
    }
    if (parou) inteira = false;
    resumo.listadas = achadas.size;
    /* a que estava na janela inteira e não veio mais (cancelada): sai — só com a lista inteira; a que voltou, volta */
    for (const id of Object.keys(idx.notas)) {
      const n = idx.notas[id];
      if (achadas.has(id)) { if (n.fora_da_lista) { delete n.fora_da_lista; } }
      else if (inteira && String(n.data_emissao || '').slice(0, 10) >= comeco && !n.fora_da_lista) { n.fora_da_lista = new Date(t0).toISOString(); resumo.sairam++; }
    }
    let gastas = 0;
    for (const [id, n] of achadas) {
      const ant = idx.notas[id];
      /* (22/12 — o dono mandou o print: a NF 014814, CFOP 1949, seguia na lista) A SÉRIE QUE FALTA: a nota só de 1949 gravada SEM a
         série (a lista do Bling pode não trazer o campo — o detalhe traz) não tem como ser reconhecida como o retorno simbólico da
         Amazon. Completa a série: da lista, se veio; senão, UMA leitura do detalhe (dentro do teto da rodada; a que não coube fica
         pra próxima). Só a resposta que veio marca `serie_conferida` — a que falhou tenta de novo na rodada seguinte */
      if (ant && Array.isArray(ant.itens) && ant.serie == null && !ant.serie_conferida && so1949(ant)) {
        if (curto(n.serie, 5)) { ant.serie = curto(n.serie, 5); continue; }
        if (parou || gastas >= teto) { resumo.ficaram_pra_proxima++; continue; }
        gastas++;
        let ds = null; try { ds = await op.ler('/nfe/' + id); } catch (e) { ds = null; }
        if (ds && ds.prazo) { parou = true; resumo.ficaram_pra_proxima++; continue; }
        const dets = ds && ds.ok && ds.data && ds.data.data && typeof ds.data.data === 'object' && !Array.isArray(ds.data.data) ? ds.data.data : null;
        if (dets && String(dets.id) === id) { ant.serie = curto(dets.serie, 5); ant.serie_conferida = true; }
        else resumo.ficaram_pra_proxima++;
        continue;
      }
      if (ant && ((Array.isArray(ant.itens) && ant.itens.length) || ant.tentativas >= TENTATIVAS_MAX)) continue;   /* já lida (ou deixada de lado); a gravada SEM produto nenhum é lida de novo (25/12, Codex A003) */
      resumo.novas++;
      if (parou || gastas >= teto) { resumo.ficaram_pra_proxima++; continue; }
      gastas++;
      const base = { numero: curto(n.numero, 20), serie: curto(n.serie, 5), data_emissao: curto(n.dataEmissao, 25),
        situacao: n.situacao && typeof n.situacao === 'object' ? (n.situacao.valor != null ? n.situacao.valor : n.situacao.id) : (n.situacao != null ? n.situacao : null) };
      /* o detalhe que não veio: `conta` (o Bling respondeu que não dá) é uma tentativa; o que passa não (ver o cabeçalho) */
      const falhou = (motivo, conta, porque) => {
        const tentativas = ((ant && ant.tentativas) || 0) + (conta ? 1 : 0);
        idx.notas[id] = Object.assign(base, { tentativas, motivo });
        resumo.sem_ler++;
        if (tentativas < TENTATIVAS_MAX) { resumo.a_ler_de_novo++; resumo.detalhe_incompleto = resumo.detalhe_incompleto || 'o detalhe da NF ' + (base.numero || id) + ' não veio (' + porque + ')'; }
      };
      let d = null; try { d = await op.ler('/nfe/' + id); } catch (e) { d = null; }
      if (d && d.prazo) { parou = true; falhou('detalhe_prazo', false, 'passou do prazo'); continue; }
      const det = d && d.ok && d.data && d.data.data && typeof d.data.data === 'object' && !Array.isArray(d.data.data) ? d.data.data : null;
      if (!det || String(det.id) !== id) {
        const st = (d && d.status) || 0, passa = !det && (!st || st === 429 || st >= 500);
        falhou('detalhe_http_' + st, !passa, det ? 'veio o de outra nota' : st ? 'HTTP ' + st : 'sem resposta');
        continue;
      }
      if (String(det.tipo) !== '0') { idx.notas[id] = Object.assign(base, { tentativas: TENTATIVAS_MAX, motivo: 'nao_e_entrada' }); resumo.sem_ler++; continue; }   /* (não é de entrada: deixada de lado de vez) */
      /* 25/12 (auditoria do Codex A003 — "o detalhe incompleto de uma nota vira uma leitura definitiva"): nota de entrada tem produto. O
         detalhe que veio SEM eles (o campo não veio, não é lista, ou está vazio) não é a leitura: virava "lida" com zero linhas pra sempre,
         e a mercadoria ficava na bancada sem ninguém saber. É uma tentativa que não deu — lida de novo nas próximas rodadas e, depois de
         TENTATIVAS_MAX, dita na tela com as que não leram */
      if (!Array.isArray(det.itens) || !det.itens.length) { falhou('detalhe_sem_itens', true, 'veio sem os produtos'); continue; }
      const itens = det.itens.map(itemDaNota);   /* (Codex #1179: todos — cortar deixava a nota "lida" sem o resto, pra sempre) */
      const cfops = [...new Set(itens.map((it) => it.cfop).filter(Boolean))];
      if (base.serie == null) base.serie = curto(det.serie, 5);   /* (22/12) a série que a lista não trouxe vem do detalhe */
      idx.notas[id] = Object.assign(base, { tipo: tipoDoCfop(cfops), cfops, itens, lida_em: new Date(t0).toISOString() });
      resumo.lidas++;
    }
    if (parou) resumo.parou_no_prazo = true;
    const aplicarTrocas = await conferirTrocas(idx, op, resumo);   /* (Codex #2651) a última espera: conferir o que foi guardado, trocar e gravar é um passo só */
    /* (02/01/2027) a nota que o 📥 Guardar abriu (abrirKitsAgora) enquanto esta rodada esperava: vale a do disco — o guardado já aponta pras linhas dela */
    { let d = null; try { d = ler(); } catch (e) { d = null; } for (const id of Object.keys((d && d.notas) || {})) { const a = d.notas[id], n = idx.notas[id]; if (n && Array.isArray(a.itens) && a.itens.some((it) => it && it.kit)) { n.itens = a.itens; if (!a.veio) delete n.veio; } } }
    if (aplicarTrocas) aplicarTrocas();
    { let ps = []; if (typeof op.presas === 'function') { try { ps = op.presas(); } catch (e) { ps = null; } } if (Array.isArray(ps)) abrirKits(idx, ps); }   /* (02/01/2027: aqui, já gravando — o guardado aponta pra linha) */
    /* (Codex #1179) "lida às" é só a lista que veio inteira; a rodada, inteira ou não, fica dita em `ultima` */
    if (inteira) idx.atualizado_em = new Date(t0).toISOString();
    idx.ultima = Object.assign({ em: new Date(t0).toISOString(), inteira, ficaram_pra_proxima: resumo.ficaram_pra_proxima, sem_ler: resumo.sem_ler },
      resumo.lista_incompleta ? { lista_incompleta: resumo.lista_incompleta } : {}, parou ? { parou_no_prazo: true } : {},
      resumo.a_ler_de_novo ? { a_ler_de_novo: resumo.a_ler_de_novo, detalhe_incompleto: resumo.detalhe_incompleto } : {},
      resumo.trocas_sem_resposta ? { trocas_sem_resposta: resumo.trocas_sem_resposta } : {});
    try { gravar(idx); } catch (e) { return { ok: false, erro: 'não consegui gravar as notas de entrada' }; }
    return resumo;
  }

  /* 02/01/2027 — O KIT NA NOTA VIRA OS PRODUTOS DELE (lib/galpao-nota-kit; `o.kits`(): a composição guardada). A linha em que já se guardou ou dispensou algo fica como está, e a nota com peça na
     posição esperando registro (`presas`) espera → mudou? */
  function abrirKits(idx, presas) {
    if (typeof o.kits !== 'function') return false;
    let kits, g; try { kits = o.kits(); g = lerGuardados(); } catch (e) { return false; } if (!kits) return false;
    const fora = new Set(presas.map(String)); let mudou = false;
    for (const id of Object.keys(idx.notas)) {
      const n = idx.notas[id], gn = g.notas[id] || {}; if (!Array.isArray(n.itens) || Array.isArray(n.veio) || fora.has(id)) continue;
      const novos = require('./galpao-nota-kit').itensDaNota(n.itens, kits, (i) => guardasDe(g, id, i).length > 0 || !!(gn.dispensas && gn.dispensas[i])); if (novos) { n.itens = novos; mudou = true; }
    }
    return mudou;
  }
  /* o mesmo, na hora (o kit que o 📥 Guardar acabou de descobrir) */
  function abrirKitsAgora(presas) { try { const idx = ler(); if (abrirKits(idx, presas)) gravar(idx); return true; } catch (e) { return false; } }

  /* (31/12) VOLTOU OUTRO PRODUTO: pergunta à triagem pelas notas de devolução ainda com o que guardar e grava em `veio` o que chegou.
     O que foi guardado é lido DEPOIS da resposta (alguém pode ter guardado enquanto se esperava) e, dali até gravar, nada espera: por isso
     devolve o passo que troca (ou nada), e quem chama o faz já gravando em seguida — trocar aqui dentro deixava a volta do `await` no meio */
  async function conferirTrocas(idx, op, resumo) {
    const trocas = op.trocas;
    if (typeof trocas !== 'function') return null;
    const aberta = (g, id) => !(g.notas[id] && g.notas[id].fora) && (!!idx.notas[id].rever || !itensDe(idx.notas[id]).every((it, i) => resolvida(g, id, it, i)));
    const pedir = (g) => Object.keys(idx.notas).filter((id) => { const n = idx.notas[id]; return Array.isArray(n.itens) && !n.fora_da_lista && n.itens.some((it) => ehDevolucao(it.cfop)) && aberta(g, id); });
    /* (01/01/2027, GW10) o que já foi guardado e não combina com `itens` (a linha é de outro produto, não chegou, ou chegou menos) → [{ codigo, qtd }] */
    const naoCombina = (id, itens) => itensDe(idx.notas[id]).map((it, i) => ({ it, novo: itens[i], qtd: soma(guardasDe(g, id, i)) }))
      .filter((x) => x.qtd > 0 && !(x.novo && x.novo.nao_veio !== true && chaveSku(x.novo.codigo) === chaveSku(x.it.codigo) && x.novo.quantidade >= x.qtd)).map((x) => ({ codigo: x.it.codigo, qtd: x.qtd }));
    let g, ids, r = null;
    try { g = lerGuardados(); } catch (e) { return null; }   /* (sem saber o que já foi guardado, não troca) */
    ids = pedir(g);
    if (!ids.length) return null;
    try { r = await trocas(ids); } catch (e) { r = null; }
    if (r && r.sem_config) return null;
    return () => {
      const tri = r && r.triagens && typeof r.triagens === 'object' ? r.triagens : {};
      try { g = lerGuardados(); } catch (e) { return; }
      let presas = [];
      if (typeof op.presas === 'function') { try { presas = op.presas(); } catch (e) { presas = null; } }
      if (!Array.isArray(presas)) return;
      presas = new Set(presas.map(String));
      let sem = 0;
      for (const id of ids) {
        const t = Object.prototype.hasOwnProperty.call(tri, id) ? tri[id] : null;
        if (!t) { sem++; continue; }
        if (!aberta(g, id) || presas.has(id)) continue;
        const nota = idx.notas[id], veio = itensQueVieram(nota.itens, t, ehDevolucao), novos = veio || nota.itens, guardado = naoCombina(id, novos);
        if (guardado.length) { nota.rever = { guardado, veio: novos.filter((it) => it.codigo && it.nao_veio !== true).map((it) => ({ codigo: it.codigo, qtd: it.quantidade })) }; resumo.rever = (resumo.rever || 0) + 1; continue; }
        delete nota.rever;
        if (veio) { nota.veio = veio; resumo.trocadas = (resumo.trocadas || 0) + 1; } else delete nota.veio;
      }
      if (sem) resumo.trocas_sem_resposta = sem;
    };
  }

  /* ═══ O QUE JÁ FOI GUARDADO (v119) ═══ */
  function lerGuardados() {
    let g;
    try { g = JSON.parse(fs.readFileSync(arqG, 'utf8')); }
    catch (e) { if (e && e.code === 'ENOENT') return { notas: {} }; throw new Error('não consegui ler o que já foi guardado (' + path.basename(arqG) + ')'); }
    if (!g || typeof g !== 'object' || Array.isArray(g) || !g.notas || typeof g.notas !== 'object' || Array.isArray(g.notas)) throw new Error('o que já foi guardado está ilegível (' + path.basename(arqG) + ')');
    return g;
  }
  function gravarGuardados(g) { const tmp = arqG + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(g)); fs.renameSync(tmp, arqG); }
  const guardasDe = (g, id, i) => { const n = g.notas[id], l = n && n.itens && n.itens[i]; return Array.isArray(l) ? l : []; };
  const soma = (l) => l.reduce((s, x) => s + (Number(x && x.qtd) || 0), 0);
  /* o item que dá pra guardar: com o código (o SKU) e a quantidade */
  const guardavel = (it) => !!(it && it.codigo && it.quantidade > 0 && it.nao_veio !== true);   /* (31/12: a linha da nota que não chegou não se guarda) */
  /* 21/12 (auditoria do Codex A004 — "a nota recebe 'Tudo guardado' com produto sem identificação"): a linha que não dá pra guardar
     tem o porquê — sem o SKU no Bling (`sem_identificacao`) ou sem a quantidade (`qtd_desconhecida`) — e segura a nota em "A guardar"
     até alguém dizer, por linha, que ela não vai pro estoque (`dispensarItem`, com quem e quando). Antes, a conclusão olhava só as
     linhas com código e a nota inteira ganhava o ✅ com a linha sem destino */
  const pendenciaDe = (it) => (guardavel(it) || (it && it.nao_veio === true) ? null : !(it && it.codigo) ? 'sem_identificacao' : 'qtd_desconhecida');
  /* a linha não tem mais o que fazer: guardada inteira, dispensada por alguém, ou não chegou */
  const resolvida = (g, id, it, i) => (it && it.nao_veio === true ? true : pendenciaDe(it) ? !!dispensaDe(g, id, i) : soma(guardasDe(g, id, i)) >= it.quantidade);
  const dispensaDe = (g, id, i) => { const d = g.notas[id] && g.notas[id].dispensas; const x = d && typeof d === 'object' ? d[i] : null; return x && typeof x === 'object' ? x : null; };

  /* `qtd` peças do item `item` (o índice dele na nota) da nota `nota` foram postas na posição `endereco` → { ok, repetido?, guardado,
     falta } | { ok:false, erro }. O `envio` já registrado na nota: a repetição (nada muda). Sem a nota (lida, na lista) ou sem o
     item que dá pra guardar: recusado. Não confere se passa do que falta: quem chama confere ANTES de pôr na posição (a posição
     já recebeu quando isto roda — recusar aqui deixaria a peça na posição sem a nota saber) */
  function registrarGuarda(op) {
    const id = String((op && op.nota) || ''), i = Number(op && op.item), q = Number(op && op.qtd), envio = op && op.envio;
    if (!/^\d{1,20}$/.test(id) || !Number.isInteger(i) || i < 0) return { ok: false, erro: 'nota ou item inválido' };
    if (!Number.isInteger(q) || q < 1) return { ok: false, erro: 'quantidade inválida' };
    if (typeof envio !== 'string' || !ENVIO_RE.test(envio)) return { ok: false, erro: 'envio inválido' };
    let idx, g;
    try { idx = lerTudo(); g = lerGuardados(); } catch (e) { return { ok: false, erro: e.message }; }
    const n = idx.notas[id], it = n && Array.isArray(n.itens) ? itensDe(n)[i] : null;
    if (!guardavel(it)) return { ok: false, erro: 'esse produto não está na nota (ou não tem código no Bling)' };
    const nota = g.notas[id] || (g.notas[id] = {});
    const itens = nota.itens || (nota.itens = {});
    for (const k of Object.keys(itens)) if (Array.isArray(itens[k]) && itens[k].some((x) => x && x.envio === envio)) {
      if (String(k) !== String(i)) return { ok: false, erro: 'este envio já foi usado em outro produto — feche o quadro e guarde de novo' };
      const l = guardasDe(g, id, i);
      return { ok: true, repetido: true, guardado: soma(l), falta: Math.max(0, it.quantidade - soma(l)) };
    }
    const l = itens[i] || (itens[i] = []);
    l.push({ endereco: String(op.endereco || '').slice(0, 20), qtd: q, quem: String(op.quem || '').slice(0, 60) || null, em: new Date(op.agora == null ? agora() : op.agora).toISOString(), envio, sem_recibo: true });   /* (14/12: até a tela dizer que recebeu a resposta — ver o cabeçalho) */
    try { gravarGuardados(g); } catch (e) { return { ok: false, erro: 'não consegui gravar o que foi guardado' }; }
    return { ok: true, guardado: soma(l), falta: Math.max(0, it.quantidade - soma(l)) };
  }
  /* o `envio` já registrado no item da nota (a resposta perdida, mandada de novo) → { ok, repetido, guardado, falta } | null (não é
     repetição) | { ok:false, erro } (o arquivo, ou o envio usado em outro produto). Quem guarda pergunta ANTES de pôr na posição: a
     contagem esquece o envio quando a nota confirma (lib/galpao-estoque › confirmarSeparacao) — é daqui que a repetição sai */
  function jaGuardado(op) {
    const id = String((op && op.nota) || ''), i = Number(op && op.item), envio = op && op.envio;
    let idx, g;
    try { idx = lerTudo(); g = lerGuardados(); } catch (e) { return { ok: false, erro: e.message }; }
    const n = idx.notas[id], it = n && Array.isArray(n.itens) ? itensDe(n)[i] : null, itens = (g.notas[id] && g.notas[id].itens) || {};
    for (const k of Object.keys(itens)) if (Array.isArray(itens[k]) && itens[k].some((x) => x && x.envio === envio)) {
      if (String(k) !== String(i) || !it) return { ok: false, erro: 'este envio já foi usado em outro produto — feche o quadro e guarde de novo' };
      const l = guardasDe(g, id, i);
      return { ok: true, repetido: true, guardado: soma(l), falta: Math.max(0, it.quantidade - soma(l)) };
    }
    return null;
  }
  /* 14/12 (R01) a tela RECEBEU a resposta do guardado `envio` (do item `item` da nota `nota`): ele perde a marca `sem_recibo` →
     { ok, achou } | { ok:false, erro }. O envio que não está ali (ou que já tinha o recibo): nada muda */
  function darRecibo(op) {
    const id = String((op && op.nota) || ''), i = Number(op && op.item), envio = op && op.envio;
    if (!/^\d{1,20}$/.test(id) || !Number.isInteger(i) || i < 0) return { ok: false, erro: 'nota ou item inválido' };
    if (typeof envio !== 'string' || !ENVIO_RE.test(envio)) return { ok: false, erro: 'envio inválido' };
    let g;
    try { g = lerGuardados(); } catch (e) { return { ok: false, erro: e.message }; }
    const x = guardasDe(g, id, i).find((y) => y && y.envio === envio);
    if (!x || x.sem_recibo !== true) return { ok: true, achou: !!x };
    delete x.sem_recibo;
    try { gravarGuardados(g); } catch (e) { return { ok: false, erro: 'não consegui gravar o recibo' }; }
    return { ok: true, achou: true };
  }
  /* (A004) a linha `item` da nota `nota`, que não dá pra guardar (sem SKU ou sem quantidade), "não vai pro estoque" — a justificativa
     explícita, com quem e quando (ou `voltar`: volta a segurar a nota) → { ok, dispensa } | { ok:false, erro }. A linha que dá pra
     guardar não se dispensa (ela se guarda — ou a nota inteira "não vem pro galpão") */
  function dispensarItem(op) {
    const id = String((op && op.nota) || ''), i = Number(op && op.item);
    if (!/^\d{1,20}$/.test(id) || !Number.isInteger(i) || i < 0) return { ok: false, erro: 'nota ou item inválido' };
    let idx, g;
    try { idx = lerTudo(); g = lerGuardados(); } catch (e) { return { ok: false, erro: e.message }; }
    const n = idx.notas[id];
    if (!n || !Array.isArray(n.itens)) return { ok: false, erro: 'essa nota não está na lista' };
    if (i >= itensDe(n).length || itensDe(n)[i].nao_veio) return { ok: false, erro: 'esse produto não está na nota' };
    if (guardavel(itensDe(n)[i])) return { ok: false, erro: 'esse produto tem SKU e quantidade — ele se guarda numa posição' };
    const nota = g.notas[id] || (g.notas[id] = {});
    const d = nota.dispensas && typeof nota.dispensas === 'object' && !Array.isArray(nota.dispensas) ? nota.dispensas : (nota.dispensas = {});
    if (op.voltar === true) delete d[i];
    else d[i] = { quem: String(op.quem || '').slice(0, 60) || null, em: new Date(op.agora == null ? agora() : op.agora).toISOString() };
    try { gravarGuardados(g); } catch (e) { return { ok: false, erro: 'não consegui gravar' }; }
    return { ok: true, dispensa: d[i] || null };
  }
  /* a nota "não vem pro galpão" (ou `voltar`: volta pra lista) → { ok, fora } | { ok:false, erro } */
  function foraDoGalpao(op) {
    const id = String((op && op.nota) || '');
    if (!/^\d{1,20}$/.test(id)) return { ok: false, erro: 'nota inválida' };
    let idx, g;
    try { idx = lerTudo(); g = lerGuardados(); } catch (e) { return { ok: false, erro: e.message }; }
    if (!idx.notas[id] || !Array.isArray(idx.notas[id].itens)) return { ok: false, erro: 'essa nota não está na lista' };
    const nota = g.notas[id] || (g.notas[id] = {});
    if (op.voltar === true) delete nota.fora;
    else nota.fora = { quem: String(op.quem || '').slice(0, 60) || null, em: new Date(op.agora == null ? agora() : op.agora).toISOString() };
    if (op.voltar === true && op.mesmo_assim === true) nota.mesmo_assim = true;   /* (01/01/2027: o admin trouxe de volta a que o sistema tirou — as duas passam a valer) */
    if (op.voltar !== true) delete nota.pedido_fora;   /* (22/12) removida: o pedido do estoquista foi atendido */
    try { gravarGuardados(g); } catch (e) { return { ok: false, erro: 'não consegui gravar' }; }
    return { ok: true, fora: nota.fora || null };
  }

  /* 22/12 — O ESTOQUISTA PEDE A REMOÇÃO (o dono: "só o admin pode tirar. Se estoquista. Tem q ir email pro admin. Pq nao é pra
     ele remover. Nf devolucao tem q ser guardada"): a nota NÃO sai da lista — fica anotado quem pediu e quando (`pedido_fora`),
     pro admin ver na tela e decidir. O 2º pedido da mesma nota não muda o 1º (`repetido`: não vai outro e-mail); `desistir`:
     o admin deixa na lista e o pedido some → { ok, pedido, repetido? } | { ok:false, erro } */
  function pedirRemocao(op) {
    const id = String((op && op.nota) || '');
    if (!/^\d{1,20}$/.test(id)) return { ok: false, erro: 'nota inválida' };
    let ix, g;
    try { ix = lerTudo(); g = lerGuardados(); } catch (e) { return { ok: false, erro: e.message }; }
    if (!ix.notas[id] || !Array.isArray(ix.notas[id].itens)) return { ok: false, erro: 'essa nota não está na lista' };
    const nota = g.notas[id] || (g.notas[id] = {});
    if (op.desistir === true) {
      if (!nota.pedido_fora) return { ok: true, pedido: null };
      delete nota.pedido_fora;
    } else {
      if (nota.fora) return { ok: false, erro: 'essa nota já foi removida do A guardar' };
      if (nota.pedido_fora) return { ok: true, pedido: nota.pedido_fora, repetido: true };
      nota.pedido_fora = { quem: String(op.quem || '').slice(0, 60) || null, em: new Date(op.agora == null ? agora() : op.agora).toISOString() };
    }
    try { gravarGuardados(g); } catch (e) { return { ok: false, erro: 'não consegui gravar' }; }
    return { ok: true, pedido: nota.pedido_fora || null };
  }

  /* as notas lidas que estão na lista do Bling, a mais nova primeiro → { ok, notas, nao_lidas, atualizado_em, ultima } | { ok:false, erro }.
     (v119) cada item com o que já foi guardado (`guardado`, `guardas`: onde, quantas, quem, quando) e cada nota com `completa` e
     `fora` (o arquivo dos guardados que não lê: erro — nunca "nada guardado")
     `nao_lidas`: as de entrada que ficaram de lado (o detalhe não veio TENTATIVAS_MAX vezes) — a tela diz quais são (nunca somem
     caladas); a de saída não entra */
  function lista() {
    let idx, g;
    try { idx = lerTudo(); g = lerGuardados(); } catch (e) { return { ok: false, erro: e.message }; }
    const notas = Object.keys(idx.notas).map((id) => Object.assign({ id }, idx.notas[id])).filter((n) => Array.isArray(n.itens) && !n.fora_da_lista && !retornoSimbolicoAmazon(n))
      .sort((a, b) => String(b.data_emissao || '').localeCompare(String(a.data_emissao || '')) || (a.id < b.id ? 1 : -1))
      .map((n) => {
        /* (14/12, R01) `sem_recibo`: os guardados cuja resposta a tela ainda não disse que recebeu (com o envio e quem — a rota passa
           a cada pessoa só os dela) */
        const itens = itensDe(n).map((it, i) => { const l = guardasDe(g, n.id, i); return Object.assign({}, it, { guardado: soma(l), guardas: l.map((x) => ({ endereco: x.endereco, qtd: x.qtd, quem: x.quem, em: x.em })),
          sem_recibo: l.filter((x) => x && x.sem_recibo === true).map((x) => ({ envio: x.envio, endereco: x.endereco, qtd: x.qtd, quem: x.quem })),
          pendencia: pendenciaDe(it), dispensa: pendenciaDe(it) ? dispensaDe(g, n.id, i) : null }); });
        const fora = (g.notas[n.id] && g.notas[n.id].fora) || (idx.sozinhas && idx.sozinhas[n.id]) || null;
        const pedidoFora = (!fora && g.notas[n.id] && g.notas[n.id].pedido_fora) || null;   /* (22/12) o estoquista pediu pro admin remover */
        /* (A004) completa: TODA linha resolvida — a que dá pra guardar, guardada inteira; a que não dá, dispensada por alguém. As que
           seguram a nota, contadas pelo porquê */
        const presas = itens.filter((it) => it.pendencia && !it.dispensa);
        delete n.veio;   /* (os itens que saem já são os que chegaram) */
        return Object.assign(n, { itens, completa: itens.length > 0 && itens.every((it, i) => resolvida(g, n.id, it, i)), fora, pedido_fora: pedidoFora,
          sem_identificacao: presas.filter((it) => it.pendencia === 'sem_identificacao').length, qtd_desconhecida: presas.filter((it) => it.pendencia === 'qtd_desconhecida').length });
      });
    const naoLidas = Object.keys(idx.notas).map((id) => Object.assign({ id }, idx.notas[id]))
      .filter((n) => !Array.isArray(n.itens) && n.tentativas >= TENTATIVAS_MAX && n.motivo !== 'nao_e_entrada' && !n.fora_da_lista)
      .map((n) => ({ id: n.id, numero: n.numero || null, data_emissao: n.data_emissao || null, motivo: n.motivo || null }));
    return { ok: true, notas, nao_lidas: naoLidas, atualizado_em: idx.atualizado_em || null, ultima: idx.ultima && typeof idx.ultima === 'object' ? idx.ultima : null, ...(idx.vendas_erro ? { vendas_erro: idx.vendas_erro } : {}) };
  }

  /* já entrou peça desta (nota ou venda)? Sem saber, sim: quem pergunta ia apagar a venda */
  const comPeca = (id) => { try { return entrouPeca(lerGuardados(), String(id)); } catch (e) { return true; } };
  /* a nota está na lista, sem ninguém ter removido? Sem saber, sim (a separação de antes é que não pode valer) */
  const aGuardar = (id) => { try { const n = ler().notas[String(id)], x = lerGuardados().notas[String(id)]; return !!(n && Array.isArray(n.itens) && !n.fora_da_lista && !(x && x.fora)); } catch (e) { return true; } };
  const itensDaNota = (id) => { try { return itensDe(ler().notas[String(id)]); } catch (e) { return null; } };
  return { atualizar, abrirKitsAgora, aGuardar, itensDaNota, comPeca, lista, registrarGuarda, jaGuardado, darRecibo, foraDoGalpao, pedirRemocao, dispensarItem, ler, ARQ };
}

module.exports = { criar, tipoDoCfop, ehDevolucao, retornoSimbolicoAmazon, itemDaNota, ARQ, ARQ_GUARDADOS, SITUACOES, INICIO, TENTATIVAS_MAX };
