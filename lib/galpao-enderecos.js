'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-enderecos.js — ENDEREÇOS DO GALPÃO (30/11/2026, pedido do dono pra contagem que começa em 01/12)

   O dono: "a gente tem a localização que eles fizeram, mas é bem fraca, não segue algo logístico real — tipo prateleira do
   fundo 1, corredor 1, palete 1. A gente tem que começar a usar a escrita de galpão padrão." E: "a gente vai localizar sem
   repetir nome, e cada rua já vai ser diferente" (a GOOD vira Girassol em 01/01/2027; hoje dividem o galpão, separadas).

   O PADRÃO (endereçamento de WMS): RUA → PRÉDIO → NÍVEL → APARTAMENTO, sempre as QUATRO partes, com hífen e dois dígitos
   (o dono, 30/11: "A-01-01-01 lendo assim é mais fácil pra mim"; é o formato que qualquer WMS importa em 4 colunas).
     A-03-02-01 = rua A, prédio (vão/coluna) 03, nível 02, apartamento 01
     · NÍVEL: o mais BAIXO é 01, em tudo — o chão do porta-palete e a prateleira encostada no chão da estante (o dono:
       "tudo mais embaixo é 1… fica tudo mais fácil pro estoquista assimilar"; misturar 0 e 1 confundia);
     · APARTAMENTO: contando da ESQUERDA de quem olha a estrutura — 01 é o da esquerda, sempre, venha de onde vier (o
       dono, 30/11); prateleira sem divisória = apartamento 01 (nunca "sem": um formato só).
   Rua: 1 ou 2 letras · prédio, nível e apartamento: 01–99.
   O código de barras leva o prefixo LOC- (LOC-A-03-02-01): o leitor nunca confunde endereço com EAN/SKU, e só letras,
   dígitos e hífen — símbolo muda conforme o teclado do leitor.
   O formato antigo (A03-2-1, com o chão 0) NÃO é lido: o nível mudou de sentido, e ler a etiqueta velha como nova
   apontaria a posição de cima. Etiqueta antiga = reimprimir.

   O cadastro é UM SÓ pro galpão (não por empresa): o endereço é físico, e o nome não se repete entre as empresas. Fica
   em /data (o disco do serviço), como o canário dos módulos.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const arquivoExiste = require('./arquivo-existe');   /* (29/12: o disco que falha não é "não existe") */
const path = require('path');

const ARQUIVO = () => process.env.GALPAO_ENDERECOS_FILE || '/data/galpao-enderecos.json';
const PREFIXO_BARRAS = 'LOC-';
const MAX_LOTE = 400;          /* um lote de etiquetas por vez: uma rua inteira cabe; um erro de digitação não gera 10 mil */
const MAX_TOTAL = 20000;       /* trava de tamanho do cadastro */
const TIPOS = ['palete', 'estante'];

/* o hífen depois da rua é OBRIGATÓRIO (é o que separa o formato novo do antigo "A03-2-1"); os números aceitam 1 ou 2
   dígitos (quem digita "a-3-1-1" quer A-03-01-01) */
const RE = /^([A-Z]{1,2})-(\d{1,2})-(\d{1,2})-(\d{1,2})$/;
/* o formato de antes de 30/11 (A03-2-1, E05-3): só pra dizer "etiqueta antiga — reimprima" em vez de "inválido" seco */
const RE_ANTIGO = /^([A-Z]{1,2})\d{2}-\d(?:-[1-9])?$/;
function antigo(txt) {
  let s = String(txt == null ? '' : txt).trim().toUpperCase();
  if (s.indexOf(PREFIXO_BARRAS) === 0) s = s.slice(PREFIXO_BARRAS.length);
  return RE_ANTIGO.test(s);
}

/* o código de barras CURTO da etiqueta pequena da bandeja (01/12 — 4×2,5 cm, onde o LOC-A-03-02-01 não cabe com a barra
   grossa): LOC-A030201, sempre 2 dígitos em cada parte. Só vale COM o LOC- na frente: sem ele, "AB123456" é SKU, não
   endereço */
