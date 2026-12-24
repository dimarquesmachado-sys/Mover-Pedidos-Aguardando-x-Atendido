'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-ie.js — EM QUE ESTADOS A EMPRESA TEM INSCRIÇÃO ESTADUAL (IE), E DESDE QUANDO (24/12/2026; docs/NORTE-DRE-PRESUMIDO.md)

   O dono: "tem q ter um campo pra eu assinalar se tenho ou não a IE, pq aí não preciso tirar GNRE". Com a IE ativa no estado de destino, o
   DIFAL da venda é apurado e pago uma vez por mês; sem ela, é uma GNRE por venda. O IMPOSTO É O MESMO nos dois casos: nada aqui muda o
   resultado do DRE, só diz COMO a guia sai. Ninguém emite nem paga guia por aqui.

   Vale por DIA (a inscrição sai no meio do mês), por empresa. Guarda os períodos de cada estado e o histórico de quem marcou:
     { revisao, ufs: { RJ: [{ de: 'AAAA-MM-DD', ate: 'AAAA-MM-DD' | null, numero? }] }, historico: [{ ufs, tem, dia, numero?, por, em }] }
   O NÚMERO é de um estado só e é opcional (o dono, 24/12: "Faz armazenar o número da IE … fica um controle a mais"): fica como foi escrito, com pontos e
   traço. O repositório é público: número de verdade nunca entra aqui, nem em teste.
   Estado que ninguém marcou = sem IE (o padrão que não deixa guia sem pagar).

   MARCAR "tem" num estado que já tem = corrigir a data em que começou. MARCAR "não tem" a partir de um dia = fechar o período na véspera; no
   dia do começo ou antes = a marca estava errada, e o período sai.

     ler(arquivo) → { ok, estado } | { ok:false, erro }          temEm(estado, uf, dia) → boolean
     gravar(arquivo, { revisao, ufs: ['RJ'], tem, dia, numero? }, quem, agora) → { ok, estado } | { ok:false, status, erro }
     separar(difal, estado) → [{ uf, mensal, notas, valor }]     difal: o de lib/dre-notas › doMes ({ uf: { dia: { notas, valor } } })
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');

const UFS = Object.freeze('AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' '));
const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'dre-ie.json');
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const ehDia = (d) => { const m = typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) ? new Date(d + 'T00:00:00Z') : null; return !!m && !Number.isNaN(m.getTime()) && m.toISOString().slice(0, 10) === d; };
const vespera = (d) => new Date(Date.parse(d + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
const diaBR = (d) => d.split('-').reverse().join('/');

/* cada estado escreve a sua de um jeito (8 a 14 dígitos; em SP pode ter letra): confere só que parece uma inscrição */
const ehNumero = (n) => typeof n === 'string' && /^[0-9A-Z][0-9A-Z./ -]{0,23}$/.test(n) && n.trim() === n && n.replace(/\D/g, '').length >= 8 && n.replace(/\D/g, '').length <= 14;
/* os períodos de um estado: em ordem, sem se encostar por cima, e só o último pode estar aberto */
const periodosBons = (l) => Array.isArray(l) && l.length > 0 && l.every((p, i) => ehObj(p) && ehDia(p.de) && (p.numero === undefined || ehNumero(p.numero)) && (p.ate === null ? i === l.length - 1 : ehDia(p.ate) && p.ate >= p.de) && (!i || p.de > l[i - 1].ate));
function ler(arq) {
  let txt; try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, estado: { revisao: 0, ufs: {}, historico: [] } };
    return { ok: false, erro: 'não consegui ler as inscrições estaduais (' + ((e && e.code) || 'erro de disco') + ')' };
  }
  let d; try { d = JSON.parse(txt); } catch (e) { d = null; }
  if (!ehObj(d) || !ehObj(d.ufs) || !Array.isArray(d.historico) || !Number.isSafeInteger(d.revisao) || d.revisao !== d.historico.length || !Object.keys(d.ufs).every((u) => UFS.includes(u) && periodosBons(d.ufs[u])))
    return { ok: false, erro: 'o arquivo das inscrições estaduais está estragado' };
  return { ok: true, estado: { revisao: d.revisao, ufs: d.ufs, historico: d.historico } };
}
const doEstado = (estado, uf) => (Object.prototype.hasOwnProperty.call(estado.ufs, uf) ? estado.ufs[uf] : []);
const temEm = (estado, uf, dia) => doEstado(estado, uf).some((p) => p.de <= dia && (p.ate === null || dia <= p.ate));

