'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   PONTO — A TROCA DE FOLGAS ENTRE OS FUNCIONÁRIOS (15/12/2026).
   Documentos do dono: "COMPLEMENTO — FUNCIONAMENTO COMPLETO DA TROCA AUTOMATIZADA DE FOLGAS" e "ALTERAÇÃO DOS REQUISITOS DA
   FUNCIONALIDADE DE TROCA DE FOLGAS". O dono: "Quero que os funcionários consigam resolver essas trocas entre eles, sem
   depender de mim para administrar situações rotineiras."

   COMO FUNCIONA
   · Quem quer folgar num dia em que trabalha (D) troca com um colega que folga em D: o solicitante passa a folgar em D e a
     trabalhar na SUA folga daquela semana (F); o colega trabalha em D e folga em F. As duas datas ficam na MESMA semana
     (seg–dom): cada um continua com as duas folgas da semana e a mesma carga (os dois dias são de expediente normal, de igual
     duração) — sem hora extra, sem hora negativa, sem banco de horas.
   · O colega aceita pela PRÓPRIA conta. No aceite tudo é validado de novo com os dados de agora e, se passar, a troca é
     EFETIVADA numa gravação só (as quatro mudanças juntas, ou nenhuma). Antes disso a escala original vale inteira.
   · A escala vigente vem de ponto-escala-5x2.js › programa, que aplica as trocas efetivadas por cima da original (que fica
     intacta). Tudo que usa a escala (apuração, faltas, espelho, relatório, calendário) passa a seguir a troca sozinho; as
     batidas reais nunca são mexidas.
   · Sem antecedência mínima e sem limite de quantidade (o dono: "Não quero estabelecer antecedência mínima"): vale até o
     início da primeira jornada afetada (horário de São Paulo). Os dois limites existem na configuração, desligados (0).

   AS TRAVAS (cada uma diz o motivo): mesma semana; os dois dias de expediente normal (não feriado, domingo, folga de todos nem
   expediente especial); cada um com a folga e o trabalho que a troca pressupõe; nenhuma batida e nenhum lançamento (férias,
   atestado, folga ou feriado lançado) nas duas datas; jornada ainda não começada; cobertura do dia mantida (mínimo por dia da
   semana e mínimo absoluto, configuráveis); dias seguidos de trabalho dentro do limite, olhando também a semana anterior e a
   seguinte; datas bloqueadas; quem pode trocar com quem.

   PERSISTÊNCIA: um arquivo em disco (o mesmo disco da configuração da escala — /data/ponto, com o backup diário do disco), gravado
   inteiro de uma vez (temporário + rename) e em fila (uma operação por vez no processo): dois aceites ao mesmo tempo não
   efetivam duas vezes, e um erro no meio não deixa troca pela metade.
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const E = require('./ponto-escala-5x2');

const VERSAO_REGRAS = 'trocas-v1 (15/12/2026)';
const STATUS = {
  pendente: 'Pendente de aceite', efetivada: 'Efetivada', recusada: 'Recusada', cancelada: 'Cancelada', expirada: 'Expirada',
  bloqueada: 'Bloqueada', pendente_admin: 'Pendente de análise administrativa', revertida: 'Revertida',
  encerrada: 'Encerrada (outra troca ocupou a data)', analisada: 'Analisada pela administração',
};
const CONFIG_PADRAO = {
  habilitado: true,
  autorizacao_automatica: true,     /* troca regular efetivada no aceite, sem passar pelo admin */
  aprovacao_manual: false,          /* ligado: o aceite vai pra análise do admin antes de valer */
  cobertura_min: { 0: 0, 1: 3, 2: 3, 3: 2, 4: 2, 5: 3, 6: 2 },   /* o documento: seg 3, ter 3, qua 2, qui 2, sex 3, sáb 2, dom fechado */
  minimo_absoluto: 2,               /* "Não permitir que uma troca deixe apenas um funcionário escalado" */
  max_dias_seguidos: 6,
  pares: null,                      /* null = todos trocam com todos; { Adriano: ['Lucas'], ... } restringe */
  datas_bloqueadas: [],
  alta_demanda: [],                 /* [{ inicio, fim }]: nesses períodos a troca vai pra análise do admin */
  antecedencia_min_horas: 0,        /* desligado (o dono, 15/12) */
  limite_por_mes: 0,                /* desligado (o dono, 15/12) */
  notificar_admin_so_excecoes: true,
};

function semanaDe(data) {   /* as 7 datas, de segunda a domingo */
  const [y, m, d] = data.split('-').map(Number); const t = Date.UTC(y, m - 1, d); const dow = new Date(t).getUTCDay();
  const seg = t - ((dow + 6) % 7) * 86400000;
  return Array.from({ length: 7 }, (_, i) => new Date(seg + i * 86400000).toISOString().slice(0, 10));
}
function somaDias(data, n) { const [y, m, d] = data.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d) + n * 86400000).toISOString().slice(0, 10); }
function dataValida(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(s + 'T12:00:00Z')) && new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) === s; }
function br(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) : ''; }
const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
function dia(d) { return br(d) + ' — ' + DIAS[new Date(d + 'T12:00:00Z').getUTCDay()]; }
/* o instante em que a jornada daquela data começa, em São Paulo (sem horário de verão desde 2019: -03:00) */
function inicioJornada(data, hhmm) { return Date.parse(data + 'T' + (hhmm || '08:00') + ':00-03:00'); }

