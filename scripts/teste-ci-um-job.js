/* 25/12/2026 — O CI É UM JOB SÓ E NÃO PERDEU NADA (docs/OTIMIZACAO-ACTIONS.md, etapa 7).
   Eram três jobs por PR (verifica, ai-safety, orfaos), cada um cobrado arredondado no minuto. Este teste lê o
   .github/workflows/verifica.yml e confere que cada verificação dos três continua lá, que um passo vermelho não esconde os
   outros nem é engolido, e que só PR tem rodada cancelada (a da main é a verificação depois do merge). */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const raiz = path.join(__dirname, '..');
const pasta = path.join(raiz, '.github', 'workflows');
const y = fs.readFileSync(path.join(pasta, 'verifica.yml'), 'utf8');
const semComentario = y.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');

/* quem mais dispara a cada PR ou push? (um segundo workflow aqui é outro job cobrado: só entra dito nesta lista) */
const automaticos = fs.readdirSync(pasta).filter((f) => /\.ya?ml$/.test(f)).filter((f) => /^\s+(pull_request|pull_request_target|push):/m.test(fs.readFileSync(path.join(pasta, f), 'utf8')) || /^on:\s*\S*.*\b(push|pull_request)/m.test(fs.readFileSync(path.join(pasta, f), 'utf8')));
/* 26/12/2026 (etapa 9): o piloto-slim.yml roda ao lado por 20 PRs e SAI — ao tirar o arquivo, tirar daqui também */
const PILOTO = 'piloto-slim.yml';
assert.deepStrictEqual(automaticos, [PILOTO, 'verifica.yml'], 'só o verifica.yml (e o piloto) roda a cada PR ou push: ' + automaticos.join(', '));
const aposJobs = semComentario.slice(semComentario.indexOf('\njobs:'));
assert.deepStrictEqual(aposJobs.match(/^  [\w-]+:/gm), ['  verifica:'], 'um job só, com o nome `verifica`');
assert.ok(/^  pull_request:\n    branches: \[ main \]\n  push:\n    branches: \[ main \]$/m.test(semComentario), 'roda no PR e depois do merge');

/* os passos, na ordem */
const passos = aposJobs.split(/\n      - /).slice(1).map((t) => t + '\n').map((t) => ({ nome: (/^name: (.*)/.exec(t) || /^uses: (.*)/.exec(t) || [])[1], t }));
const NOMES = ['actions/checkout@v4', 'actions/setup-node@v4', 'Dependencias', 'Boot real + rotas de status', 'Pasta limpa depois do boot',
  'Verificador de integridade (sintaxe + painéis + espelhos + features + bateria)', 'Instalar eslint', 'Procurar identificador orfao', 'A regra pega o que nao existe no navegador'];
assert.deepStrictEqual(passos.map((p) => p.nome), NOMES, 'os passos do job, nesta ordem');
const [, , deps, boot, limpa, verifica, instala, orfao, prova] = passos;

/* nada é engolido, e um vermelho não esconde os outros */
assert.ok(!/continue-on-error|\|\| true|\|\| :|set \+e/.test(semComentario), 'nenhum passo pode engolir a falha');
const SE_DEPS = "        if: ${{ !cancelled() && steps.deps.outcome == 'success' }}\n", SE_ESLINT = "        if: ${{ !cancelled() && steps.eslint.outcome == 'success' }}\n";
for (const p of [boot, limpa, verifica]) assert.ok(p.t.includes(SE_DEPS), p.nome + ': roda mesmo com o passo anterior vermelho');
assert.ok(deps.t.includes('        id: deps\n') && !/^ +if:/m.test(deps.t), 'as dependências sempre rodam, e os outros sabem se deram certo');
assert.ok(instala.t.includes('        id: eslint\n') && instala.t.includes('        if: ${{ !cancelled() }}\n'), 'os órfãos rodam mesmo com a bateria vermelha');
for (const p of [orfao, prova]) assert.ok(p.t.includes(SE_ESLINT), p.nome + ': roda mesmo com o passo anterior vermelho');

