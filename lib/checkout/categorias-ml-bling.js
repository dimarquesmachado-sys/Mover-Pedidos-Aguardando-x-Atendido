'use strict';
/* lib/checkout/categorias-ml-bling.js — A CATEGORIA DO BLING → O CÓDIGO DELA NO MERCADO LIVRE (25/12/2026)

   O dono: "no cadastro do Bling, ANTES de exportar pra qqer marketplace, a gente sempre preenche a categoria. que já tem associação com
   uma no marketplace" (Categorias de produtos → carrinho → MLIVRE → "ID na loja"). E no mesmo dia, com a grade da Esteira: "pq o categoria
   automática traz valores. mas se eu mudo pra categoria LIXAS, não" — a Esteira pedia o vínculo ao Bling pela sessão da página, não achava,
   e a tela não dizia por quê. Aqui é a reserva dela: a mesma lista pela API oficial (GET /categorias/lojas), com o token da empresa.

   `ler(blingGet)` → { ok: true, categorias: [{ id, loja, nome, codigo }] } | { ok: false, erro }. São os vínculos de TODAS as lojas: `codigo`
   só vem preenchido quando tem a cara de código do Mercado Livre — a categoria sem código sabe-se que existe e não tem vínculo no ML.
   Página que falha = erro (lista pela metade diria "não tem vínculo" de uma categoria que tem). Só leitura. */
const LIMITE = 100, MAX_PAGINAS = 30;
const EH_ML = /^ML[A-Z]\d{1,12}$/;

async function ler(blingGet, o) {
  if (typeof blingGet !== 'function') return { ok: false, erro: 'esta empresa ainda não lê o Bling por aqui' };
  const pausa = o && o.pausa ? o.pausa : () => new Promise((r) => setTimeout(r, 400));
  const categorias = [];
  for (let pg = 1; pg <= MAX_PAGINAS; pg++) {
    if (pg > 1) await pausa();
    let r = null;
    try { r = await blingGet('/categorias/lojas?pagina=' + pg + '&limite=' + LIMITE); }
    catch (e) { return { ok: false, erro: 'o Bling não respondeu' }; }
    if (!r || !r.ok) return { ok: false, erro: 'o Bling respondeu ' + ((r && r.status) || 'com erro') + (r && r.status === 403 ? ' (o aplicativo está sem a permissão de Categorias)' : '') };
    const linhas = r.data && r.data.data;
    if (!Array.isArray(linhas)) return { ok: false, erro: 'o Bling respondeu sem a lista de categorias' };
    for (const x of linhas) {
      const id = x && x.categoriaProduto && x.categoriaProduto.id;
      if (id == null || !(Number(id) > 0)) continue;
      const cod = String(x.codigo == null ? '' : x.codigo).trim();
      categorias.push({ id: String(id), loja: x.loja && x.loja.id != null ? String(x.loja.id) : '', nome: String(x.descricao == null ? '' : x.descricao).trim().slice(0, 120), codigo: EH_ML.test(cod) ? cod : '' });
    }
    if (linhas.length < LIMITE) return { ok: true, categorias };
  }
  return { ok: false, erro: 'o Bling tem vínculos de categoria demais pra ler de uma vez' };
}

/* guarda a lista boa por 6 h e a falha por 1 min; pedidos ao mesmo tempo dividem a mesma leitura (a cota do Bling é da conta) */
function criarGuarda(agora) {
  const OK_MS = 6 * 3600 * 1000, FALHA_MS = 60 * 1000;
  let g = null, voo = null;
  return function (blingGet, novo, o) {
    if (g && agora() - g.em < (g.val.ok ? (novo ? 60 * 1000 : OK_MS) : FALHA_MS)) return Promise.resolve(g.val);
    if (!voo) voo = ler(blingGet, o).then((val) => { g = { em: agora(), val }; return val; }).finally(() => { voo = null; });
    return voo;
  };
}

module.exports = { ler, criarGuarda };
