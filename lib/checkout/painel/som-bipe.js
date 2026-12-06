/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   O SOM DO BIPE (06/12/2026 — o dono: "Faz sair aquele som de bipe lido, e bipe com erro. Igual tinha na extensão do estoque
   celular"). O MESMO do 📱 Estoque (celular) (public/estoque/celular.html › tocarSom e vibrarErro): o bipe lido é o
   beep_short do Google; o bipe com erro é o "bzzz" que desce (260 → 120 Hz) e o celular vibra duas vezes. Nas telas de bipar
   (📦 Separar, 📍 Mapeamento, Contagem de estoque) entra inteira no lugar do SOM_JS.
   somBipe(true): o bipe valeu (achou, contou, separou) · somBipe(false): não valeu (o que a mensagem vermelha diz) · outra
   coisa (a resposta que chegou tarde, de um bipe que já não vale): nada. Sem som (o navegador sem áudio, o arquivo que não
   carregou), segue calado ou com o apito do próprio navegador — o som nunca segura a tela.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
var SOM_BIPE_OK = 'https://actions.google.com/sounds/v1/alarms/beep_short.ogg';
var somBipeAudio = null, somBipeCtx = null;
try { if (typeof Audio === 'function') { somBipeAudio = new Audio(SOM_BIPE_OK); somBipeAudio.preload = 'auto'; } } catch (e) { somBipeAudio = null; }
function somBipeTom(ok){
  var A = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!A) return;
  somBipeCtx = somBipeCtx || new A();
  if (somBipeCtx.state === 'suspended' && somBipeCtx.resume) somBipeCtx.resume();
  var c = somBipeCtx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
  if (ok) {   /* (o bipe lido sem o arquivo: um apito curto, como o do checkout) */
    o.type = 'square'; o.frequency.setValueAtTime(900, t); g.gain.setValueAtTime(0.12, t);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.07);
    return;
  }
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(260, t); o.frequency.linearRampToValueAtTime(120, t + 0.35);
  g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.38);
}
function somBipe(ok){
  if (ok !== true && ok !== false) return;
  try {
    if (!ok && typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([200, 100, 200]);
    if (ok && somBipeAudio) {
      somBipeAudio.currentTime = 0;
      var p = somBipeAudio.play();
      if (p && typeof p.catch === 'function') p.catch(function () { try { somBipeTom(true); } catch (e) { /* sem som */ } });
      return;
    }
    somBipeTom(ok);
  } catch (e) { /* sem som: segue */ }
}
