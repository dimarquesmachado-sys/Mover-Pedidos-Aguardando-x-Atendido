'use strict';
/* lib/lixas-catalogo.js — o CATÁLOGO do robô das lixas "A COMBINAR", num lugar só: o que está no código (lixas-combinar/lixas-catalogo.json) e o que a tela Criar kits
   cadastrou (em disco: /data/lixas-combinar/catalogo-da-tela.json).

   O catálogo diz ao robô, pelo SKU da variação "A COMBINAR" que o cliente comprou: de qual produto pai saem os grãos, quantas lixas o kit tem e de quantas em quantas o
   cliente escolhe. Até 31/12/2026 ele era só o arquivo do código — e o dono: "Lembro q pra associar quais sku tinha o a combinar, pro robô iniciar a conversa com o cliente
   dentro da area de mensagem do mlivre, eu passei anúncio por anúncio aqui no claude. Só q seria mto mais facil se eu criando os kits, marcar a variação extra A COMBINAR e
   o sistema ja saber que tal kit sku já é pra ativar o robô". Então:
     · o arquivo do código continua valendo como sempre, e ganha de quem repetir o SKU dele em disco (o que está no código só muda no código);
     · o que a tela cadastra vai pra um arquivo no disco do serviço (o /data entra no backup de todo dia), gravado inteiro num temporário e trocado de uma vez, e lido de
       volta antes de dizer que gravou;
     · SÓ entra pela tela o SKU que tem o MARCADOR no nome — "A-COMBINAR", "ACOMBINAR" ou, desde 31/12, "COMBINAR" como um pedaço inteiro ("100-225x275-SECO-COMBINAR":
       o dono, "pra economizar letras"): é o que segura a nota automática (lib/fiscal/lixas-a-combinar reconhece o marcador sem depender deste arquivo, e o marcador é o
       DELE, importado: não há duas regras pra divergirem). Assim a trava da nota não passa a depender de um arquivo em disco — e na LEITURA também: a linha do arquivo
       em disco sem o marcador (alguém editou à mão) não vale, senão o robô conversaria por um SKU que a trava da nota não segura;
     · o cadastro em disco que não deu pra ler NÃO é "ninguém cadastrou": o do código segue valendo sozinho, o erro fica dito, e nada é gravado por cima dele;
     · o nome que o robô usa na conversa (`descricao`) vai na mensagem ao cliente no Mercado Livre ("Sua compra de 100 lixas <descricao>", que tem limite de 350
       letras) e na descrição de cada item do pedido no Bling ("<descricao> GRÃO 80"): pela tela ele é obrigatório e curto (até MAX_DESCRICAO), e nunca é cortado calado;
     · quem lê (o robô) vê o cadastro novo na hora: a leitura guardada é zerada a cada gravação.
   O robô é de UMA empresa (`EMPRESA`), a mesma dona de `lixas-combinar` em config/empresas (o teste cobra). */
const fs = require('fs'), path = require('path');

const ARQ = path.join(__dirname, '..', 'lixas-combinar', 'lixas-catalogo.json');
const EMPRESA = 'girassol';
const { MARCADOR } = require('./fiscal/lixas-a-combinar');   /* o da trava da nota, o mesmo objeto: "A-COMBINAR", "ACOMBINAR" ou "COMBINAR" como um pedaço inteiro do SKU */
const TTL_MS = 60 * 1000, MAX_SKU = 120, MAX_POR_PACOTE = 1000, MAX_LIXAS = 100000, MAX_DESCRICAO = 50;
const arquivoDaTela = () => process.env.LIXAS_CATALOGO_DA_TELA || '/data/lixas-combinar/catalogo-da-tela.json';
const objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const inteiro = (v, max) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= max ? v : null);

let guardado = null, guardadoEm = 0;
const esquecer = () => { guardado = null; guardadoEm = 0; };

/** Um arquivo de catálogo → { catalogo } | { erro }. `podeFaltar`: o arquivo que ainda não existe é um catálogo vazio (ninguém cadastrou). */
function lerArquivo(arq, podeFaltar) {
  let cru;
  try { cru = fs.readFileSync(arq, 'utf8'); } catch (e) { return podeFaltar && e.code === 'ENOENT' ? { catalogo: {} } : { erro: 'não consegui abrir (' + (e.code || e.message) + ')' }; }
  let j; try { j = JSON.parse(cru); } catch (e) { return { erro: 'o conteúdo não é um JSON' }; }
  return objeto(j) && objeto(j.catalogo) ? { catalogo: j.catalogo } : { erro: 'falta a lista "catalogo"' };
}

