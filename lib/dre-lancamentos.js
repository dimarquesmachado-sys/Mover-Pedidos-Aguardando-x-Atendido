'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/dre-lancamentos.js — AS DESPESAS, AS RECEITAS E OS SAQUES LANÇADOS À MÃO, POR EMPRESA (23/12/2026 — D2 de docs/NORTE-DRE.md)

   O dono: "subir já despesa, informar o nome da empresa ou o q é o gasto, alguma observação … saques sócio". Um arquivo por empresa
   (na pasta de cache dela, que entra no backup). O dinheiro é guardado em CENTAVOS inteiros: soma de número quebrado não fecha.

   LANÇAMENTO: categoria (de lib/dre-config; o tipo — despesa, receita, retirada, ou conferencia: o que já saiu da margem nos pedidos, com total à parte; ou imposto: a guia do Simples, que troca o estimado; ou guia e credito: os do Lucro
     Presumido, nas categorias fixas de lib/dre-conta-imposto, que nunca se repetem — é o dela) · socio (só e sempre na retirada) ·
     fornecedor · descricao · centavos · mes (o de referência: competência, como no Jodda) · vencimento · status previsto → confirmado · obs.
   O QUE SE REPETE TODO MÊS (o aluguel): o modelo fica em `recorrentes` e a ocorrência do mês é CALCULADA na leitura (id "R1@2027-02",
     previsto) — ler não grava nada. Ela só vira lançamento quando alguém confirma, muda ou apaga. `ocorre` é o mês que ela ocupa no
     modelo (não muda, mesmo que o mês de referência mude): é o que impede a mesma despesa de nascer duas vezes.
     Mudar "este e os próximos" encerra o modelo no mês anterior e abre outro (`trocado_por`: o velho não pode voltar a andar por cima do
     novo): os meses de trás não mudam. Mudou só o fim: é o mesmo modelo. `ate` é o último mês que se repete (null: sem fim).
     `doMes` traz também a LISTA do que se repete (o dono, 23/12: "igual tem lá no jodda … já carrega pros meses seguintes"): cada um com
     `abrir`, o 1º mês daí pra frente em que ninguém mexeu — é dele que se muda "daqui em diante" sem tocar no que já foi confirmado.
   A GUIA DO SIMPLES (D5): o mês de referência é o das VENDAS, não o do pagamento — a DAS de um mês só existe depois que ele acaba e vence
     no seguinte. A que chega com o mês trocado é recusada: trocaria o imposto do mês errado. E ela não se repete (o valor é outro todo mês).
   APAGAR DEIXA RASTRO: o lançamento fica no arquivo com quem e quando, fora das contas, e pode ser restaurado. Cada mudança guarda o
     que era antes.
   ANEXOS (D3): cada lançamento tem a lista dele (`anexos`: id, nome, tipo, ext, bytes, quem e quando); o arquivo mora em lib/dre-anexos.
     O arquivo é gravado ANTES da lista: se a lista não gravar, ele sai; se o processo cair no meio, o próximo anexo usa o mesmo número
     e grava por cima — não sobra arquivo sem dono. Tirar é ao contrário: primeiro a lista. O lançamento apagado guarda os anexos dele.
   SEM BOLETO NEM COMPROVANTE (28/12/2026 — o dono: "temos pagos recorrentes mas nao tenho boleto nem nada … deixa eu lançar sem anexar … e marco uma caixinha confirmando
     isso, só pra facilitar nosso ano de 2026"): `sem_comprovante: true` é a pessoa dizendo que não tem; sai sozinho quando um arquivo é anexado. Sem a marca e sem anexo: ainda
     falta. O que se repete não herda a marca: o boleto do mês que vem pode existir.
   JÁ PAGUEI TODOS (28/12): criar ou mudar com `pagos: true`, no que se repete, confirma de uma vez cada mês dele que já venceu até hoje (sem vencimento: até o mês de agora),
     com a mesma marca do lançamento que levou o pedido. O apagado continua apagado, e o já confirmado não é mexido.
   DOIS CLIQUES, DUAS PESSOAS: criar leva um `pedido` (o mesmo de novo devolve o que já foi criado — a internet que caiu na resposta não
     dobra a despesa); as outras ações levam a `rev` lida (outra pessoa mexeu no meio: 409).
   O arquivo que não lê NUNCA vira lista vazia: ler responde o erro, e gravar recusa.

   arquivo(CACHE_DIR) → o caminho · doMes(arquivo, config, mes) → { ok, mes, lancamentos, apagados, totais, recorrentes, nomes: [{ descricao, fornecedor, categoria, socio, vezes }] (os já usados, de todos os meses) } | { ok:false, status, erro }
   fiscais(arquivo) → { ok, lancamentos } (guias e créditos do Presumido, de todos os meses)
   agir(arquivo, config, pedido, quem, agora, guardar, trancado) → { ok, lancamento, igual?, pagos? (quantos meses confirmou) } | { ok:false, status, erro }
     trancado(meses) → null | { status, erro }: o mês fechado não é mexido pelo `pagos` (quem chama sem ele não usa `pagos`)
     pedido.acao: criar { pedido, dados, repete?, ate?, pagos? } · mudar { id, rev, dados, repete?, proximos?, ate?, ate_lido?, pagos? } (com `proximos`, o fim novo só vale com o que a tela leu) · status { id, rev, status } ·
                  apagar { id, rev, parar? } (parar: nem este nem os próximos) · restaurar { id, rev } · parar { id, rev } (não repete depois deste mês) ·
                  anexar { id, rev, anexo: { nome, tipo, ext, bytes } } · desanexar { id, rev, anexo: 'A1' }
     criar e mudar: a despesa que o sistema já conta (lib/dre-ja-contado) volta 409 com `duplica`; com `ciente` igual a ele, entra
     anexar só com `guardar(id, ext)` (quem tem o arquivo na mão: a rota do envio) — pela rota comum, ninguém inventa um anexo
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const DA = require('./dre-anexos');
const JC = require('./dre-ja-contado');
const { regimeDoMes } = require('./dre-config');

const STATUS = Object.freeze({ previsto: 'Previsto', confirmado: 'Confirmado' });
const CAMPOS = ['categoria', 'socio', 'fornecedor', 'descricao', 'centavos', 'mes', 'vencimento', 'status', 'obs'];
const MAX = 30000, MAX_CENTAVOS = 1e11;   /* R$ 1 bilhão num lançamento é erro de digitação */

const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'dre-lancamentos.json');
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const tem = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const ehMes = (m) => typeof m === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const ehDia = (d) => { if (typeof d !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(d)) return false; const t = new Date(d + 'T00:00:00Z'); return !isNaN(t) && t.toISOString().slice(0, 10) === d; };
const numMes = (m) => +m.slice(0, 4) * 12 + (+m.slice(5, 7)) - 1;
const deNum = (n) => Math.floor(n / 12) + '-' + String(n % 12 + 1).padStart(2, '0');
const diaDe = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10), mesDe = (ms) => diaDe(ms).slice(0, 7);   /* o dia e o mês em São Paulo */
const ultimoDia = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();

