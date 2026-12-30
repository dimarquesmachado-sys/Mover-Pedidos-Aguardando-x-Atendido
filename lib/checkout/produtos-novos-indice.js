'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   O PRODUTO NOVO DO BLING ENTRA SOZINHO NA BUSCA POR NOME (29/12/2026)

   O dono: "Eu to adicionando uns produtos no Bling, tem como forçar pra integrar no WMS, pra já aparecer agora pros estoquistas? Qto
   tempo leva se for esperar o sistema refletir?" Pelo SKU ou pelo EAN a busca já ia ao Bling na hora. Pelo NOME, só o índice do catálogo
   — e nele o produto novo só entrava quando alguém o procurava pelo código, ou quando o admin refazia o catálogo inteiro à mão (uma
   leitura por produto). Esperar não adiantava.

   De 10 em 10 minutos (lib/checkout/agendador, as três empresas): a 1ª página do Bling (os últimos cadastrados) e os produtos alterados
   desde a véspera da última leitura inteira. O que ainda não está no índice tem o detalhe lido e entra pela mesma porta da busca
   (`salvarNoIndiceEan`: nome, EAN, foto e a marca de kit). Nada de novo = 2 chamadas.
     · até MAX_DETALHES produtos por passada e MAX_PAGINAS páginas dos alterados: o resto fica pra seguinte, de onde parou;
     · página que não veio (ou veio sem a lista) não é "acabou": a passada para e a próxima lê de novo;
     · o detalhe que não veio é pedido de novo; na 3ª vez seguida o produto sai da fila, pra não prender os outros, e fica anotado no
       arquivo: é pedido uma vez por dia, mesmo que a lista não o traga mais, até MAX_DIAS (aí foi apagado do Bling);
     · índice vazio (o catálogo nunca foi indexado, ou o arquivo não leu): não faz nada — gravar ali deixaria a busca com um produto só;
     · os alterados vêm com os EXCLUÍDOS e inativos junto (criterio=5): não entram no índice, e o excluído que tem peça no galpão é conferido (lib/checkout/cadastro-excluido, 30/12);
     · produto que já está no índice não é tocado (a foto nova é da madrugada — lib/checkout/fotos-catalogo), a não ser que o CÓDIGO dele tenha mudado no Bling.

   30/12 — O CÓDIGO TROCADO NO BLING (o dono: "e o sku no BLing tb tava errado , ajustei tb"): o produto do índice que vem na lista com outro código é lido de novo, e a contagem
   do galpão passa pro código novo (lib/galpao-sku-trocado), com a mesma lista — nenhuma chamada a mais. Na 1ª passada desta regra a leitura volta INICIO_DIAS, pra pegar os
   trocados de antes dela.

   registrar(empresa, { blingGet, lerIndiceEan, salvarNoIndiceEan, produtoDetalhe, CACHE_DIR, esquecerDetalhe?, dorme?, agora?, pausaMs? })
   tocar(empresa, { max? }) → `max`: até quantos detalhes esta passada lê (o aviso do Bling divide o teto dele — lib/checkout/aviso-bling); `lidos`: quantos leu
                  → { ok, novos, lidos, faltam } | { ok: false, erro } | null (empresa sem registro, ou uma passada já rodando)
   estado(empresa) → { rodando, em, novos_total, ultimo: { em, novos: [sku] } | null, erro, trocas?: { em, trocados, pendentes } } — vai no /indexar-status
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const ARQUIVO = '_produtos-novos.json';
const POR_PAGINA = 100, MAX_PAGINAS = 5, MAX_DETALHES = 40, MAX_DIAS = 10, DIA_MS = 86400000, INICIO_DIAS = 7, REGRA = 2;   /* (REGRA: aumente pra reler os INICIO_DIAS uma vez depois do deploy) */
const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });   /* (o Bling filtra na hora dele) */
const chave = (s) => String(s == null ? '' : s).trim().toUpperCase();
const pecas = new Map();   /* empresa → { o, rodando, falhas, em, total, ultimo, erro } */

