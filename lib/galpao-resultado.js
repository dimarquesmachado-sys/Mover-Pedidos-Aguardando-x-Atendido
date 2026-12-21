'use strict';
/* ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-resultado.js — O RESULTADO DE CADA DIA DO GALPÃO (19/12/2026 — passo 10e1 do norte do estoque,
   docs/NORTE-ESTOQUE-INTELIGENTE.md)

   O norte (10e): "O painel do resultado: o galpão está melhorando?" — a semana contra a anterior. Pra comparar semanas, o dia tem
   que estar GUARDADO: o histórico do galpão é lido só pelo fim (lib/galpao-historico — o arquivo grande; duas semanas de separação
   podem não caber) e a zona de cada posição é a de agora. Então toda madrugada o WMS de cada empresa grava o dia de ONTEM e refaz o
   de ANTEONTEM (a separação de uma lista entra no histórico quando a lista confirma, e o ↩️ Desfazer da manhã seguinte tira o que foi
   desfeito). Os dias de antes ficam como foram gravados.

   O dia (doDia), do histórico daquele dia em São Paulo, sem as linhas desfeitas:
     · visitas     — cada bipe da separação numa posição (a linha 'separacao'), pela ZONA da posição (lib/galpao-esforco, a de agora):
                     ouro · mao · escada · empilhadeira · fora · sem_zona (a estante sem medida, a posição que saiu da planta). O
                     norte: "% das visitas da separação em 🟢/🟡 — subir (meta D10: 90%)".
     · descidas    — as idas da empilhadeira ao alto: cada posição AÉREA (empilhadeira/fora) numa lista de separação (os bipes da
                     mesma lista na mesma posição são UMA descida — o palete desce uma vez), cada separação aérea sem lista, e cada
                     ➡️ Mover / ⬇️ reposição / 🧩 juntar / 📦 caixa mudada de lugar que TIRA do alto. Não conta a SOBRA da caixa aberta
                     na separação (o Codex, #1424 — o 'mover' "sobra da …" que lib/galpao-estoque grava junto da separação, ou do fechar
                     a caixa: a descida é a da separação). "Descidas de empilhadeira por dia e por 100 pedidos — cair".
     · pedidos     — os pedidos conferidos no checkout naquele dia (o que saiu do galpão; a venda Full fora — como o giro,
                     lib/galpao-giro). Sem os conferidos: null (nunca zero).
     · reposicoes  — as caixas abertas na casa pela ⬇️ reposição ('mover' com o motivo dela), pela cor da hora: vermelha · amarela ·
                     sem_cor (a de antes deste passo não guardava a cor). "Reposições 🔴 — perto de zero; no total — cair".
     · guardadas   — as peças guardadas pelo 📥 Guardar (as linhas 'entrada'), e as FORA DA SUGESTÃO (com o motivo — 6g2b2), com os
                     motivos contados. "Sugestões seguidas e os motivos de desvio — o motivo mais comum vira conserto".
     · recontagens — as ✏️ contagens de um produto que JÁ estava na posição (a 1ª contagem dele ali, o inventário colocando, não),
                     e as que MUDARAM o número. Só a ✏️ de verdade: a linha 'contagem' com motivo é outra coisa (o Codex, #1424 — "a
                     caixa master aberta tinha …", o acerto da caixa aberta na separação, que nem muda a data da contagem). "Diferença
                     na contagem cíclica — cair".
     · viagens     — (10e2) o 🚶 caminho do dia: as viagens da separação (lib/galpao-caminho — os bipes seguidos da mesma pessoa na
                     mesma lista), as TROCAS de rua e as VOLTAS (entrou de novo numa rua em que já tinha passado na viagem) — a mesma
                     conta do relatório 🚶 O caminho (lib/checkout/painel/relatorio-caminho-galpao › percurso). "Trocas de rua e
                     voltas por viagem — cair". A linha que não dá pra pôr no caminho é contada (`ignoradas`).
     · espaco      — (10e2) a FOTO do espaço na madrugada (só no dia de ONTEM: o anteontem refeito fica com a foto dele): as posições
                     contadas e com a conta, as MAL USADAS (menos de 20% do que cabe — lib/galpao-palete › retratoDoEspaco, as duas
                     empresas do galpão: sem a vizinha, null) — estes três são do GALPÃO (o mesmo nas duas empresas: o painel não
                     soma) —, e os produtos DESTA empresa em 3 posições ou mais (`espalhados`, fora a área de defeito). "Posições com
                     menos de 20% do que cabe — cair; produtos em 3+ posições — cair". A foto que não saiu: null, com o porquê
                     (`espaco_erro`) — o dia vale pelo resto.
   A ocupação por VOLUME do galpão (o espaço de verdade — o volume das caixas ÷ o das posições) vem num passo próprio; a aba do 📊
   Relatórios, o 10e3.

   O dia que o histórico não cobre inteiro (o fim lido começa depois da meia-noite daquele dia) NÃO é gravado: vai em `faltou`,
   com o porquê — número errado é pior que número ausente.

     diaSP(t) → 'AAAA-MM-DD' (São Paulo)
     doDia({ dia, linhas, desfeitas, zonaDe, pedidos }) → o registro do dia (acima; sem o espaço)
     espacoDe({ retrato, itens }) → { posicoes, com_conta, mal_usadas, espalhados } (10e2)
     pedidosDoDia(conferidos, dia) → número | null
     calcular({ dias, linhas, inteiro, antiga, zonaDe, conferidos }) → { dias: { DIA: registro }, faltou: [{ dia, motivo }] }
     ARQUIVO; ler(arq) → { ok, dados: { dias } } | { ok:false, erro }; gravar(arq, dados) → { ok } | { ok:false, erro }
     juntar(guardado, novos, agora) → o guardado com os dias novos (os mais velhos que MAX_DIAS saem; o dia refeito sem a foto do
       espaço fica com a que tinha)
     texto(r) → uma linha pra etapa da madrugada
   ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const GCAM = require('./galpao-caminho');
const RCAM = require('./checkout/painel/relatorio-caminho-galpao');   /* (a mesma conta das trocas e voltas do relatório 🚶 — roda no Node) */

