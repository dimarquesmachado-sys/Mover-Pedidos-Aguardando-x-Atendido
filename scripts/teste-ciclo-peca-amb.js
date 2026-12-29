'use strict';
/* 30/10 — o CICLO do checkout em peça única (lib/checkout/ciclo-empresa): a AMB. Prova (scripts/_ciclo-origem.js):
   · toda linha de código NOVA no ciclo como a AMB o roda vem do ciclo de antes de outra empresa (com os nomes da AMB) —
     a guarda do despacho desligado (GOOD), o índice do catálogo com foto e nome composto e o log da NF corrigida (Girassol);
   · toda linha que SAIU está na lista revisada (scripts/fixtures/ciclo-amb-trocadas.json);
   · a AMB exporta as mesmas funções de antes; o estado é de cada instância; peça sem configuração recusa. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const { conferir } = require('./_ciclo-origem');
const r = conferir(raiz, 'amb', 'amb-checkout-offline');
assert.ok(r.novas.length > 0 && r.sumiram.length <= 59,   /* 28/12 (Codex A159): + as duas que apagavam a pasta do finalizado sem conferir a cópia da reimpressão. 26/12: + a etiqueta e a nota gravadas inteiras (lib/escrita-atomica). 25/12 (auditoria A021/A022/A023): + uma mudança de situação por finalização. 25/12 (auditoria A158): + a limpeza dos antigos. 25/12 (auditoria A019): + a leitura da página da lista e a confirmação um a um. 22/12 (auditoria A024): + as 5 da consulta que decide o "pedido excluído" (só o 404 da própria consulta encerra). 16/12 (Codex A041): + as 2 que gravam a etiqueta (agora atômicas). 15/12: + a leitura da resposta da Shopee e o freio (a Shopee segurando a etiqueta) */   /* 09/12: + as 3 que ganham a medida do produto (`dim` no componente guardado do kit, no componente do pedido e no item simples — o 2º passo das ONDAS). 06/12: + o import dos produtos com o codigosDaEmbalagem (o GTIN da 📦 embalagem marcado no índice). 03/12 (Codex #1093): + as 3 do índice que guarda todo produto (o status com todos_os_skus); + a gravação final que diz se gravou (4ª). 16/11 (Codex P2-5 r2): + o catch por pedido que repropaga se substituída. 15/11 (Codex P2-5):+ 5 da trava com dono/geração (rodando/resumo). 07/11: + a última linha do manifesto (ganhou a vírgula pro pick) — na lista revisada; 15/11 (Codex P1 nº 7): + o `ultimoSync` que ganhou `reabertosNoMeio` (as `_marcar` com geração trocam linhas que já estavam na lista) */
   'a AMB mudou mais do que o previsto: ' + r.sumiram.length + ' linha(s) saíram');   /* 4 da peça + o sincronizar do Codex #774 + as 13 da sincronização dos conferidos sobre a lista atual (01/11, Codex F02) — todas na lista revisada das trocadas */
const txt = require('./_fonte-ciclo').ler(raiz, 'amb-checkout-offline/ciclo.js');
for (const [o, por] of [["const UNS_FULL_CASA = ['2920348', '2920232', '2839148', '3456195'];", 'as unidades Full da casa'], ["SH_URL + '/amb/interno/etiqueta", 'a loja /amb na Shopee'],
  ["_agF3.registrar('amb',", 'a chave fiscal'], ["require('../ambtotal/mlTokenManager')", 'o token do ML dela'], ['const UN_FULL = unsFullEfetivas();', 'o filtro de Full por unidade'],
  ["if (_logiML === 'fulfillment') {", 'a venda Full do ML fora da fila'],
  /* 25/12 (auditoria A019): a AMB também confirma um a um antes de tirar do cache, como a Girassol; Codex #774: o sincronizar
     tira o Full só com o despacho configurado (o dela está) */
  ['if (true || aRemover.length > limiteSeguro || atendidos.length === 0 || fullNoLote > 0) {', 'a confirmação um a um'],
  ['sincronizarConferidos(Number(SIT_DESPACHADOS) ? new Set(', 'o sincronizar com o Full só quando despacha']]) {
  assert.ok(txt.includes(o), 'a AMB perdeu ' + por + ' (' + o + ')');
}
const mod = require(path.join(raiz, 'amb-checkout-offline', 'ciclo.js'));
const exportsAntes = /module\.exports = \{([^}]*)\}/.exec(fs.readFileSync(path.join(__dirname, 'fixtures', 'ciclo-amb-antes.js'), 'utf8'))[1].split(',').map((x) => x.trim().split(':')[0].trim()).filter(Boolean);
assert.deepStrictEqual(Object.keys(mod).sort(), exportsAntes.sort(), 'a AMB não exporta as mesmas funções de antes');
const { criarCiclo } = require('../lib/checkout/ciclo-empresa');
const baseFake = require(path.join(raiz, 'amb-checkout-offline', 'base.js'));
const cfg = (env) => ({ base: baseFake, nf: {}, etiquetas: {}, comum: {}, produtos: {}, arquivo: {}, separacao: {}, prefixoEnv: env, empresaFiscal: env.toLowerCase(),
  mlTokenManager: () => ({}), mlApi: () => ({}), unsFullCasa: ['1'], unsEmissaoPropriaCasa: [] });
const c1 = criarCiclo(cfg('XBKP')), c2 = criarCiclo(cfg('YBKP'));
assert.ok(c1.getUltimoResumo !== c2.getUltimoResumo && c1.unsFullEfetivas !== c2.unsFullEfetivas, 'as instâncias dividem as funções/estado');
let erro = null; try { criarCiclo({ base: baseFake }); } catch (e) { erro = e.message; }
assert.ok(erro && /falta peça da empresa/.test(erro), 'peça sem a configuração da empresa tinha que recusar: ' + erro);
console.log('ok — ciclo da AMB na peça: ' + r.novas.length + ' linha(s) novas, todas de origem conhecida; ' + r.sumiram.length + ' trocadas (lista revisada); mesmas funções; estado por instância');
