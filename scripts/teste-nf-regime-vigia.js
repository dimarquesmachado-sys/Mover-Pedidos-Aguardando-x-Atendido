'use strict';
/* 01/01/2027 — A NOTA QUE SAIU NO REGIME ERRADO VIRA AVISO NO CHECKOUT (lib/nf-regime-vigia). A empresa saiu do Simples em 01/01 e as vendas continuaram caindo antes de o Bling
   ser mudado; a nota só dá pra cancelar até 24 h depois de emitida. Prova, com o código de produção:
   1) o regime do XML (CRT) chega nos dados da nota que o checkout já lê; 2) o que é errado e o que não é; 3) a nota guardada antes de a peça existir é relida, sem gastar cota à
   toa; 4) o aviso sai quando o Bling diz que foi cancelada, e o que o admin resolveu não volta; 5) a empresa que não mudou não é perturbada; 6) a tela. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const V = require('../lib/nf-regime-vigia'), T = require('../lib/nf-travadas'), DC = require('../lib/dre-config');
const raiz = path.join(__dirname, '..'), pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nf-regime-'));
const readJson = (a, d) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return d; } }, writeJson = (a, v) => fs.writeFileSync(a, JSON.stringify(v));
const MUDOU = [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }];

/* uma empresa inventada: a configuração do DRE, os pedidos do checkout e um Bling que anota o que foi perguntado */
function empresa(regimes) {
  const d = pasta(), e = { d, grava: true, apagadas: [], diretas: [], agora: Date.parse('2027-01-02T12:00:00Z'), lidas: [], perguntas: [], crt: {}, sit: {}, atendidos: [], completa: true, pausas: 0, confere: [] };
  if (regimes) { const r = DC.salvar(DC.arquivo(d), { revisao: 0, config: Object.assign(DC.padrao(), { regimes }) }, 'chefe'); assert.ok(r.ok, r.erro); }
  e.pedido = (id, nota, snap) => { fs.mkdirSync(path.join(d, String(id)), { recursive: true }); writeJson(path.join(d, String(id), 'pedido.json'), Object.assign({ numero: 125000 + id, nf: { id: 9000 + id } }, snap)); if (nota) writeJson(path.join(d, String(id), 'nf-simp.json'), Object.assign({ numero: '0' + (700 + id), dataEmissao: '2027-01-01 22:12:05' }, nota)); if (!e.atendidos.some((x) => x.id === id)) e.atendidos.push({ id }); };
  e.nota = (id) => readJson(path.join(d, String(id), 'nf-simp.json'), null);
  e.roda = () => V.noCiclo({ CACHE_DIR: d, atendidos: e.atendidos, completa: e.completa, readJson, writeJson: (a, v) => { if (!e.grava) return false; writeJson(a, v); return true; }, agora: () => e.agora, pausa: async () => { e.pausas++; }, exigir: (o) => { e.confere.push(o); },
    dadosNFSimp: async (nf, num) => {
      let tem = []; try { tem = e.avisos(); } catch (x) { tem = []; }
      if (tem.includes(String(nf))) {   /* a releitura de quem já tem aviso */
        e.perguntas.push([String(nf), num]); const s = e.sit[nf]; if (s === 'caiu') throw new Error('rede'); return s === undefined ? null : Object.assign({ crt: '1', dataEmissao: '2027-01-01 22:12:05', numero: 'N' + nf }, typeof s === 'object' ? s : { nf_situacao: s });
      }
      e.lidas.push([nf, num]); const c = e.crt[nf]; if (c === 'caiu') throw new Error('rede'); return c === undefined ? null : Object.assign({}, e.nota(nf - 9000), { crt: c || undefined, relida: true }); },
    blingGet: async (u) => { e.diretas.push(u); const id = u.split('/').pop(); return e.apagadas.includes(id) ? { ok: false, status: 404, data: null } : { ok: false, status: 429, data: null }; } });
  e.vezes = (id) => ((readJson(path.join(d, '_nf_regime_vigia.json'), {}).nao_li || {})[id] || {}).vezes;
  e.avisos = (tipo) => T.lista(d).filter((t) => t.tipo === (tipo || 'regime')).map((t) => t.nfe_id).sort(); e.conta = () => { const x = V.estado(d); return x && [x.certas, x.erradas, x.sem_leitura, x.de_antes]; };
  return e;
}

