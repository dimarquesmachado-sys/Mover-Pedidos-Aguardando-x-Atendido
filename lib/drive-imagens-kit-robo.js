'use strict';
/* lib/drive-imagens-kit-robo.js — a variação "A COMBINAR" de um kit avisa o ROBÔ DAS LIXAS (tela Criar kits → o catálogo do robô, lib/lixas-catalogo).

   O dono, 31/12/2026: "O passo 2 seria ja comunicar, se o a combinar for selecionado, pra que nosso robô IA saiba qual o produto pai origem, o estoque das variações dele,
   pra qdo uma venda no mlivre acontecer, ja saber q precisa iniciar o robô IA … e fazer o lixas a combinar funcionar" · "pra associar quais sku tinha o a combinar … eu
   passei anúncio por anúncio aqui no claude. Só q seria mto mais facil se eu criando os kits, marcar a variação extra A COMBINAR e o sistema ja saber que tal kit sku já
   é pra ativar o robô". Então:
     · só na empresa do robô (lib/lixas-catalogo › EMPRESA) e só pro administrador: o robô conversa com o cliente, edita o pedido e manda emitir a nota — quem liga é o dono;
     · só a variação extra com "A COMBINAR" no nome: é como o robô reconhece a compra no Mercado Livre (auto-mensagens/mlApi › temVariacaoACombinar);
     · o que o robô precisa saber: o SKU dela, o produto pai de origem, quantas lixas vêm em cada unidade do pai, o total do kit (quantos do pai vão no kit × isso) e
       como chamar o produto na conversa. O estoque de cada grão ele lê no Bling na hora da venda, como sempre;
     · quantas lixas vêm em cada unidade do pai: a sugestão sai do título ("10 X Lixas …", "Kit 10 Lixas …") e do começo do SKU ("10-lisa-125mm-PAI"). Um diz uma coisa e
       o outro, outra, ou nenhum diz: em branco, e a pessoa preenche (número errado aqui é o robô pedindo ao cliente a quantidade errada);
     · antes de ligar, confere que o robô VAI conseguir ler o grão das variações do pai do jeito que ele lê (lixas-combinar/blingProdutos: a lista do produto pai, TODAS as
       variações, o último número do nome ou, sem número no nome, do SKU): variação ativa sem grão que se leia, ou duas com o mesmo grão (ele ficaria com a primeira), não
       liga — e a tela mostra os grãos, pra pessoa ver o que ele vai oferecer;
     · no kit novo, o robô só é avisado DEPOIS de o kit nascer com a variação; não deu pra avisar, o kit fica criado, a tela diz, e o kit que já existe tem o botão;
     · no kit que já existe, a tela mostra se o robô conhece a "A COMBINAR" dele e deixa ligar e desligar o que foi cadastrado pela tela (o que está no código, só lá).
       Ligar lê o kit no Bling de novo (o SKU da variação vem de lá); DESLIGAR não depende do Bling: tem que funcionar com o Bling fora do ar e com o kit já apagado;
   Nada aqui mexe no Bling nem no anúncio: é só o catálogo do robô. */
const CAT = require('./lixas-catalogo'), EXTRA = require('./drive-imagens-kit-extra');

const A_COMBINAR = 'A COMBINAR', SO_ADMIN = 'só o administrador liga ou desliga o robô das lixas', OUTRA = 'o robô das lixas não atende esta empresa';
const objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const filhas = (p) => (p && p.formato === 'V' && Array.isArray(p.variacoes) ? p.variacoes : []).filter((v) => v && v.id);
const atende = (conta) => String(conta == null ? '' : conta).trim().toLowerCase() === CAT.EMPRESA;
/* quem pede pode mexer no robô? → o motivo de não poder, ou null */
const naoPode = (conta, perfil) => (!atende(conta) ? OUTRA : perfil !== 'admin' ? SO_ADMIN : null);
/** O nome da variação extra (só o valor: "A COMBINAR") é dos que o robô reconhece? A mesma regra dele: sem acento, em maiúsculas, contém "A COMBINAR". */
const ehACombinar = (nome) => EXTRA.igual(nome).includes(A_COMBINAR);
/** "GRÃO:A COMBINAR" → "A COMBINAR" (o que não é "característica:valor" → vazio) */
const valorDe = (nomeDaVariacao) => { const p = EXTRA.partes(nomeDaVariacao); return p ? p.valor : ''; };
/* "10", 10 → 10; o resto ("", "1e2", "10,5", 0) → null */
const inteiro = (v) => { const t = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : ''; return /^\d{1,4}$/.test(t) && Number(t) >= 1 && Number(t) <= CAT.MAX_POR_PACOTE ? Number(t) : null; };
const dizer = (sku, e) => 'O robô das lixas conhece a ' + sku + ': o cliente escolhe ' + e.lixas_por_kit + ' lixas, de ' + e.unidades_por_pacote + ' em ' + e.unidades_por_pacote + ', entre os grãos do ' + e.pai_10_lixas_codigo + '.';

