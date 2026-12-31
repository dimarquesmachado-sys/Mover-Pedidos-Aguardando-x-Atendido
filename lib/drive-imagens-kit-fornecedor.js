'use strict';
/* lib/drive-imagens-kit-fornecedor.js — o fornecedor do kit, na aba Fornecedores do Bling (tela Criar kits, de todas as empresas).

   O dono, 28/12/2026, com sete kits novos em "falta custo" na grade da Esteira: "Nao é melhor preencher fornecedor logo? Pq sera q os relatórios do
   bling nao puxam dali?" (puxam: a ajuda do Bling diz que o custo de compra da margem é o do fornecedor PADRÃO do cadastro, e que não recalcula a venda que já
   entrou) … "Clona o fornecedor do sku origem, o preco de custo e de compra clona o total da estrutura, e código é o código do sku kit". Então:
     · o fornecedor é o padrão do produto pai;
     · preço de custo E preço de compra = o total da estrutura: o preço de custo do pai × quantos vão;
     · código no fornecedor = o SKU do kit; e fica como padrão;
     · descrição = o SKU do kit também, e garantia 3, sempre (ele, 28/12, vendo o K50G gravado: "Descrição deixa o mesmo do SKU. E garantia coloca
       sempre o valor: 3. Isso é padrão, serve pra todas lojas tb"). O que estiver diferente aparece na prévia antes de mudar;
     · o pai sem fornecedor ou sem custo: o kit fica sem, e a tela diz o que preencher. Nunca grava zero;
     · o kit que a pessoa já ligou a OUTRO fornecedor não é mexido;
     · linha sem fornecedor não é "outro": quando nasce uma composição, o próprio Bling põe nela uma linha "Não definido" (contato id 0) só com o custo da estrutura. É nela que
       entra o fornecedor (o dono, 28/12, criando o kit 2x das lixas de 16 grãos: "o fornecedor era só copiar o do produto origem");
     · depois de gravar, lê de volta e confere. A resposta que se perdeu não é repetida (o POST criaria dois): quem diz se entrou é a leitura.

   `naoLeu` = o Bling não respondeu: não é "nada a fazer", quem corrige diz que não corrigiu (Codex, #2297).

     doPai(bling, base) → { id, nome, custo } | { motivo, naoLeu?, semNenhum? }  (semNenhum: o produto não tem fornecedor)
     linhasDoKit(bling, idKit, idFornecedor) → as linhas do kit, com a garantia na desse fornecedor (a LISTA do Bling não traz a garantia, só a linha)
     plano({ linhas, pai, sku, skuPai, vezes, origem? }) → { nada: true, aviso?, naoLeu? } | { mudar: [texto], partes, id?, corpo }
       `partes` (31/12): o mesmo que `mudar`, campo a campo → [[rótulo, o que está HOJE no Bling | null (o campo ainda não existe), o que VAI FICAR, é o SKU?]] — o dono, vendo
       "Fornecedor de 16 variações (…): o do produto de origem, custo e compra 3 × o dele…": "podia dizer o q tá hj no Bling, e pelo q vai alterar, pra eu conferir". Quem
       junta várias variações num texto só (lib/drive-imagens-kit-variacoes) lê daqui; `emTexto(partes)` escreve
     gravar(bling, idKit, plano) → [o que não ficou]   — vazio = gravado e conferido; nunca lança */
const num = (v) => { const n = typeof v === 'string' ? Number(v.trim().replace(',', '.')) : Number(v); return v != null && v !== '' && Number.isFinite(n) ? n : null; };
const cent = (n) => Math.round(n * 100) / 100;
const reais = (v) => 'R$ ' + (num(v) || 0).toFixed(2).replace('.', ',');
const mesmo = (a, b) => a != null && b != null && String(a) === String(b);
const deQuem = (l) => (l.fornecedor || {}).id || null;
const semDono = (l) => !(num(deQuem(l)) > 0);   /* a linha "Não definido" */
const GARANTIA = 3;

