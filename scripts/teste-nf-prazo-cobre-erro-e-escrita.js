'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 22/12 (Codex A077) — O PRAZO DA CORREÇÃO DE NF COBRE O CORPO DE ERRO, AS ESCRITAS E A CONSULTA DE INSCRIÇÃO.
   O caso da ficha: o Bling devolve 500 com o cabeçalho e o corpo nunca termina — o relógio só cobria o corpo do 2xx, e a rodada
   ficava presa com a trava ligada. Salvar/enviar a nota e as fontes de inscrição nem prazo tinham. Executa o código de produção:
     · 500 com corpo pendurado → prazo estourado e contado, a leitura segue pra próxima tentativa;
     · salvar/enviar que não volta → erro `incerto` (pode ter gravado/enviado), não fica preso;
     · consulta de inscrição pendurada → pane (A067), a rodada segue;
     · o fluxo: o envio incerto conta como tentativa (a espera do reenvio vale), fica à vista no estado e a próxima rodada entra. */
process.env.NF_PRAZO_LEITURA_MS = '100'; process.env.X_PAUSA = '0'; delete process.env.SINTEGRA_TOKEN;
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), Module = require('module');
let roteiro = []; const chamadas = [];
const fakeFetch = (url, opts) => new Promise((resolve, reject) => {
  const passo = roteiro.length ? roteiro.shift() : { status: 200, corpo: { data: [] } };
  const sinal = opts && opts.signal; chamadas.push({ url: String(url), metodo: (opts && opts.method) || 'GET', sinal });
  const aoAbortar = (fn) => { if (sinal) sinal.addEventListener('abort', () => fn(Object.assign(new Error('aborted'), { name: 'AbortError' }))); };
  if (passo.rede) return reject(new Error('ECONNRESET'));
  if (passo.pendurado) return aoAbortar(reject);
  const corpo = () => (passo.corpoPendurado ? new Promise((_, rej) => aoAbortar(rej)) : Promise.resolve(typeof passo.corpo === 'string' ? passo.corpo : JSON.stringify(passo.corpo === undefined ? {} : passo.corpo)));
  resolve({ ok: passo.status >= 200 && passo.status < 300, status: passo.status, headers: { get: () => null }, text: corpo, json: async () => JSON.parse(await corpo()) });
});
const _load = Module._load;
Module._load = function (req) { return req === 'node-fetch' ? fakeFetch : _load.apply(this, arguments); };
const real = { log: console.log, warn: console.warn, error: console.error };
console.log = () => {}; console.warn = () => {}; console.error = () => {};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nfp-'));
const api = require('../lib/fiscal/nf-bling-api').criarNfBlingApi({ rotulo: 'TESTE', nfTokenManager: {}, envPausa: 'X_PAUSA', intermediadorCnpj: '1', intermediadorNome: 'n', pastaCacheIE: dir });
const rapido = async (nome, fn, teto) => { const t0 = Date.now(); const r = await fn(); assert.ok(Date.now() - t0 < (teto || 1500), nome + ': ficou preso ' + (Date.now() - t0) + ' ms'); return r; };
const erroDe = async (p) => { try { await p; } catch (e) { return e; } return null; };

