'use strict';
/* 15/11 — ENCERRAMENTO COM DRENAGEM (auditoria do Codex de 15/11/2026, P2 nº 9).

   Antes: SIGTERM → `server.close(); process.exit(0)` na mesma linha. O Render manda SIGTERM a cada deploy e dá ~30 s;
   saindo na hora, um ciclo no meio do PATCH, um backfill no meio da troca ou uma correção de NF eram cortados sem registro
   nenhum — o próximo boot não sabia que algo tinha ficado pela metade.

   Agora, ao sinal:
     1. fecha a porta: as AGENDAS param (os crons do index.js) e nenhuma rotina de fundo nova começa (contexto-fundo);
     2. para de aceitar conexão nova (`server.close`), mas as abertas terminam;
     3. ESPERA o que está em curso (as rotinas de fundo registradas em contexto-fundo.emCurso) até um prazo
        (ENCERRAMENTO_PRAZO_MS, padrão 20 s — abaixo dos 30 s do Render);
     4. REGISTRA o encerramento num arquivo (o que terminou a tempo, o que não terminou — "trabalho recuperável": as
        rotinas são idempotentes/retomáveis por desenho e voltam na próxima agenda, mas agora fica dito o que foi cortado)
        e sai com código 0. Segundo sinal durante a espera = sai na hora.
   26/12/2026 (Codex A154) — A OPERAÇÃO ABERTA TAMBÉM É ESPERADA. O passo 2 mandava fechar a porta e não esperava ninguém: com a
   lista de fundo vazia, o serviço saía em 0 ms com um lançamento, uma nota ou uma gravação no meio, e o registro dizia "tudo
   drenado". Agora o servidor nasce com a `porta` (criarPorta › vigia, no index.js), que sabe de cada pedido em aberto — até o
   tratador terminar E a resposta fechar (quem pediu pode desistir com a operação andando) — e a espera é uma só, com o mesmo
   prazo. O que não terminou sai no registro: `requisicoes_cortadas` (método e rota; nunca o que veio no endereço). As conexões
   paradas são fechadas a cada passo; a que segura a porta sem pedido nenhum tem PORTA_MS e não prende o deploy.
   `diagnostico()` entra no /health: versão do Node, teto do heap, o último encerramento e o que está em curso agora. */
const fs = require('fs');
const path = require('path');

const PRAZO_MS = parseInt(process.env.ENCERRAMENTO_PRAZO_MS || '', 10) > 0 ? parseInt(process.env.ENCERRAMENTO_PRAZO_MS, 10) : 20000;
const ARQUIVO = () => process.env.ENCERRAMENTO_FILE || (fs.existsSync('/data') ? '/data/_ultimo-encerramento.json' : path.join(require('os').tmpdir(), 'mp-ultimo-encerramento.json'));

const PORTA_MS = 3000;

