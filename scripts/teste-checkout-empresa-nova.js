/* 18/12/2026 — O CHECKOUT DA EMPRESA QUE SÓ EXISTE NO CONTRATO (auditoria do Codex de 14/12, A331).
   A capacidade "checkout" declarava uma pasta (`<loja>-checkout-offline`) que ninguém criava: a empresa nova ganhava o fiscal e
   ficava sem painel do galpão, dashboard e rotinas de venda. Aqui, com uma empresa que só existe no contrato ("aurora"):
     A. a conferência diz o que falta e recusa valor inválido — nunca inventa situação, loja, emitente ou alíquota;
     B. o fiscal montado pelo contrato entrega as MESMAS instâncias de token, e o F3 grava as notas travadas na pasta do checkout;
     C. as peças do lib/checkout acham o token do ML dela (o resolvedor do config-empresa) — e as três seguem na pasta delas;
     D. o checkout monta, responde nas rotas DELA com os dados DELA, e o Bling/ML dele saem pelo token do fiscal;
     E. a montagem de verdade (config/empresas.js): sobe com a configuração; sem ela o boot cai dizendo o quê e a saída; com
        SKIP_EMPRESAS ela some inteira.
   Marcador estável [CHECKOUT-EMPRESA-NOVA]. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'checkout-empresa-nova-'));
const contrato = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
const ficha = (id, nome, cap) => ({ id_canonico: id, nome, aliases: [id], slug_http: '/' + id, prefixo_env: id.toUpperCase() + '_',
  prefixo_env_historico: { devolucoes: id.toUpperCase() + '_', 'mover-pedidos': id.toUpperCase() + '_' }, prefixo_fiscal: id.toUpperCase() + '_',
  sufixo_tabelas: '_' + id, conta_marketplace: {}, dono_hoje: {}, dono_alvo: {}, capacidades: cap });
contrato.empresas.aurora = ficha('aurora', 'Aurora Comercio', ['fiscal', 'checkout', 'ml', 'magalu']);
contrato.empresas.borealis = ficha('borealis', 'Borealis Ltda', ['fiscal', 'ml']);
const arq = path.join(tmp, 'contrato.json');
fs.writeFileSync(arq, JSON.stringify(contrato));

/* tudo que a empresa grava fica no temporário; o contrato de teste vale pras peças que leem o registro sozinhas */
process.env.CONTRATO_EMPRESAS_ARQ = arq;
process.env.ADMIN_KEY = 'chave-do-teste-checkout-nova';
for (const id of ['AURORA', 'BOREALIS']) {
  process.env[id + '_ME_LOJA_IDS'] = '123456';
  for (const s of ['TOKEN_FILE', 'NF_TOKEN_FILE', 'ML_TOKEN_FILE']) process.env[id + '_' + s] = path.join(tmp, id.toLowerCase() + '-' + s.toLowerCase() + '.json');
}
process.env.AURORABKP_CACHE_DIR = path.join(tmp, 'cache-aurora');
process.env.AURORABKP_ARQUIVO_DIR = path.join(tmp, 'arquivo-aurora');
const CONFIG = {
  AURORABKP_SIT_ATENDIDO: '9',
  AURORABKP_LOJA_MKT: JSON.stringify({ 203000001: 'ml', 203000002: 'shopee' }),
  AURORABKP_EMITENTE: JSON.stringify({ razao: 'AURORA COMERCIO LTDA', cnpj: '11.222.333/0001-81', ie: '', endereco: 'Rua Teste, 1 - Sao Paulo - SP' }),
  AURORABKP_ALIQ: JSON.stringify({ '2026-11': 6.5, '2026-12': 6.5 }),
  AURORABKP_ALIQ_RESERVA: '7',
};
const semConfig = () => { for (const k of Object.keys(CONFIG)) delete process.env[k]; };
const comConfig = () => Object.assign(process.env, CONFIG);

/* B (espião montado ANTES do fiscal carregar: montar-empresa pega o criarFluxoNFeML na carga) */
const nfe = require('../lib/fiscal/nfe-ml-fluxo');
const _criarF3 = nfe.criarFluxoNFeML;
const f3Recebeu = {};
nfe.criarFluxoNFeML = (cfg) => { f3Recebeu[cfg.rotulo] = cfg; return _criarF3(cfg); };

