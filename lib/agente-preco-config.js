'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   AGENTES DE PREÇO — A CONFIGURAÇÃO DE CADA EMPRESA (13/12/2026). O desenho inteiro: docs/AGENTES-PRECO.md.

   O dono, 13/12: "criar aí um grupo de 10 agentes para competir com determinados produtos e ver quem tem o maior lucro
   de margem de contribuição no final … definindo uma rentabilidade mínima … sabendo quanto que tem de estoque, definindo
   ali um período para eles, sei lá, tem 100 peças para vender em um mês ou em 6 meses". E logo depois: "já multi-empresa,
   para só ligar CNPJ, ter essa gaiola aí, cada uma aí baseada em Simples Nacional, outra com lucro presumido … Qualquer
   errinho aí gera prejuízo."

   Esta peça lê e CONFERE o arquivo `_agentes-preco.json` da pasta de cache da empresa (a mesma pasta do
   `_config-fiscal.json`). Ligar uma empresa nova = escrever o arquivo dela; nenhum código por empresa.

   A REGRA QUE DEFINE A PEÇA — NA DÚVIDA, DESLIGADO.
     · arquivo ausente → modo `desligado` (é o estado de toda empresa até o dono decidir);
     · arquivo ilegível, campo faltando, número fora da faixa, valor desconhecido → a configuração é RECUSADA inteira e
       o modo efetivo é `desligado`, com a lista dos erros. Nada de "corrigir" sozinho (encostar um número no limite, por
       exemplo): um piso de margem digitado errado e silenciosamente ajustado é exatamente o errinho que dá prejuízo;
     · o PISO de margem não tem padrão: é decisão do dono, por empresa. Sem ele escrito, não liga;
     · o arquivo diz de QUAL empresa ele é (`empresa`): copiar o arquivo da AMB pra pasta da Girassol não liga a Girassol
       com os pisos e a lista de SKUs da AMB;
     · o FREIO: a env `AGENTES_PRECO_DESLIGAR` desliga sem mexer em arquivo — `1`/`todas` desliga todas; uma lista
       (`amb,girassol`, aceita apelido) desliga só essas. Vale na hora, em qualquer modo.

   OS MODOS (do mais seguro pro menos):
     desligado  não roda nada;
     sombra     roda, decide e GRAVA no diário o que faria — não mexe em anúncio nenhum;
     aprovacao  propõe; cada proposta espera o dono aprovar (a tela entra num PR próprio);
     autonomo   executa sozinho o que passar na gaiola (só existe depois que a "mão" de cada ação tiver PR próprio).

   O REGIME TRIBUTÁRIO entra aqui porque muda a conta e as travas: no Simples há o teto de receita (baixar preço e vender
   mais pode empurrar a empresa pra outra faixa ou pra fora do Simples); no Presumido o imposto depende do destino da
   venda (ICMS/DIFAL) e, a partir de 2027, da CBS no lugar do PIS/Cofins — por isso a `folga_imposto_pp` é obrigatória
   lá (pode ser 0, mas tem que ter sido escrita). A alíquota do mês NÃO mora aqui: é a do `_config-fiscal.json`, a mesma
   que o dashboard usa (lib/agente-preco-margem.js).
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');

const ARQUIVO = '_agentes-preco.json';
const MODOS = ['desligado', 'sombra', 'aprovacao', 'autonomo'];
const REGIMES = ['simples', 'presumido'];
const CANAIS = ['mercado_livre', 'shopee'];
/* a única ação que a gaiola sabe julgar hoje. Promoção, campanha e Ads entram cada uma com o PR delas — com as regras
   delas na gaiola — e só então passam a ser aceitas aqui. Ação desconhecida no arquivo = configuração recusada. */
const ACOES = ['preco'];
const ESTRATEGIAS = ['controle', 'cobertura'];

/* padrões só do que é TRAVA DE SEGURANÇA (quanto mexer, com que frequência). O que é NEGÓCIO (piso, SKUs, regime) não
   tem padrão. Cada faixa é a do que faz sentido; fora dela o arquivo é recusado, nunca encostado no limite. */
