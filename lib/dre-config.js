'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/dre-config.js — A CONFIGURAÇÃO DO DRE DE CADA EMPRESA (23/12/2026 — passo D1 de docs/NORTE-DRE.md)

   O dono: "Faz uma 1a configuração cada empresa, marca qual o regime tributário". E, no D0 (23/12): as categorias começam pelas do
   Jodda e são editáveis; o saque de sócio sai separado por sócio.

   O que se guarda, num arquivo por empresa (na pasta de cache dela, que entra no backup):
     regimes     [{ regime: 'simples'|'presumido', de: 'AAAA-MM' }]   cada um vale do mês dele até começar o próximo (a Girassol:
                 Simples até 12/2026, Presumido a partir de 01/2027 — dois regimes, com datas)
     tributos    [{ id, nome, base, presuncao, percentual, periodo, de, ate }]   os do Lucro Presumido
                   base: 'receita' (percentual sobre a venda) · 'lucro_presumido' (percentual sobre a presunção da receita) ·
                         'guia' (sem conta: só entra pelo valor da guia — o ICMS com débito − crédito, por exemplo)
                   percentual null = a contabilidade ainda não informou → pendência, nunca zero
     categorias  [{ id, nome, tipo: 'despesa'|'receita'|'retirada'|'conferencia'|'imposto', contabil, ativa }]
                 conferencia = o gasto que o sistema JÁ conta, no pedido ou nas cobranças do marketplace: o motoboy do Flex (o dono, 23/12: "nos pedidos no dashboard já
                 desconta pra calcular a margem de lucro.. aí depois eu pago o motoboy quinzenalmente … pra não descontar duas vezes").
                 O pagamento é lançado (com o recibo) pra comparar com o contado (lib/dre-ja-contado avisa quem ia pôr em despesa); não é despesa e não soma com elas
                 imposto = a guia do Simples (DAS), uma categoria só: a paga TROCA o imposto estimado do mês (lib/dre-mes, D5); não é despesa a mais
     socios      [{ id, nome, ativo }]

   NENHUM PERCENTUAL MORA AQUI (o norte: "Regra fiscal não mora no código"): sem configuração, `regimeDoMes` responde "configure".
   A alíquota do Simples continua onde está (o _config-fiscal.json, que o dashboard usa) — aqui não há cópia dela.
   Categoria e sócio não se apagam, se DESATIVAM: o lançamento antigo (D2) aponta pro id. Quem salva manda a `revisao` que leu:
   se outro admin salvou no meio, 409 — ninguém apaga o que o outro acabou de pôr.
   O arquivo que não lê NUNCA vira o padrão calado: ler responde o erro, e salvar recusa.

   arquivo(CACHE_DIR)                                   → o caminho
   ler(arquivo)                                         → { ok:true, configurado, revisao, config, mudou_em, mudou_por } | { ok:false, erro }
   salvar(arquivo, { revisao, config }, quem, agora)    → o mesmo de ler | { ok:false, status, erro }
   regimeDoMes(config, 'AAAA-MM')                       → { ok:true, regime, de } | { ok:false, configure:true, erro }
   tributosDoMes(config, 'AAAA-MM')                     → os tributos que valem no mês (só no Presumido)
   pendencias(config, 'AAAA-MM', jaVem?)                → [texto] o que falta pra o DRE daquele mês e do seguinte
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');

const REGIMES = Object.freeze({ simples: 'Simples Nacional', presumido: 'Lucro Presumido' });
const BASES = Object.freeze({ receita: 'sobre a receita', lucro_presumido: 'sobre o lucro', guia: 'só pela guia' });
const PERIODOS = Object.freeze({ mensal: 'mensal', trimestral: 'trimestral' });
const TIPOS = Object.freeze({ despesa: 'Despesa', receita: 'Receita', retirada: 'Retirada de sócio', conferencia: 'Já contada pelo sistema', imposto: 'Guia do imposto das vendas' });
const RETIRADA = 'retirada-de-lucro';
/* as categorias em uso no Jodda da AMBTotal (docs/NORTE-DRE.md, "O lançamento") + uma de receita; e (23/12, o dono: "ó como eles
   categorizam, veja o q vale ou não a pena pra gente") as do padrão de lá que são gasto lançado à mão. FICARAM DE FORA, porque o DRE já
   traz o número de outro lugar e lançar contaria duas vezes: Publicidade Online (ADS), Comissões de Vendas, Devoluções e Reembolsos,
   Estornos e Chargebacks (vêm dos marketplaces, D4). O Simples Nacional / DAS entra como GUIA (tipo imposto, D5), nunca como despesa. Depreciação é conta da contabilidade.
   Quem já salvou a configuração não ganha nada calado: a tela oferece as que faltam (o botão "Sugeridas"). */
const CATEGORIAS = Object.freeze([
  ['aluguel', 'Aluguel', 'despesa'], ['honorarios-contabeis', 'Honorários Contábeis', 'despesa'],
  ['licencas-e-assinaturas-saas', 'Licenças e Assinaturas SaaS', 'despesa'], ['sistemas-e-software', 'Sistemas e Software', 'despesa'],
  ['telefone-e-internet', 'Telefone e Internet', 'despesa'], ['frete-e-logistica', 'Frete e Logística', 'despesa'],
  ['combustivel-e-transporte', 'Combustível e Transporte', 'despesa'], ['impostos-e-taxas', 'Impostos e Taxas', 'despesa'],
  ['prestacao-de-servicos', 'Prestação de Serviços', 'despesa'], ['outras-despesas-operacionais', 'Outras Despesas Operacionais', 'despesa'],
  ['folha-de-pagamento', 'Folha de Pagamento', 'despesa'], ['encargos-sociais-inss-fgts', 'Encargos Sociais (INSS/FGTS)', 'despesa'],
  ['13o-salario', '13º Salário', 'despesa'], ['ferias', 'Férias', 'despesa'], ['bonus-e-premiacoes', 'Bônus e Premiações', 'despesa'],
  ['pensao-alimenticia-funcionario', 'Pensão Alimentícia (Funcionário)', 'despesa'], ['pro-labore', 'Pró-labore', 'despesa'], ['vale-transporte', 'Vale Transporte', 'despesa'],
  ['vale-refeicao-alimentacao', 'Vale Refeição / Alimentação', 'despesa'], ['plano-de-saude', 'Plano de Saúde', 'despesa'],
  ['energia-eletrica', 'Energia Elétrica', 'despesa'], ['agua-e-saneamento', 'Água e Saneamento', 'despesa'],
  ['embalagens-insumos-e-materiais', 'Embalagens, Insumos e Materiais', 'despesa'], ['manutencao-e-reparos', 'Manutenção e Reparos', 'despesa'],
  ['limpeza-e-faxina', 'Limpeza e Faxina', 'despesa'], ['seguros', 'Seguros', 'despesa'],
  ['material-de-escritorio', 'Material de Escritório', 'despesa'], ['honorarios-juridicos', 'Honorários Jurídicos', 'despesa'],
  ['consultoria-e-assessoria', 'Consultoria e Assessoria', 'despesa'], ['marketing-e-publicidade', 'Marketing e Publicidade', 'despesa'],
  ['juros-e-encargos-financeiros', 'Juros e Encargos Financeiros', 'despesa'], ['iof-e-tarifas-bancarias', 'IOF e Tarifas Bancárias', 'despesa'],
  ['iptu', 'IPTU', 'despesa'], ['licenciamento-e-alvaras', 'Licenciamento e Alvarás', 'despesa'],
  ['multas-e-penalidades', 'Multas e Penalidades', 'despesa'], ['viagens-e-representacao', 'Viagens e Representação', 'despesa'],
  ['motoboy-flex', 'Motoboy (Flex)', 'conferencia'], ['cobrancas-dos-marketplaces', 'Cobranças dos Marketplaces', 'conferencia'],
  ['simples-nacional-das', 'Simples Nacional (DAS)', 'imposto'],
  ['outras-receitas', 'Outras Receitas', 'receita'], [RETIRADA, 'Retirada de Lucro', 'retirada'],
]);
const LIMITES = Object.freeze({ regimes: 20, tributos: 60, categorias: 100, socios: 20 });

const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'dre-config.json');
const padrao = () => ({ regimes: [], tributos: [], categorias: CATEGORIAS.map(([id, nome, tipo]) => ({ id, nome, tipo, contabil: '', ativa: true })), socios: [] });
const ehMes = (m) => typeof m === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const mesBR = (m) => m.slice(5) + '/' + m.slice(0, 4);
const mesSeguinte = (m) => { const a = +m.slice(0, 4), n = +m.slice(5); return n === 12 ? (a + 1) + '-01' : a + '-' + String(n + 1).padStart(2, '0'); };
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const chaveNome = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ID = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;

