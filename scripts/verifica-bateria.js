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
   Codex #1898: um teste pode rodar OUTRA bateria (o teste-verifica-bateria roda), e os testes dela têm grupo próprio. Quem está por dentro
   de um teste se reconhece pela MARCA que o ambiente leva de pai pra filho (BATERIA_TESTE: a do teste e as de todos os níveis acima), lida
   no /proc na hora de parar. Não há lista pra manter: nenhum intervalo entre abrir e registrar, nem baixa pra esquecer. (Sem /proc — macOS —
   sai só o grupo do teste.)
   26/12/2026 (Codex, no Devoluções #734): na bateria o repositório é SÓ LEITURA (scripts/_repo-so-leitura.js, antes de cada teste) —
   o que um teste escrevesse nele, outro leria no meio.
   28/12/2026 (Codex A341: "O executor perde o motivo da falha"): a falha mostrava só os últimos 300 caracteres da saída — de uma
   comparação longa sobrava o fim do rastreamento e dois booleanos. Agora vai o MOTIVO (a 1ª linha do erro, inteira até 400), ONDE (a 1ª
   linha do projeto no rastreamento) e o fim da saída.
   rodarBateria(testes: [{ dir, nome }], { log, falha, n?, prazoMs? }) → promessa que resolve quando todos terminaram, com
   { descobertos, executados } (o verifica confere que são iguais) */
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');

const PRAZO_MS = 120000;
const quantos = (n) => Math.max(1, Math.min(8, Number(n) || Number(process.env.VERIFICA_PARALELO) || Math.min(2, (os.cpus() || []).length || 1)));

/* no Windows não há grupo de processos: lá vale o de antes (só o teste) */
const GRUPO = process.platform !== 'win32';
const vivos = new Set();
const SO_LEITURA = '--require ' + JSON.stringify(path.join(__dirname, '_repo-so-leitura.js'));
/* os grupos de processos vivos que carregam a marca (o processo morto ainda não recolhido tem o ambiente vazio: não entra) */
function gruposDaMarca(marca) {
  let pids = []; try { pids = fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x)); } catch (e) { return []; }
  const grupos = new Set();
  for (const pid of pids) {
    try {
      const v = fs.readFileSync('/proc/' + pid + '/environ', 'utf8').split('\0').find((l) => l.startsWith('BATERIA_TESTE='));
      if (!v || !v.slice('BATERIA_TESTE='.length).split(':').includes(marca)) continue;
      const st = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');
      grupos.add(Number(st.slice(st.lastIndexOf(')') + 2).split(' ')[2]));   /* depois do nome: estado, pai, GRUPO */
    } catch (e) { /* saiu no meio da leitura, ou é de outro usuário */ }
  }
  return [...grupos].filter((g) => g > 1);
}
function matarGrupo(filho) {
  const mata = (g) => { try { process.kill(-g, 'SIGKILL'); } catch (e) { /* ESRCH: já saíram todos */ } };
  if (!GRUPO || !filho.pid) { try { filho.kill('SIGKILL'); } catch (e) { /* já saiu */ } return; }
  mata(filho.pid);
  /* de novo até não achar ninguém: quem abria outro na hora da leitura já morreu, e o que abriu aparece na volta seguinte */
  for (let i = 0; i < 50; i++) { const g = gruposDaMarca(filho.marca); if (!g.length) return; g.forEach(mata); }
}
/* interrompida: os grupos não recebem o Ctrl+C do terminal — quem os para é a bateria */
function aoInterromper(sinal) { for (const f of vivos) matarGrupo(f); process.exit(sinal === 'SIGINT' ? 130 : 143); }

