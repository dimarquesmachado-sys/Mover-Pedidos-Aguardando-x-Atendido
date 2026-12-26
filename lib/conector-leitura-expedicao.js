'use strict';
/* 26/12/2026 — A CONSULTA `saida_na_expedicao` DO CONECTOR DE LEITURA. O dono, com um pacote de novembro sumido: "tem q conferir no Expedição nosso, se
   realmente foi bipado e postado" … "Como não consegue, vc tem conector, consegue visualizar sim". Não conseguia: o conector só via a fila do checkout.
     · sem `pedido`: os últimos 7 dias de coleta, a MESMA conta do aviso do checkout e do dashboard (lib/checkout/expedicao-saida-dia), sem o OK de ninguém;
     · com `pedido` (o número do Bling): o que a Expedição diz daquele. Só acha o que o checkout conferiu nos últimos 30 dias (é de onde sai o id).
   Pergunta por dentro à rota `<prefixo>/expedicao-saida` (só GET). Número de pedido, dia e canal: nada do cliente. */
const NOME = 'saida_na_expedicao';
const ficha = (emp) => ({ name: NOME, description: 'O pacote saiu do galpão? O que o app de Expedição registrou (bipe na saída e lote fechado). Sem `pedido`: os últimos 7 dias de coleta — quantos o checkout conferiu, quantos saíram em lote fechado e quais ficaram sem saída. Com `pedido`: aquele pedido. Use quando a pergunta for se um pedido foi bipado, saiu ou ficou no galpão. Só a loja que usa o app de Expedição tem este dado.',
  inputSchema: { type: 'object', properties: { empresa: emp, pedido: { type: 'string', description: 'o número do pedido no Bling (ex.: 125381), conferido no checkout nos últimos 30 dias; não é o número do marketplace' } }, required: ['empresa'] } });

const DITO = {
  expedido: 'saiu: foi bipado e o lote foi fechado',
  lote_aberto: 'foi bipado, mas o lote não foi fechado: a saída não ficou registrada',
  retido: 'ficou no galpão, marcado com problema',
  nao_expedido: 'estava na lista da Expedição e não foi bipado',
  desconhecido: 'a Expedição não tem registro deste pedido (ela guarda 45 dias)',
};
const LEIA = 'É o REGISTRO da saída no galpão, não a postagem: sem bipe quer dizer que ninguém registrou, não que o pacote não foi entregue ao motorista — quem prova a postagem é o rastreio. '
  + '"nao_sei" ou "incertos" = não deu pra saber, nunca "não saiu".';

/* o que a tela pediu, conferido antes de ir pra rota; → { consulta } ou { erro } */
function pedir(args) {
  const v = args.pedido == null ? '' : String(args.pedido).trim();
  if (!v) return { consulta: null };
  return /^\d{1,20}$/.test(v) ? { consulta: { pedido: v } } : { erro: '`pedido` é o número do pedido no Bling, só números' };
}
function montar(id, d, consulta) {
  const nao = (erro) => ({ ok: false, empresa: id, erro });
  if (!d || d.ok !== true) return nao('a saída desta loja não veio');
  if (d.usa === false) return { ok: true, empresa: id, usa_o_app_de_expedicao: false, motivo: 'esta loja não usa o app de Expedição: não existe registro de saída pra consultar' };
  if (d.ligada === false) return nao(String(d.texto || 'a Expedição não está ligada neste serviço').slice(0, 300));
  if (consulta) {
    const p = d.pedido; if (!p || typeof p !== 'object') return nao('a resposta deste pedido não veio');
    const base = { ok: true, empresa: id, usa_o_app_de_expedicao: true, pedido: p.numero };
    if (p.achado !== true) return Object.assign(base, { achado: false, motivo: 'o checkout não tem este pedido entre os conferidos dos últimos 30 dias: ou é mais antigo, ou não foi conferido lá, ou o número não é o do Bling. Não quer dizer que não saiu.' });
    Object.assign(base, { achado: true, canal: p.canal, conferido_em: p.conferido_em, dia_da_coleta: p.dia_da_coleta });
    if (p.full === true) return Object.assign(base, { situacao: 'full', o_que_quer_dizer: 'venda do Full do Mercado Livre: sai do depósito deles, não do galpão' });
    const s = Object.prototype.hasOwnProperty.call(DITO, p.estado) ? p.estado : 'nao_sei';
    return Object.assign(base, { situacao: s, o_que_quer_dizer: DITO[s] || (p.respondeu === true ? 'a Expedição respondeu, mas não dá pra dizer se saiu' : 'a Expedição não respondeu agora: tente de novo'), leia: LEIA });
  }
  if (!Array.isArray(d.dias)) return nao('os dias da saída não vieram');
  return { ok: true, empresa: id, usa_o_app_de_expedicao: true, lido_em: d.em || null, aviso_do_checkout: d.texto || null, nivel: d.nivel || null,
    dias: d.dias.map((x) => ({ dia_da_coleta: x.dia, dia_fechado: x.fechado === true, conferidos: x.conferidos, sairam_em_lote_fechado: x.sairam, bipados_com_lote_aberto: x.lote_aberto, sem_bipe: x.faltam, com_problema: x.retidos, incertos: x.incertos, sem_saida_por_canal: x.por_canal, sem_saida: x.pendentes })),
    leia: 'Conta o dia da COLETA: conferido depois das 18h vai pro dia seguinte; domingo não tem coleta (vai pra segunda) e no sábado só Mercado Livre e Shopee. Dia que não aparece não teve pedido conferido. "dia_fechado": false = o dia ainda não acabou. "sem_saida" vem vazia quando são mais de 30 (veja por canal). Venda do Full e cancelada já tratada ficam fora. ' + LEIA };
}
module.exports = { NOME, ficha, pedir, montar };
