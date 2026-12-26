'use strict';
/* A BATERIA DO VERIFICA, DOIS TESTES DE CADA VEZ (11/12/2026). O dono: "Tem como resolver isso pra nunca ficar perdendo tempo, esse
   tempo todo parado?" — a bateria (scripts/teste-*.js e o test/ que nenhum deles cobre) rodava um teste por vez, ~25 min, numa
   máquina de 2 núcleos. Cada teste continua num processo SÓ DELE, com o mesmo prazo de 2 min (passou: parado, e é falha); o que
   muda é que até `n` rodam juntos (padrão: os núcleos, no máximo 2; VERIFICA_PARALELO escolhe — 1 é o um por vez de antes, pra
   caçar um teste que só falha junto de outro). O resultado sai na ORDEM DE SEMPRE (a da lista), cada um com o veredito dele.
   Codex #1237: processo separado não basta — dois testes juntos usavam a MESMA pasta temporária (o os.tmpdir()), e o backup
   (backup-github: o .tar.gz com nome fixo, apelido + data) de um apagava o do outro. Cada teste roda com a pasta temporária SÓ
   DELE (TMPDIR/TMP/TEMP), apagada quando ele termina.
   25/12/2026 (docs/OTIMIZACAO-ACTIONS.md, etapa 4): o teste parado no prazo leva junto QUEM ELE ABRIU. Antes só o processo do teste morria:
   o servidor que ele subiu seguia vivo, gastando a máquina dos outros — e, se tinha herdado a saída do teste, a bateria ficava esperando
   por ele sem fim. Cada teste é o dono de um grupo de processos, e o grupo sai inteiro: no prazo, no fim do teste e se a bateria for
   interrompida (Ctrl+C, SIGTERM).
   Codex #1898: um teste pode rodar OUTRA bateria (o teste-verifica-bateria roda), e os testes dela têm grupo próprio — parado o de fora, os
   de dentro ficavam vivos. Cada teste tem um arquivo com os grupos abertos por dentro dele, em qualquer nível (BATERIA_GRUPOS: os arquivos
   de todos os níveis acima); quem para o teste para também esses. O grupo que já terminou sai da lista: o número pode ser de outro.
   rodarBateria(testes: [{ dir, nome }], { log, falha, n?, prazoMs? }) → promessa que resolve quando todos terminaram */
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');

const PRAZO_MS = 120000;
const quantos = (n) => Math.max(1, Math.min(8, Number(n) || Number(process.env.VERIFICA_PARALELO) || Math.min(2, (os.cpus() || []).length || 1)));

/* no Windows não há grupo de processos: lá vale o de antes (só o teste) */
const GRUPO = process.platform !== 'win32';
const vivos = new Set();
const arquivosDeCima = () => String(process.env.BATERIA_GRUPOS || '').split(path.delimiter).filter(Boolean);
const anotar = (arquivos, linha) => { for (const a of arquivos) { try { fs.appendFileSync(a, linha + '\n'); } catch (e) { /* o de cima já saiu */ } } };
/* os grupos abertos e ainda não terminados, pelo arquivo de um teste */
function gruposAbertos(arquivo) {
  let linhas = []; try { linhas = fs.readFileSync(arquivo, 'utf8').split('\n'); } catch (e) { return []; }   /* sem arquivo: ninguém abriu nada por dentro */
  const abertos = new Set();
  for (const l of linhas) { const m = /^([+-])(\d+)$/.exec(l); if (m) { if (m[1] === '+') abertos.add(Number(m[2])); else abertos.delete(Number(m[2])); } }
  return [...abertos];
}
function matarGrupo(filho) {
  /* morto, sai da lista de TODOS os níveis de cima na mesma hora (Codex #1898, 2ª): o dono que daria a baixa pode ter morrido junto, e o
     número que ficasse lá podia, mais tarde, ser de outro processo */
  const mata = (pid) => { try { process.kill(-pid, 'SIGKILL'); } catch (e) { /* ESRCH: já saíram todos */ } anotar(filho.deCima || [], '-' + pid); };
  if (!GRUPO || !filho.pid) { try { filho.kill('SIGKILL'); } catch (e) { /* já saiu */ } return; }
  mata(filho.pid);   /* primeiro o dono: morto, não abre mais ninguém — e a lista lida a seguir está completa */
  for (const pid of gruposAbertos(filho.arquivoGrupos)) mata(pid);
}
/* interrompida: os grupos não recebem o Ctrl+C do terminal — quem os para é a bateria */
function aoInterromper(sinal) { for (const f of vivos) matarGrupo(f); process.exit(sinal === 'SIGINT' ? 130 : 143); }

