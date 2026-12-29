'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   AGENTES DE PREÇO — O DIÁRIO (13/12/2026). Desenho: docs/AGENTES-PRECO.md.

   Cada proposta julgada vira UMA linha no diário da empresa — o que o agente viu, o que propôs, o que a gaiola decidiu e
   o que aconteceu de fato. É dele que saem: a sombra (o dono lê o que o agente TERIA feito), a frequência (a gaiola
   conta as mudanças recentes daqui), o placar da liga e a auditoria quando algo der errado.

   ONDE: `<pasta de cache da empresa>/agentes-preco/diario-AAAA-MM.jsonl` — uma linha JSON por decisão, um arquivo por mês
   (o mês de São Paulo). Só acrescenta; nunca reescreve.

   A REGRA QUE DEFINE A PEÇA — NENHUM EFEITO SEM REGISTRO.
     · gravar falhou → o erro SOBE; quem roda a rodada para ali (lib/agente-preco-rodada.js). Agente que mexe em preço
       sem deixar rastro é o pior caso possível;
     · só entram os campos conhecidos (lista abaixo) — nada de cliente, pedido ou credencial vai pro diário;
     · a leitura tolera a última linha cortada (processo morto no meio da escrita): ela é contada como ilegível e
       devolvida no total, nunca some calada nem derruba a leitura.
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');

const PASTA = 'agentes-preco';
const DECISOES = ['nada', 'recusar', 'adiar', 'sombra', 'aprovar', 'executar'];
/* o que aconteceu com o anúncio por causa desta linha */
const EFEITOS = ['nenhum', 'simulada', 'pendente_aprovacao', 'executada', 'falhou'];
const CAMPOS = ['em', 'empresa', 'estrategia', 'sku', 'canal', 'anuncio', 'acao', 'preco_atual', 'preco_novo', 'decisao', 'codigo',
  'motivo', 'motivo_estrategia', 'detalhes', 'margem', 'efeito', 'erro', 'rodada'];
const TETO_LINHA = 16 * 1024;

function diaSP(agora) { return new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); }
function mesSP(agora) { return diaSP(agora).slice(0, 7); }
function arquivoDoMes(dir, mes) { return path.join(String(dir || ''), PASTA, 'diario-' + mes + '.jsonl'); }

/* Codex #1294: processo morto no meio da escrita deixa a última linha SEM a quebra. Acrescentar direto colaria a decisão
   nova no pedaço cortado — a linha nova ficaria ilegível e a rodada contaria como registrada uma decisão que não se lê
   de volta. Aqui: se o arquivo não termina em quebra de linha, a nova entra numa linha própria; o pedaço cortado fica
   onde está, sozinho, e segue contado como ilegível (o sinal de que algo morreu no meio não some). */
function _terminaSemQuebra(arq) {
  let fd;
  try { fd = fs.openSync(arq, 'r'); } catch (e) { if (e && e.code === 'ENOENT') return false; throw e; }
  try {
    const tam = fs.fstatSync(fd).size;
    if (!tam) return false;
    const b = Buffer.alloc(1);
    fs.readSync(fd, b, 0, 1, tam - 1);
    return b[0] !== 0x0a;
  } finally { fs.closeSync(fd); }
}

/** Acrescenta uma linha. Lança se a entrada for inválida ou se o disco recusar — quem chama para a rodada. */
function registrar(dir, entrada, opcoes) {
  const agora = (opcoes && typeof opcoes.agora === 'number') ? opcoes.agora : Date.now();
  const e = entrada || {};
  if (!DECISOES.includes(e.decisao)) throw new Error('diário: decisão desconhecida "' + e.decisao + '"');
  if (!EFEITOS.includes(e.efeito)) throw new Error('diário: efeito desconhecido "' + e.efeito + '"');
  if (!e.empresa || !e.codigo) throw new Error('diário: entrada sem empresa ou sem código');
  const linha = { em: new Date(agora).toISOString() };
  for (const k of CAMPOS) if (k !== 'em' && e[k] !== undefined) linha[k] = e[k];
  if (!_linhaServe(linha)) throw new Error('diário: mudança sem dizer em qual anúncio');   /* a mesma régua da leitura: o que não se lê de volta não é gravado */
  let txt = JSON.stringify(linha);
  if (txt.length > TETO_LINHA) {   /* motivo de IA enorme não pode inchar o diário: corta os textos, mantém os números */
    for (const k of ['motivo_estrategia', 'detalhes', 'erro']) if (linha[k] !== undefined) linha[k] = String(typeof linha[k] === 'string' ? linha[k] : JSON.stringify(linha[k])).slice(0, 2000) + '…';
    txt = JSON.stringify(linha);
  }
  const arq = arquivoDoMes(dir, mesSP(agora));
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  fs.appendFileSync(arq, (_terminaSemQuebra(arq) ? '\n' : '') + txt + '\n');
  return linha;
}

