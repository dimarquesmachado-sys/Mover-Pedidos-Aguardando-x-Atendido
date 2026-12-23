'use strict';
/* 22/12 (Codex A085) — A VARREDURA DO ML FULL E O IMPORTADOR DE PEDIDOS PASSAM PELO PORTEIRO DA CONTA.
   Antes as consultas saíam direto (pausa local de 350 ms, até 200 por trecho), sem contar no porteiro e sem avisar o 429 — e
   a retomada depois de um deploy podia cair no expediente. Aqui, com o código de produção (ml-full.js, lib/importar-pedido-ml,
   lib/fiscal/porteiro-fiscal) e o porteiro de verdade (bling-ritmo), só o Bling é simulado (o `fetch`):
     A. conta em pausa pro FUNDO: nenhuma consulta sai, a nota fica "não conferida" (adiada) e não gasta o teto nem a vez;
        a segunda empresa, livre, consulta normal;
     B. o 429 do Bling chega ao porteiro (pausa o fundo DAQUELA conta) e o sucesso também (o consumo aparece no serviço);
     C. a pausa do fundo NÃO segura a operação; sem informar a empresa (chamada antiga) nada muda;
     D. a retomada depois de um deploy espera o fim do expediente (seg–sex, 7h–18h de São Paulo);
     E. o importador de pedidos pede a vez e avisa o 429.
   Marcador estável [ML-FULL-PORTEIRO]. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const M = '[ML-FULL-PORTEIRO] ';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlfull-porteiro-'));
process.env.ML_FULL_DIR = dir;
delete process.env.ML_FULL_EXPEDIENTE;
process.env.BLING_RITMO_DIR = path.join(dir, 'ritmo');
fs.mkdirSync(process.env.BLING_RITMO_DIR, { recursive: true });
const relogio = require('./_porteiro-relogio-de-teste');   /* o porteiro de verdade, com o relógio dele andando sozinho (o fundo é 1 a cada 2 s) */
const R = relogio.porteiro;
const I = require('../ml-full')._interno;
const vigia = setTimeout(() => { console.error('✗ o teste não terminou em 60 s'); process.exit(1); }, 60000);

relogio.ajustar(Date.UTC(2026, 11, 22, 23, 0, 0));
const chave = (i) => '3526091234567800019055002' + String(100000000 + i) + '1' + String(100000000 + i);
const xml = (i) => '<nfeProc><NFe><infNFe Id="NFe' + chave(i) + '"><ide><tpNF>1</tpNF></ide></infNFe></NFe></nfeProc>';
const servico = (conta, nome) => (R.estado(conta).por_servico || {})[nome] || { permitidas: 0, negadas: 0, avisos_429: 0 };

