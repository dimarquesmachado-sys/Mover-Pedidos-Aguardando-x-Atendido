'use strict';
/* 24/12/2026 (auditoria do Codex, A322) — A ENTRADA DA TOOLBOX SAI DO CONTRATO.

   A extensão não lê o contrato-empresas.json (ela roda no navegador, instalada à mão): a lista dela é o
   toolbox-extensao/tb-empresas.js, e o scripts/teste-toolbox-ficha-empresas.js acusa a empresa que está num e não no
   outro. Faltava não ter que COMPOR essa entrada de cabeça — id, apelidos, prefixos e pasta do checkout já estão no
   contrato. Quem usa: `node scripts/empresa.js toolbox <empresa>` e o passo 8 do `plano`.

   O que ela não sabe, não inventa: os ids do Bling do NF-e Fulfillment (`blingFull`) são medidos na tela da empresa —
   até lá os módulos que dependem deles nascem desligados em `sem`. */

const { carregar } = require('./registro');

/* 'bling' (Cookie Bling) e 'mlfull' (NF-e Fulfillment) só funcionam com o `blingFull` medido */
const SEM_ATE_MEDIR = ['bling', 'mlfull'];

/* Codex #1737: dois módulos do menu falam com partes do servidor que ainda têm lista PRÓPRIA de empresas. Sem a empresa
   lá, o link das Respostas dá 404 e o Frágil a recusa — o comando diz isso, em vez de entregar a entrada como pronta.
   Quando uma dessas listas passar a sair do contrato, tire-a daqui (o teste cobra). */
const LISTAS_PROPRIAS = [
  { modulo: 'Respostas Rápidas', arquivo: 'respostas-rapidas/index.js', trechos: ["const LOJAS_VALIDAS = ['AMBTOTAL', 'GIRASSOL', 'GIMPO'];", '(ambtotal|girassol|gimpo)'] },
  { modulo: 'Frágil', arquivo: 'fragil/data.js', trechos: ["const EMPRESAS = ['girassol', 'good', 'ambtotal'];"] },
];

/* { chave, ficha, linha, ordem } da empresa `alvo` (id ou apelido); null se o contrato não a tem */
function entradaDaToolbox(alvo, { registro = carregar({ servico: 'mover-pedidos' }) } = {}) {
  const e = registro.obter(alvo);
  if (!e) return null;
  const ficha = {
    nome: e.nome,
    curto: e.nome,
    emoji: '🏬',
    canonico: e.id,
    aliases: (e.aliases || []).filter((a) => a !== e.id),
    checkout: e.id + '-checkout-offline',
    devolucoes: e.slugHttp,
    fiscal: e.slugHttp,
    respostas: { loja: e.id.toUpperCase(), instancia: e.id },
    sem: [...(registro.temCapacidade(e.id, 'madeira-madeira') === true ? [] : ['mm']), ...SEM_ATE_MEDIR],
  };
  return { chave: e.id, ficha, linha: '  ' + JSON.stringify(e.id) + ': ' + JSON.stringify(ficha) + ',', ordem: JSON.stringify(e.id) };
}

/* a empresa já está na lista da extensão? (pelo id canônico: a AMB é `amb` lá e `ambtotal` aqui) */
function jaNaToolbox(id) {
  const { TB_EMPRESAS } = require('../../toolbox-extensao/tb-empresas.js');
  return Object.values(TB_EMPRESAS).some((f) => f.canonico === id);
}

module.exports = { entradaDaToolbox, jaNaToolbox, LISTAS_PROPRIAS };
