'use strict';
/* 26/12/2026 — QUEM MEXEU NESTA EMPRESA: os nomes gravados nos registros do checkout e do WMS dela, e quais NÃO estão na lista de operadores. É o que responde
   "alguém de fora usou o sistema?" (o dono, 26/12). Só leitura, só admin:
     GET <prefixo>/quem-mexeu → { ok, operadores, nomes: [{ nome, na_lista, vezes, primeira, ultima, onde }], arquivos, ilegiveis, grandes }
   Lê os registros da pasta da empresa (contagem, posições, separação, finalizados, liberados, localização…) e junta todo campo de
   autor (quem, por, user, contado_por…). Arquivo que não deu pra ler ou grande demais é DITO: a resposta não finge que olhou. */
const fs = require('fs');
const path = require('path');

/* lê TODO registro da pasta, menos os que não guardam ação de gente (as vendas, as tarifas, os catálogos e índices do Bling e dos marketplaces — grandes —, e os
   de credencial). A lista é do que fica DE FORA: registro novo entra sozinho, e um esquecido não vira "ninguém mexeu" (Codex #2008) */
const RE_REGISTRO = /\.jsonl?$/i;
const RE_SEM_GENTE = /^(_vendas|_ml|_shopee|_magalu|_hist|_prod_compra|_skus|_sku-|_fotos|_anuncios|_cancelados_shopee|_full-|_diario|_custo-diario|_reputacao|_refazer|_resgate|_backfill|_vigia|_saude|ean-|sku-ean|kit-|manifest|fotos|resgates|pedidos-volumes|localizacoes-bling|ie-|galpao-(giro|kits)|.*(token|sessao|sessoes|chave))/i;
/* os campos de autor que os registros usam: quem/por (galpão, liberações), user (o finalizado — rotas-conferido — e a reserva), op (a localização trocada —
   rotas-separacao) e contado_por, fechada_por… (Codex #2008: conferidos um a um com quem grava cada arquivo) */
const RE_AUTOR = /^(quem|por|user|op|usuario|operador|(?!(?:limitado|trocado|encerrada|confirmado|preco|desligado|agrupado)_)[a-z]+_por)$/;
/* (não são gente: limitado_por é a medida que limita o palete; trocado_por, o lançamento do DRE que entrou no lugar — Codex #2008; encerrada_por, a origem do
   custo; confirmado_por, a resposta do banco; preco_por, o preço; desligado_por, o motivo; agrupado_por, o modo) */
/* o cadastro do galpão é um só pras empresas que dividem ele, fora da pasta de cada uma: os endereços, a planta, as medidas, as caixas CXM e os
   carrinhos (cada lib tem o caminho dela, com a mesma variável) */
const DO_GALPAO = () => [['GALPAO_ENDERECOS_FILE', 'enderecos'], ['GALPAO_PLANTA_FILE', 'planta-ajustes'], ['GALPAO_MEDIDAS_FILE', 'medidas'], ['GALPAO_LPN_FILE', 'lpn'], ['GALPAO_CARRINHOS_FILE', 'carrinhos']].map(([env, n]) => process.env[env] || '/data/galpao-' + n + '.json');
/* as duas tabelas de produto (o catálogo e os pesos) não são ação de gente, mas guardam quem subiu a última planilha: delas, só isso (Codex #2008) */
const RE_SO_PLANILHA = /^galpao-(catalogo|pesos)\.json$/i;
/* as subpastas também entram TODAS (o mês do DRE fechado, o índice do Financeiro, as promoções enviadas — Codex #2008), até 3 níveis; fora as que não guardam ação de
   gente: a pasta de cada pedido (o número), as coletas dos marketplaces, as notas, os anexos e as fotos */
const RE_PASTA_FORA = /^(\d.*|_.*|\..*|estoque-fotos|dre-anexos|dre-notas|ml-fatura|promocoes-ml|ads-ml|anuncios-ml|mp-liberacoes|ie-.*|backup.*|node_modules)$/i;
const MAX_BYTES = 40 * 1024 * 1024;

/* A HORA DE CADA AUTOR (Codex #2008): a mesma linha pode ter dois (a lista: quem criou às criada_em, quem fechou às fechada_em).
     · fechada_por → fechada_em; sem o par, a hora própria do registro (em, quando…);
     · quem, por, user → a hora própria do registro; sem ela, a de nascimento (criada_em, conferido_em, contado_em);
     · nada disso → a do registro que o contém; sem ela, sem hora. Nunca a hora de outra ação. */