class Recusa extends Error { constructor(m, status) { super(m); this.status = status || 400; } }
const recusar = (m, status) => { throw new Recusa(m, status); };
/* a despesa que o sistema já conta sozinho para aqui até quem lança confirmar (`ciente`: o id do aviso). O que já estava com o mesmo aviso não pergunta de novo */
function semDobrar(campos, config, ciente, antes) {
  const tipo = (id) => config.categorias.find((c) => c.id === id).tipo;
  const jaConta = (c) => { const g = regimeDoMes(config, c.mes); return JC.conferir(c, g.ok && g.regime === 'presumido'); };
  const j = tipo(campos.categoria) === 'despesa' ? jaConta(campos) : null;
  if (!j || ciente === j.id) return;
  const ja = antes && tipo(antes.categoria) === 'despesa' ? jaConta(antes) : null;
  if (ja && ja.id === j.id) return;
  throw Object.assign(new Recusa('Isto contaria duas vezes: ' + j.motivo + '.', 409), { duplica: j.id });
}

function texto(v, nome, max, obrigatorio) {
  if (v == null) v = '';
  if (typeof v !== 'string') recusar(nome + ': tem que ser texto');
  const t = v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t && obrigatorio) recusar(nome + ': falta preencher');
  if (t.length > max) recusar(nome + ': até ' + max + ' letras');
  return t;
}
/* os campos que a pessoa preenche. `antes`: o lançamento como estava (a categoria ou o sócio desativado continua valendo onde já estava) */
function conferirDados(d, config, antes, agora) {
  if (!ehObj(d)) recusar('lançamento inválido');
  const cat = config.categorias.find((c) => c.id === d.categoria);
  if (!cat) recusar('escolha a categoria');
  if (!cat.ativa && !(antes && antes.categoria === cat.id)) recusar('a categoria "' + cat.nome + '" está desativada');
  let socio = null;
  if (cat.tipo === 'retirada') {
    const s = config.socios.find((x) => x.id === d.socio);
    if (!s) recusar(config.socios.length ? 'escolha o sócio' : 'cadastre os sócios na configuração do DRE primeiro');
    if (!s.ativo && !(antes && antes.socio === s.id)) recusar('o sócio "' + s.nome + '" está desativado');
    socio = s.id;
  }
  if (!Number.isSafeInteger(d.centavos) || d.centavos <= 0) recusar('o valor tem que ser maior que zero');
  if (d.centavos > MAX_CENTAVOS) recusar('o valor está alto demais — confira');
  if (!ehMes(d.mes)) recusar('escolha o mês de referência');
  const venc = d.vencimento == null || d.vencimento === '' ? null : d.vencimento;
  if (venc !== null && !ehDia(venc)) recusar('a data de vencimento é inválida');
  if (typeof d.status !== 'string' || !Object.prototype.hasOwnProperty.call(STATUS, d.status)) recusar('previsto ou confirmado?');
  if (cat.recusa) { const por = cat.recusa(d.mes); if (por) recusar(por); }
  if (cat.tipo === 'imposto') {
    if (venc !== null && venc.slice(0, 7) <= d.mes) recusar('a guia do Simples vence no mês seguinte ao das vendas: em "mês das vendas" ponha o mês que ela cobra, não o do pagamento');
    if (d.status === 'confirmado' && d.mes >= mesDe(agora)) recusar('esse mês ainda não acabou, então a guia não é dele: em "mês das vendas" ponha o mês que ela cobra, não o do pagamento');
  }
  return { categoria: cat.id, socio, fornecedor: texto(d.fornecedor, 'fornecedor', 80), descricao: texto(d.descricao, 'o que é', 120, true), centavos: d.centavos,
    mes: d.mes, vencimento: venc, status: d.status, obs: texto(d.obs, 'observação', 500) };
}