const ARQUIVO = 'galpao-resultado.json';
const MAX_DIAS = 400;   /* (mais de um ano: a semana do ano passado — a temporada) */
const DIA_MS = 86400000;
const ZONAS = ['ouro', 'mao', 'escada', 'empilhadeira', 'fora'];
const AEREAS = ['empilhadeira', 'fora'];
const REPOSICAO = '⬇️ reposição';
const SOBRA = 'sobra da ';   /* (a sobra da caixa aberta na separação — lib/galpao-estoque › separarDaCaixa e fecharCaixa: companheira da separação) */
const FORA_DA_SUGESTAO = 'fora da sugestão';

const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const objeto = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
/* a meia-noite de São Paulo daquele dia, em ISO (o Brasil sem horário de verão desde 2019: UTC−3) */
const inicioDoDia = (dia) => dia + 'T03:00:00.000Z';

function doDia(o) {
  const x = o || {};
  const dia = String(x.dia || '');
  const desfeitas = x.desfeitas instanceof Set ? x.desfeitas : new Set(Array.isArray(x.desfeitas) ? x.desfeitas.map(String) : []);
  const zonaDe = typeof x.zonaDe === 'function' ? x.zonaDe : () => null;
  const visitas = { total: 0, ouro: 0, mao: 0, escada: 0, empilhadeira: 0, fora: 0, sem_zona: 0 };
  const reposicoes = { total: 0, vermelha: 0, amarela: 0, sem_cor: 0 };
  const guardadas = { total: 0, fora_da_sugestao: 0, motivos: {} };
  const recontagens = { total: 0, mudou: 0 };
  const descidasSep = new Set(), doCaminho = [];
  let descidas = 0;
  const zona = (e) => { let z = null; try { z = e ? zonaDe(e) : null; } catch (err) { z = null; } return ZONAS.indexOf(z) >= 0 ? z : null; };
  for (const l of Array.isArray(x.linhas) ? x.linhas : []) {
    if (!objeto(l) || typeof l.quando !== 'string' || diaSP(Date.parse(l.quando)) !== dia || desfeitas.has(String(l.id))) continue;
    const c0 = Array.isArray(l.celulas) && objeto(l.celulas[0]) ? l.celulas[0] : null;
    if (l.tipo === 'separacao') {
      if (!c0 || !c0.endereco) continue;
      const z = zona(c0.endereco);
      doCaminho.push(l);
      visitas.total++;
      visitas[z || 'sem_zona']++;
      if (AEREAS.indexOf(z) >= 0) {
        if (l.lista) descidasSep.add(c0.endereco + '|' + l.lista);
        else descidas++;
      }
    } else if (l.tipo === 'mover') {
      const sobra = typeof l.motivo === 'string' && l.motivo.indexOf(SOBRA) === 0;
      if (!sobra && c0 && c0.endereco && AEREAS.indexOf(zona(c0.endereco)) >= 0) descidas++;
      if (typeof l.motivo === 'string' && l.motivo.indexOf(REPOSICAO) === 0) {
        reposicoes.total++;
        reposicoes[l.prioridade === 'vermelha' || l.prioridade === 'amarela' ? l.prioridade : 'sem_cor']++;
      }
    } else if (l.tipo === 'entrada') {
      guardadas.total++;
      if (typeof l.motivo === 'string' && l.motivo.indexOf(FORA_DA_SUGESTAO) === 0) {
        guardadas.fora_da_sugestao++;
        const m = /:\s*([^:]+)$/.exec(l.motivo), qual = m ? m[1].trim().slice(0, 60) : 'sem o porquê';
        guardadas.motivos[qual] = (guardadas.motivos[qual] || 0) + 1;
      }
    } else if (l.tipo === 'contagem') {
      if (l.motivo != null || !c0 || !(Number(c0.antes) > 0) || c0.depois == null || !Number.isFinite(Number(c0.depois))) continue;
      recontagens.total++;
      if (Number(c0.antes) !== Number(c0.depois)) recontagens.mudou++;
    }
  }
  const pedidos = Number.isInteger(x.pedidos) && x.pedidos >= 0 ? x.pedidos : null;
  /* (10e2) o 🚶 caminho do dia: as viagens das separações do dia (sem as desfeitas), as trocas de rua e as voltas de cada uma */
  const cam = GCAM.viagens([{ linhas: doCaminho, dona: null }]);
  const viagens = { total: cam.viagens.length, trocas: 0, voltas: 0, ignoradas: cam.ignoradas };
  for (const v of cam.viagens) { const p = RCAM.percurso(v.paradas); viagens.trocas += p.trocas; viagens.voltas += p.voltas; }
  return { dia, visitas, descidas: descidas + descidasSep.size, pedidos, reposicoes, guardadas, recontagens, viagens };
}

