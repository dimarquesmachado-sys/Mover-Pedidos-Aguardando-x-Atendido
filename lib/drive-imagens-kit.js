'use strict';
/* lib/drive-imagens-kit.js — cria no Bling os KITS de um produto base (amb-drive-imagens e good-drive-imagens).

   O dono, 27/12/2026: "K5G é como vem da fabrica ja, é o produto inicial … Se vc fizer o K10G, terá que montá-lo como
   composição, sendo a estrutura 2 unidades do K5G" … "Como é kit 2, pelo dobro". Então:
     · o kit é uma COMPOSIÇÃO do produto pai (nunca kit de kit): K25G = 5 × K5G;
     · a tela pergunta QUANTOS DO PAI vão no kit, nunca "peças" (ele, no 1º uso: "o K5G ele é uma coisa … a gente quer fazer um kit dele
       que seja 2 coisas … é isso que você vai ter que preencher lá dentro do Bling"). Quantos itens o pai traz (os 5 ganchos) sai do
       título dele, só pra escrever o título e o SKU do kit; na dúvida o kit é "Kit 2 …" / 2xSKU, e a pessoa corrige;
     · (31/12) o título que COMEÇA pela contagem também diz quantos vêm ("10 x Lixas 9 Pol. …" → 10, como as lixas da Girassol): o kit de 4 é "40 x Lixas 9 Pol. …". E o
       SKU é TOTAL x CÓDIGO DO ITEM: 10-AE-8f-225mm-PAI × 4 = 40xAE-8f-225mm-PAI, 5x225x275-SECO-G100 × 4 = 20x225x275-SECO-G100 (a regra inteira e as palavras do dono
       estão em `skuKit`);
     · preço = o do pai × quantos vão, exato. O K10G foi mandado por 31,90 e o Bling gravou 31,84 = 2 × 15,92 (27/12): sugerir ,90
       prometia um preço que não ficou. Se ele gravar outro, a tela diz qual;
     · unidade KIT, volumes 1 e itens por caixa 1, sempre; a MENOR medida × quantos vão, como empilhado ("recomendo sempre dobrar a menor
       medida"). O kit que já existe pode ser ACERTADO (`corrigir`) nesses campos;
     · o fornecedor é o do pai, com custo e compra no total da estrutura e o SKU do kit como código (28/12, lib/drive-imagens-kit-fornecedor):
       sem ele o kit nascia sem custo, na Esteira e nos relatórios do Bling;
     · peso = o do pai × quantos vão; a medida da caixa ele confere antes de criar;
     · o EAN NUNCA é copiado (o do base é de outro produto): vai vazio, ou o que a pessoa digitar;
     · as fotos do pai só vão quando a pessoa pede, kit por kit, depois de ele existir (29/12, lib/drive-imagens-kit-fotos);
     · SKU que já existe não é criado de novo. Resposta que se perdeu no caminho: procura o SKU antes de dizer qualquer coisa,
       e sem conseguir procurar diz que NÃO SABE (não é "não criou");
     · depois de criar, lê o produto de volta e confere a composição: criado sem ela é aviso, não sucesso;
     · (31/12) no kit de produto com variações, a extra "A COMBINAR" avisa o robô das lixas (lib/drive-imagens-kit-robo), na empresa que o tem; a rota
       `kit-robo` liga e desliga no kit que já existe. Quem pode é o admin: o perfil da sessão vem de quem monta as rotas (lib/drive-imagens-empresa).
   A empresa entra por parâmetro (o cliente do Bling, a sessão dela e a `conta`). */

const fs = require('fs');
const path = require('path');
const FORN = require('./drive-imagens-kit-fornecedor'), FOTOS = require('./drive-imagens-kit-fotos');

/* (31/12) de 10 pra 20 — o dono: "vi q vc liberou só até 10 kits por vez, não tem como aumentar, até 20 ?". A tela lê de 5 em 5 e cria de 1 em 1 (cada kit com variações são
   várias consultas ao Bling: num pedido só, 20 deles passariam do tempo); o teto por pedido é o mesmo, pra quem chamar a rota direto. A tela repete o número (MAX_KITS dela) */
const MAX_KITS = 20;
const num = (v) => { const n = typeof v === 'string' ? Number(v.trim().replace(',', '.')) : Number(v); return Number.isFinite(n) ? n : null; };
const cent = (n) => Math.round(n * 100) / 100;
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** O preço do kit: o do pai × quantos vão, exato. */
function precoKit(precoBase, vezes) {
  const t = Math.round(num(precoBase) * 100) * vezes;
  return t > 0 ? t / 100 : null;
}