const { carregar } = require('../lib/empresas/registro');
const reg = carregar({ caminho: arq, servico: 'mover-pedidos' });
const MC = require('../lib/checkout/montar-checkout-empresa');
const { montarEmpresa, pecasDaEmpresa } = require('../lib/fiscal/montar-empresa');
const { configCheckout } = require('../lib/checkout/config-empresa');

function chamar(handle, caminho, headers) {
  return new Promise((ok, falha) => {
    const res = { statusCode: 200, cab: {}, corpo: '',
      setHeader(k, v) { this.cab[String(k).toLowerCase()] = v; }, getHeader(k) { return this.cab[String(k).toLowerCase()]; },
      writeHead(s, h) { this.statusCode = s; Object.assign(this.cab, h || {}); return this; },
      write(c) { this.corpo += c; }, end(c) { if (c) this.corpo += c; ok({ status: this.statusCode, corpo: this.corpo, tratou: true }); } };
    const req = { method: 'GET', url: caminho, headers: headers || {}, on() {}, socket: { remoteAddress: '127.0.0.1' } };
    Promise.resolve(handle(req, res, new URL(caminho, 'http://localhost'), 'GET', new URL(caminho, 'http://localhost').pathname))
      .then(t => { if (t === false) ok({ tratou: false }); }, falha);
  });
}

