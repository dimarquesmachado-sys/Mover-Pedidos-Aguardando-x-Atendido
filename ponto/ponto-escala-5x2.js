'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   PONTO — A ESCALA 5x2 (15/12/2026, o dono: "Vai subir uma nova escala aí que vai passar a valer a partir de amanhã").
   Documento do dono: "ATUALIZAÇÃO DO SISTEMA DE PONTO ELETRÔNICO — IMPLEMENTAÇÃO DA NOVA ESCALA 5x2 — VIGÊNCIA A PARTIR DE
   16/12/2026". Esta peça diz, pra cada funcionário e cada data, O QUE ESTAVA PROGRAMADO — e apura o dia a partir disso:

   · VIGÊNCIA: só vale de `vigencia` (16/12/2026) em diante e só pros funcionários da lista (Adriano, Lucas, Ygor). Antes da
     vigência, ou pra quem não está na lista, devolve null e o cálculo de sempre (ponto/index.js › agregar) segue intacto —
     "Não alterar, excluir ou recalcular indevidamente registros anteriores à vigência da nova escala."
   · JORNADA: 8h24 por dia = 504 min (10 h de permanência, 08h–18h, menos 1h36 = 96 min de almoço); 42 h por semana = 2.520 min
     — tudo em MINUTOS (o documento: "evitando interpretar 8h24 como 8,24 horas"). Parametrizável (`jornada_diaria_min`,
     `jornada_semanal_min`): a redução pra 40 h (a partir de 16/12/2027) é trocar o número, sem antecipar nada agora.
   · DOMINGO: folga de todos (DSR). SÁBADO: dia NORMAL pra quem está escalado — não vira hora extra por ser sábado.
   · RODÍZIO da 2ª folga, em ciclos de 3 semanas (ciclo 1: qua Adriano, qui Ygor, sáb Lucas · ciclo 2: qua Ygor, qui Lucas, sáb
     Adriano · ciclo 3: qua Lucas, qui Adriano, sáb Ygor), retomado na semana de 04/01/2027 pelo CICLO 2 e seguindo sozinho
     (não reinicia na virada do mês nem do ano). Conferido contra o calendário do documento de jan, fev e a 1ª semana de mar.
   · DEZEMBRO e as exceções: de 16/12 a 03/01 o calendário é o do documento, dia a dia (as exceções abaixo); 10/02 (Cinzas)
     também. Exceção cadastrada vale MAIS que o rodízio e que o feriado.
   · FERIADOS (empresa fechada): 25/12 Natal, 01/01 Confraternização, 19/02 aniversário de Taboão da Serra. NÃO são feriado:
     24/12, 31/12, 25/01 (aniversário de São Paulo — a empresa é de Taboão), segunda e terça de Carnaval, Cinzas.
   · ABONO do expediente especial (24/12, 31/12, 10/02): o dia exige só o trabalho combinado (ex.: 6 h) e o abono (2h24) aparece
     SEPARADO das horas trabalhadas — sem crédito em dobro, sem saldo positivo, e sem apagar atraso a mais (entrar 10h30
     quando o combinado era 10h continua devendo os 30 min).

   A administração muda tudo isso sem mexer em código: a configuração fica em disco (`arquivo`), com histórico de cada
   alteração (`historico`). Sem arquivo, vale o padrão abaixo (o documento do dono).
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');

const COR = { trabalho: 'branco', especial: 'amarelo', folga: 'verde', folga_semanal: 'verde', dsr: 'laranja', feriado: 'laranja' };
const ROTULO = { trabalho: 'Expediente normal', especial: 'Expediente especial', folga: 'Folga', folga_semanal: 'Folga semanal', dsr: 'Descanso (domingo)', feriado: 'Feriado' };
const NAO_TRABALHA = new Set(['folga', 'folga_semanal', 'dsr', 'feriado']);
const TIPOS_EXCECAO = ['folga', 'folga_semanal', 'feriado', 'trabalho', 'especial'];

/* o documento do dono (15/12/2026) */
const esp = (quem, entrada, saida, almoco_ini, almoco_fim, trabalho_min, abono_min) =>
  ({ quem, tipo: 'especial', entrada, saida, almoco_ini, almoco_fim, trabalho_min, abono_min });
