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
let camLib = null, camLeitor = null, camAlvo = null, camUltimo = { codigo: '', em: 0 }, camLidos = 0, camVez = 0;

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
    '.cam-quadro{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:12px}' +
    '.cam-caixa{width:min(440px,100%);background:var(--carta,#141b2e);border:1px solid var(--linha,#273149);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px}' +
    '.cam-tit{font-weight:700;font-size:16px}#camLeitor{width:100%;min-height:220px;border-radius:10px;overflow:hidden;background:#000}' +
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
  q.innerHTML = '<div class="cam-caixa"><div class="cam-tit" id="camTit">📷 Aponte pro código</div><div id="camLeitor"></div>' +
    '<div class="cam-msg" id="camMsg" aria-live="polite"></div><button type="button" id="camFechar">Fechar a câmera</button></div>';
  document.body.appendChild(q);
  document.getElementById('camFechar').addEventListener('click', () => fecharCamera());
  return q;
}
function msgCamera(t, tipo){ const m = document.getElementById('camMsg'); if (m) { m.textContent = t || ''; m.className = 'cam-msg' + (tipo ? ' ' + tipo : ''); } }

async function abrirCamera(campo, somar){
  const q = quadroCamera(), vez = ++camVez;
  camAlvo = { campo, somar }; camUltimo = { codigo: '', em: 0 }; camLidos = 0;
  document.getElementById('camTit').textContent = somar ? '📷 Contando: aponte pra cada unidade' : '📷 Aponte pro código';
  q.hidden = false;
  msgCamera('abrindo a câmera…');
  try { await carregarCamera(); }
  catch (e) { if (vez === camVez) msgCamera('⚠️ ' + e.message + ' — use o leitor ou digite', 'erro'); return; }
  if (vez !== camVez || q.hidden) return;   /* fechou (ou abriu de novo) enquanto baixava */
  const F = window.Html5QrcodeSupportedFormats || {};
  const formatos = ['EAN_13', 'EAN_8', 'CODE_128', 'CODE_39', 'UPC_A', 'UPC_E', 'ITF', 'QR_CODE'].map((k) => F[k]).filter((x) => x != null);
  try {
    camLeitor = new window.Html5Qrcode('camLeitor', { verbose: false, formatsToSupport: formatos, experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
    await camLeitor.start({ facingMode: 'environment' }, { fps: 12, qrbox: { width: 280, height: 150 } }, (texto) => lidoCamera(texto), () => {});
    if (vez !== camVez) { pararCamera(); return; }
    msgCamera(somar ? 'cada leitura soma 1 — tire o produto e ponha o próximo' : '');
  } catch (e) {
    camLeitor = null;
    if (vez === camVez) msgCamera('⚠️ não deu pra abrir a câmera — permita o acesso à câmera nas configurações do navegador', 'erro');
  }
}

/* uma leitura: o código entra no campo como o leitor faria (o código e o Enter) */
function lidoCamera(texto){
  const a = camAlvo, codigo = String(texto || '').trim();
  if (!a || !codigo) return;
  const agora = Date.now();
  if (a.somar && codigo === camUltimo.codigo && agora - camUltimo.em < PAUSA_MESMO_MS) return;   /* o mesmo, ainda na frente da câmera */
  camUltimo = { codigo, em: agora };
  /* na quantidade, um código só de números curtos (menos de 8) a tela leria como a QUANTIDADE digitada — e lançaria. Produto
     bipado é EAN (8+) ou SKU com letra: esse não entra */
  if (a.somar && /^\d{1,7}$/.test(codigo)) { msgCamera('⚠️ não contou: ' + codigo + ' não é código de produto', 'erro'); return; }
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
function bipCamera(){
  try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { /* sem vibrar */ }
  try {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    camSom = camSom || new A();
    const o = camSom.createOscillator(), g = camSom.createGain();
    o.frequency.value = 1400; g.gain.value = 0.08;
    o.connect(g); g.connect(camSom.destination);
    o.start(); o.stop(camSom.currentTime + 0.08);
  } catch (e) { /* sem som */ }
}

function pararCamera(){
  const l = camLeitor; camLeitor = null;
  if (l) { try { Promise.resolve(l.stop()).then(() => l.clear && l.clear()).catch(() => {}); } catch (e) { /* já parada */ } }
}
function fecharCamera(){
  camVez++;
  pararCamera();
  const q = document.getElementById('camQuadro');
  if (q) q.hidden = true;
  const a = camAlvo; camAlvo = null;
  if (a && a.somar && a.campo && document.body.contains(a.campo)) a.campo.focus();   /* a quantidade: o Enter de lançar é dele */
}
