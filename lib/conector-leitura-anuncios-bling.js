'use strict';
/* 28/12/2026 — A CONSULTA `anuncios_no_bling` DO CONECTOR DE LEITURA. O dono, na Esteira: "se a gente colocar clássico ou premium aqui dentro da grade … deveria refletir lá dentro do
   nova experiência de anúncio … precisava … esse caminho aí ser automático", e as fotos também ("um por um … sincronizar informações do anúncio").
   A API do Bling tem os anúncios (GET/PUT /anuncios, com preço, imagens e modalidade), mas a documentação não mostra o preço na leitura, não diz se o PUT parcial apaga o resto, e o
   aplicativo pode não ter a permissão. Antes de gravar qualquer coisa, isto LÊ e mostra a resposta como ela vem. Só GET. Vai ao Bling: no máximo MAX_CHAMADAS por acesso, pela vez do porteiro.
     ficha(propEmpresa) → { name, description, inputSchema }
     consultar({ id, sku, acessos?, lojasML? }) → { ok, sku, acessos: [{ acesso, passos, produto, anuncios }] } | { ok: false, erro } */
const NOME = 'anuncios_no_bling', MAX_ANUNCIOS = 4, MAX_LOJAS = 3, TIPO = 'MercadoLivre';
const ficha = (emp) => ({ name: NOME, description: 'Os anúncios do Mercado Livre de um SKU como o Bling guarda (a área "Nova experiência de anúncios" do produto): o que a API do Bling responde na lista e em cada anúncio, por cada acesso que a empresa tem no Bling, e se falta permissão. Serve pra preparar a gravação de preço e fotos pela Esteira. Só leitura, mas vai ao Bling (poucas consultas): use com um SKU por vez.',
  inputSchema: { type: 'object', properties: { empresa: emp, sku: { type: 'string', description: 'o SKU do produto no Bling, inteiro' } }, required: ['empresa', 'sku'] } });

/* os acessos ao Bling que a empresa já tem: o dos pedidos (sem renovar daqui: quem renova é a rotina dele) e o das imagens, que grava produto */
function acessosDe(id) {
  const l = [], PASTAS = { girassol: 'girassol-drive-imagens', good: 'good-drive-imagens', ambtotal: 'amb-drive-imagens' };
  if (!Object.prototype.hasOwnProperty.call(PASTAS, id)) return l;
  l.push({ acesso: 'pedidos', pedir: () => { const T = require('../' + id + '/tokenManager'); return require('./drive-imagens-bling').criar({ tokens: { garantirToken: T.garantirToken, lerTokens: () => ({}), renovarToken: async () => { throw new Error('acesso vencido'); } }, conta: id, rotulo: NOME }).blingReq; } });
  l.push({ acesso: 'imagens', pedir: () => require('../' + PASTAS[id]).bling.blingReq });
  return l;
}
const lojasDe = (id) => { try { return require('../' + id + '/blingApi').ME_LOJA_IDS || []; } catch { return []; } };
/* o texto comprido do anúncio não interessa aqui: diz o tamanho. O resto vai como veio */
const curto = (v) => (typeof v === 'string' && v.length > 160 ? v.slice(0, 60) + '… (' + v.length + ' letras)' : Array.isArray(v) ? v.map(curto) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, curto(x)])) : v);

async function porAcesso(a, sku, lojas) {
  const r = { acesso: a.acesso, passos: [], produto: null, anuncios: [] };
  let req; try { req = a.pedir(); } catch (e) { r.passos.push({ o_que: 'abrir o acesso', erro: String(e.message).slice(0, 200) }); return r; }
  const le = async (oQue, caminho) => { try { const d = await req('GET', caminho); r.passos.push({ o_que: oQue, ok: true }); return d; } catch (e) { r.passos.push({ o_que: oQue, erro: String((e && e.message) || e).slice(0, 300) }); return null; } };
  const p = await le('o produto', '/produtos?codigo=' + encodeURIComponent(sku) + '&limite=10&pagina=1'); if (!p) return r;
  /* a escolha do SKU exato é a mesma das imagens: a variação que o Bling lista sem código é conferida pelo detalhe (Codex #2390); detalhe que não leu não vira "não existe" */
  let x; try { x = await require('./drive-imagens-sku').escolherExato(sku, p.data, async (id) => { const d = await req('GET', '/produtos/' + id); return (d && d.data) || null; }); }
  catch (e) { r.passos.push({ o_que: 'o detalhe do produto', erro: String((e && e.message) || e).slice(0, 300) }); return r; }
  if (!x.encontrado) { r.passos.push({ o_que: 'o produto', erro: 'nenhum produto com este código' }); return r; }
  r.produto = { id: x.id, codigo: x.codigo };
  for (const loja of lojas.slice(0, MAX_LOJAS)) {
    const q = 'tipoIntegracao=' + TIPO + '&idLoja=' + loja, l = await le('os anúncios na loja ' + loja, '/anuncios?' + q + '&idProduto=' + x.id + '&pagina=1&limite=100'); if (!l) continue;
    const dados = Array.isArray(l.data) ? l.data : l.data ? [l.data] : [];
    if (!dados.length) r.passos.push({ o_que: 'os anúncios na loja ' + loja, ok: true, vazio: true });
    for (const an of dados.slice(0, MAX_ANUNCIOS)) r.anuncios.push({ loja, na_lista: curto(an), inteiro: an && an.id != null ? curto(await le('o anúncio ' + an.id, '/anuncios/' + encodeURIComponent(an.id) + '?' + q)) : null });
    if (dados.length > MAX_ANUNCIOS) r.passos.push({ o_que: 'os anúncios na loja ' + loja, ok: true, li_so: MAX_ANUNCIOS, de: dados.length });
  }
  return r;
}
async function consultar({ id, sku, acessos, lojasML }) {
  const s = String(sku == null ? '' : sku).trim(); if (!s || s.length > 60 || /[\u0000-\u001f]/.test(s)) return { ok: false, empresa: id, erro: 'diga o `sku` do produto, inteiro' };
  const l = acessos || acessosDe(id), lojas = lojasML || lojasDe(id);
  if (!l.length) return { ok: false, empresa: id, erro: 'esta empresa ainda não tem acesso ao Bling por aqui' };
  if (!lojas.length) return { ok: false, empresa: id, erro: 'falta o id da loja do Mercado Livre desta empresa no Render' };
  const saida = []; for (const a of l) saida.push(await porAcesso(a, s, lojas));
  return { ok: true, empresa: id, sku: s, acessos: saida, leia: '`erro` com 403 é falta de permissão do aplicativo no Bling (escopo de anúncios), não "sem anúncio". `na_lista` e `inteiro` são a resposta do Bling como veio; só texto comprido foi cortado.' };
}
module.exports = { NOME, ficha, consultar, acessosDe, MAX_ANUNCIOS };
