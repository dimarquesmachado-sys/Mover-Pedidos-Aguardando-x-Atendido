'use strict';
/* 23/12/2026 — A CONFIGURAÇÃO DO DRE (docs/NORTE-DRE.md, D1): lib/dre-config, lib/checkout/rotas-dre e a tela, com o código de produção.
     A  sem arquivo: "configure" — nenhum regime inventado; as categorias do Jodda como ponto de partida;
     B  a Girassol com dois regimes e datas: dezembro/2026 Simples, janeiro/2027 Presumido; antes do primeiro, "configure";
     C  os tributos: em branco é pendência (nunca zero); só pela guia não guarda percentual; duas linhas do mesmo no mesmo mês, não;
     D  categoria e sócio não se apagam nem mudam de tipo; o id nasce no servidor; a Retirada é uma, sempre ativa;
     E  dois admins: o segundo a salvar em cima da mesma leitura é recusado (409); o arquivo estragado não vira o padrão; o disco que
        falha não apaga o que estava;
     F  as rotas: só admin (sessão ou chave); pra quem não é, 404 sem dizer o que é (a tela volta pro painel); a empresa sem DRE: 404
        até pro admin; de outro site não grava;
     G  a ficha: as três e a empresa nova com DRE; a tela com a marca de cada uma, sem marcador sobrando. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const DC = require('../lib/dre-config');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dre-'));
const novo = (n) => DC.arquivo(path.join(dir, n));
const copia = (x) => JSON.parse(JSON.stringify(x));
const T = Date.parse('2026-12-23T12:00:00Z');
const muda = (arq, f, quem) => { const r = DC.ler(arq); const c = copia(r.config); f(c); return DC.salvar(arq, { revisao: r.revisao, config: c }, quem || 'diego', T); };
const recusa = (r, st, re) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 200)); assert.strictEqual(r.status, st, r.erro); assert.ok(re.test(r.erro), r.erro); };
const trib = (o) => Object.assign({ nome: 'X', base: 'receita', presuncao: null, percentual: null, periodo: 'mensal', de: '2027-01', ate: null }, o);

(async () => {
  /* ═══ A ═══ */
  const a = novo('a');
  { const r = DC.ler(a);
    assert.deepStrictEqual([r.ok, r.configurado, r.revisao, r.config.regimes, r.config.tributos, r.config.socios], [true, false, 0, [], [], []]);
    assert.strictEqual(r.config.categorias.length, 41);
    assert.strictEqual(r.config.categorias.find((c) => c.id === 'motoboy-flex').tipo, 'conferencia', 'o motoboy do Flex já sai da margem nos pedidos: não é despesa');
    /* o que o DRE já traz de outro lugar não é categoria de lançar (contaria duas vezes) */
    for (const fora of [/ADS|Publicidade Online/i, /Comiss/i, /Devolu|Estorno|Chargeback/i]) assert.ok(!r.config.categorias.some((c) => fora.test(c.nome)), String(fora));
    assert.deepStrictEqual(r.config.categorias.filter((c) => /DAS\b|Simples/i.test(c.nome)).map((c) => c.tipo), ['imposto'], 'a DAS é guia: troca o estimado, não é despesa (D5)');
    assert.ok(r.config.categorias.some((c) => c.nome === 'Honorários Contábeis') && r.config.categorias.every((c) => c.ativa));
    const m = DC.regimeDoMes(r.config, '2026-12');
    assert.ok(!m.ok && m.configure === true && !m.regime, 'sem configuração não inventa regime');
    assert.deepStrictEqual(DC.pendencias(r.config, '2026-12'), ['Falta o regime tributário de 12/2026', 'Falta o regime tributário de 01/2027'], 'a virada do ano');
    r.config.categorias[0].nome = 'estragado';
    assert.strictEqual(DC.ler(a).config.categorias[0].nome, 'Aluguel', 'mexer no que foi lido não mexe no ponto de partida'); }

  /* ═══ B ═══ */
  { const r = muda(a, (c) => { c.regimes = [{ regime: 'presumido', de: '2027-01' }, { regime: 'simples', de: '2026-01' }]; });
    assert.ok(r.ok && r.configurado && r.revisao === 1 && r.mudou_por === 'diego' && r.mudou_em === '2026-12-23T12:00:00.000Z', JSON.stringify(r).slice(0, 200));
    const c = DC.ler(a).config;
    assert.deepStrictEqual(['2026-01', '2026-12', '2027-01', '2028-06'].map((m) => DC.regimeDoMes(c, m).regime), ['simples', 'simples', 'presumido', 'presumido']);
    assert.strictEqual(DC.regimeDoMes(c, '2025-12').configure, true, 'antes do primeiro regime: configure');
    assert.throws(() => DC.regimeDoMes(c, '2027-13'));
    assert.deepStrictEqual(DC.pendencias(c, '2026-12'), [], 'os tributos da lei já vêm prontos (lib/dre-tributos): não ter nenhum à mão não é pendência');
    recusa(muda(a, (x) => { x.regimes.push({ regime: 'simples', de: '2027-01' }); }), 400, /dois começando em 01\/2027/);
    recusa(muda(a, (x) => { x.regimes[0].regime = 'toString'; }), 400, /escolha o regime/);
    recusa(muda(a, (x) => { x.regimes[0].de = '2026-1'; }), 400, /a partir de que mês/); }

  recusa(muda(novo('das'), (c) => { c.categorias.push({ nome: 'Outra guia', tipo: 'imposto', contabil: '', ativa: true }); }), 400, /DAS\) é uma só/);

  /* ═══ C ═══ */
  { let r = muda(a, (c) => { c.tributos = [trib({ nome: 'A' }), trib({ nome: 'B', base: 'lucro_presumido', percentual: 10, periodo: 'trimestral' }), trib({ nome: 'C', base: 'guia', percentual: 9, presuncao: 9 })]; });
    assert.ok(r.ok, r.erro);
    assert.deepStrictEqual(r.config.tributos.map((t) => [t.id, t.percentual, t.presuncao]), [['a', null, null], ['b', 10, null], ['c', null, null]], 'em branco = null; só pela guia não guarda percentual');
    assert.deepStrictEqual(DC.pendencias(r.config, '2026-12'), ['Falta o percentual em 01/2027: A, B'], 'a guia não é pendência; a presunção que falta é');
    assert.deepStrictEqual(DC.tributosDoMes(r.config, '2026-12'), [], 'no Simples, nenhum');
    r = muda(a, (c) => { c.tributos[0].percentual = 0; c.tributos[1].presuncao = 8; });
    assert.deepStrictEqual(DC.pendencias(r.config, '2026-12'), [], 'zero escrito é zero, não é "falta"');
    recusa(muda(a, (c) => { c.tributos.push(trib({ nome: 'á', de: '2027-06' })); }), 400, /"A" tem duas linhas valendo em 06\/2027/);
    r = muda(a, (c) => { c.tributos[0].ate = '2027-05'; c.tributos.push(trib({ nome: 'A', percentual: 2, de: '2027-06' })); });
    assert.ok(r.ok, r.erro);
    assert.deepStrictEqual(['2027-05', '2027-06'].map((m) => DC.tributosDoMes(r.config, m).filter((t) => t.nome === 'A').map((t) => t.percentual)), [[0], [2]], 'o percentual que mudou em junho');
    recusa(muda(a, (c) => { c.tributos[0].ate = '2026-12'; }), 400, /termina antes de começar/);
    for (const v of [-1, 101, '5', NaN, true]) { const x = copia(DC.ler(a)); x.config.tributos[0].percentual = v; if (Number.isNaN(v)) continue; recusa(DC.salvar(a, x, 'd', T), 400, /de 0 a 100/); } }

  /* ═══ D ═══ */
  { let r = muda(a, (c) => { c.socios.push({ nome: '  Sócio   Um ', ativo: true }); c.categorias.push({ nome: 'Embalagens', tipo: 'despesa', contabil: '', ativa: true }); c.categorias[0].contabil = 'Aluguéis e condomínio'; });
    assert.ok(r.ok, r.erro);
    assert.deepStrictEqual(r.config.socios, [{ id: 'socio-um', nome: 'Sócio Um', ativo: true }]);
    assert.strictEqual(r.config.categorias.find((c) => c.nome === 'Embalagens').id, 'embalagens');
    assert.strictEqual(r.config.categorias[0].contabil, 'Aluguéis e condomínio');
    recusa(muda(a, (c) => { c.categorias.pop(); }), 400, /"Embalagens" não se apaga — desative/);
    recusa(muda(a, (c) => { c.socios = []; }), 400, /o sócio "Sócio Um" não se apaga/);
    recusa(muda(a, (c) => { c.categorias[0].tipo = 'receita'; }), 400, /não muda de tipo/);
    recusa(muda(a, (c) => { c.categorias.push({ nome: 'EMBALAGENS', tipo: 'despesa', ativa: true }); }), 400, /está repetido/);
    recusa(muda(a, (c) => { c.categorias.push({ id: 'inventado', nome: 'Y', tipo: 'despesa', ativa: true }); }), 400, /item desconhecido/);
    recusa(muda(a, (c) => { c.categorias.find((k) => k.tipo === 'retirada').ativa = false; }), 400, /sempre ativa/);
    recusa(muda(a, (c) => { c.categorias.push({ nome: 'Outra retirada', tipo: 'retirada', ativa: true }); }), 400, /é uma só/);
    r = muda(a, (c) => { c.categorias[0].ativa = false; c.categorias[0].nome = 'Aluguel do galpão'; c.socios[0].ativo = false; });
    assert.ok(r.ok && r.config.categorias[0].id === 'aluguel' && !r.config.categorias[0].ativa, 'renomear e desativar guardam o id'); }

  /* ═══ E ═══ */
  { const x = DC.ler(a), y = DC.ler(a);
    assert.ok(DC.salvar(a, { revisao: x.revisao, config: x.config }, 'um', T).ok);
    recusa(DC.salvar(a, { revisao: y.revisao, config: y.config }, 'dois', T), 409, /outra pessoa salvou.*\(um\)/);
    recusa(DC.salvar(a, { config: y.config }, 'dois', T), 400, /revisão/);
    recusa(DC.salvar(a, null, 'dois', T), 400, /revisão/);
    const antes = fs.readFileSync(a, 'utf8');
    const rename = fs.renameSync; fs.renameSync = () => { const e = new Error('cheio'); e.code = 'ENOSPC'; throw e; };
    try { recusa(muda(a, (c) => { c.regimes = []; }), 500, /não gravou.*ENOSPC/); } finally { fs.renameSync = rename; }
    assert.strictEqual(fs.readFileSync(a, 'utf8'), antes, 'o disco que falhou não mexeu no que estava');
    assert.deepStrictEqual(fs.readdirSync(path.dirname(a)), ['dre-config.json'], 'nem deixou arquivo pela metade');
    const e = novo('e'); fs.mkdirSync(path.dirname(e));
    for (const ruim of ['', '{', '[]', '{"revisao":1}', '{"revisao":1,"config":{"regimes":[],"tributos":[],"categorias":[],"socios":[]}}', antes.replace('"presumido"', '"outro"')]) {
      fs.writeFileSync(e, ruim);
      const r = DC.ler(e);
      assert.ok(!r.ok && /estragado/.test(r.erro), 'estragado e lido: ' + ruim.slice(0, 40));
      recusa(DC.salvar(e, { revisao: 0, config: DC.padrao() }, 'd', T), 500, /nada foi mudado/);
      assert.strictEqual(fs.readFileSync(e, 'utf8'), ruim);
    } }

  /* ═══ F ═══ */
  const RD = require('../lib/checkout/rotas-dre');
  const marca = { LOGO: 'data:image/png;base64,AA', PREFIXO: '/g', NOME: 'Empresa G' };
  const criar = (o) => RD.criar(Object.assign({ prefixo: '/g', marca, CACHE_DIR: path.join(dir, 'f'), ligado: true, agora: () => Date.parse('2027-01-01T01:00:00Z'),
    json: (res, st, c) => { res.st = st; res.corpo = c; }, readBody: async (q) => q.corpo, validarSessao: (c) => c || null, souAdmin: (n) => n === 'chefe', lerChaveAdmin: (q) => q.chave || '' }, o || {}));
  assert.throws(() => criar({ souAdmin: null }), /falta souAdmin/);
  assert.throws(() => criar({ ligado: undefined }), /falta ligado/);
  const rota = criar();
  const ped = async (r, method, p, cookie, extra) => {
    const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(t) { this.texto = t; } };
    const req = Object.assign({ headers: Object.assign({ cookie, host: 'x' }, (extra && extra.headers) || {}) }, extra && { corpo: extra.corpo, chave: extra.chave, _admKey: extra._admKey });
    res.tratou = await r(req, res, { pathname: '/g' + p }, method);
    return res;
  };
  const chaveAntes = process.env.ADMIN_KEY; process.env.ADMIN_KEY = 'segredo';
  const log = console.log; const logs = []; console.log = (t) => logs.push(String(t));
  try {
    assert.strictEqual((await ped(rota, 'GET', '/outra', 'chefe')).tratou, false);
    const desligada = criar({ ligado: false });
    for (const [r, quem, ex] of [[rota, 'estoquista'], [rota, null], [rota, null, { chave: 'errada' }], [desligada, 'chefe'], [desligada, null, { chave: 'segredo' }]]) {
      const t = await ped(r, 'GET', '/dre-configuracao', quem, ex);
      assert.deepStrictEqual([t.st, t.h.Location, t.texto], [302, '/g/painel', undefined], 'a tela volta pro painel');
      for (const [m, p] of [['GET', '/dre-config-ler'], ['POST', '/dre-config-salvar'], ['POST', '/dre-configuracao'], ['DELETE', '/dre-config-ler']]) {
        const x = await ped(r, m, p, quem, Object.assign({ corpo: { revisao: 0, config: DC.padrao() } }, ex));
        assert.deepStrictEqual([x.st, x.corpo], [404, { error: 'not found' }], m + p);
      }
    }
    assert.ok(!fs.existsSync(path.join(dir, 'f')), 'ninguém de fora gravou');
    process.env.ADMIN_KEY = '';
    assert.strictEqual((await ped(rota, 'GET', '/dre-config-ler', null, { chave: '' })).st, 404, 'sem ADMIN_KEY no servidor, chave vazia não abre');
    process.env.ADMIN_KEY = 'segredo';
    let x = await ped(rota, 'GET', '/dre-config-ler', 'chefe');
    assert.deepStrictEqual([x.st, x.corpo.revisao, x.corpo.pendencias[0]], [200, 0, 'Falta o regime tributário de 12/2026'], '01/01 à 01h em UTC ainda é dezembro em São Paulo');
    assert.strictEqual((await ped(rota, 'GET', '/dre-config-ler', null, { chave: 'segredo' })).st, 200);
    const corpo = { revisao: 0, config: Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }] }) };
    assert.strictEqual((await ped(rota, 'POST', '/dre-config-salvar', 'chefe', { corpo, headers: { origin: 'https://outro.site' } })).st, 403, 'de outro site não grava');
    x = await ped(rota, 'POST', '/dre-config-salvar', 'chefe', { corpo, headers: { origin: 'https://x' } });
    assert.deepStrictEqual([x.st, x.corpo.revisao, x.corpo.mudou_por, x.corpo.pendencias], [200, 1, 'chefe', []]);
    assert.strictEqual((await ped(rota, 'POST', '/dre-config-salvar', 'chefe', { corpo })).st, 409);
    assert.strictEqual((await ped(rota, 'GET', '/dre-config-salvar', 'chefe')).st, 405);
    fs.writeFileSync(DC.arquivo(path.join(dir, 'f')), '{');
    assert.strictEqual((await ped(rota, 'GET', '/dre-config-ler', 'chefe')).st, 500, 'estragado: erro, nunca o padrão');
    x = await ped(rota, 'GET', '/dre-configuracao', 'chefe');
    assert.ok(x.st === 200 && x.h['Cache-Control'] === 'no-store' && x.texto.includes('Empresa G') && !/\{\{[A-Z_]+\}\}/.test(x.texto));
    assert.ok(logs.length === 1 && !logs[0].includes('simples'), 'o log diz quem salvou, não o que');
  } finally { console.log = log; if (chaveAntes === undefined) delete process.env.ADMIN_KEY; else process.env.ADMIN_KEY = chaveAntes; }

  /* ═══ G ═══ */
  const CE = require('../lib/checkout/config-empresa');
  assert.deepStrictEqual(['girassol', 'ambtotal', 'good'].map((e) => CE.configCheckout(e).dre), [true, true, true], 'as três (o dono, 28/12: "Pode criar o DRE da GOOD")');
  { const h = CE.HISTORICO.good; h.dre = false; try { assert.strictEqual(CE.configCheckout('good').dre, false, 'quem declara que não tem fica sem'); } finally { delete h.dre; } }
  const tela = require('../lib/checkout/painel/dre-configuracao');
  assert.throws(() => tela.renderizar({ PREFIXO: '/g', NOME: 'G' }), /LOGO/);
  const html = tela.renderizar(marca);
  const js = (t) => t.slice(t.indexOf('<script>') + 8, t.lastIndexOf('</script>'));
  new Function(js(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'dre-configuracao.html'), 'utf8')));   /* o modelo sem montar também compila (o eslint do GitHub lê ele) */
  /* a tela rodando: aberta pela chave, os pedidos levam a chave no header e ela sai do endereço (Codex #1511); pela sessão, nada disso */
  for (const [busca, chave] of [['?k=segredo', 'segredo'], ['', undefined]]) {
    const els = {}, pedidos = [], enderecos = [], ouvintes = {};
    const el = (id) => els[id] || (els[id] = { id, hidden: true, innerHTML: '', textContent: '', className: '', querySelector: () => null });
    const doc = { getElementById: el, addEventListener: (t, f) => { ouvintes[t] = f; }, querySelector: () => null };
    const buscar = async (u, o) => { pedidos.push([u, o]); return { ok: true, status: 200, json: async () => ({ ok: true, revisao: 1, pendencias: [], config: Object.assign(DC.padrao(), { regimes: [{ regime: 'presumido', de: '2027-01' }] }) }) }; };
    new Function('document', 'window', 'location', 'history', 'fetch', js(html))(doc, { addEventListener() {} }, { search: busca, pathname: '/g/dre-configuracao' }, { replaceState: (a1, b1, u) => enderecos.push(u) }, buscar);
    await new Promise((s) => setImmediate(s));
    ouvintes.click({ target: { closest: () => ({ disabled: false, dataset: { acao: 'salvar' } }) } });
    await new Promise((s) => setImmediate(s));
    assert.deepStrictEqual(pedidos.map(([u, o]) => [u, o.headers['x-admin-key']]), [['/g/dre-config-ler', chave], ['/g/dre-ie-ler', chave], ['/g/dre-uf-ler', chave], ['/g/dre-tributos-ler', chave], ['/g/dre-config-salvar', chave], ['/g/dre-uf-ler', chave], ['/g/dre-tributos-ler', chave]]);
    assert.deepStrictEqual(enderecos, chave ? ['/g/dre-configuracao'] : []);
    assert.ok(els.regimes.innerHTML.includes('>Lucro Presumido</option>') && els['carta-tributos'].hidden === false && els.msg.textContent === '✓ salvo');
  }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — a configuração do DRE: sem configuração não inventa regime, dois regimes com datas, percentual em branco é pendência, nada se apaga, 409 entre dois admins, só admin e a GOOD sem');
})().catch((e) => { console.error(e); process.exit(1); });
