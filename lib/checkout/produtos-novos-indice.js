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
     · só ACRESCENTA: produto que já está no índice não é tocado (a foto nova é da madrugada — lib/checkout/fotos-catalogo).

   registrar(empresa, { blingGet, lerIndiceEan, salvarNoIndiceEan, produtoDetalhe, CACHE_DIR, dorme?, agora?, pausaMs? })
   tocar(empresa) → { ok, novos, faltam } | { ok: false, erro } | null (empresa sem registro, ou uma passada já rodando)
   estado(empresa) → { rodando, em, novos_total, ultimo: { em, novos: [sku] } | null, erro } — vai no /indexar-status
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const ARQUIVO = '_produtos-novos.json';
const POR_PAGINA = 100, MAX_PAGINAS = 5, MAX_DETALHES = 40, MAX_DIAS = 10, DIA_MS = 86400000, INICIO_DIAS = 7;
const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });   /* (o Bling filtra na hora dele) */
const chave = (s) => String(s == null ? '' : s).trim().toUpperCase();
const pecas = new Map();   /* empresa → { o, rodando, falhas, em, total, ultimo, erro } */

function registrar(empresa, o) {
  for (const n of ['blingGet', 'lerIndiceEan', 'salvarNoIndiceEan', 'produtoDetalhe', 'CACHE_DIR']) if (!o || o[n] == null) throw new Error('lib/checkout/produtos-novos-indice: falta ' + n);
  pecas.set(empresa, { o, rodando: false, falhas: null, em: null, total: 0, ultimo: null, erro: null });
}

/* onde a leitura dos alterados parou: { desde: 'AAAA-MM-DD', pagina, comecou, falhas: { id: { vezes, em } } } — sem arquivo (ou ilegível): os últimos INICIO_DIAS */
function lerPonto(dir, t) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(dir, ARQUIVO), 'utf8'));
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d.desde) && Number.isInteger(d.pagina) && d.pagina >= 1) return { desde: d.desde, pagina: d.pagina, comecou: Date.parse(d.comecou) > 0 ? d.comecou : new Date(t).toISOString(), falhas: d.falhas && typeof d.falhas === 'object' ? d.falhas : {} };
  } catch (e) { /* começa de novo */ }
  return { desde: diaSP(t - INICIO_DIAS * DIA_MS), pagina: 1, comecou: new Date(t).toISOString(), falhas: {} };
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