(async () => {
  try {
    /* ═══ A. a conferência: o que é DELA não tem padrão ═══ */
    semConfig();
    let c = MC.conferirConfiguracao('aurora', { registro: reg });
    assert.strictEqual(c.ok, false);
    for (const n of ['AURORABKP_SIT_ATENDIDO', 'AURORABKP_LOJA_MKT', 'AURORABKP_ALIQ ', 'AURORABKP_ALIQ_RESERVA', 'o fiscal da empresa montado'])
      assert.ok(c.faltam.some(f => f.includes(n)), '[CHECKOUT-EMPRESA-NOVA] a conferência não acusou "' + n.trim() + '": ' + JSON.stringify(c.faltam));
    assert.ok(!c.faltam.some(f => f.includes('EMITENTE')), '[CHECKOUT-EMPRESA-NOVA] o emitente é aprendido da 1ª NF (15/09) — não pode ser exigido');
    assert.throws(() => MC.montarCheckoutEmpresa('aurora', { registro: reg }), /checkout de "aurora" pendente — falta: .*AURORABKP_SIT_ATENDIDO/,
      '[CHECKOUT-EMPRESA-NOVA] sem configuração a montagem tem que recusar dizendo o quê');
    const ruins = [
      ['AURORABKP_SIT_ATENDIDO', 'nove', 'AURORABKP_SIT_ATENDIDO'], ['AURORABKP_SIT_ATENDIDO', '0', 'AURORABKP_SIT_ATENDIDO'],
      ['AURORABKP_LOJA_MKT', '{"loja-x":"ml"}', 'loja/canal inválido'], ['AURORABKP_LOJA_MKT', '{"203":"marte"}', 'loja/canal inválido'],
      ['AURORABKP_LOJA_MKT', '{}', 'pelo menos uma loja'], ['AURORABKP_LOJA_MKT', '[1]', 'pelo menos uma loja'], ['AURORABKP_LOJA_MKT', '{ml}', 'não é JSON'],
      ['AURORABKP_EMITENTE', '{"razao":"X","cnpj":"123","endereco":"Y"}', 'cnpj (14 dígitos)'], ['AURORABKP_EMITENTE', '{"cnpj":"11222333000181","endereco":"Y"}', 'precisa de razao'],
      ['AURORABKP_ALIQ', '{"2026-12":0}', 'alíquota maior que zero'], ['AURORABKP_ALIQ', '{"dezembro":6}', 'AAAA-MM'],
      ['AURORABKP_ALIQ_RESERVA', '0', 'nunca zero'],
    ];
    for (const [env, valor, espera] of ruins) {
      comConfig(); process.env[env] = valor;
      c = MC.conferirConfiguracao('aurora', { registro: reg, pecasFiscais: { tokenManager: {}, mlTokenManager: {}, mlApi: {} } });
      assert.ok(!c.ok && c.faltam.some(f => f.includes(env) && f.includes(espera)), '[CHECKOUT-EMPRESA-NOVA] ' + env + '=' + valor + ' tinha que ser recusado (' + espera + '): ' + JSON.stringify(c.faltam));
    }
    comConfig(); delete process.env.AURORABKP_EMITENTE;
    c = MC.conferirConfiguracao('aurora', { registro: reg, pecasFiscais: { tokenManager: {}, mlTokenManager: {}, mlApi: {} } });
    assert.ok(c.ok && c.cfg.EMITENTE === undefined, '[CHECKOUT-EMPRESA-NOVA] sem o emitente declarado, monta (ele vem do XML da 1ª NF): ' + JSON.stringify(c.faltam));
    comConfig();
    c = MC.conferirConfiguracao('aurora', { registro: reg, pecasFiscais: { tokenManager: {}, mlTokenManager: {}, mlApi: {} } });
    assert.deepStrictEqual(c.cfg.EMITENTE, { razao: 'AURORA COMERCIO LTDA', cnpj: '11222333000181', ie: '', endereco: 'Rua Teste, 1 - Sao Paulo - SP' }, '[CHECKOUT-EMPRESA-NOVA] o declarado vale (CNPJ só com dígitos)');
    c = MC.conferirConfiguracao('borealis', { registro: reg });
    assert.ok(!c.ok && /capacidade "checkout"/.test(c.faltam[0]), '[CHECKOUT-EMPRESA-NOVA] empresa sem a capacidade não ganha checkout');
    c = MC.conferirConfiguracao('naoexiste', { registro: reg });
    assert.ok(!c.ok && /não está no contrato/.test(c.faltam[0]), '[CHECKOUT-EMPRESA-NOVA] empresa fora do contrato é recusada');

    /* ═══ B. o fiscal do contrato: as mesmas instâncias, e as travadas na pasta do checkout ═══ */
    montarEmpresa('aurora', { registro: reg });
    montarEmpresa('borealis', { registro: reg });
    const pf = pecasDaEmpresa('aurora');
    assert.ok(pf && pf.tokenManager && pf.mlTokenManager && pf.mlApi && pf.nfTokenManager, '[CHECKOUT-EMPRESA-NOVA] o fiscal montado não entrega as peças');
    assert.strictEqual(pecasDaEmpresa('aurora'), pf, '[CHECKOUT-EMPRESA-NOVA] as peças são as MESMAS a cada pedido');
    assert.strictEqual(pecasDaEmpresa('amb'), null, '[CHECKOUT-EMPRESA-NOVA] empresa de pasta não passa pelo montador');
    assert.strictEqual(f3Recebeu.AURORA && f3Recebeu.AURORA.dirTravadas, process.env.AURORABKP_CACHE_DIR,
      '[CHECKOUT-EMPRESA-NOVA] o F3 da empresa com checkout grava as travadas na pasta do checkout dela');
    /* 22/12 (Codex A080): sem checkout a pasta deixou de ser a raiz comum — é a da própria empresa (scripts/teste-fiscal-contrato-avisos-isolados.js) */
    assert.strictEqual(f3Recebeu.BOREALIS && f3Recebeu.BOREALIS.dirTravadas, '/data/borealis/nf-avisos', '[CHECKOUT-EMPRESA-NOVA] sem checkout, as recusas do F3 ficam na pasta da própria empresa (não na do checkout de ninguém)');
    assert.strictEqual(MC.cacheDirDe('aurora', { registro: reg }), process.env.AURORABKP_CACHE_DIR);
    { const v = process.env.AURORABKP_CACHE_DIR; delete process.env.AURORABKP_CACHE_DIR;
      assert.strictEqual(MC.cacheDirDe('aurora', { registro: reg }), '/data/cache-offline/aurora', '[CHECKOUT-EMPRESA-NOVA] a pasta padrão é a da empresa');
      process.env.AURORABKP_CACHE_DIR = v; }

    /* ═══ C. o token do ML pelas peças: o do fiscal dela; as três, o da pasta ═══ */
    let mlAurora; try { mlAurora = configCheckout('aurora').carregarMlTokenManager(); } catch (e) { mlAurora = '(não carregou: a empresa do contrato não tem pasta de token)'; }
    assert.strictEqual(mlAurora, pf.mlTokenManager, '[CHECKOUT-EMPRESA-NOVA] as peças do checkout usam o token do ML do fiscal DELA');
    assert.strictEqual(configCheckout('amb').carregarMlTokenManager(), require('../ambtotal/mlTokenManager'), '[CHECKOUT-EMPRESA-NOVA] a AMB segue no da pasta dela');
    assert.strictEqual(configCheckout('good').carregarMlTokenManager(), require('../good/mlTokenManager'));
    assert.strictEqual(configCheckout('girassol').carregarMlTokenManager(), require('../girassol/mlTokenManager'));
    const libCk = path.join(raiz, 'lib', 'checkout');
    const restos = fs.readdirSync(libCk).filter(f => f.endsWith('.js')).filter(f => /require\([^)]*mlTokenManager\)\s*\)/.test(fs.readFileSync(path.join(libCk, f), 'utf8')));
    assert.deepStrictEqual(restos, [], '[CHECKOUT-EMPRESA-NOVA] peça do lib/checkout dando require no CAMINHO do token do ML (a empresa do contrato não tem pasta): ' + restos.join(', '));

    /* ═══ D. o checkout monta, responde nas rotas DELA, e sai pelo token do fiscal ═══ */
    const mod = MC.montarCheckoutEmpresa('aurora', { registro: reg });
    assert.strictEqual(mod.id, 'aurora-checkout-offline', '[CHECKOUT-EMPRESA-NOVA] o módulo é o checkout DELA');
    assert.strictEqual(mod.nome, 'Aurora Comercio Checkout Offline');
    for (const k of ['backupCache', 'backfillNF', 'mlSyncFees', 'shopeeKeepAlive', 'noturna', 'cacaMagalu', 'cacaMagaluProvisorios']) {
      assert.strictEqual(typeof mod.rotinas[k], 'function', '[CHECKOUT-EMPRESA-NOVA] rotina ' + k);
      assert.ok(typeof mod.crons[k] === 'string' && mod.crons[k].trim().split(/\s+/).length === 5, '[CHECKOUT-EMPRESA-NOVA] cron ' + k);
    }
    assert.strictEqual(mod.crons.noturna, configCheckout('aurora').madrugada);
    assert.strictEqual(typeof mod.bootstrap, 'function');
    const handle = mod.routes(() => Promise.resolve({}));
    let r = await chamar(handle, '/aurora-checkout-offline/api/contexto');
    assert.ok(r.tratou && r.status === 200, '[CHECKOUT-EMPRESA-NOVA] /api/contexto dela não respondeu: ' + JSON.stringify(r).slice(0, 200));
    const ctx = JSON.parse(r.corpo);
    assert.deepStrictEqual([ctx.empresa, ctx.nome, ctx.modulo, ctx.capacidades.checkout, ctx.capacidades.magalu], ['aurora', 'Aurora Comercio', 'aurora-checkout-offline', true, true],
      '[CHECKOUT-EMPRESA-NOVA] o contexto é o DELA');
    r = await chamar(handle, '/aurora-checkout-offline/dashboard', { 'x-admin-key': process.env.ADMIN_KEY });
    assert.ok(r.tratou && r.status === 200, '[CHECKOUT-EMPRESA-NOVA] o dashboard dela não abriu: ' + String(r.corpo || '').slice(0, 200));
    assert.ok(r.corpo.includes("const MOD = '/aurora-checkout-offline';") && r.corpo.includes('Aurora Comercio'), '[CHECKOUT-EMPRESA-NOVA] o dashboard é o DELA (rotas e nome)');
    assert.ok(!r.corpo.includes("const MOD = '/amb-checkout-offline';"), '[CHECKOUT-EMPRESA-NOVA] o dashboard dela não aponta pra AMB');
    { const m = r.corpo.match(/const DEFAULT_ALIQ = (\{[^;]*\});/);
      assert.ok(m, '[CHECKOUT-EMPRESA-NOVA] o dashboard não traz as alíquotas');
      const al = JSON.parse(m[1]), prox = (new Date().getFullYear() + 1) + '-01';
      assert.deepStrictEqual([al['2026-11'], al['2026-12'], al['2026-01'], al[prox]], [6.5, 6.5, 7, 7],
        '[CHECKOUT-EMPRESA-NOVA] as alíquotas do dashboard são as DELA, e o mês fora da lista leva a RESERVA (a mesma que o backfill grava), não o último mês: ' + m[1].slice(0, 200)); }
    r = await chamar(handle, '/amb-checkout-offline/api/contexto');
    assert.strictEqual(r.tratou, false, '[CHECKOUT-EMPRESA-NOVA] o checkout dela não atende rota da AMB');

    /* o Bling e o ML do checkout saem pelos gerenciadores do fiscal (o espião troca o token das MESMAS instâncias) */
    const vistos = [];
    const blingOrig = pf.tokenManager.garantirToken, mlOrig = pf.mlTokenManager.garantirTokenML;
    pf.tokenManager.garantirToken = async () => { vistos.push('bling'); throw new Error('ESPIAO-BLING-AURORA'); };
    pf.mlTokenManager.garantirTokenML = async () => { vistos.push('ml'); throw new Error('ESPIAO-ML-AURORA'); };
    try {
      r = await chamar(handle, '/aurora-checkout-offline/descobrir-ids', { 'x-admin-key': process.env.ADMIN_KEY });
    } finally { pf.tokenManager.garantirToken = blingOrig; pf.mlTokenManager.garantirTokenML = mlOrig; }
    assert.ok(r.tratou, '[CHECKOUT-EMPRESA-NOVA] /descobrir-ids dela não respondeu');
    assert.ok(vistos.includes('bling'), '[CHECKOUT-EMPRESA-NOVA] o Bling do checkout NÃO passou pelo gerenciador de token do fiscal dela (dois gerenciadores no mesmo token derrubam um ao outro)');
    assert.ok(vistos.includes('ml'), '[CHECKOUT-EMPRESA-NOVA] o ML do checkout NÃO passou pelo gerenciador de token do fiscal dela');
    assert.ok(!r.corpo.includes(process.env.ADMIN_KEY), '[CHECKOUT-EMPRESA-NOVA] a resposta não devolve a chave');

    /* ═══ E. a montagem de verdade: config/empresas.js ═══ */
    const ENVS_DIR = ['ML_FULL_DIR', 'RESPOSTAS_DATA_DIR', 'AUTO_MSG_DATA_DIR', 'BACKUP_DATA_DIR', 'BLING_RITMO_DIR', 'TIKTOK_CACHE_DIR', 'FRAGIL_DATA_DIR',
      'MAGALU_DATA_DIR', 'AMBBKP_ARQUIVO_DIR', 'AMBBKP_CACHE_DIR', 'GIRABKP_ARQUIVO_DIR', 'GIRABKP_CACHE_DIR', 'GOODBKP_ARQUIVO_DIR', 'GOODBKP_CACHE_DIR'];
    const base = Object.assign({}, process.env, { EMPRESAS: 'amb,aurora', SKIP_EMPRESAS: '' });
    for (const e of ENVS_DIR) base[e] = path.join(tmp, 'cfg-' + e.toLowerCase());
    const CFG = 'const m = require(' + JSON.stringify(path.join(raiz, 'config', 'empresas.js')) + '); console.log("IDS=" + JSON.stringify(m.map(x => x.id))); process.exit(0);';
    const rodar = (env) => { const x = spawnSync(process.execPath, ['-e', CFG], { cwd: raiz, env, encoding: 'utf8', timeout: 90000 }); return { cod: x.status, saida: String(x.stdout || '') + String(x.stderr || '') }; };
    const ids = (s) => JSON.parse((s.match(/IDS=(\[.*\])/) || [0, 'null'])[1]);

    let x = rodar(base);
    assert.strictEqual(x.cod, 0, '[CHECKOUT-EMPRESA-NOVA] com a configuração, a montagem tem que subir: ' + x.saida.slice(-600));
    assert.ok(ids(x.saida).includes('aurora') && ids(x.saida).includes('aurora-checkout-offline'), '[CHECKOUT-EMPRESA-NOVA] subiu o fiscal e o checkout dela: ' + JSON.stringify(ids(x.saida)));
    assert.ok(ids(x.saida).includes('amb-checkout-offline'), '[CHECKOUT-EMPRESA-NOVA] a AMB segue com o checkout da pasta dela');
    assert.ok(/checkout de "aurora" montado a partir do contrato/.test(x.saida));

    const semSit = Object.assign({}, base); delete semSit.AURORABKP_SIT_ATENDIDO;
    x = rodar(semSit);
    assert.notStrictEqual(x.cod, 0, '[CHECKOUT-EMPRESA-NOVA] empresa ligada com checkout sem configuração não pode subir como loja fantasma');
    assert.ok(/pendente — falta: AURORABKP_SIT_ATENDIDO/.test(x.saida) && /SKIP_EMPRESAS=aurora/.test(x.saida) && /tire "checkout" das capacidades de aurora/.test(x.saida),
      '[CHECKOUT-EMPRESA-NOVA] o boot tem que dizer o que falta e as saídas: ' + x.saida.slice(-500));

    x = rodar(Object.assign({}, semSit, { SKIP_EMPRESAS: 'aurora-checkout-offline' }));
    assert.strictEqual(x.cod, 0, '[CHECKOUT-EMPRESA-NOVA] SKIP_EMPRESAS com o id do checkout desliga só ele (nem pede a configuração dele): ' + x.saida.slice(-400));
    assert.ok(ids(x.saida).includes('aurora') && !ids(x.saida).includes('aurora-checkout-offline'), '[CHECKOUT-EMPRESA-NOVA] SKIP do checkout: o fiscal fica, o checkout sai');
    assert.ok(/aplicação "aurora-checkout-offline" pulada \(SKIP_EMPRESAS\)/.test(x.saida));
    assert.ok(/só o checkout: SKIP_EMPRESAS=aurora-checkout-offline/.test(rodar(semSit).saida), '[CHECKOUT-EMPRESA-NOVA] a recusa ensina a desligar só o checkout');

    x = rodar(Object.assign({}, semSit, { SKIP_EMPRESAS: 'aurora' }));
    assert.strictEqual(x.cod, 0, '[CHECKOUT-EMPRESA-NOVA] SKIP_EMPRESAS tira a empresa inteira (o rollback do embarque): ' + x.saida.slice(-400));
    assert.ok(!ids(x.saida).some(i => /aurora/.test(i)), '[CHECKOUT-EMPRESA-NOVA] com SKIP, nada dela sobe');

    const semCap = JSON.parse(JSON.stringify(contrato)); semCap.empresas.aurora.capacidades = ['fiscal', 'ml', 'magalu'];
    const arq2 = path.join(tmp, 'contrato-sem-checkout.json'); fs.writeFileSync(arq2, JSON.stringify(semCap));
    x = rodar(Object.assign({}, semSit, { CONTRATO_EMPRESAS_ARQ: arq2 }));
    assert.strictEqual(x.cod, 0, '[CHECKOUT-EMPRESA-NOVA] sem a capacidade, o fiscal sobe sozinho: ' + x.saida.slice(-400));
    assert.ok(ids(x.saida).includes('aurora') && !ids(x.saida).includes('aurora-checkout-offline'), '[CHECKOUT-EMPRESA-NOVA] sem a capacidade, sem checkout');

    console.log('ok — [CHECKOUT-EMPRESA-NOVA] a empresa do contrato ganha o checkout da AMB com os dados DELA e o token do fiscal dela; sem configuração recusa dizendo o quê; SKIP tira tudo');
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(0);
  } catch (e) {
    console.error(e && e.stack || e);
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(1);
  }
})();