/** Quantas lixas vêm em cada unidade do produto pai, quando dá pra dizer → n | null. `itens`: o que o título diz pela regra do kit ("Kit 10 Lixas" → 10; sem certeza, 1). */
function sugerirPorPacote(base, itens) {
  const nome = String((base && base.nome) || ''), sku = String((base && base.codigo) || '').trim();
  const doTitulo = inteiro(itens) > 1 ? inteiro(itens) : inteiro((/^\s*(\d{1,4})\s*x\s/i.exec(nome) || [])[1] || '');
  const doSku = inteiro((/^(\d{1,4})x?-/i.exec(sku) || [])[1] || '');
  if (doTitulo && doSku) return doTitulo === doSku ? doTitulo : null;
  return doTitulo || doSku || null;
}

/** Como o robô pode chamar o produto na conversa, a partir do título do pai: sem a contagem do começo ("10 X Lixas", "Kit 10 Lixas") e sem o grão do fim, até o limite,
    cortado em palavra inteira → texto | '' (a pessoa escreve). É só uma sugestão: o campo é da pessoa. */
function sugerirDescricao(nome) {
  let t = String(nome || '').replace(/\s+/g, ' ').trim();
  /* a contagem só sai quando é contagem mesmo: "10 X …" ou "10 Lixas …" ("125mm Disco" fica inteiro) */
  t = t.replace(/^(?:(?:kit|jogo|conjunto|pacote|pack)\s+)?(?:(?:com|de|c\/)\s*)?\d{1,4}(?:\s*x\s+(?:(?:lixas?|folhas?)\s+(?:de\s+lixa\s+)?)?|\s+(?:lixas?|folhas?)\s+(?:de\s+lixa\s+)?)/i, '').replace(/\s*gr[ãa]os?\s*:.*$/i, '').trim();
  if (t.length > CAT.MAX_DESCRICAO) { const c = t.slice(0, CAT.MAX_DESCRICAO + 1), i = c.lastIndexOf(' '); t = (i > 0 ? c.slice(0, i) : c.slice(0, CAT.MAX_DESCRICAO)).trim(); }
  return t.length >= 3 ? t : '';
}

/** Os grãos que o robô vai ler nas variações do pai → { graos: ['40', '60', …] } (os das ativas, em ordem) | { erro }. `vs`: as variações ativas, já lidas. */
function graosDoPai(base, vs) {
  const ativas = new Set((vs || []).map((v) => String(v.id))), vistos = new Map(), graos = [];
  for (const f of filhas(base)) {
    const ativa = ativas.has(String(f.id)), quem = String(f.codigo || f.id) + (ativa ? '' : ' (inativa)');
    const g = CAT.extrairGrao(f.nome || (f.variacao || {}).nome || '') || CAT.extrairGrao(f.codigo || '');
    if (!g) { if (ativa) return { erro: 'o robô não consegue ler o grão da variação ' + quem + ' do produto pai (ele procura o último número do nome ou do SKU dela)' }; continue; }
    if (vistos.has(g)) return { erro: 'o robô leria o mesmo grão (' + g + ') em duas variações do produto pai: ' + vistos.get(g) + ' e ' + quem };
    vistos.set(g, quem); if (ativa) graos.push(g);
  }
  return graos.length ? { graos: graos.sort((a, b) => Number(a) - Number(b)) } : { erro: 'não achei variação ativa na lista do produto pai' };
}

