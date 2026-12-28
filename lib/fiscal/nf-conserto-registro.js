'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O REGISTRO DO CONSERTO DA NF (19/11/2026) — o que impede a MESMA nota de ser clonada duas vezes.

   Criar nota fiscal não é operação que se repete "pra garantir": cada POST que o Bling aceita vira uma nota com número.
   Então, por nota recusada (o id dela no Bling), fica anotado em disco, no cache da empresa, em que pé o conserto está:

     · `criando`  — o registro foi aberto e o pedido de criação saiu. Se aparecer assim numa chamada nova, a anterior não
                    terminou (o servidor reiniciou no meio, ou não deu pra gravar o fim) — NÃO SE SABE se a nota existe;
     · `incerta`  — o Bling não respondeu de forma conclusiva (rede, 5xx) — também não se sabe;
     · `criada`   — a nota nova existe: guarda o id e o número dela.

   "Não sei" nunca vira "não criou": só uma recusa CONCLUSIVA do Bling apaga o registro e deixa tentar de novo. Do estado
   de dúvida só se sai por decisão de quem olhou o Bling (`soltar`). Nota `criada` não se solta.

   Arquivo ilegível NÃO é arquivo vazio: `ler` lança, e quem chama para — sem registro não há como garantir que a nota não
   foi clonada antes.
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');

function arquivo(dir) { return path.join(dir, '_nf_conserto.json'); }

function ler(dir) {
  let bruto;
  try { bruto = fs.readFileSync(arquivo(dir), 'utf8'); }
  catch (e) { if (e && e.code === 'ENOENT') return {}; throw e; }
  const o = JSON.parse(bruto);
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('registro do conserto com formato estranho');
  return o;
}
function gravar(dir, todas) { require('../escrita-atomica').gravarAtomico(arquivo(dir), JSON.stringify(todas, null, 2)); }

/** o registro de uma nota (ou null). Lança se o arquivo existe e não dá pra ler. */
function de(dir, nfId) { return ler(dir)[String(nfId)] || null; }

/** abre o conserto de uma nota. Devolve false (sem gravar) se já havia registro — quem chegou primeiro fica com ele. */
function abrir(dir, nfId, dados) {
  const todas = ler(dir);
  const k = String(nfId);
  if (todas[k]) return false;
  todas[k] = Object.assign({}, dados || {}, { estado: 'criando', desde: new Date().toISOString() });
  gravar(dir, todas);
  return true;
}
/** a nota nova existe */
function fechar(dir, nfId, nova) {
  const todas = ler(dir);
  const k = String(nfId);
  todas[k] = Object.assign({}, todas[k] || {}, { estado: 'criada', nova_id: String(nova.id), nova_numero: nova.numero != null ? String(nova.numero) : null, criada_em: new Date().toISOString() });
  gravar(dir, todas);
}
/** o Bling não respondeu de forma conclusiva */
function duvida(dir, nfId, motivo) {
  const todas = ler(dir);
  const k = String(nfId);
  todas[k] = Object.assign({}, todas[k] || {}, { estado: 'incerta', motivo: String(motivo || '').slice(0, 200), em: new Date().toISOString() });
  gravar(dir, todas);
}
/** anota no registro de uma nota CRIADA o andamento das etapas seguintes (pedido à SEFAZ, XML no ML). Devolve false se
    não há nota criada pra anotar. */
function anotar(dir, nfId, campos) {
  const todas = ler(dir);
  const k = String(nfId);
  if (!todas[k] || todas[k].estado !== 'criada') return false;
  todas[k] = Object.assign({}, todas[k], campos || {}, { estado: 'criada', nova_id: todas[k].nova_id, nova_numero: todas[k].nova_numero });
  gravar(dir, todas);
  return true;
}
/* 28/12/2026 (auditoria do Codex A061) — O ACEITE DO ML É GRAVADO POR QUEM O RECEBE. Só a tela do conserto anotava `no_ml_em`, que é o que põe a nota
   antiga na lista de cancelar ou devolver. Se a rotina F3 entregava a nota nova primeiro (a pessoa fechou a tela esperando a SEFAZ), o aviso sumia e a
   antiga continuava autorizada no Bling, sem ninguém pra lembrar: duas notas da mesma venda. */