function gravar(arq, pedido, quem, agora) {
  const nao = (erro, status) => ({ ok: false, status: status || 400, erro }), lido = ler(arq);
  if (!lido.ok) return nao(lido.erro + ' — nada foi mudado', 500);
  const e = lido.estado, q = ehObj(pedido) ? pedido : {};
  if (!Number.isSafeInteger(q.revisao)) return nao('falta a revisão — recarregue a tela');
  if (q.revisao !== e.revisao) return nao('outra pessoa mudou as inscrições enquanto a tela estava aberta — recarregue', 409);
  if (!Array.isArray(q.ufs) || !q.ufs.length || q.ufs.length > UFS.length || !q.ufs.every((u) => UFS.includes(u)) || new Set(q.ufs).size !== q.ufs.length) return nao('escolha os estados');
  if (typeof q.tem !== 'boolean') return nao('tem ou não tem a inscrição?');
  if (!ehDia(q.dia)) return nao('a partir de que dia?');
  /* sem o campo, o número guardado fica como está; vazio, apaga */
  const mexe = q.numero !== undefined, numero = mexe && typeof q.numero === 'string' ? q.numero.trim().toUpperCase() : '';
  if (mexe && (!q.tem || q.ufs.length !== 1)) return nao('o número é de um estado por vez');
  if (mexe && (typeof q.numero !== 'string' || (numero && !ehNumero(numero)))) return nao('esse número não parece uma inscrição estadual');
  if (e.historico.length >= 5000) return nao('chegou ao limite de mudanças', 500);
  const mudou = [];
  for (const uf of q.ufs) {
    const l = doEstado(e, uf).map((p) => Object.assign({}, p)), u = l[l.length - 1], aberto = u && u.ate === null ? u : null, antes = aberto ? l[l.length - 2] : u;
    if (q.tem) {
      if (aberto && aberto.de === q.dia && (!mexe || numero === (aberto.numero || ''))) continue;
      if (antes && q.dia <= antes.ate) return nao(uf + ' já teve a inscrição até ' + diaBR(antes.ate) + ': a nova começa depois disso');
      const x = aberto || { ate: null }; x.de = q.dia; if (!aberto) l.push(x);
      if (numero) x.numero = numero; else if (mexe) delete x.numero;
    } else {
      if (!aberto) continue;
      if (q.dia <= aberto.de) l.pop(); else aberto.ate = vespera(q.dia);
    }
    if (l.length) e.ufs[uf] = l; else delete e.ufs[uf];
    mudou.push(uf);
  }
  if (!mudou.length) return nao('nada mudou: já está assim');
  e.historico.push(Object.assign({ ufs: mudou, tem: q.tem, dia: q.dia }, mexe ? { numero } : {}, { por: String(quem || ''), em: new Date(agora == null ? Date.now() : agora).toISOString() }));
  e.revisao += 1;
  try { gravarAtomico(arq, JSON.stringify(e), { sincronizar: true }); } catch (err) { return nao('não gravou (' + ((err && err.code) || 'erro de disco') + ') — nada foi mudado', 500); }
  return { ok: true, estado: e };
}

/* o DIFAL das vendas do mês em duas filas: a da GNRE por venda e a da guia do mês. O estado que ganhou a IE no meio do mês aparece nas duas */
function separar(difal, estado) {
  const m = new Map();
  for (const uf of Object.keys(difal)) for (const dia of Object.keys(difal[uf])) {
    const mensal = temEm(estado, uf, dia), k = uf + mensal, x = m.get(k) || m.set(k, { uf, mensal, notas: 0, valor: 0 }).get(k);
    x.notas += difal[uf][dia].notas; x.valor += difal[uf][dia].valor;
  }
  return Array.from(m.values()).sort((a, b) => a.mensal - b.mensal || b.valor - a.valor || (a.uf < b.uf ? -1 : 1));
}

module.exports = { UFS, arquivo, ler, temEm, gravar, separar };