/** Os fornecedores de um produto. O filtro do Bling já devolveu item de outro produto: só vale a linha que é dele. */
async function linhasDe(bling, idProduto) {
  const r = await bling.blingReq('GET', '/produtos/fornecedores?idProduto=' + encodeURIComponent(idProduto) + '&limite=100');
  if (!r || !Array.isArray(r.data)) throw new Error('a lista de fornecedores não veio');
  return r.data.filter((l) => l && (!l.produto || l.produto.id == null || mesmo(l.produto.id, idProduto)));
}

/** As linhas do kit, com a garantia na do fornecedor pedido. Não deu pra ler → lança: quem chama não conclui que está vazia. */
async function linhasDoKit(bling, idKit, idFornecedor) {
  const linhas = await linhasDe(bling, idKit), i = linhas.findIndex((l) => mesmo(deQuem(l), idFornecedor));
  if (i >= 0 && linhas[i].garantia == null) {
    const r = await bling.blingReq('GET', '/produtos/fornecedores/' + encodeURIComponent(linhas[i].id));
    if (!r || !r.data || typeof r.data !== 'object') throw new Error('a linha do fornecedor não veio');
    linhas[i] = Object.assign({}, linhas[i], { garantia: r.data.garantia });
  }
  return linhas;
}

async function doPai(bling, base) {
  let linhas; try { linhas = await linhasDe(bling, base.id); } catch (e) { return { naoLeu: true, motivo: 'não consegui ler o fornecedor do ' + base.codigo + ' no Bling (' + e.message.slice(0, 140) + ')' }; }
  /* o cadastro do pai traz o mesmo fornecedor com o nome: serve de reserva quando a lista vem vazia, e pra dizer quem é */
  const noCadastro = base.fornecedor || {}, contato = noCadastro.contato || {};
  linhas = linhas.filter((x) => !semDono(x));
  let l = linhas.find((x) => x.padrao === true) || (linhas.length === 1 ? linhas[0] : null);
  if (!l && linhas.length) return { motivo: 'o ' + base.codigo + ' tem ' + linhas.length + ' fornecedores e nenhum marcado como padrão: marque um no Bling' };
  if (!l && num(contato.id) > 0) l = { fornecedor: { id: contato.id }, precoCusto: noCadastro.precoCusto };
  const id = l && num(deQuem(l)) > 0 ? deQuem(l) : null, custo = l ? num(l.precoCusto) : null;
  if (!id) return { semNenhum: true, motivo: 'o ' + base.codigo + ' não tem fornecedor no Bling: preencha nele primeiro' };
  if (!(custo > 0)) return { motivo: 'o ' + base.codigo + ' está sem preço de custo no fornecedor: preencha nele primeiro' };
  return { id, nome: mesmo(contato.id, id) ? String(contato.nome || '').trim() : '', custo };
}

const totalDoKit = (pai, vezes) => cent(pai.custo * vezes);

/** As partes num texto só: "o que está → o que vai"; o campo que ainda não existe só diz o que vai ("vazio → o do K5G, custo e compra R$ 18,00, …"). */
const emTexto = (partes) => partes.reduce((t, [r, tem, vai]) => (tem == null ? t + ', ' + r + ' ' + vai : (t ? t + ' · ' : '') + (r ? r + ': ' : '') + tem + ' → ' + vai), '');