/** O que a prévia diz do robô na extra de um kit NOVO → null (esta empresa não tem o robô) | { pode: true, porPacote, descricao, graos, max } | { pode: false, motivo } */
function doNovo({ conta, perfil, base, vs, itens }) {
  if (!atende(conta)) return null;
  if (perfil !== 'admin') return { pode: false, motivo: SO_ADMIN };
  const g = graosDoPai(base, vs); if (g.erro) return { pode: false, motivo: g.erro };
  return { pode: true, porPacote: sugerirPorPacote(base, itens), descricao: sugerirDescricao(base.nome), graos: g.graos, max: CAT.MAX_DESCRICAO };
}

/* o que vai pro catálogo, conferido (sem gravar) → { sku, pai, porPacote, lixasPorKit, descricao, graos } | { erro }. Quem chama já conferiu quem pede. */
function plano({ base, vs, vezes }, sku, pedido) {
  const u = inteiro(pedido.porPacote); if (!u) return { erro: 'diga quantas lixas vêm em cada unidade do produto pai (de 1 a ' + CAT.MAX_POR_PACOTE + ')' };
  const g = graosDoPai(base, vs); if (g.erro) return { erro: g.erro };
  const c = CAT.conferir({ sku, pai: base.codigo, lixasPorKit: vezes * u, porPacote: u, descricao: pedido.descricao }); if (c.erro) return { erro: c.erro };
  return { sku: c.sku, pai: c.entrada.pai_10_lixas_codigo, porPacote: u, lixasPorKit: c.entrada.lixas_por_kit, descricao: c.entrada.descricao, graos: g.graos };
}

/** O pedido de avisar o robô que veio junto com a criação do kit → {} (não pediu) | { robo } | { erro }. Confere, ANTES de criar, tudo o que dá pra conferir. */
function doPedido(o, extra, pedido) {
  if (pedido == null) return {};
  if (!objeto(pedido)) return { erro: 'o pedido de avisar o robô das lixas veio de um jeito que não dá pra entender' };
  const np = naoPode(o.conta, o.perfil); if (np) return { erro: 'Robô das lixas: ' + np };
  if (!extra) return { erro: 'pra avisar o robô das lixas, marque a variação extra "A COMBINAR"' };
  if (!ehACombinar(extra.nome)) return { erro: 'o robô das lixas só reconhece a variação com "A COMBINAR" no nome (esta se chama "' + extra.nome + '")' };
  const p = plano(o, extra.k.sku, pedido); if (p.erro) return { erro: 'Robô das lixas: ' + p.erro };
  /* o SKU que já está no catálogo pelo código com OUTROS dados não vai poder ser cadastrado depois: melhor dizer antes de criar o kit */
  const e = CAT.estado(p.sku); if (e.erro) return { erro: 'Robô das lixas: não consegui ler o catálogo dele (' + e.erro + ')' };
  if (e.de === 'codigo' && !(e.estado === 'ligado' && String(e.entrada.pai_10_lixas_codigo) === p.pai && Number(e.entrada.lixas_por_kit) === p.lixasPorKit && Number(e.entrada.unidades_por_pacote) === p.porPacote)) return { erro: 'Robô das lixas: o ' + p.sku + ' já está no catálogo dele, no código, com outros dados (' + CAT.dizer(e.entrada) + ')' };
  return { robo: p };
}

/** Depois de o kit nascer: grava no catálogo → { ok: true, texto } | { erro }. `skuNoBling`: o SKU da extra como o Bling gravou (é o que vai chegar na venda). */
function avisar(robo, skuNoBling, quem) {
  const r = CAT.registrar({ sku: skuNoBling, pai: robo.pai, lixasPorKit: robo.lixasPorKit, porPacote: robo.porPacote, descricao: robo.descricao }, quem);
  return r.erro ? { erro: r.erro } : { ok: true, texto: dizer(r.sku, r.entrada) };
}

/* as extras do kit que o robô reconheceria pelo nome */
const alvos = (extras) => (extras || []).filter((x) => x && x.sku && ehACombinar(valorDe(x.nome)));
const parado = (sku, texto, graos) => ({ sku, estado: 'nao_sei', texto, porPacote: null, descricao: '', graos: graos || null, podeLigar: false, podeDesligar: false, motivo: null, difere: false, max: CAT.MAX_DESCRICAO });