function rodarUm(item, prazoMs) {
  return new Promise((pronto) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bateria-'));
    const marca = path.basename(tmp), marcas = String(process.env.BATERIA_TESTE || '').split(':').filter(Boolean).concat(marca).join(':');
    const env = Object.assign({}, process.env, { TMPDIR: tmp, TMP: tmp, TEMP: tmp, BATERIA_TESTE: marcas });
    if (!String(env.NODE_OPTIONS || '').includes(SO_LEITURA)) env.NODE_OPTIONS = ((env.NODE_OPTIONS || '') + ' ' + SO_LEITURA).trim();
    const filho = cp.spawn(process.execPath, [path.join(item.dir, path.basename(item.nome))], { stdio: ['ignore', 'pipe', 'pipe'], env, detached: GRUPO });
    filho.marca = marca; vivos.add(filho);
    let saida = '', estourou = false;
    /* (da saída enorme ficam o fim e a 1ª linha de erro que passou — é ela que diz o motivo) */
    const junta = (b) => { saida += b; if (saida.length > 200000) { const m = motivoDaFalha(saida); saida = (m ? m + '\n' : '') + saida.slice(-100000); } };
    filho.stdout.on('data', junta); filho.stderr.on('data', junta);
    const prazo = setTimeout(() => { estourou = true; filho.kill('SIGKILL'); }, prazoMs);
    /* a pasta do teste sai com ele; se não sair, o aviso vai junto da saída (o veredito do teste não muda) */
    const limpa = () => { try { fs.rmSync(tmp, { recursive: true, force: true }); return ''; } catch (e) { return '\n(não consegui apagar a pasta temporária ' + tmp + ': ' + e.message + ')'; } };
    /* o teste terminou (sozinho ou parado no prazo): o que ele deixou aberto sai antes de esperar a saída dele fechar (o `close` só vem quando ninguém mais a segura) */
    filho.on('exit', () => { vivos.delete(filho); matarGrupo(filho); });   /* fora dos vivos: a interrupção não mata de novo um número já solto */
    filho.on('error', (e) => { clearTimeout(prazo); vivos.delete(filho); pronto({ ok: false, saida: saida + '\n' + e.message + limpa() }); });
    filho.on('close', (codigo) => { clearTimeout(prazo); pronto({ ok: codigo === 0 && !estourou, saida: saida + (estourou ? '\n(passou de ' + Math.round(prazoMs / 1000) + ' s — parado)' : '') + limpa() }); });
  });
}

/* a 1ª linha que diz o que falhou. O `assert` põe a mensagem na linha do nome do erro; os testes de casos marcam FALHA/FALHOU/✗ */
const DIZ_O_MOTIVO = /^(?:Uncaught\s+)?(?:\w*Error(?:\s\[\w+\])?:\s|FALHOU\b|FALHA\b|\s*✗\s)/;
function motivoDaFalha(saida) { const l = String(saida).split('\n').find((x) => DIZ_O_MOTIVO.test(x.trim())); return l ? l.trim() : null; }
/* a 1ª linha do rastreamento que é do projeto (nem do Node, nem de pacote) */
function ondeFalhou(saida) {
  for (const l of String(saida).split('\n')) { const m = /^\s+at .*?\(?((?:\/|[A-Za-z]:\\)[^():]*\.js:\d+)(?::\d+)?\)?$/.exec(l); if (m && !/node_modules/.test(m[1])) return path.relative(path.join(__dirname, '..'), m[1].replace(/:\d+$/, '')) + m[1].slice(m[1].lastIndexOf(':')); }
  return null;
}
function resumoDaFalha(saida) {
  const s = String(saida).trim(), m = motivoDaFalha(s), onde = ondeFalhou(s), fim = s.slice(-300);
  if (s.length <= 700) return String(saida);
  return [m && m.slice(0, 400), onde && 'em ' + onde, 'fim da saída: …' + fim].filter(Boolean).join('\n      ');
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
      else falha('teste VERMELHO: ' + t + ' — ' + resumoDaFalha(r.saida));
    }
  };
  const trabalhador = async () => { while (proximo < testes.length) { const i = proximo++; res[i] = await rodarUm(testes[i], prazoMs); imprimir(); } };
  process.on('SIGINT', aoInterromper); process.on('SIGTERM', aoInterromper);
  return Promise.all(Array.from({ length: Math.min(n, testes.length) }, trabalhador))
    .then(() => ({ descobertos: testes.length, executados: res.filter(Boolean).length }))
    .finally(() => { process.off('SIGINT', aoInterromper); process.off('SIGTERM', aoInterromper); });
}

module.exports = { rodarBateria, resumoDaFalha, quantos, gruposDaMarca, PRAZO_MS };
