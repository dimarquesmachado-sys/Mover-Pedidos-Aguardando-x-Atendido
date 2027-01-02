'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/memoria-do-servico.js — QUANTA MEMÓRIA O SERVIÇO TEM, QUANTA USA, E QUANDO CAIU POR FALTA DELA (27/12/2026)

   O log do servidor de 27/12, às 04:02:37: "JavaScript heap out of memory", com 250 MB em uso. O teto combinado é 340 MB (package.json › start), mas a mesma tela mostra
   "Running 'node index.js'": o serviço não sobe pelo `npm start`, e sem o parâmetro o Node fica com 256 MB, metade dos 512 da máquina. (O render.yaml diz `npm start` desde
   15/11, só que ele não manda nesse serviço.) E a queda não aparecia em lugar nenhum: só no log do Render.

   1. rearrancar(): a primeira linha do index.js. Subiu com menos memória que a do `npm start`? Troca o próprio processo pelo mesmo programa com os parâmetros certos
      (process.execve: mesmo número de processo, sem um segundo ocupando memória). Uma vez só; só no Render; e se a máquina já der mais que isso, não mexe.
   2. criar().iniciar(): anota de tempos em tempos o uso, o maior uso e o que rodava, em disco. Quando o serviço sobe e o anterior sumiu sem se despedir (o encerramento de deploy
      deixa registro), isso é uma QUEDA, e fica guardada com o uso da última anotação e as rotinas que rodavam. O registro do deploy pode chegar DEPOIS de este subir (em 27/12
      dois deploys entraram como queda): nos primeiros minutos ela é reconferida, e sai se era deploy.
   3. 02/01/2027, 00:32 — caiu de novo, com o dono subindo os documentos de 2026 no Financeiro, e desta vez não foi o teto do programa (186 de 343 MB): o PROCESSO estava com 431 dos 512 MB da máquina,
      e a leitura das notas do Mercado Livre rodava junto. O que o programa larga, o sistema que entrega memória pros arquivos (glibc) guardava pra si: nem a limpeza devolvia. Medido com o código de
      produção, os dois trabalhos juntos, 3 rodadas de cada: pico de 344 MB → 313, e parado depois, 243 → 189. Por isso o recomeço também leva o DEVOLVE (o que passa de 128 KB é devolvido na hora, e
      só 2 reservas em vez de uma por linha de execução). Quem já definiu um deles no Render manda.
      E a limpeza de minuto em minuto do index.js passa a olhar também o processo: limpar(uso, teto) → o motivo, ou null.
   Quem mostra: `/health` não; a consulta `saude_do_sistema` do conector (lib/conector-leitura-consultas).
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path'), v8 = require('v8');
const MB = 1048576, PASSO_MS = 15000, GRAVA_MS = 60000, SALTO_MB = 15, QUEDAS = 20, CONFERE_MS = 180000, MESMO_MS = 1000;
const ARQUIVO = () => process.env.MEMORIA_FILE || (fs.existsSync('/data') ? '/data/_memoria-do-servico.json' : path.join(require('os').tmpdir(), 'mp-memoria-do-servico.json'));

