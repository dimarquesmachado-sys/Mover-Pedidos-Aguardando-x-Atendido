'use strict';
/* scripts/teste-galpao-recontou-caixa.js — 01/01/2027 — A LISTA DE SEPARAÇÃO ACOMPANHA A RECONTAGEM QUE MUDOU A 📦 CAIXA (auditoria do GPT, GW05).
   Três pessoas: uma contou 3 caixas de 10; outra abriu a lista; a terceira corrigiu pra 2 caixas de 15 (as mesmas 30 peças). A lista seguia
   com a caixa de 10: pegar 10 fechava sem perguntar das 5 que sobraram; pegar 15 (uma caixa inteira) pedia pra fechar uma de 10 que não existe.
     A  o caso do relatório, nas duas quantidades, com a tela aberta (ver) já mostrando a caixa de agora; fechar a caixa leva as 5 pra onde se diz;
     B  o que já foi separado não muda: pegou uma parte, recontaram, pegou o resto;
     C  a caixa que a lista ABRIU e não fechou, e a recontagem no meio: a seguinte é da caixa nova, e a aberta de antes não vira tarefa dela;
     D  recontada como caixas + soltas: a solta primeiro; como peça solta: não há caixa a fechar; de solta pra caixa: passa a haver;
     E  duas listas na mesma posição; dois leitores e o mesmo bipe repetido; reinício; ler não grava;
     F  a contagem que não lê, a posição sem o produto, as 📦 caixas com código: a lista fica como está. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
let _fim = false;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recontou-'));
process.on('exit', (c) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!c && !_fim) { console.error('✗ teste-galpao-recontou-caixa: terminou sem chegar ao fim'); process.exitCode = 1; } });
const GE = require('../lib/galpao-estoque'), GS = require('../lib/galpao-separacao');
let t = Date.parse('2027-01-01T12:00:00Z'), n = 0;
const agora = () => (t += 60000), P = 'A-01-01-01', S = 'A-01-01-02';
const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 400)); return r; };
const mundo = () => { n++; const e = GE.criar({ arquivo: path.join(dir, n + '-e.json') }), arqS = path.join(dir, n + '-s.json');
  const cria = (est) => GS.criar({ arquivo: arqS, estoque: est || e, ehDefeito: () => false });
  const m = { e, s: cria(), cria, arqS };
  m.contar = (q, pc, soltas, end, quem) => ok(e.definir(Object.assign({ endereco: end || P, sku: 'SKU', qtd: q, quem: quem || 'adriano', agora: agora() }, pc ? { master: true, por_caixa: pc } : { master: false }, soltas ? { soltas } : {})));
  m.lista = (q) => ok(m.s.criarLista({ pedidos: [{ id: 500 + (++n), numero: 'N' + n, marketplace: 'ml', itens: [{ sku: 'SKU', descricao: 'x', qtd: q }] }], quem: 'lucas', agora: agora() })).lista;
  m.bip = (L, q, o) => m.s.bipar(Object.assign({ id: L.id, endereco: P, sku: 'SKU', qtd: q, envio: 'recontou-' + String(++n).padStart(5, '0'), quem: 'lucas', agora: agora() }, o || {}));
  m.ver = (L) => { const l = ok(m.s.ver({ id: L.id })).lista, p = l.linhas[0].pegar[0]; return { estado: l.estado, pc: p.por_caixa, resta: p.resta, soltas: p.soltas_resta, aberta: p.caixa_aberta && [p.caixa_aberta.tirado, p.caixa_aberta.por_caixa], n: l.caixas_abertas }; };
  m.tem = (end) => { const x = e.ondeEsta('SKU').locais.find((l) => l.endereco === (end || P)); return x ? [x.qtd, x.master === true, x.por_caixa, x.soltas] : null; };
  m.fechar = (L, o) => m.s.fecharCaixa(Object.assign({ id: L.id, endereco: P, sku: 'SKU', quem: 'lucas', agora: agora() }, o));
  return m; };

/* ═══ A ═══ */
{ const m = mundo(); m.contar(30, 10); const L = m.lista(10);
  assert.deepStrictEqual(m.ver(L), { estado: 'aberta', pc: 10, resta: 10, soltas: undefined, aberta: undefined, n: 0 });
  const arq = fs.readFileSync(m.arqS, 'utf8'); m.contar(30, 15, 0, P, 'ygor');
  assert.strictEqual(m.ver(L).pc, 15, '⚠️ GW05 — a tela da lista já mostra a caixa de agora'); assert.strictEqual(fs.readFileSync(m.arqS, 'utf8'), arq, 'E — ver a lista não grava nada');
  const r = ok(m.bip(L, 10));
  assert.deepStrictEqual([r.lista.estado, m.ver(L)], ['aberta', { estado: 'aberta', pc: 15, resta: 0, soltas: undefined, aberta: [10, 15], n: 1 }], '⚠️ GW05 — pegou 10 de uma caixa de 15: a lista espera dizer pra onde vão as 5');
  const f = ok(m.fechar(L, { tinha: 15, para: S }));
  assert.deepStrictEqual([f.lista.estado, m.tem(), m.tem(S)], ['concluida', [15, true, 15, undefined], [5, false, undefined, undefined]], 'uma caixa de 15 fechada e 5 soltas com destino'); }
{ const m = mundo(); m.contar(30, 10); const L = m.lista(15); m.contar(30, 15);
  const r = ok(m.bip(L, 15));
  assert.deepStrictEqual([r.lista.estado, r.lista.caixas_abertas, m.tem()], ['concluida', 0, [15, true, 15, undefined]], '⚠️ GW05 — saiu a caixa inteira de 15: nenhuma tarefa inventada'); }

