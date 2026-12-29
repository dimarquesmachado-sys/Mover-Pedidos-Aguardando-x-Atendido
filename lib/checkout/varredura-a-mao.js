'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   A VARREDURA QUE O ADMIN DISPARA À MÃO ENTRA NA FILA DO FUNDO (28/12/2026, auditoria do Codex A148)

   `?agora=1` nas fotos do catálogo e nos pesos do galpão rodava a leitura inteira FORA do porteiro do Bling (bling-ritmo): só a rotina da
   agenda pedia a vez. À mão, ela gastava a cota da conta com o galpão trabalhando, mesmo com a conta em pausa, e não aparecia em quem gastou.
   Agora ela roda como FUNDO, com nome (1 consulta a cada 2 s, e a operação passa na frente), fora do horário do galpão.

   disparar({ empresa, servico, rodar, texto, mesmoNoGalpao }) → { status, corpo }
     · galpão em operação (dias úteis das 7h às 18h05) e sem `mesmoNoGalpao` → 409 dizendo quando pode; com `&no_galpao=1` na URL, roda na fila do fundo;
     · conta em pausa no Bling → 202 dizendo a hora em que começa (o porteiro segura a 1ª consulta até lá);
     · processo encerrando → 503 (não começa o que vai ser cortado).
   ───────────────────────────────────────────────────────────────────────────── */
const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });

function disparar(o) {
  const F = require('./contexto-fundo'), servico = o.empresa + '.' + o.servico, agora = Date.now();
  if (F.encerrando()) return { status: 503, corpo: { ok: false, erro: 'o serviço está reiniciando — tente de novo em um minuto' } };
  const jan = F.janelaRotinaPesada();
  if (!jan.ok && !o.mesmoNoGalpao) return { status: 409, corpo: { ok: false, erro: 'o galpão está em operação, e esta leitura gasta a cota do Bling da empresa — rode depois das ' + hora(agora + jan.esperaMs) + ' (ou com &no_galpao=1 pra rodar agora, devagar, na fila do fundo)' } };
  let pausa = 0;
  try { const P = require('../../bling-ritmo')._interno, c = P.contaCanonica(o.empresa), e = c && P.estado(c); if (e) pausa = Math.max(e.pausa_s || 0, e.pausa_fundo_s || 0); } catch (e) { /* o porteiro não respondeu: a varredura segue no ritmo dela */ }
  Promise.resolve().then(() => F.emFundo(servico, o.rodar)).then((r) => o.texto(r), (e) => '✗ ' + ((e && e.message) || e)).then((t) => console.log('[' + servico + '] ' + t));
  return { status: 202, corpo: { ok: true, comeca: pausa ? 'às ' + hora(agora + pausa * 1000) + ': a conta está em pausa no Bling' : 'agora', ritmo: 'na fila do fundo: 1 consulta a cada 2 segundos, e o galpão passa na frente' } };
}

module.exports = { disparar };
