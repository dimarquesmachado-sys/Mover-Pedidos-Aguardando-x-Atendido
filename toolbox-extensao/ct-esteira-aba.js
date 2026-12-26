/* ESTEIRA — A GRADE EM OUTRA ABA (Toolbox 2.1.40, 25/12/2026). O dono: "quando eu abro o grade beta, da extensão do esteira, ele
   abre na mesma aba, me tirando da tela de produto do Bling. Vc não consegue fazer abrir uma NOVA aba pra abrir essa grade?".

   São DUAS abas do Bling: a da LISTA (onde os SKUs foram marcados) e a da GRADE (`/produtos.php?esteira_grade=<token>`). Elas
   se falam pelo storage da extensão — nada passa pela página nem pela URL além do token:
     · a lista guarda { ids, fotos } no token e abre a aba; a grade lê e se monta (F5 na aba da grade monta de novo);
     · SALVAR é o robô que clica na LISTA do Bling: só funciona onde as linhas dos produtos estão. A aba da grade manda o plano,
       a da lista RESPONDE se aceita (não está ocupada, as linhas estão lá) e executa. Sem resposta, nada foi salvo e a grade
       fica como está. O pedido VENCE: uma aba que estava congelada e acorda depois não executa um pedido que a grade já deu por perdido.
   As peças recebem o storage e o relógio: o scripts/teste-toolbox-esteira-aba.js as roda de verdade. */
