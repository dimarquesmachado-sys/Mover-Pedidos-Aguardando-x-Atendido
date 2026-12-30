'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-movimento.js — O EXTRATO GUARDADO VIRA MOVIMENTO, COM A PROVA DO SALDO (27/12/2026 — F2 de docs/NORTE-FINANCAS.md)

   O dono: "fazer bater o DRE. Depois podemos fazer um de-para do q é cada conta no extrato". O F1 guarda o arquivo; aqui ele é lido linha por linha: o dia, o histórico,
   quem, e quanto entrou ou saiu. Lê o Banco do Brasil (os dois PDFs: "Consultas - Extrato de conta corrente", com C/D, e "Extrato de Conta Corrente", com (+)/(-)) e o
   Magalu Pay. E, desde 27/12, o do Mercado Pago ("EXTRATO DE CONTA"), que vem cifrado sem senha (lib/pdf-cifrado) e escreve o saldo em cada linha.
   A conta investimento do BTG (28/12) mora em lib/financas-btg. O extrato do Mercado Pago que o sistema busca pela API (30/12) é um CSV que ele mesmo escreve: lib/financas-mp-api. O do Banco do Brasil, igual: lib/financas-bb-api.

   · SÓ ENTRA O QUE SE PROVA. No banco: saldo anterior + lançamentos = o saldo de CADA dia que o extrato escreve, e o do fim. O Magalu Pay não escreve saldo: a prova é o total de
     entradas e o de saídas de cada dia. O que não fecha não entra na conta, e a tela diz em que dia parou.
   · O MESMO MÊS EM DOIS ARQUIVOS não soma duas vezes: o lançamento é o mesmo quando dia, valor e número do documento são os mesmos (sem documento, o histórico). Repetido DENTRO de
     um arquivo é repetido de verdade (dois Pix iguais no mesmo dia).
   · O BURACO aparece: o saldo do fim de um mês tem que ser o do começo do seguinte.
   · Tem nome de cliente: sai só pra tela do admin. O log e o conector, não.

     lerExtrato(texto) → { conta, numero, de, ate, inicial, final, linhas: [{ dia, historico, detalhe, doc, valor }], fecha, porque } | null (não é um destes)     valores em CENTAVOS
     lerArquivo({ conteudo, ext }) → Promise<o mesmo, ou null>                 (é o que a linha separada chama)
     juntar(lidos: [{ id, r }]) → [{ conta, numero, meses: [{ mes, entrou, saiu, quantas, inicial, final, de, ate, avisos, linhas, patrimonio? (só no BTG: lib/financas-btg) }] }]     (no Magalu Pay: inicial, final e de são null; ate só vem no mês em que o extrato foi baixado)
     criar({ pasta(), ler(pedido) → Promise<{ ok, r } | { ok: false, motivo }>, conteudo(id) }) → { ler(docs, soLidos?) → Promise<{ lidos: [{ id, r, erro }], faltam }> }     (soLidos: só o que já foi lido, sem abrir nem gravar nada)
          a leitura de cada arquivo fica guardada em <pasta>/mov-<sha>.json; o que falta é lido por trás, um por vez, e a chamada espera um pouco e responde com o que já tem
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path'), { gravarAtomico } = require('./escrita-atomica'), BTG = require('./financas-btg'), API = require('./financas-mp-api');
const VERSAO = 3;   /* a leitura melhorou: aumente, e o que está guardado é lido de novo */
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const CENT = '\\d{1,3}(?:\\.\\d{3})*,\\d{2}', cents = (t) => Number(t.replace(/\D/g, '')), br = (d) => { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(d); return m[3] + '-' + m[2] + '-' + m[1]; };
const fimDoMes = (m) => m + '-' + String(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate()).padStart(2, '0'), dBR = (d) => d.split('-').reverse().join('/');
const outroDia = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), somaDe = (l) => l.reduce((s, x) => s + x.valor, 0);
const reais = (c) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* o que sobra de um lançamento já separado não pode ter outra data nem outro valor: seria um lançamento engolido, que a conta do saldo não vê quando a entrada e a saída se anulam
   (Codex #2174). A tarifa que diz de que dia é não conta */
const engoliu = (t) => new RegExp('\\d\\d/\\d\\d/\\d{4}|\\d,\\d\\d(?!\\d)').test(String(t).replace(/referente \d\d[./]\d\d[./]\d{4}/gi, ''));
/* a conta é a agência e o número: o mesmo número em duas agências são duas contas; ponto e zero na frente são só o jeito de escrever */
const contaDe = (ag, n) => [ag, n].map((x) => x.replace(/\./g, '').replace(/^0+(?=\d)/, '').toUpperCase()).join(' / ');
/* os lançamentos do banco, já em pedaços { dia, historico, detalhe, doc, valor, saldo } (saldo: o que o extrato escreve depois dele; valor null = é só o saldo) → a prova */
function provar(base, itens, inicial, final) {
  const linhas = []; let s = inicial, porque = null;
  if (inicial === null) porque = 'não achei o saldo anterior';
  for (const x of itens) {
    if (x.valor !== null) { linhas.push({ dia: x.dia, historico: x.historico, detalhe: x.detalhe, doc: x.doc, valor: x.valor }); s += x.valor; }
    if (porque === null && (x.dia < base.de || x.dia > base.ate)) porque = 'tem lançamento de ' + dBR(x.dia) + ', fora do período';
    if (porque === null && x.saldo !== null && x.saldo !== s) porque = 'o saldo de ' + dBR(x.dia) + ' não bate: a conta dá ' + reais(s) + ' e o extrato diz ' + reais(x.saldo);
  }
  /* o mês que ainda está correndo não traz o SALDO do fim: vale até o último dia com o saldo escrito */
  const fim = itens[itens.length - 1]; let ate = base.ate;
  if (porque === null && final === null) { if (fim && fim.saldo !== null) { final = fim.saldo; ate = fim.dia; } else porque = 'não achei o saldo do fim'; }
  if (porque === null && final !== s) porque = 'o saldo do fim não bate: a conta dá ' + reais(s) + ' e o extrato diz ' + reais(final);
  return Object.assign({}, base, { ate, inicial, final, linhas, fecha: porque === null, porque });
}
/* "05/10/2026 0000 12345 144 Pix - Enviado 1.234 10,00 D 90,00 C 05/10 12:00 FULANO" — às vezes com a data do movimento do lado da do balancete */
function bancoCD(t) {
  const p = /per[ií]odo do extrato (\d\d) \/ (\d{4})/i.exec(t), cc = /ag[êe]ncia (\d[\d.]*-[\dxX]) conta corrente (\d[\d.]*-[\dxX])/i.exec(t); if (!p || !cc) return null;
  const numero = contaDe(cc[1], cc[2]), mes = p[2] + '-' + p[1], gerado = (/(\d\d\/\d\d\/\d{4}) \d\d:\d\d:\d\d/.exec(t) || [])[1], fim = fimDoMes(mes), hoje = gerado ? br(gerado) : fim, corpo = t.slice(t.search(/lan[çc]amentos /i)).replace(/consultas - extrato de conta corrente .{0,300}? per[ií]odo do extrato \d\d \/ \d{4}(?: lan[çc]amentos dt\. balancete .{0,120}? valor r\$ saldo)?/gi, ' ').replace(/\s+/g, ' ');   /* (o cabeçalho repetido na página seguinte cairia colado no último lançamento) */
  const base = { conta: 'banco-do-brasil', numero, de: mes + '-01', ate: hoje >= mes + '-01' && hoje < fim ? hoje : fim }, itens = []; let inicial = null, final = null, sobrou = null;
  /* a tarifa diz de que dia é ("Cobrança referente 01/09/2026"): essa data não começa lançamento nenhum */
  const pedacos = corpo.replace(/(referente \d\d)\/(\d\d)\/(\d{4})/gi, '$1.$2.$3').replace(/^.*?lan[çc]amentos /i, ' ').split(/(?<!\d\d\/\d\d\/\d{4} )(?=\b\d\d\/\d\d\/\d{4} (?:\d\d\/\d\d\/\d{4} )?\d{4} \d{5} \d{3} )/), topo = pedacos.shift(), sinal = (v, l) => cents(v) * (l === 'D' ? -1 : 1);
  if (engoliu(topo)) sobrou = base.de;
  for (const ped of pedacos) {
    const c = /^(\d\d\/\d\d\/\d{4}) (?:\d\d\/\d\d\/\d{4} )?\d{4} \d{5} (\d{3}) (.*)$/.exec(ped), dia = br(c[1]), m = new RegExp('^(.*?) ?(' + CENT + ') ([CD])(?: (' + CENT + ') ([CD]))?(?= |$)(.*)$').exec(c[3]);
    if (!m) { sobrou = sobrou || dia; continue; }
    if (c[2] === '000' && /saldo anterior/i.test(m[1])) { inicial = sinal(m[2], m[3]); continue; }
    if (c[2] === '999') { final = sinal(m[2], m[3]); break; }   /* S A L D O: daqui pra baixo é rodapé, propaganda e lançamento futuro */
    if (engoliu(m[1]) || engoliu(m[6])) sobrou = sobrou || dia;
    const d = /^(.*?) (\d[\d.]*)$/.exec(m[1]);
    itens.push({ dia, historico: (d ? d[1] : m[1]).trim(), detalhe: m[6].trim().replace(/(referente \d\d)\.(\d\d)\.(\d{4})/i, '$1/$2/$3'), doc: d ? d[2].replace(/\D/g, '') : '', valor: sinal(m[2], m[3]), saldo: m[4] ? sinal(m[4], m[5]) : null });
  }
  const r = provar(base, itens, inicial, final); return sobrou && r.fecha ? Object.assign(r, { fecha: false, porque: 'não entendi um lançamento de ' + dBR(sobrou) }) : r;
}
/* "20/10/2026 10,00 (+) 12345 1234 Pix - Recebido 20/10 12:00 FULANO", e o saldo como se fosse um lançamento: "20/10/2026 100,00 (+) 12345 Saldo do dia" */
function bancoSinal(t) {
  const p = /per[ií]odo: (\d\d) a (\d\d)\/(\d\d)\/(\d{4})/i.exec(t), cc = /ag[êe]ncia: (\d[\d.]*-[\dxX]) conta: (\d[\d.]*-[\dxX])/i.exec(t); if (!p || !cc) return null;
  const numero = contaDe(cc[1], cc[2]), mes = p[4] + '-' + p[3], base = { conta: 'banco-do-brasil', numero, de: mes + '-' + p[1], ate: mes + '-' + p[2] }, itens = []; let inicial = null, final = null, sobrou = null;
  /* o cabeçalho se repete em cada página, e cai colado no último lançamento da anterior */
  const pedacos = t.replace(/extrato de conta corrente cliente: .{0,200}? per[ií]odo: \d\d a \d\d\/\d\d\/\d{4}(?: lan[çc]amentos dia documento valor lote hist[óo]rico)?/gi, ' ').replace(/\s+/g, ' ').replace(/ informa[çc][õo]es adicionais .*$/i, '').split(new RegExp('(?=\\b\\d\\d/\\d\\d/\\d{4} ' + CENT + ' \\([+-]\\))')); if (engoliu(pedacos.shift())) sobrou = base.de;
  for (const ped of pedacos) {
    const m = new RegExp('^(\\d\\d/\\d\\d/\\d{4}) (' + CENT + ') \\(([+-])\\) ?(.*)$').exec(ped), dia = br(m[1]), v = cents(m[2]) * (m[3] === '-' ? -1 : 1), resto = m[4].trim();
    const ruim = engoliu(resto);
    if (/^saldo anterior/i.test(resto)) { inicial = v; if (ruim) sobrou = sobrou || dia; continue; }
    if (/^s ?a ?l ?d ?o\b(?! do dia)/i.test(resto)) { final = v; break; }
    if (ruim) sobrou = sobrou || dia;
    if (/^(\d{4,5} )?saldo do dia/i.test(resto)) { itens.push({ dia, valor: null, saldo: v }); continue; }
    const d = /^\d{4,5} (?:(\d+) )?(\D.*)$/.exec(resto); if (!d) { sobrou = sobrou || dia; itens.push({ dia, historico: resto, detalhe: '', doc: '', valor: v, saldo: null }); continue; }
    /* o histórico e quem vêm colados: quem começa na hora do Pix, no banco da TED ou depois do nome do lançamento */
    const h = /^(.*?) (\d\d\/\d\d \d\d:\d\d .*|\d{3} \d{4} .*|Cobrança referente .*)$/.exec(d[2]) || /^((?:Pagamento de Boleto|Impostos|Pagto [^ ]+|Pagamento de [^ ]+)) (.*)$/i.exec(d[2]);
    itens.push({ dia, historico: h ? h[1] : d[2], detalhe: h ? h[2] : '', doc: d[1] || '', valor: v, saldo: null });
  }
  const r = provar(base, itens, inicial, final); return sobrou && r.fecha ? Object.assign(r, { fecha: false, porque: 'não entendi um lançamento de ' + dBR(sobrou) }) : r;
}
/* "21 out 2026 Total de entradas (sem entradas neste dia) Total de saídas - R$ 30,00 PIX Debito Pix Enviado - Fulano - R$ 20,00 …" */
function magaluPay(t0) {
  const cc = /ag[êe]ncia (\d+) conta (\d+)/i.exec(t0); if (!cc) return null; const numero = contaDe(cc[1], cc[2]);
  /* o rodapé e o topo de cada página caem no meio de um dia */
  const t = t0.replace(/ag[êe]ncia \d+ conta \d+/gi, ' ').replace(/magalupay extrato gerado dia .*? às \d\d:\d\d( \d+ de \d+)?/gi, ' ').replace(/movimenta[çc][õo]es/gi, ' ').replace(/\s+/g, ' ');
  const partes = t.split(/(?=\b\d\d (?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez) \d{4} Total de entradas)/i), dias = partes.filter((x) => /^\d\d \w{3} \d{4} Total/i.test(x)), linhas = []; let porque = null, solto = null, primeiro = null, ultimo = null;
  const V = '(- ?)?R\\$ (' + CENT + ')', valor = (s, v) => cents(v) * (s ? -1 : 1);
  for (const ped of dias) {
    const c = /^(\d\d) (\w{3}) (\d{4}) Total de entradas(.*?)Total de sa[ií]das(.*)$/i.exec(ped); if (!c) { porque = porque || 'não entendi um dia do extrato'; continue; }
    const dia = c[3] + '-' + String(MESES.indexOf(c[2].toLowerCase()) + 1).padStart(2, '0') + '-' + c[1];
    if (ultimo && dia <= ultimo && porque === null) porque = 'os dias estão fora de ordem em ' + dBR(dia); ultimo = dia; if (!primeiro) primeiro = dia;
    const antes = solto; solto = null;
    [[c[4], 'entradas'], [c[5], 'saídas']].forEach(([parte, nome], qual) => {
      let p = parte.trim(), total = null; const nada = /^\(sem (?:entradas|sa[ií]das) neste dia\)/i.exec(p), v = new RegExp('^' + V).exec(p);
      if (nada) { total = 0; p = p.slice(nada[0].length); } else if (v) { total = valor(v[1], v[2]); p = p.slice(v[0].length); }
      else if (!qual && antes !== null) total = antes;   /* o PDF salvo pelo navegador escreve, na virada da página, o total antes do dia dele */
      let soma = 0, resto = p.replace(new RegExp(' ?(\\D.*?) ' + V, 'g'), (_, h, s, x) => { const val = valor(s, x), m = /^(PIX [^ ]+(?: P2P)?|[^-]+?) (Pix (?:Recebido|Enviado|Devolvido).*)$/i.exec(h.trim()); soma += val; if (porque === null && /total de (?:entradas|sa[ií]das)|\b\d\d (?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez) \d{4}/i.test(h)) porque = 'não entendi um lançamento de ' + dBR(dia); linhas.push({ dia, historico: m ? m[1] : h.trim(), detalhe: m ? m[2] : '', doc: '', valor: val }); return ''; }).trim();
      const so = qual && new RegExp('^' + V + '$').exec(resto); if (so) { solto = valor(so[1], so[2]); resto = ''; }
      if (porque === null && (total === null || total !== soma)) porque = 'o total de ' + nome + ' de ' + dBR(dia) + ' não bate' + (total === null ? '' : ': os lançamentos dão ' + reais(soma) + ' e o extrato diz ' + reais(total));
      if (porque === null && resto) porque = 'não entendi um lançamento de ' + dBR(dia);
    });
  }
  if (porque === null && partes.some((x) => !dias.includes(x) && /R\$/.test(x))) porque = 'não entendi o começo do extrato';
  if (!dias.length) porque = 'não achei nenhum dia com movimento';
  /* ele não diz o período, só o dia em que foi baixado: no mês desse dia, vale até ali */
  const g = /extrato gerado dia (\d\d) de ([a-zç]+) de (\d{4})/i.exec(t0), mg = g ? MESES.indexOf(g[2].slice(0, 3).toLowerCase()) + 1 : 0, gerado = mg ? g[3] + '-' + String(mg).padStart(2, '0') + '-' + g[1] : null;
  return { conta: 'magalu-pay', numero, gerado, de: primeiro, ate: ultimo, inicial: null, final: null, linhas, fecha: porque === null, porque };
}
/* "01-05-2026 Liberação de dinheiro 123456789012 R$ 10,00 R$ 110,00": dia, o que foi, o número da operação, o valor e o saldo depois dele. A descrição que não cabe na linha é escrita antes da
   data; na virada da página ela pode vir trocada, e quem diz a ordem certa é o nome do lançamento */
const O_QUE_FOI = ['Liberação de dinheiro cancelada', 'Liberação de dinheiro', 'Cancelamento de liberação de dinheiro', 'Cancelamento do reembolso', 'Pagamento com Código QR', 'Pagamento com QR', 'Pagamento de conta', 'Pix enviado', 'Pix recebido', 'Devolução de Pix enviado', 'Bônus por envio',
  'Débito por dívida/dinheiro retido', 'Débito por dívida', 'Débito por troca', 'Dinheiro retido', 'Dinheiro recebido', 'Dinheiro reservado', 'Dinheiro retirado', 'Reembolso de dinheiro', 'Reembolso', 'Entrada de dinheiro', 'Cashback', 'Pagamento'];
const foiO = (d) => O_QUE_FOI.find((x) => (d + ' ').toLowerCase().startsWith(x.toLowerCase() + ' '));
function mercadoPago(t0) {
  const V = 'R\\$ (-?' + CENT + ')', val = (x) => cents(x) * (x[0] === '-' ? -1 : 1), dito = (n) => { const m = new RegExp(n + ': ' + V, 'i').exec(t0); return m ? val(m[1]) : null; }, dia = (x) => x.split('-').reverse().join('-');
  const p = /\bde (\d\d-\d\d-\d{4}) al (\d\d-\d\d-\d{4})/i.exec(t0), cc = /cpf\/cnpj: [\d./-]+ (\d+) (\d+) ag[êe]ncia: conta:/i.exec(t0) || /ag[êe]ncia: (\d+) conta: (\d+)/i.exec(t0); if (!p || !cc) return null;
  const g = (/data de gera[çc][ãa]o: (\d\d-\d\d-\d{4})/i.exec(t0) || [])[1], de = dia(p[1]), ate = dia(p[2]), base = { conta: 'mercado-pago', numero: contaDe(cc[1], cc[2]), de, ate: g && dia(g) >= de && dia(g) < ate ? dia(g) : ate }, folhas = (/^ ?\d+ \/ (\d+) /.exec(t0) || [])[1];
  /* fora o que se repete em cada página: o número dela, o título das colunas, o saldo do fim (escrito no pé da primeira) e o rodapé */
  let t = t0.replace(/^.*?detalhe dos movimentos/i, ' ').replace(new RegExp('saldo final: ' + V, 'i'), ' ').replace(/data de gera[çc][ãa]o: \d\d-\d\d-\d{4} .*?www\.mercadopago\.com\.br/gi, ' ').replace(/data descri[çc][ãa]o id da opera[çc][ãa]o valor saldo/gi, ' ');
  if (folhas) t = t.replace(new RegExp('(?<![^ ])\\d+ / ' + folhas + '(?![^ ])', 'g'), ' '); t = t.replace(/\s+/g, ' ');
  const itens = [], linha = new RegExp('(?<![^ ])(\\d\\d-\\d\\d-\\d{4}) (.{0,400}?) ?(\\d{5,}) ' + V + ' ' + V + '(?![^ ])', 'g'), ruim = (x) => /\d\d-\d\d-\d{4}|R\$|\d,\d\d(?!\d)/.test(x); let fim = 0, sobrou = null;
  for (const m of t.matchAll(linha)) {
    const antes = t.slice(fim, m.index).trim(), d = dia(m[1]); fim = m.index + m[0].length; if (ruim(antes) || ruim(m[2])) sobrou = sobrou || d;
    const texto = (antes + ' ' + m[2]).trim(), h = foiO(texto), meio = h ? 0 : O_QUE_FOI.reduce((k, x) => (k > 0 ? k : (' ' + texto + ' ').toLowerCase().indexOf(' ' + x.toLowerCase() + ' ')), -1), q = h || (meio > 0 ? foiO(texto.slice(meio)) : null);
    itens.push({ dia: d, historico: q || texto || 'sem descrição', detalhe: q ? (texto.slice(meio + q.length).trim() + ' ' + texto.slice(0, meio).trim()).trim() : '', doc: m[3], valor: val(m[4]), saldo: val(m[5]) });
  }
  if (t.slice(fim).trim()) sobrou = sobrou || (itens.length ? itens[itens.length - 1].dia : de);
  const r = provar(base, itens, dito('saldo inicial'), dito('saldo final')), nao = (porque) => (r.fecha ? Object.assign(r, { fecha: false, porque }) : r);
  if (sobrou) return nao('não entendi um lançamento de ' + dBR(sobrou));
  /* e os dois totais do topo: a linha que o PDF não trouxe apareceria aqui mesmo que o saldo fechasse */
  for (const [n, q, s] of [['entradas', 'entradas', 1], ['saídas', 'sa[ií]das', -1]]) { const diz = dito(q), soma = somaDe(r.linhas.filter((x) => x.valor * s > 0)); if (diz !== soma) return nao('o total de ' + n + ' não bate' + (diz === null ? '' : ': os lançamentos dão ' + reais(soma) + ' e o extrato diz ' + reais(diz))); }
  return r;
}
function lerExtrato(texto) {
  const t = String(texto || '').replace(/\s+/g, ' ');
  if (BTG.ehBtg(t)) return BTG.ler(t, { provar });
  if (/total de entradas/i.test(t) && /magalupay/i.test(t)) return magaluPay(t);
  if (/detalhe dos movimentos/i.test(t) && /id da opera[çc][ãa]o/i.test(t)) return mercadoPago(t);
  if (/consultas - extrato de conta corrente/i.test(t)) return bancoCD(t);
  if (/extrato de conta corrente/i.test(t) && /\([+-]\)/.test(t)) return bancoSinal(t);
  return null;
}
/* o arquivo inteiro, ou o motivo: um pedaço que fecha a conta esconderia o resto */
async function lerArquivo({ conteudo, ext }) {
  if (ext === 'csv') { const t = Buffer.from(conteudo).toString('utf8'); return API.ehDaApi(t) ? API.ler(t, { provar }) : null; }
  if (ext !== 'pdf') return null;
  let t; try { t = await require('./pdf-texto-inteiro').textoInteiro(conteudo); } catch (e) { if (!e || !e.porque) throw e; return { conta: null, numero: null, de: null, ate: null, inicial: null, final: null, linhas: [], fecha: false, porque: e.porque }; }
  return lerExtrato(t);
}

/* os arquivos de uma conta, num movimento só */
const marca = (x) => x.dia + '|' + x.valor + '|' + (x.doc || (x.historico + ' ' + x.detalhe).toLowerCase());
function unir(rs) {
  const tudo = new Map();
  for (const r of rs) { const daqui = new Map(); for (const x of r.linhas) { const k = marca(x); if (!daqui.has(k)) daqui.set(k, []); daqui.get(k).push(x); } for (const [k, l] of daqui) if (!tudo.has(k) || tudo.get(k).length < l.length) tudo.set(k, l); }
  return [...tudo.values()].flat().sort((a, b) => a.dia.localeCompare(b.dia));
}
function juntar(lidos) {
  const contas = new Map();
  for (const r of API.semRepetir(lidos.map((x) => x.r).filter((r) => r && r.fecha))) { const k = r.conta + '|' + r.numero; if (!contas.has(k)) contas.set(k, []); contas.get(k).push(r); }
  return [...contas.values()].map((rs) => {
    const linhas = unir(rs), temSaldo = rs[0].inicial !== null, meses = [...new Set(rs.flatMap((r) => { const l = []; for (let m = r.de.slice(0, 7); m <= r.ate.slice(0, 7); m = outroDia(fimDoMes(m), 1).slice(0, 7)) l.push(m); return l; }))].sort();
    let antes = null;
    return { conta: rs[0].conta, numero: rs[0].numero, meses: meses.map((mes) => {
      const l = linhas.filter((x) => x.dia.slice(0, 7) === mes), a = mes + '-01', z = fimDoMes(mes), dele = rs.filter((r) => r.de <= z && r.ate >= a), avisos = [];
      const fica = { mes, entrou: somaDe(l.filter((x) => x.valor > 0)), saiu: somaDe(l.filter((x) => x.valor < 0)), quantas: l.length, inicial: null, final: null, de: null, ate: null, avisos, linhas: l }, pat = dele.map((r) => r.patrimonio).find((p) => p && p.mes === mes); if (pat) fica.patrimonio = pat;
      if (!temSaldo) { const g = dele.map((r) => r.gerado || '').sort().pop(); if (g && g <= z) fica.ate = g; return fica; }
      /* o saldo na véspera do 1º dia lido e no último: do arquivo que alcança cada ponta */
      const no = (r, dia) => r.inicial + somaDe(r.linhas.filter((x) => x.dia < dia)), comeco = dele.slice().sort((x, y) => x.de.localeCompare(y.de))[0], fim = dele.slice().sort((x, y) => y.ate.localeCompare(x.ate))[0];
      fica.de = comeco.de > a ? comeco.de : a; fica.ate = fim.ate < z ? fim.ate : z; fica.inicial = no(comeco, fica.de); fica.final = no(fim, outroDia(fica.ate, 1));
      /* os dias que nenhum extrato cobre, mesmo com o saldo igual dos dois lados: o que entrou e saiu ali se anula na conta, e some calado (Codex #2174) */
      const buracos = []; let ate = null; for (const r of dele.slice().sort((x, y) => x.de.localeCompare(y.de))) { if (ate !== null && r.de > outroDia(ate, 1)) buracos.push([...new Set([dBR(outroDia(ate, 1)), dBR(outroDia(r.de, -1))])].join(' a ')); if (ate === null || r.ate > ate) ate = r.ate; }
      if (buracos.length) avisos.push('falta o extrato de ' + buracos.join(' e de '));
      else if (fica.inicial + fica.entrou + fica.saiu !== fica.final) avisos.push('os extratos deste mês não combinam: do saldo do começo ao do fim, os lançamentos não fecham');
      if (!antes && fica.de > a) avisos.push('começa em ' + dBR(fica.de));
      if (antes && fica.de !== outroDia(antes.ate, 1)) avisos.push('falta extrato entre ' + dBR(antes.ate) + ' e ' + dBR(fica.de));
      else if (antes && antes.final !== fica.inicial) avisos.push('não emenda com o mês anterior: terminou em ' + reais(antes.final) + ' e este começa em ' + reais(fica.inicial));
      antes = fica; return fica;
    }) };
  });
}
/* o mês do dia 1 ao último, sem buraco no meio (o "não emenda com o mês anterior" é do vizinho, não dele) */
const mesInteiro = (m) => m.de === m.mes + '-01' && m.ate === fimDoMes(m.mes) && !m.avisos.some((a) => /^(falta o extrato de|os extratos deste mês)/.test(a));
/* quem é lido: o extrato que está valendo, e o da conta investimento do BTG (os outros de investimento ainda não têm leitor) */
const seLe = (d) => (d.tipo === 'extrato' || (d.tipo === 'investimento' && d.origem === 'btg')) && !d.tirado && !d.outra;
const ESPERA = 6000, POR_QUE = { prazo: 'demorou demais pra ler', memoria: 'é grande demais pra ler', erro: 'não abriu (protegido por senha, ou com defeito)' };
function criar({ pasta, ler, conteudo, espera = ESPERA }) {
  const onde = (d) => path.join(pasta(), 'mov-' + String(d.sha).replace(/[^0-9a-f]/gi, '').slice(0, 32) + '.json');
  /* o que não deu pra abrir, ou pra gravar, fica dito só na memória: senão a tela perguntaria pra sempre, e cada pergunta leria tudo de novo */
  const semDisco = new Map();
  const guardado = (d) => { try { const x = JSON.parse(fs.readFileSync(onde(d), 'utf8')); return x && x.v === VERSAO ? x : semDisco.get(d.sha) || null; } catch (e) { return semDisco.get(d.sha) || null; } };
  let andando = null;
  async function porTras(docs) {
    for (const d of docs) {
      if (guardado(d)) continue;
      let x; if (d.ext !== 'pdf' && !API.daApi(d.marca)) x = { r: null, erro: 'só leio o extrato em PDF' };
      else { const c = conteudo(d.id); if (!c.ok) { semDisco.set(d.sha, { r: null, erro: 'não consegui abrir o arquivo guardado' }); continue; } const l = await ler({ conteudo: c.buf, ext: d.ext }); if (!l.ok && l.motivo === 'ocupado') return; x = l.ok ? { r: l.r, erro: l.r ? l.r.porque : 'não é um modelo de extrato que eu conheço' } : { r: null, erro: POR_QUE[l.motivo] || POR_QUE.erro }; }
      try { gravarAtomico(onde(d), JSON.stringify({ v: VERSAO, r: x.r, erro: x.erro })); } catch (e) { semDisco.set(d.sha, x); console.log('[FINANÇAS] não guardei a leitura de um extrato: ' + String((e && e.code) || 'disco')); }
    }
  }
  return { async ler(docs, soLidos) {
    const quais = docs.filter(seLe), por = () => quais.map((d) => ({ d, x: guardado(d) }));
    if (!soLidos && por().some((p) => !p.x)) {
      if (!andando) andando = porTras(quais).catch((e) => { console.log('[FINANÇAS] não li um extrato: ' + String((e && e.code) || 'erro')); }).then(() => { andando = null; });
      let t; await Promise.race([andando, new Promise((ok) => { t = setTimeout(ok, espera); })]); clearTimeout(t);
    }
    const p = por(); return { lidos: p.filter((y) => y.x).map((y) => ({ id: y.d.id, r: y.x.r, erro: y.x.erro })), faltam: p.filter((y) => !y.x).length };
  } };
}
module.exports = { VERSAO, provar, contaDe, lerExtrato, lerArquivo, juntar, mesInteiro, marca, seLe, criar };