const PADRAO = {
  vigencia: '2026-12-16',
  funcionarios: ['Adriano', 'Lucas', 'Ygor'],
  jornada_diaria_min: 504,
  jornada_semanal_min: 2520,
  intervalo_min: 96,
  entrada: '08:00',
  saida: '18:00',
  rodizio: {
    inicio: '2027-01-04', ciclo_inicial: 2,
    ciclos: [{ 3: 'Adriano', 4: 'Ygor', 6: 'Lucas' }, { 3: 'Ygor', 4: 'Lucas', 6: 'Adriano' }, { 3: 'Lucas', 4: 'Adriano', 6: 'Ygor' }],
  },
  feriados: { '2026-12-25': 'Natal', '2027-01-01': 'Confraternização Universal', '2027-02-19': 'Aniversário de Taboão da Serra' },
  excecoes: {
    '2026-12-16': [{ quem: 'Adriano', tipo: 'folga' }],
    '2026-12-17': [{ quem: 'Ygor', tipo: 'folga' }],
    '2026-12-19': [{ quem: 'Lucas', tipo: 'folga' }],
    /* 15/12/2026 — o ajuste proposto pela equipe (o dono: "ao invés do dia 22, 23 e 24, ao invés de fazerem a folga nessa data,
       todos eles trabalhariam, mas folgariam todos no dia 26"): os três trabalham 22, 23 e 24 (o 24 é o expediente especial de
       todos, com o almoço em revezamento como no 31/12) e folgam juntos no sábado 26. Antes: folga de Adriano 22, Ygor 23,
       Lucas 24, e os três trabalhando no 26. Ver AJUSTES abaixo (a configuração já gravada no disco também muda). */
    '2026-12-24': [esp('Lucas', '08:00', '15:00', '11:00', '12:00', 360, 144), esp('Adriano', '08:00', '15:00', '12:00', '13:00', 360, 144),
      esp('Ygor', '08:00', '15:00', '13:00', '14:00', 360, 144)],
    '2026-12-26': [{ quem: 'todos', tipo: 'folga_semanal', obs: 'folga de todos (combinado com a equipe: os três trabalham 22, 23 e 24)' }],
    '2026-12-30': [{ quem: 'todos', tipo: 'trabalho', obs: 'sem folga rotativa: a 2ª folga da semana é o sábado 02/01' }],
    '2026-12-31': [esp('Lucas', '08:00', '15:00', '11:00', '12:00', 360, 144), esp('Adriano', '08:00', '15:00', '12:00', '13:00', 360, 144),
      esp('Ygor', '08:00', '15:00', '13:00', '14:00', 360, 144)],
    '2027-01-02': [{ quem: 'todos', tipo: 'folga_semanal', obs: '2ª folga semanal da semana de 28/12' }],
    '2027-02-10': [{ quem: 'Adriano', tipo: 'folga' },
      esp('Lucas', '10:00', '18:00', '12:00', '13:00', 420, 84), esp('Ygor', '10:00', '18:00', '13:00', '14:00', 420, 84)],
  },
};

/* AJUSTES DE CALENDÁRIO QUE TAMBÉM VALEM PRA CONFIGURAÇÃO JÁ GRAVADA (15/12/2026). O padrão acima só vale enquanto ninguém salvou a
   escala pelo painel; se já salvou, o arquivo manda — e a mudança do padrão não chegaria lá. Cada ajuste diz como as datas
   ESTAVAM (`antes`) e como ficam (`depois`, null = sem exceção): no boot, a configuração gravada que ainda tem exatamente o
   `antes` nessas datas passa pro `depois` (gravada com histórico, como uma alteração do painel); a que já tem o `depois` fica; a
   que a administração mudou nessas datas NÃO é tocada (o aviso fica no log e na rota da programação). */
