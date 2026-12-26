'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 25/12/2026 — auditoria do Codex, A019: "Uma página malformada apaga a etiqueta anexada na AMB ou GOOD". O Bling respondia HTTP 200 com o
   corpo cortado na 2ª página da lista de ATENDIDO; o ciclo entendia "acabou a lista", e o pedido que estava nela saía do cache com a
   etiqueta anexada à mão. Prova, com o CICLO DE PRODUÇÃO das TRÊS empresas (cada uma montada como ela monta) e o Bling de mentira:
     A  a 2ª página malformada (JSON cortado, sem a coleção, pedido sem número): os 101 pedidos e o anexo ficam, e o resumo diz a página
     B  a que falhou uma vez e voltou: a lista vale
     C  a lista inteira e certa sem o pedido: só sai quem o Bling, perguntado UM A UM, diz que saiu do ATENDIDO; o que ele ainda diz
        ATENDIDO, ou não respondeu, fica com a etiqueta
     E  (A158) a limpeza dos 7 dias: o pedido antigo que AINDA está em ATENDIDO fica; sem a lista inteira, ela não roda
     D  a 1ª página malformada: nada muda (como o Bling fora do ar) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vigia = setTimeout(() => { console.error('FALHOU: o teste travou — 90s'); process.exit(1); }, 90000);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ciclo-a019-'));
const EMPRESAS = [['amb-checkout-offline', 'AMBBKP', 'ambtotal'], ['good-checkout-offline', 'GOODBKP', 'good'], ['girassol-backup-offline', 'GIRABKP', 'girassol']];
for (const [pasta, env, fiscal] of EMPRESAS) {
  process.env[env + '_CACHE_DIR'] = path.join(tmp, pasta); process.env[env + '_ARQUIVO_DIR'] = path.join(tmp, pasta, 'arq'); delete process.env[env + '_SYNC_ON'];
  const tm = require.resolve('../' + fiscal + '/tokenManager'); require.cache[tm] = { id: tm, filename: tm, loaded: true, exports: { garantirToken: async () => 'tok', renovarToken: async () => 'tok' } };
}
/* o Bling: cada página da lista e a situação de cada pedido, ditas pelo caso */
let paginas = {}, situacao = {}, listas = 0, detalhes = [];
const resp = (txt, st) => ({ ok: (st || 200) < 400, status: st || 200, headers: { get: () => null }, text: async () => txt, json: async () => JSON.parse(txt) });
const fake = async (url) => {
  const u = String(url), pg = /\/pedidos\/vendas\?.*[?&]pagina=(\d+)/.exec(u), um = /\/pedidos\/vendas\/(\d+)$/.exec(u);
  if (pg) { listas++; const p = paginas[pg[1]]; return resp(typeof p === 'function' ? p() : p === undefined ? '{"data":[]}' : p); }
  if (um) { detalhes.push(um[1]); const s = situacao[um[1]]; return s === 'mudo' ? resp('{"da', 200) : resp(JSON.stringify({ data: { id: Number(um[1]), numero: um[1], situacao: { id: s || 9 }, loja: { id: 1 }, itens: [], transporte: {} } })); }
  return resp('{"data":[]}');
};
const nf = require.resolve('node-fetch', { paths: [process.cwd()] }); require.cache[nf] = { id: nf, filename: nf, loaded: true, exports: fake }; global.fetch = fake;
const _st = global.setTimeout; global.setTimeout = (f, ms, ...a) => _st(f, (Number(ms) || 0) / 200, ...a);   /* (as pausas do ritmo, 200× mais rápidas) */