const RE_CURTO = /^([A-Z]{1,2})(\d{2})(\d{2})(\d{2})$/;

/* aceita "A-03-02-01", "a-3-2-1", " LOC-A-03-02-01 ", "LOC-A030201" → { codigo, rua, predio, nivel, apto } | null */
function ler(txt) {
  let s = String(txt == null ? '' : txt).trim().toUpperCase();
  const comPrefixo = s.indexOf(PREFIXO_BARRAS) === 0;
  if (comPrefixo) s = s.slice(PREFIXO_BARRAS.length);
  const m = RE.exec(s) || (comPrefixo ? RE_CURTO.exec(s) : null);
  if (!m) return null;
  const e = { rua: m[1], predio: Number(m[2]), nivel: Number(m[3]), apto: Number(m[4]) };
  /* 22/12 — o PRÉDIO 00 vale (o C-00: o palete no chão ANTES do C-01, com o galpão inteiro já etiquetado — lib/galpao-planta, `zero`):
     só existe o que está na planta/no cadastro; o nível e o apartamento continuam de 01 em diante */
  if (e.predio < 0 || e.nivel < 1 || e.apto < 1) return null;
  e.codigo = formatar(e);
  return e;
}

const dois = (n) => String(n).padStart(2, '0');
function formatar(e) {
  return String(e.rua).toUpperCase() + '-' + dois(e.predio) + '-' + dois(e.nivel) + '-' + dois(e.apto);
}

function codigoBarras(codigo) { const e = ler(codigo); return e ? PREFIXO_BARRAS + e.codigo : null; }

/* a seta diz onde está o produto em relação à etiqueta, que vai na viga (longarina) EMBAIXO da posição: o palete fica em
   cima → ▲. No CHÃO do porta-palete (o nível 01) não há viga embaixo: a etiqueta vai na primeira viga acima → ▼.
   Estante: a etiqueta vai na borda da prateleira → ▲. */
function seta(tipo, nivel) { return (tipo === 'palete' && Number(nivel) === 1) ? 'baixo' : 'cima'; }

function inteiro(v) { const n = Number(v); return Number.isInteger(n) ? n : NaN; }

/* a faixa que o estoquista pede na tela → { ok, enderecos:[{codigo,…}] } | { ok:false, erro } */
function gerarFaixa(f) {
  const o = f || {};
  const tipo = TIPOS.indexOf(o.tipo) >= 0 ? o.tipo : null;
  if (!tipo) return { ok: false, erro: 'escolha porta-palete ou estante' };
  const rua = String(o.rua == null ? '' : o.rua).trim().toUpperCase();
  if (!/^[A-Z]{1,2}$/.test(rua)) return { ok: false, erro: 'a rua é 1 ou 2 letras (A, B… ou AA)' };
  const pDe = inteiro(o.predioDe), pAte = inteiro(o.predioAte == null || o.predioAte === '' ? o.predioDe : o.predioAte);
  if (!(pDe >= 0 && pAte <= 99 && pDe <= pAte)) return { ok: false, erro: 'prédio de 00 a 99, e o "até" não pode ser menor que o "de"' };   /* (22/12: o 00 — o C-00) */
  const nDe = inteiro(o.nivelDe), nAte = inteiro(o.nivelAte == null || o.nivelAte === '' ? o.nivelDe : o.nivelAte);
  if (!(nDe >= 1 && nAte <= 99 && nDe <= nAte)) return { ok: false, erro: 'nível de 01 (o mais baixo — o chão do porta-palete, a prateleira de baixo da estante) a 99, e o "até" não pode ser menor que o "de"' };
  const aptos = inteiro(o.aptos == null || o.aptos === '' ? 1 : o.aptos);
  if (!(aptos >= 1 && aptos <= 99)) return { ok: false, erro: 'apartamentos por nível: de 1 (prateleira sem divisória) a 99' };
  const lado = o.lado === 'impar' || o.lado === 'par' ? o.lado : 'todos';
  /* (22/12, Codex #1463) O LADO DO PRÉDIO É O DA PLANTA quando ela conhece o prédio (`o.ladoDe(rua, prédio)` → 'impar' | 'par' | nada —
     quem passa é a rota, lib/checkout/rotas-enderecos): o C-00 é do lado ESQUERDO (ímpar) da rua C, e pela conta 0 é par — a faixa do
     lado esquerdo deixava ele de fora e a do direito imprimia a etiqueta dele. O prédio que a planta não conhece: pela conta */
  const ladoDe = (p) => { let l = null; if (typeof o.ladoDe === 'function') { try { l = o.ladoDe(rua, p); } catch (e) { l = null; } } return l === 'impar' || l === 'par' ? l : p % 2 === 0 ? 'par' : 'impar'; };
  const lista = [];
  for (let p = pDe; p <= pAte; p++) {
    if (lado !== 'todos' && ladoDe(p) !== lado) continue;
    for (let n = nDe; n <= nAte; n++) {
      for (let a = 1; a <= aptos; a++) lista.push({ rua, predio: p, nivel: n, apto: a });
      if (lista.length > MAX_LOTE) return { ok: false, erro: 'mais de ' + MAX_LOTE + ' etiquetas de uma vez — gere por partes (ex.: alguns prédios por vez)' };
    }
  }
  if (!lista.length) return { ok: false, erro: 'a faixa não gerou nenhum endereço (confira o lado par/ímpar)' };
  return { ok: true, enderecos: lista.map((e) => Object.assign(e, { codigo: formatar(e), tipo, seta: seta(tipo, e.nivel) })) };
}

