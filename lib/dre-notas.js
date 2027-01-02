'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-notas.js — AS NOTAS DA EMPRESA NO DRE (24/12/2026; docs/NORTE-DRE-PRESUMIDO.md, P5a): recebe os XMLs, guarda o que foi lido e
   soma o mês por imposto. Quem lê cada documento é a lib/dre-xml.

   O dono: "ter um lugar pra subir os XML e aí sim rodar ler eles tudo … Tipo o q a contabilidade faz". Multiempresa: a pasta e a raiz do
   CNPJ (os 8 primeiros, iguais na matriz e nas filiais) são da empresa; a nota em que ela não aparece é recusada.

   O QUE FICA: só o que a dre-xml devolve (sem CPF, nome nem endereço). O XML em si NÃO é guardado: ele tem os dados do cliente.
     <cache>/dre-notas/AAAA-MM.txt   uma linha por nota, pelo mês da EMISSÃO: chave ⇥ situação ⇥ JSON
     <cache>/dre-notas/eventos.txt   uma linha por evento: chave ⇥ código-vez ⇥ JSON (o cancelamento pode chegar antes da nota, ou em outro mês)
   Só se acrescenta. A nota repetida entra uma vez; a que tinha vindo sem o protocolo é trocada pela autorizada (vale a última linha da chave).
   A gravação que falha no meio volta o arquivo ao tamanho de antes; a linha cortada por uma queda (sem a quebra no fim) não conta e é
   retirada na próxima gravação.

     raizDe(cnpj) → os 8 primeiros | null
     abrir(buffer, nome) → [{ nome, conteudo } | { nome, erro }]  — o XML, ou o que há num .zip (teto de quantidade e de tamanho descompactado)
     papelDe(doc, raiz) → 'emitida' | 'recebida' | 'frete' | 'servico' | 'servico_prestado' | { erro }
     importar(dir, raiz, arquivos) → Promise<{ novas, trocadas, repetidas, eventos, recusados: [{ nome, erro }], ignorados, estrago } | { erro }>
                                      estrago: o 1º motivo de um arquivo que não deu pra abrir (há nota ali que ninguém leu), ou null
     autorizadas(dir, 'AAAA-MM') → Set das chaves guardadas que valem, naquele mês · cancelar(dir, chaves) → Promise<{ novas } | { erro }> (02/01/2027, lib/dre-notas-bling: o Bling disse que caíram)
     doMes(dir, 'AAAA-MM', cada?) → { grupos, fora, diferencas, nao_lidos, difal: { uf: { dia: { notas, valor } } }, … } | { erro }
     meses(dir) → ['AAAA-MM', …] do mais novo
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const X = require('./dre-xml');
const MAX_NO_ZIP = 20000, MAX_ABERTO = 400 * 1024 * 1024, MOSTRA = 60;
const ehMes = (m) => typeof m === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const raizDe = (cnpj) => { const c = String(cnpj || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); return /^[0-9A-Z]{12}\d{2}$/.test(c) ? c.slice(0, 8) : null; };
const pasta = (dir) => path.join(dir, 'dre-notas');
const arquivoDo = (dir, qual) => { if (qual !== 'eventos' && !ehMes(qual)) throw new Error('dre-notas: mês inválido'); return path.join(pasta(dir), qual + '.txt'); };

