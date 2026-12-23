'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   A CHAVE LIGA/DESLIGA DO CONECTOR DE LEITURA (23/12/2026). O dono, na hora em que ligou o conector no Claude: "questão de
   segurança, deixa no checkout offline, pra admin somente, uma opção de botão On/OFF Conector Claude".

   O conector (lib/conector-leitura) é UM pro serviço inteiro — as três empresas. A chave também: um arquivo só, na pasta do
   conector (`chave.json`: { ligado, mudou_em, mudou_por }). O botão do painel de qualquer empresa mexe na mesma chave
   (lib/checkout/rotas-conector-claude, só admin).

   AS REGRAS
     · sem arquivo = LIGADO: quem liga o conector é a senha no Render (CONECTOR_LEITURA_SENHA); a chave é o freio de mão.
     · DESLIGADO = o conector responde 404 em tudo, na hora — a descoberta, a tela da senha e as consultas.
     · arquivo que existe e NÃO DÁ PRA LER = DESLIGADO (e a tela diz que está ilegível): chave de segurança que não se
       consegue ler não pode valer como "ligado".
     · desligar NÃO apaga os crachás: religou, o Claude volta a consultar sem ligar de novo. Pra derrubar os crachás, troca-se
       a senha no Render (docs/CONECTOR-LEITURA.md).
     · a gravação é atômica e, se não gravar, a rota diz que NÃO mudou (o botão nunca mostra um estado que não está no disco).
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');

const pasta = () => process.env.CONECTOR_LEITURA_DIR || '/data/conector-leitura';
const arquivo = (dir) => path.join(dir || pasta(), 'chave.json');

/* { ligado, mudou_em, mudou_por, ilegivel } — nunca lança */
function ler(dir) {
  let texto;
  try { texto = fs.readFileSync(arquivo(dir), 'utf8'); }
  catch (e) {
    if (e && e.code === 'ENOENT') return { ligado: true, mudou_em: null, mudou_por: null, ilegivel: false };
    return { ligado: false, mudou_em: null, mudou_por: null, ilegivel: true };
  }
  let j = null;
  try { j = JSON.parse(texto); } catch (e) { j = null; }
  if (!j || typeof j !== 'object' || typeof j.ligado !== 'boolean') return { ligado: false, mudou_em: null, mudou_por: null, ilegivel: true };
  return { ligado: j.ligado, mudou_em: j.mudou_em || null, mudou_por: j.mudou_por || null, ilegivel: false };
}

/* grava e devolve o estado NOVO; lança se não gravou */
function gravar(dir, ligado, quem, agoraMs) {
  if (typeof ligado !== 'boolean') throw new Error('diga ligado: true ou false');
  const j = { ligado, mudou_em: new Date(agoraMs == null ? Date.now() : agoraMs).toISOString(), mudou_por: String(quem || '').slice(0, 60) || null };
  gravarAtomico(arquivo(dir), JSON.stringify(j), { sincronizar: true });
  return Object.assign({ ilegivel: false }, j);
}

module.exports = { ler, gravar, arquivo, pasta };
