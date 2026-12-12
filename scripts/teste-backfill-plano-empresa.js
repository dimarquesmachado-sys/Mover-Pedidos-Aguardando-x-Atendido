'use strict';
/* 11/11 (plano multiloja, Fase 3 4e) — O PLANO DE BACKFILL EM FATIAS POR EMPRESA (lib/checkout/backfill-plano-empresa).
   A AMB não tinha plano: o ano dela rodava mês a mês de uma vez e uma queda obrigava a recomeçar na mão. A peça é a união
   do motor da GOOD com o `acao=criar` da Girassol e a proteção contra clique duplo.
   Prova (a peça de produção, com a biblioteca de fatias DE VERDADE num disco temporário):
   · sem a chave de admin a rota some (404); outra rota não é dela;
   · `criar` valida as datas, grava o plano em fatias e RODA as fatias (com a janela aberta e a vez livre), uma por vez,
     como fundo da empresa — e o status mostra o plano concluído e o motor;
   · fora da janela (galpão em operação) NADA roda: o motor agenda e diz o motivo; a resposta do criar avisa quando começa;
   · com outro backfill em curso, espera a vez;
   · plano em andamento não é sobrescrito sem &refazer=1 (409); com &refazer=1, recomeça;
   · parar e retentar; a fatia que falha fica com erro no resumo;
   · a AMB monta a peça com o backfill, as travas e a pasta DELA, serve a rota, mostra o plano no status e só retoma
     no boot com a empresa ligada;
   · 12/12 — a ORIGEM do plano (quem pediu, quando não foi o dono) fica no disco e aparece no status; e UMA FATIA DE PLANO
     POR VEZ NO PROCESSO: com a fatia de uma empresa rodando, o plano das outras espera a vez (e roda quando ela solta —
     com erro ou sem); a mesma empresa não se espera, e a vez presa há mais de 6 h deixa de segurar. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const { criar, vezDeOutra, VEZ_TETO_MS } = require('../lib/checkout/backfill-plano-empresa');
const fundo = require('../lib/checkout/contexto-fundo');

function montar(extra) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plano-emp-'));
  const rodadas = [], agendados = [];
  const cfg = Object.assign({
    empresa: 'amb', prefixo: '/amb-checkout-offline', cacheDir: dir, pausaMs: 1,
    json: (res, st, o) => { res.st = st; res.o = o; },
    lerChaveAdmin: (req, u) => u.searchParams.get('k'),
    rodarFatia: async (f) => { rodadas.push({ de: f.de, ate: f.ate, fundo: !!((fundo.contexto.getStore() || {}).fundo), servico: (fundo.contexto.getStore() || {}).servico }); return { ok: true, desfecho: 'ok' }; },
    ocupado: () => false,
    podeRodarAgora: () => ({ ok: true }),
    motor: { agendar: (fn, ms) => { agendados.push({ fn, ms }); return agendados.length; }, cancelar: () => {} },
  }, extra || {});
  const p = criar(cfg);
  const chamar = async (qs, caminho) => { const res = {}; const u = new URL('http://x' + (caminho || '/amb-checkout-offline/backfill-plano') + (qs || '')); const tratou = await p.rota({}, res, u, 'GET', u.pathname); return { tratou, st: res.st, o: res.o }; };
  return { p, dir, rodadas, agendados, chamar };
}
const espera = (ms) => new Promise((s) => setTimeout(s, ms));

(async () => {
  process.env.ADMIN_KEY = 'adm';
  /* faltou peça: derruba na montagem, dizendo qual */
  /* 17/11 (montarCheckout, passo 20): sem o prefixo, ele sai do contrato da empresa — o que falta depois disso derruba */
  assert.throws(() => criar({ empresa: 'amb' }), /falta cacheDir/);
  assert.throws(() => criar({}), /falta empresa/);
  assert.throws(() => criar({ empresa: 'empresa-que-nao-existe' }), /empresa desconhecida no contrato/);

  let x = montar();
  let r = await x.chamar('?k=errada');
  assert.ok(r.tratou && r.st === 404, 'sem a chave de admin a rota tinha que sumir (404)');
  r = await x.chamar('?k=adm', '/amb-checkout-offline/outra');
  assert.strictEqual(r.tratou, false, 'a peça só responde pelo /backfill-plano');
  r = await x.chamar('?k=adm');
  assert.ok(r.st === 200 && r.o.ok && r.o.empresa === 'amb' && r.o.motor && r.o.motor.rodando === false, 'status sem plano: ' + JSON.stringify(r.o));
  /* Codex #840: data com formato certo que NÃO EXISTE (mês 13, 30 de fevereiro) também é recusada — e nada vai pro disco */
  for (const ruim of ['&de=2026-13&ate=2026-01-31', '&de=2026-02-01&ate=2026-01-31', '', '&de=2026-13-01&ate=2026-13-31', '&de=2026-02-30&ate=2026-03-05', '&de=2026-01-01&ate=2026-04-31']) {
    r = await x.chamar('?k=adm&acao=criar' + ruim);
    assert.ok(r.st === 400 && /acao=criar&de=/.test(r.o.erro), 'datas ruins tinham que ser recusadas: ' + ruim);
  }
  assert.ok(!fs.existsSync(path.join(x.dir, '_backfill_plano.json')), 'data recusada não pode deixar plano em disco');
  /* criar: 25 dias em fatias de 10 = 3 fatias; rodam uma por vez, como FUNDO da empresa */
  r = await x.chamar('?k=adm&acao=criar&de=2026-01-01&ate=2026-01-25&dias=10');
  assert.ok(r.st === 200 && r.o.ok && r.o.comeca === 'agora' && r.o.resumo && /3 fatia/.test(r.o.msg), 'criar: ' + JSON.stringify(r.o));
  for (let i = 0; i < 80 && x.rodadas.length < 3; i++) await espera(25);
  assert.deepStrictEqual(x.rodadas.map((f) => f.de + '>' + f.ate), ['2026-01-01>2026-01-10', '2026-01-11>2026-01-20', '2026-01-21>2026-01-25'], 'as 3 fatias tinham que rodar em ordem: ' + JSON.stringify(x.rodadas));
  assert.ok(x.rodadas.every((f) => f.fundo && f.servico === 'amb'), 'a fatia tinha que rodar como FUNDO da empresa (o porteiro do Bling dá a vez ao galpão)');
  await espera(60);
  r = await x.chamar('?k=adm');
  assert.ok(r.o.faltam === 0 && r.o.motor.rodando === false && fs.existsSync(path.join(x.dir, '_backfill_plano.json')), 'plano concluído e em disco: ' + JSON.stringify(r.o));

  /* fora da janela: nada roda, o motor agenda e diz o motivo; a resposta avisa quando começa */
  x = montar({ podeRodarAgora: () => ({ ok: false, esperaMs: 3600000, motivo: 'galpão em operação — começa às 18h05' }) });
  r = await x.chamar('?k=adm&acao=criar&de=2026-02-01&ate=2026-02-10');
  await espera(60);
  assert.ok(r.o.ok && /18h05/.test(r.o.comeca) && x.rodadas.length === 0 && x.agendados.length === 1 && x.agendados[0].ms === 3600000, 'fora da janela não pode rodar; tem que agendar: ' + JSON.stringify([r.o.comeca, x.rodadas.length, x.agendados.map((a) => a.ms)]));
  r = await x.chamar('?k=adm');
  assert.ok(r.o.motor.proximo && /galpão/.test(r.o.motor.proximo.motivo), 'o status tinha que dizer por que espera: ' + JSON.stringify(r.o.motor));
  /* 18/11 — o ECO do navegador: a 2ª requisição da mesma abertura (o mesmo período, o plano recém-criado e em andamento)
     responde que já foi criado e não mexe em nada, nem com &refazer=1 */
  const planoAntes = fs.readFileSync(path.join(x.dir, '_backfill_plano.json'), 'utf8');
  for (const q of ['', '&refazer=1']) {
    r = await x.chamar('?k=adm&acao=criar&de=2026-02-01&ate=2026-02-10' + q);
    assert.ok(r.st === 200 && r.o.ok && r.o.eco === true && /já foi criado \(há \d+s\)/.test(r.o.msg) && r.o.resumo && r.o.resumo.de === '2026-02-01', 'a 2ª requisição do navegador (' + (q || 'sem refazer') + ') tinha que ser o eco: ' + JSON.stringify(r.o));
    assert.strictEqual(fs.readFileSync(path.join(x.dir, '_backfill_plano.json'), 'utf8'), planoAntes, 'o eco não pode mexer no plano');
  }
  /* plano PARADO do mesmo período, recém-criado: não é eco — criar de novo recria */
  { const y = montar({ podeRodarAgora: () => ({ ok: false, esperaMs: 3600000, motivo: 'galpão em operação' }) });
    await y.chamar('?k=adm&acao=criar&de=2026-04-01&ate=2026-04-10');
    await y.chamar('?k=adm&acao=parar');
    const ry = await y.chamar('?k=adm&acao=criar&de=2026-04-01&ate=2026-04-10');
    assert.ok(ry.st === 200 && ry.o.eco === undefined && /plano criado: 1 fatia/.test(ry.o.msg) && y.p.emAndamento(), 'o plano parado não é eco — tinha que recriar: ' + JSON.stringify(ry.o)); }
  /* o plano criado há mais de 60 s não é eco: volta a trava de sempre */
  { const f = path.join(x.dir, '_backfill_plano.json'); const pl0 = JSON.parse(fs.readFileSync(f, 'utf8')); pl0.criado = new Date(Date.now() - 61000).toISOString(); fs.writeFileSync(f, JSON.stringify(pl0)); }
  r = await x.chamar('?k=adm&acao=criar&de=2026-02-01&ate=2026-02-10');
  assert.ok(r.st === 409 && /refazer=1/.test(r.o.erro), 'o mesmo período depois da janela do eco tinha que ser a trava (409): ' + JSON.stringify(r.o));
  /* plano em andamento: não sobrescreve sem &refazer=1 */
  r = await x.chamar('?k=adm&acao=criar&de=2026-03-01&ate=2026-03-05');
  assert.ok(r.st === 409 && /refazer=1/.test(r.o.erro) && x.p.emAndamento(), 'plano em andamento sobrescrito por um segundo clique: ' + JSON.stringify(r.o));
  r = await x.chamar('?k=adm&acao=criar&de=2026-03-01&ate=2026-03-05&refazer=1');
  assert.ok(r.st === 200 && /1 fatia/.test(r.o.msg), 'com &refazer=1 tinha que recomeçar');
  /* parar: o plano fica parado e deixa de estar "em andamento" */
  r = await x.chamar('?k=adm&acao=parar');
  assert.ok(r.st === 200 && r.o.ok && !x.p.emAndamento(), 'parar: ' + JSON.stringify(r.o));

  /* outro backfill em curso: espera a vez (não roda por cima) */
  let ocup = true;
  x = montar({ ocupado: () => ocup });
  await x.chamar('?k=adm&acao=criar&de=2026-04-01&ate=2026-04-05');
  await espera(60);
  assert.ok(x.rodadas.length === 0 && x.agendados.length === 1, 'com outro backfill em curso o plano tinha que esperar');
  ocup = false; x.agendados[0].fn();
  for (let i = 0; i < 60 && x.rodadas.length < 1; i++) await espera(25);
  assert.strictEqual(x.rodadas.length, 1, 'liberou a vez: a fatia tinha que rodar');
  /* a trava que quebra não pode liberar o plano (na dúvida, não atropela) */
  x = montar({ ocupado: () => { throw new Error('estado ilegível'); } });
  await x.chamar('?k=adm&acao=criar&de=2026-04-01&ate=2026-04-05'); await espera(60);
  assert.strictEqual(x.rodadas.length, 0, 'trava que dá erro tinha que contar como ocupado');

  /* fatia que falha: fica com erro no resumo; retentar devolve pra fila */
  let falhar = true;
  x = montar({ rodarFatia: async () => { if (falhar) return { ok: false, desfecho: 'abortado', msg: 'Bling recusou' }; return { ok: true, desfecho: 'ok' }; } });
  await x.chamar('?k=adm&acao=criar&de=2026-05-01&ate=2026-05-05');
  for (let i = 0; i < 60; i++) { await espera(25); if ((x.p.status().com_erro || 0) > 0) break; }
  assert.ok(x.p.status().com_erro === 1, 'a fatia abortada tinha que aparecer com erro: ' + JSON.stringify(x.p.status()));
  falhar = false;
  r = await x.chamar('?k=adm&acao=retentar');
  assert.ok(r.st === 200 && /1 fatia/.test(r.o.msg), 'retentar: ' + JSON.stringify(r.o));
  for (let i = 0; i < 60; i++) { await espera(25); if (x.p.status().faltam === 0 && !x.p.status().com_erro) break; }
  assert.ok(x.p.status().faltam === 0 && !x.p.status().com_erro, 'depois de retentar o plano tinha que concluir: ' + JSON.stringify(x.p.status()));

  /* ══ 12/12 — A ORIGEM DO PLANO: quem pediu, quando não foi o dono (a empresa relendo sozinha as vendas sem a fonte) ══ */
  { const y = montar({ podeRodarAgora: () => ({ ok: false, esperaMs: 3600000, motivo: 'galpão em operação' }) });
    assert.strictEqual(y.p.status().origem, undefined, 'sem plano não há origem');
    await y.chamar('?k=adm&acao=criar&de=2026-06-01&ate=2026-06-25');
    assert.strictEqual(y.p.status().origem, null, 'o plano criado pelo dono (pela rota) não tem origem');
    const pl = y.p.criarPlano('2026-01-02', '2026-11-15', 10, 'sem_fonte');
    assert.ok(pl.origem === 'sem_fonte' && pl.fatias.length === 32, 'criarPlano tinha que levar a origem: ' + JSON.stringify([pl.origem, pl.fatias.length]));
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(y.dir, '_backfill_plano.json'), 'utf8')).origem, 'sem_fonte', 'a origem tem que ir pro DISCO (é por ela que a empresa não recria o plano a cada subida)');
    const st = y.p.status();
    assert.ok(st.origem === 'sem_fonte' && st.existe && st.de === '2026-01-02' && st.ate === '2026-11-15' && st.faltam === 32 && st.parado === false, 'o status tinha que mostrar a origem e o plano: ' + JSON.stringify(st).slice(0, 200)); }

  /* ══ 12/12 — UMA FATIA DE PLANO POR VEZ NO PROCESSO (as empresas dividem o mesmo servidor) ══ */
  { let soltar; const presa = new Promise((r) => { soltar = r; });
    const rodA = [], rodB = [];
    const A = montar({ empresa: 'amb', rodarFatia: async (f) => { rodA.push(f.de); await presa; return { ok: true, desfecho: 'ok' }; } });
    const B = montar({ empresa: 'good', prefixo: '/good-checkout-offline', rodarFatia: async (f) => { rodB.push(f.de); return { ok: true, desfecho: 'ok' }; } });
    A.p.criarPlano('2026-01-01', '2026-01-20', 10);
    for (let i = 0; i < 60 && rodA.length < 1; i++) await espera(10);
    assert.deepStrictEqual(rodA, ['2026-01-01'], 'a 1ª fatia da AMB tinha que estar rodando');
    assert.ok(vezDeOutra('good') === true && vezDeOutra('girassol') === true && vezDeOutra('amb') === false, 'com a fatia da AMB rodando, a vez é dela: as outras esperam, ela não se espera');
    /* a GOOD cria o plano dela agora: NÃO roda — o motor agenda a volta (10 min) e diz por quê */
    B.p.criarPlano('2026-02-01', '2026-02-05', 10);
    await espera(60);
    assert.ok(rodB.length === 0 && B.agendados.length === 1 && B.agendados[0].ms === 10 * 60000, 'com a fatia da AMB rodando, a da GOOD não podia começar: ' + JSON.stringify([rodB, B.agendados.map((x) => x.ms)]));
    assert.ok(/outro backfill em curso/.test((B.p.status().motor.proximo || {}).motivo || ''), 'o status da GOOD tinha que dizer por que espera: ' + JSON.stringify(B.p.status().motor));
    /* a vez presa há mais de 6 h (fatia travada) deixa de segurar */
    assert.ok(vezDeOutra('good', Date.now() + VEZ_TETO_MS - 60000) === true && vezDeOutra('good', Date.now() + VEZ_TETO_MS + 1000) === false, 'a vez presa além do teto tinha que soltar');
    /* a AMB solta: termina as duas fatias dela e a vez fica livre */
    soltar();
    for (let i = 0; i < 80 && !(A.p.status().faltam === 0 && A.p.status().motor.rodando === false); i++) await espera(15);
    assert.deepStrictEqual(rodA, ['2026-01-01', '2026-01-11'], 'a AMB tinha que seguir com as fatias dela (ela não se espera): ' + JSON.stringify(rodA));
    assert.strictEqual(vezDeOutra('good'), false, 'terminada a fatia, a vez tinha que ficar livre');
    /* na volta agendada a GOOD roda */
    B.agendados[0].fn();
    for (let i = 0; i < 60 && rodB.length < 1; i++) await espera(15);
    assert.deepStrictEqual(rodB, ['2026-02-01'], 'com a vez livre a fatia da GOOD tinha que rodar');
    for (let i = 0; i < 60 && B.p.status().motor.rodando; i++) await espera(15);
    /* a fatia que LANÇA também solta a vez (senão um erro prenderia o plano das outras) */
    const C = montar({ empresa: 'girassol', prefixo: '/girassol-backup-offline', rodarFatia: async () => { throw new Error('quebrou'); } });
    C.p.criarPlano('2026-03-01', '2026-03-05', 10);
    for (let i = 0; i < 60 && !(C.p.status().com_erro === 1); i++) await espera(15);
    assert.ok(C.p.status().com_erro === 1 && vezDeOutra('amb') === false && vezDeOutra('good') === false, 'a fatia que lançou tinha que soltar a vez: ' + JSON.stringify(C.p.status()).slice(0, 160)); }

  /* a AMB monta a peça com o que é DELA */
  const amb = fs.readFileSync(path.join(raiz, 'amb-checkout-offline', 'index.js'), 'utf8');
  const i = amb.indexOf("require('../lib/checkout/backfill-plano-empresa').criar({"); assert.ok(i > 0, 'a AMB não monta a peça do plano');
  const bloco = amb.slice(i, i + 700);
  assert.ok(/empresa: 'amb', cacheDir: CACHE_DIR/.test(bloco) && /rodarFatia: \(\{ de, ate \}\) => backfillVendas\(de, ate\)/.test(bloco), 'a AMB tem que entregar a pasta e o backfill DELA');
  /* 15/11 (rotas-cópia): o ano em memória (_backfillAno) saiu — o ano É o plano; a trava olha o período e o canário */
  assert.ok(/ocupado: \(\) => !!\(_backfill\.rodando \|\| _canario\.rodando\)/.test(bloco), 'a trava da AMB tem que olhar o período e o canário');
  assert.ok(/validarSessao, ehAdmin,/.test(bloco), 'a AMB tem que entregar a sessão de admin (o /backfill-ano aceita chave OU sessão)');
  /* 16/11 (montarCheckout, passo 7): a retomada no boot é do AGENDADOR (o bootstrap só roda com a empresa ativa) — nada agendado
     no carregamento do arquivo */
  const blocoAg = (s) => { const k = s.indexOf("require('../lib/checkout/agendador').criarAgendador({"); return k > 0 ? s.slice(k, s.indexOf('\n});', k)) : ''; };
  assert.ok(/\n  plano: _planoAmb,/.test(blocoAg(amb)) && !/retomarNoBoot\(\)/.test(amb), 'a retomada no boot da AMB tem que ser pelo agendador (só com a AMB ligada)');
  assert.ok(/plano: \(req, res, urlObj, method, p\) => _planoAmb\.rota\(req, res, urlObj, method, p\),/.test(amb) && /rota-backfill-status'\)\.criar\(\{ empresa: 'amb', plano: _planoAmb,/.test(amb), 'a AMB tem que servir a rota e mostrar o plano no /backfill-status');
  /* 11/11 (2): a Girassol e a GOOD também montam a MESMA peça — a Girassol deixou o "tocar" antigo (não esperava o galpão
     fechar, travava só no backfill de um período e não refazia sozinho); a GOOD monta o motor dela pela peça */
  const gir = fs.readFileSync(path.join(raiz, 'girassol-backup-offline', 'gbo-app.js'), 'utf8');
  const ig = gir.indexOf("require('../lib/checkout/backfill-plano-empresa').criar({"); assert.ok(ig > 0, 'a Girassol não monta a peça do plano');
  const bg = gir.slice(ig, ig + 700);
  assert.ok(/empresa: 'girassol', cacheDir: CACHE_DIR/.test(bg) && /rodarFatia: \(\{ de, ate \}\) => backfillVendas\(de, ate, 'girassol'\)/.test(bg) && /ocupado: \(\) => backfillOcupado\('girassol'\)/.test(bg), 'a Girassol tem que entregar a pasta, o backfill e a trava COMPLETA dela');
  assert.ok(!/tocarPlano|_planoRodando/.test(gir), 'sobrou o "tocar o plano" antigo na Girassol');
  assert.ok(/\n  plano: _planoGir,/.test(blocoAg(gir)) && !/retomarNoBoot\(\)/.test(gir) && /plano: \(req, res, urlObj, method, p\) => _planoGir\.rota\(req, res, urlObj, method, p\),/.test(gir) && /rota-backfill-status'\)\.criar\(\{ empresa: 'girassol', plano: _planoGir,/.test(gir), 'a Girassol tem que servir a rota pela peça, mostrar o plano no status e só retomar no boot se estiver ligada');
  const good = fs.readFileSync(path.join(raiz, 'good-checkout-offline', 'index.js'), 'utf8');
  const io = good.indexOf("require('../lib/checkout/backfill-plano-empresa').criar({"); assert.ok(io > 0, 'a GOOD não monta a peça do plano');
  assert.ok(/empresa: 'good', cacheDir: CACHE_DIR/.test(good.slice(io, io + 400)) && /const _motorPlanoGood = _planoGood\.motor;/.test(good) && !/_fatGood\.criarMotor\(/.test(good), 'a GOOD tem que montar o motor dela PELA peça (sem criar outro por fora)');
  assert.ok(/plano: \(req, res, urlObj, method, p\) => _planoGood\.rota\(req, res, urlObj, method, p\),/.test(good), 'a GOOD tem que servir o /backfill-plano pela peça');
  assert.ok(/\n  plano: _planoGood,/.test(blocoAg(good)), 'a GOOD tem que entregar o plano ao agendador (retomada no boot e preparação sozinha)');
  console.log('ok — plano de backfill em fatias por empresa: cria, roda uma fatia por vez como fundo, espera o galpão e a vez, não sobrescreve plano em andamento, para e retenta; a origem do plano fica no disco e no status; uma fatia por vez no processo (a vez é solta no fim e não fica presa); as três montam a mesma peça');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.message); process.exit(1); });
