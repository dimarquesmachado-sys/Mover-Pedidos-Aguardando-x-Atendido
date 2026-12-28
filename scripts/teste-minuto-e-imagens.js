/* 18/12/2026 — auditoria do Codex de 14/12, A334 e A338.

   A334 — o MINUTO do F3 de cada empresa nova montada pelo contrato: a reserva era recalculada a cada volta do laço só com as
   pastas antigas (0, 2 e 4), então duas empresas novas recebiam o MESMO minuto e disputavam a cota do Bling na mesma hora.
   A338 — os módulos de imagens da AMB e da GOOD repetiam linha por linha os laços das rotas (a consulta ao Bling em lotes de
   cinco e o processamento item a item): agora é a peça `lib/drive-imagens-lotes.js`, com o cliente de cada empresa.

   O que este teste prova, rodando o código de produção:
     1. duas empresas novas no mesmo boot (config/empresas.js) ganham minutos DIFERENTES, fora dos das três; com todos os
        minutos de 0 a 9 ocupados, a montagem cai no 0 (definido);
     2. os laços das imagens: seis SKUs em lotes de 5 e 1, o erro anotado só no SKU dele, e o item a item que segura ou não a falha.

   Marcador estável [MINUTO-E-IMAGENS]. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'minuto-e-imagens-'));

/* ── 1. o minuto do F3 ──────────────────────────────────────────────────────────────────────── */
{
  const contrato = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
  for (const id of ['alfaloja', 'betaloja']) {
    const P = id.toUpperCase() + '_';
    contrato.empresas[id] = { id_canonico: id, nome: id, aliases: [id], slug_http: '/' + id, prefixo_env: P,
      prefixo_env_historico: { devolucoes: P, 'mover-pedidos': P }, prefixo_fiscal: P, sufixo_tabelas: '_' + id,
      conta_marketplace: { bling: 'propria', ml: 'propria' }, dono_hoje: {}, dono_alvo: {}, capacidades: ['fiscal', 'ml'] };
  }
  const arq = path.join(tmp, 'contrato.json');
  fs.writeFileSync(arq, JSON.stringify(contrato));
  const ENVS_DIR = ['ML_FULL_DIR', 'RESPOSTAS_DATA_DIR', 'AUTO_MSG_DATA_DIR', 'BACKUP_DATA_DIR', 'BLING_RITMO_DIR', 'TIKTOK_CACHE_DIR',
    'FRAGIL_DATA_DIR', 'MAGALU_DATA_DIR', 'AMBBKP_ARQUIVO_DIR', 'AMBBKP_CACHE_DIR', 'GIRABKP_ARQUIVO_DIR', 'GIRABKP_CACHE_DIR',
    'GOODBKP_ARQUIVO_DIR', 'GOODBKP_CACHE_DIR'];
  const ENVS_ARQ = ['AMB_TOKEN_FILE', 'AMB_NF_TOKEN_FILE', 'AMB_ML_TOKEN_FILE', 'GOOD_TOKEN_FILE', 'GOOD_NF_TOKEN_FILE', 'GOOD_ML_TOKEN_FILE',
    'ML_TOKEN_FILE', 'AMBIMG_TOKEN_FILE', 'GOODIMG_TOKEN_FILE', 'LIXAS_TOKEN_FILE', 'ESTOQUE_TOKEN_FILE', 'ESTOQUE_GIRASSOL_TOKEN_FILE',
    'ESTOQUE_GIRASSOL_INDICE_EAN_FILE', 'FRAGIL_TOKEN_FILE', 'FRAGIL_INDICE_EAN_FILE', 'CANARIO_MODULOS_FILE', 'CANARIO_TOKENS_FILE'];
  const env = Object.assign({}, process.env, { ADMIN_KEY: 'teste-ci', ML_FULL_CONF_ARQ: path.join(tmp, 'conf.json'), CONTRATO_EMPRESAS_ARQ: arq,
    EMPRESAS: 'girassol,good,amb,alfaloja,betaloja', ALFALOJA_ME_LOJA_IDS: '111', BETALOJA_ME_LOJA_IDS: '222' });
  delete env.SKIP_EMPRESAS;
  for (const e of ENVS_DIR) env[e] = path.join(tmp, e.toLowerCase());
  for (const e of ENVS_ARQ) env[e] = path.join(tmp, e.toLowerCase() + '.json');
  const r = spawnSync(process.execPath, ['-e',
    'const c = require(' + JSON.stringify(path.join(raiz, 'config', 'empresas.js')) + ');' +
    'console.log("MINUTOS=" + JSON.stringify(c.lojas.map(l => [l.id, Number(String(l.crons && l.crons.nfeMl).split(",")[0])])));' +
    'process.exit(0);'], { cwd: raiz, env, encoding: 'utf8', timeout: 100000 });
  const linha = (String(r.stdout || '').match(/MINUTOS=(.*)/) || [])[1];
  assert.ok(linha, '[MINUTO-E-IMAGENS] o config não montou as lojas — ' + (String(r.stderr || '').match(/Error:[^\n]{0,160}/) || [''])[0]);
  const minutos = Object.fromEntries(JSON.parse(linha));
  assert.ok(Number.isInteger(minutos.alfaloja) && Number.isInteger(minutos.betaloja), '[MINUTO-E-IMAGENS] as duas novas montadas — ' + linha);
  assert.notStrictEqual(minutos.alfaloja, minutos.betaloja,
    '[MINUTO-E-IMAGENS] duas empresas novas no mesmo minuto do F3 (' + minutos.alfaloja + ') — disputam a cota do Bling na mesma hora');
  for (const ant of ['girassol', 'good', 'amb']) {
    assert.ok(minutos[ant] !== minutos.alfaloja && minutos[ant] !== minutos.betaloja, '[MINUTO-E-IMAGENS] a nova caiu no minuto de ' + ant + ' — ' + linha);
  }

  /* todos os minutos ocupados: definido (0), não aleatório nem erro */
  const { montarEmpresa } = require('../lib/fiscal/montar-empresa');
  const reg = require('../lib/empresas/registro').carregar({ caminho: arq, servico: 'mover-pedidos' });
  const antes = process.env.ALFALOJA_ME_LOJA_IDS;
  process.env.ALFALOJA_ME_LOJA_IDS = '111';
  try {
    const cheia = montarEmpresa('alfaloja', { registro: reg, ocupadosF3: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] });
    assert.strictEqual(String(cheia.crons.nfeMl).split(',')[0], '0', '[MINUTO-E-IMAGENS] com 0–9 ocupados, a montagem cai no 0');
  } finally { if (antes == null) delete process.env.ALFALOJA_ME_LOJA_IDS; else process.env.ALFALOJA_ME_LOJA_IDS = antes; }
}

