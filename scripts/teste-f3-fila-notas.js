'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 15/12/2026 — A FILA DO F3 NÃO PERDE NEM REPETE NOTA (parecer do Codex de 13/12, A072–A076 — o N1 da fila).

   A072: a lista do Bling vem por "autorizada", mas a nota pode ter sido cancelada antes do detalhe — o F3 mandava assim
         mesmo; e o reenvio manual tomava "tem XML" como autorização (o Bling gera XML até em nota pendente/rejeitada).
   A073: o lote cortava as 60 mais novas ANTES de ler a loja: notas de outro canal (ou paradas) ocupavam o lote a cada 10
         min e a 61ª nunca era lida.
   A074: qualquer erro lendo as filas duráveis (vendas adiadas do F2, notas em espera do F3) virava "lista vazia" — e a
         gravação seguinte apagava as pendências de antes, dizendo que gravou.
   A075: detalhe incompleto (situação sem id no F2; HTTP 200 sem a nota no F3) tirava da fila o pedido/a nota que já
         tinha saído da janela.
   A076: listagem, detalhe e XML podiam esperar pra sempre — a trava pulava as rodadas seguintes até o deploy; e o POST
         sem resposta não podia virar reenvio cego.

   O QUE SE PROVA (as peças de PRODUÇÃO — lib/fiscal/nfe-ml-fluxo, f2-adiados, f3-aguardando-ml, fluxos-pedidos, ml-api,
   bling-api e criar-modulo — com Bling e ML simulados): */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f3fila-'));
process.env.CACHE_DIR = dir;
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} });

/* o node-fetch simulado (ml-api e bling-api): cada teste troca `rede` */
let rede = async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => '' });
const vistos = [];
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (u, o) => { vistos.push({ u, o: o || {} }); return rede(u, o || {}); } };

const q2 = require('../lib/fiscal/f2-adiados');
const q3 = require('../lib/fiscal/f3-aguardando-ml');
const { criarFluxoNFeML } = require('../lib/fiscal/nfe-ml-fluxo');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function montar(est) {
  const processados = new Set(), enviadas = [], nativas = [], lidas = [];
  const f3 = criarFluxoNFeML({ rotulo: 'FILA', dirTravadas: dir, envMaxNfeMl: 'T_MAX_F', envNfJanelaDias: 'T_JAN_F', envF3MaxChecagens: 'T_CHK_F',
    pecas: {
      tokenManager: { garantirToken: async () => 'tb', renovarToken: async () => 'tb' },
      mlTokenManager: { garantirTokenML: async () => 'tml' },
      blingApi: { ME_LOJA_IDS: [7], mensagemCanalFaltando: () => 'x',
        enviarNFeParaLojaVirtual: async (tk, id) => { nativas.push(String(id)); return {}; },
        getNFesAutorizadas: async () => est.janela.map((id) => ({ id })),
        getNFeDetalhe: async (tk, id) => { lidas.push(Number(id)); if (est.detalhe) return est.detalhe(id); const n = est.notas[String(id)]; return n ? JSON.parse(JSON.stringify(n)) : null; },
        jaProcessado: (f, id) => processados.has(String(id)), marcarProcessado: (f, id) => processados.add(String(id)) },
      mlApi: est.mlApi || { enviarNFeParaML: async (tk, pedido, nf) => { if (est.envio) return est.envio(pedido, nf); enviadas.push(String(nf.id)); } } } });
  return { f3, processados, enviadas, nativas, lidas };
}
const nota = (id, extra) => Object.assign({ id, numero: 'N' + id, numeroPedidoLoja: 'P' + id, xml: 'http://x/' + id, loja: { id: 7 }, situacao: 5 }, extra);
const sujar = () => { vistos.length = 0; };