/* ── o cadastro ── */
function lerCadastro() {
  try {
    const f = ARQUIVO();
    if (!arquivoExiste(f)) return { enderecos: {} };
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    /* 21/12 (auditoria do Codex A007 — "cadastro e contagem confirmam gravações que desaparecem na releitura"): o arquivo que EXISTE
       tem que ser o mapa por endereço ({ enderecos: { código: … } }). Antes, `enderecos` como lista ([]) passava (o endereço novo era
       gravado como propriedade da lista, que o JSON não guarda — "cadastrado" e sumia) e o arquivo sem a coleção virava cadastro
       novo (por cima do que havia). Agora o fora do formato é ILEGÍVEL (null): ninguém grava por cima; o vazio é só o que não existe */
    const mapa = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    return mapa(d) && mapa(d.enderecos) ? d : null;
  } catch (e) { return null; }   /* arquivo ilegível: NÃO é "vazio" — quem grava recusa, pra não apagar o que existe */
}
function gravarCadastro(d) {
  const f = ARQUIVO();
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const tmp = f + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(d));
    fs.renameSync(tmp, f);   /* troca inteira: queda no meio não deixa o cadastro pela metade */
    return true;
  } catch (e) { return false; }
}

/* A ESTRUTURA NÃO MUDA POR CIMA DO QUE JÁ FOI COLADO: um prédio é porta-palete OU estante (a seta, a placa da coluna e a
   etiqueta dependem disso). Faixa que contradiz o cadastro é RECUSADA antes de imprimir — imprimir "o novo" deixaria a
   etiqueta colada diferente do cadastro (e da reimpressão). (Desde 30/11 todo endereço tem apartamento — a regra "um
   nível tem apartamentos OU não" deixou de existir.) Cadastro no formato antigo não conta: não é lido. → mensagens */
function conflitosCom(d, enderecos) {
  const predio = {};
  for (const x of Object.values(d.enderecos)) {
    const e = ler(x && x.codigo);
    if (!e) continue;
    const kp = e.rua + '-' + dois(e.predio);
    if (!predio[kp] && TIPOS.indexOf(x.tipo) >= 0) predio[kp] = x.tipo;
  }
  const msgs = [], visto = new Set();
  for (const x of enderecos || []) {
    const e = ler(x && x.codigo);
    if (!e) continue;
    const kp = e.rua + '-' + dois(e.predio), t = TIPOS.indexOf(x.tipo) >= 0 ? x.tipo : 'palete';
    if (predio[kp] && predio[kp] !== t && !visto.has(kp)) {
      visto.add(kp);
      msgs.push('o prédio ' + kp + ' já está cadastrado como ' + (predio[kp] === 'estante' ? 'ESTANTE' : 'PORTA-PALETE'));
    }
  }
  return msgs;
}
function mensagemConflito(msgs) {
  return msgs.slice(0, 5).join('; ') + (msgs.length > 5 ? ' (e mais ' + (msgs.length - 5) + ')' : '') +
    ' — nada foi impresso nem cadastrado. Gere com a mesma estrutura do que já está colado, ou use outro prédio/rua.';
}

