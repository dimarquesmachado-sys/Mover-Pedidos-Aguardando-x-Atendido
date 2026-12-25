'use strict';
/* 24/12/2026 — REFAZER O HISTÓRICO COM UM DISPARO SÓ (lib/checkout/refazer-historico). O dono: "já não pode fazer 1 disparo, pega
   tudo q vc quiser, se cair ou tiver deploy reinicia automático?".
   Prova, com as peças de produção (o plano em fatias de verdade, em disco temporário):
   · a página e o JSON são só do admin; abrir (GET) nunca dispara; POST de outro site é recusado; ação torta é 400;
   · iniciar vale pra todas as empresas; a que já está em andamento não recomeça;
   · o histórico só começa com a fatura INTEIRA relida depois do disparo; a fatura é de uma empresa por vez, e nenhum histórico
     começa com outra empresa ainda na fatura;
   · tentativa espaçada, com teto — e a que dá erro solta as outras;
   · depois de um "deploy" (outra memória, o mesmo disco) continua de onde parou, sem recriar o plano;
   · plano de outra origem em andamento não é atropelado; o que toma o lugar do dela não é disputado;
   · parar para (e não segue); o fim diz quantas partes ficaram com erro;
   · o agendador liga a empresa e dá um passo por minuto; o período é o do ano fechado até o mês passado. */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
process.env.ADMIN_KEY = 'chave-refazer';
process.env.GIRABKP_ADMIN = 'dono-teste';
const cf = require('../lib/checkout/contexto-fundo');
let janela = { ok: true };
cf.janelaRotinaPesada = () => janela;
const fat = require('../lib/backfill-fatiado');
const RET = require('../lib/checkout/ml-billing-retomada');
const PLANO = require('../lib/checkout/backfill-plano-empresa');
const SO = require('../lib/checkout/sessao-operador');
const CAMINHO = require.resolve('../lib/checkout/refazer-historico');
let RH = require(CAMINHO);
const espera = (ms) => new Promise((s) => setTimeout(s, ms));
const json = (res, s, b) => { res.s = s; res.b = b; };
const json0 = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

const emps = {};
/* liga (ou religa, como num deploy) uma empresa de teste */
function ligar(nome, dir, op) {
  const o = op || {};
  const x = emps[nome] = { dir: dir || fs.mkdtempSync(path.join(os.tmpdir(), 'rh-' + nome + '-')), leu: [], fatias: [], fatura: o.fatura || 'ok', fatia: o.fatia || (async () => ({ ok: true, desfecho: 'ok' })) };
  x.plano = PLANO.criar({ empresa: nome, prefixo: '/' + nome, cacheDir: x.dir, json, pausaMs: 1, lerChaveAdmin: (r, u) => u.searchParams.get('k') || '',
    validarSessao: SO.validarSessao, ehAdmin: (n) => n === 'chefe', ocupado: () => false,
    rodarFatia: async (f) => { x.fatias.push(f.de); return x.fatia(f); },
    motor: { agendar: (fn) => { x.agendado = fn; return 1; }, cancelar: () => {} } });
  x.zero = [];
  x.lerFatura = async (n, op) => { x.leu.push(n); x.zero.push(!!(op && op.doZero)); if (x.segura) await x.segura; if (x.fatura === 'ok') fimDaFatura(x, n); };
  RH.ligar({ empresa: nome, cacheDir: x.dir, plano: x.plano, lerFatura: x.lerFatura, nome: nome.toUpperCase(), inicioVendas: o.inicioVendas, desde: 0 });
  return x;
}
function fimDaFatura(x, n, quando, comecou) { fs.writeFileSync(path.join(x.dir, RET.ARQUIVO), JSON.stringify({ pedidos: n, feitos: ['2026-01-01'], alvos: ['2026-01-01'], inicio: comecou || quando || new Date().toISOString(), fim: quando || new Date().toISOString() })); }
const reg = (x) => RH.ler(x.dir);
const ate = async (f, msg) => { for (let i = 0; i < 200; i++) { if (f()) return; await espera(10); } assert.fail('não aconteceu: ' + msg); };
async function pedir(x, nome, qs, o) {
  const op = o || {}; const res = { writeHead(s, h) { this.s = s; this.h = h; }, end(b) { this.html = String(b); } };
  const u = new URL('http://x/' + nome + '/refazer-historico' + (qs || ''));
  const t = await x.plano.rotaAno({ headers: Object.assign({ host: 'x' }, op.headers || {}) }, res, u, op.m || 'GET', u.pathname);
  return { t, s: res.s, b: res.b, html: res.html };
}
const chefe = { cookie: 'bkp_sess=' + SO.assinarSessao('chefe') };
const DEZ = Date.parse('2026-12-24T23:50:00Z');

