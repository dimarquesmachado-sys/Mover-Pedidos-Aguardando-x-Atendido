'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-difal-ml.js — O ZIP DOS COMPROVANTES DE DIFAL DO MERCADO LIVRE SE IDENTIFICA SOZINHO (30/12/2026)

   O dono mostrou a tela (Vendas › Documentos Fiscais › Comprovantes de Diferença da alíquota) e mandou o zip de dezembro: "esses arquivos eu meio q já faço
   download, mas se conseguir pegar, de repente algum esqueci, é melhor mesmo". Quando o estado de destino cobra o DIFAL, o Mercado Livre paga a guia e desconta
   do vendedor no Mercado Pago; o papel disso só sai por aquela tela (a API não tem). O zip entrava no Financeiro como "comprovante, não sei de quem".

   COMO O ZIP VEM: uma pasta por venda,
     "<o período> - Comprovantes do DIFAL/<dia> de <mês> <ano> - Chave da NF-e <44>/"
        guia-de-pagamento….pdf         a GNRE: o estado, o valor principal, a atualização, os juros, a multa e o total
        comprovante-de-pagamento….pdf  o recibo do banco: o dia e quanto foi pago
        <44>-…-authorized.xml (e .pdf) a nota da venda
   O dia da pasta é o do DÉBITO no Mercado Pago ("Busque os comprovantes disponíveis pelo mês de débito do DIFAL"): é ele que diz o mês do arquivo.

   REGRAS:
     · nada do que está escrito nos papéis é guardado (a guia traz o CPF do comprador): daqui saem só os números e a chave da nota.
     · o PDF é lido pelo leitor do Financeiro, que às vezes devolve as letras separadas ("V a l o r"): a procura é feita sem espaço nenhum.
     · o que não deu pra ler é null, nunca zero — e a venda que ficou sem valor tira o total do zip inteiro (número errado é pior que número ausente).
     · o Mercado Livre pagar com multa ou juros é dito no nome do arquivo: é dinheiro do vendedor.

     doZip(buffer, lerPdf) → Promise<null | { vendas, total, encargos, de, ate, raiz, marca, itens: [{ chave, dia, uf, principal, atualizacao, juros, multa, total, pago_em, pago, confere, nota }] }>
        null = não é o zip do DIFAL (ou traz outro documento junto: aí cada arquivo entra por si) · dinheiro em centavos · de/ate: 'AAAA-MM' (do débito) ou null · raiz: os 8 primeiros do CNPJ de quem emitiu a nota (ou da guia) | null
        confere: o total da guia é o que o banco recebeu (null = um dos dois não foi lido) · marca: a mesma seleção baixada de novo não entra repetida
     ehDoDifal(buffer) → true se é o zip do DIFAL, só pela forma das pastas (sem ler PDF nenhum): quem recebe o zip decide com isso se o guarda INTEIRO
     nomeDe(r) → o nome que diz o que é ("Mercado Livre DIFAL <mês> - 1 venda - R$ <total> (multa e juros R$ <quanto>).zip")
   ═════════════════════════════════════════════════════════════════════ */
const crypto = require('crypto');
const X = require('./dre-xml');
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'], CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MAX_NOME = 80, MAX_VENDAS = 400, MAX_PDF = 5 * 1024 * 1024, MAX_ARQUIVOS = 4000;
const liso = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/* tudo junto, sem espaço: "V a l o r  P r i n c i p a l" e "Valor Principal" viram a mesma coisa */
const colado = (t) => liso(t).replace(/\s+/g, '');
const GRANA = '(\\d{1,3}(?:\\.\\d{3})*,\\d{2})', centavos = (t) => (t ? Number(t.replace(/\D/g, '')) : null);
const pega = (t, re) => { const m = re.exec(t); return m ? m[1] : null; };
const diaDe = (d, m, a) => { const s = a + '-' + m + '-' + d; return Number.isFinite(Date.parse(s + 'T12:00:00Z')) && new Date(Date.parse(s + 'T12:00:00Z')).toISOString().slice(0, 10) === s ? s : null; };
/* a chave: 44, com letra ou número no CNPJ (o alfanumérico), como lib/dre-xml — aqui em minúscula, porque o caminho é comparado sem maiúscula (Codex #2587) */
const PASTA = /(?:^|\/)(\d{1,2}) de ([a-zç]+) (20\d\d) - chave da nf-e (\d{6}[0-9a-z]{12}\d{26})\/([^/]+)$/;