/* ═══ B ═══ */
{ const m = mundo(); m.contar(60, 10); const L = m.lista(40); ok(m.bip(L, 10)); m.contar(45, 15);
  assert.deepStrictEqual([m.ver(L).pc, m.ver(L).resta], [15, 30], 'B — a caixa de agora no que falta');
  ok(m.bip(L, 15)); assert.deepStrictEqual(m.ver(L), { estado: 'aberta', pc: 15, resta: 15, soltas: undefined, aberta: undefined, n: 0 }, 'as 10 de antes não entram na conta da caixa de 15');
  assert.strictEqual(ok(m.bip(L, 15)).lista.estado, 'concluida'); assert.deepStrictEqual(m.tem(), [15, true, 15, undefined]); }

/* ═══ C ═══ */
{ const m = mundo(); m.contar(60, 10); const L = m.lista(19); ok(m.bip(L, 4)); m.contar(60, 15);   /* (abriu uma de 10; recontaram tudo em caixas de 15 fechadas) */
  ok(m.bip(L, 15)); const v = m.ver(L);
  assert.deepStrictEqual([v.estado, v.aberta, m.tem()], ['concluida', undefined, [45, true, 15, undefined]], 'C — a caixa de 15 saiu inteira; a aberta de antes foi resolvida por quem recontou'); }

/* ═══ D ═══ */
{ const m = mundo(); m.contar(30, 10); const L = m.lista(10); m.contar(30, 12, 6);
  assert.deepStrictEqual([m.ver(L).pc, m.ver(L).soltas], [12, 6], 'D — caixas de 12 e 6 soltas: a solta primeiro');
  const r = ok(m.bip(L, 10));
  assert.deepStrictEqual([r.lista.estado, m.tem()], ['concluida', [20, true, 12, 8]], 'as 6 soltas e 4 de uma caixa aberta ali: sobram 1 caixa e 8 soltas'); }
{ const m = mundo(); m.contar(30, 10); const L = m.lista(13); m.contar(30);
  assert.deepStrictEqual([m.ver(L).pc, m.ver(L).resta], [undefined, 13]);
  const r = ok(m.bip(L, 13)); assert.deepStrictEqual([r.lista.estado, r.lista.caixas_abertas, m.tem()], ['concluida', 0, [17, false, undefined, undefined]], 'D — virou peça solta: não há caixa a fechar'); }
{ const m = mundo(); m.contar(30); const L = m.lista(13); ok(m.bip(L, 3)); m.contar(24, 12);
  assert.strictEqual(m.ver(L).pc, 12); ok(m.bip(L, 10)); assert.deepStrictEqual(m.ver(L).aberta, [10, 12], 'D — de solta pra caixa de 12: 10 saíram de uma caixa (as 3 de antes, não)'); }

/* ═══ E ═══ */
{ const m = mundo(); m.contar(60, 10); const L1 = m.lista(15), L2 = m.lista(15); m.contar(60, 15);
  assert.deepStrictEqual([m.ver(L1).pc, m.ver(L2).pc], [15, 15], 'E — as duas listas');
  const envio = 'recontou-mesmo', r1 = ok(m.bip(L1, 15, { envio })); m.s = m.cria();   /* (reiniciou antes de a tela receber a resposta) */
  const r2 = ok(m.bip(L1, 15, { envio, quem: 'ygor' }));
  assert.deepStrictEqual([r1.lista.estado, r2.repetido, m.tem()], ['concluida', true, [45, true, 15, undefined]], 'o mesmo bipe de novo não tira outra vez');
  assert.strictEqual(ok(m.bip(L2, 15, { quem: 'ygor' })).lista.estado, 'concluida'); assert.deepStrictEqual(m.tem(), [30, true, 15, undefined]); }
{ const m = mundo(); m.contar(30, 10, 0); const L1 = m.lista(4), L2 = m.lista(4); m.contar(30, 12, 6);
  assert.deepStrictEqual([m.ver(L1).soltas, m.ver(L2).soltas].sort(), [2, 4], 'E — as 6 soltas não são prometidas duas vezes'); }

/* ═══ F ═══ */
{ const m = mundo(); m.contar(30, 10); const L = m.lista(10); m.contar(30, 15);
  const semLer = m.cria(Object.assign({}, m.e, { ondeEstao: () => ({ ok: false, erro: 'x' }) })), antiga = m.cria(Object.assign({}, m.e, { ondeEstao: undefined }));
  for (const s of [semLer, antiga]) assert.strictEqual(ok(s.ver({ id: L.id })).lista.linhas[0].pegar[0].por_caixa, 10, 'F — sem ler a contagem, a lista fica como está (não chuta)');
  /* e o bipe, mesmo assim, conta pela caixa que a contagem disse que estava lá */
  const r = ok(antiga.bipar({ id: L.id, endereco: P, sku: 'SKU', qtd: 10, envio: 'recontou-antiga', quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual(r.lista.linhas[0].pegar[0].caixa_aberta && [r.lista.linhas[0].pegar[0].caixa_aberta.tirado, r.lista.linhas[0].pegar[0].caixa_aberta.por_caixa], [10, 15]); }
{ const m = mundo(); m.contar(30, 10); const L = m.lista(10); ok(m.e.mover({ de: P, para: S, sku: 'SKU', quem: 'ygor', agora: agora() }));
  assert.deepStrictEqual([m.ver(L).pc, m.ver(L).resta], [10, 10], 'F — a posição ficou sem o produto: a lista fica como está, e o bipe diz que não tem');
  const r = m.bip(L, 10); assert.deepStrictEqual([r.ok, r.falta], [false, true]); }
_fim = true;
console.log('ok — 📦 a lista de separação acompanha a recontagem que mudou a caixa: a caixa de agora no que falta, o que já saiu não muda, nenhuma caixa aberta inventada');
