'use strict';
/* scripts/teste-galpao-guardar-conferido.js — 25/12/2026, auditoria do Codex de dezembro, no código de produção:
   A003 a nota cujo detalhe veio SEM os produtos não vira "lida": é dita, lida de novo na rodada seguinte, e a que já estava gravada
        vazia também (o que já foi guardado fica);
   A002 dois aparelhos com a mesma nota aberta: o 2º pergunta antes de somar — a mesma peça conta uma vez, duas de verdade contam duas
        (a tela de verdade de cada aparelho contra a mesma rota, a mesma contagem e a mesma nota). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guardar-conferido-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'cad.json');   /* (o cadastro das posições: nunca o de /data) */
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-entradas');
const GEst = require('../lib/galpao-estoque');
const RE = require('../lib/checkout/rotas-galpao-entradas');
const TELA = require('../lib/checkout/painel/guardar');
const folga = async () => { for (let i = 0; i < 80; i++) await Promise.resolve(); };
const I = (codigo, quantidade) => ({ codigo, descricao: 'Prod ' + codigo, unidade: 'PC', quantidade, cfop: '1949', gtin: null });
const NF = (id, x) => Object.assign({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: '2026-12-21 20:26:02' }, x);
const bling = (det, idas) => async (c) => (/^\/nfe\?tipo=0&situacao=6&/.test(c) && /pagina=1$/.test(c) ? { ok: true, status: 200, data: { data: Object.keys(det).map((id) => NF(Number(id), { situacao: 6 })) } }
  : /^\/nfe\/\d+$/.test(c) ? (idas && idas.push(c.split('/')[2]), { ok: true, status: 200, data: { data: JSON.parse(JSON.stringify(det[c.split('/')[2]])) } }) : { ok: true, status: 200, data: { data: [] } });

