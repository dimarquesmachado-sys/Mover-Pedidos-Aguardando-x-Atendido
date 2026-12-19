'use strict';
/* 19/12/2026 — O FISCAL DA EMPRESA DO CONTRATO RECEBE TUDO O QUE AS TRÊS RECEBEM (nivelar por cima).
   O dono: "não tem q diminuir … se ver q tem mais funções, tem mais recursos, ela q tem que ser espelho pras outras". A empresa
   montada pelo contrato (lib/fiscal/montar-empresa) entregava à fábrica do módulo fiscal cinco peças a menos que as três
   (getNFsSituacaoConsulta, nfEstaEmConsulta, getNFDetalhe, getIEPorCNPJ, getCidadePorCEP): o robô do "Consultar situação" e as
   rotas de detalhe da NF, IE e CEP respondiam "esta empresa não expõe …", e a vigia do "Consultar situação" nunca ligava.
   Aqui:
     A. PARIDADE — toda peça que a Girassol, a GOOD ou a AMB entregam à fábrica, a empresa do contrato também entrega (peça nova
        numa das três sem chegar aqui volta a falhar este teste: é o aviso, não uma lista pra lembrar);
     B. COMPORTAMENTO — o robô do "Consultar situação" da empresa nova passa da recusa e vai ao token de NF DELA.
   Marcador estável [FISCAL-CONTRATO-NIVELADO]. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fiscal-contrato-nivelado-'));
for (const n of ['ME_LOJA_IDS', 'AMB_ME_LOJA_IDS', 'GOOD_ME_LOJA_IDS', 'AURORA_ME_LOJA_IDS']) process.env[n] = '111222333';
for (const s of ['TOKEN_FILE', 'NF_TOKEN_FILE', 'ML_TOKEN_FILE']) process.env['AURORA_' + s] = path.join(tmp, 'aurora-' + s.toLowerCase() + '.json');

/* o espião vai ANTES de as pastas e o montador carregarem (eles pegam a fábrica na carga) */
const CM = require('../lib/fiscal/criar-modulo');
const _criar = CM.criarModuloFiscal;
const recebeu = {};
CM.criarModuloFiscal = (cfg) => { recebeu[cfg.id] = cfg; return _criar(cfg); };

const contrato = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
contrato.empresas.aurora = { id_canonico: 'aurora', nome: 'Aurora Comercio', aliases: ['aurora'], slug_http: '/aurora', prefixo_env: 'AURORA_',
  prefixo_env_historico: { devolucoes: 'AURORA_', 'mover-pedidos': 'AURORA_' }, prefixo_fiscal: 'AURORA_', sufixo_tabelas: '_aurora',
  conta_marketplace: {}, dono_hoje: {}, dono_alvo: {}, capacidades: ['fiscal', 'ml'] };
const arq = path.join(tmp, 'contrato.json');
fs.writeFileSync(arq, JSON.stringify(contrato));
const reg = require('../lib/empresas/registro').carregar({ caminho: arq, servico: 'mover-pedidos' });

(async () => {
  try {
    for (const pasta of ['girassol', 'good', 'ambtotal']) require('../' + pasta);
    const nova = require('../lib/fiscal/montar-empresa').montarEmpresa('aurora', { registro: reg });
    const ids = Object.keys(recebeu);
    for (const id of ['girassol', 'good', 'amb', 'aurora']) assert.ok(recebeu[id], '[FISCAL-CONTRATO-NIVELADO] a fábrica não montou "' + id + '" (montou: ' + ids.join(', ') + ')');

    /* A. paridade */
    const daNova = new Set(Object.keys(recebeu.aurora.pecas).filter(k => recebeu.aurora.pecas[k] != null));
    for (const id of ['girassol', 'good', 'amb']) {
      const faltam = Object.keys(recebeu[id].pecas).filter(k => recebeu[id].pecas[k] != null && !daNova.has(k));
      assert.deepStrictEqual(faltam, [], '[FISCAL-CONTRATO-NIVELADO] a empresa do contrato recebe menos que "' + id + '": ' + faltam.join(', ') +
        ' — nivelar por cima: entregue a peça também em lib/fiscal/montar-empresa.js');
    }
    for (const k of ['getNFsSituacaoConsulta', 'nfEstaEmConsulta', 'getNFDetalhe', 'getIEPorCNPJ', 'getCidadePorCEP']) {
      assert.strictEqual(typeof recebeu.aurora.pecas[k], 'function', '[FISCAL-CONTRATO-NIVELADO] ' + k + ' tem que ser função');
    }

    /* B. o robô do "Consultar situação" da empresa nova: passa da recusa e vai ao token de NF DELA (sem token no disco: o erro é o dela) */
    const handle = nova.routes(() => Promise.resolve({}));
    const corpo = await new Promise((ok, falha) => {
      const res = { statusCode: 200, setHeader() {}, writeHead(s) { this.statusCode = s; return this; }, end(c) { ok({ status: this.statusCode, j: JSON.parse(String(c || '{}')) }); } };
      const url = new URL('http://localhost/aurora/robo/nfs-consultar-situacao');
      Promise.resolve(handle({ method: 'GET', url: url.pathname, headers: {} }, res, url)).catch(falha);
    });
    assert.ok(!/não expõe/.test(JSON.stringify(corpo.j)), '[FISCAL-CONTRATO-NIVELADO] o robô do "Consultar situação" ainda recusa a empresa do contrato: ' + JSON.stringify(corpo.j));
    assert.ok(corpo.status === 500 && /AURORA NF/.test(String(corpo.j.error)) && /\/aurora\/setup-nf/.test(String(corpo.j.error)),
      '[FISCAL-CONTRATO-NIVELADO] o robô tem que ir ao token de NF DELA (sem token: pede o /aurora/setup-nf) — veio ' + JSON.stringify(corpo));

    console.log('ok — [FISCAL-CONTRATO-NIVELADO] a empresa do contrato recebe toda peça fiscal que as três recebem; o "Consultar situação" dela usa o token de NF dela');
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(0);
  } catch (e) {
    console.error(e && e.stack || e);
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(1);
  }
})();
