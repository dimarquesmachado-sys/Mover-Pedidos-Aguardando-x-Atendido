'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/dre-tributos.js — OS TRIBUTOS DO LUCRO PRESUMIDO JÁ CONFIGURADOS, COM VIGÊNCIA (23/12/2026 — P2 de docs/NORTE-DRE-PRESUMIDO.md)

   O dono: "Quero abrir a DRE de janeiro com os tributos, percentuais, faixas, datas e fórmulas já configurados. O sistema deve identificar
   sozinho quando cada regra se aplica. Eu só edito se precisar."

   O PADRÃO NÃO É COPIADO PRO ARQUIVO DA EMPRESA: ele mora aqui, e o arquivo guarda só o que alguém MUDOU. Por isso abrir, reiniciar ou
   atualizar o sistema não duplica tributo, não ressuscita o que foi desligado e não apaga edição — não há o que instalar. Só vale no mês em que
   o regime configurado é o Presumido (lib/dre-config › regimeDoMes): a empresa no Simples não vê nada daqui.

   MUDAR É "A PARTIR DE UM MÊS", com o motivo: cada mudança é uma linha a mais no arquivo (quem, quando, o que era e o que ficou), nunca por
   cima da outra. No mês, vale a última que já começou. O QUE A PESSOA EDITOU MANDA, mesmo que a lei troque aquele número depois (o dono, 23/12:
   "se a Contabilidade falar que é X, eu entro no sistema e altero e passa a valer X"): a prévia avisa que a lei muda, e quem edita decide. O que
   ela não editou segue a lei: o PIS com percentual editado em janeiro acaba em março do mesmo jeito. O DESLIGADO por alguém não volta sozinho.
   "Restaurar o padrão" é outra linha, que devolve o tributo ao que está aqui.
   O tributo que alguém já tinha cadastrado à mão (config.tributos) com o mesmo nome vale como mudança no período dele: é um tributo só.

   O modo de cada vigência:
     conta     tem percentual e entra na conta                    apuracao  o valor vem da nota ou da apuração (sem percentual a preencher)
     teste     sai na nota e NÃO conta (CBS e IBS até 02/2027)    zero      zero pela regra geral, com exceção a conferir (o IPI de março)
     se        só se o item se enquadrar (o Seletivo de março)
     fora      não se aplica (o PIS depois de fevereiro)          falta     tem que ser informado: é pendência, nunca zero
   O PONTO DE PARTIDA é o dos dois arquivos que o dono mandou ("configura agora inicialmente exatamente conforme o apontamento").
   Percentual é o número da lei (0.65 = 0,65%), até 4 casas; dinheiro, em centavos. Conferido em 23/12/2026: ver `fonte`.

   doMes(config, estado, 'AAAA-MM')     → { id: { nome, grupo, modo, campos, texto, editado, a_mao, nao_entra } }   (config: lib/dre-config; estado: ler().estado)
     visto ('AAAA-MM', opcional): sem as mudanças que só começam depois desse mês — a edição de fevereiro não mexe na conta de janeiro, mesmo
     quando ela olha março pra saber da troca que a LEI já tem marcada
   doAno(config, estado, ano)           → { ano, periodos: [{ de, ate, tributos }] } — os meses seguidos em que nada muda; fora do Presumido, nada
   pendencias(config, estado, mes)      → [texto]
   ler(arquivo)                         → { ok, estado: { revisao, mudancas } } | { ok:false, erro }
   gravar(arquivo, config, { revisao, acao: 'mudar'|'restaurar', tributo, de, campos?, liga?, motivo, previa? }, quem, agora)
                                        → { ok, estado, mudanca, seguintes, lei } | { ok:false, status, erro }   (previa: diz como ficaria e não grava;
                                          seguintes: os meses à frente em que o tributo muda de novo, com o que passa a valer; lei: os meses à frente em que a
                                          lei troca um número que ficou editado: [{ de, texto }])
   texto(id, modo, campos)              → o tributo numa linha ("9% · presunção 12% (14,4% no excedente)")
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const { REGRAS, LIMITES } = require('./dre-presumido');
const { regimeDoMes } = require('./dre-config');

