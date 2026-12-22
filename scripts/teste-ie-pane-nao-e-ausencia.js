'use strict';
/* 22/12 (Codex A067) — PANE NA CONSULTA DA INSCRIÇÃO ESTADUAL NÃO É "SEM IE".
   O caso da ficha: a fonte responde 503 e o "sem IE" ficava 24 h no cache — o serviço voltava em minutos e a nota do cliente PJ
   seguia sem a inscrição o dia inteiro. Executa o `getIEPorCNPJ` de produção com a rede trocada e o relógio controlado:
     · pane (HTTP fora do ar, rede caída, corpo de erro) → consulta de novo depois do intervalo curto;
     · no máximo IE_PANE_MAX vezes seguidas — depois vale o negativo longo (os créditos pagos do SintegraWS);
     · ausência COMPROVADA (a fonte respondeu e não tem) continua 24 h sem reconsulta; a IE achada, 7 dias. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), Module = require('module');
const CNPJ = '11222333000181';
let chamadas = [], responder = () => ({ status: 503 });
const fakeFetch = async (url) => {
  const fonte = /cnpja/.test(url) ? 'cnpja' : 'sintegra'; chamadas.push(fonte);
  const r = responder(fonte);
  if (r.rede) throw new Error('ECONNRESET');
  return { ok: r.status >= 200 && r.status < 300, status: r.status, text: async () => (r.corpoRuim ? '<html>erro</html>' : JSON.stringify(r.corpo === undefined ? null : r.corpo)) };
};
const _load = Module._load;
Module._load = function (req) { return req === 'node-fetch' ? fakeFetch : _load.apply(this, arguments); };
const real = { log: console.log, warn: console.warn, error: console.error, now: Date.now };
const avisos = []; console.log = () => {}; console.error = () => {}; console.warn = (...a) => avisos.push(a.join(' '));
let T = 1800000000000; Date.now = () => T;
const MIN = 60000, H = 60 * MIN;
const nova = (token, env) => {
  for (const k of ['IE_PANE_MIN', 'IE_PANE_MAX', 'IE_CACHE_NEG_HORAS', 'IE_CACHE_TTL_DIAS', 'IE_CACHE_DIR']) delete process.env[k];
  Object.assign(process.env, env || {});
  if (token) process.env.SINTEGRA_TOKEN = 'tk'; else delete process.env.SINTEGRA_TOKEN;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ie-'));
  delete require.cache[require.resolve('../lib/fiscal/nf-bling-api')];
  const api = require('../lib/fiscal/nf-bling-api').criarNfBlingApi({ rotulo: 'T', nfTokenManager: { garantirTokenNF: async () => 't', renovarTokenNF: async () => 't' },
    envPausa: 'X_P', envIntermediadorCnpj: 'X_C', envIntermediadorNome: 'X_N', intermediadorCnpj: '1', intermediadorNome: 'T', pastaCacheIE: dir });
  chamadas = []; avisos.length = 0;
  return { ie: () => api.getIEPorCNPJ(CNPJ, 'SP'), cache: () => JSON.parse(fs.readFileSync(path.join(dir, 'ie-cache.json'), 'utf8'))[CNPJ + '|SP'] };
};
const n = () => { const c = chamadas.length; chamadas = []; return c; };
const SP = { status: 200, corpo: { registrations: [{ state: 'SP', number: '123.456', enabled: true }] } };

(async () => {
  /* ═══ o caso da ficha: só a CNPJá (a 2ª fonte desligada), 503 → a busca seguinte, passado o intervalo, consulta DE NOVO ═══ */
  let a = nova(false);
  responder = () => ({ status: 503 });
  assert.strictEqual(await a.ie(), null, 'pane: quem chama recebe "sem IE por enquanto" (o contrato não muda)');
  assert.deepStrictEqual([n(), a.cache().pane, a.cache().resultado], [1, 1, null], 'a pane fica marcada no cache como pane');
  assert.ok(avisos.some((m) => /não respondeu \(1ª de 4\).*tento de novo em 30 min/.test(m)), 'e o log diz: ' + avisos.join(' | '));
  T += 5 * MIN; await a.ie(); assert.strictEqual(n(), 0, 'dentro do intervalo curto não reconsulta (o cron de 5 min não martela a fonte)');
  T += 26 * MIN; responder = () => SP;
  assert.deepStrictEqual([await a.ie(), n()], [{ ie: '123456', contribuinte: 1 }, 1], 'o serviço voltou: 31 min depois a IE é achada (antes: só no dia seguinte)');
  assert.strictEqual(a.cache().pane, undefined, 'a IE achada limpa a marca de pane');
  T += 6 * 24 * H; await a.ie(); assert.strictEqual(n(), 0, 'a IE achada vale 7 dias');

  /* a pane que não passa: no máximo 4 consultas curtas seguidas, depois o negativo longo */
  a = nova(false); responder = () => ({ rede: true });
  const vezes = [];
  for (let i = 0; i < 12; i++) { await a.ie(); vezes.push(n()); T += 31 * MIN; }
  assert.deepStrictEqual(vezes, [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], 'rede caída: 4 tentativas curtas e a 5ª vira o negativo longo (não gasta consulta sem fim): ' + vezes);
  assert.ok(avisos.some((m) => /4 consultas seguidas sem resposta.*prazo longo/.test(m)), 'o log avisa a desistência');
  assert.strictEqual(a.cache().pane, undefined, 'o negativo longo não é mais pane');
  T += 24 * H; await a.ie(); assert.deepStrictEqual([n(), a.cache().pane], [1, 1], 'passado o prazo longo, o ciclo recomeça do 1');

  /* ausência COMPROVADA: como antes — 24 h sem reconsulta */
  for (const [nome, resp] of [['404 da base', { status: 404 }], ['sem inscrições', { status: 200, corpo: { registrations: [] } }], ['inscrição só em outra UF', { status: 200, corpo: { registrations: [{ state: 'RJ', number: '9', enabled: true }] } }]]) {
    a = nova(false); responder = () => resp;
    assert.strictEqual(await a.ie(), null); n();
    assert.strictEqual(a.cache().pane, undefined, nome + ': é ausência, não pane');
    T += 23 * H; await a.ie(); assert.strictEqual(n(), 0, nome + ': 23 h depois não reconsulta');
    T += 2 * H; await a.ie(); assert.strictEqual(n(), 1, nome + ': depois de 24 h, sim');
  }
  /* corpo que não é o da base (HTML de erro, lista, nulo) é pane */
  for (const resp of [{ status: 200, corpoRuim: true }, { status: 200, corpo: null }, { status: 200, corpo: [] }, { status: 429 }, { status: 500 }]) {
    a = nova(false); responder = () => resp; await a.ie();
    assert.strictEqual(a.cache().pane, 1, 'pane: ' + JSON.stringify(resp));
  }

  /* ═══ as duas fontes (CNPJá grátis → SintegraWS pago) ═══ */
  const casos = [
    /* cnpja, sintegra → [resultado, pane?] */
    [{ status: 503 }, { status: 200, corpo: { status: 'OK', inscricao_estadual: '777' } }, { ie: '777', contribuinte: 1 }, false, 'CNPJá fora, o Sintegra achou'],
    [{ status: 503 }, { status: 200, corpo: { status: 'OK', inscricao_estadual: 'ISENTO' } }, { ie: 'ISENTO', contribuinte: 2 }, false, 'isento é resposta'],
    [{ status: 503 }, { status: 200, corpo: { status: 'OK', inscricoes_estaduais: [] } }, null, false, 'CNPJá fora, o Sintegra respondeu sem IE: ausência (ele decide)'],
    [{ status: 200, corpo: { registrations: [] } }, { status: 503 }, null, true, 'a CNPJá não tem e o Sintegra está fora: SEM conclusão'],
    [{ status: 200, corpo: { registrations: [] } }, { status: 200, corpo: { status: 'ERROR', message: 'SEFAZ indisponível' } }, null, true, 'o Sintegra devolveu corpo de erro: SEM conclusão'],
    [{ status: 200, corpo: { registrations: [] } }, { rede: true }, null, true, 'o Sintegra sem rede'],
    [{ status: 200, corpo: { registrations: [] } }, { status: 200, corpo: { status: 'OK' } }, null, false, 'as duas responderam sem IE: ausência'],
    [{ status: 503 }, { status: 503 }, null, true, 'as duas fora'],
  ];
  for (const [c, s, esperado, pane, nome] of casos) {
    a = nova(true); responder = (f) => (f === 'cnpja' ? c : s);
    assert.deepStrictEqual(await a.ie(), esperado, nome);
    assert.deepStrictEqual([n(), !!a.cache().pane], [2, pane], nome + ': consultou as duas, pane=' + pane);
  }
  a = nova(true); responder = (f) => (f === 'cnpja' ? SP : { status: 503 });
  assert.deepStrictEqual([await a.ie(), n()], [{ ie: '123456', contribuinte: 1 }, 1], 'a CNPJá achou: o Sintegra (pago) nem é chamado');

  /* os ajustes: intervalo e teto pelo ambiente; valor inválido cai no padrão; teto 0 = como era antes */
  a = nova(false, { IE_PANE_MIN: '10', IE_PANE_MAX: '2' }); responder = () => ({ status: 503 });
  const v2 = []; for (let i = 0; i < 5; i++) { await a.ie(); v2.push(n()); T += 11 * MIN; }
  assert.deepStrictEqual(v2, [1, 1, 1, 0, 0], 'IE_PANE_MIN=10 e IE_PANE_MAX=2: ' + v2);
  a = nova(false, { IE_PANE_MIN: 'abc', IE_PANE_MAX: '-3' }); await a.ie(); n();
  T += 29 * MIN; await a.ie(); assert.strictEqual(n(), 0, 'valor inválido: o padrão de 30 min');
  T += 2 * MIN; await a.ie(); assert.strictEqual(n(), 1);
  a = nova(false, { IE_PANE_MAX: '0' }); await a.ie(); n();
  assert.strictEqual(a.cache().pane, undefined, 'IE_PANE_MAX=0 desliga: a pane vira o negativo longo, como era');

  console.log = real.log; console.warn = real.warn; console.error = real.error; Date.now = real.now; Module._load = _load;
  console.log('ok — IE: pane na consulta não vira "sem IE" por 24 h (repete em intervalo curto, com teto), e a ausência comprovada segue protegendo os créditos');
})().catch((e) => { console.log = real.log; console.error = real.error; console.error('FALHOU:', e); process.exit(1); });
