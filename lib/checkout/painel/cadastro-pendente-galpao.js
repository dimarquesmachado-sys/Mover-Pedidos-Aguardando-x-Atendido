/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   🔖 O CADASTRO DE CAIXA MASTER QUE FICOU SEM RESPOSTA (11/12/2026 — Codex, revisão de 11/12, itens 1 e 2: "uma caixa física de 12
   peças pode virar 24") — roda no NAVEGADOR (o 📍 Mapeamento injeta este arquivo inteiro, no PENDENTE_JS — lib/checkout/painel/
   localizacao.js) e no Node (os testes).

   O que acontecia: o servidor gravou a caixa, a resposta não chegou, a tela disse "nada foi cadastrado"; repetir no mesmo quadro
   devolvia a caixa (o mesmo `pedido`), mas FECHAR e abrir o quadro de novo dava outro `pedido` — e outra caixa: 12 viravam 24.
   Agora o envio é GUARDADO no aparelho ANTES de ir (localStorage), com a chave do cadastro (o produto e a dona — Codex #1244: NÃO a
   posição aberta: o quadro aberto na A manda a caixa pra B quando a A tem peça solta, e abrir o produto na B tem que achar o envio):
     - abriu o quadro do mesmo produto (em qualquer posição) com um envio sem resposta: vale o MESMO `pedido` (o servidor não cria outra
       caixa), e a tela pergunta ao servidor o que foi feito dele ANTES de oferecer um cadastro novo (/localizacao-caixa-pedido):
       `feito` → diz qual caixa já está cadastrada e libera um envio NOVO (outra caixa igual, de propósito, continua possível) — a
       não ser que as etiquetas não tenham entrado na fila (`fila_erro`): aí diz isso e fica o MESMO (Cadastrar tenta a fila de novo);
       `desfeita`/`apagada` → libera um envio novo; `pendente` (o servidor caiu no meio) e `nenhum` (não chegou — ou AINDA está
       chegando: a consulta pode passar na frente do envio, Codex #1244) → preenche o quadro como estava: tocar Cadastrar vale o MESMO
       (sem duplicar); `andamento`/sem resposta → segue com o mesmo `pedido`;
     - a tela abriu: confere os envios guardados e diz o que foi feito de cada um;
     - a resposta que não chegou NÃO é "nada foi cadastrado" (incerto): o envio fica guardado.
   (Codex #1247) O envio retomado vai como ERA: o quadro volta com os campos guardados (em toda resposta que segue com o mesmo `pedido`)
   e as caixas sem código que ganhavam código junto (`converter`) vão junto mesmo com o quadro aberto em OUTRA posição (lá, o quadro
   não mostra as de lá — e sem elas a conta dos códigos que o servidor reservou não fecha: 409, e o envio se perdia). O envio
   guardado antes desta chave (a chave antiga, POSIÇÃO ABERTA|produto|dona) vira a nova ao ler — senão abrir o produto não acharia ele.
   O aparelho guarda o envio por DIAS dias (o servidor guarda o recibo 30 — lib/galpao-lpn › RECIBO_DIAS).
   (Codex #1244) Cada envio é da TELA que o mandou (`mod`: o MOD dela — o Mapeamento da Girassol e o da GOOD estão no mesmo endereço
   e dividem o armazenamento): a outra tela não pergunta por ele (perguntaria à empresa errada e largaria um envio que foi gravado)
   nem mexe nele. O armazenamento que não grava (cheio): vale o que está na memória da tela, nunca o que ficou lá de antes.
   13/12 (Codex, revisão de 13/12, §7 item 1 — o residual: "Armazenamento indisponível, resposta perdida e recarga juntos voltaram a
   produzir 12 → 24. Se não conseguir salvar o recibo, oferecer recuperação pelo servidor ou suspender o envio e avisar") SEM
   CONSEGUIR GUARDAR O ENVIO NO APARELHO, ELE NÃO VAI: `antes()` devolve false (confere lendo de volta o armazenamento), não fica
   com o envio nem na memória (ele não foi mandado: não há o que conferir depois), e a tela avisa (SEM_GUARDA) em vez de mandar.
   Só na memória da tela, a recarga perdia o envio — e o seguinte, com outro `pedido`, virava outra caixa. Duas caixas iguais de
   propósito continuam possíveis (cada Cadastrar confirmado libera um envio novo).
   14/12 (revisão do Codex de 14/12, R05 — "CXM-000001 de 12 gravada, resposta perdida, armazenamento ilegível só na abertura da tela:
   a tela cria CXM-000002 — saldo 24. Também com duas abas abertas antes do 1º envio") NA HORA DE ENVIAR, O APARELHO É LIDO DE NOVO
   (hoje dentro de `antes` — ver 25/12, abaixo): o quadro que abriu sem achar o envio de antes (a leitura falhou naquela hora; ou a outra aba ainda não tinha mandado o
   dela) não TROCA o envio guardado deste produto pelo dele — antes, `antes()` trocava, e o servidor criava outra caixa. A tela confere
   o guardado (abrir) e espera o Cadastrar de novo: "retomar" (o mesmo envio) ou, se ele já foi gravado, "outra caixa" (de propósito:
   duas caixas iguais de verdade continuam dando 24).
   25/12 (auditoria do Codex A005 — "uma falha de leitura no clique ainda permite cadastrar a mesma master duas vezes") NÃO CONSEGUI LER
   NÃO É "NÃO TEM": a falha numa leitura só (a de conferir, separada da de guardar) dizia "nada guardado", e `antes()` — que lia certo logo depois — jogava fora o envio
   da outra aba por ser do mesmo produto. A conferência agora é DENTRO de `antes()`, na leitura que vai ser gravada: não leu → não vai;
   tem o de outra tentativa → 'conflito' (a tela confere o de lá primeiro), nunca o troca. Duas abas não fazem isso ao mesmo tempo
   (`trancado`: a tranca do navegador entre as abas, quando ele tem). E `fim`, sem ler, não grava por cima do que não viu.
   Usa o que a tela declara: api, MedidaCaixa, MOD.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var CHAVE = 'cxm_pendentes', DIAS = 7, MAX = 30;
  var guardado = null;   /* (o último que esta tela viu: vale quando não dá pra ler o armazenamento do navegador) */

  var resolvidos = {};   /* os que esta tela já deu por resolvidos (o armazenamento que não gravou a saída deles não os traz de volta) */

  function emAberto(x) { return !resolvidos[x.pedido]; }

  function agora() { return Date.now(); }
  function minhaTela() { return typeof MOD === 'string' ? MOD : ''; }
  /* (A005) o que está NO ARMAZENAMENTO agora → a lista | null (não deu pra ler, ou ilegível: NÃO SE SABE — nunca "vazio") */
  function todosDoAparelho() {
    var l;
    try { l = JSON.parse(localStorage.getItem(CHAVE) || '[]'); } catch (e) { return null; }
    return Array.isArray(l) ? validos(l) : null;
  }
  function doAparelho() { var l = todosDoAparelho(); return l && l.filter(emAberto); }
  function validos(l) { var lim = agora() - DIAS * 864e5; return l.filter(function (x) { return x && typeof x.pedido === 'string' && typeof x.chave === 'string' && Number(x.em) >= lim; }).map(migrar); }
  /* todos os guardados (de todas as telas deste endereço) */
  function todos() {
    var l = null;
    try { l = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(CHAVE)) || 'null'); } catch (e) { l = null; }
    if (!Array.isArray(l)) l = guardado || [];
    return validos(l).filter(emAberto);
  }
  /* (Codex #1247) o guardado com a chave antiga (sem `v`: POSIÇÃO ABERTA|produto|dona — a posição não tem '|') vira produto|dona */
  function migrar(x) { return x.v === 2 ? x : Object.assign({}, x, { chave: x.chave.slice(x.chave.indexOf('|') + 1), v: 2, legado: true }); }
  /* (Codex #1247) dois envios antigos do mesmo produto em posições diferentes ficam com a MESMA chave: `legado` os mantém distintos —
     mandar um deles (ou um novo) não descarta o outro, que ainda não foi conferido (cada um sai só pelo `fim`, ou ao ser mandado de novo) */
  /* os desta tela */
  function lista() { var m = minhaTela(); return todos().filter(function (x) { return (x.mod || '') === m; }); }
  function gravar(l) {
    guardado = l.slice(-MAX);
    try { localStorage.setItem(CHAVE, JSON.stringify(guardado)); } catch (e) { /* (cheio: o que entrava não foi — `antes` confere; o que saía não volta pra esta tela — `resolvidos`) */ }
  }
  function novoPedido() { return 'cx' + agora().toString(36) + Math.random().toString(36).slice(2, 10); }
  /* a chave de um cadastro: o produto e a dona dele (a posição de destino vai nos `campos` e no rótulo) */
  function chave(sku, empresa) { return [String(sku || '').toUpperCase(), String(empresa || '')].join('|'); }
  function deChave(ch) { return naLista(lista(), ch); }
  function naLista(l, ch) { for (var m = minhaTela(), i = l.length - 1; i >= 0; i--) if (l[i].chave === ch && (l[i].mod || '') === m) return l[i]; return null; }
  function doPedido(pid) { for (var l = lista(), i = 0; i < l.length; i++) if (l[i].pedido === pid) return l[i]; return null; }

  /* (13/12) o envio `pid` está MESMO no armazenamento do aparelho? Lê de volta: o que gravou "sem erro" e não ficou não vale; e o
     que JÁ estava lá com este mesmo `pedido` vale (a gravação de agora falhou, mas a recarga acha o envio — é o que protege) */
  function ficouGuardado(pid) {
    try { var l = JSON.parse(localStorage.getItem(CHAVE) || 'null'); return Array.isArray(l) && l.some(function (x) { return x && x.pedido === pid; }); } catch (e) { return false; }
  }
  var SEM_GUARDA = '⚠️ NADA foi enviado — este aparelho não conseguiu ler ou guardar o envio (armazenamento do navegador cheio ou bloqueado), e sem isso a caixa poderia ser cadastrada em dobro. Feche as outras abas e tente de novo, ou use outro aparelho.';
  /* ANTES de mandar: o envio fica guardado (fechar a tela, recarregar ou a bateria acabar não perdem ele).
     { pedido, chave, rotulo, empresa, campos } → true (guardou: pode mandar) | false (13/12: não guardou, ou — 25/12, A005 — não deu pra
     ler o que já tem lá: NÃO mande; a tela avisa) | 'conflito' (A005: tem o envio de OUTRA tentativa deste produto: confira ele antes) */
  function antes(o) {
    delete resolvidos[o.pedido];   /* (o mesmo envio de novo) */
    var m = minhaTela(), tinha = doAparelho(), de = tinha && naLista(tinha, o.chave);
    if (!tinha) return false;
    if (de && de.pedido !== o.pedido) return 'conflito';
    var l = tinha.filter(function (x) { return x.pedido !== o.pedido && !(x.chave === o.chave && (x.mod || '') === m && !x.legado); });
    l.push({ pedido: o.pedido, chave: o.chave, v: 2, mod: m, rotulo: String(o.rotulo || '').slice(0, 120), empresa: o.empresa || '', campos: o.campos || null, em: agora() });
    gravar(l);
    if (ficouGuardado(o.pedido)) return true;
    guardado = tinha;   /* (não vai ser mandado: a tela fica com o que tinha antes) */
    return false;
  }
  /* (A005) `f` com a tranca entre as abas deste navegador (Web Locks; o que não tem, direto) → promessa do que `f` devolve. A tranca só
     solta ESPERA ms DEPOIS: no Chrome, o que uma aba grava leva uns milissegundos pra aparecer na outra (medido em 25/12, duas abas de
     verdade tocando juntas: em 2 de 30 a segunda entrava na tranca e ainda lia o de antes). Quem mandou não espera por isso */
  var ESPERA = 400;
  function tranca() { var t = typeof navigator !== 'undefined' && navigator && navigator.locks; return t && typeof t.request === 'function' ? t : null; }
  function trancado(f) {
    var t = tranca();
    if (!t) return Promise.resolve(f());
    return new Promise(function (ok, erro) {
      var rodou = false, roda = function () { if (rodou) return; rodou = true; try { ok(f()); } catch (e) { erro(e); } };
      t.request(CHAVE, function () { roda(); return new Promise(function (r) { setTimeout(r, ESPERA); }); }).catch(roda);   /* (a tranca recusada: direto) */
    });
  }
  /* a resposta certa chegou (gravou, ou o servidor disse não): o envio sai — do que está no aparelho AGORA (o de outra aba fica); sem
     conseguir ler, sai só daqui (A005: gravar a lista desta tela por cima apagaria o que ela não viu).
     (Codex no #1781) Pra ESTA tela ele sai já (`resolvidos`); do aparelho, só na VEZ dela na tranca: a aba que tocou junto está na fila
     esperando, e tem que ver este envio — a resposta que chegava antes de a tranca soltar apagava o recibo, e a outra criava a 2ª caixa */
  function fim(pid) {
    resolvidos[pid] = 1;
    var t = tranca(), tirou = false, tira = function () { if (!tirou) { tirou = true; if (resolvidos[pid]) tirar(pid); } };   /* (o mesmo envio mandado de novo enquanto esperava: fica) */
    if (!t) { tira(); return; }
    t.request(CHAVE, tira).catch(tira);
  }
  function tirar(pid) {
    var l = todosDoAparelho(), sem = function (x) { return x.pedido !== pid; };
    if (!l) { guardado = (guardado || []).filter(sem); return; }
    if (l.some(function (x) { return x.pedido === pid; })) gravar(l.filter(sem));
  }
  /* o erro deixa a dúvida? (sem resposta, resposta que não é do servidor, o mesmo envio ainda gravando, ou — Codex #1244 — o erro do
     servidor, 5xx: ele não conseguiu ler o recibo e não sabe se o envio de antes gravou) — aí NÃO é "nada foi cadastrado": o envio
     continua guardado. Só a recusa do servidor (4xx com ok:false) é certeza */
  function incerto(e) { return !!(e && (e.semRede || !e.resposta || e.resposta.ok !== false || e.resposta.em_andamento || Number(e.status) >= 500)); }

  function consultar(x) {
    return api('/localizacao-caixa-pedido?pedido=' + encodeURIComponent(x.pedido) + (x.empresa ? '&empresa=' + encodeURIComponent(x.empresa) : ''));
  }
  function semFila(x, j) { return '⚠️ o cadastro de ' + x.rotulo + ' foi gravado (' + codigosDe(j) + '), mas a etiqueta NÃO entrou na fila do notebook (' + j.fila_erro + ')'; }
  /* o rótulo, com as caixas sem código que ganham código junto (o quadro aberto em outra posição não mostra elas) */
  function rot(x) { var cv = x.campos && x.campos.converter; return x.rotulo + (cv ? ', com as ' + cv.caixas + ' caixas sem código de lá' : ''); }
  function codigosDe(j) { var n = Array.isArray(j.novas) && j.novas.length ? j.novas : [j.nova]; return n.length > 1 ? n.length + ' caixas (' + n[0] + ' a ' + n[n.length - 1] + ')' : n[0]; }

  /* ABRIU O QUADRO: o pedido pra usar AGORA (o do envio guardado desta chave, ou um novo). Com um guardado, pergunta ao servidor e
     chama ao({ pedido, texto, tipo, campos? }) — `pedido` é o que vale dali pra frente (um novo, quando o de antes já se resolveu) */
  function abrir(ch, ao) {
    var x = deChave(ch);
    if (!x) return novoPedido();
    consultar(x).then(function (j) {
      if (j.estado === 'feito' && j.fila_erro) ao({ pedido: x.pedido, tipo: 'erro', texto: semFila(x, j) + ' — avise o admin; tocar Cadastrar tenta a fila de novo (não vira outra caixa).' });
      else if (j.estado === 'feito') { fim(x.pedido); ao({ pedido: novoPedido(), tipo: 'ok', texto: '✅ o cadastro de antes (' + x.rotulo + ') foi gravado: ' + codigosDe(j) + '. Se esta é OUTRA caixa igual, cadastre.' }); }
      else if (j.estado === 'desfeita' || j.estado === 'apagada') { fim(x.pedido); ao({ pedido: novoPedido(), tipo: 'erro', texto: '⚠️ o cadastro de antes (' + x.rotulo + ') ' + (j.estado === 'apagada' ? 'foi gravado e o admin apagou a caixa' : 'foi gravado e depois desfeito') + ' — se a caixa está aqui, cadastre.' }); }
      else if (j.estado === 'pendente') ao({ pedido: x.pedido, tipo: 'erro', campos: x.campos, texto: '⚠️ o cadastro de antes (' + rot(x) + ') ficou pela metade — confira e toque Cadastrar: ele termina o MESMO (não vira outra caixa).' });
      else if (j.estado === 'nenhum') ao({ pedido: x.pedido, tipo: 'erro', campos: x.campos, texto: '⚠️ o cadastro de antes (' + rot(x) + ') ficou sem resposta e não chegou ao servidor (ou ainda está chegando) — confira e toque Cadastrar: vale o MESMO envio (não vira outra caixa).' });
      else ao({ pedido: x.pedido, tipo: 'erro', campos: x.campos, texto: '⏳ o cadastro de antes (' + rot(x) + ') ainda está sendo gravado — espere um pouco; tocar Cadastrar vale o MESMO envio (não vira outra caixa).' });
    }, function () {
      ao({ pedido: x.pedido, tipo: 'erro', campos: x.campos, texto: '⚠️ o cadastro de antes (' + rot(x) + ') ficou sem resposta e não deu pra conferir agora — tocar Cadastrar vale o MESMO envio (não vira outra caixa).' });
    });
    return x.pedido;
  }
  /* o quadro como estava no envio guardado (o `pendente`: concluir o mesmo) — as caixas sem código de lá, só no quadro aberto LÁ
     (`aqui`: a posição aberta; em outra, os campos delas são das de lá — e o converter guardado vai sozinho, `conversao`) */
  function preencher(c, aqui) {
    if (!c || typeof document === 'undefined') return;
    var por = function (id, v) { var el = document.getElementById(id); if (el && v != null) el.value = String(v); };
    por('fNovaPecas', c.pecas); por('fNovaQtd', c.quantas); por('fNovaPos', c.pos);
    if (c.medida && typeof MedidaCaixa !== 'undefined') MedidaCaixa.preencher(document.getElementById('fNovaMed'), c.medida);
    if (c.converter && (!aqui || String(c.pos || '').toUpperCase() === String(aqui).toUpperCase())) { por('fConvN', c.converter.caixas); por('fConvP', c.converter.pecas); if (typeof MedidaCaixa !== 'undefined') MedidaCaixa.preencher(document.getElementById('fConvMed'), c.converter.medida); }
  }

  /* (Codex #1247) o envio retomado com destino `pos`: as caixas sem código de lá que ganhavam código junto (o converter guardado) —
     o MESMO corpo, com o quadro aberto em qualquer posição. Outro destino (ou sem converter): null */
  function conversao(pid, pos) {
    var x = doPedido(pid), c = x && x.campos;
    return c && c.converter && String(c.pos || '').toUpperCase() === String(pos || '').toUpperCase() ? c.converter : null;
  }

  /* A TELA ABRIU: o que foi feito de cada envio guardado → avisar(texto, tipo) uma vez por envio que se resolveu ou ficou pela metade */
  function conferirTodos(avisar) {
    var l = lista();
    return l.reduce(function (p, x) {
      return p.then(function () {
        return consultar(x).then(function (j) {
          if (j.estado === 'feito' && j.fila_erro) avisar(semFila(x, j) + ' — avise o admin; abrir a posição e tocar 🔖 tenta a fila de novo', 'erro');
          else if (j.estado === 'feito') { fim(x.pedido); avisar('✅ o cadastro que tinha ficado sem resposta foi gravado: ' + codigosDe(j) + ' — ' + x.rotulo, 'ok'); }
          else if (j.estado === 'desfeita' || j.estado === 'apagada') { fim(x.pedido); avisar('⚠️ o cadastro de ' + x.rotulo + ' que tinha ficado sem resposta ' + (j.estado === 'apagada' ? 'foi gravado e o admin apagou a caixa' : 'foi gravado e depois desfeito') + ' — se a caixa está lá, cadastre de novo', 'erro'); }
          else if (j.estado === 'nenhum') avisar('⚠️ o cadastro de ' + x.rotulo + ' ficou sem resposta e não chegou ao servidor — abra a posição e toque 🔖: vale o mesmo envio, sem duplicar', 'erro');
          else if (j.estado === 'pendente') avisar('⚠️ o cadastro de ' + x.rotulo + ' ficou pela metade — abra a posição e toque 🔖 de novo: termina o mesmo, sem duplicar', 'erro');
        }, function () { /* (sem resposta agora: fica guardado, confere na próxima) */ });
      });
    }, Promise.resolve());
  }

  var api0 = { chave: chave, abrir: abrir, antes: antes, trancado: trancado, fim: fim, incerto: incerto, preencher: preencher, conversao: conversao, conferirTodos: conferirTodos, doPedido: doPedido, lista: lista, DIAS: DIAS, SEM_GUARDA: SEM_GUARDA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api0;
  else raiz.Pendente = api0;
})(typeof globalThis !== 'undefined' ? globalThis : this);