const p = (milionesimos) => milionesimos / 10000;
const LEI = Object.freeze({
  presumido: { nome: 'LC 224/2025, art. 4º, com a LC 239/2026; IN RFB 2.305/2025', url: 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp224.htm' },
  transicao: { nome: 'Comunicado RFB/CGIBS de 23/12/2026', url: 'https://www.cgibs.gov.br/comite-gestor-do-ibs-e-receita-federal-emitem-comunicado-conjunto-sobre-adiamento-da-reforma-tributaria' },
  pis: { nome: 'Leis 9.715 e 9.718/1998 (cumulativo), até 28/02/2027 pelo comunicado RFB/CGIBS', url: 'https://www.planalto.gov.br/ccivil_03/leis/l9718.htm' },
  importacao: { nome: 'Lei 10.865/2004, até 28/02/2027 pelo comunicado RFB/CGIBS; depois, CBS e IBS na importação', url: 'https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/lei/l10.865.htm' },
  estado: { nome: 'Legislação de cada estado', url: 'https://legislacao.fazenda.sp.gov.br/' },
});
/* os campos que se editam: percentual, dinheiro (centavos) */
const CAMPOS = Object.freeze({ percentual: ['Percentual', 'pct'], presuncao: ['Presunção', 'pct'], acrescimo: ['Acréscimo na presunção', 'pct'], adicional: ['Adicional', 'pct'], adicional_mes: ['Base sem adicional, por mês', 'dinheiro'],
  trimestre: ['Receita por trimestre', 'dinheiro'], ano: ['Receita no ano', 'dinheiro'], estadual: ['Parte estadual', 'pct'], municipal: ['Parte municipal', 'pct'],
  interna: ['Venda dentro de SP', 'pct'], importado: ['Pra outro estado, importado', 'pct'], uf12: ['Pra MG, PR, RJ, RS e SC', 'pct'], uf7: ['Pros outros estados', 'pct'], adicional_itens: ['Adicional só dos itens enquadrados', 'pct'] });
/* cada vigência: a partir de `de` (a 1ª: desde sempre). Tudo que muda na lei muda AQUI */
const vem = (regra) => regra.acrescimos.map((a) => ({ de: a.de, campos: { acrescimo: p(a.valor) } }));
const PADRAO = Object.freeze([
  { id: 'irpj', nome: 'IRPJ', grupo: 'lucro', periodo: 'trimestral', fonte: LEI.presumido, nomes: ['irpj', 'imposto de renda'], vigencias: [{ de: null, modo: 'conta', campos: { presuncao: p(REGRAS.irpj.presuncao), percentual: p(REGRAS.irpj.aliquota), adicional: p(REGRAS.irpj.adicional), adicional_mes: LIMITES.adicional_mes, acrescimo: 0 } }, ...vem(REGRAS.irpj)] },
  { id: 'csll', nome: 'CSLL', grupo: 'lucro', periodo: 'trimestral', fonte: LEI.presumido, nomes: ['csll'], vigencias: [{ de: null, modo: 'conta', campos: { presuncao: p(REGRAS.csll.presuncao), percentual: p(REGRAS.csll.aliquota), acrescimo: 0 } }, ...vem(REGRAS.csll)] },
  { id: 'faixa', nome: 'Faixa da presunção maior', grupo: 'lucro', periodo: 'trimestral', fonte: LEI.presumido, nomes: [], vigencias: [{ de: null, modo: 'conta', campos: { trimestre: LIMITES.trimestre, ano: LIMITES.ano } }] },
  { id: 'pis', nome: 'PIS', grupo: 'venda', periodo: 'mensal', fonte: LEI.pis, nomes: ['pis'], vigencias: [{ de: null, modo: 'conta', campos: { percentual: 0.65 } }, { de: '2027-03', modo: 'fora', campos: {} }] },
  { id: 'cofins', nome: 'Cofins', grupo: 'venda', periodo: 'mensal', fonte: LEI.pis, nomes: ['cofins'], vigencias: [{ de: null, modo: 'conta', campos: { percentual: 3 } }, { de: '2027-03', modo: 'fora', campos: {} }] },
  { id: 'cbs', nome: 'CBS', grupo: 'venda', periodo: 'mensal', fonte: LEI.transicao, nomes: ['cbs'], vigencias: [{ de: null, modo: 'fora', campos: {} }, { de: '2027-01', modo: 'teste', campos: { percentual: 10.4 } }, { de: '2027-03', modo: 'conta', campos: { percentual: 10.4 } }, { de: '2028-01', modo: 'falta', campos: { percentual: null } }] },
  { id: 'ibs', nome: 'IBS', grupo: 'venda', periodo: 'mensal', fonte: LEI.transicao, nomes: ['ibs'], vigencias: [{ de: null, modo: 'fora', campos: {} }, { de: '2027-01', modo: 'teste', campos: { estadual: 0.05, municipal: 0.05 } }, { de: '2027-03', modo: 'conta', campos: { estadual: 0.05, municipal: 0.05 } }, { de: '2028-01', modo: 'falta', campos: { estadual: null, municipal: null } }] },
  { id: 'icms', nome: 'ICMS próprio', grupo: 'venda', periodo: 'mensal', fonte: LEI.estado, nomes: ['icms', 'icms proprio'], vigencias: [{ de: null, modo: 'apuracao', campos: { interna: 18, importado: 4, uf12: 12, uf7: 7 } }] },
  { id: 'difal', nome: 'ICMS DIFAL de vendas', grupo: 'venda', periodo: 'mensal', fonte: LEI.estado, nomes: ['difal', 'icms difal', 'icms difal de vendas'], vigencias: [{ de: null, modo: 'apuracao', campos: {} }] },
  { id: 'fcp', nome: 'FCP', grupo: 'venda', periodo: 'mensal', fonte: LEI.estado, nomes: ['fcp'], vigencias: [{ de: null, modo: 'apuracao', campos: {} }] },
  { id: 'icms-st', nome: 'ICMS-ST', grupo: 'venda', periodo: 'mensal', fonte: LEI.estado, nomes: ['icms st', 'st'], vigencias: [{ de: null, modo: 'apuracao', campos: {} }] },
  { id: 'ipi', nome: 'IPI nas saídas', grupo: 'venda', periodo: 'mensal', fonte: LEI.transicao, nomes: ['ipi', 'ipi nas saidas'], vigencias: [{ de: null, modo: 'apuracao', campos: {} }, { de: '2027-03', modo: 'zero', campos: {} }] },
  { id: 'seletivo', nome: 'Imposto Seletivo', grupo: 'venda', periodo: 'mensal', fonte: LEI.transicao, nomes: ['imposto seletivo', 'is'], vigencias: [{ de: null, modo: 'fora', campos: {} }, { de: '2027-03', modo: 'se', campos: {} }] },
  { id: 'pis-importacao', nome: 'PIS na importação', grupo: 'importacao', periodo: 'mensal', fonte: LEI.importacao, nomes: ['pis importacao'], vigencias: [{ de: null, modo: 'conta', campos: { percentual: 2.1 } }, { de: '2027-03', modo: 'fora', campos: {} }] },
  { id: 'cofins-importacao', nome: 'Cofins na importação', grupo: 'importacao', periodo: 'mensal', fonte: LEI.importacao, nomes: ['cofins importacao'], vigencias: [{ de: null, modo: 'conta', campos: { percentual: 9.65, adicional_itens: 0.4 } }, { de: '2027-03', modo: 'fora', campos: {} }] },
]);
const DO_ID = new Map(PADRAO.map((t) => [t.id, t]));

const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'dre-tributos.json');
const ehMes = (m) => typeof m === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const mesBR = (m) => m.slice(5) + '/' + m.slice(0, 4);
const chave = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/* os campos que o tributo tem em alguma vigência: são os que se editam */
const camposDe = (t) => [...new Set(t.vigencias.flatMap((v) => Object.keys(v.campos)))];

