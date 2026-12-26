'use strict';
/* 26/12/2026 — a paridade com credencial (docs/OTIMIZACAO-ACTIONS.md, etapa 3) só dá verde quando conferiu de verdade.
   Usa o scripts/paridade-contrato-ci.js de produção contra um GitHub de mentira neste processo, e confere o workflow. */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawnSync } = require('child_process');
const raiz = path.join(__dirname, '..');
const alvo = path.join(raiz, 'scripts', 'paridade-contrato-ci.js');
const { conferir, ESPERAS_MS, HOST } = require(alvo);

const PR = 'a'.repeat(40), MAIN = 'b'.repeat(40), LA = 'c'.repeat(40);
const T1 = 'credencial-mover', T2 = 'credencial-devolucoes';
const CONTRATO = Buffer.from('{"empresas":["açaí","b"]}\n'), OUTRO = Buffer.from('{"empresas":["açaí","c"]}\n');
const blob = (b) => crypto.createHash('sha1').update('blob ' + b.length + '\0').update(b).digest('hex');
const arquivo = (b, troca) => JSON.stringify(Object.assign({ type: 'file', path: 'contrato-empresas.json', encoding: 'base64', size: b.length, sha: blob(b), content: b.toString('base64').replace(/(.{20})/g, '$1\n') }, troca));
const env = (t) => Object.assign({ EVENTO: 'pull_request_target', SHA_DO_PR: PR, SHA_DA_MAIN: MAIN, TOKEN_MOVER: T1, TOKEN_DEVOLUCOES: T2 }, t);

