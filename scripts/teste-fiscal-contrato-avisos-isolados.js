'use strict';
/* 22/12/2026 (Codex A080) — A EMPRESA DO CONTRATO TEM A FILA DE RECUSAS DELA E A VIGIA DELA.
   A empresa montada pelo contrato (lib/fiscal/montar-empresa) SEM checkout ficava sem pasta de avisos: o F3 gravava as notas
   que o ML recusa na raiz comum (/data/_nf_travadas.json) — duas empresas dividiam o arquivo e a recusa de uma trocava a da
   outra com o mesmo id de nota — e a vigia do "Consultar situação" nunca ligava. Aqui, com DUAS lojas fictícias sem pasta:
     A. cada uma entrega ao F3 e à fábrica do módulo a pasta DELA (nunca a raiz comum, nunca a da outra);
     B. a mesma nota (mesmo id) recusada nas duas fica guardada nas duas, cada uma com o pedido dela;
     C. a vigia de cada uma está ligada e o aviso de uma não aparece na outra;
     D. desligar a vigia é decisão explícita (`excecoes.vigiaSituacao: false`) — e a fila continua isolada.
   Marcador estável [CONTRATO-AVISOS-ISOLADOS]. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const M = '[CONTRATO-AVISOS-ISOLADOS] ';
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'contrato-avisos-'));
const LOJAS = ['aurora', 'boreal', 'cometa'];
for (const l of LOJAS) {
  process.env[l.toUpperCase() + '_ME_LOJA_IDS'] = '111222333';
  for (const s of ['TOKEN_FILE', 'NF_TOKEN_FILE', 'ML_TOKEN_FILE']) process.env[l.toUpperCase() + '_' + s] = path.join(tmp, l + '-' + s.toLowerCase() + '.json');
}
delete process.env.CACHE_DIR;

/* os espiões vão ANTES de o montador carregar (ele pega as fábricas na carga) */
const CM = require('../lib/fiscal/criar-modulo');
const _criar = CM.criarModuloFiscal;
const modulo = {};
CM.criarModuloFiscal = (cfg) => { modulo[cfg.id] = cfg; return _criar(cfg); };
const F3 = require('../lib/fiscal/nfe-ml-fluxo');
const _f3 = F3.criarFluxoNFeML;
const f3 = {};
F3.criarFluxoNFeML = (cfg) => { f3[String(cfg.rotulo).toLowerCase()] = cfg; return _f3(cfg); };

const contrato = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
for (const l of LOJAS) {
  const P = l.toUpperCase() + '_';
  contrato.empresas[l] = { id_canonico: l, nome: l + ' Comercio', aliases: [l], slug_http: '/' + l, prefixo_env: P,
    prefixo_env_historico: { devolucoes: P, 'mover-pedidos': P }, prefixo_fiscal: P, sufixo_tabelas: '_' + l,
    conta_marketplace: {}, dono_hoje: {}, dono_alvo: {}, capacidades: ['fiscal', 'ml'] };
}
const arq = path.join(tmp, 'contrato.json');
fs.writeFileSync(arq, JSON.stringify(contrato));
const reg = require('../lib/empresas/registro').carregar({ caminho: arq, servico: 'mover-pedidos' });
const nfT = require('../lib/nf-travadas');
const CEP = 'NFe receiver zipcode must be the same as the sale';

const chamar = (mod, loja, corpo) => new Promise((ok, falha) => {
  const handle = mod.routes(() => Promise.resolve(corpo));
  const res = { statusCode: 200, setHeader() {}, writeHead(s) { this.statusCode = s; return this; }, end(c) { ok({ status: this.statusCode, j: JSON.parse(String(c || '{}')) }); } };
  const url = new URL('http://localhost/' + loja + '/robo/nfs-consultar-situacao/resultado');
  Promise.resolve(handle({ method: 'POST', url: url.pathname, headers: {} }, res, url)).catch(falha);
});