/* ── o arquivo ── */
const vazio = () => ({ seq: 0, seqR: 0, seqA: 0, lancamentos: [], recorrentes: [] });
function camposOk(x) {
  return typeof x.categoria === 'string' && !!x.categoria && (x.socio === null || typeof x.socio === 'string') && typeof x.fornecedor === 'string' && typeof x.descricao === 'string' &&
    Number.isSafeInteger(x.centavos) && x.centavos > 0 && typeof x.obs === 'string';
}
function ler(arq) {
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, dados: vazio() };
    return { ok: false, erro: 'não consegui ler os lançamentos do DRE (' + ((e && e.code) || 'erro de disco') + ')' };
  }
  let d; try { d = JSON.parse(txt); } catch (e) { d = null; }
  /* o arquivo de antes dos anexos (D2) não tem a lista nem a conta deles */
  if (ehObj(d) && d.seqA === undefined) d.seqA = 0;
  if (ehObj(d) && Array.isArray(d.lancamentos)) for (const l of d.lancamentos) if (ehObj(l) && l.anexos === undefined) l.anexos = [];
  /* o modelo de antes do `trocado_por`: o que terminou bem no mês anterior ao começo de um mais novo pode ter sido trocado por ele — na
     dúvida, não volta a andar (contaria duas vezes); quem quer continuar mexe no mais novo ou lança outro (Codex #1554) */
  if (ehObj(d) && Array.isArray(d.recorrentes) && d.recorrentes.every((r) => ehObj(r) && ehMes(r.de))) for (const r of d.recorrentes) if (r.trocado_por === undefined) {
    const s = ehMes(r.ate) && d.recorrentes.find((x, i) => i > d.recorrentes.indexOf(r) && numMes(x.de) === numMes(r.ate) + 1);
    r.trocado_por = s ? s.id : null;
  }
  const ids = new Set();
  const novo = (id, re) => typeof id === 'string' && re.test(id) && !ids.has(id) && !!ids.add(id);
  const bom = ehObj(d) && Number.isSafeInteger(d.seq) && Number.isSafeInteger(d.seqR) && Number.isSafeInteger(d.seqA) && Array.isArray(d.lancamentos) && Array.isArray(d.recorrentes) &&
    d.recorrentes.every((r) => ehObj(r) && novo(r.id, /^R\d+$/) && +r.id.slice(1) <= d.seqR && camposOk(r) && ehMes(r.de) && (r.ate === null || ehMes(r.ate)) &&
      (r.dia === null || (Number.isInteger(r.dia) && r.dia >= 1 && r.dia <= 31)) && Number.isInteger(r.desloca) &&
      (r.trocado_por === null || /^R\d+$/.test(r.trocado_por))) &&
    d.lancamentos.every((l) => ehObj(l) && novo(l.id, /^L\d+$/) && +l.id.slice(1) <= d.seq && camposOk(l) && ehMes(l.mes) && (l.vencimento === null || ehDia(l.vencimento)) &&
      (l.status === 'previsto' || l.status === 'confirmado') && Number.isSafeInteger(l.rev) && l.rev >= 1 && Array.isArray(l.historico) && (l.apagado === null || ehObj(l.apagado)) &&
      (l.sem_comprovante === undefined || l.sem_comprovante === true) && Array.isArray(l.anexos) && l.anexos.every((a) => ehObj(a) && novo(a.id, /^A[1-9]\d*$/) && +a.id.slice(1) <= d.seqA && typeof a.nome === 'string' && tem(DA.TIPOS, a.tipo) && tem(DA.MIMES, a.ext) && Number.isSafeInteger(a.bytes)) &&
      (l.recorrente === null ? l.ocorre === null : ids.has(l.recorrente) && ehMes(l.ocorre)));
  if (!bom) return { ok: false, erro: 'o arquivo dos lançamentos do DRE está estragado' };
  return { ok: true, dados: d };
}