/* ── abrir o que foi enviado ── */
const curto = (n) => String(n || 'arquivo').split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, 80) || 'arquivo';
/* a conta de conferência do zip (CRC-32): o arquivo estragado ainda pode parecer um XML, com outro valor */
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function* abrir(b, nome) {
  if (!(b.length > 3 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5))) { yield { nome: curto(nome), conteudo: b }; return; }
  let es; try { es = new (require('adm-zip'))(b).getEntries().filter((e) => !e.isDirectory); } catch (e) { yield { nome: curto(nome), erro: 'este zip não abriu', estrago: true }; return; }
  if (es.length > MAX_NO_ZIP) { yield { nome: curto(nome), erro: 'este zip tem mais de ' + MAX_NO_ZIP + ' arquivos: divida em dois', estrago: true }; return; }
  let aberto = 0;
  for (const e of es) {
    const n = curto(e.entryName), inteiro = String(e.entryName).split(/[\\/]/).pop();   /* (a extensão é a do nome inteiro: o encurtado é só pra mostrar) */
    if (/\.zip$/i.test(inteiro)) { yield { nome: n, erro: 'é um zip dentro do zip: suba ele separado' }; continue; }
    if (!/\.xml$/i.test(inteiro) || /^\._/.test(inteiro)) { yield { nome: n, ignorado: true }; continue; }
    if (e.header.flags & 1) { yield { nome: n, erro: 'está com senha' }; continue; }
    let c = null;
    try { const cru = e.getCompressedData(); c = e.header.method === 0 ? (cru.length <= X.MAX_BYTES ? cru : null) : e.header.method === 8 ? zlib.inflateRawSync(cru, { maxOutputLength: X.MAX_BYTES }) : null; if (c && crc32(c) !== e.header.crc >>> 0) c = null; } catch (x) { c = null; }
    if (!c) { yield { nome: n, erro: 'não abriu (corrompido, ou grande demais pra ser uma nota)', estrago: true }; continue; }
    aberto += c.length; if (aberto > MAX_ABERTO) { yield { nome: curto(nome), erro: 'este zip é grande demais depois de aberto: o que faltou não foi lido, divida em dois', estrago: true }; return; }
    yield { nome: n, conteudo: c, cancelada: /(^|[\\/])canceladas[\\/]/i.test(e.entryName) };
  }
}

/* ── de quem é a nota ── */
const minha = (p, raiz) => !!(p && p.cnpj && p.cnpj.slice(0, 8) === raiz);
function papelDe(d, raiz) {
  if (d.tipo === 'nfe') return minha(d.emitente, raiz) ? 'emitida' : minha(d.destinatario, raiz) ? 'recebida' : { erro: 'esta nota não é desta empresa (nem emitiu, nem recebeu)' };
  if (d.tipo === 'cte') return minha(d.tomador, raiz) ? 'frete' : { erro: 'o frete foi contratado por outra empresa: o crédito não é desta' };
  return minha(d.tomador, raiz) ? 'servico' : minha(d.emitente, raiz) ? 'servico_prestado' : { erro: 'esta nota de serviço não é desta empresa' };
}

/* ── o disco ── */
/* as linhas inteiras: { linhas: [[chave, marca, json]], bytes (até a última quebra) }; o que não existe é vazio */
function lerLinhas(arq) {
  let b; try { b = fs.readFileSync(arq); } catch (e) { if (e && e.code === 'ENOENT') return { linhas: [], bytes: 0 }; throw e; }
  const bytes = b.lastIndexOf(10) + 1, linhas = [];
  for (const l of b.toString('utf8', 0, bytes).split('\n')) { if (!l) continue; const i = l.indexOf('\t'), j = l.indexOf('\t', i + 1); if (i < 1 || j < 0) throw Object.assign(new Error('linha ilegível'), { code: 'ILEGIVEL' }); linhas.push([l.slice(0, i), l.slice(i + 1, j), l.slice(j + 1)]); }
  return { linhas, bytes };
}
function acrescentar(arq, bytes, novas) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const fd = fs.openSync(arq, fs.constants.O_RDWR | fs.constants.O_CREAT, 0o600), b = Buffer.from(novas.map((l) => l.join('\t') + '\n').join(''), 'utf8');
  try {
    fs.ftruncateSync(fd, bytes);   /* (tira a linha cortada por uma queda) */
    try { for (let e = 0; e < b.length;) { const n = fs.writeSync(fd, b, e, b.length - e, bytes + e); if (!(n > 0)) throw new Error('disco'); e += n; } fs.fsyncSync(fd); }
    catch (e) { try { fs.ftruncateSync(fd, bytes); } catch (x) { /* a linha cortada sai na próxima */ } throw e; }
  } finally { fs.closeSync(fd); }
}
/* a NF-e guardada antes de 02/01/2027 não tem o número do pedido da venda (lib/dre-xml › pedido_bling, que é null quando a nota não diz): falta ler de novo */
const faltaLer = (json) => json.includes('"tipo":"nfe"') && !json.includes('"pedido_bling":');
const FORCA = { autorizada: 2, sem_protocolo: 1 };   /* (a recusada e a de situação desconhecida: 0) */