/** o ML aceitou a nota `novaId`: se ela é a substituta de uma recusada, anota. Devolve o id da antiga, ou null (não é substituta de ninguém).
    Lança se o registro não dá pra ler ou gravar: quem chama não pode tirar o aviso sem isto. */
function aceita(dir, novaId) {
  const id = String(novaId == null ? '' : novaId);
  if (!id) return null;
  const todas = ler(dir);
  const antiga = Object.keys(todas).find((k) => { const r = todas[k]; return !!r && r.estado === 'criada' && !r.teste && String(r.nova_id) === id; });
  if (!antiga) return null;
  if (!todas[antiga].no_ml_em) { todas[antiga] = Object.assign({}, todas[antiga], { no_ml_em: new Date().toISOString() }); gravar(dir, todas); }
  return antiga;
}
/** o conserto dessa nota recusada ainda não terminou? → { estado, nova_numero } | null (não há conserto, é de teste, ou o ML já aceitou a nova) */
function aberto(dir, antigaId) {
  const r = de(dir, antigaId);
  return r && !r.teste && !r.no_ml_em ? { estado: r.estado, nova_numero: r.nova_numero || null } : null;
}
/** tira o registro — NUNCA o de nota criada. Devolve true se tirou. */
function soltar(dir, nfId) {
  const todas = ler(dir);
  const k = String(nfId);
  if (!todas[k] || todas[k].estado === 'criada') return false;
  delete todas[k];
  gravar(dir, todas);
  return true;
}

/* 25/12/2026 (auditoria do Codex A060) — A NOTA QUE O ROBÔ NÃO TRANSMITE. O Corrigir-NFs varre toda nota pendente da empresa e não
   perguntava de quem ela era: mandava pra SEFAZ até o rascunho de TESTE que a tela se recusa a emitir, e a nota substituta antes de
   alguém conferi-la contra a venda. Quem transmite (o robô e o reenvio à mão) pergunta aqui. Devolve o motivo pra segurar, ou null:
     · nota de teste: nunca;
     · substituta que ainda não passou pela conferência (nf-conserto-enviar anota `sefaz_pedida_em` só depois de conferir): espera;
     · criação em dúvida: a nota dessa venda pode ser justamente a que não se sabe se nasceu;
     · registro que não se deixa ler: não dá pra saber — segura e diz. */
function motivoPraSegurar(dir, nf) {
  let todas;
  try { todas = ler(dir); } catch (e) { return 'não consegui ler o registro das notas consertadas (' + String((e && (e.code || e.message)) || e).slice(0, 80) + ') — não sei se esta é uma nota de teste'; }
  const id = String((nf && nf.id) || ''), venda = String((nf && nf.numeroPedidoLoja) || '').trim();
  for (const [antiga, r] of Object.entries(todas)) {
    if (!r || antiga === id) continue;
    if (r.estado === 'criada') {
      if (String(r.nova_id) !== id) continue;
      if (r.teste) return 'nota de TESTE do conserto — nunca é transmitida; exclua no Bling';
      if (!r.sefaz_pedida_em) return 'nota substituta que ainda não foi conferida — termine o conserto da nota recusada no checkout';
    } else if (venda && String(r.pedido_ml || '').trim() === venda) {
      return 'a criação da nota substituta desta venda ficou em dúvida — confira no Bling e resolva o conserto da nota recusada';
    }
  }
  return null;
}

module.exports = { motivoPraSegurar, arquivo, ler, de, abrir, fechar, duvida, soltar, anotar, aceita, aberto };
