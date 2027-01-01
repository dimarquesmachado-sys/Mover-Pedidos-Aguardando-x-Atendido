'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/galpao-triagem-devolucao.js — O QUE A TRIAGEM DECIDIU DA NF DE DEVOLUÇÃO (22/12/2026)

   Auditoria do Codex de 14/12, A001 ("Uma devolução entra no estoque bom antes de comprovar a chegada e a triagem") e, no
   Devoluções, A308. O 📥 Guardar só conhecia a NOTA: quem guardava é que dizia se a peça voltou com defeito — se não dissesse, a
   peça com defeito entrava em posição boa, de onde a separação tira pra vender. O dono, 22/12: "tb tem q dizer se um produto
   defeito vai ser guardado numa posição onde seja de Defeitos tb … Pra nao misturar com produto bom" e "Sistema quem dita regra
   o máximo possivel. Evita erro do estoquista".

   Quem sabe o que voltou e em que estado é o serviço de DEVOLUÇÕES (a triagem que gerou a NF guarda o id dela no Bling — o mesmo
   id que o WMS tem da nota de entrada). Esta peça pergunta a ele (POST /api/interno/triagem-da-devolucao, a chave do serviço no
   cabeçalho — lá: lib/triagem-da-devolucao.js) e devolve, pra UMA nota, a composição triada: de cada produto, quantas peças
   BOAS (✅ aprovado e, desde 31/12, 🔄 divergente — o dono: "pra produto divergente, define depósito devolução GERAL"), quantas com
   DEFEITO (⚠️ problema), quantas a triagem não sabe dizer (`indefinido`: card antigo) e quantas NÃO CHEGARAM (`sem_chegada`: a
   estornada sem retorno — tem nota, não tem peça). 31/12: o produto que veio no lugar do que a nota diz traz `trocadas` (quantas) e
   o `titulo` dele — a lista do A guardar mostra o que chegou (lib/galpao-devolucao-trocada).

   As variáveis (as MESMAS do 🧾 de onde veio a devolução — lib/galpao-origem-devolucao): DEVOLUCOES_URL e DEVOLUCOES_KEY.

   criar({ url, chave, buscar?, prazoMs?, guardaMs?, agora? }) → { triagemDe({ empresa, nota }), triagensDe({ empresa, notas }) }
     triagemDe
     → { ok: true, triada: true, itens: [{ sku, boas, defeito, indefinido, sem_chegada, trocadas?, titulo? }] }
     → { ok: true, triada: false, itens: [] }   o Devoluções respondeu e NÃO tem triagem dessa nota
     → { ok: false, sem_config: true, erro }    faltam as variáveis
     → { ok: false, erro }                      não deu pra saber (sem resposta, prazo, HTTP de erro, resposta fora do combinado)
     triagensDe (31/12 — muitas notas de uma vez, de LOTE em LOTE; não usa a resposta guardada. 01/01/2027, GW03: a resposta do lote
                 TOMA O LUGAR da guardada de cada nota — a tela que já mostra o defeito não convive com uma sugestão que ainda diz "boa")
     → { ok, triagens: { id: { triada, itens } }, erro? }   o lote que não respondeu para ali: `ok: false`, com o que já veio; a nota
                                                cuja triagem veio fora do combinado fica de fora (é "não sei", nunca "sem triagem")
     → { ok: false, sem_config: true, erro }
   "Não sei" nunca vira "sem triagem": só a resposta 200 no formato combinado vale. A chave nunca vai em erro nem em log.
   A resposta BOA fica guardada GUARDA_MS, pra quem só SUGERE (o 🧭 no caminho pergunta a cada item) — o "não sei" nunca é guardado
   (a próxima pergunta tenta de novo).
   01/01/2027 (auditoria do GPT, GW03) — QUEM VAI GRAVAR PERGUNTA NA HORA: `triagemDe({ …, fresca: true })` não lê a guardada. A prova
   dele: a peça aprovada ficou guardada, a triagem mudou pra DEFEITO, a tela já mostrava defeito e, 1,5 s depois, o 📥 Guardar ainda
   aceitou posição de venda (só recusou aos 21 s). A resposta nova toma o lugar da guardada; a que não veio não vale pela guardada
   ("não sei" não guarda nada) nem a apaga. E a resposta de uma pergunta mais VELHA que chega depois não passa por cima da mais nova.
   ═════════════════════════════════════════════════════════════════════ */

const PRAZO_MS = 8000;
const GUARDA_MS = 20 * 1000;
const MAX_ITENS = 200;
const LOTE = 50;   /* (o teto de ids da rota do Devoluções — lá: lib/origem-da-devolucao › MAX_IDS) */