/* ── o que se repete ── */
const vale = (r, mes) => r.de <= mes && (r.ate === null || mes <= r.ate);
function vencimentoDe(r, mes) {
  if (r.dia === null) return null;
  const m = deNum(numMes(mes) + r.desloca);
  return m + '-' + String(Math.min(r.dia, ultimoDia(m))).padStart(2, '0');   /* dia 31 em fevereiro: o último */
}
function ocorrencia(r, mes) {
  return { id: r.id + '@' + mes, rev: 0, categoria: r.categoria, socio: r.socio, fornecedor: r.fornecedor, descricao: r.descricao, centavos: r.centavos, mes, vencimento: vencimentoDe(r, mes),
    status: 'previsto', obs: r.obs, recorrente: r.id, ocorre: mes, criado_em: null, criado_por: null, apagado: null, anexos: [], historico: [] };
}
const jaTem = (d, r, mes) => d.lancamentos.some((l) => l.recorrente === r.id && l.ocorre === mes);
function abrirModelo(d, c, ate) {
  const r = { id: 'R' + (++d.seqR), categoria: c.categoria, socio: c.socio, fornecedor: c.fornecedor, descricao: c.descricao, centavos: c.centavos, obs: c.obs,
    dia: c.vencimento ? +c.vencimento.slice(8) : null, desloca: c.vencimento ? numMes(c.vencimento) - numMes(c.mes) : 0, de: c.mes, ate, trocado_por: null };
  d.recorrentes.push(r);
  return r;
}

const paraTela = (d, l) => { const r = l.recorrente && d.recorrentes.find((x) => x.id === l.recorrente); return Object.assign({}, l, { repete: !!r && (r.ate === null || r.ate > l.ocorre),
  serie: r && vale(r, l.ocorre) ? { ate: r.ate, trocada: !!r.trocado_por } : null }); };

/* o que se repete do mês pedido em diante */
function listaRecorrentes(d, mes) {
  const lista = [];
  for (const r of d.recorrentes) {
    let abrir = null;
    const de = numMes(r.de > mes ? r.de : mes), fim = r.ate === null ? de + d.lancamentos.length : numMes(r.ate);   /* (mais meses mexidos que lançamentos não há) */
    const meus = new Map(d.lancamentos.filter((l) => l.recorrente === r.id).map((l) => [l.ocorre, l]));
    for (let n = de; n <= fim && !abrir; n++) if (!meus.has(deNum(n))) abrir = { id: r.id + '@' + deNum(n), mes: deNum(n) };
    if (!abrir) for (let n = fim; n >= de && !abrir; n--) { const l = meus.get(deNum(n)); if (l && !l.apagado) abrir = { id: l.id, mes: l.mes }; }
    if (!abrir) continue;   /* já terminou, ou todos os que faltavam foram apagados */
    lista.push({ id: r.id, categoria: r.categoria, socio: r.socio, fornecedor: r.fornecedor, descricao: r.descricao, centavos: r.centavos, obs: r.obs, dia: r.dia, de: r.de, ate: r.ate, abrir });
  }
  return lista.sort((a, b) => (a.dia || 99) - (b.dia || 99) || a.descricao.localeCompare(b.descricao, 'pt-BR'));
}
/* o último mês que se repete, como quem salva mandou (nada: fica o que era) */
function fimDa(p, ocorre, era) {
  if (p.ate === undefined) return era;
  if (p.ate === null || p.ate === '') return null;
  if (!ehMes(p.ate)) recusar('repete até: mês inválido');
  if (p.ate < ocorre) recusar('repete até: tem que ser do mês do lançamento em diante');
  return p.ate;
}

