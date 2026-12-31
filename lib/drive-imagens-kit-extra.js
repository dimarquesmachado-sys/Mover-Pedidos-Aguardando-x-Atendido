'use strict';
/* lib/drive-imagens-kit-extra.js — a VARIAÇÃO EXTRA, SEM COMPOSIÇÃO, do kit de um produto pai com variações (tela Criar kits, todas as empresas).

   O dono, 31/12/2026, criando o kit de 100 lixas a partir do pacote de 10 (cada grão do kit = 10 × o grão igual do pai: "Isso ta perfeito hoje funcionando"):
   "O q queria adicionar era a possibilidade de eu escolher adicionar 1 variação pra esse anúncio kit … A variação chamaria A COMBINAR … O A Combinar como variação sem
   componente, me deixa ter essa 1 variacao extra q qdo exportada pro mlivre, o cliente seleciona ao comprar e depois pede por msg o q quer de grãos" · "eu tive q abrir o
   produto kit, e adicionar 1 variação extra, sob nome A COMBINAR, sem composição" · "1o cria a possibilidade de eu escolher em qual dos kit quero adicionar uma variação
   extra sem composição e o nome dela. Hj nos anúncios de lixa eu chamo essa variação de A COMBINAR". Então:
     · quem escolhe é a pessoa, kit por kit, e é ela que dá o nome (já vem "A COMBINAR");
     · a extra nasce junto com as outras, no mesmo cadastro: a mesma característica das variações do pai ("Grão:A COMBINAR"), SEM composição (produto simples), com o preço,
       o peso e a caixa do kit, a descrição do produto pai e o cadastro fiscal da 1ª variação (o das irmãs dela);
     · só quando as variações do pai têm UMA característica, a mesma em todas ("Grão:40"): com duas ("Cor:Azul;Tamanho:M") não dá pra saber o que escrever;
     · sem composição, o estoque dela não sai de lugar nenhum: no Bling nasce 0, e o sistema NÃO lança nada nela. Nas lixas é assim que tem que ficar (ele, 31/12: "se eu
       coloco qqer estoque pro a combinar, o bling emitia a NF automatica de qdo caía pedido, e nisso me complicava … la no bling pro sku deixo o estoque zerado da variacao
       a combinar"; o estoque à venda ele põe direto no anúncio do Mercado Livre). A tela só diz que nasce 0: não manda lançar;
     · o fornecedor: o das outras variações, quando TODAS têm o mesmo fornecedor e o mesmo custo. Com custos diferentes não se escolhe um (número errado é pior que número
       ausente): fica sem, e fica dito;
     · no kit que JÁ existe, a variação sem composição cujo nome não é o de nenhuma variação do pai é uma extra: não é aviso, e as fotos dela são as do produto pai. A que
       tem o nome de uma variação do pai e está sem composição continua sendo defeito.
   Avisar o robô das lixas de que a "A COMBINAR" existe é outro passo (o catálogo dele), fora daqui.

   NÃO ESTÁ PROVADO que a API do Bling aceita, no mesmo POST, variações com composição e uma sem (na tela dele o dono fez). Por isso nada muda no que já funciona: a extra
   só vai quando a pessoa marca; recusado, nada é criado e a tela diz; criado, cada variação é lida de volta e conferida. */

const PADRAO = 'A COMBINAR', MAX_NOME = 40;
const num = (v) => { const n = typeof v === 'string' ? Number(v.trim().replace(',', '.')) : Number(v); return v != null && v !== '' && Number.isFinite(n) ? n : null; };
const cent = (n) => Math.round(n * 100) / 100;
const reais = (v) => 'R$ ' + (num(v) || 0).toFixed(2).replace('.', ',');
/* pra comparar nomes: sem acento, sem caixa e com um espaço só ("À Combinar" = "A COMBINAR") */
const igual = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();

/** "Grão:40" → { atributo: 'Grão', valor: '40' }. Mais de uma característica ("Cor:Azul;Tamanho:M"), ou nenhuma → null. */
function partes(nome) {
  const t = String(nome == null ? '' : nome).trim(), i = t.indexOf(':');
  if (i < 1 || /[;]/.test(t)) return null;
  const atributo = t.slice(0, i).trim(), valor = t.slice(i + 1).trim();
  return atributo && valor && !valor.includes(':') ? { atributo, valor } : null;
}

/** A característica das variações do pai → { atributo, valores } | { erro } */
function caracteristica(nomes) {
  const ps = (nomes || []).map(partes);
  if (!ps.length || ps.some((p) => !p)) return { erro: 'as variações deste produto não têm uma característica só (como "Grão:40"): a variação extra não entra por aqui' };
  if (ps.some((p) => igual(p.atributo) !== igual(ps[0].atributo))) return { erro: 'as variações deste produto não têm todas a mesma característica: a variação extra não entra por aqui' };
  return { atributo: ps[0].atributo, valores: ps.map((p) => p.valor) };
}

/** O nome que a pessoa deu → { nome } | { erro } */
function nomeServe(nome, valores) {
  const n = String(nome == null ? '' : nome).replace(/\s+/g, ' ').trim();
  if (!n) return { erro: 'diga o nome da variação extra' };
  if (n.length > MAX_NOME) return { erro: 'o nome da variação extra tem que ter até ' + MAX_NOME + ' letras' };
  if (/[:;]/.test(n)) return { erro: 'o nome da variação extra não pode ter dois-pontos nem ponto e vírgula' };
  if ((valores || []).some((v) => igual(v) === igual(n))) return { erro: 'o produto pai já tem a variação "' + n + '": a extra precisa de outro nome' };
  return { nome: n };
}

