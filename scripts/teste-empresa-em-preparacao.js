/* 18/12/2026 — EMPRESA EM PREPARAÇÃO NÃO DERRUBA O MOVER (auditoria do Codex de 14/12, A328, P1).

   O CASO: o gerador de empresa nova do Devoluções (`scripts/nova-empresa.js`) escreve a ficha DESLIGADA e o contrato é
   espelhado aqui. Sem `EMPRESAS` no Render, a seleção padrão pegava TODA empresa do contrato — inclusive a recém-cadastrada,
   que ainda não tem o canal do ML no Bling — e a montagem fiscal dela lançava erro ANTES de o servidor abrir. Cadastrar um
   CNPJ novo parava as três empresas que já operam.

   O que este teste prova, com o serviço de verdade subindo (sem rede, tudo em pasta temporária):
     1. CADASTRO — uma quinta empresa com a ficha que o gerador produz (`ativa_em` desligada nos dois serviços) e SEM canal:
        o Mover sobe, monta as três de sempre, deixa a nova de fora e diz no log por quê;
     2. a regra é a do Devoluções: só o `false` EXPLÍCITO desliga — empresa sem `ativa_em` (GOOD e AMB), ou com `ativa_em`
        que não fala deste serviço, segue ligada;
     3. ATIVAÇÃO — citada em `EMPRESAS` sem o canal, a montagem RECUSA (como sempre); com o canal, ela é montada;
     4. RETIRADA — `SKIP_EMPRESAS` tira a empresa mesmo citada em `EMPRESAS`.

   Marcador estável [EMPRESA-EM-PREPARACAO]. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { carregar } = require('../lib/empresas/registro');

const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'empresa-em-preparacao-'));

/* a ficha do contrato COMO O GERADOR DO DEVOLUÇÕES A ESCREVE (scripts/nova-empresa.js, `contratoEmpresa`) — inclusive a
   linha de base das capacidades e o `ativa_em` desligado nos dois serviços */
function fichaGerada(chave, nome) {
  const PREF = chave.toUpperCase() + '_';
  return {
    id_canonico: chave, nome, aliases: [chave], slug_http: '/' + chave,
    prefixo_env: PREF, prefixo_env_historico: { devolucoes: PREF, 'mover-pedidos': PREF },
    prefixo_fiscal: PREF, sufixo_tabelas: '_' + chave,
    conta_marketplace: { bling: 'propria', ml: 'propria', shopee: 'propria', magalu: 'compartilhada', tiktok: 'nao_se_aplica' },
    dono_hoje: { bling: ['devolucoes'], ml: ['devolucoes'] },
    dono_alvo: { bling: 'mover-pedidos', ml: 'mover-pedidos', magalu: 'mover-pedidos', bling_nfe: 'mover-pedidos' },
    capacidades: ['fiscal', 'checkout', 'ml', 'ml-full', 'shopee', 'magalu'],
    ativa_em: { devolucoes: false, 'mover-pedidos': false },
  };
}
const contrato = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
contrato.empresas.aurora = fichaGerada('aurora', 'Aurora Comercio');
const arq = path.join(tmp, 'contrato.json');
fs.writeFileSync(arq, JSON.stringify(contrato));

/* ── 1 e 2: o registro (rápido) ─────────────────────────────────────────────────────────────── */
{
  const reg = carregar({ caminho: arq, servico: 'mover-pedidos' });
  const padrao = reg.ativas().map(e => e.id);
  assert.ok(!padrao.includes('aurora'), '[EMPRESA-EM-PREPARACAO] sem EMPRESAS, a empresa desligada no contrato entrou na seleção padrão: ' + padrao);
  for (const id of ['girassol', 'ambtotal', 'good']) {
    assert.ok(padrao.includes(id), '[EMPRESA-EM-PREPARACAO] a seleção padrão perdeu ' + id + ' (GOOD e AMB não têm `ativa_em`: sem o campo é LIGADA)');
  }
  assert.deepStrictEqual(reg.desligadas(), ['aurora'], '[EMPRESA-EM-PREPARACAO] `desligadas()` tem que dizer quem o contrato desliga aqui');
  assert.ok(reg.obter('aurora'), 'desligada não é inexistente: o contrato a conhece (rota, alias, envs)');
  /* citada na lista explícita = ativada de propósito */
  assert.ok(carregar({ caminho: arq, servico: 'mover-pedidos', ativas: 'girassol,aurora' }).ativas().some(e => e.id === 'aurora'),
    '[EMPRESA-EM-PREPARACAO] citar a empresa em EMPRESAS tem que ativá-la (é o passo de ativação)');
  /* só o false explícito DESTE serviço desliga: o gerador antigo escrevia só `devolucoes: false` */
  const c2 = JSON.parse(JSON.stringify(contrato));
  c2.empresas.aurora.ativa_em = { devolucoes: false };
  const arq2 = path.join(tmp, 'contrato-so-devolucoes.json');
  fs.writeFileSync(arq2, JSON.stringify(c2));
  assert.ok(carregar({ caminho: arq2, servico: 'mover-pedidos' }).ativas().some(e => e.id === 'aurora'),
    '[EMPRESA-EM-PREPARACAO] `ativa_em` que não fala do Mover NÃO desliga aqui (mesma regra do Devoluções: só o false explícito)');
  assert.ok(!carregar({ caminho: arq, servico: 'devolucoes' }).ativas().some(e => e.id === 'aurora'),
    '[EMPRESA-EM-PREPARACAO] o serviço lido é o que decide: no Devoluções ela também está desligada');
}

