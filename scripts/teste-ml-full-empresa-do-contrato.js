'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 22/12 (Codex A086) — O ML FULL ATENDE A EMPRESA NOVA SEM CÓDIGO.
   O ml-full.js tinha dois mapas fixos (o token do ML e o do Bling das três com pasta): a quarta empresa, mesmo com o fiscal
   montado pelo contrato e a capacidade `ml-full` declarada, era "empresa desconhecida" pra vigia. Aqui, com uma empresa
   fictícia montada pela fábrica de verdade (lib/fiscal/montar-empresa) e o registro de verdade (num contrato temporário):
     A. habilitada (ml-full no contrato): a vigia a seleciona pelo id E pelo apelido, e os tokens que o ML Full usa são os
        DOIS gerenciadores do fiscal dela (as mesmas instâncias);
     B. a vigia diária a inicia (não é mais `empresa_desconhecida`);
     C. sem a capacidade `ml-full`, ou sem ter sido montada, continua desconhecida;
     D. as três de sempre seguem pelo mapa delas, e o padrão da vigia continua só a empresa que o dono escolheu.
   Marcador estável [ML-FULL-CONTRATO]. */
process.env.ML_FULL_EXPEDIENTE = 'off';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const M = '[ML-FULL-CONTRATO] ';
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mlfull-contrato-'));
process.env.ML_FULL_DIR = path.join(tmp, 'ml-full');
fs.mkdirSync(process.env.ML_FULL_DIR, { recursive: true });
const NOVAS = { aurora: ['fiscal', 'ml', 'ml-full'], boreal: ['fiscal', 'ml'], cometa: ['fiscal', 'ml', 'ml-full'] };
const contrato = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
for (const [l, caps] of Object.entries(NOVAS)) {
  const P = l.toUpperCase() + '_';
  process.env[P + 'ME_LOJA_IDS'] = '111222333';
  for (const s of ['TOKEN_FILE', 'NF_TOKEN_FILE', 'ML_TOKEN_FILE']) process.env[P + s] = path.join(tmp, l + '-' + s.toLowerCase() + '.json');
  contrato.empresas[l] = { id_canonico: l, nome: l + ' Comercio', aliases: [l, l + '-loja'], slug_http: '/' + l, prefixo_env: P,
    prefixo_env_historico: { devolucoes: P, 'mover-pedidos': P }, prefixo_fiscal: P, sufixo_tabelas: '_' + l,
    conta_marketplace: {}, dono_hoje: {}, dono_alvo: {}, capacidades: caps };
}
const arq = path.join(tmp, 'contrato.json');
fs.writeFileSync(arq, JSON.stringify(contrato));
process.env.CONTRATO_EMPRESAS_ARQ = arq;
delete process.env.ML_FULL_VIGIA_EMPRESAS;
require('./_porteiro-relogio-de-teste');

const reg = require('../lib/empresas/registro').carregar({ caminho: arq, servico: 'mover-pedidos' });
const { montarEmpresa, pecasDaEmpresa } = require('../lib/fiscal/montar-empresa');
const mf = require('../ml-full');
const I = mf._interno;
const vigia = setTimeout(() => { console.error('✗ o teste não terminou em 60 s'); process.exit(1); }, 60000);

