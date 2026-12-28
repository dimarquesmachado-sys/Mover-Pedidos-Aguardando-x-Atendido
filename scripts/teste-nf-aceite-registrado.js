'use strict';
/* 28/12/2026 (auditoria do Codex A061, P1) — O ML ACEITOU A NOTA NOVA: ISSO FICA ANOTADO, VENHA DE ONDE VIER, E SÓ ENTÃO O AVISO DA RECUSADA SAI.
   O caso: a pessoa clica em Consertar, a nota nova nasce, a tela é fechada esperando a SEFAZ. A rotina F3 entrega a nota nova ao ML e tirava o aviso da
   antiga — sem anotar o aceite, que é o que põe a antiga na lista de cancelar ou devolver. Duas notas autorizadas da mesma venda, e nenhum lembrete.
   Código de PRODUÇÃO: lib/fiscal/nf-conserto-registro, lib/nf-travadas, lib/fiscal/nfe-ml-fluxo (a janela, a lista de espera e o reenvio à mão),
   lib/checkout/rota-nf-conserto, rota-nf-conserto-antigas e o painel. Bling, ML e SEFAZ de mentira; números inventados. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const PASTAS = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-aceite-')); process.on('exit', () => { try { fs.rmSync(PASTAS, { recursive: true, force: true }); } catch (e) {} });
process.env.CACHE_DIR = PASTAS; process.env.ADMIN_KEY = 'chave-aceite';
global.fetch = async () => { throw new Error('rede bloqueada no teste'); };
const EA = require('../lib/escrita-atomica'), Reg = require('../lib/fiscal/nf-conserto-registro'), Trav = require('../lib/nf-travadas'), { criarFluxoNFeML } = require('../lib/fiscal/nfe-ml-fluxo');
const R = require('../lib/checkout/rota-nf-conserto'), RA = require('../lib/checkout/rota-nf-conserto-antigas'), CE = require('../lib/checkout/config-empresa'), Espera = require('../lib/fiscal/f3-aguardando-ml');
let _n = 0; const pasta = () => { const d = path.join(PASTAS, 'd' + (++_n)); fs.mkdirSync(d, { recursive: true }); return d; };
const PED = '2000019000000001', CHAVE = '35261212345678000199550010001308001123456789', OUTRA = CHAVE.replace(/^35/, '31'), CEP = 'NFe receiver zipcode must be the same as the sale (wrong_receiver_zipcode)';
/* a gravação do registro falha (disco), a dos avisos não */
const semGravar = async (f) => { const real = EA.gravarAtomico; EA.gravarAtomico = (arq, ...r) => { if (/_nf_conserto\.json$/.test(arq)) throw Object.assign(new Error('disco'), { code: 'ENOSPC' }); return real(arq, ...r); }; try { return await f(); } finally { EA.gravarAtomico = real; } };
/* a recusada 777 no aviso, com a nota nova 888 já criada */
const cena = (o) => { o = o || {}; const d = pasta(); Trav.registrar(d, { nfeId: 777, numero: 130772, pedidoML: PED, erro: CEP }); Trav.registrar(d, { nfeId: 555, numero: 130001, pedidoML: '2000', erro: CEP });
  if (o.reg !== null) { Reg.abrir(d, 777, Object.assign({ numero: '130772', pedido_ml: PED, teste: false, emitida_em: new Date(Date.now() - (o.horas || 3) * 3600000).toISOString() }, o.reg)); if (!o.semFechar) Reg.fechar(d, 777, { id: 888, numero: 130800 }); } return d; };
const avisos = (d) => Trav.lista(d).map((t) => String(t.nfe_id)).sort(), aceito = (d) => !!(Reg.de(d, 777) || {}).no_ml_em;
const antigas = async (d) => { const r = {}; const rota = RA.criar({ empresa: 'good', cacheDir: d, json: (res, s, c) => { r.c = c; }, lerChaveAdmin: () => 'chave-aceite', validarSessao: () => null, ehAdmin: () => false, blingGet: async () => ({ ok: false, status: 429 }) }); const u = new URL('http://x' + RA.caminhoDe(CE.prefixoDe('good'))); await rota({ headers: {} }, {}, u, 'GET', u.pathname); return r.c.antigas; };