/* a rota pra registro: sem o que vem depois do "?", no máximo 3 pedaços, e número de pedido ou código comprido vira "…" */
function rotaSemDado(url) {
  const cam = String(url || '').split(/[?#]/)[0], p = cam.split('/').filter(Boolean);
  return '/' + p.slice(0, 3).map((x) => (/\d{4,}/.test(x) || x.length > 40 || /[%@]/.test(x) ? '…' : x)).join('/') + (p.length > 3 ? '/…' : '');
}
/* os pedidos em aberto no servidor: vigia(tratador) → o tratador que se registra; abertas() → [{ metodo, rota, desde, segundos }] */
function criarPorta(op) {
  const agora = (op && op.agora) || (() => Date.now()), vivas = new Map(); let n = 0;
  const vigia = (tratador) => function (req, res) {
    const id = ++n; let faltam = 2;
    const baixa = () => { if (--faltam === 0) vivas.delete(id); };
    vivas.set(id, { metodo: String(req.method || ''), rota: rotaSemDado(req.url), desde: agora() });
    res.once('close', baixa);
    let p; try { p = tratador(req, res); } catch (e) { baixa(); throw e; }
    Promise.resolve(p).then(baixa, baixa);
    return p;
  };
  const abertas = () => [...vivas.values()].map((x) => ({ metodo: x.metodo, rota: x.rota, desde: new Date(x.desde).toISOString(), segundos: Math.round((agora() - x.desde) / 1000) }));
  return { vigia, abertas };
}

function criar(o) {
  const fundo = o.fundo || require('./checkout/contexto-fundo');
  const log = o.log || ((m) => console.log(m));
  const sair = o.sair || ((c) => process.exit(c));
  const agora = o.agora || (() => Date.now()), uptime = o.uptime || (() => process.uptime());
  const esperar = o.esperar || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const pedidos = () => (o.porta ? o.porta.abertas() : []);
  const cortarPedidos = () => pedidos().map((x) => ({ metodo: x.metodo, rota: x.rota, aberta_ha_s: x.segundos }));
  const paradas = [];          /* funções que param agendas (crons, intervalos) */
  let emAndamento = null;      /* o encerramento em curso (segundo sinal = sai na hora) */

  function registrarParada(nome, fn) { paradas.push({ nome, fn }); }

  function gravar(reg) {
    try { require('./escrita-atomica').gravarAtomico(ARQUIVO(), JSON.stringify(reg, null, 1)); return true; } catch (e) { log('[encerramento] não consegui registrar em ' + ARQUIVO() + ': ' + e.message); return false; }
  }

  async function encerrar(sinal) {
    if (emAndamento) {
      log('[encerramento] ' + sinal + ' de novo durante a drenagem — saindo agora');
      /* Codex #901: fecha o registro ANTES de gravar — o que ainda roda é o que foi cortado, o resto terminou a tempo */
      const reg = emAndamento.reg;
      if (!reg.fim) {
        const restam = fundo.emCurso();
        const chaves = new Set(restam.map((x) => x.servico + '@' + x.desde));
        reg.terminaram_a_tempo = reg.em_curso_no_sinal.filter((x) => !chaves.has(x.servico + '@' + x.desde)).map((x) => x.servico);
        reg.cortadas = restam.map((x) => ({ servico: x.servico, rodava_ha_s: x.segundos }));
        reg.requisicoes_cortadas = cortarPedidos();
        reg.fim = new Date(agora()).toISOString(); reg.esperou_ms = agora() - Date.parse(reg.inicio);
      }
      reg.saiu_forcado = true; gravar(reg); sair(0); return reg;
    }
    const t0 = agora();
    const reg = { sinal: String(sinal), no_ar_desde: new Date(t0 - Math.round(uptime() * 1000)).toISOString(), inicio: new Date(t0).toISOString(), fim: null, agendas_paradas: [], em_curso_no_sinal: fundo.emCurso(), terminaram_a_tempo: [], cortadas: [], requisicoes_no_sinal: pedidos().length, requisicoes_cortadas: [], prazo_ms: o.prazoMs || PRAZO_MS };
    emAndamento = { reg };
    log('[encerramento] ' + sinal + ': fechando a porta — ' + reg.em_curso_no_sinal.length + ' rotina(s) de fundo e ' + reg.requisicoes_no_sinal + ' pedido(s) em curso' + (reg.em_curso_no_sinal.length ? ' (' + reg.em_curso_no_sinal.map((x) => x.servico).join(', ') + ')' : ''));
    fundo.marcarEncerrando();
    gravar(reg);   /* 27/12: já na chegada do sinal (`fim` vazio). O serviço novo pode subir, ou este ser cortado, antes de a espera acabar — e o deploy aparecia como queda */
    for (const p of paradas) { try { p.fn(); reg.agendas_paradas.push(p.nome); } catch (e) { log('[encerramento] parar ' + p.nome + ': ' + e.message); } }
    let fechou = true;
    if (o.server && typeof o.server.close === 'function') { fechou = false; try { o.server.close(() => { fechou = true; }); } catch (e) { fechou = true; } }
    const semPedido = () => { try { if (typeof o.server.closeIdleConnections === 'function') o.server.closeIdleConnections(); } catch (e) {} };   /* conexão parada não segura a porta */
    /* espera o que já roda */
    const prazo = reg.prazo_ms;
    let livreDesde = null;   /* desde quando só a porta segura */
    for (;;) {
      const t = agora();
      if ((t - t0) >= prazo) break;
      if (!fundo.emCurso().length && !pedidos().length) {
        if (fechou) break;
        if (livreDesde == null) livreDesde = t;
        if (t - livreDesde >= PORTA_MS) break;
        semPedido();
      } else livreDesde = null;
      await esperar(o.passoMs || 250);
    }
    const restam = fundo.emCurso();
    reg.requisicoes_cortadas = cortarPedidos();
    const nomesRestam = new Set(restam.map((x) => x.servico + '@' + x.desde));
    reg.terminaram_a_tempo = reg.em_curso_no_sinal.filter((x) => !nomesRestam.has(x.servico + '@' + x.desde)).map((x) => x.servico);
    reg.cortadas = restam.map((x) => ({ servico: x.servico, rodava_ha_s: x.segundos }));
    reg.fim = new Date(agora()).toISOString(); reg.esperou_ms = agora() - t0;
    if (reg.cortadas.length) log('[encerramento] prazo de ' + Math.round(prazo / 1000) + ' s esgotado — CORTANDO ' + reg.cortadas.map((c) => c.servico + ' (há ' + c.rodava_ha_s + ' s)').join(', ') + ' — registrado em ' + ARQUIVO() + '; volta na próxima agenda');
    if (reg.requisicoes_cortadas.length) log('[encerramento] prazo esgotado com ' + reg.requisicoes_cortadas.length + ' pedido(s) em aberto: ' + reg.requisicoes_cortadas.map((c) => c.metodo + ' ' + c.rota + ' (há ' + c.aberta_ha_s + ' s)').join(', ') + ' — confira se a operação valeu; registrado em ' + ARQUIVO());
    if (!reg.cortadas.length && !reg.requisicoes_cortadas.length) log('[encerramento] tudo drenado em ' + reg.esperou_ms + ' ms — saindo');
    gravar(reg);
    sair(0);
    return reg;
  }

  function ultimoEncerramento() { try { return JSON.parse(fs.readFileSync(ARQUIVO(), 'utf8')); } catch (e) { return null; } }
  function diagnostico() {
    let heap = null; try { heap = Math.round(require('v8').getHeapStatistics().heap_size_limit / 1048576); } catch (e) {}
    return { node: process.version, heap_limite_mb: heap, no_ar_ha_s: Math.round(process.uptime()), encerrando: fundo.encerrando(), rotinas_em_curso: fundo.emCurso(), pedidos_em_aberto: pedidos().length, ultimo_encerramento: ultimoEncerramento() };
  }
  function instalar() {
    for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { encerrar(s).catch((e) => { log('[encerramento] falhou: ' + (e && e.message)); sair(0); }); });
  }
  return { encerrar, registrarParada, diagnostico, ultimoEncerramento, instalar, ARQUIVO };
}

module.exports = { criar, criarPorta, rotaSemDado, PRAZO_MS, PORTA_MS };
