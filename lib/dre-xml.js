'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-xml.js — LÊ O XML DE UM DOCUMENTO FISCAL (24/12/2026; docs/NORTE-DRE-PRESUMIDO.md, P5a). Pura: sem rede e sem disco.

   O dono: "ter um lugar pra subir os XML e aí sim rodar ler eles tudo" … "isso garantindo q bata os valores aqui quanto lá na
   Contabilidade". O imposto do Lucro Presumido é o DESTACADO na nota, item a item: aqui ele é lido, nunca calculado.

   ler(Buffer ou texto) → { ok: true, tipo, … } | { ok: false, erro }
     'nfe'    a NF-e/NFC-e: chave, número, série, sentido (saida/entrada), finalidade, emissão, situação, emitente, destinatário, as notas
              referidas, os itens com o imposto de cada um, os totais, e `diferencas` (a soma dos itens que não bate com o total da nota)
              e `nao_lidos` (o imposto que está na nota e esta peça ainda não lê, pelo nome da etiqueta)
     'cte'    o frete: quem é o TOMADOR (é dele o crédito), o valor, o ICMS e as notas transportadas
     'nfse'   a de serviço no modelo NACIONAL. A dos modelos de prefeitura é recusada com o nome disso, até haver uma de verdade pra conferir
     'evento' o cancelamento (e os outros): a chave da nota e se vale. A nota em si não sabe que foi cancelada: quem guarda junta os dois

   REGRAS:
     · CPF NUNCA SAI DAQUI, nem nome, endereço, e-mail ou texto livre da nota: do destinatário ficam o tipo de pessoa, a UF e, se for
       empresa, o CNPJ. O erro também não repete o que estava escrito no arquivo. A chave da nota de produtor pessoa física traz o CPF dentro: vira um resumo (sha256).
     · dinheiro em centavos inteiros. A etiqueta que não está na nota é null ("não destacado"), diferente do 0,00 escrito nela.
     · número fora do formato, chave que não fecha o dígito ou falta do que identifica a nota → erro: nota lida pela metade não existe.
     · só vale o que a SEFAZ autorizou em produção: `situacao` 'autorizada'; sem o protocolo, 'sem_protocolo'; `homologacao` recusa.
     · arquivo de fora: DOCTYPE/ENTITY é recusado, e há teto de tamanho, de profundidade e de etiquetas.
   OS NOMES DAS ETIQUETAS: CBS, IBS e Seletivo conferidos em 24/12/2026 na NT 2025.002 v1.61 (NF-e) e na NT 004 do SE/CGNFS-e (serviço). Falta
   conferir com um XML de verdade de cada tipo (o dono ainda não mandou): o upload é o próximo passo.
   ═══════════════════════════════════════════════════════════════════════════════ */
const crypto = require('crypto');
const MAX_BYTES = 5 * 1024 * 1024, MAX_NOS = 400000, MAX_FUNDO = 60;
class Recusa extends Error {}
const recusa = (m) => { throw new Recusa(m); };