/* a chamada sem prazo deixa a promessa pendurada pra sempre: sem isto o Node sairia calado, com código 0 */
let terminou = false;
const vigia = setTimeout(() => { real.error('FALHOU: o teste ficou PRESO (alguma chamada sem prazo)'); process.exit(1); }, 10000);
process.on('exit', (c) => { if (!terminou && c === 0) { real.error('FALHOU: o teste não chegou ao fim (chamada pendurada sem prazo)'); process.exitCode = 1; } });
(async () => {
  assert.strictEqual(api.PRAZO_LEITURA_NF_MS, 100);
  /* ═══ 1. o caso da ficha: 500 com o corpo que nunca termina ═══ */
  roteiro = [{ status: 500, corpoPendurado: true }, { status: 200, corpo: { data: { id: 5, situacao: 1 } } }];
  const det = await rapido('500 com corpo pendurado', () => api.getNFDetalhe('tok', 5), 4000);
  assert.strictEqual(det && det.id, 5, 'depois do 500 pendurado, a tentativa seguinte lê a nota');
  assert.strictEqual(api.prazosEstourados(), 1, 'o prazo do corpo de ERRO estourou e foi contado (antes: 0 e a rodada presa)');
  assert.ok(chamadas[0].sinal && chamadas[0].sinal.aborted, 'e a chamada pendurada foi cancelada');
  /* o controle com 200: o corpo pendurado do 2xx segue coberto */
  roteiro = [{ status: 200, corpoPendurado: true }, { status: 200, corpo: { data: { id: 6, situacao: 1 } } }];
  assert.strictEqual((await rapido('200 com corpo pendurado', () => api.getNFDetalhe('tok', 6), 4000)).id, 6);
  assert.strictEqual(api.prazosEstourados(), 2);
  /* o 500 com corpo normal continua sendo o erro HTTP de sempre (com o corpo no log), sem contar prazo */
  roteiro = [{ status: 500, corpo: 'erro interno' }, { status: 200, corpo: { data: { id: 7, situacao: 1 } } }];
  assert.strictEqual((await api.getNFDetalhe('tok', 7)).id, 7); assert.strictEqual(api.prazosEstourados(), 2);

  /* ═══ 2. as escritas: salvar (PUT) e enviar (POST) ═══ */
  for (const [op, fn] of [['salvar', () => api.salvarNF('tok', 9, { id: 9 })], ['enviar', () => api.enviarNF('tok', 9)]]) {
    const antes = api.prazosEstourados();
    for (const [nome, passo, prazo] of [['conexão pendurada', { pendurado: true }, 1], ['corpo do 200 pendurado', { status: 200, corpoPendurado: true }, 1], ['corpo do 500 pendurado', { status: 500, corpoPendurado: true }, 1], ['rede caída', { rede: true }, 0]]) {
      const p0 = api.prazosEstourados(); roteiro = [passo]; chamadas.length = 0;
      const e = await rapido(op + ' · ' + nome, () => erroDe(fn()));
      assert.ok(e && e.incerto === true && e.operacao === op && new RegExp('\\(' + op + ' NF=9\\) sem confirmação').test(e.message), op + ' · ' + nome + ': erro INCERTO com a operação: ' + (e && e.message));
      assert.strictEqual(api.prazosEstourados() - p0, prazo, op + ' · ' + nome + ': prazo contado');
      assert.strictEqual(chamadas.length, 1, op + ' · ' + nome + ': a escrita incerta NÃO é repetida sozinha');
    }
    assert.strictEqual(api.prazosEstourados() - antes, 3);
    /* a resposta que VEIO não é incerta: 2xx conclui, 401 é token, 4xx/5xx com corpo é recusa */
    roteiro = [{ status: 200, corpo: {} }]; await fn();
    roteiro = [{ status: 401, corpo: {} }]; let e = await erroDe(fn()); assert.ok(e && e.code === 401 && !e.incerto, op + ': 401 é token vencido');
    roteiro = [{ status: 422, corpo: { error: 'x' } }]; e = await erroDe(fn()); assert.ok(e && !e.incerto && /HTTP 422/.test(e.message), op + ': a recusa do Bling não é incerta: ' + (e && e.message));
  }

  /* ═══ 3. a consulta de inscrição pendurada: pane, e não prende ═══ */
  let p0 = api.prazosEstourados(); roteiro = [{ pendurado: true }];
  assert.strictEqual(await rapido('IE pendurada (conexão)', () => api.getIEPorCNPJ('11222333000181', 'SP')), null);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'ie-cache.json'), 'utf8'))['11222333000181|SP'].pane, 1, 'a fonte pendurada é PANE (repete logo), não "sem IE" por 24 h');
  roteiro = [{ status: 200, corpoPendurado: true }];
  assert.strictEqual(await rapido('IE pendurada (corpo)', () => api.getIEPorCNPJ('11222333000262', 'SP')), null);
  assert.strictEqual(api.prazosEstourados() - p0, 2, 'os dois prazos da inscrição foram contados');
  { delete require.cache[require.resolve('../lib/fiscal/nf-bling-api')]; process.env.SINTEGRA_TOKEN = 'tk';
    const a3 = require('../lib/fiscal/nf-bling-api').criarNfBlingApi({ rotulo: 'T3', nfTokenManager: {}, envPausa: 'X_PAUSA', intermediadorCnpj: '1', intermediadorNome: 'n', pastaCacheIE: fs.mkdtempSync(path.join(os.tmpdir(), 'nfp3-')) });
    delete process.env.SINTEGRA_TOKEN;
    roteiro = [{ status: 200, corpo: { registrations: [] } }, { pendurado: true }]; chamadas.length = 0;
    assert.strictEqual(await rapido('Sintegra pendurado', () => a3.getIEPorCNPJ('11222333000181', 'SP')), null);
    assert.deepStrictEqual([chamadas.length, /sintegraws/.test(chamadas[1].url), a3.prazosEstourados()], [2, true, 1], 'o SintegraWS pendurado também tem prazo'); }

  /* ═══ 4. o fluxo: envio incerto = tentativa contada, à vista no estado, e a próxima rodada entra ═══ */
  const { criarFluxoNF } = require('../lib/fiscal/nf-fluxos');
  const velha = new Date(Date.now() - 3600000).toISOString();
  const nota = (id) => ({ id, numero: String(id), serie: 3, situacao: 1, contato: { id: 1, numeroDocumento: '12345678901', endereco: { endereco: 'A', cep: '', uf: 'SP' } } });
  const feitos = []; let enviar = async () => {}, salvar = async () => {};
  const incerto = (op) => Object.assign(new Error(`API Bling NF X (${op}) sem confirmação: sem resposta completa em 30 s`), { incerto: true, operacao: op });
  const fluxo = criarFluxoNF({ rotulo: 'F', envCooldown: 'X_COOL_A077', nfTokenManager: { garantirTokenNF: async () => 't', renovarTokenNF: async () => 't' },
    nfBlingApi: { sleepNF: async () => {}, getNFsParaCorrigir: async () => [{ id: 41, dataEmissao: velha }, { id: 42, dataEmissao: velha }], getNFDetalhe: async (t, id) => nota(id),
      salvarNF: async (t, id) => { feitos.push('salvar ' + id); return salvar(id); }, enviarNF: async (t, id) => { feitos.push('enviar ' + id); return enviar(id); },
      getContato: async () => null, atualizarIEContato: async () => {}, getCidadePorCEP: async () => null, getIEPorCNPJ: async () => null, prazosEstourados: () => 0, PRAZO_LEITURA_NF_MS: 100 } });
  enviar = async (id) => { if (id === 41) throw incerto('enviar'); };
  await fluxo.corrigirNFsPendentes();
  let est = fluxo.getEstadoRetrySEFAZ();
  assert.deepStrictEqual(feitos, ['salvar 41', 'enviar 41', 'salvar 42', 'enviar 42'], 'a nota incerta não para a rodada: a seguinte é tratada');
  assert.deepStrictEqual([est.rodando, est.ultima_rodada.desfecho, est.ultima_rodada.erros, est.ultima_rodada.corrigidas, est.ultima_rodada.sem_confirmacao], [false, 'terminou', 1, 1, [{ nf: 41, operacao: 'enviar' }]], 'a rodada termina, a trava solta e a pendência fica À VISTA: ' + JSON.stringify(est.ultima_rodada));
  const linha = (id) => (est.lista || est.retries || est.nfs || Object.values(est).find(Array.isArray) || []).find((x) => String(x.idNF) === String(id));
  assert.ok(linha(41) && linha(41).tentativas === 1, 'o envio incerto conta como tentativa de SEFAZ (a espera do reenvio vale): ' + JSON.stringify(est));
  assert.ok(!linha(42), 'a nota corrigida e enviada não fica com tentativa pendurada');
  /* o salvar incerto: não envia (a ordem é salvar → enviar), fica à vista */
  feitos.length = 0; enviar = async () => {}; salvar = async (id) => { if (id === 42) throw incerto('salvar'); };
  const fluxo2 = criarFluxoNF({ rotulo: 'F2', envCooldown: 'X_COOL_A077', nfTokenManager: { garantirTokenNF: async () => 't', renovarTokenNF: async () => 't' },
    nfBlingApi: { sleepNF: async () => {}, getNFsParaCorrigir: async () => [{ id: 42, dataEmissao: velha }], getNFDetalhe: async (t, id) => nota(id),
      salvarNF: async (t, id) => { feitos.push('salvar ' + id); return salvar(id); }, enviarNF: async (t, id) => { feitos.push('enviar ' + id); },
      getContato: async () => null, atualizarIEContato: async () => {}, getCidadePorCEP: async () => null, getIEPorCNPJ: async () => null } });
  await fluxo2.corrigirNFsPendentes();
  assert.deepStrictEqual([feitos, fluxo2.getEstadoRetrySEFAZ().ultima_rodada.sem_confirmacao], [['salvar 42'], [{ nf: 42, operacao: 'salvar' }]], 'salvar sem confirmação: não envia por cima, e fica à vista');
  await fluxo2.corrigirNFsPendentes();
  assert.strictEqual(fluxo2.getEstadoRetrySEFAZ().ultima_rodada.desfecho, 'terminou', 'a rodada seguinte ENTRA');
  /* o reenvio manual sem confirmação: não estoura na cara — diz pra conferir, e conta a tentativa */
  enviar = async () => { throw incerto('enviar'); };
  const r = await fluxo.retryNFManual(77);
  assert.ok(r && r.ok === false && r.incerto === true && /não confirmou o envio.*confira a situação da nota no Bling antes de reenviar/.test(r.erro), 'reenvio manual incerto: ' + JSON.stringify(r));
  est = fluxo.getEstadoRetrySEFAZ(); assert.ok(linha(77) && linha(77).tentativas === 1, 'e a tentativa fica contada');
  enviar = async () => { throw new Error('API Bling NF X (enviar NF=78) HTTP 422'); };
  await assert.rejects(fluxo.retryNFManual(78), /HTTP 422/, 'a recusa do Bling no reenvio manual segue estourando como antes');

  terminou = true; clearTimeout(vigia);
  console.log = real.log; console.warn = real.warn; console.error = real.error; Module._load = _load;
  console.log('ok — NF: o prazo cobre o corpo de erro, as escritas (resultado incerto, sem repetir) e a consulta de inscrição; a rodada termina com a pendência à vista e a próxima entra');
})().catch((e) => { console.log = real.log; console.error = real.error; console.error('FALHOU:', e); process.exit(1); });
