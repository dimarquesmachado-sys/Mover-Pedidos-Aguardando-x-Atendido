'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-exportar.js — O MÊS DO DRE PRA CONTABILIDADE: a planilha, o PDF e os anexos, num .zip (24/12/2026 — D8 de docs/NORTE-DRE.md)

   O dono: "um DRE de verdade … q possa ser exportado mensalmente pra mandarmos pra nossa contabilidade".
     DRE-<empresa>-AAAA-MM.xlsx   abas: DRE (as linhas da tela, no confirmado e com o previsto) · Lançamentos · Impostos (só no Lucro Presumido) · Avisos
     DRE-<empresa>-AAAA-MM.pdf    o DRE, os impostos e os avisos, desenhados das MESMAS abas (lib/dre-pdf)
     anexos/<lançamento>-<anexo> <nome>   um arquivo por anexo lançado; a coluna Anexos da planilha tem o mesmo nome
   Nada é calculado aqui: as linhas são as da tela (lib/dre-linhas). "sem dado" vai escrito, nunca zero nem célula vazia. O anexo que não abriu é dito na
   linha dele e nos Avisos. O mês em andamento sai com o aviso.

     tamanho(lancamentos) → bytes dos anexos
     pacote({ empresa, mes, d, lancado, quem, agora, lerAnexo(id, ext), semAnexos?, fechado? }) → Promise<{ nome, zip, anexos, falhos }>
       d: a resposta do /dre-mes-ler · lancado: { lancamentos, categorias, socios } (o /dre-lancamentos-ler)
   ═══════════════════════════════════════════════════════════════════════════════ */
const AdmZip = require('adm-zip');
const { gerar } = require('./planilha-xlsx');
const PDF = require('./dre-pdf');
const { linhasDoMes, foraDaSoma } = require('./dre-linhas');
const MAX_ANEXOS = 80 * 1024 * 1024;
const TIPO = { despesa: 'Despesa', receita: 'Receita', retirada: 'Saque de sócio', imposto: 'Imposto das vendas', conferencia: 'Já contado nos pedidos', guia: 'Guia de imposto', credito: 'Crédito de imposto' };
const dinheiro = (c) => (c === null || c === undefined ? 'sem dado' : c / 100), dia = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : ''), mesBR = (m) => m.slice(5) + '/' + m.slice(0, 4);
const quando = (t) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
const bruto = (t) => String(t == null ? '' : t).replace(/(\d{4})-(\d\d)-(\d\d)/g, '$3/$2/$1');
/* nome de arquivo que abre em qualquer computador */
const nomeSeguro = (t) => String(t).normalize('NFC').replace(/[^\p{L}\p{N} ._()-]+/gu, ' ').replace(/\s+/g, ' ').trim();
const nomeDoAnexo = (l, a) => nomeSeguro(l.id + '-' + a.id + ' ' + a.nome);
const tamanho = (lancamentos) => lancamentos.reduce((s, l) => s + l.anexos.reduce((t, a) => t + a.bytes, 0), 0);