/** Quantos itens o pai já traz, pelo título: "Kit 5 Ganchos …" → 5. Número de medida ("Kit 12 Volts") não é quantidade; sem certeza, 1. */
const MEDIDA = /^(volts?|watts?|litros?|metros?|polegadas?|gramas?|quilos?|horas?|amperes?|ampères?|cent[ií]metros?|mil[ií]metros?|lumens?|mah)$/i;
const DO_KIT = /(?:^|\s)(?:kit|jogo|conjunto|pacote|pack)\s+(?:com\s+|c\/\s*|de\s+)?(\d{1,4})\s+([A-Za-zÀ-ÿ]{3,})/i;
/* 31/12/2026 — o título que COMEÇA pela contagem: "10 X Lixas Disco …", "20x Discos Flap …" (é como as lixas da Girassol são cadastradas; sem isto o kit de 2 saía "Kit 2 10 X Lixas …"
   com o SKU "2x10-…", e o dono: "eu geralmente faço isso mesmo 20 na frente"). Só no começo do título, e a palavra contada não pode ser medida ("10 x 20 cm" não é contagem) */
const DO_COMECO = /^\s*(\d{1,4})\s*x\s+([A-Za-zÀ-ÿ]{3,})/i;
/* `soKit`: a leitura de ANTES de 31/12 (só "Kit N palavra"), pra reconhecer o kit criado com o SKU que ela sugeria (`skusDeAntes`) */
function contar(nome, soKit) {
  const t = String(nome || ''), m = DO_KIT.exec(t) || (soKit ? null : DO_COMECO.exec(t));
  return m && Number(m[1]) > 1 && !MEDIDA.test(m[2]) ? Number(m[1]) : 1;
}
function itensDoPai(nome) { return contar(nome, false); }

/** "Kit 5 Ganchos … K5G" → a palavra que a quantidade conta ("Ganchos"); sem ela, null. */
function palavraContada(nome, pecasBase) {
  if (pecasBase < 2) return null;
  const m = new RegExp('(?:^|[^\\d.,])' + pecasBase + '(?:\\s*x)?\\s+([A-Za-zÀ-ÿ]{3,})', 'i').exec(String(nome || ''));   /* "10 Lixas" e "10 X Lixas" */
  return m ? m[1] : null;
}

/** "Quantidade de ganchos: 5 unidades", "5 peças": a quantidade que não está colada na palavra do título (o K10G saiu com 5). Aceita a
    marcação HTML entre o rótulo e o número. Pai de 1 item: só no rótulo "Quantidade …:", que em outro lugar o 1 pode ser qualquer coisa. */
function trocarQuantidade(texto, pecasBase, pecas) {
  let t = String(texto == null ? '' : texto).replace(new RegExp('(quantidade(?:\\s+(?:de|do|da)\\s+[^:<\\n]{1,40})?\\s*:(?:\\s|&nbsp;|<[^>]*>)*)' + pecasBase + '(?![\\d.,]\\d|\\d)(\\s+(?:unidade|peça)(?!s))?', 'gi'), (_, a, u) => a + pecas + (u ? u + 's' : ''));
  if (pecasBase > 1) t = t.replace(new RegExp('(^|[^\\d.,])' + pecasBase + '(\\s+(?:unidades|peças|pçs|unid\\.?|un\\.?)(?![A-Za-zÀ-ÿ]))', 'gi'), (_, a, b) => a + pecas + b);
  return t;
}

/** Troca a quantidade (só quando conta a mesma palavra do título) e o SKU num texto. */
function trocarTexto(texto, { pecasBase, pecas, palavra, skuBase, sku }) {
  let t = String(texto == null ? '' : texto);
  if (palavra) t = t.replace(new RegExp('(^|[^\\d.,])' + pecasBase + '((?:\\s*x)?\\s+' + escRe(palavra) + ')', 'gi'), (_, a, b) => a + pecas + b);   /* "10 Lixas" → "20 Lixas"; "10 X Lixas" → "20 X Lixas" */
  t = trocarQuantidade(t, pecasBase, pecas);
  return t.replace(new RegExp('(^|[^A-Za-z0-9-])' + escRe(skuBase) + '(?![A-Za-z0-9-])', 'g'), (_, a) => a + sku);
}

/** O SKU do kit. O NÚMERO NA FRENTE DO "x" É O TOTAL de itens, e o que vem depois dele é o código do item — o dono, 31/12/2026, depois de ver os três jeitos (40-…,
    4x10-… e 40x…): "Pra daqui pra frente eu iria de total x código da lixa: 40xAE-8f-225mm-G100 e 20x225x275-SECO-G100. = ok vamos assim". Um número só: "20x10-…" lia como
    20 pacotes (foi como o kit de 2 dele saiu, digitado), e "2x5x225x275-…" ninguém lê. Então, com a contagem que o título diz (`pecasBase`):
      · o SKU do pai que começa por ela e um "x" ("5x225x275-SECO-G100") troca só o número: 20x225x275-SECO-G100;
      · o que começa por ela e um separador ("10-AE-8f-225mm-PAI", "5-225x275-SECO-PAI") troca o número e o separador vira "x": 40xAE-8f-225mm-PAI, 20x225x275-SECO-PAI
        (hífen, sublinhado, ou ponto antes de letra: o ponto de "10.5mm" é do número, não separa);
      · o que traz a contagem uma vez só, em outro lugar, troca ali (K5G × 4 = K20G: o número dentro do nome também é o total);
      · sem a contagem (ou com ela mais de uma vez), é QUANTOS VÃO x o SKU do pai (2xGAN): aí o que vem depois do "x" é o pacote.
    `regra`: a de hoje (sem nada), ou uma das que a tela já teve, só pra reconhecer o kit que nasceu com ela (`skusDeAntes`): 'manha' = a de 31/12 de manhã (#2632: trocava
    o número e deixava o hífen, 40-AE-8f-225mm-PAI) · 'antiga' = a de antes de 31/12 (não lia "10 x Lixas" no título: 4x10-AE-8f-225mm-PAI, como os kits que ele já tem). */