/* ── o XML em árvore: { nome (sem o prefixo do namespace), attr, filhos, texto } ── */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const semEnt = (s) => s.replace(/&(#x[0-9a-fA-F]{1,6}|#\d{1,7}|[a-z]+);/g, (t, e) => {
  if (e[0] !== '#') return Object.prototype.hasOwnProperty.call(ENT, e) ? ENT[e] : recusa('o XML usa um símbolo que não existe');
  const c = e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1);
  return c > 0 && c <= 0x10ffff && !(c >= 0xd800 && c <= 0xdfff) ? String.fromCodePoint(c) : '';
});
function texto(entrada) {
  if (!Buffer.isBuffer(entrada)) { if (typeof entrada !== 'string') recusa('não é um arquivo XML'); if (entrada.length > MAX_BYTES) recusa('o arquivo é grande demais pra ser uma nota'); return entrada.replace(/^\ufeff/, ''); }
  if (entrada.length > MAX_BYTES) recusa('o arquivo é grande demais pra ser uma nota');
  const cod = /^[^>]{0,200}encoding\s*=\s*["']([\w-]+)["']/i.exec(entrada.toString('latin1', 0, 200)), nome = cod ? cod[1].toLowerCase() : 'utf-8';
  if (/^(iso-8859-1|latin1|windows-1252)$/.test(nome)) return new TextDecoder('windows-1252').decode(entrada);
  if (!/^utf-?8$/.test(nome)) recusa('não sei ler a codificação deste XML');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(entrada); } catch (e) { return recusa('o arquivo não está em UTF-8, como diz que está'); }
}
function arvore(s) {
  const raiz = { nome: '', attr: {}, filhos: [], texto: '' }, pilha = [raiz];
  let i = 0, nos = 0;
  while (i < s.length) {
    const j = s.indexOf('<', i), topo = pilha[pilha.length - 1];
    const t = s.slice(i, j < 0 ? s.length : j); if (t.trim()) { if (topo === raiz) recusa('não é um arquivo XML'); topo.texto += semEnt(t); }
    if (j < 0) break;
    if (s.startsWith('<!--', j)) { const f = s.indexOf('-->', j + 4); if (f < 0) recusa('o XML está cortado'); i = f + 3; continue; }
    if (s.startsWith('<![CDATA[', j)) { const f = s.indexOf(']]>', j); if (f < 0) recusa('o XML está cortado'); topo.texto += s.slice(j + 9, f); i = f + 3; continue; }
    if (s.startsWith('<?', j)) { const f = s.indexOf('?>', j); if (f < 0) recusa('o XML está cortado'); i = f + 2; continue; }
    if (s.startsWith('<!', j)) recusa('o XML tem uma declaração que nota fiscal não tem');
    let f = j + 1, aspas = '';
    for (; f < s.length; f++) { const c = s[f]; if (aspas) { if (c === aspas) aspas = ''; } else if (c === '"' || c === "'") aspas = c; else if (c === '>') break; }
    if (f >= s.length) recusa('o XML está cortado');
    const miolo = s.slice(j + 1, f); i = f + 1;
    if (miolo[0] === '/') { const n = miolo.slice(1).trim(); if (topo === raiz || topo.cheio !== n) recusa('o XML está malformado'); pilha.pop(); continue; }
    const m = /^([A-Za-z_][\w.:-]*)([\s\S]*?)(\/?)$/.exec(miolo); if (!m) recusa('o XML está malformado');
    if (++nos > MAX_NOS || pilha.length > MAX_FUNDO) recusa('o XML é grande demais pra ser uma nota');
    const no = { nome: m[1].split(':').pop(), cheio: m[1], attr: {}, filhos: [], texto: '' };
    /* um atributo depois do outro, sem procurar mais adiante: o que não é atributo recusa na hora (o arquivo torto não trava o servidor) */
    const re = /\s+(?:([\w.:-]+)\s*=\s*("[^"]*"|'[^']*'))?/y;
    for (let p = 0; p < m[2].length; p = re.lastIndex) { re.lastIndex = p; const a = re.exec(m[2]); if (!a) recusa('o XML está malformado'); if (a[1]) no.attr[a[1]] = semEnt(a[2].slice(1, -1)); }
    topo.filhos.push(no); if (!m[3]) pilha.push(no);
  }
  if (pilha.length > 1) recusa('o XML está cortado');
  if (raiz.filhos.length !== 1) recusa(raiz.filhos.length ? 'o XML tem mais de um documento' : 'não é um arquivo XML');
  return raiz.filhos[0];
}
/* andar na árvore: f(no, 'a', 'b') → o nó ou null; v(no, …) → o texto ou null */
const f = (no, ...c) => c.reduce((x, n) => (x ? x.filhos.find((y) => y.nome === n) || null : null), no);
const todos = (no, n) => (no ? no.filhos.filter((y) => y.nome === n) : []);
const v = (no, ...c) => { const x = c.length ? f(no, ...c) : no, t = x ? x.texto.trim() : ''; return t === '' ? null : t; };
const achar = (no, nome) => { if (no.nome === nome) return no; for (const x of no.filhos) { const r = achar(x, nome); if (r) return r; } return null; };

/* ── os valores ── */
function decimal(t, oQue) { if (t === null) return null; if (!/^\d{1,15}(\.\d{1,10})?$/.test(t)) recusa(oQue + ' não é um número de nota fiscal'); return Number(t); }
/* centavos pela escrita, sem passar pela conta de ponto flutuante; a 3ª casa em diante arredonda */
function dinheiro(no, ...c) {
  const t = v(no, ...c); if (t === null) return null;
  decimal(t, c[c.length - 1]);
  const [a, b = ''] = t.split('.'), d = (b + '000').slice(0, 3);
  return Number(a) * 100 + Number(d.slice(0, 2)) + (Number(d[2]) >= 5 ? 1 : 0);
}
const quanto = (no, ...c) => decimal(v(no, ...c), c[c.length - 1]);
const inteiro = (no, ...c) => { const t = v(no, ...c); if (t === null) return null; if (!/^\d{1,15}$/.test(t)) recusa(c[c.length - 1] + ' não é um número inteiro'); return Number(t); };
/* a data como está escrita na nota (o dia e o fuso do emitente): é ela que diz o mês da competência */
function data(t, oQue) {
  const m = /^(20\d\d)-(\d\d)-(\d\d)(T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)?)?$/.exec(t || '');
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); if (!m || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) recusa('a nota não tem a data de ' + oQue);
  return { dia: t.slice(0, 10), hora: t };
}
/* a chave tem as LETRAS do CNPJ alfanumérico desde 01/07/2026 (NT 2026.004): cada posição vale o código ASCII − 48, que no número é ele mesmo */
const semPrefixo = (t) => String(t || '').replace(/\s/g, '').toUpperCase().replace(/^(NFE|CTE)/, '');
function chave44(t, modelos) {
  const c = semPrefixo(t); if (!/^\d{6}[0-9A-Z]{12}\d{26}$/.test(c)) recusa('a chave da nota não tem as 44 posições');
  let s = 0; for (let i = 42, p = 2; i >= 0; i--, p = p === 9 ? 2 : p + 1) s += (c.charCodeAt(i) - 48) * p;
  const r = s % 11, dv = r < 2 ? 0 : 11 - r; if (dv !== +c[43]) recusa('a chave da nota não fecha o dígito');
  if (modelos && !modelos.includes(c.slice(20, 22))) recusa('documento do modelo ' + c.slice(20, 22) + ' não é lido aqui');
  return c;
}
/* a chave de quem emite como pessoa física traz o CPF no lugar do CNPJ ("000" + CPF): pelas séries reservadas (910 a 919 no site da SEFAZ, 920 a 969 no
   programa dele) e, no aplicativo do governo, SEM série reservada (NT 2023.002) — por isso também pelo número: três zeros e um CPF que fecha os dígitos.
   O CNPJ que por acaso coincide vira resumo também: não faz mal, o resumo da mesma chave é sempre o mesmo */