/* 24/12 — no zip do Mercado Livre a nota cancelada vem na pasta "Canceladas", com o XML da autorização, igual ao das que valem: o cancelamento é a pasta.
   Vira a mesma linha de um evento de cancelamento (vale pro zip que a pessoa sobe também) */
const pelaPasta = (chave) => ({ tipo: 'evento', evento: 'cancelamento', vale: true, chave, codigo: 'pasta', seq: 1 });

const _lendo = new Set();
async function importar(dir, raiz, arquivos) {
  if (!raiz) return { erro: 'não sei o CNPJ desta empresa: nenhuma nota foi lida', status: 500 };
  if (_lendo.has(dir)) return { erro: 'já estou lendo outro envio desta empresa — espere terminar', status: 409 };
  _lendo.add(dir);
  try {
    const r = { novas: 0, trocadas: 0, repetidas: 0, eventos: 0, ignorados: 0, recusados: [], recusados_total: 0, estrago: null, meses: [] }, guardado = new Map();
    const abre = (qual) => { if (!guardado.has(qual)) { const l = lerLinhas(arquivoDo(dir, qual)), m = new Map(), json = new Map(); for (const [k, s, j] of l.linhas) { m.set(qual === 'eventos' ? k + s : k, s); json.set(k, j); } guardado.set(qual, { bytes: l.bytes, tem: m, json, novas: [] }); } return guardado.get(qual); };
    const nao = (nome, erro) => { r.recusados_total++; if (r.recusados.length < MOSTRA) r.recusados.push({ nome, erro }); };
    let n = 0;
    for (const a of arquivos) for (const x of abrir(a.conteudo, a.nome)) {
      if (++n % 25 === 0) await new Promise((ok) => setImmediate(ok));   /* (o servidor é um só: o checkout continua respondendo) */
      if (x.ignorado) { r.ignorados++; continue; }
      if (x.erro) { nao(x.nome, x.erro); if (x.estrago && !r.estrago) r.estrago = x.erro; continue; }
      const d = X.ler(x.conteudo);
      if (!d.ok) { nao(x.nome, d.erro); continue; }
      delete d.ok;
      if (d.tipo === 'evento') {
        const g = abre('eventos'), marca = d.codigo + '-' + d.seq + (d.vale ? '' : '-nao'); if (g.tem.has(d.chave + marca)) { r.repetidas++; continue; }
        g.tem.set(d.chave + marca, marca); g.novas.push([d.chave, marca, JSON.stringify(d)]); r.eventos++; continue;
      }
      d.papel = papelDe(d, raiz); if (d.papel.erro) { nao(x.nome, d.papel.erro); continue; }
      if (x.cancelada && (d.tipo === 'nfe' || d.tipo === 'cte')) {   /* (30/12: o CT-e que vier na pasta das canceladas também) */ const g = abre('eventos'), v = pelaPasta(d.chave), m = v.codigo + '-' + v.seq; if (!g.tem.has(d.chave + m)) { g.tem.set(d.chave + m, m); g.novas.push([d.chave, m, JSON.stringify(v)]); r.eventos++; } }
      const g = abre(d.dia.slice(0, 7)), antes = g.tem.get(d.chave), f = FORCA[d.situacao] || 0, fa = FORCA[antes] || 0;
      /* (02/01/2027: a mesma nota, guardada antes de se ler o pedido dela, é trocada pela que o diz — uma vez) */
      if (antes !== undefined && (f < fa || (f === fa && !faltaLer(g.json.get(d.chave))))) { r.repetidas++; continue; }
      const j = JSON.stringify(d); g.tem.set(d.chave, d.situacao); g.json.set(d.chave, j); g.novas.push([d.chave, d.situacao, j]); if (antes === undefined) r.novas++; else r.trocadas++;
    }
    /* os eventos primeiro: se o disco encher no meio, a nota cancelada não fica valendo por falta do cancelamento */
    for (const qual of Array.from(guardado.keys()).sort((a, b) => (a === 'eventos' ? -1 : b === 'eventos' ? 1 : a < b ? -1 : 1))) { const g = guardado.get(qual); if (!g.novas.length) continue; acrescentar(arquivoDo(dir, qual), g.bytes, g.novas); if (qual !== 'eventos') r.meses.push(qual); }
    return r;
  } catch (e) {
    return { erro: e && e.code === 'ILEGIVEL' ? 'não consegui ler as notas já guardadas — nada foi gravado por cima' : 'não consegui guardar tudo (' + ((e && e.code) || 'disco') + '): envie os mesmos arquivos de novo — o que já entrou não repete', status: 500 };
  } finally { _lendo.delete(dir); }
}