/* ── 1, 3 e 4: o serviço de verdade ─────────────────────────────────────────────────────────── */
/* os caminhos persistentes dos módulos que sobem no boot vão pra pasta temporária (mesma lista do teste da empresa nova) */
const ENVS_DIR = ['ML_FULL_DIR', 'RESPOSTAS_DATA_DIR', 'AUTO_MSG_DATA_DIR', 'BACKUP_DATA_DIR',
  'BLING_RITMO_DIR', 'TIKTOK_CACHE_DIR', 'FRAGIL_DATA_DIR', 'MAGALU_DATA_DIR',
  'AMBBKP_ARQUIVO_DIR', 'AMBBKP_CACHE_DIR', 'GIRABKP_ARQUIVO_DIR', 'GIRABKP_CACHE_DIR',
  'GOODBKP_ARQUIVO_DIR', 'GOODBKP_CACHE_DIR'];
const ENVS_ARQ = ['AMB_TOKEN_FILE', 'AMB_NF_TOKEN_FILE', 'AMB_ML_TOKEN_FILE', 'GOOD_TOKEN_FILE',
  'GOOD_NF_TOKEN_FILE', 'GOOD_ML_TOKEN_FILE', 'ML_TOKEN_FILE', 'AMBIMG_TOKEN_FILE',
  'GOODIMG_TOKEN_FILE', 'LIXAS_TOKEN_FILE', 'ESTOQUE_TOKEN_FILE', 'ESTOQUE_GIRASSOL_TOKEN_FILE',
  'ESTOQUE_GIRASSOL_INDICE_EAN_FILE', 'FRAGIL_TOKEN_FILE', 'FRAGIL_INDICE_EAN_FILE',
  'CANARIO_MODULOS_FILE', 'CANARIO_TOKENS_FILE'];
/* 18/12/2026 (Codex A331, #1410): ela declara "checkout" — ativada, o checkout dela sobe junto e pede o que é DELA */
const CHECKOUT_AURORA = { AURORABKP_SIT_ATENDIDO: '9', AURORABKP_LOJA_MKT: JSON.stringify({ 203000001: 'ml' }),
  AURORABKP_ALIQ: JSON.stringify({ '2026-12': 6.5 }), AURORABKP_ALIQ_RESERVA: '7' };
function envDoTeste(extra) {
  const env = Object.assign({}, process.env, {
    ADMIN_KEY: 'teste-ci', ML_FULL_CONF_ARQ: path.join(tmp, 'conf.json'), CONTRATO_EMPRESAS_ARQ: arq, PORT: '0',
  });
  /* a env do processo que roda a bateria não pode escolher o cenário por este teste */
  for (const k of ['EMPRESAS', 'SKIP_EMPRESAS', 'AURORA_ME_LOJA_IDS'].concat(Object.keys(CHECKOUT_AURORA))) delete env[k];
  env.AURORABKP_CACHE_DIR = path.join(tmp, 'aurorabkp_cache_dir'); env.AURORABKP_ARQUIVO_DIR = path.join(tmp, 'aurorabkp_arquivo_dir');
  for (const e of ENVS_DIR) env[e] = path.join(tmp, e.toLowerCase());
  for (const e of ENVS_ARQ) env[e] = path.join(tmp, e.toLowerCase() + '.json');
  return Object.assign(env, extra || {});
}
function rodar(codigo, extra) {
  const r = spawnSync(process.execPath, ['-e', codigo], { cwd: raiz, env: envDoTeste(extra), encoding: 'utf8', timeout: 100000 });
  return String(r.stdout || '') + String(r.stderr || '');
}
const lojasDoBoot = (saida) => ((saida.match(/\[config\] lojas: ([^|\n]*)/) || [])[1] || '').split(',').map(x => x.trim()).filter(Boolean);