const PADROES = { variacao_max_pct: 5, intervalo_min_horas: 24, acoes_max_dia: 20, limiar_teto_pct: 90, folga_imposto_pp_simples: 0 };
const FAIXAS = {
  piso_margem_pct: [0, 90],
  piso_margem_rs: [0, 100000],
  piso_pos_ads_pct: [0, 90],
  folga_imposto_pp: [0, 30],
  variacao_max_pct: [0.5, 15],
  intervalo_min_horas: [1, 24 * 14],   /* até 14 dias: o diário que a gaiola lê pra isso é o do mês corrente + o anterior */
  acoes_max_dia: [1, 500],
  teto_receita_mes: [1, 1e9],
  limiar_teto_pct: [50, 100],
  prazo_dias: [1, 730],
};

function _canon(id) {
  try { return require('./empresas').canonico(id) || null; } catch (e) { return null; }
}

function _num(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }

function _faixa(nome, v, erros, obrigatorio) {
  if (v === undefined || v === null) { if (obrigatorio) erros.push(nome + ': obrigatório e não foi escrito'); return null; }
  const n = _num(v);
  if (n == null) { erros.push(nome + ': tem que ser número (veio ' + JSON.stringify(v) + ')'); return null; }
  const [min, max] = FAIXAS[nome];
  if (n < min || n > max) { erros.push(nome + ': ' + n + ' está fora da faixa aceita (' + min + ' a ' + max + ')'); return null; }
  return n;
}

function _listaDe(nome, v, permitidos, padrao, erros) {
  if (v === undefined) return padrao.slice();
  if (!Array.isArray(v) || !v.length) { erros.push(nome + ': tem que ser uma lista com pelo menos um item'); return null; }
  const out = [];
  for (const x of v) {
    if (typeof x !== 'string' || !permitidos.includes(x)) { erros.push(nome + ': "' + x + '" não é um valor conhecido (aceitos: ' + permitidos.join(', ') + ')'); continue; }
    if (!out.includes(x)) out.push(x);
  }
  return out;
}

