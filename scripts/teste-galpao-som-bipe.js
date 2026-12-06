'use strict';
/* scripts/teste-galpao-som-bipe.js — O SOM DO BIPE (06/12/2026)

   O dono: "Faz sair aquele som de bipe lido, e bipe com erro. Igual tinha na extensão do estoque celular" — e, nas telas, "Todas
   as de bipar". A peça lib/checkout/painel/som-bipe.js roda aqui DE VERDADE (num navegador de mentira: o áudio, o oscilador e o
   vibrar gravam o que a peça pediu), e é conferida contra o 📱 Estoque (celular) (public/estoque/celular.html): o mesmo arquivo do
   bipe lido, o mesmo "bzzz" e o mesmo vibrar do com erro. Depois: as três telas de bipar com a peça (📦 Separar, 📍 Mapeamento e a
   Contagem de estoque), a busca da Contagem tocando o certo, e a câmera, que não apita junto (o som é o da tela).
   O que cada tela toca em cada bipe: teste-galpao-separar-tela.js, teste-galpao-localizacao.js e teste-galpao-barra-gruda.js. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const raiz = path.join(__dirname, '..');
const SOM = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/som-bipe.js'), 'utf8');
const EXTENSAO = fs.readFileSync(path.join(raiz, 'public/estoque/celular.html'), 'utf8');
const URL_OK = 'https://actions.google.com/sounds/v1/alarms/beep_short.ogg';
const puro = (x) => JSON.parse(JSON.stringify(x));   /* (os objetos nascem no outro contexto do vm) */

/* ── um navegador de mentira: o que tocou, na ordem ── */
function navegador(opc) {
  const o = Object.assign({ audio: true, ctx: true, vibrar: true, play: 'ok', estado: 'running', audioQuebra: false }, opc || {});
  const ev = [], ctxs = [];
  class Audio {
    constructor(u) { if (o.audioQuebra) throw new Error('sem áudio'); this.src = u; this.currentTime = 7; this.preload = ''; ev.push(['audio', u]); }
    play() { ev.push(['play', this.src, this.preload, this.currentTime]); return o.play === 'falha' ? Promise.reject(new Error('NotSupportedError')) : Promise.resolve(); }
  }
  const param = (nome) => ({ setValueAtTime: (v, t) => ev.push([nome, 'set', v, t]), linearRampToValueAtTime: (v, t) => ev.push([nome, 'linear', v, t]), exponentialRampToValueAtTime: (v, t) => ev.push([nome, 'exp', v, t]) });
  class AudioContext {
    constructor() { this.currentTime = 10; this.destination = { destino: true }; this.state = o.estado; ctxs.push(this); }
    resume() { ev.push(['resume']); this.state = 'running'; }
    createOscillator() { const os = { type: 'sine', frequency: param('freq'), connect: (d) => ev.push(['liga', 'osc']), start: (t) => ev.push(['start', os.type, t]), stop: (t) => ev.push(['stop', t]) }; return os; }
    createGain() { return { gain: param('ganho'), connect: (d) => ev.push(['liga', d && d.destino ? 'saida' : 'outro']) }; }
  }
  const ctx = { console, Promise, Error };
  if (o.audio) ctx.Audio = Audio;
  if (o.vibrar) ctx.navigator = { vibrate: (p) => { ev.push(['vibra', p]); return true; } };
  ctx.window = o.ctx ? { AudioContext } : {};
  vm.createContext(ctx);
  vm.runInContext(SOM, ctx);
  return { ctx, ev: () => puro(ev), limpar: () => { ev.length = 0; }, ctxs };
}
const folga = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };

(async () => {
  /* ═══ A — o mesmo do 📱 Estoque (celular) ═══ */
  { assert.ok(EXTENSAO.includes('<source src="' + URL_OK + '" type="audio/ogg">'), 'a extensão toca este arquivo no bipe lido');
    for (const t of ['osc.type = "sawtooth";', 'osc.frequency.setValueAtTime(260, ctx.currentTime);', 'osc.frequency.linearRampToValueAtTime(120, ctx.currentTime + 0.35);',
      'gain.gain.setValueAtTime(0.001, ctx.currentTime);', 'gain.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 0.03);', 'gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);',
      'osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.38);', 'function vibrarErro() { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }']) assert.ok(EXTENSAO.includes(t), 'a extensão: ' + t); }

  /* ═══ B — a peça ═══ */
  { const N = navegador();
    assert.deepStrictEqual(N.ev(), [['audio', URL_OK]], 'o arquivo do bipe lido já nasce carregando');
    N.limpar(); N.ctx.somBipe(true); await folga();
    assert.deepStrictEqual(N.ev(), [['play', URL_OK, 'auto', 0]], 'o lido: o arquivo, do começo (o bipe seguido não espera o de antes acabar), sem vibrar');
    N.limpar(); N.ctx.somBipe(false);
    assert.deepStrictEqual(N.ev(), [['vibra', [200, 100, 200]], ['freq', 'set', 260, 10], ['freq', 'linear', 120, 10.35], ['ganho', 'set', 0.001, 10], ['ganho', 'linear', 0.5, 10.03], ['ganho', 'exp', 0.001, 10.38],
      ['liga', 'osc'], ['liga', 'saida'], ['start', 'sawtooth', 10], ['stop', 10.38]], 'o com erro: vibra duas vezes e o "bzzz" que desce, como a extensão');
    N.limpar(); N.ctx.somBipe(false); N.ctx.somBipe(true); await folga();
    assert.strictEqual(N.ctxs.length, 1, 'um áudio só pra tela inteira (não um por bipe)');
    for (const v of [undefined, null, 0, 1, 'sim', {}]) { N.limpar(); N.ctx.somBipe(v); await folga(); assert.deepStrictEqual(N.ev(), [], 'só true e false tocam: ' + String(v)); } }
  /* o arquivo que não toca (sem internet, o iPhone sem .ogg): o apito do próprio navegador, curto */
  { const N = navegador({ play: 'falha' }); N.limpar(); N.ctx.somBipe(true); await folga();
    assert.deepStrictEqual(N.ev(), [['play', URL_OK, 'auto', 0], ['freq', 'set', 900, 10], ['ganho', 'set', 0.12, 10], ['liga', 'osc'], ['liga', 'saida'], ['start', 'square', 10], ['stop', 10.07]], 'o apito no lugar'); }
  { const N = navegador({ audioQuebra: true }); N.ctx.somBipe(true); await folga();
    assert.deepStrictEqual(N.ev().map((e) => e[0] + (e[0] === 'start' ? ' ' + e[1] : '')).filter((x) => x !== 'liga'), ['freq', 'ganho', 'start square', 'stop'], 'o navegador que não cria o áudio: o apito'); }
  /* o áudio que o celular deixou dormindo: acorda antes */
  { const N = navegador({ estado: 'suspended' }); N.limpar(); N.ctx.somBipe(false);
    assert.deepStrictEqual(N.ev().slice(0, 2).map((e) => e[0]), ['vibra', 'resume']); }
  /* sem som nenhum: segue calado, sem erro */
  { const N = navegador({ audio: false, ctx: false, vibrar: false });
    assert.doesNotThrow(() => { N.ctx.somBipe(true); N.ctx.somBipe(false); });
    assert.deepStrictEqual(N.ev(), []); }
  { const N = navegador({ audio: false }); N.ctx.somBipe(true);
    assert.deepStrictEqual(N.ev().filter((e) => e[0] === 'start'), [['start', 'square', 10]], 'sem o Audio: o apito'); }

  /* ═══ C — as telas de bipar com a peça (uma vez, inteira, num <script> dela) ═══ */
  { const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
    const telas = { separar: require('../lib/checkout/painel/separar').renderizar(marca), localizacao: require('../lib/checkout/painel/localizacao').renderizar(marca), contagem: require('../lib/checkout/painel/contagem').renderizar(marca) };
    for (const [nome, h] of Object.entries(telas)) {
      const blocos = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      assert.deepStrictEqual([blocos.filter((b) => b === SOM).length, h.split('function somBipe(ok){').length - 1, h.includes('{{SOM_JS}}')], [1, 1, false], nome + ': a peça inteira, uma vez');
    }
    /* na Contagem, depois do <script> da tela (os testes dela leem o 1º); a tela chama pelo somDoBipe, que fica calado sem a peça (a
       tela servida do arquivo da pasta da empresa, o jeito antigo) */
    const bc = [...telas.contagem.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.deepStrictEqual([bc.length, bc[1] === SOM, bc[0].includes("const MOD = '")], [2, true, true]); }

  /* ═══ D — a busca da Contagem (procurar → buscarPorNome), o código da tela rodado aqui ═══ */
  { const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
    const js = /<script>([\s\S]*?)<\/script>/.exec(require('../lib/checkout/painel/contagem').renderizar(marca))[1];
    const i = js.indexOf('async function procurar(){'), f = js.indexOf('function renderListaBusca(', i);
    assert.ok(i > 0 && f > i && js.slice(i, f).includes('function somDoBipe(ok){') && js.slice(i, f).includes('async function buscarPorNome('), 'os marcadores da busca estão na ordem');
    const rodar = async (q, resp, comPeca) => {
      const sons = [], mostrou = [], listou = [];
      const el = { value: q, innerHTML: '' };
      const fetch = async (u) => ({ json: async () => (String(u).includes('/buscar-produto?') ? resp.codigo : resp.nome) });
      const ctx = { document: { getElementById: () => el }, fetch, encodeURIComponent, clearTimeout() {}, setTimeout, Promise, String, Array, Math, console,
        MOD: '/g', esc: (s) => String(s), PASSOS: [50, 100, 200], MODO_LISTA: 'tudo', _nPassos: 0, _seqBusca: 0, _tDigita: null,
        mostrarProduto: (p) => mostrou.push(p.sku), renderListaBusca: (l) => listou.push(l.length) };
      if (comPeca !== false) ctx.somBipe = (v) => sons.push(v);
      vm.createContext(ctx);
      vm.runInContext(js.slice(i, f), ctx);
      await ctx.procurar();
      return { sons, mostrou, listou, aviso: el.innerHTML };
    };
    const P = { ok: true, produto: { sku: 'LX-80' } }, NADA = { ok: true, itens: [], total: 0, indice_completo: true }, UM = { ok: true, itens: [{ sku: 'LX-80' }], total: 1 };
    assert.deepStrictEqual(await rodar('7891234567895', { codigo: P }), { sons: [true], mostrou: ['LX-80'], listou: [], aviso: '<span class="dim">procurando…</span>' }, 'o código achado: o lido');
    const naoAchou = await rodar('7899999999999', { codigo: { ok: false }, nome: NADA });
    assert.deepStrictEqual([naoAchou.sons, /Nada encontrado para <b>7899999999999<\/b> \(nem como código, nem no nome\)/.test(naoAchou.aviso)], [[false], true], 'o código que não é de nada: o com erro');
    assert.deepStrictEqual((await rodar('LX80', { codigo: { ok: false }, nome: UM })).sons, [], 'não é código, mas o nome achou: a lista pra tocar, sem som');
    assert.deepStrictEqual((await rodar('lixa grossa', { nome: NADA })).sons, [], 'o nome digitado (não é bipe): sem som, mesmo sem achar');
    assert.deepStrictEqual((await rodar('7891234567895', { codigo: P }, false)).mostrou, ['LX-80'], 'sem a peça: calada, e a busca segue'); }

  /* ═══ E — a câmera não apita junto: o som é o da tela, no Enter que ela manda ═══ */
  { const CAM = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/camera-galpao.js'), 'utf8');
    const montar = (comSom) => {
      const N = navegador();
      const campo = { value: '', dispatchEvent() {} };
      Object.assign(N.ctx, { document: { body: { contains: () => true }, getElementById: () => null, addEventListener() {} }, KeyboardEvent: class { constructor(t, o) { this.type = t; Object.assign(this, o); } }, Date: { now: () => 5000 } });
      N.ctx.navigator.mediaDevices = undefined;
      if (!comSom) vm.runInContext('somBipe = undefined;', N.ctx);
      vm.runInContext(CAM, N.ctx);
      vm.runInContext('prepararSom();', N.ctx);
      N.limpar();
      return { N, campo };
    };
    { const { N } = montar(true); vm.runInContext('bipCamera();', N.ctx);
      assert.deepStrictEqual(N.ev(), [['vibra', 60]], 'com o som da tela: só vibra (sem o apito da câmera)'); }
    { const { N } = montar(false); vm.runInContext('bipCamera();', N.ctx);
      assert.deepStrictEqual(N.ev().map((e) => e[0]).filter((x) => x === 'vibra' || x === 'start'), ['vibra', 'start'], 'sem o som da tela (a câmera sozinha): o apito dela, como antes'); }
    { const { N, campo } = montar(true); N.ctx.__campo = campo;
      vm.runInContext("camAlvo = { campo: __campo, somar: true }; lidoCamera('12');", N.ctx);
      assert.deepStrictEqual([N.ev()[0], campo.value], [['vibra', [200, 100, 200]], ''], 'o número curto que a câmera leu contando: não entra, e é o com erro'); } }

  console.log('ok — o som do bipe: o mesmo do 📱 Estoque (celular) (o arquivo do lido, o "bzzz" e o vibrar do com erro; sem som, calado ou o apito), uma vez em cada tela de bipar (📦 Separar, 📍 Mapeamento, Contagem), a busca da Contagem tocando o certo, e a câmera sem apitar junto');
})().catch((e) => { console.error(e); process.exit(1); });