/** O que a tela mostra do robô num kit que JÁ existe → null (empresa sem o robô, ou kit sem extra "A COMBINAR") | { sku, estado: 'ligado' | 'desligado' | 'fora' |
    'nao_sei', texto, porPacote, descricao, graos, podeLigar, podeDesligar, motivo, difere, max }. `extras`: [{ nome, sku }] das variações extras do kit, como o Bling tem. */
function doKit({ conta, perfil, base, vs, vezes, itens }, extras) {
  if (!atende(conta)) return null;
  const alvo = alvos(extras); if (!alvo.length) return null;
  if (alvo.length > 1) return parado(null, 'Este kit tem mais de uma variação extra "A COMBINAR" (' + alvo.map((x) => x.sku).join(', ') + '): o robô das lixas não é ligado por aqui.');
  const sku = String(alvo[0].sku).trim(), e = CAT.estado(sku), admin = perfil === 'admin', g = graosDoPai(base, vs);
  if (e.erro) return parado(sku, 'Não consegui ler o catálogo do robô das lixas agora (' + e.erro + ').', g.graos);
  const en = e.entrada, ligado = e.estado === 'ligado';
  /* o catálogo diz outra coisa do que este kit é (outro pai, ou um total que não é quantos do pai × o que vem em cada um)? */
  const difere = !!en && (String(en.pai_10_lixas_codigo) !== String(base.codigo) || Number(en.lixas_por_kit) !== vezes * Number(en.unidades_por_pacote));
  const naoLiga = !admin ? SO_ADMIN : e.de === 'codigo' ? 'o cadastro dele está no código: só muda lá' : g.erro || CAT.motivoDoSku(sku);
  return { sku, estado: e.estado,
    texto: (ligado ? dizer(sku, en) : e.estado === 'desligado' ? 'O robô das lixas está DESLIGADO pra ' + sku + ' (' + CAT.dizer(en) + ').' : 'O robô das lixas ainda não conhece a ' + sku + '.') + (difere ? ' Isso não bate com este kit (' + vezes + ' x ' + base.codigo + ').' : ''),
    porPacote: (en && !difere && inteiro(Number(en.unidades_por_pacote))) || sugerirPorPacote(base, itens), descricao: (en && String(en.descricao || '').slice(0, CAT.MAX_DESCRICAO)) || sugerirDescricao(base.nome), graos: g.graos || null,
    podeLigar: !naoLiga && (!ligado || difere), podeDesligar: admin && ligado && e.de === 'tela', motivo: ligado && !difere ? null : naoLiga, difere, max: CAT.MAX_DESCRICAO };
}

/** Liga (ou acerta) o robô no kit que já existe → { ok: true } | { erro }. `extras`: as do kit, lidas do Bling agora; `pedido`: { porPacote, descricao }. */
function ligar(o, extras, pedido, quem) {
  const np = naoPode(o.conta, o.perfil); if (np) return { erro: np };
  if (!objeto(pedido)) return { erro: 'o pedido de ligar o robô veio de um jeito que não dá pra entender' };
  const alvo = alvos(extras);
  if (alvo.length !== 1) return { erro: alvo.length ? 'este kit tem mais de uma variação extra "A COMBINAR" no Bling: o robô não é ligado por aqui' : 'este kit não tem a variação extra "A COMBINAR" no Bling' };
  const p = plano(o, String(alvo[0].sku).trim(), pedido); if (p.erro) return { erro: p.erro };
  const r = CAT.registrar({ sku: p.sku, pai: p.pai, lixasPorKit: p.lixasPorKit, porPacote: p.porPacote, descricao: p.descricao }, quem);
  return r.erro ? { erro: r.erro } : { ok: true };
}

/** Desliga o robô pro SKU da variação "A COMBINAR" (o que a tela cadastrou) → { ok: true, sku } | { erro }. Sem o Bling. */
function desligar(quemPede, sku, quem) {
  const np = naoPode(quemPede.conta, quemPede.perfil); if (np) return { erro: np };
  if (typeof sku !== 'string' || !sku.trim()) return { erro: 'diga o SKU da variação "A COMBINAR"' };
  const r = CAT.desligar(sku, quem);
  return r.erro ? { erro: r.erro } : { ok: true, sku: r.sku };
}

module.exports = { A_COMBINAR, atende, ehACombinar, valorDe, sugerirPorPacote, sugerirDescricao, graosDoPai, doNovo, doPedido, avisar, doKit, ligar, desligar };
