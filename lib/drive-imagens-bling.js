'use strict';
/* lib/drive-imagens-bling.js — o produto no Bling pra tela de Imagens: achar pelo SKU, ler e trocar as fotos (o código único: a empresa é parâmetro).
   O que já se aprendeu do Bling com a AMB e a GOOD, e vale aqui: o campo é "externa" (singular); mandar lista menor não apaga as que sobram (por isso o resto vai com
   link vazio); o kit (formato E) exige a estrutura junto; e o PATCH aceito nem sempre gravou — confere lendo de volta.
   A cota do Bling é da conta: cada chamada pede a vez ao porteiro como operação (tem uma pessoa esperando na tela). */
const fetchPadrao = require('node-fetch');
const skuExato = require('./drive-imagens-sku');
const BASE = 'https://api.bling.com.br/Api/v3', TENTATIVAS = 5, PRAZO_MS = 60000;

/** @param {{ tokens: { garantirToken: () => Promise<string>, renovarToken: () => Promise<string>, lerTokens: () => any }, conta: string, rotulo: string, pausaMs?: number, buscar?: any, porteiro?: any }} o */
function criar({ tokens, conta, rotulo, pausaMs = Number(process.env.IMAGENS_BLING_PAUSA_MS || 400), buscar = fetchPadrao, porteiro }) {
  const P = porteiro || require('./fiscal/porteiro-fiscal').criarPorteiroFiscal(conta, { servico: rotulo });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  async function umaVez(url, op, token) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), PRAZO_MS);
    try { return await P.chamar(async () => { const r = await buscar(url, Object.assign({}, op, { signal: c.signal, headers: Object.assign({ Accept: 'application/json' }, op.headers, { Authorization: 'Bearer ' + token }) })), txt = await r.text(); return { ok: r.ok, status: r.status, headers: r.headers, txt }; }); }
    catch (e) { throw c.signal.aborted ? new Error('o Bling demorou demais pra responder') : e; } finally { clearTimeout(t); }
  }
  async function blingReq(method, caminho, corpo) {
    const op = corpo == null ? { method, headers: {} } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) };
    let token = await tokens.garantirToken(), renovou = false;
    for (let n = 1; ; n++) {
      const r = await umaVez(BASE + caminho, op, token);
      let d; try { d = r.txt ? JSON.parse(r.txt) : null; } catch { d = { _raw: r.txt }; }
      if (r.ok) return d;
      if (r.status === 401 && !renovou) { renovou = true; const agora = (tokens.lerTokens() || {}).access_token; token = agora && agora !== token ? agora : await tokens.renovarToken(); continue; }
      if (r.status === 429 && n < TENTATIVAS) { await espera(Math.min(pausaMs * 2.5 * 2 ** (n - 1), 16000)); continue; }
      if (r.status === 503) throw new Error('Bling fora do ar (503). Tente de novo em alguns minutos.');
      throw Object.assign(new Error(`Bling ${method} ${caminho} ${r.status}: ${JSON.stringify(d).slice(0, 300)}`), { status: r.status, corpo: d });
    }
  }
  const buscarProdutoPorId = async (id) => { const d = await blingReq('GET', '/produtos/' + id); return (d && d.data) || null; };
  const buscarProdutoPorCodigo = async (codigo) => { const d = await blingReq('GET', '/produtos?codigo=' + encodeURIComponent(codigo) + '&limite=10&pagina=1'); return skuExato.escolherExato(codigo, d && d.data, buscarProdutoPorId); };
  const imagens = (p, qual) => (((p && p.midia) || {}).imagens || {})[qual] || [];

  async function atualizarImagens(id, urls) {
    const antes = await buscarProdutoPorId(id); if (!antes) throw new Error('Produto ' + id + ' não encontrado no Bling');
    const externa = urls.map((link) => ({ link })); while (externa.length < imagens(antes, 'externas').length) externa.push({ link: '' });
    const corpo = { midia: { imagens: { externa } } }, e = antes.estrutura;
    if (antes.formato === 'E' && e) corpo.estrutura = { tipoEstoque: e.tipoEstoque || 'V', lancamentoEstoque: e.lancamentoEstoque || 'P', excluir: false,
      componentes: (e.componentes || []).map((c) => ({ componente: { id: (c.produto && c.produto.id) || (c.componente && c.componente.id) }, quantidade: c.quantidade })) };
    await espera(pausaMs); await blingReq('PATCH', '/produtos/' + id, corpo); await espera(pausaMs);
    const depois = imagens(await buscarProdutoPorId(id), 'externas').length;
    if (depois !== urls.length) throw new Error(`o Bling aceitou, mas ficou com ${depois} foto(s) em vez de ${urls.length}`);
    return { ok: true, qtdExternas: urls.length, qtdInternasMantidas: imagens(antes, 'internas').length, qtdExternasConfirmadas: depois };
  }
  return { buscarProdutoPorCodigo, buscarProdutoPorId, atualizarImagens, blingReq };
}
module.exports = { criar };