const ehCpf = (t) => { const d = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +t[i] * (n + 1 - i); return (s * 10) % 11 % 10; }; return /^\d{11}$/.test(t) && d(9) === +t[9] && d(10) === +t[10]; };
const resumo = (c) => 'pf-' + crypto.createHash('sha256').update(c).digest('hex').slice(0, 40);
const semCpf = (c) => { const s = +c.slice(22, 25); return (s >= 910 && s <= 969) || (c.slice(6, 9) === '000' && ehCpf(c.slice(9, 20))) ? resumo(c) : c; };
const cnpjDe = (no) => { const t = v(no, 'CNPJ'); if (t === null) return null; const c = t.toUpperCase().replace(/[^0-9A-Z]/g, ''); if (!/^[0-9A-Z]{12}\d{2}$/.test(c)) recusa('CNPJ inválido na nota'); return c; };   /* (letras: o CNPJ alfanumérico) */
const pessoa = (no) => (!no ? null : f(no, 'CNPJ') && v(no, 'CNPJ') ? 'cnpj' : v(no, 'CPF') ? 'cpf' : f(no, 'idEstrangeiro') ? 'estrangeiro' : null);
const parte = (no, end) => (no ? { pessoa: pessoa(no), cnpj: cnpjDe(no), uf: v(no, end, 'UF') } : null);
const limpo = (o) => { const r = {}; for (const k of Object.keys(o)) if (o[k] !== null && o[k] !== undefined) r[k] = o[k]; return Object.keys(r).length ? r : null; };