/** O que falta no fornecedor do kit. `linhas`: as que ele já tem ([] no kit que acabou de nascer). `origem`: como dizer de quem é o fornecedor (sem nada, "o do <skuPai>"). */
function plano({ linhas, pai, sku, skuPai, vezes, origem }) {
  if (pai.motivo) return { nada: true, aviso: 'Sem fornecedor: ' + pai.motivo, naoLeu: !!pai.naoLeu };
  const total = totalDoKit(pai, vezes); if (!(total > 0)) return { nada: true, aviso: 'Sem fornecedor: o custo do ' + skuPai + ' é baixo demais pra somar' };
  const dele = linhas.find((l) => mesmo(deQuem(l), pai.id));
  const vazia = dele ? null : linhas.find(semDono) || null, doOutro = linhas.filter((l) => l !== dele && !semDono(l));
  if (!dele && doOutro.length) return { nada: true, aviso: 'O fornecedor dele é outro, não o do ' + skuPai + ': não mexo.' };
  const outroPadrao = doOutro.some((l) => l.padrao === true), corpo = { fornecedor: { id: pai.id }, codigo: sku, descricao: sku, garantia: GARANTIA, precoCusto: total, precoCompra: total, padrao: !outroPadrao };
  if (!dele) {
    /* o que está hoje: nada, ou só a linha "Não definido" que o próprio Bling pôs, com o custo que ela tem (o que ele vê na aba Fornecedores) */
    const hoje = !vazia ? 'vazio' : 'vazio (o Bling tem só a linha "Não definido"' + (num(vazia.precoCusto) == null ? '' : ', com custo ' + reais(vazia.precoCusto)) + ')';
    const partes = [['', hoje, origem || 'o do ' + skuPai], ['custo e compra', null, reais(total) + ' (' + vezes + ' × ' + reais(pai.custo) + ')'], ['código e descrição', null, sku, true], ['garantia', null, GARANTIA]];
    return { mudar: ['Fornecedor: ' + emTexto(partes)], partes, id: vazia ? vazia.id : undefined, vazia: !!vazia, corpo };
  }
  const partes = diferencas(dele, corpo), mudar = partes.map(([rotulo, tem, vai]) => 'Fornecedor, ' + rotulo + ': ' + tem + ' → ' + vai);
  if (!mudar.length) return { nada: true };
  return { mudar, partes, id: dele.id, corpo };
}

/** [rótulo, o que está, o que vai, é o SKU?] do que não bate. O preço que o Bling não tem é "vazio", nunca R$ 0,00 (sem dado não vira zero). */
function diferencas(l, corpo) {
  const d = [], v = (x) => (x === '' || x == null ? 'vazio' : x);
  for (const [c, r] of [['precoCusto', 'preço de custo'], ['precoCompra', 'preço de compra']]) if (num(l[c]) == null || cent(num(l[c])) !== corpo[c]) d.push([r, num(l[c]) == null ? 'vazio' : reais(l[c]), reais(corpo[c])]);
  for (const [c, r] of [['codigo', 'código'], ['descricao', 'descrição']]) if (String(l[c] ?? '') !== corpo[c]) d.push([r, v(l[c]), corpo[c], true]);
  if (num(l.garantia) !== corpo.garantia) d.push(['garantia', v(l.garantia), corpo.garantia]);
  if (corpo.padrao && l.padrao !== true) d.push(['padrão', 'não', 'sim']);
  return d;
}

async function gravar(bling, idKit, p) {
  const manda = async (id) => { try { await bling.blingReq(id ? 'PUT' : 'POST', '/produtos/fornecedores' + (id ? '/' + id : ''), Object.assign({ produto: { id: idKit } }, p.corpo)); return null; } catch (e) { return e.message.slice(0, 220); } };
  const recusou = (f) => !!f && / 4(?!08)\d\d[: ]/.test(f);
  let falha = await manda(p.id);
  /* o Bling não deixou pôr o fornecedor na linha "Não definido" dele: entra numa linha nova, que fica como padrão. Só com a recusa dita: a resposta perdida não se repete */
  if (p.vazia && recusou(falha)) falha = await manda(null);
  if (recusou(falha)) return ['o fornecedor não entrou, o Bling recusou: ' + falha];
  let linhas; try { linhas = await linhasDoKit(bling, idKit, p.corpo.fornecedor.id); } catch (e) { return ['não consegui ler o fornecedor de volta: confira na aba Fornecedores do kit']; }
  const l = linhas.find((x) => mesmo(deQuem(x), p.corpo.fornecedor.id));
  if (!l) return [falha ? 'o fornecedor não entrou (' + falha + ')' : 'o Bling aceitou o fornecedor, mas não mostra ele no kit: confira na aba Fornecedores'];
  return diferencas(l, p.corpo).map(([r, tem, vai]) => 'fornecedor, ' + r + ' ficou ' + tem + ', e não ' + vai);
}

module.exports = { doPai, linhasDe, linhasDoKit, plano, gravar, totalDoKit, emTexto, GARANTIA };
