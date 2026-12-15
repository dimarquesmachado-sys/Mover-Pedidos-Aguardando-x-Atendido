'use strict';
/* 15/12 — A SHOPEE SEGURANDO A ETIQUETA, NO BLING (o dono: "movendo pra aguardando, e dpois com etiqueta, mover pra
   atendido, igual no MLivre" — "Isso gasta cota do Bling = sim"). Roda a peça de PRODUÇÃO (lib/checkout/shopee-segura-bling)
   com o Bling e a Shopee simulados, e prova:
   (1) LEVAR: só o pedido da Shopee marcado como segurando, sem etiqueta, que está no ATENDIDO agora, vai pro AGUARDANDO;
       o que o Bling recusa ou não aplica não é acompanhado; o PATCH sem resposta é relido e acompanhado; o levado sai do
       cache; o desfeito pelo Bling é levado de novo até 3x no dia e depois fica parado;
   (2) PERGUNTAR de 12 em 12 min: ainda segura → espera 12 min sem tocar no Bling; liberou → volta pro ATENDIDO e zera o
       freio; outra resposta → volta; rede caiu ou corpo cortado → espera (não decide); saiu do AGUARDANDO por fora → para
       de acompanhar sem mexer; Bling sem resposta → tenta no próximo ciclo; passou de 48 h → volta;
   (3) desligado sem o id do AGUARDANDO ou com <PREFIXO>_SHOPEE_SEGURA_BLING=0;
   (4) o ciclo das três empresas chama a peça só com a lista do Bling inteira, e a /lista de produção das três põe os
       levados no aviso "aguardando a Shopee". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const SSB = require('../lib/checkout/shopee-segura-bling');
const { SHOPEE_SEGURA_MS } = require('../lib/checkout/freio-etiqueta-shopee');

const ATEND = 9, AGUARD = 745122;
const SEGURA = JSON.stringify({ ok: false, passos: [{ passo: 'create', itens: '[{"fail_error":"logistics.package_can_not_print","fail_message":"The package can not print now. "}]' }] });
const erro = (status, corpo) => ({ ok: false, status, text: async () => { if (corpo instanceof Error) throw corpo; return corpo; } });
const doc = (buf) => ({ ok: true, status: 200, buffer: async () => { if (buf instanceof Error) throw buf; return buf; } });
const ZPL = Buffer.from('^XA' + 'x'.repeat(400) + '^XZ');

function montar(opts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssb-'));
  const sit = Object.assign({}, opts.sit || {});          /* a situação de cada pedido no Bling simulado */
  const chamadas = [];
  const st = { t: Date.parse('2026-12-15T10:00:00Z'), shopee: opts.shopee || {}, patch: opts.patch || {}, naoAplica: new Set(opts.naoAplica || []), mudo: new Set(opts.mudo || []) };
  const zerados = [];
  const peca = SSB.criar({
    cacheDir: dir, prefixoEnv: 'TESTEBKP', log: 'T', sitAtendido: ATEND, sitAguardando: opts.semId ? () => { throw new Error('empresa desconhecida'); } : () => String(AGUARD),
    agora: () => st.t, pausa: async () => {},
    freio: { ok: (k) => zerados.push(k) },
    detalhe: async (id) => { chamadas.push('GET ' + id); if (st.mudo.has(String(id))) throw new Error('prazo'); return sit[id] == null ? null : { situacao: { id: sit[id] } }; },
    patch: async (id, s) => { chamadas.push('PATCH ' + id + '→' + s); const p = st.patch[id]; if (p === 'recusa') return { ok: false, status: 400 }; if (p === 'mudo' || p === 'mudo-tudo') { sit[id] = s; if (p === 'mudo-tudo') st.mudo.add(String(id)); return null; } if (!st.naoAplica.has(String(id))) sit[id] = s; return { ok: true, status: 200 }; },
    consultar: async (nl) => { chamadas.push('SHOPEE ' + nl); const r = st.shopee[nl]; if (r === 'rede') throw new Error('socket hang up'); return typeof r === 'function' ? r() : r; },
  });
  return { dir, sit, chamadas, st, zerados, peca, lista: () => SSB.lerLista(dir) };
}
const ped = (numero, nl, extra) => Object.assign({ numero, marketplace: 'shopee', aguardando_disp: true, tem_etiqueta: false, numero_loja: nl, cliente: 'C' + numero, nf_numero: 'NF' + numero }, extra || {});
const silencio = async (fn) => { const l = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = l; } };