(async () => {
  const _log = console.log, _err = console.error; const logs = [];
  let falhou = null;
  try {
    for (const [pasta] of EMPRESAS) {
      const dir = path.join(tmp, pasta), MAN = path.join(dir, 'manifest.json'), C = require('../' + pasta + '/ciclo.js');
      const ids = Array.from({ length: 101 }, (_, i) => String(1001 + i)), ULT = '1101', etq = path.join(dir, ULT, 'etiqueta.zpl');
      const schema = Number(/const SCHEMA\s*=\s*(\d+)/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/ciclo-empresa.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', pasta, 'base.js'), 'utf8'))[1]);
      const pag = (l) => JSON.stringify({ data: l.map((id) => ({ id: Number(id), numero: id, situacao: { id: 9 } })) });
      const ent = (id) => ({ numero: id, schema, tem_etiqueta: true, tem_nf: true, tem_danfe: true, nf_numero: id, servico: 'x', nf_emissao: '2026-12-25', itens: 0, skus: [], skus_pick: [], pick: [], cacheado_em: new Date().toISOString(), etiqueta_anexada: id === ULT });
      const monta = () => { fs.rmSync(dir, { recursive: true, force: true }); const man = {};
        for (const id of ids) { man[id] = ent(id); fs.mkdirSync(path.join(dir, id), { recursive: true }); fs.writeFileSync(path.join(dir, id, 'pedido.json'), JSON.stringify(Object.assign({ id: Number(id), itens: [] }, man[id]))); }
        fs.writeFileSync(etq, '^XA^FDanexada na mao^FS^XZ'); fs.writeFileSync(MAN, JSON.stringify(man)); listas = 0; detalhes = []; situacao = {}; };
      const roda = async () => { console.log = (...a) => logs.push(a.join(' ')); console.error = console.log; try { return await C.rodarCiclo('teste'); } finally { console.log = _log; console.error = _err; } };
      const tem = () => [Object.keys(JSON.parse(fs.readFileSync(MAN, 'utf8'))).length, fs.existsSync(etq)];
      const P1 = pag(ids.slice(0, 100));

      /* ═══ A ═══ */
      for (const [nome, corpo] of [['o JSON cortado', '{"data":[{"id":11'], ['corpo vazio', ''], ['null', 'null'], ['sem a coleção', '{}'], ['a coleção não é lista', '{"data":{}}'], ['pedido sem número', '{"data":[{"numero":"5"}]}'], ['item nulo', '{"data":[null]}']]) {
        monta(); paginas = { 1: P1, 2: corpo }; situacao[ULT] = 15;   /* (mesmo que ele já tenha saído: sem a lista inteira, nada sai) */
        const r = await roda();
        assert.deepStrictEqual([tem(), r.reconciliacao, r.falhouNaPagina, detalhes.includes(ULT)], [[101, true], 'pulada_lista_incompleta', 2, false], '⚠️ ' + pasta + ', ' + nome + ': a etiqueta anexada fica — ' + JSON.stringify(r));
        assert.strictEqual(listas, 5, pasta + ', ' + nome + ': tentou a página 4 vezes');
      }
      /* ═══ B ═══ */
      { monta(); let vez = 0; paginas = { 1: P1, 2: () => (++vez === 1 ? '{"da' : pag([ULT])) }; const r = await roda();
        assert.deepStrictEqual([tem(), r.reconciliacao, r.falhouNaPagina, r.total], [[101, true], 'ok', null, 101], pasta + ': voltou na 2ª tentativa'); }
      /* ═══ C ═══ */
      for (const [nome, s, fica] of [['ainda ATENDIDO', 9, true], ['não respondeu', 'mudo', true], ['saiu (despachado)', 15, false]]) {
        monta(); paginas = { 1: P1, 2: '{"data":[]}' }; situacao[ULT] = s; await roda();
        assert.deepStrictEqual([tem(), detalhes.includes(ULT)], [[fica ? 101 : 100, fica], true], '⚠️ ' + pasta + ', ' + nome + ': perguntou por ele antes de tirar');
      }
      /* ═══ E — (A158) a limpeza dos 7 dias ═══ */
      { const velho = () => { const m = JSON.parse(fs.readFileSync(MAN, 'utf8')); for (const id of [ULT, '1001']) m[id].cacheado_em = new Date(Date.now() - 20 * 86400000).toISOString(); fs.writeFileSync(MAN, JSON.stringify(m)); };
        monta(); velho(); paginas = { 1: P1, 2: pag([ULT]) }; await roda();
        assert.deepStrictEqual(tem(), [101, true], '⚠️ ' + pasta + ': 20 dias, e ainda em ATENDIDO: fica com a etiqueta anexada');
        monta(); velho(); paginas = { 1: P1, 2: '{"da' }; await roda();
        assert.deepStrictEqual(tem(), [101, true], '⚠️ ' + pasta + ': sem a lista inteira, a limpeza não roda');
        monta(); velho(); paginas = { 1: P1, 2: '{"data":[]}' }; situacao[ULT] = 'mudo'; await roda();
        assert.deepStrictEqual(tem(), [100, false], pasta + ': antigo e fora da lista inteira: a limpeza leva, como sempre'); }
      /* ═══ D ═══ */
      { monta(); paginas = { 1: '{"data":null}' }; const r = await roda(); assert.deepStrictEqual([tem(), r.blingOk, r.reconciliacao], [[101, true], false, 'sem_lista'], pasta + ': a 1ª página malformada'); }
    }
  } catch (e) { falhou = e; }
  finally { console.log = _log; console.error = _err; global.setTimeout = _st; clearTimeout(vigia); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } }
  if (falhou) { console.error('FALHOU:', falhou.stack || falhou); process.exit(1); }
  console.log('ok — a resposta malformada do Bling não é "acabou a lista": tenta de novo e, sem conseguir, nada sai do cache (a etiqueta anexada fica); e quem sumiu da lista só sai com o Bling dizendo, um a um, que saiu do ATENDIDO — nas três empresas');
  process.exit(0);
})();