(async () => {
  /* ═══ 1. o regime do XML chega nos dados da nota ═══ */
  {
    const d = pasta(), XML = (crt) => '<nfeProc><NFe><infNFe><emit><CNPJ>12345678000190</CNPJ><xNome>EMPRESA TESTE</xNome>' + crt + '</emit><dest><CRT>9</CRT></dest></infNFe></NFe></nfeProc>';
    let xml = '', situacao; const base = Object.assign({}, require('../good-checkout-offline/base'), { CACHE_DIR: d, fetch: async () => ({ ok: true, text: async () => xml }), blingGet: async () => ({ ok: true, data: { data: { numero: '081900', dataEmissao: '2027-01-01 10:00:00', xml: 'https://x/nf.xml', itens: [], situacao } } }) });
    const N = require('../lib/checkout/nf-pedido').criarNfDaEmpresa(base, { rotulo: 'TESTE', emitenteFallback: {} });
    for (const [st, r] of [[5, 5], ['11', 11], [{ id: 4 }, 4], [{ valor: 2 }, 2], [undefined, undefined], [null, undefined]]) { situacao = st; assert.strictEqual((await N.dadosNFSimp(1, 2)).nf_situacao, r, 'a situação da nota: ' + JSON.stringify(st)); }
    for (const [tag, r] of [['<CRT>1</CRT>', '1'], ['<CRT>3</CRT>', '3'], ['', undefined]]) { xml = XML(tag); const x = await N.dadosNFSimp(1, 2); assert.strictEqual(x.crt, r, 'o regime vem do emitente — e sem ele não se inventa: ' + tag); assert.strictEqual(x.emitente.cnpj, '12345678000190'); }
    xml = ''; assert.strictEqual((await N.dadosNFSimp(1, 2)).crt, undefined, 'sem o XML, não se sabe');
  }

  /* ═══ 2. o que é errado e o que não é ═══ */
  for (const [crt, reg, r] of [['1', 'presumido', 'Simples Nacional'], ['2', 'presumido', 'Simples Nacional'], ['3', 'presumido', null], ['4', 'presumido', 'MEI'], ['1', 'simples', null], ['2', 'simples', null], ['3', 'simples', 'regime normal (fora do Simples)'], [3, 'presumido', null], [undefined, 'presumido', null], ['', 'presumido', null], ['7', 'presumido', null], ['1', 'outro', null], ['1', undefined, null]])
    assert.strictEqual(V.conferir(crt, reg), r, JSON.stringify([crt, reg]));
  const g = empresa(MUDOU);
  g.pedido(1, { crt: '1' }); g.pedido(2, { crt: '3' }); g.pedido(3, { crt: '1', dataEmissao: '2026-12-31 23:59:00' }); g.pedido(4, { crt: '3', dataEmissao: '2026-12-30 08:00:00' }); g.pedido(5, { crt: '1' }, { nf_anexada: true }); g.pedido(6, null); g.pedido(7, { crt: '1', dataEmissao: '' }); g.pedido(8, { crt: '1' }, { nf: null });
  let r = await g.roda();
  assert.deepStrictEqual([r, g.avisos(), g.lidas], [{ lidas: 1, erradas: 2, sairam: 0 }, ['9001', '9004'], [[9007, 125007]]], 'o Simples depois da virada e o regime normal antes dela; a anexada à mão e a sem nota não se julgam, e a sem data é lida de novo');
  const a = T.lista(g.d).find((t) => t.nfe_id === '9001');
  assert.deepStrictEqual([a.numero, a.motivo, a.detalhe], ['0701', 'Saiu como Simples Nacional, e a empresa está no Lucro Presumido', 'pedido 125001 · emitida em 01/01/2027 às 22:12']);
  assert.ok(/^Mude o regime da empresa no Bling, cancele a nota/.test(a.como_resolver) && /até 24 h/.test(a.como_resolver) && a.como_resolver.length < 400, a.como_resolver);
  assert.strictEqual(T.estaTravada(g.d, '9001'), false, 'o aviso não faz a rotina do Mercado Livre pular a nota');
  /* de novo: o mesmo aviso, sem repetir */
  g.sit = { 9001: 5, 9004: { nf_situacao: 5, crt: '3', dataEmissao: '2026-12-30 08:00:00' } }; r = await g.roda(); assert.deepStrictEqual([r.erradas, g.avisos().length, g.nota(1).regime_avisado, g.nota(2).regime_avisado], [0, 2, true, undefined]);

  assert.deepStrictEqual([g.conta(), V.estado(g.d).conferido_em], [[2, 2, 2, 0], '2027-01-02T12:00:00.000Z'], 'certas: a 02 e a de dezembro no Simples; sem leitura: a que não tem os dados e a sem data; a anexada não conta');

  /* ═══ 3. as guardadas antes de a peça existir ═══ */
  const v = empresa(MUDOU);
  v.pedido(1, {}); v.pedido(2, {}); v.pedido(3, { dataEmissao: '2026-12-31 10:00:00' }); v.pedido(4, {}); v.pedido(5, {}); v.pedido(6, {}, { nf_anexada: true }); v.crt = { 9001: '1', 9002: '3', 9004: 'caiu', 9005: '' };
  r = await v.roda();
  assert.deepStrictEqual([r, v.lidas, v.avisos()], [{ lidas: 4, erradas: 1, sairam: 0 }, [[9001, 125001], [9002, 125002], [9004, 125004], [9005, 125005]], ['9001']], 'só da virada em diante, e nunca a anexada');
  assert.ok(v.nota(1).relida && v.nota(2).relida && v.nota(2).crt === '3' && !v.nota(5).relida, 'a relida fica guardada; a que veio sem o regime não troca a que havia');
  assert.ok(v.pausas >= 4 && v.confere.includes('conferir o regime da nota'), 'cada leitura respeita a pausa do Bling e confere se o ciclo ainda é o dono');
  await v.roda(); assert.strictEqual(v.lidas.length, 4, 'as que não responderam esperam');
  v.agora += 59 * 60000; await v.roda(); assert.strictEqual(v.lidas.length, 4); v.agora += 2 * 60000; v.crt[9004] = '1'; r = await v.roda();
  assert.deepStrictEqual([v.lidas.slice(4).map((x) => x[0]), v.avisos()], [[9004, 9005], ['9001', '9004']], 'depois de 1 h, tenta de novo — e só elas');
  /* a que não se lê em 2 tentativas vira aviso próprio; "não li" nunca conta como certa */
  assert.deepStrictEqual([v.conta(), v.avisos('regime_nao_li'), v.vezes(9005), v.vezes(9004)], [[1, 2, 1, 1], ['9005'], 2, undefined]);
  const nl = T.lista(v.d).find((t) => t.tipo === 'regime_nao_li'); assert.ok(nl.numero === '0705' && nl.motivo === 'Não consegui ler se saiu no regime certo' && nl.detalhe === 'pedido 125005 · emitida em 01/01/2027 às 22:12' && /^Abra a nota no Bling e veja o regime antes de despachar/.test(nl.como_resolver), JSON.stringify(nl));
  v.agora += 61 * 60000; await v.roda(); assert.deepStrictEqual([v.avisos('regime_nao_li').length, v.vezes(9005)], [1, 3]);
  T.resolver(v.d, 'regime_nao_li:9005'); v.agora += 61 * 60000; await v.roda(); assert.deepStrictEqual(v.avisos('regime_nao_li'), [], 'a que o admin já conferiu não volta');
  const w = empresa(MUDOU); w.pedido(1, {}); w.pedido(2, {}); w.pedido(3, {}); w.crt = { 9001: 'caiu', 9002: '', 9003: '' }; await w.roda(); assert.deepStrictEqual([w.avisos('regime_nao_li'), w.conta()], [[], [0, 0, 3, 0]], 'uma falha só não avisa'); w.agora += 61 * 60000; await w.roda(); assert.deepStrictEqual(w.avisos('regime_nao_li'), ['9001', '9002', '9003']);
  w.crt = { 9001: '3', 9002: '1' }; w.agora += 61 * 60000; r = await w.roda(); assert.deepStrictEqual([w.avisos('regime_nao_li'), w.avisos(), w.conta()], [['9003'], ['9002'], [1, 1, 1, 0]], 'leu: o aviso sai, e a errada vira a errada');
  /* (Codex #2816) a lista pela metade não prova que saiu; com ela completa, o pedido que deixou o checkout leva o aviso — e, se voltar, avisa de novo */
  const volta = w.atendidos; w.completa = false; w.atendidos = []; await w.roda(); w.atendidos = volta.slice(0, 1); await w.roda(); assert.deepStrictEqual([w.avisos('regime_nao_li'), w.vezes(9003)], [['9003'], 3]);
  w.completa = true; await w.roda(); assert.deepStrictEqual([w.avisos('regime_nao_li'), w.avisos(), w.vezes(9003)], [[], ['9002'], undefined], 'a não lida sai, a errada fica');
  w.atendidos = volta; for (const x of [1, 2]) { w.agora += 61 * 60000; await w.roda(); assert.strictEqual(w.avisos('regime_nao_li').length, x - 1); }
  /* (Codex #2816) a que nunca foi lida não tem a nota guardada: o ciclo tentou e não conseguiu, e isso conta do mesmo jeito — sem pedir de novo ao Bling */
  const u = empresa(MUDOU); u.pedido(1, null, { nf: { id: 9001, numero: '0701', dataEmissao: '2027-01-01 22:12:05' } }); u.pedido(2, null, { nf: { id: 9002, dataEmissao: '2026-12-30 10:00:00' } }); u.pedido(3, null, { nf: { id: 9003 } }); u.pedido(4, { dataEmissao: '' }); u.crt[9004] = '';
  await u.roda(); await u.roda(); assert.deepStrictEqual([u.avisos('regime_nao_li'), u.conta(), u.vezes(9001)], [[], [0, 0, 4, 0], 1]); u.agora += 61 * 60000; await u.roda();
  assert.deepStrictEqual([u.avisos('regime_nao_li'), u.lidas.map((x) => x[0])], [['9001', '9003', '9004'], [9004, 9004]], 'a de antes da mudança não avisa; a sem data, no regime de hoje');
  assert.deepStrictEqual(['9001', '9003'].map((id) => T.lista(u.d).find((t) => t.nfe_id === id)).map((t) => [t.numero, t.detalhe]), [['0701', 'pedido 125001 · emitida em 01/01/2027 às 22:12'], [null, 'pedido 125003']]);
  u.pedido(1, { crt: '3' }); await u.roda(); assert.deepStrictEqual(u.avisos('regime_nao_li'), ['9003', '9004'], 'o ciclo conseguiu ler: o aviso sai');
  const u2 = empresa([{ regime: 'simples', de: '2026-01' }]); u2.pedido(1, null); for (const x of [1, 2, 3]) { u2.agora += 61 * 60000; await u2.roda(); } assert.deepStrictEqual([u2.avisos('regime_nao_li'), u2.conta()], [[], [0, 0, 1, 0]], 'a empresa que não mudou não tem o que conferir');
  /* (Codex #2816) leu, e a lista não deu pra gravar na hora: o aviso sai no ciclo seguinte. E o que não se gravou é tentado de novo */
  const k = empresa(MUDOU), lista = path.join(k.d, '_nf_travadas.json'); k.pedido(1, {}); k.pedido(2, {}); k.crt = { 9001: '', 9002: '' }; await k.roda(); fs.writeFileSync(lista, '{cortado'); k.agora += 61 * 60000; await k.roda(); assert.deepStrictEqual([k.vezes(9001), k.conta()], [2, null], 'sem a lista, não se conta');
  fs.writeFileSync(lista, '{}'); k.agora += 61 * 60000; await k.roda(); assert.deepStrictEqual(k.avisos('regime_nao_li'), ['9001', '9002'], 'o aviso que não se gravou é tentado de novo');
  const certo = fs.readFileSync(lista); k.crt = { 9001: '3', 9002: '1' }; fs.writeFileSync(lista, '{cortado'); k.agora += 61 * 60000; await k.roda(); assert.strictEqual(k.nota(1).crt, '3'); fs.writeFileSync(lista, certo); await k.roda(); assert.deepStrictEqual([k.avisos('regime_nao_li'), k.avisos()], [[], ['9002']], 'lida com a lista ilegível: o aviso sai depois');
  T.registrarAviso(k.d, { tipo: 'regime_nao_li', nfeId: '9002', motivo: 'x', comoResolver: 'y' }); await k.roda(); assert.deepStrictEqual(k.avisos('regime_nao_li'), [], 'nem a que já tem o aviso de errada segura o outro');
  const m = empresa(MUDOU); for (let i = 1; i <= 45; i++) { m.pedido(i, {}); m.crt[9000 + i] = '3'; }
  r = await m.roda(); assert.deepStrictEqual([r.lidas, m.conta()], [30, [30, 0, 15, 0]], 'no máximo 30 por ciclo, e as que faltam não são certas'); r = await m.roda(); assert.strictEqual(r.lidas, 15); r = await m.roda(); assert.strictEqual(r.lidas, 0);

  /* ═══ 4. o aviso sai ═══ */
  const s = empresa(MUDOU); for (const i of [1, 2, 3, 4]) s.pedido(i, { crt: '1' }); s.sit = { 9001: 2, 9002: { nf_situacao: 2, crt: undefined }, 9003: 5, 9004: 'caiu' };
  r = await s.roda(); assert.deepStrictEqual([r, s.avisos()], [{ lidas: 0, erradas: 4, sairam: 2 }, ['9003', '9004']], 'cancelada sai (mesmo sem o regime lido); autorizada e sem resposta ficam'); assert.strictEqual(s.nota(1).regime_avisado, true, 'e a cancelada não é julgada de novo');
  s.sit[9003] = 2; s.sit[9004] = undefined; const n = s.perguntas.length; await s.roda(); assert.deepStrictEqual([s.perguntas.length, s.avisos().length], [n, 2], 'no máximo uma pergunta por nota a cada 30 min');
  s.agora += 31 * 60000; r = await s.roda(); assert.deepStrictEqual([r.sairam, s.avisos(), r.erradas], [1, ['9004'], 0], 'cancelada sai; 429 não tira');
  s.sit[9004] = { nf_situacao: 5, crt: undefined }; s.agora += 31 * 60000; r = await s.roda(); assert.deepStrictEqual([r.sairam, s.avisos()], [0, ['9004']], 'sem o regime na releitura, o aviso fica');
  assert.strictEqual(T.resolver(s.d, 'regime:9004'), true); s.agora += 3600000; await s.roda(); assert.deepStrictEqual(s.avisos(), [], 'o que o admin disse que resolveu não volta');
  s.pedido(4, { crt: '1', numero: '0999' }, { nf: { id: 9904 } }); await s.roda(); assert.deepStrictEqual(s.avisos(), ['9904'], 'a nota NOVA do mesmo pedido, errada de novo, avisa');
  /* o pedido saiu do checkout: o aviso continua (a nota errada continua valendo) */
  s.atendidos = []; s.agora += 31 * 60000; await s.roda(); assert.deepStrictEqual(s.avisos(), ['9904']);
  /* a lista que não se lê: não grava por cima e tenta de novo */
  const q = empresa(MUDOU); q.pedido(1, { crt: '1' }); fs.writeFileSync(path.join(q.d, '_nf_travadas.json'), '{cortado'); r = await q.roda();
  assert.deepStrictEqual([r.erradas, q.nota(1).regime_avisado, fs.readFileSync(path.join(q.d, '_nf_travadas.json'), 'utf8')], [0, undefined, '{cortado']); fs.writeFileSync(path.join(q.d, '_nf_travadas.json'), '{}'); await q.roda(); assert.deepStrictEqual(q.avisos(), ['9001']);
  /* o ciclo que perdeu a vez para */
  const z = empresa(MUDOU); z.pedido(1, {}); z.crt[9001] = '1';
  await assert.rejects(() => V.noCiclo({ CACHE_DIR: z.d, atendidos: z.atendidos, completa: true, readJson, writeJson, pausa: async () => {}, exigir: () => { throw new Error('perdeu a vez'); }, dadosNFSimp: async () => ({ crt: '1', dataEmissao: '2027-01-01 10:00:00' }) }), /perdeu a vez/); assert.ok(!z.nota(1).crt && !z.avisos().length, 'e não grava nada');

  /* a nota que não valeu (o print do dono: rejeitadas e bloqueadas): não tem o que cancelar; reenviada no regime certo, o aviso sai e os dados são os de agora */
  const p = empresa(MUDOU), de = (id) => T.lista(p.d).find((t) => t.nfe_id === String(id)); p.pedido(1, { crt: '1', nf_situacao: 11 }); p.pedido(2, {}); p.pedido(3, { crt: '1', nf_situacao: 1 }); p.pedido(4, { crt: '1' }); p.pedido(5, { crt: '1', nf_situacao: 8 }); p.crt[9002] = '1';
  p.sit = { 9001: 11, 9002: 4, 9003: 1, 9004: 4, 9005: 8 }; await p.roda();
  for (const [id, sit] of [[9001, 'bloqueada'], [9002, 'rejeitada'], [9003, 'pendente'], [9004, 'rejeitada']]) assert.ok(de(id).motivo === 'Está ' + sit + ' no Bling como Simples Nacional, e a empresa está no Lucro Presumido' && /^Não foi autorizada, então não tem o que cancelar: /.test(de(id).como_resolver), id + ' ' + JSON.stringify(de(id)));
  assert.ok(/^Saiu como/.test(de(9005).motivo) && /cancele a nota/.test(de(9005).como_resolver), 'a que está a caminho da SEFAZ pode valer');
  p.agora += 31 * 60000; p.sit = { 9001: { crt: '3', nf_situacao: 5 }, 9002: 5, 9003: { crt: '3', nf_situacao: 1 }, 9004: 4, 9005: 5 }; r = await p.roda();
  assert.deepStrictEqual([r.sairam, p.avisos(), p.nota(1).crt, p.nota(1).numero, p.nota(1).regime_avisado, p.conta()], [2, ['9002', '9004', '9005'], '3', 'N9001', undefined, [0, 3, 0, 0]], 'reenviada (ou corrigida) no regime certo: sai');
  assert.ok(/^Saiu como/.test(de(9002).motivo) && /cancele a nota/.test(de(9002).como_resolver), 'a rejeitada que foi autorizada errada agora se cancela');
  p.sit[9002] = { crt: '3', nf_situacao: 5 }; p.agora += 31 * 60000; const todos = p.atendidos; p.atendidos = []; p.completa = false; r = await p.roda(); assert.deepStrictEqual([r.sairam, p.nota(2).crt], [0, '1'], 'com a lista pela metade, espera: a nota guardada tem que ser trocada junto'); p.atendidos = todos; p.completa = true; p.sit[9002] = 5;
  /* (Codex #2816) a gravação que falha não perde o aviso: os dados certos primeiro no disco */
  p.grava = false; p.sit[9002] = { crt: '3', nf_situacao: 5 }; p.agora += 31 * 60000; r = await p.roda(); assert.deepStrictEqual([r.sairam, p.avisos(), p.nota(2).crt], [0, ['9002', '9004', '9005'], '1']); p.grava = true; p.agora += 31 * 60000; r = await p.roda(); assert.deepStrictEqual([r.sairam, p.avisos(), p.nota(2).crt], [1, ['9004', '9005'], '3']);
  /* (Codex #2816) o pedido ganhou outra nota: a que nunca valeu só sai com o Bling dizendo AGORA que continua sem valer, ou que foi apagada; a que valeu fica até ser cancelada */
  p.pedido(4, { crt: '3' }, { nf: { id: 9904 } }); p.pedido(5, { crt: '3' }, { nf: { id: 9905 } }); p.sit = { 9004: 5, 9005: 5 }; p.agora += 31 * 60000; r = await p.roda();
  assert.deepStrictEqual([r.sairam, p.avisos(), /cancele a nota/.test(de(9004).como_resolver), de(9004).detalhe, p.conta()], [0, ['9004', '9005'], true, 'pedido 125004 · emitida em 01/01/2027 às 22:12', [5, 0, 0, 0]], 'a rejeitada que foi autorizada depois não some: agora se cancela (e a contagem é só de quem está no checkout)');
  p.sit = { 9005: 5 }; p.agora += 31 * 60000; p.apagadas = ['9004', '9005']; r = await p.roda(); assert.deepStrictEqual([r.sairam, p.diretas], [0, []], 'a que valeu não sai por falta de resposta');
  const cl = empresa(MUDOU); cl.pedido(1, { crt: '1' }); cl.sit = { 9001: 5 }; await cl.roda(); cl.sit = { get 9001() { T.resolver(cl.d, 'regime:9001'); return 5; } }; cl.agora += 31 * 60000; await cl.roda(); assert.deepStrictEqual(cl.avisos(), [], 'o que o admin tirou enquanto o Bling respondia não volta');
  const a4 = empresa(MUDOU), novo = () => { for (const x of [1, 2, 3]) a4.pedido(x, { crt: '3' }, { nf: { id: 9900 + x } }); a4.agora += 31 * 60000; }; for (const x of [1, 2, 3]) a4.pedido(x, { crt: '1', nf_situacao: 4 }); a4.sit = { 9001: 4, 9002: 4, 9003: 4 }; await a4.roda(); assert.strictEqual(a4.avisos().length, 3);
  novo(); a4.sit = { 9001: 4 }; a4.apagadas = ['9002']; r = await a4.roda(); assert.deepStrictEqual([r.sairam, a4.avisos(), a4.diretas.sort(), a4.conta()], [2, ['9003'], ['/nfe/9002', '/nfe/9003'], [3, 0, 0, 0]], 'continua rejeitada: sai; apagada (404): sai; sem resposta (429): fica');

  /* ═══ 5. a empresa que não mudou, e a que não tem o regime configurado ═══ */
  const b = empresa([{ regime: 'simples', de: '2026-01' }]); b.pedido(1, { crt: '1' }); b.pedido(2, {}); b.pedido(3, { crt: '3' }); r = await b.roda();
  assert.deepStrictEqual([r, b.lidas, b.avisos()], [{ lidas: 0, erradas: 1, sairam: 0 }, [], ['9003']], 'no Simples: nenhuma leitura a mais, e a que saiu fora do Simples é acusada'); assert.ok(/Saiu como regime normal \(fora do Simples\), e a empresa está no Simples Nacional/.test(T.lista(b.d)[0].motivo));
  assert.deepStrictEqual(b.conta(), [1, 1, 0, 1], 'a guardada sem o regime, na empresa que não mudou, não se relê');
  const c = empresa(null); c.pedido(1, { crt: '1' }); c.pedido(2, {}); assert.deepStrictEqual([await c.roda(), c.lidas, c.avisos()], [{ lidas: 0, erradas: 0, sairam: 0 }, [], []]); assert.strictEqual(c.conta(), null);
  { const rc = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-comuns.js'), 'utf8'); assert.ok(rc.includes("travadas: l, regime: require('../nf-regime-vigia').estado(CACHE_DIR),"), 'a /nf-travadas diz o que foi conferido'); }

  /* o ciclo das três chama a vigia depois de guardar os dados das notas */
  const ciclo = fs.readFileSync(path.join(raiz, 'lib/checkout/ciclo-empresa.js'), 'utf8'), iC = ciclo.indexOf("require('../nf-regime-vigia').noCiclo({ CACHE_DIR, atendidos, completa: listaOk && listaCompleta && !(idsSemSerie || []).length, readJson, writeJson, dadosNFSimp, blingGet, pausa: () => sleep(PAUSA_MS), exigir: _exigirDona });");
  assert.ok(iC > ciclo.indexOf("writeJson(path.join(dir, 'nf-simp.json'), ds); simpNovos++;") && iC < ciclo.indexOf('let etqPdfNovos = 0;'));

  /* ═══ 6. a tela ═══ */
  const html = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/painel-galpao.html'), 'utf8'), corta = (x, y) => { const i = html.indexOf(x), j = html.indexOf(y, i); assert.ok(i >= 0 && j > i, x); return html.slice(i, j); };
  const peca = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/painel-regime-nf.js'), 'utf8'); assert.ok(require('../lib/checkout/painel/painel-galpao').renderizar(require('../good-checkout-offline/painel-marca')).split(peca).length === 2, 'a peça entra no painel, uma vez');
  const tela = async (admin, travadas) => { const el = { style: { display: 'none' }, innerHTML: '' }; await new Function('document', 'fetch', 'souAdmin', 'const botaoConsertoNF = () => "";\n' + corta('async function checarNFTravadas', 'setInterval(checarNFTravadas') + peca + 'return checarNFTravadas;')({ getElementById: () => el }, async () => ({ json: async () => ({ ok: true, total: travadas.length, travadas }) }), () => admin)(); return el; };
  const nota = (i) => Object.assign({}, T.lista(g.d).find((t) => t.nfe_id === '9001'), { nfe_id: String(i), numero: '0' + i }), ml = { nfe_id: '5', numero: '130031', motivo: 'CEP', como_resolver: 'cancele' };
  let h = await tela(true, [ml, nota(701)]);
  assert.ok(h.style.display === '' && /1 nota no regime errado — não despache\./.test(h.innerHTML) && /NF 0701<\/b> · pedido 125001 · emitida em 01\/01\/2027 às 22:12/.test(h.innerHTML) && /Saiu como Simples Nacional, e a empresa está no Lucro Presumido\./.test(h.innerHTML) && /Mude o regime da empresa no Bling/.test(h.innerHTML), h.innerHTML);
  assert.ok(h.innerHTML.indexOf('regime errado') < h.innerHTML.indexOf('NF 130031') && /1 nota fiscal travada — o Mercado Livre recusou/.test(h.innerHTML), 'vem antes dos outros avisos, e a do Mercado Livre continua a dela');
  assert.ok(h.innerHTML.includes("onclick=\"tirarNFTravada('regime:701','0701')\""), 'o admin tira');
  h = await tela(false, [nota(701)]); assert.ok(/regime errado/.test(h.innerHTML) && !/<button/.test(h.innerHTML), 'quem separa vê que não é pra despachar, sem o botão');
  h = await tela(true, [1, 2, 3, 4, 5, 6, 7, 8].map((i) => nota(700 + i))); assert.ok(/8 notas no regime errado/.test(h.innerHTML) && /… e mais 2/.test(h.innerHTML) && (h.innerHTML.match(/Já resolvi/g) || []).length === 6 && (h.innerHTML.match(/Mude o regime/g) || []).length === 1);
  h = await tela(true, [Object.assign(nota(1), { nfe_id: "7');x('", numero: '<i>9', detalhe: '<img src=x>', motivo: 'a & <b>', como_resolver: '<u>' })]); assert.ok(!/<img|<i>|<u>|onclick/.test(h.innerHTML) && /&lt;img src=x&gt;/.test(h.innerHTML), h.innerHTML);
  const nli = (i) => Object.assign({}, nl, { nfe_id: String(i), numero: '0' + i }); h = await tela(true, [nli(801), nota(701), ml]);
  assert.ok(h.innerHTML.indexOf('1 nota no regime errado') < h.innerHTML.indexOf('1 nota sem o regime conferido.') && h.innerHTML.indexOf('sem o regime conferido') < h.innerHTML.indexOf('NF 130031') && h.innerHTML.includes("tirarNFTravada('regime_nao_li:801','0801')\">Já conferi<") && (h.innerHTML.match(/margin-top:10px/g) || []).length === 2, h.innerHTML);
  const rj = (i) => Object.assign(nota(i), { como_resolver: 'Não foi autorizada X', motivo: 'Está rejeitada' }); h = await tela(true, [nota(701), rj(702), nota(703), rj(704)]);
  assert.deepStrictEqual(h.innerHTML.match(/NF \d+|Não foi autorizada X|Mude o regime/g), ['NF 0701', 'NF 0703', 'Mude o regime', 'NF 0702', 'NF 0704', 'Não foi autorizada X'], 'cada orientação embaixo das notas dela'); assert.ok(/4 notas no regime errado/.test(h.innerHTML));
  h = await tela(true, [nli(1), nli(2)]); assert.ok(/2 notas sem o regime conferido\./.test(h.innerHTML) && !/regime errado/.test(h.innerHTML) && !/margin-top:10px/.test(h.innerHTML));
  h = await tela(true, [ml]); assert.ok(!/regime/.test(h.innerHTML));
  console.log('ok — a nota que sai no regime errado vira aviso vermelho no checkout, de qualquer canal; relê as guardadas antes, sem gastar cota à toa; e sai quando é cancelada');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
