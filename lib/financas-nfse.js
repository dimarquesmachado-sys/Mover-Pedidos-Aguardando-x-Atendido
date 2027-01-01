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
     doPdf(texto)          → null | { mes: 'AAAA-MM' | null, raizes: [raiz de cada CNPJ do papel] }
     origemDe({ emitente, cnpj }) → 'mercado-livre' | 'mercado-pago' | 'magalu' | 'shopee' | 'tiktok' | 'amazon' | 'madeira-madeira' | 'fornecedor'
     origemDoPdf(raizes)          → 'mercado-livre' | 'mercado-pago' | 'fornecedor'   (só pelo CNPJ)
     nomeDe(nota)          → 'Nota de serviço - <quem emitiu> - nº N - MM-AAAA - R$ x'   (sem a extensão)
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const liso = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const soNumeros = (t) => String(t || '').replace(/\D/g, '');
const ehMes = (m) => /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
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
const direto = (l, nome) => { const a = l.find(([n]) => n === nome); if (!a || a[1].includes('<')) return null; const t = a[1].replace(/&(amp|lt|gt|quot|apos);/g, (s, e) => ENT[e]).replace(/\s+/g, ' ').trim(); return t || null; };
const blocoDireto = (l, nome) => { const a = l.find(([n]) => n === nome); return a ? a[1] : null; };
const valorDe = (x, nome) => { const b = bloco(x, nome); if (b === null || b.includes('<')) return null; const t = b.replace(/&(amp|lt|gt|quot|apos);/g, (s, e) => ENT[e]).replace(/\s+/g, ' ').trim(); return t || null; };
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
const doc = (t) => { const n = soNumeros(t); return n.length === 14 || n.length === 11 ? n : null; };
const raizDe = (t) => { const n = soNumeros(t); return n.length === 14 ? n.slice(0, 8) : null; };
const textoDe = (b) => (Buffer.isBuffer(b) ? (/^[^>]{0,120}encoding=["']iso-8859-1["']/i.test(b.slice(0, 200).toString('latin1')) ? b.toString('latin1') : b.toString('utf8')) : String(b || '')).replace(/^\uFEFF/, '');

function doXml(entrada) {
  const x = textoDe(entrada); if (!x || x.length > 3000000) return null;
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

/* o papel é nota de serviço? Só com a marca do documento (o DANFSe) ou com "nota fiscal de serviço" E o prestador ou o tomador de serviços escritos */
function doPdf(texto) {
  const t = liso(texto).replace(/\s+/g, ' '); if (!t) return null;
  const danfse = /danfse|documento auxiliar da nfs-?e/.test(t), prefeitura = /nota fiscal (eletronica )?de servicos?/.test(t) && /(prestador|tomador) d[eo]s? servicos?/.test(t);
  if (!danfse && !prefeitura) return null;
  const c = /competencia(?: da nfs-?e)?:? ?((?:[0-3]\d\/)?[01]\d\/20\d\d|20\d\d-[01]\d(?:-[0-3]\d)?)/.exec(t), e = /emissao(?: da nfs-?e)?:? ?([0-3]\d\/[01]\d\/20\d\d|20\d\d-[01]\d-[0-3]\d)/.exec(t);
  const raizes = [...new Set([...t.matchAll(/(?<!\d)(\d{2})\.(\d{3})\.(\d{3})\/\d{4}-\d{2}(?!\d)/g)].map((m) => m[1] + m[2] + m[3]))];
  return { mes: mesDe(c ? c[1] : e ? e[1] : ''), raizes };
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