function criar(o) {
  const arquivo = o && o.arquivo;
  const escala = o && o.escala;                    /* ESCALA_5X2.criar(...) — config(), programa(), programaBase() */
  const agora = (o && o.agora) || (() => Date.now());
  /* registros(nomes, datas) → { batidas: [{ nome, data }], lancamentos: [{ nome, data, tipo }] } (o Supabase, em ponto/index.js) */
  const registros = (o && o.registros) || (async () => ({ batidas: [], lancamentos: [] }));
  if (!escala) throw new Error('ponto-trocas: falta a escala');

  let _cache = null, _mtime = -1;
  function ler() {
    if (!arquivo) return _cache || (_cache = { config: {}, solicitacoes: [] });
    let st = null; try { st = fs.statSync(arquivo); } catch (e) { if (e.code === 'ENOENT') return { config: {}, solicitacoes: [] }; throw e; }   /* ainda não existe: nenhuma troca */
    if (_cache && st.mtimeMs === _mtime) return _cache;
    const d = JSON.parse(fs.readFileSync(arquivo, 'utf8'));   /* ilegível: ERRO (nunca troca vazia em silêncio — sumiria troca efetivada) */
    if (!d || !Array.isArray(d.solicitacoes)) throw new Error('arquivo das trocas com formato inesperado');
    _cache = d; _mtime = st.mtimeMs;
    return d;
  }
  function gravar(d) {
    if (!arquivo) { _cache = d; return; }
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    const tmp = arquivo + '.tmp-' + process.pid + '-' + crypto.randomBytes(3).toString('hex');
    fs.writeFileSync(tmp, JSON.stringify(d, null, 1));
    fs.renameSync(tmp, arquivo);
    _cache = null;
  }
  /* uma operação de gravação por vez (dois aceites juntos: o 2º vê o que o 1º gravou) */
  let _fila = Promise.resolve();
  function emFila(fn) { const p = _fila.then(fn, fn); _fila = p.catch(() => {}); return p; }

  const cfgEscala = () => escala.config().cfg;
  function config() { let d; try { d = ler(); } catch (e) { d = { config: {} }; } return Object.assign({}, CONFIG_PADRAO, d.config || {}); }
  /* o nome como está na escala ("Adriano") a partir do nome do cadastro ("Adriano Souza") — null se não está na escala */
  function nomeNaEscala(nome) { const k = E.chaveNome(nome); return (cfgEscala().funcionarios || []).find((n) => E.chaveNome(n) === k) || null; }
  const mesmo = (a, b) => E.chaveNome(a) === E.chaveNome(b);

  /* só as efetivadas — o que a escala aplica (ponto-escala-5x2.js › usarTrocas).
     Codex #1332: o arquivo que não se lê NÃO vira "nenhuma troca" (a escala voltaria à original em silêncio e a apuração mudaria
     faltas e extras): vale o último retrato bom lido; sem nenhum, ERRO — melhor a tela dizer que não calculou do que um número
     errado (o dono: "número errado é pior que número ausente") */
  let _ultimoBom = null;
  function efetivadas() {
    let d;
    try { d = ler(); }
    catch (e) {
      console.error('[ponto-trocas] não li o arquivo das trocas (' + e.message + ')' + (_ultimoBom ? ' — vale o último retrato bom' : ' — sem retrato bom: a escala não é calculada'));
      if (_ultimoBom) return _ultimoBom;
      throw new Error('o arquivo das trocas de folga não pôde ser lido (' + e.message + ') — a escala não foi calculada');
    }
    _ultimoBom = d.solicitacoes.filter((s) => s.tipo === 'troca' && s.status === 'efetivada' && s.troca).map((s) => Object.assign({ id: s.id }, s.troca));
    return _ultimoBom;
  }

  const ehTrabalhoNormal = (p) => p && p.tipo === 'trabalho';
  const ehFolgaTrocavel = (p) => p && p.tipo === 'folga';   /* a folga da pessoa (rodízio ou cadastrada) — não domingo, feriado ou folga de todos */

  /* a folga trocável da pessoa na semana da data (a 2ª folga, além do domingo) */
  function folgasDaSemana(nome, data) { return semanaDe(data).filter((d) => d >= cfgEscala().vigencia && ehFolgaTrocavel(escala.programa(nome, d))); }

  /* quantos trabalham numa data na escala vigente */
  function trabalhando(data) { return (cfgEscala().funcionarios || []).filter((n) => { const p = escala.programa(n, data); return p && !E.NAO_TRABALHA.has(p.tipo); }).length; }

  /* dias seguidos de trabalho da pessoa, olhando da semana anterior à seguinte, com a troca simulada (trocas = { data: tipo }) */
  function maiorSequencia(nome, data, simulado) {
    const ini = somaDias(semanaDe(data)[0], -7);
    let seq = 0, maior = 0;
    for (let i = 0; i < 21; i++) {
      const d = somaDias(ini, i);
      const p = (simulado && d in simulado) ? { tipo: simulado[d] } : escala.programa(nome, d);
      const trabalha = p ? !E.NAO_TRABALHA.has(p.tipo) : false;
      seq = trabalha ? seq + 1 : 0; if (seq > maior) maior = seq;
    }
    return maior;
  }

  /* ═══ A VALIDAÇÃO de uma troca: S folga em D e trabalha em F; C trabalha em D e folga em F ═══ */
  async function validar(S, C, D, F, opc) {
    const motivos = [];
    const cfg = config(), ce = cfgEscala();
    const quando = agora();
    if (!cfg.habilitado) return { ok: false, motivos: ['As trocas de folga estão desligadas pela administração.'] };
    if (!dataValida(D) || !dataValida(F)) return { ok: false, motivos: ['Data inválida.'] };
    if (!nomeNaEscala(S) || !nomeNaEscala(C)) return { ok: false, motivos: ['Funcionário fora da escala 5x2.'] };
    if (mesmo(S, C)) return { ok: false, motivos: ['Escolha um colega.'] };
    if (D < ce.vigencia || F < ce.vigencia) motivos.push('Data anterior à escala 5x2.');
    if (semanaDe(D)[0] !== semanaDe(F)[0]) motivos.push('As duas datas precisam ser da mesma semana (seg a dom) — assim cada um mantém as duas folgas da semana.');
    if (cfg.pares && cfg.pares[nomeNaEscala(S)] && !cfg.pares[nomeNaEscala(S)].some((x) => mesmo(x, C))) motivos.push(nomeNaEscala(C) + ' não está configurado pra trocar com ' + nomeNaEscala(S) + '.');
    for (const d of [D, F]) if ((cfg.datas_bloqueadas || []).includes(d)) motivos.push(dia(d) + ': data bloqueada pela administração.');
    /* a escala de cada um nas duas datas (a vigente — com as trocas já efetivadas) */
    const pSD = escala.programa(S, D), pSF = escala.programa(S, F), pCD = escala.programa(C, D), pCF = escala.programa(C, F);
    if (!ehTrabalhoNormal(pSD)) motivos.push('Em ' + dia(D) + ' você não está num expediente normal (' + (pSD ? pSD.rotulo : 'sem escala') + ').');
    if (!ehFolgaTrocavel(pSF)) motivos.push('Em ' + dia(F) + ' você não está de folga (' + (pSF ? pSF.rotulo : 'sem escala') + ').');
    if (!ehFolgaTrocavel(pCD)) motivos.push('Em ' + dia(D) + ' ' + nomeNaEscala(C) + ' não está de folga (' + (pCD ? pCD.rotulo : 'sem escala') + ').');
    if (!ehTrabalhoNormal(pCF)) motivos.push('Em ' + dia(F) + ' ' + nomeNaEscala(C) + ' não está num expediente normal (' + (pCF ? pCF.rotulo : 'sem escala') + ').');
    if (ehTrabalhoNormal(pSD) && ehTrabalhoNormal(pCF) && (pSD.esperado_min !== pCF.esperado_min || pSD.intervalo_min !== pCF.intervalo_min))
      motivos.push('Os dois dias não têm a mesma jornada — a troca mudaria a carga da semana.');
    /* o prazo: até o início da primeira jornada afetada (o dono: "desde que a primeira jornada afetada ainda não tenha começado") */
    const primeira = [D, F].sort()[0];
    const ent = (pSD && pSD.previsto && pSD.previsto.entrada) || ce.entrada;
    if (quando >= inicioJornada(primeira, ent)) motivos.push('A jornada de ' + dia(primeira) + ' já começou (ou a data já passou) — não dá mais pra trocar.');
    if (cfg.antecedencia_min_horas > 0 && inicioJornada(primeira, ent) - quando < cfg.antecedencia_min_horas * 3600000) motivos.push('A administração pede pelo menos ' + cfg.antecedencia_min_horas + ' h de antecedência.');
    /* a cobertura: a troca mantém quantos trabalham em cada dia (um sai, outro entra) — e o dia não pode ficar abaixo do mínimo */
    for (const d of [D, F]) {
      const n = trabalhando(d), dow = new Date(d + 'T12:00:00Z').getUTCDay();
      const min = Math.max(Number((cfg.cobertura_min || {})[dow]) || 0, Number(cfg.minimo_absoluto) || 0);
      if (n < min) motivos.push(dia(d) + ': ficariam ' + n + ' trabalhando — o mínimo do dia é ' + min + '.');
    }
    /* dias seguidos de trabalho (com a semana anterior e a seguinte) */
    const lim = Number(cfg.max_dias_seguidos) || 6;
    const seqS = maiorSequencia(S, D, { [D]: 'folga', [F]: 'trabalho' }), seqC = maiorSequencia(C, D, { [D]: 'trabalho', [F]: 'folga' });
    if (seqS > lim) motivos.push('Você ficaria ' + seqS + ' dias seguidos trabalhando (o limite é ' + lim + ').');
    if (seqC > lim) motivos.push(nomeNaEscala(C) + ' ficaria ' + seqC + ' dias seguidos trabalhando (o limite é ' + lim + ').');
    /* batidas e lançamentos (férias, atestado, folga, feriado lançado) nas duas datas, dos dois */
    if (!(opc && opc.semRegistros)) {
      let r;
      try { r = await registros([nomeNaEscala(S), nomeNaEscala(C)], [D, F]); }
      catch (e) { return { ok: false, motivos: ['Não consegui conferir as batidas e os lançamentos agora (' + String(e.message || e).slice(0, 80) + ') — tente de novo.'], incerto: true }; }
      for (const b of (r.batidas || [])) motivos.push(dia(b.data) + ': ' + nomeNaEscala(b.nome) + ' já tem batida registrada.');
      for (const l of (r.lancamentos || [])) motivos.push(dia(l.data) + ': ' + nomeNaEscala(l.nome) + ' tem ' + (l.tipo || 'lançamento') + ' lançado.');
    }
    const alta = (cfg.alta_demanda || []).some((p) => p && [D, F].some((d) => d >= p.inicio && d <= p.fim));
    return { ok: !motivos.length, motivos, alta_demanda: alta };
  }

  /* as opções de quem quer folgar em D: a folga dele na semana e os colegas elegíveis (com a prévia de cada um) */
  async function opcoes(nome, D) {
    const S = nomeNaEscala(nome);
    if (!S) return { ok: false, erro: 'Você não está na escala 5x2.' };
    if (!config().habilitado) return { ok: false, erro: 'As trocas de folga estão desligadas pela administração.' };
    if (!dataValida(D)) return { ok: false, erro: 'Escolha a data.' };
    const pSD = escala.programa(S, D);
    if (!ehTrabalhoNormal(pSD)) return { ok: true, data: D, candidatos: [], sem_troca: 'Em ' + dia(D) + ' você não está num expediente normal (' + (pSD ? pSD.rotulo : 'sem escala') + ') — escolha um dia em que você trabalha.' };
    const fs_ = folgasDaSemana(S, D);
    if (!fs_.length) return { ok: true, data: D, candidatos: [], sem_troca: 'Você não tem uma folga trocável nesta semana.', pode_ausencia: true };
    const candidatos = [], bloqueados = [];
    for (const F of fs_) {
      for (const C of cfgEscala().funcionarios) {
        if (mesmo(C, S)) continue;
        const pCD = escala.programa(C, D), pCF = escala.programa(C, F);
        if (!ehFolgaTrocavel(pCD) || !ehTrabalhoNormal(pCF)) continue;
        const v = await validar(S, C, D, F);
        if (v.ok) candidatos.push({ nome: C, folga_atual: F, nova_folga: D, previsto: pSD.previsto, alta_demanda: v.alta_demanda });
        else bloqueados.push({ nome: C, motivos: v.motivos });
      }
    }
    return { ok: true, data: D, folgas_da_semana: fs_, candidatos, bloqueados,
      sem_troca: candidatos.length ? null : 'Não encontramos um funcionário disponível para substituí-lo nesta data sem comprometer a escala da empresa.',
      pode_ausencia: !candidatos.length };
  }

  const novoId = () => 'T' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString('hex').toUpperCase();
  const evento = (s, ev, por, extra) => { (s.historico = s.historico || []).push(Object.assign({ em: new Date(agora()).toISOString(), evento: ev, por: por || null }, extra || {})); };
  const prazoDe = (datas, ent) => new Date(inicioJornada(datas.slice().sort()[0], ent || cfgEscala().entrada)).toISOString();

  /* pendentes que passaram do prazo viram expiradas (gravado na próxima operação) */
  function expirar(d) {
    let mudou = false; const t = agora();
    for (const s of d.solicitacoes) if (s.status === 'pendente' && s.prazo && t >= Date.parse(s.prazo)) { s.status = 'expirada'; evento(s, 'expirada', 'sistema'); mudou = true; }
    return mudou;
  }

  async function solicitar(nome, D, com, obs) {
    const S = nomeNaEscala(nome);
    const op = await opcoes(nome, D);
    if (!op.ok) return op;
    if (!op.candidatos.length) return { ok: false, erro: op.sem_troca || 'Ninguém pode trocar com você nesta data.', pode_ausencia: true };
    const alvo = com === 'todos' ? op.candidatos : op.candidatos.filter((c) => mesmo(c.nome, com));
    if (!alvo.length) return { ok: false, erro: (com ? nomeNaEscala(com) || com : 'O colega') + ' não pode trocar com você nesta data.', candidatos: op.candidatos.map((c) => c.nome) };
    const F = alvo[0].folga_atual;
    return emFila(() => {
      const d = ler(); expirar(d);
      /* a mesma solicitação já aberta (clique duplo): devolve a que existe */
      const igual = d.solicitacoes.find((s) => s.tipo === 'troca' && s.status === 'pendente' && mesmo(s.solicitante, S) && s.data_folga === D && s.data_trabalho === F);
      if (igual) {
        /* Codex #1332: só é "a mesma" se convidou as mesmas pessoas; senão não finge que enviou — pede pra cancelar a aberta antes */
        const mesmos = !!igual.aberta === (com === 'todos') && igual.convidados.length === alvo.length && alvo.every((c) => igual.convidados.some((n) => mesmo(n, c.nome)));
        if (mesmos) return { ok: true, solicitacao: visao(igual, S), repetida: true };
        return { ok: false, erro: 'Você já tem um pedido aberto para estas datas, enviado a ' + igual.convidados.join(', ') + '. Cancele esse pedido antes de enviar a outra pessoa.' };
      }
      const cfg = config();
      if (cfg.limite_por_mes > 0 && noMes(d, S, D, null, ['pendente', 'pendente_admin', 'efetivada']) >= cfg.limite_por_mes) return { ok: false, erro: 'A administração limitou a ' + cfg.limite_por_mes + ' troca(s) por mês.' };
      const s = { id: novoId(), tipo: 'troca', solicitante: S, convidados: alvo.map((c) => c.nome), aberta: com === 'todos',
        data_folga: D, data_trabalho: F, obs: obs ? String(obs).slice(0, 200) : null, status: 'pendente',
        criada_em: new Date(agora()).toISOString(), prazo: prazoDe([D, F], (escala.programa(S, D).previsto || {}).entrada), versao_regras: VERSAO_REGRAS,
        escala_antes: snapshot([S].concat(alvo.map((c) => c.nome)), [D, F]), recusas: [] };
      evento(s, 'solicitada', S, { convidados: s.convidados });
      d.solicitacoes.push(s); gravar(d);
      return { ok: true, solicitacao: visao(s, S) };
    });
  }

  /* quantas trocas a pessoa (solicitante) tem no mês da data — pro limite por mês, quando a administração liga (Codex #1332: as que
     esperam a administração contam; e a aprovação confere de novo, só com as efetivadas) */
  function noMes(d, S, D, ignorarId, status) {
    const mes = D.slice(0, 7);
    return d.solicitacoes.filter((x) => x.id !== ignorarId && x.tipo === 'troca' && mesmo(x.solicitante, S) && x.data_folga && x.data_folga.slice(0, 7) === mes && status.includes(x.status)).length;
  }

  /* a escala original de quem e quando (pra auditoria e pra achar mudança posterior) */
  function snapshot(nomes, datas) {
    const o = {}; for (const n of nomes) { o[n] = {}; for (const dt of datas) { const p = escala.programa(n, dt); o[n][dt] = p ? { tipo: p.tipo, rotulo: p.rotulo, esperado_min: p.esperado_min } : null; } }
    return o;
  }

  async function responder(nome, id, aceitar) {
    const quem = nomeNaEscala(nome);
    if (!quem) return { ok: false, erro: 'Você não está na escala 5x2.' };
    /* 1º a validação com os dados de agora (fora da fila — consulta o banco); depois, na fila, confere que nada mudou e grava */
    let s0; try { s0 = ler().solicitacoes.find((x) => x.id === id); } catch (e) { return { ok: false, erro: 'Não consegui ler as trocas: ' + e.message }; }
    if (!s0) return { ok: false, erro: 'Solicitação não encontrada.' };
    let v = null;
    if (aceitar && s0.status === 'pendente') {
      if (s0.tipo === 'troca') v = await validar(s0.solicitante, quem, s0.data_folga, s0.data_trabalho);
      else if (s0.tipo === 'reversao') v = await validarReversao(s0, quem);
    }
    return emFila(() => {
      const d = ler(); const mudouExp = expirar(d);
      const s = d.solicitacoes.find((x) => x.id === id);
      if (!s) return { ok: false, erro: 'Solicitação não encontrada.' };
      /* o clique duplicado: já efetivada por ESTA pessoa — responde o mesmo, sem refazer */
      if (s.status === 'efetivada' && s.aceito_por && mesmo(s.aceito_por, quem)) return { ok: true, efetivada: true, repetida: true, solicitacao: visao(s, quem) };
      if (s.status !== 'pendente') { if (mudouExp) gravar(d); return { ok: false, erro: 'Esta solicitação não está mais pendente (' + (STATUS[s.status] || s.status) + ').', status: s.status }; }
      if (!(s.convidados || []).some((c) => mesmo(c, quem))) return { ok: false, erro: 'Esta solicitação não é pra você.' };
      if (!aceitar) {
        s.convidados = s.convidados.filter((c) => !mesmo(c, quem)); s.recusas = (s.recusas || []).concat([quem]);
        evento(s, 'recusada', quem);
        if (!s.convidados.length) s.status = 'recusada';
        gravar(d);
        return { ok: true, recusada: true, solicitacao: visao(s, quem) };
      }
      if (!v || v.incerto) return { ok: false, erro: (v && v.motivos[0]) || 'Não consegui validar agora — tente de novo.' };
      if (!v.ok) { s.status = 'bloqueada'; s.bloqueio = v.motivos; evento(s, 'bloqueada', 'sistema', { motivos: v.motivos, por_aceite_de: quem }); gravar(d); return { ok: false, bloqueada: true, erro: 'A troca não pôde ser feita: ' + v.motivos.join(' '), motivos: v.motivos }; }
      if (s.tipo === 'reversao') return efetivarReversao(d, s, quem);
      /* depois da validação, outra troca pode ter sido efetivada na fila: a escala de agora tem que ser a mesma da validação */
      if (!escalaAindaServe(s, quem)) return bloquearPorMudanca(d, s);
      const cfg = config();
      s.aceito_por = quem; s.aceito_em = new Date(agora()).toISOString();
      s.validacao = { ok: true, em: s.aceito_em, versao_regras: VERSAO_REGRAS };
      evento(s, 'aceita', quem);
      if (cfg.aprovacao_manual || !cfg.autorizacao_automatica || v.alta_demanda) {
        s.status = 'pendente_admin'; s.motivo_admin = v.alta_demanda ? 'período de alta demanda' : 'aprovação manual ligada';
        evento(s, 'enviada_admin', 'sistema', { motivo: s.motivo_admin });
        gravar(d);
        return { ok: true, pendente_admin: true, solicitacao: visao(s, quem) };
      }
      return efetivar(d, s, quem, 'automática (política da empresa: troca regular validada pelo sistema)');
    });
  }

  /* a escala de AGORA (dentro da fila) ainda é a que a troca pressupõe: S trabalha em D e folga em F; C o contrário. Conferido no
     aceite E na aprovação do admin (Codex #1332: duas aprovações seguidas do mesmo par — a 2ª desfazia a 1ª) */
  function escalaAindaServe(s, quem) {
    const agoraSnap = snapshot([s.solicitante, quem], [s.data_folga, s.data_trabalho]);
    const esperado = { [s.solicitante]: { [s.data_folga]: 'trabalho', [s.data_trabalho]: 'folga' }, [quem]: { [s.data_folga]: 'folga', [s.data_trabalho]: 'trabalho' } };
    for (const n of Object.keys(esperado)) for (const dt of Object.keys(esperado[n])) if (!agoraSnap[n][dt] || agoraSnap[n][dt].tipo !== esperado[n][dt]) return false;
    return true;
  }
  function bloquearPorMudanca(d, s) {
    s.status = 'bloqueada'; s.bloqueio = ['A escala mudou enquanto a troca era confirmada — confira as datas e peça de novo.']; evento(s, 'bloqueada', 'sistema', { motivos: s.bloqueio }); gravar(d);
    return { ok: false, bloqueada: true, erro: s.bloqueio[0] };
  }

  /* a efetivação: as quatro mudanças (S e C nas duas datas) são UM registro gravado de uma vez — ou tudo, ou nada */
  function efetivar(d, s, quem, autorizacao) {
    const antes = snapshot([s.solicitante, quem], [s.data_folga, s.data_trabalho]);
    s.status = 'efetivada'; s.efetivada_em = new Date(agora()).toISOString(); s.autorizacao = autorizacao;
    /* `seq`: a ORDEM das efetivações (duas no mesmo milissegundo empatariam pela hora) — a escala aplica nessa ordem */
    const seq = 1 + Math.max(0, ...d.solicitacoes.filter((x) => x.troca && Number.isInteger(x.troca.seq)).map((x) => x.troca.seq));
    s.troca = { a: s.solicitante, b: quem, datas: [s.data_folga, s.data_trabalho], efetivada_em: s.efetivada_em, seq };
    s.escala_original = antes;
    evento(s, 'efetivada', 'sistema', { autorizacao });
    /* as outras pendentes que dependiam dessas datas pra essas pessoas ficam incompatíveis: encerradas, com o motivo */
    for (const o of d.solicitacoes) {
      if (o === s || !['pendente', 'pendente_admin'].includes(o.status) || o.tipo === 'ausencia') continue;   /* (Codex #1332: e as que esperam a administração) */
      const pessoas = [o.solicitante].concat(o.convidados || []);
      const datas = [o.data_folga, o.data_trabalho].filter(Boolean);
      if (pessoas.some((p) => mesmo(p, s.solicitante) || mesmo(p, quem)) && datas.some((dt) => s.troca.datas.includes(dt))) {
        o.status = 'encerrada'; evento(o, 'encerrada', 'sistema', { motivo: 'a troca ' + s.id + ' ocupou a data' });
      }
    }
    try { gravar(d); }
    catch (e) { _cache = null; return { ok: false, erro: 'Não consegui gravar a troca — nada mudou. Tente de novo. (' + e.message + ')' }; }
    return { ok: true, efetivada: true, mensagem: 'TROCA REALIZADA COM SUCESSO! Sua escala foi atualizada automaticamente. Confira suas novas datas de trabalho e folga.', solicitacao: visao(s, quem) };
  }

  async function cancelar(nome, id) {
    const quem = nomeNaEscala(nome);
    return emFila(() => {
      const d = ler(); expirar(d);
      const s = d.solicitacoes.find((x) => x.id === id);
      if (!s) return { ok: false, erro: 'Solicitação não encontrada.' };
      if (!mesmo(s.solicitante, quem)) return { ok: false, erro: 'Só quem pediu pode cancelar.' };
      if (s.status === 'efetivada') return { ok: false, erro: 'A troca já foi efetivada — ninguém desfaz sozinho. Use "Solicitar reversão da troca".' };
      if (s.status !== 'pendente') return { ok: false, erro: 'Esta solicitação não está mais pendente (' + (STATUS[s.status] || s.status) + ').' };
      s.status = 'cancelada'; evento(s, 'cancelada', quem); gravar(d);
      return { ok: true, solicitacao: visao(s, quem) };
    });
  }

  /* ═══ A REVERSÃO: os dois concordam em voltar à escala de antes ═══ */
  async function pedirReversao(nome, id) {
    const quem = nomeNaEscala(nome);
    return emFila(() => {
      const d = ler(); expirar(d);
      const t = d.solicitacoes.find((x) => x.id === id);
      if (!t || t.status !== 'efetivada' || !t.troca) return { ok: false, erro: 'Troca efetivada não encontrada.' };
      if (!mesmo(t.troca.a, quem) && !mesmo(t.troca.b, quem)) return { ok: false, erro: 'Esta troca não é sua.' };
      const outro = mesmo(t.troca.a, quem) ? t.troca.b : t.troca.a;
      if (d.solicitacoes.some((x) => x.tipo === 'reversao' && x.ref === id && x.status === 'pendente')) return { ok: false, erro: 'A reversão desta troca já foi pedida.' };
      const r = { id: novoId(), tipo: 'reversao', ref: id, troca_ref: { a: t.troca.a, b: t.troca.b }, solicitante: quem, convidados: [outro], data_folga: t.troca.datas[0], data_trabalho: t.troca.datas[1],
        status: 'pendente', criada_em: new Date(agora()).toISOString(), prazo: prazoDe(t.troca.datas), versao_regras: VERSAO_REGRAS };
      evento(r, 'reversao_solicitada', quem); d.solicitacoes.push(r); gravar(d);
      return { ok: true, solicitacao: visao(r, quem) };
    });
  }
  async function validarReversao(r, quem) {
    const motivos = [];
    if (agora() >= Date.parse(r.prazo)) motivos.push('A jornada de ' + dia([r.data_folga, r.data_trabalho].sort()[0]) + ' já começou — a troca não pode mais ser revertida.');
    let reg;
    try { reg = await registros([r.solicitante, quem], [r.data_folga, r.data_trabalho]); }
    catch (e) { return { ok: false, incerto: true, motivos: ['Não consegui conferir as batidas agora — tente de novo.'] }; }
    for (const b of (reg.batidas || [])) motivos.push(dia(b.data) + ': ' + b.nome + ' já tem batida registrada.');
    for (const l of (reg.lancamentos || [])) motivos.push(dia(l.data) + ': ' + l.nome + ' tem ' + (l.tipo || 'lançamento') + ' lançado.');
    return { ok: !motivos.length, motivos };
  }
  const ordem = (tr) => (Number.isInteger(tr.seq) ? tr.seq : 0);   /* a ordem em que foram efetivadas */
  function efetivarReversao(d, r, quem, peloAdmin) {
    const t = d.solicitacoes.find((x) => x.id === r.ref);
    if (!t || t.status !== 'efetivada') { r.status = 'bloqueada'; r.bloqueio = ['A troca não está mais efetivada.']; gravar(d); return { ok: false, erro: r.bloqueio[0] }; }
    /* outra troca efetivada depois desta nas mesmas datas: reverter desmontaria a de depois — vai pra administração; a administração
       só conclui quando a de depois for desfeita (Codex #1332: antes, a reversão aceita ficava num estado sem saída) */
    const depois = d.solicitacoes.filter((x) => x !== t && x.status === 'efetivada' && x.troca && ordem(x.troca) > ordem(t.troca) && x.troca.datas.some((dt) => t.troca.datas.includes(dt)));
    if (depois.length) {
      if (peloAdmin) return { ok: false, erro: 'Há outra troca efetivada depois nas mesmas datas (' + depois.map((x) => x.id + ': ' + x.troca.a + ' ⇄ ' + x.troca.b).join('; ') + ') — reverta-a primeiro e aprove esta de novo.' };
      r.status = 'pendente_admin'; r.aceito_por = quem; r.aceito_em = new Date(agora()).toISOString(); r.motivo_admin = 'há outra troca efetivada depois nas mesmas datas';
      evento(r, 'aceita', quem); evento(r, 'enviada_admin', 'sistema', { motivo: r.motivo_admin }); gravar(d);
      return { ok: true, pendente_admin: true, solicitacao: visao(r, quem) };
    }
    r.status = 'efetivada'; r.aceito_por = r.aceito_por || quem; r.aceito_em = r.aceito_em || new Date(agora()).toISOString(); r.efetivada_em = new Date(agora()).toISOString();
    t.status = 'revertida'; t.revertida_em = r.efetivada_em; t.revertida_por = r.id;
    evento(r, 'efetivada', 'sistema', { reverteu: t.id }); evento(t, 'revertida', 'sistema', { por: r.id, concordaram: [r.solicitante, quem] });
    try { gravar(d); } catch (e) { _cache = null; return { ok: false, erro: 'Não consegui gravar — nada mudou. Tente de novo.' }; }
    return { ok: true, efetivada: true, mensagem: 'REVERSÃO REALIZADA. A escala voltou a ser a de antes da troca.', solicitacao: visao(r, quem) };
  }

  /* ═══ A AUSÊNCIA EXCEPCIONAL: sem substituto, vai pra administração (não muda a escala, não gera débito nem desconto) ═══ */
  async function ausencia(nome, D, obs) {
    const S = nomeNaEscala(nome);
    if (!S) return { ok: false, erro: 'Você não está na escala 5x2.' };
    if (!dataValida(D)) return { ok: false, erro: 'Escolha a data.' };
    return emFila(() => {
      const d = ler();
      const igual = d.solicitacoes.find((s) => s.tipo === 'ausencia' && s.status === 'pendente_admin' && mesmo(s.solicitante, S) && s.data_folga === D);
      if (igual) return { ok: true, solicitacao: visao(igual, S), repetida: true };
      const s = { id: novoId(), tipo: 'ausencia', solicitante: S, convidados: [], data_folga: D, obs: obs ? String(obs).slice(0, 300) : null,
        status: 'pendente_admin', criada_em: new Date(agora()).toISOString(), versao_regras: VERSAO_REGRAS };
      evento(s, 'ausencia_solicitada', S); d.solicitacoes.push(s); gravar(d);
      return { ok: true, solicitacao: visao(s, S) };
    });
  }

  /* ═══ ADMIN ═══ */
  async function adminDecidir(id, acao, nota, quemAdmin) {
    let s0; try { s0 = ler().solicitacoes.find((x) => x.id === id); } catch (e) { return { ok: false, erro: e.message }; }
    if (!s0) return { ok: false, erro: 'Solicitação não encontrada.' };
    let v = null;
    if (acao === 'aprovar' && s0.tipo === 'troca' && s0.status === 'pendente_admin') v = await validar(s0.solicitante, s0.aceito_por, s0.data_folga, s0.data_trabalho);
    if (acao === 'aprovar' && s0.tipo === 'reversao' && s0.status === 'pendente_admin') v = await validarReversao(s0, s0.aceito_por || (s0.convidados || [])[0]);
    return emFila(() => {
      const d = ler(); const s = d.solicitacoes.find((x) => x.id === id);
      if (!s) return { ok: false, erro: 'Solicitação não encontrada.' };
      if (acao === 'aprovar' && s.tipo === 'reversao') {   /* (Codex #1332: a reversão que esperava a administração tem saída) */
        if (s.status !== 'pendente_admin') return { ok: false, erro: 'Esta reversão não está aguardando a administração.' };
        if (!v || !v.ok) { evento(s, 'aprovacao_recusada_validacao', quemAdmin || 'admin', { motivos: v ? v.motivos : [] }); gravar(d); return { ok: false, erro: 'Não passou na validação agora: ' + (v ? v.motivos.join(' ') : '') }; }
        const r = efetivarReversao(d, s, s.aceito_por || (s.convidados || [])[0], true);
        if (r.ok) { const dd = ler(); const ss = dd.solicitacoes.find((x) => x.id === id); if (ss) { evento(ss, 'aprovada_admin', quemAdmin || 'admin', { nota: nota || null }); gravar(dd); } }
        return r;
      }
      if (acao === 'aprovar') {
        if (s.status !== 'pendente_admin' || s.tipo !== 'troca') return { ok: false, erro: 'Só troca aguardando a administração pode ser aprovada aqui.' };
        if (!v || !v.ok) { evento(s, 'aprovacao_recusada_validacao', quemAdmin || 'admin', { motivos: v ? v.motivos : [] }); gravar(d); return { ok: false, erro: 'Não passou na validação agora: ' + (v ? v.motivos.join(' ') : '') }; }
        if (!escalaAindaServe(s, s.aceito_por)) return bloquearPorMudanca(d, s);   /* Codex #1332: a escala de agora, dentro da fila */
        const lim = config().limite_por_mes;
        if (lim > 0 && noMes(d, s.solicitante, s.data_folga, s.id, ['efetivada']) >= lim) return { ok: false, erro: 'O limite de ' + lim + ' troca(s) por mês deste funcionário já foi atingido.' };   /* (Codex #1332) */
        evento(s, 'aprovada_admin', quemAdmin || 'admin', { nota: nota || null });
        return efetivar(d, s, s.aceito_por, 'manual (administração)' + (nota ? ': ' + String(nota).slice(0, 200) : ''));
      }
      if (acao === 'recusar') {
        if (!['pendente_admin', 'pendente'].includes(s.status)) return { ok: false, erro: 'Nada pendente nesta solicitação.' };
        s.status = s.tipo === 'ausencia' ? 'analisada' : 'recusada'; evento(s, 'recusada_admin', quemAdmin || 'admin', { nota: nota || null }); gravar(d); return { ok: true };
      }
      if (acao === 'analisada') { s.status = s.status === 'pendente_admin' ? 'analisada' : s.status; evento(s, 'analisada', quemAdmin || 'admin', { nota: nota || null }); s.nota_admin = nota || s.nota_admin || null; gravar(d); return { ok: true }; }
      return { ok: false, erro: 'Ação desconhecida.' };
    });
  }
  async function salvarConfig(novo, quemAdmin) {
    const ok = {};
    const bool = (k) => { if (k in novo) ok[k] = !!novo[k]; };
    ['habilitado', 'autorizacao_automatica', 'aprovacao_manual', 'notificar_admin_so_excecoes'].forEach(bool);
    for (const k of ['minimo_absoluto', 'max_dias_seguidos', 'antecedencia_min_horas', 'limite_por_mes']) if (k in novo) { const n = Number(novo[k]); if (!Number.isInteger(n) || n < 0 || n > 999) return { ok: false, erro: k + ' inválido' }; ok[k] = n; }
    if ('cobertura_min' in novo) { const c = {}; for (let i = 0; i < 7; i++) { const n = Number((novo.cobertura_min || {})[i]); if (!Number.isInteger(n) || n < 0 || n > 99) return { ok: false, erro: 'cobertura inválida' }; c[i] = n; } ok.cobertura_min = c; }
    if ('datas_bloqueadas' in novo) { const l = (novo.datas_bloqueadas || []).filter(dataValida); ok.datas_bloqueadas = Array.from(new Set(l)).sort(); }
    if ('alta_demanda' in novo) ok.alta_demanda = (novo.alta_demanda || []).filter((p) => p && dataValida(p.inicio) && dataValida(p.fim) && p.fim >= p.inicio).map((p) => ({ inicio: p.inicio, fim: p.fim }));
    if ('pares' in novo) ok.pares = novo.pares && typeof novo.pares === 'object' ? novo.pares : null;
    return emFila(() => {
      const d = ler(); d.config = Object.assign({}, d.config || {}, ok);
      (d.config_historico = d.config_historico || []).push({ em: new Date(agora()).toISOString(), por: quemAdmin || 'admin', mudou: Object.keys(ok) });
      gravar(d); return { ok: true, config: Object.assign({}, CONFIG_PADRAO, d.config) };
    });
  }

  /* conflito de uma troca efetivada com mudança posterior da escala ORIGINAL (o admin mudou o calendário depois): a escala de antes
     da troca, gravada na efetivação, não bate mais com a original de agora — avisa, sem cancelar nem sobrescrever */
  function conflito(s) {
    if (s.status !== 'efetivada' || !s.troca || !s.escala_original || s.tipo !== 'troca') return null;
    const dif = [];
    for (const n of Object.keys(s.escala_original)) for (const dt of Object.keys(s.escala_original[n])) {
      const era = s.escala_original[n][dt]; const base = escala.programaBase(n, dt);
      /* (a escala que a troca viu podia já ter outras trocas: compara só quando a de então era a original) */
      if (era && base && era.tipo !== base.tipo && !(era.rotulo || '').includes('troca com')) dif.push(dia(dt) + ' (' + n + '): era ' + era.rotulo + ', agora ' + base.rotulo);
    }
    return dif.length ? 'A escala foi alterada depois da troca: ' + dif.join('; ') + '. A troca continua valendo — a administração confere.' : null;
  }

  /* o que o funcionário (ou o admin) vê de uma solicitação */
  function visao(s, quem) {
    const eu = quem ? E.chaveNome(quem) : null;
    const out = Object.assign({}, s, { status_rotulo: STATUS[s.status] || s.status, conflito: conflito(s) });
    if (eu) {
      out.sou_solicitante = E.chaveNome(s.solicitante) === eu;
      out.sou_convidado = (s.convidados || []).some((c) => E.chaveNome(c) === eu);
      out.posso_aceitar = s.status === 'pendente' && out.sou_convidado && !out.sou_solicitante;
      out.posso_cancelar = s.status === 'pendente' && out.sou_solicitante;
      out.posso_reverter = s.tipo === 'troca' && s.status === 'efetivada' && s.troca && [s.troca.a, s.troca.b].some((n) => E.chaveNome(n) === eu) && agora() < Date.parse(s.prazo || 0);
    }
    if (s.tipo === 'troca' && (s.data_folga && s.data_trabalho)) out.resumo = { folga_nova_do_solicitante: dia(s.data_folga), trabalha_o_solicitante: dia(s.data_trabalho) };
    /* Codex #1332: o que a solicitação faz com a escala DE QUEM OLHA — a data em que passa a trabalhar e a em que passa a folgar.
       Troca: o solicitante folga em data_folga e trabalha em data_trabalho; o convidado, o contrário. Reversão: devolve a de antes —
       o `a` da troca original volta a trabalhar em data_folga (datas[0]) e a folgar em data_trabalho; o `b`, o contrário */
    if (eu && s.data_folga && s.data_trabalho && (s.tipo === 'troca' || s.tipo === 'reversao')) {
      let trabalhaEm;
      if (s.tipo === 'troca') trabalhaEm = out.sou_solicitante ? s.data_trabalho : s.data_folga;
      else { const ref = s.troca_ref || {}; trabalhaEm = E.chaveNome(ref.a) === eu ? s.data_folga : s.data_trabalho; }
      out.minha_trabalho = trabalhaEm; out.minha_folga = trabalhaEm === s.data_folga ? s.data_trabalho : s.data_folga;
    }
    return out;
  }

  /* as listas: a do funcionário (as dele) e a do admin (todas, com filtros) — as expiradas viram expiradas aqui */
  async function lista(filtro) {
    return emFila(() => {
      const d = ler(); if (expirar(d)) gravar(d);
      let l = d.solicitacoes.slice();
      const f = filtro || {};
      if (f.nome) { const k = E.chaveNome(f.nome); l = l.filter((s) => E.chaveNome(s.solicitante) === k || (s.convidados || []).some((c) => E.chaveNome(c) === k) || (s.recusas || []).some((c) => E.chaveNome(c) === k) || (s.aceito_por && E.chaveNome(s.aceito_por) === k)); }
      if (f.status) l = l.filter((s) => s.status === f.status);
      /* (Codex #1332: o período vale pras DUAS datas da troca — a que atravessa o mês aparece nos dois) */
      if (f.inicio || f.fim) l = l.filter((s) => [s.data_folga, s.data_trabalho].filter(Boolean).some((dt) => (!f.inicio || dt >= f.inicio) && (!f.fim || dt <= f.fim)));
      l.sort((a, b) => String(b.criada_em).localeCompare(String(a.criada_em)));
      return l.map((s) => visao(s, f.quem || null));
    });
  }

  /* os próximos dias do funcionário (a escala vigente, com as trocas e as pendências) */
  function proximosDias(nome, desde, dias) {
    const S = nomeNaEscala(nome); if (!S) return [];
    let pend = []; try { pend = ler().solicitacoes.filter((s) => s.status === 'pendente' && [s.solicitante].concat(s.convidados || []).some((c) => mesmo(c, S))); } catch (e) { pend = []; }
    const out = [];
    for (let i = 0; i < (dias || 56); i++) {
      const dt = somaDias(desde, i); const p = escala.programa(S, dt); if (!p) continue;
      const pd = pend.filter((s) => s.data_folga === dt || s.data_trabalho === dt).map((s) => s.id);
      out.push({ data: dt, dow: new Date(dt + 'T12:00:00Z').getUTCDay(), tipo: p.tipo, rotulo: p.rotulo, cor: p.cor, previsto: p.previsto, troca: p.troca || null, pendente: pd.length ? pd : null });
    }
    return out;
  }

  return { config, salvarConfig, efetivadas, validar, opcoes, solicitar, responder, cancelar, pedirReversao, ausencia, adminDecidir, lista, proximosDias, nomeNaEscala, visao, conflito };
}

module.exports = { criar, semanaDe, STATUS, CONFIG_PADRAO, VERSAO_REGRAS, inicioJornada };
