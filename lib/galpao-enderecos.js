'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-enderecos.js — ENDEREÇOS DO GALPÃO (30/11/2026, pedido do dono pra contagem que começa em 01/12)

   O dono: "a gente tem a localização que eles fizeram, mas é bem fraca, não segue algo logístico real — tipo prateleira do
   fundo 1, corredor 1, palete 1. A gente tem que começar a usar a escrita de galpão padrão." E: "a gente vai localizar sem
   repetir nome, e cada rua já vai ser diferente" (a GOOD vira Girassol em 01/01/2027; hoje dividem o galpão, separadas).

   O PADRÃO (endereçamento de WMS): RUA → PRÉDIO → NÍVEL → APARTAMENTO.
     A03-2-1 = rua A, prédio (vão/coluna) 03, nível 2 (0 = chão), apartamento 1 (o palete da esquerda; 2 = o da direita)
     E05-3   = rua E, prédio (módulo da estante) 05, nível (prateleira) 3 — sem apartamento quando a prateleira é uma só
   Rua: 1 ou 2 letras · prédio: 01–99 · nível: 0–9 · apartamento: 1–9 (opcional).
   O código de barras leva o prefixo LOC- (LOC-A03-2-1): o leitor nunca confunde endereço com EAN/SKU, e só letras,
   dígitos e hífen — símbolo muda conforme o teclado do leitor.

   O cadastro é UM SÓ pro galpão (não por empresa): o endereço é físico, e o nome não se repete entre as empresas. Fica
   em /data (o disco do serviço), como o canário dos módulos.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');

const ARQUIVO = () => process.env.GALPAO_ENDERECOS_FILE || '/data/galpao-enderecos.json';
const PREFIXO_BARRAS = 'LOC-';
const MAX_LOTE = 400;          /* um lote de etiquetas por vez: uma rua inteira cabe; um erro de digitação não gera 10 mil */
const MAX_TOTAL = 20000;       /* trava de tamanho do cadastro */
const TIPOS = ['palete', 'estante'];

const RE = /^([A-Z]{1,2})(\d{2})-(\d)(?:-([1-9]))?$/;

/* aceita "A03-2-1", "a03-2-1", " LOC-A03-2-1 " → { codigo, rua, predio, nivel, apto } | null */
function ler(txt) {
  let s = String(txt == null ? '' : txt).trim().toUpperCase();
  if (s.indexOf(PREFIXO_BARRAS) === 0) s = s.slice(PREFIXO_BARRAS.length);
  const m = RE.exec(s);
  if (!m) return null;
  const predio = Number(m[2]);
  if (predio < 1) return null;
  const e = { rua: m[1], predio, nivel: Number(m[3]), apto: m[4] ? Number(m[4]) : null };
  e.codigo = formatar(e);
  return e;
}

function formatar(e) {
  return String(e.rua).toUpperCase() + String(e.predio).padStart(2, '0') + '-' + e.nivel + (e.apto ? '-' + e.apto : '');
}

function codigoBarras(codigo) { const e = ler(codigo); return e ? PREFIXO_BARRAS + e.codigo : null; }

/* a seta diz onde está o produto em relação à etiqueta, que vai na viga (longarina) EMBAIXO da posição: o palete fica em
   cima → ▲. No CHÃO do porta-palete não há viga embaixo: a etiqueta vai na primeira viga acima → ▼. Estante: a etiqueta
   vai na borda da prateleira → ▲. */
function seta(tipo, nivel) { return (tipo === 'palete' && Number(nivel) === 0) ? 'baixo' : 'cima'; }

function inteiro(v) { const n = Number(v); return Number.isInteger(n) ? n : NaN; }