class Recusa extends Error {}
const recusar = (m) => { throw new Recusa(m); };

function texto(v, onde, max, vazioPode) {
  if (v == null && vazioPode) return '';
  if (typeof v !== 'string') recusar(onde + ': tem que ser texto');
  const t = v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t && !vazioPode) recusar(onde + ': falta o nome');
  if (t.length > max) recusar(onde + ': até ' + max + ' letras');
  return t;
}
/* o percentual: null/'' = ainda não informado (pendência). Zero é aceito: é o que se escreve num tributo zerado de verdade */
function porcento(v, onde) {
  if (v == null || v === '') return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) recusar(onde + ': de 0 a 100');
  return v;
}
function novoId(nome, usados) {
  const base = chaveNome(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '') || 'item';
  let id = base;
  for (let n = 2; usados.has(id); n++) id = base + '-' + n;
  return id;
}
/* uma lista com id: o item sem id é novo (o id nasce aqui, do nome — nunca de quem manda) e o que tem id tem que ser um que existe.
   `existentes` null = a leitura do arquivo (todos já têm id) */
function comIds(lista, rotulo, max, existentes, montar) {
  if (!Array.isArray(lista)) recusar(rotulo + ': lista inválida');
  if (lista.length > max) recusar(rotulo + ': no máximo ' + max);
  const usados = new Set(existentes || []), vistos = new Set(), nomes = new Set();
  return lista.map((x, i) => {
    const onde = rotulo + ', linha ' + (i + 1);
    if (!ehObj(x)) recusar(onde + ': inválida');
    const item = montar(x, onde);
    if (!item.repete) {
      const c = chaveNome(item.nome);
      if (nomes.has(c)) recusar(onde + ': "' + item.nome + '" está repetido');
      nomes.add(c);
    }
    delete item.repete;
    let id = x.id;
    if (existentes) {
      if (id == null || id === '') { id = novoId(item.nome, usados); usados.add(id); }
      else if (typeof id !== 'string' || !existentes.has(id)) recusar(onde + ': item desconhecido — recarregue a tela');
    } else if (typeof id !== 'string' || !ID.test(id)) recusar(onde + ': id inválido');
    if (vistos.has(id)) recusar(onde + ': repetida');
    vistos.add(id);
    return Object.assign({ id }, item);
  });
}
const ligado = (v, onde) => { if (typeof v !== 'boolean') recusar(onde + ': só ativo ou inativo'); return v; };

