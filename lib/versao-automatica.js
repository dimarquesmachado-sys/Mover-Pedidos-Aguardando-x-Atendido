'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   A VERSÃO AUTOMÁTICA (11/12/2026) — o PADRÃO de versão das telas deste repositório: o WMS, o checkout offline, o ponto…
   O dono: "Numero aleatório de versão, não resolveria isso?" → "Acho q é melhor hein? Dá pra trabalhar em mais de um PR ao mesmo
   tempo" → "Faz lib multiempresa, checkout offline, mapeamento, devoluções, etc, ponto … vamos fazer isso virar o padrão".
   Antes, cada app guardava a versão num número dentro do código (o WMS "v155", o checkout "b185", o ponto "b7") e TODO PR subia
   o número na MESMA linha: dois PRs abertos davam conflito, e o merge de um deixava o outro pra trás. Agora nenhum PR mexe em
   versão — ela é calculada quando o servidor sobe, dos arquivos do app como estão:
   - `marca`: a impressão digital do CONTEÚDO dos arquivos do app (sha256, 12 letras; o fim de linha do Windows não conta). Muda
     quando um arquivo do app muda, e só então — reiniciar o servidor não muda. É o `id` que a tela aberta compara com o do
     servidor pra se atualizar sozinha;
   - `quando` / `texto`: a hora do arquivo mais novo do app — no Render, a do deploy (o código chega novo a cada deploy) —, em
     Brasília: "11/12 14:05". É o que a pessoa olha pra saber se a atualização pegou.
   criar({ raiz, pastas: [[pasta, regra]], arquivos?: [caminho] }) → { marca, id, quando, texto, arquivos } — calculada UMA vez
   por servidor (guardada; `recalcular: true` calcula de novo — os testes). `pastas`: em cada pasta (relativa à `raiz`), os
   arquivos cujo NOME casa com a regra; `arquivos`: os avulsos. A lista vai em ordem (não depende do disco). Sem nenhum arquivo:
   erro — uma versão de nada esconderia o app inteiro fora da conta.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const guardadas = new Map();
const DESDE = Date.parse('2024-01-01T00:00:00Z');

function listar(o) {
  const r = [];
  for (const [pasta, regra] of o.pastas || []) for (const f of fs.readdirSync(path.join(o.raiz, pasta)).sort()) if (regra.test(f)) r.push(pasta + '/' + f);
  for (const a of o.arquivos || []) if (r.indexOf(a) < 0) r.push(a);
  return r;
}
/* "11/12 14:05", em Brasília */
function textoDa(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return p.day + '/' + p.month + ' ' + p.hour + ':' + p.minute;
}
function calcular(o) {
  if (!o || !o.raiz) throw new Error('versao-automatica: falta a raiz');
  const lista = listar(o);
  if (!lista.length) throw new Error('versao-automatica: nenhum arquivo na conta');
  const h = crypto.createHash('sha256');
  let mais = 0;
  for (const a of lista) {
    const p = path.join(o.raiz, a);
    h.update(a + '\n' + fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') + '\n');
    const m = fs.statSync(p).mtimeMs;
    if (m > mais) mais = m;
  }
  const marca = h.digest('hex').slice(0, 12);
  /* a hora do disco que não diz nada (um empacotador que zera a data dos arquivos — 1970): a hora em que o servidor subiu */
  const ms = mais >= DESDE ? mais : Date.now();
  return { marca, id: marca, quando: new Date(ms).toISOString(), texto: textoDa(ms), arquivos: lista };
}
function criar(o) {
  const chave = JSON.stringify([o && o.raiz, (o && o.pastas || []).map(([p, r]) => [p, String(r)]), o && o.arquivos]);
  if (!(o && o.recalcular === true) && guardadas.has(chave)) return guardadas.get(chave);
  const v = calcular(o);
  guardadas.set(chave, v);
  return v;
}

module.exports = { criar, textoDa };
