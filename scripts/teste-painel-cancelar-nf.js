'use strict';
/* 11/12 — o 🚫 CANCELAR NF pela Toolbox nos dois avisos de venda cancelada do checkout (lib/checkout/painel/painel-cancelar-nf.js,
   executado com o que o painel declara simulado). O dono: "Pq vc nao faz um botao atalho q caça a nf ... e depois cancelar no
   bling?". Prova:
   A. o caminho: o servidor confere e diz a nota (preparar=…&para=cancelar) → a Toolbox cancela (a nota dele, a justificativa
      fixa, a empresa) → o servidor confere que a nota está CANCELADA no Bling e resolve; o aviso é refeito;
   B. só o admin; o "Cancelar" do confirmar e o "não conferi" do marketplace não fazem nada; o servidor que recusa não chama a
      Toolbox; a Toolbox antiga ou ausente diz e NÃO confere nada (nada foi pedido);
   C. a Toolbox que diz "recusada" ou "não sei" passa pela conferência do Bling (quem diz se cancelou é ele): cancelada → ✓;
      não → o motivo; a Toolbox cancelou e o servidor ainda não vê → manda tocar no "já cancelei" depois;
   D. o aviso de cima (a cancelada no marketplace): o preparar da rota dele, e o resolver move o pedido (a lista recarrega);
   E. um clique por pedido (a trava), e outro pedido segue livre; o painel das três empresas leva o trecho. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-cancelar-nf.js'), 'utf8');
let _fim = false;
process.on('exit', (c) => { if (c === 0 && !_fim) { console.error('o teste parou no meio (promessa que nunca resolveu)'); process.exitCode = 1; } });
const JUST = 'VENDA CANCELADA PELO COMPRADOR ANTES DO ENVIO';

function montar(o) {
  o = o || {};
  const obs = { toasts: [], confirma: [], pedidosBling: [], fetches: [], toolbox: [], refez: { bling: 0, mkt: 0 }, recarregou: 0, resolveuMkt: [] };
  const ouvintes = new Set();
  const win = {
    addEventListener: (k, f) => ouvintes.add(f), removeEventListener: (k, f) => ouvintes.delete(f),
    postMessage: (m) => {
      /* a Toolbox (o content script) responde na mesma janela */
      setImmediate(() => {
        if (m.tipo === 'GOOD_BRIDGE_PING' && o.toolbox !== 'AUSENTE') { for (const f of [...ouvintes]) f({ source: win, data: { tipo: 'GOOD_BRIDGE_PONG', toolbox: '2.1.27', cancelar_nf: o.toolbox === 'ANTIGA' ? undefined : true } }); }
        if (m.tipo === 'GOOD_BRIDGE_CANCELAR_NF') {
          obs.toolbox.push(m.payload);
          if (o.toolbox === 'MUDA') return;
          const r = Object.assign({ tipo: 'GOOD_BRIDGE_RESPOSTA', requisicaoId: m.requisicaoId }, o.resposta || { ok: true, cstat: '135', protocolo: '135265464354723' });
          for (const f of [...ouvintes]) f({ source: win, data: r });
        }
      });
    },
  };
  const ctx = {
    window: win, console, String, Promise, Math, Date, JSON, encodeURIComponent,
    setTimeout: (f, ms) => setTimeout(f, ms > 1000 ? 15 : ms), clearTimeout,
    souAdmin: () => o.admin !== false,
    confirm: (t) => { obs.confirma.push(t); return o.confirma !== false; },
    toast: (t, ms) => obs.toasts.push([t, ms]),
    _cmFazendo: {},
    _cbConferi: () => (o.conferi === undefined ? '' : o.conferi),
    _cbPedir: async (qs, grava) => {
      obs.pedidosBling.push([qs, !!grava]);
      if (/^preparar=/.test(qs)) return o.preparar || { ok: true, pedido_id: '603', nfe_id: '7603', numero: '0131603' };
      if (o.segura) await o.segura;
      return o.resolver || { ok: true, resolvido: {} };
    },
    _cbNotaML: (d) => (d && d.ml_nota ? ' · "OK" anotado no Mercado Livre' : ''),
    _cbOcorrenciaBling: async () => '',
    _cmResolver: async (id, como) => { obs.resolveuMkt.push([id, como]); return o.resolverMkt || { ok: true }; },
    carregarLista: () => { obs.recarregou++; },
    checarCancBling: () => { obs.refez.bling++; },
    checarCancMkt: () => { obs.refez.mkt++; },
    fetch: async (u, op) => { obs.fetches.push([u, op]); return { json: async () => (o.prepararMkt === undefined ? { ok: true, pedido_id: '10', nfe_id: '9010', numero: '131074' } : o.prepararMkt) }; },
  };
  vm.createContext(ctx);
  vm.runInContext(SRC.split('{{EMPRESA}}').join('amb').split('{{PREFIXO}}').join('/emp'), ctx);
  return { f: ctx, obs, o };
}

