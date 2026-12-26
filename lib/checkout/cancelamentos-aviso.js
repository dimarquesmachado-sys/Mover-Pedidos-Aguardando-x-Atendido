'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O AVISO DE CANCELAMENTOS DO DASHBOARD (26/12/2026) — o que a conferência de hoje (`/status-mkt`) diz pra quem lê a tela.

   O caso: as lojas travadas em dezembro, nenhuma venda há dias, e o dashboard com um aviso amarelo o dia inteiro: "Cancelamentos — sem a base de
   vendas do dia desta empresa (arquivo vazio desde 2026-12-26T12:44:20.998Z) — nenhum cancelamento foi conferido · sem verificação: ml, shopee,
   tiktok, magalu, amazon, olist". Eram dois erros: dia sem venda não é falha, e a frase ninguém entende (o dono, 25/12: "Alguém q não tem tanta
   afinidade não vai saber o q significa").

   · A lista vazia sozinha não diz se não houve venda ou se a leitura falhou (o parecer do Codex de 14/10). Quem sabe é a COLETA: quando ela lê a
     lista do Bling até o fim, deixa escrito a hora, os dias que pediu (de 3 dias atrás até amanhã) e quantas vendas ficaram
     (`marcarLeitura`, chamada por lib/checkout/vendas-dia).
   · Vazia COM leitura boa de menos de 30 min que contou zero = não houve venda NOS DIAS que ela pediu: sem aviso. Período mais antigo que isso não
     foi lido, e a frase é outra (Codex #2078). Qualquer outra coisa = não sei, e a frase diz isso.
   · Canal só entra no aviso quando TEM venda dele no período: sem venda não há o que conferir.
   ───────────────────────────────────────────────────────────────────────────── */
const path = require('path');
const ARQ = '_vendas_dia_lida.json', VALE_MS = 30 * 60000;   /* a coleta roda de 5 em 5 min */
const NOME = { ml: 'Mercado Livre', mercadolivre: 'Mercado Livre', shopee: 'Shopee', tiktok: 'TikTok', magalu: 'Magalu', amazon: 'Amazon', olist: 'Olist', madeira: 'Madeira Madeira', leroy: 'Leroy Merlin', shein: 'Shein' };

function marcarLeitura(dir, writeJson, l, agora) { writeJson(path.join(dir, ARQ), { em: new Date(agora).toISOString(), vendas: l.vendas, de: l.de, ate: l.ate }); }
const DIA = /^\d{4}-\d{2}-\d{2}$/;
/* → { em, vendas, de, ate } da última vez que a lista do Bling veio inteira; null = nunca (ou o arquivo não dá pra ler) */
function ultimaLeitura(dir, readJson) {
  const l = readJson(path.join(dir, ARQ), null);
  return l && typeof l === 'object' && isFinite(Date.parse(l.em)) && Number.isInteger(l.vendas) && DIA.test(l.de) && DIA.test(l.ate) ? l : null;
}
const semVendaDeVerdade = (l, agora) => !!l && l.vendas === 0 && agora - Date.parse(l.em) < VALE_MS;

const cobre = (l, de, ate) => l.de <= de && ate <= l.ate;
const FRASE_ANTIGO = 'Cancelamentos: esta conferência só olha as vendas dos últimos 3 dias. As de antes, quem confere é a varredura da noite.';

const quando = (iso) => { const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value])); return p.day + '/' + p.month + ' às ' + p.hour + ':' + p.minute; };
/* a lista de vendas está vazia e não dá pra dizer que não houve venda */
const fraseSemLista = (l) => 'Cancelamentos não conferidos: não consegui ler as vendas no Bling' + (l ? ' (a última leitura boa foi em ' + quando(l.em) + ')' : '') + '. Tento de novo sozinho a cada 5 minutos.';

const juntar = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]);
/* os canais COM venda no período que esta conferência não olhou, ou olhou pela metade; '' = nenhum. Quem confere todos é a varredura diária
   (lib/checkout/cancelados-empresa: Bling, Shopee e Magalu, 45 dias, fora do horário do galpão) */
function fraseCanais(canais) {
  const nomes = [...new Set(canais.map((c) => NOME[c] || 'outros canais'))];
  return nomes.length ? 'Cancelamentos: ainda não conferi todas as vendas de ' + juntar(nomes) + '. A varredura da noite confere de novo.' : '';
}

module.exports = { marcarLeitura, ultimaLeitura, semVendaDeVerdade, cobre, FRASE_ANTIGO, fraseSemLista, fraseCanais, ARQ, VALE_MS };
