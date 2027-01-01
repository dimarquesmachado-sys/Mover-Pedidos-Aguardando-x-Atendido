'use strict';
/* lib/drive-imagens-bling.js — o produto no Bling pra tela de Imagens: achar pelo SKU, ler e trocar as fotos (o código único: a empresa é parâmetro).
   O que já se aprendeu do Bling com a AMB e a GOOD, e vale aqui: o campo é "externa" (singular); mandar lista menor não apaga as que sobram (por isso o resto vai com
   link vazio); o kit (formato E) exige a estrutura junto; e o PATCH aceito nem sempre gravou — confere lendo de volta. (31/12) Aceito e o produto ficou
   sem NENHUMA foto: tenta pelo campo oficial da API, "imagensURL" (o caso visto é o kit de variações; se o oficial grava nele, só o Bling de verdade diz — ver `atualizarImagens`).
   A cota do Bling é da conta: cada chamada pede a vez ao porteiro como operação (tem uma pessoa esperando na tela). */
const fetchPadrao = require('node-fetch');
const skuExato = require('./drive-imagens-sku');
const BASE = 'https://api.bling.com.br/Api/v3', TENTATIVAS = 5, PRAZO_MS = 60000;

/* (31/12) O QUE O BLING RESPONDEU ao PATCH das fotos que ele aceitou e NÃO gravou — o dono, com as fotos de 7 produtos de um kit que não copiavam ("não tá conseguindo copiar as
   imagens, pq será?"): o link estava vivo e público, o Bling respondia 200 e, lido de volta, o produto seguia sem foto. O 200 dele pode vir com avisos, e a gente não lia: a tela
   só sabia dizer "ficou com 0 em vez de 1". Devolve os avisos em texto (qualquer campo da resposta com nome de aviso ou de erro); sem aviso reconhecido, a resposta como veio
   (curta), quando ela traz mais do que o id; vazio se o Bling não disse nada — nunca um palpite. A resposta do PATCH de produto não tem credencial. */
