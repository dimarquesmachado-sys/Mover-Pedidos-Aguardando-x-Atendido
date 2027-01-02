'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/financas-arquivo.js — O ARQUIVO DO FINANCEIRO DE CADA EMPRESA (25/12/2026 — F1 de docs/NORTE-FINANCAS.md)

   O dono: "tem q ser armazenado pra sempre aqui pra podermos consultar" … "extratos documentos mercadolivre mercadopago, tem q ser guardados por mês, e q seja
   possível eu também acessar e baixar". Aqui o ARQUIVO e a ficha dele: de quem veio, o que é e de que mês. Nenhum número sai daqui (quem lê o extrato é o F2).

   · NADA SE APAGA: "tirar" só esconde (o arquivo fica no disco e volta). O mesmo conteúdo não entra duas vezes (sha256), mesmo com outro nome.
   · O NOME ENGANA: o dono tinha dois meses com o nome trocado e um repetido. Quando dá pra ler as datas de dentro (PDF comum, planilha, CSV, OFX), o mês é o delas,
     e a diferença é dita. Quando não dá (imagem, PDF com senha), vale o do nome, e sem nenhum dos dois fica "sem mês" até alguém dizer: nunca se chuta.
   · Um arquivo pode cobrir vários meses (`de`..`ate`), ou nenhum (`geral`: contrato, RADAR, inscrição).
   · Disco: <cache>/financas/indice.json e <cache>/financas/F12.pdf (a pasta não é de pedido: entra nos dois tipos de backup).

   · DE QUE EMPRESA (27/12/2026, o dono: "se acontecer de subir um arquivo da girassol na amb, o sistema deixa eu apagar? ou até entende se ler algo no título no
     arquivo?"): o CNPJ, o nome e o título dizem. O que parece ser de outra entra, mas fica À PARTE (`outra`: não conta no quadro nem nas vendas do Magalu) até a
     pessoa mandar pra certa ou dizer que é daqui mesmo.

     preparar({ nome, conteudo, eu?, empresas? }) → Promise<{ ok, ext, nome, sha, de, ate, origem, tipo, avisos, outra?, pedidos? } | { ok:false, status, erro }>
          empresas: [{ id, raiz (os 8 primeiros do CNPJ) | null, nomes: [], curtos: [] }], com a própria (`eu`) · outra: { id, como: 'cnpj' | 'dentro' | 'nome' }
          pedidos: os números de pedido do Magalu que o arquivo cita (relatório e nota de serviço), pra quem chama ver de que loja são
     guardar(dir, preparado, conteudo, quem, agora) → { ok, doc, ja } | { ok:false, status, erro }
     mudar(dir, { id, rev, acao: 'mudar'|'tirar'|'voltar'|'daqui'|'mandar' (para), de, ate, geral, origem, tipo, obs }, quem, agora) → { ok, doc } | { ok:false, status, erro }
     daFoto(dir, { id, texto, certeza, parcial? } | { id, falhou }, agora, 'AAAA-MM', { eu, empresas }?) → { ok, doc, mudou } | { ok:false, status, erro }   (29/12) a foto, ou o PDF escaneado, que o navegador leu · queFoto(doc): espera leitura?
     lista(dir) → { ok, docs } | { ok:false, status, erro } · conteudo(dir, id) → { ok, doc, buf } | { ok:false, status, erro }
     quadro(docs, ano, hoje) → [{ origem, tipo, meses: [[ids] × 12], faltam: [1..12] }]      as linhas do ano, e o buraco de cada uma
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const AdmZip = require('adm-zip');
const { gravarAtomico } = require('./escrita-atomica');
const DA = require('./dre-anexos');
const MRP = require('./magalu-relatorio-portal');
const FOTO = require('./financas-foto');
const NP = require('./financas-nota-pdf');
const DIFAL = require('./financas-difal-ml');
const NFSE = require('./financas-nfse');

const MAX_BYTES = 25 * 1024 * 1024, MAX_PLANILHA = 60 * 1024 * 1024;
const ORIGENS = Object.freeze({ 'banco-do-brasil': 'Banco do Brasil', btg: 'Banco BTG', 'banco-bling': 'Banco Bling', 'mercado-pago': 'Mercado Pago', 'mercado-livre': 'Mercado Livre', 'magalu-pay': 'Magalu Pay', magalu: 'Magalu', shopee: 'Shopee', tiktok: 'TikTok Shop', amazon: 'Amazon', 'madeira-madeira': 'Madeira Madeira', 'outro-banco': 'Outro banco', contabilidade: 'Contabilidade', governo: 'Receita e governo', fornecedor: 'Fornecedor', outro: 'Outro' });
const TIPOS = Object.freeze({ extrato: 'Extrato', investimento: 'Investimento', relatorio: 'Relatório', saldo: 'Saldo ou informe', fatura: 'Fatura', guia: 'Guia de imposto', nf: 'Nota fiscal', nfs: 'Nota de serviço', boleto: 'Boleto', comprovante: 'Comprovante', contabil: 'Apuração contábil', folha: 'Folha de pagamento', documento: 'Documento da empresa', outro: 'Outro' });
/* o que chega todo mês: é onde o mês que falta quer dizer alguma coisa */
const TODO_MES = new Set(['extrato', 'investimento', 'relatorio', 'saldo', 'fatura', 'guia', 'contabil', 'folha', 'nfs']);
const MIMES = Object.freeze(Object.assign({}, DA.MIMES, { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', zip: 'application/zip', csv: 'text/csv; charset=utf-8', ofx: 'application/x-ofx', xml: 'application/xml', txt: 'text/plain; charset=utf-8' }));
const tem = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const ehMes = (m) => typeof m === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const ehId = (id) => typeof id === 'string' && /^F[1-9]\d{0,9}$/.test(id);
const nao = (status, erro) => ({ ok: false, status, erro });
const NOMES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const liso = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const mesBR = (m) => m.slice(5) + '/' + m.slice(0, 4), entreBR = (a, b) => (a === b ? mesBR(a) : mesBR(a) + ' a ' + mesBR(b));

/* ── o nome com o acento quebrado ──
   (27/12/2026) o zip de vários programas guarda "Saída" e quem abre lê "Sa├¡da", ou "SaÃ­da": são os mesmos bytes, lidos pela tabela errada. O dono subiu o ano da AMBTotal e 25 nomes
   chegaram assim: sem o acento o sistema não reconhecia o arquivo, e pedia pra ele dizer um a um. Só conserta quando os bytes formam um texto certo; o nome que já está certo não muda */
const CP437 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';
const DOS = [(c) => { const i = CP437.indexOf(c); return i < 0 ? null : 128 + i; }, (c) => (c.charCodeAt(0) < 256 ? c.charCodeAt(0) : null)];
function acertaNome(nome) {
  const t = String(nome == null ? '' : nome); if (!/[^\x00-\x7f]/.test(t)) return t;
  for (const byteDe of DOS) { const b = [...t].map((c) => (c.charCodeAt(0) < 128 ? c.charCodeAt(0) : byteDe(c))); if (b.includes(null)) continue; try { return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(b)); } catch (e) { /* não era esta tabela */ } }
  return t;
}

/* ── que arquivo é, pelo conteúdo ── */
function extensaoDe(b, nome) {
  if (!Buffer.isBuffer(b) || !b.length) return null;
  /* o zip primeiro: o PDF é achado em qualquer lugar do 1º KB, e um zip com um PDF sem compressão logo no começo passaria por PDF (Codex #1796) */
  const zip = b.length > 4 && b.readUInt32BE(0) === 0x504b0304, e = zip ? null : DA.extensaoDe(b); if (e) return e;
  if (b.length > 8 && b.readUInt32BE(0) === 0xd0cf11e0) return 'xls';
  if (zip) {
    try { const n = new AdmZip(b).getEntries().map((x) => x.entryName); return n.some((x) => x.startsWith('xl/')) ? 'xlsx' : n.some((x) => x.startsWith('word/')) ? 'docx' : 'zip'; } catch (x) { return null; }
  }
  /* texto: sem byte nulo, e só com a extensão que a gente conhece */
  const m = /\.(csv|ofx|xml|txt)$/i.exec(String(nome || '')); return m && !b.includes(0) ? m[1].toLowerCase() : null;
}

/* ── de que mês é ── */
/* os meses que o NOME diz: "Outubro 2026", "Abril, Maio e Junho 2026", "31.08.2026", "09-2026", "2026-09" */
function mesesDoNome(nome) {
  let t = liso(nome).replace(/\.[a-z0-9]{2,4}$/, '').replace(/_/g, ' '); const s = new Set();
  /* cada jeito de escrever, do mais completo pro mais curto, e o que já foi lido SAI do texto: o dia de uma data com o ano da seguinte não vira mês
     ("2026-09-01 2026-09-30" não é janeiro — Codex #1796) */
  const tira = (re, mes) => { t = t.replace(re, (...m) => { const k = mes(m); if (ehMes(k)) s.add(k); return ' # '; }); };
  tira(/(?<!\d)(20[2-9]\d)[.\/-](0[1-9]|1[0-2])[.\/-][0-3]\d(?!\d)/g, (m) => m[1] + '-' + m[2]);
  tira(/(?<!\d)[0-3]?\d[.,\/-](0?[1-9]|1[0-2])[.,\/-](20[2-9]\d)(?!\d)/g, (m) => m[2] + '-' + m[1].padStart(2, '0'));
  tira(/(?<!\d)(20[2-9]\d)[.\/-](0[1-9]|1[0-2])(?!\d)/g, (m) => m[1] + '-' + m[2]);
  tira(/(?<!\d)(0?[1-9]|1[0-2])[.\/ -]+(20[2-9]\d)(?!\d)/g, (m) => m[2] + '-' + m[1].padStart(2, '0'));
  tira(/(?<!\d)[0-3]?\d[.,\/-](0?[1-9]|1[0-2])[.,\/-](2[4-9]|[3-9]\d)(?!\d)/g, (m) => '20' + m[2] + '-' + m[1].padStart(2, '0'));
  const ano = (/(?:^|\D)(20[2-9]\d)(?!\d)/.exec(t) || [])[1], curto = (/[a-z] (2[4-9]|[3-9]\d)(?!\d)/.exec(t) || [])[1], a = ano || (curto && '20' + curto);
  if (!s.size && a) NOMES.forEach((n, i) => { if (new RegExp('(^|[^a-z])(' + n + '|' + n.slice(0, 3) + '([^a-z]|$))').test(t)) s.add(a + '-' + String(i + 1).padStart(2, '0')); });
  return [...s].sort();
}
/* os meses das DATAS de dentro. A data solta (o saldo anterior, a emissão) não conta: só o mês com 5% delas ou mais */
function mesesDoTexto(texto, todos) {
  const t = liso(texto), dito = /periodo(?: do extrato)?:?\s*(?:[0-3]\d a [0-3]\d\/)?(0[1-9]|1[0-2])\s*\/\s*(20[2-9]\d)/.exec(t); if (dito) return [dito[2] + '-' + dito[1]];   /* (o banco escreve o mês do extrato) */
  const mp = /\bde [0-3]\d-(0[1-9]|1[0-2])-(20[2-9]\d) al [0-3]\d-(0[1-9]|1[0-2])-(20[2-9]\d)\b/.exec(t); if (mp) return [...new Set([mp[2] + '-' + mp[1], mp[4] + '-' + mp[3]])].sort();   /* (o Mercado Pago, o período) */
  const q = new Map(), soma = (a, m) => { const k = a + '-' + m; if (ehMes(k)) q.set(k, (q.get(k) || 0) + 1); };
  for (const m of t.matchAll(/(?<!\d)[0-3]\d[\/-]([01]\d)[\/-](20[2-9]\d)(?!\d)/g)) soma(m[2], m[1]);
  for (const m of t.matchAll(/(?<!\d)(20[2-9]\d)-([01]\d)-[0-3]\d(?!\d)/g)) soma(m[1], m[2]);
  for (const m of t.matchAll(/<dtposted>(20[2-9]\d)([01]\d)[0-3]\d/g)) soma(m[1], m[2]);
  for (const m of t.matchAll(/(?<!\d)[0-3]\d (jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez) (20[2-9]\d)(?!\d)/g)) soma(m[2], String(NOMES.findIndex((n) => n.startsWith(m[1])) + 1).padStart(2, '0'));
  const total = [...q.values()].reduce((a, b) => a + b, 0); if (total < 4) return [];
  return [...q].filter(([, n]) => todos || n >= total * 0.05).map(([m]) => m).sort();
}
/* o mês mais escrito como MM/AAAA (o de dentro de uma data não conta): na folha e na guia do FGTS é o da competência → ['AAAA-MM'], ou [] quando dois empatam */
function mesDaCompetencia(t) {
  const q = new Map(); for (const m of t.matchAll(/(?<![\d\/.-])(0[1-9]|1[0-2])\/(20[2-9]\d)(?![\d\/])/g)) q.set(m[2] + '-' + m[1], (q.get(m[2] + '-' + m[1]) || 0) + 1);
  const l = [...q].sort((a, b) => b[1] - a[1]); return l.length && (l.length === 1 || l[0][1] > l[1][1]) ? [l[0][0]] : [];
}
const POR_EXTENSO = new RegExp('\\b(?:folha mensal|folha complementar|decimo terceiro|13o? salario|adiantamento|competencia:?|referente a|mes de) (' + NOMES.join('|') + ')(?: de |\\/| )(20[2-9]\\d)(?!\\d)');
/* de que mês é a folha: o que está por extenso ("Folha Mensal Agosto de 2026", nos recibos), ou o da competência. É o mês trabalhado: o nome costuma dizer o do pagamento */
/* as férias (29/12): o mês em que começam. No papel há o ano a que se referem (um ano inteiro) e os dias de descanso (até 30): vale o par de datas curto, na forma que os dois modelos escrevem */
function mesesDasFerias(t) {
  for (const m of t.matchAll(/(?<!\d)([0-3]\d)\/([01]\d)\/(20[2-9]\d) ?(?:a|ate|-) ?([0-3]\d)\/([01]\d)\/(20[2-9]\d)(?!\d)/g)) { const dias = (Date.UTC(+m[6], +m[5] - 1, +m[4]) - Date.UTC(+m[3], +m[2] - 1, +m[1])) / 864e5 + 1; if (dias >= 5 && dias <= 30) return [m[3] + '-' + m[2]].filter(ehMes); }
  return [];
}
function mesesDaFolha(texto) { const t = liso(texto).replace(/\s+/g, ' '), m = POR_EXTENSO.exec(t), f = /(aviso|recibo) (previo )?(e recibo )?de ferias/.test(t) ? mesesDasFerias(t) : []; return f.length ? f : m ? [m[2] + '-' + String(NOMES.indexOf(m[1]) + 1).padStart(2, '0')] : mesDaCompetencia(t); }
/* ── o COMPROVANTE por dentro (29/12) ── o dono: "Quase nunca tiro foto. Mas tem arquivos q sao fotos, comprovantes às vezes." O print do Pix chega como "WhatsApp Image…": quem diz o que ele é
   é o título dele, no começo do papel. O extrato também fala em "pix enviado", e o boleto em "de posse do comprovante": nenhum dos dois é. O agendado ainda não foi pago */
const TITULO_DO_COMPROVANTE = /(?<!(?:como|posse do|sem) )comprovante (?:d[eoa] )?(?:pix|pagamentos?|transferencias?|ted|doc|transacao|operacao|envio|deposito|debito)(?![a-z])|(?<![a-z])pix (?:enviado|realizado|efetuado)|(?<![a-z])(?:transferencia|pagamento) (?:enviad|realizad|efetuad|concluid|feit)[oa]/;
const agendado = (t) => /agendad[oa]|agendamento/.test(t.slice(0, 400));
function ehComprovante(texto) {
  const t = liso(texto).replace(/\s+/g, ' ').trim(), m = TITULO_DO_COMPROVANTE.exec(t.slice(0, 400)); if (!m || agendado(t)) return false;
  if (/extrato d[eao] |saldo (?:anterior|inicial|do dia)|total de (?:entradas|saidas)|recibo do pagador|ficha de compensacao|local de pagamento/.test(t)) return false;
  const guia = t.indexOf('documento de arrecadacao'); return guia < 0 || guia > m.index;   /* (o comprovante do DARF cita o documento; a guia começa por ele) */
}
/* o dia em que se pagou: o que o papel chama de data do pagamento; sem isso, o mês das datas dele, se for um só (o vencimento não conta) → { mes, dia | null } | null.
   Vale também pro que só o NOME diz que é comprovante: aí é preciso o papel dizer que é a data do pagamento. O agendado não foi pago (Codex #2503) */
const MES_CURTO = NOMES.map((n) => n.slice(0, 3)), DATA_ESCRITA = new RegExp('(?<!\\d)([0-3]?\\d)(?:[/.-]([01]\\d)[/.-]|(?: de |[ /.-])(' + NOMES.join('|') + '|' + MES_CURTO.join('|') + ')\\.?(?: de |[ /.-]))(20[2-9]\\d)(?!\\d)', 'g');
function pagoEm(texto) {
  const t = liso(texto).replace(/\s+/g, ' ').trim(), datas = []; if (agendado(t)) return null;
  for (const m of t.matchAll(DATA_ESCRITA)) { const mes = m[4] + '-' + (m[2] || String(MES_CURTO.indexOf(m[3].slice(0, 3)) + 1).padStart(2, '0')), dia = mes + '-' + m[1].padStart(2, '0'), x = new Date(dia + 'T00:00:00Z'); if (!ehMes(mes) || isNaN(x) || x.toISOString().slice(0, 10) !== dia) continue;
    const antes = t.slice(Math.max(0, m.index - 45), m.index); if (/(vencimento|vencto|venc|emissao)[.: ]*$/.test(antes)) continue; datas.push({ dia, certa: /(data (?:e hora )?d[eoa] (?:pagamento|transferencia|debito|transacao|operacao|pix)|(?:pago|paga|realizad[oa]|efetuad[oa]|enviad[oa]|debitad[oa]|transferid[oa]) (?:em|no dia))[: -]*(?:[a-z]+(?:-feira)?, ?)?$/.test(antes) }); }
  const certas = datas.filter((d) => d.certa), valem = certas.length || !ehComprovante(texto) ? certas : datas, meses = new Set(valem.map((d) => d.dia.slice(0, 7))), dias = new Set(valem.map((d) => d.dia));
  return meses.size === 1 ? { mes: [...meses][0], dia: dias.size === 1 ? [...dias][0] : null } : null;
}
/* a guia do Simples diz de que mês são as VENDAS ("Período de Apuração … novembro/2026"): é o mês dela, e não o do pagamento, que é o que o nome costuma dizer ("boleto22.6.2026DAS").
   (28/12) A do INSS (DARF) escreve igual, e a do FGTS diz a competência */
function mesesDaGuia(texto) {
  const t = liso(texto);
  /* o carnê da prefeitura (a taxa do ano) vale do 1º ao último vencimento. Quem diz o vencimento é a linha digitável de cada parcela (os 8 números depois do código da prefeitura): a data
     solta no papel pode ser a do lançamento, e apareceria em toda via (Codex #2346) */
  if (/\bcarne\b/.test(t) && /prefeitura/.test(t)) return [...new Set([...t.matchAll(new RegExp(LINHA_DE_CONTA.source, 'g'))].filter((m) => m[1] === '1').map((m) => /^\d{19}(20[2-9]\d)(\d\d)(?:0[1-9]|[12]\d|3[01])/.exec(m[0].replace(/\D/g, '').match(/\d{12}/g).map((x) => x.slice(0, 11)).join(''))).map((m) => m && m[1] + '-' + m[2]).filter(ehMes))].sort();
  if (/guia do fgts digital/.test(t)) return mesDaCompetencia(t); if (!/^\s*documento de arrecadacao (do simples nacional|de receitas federais)/.test(t)) return [];
  return [...new Set([...t.matchAll(new RegExp('\\b(' + NOMES.join('|') + ')/(20[2-9]\\d)(?!\\d)', 'g'))].map((m) => m[2] + '-' + String(NOMES.indexOf(m[1]) + 1).padStart(2, '0')))].sort();
}
/* a linha digitável do boleto (47 números, com os espaços ou toda junta), e a da guia e da conta de consumo (48, começando com 8). Nesta o 2º número diz de quem é: 1 prefeitura,
   2 água, 3 luz e gás, 4 telefone e internet, 5 governo */
const LINHA_DO_BOLETO = /(?<!\d)\d{5}\.?\d{5}\s*\d{5}\.?\d{6}\s*\d{5}\.?\d{6}\s*\d\s*([1-9]\d{3})\d{10}(?!\d)/, LINHA_DE_CONTA = /(?<!\d)8([1-5])\d{9}[\s-]*\d\s*(?:\d{11}[\s-]*\d\s*){3}(?!\d)/;
const LINHAS = [LINHA_DO_BOLETO, LINHA_DE_CONTA];   /* (quem lê a foto confere os dígitos delas: lib/financas-foto) */
/* o vencimento do boleto e da guia → 'AAAA-MM-DD' | null. No boleto quem diz é a linha digitável: os 4 números antes do valor contam os dias desde 22/02/2025 (que é o 1000) */
function vencimentoDe(texto) {
  const t = liso(texto), b = LINHA_DO_BOLETO.exec(t), g = /(?:vencimento:?|pagar este documento ate)\s+([0-3]\d)\/([01]\d)\/(20[2-9]\d)(?!\d)/.exec(t);
  const d = b ? new Date(Date.UTC(2025, 1, 22) + (b[1] - 1000) * 864e5).toISOString().slice(0, 10) : g ? g[3] + '-' + g[2] + '-' + g[1] : ''; return ehMes(d.slice(0, 7)) && d < '2040' ? d : null;
}
/* o texto de dentro, quando dá pra ler; '' quando não dá (imagem, PDF com senha ou com letra própria sem a tabela dela) */
async function textoDe(b, ext) {
  try {
    if (['csv', 'ofx', 'xml', 'txt'].includes(ext)) return b.toString('latin1');
    if (ext === 'xlsx') {
      let soma = 0, t = '';
      const z = new AdmZip(b), xml = (n) => { const e = z.getEntry(n); return e ? e.getData().toString('utf8') : ''; };
      for (const e of z.getEntries()) if (/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(e.entryName)) { soma += e.header.size; if (soma > MAX_PLANILHA) return ''; if (/sheet\d+\.xml$/.test(e.entryName)) t += ' ' + e.getData().toString('utf8'); }
      /* o texto de CADA célula: o Excel guarda o texto repetido uma vez só (sharedStrings) e a célula aponta pra ele. Contar a lista, e não as células, daria a
         cada data o mesmo peso, e a data solta do saldo anterior viraria mês do extrato (Codex #1796) */
      const textos = [...xml('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => m[1].replace(/<[^>]+>/g, '')), usados = [];
      for (const c of t.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const tipo = (/\bt="(\w+)"/.exec(c[1]) || [])[1], v = c[2] || ''; if (tipo === 's') usados.push(textos[+((/<v>(\d+)<\/v>/.exec(v) || [])[1])] || ''); else if (tipo === 'inlineStr' || tipo === 'str' || tipo === 'd') usados.push(v.replace(/<[^>]+>/g, '')); }   /* (t="d": a data por extenso, AAAA-MM-DD, sem número de série — Codex #1796) */
      return usados.join(' ') + ' ' + datasDaPlanilha(t, xml('xl/styles.xml'), /date1904="(1|true)"/.test(xml('xl/workbook.xml')));
    }
    if (ext === 'pdf') return await textoDoPdf(b);
  } catch (e) { /* não abriu: vale o nome */ }
  return '';
}
/* a data que o Excel guarda como NÚMERO (dias desde 1900, ou 1904) com formato de data: vira 'AAAA-MM-DD' (Codex #1796). O estilo da célula (s="N") aponta
   pro formato: os de data que já vêm prontos, ou o que a pessoa criou com dia, mês ou ano */
const FORMATO_DATA = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
function datasDaPlanilha(folhas, estilos, de1904) {
  const proprios = new Map(); for (const m of estilos.matchAll(/<numFmt\b[^>]*?numFmtId="(\d+)"[^>]*?formatCode="([^"]*)"/g)) proprios.set(+m[1], /[dmy]/i.test(m[2].replace(/\[[^\]]*\]|&quot;[^&]*&quot;|\\./g, '')));
  const xfs = (/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(estilos) || [])[1] || '', ehData = [...xfs.matchAll(/<xf\b[^>]*?numFmtId="(\d+)"/g)].map((m) => FORMATO_DATA.has(+m[1]) || proprios.get(+m[1]) === true);
  if (!ehData.some(Boolean)) return '';
  const base = Date.UTC(1899, 11, 30) + (de1904 ? 1462 * 864e5 : 0), saida = [];
  for (const m of folhas.matchAll(/<c\b([^>]*)>\s*(?:<f\b[^>]*\/>|<f\b[^>]*>[^<]*<\/f>)?\s*<v>(\d{1,6})(?:\.\d+)?<\/v>/g)) {
    const st = /\bs="(\d+)"/.exec(m[1]); if (!st || !ehData[+st[1]] || /\bt="(?!n")/.test(m[1])) continue;   /* (t="n" é número dito por extenso: vale; texto, fórmula de texto e erro, não) */
    const d = new Date(base + +m[2] * 864e5); if (d.getUTCFullYear() >= 2020 && d.getUTCFullYear() <= 2099) saida.push(d.toISOString().slice(0, 10));
  }
  return saida.join(' ');
}
/* a LETRA PRÓPRIA do PDF (Type0): o que está escrito é o número do desenho, e a tabela ToUnicode diz que letra ele é. É assim o extrato do Magalu Pay
   (26/12/2026, o dono: "por exemplo, isso eu subiria no Finanças?" — entrava sem o mês e sem dizer de quem). → (hexa) → texto */
const deHexa = (h) => { const b = Buffer.from(h, 'hex'); let t = ''; for (let i = 0; i + 1 < b.length; i += 2) t += String.fromCharCode(b.readUInt16BE(i)); return t; };
/* a tabela da letra própria: Map(número do desenho → texto) */
function tabelaDaLetra(cmap) {
  const m = new Map(), cod = (h) => parseInt(h, 16);
  for (const [, bloco] of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const x of bloco.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) m.set(cod(x[1]), deHexa(x[2]));
  for (const [, bloco] of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const x of bloco.matchAll(/<([0-9A-Fa-f]{1,4})>\s*<([0-9A-Fa-f]{1,4})>\s*(?:\[([^\]]*)\]|<([0-9A-Fa-f]+)>)/g)) {
    const de = cod(x[1]), n = cod(x[2]) - de + 1;
    if (x[3] !== undefined) [...x[3].matchAll(/<([0-9A-Fa-f]*)>/g)].slice(0, n).forEach((y, k) => m.set(de + k, deHexa(y[1])));
    else { const t = deHexa(x[4]), fim = t.charCodeAt(t.length - 1); for (let k = 0; k < n; k++) m.set(de + k, t.slice(0, -1) + String.fromCharCode(fim + k)); }
  }
  return m.size ? m : null;
}
/* (28/12) a letra comum que veio sem dizer a tabela dos caracteres, mas com a ToUnicode: um número por letra (o carnê da prefeitura) */
function leitorDeUma(cmap) { const m = tabelaDaLetra(cmap); return m && ((hexa) => (hexa.match(/[0-9A-Fa-f]{2}/g) || []).map((c) => m.get(parseInt(c, 16)) || '').join('')); }
function leitorDaLetra(cmap) { const m = tabelaDaLetra(cmap); return m && ((hexa) => (hexa.match(/[0-9A-Fa-f]{4}/g) || []).map((c) => m.get(parseInt(c, 16)) || '').join('')); }
async function textoDoPdf(b) {
  const { PDFDocument, PDFRawStream, PDFName, decodePDFRawStream } = require('pdf-lib'), { semBarra } = require('./pdf-texto-inteiro');
  /* o cifrado sem senha (o Mercado Pago manda assim o extrato e a carta de saldo) vai pelo leitor que sabe abrir (27/12) */
  let doc, t = ''; try { doc = await PDFDocument.load(b, { updateMetadata: false, throwOnInvalidObject: false }); } catch (e) { if (/is encrypted/.test((e && e.message) || '')) return require('./pdf-texto-inteiro').textoInteiro(b); throw e; }
  const abrir = (st) => Buffer.from(decodePDFRawStream(st).decode()).toString('latin1'), jaLidas = new Map();
  /* a fonte → null (a comum: o código é o caractere), o leitor da letra própria, ou 'cega' (letra própria sem a tabela: não dá pra ler) */
  const fonte = (ref) => { if (jaLidas.has(ref)) return jaLidas.get(ref); const f = doc.context.lookup(ref); let r = null;
    if (String(f.get(PDFName.of('Subtype'))) === '/Type0') { const u = f.lookup(PDFName.of('ToUnicode')); r = (u instanceof PDFRawStream && leitorDaLetra(abrir(u))) || 'cega'; }
    else if (!f.get(PDFName.of('Encoding'))) { const u = f.lookup(PDFName.of('ToUnicode')); r = (u instanceof PDFRawStream && leitorDeUma(abrir(u))) || null; }
    jaLidas.set(ref, r); return r; };
  for (const p of doc.getPages().slice(0, 60)) {
    const c = p.node.Contents(); if (!c) continue;
    const fontes = p.node.Resources() && p.node.Resources().lookup(PDFName.of('Font')), por = new Map(fontes ? fontes.entries().map(([k, f]) => [String(k), fonte(f)]) : []);
    let letra = null;
    for (const s of c instanceof PDFRawStream ? [c] : c.asArray().map((r) => doc.context.lookup(r))) {
      /* (o parêntese do TJ só vale solto quando não fecha: com os dois jeitos servindo pro mesmo texto, um PDF de 1 KB levava minutos — 26/12) */
      /* (28/12) a letra própria também vem escrita entre parênteses, com os números no lugar das letras: é assim a guia do FGTS */
      /* a letra em uso (/F1 10 Tf) e o texto escrito: (assim) Tj, [(as)(sim)] TJ, <em hexa> Tj ou [<em> <hexa>] TJ */
      for (const m of abrir(s).matchAll(/(\/[^\s/<>()[\]]+)\s+-?[\d.]+\s+Tf|\(((?:\\.|[^\\()])*)\)\s*Tj|\[((?:\((?:\\.|[^\\()])*\)|(?!\((?:\\.|[^\\()])*\))[^\]])*)\]\s*TJ|<([0-9A-Fa-f\s]+)>\s*Tj/g)) {
        if (m[1] !== undefined) { letra = por.get(m[1]) || null; continue; }
        if (letra === 'cega') continue;
        const partes = m[4] !== undefined ? [['', m[4]]] : m[2] !== undefined ? [[m[2]]] : [...m[3].matchAll(/\(((?:\\.|[^\\()])*)\)|<([0-9A-Fa-f\s]+)>|(-?[\d.]+)/g)].map((x) => [x[1], x[2], x[3]]);
        /* o número no meio do [ ] é o recuo entre as letras: passou de 200, é o espaço entre as palavras (o PDF tirado pela impressão do navegador) */
        t += partes.map(([texto, hexa, recuo]) => { if (recuo !== undefined) return recuo < -200 ? ' ' : ''; const h = (hexa || '').replace(/\s/g, ''); if (hexa !== undefined) return letra ? letra(h) : Buffer.from(h, 'hex').toString('latin1'); const c = semBarra(texto); return letra ? letra(Buffer.from(c, 'latin1').toString('hex')) : c; }).join('') + ' ';
      }
    }
  }
  return t.replace(/\s+/g, ' ');   /* (o Magalu Pay escreve palavra por palavra, cada uma já com o espaço dela) */
}

/* ── a planilha da NOTA DE SERVIÇO do Magalu (portal › Financeiro › Notas fiscais de serviço) ──
   O arquivo vem com um código no lugar do nome ("6b2f98535….xlsx"), sem dizer de quem é. O dono, 26/12, ao subir as 5 de novembro: "pq o sistema não conseguiu entender
   o mês. E o sistema vai saber que isso é um documento do Magalu? não tá muito solto perdido não?". Quem diz são as colunas: Data, Lojista, ID do Pedido, … , Valor da
   comissão. O mês é o que mais aparece na coluna da data, mesmo com 2 ou 3 linhas (a regra geral pede 4 datas). O nome vira um que se lê, com o total (é o valor que a tela
   do Magalu mostra ao lado de cada serviço: a planilha não diz qual serviço é). Lida linha por linha, cada valor pela COLUNA dele, texto ou número (Codex #2013: o pedido
   guardado como número sumia da soma). Total só quando TODA linha tem o valor → { mes, pedidos, total | null } | null */
function linhasDaPlanilha(b) {
  const z = new AdmZip(b), le = (n) => { const e = z.getEntry(n); if (!e) return ''; if (e.header.size > MAX_PLANILHA) throw new Error('planilha grande demais'); return e.getData().toString('utf8'); }, puro = (t) => t.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const folha = z.getEntries().map((e) => e.entryName).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0]; if (!folha) return { linhas: [], base: 0 };
  const textos = [...le('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => puro(m[1]));
  /* o Excel conta os dias desde 1900, ou desde 1904 quando a pasta de trabalho diz (Codex #2013) */
  const base = Date.UTC(1899, 11, 30) + (/date1904="(1|true)"/.test(le('xl/workbook.xml')) ? 1462 * 864e5 : 0);
  const linhas = [...le(folha).matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map((r) => {
    const l = []; let vez = 0;
    for (const c of (r[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const onde = (/\br="([A-Z]{1,3})\d+"/.exec(c[1]) || [])[1], i = onde ? [...onde].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 : vez, tipo = (/\bt="(\w+)"/.exec(c[1]) || [])[1], v = (/<v>([^<]*)<\/v>/.exec(c[2] || '') || [])[1];
      vez = i + 1; l[i] = tipo === 's' ? textos[+v] : tipo === 'inlineStr' ? puro(c[2] || '') : tipo === 'e' ? null : v === undefined || v === '' ? null : !tipo || tipo === 'n' ? Number(v) : puro(v);
    }
    return l;
  });
  return { linhas, base };
}
function notaDeServico(b) {
  let L, base; try { ({ linhas: L, base } = linhasDaPlanilha(b)); } catch (e) { return null; }
  const topo = Array.from(L[0] || [], (x) => liso(x).trim()), cD = topo.indexOf('data'), cP = topo.indexOf('id do pedido'), cV = topo.findIndex((x) => /^valor d/.test(x)), cL = topo.indexOf('lojista'); if (cD < 0 || cP < 0 || cV < 0 || cL < 0) return null;
  const linhas = L.slice(1).filter((l) => l[cD] != null || l[cP] != null || l[cV] != null), q = new Map(), ids = new Set(), saida = []; let soma = 0, tudo = linhas.length > 0;
  linhas.forEach((l, i) => {
    /* a data: texto, ou o número de série do Excel */
    const d = l[cD], dia = typeof d === 'number' ? (d > 36000 && d < 80000 ? new Date(base + Math.floor(d) * 864e5).toISOString().slice(0, 10) : '') : (/^\s*([0-3]\d)\/([01]\d)\/(20\d\d)/.exec(d || '') || []).slice(1).reverse().join('-') || (/^\s*(20\d\d-[01]\d-[0-3]\d)/.exec(d || '') || [])[1] || '', m = dia.slice(0, 7);
    if (ehMes(m)) q.set(m, (q.get(m) || 0) + 1);
    const pedido = l[cP] == null ? null : typeof l[cP] === 'number' ? l[cP].toFixed(0) : String(l[cP]).trim(); ids.add(pedido === null ? 'linha ' + i : pedido);
    const v = l[cV], t = typeof v === 'string' ? /^\s*(-?)\s*R?\$?\s*(-?)([\d.]+,\d{2})\s*$/.exec(v) : null;
    const c = typeof v === 'number' && isFinite(v) ? Math.round(v * 100) : t ? Number(t[3].replace(/\D/g, '')) * (t[1] || t[2] ? -1 : 1) : null;
    if (c === null) tudo = false; else soma += c;
    saida.push({ dia: ehMes(m) ? dia : null, pedido, valor: c === null ? null : c / 100 });
  });
  /* `linhas` (26/12): cada linha da nota, pra consulta do conector (lib/conector-leitura-financas) — só o dia, o pedido e o valor */
  return { mes: ([...q].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0] || [null])[0], pedidos: ids.size, total: tudo ? soma / 100 : null, linhas: saida, lojista: [...new Set(linhas.map((l) => String(l[cL] == null ? '' : l[cL]).trim()).filter(Boolean))].slice(0, 5).join(' · ') };
}
const reais = (v) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nomeDaNota = (n, mes) => 'Magalu - nota de serviço' + (mes ? ' - ' + mesBR(mes).replace('/', '-') : '') + (n.total === null ? '' : ' - ' + reais(n.total)) + ' - ' + n.pedidos + (n.pedidos === 1 ? ' pedido' : ' pedidos') + '.xlsx';
const nomeDoPdf = (n, mes) => 'Magalu - nota de serviço' + (mes ? ' - ' + mesBR(mes).replace('/', '-') : '') + (n.valor === null ? '' : ' - ' + reais(n.valor)) + (n.servico ? ' - ' + n.servico : '') + '.pdf';
/* a planilha não traz o número da nota: a mesma nota é a que tem as mesmas linhas (dia, pedido e valor), em qualquer ordem. Sem linha nenhuma, ou com valor que não se leu, não se compara */
const marcaDaPlanilha = (n) => (n.linhas.length && n.total !== null ? 'planilha:' + crypto.createHash('sha256').update(JSON.stringify(n.linhas.map((l) => [l.dia, l.pedido, l.valor].join('|')).sort())).digest('hex') : undefined);

/* ── de quem veio e o que é, pelo nome (e, no que o nome cala, pelo texto) ── */
const CONTABIL = /contabil|apuracao|balancete|balanco|(relatorio|livro|registro) (de )?(entrada|saida)|notas nao lancadas/;
const DE_QUEM = [['mercado-pago', /mercado ?pago|m ?pago/], ['banco-do-brasil', /banco do brasil|\bbb\b|\bb\.? ?brasil\b/], ['btg', /\bbtg\b/], ['banco-bling', /\b(banco|conta)( digital)?( d[oe])? bling\b|\bbling (banco|conta)\b|\bextrato( d[oe])? bling\b/], ['magalu-pay', /magalu ?pay/], ['magalu', /magalu|magazine luiza/], ['shopee', /shopee/], ['tiktok', /tik ?tok|bytedance/], ['mercado-livre', /mercado ?livre|\bmeli\b|\bml\b/], ['amazon', /amazon/], ['madeira-madeira', /madeira ?madeira/],
  ['governo', /(^|[^a-z])((das|dare|darf|gnre|pgdas|gps|gfd|inss|fgts|iss|iptu)([^a-z]|$)|dareicms)|prefeitura|simples nacional|\bradar\b|\bdecex\b|receita federal|sefaz/], ['contabilidade', CONTABIL], ['fornecedor', /\bconta de (agua|luz|energia|gas|telefone|internet)\b|\bsabesp|\benel\b|\bcomgas\b|\bvivo\b|\bclaro\b|porto ?(seguro|saude)|plano ?(de )?saude|qualilog|eexames|registro ?br\b|\bgs1\b|\bswift\b|contrato (de )?cambio/]];
/* (28/12, o dono: "Tem os arquivos q a contabilidade gera por conta da folha de pagamento … férias de 1 funcionário, INSS, FGTS, enfim, as contas q pagamos do mês. Quero subir mas sem
   problemas isso e dos outros meses") a folha, os recibos, as férias e a relação do FGTS são da contabilidade; a guia do INSS e a do FGTS, do governo; água, plano de saúde e o eSocial, de fornecedor */
const FOLHA = /\bfolha (de )?(pagamento|pagto|salario|mensal)|^folha\b|holerite|contra ?cheque|pro ?labore|(^|[^a-z])ferias([^a-z]|$)|(^|[^a-z])rescisao([^a-z]|$)|(relatorio|relacao)( geral)? d[eo]s? liquidos|relacao (do |de )?fgts/;
/* o papel da folha por dentro. O extrato do banco também fala em folha e em salário: nele há saldo, e no da folha não */
const ehFolha = (t) => !/saldo (anterior|inicial|do dia)|extrato de conta/.test(t) && (/relacao geral dos liquidos|recibo de pagamento de salario|demonstrativo de pagamento de salario|aviso (previo )?(e recibo )?de ferias|recibo de ferias|termo de rescisao do contrato de trabalho/.test(t) || (/folha mensal/.test(t) && /nome do funcionario|salario base|salario:|empregados/.test(t)) || (/relacao de trabalhadores/.test(t) && /fgts/.test(t))
  /* (01/01/2027, o dono: "é da folha de pagamento extrato mensal q a Contabilidade manda junto do holerite") o extrato mensal e o recibo de OUTRO cálculo — o adiantamento, o 13º —
     não trazem "Extrato Mensal" nem "Folha Mensal": o "546-ExtratoMensal-112026.pdf" entrou como extrato de banco, e o recibo dele, sem dono. Valem os campos do papel */
  || (/competencia:/.test(t) && /calculo:/.test(t) && /(?<![a-z])adm:/.test(t) && /(vinculo|cargo|situacao):/.test(t))
  || (/nome do funcionario/.test(t) && /(?<![a-z])cbo(?![a-z])/.test(t) && /descontos/.test(t)));
/* (o comprovante do INSS ou da folha é comprovante, e o nome do imposto só vale quando mais nada no nome diz o que é: senão o recibo do banco taparia a guia que falta — Codex #2346) */
const O_QUE = [['documento', /\bradar\b|\bdecex\b|contrato social|cartao cnpj|procuracao|alvara/], ['guia', /(^|[^a-z])((das|dare|darf|gnre)([^a-z]|$)|dareicms)/], ['comprovante', /comprovante/], ['folha', FOLHA], ['saldo', /cartas? de saldo|informe/], ['extrato', /extrato/], ['fatura', /fatura|conta de (agua|luz|energia|gas|telefone|internet)/], ['boleto', /boleto/], ['comprovante', /comprovante|\bpagto|\bswift\b|contrato (de )?cambio/], ['contabil', new RegExp(CONTABIL.source + '|pgdas')], ['relatorio', /relatorio/], ['nf', /\bnfs?-?e?\b|nota fiscal|danfe/], ['guia', /(^|[^a-z])(gps|gfd|inss|fgts|iss|iptu)([^a-z]|$)/]];
/* o extrato do dinheiro aplicado não é o da conta: ele mostra o saldo e o rendimento, e o que entra e sai dele já está no extrato da conta. (28/12, o dono: "A Girassol e a Good, ambas tem
   conta no Banco BTG também, faltou adicionar isso") Só vale pelo nome e no que é de banco: "investimento em anúncio" é outra coisa */
const DE_BANCO = new Set(['banco-do-brasil', 'btg', 'banco-bling', 'mercado-pago', 'magalu-pay', 'outro-banco']), APLICADO = /\b(investimentos?|aplicac(ao|oes)|cdb)\b/, diz = (nome) => APLICADO.test(liso(nome).replace(/[_-]+/g, ' '));
function classificar(nome, texto) {
  const c = classe(nome, texto); if (c.origem === 'mercado-pago' && c.tipo === 'outro' && /movimentac/.test(liso(nome))) c.tipo = 'relatorio';   /* (a planilha "Movimentação MercadoPago" é a do relatório) */
  if (c.tipo === 'folha' && c.origem === 'governo') c.origem = 'contabilidade';   /* (a "Relação FGTS" fotografada é a mesma que a lida por dentro: da contabilidade — Codex #2346) */
  return DE_BANCO.has(c.origem) && ['extrato', 'outro'].includes(c.tipo) && diz(nome) ? { origem: c.origem, tipo: 'investimento' } : c;
}
function classe(nome, texto) {
  const n = liso(nome).replace(/\.[a-z0-9]{2,4}$/, '').replace(/[_-]+/g, ' '), t = liso(texto).slice(0, 3000), acha = (l, x) => (l.find(([, r]) => r.test(x)) || [])[0];
  /* o papel da folha diz o que é, tenha o nome que tiver: a contabilidade chama o dela de "Extrato Mensal" (28/12) */
  if (acha(O_QUE, n) !== 'documento' && ehFolha(t)) return { origem: 'contabilidade', tipo: 'folha' };
  /* a guia que a Receita ou o Estado gera, e a cobrança de quem guarda e separa a mercadoria (27/12: seis meses dela ficaram "não sei de quem é") */
  const linha = liso(texto), conta = (LINHA_DE_CONTA.exec(linha) || [])[1], boleto = LINHA_DO_BOLETO.test(linha), guia = (/documento de arrecadacao (do simples nacional|de receitas)|guia do fgts digital/.test(t) && !/declaratorio/.test(t)) || (/prefeitura/.test(t) && conta === '1'), galpao = /armazenagem/.test(t) && /separacao de pedidos/.test(t), doNome = acha(O_QUE, n), pago = [undefined, 'guia', 'boleto', 'fatura'].includes(doNome) && ehComprovante(texto), tipo = pago ? 'comprovante' : (doNome === 'boleto' && guia ? 'guia' : doNome) || (guia ? 'guia' : /extrato de conta/.test(t) ? 'extrato' : /cartas? de saldo/.test(t) && /mercado pago/.test(t) ? 'saldo' : '234'.includes(conta || '-') ? 'fatura' : boleto ? 'boleto' : 'outro');
  /* o boleto que não é de imposto é de quem vendeu ou prestou o serviço */
  /* de quem é o comprovante: do governo, se é de imposto; do fornecedor, se é de boleto. No Pix e na transferência o papel não diz, e a tela não pergunta (ver `faltas`) */
  if (pago) return { origem: acha(DE_QUEM, n) || (/(?<![a-z])(darf|dare|gnre|gps|fgts|iptu)(?![a-z])|simples nacional|receita federal|prefeitura/.test(t) ? 'governo' : doNome === 'boleto' || /(?<![a-z])(titulos?|boletos?)(?![a-z])/.test(t) ? 'fornecedor' : 'outro'), tipo };
  return { origem: acha(DE_QUEM, n) || ((/detalhe dos movimentos/.test(t) && /id da operacao/.test(t)) || (/cartas? de saldo/.test(t) && /mercado pago/.test(t)) ? 'mercado-pago' : /hub pagamentos/.test(t) ? 'magalu-pay' : /extrato de conta corrente/.test(t) && /dt\. balancete|agencia: \d{4}-[\dx] +conta: \d+-[\dx]/.test(t) ? 'banco-do-brasil' : guia || tipo === 'guia' ? 'governo' : tipo === 'folha' ? 'contabilidade' : galpao || tipo === 'boleto' || (tipo === 'fatura' && '234'.includes(conta || '-')) ? 'fornecedor' : 'outro'), tipo };
}

/* ── de que empresa é ──
   Na ordem do que prova mais: o CNPJ de dentro, o nome no começo do texto, o nome do arquivo. Em cada um, se a PRÓPRIA empresa aparece, é daqui (o extrato dela cita a outra
   num Pix, e isso não o faz da outra); mais de uma das outras, não se sabe, e não se diz nada. `curtos` (AMB, GOOD) só vale no nome do arquivo: solta num texto, é palavra comum */
const semLetra = (t) => ' ' + liso(t).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
function deOutra({ nome, texto, lojista, raiz, eu, empresas }) {
  const l = (empresas || []).filter((e) => e && e.id); if (!eu || !l.some((e) => e.id === eu)) return null;
  const raizes = new Set([...String(texto || '').matchAll(/(?<!\d)(\d{2})\.?(\d{3})\.?(\d{3})\/?\d{4}-?\d{2}(?!\d)/g)].map((m) => m[1] + m[2] + m[3]).concat(raiz || []));
  const cita = (t, curtos) => { const s = semLetra(t); return l.filter((e) => (e.nomes || []).concat(curtos ? e.curtos || [] : []).some((n) => semLetra(n).length > 4 && s.includes(semLetra(n)))); };
  for (const [como, achou] of [['cnpj', l.filter((e) => e.raiz && raizes.has(e.raiz))], ['dentro', lojista ? cita(lojista, true) : cita(String(texto || '').slice(0, 1500))], ['nome', cita(String(nome || '').replace(/\.[a-z0-9]{2,4}$/i, ''), true)]]) {
    if (!achou.length) continue;
    return achou.length === 1 && achou[0].id !== eu ? { id: achou[0].id, como } : null;
  }
  return null;
}

/* o extrato de investimento traz também a data em que se aplicou e a do vencimento: por dentro, só vale o período escrito no papel, ou
   datas que sejam TODAS do mesmo mês (uma de vencimento já basta pra não se saber — Codex #2319) */
const umSo = (l) => (l.length === 1 ? l : []);
/* semLer: o que o leitor isolado não conseguiu ler por dentro entra assim mesmo, pelo nome, e diz isso */
const SEM_LER = 'não consegui ler este arquivo por dentro: confira no ✏️ de quem ele é e o mês';
/* (28/12) enquanto ainda há tentativa pela frente, não é pra pessoa preencher nada: o sistema lê sozinho daqui a pouco */
const VAI_LER = 'ainda não li este arquivo por dentro: o servidor estava cheio. Leio sozinho daqui a pouco, não precisa preencher nada', naoLido = (x) => (x.avisos || []).some((a) => a === SEM_LER || a === VAI_LER);
/* `daFoto` (29/12): o texto que o navegador leu na foto (lib/financas-foto). Sem ele, a foto entra pelo nome, e a que ficou por dizer espera a leitura */
/* o PDF que é só a imagem do papel (29/12): quase nenhuma palavra diferente e quase nenhum número dentro (o aplicativo que escaneia às vezes põe o nome dele em cada página) */
const semTexto = (t) => new Set(liso(t).match(/[a-z]{3,}/g)).size < 8 && (t.match(/\d/g) || []).length < 20;
async function preparar({ nome, conteudo, semLer, eu, empresas, daFoto, parcial }) {
  if (!conteudo || !conteudo.length) return nao(400, 'veio vazio (no relatório de um mês sem venda é assim mesmo)');
  const ext = extensaoDe(conteudo, nome); if (!ext) return nao(415, 'este tipo de arquivo não entra: mande PDF, foto, Excel, CSV, OFX, XML ou zip');
  if (conteudo.length > MAX_BYTES) return nao(413, 'o arquivo passa de 25 MB');
  nome = acertaNome(nome);
  const limpo = DA.nomeLimpo(nome, ext), foto = FOTOS.includes(ext), lida = (foto || ext === 'pdf') && typeof daFoto === 'string', texto = semLer ? '' : lida ? daFoto : await textoDe(conteudo, ext), c = classificar(nome, texto), avisos = semLer ? [semLer === 'depois' ? VAI_LER : SEM_LER] : [], escaneado = ext === 'pdf' && !semLer && !lida && semTexto(texto), doNome = foto && FOTO.nomeDeCelular(nome) ? [] : mesesDoNome(nome);
  /* as datas de dentro valem no que é movimento: o extrato, o relatório, o saldo e a fatura, e toda planilha, CSV ou OFX que não seja guia, apuração nem documento
     (o nome sem "extrato" não esconde as datas — Codex #1796). O PDF de outro tipo (boleto, contrato) tem data de emissão e de vencimento: ali vale o nome */
  const nota = ext === 'xlsx' && !semLer ? notaDeServico(conteudo) : null, sha = crypto.createHash('sha256').update(conteudo).digest('hex');
  /* 27/12: o PDF da nota do Magalu também diz sozinho o que é (lib/financas-nota-pdf). A `marca` é a da NOTA: o mesmo papel baixado duas vezes vem com outros bytes, e não entra repetido */
  const pdf = ext === 'pdf' && !semLer && !lida ? await NP.notaPdf({ texto, pdf: conteudo }) : null;
  if (pdf) { const mes = pdf.mes || doNome[0] || null; return { ok: true, ext, nome: DA.nomeLimpo(nomeDoPdf(pdf, mes), ext), sha, marca: pdf.marca || undefined, de: mes, ate: mes, geral: false, origem: 'magalu', tipo: 'nfs', avisos: [], outra: deOutra({ nome, texto, raiz: pdf.tomador, eu, empresas }) }; }
  /* 30/12: o zip dos comprovantes de DIFAL do Mercado Livre diz sozinho o que é (lib/financas-difal-ml): de quem, de que mês, quantas vendas e quanto. A `marca` é a das vendas */
  const difal = ext === 'zip' && !semLer ? await DIFAL.doZip(conteudo, textoDoPdf) : null;
  if (difal) { const de = difal.de || doNome[0] || null, ate = difal.ate || doNome[doNome.length - 1] || de; return { ok: true, ext, nome: DA.nomeLimpo(DIFAL.nomeDe(Object.assign({}, difal, { de, ate })), ext), sha, marca: difal.marca, de, ate, geral: false, origem: 'mercado-livre', tipo: 'comprovante', avisos: [], outra: deOutra({ nome, raiz: difal.raiz, eu, empresas }) }; }
  if (nota) { const mes = nota.mes || doNome[0] || null; return { ok: true, ext, nome: DA.nomeLimpo(nomeDaNota(nota, mes), ext), sha, marca: marcaDaPlanilha(nota), de: mes, ate: mes, geral: false, origem: 'magalu', tipo: 'nfs', avisos: [], outra: deOutra({ nome, lojista: nota.lojista, eu, empresas }), pedidos: nota.linhas.map((l) => l.pedido).filter(Boolean) }; }
  /* 01/01/2027: a nota de serviço que a empresa TOMOU diz sozinha de quem é, o que é e de que mês (lib/financas-nfse): o dono subiu novembro da Girassol e 30 arquivos
     ficaram "não sei de quem é, o que é nem de que mês é". O XML diz tudo (quem emitiu, o número, a competência e o valor vão pro nome). A nota que a própria empresa
     emitiu não é despesa dela: segue o caminho de sempre */
  const nfse = ext === 'xml' && !semLer ? NFSE.doXml(conteudo) : null, propria = !!nfse && !!nfse.cnpj && nfse.cnpj.length === 14 && (empresas || []).some((e) => e && e.id === eu && e.raiz && e.raiz === nfse.cnpj.slice(0, 8));
  if (nfse && !propria) { const mes = nfse.mes || doNome[0] || null; const origem = NFSE.origemDe(nfse), quem = /^CNPJ \d+$/.test(nfse.emitente) && origem !== 'fornecedor' ? ORIGENS[origem] : nfse.emitente;   /* (sem a razão social no XML, o nome do marketplace) */
    return { ok: true, ext, nome: DA.nomeLimpo(NFSE.nomeDe(Object.assign({}, nfse, { mes, emitente: quem })), ext), sha, de: mes, ate: mes, geral: false, origem, tipo: 'nfs', avisos: nfse.cancelada ? ['esta nota de serviço está cancelada'] : [], outra: deOutra({ nome, raiz: nfse.tomador, eu, empresas }) }; }
  /* o PDF dela (o DANFSe): o papel diz que é nota de serviço e a competência; de quem é, só quando o CNPJ de um marketplace conhecido está nele. Vale onde o nome
     não disse outra coisa (o comprovante, o boleto e a guia continuam o que o nome diz) */
  const papel = ext === 'pdf' && !semLer && ['outro', 'nf'].includes(c.tipo) ? NFSE.doPdf(texto, lida) : null;
  /* (Codex #2713) a nota que a PRÓPRIA empresa emitiu não é despesa dela, no PDF também (lido por dentro ou pela imagem): o 1º documento do papel é o de quem emitiu (se é um CPF, não foi a empresa) */
  const danfse = papel && papel.emitiu && (empresas || []).some((e) => e && e.id === eu && e.raiz && e.raiz === papel.emitiu) ? null : papel;
  if (danfse) { c.tipo = 'nfs'; if (c.origem === 'outro') c.origem = NFSE.origemDoPdf(danfse.raizes); }
  if (ext === 'ofx' && c.tipo === 'outro') c.tipo = 'extrato';
  /* (a conta de luz ou de água não é movimento: a data da leitura de antes faria uma conta só valer por dois meses. Ali vale o nome, ou o vencimento — Codex #2346) */
  const consumo = c.tipo === 'fatura' && c.origem === 'fornecedor', movimento = (['extrato', 'relatorio', 'saldo', 'fatura'].includes(c.tipo) && !consumo) || (['csv', 'ofx', 'xlsx'].includes(ext) && !consumo && !['guia', 'contabil', 'folha', 'documento', 'investimento'].includes(c.tipo));
  /* o relatório de vendas do portal do Magalu: reconhecido pelas colunas, e o mês é o da COMPRA (as outras datas dele são de entrega e de repasse) */
  let doPortal = null, pedidos = null; if (ext === 'csv' && !semLer && MRP.tipoDe(conteudo.toString('utf8'))) { c.origem = 'magalu'; c.tipo = 'relatorio'; try { doPortal = MRP.mesesDe(conteudo.toString('utf8')); } catch (e) { doPortal = null; } try { pedidos = MRP.codigosDe(conteudo.toString('utf8')); } catch (e) { pedidos = []; } }
  /* `parcial`: teve página do escaneado que não se leu. O extrato então não diz de que mês até que mês vai: só vale o que a pessoa escreveu no nome, se o que se leu cabe nele (Codex #2495) */
  const metade = movimento && parcial === true, cabe = metade && doNome.length > 0 && mesesDoTexto(texto).every((m) => m >= doNome[0] && m <= doNome[doNome.length - 1]);
  const dentro = doPortal || (metade ? [] : movimento ? mesesDoTexto(texto) : c.tipo === 'investimento' && !doNome.length ? umSo(mesesDoTexto(texto, true)) : []), daGuia = c.tipo === 'guia' ? mesesDaGuia(texto) : c.tipo === 'folha' ? mesesDaFolha(texto) : [], vence = !metade && !doNome.length && !daGuia.length && !dentro.length && ['guia', 'boleto', 'fatura'].includes(c.tipo) ? vencimentoDe(texto) : null;
  const pago = c.tipo === 'comprovante' && !doNome.length ? pagoEm(texto) : null;
  /* a nota escaneada cujo mês a leitura NÃO confirmou: o mês do nome do arquivo só vale se o papel não o desmente — é um dos meses lidos nele, ou não se leu data nenhuma. O nome que diz
     2027 num papel onde só se leu 2026 fica sem mês (Codex, PR #2823) */
  const semConfirmar = !!danfse && lida && !danfse.mes, doPapel = semConfirmar ? (doNome.length === 1 && (!danfse.vistos.length || danfse.vistos.includes(doNome[0])) ? doNome : []) : null;
  const vale = doPapel ? doPapel : danfse && danfse.mes ? [danfse.mes] : pago ? [pago.mes] : c.tipo === 'documento' || (metade && !cabe) ? [] : daGuia.length ? daGuia : dentro.length ? dentro : doNome.length || !vence ? doNome : [vence.slice(0, 7)];
  const de = vale[0] || null, ate = vale[vale.length - 1] || null;
  if (dentro.length && doNome.length && !doPortal && (doNome[0] !== de || doNome[doNome.length - 1] !== ate)) avisos.push('o nome diz ' + entreBR(doNome[0], doNome[doNome.length - 1]) + ', mas as datas de dentro são de ' + entreBR(de, ate) + ': guardei pelas datas');
  if (pago) avisos.push('o nome não diz o mês: guardei pel' + (pago.dia ? 'o dia do pagamento, ' + pago.dia.split('-').reverse().join('/') : 'o mês do pagamento, ' + mesBR(pago.mes)));
  if (vence) avisos.push('o nome não diz o mês: guardei pelo vencimento, ' + vence.split('-').reverse().join('/'));
  if (daGuia.length && doNome.length && (doNome[0] !== de || doNome[doNome.length - 1] !== ate)) avisos.push('o nome diz ' + entreBR(doNome[0], doNome[doNome.length - 1]) + (c.tipo === 'folha' ? ', mas a folha é de ' : /arrecadacao do simples nacional/.test(liso(texto)) ? ', mas a guia é das vendas de ' : ', mas a guia é da competência de ') + entreBR(de, ate) + ': guardei nesse mês');
  if (lida) avisos.unshift(DA_IMAGEM(ext).LI); else if ((foto || escaneado) && faltas({ origem: c.origem, tipo: c.tipo, de, geral: c.tipo === 'documento' }) > 0) avisos.push(DA_IMAGEM(ext).FALTA);
  if (metade && !cabe) avisos.unshift('não consegui ler todas as páginas: diga no ✏️ de que mês até que mês ele vai');
  return { ok: true, ext, nome: limpo, sha, de, ate, geral: c.tipo === 'documento', origem: c.origem, tipo: c.tipo, avisos, semLer: !!semLer, escaneado: escaneado || undefined, desmente: (metade && !cabe && doNome.length > 0) || undefined,
    /* (no relatório de vendas do Magalu o texto é endereço de comprador — "rua Girassol" — e não diz de que loja é: ali falam os pedidos e o nome do arquivo) */
    outra: deOutra({ nome, texto: pedidos ? '' : texto, eu, empresas }), pedidos: pedidos || undefined };
}

/* ── o disco ── */
const pasta = (dir) => path.join(dir, 'financas'), indice = (dir) => path.join(pasta(dir), 'indice.json');
function caminho(dir, id, ext) { if (!ehId(id) || !tem(MIMES, ext)) throw new Error('financas-arquivo: arquivo inválido'); return path.join(pasta(dir), id + '.' + ext); }
function ler(dir) {
  let cru; try { cru = fs.readFileSync(indice(dir), 'utf8'); }
  catch (e) {
    if (!e || e.code !== 'ENOENT') return nao(500, 'não consegui ler a lista de arquivos do Financeiro');
    /* sem lista, mas com arquivos: a lista sumiu. Começar do zero gravaria por cima deles */
    let sobra = []; try { sobra = fs.readdirSync(pasta(dir)).filter((f) => /^F\d+\./.test(f)); } catch (x) { if (!x || x.code !== 'ENOENT') return nao(500, 'não consegui ler a pasta do Financeiro'); }
    return sobra.length ? nao(500, 'a lista de arquivos do Financeiro sumiu, mas os arquivos estão no disco — nada foi gravado por cima') : { ok: true, d: { v: 1, seq: 0, docs: [] } };
  }
  let d; try { d = JSON.parse(cru); } catch (e) { d = null; }
  const bom = d && d.v === 1 && Number.isSafeInteger(d.seq) && Array.isArray(d.docs) && d.docs.every((x) => x && ehId(x.id) && +x.id.slice(1) <= d.seq && tem(MIMES, x.ext) && Number.isSafeInteger(x.rev) && (x.de === null) === (x.ate === null) && (x.de === null || (ehMes(x.de) && ehMes(x.ate))));
  return bom ? { ok: true, d } : nao(500, 'a lista de arquivos do Financeiro está estragada — nada foi gravado por cima');
}
const salvar = (dir, d) => { try { gravarAtomico(indice(dir), JSON.stringify(d), { sincronizar: true }); return null; } catch (e) { return nao(500, 'não consegui gravar (' + ((e && e.code) || 'disco') + ')'); } };
const lista = (dir) => { const r = ler(dir); return r.ok ? { ok: true, docs: r.d.docs } : r; };

/* o mesmo arquivo, ou a mesma nota baixada de novo (`marca`) */
const mesmoPapel = (a, b) => a.sha === b.sha || (!!a.marca && a.marca === b.marca);
function guardar(dir, p, conteudo, quem, agora) {
  const r = ler(dir); if (!r.ok) return r;
  /* a que está valendo primeiro (e, entre as que valem, o próprio arquivo); a que foi tirada, só se não houver outra */
  const iguais = r.d.docs.filter((x) => mesmoPapel(x, p)), vivas = iguais.filter((x) => !x.tirado), igual = vivas.find((x) => x.sha === p.sha) || vivas[0] || iguais[0];
  if (igual) return { ok: true, doc: igual, ja: true };
  const id = 'F' + (r.d.seq + 1), em = new Date(agora).toISOString();
  const doc = { id, rev: 1, nome: p.nome, ext: p.ext, bytes: conteudo.length, sha: p.sha, de: p.de, ate: p.ate, geral: p.geral === true, origem: p.origem, tipo: p.tipo, obs: '', em, por: String(quem || ''), avisos: p.avisos, tirado: null };
  if (p.marca) doc.marca = p.marca; if (p.escaneado) doc.escaneado = true; if (p.vista) doc.vista = p.vista; if (p.outra) doc.outra = { id: p.outra.id, como: p.outra.como };
  try { gravarAtomico(caminho(dir, id, p.ext), conteudo, { sincronizar: true }); } catch (e) { return nao(500, 'não consegui guardar o arquivo (' + ((e && e.code) || 'disco') + ')'); }
  const f = salvar(dir, { v: 1, seq: r.d.seq + 1, docs: r.d.docs.concat(doc) });
  if (f) { try { fs.unlinkSync(caminho(dir, id, p.ext)); } catch (e) { /* fica solto: a lista não o conhece */ } return f; }
  return { ok: true, doc, ja: false };
}
/* o que já está guardado sem dono e sem tipo é lido de novo quando a leitura melhora (LEITURA sobe): o arquivo que a pessoa já subiu se acerta sozinho. O que ela mudou
   no ✏️, tirou, ou que já foi reconhecido não é tocado. A leitura do arquivo demora; a gravação é de uma vez, em cima da lista daquele instante → quantos mudaram.
   (27/12, o dono: "como vai saber o q é o q, qdo vem sem nome") as cinco notas da Magalu ficaram "Outro · Outro": a leitura que não aconteceu (faltou memória, passou do
   prazo) contava como "li e não reconheci", e o arquivo não era tentado nunca mais. Agora ela conta à parte (`tentou`), até MAX_TENTATIVAS */
const LEITURA = 11, MAX_TENTATIVAS = 8;   /* (10, em 01/01/2027: a nota de serviço passou a ser lida por dentro; 11: o extrato mensal e o recibo do adiantamento são folha) */
/* (27/12) a nota do Magalu guardada antes de existir a `marca` também é lida, só pra ganhar a dela: foi assim que as notas de agosto e setembro entraram duas vezes. A repetida é tirada da
   lista pelo sistema (continua guardada, e volta pelo botão), e fica a que a pessoa mexeu, ou a primeira. O que alguém já escreveu na ficha não muda */
/* (27/12) e o que faltou só uma parte: de quem é, o que é, ou o mês; o nome com o acento quebrado; e a guia, que passou a dizer de que mês são as vendas */
const faltas = (x) => (x.origem === 'outro' && x.tipo !== 'comprovante' ? 1 : 0) + (x.tipo === 'outro' ? 1 : 0) + (x.de === null && !x.geral ? 1 : 0), quebrado = (x) => acertaNome(x.nome) !== x.nome, guiaPdf = (x) => x.tipo === 'guia' && x.ext === 'pdf', aplicado = (x) => x.tipo === 'extrato' && DE_BANCO.has(x.origem) && diz(x.nome);   /* (28/12: o de investimento que tinha entrado como extrato da conta — Codex #2319) */
const semDono = (x) => !x.mudou && (faltas(x) > 0 || naoLido(x) || quebrado(x) || guiaPdf(x) || aplicado(x));
/* a leitura nova só vale se souber mais, e sem desdizer o que já se sabia (o nome quebrado é que tinha enganado a leitura: ali ela vale inteira) */
const serve = (x, p) => { if (!p.ok) return false; if (naoLido(x)) return true; if (quebrado(x)) return faltas(p) <= faltas(x);
  /* (29/12: o escaneado lido pela metade desmentiu o mês do nome. Saber o banco e perder o mês empata a conta do que falta, e mesmo assim é isso que vale — Codex #2495) */
  if (p.desmente && x.de !== null && (x.origem === 'outro' || x.origem === p.origem) && (x.tipo === 'outro' || x.tipo === p.tipo)) return true;
  /* (o nome dizia boleto, guia ou fatura, e por dentro é o comprovante de que se pagou — Codex #2503) */
  if (p.tipo === 'comprovante' && ['guia', 'boleto', 'fatura'].includes(x.tipo)) return x.origem === 'outro' || x.origem === p.origem;
  if (x.origem === 'outro' && p.tipo === 'folha') return true;   /* (28/12: a folha que se chama "Extrato Mensal" tinha entrado como extrato) */
  if (x.origem === 'fornecedor' && x.tipo === 'boleto' && p.origem === 'governo' && p.tipo === 'guia') return true;   /* (o carnê da prefeitura que se chama "boleto" — Codex #2346) */
  /* (01/01/2027: o nome dizia "NFSe" e só se sabia que era nota; por dentro é a de serviço, com o mês) */
  if (x.tipo === 'nf' && p.tipo === 'nfs' && (x.origem === 'outro' || x.origem === p.origem)) return faltas(x) >= faltas(p);
  if (x.origem !== 'outro' && x.origem !== p.origem) return false; if (x.tipo === 'extrato' && p.tipo === 'investimento') return true; if (x.tipo !== 'outro' && x.tipo !== p.tipo) return false; return faltas(p) < faltas(x) || (guiaPdf(x) && faltas(p) === faltas(x) && (p.de !== x.de || p.ate !== x.ate)); };
const semMarca = (x) => !x.marca && x.origem === 'magalu' && x.tipo === 'nfs' && (x.ext === 'xlsx' || x.ext === 'pdf');
const porLer = (x) => !x.tirado && (x.leitura || 0) < LEITURA && (semDono(x) || semMarca(x));
const quantosPorLer = (dir) => { const r = ler(dir); return r.ok ? r.d.docs.filter(porLer).length : 0; };
/* o arquivo com o que a leitura nova soube dele. O nome de quando ele chegou não se perde */
const comLeitura = (x, p, agora) => Object.assign({}, x, { rev: x.rev + 1, leitura: LEITURA, vista: 0, nome: p.nome, veio_como: x.nome, de: p.de, ate: p.ate, geral: p.geral, origem: p.origem, tipo: p.tipo, avisos: p.avisos, ...(p.escaneado ? { escaneado: true } : {}), relido: new Date(agora).toISOString() });

/* ── a foto (29/12) ── o texto vem do navegador (public/comum/leitor-de-foto), com a tela aberta. Espera leitura a que ainda não foi lida, a pessoa não mexeu e ficou por dizer */
const LEITURA_DA_FOTO = 2, MAX_FOTO = 3, FOTOS = ['jpg', 'png', 'webp'];
const NA_FOTO = { LI: 'li pela foto: confira se está certo', FALTA: 'ainda não li esta foto: leio sozinho, com esta tela aberta', RUIM: 'não consegui ler esta foto (escura, torta ou de longe): tire outra, ou diga no ✏️ o que ela é', SEM_NOME: 'li esta foto e não achei nela o que falta: diga no ✏️' };
/* (29/12, "Passar a subir tudo na verdade") o PDF que é só papel escaneado vai pelo mesmo caminho */
const NO_PDF = { LI: 'li pela imagem do papel escaneado: confira se está certo', FALTA: 'este PDF não tem texto dentro (papel escaneado?): leio pela imagem, com esta tela aberta', RUIM: 'não consegui ler este PDF escaneado (escuro, torto ou com senha): escaneie de novo, ou diga no ✏️ o que ele é', SEM_NOME: 'li este PDF escaneado e não achei nele o que falta: diga no ✏️' };
const DA_IMAGEM = (ext) => (ext === 'pdf' ? NO_PDF : NA_FOTO);
/* (01/01/2027) a nota de serviço escaneada que foi lida quando UMA data bastava pode estar no mês errado (a do monitoramento foi pra 2027): é lida de novo, uma vez, pela regra das duas datas.
   `foto_datas` marca a que já passou por ela. A que a pessoa mexeu (✏️) ou tirou não é tocada. */
const REGRA_DAS_DATAS = 2, notaDeAntes = (x) => x.ext === 'pdf' && x.escaneado === true && x.tipo === 'nfs' && (x.foto || 0) >= LEITURA_DA_FOTO && (x.foto_datas || 0) < REGRA_DAS_DATAS;
const queFoto = (x) => (FOTOS.includes(x.ext) || (x.ext === 'pdf' && x.escaneado === true)) && !x.tirado && !x.mudou && (((x.foto || 0) < LEITURA_DA_FOTO && faltas(x) > 0) || notaDeAntes(x));
/* { id, texto, certeza } ou { id, falhou: true } (o navegador não conseguiu com ela: três vezes, e a pessoa é quem diz) → { ok, doc, mudou } | nao(…). `hoje`: 'AAAA-MM' */
async function daFoto(dir, b, agora, hoje, casa) {
  if (!b || typeof b !== 'object' || !ehId(b.id) || (b.falhou !== true && (typeof b.texto !== 'string' || typeof b.certeza !== 'number'))) return nao(400, 'pedido inválido');
  const acha = () => { const r = ler(dir); if (!r.ok) return r; const i = r.d.docs.findIndex((x) => x.id === b.id); return i < 0 ? nao(404, 'arquivo não encontrado') : { ok: true, d: r.d, i, x: r.d.docs[i] }; };
  const a = acha(); if (!a.ok) return a; if (!queFoto(a.x)) return { ok: true, doc: a.x, mudou: false };
  let p = null; const texto = b.falhou ? '' : FOTO.limpar(b.texto, hoje), deu = !b.falhou && FOTO.legivel(texto, b.certeza);
  if (deu) { const c = conteudo(dir, b.id); if (!c.ok) return c; p = await preparar(Object.assign({ nome: a.x.veio_como || a.x.nome, conteudo: c.buf, daFoto: texto, parcial: b.parcial === true }, casa)); if (!p.ok) return p; }
  /* (a lista é lida de novo: enquanto isso a pessoa pode ter dito no ✏️ o que é) */
  const n = acha(); if (!n.ok) return n; if (!queFoto(n.x)) return { ok: true, doc: n.x, mudou: false };
  let doc; const t = (n.x.foto_tentou || 0) + 1, avisa = (aviso, mais) => Object.assign({}, n.x, { rev: n.x.rev + 1, avisos: [aviso] }, mais);
  /* a nota de antes da regra das duas datas: vale o que a leitura nova disser dela; a que não se leu de novo, ou não saiu nota, fica SEM mês (o de antes não tem quem confirme) */
  if (notaDeAntes(n.x)) {
    if (b.falhou && t < MAX_FOTO) doc = Object.assign({}, n.x, { foto_tentou: t });
    else doc = deu && p.tipo === 'nfs' ? comLeitura(n.x, p, agora) : avisa(DA_IMAGEM(n.x.ext).SEM_NOME, { de: null, ate: null });
  }
  else if (b.falhou && t < MAX_FOTO) doc = Object.assign({}, n.x, { foto_tentou: t });
  else if (!deu) doc = avisa(DA_IMAGEM(n.x.ext).RUIM, { foto: LEITURA_DA_FOTO });
  else if (!serve(n.x, p)) doc = avisa(DA_IMAGEM(n.x.ext).SEM_NOME, { foto: LEITURA_DA_FOTO });
  else doc = Object.assign(comLeitura(n.x, p, agora), { foto: LEITURA_DA_FOTO });
  if (doc.rev !== n.x.rev) doc.foto_datas = REGRA_DAS_DATAS;
  /* de que empresa é vale sempre que ela foi lida, tenha a foto dito o mês ou não; e o de dentro manda no que o nome dizia (Codex #2463) */
  if (deu && casa) { doc.vista = VISTA; if (p.outra && !n.x.daqui) doc.outra = { id: p.outra.id, como: p.outra.como }; else delete doc.outra; }
  const f = salvar(dir, Object.assign({}, n.d, { docs: n.d.docs.map((x, j) => (j === n.i ? doc : x)) })); return f || { ok: true, doc, mudou: doc.rev !== n.x.rev };
}
async function reler(dir, agora, prep = preparar) {
  const r = ler(dir); if (!r.ok) return 0;
  const novos = new Map();
  for (const x of r.d.docs) {
    if (!porLer(x)) continue;
    const c = conteudo(dir, x.id); if (!c.ok) continue;   /* não abriu agora: tenta na próxima */
    const p = await prep({ nome: x.nome, conteudo: c.buf }); if (p.ocupado) continue;
    if (p.ok && p.semLer) { novos.set(x.id, { rev: x.rev, falhou: true }); continue; }
    novos.set(x.id, { rev: x.rev, marca: (p.ok && p.marca) || null, escaneado: p.ok && p.escaneado === true, p: semDono(x) && serve(x, p) ? p : null });
  }
  if (!novos.size) return 0;
  const d = ler(dir); if (!d.ok) return 0; let mudou = 0;
  const comMarca = (x, n) => (n.marca ? Object.assign(x, { marca: n.marca }) : x);
  let docs = d.d.docs.map((x) => { const n = novos.get(x.id); if (!n || n.rev !== x.rev) return x;
    if (n.falhou) { const t = (x.tentou || 0) + 1; return Object.assign({}, x, t >= MAX_TENTATIVAS ? { tentou: t, leitura: LEITURA, avisos: (x.avisos || []).map((a) => (a === VAI_LER ? SEM_LER : a)) } : { tentou: t }); }   /* (acabaram as tentativas: aí sim a pessoa diz) */
    if (!n.p) return comMarca(Object.assign({}, x, { leitura: LEITURA }, n.escaneado ? { escaneado: true } : {}), n);
    /* a leitura que passou a reconhecer o arquivo também pode dizer de que empresa ele é: a `vista` de antes não vale mais (Codex #2154) */
    mudou++; return comMarca(comLeitura(x, n.p, agora), n); });
  /* a mesma nota, duas vezes: só entre as que ganharam a marca agora (a que a pessoa trouxe de volta pelo botão não é tirada de novo) */
  const agoraMarcadas = new Set([...novos].filter(([, n]) => n.marca).map(([id]) => id)), mexida = (x) => !!(x.mudou || x.obs || x.daqui), fica = new Map();
  for (const x of docs) if (x.marca && !x.tirado) { const f = fica.get(x.marca); if (!f || (mexida(x) && !mexida(f))) fica.set(x.marca, x); }
  docs = docs.map((x) => { const f = x.marca && !x.tirado ? fica.get(x.marca) : null; if (!f || f.id === x.id || mexida(x) || !(agoraMarcadas.has(x.id) || agoraMarcadas.has(f.id))) return x;
    mudou++; return Object.assign({}, x, { rev: x.rev + 1, tirado: { em: new Date(agora).toISOString(), por: 'sistema', igual_a: f.id } }); });
  return salvar(dir, Object.assign({}, d.d, { docs })) ? 0 : mudou;
}
/* o que já estava guardado antes do sistema olhar de que empresa é: olhado uma vez só (`vista`). `olhar(doc, conteudo)` → { outra } | null (não deu agora: fica pra próxima).
   O que a pessoa já disse que é daqui, ou tirou, não é tocado → quantos mudaram de dono */
const VISTA = 1;
/* (o que entrou só pelo nome, sem ser lido por dentro, também: o CNPJ de dentro confirma ou desfaz o que o nome disse — Codex #2141) */
const porVer = (x) => !x.tirado && !x.daqui && (x.vista || 0) < VISTA;
const quantosPorVer = (dir) => { const r = ler(dir); return r.ok ? r.d.docs.filter(porVer).length : 0; };
async function conferirEmpresa(dir, olhar) {
  const r = ler(dir); if (!r.ok) return 0; const vi = new Map();
  for (const x of r.d.docs) { if (!porVer(x)) continue; const c = conteudo(dir, x.id); if (!c.ok) continue; const o = await olhar(x, c.buf); if (o) vi.set(x.id, { rev: x.rev, outra: o.outra || null }); }
  if (!vi.size) return 0;
  const d = ler(dir); if (!d.ok) return 0; let n = 0;
  const docs = d.d.docs.map((x) => { const o = vi.get(x.id); if (!o || o.rev !== x.rev || !porVer(x)) return x; const era = x.outra ? x.outra.id : null, e = o.outra ? o.outra.id : null, novo = Object.assign({}, x, { vista: VISTA }); if (e) novo.outra = { id: e, como: o.outra.como }; else delete novo.outra; if (era !== e) { n++; novo.rev = x.rev + 1; } return novo; });
  return salvar(dir, Object.assign({}, d.d, { docs })) ? 0 : n;
}
/* a ficha que a pessoa preenche no ✏️ → o que está errado nela, ou null */
function erroDaFicha(b) {
  const geral = b.geral === true, de = geral ? null : b.de || null, ate = geral ? null : b.ate || b.de || null;
  if (!tem(ORIGENS, b.origem) || !tem(TIPOS, b.tipo)) return 'diga de quem é e o que é o arquivo';
  if (!geral && (!ehMes(de) || !ehMes(ate) || de > ate)) return 'o mês não está certo';
  return typeof (b.obs === undefined ? '' : b.obs) !== 'string' || String(b.obs || '').length > 300 ? 'a observação passa de 300 letras' : null;
}
function mudar(dir, b, quem, agora) {
  if (!b || typeof b !== 'object' || !ehId(b.id) || !['mudar', 'tirar', 'voltar', 'daqui', 'mandar'].includes(b.acao)) return nao(400, 'pedido inválido');
  const r = ler(dir); if (!r.ok) return r;
  const i = r.d.docs.findIndex((x) => x.id === b.id); if (i < 0) return nao(404, 'arquivo não encontrado');
  const x = r.d.docs[i]; if (b.rev !== x.rev) return nao(409, 'alguém mudou este arquivo agora há pouco — recarregue');
  const n = Object.assign({}, x, { rev: x.rev + 1 }), em = new Date(agora).toISOString();
  if (b.acao === 'tirar') n.tirado = { em, por: String(quem || '') };
  else if (b.acao === 'voltar') n.tirado = null;
  else if (b.acao === 'daqui') { delete n.outra; n.daqui = { em, por: String(quem || '') }; }
  /* (quem chama já conferiu que o arquivo está guardado na outra: ver lib/checkout/rotas-financas) */
  else if (b.acao === 'mandar') { if (typeof b.para !== 'string' || !/^[a-z0-9_-]{1,40}$/.test(b.para)) return nao(400, 'diga pra qual empresa'); delete n.outra; n.tirado = { em, por: String(quem || ''), foi_pra: b.para }; }
  else {
    const errado = erroDaFicha(b); if (errado) return nao(400, errado);
    const geral = b.geral === true, de = geral ? null : b.de || null, ate = geral ? null : b.ate || b.de || null;
    Object.assign(n, { de, ate, geral, origem: b.origem, tipo: b.tipo, obs: String(b.obs || '').trim(), avisos: [], mudou: { em, por: String(quem || '') } });
  }
  const f = salvar(dir, Object.assign({}, r.d, { docs: r.d.docs.map((k, j) => (j === i ? n : k)) })); return f || { ok: true, doc: n };
}
function conteudo(dir, id) {
  if (!ehId(id)) return nao(404, 'arquivo não encontrado');
  const r = ler(dir); if (!r.ok) return r; const doc = r.d.docs.find((x) => x.id === id); if (!doc) return nao(404, 'arquivo não encontrado');
  let buf; try { buf = fs.readFileSync(caminho(dir, id, doc.ext)); } catch (e) { return nao(500, 'o arquivo não está no disco'); }
  return crypto.createHash('sha256').update(buf).digest('hex') === doc.sha ? { ok: true, doc, buf } : nao(500, 'o arquivo no disco não é o que foi guardado');
}

/* ── o ano, linha por linha ── */
const cobre = (x, m) => x.de !== null && x.de <= m && m <= x.ate;
/* `faltam`: só no que chega todo mês, do 1º mês guardado até o último que já terminou (o de agora ainda não falta) */
function quadro(docs, ano, hoje) {
  const vivos = docs.filter((x) => !x.tirado && !x.outra && x.de !== null), linhas = new Map(), mes = (i) => ano + '-' + String(i + 1).padStart(2, '0');
  for (const x of vivos) if (TODO_MES.has(x.tipo)) { const k = x.origem + '|' + x.tipo; if (!linhas.has(k)) linhas.set(k, []); linhas.get(k).push(x); }
  const ord = (o, k) => Object.keys(o).indexOf(k);
  return [...linhas].map(([k, l]) => {
    const [origem, tipo] = k.split('|'), primeiro = l.reduce((a, x) => (x.de < a ? x.de : a), l[0].de), meses = [], faltam = [];
    /* a apuração que chega todo mês é a do contador; a declaração do Simples, da Receita, foi uma vez só (28/12: uma de fevereiro virou nove meses "faltando") */
    const avulso = tipo === 'contabil' && origem !== 'contabilidade';
    for (let i = 0; i < 12; i++) { const m = mes(i), ids = l.filter((x) => cobre(x, m)).map((x) => x.id); meses.push(ids); if (!ids.length && m > primeiro && m < hoje && !avulso) faltam.push(i + 1); }
    return { origem, tipo, meses, faltam };
  }).filter((x) => x.meses.some((m) => m.length) || x.faltam.length).sort((a, b) => ord(ORIGENS, a.origem) - ord(ORIGENS, b.origem) || ord(TIPOS, a.tipo) - ord(TIPOS, b.tipo));
}

module.exports = { LINHAS, MAX_BYTES, textoDoPdf, zipInteiro: DIFAL.ehDoDifal, acertaNome, vencimentoDe, mesesDaGuia, tabelaDaLetra, pasta, ORIGENS, TIPOS, MIMES, TODO_MES, ehMes, cobre, extensaoDe, mesesDoNome, mesesDoTexto, classificar, notaDeServico, deOutra, VISTA, conferirEmpresa, quantosPorVer, preparar, mesmoPapel, guardar, reler, porLer, quantosPorLer, vaiLer: (x) => queFoto(x) || (porLer(x) && (x.avisos || []).includes(VAI_LER)), queFoto, daFoto, erroDaFicha, mudar, lista, conteudo, quadro };
