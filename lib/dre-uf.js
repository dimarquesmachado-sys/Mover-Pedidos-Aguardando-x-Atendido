'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-uf.js — A ALÍQUOTA INTERNA DO ICMS E O FCP DE CADA ESTADO, COM VIGÊNCIA (25/12/2026 — P6 de docs/NORTE-DRE-PRESUMIDO.md)

   O pedido do dono: "Criar as 27 linhas de destino … Carregar de fonte fiscal oficial ou tabela validada … Proibido generalizar 18% internos ou 2% de
   FCP para o Brasil. Usar um único cadastro central com histórico."

   É a REGRA GERAL de cada estado (mercadoria comum, consumidor final). Produto com alíquota, benefício ou base própria NÃO está aqui: a nota e a
   contabilidade mandam. `fcp` é só o adicional GERAL (RJ e AL); `fcp_lista` avisa que o estado cobra FCP de alguns produtos — quais, o sistema não sabe.
   A alíquota é SEM o FCP.

   De onde veio (25/12/2026): a lei de cada estado (`lei`), por uma tabela conferida em 04/11/2026 que cita e liga cada norma
   (https://berga.app/ferramentas/calculadora-difal), cruzada com outras tabelas de 2026. O portal nacional do DIFAL (dfe-portal.svrs.rs.gov.br) está
   desatualizado em vários estados. Em 2027, só o MS tem mudança publicada (Lei 6.666/2026, https://www.legisweb.com.br/noticia/?id=35271); reconferir em cada virada.

   O padrão mora aqui; o arquivo da empresa guarda só o que alguém MUDOU, a partir de um DIA (o MS muda no meio do mês), com o motivo. O que a pessoa
   editou manda, mesmo que a lei mude depois: quem grava é avisado. "Voltar ao padrão" é outra linha.
   SP não se muda aqui: a venda dentro do estado é o ICMS próprio (lib/dre-tributos, `interna`) — um número, um lugar só.
     { revisao, mudancas: [{ uf, de: 'AAAA-MM-DD', interna, fcp, motivo, por, em } | { uf, de, padrao: true, motivo, por, em }] }

     ler(arquivo) → { ok, estado } | { ok:false, erro }
     em(estado, uf, dia) → { uf, interna, fcp, fcp_lista, lei, editado, muda: { de, interna, fcp } | null }      muda: a próxima troca já marcada
     lista(estado, dia) → as 27
     gravar(arquivo, { revisao, uf, de, interna, fcp, motivo } | { revisao, uf, de, padrao: true, motivo }, quem, agora) → { ok, estado, lei: [{ de, interna, fcp }] } | { ok:false, status, erro }
       lei: as mudanças da lei, depois desse dia, que ficam por baixo do valor editado
   Percentual é o número da lei (20.5 = 20,5%), até 2 casas.
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const { UFS } = require('./dre-ie');

/* [interna, FCP geral, FCP só de alguns produtos, a lei] */
const GERAL = Object.freeze({
  AC: [19, 0, false, 'LC 55/1997, art. 18, I (LC 422/2022)'], AL: [20.5, 1, true, 'Lei 5.900/1996, art. 17, I, b (Lei 9.776/2025)'],
  AM: [20, 0, true, 'LC 19/1997, art. 12, I, b (LC 242/2022)'], AP: [18, 0, false, 'Lei 400/1997, art. 37 (Lei 1.949/2015)'],
  BA: [20.5, 0, true, 'Lei 7.014/1996, art. 15, I, a (Lei 14.629/2023)'], CE: [20, 0, true, 'Lei 18.665/2023, art. 65, I, g'],
  DF: [20, 0, true, 'Lei 1.254/1996, art. 18, II, c (Lei 7.326/2023)'], ES: [17, 0, true, 'Lei 7.000/2001, art. 20, I, a (Lei 12.020/2023)'],
  GO: [19, 0, true, 'Lei 11.651/1991, art. 27, I (Lei 22.460/2023)'], MA: [23, 0, true, 'Lei 7.799/2002, art. 23, III (Lei 12.426/2024)'],
  MG: [18, 0, true, 'Lei 6.763/1975, art. 12, I, d'], MS: [17, 0, true, 'Lei 1.810/1997, art. 41, III, a (Lei 6.666/2026)'],
  MT: [17, 0, true, 'Lei 7.098/1998, art. 14, I, a'], PA: [19, 0, false, 'Lei 5.530/1989, art. 12, VII (Lei 9.755/2022)'],
  PB: [20, 0, true, 'Lei 6.379/1996, art. 11, I (Lei 12.788/2023)'], PE: [20.5, 0, true, 'Lei 15.730/2016, art. 15, VII (Lei 18.305/2023)'],
  PI: [22.5, 0, true, 'Lei 4.257/1989, art. 23, I, c (Lei 8.558/2024)'], PR: [19.5, 0, true, 'Lei 11.580/1996, art. 14, VIII (Lei 21.850/2023)'],
  RJ: [20, 2, false, 'Lei 2.657/1996, art. 14, I (Lei 10.253/2023); FECP: LC 210/2023'], RN: [20, 0, true, 'Lei 6.968/1996, art. 27, I, a (Lei 11.999/2024)'],
  RO: [19.5, 0, true, 'Lei 688/1996, art. 27, I, c (Lei 5.634/2023)'], RR: [20, 0, false, 'Lei 59/1993, art. 32, I, d (Lei 1.767/2022)'],
  RS: [17, 0, true, 'RICMS/RS, Livro I, art. 27, X'], SC: [17, 0, false, 'Lei 10.297/1996, art. 19, I'],
  SE: [19, 0, true, 'Lei 3.796/1996, art. 18, I, j (Lei 9.176/2023)'], SP: [18, 0, true, 'Lei 6.374/1989, art. 34, I (Lei 17.470/2021)'],
  TO: [20, 0, true, 'Lei 1.287/2001, art. 27, II (Lei 4.141/2023)'],
});
/* a lei que muda depois: em ordem de dia */
const MUDA = Object.freeze({ MS: [{ de: '2027-03-11', interna: 19, fcp: 0 }] });

const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'dre-uf.json');
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const ehDia = (d) => { const m = typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) ? new Date(d + 'T00:00:00Z') : null; return !!m && !Number.isNaN(m.getTime()) && m.toISOString().slice(0, 10) === d; };
const ehPct = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const boa = (x) => ehObj(x) && UFS.includes(x.uf) && ehDia(x.de) && typeof x.motivo === 'string' && typeof x.por === 'string' && typeof x.em === 'string' && (x.padrao === true || (ehPct(x.interna, 1, 40) && ehPct(x.fcp, 0, 10)));