(async () => {
  /* ═══ A. o caminho, no aviso de baixo (o pedido que o Bling já cancelou) ═══ */
  let n = montar();
  await n.f.cancelarNFCancBling('603', '9603', '131603');
  assert.ok(/^CANCELAR a NF 131603 \(pedido 9603\) no Bling, pela Toolbox\?/.test(n.obs.confirma[0]) && n.obs.confirma[0].includes('"' + JUST + '"') && n.obs.confirma[0].includes('não tem volta'), n.obs.confirma[0]);
  assert.deepStrictEqual(n.obs.pedidosBling, [['preparar=603&para=cancelar', false], ['resolver=603&como=cancelada&confirma=sim', true]], 'o servidor confere antes e depois');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(n.obs.toolbox)), [{ empresa: 'amb', idNota: '7603', justificativa: JUST }], 'a Toolbox cancela a nota que o SERVIDOR disse, da empresa da página');
  assert.deepStrictEqual([n.obs.toasts.slice(-1)[0], n.obs.refez.bling, Object.keys(n.f._cmFazendo)], [['✓ NF 131603 cancelada no Bling — pedido 9603 saiu do aviso', 8000], 1, []], 'cancelou: diz, refaz o aviso e solta a trava');
  /* o "OK" anotado no marketplace vem junto */
  n = montar({ resolver: { ok: true, ml_nota: { ok: true } } }); await n.f.cancelarNFCancBling('603', '9603', '131603');
  assert.strictEqual(n.obs.toasts.slice(-1)[0][0], '✓ NF 131603 cancelada no Bling — pedido 9603 saiu do aviso · "OK" anotado no Mercado Livre');
  /* o marketplace sem leitor: o admin confirmou o "sem envio" — vai junto no preparar */
  n = montar({ conferi: '&conferi=sim' }); await n.f.cancelarNFCancBling('603', '9603', '131603');
  assert.strictEqual(n.obs.pedidosBling[0][0], 'preparar=603&para=cancelar&conferi=sim');

  /* ═══ B. quem não faz nada ═══ */
  for (const [op, nome] of [[{ admin: false }, 'não admin'], [{ confirma: false }, 'Cancelar no confirmar'], [{ conferi: null }, 'não conferiu no marketplace']]) {
    n = montar(op); await n.f.cancelarNFCancBling('603', '9603', '131603');
    assert.deepStrictEqual([n.obs.pedidosBling.length, n.obs.toolbox.length], [0, 0], nome); }
  n = montar({ preparar: { ok: false, etapa: 'postado', erro: 'o Expedição registra esse pedido como BIPADO' } }); await n.f.cancelarNFCancBling('603', '9603', '131603');
  assert.deepStrictEqual([n.obs.toolbox.length, n.obs.pedidosBling.length, n.obs.toasts.slice(-1)[0]], [0, 1, ['⚠️ não cancelei: o Expedição registra esse pedido como BIPADO', 12000]], 'o servidor recusou: a Toolbox nem é chamada');
  n = montar({ preparar: { ok: true } }); await n.f.cancelarNFCancBling('603', '9603', '131603');
  assert.deepStrictEqual([n.obs.toolbox.length, /^⚠️ não cancelei/.test(n.obs.toasts.slice(-1)[0][0])], [0, true], 'sem a nota na resposta: não chama');
  for (const [tb, re] of [['ANTIGA', /a Toolbox desta página é antiga — atualize para a 2\.1\.27/], ['AUSENTE', /Toolbox não encontrada nesta página/]]) {
    n = montar({ toolbox: tb }); await n.f.cancelarNFCancBling('603', '9603', '131603');
    assert.deepStrictEqual([n.obs.toolbox.length, n.obs.pedidosBling.length, re.test(n.obs.toasts.slice(-1)[0][0]), /NÃO foi cancelada/.test(n.obs.toasts.slice(-1)[0][0])], [0, 1, true, true], tb + ': nada foi pedido, nada a conferir'); }
  n = montar({ resposta: { ok: false, codigo: 'SEM_ABA', nada_enviado: true, erro: 'nenhuma aba do www.bling.com.br aberta' } }); await n.f.cancelarNFCancBling('603', '9603', '131603');
  assert.deepStrictEqual([n.obs.pedidosBling.length, n.obs.toasts.slice(-1)[0]], [1, ['⚠️ a NF 131603 NÃO foi cancelada: nenhuma aba do www.bling.com.br aberta', 15000]], 'parou antes do pedido: não confere');

  /* ═══ C. recusada, "não sei" e o servidor que ainda não vê ═══ */
  n = montar({ resposta: { ok: false, codigo: 'RECUSADA', erro: 'o cancelamento foi recusado (501 — Rejeicao: Prazo)' }, resolver: { ok: false, etapa: 'nao_cancelada', erro: 'a nota 0131603 ainda NÃO aparece cancelada no Bling' } });
  await n.f.cancelarNFCancBling('603', '9603', '131603');
  assert.deepStrictEqual([n.obs.pedidosBling.length, n.obs.toasts.slice(-1)[0]], [2, ['⚠️ a NF 131603 não foi cancelada: o cancelamento foi recusado (501 — Rejeicao: Prazo)', 20000]], 'recusada: o Bling confirma que não, e a tela diz o motivo da SEFAZ');
  n = montar({ resposta: { ok: false, codigo: 'TALVEZ', erro: 'a aba do Bling nao respondeu a tempo' } }); await n.f.cancelarNFCancBling('603', '9603', '131603');
  assert.deepStrictEqual(n.obs.toasts.slice(-1)[0], ['✓ NF 131603 cancelada no Bling — pedido 9603 saiu do aviso', 8000], '"não sei" e o Bling diz cancelada: cancelou');
  n = montar({ resposta: { ok: false, codigo: 'TALVEZ', erro: 'a aba do Bling nao respondeu a tempo' }, resolver: { ok: false, erro: 'ainda NÃO aparece cancelada' } }); await n.f.cancelarNFCancBling('603', '9603', '131603');
  assert.ok(/não foi cancelada: a aba do Bling nao respondeu a tempo — confira no Bling: aparecendo cancelada, toque em "já cancelei a NF"$/.test(n.obs.toasts.slice(-1)[0][0]), n.obs.toasts.slice(-1)[0][0]);
  n = montar({ resolver: { ok: false, erro: 'ainda NÃO aparece cancelada' } }); await n.f.cancelarNFCancBling('603', '9603', '131603');
  assert.deepStrictEqual(n.obs.toasts.slice(-1)[0], ['⚠️ a Toolbox cancelou a NF 131603 (protocolo 135265464354723), mas o servidor ainda não a vê cancelada: ainda NÃO aparece cancelada — toque em "já cancelei a NF" daqui a pouco', 20000]);
  n = montar({ toolbox: 'MUDA' }); await n.f.cancelarNFCancBling('603', '9603', '131603');
  assert.deepStrictEqual([n.obs.pedidosBling.length, n.obs.toasts.slice(-1)[0][0]], [2, '✓ NF 131603 cancelada no Bling — pedido 9603 saiu do aviso'], 'a Toolbox que não responde: confere no Bling');

  /* ═══ D. o aviso de cima (a cancelada no marketplace antes da postagem) ═══ */
  n = montar(); await n.f.cancelarNFCancMkt('10', '125464', '131074');
  assert.deepStrictEqual([n.obs.fetches.map((x) => [x[0], x[1].credentials]), n.obs.resolveuMkt, n.obs.recarregou, n.obs.refez.mkt, n.obs.pedidosBling.length],
    [[['/emp/cancelados-tratar?preparar=10&para=cancelar', 'same-origin']], [['10', 'cancelada']], 1, 1, 0], 'o preparar e o resolver da rota dele; a fila recarrega');
  assert.deepStrictEqual([JSON.parse(JSON.stringify(n.obs.toolbox)), n.obs.toasts.slice(-1)[0]], [[{ empresa: 'amb', idNota: '9010', justificativa: JUST }], ['✓ NF 131074 cancelada no Bling — pedido 125464 movido pra Cancelado no Bling — saiu da fila', 8000]]);
  for (const prep of [null, { ok: false, erro: 'esse pedido já foi tratado' }, 'TORTO']) {
    n = montar({ prepararMkt: prep }); await n.f.cancelarNFCancMkt('10', '125464', '131074');
    assert.deepStrictEqual([n.obs.toolbox.length, /^⚠️ não cancelei/.test(n.obs.toasts.slice(-1)[0][0])], [0, true], JSON.stringify(prep)); }
  n = montar({ resolverMkt: { ok: false, erro: 'a nota 131074 ainda NÃO aparece cancelada' } }); await n.f.cancelarNFCancMkt('10', '125464', '131074');
  assert.deepStrictEqual([n.obs.recarregou, /mas o servidor ainda não a vê cancelada/.test(n.obs.toasts.slice(-1)[0][0])], [0, true]);

  /* ═══ E. um clique por pedido ═══ */
  { let solta; n = montar({ segura: new Promise((ok) => { solta = ok; }) });
    const um = n.f.cancelarNFCancBling('603', '9603', '131603'); await new Promise((r) => setTimeout(r, 60));
    const dois = n.f.cancelarNFCancBling('603', '9603', '131603'); await new Promise((r) => setTimeout(r, 60));
    assert.deepStrictEqual([n.obs.confirma.length, Object.keys(n.f._cmFazendo)], [1, ['bling:603']], 'o segundo clique no mesmo pedido não começa outro');
    n.o.segura = null; const outro = n.f.cancelarNFCancBling('604', '9604', '131604'); await outro;
    assert.strictEqual(n.obs.confirma.length, 2, 'outro pedido segue livre');
    solta(); await um; await dois; assert.deepStrictEqual(Object.keys(n.f._cmFazendo), [], 'acabou: solta'); }
  /* o painel das três empresas leva o trecho (com a empresa e o prefixo de cada uma) */
  const P = require(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao'));
  for (const emp of ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline']) {
    const marca = require(path.join(raiz, emp, 'painel-marca'));
    const h = P.renderizar(marca);
    assert.ok(h.split('async function cancelarNFCancBling(').length === 2 && h.split('async function cancelarNFCancMkt(').length === 2 && h.includes("empresa: '" + marca.EMPRESA + "', idNota: String(prep.nfe_id)") && h.includes("fetch('" + marca.PREFIXO + "/cancelados-tratar?preparar='"), emp); }

  _fim = true;
  console.log('ok — 🚫 Cancelar NF pela Toolbox nos dois avisos de cancelado: o servidor confere antes, a Toolbox cancela a nota que ele disse, e só com o Bling dizendo cancelada sai do aviso; "não sei" confere; Toolbox antiga/ausente não pede nada; nas três empresas');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
