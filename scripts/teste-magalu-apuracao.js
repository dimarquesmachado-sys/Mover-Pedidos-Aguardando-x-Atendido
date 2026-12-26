'use strict';
/* 25/12/2026 — a APURAÇÃO do Despacho no Prazo do Magalu: a Toolbox lê a página da reputação, o servidor guarda, e o frete previsto e a calculadora usam. O dono:
   "suba um botão, a gente clica, vai pra esse site da reputação Magalu, e já pega lá" · "comparar se tão batendo as vendas, os valores". Números inventados. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const AP = require('../lib/magalu-apuracao'), CT = require('../toolbox-extensao/ct-magalu-apuracao'), BG = require('../toolbox-extensao/bg-magalu-apuracao');
const ROTA = require('../lib/checkout/rotas-magalu-apuracao'), FRETE = require('../lib/checkout/magalu-frete-pacote');

/* 1) A LEITURA — o texto da página, como ele vem (com o botão da apuração e sem ele) */
{
  const base = 'Reputação Sua reputação\n\nÚltimos 30 dias 3,8 De 1 a 5\nPeríodo de apuração: 22/11/2026 à 22/12/2026\nNível de Serviço Meta:Acima de 95,0% 96,1%\nHistórico de notas\n';
  const sem = base + 'Última apuração: 21/12/2026\n\nApuração de dezembro: 71%\nChegou a hora de vender muito e ganhar descontos no Frete Grátis.\nLembre-se de despachar';
  const com = base + 'Última apuração: 21/12/2026\n\n\nParabéns, você tem 50% de desconto no Frete Grátis.\n\nNesta condição, o Magalu paga 50% e você paga 50% do seu frete grátis.';
  assert.deepStrictEqual([CT.lerApuracao(sem), CT.lerApuracao(com)], [{ apurada_em: '2026-12-21', desconto: 'sem', pct: 71 }, { apurada_em: '2026-12-21', desconto: '50', pct: null }]);
  assert.deepStrictEqual(CT.lerApuracao(com.replace('50% de desconto', '25 % de desconto').replace('Última apuração: 21/12/2026', 'última  apuração: 21/03/2027 Apuração de março: 97,5 %')), { apurada_em: '2027-03-21', desconto: '25', pct: 97.5 });
  for (const t of [null, '', base, 'Última apuração: 21/12/2026', base + 'Última apuração: 21/12/2026 Apuração de dezembro: 99%', com.replace('50% de desconto', '40% de desconto'), com.replace('Última apuração: 21/12/2026', '')]) assert.strictEqual(CT.lerApuracao(t), null, 'sem a data ou sem a frase do desconto não se conclui: ' + t);
}
/* 2) A REGRA — vale no mês seguinte; o que não faz sentido é recusado */
const HOJE = '2026-12-25';
{
  assert.deepStrictEqual(['2026-12-21', '2026-11-21', '2027-01-21'].map(AP.valeNo), ['2027-01', '2026-12', '2027-02']);
  assert.deepStrictEqual(AP.validar({ apurada_em: '2026-12-21', desconto: 'sem', pct: 71 }, HOJE), { ok: true, registro: { apurada_em: '2026-12-21', desconto: 'sem', pct: 71 } });
  assert.deepStrictEqual([AP.validar({ apurada_em: '2026-12-21', desconto: 50, pct: 'x' }, HOJE).registro, AP.validar({ apurada_em: '2026-12-21', desconto: '50', pct: 101 }, HOJE).registro.pct], [{ apurada_em: '2026-12-21', desconto: '50', pct: null }, null]);
  for (const [x, re] of [[null, /data da apuração não veio/], [{ apurada_em: '2026-02-30', desconto: '50' }, /não veio/], [{ apurada_em: '2026-12-26', desconto: '50' }, /futuro/], [{ apurada_em: '2026-10-21', desconto: '50' }, /já não vale mais/], [{ apurada_em: '2026-12-21', desconto: '40' }, /não entendi/], [{ apurada_em: '2026-12-21' }, /não entendi/]]) { const r = AP.validar(x, HOJE); assert.ok(!r.ok && re.test(r.erro), JSON.stringify([x, r])); }
  assert.strictEqual(AP.validar({ apurada_em: '2026-11-21', desconto: '50' }, HOJE).ok, true, 'a do mês passado ainda vale neste mês');
}
const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-ap-'));
const disco = (CACHE_DIR) => ({ CACHE_DIR, readJson: (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } }, writeJson: (p, v) => fs.writeFileSync(p, JSON.stringify(v)) });
{
  const d = disco(pasta()), R = (apurada_em, desconto, pct) => ({ apurada_em, desconto, pct: pct == null ? null : pct });
  assert.deepStrictEqual([AP.guardar(d, R('2026-12-21', 'sem', 71), 'T1'), AP.guardar(d, R('2026-12-21', 'sem', 71), 'T2'), AP.doMes(d, '2027-01')], [{ ok: true, mes: '2027-01', novo: true }, { ok: true, mes: '2027-01', novo: false }, { apurada_em: '2026-12-21', desconto: 'sem', pct: 71, lida_em: 'T1' }], 'a mesma leitura não reescreve');
  assert.strictEqual(AP.guardar(d, R('2026-12-22', '50'), 'T3').novo, true); assert.strictEqual(AP.guardar(d, R('2026-12-21', 'sem', 71), 'T4').novo, false, 'uma aba velha não passa por cima da mais nova'); assert.strictEqual(AP.doMes(d, '2027-01').desconto, '50'); assert.strictEqual(AP.doMes(d, '2026-12'), null);
  for (let i = 0; i < 30; i++) AP.guardar(d, R(AP.somaMes('2027-01', i) + '-21', '50'), 'T'); const m = Object.keys(d.readJson(path.join(d.CACHE_DIR, '_magalu-apuracao.json'))); assert.deepStrictEqual([m.length, m.sort().pop()], [24, '2029-07'], 'guarda os 24 mais novos');
  fs.writeFileSync(path.join(d.CACHE_DIR, '_magalu-apuracao.json'), JSON.stringify({ '2027-01': { apurada_em: '2026-10-21', desconto: '50' }, '2027-02': { apurada_em: '2027-01-21', desconto: '99' } })); assert.deepStrictEqual([AP.doMes(d, '2027-01'), AP.doMes(d, '2027-02')], [null, null], 'registro torto não vale');
  fs.writeFileSync(path.join(d.CACHE_DIR, '_magalu-apuracao.json'), '[1]'); assert.strictEqual(AP.doMes(d, '2027-01'), null);
}
/* 3) O QUE FALTA e O QUE NÃO BATE */
{
  const d = disco(pasta()), S = (hoje, medido) => AP.situacao(Object.assign({ hoje, medidoNoMes: () => medido || null }, d)), F = (h, m) => S(h, m).falta;
  assert.deepStrictEqual([F('2026-12-20', 'sem'), F('2026-12-20'), F('2026-12-21', 'sem'), F('2027-01-01'), F('2027-01-01', '50')], [null, '2026-11', '2026-12', '2026-12', null], 'do dia 21 em diante falta a do mês; antes, só se as vendas não mostram');
  AP.guardar(d, { apurada_em: '2026-12-21', desconto: '50', pct: null }, 'T');
  assert.deepStrictEqual([F('2026-12-25', 'sem'), F('2027-01-01'), F('2027-01-21')], [null, null, '2027-01']); assert.deepStrictEqual([S('2026-12-25').proxima.mes, S('2026-12-25').proxima.lida.desconto, S('2026-12-20').proxima], ['2027-01', '50', null]);
  const c = (m) => S('2027-01-05', m).atual; assert.deepStrictEqual([c('sem').confere, c('50').confere, c(null).confere, c('sem').cobrado, S('2026-12-25', 'sem').atual.confere], [false, true, null, 'sem', null]);
}
/* 4) QUEM USA — o frete previsto do dashboard: o cobrado no mês manda; sem ele, a apuração; sem ela, o mês anterior */
const venda = (dia, copart) => ({ dia, fonte: 'api', liquidado: true, cancelado: null, venda: 100, servicos: 14.8, tarifa_fixa: 5, coparticipacao: copart });
{
  const d = disco(pasta()), N = (regs) => { const n = FRETE.nivelDaLoja(Object.assign({ empresa: 'amb', registros: () => regs }, d)); return (dia) => { const x = n.noDia(dia); return [x.nivel, x.fonte, x.mes]; }; };
  AP.guardar(d, { apurada_em: '2026-12-21', desconto: '50', pct: null }, 'T');
  const dez = [venda('2026-12-10', 40.9)]; assert.deepStrictEqual([N(dez)('2026-12-28'), N(dez)('2027-01-02'), N([])('2027-01-02'), N([])('2027-02-02')], [['sem', 'medido', '2026-12'], ['50', 'apuracao', '2027-01'], ['50', 'apuracao', '2027-01'], ['sem', 'nao_sei', null]]);
  assert.deepStrictEqual(N(dez.concat(venda('2027-01-03', 40.9)))('2027-01-05'), ['sem', 'medido', '2027-01'], 'o que ele COBROU manda no que a página diz');
}
/* 5) A ROTA e o envio da Toolbox, de ponta a ponta */
(async () => {
  process.env.ADMIN_KEY = 'chave-do-teste'; const CONF = { girassol: '/girassol-backup-offline', good: '/good-checkout-offline', ambtotal: '/amb-checkout-offline' };
  for (const [empresa, prefixo] of Object.entries(CONF)) {
    const d = disco(pasta()); let agora = Date.parse('2026-12-25T15:00:00Z'), regs = [venda('2026-12-10', 40.9)], admin = false, quebra = false;
    const rota = ROTA.criar({ EMPRESA: empresa, PREFIXO: prefixo, json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, lerChaveAdmin: (q) => q.headers['x-admin-key'] || null, validarSessao: (c) => (c ? { nome: c } : null), agora: () => agora,
      deps: () => Object.assign({ ehAdmin: () => admin, readBody: async (q) => q.corpo, cofreMagalu: { registros: () => { if (!regs) throw new Error('ilegível'); return regs; } } }, d, quebra ? { writeJson: () => { if (quebra === 'false') return false; throw new Error('disco cheio'); } } : {}) });
    const chamar = async (metodo, corpo, cab, p) => { const res = {}; res.tratou = await rota({ headers: cab || { 'x-admin-key': 'chave-do-teste' }, corpo }, res, p || prefixo + '/magalu-apuracao', metodo, new URL('http://x' + prefixo)); return res; };
    assert.strictEqual((await chamar('GET', null, null, prefixo + '/outra')).tratou, false);
    for (const cab of [{}, { 'x-admin-key': 'errada' }, { cookie: 'estoquista' }]) for (const m of ['GET', 'POST']) assert.strictEqual((await chamar(m, {}, cab)).st, 404, 'só o admin'); admin = true; assert.strictEqual((await chamar('GET', null, { cookie: 'Diego' })).st, 200); admin = false;
    assert.strictEqual((await chamar('DELETE')).st, 405);
    let g = (await chamar('GET')).corpo; assert.deepStrictEqual([g.ok, g.usa, g.falta, g.atual.cobrado, g.url], [true, true, '2026-12', 'sem', 'https://seller.magalu.com/reputacao']);
    /* a Toolbox manda (o fundo de verdade falando com a rota de verdade) */
    const pedidos = [], amb = (cfg, fetch) => ({ ler: async () => cfg, ficha: () => ({ nome: 'Empresa X', checkout: prefixo.slice(1) }), fetch: fetch || (async (u, o) => { pedidos.push([u, o]); const x = await chamar(o.method, o.body, { 'x-admin-key': o.headers['X-Admin-Key'] }); return { status: x.st, json: async () => x.corpo }; }) });
    const LIDO = { apurada_em: '2026-12-21', desconto: '50', pct: null }, CFG = { tb_empresa: 'x', sceKey: 'chave-do-teste' };
    let r = await BG.enviar(LIDO, amb(CFG)); assert.deepStrictEqual(r, { ok: true, texto: '✅ Toolbox: guardei a apuração do Magalu da Empresa X. Em janeiro: 50% de desconto no frete.' });
    assert.strictEqual(pedidos[0][0], 'https://mover-pedidos-aguardando-x-atendido.onrender.com' + prefixo + '/magalu-apuracao'); assert.ok(!pedidos[0][0].includes('chave') && !pedidos[0][1].body.includes('chave') && !JSON.stringify(r).includes('chave'));
    assert.strictEqual((await BG.enviar(Object.assign({}, LIDO, { desconto: 'sem' }), amb(CFG))).texto, '✅ Toolbox: guardei a apuração do Magalu da Empresa X. Em janeiro: sem desconto no frete.'); await BG.enviar(LIDO, amb(CFG));
    for (const [cfg, f, re, a] of [[{}, null, /escolha a empresa/], [{ tb_empresa: 'x' }, null, /falta a ADMIN_KEY na Central/], [{ tb_empresa: 'x', sceKey: 'errada' }, null, /não foi aceita/], [CFG, async () => { throw new Error('x'); }, /não respondeu/], [Object.assign({ tb_servidor: 'http://x' }, CFG), null, /servidor da Central/], [CFG, null, /já não vale mais/, { apurada_em: '2026-01-21', desconto: '50' }]]) { const q = await BG.enviar(a || LIDO, amb(cfg, f)); assert.ok(!q.ok && re.test(q.texto), q.texto); }
    g = (await chamar('GET')).corpo; assert.deepStrictEqual([g.falta, g.proxima.lida.desconto], [null, '50']);
    /* janeiro: as vendas mostram que ele cobrou sem o desconto */
    agora = Date.parse('2027-01-08T15:00:00Z'); regs = [venda('2027-01-05', 40.9)]; g = (await chamar('GET')).corpo; assert.deepStrictEqual([g.falta, g.atual.confere, g.atual.cobrado, g.atual.lida.desconto], [null, false, 'sem', '50']);
    regs = [venda('2026-12-10', 40.9)]; assert.deepStrictEqual([(await chamar('GET')).corpo.atual.cobrado, (await chamar('GET')).corpo.atual.confere], [null, null], 'a venda de dezembro não diz nada de janeiro');
    regs = []; assert.strictEqual((await chamar('GET')).corpo.usa, false, 'empresa que não vende no Magalu não recebe aviso'); regs = null; g = (await chamar('GET')).corpo; assert.deepStrictEqual([g.ok, g.usa, g.atual.cobrado], [true, null, null], 'cofre ilegível: não se sabe');
    /* (Codex #1950) o writeJson do checkout não estoura: engole o erro do disco e devolve false */
    for (quebra of ['estoura', 'false']) { assert.strictEqual((await chamar('POST', { apurada_em: '2027-01-07', desconto: '50' })).st, 500, quebra); const q = await BG.enviar({ apurada_em: '2027-01-07', desconto: '50', pct: null }, amb(CFG)); assert.deepStrictEqual(q, { ok: false, texto: 'Toolbox: não consegui gravar a apuração' }); }
    assert.deepStrictEqual([(await chamar('POST', { apurada_em: '2027-01-07', desconto: '50' })).st, (await chamar('POST', 'isto não é JSON')).st, (await chamar('POST', null)).st], [500, 400, 400]);
  }
  /* o aviso do dashboard, com o código da tela: o que falta ler e o que não bate são independentes (Codex #1950) */
  {
    const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'dashboard.html'), 'utf8'), ini = html.indexOf('const MAG_NIVEL_TXT'), fim = html.indexOf("document.addEventListener('visibilitychange', () => { if (!document.hidden && MAG_AP", ini); assert.ok(ini > 0 && fim > ini, 'o trecho do aviso está na tela');
    const tela = async (d, st) => { const box = { innerHTML: 'velho' }, f = new Function('$', 'MOD', 'fetch', 'rotuloMes', 'esc', html.slice(ini, fim) + '\nreturn renderAvisoMagalu;')((id) => (id === 'avisoMagalu' ? box : null), '/x', async () => { if (d instanceof Error) throw d; return { ok: (st || 200) === 200, json: async () => d }; }, (m) => '[' + m + ']', (x) => String(x)); await f(); return box.innerHTML; };
    const bate = { mes: '2027-01', lida: { desconto: '50' }, cobrado: '50', confere: true }, naoBate = { mes: '2027-01', lida: { desconto: '50' }, cobrado: 'sem', confere: false }, D = (x) => Object.assign({ ok: true, usa: true, falta: null, proxima: null, atual: bate, url: 'https://seller.magalu.com/reputacao' }, x);
    const FALTA = /falta saber o desconto de frete de \[2027-02\]/, NAO = /\[2027-01\]:<\/b> a página de reputação diz 50% de desconto no frete, mas nas vendas deste mês ele está cobrando sem desconto/, P = { falta: '2027-01', proxima: { mes: '2027-02', lida: null } };
    const t = [await tela(D()), await tela(D(P)), await tela(D({ atual: naoBate })), await tela(D(Object.assign({ atual: naoBate }, P)))]; assert.deepStrictEqual(t.map((x) => [FALTA.test(x), NAO.test(x), /href="https:\/\/seller\.magalu\.com\/reputacao"/.test(x)]), [[false, false, false], [true, false, true], [false, true, true], [true, true, true]], t.join('\n'));
    assert.ok(/desconto de frete de \[2027-01\]/.test(await tela(D({ falta: '2026-12' }))), 'antes do dia 21, o que falta é o deste mês');
    for (const [d, st] of [[D(Object.assign({ usa: false, atual: naoBate }, P))], [D(Object.assign({ usa: null, atual: naoBate }, P))], [{ error: 'not found' }, 404], [new Error('sem rede')]]) assert.strictEqual(await tela(d, st), '', 'sem venda no Magalu, sem resposta: sem aviso');
  }
  /* (Codex #1988) a peça da página, inteira, com o relógio na mão: só está entregue quando o servidor guardou */
  {
    const vm = require('vm'), fonte = fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'ct-magalu-apuracao.js'), 'utf8');
    let agora = 1e6, olhar = null, responder = null; const idas = [], recados = [], loc = { pathname: '/reputacao' }, corpo = { innerText: 'Última apuração: 21/12/2026 Chegou a hora de vender muito e ganhar descontos no Frete Grátis.', appendChild: (e) => recados.push(e.textContent) };
    const chrome = { runtime: { lastError: null, sendMessage: (m, cb) => { idas.push(m.apuracao); responder = (r, erro) => { chrome.runtime.lastError = erro ? { message: 'x' } : null; cb(r); chrome.runtime.lastError = null; }; } } };
    const janela = {}; vm.runInNewContext(fonte, { window: janela, document: { body: corpo, getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {} }) }, location: loc, chrome, setInterval: (f) => { olhar = f; }, setTimeout() {}, Date: { now: () => agora } });
    const passa = (s) => { agora += s * 1000; olhar(); return idas.length; }, falhou = { ok: false, texto: 'servidor fora' };
    assert.deepStrictEqual([passa(3), passa(3), passa(3)], [1, 1, 1], 'esperando a resposta não manda de novo'); assert.strictEqual(JSON.stringify(idas[0]), JSON.stringify({ apurada_em: '2026-12-21', desconto: 'sem', pct: null }));
    responder(undefined, true); assert.deepStrictEqual([passa(3), recados.length], [2, 0], 'a extensão acordando: na próxima olhada, sem recado');
    responder(falhou); assert.deepStrictEqual([passa(3), passa(54), passa(6)], [2, 2, 3], 'não guardou: espera 1 minuto e tenta sozinha');
    responder(falhou); assert.deepStrictEqual([passa(63), passa(60)], [3, 4], 'depois 2'); for (const min of [4, 8, 15, 15]) { responder(falhou); const n = idas.length; assert.deepStrictEqual([passa(min * 60 - 1), passa(2)], [n, n + 1], min + ' minutos'); }
    responder(falhou); { const n = idas.length; loc.pathname = '/pedidos'; assert.strictEqual(passa(3), n, 'fora da página não manda'); loc.pathname = '/reputacao'; assert.strictEqual(passa(3), n + 1, 'saiu e voltou: tenta na hora'); }
    responder({ ok: true, texto: 'guardei' }); { const n = idas.length; assert.deepStrictEqual([passa(3600), recados[recados.length - 1]], [n, 'guardei'], 'guardou: não manda mais a mesma'); loc.pathname = '/x'; olhar(); loc.pathname = '/reputacao'; assert.strictEqual(passa(3), n);
      corpo.innerText = 'Última apuração: 21/01/2027 Parabéns, você tem 50% de desconto no Frete Grátis.'; assert.deepStrictEqual([passa(3), idas[n].desconto], [n + 1, '50'], 'apuração nova vai'); }
  }
  /* a Toolbox carrega as duas peças, e a da página só na do Magalu */
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'manifest.json'), 'utf8')), cs = m.content_scripts.filter((c) => c.js.includes('ct-magalu-apuracao.js'));
  assert.deepStrictEqual([cs.length, cs[0].matches, m.background.scripts.includes('bg-magalu-apuracao.js'), /'bg-magalu-apuracao\.js'/.test(fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'bg-toolbox.js'), 'latin1'))], [1, ['https://seller.magalu.com/*'], true, true]);
  console.log('ok — a apuração do Magalu: a página lida sem adivinhar, vale no mês seguinte, o cobrado manda, o que falta e o que não bate aparecem, e só o admin mexe');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