/* ── 2. os laços das imagens (as rotas das empresas: teste-imagens-good.js e teste-imagens-girassol.js) ── */
(async () => {
  const T = (t) => '[MINUTO-E-IMAGENS] ' + t, lotes = require('../lib/drive-imagens-lotes'), seis = ['SKU-1', 'SKU-2', 'SKU-3', 'SKU-4', 'SKU-5', 'SKU-6'];
  let emVoo = 0, pico = 0; const vistos = [];
  const r = await lotes.consultarEmLotes(seis, async (sku) => { vistos.push(sku); pico = Math.max(pico, ++emVoo); await new Promise((s) => setTimeout(s, 5)); emVoo--; if (sku === 'SKU-2') throw new Error('falha simulada'); return { id: 'p-' + sku }; });
  assert.deepStrictEqual([Object.keys(r).sort(), r['SKU-2'], r['SKU-6'].id, pico, vistos], [seis, { erro: 'falha simulada' }, 'p-SKU-6', 5, seis], T('lotes de cinco, e o erro fica no SKU dele'));
  const faz = async (it) => { if (it.sku === 'QUEBRA') throw new Error('envio falhou'); return { feito: it.sku || null }; };
  assert.deepStrictEqual(await lotes.porItem([{ sku: 'A' }, {}], faz, { chave: (i) => i.sku || '(sem nome)' }), { A: { feito: 'A' }, '(sem nome)': { feito: null } }, T('a chave de quem veio sem SKU'));
  assert.deepStrictEqual(await lotes.porItem([{ sku: 'QUEBRA' }, { sku: 'C' }], faz, { segurarErro: true }), { QUEBRA: { erro: 'envio falhou' }, C: { feito: 'C' } }, T('segura a falha do item'));
  await assert.rejects(lotes.porItem([{ sku: 'QUEBRA' }], faz), /envio falhou/, T('sem pedir pra segurar, a falha sobe'));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('OK: empresas novas com minutos do F3 distintos, e os laços das imagens numa peça só');
})().catch((e) => { console.error(e); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {} process.exit(1); });