/* confere a configuração INTEIRA. `antes`: a que está gravada (salvar) — null na leitura do arquivo (tudo já tem id) */
function conferir(c, antes) {
  if (!ehObj(c)) recusar('configuração inválida');
  const ids = (k) => (antes ? new Set(antes[k].map((x) => x.id)) : null);

  if (!Array.isArray(c.regimes)) recusar('Regime: lista inválida');
  if (c.regimes.length > LIMITES.regimes) recusar('Regime: no máximo ' + LIMITES.regimes);
  const regimes = c.regimes.map((r, i) => {
    const onde = 'Regime, linha ' + (i + 1);
    if (!ehObj(r) || typeof r.regime !== 'string' || !tem(REGIMES, r.regime)) recusar(onde + ': escolha o regime');
    if (!ehMes(r.de)) recusar(onde + ': diga a partir de que mês');
    return { regime: r.regime, de: r.de };
  }).sort((a, b) => (a.de < b.de ? -1 : a.de > b.de ? 1 : 0));
  regimes.forEach((r, i) => { if (i && regimes[i - 1].de === r.de) recusar('Regime: dois começando em ' + mesBR(r.de)); });

  const tributos = comIds(c.tributos, 'Tributo', LIMITES.tributos, ids('tributos'), (t, onde) => {
    const nome = texto(t.nome, onde, 60);
    const o = onde + ' (' + nome + ')';
    if (typeof t.base !== 'string' || !tem(BASES, t.base)) recusar(o + ': escolha sobre o que ele é cobrado');
    if (typeof t.periodo !== 'string' || !tem(PERIODOS, t.periodo)) recusar(o + ': mensal ou trimestral?');
    if (!ehMes(t.de)) recusar(o + ': diga a partir de que mês');
    const ate = t.ate == null || t.ate === '' ? null : t.ate;
    if (ate !== null && !ehMes(ate)) recusar(o + ': o mês final é inválido');
    if (ate !== null && ate < t.de) recusar(o + ': termina antes de começar');
    /* o que não se usa na base escolhida não fica guardado (um percentual esquecido numa linha "só pela guia" confundiria depois) */
    return { nome, base: t.base, presuncao: t.base === 'lucro_presumido' ? porcento(t.presuncao, o + ', presunção') : null,
      percentual: t.base === 'guia' ? null : porcento(t.percentual, o + ', percentual'), periodo: t.periodo, de: t.de, ate, repete: true };
  });
  /* o mesmo tributo pode ter duas linhas (o percentual mudou em tal mês), mas não duas valendo no mesmo mês: contaria em dobro */
  tributos.forEach((a, i) => tributos.slice(i + 1).forEach((b) => {
    if (chaveNome(a.nome) === chaveNome(b.nome) && a.de <= (b.ate || '9999-12') && b.de <= (a.ate || '9999-12')) {
      recusar('Tributo: "' + a.nome + '" tem duas linhas valendo em ' + mesBR(a.de > b.de ? a.de : b.de) + ' — ponha o mês final na antiga');
    }
  }));

  const categorias = comIds(c.categorias, 'Categoria', LIMITES.categorias, ids('categorias'), (k, onde) => {
    if (typeof k.tipo !== 'string' || !tem(TIPOS, k.tipo)) recusar(onde + ': despesa ou receita?');
    return { nome: texto(k.nome, onde, 60), tipo: k.tipo, contabil: texto(k.contabil, onde + ', nome na contabilidade', 80, true), ativa: ligado(k.ativa, onde) };
  });
  /* a retirada é UMA, sempre ativa: é a linha do DRE que abre por sócio */
  const ret = categorias.filter((k) => k.tipo === 'retirada');
  if (ret.length !== 1 || ret[0].id !== RETIRADA || !ret[0].ativa) recusar('Categoria: a "Retirada de Lucro" é uma só e fica sempre ativa');
  if (categorias.filter((k) => k.tipo === 'imposto').length > 1) recusar('Categoria: a guia do Simples (DAS) é uma só');

  const socios = comIds(c.socios, 'Sócio', LIMITES.socios, ids('socios'), (s, onde) => ({ nome: texto(s.nome, onde, 60), ativo: ligado(s.ativo, onde) }));

  if (antes) {
    for (const [k, rot] of [['categorias', 'a categoria'], ['socios', 'o sócio']]) {
      const ficou = new Map((k === 'categorias' ? categorias : socios).map((x) => [x.id, x]));
      for (const x of antes[k]) {
        if (!ficou.has(x.id)) recusar(rot + ' "' + x.nome + '" não se apaga — desative');
        if (k === 'categorias' && ficou.get(x.id).tipo !== x.tipo) recusar('a categoria "' + x.nome + '" não muda de tipo — crie outra');
      }
    }
  }
  return { regimes, tributos, categorias, socios };
}