/* 1 — CADASTRO: o serviço inteiro sobe sem EMPRESAS, com a quinta empresa no contrato e sem canal nenhum */
{
  const saida = rodar('require(' + JSON.stringify(path.join(raiz, 'index.js')) + ');' +
    'setTimeout(function(){ console.log("SUBIU_OK"); process.exit(0); }, 8000);');
  if (!saida.includes('SUBIU_OK')) {
    const erro = (saida.match(/Error:[^\n]{0,200}/) || ['(sem mensagem)'])[0];
    assert.fail('[EMPRESA-EM-PREPARACAO] o Mover NÃO SOBE com uma empresa em preparação no contrato → ' + erro +
      '. Cadastrar um CNPJ novo parou as três empresas que já operam.');
  }
  const lojas = lojasDoBoot(saida);
  for (const e of ['girassol', 'good', 'amb']) {
    assert.ok(lojas.includes(e), '[EMPRESA-EM-PREPARACAO] "' + e + '" não subiu (lojas: "' + lojas.join(', ') + '")');
  }
  assert.ok(!lojas.includes('aurora') && !/loja "aurora" montada/.test(saida),
    '[EMPRESA-EM-PREPARACAO] a empresa em preparação foi montada sem ninguém ativar');
  assert.ok(/loja "aurora" está no contrato, mas DESLIGADA neste serviço/.test(saida),
    '[EMPRESA-EM-PREPARACAO] o boot tem que dizer que a empresa ficou de fora e por quê');
}

/* 3 e 4 — ATIVAÇÃO e RETIRADA: a seleção de lojas (config/empresas.js), sem abrir o servidor */
/* os módulos carregados deixam relógios ligados: o processo sai na hora em vez de esperar o prazo do spawn */
const CFG = 'require(' + JSON.stringify(path.join(raiz, 'config', 'empresas.js')) + '); console.log("CONFIG_OK"); process.exit(0);';
{
  const semCanal = rodar(CFG, { EMPRESAS: 'girassol,good,amb,aurora' });
  assert.ok(!semCanal.includes('CONFIG_OK') && /precisa de AURORA_ME_LOJA_IDS/.test(semCanal),
    '[EMPRESA-EM-PREPARACAO] ativada de propósito SEM o canal, a montagem tem que RECUSAR (como sempre) — saída: ' +
    (semCanal.match(/Error:[^\n]{0,160}/) || [semCanal.slice(-160)])[0]);

  const semCheckout = rodar(CFG, { EMPRESAS: 'girassol,good,amb,aurora', AURORA_ME_LOJA_IDS: '123456' });
  assert.ok(!semCheckout.includes('CONFIG_OK') && /checkout de "aurora" pendente — falta: AURORABKP_SIT_ATENDIDO/.test(semCheckout),
    '[EMPRESA-EM-PREPARACAO] ativada com o canal mas sem a configuração do checkout, a montagem tem que RECUSAR dizendo o quê — saída: ' +
    (semCheckout.match(/Error:[^\n]{0,160}/) || [semCheckout.slice(-160)])[0]);

  const comCanal = rodar(CFG, Object.assign({ EMPRESAS: 'girassol,good,amb,aurora', AURORA_ME_LOJA_IDS: '123456' }, CHECKOUT_AURORA));
  assert.ok(comCanal.includes('CONFIG_OK') && /loja "aurora" montada a partir do contrato/.test(comCanal),
    '[EMPRESA-EM-PREPARACAO] ativada com o canal, a empresa tem que ser montada');

  const retirada = rodar(CFG, Object.assign({ EMPRESAS: 'girassol,good,amb,aurora', AURORA_ME_LOJA_IDS: '123456', SKIP_EMPRESAS: 'aurora' }, CHECKOUT_AURORA));
  assert.ok(retirada.includes('CONFIG_OK') && !/loja "aurora" montada/.test(retirada) && /"aurora" .*pulada/.test(retirada),
    '[EMPRESA-EM-PREPARACAO] SKIP_EMPRESAS tem que retirar a empresa mesmo citada em EMPRESAS');
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log('OK: empresa em preparação não sobe sozinha (o Mover sobe com as três), ativa só citada e com canal, sai pelo SKIP');