const instante = (x) => { const t = typeof x === 'number' && x > 1e12 ? x : typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x) ? Date.parse(x) : NaN; return Number.isFinite(t) ? t : null; };
const primeira = (v, ks) => { for (const k of ks) { const t = instante(v[k]); if (t) return t; } return null; };
const PROPRIA = ['em', 'quando', 'ts', 'hora', 'data'], NASCEU = ['criada_em', 'criado_em', 'conferido_em', 'contado_em', 'contagem_em'];
function horaDo(v, k, herdada) {
  const par = /^([a-z]+)_por$/.exec(k);
  if (par) return primeira(v, [par[1] + '_em'].concat(par[1] === 'contado' ? ['contagem_em'] : [], PROPRIA)) || (Object.keys(v).some((x) => /_em$/.test(x) && instante(v[x])) ? null : herdada);
  return primeira(v, PROPRIA) || primeira(v, NASCEU) || herdada;
}
/* anda no dado e chama achou(nome, quando) em cada campo de autor */
function andar(v, herdada, achou, fundo) {
  if (!v || typeof v !== 'object' || fundo > 12) return;
  if (Array.isArray(v)) { for (const x of v) andar(x, herdada, achou, fundo + 1); return; }
  const daqui = primeira(v, PROPRIA) || herdada;
  /* (Codex #2008) a tarefa que o admin mandou pra alguém já nasce com a pessoa em `pegou`, sem ela ter feito nada: `para` + `pegou` da mesma não é ação */
  const mandada = typeof v.para === 'string' && !!v.pegou && typeof v.pegou === 'object' && v.pegou.quem === v.para;
  for (const k of Object.keys(v)) { if (k === 'pegou' && mandada) continue; const x = v[k]; if (typeof x === 'string') { if (RE_AUTOR.test(k) && x.trim()) achou(x.trim().slice(0, 200), horaDo(v, k, herdada)); } else andar(x, daqui, achou, fundo + 1); }
}
function varrer(pasta, operadores, outros) {
  const nomes = new Map(), arquivos = [], ilegiveis = [], grandes = [];
  const registros = (dir) => fs.readdirSync(dir).filter((x) => RE_REGISTRO.test(x) && !RE_SEM_GENTE.test(x)).sort().map((x) => path.join(dir, x));
  const subs = [], descer = (dir, fundo) => { for (const x of fs.readdirSync(dir, { withFileTypes: true })) if (x.isDirectory() && !RE_PASTA_FORA.test(x.name)) { const d = path.join(dir, x.name); try { subs.push(...registros(d)); if (fundo < 3) descer(d, fundo + 1); } catch (e) { ilegiveis.push(path.relative(pasta, d) + '/'); } } };
  descer(pasta, 1);
  const todos = registros(pasta).concat(subs, (outros || []).filter((x) => fs.existsSync(x)));
  for (const arq of todos) {
    const f = subs.includes(arq) ? path.relative(pasta, arq) : path.basename(arq);
    const achou = (nome, t) => { let n = nomes.get(nome); if (!n) nomes.set(nome, n = { nome, vezes: 0, a: null, b: null, onde: new Set() }); n.vezes++; n.onde.add(f); if (t) { if (!n.a || t < n.a) n.a = t; if (!n.b || t > n.b) n.b = t; } };
    try {
      if (fs.statSync(arq).size > MAX_BYTES) { grandes.push(f); continue; }
      const txt = fs.readFileSync(arq, 'utf8');
      if (/\.jsonl$/i.test(f)) { let ruins = 0; for (const l of txt.split('\n')) if (l.trim()) { try { andar(JSON.parse(l), null, achou, 0); } catch (e) { ruins++; } } if (ruins) ilegiveis.push(f + ' (' + ruins + ' linha(s))'); }
      else { const d = JSON.parse(txt); andar(RE_SO_PLANILHA.test(f) ? { planilha: d && d.planilha } : d, null, achou, 0); }
      arquivos.push(f);
    } catch (e) { ilegiveis.push(f); }
  }
  /* (alguns registros cortam o nome comprido em 60 letras (e o espaço do fim sai): o começo de um nome da lista ainda é dela) */
  const ops = Object.keys(operadores || {}), daLista = (nome) => ops.includes(nome) || (nome.length >= 55 && ops.some((x) => x.startsWith(nome))), iso = (t) => (t ? new Date(t).toISOString() : null);
  return { nomes: [...nomes.values()].map((n) => ({ nome: n.nome, na_lista: daLista(n.nome), vezes: n.vezes, primeira: iso(n.a), ultima: iso(n.b), onde: [...n.onde] })).sort((a, b) => a.na_lista - b.na_lista || b.vezes - a.vezes), arquivos, ilegiveis, grandes };
}

function criar(o) {
  for (const n of ['prefixo', 'json', 'CACHE_DIR', 'lerOperadores', 'souAdmin']) if (!o || !o[n]) throw new Error('rotas-quem-mexeu: falta ' + n);
  return async function rotaQuemMexeu(req, res, urlObj, method) {
    if (!urlObj || urlObj.pathname !== o.prefixo + '/quem-mexeu') return false;
    if (method !== 'GET') { o.json(res, 405, { ok: false, erro: 'só GET' }); return true; }
    /* (o portão já conferiu: ou a chave de admin, ou a sessão de alguém da lista) */
    if (req._admKey !== true && o.souAdmin(String(req._op || '')) !== true) { o.json(res, 403, { ok: false, erro: 'só admin' }); return true; }
    try { const ops = o.lerOperadores(); o.json(res, 200, Object.assign({ ok: true, operadores: Object.keys(ops) }, varrer(o.CACHE_DIR, ops, o.galpao ? DO_GALPAO() : []))); }
    catch (e) { console.error('[quem-mexeu] ' + e.message); o.json(res, 500, { ok: false, erro: 'não deu pra ler a pasta dos registros desta empresa' }); }
    return true;
  };
}

module.exports = { criar, varrer };