/* ── (02/01/2027) o que o Bling diz da nota que já está aqui (lib/dre-notas-bling) ── */
/* (a última linha de cada nota é a que vale. A NF-e guardada sem o campo do pedido não conta: a leitura da noite a baixa de novo) */
const autorizadas = (dir, mes) => { const u = new Map(lerLinhas(arquivoDo(dir, mes)).linhas.map((l) => [l[0], l])); return new Set([...u.values()].filter(([, s, j]) => s === 'autorizada' && !faltaLer(j)).map(([c]) => c)); };
/* a cancelada vira a mesma linha da pasta "Canceladas" do zip: um aviso por nota, tenha ela chegado ou não */
async function cancelar(dir, chaves) {
  if (_lendo.has(dir)) return { erro: 'já estou lendo outro envio desta empresa — espere terminar', status: 409 };
  _lendo.add(dir);
  try {
    const arq = arquivoDo(dir, 'eventos'), l = lerLinhas(arq), tem = new Set(l.linhas.map(([c, s]) => c + s)), novas = [];
    /* a chave entra como a nota é guardada: a do produtor pessoa física vira o resumo (lib/dre-xml › semCpf) — senão o cancelamento não acha a nota dele, e o CPF ficaria escrito aqui (Codex, PR #2840) */
    const guardadas = new Set(chaves.map((c) => (/^[0-9A-Z]{44}$/.test(c) ? require('./dre-xml').semCpf(c) : /^pf-[0-9a-f]{40}$/.test(c) ? c : null)).filter(Boolean));
    for (const c of guardadas) { const v = pelaPasta(c), m = v.codigo + '-' + v.seq; if (!tem.has(c + m)) novas.push([c, m, JSON.stringify(v)]); }
    if (novas.length) acrescentar(arq, l.bytes, novas); return { novas: novas.length };
  } catch (e) { return { erro: e && e.code === 'ILEGIVEL' ? 'não consegui ler os cancelamentos já guardados — nada foi gravado por cima' : 'não consegui guardar os cancelamentos (' + ((e && e.code) || 'disco') + ')', status: 500 }; }
  finally { _lendo.delete(dir); }
}

/* ── a soma do mês ── */
const VENDA = new Set('101 102 103 104 105 106 107 108 109 110 111 112 113 114 115 116 117 118 119 120 122 123 401 402 403 405'.split(' '));
const DEV_VENDA = new Set('201 202 203 204 410 411'.split(' ')), DEV_COMPRA = new Set('201 202 210 410 411 412 413'.split(' ')), COMPRA = new Set('101 102 111 113 116 117 118 120 121 122 401 403'.split(' '));
const GRUPOS = [['vendas', 'Vendas'], ['devolucoes', 'Devoluções de clientes'], ['compras', 'Compras'], ['importacao', 'Importação'], ['devolucao_compra', 'Devolução a fornecedor'], ['frete', 'Fretes contratados'], ['servico', 'Serviços contratados'], ['servico_prestado', 'Serviços prestados'],
  ['outras_saidas', 'Outras saídas (remessa, transferência…)'], ['outras_entradas', 'Outras entradas']];