class Recusa extends Error { constructor(m, status) { super(m); this.status = status || 400; } }
const recusar = (m, status) => { throw new Recusa(m, status); };
function valorBom(campo, v) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return false;
  return CAMPOS[campo][1] === 'dinheiro' ? Number.isSafeInteger(v) && v <= 1e13 : v <= 100 && Math.abs(v * 10000 - Math.round(v * 10000)) < 1e-6;
}

/* não conta enquanto alguém não disser que conta */
const PARADO = ['fora', 'zero', 'se'];
const mesmos = (a, b) => JSON.stringify([a.modo, Object.entries(a.campos).sort()]) === JSON.stringify([b.modo, Object.entries(b.campos).sort()]);
/* o nome que a tela mostra sempre vale, além dos apelidos (Codex #1642) */
const ehEle = (t, nome) => { const c = chave(nome); return c === chave(t.nome) || t.nomes.includes(c); };
const seguinte = (m) => (m.slice(5) === '12' ? (+m.slice(0, 4) + 1) + '-01' : m.slice(0, 5) + String(+m.slice(5) + 1).padStart(2, '0'));
/* os meses, de `de` em diante, em que o tributo pode mudar: a lei, as mudanças, o cadastro à mão (quando começa e quando acaba) e a volta ao Presumido */
function viradas(t, config, estado, de) {
  const ms = [de].concat(t.vigencias.map((v) => v.de), estado.mudancas.filter((k) => k.tributo === t.id).map((k) => k.de), config.regimes.map((x) => x.de));
  for (const x of config.tributos) if (ehEle(t, x.nome)) ms.push(x.de, x.ate && seguinte(x.ate));
  return [...new Set(ms)].filter((m) => { if (!m || m < de) return false; const g = regimeDoMes(config, m); return g.ok && g.regime === 'presumido'; }).sort();
}
/* um tributo num mês: a lei, o cadastro à mão e as mudanças, na ordem em que começam */
function noMes(t, config, estado, mes) {
  const passos = t.vigencias.map((v) => ({ de: v.de || '', ordem: 0, lei: v }));
  /* o cadastrado à mão com o mesmo nome (de antes do padrão): vale no período dele, e é um tributo só */
  const m = config.tributos.find((x) => ehEle(t, x.nome) && x.de <= mes && (x.ate === null || mes <= x.ate));
  if (m) passos.push({ de: m.de, ordem: 1, mao: m });
  for (const x of estado.mudancas) if (x.tributo === t.id) passos.push({ de: x.de, ordem: 2, muda: x });
  const lei = { modo: null, campos: {} }, r = { modo: null, campos: {} }; let desligado = false, aMao = false, naoEntra = null, meus = new Set();   /* meus: o que alguém editou — a lei de depois não troca */
  /* (a ordenação do JS é estável: no mesmo mês, a última que alguém fez fica por cima) */
  for (const q of passos.filter((k) => k.de <= mes).sort((a, b) => (a.de < b.de ? -1 : a.de > b.de ? 1 : a.ordem - b.ordem))) {
    if (q.lei) {
      if (q.lei.modo && q.lei.modo !== lei.modo) { lei.modo = q.lei.modo; if (!meus.has('modo')) r.modo = q.lei.modo; }
      for (const k of Object.keys(q.lei.campos)) if (q.lei.campos[k] !== lei.campos[k]) { lei.campos[k] = q.lei.campos[k]; if (!meus.has(k)) r.campos[k] = q.lei.campos[k]; }
    } else if (q.mao) {   /* (o que começou antes de a lei ligar o tributo também vale: Codex #1642) */
      /* o IBS à mão é o total; aqui ele tem duas partes, iguais como as da lei (Codex #1642) */
      if (t.id === 'ibs' && q.mao.percentual !== null) { r.campos.estadual = Math.round(q.mao.percentual * 5000) / 10000; r.campos.municipal = Math.round((q.mao.percentual - r.campos.estadual) * 10000) / 10000; meus.add('estadual').add('municipal'); aMao = true; }
      else if (q.mao.percentual !== null && !camposDe(t).includes('percentual')) naoEntra = q.mao.percentual;   /* o ICMS à mão: o valor vem da nota. Não some calado */
      for (const k of ['percentual', 'presuncao']) if (q.mao[k] !== null && camposDe(t).includes(k)) { r.campos[k] = q.mao[k]; meus.add(k); aMao = true; }
    } else if (q.muda.restaura) { r.modo = lei.modo; r.campos = Object.assign({}, lei.campos); desligado = false; aMao = false; meus = new Set(); }
    else {
      if (q.muda.liga === false) desligado = true;
      if (q.muda.liga === true) { desligado = false; if (PARADO.includes(r.modo)) { r.modo = camposDe(t).length ? 'conta' : 'apuracao'; meus.add('modo'); } }
      for (const k of Object.keys(q.muda.campos)) { r.campos[k] = q.muda.campos[k]; meus.add(k); }
    }
  }
  const arruma = (x) => {
    const campos = x.modo === 'fora' ? {} : Object.assign({}, x.campos);
    /* ligado antes de a lei dar os números: o que falta é falta, não campo ausente (Codex #1642) */
    if (x.modo === 'conta') for (const k of camposDe(t)) if (!tem(campos, k)) campos[k] = null;
    const falta = Object.values(campos).some((v) => v === null);
    return { modo: x.modo === 'conta' && falta ? 'falta' : x.modo === 'falta' && !falta ? 'conta' : x.modo, campos };
  };
  const padrao = arruma(lei), fim = arruma(desligado ? { modo: 'fora', campos: {} } : r);
  return Object.assign(fim, { editado: !mesmos(fim, padrao), a_mao: aMao && !mesmos(fim, padrao), nao_entra: naoEntra, padrao });
}
function doMes(config, estado, mes, visto) {
  if (visto) estado = { revisao: estado.revisao, mudancas: estado.mudancas.filter((x) => x.de <= visto) };
  if (!ehMes(mes)) throw new Error('dre-tributos: mês inválido');
  const fora = {};
  for (const t of PADRAO) { const r = noMes(t, config, estado, mes); delete r.padrao; fora[t.id] = Object.assign({ nome: t.nome, grupo: t.grupo, periodo: t.periodo }, r, { texto: texto(t.id, r.modo, r.campos) }); }
  return fora;
}
const br = (v) => String(v).replace('.', ',') + '%';
const reais = (c) => 'R$ ' + (c / 100).toLocaleString('pt-BR', c % 100 ? { minimumFractionDigits: 2 } : { maximumFractionDigits: 0 });
/* conta em décimos de milésimo pra 8 × 1,2 não virar 9,600000000000001 */
const maior = (c) => br(Math.round(c.presuncao * (100 + c.acrescimo) * 100) / 10000);
function texto(id, modo, c) {
  if (modo === 'fora') return 'não se aplica';
  if (modo === 'falta') return 'falta informar';
  if (modo === 'se') return 'só se o item se enquadrar';
  if (modo === 'apuracao') return 'o valor vem da nota' + (id === 'icms' ? ' · referência: ' + br(c.interna) + ' em SP; pra outro estado, ' + br(c.importado) + ' (importado), ' + br(c.uf12) + ' (MG, PR, RJ, RS, SC) ou ' + br(c.uf7) : '');
  if (modo === 'zero') return 'zero (exceção a conferir)';
  const v = id === 'irpj' ? br(c.percentual) + ' + ' + br(c.adicional) + ' acima de ' + reais(c.adicional_mes) + ' de base por mês · presunção ' + br(c.presuncao) + ' (' + maior(c) + ' no excedente)'
    : id === 'csll' ? br(c.percentual) + ' · presunção ' + br(c.presuncao) + ' (' + maior(c) + ' no excedente)'
      : id === 'faixa' ? 'acima de ' + reais(c.trimestre) + ' no trimestre · ' + reais(c.ano) + ' no ano'
        : id === 'ibs' ? br(Math.round((c.estadual + c.municipal) * 10000) / 10000) + ' (' + br(c.estadual) + ' estado + ' + br(c.municipal) + ' município)' : br(c.percentual) + (id === 'pis' || id === 'cofins' ? ' sobre a venda, sem o ICMS' : id === 'cofins-importacao' ? ' (+ ' + br(c.adicional_itens) + ' só nos itens enquadrados)' : '');
  return modo === 'teste' ? v + ' na nota, só teste: não conta' : v;
}
function doAno(config, estado, ano) {
  if (!Number.isInteger(ano) || ano < 2020 || ano > 2099) throw new Error('dre-tributos: ano inválido');
  const periodos = []; let ultima = null;
  for (let n = 1; n <= 12; n++) {
    const mes = ano + '-' + String(n).padStart(2, '0'), g = regimeDoMes(config, mes);
    if (!g.ok || g.regime !== 'presumido') { ultima = null; continue; }
    const tributos = doMes(config, estado, mes), s = JSON.stringify(tributos);
    if (s === ultima) periodos[periodos.length - 1].ate = mes; else periodos.push({ de: mes, ate: mes, tributos });
    ultima = s;
  }
  return { ano, periodos };
}
function pendencias(config, estado, mes) {
  const g = regimeDoMes(config, mes);
  if (!g.ok || g.regime !== 'presumido') return [];
  const f = Object.values(doMes(config, estado, mes)).filter((t) => t.modo === 'falta').map((t) => t.nome);
  return f.length ? ['Falta o percentual em ' + mesBR(mes) + ': ' + f.join(', ')] : [];
}