/* ── o imposto de um item da NF-e ── */
function ibsCbs(no) {
  const g = no && f(no, 'gIBSCBS'); if (!no) return null;
  return limpo({ cst: v(no, 'CST'), classe: v(no, 'cClassTrib'), base: dinheiro(g, 'vBC'), cbs_pct: quanto(g, 'gCBS', 'pCBS'), cbs: dinheiro(g, 'gCBS', 'vCBS'), ibs: dinheiro(g, 'vIBS'),
    ibs_uf: dinheiro(g, 'gIBSUF', 'vIBSUF'), ibs_mun: dinheiro(g, 'gIBSMun', 'vIBSMun') });
}
const umDe = (no, ...nomes) => { for (const n of nomes) { const x = f(no, n); if (x) return x; } return null; };
function impostos(no) {
  const ic = f(no, 'ICMS') && f(no, 'ICMS').filhos[0] || null, uf = f(no, 'ICMSUFDest'), ip = f(no, 'IPI'), pis = f(no, 'PIS') && f(no, 'PIS').filhos[0] || null, cof = f(no, 'COFINS') && f(no, 'COFINS').filhos[0] || null, ii = f(no, 'II'), is = f(no, 'IS');
  const st = (nome, p, val, soma) => { const g = f(no, nome); return g && limpo({ base: dinheiro(g, 'vBC'), pct: quanto(g, p), valor: dinheiro(g, val), no_total: v(g, soma) === null ? null : v(g, soma) === '1' }); };
  const r = {
    icms: ic && limpo({ origem: v(ic, 'orig'), cst: v(ic, 'CST') || v(ic, 'CSOSN'), base: dinheiro(ic, 'vBC'), pct: quanto(ic, 'pICMS'), valor: dinheiro(ic, 'vICMS'), desonerado: dinheiro(ic, 'vICMSDeson'), fcp: dinheiro(ic, 'vFCP'),
      st_base: dinheiro(ic, 'vBCST'), st: dinheiro(ic, 'vICMSST'), st_fcp: dinheiro(ic, 'vFCPST'), st_retido: dinheiro(ic, 'vICMSSTRet'), credito_simples: dinheiro(ic, 'vCredICMSSN') }),
    difal: uf && limpo({ base: dinheiro(uf, 'vBCUFDest'), pct_destino: quanto(uf, 'pICMSUFDest'), pct_inter: quanto(uf, 'pICMSInter'), valor: dinheiro(uf, 'vICMSUFDest'), origem: dinheiro(uf, 'vICMSUFRemet'), fcp: dinheiro(uf, 'vFCPUFDest') }),
    ipi: ip && ((g) => g && limpo({ cst: v(g, 'CST'), base: dinheiro(g, 'vBC'), pct: quanto(g, 'pIPI'), valor: dinheiro(g, 'vIPI') }))(umDe(ip, 'IPITrib', 'IPINT')),
    pis: pis && limpo({ cst: v(pis, 'CST'), base: dinheiro(pis, 'vBC'), pct: quanto(pis, 'pPIS'), valor: dinheiro(pis, 'vPIS') }),
    cofins: cof && limpo({ cst: v(cof, 'CST'), base: dinheiro(cof, 'vBC'), pct: quanto(cof, 'pCOFINS'), valor: dinheiro(cof, 'vCOFINS') }),
    /* a substituição tributária do PIS e da Cofins é outra coisa que o PIS e a Cofins da venda; `no_total`: se entra no total da nota */
    pis_st: st('PISST', 'pPIS', 'vPIS', 'indSomaPISST'), cofins_st: st('COFINSST', 'pCOFINS', 'vCOFINS', 'indSomaCOFINSST'),
    ii: ii && limpo({ base: dinheiro(ii, 'vBC'), despesas: dinheiro(ii, 'vDespAdu'), valor: dinheiro(ii, 'vII') }),
    ibscbs: ibsCbs(f(no, 'IBSCBS')), seletivo: is && limpo({ cst: v(is, 'CSTIS'), base: dinheiro(is, 'vBCIS'), valor: dinheiro(is, 'vIS') }) };
  return limpo(r) || {};
}
/* o valor de imposto que está na nota e esta peça NÃO lê é dito pelo nome da etiqueta (`nao_lidos`), em vez de sumir calado. As bases, o total aproximado
   dos tributos (informativo) e o zero não contam */
const LIDAS = new Set(('vICMS vICMSDeson vFCP vICMSST vFCPST vICMSSTRet vCredICMSSN vICMSUFDest vICMSUFRemet vFCPUFDest vIPI vPIS vCOFINS vDespAdu vII vCBS vIBS vIBSUF vIBSMun vIS vIPIDevol vTotTrib ' +
  'vICMSOutraUF vICMSUFFim vICMSUFIni vFCPUFFim vUnid').split(' '));
