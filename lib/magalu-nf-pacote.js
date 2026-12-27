'use strict';
/* lib/magalu-nf-pacote.js — O PACOTE DE NOTAS DO MAGALU FULL (saiu do magalu-oauth/index.js em 26/12/2026 pra tratar as fichas A087 e A088 da auditoria do Codex).

   Quatro vezes por dia o Magalu entrega um ZIP com as notas do Full, que a Toolbox importa no Bling. Descoberto em 27/07 abrindo um ZIP real da AMB (183 XMLs): vêm
   TRÊS tipos juntos, em pastas diferentes — NfeVenda (saída), NfeRemessa pro operador logístico (saída) e NfeRetornoSimbolico (ENTRADA). A importação do
   Bling pergunta se o lote é de saída ou de entrada, então os dois são separados aqui, pelo <tpNF> de dentro do XML, não pelo nome da pasta.
     · A087: um arquivo cortado que começava com "PK" era gravado como o mais novo e a rodada contava como boa. Agora o pacote só vale depois de aberto INTEIRO
       (cada arquivo de dentro é lido, com a conferência do próprio ZIP); quebrado, a empresa sai como falha, o anterior continua sendo o mais novo e a recuperação tenta de
       novo. O pacote íntegro sem nota nenhuma é "sem notas", como o 404, e também não passa na frente do anterior.
     · O XML que abre mas não serve (cortado, sem chave ou sem dizer se é entrada ou saída) não derruba os outros: fica fora do que se oferece e é CONTADO em
       `indefinido`, que aparece no painel das notas e na saúde do sistema. Antes o cortado que ainda dizia o tipo ia junto, o Bling recusava, e o lote inteiro voltava.
     · A088: o nome tinha só o minuto, e uma 2ª rodada no mesmo minuto trocava o conteúdo por baixo do lote que a Toolbox já tinha levado — o recibo marcava como importada
       uma nota que nunca foi ao Bling. Agora um nome usado nunca é regravado (`nomeLivre`): o nome diz o lote.
     separar(buf) → { saida, entrada, indefinido, ilegiveis } — cada nota { nome, dados, chave }; lança se o ZIP não abre
     conferir(buf) → { vazio, notas: { saida, entrada, indefinido } } — lança (`quebrado`) se o ZIP não abre ou algum arquivo de dentro não sai inteiro
     nomeLivre(existe, empresa, dia, hora) → 'amb-2026-12-26-1200.zip' · NOME: o padrão do nome · doDono(nome, empresa) */
const NOME = /^([a-z]+)-\d{4}-\d{2}-\d{2}-\d{4}(?:\d{2})?\.zip$/;
const doDono = (nome, empresa) => { const m = NOME.exec(String(nome || '')); return !!m && m[1] === String(empresa); };

/* a chave de acesso (44 dígitos): o Id="NFe..." do XML é o lugar certo; sem ele, o nome do arquivo ({pedido}-{chave}.xml) */
function chaveDe(texto, nome) {
  const m = /Id="NFe(\d{44})"/.exec(texto) || /<chNFe>(\d{44})<\/chNFe>/.exec(texto) || /(\d{44})/.exec(String(nome || ''));
  return m ? m[1] : null;
}
function separar(buf) {
  const AdmZip = require('adm-zip'), zip = new AdmZip(buf), r = { saida: [], entrada: [], indefinido: [], ilegiveis: [] };
  for (const e of zip.getEntries()) {
    if (e.isDirectory) continue;
    const nome = e.entryName.split('/').pop(), xml = /\.xml$/i.test(nome); let dados;
    try { dados = e.getData(); if (!Buffer.isBuffer(dados) || dados.length !== e.header.size) throw new Error('tamanho diferente'); } catch (err) { r.ilegiveis.push(nome); continue; }
    if (!xml) continue;
    const texto = dados.toString('utf8'), tp = /<tpNF>\s*([01])\s*<\/tpNF>/.exec(texto), chave = chaveDe(texto, nome), inteiro = /<\/(?:\w+:)?(?:nfeProc|NFe)>\s*$/.test(texto);
    (inteiro && chave && tp ? (tp[1] === '1' ? r.saida : r.entrada) : r.indefinido).push({ nome, dados, chave });
  }
  return r;
}
function conferir(buf) {
  const quebrado = (motivo) => { const e = new Error('o pacote do Magalu veio quebrado: ' + motivo); e.quebrado = true; return e; };
  let s; try { s = separar(buf); } catch (e) { throw quebrado('o ZIP não abre (' + (buf ? buf.length : 0) + ' bytes; ' + String((e && e.message) || e).slice(0, 80) + ')'); }
  if (s.ilegiveis.length) throw quebrado(s.ilegiveis.length + ' arquivo(s) de dentro não saem inteiros');
  const notas = { saida: s.saida.length, entrada: s.entrada.length, indefinido: s.indefinido.length };
  return { vazio: notas.saida + notas.entrada + notas.indefinido === 0, notas };
}
/* hora: 'HHMMSS'. O nome de sempre tem o minuto; já usado, entram os segundos, e daí pra frente o próximo número que ninguém usou */
function nomeLivre(existe, empresa, dia, hora) {
  const min = String(hora).slice(0, 4), base = empresa + '-' + dia + '-' + min; if (!existe(base + '.zip')) return base + '.zip';
  for (let n = Number(String(hora).slice(4, 6)) || 0; n < 100; n++) { const x = base + String(n).padStart(2, '0') + '.zip'; if (!existe(x)) return x; }
  throw new Error('já há pacotes demais da ' + empresa + ' neste minuto — não gravo por cima de nenhum');
}
module.exports = { NOME, doDono, separar, conferir, nomeLivre };
