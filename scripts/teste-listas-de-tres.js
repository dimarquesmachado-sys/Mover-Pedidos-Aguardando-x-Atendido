/* 18/12/2026 — AS LISTAS FIXAS DE TRÊS EMPRESAS (auditoria do Codex de 14/12, A330 e A335).

   A330 — a COLETA DIÁRIA (cancelados do Magalu) percorria `lib/empresas.lista()`, que sem `EMPRESAS` era a lista FIXA das
   três: a empresa nova que o registro fiscal monta nunca era coletada. E com `EMPRESAS=amb,ambtotal` a mesma conta vinha
   duas vezes (o resultado gravado por nome escondia a repetição).
   A335 — o PAINEL DE EMBARQUE (/embarque) tinha as três escritas à mão no index.js: a quarta empresa ativa ficava sem
   diagnóstico e uma desligada de propósito aparecia como "pendente".

   O que este teste prova:
     1. a lista: sem EMPRESAS sai do contrato (as três com o nome de sempre + a nova ligada; a desligada fica de fora),
        cada identidade uma vez, com o nome de ARMAZENAMENTO histórico (`ambtotal` sai `amb`), e o SKIP por apelido vale;
     2. a coleta RODANDO (peça de produção, Magalu de mentira): cada empresa apta é chamada UMA vez, pelo nome de guarda;
        quem não tem Magalu no contrato não é chamado;
     3. o painel a partir da seleção: as três com os caminhos históricos (a env antes do padrão), a nova com os da montagem
        fiscal, quem ficou fora À PARTE com o motivo — e, com o serviço de verdade no ar, a rota /embarque (JSON e HTML).

   Marcador estável [LISTAS-DE-TRES]. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');

const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'listas-de-tres-'));

/* o contrato de verdade + três empresas: uma nova LIGADA (aurora), uma DESLIGADA no Mover (borealis, como o gerador
   escreve) e uma ligada SEM Magalu (cetus) */
function ficha(chave, nome, extra) {
  const PREF = chave.toUpperCase() + '_';
  return Object.assign({
    id_canonico: chave, nome, aliases: [chave, chave.slice(0, 3) + 'x'], slug_http: '/' + chave,
    prefixo_env: PREF, prefixo_env_historico: { devolucoes: PREF, 'mover-pedidos': PREF }, prefixo_fiscal: PREF,
    sufixo_tabelas: '_' + chave, conta_marketplace: { bling: 'propria', ml: 'propria' },
    dono_hoje: {}, dono_alvo: {}, capacidades: ['fiscal', 'checkout', 'ml', 'magalu'],
  }, extra || {});
}
const contrato = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
contrato.empresas.aurora = ficha('aurora', 'Aurora Comercio', { ativa_em: { devolucoes: true, 'mover-pedidos': true } });
contrato.empresas.borealis = ficha('borealis', 'Borealis Ltda', { ativa_em: { devolucoes: false, 'mover-pedidos': false } });
contrato.empresas.cetus = ficha('cetus', 'Cetus Ltda', { capacidades: ['fiscal', 'checkout', 'ml'] });
const arqContrato = path.join(tmp, 'contrato.json');
fs.writeFileSync(arqContrato, JSON.stringify(contrato));

/* carrega lib/empresas.js do zero com as envs do cenário (ele lê o contrato ao carregar) */
function comEnv(envs, fn) {
  const nomes = ['EMPRESAS', 'SKIP_EMPRESAS', 'CONTRATO_EMPRESAS_ARQ'];
  const antes = {}; for (const n of nomes) antes[n] = process.env[n];
  for (const n of nomes) delete process.env[n];
  process.env.CONTRATO_EMPRESAS_ARQ = arqContrato;
  Object.assign(process.env, envs || {});
  delete require.cache[require.resolve(path.join(raiz, 'lib', 'empresas.js'))];
  try { return fn(require(path.join(raiz, 'lib', 'empresas.js'))); }
  finally { for (const n of nomes) { if (antes[n] == null) delete process.env[n]; else process.env[n] = antes[n]; } }
}
const { carregar } = require('../lib/empresas/registro');
const reg = carregar({ caminho: arqContrato, servico: 'mover-pedidos' });