(async () => {
  /* ═══ A072 — a situação do DETALHE decide, na janela e no reenvio manual ═══ */
  {
    const est = { janela: [11, 12, 13, 14], notas: { 11: nota(11, { situacao: 2 }), 12: nota(12, { situacao: 1 }), 13: nota(13, { situacao: null }), 14: nota(14) } };
    const m = montar(est);
    await m.f3.rotinaNFeML();
    assert.deepStrictEqual(m.enviadas, ['14'], 'A072: só a autorizada no detalhe vai pro ML (a cancelada, a pendente e a sem situação não): ' + m.enviadas);
    assert.ok(m.processados.has('11') && !m.processados.has('12') && !m.processados.has('13'), 'A072: a cancelada sai do dia; a pendente e a sem situação esperam (podem mudar)');
    for (const [id, sit] of [[21, 2], [22, 1], [23, null], [24, 9], [25, 4]]) {
      est.notas[id] = nota(id, { situacao: sit });
      let erro = null; await m.f3.enviarNFeUnica(id).catch((e) => { erro = e.message; });
      assert.ok(erro && /não vai pro ML/.test(erro), 'A072: o reenvio manual da nota de situação ' + sit + ' não pode ir (nem pelo nativo): ' + erro);
    }
    assert.deepStrictEqual(m.nativas, [], 'A072: nenhuma não autorizada chegou ao envio nativo do Bling');
    est.notas[26] = nota(26, { situacao: '5' });
    const r = await m.f3.enviarNFeUnica(26);
    assert.ok(r.ok && m.nativas.includes('26'), 'A072: a autorizada segue indo pelo envio nativo');
    est.notas[27] = nota(27, { numeroPedidoLoja: null });
    assert.ok((await m.f3.enviarNFeUnica(27)).ok, 'o manual sem o pedido do ML segue indo pelo nativo (o Bling tem o vínculo)');
    assert.strictEqual(m.f3.motivoParaNaoEntregar(nota(1, { xml: '' }), true).motivo, 'nota sem XML');
    assert.strictEqual(m.f3.motivoParaNaoEntregar(nota(1, { numeroPedidoLoja: '' }), true).motivo, 'nota sem o número do pedido do ML');
    assert.strictEqual(m.f3.motivoParaNaoEntregar(nota(1), true), null);
    /* Codex #1348: 6 (DANFE emitido) e 7 (registrada) também são autorizadas — a régua do conserto da NF; e a situação
       pode vir como { valor } */
    for (const [id, sit] of [[28, 6], [29, 7], [30, { valor: 5 }]]) {
      est.notas[id] = nota(id, { situacao: sit });
      assert.ok((await m.f3.enviarNFeUnica(id)).ok, 'Codex #1348: a nota de situação ' + JSON.stringify(sit) + ' é autorizada e vai pelo manual');
    }
  }
  /* Codex #1348: a reserva das antigas cabe DENTRO do teto (0 = nada; 1 = só a mais nova) */
  for (const [teto, espera] of [['0', []], ['1', ['205']], ['3', ['205', '204', '201']]]) {
    process.env.T_MAX_F = teto;
    const est = { janela: [201, 202, 203, 204, 205], notas: {} };
    for (let i = 201; i <= 205; i++) est.notas[i] = nota(i);
    const m = montar(est);
    await m.f3.rotinaNFeML();
    assert.deepStrictEqual(m.enviadas, espera, 'Codex #1348: com o teto ' + teto + ' o lote é ' + espera + ' (deu ' + m.enviadas + ')');
  }
  delete process.env.T_MAX_F;
  /* Codex #1348: a trava liberada ENQUANTO o detalhe era lido (a rodada passou de 30 min) — a rodada velha não manda; só a
     nova. Na janela e na lista de espera. */
  for (const naEspera of [false, true]) {
    let soltar = null, n = 0;
    const id = naEspera ? 302 : 301;
    const est = { janela: naEspera ? [] : [id], notas: { [id]: nota(id) } };
    if (naEspera) q3.registrar('fila', id, { pedido_ml: 'P' + id, proxima: 0 });
    est.detalhe = () => { n++; if (n === 1) return new Promise((r) => { soltar = r; }); return nota(id); };
    const m = montar(est);
    const velha = m.f3.rotinaNFeML();
    await espera(5);
    const agoraReal = Date.now; Date.now = () => agoraReal() + 31 * 60000;   /* 31 min depois: a trava solta */
    try { await m.f3.rotinaNFeML(); } finally { Date.now = agoraReal; }
    soltar(nota(id)); await velha;
    assert.deepStrictEqual(m.enviadas, [String(id)], 'Codex #1348: ' + (naEspera ? 'lista de espera' : 'janela') + ' — a nota foi mandada pela rodada velha também: ' + m.enviadas);
  }
  /* Codex #1348 (2ª): a rodada superada DENTRO do envio (o XML demorou) — com o cliente do ML de PRODUÇÃO: a conferência é
     logo antes do POST, então só a rodada nova posta. E o mesmo quando o prazo da nota estoura com o XML ainda baixando. */
  {
    delete require.cache[require.resolve('../lib/fiscal/ml-api')];
    const mlReal = require('../lib/fiscal/ml-api').criarMlApi({ rotulo: 'T' });
    for (const [caso, naEspera] of [['trava', false], ['trava', true], ['prazo', false]]) {
      let posts = 0, xmls = 0, soltarXml = null;
      rede = async (u, o) => {
        if (o.method === 'POST') { posts++; return { ok: true, status: 200, json: async () => ({}) }; }
        if (/\/xml\//.test(u)) { xmls++; if (xmls === 1) await new Promise((r) => { soltarXml = r; }); return { ok: true, status: 200, text: async () => '<xml/>' }; }
        return { ok: true, status: 200, json: async () => ({ shipping: { id: 9 }, status: 'ready_to_ship', substatus: 'invoice_pending' }) };
      };
      const id = 400 + (naEspera ? 1 : 0) + (caso === 'prazo' ? 2 : 0);
      if (naEspera) q3.registrar('fila', id, { pedido_ml: 'P' + id, proxima: 0 });
      const m = montar({ janela: naEspera ? [] : [id], notas: { [id]: nota(id, { xml: 'http://x/xml/' + id }) }, mlApi: mlReal });
      if (caso === 'prazo') process.env.F3_PRAZO_NF_MS = '40';
      const velha = m.f3.rotinaNFeML();
      while (!soltarXml) await espera(2);
      if (caso === 'trava') {
        const agoraReal = Date.now; Date.now = () => agoraReal() + 31 * 60000;
        try { await m.f3.rotinaNFeML(); } finally { Date.now = agoraReal; }
        assert.strictEqual(posts, 1, caso + ': a rodada nova manda');
      } else await velha;   /* o prazo da nota estoura com o XML pendurado */
      soltarXml(); await velha; await espera(5);
      assert.strictEqual(posts, caso === 'trava' ? 1 : 0, 'Codex #1348: ' + caso + (naEspera ? ' (lista de espera)' : ' (janela)') + ' — a chamada abandonada ainda postou a nota: ' + posts + ' POST(s)');
      delete process.env.F3_PRAZO_NF_MS;
    }
    /* Codex #1348 (3ª): o REENVIO MANUAL cujo push direto fica sem resposta deixa a nota em dúvida — a rodada automática
       seguinte não posta de novo */
    { let posts = 0;
      rede = async (u, o) => {
        if (o.method === 'POST') { posts++; throw Object.assign(new Error('network timeout'), { type: 'request-timeout' }); }
        if (/\/xml\//.test(u)) return { ok: true, status: 200, text: async () => '<xml/>' };
        return { ok: true, status: 200, json: async () => ({ shipping: { id: 9 }, status: 'ready_to_ship', substatus: 'invoice_pending' }) };
      };
      /* o Bling de mentira faz o envio nativo falhar, pra o manual cair no push direto (com o cliente do ML de produção) */
      const processados = new Set();
      const f3 = require('../lib/fiscal/nfe-ml-fluxo').criarFluxoNFeML({ rotulo: 'FILA', dirTravadas: dir, envMaxNfeMl: 'T_MAX_F', envNfJanelaDias: 'T_JAN_F', envF3MaxChecagens: 'T_CHK_F',
        pecas: { tokenManager: { garantirToken: async () => 'tb', renovarToken: async () => 'tb' }, mlTokenManager: { garantirTokenML: async () => 'tml' },
          blingApi: { ME_LOJA_IDS: [7], mensagemCanalFaltando: () => 'x', enviarNFeParaLojaVirtual: async () => { throw new Error('Bling enviar-loja-virtual HTTP 500'); },
            getNFesAutorizadas: async () => [{ id: 601 }], getNFeDetalhe: async () => nota(601, { xml: 'http://x/xml/601' }),
            jaProcessado: (f, id) => processados.has(String(id)), marcarProcessado: (f, id) => processados.add(String(id)) },
          mlApi: mlReal } });
      let er = null; await f3.enviarNFeUnica(601).catch((e) => { er = e; });
      assert.ok(er && er.ambiguo && posts === 1, 'o reenvio manual sem resposta do ML sai ambíguo: ' + (er && er.message));
      await f3.rotinaNFeML();
      assert.strictEqual(posts, 1, 'Codex #1348: a rodada automática postou de novo a nota que o manual deixou em dúvida');
      assert.ok(f3.estadoNFeML().esperando_a_vez.some((x) => x.nfe === '601' && /reenvio manual/.test(x.motivo)), 'o estado mostra a dúvida do manual'); }
    /* o prazo da nota A estoura e a rodada SEGUE viva (lendo a nota B) quando o XML de A chega: A não posta */
    { let posts = 0, xmls = 0, soltarXml = null, soltarB = null;
      rede = async (u, o) => {
        if (o.method === 'POST') { posts++; return { ok: true, status: 200, json: async () => ({}) }; }
        if (/\/xml\//.test(u)) { xmls++; if (xmls === 1) await new Promise((r) => { soltarXml = r; }); return { ok: true, status: 200, text: async () => '<xml/>' }; }
        return { ok: true, status: 200, json: async () => ({ shipping: { id: 9 }, status: 'ready_to_ship', substatus: 'invoice_pending' }) };
      };
      const est = { janela: [501, 500], mlApi: mlReal };
      est.detalhe = (id) => (String(id) === '500' ? new Promise((r) => { soltarB = () => r(nota(500, { situacao: 1 })); }) : nota(501, { xml: 'http://x/xml/501' }));
      const m = montar(est);
      process.env.F3_PRAZO_NF_MS = '40';
      const rod = m.f3.rotinaNFeML();
      while (!soltarB) await espera(2);   /* A estourou o prazo; a rodada está lendo B */
      soltarXml(); await espera(10);
      assert.strictEqual(posts, 0, 'Codex #1348: a nota A, abandonada pelo prazo, postou com a rodada ainda viva');
      soltarB(); await rod; delete process.env.F3_PRAZO_NF_MS; }
  }

  /* ═══ A073 — a 61ª é lida; o de outro canal sai do dia; o improdutivo espera a vez ═══ */
  {
    const est = { janela: Array.from({ length: 61 }, (_, i) => i + 1), notas: {} };
    for (let i = 1; i <= 61; i++) est.notas[i] = nota(i, { loja: { id: i === 1 ? 7 : 8 } });
    const m = montar(est);
    await m.f3.rotinaNFeML();
    assert.deepStrictEqual(m.enviadas, ['1'], 'A073: a 61ª (a mais antiga, a única do ML) tem que ir já na 1ª rodada (a vez das antigas)');
    assert.strictEqual(m.lidas.length, 60, 'o teto do lote segue 60');
    m.lidas.length = 0; await m.f3.rotinaNFeML();
    assert.strictEqual(m.lidas.length, 1, 'A073: as de outro canal (provado pelo detalhe) saem do dia — a 2ª rodada lê só a que sobrou: ' + m.lidas.length);
    /* as paradas (pendentes no detalhe): esperam a vez em vez de voltar a cada rodada */
    const est2 = { janela: Array.from({ length: 61 }, (_, i) => i + 101), notas: {} };
    for (let i = 101; i <= 161; i++) est2.notas[i] = nota(i, { situacao: i === 101 ? 5 : 1 });
    const m2 = montar(est2);
    await m2.f3.rotinaNFeML();
    m2.lidas.length = 0; await m2.f3.rotinaNFeML();
    assert.deepStrictEqual(m2.lidas, [111], 'A073: a 2ª rodada não relê as 59 paradas (esperam a vez); lê só a que faltava: ' + m2.lidas);
    const e = m2.f3.estadoNFeML();
    assert.ok(e.esperando_total === 60 && /não autorizada/.test(e.esperando_a_vez[0].motivo), 'o estado mostra quem espera a vez e por quê: ' + JSON.stringify(e).slice(0, 200));
  }

  /* ═══ A074 — leitura que falha não apaga a fila ═══ */
  for (const [q, nome] of [[q2, 'f2'], [q3, 'f3']]) {
    assert.ok(q.registrar('eio-' + nome, 1, { a: 1 }), nome + ': a primeira gravação (arquivo que não existe) vale');
    const ler = fs.readFileSync;
    try {
      fs.readFileSync = function (p, ...a) { if (p === q.arquivo('eio-' + nome)) throw Object.assign(new Error('EIO'), { code: 'EIO' }); return ler(p, ...a); };
      assert.strictEqual(q.registrar('eio-' + nome, 2, { a: 2 }), false, 'A074: ' + nome + ' — com a leitura falhando, registrar tem que dizer que NÃO gravou');
      assert.strictEqual(q.saude('eio-' + nome).ok, false, nome + ': a saúde diz o problema');
      if (q === q2) { assert.deepStrictEqual(q2.podar('eio-' + nome), {}); assert.strictEqual(q2.remover('eio-' + nome, 1), false); assert.strictEqual(q2.agendar('eio-' + nome, 1, 5), false); }
      else assert.strictEqual(q3.aplicar('eio-' + nome, { remover: ['1'] }), false);
    } finally { fs.readFileSync = ler; }
    assert.deepStrictEqual(Object.keys(q.ler('eio-' + nome)), ['1'], 'A074: ' + nome + ' — a pendência de antes continua no arquivo');
    assert.ok(q.registrar('eio-' + nome, 2, { a: 2 }) && Object.keys(q.ler('eio-' + nome)).sort().join() === '1,2', 'A074: ' + nome + ' — passada a falha, as duas ficam');
    fs.writeFileSync(q.arquivo('lixo-' + nome), '[1,2');
    assert.strictEqual(q.registrar('lixo-' + nome, 3, {}), false, nome + ': arquivo ilegível não é sobrescrito');
    assert.strictEqual(fs.readFileSync(q.arquivo('lixo-' + nome), 'utf8'), '[1,2', nome + ': o arquivo ilegível ficou como estava');
    fs.writeFileSync(q.arquivo('lista-' + nome), '[]');
    assert.strictEqual(q.registrar('lista-' + nome, 3, {}), false, nome + ': JSON que não é a lista (um array) também é recusado');
  }

  /* ═══ A075 — sai da fila só com prova ═══ */
  {
    const A = 7;
    assert.deepStrictEqual([q2.saiuDoAguardando({ situacao: {} }, A), q2.saiuDoAguardando({ situacao: { id: '' } }, A), q2.saiuDoAguardando({ situacao: { id: 'x' } }, A), q2.saiuDoAguardando(null, A), q2.saiuDoAguardando({ situacao: { id: 9 } }, A), q2.saiuDoAguardando({ situacao: { id: '7' } }, A)],
      [false, false, false, false, true, false], 'A075: só situação com id válido e diferente prova a saída');
    assert.deepStrictEqual([q2.noAguardando({ situacao: { id: 7 } }, A), q2.noAguardando({ situacao: {} }, A)], [true, false]);
    /* o F2 de produção (lib) com o detalhe incompleto: o pedido fica na lista */
    const rotulo = 'filaf2';
    q2.registrar(rotulo, 12, {});
    const x = 'CONF_NENHUM_F';
    const fl = require('../lib/fiscal/fluxos-pedidos').criarFluxosPedidos({ rotulo, envMaxPedidosF1: x, envMaxPedidosF2: x, envF1RemoveMax: x, envF1RemoveEsperaMin: x,
      pecas: { tokenManager: { garantirToken: async () => 'tb' }, mlTokenManager: { garantirTokenML: async () => 'tm' }, mlApi: {},
        blingApi: { getPeriodo: () => ({}), SITUACAO_AGUARDANDO: 7, getPedidosPorStatus: async () => [], getPedidoDetalhe: async () => ({ situacao: {} }), gerarNFeDoPedido: async () => ({ ok: false, erro: 'não usado' }) } } });
    await fl.rotinaManha();
    assert.ok(q2.ler(rotulo)['12'], 'A075: F2 — situação sem id não tira o pedido da lista de adiados');
    for (const arq of ['lib/fiscal/fluxos-pedidos.js', 'girassol/fluxos.js']) {
      const s = fs.readFileSync(path.join(__dirname, '..', arq), 'utf8');
      assert.ok(/if \(_adiados\.saiuDoAguardando\(detA, SITUACAO_AGUARDANDO\)\)/.test(s) && /if \(_adiados\.noAguardando\(detA, SITUACAO_AGUARDANDO\)\) batch\.push\(detA\);/.test(s), arq + ': o F2 desta versão não usa a prova (as duas cópias: a lib e a Girassol)');
    }
    /* o F3: a nota da lista de espera com detalhe vazio (200 sem a nota) fica; o 404 e a cancelada saem */
    const est = { janela: [], notas: {} };
    const m = montar(est);
    q3.registrar('fila', 31, { pedido_ml: 'P31', proxima: 0 }); q3.registrar('fila', 32, { pedido_ml: 'P32', proxima: 0 }); q3.registrar('fila', 33, { pedido_ml: 'P33', proxima: 0 });
    est.detalhe = (id) => { if (id === 32 || id === '32') throw new Error('API Bling (detalhe NF=32) HTTP 404'); if (String(id) === '33') return nota(33, { situacao: 2 }); return null; };
    await m.f3.rotinaNFeML();
    const l = q3.ler('fila');
    assert.ok(l['31'] && l['31'].sem_detalhe === 1 && l['31'].proxima > Date.now(), 'A075: F3 — detalhe vazio não tira a nota da espera (volta em 30 min)');
    assert.ok(!l['32'] && !l['33'], 'o 404 e a cancelada continuam saindo');
  }

  /* ═══ A076 — nada pendura a rodada; o envio sem resposta é DÚVIDA, não reenvio ═══ */
  {
    process.env.F3_PRAZO_NF_MS = '60';
    let soltar = null, chamadas = 0;
    const est = { janela: [41], notas: { 41: nota(41) } };
    est.detalhe = () => { chamadas++; return chamadas === 1 ? new Promise((r) => { soltar = r; }) : nota(41); };
    const m = montar(est);
    await m.f3.rotinaNFeML();   /* o detalhe pendurado estoura o prazo da nota; a rodada termina */
    assert.ok(m.f3.estadoNFeML().rodadas === 1 && !m.f3.estadoNFeML().rodando, 'A076: a rodada com o detalhe pendurado termina (o prazo por nota)');
    assert.ok(m.f3.estadoNFeML().esperando_a_vez.some((x) => x.nfe === '41' && /detalhe falhou/.test(x.motivo)), 'a nota pendurada espera a vez');
    if (soltar) soltar(null);
    /* o envio que fica sem resposta: dúvida (não manda de novo na rodada seguinte) */
    const est2 = { janela: [51, 52], notas: { 51: nota(51), 52: nota(52) } };
    let tentativas51 = 0;
    est2.envio = (pedido, nf) => { if (String(nf.id) === '51') { tentativas51++; return new Promise(() => {}); } m2.enviadas.push(String(nf.id)); };
    const m2 = montar(est2);
    await m2.f3.rotinaNFeML();
    assert.deepStrictEqual([tentativas51, m2.enviadas], [1, ['52']], 'A076: o envio pendurado da 51 não prende a 52');
    assert.strictEqual(m2.f3.estadoNFeML().ultimo.duvidas, 1, 'a rodada conta a dúvida');
    await m2.f3.rotinaNFeML();
    assert.strictEqual(tentativas51, 1, 'A076: a 51 em dúvida NÃO é reenviada na rodada seguinte');
    /* passada a dúvida (3 h), ela volta — e a tentativa nova começa relendo o envio (enviarNFeParaML) */
    { const agoraReal = Date.now, desloc = 3 * 3600000 + 1000; Date.now = () => agoraReal() + desloc;
      try { await m2.f3.rotinaNFeML(); } finally { Date.now = agoraReal; } }
    assert.strictEqual(tentativas51, 2, 'passada a dúvida, a 51 tem a vez de novo');
    const e2 = m2.f3.estadoNFeML();
    assert.ok(e2.esperando_a_vez.some((x) => x.nfe === '51' && /^dúvida/.test(x.motivo)), 'o estado mostra a nota em dúvida: ' + JSON.stringify(e2).slice(0, 300));
    /* a mesma coisa na lista de espera: sem resposta → volta só depois de horas, com a marca da dúvida */
    q3.registrar('fila', 61, { pedido_ml: 'P61', proxima: 0 });
    const est3 = { janela: [], notas: { 61: nota(61) }, envio: () => new Promise(() => {}) };
    const m3 = montar(est3);
    await m3.f3.rotinaNFeML();
    const r61 = q3.ler('fila')['61'];
    assert.ok(r61 && r61.duvida && r61.proxima > Date.now() + 2 * 3600000, 'A076: na lista de espera, sem resposta = dúvida por horas: ' + JSON.stringify(r61));
    /* Codex #1348: a dúvida da lista de espera vale em memória também — o arquivo que não grava não a reabre */
    q3.registrar('fila', 71, { pedido_ml: 'P71', proxima: 0 });
    let tent71 = 0;
    const est4 = { janela: [], notas: { 71: nota(71) }, envio: (p, nf) => { if (String(nf.id) === '71') { tent71++; return new Promise(() => {}); } } };
    const m4 = montar(est4);
    const ren = fs.renameSync;
    try {
      fs.renameSync = function (a, b) { if (String(b).endsWith('f3-aguardando-ml-fila.json')) throw Object.assign(new Error('EIO'), { code: 'EIO' }); return ren.apply(this, arguments); };
      await m4.f3.rotinaNFeML(); await m4.f3.rotinaNFeML();
    } finally { fs.renameSync = ren; }
    assert.strictEqual(tent71, 1, 'Codex #1348: com o arquivo sem gravar, a nota em dúvida não pode ser reenviada na rodada seguinte');
    /* e a situação 6 na lista de espera também vai */
    q3.registrar('fila', 72, { pedido_ml: 'P72', proxima: 0 });
    const m5 = montar({ janela: [], notas: { 72: nota(72, { situacao: 6 }) } });
    await m5.f3.rotinaNFeML();
    assert.ok(m5.enviadas.includes('72') && !q3.ler('fila')['72'], 'Codex #1348: a nota de situação 6 da lista de espera vai pro ML');
    delete process.env.F3_PRAZO_NF_MS;
  }

  /* ═══ A076 — os prazos nas chamadas ═══ */
  {
    delete require.cache[require.resolve('../lib/fiscal/ml-api')];
    const api = require('../lib/fiscal/ml-api').criarMlApi({ rotulo: 'T' });
    const respShip = { ok: true, status: 200, json: async () => ({ shipping: { id: 9 }, status: 'ready_to_ship', substatus: 'invoice_pending' }), text: async () => '<xml/>' };
    const tentar = async (post) => { rede = async (u, o) => (o.method === 'POST' ? post() : respShip); let er = null; await api.enviarNFeParaML('tk', '2000', { id: 1, xml: 'http://x/xml' }).catch((e) => { er = e; }); return er; };
    let er = await tentar(async () => { throw Object.assign(new Error('network timeout'), { type: 'request-timeout' }); });
    assert.ok(er && er.ambiguo === true, 'A076: POST sem resposta = ambíguo');
    er = await tentar(async () => ({ ok: false, status: 502, text: async () => 'bad gw' }));
    assert.ok(er && er.ambiguo === true, '5xx no POST = ambíguo');
    er = await tentar(async () => ({ ok: false, status: 400, text: async () => 'wrong_receiver_zipcode' }));
    assert.ok(er && !er.ambiguo && /erro 400/.test(er.message), '4xx é recusa de verdade (vai pra regra das travadas)');
    sujar(); await tentar(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    assert.ok(vistos.find((v) => v.u === 'http://x/xml').o.timeout === 20000 && vistos.find((v) => v.o.method === 'POST').o.timeout === 60000, 'XML com o prazo das leituras; POST com prazo próprio');
    /* bling-api: as leituras (GET) com prazo */
    rede = async (u) => ({ ok: true, status: 200, json: async () => ({ data: /\/nfe\?/.test(u) ? [] : { id: 1 } }), text: async () => '' });
    const b = require('../lib/fiscal/bling-api').criarBlingApi({ rotulo: 'T', envPausaMs: 'X_P', envGetPausaMs: 'X_P', envMaxPaginas: 'X_N', envMaxPaginasNfe: 'X_N', envJanelaUltimosDias: 'X_N', envMeLojaIds: 'X_L', envSituacaoAguardando: 'X_N' });
    process.env.X_P = '0';
    sujar(); await b.getNFeDetalhe('tk', 5); await b.getPedidoDetalhe('tk', 6); await b.getNFesAutorizadas('tk', '2026-12-01', '2026-12-01');
    assert.ok(vistos.length === 3 && vistos.every((v) => v.o.timeout === 30000), 'A076: as leituras do Bling (detalhe da NF, do pedido e a lista) com prazo: ' + JSON.stringify(vistos.map((v) => v.o.timeout)));
  }

  /* ═══ o /diagnostico/fluxos mostra o F3 (criar-modulo junta o estado do F1/F2 com o do F3) ═══ */
  {
    const fn = async () => ({});
    const pecas = {}; for (const k of ['rotinaExpediente', 'rotinaVirada', 'rotinaManha', 'corrigirNFsPendentes', 'retryNFManual', 'getEstadoRetrySEFAZ', 'garantirToken', 'gerarTokenInicial', 'gerarTokenInicialNF', 'garantirTokenNF', 'garantirTokenML', 'trocarCodigoPorToken', 'gerarUrlAutorizacao', 'getPedidoDetalhe', 'rotinaNFeML', 'enviarNFeUnica']) pecas[k] = fn;
    pecas.estadoFluxos = () => ({ F1: { rodadas: 3 } }); pecas.estadoNFeML = () => ({ rodadas: 7 });
    const mod = require('../lib/fiscal/criar-modulo').criarModuloFiscal({ id: 'teste', nome: 'Teste', prefixo: '/teste', rotulo: 'TESTE', crons: {}, dirTravadas: dir, pecas });
    assert.deepStrictEqual(mod.rotinas.estadoFluxos(), { F1: { rodadas: 3 }, F3: { rodadas: 7 } }, 'o estado das rotinas junta F1/F2 e F3');
  }
  await espera(80);
  console.log('ok — a fila do F3: só a nota autorizada NO DETALHE vai (janela e manual); a 61ª chega na 1ª rodada e as de outro canal/paradas não ocupam o lote; leitura que falha não apaga as filas (F2 e F3); só prova tira da fila (F2 e F3); prazo nas leituras e por nota, o envio sem resposta é dúvida (não reenvio); o estado do F3 no /diagnostico/fluxos');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