/* (10e2) A FOTO DO ESPAÇO: `retrato` (lib/galpao-palete › retratoDoEspaco, as duas empresas — null: não saiu); `itens` (os itens
   DESTA empresa do 📏 espaço — [{ endereco, sku }], já sem a área de defeito: o GET /localizacao-espaco) */
const ESPALHADO = 3;   /* (o norte, 10e: "Produtos em 3+ posições — espalhado — cair") */
function espacoDe(o) {
  const x = o || {}, r = objeto(x.retrato) ? x.retrato : null;
  const onde = new Map();
  for (const it of Array.isArray(x.itens) ? x.itens : []) {
    const k = objeto(it) && it.sku != null ? String(it.sku).trim().toUpperCase() : '';
    if (!k || !it.endereco) continue;
    (onde.get(k) || onde.set(k, new Set()).get(k)).add(String(it.endereco));
  }
  let espalhados = 0;
  for (const s of onde.values()) if (s.size >= ESPALHADO) espalhados++;
  const num = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
  /* (20/12, 10e4) a ocupação das posições contadas — do galpão e de cada rua (lib/galpao-palete › retratoDoEspaco): só com a vizinha */
  const fracao = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1 ? v : null);
  const comViz = !!(r && r.vizinha_ok === true);
  let porRua = null;
  if (comViz && objeto(r.ocupacao_rua)) {
    porRua = {};
    for (const k of Object.keys(r.ocupacao_rua)) if (/^[A-Z]{1,2}$/.test(k) && fracao(r.ocupacao_rua[k]) !== null) porRua[k] = r.ocupacao_rua[k];
  }
  return { posicoes: r ? num(r.posicoes) : null, com_conta: r ? num(r.com_conta) : null,
    mal_usadas: comViz && Array.isArray(r.mal_usadas) ? r.mal_usadas.length : null, espalhados: Array.isArray(x.itens) ? espalhados : null,
    ocupacao: comViz ? fracao(r.ocupacao) : null, ocupacao_rua: porRua };
}

/* os pedidos conferidos no checkout naquele dia (a venda Full fora — Codex #1363, como lib/galpao-giro) | null sem os conferidos */
function pedidosDoDia(conferidos, dia) {
  if (!objeto(conferidos)) return null;
  let n = 0;
  for (const id of Object.keys(conferidos)) {
    const c = conferidos[id];
    if (!objeto(c)) continue;
    const t = Date.parse(c.conferido_em);
    if (!Number.isFinite(t) || diaSP(t) !== dia) continue;
    if (c.full_ml === true || c.sync_resolvido === 'full-ml-despachado') continue;
    n++;
  }
  return n;
}

