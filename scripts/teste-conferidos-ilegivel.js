'use strict';
/* 13/12/2026 — A LISTA DE FINALIZADOS NÃO É REESCRITA A PARTIR DE UMA LEITURA QUE FALHOU (revisão do Codex no c98002c6, P1:
   "uma falha de leitura em conferidos.json faz a rota receber {} e reescrever o arquivo só com o pedido novo").

   Com as peças DE PRODUÇÃO — o readJson/writeJson do base de CADA empresa (lib/checkout/base-funcoes, montado pelos três
   base.js) e a rota de finalizar (lib/checkout/rotas-conferido) — numa pasta temporária, com o disco de verdade:
     A. o disco falha (EIO) UMA vez na leitura da lista → a finalização responde 503 `nao_gravado`, o arquivo fica byte a
        byte como estava, a reserva continua presa, nada vai pro Bling nem pro arquivo; a tentativa seguinte (disco bom)
        finaliza e a lista tem os antigos E o novo;
     B. conteúdo estragado (JSON cortado) → 503, e continua 503 enquanto estiver estragado; quem relê e regrava (reabrir,
        nf_emissao, backfill, tarifas do ML: readJson → mexe → writeJson) também não consegue gravar a lista vazia;
     C. conteúdo que não é um mapa de pedidos ([] / null) → 503, arquivo intacto;
     D. a substituição inteira do admin (a do /restaurar) conserta o arquivo estragado, e a finalização volta a gravar;
     E. arquivo que ainda não existe é lista NOVA: a finalização cria o arquivo;
     F. cache (manifesto) estragado continua se reconstruindo sozinho — a recusa é só do arquivo de registro. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
for (const v of ['GIRABKP_CACHE_DIR', 'AMBBKP_CACHE_DIR', 'GOODBKP_CACHE_DIR']) process.env[v] = fs.mkdtempSync(path.join(os.tmpdir(), v.toLowerCase() + '-'));

const { criar } = require(path.join(raiz, 'lib', 'checkout', 'rotas-conferido'));

/* o disco que falha UMA leitura de um arquivo (EIO) — o readFileSync de verdade pros outros */
const _ler = fs.readFileSync;
let eioEm = null;
fs.readFileSync = function (f, ...resto) {
  if (eioEm && path.resolve(String(f)) === path.resolve(eioEm)) { eioEm = null; throw Object.assign(new Error('EIO: i/o error, read'), { code: 'EIO' }); }
  return _ler.call(fs, f, ...resto);
};

const erros = [];
const _err = console.error; console.error = (...a) => { erros.push(a.join(' ')); };

