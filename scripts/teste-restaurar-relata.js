'use strict';
/* 08/12/2026 — O RESTAURAR DIZ O QUE GRAVOU DE VERDADE (2ª revisão do GPT, 08/12: o POST /restaurar ignorava o retorno do
   writeJson — que devolve false quando não grava — e respondia `ok` com a lista inteira como "restaurada").

   Com a peça DE PRODUÇÃO (lib/checkout/diagnostico-empresa.js) montada pelos bases das TRÊS empresas, numa pasta temporária,
   e o disco recusando DE VERDADE um dos arquivos (no lugar do arquivo de localizações há uma pasta: o rename falha):
     · tudo gravou → ok, e cada parte em `restaurados`;
     · uma parte não gravou → ok:false, ela em `falharam`, as outras em `restaurados` (e de fato no disco), o erro diz as duas;
     · corpo sem nenhuma parte do backup → ok:false com o motivo;
     · a página /restaurar (o script dela, de verdade) mostra "Falhou: NÃO gravou: localizações…" — não o ✓. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
for (const v of ['GIRABKP_CACHE_DIR', 'AMBBKP_CACHE_DIR', 'GOODBKP_CACHE_DIR']) process.env[v] = fs.mkdtempSync(path.join(os.tmpdir(), v.toLowerCase() + '-'));
process.env.ADMIN_KEY = 'adm';
process.env.GIRABKP_ADMIN = process.env.AMBBKP_ADMIN = process.env.GOODBKP_ADMIN = 'diego';

const resposta = () => ({ _c: 0, _b: '', writeHead(c) { this._c = c; }, setHeader() {}, end(b) { this._b += String(b || ''); } });
const lerJ = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

(async () => {
  const _err = console.error; console.error = () => {};   /* o writeJson loga a falha de propósito */
  try {
    for (const [nome, pasta, arq] of [['Girassol', 'girassol-backup-offline', 'diagnostico.js'], ['AMB', 'amb-checkout-offline', 'amb-diagnostico.js'], ['GOOD', 'good-checkout-offline', 'good-diagnostico.js']]) {
      const base = require(path.join(raiz, pasta, 'base.js'));
      fs.mkdirSync(base.CACHE_DIR, { recursive: true });
      const CONT = path.join(base.CACHE_DIR, '_contagem-estoque.json');
      const h = require(path.join(raiz, pasta, arq)).rotasDiagnostico({ VERSAO: 'x', validarSessao: () => 'diego', supaCfg: () => ({ url: 'http://s', key: 'k' }), readBody: async (req) => req._body });
      const u = new URL('http://x/' + pasta + '/restaurar?k=adm&op=diego');
      const restaurar = async (corpo) => {
        const res = resposta();
        await h({ method: 'POST', url: u.pathname + u.search, headers: { cookie: 's=1' }, _op: 'diego', _body: Object.assign({ op: 'diego' }, corpo) }, res, u);
        return JSON.parse(res._b);
      };
      const dump = { conferidos: { 9000: { user: 'ana' } }, localizacoes: { 'SKU-1': 'A-01' }, contagem_estoque: { lancamentos: [{ sku: 'A', qtd: 2 }] } };

      /* 1. tudo gravou */
      let r = await restaurar(dump);
      assert.deepStrictEqual({ ok: r.ok, restaurados: r.restaurados, falharam: r.falharam, erro: r.erro },
        { ok: true, restaurados: ['fila finalizados (1)', 'localizações (1)', 'contagem de estoque (1)'], falharam: [], erro: undefined }, nome + ': tudo gravado — ' + JSON.stringify(r));
      assert.ok(lerJ(base.LOC_FILE)['SKU-1'] === 'A-01', nome + ': as localizações foram pro disco');

      /* 2. o disco recusa as localizações (uma pasta no lugar do arquivo) */
      fs.unlinkSync(base.LOC_FILE); fs.mkdirSync(base.LOC_FILE);
      fs.writeFileSync(base.CONFERIDOS_FILE, '{}'); fs.writeFileSync(CONT, JSON.stringify({ lancamentos: [] }));
      r = await restaurar(dump);
      assert.strictEqual(r.ok, false, nome + ': uma parte não gravou — não pode ser ok: ' + JSON.stringify(r));
      assert.deepStrictEqual(r.falharam, ['localizações (1)'], nome + ': a que não gravou vai em falharam: ' + JSON.stringify(r));
      assert.deepStrictEqual(r.restaurados, ['fila finalizados (1)', 'contagem de estoque (1)'], nome + ': só o que gravou é restaurado: ' + JSON.stringify(r));
      assert.ok(lerJ(base.CONFERIDOS_FILE)[9000] && lerJ(CONT).lancamentos.length === 1, nome + ': o que diz restaurado está mesmo no disco');
      assert.ok(/^NÃO gravou: localizações \(1\) \(gravou: fila finalizados \(1\), contagem de estoque \(1\)\)$/.test(r.erro), nome + ': o erro diz o que não gravou e o que gravou: ' + r.erro);

      /* 3. a página mostra a falha (o script DELA, com a resposta acima) */
      const pg = resposta();
      await h({ method: 'GET', url: u.pathname + u.search, headers: { cookie: 's=1' }, _op: 'diego' }, pg, u);
      const script = (/<script>([\s\S]*?)<\/script>/.exec(pg._b) || [])[1];
      assert.ok(script, nome + ': a página tem o script do restaurar');
      const el = { r: { textContent: '' }, j: { value: JSON.stringify(dump) } };
      const ctx = { document: { getElementById: (id) => el[id] }, JSON, fetch: async () => ({ json: async () => r }) };
      vm.runInNewContext(script + ';rest()', ctx);
      await new Promise((ok) => setImmediate(ok));
      assert.ok(/^Falhou: NÃO gravou: localizações/.test(el.r.textContent), nome + ': a tela tinha que dizer o que não gravou: ' + el.r.textContent);

      /* 4. nada pra restaurar no corpo */
      fs.rmdirSync(base.LOC_FILE);
      r = await restaurar({ qualquer: 1 });
      assert.deepStrictEqual({ ok: r.ok, restaurados: r.restaurados, falharam: r.falharam }, { ok: false, restaurados: [], falharam: [] }, nome + ': corpo vazio: ' + JSON.stringify(r));
      assert.ok(/nenhuma parte do backup/.test(r.erro), nome + ': o motivo do corpo vazio: ' + r.erro);

      /* 5. (13/12, revisão do Codex no c98002c6) a lista de finalizados ESTRAGADA: o writeJson comum se recusa a regravá-la
         (a lista em mãos saiu do padrão vazio, não do disco) — e é a restauração que a conserta */
      fs.writeFileSync(base.CONFERIDOS_FILE, '{"9000": {"user": "ana"}, "9001": ');
      assert.deepStrictEqual(base.readJson(base.CONFERIDOS_FILE, {}), {}, nome + ': a leitura estragada devolve o padrão');
      assert.strictEqual(base.writeJson(base.CONFERIDOS_FILE, { 1: {} }), false, nome + ': o writeJson comum não regrava a lista estragada');
      r = await restaurar({ conferidos: { 9000: { user: 'ana' }, 9001: { user: 'bia' } } });
      assert.deepStrictEqual({ ok: r.ok, restaurados: r.restaurados }, { ok: true, restaurados: ['fila finalizados (2)'] }, nome + ': a restauração grava por cima da lista estragada: ' + JSON.stringify(r));
      assert.deepStrictEqual(Object.keys(lerJ(base.CONFERIDOS_FILE)), ['9000', '9001'], nome + ': e a lista restaurada está no disco');
      assert.strictEqual(base.writeJson(base.CONFERIDOS_FILE, Object.assign(base.readJson(base.CONFERIDOS_FILE, {}), { 9002: {} })), true, nome + ': restaurada, a lista volta a ser gravada normalmente');
    }
  } catch (e) { console.error = _err; console.error('FALHOU:', e.message); process.exit(1); }
  console.error = _err;
  console.log('ok — o /restaurar das três empresas só chama de restaurado o que gravou: a parte que o disco recusou vem em falharam, ok só com tudo gravado, e a página mostra o que não gravou');
  process.exit(0);
})();
