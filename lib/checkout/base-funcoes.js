'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   FUNÇÕES BASE DO CHECKOUT — as três empresas (14/09/2026).

   Passo 2 da Fase 3. O `base.js` de cada pasta misturava duas naturezas opostas: a
   CONFIGURAÇÃO da empresa (envs, situações do Bling, janelas, pausas — o que a
   torna ela mesma) e as funções, que eram as mesmas nas três: 91 linhas com
   exatamente DUAS envs diferentes, as de operadores e admins.

   Aqui ficam só as funções — incluindo os caches em memória (manifesto, sku/ean,
   localização), que precisam vir junto porque as funções os leem e escrevem. A
   primeira tentativa desta extração levou as funções e DEIXOU os caches pra trás:
   o boot quebrou na hora, o que é o desfecho certo — cache órfão seria pior.
   ──────────────────────────────────────────────────────────────────────────── */

/* 13/10 (dono: 'descobre' quem consome a cota da Girassol) - as rotinas AGENDADAS (noturna 03:30, backfill de NF 04:15,
   backup do cache...) batiam no Bling SEM pedir a vez ao porteiro: os 429 das 05:01-05:10 caiam no Devolucoes, que
   pede a vez certinho. Agora, quando a chamada roda DENTRO de uma rotina agendada (o index.js marca o contexto como
   FUNDO), ela pede a vez ao porteiro (no mesmo processo, sem HTTP) e avisa os 429. Chamada da tela (operacao) segue
   exatamente como antes — sem contexto de fundo, nada muda. Sem `cfg.contaPorteiro`, nada muda. */
const CTX_FUNDO = require('./contexto-fundo').contexto;   // modulo unico (sem estado global)

