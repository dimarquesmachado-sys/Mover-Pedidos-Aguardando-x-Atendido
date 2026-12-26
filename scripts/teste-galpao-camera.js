'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* scripts/teste-galpao-camera.js — A CÂMERA DO CELULAR COMO LEITOR no Mapeamento de Estoque (03/12/2026)

   O dono: "configura pra gente conseguir bipar usando a câmera do celular" (e o "Estoque (celular)" do checkout já tinha
   o 📷). A peça lib/checkout/painel/camera-galpao.js roda aqui DE VERDADE, num documento de mentira: o 📷 só no celular,
   a biblioteca baixada no primeiro toque, a leitura entrando no campo como o leitor (o código e o Enter), a quantidade
   somando 1 por leitura sem contar o mesmo código parado na frente da câmera, sem perder a contagem numa leitura errada. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const raiz = path.join(__dirname, '..');
const FONTE = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/camera-galpao.js'), 'utf8');

/* ── um documento de mentira, só o que a peça usa ── */
function mundo(opc) {
  const o = Object.assign({ seguro: true, toque: true, camera: true }, opc || {});
  const ids = {}, scripts = [], vibrou = [], construidos = [], iniciados = [];
  let agora = 1000000;
  class El {
    constructor(tag) { this.tagName = String(tag).toUpperCase(); this.dataset = {}; this.style = {}; this.attrs = {}; this.ouvintes = {}; this.hidden = false; this.value = ''; this.textContent = ''; this.className = ''; this.pai = null; this.depois = []; this._id = ''; this._html = ''; this.focado = 0; }
    get id() { return this._id; }
    set id(v) { this._id = v; ids[v] = this; }
    get innerHTML() { return this._html; }
    set innerHTML(v) { this._html = v; for (const m of String(v).matchAll(/<(\w+)[^>]*\bid="([^"]+)"/g)) { const e = new El(m[1]); e.id = m[2]; e.pai = this; } }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    addEventListener(t, f) { (this.ouvintes[t] = this.ouvintes[t] || []).push(f); }
    dispatchEvent(ev) { ev.target = ev.target || this; for (const f of this.ouvintes[ev.type] || []) f(ev); if (ev.bubbles && this.pai) this.pai.dispatchEvent(ev); return true; }
    click() { this.dispatchEvent({ type: 'click' }); }
    insertAdjacentElement(onde, el) { assert.strictEqual(onde, 'afterend'); el.pai = this.pai; this.depois.push(el); return el; }
    appendChild(el) { el.pai = this; if (el.tagName === 'SCRIPT') scripts.push(el); return el; }
    focus() { this.focado++; }
  }
  const head = new El('head'), body = new El('body');
  const docOuv = {};
  const document = {
    head, body, hidden: false,
    createElement: (t) => new El(t),
    getElementById: (id) => ids[id] || null,
    addEventListener: (t, f) => { (docOuv[t] = docOuv[t] || []).push(f); },
  };
  body.contains = (el) => { for (let e = el; e; e = e.pai) if (e === body) return true; return false; };
  class KeyboardEvent { constructor(type, init) { this.type = type; Object.assign(this, init); } }
  const ctx = {
    document, KeyboardEvent, console, Promise, String, Number, Object, Error,
    isSecureContext: o.seguro,
    matchMedia: (q) => ({ matches: q === '(pointer: coarse)' && o.toque }),
    navigator: { mediaDevices: o.camera ? { getUserMedia: () => {} } : undefined, vibrate: (ms) => { vibrou.push(ms); return true; } },
    Date: { now: () => agora },
    setTimeout,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(FONTE, ctx);
  /* a biblioteca de mentira (o que o html5-qrcode expõe e a peça usa) */
  const lib = { falhaStart: null, falhaStop: null, segura: false, parados: 0, limpos: 0, oks: [] };
  function instalarLib() {
    ctx.Html5QrcodeSupportedFormats = { QR_CODE: 0, CODE_39: 2, CODE_128: 5, EAN_13: 9, EAN_8: 10, ITF: 8, UPC_A: 14, UPC_E: 15 };
    ctx.Html5Qrcode = function (id, cfg) {
      construidos.push({ id, cfg });
      /* `lib.segura`: o start fica pendente (a pergunta da permissão) até lib.soltaStart(); parar antes de ligar FALHA, como a de verdade */
      this.start = (cam, conf, ok) => { iniciados.push({ cam, conf }); lib.ok = ok; lib.oks.push(ok);
        if (lib.falhaStart) return Promise.reject(lib.falhaStart);
        if (lib.segura) return new Promise((r) => { lib.soltaStart = () => { this.ligada = true; r(); }; });
        this.ligada = true; return Promise.resolve(); };
      this.stop = () => { if (!this.ligada) return Promise.reject(new Error('Cannot stop, scanner is not running')); this.ligada = false; lib.parados++; return lib.falhaStop ? Promise.reject(lib.falhaStop) : Promise.resolve(); };
      this.clear = () => { lib.limpos++; };
    };
  }
  const campo = (id, aoEnter) => { const c = new El('input'); c.id = id; c.pai = body; if (aoEnter) c.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') aoEnter(c, ev); }); return c; };
  return { ctx, ids, scripts, vibrou, construidos, iniciados, lib, instalarLib, campo, body, El, document, esconder: () => { document.hidden = true; for (const f of docOuv.visibilitychange || []) f(); document.hidden = false; }, passar: (ms) => { agora += ms; } };
}
const folga = () => new Promise((ok) => setImmediate(ok));
const puro = (x) => JSON.parse(JSON.stringify(x));   /* (os objetos nascem no outro contexto do vm) */

(async () => {
  /* 1. o 📷 só no celular com câmera e página segura — no computador (sem toque), em http ou sem câmera: nada */
  for (const opc of [{ toque: false }, { seguro: false }, { camera: false }]) {
    const M = mundo(opc), c = M.campo('fIr');
    assert.deepStrictEqual([M.ctx.botaoCamera(c), c.depois.length, M.ctx.document.getElementById('camEstilo')], [null, 0, null], JSON.stringify(opc));
  }

  /* 2. o 📷 logo depois do campo (ou do rótulo que o embrulha), um por campo, com o estilo uma vez */
  const M = mundo(), enters = [];
  const fIr = M.campo('fIr', (c, ev) => enters.push([c.id, c.value, ev.bubbles]));
  const bt = M.ctx.botaoCamera(fIr);
  assert.ok(bt && fIr.depois[0] === bt && bt.textContent === '📷' && bt.type === 'button' && bt.title === 'Ler o código com a câmera do celular' && bt.attrs['aria-label'] === bt.title);
  assert.deepStrictEqual([M.ctx.botaoCamera(fIr), fIr.depois.length, fIr.dataset.camera], [null, 1, '1'], 'um 📷 por campo');
  const rot = new M.El('label'), q = M.campo('fQtd'); rot.pai = M.body; q.pai = rot;
  const btq = M.ctx.botaoCamera(q, { somar: true, depoisDe: rot });
  assert.deepStrictEqual([rot.depois[0] === btq, q.depois.length, q.dataset.camera, btq.title], [true, 0, 'somar', 'Contar com a câmera: cada leitura soma 1']);
  const est = M.ctx.document.getElementById('camEstilo');
  assert.ok(est && est.textContent.includes('button.bt-cam,.lancar-acao button.bt-cam{flex:none;margin-left:6px;width:48px;min-width:48px;height:48px;padding:0;font-size:22px;line-height:1;border:2px solid var(--confere,#3ddc84)'), 'o 📷 como o do Estoque (celular)');

  /* 3. o primeiro toque baixa a biblioteca (a mesma do Estoque (celular)); só depois dela a câmera liga — a de trás */
  bt.click(); await folga();
  assert.deepStrictEqual([M.scripts.length, M.scripts[0].src, M.ids.camQuadro.hidden, M.construidos.length, M.ids.camMsg.textContent],
    [1, 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js', false, 0, 'abrindo a câmera…']);
  M.instalarLib(); M.scripts[0].onload(); await folga(); await folga();
  assert.deepStrictEqual(puro(M.construidos), [{ id: 'camLeitor', cfg: { verbose: false, formatsToSupport: [9, 10, 5, 2, 14, 15, 8, 0], experimentalFeatures: { useBarCodeDetectorIfSupported: true } } }]);
  assert.deepStrictEqual(puro(M.iniciados.map((x) => [x.cam, x.conf.fps, x.conf.videoConstraints])), [[{ facingMode: 'environment' }, 12, { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }]]);
  assert.strictEqual(M.ids.camMsg.textContent, 'ponha o código dentro do quadro — se não ler, chegue mais perto');
  /* A ÁREA DE LEITURA acompanha o vídeo do aparelho: um quadro fixo de 280 não cabia no celular estreito (a biblioteca
     recusa o quadro maior que o vídeo — a câmera abria e não lia nada). 90% da largura, nunca maior que o vídeo */
  { const area = M.iniciados[0].conf.qrbox;
    assert.deepStrictEqual([[960, 540], [810, 608], [300, 100], [40, 30]].map(([w, h]) => puro(area(w, h))), [{ width: 864, height: 378 }, { width: 729, height: 425 }, { width: 270, height: 70 }, { width: 40, height: 30 }]); }
  /* A NITIDEZ: o leitor é montado 3× maior e encolhido no desenho (a biblioteca lê a cópia do tamanho da tela — a etiqueta
     da posição, Code 128, virava borrão); a janela fica da altura do leitor encolhido */
  assert.ok(est.textContent.includes('#camLeitor{width:300%;transform:scale(' + (1 / 3) + ');transform-origin:0 0}') && M.ids.camQuadro.innerHTML.includes('<div id="camJanela"><div id="camLeitor"></div></div>'), 'o leitor em 3×');
  M.ids.camLeitor.offsetHeight = 601; M.ctx.ajustarJanela();
  assert.strictEqual(M.ids.camJanela.style.height, '201px');
  /* uma leitura: o código e o Enter no campo (como o leitor), a câmera fecha e para, vibra */
  M.lib.ok('  LOC-A-02-01-02 '); await folga();
  assert.deepStrictEqual([enters, M.ids.camQuadro.hidden, M.lib.parados, M.vibrou], [[['fIr', 'LOC-A-02-01-02', true]], true, 1, [60]]);
  M.lib.ok('OUTRO'); await folga();
  assert.strictEqual(enters.length, 1, 'fechada, nada mais entra');

  /* 4. a QUANTIDADE: a câmera fica aberta; cada leitura soma 1 (o código DEPOIS do número, como o leitor); o mesmo código
     parado na frente da câmera não conta de novo antes da pausa; outro produto não conta e NÃO apaga a contagem; número
     curto (a tela leria como a quantidade e lançaria) não entra */
  const EAN = '7890000000001';
  const viu = [];
  /* o que a tela faz com o Enter da quantidade (campoQtd): o EAN deste produto no fim soma 1; outro código longo apaga */
  q.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return;
    viu.push(q.value);
    if (q.value.endsWith(EAN)) q.value = String(Number(q.value.slice(0, -EAN.length) || 0) + 1);
    else if (/^\d{7,}$/.test(q.value)) q.value = '';
  });
  btq.click(); await folga(); await folga();
  assert.deepStrictEqual([M.ids.camQuadro.hidden, M.ids.camTit.textContent, M.scripts.length], [false, '📷 Contando: aponte pra cada unidade', 1], 'a biblioteca já estava: não baixa de novo');
  M.lib.ok(EAN); M.lib.ok(EAN); M.passar(800); M.lib.ok(EAN);
  assert.deepStrictEqual([q.value, viu, M.ids.camMsg.textContent], ['1', [EAN], '✅ +1 — na quantidade: 1 (1 lido(s) com a câmera)'], 'o mesmo parado na frente: uma vez');
  M.passar(1500); M.lib.ok(EAN);
  assert.deepStrictEqual([q.value, viu.slice(1)], ['2', ['1' + EAN]], 'tirou e pôs de novo: soma');
  M.lib.ok('7899999999999');
  assert.deepStrictEqual([q.value, M.ids.camMsg.className, M.ids.camMsg.textContent], ['2', 'cam-msg erro', '⚠️ não contou: 7899999999999 não é deste produto — a quantidade continua 2'], 'outro produto: a contagem fica');
  M.lib.ok('12');
  assert.deepStrictEqual([q.value, viu.length, M.ids.camMsg.textContent], ['2', 3, '⚠️ não contou: 12 não é código de produto'], 'número curto não entra');
  M.passar(1600); M.lib.ok(EAN);
  assert.deepStrictEqual([q.value, M.ids.camQuadro.hidden], ['3', false], 'e segue contando, aberta');
  const foco = q.focado;
  M.ids.camFechar.click(); await folga();
  assert.deepStrictEqual([M.ids.camQuadro.hidden, M.lib.parados, q.focado], [true, 2, foco + 1], 'fechou: o foco volta pra quantidade (o Enter de lançar)');

  /* 5. sem internet pra baixar a biblioteca: diz, e o próximo toque tenta de novo */
  { const N = mundo(), c = N.campo('fAdd'), b = N.ctx.botaoCamera(c);
    b.click(); await folga(); N.scripts[0].onerror(); await folga(); await folga();
    assert.deepStrictEqual([N.ids.camMsg.textContent, N.ids.camMsg.className], ['⚠️ sem internet pra carregar a câmera — use o leitor ou digite', 'cam-msg erro']);
    N.ids.camFechar.click(); b.click(); await folga();
    assert.strictEqual(N.scripts.length, 2, 'tenta de novo');
    /* a biblioteca chegou mas não é ela (outro arquivo): diz */
    N.scripts[1].onload(); await folga(); await folga();
    assert.strictEqual(N.ids.camMsg.textContent, '⚠️ a câmera não carregou — use o leitor ou digite'); }

  /* 6. a câmera negada (o navegador sem a permissão): diz como resolver */
  { const N = mundo(), c = N.campo('fAdd'), b = N.ctx.botaoCamera(c);
    N.instalarLib(); N.lib.falhaStart = new Error('NotAllowedError');
    b.click(); await folga(); await folga(); await folga();
    assert.deepStrictEqual([N.ids.camMsg.textContent, N.ids.camQuadro.hidden], ['⚠️ não deu pra abrir a câmera — permita o acesso à câmera nas configurações do navegador', false]); }

  /* 7. fechou enquanto a biblioteca baixava: a câmera NÃO liga depois */
  { const N = mundo(), c = N.campo('fAdd'), b = N.ctx.botaoCamera(c);
    b.click(); await folga(); N.ids.camFechar.click();
    N.instalarLib(); N.scripts[0].onload(); await folga(); await folga();
    assert.deepStrictEqual([N.construidos.length, N.ids.camQuadro.hidden], [0, true], 'fechada não liga'); }
  /* fechou e abriu de novo enquanto baixava: UMA descida só, e a câmera liga na que ficou aberta */
  { const N = mundo(), c = N.campo('fAdd'), b = N.ctx.botaoCamera(c);
    b.click(); await folga(); N.ids.camFechar.click(); b.click(); await folga();
    assert.strictEqual(N.scripts.length, 1, 'não baixa duas vezes');
    N.instalarLib(); N.scripts[0].onload(); await folga(); await folga(); await folga();
    assert.deepStrictEqual([N.construidos.length, N.iniciados.length, N.ids.camQuadro.hidden], [1, 1, false]); }

  /* 9. (Codex #1100) fechou enquanto a câmera ainda LIGAVA (a pergunta da permissão): não há o que parar ainda — quem para
     é a própria sessão quando o start termina; a câmera não fica ligada atrás do quadro fechado, e a leitura dela não entra */
  { const N = mundo(), lidos = [], c = N.campo('fAdd', (x) => lidos.push(x.value)), b = N.ctx.botaoCamera(c);
    N.instalarLib(); N.lib.segura = true;
    b.click(); await folga(); await folga();
    assert.deepStrictEqual([N.iniciados.length, N.lib.parados], [1, 0]);
    N.ids.camFechar.click(); await folga();
    assert.deepStrictEqual([N.ids.camQuadro.hidden, N.lib.parados], [true, 0], 'ainda ligando: nada pra parar');
    N.lib.soltaStart(); await folga(); await folga(); await folga();
    assert.deepStrictEqual([N.lib.parados, N.lib.limpos], [1, 1], 'ligou → para na hora');
    N.lib.ok('789'); assert.deepStrictEqual(lidos, [], 'a leitura da sessão fechada não entra');
    /* fechou e abriu de novo com a 1ª ainda ligando: a 2ª ESPERA a 1ª soltar a câmera (dois leitores no mesmo quadro brigam) */
    b.click(); await folga(); await folga(); N.ids.camFechar.click(); b.click(); await folga(); await folga();
    assert.strictEqual(N.iniciados.length, 2, 'a nova espera a de antes');
    const solta1 = N.lib.soltaStart; solta1(); await folga(); await folga(); await folga(); await folga();
    assert.deepStrictEqual([N.iniciados.length, N.lib.parados], [3, 2], 'a de antes parou, a nova ligou');
    N.lib.soltaStart(); await folga(); await folga();
    N.lib.oks[1]('VELHA'); N.lib.oks[2]('NOVA'); await folga();
    assert.deepStrictEqual(lidos, ['NOVA'], 'só a sessão de agora escreve'); }
  /* parar falhou (o aparelho): a câmera é solta mesmo assim — a próxima abertura não fica esperando pra sempre */
  { const N = mundo(), c = N.campo('fAdd'), b = N.ctx.botaoCamera(c);
    N.instalarLib(); N.lib.falhaStop = new Error('x');
    b.click(); await folga(); await folga(); await folga(); N.ids.camFechar.click(); await folga(); await folga();
    N.lib.falhaStop = null; b.click(); await folga(); await folga(); await folga();
    assert.strictEqual(N.iniciados.length, 2, 'abre de novo'); }
  /* outro 📷 tocado com uma câmera aberta: a de antes para, a nova liga (nunca duas) */
  { const N = mundo(), c = N.campo('fAdd'), b1 = N.ctx.botaoCamera(c), c2 = N.campo('fIr'), b2 = N.ctx.botaoCamera(c2);
    N.instalarLib(); b1.click(); await folga(); await folga(); await folga();
    b2.click(); await folga(); await folga(); await folga(); await folga();
    assert.deepStrictEqual([N.lib.parados, N.iniciados.length, N.ids.camQuadro.hidden], [1, 2, false]); }
  /* 10. o celular foi pro bolso / outro app com a câmera aberta: fecha e para; com ela fechada, nada */
  { const N = mundo(), c = N.campo('fAdd'), b = N.ctx.botaoCamera(c);
    N.instalarLib(); N.esconder();
    b.click(); await folga(); await folga(); await folga();
    N.esconder(); await folga();
    assert.deepStrictEqual([N.ids.camQuadro.hidden, N.lib.parados], [true, 1]); }
  /* 11. a tela trocou com a câmera aberta (o campo saiu da página): a leitura não escreve no nada — fecha */
  { const N = mundo(), lidos = [], rot = new N.El('label'), c = N.campo('fQtd', (x) => lidos.push(x.value)); rot.pai = N.body; c.pai = rot;
    const b = N.ctx.botaoCamera(c, { somar: true, depoisDe: rot });
    N.instalarLib(); b.click(); await folga(); await folga(); await folga();
    rot.pai = null;
    N.lib.ok('7890000000001'); await folga();
    assert.deepStrictEqual([lidos, c.value, N.ids.camQuadro.hidden, N.lib.parados], [[], '', true, 1]); }

  /* 8. na TELA: a peça entra no <script> (a página montada não sobra marcador), cada campo de bipar (o semTeclado: achar,
     produto da posição, destino do Mover) ganha o 📷, e as quantidades (o lançar e a ✏️ Contagem Total) contam com ela */
  const tela = require('../lib/checkout/painel/localizacao').renderizar({ LOGO: 'x.png', PREFIXO: '/girassol', NOME: 'Girassol' });
  assert.ok(tela.includes('function botaoCamera(campo, opc){') && !tela.includes('{{CAMERA_JS}}'), 'a câmera na página');
  const H = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/localizacao.html'), 'utf8');
  /* (dentro do semTeclado, a última coisa dele — o que vem antes muda com o tempo) */
  { const i0 = H.indexOf('function semTeclado(c){'), corpo = H.slice(i0, H.indexOf('\n}\n', i0) + 2);
    assert.ok(i0 > 0 && corpo.endsWith("\n  if (typeof botaoCamera === 'function') cameraNoFim(c, botaoCamera(c));\n}"), 'todo campo de bipar'); }
  /* 05/12 — o dono: "Não deixa a câmera embaixo, mas à direita da caixinha … Bem no fim da caixinha": o campo que é a linha
     inteira de um rótulo (o destino do ➡️ Mover) e o 📷 vão numa linha só deles; o que já está numa linha com botões, não */
  { const i0 = H.indexOf('function cameraNoFim(c, bt){'), fn = vm.runInNewContext('(' + H.slice(i0, H.indexOf('\n}\n', i0) + 2) + ')',
      { document: { createElement: (t) => ({ tagName: t.toUpperCase(), filhos: [], appendChild(e) { this.filhos.push(e); e.parentNode = this; } }) } });
    const pai = (tag) => ({ tagName: tag, antes: [], insertBefore(n, ref) { this.antes.push([n, ref]); n.parentNode = this; } });
    const rot = pai('LABEL'), c = { parentNode: rot }, bt = { b: 1 };
    fn(c, bt);
    assert.deepStrictEqual([rot.antes.length, rot.antes[0][0].className, rot.antes[0][1] === c, rot.antes[0][0].filhos[0] === c, rot.antes[0][0].filhos[1] === bt], [1, 'campo-cam', true, true, true], 'o campo e o 📷 numa linha, no lugar do campo');
    const linha = pai('DIV'), c2 = { parentNode: linha };
    fn(c2, bt); const rot3 = pai('LABEL'); fn({ parentNode: rot3 }, null);
    assert.deepStrictEqual([linha.antes.length, rot3.antes.length], [0, 0], 'na linha com botões, ou sem o 📷 (no computador), nada muda');
    assert.ok(H.includes('  .campo-cam{display:flex;align-items:center;margin-top:5px}\n  .campo-cam input,.forma label.quem .campo-cam input{flex:0 1 auto;min-width:0;margin-top:0}'), 'o campo encolhe o que o 📷 precisa'); }
  /* 05/12 — o dono: "esses 2 dropdown … pra celular … caberiam lado a lado": o prédio e a posição do destino, meio a meio (no celular) */
  { const i0 = H.indexOf('    .forma label.escolha{flex:1 1 100%} .forma select{width:100%;max-width:none;margin-top:6px}'), i1 = H.indexOf('    .forma label.escolha select{width:calc(50% - 4px);vertical-align:top;padding-left:8px;padding-right:4px}');
    assert.ok(i0 > 0 && i1 > i0 && H.lastIndexOf('@media (max-width:600px){', i1) > H.lastIndexOf('\n  }\n', i1), 'depois da regra do celular, dentro dela'); }
  /* 05/12 — o dono: "Nova Localização (bipar ou digitar), escreve só isso … Quantidade total a ser movida: e pronto, cabendo
     tudo numa única linha": no celular, o rótulo da quantidade numa linha só dele, e o campo, o Mover e o Fechar na de baixo
     (com o "digite" inteiro em 320); e as duas listas meio a meio também no ➡️ Mover daqui da tela do produto */
  { const ini = H.indexOf('    .forma label.escolha select{width:calc(50% - 4px)'), fim = H.indexOf('    .forma .master-marca{order:0', ini);
    assert.ok(ini > 0 && fim > ini && H.lastIndexOf('@media (max-width:600px){', ini) > H.lastIndexOf('\n  }\n', ini), 'as regras da linha do Mover dentro da do celular');
    const cel = H.slice(ini, fim);
    assert.ok(cel.includes('    #produto .sub label.escolha{flex:1 1 100%} #produto .sub label.escolha select{width:calc(50% - 4px);max-width:none;vertical-align:top;padding-left:8px;padding-right:4px}\n'), 'o prédio e a posição lado a lado no Mover daqui');
    assert.ok(cel.includes('    .forma label.qtd-mover{display:contents} .forma label.qtd-mover>span{flex:1 1 100%}\n    .forma label.qtd-mover input{flex:1 1 0;margin-top:0}'), 'o rótulo numa linha; o campo, o Mover e o Fechar na de baixo');
    assert.ok(cel.includes('    .forma label.qtd-mover~button{padding-left:8px;padding-right:8px}'), 'o Mover e o Fechar mais justos (o "digite" inteiro em 320)'); }
  assert.ok(H.includes('  .forma label.qtd-mover>span{display:block}'), 'no computador, o rótulo da quantidade em cima do campo, como os outros');
  assert.ok(H.includes("  if (typeof botaoCamera === 'function') botaoCamera(q, { somar: true, depoisDe: q.closest('label') });") &&
    H.includes("  if (typeof botaoCamera === 'function') botaoCamera(qc, { somar: true, depoisDe: qc.closest('label') });"), 'as quantidades');
  assert.ok(H.includes('    .lancar-acao label.quem{white-space:normal} .lancar-acao{flex-wrap:wrap}\n'), 'no celular estreito a linha do Lançar quebra em vez de vazar da tela');
  assert.ok(H.indexOf('<script>/*{{CAMERA_JS}}*/</script>') > 0 && H.indexOf('<script>/*{{CAMERA_JS}}*/</script>') < H.indexOf('function semTeclado(c){'), 'antes da tela');

  console.log('ok — câmera do celular: o 📷 só no celular (um por campo, como o do Estoque (celular)), a biblioteca no 1º toque, a leitura entra como o leitor (o código e o Enter), a quantidade soma 1 por leitura sem repetir o parado nem perder a contagem, sem internet/sem permissão/fechada no meio dizem');
})().catch((e) => { console.error(e); process.exit(1); });