/* mover/ponta/devol: lista de respostas (a última se repete). Resposta: [status, corpo, cabeçalhos] ou função(res) */
async function rodada({ mover, ponta, devol, e, tempoMs, agora } = {}) {
  const filas = { mover: mover || [[200, arquivo(CONTRATO)]], ponta: ponta || [[200, LA]], devol: devol || [[200, arquivo(CONTRATO)]] };
  const idas = { mover: 0, ponta: 0, devol: 0 }, pedidos = [], ditos = [], esperas = [];
  const s = http.createServer((q, res) => {
    const qual = q.url.includes('/commits/') ? 'ponta' : q.url.includes('/Mover-') ? 'mover' : 'devol';
    pedidos.push(q.url + ' ' + q.headers.authorization);
    const r = filas[qual][Math.min(idas[qual]++, filas[qual].length - 1)];
    if (typeof r === 'function') return r(res);
    res.writeHead(r[0], r[2] || {}); res.end(r[1]);
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  let frase = null, erro = null;
  try { frase = await conferir(e || env(), { rede: { modulo: http, host: '127.0.0.1', porta: s.address().port, tempoMs: tempoMs || 5000 }, esperar: async (ms) => { esperas.push(ms); }, agora, dizer: (t) => ditos.push(t) }); }
  catch (x) { erro = x.message; }
  finally { s.closeAllConnections(); s.close(); }
  const tudo = [frase, erro, ...ditos].join(' ');
  assert.ok(!tudo.includes(T1) && !tudo.includes(T2) && !tudo.includes('empresas') && !tudo.includes('Bearer'), 'credencial ou conteúdo no log: ' + tudo);
  return { frase, erro, idas, pedidos, ditos, esperas };
}
const vermelho = (r, re, nome) => { assert.strictEqual(r.frase, null, nome + ': não podia dar verde'); assert.ok(re.test(r.erro), nome + ': motivo errado: ' + r.erro); };

(async () => {
  /* o commit certo de cada lado, com a credencial de cada lado */
  const bom = await rodada();
  assert.strictEqual(bom.erro, null); assert.ok(bom.frase.startsWith('VERIFICADO: ') && bom.frase.includes(PR) && bom.frase.includes(LA), 'o verde diz os dois commits: ' + bom.frase);
  const D = '/repos/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/', M = '/repos/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/';
  assert.deepStrictEqual(bom.pedidos, [D + 'commits/main Bearer ' + T2, M + 'contents/contrato-empresas.json?ref=' + PR + ' Bearer ' + T1, D + 'contents/contrato-empresas.json?ref=' + LA + ' Bearer ' + T2]);
  for (const EVENTO of ['push', 'schedule']) { const r = await rodada({ e: env({ EVENTO, SHA_DO_PR: '' }) }); assert.ok(r.frase && r.pedidos[1].includes('?ref=' + MAIN), EVENTO + ': confere o commit da main'); }
  for (const [nome, t, re] of [['PR sem o commit dele', { SHA_DO_PR: '' }, /não veio o commit do PR/], ['commit torto', { SHA_DO_PR: 'main' }, /não veio o commit do PR/], ['push sem commit', { EVENTO: 'push', SHA_DA_MAIN: '' }, /não veio o commit da main/],
    ['outro evento', { EVENTO: 'pull_request' }, /evento não previsto/], ['sem credencial do Devoluções', { TOKEN_DEVOLUCOES: '' }, /faltou a credencial do Devoluções/], ['sem credencial do Mover', { TOKEN_MOVER: '' }, /faltou a credencial do Mover/]]) {
    const r = await rodada({ e: env(t) }); vermelho(r, re, nome); assert.strictEqual(r.pedidos.length, 0, nome + ': nem pergunta');
  }

  /* divergência, inclusive só de fim de linha */
  vermelho(await rodada({ devol: [[200, arquivo(OUTRO)]] }), /^DIVERGENTE a partir do byte/, 'divergente');
  vermelho(await rodada({ devol: [[200, arquivo(Buffer.from(CONTRATO.toString().replace('\n', '\r\n')))]] }), /^DIVERGENTE/, 'fim de linha');
  vermelho(await rodada({ devol: [[200, arquivo(Buffer.concat([CONTRATO, Buffer.from('\n')]))]] }), /^DIVERGENTE/, 'sobra no fim');

  /* recusa vale na hora: uma ida só, mesmo que a segunda fosse dar certo */
  for (const lado of ['mover', 'ponta', 'devol']) {
    const certa = lado === 'ponta' ? [200, LA] : [200, arquivo(CONTRATO)];
    for (const st of [401, 403, 404, 410, 301, 304, 422]) { const r = await rodada({ [lado]: [[st, ''], certa] }); vermelho(r, new RegExp('HTTP ' + st), lado + ' ' + st); assert.strictEqual(r.idas[lado], 1, lado + ' ' + st + ': não insiste'); }
    /* passageiro: tenta de novo e confere; se não passar, vermelho depois de quatro idas */
    for (const ruim of [[500, ''], [503, ''], [429, ''], [403, '', { 'x-ratelimit-remaining': '0' }], [403, '', { 'retry-after': '1' }],
      (res) => { res.writeHead(200, { 'Content-Length': '900' }); res.write('{"type"'); setTimeout(() => res.destroy(), 20); }, (res) => res.destroy()]) {
      const nome = lado + ' ' + (Array.isArray(ruim) ? ruim[0] : ruim);
      const r = await rodada({ [lado]: [ruim, certa] }); assert.ok(r.frase && r.idas[lado] === 2 && r.ditos.length === 1, nome + ': confere na segunda (' + r.erro + ')');
      const p = await rodada({ [lado]: [ruim] }); vermelho(p, /não deu pra conferir em 4 tentativa/, nome); assert.deepStrictEqual(p.esperas, ESPERAS_MS, nome + ': as esperas');
    }
  }
  vermelho(await rodada({ ponta: [() => {}], tempoMs: 60 }), /demorou demais/, 'nunca responde');
  { let t; const pinga = (res) => { res.writeHead(200); t = setInterval(() => res.write(' '), 10); setTimeout(() => { clearInterval(t); res.end(); }, 600); res.on('close', () => clearInterval(t)); };
    vermelho(await rodada({ ponta: [pinga], tempoMs: 80 }), /demorou demais/, 'pinga sem acabar'); clearInterval(t); }
  { let hora = 0; const r = await rodada({ ponta: [[503, '']], agora: () => (hora += 50000) }); vermelho(r, /não deu pra conferir/, 'prazo da operação'); assert.ok(r.idas.ponta < 4, 'o prazo corta as tentativas'); }

  /* resposta 200 que não serve; e o mesmo defeito DOS DOIS LADOS nunca vira igualdade */
  const vazio = Buffer.alloc(0);
  for (const [nome, corpo, re] of [['corpo vazio', '', /não é JSON/], ['página qualquer', '<html>', /não é JSON/], ['null', 'null', /caminho esperado/], ['pasta', '[]', /caminho esperado/], ['link', arquivo(CONTRATO, { type: 'symlink' }), /caminho esperado/], ['outro caminho', arquivo(CONTRATO, { path: 'x.json' }), /caminho esperado/],
    ['sem conteúdo', arquivo(CONTRATO, { encoding: 'none', content: '' }), /sem o conteúdo/], ['conteúdo ausente', arquivo(CONTRATO, { content: undefined }), /sem o conteúdo/], ['arquivo vazio', arquivo(vazio), /vazio ou de tamanho/], ['tamanho errado', arquivo(CONTRATO, { size: 3 }), /vazio ou de tamanho/],
    ['bytes trocados', arquivo(CONTRATO, { content: OUTRO.toString('base64') }), /identificador do Git/], ['contrato torto', arquivo(Buffer.from('{"a":')), /contrato não é JSON/], ['contrato {}', arquivo(Buffer.from('{}')), /contrato está vazio/], ['contrato null', arquivo(Buffer.from('null')), /contrato está vazio/], ['contrato lista', arquivo(Buffer.from('[1]')), /contrato está vazio/]]) {
    vermelho(await rodada({ mover: [[200, corpo]] }), re, nome + ' no Mover'); vermelho(await rodada({ devol: [[200, corpo]] }), re, nome + ' no Devoluções');
    const r = await rodada({ mover: [[200, corpo]], devol: [[200, corpo]] }); vermelho(r, re, nome + ' nos dois'); assert.strictEqual(r.idas.mover, 1, nome + ': não insiste');
  }
  vermelho(await rodada({ ponta: [[200, 'main']] }), /não veio o commit da main/, 'ponta torta');
  vermelho(await rodada({ ponta: [[200, 'x'.repeat(3 * 1024 * 1024)]] }), /grande demais/, 'resposta enorme');

  /* vencimento da credencial */
  const venceEm = (dias) => [[200, LA, { 'github-authentication-token-expiration': new Date(Date.now() + dias * 86400000 + 3600000).toISOString().slice(0, 19).replace('T', ' ') + ' UTC' }]];
  { const r = await rodada({ ponta: venceEm(10) }); assert.ok(r.frase && /^::warning::.*vence em 10 dia/.test(r.ditos[0]), 'no PR, avisa'); }
  vermelho(await rodada({ ponta: venceEm(10), e: env({ EVENTO: 'schedule' }) }), /vence em 10 dia/, 'na rodada diária, reprova');
  { const r = await rodada({ ponta: venceEm(40), e: env({ EVENTO: 'schedule' }) }); assert.ok(r.frase && !r.ditos.length, 'longe do vencimento, nada'); }

  /* o programa: sem credencial sai 1, e o destino é fixo */
  { const r = spawnSync(process.execPath, [alvo], { encoding: 'utf8', env: Object.assign({}, process.env, env({ TOKEN_DEVOLUCOES: '' })) }); assert.ok(r.status === 1 && /^::error::faltou a credencial/.test(r.stdout), 'o programa: ' + r.status + ' ' + r.stdout + r.stderr); }
  /* credencial colada com quebra de linha: o erro é do Node, não da API — vermelho, e sem mostrar a credencial (nem chega a sair pra rede) */
  { const r = spawnSync(process.execPath, [alvo], { encoding: 'utf8', env: Object.assign({}, process.env, env({ TOKEN_DEVOLUCOES: 'segredo\ncolado' })) }); assert.ok(r.status === 1 && /^::error::erro inesperado \(TypeError\)/.test(r.stdout) && !/segredo|colado/.test(r.stdout + r.stderr), 'credencial torta: ' + r.status + ' ' + r.stdout + r.stderr); }
  const fonte = fs.readFileSync(alvo, 'utf8');
  assert.strictEqual(HOST, 'api.github.com'); assert.ok(!/process\.env\.\w/.test(fonte) && /  conferir\(process\.env\)\.then\(/.test(fonte) && /^  process\.exitCode = 1;$/m.test(fonte), 'o destino não vem do ambiente, e o vermelho é o ponto de partida');

  /* o workflow: código da main, sem nada do PR, credencial num passo só */
  const y = fs.readFileSync(path.join(raiz, '.github', 'workflows', 'paridade-contrato.yml'), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  assert.ok(y.startsWith('name: paridade-contrato\non:\n  pull_request_target:\n    branches: [ main ]\n  push:\n    branches: [ main ]\n  schedule:\n    - cron: '), 'os três eventos, sem filtro que pule a conferência');
  assert.ok(/\npermissions:\n  contents: read\n\nconcurrency:/.test(y) && !/write/.test(y), 'só leitura');
  assert.ok(y.includes("\n  group: paridade-${{ github.event_name == 'pull_request_target' && github.event.pull_request.number || github.run_id }}\n  cancel-in-progress: ${{ github.event_name == 'pull_request_target' }}\n"), 'só rodada velha de PR é cancelada');
  assert.strictEqual(y.slice(y.indexOf('\njobs:')).trimEnd(), `
jobs:
  paridade-contrato:
    runs-on: ubuntu-slim
    timeout-minutes: 5
    environment:
      name: paridade-contrato
      deployment: false
    steps:
      - name: Codigo da main (nunca o do PR)
        uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4
        with:
          persist-credentials: false
          sparse-checkout: scripts/paridade-contrato-ci.js
          sparse-checkout-cone-mode: false
      - name: Contrato igual nos dois sistemas
        env:
          EVENTO: \${{ github.event_name }}
          SHA_DO_PR: \${{ github.event.pull_request.head.sha }}
          SHA_DA_MAIN: \${{ github.sha }}
          TOKEN_MOVER: \${{ github.token }}
          TOKEN_DEVOLUCOES: \${{ secrets.PARIDADE_DEVOLUCOES_TOKEN }}
        run: node scripts/paridade-contrato-ci.js`, 'o job mudou: com credencial aqui, cada linha é conferida (nada do PR, nada além destes dois passos)');
  /* e nenhum outro workflow pede esta credencial */
  for (const f of fs.readdirSync(path.join(raiz, '.github', 'workflows'))) if (f !== 'paridade-contrato.yml') assert.ok(!/paridade-contrato|PARIDADE_DEVOLUCOES/.test(fs.readFileSync(path.join(raiz, '.github', 'workflows', f), 'utf8')), f + ' não pode alcançar a credencial da paridade');
  console.log('ok — paridade com credencial: verde só com os dois contratos inteiros e iguais, no commit do PR; recusa e divergência valem na hora; falha passageira tenta de novo e, sem conferir, reprova; nada sigiloso no log; o workflow não toca em código do PR');
})().catch((e) => { console.error('FALHOU:', e.stack || e.message); process.exit(1); });
