'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   AS NOTAS DAS VENDAS QUE O MARKETPLACE CANCELOU OU DEVOLVEU (25/12/2026, peça única, as três empresas; o Magalu e, desde 30/12, o Mercado Livre, o TikTok e a Shopee).

   O dono, vendo os cancelados do Magalu que contavam como venda: "E as notas fiscais, sera q tao canceladas ou devolvidas no
   bling, senao ainda pago imposto dessas canceladas". A vigia que já existe (cancelados-bling-vigia) parte do pedido que o
   BLING cancelou; o que o marketplace cancela semanas depois o Bling não acompanha, e ninguém olhava a nota dele.

   O QUE FAZ (só leitura no Bling; grava só o próprio registro). Pra cada pedido que o marketplace diz cancelado:
     1. acha o pedido no Bling pela lista dos dias em volta da compra, pelo nº na loja (o do Magalu não se repete em outro canal: 15… com
        16 dígitos; o do Mercado Livre começa com 200, o do TikTok tem 18, Shopee e Amazon têm letra ou traço — medido em 25/12) (o filtro por nº da loja não é confiável: o Bling ignora o
        parâmetro e devolve a lista padrão — visto em 02/08, diagnostico-empresa);
     2. lê a nota dele: cancelada, valendo, outra situação ou sem nota;
     3. a que está valendo é procurada nas notas de DEVOLUÇÃO: mês a mês, da emissão até hoje, só as de entrada do MESMO
        comprador (o id do contato ou o documento, comparados na memória e nunca guardados), e só vale a que CITA a chave da venda
        no XML (devolucoes-indice › refsDoXml) e segue valendo.
     4. pergunta ao Devoluções se a peça passou na TRIAGEM (o dono: "ver tb se passaram na triagem do devoluções"): lib/devolucoes-triagem-pedido. Não gasta Bling.
   "Valendo" só é dito como certo quando TODOS os meses foram vistos inteiros (`devolucao_conferida`); até lá, "falta conferir".

   30/12/2026 — O MERCADO LIVRE. O dono, sobre as devoluções no financeiro: "Tem.q ser no centavo, real, com prova e conferência". As vendas do ML com
   dinheiro devolvido em reclamação vêm do extrato do Mercado Pago (lib/checkout/devolvidos-ml-extrato) com o valor devolvido (`devolvido`), que fica ao
   lado do valor da nota: devolução parcial aparece como é. As do TikTok e da Shopee vêm do que as coletas já guardam (lib/checkout/devolvidos-tiktok-shopee). A fonte pode ser assíncrona, e o pedido que ela marca `desfeito` (o marketplace voltou
   atrás) sai da lista.

   A cota do Bling é da conta: teto de leituras por rodada (o que não coube continua na próxima) e nada no horário do galpão.
   O que já tem resposta final (cancelada, devolvida, sem nota) não é lido de novo.

   criar({ empresa, cacheDir (texto ou função), blingGet(caminho, tentativas, signal), cancelados() → { pedidos: [{ codigo, numeros, dia, marketplace, devolvido? } | { codigo, desfeito: true }], avisos } (pode ser async), triagem?(pedidos), fetch?, agora?, noGalpao?, prazoMs? })
     → { conferir({ leituras }), lista(), ARQ }
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('../escrita-atomica');
const { refsDoXml } = require('./devolucoes-indice');
const { SIT_VALENDO } = require('./cancelados-bling-vigia');

const ARQ = 'notas-cancelados-mkt.json';
const PRAZO_MS = 90 * 1000;   /* por leitura do Bling (como fundo, a vez no porteiro pode demorar) */
const LEITURAS = 200, PAGINAS_MAX = 40, DIAS_JUNTOS = 6, TENTATIVAS_ACHAR = 3, RELER_MS = 20 * 3600 * 1000;
const FINAIS = new Set(['cancelada', 'devolvida', 'sem_nota']);
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const maisDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const mesSeguinte = (m) => { const x = +m.slice(0, 4) * 12 + (+m.slice(5)); return Math.floor(x / 12) + '-' + String(x % 12 + 1).padStart(2, '0'); };
const id = (v) => (/^[1-9]\d{0,19}$/.test(String(v == null ? '' : v)) ? String(v) : null);
const soDig = (v) => String(v == null ? '' : v).replace(/\D/g, '');
const situacao = (n) => { const b = n && n.situacao && typeof n.situacao === 'object' ? n.situacao.valor : n && n.situacao, v = Number(b); return b == null || b === '' || typeof b === 'boolean' || !Number.isInteger(v) ? null : v; };