function abaDre(d) {
  const conf = linhasDoMes(d, 'confirmado'), prev = linhasDoMes(d, 'com_previsto'), linhas = [], vistos = new Set();
  /* a despesa que só tem previsto não está na lista do confirmado: ali ela é zero de verdade */
  for (const l of prev.concat(conf.filter((x) => !prev.some((y) => y.id === x.id)))) { if (vistos.has(l.id)) continue; vistos.add(l.id); const c = conf.find((x) => x.id === l.id), p = prev.find((x) => x.id === l.id); linhas.push([(l.total ? '= ' : '') + l.nome, dinheiro(c ? c.v : 0), dinheiro(p ? p.v : 0)]); }
  const fora = foraDaSoma(d); if (fora.length) linhas.push(['', '', '']); for (const f of fora) linhas.push(['Fora da soma: ' + f.nome, '', dinheiro(f.v), f.porque]);
  return { nome: 'DRE', colunas: [{ titulo: 'DRE de ' + mesBR(d.mes), largura: 48 }, { titulo: 'Confirmado (R$)', largura: 18, casas: 2 }, { titulo: 'Com o previsto (R$)', largura: 20, casas: 2 }, { titulo: 'Observação', largura: 60 }], linhas };
}
function abaLancamentos(lancado, falhos, semAnexos) {
  const cat = new Map(lancado.categorias.map((c) => [c.id, c])), socio = new Map(lancado.socios.map((s) => [s.id, s.nome]));
  return { nome: 'Lançamentos', colunas: [['Nº', 12], ['Situação', 18], ['Tipo', 22], ['Categoria', 30], ['Nome na contabilidade', 26], ['Fornecedor ou sócio', 28], ['Descrição', 40], ['Valor (R$)', 14, 2], ['Vencimento', 12], ['Observação', 36], ['Anexos', 50]].map(([titulo, largura, casas]) => ({ titulo, largura, casas })),
    linhas: lancado.lancamentos.map((l) => { const c = cat.get(l.categoria) || {};
      return [l.id, l.depois ? 'Depois de fechado' : l.status === 'confirmado' ? 'Confirmado' : 'Previsto', TIPO[c.tipo] || c.tipo || '', c.nome || l.categoria, c.contabil || '', l.socio ? socio.get(l.socio) || 'sócio que não está mais na configuração' : l.fornecedor || '', l.descricao || '', dinheiro(l.centavos), dia(l.vencimento), l.obs || '',
        l.anexos.map((a) => nomeDoAnexo(l, a) + (falhos.has(a.id) ? ' (não abriu)' : semAnexos ? ' (não veio neste arquivo)' : '')).join('; ') || (l.sem_comprovante ? 'sem boleto nem comprovante' : '')]; }) };
}
function abaImpostos(d) {
  const V = d.presumido.venda, L = d.presumido.lucro, C = d.presumido.conta || {}, linhas = [];
  const conta = (id) => { const c = C[id]; return c ? [c.tem_credito ? dinheiro(c.credito) : '', c.tem_credito ? dinheiro(c.saldo_anterior) : '', dinheiro(c.a_recolher), dinheiro(c.pago), c.pago_ml === 0 ? '' : dinheiro(c.pago_ml), dinheiro(c.falta)] : ['', '', 'sem dado', 'sem dado', '', 'sem dado']; };
  for (const t of (V && V.itens) || []) linhas.push([t.nome, mesBR(d.mes), dinheiro(t.centavos), t.apurado ? 'apurado pela contabilidade' : t.centavos === null ? '' : 'calculado', ...conta(t.id), bruto(t.centavos === null ? t.motivo : t.apurado ? t.apurado.obs : t.texto)]);
  for (const [id, nome] of [['irpj', 'IRPJ'], ['csll', 'CSLL']]) {
    if (!L || !L.ok) { linhas.push([nome, mesBR(d.mes), 'sem dado', '', '', '', '', '', '', '', (L && L.motivo) || '']); continue; }
    linhas.push([nome + ' (provisão do mês)', mesBR(d.mes), dinheiro(L[id].mes), L[id].apurado ? 'apurado pela contabilidade' : 'calculado', ...(L.estado === 'trimestre' ? conta(id) : ['', '', '', '', '', '']), L.estado === 'trimestre' ? 'as colunas de recolher e pagar são do trimestre inteiro' + (C[id] && C[id].retido ? '; o que falta já desconta R$ ' + (C[id].retido / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' que o banco reteve na aplicação' : '') : 'o trimestre ainda não fechou']);
  }
  return { nome: 'Impostos', colunas: [['Imposto', 30], ['Mês', 10], ['Imposto do mês (R$)', 20, 2], ['De onde vem', 26], ['Crédito (R$)', 14, 2], ['Saldo de antes (R$)', 18, 2], ['A recolher (R$)', 16, 2], ['Pago (R$)', 14, 2], ['Pago pelo Mercado Livre (R$)', 26, 2], ['Falta pagar (R$)', 16, 2], ['Observação', 60]].map(([titulo, largura, casas]) => ({ titulo, largura, casas })), linhas };
}

async function pacote(o) {
  const { empresa, mes, d, lancado } = o, z = new AdmZip(), falhos = new Set(); let anexos = 0;
  if (!o.semAnexos) for (const l of lancado.lancamentos) for (const a of l.anexos) {
    let b = null; try { b = o.lerAnexo(a.id, a.ext); } catch (e) { b = null; }
    if (!b || !b.length) { falhos.add(a.id); continue; }
    const e = z.addFile('anexos/' + nomeDoAnexo(l, a), b); if (e && e.header) e.header.method = 0; anexos++;   /* (PDF e foto já são comprimidos) */
  }
  const avisos = [], fechou = o.fechado ? 'fechado em ' + quando(o.fechado.em) + ' por ' + o.fechado.por + (o.fechado.n > 1 ? ' (versão ' + o.fechado.n + ')' : '') : '';
  if (d.em_andamento) avisos.push('O mês ainda não acabou: os números são os de até agora.');
  if (o.fechado) avisos.push('Mês ' + fechou + ': os números são os daquele dia.');
  else if (!d.em_andamento) avisos.push('Este mês ainda não foi fechado no sistema: os números podem mudar.');
  if (falhos.size) avisos.push(falhos.size + ' anexo(s) não abriram e não estão no arquivo: veja "(não abriu)" na aba Lançamentos.');
  if (o.semAnexos && tamanho(lancado.lancamentos)) avisos.push('Os anexos deste mês não vieram neste arquivo (são grandes demais pra um arquivo só): abra cada um em Lançamentos.');
  const dre = abaDre(d), impostos = d.presumido ? abaImpostos(d) : null, ditos = avisos.concat(d.avisos.map(bruto)), abas = [dre, abaLancamentos(lancado, falhos, !!o.semAnexos)]; if (impostos) abas.push(impostos);
  abas.push({ nome: 'Avisos', colunas: [{ titulo: 'Empresa', largura: 24 }, { titulo: empresa, largura: 110 }], linhas: [['Mês', mesBR(mes)], ['Gerado em', quando(o.agora)], ['Gerado por', o.quem]].concat(ditos.map((a) => ['Aviso', a])) });
  const nome = 'DRE-' + nomeSeguro(empresa).replace(/[\s-]+/g, '-') + '-' + mes;
  z.addFile(nome + '.xlsx', gerar(abas));
  z.addFile(nome + '.pdf', await PDF.montar({ empresa, mes: mesBR(mes), situacao: d.em_andamento ? 'o mês ainda não acabou' : fechou || 'ainda não foi fechado', rodape: 'Gerado em ' + quando(o.agora) + ' por ' + o.quem, dre, impostos, avisos: ditos }));
  return { nome: nome + '.zip', zip: z.toBuffer(), anexos, falhos: falhos.size };
}
module.exports = { pacote, tamanho, MAX_ANEXOS };