/* a GNRE: só a 1ª via (as outras repetem) */
function guia(texto) {
  const t = colado(texto), n = (nome) => centavos(pega(t, new RegExp(nome + 'r\\$' + GRANA)));
  if (!/guianacionalderecolhimentodetributosestaduais/.test(t)) return null;
  const v = /datadevencimento(\d\d)\/(\d\d)\/(20\d\d)/.exec(t);
  return { uf: (pega(t, /uffavorecidacodigodareceita([a-z]{2})\d/) || '').toUpperCase() || null, principal: n('valorprincipal'), atualizacao: n('atualizacaomonetaria'), juros: n('juros'), multa: n('multa'), total: n('totalarecolher'),
    vencimento: v ? diaDe(v[1], v[2], v[3]) : null, raiz: (pega(t, /insc\.est\.:[^]{0,80}?(\d{14})endereco/) || '').slice(0, 8) || null };
}
/* o recibo do banco: o dia e o valor (que vem grudado no dia do vencimento, uma linha antes de "LIQUIDADO POR") */
function comprovante(texto) {
  const t = colado(texto), d = /datadepagamento(\d\d)\/(\d\d)\/(20\d\d)/.exec(t);
  if (!d && !/validocomorecibodepagamento|liquidadopor/.test(t)) return null;
  return { pago_em: d ? diaDe(d[1], d[2], d[3]) : null, pago: centavos(pega(t, new RegExp('\\d\\d\\/\\d\\d\\/20\\d\\d' + GRANA + 'liquidadopor')) || pega(t, new RegExp('valorcobrado' + GRANA))) };
}

/* as pastas de venda do zip → Map | null (não é o zip do DIFAL) */
function pastas(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) return null;
  let es; try { es = new (require('adm-zip'))(buf).getEntries().filter((e) => !e.isDirectory); } catch (e) { return null; }
  if (es.length > MAX_ARQUIVOS) return null;
  const vendas = new Map();
  for (const e of es) {
    const caminho = String(e.entryName).replace(/\\/g, '/'), m = PASTA.exec(liso(caminho));
    /* o que não está numa pasta de venda (e não é lixo do sistema que zipou): o zip traz OUTRO documento junto, e então não é um zip só do DIFAL — quem o abre arquivo
       por arquivo é a rota, como sempre (Codex #2587: o extrato que veio junto sumia) */
    if (!m) { if (!caminho.split('/').some((x) => x.startsWith('.') || x === '__MACOSX')) return null; continue; }
    const mes = MESES.indexOf(m[2]) + 1, chave = m[4].toUpperCase(), k = chave + '|' + m[1] + '|' + m[2] + '|' + m[3];
    if (!vendas.has(k)) vendas.set(k, { chave, dia: mes ? diaDe(m[1].padStart(2, '0'), String(mes).padStart(2, '0'), m[3]) : null, arquivos: [] });
    vendas.get(k).arquivos.push([m[5], e]);
  }
  /* é o zip do DIFAL quando tem pasta de venda com guia ou comprovante dentro */
  if (!Array.from(vendas.values()).some((v) => v.arquivos.some(([n]) => /^(guia|comprovante)-de-pagamento.*\.pdf$/.test(n)))) return null;
  return vendas;
}
const ehDoDifal = (buf) => !!pastas(buf);