(function (raiz) {
  'use strict';
  var PARAM = 'esteira_grade', PRE = 'esteira_grade_aba_', PED = 'esteira_grade_pedido_', RESP = 'esteira_grade_resposta_';
  var VALE_MS = 24 * 3600 * 1000, ACEITA_MS = 8000, ESPERA_MS = 10000;

  function esteiraTokenDaAba(busca) {
    var m = new RegExp('[?&]' + PARAM + '=([a-z0-9]{12,40})(?:&|$)').exec(String(busca || ''));
    return m ? m[1] : '';
  }
  function esteiraUrlDaGrade(origem, token) { return String(origem) + '/produtos.php?' + PARAM + '=' + token; }

  /* amb: { get(chaves|null) → Promise, set(obj) → Promise, remove(chaves) → Promise, aoMudar(fn(mudancas)), agora(), sortear(), depois(fn, ms), cancelar(t) } */
  function criarEsteiraAba(amb) {
    function novoToken() {
      var t = '';
      while (t.length < 20) t += Math.floor(amb.sortear() * 0x7fffffff).toString(36);
      return t.slice(0, 20);
    }
    /* a lista guarda o que a grade precisa; o que passou de um dia sai (a aba antiga não volta) */
    function guardar(token, ids, fotos, lojas) {
      var o = {}; o[PRE + token] = { ids: ids.map(String), fotos: fotos || {}, em: amb.agora() };
      if (Array.isArray(lojas) && lojas.length) o[PRE + token].lojas = lojas;
      amb.get(null).then(function (tudo) {
        var velhas = Object.keys(tudo || {}).filter(function (k) {
          if (k.indexOf(PRE) !== 0 && k.indexOf(PED) !== 0 && k.indexOf(RESP) !== 0) return false;
          var em = tudo[k] && Number(tudo[k].em); return !(em > 0) || amb.agora() - em > VALE_MS;
        });
        if (velhas.length) return amb.remove(velhas);
      }).catch(function () { /* limpeza: na próxima */ });
      return amb.set(o);
    }
    /* a grade lê; a aba pode ter aberto antes de a gravação terminar: tenta por ~5 s. → { ids, fotos, lojas } | null */
    function ler(token, tentativas) {
      var n = tentativas == null ? 20 : tentativas;
      return amb.get([PRE + token]).then(function (r) {
        var d = r && r[PRE + token];
        if (d && Array.isArray(d.ids) && d.ids.length) return { ids: d.ids.filter(function (i) { return /^\d+$/.test(i); }), fotos: d.fotos && typeof d.fotos === 'object' ? d.fotos : {}, lojas: Array.isArray(d.lojas) ? d.lojas : [] };
        if (n <= 1) return null;
        return new Promise(function (ok) { amb.depois(ok, 250); }).then(function () { return ler(token, n - 1); });
      });
    }
    /* a grade pede pra lista salvar → { ok: true } | { ok: false, motivo } (nada foi salvo) */
    function pedirSalvar(token, plano, modo) {
      var id = novoToken();
      return new Promise(function (fim) {
        var acabou = false, relogio = null;
        var acabar = function (r) { if (acabou) return; acabou = true; amb.cancelar(relogio); amb.remove([PED + token, RESP + token]).catch(function () {}); fim(r); };
        amb.aoMudar(function (m) {
          var v = m && m[RESP + token] && m[RESP + token].newValue;
          if (v && v.id === id) acabar(v.ok === true ? { ok: true } : { ok: false, motivo: String(v.motivo || 'a aba da lista recusou') });
        });
        relogio = amb.depois(function () { acabar({ ok: false, motivo: 'a aba da lista de produtos não respondeu (foi fechada ou recarregada?). Nada foi salvo: abra a grade de novo a partir da lista' }); }, ESPERA_MS);
        var o = {}; o[PED + token] = { id: id, plano: plano, modo: modo, em: amb.agora(), vence: amb.agora() + ACEITA_MS };
        amb.set(o).catch(function () { acabar({ ok: false, motivo: 'a extensão não conseguiu mandar o pedido' }); });
      });
    }
    /* a lista atende os pedidos das grades que ELA abriu (uma por token). `conferir(plano)` → '' ou o motivo da recusa;
       `executar(plano, modo)` → Promise. Um pedido por vez na aba inteira (Codex #1823): a vaga é reservada ANTES de responder e
       só solta quando a execução acaba ou falha — duas grades salvando juntas punham dois robôs na mesma tela. */
    var reservada = false;
    function atender(token, conferir, executar) {
      var feitos = {};
      amb.aoMudar(function (m) {
        var p = m && m[PED + token] && m[PED + token].newValue;
        if (!p || !p.id || feitos[p.id] || !(amb.agora() < Number(p.vence))) return;
        feitos[p.id] = true;
        var motivo = '';
        if (reservada) motivo = 'a aba da lista ainda está salvando o que veio de outra grade. Espere terminar e salve de novo';
        else try { motivo = Array.isArray(p.plano) && p.plano.length ? conferir(p.plano) : 'o pedido veio sem nada pra salvar'; } catch (e) { motivo = 'a aba da lista não conseguiu conferir o pedido'; }
        var minha = !motivo; if (minha) reservada = true;
        var soltar = function () { if (minha) reservada = false; };
        var o = {}; o[RESP + token] = { id: p.id, ok: !motivo, motivo: motivo || '', em: amb.agora() };
        /* só executa depois que a resposta foi gravada: se ela não chega, a grade diz "nada foi salvo" — e tem que ser verdade */
        amb.set(o).then(function () { if (minha) return executar(p.plano, p.modo); }, function () { /* sem resposta, sem execução */ }).then(soltar, soltar);
      });
    }
    return { novoToken: novoToken, guardar: guardar, ler: ler, pedirSalvar: pedirSalvar, atender: atender };
  }

  /* 2.1.44 (25/12/2026) — o dono: "no firefox a grade não tá abrindo", com a tela dizendo "Nao consegui passar os produtos pra aba da grade: An
     unexpected error occurred". É o Firefox: o armazenamento da extensão no disco dele às vezes para de GRAVAR (o texto é dele, sem dizer por quê).
     Quando a gravação falha, o recado vai pela MEMÓRIA do fundo da extensão (bg-esteira-aba.js), que não usa o disco. Os dois caminhos são ouvidos.
     local e fundo: { get(chaves) → Promise, set(obj) → Promise, remove(chaves) → Promise, aoMudar(fn) } */
  function esteiraComReserva(local, fundo) {
    var vazio = function () { return {}; }, nada = function () {};
    return {
      get: function (k) {
        return local.get(k).catch(vazio).then(function (r) {
          r = r || {};
          if (k == null || [].concat(k).every(function (x) { return x in r; })) return r;
          return fundo.get(k).then(function (m) { return Object.assign({}, m || {}, r); }, function () { return r; });
        });
      },
      set: function (o) { return local.set(o).catch(function (e) { return fundo.set(o).catch(function () { throw e; }); }); },
      remove: function (k) { return Promise.all([local.remove(k).catch(nada), fundo.remove(k).catch(nada)]); },
      aoMudar: function (fn) { local.aoMudar(fn); fundo.aoMudar(fn); }
    };
  }
  /* o ambiente de verdade: o storage da extensão, com a memória do fundo de reserva */
  function esteiraAbaDoNavegador() {
    var s = chrome.storage.local;
    var p = function (nome, arg) { return new Promise(function (ok, erro) { s[nome](arg, function (r) { var e = chrome.runtime.lastError; if (e) erro(new Error(e.message)); else ok(r); }); }); };
    var f = function (acao, x) { return new Promise(function (ok, erro) { chrome.runtime.sendMessage(Object.assign({ tipo: 'TB_ESTEIRA_MEMORIA', acao: acao }, x), function (r) {
      var e = chrome.runtime.lastError; if (e || !r || r.ok !== true) erro(new Error((e && e.message) || 'o fundo da extensão não respondeu')); else ok(r.dados || {}); }); }); };
    var amb = esteiraComReserva(
      { get: function (k) { return p('get', k); }, set: function (o) { return p('set', o); }, remove: function (k) { return p('remove', k); },
        aoMudar: function (fn) { chrome.storage.onChanged.addListener(function (m, area) { if (area === 'local') fn(m); }); } },
      { get: function (k) { return f('ler', { chaves: [].concat(k) }); }, set: function (o) { return f('guardar', { dados: o }); }, remove: function (k) { return f('apagar', { chaves: [].concat(k) }); },
        aoMudar: function (fn) { chrome.runtime.onMessage.addListener(function (m) { if (m && m.tipo === 'TB_ESTEIRA_MUDOU' && m.mudancas) fn(m.mudancas); return false; }); } });
    return criarEsteiraAba(Object.assign(amb, { agora: function () { return Date.now(); }, sortear: Math.random, depois: function (g, ms) { return setTimeout(g, ms); }, cancelar: function (t) { clearTimeout(t); } }));
  }

  raiz.esteiraTokenDaAba = esteiraTokenDaAba;
  raiz.esteiraUrlDaGrade = esteiraUrlDaGrade;
  raiz.criarEsteiraAba = criarEsteiraAba; raiz.esteiraComReserva = esteiraComReserva;
  raiz.esteiraAbaDoNavegador = esteiraAbaDoNavegador;
  if (typeof module !== 'undefined' && module.exports) module.exports = { esteiraTokenDaAba: esteiraTokenDaAba, esteiraUrlDaGrade: esteiraUrlDaGrade, criarEsteiraAba: criarEsteiraAba, esteiraComReserva: esteiraComReserva, esteiraAbaDoNavegador: esteiraAbaDoNavegador, ESPERA_MS: ESPERA_MS, ACEITA_MS: ACEITA_MS };
})(typeof window !== 'undefined' ? window : globalThis);
