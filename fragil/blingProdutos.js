'use strict';
/* Os produtos do Bling do Frágil: a peça única lib/indice-produtos-bling (28/12/2026; era o mesmo arquivo copiado em três pastas) e, abaixo, a busca por empresa.
   O autocomplete só mostra nome, foto e EAN: o detalhe não vence, e o produto enxuto fica no disco. */
const fetch = require('node-fetch');

const indice = require('../lib/indice-produtos-bling').criar({
  nome: 'fragil',
  tokens: () => require('./tokenManager'),
  arquivo: process.env.FRAGIL_INDICE_EAN_FILE || '/data/fragil/indice-ean.json',
  validadeMs: null,
  resumo: true,
});
module.exports = { carregarIndiceListagem: indice.carregarIndiceListagem, invalidarIndice: indice.invalidarIndice, buscar: indice.buscar, getCacheStatus: indice.getCacheStatus };

/* ── 29/08: busca POR EMPRESA (autocomplete) ──────────────────────────
   O índice acima vive de UMA conta Bling (a que autorizou /fragil/auth/bling), então o
   autocomplete sugeria só o catálogo dela — o dono cadastrava SKU da Girassol vendo
   produtos da GOOD. Cada empresa já tem tokenManager próprio (girassol/, good/,
   ambtotal/), usados pelos checkouts: reaproveitamos ESSES tokens em vez de criar mais
   um OAuth por empresa (mais token = mais coisa pra expirar sem ninguém ver).
   Aqui a busca é DIRETA na API, sem índice: autocomplete não precisa de cache, precisa
   de resposta certa da conta certa. */
const TM_POR_EMPRESA = {
  girassol: '../girassol/tokenManager',
  good:     '../good/tokenManager',
  ambtotal: '../ambtotal/tokenManager',
};

/* 25/12/2026 (Codex A322): a empresa nova não tem pasta — o gerenciador de token dela é o que a fábrica fiscal montou neste
   processo (a MESMA instância: outra renovaria o token por fora). Sem o fiscal montado, não há com que consultar. */
function tokensDaEmpresa(empresa) {
  const id = String(empresa || '').toLowerCase();
  if (Object.hasOwn(TM_POR_EMPRESA, id)) return require(TM_POR_EMPRESA[id]);
  if (!require('./data').EMPRESAS.includes(id)) throw new Error('empresa inválida: ' + empresa);
  const pecas = require('../lib/fiscal/montar-empresa').pecasDaEmpresa(id);
  if (!pecas || !pecas.tokenManager) throw new Error('o Bling de ' + id + ' ainda não está ligado neste serviço');
  return pecas.tokenManager;
}