function registrar(empresa, o) {
  for (const n of ['blingGet', 'lerIndiceEan', 'salvarNoIndiceEan', 'produtoDetalhe', 'CACHE_DIR']) if (!o || o[n] == null) throw new Error('lib/checkout/produtos-novos-indice: falta ' + n);
  pecas.set(empresa, { empresa, o, rodando: false, falhas: null, em: null, total: 0, ultimo: null, erro: null });
}

/* onde a leitura dos alterados parou: { desde: 'AAAA-MM-DD', pagina, comecou, falhas: { id: { vezes, em } }, presas: { id: sku } } — sem arquivo (ou ilegível): os últimos INICIO_DIAS */
const mapaDe = (m) => (m && typeof m === 'object' && !Array.isArray(m) ? m : {});
function lerPonto(dir, t) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(dir, ARQUIVO), 'utf8'));
    if (d && d.regra !== REGRA) return { regra: REGRA, desde: diaSP(t - INICIO_DIAS * DIA_MS), pagina: 1, comecou: new Date(t).toISOString(), falhas: mapaDe(d.falhas), presas: mapaDe(d.presas) };
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d.desde) && Number.isInteger(d.pagina) && d.pagina >= 1) return { regra: REGRA, desde: d.desde, pagina: d.pagina, comecou: Date.parse(d.comecou) > 0 ? d.comecou : new Date(t).toISOString(), falhas: mapaDe(d.falhas), presas: mapaDe(d.presas) };
  } catch (e) { /* começa de novo */ }
  return { regra: REGRA, desde: diaSP(t - INICIO_DIAS * DIA_MS), pagina: 1, comecou: new Date(t).toISOString(), falhas: {}, presas: {} };
}
function gravarPonto(dir, p) {
  const f = path.join(dir, ARQUIVO), tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(p)); fs.renameSync(tmp, f);
}

async function pagina(o, filtro, n) {
  const r = await o.blingGet('/produtos?pagina=' + n + '&limite=' + POR_PAGINA + filtro);
  if (!r || !r.ok) throw new Error('o Bling não respondeu a lista de produtos (HTTP ' + ((r && r.status) || '?') + ')');
  if (!r.data || !Array.isArray(r.data.data)) throw new Error('o Bling respondeu sem a lista de produtos');
  return r.data.data;
}

