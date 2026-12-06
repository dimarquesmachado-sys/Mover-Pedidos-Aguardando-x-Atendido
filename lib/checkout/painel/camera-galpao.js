/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   CÂMERA DO CELULAR COMO LEITOR (03/12/2026) — peça da TELA do Mapeamento de Estoque (entra inteira no <script>, no
   lugar do CAMERA_JS — lib/checkout/painel/localizacao.js). O dono: "configura pra gente conseguir bipar usando a câmera do
   celular".

   Cada campo de bipar ganha um 📷 ao lado (só em aparelho de toque com câmera e página segura — no computador, o leitor
   de sempre). O que a câmera lê entra no campo EXATAMENTE como o leitor de código de barras faria: o código e um Enter —
   a tela trata igual (a posição, o produto, a etiqueta da próxima posição, o código de outro produto…).
   - Campo de achar (a posição, o produto, o destino do Mover): uma leitura e a câmera fecha.
   - Campo de QUANTIDADE (`somar`): a câmera fica aberta e cada leitura soma 1 (o código vai DEPOIS do número, como o
     leitor faz). O MESMO código só conta de novo depois de PAUSA_MESMO_MS — a câmera lê o mesmo código várias vezes por
     segundo enquanto ele está na frente dela; tira o produto, põe o próximo. Outro código entra na hora (a tela diz se não
     é deste produto).
   A biblioteca (html5-qrcode, a mesma do celular.html do estoque) só é baixada no primeiro 📷 — quem não usa a câmera não
   paga nada. Usa o leitor do próprio aparelho (BarcodeDetector) quando ele tem.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const CAMERA_LIB = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
const PAUSA_MESMO_MS = 1500;
/* A NITIDEZ DA LEITURA: a biblioteca lê uma cópia do vídeo do tamanho que ele tem NA TELA — num celular (300 e poucos pontos
   de largura) a etiqueta da posição (Code 128, barras finas) vira um borrão e não lê nunca. O leitor é montado CAM_ESCALA
   vezes maior e encolhido de volta no desenho (transform): na tela fica igual, a cópia que ela lê tem 3× os pontos. E o
   vídeo é pedido em alta (1920×1080) */
const CAM_ESCALA = 3;
let camLib = null, camSessao = null, camFim = Promise.resolve(), camAlvo = null, camUltimo = { codigo: '', em: 0 }, camLidos = 0, camVez = 0;