function oQueDisse(d) {
  if (!d || typeof d !== 'object') return '';
  const dentro = d.data && typeof d.data === 'object' ? d.data : null, avisos = [];
  for (const x of [d, dentro || {}]) for (const k of Object.keys(x)) {
    if (!/warn|avis|alert|erro/i.test(k)) continue;
    for (const a of [].concat(x[k])) { const t = a && typeof a === 'object' ? (a.message || a.mensagem || a.msg || a.description || a.descricao || JSON.stringify(a)) : a; if (t != null && String(t).trim()) avisos.push(String(t).trim()); }
  }
  if (avisos.length) return avisos.join('; ').slice(0, 400);
  const mais = Object.keys(d).some((k) => k !== 'data' && d[k] != null) || Object.keys(dentro || {}).some((k) => k !== 'id');
  return mais ? JSON.stringify(dentro && Object.keys(d).length === 1 ? dentro : d).slice(0, 300) : '';
}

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

  /* (31/12) O CAMPO OFICIAL, QUANDO O DE SEMPRE É ACEITO E NÃO GRAVA. O dono, com as fotos do kit de variações que não copiavam ("não tá conseguindo copiar as imagens, pq será?"):
     o Bling respondia 200 ao PATCH com "externa" (só com um aviso de estoque, que não é de foto) e os 7 produtos seguiam sem foto — o pai do kit, as variações com composição e a
     extra, sem composição. Na referência da API do Bling (developer.bling.com.br, PATCH /produtos/{idProduto}, lida em 31/12/2026) o campo de escrita é `midia.imagens.imagensURL`;
     "externa" não existe lá, e "externas" é só de leitura.
     O "externa" continua sendo o 1º: é o provado no produto simples e no kit sem variações, e é com ele que se sabe TIRAR foto (a lista menor, com o resto em branco — as 9 do
     TikTok dependem disso). O oficial entra só no caso visto: o Bling aceitou e o produto ficou sem NENHUMA foto por link — aí não há o que apagar nem o que dobrar.
     O Bling recusou o oficial (o PATCH dele deu 4xx) = a foto não entrou, com o que ele disse; ficou sem resposta (queda, 429, 5xx), ou a leitura de volta falhou (mesmo com 4xx:
     o PATCH já tinha sido aceito) = não se sabe, e o erro sobe como veio. */
  const recusou = (e) => e && e.noPatch && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;
  async function atualizarImagens(id, urls) {
    const antes = await buscarProdutoPorId(id); if (!antes) throw new Error('Produto ' + id + ' não encontrado no Bling');
    const tinha = imagens(antes, 'externas').length, externa = urls.map((link) => ({ link })); while (externa.length < tinha) externa.push({ link: '' });
    const e = antes.estrutura, junto = antes.formato === 'E' && e ? { estrutura: { tipoEstoque: e.tipoEstoque || 'V', lancamentoEstoque: e.lancamentoEstoque || 'P', excluir: false,
      componentes: (e.componentes || []).map((c) => ({ componente: { id: (c.produto && c.produto.id) || (c.componente && c.componente.id) }, quantidade: c.quantidade })) } } : {};
    const links = (p) => imagens(p, 'externas').map((x) => x && x.link).filter(Boolean), mesmas = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]), eram = links(antes);
    /* grava por UM campo e lê de volta → { resposta, depois: quantas fotos por link ficaram, ficaram: os links delas } */
    const mandar = async (campo, lista) => { await espera(pausaMs); const resposta = await blingReq('PATCH', '/produtos/' + id, Object.assign({ midia: { imagens: { [campo]: lista } } }, junto)).catch((err) => { throw Object.assign(err, { noPatch: true }); }); await espera(pausaMs); const lido = await buscarProdutoPorId(id); return { resposta, depois: imagens(lido, 'externas').length, ficaram: links(lido) }; };
    let r = await mandar('externa', externa), via = 'externa';
    if (r.depois !== urls.length && !r.depois) {
      via = 'imagensURL';
      try { r = await mandar('imagensURL', urls.map((link) => ({ link }))); }
      catch (err) { if (!recusou(err)) throw err; throw Object.assign(new Error('o Bling aceitou pelo campo de sempre e não gravou; pelo campo oficial (imagensURL) ele recusou: ' + String(err.message).slice(0, 300)), { naoGravou: true }); }
      if (r.depois === urls.length) console.log('[' + rotulo + '] fotos do produto ' + id + ': o Bling aceitou o "externa" e não gravou; entraram pelo campo oficial (imagensURL)');
    }
    /* `naoGravou`: quem chama sabe que foi CONFERIDO e a foto não está lá (não é "não consegui conferir") */
    if (r.depois !== urls.length) { const disse = oQueDisse(r.resposta); throw Object.assign(new Error(`o Bling aceitou, mas ficou com ${r.depois} foto(s) em vez de ${urls.length}` + (via === 'imagensURL' ? ', pelos dois campos de foto da API dele' : '') + (disse ? ' — o Bling respondeu: ' + disse : ' (e não disse por quê)')), { naoGravou: true }); }
    /* (01/01/2027) A CONTAGEM NÃO BASTA. Na noite de 31/12 o Bling da Girassol respondia 200 e não gravava foto nenhuma (medido com a sonda, em todo tipo de produto): no
       produto que já tinha a MESMA quantidade de fotos, a contagem batia e isto dava por gravado — o painel mostrava o ✔ sem o Bling ter trocado nada. Agora: se as fotos
       que ficaram são EXATAMENTE as de antes (os mesmos links, na mesma ordem) e não são as que foram mandadas, o Bling ignorou o pedido. Mandar de novo as mesmas fotos
       (nada a trocar) segue valendo; e o produto que não tinha foto não chega aqui com as novas faltando — isso a contagem, acima, já pegou. A comparação é pelo link como ele é: o Bling guarda o link do jeito que recebe (conferido nos produtos da Girassol). */
    if (mesmas(r.ficaram, eram) && !mesmas(eram, urls)) { const aviso = oQueDisse(r.resposta), intacto = new Error(`o Bling aceitou, mas NÃO trocou as fotos: o produto continua com a(s) mesma(s) ${eram.length} de antes` + (aviso ? ' — o Bling respondeu: ' + aviso : ' (e não disse por quê)')); intacto.naoGravou = true; throw intacto; }
    return { ok: true, via, qtdExternas: urls.length, qtdInternasMantidas: imagens(antes, 'internas').length, qtdExternasConfirmadas: r.depois };
  }
  return { buscarProdutoPorCodigo, buscarProdutoPorId, atualizarImagens, blingReq };
}
module.exports = { criar, oQueDisse };