function ler(arq) {
  let txt; try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, estado: { revisao: 0, mudancas: [] } };
    return { ok: false, erro: 'não consegui ler as alíquotas dos estados (' + ((e && e.code) || 'erro de disco') + ')' };
  }
  let d; try { d = JSON.parse(txt); } catch (e) { d = null; }
  if (!ehObj(d) || !Array.isArray(d.mudancas) || !Number.isSafeInteger(d.revisao) || d.revisao !== d.mudancas.length || !d.mudancas.every(boa)) return { ok: false, erro: 'o arquivo das alíquotas dos estados está estragado' };
  return { ok: true, estado: { revisao: d.revisao, mudancas: d.mudancas } };
}
const daLei = (uf, dia) => (MUDA[uf] || []).reduce((v, m) => (m.de <= dia ? { interna: m.interna, fcp: m.fcp } : v), { interna: GERAL[uf][0], fcp: GERAL[uf][1] });
/* no dia, vale a mudança que começou por último; no mesmo dia, a gravada por último */
function valor(estado, uf, dia) {
  let x = null; for (const m of estado.mudancas) if (m.uf === uf && m.de <= dia && (!x || m.de >= x.de)) x = m;
  return x && !x.padrao ? { interna: x.interna, fcp: x.fcp, editado: true } : Object.assign(daLei(uf, dia), { editado: false });
}
function em(estado, uf, dia) {
  if (!UFS.includes(uf)) throw new Error('estado que não existe: ' + uf);
  const v = valor(estado, uf, dia); let muda = null;
  for (const de of [...new Set((MUDA[uf] || []).concat(estado.mudancas.filter((m) => m.uf === uf)).map((m) => m.de))].filter((d) => d > dia).sort()) { const n = valor(estado, uf, de); if (n.interna !== v.interna || n.fcp !== v.fcp) { muda = { de, interna: n.interna, fcp: n.fcp }; break; } }
  return { uf, interna: v.interna, fcp: v.fcp, fcp_lista: GERAL[uf][2], lei: GERAL[uf][3], editado: v.editado, muda };
}
const lista = (estado, dia) => UFS.map((uf) => em(estado, uf, dia));

function gravar(arq, pedido, quem, agora) {
  const nao = (erro, status) => ({ ok: false, status: status || 400, erro }), lido = ler(arq);
  if (!lido.ok) return nao(lido.erro + ' — nada foi mudado', 500);
  const e = lido.estado, q = ehObj(pedido) ? pedido : {}, volta = q.padrao === true;
  if (!Number.isSafeInteger(q.revisao)) return nao('falta a revisão — recarregue a tela');
  if (q.revisao !== e.revisao) return nao('outra pessoa mudou as alíquotas enquanto a tela estava aberta — recarregue', 409);
  if (!UFS.includes(q.uf)) return nao('escolha o estado');
  if (q.uf === 'SP') return nao('a venda dentro de SP se muda em Tributos, no ICMS próprio');   /* (um lugar só pra cada número) */
  if (!ehDia(q.de)) return nao('a partir de que dia?');
  if (!volta && !ehPct(q.interna, 1, 40)) return nao('a alíquota interna: um número de 1 a 40, com até 2 casas');
  if (!volta && !ehPct(q.fcp, 0, 10)) return nao('o FCP: um número de 0 a 10, com até 2 casas (0 se não tem)');
  const motivo = typeof q.motivo === 'string' ? q.motivo.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() : '';
  if (!motivo) return nao('diga o motivo (ex.: "a contabilidade informou")');
  if (motivo.length > 200) return nao('motivo: até 200 letras');
  if (e.mudancas.length >= 5000) return nao('chegou ao limite de mudanças', 500);
  const antes = valor(e, q.uf, q.de);
  if (volta ? !antes.editado : antes.editado && antes.interna === q.interna && antes.fcp === q.fcp) return nao('nada mudou: já está assim');
  e.mudancas.push(Object.assign({ uf: q.uf, de: q.de }, volta ? { padrao: true } : { interna: q.interna, fcp: q.fcp }, { motivo, por: String(quem || ''), em: new Date(agora == null ? Date.now() : agora).toISOString() }));
  e.revisao += 1;
  try { gravarAtomico(arq, JSON.stringify(e), { sincronizar: true }); } catch (err) { return nao('não gravou (' + ((err && err.code) || 'erro de disco') + ') — nada foi mudado', 500); }
  return { ok: true, estado: e, lei: volta ? [] : (MUDA[q.uf] || []).filter((m) => m.de > q.de && valor(e, q.uf, m.de).editado).map((m) => ({ de: m.de, interna: m.interna, fcp: m.fcp })) };
}
module.exports = { arquivo, ler, em, lista, gravar };
