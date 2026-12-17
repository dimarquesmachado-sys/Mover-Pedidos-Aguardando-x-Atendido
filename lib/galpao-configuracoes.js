'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-configuracoes.js — AS ⚙️ CONFIGURAÇÕES DO WMS, POR EMPRESA (09/12/2026)

   O dono: "Deixa uma opção área de configurações. Pra ativar ou desativar o carrinho e caixas de picking". Cada empresa tem
   as dela, num arquivo na pasta de cache dela (quem chama dá o caminho). O que o arquivo não diz vale o PADRÃO — o que o WMS
   já fazia antes da chave existir (o 🛒 carrinho de picking ligado): sem arquivo, nada muda pra ninguém.

     carrinho   true  → na 📦 Separar pela posição, a lista pode sair num 🛒 carrinho (um pedido por caixa — passo 7 do WMS)
                false → a lista sai sem carrinho, como antes (as que já estão com carrinho terminam como estão)
     inventario_terminado (16/12 — o dono escolheu "Esperar o fim do inventário" pra 🏠 casa sugerida, passo 6f do norte do estoque)
                false → o inventário desta empresa ainda anda: a posição sem nada contado pode só não ter sido contada, e a casa
                        sugerida só usa as posições onde o produto já está (o padrão: nada muda até o dono dizer)
                true  → terminou: a posição sem nada contado é vazia — quando as DUAS empresas do galpão ligarem (o produto da outra
                        também pode estar na posição que esta não contou)

   arquivo(CACHE_DIR)                    → o caminho do arquivo da empresa (a tela e quem usa a chave leem o MESMO)
   ler(arquivo)                          → { ok:true, config, mudou_em, mudou_por } | { ok:false, erro }
   salvar(arquivo, mudanca, quem, agora) → { ok:true, config, mudou_em, mudou_por } | { ok:false, status, erro }
   O arquivo que não lê NUNCA vira o padrão calado: ler responde o erro (quem usa decide), e salvar recusa — gravar por cima
   apagaria o que está lá.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');

const PADRAO = Object.freeze({ carrinho: true, inventario_terminado: false });
const CHAVES = Object.keys(PADRAO);
const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'galpao-configuracoes.json');

function ler(arquivo) {
  let txt;
  try { txt = fs.readFileSync(arquivo, 'utf8'); }
  catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, config: Object.assign({}, PADRAO), mudou_em: null, mudou_por: null };
    return { ok: false, erro: 'não consegui ler as ⚙️ Configurações (' + ((e && e.message) || e) + ')' };
  }
  let d;
  try { d = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'o arquivo das ⚙️ Configurações está estragado (' + e.message + ')' }; }
  if (!d || typeof d !== 'object' || !d.config || typeof d.config !== 'object' || Array.isArray(d.config)) {
    return { ok: false, erro: 'o arquivo das ⚙️ Configurações está estragado (sem as configurações)' };
  }
  /* a chave que falta vale o padrão; a que está lá e não é ligado/desligado é arquivo estragado (nunca um chute) */
  const config = {};
  for (const k of CHAVES) {
    if (!(k in d.config)) { config[k] = PADRAO[k]; continue; }
    if (typeof d.config[k] !== 'boolean') return { ok: false, erro: 'o arquivo das ⚙️ Configurações está estragado (' + k + ')' };
    config[k] = d.config[k];
  }
  return { ok: true, config, mudou_em: typeof d.mudou_em === 'string' ? d.mudou_em : null, mudou_por: typeof d.mudou_por === 'string' ? d.mudou_por : null };
}

function salvar(arquivo, mudanca, quem, agora) {
  const m = mudanca && typeof mudanca === 'object' && !Array.isArray(mudanca) ? mudanca : {};
  const chaves = Object.keys(m);
  if (!chaves.length) return { ok: false, status: 400, erro: 'nada pra mudar' };
  for (const k of chaves) {
    if (CHAVES.indexOf(k) < 0) return { ok: false, status: 400, erro: 'configuração desconhecida: ' + String(k).slice(0, 40) };
    if (typeof m[k] !== 'boolean') return { ok: false, status: 400, erro: k + ': só ligado ou desligado (true ou false)' };
  }
  const atual = ler(arquivo);
  if (!atual.ok) return { ok: false, status: 500, erro: atual.erro + ' — nada foi mudado' };
  const config = Object.assign({}, atual.config);
  for (const k of chaves) config[k] = m[k];
  const dados = { config, mudou_em: new Date(agora == null ? Date.now() : agora).toISOString(), mudou_por: String(quem || '') };
  const tmp = arquivo + '.tmp-' + process.pid;
  try {
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(dados));
    fs.renameSync(tmp, arquivo);   /* troca inteira: queda no meio não deixa o arquivo pela metade */
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (e2) { /* (não chegou a existir) */ }
    return { ok: false, status: 500, erro: 'não gravou as ⚙️ Configurações (' + ((e && e.message) || e) + ') — nada foi mudado' };
  }
  return { ok: true, config, mudou_em: dados.mudou_em, mudou_por: dados.mudou_por };
}

module.exports = { arquivo, ler, salvar, PADRAO, CHAVES };