/* o registro; não existe = vazio; ilegível LANÇA (nunca vira "nenhuma nota") */
function ler(cacheDir) {
  let t; try { t = fs.readFileSync(path.join(String(cacheDir), ARQ), 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return { rodou_em: null, buscas: {}, linhas: {} }; throw e; }
  const d = JSON.parse(t), obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  if (!obj(d) || !obj(d.buscas) || !obj(d.linhas)) throw new Error('o registro das notas dos cancelados está estragado');
  return d;
}

/* o que a tela mostra: as que estão valendo primeiro */
function lista(cacheDir) {
  const d = ler(cacheDir), linhas = Object.values(d.linhas), q = (e) => linhas.filter((l) => l.estado === e).length, b = Object.values(d.buscas);
  const valendo = linhas.filter((l) => l.estado === 'valendo'), certas = valendo.filter((l) => l.devolucao_conferida), soma = (x, c) => Math.round(x.reduce((s, l) => s + (Number(l[c || 'nf_valor']) || 0), 0) * 100) / 100;
  const vendasCom = [...new Map(certas.filter((l) => typeof l.devolvido === 'number').map((l) => [l.marketplace + ' ' + l.codigo, l])).values()];
  const tri = d.triagem || {}, passou = (l) => (tri.por ? tri.por[l.codigo] || null : null);   /* null: ainda não se perguntou */
  const ordem = { valendo: 0, outra: 1, a_ler: 2, devolvida: 3, cancelada: 4, sem_nota: 5 };
  return { rodou_em: d.rodou_em, ultimo: d.ultimo || null, total: b.length, valendo: certas.length, valor_valendo: soma(certas), falta_conferir: valendo.length - certas.length + q('a_ler') + b.filter((x) => x.estado === 'a_achar').length,
    devolvidas: q('devolvida'), canceladas: q('cancelada'), sem_nota: q('sem_nota'), outra: q('outra'), fora_do_bling: b.filter((x) => x.estado === 'fora_do_bling').length, sem_valor: certas.filter((l) => l.nf_valor == null).length,
    /* (30/12) o dinheiro que o marketplace devolveu nas que estão valendo, quando a fonte diz o valor: só as que têm número entram, e quantas têm é dito.
       Por VENDA, não por nota (Codex #2544): o Bling pode ter o mesmo pedido duas vezes, cada um com a nota dele, e o devolvido é um só */
    devolvido_valendo: soma(vendasCom, 'devolvido'), com_devolvido: vendasCom.length,
    triagem_erro: tri.erro || null, valendo_triadas: certas.filter((l) => ['aprovado', 'problema', 'divergente', 'triado'].includes(passou(l))).length,
    linhas: linhas.map((l) => ({ marketplace: l.marketplace, codigo: l.codigo, dia: l.dia, pedido: l.numero, nota: l.nf_numero || null, emissao: l.nf_emissao || null, valor: l.nf_valor == null ? null : l.nf_valor, devolvido: typeof l.devolvido === 'number' ? l.devolvido : null,
      estado: l.estado, devolucao_conferida: l.estado === 'valendo' ? !!l.devolucao_conferida : undefined, devolucao: l.devolucao_numero || null, triagem: passou(l) }))
      .sort((x, y) => ordem[x.estado] - ordem[y.estado] || String(x.dia).localeCompare(String(y.dia))) };
}

function criar(o) {
  if (!o || !o.empresa || !o.cacheDir) throw new Error('lib/checkout/notas-cancelados-mkt: falta empresa/cacheDir');
  for (const k of ['blingGet', 'cancelados']) if (typeof o[k] !== 'function') throw new Error('lib/checkout/notas-cancelados-mkt (' + o.empresa + '): falta ' + k);
  const agora = o.agora || (() => Date.now()), dir = () => (typeof o.cacheDir === 'function' ? o.cacheDir() : o.cacheDir);
  const noGalpao = o.noGalpao || (() => !require('./contexto-fundo').janelaRotinaPesada(() => new Date(agora())).ok);
  let rodando = false;

  async function rodada(teto) {
    const t0 = agora(), em = new Date(t0).toISOString(), hoje = new Date(t0 - 3 * 3600 * 1000).toISOString().slice(0, 10);
    const reg = ler(dir()), veio = await o.cancelados(), avisos = (veio.avisos || []).slice();
    /* (30/12) o que o marketplace desfez (voltou atrás na devolução) sai da lista; o resto segue */
    const desfeitos = new Set(veio.pedidos.filter((p) => p && p.desfeito).map((p) => p.codigo)), vieram = { pedidos: veio.pedidos.filter((p) => p && !p.desfeito) };
    for (const c of desfeitos) delete reg.buscas[c];
    for (const k of Object.keys(reg.linhas)) if (desfeitos.has(reg.linhas[k].codigo)) delete reg.linhas[k];
    let gastas = 0, presa = null, sobrou = false;
    const cabe = (n) => { const da = !presa && gastas + n <= teto; if (!da) sobrou = true; return da; };
    /* uma ida ao Bling, com prazo e aborto (como na cancelados-bling-vigia: a que pendura não pode segurar a madrugada). Falhou, ou
       passou do prazo: a rodada PARA, o que já foi visto é gravado e o resto continua na próxima */
    const ida = async (caminho) => {
      gastas++; const ac = new AbortController(); let r = null, tm = null;
      const prazo = new Promise((k) => { tm = setTimeout(() => { ac.abort(); k({ status: 'nada no prazo' }); }, o.prazoMs || PRAZO_MS); });
      try { r = await Promise.race([Promise.resolve().then(() => o.blingGet(caminho, 3, ac.signal)), prazo]); } catch (e) { r = null; } finally { clearTimeout(tm); }
      if (r && r.ok && r.data && r.data.data && typeof r.data.data === 'object') return r.data.data;
      if (r && r.status === 404) return 'nao_existe';
      presa = 'o Bling respondeu ' + ((r && r.status) || 'nada'); return null;
    };
    /* todas as páginas de uma lista, ou null (não coube, falhou ou não acabou): lista pela metade não prova ausência */
    const listar = async (caminho) => {
      const tudo = [];
      for (let pag = 1; pag <= PAGINAS_MAX; pag++) {
        if (!cabe(1)) return null;
        const l = await ida(caminho + '&limite=100&pagina=' + pag); if (!Array.isArray(l)) { presa = presa || 'o Bling respondeu sem a lista'; return null; }
        tudo.push(...l); if (l.length < 100) return tudo;
      }
      avisos.push('lista do Bling grande demais: ' + caminho.split('?')[0]); return null;
    };

    /* 1. o pedido no Bling */
    let sem_dia = 0;
    for (const p of vieram.pedidos) {
      if (!DIA.test(String(p.dia || ''))) { sem_dia++; continue; }
      const b = reg.buscas[p.codigo]; if (!b) reg.buscas[p.codigo] = { marketplace: p.marketplace, dia: p.dia, estado: 'a_achar', tentativas: 0 };
    }
    const numeros = new Map(vieram.pedidos.map((p) => [p.codigo, p.numeros]));
    const procurar = Object.keys(reg.buscas).filter((c) => reg.buscas[c].estado === 'a_achar' && numeros.has(c)).sort((a, b) => reg.buscas[a].tentativas - reg.buscas[b].tentativas || reg.buscas[a].dia.localeCompare(reg.buscas[b].dia));
    const usados = new Set();
    for (const c of procurar) {
      if (usados.has(c)) continue;
      /* os de dias vizinhos vão na mesma lista */
      const d0 = reg.buscas[c].dia, juntos = procurar.filter((x) => !usados.has(x) && reg.buscas[x].dia >= d0 && reg.buscas[x].dia <= maisDias(d0, DIAS_JUNTOS)); juntos.forEach((x) => usados.add(x));
      const fim = juntos.map((x) => reg.buscas[x].dia).sort().pop(), l = await listar('/pedidos/vendas?dataInicial=' + maisDias(d0, -2) + '&dataFinal=' + maisDias(fim, 2));
      if (!l) break;
      for (const x of juntos) {
        const b = reg.buscas[x], seus = new Set(numeros.get(x)), achados = l.filter((v) => v && id(v.id) && seus.has(String(v.numeroLoja || '').trim())); b.visto_em = em;
        /* (o Bling pode ter o mesmo pedido duas vezes: cada um com a nota dele) */
        for (const v of achados) if (!reg.linhas[v.id]) reg.linhas[v.id] = { marketplace: b.marketplace, codigo: x, dia: b.dia, numero: v.numero != null ? String(v.numero) : null, estado: 'a_ler' };
        if (achados.length) b.estado = 'achado'; else if (++b.tentativas >= TENTATIVAS_ACHAR) b.estado = 'fora_do_bling';
      }
    }

    /* (30/12) o que o marketplace devolveu em dinheiro, de quem a fonte diz: o número de agora, ou nenhum (a fonte não sabe mais = some, nunca o de antes) */
    const dinheiro = new Map(vieram.pedidos.filter((p) => 'devolvido' in p).map((p) => [p.codigo, p.devolvido]));
    for (const l of Object.values(reg.linhas)) if (dinheiro.has(l.codigo)) { const v = dinheiro.get(l.codigo); if (typeof v === 'number' && isFinite(v)) l.devolvido = v; else delete l.devolvido; }

    /* 2. a nota de cada um. O comprador da que está valendo fica só na memória desta rodada */
    const comprador = new Map(), abertas = Object.keys(reg.linhas).filter((k) => !FINAIS.has(reg.linhas[k].estado)).sort((a, b) => String(reg.linhas[a].lido_em || '').localeCompare(String(reg.linhas[b].lido_em || '')));
    /* (reler as que estão valendo gasta no máximo metade da rodada: a outra metade é das devoluções, senão ela nunca chegaria lá) */
    const metade = Math.max(1, Math.floor(teto / 2)); let relidas = 0;
    for (const k of abertas) {
      const l = reg.linhas[k];
      if (l.devolucao_conferida && t0 - Date.parse(l.lido_em) < RELER_MS) continue;
      if (l.estado === 'valendo' && relidas >= metade) { sobrou = true; break; }
      if (!cabe(l.nf_id ? 1 : 2)) break;
      if (l.estado === 'valendo') relidas++;
      if (!l.nf_id) {
        const p = await ida('/pedidos/vendas/' + k); if (!p) break;
        if (p === 'nao_existe') { delete reg.linhas[k]; reg.buscas[l.codigo] = Object.assign({}, reg.buscas[l.codigo], { estado: 'a_achar' }); continue; }
        l.lido_em = em; l.nf_id = id(p.notaFiscal && p.notaFiscal.id); if (!l.nf_id) { delete l.nf_id; l.estado = 'sem_nota'; continue; }
      }
      const n = await ida('/nfe/' + l.nf_id); if (!n) break;
      const s = n === 'nao_existe' ? null : situacao(n); l.lido_em = em;
      if (s === null || String(n.id) !== l.nf_id) { l.estado = 'a_ler'; if (n === 'nao_existe') delete l.nf_id; continue; }
      const chave = soDig(n.chaveAcesso), emissao = String(n.dataEmissao || n.dataOperacao || '').slice(0, 10), valor = n.valorNota == null || n.valorNota === '' ? NaN : Number(n.valorNota);
      Object.assign(l, { nf_numero: n.numero != null ? String(n.numero) : null, nf_situacao: s, nf_emissao: DIA.test(emissao) ? emissao : null, nf_valor: isFinite(valor) ? valor : null, nf_chave: chave.length === 44 ? chave : null });
      l.estado = s === 2 ? 'cancelada' : SIT_VALENDO.has(s) ? 'valendo' : 'outra';
      if (l.estado === 'valendo') comprador.set(k, { contato: id(n.contato && n.contato.id), doc: soDig(n.contato && n.contato.numeroDocumento) }); else { delete l.devolucao_conferida; delete l.meses_vistos; }
    }

    /* 3. já foi devolvida? mês a mês, da emissão até este mês (o mês corrente é visto de novo a cada rodada). A rodada que não dá pra
       todos começa cada vez por um mês: um que não fecha não segura os outros */
    const alvo = [...comprador.keys()].filter((k) => reg.linhas[k].nf_chave && reg.linhas[k].nf_emissao), mesDeHoje = hoje.slice(0, 7), viuHoje = new Set();   /* quem teve o mês corrente visto INTEIRO nesta rodada: só a prova conta, o que não foi visitado não (Codex #1889) */
    const mesesDe = (l) => { const m = []; for (let x = l.nf_emissao.slice(0, 7); x <= mesDeHoje; x = mesSeguinte(x)) if (x === mesDeHoje || !(l.meses_vistos || []).includes(x)) m.push(x); return m; };
    const meses = [...new Set(alvo.flatMap((k) => mesesDe(reg.linhas[k])))].sort(), lidas = new Map(Object.entries(reg.entradas || {}));   /* o que cada nota de entrada cita, lido UMA vez e guardado: a rodada seguinte continua de onde esta parou (Codex #1889) */
    reg.volta = (Number(reg.volta) || 0) + 1;
    for (const m of meses.map((_, i) => meses[(i + reg.volta - 1) % meses.length])) {
      const neste = alvo.filter((k) => reg.linhas[k].estado === 'valendo' && mesesDe(reg.linhas[k]).includes(m)); if (!neste.length) continue;
      const entradas = new Map(); let inteira = true;
      for (const sit of SIT_VALENDO) {
        /* (a véspera: o Bling completa a data inicial com a hora da consulta — devolucoes-indice) */
        const l = await listar('/nfe?tipo=0&situacao=' + sit + '&dataEmissaoInicial=' + maisDias(m + '-01', -1) + '&dataEmissaoFinal=' + maisDias(mesSeguinte(m) + '-01', 1));
        if (!l) { inteira = false; break; } for (const n of l) if (n && id(n.id)) entradas.set(String(n.id), n);
      }
      if (!inteira) { if (presa || !cabe(1)) { sobrou = true; break; } continue; }
      for (const k of neste) {
        const l = reg.linhas[k], c = comprador.get(k); let vistas = true;
        /* do mesmo comprador; a lista que não diz de quem é a nota não descarta ninguém */
        const cands = [...entradas.values()].filter((n) => { const ct = n.contato || {}, i = id(ct.id), doc = soDig(ct.numeroDocumento); return (!i && !doc) || (!c.contato && !c.doc) || (!!i && i === c.contato) || (!!doc && doc === c.doc); });
        for (const n of cands) {
          let v = lidas.get(String(n.id));
          if (!v) {
            if (!cabe(1)) { vistas = false; break; }
            const d = await ida('/nfe/' + n.id); if (!d) { vistas = false; break; }
            v = d === 'nao_existe' || String(d.id) !== String(n.id) || Number(d.tipo) !== 0 || !SIT_VALENDO.has(situacao(d)) ? { refs: [] } : Object.assign({ id: String(d.id), numero: d.numero != null ? String(d.numero) : null }, await refsDoXml(d.xml, o.fetch || require('node-fetch')));
            lidas.set(String(n.id), v); if (v.id && v.refs) (reg.entradas = reg.entradas || {})[v.id] = v;
          }
          if (!v.refs) { vistas = false; continue; }
          if (v.refs.includes(l.nf_chave)) { l.estado = 'devolvida'; l.devolucao_id = v.id; l.devolucao_numero = v.numero; delete l.devolucao_conferida; delete l.meses_vistos; break; }
        }
        if (l.estado !== 'valendo') continue;
        if (!vistas) continue;
        if (m === mesDeHoje) viuHoje.add(k); else l.meses_vistos = [...new Set((l.meses_vistos || []).concat(m))].sort();
      }
    }
    for (const k of alvo) if (reg.linhas[k].estado === 'valendo') { const l = reg.linhas[k]; if (viuHoje.has(k) && !mesesDe(l).some((m) => m !== mesDeHoje)) l.devolucao_conferida = em; else delete l.devolucao_conferida; }

    /* 4. a triagem: todos de novo a cada rodada (a peça pode ter chegado ontem). Não deu pra perguntar: fica o que já se sabia, e a tela diz */
    if (o.triagem && numeros.size) {
      const bling = {}; for (const l of Object.values(reg.linhas)) if (l.numero) (bling[l.codigo] = bling[l.codigo] || []).push(l.numero);
      let t; try { t = await o.triagem([...numeros].map(([codigo, ns]) => ({ codigo, numeros: ns, pedidos_bling: bling[codigo] || [] }))); } catch (e) { t = { ok: false, erro: 'não consegui perguntar ao Devoluções sobre a triagem' }; }
      reg.triagem = t.ok ? { em, por: t.por } : Object.assign({}, reg.triagem, { erro: t.erro });
    }

    if (sem_dia) avisos.push(sem_dia + ' cancelado(s) sem o dia da compra: não dá pra procurar no Bling');
    reg.rodou_em = em; reg.ultimo = { leituras: gastas, parou: presa || (sobrou ? 'o teto da rodada' : null), avisos };
    gravarAtomico(path.join(String(dir()), ARQ), JSON.stringify(reg));
    const l = lista(dir()); return Object.assign({ ok: true }, reg.ultimo, { valendo: l.valendo, falta_conferir: l.falta_conferir });
  }

  async function conferir(op) {
    if (rodando) return { ok: false, erro: 'já tem uma conferência em andamento' };
    if (!fs.existsSync(String(dir()))) return { ok: false, erro: 'sem a pasta da empresa no disco' };
    if (noGalpao()) return { ok: false, erro: 'galpão em operação: fica pra depois das 18h05' };
    rodando = true; try { return await rodada(Math.max(1, Math.min(2000, Math.floor(Number(op && op.leituras)) || LEITURAS))); } finally { rodando = false; }
  }
  return { conferir, lista: () => lista(dir()), ARQ };
}
module.exports = { criar, lista, ler, ARQ };
