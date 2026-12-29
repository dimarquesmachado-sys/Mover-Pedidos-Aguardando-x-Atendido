'use strict';
/* lib/checkout/rotas-ml-anuncio-cadastro.js — a Esteira cadastra o anúncio do Mercado Livre sem planilha (29/12/2026; a regra é de lib/ml-anuncio-bling). Só admin.
     POST <prefixo>/ml-anuncio-cadastro { acao: 'criar' | 'publicar' | 'conferir' | 'apagar', … } → a resposta da peça, com `empresa`
     29/12 (3) — { acao: 'situacao', produto, loja, de? } diz o que existe AGORA deste produto no Bling e no Mercado Livre (só lê), e { acao: 'excluir', produto, loja, id?, mlb? }
       exclui o anúncio publicado nos dois lugares. O dono: "você consegue excluir esse anúncio no Mercado Livre e excluir também esse registro … no Bling" · "ele entender que
       esse clássico que ele está mostrando aqui na tela já foi excluído".
     29/12 — { acao: 'salvar', produto, sku?, nome?, dados } guarda o que a pessoa preencheu na tela, pra voltar depois (o dono: "um botão de salvar … não perder tudo que a gente já fez");
       { acao: 'esquecer', produto } apaga o que estava salvo. Não vão ao Bling nem ao Mercado Livre: só à pasta de dados da empresa (lib/ml-anuncio-memoria › PREENCHIDOS).
       Quem lê de volta é o GET <prefixo>/ml-anuncio-novo?produto=… (`guardado`). O SKU e o nome vão junto pra categoria escolhida servir de sugestão pro produto parecido
       (lib/ml-anuncio-sugestao): o dono — "kit 10 ganchos. Depois a gente vai cadastrar um kit 15 ganchos … já vir sugerida a categoria".
   Os anúncios só abrem pelo acesso dos pedidos: o das imagens não tem essa permissão no Bling (lido em 28/12 com a consulta anuncios_no_bling).
   29/12 — o que foi pedido em cada rascunho fica guardado na pasta de dados da empresa (lib/ml-anuncio-memoria): é contra isso que o anúncio é conferido no Mercado Livre depois
   de publicar (o Bling não mostra o tipo, o frete nem a categoria do rascunho). Sem a pasta, nada é dado por conferido. */