(async () => {
  /* ═══ (1) LEVAR ═══ */
  {
    const m = montar({ sit: { 1: ATEND, 2: ATEND, 3: ATEND, 4: ATEND, 5: ATEND, 6: 12, 7: ATEND, 8: ATEND, 9: ATEND, 10: ATEND }, patch: { 7: 'recusa', 9: 'mudo', 10: 'mudo-tudo' }, naoAplica: ['8'] });
    const man = { 1: ped(8000, 'SN1'), 2: ped(8001, 'SN2', { marketplace: 'ml' }), 3: ped(8002, 'SN3', { aguardando_disp: false }), 4: ped(8003, 'SN4', { tem_etiqueta: true }),
      5: ped(8004, 'SN5'), 6: ped(8005, 'SN6'), 7: ped(8006, 'SN7'), 8: ped(8007, 'SN8'), 9: ped(8008, 'SN9'), 10: ped(8009, 'SN10') };
    for (const id of Object.keys(man)) fs.mkdirSync(path.join(m.dir, id));
    const atend = ['1', '2', '3', '4', '6', '7', '8', '9', '10'].map(id => ({ id }));   /* o 5 não veio na lista do Bling deste ciclo */
    const r = await silencio(() => m.peca.levar(man, atend));
    const L = m.lista();
    assert.strictEqual(m.sit[1], AGUARD, 'o pedido da Shopee segurando vai pro AGUARDANDO');
    assert.ok(L[1] && L[1].estado === 'aguardando' && L[1].numero_loja === 'SN1' && L[1].proxima === m.st.t + SHOPEE_SEGURA_MS && L[1].conferido === true, 'e passa a ser acompanhado (pergunta em 12 min) ' + JSON.stringify(L[1]));
    assert.ok(!man[1] && fs.existsSync(path.join(m.dir, '1')), 'o levado sai do manifesto (fila do galpão), mas a pasta fica (a DANFE do card)');
    for (const id of ['2', '3', '4', '5']) assert.ok(!m.chamadas.some(c => c.endsWith(' ' + id) || c.startsWith('PATCH ' + id + '→')) && man[id], 'não é alvo: ' + id + ' (ML / sem marca / com etiqueta / fora da lista do Bling)');
    assert.ok(m.sit[6] === 12 && !m.chamadas.includes('PATCH 6→' + AGUARD) && !L[6], 'pedido que não está no ATENDIDO agora (cancelado) não é tocado');
    assert.ok(!L[7] && man[7], 'o Bling recusou o PATCH: não acompanha, fica no cache (tenta no próximo ciclo)');
    assert.ok(!L[8] && man[8] && r.naoAplicados === 1, 'o Bling aceitou e não aplicou: não acompanha');
    assert.ok(L[9] && L[9].estado === 'aguardando' && L[9].conferido === true && !man[9], 'PATCH sem resposta: relê — o Bling aplicou, acompanha');
    assert.ok(L[10] && L[10].estado === 'aguardando' && L[10].conferido === false && !man[10] && fs.existsSync(path.join(m.dir, '10')), 'PATCH e releitura sem resposta: acompanha (o Bling pode ter aplicado) e sai do manifesto — a reconciliação não apaga a pasta dele (Codex #1323)');
    assert.strictEqual(r.levados, 3, 'levados: 1, 9 e 10');

    /* o Bling desfaz: o 1 aparece no ATENDIDO de novo, com a marca — levado de novo, até 3x no dia; depois fica parado */
    for (let i = 1; i <= 4; i++) {
      m.sit[1] = ATEND; man[1] = ped(8000, 'SN1');
      const rr = await silencio(() => m.peca.levar(man, [{ id: '1' }]));
      const e = m.lista()[1];
      if (i < 3) assert.ok(rr.desfeitos === 1 && rr.levados === 1 && m.sit[1] === AGUARD && e.desfeitos === i, 'desfeito ' + i + 'x: levado de novo');
      else if (i === 3) assert.ok(rr.desfeitos === 1 && rr.parados === 1 && m.sit[1] === ATEND && e.estado === 'desfeito', 'desfeito 3x no dia: para de levar ' + JSON.stringify(rr));
      else assert.ok(rr.parados === 1 && rr.desfeitos === 0 && m.sit[1] === ATEND, 'e continua parado no mesmo dia');
    }
    m.st.t += 86400000; man[1] = ped(8000, 'SN1');
    const rDia = await silencio(() => m.peca.levar(man, [{ id: '1' }]));
    assert.ok(rDia.levados === 1 && m.sit[1] === AGUARD, 'no dia seguinte volta a levar');
  }

  { /* Codex #1323 (P1): a lista do começo do ciclo mostra o acompanhado no ATENDIDO, mas o detalhe de AGORA diz AGUARDANDO (ou
       não responde) — segue acompanhado, sem virar "desfeito", e continua sendo perguntado */
    const m = montar({ sit: { 1: AGUARD } });
    m.st.mudo.add('2');
    fs.writeFileSync(path.join(m.dir, SSB.ARQUIVO), JSON.stringify({ 1: { estado: 'aguardando', numero: 1, numero_loja: 'S1', desde: new Date(m.st.t).toISOString(), proxima: 0 },
      2: { estado: 'aguardando', numero: 2, numero_loja: 'S2', desde: new Date(m.st.t).toISOString(), proxima: 0 } }));
    const man = { 1: ped(1, 'S1'), 2: ped(2, 'S2') };
    const r = await silencio(() => m.peca.levar(man, [{ id: '1' }, { id: '2' }]));
    const L = m.lista();
    assert.ok(r.desfeitos === 0 && L[1].estado === 'aguardando' && L[2].estado === 'aguardando' && !m.chamadas.some(c => c.startsWith('PATCH')), 'sem confirmar o ATENDIDO agora, não é desfeito ' + JSON.stringify({ r, L }));
    m.st.shopee.S1 = erro(502, SEGURA); m.st.mudo.delete('2'); m.sit[2] = AGUARD; m.st.shopee.S2 = erro(502, SEGURA);
    const p = await silencio(() => m.peca.perguntar());
    assert.ok(p.perguntados === 2, 'e os dois continuam sendo perguntados à Shopee');
  }

  { /* a execução substituída pelo watchdog no meio (exigir lança): quem ela JÁ levou fica gravado na lista */
    const m = montar({ sit: { 1: ATEND, 2: ATEND } });
    const man = { 1: ped(1, 'P1'), 2: ped(2, 'P2') };
    let n = 0;
    const exigir = () => { if (++n > 2) throw new Error('substituída'); };
    await assert.rejects(() => silencio(() => m.peca.levar(man, [{ id: '1' }, { id: '2' }], exigir)), /substituída/);
    assert.ok(m.sit[1] === AGUARD && m.lista()[1] && m.lista()[1].estado === 'aguardando', 'o levado antes da troca ficou gravado ' + JSON.stringify(m.lista()));
    assert.ok(m.sit[2] === ATEND && !m.lista()[2], 'e o seguinte não foi levado');
  }

  /* ═══ (2) PERGUNTAR de 12 em 12 min ═══ */
  {
    const m = montar({ sit: {} });
    const t0 = m.st.t;
    const reg = (id, nl, extra) => Object.assign({ estado: 'aguardando', numero: 9000 + Number(id), numero_loja: nl, desde: new Date(t0 - 3600000).toISOString(), proxima: t0 - 1 }, extra || {});
    const L0 = { 1: reg(1, 'A'), 2: reg(2, 'B'), 3: reg(3, 'C'), 4: reg(4, 'D'), 5: reg(5, 'E'), 6: reg(6, 'F'), 7: reg(7, 'G'), 8: reg(8, 'H', { proxima: t0 + 60000 }),
      9: reg(9, 'I', { desde: new Date(t0 - 49 * 3600000).toISOString() }), 10: reg(10, 'J'), 11: reg(11, 'K'), 12: reg(12, 'L'), 13: reg(13, 'M'), 14: reg(14, 'N') };
    fs.writeFileSync(path.join(m.dir, SSB.ARQUIVO), JSON.stringify(L0));
    for (const id of Object.keys(L0)) fs.mkdirSync(path.join(m.dir, id));
    Object.assign(m.sit, { 1: AGUARD, 2: AGUARD, 3: AGUARD, 4: AGUARD, 5: AGUARD, 6: AGUARD, 7: 12, 8: AGUARD, 9: AGUARD, 11: AGUARD, 12: ATEND, 13: AGUARD, 14: AGUARD });
    m.st.naoAplica.add('13'); m.st.patch[14] = 'mudo-tudo';
    m.st.mudo.add('10');
    Object.assign(m.st.shopee, { A: erro(502, SEGURA), B: doc(ZPL), C: erro(500, '{"erro":"outro"}'), D: 'rede', E: erro(502, new Error('corpo cortado')), F: doc(new Error('corpo cortado')),
      G: doc(ZPL), H: doc(ZPL), I: erro(502, SEGURA), J: doc(ZPL), K: erro(401, SEGURA), L: doc(ZPL), M: doc(ZPL), N: doc(ZPL) });
    const r = await silencio(() => m.peca.perguntar());
    const L = m.lista();
    assert.ok(L[1] && L[1].proxima === t0 + SHOPEE_SEGURA_MS && m.sit[1] === AGUARD && !m.chamadas.includes('GET 1'), 'ainda segura: pergunta de novo em 12 min, sem gastar Bling');
    assert.ok(!L[2] && m.sit[2] === ATEND && m.zerados.includes('sh:B'), 'liberou: volta pro ATENDIDO e o freio da Shopee é zerado');
    assert.ok(!L[3] && m.sit[3] === ATEND, 'outra resposta da Shopee: volta pro ATENDIDO (o checkout mostra o motivo)');
    assert.ok(L[4] && L[4].proxima === t0 + SHOPEE_SEGURA_MS && m.sit[4] === AGUARD, 'rede caiu: não decide, pergunta em 12 min');
    assert.ok(L[5] && m.sit[5] === AGUARD, 'corpo do erro cortado: não decide');
    assert.ok(L[6] && m.sit[6] === AGUARD, 'documento cortado: não decide');
    assert.ok(!L[7] && m.sit[7] === 12 && !m.chamadas.includes('PATCH 7→' + ATEND) && !fs.existsSync(path.join(m.dir, '7')) && fs.existsSync(path.join(m.dir, '2')), 'saiu do AGUARDANDO por fora: para de acompanhar sem mexer (e a pasta vai embora; a do devolvido fica pro ciclo)');
    assert.ok(L[8] && !m.chamadas.includes('SHOPEE H'), 'antes dos 12 min não pergunta');
    assert.ok(!L[9] && m.sit[9] === ATEND && !m.chamadas.includes('SHOPEE I'), 'passou de 48 h: volta pro ATENDIDO');
    assert.ok(L[10] && L[10].proxima === t0 + 2 * 60000 && L[10].estado === 'aguardando', 'Bling sem resposta na hora de devolver: tenta em 2 min');
    assert.ok(L[11] === undefined || r.perguntados <= 10, '(lote)');
    assert.ok(r.perguntados <= 10, 'no máximo 10 perguntas por ciclo: ' + r.perguntados);
    /* o 11 (chave recusada) ficou pro próximo lote ou foi devolvido: devolve — no ATENDIDO o checkout mostra "recusou a chave" */
    const r2 = await silencio(() => m.peca.perguntar());
    { const L2 = m.lista();
      assert.ok(L2[13] && L2[13].estado === 'aguardando' && m.sit[13] === AGUARD && m.chamadas.includes('PATCH 13→' + ATEND), 'o Bling aceitou a volta e não aplicou: segue acompanhando (Codex #1323) ' + JSON.stringify(L2[13]));
      assert.ok(L2[14] && L2[14].estado === 'aguardando' && m.chamadas.includes('PATCH 14→' + ATEND), 'a volta sem conferência (releitura sem resposta): segue acompanhando');
      assert.ok(!m.zerados.includes('sh:M') && !m.zerados.includes('sh:N'), 'e o freio só zera com a volta confirmada'); }
    assert.ok(!m.lista()[12] && m.sit[12] === ATEND && fs.existsSync(path.join(m.dir, '12')) && m.zerados.includes('sh:L') && !m.chamadas.includes('PATCH 12→' + ATEND), 'já estava no ATENDIDO: para de acompanhar, a pasta fica pro ciclo e o freio é zerado');
    assert.ok(!m.lista()[11] && m.sit[11] === ATEND, 'chave recusada (401): volta pro ATENDIDO, onde o motivo aparece ' + JSON.stringify(r2));
  }

  { /* a espera de 12 min, sozinha (sem o lote no meio): perguntado há 11 min não é perguntado; aos 12, é */
    const m = montar({ sit: { 1: AGUARD } });
    fs.writeFileSync(path.join(m.dir, SSB.ARQUIVO), JSON.stringify({ 1: { estado: 'aguardando', numero: 1, numero_loja: 'Z', desde: new Date(m.st.t).toISOString(), proxima: m.st.t + SHOPEE_SEGURA_MS } }));
    m.st.shopee.Z = erro(502, SEGURA);
    m.st.t += 11 * 60000; await silencio(() => m.peca.perguntar());
    assert.ok(!m.chamadas.includes('SHOPEE Z'), 'aos 11 min não pergunta');
    m.st.t += 60000; await silencio(() => m.peca.perguntar());
    assert.ok(m.chamadas.includes('SHOPEE Z') && m.lista()[1].proxima === m.st.t + SHOPEE_SEGURA_MS, 'aos 12 min pergunta, e marca a próxima pra daqui a 12');
  }

  { /* Codex #1323 (P2): o lote do levar gira — 10 parados (teto do dia) e 10 recusados não prendem o 11º */
    const sit = {}, man = {}, lista = {};
    const hojeT = '2026-12-15';
    for (let i = 1; i <= 10; i++) { sit[i] = ATEND; man[i] = ped(i, 'Q' + i); lista[i] = { estado: 'desfeito', desfeitos_dia: hojeT, desfeitos: 3, numero: i, numero_loja: 'Q' + i, desde: new Date().toISOString() }; }
    for (let i = 11; i <= 20; i++) { sit[i] = ATEND; man[i] = ped(i, 'Q' + i); }
    sit[21] = ATEND; man[21] = ped(21, 'Q21');
    const patch = {}; for (let i = 11; i <= 20; i++) patch[i] = 'recusa';
    const m = montar({ sit, patch });
    fs.writeFileSync(path.join(m.dir, SSB.ARQUIVO), JSON.stringify(lista));
    const atend = Object.keys(man).map(id => ({ id }));
    const r1 = await silencio(() => m.peca.levar(man, atend));
    assert.ok(r1.parados === 10 && !m.chamadas.some(c => /^GET ([1-9]|10)$/.test(c)), 'os parados saem do lote sem gastar Bling');
    if (m.sit[21] !== AGUARD) await silencio(() => m.peca.levar(man, atend));
    assert.strictEqual(m.sit[21], AGUARD, 'o 21º chega a vez em no máximo 2 ciclos, mesmo com 10 recusados na frente');
  }

  { /* Codex #1323 (P1): a execução antiga (esperando a Shopee) não apaga o que a nova levou nesse meio-tempo */
    let libera; const espera = new Promise((ok) => { libera = ok; });
    const m = montar({ sit: { 1: AGUARD, 2: ATEND } });
    fs.writeFileSync(path.join(m.dir, SSB.ARQUIVO), JSON.stringify({ 1: { estado: 'aguardando', numero: 1, numero_loja: 'V', desde: new Date(m.st.t).toISOString(), proxima: 0 } }));
    m.st.shopee.V = async () => { await espera; return erro(502, SEGURA); };
    const antiga = silencio(() => m.peca.perguntar());
    await new Promise((ok) => setImmediate(ok));
    await silencio(() => m.peca.levar({ 2: ped(2, 'W') }, [{ id: '2' }]));   /* a nova leva o 2 enquanto a antiga espera */
    assert.ok(m.lista()[2], '(a nova gravou o 2)');
    libera(); await antiga;
    const L = m.lista();
    assert.ok(L[2] && L[2].estado === 'aguardando', 'a antiga, ao terminar, não apaga o 2 que a nova levou ' + JSON.stringify(L));
    assert.ok(L[1] && L[1].proxima === m.st.t + SHOPEE_SEGURA_MS, 'e grava o que ela mesma fez (o 1 ainda segura)');
  }

  { /* Codex #1323 (P1): a lista não grava (disco) → o pedido NÃO é movido (senão ficaria no AGUARDANDO sem ninguém acompanhar) */
    const m = montar({ sit: { 1: ATEND } });
    fs.mkdirSync(path.join(m.dir, SSB.ARQUIVO)); fs.writeFileSync(path.join(m.dir, SSB.ARQUIVO, 'x'), 'x');   /* o arquivo virou pasta: a gravação falha */
    const man = { 1: ped(1, 'U') };
    const r = await silencio(() => m.peca.levar(man, [{ id: '1' }]));
    assert.ok(m.sit[1] === ATEND && !m.chamadas.some(c => c.startsWith('PATCH')) && man[1] && r.levados === 0, 'sem gravar o registro, não move ' + JSON.stringify(r));
  }

  { /* Codex #1323 (P2): o devolvido pela pergunta não é levado de novo no MESMO ciclo (o manifesto e a lista do ciclo ainda o mostram no ATENDIDO) */
    const m = montar({ sit: { 1: ATEND }, shopee: { SN1: doc(ZPL) } });
    await silencio(() => m.peca.levar({ 1: ped(1, 'SN1') }, [{ id: '1' }]));
    m.sit[1] = ATEND; m.st.t += SHOPEE_SEGURA_MS + 1000;   /* o Bling devolveu pro ATENDIDO; a hora da próxima pergunta chegou */
    m.chamadas.length = 0;
    const r = await silencio(() => m.peca.rodar({ 1: ped(1, 'SN1') }, [{ id: '1' }]));
    assert.ok(r.devolvidos === 1 && r.levados === 0 && m.sit[1] === ATEND && !m.lista()[1] && !m.chamadas.some(c => c.startsWith('PATCH')), 'devolvido neste ciclo não é levado de novo ' + JSON.stringify(r) + ' ' + m.chamadas);
  }

  /* ═══ (3) desligado ═══ */
  {
    const m = montar({ sit: { 1: ATEND }, semId: true });
    const man = { 1: ped(1, 'X') };
    const r = await silencio(() => m.peca.rodar(man, [{ id: '1' }]));
    assert.ok(r.desligado && m.sit[1] === ATEND && !m.chamadas.length, 'sem o id do AGUARDANDO: desligado, não toca no Bling');
    const m2 = montar({ sit: { 1: ATEND } });
    process.env.TESTEBKP_SHOPEE_SEGURA_BLING = '0';
    const r2 = await silencio(() => m2.peca.rodar({ 1: ped(1, 'X') }, [{ id: '1' }]));
    delete process.env.TESTEBKP_SHOPEE_SEGURA_BLING;
    assert.ok(r2.desligado && m2.sit[1] === ATEND, '<PREFIXO>_SHOPEE_SEGURA_BLING=0 desliga');
    const r3 = await silencio(() => m2.peca.rodar({ 1: ped(1, 'X') }, [{ id: '1' }]));
    assert.ok(!r3.desligado && r3.levados === 1 && m2.sit[1] === AGUARD, 'ligado por padrão');
  }

  /* ═══ (4a) o ciclo das três chama a peça, com a lista inteira, e o id do AGUARDANDO é o do F1/F2 ═══ */
  for (const [emp, ciclo, fiscal] of [['AMB', 'amb-checkout-offline/ciclo.js', 'amb'], ['GOOD', 'good-checkout-offline/ciclo.js', 'good'], ['Girassol', 'girassol-backup-offline/ciclo.js', 'girassol']]) {
    const src = require('./_fonte-ciclo').ler(raiz, ciclo);
    assert.ok(/if \(listaOk && listaCompleta && process\.env\.SHOPEE_SYNC_KEY\) \{ try \{ const _rSS = await _shSegura\.rodar\(man, atendidos, _exigirDona\); if \(_rSS\.levados\) salvarManifest\(man\);/.test(src), emp + ': o ciclo não chama a peça (ou chama sem a lista inteira)');
    const d = require('../lib/checkout/config-empresa').configCheckout(fiscal).descobrirIds;
    assert.strictEqual(d.padroesEnv[d.envNomes.aguardando], '745122', emp + ': o AGUARDANDO da empresa');
  }

  /* ═══ (4b) a /lista de produção das três: o levado pro AGUARDANDO aparece no aviso ═══ */
  process.env.ADMIN_KEY = 'chave-teste';
  require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async () => { throw new Error('sem rede'); } };
  for (const [emp, arq, pref, envDir] of [['AMB', 'amb-checkout-offline/index.js', '/amb-checkout-offline', 'AMBBKP_CACHE_DIR'],
                                           ['GOOD', 'good-checkout-offline/index.js', '/good-checkout-offline', 'GOODBKP_CACHE_DIR'],
                                           ['Girassol', 'girassol-backup-offline/gbo-app.js', '/girassol-backup-offline', 'GIRABKP_CACHE_DIR']]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssb-lista-' + emp + '-')); process.env[envDir] = dir;
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({}));
    fs.writeFileSync(path.join(dir, SSB.ARQUIVO), JSON.stringify({ 555: { estado: 'aguardando', numero: 8024, numero_loja: 'SN8024', cliente: 'Fulano', desde: new Date().toISOString() },
      556: { estado: 'desfeito', numero: 8025, numero_loja: 'SN8025', desde: new Date().toISOString() } }));
    const mod = require(path.join(raiz, arq));
    const h = mod.routes(async () => ({}));
    const u = new URL('http://x' + pref + '/lista?k=chave-teste');
    const res = { _s: 0, _b: '', writeHead(s) { this._s = s; }, setHeader() {}, end(b) { this._b = String(b || ''); } };
    await silencio(() => h({ method: 'GET', url: u.pathname + u.search, headers: {} }, res, u));
    let o = null; try { o = JSON.parse(res._b); } catch (e) {}
    assert.ok(o && Array.isArray(o.aguardando_disp_pedidos), emp + ': /lista não respondeu (' + res._s + ')');
    const p = o.aguardando_disp_pedidos.find(x => String(x.numero) === '8024');
    assert.ok(p && p.marketplace === 'shopee' && p.no_bling === 'AGUARDANDO' && p.numero_loja === 'SN8024', emp + ': o levado pro AGUARDANDO não aparece no aviso ' + JSON.stringify(o.aguardando_disp_pedidos));
    assert.ok(!o.aguardando_disp_pedidos.some(x => String(x.numero) === '8025'), emp + ': o desfeito (de volta no ATENDIDO) não entra pela lista');
    assert.ok(!o.sem_etiqueta_pedidos.some(x => String(x.numero) === '8024'), emp + ': nem como sem etiqueta');
  }
  console.log('ok — a Shopee segurando a etiqueta: o pedido vai pro AGUARDANDO do Bling, é perguntado de 12 em 12 min e volta pro ATENDIDO quando ela libera (ou responde outra coisa, ou passa de 48 h), nas três empresas, à vista no aviso do checkout');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