/* o CFOP é o de quem emitiu: na nota recebida, o 5102 do fornecedor é a nossa compra, e o 5202 do cliente (empresa que devolve com nota dela) é a
   devolução da nossa venda */
function grupoDoItem(d, cfop) {
  const a = cfop[0], z = cfop.slice(1);
  if (d.papel === 'recebida') return d.sentido !== 'saida' ? 'outras_entradas' : VENDA.has(z) ? 'compras' : DEV_COMPRA.has(z) ? 'devolucoes' : 'outras_entradas';
  if (d.sentido === 'saida') return VENDA.has(z) ? 'vendas' : DEV_COMPRA.has(z) ? 'devolucao_compra' : 'outras_saidas';
  return DEV_VENDA.has(z) ? 'devolucoes' : a === '3' ? 'importacao' : COMPRA.has(z) ? 'compras' : 'outras_entradas';   /* (a compra com nota de entrada nossa: de produtor, por exemplo) */
}
const IMPOSTOS = [['icms', 'ICMS'], ['difal', 'DIFAL'], ['fcp', 'FCP'], ['st', 'ICMS-ST'], ['ipi', 'IPI'], ['pis', 'PIS'], ['cofins', 'Cofins'], ['cbs', 'CBS'], ['ibs', 'IBS'], ['seletivo', 'Seletivo'], ['ii', 'Imp. de importação'], ['iss', 'ISS'], ['credito_simples', 'Crédito do Simples'],
  /* os raros: só aparecem quando a nota traz valor (o 0,00 deles vem escrito em quase toda nota) */
  ['pis_st', 'PIS-ST'], ['cofins_st', 'Cofins-ST'], ['st_retido', 'ST já retido'], ['difal_origem', 'DIFAL da origem'], ['icms_desonerado', 'ICMS desonerado']];
/* soma o que veio; tudo ausente = null (não destacado) */
const junta = (...v) => { const x = v.filter((n) => typeof n === 'number'); return x.length ? x.reduce((a, b) => a + b, 0) : null; };
const p = (o, ...c) => c.reduce((x, k) => (x === null || x === undefined ? undefined : x[k]), o);
const doImposto = (i) => ({ icms: junta(p(i, 'icms', 'valor')), difal: junta(p(i, 'difal', 'valor')), fcp: junta(p(i, 'icms', 'fcp'), p(i, 'difal', 'fcp')), st: junta(p(i, 'icms', 'st'), p(i, 'icms', 'st_fcp')), ipi: junta(p(i, 'ipi', 'valor'), p(i, 'ipi_devolvido')), pis: junta(p(i, 'pis', 'valor')), cofins: junta(p(i, 'cofins', 'valor')),
  cbs: junta(p(i, 'ibscbs', 'cbs')), ibs: junta(p(i, 'ibscbs', 'ibs')), seletivo: junta(p(i, 'seletivo', 'valor')), ii: junta(p(i, 'ii', 'valor')), iss: junta(p(i, 'iss', 'valor')), credito_simples: junta(p(i, 'icms', 'credito_simples')),
  pis_st: junta(p(i, 'pis_st', 'valor')) || null, cofins_st: junta(p(i, 'cofins_st', 'valor')) || null, st_retido: junta(p(i, 'icms', 'st_retido')) || null, difal_origem: junta(p(i, 'difal', 'origem')) || null, icms_desonerado: junta(p(i, 'icms', 'desonerado')) || null });