/* 28/12 (Codex A146): a linha que serve — a data e o efeito dizem se ela conta no intervalo e no teto do dia, e a mudança diz em qual anúncio. Um objeto
   vazio, uma lista ou uma mudança sem data entravam como lidos: o teto do dia era contado a menos e os outros anúncios usavam a folga */
function _linhaServe(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
  if (typeof o.em !== 'string' || !isFinite(Date.parse(o.em)) || !EFEITOS.includes(o.efeito)) return false;
  return !['executada', 'simulada'].includes(o.efeito) || (o.anuncio != null && String(o.anuncio).trim() !== '');
}

/** Lê um mês. Devolve { entradas, ilegiveis }. Mês sem arquivo = nenhuma entrada (não é erro). */
function lerMes(dir, mes) {
  const arq = arquivoDoMes(dir, mes);
  let txt = '';
  try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return { entradas: [], ilegiveis: 0 }; throw e; }
  const entradas = [];
  let ilegiveis = 0;
  for (const l of txt.split('\n')) {
    if (!l.trim()) continue;
    try { const o = JSON.parse(l); if (_linhaServe(o)) entradas.push(o); else ilegiveis++; } catch (e) { ilegiveis++; }
  }
  return { entradas, ilegiveis };
}

/** As linhas recentes que CONTAM como mudança no anúncio (feita ou simulada), do mês corrente e do anterior.
    Devolve { historico, acoes_hoje, ilegiveis }. Erro de disco que não seja "não existe" SOBE: a gaiola não pode
    julgar frequência com um diário que ela não conseguiu ler. */
function recentes(dir, opcoes) {
  const agora = (opcoes && typeof opcoes.agora === 'number') ? opcoes.agora : Date.now();
  const contam = (opcoes && opcoes.efeitos) || ['executada', 'simulada'];
  const mesAtual = mesSP(agora);
  const inicioMes = Date.parse(mesAtual + '-01T12:00:00Z');
  const mesAnterior = mesSP(inicioMes - 20 * 24 * 3600 * 1000);
  const hoje = diaSP(agora);
  const historico = [];
  let ilegiveis = 0, acoesHoje = 0;
  for (const mes of [mesAnterior, mesAtual]) {
    const r = lerMes(dir, mes);
    ilegiveis += r.ilegiveis;
    for (const e of r.entradas) {
      if (!contam.includes(e.efeito)) continue;
      historico.push({ anuncio: e.anuncio, em: e.em, efeito: e.efeito, sku: e.sku });
      if (typeof e.em === 'string' && isFinite(Date.parse(e.em)) && diaSP(Date.parse(e.em)) === hoje) acoesHoje++;
    }
  }
  return { historico, acoes_hoje: acoesHoje, ilegiveis };
}

/** A ÚLTIMA mudança (feita ou simulada) de cada anúncio em TODOS os meses do diário — só pra ORDENAR a rodada (Codex #1298:
    a janela de 2 meses de `recentes` esquecia o anúncio mexido há mais tempo e o igualava ao nunca mexido). Devolve
    { ultima: {anuncio → ms}, ilegiveis }. Erro de disco que não seja "não existe" SOBE. */
function ultimasMudancas(dir, opcoes) {
  const contam = (opcoes && opcoes.efeitos) || ['executada', 'simulada'];
  let nomes = [];
  try { nomes = fs.readdirSync(path.join(String(dir || ''), PASTA)); } catch (e) { if (e && e.code === 'ENOENT') return { ultima: {}, ilegiveis: 0 }; throw e; }
  const ultima = {};
  let ilegiveis = 0;
  for (const n of nomes.sort()) {
    const m = /^diario-(\d{4}-\d{2})\.jsonl$/.exec(n);
    if (!m) continue;
    const r = lerMes(dir, m[1]);
    ilegiveis += r.ilegiveis;
    for (const e of r.entradas) {
      if (!contam.includes(e.efeito) || e.anuncio == null) continue;
      const t = Date.parse(e.em);
      if (Number.isFinite(t) && !(ultima[String(e.anuncio)] >= t)) ultima[String(e.anuncio)] = t;
    }
  }
  return { ultima, ilegiveis };
}

module.exports = { registrar, lerMes, recentes, ultimasMudancas, arquivoDoMes, diaSP, mesSP, DECISOES, EFEITOS, PASTA };