function ler(arq) {
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, configurado: false, revisao: 0, config: padrao(), mudou_em: null, mudou_por: null };
    return { ok: false, erro: 'não consegui ler a configuração do DRE (' + ((e && e.code) || 'erro de disco') + ')' };
  }
  try {
    const d = JSON.parse(txt);
    if (!ehObj(d) || !Number.isSafeInteger(d.revisao) || d.revisao < 1) recusar('sem a revisão');
    const config = conferir(d.config, null);
    return { ok: true, configurado: config.regimes.length > 0, revisao: d.revisao, config,
      mudou_em: typeof d.mudou_em === 'string' ? d.mudou_em : null, mudou_por: typeof d.mudou_por === 'string' ? d.mudou_por : null };
  } catch (e) {
    return { ok: false, erro: 'o arquivo da configuração do DRE está estragado (' + (e instanceof Recusa ? e.message : 'não é JSON') + ')' };
  }
}

function salvar(arq, pedido, quem, agora) {
  const p = ehObj(pedido) ? pedido : {};
  const atual = ler(arq);
  if (!atual.ok) return { ok: false, status: 500, erro: atual.erro + ' — nada foi mudado' };
  if (!Number.isSafeInteger(p.revisao)) return { ok: false, status: 400, erro: 'falta a revisão — recarregue a tela' };
  if (p.revisao !== atual.revisao) return { ok: false, status: 409, erro: 'outra pessoa salvou esta configuração' + (atual.mudou_por ? ' (' + atual.mudou_por + ')' : '') + ' — recarregue a tela e refaça a mudança' };
  let config;
  try { config = conferir(p.config, atual.config); } catch (e) {
    if (e instanceof Recusa) return { ok: false, status: 400, erro: e.message };
    throw e;
  }
  const dados = { revisao: atual.revisao + 1, config, mudou_em: new Date(agora == null ? Date.now() : agora).toISOString(), mudou_por: String(quem || '') };
  try { gravarAtomico(arq, JSON.stringify(dados), { sincronizar: true }); } catch (e) {
    return { ok: false, status: 500, erro: 'não gravou a configuração do DRE (' + ((e && e.code) || 'erro de disco') + ') — nada foi mudado' };
  }
  return Object.assign({ ok: true, configurado: config.regimes.length > 0 }, dados);
}

