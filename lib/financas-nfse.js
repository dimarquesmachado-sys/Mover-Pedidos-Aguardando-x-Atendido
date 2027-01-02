'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/financas-nfse.js — A NOTA DE SERVIÇO (NFS-e) DIZ SOZINHA DE QUEM É, O QUE É E DE QUE MÊS (01/01/2027)

   O dono subiu os documentos de novembro/2026 da Girassol e 30 arquivos ficaram "não sei de quem é, o que é nem de que mês é", cada um com um ✏️ Dizer: eram as
   notas de serviço que a empresa TOMOU (afiliados, plataformas, o marketplace), em XML e em PDF, com nome que não diz nada ("12345.xml", a chave de 50 números).
   O XML diz tudo; o PDF (DANFSe) diz que é nota de serviço e a competência.

   · O XML: os quatro jeitos que vieram naquele mês — o nacional (`<NFSe><infNFSe>`, sped.fazenda.gov.br/nfse), o da prefeitura em `<NotaFiscalRelatorioDTO>`, e os dois
     do padrão ABRASF (`<Nfse>` com `<PrestadorServico>`). Outro XML (NF-e de produto, CT-e, qualquer coisa) → null, e segue o caminho de sempre.
   · QUEM EMITIU é o prestador; o MÊS é a competência (sem ela, a emissão); o TOMADOR serve pra saber de que empresa é o arquivo (lib/financas-arquivo › deOutra).
   · DE QUEM É: marketplace só pelo CNPJ de quem emitiu ou pelo NOME de quem emitiu — nunca pelo texto do serviço ("comissão de afiliado da Shopee" é nota do
     afiliado, e contá-la como a nota da Shopee daria baixa no documento que falta). O resto é 'fornecedor'.
   · NÃO SEI NÃO VIRA DADO: sem o mês lido, mes: null (quem chama usa o nome do arquivo); sem valor lido, valor: null e o nome sai sem valor. Sem prestador → null.
   · O PDF: só o que o papel diz com certeza — que é nota de serviço, e a competência. Quem emitiu não se tira do texto (cada prefeitura põe num lugar).
   Nada daqui vai pro log. Os exemplos dos testes são inventados.

     doXml(buffer | texto) → null | { emitente, cnpj: 14 ou 11 números | null, numero | null, mes: 'AAAA-MM' | null, valor: centavos | null, tomador: raiz (8) | null, cancelada }
     doPdf(texto)          → null | { mes: 'AAAA-MM' | null, raizes: [raiz de cada CNPJ do papel, na ordem], emitiu: a raiz de quem emitiu (o 1º documento do papel, se é CNPJ) | null }
     origemDe({ emitente, cnpj }) → 'mercado-livre' | 'mercado-pago' | 'magalu' | 'shopee' | 'tiktok' | 'amazon' | 'madeira-madeira' | 'fornecedor'
     origemDoPdf(raizes)          → 'mercado-livre' | 'mercado-pago' | 'fornecedor'   (só pelo CNPJ)
     nomeDe(nota)          → 'Nota de serviço - <quem emitiu> - nº N - MM-AAAA - R$ x'   (sem a extensão)
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const liso = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const soNumeros = (t) => String(t || '').replace(/\D/g, '');
const ehMes = (m) => /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/* o texto de uma etiqueta, como se lê: as cinco entidades com nome e as de número (&#80; e &#x50;), numa passada só; a de número impossível ou de controle fica como veio (Codex #2713) */
const solto = (b) => b.replace(/&(?:(amp|lt|gt|quot|apos)|#(\d{1,7})|#x([0-9a-f]{1,6}));/gi, (s, nome, dec, hex) => { if (nome) return ENT[nome.toLowerCase()] || s; const c = dec ? Number(dec) : parseInt(hex, 16); return c >= 32 && c <= 0x10ffff && !(c >= 0xd800 && c <= 0xdfff) ? String.fromCodePoint(c) : s; }).replace(/\s+/g, ' ').trim();
/* o que está escrito dentro da 1ª etiqueta com este nome (com ou sem prefixo), ou null; `bloco` devolve o miolo ainda com as etiquetas de dentro */
const bloco = (x, nome) => { const m = new RegExp('<(?:[A-Za-z0-9_]+:)?' + nome + '(?:\\s[^>]*)?(?<!/)>([\\s\\S]*?)</(?:[A-Za-z0-9_]+:)?' + nome + '>').exec(x || ''); return m ? m[1] : null; };   /* (a etiqueta vazia, "<Numero />", não abre bloco) */
/* os filhos DIRETOS de um bloco, na ordem: [nome sem prefixo, miolo]. É por eles que se acha o número da NOTA, e não o do endereço de quem emitiu ou de quem tomou,
   venham as etiquetas com prefixo ou sem (Codex #2713). O que não fecha direito para a leitura ali: o que já se leu vale, e o resto não se inventa */
function diretos(x) {
  const l = [], abre = /<((?:[A-Za-z0-9_]+:)?([A-Za-z0-9_]+))(\s[^>]*)?>/g; let m;
  while ((m = abre.exec(x || ''))) {
    if (/\/$/.test(m[3] || '')) continue;                                                   /* vazia: sem miolo */
    const igual = new RegExp('<(/?)' + m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:\\s[^>]*)?>', 'g'); igual.lastIndex = abre.lastIndex; let fundo = 1, f;
    while (fundo && (f = igual.exec(x))) { if (/\/>$/.test(f[0])) continue; fundo += f[1] ? -1 : 1; }
    if (fundo) break;
    l.push([m[2], x.slice(abre.lastIndex, f.index)]); abre.lastIndex = igual.lastIndex;
  }
  return l;
}
const direto = (l, nome) => { const a = l.find(([n]) => n === nome); if (!a || a[1].includes('<')) return null; return solto(a[1]) || null; };
const blocoDireto = (l, nome) => { const a = l.find(([n]) => n === nome); return a ? a[1] : null; };
const valorDe = (x, nome) => { const b = bloco(x, nome); if (b === null || b.includes('<')) return null; return solto(b) || null; };
const primeiro = (x, nomes) => { for (const n of nomes) { const v = valorDe(x, n); if (v !== null) return v; } return null; };
/* a data ou a competência, do jeito que cada um escreve: 2026-11-06…, 06/11/2026 ou 11/2026 */
function mesDe(t) {
  const s = String(t || '').trim(), m = /^(20\d\d)-(\d\d)(?:-\d\d)?(?![\d])/.exec(s) || null, b = /^(?:[0-3]\d\/)?(\d\d)\/(20\d\d)(?!\d)/.exec(s) || null;
  const mes = m ? m[1] + '-' + m[2] : b ? b[2] + '-' + b[1] : ''; return ehMes(mes) ? mes : null;
}
/* "22.44", "2,66", "1.234,56" → centavos; o que não é só um número → null */
function centavos(t) {
  const s = String(t === null || t === undefined ? '' : t).trim(), n = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(n)) return null;
  const [i, d] = n.split('.'); return Number(i) * 100 + Number(((d || '') + '00').slice(0, 2));
}
/* o CNPJ do jeito de lib/dre-notas › raizDe (o mesmo que diz a raiz de cada empresa da casa): 12 letras ou números e 2 números — o alfanumérico também (Codex #2713) */
const cnpjDe = (t) => { const c = String(t || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); return /^[0-9A-Z]{12}\d{2}$/.test(c) ? c : null; };
const doc = (t) => cnpjDe(t) || (/^\d{11}$/.test(soNumeros(t)) && !/[A-Za-z]/.test(String(t)) ? soNumeros(t) : null);
const raizDe = (t) => { const c = cnpjDe(t); return c ? c.slice(0, 8) : null; };
const textoDe = (b) => (Buffer.isBuffer(b) ? (/^[^>]{0,120}encoding=["']iso-8859-1["']/i.test(b.slice(0, 200).toString('latin1')) ? b.toString('latin1') : b.toString('utf8')) : String(b || '')).replace(/^\uFEFF/, '');

function doXml(entrada) {
  const cru = textoDe(entrada); if (!cru || cru.length > 3000000) return null;
  /* o texto guardado em CDATA é texto: vira o mesmo texto com as entidades, e o resto da leitura não muda (Codex #2713) */
  const x = cru.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (s, t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
  let emit, toma, numero, quando, valor, cancelada = false;
  const inf = bloco(x, 'infNFSe'), dto = bloco(x, 'NotaFiscalRelatorioDTO'), prestador = bloco(x, 'PrestadorServico');
  if (inf !== null && /<(?:[A-Za-z0-9_]+:)?NFSe[\s>]/.test(x)) {                                   /* o nacional */
    const e = bloco(inf, 'emit'), t = bloco(inf, 'toma');
    emit = e && { nome: valorDe(e, 'xNome'), doc: primeiro(e, ['CNPJ', 'CPF']) }; toma = t && primeiro(t, ['CNPJ', 'CPF']);
    numero = valorDe(inf, 'nNFSe'); quando = primeiro(inf, ['dCompet', 'dhEmi']); valor = primeiro(bloco(inf, 'valores') || '', ['vLiq']) || valorDe(inf, 'vServ');
  } else if (dto !== null) {                                                                        /* o da prefeitura, em "NotaFiscalRelatorioDTO" */
    const f = diretos(dto), e = blocoDireto(f, 'Prestador'), t = blocoDireto(f, 'Tomador');
    emit = e && { nome: valorDe(e, 'Nome'), doc: primeiro(e, ['CNPJ', 'CPF']) }; toma = t && primeiro(t, ['CNPJ', 'CPF']);
    numero = direto(f, 'Numero'); quando = direto(f, 'DataEmissao'); valor = direto(f, 'Valor'); cancelada = direto(f, 'DataCancelamento') !== null;
  } else if (prestador !== null && /<(?:[A-Za-z0-9_]+:)?Nfse[\s>]/.test(x)) {                       /* o ABRASF, nos dois jeitos */
    const t = bloco(x, 'TomadorServico') || bloco(x, 'Tomador'), idt = t && (bloco(t, 'IdentificacaoTomador') || t), inn = bloco(x, 'InfNfse') || bloco(x, 'Nfse') || '';
    emit = { nome: primeiro(prestador, ['RazaoSocial', 'NomeFantasia']), doc: primeiro(prestador, ['Cnpj', 'CnpjCpf', 'Cpf']) }; toma = idt && primeiro(idt, ['Cnpj', 'CnpjCpf', 'Cpf']);
    numero = valorDe(x, 'NumeroNfse') || valorDe(inn, 'Numero'); quando = primeiro(x, ['Competencia', 'DataEmissao']); valor = valorDe(x, 'ValorServicos');
  } else return null;
  /* (a prefeitura que manda a razão social vazia: quem emitiu fica dito pelo CNPJ) */
  const cnpj = emit ? doc(emit.doc) : null, emitente = emit && emit.nome ? emit.nome.slice(0, 80) : cnpj && cnpj.length === 14 ? 'CNPJ ' + cnpj : null; if (!emitente) return null;
  return { emitente, cnpj, numero: /^\d{1,15}$/.test(numero || '') ? numero : null, mes: mesDe(quando), valor: centavos(valor), tomador: raizDe(toma), cancelada };
}

/* (01/01/2027, a nota do monitoramento do galpão — o dono: "se ver, é de janeiro 2026 na NF … o q precisa ver é pq foi pra 2027") o papel ESCANEADO é lido pela imagem, e a leitura
   troca número: um "2026" lido "2027" mandou a nota pro ano errado. Ali UMA data sozinha não vale: o mês é o que MAIS aparece nas datas do papel (a emissão, o "emitido em",
   o "ref. janeiro/2026"), com DUAS ou mais e sem empate. Sem isso, sem mês — a pessoa diz no ✏️. O vencimento do imposto, que é do mês seguinte, aparece uma vez e perde. */
const MESES_POR_NOME = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function datasDaImagem(t) {
  const q = new Map(), soma = (k) => { if (ehMes(k)) q.set(k, (q.get(k) || 0) + 1); };
  /* cada jeito de escrever a data. O que vem antes e depois de cada um é conferido: o "01/2026" de dentro de "21/01/2026" não conta duas vezes, nem o número de um protocolo
     ("301/2026"). Só o separador SEGUIDO de número continua um número: o ponto final da frase não estraga a data ("emissão 21/01/2026." — Codex, PR #2823).
     A competência escrita "01/2026" ou "2026-01" também é data do papel, e o mês por extenso vale inteiro ou nas três letras ("ref. jan/2026") */
  const A = '(?<!\\d)(?<!\\d[\\/.-])', Z = '(?!\\d)(?![\\/.-]\\d)', tira = (re, mes) => { for (const m of t.matchAll(new RegExp(A + re + Z, 'g'))) soma(mes(m)); };
  tira('[0-3]\\d([\\/.-])([01]\\d)\\1(20\\d\\d)', (m) => m[3] + '-' + m[2]);
  tira('(20\\d\\d)-([01]\\d)-[0-3]\\d', (m) => m[1] + '-' + m[2]);
  tira('([01]\\d)\\/(20\\d\\d)', (m) => m[2] + '-' + m[1]);
  tira('(20\\d\\d)-([01]\\d)', (m) => m[1] + '-' + m[2]);
  for (const m of t.matchAll(new RegExp('(?<![a-z])(' + MESES_POR_NOME.map((n) => n + '|' + n.slice(0, 3)).join('|') + ')(?: de | ?\\/ ?| )(20\\d\\d)' + Z, 'g'))) soma(m[2] + '-' + String(MESES_POR_NOME.findIndex((n) => n.startsWith(m[1])) + 1).padStart(2, '0'));
  return [...q].sort((a, b) => b[1] - a[1]);
}
function mesDaImagem(l) { return l.length && l[0][1] >= 2 && (l.length === 1 || l[0][1] > l[1][1]) ? l[0][0] : null; }
/* o papel é nota de serviço? Só com a marca do documento (o DANFSe) ou com "nota fiscal de serviço" E o prestador ou o tomador de serviços escritos */
/* `lida`: o texto veio da leitura da IMAGEM (papel escaneado), e não de dentro do PDF. Aí vem também `vistos`: os meses das datas que se leram no papel (quem guarda usa pra não
   pôr no lugar do mês não confirmado um que o papel desmente — Codex, PR #2823) */
function doPdf(texto, lida) {
  const t = liso(texto).replace(/\s+/g, ' '); if (!t) return null;
  const danfse = /danfse|documento auxiliar da nfs-?e/.test(t), prefeitura = /nota fiscal (eletronica )?de servicos?/.test(t) && /(prestador|tomador) d[eo]s? servicos?/.test(t);
  if (!danfse && !prefeitura) return null;
  const c = /competencia(?: da nfs-?e)?:? ?((?:[0-3]\d\/)?[01]\d\/20\d\d|20\d\d-[01]\d(?:-[0-3]\d)?)/.exec(t), e = /emissao(?: da nfs-?e)?:? ?([0-3]\d\/[01]\d\/20\d\d|20\d\d-[01]\d-[0-3]\d)/.exec(t);
  /* os CNPJs do papel, na ordem em que aparecem (o 1º é o de quem emitiu, em todo DANFSe que se viu): com a pontuação, ou os 14 seguidos depois de "CNPJ"; o alfanumérico também */
  const achados = [...t.matchAll(/(?<![0-9a-z])([0-9a-z]{2})\.([0-9a-z]{3})\.([0-9a-z]{3})\/[0-9a-z]{4}-\d{2}(?!\d)|cnpj[^0-9a-z]{0,12}([0-9a-z]{8})[0-9a-z]{4}\d{2}(?![0-9a-z])|(?<![0-9a-z.\/-])(\d{3}\.\d{3}\.\d{3}-\d{2})(?![\d\/])/g)];
  const raizes = [...new Set(achados.filter((m) => !m[5]).map((m) => (m[4] || m[1] + m[2] + m[3]).toUpperCase()))];
  /* quem emitiu: o 1º documento do papel — se é um CPF (o prestador pessoa física), não é CNPJ nenhum dos que vêm depois (Codex #2713) */
  const datas = lida ? datasDaImagem(t) : null;
  return Object.assign({ mes: lida ? mesDaImagem(datas) : mesDe(c ? c[1] : e ? e[1] : ''), raizes, emitiu: achados.length && !achados[0][5] ? raizes[0] : null }, lida ? { vistos: datas.map((x) => x[0]).sort() } : {});
}

/* o CNPJ de quem emite vale mais que o nome: o do Mercado Livre (Ebazar) e o do Mercado Pago, lidos no rodapé do site e no extrato deles. Os outros, pelo nome de quem emitiu */
const POR_RAIZ = Object.freeze({ '03007331': 'mercado-livre', '10573521': 'mercado-pago' });
const POR_NOME = [['mercado-pago', /mercado ?pago/], ['mercado-livre', /mercado ?livre|mercadolivre|\bebazar\b/], ['magalu', /\bmagalu\b|magazine luiza/], ['shopee', /\bshopee\b|\bshps\b/], ['tiktok', /tik ?tok|bytedance/], ['amazon', /\bamazon\b/], ['madeira-madeira', /madeira ?madeira/]];
function origemDe(n) {
  const r = raizDe(n && n.cnpj); if (r && POR_RAIZ[r]) return POR_RAIZ[r];
  const nome = liso(n && n.emitente).replace(/[^a-z0-9]+/g, ' '); return (POR_NOME.find(([, re]) => re.test(nome)) || ['fornecedor'])[0];
}
/* no PDF não se sabe qual dos CNPJs é o de quem emitiu: só vale quando há UM marketplace conhecido no papel (o outro CNPJ é o da loja); com dois, não se sabe, e fica 'fornecedor' */
function origemDoPdf(raizes) { const l = [...new Set((raizes || []).map((r) => POR_RAIZ[r]).filter(Boolean))]; return l.length === 1 ? l[0] : 'fornecedor'; }

const reais = (c) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/* o nome cabe em 80 letras (lib/dre-anexos › nomeLimpo corta ali): quem encolhe é o nome de quem emitiu, nunca o número, o mês ou o valor */
const MAX_NOME = 80;
function nomeDe(n) {
  const resto = [n.numero ? 'nº ' + n.numero : null, n.mes ? n.mes.slice(5) + '-' + n.mes.slice(0, 4) : null, n.valor !== null ? reais(n.valor) : null, n.cancelada ? 'cancelada' : null].filter(Boolean);
  const cabe = Math.max(8, MAX_NOME - 'Nota de serviço - '.length - resto.reduce((s, x) => s + x.length + 3, 0));
  return ['Nota de serviço', Array.from(n.emitente.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, cabe).join('').trim()].concat(resto).join(' - ');
}
module.exports = { doXml, doPdf, origemDe, origemDoPdf, nomeDe, mesDe, centavos };