(async () => {
  const _l = console.log, _w = console.warn, _e = console.error; console.log = () => {}; console.warn = () => {}; console.error = () => {};
  try {
    /* ═══ 1. o registro ═══ */
    let d = cena(); assert.deepStrictEqual(Reg.aberto(d, 777), { estado: 'criada', nova_numero: '130800' }); assert.strictEqual(Reg.aberto(d, 555), null);
    assert.strictEqual(Reg.aceita(d, 999), null, 'nota que não é substituta de ninguém'); for (const v of [null, undefined, '']) assert.strictEqual(Reg.aceita(d, v), null); assert.ok(!aceito(d));
    assert.strictEqual(Reg.aceita(d, 888), '777'); const quando = Reg.de(d, 777).no_ml_em; assert.ok(quando); assert.strictEqual(Reg.aceita(d, '888'), '777'); assert.strictEqual(Reg.de(d, 777).no_ml_em, quando, 'o 1º aceite é o que vale'); assert.strictEqual(Reg.aberto(d, 777), null);
    d = cena({ reg: { teste: true } }); assert.strictEqual(Reg.aceita(d, 888), null, 'nota de teste nunca é dada como entregue'); assert.strictEqual(Reg.aberto(d, 777), null);
    d = cena({ semFechar: true }); assert.deepStrictEqual(Reg.aberto(d, 777), { estado: 'criando', nova_numero: null });

    /* ═══ 2. tirar o aviso ═══ */
    d = cena(); assert.strictEqual(Trav.resolverPorPedido(d, PED, 888), 1); assert.deepStrictEqual([avisos(d), aceito(d)], [['555'], true]);
    assert.deepStrictEqual((await antigas(d)).map((a) => [a.nfe_id, a.nova_numero, a.acao]), [['777', '130800', 'cancelar']], 'exatamente uma antiga a tratar, e até 24 h é cancelar'); d = cena({ horas: 30 }); Trav.resolverPorPedido(d, PED, 888); assert.strictEqual((await antigas(d))[0].acao, 'devolucao');
    d = cena(); await semGravar(async () => { assert.strictEqual(Trav.resolverPorPedido(d, PED, 888), 0); }); assert.deepStrictEqual([avisos(d), aceito(d)], [['555', '777'], false], 'não gravou o aceite: o aviso fica');
    assert.strictEqual(Trav.resolverPorPedido(d, PED, 888), 1, 'e a próxima tentativa termina'); assert.ok(aceito(d));
    /* quem não sabe QUAL nota o ML aceitou (a etiqueta saiu, o envio foi embora) não fecha o conserto por dedução */
    d = cena(); assert.strictEqual(Trav.resolverPorPedido(d, PED), 0); assert.deepStrictEqual([avisos(d), aceito(d)], [['555', '777'], false]); assert.strictEqual(Trav.resolverPorPedido(d, PED, 999), 0, 'o ML aceitou uma TERCEIRA nota: a nova sobrou, alguém tem que olhar'); assert.ok(!aceito(d));
    d = cena({ semFechar: true }); assert.strictEqual(Trav.resolverPorPedido(d, PED), 0, 'criação em dúvida: o aviso fica');
    d = cena({ reg: null }); assert.strictEqual(Trav.resolverPorPedido(d, PED), 1, 'sem conserto, sai como sempre saiu'); d = cena({ reg: { teste: true } }); assert.strictEqual(Trav.resolverPorPedido(d, PED), 1);
    d = cena({ reg: null }); fs.writeFileSync(Reg.arquivo(d), '{ quebrado'); assert.strictEqual(Trav.resolverPorPedido(d, PED), 0, 'registro ilegível: não sei se há conserto aberto'); assert.strictEqual(Trav.resolverPorPedido(d, PED, 888), 0); assert.strictEqual(Trav.lista(d).length, 2, 'e a lista continua aparecendo');
    /* o que a tela diz */
    d = cena(); let t = Trav.lista(d).find((x) => x.nfe_id === 777); assert.deepStrictEqual([t.conserto, t.conserto_aberto], ['endereco', { estado: 'criada', nova_numero: '130800' }]); assert.ok(/^a nota nova 130800 desta venda já existe e o conserto não terminou\. Clique em Terminar o conserto/.test(t.como_resolver));
    t = Trav.lista(d).find((x) => x.nfe_id === 555); assert.ok(!('conserto_aberto' in t) && /emita outra no Bling/.test(t.como_resolver)); assert.ok(/não sei se a nota nova/.test(Trav.lista(cena({ semFechar: true })).find((x) => x.nfe_id === 777).como_resolver));

    /* ═══ 3. o envio foi embora com o conserto aberto: fica no aviso, e não pergunta ao ML a cada ciclo ═══ */
    d = cena(); let perguntas = 0; const ml = async (ped) => { perguntas++; return { status: ped === PED ? 'shipped' : 'ready_to_ship' }; }, t0 = Date.now();
    let e = await Trav.conferirEnvios(d, ml, { agora: t0 }); assert.deepStrictEqual([e.resolvidas, perguntas, avisos(d)], [0, 2, ['555', '777']]); await Trav.conferirEnvios(d, ml, { agora: t0 + 5 * 60000 }); assert.strictEqual(perguntas, 2, 'respeita o intervalo');
    Reg.aceita(d, 888); e = await Trav.conferirEnvios(d, ml, { agora: t0 + 31 * 60000 }); assert.deepStrictEqual([e.resolvidas, avisos(d)], [1, ['555']], 'terminado o conserto, sai');

    /* ═══ 4. a rotina F3: a janela, a lista de espera e o reenvio à mão ═══ */
    const f3 = (dir, o) => { const feitos = new Set(); return criarFluxoNFeML({ rotulo: o.rotulo || 'TESTE', envMaxNfeMl: 'T_MAX', envNfJanelaDias: 'T_JAN', envF3MaxChecagens: 'T_CHK', dirTravadas: dir, pecas: { tokenManager: { garantirToken: async () => 'tb', renovarToken: async () => 'tb' }, mlTokenManager: { garantirTokenML: async () => 'tml' },
      blingApi: { ME_LOJA_IDS: [7], mensagemCanalFaltando: () => 'x', enviarNFeParaLojaVirtual: async () => { if (o.nativo) return {}; throw new Error('nativo fora'); }, getNFesAutorizadas: async () => (o.janela || []).map((id) => ({ id })), getNFeDetalhe: async (tk, id) => ({ id, numero: 130800, numeroPedidoLoja: PED, xml: 'http://x', loja: { id: 7 }, situacao: 5 }), jaProcessado: (f, id) => feitos.has(String(id)), marcarProcessado: (f, id) => feitos.add(String(id)) },
      mlApi: { enviarNFeParaML: async () => { if (o.erro) throw o.erro; return {}; } } } }); };
    d = cena(); await f3(d, { janela: [888] }).rotinaNFeML(); assert.deepStrictEqual([avisos(d), aceito(d), (await antigas(d)).length], [['555'], true, 1], 'a janela entregou a nota nova: um lembrete, o de tratar a antiga');
    d = cena(); await semGravar(() => f3(d, { janela: [888] }).rotinaNFeML()); assert.deepStrictEqual([avisos(d), aceito(d)], [['555', '777'], false], 'entregou e não gravou: o aviso continua');
    d = cena(); await f3(d, { janela: [888], erro: new Error(CEP) }).rotinaNFeML(); assert.ok(avisos(d).includes('777') && !aceito(d), 'recusada de novo: nada é dado como aceito');
    { d = cena(); const ler = Espera.ler, aplicar = Espera.aplicar; Espera.ler = () => ({ 888: { numero: 130800, pedido_ml: PED, desde: new Date().toISOString(), proxima: 1 } }); Espera.aplicar = () => true; try { await f3(d, { janela: [] }).rotinaNFeML(); } finally { Espera.ler = ler; Espera.aplicar = aplicar; } assert.deepStrictEqual([avisos(d), aceito(d)], [['555'], true], 'a lista de espera'); }
    d = cena(); let r = await f3(d, {}).enviarNFeUnica(888); assert.deepStrictEqual([r.via, avisos(d), aceito(d)], ['ml-direto (bling falhou)', ['555'], true], 'o reenvio à mão'); d = cena(); await f3(d, { nativo: true }).enviarNFeUnica(888); assert.deepStrictEqual([avisos(d), aceito(d)], [['555', '777'], false], 'pelo Bling não há a resposta do ML: não é aceite');

    /* ═══ 5. a tela do conserto, nas três empresas ═══ */
    for (const emp of ['girassol', 'amb', 'good']) {
      const tela = (dir, o) => { o = o || {}; const mandou = [], buscou = []; const rota = R.criar({ empresa: emp, cacheDir: dir, json: (res, s, c) => { res.c = c; }, lerChaveAdmin: () => 'chave-aceite', validarSessao: () => null, ehAdmin: () => false, tokenML: async () => 'tok', blingWrite: async () => { throw new Error('não era pra escrever'); },
          blingGet: async () => ({ ok: true, status: 200, data: { data: { id: 888, numero: '130800', situacao: 5, xml: 'http://x', chaveAcesso: 'chave' in o ? o.chave : CHAVE } } }), enviarNFeParaML: async () => { mandou.push(1); if (o.erro) throw o.erro; },
          fetch: async (u) => { const c = u.replace('https://api.mercadolibre.com', ''); buscou.push(c); const v = c === '/orders/' + PED ? [200, { shipping: { id: 4455 } }] : c === '/shipments/4455' ? [200, { status: 'ready_to_ship' }] : c === '/shipments/4455/invoice_data?siteId=MLB' ? (o.noML || [404, {}]) : [404, {}]; return { ok: v[0] === 200, status: v[0], json: async () => v[1] }; } });
        return { mandou, buscou, pedir: async () => { const u = new URL('http://x' + CE.prefixoDe(emp) + '/nf-conserto-enviar?nf=777&confirma=sim'), res = {}; await rota({ headers: {} }, res, u, 'GET', u.pathname); return res.c; } }; };
      const naoPede = Object.assign(new Error('não é invoice_pending'), { mlStatus: 'ready_to_ship', mlSubstatus: 'ready_to_print' });
      d = cena(); let x = await tela(d).pedir(); assert.deepStrictEqual([x.ok, x.etapa, x.registro_gravado, x.saiu_do_aviso_do_checkout, x.fez, x.ja_estava_no_ml, avisos(d), aceito(d)], [true, 'no_ml', true, 1, ['mandou_xml_ao_ml'], undefined, ['555'], true], emp);
      /* o ML aceitou e não deu pra gravar: o aviso fica, a tela diz; a chamada seguinte termina sem mandar outra nota */
      d = cena(); x = await semGravar(() => tela(d).pedir()); assert.deepStrictEqual([x.ok, x.etapa, x.registro_gravado, x.saiu_do_aviso_do_checkout, avisos(d)], [true, 'no_ml', false, 0, ['555', '777']], emp + JSON.stringify(x)); assert.ok(/ACEITOU.*não consegui gravar.*Terminar o conserto/.test(x.leia));
      let v = tela(d, { erro: naoPede, noML: [200, { id: 1, fiscal_key: CHAVE }] }); x = await v.pedir(); assert.deepStrictEqual([x.ok, x.etapa, x.ja_estava_no_ml, x.fez, x.escreveu_algo, x.registro_gravado, avisos(d), aceito(d)], [true, 'no_ml', true, [], false, true, ['555'], true], emp + ': o ML já tem a nota nova: ' + JSON.stringify(x)); assert.ok(v.buscou.includes('/shipments/4455/invoice_data?siteId=MLB'));
      /* o ML tem OUTRA nota, ou não deu pra saber: nada é dado como aceito */
      d = cena(); x = await tela(d, { erro: naoPede, noML: [200, { invoice: { key: OUTRA } }] }).pedir(); assert.deepStrictEqual([x.ok, x.etapa, aceito(d), avisos(d).length], [false, 'ml_tem_outra_nota', false, 2], emp);
      for (const o of [{ noML: [404, {}] }, { noML: [200, {}] }, { noML: [200, { a: '9' + CHAVE }] }, { noML: [200, { k: CHAVE }], chave: null }, { noML: [200, { k: CHAVE }], chave: '123' }]) { d = cena(); x = await tela(d, Object.assign({ erro: naoPede }, o)).pedir(); assert.deepStrictEqual([x.ok, x.etapa, aceito(d)], [false, 'ml_nao_pede_nota', false], emp + JSON.stringify(o)); }
      d = cena(); v = tela(d, { erro: new Error(CEP), noML: [200, { k: CHAVE }] }); x = await v.pedir(); assert.deepStrictEqual([x.etapa, aceito(d), v.buscou.length], ['ml_recusou', false, 0], 'recusa não pergunta nem vira aceite');
      /* já estava anotado e o aviso ficou pra trás: sai agora, sem mandar nada */
      d = cena(); Reg.aceita(d, 888); v = tela(d); x = await v.pedir(); assert.deepStrictEqual([x.ja_estava, avisos(d), v.mandou.length], [true, ['555'], 0]);
    }

    /* ═══ 6. o painel e a rota de tirar o aviso ═══ */
    const pg = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8'), pega = (a, b) => { const i = pg.indexOf(a), j = pg.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return pg.slice(i, j); };
    const botao = (adm) => new Function('souAdmin', '_nfConserto', pega('function botaoConsertoNF(t){', 'async function tirarNFTravada(') + 'return botaoConsertoNF;')(() => adm, {}), aberta = { nfe_id: '777', numero: '130772', conserto: 'endereco', conserto_aberto: { estado: 'criada', nova_numero: '130800' } };
    assert.ok(/Terminar o conserto<\/button>/.test(botao(true)(aberta)) && /tirarNFTravada\('777','130772'\)/.test(botao(true)(aberta)) && botao(false)(aberta) === ''); const nova = botao(true)({ nfe_id: '777', numero: '1', conserto: 'endereco' }); assert.ok(/Consertar: emitir nota nova/.test(nova) && !/tirarNFTravada/.test(nova));
    const tirar = async (o) => { const fez = []; await new Function('souAdmin', 'confirm', 'fetch', 'toast', 'checarNFTravadas', pega('async function tirarNFTravada(', 'function _nfcMotivo(r){') + 'return tirarNFTravada;')(() => o.adm !== false, () => o.sim !== false, async (u) => { fez.push(u); return { json: async () => ({ ok: o.ok !== false }) }; }, (m) => fez.push(m.slice(0, 7)), () => fez.push('lista'))('777', '1'); return fez; };
    assert.deepStrictEqual([await tirar({}), await tirar({ ok: false }), await tirar({ sim: false }), await tirar({ adm: false })], [['{{PREFIXO}}/nf-travadas?resolver=777', '✓ aviso', 'lista'], ['{{PREFIXO}}/nf-travadas?resolver=777', 'não con', 'lista'], [], []]);
    const rc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-comuns.js'), 'utf8'), i = rc.indexOf("if (method === 'GET' && p === PREFIXO + '/nf-travadas') {"), corpo = rc.slice(i, rc.indexOf("if (method === 'GET' && p === PREFIXO + '/duplicatas') {", i)); assert.ok(i > 0);
    const rota = async (dir, qs, quem) => { let s, c; await new (Object.getPrototypeOf(async () => {}).constructor)('method', 'p', 'PREFIXO', 'urlObj', 'req', 'res', 'json', 'lerChaveAdmin', 'validarSessao', 'ehAdmin', 'CACHE_DIR', 'process', 'require', corpo)('GET', '/x/nf-travadas', '/x', new URL('http://x/x/nf-travadas' + qs), { headers: { cookie: quem } }, {}, (r2, st, o) => { s = st; c = o; }, (q, u) => u.searchParams.get('k') || '', (ck) => ck || null, (ss) => ss === 'dono', dir, process, (m) => (m === '../nf-travadas' ? Trav : require(m))); return [s, c && c.ok]; };
    for (const [qs, quem, espera, resta] of [['?resolver=777', '', [404, undefined], 2], ['?resolver=777', 'estoquista', [404, undefined], 2], ['?k=errada&resolver=777', '', [404, undefined], 2], ['?resolver=777', 'dono', [200, true], 1], ['?k=chave-aceite&resolver=777', '', [200, true], 1]]) { d = cena(); assert.deepStrictEqual([await rota(d, qs, quem), avisos(d).length], [espera, resta], qs + quem); }
  } finally { console.log = _l; console.warn = _w; console.error = _e; }
  console.log('ok — o aceite do ML é gravado antes de o aviso da nota recusada sair, na tela do conserto, na janela do F3, na lista de espera e no reenvio à mão; não gravou ou não se sabe qual nota foi aceita, o aviso fica e o conserto termina com um clique');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