async function passada(p, max) {
  const o = p.o, agora = o.agora || Date.now, dorme = o.dorme || ((ms) => new Promise((ok) => setTimeout(ok, ms))), pausa = Number(o.pausaMs) >= 0 ? Number(o.pausaMs) : 700;
  const idx = o.lerIndiceEan() || {}, ids = new Map(), skus = new Set(), novos = [], postos = [];   /* (ids: o produto → os códigos que o índice tem dele) */
  const temNoIndice = (id, sku) => { const s = ids.get(id) || new Set(); if (sku) s.add(chave(sku)); ids.set(id, s); };
  for (const k of Object.keys(idx)) { const it = idx[k]; if (it && it.id != null) temNoIndice(String(it.id), it.sku); if (it && it.sku) skus.add(chave(it.sku)); }
  if (!ids.size && !skus.size) return { ok: false, erro: 'o índice do catálogo está vazio (ou não leu): use o 🔄 Indexar catálogo', novos };
  const pt = lerPonto(o.CACHE_DIR, agora());
  if (!p.falhas) p.falhas = new Map(Object.entries(pt.falhas));   /* (a memória é a mesma do arquivo, e vale entre as passadas que não gravaram) */
  const guardar = () => gravarPonto(o.CACHE_DIR, Object.assign(pt, { falhas: Object.fromEntries([...p.falhas].filter(([, f]) => f.vezes >= 3)) }));
  let gastos = 0; const TETO = Number.isInteger(max) ? Math.max(0, Math.min(MAX_DETALHES, max)) : MAX_DETALHES;
  const ler = async (id) => { if (gastos++) await dorme(pausa); const d = await o.produtoDetalhe(id); return d && d.id ? d : null; };
  /* (Codex #2514) a variação cujo nome é só o atributo ("GRÃO:g100") leva o do pai na frente — a regra da indexação completa (ciclo-empresa).
     O pai que não veio conta como o detalhe que não veio; na última tentativa entra com o nome que tem (`semPai`) */
  const detalhe = async (id, semPai) => {
    const d = await ler(id), v = d && d.variacao && d.variacao.produtoPai, paiId = d && ((v && (v.id || v.idProduto || (typeof v === 'number' ? v : null))) || d.idProdutoPai);
    if (!paiId) return d;
    const pai = await ler(paiId), np = String((pai && pai.nome) || '').trim(), nome = String(d.nome || '');
    if (!np) return semPai ? d : null;
    return nome.toLowerCase().startsWith(np.toLowerCase().slice(0, 20)) ? d : Object.assign({}, d, { nome: (np + ' ' + nome).trim() });
  };
  const poe = (det, sku) => { o.salvarNoIndiceEan(det); ids.set(String(det.id), new Set([chave(det.codigo || sku)])); postos.push({ id: String(det.id), sku: chave(det.codigo || sku) }); skus.add(chave(sku)); novos.push(String(det.codigo || sku)); };
  /* os anotados: uma vez por dia, a lista trazendo ou não */
  async function anotados() {
    for (const [id, f] of [...p.falhas]) {
      if (f.vezes < 3 || agora() - f.em < DIA_MS) continue;
      if ((f.sku ? ids.has(id) && ids.get(id).has(f.sku) : ids.has(id)) || f.vezes >= 3 + MAX_DIAS) { p.falhas.delete(id); continue; }
      if (gastos >= TETO) return;
      if (o.esquecerDetalhe) o.esquecerDetalhe(id);
      const det = await detalhe(id, true);
      if (!det) p.falhas.set(id, Object.assign({}, f, { vezes: f.vezes + 1, em: agora() }));
      else if (!chave(det.codigo) || (det.situacao && det.situacao !== 'A')) p.falhas.delete(id);
      else poe(det, det.codigo);
    }
  }
  /* a contagem do galpão com os códigos desta página. A troca que não pôde ser feita (o motivo sai no status) fica anotada em `presas` e é tentada em toda passada, a lista trazendo o
     produto ou não (Codex #2539: consertado o motivo dias depois, a contagem ficava no código velho pra sempre); a lista que traz o produto diz o código de agora */
  const trocas = { trocados: [], pendentes: [] }, vistos = new Set();
  const contagem = (lista) => {
    if (p.empresa) require('./cadastro-excluido').daLista(p.empresa, lista);   /* (30/12: o excluído que ainda tem peça no galpão — a mesma lista, nenhuma chamada a mais) */
    const r = require('../galpao-sku-trocado').acompanhar({ CACHE_DIR: o.CACHE_DIR, produtos: lista, agora });
    if (!r.ok) throw new Error(r.erro);
    for (const x of lista) if (x && x.id) { delete pt.presas[String(x.id)]; vistos.add(String(x.id)); }
    for (const x of r.pendentes) pt.presas[x.id] = x.para;
    trocas.trocados.push(...r.trocados); trocas.pendentes.push(...r.pendentes.filter((x) => !trocas.pendentes.some((y) => y.de === x.de)));
  };
  /* → false: sobrou produto desta página pra próxima passada */
  async function entrar(lista) {
    for (const it of lista) {
      if (!it || !it.id || !chave(it.codigo) || (it.situacao && it.situacao !== 'A')) continue;   /* sem código não se bipa nem se lança; inativo e excluído, não */
      const id = String(it.id);
      const trocou = ids.has(id) && !ids.get(id).has(chave(it.codigo));
      if (!trocou && (ids.has(id) || skus.has(chave(it.codigo)))) continue;
      const f = p.falhas.get(id);
      if (f && f.vezes >= 3) continue;   /* (anotado: quem pede é o anotados) */
      if (gastos >= TETO) return false;
      if (trocou && o.esquecerDetalhe) o.esquecerDetalhe(it.id);   /* (o guardado tem o código velho) */
      const det = await detalhe(id, !!f && f.vezes >= 2);
      if (!det) {
        const vezes = (f ? f.vezes : 0) + 1;
        p.falhas.set(id, Object.assign({ vezes, em: agora() }, trocou ? { sku: chave(it.codigo) } : {}));   /* (Codex #2539: o trocado já está no índice, com o código velho — só sai da fila com o novo) */
        if (vezes < 3) return false;
        continue;
      }
      poe(det, it.codigo);
    }
    return true;
  }

  try {
    if (p.falhas.size) await anotados();
    const ultimos = await pagina(o, '', 1); contagem(ultimos);
    const inteira = await entrar(ultimos);
    if (pt.pagina === 1) pt.comecou = new Date(agora()).toISOString();
    let faltam = !inteira;
    for (let i = 0; i < MAX_PAGINAS && !faltam; i++) {
      await dorme(pausa);
      const lista = await pagina(o, '&criterio=5&dataAlteracaoInicial=' + encodeURIComponent(pt.desde + ' 00:00:00'), pt.pagina);
      contagem(lista);
      if (!(await entrar(lista))) { faltam = true; break; }
      if (lista.length < POR_PAGINA) { pt.desde = diaSP(Date.parse(pt.comecou) - DIA_MS); pt.pagina = 1; break; }
      pt.pagina++;
    }
    { const sobrou = Object.keys(pt.presas).filter((id) => !vistos.has(id)).map((id) => ({ id, codigo: pt.presas[id] })); if (sobrou.length) contagem(sobrou); }
    /* a gravação do índice que falha é calada (disco cheio): confere no arquivo antes de andar — senão o produto ficava pra trás */
    if (postos.length) {
      const la = new Set(Object.values(o.lerIndiceEan() || {}).map((x) => String((x && x.id) || '') + '|' + chave(x && x.sku)));   /* (Codex #2539: com o código — o id do trocado já estava lá) */
      if (postos.some((x) => !la.has(x.id + '|' + x.sku))) { novos.length = 0; throw new Error('não consegui gravar o índice do catálogo'); }
      for (const x of postos) p.falhas.delete(x.id);   /* (Codex #2514: o anotado só sai da fila com a gravação conferida) */
    }
    guardar();
    return { ok: true, novos, lidos: gastos, faltam: faltam || pt.pagina > 1, ...(trocas.trocados.length || trocas.pendentes.length ? { trocas } : {}) };
  } catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 160), novos, lidos: gastos, ...(trocas.trocados.length || trocas.pendentes.length ? { trocas } : {}) }; }
}