function naoLidos(nos) {
  const r = new Set(), anda = (x) => { if (!x.filhos.length) { if (/^v[A-Z]/.test(x.nome) && !/^vBC/.test(x.nome) && !LIDAS.has(x.nome) && !/^[0.\s]*$/.test(x.texto)) r.add(x.nome); } else x.filhos.forEach(anda); };
  nos.filter(Boolean).forEach(anda); return Array.from(r).sort();
}
const FIN = { 1: 'normal', 2: 'complementar', 3: 'ajuste', 4: 'devolucao', 5: 'credito', 6: 'debito' };
/* o que se soma dos itens e se confere com o total da nota: [nome, do item, do total] */
const SOMAS = [['produtos', (i) => (i.fora_do_total ? 0 : i.valor), 1], ['frete', (i) => i.frete, 1], ['seguro', (i) => i.seguro, 1], ['desconto', (i) => i.desconto, 1], ['outras', (i) => i.outras, 1],   /* (1: do item, não do imposto) */
  ['icms', (i) => i.icms && i.icms.valor], ['fcp', (i) => i.icms && i.icms.fcp], ['st', (i) => i.icms && i.icms.st], ['st_fcp', (i) => i.icms && i.icms.st_fcp], ['difal', (i) => i.difal && i.difal.valor], ['difal_origem', (i) => i.difal && i.difal.origem],
  ['difal_fcp', (i) => i.difal && i.difal.fcp], ['ipi', (i) => i.ipi && i.ipi.valor], ['ipi_devolvido', (i) => i.ipi_devolvido], ['pis', (i) => i.pis && i.pis.valor], ['cofins', (i) => i.cofins && i.cofins.valor], ['ii', (i) => i.ii && i.ii.valor],
  ['cbs', (i) => i.ibscbs && i.ibscbs.cbs], ['ibs', (i) => i.ibscbs && i.ibscbs.ibs], ['seletivo', (i) => i.seletivo && i.seletivo.valor]];