function origemValida(u) {
  try { const x = new URL(String(u || '').trim()); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.origin : null; }
  catch (e) { return null; }
}
/* a quantidade que veio → inteiro ≥ 0 | null (fora do combinado) */
const qtd = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

function criar(op) {
  op = op || {};
  const base = origemValida(op.url), chave = String(op.chave == null ? '' : op.chave).trim();
  const buscar = typeof op.buscar === 'function' ? op.buscar : (typeof fetch === 'function' ? fetch : null);
  const prazoMs = Number(op.prazoMs) > 0 ? Number(op.prazoMs) : PRAZO_MS;
  const guardaMs = Number.isFinite(op.guardaMs) && op.guardaMs >= 0 ? op.guardaMs : GUARDA_MS;
  const agora = typeof op.agora === 'function' ? op.agora : (() => Date.now());
  const guardadas = new Map();   /* empresa|nota → { em, pedi, r } — só resposta boa */
  let vez = 0;   /* a ORDEM das perguntas (Codex #2701: o relógio empata no mesmo milissegundo, e a mais velha passava por cima) */

  /* a triagem de UMA nota, conferida → { triada, itens } | null (fora do combinado) */
  function conferida(triagens, nota) {
    if (!Object.prototype.hasOwnProperty.call(triagens, nota)) return { triada: false, itens: [] };
    const t = triagens[nota];
    if (!t || typeof t !== 'object' || !Array.isArray(t.itens) || t.itens.length > MAX_ITENS) return null;
    const itens = [];
    for (const x of t.itens) {
      if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
      const it = { sku: typeof x.sku === 'string' && x.sku.trim() ? x.sku.trim().slice(0, 120) : null, boas: qtd(x.boas), defeito: qtd(x.defeito), indefinido: qtd(x.indefinido), sem_chegada: qtd(x.sem_chegada) };
      const trocadas = x.trocadas === undefined ? 0 : qtd(x.trocadas);
      if (it.boas === null || it.defeito === null || it.indefinido === null || it.sem_chegada === null || trocadas === null) return null;
      if (trocadas) { it.trocadas = trocadas; if (typeof x.titulo === 'string' && x.titulo.trim()) it.titulo = x.titulo.trim().slice(0, 160); }
      itens.push(it);
    }
    return { triada: true, itens };
  }
  /* uma ida ao Devoluções → { triagens } | { erro } (o porquê, sem a chave) */
  async function perguntar(empresa, ids) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    let relogio = null, r = null, j = null;
    try {
      const pedido = buscar(base + '/api/interno/triagem-da-devolucao', Object.assign({ method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-key': chave }, body: JSON.stringify({ empresa, ids }) }, ctl ? { signal: ctl.signal } : {}));
      const prazo = new Promise((_, rej) => { relogio = setTimeout(() => { if (ctl) ctl.abort(); rej(new Error('prazo')); }, prazoMs); });
      r = await Promise.race([pedido, prazo]);
      if (!r || r.status !== 200) return { erro: r && r.status === 403 ? 'a chave DEVOLUCOES_KEY foi recusada' : 'HTTP ' + ((r && r.status) || '?') };
      j = await Promise.race([r.json(), prazo]);
    } catch (e) {
      return { erro: e && e.message === 'prazo' ? 'passou do prazo' : 'sem resposta' };
    } finally { clearTimeout(relogio); }
    if (!j || j.ok !== true || !j.triagens || typeof j.triagens !== 'object' || Array.isArray(j.triagens)) return { erro: 'resposta fora do combinado' };
    return { triagens: j.triagens };
  }
  const SEM_CONFIG = () => ({ ok: false, sem_config: true, erro: 'falta ligar este serviço ao de Devoluções (as variáveis DEVOLUCOES_URL e DEVOLUCOES_KEY)' });
  const naoSei = (porque) => ({ ok: false, erro: 'não consegui perguntar ao Devoluções o que a triagem decidiu (' + porque + ') — tente de novo' });

  /* a resposta boa de UMA nota entra na guardada — menos a de uma pergunta mais VELHA que a que já está lá (chegou depois, não vale mais) */
  function guardar(k, pedi, resp) {
    const ja = guardadas.get(k);
    if (!ja || !(ja.pedi > pedi)) guardadas.set(k, { em: agora(), pedi, r: resp });
    if (guardadas.size > 500) guardadas.delete(guardadas.keys().next().value);
  }
  async function triagemDe(o) {
    const empresa = String((o && o.empresa) || '').trim(), nota = String((o && o.nota) == null ? '' : o.nota).trim();
    if (!/^\d{1,20}$/.test(nota) || !empresa) return { ok: false, erro: 'nota inválida' };
    if (!base || !chave || !buscar) return SEM_CONFIG();
    const k = empresa + '|' + nota, g = guardadas.get(k);
    if (!(o && o.fresca === true) && g && agora() - g.em < guardaMs && agora() >= g.em) return g.r;
    const pedi = ++vez;
    const p = await perguntar(empresa, [nota]);
    if (p.erro) return naoSei(p.erro);
    const c = conferida(p.triagens, nota);
    if (!c) return naoSei('resposta fora do combinado');
    const resp = Object.assign({ ok: true }, c);
    guardar(k, pedi, resp);
    return resp;
  }
  async function triagensDe(o) {
    const empresa = String((o && o.empresa) || '').trim(), notas = [...new Set((o && Array.isArray(o.notas) ? o.notas : []).map((x) => String(x == null ? '' : x).trim()))].filter((x) => /^\d{1,20}$/.test(x));
    if (!empresa) return { ok: false, triagens: {}, erro: 'empresa inválida' };
    if (!base || !chave || !buscar) return Object.assign(SEM_CONFIG(), { triagens: {} });
    const triagens = {};
    for (let i = 0; i < notas.length; i += LOTE) {
      const lote = notas.slice(i, i + LOTE), pedi = ++vez, p = await perguntar(empresa, lote);
      if (p.erro) return Object.assign(naoSei(p.erro), { triagens });
      for (const id of lote) { const c = conferida(p.triagens, id); if (c) { triagens[id] = c; guardar(empresa + '|' + id, pedi, Object.assign({ ok: true }, c)); } }
    }
    return { ok: true, triagens };
  }
  return { triagemDe, triagensDe };
}

/* de UMA resposta boa, o que a triagem disse do produto `codigo` (sem ligar pra maiúscula) → { boas, defeito, indefinido, sem_chegada }
   | null (a triagem da nota não tem este produto) */
function doProduto(resposta, codigo) {
  const alvo = String(codigo == null ? '' : codigo).trim().toUpperCase();
  if (!alvo || !resposta || !Array.isArray(resposta.itens)) return null;
  const s = { boas: 0, defeito: 0, indefinido: 0, sem_chegada: 0 };
  let achou = false;
  for (const x of resposta.itens) {
    if (String(x.sku || '').toUpperCase() !== alvo) continue;
    achou = true;
    for (const c of Object.keys(s)) s[c] += x[c];
  }
  return achou ? s : null;
}

/* A REGRA DO 📥 GUARDAR pro item de DEVOLUÇÃO (o sistema dita — o dono, 22/12). Só confere; não guarda nada.
     tri            a resposta de triagemDe
     codigo         o produto do item da nota
     defeito        a posição bipada é área de defeito? (true/false)
     qtd            quantas peças vão entrar agora
     jaBoa, jaDefeito   quantas deste item já estão em posição boa / em área de defeito (com as pendentes)
     admin          quem guarda é admin?
   → { pode: true, aviso?, sem_config? } | { pode: false, erro, sem_triagem? }
   · sem as variáveis (o serviço não está ligado ao Devoluções): como era antes — quem guarda diz (`sem_config`: a rota avisa no log);
   · não sei: não guarda (tente de novo) — nunca "sem triagem" no escuro;
   · a nota SEM triagem (o admin lançou direto no Bling), ou a triagem que não tem este produto: a área de defeito recebe (quem
     guarda disse "com defeito", como antes); a posição boa, só o admin (a exceção tem saída pelo sistema, não na mão do estoquista);
   · triada: posição boa até as BOAS; área de defeito até as com DEFEITO; as `indefinido` (card antigo) valem pros dois lados;
     nunca mais peças do que a triagem recebeu; a ESTORNADA SEM RETORNO não tem peça pra guardar. */
function conferirGuarda(o) {
  const tri = o && o.tri, n = Number(o && o.qtd) || 0, def = !!(o && o.defeito), cod = String((o && o.codigo) || '');
  const jaBoa = Number(o && o.jaBoa) || 0, jaDef = Number(o && o.jaDefeito) || 0;
  if (!tri || (!tri.ok && !tri.sem_config)) return { pode: false, erro: String((tri && tri.erro) || 'não consegui perguntar ao Devoluções o que a triagem decidiu — tente de novo') + ' (nada foi guardado)' };
  if (!tri.ok) return { pode: true, sem_config: true };
  const p = tri.triada ? doProduto(tri, cod) : null;
  if (!p) {
    if (def) return { pode: true };
    const porque = tri.triada ? 'a triagem desta nota não tem o produto ' + cod : 'esta nota de devolução ainda não passou pela triagem';
    if (o && o.admin === true) return { pode: true, aviso: porque + ' — guardado em posição boa pelo admin' };
    return { pode: false, sem_triagem: true, erro: porque + ': sem saber se a peça voltou boa, ela não entra em posição boa. Faça a triagem no Devoluções; se voltou com defeito, guarde na área de defeito. Sem triagem, só o admin guarda em posição boa (nada foi guardado)' };
  }
  const recebidas = p.boas + p.defeito + p.indefinido;
  if (!recebidas) return { pode: false, erro: (p.sem_chegada ? cod + ' desta nota é de venda ESTORNADA SEM RETORNO: não chegou peça pra guardar' : 'a triagem não recebeu nenhuma peça de ' + cod + ' desta nota') + ' — peça pro admin remover do A guardar (nada foi guardado)' };
  if (jaBoa + jaDef + n > recebidas) return { pode: false, erro: 'a triagem recebeu ' + recebidas + ' de ' + cod + ' desta nota e ' + (jaBoa + jaDef) + ' já ' + (jaBoa + jaDef === 1 ? 'está guardada' : 'estão guardadas') + ' — não dá pra guardar mais ' + n + ' (nada foi guardado)' };
  if (!def && jaBoa + n > p.boas + p.indefinido) {
    const cabem = Math.max(0, p.boas + p.indefinido - jaBoa);
    return { pode: false, erro: (p.boas + p.indefinido === 0 ? 'a triagem registrou ' + cod + ' desta nota COM DEFEITO' : 'a triagem aprovou ' + (p.boas + p.indefinido) + ' de ' + cod + ' como ' + (p.boas + p.indefinido === 1 ? 'boa' : 'boas') + (jaBoa ? ' e ' + jaBoa + ' já ' + (jaBoa === 1 ? 'está' : 'estão') + ' em posição boa' : '')) +
      ' — ' + (cabem ? 'em posição boa só ' + (cabem === 1 ? 'cabe' : 'cabem') + ' mais ' + cabem + '; ' : '') + 'o que voltou com defeito vai pra área de defeito, não junto do produto bom (nada foi guardado)' };
  }
  if (def && jaDef + n > p.defeito + p.indefinido) {
    const cabem = Math.max(0, p.defeito + p.indefinido - jaDef);
    return { pode: false, erro: (p.defeito + p.indefinido === 0 ? 'a triagem APROVOU ' + cod + ' desta nota (sem defeito)' : 'a triagem registrou ' + (p.defeito + p.indefinido) + ' de ' + cod + ' com defeito' + (jaDef ? ' e ' + jaDef + ' já ' + (jaDef === 1 ? 'está' : 'estão') + ' na área de defeito' : '')) +
      ' — ' + (cabem ? 'na área de defeito só ' + (cabem === 1 ? 'cabe' : 'cabem') + ' mais ' + cabem + '; ' : '') + 'a peça boa vai pra posição boa (nada foi guardado)' };
  }
  return { pode: true };
}

/* 31/12 — QUANTAS AINDA CABEM, pela conta (a sugestão do 🚚 A guardar — lib/checkout/rotas-galpao-entradas › triDasLinhas). É a MESMA regra
   do conferirGuarda acima, pra quem não é admin, resolvida de uma vez em vez de tentada peça a peça (Codex #2669: a lista testava cada
   quantidade possível, a cada pedido da tela):
     · posição boa: até as BOAS + as `indefinido`, menos as que já estão em posição boa;
     · área de defeito: até as com DEFEITO + as `indefinido`, menos as que já estão lá;
     · as duas juntas nunca passam do que a triagem RECEBEU — a boa é contada primeiro, e a de defeito só leva o que sobra (a peça
       `indefinido` não vale duas vezes).
     p = doProduto(tri, código) · falta = quantas ainda faltam guardar do produto na nota
   → { boa, defeito } (o que falta e não cabe em nenhum dos dois é o que a triagem não recebeu). `scripts/teste-galpao-guardar-obedece-triagem.js`
   confere, caso a caso, que dá o mesmo que perguntar ao conferirGuarda */
function cabemAinda(p, jaBoa, jaDefeito, falta) {
  const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  if (!p) return { boa: 0, defeito: 0 };
  const jb = n(jaBoa), jd = n(jaDefeito), f = n(falta), recebidas = n(p.boas) + n(p.defeito) + n(p.indefinido);
  const boa = Math.max(0, Math.min(f, n(p.boas) + n(p.indefinido) - jb, recebidas - jb - jd));
  const defeito = Math.max(0, Math.min(f - boa, n(p.defeito) + n(p.indefinido) - jd, recebidas - jb - jd - boa));
  return { boa, defeito };
}

module.exports = { criar, doProduto, conferirGuarda, cabemAinda, PRAZO_MS, GUARDA_MS };