async function doZip(buf, lerPdf) {
  const vendas = pastas(buf); if (!vendas) return null;
  /* de quem é: a nota de cada venda, e a guia onde não há nota. Todas têm que dizer a MESMA empresa — a ordem dos arquivos não escolhe o dono (Codex #2587) */
  const itens = [], muitas = vendas.size > MAX_VENDAS, donos = new Set(); let raiz = null;
  for (const v of vendas.values()) {
    const it = { chave: v.chave, dia: v.dia, uf: null, principal: null, atualizacao: null, juros: null, multa: null, total: null, pago_em: null, pago: null, confere: null, nota: null };
    if (!muitas) for (const [n, e] of v.arquivos) {
      let b = null; try { if (e.header.size <= MAX_PDF) b = e.getData(); } catch (x) { b = null; }
      if (!b) continue;
      if (/\.xml$/.test(n)) { const d = X.ler(b); if (d.ok && d.tipo === 'nfe' && d.chave === v.chave) { it.nota = { numero: d.numero, dia: d.dia }; if (d.emitente && d.emitente.cnpj) it.raiz_da_nota = d.emitente.cnpj.slice(0, 8); } continue; }
      if (!/\.pdf$/.test(n) || !/^(guia|comprovante)-de-pagamento/.test(n)) continue;
      let t = ''; try { t = await lerPdf(b); } catch (x) { t = ''; }
      if (/^guia/.test(n)) { const g = guia(t); if (g) { Object.assign(it, { uf: g.uf, principal: g.principal, atualizacao: g.atualizacao, juros: g.juros, multa: g.multa, total: g.total }); it.raiz_da_guia = g.raiz; } }
      else { const c = comprovante(t); if (c) Object.assign(it, c); }
    }
    if (it.total !== null && it.pago !== null) it.confere = it.total === it.pago;
    itens.push(it);
  }
  for (const i of itens) { const r = i.raiz_da_nota || i.raiz_da_guia; if (r) donos.add(r); delete i.raiz_da_nota; delete i.raiz_da_guia; }
  if (donos.size === 1) raiz = Array.from(donos)[0];
  itens.sort((a, b) => (a.dia || '').localeCompare(b.dia || '') || a.chave.localeCompare(b.chave));
  /* o que foi pago é o do banco; sem ele, o total da guia. Uma venda sem número tira o total */
  const valor = (i) => (i.pago !== null ? i.pago : i.total), todos = itens.every((i) => valor(i) !== null);
  const enc = (i) => (i.principal === null || valor(i) === null ? null : valor(i) - i.principal), meses = itens.map((i) => (i.dia || i.pago_em || '').slice(0, 7)).filter(Boolean).sort();
  return { vendas: itens.length, total: todos ? itens.reduce((s, i) => s + valor(i), 0) : null, encargos: todos && itens.every((i) => enc(i) !== null) ? itens.reduce((s, i) => s + enc(i), 0) : null,
    de: meses.length === itens.length ? meses[0] : null, ate: meses.length === itens.length ? meses[meses.length - 1] : null, raiz,
    marca: 'difal-ml:' + crypto.createHash('sha256').update(itens.map((i) => i.chave + '|' + i.dia + '|' + valor(i)).join('\n')).digest('hex').slice(0, 32), itens };
}

const reais = (c) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mesCurto = (m) => CURTOS[+m.slice(5) - 1] + '-' + m.slice(0, 4);
function nomeDe(r) {
  const quando = r.de ? (r.de === r.ate ? mesCurto(r.de) : mesCurto(r.de) + ' a ' + mesCurto(r.ate)) : null;
  const base = ['Mercado Livre DIFAL' + (quando ? ' ' + quando : ''), r.vendas + (r.vendas === 1 ? ' venda' : ' vendas'), r.total === null ? null : reais(r.total)].filter(Boolean).join(' - '), enc = r.encargos > 0 ? ' (multa e juros ' + reais(r.encargos) + ')' : '';
  return (base.length + enc.length <= MAX_NOME ? base + enc : base) + '.zip';   /* (o Financeiro corta o nome em 80: a multa só entra se couber inteira) */
}
module.exports = { doZip, ehDoDifal, nomeDe, guia, comprovante, MAX_VENDAS };