/* os parâmetros do Node que o `npm start` declara (a fonte é uma só) */
function doPackage(raiz) {
  let s = ''; try { s = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8')).scripts.start; } catch (e) { return []; }
  const m = /^node ((?:--[a-z0-9-]+(?:=\S+)? )+)\S+\.js$/.exec(String(s).trim()); return m ? m[1].trim().split(' ') : [];
}
const DEVOLVE = Object.freeze({ MALLOC_ARENA_MAX: '2', MALLOC_TRIM_THRESHOLD_: '131072', MALLOC_MMAP_THRESHOLD_: '131072' });   /* (lidos só na subida do processo: mudar process.env depois não adianta) */
/* → 'trocou' (só no teste: de verdade o processo já é outro) ou o motivo de não trocar */
function rearrancar(o = {}) {
  const P = o.processo || process, params = o.params || doPackage(path.join(__dirname, '..')), quer = Number((/=(\d+)$/.exec(params.find((x) => x.startsWith('--max-old-space-size=')) || '') || [])[1]) || 0;
  const tem = Math.round((o.limite || v8.getHeapStatistics().heap_size_limit) / MB), dito = [...P.execArgv, String(P.env.NODE_OPTIONS || '')].join(' ');
  if (!P.env.RENDER) return 'fora do Render';
  if (!quer || !P.argv[1]) return 'sem o que pedir';
  const porque = /max-old-space-size|max_old_space_size/.test(dito) ? 'já veio com o teto dito' : tem >= quer ? 'a máquina já dá ' + tem + ' MB' : null, devolve = Object.keys(DEVOLVE).every((k) => P.env[k]);
  if (porque && devolve) return porque;
  if (P.env.MEMORIA_REARRANQUE) return 'já tentou uma vez';
  if (typeof P.execve !== 'function') return 'este Node não troca o processo';
  const mais = porque ? [] : params; console.log('[memoria] o serviço subiu com ' + tem + ' MB — recomeçando com ' + mais.concat('a memória devolvida na hora').join(', '));
  try { P.execve(P.execPath, [P.execPath, ...P.execArgv, ...mais, ...P.argv.slice(1)], Object.assign({}, DEVOLVE, P.env, { MEMORIA_REARRANQUE: '1' })); return 'trocou'; }
  catch (e) { console.error('[memoria] não deu pra recomeçar com mais memória: ' + ((e && e.message) || e)); return 'não deu'; }
}

/* hora de limpar? O programa perto do teto dele, ou o processo perto do que a máquina tem (o contêiner diz; sem ele, os 512 MB do Render) */
const daMaquina = (P = process) => { const c = typeof P.constrainedMemory === 'function' ? P.constrainedMemory() : 0; return c > 0 && c < 65536 * MB ? c : 512 * MB; };
function limpar(u, teto, maquina = daMaquina()) {
  if (u.heapUsed > teto * 0.75) return 'o programa usa ' + Math.round(u.heapUsed / MB) + ' de ' + Math.round(teto / MB) + ' MB';
  return u.rss > maquina * 0.78 ? 'o processo ocupa ' + Math.round(u.rss / MB) + ' dos ' + Math.round(maquina / MB) + ' MB da máquina' : null;
}

/* o: { uso?, limite?, rotinas?, encerramento?, agora?, arquivo?, relogio? } → { iniciar, anotar, estado } */
function criar(o = {}) {
  const arq = o.arquivo || ARQUIVO(), agora = o.agora || Date.now, uso = o.uso || (() => process.memoryUsage()), limite = o.limite || (() => v8.getHeapStatistics().heap_size_limit);
  const rotinas = o.rotinas || (() => require('./checkout/contexto-fundo').emCurso().map((x) => x.servico));
  const iso = (ms) => new Date(ms).toISOString(), mb = (n) => Math.round(n / MB), ler = () => { try { const j = JSON.parse(fs.readFileSync(arq, 'utf8')); return j && typeof j === 'object' && !Array.isArray(j) ? j : null; } catch (e) { return null; } };
  const st = { desde: iso(agora() - Math.round((o.uptime == null ? process.uptime() : o.uptime) * 1000)), limite_mb: mb(limite()), agora: null, pico: null, quedas: [], desde_quando_se_anota: null };
  let gravado = 0, duvida = null;   /* duvida: o processo de antes, enquanto a queda dele ainda pode virar deploy */
  const gravar = () => { try { require('./escrita-atomica').gravarAtomico(arq, JSON.stringify(st)); gravado = agora(); } catch (e) { /* a anotação é bônus: sem disco, vale a da memória */ } };
  /* o registro é o do encerramento DAQUELE processo: o `no_ar_desde` dos dois é a mesma hora, e o sinal chegou depois de ele subir. (O registro de antes de 27/12 só tem o sinal) */
  function despediuSe(antes) {
    const ult = o.encerramento ? o.encerramento() : null; if (!ult) return false; const desde = Date.parse(antes.desde), dele = Date.parse(ult.no_ar_desde);
    return Date.parse(ult.inicio) >= desde && (!isFinite(dele) || Math.abs(dele - desde) <= MESMO_MS);   /* (dois que subiram quase juntos: o sinal que chegou antes de ele existir não é o dele — Codex #2178) */
  }
  function conferirQueda() {
    if (!duvida) return;
    if (despediuSe(duvida.antes)) { st.quedas = duvida.lista; duvida = null; gravar(); }   /* a lista como era: a de 20 não perde a mais velha por causa de um deploy (Codex #2178) */
    else if (agora() - duvida.em >= CONFERE_MS) { console.warn('[memoria] o serviço anterior caiu sem se despedir: ' + JSON.stringify(duvida.queda)); duvida = null; }
  }
  function anotar() {
    conferirQueda();
    const u = uso(), r = [...new Set(rotinas())].sort(), x = { em: iso(agora()), usada_mb: mb(u.heapUsed), processo_mb: mb(u.rss), rotinas: r };
    st.agora = x;
    const subiu = !st.pico || x.usada_mb >= st.pico.usada_mb + SALTO_MB; if (!st.pico || x.usada_mb > st.pico.usada_mb) st.pico = x;
    if (subiu || x.usada_mb >= st.limite_mb * 0.75 || agora() - gravado >= GRAVA_MS - PASSO_MS / 2) gravar();   /* perto do teto, toda medida vai pro disco: pode ser a última */
    return x;
  }
  /* o processo de antes: despediu-se (deploy) ou sumiu? O registro do encerramento é o de lib/encerramento */
  function iniciar() {
    const antes = ler();
    if (antes) {
      /* `v: 2` — as anotadas antes de a queda ser reconferida não valem: eram deploys */
      st.quedas = Array.isArray(antes.quedas) ? antes.quedas.filter((q) => q && q.v === 2).slice(0, QUEDAS) : []; st.desde_quando_se_anota = antes.desde_quando_se_anota || null;
      if (antes.agora && isFinite(Date.parse(antes.agora.em))) {   /* quem diz se foi deploy é a conferência, já na 1ª medida logo abaixo e nos primeiros minutos */
        const queda = { v: 2, voltou_em: iso(agora()), ultima_anotacao: antes.agora, pico: antes.pico || null, limite_mb: antes.limite_mb == null ? null : antes.limite_mb, no_ar_desde: antes.desde || null };
        duvida = { antes, queda, lista: st.quedas, em: agora() }; st.quedas = [queda, ...st.quedas].slice(0, QUEDAS);
      }
    }
    st.desde_quando_se_anota = st.desde_quando_se_anota || iso(agora());
    anotar(); gravar();
    const t = (o.relogio || setInterval)(() => { try { anotar(); } catch (e) { /* medir não derruba o serviço */ } }, PASSO_MS); if (t && t.unref) t.unref();
    return api;
  }
  const api = { iniciar, anotar, estado: () => JSON.parse(JSON.stringify(st)) }; return api;
}
let _servico = null;
module.exports = { limpar, daMaquina, DEVOLVE, rearrancar, doPackage, criar, ARQUIVO, doServico: (o) => (_servico = _servico || criar(o)), estado: () => (_servico ? _servico.estado() : null) };
