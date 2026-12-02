'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-migrar-ruas.js — A TROCA ÚNICA DOS ENDEREÇOS DAS RUAS L, M E N (02/12/2026, PR #1084)

   O caso: a planta (lib/galpao-planta) renomeou as ruas — a L de antes virou a M, a M de antes virou a N, e o fundo da L de
   antes (L-08 e L-10, as estantes que o estoquista tinha marcado errado) virou a L nova (L-03 e L-05). O Codex (P1): quem
   já contou estoque nesses endereços ficaria com a contagem presa ao nome VELHO — "M-01-01-01" passaria a mostrar o que
   estava na estante que agora é N-01, e a N-01 apareceria vazia. Reimprimir etiqueta não corrige o que já foi salvo.

   A TROCA (todas ao mesmo tempo, sem passar por endereço intermediário — por isso não há colisão entre elas):
     L-01…L-06 → M-01…M-06 · M-01…M-06 → N-01…N-06 · L-08 → L-03 · L-10 → L-05
   Vale pra rua + prédio (todos os níveis e apartamentos vão junto: 'L-02-03-01' → 'M-02-03-01').

   COLISÃO: se um endereço que NÃO está na troca já ocupa o nome de destino (ex.: um N-02 que já existia), nada é
   trocado — a função devolve o motivo e quem chamou deixa o arquivo como está (e tenta de novo no próximo uso).

   QUEM USA: lib/galpao-estoque (a contagem de cada empresa: posições, "não está aqui", "contado zero", os registros de
   desfazer e o registro curto `mov`) e lib/galpao-enderecos (o cadastro único do galpão). Cada arquivo leva o selo
   `migracoes.ruas_lmn_2026_12_02` quando a troca é feita — rodar de novo não troca nada (senão a L viraria M, e a M, N).
   O histórico (galpao-estoque-historico.jsonl) só é acrescentado, nunca reescrito: as linhas dele ficam com o nome da
   época em que o lançamento foi feito.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const SELO = 'ruas_lmn_2026_12_02';
const RE = /^([A-Z]{1,2})-(\d{2})-(\d{2})-(\d{2})$/;

/* rua+prédio de antes → rua+prédio de agora */
const TROCA = {
  'L-01': 'M-01', 'L-02': 'M-02', 'L-03': 'M-03', 'L-04': 'M-04', 'L-05': 'M-05', 'L-06': 'M-06',
  'M-01': 'N-01', 'M-02': 'N-02', 'M-03': 'N-03', 'M-04': 'N-04', 'M-05': 'N-05', 'M-06': 'N-06',
  'L-08': 'L-03', 'L-10': 'L-05',
};

/* 'L-08-02-01' → 'L-03-02-01'; endereço fora da troca (ou texto que não é endereço) volta igual */
function novoCodigo(codigo) {
  const m = RE.exec(String(codigo == null ? '' : codigo));
  if (!m) return codigo;
  const alvo = TROCA[m[1] + '-' + m[2]];
  return alvo ? alvo + '-' + m[3] + '-' + m[4] : codigo;
}

/* passa o objeto { endereço: valor } pra troca; → { novo, colisao } (colisao = o 1º nome de destino já ocupado por um
   endereço que não entra na troca) */
function trocarChaves(obj) {
  const novo = {};
  for (const k of Object.keys(obj)) {
    const n = novoCodigo(k);
    if (n !== k) novo[n] = obj[k];
  }
  for (const k of Object.keys(obj)) {
    if (novoCodigo(k) !== k) continue;
    if (Object.prototype.hasOwnProperty.call(novo, k)) return { novo: null, colisao: k };
    novo[k] = obj[k];
  }
  return { novo, colisao: null };
}

const ehObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

/* a contagem de UMA empresa (o conteúdo do galpao-estoque.json), trocada no lugar.
   → { ok:true, mudou } | { ok:false, colisao } (nada foi mexido) */
function migrarEstoque(d) {
  if (!ehObj(d)) return { ok: true, mudou: false };
  if (ehObj(d.migracoes) && d.migracoes[SELO]) return { ok: true, mudou: false };
  let itens = d.itens;
  if (ehObj(d.itens)) {
    const t = trocarChaves(d.itens);
    if (t.colisao) return { ok: false, colisao: t.colisao };
    itens = t.novo;
  }
  /* daqui pra baixo só mexe em texto: não falha mais */
  if (ehObj(d.itens)) d.itens = itens;
  if (ehObj(d.refZero)) for (const k of Object.keys(d.refZero)) for (const z of Array.isArray(d.refZero[k]) ? d.refZero[k] : []) if (z && z.endereco) z.endereco = novoCodigo(z.endereco);
  if (ehObj(d.zerados)) for (const k of Object.keys(d.zerados)) { const z = d.zerados[k]; if (z && z.em) z.em = novoCodigo(z.em); }
  if (ehObj(d.desfaz)) for (const u of Object.keys(d.desfaz)) {
    const s = d.desfaz[u];
    if (s && Array.isArray(s.celulas)) for (const c of s.celulas) if (c && c.endereco) c.endereco = novoCodigo(c.endereco);
    if (s && Array.isArray(s.refZero)) for (const z of s.refZero) if (z && z.endereco) z.endereco = novoCodigo(z.endereco);
    if (s && ehObj(s.zerado) && s.zerado.em) s.zerado.em = novoCodigo(s.zerado.em);
  }
  /* o registro curto de antes do histórico: a contagem tem `endereco` (e `de`/`para` são QUANTIDADES); o mover tem
     `de`/`para` como endereços */
  if (Array.isArray(d.mov)) for (const m of d.mov) {
    if (!m) continue;
    if (typeof m.endereco === 'string') m.endereco = novoCodigo(m.endereco);
    if (m.tipo === 'mover') { if (typeof m.de === 'string') m.de = novoCodigo(m.de); if (typeof m.para === 'string') m.para = novoCodigo(m.para); }
  }
  if (!ehObj(d.migracoes)) d.migracoes = {};
  d.migracoes[SELO] = true;
  return { ok: true, mudou: true };
}

/* o cadastro de endereços (o conteúdo do galpao-enderecos.json), trocado no lugar */
function migrarCadastro(d) {
  if (!ehObj(d) || !ehObj(d.enderecos)) return { ok: true, mudou: false };
  if (ehObj(d.migracoes) && d.migracoes[SELO]) return { ok: true, mudou: false };
  const t = trocarChaves(d.enderecos);
  if (t.colisao) return { ok: false, colisao: t.colisao };
  for (const k of Object.keys(t.novo)) {
    const x = t.novo[k];
    if (!ehObj(x) || x.codigo === k) continue;
    const m = RE.exec(k);
    x.codigo = k;
    if (m) { x.rua = m[1]; x.predio = Number(m[2]); x.nivel = Number(m[3]); x.apto = Number(m[4]); }
  }
  d.enderecos = t.novo;
  if (!ehObj(d.migracoes)) d.migracoes = {};
  d.migracoes[SELO] = true;
  return { ok: true, mudou: true };
}

/* arquivo que ainda não existe já nasce com o selo: não há nada pra trocar (e o que for gravado depois já é de nome novo) */
const SELADO = () => ({ [SELO]: true });

module.exports = { SELADO, SELO, TROCA, novoCodigo, migrarEstoque, migrarCadastro };
