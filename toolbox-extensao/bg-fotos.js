/* CRIAR FOTOS → GPT e Gemini (Toolbox 2.1.52, 28/12/2026). O dono, na tela Criar fotos: "eu cliquei Copiar e Abrir as IA. Mas só abriu. A foto e o prompt não foram".
   A tela manda o pedido e a foto; daqui abre (ou reaproveita) a janela de cada um e põe os dois no campo de mensagem, como um Ctrl+V.
   LIMITES, de propósito: quem ENVIA é a pessoa; nada lê a resposta nem baixa a imagem (os termos da OpenAI proíbem extrair o resultado de forma automática); só mexe na
   janela que a própria Toolbox abriu, nunca nas outras abas do GPT ou do Gemini; e só atende a tela Criar fotos do nosso servidor. */
(function (raiz) {
  'use strict';
  var SITES = {
    gpt: { nome: 'GPT', url: 'https://chatgpt.com/', host: 'chatgpt.com' },
    gemini: { nome: 'Gemini', url: 'https://gemini.google.com/app', host: 'gemini.google.com' },
  };
  var TELA = /^https:\/\/mover-pedidos-aguardando-x-atendido\.onrender\.com\/[a-z0-9-]+-drive-imagens\/fotos(?:[?#]|$)/;
  var GUARDA = 'tb_fotos_janelas';
  var espera = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* Roda DENTRO da página do GPT/Gemini: não pode usar nada de fora dela. */
  async function preencher(pedido, foto) {
    var pausa = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    /* 27/12, 23h: o ChatGPT trocou o campo (sem o nome #prompt-textarea, dentro de um fieldset). A Toolbox esperava o antigo até desistir: "só abriu a telinha do GPT".
       Agora vale o editor de texto da conversa, com ou sem nome. O <textarea> que aparece enquanto o ChatGPT carrega é provisório: não serve. */
    var campo = function () {
      var l = ['#prompt-textarea[contenteditable="true"]', 'rich-textarea .ql-editor[contenteditable="true"]', 'main .ProseMirror[contenteditable="true"]', 'main [contenteditable="true"][role="textbox"]'], j, e;
      for (j = 0; j < l.length; j++) if ((e = document.querySelector(l[j]))) return e;
      return null;
    };
    var texto = function (e) { return String((e && (e.innerText || e.textContent)) || '').replace(/\s+/g, ' ').trim(); };
    var colar = function (e, d) {
      var ev = new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true });
      /* navegador que ignora o clipboardData de quem cria o evento (Firefox): sem isto o site veria um Ctrl+V vazio */
      if (ev.clipboardData !== d) Object.defineProperty(ev, 'clipboardData', { value: d });
      e.focus(); return !e.dispatchEvent(ev);
    };
    /* quantas miniaturas há em volta do campo: o site "aceitar" o Ctrl+V não prova que a foto entrou (Codex #2216) */
    var miniaturas = function (e) { var c = e.closest('fieldset, form, input-area-v2, main') || document.body; return c.querySelectorAll('img, canvas, [style*="background-image"]').length; };
    /* foto anexada e não enviada: na janela reaproveitada ela iria junto com o pedido novo (Codex #2216) */
    var anexos = function (e) { var c = e.closest('fieldset, form, input-area-v2, input-container'); return c ? c.querySelectorAll('img[src^="blob:"], img[src^="data:image/png"], img[src^="data:image/jpeg"], [style*="blob:"], button[aria-label*="emov" i], button[aria-label*="xcluir" i]').length : 0; };
    var e = null, i;
    for (i = 0; i < 90 && !(e = campo()); i++) await pausa(500);
    if (!e) return { motivo: 'sem-campo' };
    await pausa(800);   /* o site troca o campo enquanto termina de abrir */
    e = campo() || e;
    if (texto(e) || anexos(e)) return { motivo: 'cheio' };
    var saida = { foto: null, texto: false };
    if (foto) {
      var b = atob(foto.split(',')[1]), u = new Uint8Array(b.length);
      for (i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      var d = new DataTransfer(); d.items.add(new File([u], 'foto.png', { type: 'image/png' }));
      var antes = miniaturas(e);
      if (!colar(e, d)) saida.foto = 'nao';
      else {
        saida.foto = 'nao-vi';
        for (i = 0; i < 25 && saida.foto !== 'sim'; i++) { await pausa(400); e = campo() || e; if (miniaturas(e) > antes) saida.foto = 'sim'; }
        await pausa(600);
        e = campo() || e;
      }
    }
    /* prompt comprido: o ChatGPT transforma um Ctrl+V grande em arquivo anexado. Vai em partes, quebrando entre linhas (ou entre palavras) */
    var resto = String(pedido).trim(), parte, corte, t;
    while (resto) {
      corte = resto.length;
      if (corte > 3500) { corte = resto.lastIndexOf('\n', 3500); if (corte < 1) corte = resto.lastIndexOf(' ', 3500); if (corte < 1) corte = 3500; }
      parte = resto.slice(0, corte); resto = resto.slice(corte);
      t = new DataTransfer(); t.setData('text/plain', parte);
      colar(e, t);
      if (resto) { await pausa(150); e = campo() || e; }
    }
    var liso = String(pedido).replace(/\s+/g, ' ').trim(), foi = '';
    for (i = 0; i < 10 && !saida.texto; i++) { await pausa(200); foi = texto(campo() || e); saida.texto = foi.indexOf(liso.slice(0, 40)) !== -1; saida.fim = foi.indexOf(liso.slice(-30)) !== -1; if (saida.texto && !saida.fim && i < 9) saida.texto = false; }
    return saida;
  }

  function frase(nome, r, temFoto) {
    if (r && r.motivo === 'cheio') return nome + ': já tem um texto ou uma foto não enviados lá. Envie ou apague, e clique de novo.';
    if (r && r.motivo === 'sem-campo') return nome + ': não achei o campo de mensagem. Veja se está logado nessa janela e clique de novo.';
    if (!r) return nome + ': a janela não respondeu. Espere ela terminar de abrir e clique de novo.';
    if (!r.texto) return nome + ': ' + (r.foto === 'sim' ? 'a foto foi, mas o prompt não.' : 'não consegui preencher.') + ' Use Copiar o prompt e dê Ctrl+V lá.';
    if (r.fim === false) return nome + ': o prompt pode ter ido cortado. Confira o final dele lá antes de enviar.';
    if (temFoto && r.foto === 'nao-vi') return nome + ': o prompt foi, mas não vi a foto aparecer. Olhe lá antes de enviar; se não estiver, use Copiar a foto e dê Ctrl+V.';
    if (temFoto && r.foto !== 'sim') return nome + ': o prompt foi, mas a foto não. Use Copiar a foto e dê Ctrl+V lá.';
    return nome + ': ' + (temFoto ? 'foto e prompt' : 'prompt') + ' no lugar. É só enviar.';
  }

  function criar(api) {
    var guarda = api.storage.session || api.storage.local;
    var emCurso = {};
    async function ler() { try { return (await guarda.get(GUARDA))[GUARDA] || {}; } catch (e) { return {}; } }
    /* um por vez: os dois destinos rodam juntos e não podem apagar a janela um do outro */
    var fila = Promise.resolve();
    function anotar(k, id) { fila = fila.then(async function () { var j = await ler(); j[k] = id; var o = {}; o[GUARDA] = j; await guarda.set(o); }).catch(function () {}); return fila; }

    /* a conta do Google no Gemini: 0 é a 1ª que entrou neste navegador, 1 a 2ª… ("tentando mudar de usuário … no painelzinho do gemini não muda") */
    var contaDe = function (u) { var m = /\/u\/(\d+)(?:\/|$)/.exec(new URL(u).pathname); return m ? Number(m[1]) : 0; };
    /* a janela que a Toolbox já abriu, se ainda está no site; senão, uma nova encaixada ao lado da pastinha */
    async function janela(k, vaga, conta) {
      var s = SITES[k], id = (await ler())[k];
      var url = k === 'gemini' && conta > 0 ? 'https://gemini.google.com/u/' + conta + '/app' : s.url;
      if (id != null) {
        try {
          var a = await api.tabs.get(id);
          if (a && a.url && new URL(a.url).host === s.host) {
            if (k === 'gemini' && contaDe(a.url) !== conta) { await api.tabs.update(id, { url: url }); await espera(api.passo || 1500); }
            try { await api.windows.update(a.windowId, { focused: true }); } catch (e) { /* a janela segue lá, só não veio pra frente */ } return id; }
        } catch (e) { /* foi fechada */ }
      }
      var jan = await api.windows.create(Object.assign({ url: url, type: 'popup' }, vaga || {}));
      /* navegador que abre fora da medida pedida: acerta */
      if (vaga && (jan.width !== vaga.width || jan.left !== vaga.left)) try { await api.windows.update(jan.id, vaga); } catch (e) { /* fica como abriu */ }
      var aba = (jan.tabs && jan.tabs[0]) || (await api.tabs.query({ windowId: jan.id }))[0];
      await anotar(k, aba.id);
      return aba.id;
    }

    /* AS JANELAS SEM VÃO (o dono, 28/12: "abrindo no tamanho certinho sem ficar vão"): a pastinha encosta na direita e o GPT e o Gemini dividem todo o resto.
       As medidas da página não servem direto: no Firefox o zoom da pastinha (120%) encolhe a tela que ela enxerga. A largura da própria janela, medida pelos dois
       lados, dá a escala. `sobra`: no Windows cada janela tem uma beirada invisível; elas se encostam por cima dela. */
    var n = function (v, p) { v = Number(v); return v !== null && Number.isFinite(v) ? v : p; };
    var sobra = api.sobra != null ? api.sobra : (typeof navigator !== 'undefined' && /Win/.test(navigator.platform || '') ? 8 : 0);
    /* uma janela por vez: "Os dois" chega em dois recados ao mesmo tempo, e cada um acharia que está sozinho, com a tela toda (Codex #2262) */
    var vez = Promise.resolve(), medida = {};
    function porVez(f) { var r = vez.then(f); vez = r.catch(function () {}); return r; }
    async function arrumar(este, tela, de, ks) {
      var p = null, j = await ler(), vivas = {}, k, a, w, juntos = ks.concat(Array.isArray(tela.juntos) ? tela.juntos : []);
      try { p = await api.windows.get(de.tab.windowId); if (p.type !== 'popup') p = null; } catch (e) { p = null; }
      for (k of ['gpt', 'gemini']) if (j[k] != null) try { a = await api.tabs.get(j[k]); if (a.url && new URL(a.url).host === SITES[k].host) { w = await api.windows.get(a.windowId); if (w.type === 'popup') vivas[k] = w; else vivas[k] = null; } } catch (e) { /* fechada */ }
      var esc = p && n(tela.a, 0) > 0 && p.width > 0 ? p.width / n(tela.a, 0) : 1; if (!(esc > 0.2 && esc < 6)) esc = 1;
      /* o recado mediu a pastinha ANTES de ela ser acertada aqui: mesma medida, mesma escala (Codex #2262) */
      var chave = p ? [p.id, tela.a, tela.w].join('|') : ''; if (p && medida.chave === chave) esc = medida.esc; else if (p) medida = { chave: chave, esc: esc };
      var X = n(tela.x, 0) * esc, Y = n(tela.y, 0) * esc, L = Math.max(600, n(tela.w, 1366) * esc), H = Math.max(400, n(tela.h, 768) * esc);
      var larg = p ? Math.min(Math.max(p.width, 330), L * 0.45) : L * 0.28;
      var lado = ['gpt', 'gemini'].filter(function (q) { return vivas[q] || (juntos.indexOf(q) !== -1 && vivas[q] === undefined); });
      var vagas = {}, cada = (L - larg) / Math.max(1, lado.length);
      lado.forEach(function (q, i) { var ini = Math.round(X + cada * i); vagas[q] = { left: ini, top: Math.round(Y), width: Math.round(X + cada * (i + 1)) - ini + sobra, height: Math.round(H) }; });
      /* só quando abre janela nova: depois disso, o lugar que a pessoa escolheu fica */
      if (vivas[este] !== undefined) return vagas;
      for (k of lado) if (vivas[k] && (vivas[k].left !== vagas[k].left || vivas[k].width !== vagas[k].width)) try { if (vivas[k].state && vivas[k].state !== 'normal') await api.windows.update(vivas[k].id, { state: 'normal' }); await api.windows.update(vivas[k].id, vagas[k]); } catch (e) { /* fechou agora */ }
      if (p) try { if (p.state && p.state !== 'normal') await api.windows.update(p.id, { state: 'normal' }); await api.windows.update(p.id, { left: Math.round(X + L - larg), top: Math.round(Y), width: Math.round(larg), height: Math.round(H) }); } catch (e) { /* fica onde está */ }
      return vagas;
    }

    async function um(k, m, de, ks) {
      var s = SITES[k];
      if (emCurso[k]) return { ok: false, texto: s.nome + ': ainda estou preenchendo.' };
      emCurso[k] = true;
      try {
        var id = await porVez(async function () { return janela(k, (await arrumar(k, m.tela || {}, de, ks))[k], m.conta); }), r = null, i;
        for (i = 0; i < 40 && !r; i++) {
          /* só injeta quando a aba está mesmo no site (login em outro endereço, página de erro: não) */
          var a = await api.tabs.get(id);
          /* site pesado fica "carregando" muito depois de o campo aparecer: passados uns segundos, já tenta */
          if ((a.status === 'complete' || i >= 8) && a.url && new URL(a.url).host === s.host) {
            var x = await api.scripting.executeScript({ target: { tabId: id }, world: 'MAIN', func: preencher, args: [m.pedido, m.foto || null] });
            r = x && x[0] && x[0].result;
            break;
          }
          await espera(api.passo || 1000);
        }
        var ok = !!(r && r.texto && r.fim !== false && (!m.foto || r.foto === 'sim'));
        return { ok: ok, texto: frase(s.nome, r, !!m.foto) };
      } catch (e) {
        console.warn('[Toolbox fotos] ' + s.nome + ': ' + (e && e.message));
        if (/error page|No tab|closed|removed/i.test(String(e && e.message))) return { ok: false, texto: s.nome + ': a página não abriu, ou a janela foi fechada. Clique de novo.' };
        return { ok: false, texto: s.nome + ': o navegador não deixou preencher. Na Toolbox, abra a ⚡ Central, clique em Atualizar tudo e aceite a permissão dos sites.' };
      } finally { emCurso[k] = false; }
    }

    async function atender(m, de) {
      if (!de || !TELA.test(String(de.url || ''))) return { ok: false, textos: ['Pedido recusado: não veio da tela Criar fotos.'] };
      var ks = (Array.isArray(m.destinos) ? m.destinos : []).filter(function (k, i, l) { return Object.prototype.hasOwnProperty.call(SITES, k) && l.indexOf(k) === i; });
      if (!ks.length || typeof m.pedido !== 'string' || !m.pedido.trim()) return { ok: false, textos: ['Escreva o prompt primeiro.'] };
      if (m.foto != null && !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(m.foto)) return { ok: false, textos: ['A foto não veio direito. Ponha ela de novo no quadro.'] };
      m = Object.assign({}, m, { conta: Number.isInteger(m.conta) && m.conta >= 0 && m.conta <= 9 ? m.conta : 0 });
      var rs = await Promise.all(ks.map(function (k) { return um(k, m, de, ks); }));
      return { ok: rs.every(function (r) { return r.ok; }), textos: rs.map(function (r) { return r.texto; }) };
    }

    /* AS TRÊS JUNTAS: "eu clicar em qqer um dos 3, e os 3 já voltarem". Quando uma do grupo ganha o foco e a pessoa vinha de fora, as outras vêm pra frente e o foco volta
       pra que ela clicou. Só janelas soltas (popup) que a Toolbox conhece; aba arrastada pra janela comum do navegador não entra. */
    var foco = { dentro: false, saiu: 0, mudo: 0 };
    async function grupo() {
      var j = await ler(), l = [], k, a, w;
      for (k of ['gpt', 'gemini', 'pastinha']) {
        if (j[k] == null) continue;
        try {
          a = await api.tabs.get(j[k]); w = await api.windows.get(a.windowId);
          if (k !== 'pastinha' && !(a.url && new URL(a.url).host === SITES[k].host)) continue;
          if (k === 'pastinha' && !TELA.test(String(a.url || ''))) continue;
          if (w.type === 'popup' && !l.some(function (x) { return x.id === w.id; })) l.push(w);
        } catch (e) { /* foi fechada */ }
      }
      return l;
    }
    async function focou(id, agora) {
      if (id === -1) { foco.saiu = agora; return false; }   /* saiu do navegador, ou só está passando de uma janela pra outra */
      if (agora < foco.mudo) { foco.saiu = 0; return false; }   /* é a própria Toolbox trazendo as outras */
      var l = await grupo();
      if (!l.some(function (w) { return w.id === id; })) { foco.dentro = false; return false; }
      var veioDeFora = !foco.dentro || (foco.saiu && agora - foco.saiu > 700);
      foco.dentro = true; foco.saiu = 0;
      if (!veioDeFora || l.length < 2) return false;
      foco.mudo = agora + 1500;
      for (var w of l) if (w.id !== id) try { await api.windows.update(w.id, w.state === 'minimized' ? { state: 'normal', focused: true } : { focused: true }); } catch (e) { /* fechou agora */ }
      try { await api.windows.update(id, { focused: true }); } catch (e) { /* fechou agora */ }
      return true;
    }
    /* a pastinha se apresenta quando abre */
    async function ola(de) { if (de && de.tab && TELA.test(String(de.url || ''))) await anotar('pastinha', de.tab.id); }
    return { atender: atender, focou: focou, ola: ola };
  }

  raiz.tbFotos = { criar: criar, preencher: preencher, SITES: SITES };
  if (typeof module !== 'undefined' && module.exports) module.exports = raiz.tbFotos;
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    var peca = criar(chrome);
    chrome.runtime.onMessage.addListener(function (m, de, responder) {
      /* o "estou aqui" da tela: apresenta a janela e não deixa o Firefox adormecer o fundo no meio do preenchimento */
      if (m && m.type === 'TB_FOTOS_OLA') { peca.ola(de); return; }
      if (!m || m.type !== 'TB_FOTOS_ENVIAR') return;
      peca.atender(m, de).then(responder, function () { responder({ ok: false, textos: ['A Toolbox falhou. Tente de novo.'] }); });
      return true;
    });
    if (chrome.windows && chrome.windows.onFocusChanged) chrome.windows.onFocusChanged.addListener(function (id) { peca.focou(id, Date.now()).catch(function () {}); });
  }
})(typeof self !== 'undefined' ? self : globalThis);