(async () => {
  try {
    /* C — antes de montar: com ml-full no contrato mas sem o fiscal montado neste processo, é desconhecida */
    assert.deepStrictEqual(I._empresasDoFull().sort(), ['amb', 'girassol', 'good'], M + 'C: sem montar, só as três (veio ' + I._empresasDoFull() + ')');
    await assert.rejects(I.garantirTokenBling('aurora'), /empresa desconhecida/, M + 'C: aurora ainda não montada');

    for (const l of ['aurora', 'boreal']) montarEmpresa(l, { registro: reg, excecoes: { dirDados: path.join(tmp, 'dados', l) } });   /* a cometa NÃO é montada */
    const pecas = pecasDaEmpresa('aurora');
    /* os gerenciadores da aurora: marcados pra provar que são ESTES que o ML Full chama */
    let pediuML = 0, pediuBling = 0;
    pecas.mlTokenManager.garantirTokenML = async () => { pediuML++; return 'ml-da-aurora'; };
    pecas.tokenManager.garantirToken = async () => { pediuBling++; return 'bling-da-aurora'; };

    /* A — a lista, a seleção (id e apelido) e os dois clientes */
    assert.deepStrictEqual(I._empresasDoFull().sort(), ['amb', 'aurora', 'girassol', 'good'], M + 'A: a aurora (ml-full + montada) entra; a boreal (sem ml-full) e a cometa (não montada) não — veio ' + I._empresasDoFull());
    for (const pedido of ['aurora', 'aurora-loja', 'AURORA']) {
      const sel = mf.vigiaSelecionar([pedido.toLowerCase()], ['aurora']);
      assert.deepStrictEqual(sel, { ativas: ['aurora'], fora: [] }, M + 'A: a vigia seleciona "' + pedido + '" como aurora: ' + JSON.stringify(sel));
    }
    assert.deepStrictEqual(mf.vigiaSelecionar(['aurora'], ['girassol']), { ativas: [], fora: ['aurora'] }, M + 'A: aurora desligada no deploy fica de fora');
    assert.strictEqual(await I.garantirTokenBling('aurora'), 'bling-da-aurora', M + 'A: o token do Bling é o do fiscal DELA');
    assert.strictEqual(await I.garantirToken('aurora'), 'ml-da-aurora', M + 'A: o token do ML é o do fiscal DELA');
    assert.ok(pediuML === 1 && pediuBling === 1, M + 'A: cada gerenciador da aurora foi chamado uma vez (ML ' + pediuML + ', Bling ' + pediuBling + ')');

    /* A — UMA identidade: o apelido vira o id canônico na entrada (série, trava e checkpoint ficam num nome só) — Codex #1491 */
    for (const pedido of ['aurora-loja', 'AURORA', ' Aurora-Loja ']) assert.strictEqual(I._empresaCanonica(pedido), 'aurora', M + 'A: "' + pedido + '" tem que virar aurora');
    assert.strictEqual(I._empresaCanonica('ambtotal'), 'amb', M + 'A: o apelido das três também');
    assert.strictEqual(I._empresaCanonica('amb'), 'amb');
    assert.strictEqual(I._empresaCanonica(''), '', M + 'A: vazio segue vazio');

    /* Codex #1491, por dentro: as rotas e a seleção da vigia entregam o id canônico (acima); quem recebe NÃO aceita o apelido —
       ele não empresta token nem abre série (senão `aurora` e `aurora-loja` seriam duas séries da mesma conta, cada uma com o
       checkpoint dela), e a série não nasce com nome que o ML Full não atende */
    await assert.rejects(I.garantirTokenBling('aurora-loja'), /empresa desconhecida/, M + 'o apelido direto não empresta token');
    await assert.rejects(I.garantirToken('aurora-loja'), /empresa desconhecida/, M + 'nem o do ML');
    assert.strictEqual(I.iniciarSerie('aurora-loja', '20261213', '20261214', { passo: 2, teto: 10, respiroS: 0 }).ok, false, M + 'a série pelo apelido é recusada');
    assert.ok(!I._serie['aurora-loja'] && !fs.existsSync(I._arqSerie('aurora-loja')), M + 'e não nasce estado nem checkpoint com o nome do apelido');
    assert.strictEqual(I.vigiaDiaria(['aurora-loja'], Date.UTC(2026, 11, 22, 6, 0), { uptimeS: 3600 })[0].resultado, 'empresa_desconhecida', M + 'a vigia chamada direto com o apelido recusa');

    /* B — a vigia diária inicia a série dela */
    let varreu = [];
    I._serieDeps.varrerLote = async (emp) => { varreu.push(emp); return { ok: true, ja_no_bling: 0, pendentes_novas: 0, nao_conferidas: 0, novas: [] }; };
    I._serieDeps.reconciliarSalvas = async () => ({ salvas: 0 });
    const r = I.vigiaDiaria(['aurora', 'boreal', 'cometa'], Date.UTC(2026, 11, 22, 6, 0), { uptimeS: 3600 });
    assert.strictEqual(r.find((x) => x.empresa === 'aurora').resultado, 'iniciada', M + 'B: a vigia da aurora inicia: ' + JSON.stringify(r.find((x) => x.empresa === 'aurora')));
    for (let k = 0; k < 400 && I._serie.aurora && I._serie.aurora.rodando; k++) await new Promise((ok) => setTimeout(ok, 5));
    assert.ok(varreu.length > 0 && varreu.every((e) => e === 'aurora'), M + 'B: a série varreu a aurora (' + varreu.join(',') + ')');
    /* C — sem a capacidade (boreal) ou sem montar (cometa): desconhecidas */
    for (const l of ['boreal', 'cometa']) assert.strictEqual(r.find((x) => x.empresa === l).resultado, 'empresa_desconhecida', M + 'C: ' + l + ' tinha que ser desconhecida');
    await assert.rejects(I.garantirTokenBling('boreal'), /empresa desconhecida/, M + 'C: boreal sem ml-full não empresta token');
    assert.deepStrictEqual(mf.vigiaSelecionar(['boreal'], ['boreal']), { ativas: ['boreal'], fora: [] });   /* selecionável pelo deploy; quem recusa é a vigia (acima) */

    /* D — as três seguem pelo mapa delas; o padrão da vigia continua só a empresa que o dono escolheu */
    I._trocarBlingTokensParaTeste({ girassol: () => ({ garantirToken: async () => 'bling-girassol' }) });
    assert.strictEqual(await I.garantirTokenBling('girassol'), 'bling-girassol', M + 'D: a Girassol segue pelo mapa dela');
    assert.strictEqual(await I.garantirTokenBling('aurora'), 'bling-da-aurora', M + 'D: e a aurora continua com o dela');
    assert.deepStrictEqual(mf.vigiaEmpresas(), ['girassol'], M + 'D: sem a variável, a vigia é só da Girassol (a nova NÃO entra sozinha no agendamento)');
    assert.deepStrictEqual(mf.vigiaSelecionar(['ambtotal'], ['amb']), { ativas: ['amb'], fora: [] }, M + 'D: o apelido das três continua resolvendo');

    clearTimeout(vigia);
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log('ok — [ML-FULL-CONTRATO] empresa do contrato com ml-full: a vigia a aceita (id e apelido) e usa os tokens do fiscal dela; sem a capacidade ou sem montar, desconhecida; as três como antes');
    process.exit(0);
  } catch (e) { console.error('✗', e && e.stack || e); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(1); }
})();