/** O SKU sugerido: o do kit e o nome, sem acento e com hífen ("100x-LIXA" + "A COMBINAR" → "100x-LIXA-A-COMBINAR"). A tela faz a mesma conta quando a pessoa troca o nome. */
function skuSugerido(skuKit, nome) {
  const s = igual(nome).replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s ? String(skuKit) + '-' + s : '';
}

/** O fornecedor da extra: o das variações, quando todas têm o mesmo e o mesmo custo → { id, nome, custo } | { motivo, naoLeu? }. `forns`: o de cada variação, como
    `drive-imagens-kit-fornecedor › doPai` devolve. */
function fornecedor(forns) {
  const l = forns || []; if (!l.length) return { motivo: 'não há variação pra dizer o fornecedor' };
  const i = l.findIndex((f) => !f || f.motivo); if (i >= 0) return { motivo: (l[i] && l[i].motivo) || 'não consegui ler o fornecedor das variações', naoLeu: !!(l[i] && l[i].naoLeu) };
  if (l.some((f) => String(f.id) !== String(l[0].id))) return { motivo: 'as variações do produto pai têm fornecedores diferentes' };
  const custos = l.map((f) => f.custo);
  if (custos.some((c) => c !== custos[0])) return { motivo: 'as variações do produto pai têm custos diferentes (de ' + reais(Math.min(...custos)) + ' a ' + reais(Math.max(...custos)) + ')' };
  return l[0];
}

/** O que a prévia mostra de um kit novo → { pode: true, atributo, nome, sku, preco, peso } | { pode: false, motivo }.
    Preço: o das variações, quando é um só (diferentes: em branco, a pessoa diz). Peso: o da mais pesada (o frete não sai a menor). */
function sugerir(k, nomes) {
  const c = caracteristica(nomes); if (c.erro) return { pode: false, motivo: c.erro };
  const ps = (k.variacoes || []).map((v) => v.preco), pesos = (k.variacoes || []).map((v) => v.peso).filter((p) => p > 0);
  const nome = nomeServe(PADRAO, c.valores).nome || '';   /* o pai que já tem "A COMBINAR": a pessoa dá outro nome */
  return { pode: true, atributo: c.atributo, nome, sku: skuSugerido(k.sku, nome), preco: ps.length && ps.every((p) => p != null && p === ps[0]) ? ps[0] : null, peso: pesos.length ? Math.max(...pesos) : null };
}

/** O que a tela mandou → {} (não pediu) | { extra: { k, nome, nomeVar } } | { erro }. `K.validar` é a régua das outras variações; `titulo(v)` monta o título como o delas. */
function doPedido({ K, base, vs, nomeDe, titulo }, pedido) {
  const e = pedido && pedido.extra; if (e == null) return {};
  if (typeof e !== 'object' || Array.isArray(e)) return { erro: 'a variação extra veio de um jeito que não dá pra entender' };
  const c = caracteristica(vs.map(nomeDe)); if (c.erro) return { erro: c.erro };
  const n = nomeServe(e.nome, c.valores); if (n.erro) return { erro: n.erro };
  const nomeVar = c.atributo + ':' + n.nome;
  const r = K.validar({ vezes: pedido.vezes, sku: e.sku, nome: titulo({ variacao: { nome: nomeVar } }), preco: e.preco, peso: e.peso, altura: pedido.altura, largura: pedido.largura, profundidade: pedido.profundidade, ean: e.ean }, base.codigo);
  if (r.erro) return { erro: n.nome + ': ' + r.erro };
  for (const p of [base, ...vs]) { const ruim = K.motivoEan(r.kit.ean, p); if (ruim) return { erro: n.nome + ': ' + ruim }; }
  return { extra: { k: r.kit, nome: n.nome, nomeVar } };
}

/** O cadastro da extra dentro do kit: como o de uma variação dele, sem a composição. `modelo`: o produto pai com o cadastro fiscal das variações. */
function corpo(K, modelo, extra, ordem) {
  const c = K.montarCorpo(modelo, extra.k); delete c.estrutura; c.formato = 'S';
  return Object.assign(c, { variacao: { nome: extra.nomeVar, ordem, produtoPai: { cloneInfo: false } } });
}

/** A variação do kit lida do Bling é uma extra? Sem composição, e com um nome que NÃO é o de nenhuma variação do pai. Sem o nome não dá pra dizer: não é. */
function ehExtra(K, x, nome, nomesDoPai) {
  if (!x || x.formato === 'E' || K.componentesDe(x).length) return false;
  const n = igual(nome); return !!n && !(nomesDoPai || []).some((p) => igual(p) === n);
}

/** A extra que acabou de nascer, lida de volta → o que não bate. `nome`: o que o Bling diz que ela é (vazio = não disse: não se cobra). */
function conferirCriada(K, x, nome, extra, mandado) {
  if (!x) return ['o Bling não devolveu a variação'];
  const f = [];
  if (x.formato === 'E' || K.componentesDe(x).length) f.push('ficou com composição, e era pra ficar sem');
  if (igual(nome) && igual(nome) !== igual(extra.nomeVar)) f.push('ficou com o nome "' + String(nome).trim() + '", e não "' + extra.nomeVar + '"');
  f.push(...K.naoGravou(x, mandado));
  if (cent(num(x.preco) || 0) !== extra.k.preco) f.push('o Bling gravou o preço ' + reais(x.preco) + ', e não ' + reais(extra.k.preco));
  return f;
}

module.exports = { PADRAO, MAX_NOME, igual, partes, caracteristica, nomeServe, skuSugerido, fornecedor, sugerir, doPedido, corpo, ehExtra, conferirCriada };