function skuKit(skuBase, pecasBase, vezes, regra) {
  const s = String(skuBase), n = String(pecasBase).length, total = pecasBase * vezes, comeca = (re) => pecasBase > 1 && new RegExp('^' + pecasBase + re, 'i').test(s);
  if (pecasBase === 1 && /^1x(?!\d)/i.test(s)) return vezes + s.slice(1);   /* 28/12: "1x-ESPJ" → "250x-ESPJ" (lib/drive-imagens-kit-variacoes) */
  if (regra === 'manha' && comeca('[-_.]')) return total + s.slice(n);
  if (!regra && comeca('x')) return total + s.slice(n);
  if (!regra && comeca('(?:[-_](?=[A-Za-z0-9])|[.](?=[A-Za-z]))')) return total + 'x' + s.slice(n + 1);
  const re = new RegExp('(^|\\D)' + pecasBase + '(?!\\d)', 'g');
  const achados = (s.match(re) || []).length;
  return pecasBase > 1 && achados === 1 ? s.replace(re, (_, a) => a + total) : vezes + 'x' + s;
}

/** Os SKUs com que o MESMO kit pode já estar no Bling, quando são outros que o de hoje → [] | [o da manhã de 31/12, o de antes de 31/12, o digitado] (sem repetir). O kit
    que nasceu com um deles continua sendo "o que já existe": sem isto a tela deixava de reconhecê-lo (e de acertá-lo) e oferecia criar outro igual, com o SKU de hoje.
    O "digitado" é o TOTAL na frente do SKU INTEIRO do pai ("20x10-AE-8f-225mm-PAI"): o kit de 2 do dono saiu assim, e fica — "esses q já subi no Bling, paciência, já tão
    lá, ficam assim mm, até pq cadastrei eles desse jeito no GS1 Brasil pra pegar o EAN". Quem chama só aceita o produto que é mesmo N x este pai. */
function skusDeAntes(base, vezes) {
  const itens = itensDoPai(base.nome), hoje = skuKit(base.codigo, itens, vezes);
  const digitado = new RegExp('^' + itens + '[-_.]').test(String(base.codigo)) ? itens * vezes + 'x' + base.codigo : hoje;
  return [...new Set([skuKit(base.codigo, itens, vezes, 'manha'), skuKit(base.codigo, contar(base.nome, true), vezes, 'antiga'), digitado])].filter((sku) => sku !== hoje);
}

function nomeKit(nomeBase, d) {
  const troca = trocarTexto(nomeBase, d);
  return d.palavra ? troca : 'Kit ' + d.pecas + ' ' + troca;
}

/* composição: o formato E ou, em cadastro mais velho, o simples que TEM componentes (como em rotas-catalogo › ehKit) */
const componentesDe = (p) => (p && ((p.estrutura && (p.estrutura.componentes || p.estrutura.itens)) || p.composicao || p.componentes)) || [];

/** A medida do base em CENTÍMETROS (é o que a tela mostra e o que se grava). 1 = centímetro, a única vista; outra unidade não
    se adivinha (como em amazon-frete › pesoDaMedida): fica em branco pra pessoa preencher. */
function medidasCm(base) {
  const d = base.dimensoes || {};
  const emCm = d.unidadeMedida == null || Number(d.unidadeMedida) === 1;
  const cm = (v) => { const n = num(v); return emCm && n > 0 ? n : null; };
  return { altura: cm(d.altura), largura: cm(d.largura), profundidade: cm(d.profundidade) };
}

/** Os produtos empilhados: a MENOR medida cresce (empate: a altura, depois a profundidade). Falta uma medida: não dá pra saber qual cresce. */
function empilhar(cm, vezes) {
  if (!(cm.altura > 0 && cm.largura > 0 && cm.profundidade > 0)) return cm;
  const menor = ['altura', 'profundidade', 'largura'].reduce((m, k) => (cm[k] < cm[m] ? k : m));
  return Object.assign({}, cm, { [menor]: Math.round(cm[menor] * vezes * 100) / 100 });
}

