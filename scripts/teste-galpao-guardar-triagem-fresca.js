'use strict';
/* scripts/teste-galpao-guardar-triagem-fresca.js — 01/01/2027 — auditoria do GPT, ficha GW03 (W03 no relatório: "A tela pode saber que é
   defeito enquanto a validação individual ainda aceita como boa"). A prova dele (docs/auditoria-gpt-2027-01-provas/guarda.cjs): a leitura
   individual guardou uma peça APROVADA; a triagem mudou pra DEFEITO; 1,5 s depois o 📥 Guardar ainda deixou a peça entrar em posição de
   venda (a resposta ficava guardada 20 s). Quem GRAVA tem de perguntar na hora. O código de PRODUÇÃO:
     A  lib/galpao-triagem-devolucao › triagemDe({ fresca: true }) — não lê a guardada; a resposta nova toma o lugar dela; a que não veio
        é "não sei" (não vale pela guardada nem a apaga); a resposta de uma pergunta mais velha que chega depois não passa por cima;
        sem `fresca`, a guardada segue valendo (quem só sugere); e a resposta do LOTE (a lista da tela) toma o lugar da guardada;
     B  a rota POST /guardar-posicao (lib/checkout/rotas-galpao-entradas), nas duas empresas do galpão, com o leitor de produção: a peça
        que virou defeito dentro dos 20 s é RECUSADA em posição de venda (409, nada guardado) e entra na área de defeito; o Devoluções
        que não responde na hora de gravar não guarda nada, mesmo com resposta boa guardada; o mesmo envio de novo não soma. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-guardar-fresca-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'cad.json');   /* (o cadastro das posições: nunca o de /data) */
const G = require('../lib/galpao-enderecos');
const TD = require('../lib/galpao-triagem-devolucao');
const RE = require('../lib/checkout/rotas-galpao-entradas');
const GEst = require('../lib/galpao-estoque');
const CHAVE = 'chave-de-teste-do-devolucoes-0123456789';
const IT = (sku, boas, defeito) => ({ sku, boas: boas || 0, defeito: defeito || 0, indefinido: 0, sem_chegada: 0 });
const BOA = [IT('PECA', 1, 0)], DEFEITO = [IT('PECA', 0, 1)];