/* OS NOMES JÁ USADOS (01/01/2027 — o dono: "era legal ter uns nomes padronizados não. Pq agora posso lançar Faxina, mês q vem limpeza galpão"): o que a tela sugere enquanto a pessoa escreve.
   Um por nome (sem contar acento, maiúscula nem espaço a mais), com a grafia, o fornecedor, a categoria e o sócio do uso MAIS RECENTE e quantas vezes foi usado; os mais usados primeiro.
   Só despesa, receita e saque (a guia e o crédito têm o nome de cada mês), só do que não foi apagado e de categoria que existe. O que se repete conta uma vez por nome, não cada mês dele. */
const MAX_NOMES = 300, TIPOS_COM_NOME = ['despesa', 'receita', 'retirada'];
const chaveDoNome = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();   /* o espaço a mais já sai ao gravar (texto) */
function nomesUsados(d, config) {
  const tipo = new Map(config.categorias.map((c) => [c.id, c.tipo])), m = new Map();
  const ver = (x, quando, repetido) => {
    const k = chaveDoNome(x.descricao);
    if (!k || x.apagado || !TIPOS_COM_NOME.includes(tipo.get(x.categoria))) return;
    const a = m.get(k), u = !a || quando >= a.quando ? x : a;
    m.set(k, { chave: k, descricao: u.descricao, fornecedor: u.fornecedor, categoria: u.categoria, socio: u.socio, quando: u === x ? quando : a.quando, vezes: (a ? a.vezes : 0) + (repetido ? 0 : 1) });
  };
  /* o que se repete: cada nome dele conta UMA vez — o dos meses guardados (confirmados ou mudados, fora os apagados) e, se nenhum guardado o tem, o do modelo que ainda tem mês pra valer.
     O modelo criado por engano e apagado desde o 1º mês (`ate` antes de `de`, o único mês guardado apagado) não sobra como sugestão (Codex, PR #2801) */
  const visto = new Set();
  for (const l of d.lancamentos) {
    const k = l.recorrente ? l.recorrente + '|' + chaveDoNome(l.descricao) : null, repetido = !!k && visto.has(k);   /* o mês seguinte do mesmo nome não soma, mas é o uso mais recente */
    if (k && !l.apagado) visto.add(k);
    ver(l, l.mes, repetido);
  }
  for (const r of d.recorrentes) if ((r.ate === null || r.ate >= r.de) && !visto.has(r.id + '|' + chaveDoNome(r.descricao))) ver(r, r.de);
  return [...m.values()].sort((a, b) => b.vezes - a.vezes || (a.quando < b.quando ? 1 : a.quando > b.quando ? -1 : 0) || (a.chave < b.chave ? -1 : 1)).slice(0, MAX_NOMES)
    .map((x) => ({ descricao: x.descricao, fornecedor: x.fornecedor, categoria: x.categoria, socio: x.socio, vezes: x.vezes }));
}
function doMes(arq, config, mes) {
  if (!ehMes(mes)) return { ok: false, status: 400, erro: 'mês inválido' };
  const r = ler(arq);
  if (!r.ok) return { ok: false, status: 500, erro: r.erro };
  const d = r.dados;
  const todos = d.lancamentos.filter((l) => l.mes === mes).concat(d.recorrentes.filter((m) => vale(m, mes) && !jaTem(d, m, mes)).map((m) => ocorrencia(m, mes)));
  const ordem = (a, b) => { const x = a.vencimento || '9', y = b.vencimento || '9'; return x < y ? -1 : x > y ? 1 : a.descricao.localeCompare(b.descricao, 'pt-BR') || (a.id < b.id ? -1 : 1); };
  const vivos = todos.filter((l) => !l.apagado).sort(ordem);
  const totais = {}; for (const t of ['despesa', 'receita', 'retirada', 'conferencia', 'imposto', 'guia', 'credito']) totais[t] = { previsto: 0, confirmado: 0 };
  for (const l of vivos) {
    const c = config.categorias.find((x) => x.id === l.categoria);
    if (!c) return { ok: false, status: 500, erro: 'o lançamento "' + l.descricao + '" está numa categoria que não existe na configuração do DRE' };
    totais[c.tipo][l.status] += l.centavos;
  }
  return { ok: true, mes, lancamentos: vivos.map((l) => paraTela(d, l)), apagados: todos.filter((l) => l.apagado).sort(ordem).map((l) => paraTela(d, l)), totais, recorrentes: listaRecorrentes(d, mes), nomes: nomesUsados(d, config) };
}

