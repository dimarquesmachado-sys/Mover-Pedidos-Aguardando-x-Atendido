/* 18/12/2026 — auditoria do Codex de 14/12, A334 e A338.

   A334 — o MINUTO do F3 de cada empresa nova montada pelo contrato: a reserva era recalculada a cada volta do laço só com as
   pastas antigas (0, 2 e 4), então duas empresas novas recebiam o MESMO minuto e disputavam a cota do Bling na mesma hora.
   A338 — os módulos de imagens da AMB e da GOOD repetiam linha por linha os laços das rotas (a consulta ao Bling em lotes de
   cinco e o processamento item a item): agora é a peça `lib/drive-imagens-lotes.js`, com o cliente de cada empresa.

   O que este teste prova, rodando o código de produção:
     1. duas empresas novas no mesmo boot (config/empresas.js) ganham minutos DIFERENTES, fora dos das três; com todos os
        minutos de 0 a 9 ocupados, a montagem cai no 0 (definido);
     2. as rotas das DUAS empresas, com seis SKUs e erro no segundo: lotes de 5 e 1, o erro anotado só no SKU dele, a mesma
        resposta nas duas — cada uma com o próprio cliente; e os três laços item a item com o comportamento de antes.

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

/* ── 2. as rotas das imagens, nas duas empresas ─────────────────────────────────────────────── */
function carregarModulo(pasta) {
  const dir = path.join(raiz, pasta);
  /* o que vai à rede ou ao disco é trocado por um falso DESTA empresa; a rota e o laço são os de produção */
  const chamadas = { lotes: [], emVoo: 0, picoPorLote: [] };
  const falsos = {
    auth: { validarSessao: () => ({ usuario: 'teste' }), autenticar: () => ({ ok: false }), criarSessao: () => '', removerSessao: () => {}, SESSAO_HORAS: 1 },
    tokenManager: { getStatus: () => ({ tokens_ok: true }), garantirToken: async () => 'x' },
    driveApi: { estaConfigurado: () => true, pastaMae: () => null, listarPastas: async () => [] },
    blingProdutos: { buscarProdutoPorCodigo: async (sku) => {
      chamadas.emVoo++; chamadas.lotes.push(sku);
      await new Promise(s => setTimeout(s, 5));
      chamadas.picoPorLote.push(chamadas.emVoo); chamadas.emVoo--;
      if (sku === 'SKU-2') throw new Error('falha simulada de ' + pasta);
      return { id: 'p-' + sku, empresa: pasta };
    } },
    imagensService: {
      processarUm: async (it) => ({ processado: it.sku || null }),
      enviarUm: async (it) => { if (it.sku === 'QUEBRA') throw new Error('envio falhou'); return { enviado: it.sku }; },
      processarEEnviarUm: async (it) => { if (it.sku === 'QUEBRA') throw new Error('direto falhou'); return { direto: it.sku }; },
    },
  };
  for (const [nome, exp] of Object.entries(falsos)) {
    const f = path.join(dir, nome + '.js');
    require.cache[require.resolve(f)] = { id: f, filename: f, loaded: true, exports: exp };
  }
  const idx = path.join(dir, 'index.js');
  delete require.cache[require.resolve(idx)];
  const mod = require(idx);
  return { mod, chamadas };
}
async function chamar(mod, rota, corpo) {
  const handle = mod.routes(async () => corpo);
  let status = null; let saida = '';
  const res = { setHeader() {}, writeHead(c) { status = c; }, end(b) { saida += b || ''; }, statusCode: 200 };
  const req = { method: 'POST', headers: { 'x-session-token': 't' }, url: rota };
  let erro = null;
  try { await handle(req, res, new URL('http://x' + rota)); } catch (e) { erro = e; }
  return { status: status || res.statusCode, corpo: saida ? JSON.parse(saida) : null, erro };
}

(async () => {
  const seis = ['SKU-1', 'SKU-2', 'SKU-3', 'SKU-4', 'SKU-5', 'SKU-6'];
  const respostas = {};
  for (const [pasta, pref] of [['amb-drive-imagens', '/amb-drive-imagens'], ['good-drive-imagens', '/good-drive-imagens']]) {
    const { mod, chamadas } = carregarModulo(pasta);
    const v = await chamar(mod, pref + '/api/verificar-bling', { skus: seis });
    assert.strictEqual(v.status, 200, '[MINUTO-E-IMAGENS] ' + pasta + ': verificar-bling não respondeu 200');
    const r = v.corpo.resultados;
    assert.deepStrictEqual(Object.keys(r).sort(), seis, '[MINUTO-E-IMAGENS] ' + pasta + ': um resultado por SKU');
    assert.ok(r['SKU-2'].erro && /falha simulada de/.test(r['SKU-2'].erro), '[MINUTO-E-IMAGENS] ' + pasta + ': o erro fica no SKU dele');
    assert.ok(seis.filter(s => s !== 'SKU-2').every(s => r[s].id === 'p-' + s && r[s].empresa === pasta),
      '[MINUTO-E-IMAGENS] ' + pasta + ': os outros cinco seguem, cada um pelo cliente DESTA empresa');
    assert.ok(Math.max(...chamadas.picoPorLote) <= 5 && chamadas.picoPorLote.includes(5),
      '[MINUTO-E-IMAGENS] ' + pasta + ': lotes de cinco em paralelo (pico ' + Math.max(...chamadas.picoPorLote) + ')');
    assert.deepStrictEqual(chamadas.lotes, seis, '[MINUTO-E-IMAGENS] ' + pasta + ': o 6º só depois do 1º lote, na ordem');

    const p = await chamar(mod, pref + '/api/processar', { items: [{ sku: 'A' }, {}] });
    assert.deepStrictEqual(p.corpo.resultados, { A: { processado: 'A' }, '(sem nome)': { processado: null } },
      '[MINUTO-E-IMAGENS] ' + pasta + ': processar — a chave "(sem nome)" de sempre');
    const en = await chamar(mod, pref + '/api/enviar-bling', { items: [{ sku: 'B' }, { sku: 'QUEBRA' }] });
    assert.ok(en.erro && /envio falhou/.test(en.erro.message), '[MINUTO-E-IMAGENS] ' + pasta + ': enviar-bling deixa a falha subir, como sempre');
    const d = await chamar(mod, pref + '/api/processar-e-enviar', { items: [{ sku: 'C' }, { sku: 'QUEBRA' }] });
    assert.deepStrictEqual(d.corpo.resultados, { C: { direto: 'C' }, QUEBRA: { erro: 'direto falhou' } },
      '[MINUTO-E-IMAGENS] ' + pasta + ': processar-e-enviar segura a falha do item, como sempre');
    respostas[pasta] = JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, x]) => [k, x.erro ? 'erro' : 'ok'])));
  }
  assert.strictEqual(respostas['amb-drive-imagens'], respostas['good-drive-imagens'], '[MINUTO-E-IMAGENS] as duas empresas respondem igual');
  for (const pasta of ['amb-drive-imagens', 'good-drive-imagens']) {
    const fonte = fs.readFileSync(path.join(raiz, pasta, 'index.js'), 'utf8');
    assert.ok(!/for \(let i = 0; i < skus\.length; i \+= 5\)/.test(fonte), '[MINUTO-E-IMAGENS] ' + pasta + ' voltou a ter o laço copiado');
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('OK: empresas novas com minutos do F3 distintos, e as rotas de imagens das duas empresas pela peça comum, iguais a antes');
})().catch((e) => { console.error(e); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {} process.exit(1); });