async function tocar(empresa, op) {
  const p = pecas.get(empresa);
  if (!p || p.rodando) return null;
  p.rodando = true;
  try {
    const r = await passada(p, op && op.max), em = new Date((p.o.agora || Date.now)()).toISOString();
    p.em = em; p.erro = r.ok ? null : r.erro; p.total += r.novos.length;
    if (r.novos.length) { p.ultimo = { em, novos: r.novos.slice(0, 20) }; console.log('[' + empresa + ' produtos novos] ' + r.novos.length + ' na busca por nome: ' + r.novos.slice(0, 10).join(', ')); }
    if (r.trocas) {
      const ditos = new Set(((p.trocas && p.trocas.pendentes) || []).map((x) => x.de + '|' + x.para + '|' + x.motivo));
      p.trocas = Object.assign({ em }, r.trocas);
      for (const x of r.trocas.trocados) console.log('[' + empresa + ' SKU trocado no Bling] a contagem do galpão passou de ' + x.de + ' pra ' + x.para);
      for (const x of r.trocas.pendentes) if (!ditos.has(x.de + '|' + x.para + '|' + x.motivo)) console.warn('[' + empresa + ' SKU trocado no Bling] ' + x.de + ' → ' + x.para + ' não passou: ' + x.motivo);
    }
    if (!r.ok) console.warn('[' + empresa + ' produtos novos] ' + r.erro + ' — tento de novo na próxima');
    return r;
  } finally { p.rodando = false; }
}
function estado(empresa) { const p = pecas.get(empresa); return p ? Object.assign({ rodando: p.rodando, em: p.em, novos_total: p.total, ultimo: p.ultimo, erro: p.erro }, p.trocas ? { trocas: p.trocas } : {}) : null; }

module.exports = { registrar, tocar, estado, ARQUIVO, MAX_DETALHES, MAX_PAGINAS };