function agir(arq, config, pedido, quem, agora, guardarArquivo, trancado) {
  const lido = ler(arq);
  if (!lido.ok) return { ok: false, status: 500, erro: lido.erro + ' — nada foi gravado' };
  const d = lido.dados;   /* (acabou de ser lido do disco: mexer aqui não mexe em mais ninguém; só vale se gravar) */
  const ms = new Date(agora == null ? Date.now() : agora).getTime(), em = new Date(ms).toISOString(), por = String(quem || '');
  let l, desfazer = null, tirado = null, pagos = 0;
  try {
    const p = ehObj(pedido) ? pedido : {};
    const semRepetir = (campos) => { if (['imposto', 'guia', 'credito'].includes(config.categorias.find((c) => c.id === campos.categoria).tipo)) recusar('guia e crédito de imposto não se repetem: o valor é outro todo mês'); };
    const guardar = (campos, extra) => {
      if (d.lancamentos.length >= MAX) recusar('este arquivo chegou ao limite de lançamentos', 500);
      const novo = Object.assign({ id: 'L' + (++d.seq), rev: 0 }, campos, { recorrente: null, ocorre: null, criado_em: em, criado_por: por, apagado: null, anexos: [], historico: [] }, extra);
      d.lancamentos.push(novo);
      return novo;
    };
    const anotar = (acao, antes, anexo) => { l.rev += 1; l.historico.push(Object.assign({ em, por, acao }, antes ? { antes } : {}, anexo ? { anexo } : {})); };

    /* a marca de "não tenho boleto nem comprovante": quem tem anexo não a leva. Sem o campo no pedido, fica o que era */
    const marcar = (x, v) => { if (v !== undefined && typeof v !== 'boolean') recusar('lançamento inválido'); const era = x.sem_comprovante === true, fica = v === undefined ? era : v; if (fica && !x.anexos.length) x.sem_comprovante = true; else delete x.sem_comprovante; return era !== (x.sem_comprovante === true); };
    const confirmarPagos = () => {
      const r = l.recorrente && d.recorrentes.find((x) => x.id === l.recorrente); if (!r) recusar('só o que se repete todo mês tem os outros meses pra confirmar');
      if (typeof trancado !== 'function') throw new Error('dre-lancamentos: confirmar os pagos precisa saber que mês está fechado');
      const dia = diaDe(ms), venceu = (v, m) => (v ? v <= dia : m <= dia.slice(0, 7)), fazer = [];
      for (let n = numMes(r.de); n <= numMes(dia.slice(0, 7)); n++) { const m = deNum(n), x = d.lancamentos.find((k) => k.recorrente === r.id && k.ocorre === m);
        if (x ? !x.apagado && x.status === 'previsto' && venceu(x.vencimento, x.mes) : vale(r, m) && venceu(vencimentoDe(r, m), m)) fazer.push({ x, m }); }
      if (!fazer.length) recusar('nenhum mês deste já venceu: não há o que confirmar');
      const t = trancado(fazer.map(({ x, m }) => (x ? x.mes : m))); if (t) recusar(t.erro, t.status);
      const este = l, marca = l.sem_comprovante === true;
      for (const { x, m } of fazer) { l = x; if (!l) { const o = ocorrencia(r, m), campos = {}; for (const k of CAMPOS) campos[k] = o[k]; l = guardar(campos, { recorrente: r.id, ocorre: m }); }
        l.status = 'confirmado'; marcar(l, marca || undefined); anotar('confirmou', { status: 'previsto' }); }
      l = este; pagos = fazer.length;
    };

    if (p.acao === 'criar') {
      if (typeof p.pedido !== 'string' || !/^[\w-]{8,64}$/.test(p.pedido)) recusar('falta o número do pedido — recarregue a tela');
      const ja = d.lancamentos.find((x) => x.pedido === p.pedido);
      if (ja) return { ok: true, igual: true, lancamento: paraTela(d, ja) };
      const campos = conferirDados(p.dados, config, null, ms);
      if (p.repete === true) semRepetir(campos);
      semDobrar(campos, config, p.ciente, null);
      l = guardar(campos, { pedido: p.pedido });
      if (p.repete === true) { l.recorrente = abrirModelo(d, campos, fimDa(p, campos.mes, null)).id; l.ocorre = campos.mes; }
      marcar(l, p.dados.sem_comprovante);
      anotar('criou'); if (p.pagos === true) confirmarPagos();
    } else {
      if (!['mudar', 'status', 'apagar', 'restaurar', 'parar', 'desanexar'].concat(typeof guardarArquivo === 'function' ? ['anexar'] : []).includes(p.acao)) recusar('ação desconhecida');
      const virt = /^(R\d+)@(20\d\d-\d\d)$/.exec(String(p.id || ''));
      if (virt) {
        const r = d.recorrentes.find((x) => x.id === virt[1]);
        if (!r || !ehMes(virt[2]) || !vale(r, virt[2]) || jaTem(d, r, virt[2])) recusar('este lançamento mudou enquanto a tela estava aberta — recarregue', 409);
        if (p.rev !== 0) recusar('recarregue a tela', 409);
        const o = ocorrencia(r, virt[2]); const campos = {}; for (const k of CAMPOS) campos[k] = o[k];
        l = guardar(campos, { recorrente: r.id, ocorre: virt[2] });
      } else {
        l = d.lancamentos.find((x) => x.id === p.id);
        if (!l) recusar('lançamento não encontrado', 404);
        if (p.rev !== l.rev) recusar('outra pessoa mexeu neste lançamento — recarregue a tela', 409);
      }
      if (!!l.apagado !== (p.acao === 'restaurar')) recusar(l.apagado ? 'este lançamento está apagado' : 'este lançamento não está apagado', 409);
      const modelo = l.recorrente ? d.recorrentes.find((x) => x.id === l.recorrente) : null;
      const encerrar = (ate) => { if (modelo && (modelo.ate === null || modelo.ate > ate)) modelo.ate = ate; };

      if (p.acao === 'mudar' || p.acao === 'status') {
        const campos = conferirDados(p.acao === 'mudar' ? p.dados : Object.assign({}, l, { status: p.status }), config, l, ms);
        if (p.acao === 'mudar' && (p.proximos === true || p.repete === true)) semRepetir(campos);
        if (p.acao === 'mudar') semDobrar(campos, config, p.ciente, l);
        const antes = {}; for (const k of CAMPOS) if (campos[k] !== l[k]) antes[k] = l[k];
        if (p.acao === 'mudar' && p.proximos === true) {
          if (!modelo || !vale(modelo, l.ocorre)) recusar('este lançamento não se repete');
          if (campos.mes !== l.ocorre) recusar('pra mudar os próximos meses, deixe o mês de referência como está');
          const ate = fimDa(p, l.ocorre, modelo.ate);
          /* o fim que a tela leu: outro admin pode ter encerrado a série no meio, e o formulário velho a faria voltar (Codex #1554) */
          if (p.ate !== undefined && (p.ate_lido === undefined || (p.ate_lido || null) !== modelo.ate)) recusar('o fim deste que se repete mudou enquanto a tela estava aberta — recarregue', 409);
          if (modelo.trocado_por && (ate === null || ate > modelo.ate)) recusar('este já foi trocado por outro que se repete depois — mude o fim no mais novo');
          if (ate !== modelo.ate) antes.ate = modelo.ate;
          const mesmoVenc = campos.vencimento === vencimentoDe(modelo, l.ocorre);
          if (mesmoVenc && ['categoria', 'socio', 'fornecedor', 'descricao', 'centavos', 'obs'].every((k) => campos[k] === modelo[k])) modelo.ate = ate;
          else {
            const novo = abrirModelo(d, campos, ate);
            if (modelo.trocado_por) novo.trocado_por = modelo.trocado_por;
            modelo.trocado_por = novo.id;
            /* o vencimento que não foi mexido continua o do modelo: o "dia 31" que em fevereiro caiu no 28 volta a ser 31 em março (Codex #1524) */
            if (mesmoVenc) { novo.dia = modelo.dia; novo.desloca = modelo.desloca; }
            encerrar(deNum(numMes(l.ocorre) - 1));
            /* os meses da frente que já viraram lançamento passam pro modelo novo como estão: senão ele os faria nascer de novo */
            for (const x of d.lancamentos) if (x.recorrente === modelo.id && x.ocorre >= l.ocorre) x.recorrente = novo.id;
          }
        } else if (p.acao === 'mudar' && p.repete === true && !modelo) {
          l.recorrente = abrirModelo(d, campos, fimDa(p, campos.mes, null)).id; l.ocorre = campos.mes;
        }
        Object.assign(l, campos);
        if (p.acao === 'mudar' && marcar(l, p.dados.sem_comprovante)) antes.sem_comprovante = l.sem_comprovante !== true;
        anotar(p.acao === 'status' ? (p.status === 'confirmado' ? 'confirmou' : 'voltou pra previsto') : 'mudou', antes);
        if (p.acao === 'mudar' && p.pagos === true) confirmarPagos();
      } else if (p.acao === 'apagar') {
        if (p.parar === true && l.ocorre) encerrar(deNum(numMes(l.ocorre) - 1));   /* este já não conta: o último que se repete é o de trás */
        l.apagado = { em, por };
        anotar('apagou');
      } else if (p.acao === 'restaurar') {
        l.apagado = null;
        anotar('restaurou');
      } else if (p.acao === 'anexar') {
        const x = ehObj(p.anexo) ? p.anexo : {};
        if (!tem(DA.TIPOS, x.tipo)) recusar('diga o que é o anexo: boleto, comprovante, NF ou outro');
        if (!tem(DA.MIMES, x.ext) || !Number.isSafeInteger(x.bytes) || x.bytes <= 0) recusar('anexo inválido');
        if (l.anexos.length >= DA.MAX_POR_LANCAMENTO) recusar('este lançamento já tem ' + DA.MAX_POR_LANCAMENTO + ' anexos');
        const a = { id: 'A' + (++d.seqA), nome: DA.nomeLimpo(x.nome, x.ext), tipo: x.tipo, ext: x.ext, bytes: x.bytes, em, por };
        l.anexos.push(a); marcar(l);
        anotar('anexou', null, a.nome);
        desfazer = guardarArquivo(a.id, a.ext);   /* (o arquivo primeiro; devolve como tirar, se a lista não gravar) */
      } else if (p.acao === 'desanexar') {
        tirado = l.anexos.find((a) => a.id === p.anexo);
        if (!tirado) recusar('esse anexo já não está aqui — recarregue a tela', 409);
        l.anexos = l.anexos.filter((a) => a !== tirado);
        anotar('tirou o anexo', null, tirado.nome);
      } else {
        if (!modelo) recusar('este lançamento não se repete');
        encerrar(l.ocorre);
        anotar('parou de repetir');
      }
    }
    if (!l.rev) throw new Error('dre-lancamentos: ação sem registro no histórico');
  } catch (e) {
    if (e instanceof Recusa) return Object.assign({ ok: false, status: e.status, erro: e.message }, e.duplica ? { duplica: e.duplica } : {});
    if (e && e.anexo) return { ok: false, status: 500, erro: 'não guardou o anexo (' + (e.code || 'erro de disco') + ') — nada foi mudado' };
    throw e;
  }
  try { gravarAtomico(arq, JSON.stringify(d), { sincronizar: true }); } catch (e) {
    if (desfazer) desfazer();
    return { ok: false, status: 500, erro: 'não gravou o lançamento (' + ((e && e.code) || 'erro de disco') + ') — nada foi mudado' };
  }
  return Object.assign({ ok: true, lancamento: paraTela(d, l) }, tirado ? { tirado } : {}, pagos ? { pagos } : {});
}

