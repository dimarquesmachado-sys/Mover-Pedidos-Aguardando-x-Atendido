/* 18/12/2026 — A EMPRESA NOVA TEM PAINEL SÓ COM O CONTRATO (auditoria do Codex de 14/12, A332).
   `painelDaEmpresa` lia as capacidades do contrato, mas recusava quem não tivesse uma entrada escrita à mão em PAINEL_EMPRESA:
   a quarta empresa habilitada ficava sem painel. Aqui, gerando a tela de verdade (lib/checkout/dashboard-modelo) pra uma
   empresa que só existe no contrato: nome, rotas e abas dela (as mesmas da AMB, que é o modelo), sem ícone de instalação; e
   as recusas que continuam (fora do contrato, sem checkout). Marcador estável [PAINEL-EMPRESA-NOVA]. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { carregar } = require('../lib/empresas/registro');
const { painelDaEmpresa } = require('../lib/checkout/painel/empresas');

const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'painel-empresa-nova-'));
const contrato = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
const ficha = (id, nome, cap) => ({ id_canonico: id, nome, aliases: [id], slug_http: '/' + id, prefixo_env: id.toUpperCase() + '_',
  prefixo_env_historico: { devolucoes: id.toUpperCase() + '_', 'mover-pedidos': id.toUpperCase() + '_' }, prefixo_fiscal: id.toUpperCase() + '_',
  sufixo_tabelas: '_' + id, conta_marketplace: {}, dono_hoje: {}, dono_alvo: {}, capacidades: cap });
contrato.empresas.aurora = ficha('aurora', 'Aurora Comercio', ['fiscal', 'checkout', 'ml', 'magalu']);
contrato.empresas.borealis = ficha('borealis', 'Borealis Ltda', ['fiscal', 'ml']);
const arq = path.join(tmp, 'contrato.json');
fs.writeFileSync(arq, JSON.stringify(contrato));
const reg = carregar({ caminho: arq, servico: 'mover-pedidos' });
const ALIQ = { '2026-01': 10, '2026-02': 10.5 };

try {
  const html = painelDaEmpresa('aurora', { registro: reg, defaultAliq: ALIQ });

  /* o nome dela */
  assert.ok(/<meta name="apple-mobile-web-app-title" content="Aurora Comercio">/.test(html), '[PAINEL-EMPRESA-NOVA] o nome do contrato no painel');
  assert.ok(/const DASH_BUILD = 'AC-/.test(html), '[PAINEL-EMPRESA-NOVA] o selo com as iniciais dela');
  /* as rotas dela (e nenhuma da AMB: o gerador já recusa a sobra) */
  assert.ok(html.includes("const MOD = '/aurora-checkout-offline';"), '[PAINEL-EMPRESA-NOVA] as rotas apontam pro checkout DELA');
  assert.ok(html.includes("'/magalu/ir/aurora?n='"), '[PAINEL-EMPRESA-NOVA] o link do Magalu é o dela');
  assert.ok(!/amb-checkout-offline/.test(html), '[PAINEL-EMPRESA-NOVA] nenhuma rota da AMB');
  /* sem ícone de instalação: não anuncia manifesto */
  assert.ok(!/rel="manifest"/.test(html), '[PAINEL-EMPRESA-NOVA] sem ícone de instalação (PWA_EMPRESA), a tela não anuncia manifesto');
  /* as capacidades do contrato dela (sem Shopee, com Magalu) */
  const cap = JSON.parse((html.match(/window\.__CAPAC = (\{[^\n]*\});/) || [])[1] || 'null');
  assert.ok(cap && cap.shopeeResumo === false && cap.freteMagalu === true, '[PAINEL-EMPRESA-NOVA] as capacidades saem do contrato — ' + JSON.stringify(cap));
  /* as abas: as MESMAS da AMB (o modelo) — nivelar por cima */
  const abas = (s) => [...new Set(s.match(/irPra\(&#39;sec[A-Za-z]+&#39;\)/g) || [])].sort();
  const daAmb = abas(painelDaEmpresa('ambtotal'));
  assert.ok(daAmb.length >= 5, '[PAINEL-EMPRESA-NOVA] (o modelo tem as abas: ' + daAmb.length + ')');
  assert.deepStrictEqual(abas(html), daAmb, '[PAINEL-EMPRESA-NOVA] a empresa nova tem as mesmas abas da AMB');

  /* as recusas que continuam */
  assert.throws(() => painelDaEmpresa('fantasma', { registro: reg, defaultAliq: ALIQ }), /fora do contrato/,
    '[PAINEL-EMPRESA-NOVA] empresa fora do contrato continua recusada');
  assert.throws(() => painelDaEmpresa('borealis', { registro: reg, defaultAliq: ALIQ }), /não declara `checkout`/,
    '[PAINEL-EMPRESA-NOVA] empresa sem checkout no contrato continua recusada');
  /* e a personalização histórica segue por cima: a GOOD continua com o nome e o selo dela */
  const good = painelDaEmpresa('good', { defaultAliq: ALIQ });
  assert.ok(/content="GOOD Import"/.test(good) && /const DASH_BUILD = 'G-/.test(good), '[PAINEL-EMPRESA-NOVA] a GOOD segue com a identidade dela');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log('OK: a empresa nova tem painel só com o contrato — nome, rotas, abas da AMB e sem manifesto; fora do contrato ou sem checkout, recusa');
