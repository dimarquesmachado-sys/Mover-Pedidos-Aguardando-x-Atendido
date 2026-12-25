'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/checkout/flex-repasse-livro.js — O LIVRO DO REPASSE DO FLEX (25/12/2026; auditoria do Codex de 25/12, item 18). As três empresas.

   O frete gravado no histórico de uma venda Flex do ML é uma conta só (motoboy − repasse). Aqui fica cada parte, separada: o `motoboy`
   bruto, o `repasse` que o ML creditou, o `estorno` do repasse e o `frete` líquido que entrou na margem — e se aquilo já é definitivo.

   POR QUE: o relatório do Mercado Pago pode acabar no meio do dia, e o estorno (ou o próprio crédito) cair depois dele. O crédito usado
   assim é PROVISÓRIO: valia pra sempre, porque a madrugada só refaz os últimos 3 dias. Agora:
     final        os relatórios cobrem, por inteiro e sem buraco, até 60 dias depois da venda, e o valor se sabe
     provisorio   o valor é o de agora; ainda pode mudar
     sem_dado     não se sabe o repasse (não liberado, relatório que faltou, valor ilegível): o motoboy ficou inteiro
   Toda madrugada o `conferir` relê o extrato (nenhuma chamada ao Bling) e só manda refazer o DIA em que o dinheiro mudou.

   Um arquivo por mês da venda: <CACHE>/_flex_repasse/AAAA-MM.json = { dias: { dia: { lido, tentativas, tentado } }, vendas: { venda: { dia, motoboy,
   repasse, estorno, frete, estado } } } — reais; sem dado de comprador. É derivado: mês ilegível vira "dia ainda não lido", e é refeito.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const PASTA = '_flex_repasse';
const CONFERE_DIAS = 120;       /* até quando uma venda não definitiva é conferida */
const SEM_LIVRO_DIAS = 60;      /* dia gravado antes do livro existir: é refeito uma vez */
const JUNTA_DIAS = 20;          /* as vendas de um dia são liberadas em noites diferentes: o dia espera todas, até esta idade, pra não ser refeito dez vezes */
const POR_NOITE = 3, MAX_TENTATIVAS = 7, DESCANSO_DIAS = 7;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const diaSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

const arquivo = (dir, mes) => path.join(dir, PASTA, mes + '.json');
function lerMes(dir, mes) {
  try { const j = JSON.parse(fs.readFileSync(arquivo(dir, mes), 'utf8')); if (ehObj(j) && ehObj(j.dias) && ehObj(j.vendas)) return j; } catch (e) { /* não existe ou ilegível: refeito */ }
  return { dias: {}, vendas: {} };
}
function gravarMes(dir, mes, j) {
  const arq = arquivo(dir, mes), tmp = arq + '.tmp';
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(j)); fs.renameSync(tmp, arq);
}
function mesesEntre(de, ate) { const l = []; for (let m = de.slice(0, 7); m <= ate.slice(0, 7); m = mais(m + '-28', 5).slice(0, 7)) l.push(m); return l; }

/* depois da TROCA feita no histórico: `registros` = [{ venda, dia, motoboy, repasse, estorno, frete, estado }] do período. A rodada completa
   substitui o período inteiro; a com erros só acrescenta — a venda que não chegou a ser olhada segue como estava, e o dia segue por ler */
function guardar(dir, de, ate, registros, o) {
  const opc = o || {}, quando = new Date(opc.agora == null ? Date.now() : opc.agora).toISOString();
  if (!DIA.test(de) || !DIA.test(ate) || de > ate) return;
  for (const mes of mesesEntre(de, ate)) {
    const j = lerMes(dir, mes);
    if (opc.completo === true) {
      for (const k of Object.keys(j.vendas)) if (j.vendas[k].dia >= de && j.vendas[k].dia <= ate) delete j.vendas[k];
      for (let d = mes + '-01'; d.slice(0, 7) === mes; d = mais(d, 1)) if (d >= de && d <= ate) j.dias[d] = { lido: quando };
    }
    for (const r of registros) if (r.dia.slice(0, 7) === mes) { const { venda, ...x } = r; j.vendas[venda] = x; }
    gravarMes(dir, mes, j);
  }
}
function marcarTentativa(dir, dia, agora) {
  const j = lerMes(dir, dia.slice(0, 7)), x = j.dias[dia] || {};
  j.dias[dia] = Object.assign({}, x, { tentativas: Number(x.tentativas || 0) + 1, tentado: new Date(agora == null ? Date.now() : agora).toISOString() });
  gravarMes(dir, dia.slice(0, 7), j);
}

/* relê o extrato pras vendas não definitivas. o: { empresa, CACHE_DIR, fetch?, tokenMP?, agora? }
   → { pulado } | { conferidas, mudaram, esperando, refazer: [dias, até 3], na_fila } — lança se o extrato não pôde ser lido */