/** Junta os dois → { catalogo, daTela, completo, erro }. `catalogo`: null quando o do código não pôde ser lido. `completo`: false quando o da tela não pôde ser lido. */
function juntar() {
  const c = lerArquivo(ARQ, false), t = lerArquivo(arquivoDaTela(), true);
  if (c.erro) return { catalogo: null, daTela: {}, completo: false, erro: 'o catálogo das lixas no código: ' + c.erro };
  const daTela = {};
  if (!t.erro) for (const [sku, e] of Object.entries(t.catalogo)) if (objeto(e) && MARCADOR.test(sku) && !tem(c.catalogo, sku)) daTela[sku] = e;
  return { catalogo: Object.assign({}, daTela, c.catalogo), daTela, completo: !t.erro, erro: t.erro ? 'o cadastro das lixas feito pela tela: ' + t.erro : null };
}

/** O catálogo de agora (guardado por 1 minuto; uma gravação zera). O erro é dito no log uma vez por leitura, não a cada consulta. Sem o do CÓDIGO nada fica guardado:
    a próxima consulta tenta de novo (como o robô sempre fez). */
function ler() {
  const agora = Date.now(); if (guardado && agora - guardadoEm < TTL_MS) return guardado;
  const r = juntar(); if (r.erro) console.error('[lixas-catalogo] ' + r.erro);
  if (r.catalogo) { guardado = r; guardadoEm = agora; }
  return r;
}

/** Como o SKU está no catálogo → { estado: 'ligado' | 'desligado' | 'fora', de: 'codigo' | 'tela' | null, entrada } | { erro } (não deu pra ler: não se diz "fora"). */
function estado(sku) {
  const r = ler(), s = String(sku == null ? '' : sku).trim();
  if (!r.catalogo) return { erro: r.erro };
  if (tem(r.catalogo, s)) { const e = r.catalogo[s]; return { estado: e.ativo ? 'ligado' : 'desligado', de: tem(r.daTela, s) ? 'tela' : 'codigo', entrada: e }; }
  return r.completo ? { estado: 'fora', de: null, entrada: null } : { erro: r.erro };
}

/** O número do grão numa variação, como o robô lê: o último número do texto ("GRÃO:g24" → "24", "10-lisa-125mm-80" → "80"). Uma definição só, a de lixas-combinar/blingProdutos. */
function extrairGrao(str) {
  if (!str) return null;
  const ms = String(str).match(/(\d+)/g);
  return ms && ms.length ? ms[ms.length - 1] : null;
}

/* a mesma coisa pro robô: o pai, o total e o pacote (a descrição é só o nome na conversa) */
const mesma = (e, n) => String(e.pai_10_lixas_codigo || '') === n.pai_10_lixas_codigo && Number(e.lixas_por_kit) === n.lixas_por_kit && Number(e.unidades_por_pacote) === n.unidades_por_pacote;
const dizer = (e) => 'pai ' + e.pai_10_lixas_codigo + ', ' + e.lixas_por_kit + ' lixas, de ' + e.unidades_por_pacote + ' em ' + e.unidades_por_pacote;

/** O SKU da variação "A COMBINAR" pode entrar pela tela? → o motivo de não poder, ou null. */
function motivoDoSku(sku) {
  const s = String(sku == null ? '' : sku).trim();
  if (!s || s.length > MAX_SKU || /[\r\n]/.test(s)) return 'o SKU da variação "A COMBINAR" não serve';
  if (!MARCADOR.test(s)) return 'o SKU ' + s + ' não tem "COMBINAR" no nome: é esse pedaço que segura a nota automática do pedido até o robô acertar os grãos. Use um SKU com ele (ex.: ' + s + '-COMBINAR ou ' + s + '-A-COMBINAR)';
  return null;
}

/** O que a tela quer cadastrar serve? → { sku, entrada } | { erro }. Não lê nem grava. */
function conferir({ sku, pai, lixasPorKit, porPacote, descricao }) {
  const s = String(sku == null ? '' : sku).trim(), p = String(pai == null ? '' : pai).trim(), ruim = motivoDoSku(s);
  if (ruim) return { erro: ruim };
  if (!p || p.length > MAX_SKU || /[\r\n]/.test(p)) return { erro: 'o SKU do produto pai não serve' };
  if (p.toUpperCase() === s.toUpperCase()) return { erro: 'o produto pai e a variação "A COMBINAR" não podem ter o mesmo SKU' };
  const u = inteiro(porPacote, MAX_POR_PACOTE), n = inteiro(lixasPorKit, MAX_LIXAS);
  if (!u) return { erro: 'diga quantas lixas vêm em cada unidade do produto pai (de 1 a ' + MAX_POR_PACOTE + ')' };
  if (!n) return { erro: 'o total de lixas do kit (' + lixasPorKit + ') não serve: de 1 a ' + MAX_LIXAS };
  if (n % u) return { erro: 'o total de lixas do kit (' + n + ') tem que ser um múltiplo do que vem em cada unidade do produto pai (' + u + ')' };
  const d = String(descricao == null ? '' : descricao).replace(/\s+/g, ' ').trim();
  if (!d) return { erro: 'diga como o robô chama este produto na conversa com o cliente (ex.: 7 polegadas Lisa)' };
  if (d.length > MAX_DESCRICAO) return { erro: 'o nome que o robô usa na conversa tem ' + d.length + ' letras: cabe até ' + MAX_DESCRICAO + ' (ele vai na mensagem ao cliente, que é curta)' };
  return { sku: s, entrada: { descricao: d, pai_10_lixas_codigo: p, lixas_por_kit: n, unidades_por_pacote: u, ativo: true } };
}

