'use strict';
/* 28/12/2026 — o custo do kit que acabou de nascer (lib/checkout/custo-do-kit-na-hora), pela conta e pela rota da calculadora da Esteira
   (lib/checkout/rotas-margem-produto), nas três empresas. O caso do dono: K10G a K50G, "falta custo" em tudo, com o K5G a R$ 1,27. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const KIT = require('../lib/checkout/custo-do-kit-na-hora'), ROTA = require('../lib/checkout/rotas-margem-produto');

const comp = (id, q, mais) => Object.assign({ produto: { id }, quantidade: q }, mais);
const PRODUTOS = {
  5: { id: 5, codigo: 'K5G', situacao: 'A', fornecedor: { precoCusto: 9.99 } },
  40: { id: 40, codigo: 'K40G', situacao: 'A', fornecedor: { precoCusto: 3.33 }, estrutura: { componentes: [comp(5, 8)] } },
  50: { id: 50, codigo: 'K50G', situacao: 'A', estrutura: { componentes: [comp(5, 10)] } },
  60: { id: 60, codigo: 'MISTO', situacao: 'A', estrutura: { componentes: [comp(5, 2), comp(61, 3), comp(62, 1)] } },
  61: { id: 61, codigo: 'PARAFUSO', situacao: 'A', fornecedor: { precoCusto: 0.1 } },
  62: { id: 62, codigo: 'NAMAO', situacao: 'A', fornecedor: { precoCusto: 77 } },
  70: { id: 70, codigo: 'FURADO', situacao: 'A', fornecedor: { precoCusto: 4 }, estrutura: { componentes: [comp(5, 1), comp(71, 1)] } },
  71: { id: 71, codigo: 'SEMCUSTO', situacao: 'A' },
  80: { id: 80, codigo: 'SIMPLES', situacao: 'A' },
  90: { id: 90, codigo: 'SEMQTD', situacao: 'A', estrutura: { componentes: [comp(5, 0)] } },
  95: { id: 95, codigo: 'ENORME', situacao: 'A', estrutura: { componentes: Array.from({ length: 31 }, () => comp(5, 1)) } },
  97: { id: 97, codigo: 'KDEKIT', situacao: 'A', estrutura: { componentes: [comp(40, 2)] } },
  /* (Codex, #2273) o kit de dentro sem custo no componente, com fornecedor próprio; camadas demais; muitos componentes; o barato de quatro casas */
  100: { id: 100, codigo: 'FORA', situacao: 'A', estrutura: { componentes: [comp(101, 2)] } }, 101: { id: 101, codigo: 'DENTRO', situacao: 'A', fornecedor: { precoCusto: 3.33 }, estrutura: { componentes: [comp(71, 4)] } },
  102: { id: 102, codigo: 'N1', situacao: 'A', estrutura: { componentes: [comp(103, 1)] } }, 103: { id: 103, codigo: 'N2', situacao: 'A', estrutura: { componentes: [comp(104, 3)] } }, 104: { id: 104, codigo: 'N3', situacao: 'A', estrutura: { componentes: [comp(5, 2)] } }, 105: { id: 105, codigo: 'N0', situacao: 'A', estrutura: { componentes: [comp(102, 1)] } },
  106: { id: 106, codigo: 'GIRA', situacao: 'A', estrutura: { componentes: [comp(106, 1)] } }, 107: { id: 107, codigo: 'CEM', situacao: 'A', estrutura: { componentes: [comp(108, 100)] } }, 108: { id: 108, codigo: 'ARRUELA', situacao: 'A' },
  110: { id: 110, codigo: 'MUITOS', situacao: 'A', estrutura: { componentes: [comp(111, 1), comp(112, 1)] } }, 111: { id: 111, codigo: 'M1', situacao: 'A', estrutura: { componentes: Array.from({ length: 25 }, (_, n) => comp(200 + n, 1)) } }, 112: { id: 112, codigo: 'M2', situacao: 'A', estrutura: { componentes: Array.from({ length: 25 }, (_, n) => comp(300 + n, 1)) } },
  ...Object.fromEntries([200, 300].flatMap((b) => Array.from({ length: 25 }, (_, n) => [b + n, { id: b + n, codigo: 'P' + (b + n), situacao: 'A', fornecedor: { precoCusto: 1 } }]))),
  98: { id: 98, codigo: 'SEIS', situacao: 'A', estrutura: { componentes: [1, 2, 3, 4, 5, 6].map((n) => comp(5, n)) } },
};
const custoDe = (banco) => (s) => { const k = Object.keys(banco).find((x) => x.toUpperCase() === s.toUpperCase()); return k ? banco[k].custo : null; };   /* a rota manda a conta do dashboard */
const BANCO = () => ({ K5G: { id: 5, custo: 1.27 }, namao: { custo: 2, manual: true } });
/* o Bling de mentira: a busca por código e o cadastro; `ruim(q)` devolve a falha daquela consulta */
function bling(ruim) {
  const pediu = [];
  const get = async (q) => { pediu.push(q); const f = ruim && ruim(q); if (f === 'lança') throw new Error('rede'); if (f !== undefined && f !== null && f !== false) return f;
    const m = q.match(/codigo=([^&]+)/); if (m) { const c = decodeURIComponent(m[1]).toUpperCase(); return { ok: true, data: { data: Object.values(PRODUTOS).filter((p) => p.codigo === c).map((p) => ({ id: p.id, codigo: p.codigo, situacao: p.situacao })) } }; }
    const p = PRODUTOS[q.split('/').pop()]; return p ? { ok: true, data: { data: p } } : { ok: false, status: 404 }; };
  return { get, pediu };
}