function criar(cfg) {
  const _porteiroInterno = () => { try { return require('../../bling-ritmo')._interno; } catch (e) { return null; } };
  const _ctxFundo = () => { const st = CTX_FUNDO.getStore(); return (st && st.fundo && cfg.contaPorteiro) ? st : null; };
  // Devolve a FICHA da permissao (Codex #672: o 429 e o sucesso tem de citar a ficha — sem ela o porteiro nao associa o
  // 429 a vez dada nem zera o degrau no sucesso). Respeita o `signal` de quem chama (o ciclo do backup corta em 45 s).
  async function vezDoPorteiro(signal) {
    const st = _ctxFundo(); if (!st) return null;
    const P = _porteiroInterno(); if (!P) return null;
    const conta = P.contaCanonica(cfg.contaPorteiro); if (!conta) return null;
    const ate = Date.now() + 10 * 60 * 1000;   // nunca trava a rotina pra sempre: passou de 10 min, segue (falha aberta)
    while (Date.now() < ate) {
      if (signal && signal.aborted) return null;
      let r; try { r = P.permissao(conta, 'fundo', st.servico); } catch (e) { return null; }
      if (r && r.ok) return r.ficha || null;
      const ms = (r && (r.esperar_ms || (r.pausa_s ? r.pausa_s * 1000 : 0))) || 500;
      // Codex #672: a espera e em fatias de 1 s, olhando o signal — o corte de 45 s do ciclo do backup vale mesmo
      // durante uma pausa longa do porteiro (antes so era visto depois dos ate 30 s inteiros)
      let resta = Math.min(Math.max(ms, 50), 30000);
      while (resta > 0) {
        if (signal && signal.aborted) return null;
        const fatia = Math.min(resta, 1000);
        await sleep(fatia); resta -= fatia;
      }
    }
    // Codex #672: o porteiro RESPONDEU 'nao' por 10 min (cota diaria de fundo esgotada, Retry-After longo) — isso e
    // decisao dele, nao falha: a chamada NAO sai (quem chama recebe o mesmo 429 de 'limite real' e espera como ja faz).
    // Falha aberta so quando o porteiro nem responde (excecao acima).
    return NEGADO_PELO_PORTEIRO;
  }
  const NEGADO_PELO_PORTEIRO = { negado: true };
  /* 28/12 (Codex A149) — a vez E o token, conferidos juntos na hora de enviar. O token é revalidado depois da admissão (a espera pode durar minutos) e
     renovar demora: nesse meio-tempo outra rotina pode levar 429 e a conta entrar em pausa, ou a vez vencer. Aí a ficha é devolvida (a chamada não saiu,
     não conta na cota) e pede-se outra. Depois de 5 vencidas seguidas (token que demora sempre mais de 1 s) só a pausa barra. Quem chama envia logo a
     seguir, sem esperar mais nada. → { ficha, token? , erro? } */
  async function vezEToken(signal) {
    const P = _ctxFundo() ? _porteiroInterno() : null, conta = P ? P.contaCanonica(cfg.contaPorteiro) : null;
    const larga = (ficha) => { try { P.devolver(conta, ficha); } catch (e) { /* idem */ } };
    for (let k = 0; ; k++) {
      const ficha = await vezDoPorteiro(signal);
      if (!ficha || ficha === NEGADO_PELO_PORTEIRO) return { ficha };
      let token;
      try { token = await garantirToken(); } catch (e) { larga(ficha); return { ficha: null, erro: 'token: ' + e.message }; }
      if (signal && signal.aborted) { larga(ficha); return { ficha: null }; }
      let v; try { v = P.confirmar(conta, ficha, { soPausa: k >= 5 }); } catch (e) { v = { ok: true }; }
      if (v.ok) return { ficha, token };
    }
  }
  function aviso429Fundo(r, ficha) {
    const st = _ctxFundo(); if (!st) return;
    const P = _porteiroInterno(); if (!P) return;
    try { P.aviso429(P.contaCanonica(cfg.contaPorteiro), r && r.headers && r.headers.get ? r.headers.get('retry-after') : '', 'fundo', st.servico, ficha || undefined); } catch (e) { /* aviso nunca atrapalha */ }
  }
  function avisoOkFundo(ficha) {
    if (!ficha || !_ctxFundo()) return;
    const P = _porteiroInterno(); if (!P) return;
    try { P.avisoOk(P.contaCanonica(cfg.contaPorteiro), ficha); } catch (e) { /* aviso nunca atrapalha */ }
  }
  /* a lista saiu do LINT de órfãos, não de palpite: cada nome aqui é um que a extração
     deixaria solto e que só apareceria em produção, na primeira chamada. */
  const OBRIGATORIOS = ['tag', 'envOperadores', 'envAdmin', 'BLING_BASE', 'garantirToken',
                        'PAUSA_MS', 'MANIFEST_FILE', 'SKU_EAN_FILE', 'LOC_FILE',
                        'EAN_INDEX_FILE', 'RESERVAS_FILE', 'RESERVA_TTL_MS', 'sleep', 'CONFERIDOS_FILE'];
  for (const n of OBRIGATORIOS) {
    if (!cfg || cfg[n] == null) throw new Error('lib/checkout/base-funcoes: falta ' + n);
  }
  const fs = require('fs');
  const path = require('path');
  const { tag, BLING_BASE, garantirToken, PAUSA_MS, MANIFEST_FILE, SKU_EAN_FILE, LOC_FILE,
          EAN_INDEX_FILE, RESERVAS_FILE, RESERVA_TTL_MS, sleep, CONFERIDOS_FILE } = cfg;
  function ensureDir(d) { try { fs.mkdirSync(d, { recursive: true }); } catch (e) {} }

  /* 13/12/2026 — A LISTA DE FINALIZADOS NÃO PODE SER REESCRITA A PARTIR DE UMA LEITURA QUE FALHOU (revisão do Codex no
     c98002c6, P1). O readJson devolvia o valor padrão ({}) pra QUALQUER erro — arquivo que ainda não existe (certo: lista
     nova) e também disco que falhou na leitura (EIO) ou conteúdo estragado. Quem lia o conferidos.json e regravava achava a
     lista VAZIA: a finalização seguinte gravava o arquivo só com o pedido novo, e as rotinas que releem e regravam (reabrir,
     nf_emissao, backfill de valor, tarifas do ML) gravavam a lista vazia — os finalizados de todo mundo sumiam.
     Agora o arquivo de REGISTRO (o conferidos.json — a única prova de que o pedido foi finalizado) é lido em duas
     categorias: não existe → o padrão, lista nova (e pode gravar); leitura impossível ou conteúdo que não é um mapa de
     pedidos → o padrão também (quem só mostra continua mostrando), mas o arquivo fica marcado ILEGÍVEL e o writeJson
     RECUSA regravá-lo (devolve false, como no disco cheio — quem chama já trata: a finalização responde 503 e não mexe em
     reserva, arquivo nem Bling). A marca sai na próxima leitura boa. A restauração do admin (/restaurar), que grava a
     lista INTEIRA vinda do backup, passa `{ substituicao: true }` — é ela que conserta um arquivo estragado.
     Caches (manifesto, índices, localização…) seguem como antes: arquivo estragado se reconstrói sozinho. */
  const PROTEGIDOS = new Set([path.resolve(String(CONFERIDOS_FILE))]);
  const _ilegiveis = new Map();   // caminho protegido → motivo da última leitura que falhou
  const _ehProtegido = (file) => PROTEGIDOS.has(path.resolve(String(file)));
  function readJson(file, fb) {
    const prot = _ehProtegido(file);
    let txt;
    try { txt = fs.readFileSync(file, 'utf8'); }
    catch (e) {
      if (prot) {
        if (e && e.code === 'ENOENT') _ilegiveis.delete(path.resolve(String(file)));
        else { _ilegiveis.set(path.resolve(String(file)), (e && e.code) || (e && e.message) || 'erro'); console.error(`[${tag}] read`, file, 'ILEGÍVEL (' + ((e && e.code) || (e && e.message)) + ') — não deixo regravar até uma leitura boa'); }
      }
      return fb;
    }
    let obj;
    try { obj = JSON.parse(txt); }
    catch (e) {
      if (prot) { _ilegiveis.set(path.resolve(String(file)), 'json'); console.error(`[${tag}] read`, file, 'ILEGÍVEL (JSON inválido) — não deixo regravar; restaure pelo /restaurar'); }
      return fb;
    }
    if (prot) {
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {   // a lista é um mapa { id: entrada } — null, número ou lista não é
        _ilegiveis.set(path.resolve(String(file)), 'formato'); console.error(`[${tag}] read`, file, 'ILEGÍVEL (não é um mapa de pedidos) — não deixo regravar; restaure pelo /restaurar');
        return fb;
      }
      _ilegiveis.delete(path.resolve(String(file)));
    }
    return obj;
  }

  /* Codex #509 (P1): devolve se a gravação deu certo. Até aqui ninguém olhava — cada
     chamador é "melhor esforço" (cache que reconstrói sozinho). A contagem de estoque é
     diferente: lá a gravação É o produto, e reportar sucesso sem ter gravado perde o
     lançamento em silêncio. Os chamadores antigos continuam ignorando o retorno — não
     muda nada pra eles. */
  function writeJson(file, obj, opcoes) {
  /* 13/12 (acima, no readJson): o arquivo de registro cuja última leitura falhou não é regravado — a lista em mãos saiu
     do padrão vazio, não do disco. Só a substituição inteira do admin (/restaurar) passa. */
  const substituicao = !!(opcoes && opcoes.substituicao === true);
  if (!substituicao && _ehProtegido(file) && _ilegiveis.has(path.resolve(String(file)))) {
    console.error(`[${tag}] write`, file, 'RECUSADO: a última leitura falhou (' + _ilegiveis.get(path.resolve(String(file))) + ') — a lista em mãos não é a do disco; o arquivo fica como está');
    return false;
  }
  /* 14/10 (parecer do Codex, 6.7): temporário + rename — gravação que falha no meio não trunca o arquivo
     anterior (conferidos, configs, caches); o retorno false continua igual */
  try { require('../escrita-atomica').gravarAtomico(file, JSON.stringify(obj, null, 2)); }
  catch (e) { console.error(`[${tag}] write`, file, e.message); return false; }
  if (substituicao) _ilegiveis.delete(path.resolve(String(file)));   // o admin gravou a lista inteira: o arquivo agora é bom
  return true;
  }

  function dataISO(d) { return d.toISOString().slice(0, 10); }

  function json(res, code, body) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); }

  function html(res, code, body) { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store, no-cache, must-revalidate', 'Pragma': 'no-cache', 'Expires': '0' }); res.end(body); }


  // acessores de cache em disco
  const manifest       = () => readJson(MANIFEST_FILE, {});
  const salvarManifest = (m) => writeJson(MANIFEST_FILE, m);
  const skuEanCache    = () => readJson(SKU_EAN_FILE, {});
  const locCache       = () => readJson(LOC_FILE, {});
  const salvarLoc      = (m) => writeJson(LOC_FILE, m);
  const salvarSkuEan   = (m) => writeJson(SKU_EAN_FILE, m);
  /* 23/09 (Codex #514, P1) — LIMPA O NCM QUE JÁ ESTÁ GRAVADO. Consertar o coletor impede NCM
     NOVO, mas o índice se realimenta de si mesmo: os três indexadores completos partem deste
     leitor e regravam o que leram, então os NCM antigos sobreviveriam a toda varredura futura.
     E eles são o problema de verdade: NCM tem 8 dígitos, mesmo formato de um EAN-8, então um
     bipe legítimo pode cair no produto errado.
     A regra é estreita de propósito — só descarta chave de 8 dígitos cujo valor guardado NÃO
     tem esse mesmo número como código de barras conhecido. EAN-8 de verdade continua. */
  const lerIndiceEan = () => {
    const idx = readJson(EAN_INDEX_FILE, {}) || {};
    let sujo = false;
    /* 10/12 (Codex #1216, P1) — a marca `emb` (📦 o código da caixa: na separação, um bipe conta a caixa inteira) gravada até
       hoje veio do GTIN TRIBUTÁRIO, que é código da PEÇA (lib/checkout/produtos › codigosDaEmbalagem). Sem fonte provada do
       código da caixa (a API não entrega o DUN), NENHUMA marca vale: sai na leitura, e do arquivo — a reindexação completa só
       roda quando pedem, e o índice de antes seguiria contando a caixa inteira. Quando a fonte existir, esta limpeza sai junto */
    for (const chave of Object.keys(idx)) {
      if (idx[chave] && idx[chave].emb !== undefined) { delete idx[chave].emb; sujo = true; }
    }
    for (const chave of Object.keys(idx)) {
      if (!/^\d{8}$/.test(chave)) continue;          // 13 dígitos e chaves "sku:" ficam
      const it = idx[chave];
      const declarado = it && (it.ean || it.gtin || it.codigoBarras);
      if (String(declarado || '') === chave) continue;  // o produto diz que ESTE é o código dele
      delete idx[chave];
      sujo = true;
    }
    if (sujo) { try { writeJson(EAN_INDEX_FILE, idx); } catch (e) {} }
    return idx;
  };

  function lerReservas() {
  const r = readJson(RESERVAS_FILE, {});
  const agora = Date.now();
  let mudou = false;
  for (const id of Object.keys(r)) {
    const t = Date.parse(r[id] && r[id].em) || 0;
    if (!t || agora - t > RESERVA_TTL_MS) { delete r[id]; mudou = true; }
  }
  if (mudou) writeJson(RESERVAS_FILE, r);
  return r;
  }

  /* 26/12: a lista é lida pela peça única (lib/checkout/operadores) — só o que está escrito na variável */
  function lerOperadores() { return require('./operadores').lerLista(process.env[cfg.envOperadores]); }

  function lerAdmins() {
  return (process.env[cfg.envAdmin] || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  }

  /* 11/11 (dono: "jamais pode dar acesso ao dashboard pro estoquista... vai que um dia apaga"): a lista de admins VAZIA
     passou a significar NINGUÉM é admin pelo login. Antes era o contrário — sem a variável (apagada por engano, serviço
     novo, empresa nova), TODO operador logado virava admin, com dashboard e tudo. Quem tem a ADMIN_KEY continua entrando
     pela chave; pra voltar a ser admin pelo nome, é preencher a variável da empresa (GIRABKP_ADMIN / AMBBKP_ADMIN /
     GOODBKP_ADMIN). */
  function ehAdmin(nome) {
  const a = lerAdmins();
  return a.includes(String(nome || '').trim().toLowerCase());
  }

  /* 22/08 (Codex #183): 3º parâmetro OPCIONAL `signal`, pra quem chama poder CANCELAR de verdade.
   Sem ele, o Promise.race do ciclo rejeitava só a espera — o fetch continuava vivo aqui dentro, e
   cada página que estourava o prazo deixava até 4 conexões penduradas, acumulando a cada ciclo. */
  async function blingGet(pathUrl, tentativas = 3, signal = undefined) {
  let token;
  try { token = await garantirToken(); }
  catch (e) { return { ok: false, status: 401, data: null, erro: 'token: ' + e.message }; }
  /* 23/09 (retomada do #324, que ficou 575 commits pra trás) — 429 REAL × REDE CAÍDA.
     Ao esgotar as tentativas, esta função devolvia `status: 429` tanto pro Bling limitando
     quanto pra rede caindo (DNS, socket). Como o backfill espera 2/4/8 minutos no 429, uma
     queda de rede passou a custar ~14 minutos por página sem ajudar em nada.
     O status continua 429 — quem já o lê não muda —, mas agora vêm `limite` e `rede` dizendo
     o que de fato aconteceu, e só o limite REAL merece a espera longa.
     `limite` NÃO exige que nada tenha falhado por rede: num lote 429 → rede → 429, o limite é
     real e estava sendo perdido (esse era o segundo apontamento do PR original). */
  let viu429 = false, viuRede = false;
  for (let t = 0; t < tentativas; t++) {
    if (signal && signal.aborted) return { ok: false, status: 0, data: null, erro: 'abortado' };
    let r; let _fichaAtual = null;
    try {
      const _v = await vezEToken(signal);   // 13/10: rotina agendada pede a vez (tela: nao muda)
      _fichaAtual = _v.ficha;
      if (signal && signal.aborted) return { ok: false, status: 0, data: null, erro: 'abortado' };
      if (_fichaAtual === NEGADO_PELO_PORTEIRO) return { ok: false, status: 429, data: null, limite: true, rede: false, erro: 'porteiro negou a vez (fundo)' };
      // Codex #672: a espera pelo porteiro pode durar minutos — o token e revalidado DEPOIS da admissao
      if (_v.erro) return { ok: false, status: 401, data: null, erro: _v.erro };
      if (_v.token) token = _v.token;
      const _op = { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } };
      if (signal) _op.signal = signal;
      r = await fetch(BLING_BASE + pathUrl, _op);
    } catch (e) {
      if (signal && signal.aborted) return { ok: false, status: 0, data: null, erro: 'abortado' };
      viuRede = true;                                  // DNS, socket — não é o Bling limitando
      await sleep(800); continue;
    }
    if (r.status === 429) { viu429 = true; aviso429Fundo(r, _fichaAtual); await sleep(1500 * (t + 1)); continue; }
    if (r.ok) avisoOkFundo(_fichaAtual);   // Codex #672: sucesso com a ficha zera o degrau
    const txt = await r.text();
    let data = null; try { data = JSON.parse(txt); } catch (e) {}
    return { ok: r.ok, status: r.status, data };
  }
  return { ok: false, status: 429, data: null, limite: viu429, rede: viuRede };
  }

  /* Codex #524 (P1): a re-tentativa em cima de EXCEÇÃO DE REDE (fetch que lançou) supõe que o
     pedido nunca chegou no Bling — verdade pro PATCH de situação e de localização (idempotentes:
     mandar de novo dá no mesmo resultado), mas falsa pra uma ESCRITA que CRIA algo (POST de
     estoque): se o Bling processou e a conexão caiu antes da resposta chegar, a re-tentativa
     manda o MESMO lançamento de novo e duplica. `opcoes.semRetryDeRede` deixa o chamador que
     não pode arriscar isso optar por não repetir — devolve um resultado AMBÍGUO (não confirmado,
     mas também não claramente recusado) em vez de tentar de novo às cegas. Os dois chamadores
     existentes (PATCH) não passam a opção, então continuam exatamente como antes. */
  async function blingWrite(method, pathUrl, body, opcoes) {
  const semRetryDeRede = !!(opcoes && opcoes.semRetryDeRede);
  let token;
  try { token = await garantirToken(); }
  catch (e) { return { ok: false, status: 401, data: null, erro: 'token: ' + e.message }; }
  /* 24/09 — o laço volta ao 3 fixo: a versão que ficou controla a repetição por
     `semRetryDeRede` (acima), não por um teto de tentativas. O `_tentativas` era da MINHA
     versão descartada e ficou órfão aqui — o eslint do check `orfaos` pegou, e em produção
     isso quebraria TODA escrita no Bling, não só a entrada de estoque. */
  for (let t = 0; t < 3; t++) {
    const opts = { method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } };
    if (body !== undefined && body !== null) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    /* 15/10 (Codex #701): quem passa signal (prazo) cancela também a CHAMADA, não só a espera na fila do porteiro */
    if (opcoes && opcoes.signal) opts.signal = opcoes.signal;
    let r;
    const _vW = await vezEToken(opcoes && opcoes.signal), _fichaW = _vW.ficha;   // 13/10
    if (_fichaW === NEGADO_PELO_PORTEIRO) return { ok: false, status: 429, data: null, erro: 'porteiro negou a vez (fundo)' };
    if (_vW.erro) return { ok: false, status: 401, data: null, erro: _vW.erro };
    if (_vW.token) { token = _vW.token; opts.headers.Authorization = `Bearer ${token}`; }   // Codex #672: token revalidado apos a espera
    /* Codex #993 (P1): quem escreve algo que só vale se o mundo continuar como estava (ex.: mover pra Cancelado um pedido que
       o galpão ainda não despachou) passa `antesDeEscrever` — função SÍNCRONA, chamada em CADA tentativa (a 1ª e as repetições
       depois de 429/rede), imediatamente antes do fetch, sem nenhum await entre as duas. Devolvendo false, nada sai. */
    if (opcoes && typeof opcoes.antesDeEscrever === 'function' && !opcoes.antesDeEscrever()) return { ok: false, status: 0, data: null, recusado: true, erro: 'escrita recusada: a condição mudou enquanto esperava' };
    try { r = await fetch(BLING_BASE + pathUrl, opts); }
    catch (e) {
      if (semRetryDeRede) return { ok: false, status: 0, data: null, erro: 'rede: ' + e.message, ambiguo: true };
      await sleep(800); continue;
    }
    if (r.status === 429) { aviso429Fundo(r, _fichaW); await sleep(1500 * (t + 1)); continue; }
    if (r.ok) avisoOkFundo(_fichaW);   // Codex #672
    let txt;
    /* Codex #524 (P1): `fetch` já tinha resolvido aqui — o Bling aceitou o POST e mandou os
       cabeçalhos —, então uma queda de conexão durante `r.text()` escapava do catch de cima e
       saía deste laço sem o tratamento de "ambíguo". Pro chamador que não pode arriscar duplicar
       (a entrada de estoque), isso reabria exatamente o buraco que `semRetryDeRede` existe pra
       fechar: dois minutos depois, o lock local expira e o mesmo lançamento pode ser reenviado
       sem aviso. Mesma regra do catch do fetch: mesmo resultado. */
    try { txt = await r.text(); }
    catch (e) {
      if (semRetryDeRede) return { ok: false, status: 0, data: null, erro: 'rede: ' + e.message, ambiguo: true };
      await sleep(800); continue;
    }
    let data = null; try { data = JSON.parse(txt); } catch (e) {}
    return { ok: r.ok, status: r.status, data, raw: (txt || '').slice(0, 300) };
  }
  return { ok: false, status: 429, data: null };
  }

  async function moverSituacao(blingId, idSituacao, opcoes) {
  return await blingWrite('PATCH', `/pedidos/vendas/${blingId}/situacoes/${idSituacao}`, null, opcoes);
  }



  return { ensureDir, readJson, writeJson, dataISO, json, html, lerReservas, lerOperadores, lerAdmins, ehAdmin, blingGet, blingWrite, moverSituacao, manifest, salvarManifest, skuEanCache, locCache, salvarLoc, salvarSkuEan, lerIndiceEan };
}

module.exports = { criar };