/* ── 1. A LISTA ──────────────────────────────────────────────────────────────────────────────── */
{
  const padrao = comEnv({}, (E) => E.lista());
  assert.deepStrictEqual(padrao, ['girassol', 'good', 'amb', 'aurora', 'cetus'],
    '[LISTAS-DE-TRES] sem EMPRESAS a lista tem que sair do contrato: as três (nome de sempre) + as novas ligadas, sem a desligada — veio ' + JSON.stringify(padrao));
  const dupla = comEnv({ EMPRESAS: 'amb,ambtotal,girassol,gira' }, (E) => E.lista());
  assert.deepStrictEqual(dupla, ['amb', 'girassol'],
    '[LISTAS-DE-TRES] dois nomes da MESMA conta viram uma entrada só — veio ' + JSON.stringify(dupla));
  assert.deepStrictEqual(comEnv({ EMPRESAS: 'ambtotal' }, (E) => E.lista()), ['amb'],
    '[LISTAS-DE-TRES] o id canônico sai com o nome de ARMAZENAMENTO (o token do Magalu da AMB mora em /data/amb.json)');
  const semGira = comEnv({ SKIP_EMPRESAS: 'gira' }, (E) => E.lista());
  assert.ok(!semGira.includes('girassol') && semGira.includes('aurora'), '[LISTAS-DE-TRES] o SKIP por apelido desliga — veio ' + JSON.stringify(semGira));
  assert.deepStrictEqual(comEnv({ EMPRESAS: 'girassol,good,amb' }, (E) => E.lista()), ['girassol', 'good', 'amb'],
    '[LISTAS-DE-TRES] a lista explícita das três segue igual');
}