/* lê os dois arquivos AGORA (sem a leitura guardada) pra gravar → { codigo, tela } | { erro } */
function praGravar() {
  const c = lerArquivo(ARQ, false); if (c.erro) return { erro: 'não consegui ler o catálogo das lixas no código (' + c.erro + '): não gravei' };
  const t = lerArquivo(arquivoDaTela(), true); if (t.erro) return { erro: 'o cadastro das lixas feito pela tela não pôde ser lido (' + t.erro + '): não gravei por cima dele' };
  return { codigo: c.catalogo, tela: t.catalogo };
}
/* grava o arquivo da tela inteiro: num temporário, trocado de uma vez, e lido de volta */
function gravar(tela, sku, espera) {
  const arq = arquivoDaTela(), tmp = arq + '.tmp-' + process.pid;
  try {
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify({ catalogo: tela }, null, 2) + '\n');
    fs.renameSync(tmp, arq);
  } catch (e) { try { fs.unlinkSync(tmp); } catch (x) { /* não chegou a existir */ } esquecer(); return 'não consegui gravar o cadastro das lixas no disco (' + (e.code || e.message) + ')'; }
  esquecer();
  const de = lerArquivo(arq, false);
  if (de.erro || !objeto(de.catalogo[sku]) || !mesma(de.catalogo[sku], espera) || !!de.catalogo[sku].ativo !== !!espera.ativo) return 'gravei o cadastro das lixas, mas ao ler de volta ele não está como devia';
  return null;
}

/** Cadastra (ou acerta, ou religa) o SKU pela tela → { ok: true, sku, entrada, de, novo } | { erro }. O que está no código não muda por aqui. */
function registrar(pedido, quem) {
  const c = conferir(pedido || {}); if (c.erro) return { erro: c.erro };
  const l = praGravar(); if (l.erro) return { erro: l.erro };
  if (tem(l.codigo, c.sku)) {
    const e = l.codigo[c.sku];
    if (objeto(e) && e.ativo && mesma(e, c.entrada)) return { ok: true, sku: c.sku, entrada: e, de: 'codigo', novo: false };
    return { erro: 'o ' + c.sku + ' já está no catálogo do robô, no código, com outros dados (' + (objeto(e) ? dizer(e) + (e.ativo ? '' : ', desligado') : 'ilegíveis') + '): aqui não dá pra mudar' };
  }
  const antes = objeto(l.tela[c.sku]) ? l.tela[c.sku] : null;
  const entrada = Object.assign({}, c.entrada, { cadastrado_por: String(quem || '').slice(0, 80), cadastrado_em: new Date().toISOString() });
  const falhou = gravar(Object.assign({}, l.tela, { [c.sku]: entrada }), c.sku, entrada); if (falhou) return { erro: falhou };
  console.log('[lixas-catalogo] ' + quem + (antes ? ' acertou' : ' cadastrou') + ' ' + c.sku + ' no robô: ' + dizer(entrada));
  return { ok: true, sku: c.sku, entrada, de: 'tela', novo: !antes };
}

/** Desliga o SKU que a tela cadastrou (fica no catálogo, inativo: o robô não conversa por ele, e o SKU segue reconhecido) → { ok: true, sku, entrada } | { erro }. */
function desligar(sku, quem) {
  const s = String(sku == null ? '' : sku).trim(); if (!s) return { erro: 'diga o SKU' };
  const l = praGravar(); if (l.erro) return { erro: l.erro };
  if (tem(l.codigo, s)) return { erro: 'o ' + s + ' está no catálogo do robô pelo código: quem desliga é uma mudança no código' };
  if (!objeto(l.tela[s])) return { erro: 'o ' + s + ' não está no catálogo do robô' };
  const entrada = Object.assign({}, l.tela[s], { ativo: false, desligado_por: String(quem || '').slice(0, 80), desligado_em: new Date().toISOString() });
  const falhou = gravar(Object.assign({}, l.tela, { [s]: entrada }), s, entrada); if (falhou) return { erro: falhou };
  console.log('[lixas-catalogo] ' + quem + ' desligou ' + s + ' no robô');
  return { ok: true, sku: s, entrada };
}

module.exports = { ARQ, EMPRESA, MARCADOR, MAX_POR_PACOTE, MAX_DESCRICAO, arquivoDaTela, ler, estado, motivoDoSku, conferir, registrar, desligar, extrairGrao, dizer, esquecer };