const AJUSTES = [{
  id: 'equipe-2026-12-15-folga-26',
  motivo: 'ajuste da equipe (15/12/2026): os três trabalham 22, 23 e 24/12 e folgam todos no sábado 26/12',
  antes: {
    '2026-12-22': [{ quem: 'Adriano', tipo: 'folga', obs: 'folga antecipada: os três trabalham no sábado 26/12' }],
    '2026-12-23': [{ quem: 'Ygor', tipo: 'folga' }],
    '2026-12-24': [{ quem: 'Lucas', tipo: 'folga' }, esp('Adriano', '08:00', '15:00', '12:00', '13:00', 360, 144), esp('Ygor', '08:00', '15:00', '13:00', '14:00', 360, 144)],
    '2026-12-26': [{ quem: 'todos', tipo: 'trabalho', obs: 'excepcionalmente todos trabalham' }],
  },
  depois: {
    '2026-12-22': null,
    '2026-12-23': null,
    '2026-12-24': PADRAO.excecoes['2026-12-24'],
    '2026-12-26': PADRAO.excecoes['2026-12-26'],
  },
}];
/* a mesma exceção com as chaves em outra ordem (o painel monta o objeto do jeito dele) é a mesma */
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter((k) => v[k] !== undefined && v[k] !== null).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const mesmaLista = (a, b) => canon(a == null || (Array.isArray(a) && !a.length) ? null : a) === canon(b == null || (Array.isArray(b) && !b.length) ? null : b);

/* "Adriano Souza" → "adriano" (sem acento, minúsculo, o primeiro nome) — é assim que a lista casa com o cadastro */
function chaveNome(n) { return String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().split(/\s+/)[0].toLowerCase(); }
function diaSemana(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
function dataValida(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false; const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; }
function horaValida(h) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || '')); }
function minDe(h) { const [a, b] = String(h).split(':').map(Number); return a * 60 + b; }
/* segunda-feira da semana da data, em dias desde 1970 */
function segundaDe(s) { const [y, m, d] = s.split('-').map(Number); const t = Date.UTC(y, m - 1, d) / 86400000; const dow = new Date(t * 86400000).getUTCDay(); return t - ((dow + 6) % 7); }

/* confere a configuração inteira; devolve a lista de problemas (vazia = boa) */
function validar(c) {
  const p = [];
  if (!c || typeof c !== 'object') return ['configuração vazia'];
  if (!dataValida(c.vigencia)) p.push('vigência inválida');
  if (!Array.isArray(c.funcionarios) || !c.funcionarios.length) p.push('sem funcionários');
  else if (c.funcionarios.some((n) => typeof n !== 'string' || !n.trim())) p.push('nome de funcionário inválido');
  /* Codex #1328: tipo errado no arquivo (texto no lugar da lista, lista no lugar do mapa) vira problema — nunca exceção, senão o padrão com aviso não chega */
  if (c.feriados != null && (typeof c.feriados !== 'object' || Array.isArray(c.feriados))) p.push('feriados não é mapa');
  if (c.excecoes != null && (typeof c.excecoes !== 'object' || Array.isArray(c.excecoes))) p.push('exceções não é mapa');
  if (c.rodizio != null && typeof c.rodizio !== 'object') p.push('rodízio inválido');
  if (p.length) return p;
  for (const k of ['jornada_diaria_min', 'jornada_semanal_min', 'intervalo_min']) if (!(Number.isInteger(c[k]) && c[k] > 0 && c[k] < 10000)) p.push(k + ' inválido');
  if (!horaValida(c.entrada) || !horaValida(c.saida)) p.push('entrada/saída inválidas');
  const nomes = new Set((c.funcionarios || []).map(chaveNome));
  const quemOk = (q) => q === 'todos' || nomes.has(chaveNome(q));
  const r = c.rodizio;
  if (r) {
    if (!dataValida(r.inicio) || !Array.isArray(r.ciclos) || !r.ciclos.length || !(Number.isInteger(r.ciclo_inicial) && r.ciclo_inicial >= 1 && r.ciclo_inicial <= r.ciclos.length)) p.push('rodízio inválido');
    else r.ciclos.forEach((cy, i) => { for (const [dow, q] of Object.entries(cy || {})) { if (!/^[0-6]$/.test(dow)) p.push(`rodízio ciclo ${i + 1}: dia ${dow}`); if (!quemOk(q) || q === 'todos') p.push(`rodízio ciclo ${i + 1}: ${q} não está na lista`); } });
  }
  for (const [d, nome] of Object.entries(c.feriados || {})) if (!dataValida(d) || !String(nome || '').trim()) p.push('feriado inválido: ' + d);
  for (const [d, lista] of Object.entries(c.excecoes || {})) {
    if (!dataValida(d)) { p.push('exceção com data inválida: ' + d); continue; }
    if (!Array.isArray(lista)) { p.push('exceção de ' + d + ' não é lista'); continue; }
    for (const e of lista) {
      if (!e || !TIPOS_EXCECAO.includes(e.tipo)) { p.push(`exceção de ${d}: tipo inválido`); continue; }
      if (!quemOk(e.quem)) p.push(`exceção de ${d}: ${e.quem} não está na lista`);
      if (e.tipo === 'especial') {
        if (!horaValida(e.entrada) || !horaValida(e.saida) || minDe(e.saida) <= minDe(e.entrada)) p.push(`expediente especial de ${d} (${e.quem}): entrada/saída`);
        if (!(Number.isInteger(e.trabalho_min) && e.trabalho_min > 0) || !(Number.isInteger(e.abono_min) && e.abono_min >= 0)) p.push(`expediente especial de ${d} (${e.quem}): trabalho/abono em minutos`);
        if ((e.almoco_ini || e.almoco_fim) && (!horaValida(e.almoco_ini) || !horaValida(e.almoco_fim) || minDe(e.almoco_fim) <= minDe(e.almoco_ini))) p.push(`expediente especial de ${d} (${e.quem}): almoço`);
      }
    }
  }
  return p;
}