async function passada(p) {
  const o = p.o, agora = o.agora || Date.now, dorme = o.dorme || ((ms) => new Promise((ok) => setTimeout(ok, ms))), pausa = Number(o.pausaMs) >= 0 ? Number(o.pausaMs) : 700;
  const idx = o.lerIndiceEan() || {}, ids = new Set(), skus = new Set(), novos = [], postos = [];
  for (const k of Object.keys(idx)) { const it = idx[k]; if (it && it.id != null) ids.add(String(it.id)); if (it && it.sku) skus.add(chave(it.sku)); }
  if (!ids.size && !skus.size) return { ok: false, erro: 'o índice do catálogo está vazio (ou não leu): use o 🔄 Indexar catálogo', novos };
  const pt = lerPonto(o.CACHE_DIR, agora());
  if (!p.falhas) p.falhas = new Map(Object.entries(pt.falhas));   /* (a memória é a mesma do arquivo, e vale entre as passadas que não gravaram) */
  const guardar = () => gravarPonto(o.CACHE_DIR, Object.assign(pt, { falhas: Object.fromEntries([...p.falhas].filter(([, f]) => f.vezes >= 3)) }));
  let gastos = 0;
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
  const poe = (det, sku) => { o.salvarNoIndiceEan(det); ids.add(String(det.id)); postos.push(String(det.id)); skus.add(chave(sku)); novos.push(String(det.codigo || sku)); };
  /* os anotados: uma vez por dia, a lista trazendo ou não */
  async function anotados() {
    for (const [id, f] of [...p.falhas]) {
      if (f.vezes < 3 || agora() - f.em < DIA_MS) continue;
      if (ids.has(id) || f.vezes >= 3 + MAX_DIAS) { p.falhas.delete(id); continue; }
      if (gastos >= MAX_DETALHES) return;
      const det = await detalhe(id, true);
      if (!det) p.falhas.set(id, { vezes: f.vezes + 1, em: agora() });
      else if (!chave(det.codigo) || (det.situacao && det.situacao !== 'A')) p.falhas.delete(id);
      else poe(det, det.codigo);
    }
  }
  /* → false: sobrou produto desta página pra próxima passada */
  async function entrar(lista) {
    for (const it of lista) {
      if (!it || !it.id || !chave(it.codigo) || (it.situacao && it.situacao !== 'A')) continue;   /* sem código não se bipa nem se lança; inativo e excluído, não */
      const id = String(it.id);
      if (ids.has(id) || skus.has(chave(it.codigo))) continue;
      const f = p.falhas.get(id);
      if (f && f.vezes >= 3) continue;   /* (anotado: quem pede é o anotados) */
      if (gastos >= MAX_DETALHES) return false;
      const det = await detalhe(id, !!f && f.vezes >= 2);
      if (!det) {
        const vezes = (f ? f.vezes : 0) + 1;
        p.falhas.set(id, { vezes, em: agora() });
        if (vezes < 3) return false;
        continue;
      }
      poe(det, it.codigo);
    }
    return true;
  }

  try {
    if (p.falhas.size) await anotados();
    const inteira = await entrar(await pagina(o, '', 1));
    if (pt.pagina === 1) pt.comecou = new Date(agora()).toISOString();
    let faltam = !inteira;
    for (let i = 0; i < MAX_PAGINAS && !faltam; i++) {
      await dorme(pausa);
      const lista = await pagina(o, '&dataAlteracaoInicial=' + encodeURIComponent(pt.desde + ' 00:00:00'), pt.pagina);
      if (!(await entrar(lista))) { faltam = true; break; }
      if (lista.length < POR_PAGINA) { pt.desde = diaSP(Date.parse(pt.comecou) - DIA_MS); pt.pagina = 1; break; }
      pt.pagina++;
    }
    /* a gravação do índice que falha é calada (disco cheio): confere no arquivo antes de andar — senão o produto ficava pra trás */
    if (postos.length) {
      const la = new Set(Object.values(o.lerIndiceEan() || {}).map((x) => String((x && x.id) || '')));
      if (postos.some((id) => !la.has(id))) { novos.length = 0; throw new Error('não consegui gravar o índice do catálogo'); }
      for (const id of postos) p.falhas.delete(id);   /* (Codex #2514: o anotado só sai da fila com a gravação conferida) */
    }
    guardar();
    return { ok: true, novos, faltam: faltam || pt.pagina > 1 };
  } catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 160), novos }; }
}

async function tocar(empresa) {
  const p = pecas.get(empresa);
  if (!p || p.rodando) return null;
  p.rodando = true;
  try {
    const r = await passada(p), em = new Date((p.o.agora || Date.now)()).toISOString();
    p.em = em; p.erro = r.ok ? null : r.erro; p.total += r.novos.length;
    if (r.novos.length) { p.ultimo = { em, novos: r.novos.slice(0, 20) }; console.log('[' + empresa + ' produtos novos] ' + r.novos.length + ' na busca por nome: ' + r.novos.slice(0, 10).join(', ')); }
    if (!r.ok) console.warn('[' + empresa + ' produtos novos] ' + r.erro + ' — tento de novo na próxima');
    return r;
  } finally { p.rodando = false; }
}
function estado(empresa) { const p = pecas.get(empresa); return p ? { rodando: p.rodando, em: p.em, novos_total: p.total, ultimo: p.ultimo, erro: p.erro } : null; }

module.exports = { registrar, tocar, estado, ARQUIVO, MAX_DETALHES, MAX_PAGINAS };
