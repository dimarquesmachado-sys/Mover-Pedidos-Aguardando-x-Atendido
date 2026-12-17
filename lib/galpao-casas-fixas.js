'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-casas-fixas.js — A 🏠 CASA FIXADA PELO ADMIN, POR EMPRESA (17/12/2026 — passo 6f2c2 do norte do estoque,
   docs/NORTE-ESTOQUE-INTELIGENTE.md)

   O norte, 6f: "A casa é sugerida … e o admin pode fixar ou trocar. Ela fica gravada no produto (por empresa)". A sugestão
   (lib/galpao-casa) muda quando o giro muda; a casa FIXADA não: é a decisão do admin, e vale até ele soltar. Cada empresa tem as
   dela, num arquivo na pasta de cache dela (o produto e o SKU são de cada Bling; a posição é do galpão).

     { versao: 1, fixas: { SKU: { codigo, por, em } } }   (o SKU na chave do galpão: sem espaço nas pontas, em maiúsculas)

   arquivo(CACHE_DIR)                               → o caminho do arquivo da empresa
   ler(arquivo)                                     → { ok:true, fixas } | { ok:false, erro }
   gravar(arquivo, { sku, codigo, quem, agora })    → { ok:true, sku, fixa, antes, fixas } | { ok:false, status, erro }
     · `codigo` com a posição: fixa (ou troca) a casa do produto. A posição que já é a casa fixada de OUTRO produto desta empresa:
       recusada (409) — a casa de um produto não é casa de outro; solte a dela antes. (A da outra empresa do galpão, quem confere é
       a rota, que fala com as duas.)
     · `codigo` vazio: SOLTA (o produto volta pra sugestão). Soltar o que não está fixado não é erro (`fixa: null`, nada mudou).
   Quem confere que a posição existe, que não é área de defeito e que o produto é A ou B é a rota (lib/checkout/rotas-galpao-local):
   esta peça só guarda. O arquivo que não lê NUNCA vira "nenhuma fixada" calado: ler responde o erro, e gravar recusa — gravar por
   cima apagaria as que estão lá.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');

const VERSAO = 1;
const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'galpao-casas-fixas.json');
const chave = (s) => String(s == null ? '' : s).trim().toUpperCase();
const textoOk = (s) => typeof s === 'string' && s.trim() !== '';

function ler(arq) {
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); }
  catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, fixas: {} };
    return { ok: false, erro: 'não consegui ler as 🏠 casas fixadas (' + ((e && e.message) || e) + ')' };
  }
  let d;
  try { d = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'o arquivo das 🏠 casas fixadas está estragado (' + e.message + ')' }; }
  if (!d || typeof d !== 'object' || !d.fixas || typeof d.fixas !== 'object' || Array.isArray(d.fixas)) return { ok: false, erro: 'o arquivo das 🏠 casas fixadas está estragado (sem as casas)' };
  const fixas = {};
  for (const s of Object.keys(d.fixas)) {
    const f = d.fixas[s];
    /* (a linha que não tem a posição é arquivo estragado: nunca um chute de onde era a casa) */
    if (!f || typeof f !== 'object' || !textoOk(f.codigo) || !chave(s)) return { ok: false, erro: 'o arquivo das 🏠 casas fixadas está estragado (' + String(s).slice(0, 40) + ')' };
    fixas[chave(s)] = { codigo: f.codigo, por: typeof f.por === 'string' ? f.por : null, em: typeof f.em === 'string' ? f.em : null };
  }
  return { ok: true, fixas };
}

function gravar(arq, o) {
  const x = o || {}, sku = chave(x.sku), codigo = chave(x.codigo);
  if (!sku) return { ok: false, status: 400, erro: 'falta o SKU do produto' };
  const atual = ler(arq);
  if (!atual.ok) return { ok: false, status: 500, erro: atual.erro + ' — nada foi mudado' };
  const fixas = Object.assign({}, atual.fixas), antes = fixas[sku] || null;
  if (!codigo) {
    if (!antes) return { ok: true, sku, fixa: null, antes: null, fixas };   /* (já estava solta: nada a gravar) */
    delete fixas[sku];
  } else {
    const de = Object.keys(fixas).find((s) => s !== sku && fixas[s].codigo === codigo);
    if (de) return { ok: false, status: 409, erro: codigo + ' já é a casa fixada do ' + de + ' — solte a dele antes (a casa de um produto não é casa de outro)' };
    fixas[sku] = { codigo, por: String(x.quem || '').slice(0, 80) || null, em: new Date(x.agora == null ? Date.now() : x.agora).toISOString() };
  }
  const tmp = arq + '.tmp-' + process.pid;
  try {
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify({ versao: VERSAO, fixas }));
    fs.renameSync(tmp, arq);   /* troca inteira: queda no meio não deixa o arquivo pela metade */
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (e2) { /* (não chegou a existir) */ }
    return { ok: false, status: 500, erro: 'não gravou a 🏠 casa fixada (' + ((e && e.message) || e) + ') — nada foi mudado' };
  }
  return { ok: true, sku, fixa: fixas[sku] || null, antes, fixas };
}

module.exports = { VERSAO, arquivo, ler, gravar };
