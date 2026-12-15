'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   A SHOPEE SEGURANDO A ETIQUETA, NO BLING (15/12/2026) — peça única pros três checkouts.

   O dono (15/12, AMB, 7 pedidos "sem etiqueta"): "esses pedidos shopee, não dá pra criar um buffered movendo pra
   aguardando, e dpois com etiqueta, mover pra atendido, igual no MLivre?" e "a partir desse horário, coloca o sistema pra
   ficar perguntando nesse esquema de 12 em 12min ate conseguir a etiqueta, e mover o pedido pra atendido". O #1321 já
   reconhece a Shopee segurando (freio-etiqueta-shopee › shopeeSegura: "logistics.package_can_not_print") e tira o pedido
   da fila; o dono quis também a situação no Bling ("Isso gasta cota do Bling = sim"). Esta peça:

   (1) LEVAR: o pedido da Shopee marcado como segurando (aguardando_disp) que está no ATENDIDO vai pro AGUARDANDO do Bling
       — confere a situação AGORA antes do PATCH, relê depois pra provar que o Bling aplicou, e passa a ser acompanhado
       numa lista durável (<CACHE_DIR>/shopee-segura-bling.json). O pedido sai do manifesto (não é mais do galpão até a
       Shopee liberar), mas a PASTA fica: o card do aviso abre a DANFE dela, e a volta pro ATENDIDO reaproveita. Se o Bling (ou alguém) devolver o pedido pro ATENDIDO, ele é levado de novo — no máximo
       3 vezes por dia; depois fica no ATENDIDO, no aviso "aguardando a Shopee" do checkout.
   (2) PERGUNTAR de 12 em 12 min à Shopee (a mesma rota do serviço da Shopee que o ciclo usa pra baixar a etiqueta):
       · ainda segura → pergunta de novo daqui a 12 min;
       · a etiqueta veio → DEVOLVE pro ATENDIDO (o ciclo seguinte baixa a etiqueta pelo caminho normal e o pedido volta
         pra fila do galpão; o freio da Shopee é zerado pra não esperar);
       · a Shopee respondeu OUTRA coisa (outro erro, chave recusada, resposta sem documento) → também devolve: no ATENDIDO
         o checkout mostra o motivo — pedido escondido no AGUARDANDO por um erro que não é "segurando" seria pior;
       · rede caiu / corpo cortado → não sei: pergunta de novo daqui a 12 min (nunca decide sem resposta);
       · passou de 48 h acompanhando → devolve (ninguém fica esquecido no AGUARDANDO).
       Antes de devolver, confere que o pedido AINDA está no AGUARDANDO: se saiu por fora (cancelado, mexido à mão), só
       para de acompanhar, sem tocar nele.
   Cota do Bling (o dono aceitou): 3 chamadas pra levar (situação, PATCH, releitura) e 2 pra devolver; perguntar à Shopee
   não gasta Bling. <PREFIXO>_SHOPEE_SEGURA_BLING=0 desliga (o pedido fica só fora da fila, como no #1321).
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('../escrita-atomica');
const { shopeeSegura, SHOPEE_SEGURA_MS } = require('./freio-etiqueta-shopee');

const ARQUIVO = 'shopee-segura-bling.json';
const MAX_HORAS = 48;           // acompanhando há mais que isso: devolve pro ATENDIDO
const MAX_LEVAR_DIA = 3;        // o Bling desfez 3x hoje: para de levar até a virada
const LOTE = 10;                // pedidos por ciclo, em cada um dos dois passos
const PRAZO_MS = 30000;         // cada chamada ao Bling

function lerLista(cacheDir) {
  try { const m = JSON.parse(fs.readFileSync(path.join(cacheDir, ARQUIVO), 'utf8')); return (m && typeof m === 'object' && !Array.isArray(m)) ? m : {}; } catch (e) { return {}; }
}

/* o que o aviso do checkout mostra dos pedidos que estão no AGUARDANDO por causa da Shopee */
function paraOAviso(cacheDir) {
  const m = lerLista(cacheDir);
  return Object.keys(m).filter(id => m[id] && m[id].estado === 'aguardando').map(id => ({
    id, numero: m[id].numero || null, nf_numero: m[id].nf_numero || null, cliente: m[id].cliente || '', nf_emissao: m[id].nf_emissao || null,
    marketplace: 'shopee', numero_loja: m[id].numero_loja || null, visto_em: m[id].visto_em || null, nf_id: null, no_bling: 'AGUARDANDO',
  }));
}

function criar(o) {
  for (const k of ['cacheDir', 'detalhe', 'patch', 'consultar', 'freio']) if (!o || !o[k]) throw new Error('lib/checkout/shopee-segura-bling: falta ' + k);
  const LOG = o.log || 'SHOPEE-SEGURA';
  const agora = typeof o.agora === 'function' ? o.agora : () => Date.now();
  const pausa = typeof o.pausa === 'function' ? o.pausa : (ms) => new Promise(r => setTimeout(r, ms));
  const SIT_ATENDIDO = Number(o.sitAtendido);
  /* o id do AGUARDANDO é o mesmo do F1/F2 da empresa (config-empresa › descobrirIds) — lido na hora; sem ele, desligado */
  let SIT_AGUARDANDO = 0, _avisouSemId = false;
  function _sitAguardando() {
    try { SIT_AGUARDANDO = Number(typeof o.sitAguardando === 'function' ? o.sitAguardando() : o.sitAguardando) || 0; } catch (e) { SIT_AGUARDANDO = 0; }
    if (!(SIT_AGUARDANDO > 0) && !_avisouSemId) { _avisouSemId = true; console.log(`[${LOG}] sem o id da situação AGUARDANDO desta empresa — a Shopee segurando fica só fora da fila, sem mexer no Bling`); }
    return SIT_AGUARDANDO;
  }
  const ligado = () => String(process.env[(o.prefixoEnv || '') + '_SHOPEE_SEGURA_BLING'] || '1') !== '0' && SIT_ATENDIDO > 0 && _sitAguardando() > 0;
  const hoje = () => new Date(agora()).toISOString().slice(0, 10);

  /* Codex #1323 (P1): grava SÓ os pedidos que esta execução mexeu, por cima da lista lida NA HORA — uma execução antiga
     (substituída pelo watchdog do ciclo enquanto esperava a Shopee) não regrava a foto velha inteira e não apaga o que a
     execução nova levou nesse meio-tempo */
  function gravar(m, tocados) {
    if (!tocados || !tocados.size) return true;
    const atual = lerLista(o.cacheDir);
    for (const id of tocados) { if (m[id]) atual[id] = m[id]; else delete atual[id]; }
    try { gravarAtomico(path.join(o.cacheDir, ARQUIVO), JSON.stringify(atual)); return true; } catch (e) { console.log(`[${LOG}] não gravei a lista da Shopee segurando: ${e.message}`); return false; }
  }
  let _cursorLevar = 0;   /* Codex #1323 (P2): o lote do levar gira — pedido que não passa (Bling recusa, sem resposta) não prende a fila */
  const ESPERA_BLING_MS = 2 * 60000;   /* o Bling não respondeu na volta: tenta de novo em 2 min, DEPOIS dos que estão na vez */

  /* a chamada ao Bling com prazo; devolve null quando não respondeu (nunca lança) */
  async function comPrazo(fn) {
    const ac = (typeof AbortController === 'function') ? new AbortController() : null;
    const tm = setTimeout(() => { try { if (ac) ac.abort(); } catch (e) {} }, PRAZO_MS); if (tm && tm.unref) tm.unref();
    try { return await fn(ac ? ac.signal : undefined); } catch (e) { return null; } finally { clearTimeout(tm); }
  }
  /* a situação do pedido AGORA: número positivo, ou null (sem resposta / ilegível) */
  async function situacao(id) {
    const d = await comPrazo((sig) => o.detalhe(id, sig));
    const raw = d && d.situacao != null ? (d.situacao.id != null ? d.situacao.id : d.situacao) : null;
    const t = String(raw == null ? '' : raw).trim();
    return /^\d+$/.test(t) && Number(t) > 0 ? Number(t) : null;
  }

  /* (1) ATENDIDO → AGUARDANDO. man: o manifesto (o pedido levado sai dele); atendidos: a lista do Bling do ciclo. */
  async function levar(man, atendidos, exigir, excluir) {
    const r = { levados: 0, desfeitos: 0, naoAplicados: 0, semResposta: 0, parados: 0 };
    if (!ligado()) return Object.assign(r, { desligado: true });
    const noAtendido = new Set((atendidos || []).map(p => String(p && p.id)));
    const m = lerLista(o.cacheDir); const tocados = new Set();
    const alvos = Object.keys(man || {}).filter(id => { const x = man[id]; return x && x.marketplace === 'shopee' && x.aguardando_disp && !x.tem_etiqueta && noAtendido.has(String(id)) && !(excluir && excluir.has(String(id))); });
    /* 1º, sem chamar ninguém: quem bateu o teto do dia de desfeitos sai do lote ANTES de contar o lote (Codex #1323: senão
       10 parados ocupavam todas as vagas pra sempre). Desfeito só se conta com a situação lida NA HORA (abaixo). */
    const elegiveis = [];
    for (const id of alvos) {
      const e = m[id];
      if (e && e.estado !== 'aguardando' && e.desfeitos_dia === hoje() && e.desfeitos >= MAX_LEVAR_DIA) { r.parados++; continue; }
      elegiveis.push(id);
    }
    const ini = elegiveis.length ? _cursorLevar % elegiveis.length : 0;
    const lote = elegiveis.slice(ini).concat(elegiveis.slice(0, ini)).slice(0, LOTE);
    let tentados = 0;
    /* try/finally: a execução substituída no meio (exigir lança) ainda grava o que ela já decidiu */
    try { for (const id of lote) {
      const x = man[id];
      tentados++;
      if (exigir) exigir('levar o pedido da Shopee pro AGUARDANDO');
      const sit = await situacao(id);
      /* só leva o que está no ATENDIDO AGORA. Codex #1323 (P1): o acompanhado que a lista do começo do ciclo mostrou no ATENDIDO
         mas o detalhe de agora diz AGUARDANDO (ou não responde) segue acompanhado como está — nada de marcar desfeito às cegas */
      if (sit !== SIT_ATENDIDO) { if (sit == null) r.semResposta++; continue; }
      const e = m[id];
      if (e && e.estado === 'aguardando') {   /* levado antes e no ATENDIDO de novo, CONFIRMADO agora: o Bling (ou alguém) desfez */
        if (e.desfeitos_dia !== hoje()) { e.desfeitos_dia = hoje(); e.desfeitos = 0; }
        e.desfeitos++; e.estado = 'desfeito'; tocados.add(id); r.desfeitos++;
        console.log(`[${LOG}] ↩️ pedido ${x.numero || id} (Shopee ${x.numero_loja || '?'}) voltou pro ATENDIDO depois de levado pro AGUARDANDO (${e.desfeitos}x hoje)`);
        if (e.desfeitos >= MAX_LEVAR_DIA) { r.parados++; continue; }   /* fica no ATENDIDO, no aviso do checkout, até a virada */
      }
      if (exigir) exigir('levar o pedido da Shopee pro AGUARDANDO');
      /* Codex #1323 (P1): o registro é gravado ANTES do PATCH — se a gravação falhar depois de o Bling mover, o pedido ficaria
         no AGUARDANDO fora do manifesto e fora da lista, sem ninguém perguntar por ele. Não gravou: não move. */
      const antes = e ? Object.assign({}, e) : null;
      m[id] = Object.assign({}, e || {}, {
        estado: 'aguardando', numero: x.numero || null, numero_loja: x.numero_loja || null, cliente: x.cliente || '', nf_numero: x.nf_numero || null,
        nf_emissao: x.nf_emissao || null, visto_em: x.visto_em || null, desde: (e && e.desde) || new Date(agora()).toISOString(),
        levado_em: new Date(agora()).toISOString(), proxima: agora() + SHOPEE_SEGURA_MS, conferido: false,
      });
      if (!gravar(m, new Set([id]))) { if (antes) m[id] = antes; else delete m[id]; r.semResposta++; continue; }
      tocados.add(id);
      const desfazer = () => { if (antes) m[id] = antes; else delete m[id]; };   /* o Bling não mexeu: o registro volta ao de antes */
      const w = await comPrazo((sig) => o.patch(id, SIT_AGUARDANDO, sig));
      /* recusa CLARA do Bling: não mexeu. Sem resposta (prazo/rede) o PATCH pode ter passado — relê e acompanha, senão o
         pedido ficaria no AGUARDANDO sem ninguém perguntar por ele */
      if (w && w.ok === false && !w.ambiguo) { desfazer(); r.semResposta++; console.log(`[${LOG}] pedido ${x.numero || id}: o Bling recusou o AGUARDANDO (${(w && (w.status || w.erro)) || 'sem resposta'}) — tento no próximo ciclo`); continue; }
      await pausa(1200);   /* fôlego pro Bling aplicar (o mesmo do F1) */
      const depois = await situacao(id);
      if (depois === SIT_ATENDIDO) { desfazer(); r.naoAplicados++; console.log(`[${LOG}] ⚠️ pedido ${x.numero || id}: o Bling aceitou o AGUARDANDO mas não aplicou — tento no próximo ciclo`); continue; }
      /* AGUARDANDO confirmado, ou não deu pra conferir (o PATCH pode ter passado): acompanha — devolver só mexe em quem está
         no AGUARDANDO, então acompanhar um que ficou no ATENDIDO não faz mal. O pedido sai do manifesto NOS DOIS casos
         (Codex #1323): no manifesto, a reconciliação do próximo ciclo apagaria a pasta (DANFE, NF anexada) de quem foi pro
         AGUARDANDO; se ele ficou no ATENDIDO, o ciclo seguinte o reprocessa pela mesma pasta. */
      m[id].conferido = depois === SIT_AGUARDANDO;
      r.levados++;
      delete man[id];
      console.log(`[${LOG}] pedido ${x.numero || id} (Shopee ${x.numero_loja || '?'}) → AGUARDANDO no Bling: a Shopee segura a etiqueta — pergunto de 12 em 12 min` + (depois === SIT_AGUARDANDO ? '' : ' (não consegui conferir no Bling)'));
    } } finally { _cursorLevar = elegiveis.length ? (ini + Math.max(1, tentados)) % elegiveis.length : 0; gravar(m, tocados); }
    return r;
  }

  /* devolve pro ATENDIDO quem ainda está no AGUARDANDO; true = saiu da lista (só com a volta CONFIRMADA no Bling) */
  async function devolver(m, id, motivo, exigir) {
    const e = m[id];
    const sit = await situacao(id);
    if (sit == null) { e.proxima = agora() + ESPERA_BLING_MS; return false; }   /* o Bling não respondeu: tenta em 2 min */
    if (sit !== SIT_AGUARDANDO) {
      console.log(`[${LOG}] pedido ${e.numero || id}: saiu do AGUARDANDO por fora (situação ${sit}) — paro de acompanhar, sem mexer`);
      delete m[id];
      if (sit !== SIT_ATENDIDO) { try { fs.rmSync(path.join(o.cacheDir, String(id)), { recursive: true, force: true }); } catch (er) {} }   /* no ATENDIDO o ciclo usa a pasta */
      else if (e.numero_loja) o.freio.ok('sh:' + String(e.numero_loja).trim());   /* já no ATENDIDO (o PATCH sem resposta passou, ou à mão): busca a etiqueta já */
      return true;
    }
    if (exigir) exigir('devolver o pedido da Shopee pro ATENDIDO');
    const w = await comPrazo((sig) => o.patch(id, SIT_ATENDIDO, sig));
    if (w && w.ok === false && !w.ambiguo) { e.proxima = agora() + ESPERA_BLING_MS; console.log(`[${LOG}] pedido ${e.numero || id}: o Bling recusou a volta pro ATENDIDO (${w.status || w.erro || '?'}) — tento em 2 min`); return false; }
    /* Codex #1323 (P1): o Bling às vezes responde 200 e não aplica (o mesmo caso do levar) — relê; só para de acompanhar com o
       ATENDIDO confirmado. Sem resposta na releitura: segue acompanhando; a próxima volta vê a situação e decide */
    await pausa(1200);
    const depois = await situacao(id);
    if (depois !== SIT_ATENDIDO) { e.proxima = agora() + ESPERA_BLING_MS; console.log(`[${LOG}] pedido ${e.numero || id}: ` + (depois == null ? 'não consegui conferir a volta pro ATENDIDO' : `⚠️ o Bling aceitou a volta pro ATENDIDO mas não aplicou (situação ${depois})`) + ' — confiro em 2 min'); return false; }
    delete m[id];
    if (e.numero_loja) o.freio.ok('sh:' + String(e.numero_loja).trim());   /* o ciclo busca a etiqueta já, sem esperar o freio */
    console.log(`[${LOG}] pedido ${e.numero || id} (Shopee ${e.numero_loja || '?'}) → ATENDIDO: ${motivo}`);
    return true;
  }

  /* (2) de 12 em 12 min: a Shopee já libera a etiqueta? */
  async function perguntar(exigir) {
    const r = { perguntados: 0, devolvidos: 0, segurando: 0, semResposta: 0 };
    const resolvidos = new Set();   /* Codex #1323 (P2): quem voltou pro ATENDIDO nesta passada não é levado de novo no mesmo ciclo */
    if (!ligado()) return Object.assign(r, { desligado: true });
    const m = lerLista(o.cacheDir); const tocados = new Set();
    const t = agora();
    /* o registro de quem não está mais sendo acompanhado (desfeito pelo Bling e a Shopee liberou depois) não fica pra sempre */
    for (const id of Object.keys(m)) if (!m[id] || (m[id].estado !== 'aguardando' && t - (Date.parse(m[id].levado_em || m[id].desde) || 0) > 2 * MAX_HORAS * 3600000)) { delete m[id]; tocados.add(id); }
    const fila = Object.keys(m).filter(id => m[id] && m[id].estado === 'aguardando' && !(Number(m[id].proxima) > t))
      .sort((a, b) => (Number(m[a].proxima) || 0) - (Number(m[b].proxima) || 0));
    try { for (const id of fila.slice(0, LOTE)) {   /* try/finally: o devolvido antes de a execução ser substituída fica gravado */
      const e = m[id];
      if (t - (Date.parse(e.desde) || t) > MAX_HORAS * 3600000) { tocados.add(id); if (await devolver(m, id, 'passou de ' + MAX_HORAS + ' h acompanhando — volta pro checkout', exigir)) { r.devolvidos++; resolvidos.add(String(id)); } continue; }
      if (!e.numero_loja) { tocados.add(id); if (await devolver(m, id, 'sem o número do pedido na Shopee pra perguntar', exigir)) { r.devolvidos++; resolvidos.add(String(id)); } continue; }
      r.perguntados++;
      let resp = null;
      try { resp = await o.consultar(e.numero_loja); } catch (er) { resp = null; }
      let veredito = null;   /* 'segura' | 'liberou' | 'outra' | null (não sei) */
      let det = '';
      if (resp && resp.ok) {
        let buf = null, leu = false;
        try { buf = await resp.buffer(); leu = true; } catch (er) {}
        if (leu) { veredito = (buf && buf.length > 300) ? 'liberou' : 'outra'; det = 'resposta sem etiqueta'; }
      } else if (resp) {
        let txt = '', leu = false;
        try { txt = await resp.text(); leu = true; } catch (er) {}
        if (leu) { veredito = shopeeSegura(resp.status, txt) ? 'segura' : 'outra'; det = 'HTTP ' + resp.status; }
      }
      tocados.add(id);
      if (veredito == null) { r.semResposta++; e.proxima = t + SHOPEE_SEGURA_MS; continue; }
      if (veredito === 'segura') { r.segurando++; e.proxima = t + SHOPEE_SEGURA_MS; e.perguntado_em = new Date(t).toISOString(); continue; }
      const motivo = veredito === 'liberou' ? 'a Shopee liberou a etiqueta' : 'a Shopee respondeu outra coisa (' + det + ') — o checkout mostra o motivo';
      if (await devolver(m, id, motivo, exigir)) { r.devolvidos++; resolvidos.add(String(id)); }
    } } finally { gravar(m, tocados); }
    return Object.defineProperty(r, 'resolvidos', { value: resolvidos, enumerable: false });
  }

  /* o passo do ciclo: perguntar primeiro (devolve quem liberou), depois levar os novos */
  async function rodar(man, atendidos, exigir) {
    if (!ligado()) return { desligado: true };
    const p = await perguntar(exigir);
    const l = await levar(man, atendidos, exigir, p.resolvidos);
    if (p.perguntados || l.levados || l.desfeitos || l.naoAplicados || l.parados) console.log(`[${LOG}] Shopee segurando a etiqueta: ${l.levados} levado(s) pro AGUARDANDO, ${p.devolvidos} devolvido(s) pro ATENDIDO, ${p.segurando} ainda segurando` + (l.desfeitos ? `, ${l.desfeitos} desfeito(s) pelo Bling` : '') + (l.parados ? `, ${l.parados} parado(s) no ATENDIDO (desfeito ${MAX_LEVAR_DIA}x hoje)` : ''));
    return Object.assign({}, p, l);
  }

  return { rodar, levar, perguntar, lista: () => lerLista(o.cacheDir) };
}

module.exports = { criar, lerLista, paraOAviso, ARQUIVO, MAX_HORAS, MAX_LEVAR_DIA };
