'use strict';
/* 26/12 — QUEM FINALIZOU É QUEM ESTÁ LOGADO (revisão geral). A finalização guardava o nome que a tela mandava: alguém logado podia finalizar no nome de outra pessoa.
   Agora vale o da sessão (req._op, posto pelo portão); sem sessão (a chave de admin), o que veio. A rota de produção, com o disco de verdade. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conferido-autor-')), CONF = path.join(dir, 'conferidos.json'), RSV = path.join(dir, 'reservas.json');
const ler = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const { criar } = require('../lib/checkout/rotas-conferido');
(async () => {
  for (const n of ['1', '2', '3']) { fs.mkdirSync(path.join(dir, n)); fs.writeFileSync(path.join(dir, n, 'pedido.json'), JSON.stringify({ numero: n, itens: [], nf: { id: 1, numero: 'N' + n } })); }
  const resp = []; const h = criar({ prefixo: '/x', tag: 'T', json: (res, c, o) => resp.push([c, o]), readBody: async (r) => r._body, readJson: ler, writeJson: (f, o) => { fs.writeFileSync(f, JSON.stringify(o)); }, lerReservas: () => ler(RSV, {}),
    moverSituacao: async () => ({ ok: true }), arquivarFinalizado() {}, sincronizarConferidos: async () => ({}), rodarCiclo() {}, CONFERIDOS_FILE: CONF, RESERVAS_FILE: RSV, CACHE_DIR: dir, SIT_VERIFICADO: 24, SYNC_ON: false, VERSAO: 'x' });
  const fin = (id, op, user) => h({ method: 'POST', headers: {}, _op: op, _admKey: op === 'admin-key' ? true : undefined, _body: { id, user } }, {}, new URL('http://x/x/conferido'), 'POST', () => op);
  await fin('1', 'Lucas', 'Diego'); await fin('2', 'admin-key', 'Diego')   /* (o portão marca a chave de admin assim) */; await fin('3', undefined, undefined);
  assert.deepStrictEqual(resp.map((r) => [r[0], r[1].ok]), [[200, true], [200, true], [200, true]], JSON.stringify(resp));
  const c = ler(CONF, {}); assert.deepStrictEqual([c[1].user, c[2].user, c[3].user], ['Lucas', 'Diego', '']);
  fs.rmSync(dir, { recursive: true, force: true }); console.log('ok — quem finalizou é quem está logado, não o nome que a tela manda'); process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