(async () => {
  /* ── o período ── */
  assert.deepStrictEqual(RH.periodoPadrao(null, DEZ), { de: '2026-01-01', ate: '2026-11-30' });
  assert.deepStrictEqual(RH.periodoPadrao('2026-04-09', DEZ), { de: '2026-04-09', ate: '2026-11-30' }, 'a empresa que começou a vender no meio do ano começa dali');
  assert.deepStrictEqual(RH.periodoPadrao(null, Date.parse('2027-01-01T01:00:00Z')), { de: '2026-01-01', ate: '2026-11-30' }, 'à noite de 31/12 em São Paulo ainda é dezembro');
  assert.deepStrictEqual(RH.periodoPadrao(null, Date.parse('2027-01-10T12:00:00Z')), { de: '2026-01-01', ate: '2026-12-31' }, 'em janeiro, o ano que acabou');
  assert.throws(() => RH.ligar({ empresa: 'z' }), /falta cacheDir/);

  /* ── a rota ── */
  let a = ligar('aa'), b = ligar('bb', null, { inicioVendas: '2026-11-15' });
  let r = await pedir(a, 'aa', '');
  assert.ok(r.t && r.s === 404 && !r.html, 'sem credencial: 404');
  r = await pedir(a, 'aa', '?acao=iniciar', { m: 'POST', headers: { cookie: 'bkp_sess=' + SO.assinarSessao('estoquista') } });
  assert.ok(r.s === 404 && !reg(a), 'operador não dispara');
  r = await pedir(a, 'aa', '?acao=iniciar', { headers: chefe });
  assert.ok(r.s === 200 && /<!doctype html>/.test(r.html) && !reg(a) && !reg(b), 'abrir a página não pode disparar');
  r = await pedir(a, 'aa', '?acao=iniciar', { m: 'POST', headers: Object.assign({ 'sec-fetch-site': 'cross-site' }, chefe) });
  assert.ok(r.s === 403 && !reg(a), 'POST de outro site é recusado');
  r = await pedir(a, 'aa', '?acao=apagar', { m: 'POST', headers: chefe });
  assert.ok(r.s === 400 && !reg(a));
  r = await pedir(a, 'aa', '', { m: 'PUT', headers: chefe }); assert.strictEqual(r.s, 405);
  r = await pedir(a, 'aa', '?json=1', { headers: chefe });
  assert.deepStrictEqual(r.b.empresas.map((e) => [e.nome, e.etapa]), [['AA', 'nunca'], ['BB', 'nunca']]);
  assert.strictEqual(await RH.tocar('aa'), 'nada', 'sem disparo, o passo não faz nada');

  /* ── o disparo vale pras duas; o segundo clique não recomeça ── */
  r = await pedir(a, 'aa', '?acao=iniciar', { m: 'POST', headers: chefe });
  assert.deepStrictEqual(r.b, { ok: true, resultado: { aa: 'iniciado', bb: 'iniciado' } });
  const antes = JSON.stringify(reg(a));
  r = await pedir(b, 'bb', '?acao=iniciar', { m: 'POST', headers: chefe });
  assert.deepStrictEqual(r.b.resultado, { aa: 'já em andamento', bb: 'já em andamento' });
  assert.strictEqual(JSON.stringify(reg(a)), antes, 'o 2º clique mexeu no que estava rodando');
  for (const x of [a, b]) { const q = reg(x); q.de = '2026-11-15'; q.ate = '2026-11-30'; fs.writeFileSync(path.join(x.dir, RH.ARQUIVO), JSON.stringify(q)); }   /* período curto: 2 fatias */

  /* ── o boot assenta ── */
  RH._empresas.get('aa').desde = Date.now();
  assert.strictEqual(await RH.tocar('aa'), 'esperando o boot'); assert.strictEqual(a.leu.length, 0);
  RH._empresas.get('aa').desde = 0;

  /* ── a fatura: velha não vale, pela metade não vale, uma empresa por vez ── */
  fimDaFatura(a, 24, new Date(Date.now() - 3600000).toISOString());   /* relida ANTES do disparo */
  a.fatura = 'metade';
  assert.strictEqual(RH.status()[0].etapa, 'fatura');
  let solta; a.segura = new Promise((s) => { solta = s; });
  const p1 = RH.tocar('aa'); await espera(5);
  assert.deepStrictEqual([a.leu, a.zero], [[24], [true]], 'tem que pedir todos os períodos, e do zero: a rodada em disco é de antes do disparo');
  assert.strictEqual(await RH.tocar('aa'), 'nada', 'dois passos da mesma empresa ao mesmo tempo');
  assert.strictEqual(await RH.tocar('bb'), 'esperando a fatura de outra empresa'); assert.strictEqual(b.leu.length, 0);
  assert.ok(/lendo a fatura/.test(RH.status()[0].texto) && /na fila/.test(RH.status()[1].texto));
  solta(); a.segura = null;
  assert.strictEqual(await p1, 'fatura incompleta'); assert.strictEqual(reg(a).etapa, 'fatura');
  assert.strictEqual(await RH.tocar('aa'), 'esperando pra tentar a fatura de novo'); assert.strictEqual(a.leu.length, 1);
  fimDaFatura(a, 3);                                                   /* a rotina da noite relê só 3 períodos: não basta */
  assert.strictEqual(await RH.tocar('aa', Date.now() + RH.ENTRE_TENTATIVAS_MS + 1000), 'fatura incompleta'); assert.strictEqual(a.leu.length, 2);
  assert.strictEqual(a.zero[1], false, 'a rodada que começou depois do disparo é continuada, não recomeçada');
  /* a rodada que começou ANTES do disparo e terminou depois traz período velho: não basta, e é relida do zero */
  fimDaFatura(a, 24, new Date().toISOString(), new Date(Date.now() - 3600000).toISOString());
  assert.strictEqual(await RH.tocar('aa', Date.now() + 3 * RH.ENTRE_TENTATIVAS_MS), 'fatura incompleta'); assert.deepStrictEqual(a.zero, [true, false, true]);
  /* a leitura agendada cede a vez a quem está na etapa da fatura — em qualquer empresa */
  { let leu = 0; assert.strictEqual(await RH.lerAgendada('bb', async () => { leu++; }), 'adiada'); assert.strictEqual(leu, 0); }
  /* bb lê a dela inteira, mas o histórico espera a aa sair da fatura */
  assert.strictEqual(await RH.tocar('bb'), 'fatura pronta');
  assert.strictEqual(await RH.tocar('bb'), 'esperando a fatura de outra empresa'); assert.ok(!fat.ler(b.dir), 'histórico não pode começar com outra empresa na fatura');

  /* ── DEPLOY: outra memória, o mesmo disco ── */
  delete require.cache[CAMINHO]; RH = require(CAMINHO);
  const dirA = a.dir, dirB = b.dir;
  a = ligar('aa', dirA); b = ligar('bb', dirB);
  assert.strictEqual(reg(a).etapa, 'fatura'); assert.strictEqual(reg(b).etapa, 'historico');
  assert.strictEqual(await RH.tocar('aa', Date.now() + 9 * RH.ENTRE_TENTATIVAS_MS), 'fatura pronta');
  /* bb: cria o plano dela e as 2 fatias rodam */
  assert.strictEqual(await RH.tocar('bb'), 'plano criado');
  assert.strictEqual(fat.ler(b.dir).origem, 'refazer');
  await ate(() => b.fatias.length === 2 && !fat.proxima(fat.ler(b.dir)), 'as fatias da bb');
  const criadoB = fat.ler(b.dir).criado;
  /* deploy com o plano criado e a anotação perdida: reconhece o próprio plano, não recria */
  { const q = reg(b); delete q.plano; fs.writeFileSync(path.join(b.dir, RH.ARQUIVO), JSON.stringify(q)); }
  delete require.cache[CAMINHO]; RH = require(CAMINHO); a = ligar('aa', dirA); b = ligar('bb', dirB);
  assert.strictEqual(await RH.tocar('bb'), 'fim');
  assert.strictEqual(fat.ler(b.dir).criado, criadoB, 'o deploy recriou o plano do zero'); assert.strictEqual(b.fatias.length, 0);
  assert.ok(reg(b).etapa === 'fim' && reg(b).com_erro === 0 && RH.status()[1].texto === 'terminou', JSON.stringify(RH.status()[1]));
  assert.strictEqual(await RH.tocar('bb'), 'nada', 'terminou: não recomeça');

  /* ── plano de outra origem em andamento não é atropelado ── */
  janela = { ok: false, esperaMs: 3600000, motivo: 'galpão em operação — volta às 18h05' };
  a.plano.criarPlano('2026-02-01', '2026-02-10', 10);
  const doDono = JSON.stringify(fat.ler(a.dir));
  assert.strictEqual(await RH.tocar('aa'), 'esperando outro plano terminar'); assert.strictEqual(JSON.stringify(fat.ler(a.dir)), doDono);
  fat.parar(a.dir);
  assert.strictEqual(await RH.tocar('aa'), 'plano criado');
  assert.strictEqual(await RH.tocar('aa'), 'refazendo');
  await ate(() => a.agendado, 'o motor agendar a volta');
  assert.ok(/0 de 2 partes prontas \(galpão em operação/.test(RH.status()[0].texto), 'a página tem que dizer por que espera: ' + RH.status()[0].texto);
  /* parar */
  r = await pedir(a, 'aa', '?acao=parar', { m: 'POST', headers: chefe });
  assert.deepStrictEqual(r.b.resultado, { aa: 'parado', bb: 'não estava rodando' });
  assert.ok(fat.ler(a.dir).parado && reg(a).etapa === 'parado' && await RH.tocar('aa') === 'nada', 'parado tem que ficar parado');

  /* ── a leitura agendada em curso segura o disparo (da mesma empresa e das outras) ── */
  { const poe2 = (x) => fs.writeFileSync(path.join(x.dir, RH.ARQUIVO), JSON.stringify({ etapa: 'fatura', de: '2026-11-15', ate: '2026-11-30', criado: new Date().toISOString(), tentativas: 0 }));
    let fim; const ag = RH.lerAgendada('bb', () => new Promise((s) => { fim = s; }));
    poe2(a); poe2(b);
    assert.strictEqual(await RH.tocar('aa'), 'esperando a fatura de outra empresa'); assert.strictEqual(await RH.tocar('bb'), 'esperando a leitura agendada'); assert.strictEqual(reg(b).tentativas, 0, 'esperar não gasta tentativa');
    fim('leu'); assert.strictEqual(await ag, 'leu');
    assert.strictEqual(await RH.tocar('bb'), 'fatura pronta');
    RH.parar(); assert.strictEqual(await RH.lerAgendada('aa', async () => 7), 7, 'sem disparo, a agendada roda como sempre'); assert.strictEqual(await RH.lerAgendada('desconhecida', async () => 8), 8); }

  /* ── a fatura e o histórico nunca juntos, nem com o plano que já existia antes do disparo ── */
  janela = { ok: true };
  { const g = ligar('gg'), h = ligar('hh'); let solta, acaba;
    const f0 = (x) => fs.writeFileSync(path.join(x.dir, RH.ARQUIVO), JSON.stringify({ etapa: 'fatura', de: '2026-11-15', ate: '2026-11-30', criado: new Date(Date.now() - 1000).toISOString(), tentativas: 0 }));
    /* a fatia que já roda segura a leitura (sem gastar tentativa) */
    h.fatia = () => new Promise((s) => { acaba = () => s({ ok: true, desfecho: 'ok' }); });
    h.plano.criarPlano('2026-02-01', '2026-02-20', 10); await ate(() => acaba, 'a fatia da hh começar');
    f0(g); assert.strictEqual(await RH.tocar('gg'), 'esperando a fatia em curso'); assert.ok(g.leu.length === 0 && reg(g).tentativas === 0);
    /* acabou: a 2ª fatia da hh NÃO começa com a gg na etapa da fatura, nem durante a leitura */
    h.agendado = null; acaba(); await ate(() => h.agendado, 'o motor da hh ceder a vez'); assert.strictEqual(h.fatias.length, 1);
    g.segura = new Promise((s) => { solta = s; }); const p = RH.tocar('gg'); await espera(5); assert.strictEqual(g.leu.length, 1);
    h.fatia = async () => ({ ok: true, desfecho: 'ok' });
    await h.plano.motor.tocar(); assert.strictEqual(h.fatias.length, 1, 'fatia rodando junto com a leitura da fatura');
    solta(); assert.strictEqual(await p, 'fatura pronta');
    await h.plano.motor.tocar(); assert.strictEqual(h.fatias.length, 2, 'com a fatura pronta, o plano que esperava segue');
    /* a leitura agendada em curso também segura */
    let fim; const ag = RH.lerAgendada('gg', () => new Promise((s) => { fim = s; })); assert.strictEqual(RH.seguraFatura(), true); fim(); await ag; assert.strictEqual(RH.seguraFatura(), false);
    RH._empresas.delete('gg'); RH._empresas.delete('hh'); }

  /* ── a madrugada e a rota manual da fatura também passam pela vez: cedem pro disparo, e ele espera por elas ── */
  { const g = ligar('good'), h = ligar('girassol'); const leu = []; let segura = null;
    const f0 = (x) => fs.writeFileSync(path.join(x.dir, RH.ARQUIVO), JSON.stringify({ etapa: 'fatura', de: '2026-11-15', ate: '2026-11-30', criado: new Date(Date.now() - 1000).toISOString(), tentativas: 0 }));
    const ler = async (...x) => { leu.push(x); if (segura) await segura; return { linhas: 7 }; };
    const deps = { empresa: 'good', prefixo: '/good-checkout-offline', cacheDir: g.dir, mlBillingSync: ler, backfillVendas: async () => { throw new Error('basta'); }, backfillEstado: () => ({ rodando: false }), VERSAO: 'v', validarSessao: () => null, ehAdmin: () => false, json: () => {} };
    const st = global.setTimeout;
    const noite = async () => { const NT = require('../lib/checkout/noturna-empresa').criarNoturna(Object.assign({}, deps)); let e1 = null;
      /* só a 1ª etapa interessa: a 2ª pausa da madrugada nunca volta */
      global.setTimeout = (fn, ms, ...z) => (ms === 4000 ? 0 : st(fn, ms, ...z)); NT.rotinaNoturna('teste').catch(() => {});
      return { etapa: () => { try { e1 = JSON.parse(fs.readFileSync(path.join(g.dir, '_noturna_ultima.json'), 'utf8')).etapas[0]; } catch (x) { e1 = null; } return e1; }, fim: () => { global.setTimeout = st; } }; };
    const log = console.log; console.log = () => {};
    try {
      f0(h); let n = await noite(); await ate(() => n.etapa() && n.etapa().estado !== 'rodando', 'a 1ª etapa da madrugada'); n.fim();
      assert.ok(leu.length === 0 && n.etapa().estado === 'pulado', 'a madrugada leu a fatura junto com o disparo: ' + JSON.stringify(n.etapa()));
      fs.unlinkSync(path.join(h.dir, RH.ARQUIVO)); let solta; segura = new Promise((s) => { solta = s; });
      n = await noite(); await ate(() => leu.length === 1, 'a madrugada ler'); f0(h);
      assert.strictEqual(await RH.tocar('girassol'), 'esperando a fatura de outra empresa'); assert.strictEqual(h.leu.length, 0);
      solta(); segura = null; await ate(() => n.etapa().estado === 'ok', 'a madrugada acabar a fatura'); n.fim(); assert.strictEqual(n.etapa().detalhe, '7 tarifas');
      /* a rota manual */
      const trava = { rodando: true, inicio: 'x' }; process.env.ADMIN_KEY = 'adm-t'; let resp; leu.length = 0;
      const R = require('../lib/checkout/rotas-painel-ml').criarRotasML({ EMPRESA: 'good', PREFIXO: '/good-checkout-offline', json: (_r, c, b) => { resp = { c, b }; }, lerChaveAdmin: () => 'adm-t', validarSessao: () => null, ehAdmin: () => false, semPeca: () => { throw new Error('sem peça'); }, _mlb: trava, mlBillingSync: ler });
      const chama = (qs) => { const u = new URL('http://x/good-checkout-offline/ml-billing' + qs); return R({ method: 'GET', url: u.pathname + u.search, headers: {} }, {}, u.pathname, 'GET', u); };
      await chama('?forcar=1'); assert.ok(resp.c === 409 && /Refazer tudo/.test(resp.b.erro) && trava.rodando === true && leu.length === 0, 'a rota manual atropelou o disparo: ' + JSON.stringify(resp));
      fs.unlinkSync(path.join(h.dir, RH.ARQUIVO)); trava.rodando = false; segura = new Promise((s) => { solta = s; });
      await chama('?periodos=3&do_zero=1'); assert.ok(resp.c === 202); assert.deepStrictEqual(leu, [[3, { doZero: true, baixar: false }]]); f0(h);
      assert.strictEqual(await RH.tocar('girassol'), 'esperando a fatura de outra empresa'); solta(); segura = null; await ate(() => !RH._empresas.get('good').lendo, 'a rota acabar');
      /* parado no meio da leitura: ela ainda corre, e ninguém começa outra por cima */
      h.segura = new Promise((s) => { solta = s; }); const p = RH.tocar('girassol'); await espera(5); assert.strictEqual(h.leu.length, 1); RH.parar();
      assert.strictEqual(await RH.lerAgendada('good', async () => 'leu'), 'adiada'); solta(); assert.strictEqual(await p, 'parado');
      assert.strictEqual(await RH.lerAgendada('good', async () => 'leu'), 'leu');
    } finally { global.setTimeout = st; console.log = log; }
    RH._empresas.delete('good'); RH._empresas.delete('girassol'); }

  /* ── erro numa fatia: passageiro volta pra fila antes de ser fim; o fixo aparece no fim ── */
  janela = { ok: true };
  const c = ligar('cc', null, { fatia: async () => ({ ok: false, desfecho: 'abortado', msg: 'Bling limitou', transitorio: true }) });
  const poe = (x, q) => fs.writeFileSync(path.join(x.dir, RH.ARQUIVO), JSON.stringify(Object.assign({ de: '2026-11-15', ate: '2026-11-30', criado: new Date(Date.now() - 1000).toISOString(), tentativas: 0 }, q)));
  poe(c, { etapa: 'historico' });
  assert.strictEqual(await RH.tocar('cc'), 'plano criado');
  await ate(() => fat.resumo(fat.ler(c.dir)).com_erro === 2, 'as duas com erro');
  assert.strictEqual(await RH.tocar('cc'), 'refazendo', 'erro passageiro ainda volta pra fila: não é o fim');
  /* plano de OUTRA origem esperando a retentativa também não é atropelado: as datas dele se perderiam */
  { const copia = [RH.ARQUIVO, '_backfill_plano.json'].map((f) => [f, fs.readFileSync(path.join(c.dir, f))]);
    const pl = fat.ler(c.dir); delete pl.origem; pl.de = '2026-02-01'; const g = JSON.stringify(pl); fs.writeFileSync(path.join(c.dir, '_backfill_plano.json'), g); poe(c, { etapa: 'historico' });
    assert.strictEqual(await RH.tocar('cc'), 'esperando outro plano terminar'); assert.strictEqual(fs.readFileSync(path.join(c.dir, '_backfill_plano.json'), 'utf8'), g);
    for (const [f, x] of copia) fs.writeFileSync(path.join(c.dir, f), x); }
  /* parar com só erro passageiro (nada na fila): o plano tem que ficar parado, senão o motor o refaz sozinho em 15 min */
  { const copia = [RH.ARQUIVO, '_backfill_plano.json'].map((f) => [f, fs.readFileSync(path.join(c.dir, f))]);
    assert.strictEqual(RH.parar().cc, 'parado'); assert.strictEqual(fat.ler(c.dir).parado, true);
    for (const [f, x] of copia) fs.writeFileSync(path.join(c.dir, f), x); }
  { const pl = fat.ler(c.dir); pl.retentativas_auto = 3; fs.writeFileSync(path.join(c.dir, '_backfill_plano.json'), JSON.stringify(pl)); }
  assert.strictEqual(await RH.tocar('cc'), 'fim'); assert.ok(reg(c).com_erro === 2 && /com 2 parte\(s\) com erro/.test(RH.status()[2].texto));

  /* ── outro plano tomou o lugar do dela: não disputa ── */
  poe(c, { etapa: 'historico', plano: true }); c.plano.criarPlano('2026-03-01', '2026-03-05', 10);
  const alheio = fat.ler(c.dir).criado;
  assert.strictEqual(await RH.tocar('cc'), 'plano trocado'); assert.ok(reg(c).etapa === 'erro' && fat.ler(c.dir).criado === alheio);

  /* ── o teto de tentativas: dá erro e solta as outras ── */
  await ate(() => !PLANO.fatiaRodando(), 'a fatia da cc acabar');
  const d = ligar('dd'); d.fatura = 'metade'; poe(d, { etapa: 'fatura', tentativas: RH.MAX_TENTATIVAS });
  assert.strictEqual(await RH.tocar('dd'), 'erro na fatura');
  assert.ok(d.leu.length === 0 && reg(d).etapa === 'erro' && /NÃO foi refeito/.test(RH.status()[3].texto) && !fat.ler(d.dir));
  /* a fatura que explode conta a tentativa e não derruba nada */
  poe(d, { etapa: 'fatura' }); RH._empresas.get('dd').lerFatura = async () => { throw new Error('sem token'); };
  { const ce = console.error; console.error = () => {}; try { assert.strictEqual(await RH.tocar('dd'), 'fatura incompleta'); } finally { console.error = ce; } }
  assert.ok(reg(d).tentativas === 1 && !RH._empresas.get('dd').lendo);

  /* ── o agendador liga a empresa e dá um passo por minuto ── */
  RH._empresas.delete('dd'); poe(d, { etapa: 'fim' });
  { const ag = [], st = [], nada = async () => {}; const chamou = [];
    require('../lib/checkout/agendador').criarAgendador({ empresa: 'amb', minutoCustoDiario: 0, mlSyncFees: nada, custoSync: nada, custoDiario: nada, varrerCancelados: nada, vendasSync: nada, rodarCiclo: nada, log: () => {},
      mlBillingSync: async (...x) => { chamou.push(x); }, plano: Object.assign({}, a.plano, { cacheDir: d.dir }), setTimeout: (fn, ms) => { st.push({ fn, ms }); return 0; }, setInterval: (fn, ms) => { ag.push({ fn, ms }); return 0; } })();
    for (const x of st.filter((y) => y.ms === 300000 || y.ms === 1500000)) await x.fn();
    assert.deepStrictEqual(chamou.splice(0), [[12, { soRetomar: true }], [3]], 'sem disparo, as leituras agendadas da fatura seguem iguais');
    const e = RH._empresas.get('amb');
    assert.ok(e && e.cacheDir === d.dir && e.inicioVendas === '2026-04-09' && e.nome, 'o agendador tem que ligar a empresa, com o começo das vendas dela');
    e.desde = 0; poe(d, { etapa: 'fatura' });
    for (const x of st.filter((y) => y.ms === 1500000)) await x.fn();
    assert.strictEqual(chamou.length, 0, 'com o disparo na fatura, a leitura agendada cede a vez');
    for (const x of ag.filter((y) => y.ms === 60000)) await x.fn();
    assert.ok(chamou.some((x) => x[0] === 24 && x[1] && x[1].doZero === true), 'o passo de um minuto tem que tocar o disparo: ' + JSON.stringify(chamou)); }

  /* ── o plano dela, concluído, conta como período já relido (a preparação sozinha não cria outro) ── */
  { const S = require('../lib/checkout/saude-dados-empresa'); let criou = 0;
    const supa = { req: async (e, m, q) => ({ ok: true, body: JSON.stringify([{ data_venda: /desc/.test(q) ? '2026-10-20' : '2026-10-02' }]) }) };
    const q = (origem) => S.prepararSozinha('amb', { supa, agora: new Date(DEZ), criarPlanoPeriodo: async () => { criou++; return { ok: true }; }, planoStatus: () => ({ existe: true, faltam: 0, origem, de: '2026-04-09', ate: '2026-11-30' }) });
    await q('refazer'); assert.strictEqual(criou, 0); await q(null); assert.strictEqual(criou, 1); }

  /* ── pelo servidor de verdade (a Girassol): passa pelo portão com a sessão do admin ── */
  { const dirG = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-gir-')); process.env.GIRABKP_CACHE_DIR = dirG;
    const h = require('../girassol-backup-offline/gbo-app').routes(async () => ({}));
    const ch = async (cookie, qs) => { const u = new URL('http://x/girassol-backup-offline/refazer-historico' + qs); const res = { s: 0, o: '', writeHead(s) { this.s = s; }, setHeader() {}, end(x) { this.o = String(x || ''); } }; await h({ method: 'GET', url: u.pathname + u.search, headers: cookie ? { cookie: 'bkp_sess=' + SO.assinarSessao(cookie) } : {} }, res, u); return res; };
    let q = await ch(null, '?json=1'); assert.ok(q.s === 401 || q.s === 404, 'sem sessão: ' + q.s);
    q = await ch('estoquista-x', '?json=1'); assert.strictEqual(q.s, 404);
    q = await ch('dono-teste', '?json=1'); assert.ok(q.s === 200 && JSON.parse(q.o).ok);
    q = await ch('dono-teste', ''); assert.ok(q.s === 200 && /Refazer tudo/.test(q.o) && /'x-admin-key':K/.test(q.o) && (q.o.match(/headers:H/g) || []).length === 2, 'a página aberta com a chave tem que seguir com ela'); }
  { /* a GOOD, que só aceitava a chave: a sessão do admin abre; a do operador não */
    process.env.GOODBKP_ADMIN = 'dono-teste'; process.env.GOOD_BKP_ADMIN = 'dono-teste'; process.env.GOODBKP_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-good-'));
    const h = require('../good-checkout-offline/index.js').routes(async () => ({}));
    const ch = async (nome) => { const u = new URL('http://x/good-checkout-offline/refazer-historico?json=1'); const res = { s: 0, o: '', writeHead(s) { this.s = s; }, setHeader() {}, end(x) { this.o = String(x || ''); } }; await h({ method: 'GET', url: u.pathname + u.search, headers: { cookie: 'bkp_sess=' + SO.assinarSessao(nome) } }, res, u); return res; };
    assert.strictEqual((await ch('dono-teste')).s, 200, 'GOOD: a sessão do admin tem que abrir'); assert.strictEqual((await ch('estoquista-x')).s, 404); }
  for (const f of ['amb-checkout-offline/index.js', 'girassol-backup-offline/gbo-app.js', 'good-checkout-offline/index.js', 'lib/checkout/montar-checkout-empresa.js']) {
    const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), i = s.indexOf("backfill-plano-empresa').criar(");
    assert.ok(/validarSessao/.test(s.slice(i, i + 2500)) && /ehAdmin/.test(s.slice(i, i + 2500)), f + ': sem a sessão de admin a página não abre pelo link');
  }
  assert.ok(json0(path.join(dirB, RH.ARQUIVO)).criado);
  console.log('ok — refazer o histórico: um disparo pras empresas todas, fatura inteira antes, uma por vez, e continua depois de um deploy');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