/* as guias do imposto das vendas de um mês (lib/dre-mes): só a CONFIRMADA troca o estimado */
function guiasDoMes(arq, config, mes) {
  const r = doMes(arq, config, mes);
  if (!r.ok) return { ok: false, erro: r.erro };
  const g = r.lancamentos.filter((l) => config.categorias.find((c) => c.id === l.categoria).tipo === 'imposto');
  return { ok: true, pagas: g.filter((l) => l.status === 'confirmado').map((l) => ({ id: l.id, centavos: l.centavos, anexos: l.anexos.length })), previstas: g.filter((l) => l.status !== 'confirmado').length };
}

/* as guias e os créditos do Lucro Presumido, de todos os meses (lib/dre-conta-imposto › conta): eles não se repetem, então o arquivo já é a lista */
function fiscais(arq) {
  const r = ler(arq);
  return r.ok ? { ok: true, lancamentos: r.dados.lancamentos.filter((l) => !l.apagado && l.categoria.startsWith('fiscal:')).map((l) => ({ categoria: l.categoria, mes: l.mes, centavos: l.centavos, status: l.status })) } : { ok: false, erro: r.erro };
}

/* o anexo de um lançamento, pra baixar (o do lançamento apagado também) */
function acharAnexo(arq, idLancamento, idAnexo) {
  const r = ler(arq);
  if (!r.ok) return { ok: false, status: 500, erro: r.erro };
  const l = r.dados.lancamentos.find((x) => x.id === idLancamento), a = l && l.anexos.find((x) => x.id === idAnexo);
  return a ? { ok: true, anexo: a } : { ok: false, status: 404, erro: 'esse anexo não está mais aqui' };
}

module.exports = { arquivo, ler, doMes, guiasDoMes, fiscais, agir, acharAnexo, STATUS };