/* o que cada passo faz */
assert.ok(/npm ci --silent --no-audit --no-fund \|\| \{ echo "[^"]+"; exit 1; \}/.test(deps.t) && /Object\.keys\(p\.dependencies \|\| \{\}\)/.test(deps.t) && /require\.resolve\(d\)/.test(deps.t) && /process\.exit\(falta\);/.test(deps.t), 'npm ci e cada dependência declarada resolve');
assert.ok(/cp\.spawn\('node', \['index\.js'\]/.test(boot.t) && /ADMIN_KEY: teste-ci/.test(boot.t), 'o servidor de verdade sobe');
const casos = [...boot.t.matchAll(/\{ rota: '([^']+)'( \+ K)?, status: (\d+)/g)].map((m) => m[1].split('?')[0] + (m[2] ? ' com chave ' : ' ') + m[3]);
for (const c of ['/ 200', '/amb-checkout-offline/custo-sync com chave 200', '/girassol-backup-offline/custo-sync com chave 200', '/good-checkout-offline/custo-sync com chave 200', '/ml-full/varrer-serie com chave 200',
  '/amb-checkout-offline/custo-sync 401', '/ml-full/varrer-serie 404', '/nao-existe-ci-xyz 404', '/girassol-backup-offline/pedido/debugging/1 401']) assert.ok(casos.includes(c), 'o boot deixou de conferir: ' + c);
assert.ok(/const okStatus = rr\.status === c\.status;/.test(boot.t) && /if \(okStatus && okForma\)/.test(boot.t) && /if \(ruins\) \{[^\n]*process\.exit\(1\); \}/.test(boot.t), 'o boot reprova o status ou o formato errado');
assert.ok(/\n        run: git clean -ffdxq -e \/node_modules\n/.test(limpa.t), 'a bateria começa da pasta do commit');
assert.ok(/\n        run: node scripts\/verifica\.js\n/.test(verifica.t) && /\n          VERIFICA_EXIGE_CONCLUSIVO: '1'\n/.test(verifica.t) && /\n          VERIFICA_PARALELO: '6'\n/.test(verifica.t), 'o verifica inteiro, conclusivo, seis testes de cada vez');
assert.ok(/npm install --no-save --no-audit --no-fund eslint@9\.39\.5 eslint-plugin-html@8\.1\.4 globals@17\.11\.0\n/.test(instala.t), 'as versões fixas do eslint (as do cabeçalho de .github/eslint-orfaos.mjs)');
assert.ok(/\n        run: npx eslint --no-config-lookup -c \.github\/eslint-orfaos\.mjs \.\n/.test(orfao.t), 'os órfãos no repositório inteiro');
assert.ok(/\n        run: node \.github\/prova-orfaos-tela\.mjs\n/.test(prova.t), 'a prova da regra dos órfãos');

/* o que o ai-safety repetia mora no verifica.js: a sintaxe de todos os .js e o JavaScript dos painéis */
const v = fs.readFileSync(path.join(__dirname, 'verifica.js'), 'utf8');
assert.ok(/const js = \[\]; anda\(RAIZ, js\);/.test(v) && /require\('\.\/_sintaxe-js'\)\.conferir\(js\)/.test(v) && /for \(const r of sint\.ruins\) falha\(/.test(v), 'o verifica confere a sintaxe de todos os .js');
assert.ok(/for \(const m of cfg\.modulos\) \{\n  if \(!existeServido\(m, 'painel\.html'\)\) \{ falha\(/.test(v) && /if \(r\.status !== 0\) falha\(m \+ '\/painel\.html — JS QUEBRADO: '/.test(v), 'o verifica confere o JavaScript dos painéis');

/* limite de tempo, só leitura, e cancelar rodada velha SÓ em PR */
assert.ok(/\n    timeout-minutes: 15\n/.test(semComentario), 'o job tem limite de tempo');
assert.ok(/\npermissions:\n  contents: read\n/.test(semComentario) && !/write/.test(semComentario.slice(0, semComentario.indexOf('\njobs:'))), 'o job só lê o repositório');
assert.ok(semComentario.includes("\n  group: verifica-${{ github.event_name == 'pull_request' && github.event.pull_request.number || github.run_id }}\n"), 'um grupo por PR; na main, um por rodada');
assert.ok(semComentario.includes("\n  cancel-in-progress: ${{ github.event_name == 'pull_request' }}\n"), 'na main nenhuma rodada é cancelada');
/* o piloto: os mesmos comandos, com as mesmas variáveis e condições, só na máquina menor — e só em PR, sem pintar de vermelho */
{ const pl = fs.readFileSync(path.join(pasta, PILOTO), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  const cortar = (t) => t.slice(t.indexOf('\n    steps:')).split(/\n      - /).slice(1).map((x) => x.split('\n').filter((l) => l.trim() && !/^        (id: |continue-on-error: true$|timeout-minutes: 11$)/.test(l)).join('\n'));
  const dele = cortar(pl), daqui = cortar(semComentario);
  assert.deepStrictEqual(dele.slice(0, -1), daqui, 'os passos do piloto têm que ser os do verifica.yml');
  assert.ok(/^name: Veredito do piloto\n/.test(dele[dele.length - 1]) && /PILOTO deps=.*verifica=\$\{\{ steps\.verifica\.outcome \}\}/.test(pl), 'o piloto diz o resultado de cada passo');
  assert.strictEqual((pl.match(/^        continue-on-error: true$/gm) || []).length, daqui.length, 'o piloto não pinta o PR de vermelho');
  assert.ok(/\n    runs-on: ubuntu-slim\n    timeout-minutes: 15\n/.test(pl) && !/^  push:/m.test(pl) && /\npermissions:\n  contents: read\n/.test(pl), 'na máquina menor, só em PR, só leitura'); }
console.log('ok — o CI é um job só: dependências, boot real com controles negativos, verifica (sintaxe, painéis, bateria, conclusivo, 6 por vez), órfãos e a prova deles; vermelho não é engolido nem esconde os outros; cancela só em PR');
