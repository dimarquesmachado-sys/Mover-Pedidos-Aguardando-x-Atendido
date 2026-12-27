'use strict';
/* 🤖 O VENDEDOR PILOTO EM SIMULAÇÃO (27/12/2026), com o código de produção. O sim do dono foi pra "só escrevendo propostas no painel, sem mudar preço, promoção nem Ads".
   A: cada proposta e a hora de NÃO propor · B: o que não se sabe é dito · C: as respostas · D: as rotas · E: a tela · F: a madrugada */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const V = require('../lib/vendedor-simulacao'), LA = require('../lib/ml-anuncios-leitura'), PR = require('../lib/ml-promocoes-leitura'), AC = require('../lib/ads-coleta'), P = require('../lib/agentes-painel'), ROTAS = require('../lib/checkout/rotas-agentes');
const agora = Date.parse('2026-12-27T10:00:00-03:00'), dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sim-')); dirs.push(d); return d; };
const poe = (d, a, o) => { const x = path.join(d, a); fs.mkdirSync(path.dirname(x), { recursive: true }); fs.writeFileSync(x, typeof o === 'string' ? o : JSON.stringify(o)); };
const readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } };
const dia = (n) => new Date(agora - n * 864e5).toISOString().slice(0, 10), tarifa = (p) => ({ listing_type_id: 'gold_special', sale_fee_amount: Math.round(p * 10) / 100, sale_fee_details: { percentage_fee: 10, fixed_fee: 0 } });
const an = (n, preco, o) => Object.assign({ id: 'MLB1000' + n, titulo: 'Produto ' + n, categoria: 'MLB1', tipo: 'gold_special', logistica: 'cross_docking', frete_gratis: preco >= 79, flex: false, foto: null, skus: ['S' + n], sem_sku: 0, estoque: 20, preco, preco_cheio: null }, o);
/* 1: no lucro, vendeu ontem · 2: prejuízo no preço · 3: na promoção, abaixo; o cheio paga · 4: no lucro e parado · 5: no lucro, vendeu ontem, o ML ajuda · 6: gasta em Ads e não vende · 7: sem custo · 8: perto de R$ 79 */
const ADS = [an(1, 200), an(2, 50), an(3, 100, { preco_cheio: 150 }), an(4, 200), an(5, 200), an(6, 200), an(7, 200), an(8, 70)];
const CUSTO = { S1: 80, S2: 40, S3: 60, S4: 80, S5: 80, S6: 80, S8: 60 };
const it = (n, status, price, o) => Object.assign({ id: 'MLB1000' + n, status, price, original_price: 200 }, o);
const PROMOS = [{ id: 'P-MLB1', type: 'SMART', name: 'Verão', status: 'started', finish_date: '2027-01-11T02:00:00Z', anuncios: [it(1, 'candidate', 180, { meli_percentage: 0 }), it(3, 'started', 100), it(4, 'candidate', 170, { meli_percentage: 0 }), it(5, 'candidate', 180, { meli_percentage: 5 }), it(2, 'candidate', 45, { meli_percentage: 9 })] },
  { id: 'P-MLB2', type: 'SMART', name: 'Acabou', status: 'started', finish_date: '2026-12-20T02:00:00Z', anuncios: [it(4, 'candidate', 190, { meli_percentage: 30 })] }, { id: 'P-MLB3', type: 'VOLUME', name: 'Leve 3', status: 'started', anuncios: [it(4, 'candidate', 195, { meli_percentage: 30 })] }];