async function buscarNaEmpresa(empresa, termo, limite = 20) {
  const tokens = tokensDaEmpresa(empresa);
  if (!termo || !String(termo).trim()) return { total: 0, resultados: [], empresa };
  const { garantirToken } = tokens;
  const lim = Math.min(parseInt(limite, 10) || 20, 100);
  /* Codex #271 r3: o prazo começa ANTES de pegar o token — garantirToken pode renovar no
     Bling e travar lá, e o autocomplete ficaria pendurado antes mesmo da busca sair. */
  const ctrl = new AbortController();
  const prazo = setTimeout(() => ctrl.abort(), 8000);
  let token;
  try {
    token = await Promise.race([
      garantirToken(),
      new Promise((_, rej) => ctrl.signal.addEventListener('abort', () => rej(new Error('Bling não respondeu em 8s (token)')))),
    ]);
  } catch (e) { clearTimeout(prazo); throw e; }
  /* Codex #271 r3: criterio=2 é 'contém no nome/código' e NÃO encontra por EAN — o dono
     cadastra SKU frágil bipando o código de barras. Termo só de dígitos e comprido tenta
     primeiro o GTIN, e cai na busca por texto se não achar. */
  const termoLimpo = String(termo).trim();
  const soDigitos = /^\d{8,14}$/.test(termoLimpo.replace(/\s/g, ''));
  /* 29/08 — O FILTRO ESTAVA SENDO IGNORADO: buscar "PM1" devolvia 100 produtos sem relação
     nenhuma (os primeiros da conta). Ou seja, o par criterio=2 + pesquisa= não filtra nesta
     API — provavelmente 'criterio' é situação, não texto. Duas defesas agora:
     1) filtros que a v3 aceita de fato (codigo e nome), em chamadas separadas;
     2) FILTRO LOCAL sobre o que voltar — assim, mesmo que o Bling ignore o parâmetro de
        novo, o operador nunca mais vê uma lista aleatória: ou vem o que casa, ou vem vazio. */
  const urls = soDigitos
    ? ['https://api.bling.com.br/Api/v3/produtos?pagina=1&limite=' + lim + '&gtin=' + encodeURIComponent(termoLimpo.replace(/\s/g, ''))]
    : ['https://api.bling.com.br/Api/v3/produtos?pagina=1&limite=' + lim + '&codigo=' + encodeURIComponent(termoLimpo),
       'https://api.bling.com.br/Api/v3/produtos?pagina=1&limite=' + lim + '&nome=' + encodeURIComponent(termoLimpo)];
  const url = urls[0];
  let r, d = {};
  try {
    r = await fetch(url, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, signal: ctrl.signal });
    /* acerto #271 r3: o 401 precisa PASSAR daqui pro retry com renovação logo abaixo —
       com o throw antes, o retry que escrevi seria código morto. */
    if (!r.ok && r.status !== 401) throw new Error('Bling respondeu ' + r.status + ' na busca de produtos');
    /* Codex #271 r2: o catch interno engolia o AbortError do CORPO e devolvia lista vazia —
       o timeout que acabei de pôr não chegava ao fallback. Abort sobe; JSON inválido, não. */
    if (r.ok) { try { d = await r.json(); } catch (e) { if (e && e.name === 'AbortError') throw e; d = {}; } }
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error('Bling não respondeu em 8s');
    throw e;
  } finally {
    clearTimeout(prazo);
  }
  /* acerto #271 r3: 401 no meio da busca não tentava renovar — o dono via 'tente de novo'
     e a segunda tentativa é que funcionava. Renova uma vez e refaz, dentro do mesmo prazo. */
  if (r.status === 401) {
    try {
      const { renovarToken } = tokens;
      if (typeof renovarToken === 'function') {
        const novo = await renovarToken();
        const r401 = await fetch(url, { headers: { Authorization: 'Bearer ' + novo, Accept: 'application/json' }, signal: ctrl.signal });
        if (r401.ok) { try { d = await r401.json(); } catch (e) { d = {}; } }
      }
    } catch (e) { if (e && e.name === 'AbortError') throw new Error('Bling não respondeu em 8s'); }
  }
  if (r.status === 401 && !d.data) throw new Error('Bling recusou o token da loja ' + empresa + ' (401) mesmo após renovar — reautorize o módulo dela');
  let lista = Array.isArray(d.data) ? d.data : [];
  /* nada por código: tenta por nome, no mesmo prazo */
  if (!lista.length && urls[1]) {
    try {
      const rN = await fetch(urls[1], { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, signal: ctrl.signal });
      if (rN.ok) { const dN = await rN.json(); lista = Array.isArray(dN.data) ? dN.data : []; }
    } catch (e) { if (e && e.name === 'AbortError') throw new Error('Bling não respondeu em 8s'); }
  }
  if (!lista.length && soDigitos) {
    /* EAN não achou: o número pode ser o próprio SKU. Tenta por texto no MESMO prazo. */
    try {
      const url2 = 'https://api.bling.com.br/Api/v3/produtos?pagina=1&limite=' + lim + '&criterio=2&pesquisa=' + encodeURIComponent(termoLimpo);
      const r2 = await fetch(url2, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, signal: ctrl.signal });
      if (r2.ok) { const d2 = await r2.json(); lista = Array.isArray(d2.data) ? d2.data : []; }
    } catch (e) { if (e && e.name === 'AbortError') throw new Error('Bling não respondeu em 8s'); }
  }
  const resultados = lista.map(p => ({
    id: String(p.id || ''),
    codigo: p.codigo || '',
    nome: p.nome || '',
    imagem: (p.imagemURL || (p.midia && p.midia.imagens && p.midia.imagens[0] && p.midia.imagens[0].link) || ''),
    ean: p.gtin || '',
  })).filter(p => p.codigo);   /* Codex #271 r2: a lista é de SKUs — produto sem codigo entraria e seria salvo com SKU vazio */
  /* Filtro local: a rede de segurança contra parâmetro ignorado pela API. Busca por número
     (EAN) não filtra, porque o casamento ali é do gtin, não do texto. */
  if (!soDigitos) {
    const alvo = termoLimpo.toLowerCase();
    const casam = resultados.filter(p => (p.codigo || '').toLowerCase().includes(alvo) || (p.nome || '').toLowerCase().includes(alvo));
    return { total: casam.length, resultados: casam, empresa, filtradoLocal: casam.length !== resultados.length };
  }
  return { total: resultados.length, resultados, empresa };
}

module.exports.buscarNaEmpresa = buscarNaEmpresa;
