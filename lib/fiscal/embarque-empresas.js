'use strict';
/* lib/fiscal/embarque-empresas.js — QUEM aparece no painel de embarque (/embarque) e onde mora o token de cada uma.

   18/12/2026 (auditoria do Codex, A335). A lista do painel era escrita à mão no index.js com as três empresas históricas:
   uma quarta empresa ATIVA ficava sem diagnóstico (justamente a que está embarcando), e uma empresa DESLIGADA de propósito
   continuava aparecendo com "pendente" — mandando o dono reautorizar uma conta que não devia estar operando.

   Agora a lista sai da SELEÇÃO FISCAL EFETIVA (os módulos fiscais que o config/empresas montou: depois do contrato, do
   `EMPRESAS` e do `SKIP_EMPRESAS`). As três seguem com os CAMINHOS HISTÓRICOS dos tokens (15/09: a env precede o padrão do
   código — "pendente" falso manda reautorizar uma conta que funciona, e a reautorização do Bling invalida o refresh
   anterior). A empresa nova usa os caminhos da montagem fiscal (`lib/fiscal/montar-empresa.js`: /data/<id>/…, ou a env
   `<PREFIXO>TOKEN_FILE` / `NF_TOKEN_FILE` / `ML_TOKEN_FILE`). Quem está no contrato e ficou fora deste deploy aparece À PARTE,
   com o motivo — nunca entre as pendências. */
const path = require('path');

/* ordem, rotas e caminhos de sempre das três (o que o index.js escrevia) */
const HISTORICAS = ['amb', 'good', 'girassol'];
const ROTA_HISTORICA = { amb: '/amb', good: '/good', girassol: '' };
function _caminhosHistoricos(id, raiz, onde) {
  if (id === 'amb') {
    return { arquivoBling: onde('AMB_TOKEN_FILE', '/data/ambtotal/bling-tokens.json'),
      arquivoBlingNF: onde('AMB_NF_TOKEN_FILE', '/data/ambtotal/nf-tokens.json'),
      arquivoML: onde('AMB_ML_TOKEN_FILE', '/data/ambtotal/ml-tokens.json') };
  }
  if (id === 'good') {
    return { arquivoBling: onde('GOOD_TOKEN_FILE', '/data/good/bling-tokens.json'),
      arquivoBlingNF: onde('GOOD_NF_TOKEN_FILE', '/data/good/nf-tokens.json'),
      arquivoML: onde('GOOD_ML_TOKEN_FILE', '/data/good/ml-tokens.json') };
  }
  if (id === 'girassol') {
    return { arquivoBling: onde('TOKEN_FILE', path.join(raiz, 'girassol', 'data', 'tokens.json')),
      arquivoBlingNF: onde('NF_TOKEN_FILE', path.join(raiz, 'girassol', 'data', 'nf_tokens.json')),
      arquivoML: onde('ML_TOKEN_FILE', '/data/ml_tokens.json') };
  }
  return null;
}

/**
 * @param {object} o
 * @param {Array<{id:string,nome:string,prefixo:string}>} o.lojas  os módulos fiscais montados (config/empresas › lojas)
 * @param {object|null} o.registro  o registro canônico (null: contrato ilegível — sem a seção de quem ficou fora)
 * @param {string} o.raiz           a raiz do repositório (o caminho histórico da Girassol é relativo a ela)
 * @param {object} [o.env]
 * @returns {{ empresas: object[], fora: Array<{id:string,nome:string,motivo:string}> }}
 */
function listar(o) {
  const { lojas, registro, raiz } = o || {};
  const E = (o && o.env) || process.env;
  const onde = (env, padrao) => (env && E[env] && String(E[env]).trim()) || padrao;
  const canon = (x) => String((registro && registro.normalizar(x)) || x || '').toLowerCase();

  const posicao = (l) => { const i = HISTORICAS.indexOf(String(l.id)); return i >= 0 ? i : HISTORICAS.length; };
  const ordenadas = (Array.isArray(lojas) ? lojas : []).map((l, i) => ({ l, i }))
    .sort((a, b) => (posicao(a.l) - posicao(b.l)) || (a.i - b.i)).map(x => x.l);

  const empresas = [];
  const ligadas = new Set();
  for (const l of ordenadas) {
    const id = String(l.id);
    ligadas.add(canon(id));
    /* Codex #1404 (P1): a rota é a DO MÓDULO (criar-modulo devolve `prefixo`); sem ela, a das três ou a do contrato — nunca
       o '' por omissão, que mandava todo mundo autorizar nas rotas da Girassol */
    const slug = typeof l.prefixo === 'string' ? l.prefixo
      : (Object.prototype.hasOwnProperty.call(ROTA_HISTORICA, id) ? ROTA_HISTORICA[id]
        : ((registro && registro.obter(id) && registro.obter(id).slugHttp) || ('/' + canon(id))));
    const base = { id, nome: l.nome || id, slug };
    const hist = _caminhosHistoricos(id, raiz, onde);
    if (hist) { empresas.push(Object.assign(base, hist)); continue; }
    const ne = (suf) => (registro ? registro.nomeEnv(id, suf) : null);
    const dir = '/data/' + canon(id);
    empresas.push(Object.assign(base, {
      arquivoBling: onde(ne('TOKEN_FILE'), dir + '/bling-tokens.json'),
      arquivoBlingNF: onde(ne('NF_TOKEN_FILE'), dir + '/nf-tokens.json'),
      arquivoML: onde(ne('ML_TOKEN_FILE'), dir + '/ml-tokens.json'),
    }));
  }

  const fora = [];
  if (registro && typeof registro.todas === 'function') {
    const desligadas = new Set(typeof registro.desligadas === 'function' ? registro.desligadas() : []);
    for (const id of registro.todas()) {
      if (ligadas.has(id)) continue;
      const e = registro.obter(id);
      fora.push({ id, nome: (e && e.nome) || id,
        motivo: desligadas.has(id) ? 'desligada no contrato (ativa_em.mover-pedidos: false)' : 'fora deste deploy (EMPRESAS / SKIP_EMPRESAS)' });
    }
  }
  return { empresas, fora };
}

module.exports = { listar, HISTORICAS };