function criar(o) {
  const arquivo = o && o.arquivo;
  const historico = o && o.historico;
  let _cache = null, _mtime = -1;

  /* a configuração vigente: a do disco (se boa) ou o padrão do documento. Arquivo ilegível NÃO vira padrão em silêncio
     — devolve o padrão com o aviso, pro painel mostrar. */
  function config() {
    if (!arquivo) return { cfg: PADRAO, origem: 'padrao' };
    let st = null; try { st = fs.statSync(arquivo); } catch (e) { return { cfg: PADRAO, origem: 'padrao' }; }
    if (_cache && st.mtimeMs === _mtime) return _cache;
    let c = null; try { c = JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (e) { c = null; }
    let probs; try { probs = c ? validar(c) : ['arquivo ilegível']; } catch (e) { probs = ['configuração com formato inesperado']; }
    _cache = probs.length ? { cfg: PADRAO, origem: 'padrao', aviso: 'a configuração gravada tem problema (' + probs.slice(0, 3).join('; ') + ') — valendo o padrão do documento' } : { cfg: c, origem: 'arquivo' };
    _mtime = st.mtimeMs;
    return _cache;
  }

  /* grava a configuração nova (inteira) com histórico; recusa a que não passa na validação */
  function salvar(c, quem, motivo) {
    const probs = validar(c);
    if (probs.length) return { ok: false, erro: probs.join('; ') };
    if (!arquivo) return { ok: false, erro: 'sem arquivo configurado' };
    try {
      fs.mkdirSync(path.dirname(arquivo), { recursive: true });
      const tmp = arquivo + '.tmp-' + process.pid;
      fs.writeFileSync(tmp, JSON.stringify(c, null, 1));
      fs.renameSync(tmp, arquivo);
    } catch (e) { return { ok: false, erro: 'não consegui gravar: ' + e.message }; }
    if (historico) { try { fs.appendFileSync(historico, JSON.stringify({ em: new Date().toISOString(), quem: quem || null, motivo: motivo || null, config: c }) + '\n'); } catch (e) { /* o histórico não desfaz a gravação; o arquivo novo vale */ } }
    _cache = null;
    return { ok: true };
  }

  /* 15/12/2026 — AS TROCAS DE FOLGA EFETIVADAS (ponto/ponto-trocas.js): `fonteTrocas()` devolve a lista
     [{ id, a, b, datas: [d1, d2], efetivada_em }] — só as efetivadas. A escala ORIGINAL (programaBase) fica intacta; a VIGENTE
     (programa) troca, nas datas da troca, o programa de um pelo do outro. Várias trocas na mesma data se aplicam na ordem em
     que foram efetivadas (a 2ª troca parte da escala que a 1ª deixou). As semanas seguintes não mudam. */
  let fonteTrocas = () => [];
  function usarTrocas(fn) { fonteTrocas = typeof fn === 'function' ? fn : () => []; }

  /* o programa VIGENTE: o original com as trocas efetivadas da data aplicadas. A folga que veio de troca continua verde e o
     trabalho continua branco (o dono: "Não substituir a cor original da classificação do dia") — só ganha `troca: { id, com }` */
  function programa(nome, data, cfgOpc) {
    const base = programaBase(nome, data, cfgOpc);
    if (!base) return base;
    let ts = [];
    ts = (fonteTrocas() || []).filter((t) => t && Array.isArray(t.datas) && t.datas.includes(data));   /* (Codex #1332: sem engolir erro — a troca que não se lê não vira "sem troca") */
    if (!ts.length) return base;
    const c = cfgOpc || config().cfg;
    const nomeDe = {}; for (const n of c.funcionarios) nomeDe[chaveNome(n)] = n;
    const vaga = {}; for (const n of c.funcionarios) vaga[chaveNome(n)] = chaveNome(n);   /* quem ocupa a vaga original de quem */
    const k = chaveNome(nome); let ultima = null;
    for (const t of ts.slice().sort((x, y) => ((x.seq || 0) - (y.seq || 0)) || String(x.efetivada_em || '').localeCompare(String(y.efetivada_em || '')))) {   /* a ordem das efetivações (`seq`) */
      const a = chaveNome(t.a), b = chaveNome(t.b);
      if (!(a in vaga) || !(b in vaga)) continue;
      const va = vaga[a]; vaga[a] = vaga[b]; vaga[b] = va;
      if (a === k) ultima = { id: t.id, com: nomeDe[b] }; else if (b === k) ultima = { id: t.id, com: nomeDe[a] };
    }
    if (!ultima || vaga[k] === k) return ultima ? Object.assign({}, base, { troca: ultima, origem_original: base.origem, origem: 'troca' }) : base;
    const outro = programaBase(nomeDe[vaga[k]], data, c);
    if (!outro) return base;
    const p = Object.assign({}, outro, { quem_excecao: null, origem: 'troca', origem_original: outro.origem, troca: ultima });
    if (p.tipo === 'folga') p.rotulo = 'Folga (troca com ' + ultima.com + ')';
    else if (p.tipo === 'trabalho') p.rotulo = 'Expediente normal (troca com ' + ultima.com + ')';
    return p;
  }

  /* o que estava programado pra este funcionário nesta data → null (fora da escala) | { tipo, rotulo, cor, esperado_min,
     abono_min, previsto: { entrada, saida, almoco_ini, almoco_fim } | null, obs, origem } — a escala ORIGINAL, sem as trocas */
  function programaBase(nome, data, cfgOpc) {
    const c = cfgOpc || config().cfg;
    if (!dataValida(data) || data < c.vigencia) return null;
    const k = chaveNome(nome);
    if (!k || !(c.funcionarios || []).some((n) => chaveNome(n) === k)) return null;
    const dow = diaSemana(data);
    /* intervalo_min (15/12/2026, o complemento do dono: "Nos dias regulares, considerar 96 minutos de intervalo. Nos expedientes
       excepcionais ... considerar 60 minutos"): a DURAÇÃO do almoço do dia — o início é livre ("Não estabelecer horários fixos
       obrigatórios de saída para almoço e retorno"); o horário do calendário é só referência do revezamento. */
    const monta = (tipo, extra) => Object.assign({ tipo, rotulo: ROTULO[tipo], cor: COR[tipo], esperado_min: NAO_TRABALHA.has(tipo) ? 0 : c.jornada_diaria_min, abono_min: 0,
      intervalo_min: NAO_TRABALHA.has(tipo) ? 0 : c.intervalo_min,
      previsto: NAO_TRABALHA.has(tipo) ? null : { entrada: c.entrada, saida: c.saida, almoco_ini: null, almoco_fim: null }, obs: null }, extra || {});
    /* 1º a exceção do dia (a do funcionário vale mais que a de "todos") */
    const lista = (c.excecoes && c.excecoes[data]) || [];
    const e = lista.find((x) => x && chaveNome(x.quem) === k) || lista.find((x) => x && x.quem === 'todos');
    if (e) {
      /* quem_excecao: de quem é a exceção gravada ("todos" ou o nome) — é por ele que o painel a remove (Codex #1328) */
      if (e.tipo === 'especial') return monta('especial', { esperado_min: e.trabalho_min, abono_min: e.abono_min, intervalo_min: e.almoco_ini ? minDe(e.almoco_fim) - minDe(e.almoco_ini) : 0, previsto: { entrada: e.entrada, saida: e.saida, almoco_ini: e.almoco_ini || null, almoco_fim: e.almoco_fim || null, sem_almoco: !e.almoco_ini }, obs: e.obs || null, origem: 'excecao', quem_excecao: e.quem });
      if (e.tipo === 'feriado') return monta('feriado', { rotulo: 'Feriado' + (e.obs ? ' — ' + e.obs : ''), obs: e.obs || null, origem: 'excecao', quem_excecao: e.quem });
      return monta(e.tipo, { obs: e.obs || null, origem: 'excecao', quem_excecao: e.quem });
    }
    if (c.feriados && c.feriados[data]) return monta('feriado', { rotulo: 'Feriado — ' + c.feriados[data], obs: c.feriados[data], origem: 'feriado' });
    if (dow === 0) return monta('dsr', { origem: 'domingo' });
    const r = c.rodizio;
    if (r && data >= r.inicio) {
      const n = r.ciclos.length;
      const semanas = Math.round((segundaDe(data) - segundaDe(r.inicio)) / 7);
      const ciclo = (((r.ciclo_inicial - 1 + semanas) % n) + n) % n;
      const q = r.ciclos[ciclo][String(dow)];
      if (q && chaveNome(q) === k) return monta('folga', { rotulo: 'Folga (rodízio, ciclo ' + (ciclo + 1) + ')', origem: 'rodizio', ciclo: ciclo + 1 });
      return monta('trabalho', { origem: 'rodizio', ciclo: ciclo + 1 });
    }
    return monta('trabalho', { origem: 'padrao' });
  }

  /* o calendário de um intervalo (o painel desenha): [{ data, dow, por: { Nome: programa } }] */
  function calendario(inicio, fim) {
    const c = config().cfg;
    const out = [];
    if (!dataValida(inicio) || !dataValida(fim) || fim < inicio) return out;
    let t = new Date(inicio + 'T12:00:00Z'); const f = new Date(fim + 'T12:00:00Z');
    for (let i = 0; t <= f && i < 400; i++) {
      const d = t.toISOString().slice(0, 10);
      const por = {}; for (const n of c.funcionarios) por[n] = programa(n, d, c);
      out.push({ data: d, dow: diaSemana(d), por });
      t.setUTCDate(t.getUTCDate() + 1);
    }
    return out;
  }

  /* aplica os AJUSTES à configuração gravada (ver acima) → [{ id, aplicado: true | false, motivo }] */
  let avisosAjuste = [];
  function aplicarAjustes(lista) {
    const k = config();
    if (k.origem !== 'arquivo') return [];   /* sem arquivo (ou com problema): vale o padrão, que já é o novo */
    const c = JSON.parse(JSON.stringify(k.cfg)); const res = [];
    for (const a of (lista || AJUSTES)) {
      const ex = (c.excecoes && typeof c.excecoes === 'object') ? c.excecoes : {};
      const datas = Object.keys(a.depois);
      if (datas.every((d) => mesmaLista(ex[d], a.depois[d]))) continue;   /* já está assim */
      if (!Object.keys(a.antes).every((d) => mesmaLista(ex[d], a.antes[d]))) {
        res.push({ id: a.id, aplicado: false, motivo: 'a escala gravada foi mudada nessas datas pela administração — o ajuste não foi aplicado: conferir no painel' });
        continue;
      }
      for (const d of datas) { if (a.depois[d] == null) delete ex[d]; else ex[d] = JSON.parse(JSON.stringify(a.depois[d])); }
      c.excecoes = ex;
      const r = salvar(c, 'sistema', a.motivo);
      res.push({ id: a.id, aplicado: !!r.ok, motivo: r.ok ? a.motivo : 'não gravou: ' + r.erro });
    }
    avisosAjuste = res.filter((x) => !x.aplicado);
    return res;
  }

  return { config, salvar, programa, programaBase, calendario, usarTrocas, aplicarAjustes, avisosAjuste: () => avisosAjuste };
}

/* APURA UM DIA DA ESCALA NOVA (o que ponto/index.js usa no lugar do cálculo antigo, só pros dias com programa).
   Entrada: prog (programa), m = { trab, almoco, completo, temBatida } das batidas reais, lanc (lançamento manual do dia ou
   null), data, hoje, tol (tolerância em min). Nada de batida fictícia: o trabalhado é sempre o das batidas.
   Saída: { esperado, trabalhado, saldo, saldo_efetivo, vazio, falta, abono_min, folga_trabalhada, feriado_trabalhado,
            rotulo } */
function apurarDia(prog, m, lanc, data, hoje, tol) {
  const t = tol || 0;
  const base = { abono_min: 0, folga_trabalhada: 0, feriado_trabalhado: 0, falta: false, rotulo: prog.rotulo };
  /* lançamento manual do gestor: férias/atestado/"completar" seguem como sempre (o dia previsto, creditado); folga e feriado
     lançados à mão viram dia sem expediente, como os da escala */
  if (lanc && lanc !== 'folga' && lanc !== 'feriado') {
    return Object.assign(base, { esperado: prog.esperado_min, trabalhado: prog.esperado_min, saldo: 0, saldo_efetivo: 0, vazio: false, credito_lancamento: true });
  }
  const naoTrabalha = NAO_TRABALHA.has(prog.tipo) || lanc === 'folga' || lanc === 'feriado';
  /* 15/12/2026 (Codex A185): batida faltando ou fora de ordem (m.completo === false) é PENDÊNCIA — o dia não é apurado (nem
     déficit, nem extra, nem folga/feriado trabalhado) até as batidas fecharem; quem não manda `completo` segue como antes */
  if (m.temBatida && m.completo === false) {
    return Object.assign(base, { esperado: naoTrabalha ? 0 : prog.esperado_min, trabalhado: m.trab, saldo: 0, saldo_efetivo: 0, vazio: false, pendente: true, rotulo: 'Batidas incompletas' });
  }
  if (naoTrabalha) {
    const ehFeriado = prog.tipo === 'feriado' || lanc === 'feriado';
    /* trabalho em dia de folga/feriado/descanso: separado pra análise da administração — não vira jornada comum */
    if (m.temBatida) return Object.assign(base, { esperado: 0, trabalhado: 0, saldo: 0, saldo_efetivo: 0, vazio: false, folga_trabalhada: ehFeriado ? 0 : m.trab, feriado_trabalhado: ehFeriado ? m.trab : 0, rotulo: (ehFeriado ? 'Feriado' : 'Folga') + ' trabalhado(a)' });
    return Object.assign(base, { esperado: 0, trabalhado: 0, saldo: 0, saldo_efetivo: 0, vazio: false, rotulo: lanc ? (lanc === 'feriado' ? 'Feriado' : 'Folga') : prog.rotulo });
  }
  /* dia de trabalho (normal ou especial) */
  const abono = prog.tipo === 'especial' ? prog.abono_min : 0;
  if (!m.temBatida) {
    if (data >= hoje) return Object.assign(base, { esperado: prog.esperado_min, trabalhado: 0, saldo: 0, saldo_efetivo: 0, vazio: true, abono_min: 0 });
    /* passou e não bateu: falta (o abono do especial não cobre a falta — "Não deverá apagar ... faltas") */
    return Object.assign(base, { esperado: prog.esperado_min, trabalhado: 0, saldo: -prog.esperado_min, saldo_efetivo: -prog.esperado_min, vazio: false, falta: true, rotulo: 'Falta' });
  }
  const saldo = m.trab - prog.esperado_min;
  return Object.assign(base, { esperado: prog.esperado_min, trabalhado: m.trab, saldo, saldo_efetivo: Math.abs(saldo) <= t ? 0 : saldo, vazio: false, abono_min: abono });
}

module.exports = { criar, apurarDia, validar, chaveNome, PADRAO, AJUSTES, COR, ROTULO, NAO_TRABALHA, TIPOS_EXCECAO };