/* a faixa que o estoquista pede na tela → { ok, enderecos:[{codigo,…}] } | { ok:false, erro } */
function gerarFaixa(f) {
  const o = f || {};
  const tipo = TIPOS.indexOf(o.tipo) >= 0 ? o.tipo : null;
  if (!tipo) return { ok: false, erro: 'escolha porta-palete ou estante' };
  const rua = String(o.rua == null ? '' : o.rua).trim().toUpperCase();
  if (!/^[A-Z]{1,2}$/.test(rua)) return { ok: false, erro: 'a rua é 1 ou 2 letras (A, B… ou AA)' };
  const pDe = inteiro(o.predioDe), pAte = inteiro(o.predioAte == null || o.predioAte === '' ? o.predioDe : o.predioAte);
  if (!(pDe >= 1 && pAte <= 99 && pDe <= pAte)) return { ok: false, erro: 'prédio de 01 a 99, e o "até" não pode ser menor que o "de"' };
  const nDe = inteiro(o.nivelDe), nAte = inteiro(o.nivelAte == null || o.nivelAte === '' ? o.nivelDe : o.nivelAte);
  if (!(nDe >= 0 && nAte <= 9 && nDe <= nAte)) return { ok: false, erro: 'nível de 0 (chão) a 9, e o "até" não pode ser menor que o "de"' };
  const aptos = inteiro(o.aptos == null || o.aptos === '' ? 0 : o.aptos);
  if (!(aptos >= 0 && aptos <= 9)) return { ok: false, erro: 'apartamentos por nível: 0 (sem) a 9' };
  const lado = o.lado === 'impar' || o.lado === 'par' ? o.lado : 'todos';
  const lista = [];
  for (let p = pDe; p <= pAte; p++) {
    if (lado === 'impar' && p % 2 === 0) continue;
    if (lado === 'par' && p % 2 === 1) continue;
    for (let n = nDe; n <= nAte; n++) {
      if (!aptos) lista.push({ rua, predio: p, nivel: n, apto: null });
      else for (let a = 1; a <= aptos; a++) lista.push({ rua, predio: p, nivel: n, apto: a });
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
    if (!fs.existsSync(f)) return { enderecos: {} };
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    return d && d.enderecos && typeof d.enderecos === 'object' ? d : { enderecos: {} };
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
   etiqueta dependem disso), e um nível tem apartamentos OU não (A01-1 e A01-1-1 juntos seriam duas etiquetas pro mesmo
   lugar). Faixa que contradiz o cadastro é RECUSADA antes de imprimir — imprimir "o novo" deixaria a etiqueta colada
   diferente do cadastro (e da reimpressão). → lista de mensagens ([] = pode) */
function conflitosCom(d, enderecos) {
  const predio = {}, nivel = {};
  for (const x of Object.values(d.enderecos)) {
    const e = ler(x && x.codigo);
    if (!e) continue;
    const kp = e.rua + String(e.predio).padStart(2, '0');
    if (!predio[kp] && TIPOS.indexOf(x.tipo) >= 0) predio[kp] = x.tipo;
    const kn = kp + '-' + e.nivel;
    if (!nivel[kn]) nivel[kn] = e.apto ? 'com' : 'sem';
  }
  const msgs = [], visto = new Set();
  for (const x of enderecos || []) {
    const e = ler(x && x.codigo);
    if (!e) continue;
    const kp = e.rua + String(e.predio).padStart(2, '0'), t = TIPOS.indexOf(x.tipo) >= 0 ? x.tipo : 'palete';
    if (predio[kp] && predio[kp] !== t && !visto.has(kp)) {
      visto.add(kp);
      msgs.push('o prédio ' + kp + ' já está cadastrado como ' + (predio[kp] === 'estante' ? 'ESTANTE' : 'PORTA-PALETE'));
    }
    const kn = kp + '-' + e.nivel, a = e.apto ? 'com' : 'sem';
    if (nivel[kn] && nivel[kn] !== a && !visto.has(kn)) {
      visto.add(kn);
      msgs.push('o nível ' + kn + ' já está cadastrado ' + (nivel[kn] === 'com' ? 'COM' : 'SEM') + ' apartamentos');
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
  const l = Object.values(d.enderecos).filter((e) => !r || e.rua === r);
  l.sort((a, b) => (a.rua < b.rua ? -1 : a.rua > b.rua ? 1 : 0) || a.predio - b.predio || a.nivel - b.nivel || (a.apto || 0) - (b.apto || 0));
  return { ok: true, enderecos: l.map((e) => Object.assign({}, e, { seta: seta(e.tipo, e.nivel) })) };
}

function buscar(codigo) {
  const e = ler(codigo);
  if (!e) return { ok: false, erro: 'endereço inválido (ex.: A03-2-1)' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro de endereços' };
  const x = d.enderecos[e.codigo];
  return x ? { ok: true, endereco: Object.assign({}, x, { seta: seta(x.tipo, x.nivel) }) } : { ok: true, endereco: null, codigo: e.codigo };
}

module.exports = { ler, formatar, codigoBarras, seta, gerarFaixa, conferir, registrar, listar, buscar, PREFIXO_BARRAS, MAX_LOTE, MAX_TOTAL, TIPOS };