const vazio = () => ({ revisao: 0, mudancas: [] });
const valeu = (v) => ehObj(v) && typeof v.modo === 'string' && typeof v.texto === 'string';
function mudancaBoa(x) {
  const t = ehObj(x) && DO_ID.get(x.tributo);
  return !!t && ehMes(x.de) && typeof x.motivo === 'string' && typeof x.por === 'string' && typeof x.em === 'string' && typeof x.restaura === 'boolean' && (x.liga === null || typeof x.liga === 'boolean') && valeu(x.era) && valeu(x.ficou) && ehObj(x.campos) &&
    Object.keys(x.campos).every((k) => camposDe(t).includes(k) && valorBom(k, x.campos[k]));
}
function ler(arq) {
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, estado: vazio() };
    return { ok: false, erro: 'não consegui ler as mudanças dos tributos (' + ((e && e.code) || 'erro de disco') + ')' };
  }
  let d; try { d = JSON.parse(txt); } catch (e) { d = null; }
  if (!ehObj(d) || !Number.isSafeInteger(d.revisao) || !Array.isArray(d.mudancas) || d.revisao !== d.mudancas.length || !d.mudancas.every(mudancaBoa)) return { ok: false, erro: 'o arquivo das mudanças dos tributos está estragado' };
  return { ok: true, estado: { revisao: d.revisao, mudancas: d.mudancas } };
}