/** Confere a configuração crua de UMA empresa. Devolve { ok, cfg, erros }. `ok:false` = configuração recusada. */
function validar(bruto, opcoes) {
  const empresa = opcoes && opcoes.empresa;
  const erros = [];
  if (bruto === undefined || bruto === null) return { ok: true, cfg: { modo: 'desligado' }, erros, origem: 'ausente' };
  if (typeof bruto !== 'object' || Array.isArray(bruto)) return { ok: false, cfg: null, erros: ['o arquivo não é um objeto JSON'] };

  const modo = bruto.modo;
  if (!MODOS.includes(modo)) return { ok: false, cfg: null, erros: ['modo: "' + modo + '" não é um modo conhecido (aceitos: ' + MODOS.join(', ') + ')'] };
  if (modo === 'desligado') {
    /* 25/12: a margem mínima vale na aba Margem (só mostra) antes de qualquer agente ligar. Os dois números, da empresa certa — senão, nenhum */
    const cfg0 = { modo: 'desligado' }, e0 = [], p = _faixa('piso_margem_pct', bruto.piso_margem_pct, e0, true), r = _faixa('piso_margem_rs', bruto.piso_margem_rs, e0, true);
    if (!e0.length && _canon(bruto.empresa) && _canon(bruto.empresa) === _canon(empresa)) { cfg0.piso_margem_pct = p; cfg0.piso_margem_rs = r; }
    return { ok: true, cfg: cfg0, erros };
  }

  const cfg = { modo };

  /* de quem é o arquivo — pelo id canônico dos dois lados (`amb` e `ambtotal` são a mesma empresa) */
  const dono = _canon(bruto.empresa), aqui = _canon(empresa);
  if (!bruto.empresa) erros.push('empresa: o arquivo tem que dizer de qual empresa ele é');
  else if (!dono) erros.push('empresa: "' + bruto.empresa + '" não é uma empresa do contrato');
  else if (!aqui || dono !== aqui) erros.push('empresa: o arquivo é da "' + bruto.empresa + '", mas está na pasta da "' + empresa + '"');
  cfg.empresa = dono || null;

  if (!REGIMES.includes(bruto.regime)) erros.push('regime: tem que ser ' + REGIMES.join(' ou ') + ' (veio ' + JSON.stringify(bruto.regime) + ')');
  cfg.regime = bruto.regime;

  cfg.piso_margem_pct = _faixa('piso_margem_pct', bruto.piso_margem_pct, erros, true);
  cfg.piso_margem_rs = _faixa('piso_margem_rs', bruto.piso_margem_rs, erros, true);
  cfg.piso_pos_ads_pct = _faixa('piso_pos_ads_pct', bruto.piso_pos_ads_pct, erros, false);

  if (bruto.regime === 'presumido') cfg.folga_imposto_pp = _faixa('folga_imposto_pp', bruto.folga_imposto_pp, erros, true);
  else cfg.folga_imposto_pp = bruto.folga_imposto_pp === undefined ? PADROES.folga_imposto_pp_simples : _faixa('folga_imposto_pp', bruto.folga_imposto_pp, erros, true);

  if (bruto.teto_receita_mes !== undefined) {
    if (bruto.regime !== 'simples') erros.push('teto_receita_mes: o teto de receita é trava do Simples — no ' + bruto.regime + ' ele não vale (tire do arquivo)');
    else cfg.teto_receita_mes = _faixa('teto_receita_mes', bruto.teto_receita_mes, erros, true);
  }
  if (cfg.teto_receita_mes != null) cfg.limiar_teto_pct = bruto.limiar_teto_pct === undefined ? PADROES.limiar_teto_pct : _faixa('limiar_teto_pct', bruto.limiar_teto_pct, erros, true);

  for (const k of ['variacao_max_pct', 'intervalo_min_horas', 'acoes_max_dia']) cfg[k] = bruto[k] === undefined ? PADROES[k] : _faixa(k, bruto[k], erros, true);
  if (cfg.acoes_max_dia != null && !Number.isInteger(cfg.acoes_max_dia)) erros.push('acoes_max_dia: tem que ser número inteiro');

  /* a LISTA BRANCA: o agente só encosta nos SKUs escritos aqui */
  if (!Array.isArray(bruto.skus) || !bruto.skus.length) erros.push('skus: a lista de SKUs que o agente pode tocar é obrigatória e não pode ser vazia');
  else {
    cfg.skus = [];
    for (const s of bruto.skus) {
      if (typeof s !== 'string' || !s.trim()) { erros.push('skus: item vazio ou que não é texto (' + JSON.stringify(s) + ')'); continue; }
      if (!cfg.skus.includes(s.trim())) cfg.skus.push(s.trim());
    }
  }

  cfg.canais = _listaDe('canais', bruto.canais, CANAIS, ['mercado_livre'], erros);
  cfg.acoes = _listaDe('acoes', bruto.acoes, ACOES, ['preco'], erros);
  cfg.estrategia = bruto.estrategia === undefined ? 'cobertura' : bruto.estrategia;
  if (!ESTRATEGIAS.includes(cfg.estrategia)) erros.push('estrategia: "' + cfg.estrategia + '" não é conhecida (aceitas: ' + ESTRATEGIAS.join(', ') + ')');

  /* o prazo pra vender o estoque ("100 peças em um mês ou em 6 meses"): um padrão e, se quiser, por SKU */
  cfg.prazo_dias_padrao = bruto.prazo_dias_padrao === undefined ? null : _faixa('prazo_dias', bruto.prazo_dias_padrao, erros, true);
  cfg.prazo_por_sku = {};
  if (bruto.prazo_por_sku !== undefined) {
    if (!bruto.prazo_por_sku || typeof bruto.prazo_por_sku !== 'object' || Array.isArray(bruto.prazo_por_sku)) erros.push('prazo_por_sku: tem que ser um objeto { "SKU": dias }');
    else for (const [sku, d] of Object.entries(bruto.prazo_por_sku)) {
      const n = _faixa('prazo_dias', d, erros, true);
      if (n != null) cfg.prazo_por_sku[sku.trim()] = n;
      if (cfg.skus && !cfg.skus.includes(sku.trim())) erros.push('prazo_por_sku: "' + sku + '" não está na lista de skus');
    }
  }
  if (cfg.estrategia === 'cobertura' && cfg.prazo_dias_padrao == null && cfg.skus && cfg.skus.some((s) => cfg.prazo_por_sku[s] == null)) {
    erros.push('prazo: a estratégia cobertura precisa do prazo de cada SKU (prazo_dias_padrao, ou prazo_por_sku pra todos)');
  }

  /* campo que a peça não conhece = recusa (erro de digitação num nome de trava faria a trava cair no padrão em silêncio) */
  const conhecidos = new Set(['modo', 'empresa', 'regime', 'piso_margem_pct', 'piso_margem_rs', 'piso_pos_ads_pct', 'folga_imposto_pp',
    'teto_receita_mes', 'limiar_teto_pct', 'variacao_max_pct', 'intervalo_min_horas', 'acoes_max_dia', 'skus', 'canais', 'acoes',
    'estrategia', 'prazo_dias_padrao', 'prazo_por_sku', '_nota']);
  for (const k of Object.keys(bruto)) if (!conhecidos.has(k)) erros.push(k + ': campo desconhecido (erro de digitação? a trava com o nome certo ficaria no padrão)');

  return { ok: erros.length === 0, cfg: erros.length ? null : cfg, erros };
}