function protocolo(doc, no, tagProt, tagChave, chave) {
  const p = achar(doc, tagProt), i = p && f(p, 'infProt'); if (!i) return 'sem_protocolo';
  if (v(i, 'tpAmb') !== null && v(i, 'tpAmb') !== '1') recusa('o protocolo é do ambiente de teste (homologação), sem valor');
  if (semPrefixo(v(i, tagChave)) !== chave) recusa('o protocolo é de outra nota');
  const s = v(i, 'cStat'); return s === '100' || s === '150' ? 'autorizada' : 'recusada';
}
function nfe(doc) {
  const no = achar(doc, 'infNFe'), ide = f(no, 'ide'), emit = f(no, 'emit'), dest = f(no, 'dest'), chave = chave44(no.attr.Id, ['55', '65']);
  if (!ide || !emit) recusa('a nota está incompleta');
  const amb = v(ide, 'tpAmb'); if (amb !== '1') recusa(amb === '2' ? 'é uma nota de teste (homologação), sem valor' : 'a nota não diz o ambiente');
  const tp = v(ide, 'tpNF'), fin = FIN[v(ide, 'finNFe')], em = data(v(ide, 'dhEmi') || v(ide, 'dEmi'), 'emissão');
  if (tp !== '0' && tp !== '1') recusa('a nota não diz se é de entrada ou de saída'); if (!fin) recusa('a nota tem uma finalidade que eu não conheço');
  const itens = todos(no, 'det').map((d) => {
    const p = f(d, 'prod'), n = +d.attr.nItem; if (!p || !(n > 0)) recusa('a nota tem um item incompleto');
    const ean = v(p, 'cEAN'), dis = todos(p, 'DI').map((x) => limpo({ numero: v(x, 'nDI'), dia: v(x, 'dDI') && data(v(x, 'dDI'), 'registro da importação').dia, afrmm: dinheiro(x, 'vAFRMM'), adicoes: todos(x, 'adi').map((a) => v(a, 'nAdicao')).filter(Boolean) }));
    const valor = dinheiro(p, 'vProd'), qtd = quanto(p, 'qCom'); if (valor === null || qtd === null || !v(p, 'cProd') || !v(p, 'CFOP')) recusa('o item ' + n + ' da nota está incompleto');
    return Object.assign(limpo({ n, sku: v(p, 'cProd'), ean: ean && /^\d{8,14}$/.test(ean) ? ean : null, nome: v(p, 'xProd'), ncm: v(p, 'NCM'), cest: v(p, 'CEST'), ex: v(p, 'EXTIPI'), cfop: v(p, 'CFOP'), un: v(p, 'uCom'), qtd, unitario: quanto(p, 'vUnCom'), valor,
      frete: dinheiro(p, 'vFrete'), seguro: dinheiro(p, 'vSeg'), desconto: dinheiro(p, 'vDesc'), outras: dinheiro(p, 'vOutro'), fora_do_total: v(p, 'indTot') === '0' || null, pedido: v(p, 'xPed'), di: dis.length ? dis : null }), { imposto: Object.assign(impostos(f(d, 'imposto')), limpo({ ipi_devolvido: dinheiro(d, 'impostoDevol', 'IPI', 'vIPIDevol') })) });   /* (na devolução, o IPI que volta fica FORA do <imposto>) */
  });
  if (!itens.length) recusa('a nota não tem itens');
  if (new Set(itens.map((x) => x.n)).size !== itens.length) recusa('a nota repete o número de um item');
  const t = f(no, 'total', 'ICMSTot'), r = f(no, 'total', 'IBSCBSTot'), it = f(no, 'total', 'ISTot'), por = f(no, 'total'); if (!t || dinheiro(t, 'vNF') === null) recusa('a nota não tem os totais');
  const tot = (...c) => dinheiro(t, ...c), totais = limpo({ nota: tot('vNF'), produtos: tot('vProd'), frete: tot('vFrete'), seguro: tot('vSeg'), desconto: tot('vDesc'), outras: tot('vOutro'), icms_base: tot('vBC'), icms: tot('vICMS'), fcp: tot('vFCP'), st: tot('vST'), st_fcp: tot('vFCPST'),
    difal: tot('vICMSUFDest'), difal_origem: tot('vICMSUFRemet'), difal_fcp: tot('vFCPUFDest'), ipi: tot('vIPI'), ipi_devolvido: tot('vIPIDevol'), pis: tot('vPIS'), cofins: tot('vCOFINS'), ii: tot('vII'), cbs: dinheiro(r, 'gCBS', 'vCBS'), ibs: dinheiro(r, 'gIBS', 'vIBS'), seletivo: dinheiro(it, 'vIS'), nota_com_ibs_cbs: dinheiro(por, 'vNFTot') });
  const diferencas = [];
  for (const [nome, de, doItem] of SOMAS) { const s = itens.reduce((a, i) => a + (de(doItem ? i : i.imposto) || 0), 0), n = totais[nome] === undefined ? 0 : totais[nome]; if (Math.abs(s - n) > 1) diferencas.push({ o_que: nome, itens: s, nota: n }); }
  const refs = todos(ide, 'NFref').map((x) => v(x, 'refNFe')).filter(Boolean).map((c) => semCpf(chave44(c)));
  return { ok: true, tipo: 'nfe', chave: semCpf(chave), modelo: chave.slice(20, 22), numero: inteiro(ide, 'nNF'), serie: inteiro(ide, 'serie'), sentido: tp === '1' ? 'saida' : 'entrada', finalidade: fin, natureza: v(ide, 'natOp'), dia: em.dia, emissao: em.hora,
    situacao: protocolo(doc, no, 'protNFe', 'chNFe', chave), emitente: Object.assign(parte(emit, 'enderEmit'), { regime: v(emit, 'CRT') }), destinatario: dest ? Object.assign(parte(dest, 'enderDest'), { contribuinte: v(dest, 'indIEDest') }) : null,
    /* 02/01/2027 — o pedido da venda: o Bling escreve "Numero do Pedido: . 123456" nas informações da nota (o número que o dashboard usa). Só o número é guardado, nunca o texto.
       null = lido, e a nota não diz; a nota guardada ANTES disto não tem o campo, e a dre-notas sabe que falta ler (Codex, PR #2848) */
    pedido_bling: (/N[uú]mero do Pedido:[\s.]*(\d{1,15})(?!\d)/i.exec(v(no, 'infAdic', 'infCpl') || '') || [])[1] || null,
    consumidor_final: v(ide, 'indFinal') === '1', emissor: v(ide, 'verProc'), referidas: refs, itens, totais, diferencas, nao_lidos: naoLidos(todos(no, 'det').flatMap((d) => [f(d, 'imposto'), f(d, 'impostoDevol')])) };
}
function cte(doc) {
  const no = achar(doc, 'infCte'), ide = f(no, 'ide'), chave = chave44(no.attr.Id, ['57']); if (!ide) recusa('o CT-e está incompleto');
  if (v(ide, 'tpAmb') !== '1') recusa(v(ide, 'tpAmb') === '2' ? 'é um CT-e de teste (homologação), sem valor' : 'o CT-e não diz o ambiente');
  const em = data(v(ide, 'dhEmi'), 'emissão'), q = v(ide, 'toma3', 'toma') || v(ide, 'toma4', 'toma'), quem = { 0: 'rem', 1: 'exped', 2: 'receb', 3: 'dest' }[q];
  const no4 = f(ide, 'toma4'), tom = q === '4' ? no4 : quem ? f(no, quem) : null; if (!tom) recusa('o CT-e não diz quem é o tomador do frete');
  const valor = dinheiro(no, 'vPrest', 'vTPrest'); if (valor === null) recusa('o CT-e não tem o valor do frete');
  const imp = f(no, 'imp'), ic = f(imp, 'ICMS') && f(imp, 'ICMS').filhos[0] || null, uf = f(imp, 'ICMSUFFim');
  return { ok: true, tipo: 'cte', chave: semCpf(chave), numero: inteiro(ide, 'nCT'), serie: inteiro(ide, 'serie'), especie: { 0: 'normal', 1: 'complementar', 3: 'substituicao' }[v(ide, 'tpCTe')] || 'outra', dia: em.dia, emissao: em.hora, cfop: v(ide, 'CFOP'), de: v(ide, 'UFIni'), para: v(ide, 'UFFim'),
    situacao: protocolo(doc, no, 'protCTe', 'chCTe', chave), emitente: parte(f(no, 'emit'), 'enderEmit'), tomador: { papel: { 0: 'remetente', 1: 'expedidor', 2: 'recebedor', 3: 'destinatario', 4: 'outro' }[q], pessoa: pessoa(tom), cnpj: cnpjDe(tom) }, valor,
    imposto: limpo({ icms: ic && ((s) => limpo({ cst: v(ic, 'CST'), base: dinheiro(ic, 'vBC' + s), pct: quanto(ic, 'pICMS' + s), valor: dinheiro(ic, 'vICMS' + s), st_retido: dinheiro(ic, 'vICMSSTRet') }))(ic.nome === 'ICMSOutraUF' ? 'OutraUF' : ''),
      difal: uf && limpo({ valor: dinheiro(uf, 'vICMSUFFim'), origem: dinheiro(uf, 'vICMSUFIni'), fcp: dinheiro(uf, 'vFCPUFFim') }), ibscbs: ibsCbs(f(imp, 'IBSCBS')) }) || {},
    notas: todos(f(no, 'infCTeNorm', 'infDoc'), 'infNFe').map((x) => semCpf(chave44(v(x, 'chave')))), nao_lidos: naoLidos([imp]) };
}
function nfse(doc) {
  const no = achar(doc, 'infNFSe'), dps = f(no, 'DPS', 'infDPS'), id = String(no.attr.Id || '').replace(/^NFS/, ''); if (!/^\d{9}[0-9A-Z]{12}\d{29}$/.test(id) || !dps) recusa('a nota de serviço está incompleta');
  if (v(dps, 'tpAmb') !== '1') recusa(v(dps, 'tpAmb') === '2' ? 'é uma nota de teste (homologação), sem valor' : 'a nota de serviço não diz o ambiente');
  const valor = dinheiro(dps, 'valores', 'vServPrest', 'vServ'); if (valor === null) recusa('a nota de serviço não tem o valor');
  const em = data(v(dps, 'dhEmi'), 'emissão'), val = f(no, 'valores'), rt = f(no, 'IBSCBS'), tr = f(rt, 'totCIBS');
  /* gerada (100), em substituição (101), por decisão administrativa ou judicial (102), avulsa (103) e de MEI (107): todas valem.
     A chave nacional traz a inscrição do emitente (tipo 1 = CPF): a de pessoa física vira resumo */
  return { ok: true, tipo: 'nfse', chave: id[8] === '1' ? resumo(id) : id, numero: inteiro(no, 'nNFSe'), dia: em.dia, emissao: em.hora, competencia: data(v(dps, 'dCompet'), 'competência').dia.slice(0, 7), situacao: ['100', '101', '102', '103', '107'].includes(v(no, 'cStat')) ? 'autorizada' : 'outra',
    emitente: parte(f(no, 'emit'), 'enderNac'), tomador: limpo({ pessoa: pessoa(f(dps, 'toma')), cnpj: f(dps, 'toma') && cnpjDe(f(dps, 'toma')) }), servico: v(dps, 'serv', 'cServ', 'cTribNac'), valor, liquido: dinheiro(val, 'vLiq'),
    imposto: limpo({ iss: val && limpo({ base: dinheiro(val, 'vBC'), pct: quanto(val, 'pAliqAplic'), valor: dinheiro(val, 'vISSQN') }), ibscbs: tr && limpo({ cbs: dinheiro(tr, 'gCBS', 'vCBS'), ibs: dinheiro(tr, 'gIBS', 'vIBSTot') }) }) || {}, nao_lidos: naoLidos([f(dps, 'valores', 'trib')]) };
}
function evento(doc) {
  const no = f(achar(doc, 'evento') || achar(doc, 'eventoCTe'), 'infEvento'), ret = achar(doc, 'retEvento') || achar(doc, 'retEventoCTe'); if (!no) recusa('o evento está incompleto');
  const c = v(no, 'chNFe') || v(no, 'chCTe'), cod = v(no, 'tpEvento'), seq = inteiro(no, 'nSeqEvento');
  if (!c || !cod) recusa('o evento não diz de que nota é'); if (v(no, 'tpAmb') !== '1') recusa('é um evento de teste (homologação), sem valor');
  /* a resposta tem que ser DESTE pedido: a mesma nota, o mesmo evento, a mesma vez, em produção (a carta de correção aceita não cancela nada) */
  const r = ret && f(ret, 'infEvento'), rs = r && inteiro(r, 'nSeqEvento');
  const outra = r && ((v(r, 'chNFe') || v(r, 'chCTe') || c) !== c || (v(r, 'tpEvento') || cod) !== cod || (rs !== null && rs !== seq) || (v(r, 'tpAmb') || '1') !== '1');
  if (outra) recusa('a resposta é de outro evento');
  /* 135 e 155 (fora do prazo) valem; o 136 foi registrado SEM se ligar à nota: não prova que ela caiu */
  const dela = !!r && !!(v(r, 'chNFe') || v(r, 'chCTe')) && !!v(r, 'tpEvento');   /* (sem dizer de que nota e de que evento é, não prova) */
  return { ok: true, tipo: 'evento', de: v(no, 'chCTe') ? 'cte' : 'nfe', chave: semCpf(chave44(c)), codigo: cod, evento: cod === '110111' || cod === '110112' ? 'cancelamento' : 'outro', seq, dia: data(v(no, 'dhEvento'), 'registro do evento').dia, vale: dela && ['135', '155'].includes(v(r, 'cStat')) };
}

function ler(entrada) {
  try {
    const doc = arvore(texto(entrada));
    /* o evento primeiro: ele também fala da nota; o cancelamento da nota de serviço nacional ainda não é lido */
    if (achar(doc, 'infPedReg')) recusa('evento de nota de serviço ainda não é lido aqui');
    if (achar(doc, 'infEvento')) return evento(doc);
    if (achar(doc, 'infNFe') && achar(doc, 'infNFe').attr.Id) return nfe(doc);
    if (achar(doc, 'infCte')) return cte(doc);
    if (achar(doc, 'infNFSe')) return nfse(doc);
    if (achar(doc, 'InfNfse') || achar(doc, 'ChaveNFe')) recusa('nota de serviço no modelo da prefeitura: ainda não sei ler este modelo');
    return recusa('não reconheci este XML: leio NF-e, CT-e, nota de serviço nacional e cancelamento');
  } catch (e) { if (e instanceof Recusa) return { ok: false, erro: e.message }; throw e; }
}
module.exports = { ler, MAX_BYTES, semCpf };   /* semCpf: a chave como ela é GUARDADA (a do produtor pessoa física vira um resumo: o CPF dele não fica em lugar nenhum) */