const met = (cost, un) => ({ cost, clicks: 10, direct_units_quantity: un, direct_amount: un * 200, indirect_amount: 0 });
function montada(o) {
  const x = Object.assign({ anuncios: ADS, promos: PROMOS, piso: 20, diaFoto: dia(0), diaPromo: dia(0), adsDias: 30, ultimoGasto: 0 }, o), d = pasta(), t = {}, ultimas = Object.fromEntries(x.anuncios.map((a) => [a.skus[0], ['S4', 'S6'].includes(a.skus[0]) ? dia(40) : dia(1)]));
  for (const a of x.anuncios) { t[LA.chaveTarifa(a)] = tarifa(a.preco); t[LA.chaveTarifa(a, 'self_service')] = tarifa(a.preco); }
  if (x.diaFoto) poe(d, path.join(LA.PASTA, x.diaFoto + '.json'), { dia: x.diaFoto, lido_em: x.diaFoto + 'T08:00:00Z', site: 'MLB', nivel: '5_green', anuncios: x.anuncios, tarifas: t, pesos: Object.fromEntries(x.anuncios.flatMap((a) => a.skus).map((s) => [s, { peso_g: 1000, vendas: 3, de_acordo: 3, tabela: 'comum' }])), fretes: {}, ultimas, nao_lidos: [] });
  if (x.diaPromo) poe(d, path.join(PR.PASTA, x.diaPromo + '.json'), { dia: x.diaPromo, lido_em: x.diaPromo + 'T08:00:00Z', promocoes: x.promos });
  for (let i = 0; i < x.adsDias; i++) poe(d, path.join(AC.PASTA, dia(2 + i) + '.json'), { dia: dia(2 + i), campanhas: [], grupos: [{ campanha: '1', ad_group_id: 'g6', metricas: met(i < x.ultimoGasto ? 0 : 3, 0) }, { campanha: '1', ad_group_id: 'g1', metricas: met(1, 1) }] });
  poe(d, path.join(AC.PASTA, 'mapa-grupos.json'), { itens: { MLB10006: { em: new Date(agora).toISOString(), grupos: ['g6'] }, MLB10001: { em: new Date(agora).toISOString(), grupos: ['g1'] } } });
  poe(d, '_custos.json', Object.fromEntries(Object.entries(x.custo || CUSTO).map(([k, v]) => [k, { custo: v }]))); poe(d, '_config-fiscal.json', { aliquotas: { '2026-12': 10 }, flex: { ml: 12 } });
  if (x.piso != null) require('../lib/agente-preco-config').gravarMinima(d, { empresa: 'ambtotal', pct: x.piso, rs: 0 });
  return d;
}
const pensar = (d, o) => V.pensar(Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora }, o)), de = (s, n) => { const p = s.propostas.find((x) => x.anuncio === 'MLB1000' + n); return p ? [p.tipo, p.para] : null; };
const so = (n, o) => montada(Object.assign({ anuncios: ADS.filter((a) => a.id === 'MLB1000' + n) }, o));