/* os dias pedidos, do histórico lido: o que ele não cobre inteiro fica de fora (faltou) */
function calcular(o) {
  const x = o || {};
  const linhas = Array.isArray(x.linhas) ? x.linhas : [];
  const desfeitas = new Set();
  for (const l of linhas) if (objeto(l) && l.tipo === 'desfazer' && objeto(l.desfez) && l.desfez.id) desfeitas.add(String(l.desfez.id));
  const dias = {}, faltou = [];
  for (const dia of Array.isArray(x.dias) ? x.dias : []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dia))) continue;
    if (x.inteiro !== true && !(typeof x.antiga === 'string' && x.antiga && x.antiga <= inicioDoDia(dia))) {
      faltou.push({ dia, motivo: 'o histórico lido não chega no começo do dia (o fim do arquivo começa ' + (x.antiga || 'em nenhum lugar') + ')' });
      continue;
    }
    dias[dia] = doDia({ dia, linhas, desfeitas, zonaDe: x.zonaDe, pedidos: pedidosDoDia(x.conferidos, dia) });
  }
  return { dias, faltou };
}

/* ── o arquivo (na pasta de cache da empresa): { em, dias: { 'AAAA-MM-DD': registro } } ── */
function ler(arq) {
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); }
  catch (e) { return e && e.code === 'ENOENT' ? { ok: true, dados: { em: null, dias: {} } } : { ok: false, erro: 'não consegui ler o resultado guardado (' + ((e && e.message) || e) + ')' }; }
  let d;
  try { d = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'o arquivo do resultado está estragado' }; }
  if (!objeto(d) || !objeto(d.dias)) return { ok: false, erro: 'o arquivo do resultado está estragado (sem os dias)' };
  return { ok: true, dados: d };
}
function gravar(arq, dados) {
  const tmp = arq + '.tmp-' + process.pid;
  try {
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(dados));
    fs.renameSync(tmp, arq);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (e2) { /* (não chegou a existir) */ }
    return { ok: false, erro: 'não gravou o resultado (' + ((e && e.message) || e) + ')' };
  }
  return { ok: true };
}
/* o guardado com os dias novos por cima (o refeito vale); os mais velhos que MAX_DIAS saem */
function juntar(guardado, novos, agora) {
  const velhos = objeto(guardado) && objeto(guardado.dias) ? guardado.dias : {};
  const dias = Object.assign({}, velhos, objeto(novos) ? novos : {});
  /* (10e2) a foto do espaço é a da madrugada em que o dia foi ONTEM: o refeito (anteontem) sem foto fica com a que tinha */
  for (const d of Object.keys(objeto(novos) ? novos : {})) {
    if (!objeto(dias[d]) || dias[d].espaco !== undefined || !objeto(velhos[d]) || velhos[d].espaco === undefined) continue;
    dias[d] = Object.assign({}, dias[d], { espaco: velhos[d].espaco }, velhos[d].espaco_erro !== undefined ? { espaco_erro: velhos[d].espaco_erro } : {});
  }
  const corte = diaSP(agora - (MAX_DIAS - 1) * DIA_MS);
  for (const d of Object.keys(dias)) if (d < corte) delete dias[d];
  return { em: new Date(agora).toISOString(), dias };
}

function texto(r) {
  if (!r || r.ok !== true) return 'o resultado do dia não foi gravado: ' + String((r && r.erro) || 'erro desconhecido');
  const g = Object.keys(r.gravados || {}).sort();
  const pedaco = (d) => { const x = r.gravados[d]; return d + ' (' + x.visitas.total + ' visita' + (x.visitas.total === 1 ? '' : 's') + ', ' + x.descidas + ' descida' + (x.descidas === 1 ? '' : 's') + ', ' + x.reposicoes.total + ' reposiç' + (x.reposicoes.total === 1 ? 'ão' : 'ões') + ')'; };
  return (g.length ? 'gravado: ' + g.map(pedaco).join(' · ') : 'nenhum dia gravado') +
    ((r.faltou || []).length ? ' · ficou de fora: ' + r.faltou.map((f) => f.dia + ' — ' + f.motivo).join('; ') : '') +
    (r.espaco_erro ? ' · sem a foto do espaço: ' + r.espaco_erro : '');
}

module.exports = { ARQUIVO, MAX_DIAS, ZONAS, AEREAS, ESPALHADO, diaSP, inicioDoDia, doDia, espacoDe, pedidosDoDia, calcular, ler, gravar, juntar, texto };
