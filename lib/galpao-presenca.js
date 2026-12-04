'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   lib/galpao-presenca.js — QUEM ESTÁ EM CADA POSIÇÃO DO GALPÃO AGORA (04/12/2026)

   O dono: "igual no checkout offline, se já tem 1 funcionário fazendo um pedido, aparece quem tá fazendo, quem tá nele.
   Tipo se o Lucas for contar o A-01-01-01 e tiver com a posição aberta, e o Adriano depois for tb contar essa posição,
   mostra pro Adriano q o Lucas tá lá".

   Como a reserva do Checkout Offline (lib/checkout/rotas-separacao › /reservar: o pedido aberto guarda quem está nele, o
   painel reavisa a cada 2 min e, sem aviso por 8 min, o pedido fica livre), mas SÓ AVISO — não trava nada: contar, lançar e
   mover continuam livres (o dono: "a mm posição ao mm tempo não tem como contarem, isso jamais vai acontecer").
   - Quem abre uma posição no 📍 Mapeamento avisa (`estou`), e reavisa enquanto ela está aberta e à vista; a resposta é quem
     MAIS está nela.
   - Uma pessoa está em UMA posição por vez: abrir outra tira da anterior. Saiu da posição (ou da tela), avisa (`sai`).
   - Sem aviso por TTL_MS (celular bloqueado, aba fechada, foi embora), sai sozinha.
   - Na memória do processo, que é um só pras duas empresas — o galpão é um só (lib/checkout/galpao-vizinha): o Lucas da
     Girassol e o Adriano da GOOD se veem. A pessoa é o nome + a empresa (o mesmo nome em outra empresa é outra pessoa; a
     mesma pessoa em dois aparelhos é uma só). O servidor reiniciou: some tudo, e o próximo aviso de cada um põe de volta.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */

const TTL_MS = 120000;      /* sem aviso por 2 min: saiu (a página reavisa a cada 45 s) */
const MAX_PESSOAS = 500;    /* teto da memória (gente logada demais não derruba o processo: quem passa do teto não aparece) */

const ondeEsta = new Map();   /* a pessoa (empresa|nome) → { codigo, quem, desde, visto } */

function chave(empresa, quem) { return String(empresa || '') + '|' + String(quem || '').trim().toLowerCase(); }
function limpar(agora) { for (const [k, x] of ondeEsta) if (agora - x.visto > TTL_MS) ondeEsta.delete(k); }

/* quem MAIS está na posição `codigo` (fora `eu`) → [{ quem, ha_min }], quem chegou antes primeiro */
function outros(codigo, eu, agora) {
  const r = [];
  for (const [k, x] of ondeEsta) if (k !== eu && x.codigo === codigo) r.push(x);
  return r.sort((a, b) => a.desde - b.desde).map((x) => ({ quem: x.quem, ha_min: Math.max(0, Math.floor((agora - x.desde) / 60000)) }));
}

/* `quem` (da `empresa`) está na posição `codigo` → quem mais está nela */
function estou(o) {
  const agora = o && o.agora != null ? Number(o.agora) : Date.now();
  limpar(agora);
  const codigo = String((o && o.codigo) || '').trim().toUpperCase(), quem = String((o && o.quem) || '').trim().slice(0, 60);
  if (!codigo || !quem) return [];
  const k = chave(o.empresa, quem), ja = ondeEsta.get(k);
  if (ja || ondeEsta.size < MAX_PESSOAS) ondeEsta.set(k, { codigo, quem, desde: ja && ja.codigo === codigo ? ja.desde : agora, visto: agora });
  return outros(codigo, k, agora);
}

/* `quem` (da `empresa`) saiu da posição em que estava */
function sai(o) { ondeEsta.delete(chave(o && o.empresa, o && o.quem)); }

module.exports = { estou, sai, TTL_MS, MAX_PESSOAS, _zerar: () => ondeEsta.clear() };