const _guardado = new Map();
const selo = (a) => { try { const s = fs.statSync(a); return s.ino + '-' + s.size + '-' + s.mtimeMs; } catch (e) { return '0'; } };
const seloDoMes = (dir, mes) => selo(arquivoDo(dir, mes)) + '|' + selo(arquivoDo(dir, 'eventos'));
/* `cada` (01/01/2027, lib/dre-notas-regra): recebe cada NF-e que vale no mês, como a dre-xml a leu */
function doMes(dir, mes, cada) {
  if (!ehMes(mes)) return { erro: 'mês inválido', status: 400 };
  const k = dir + '|' + mes, s = seloDoMes(dir, mes), ja = _guardado.get(k);
  if (!cada && ja && ja.s === s) return ja.r;
  let linhas, evs; try { linhas = lerLinhas(arquivoDo(dir, mes)).linhas; evs = lerLinhas(arquivoDo(dir, 'eventos')).linhas; } catch (e) { return { erro: 'não consegui ler as notas guardadas', status: 500 }; }
  const caiu = new Set(); for (const [c, , j] of evs) { let e; try { e = JSON.parse(j); } catch (x) { return { erro: 'não consegui ler os cancelamentos guardados', status: 500 }; } if (e.evento === 'cancelamento' && e.vale) caiu.add(c); }
  const ultima = new Map(); linhas.forEach(([c], i) => ultima.set(c, i));
  const g = {}, r = { mes, notas: 0, fora: { canceladas: 0, sem_protocolo: 0, nao_autorizadas: 0 }, diferencas: [], diferencas_total: 0, nao_lidos: {}, difal: {} };
  const soma = (id, d, valor, imp) => {
    const x = g[id] || (g[id] = { id, notas: 0, valor: 0, impostos: {}, _ultima: null }); if (x._ultima !== d.chave) { x.notas++; x._ultima = d.chave; }
    x.valor += valor; const t = doImposto(imp); for (const n of Object.keys(t)) if (t[n] !== null) x.impostos[n] = (x.impostos[n] || 0) + t[n];
  };
  for (const i of ultima.values()) {
    let d; try { d = JSON.parse(linhas[i][2]); } catch (e) { return { erro: 'não consegui ler uma das notas guardadas', status: 500 }; }
    if (caiu.has(d.chave)) { r.fora.canceladas++; continue; }
    if (d.situacao !== 'autorizada') { r.fora[d.situacao === 'sem_protocolo' ? 'sem_protocolo' : 'nao_autorizadas']++; continue; }
    r.notas++;
    if (d.tipo === 'nfe') {
      if (cada) cada(d);
      const ordem = d.itens.map((x) => [grupoDoItem(d, x.cfop), x]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));   /* (cada grupo conta a nota uma vez) */
      for (const [id, x] of ordem) soma(id, d, x.fora_do_total ? 0 : x.valor - (x.desconto || 0) + (x.frete || 0) + (x.seguro || 0) + (x.outras || 0), x.imposto);
      /* o DIFAL + FCP das VENDAS pelo estado de destino e pelo dia: com ele a lib/dre-ie separa a GNRE por venda da guia do mês */
      const df = d.itens.reduce((a, x) => (grupoDoItem(d, x.cfop) === 'vendas' ? a + (p(x.imposto, 'difal', 'valor') || 0) + (p(x.imposto, 'difal', 'fcp') || 0) : a), 0);
      if (df > 0) { const uf = p(d, 'destinatario', 'uf') || '?', e = r.difal[uf] || (r.difal[uf] = {}), x = e[d.dia] || (e[d.dia] = { notas: 0, valor: 0 }); x.notas++; x.valor += df; }
      if (d.diferencas.length) { r.diferencas_total++; if (r.diferencas.length < MOSTRA) r.diferencas.push({ numero: d.numero, serie: d.serie, dia: d.dia, papel: d.papel, o_que: d.diferencas }); }
    } else soma(d.papel, d, d.valor, d.imposto);
    for (const n of d.nao_lidos || []) r.nao_lidos[n] = (r.nao_lidos[n] || 0) + 1;
  }
  r.grupos = GRUPOS.filter(([id]) => g[id]).map(([id, nome]) => { const x = g[id]; delete x._ultima; return Object.assign(x, { nome }); });
  if (_guardado.size > 40) _guardado.clear();
  _guardado.set(k, { s, r }); return r;
}
function meses(dir) { let n; try { n = fs.readdirSync(pasta(dir)); } catch (e) { if (e && e.code === 'ENOENT') return []; throw e; } return n.map((x) => x.replace(/\.txt$/, '')).filter(ehMes).sort().reverse(); }

module.exports = { raizDe, abrir, papelDe, importar, autorizadas, cancelar, doMes, seloDoMes, meses, grupoDoItem, GRUPOS, IMPOSTOS, ehMes };