/** O freio pela env: `1`/`todas`/`true` desliga todas; uma lista desliga as citadas (aceita apelido). */
function freado(empresa, env) {
  const v = String((env || process.env).AGENTES_PRECO_DESLIGAR || '').trim().toLowerCase();
  if (!v) return false;
  if (['1', 'true', 'sim', 'todas', 'todos', '*'].includes(v)) return true;
  const aqui = _canon(empresa) || String(empresa || '').toLowerCase();
  return v.split(',').map((s) => s.trim()).filter(Boolean).some((x) => x === aqui || _canon(x) === aqui);
}

/** Lê e confere o arquivo da empresa. Devolve { ok, cfg, erros, modo_efetivo, desligado_por }. Nunca lança. */
function carregar(dir, opcoes) {
  const o = opcoes || {};
  const arq = path.join(String(dir || ''), ARQUIVO);
  let bruto = null, origem = 'ausente';
  try {
    if (fs.existsSync(arq)) { origem = 'arquivo'; bruto = JSON.parse(fs.readFileSync(arq, 'utf8')); }
  } catch (e) {
    return { ok: false, cfg: null, erros: ['o arquivo ' + ARQUIVO + ' não pôde ser lido (' + (e.message || e) + ')'], modo_efetivo: 'desligado', desligado_por: 'arquivo ilegível', origem: 'arquivo' };
  }
  const v = validar(bruto, { empresa: o.empresa });
  let modo = v.ok ? v.cfg.modo : 'desligado';
  let por = v.ok ? (modo === 'desligado' ? (origem === 'ausente' ? 'sem configuração' : 'modo desligado no arquivo') : null) : 'configuração recusada';
  if (modo !== 'desligado' && freado(o.empresa, o.env)) { modo = 'desligado'; por = 'freio AGENTES_PRECO_DESLIGAR'; }
  return { ok: v.ok, cfg: v.cfg, erros: v.erros, modo_efetivo: modo, desligado_por: por, origem };
}

/** Grava a margem mínima da empresa (a tela dos agentes, 25/12) sem mexer no resto: não liga agente nenhum. Lança se o número ou o arquivo não servem. */
function gravarMinima(dir, o) {
  const arq = path.join(dir, ARQUIVO), erros = [], pct = _faixa('piso_margem_pct', o.pct, erros, true), rs = _faixa('piso_margem_rs', o.rs, erros, true), dono = _canon(o.empresa);
  if (!dono) erros.push('empresa desconhecida');
  if (erros.length) throw new Error(erros.join('; '));
  let atual = { modo: 'desligado', empresa: dono };
  if (fs.existsSync(arq)) { try { atual = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { throw new Error('o arquivo da configuração está ilegível: não gravei por cima'); }
    if (!validar(atual, { empresa: o.empresa }).ok) throw new Error('a configuração dos agentes tem erro: não gravei por cima'); }
  const novo = Object.assign({}, atual, { empresa: atual.empresa || dono, piso_margem_pct: pct, piso_margem_rs: rs }), v = validar(novo, { empresa: o.empresa });
  if (!v.ok || v.cfg.piso_margem_pct !== pct) throw new Error('a configuração dos agentes não é desta empresa: não gravei');
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(arq + '.tmp', JSON.stringify(novo, null, 1)); fs.renameSync(arq + '.tmp', arq);
  return { piso_margem_pct: pct, piso_margem_rs: rs };
}

module.exports = { gravarMinima, carregar, validar, freado, ARQUIVO, MODOS, REGIMES, CANAIS, ACOES, ESTRATEGIAS, PADROES, FAIXAS };