(async () => {
  try {
    for (const [nome, pasta] of [['Girassol', 'girassol-backup-offline'], ['AMB', 'amb-checkout-offline'], ['GOOD', 'good-checkout-offline']]) {
      const base = require(path.join(raiz, pasta, 'base.js'));
      fs.mkdirSync(base.CACHE_DIR, { recursive: true });
      for (const n of ['1', '2', '3', '4', '5', '6', '9']) { fs.mkdirSync(path.join(base.CACHE_DIR, n), { recursive: true }); fs.writeFileSync(path.join(base.CACHE_DIR, n, 'pedido.json'), JSON.stringify({ numero: n, itens: [] })); }   /* (15/12, K1 A020: o pedido está na lista — o cache dele existe) */
      const CONF = base.CONFERIDOS_FILE, RSV = base.RESERVAS_FILE;
      const movidos = [], arquivados = [], respostas = [];
      const h = criar({ prefixo: '/x', tag: 'T', json: (res, code, o) => respostas.push({ code, o }), readBody: async (req) => req._body,
        readJson: base.readJson, writeJson: base.writeJson, lerReservas: () => base.readJson(RSV, {}),
        moverSituacao: async (id) => { movidos.push(String(id)); return { ok: true }; },
        arquivarFinalizado: (id) => arquivados.push(String(id)), sincronizarConferidos: async () => ({}), rodarCiclo: () => {},
        CONFERIDOS_FILE: CONF, RESERVAS_FILE: RSV, CACHE_DIR: base.CACHE_DIR, SIT_VERIFICADO: 24, SYNC_ON: true, VERSAO: 'x' });
      const finalizar = async (id) => { const n = respostas.length; await h({ method: 'POST', headers: {}, _body: { id, user: 'op' } }, {}, new URL('http://x/x/conferido'), 'POST', () => 'op'); return respostas[n]; };
      const bytes = () => _ler.call(fs, CONF, 'utf8');
      const recusada = (r, rotulo) => assert.deepStrictEqual([r.code, r.o.ok, r.o.nao_gravado], [503, false, true], nome + ' ' + rotulo + ': tinha que responder 503 nao_gravado — ' + JSON.stringify(r));

      /* A. EIO uma vez na leitura da lista */
      const ANTES = { 7: { user: 'ana', conferido_em: '2026-12-13T10:00:00.000Z' }, 8: { user: 'bia', conferido_em: '2026-12-13T10:05:00.000Z' } };
      fs.writeFileSync(CONF, JSON.stringify(ANTES, null, 2)); fs.writeFileSync(RSV, JSON.stringify({ 1: { por: 'op' } }));
      const original = bytes();
      eioEm = CONF;
      recusada(await finalizar('1'), 'A (EIO na leitura)');
      assert.strictEqual(eioEm, null, nome + ': a leitura da lista tinha que ter passado pelo disco');
      assert.strictEqual(bytes(), original, nome + ': com a leitura falhando, a lista de finalizados NÃO pode ser regravada (os de antes sumiriam)');
      assert.deepStrictEqual([movidos, arquivados, Object.keys(base.readJson(RSV, {}))], [[], [], ['1']], nome + ': com a leitura falhando, nada acontece — sem Bling, sem arquivo, reserva presa');
      assert.ok(erros.some((e) => /RECUSADO/.test(e) && /EIO/.test(e)), nome + ': o log tem que dizer que a gravação foi recusada e por quê');
      let r = await finalizar('1');
      assert.deepStrictEqual([r.code, r.o.ok], [200, true], nome + ' A: com o disco bom, a finalização seguinte passa — ' + JSON.stringify(r));
      assert.deepStrictEqual(Object.keys(JSON.parse(bytes())).sort(), ['1', '7', '8'], nome + ': a lista tem os antigos E o novo');
      assert.deepStrictEqual([movidos, arquivados, Object.keys(base.readJson(RSV, {}))], [['1'], ['1'], []], nome + ': e o fluxo de sempre segue');

      /* B. JSON cortado: recusa e continua recusando; quem relê e regrava também não grava */
      fs.writeFileSync(CONF, '{"7": {"user": "ana"}, "8": ');
      const estragado = bytes();
      recusada(await finalizar('2'), 'B (JSON cortado)');
      recusada(await finalizar('2'), 'B (de novo, ainda estragado)');
      assert.strictEqual(bytes(), estragado, nome + ': o arquivo estragado fica como está (é dele que se recupera)');
      const relida = base.readJson(CONF, {});
      assert.deepStrictEqual(relida, {}, nome + ': quem só mostra continua recebendo o padrão');
      relida['5'] = { user: 'x' };
      assert.strictEqual(base.writeJson(CONF, relida), false, nome + ': reler-mexer-regravar a partir da leitura estragada tem que ser recusado');
      assert.strictEqual(bytes(), estragado, nome + ': e o arquivo continua intacto');

      /* C. não é um mapa de pedidos */
      for (const txt of ['[]', 'null', '7']) {
        fs.writeFileSync(CONF, txt);
        recusada(await finalizar('2'), 'C (' + txt + ')');
        assert.strictEqual(bytes(), txt, nome + ': conteúdo ' + txt + ' fica como está');
      }

      /* D. a substituição inteira do admin conserta */
      assert.strictEqual(base.writeJson(CONF, ANTES, { substituicao: true }), true, nome + ': a restauração (substituição) grava por cima do estragado');
      r = await finalizar('2');
      assert.deepStrictEqual([r.code, r.o.ok], [200, true], nome + ' D: restaurada a lista, finaliza — ' + JSON.stringify(r));
      assert.deepStrictEqual(Object.keys(JSON.parse(bytes())).sort(), ['2', '7', '8'], nome + ': a lista restaurada mais o novo');

      /* E. arquivo que não existe: lista nova */
      fs.unlinkSync(CONF);
      r = await finalizar('3');
      assert.deepStrictEqual([r.code, r.o.ok], [200, true], nome + ' E: sem arquivo é lista nova — ' + JSON.stringify(r));
      assert.deepStrictEqual(Object.keys(JSON.parse(bytes())), ['3'], nome + ': e o arquivo nasce com o pedido');

      /* F. cache estragado se reconstrói */
      fs.writeFileSync(base.MANIFEST_FILE, '{"cortado": ');
      assert.deepStrictEqual(base.readJson(base.MANIFEST_FILE, {}), {}, nome + ': cache estragado devolve o padrão');
      assert.strictEqual(base.writeJson(base.MANIFEST_FILE, { refeito: true }), true, nome + ': e se regrava (cache se reconstrói)');
      assert.deepStrictEqual(JSON.parse(_ler.call(fs, base.MANIFEST_FILE, 'utf8')), { refeito: true });
    }
    console.log('ok — lista de finalizados ilegível (EIO, JSON cortado, formato errado) nunca é regravada; arquivo novo e restauração gravam; caches seguem se refazendo (3 empresas)');
  } finally { console.error = _err; fs.readFileSync = _ler; }
})().catch((e) => { console.error = _err; console.error('FALHOU:', e.message); process.exit(1); });