(async () => {
  try {
    const { montarEmpresa } = require('../lib/fiscal/montar-empresa');
    const mods = {};
    for (const l of LOJAS) mods[l] = montarEmpresa(l, { registro: reg, excecoes: Object.assign({ dirDados: path.join(tmp, 'dados', l) }, l === 'cometa' ? { vigiaSituacao: false } : {}) });

    /* A. a pasta de cada uma */
    const dirs = LOJAS.map((l) => modulo[l].dirTravadas);
    for (const l of LOJAS) {
      const d = modulo[l].dirTravadas;
      assert.strictEqual(d, path.join(tmp, 'dados', l) + '/nf-avisos', M + l + ': a pasta dos avisos é <pasta da empresa>/nf-avisos — veio ' + d);
      assert.strictEqual(f3[l].dirTravadas, d, M + l + ': o F3 tem que receber a MESMA pasta que a fábrica do módulo (veio ' + f3[l].dirTravadas + ')');
    }
    assert.strictEqual(new Set(dirs).size, LOJAS.length, M + 'cada empresa com a pasta DELA: ' + dirs.join(' · '));

    /* B. a mesma nota (mesmo id) recusada nas duas: as duas ficam, cada uma com o pedido dela */
    for (const l of ['aurora', 'boreal']) assert.ok(nfT.registrar(f3[l].dirTravadas, { nfeId: '5001', numero: '1', pedidoML: 'PED-' + l, erro: CEP }).gravou, M + l + ': a recusa não gravou');
    for (const l of ['aurora', 'boreal']) assert.deepStrictEqual(nfT.lista(modulo[l].dirTravadas).map((t) => t.pedido_ml), ['PED-' + l], M + l + ': a recusa dela foi trocada pela da outra');

    /* C. a vigia de cada uma está ligada, e o aviso de uma não aparece na outra */
    const res = [{ id: '7001', numero: '70', via: 'nao_autorizada', cStat: '217', xMotivo: 'NF-e nao consta na base de dados da SEFAZ' }];
    let r = await chamar(mods.aurora, 'aurora', { resultados: res, origem: 'teste' });
    assert.ok(r.status === 200 && r.j.ok === true && r.j.recebidos === 1, M + 'a vigia da aurora não está ligada: ' + JSON.stringify(r));
    assert.deepStrictEqual(nfT.avisosDoTipo(modulo.aurora.dirTravadas, 'consultar_situacao').map((a) => a.nfe_id), ['7001'], M + 'o aviso da aurora não ficou na pasta dela');
    assert.deepStrictEqual(nfT.avisosDoTipo(modulo.boreal.dirTravadas, 'consultar_situacao'), [], M + 'o aviso da aurora apareceu na boreal');
    r = await chamar(mods.boreal, 'boreal', { resultados: res, origem: 'teste' });
    assert.ok(r.j.ok === true && r.j.recebidos === 1, M + 'a vigia da boreal não está ligada: ' + JSON.stringify(r));
    assert.strictEqual(nfT.lista(modulo.boreal.dirTravadas).length, 2, M + 'boreal: a recusa do ML e o aviso da vigia, os dois na pasta dela');
    assert.strictEqual(nfT.lista(modulo.aurora.dirTravadas).length, 2, M + 'aurora: continua com os dois dela');

    /* D. desligar é explícito — e a fila segue isolada */
    assert.strictEqual(modulo.aurora.vigiaSituacao, undefined, M + 'sem pedir, a vigia vem ligada');
    r = await chamar(mods.cometa, 'cometa', { resultados: res, origem: 'teste' });
    assert.ok(r.j.ok === false && /não tem a vigia/.test(String(r.j.erro)), M + 'a cometa pediu a vigia desligada e ela respondeu: ' + JSON.stringify(r));
    assert.ok(!fs.existsSync(path.join(modulo.cometa.dirTravadas, '_nf_travadas.json')), M + 'vigia desligada não grava aviso');
    assert.ok(nfT.registrar(f3.cometa.dirTravadas, { nfeId: '5001', numero: '1', pedidoML: 'PED-cometa', erro: CEP }).gravou);
    assert.deepStrictEqual(nfT.lista(modulo.cometa.dirTravadas).map((t) => t.pedido_ml), ['PED-cometa'], M + 'a fila da cometa é dela mesmo com a vigia desligada');

    console.log('ok — [CONTRATO-AVISOS-ISOLADOS] empresa do contrato sem checkout: fila de recusas e vigia do "Consultar situação" na pasta dela; desligar a vigia é explícito');
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(0);
  } catch (e) {
    console.error(e && e.stack || e);
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(1);
  }
})();