/* o 📷 só onde ele serve: tela de toque (celular/tablet), câmera disponível e página segura (https) */
function temCamera(){
  try {
    return !!(window.isSecureContext && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  } catch (e) { return false; }
}

/* o visual: o 📷 como o do "Estoque (celular)" (quadrado, borda verde) e o quadro da câmera por cima da tela */
function estiloCamera(){
  if (document.getElementById('camEstilo')) return;
  const st = document.createElement('style');
  st.id = 'camEstilo';
  st.textContent = 'button.bt-cam,.lancar-acao button.bt-cam{flex:none;margin-left:6px;width:48px;min-width:48px;height:48px;padding:0;font-size:22px;line-height:1;border:2px solid var(--confere,#3ddc84);background:var(--carta2,#1b2439)}' +
    '.cam-quadro{position:fixed;top:0;left:0;width:100vw;height:100%;box-sizing:border-box;z-index:60;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:12px}' +
    '.cam-caixa{box-sizing:border-box;width:min(440px,100%);max-height:100%;overflow:auto;background:var(--carta,#141b2e);border:1px solid var(--linha,#273149);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px}' +
    '.cam-tit{font-weight:700;font-size:16px}#camJanela{width:100%;min-height:120px;border-radius:10px;overflow:hidden;background:#000}#camLeitor{width:' + (CAM_ESCALA * 100) + '%;transform:scale(' + (1 / CAM_ESCALA) + ');transform-origin:0 0}' +
    '.cam-msg{min-height:20px;font-size:14px}.cam-msg.erro{color:var(--difere,#ff6b6b)}.cam-msg.ok{color:var(--confere,#3ddc84)}' +
    '#camFechar{padding:12px;font-size:16px}';
  document.head.appendChild(st);
}

/* põe o 📷 logo depois do campo (uma vez por campo) — ou depois de `opc.depoisDe` (o rótulo que embrulha o campo) */
function botaoCamera(campo, opc){
  if (!campo || campo.dataset.camera || !temCamera()) return null;
  estiloCamera();
  campo.dataset.camera = (opc && opc.somar) ? 'somar' : '1';
  const bt = document.createElement('button');
  bt.type = 'button';
  bt.className = 'bt-cam';
  bt.textContent = '📷';
  bt.title = (opc && opc.somar) ? 'Contar com a câmera: cada leitura soma 1' : 'Ler o código com a câmera do celular';
  bt.setAttribute('aria-label', bt.title);
  bt.addEventListener('click', () => abrirCamera(campo, !!(opc && opc.somar)));
  ((opc && opc.depoisDe) || campo).insertAdjacentElement('afterend', bt);
  return bt;
}

/* baixa a biblioteca uma vez (falhou: a próxima tentativa baixa de novo) */
function carregarCamera(){
  if (typeof window.Html5Qrcode === 'function') return Promise.resolve();
  if (camLib) return camLib;
  camLib = new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = CAMERA_LIB; s.async = true;
    s.onload = () => (typeof window.Html5Qrcode === 'function' ? ok() : falha(new Error('a câmera não carregou')));
    s.onerror = () => falha(new Error('sem internet pra carregar a câmera'));
    document.head.appendChild(s);
  }).catch((e) => { camLib = null; throw e; });
  return camLib;
}

/* o quadro da câmera: nasce na primeira vez, por cima da tela */
function quadroCamera(){
  let q = document.getElementById('camQuadro');
  if (q) return q;
  estiloCamera();
  q = document.createElement('div');
  q.id = 'camQuadro'; q.className = 'cam-quadro'; q.hidden = true;
  q.setAttribute('role', 'dialog'); q.setAttribute('aria-modal', 'true'); q.setAttribute('aria-label', 'Ler com a câmera');
  q.innerHTML = '<div class="cam-caixa"><div class="cam-tit" id="camTit">📷 Aponte pro código</div><div id="camJanela"><div id="camLeitor"></div></div>' +
    '<div class="cam-msg" id="camMsg" aria-live="polite"></div><button type="button" id="camFechar">Fechar a câmera</button></div>';
  document.body.appendChild(q);
  document.getElementById('camFechar').addEventListener('click', () => fecharCamera());
  return q;
}
function msgCamera(t, tipo){ const m = document.getElementById('camMsg'); if (m) { m.textContent = t || ''; m.className = 'cam-msg' + (tipo ? ' ' + tipo : ''); } }

/* UMA SESSÃO por abertura (Codex #1100): o leitor é DELA — fechar enquanto a câmera ainda está ligando (a pergunta da
   permissão, o vídeo subindo) não tem o que parar ainda; quem para é a própria sessão, assim que o `start` termina. Sem
   isso a câmera ficava ligada atrás do quadro fechado. E a próxima abertura espera a anterior soltar a câmera (`camFim`):
   dois leitores no mesmo quadro brigam pelo vídeo */
