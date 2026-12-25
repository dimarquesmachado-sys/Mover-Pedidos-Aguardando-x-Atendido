'use strict';
/* 25/12/2026 — O BACKUP PAROU E NINGUÉM SOUBE. A lista do GitHub mostrou a última cópia em 15/11: 40 dias sem nenhuma. O
   resultado de cada noite ficava só na memória (e no log) — todo deploy zerava, e nada avisava.

   Aqui: o resultado da última cópia e a última que DEU CERTO ficam em disco, e `situacao()` diz se é pra avisar:
     · 'falhou' — a última tentativa não subiu;
     · 'parado' — mais de 50 h sem uma cópia boa (perdeu duas noites), mesmo sem erro nenhum: a rotina que nem começa também avisa.
   E (25/12, item 20 da auditoria) a prova de que a cópia RESTAURA (lib/backup-prova): 'nao_restaura' — a última cópia não voltou inteira;
     'sem_prova' — mais de 8 dias sem conseguir provar (o "não deu pra saber" toda noite também avisa, só que sem alarme falso no 1º dia).
   Quem mostra: a barra dos painéis do admin (/diagnostico/backup/alerta), o /backup-github/health e a saúde do conector. */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');

const LIMITE_H = 50, PROVA_D = 8;
const arquivo = () => process.env.BACKUP_ESTADO_FILE || path.join(process.env.BACKUP_DATA_DIR || '/data', 'backup-estado.json');

function ler() {
  try { const j = JSON.parse(fs.readFileSync(arquivo(), 'utf8')); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; }
  catch (e) { return {}; }
}
function salvar(e) {
  try { gravarAtomico(arquivo(), JSON.stringify(e, null, 1)); }
  catch (err) { console.error('[BACKUP-GH] não consegui gravar o estado do backup: ' + err.message); }
}

/* no boot: a contagem de quem nunca teve uma cópia boa registrada começa aqui (sem isto, a rotina que nunca roda nunca avisaria) */
function vigiar(agora = Date.now()) {
  const e = ler(), hoje = new Date(agora).toISOString();
  if (!e.vigiando_desde || !e.prova_desde) salvar({ ...e, vigiando_desde: e.vigiando_desde || hoje, prova_desde: e.prova_desde || hoje });
}

/* só a cópia que vale pela da noite conta: a completa, ou a do tipo agendado (um essencial feito à mão não cobre o completo) */
function registrar(r, tipoAgendado) {
  if (!r || r.em_andamento || !(r.tipo === 'completo' || r.tipo === tipoAgendado)) return;
  const e = ler();
  const ultimo = { em: r.em, ok: r.ok === true, tipo: r.tipo, arquivo: r.arquivo || null, tamanho_mb: r.tamanho_mb == null ? null : r.tamanho_mb,
    erro: r.erro ? String(r.erro).slice(0, 300) : null, mudaram_durante: r.mudaram_durante == null ? null : r.mudaram_durante, inicio: r.inicio || null };
  salvar({ ...e, ultimo, ultimo_ok: ultimo.ok ? ultimo : (e.ultimo_ok || null) });
}

function registrarProva(r) {
  const e = ler();
  /* o "não deu pra saber" de hoje não apaga o "não restaura" de ontem (Codex #1821, 2ª): só uma prova boa apaga */
  salvar({ ...e, prova: r, prova_ok: r.ok === true ? r : (e.prova_ok || null), prova_ruim: r.ok === false ? r : r.ok === true ? null : (e.prova_ruim || null) });
}

/* → { alerta, motivo: 'falhou' | 'parado' | 'nao_restaura' | 'sem_prova' | null, dias: sem cópia boa (null = nenhuma registrada) }. Sem nada em disco: não sei → não avisa */
function situacao(agora = Date.now()) {
  const e = ler();
  const ms = (x) => { const t = Date.parse(x || ''); return Number.isFinite(t) ? t : null; };
  const boa = ms(e.ultimo_ok && e.ultimo_ok.em), base = boa == null ? ms(e.vigiando_desde) : boa;
  const dias = boa == null ? null : Math.floor((agora - boa) / 86400000);
  if (e.ultimo && e.ultimo.ok === false) return { alerta: true, motivo: 'falhou', dias };
  if (base != null && agora - base > LIMITE_H * 3600000) return { alerta: true, motivo: 'parado', dias };
  if (e.prova_ruim) return { alerta: true, motivo: 'nao_restaura', dias };
  const provada = ms((e.prova_ok && e.prova_ok.em) || e.prova_desde);
  if (provada != null && agora - provada > PROVA_D * 86400000) return { alerta: true, motivo: 'sem_prova', dias };
  return { alerta: false, motivo: null, dias };
}

module.exports = { ler, vigiar, registrar, registrarProva, situacao, LIMITE_H };