/* ── 2. A COLETA, RODANDO ───────────────────────────────────────────────────────────────────── */
(async () => {
  const { rodar } = require('../lib/coletas-diarias');
  const chamadas = {};
  const magaluFalso = { coletarCancelados: async (emp, dias, o) => {
    const id = reg.normalizar(emp) || emp;
    chamadas[id] = (chamadas[id] || []).concat([{ nome: emp, seller: o && o.seller }]);
    return { ok: true, vistos: 1 };
  } };
  const empresas = comEnv({ EMPRESAS: 'girassol,good,amb,ambtotal,aurora,cetus', SKIP_EMPRESAS: 'gimpo' }, (E) => E.lista());
  const feito = await rodar({ empresas, magalu: () => magaluFalso, sellerMagalu: (e) => 'seller-' + e, dias: 120,
    temMagalu: (e) => reg.temCapacidade(e, 'magalu'), esperaMs: 0 });
  for (const id of ['girassol', 'ambtotal', 'aurora']) {
    assert.strictEqual((chamadas[id] || []).length, 1, '[LISTAS-DE-TRES] "' + id + '" tem que ser coletada UMA vez — foi ' + (chamadas[id] || []).length);
  }
  assert.strictEqual(chamadas.ambtotal[0].nome, 'amb', '[LISTAS-DE-TRES] a AMB é coletada pelo nome de guarda "amb"');
  assert.ok(!chamadas.good, '[LISTAS-DE-TRES] a GOOD foi pulada pelo apelido (SKIP_EMPRESAS=gimpo) e não pode ser chamada');
  assert.ok(!chamadas.cetus && /sem Magalu/.test(feito.empresas.cetus.magalu), '[LISTAS-DE-TRES] sem Magalu no contrato, não chama o Magalu');
  /* o mesmo nome duas vezes na entrada: uma chamada (o resultado é por nome) */
  const antes = (chamadas.aurora || []).length;
  await rodar({ empresas: ['aurora', 'aurora'], magalu: () => magaluFalso, sellerMagalu: (e) => e, dias: 1, esperaMs: 0 });
  assert.strictEqual(chamadas.aurora.length - antes, 1, '[LISTAS-DE-TRES] o mesmo nome repetido é coletado uma vez');
  /* e o boot usa a peça com a lista consertada */
  const idx = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8');
  assert.ok(/require\('\.\/lib\/coletas-diarias'\)\.rodar\(\{\s*empresas: emps\.lista\(\)/.test(idx),
    '[LISTAS-DE-TRES] a coleta diária do boot tem que rodar pela peça, com lib/empresas.lista()');

  /* ── 3. O PAINEL, a partir da seleção ───────────────────────────────────────────────────────── */
  const { listar } = require('../lib/fiscal/embarque-empresas');
  /* como os módulos de antes do #1404 vinham: SEM `prefixo` (a rota tem que ser resolvida, nunca cair no '' da Girassol) */
  const lojas = [{ id: 'girassol', nome: 'Magazine Girassol' }, { id: 'aurora', nome: 'Aurora Comercio' }, { id: 'good', nome: 'GOOD Import' }];
  const r = listar({ lojas, registro: reg, raiz, env: { TOKEN_FILE: '/data/gira/t.json', AURORA_ML_TOKEN_FILE: '/x/aurora-ml.json' } });
  assert.deepStrictEqual(r.empresas.map(e => e.id), ['good', 'girassol', 'aurora'],
    '[LISTAS-DE-TRES] o painel mostra quem foi MONTADO (as históricas na ordem de sempre, a nova depois) — veio ' + r.empresas.map(e => e.id));
  const gi = r.empresas.find(e => e.id === 'girassol');
  assert.strictEqual(gi.arquivoBling, '/data/gira/t.json', '[LISTAS-DE-TRES] a env precede o padrão (TOKEN_FILE da Girassol)');
  assert.strictEqual(gi.arquivoBlingNF, path.join(raiz, 'girassol', 'data', 'nf_tokens.json'), 'o caminho histórico da Girassol segue');
  const au = r.empresas.find(e => e.id === 'aurora');
  assert.deepStrictEqual([au.slug, au.arquivoBling, au.arquivoBlingNF, au.arquivoML],
    ['/aurora', '/data/aurora/bling-tokens.json', '/data/aurora/nf-tokens.json', '/x/aurora-ml.json'],
    '[LISTAS-DE-TRES] a empresa nova usa os caminhos da montagem fiscal (e a env dela)');
  assert.deepStrictEqual(r.empresas.map(e => e.slug), ['/good', '', '/aurora'],
    '[LISTAS-DE-TRES] sem `prefixo` no módulo, a rota é a da empresa (Codex #1404: todo link caía na Girassol) — veio ' + r.empresas.map(e => JSON.stringify(e.slug)));
  {
    /* e o módulo fiscal montado de verdade expõe a rota dele (criar-modulo devolve `prefixo`) */
    const antesIds = process.env.AURORA_ME_LOJA_IDS; process.env.AURORA_ME_LOJA_IDS = '123456';
    try {
      const mod = require('../lib/fiscal/montar-empresa').montarEmpresa('aurora', { registro: reg });
      assert.strictEqual(mod.prefixo, '/aurora', '[LISTAS-DE-TRES] o módulo fiscal montado tem que dizer a rota dele — veio ' + JSON.stringify(mod.prefixo));
    } finally { if (antesIds == null) delete process.env.AURORA_ME_LOJA_IDS; else process.env.AURORA_ME_LOJA_IDS = antesIds; }
  }
  /* 19/12 (Codex, #1404): com os módulos fiscais REAIS o prefixo tem que vir do módulo (antes ficava undefined → '' e o
     /embarque mandava AMB e GOOD pros /callback da Girassol) */
  const reais = ['girassol', 'good', 'ambtotal'].map(d => require(path.join(raiz, d, 'index.js')));
  const rr = listar({ lojas: reais, registro: reg, raiz, env: {} });
  assert.deepStrictEqual(rr.empresas.map(e => [e.id, e.slug]).sort(), reais.map(m => [m.id, m.prefixo]).sort(),
    '[LISTAS-DE-TRES] o slug do painel vem do prefixo real do módulo fiscal');
  assert.ok(rr.empresas.some(e => e.slug === '/good') && rr.empresas.some(e => e.slug === '/amb'), '[LISTAS-DE-TRES] GOOD e AMB não caem no prefixo da Girassol');
  const fora = Object.fromEntries(r.fora.map(f => [f.id, f.motivo]));
  assert.ok(/desligada no contrato/.test(fora.borealis || ''), '[LISTAS-DE-TRES] a desligada aparece À PARTE, com o motivo');
  assert.ok(/fora deste deploy/.test(fora.ambtotal || '') && /fora deste deploy/.test(fora.cetus || ''), '[LISTAS-DE-TRES] quem o deploy deixou de fora também — ' + JSON.stringify(fora));
  const painel = require('../lib/fiscal/painel-embarque').criar({ base: 'https://x', html: true, ...r });
  const pag = painel.pagina();
  assert.ok(/Fora deste deploy/.test(pag) && /Borealis Ltda/.test(pag) && !/Borealis Ltda <small>\d+ pendente/.test(pag),
    '[LISTAS-DE-TRES] na página, a desligada está na seção de fora — nunca como pendente');

  /* com o serviço de verdade no ar: a rota, nos dois formatos */
  const porta = await new Promise((ok) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
  const ENVS_DIR = ['ML_FULL_DIR', 'RESPOSTAS_DATA_DIR', 'AUTO_MSG_DATA_DIR', 'BACKUP_DATA_DIR', 'BLING_RITMO_DIR', 'TIKTOK_CACHE_DIR',
    'FRAGIL_DATA_DIR', 'MAGALU_DATA_DIR', 'AMBBKP_ARQUIVO_DIR', 'AMBBKP_CACHE_DIR', 'GIRABKP_ARQUIVO_DIR', 'GIRABKP_CACHE_DIR',
    'GOODBKP_ARQUIVO_DIR', 'GOODBKP_CACHE_DIR'];
  const ENVS_ARQ = ['AMB_TOKEN_FILE', 'AMB_NF_TOKEN_FILE', 'AMB_ML_TOKEN_FILE', 'GOOD_TOKEN_FILE', 'GOOD_NF_TOKEN_FILE', 'GOOD_ML_TOKEN_FILE',
    'ML_TOKEN_FILE', 'AMBIMG_TOKEN_FILE', 'GOODIMG_TOKEN_FILE', 'LIXAS_TOKEN_FILE', 'ESTOQUE_TOKEN_FILE', 'ESTOQUE_GIRASSOL_TOKEN_FILE',
    'ESTOQUE_GIRASSOL_INDICE_EAN_FILE', 'FRAGIL_TOKEN_FILE', 'FRAGIL_INDICE_EAN_FILE', 'CANARIO_MODULOS_FILE', 'CANARIO_TOKENS_FILE'];
  const env = Object.assign({}, process.env, { ADMIN_KEY: 'chave-do-teste', ML_FULL_CONF_ARQ: path.join(tmp, 'conf.json'),
    CONTRATO_EMPRESAS_ARQ: arqContrato, PORT: String(porta), EMPRESAS: 'girassol,good,aurora', AURORA_ME_LOJA_IDS: '123456',
    /* 18/12/2026 (Codex A331, #1410): a aurora declara "checkout" — o checkout dela sobe junto e pede o que é DELA */
    AURORABKP_SIT_ATENDIDO: '9', AURORABKP_LOJA_MKT: JSON.stringify({ 203000001: 'ml' }), AURORABKP_ALIQ: JSON.stringify({ '2026-12': 6.5 }),
    AURORABKP_ALIQ_RESERVA: '7', AURORABKP_CACHE_DIR: path.join(tmp, 'aurorabkp_cache_dir'), AURORABKP_ARQUIVO_DIR: path.join(tmp, 'aurorabkp_arquivo_dir') });
  delete env.SKIP_EMPRESAS;
  for (const e of ENVS_DIR) env[e] = path.join(tmp, e.toLowerCase());
  for (const e of ENVS_ARQ) env[e] = path.join(tmp, e.toLowerCase() + '.json');
  const filho = spawn(process.execPath, [path.join(raiz, 'index.js')], { cwd: raiz, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let saida = ''; filho.stdout.on('data', d => { saida += d; }); filho.stderr.on('data', d => { saida += d; });
  const pedir = (caminho) => new Promise((ok, falha) => {
    require('http').get({ host: '127.0.0.1', port: porta, path: caminho, headers: { 'x-admin-key': 'chave-do-teste' } }, (res) => {
      let b = ''; res.on('data', d => { b += d; }); res.on('end', () => ok({ status: res.statusCode, corpo: b }));
    }).on('error', falha);
  });
  try {
    let j = null;
    for (let t = 0; t < 120 && !j; t++) {
      await new Promise(s => setTimeout(s, 500));
      try { const x = await pedir('/embarque?json=1'); if (x.status === 200) j = JSON.parse(x.corpo); } catch (e) { /* ainda subindo */ }
    }
    assert.ok(j, '[LISTAS-DE-TRES] o serviço não respondeu /embarque — ' + (saida.match(/Error:[^\n]{0,160}/) || [saida.slice(-200)])[0]);
    assert.deepStrictEqual(j.empresas.map(e => e.id), ['good', 'girassol', 'aurora'],
      '[LISTAS-DE-TRES] /embarque?json=1 tem que listar o que o deploy MONTOU — veio ' + j.empresas.map(e => e.id));
    /* Codex #1404 (P1): o link de autorizar de cada empresa vai pras rotas DELA — com os módulos de verdade */
    const link = (id, conta) => ((j.empresas.find(e => e.id === id) || {}).contas || []).find(c => c.conta === conta).autorizar;
    assert.ok(/\/good\/callback$/.test(link('good', 'Bling (pedidos)')) && /\/good\/callback-nf$/.test(link('good', 'Bling (NF-e)')),
      '[LISTAS-DE-TRES] a GOOD autoriza nas rotas dela — veio ' + link('good', 'Bling (pedidos)'));
    assert.ok(/\/aurora\/callback-ml$/.test(link('aurora', 'Mercado Livre')), '[LISTAS-DE-TRES] a nova autoriza nas rotas dela — veio ' + link('aurora', 'Mercado Livre'));
    assert.ok(/onrender\.com\/callback$/.test(link('girassol', 'Bling (pedidos)')), '[LISTAS-DE-TRES] a Girassol nas dela (sem prefixo) — veio ' + link('girassol', 'Bling (pedidos)'));
    const foraJ = (j.fora || []).map(f => f.id).sort();
    assert.deepStrictEqual(foraJ, ['ambtotal', 'borealis', 'cetus'], '[LISTAS-DE-TRES] e à parte quem ficou fora — veio ' + foraJ);
    const html = await pedir('/embarque');
    assert.ok(html.status === 200 && /Aurora Comercio/.test(html.corpo) && /Fora deste deploy/.test(html.corpo),
      '[LISTAS-DE-TRES] a página HTML sai da mesma seleção');
  } finally { filho.kill('SIGKILL'); }

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('OK: a lista e a coleta pegam a empresa nova uma vez só (nome de guarda), e o painel de embarque sai do que o deploy montou');
})().catch((e) => { console.error(e); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {} process.exit(1); });