const API = 'https://api.mercadolibre.com/items/', ACOES = { criar: 'criar', publicar: 'publicar', conferir: 'publicar', apagar: 'apagar', situacao: 'situacao', excluir: 'excluir' }, SO_LE = ['conferir', 'situacao'];
const acessoPadrao = (id) => { const a = require('../conector-leitura-anuncios-bling').acessosDe(id).find((x) => x.acesso === 'pedidos'), b = a && a.pedir(); if (!b) return null; return { blingReq: b, buscarProdutoPorId: async (i) => { const d = await b('GET', '/produtos/' + i); return (d && d.data) || null; } }; };
const lojasPadrao = (id) => { try { return require('../../' + id + '/blingApi').ME_LOJA_IDS || []; } catch (e) { return []; } };
/* salva (ou esquece) o que a pessoa preencheu pra um produto → { ok, quando } | { ok: false, erro }. Falhou, é dito: a tela não pode mostrar "salvo" sem ter salvado */
const MAX_PREENCHIDO = 60000;
function preenchido(pasta, b) {
  if (!pasta) return { ok: false, erro: 'esta empresa está sem a pasta de dados: não deu pra salvar' };
  const produto = String(b.produto == null ? '' : b.produto).trim(); if (!/^\d{1,20}$/.test(produto)) return { ok: false, erro: 'o id do produto está errado' };
  try {
    const M = require('../ml-anuncio-memoria'), cofre = M.criar(pasta, M.PREENCHIDOS);
    if (b.acao === 'esquecer') { cofre.tirar(produto); return { ok: true, esquecido: true }; }
    const d = b.dados; if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, erro: 'não veio o que salvar' };
    if (JSON.stringify(d).length > MAX_PREENCHIDO) return { ok: false, erro: 'o que foi preenchido passou do tamanho que dá pra salvar' };
    const quando = new Date().toISOString(), curto = (v, n) => String(v == null ? '' : v).trim().slice(0, n); cofre.salvar({ id: produto, quando, sku: curto(b.sku, 80), nome: curto(b.nome, 200), dados: d }); return { ok: true, quando };
  } catch (e) { console.error('[ml-anuncio] não ' + (b.acao === 'esquecer' ? 'apaguei' : 'salvei') + ' o preenchido do produto ' + produto + ': ' + String((e && e.message) || e).slice(0, 160)); return { ok: false, erro: b.acao === 'esquecer' ? 'não consegui apagar o que estava salvo' : 'não consegui salvar no servidor' }; }
}
function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-ml-anuncio-cadastro: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao } = o, ROTA = PREFIXO + '/ml-anuncio-cadastro';
  return async function rota(req, res, p, method, urlObj) {
    if (p !== ROTA) return false;
    const D = o.deps() || {}, k = lerChaveAdmin(req, urlObj), s = validarSessao(req.headers && req.headers.cookie), daChave = !!process.env.ADMIN_KEY && k === process.env.ADMIN_KEY;
    if (!(daChave || (s && typeof D.ehAdmin === 'function' && D.ehAdmin(s)))) { json(res, 404, { error: 'not found' }); return true; }
    const sai = (st, x) => { json(res, st, Object.assign({ empresa: EMPRESA }, x)); return true; };
    if (method !== 'POST') return sai(405, { ok: false, erro: 'só POST' });
    const csrf = daChave ? null : require('../http/acao-segura').recusaCsrf(req, method); if (csrf) return sai(403, { ok: false, erro: csrf });
    let b = null; try { b = await D.readBody(req); if (typeof b === 'string') b = JSON.parse(b || '{}'); } catch (e) { b = null; }
    if (b && (b.acao === 'salvar' || b.acao === 'esquecer')) return sai(200, preenchido(D.CACHE_DIR, b));
    const faz = b && Object.prototype.hasOwnProperty.call(ACOES, b.acao) ? ACOES[b.acao] : null; if (!faz) return sai(400, { ok: false, erro: 'mande a acao: criar, publicar, conferir, apagar, situacao, excluir, salvar ou esquecer' });
    try {
      const id = require('./config-empresa').configCheckout(EMPRESA).id, bling = (o.bling || acessoPadrao)(id), lojas = (o.lojas || lojasPadrao)(id), busca = D.fetch || require('node-fetch');
      if (!bling) return sai(200, { ok: false, erro: 'esta empresa está sem o acesso do Bling aos anúncios' }); if (typeof D.garantirTokenML !== 'function') return sai(200, { ok: false, erro: 'esta empresa está sem o acesso ao Mercado Livre' });
      const pedir = require('../ml-promocoes-margem').perguntador({ garantirTokenML: D.garantirTokenML, fetch: busca, dorme: D.dorme, pausaMs: D.pausaMs }).pedir;
      /* escreve no anúncio (acerta o que acabou de nascer; finaliza e exclui o que vai sair): uma vez, com prazo. Quem diz se ficou é a leitura de depois; daqui só volta o que o
         Mercado Livre respondeu ({ status, dito }), pra recusa poder ser dita com o motivo dele. Nunca volta nada do pedido (a chave vai nele) */
      const muda = async (mlb, corpo) => {
        const c = new AbortController(), t = setTimeout(() => c.abort(), 20000);
        try { const r = await busca(API + mlb, { method: 'PUT', signal: c.signal, headers: { Authorization: 'Bearer ' + await D.garantirTokenML(), 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }); let dito = '';
          if (r && r.status >= 400 && typeof r.json === 'function') try { const j = await r.json(); dito = String((j && (j.message || j.error)) || '').slice(0, 160); } catch (e) { dito = ''; }
          return { status: (r && r.status) || null, dito };
        } catch (e) { return { status: null, dito: '' }; /* a leitura diz */ } finally { clearTimeout(t); }
      };
      const guarda = o.guarda ? o.guarda(id) : (D.CACHE_DIR ? require('../ml-anuncio-memoria').criar(D.CACHE_DIR) : null);
      const r = await require('../ml-anuncio-bling')[faz]({ bling, pedir, muda, lojas, guarda, pedido: Object.assign({}, b, { so_ver: b.acao === 'conferir' }), dorme: D.dorme });
      if (!SO_LE.includes(b.acao)) console.log(`[ml-anuncio ${EMPRESA}] ${b.acao} produto ${String(b.produto).slice(0, 20)}: ${r.ok ? 'ok ' + (r.mlb || r.id || (r.aguardando ? 'aguardando' : '')) : r.erro}`);
      return sai(200, r);
    } catch (e) { console.error(`[ml-anuncio ${EMPRESA}] ${e && e.message}`); return sai(200, { ok: false, erro: String((e && e.message) || e).slice(0, 200) }); }
  };
}
module.exports = { criar, preenchido, MAX_PREENCHIDO };
