'use strict';
/* 📦 OS PEDIDOS QUE JÁ ESTAVAM NA FILA QUANDO O VOLUMES CHEGOU (21/12/2026 — Codex #1438; lib/produto-volumes-varredura). Prova:
   · lê no Bling só os SKUs das peças bipadas (o item; no kit, cada componente) que o registro não tem, uma vez cada;
   · grava o Volumes (o de 2+); o de 1 não cria registro; o que já tinha registro não é relido nem mudado;
   · terminou sem falha: marca feito e não roda mais; com falha (o Bling fora, o detalhe de outro produto): não marca, anota os já
     lidos e, na próxima, lê só o que faltou;
   · o registro ilegível: não varre; o id que não é número não vira caminho;
   · o ciclo chama só fora do horário do galpão, com os pedidos da fila que não vão ser baixados de novo. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const VOL = require('../lib/produto-volumes');
const VV = require('../lib/produto-volumes-varredura');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'volumes-varredura-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  const D = path.join(tmp, 'cache');
  const pedido = (id, itens) => { fs.mkdirSync(path.join(D, String(id)), { recursive: true }); fs.writeFileSync(path.join(D, String(id), 'pedido.json'), JSON.stringify({ id, itens })); };
  pedido(1, [{ sku: 'GH1T', tipo: 'simples' }, { sku: 'CABO', tipo: 'simples' }]);
  pedido(2, [{ sku: 'KIT', tipo: 'kit', componentes: [{ sku: 'MESA' }, { sku: 'CABO' }] }, { sku: 'gh1t', tipo: 'simples' }]);
  pedido(3, [{ sku: 'JA', tipo: 'simples' }, { sku: 'SUMIU', tipo: 'simples' }]);
  VOL.marcar(D, 'JA', 2, 'Diego', Date.now());
  const BLING = { GH1T: { id: 1, codigo: 'GH1T', volumes: 2 }, CABO: { id: 2, codigo: 'CABO', volumes: 1 }, MESA: { id: 3, codigo: 'MESA', volumes: 3 }, JA: { id: 4, codigo: 'JA', volumes: 1 }, KIT: { id: 5, codigo: 'KIT' } };
  const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
  let fora = new Set(), outro = new Set();
  const consultas = [];
  const blingGet = async (u) => {
    const m = /^\/produtos\?codigo=([^&]+)&limite=100$/.exec(u);
    const sku = m && decodeURIComponent(m[1]); consultas.push(sku);
    if (fora.has(sku)) return { ok: false, status: 429 };
    const p = BLING[sku]; return { ok: true, data: { data: p ? [{ id: p.id, codigo: p.codigo }] : [] } };
  };
  const produtoDetalhe = async (id) => { const p = Object.values(BLING).find((x) => x.id === id); return p && outro.has(p.codigo) ? { id: 99, codigo: 'OUTRO' } : p ? JSON.parse(JSON.stringify(p)) : null; };
  const rodar = (ids) => VV.varrerJaCacheados({ CACHE_DIR: D, ids, readJson, blingGet, produtoDetalhe, agora: () => Date.UTC(2026, 11, 21, 23, 0) });

  /* 1ª noite: o Bling fora pro MESA (componente do kit) e o detalhe de outro produto pro CABO — não marca feito */
  fora = new Set(['MESA']); outro = new Set(['CABO']);
  let r = await rodar([1, 2, 3, '../x', 'abc']);
  assert.deepStrictEqual([r.feito, r.faltou.sort(), VOL.volumesDe(D, 'GH1T'), VOL.volumesDe(D, 'JA'), VV.feito(D)], [false, ['CABO', 'MESA'], 2, 2, false],
    'o GH1T gravado; o JA (o admin marcou) nem relido; o que falhou fica pra próxima');
  assert.deepStrictEqual(consultas.slice().sort(), ['CABO', 'GH1T', 'MESA', 'SUMIU', 'sumiu'], 'só as peças bipadas (o KIT não, os componentes sim), uma vez cada (o gh1t do pedido 2 é o mesmo GH1T; o que não existe, nas duas grafias)');
  /* 2ª noite: só o que faltou */
  fora = new Set(); outro = new Set(); consultas.length = 0;
  r = await rodar([1, 2, 3]);
  assert.deepStrictEqual([r.feito, consultas.slice().sort(), VOL.volumesDe(D, 'MESA'), VOL.ler(D).skus.CABO, VV.feito(D)], [true, ['CABO', 'MESA'], 3, undefined, true],
    'lê só o que faltou; o MESA (3) gravado; o CABO (1) sem registro; feito');
  consultas.length = 0;
  assert.deepStrictEqual([await rodar([1, 2, 3]), consultas], [{ ok: true, jaFeito: true }, []], 'feito: não roda mais');

  /* o registro ilegível: não varre */
  const D2 = path.join(tmp, 'cache2'); fs.mkdirSync(D2, { recursive: true }); fs.writeFileSync(VOL.arquivo(D2), '{');
  consultas.length = 0;
  r = await VV.varrerJaCacheados({ CACHE_DIR: D2, ids: [1], readJson, blingGet, produtoDetalhe });
  assert.deepStrictEqual([r.ok, consultas, VV.feito(D2)], [false, [], false]);
  /* o registro que não grava (o disco): fica pra próxima */
  const D3 = path.join(tmp, 'cache3'); fs.mkdirSync(path.join(D3, '7'), { recursive: true }); fs.writeFileSync(path.join(D3, '7', 'pedido.json'), JSON.stringify({ itens: [{ sku: 'GH1T' }] }));
  const ren = fs.renameSync; fs.renameSync = () => { throw new Error('disco'); };
  try { r = await VV.varrerJaCacheados({ CACHE_DIR: D3, ids: [7], readJson, blingGet, produtoDetalhe }); } finally { fs.renameSync = ren; }
  assert.deepStrictEqual([r.feito, r.faltou, VV.feito(D3)], [false, ['GH1T'], false], 'o Volumes que não gravou: não marca feito');

  /* uma leitura nova no meio da varredura (o ciclo baixou um pedido novo com o GH1T, Bling dizendo 3): a varredura não passa por cima */
  const D4 = path.join(tmp, 'cache4'); fs.mkdirSync(path.join(D4, '8'), { recursive: true }); fs.writeFileSync(path.join(D4, '8', 'pedido.json'), JSON.stringify({ itens: [{ sku: 'GH1T' }] }));
  r = await VV.varrerJaCacheados({ CACHE_DIR: D4, ids: [8], readJson, blingGet, produtoDetalhe: async (id) => { VOL.doBling(D4, 'GH1T', 3, Date.now()); return produtoDetalhe(id); } });
  assert.deepStrictEqual([r.feito, VOL.volumesDe(D4, 'GH1T')], [true, 3], 'o 3 lido no meio fica (o 2 da varredura só preencheria o vazio)');

  /* (Codex #1438) o pedido com "gh1t" e o Bling com "GH1T" (o ?codigo= diferencia maiúscula): acha pela outra grafia */
  const D5 = path.join(tmp, 'cache5'); fs.mkdirSync(path.join(D5, '9'), { recursive: true }); fs.writeFileSync(path.join(D5, '9', 'pedido.json'), JSON.stringify({ itens: [{ sku: 'gh1t' }] }));
  consultas.length = 0;
  r = await VV.varrerJaCacheados({ CACHE_DIR: D5, ids: [9], readJson, blingGet, produtoDetalhe });
  assert.deepStrictEqual([r.feito, VOL.volumesDe(D5, 'GH1T'), consultas], [true, 2, ['gh1t', 'GH1T']], 'a grafia do pedido, depois a maiúscula');

  /* o ciclo: chama só fora do galpão, com os pedidos da fila que não vão ser baixados de novo */
  const ciclo = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/ciclo-empresa.js'), 'utf8');
  assert.ok(ciclo.includes("if (!require('../produto-volumes-varredura').feito(CACHE_DIR) && require('./contexto-fundo').janelaRotinaPesada().ok) {"), 'fora do horário do galpão, até ficar feito');
  assert.ok(ciclo.includes("ids: Object.keys(man).filter(id => man[id] && man[id].tem_etiqueta),"), 'os pedidos do cache (o manifesto), não da lista do Bling desta rodada (Codex #1438: a lista pela metade marcaria feita sem olhar todos)');

  _fim = true;
  console.log('ok — 📦 a varredura dos pedidos já baixados: só os SKUs sem registro das peças bipadas, uma vez; o que falhou fica pra próxima; feito, não roda mais; só fora do galpão');
})().catch((e) => { console.error(e); process.exit(1); });
