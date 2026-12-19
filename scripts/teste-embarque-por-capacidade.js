/* 18/12/2026 — O EMBARQUE DA EMPRESA SEGUE O CONTRATO DELA (auditoria do Codex de 14/12, A333).
   O embarque do histórico (/embarcar, lib/embarcar-empresa) parava a empresa nova antes das coletas: cobrava o TikTok mesmo com
   o contrato dizendo que não se aplica, e exigia a PASTA do Bling da empresa (a montada pelo contrato tem o gerenciador de token
   na montagem fiscal). O que este teste prova, rodando o embarque de produção com coletas simuladas:
     1. empresa sem TikTok (a ficha do gerador): a conferência não cobra TikTok, o Bling vale pela montagem fiscal, e o
        embarque roda o Magalu e PULA os passos do TikTok (não é falha);
     2. integração que se aplica e falta continua barrando (sem a env do Supabase; Magalu desligado);
     3. as empresas de sempre: a AMB e a Girassol (capacidade tiktok) seguem cobrando TikTok; a GOOD (contrato: não se aplica)
        é cobrada quando a env TIKTOK_LOJAS a cita de propósito;
     4. os passos do /embarcar no index.js declaram a integração de cada um. Marcador estável [EMBARQUE-CAPACIDADE]. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'embarque-cap-'));
const contrato = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
contrato.empresas.aurora = { id_canonico: 'aurora', nome: 'Aurora Comercio', aliases: ['aurora'], slug_http: '/aurora', prefixo_env: 'AURORA_',
  prefixo_env_historico: { devolucoes: 'AURORA_', 'mover-pedidos': 'AURORA_' }, prefixo_fiscal: 'AURORA_', sufixo_tabelas: '_aurora',
  conta_marketplace: { bling: 'propria', ml: 'propria', shopee: 'propria', magalu: 'compartilhada', tiktok: 'nao_se_aplica' },
  dono_hoje: {}, dono_alvo: {}, capacidades: ['fiscal', 'checkout', 'ml', 'ml-full', 'shopee', 'magalu'] };
const arq = path.join(tmp, 'contrato.json');
fs.writeFileSync(arq, JSON.stringify(contrato));

const NOMES = ['CONTRATO_EMPRESAS_ARQ', 'EMPRESAS', 'SKIP_EMPRESAS', 'TIKTOK_LOJAS', 'SUPABASE_URL_VENDAS_AURORA', 'SUPABASE_KEY_VENDAS_AURORA',
  'AURORA_BLING_CLIENT_ID', 'SUPABASE_URL_VENDAS_GOOD', 'SUPABASE_KEY_VENDAS_GOOD'];
function comEnv(envs, fn) {
  const antes = {}; for (const n of NOMES) { antes[n] = process.env[n]; delete process.env[n]; }
  Object.assign(process.env, { CONTRATO_EMPRESAS_ARQ: arq }, envs);
  for (const m of ['lib/empresas.js', 'lib/embarcar-empresa.js']) delete require.cache[require.resolve(path.join(raiz, m))];
  const fim = () => { for (const n of NOMES) { if (antes[n] == null) delete process.env[n]; else process.env[n] = antes[n]; } };
  try { const r = fn(require(path.join(raiz, 'lib', 'embarcar-empresa.js'))); if (r && r.then) return r.finally(fim); fim(); return r; }
  catch (e) { fim(); throw e; }
}
const PRONTA = { EMPRESAS: 'girassol,good,amb,aurora', SUPABASE_URL_VENDAS_AURORA: 'https://x', SUPABASE_KEY_VENDAS_AURORA: 'k', AURORA_BLING_CLIENT_ID: 'cid' };
const nomes = (c) => c.itens.map(i => i.nome);

(async () => {
  /* 1) a empresa sem TikTok: não cobra TikTok, o Bling vale pela montagem fiscal */
  const c1 = comEnv(PRONTA, (E) => E.conferir('aurora'));
  assert.ok(!nomes(c1).includes('TikTok') && c1.nao_se_aplica.includes('TikTok'),
    '[EMBARQUE-CAPACIDADE] o contrato diz que TikTok não se aplica — a conferência não pode cobrar: ' + JSON.stringify(c1));
  const bling = c1.itens.find(i => i.nome === 'Bling');
  assert.ok(bling && bling.ok, '[EMBARQUE-CAPACIDADE] a empresa montada pelo contrato tem o Bling pela montagem fiscal (sem pasta): ' + JSON.stringify(bling));
  assert.strictEqual(c1.pronto, true, '[EMBARQUE-CAPACIDADE] com o que se aplica configurado, está pronta: ' + JSON.stringify(c1.faltando));

  const chamadas = [];
  const passos = [
    { nome: 'cancelamentos do Magalu', integracao: 'magalu', rodar: async (e) => { chamadas.push('magalu:' + e); return { ok: true, resumo: '1' }; } },
    { nome: 'financeiro do TikTok', integracao: 'tiktok', rodar: async (e) => { chamadas.push('tiktok-fin:' + e); return { ok: false, erro: 'sem loja' }; } },
    { nome: 'devoluções do TikTok', integracao: 'tiktok', rodar: async (e) => { chamadas.push('tiktok-dev:' + e); return { ok: false, erro: 'sem loja' }; } },
  ];
  const r1 = await comEnv(PRONTA, (E) => E.embarcar('aurora', passos, { dias: 7 }));
  assert.deepStrictEqual(chamadas, ['magalu:aurora'], '[EMBARQUE-CAPACIDADE] só o Magalu roda; os passos do TikTok são pulados — chamou ' + chamadas);
  assert.ok(r1.ok === true && r1.passos.filter(p => p.pulado).length === 2, '[EMBARQUE-CAPACIDADE] o embarque conclui, com o TikTok "não se aplica": ' + JSON.stringify(r1.passos));

  /* 2) o que se aplica e falta continua barrando */
  const semSupa = Object.assign({}, PRONTA); delete semSupa.SUPABASE_KEY_VENDAS_AURORA;
  const c2 = comEnv(semSupa, (E) => E.conferir('aurora'));
  assert.ok(c2.pronto === false && c2.faltando.includes('Supabase do histórico'), '[EMBARQUE-CAPACIDADE] sem o Supabase, barra');
  const c3 = comEnv(Object.assign({}, PRONTA, { EMPRESAS: 'girassol,good,amb' }), (E) => E.conferir('aurora'));
  assert.ok(c3.pronto === false && c3.faltando.includes('Magalu'), '[EMBARQUE-CAPACIDADE] Magalu se aplica e não está ligado: barra — ' + JSON.stringify(c3.faltando));
  const semBling = Object.assign({}, PRONTA); delete semBling.AURORA_BLING_CLIENT_ID;
  assert.ok(comEnv(semBling, (E) => E.conferir('aurora')).faltando.includes('Bling'), '[EMBARQUE-CAPACIDADE] sem a env do Bling, barra');
  const r2 = await comEnv(semSupa, (E) => E.embarcar('aurora', passos, {}));
  assert.ok(r2.ok === false && r2.parou_antes === true, '[EMBARQUE-CAPACIDADE] e o embarque não começa pela metade');

  /* 3) as de sempre */
  const amb = comEnv({ EMPRESAS: 'girassol,good,amb', TIKTOK_LOJAS: 'girassol' }, (E) => E.conferir('amb'));
  assert.ok(nomes(amb).includes('TikTok') && amb.faltando.includes('TikTok'), '[EMBARQUE-CAPACIDADE] a AMB tem TikTok no contrato: segue cobrando');
  const goodSemEnv = comEnv({ EMPRESAS: 'girassol,good,amb' }, (E) => E.conferir('good'));
  assert.ok(!nomes(goodSemEnv).includes('TikTok'), '[EMBARQUE-CAPACIDADE] a GOOD (contrato: não se aplica) não é cobrada sem a env');
  const goodNaEnv = comEnv({ EMPRESAS: 'girassol,good,amb', TIKTOK_LOJAS: 'girassol,good,amb' }, (E) => E.conferir('good'));
  assert.ok((goodNaEnv.itens.find(i => i.nome === 'TikTok') || {}).ok === true, '[EMBARQUE-CAPACIDADE] citada de propósito em TIKTOK_LOJAS, a GOOD tem TikTok');

  /* 4) os passos de verdade declaram a integração */
  const idx = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8');
  const ini = idx.indexOf("if (path === '/embarcar')");
  const fim = idx.indexOf('const idEmb = Date.now()', ini);
  assert.ok(ini > 0 && fim > ini, '[EMBARQUE-CAPACIDADE] achei o /embarcar no index.js');
  const bloco = idx.slice(ini, fim);
  for (const [nome, integ] of [['cancelamentos do Magalu', 'magalu'], ['financeiro do TikTok', 'tiktok'], ['devoluções do TikTok', 'tiktok']]) {
    assert.ok(bloco.includes("nome: '" + nome + "', integracao: '" + integ + "'"), '[EMBARQUE-CAPACIDADE] o passo "' + nome + '" declara a integração ' + integ);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('OK: o embarque segue o contrato — o que não se aplica é pulado, o Bling da empresa montada vale, e o que falta e se aplica barra');
})().catch((e) => { console.error(e); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {} process.exit(1); });