async function conferir(o) {
  const F = require('./flex-repasse-mp'), dir = o.CACHE_DIR, agora = o.agora == null ? Date.now() : o.agora, hoje = diaSP(agora);
  if (!F.tokenDe(o)) return { pulado: 'sem o acesso ao Mercado Pago' };
  const desde = mais(hoje, -CONFERE_DIAS), meses = new Map(mesesEntre(desde, hoje).map((m) => [m, lerMes(dir, m)])), abertas = [];
  for (const j of meses.values()) for (const [venda, x] of Object.entries(j.vendas)) if (x.dia >= desde && x.dia <= hoje && x.estado !== 'final') abertas.push([venda, x]);
  const mudou = new Set(), espera = new Map(), mexidos = new Set(); let mudaram = 0;
  if (abertas.length) {
    const dias = abertas.map(([, x]) => x.dia).sort();
    const leitor = F.criar({ empresa: o.empresa, CACHE_DIR: dir, de: dias[0], ate: dias[dias.length - 1], fetch: o.fetch, tokenMP: o.tokenMP });
    for (const [venda, x] of abertas) {
      const n = await leitor.partes(venda, x.dia, x.motoboy);
      if (leitor.estado.erro) throw new Error('o extrato do Mercado Pago não pôde ser lido: ' + leitor.estado.erro);
      if (n.estado === 'sem_dado') espera.set(x.dia, (espera.get(x.dia) || 0) + 1);
      if (n.frete !== x.frete) { mudou.add(x.dia); mudaram++; continue; }   /* o livro só muda quando o histórico mudar: o dia é refeito */
      if (n.estado !== x.estado || n.repasse !== x.repasse || n.estorno !== x.estorno) { Object.assign(x, n); mexidos.add(x.dia.slice(0, 7)); }
    }
    for (const m of mexidos) gravarMes(dir, m, meses.get(m));
  }
  const infoDe = (d) => (meses.get(d.slice(0, 7)) || lerMes(dir, d.slice(0, 7))).dias[d] || {};
  const fila = [...mudou].filter((d) => !espera.get(d) || d <= mais(hoje, -JUNTA_DIAS)).sort(), semLivro = [];
  for (let d = mais(hoje, -SEM_LIVRO_DIAS); d < mais(hoje, -3); d = mais(d, 1)) if (!infoDe(d).lido && !mudou.has(d)) semLivro.push(d);   /* (os últimos 3 dias a madrugada já refaz) */
  /* quem foi tentado há mais tempo vem primeiro; o dia que falhou 7 vezes descansa uma semana, mas não sai da fila */
  const pode = (d) => { const i = infoDe(d); return !(Number(i.tentativas || 0) >= MAX_TENTATIVAS && Date.parse(i.tentado) > agora - DESCANSO_DIAS * 86400000); };
  const porVez = (l) => l.filter(pode).sort((a, b) => String(infoDe(a).tentado || '').localeCompare(String(infoDe(b).tentado || '')) || a.localeCompare(b));
  const todos = porVez(fila).concat(porVez(semLivro));
  return { conferidas: abertas.length, mudaram, esperando: [...espera.values()].reduce((s, n) => s + n, 0), refazer: todos.slice(0, POR_NOITE), na_fila: fila.length + semLivro.length };
}

/* a etapa da madrugada: confere e refaz (um dia por vez). o: + { refazerDia(dia), ocupado()?, dorme? } → o texto da etapa; lança se algum dia não foi refeito */
async function madrugada(o) {
  const c = await conferir(o);
  if (c.pulado) return 'PULADO: ' + c.pulado;
  const txt = c.conferidas + ' venda(s) Flex conferida(s), ' + c.mudaram + ' com o repasse mudado, ' + c.esperando + ' ainda sem liberação';
  if (!c.refazer.length) return txt + (c.na_fila ? ' · ' + c.na_fila + ' dia(s) na fila' : '');
  if (o.ocupado && o.ocupado()) return 'PULADO: backfill em curso · ' + txt + ' · ' + c.na_fila + ' dia(s) na fila';
  const feitos = []; let falhas = 0;
  for (const d of c.refazer) {
    marcarTentativa(o.CACHE_DIR, d, o.agora);   /* antes de rodar: a que aborta também conta */
    let r = null; try { r = await o.refazerDia(d); } catch (e) { r = { ok: false, msg: e.message }; }
    const ok = !!(r && r.ok !== false && !['abortado', 'com_erros', 'erro'].includes(r.desfecho));
    if (!ok) falhas++;
    feitos.push(d + ': ' + (ok ? 'refeito' : 'não rodou (' + ((r && (r.msg || r.desfecho)) || 'sem resposta') + ')'));
    if (o.dorme) await o.dorme(2000);
  }
  const fim = txt + ' · ' + feitos.join(' · ') + ' · restam ' + (c.na_fila - feitos.length + falhas);
  if (falhas) throw new Error(falhas + ' de ' + feitos.length + ' dia(s) não refeito(s) — ' + fim);
  return fim;
}

module.exports = { guardar, conferir, madrugada, marcarTentativa, lerMes, PASTA, CONFERE_DIAS, SEM_LIVRO_DIAS, JUNTA_DIAS, POR_NOITE, MAX_TENTATIVAS, DESCANSO_DIAS };