/** EAN/GTIN de 8, 12, 13 ou 14 números com o dígito verificador certo. */
function eanServe(e) {
  if (!/^(\d{8}|\d{12,14})$/.test(e) || /^0+$/.test(e)) return false;
  const d = e.split('').map(Number), dv = d.pop();
  return (10 - (d.reverse().reduce((s, n, i) => s + n * (i % 2 ? 1 : 3), 0) % 10)) % 10 === dv;
}
/** O motivo de o EAN digitado não servir (ou null; vazio serve: fica sem). */
function motivoEan(ean, base) {
  if (!ean) return null;
  if (!eanServe(ean)) return 'o código de barras não confere: veja se digitou todos os números';
  const zeros = (x) => String(x || '').replace(/\D/g, '').replace(/^0+/, '');
  return [base.gtin, base.gtinEmbalagem].some((g) => zeros(g) === zeros(ean)) ? 'esse código de barras é o do ' + base.codigo + ': o kit precisa de um só dele' : null;
}

/** Por que este produto não serve de base (ou null). */
function motivoBaseNaoServe(p) {
  if (!p || !p.id) return 'produto pai não encontrado no Bling';
  if (p.formato === 'E' || componentesDe(p).length) return 'este SKU já é um kit: use o produto pai dele';
  if (p.formato !== 'S' && p.formato !== 'V') return 'este tipo de produto não vira kit por aqui';
  if (p.situacao && p.situacao !== 'A') return 'o produto pai está inativo no Bling';
  return null;
}

const vezesServe = (v) => Number.isInteger(v) && v >= 2 && v <= 999;

/** A sugestão de cada kit, pra tela. */
function sugerir(base, vezesLista) {
  const pecasBase = itensDoPai(base.nome);
  const palavra = palavraContada(base.nome, pecasBase);
  return vezesLista.map((vezes) => {
    if (!vezesServe(vezes)) return { vezes, erro: vezes + ' não serve: um kit leva 2 ou mais do ' + base.codigo };
    const pecas = pecasBase * vezes;
    const sku = skuKit(base.codigo, pecasBase, vezes);
    const d = { pecasBase, pecas, palavra, skuBase: base.codigo, sku };
    const peso = num(base.pesoBruto), cm = empilhar(medidasCm(base), vezes);
    return { vezes, sku, nome: nomeKit(base.nome, d), preco: precoKit(base.preco, vezes),
      peso: peso > 0 ? Math.round(peso * vezes * 1000) / 1000 : null,
      altura: cm.altura, largura: cm.largura, profundidade: cm.profundidade };
  });
}

const TRIBUTO_FORA = new Set(['gtin', 'ean', 'id']);
function limparTributacao(t) {
  const o = {};
  for (const [k, v] of Object.entries(t || {})) {
    if (TRIBUTO_FORA.has(k) || v === '' || v == null) continue;
    if (typeof v === 'object') { if (v.id) o[k] = { id: v.id }; continue; }
    o[k] = v;
  }
  return o;
}

/** O corpo do POST /produtos. `k` = o que a pessoa confirmou na tela. */
function montarCorpo(base, k) {
  const pecasBase = itensDoPai(base.nome);
  const d = { pecasBase, pecas: pecasBase * k.vezes, palavra: palavraContada(base.nome, pecasBase), skuBase: base.codigo, sku: k.sku };
  const liq = num(base.pesoLiquido);
  const corpo = {
    nome: k.nome, codigo: k.sku, preco: k.preco, tipo: 'P', situacao: 'A', formato: 'E',
    unidade: 'KIT', condicao: base.condicao || 0, freteGratis: !!base.freteGratis, marca: base.marca || '',
    descricaoCurta: trocarTexto(base.descricaoCurta, d), descricaoComplementar: trocarTexto(base.descricaoComplementar, d),
    volumes: 1, itensPorCaixa: 1, tributacao: limparTributacao(base.tributacao),
    /* `produto` é o nome na leitura; `componente` é o que a gravação das fotos já provou aceitar (blingProdutos) */
    estrutura: { tipoEstoque: 'V', componentes: [{ produto: { id: base.id }, componente: { id: base.id }, quantidade: k.vezes }] },
  };
  if (k.peso > 0) { corpo.pesoBruto = k.peso; corpo.pesoLiquido = liq > 0 ? Math.min(k.peso, Math.round(liq * k.vezes * 1000) / 1000) : k.peso; }
  if (k.altura > 0 && k.largura > 0 && k.profundidade > 0) {
    corpo.dimensoes = { altura: k.altura, largura: k.largura, profundidade: k.profundidade, unidadeMedida: 1 };
  }
  if (k.ean) { corpo.gtin = k.ean; corpo.gtinEmbalagem = k.ean; }   /* o 2º é o "GTIN/EAN tributário" */
  for (const c of ['categoria', 'linhaProduto']) if (base[c] && base[c].id) corpo[c] = { id: base[c].id };
  return corpo;
}