function regimeDoMes(config, mes) {
  if (!ehMes(mes)) throw new Error('dre-config: mês inválido');
  const r = config.regimes.filter((x) => x.de <= mes).pop();   /* (conferir os deixa em ordem) */
  return r ? { ok: true, regime: r.regime, de: r.de } : { ok: false, configure: true, erro: 'configure o regime tributário de ' + mesBR(mes) };
}
function tributosDoMes(config, mes) {
  const r = regimeDoMes(config, mes);
  if (!r.ok || r.regime !== 'presumido') return [];
  return config.tributos.filter((t) => t.de <= mes && (t.ate === null || mes <= t.ate));
}
/* jaVem(nome): o tributo que já vem pronto (lib/dre-tributos) não é cobrado aqui */
function pendencias(config, mes, jaVem) {
  const fora = [];
  for (const m of [mes, mesSeguinte(mes)]) {
    const r = regimeDoMes(config, m);
    if (!r.ok) { fora.push('Falta o regime tributário de ' + mesBR(m)); continue; }
    if (r.regime !== 'presumido') continue;
    const ts = tributosDoMes(config, m);
    const sem = ts.filter((t) => t.base !== 'guia' && !(jaVem && jaVem(t.nome)) && (t.percentual === null || (t.base === 'lucro_presumido' && t.presuncao === null))).map((t) => t.nome);
    if (sem.length) fora.push('Falta o percentual em ' + mesBR(m) + ': ' + sem.join(', '));
  }
  return fora;
}

module.exports = { arquivo, ler, salvar, regimeDoMes, tributosDoMes, pendencias, padrao, REGIMES, BASES, PERIODOS, TIPOS, RETIRADA, LIMITES };
