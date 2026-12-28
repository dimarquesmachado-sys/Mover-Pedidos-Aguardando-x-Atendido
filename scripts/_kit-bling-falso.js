'use strict';
/* As rotas de produção da tela Criar kits (AMB, GOOD e Girassol) com a rede do Bling falsa — usado por teste-imagens-kit.js e teste-kit-fornecedor.js. */
const path = require('path');
const raiz = path.join(__dirname, '..');

const BOM = '7890000000017';
const K5G = { id: 50, codigo: 'K5G', nome: 'Kit 5 Ganchos Metálicos p/ Painel K5G', formato: 'S', situacao: 'A', preco: 19.9, unidade: 'UN', marca: 'AMB',
  gtin: '7891234567895', gtinEmbalagem: '7891234567895', pesoBruto: 0.15, pesoLiquido: 0.14, dimensoes: { altura: 3, largura: 10, profundidade: 12, unidadeMedida: 1 },
  descricaoCurta: 'São 5 ganchos de 5,5 cm. K5G. Quantidade de ganchos: 5 unidades.', categoria: { id: 9 }, linhaProduto: { id: 0 },
  tributacao: { origem: 1, ncm: '7326.90.90', cest: '', gtin: '7891234567895', grupoProduto: { id: 0 } }, estrutura: { componentes: [] },
  midia: { imagens: { externas: [{ link: 'x' }] } } };

function montar(pasta, o = {}) {
  const dir = path.join(raiz, pasta), fabrica = pasta !== 'amb-drive-imagens';   /* as que são da fábrica (lib/drive-imagens-empresa): só a ficha na pasta */
  for (const f of fabrica ? [path.join(dir, 'index.js'), ...['empresa', 'bling'].map((n) => path.join(raiz, 'lib', 'drive-imagens-' + n + '.js'))] : ['tokenManager', 'auth', 'blingProdutos', 'imagensService', 'driveApi', 'index'].map((n) => path.join(dir, n + '.js'))) delete require.cache[require.resolve(f)];
  const banco = Object.assign({ 50: K5G }, o.banco); const posts = []; let prox = 100;
  /* a aba Fornecedores: o K5G a R$ 1,27 no fornecedor 900, e o K10G (id 70) já com o dele certo */
  const forn = o.forn || [{ id: 1, produto: { id: 50 }, fornecedor: { id: 900 }, codigo: 'XPTO', precoCusto: 1.27, precoCompra: 1.1, padrao: true }, { id: 2, produto: { id: 70 }, fornecedor: { id: 900 }, codigo: 'K10G', descricao: 'K10G', garantia: 3, precoCusto: 2.54, precoCompra: 2.54, padrao: true }], gravou = []; let proxF = 500;
  const falso = (n, exp) => { const f = /^\//.test(n) ? n : path.join(dir, n + '.js'); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
  falso('auth', { DISCO: require('os').tmpdir(), validarSessao: (t) => (t === 't' ? { usuario: 'diego', perfil: 'admin' } : null), SESSAO_HORAS: 1, listarUsuarios: () => [] });
  const rede = async (url, op) => {
    const u = new URL(url); const m = (op && op.method) || 'GET';
    const resp = (st, c) => ({ ok: st < 300, status: st, headers: { get: () => null }, text: async () => JSON.stringify(c) });
    if (o.antes) { const r = o.antes(m, u, posts); if (r) return resp(r[0], r[1]); }
    if (u.pathname.includes('/produtos/fornecedores')) {
      const daLinha = u.pathname.split('/')[5]; if (m === 'GET' && daLinha) { const l = forn.find((x) => String(x.id) === daLinha); return resp(200, { data: l ? Object.assign({ garantia: 0 }, l) : null }); }
      /* a lista do Bling não traz a garantia: só a leitura da linha */
      if (m === 'GET') return resp(200, { data: forn.filter((l) => String(l.produto.id) === u.searchParams.get('idProduto') || o.fornSemFiltro).map((l) => Object.assign({}, l, { garantia: undefined })) });
      const c = JSON.parse(op.body), id = Number(u.pathname.split('/')[5]) || null; gravou.push([m, id, c]);
      if (o.fornRecusa) return resp(o.fornRecusa, { error: { type: 'VALIDATION_ERROR' } });
      if (!o.fornNaoGrava) { const nova = Object.assign({}, c, o.fornTorto); if (id) Object.assign(forn.find((l) => l.id === id), nova); else forn.push(Object.assign(nova, { id: proxF++ })); }
      if (o.fornPerdida) throw new Error('socket hang up'); return resp(id ? 200 : 201, { data: { id: id || proxF - 1 } });
    }
    if (m === 'PATCH') { const id = u.pathname.split('/').pop(), c = JSON.parse(op.body); posts.push(c); if (!o.naoGrava) Object.assign(banco[id], c, o.torto ? o.torto(c) : {}); return resp(200, { data: { id } }); }
    if (m === 'POST') {
      const c = JSON.parse(op.body); posts.push(c);
      if (o.recusa) return resp(400, { error: 'campo inválido' });
      if (!o.perdidaSemCriar) { const id = prox++; banco[id] = Object.assign({}, c, { id }, o.deforma ? o.deforma(c) : {}); if (!o.perdida) return resp(201, { data: { id } }); }
      throw new Error('socket hang up');
    }
    if (/\/produtos$/.test(u.pathname)) { const q = u.searchParams.get('codigo').toUpperCase(); return resp(200, { data: Object.values(banco).filter((p) => p.codigo.toUpperCase() === q) }); }
    return resp(200, { data: banco[u.pathname.split('/').pop()] || null });
  };
  if (fabrica) { process.env.IMAGENS_BLING_PAUSA_MS = '1'; falso(require.resolve('node-fetch'), rede); falso(path.join(raiz, 'lib', 'fiscal', 'porteiro-fiscal.js'), { criarPorteiroFiscal: () => ({ chamar: (f) => f() }) }); falso(path.join(raiz, 'estoque-girassol', 'tokenManager.js'), { lerTokens: () => ({ access_token: 'x' }), garantirToken: async () => 'x', renovarToken: async () => 'x' }); if (pasta === 'good-drive-imagens') falso('tokenManager', { lerTokens: () => ({ access_token: 'x' }), garantirAccessToken: async () => 'x', refreshTokens: async () => ({ access_token: 'x' }), getStatus: () => ({}) }); } else falso('tokenManager', { getStatus: () => ({}), fetchComRetry: rede });
  const mod = require(path.join(dir, 'index.js'));
  const pedir = async (rota, corpo, token = 't', method = 'POST') => {
    let st, txt = ''; const res = { writeHead: (c) => { st = c; }, end: (b) => { txt += b || ''; } };
    await mod.routes(async () => corpo)({ method, headers: { 'x-session-token': token } }, res, new URL('http://x/' + pasta + rota));
    let j = null; try { j = JSON.parse(txt); } catch { /* html */ } return { st, j, txt };
  };
  return { pedir, posts, banco, forn, gravou };
}
const kit = (o) => Object.assign({ vezes: 2, sku: 'K10G', nome: 'Kit 10 Ganchos K10G', preco: '39,80', peso: '0,3', altura: '6', largura: '10', profundidade: '12' }, o);

module.exports = { BOM, K5G, montar, kit };
