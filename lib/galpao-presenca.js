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
   - 04/12 (2) — QUEM LANÇA (a POSSE). O dono: "quando o Lucas já está na posição, daí o Adriano entra na mesma, aparecer
     pro Adriano um quadro, caso quiser lançar, retire Lucas da posição, Confirma? … O lucas recebe o aviso q saiu foi
     chutado da posição pelo Adriano. Ambos até conseguem ver ambos na posição, mas pra lançar, aí um tem q tirar o outro"
     (e: o Mover pela busca do produto e o ↩️ Desfazer perguntam também). Quem chega primeiro numa posição livre fica com
     ela; os outros veem. Lançar numa posição que está com OUTRA pessoa (presente nela) é recusado (`ocupadas`) até quem
     lança confirmar que tira ela (`tomar`): a posse passa pra quem lançou (se está nela; senão a posição fica livre) e quem
     saiu recebe o aviso no próximo `estou` (uma vez). Quem está com a posse e sai dela (ou some por 2 min) solta a posse.
   - Na memória do processo, que é um só pras duas empresas — o galpão é um só (lib/checkout/galpao-vizinha): o Lucas da
     Girassol e o Adriano da GOOD se veem. A pessoa é o nome + a empresa (o mesmo nome em outra empresa é outra pessoa; a
     mesma pessoa em dois aparelhos é uma só). O servidor reiniciou: some tudo, e o próximo aviso de cada um põe de volta.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */

const TTL_MS = 120000;      /* sem aviso por 2 min: saiu (a página reavisa a cada 45 s) */
const MAX_PESSOAS = 500;    /* teto da memória (gente logada demais não derruba o processo: quem passa do teto não aparece) */

const ondeEsta = new Map();   /* a pessoa (empresa|nome) → { codigo, quem, desde, visto, tirado: { por, codigo } | null, mudou: { por, codigo } | null } */
const posse = new Map();      /* a posição → a pessoa que está com ela pra lançar (só vale com a pessoa presente nela) */

function chave(empresa, quem) { return String(empresa || '') + '|' + String(quem || '').trim().toLowerCase(); }
function limpar(agora) {
  for (const [k, x] of ondeEsta) if (agora - x.visto > TTL_MS) ondeEsta.delete(k);
  for (const [c, k] of posse) if (!presenteEm(k, c)) posse.delete(c);
}
function presenteEm(k, codigo) { const x = ondeEsta.get(k); return !!(x && x.codigo === codigo); }
/* de quem é a posição agora (a chave da pessoa), ou null = livre */
function donoDe(codigo) { const k = posse.get(codigo); return k && presenteEm(k, codigo) ? k : null; }
function codigoDe(c) { return String(c || '').trim().toUpperCase(); }

/* quem MAIS está na posição `codigo` (fora `eu`) → [{ quem, ha_min }], quem chegou antes primeiro */
function outros(codigo, eu, agora) {
  const r = [];
  for (const [k, x] of ondeEsta) if (k !== eu && x.codigo === codigo) r.push(x);
  return r.sort((a, b) => a.desde - b.desde).map((x) => ({ quem: x.quem, ha_min: Math.max(0, Math.floor((agora - x.desde) / 60000)) }));
}

/* `quem` (da `empresa`) está na posição `codigo` → { outros: quem mais está nela, dono: a posição é dele pra lançar,
   dono_quem: de quem ela é (outra pessoa), tirado_por: quem tirou ele dela (o aviso, uma vez) } */
function estou(o) {
  const agora = o && o.agora != null ? Number(o.agora) : Date.now();
  limpar(agora);
  const codigo = codigoDe(o && o.codigo), quem = String((o && o.quem) || '').trim().slice(0, 60);
  if (!codigo || !quem) return { outros: [], dono: false, dono_quem: null, tirado_por: null, mudou_por: null };
  const k = chave(o.empresa, quem), ja = ondeEsta.get(k);
  if (ja || ondeEsta.size < MAX_PESSOAS) ondeEsta.set(k, { codigo, quem, empresa: String(o.empresa || ''), desde: ja && ja.codigo === codigo ? ja.desde : agora, visto: agora, tirado: ja ? ja.tirado : null, mudou: ja ? ja.mudou : null });
  let d = donoDe(codigo);
  if (!d && presenteEm(k, codigo)) { posse.set(codigo, k); d = k; }   /* livre: é de quem chegou */
  const eu = ondeEsta.get(k), tirado = eu && eu.tirado && eu.tirado.codigo === codigo ? eu.tirado.por : null;
  const mudou = eu && eu.mudou && eu.mudou.codigo === codigo ? eu.mudou.por : null;
  if (eu) { eu.tirado = null; eu.mudou = null; }   /* (os avisos, uma vez) */
  return { outros: outros(codigo, k, agora), dono: d === k, dono_quem: d && d !== k ? ondeEsta.get(d).quem : null, tirado_por: tirado, mudou_por: mudou };
}

/* das posições `codigos`, as que estão com OUTRA pessoa (presente nelas) → [{ codigo, quem, empresa }] — lançar nelas pede
   `tomar`. A empresa vai junto (Codex #1130): a confirmação de tirar o Lucas da Girassol não vale pro Lucas da GOOD */
function ocupadas(codigos, o) {
  limpar(o && o.agora != null ? Number(o.agora) : Date.now());
  const k = chave(o && o.empresa, o && o.quem), r = [];
  for (const c of new Set((codigos || []).map(codigoDe).filter(Boolean))) {
    const d = donoDe(c);
    if (d && d !== k) r.push({ codigo: c, quem: ondeEsta.get(d).quem, empresa: ondeEsta.get(d).empresa });
  }
  return r;
}

/* `quem` confirmou que tira quem está nas posições `codigos`: cada um recebe o aviso; a posse passa pra quem tirou (se ele
   está na posição — senão, pelo Mover da busca, ela fica livre) */
function tomar(codigos, o) {
  limpar(o && o.agora != null ? Number(o.agora) : Date.now());
  const k = chave(o && o.empresa, o && o.quem), quem = String((o && o.quem) || '').trim().slice(0, 60);
  for (const c of new Set((codigos || []).map(codigoDe).filter(Boolean))) {
    const d = donoDe(c);
    if (d && d !== k) ondeEsta.get(d).tirado = { por: quem, codigo: c };
    if (presenteEm(k, c)) posse.set(c, k); else posse.delete(c);
  }
}

/* Codex #1130: DEPOIS de gravar nas posições `codigos`, quem MAIS está nelas fica sabendo que os números mudaram (`mudou_por`
   no próximo `estou` dele, uma vez) — o aviso de quem tirou vem na hora do `tomar`, mas a gravação pode esperar (a pergunta de
   kit ao Bling): uma tela que atualizasse nesse meio pegaria os números de antes, e não teria outro aviso */
function lancou(codigos, o) {
  limpar(o && o.agora != null ? Number(o.agora) : Date.now());
  const k = chave(o && o.empresa, o && o.quem), quem = String((o && o.quem) || '').trim().slice(0, 60), cs = new Set((codigos || []).map(codigoDe).filter(Boolean));
  for (const [kk, x] of ondeEsta) if (kk !== k && cs.has(x.codigo)) x.mudou = { por: quem, codigo: x.codigo };
}

/* `quem` (da `empresa`) saiu da posição em que estava */
function sai(o) { ondeEsta.delete(chave(o && o.empresa, o && o.quem)); }

module.exports = { estou, sai, ocupadas, tomar, lancou, TTL_MS, MAX_PESSOAS, _zerar: () => { ondeEsta.clear(); posse.clear(); } };