(async () => {
  /* ═══ A ═══ */
  const d = montada(), s = pensar(d);
  assert.deepStrictEqual([s.analisados, s.avisos.length, s.propostas.map((p) => [p.anuncio.slice(-1), p.tipo, p.para])], [8, 1, [['2', 'subir_preco', null], ['8', 'subir_preco', null], ['6', 'tirar_ads', null], ['3', 'sair_promo', 150], ['4', 'entrar_promo', 170], ['5', 'entrar_promo', 180]]], 'a promoção sem a mínima, a que acabou, a de quantidade e a sem motivo não entram');
  const m = (n) => s.propostas.find((p) => p.anuncio === 'MLB1000' + n).motivo;
  assert.ok(/lucro de R\$\s-8,45 \(-16,9%\), abaixo da mínima de 20%\. Não achei .*mesmo subindo 50%/.test(m(2)) && /abaixo de R\$ 79; dali pra cima/.test(m(8)), m(2) + m(8)); assert.ok(/a R\$\s100,00, lucro de R\$\s3,15 \(3,2%\).*a R\$\s150,00, lucro de R\$\s38,65 \(25,8%\)/.test(m(3)), m(3));
  assert.ok(/Não vende no ML há 40 dias, com 20 em estoque\. Na oferta, lucro de R\$\s34,65 \(20,4%\); hoje, lucro de R\$\s55,55 \(27,8%\)\. Acaba em 10\/01/.test(m(4)), m(4)); assert.ok(/^O Mercado Livre paga R\$\s10,00 dos R\$\s20,00 do desconto \(fora da conta abaixo\)\. .*Pra dar o mesmo lucro total, precisa vender 31% mais\./.test(m(5)) && !/mesmo lucro total/.test(m(4)) && /fora dela.*Mais caro pode vender menos: vendendo até 91% menos, o lucro total não cai\./i.test(m(3)) && /Em 30 dias gastou R\$\s90,00 e não vendeu nada pelo Ads/.test(m(6)));
  /* o preço que paga: o 1º terminado em ,90 acima do de hoje, com a conta da aba Promoções */
  { const x = pensar(so(3, { piso: 20, promos: [], anuncios: [an(3, 100)] })).propostas[0]; assert.strictEqual(x.tipo, 'subir_preco'); const PM = require('../lib/ml-promocoes-margem'), c = (p) => PM.contaNoPreco({ empresa: 'ambtotal', CACHE_DIR: so(3, { anuncios: [an(3, 100)] }), readJson, agora, anuncio: 'MLB10003', preco: p }).sobra_pct; assert.ok(/\.9$/.test(String(x.para)) && c(x.para) >= 20 && c(Math.round((x.para - 1) * 100) / 100) < 20, JSON.stringify(x)); }
  assert.strictEqual(V.precoQuePaga(50, (c) => c.ok, () => ({ ok: false })), null); assert.strictEqual(V.precoQuePaga(50.9, (c) => c.ok, () => ({ ok: true, sobra_pct: 5 })).preco, 51.9, 'nunca o mesmo preço');
  /* a 1ª rodada de verdade (27/12): o ML pagava 0,6% num desconto de 3%, e 0,7% num de 26%. Isso não é motivo; metade do desconto é */
  { const com = (preco, pct) => de(pensar(montada({ anuncios: [ADS[4]], promos: [Object.assign({}, PROMOS[0], { anuncios: [it(5, 'candidate', preco, { meli_percentage: pct })] })] })), 5); assert.deepStrictEqual([com(194, 0.6), com(180, 4.9), com(180, 5), com(180, 10.1)], [null, null, ['entrar_promo', 180], ['entrar_promo', 180]]); }
  /* o empate: o par mais apertado manda; onde não há essa conta, null */
  { const x = (...l) => l.map(([antes, depois]) => ({ antes, depois })), K = V.podeCair, G = V.precisaCrescer; assert.deepStrictEqual([K(x([3.13, 7.54])), K(x([13.78, 17.45], [15.53, 19.2])), K(x([5, 10], [-1, 3])), K(x([-1, 3])), K(x([5, 5])), K(x([5, 10], [5, 4])), K(x([100, 100.5])), K([])], [58, 19, 50, null, null, null, null, null]);
    assert.deepStrictEqual([G(x([70.59, 39.11])), G(x([70.59, 39.11], [85.74, 41])), G(x([10, 0])), G(x([5, 5])), G([])], [81, 110, null, null, null]);
    const c = (o) => Object.assign({ sobra: 10, logistica: 'Coleta', flex: { ok: true, de: 4, ate: 8 } }, o), q = { sobra: 12, flex: { de: 6, ate: 10 } }, P2 = (a, b) => V.pares(a, b).map((p) => [p.antes, p.depois]);
    assert.deepStrictEqual([P2(c(), q), P2(c({ flex: { ok: true, de: 4, ate: null } }), { sobra: 12, flex: { de: 6, ate: null } }), P2(c(), { sobra: 12, flex: null }), P2(c({ flex: { ok: false } }), q), P2(c({ logistica: 'Flex' }), q), P2(c(), Object.assign({ variacoes: 2 }, q)), P2(c(), Object.assign({ variacoes: 1 }, q)).length], [[[10, 12], [4, 6], [8, 10]], [[10, 12], [4, 6], [4, 6]], [[10, 12]], [], [[10, 12]], [], 3]);
    const v = pensar(montada({ anuncios: [an(3, 100, { skus: ['S3', 'S9'] })], custo: { S3: 60, S9: 10 }, promos: [] })).propostas[0]; assert.ok(v.para > 100 && /quanto, não dá pra saber antes\.$/.test(v.motivo), 'duas variações de custo diferente: não promete o empate. ' + v.motivo); }
  /* abaixo de R$ 79 a conta do Flex no preço novo não se sabe: diz a de hoje e que falta a nova */
  { const c = montada({ anuncios: [an(8, 60, { flex: true })], custo: { S8: 36 } }), f = path.join(c, LA.PASTA, dia(0) + '.json'), j = readJson(f); j.tarifas[LA.chaveTarifa(j.anuncios[0], 'self_service')] = { listing_type_id: 'gold_special', sale_fee_amount: 13.75, sale_fee_details: { percentage_fee: 10, fixed_fee: 7.75 } }; poe(c, path.join(LA.PASTA, dia(0) + '.json'), j);
    const x = pensar(c).propostas[0]; assert.strictEqual(x.tipo, 'subir_preco'); assert.ok(x.para > 60 && /No Flex, hoje, de R\$\s[\d,-]+ a R\$\s[\d,-]+ \(pela distância\); no preço novo ainda não dá pra saber\. Mais caro pode vender menos: vendendo até \d+% menos, o lucro total não cai \(fora do Flex\)\./.test(x.motivo), x.motivo);
    const y = pensar(montada({ anuncios: [an(3, 100, { flex: true })], custo: { S3: 50 }, promos: [] })).propostas[0]; assert.ok(/ No Flex, R\$\s[\d,]+\. Mais caro .*não cai\.$/.test(y.motivo), y.motivo); }
  /* fora da promoção também não paga: não adianta sair */
  assert.strictEqual(de(pensar(so(3, { anuncios: [an(3, 100, { preco_cheio: 101 })] })), 3)[0], 'subir_preco');
  /* uma por anúncio; o resto é dito */
  { const x = pensar(montada({ anuncios: [an(6, 50), an(1, 200)], custo: { S6: 40, S1: 80 } })).propostas.find((p) => p.anuncio === 'MLB10006'); assert.deepStrictEqual([x.tipo, x.depois], ['subir_preco', ['tirar do Ads']]); }
  /* não entra: sem estoque, prejuízo no Flex, já dentro de outra, oferta mais cara que hoje, com variações */
  const entra = (a, p) => de(pensar(montada({ anuncios: [a], promos: p || PROMOS })), 4);
  assert.deepStrictEqual([entra(ADS[3]), entra(an(4, 200, { estoque: 0 })), entra(an(4, 200, { estoque: null })), entra(an(4, 170)), entra(ADS[3], PROMOS.concat({ id: 'P-MLB9', type: 'DEAL', name: 'x', status: 'started', anuncios: [it(4, 'pending', 150)] }))], [['entrar_promo', 170], null, null, null, null]);
  assert.strictEqual(entra(ADS[3], [Object.assign({}, PROMOS[0], { anuncios: [it(4, 'candidate', 120, { meli_percentage: 9 })] })]), null, 'a oferta não paga a mínima, mesmo com a ajuda do ML');
  { const caro = (motoboy) => { const c = montada({ anuncios: [an(4, 200, { flex: true })] }); poe(c, '_config-fiscal.json', { aliquotas: { '2026-12': 10 }, flex: { ml: motoboy } }); return de(pensar(c), 4); }; assert.deepStrictEqual([caro(12), caro(40), caro(120)], [['entrar_promo', 170], null, null], 'no Flex abaixo da mínima, ou no prejuízo: não propõe'); }
  /* o que só entrega pelo Flex tem a conta do Flex */
  { const f = (preco) => pensar(montada({ anuncios: [an(4, preco, { logistica: 'self_service' })], custo: { S4: 60 } })); const x = f(100); assert.deepStrictEqual([de(x, 4)[0], x.avisos], ['subir_preco', []]); assert.ok(de(x, 4)[1] > 100 && de(f(200), 4)[0] === 'entrar_promo', JSON.stringify(x)); }
  /* a mínima de 0% é uma mínima; a em reais também conta */
  { const x = pensar(montada({ piso: 0 })); assert.deepStrictEqual([de(x, 2)[0], x.avisos.some((a) => /Falta a margem/.test(a))], ['subir_preco', false]); const c = montada(); require('../lib/agente-preco-config').gravarMinima(c, { empresa: 'ambtotal', pct: 20, rs: 40 }); const y = pensar(c); assert.deepStrictEqual([de(y, 4), de(y, 5)], [null, ['entrar_promo', 180]]); assert.ok(/mínima de 20% ou R\$\s40,00/.test(y.propostas.find((p) => p.anuncio === 'MLB10002').motivo)); }
  /* quem já parou de gastar em Ads não é proposto de novo; quem se paga também não */
  assert.deepStrictEqual([de(pensar(montada({ ultimoGasto: 3 })), 6), de(s, 1)], [null, null]);

  /* ═══ B ═══ */
  const diz = (o) => { const x = pensar(montada(o)); return [x.propostas.map((p) => p.tipo).filter((t, i, l) => l.indexOf(t) === i), x.avisos.join(' ')]; };
  { const [t, a] = diz({ diaFoto: dia(2) }); assert.deepStrictEqual(t, []); assert.ok(/anúncios é do dia 25\/12: sem uma de hoje ou de ontem/.test(a), a); } assert.ok(/ainda não foram lidos/.test(diz({ diaFoto: null })[1]));
  { const [t, a] = diz({ diaPromo: dia(3) }); assert.deepStrictEqual(t, ['subir_preco', 'tirar_ads']); assert.ok(/promoções é do dia 24\/12/.test(a)); }
  { const [t, a] = diz({ piso: null }); assert.deepStrictEqual(t, ['tirar_ads']); assert.ok(/Falta a margem mínima/.test(a)); }
  { const [t, a] = diz({ adsDias: 5 }); assert.ok(!t.includes('tirar_ads') && /só 5 de 30 dias lidos/.test(a), a); }
  assert.strictEqual(de(s, 7), null, 'sem custo não há conta: nada é proposto'); assert.ok(/^1 anúncio está sem conta/.test(s.avisos[0]), s.avisos[0]);

  /* ═══ C ═══ */
  const op = { empresa: 'ambtotal', CACHE_DIR: d, readJson, agora }; assert.deepStrictEqual([V.paraTela(op).dia, V.paraTela(op).esperando], [null, 0]);
  V.rodar(op); let t = V.paraTela(op); assert.deepStrictEqual([t.dia, t.analisados, t.esperando, t.placar], ['2026-12-27', 8, 6, { sim: 0, nao: 0 }]);
  const chave = t.propostas[4].chave, r = (resposta, o) => V.responder(Object.assign({ chave, de: 200, para: 170, resposta, quem: 'diego' }, op, o));
  t = r('sim'); assert.deepStrictEqual([t.propostas[4].resposta, t.esperando, t.placar], ['sim', 5, { sim: 1, nao: 0 }]); t = r('nao'); assert.deepStrictEqual([t.esperando, t.placar], [5, { sim: 0, nao: 1 }], 'mudou de ideia: conta uma vez'); t = r(''); assert.deepStrictEqual([t.esperando, t.placar], [6, { sim: 0, nao: 0 }]); r('nao');
  V.rodar(op); assert.strictEqual(V.paraTela(op).esperando, 5, 'a mesma proposta amanhã não pergunta de novo'); assert.strictEqual(V.paraTela(Object.assign({}, op, { agora: agora + 31 * 864e5 })).esperando, 6);
  { const arq = path.join(d, V.PASTA, '2026-12-27.json'), f = readJson(arq); f.propostas[4].para = 165; poe(d, path.join(V.PASTA, '2026-12-27.json'), f); assert.strictEqual(V.paraTela(op).esperando, 6, 'outro preço é outra proposta'); assert.throws(() => r('sim'), (e) => e.status === 409, 'o clique no preço antigo não vale pro novo'); V.rodar(op); }
  for (const [o, st] of [[{ resposta: 'talvez' }, 400], [{ chave: 'x' }, 409], [{ para: 160 }, 409], [{ de: 190 }, 409], [{ para: null }, 409], [{ empresa: 'girassol' }, 403]]) assert.throws(() => r('sim', o), (e) => e.status === st);
  poe(d, path.join(V.PASTA, '_respostas.json'), '{quebrado'); assert.throws(() => r('sim'), (e) => e.status === 500); assert.ok(/não deu pra ler/.test(V.paraTela(op).avisos.join(' ')) && fs.readFileSync(path.join(d, V.PASTA, '_respostas.json'), 'utf8') === '{quebrado', 'não grava por cima'); fs.unlinkSync(path.join(d, V.PASTA, '_respostas.json'));
  for (const e of ['girassol', 'good', '', null]) { assert.strictEqual(V.autorizada(e), false); assert.throws(() => V.rodar(Object.assign({}, op, { empresa: e }))); assert.deepStrictEqual(V.paraTela(Object.assign({}, op, { empresa: e })).propostas, []); }
  process.env.VENDEDOR_SIMULACAO = 'desligada'; assert.strictEqual(V.autorizada('ambtotal'), false); delete process.env.VENDEDOR_SIMULACAO;

  /* ═══ D ═══ */
  const antes = process.env.ADMIN_KEY; process.env.ADMIN_KEY = 'chave-do-teste'; const rede = [], fx = global.fetch; global.fetch = (...a) => { rede.push(a[0]); throw new Error('rede'); }; const X = pasta();
  const faz = (empresa, dir) => { const rota = ROTAS.criar({ prefixo: '/amb', marca: { LOGO: '/l.png', PREFIXO: '/amb', NOME: 'AMBTotal' }, CACHE_DIR: dir, readJson, empresa, agora: () => agora, json: (q, st, o) => { q.st = st; q.o = o; }, validarSessao: (c) => (c ? { nome: c } : null), souAdmin: (q) => q === 'diego', lerChaveAdmin: (q) => q.headers['x-admin-key'] || '' });
    return async (cam, h, met2) => { const res = { writeHead(a) { this.st = a; }, end(b) { this.b = b; } }; res.foi = await rota({ method: met2 || 'POST', headers: Object.assign({ host: 'x' }, h) }, res, new URL('http://x/amb' + cam), met2 || 'POST'); return res; }; };
  const pede = faz('ambtotal', d), D = { cookie: 'diego' }, resp = '/agentes-proposta?resposta=sim&de=200&para=170&chave=' + encodeURIComponent(chave);
  for (const c of ['/agentes-simular', resp]) { for (const h of [{}, { cookie: 'lucas' }, { 'x-admin-key': 'errada' }]) assert.strictEqual((await pede(c, h)).st, 404); assert.strictEqual((await pede(c, { cookie: 'diego', origin: 'http://outro' })).st, 403, 'de outro site não'); assert.strictEqual((await pede(c, D, 'GET')).foi, false); }
  { const a = await pede('/agentes-simular', D), b = await pede(resp, D); assert.deepStrictEqual([a.st, a.o.simulacao.propostas.length, b.st, b.o.simulacao.esperando], [200, 6, 200, 5]); assert.strictEqual(V.respostas(d).pop().quem, 'diego'); assert.strictEqual((await pede('/agentes-proposta?resposta=x&chave=y', D)).st, 400); }
  assert.strictEqual((await faz('good', X)('/agentes-simular', D)).st, 403); assert.deepStrictEqual([(await pede('/agentes-margem-ler', D)).foi, fs.readdirSync(X), rede], [false, [], []], 'as outras ações seguem pra quem é dono delas; nada vai pra rede');
  { const l = (await pede('/agentes-ler', D, 'GET')).o; assert.deepStrictEqual([l.agentes.find((a) => a.id === 'piloto').estado, l.agentes.find((a) => a.id === 'piloto').falta, l.atencoes.find((a) => a.onde === 'propostas').vai], ['trabalhando', null, { aba: 'propostas' }]); assert.ok(/olhou 8 anúncios e escreveu 6 propostas/.test(l.agentes.find((a) => a.id === 'piloto').detalhe));
    assert.deepStrictEqual([P.montar({ empresa: 'good', CACHE_DIR: X, readJson, agora }).agentes.find((a) => a.id === 'piloto').estado], ['esperando']); }
  assert.ok(!/fetch\(|garantirToken\w*\(|https?:\/\/api/.test(fs.readFileSync(path.join(__dirname, '../lib/vendedor-simulacao.js'), 'utf8')), 'a peça não tem como chamar o Mercado Livre');

  /* ═══ E ═══ */
  { const js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec((await pede('/agentes', D, 'GET')).b)[1], el = {}, ouve = {}, pediu = []; let falha = null; new vm.Script(js);
    const doc = { getElementById: (i) => el[i] || (el[i] = { id: i, value: '', innerHTML: '', addEventListener() {} }), querySelectorAll: () => [], addEventListener: (a, f) => { (ouve[a] = ouve[a] || []).push(f); } }, folga = async () => { for (let i = 0; i < 12; i++) await new Promise((y) => setImmediate(y)); };
    const manda = async (a, alvo) => { for (const f of ouve[a]) f({ target: Object.assign({ dataset: {} }, alvo) }); await folga(); }, clica = (o) => manda('click', { closest: () => Object.assign({ dataset: {} }, o) });
    new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js)(doc, { search: '', pathname: '/' }, {}, async (u, o) => { const c = u.replace(/^.*(?=\/agentes)/, ''); pediu.push(o.method + ' ' + c); if (/fatura/.test(c)) return { status: 200, json: async () => ({ ok: true, disponivel: false, motivo: 'x' }) }; if (falha && o.method === 'POST') return { status: 409, json: async () => ({ ok: false, erro: falha }) }; const q = await pede(c, D, o.method); return { status: q.st, json: async () => JSON.parse(JSON.stringify(q.o)) }; }, () => 1, () => {});
    await folga(); assert.ok(/5 propostas do Vendedor Piloto esperam/.test(el.vista.innerHTML)); await clica({ dataset: { aba: 'propostas' } }); const h = el.vista.innerHTML;
    assert.ok(/nada muda no Mercado Livre/.test(h) && /você concordou com 1 de 1/.test(h) && /Esperando <b>5<\/b>/.test(h) && !/undefined|NaN|null/.test(h.replace(/<[^>]*>/g, '')), h.slice(0, 900)); assert.deepStrictEqual([(h.match(/class="lin s"/g) || []).length, (h.match(/data-opina="sim"/g) || []).length], [6, 5]);
    const ids = () => [...el.listaP.innerHTML.matchAll(/_JM"[^>]*>MLB1000(\d)/g)].map((x) => x[1]).join('');
    await clica({ dataset: { verP: 'sim' } }); assert.strictEqual(ids(), '4'); await clica({ dataset: { verP: '' } }); await manda('change', { id: 'sTipo', value: 'subir_preco' }); assert.strictEqual(ids(), '28'); await manda('change', { id: 'sTipo', value: '' }); await manda('change', { id: 'sOrdem', value: 'nome-' }); assert.strictEqual(ids(), '865432'); await manda('change', { id: 'sOrdem', value: 'urg+' }); assert.strictEqual(ids(), '286345');
    await manda('input', { id: 'sBusca', value: 's5' }); assert.strictEqual(ids(), '5'); await manda('input', { id: 'sBusca', value: '' });
    const c5 = V.paraTela(op).propostas[5].chave; assert.ok(el.listaP.innerHTML.includes('data-chave="' + c5 + '" data-de="200" data-para="180"')); await clica({ dataset: { opina: 'nao', chave: c5, de: '200', para: '180' } }); assert.ok(pediu.includes('POST /agentes-proposta?chave=' + encodeURIComponent(c5) + '&de=200&para=180&resposta=nao') && /Você não concordou/.test(el.listaP.innerHTML) && /Discordei <b>1<\/b>/.test(el.verP.innerHTML));
    falha = 'esta proposta mudou: atualize a página'; await clica({ dataset: { opina: 'sim', chave: c5 } }); assert.ok(/Esta proposta mudou: atualize a página\./.test(el.vista.innerHTML)); falha = null; await clica({ id: 'simular' }); assert.ok(pediu.includes('POST /agentes-simular') && !/Simulando…/.test(el.vista.innerHTML)); }
  global.fetch = fx; if (antes === undefined) delete process.env.ADMIN_KEY; else process.env.ADMIN_KEY = antes;

  /* ═══ F ═══ a leitura da madrugada chama a simulação no fim; ela falhar não derruba a leitura */
  { const c = montada({ diaFoto: null }), foto = readJson(path.join(d, LA.PASTA, '2026-12-27.json')), item = (a) => ({ id: a.id, title: a.titulo, status: 'active', category_id: 'MLB1', listing_type_id: 'gold_special', shipping: { logistic_type: 'cross_docking', free_shipping: true, tags: [] }, thumbnail: null, attributes: [{ id: 'SELLER_SKU', value_name: a.skus[0] }], variations: [], available_quantity: 20 });
    const fetch = async (url) => { const u = new URL(url), p = u.pathname; const o = p === '/users/me' ? { id: 7, site_id: 'MLB', seller_reputation: { level_id: '5_green' } } : /items\/search/.test(p) ? { results: foto.anuncios.map((a) => a.id), paging: { total: 8 } } : p === '/items/bulk' ? foto.anuncios.map((a) => ({ body: item(a) })) : /sale_price/.test(p) ? { amount: foto.anuncios.find((a) => p.includes(a.id)).preco, currency_id: 'BRL' } : /listing_prices/.test(p) ? tarifa(+u.searchParams.get('price')) : null; return { status: o ? 200 : 404, json: async () => o || {} }; };
    const le = () => LA.fotoDoDia({ empresa: 'ambtotal', CACHE_DIR: c, garantirTokenML: async () => 't', fetch, dorme: async () => {}, agora, vendas: async () => ({ ok: true, linhas: [] }) });
    await le(); assert.deepStrictEqual([V.paraTela(Object.assign({}, op, { CACHE_DIR: c })).dia, V.paraTela(Object.assign({}, op, { CACHE_DIR: c })).analisados], ['2026-12-27', 8]);
    const rodar = V.rodar, erro = console.error; V.rodar = () => { throw new Error('quebrou'); }; console.error = () => {}; try { assert.ok(/8 anúncio/.test(await le())); } finally { V.rodar = rodar; console.error = erro; } }

  for (const x of dirs) fs.rmSync(x, { recursive: true, force: true });
  console.log('ok — o Vendedor Piloto em simulação: propõe só com motivo e com a conta fechada, diz o que não olhou, guarda a resposta do dono, e não tem como mexer no Mercado Livre');
})().catch((e) => { console.error('FALHOU: ' + (e && e.stack || e)); process.exit(1); });