(async () => {
  const um = async (sku, o) => { const b = bling(o && o.ruim), k = KIT.criar(o); return { r: await k.deSku({ sku, blingGet: b.get, banco: (o && o.banco) || BANCO(), custoDe: (o && o.custoDe) || custoDe((o && o.banco) || BANCO()) }), pediu: b.pediu, k, b }; };

  /* o caso do dono */
  { const x = await um('K40G'); assert.deepStrictEqual(x.r, { valor: 10.16, fonte: 'a soma dos componentes do kit (8 × K5G)' }, '8 × 1,27; o fornecedor do próprio kit (3,33) e o do cadastro do K5G (9,99) não entram'); assert.strictEqual(x.pediu.length, 2, 'duas consultas: ' + x.pediu);
    assert.strictEqual((await um('K50G')).r.valor, 12.7); assert.strictEqual((await um('k40g')).r.valor, 10.16, 'SKU digitado em minúsculas'); }
  /* o custo do dashboard, o do cadastro e o lançado à mão (só pelo SKU, noutra caixa) no mesmo kit */
  { const x = await um('MISTO'); assert.deepStrictEqual(x.r, { valor: 4.84, fonte: 'a soma dos componentes do kit (2 × K5G + 3 × PARAFUSO + 1 × NAMAO)' }, '2,54 + 0,30 + 2,00: o custo à mão vale mais que os 77 do cadastro'); }
  { const x = await um('KDEKIT'); assert.strictEqual(x.r.valor, 20.32, 'kit de kit: 2 × (8 × 1,27), não 2 × 3,33'); }
  { const x = await um('SEIS'); assert.deepStrictEqual([x.r.valor, x.r.fonte], [26.67, 'a soma dos componentes do kit (1 × K5G + 2 × K5G + 3 × K5G + 4 × K5G + 2 outro(s))']); }

  /* (Codex, #2273) o custo do componente é o que o dashboard responde hoje, não o do mapa; o SKU que mudou de nome (dois com o mesmo ID) se confere no Bling */
  assert.strictEqual((await um('K40G', { custoDe: (s) => (s === 'K5G' ? 5 : null) })).r.valor, 40);
  { const banco = { VELHO: { id: 5, custo: 1 }, K5G: { id: 5, custo: 1.27 }, _meta: { id: 5, custo: 9 } }, x = await um('K40G', { banco }); assert.deepStrictEqual([x.r.valor, x.pediu.length], [10.16, 3]); assert.strictEqual((await um('K40G', { banco: { SO_ELE: { id: 5, custo: 2 }, _meta: { id: 5, custo: 9 } } })).r.valor, 16); }
  assert.strictEqual((await um('CEM', { banco: { ARRUELA: { id: 108, custo: 0.0375 } } })).r.valor, 3.75, 'quatro casas: arredonda só no fim');
  /* kit dentro de kit fecha inteiro ou não há número; o fornecedor do kit de dentro (3,33) não tapa o buraco */
  assert.deepStrictEqual((await um('FORA')).r, { motivo: 'o componente SEMCUSTO do kit está sem custo no dashboard e no Bling' });
  assert.strictEqual((await um('FORA', { banco: { DENTRO: { id: 101, custo: 6 } } })).r.valor, 12, 'o kit de dentro com custo no dashboard vale');
  { const x = await um('N1'); assert.deepStrictEqual([x.r.valor, x.r.fonte], [7.62, 'a soma dos componentes do kit (1 × N2)'], 'três camadas: 1 × 3 × 2 × 1,27'); assert.match((await um('N0')).r.motivo, /kit dentro de kit demais \(N3\)/); const g = await um('GIRA'); assert.match(g.r.motivo, /kit dentro de kit demais/); assert.strictEqual(g.pediu.length, 2, 'o que aponta pra si mesmo não gira'); }
  { const x = await um('MUITOS'); assert.match(x.r.motivo, /componentes demais/); assert.ok(x.pediu.length <= 41, 'a cota: ' + x.pediu.length); }

  /* sem número, com o porquê */
  assert.deepStrictEqual((await um('FURADO')).r, { motivo: 'o componente SEMCUSTO do kit está sem custo no dashboard e no Bling' }, 'falta um: não soma pela metade nem usa o fornecedor do kit');
  assert.match((await um('SEMQTD')).r.motivo, /sem a quantidade de K5G/); assert.match((await um('ENORME')).r.motivo, /31 componentes, mais do que a conta soma \(30\)/);
  assert.deepStrictEqual((await um('NAOTEM')).r, { motivo: 'o SKU não foi achado no Bling' });
  assert.strictEqual((await um('SIMPLES')).r, null, 'não é kit');
  { const outro = await um('K40G', { ruim: (q) => /codigo=/.test(q) && { ok: true, data: { data: [{ id: 50, codigo: 'K50G', situacao: 'A' }] } } }); assert.deepStrictEqual(outro.r, { motivo: 'o SKU não foi achado no Bling' }, 'a busca trouxe outro produto: não serve'); }
  assert.strictEqual(await KIT.criar().deSku({ sku: 'K40G', custoDe: () => 1 }), null, 'sem o Bling'); assert.strictEqual(await KIT.criar().deSku({ sku: 'K40G', blingGet: bling().get }), null); assert.strictEqual(await KIT.criar().deSku({ sku: ' ', blingGet: bling().get, custoDe: () => 1 }), null); assert.strictEqual(await KIT.criar().deSku(), null);

  /* o Bling que não responde: em cada consulta, das várias formas; não se guarda */
  for (const falha of [{ ok: false, status: 429 }, null, 'lança', { ok: true, data: null }]) for (const [sku, onde] of [['K40G', /codigo=/], ['K40G', /produtos\/40$/], ['MISTO', /produtos\/61$/]]) {
    if (onde.source === 'codigo=' && falha && falha.ok) continue;   /* busca sem corpo: não achou */
    let ruim = true; const b = bling((q) => (ruim && onde.test(q) ? (falha === null ? { ok: false } : falha) : null)), k = KIT.criar(), pede = () => k.deSku({ sku, blingGet: b.get, banco: BANCO(), custoDe: custoDe(BANCO()) });
    assert.match((await pede()).motivo, /o Bling não respondeu/, sku + ' ' + onde + ' ' + JSON.stringify(falha)); ruim = false; assert.ok((await pede()).valor > 0, 'voltou: soma'); }
  { const b = async () => null; assert.match((await KIT.criar().deSku({ sku: 'K40G', blingGet: b, banco: {}, custoDe: () => null })).motivo, /não respondeu/); }

  /* guarda: a soma por 10 minutos, a falta por 30 segundos; duas perguntas juntas gastam uma leitura */
  { let t = 1e12; const b = bling(), k = KIT.criar({ agora: () => t }), banco = BANCO(), pede = (sku) => k.deSku({ sku, blingGet: b.get, banco, custoDe: custoDe(banco) });
    const [a, c] = await Promise.all([pede('K40G'), pede('k40g')]); assert.deepStrictEqual([a, b.pediu.length], [c, 2]); t += KIT.VALE_MS - 1; await pede('K40G'); assert.strictEqual(b.pediu.length, 2); t += 1; await pede('K40G'); assert.strictEqual(b.pediu.length, 4);
    assert.ok((await pede('FURADO')).motivo); banco.SEMCUSTO = { id: 71, custo: 1 }; t += KIT.FALTA_VALE_MS - 1; assert.ok((await pede('FURADO')).motivo); t += 1; assert.strictEqual((await pede('FURADO')).valor, 2.27, 'lançou o custo do componente: a próxima já soma'); }
  /* quem espera tem prazo, e a leitura que chega depois serve pra próxima */
  { let solta; const b = bling(), k = KIT.criar({ prazoMs: 20 }), espera = new Promise((ok) => { solta = ok; }), get = async (q) => { await espera; return b.get(q); };
    let relogio; const r = await Promise.race([k.deSku({ sku: 'K40G', blingGet: get, banco: BANCO(), custoDe: custoDe(BANCO()) }), new Promise((ok) => { relogio = setTimeout(() => ok({ motivo: 'passou do prazo' }), 3000); })]); clearTimeout(relogio); assert.match(r.motivo, /não respondeu/); solta(); await new Promise((ok) => setTimeout(ok, 5)); assert.strictEqual((await k.deSku({ sku: 'K40G', blingGet: get, banco: BANCO(), custoDe: custoDe(BANCO()) })).valor, 10.16); assert.strictEqual(b.pediu.length, 2); }

  /* (Codex, #2273) a consulta que nunca volta: é cancelada no dobro do prazo, e a próxima pergunta tenta de novo — em qualquer ponto da leitura */
  for (const onde of [/codigo=/, /produtos\/40$/, /produtos\/61$/]) { const sku = onde.source.includes('61') ? 'MISTO' : 'K40G', b = bling(), k = KIT.criar({ prazoMs: 20 }); let preso = true, sinal = null; const get = async (q, n, s) => { assert.strictEqual(n, 3); if (preso && onde.test(q)) { sinal = s; return new Promise(() => {}); } return b.get(q); };
    const pede = () => k.deSku({ sku, blingGet: get, banco: BANCO(), custoDe: custoDe(BANCO()) }); assert.match((await pede()).motivo, /não respondeu/); assert.ok(!sinal.aborted, 'dentro do dobro do prazo a leitura ainda segue'); await new Promise((ok) => setTimeout(ok, 60)); assert.ok(sinal.aborted, 'cancelou a chamada de verdade'); preso = false; assert.ok((await pede()).valor > 0, 'tentou de novo: ' + onde); }

  /* a rota, nas três empresas */
  const antes = process.env.ADMIN_KEY; process.env.ADMIN_KEY = 'chave-do-teste';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-')); fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-12': 10 } })); fs.writeFileSync(path.join(dir, '_custos.json'), JSON.stringify({ K5G: { id: 5, custo: 1.27 }, COMCUSTO: { id: 40, custo: 7 } }));
  for (const [emp, pre] of [['girassol', '/girassol-backup-offline'], ['good', '/good-checkout-offline'], ['amb', '/amb-checkout-offline']]) {
    let ruim = null, vigente = null; const b = bling((q) => ruim && ruim(q));
    const rota = ROTA.criar({ EMPRESA: emp, PREFIXO: pre, agora: () => Date.parse('2026-12-28T15:00:00Z'), json: (res, st, c) => { res.st = st; res.c = JSON.parse(JSON.stringify(c)); }, lerChaveAdmin: (r) => r.headers['x-admin-key'], validarSessao: () => null,
      deps: () => ({ CACHE_DIR: dir, blingGet: b.get, custoVigenteEm: (s, dia) => (vigente && s === 'K5G' && dia === '2026-12-28' ? vigente : null), readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, comCustosManuais: (m) => Object.assign({ namao: { custo: 2, manual: true } }, m) }) });
    const ch = async (cam, cab) => { const u = new URL('http://x' + pre + cam), res = {}; await rota({ headers: cab || { 'x-admin-key': 'chave-do-teste' } }, res, u.pathname, 'GET', u); return res; };
    const r = (await ch('/preco-pela-margem?sku=K40G&alvo=20&canais=shopee,tiktok')).c; assert.deepStrictEqual(r.custo, { valor: 10.16, fonte: 'a soma dos componentes do kit (8 × K5G)' }, emp); assert.ok(r.canais.shopee.ok && r.canais.shopee.preco_por > 10.16 && r.canais.tiktok.ok, JSON.stringify(r.canais));
    const m = (await ch('/margem-do-produto?sku=K50G&shopee=59.9')).c; assert.deepStrictEqual([m.custo.valor, m.canais.shopee.ok, m.canais.shopee.componentes.custo], [12.7, true, 12.7]);
    assert.strictEqual((await ch('/margem-do-produto?sku=MISTO&shopee=59.9')).c.custo.valor, 4.84, 'o custo lançado à mão entra na soma');
    /* (Codex, #2273) a vigência de hoje vale pro componente como vale pro produto sozinho */
    vigente = 5; assert.strictEqual((await ch('/margem-do-produto?sku=N1&shopee=59.9')).c.custo.valor, 30, '6 × 5'); vigente = null;
    /* quem já tem custo não gasta o Bling */
    b.pediu.length = 0; assert.deepStrictEqual([(await ch('/margem-do-produto?sku=COMCUSTO&shopee=59.9')).c.custo.valor, (await ch('/margem-do-produto?sku=SIMPLES&shopee=59.9&custo=5')).c.custo, b.pediu.length], [7, { valor: 5, fonte: 'o custo do fornecedor no cadastro do Bling' }, 0]);
    /* sem estar logado, nem chega no Bling */
    assert.deepStrictEqual([(await ch('/margem-do-produto?sku=K20G&shopee=59.9', {})).st, b.pediu.length], [404, 0]);
    /* a falta dita em cada canal, no texto que a grade mostra */
    const porque = 'o componente SEMCUSTO do kit está sem custo no dashboard e no Bling';
    const f = (await ch('/preco-pela-margem?sku=FURADO&alvo=20&canais=ml,shopee,magalu')).c; assert.deepStrictEqual([f.custo.valor, f.custo.motivo, f.custo.do_kit, f.canais.shopee.falta, f.canais.ml.falta, f.canais.magalu.falta], [null, porque, undefined, ['custo (' + porque + ')'], ['custo (' + porque + ')'], ['custo (' + porque + ')']]);
    const g = (await ch('/margem-do-produto?sku=FURADO&shopee=59.9')).c; assert.ok(!g.canais.shopee.ok && g.canais.shopee.falta.includes('custo (' + porque + ')'), JSON.stringify(g.canais));
    ruim = () => ({ ok: false, status: 429 }); assert.match((await ch('/preco-pela-margem?sku=K50G2&alvo=20&canais=shopee')).c.canais.shopee.falta[0], /^custo \(o Bling não respondeu a composição do kit agora/); ruim = null;
    const s = (await ch('/preco-pela-margem?sku=SIMPLES&alvo=20&canais=shopee')).c; assert.deepStrictEqual([s.custo.motivo, s.canais.shopee.falta], ['sem custo no dashboard nem na planilha de produtos do Bling', ['custo']], 'não é kit: como antes');
  }
  fs.rmSync(dir, { recursive: true, force: true }); if (antes === undefined) delete process.env.ADMIN_KEY; else process.env.ADMIN_KEY = antes;
  console.log('✓ custo do kit na hora: a soma dos componentes, a falta dita, o Bling que não responde, a guarda e a rota nas três empresas');
})().catch((e) => { console.error(e); process.exit(1); });
