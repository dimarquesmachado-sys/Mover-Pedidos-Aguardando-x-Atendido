'use strict';
/* NA BATERIA, O REPOSITÓRIO É SÓ LEITURA (26/12/2026; achado do Codex no Devoluções, #734). Com vários testes de cada vez, o que um
   escreve na pasta do repositório — mesmo que apague logo depois — outro pode ler no meio. Aqui eram sete testes criando um arquivo na
   pasta de uma empresa (hoje: scripts/_codigo-na-pasta.js). Este arquivo entra antes de cada teste (verifica-bateria › --require, vale
   pros processos que ele abre) e transforma a escrita em erro, com o arquivo: quem precisa escrever usa a pasta temporária
   (os.tmpdir()) ou uma cópia. Não vê o que um programa que não é Node escreve. */
const fs = require('fs'), path = require('path'), util = require('util');
const RAIZ = path.join(__dirname, '..');
/* só este ainda escreve: o teste-limpeza-expedicao-peca está na mão de outra conversa (#1954). Quando ela entrar, passar ele pro
   _codigo-na-pasta e apagar esta linha. */
const AINDA = new Set([path.join(RAIZ, 'amb-checkout-offline', '_limpeza_antiga_teste.js')]);
function barra(op, alvo) {
  if (typeof alvo !== 'string' && !(alvo instanceof URL) && !Buffer.isBuffer(alvo)) return;   // descritor já aberto
  const f = path.resolve(alvo instanceof URL ? require('url').fileURLToPath(alvo) : String(alvo));
  if (AINDA.has(f)) return;
  if (f === RAIZ || f.startsWith(RAIZ + path.sep)) throw new Error('o teste escreve no repositório (' + op + ' ' + path.relative(RAIZ, f) + '): outro teste pode estar lendo — use a pasta temporária ou uma cópia');
}
/* em qual argumento está o destino da escrita */
const NO_1 = ['writeFile', 'appendFile', 'mkdir', 'mkdtemp', 'rm', 'rmdir', 'unlink', 'truncate', 'chmod', 'lchmod', 'chown', 'lchown', 'utimes', 'lutimes', 'createWriteStream'];
const NO_2 = ['copyFile', 'cp', 'symlink', 'link'];
function troca(onde, nome, confere) {
  const f = onde[nome]; if (typeof f !== 'function') return;
  const nova = function (...a) { confere(a); return f.apply(this, a); };
  if (f[util.promisify.custom]) nova[util.promisify.custom] = f[util.promisify.custom];
  onde[nome] = nova;
}
const promessa = (onde, nome, confere) => { const f = onde[nome]; if (typeof f === 'function') onde[nome] = async function (...a) { confere(a); return f.apply(this, a); }; };
/* no número, criar e esvaziar também escrevem, mesmo com o modo "só leitura" (Codex #1987) */
const K = fs.constants, ESCREVE = K.O_WRONLY | K.O_RDWR | K.O_CREAT | K.O_TRUNC | K.O_APPEND;
const abreEscrevendo = (fl) => (typeof fl === 'string' ? /[wa+]/.test(fl) : typeof fl === 'number' && (fl & ESCREVE) !== 0);
const fluxo = (a) => { const o = a[1], fl = o && typeof o === 'object' ? o.flags : undefined; if (abreEscrevendo(fl)) barra('createReadStream', a[0]); };
const regras = [...NO_1.map((n) => [n, (a) => barra(n, a[0])]), ...NO_2.map((n) => [n, (a) => barra(n, a[1])]), ['rename', (a) => { barra('rename', a[0]); barra('rename', a[1]); }], ['open', (a) => { if (abreEscrevendo(a[1])) barra('open', a[0]); }], ['createReadStream', fluxo]];
for (const [n, confere] of regras) { troca(fs, n, confere); troca(fs, n + 'Sync', confere); promessa(fs.promises, n, confere); }