/** O que foi MANDADO × o que o Bling devolveu, campo por campo (Codex #2232: a regra de "o que dá pra acertar" não serve de conferência). */
function naoGravou(p, corpo) {
  const falta = [], v = (x) => (x === '' || x == null ? 'vazio' : x);
  for (const [c, r] of [['unidade', 'unidade'], ['gtin', 'código de barras'], ['gtinEmbalagem', 'código de barras tributário']]) if (c in corpo && String(p[c] ?? '') !== String(corpo[c])) falta.push(r + ' ficou ' + v(p[c]) + ', e não ' + corpo[c]);
  for (const [c, r] of [['volumes', 'volumes'], ['itensPorCaixa', 'itens por caixa']]) if (c in corpo && num(p[c]) !== corpo[c]) falta.push(r + ' ficou ' + v(p[c]) + ', e não ' + corpo[c]);
  if (corpo.dimensoes) for (const c of ['altura', 'largura', 'profundidade']) { const d = (p.dimensoes || {})[c]; if (num(d) !== corpo.dimensoes[c]) falta.push(c + ' ficou ' + v(d) + ', e não ' + corpo.dimensoes[c] + ' cm'); }
  return falta;
}

/** Confere o que voltou do Bling. Devolve a lista do que não bate. */
const reais = (v) => 'R$ ' + (num(v) || 0).toFixed(2).replace('.', ',');
function conferir(p, base, k, corpo) {
  if (!p) return ['o Bling não devolveu o produto criado'];
  const faltas = [];
  if (p.formato !== 'E') faltas.push('ficou sem o formato de composição');
  const comps = componentesDe(p);
  const c = comps.find((x) => String(((x.produto || x.componente) || {}).id) === String(base.id));
  if (comps.length !== 1 || !c || num(c.quantidade) !== k.vezes) faltas.push('a composição não ficou ' + k.vezes + ' x ' + base.codigo);
  faltas.push(...naoGravou(p, corpo));
  if (cent(num(p.preco) || 0) !== k.preco) {
    faltas.push('o Bling gravou o preço ' + reais(p.preco) + (cent(num(p.preco) || 0) === precoKit(base.preco, k.vezes)
      ? ', que é ' + k.vezes + ' x o preço do ' + base.codigo : '') + ', e não ' + reais(k.preco));
  }
  return faltas;
}

/** O kit que já existe: o que está diferente do padrão da casa, e o PATCH que acerta SÓ isso. Medida que a pessoa já mudou não é tocada
    (só troca a que ficou igual à do pai); da descrição, só a quantidade. */
function acertos(kit, base, vezes, ean) {
  const comps = componentesDe(kit), c = comps[0];
  if (comps.length !== 1 || String(((c.produto || c.componente) || {}).id) !== String(base.id) || num(c.quantidade) !== vezes) return { erro: 'o ' + kit.codigo + ' do Bling não é ' + vezes + ' x ' + base.codigo + ': não mexo nele' };
  const mudar = [], corpo = {}, d = kit.dimensoes || {}, pai = medidasCm(base), dele = medidasCm(kit), nova = empilhar(pai, vezes);
  const troca = (campo, rotulo, valor) => { if (String(kit[campo] ?? '') !== String(valor)) { mudar.push(rotulo + ': ' + (kit[campo] === '' || kit[campo] == null ? 'vazio' : kit[campo]) + ' → ' + valor); corpo[campo] = valor; } };
  troca('unidade', 'Unidade', 'KIT'); troca('volumes', 'Volumes', 1); troca('itensPorCaixa', 'Itens por caixa', 1);
  const eixos = ['altura', 'largura', 'profundidade'];
  if (eixos.every((e) => pai[e] > 0 && dele[e] === pai[e])) {
    const e = eixos.find((x) => nova[x] !== pai[x]);
    mudar.push(e[0].toUpperCase() + e.slice(1) + ': ' + pai[e] + ' → ' + nova[e] + ' cm'); corpo.dimensoes = Object.assign({}, nova, { unidadeMedida: d.unidadeMedida == null ? 1 : d.unidadeMedida });
  }
  const itens = itensDoPai(base.nome);
  for (const [campo, rotulo] of [['descricaoCurta', 'Descrição'], ['descricaoComplementar', 'Descrição complementar']]) {
    const novo = trocarQuantidade(kit[campo], itens, itens * vezes);
    if (kit[campo] && novo !== kit[campo]) { mudar.push(rotulo + ': a quantidade que ficou ' + itens + ' passa pra ' + itens * vezes); corpo[campo] = novo; }
  }
  if (ean) { troca('gtin', 'Código de barras', ean); troca('gtinEmbalagem', 'Código de barras tributário', ean); }
  return { mudar, corpo };
}

function validar(k, codigoBase) {
  const o = { vezes: num(k && k.vezes), sku: String((k && k.sku) || '').trim(), nome: String((k && k.nome) || '').trim(), preco: num(k && k.preco),
    peso: num(k && k.peso), altura: num(k && k.altura), largura: num(k && k.largura), profundidade: num(k && k.profundidade), ean: String((k && k.ean) || '').replace(/\s/g, '') };
  if (!vezesServe(o.vezes)) return { erro: 'diga quantos do ' + codigoBase + ' vão no kit (2 ou mais)' };
  if (!o.sku || /[\s/\\]/.test(o.sku)) return { erro: 'SKU vazio, com espaço ou com barra' };
  if (o.sku.toUpperCase() === String(codigoBase).toUpperCase()) return { erro: 'o SKU do kit não pode ser o do produto pai' };
  if (!o.nome || o.nome.length > 120) return { erro: 'o título tem que ter de 1 a 120 letras' };
  if (!(o.preco > 0)) return { erro: 'falta o preço' };
  o.preco = cent(o.preco);
  return { kit: o };
}