/* a prévia: a faixa bate com o cadastro? → { ok:true } | { ok:false, erro, conflitos } */
function conferir(enderecos) {
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro de endereços' };
  const c = conflitosCom(d, enderecos);
  return c.length ? { ok: false, erro: mensagemConflito(c), conflitos: c } : { ok: true };
}

/* registra os endereços (o que já existe fica como está) → { ok, novos, ja } | { ok:false, erro, conflitos? } */
function registrar(enderecos, quem, agora) {
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro de endereços — nada foi gravado' };
  const c = conflitosCom(d, enderecos);
  if (c.length) return { ok: false, erro: mensagemConflito(c), conflitos: c };
  let novos = 0, ja = 0;
  for (const x of enderecos || []) {
    const e = ler(x && x.codigo);
    if (!e) continue;
    if (d.enderecos[e.codigo]) { ja++; continue; }
    if (Object.keys(d.enderecos).length >= MAX_TOTAL) return { ok: false, erro: 'o cadastro chegou no limite de ' + MAX_TOTAL + ' endereços' };
    const tipo = TIPOS.indexOf(x.tipo) >= 0 ? x.tipo : 'palete';
    d.enderecos[e.codigo] = { codigo: e.codigo, rua: e.rua, predio: e.predio, nivel: e.nivel, apto: e.apto, tipo,
      criado_em: new Date(agora == null ? Date.now() : agora).toISOString(), criado_por: String(quem || '').slice(0, 60) || null };
    novos++;
  }
  if (novos && !gravarCadastro(d)) return { ok: false, erro: 'não consegui gravar o cadastro de endereços' };
  return { ok: true, novos, ja };
}

/* lista em ordem de rua/prédio/nível/apto (opcional: só uma rua) → { ok, enderecos } | { ok:false, erro } */
function listar(rua) {
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro de endereços' };
  const r = rua ? String(rua).trim().toUpperCase() : '';
  /* o cadastro no formato antigo (antes de 30/11) não aparece: a etiqueta dele não vale mais */
  const l = Object.values(d.enderecos).filter((e) => e && ler(e.codigo) && ler(e.codigo).codigo === e.codigo && (!r || e.rua === r));
  l.sort((a, b) => (a.rua < b.rua ? -1 : a.rua > b.rua ? 1 : 0) || a.predio - b.predio || a.nivel - b.nivel || (a.apto || 0) - (b.apto || 0));
  return { ok: true, enderecos: l.map((e) => Object.assign({}, e, { seta: seta(e.tipo, e.nivel) })) };
}

function buscar(codigo) {
  const e = ler(codigo);
  /* "inválido" na mensagem é o que a rota usa pra responder 400 (erro do pedido, não do servidor) */
  if (!e && antigo(codigo)) return { ok: false, erro: 'etiqueta do formato antigo — endereço inválido desde 30/11: reimprima em 🏷️ Endereços (agora é A-03-02-01)' };
  if (!e) return { ok: false, erro: 'endereço inválido (ex.: A-03-02-01)' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro de endereços' };
  const x = d.enderecos[e.codigo];
  return x ? { ok: true, endereco: Object.assign({}, x, { seta: seta(x.tipo, x.nivel) }) } : { ok: true, endereco: null, codigo: e.codigo };
}

module.exports = { ler, antigo, formatar, codigoBarras, seta, gerarFaixa, conferir, registrar, listar, buscar, PREFIXO_BARRAS, MAX_LOTE, MAX_TOTAL, TIPOS };