function rodarUm(item, prazoMs) {
  return new Promise((pronto) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bateria-'));
    const deCima = arquivosDeCima(), grupos = tmp + '.grupos';
    const env = Object.assign({}, process.env, { TMPDIR: tmp, TMP: tmp, TEMP: tmp, BATERIA_GRUPOS: deCima.concat(grupos).join(path.delimiter) });
    const filho = cp.spawn(process.execPath, [path.join(item.dir, path.basename(item.nome))], { stdio: ['ignore', 'pipe', 'pipe'], env, detached: GRUPO });
    filho.arquivoGrupos = grupos; filho.deCima = deCima; vivos.add(filho); if (GRUPO && filho.pid) anotar(deCima, '+' + filho.pid);
    let saida = '', estourou = false;
    const junta = (b) => { saida += b; if (saida.length > 200000) saida = saida.slice(-100000); };   /* (só o fim interessa: a falha mostra os últimos 300) */
    filho.stdout.on('data', junta); filho.stderr.on('data', junta);
    const prazo = setTimeout(() => { estourou = true; filho.kill('SIGKILL'); }, prazoMs);
    /* a pasta do teste sai com ele; se não sair, o aviso vai junto da saída (o veredito do teste não muda) */
    const limpa = () => { try { fs.rmSync(grupos, { force: true }); fs.rmSync(tmp, { recursive: true, force: true }); return ''; } catch (e) { return '\n(não consegui apagar a pasta temporária ' + tmp + ': ' + e.message + ')'; } };
    /* o teste terminou (sozinho ou parado no prazo): o que ele deixou aberto sai antes de esperar a saída dele fechar (o `close` só vem quando ninguém mais a segura) */
    filho.on('exit', () => { vivos.delete(filho); matarGrupo(filho); });   /* fora dos vivos: a interrupção não mata de novo um número já solto */
    filho.on('error', (e) => { clearTimeout(prazo); vivos.delete(filho); pronto({ ok: false, saida: saida + '\n' + e.message + limpa() }); });
    filho.on('close', (codigo) => { clearTimeout(prazo); pronto({ ok: codigo === 0 && !estourou, saida: saida + (estourou ? '\n(passou de ' + Math.round(prazoMs / 1000) + ' s — parado)' : '') + limpa() }); });
  });
}

function rodarBateria(testes, o) {
  const n = quantos(o && o.n), prazoMs = (o && o.prazoMs) || PRAZO_MS, log = o.log, falha = o.falha;
  if (n > 1) log('  (' + n + ' testes de cada vez — VERIFICA_PARALELO=1 roda um por vez)');
  const res = new Array(testes.length);
  let proximo = 0, impresso = 0;
  const imprimir = () => {
    while (impresso < testes.length && res[impresso]) {
      const t = testes[impresso].nome, r = res[impresso++];
      if (r.ok) { log('  ✓ ' + t); continue; }
      /* Codex #377 (P1): em checkout limpo do CI não há node_modules e o teste morre com MODULE_NOT_FOUND de PACOTE (não de arquivo
         nosso) — isso é ambiente, não código, e vira "teste vermelho" enigmático. A falha NOMEIA a dependência e diz o que fazer */
      const m = r.saida.match(/Cannot find module '([^'.][^']*)'/);
      if (m) falha('teste ' + t + ' não rodou: falta a dependência "' + m[1] + '" — o CI precisa de `npm install` antes do verifica');
      else falha('teste VERMELHO: ' + t + ' — ' + r.saida.slice(-300));
    }
  };
  const trabalhador = async () => { while (proximo < testes.length) { const i = proximo++; res[i] = await rodarUm(testes[i], prazoMs); imprimir(); } };
  process.on('SIGINT', aoInterromper); process.on('SIGTERM', aoInterromper);
  return Promise.all(Array.from({ length: Math.min(n, testes.length) }, trabalhador))
    .finally(() => { process.off('SIGINT', aoInterromper); process.off('SIGTERM', aoInterromper); });
}

module.exports = { rodarBateria, quantos, gruposAbertos, PRAZO_MS };
