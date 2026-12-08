'use strict';
/* 08/12/2026 — NENHUM uuid VULNERÁVEL NO QUE O DEPLOY INSTALA (2ª revisão do GPT, 08/12: `npm audit --omit=dev` acusava o
   uuid < 11.1.1 — GHSA-w5hq-g745-h8pq, falta de checagem de limite do buffer no v3/v5/v6 — vindo do googleapis (gaxios,
   googleapis-common) e do node-cron).

   Os três só chamam o uuid.v4() (conferido no código deles), então o furo não era alcançável daqui; mesmo assim o conserto
   que não troca de versão maior nenhuma dependência é forçar o uuid 11.1.1 por `overrides` no package.json. O uuid 11 ainda
   tem a entrada CommonJS (`require('uuid').v4` continua igual). O deploy instala pelo package-lock.json (`npm ci`), então é
   ele que este teste lê: toda cópia do uuid ali é >= 11.1.1. O boot real do CI (ai-pr-checks) sobe o servidor com o que o
   lock instala — o node-cron agenda as tarefas com o uuid novo. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');

const lock = JSON.parse(fs.readFileSync(path.join(raiz, 'package-lock.json'), 'utf8'));
const copias = Object.entries(lock.packages || {}).filter(([k]) => /(^|\/)node_modules\/uuid$/.test(k));
assert.ok(copias.length >= 1, 'o lock tinha que ter o uuid (o googleapis e o node-cron usam)');
const num = (v) => String(v).split('.').map(Number);
const menor = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false; };
const velhas = copias.filter(([, p]) => menor(p.version, '11.1.1')).map(([k, p]) => k + ' ' + p.version);
assert.deepStrictEqual(velhas, [], 'uuid abaixo do 11.1.1 no que o deploy instala (GHSA-w5hq-g745-h8pq)');
const pkg = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
assert.ok(pkg.overrides && /^\^?11\.1\.1$/.test(pkg.overrides.uuid), 'o package.json força o uuid 11.1.1 (sem isso o próximo `npm install` volta o 8/9 do node-cron e do googleapis): ' + JSON.stringify(pkg.overrides));
console.log('ok — o lock só tem uuid >= 11.1.1 (' + copias.map(([k, p]) => k + ' ' + p.version).join(', ') + '), forçado pelo overrides do package.json');