function gravar(arq, config, pedido, quem, agora) {
  const lido = ler(arq);
  if (!lido.ok) return { ok: false, status: 500, erro: lido.erro + ' — nada foi mudado' };
  const estado = lido.estado, q = ehObj(pedido) ? pedido : {};
  let mudanca = null; const seguintes = [], lei = [];
  try {
    if (!Number.isSafeInteger(q.revisao)) recusar('falta a revisão — recarregue a tela');
    if (q.revisao !== estado.revisao) recusar('outra pessoa mudou os tributos enquanto a tela estava aberta — recarregue', 409);
    if (estado.mudancas.length >= 2000) recusar('chegou ao limite de mudanças', 500);
    const t = DO_ID.get(q.tributo);
    if (!t) recusar('tributo desconhecido — recarregue a tela');
    if (!ehMes(q.de)) recusar('diga a partir de que mês');
    const g = regimeDoMes(config, q.de);
    if (!g.ok || g.regime !== 'presumido') recusar('em ' + mesBR(q.de) + ' o regime não é o Lucro Presumido');
    const motivo = typeof q.motivo === 'string' ? q.motivo.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() : '';
    if (!motivo && q.previa !== true) recusar('diga o motivo (ex.: "a contabilidade informou")');
    if (motivo.length > 200) recusar('motivo: até 200 letras');
    const antes = noMes(t, config, estado, q.de), x = { tributo: t.id, de: q.de, motivo, por: String(quem || ''), em: new Date(agora == null ? Date.now() : agora).toISOString(), restaura: q.acao === 'restaurar', liga: null, campos: {} };
    if (q.acao === 'mudar') {
      const c = ehObj(q.campos) ? q.campos : {};
      for (const k of Object.keys(c)) {
        if (!camposDe(t).includes(k)) recusar('"' + k + '" não é um campo de ' + t.nome);
        if (!valorBom(k, c[k])) recusar(CAMPOS[k][0] + ': ' + (CAMPOS[k][1] === 'pct' ? 'de 0 a 100, com até 4 casas' : 'valor inválido'));
        if (antes.campos[k] !== c[k]) x.campos[k] = c[k];
      }
      if (q.liga !== undefined && q.liga !== null) {
        if (typeof q.liga !== 'boolean') recusar('conta ou não se aplica?');
        if (q.liga && antes.modo === 'teste') recusar(t.nome + ' em ' + mesBR(q.de) + ' ainda é teste: não conta');
        if (q.liga === PARADO.includes(antes.modo) || (!q.liga && antes.modo !== 'fora')) x.liga = q.liga;
      }
      if (antes.modo === 'fora' && x.liga !== true) recusar(Object.keys(x.campos).length ? t.nome + ' não se aplica em ' + mesBR(q.de) + ' — marque que conta' : 'nada mudou');
      if (x.liga === false) x.campos = {};
      if (x.liga === null && !Object.keys(x.campos).length) recusar('nada mudou');
    } else if (q.acao !== 'restaurar') recusar('ação desconhecida');
    /* como era cada mês dali pra frente: restaurar o que hoje dá igual ainda pode mudar lá na frente (o editado que segurava a lei — Codex #1642) */
    const meses = viradas(t, config, estado, q.de), eram = meses.map((m) => noMes(t, config, estado, m));
    estado.mudancas.push(x); estado.revisao += 1;
    const depois = noMes(t, config, estado, q.de), linha = (r) => ({ modo: r.modo, texto: texto(t.id, r.modo, r.campos) });
    if (x.liga === true && depois.modo === 'falta') recusar('pra ' + t.nome + ' contar, falta o percentual');
    if (meses.every((m, i) => mesmos(eram[i], noMes(t, config, estado, m)))) recusar(x.restaura ? 'já está no padrão em ' + mesBR(q.de) : 'nada mudou');
    x.era = linha(antes); x.ficou = linha(depois);
    mudanca = x;
    /* o que a lei ou outra mudança troca mais pra frente: dito antes de gravar, pra ninguém achar que vale pra sempre */
    let ant = depois;
    for (const m of meses.slice(1)) {
      const r = noMes(t, config, estado, m); if (!mesmos(ant, r)) seguintes.push(Object.assign({ de: m }, linha(r)));
      if (Object.keys(x.campos).some((k) => tem(r.padrao.campos, k) && r.padrao.campos[k] !== ant.padrao.campos[k] && r.campos[k] === x.campos[k] && r.campos[k] !== r.padrao.campos[k])) lei.push({ de: m, texto: linha(r.padrao).texto });
      ant = r;
    }
  } catch (e) { if (e instanceof Recusa) return { ok: false, status: e.status, erro: e.message }; throw e; }
  if (q.previa === true) return { ok: true, previa: true, mudanca, seguintes, lei };
  try { gravarAtomico(arq, JSON.stringify(estado), { sincronizar: true }); } catch (e) { return { ok: false, status: 500, erro: 'não gravou a mudança (' + ((e && e.code) || 'erro de disco') + ') — nada foi mudado' }; }
  return { ok: true, estado, mudanca, seguintes, lei };
}

/* o que a tela precisa saber de cada tributo, além dos valores */
const cadastro = () => PADRAO.map((t) => ({ id: t.id, nome: t.nome, grupo: t.grupo, periodo: t.periodo, fonte: t.fonte, campos: camposDe(t).map((k) => ({ id: k, nome: CAMPOS[k][0], tipo: CAMPOS[k][1] })) }));
/* o tributo pronto que tem este nome (o cadastro à mão não repete o que já vem) */
const jaVemPronto = (nome) => { const t = PADRAO.find((x) => ehEle(x, nome)); return t ? t.nome : null; };

module.exports = { arquivo, ler, gravar, doMes, doAno, pendencias, cadastro, jaVemPronto, texto };