(async () => {
  /* ═══ A003 ═══ */
  {
    const arq = path.join(dir, 'ent.json'), E = GE.criar({ arquivo: arq, agora: () => Date.parse('2026-12-22T12:00:00Z') });
    const det = { 31: NF(31, { itens: [I('A', 2)] }), 32: NF(32), 33: NF(33, { itens: [] }), 34: NF(34, { itens: { 0: I('X', 1) } }) }, idas = [];
    const roda = async () => { idas.length = 0; const r = await E.atualizar({ ler: bling(det, idas) }); return [r.lidas, r.sem_ler, r.a_ler_de_novo, idas.slice().sort()]; };
    assert.deepStrictEqual(await roda(), [1, 3, 3, ['31', '32', '33', '34']], '⚠️ sem o campo, vazia ou que não é lista: 1 lida, 3 a ler de novo');
    assert.deepStrictEqual([E.lista().notas.map((n) => n.id), /^o detalhe da NF 03\d não veio \(veio sem os produtos\)$/.test(E.lista().ultima.detalhe_incompleto), E.lista().nao_lidas], [['31'], true, []], 'e a tela diz que a leitura ficou incompleta');
    det[32] = NF(32, { itens: [I('B', 3)] });
    assert.deepStrictEqual(await roda(), [1, 2, 2, ['32', '33', '34']], '⚠️ a rodada seguinte lê só as que faltam — e recupera o produto');
    assert.deepStrictEqual(E.lista().notas.find((n) => n.id === '32').itens.map((it) => [it.codigo, it.quantidade]), [['B', 3]]);
    for (let k = 0; k < 6; k++) await roda();
    assert.deepStrictEqual([E.lista().nao_lidas.map((n) => [n.id, n.motivo]).sort(), idas], [[['33', 'detalhe_sem_itens'], ['34', 'detalhe_sem_itens']], []], 'a que nunca vem: dita na tela, sem gastar o Bling pra sempre');
    /* a gravada vazia por uma versão de antes: lida de novo, e o guardado dela fica */
    const d = JSON.parse(fs.readFileSync(arq, 'utf8')); d.notas[31] = Object.assign({}, d.notas[31], { itens: [], cfops: [], tipo: 'outra' }); fs.writeFileSync(arq, JSON.stringify(d));
    fs.writeFileSync(path.join(dir, GE.ARQ_GUARDADOS), JSON.stringify({ notas: { 31: { itens: { 0: [{ endereco: 'A-01-01-01', qtd: 1, quem: 'lu', em: '2026-12-21T12:00:00.000Z', envio: 'gua-antigo-1' }] } } } }));
    assert.deepStrictEqual((await roda()).slice(0, 1).concat(idas), [1, '31'], '⚠️ a nota que estava "lida" sem produto nenhum é recuperada');
    assert.deepStrictEqual(E.lista().notas.find((n) => n.id === '31').itens.map((it) => [it.codigo, it.quantidade, it.guardado]), [['A', 2, 1]]);
  }

  /* ═══ A002 ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  for (const id of ['gira', 'good']) {
    const marca = require('../' + (id === 'gira' ? 'girassol-backup-offline' : 'good-checkout-offline') + '/painel-marca.js'), PRE = marca.PREFIXO;
    const cache = path.join(dir, id); fs.mkdirSync(cache);
    let relogio = Date.parse('2026-12-22T13:00:00Z');
    const det = { 41: NF(41, { itens: [I('KJ', 3), I('UM', 1)] }) };
    const rota = RE.criar({ prefixo: PRE, json: (res, st, o) => { res.st = st; res.o = JSON.parse(JSON.stringify(o)); }, readBody: async (req) => req.corpo, validarSessao: (c) => { const m = /u=(\w+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      CACHE_DIR: cache, blingGet: bling(det), empresaId: id, agora: () => (relogio += 1000), souAdmin: () => false, depoisDaEntrada: async () => null, ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), conferirPeso: async () => ({ passa: true }) });
    const pedir = async (metodo, caminho, corpo, quem) => { const res = {}; await rota({ headers: { cookie: 'u=' + (quem || 'lucas') }, corpo }, res, new URL('http://x' + PRE + caminho), metodo); return res; };
    await pedir('GET', '/guardar-notas'); await rota.rodada();
    const est = () => GEst.criar({ arquivo: path.join(cache, 'galpao-estoque.json') }), saldo = (sku) => est().ondeEsta(sku).locais.reduce((t, l) => t + l.qtd, 0);
    /* um aparelho: a tela de verdade, com o armazenamento dele */
    const HTML = TELA.renderizar(marca);
    const aparelho = async (quem) => {
      const els = {}, mem = {}, ouv = [], ap = { perder: false, pedidos: [] };
      const no = (i) => ({ id: i, innerHTML: '', textContent: '', className: '', value: '', hidden: true, disabled: false, readOnly: false, dataset: {}, style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, getAttribute: () => null, focus() {}, select() {}, blur() {}, scrollIntoView() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [] });
      const el = (i) => els[i] || (els[i] = no(i));
      const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouv.push(f); }, querySelectorAll: () => [], querySelector: () => null, createElement: () => no(), head: no(), body: no(), activeElement: null, documentElement: no() },
        location: { hash: '', pathname: PRE + '/guardar', reload() {} }, history: { replaceState() {} }, navigator: {}, localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } }, console,
        setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, URLSearchParams, Audio: class { play() { return Promise.resolve(); } },
        fetch: async (u, op) => { const c = String(u).slice(PRE.length), corpo = op && op.body ? JSON.parse(op.body) : undefined; if (corpo) ap.pedidos.push([c, corpo]);
          if (!/^\/guardar-(notas|posicao|recibo)/.test(c)) return { ok: true, status: 200, json: async () => ({ ok: true, listas: [] }) };
          if (ap.semLista && c === '/guardar-notas') return new Promise(() => {});   /* (a lista ainda a caminho) */
          const r = await pedir(op && op.method === 'POST' ? 'POST' : 'GET', c, corpo, quem);
          if (ap.perder && c === '/guardar-posicao') throw new TypeError('Failed to fetch');
          return { ok: r.st < 400, status: r.st, json: async () => r.o }; } };
      caixa.window = caixa; caixa.self = caixa; caixa.top = caixa; caixa.addEventListener = () => {};
      vm.createContext(caixa);
      for (const b of [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)]) vm.runInContext(b[1], caixa);
      await folga();
      ap.el = el; ap.rodar = (js) => vm.runInContext(js, caixa);
      ap.tocar = async (acao) => { for (const f of ouv) f({ preventDefault() {}, target: { closest: (s) => (s === 'button[data-acao]' ? { dataset: { acao }, getAttribute: () => null } : null) } }); await folga(); };
      ap.abrir = (i) => ap.rodar("abrirGuardar('41', " + i + ')');
      ap.por = async (pos, qtd) => { ap.rodar("PesoMedida.pendente = () => false; Object.assign(gu, { passo: 'qtd', pos: '" + pos + "' }); mostrarGuardar()"); el('fGuQtd').value = String(qtd); ap.rodar('guEnviar()'); await folga(); };
      return ap;
    };
    const A = await aparelho('lucas'), B = await aparelho('lucas'), C = await aparelho('ygor');
    /* A e B abrem a mesma nota; A guarda 1 e a resposta se perde; B retoma sem atualizar */
    A.abrir(0); B.abrir(0); C.abrir(0);
    A.perder = true; await A.por('A-01-01-01', 1);
    assert.strictEqual(saldo('KJ'), 1, 'o preparo: gravou, e o aparelho A não soube');
    await B.por('A-01-01-01', 1);
    assert.deepStrictEqual([saldo('KJ'), B.el('guPergunta').hidden, B.el('guardar').hidden], [1, false, false], '⚠️ ' + id + ': o aparelho B não soma no escuro — pergunta');
    assert.ok(/mudou depois que você abriu\. Já guardado: <b>1 em <span class="nw">A-01-01-01<\/span><\/b> \(lucas, /.test(B.el('guPergunta').innerHTML) && /É a mesma<\/button>/.test(B.el('guPergunta').innerHTML), B.el('guPergunta').innerHTML);
    await B.tocar('gu-mesma');
    assert.deepStrictEqual([saldo('KJ'), B.el('guardar').hidden, B.el('msgAcao').textContent], [1, true, 'Ok — nada foi somado: KJ já estava guardado'], '⚠️ a mesma peça conta uma vez');
    /* A repete o envio dela: já tinha ido */
    A.perder = false; await A.por('A-01-01-01', 1);
    assert.deepStrictEqual([saldo('KJ'), /já tinha ido/.test(A.el('msgAcao').textContent)], [1, true]);
    /* C (outra pessoa, a nota aberta desde antes) tem OUTRA peça na mão */
    await C.por('A-01-02-01', 1);
    assert.strictEqual(saldo('KJ'), 1, 'outra pessoa: pergunta também');
    C.semLista = true;
    await C.tocar('gu-outra-peca');
    assert.deepStrictEqual([saldo('KJ'), C.el('guardar').hidden], [2, true], '⚠️ duas peças de verdade contam duas');
    /* a mesma tela guardando o resto logo em seguida, antes da lista nova chegar: sem pergunta */
    C.abrir(0); await C.por('A-01-02-01', 1);
    assert.deepStrictEqual([saldo('KJ'), C.el('guardar').hidden, C.pedidos.filter((p) => p[0] === '/guardar-posicao').map((p) => p[1].visto)], [3, true, [0, 1, 2]], 'quem acabou de guardar já viu');
    /* a rota: o visto que não é número; sem ele (a tela de antes), como sempre; a repetição não olha o visto */
    const P = (x) => pedir('POST', '/guardar-posicao', Object.assign({ nota: '41', item: 1, codigo: 'A-01-01-01', qtd: 1, envio: 'gua-visto-01' }, x));
    for (const v of ['0', -1, 0.5]) assert.strictEqual((await P({ visto: v })).st, 400, 'visto ' + v);
    let r = await P({ visto: 1 });
    assert.deepStrictEqual([r.st, r.o.mudou, r.o.guardado, r.o.falta, r.o.guardas], [409, true, 0, 1, []], 'desfizeram o que a tela via: também pergunta');
    assert.strictEqual((await P({})).st, 200);
    r = await P({ visto: 0 });
    assert.deepStrictEqual([r.st, r.o.repetido, saldo('UM')], [200, true, 1]);
    r = await P({ visto: 0, envio: 'gua-visto-02' });
    assert.deepStrictEqual([r.st, /já foi tudo guardado/.test(r.o.erro), saldo('UM')], [409, true, 1]);
  }
  _fim = true;
  console.log('OK — 📥 Guardar conferido: a nota sem os produtos é lida de novo (A003) e o produto que mudou noutro aparelho pergunta antes de somar (A002)');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