/** @param {{ bling: { buscarProdutoPorCodigo, buscarProdutoPorId, blingReq }, rotulo: string }} emp */
function criar({ bling, rotulo, conta }) {
  const VAR = require('./drive-imagens-kit-variacoes').criar({ bling, rotulo, conta, K: { num, sugerir, montarCorpo, conferir, validar, motivoEan, medidasCm, empilhar, componentesDe, naoGravou, itensDoPai, skusDeAntes } });   /* o pai com variações */
  const emCurso = new Set();   /* SKU sendo criado agora: dois cliques não viram dois produtos */
  const COPIA = FOTOS.criar({ bling, rotulo, emCurso, K: { num, componentesDe } });

  async function lerBase(sku) {
    const r = await bling.buscarProdutoPorCodigo(String(sku || '').trim());
    if (!r.encontrado) return { erro: 'o SKU "' + sku + '" não existe no Bling' + (r.parecido ? ' (tem "' + r.parecido + '")' : '') };
    const base = await bling.buscarProdutoPorId(r.id);
    const erro = motivoBaseNaoServe(base);
    return erro ? { erro } : { base };
  }

  const ACHAR = require('./drive-imagens-kit-achar').criar({ bling, motivo: motivoBaseNaoServe, K: { num, componentesDe, vezesServe, max: MAX_KITS, skusDoKit: (b, v) => [skuKit(b.codigo, itensDoPai(b.nome), v), ...skusDeAntes(b, v)] } });   /* (01/01/2027) os que já existem de um SKU */

  async function previa({ skuBase, vezes }, perfil) {
    const qs = [...new Set((Array.isArray(vezes) ? vezes : []).map(num).filter((n) => n != null))];
    if (!qs.length) return { erro: 'diga quantos do produto pai vão em cada kit' };
    if (qs.length > MAX_KITS) return { erro: 'no máximo ' + MAX_KITS + ' kits por vez' };
    const { base, erro } = await lerBase(skuBase);
    if (erro) return { erro };
    if (base.formato === 'V') return VAR.previa(base, qs, perfil);
    const kits = sugerir(base, qs), pai = await FORN.doPai(bling, base);
    for (const k of kits) if (!k.erro) {
      k.custo = pai.motivo ? null : FORN.totalDoKit(pai, k.vezes);
      let r = await bling.buscarProdutoPorCodigo(k.sku), kit = r.encontrado ? await bling.buscarProdutoPorId(r.id) : null, semLer = null;
      /* (31/12) o kit que nasceu com o SKU que uma regra de antes sugeria: vale quando é mesmo N x este pai, e a tela passa a tratar dele por esse SKU. Achou o SKU e não
         conseguiu ler o produto: não sabe se é o kit — não oferece criar outro, e diz */
      if (!r.encontrado) for (const antes of skusDeAntes(base, k.vezes)) { const ra = await bling.buscarProdutoPorCodigo(antes); if (!ra.encontrado) continue;
        const ka = await bling.buscarProdutoPorId(ra.id); if (ka && acertos(ka, base, k.vezes).erro) continue;
        r = ra; kit = ka; k.sku = antes; if (!ka) semLer = 'não consegui ler no Bling o ' + antes + ', que pode ser este kit: aperte "Ver os kits" de novo'; break; }
      k.jaExiste = r.encontrado;
      if (r.encontrado) { const a = semLer ? { erro: semLer } : acertos(kit || {}, base, k.vezes); k.produtos = 1; k.semFotos = kit && !FOTOS.quantas(kit) ? 1 : 0; k.acertar = a.mudar || []; k.naoAcerta = a.erro || null;
        if (!a.erro) { const f = await doKit(r.id, k.sku, pai, base, k.vezes); k.acertar.push(...(f.mudar || [])); k.aviso = f.aviso || null; } }
    }
    return { base: { sku: base.codigo, nome: base.nome, preco: num(base.preco), fornecedor: pai.motivo ? null : { nome: pai.nome, custo: pai.custo }, semFornecedor: pai.motivo || null, fotos: FOTOS.origem([base]) }, kits };
  }

  /** As fotos do pai pro kit que já está no Bling, um pedaço por vez. */
  async function fotos({ skuBase, sku, vezes, desde, trocar }, quem) {
    const v = num(vezes), s = String(sku || '').trim(); if (!vezesServe(v)) return { erro: 'diga quantos do produto pai vão no kit' }; if (!s) return { erro: 'diga o SKU do kit' };
    const { base, erro } = await lerBase(skuBase);
    return erro ? { erro } : COPIA.copiar(base, s, v, num(desde), quem, trocar === true);
  }

  /** O que falta no fornecedor do kit que já existe. */
  async function doKit(id, sku, pai, base, vezes) {
    if (pai.motivo) return FORN.plano({ pai });
    let linhas; try { linhas = await FORN.linhasDoKit(bling, id, pai.id); } catch (e) { return { nada: true, naoLeu: true, aviso: 'Não consegui ler o fornecedor dele no Bling: aperte "Ver os kits" de novo.' }; }
    return FORN.plano({ linhas, pai, sku, skuPai: base.codigo, vezes });
  }

  async function criarUm(base, pai, pedido, quem) {
    const v = validar(pedido, base.codigo);
    const errado = v.erro || motivoEan(v.kit.ean, base);
    if (errado) return { erro: errado };
    const k = v.kit; const chave = k.sku.toUpperCase();
    if (emCurso.has(chave)) return { erro: 'este SKU já está sendo criado agora' };
    emCurso.add(chave);
    try {
      if ((await bling.buscarProdutoPorCodigo(k.sku)).encontrado) return { jaExiste: true, erro: 'já existe no Bling — não mexi nele' };
      let id = null; const corpo = montarCorpo(base, k);
      try {
        const r = await bling.blingReq('POST', '/produtos', corpo);
        id = r && r.data && r.data.id;
      } catch (e) {
        if (/ 4(?!08)\d\d[: ]/.test(e.message)) return { erro: 'o Bling recusou: ' + e.message.slice(0, 260) };
        console.error('[' + rotulo + ' KIT] ' + k.sku + ': resposta perdida — ' + e.message);
      }
      if (!id) {
        let achado;
        try { achado = await bling.buscarProdutoPorCodigo(k.sku); }
        catch (e) { return { incerto: true, erro: 'o Bling não respondeu: não sei se foi criado. Procure o SKU no Bling antes de tentar de novo' }; }
        if (!achado.encontrado) return { incerto: true, erro: 'o Bling não confirmou a criação e o SKU não aparece lá. Procure de novo em alguns minutos antes de repetir' };
        id = achado.id;
      }
      console.log('[' + rotulo + ' KIT] ' + quem + ' criou ' + k.sku + ' (id ' + id + ') = ' + k.vezes + ' x ' + base.codigo);
      let faltas;
      try { faltas = conferir(await bling.buscarProdutoPorId(id), base, k, corpo); }
      catch (e) { faltas = ['não consegui ler de volta pra conferir (' + e.message.slice(0, 80) + ')']; }
      const f = await doKit(id, k.sku, pai, base, k.vezes);
      if (f.mudar) faltas.push(...await FORN.gravar(bling, id, f)); else if (f.aviso) faltas.push(f.aviso);
      return { ok: !faltas.length, criado: true, id, sku: k.sku, faltas };
    } catch (e) { return { erro: 'nada foi criado: ' + e.message.slice(0, 200) };
    } finally { emCurso.delete(chave); }
  }

  async function criarKits({ skuBase, kits }, quem, perfil) {
    if (!Array.isArray(kits) || !kits.length || kits.length > MAX_KITS) return { erro: 'escolha de 1 a ' + MAX_KITS + ' kits' };
    const { base, erro } = await lerBase(skuBase);
    if (erro) return { erro };
    if (base.formato === 'V') { const r = []; for (const k of kits) r.push(Object.assign({ sku: String((k && k.sku) || '') }, await VAR.criarUm(base, k, quem, emCurso, perfil))); return { resultados: r }; }
    const resultados = [], pai = await FORN.doPai(bling, base);
    for (const k of kits) resultados.push(Object.assign({ sku: String((k && k.sku) || '') }, await criarUm(base, pai, k, quem)));
    return { resultados };
  }

  /** Acerta o kit que já existe: lê de novo, manda só o que difere e confere lendo de volta. */
  async function corrigir({ skuBase, sku, vezes, ean }, quem) {
    const v = num(vezes), e = String(ean || '').replace(/\s/g, '');
    if (!vezesServe(v)) return { erro: 'diga quantos do produto pai vão no kit' };
    const { base, erro } = await lerBase(skuBase); if (erro) return { erro };
    if (base.formato === 'V' && e) return { erro: 'num kit com variações o código de barras é de cada variação: preencha no Bling' };
    const ruim = motivoEan(e, base); if (ruim) return { erro: ruim };
    const chave = String(sku || '').trim().toUpperCase();
    if (emCurso.has(chave)) return { erro: 'este SKU já está sendo gravado agora' };
    emCurso.add(chave);
    try {
      if (base.formato === 'V') return await VAR.corrigir(base, chave, v, quem);
      const r = await bling.buscarProdutoPorCodigo(chave); if (!r.encontrado) return { erro: 'o ' + sku + ' não existe no Bling' };
      const kit = await bling.buscarProdutoPorId(r.id); if (!kit) return { erro: 'o Bling não devolveu o ' + sku };
      const a = acertos(kit, base, v, e); if (a.erro) return { erro: a.erro };
      const f = await doKit(r.id, kit.codigo, await FORN.doPai(bling, base), base, v);
      let resta = [];
      if (a.mudar.length) resta = await gravarAcertos(r.id, kit, base, v, e, a, quem);
      if (f.mudar) { console.log('[' + rotulo + ' KIT] ' + quem + ' pôs o fornecedor no ' + kit.codigo); resta.push(...await FORN.gravar(bling, r.id, f)); } else if (f.naoLeu) resta.push(f.aviso);
      return { ok: !resta.length, mudou: a.mudar.concat(f.mudar || []), resta, aviso: (!f.naoLeu && f.aviso) || null };
    } finally { emCurso.delete(chave); }
  }

  /** Liga ou desliga o robô das lixas na variação "A COMBINAR" do kit que já existe (31/12, lib/drive-imagens-kit-robo). Só o catálogo do robô muda: nada é gravado no
      Bling. `extra`: o SKU da variação "A COMBINAR" (pra desligar, que não lê o Bling). */
  async function robo({ skuBase, sku, vezes, extra, porPacote, descricao, ligar }, quem, perfil) {
    if (ligar === false) return VAR.desligarRobo(extra, quem, perfil);
    if (ligar !== true) return { erro: 'diga se é pra ligar ou desligar o robô' };
    const v = num(vezes), s = String(sku || '').trim(), chave = s.toUpperCase();
    if (!s) return { erro: 'diga o SKU do kit' };
    if (!vezesServe(v)) return { erro: 'diga quantos do ' + (skuBase || 'produto pai') + ' vão no kit' };
    const { base, erro } = await lerBase(skuBase); if (erro) return { erro };
    if (base.formato !== 'V') return { erro: 'o robô das lixas é pra kit de produto com variações' };
    if (emCurso.has(chave)) return { erro: 'este SKU já está sendo gravado agora' };
    emCurso.add(chave);
    try { return await VAR.ligarRobo(base, s, v, { porPacote, descricao }, quem, perfil); } finally { emCurso.delete(chave); }
  }

  /** Grava os acertos do cadastro e lê de volta → o que não ficou. */
  async function gravarAcertos(id, kit, base, v, e, a, quem) {
    /* composição: o PATCH sem a estrutura dá 400 (como nas fotos, blingProdutos › atualizarImagens) */
    const est = kit.estrutura || {};
    await bling.blingReq('PATCH', '/produtos/' + id, Object.assign({}, a.corpo, { estrutura: { tipoEstoque: est.tipoEstoque || 'V', lancamentoEstoque: est.lancamentoEstoque || 'P', componentes: [{ componente: { id: base.id }, quantidade: v }], excluir: false } }));
    console.log('[' + rotulo + ' KIT] ' + quem + ' acertou ' + kit.codigo + ': ' + Object.keys(a.corpo).join(', '));
    try {
      const p = await bling.buscarProdutoPorId(id);
      if (!p) throw new Error('vazio');
      const depois = acertos(p, base, v, e), resta = naoGravou(p, a.corpo);
      if (depois.erro) resta.push(depois.erro);
      for (const c of ['descricaoCurta', 'descricaoComplementar']) if (c in a.corpo && (!p[c] || (depois.corpo && c in depois.corpo))) resta.push('a quantidade na descrição não mudou');
      return resta;
    } catch (x) { return ['não consegui ler de volta pra conferir']; }
  }

  /** As rotas (já com a sessão conferida pelo módulo). Devolve true se respondeu. */
  async function rota({ metodo, sub, corpo, quem, perfil, json, res }) {
    if (metodo !== 'POST' || !['kit-previa', 'kit-achar', 'kit-criar', 'kit-corrigir', 'kit-fotos', 'kit-robo'].includes(sub)) return false;
    try {
      const r = sub === 'kit-previa' ? await previa(corpo || {}, perfil) : sub === 'kit-achar' ? await ACHAR.achar((corpo || {}).sku) : sub === 'kit-corrigir' ? await corrigir(corpo || {}, quem) : sub === 'kit-fotos' ? await fotos(corpo || {}, quem) : sub === 'kit-robo' ? await robo(corpo || {}, quem, perfil) : await criarKits(corpo || {}, quem, perfil);
      json(res, r.erro ? 400 : 200, r);
    } catch (e) { json(res, 502, { erro: 'o Bling não respondeu direito: ' + e.message.slice(0, 200) }); }
    return true;
  }
  return { previa, criarKits, corrigir, fotos, robo, rota };
}

/** A tela, com a pasta, a chave da sessão e o nome da empresa. */
function tela({ pasta, sessao, empresa }) {
  return require('./versao-arquivo').aplicar(fs.readFileSync(path.join(__dirname, 'drive-imagens-kit-tela.html'), 'utf8'))
    .split('{{PASTA}}').join(pasta).split('{{SESSAO}}').join(sessao).split('{{EMPRESA}}').join(empresa);
}

module.exports = { criar, tela, precoKit, sugerir, montarCorpo, itensDoPai, palavraContada, empilhar, eanServe, trocarQuantidade, skusDeAntes };