async function abrirCamera(campo, somar){
  const q = quadroCamera(), vez = ++camVez;
  encerrarSessao();   /* (tocou no 📷 de novo com uma aberta: a de antes sai) */
  camAlvo = { campo, somar }; camUltimo = { codigo: '', em: 0 }; camLidos = 0;
  document.getElementById('camTit').textContent = somar ? '📷 Contando: aponte pra cada unidade' : '📷 Aponte pro código';
  q.hidden = false;
  msgCamera('abrindo a câmera…');
  prepararSom();   /* dentro do toque: o celular só deixa o apito nascer num gesto da pessoa */
  try { await carregarCamera(); await camFim; }
  catch (e) { if (vez === camVez) msgCamera('⚠️ ' + e.message + ' — use o leitor ou digite', 'erro'); return; }
  if (vez !== camVez || q.hidden) return;   /* fechou (ou abriu de novo) enquanto baixava */
  const F = window.Html5QrcodeSupportedFormats || {};
  const formatos = ['EAN_13', 'EAN_8', 'CODE_128', 'CODE_39', 'UPC_A', 'UPC_E', 'ITF', 'QR_CODE'].map((k) => F[k]).filter((x) => x != null);
  const s = { leitor: null, ligada: false, fechar: false };
  let solta; camFim = new Promise((ok) => { solta = ok; });
  s.solta = solta; camSessao = s;
  try {
    s.leitor = new window.Html5Qrcode('camLeitor', { verbose: false, formatsToSupport: formatos, experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
    await s.leitor.start({ facingMode: 'environment' }, { fps: 12, qrbox: areaDeLeitura, videoConstraints: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } },
      (texto) => { if (camSessao === s) lidoCamera(texto); }, () => {});
    vigiarJanela();
    s.ligada = true;
    if (s.fechar) { desligarSessao(s); return; }   /* fecharam enquanto ligava: agora dá pra parar */
    msgCamera(somar ? 'cada leitura soma 1 — tire o produto e ponha o próximo' : 'ponha o código dentro do quadro — se não ler, chegue mais perto');
  } catch (e) {
    try { if (s.leitor && s.leitor.clear) s.leitor.clear(); } catch (e2) { /* nada pra limpar */ }
    s.solta();
    if (camSessao === s) { camSessao = null; msgCamera('⚠️ não deu pra abrir a câmera — permita o acesso à câmera nas configurações do navegador', 'erro'); }
  }
}
/* a área de leitura acompanha o TAMANHO do vídeo no aparelho (90% da largura): um quadro fixo de 280 não cabe no celular
   estreito (320 de tela) — a biblioteca recusa o quadro maior que o vídeo e a câmera ficava aberta sem ler nada. E quanto
   maior a área, mais fácil o código de barras caber inteiro */
function areaDeLeitura(larg, alt){
  const w = Math.max(50, Math.floor(larg * 0.9)), h = Math.max(50, Math.floor(Math.min(alt * 0.7, w * 0.6)));
  return { width: Math.min(w, Math.floor(larg)), height: Math.min(h, Math.floor(alt)) };
}
/* a janela (o que aparece) fica da altura do leitor encolhido */
function ajustarJanela(){
  const j = document.getElementById('camJanela'), l = document.getElementById('camLeitor');
  if (j && l && l.offsetHeight) j.style.height = Math.ceil(l.offsetHeight / CAM_ESCALA) + 'px';
}
/* o vídeo só diz a altura dele depois de começar (e muda se o celular vira): a janela acompanha */
let camOlho = null;
function vigiarJanela(){
  ajustarJanela();
  const l = document.getElementById('camLeitor');
  if (!camOlho && l && typeof window.ResizeObserver === 'function') { camOlho = new window.ResizeObserver(() => ajustarJanela()); camOlho.observe(l); }
  if (!camOlho) [200, 600, 1500].forEach((ms) => setTimeout(ajustarJanela, ms));
}
/* para o vídeo DESTA sessão e solta a câmera pra próxima (sempre solta, mesmo se o parar falhar) */
function desligarSessao(s){
  let p;
  try { p = Promise.resolve(s.leitor.stop()).then(() => s.leitor.clear && s.leitor.clear()); } catch (e) { p = Promise.resolve(); }
  p.catch(() => {}).then(() => s.solta());
}
/* a sessão aberta sai: ligada, para já; ainda ligando, fica marcada e para quando o `start` terminar */
function encerrarSessao(){
  const s = camSessao; camSessao = null;
  if (!s) return;
  s.fechar = true;
  if (s.ligada) desligarSessao(s);
}

/* uma leitura: o código entra no campo como o leitor faria (o código e o Enter) */
function lidoCamera(texto){
  const a = camAlvo, codigo = String(texto || '').trim();
  if (!a || !codigo) return;
  /* a tela trocou (outra posição, o card fechou) com a câmera aberta: o campo não existe mais — fecha, sem escrever no nada */
  if (!document.body.contains(a.campo)) { fecharCamera(); return; }
  const agora = Date.now();
  if (a.somar && codigo === camUltimo.codigo && agora - camUltimo.em < PAUSA_MESMO_MS) return;   /* o mesmo, ainda na frente da câmera */
  camUltimo = { codigo, em: agora };
  /* na quantidade, um código só de números curtos (menos de 8) a tela leria como a QUANTIDADE digitada — e lançaria. Produto
     bipado é EAN (8+) ou SKU com letra: esse não entra */
  if (a.somar && /^\d{1,7}$/.test(codigo)) { msgCamera('⚠️ não contou: ' + codigo + ' não é código de produto', 'erro'); if (typeof somBipe === 'function') somBipe(false); return; }
  bipCamera();
  if (!a.somar) fecharCamera();
  const antes = String(a.campo.value || '').trim();
  a.campo.value = a.somar ? antes + codigo : codigo;
  a.campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  if (!a.somar) return;
  const n0 = /^\d+$/.test(antes) ? Number(antes) : 0, depois = String(a.campo.value || '').trim();
  if (/^\d+$/.test(depois) && Number(depois) === n0 + 1) { camLidos++; msgCamera('✅ +1 — na quantidade: ' + depois + ' (' + camLidos + ' lido(s) com a câmera)', 'ok'); return; }
  /* não somou (outro produto, a etiqueta de uma posição…): a câmera lê o vizinho sem querer com mais facilidade que o
     leitor — a contagem que já estava no campo NÃO se perde */
  if (!/^\d+$/.test(depois) || Number(depois) !== n0) a.campo.value = /^\d+$/.test(antes) ? antes : '';
  msgCamera('⚠️ não contou: ' + codigo + ' não é deste produto — a quantidade continua ' + (a.campo.value || '0'), 'erro');
}

/* o "bip" de quem leu (como o do "Estoque (celular)"): vibra e apita curto — sem som ou sem vibrar, segue */
let camSom = null;
function prepararSom(){
  try {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    camSom = camSom || new A();
    if (camSom.state === 'suspended' && camSom.resume) camSom.resume();
  } catch (e) { /* sem som */ }
}
function bipCamera(){
  try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { /* sem vibrar */ }
  if (typeof somBipe === 'function') return;   /* (06/12: a tela com o som do bipe toca o dela — lido ou com erro — no Enter que vem a seguir) */
  try {
    if (!camSom) return;
    const o = camSom.createOscillator(), g = camSom.createGain();
    o.frequency.value = 1400; g.gain.value = 0.08;
    o.connect(g); g.connect(camSom.destination);
    o.start(); o.stop(camSom.currentTime + 0.08);
  } catch (e) { /* sem som */ }
}

function fecharCamera(){
  camVez++;
  encerrarSessao();
  const q = document.getElementById('camQuadro');
  if (q) q.hidden = true;
  const a = camAlvo; camAlvo = null;
  if (a && a.somar && a.campo && document.body.contains(a.campo)) a.campo.focus();   /* a quantidade: o Enter de lançar é dele */
}
/* o celular foi pro bolso / outra aba / outro app com a câmera aberta: fecha (não fica gastando bateria nem segurando a
   câmera); voltando, é só tocar no 📷 de novo */
document.addEventListener('visibilitychange', () => { if (document.hidden && camAlvo) fecharCamera(); });