(async () => {
  const espera = global.setTimeout;
  global.setTimeout = (cb, ms, ...a) => espera(cb, ms === 350 ? 0 : ms, ...a);
  try {
    let idas = [];
    let status = 200;
    I._trocarFetchParaTeste(async (url) => { idas.push(url); return { status, headers: { get: (h) => (h === 'retry-after' ? '30' : null) }, text: async () => JSON.stringify({ data: [] }) }; });
    const tokens = {}; for (const e of ['girassol', 'good']) tokens[e] = () => ({ garantirToken: async () => 'tok' });
    I._trocarBlingTokensParaTeste(tokens);

    /* B — conta livre: a consulta sai, pede a vez como FUNDO e o sucesso aparece no serviço */
    let b = await I.blingTemChave('tok', chave(1), 10, 'saida', 'good');
    assert.ok(b.verificada && b.esta_no_bling === false && b.chamadas === 2 && idas.length === 2, M + 'B: conta livre — as duas listas saem: ' + JSON.stringify(b));
    assert.strictEqual(servico('good', 'ml-full.varredura').permitidas, 2, M + 'B: as 2 consultas contam no porteiro, no serviço ml-full.varredura');
    assert.strictEqual(R.estado('good').pausa_fundo_s, 0);

    /* A — a Girassol em pausa pro FUNDO (um 429 de fundo qualquer): nenhuma consulta sai */
    R.aviso429('girassol', '120', 'fundo', 'outra-rotina');
    assert.ok(R.estado('girassol').pausa_fundo_s > 60, M + 'preparo: a Girassol está em pausa pro fundo');
    idas = [];
    b = await I.blingTemChave('tok', chave(2), 10, 'saida', 'girassol');
    assert.ok(b.verificada === false && b.adiada_porteiro === true && b.chamadas === 0, M + 'A: em pausa, a consulta é ADIADA (veio ' + JSON.stringify(b) + ')');
    assert.strictEqual(idas.length, 0, M + 'A: em pausa NENHUMA chamada vai ao Bling (foram ' + idas.length + ')');
    /* a revisão dos salvos: nada sai, ninguém gasta teto nem perde a vez no rodízio */
    fs.mkdirSync(path.join(dir, 'saida'), { recursive: true });
    for (let i = 10; i < 15; i++) fs.writeFileSync(path.join(dir, 'saida', 'girassol-' + i + '-' + chave(i) + '.xml'), xml(i));
    fs.writeFileSync(path.join(dir, 'saida', 'good-20-' + chave(20) + '.xml'), xml(20));
    const rg = await I.reconciliarSalvas('girassol', 60);
    assert.ok(rg.consultas === 0 && rg.nao_conferidas === 5 && rg.arquivadas === 0 && idas.length === 0, M + 'A: a revisão em pausa não consulta e marca as 5 como não conferidas: ' + JSON.stringify(rg));
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(I._arqRodizio('girassol'), 'utf8')), {}, M + 'A: nota adiada não perde a vez no rodízio');
    /* a segunda empresa, livre, segue normal */
    const rd = await I.reconciliarSalvas('good', 60);
    assert.ok(rd.consultas === 2 && rd.nao_conferidas === 0 && idas.length === 2, M + 'A: a GOOD, livre, confere a nota dela: ' + JSON.stringify(rd));

    /* C — a pausa do fundo não segura a OPERAÇÃO; chamada sem a empresa não passa pelo porteiro (como antes) */
    assert.strictEqual(R.permissao('girassol', 'operacao', 'teste').ok, true, M + 'C: a operação da Girassol continua com a vez');
    idas = [];
    b = await I.blingTemChave('tok', chave(3), 10, 'saida');
    assert.ok(b.verificada && idas.length === 2, M + 'C: sem a empresa, a consulta sai direto (compatível com quem ainda chama assim)');

    /* B — o 429 do Bling na varredura chega ao porteiro: pausa o fundo DAQUELA conta, e só dela */
    I._fundoNegadoAte.clear();
    const antes429 = servico('good', 'ml-full.varredura').avisos_429 || 0;
    status = 429; idas = [];
    b = await I.blingTemChave('tok', chave(4), 10, 'saida', 'good');
    assert.ok(b.verificada === false && idas.length === 1, M + 'B: 429 — a consulta para na 1ª lista');
    assert.strictEqual((servico('good', 'ml-full.varredura').avisos_429 || 0) - antes429, 1, M + 'B: o 429 foi avisado ao porteiro, no serviço da varredura');
    assert.ok(R.estado('good').pausa_fundo_s > 0 && R.estado('good').pausa_s === 0, M + 'B: o 429 de fundo pausa só o FUNDO da GOOD (a operação dela segue)');
    status = 200; idas = [];
    b = await I.blingTemChave('tok', chave(5), 10, 'saida', 'good');
    assert.ok(b.adiada_porteiro === true && idas.length === 0, M + 'B: depois do 429 a varredura da GOOD espera a pausa');

    /* D — o expediente: seg–sex, 7h–18h de São Paulo (UTC-3) */
    const sp = (dia, h, m) => Date.UTC(2026, 11, dia, h + 3, m || 0, 0);   /* 22/12/2026 é terça */
    assert.strictEqual(I._proximaVezDoFundo(sp(22, 10)), sp(22, 18), M + 'D: terça 10h → espera as 18h');
    assert.strictEqual(I._proximaVezDoFundo(sp(22, 17, 59)), sp(22, 18), M + 'D: terça 17h59 → 18h');
    assert.strictEqual(I._proximaVezDoFundo(sp(22, 7)), sp(22, 18), M + 'D: terça 7h em ponto já é expediente');
    for (const [dia, h, m, nome] of [[22, 18, 0, 'terça 18h'], [22, 6, 59, 'terça 6h59'], [22, 3, 0, 'terça 3h (a hora da vigia)'], [26, 10, 0, 'sábado 10h'], [27, 15, 0, 'domingo 15h']]) {
      assert.strictEqual(I._proximaVezDoFundo(sp(dia, h, m)), sp(dia, h, m), M + 'D: ' + nome + ' → agora');
    }
    /* a retomada de uma série interrompida por deploy, em pleno expediente: fica agendada pras 18h e NÃO começa */
    I._trocarManagersMLParaTeste({ good: () => ({ garantirToken: async () => 'ml' }), girassol: () => ({ garantirToken: async () => 'ml' }) });
    I._salvarSerie('good', { rodando: true, origem: 'vigia', comecou: '2026-12-22T06:00:00.000Z', janela: { de: '20261213', ate: '20261219' }, passo: 2, teto: 200, respiro_s: 0, passada: 1,
      resultados: [{ de: '20261213', ate: '20261214', ok: true, ja_no_bling: 1, pendentes_novas: 0, nao_conferidas: 0 }] });
    let varreu = 0;
    I._serieDeps.varrerLote = async () => { varreu++; return { ok: true, ja_no_bling: 0, pendentes_novas: 0, nao_conferidas: 0, novas: [] }; };
    I._serieDeps.reconciliarSalvas = async () => ({ salvas: 0 });
    const agoraReal = Date.now;
    const timers = [];
    global.setTimeout = (cb, ms, ...a) => { timers.push(ms); return { unref() {} }; };
    let feitas;
    try { Date.now = () => sp(22, 10, 30); feitas = I.retomarSeriesInterrompidas(); } finally { Date.now = agoraReal; global.setTimeout = (cb, ms, ...a) => espera(cb, ms === 350 ? 0 : ms, ...a); }
    const f = feitas.find((x) => x.empresa === 'good');
    assert.ok(f, M + 'D: a série interrompida da GOOD tinha que ser vista: ' + JSON.stringify(feitas));
    assert.strictEqual(f.agendada_para, new Date(sp(22, 18)).toISOString(), M + 'D: retomada às 10h30 de terça fica pras 18h (veio ' + f.agendada_para + ')');
    assert.ok(!(I._serie.good && I._serie.good.rodando) && varreu === 0 && timers.length === 1 && timers[0] <= 60 * 60000, M + 'D: a série NÃO começa no expediente (um timer em fatias de até 1 h; veio ' + JSON.stringify(timers) + ')');
    /* Codex #1489: reinício ANTES do expediente (terça 6h55) com o backoff vencendo DENTRO dele (7h10) — não lança às 7h10: 18h */
    I._salvarSerie('good', Object.assign(JSON.parse(fs.readFileSync(I._arqSerie('good'), 'utf8')), { rodando: true, proxima_passada_em: new Date(sp(22, 7, 10)).toISOString() }));
    global.setTimeout = (cb, ms, ...a) => { timers.push(ms); return { unref() {} }; };
    try { Date.now = () => sp(22, 6, 55); feitas = I.retomarSeriesInterrompidas(); } finally { Date.now = agoraReal; global.setTimeout = (cb, ms, ...a) => espera(cb, ms === 350 ? 0 : ms, ...a); }
    assert.strictEqual(feitas.find((x) => x.empresa === 'good').agendada_para, new Date(sp(22, 18)).toISOString(), M + 'D: backoff que vence às 7h10 de terça não lança no expediente — fica pras 18h');
    /* e o backoff que vence FORA do expediente vale como está (terça 19h30) */
    I._salvarSerie('good', Object.assign(JSON.parse(fs.readFileSync(I._arqSerie('good'), 'utf8')), { rodando: true, proxima_passada_em: new Date(sp(22, 19, 30)).toISOString() }));
    global.setTimeout = (cb, ms, ...a) => { timers.push(ms); return { unref() {} }; };
    try { Date.now = () => sp(22, 10, 0); feitas = I.retomarSeriesInterrompidas(); } finally { Date.now = agoraReal; global.setTimeout = (cb, ms, ...a) => espera(cb, ms === 350 ? 0 : ms, ...a); }
    assert.strictEqual(feitas.find((x) => x.empresa === 'good').agendada_para, new Date(sp(22, 19, 30)).toISOString(), M + 'D: backoff que vence às 19h30 vale (é depois das 18h)');
    assert.ok(varreu === 0 && !(I._serie.good && I._serie.good.rodando), M + 'D: nada começou no expediente');
    I._salvarSerie('good', Object.assign(JSON.parse(fs.readFileSync(I._arqSerie('good'), 'utf8')), { rodando: true, proxima_passada_em: null }));
    /* desligar a espera é explícito (ML_FULL_EXPEDIENTE=off) */
    process.env.ML_FULL_EXPEDIENTE = 'off';
    assert.strictEqual(I._proximaVezDoFundo(sp(22, 10)), sp(22, 10), M + 'D: com ML_FULL_EXPEDIENTE=off não há espera');
    delete process.env.ML_FULL_EXPEDIENTE;
    /* a série automática que JÁ está rodando não começa pedaço no expediente: espera as 18h, com o prazo no checkpoint */
    {
      let dormiu = null; const sleepReal = I._serieDeps.sleep;
      I._serieDeps.sleep = async (ms) => { if (ms > 3600000) { dormiu = ms; Date.now = () => sp(22, 18, 0); } };
      try {
        Date.now = () => sp(22, 9, 0);
        const rs = I.iniciarSerie('girassol', '20261213', '20261214', { passo: 2, teto: 10, respiroS: 0, origem: 'vigia' });
        assert.ok(rs.ok, M + 'D: a série da vigia às 9h tinha que ser aceita: ' + JSON.stringify(rs).slice(0, 200));
        for (let k = 0; k < 200 && I._serie.girassol && I._serie.girassol.rodando; k++) await new Promise((ok) => espera(ok, 5));
        assert.strictEqual(dormiu, 9 * 3600000, M + 'D: às 9h a série da vigia espera 9 h (até as 18h) antes do pedaço (dormiu ' + dormiu + ')');
        assert.strictEqual(varreu, 1, M + 'D: e só então varre o pedaço');
      } finally { Date.now = agoraReal; I._serieDeps.sleep = sleepReal; }
      /* Codex #1489: a tentativa das 6h59 que dá erro passageiro NÃO volta às 7h01 — espera as 18h; e a revisão dos salvos,
         no fim da série da vigia, também não roda no expediente */
      {
        let agora = sp(22, 6, 59); const horas = []; let revisou = null;
        const vl = I._serieDeps.varrerLote, rs0 = I._serieDeps.reconciliarSalvas;
        I._serieDeps.varrerLote = async () => { horas.push(agora); return horas.length === 1 ? { ok: false, resultado: 'transitorio_tente_de_novo' } : { ok: true, ja_no_bling: 0, pendentes_novas: 0, nao_conferidas: 0, novas: [] }; };
        I._serieDeps.reconciliarSalvas = async () => { revisou = agora; return { salvas: 0 }; };
        I._serieDeps.sleep = async (ms) => { agora += ms; };
        try {
          Date.now = () => agora;
          I.iniciarSerie('girassol', '20261213', '20261214', { passo: 2, teto: 10, respiroS: 0, origem: 'vigia' });
          for (let k = 0; k < 200 && I._serie.girassol && I._serie.girassol.rodando; k++) await new Promise((ok) => espera(ok, 5));
          assert.deepStrictEqual(horas, [sp(22, 6, 59), sp(22, 18)], M + 'D: a 2ª tentativa (depois do erro passageiro das 6h59) só às 18h — veio ' + horas.map((h) => new Date(h).toISOString()).join(', '));
          /* a série termina às 6h59 de quarta: a revisão dos salvos ainda cabe; terminando às 7h, espera */
          agora = sp(23, 6, 59); revisou = null;
          I._serieDeps.varrerLote = async () => { agora = sp(23, 7, 5); return { ok: true, ja_no_bling: 0, pendentes_novas: 0, nao_conferidas: 0, novas: [] }; };
          I.iniciarSerie('girassol', '20261213', '20261214', { passo: 2, teto: 10, respiroS: 0, origem: 'vigia' });
          for (let k = 0; k < 200 && I._serie.girassol && I._serie.girassol.rodando; k++) await new Promise((ok) => espera(ok, 5));
          assert.strictEqual(revisou, sp(23, 18), M + 'D: a série que termina às 7h05 deixa a revisão dos salvos pras 18h (rodou ' + (revisou && new Date(revisou).toISOString()) + ')');
        } finally { Date.now = agoraReal; I._serieDeps.sleep = sleepReal; I._serieDeps.varrerLote = vl; I._serieDeps.reconciliarSalvas = rs0; }
      }
      /* a série que o DONO manda rodar à mão não espera */
      dormiu = null; varreu = 0;
      I._serieDeps.sleep = async (ms) => { if (ms > 3600000) dormiu = ms; };
      try {
        Date.now = () => sp(22, 9, 0);
        I.iniciarSerie('girassol', '20261213', '20261214', { passo: 2, teto: 10, respiroS: 0 });
        for (let k = 0; k < 200 && I._serie.girassol && I._serie.girassol.rodando; k++) await new Promise((ok) => espera(ok, 5));
        assert.ok(dormiu === null && varreu === 1, M + 'D: a série manual do dono roda na hora (dormiu ' + dormiu + ', varreu ' + varreu + ')');
      } finally { Date.now = agoraReal; I._serieDeps.sleep = sleepReal; }
      varreu = 0;
    }
    /* fora do expediente, retoma na hora */
    try { Date.now = () => sp(22, 19, 0); feitas = I.retomarSeriesInterrompidas(); } finally { Date.now = agoraReal; }
    assert.strictEqual(feitas.find((x) => x.empresa === 'good').agendada_para, null, M + 'D: às 19h a retomada começa na hora');
    assert.ok(I._serie.good, M + 'D: às 19h a série foi lançada');
    if (I._serie.good) I._serie.good.parar = true;

    /* E — o importador de pedidos: cada chamada ao Bling pede a vez (serviço próprio) e o 429 é avisado */
    process.env.AMB_ME_LOJA_IDS = '204400000';
    let stImp = 200; const idasImp = [];
    const fakeFetch = async (url, op) => {
      if (/mercadolibre/.test(url)) return { status: 404, json: async () => ({}) };
      idasImp.push(((op && op.method) || 'GET') + ' ' + url.replace(/^https:\/\/[^/]+/, ''));
      return { status: stImp, headers: { get: (h) => (h === 'retry-after' ? '5' : null) }, json: async () => ({ data: [] }) };
    };
    const imp = require('../lib/importar-pedido-ml').criarImportadorMl({ rotulo: 'AMB', fetch: fakeFetch, envMeLojaIds: 'AMB_ME_LOJA_IDS',
      tokenManager: { garantirToken: async () => 'tok' }, mlTokenManager: { garantirTokenML: async () => 'ml' }, nfBlingApi: { intermediador: () => ({ cnpj: '1', nome: 'X' }) } });
    /* a 1ª coisa que o importador faz é ler /produtos no Bling da empresa; o ML de mentira não tem a venda, então para ali */
    const rodar = async () => { try { await imp.testarImportarPedido(2000012345, false); } catch (e) { /* sem a venda no ML: esperado */ } };
    await rodar();
    const sImp = servico(R.contaCanonica('amb'), 'amb.importar-pedido');
    assert.ok(idasImp.length >= 1 && sImp.permitidas === idasImp.length, M + 'E: cada chamada do importador ao Bling pediu a vez na conta da AMB (' + idasImp.length + ' chamadas, ' + JSON.stringify(sImp) + ')');
    stImp = 429;
    await rodar();
    assert.ok((servico(R.contaCanonica('amb'), 'amb.importar-pedido').avisos_429 || 0) >= 1, M + 'E: o 429 do importador foi avisado ao porteiro');
    assert.strictEqual(servico('girassol', 'amb.importar-pedido').permitidas, 0, M + 'E: na conta DELA, não na de outra empresa');
  } finally { global.setTimeout = espera; }
  clearTimeout(vigia);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — [ML-FULL-PORTEIRO] a varredura do ML Full pede a vez como fundo (pausa adia, 429 avisa, outra empresa segue), a retomada espera o fim do expediente e o importador de pedidos passa pelo porteiro');
  process.exit(0);
})().catch((e) => { console.error('✗', e && e.stack || e); process.exit(1); });