(async () => {
  /* ═══ A — o leitor ═══ */
  { let agora = 1000, itens = BOA, idas = 0, cai = false;
    const c = TD.criar({ url: 'https://dev.exemplo.com', chave: CHAVE, guardaMs: 20000, agora: () => agora, prazoMs: 30,
      buscar: async () => { idas++; return cai ? { status: 500, json: async () => ({}) } : { status: 200, json: async () => ({ ok: true, triagens: { 77: { itens } } }) }; } });
    const ler = (extra) => c.triagemDe(Object.assign({ empresa: 'good', nota: '77' }, extra || {}));
    assert.deepStrictEqual([(await ler()).itens, idas], [BOA, 1], 'a 1ª leitura: a peça está aprovada, e fica guardada');
    itens = DEFEITO; agora += 1500;
    assert.deepStrictEqual([(await ler()).itens, idas], [BOA, 1], 'sem `fresca`, 1,5 s depois: a guardada (quem só sugere não vai de novo)');
    assert.deepStrictEqual([(await ler({ fresca: true })).itens, idas], [DEFEITO, 2], '⚠️ GW03: com `fresca`, pergunta de novo e traz o DEFEITO');
    assert.deepStrictEqual([(await ler()).itens, idas], [DEFEITO, 2], '⚠️ GW03: a resposta nova tomou o lugar da guardada (a sugestão não segue dizendo "boa")');
    assert.deepStrictEqual([(await ler({ fresca: 'sim' })).itens, idas], [DEFEITO, 2], '`fresca` é só o true');
    cai = true;
    const r = await ler({ fresca: true });
    assert.ok(r.ok === false && !r.sem_config && /tente de novo/.test(r.erro) && !JSON.stringify(r).includes(CHAVE), '⚠️ GW03: a fresca que não veio é "não sei" — não responde com a guardada: ' + JSON.stringify(r));
    assert.deepStrictEqual([(await ler()).itens, idas], [DEFEITO, 3], 'e o "não sei" não apagou nem trocou a guardada'); }
  /* a resposta do LOTE (a lista da tela) toma o lugar da guardada — a prova do GPT: "cache não pode contrariar lote mais novo" */
  { let agora = 1000, itens = BOA, idas = 0;
    const c = TD.criar({ url: 'https://dev.exemplo.com', chave: CHAVE, guardaMs: 20000, agora: () => agora, prazoMs: 30,
      buscar: async (u, o) => { idas++; const t = {}; for (const n of JSON.parse(o.body).ids) if (n !== '79') t[n] = n === '78' ? { itens: 'torto' } : { itens }; return { status: 200, json: async () => ({ ok: true, triagens: t }) }; } });
    const ler = (nota, empresa) => c.triagemDe({ empresa: empresa || 'good', nota });
    assert.deepStrictEqual([(await ler('77')).itens, (await ler('79')).triada, idas], [BOA, false, 2], 'a leitura individual guardou: a 77 aprovada, a 79 sem triagem');
    itens = DEFEITO; agora += 1500;
    const lote = await c.triagensDe({ empresa: 'good', notas: ['77', '78', '79'] });
    assert.deepStrictEqual([lote.ok, lote.triagens['77'].itens, '78' in lote.triagens, lote.triagens['79'].triada, idas], [true, DEFEITO, false, false, 3], 'o lote trouxe o DEFEITO da 77 (a 78 veio fora do combinado: fica de fora)');
    assert.deepStrictEqual([(await ler('77')).itens, idas], [DEFEITO, 3], '⚠️ GW03: a leitura individual, 1,5 s depois, já diz DEFEITO — e sem ir de novo');
    assert.deepStrictEqual([await ler('77'), idas], [{ ok: true, triada: true, itens: DEFEITO }, 3], 'no mesmo formato da resposta individual');
    const r78 = await ler('78');
    assert.deepStrictEqual([r78.ok, idas], [false, 4], 'a nota que veio fora do combinado no lote NÃO ficou guardada como boa nem como "sem triagem": pergunta, e é "não sei"');
    assert.deepStrictEqual([(await ler('77', 'ambtotal')).itens, idas], [DEFEITO, 5], 'a guardada pelo lote é da EMPRESA do lote: a outra pergunta'); }
  /* a resposta da pergunta mais VELHA que chega depois não passa por cima da mais nova */
  { let agora = 1000; const soltar = [];
    const c = TD.criar({ url: 'https://dev.exemplo.com', chave: CHAVE, guardaMs: 20000, agora: () => agora, prazoMs: 5000,
      buscar: () => new Promise((ok) => soltar.push((itens) => ok({ status: 200, json: async () => ({ ok: true, triagens: { 77: { itens } } }) }))) });
    const velha = c.triagemDe({ empresa: 'good', nota: '77', fresca: true });
    const nova = c.triagemDe({ empresa: 'good', nota: '77', fresca: true });   /* (Codex #2701: no MESMO milissegundo — quem manda é a ordem, não o relógio) */
    await new Promise((s) => setImmediate(s));
    assert.strictEqual(soltar.length, 2, 'as duas perguntas saíram');
    soltar[1](DEFEITO); assert.deepStrictEqual((await nova).itens, DEFEITO);
    agora += 100;
    soltar[0](BOA); assert.deepStrictEqual((await velha).itens, BOA, '(quem perguntou recebe a resposta dele)');
    agora += 100;
    assert.deepStrictEqual([(await c.triagemDe({ empresa: 'good', nota: '77' })).itens, soltar.length], [DEFEITO, 2], '⚠️ a guardada é a da pergunta mais NOVA, não a que chegou por último'); }

  /* ⚠️ Codex #2701 — o LOTE que saiu antes e chega depois da fresca, no mesmo milissegundo, não devolve o "boa" pra guardada */
  { const agora = 1000, soltar = [];
    const c = TD.criar({ url: 'https://dev.exemplo.com', chave: CHAVE, guardaMs: 20000, agora: () => agora, prazoMs: 5000,
      buscar: () => new Promise((ok) => soltar.push((itens) => ok({ status: 200, json: async () => ({ ok: true, triagens: { 77: { itens } } }) }))) });
    const lote = c.triagensDe({ empresa: 'good', notas: ['77'] });
    const fresca = c.triagemDe({ empresa: 'good', nota: '77', fresca: true });
    await new Promise((s) => setImmediate(s));
    assert.strictEqual(soltar.length, 2, 'o lote e a fresca saíram');
    soltar[1](DEFEITO); assert.deepStrictEqual((await fresca).itens, DEFEITO);
    soltar[0](BOA); assert.deepStrictEqual((await lote).triagens['77'].itens, BOA, '(o lote devolve o que ele leu)');
    assert.deepStrictEqual([(await c.triagemDe({ empresa: 'good', nota: '77' })).itens, soltar.length], [DEFEITO, 2], '⚠️ a guardada segue sendo a da fresca, que foi perguntada depois');
    /* e o contrário: a fresca mais velha não passa por cima do lote mais novo */
    const fresca2 = c.triagemDe({ empresa: 'good', nota: '77', fresca: true });
    const lote2 = c.triagensDe({ empresa: 'good', notas: ['77'] });
    await new Promise((s) => setImmediate(s));
    soltar[3](BOA); await lote2;
    soltar[2](DEFEITO); await fresca2;
    assert.deepStrictEqual([(await c.triagemDe({ empresa: 'good', nota: '77' })).itens, soltar.length], [BOA, 4], 'a guardada é a do lote, perguntado por último'); }

  /* ═══ B — a rota, nas duas empresas do galpão, com o leitor de produção ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 1, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'K', predioDe: 9, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');
  const POS = 'A-01-01-01', DEF = 'K-09-01-01';
  const NOTA = (id) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: '2026-12-31 20:26:02', contato: { nome: 'X' },
    itens: [{ codigo: 'PECA', descricao: 'Peça devolvida', unidade: 'PC', quantidade: 1, cfop: '1202', gtin: null }] });
  const det = { 31: NOTA(31), 32: NOTA(32) };
  const blingGet = async (c) => (/^\/nfe\?tipo=0&situacao=6&/.test(c) && /pagina=1$/.test(c) ? { ok: true, status: 200, data: { data: [31, 32].map((id) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: 6, dataEmissao: '2026-12-31 20:26:02' })) } }
    : /^\/nfe\/\d+$/.test(c) ? { ok: true, status: 200, data: { data: det[c.split('/')[2]] } } : { ok: true, status: 200, data: { data: [] } });
  let envioN = 0;
  const novoEnvio = () => 'gua-' + String(++envioN).padStart(8, '0');
  for (const id of ['girassol', 'good']) {
    const cache = path.join(dir, id); fs.mkdirSync(cache);
    let relogio = Date.parse('2027-01-01T12:00:00Z'), cai = false, idas = 0;
    const decisao = { 31: BOA, 32: BOA };
    const leitor = TD.criar({ url: 'https://dev.exemplo.com', chave: CHAVE, guardaMs: 20000, agora: () => relogio, prazoMs: 30,
      buscar: async (u, o) => { idas++; if (cai) return { status: 500, json: async () => ({}) };
        const t = {}; for (const n of JSON.parse(o.body).ids) if (decisao[n]) t[n] = { itens: decisao[n] }; return { status: 200, json: async () => ({ ok: true, triagens: t }) }; } });
    const rota = RE.criar({ prefixo: '/' + id, json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'lucas' }), CACHE_DIR: cache, blingGet, empresaId: id,
      agora: () => relogio, souAdmin: () => false, depoisDaEntrada: async () => null, ehDefeito: (c) => c === DEF, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), conferirPeso: async () => ({ passa: true }),
      embaixoDe: () => true, triagemDaDevolucao: leitor });
    const pedir = async (metodo, caminho, corpo) => { const res = {}; await rota({ headers: { cookie: 'x' }, corpo }, res, new URL('http://x/' + id + caminho), metodo); return res; };
    await pedir('GET', '/guardar-notas'); assert.ok(await rota.rodada());
    const est = GEst.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
    const onde = () => est.ondeEsta('PECA').locais.map((l) => l.endereco + ':' + l.qtd).join(' ');
    const guardado = async (nid) => (await pedir('GET', '/guardar-notas')).o.notas.find((n) => n.id === String(nid)).itens[0].guardado;
    const gd = (nota, corpo) => pedir('POST', '/guardar-posicao', Object.assign({ nota: String(nota), item: 0, codigo: POS, qtd: 1, envio: novoEnvio() }, corpo || {}));

    /* a nota 31: a leitura individual guardou "aprovada"; a triagem mudou pra DEFEITO; 1,5 s depois alguém bipa posição de venda */
    assert.deepStrictEqual((await leitor.triagemDe({ empresa: id, nota: '31' })).itens, BOA, id + ': a leitura individual (a sugestão) guardou a peça aprovada');
    decisao[31] = DEFEITO; relogio += 1500;
    assert.deepStrictEqual((await leitor.triagemDe({ empresa: id, nota: '31' })).itens, BOA, id + ': (a guardada ainda diz "boa": é o cenário da prova)');
    let r = await gd(31);
    assert.ok(r.st === 409 && r.o.triagem === true && /COM DEFEITO/.test(r.o.erro) && /nada foi guardado/.test(r.o.erro), '⚠️ GW03 ' + id + ': a peça que virou defeito NÃO entra em posição de venda, mesmo dentro dos 20 s: ' + JSON.stringify(r.o));
    assert.deepStrictEqual([onde(), await guardado(31)], ['', 0], '⚠️ GW03 ' + id + ': e nada foi guardado');
    const envio = novoEnvio();
    r = await gd(31, { codigo: DEF, defeito: true, envio });
    assert.strictEqual(r.st, 200, id + ': na área de defeito, entra: ' + JSON.stringify(r.o));
    assert.deepStrictEqual([onde(), await guardado(31)], [DEF + ':1', 1], id + ': 1 peça, na área de defeito');
    r = await gd(31, { codigo: DEF, defeito: true, envio });
    assert.deepStrictEqual([r.st, r.o.repetido, onde()], [200, true, DEF + ':1'], id + ': o mesmo envio de novo: "já tinha ido", sem somar');

    /* a nota 32: a resposta boa está guardada e o Devoluções cai na hora de gravar — não guarda pela resposta velha */
    assert.deepStrictEqual((await leitor.triagemDe({ empresa: id, nota: '32' })).itens, BOA);
    cai = true; relogio += 1000;
    const antes = idas;
    r = await gd(32);
    assert.ok(r.st === 409 && r.o.triagem === true && /tente de novo/.test(r.o.erro) && /nada foi guardado/.test(r.o.erro) && !JSON.stringify(r.o).includes(CHAVE),
      '⚠️ GW03 ' + id + ': sem resposta na hora de gravar → 409 "tente de novo" (a guardada não decide): ' + JSON.stringify(r.o));
    assert.ok(idas > antes, id + ': a rota foi perguntar (não ficou na guardada)');
    assert.deepStrictEqual([onde(), await guardado(32)], [DEF + ':1', 0], id + ': e nada da nota 32 foi guardado');
    cai = false;
    r = await gd(32);
    assert.strictEqual(r.st, 200, id + ': voltou a responder e a peça segue aprovada: guarda em posição de venda: ' + JSON.stringify(r.o));
    assert.deepStrictEqual([onde().split(' ').sort().join(' '), await guardado(32)], [[POS + ':1', DEF + ':1'].sort().join(' '), 1]);
  }
  _fim = true;
  console.log('OK — GW03: quem grava a guarda da devolução pergunta a triagem na hora; a resposta guardada não decide posição de venda');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
