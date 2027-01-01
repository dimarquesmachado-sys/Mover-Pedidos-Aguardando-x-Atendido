'use strict';
/* ═════════════════════════════════════════════════════════════════
   lib/galpao-tarefas.js — AS TAREFAS DO ESTOQUISTA (passo 8 do WMS, 11/12/2026)

   O dono: "é bom termos um botão de tarefas pendentes no checkout pro estoquista, e q sempre q fique sem pedidos na tela ou
   no fim do dia … aparecer pro estoquista se mexer e agilizar aquela tarefa … cobrando com um confirmado assim q ele
   procede"; "Se eu coloquei tarefa, deixa o botão com sinal, sinalizando q tem coisa nova. E o ideal seria ter algumas
   prioridades"; e o desenho (11/12): uma FILA ÚNICA — as tarefas que o admin cria (🔴 vermelha, 🟡 amarela, 🟢 verde; a
   posição, o produto e pra quem, se quiser) e as que o sistema gera sozinho (só 🟡 e 🟢, a qualquer hora — a exceção é a ⬇️ reposição
   urgente, 🔴: o dono, 17/12, D20 do docs/NORTE-ESTOQUE-INTELIGENTE.md: "se tiver q pegar mais caixas, durante a separação, aí tem q ser
   na hora sim"); quem PEGA fica com
   ela (os outros veem com quem está); o FEITO da tarefa com posição é o bipe da posição (a prova de que foi lá), sem posição
   é o ✅ com nome e hora; a do sistema some sozinha quando o sistema vê que foi feita (nunca um clique que diz que fez).

   Cada empresa tem as dela, num arquivo na pasta de cache dela (quem chama dá o caminho). As do SISTEMA não moram aqui: quem
   lista manda as de agora (`sistema` — a rota as monta da contagem e da separação); aqui fica só quem PEGOU cada uma.
   18/12 (8b1d2b, o Codex no #1396) — a do sistema SEM DATA PRÓPRIA (NASCE_NA_LISTA: a ⬇️ reposição — ela nasce da casa que se
   esvaziou, dos pedidos que chegaram, do mínimo que mudou: nada disso deixa a data dela no estoque) nasce quando a lista a vê
   pela 1ª vez: a data fica aqui (`nascidas`) e sai quando a fonte dela lê sem ela (feita) — a volta é outra vez dela (a pega de
   antes não vale; o sinal das novas acende). `fontes` e `lido_em` (quando a rota começou a ler) põem as leituras em ordem: só a
   lista que começou a ser lida DEPOIS da última que a viu diz que ela sumiu (`visto` — a lista lenta, lida antes, não apaga a que
   outra acabou de ver), e a lista lida antes de ela sumir não a faz nascer de novo (`sumidas`, por uma hora).

   criar({ arquivo, agora? }) → {
     listar({ quem, sistema, fontes?, lido_em?, lidos? }) → { ok, tarefas:[…], novas, visto_em, avisos? } | { ok:false, erro }
       (`lidos`: { tipo: hora } — a hora da leitura de uma fonte quando ela é outra que a da lista: a conta guardada do 🧩 juntar)
     feitas({ dias })                      → { ok, tarefas:[…] }   (as do admin feitas ou canceladas, as mais novas primeiro)
     criarTarefa({ titulo, prioridade, posicao?, sku?, para?, quem, envio? }) → { ok, tarefa, repetido? } | { ok:false, st, erro }
                                           (`envio`: o recibo da ação de criar — o mesmo de novo devolve a tarefa que ele criou)
     pegar({ id, quem, sistema, fontes, lido_em?, lidos? })  → { ok, tarefa } | { ok:false, st, erro }
     soltar({ id, quem, admin, sistema, fontes }) → { ok, tarefa } | { ok:false, st, erro }
     feito({ id, quem, posicao, admin })   → { ok, tarefa } | { ok:false, st, erro }   (`posicao`: a etiqueta bipada, já no código do cadastro)
     cancelar({ id, quem })                → { ok, tarefa } | { ok:false, st, erro }   (só admin — quem chama confere)
     visto({ quem })                       → { ok, visto_em } | { ok:false, st, erro }
   }
   O arquivo que não lê NUNCA vira "nenhuma tarefa" calado: responde o erro (a tela mostra), e quem grava recusa — gravar por
   cima apagaria as que estão lá.
   ═════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');

const PRIORIDADES = ['vermelha', 'amarela', 'verde'];   /* 🔴 urgente (aparece na hora) · 🟡 moderada · 🟢 leve */
const MAX_TITULO = 200;
const MAX_ABERTAS = 300;          /* as do admin abertas ao mesmo tempo */
const GUARDAR_FEITAS_DIAS = 30;   /* as feitas/canceladas ficam esse tempo (o admin vê quem fez e quando) */
const MAX_FEITAS = 500;
const ID_RE = /^(T[a-z0-9]{6,24}|sis:[a-z]{2}:[^\s]{1,200})$/;
const ENVIO_RE = /^[A-Za-z0-9_-]{8,64}$/;   /* (o código do envio da tela — o mesmo de lib/galpao-estoque) */
const NASCE_NA_LISTA = ['rp', 'jt', 'cc', 'pm', 'mm', 'cv'];   /* as do sistema sem data própria (a ⬇️ reposição, o 🧩 juntar, a 🔢 contagem cíclica — 19/12): nascem quando a lista as vê (o cabeçalho, 18/12) */
const SUMIDA_MS = 3600000;       /* quanto tempo a que sumiu é lembrada (a lista lenta leva segundos) */

const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'galpao-tarefas.json');
const nomeDe = (q) => String(q == null ? '' : q).trim().slice(0, 60);
const igual = (a, b) => !!a && !!b && nomeDe(a).toLowerCase() === nomeDe(b).toLowerCase();

function criar(opcoes) {
  const arq = opcoes && opcoes.arquivo;
  if (!arq) throw new Error('galpao-tarefas: falta o arquivo');
  const agoraPadrao = opcoes.agora || (() => Date.now());
  const iso = () => new Date(agoraPadrao()).toISOString();

  function ler() {
    let txt;
    try { txt = fs.readFileSync(arq, 'utf8'); }
    catch (e) {
      if (e && e.code === 'ENOENT') return { tarefas: {}, pegas: {}, vistos: {}, recibos: {}, nascidas: {}, sumidas: {} };
      return null;
    }
    let d;
    try { d = JSON.parse(txt); } catch (e) { return null; }
    if (!d || typeof d !== 'object' || !d.tarefas || typeof d.tarefas !== 'object' || Array.isArray(d.tarefas)) return null;
    if (!d.pegas || typeof d.pegas !== 'object' || Array.isArray(d.pegas)) d.pegas = {};
    if (!d.vistos || typeof d.vistos !== 'object' || Array.isArray(d.vistos)) d.vistos = {};
    if (!d.recibos || typeof d.recibos !== 'object' || Array.isArray(d.recibos)) d.recibos = {};
    if (!d.nascidas || typeof d.nascidas !== 'object' || Array.isArray(d.nascidas)) d.nascidas = {};
    for (const id of Object.keys(d.nascidas)) { const n = d.nascidas[id]; if (!n || typeof n !== 'object' || typeof n.em !== 'string') delete d.nascidas[id]; }
    if (!d.sumidas || typeof d.sumidas !== 'object' || Array.isArray(d.sumidas)) d.sumidas = {};
    return d;
  }
  const ERRO_LER = { ok: false, st: 500, erro: 'não consegui ler as tarefas do galpão — nada foi mudado' };
  function gravar(d) {
    /* as feitas/canceladas de mais de GUARDAR_FEITAS_DIAS saem; e ficam no máximo MAX_FEITAS, as mais novas */
    const lim = agoraPadrao() - GUARDAR_FEITAS_DIAS * 86400000;
    const fim = (t) => Date.parse((t.feita && t.feita.em) || (t.cancelada && t.cancelada.em) || '');
    const fechadas = Object.values(d.tarefas).filter((t) => t.feita || t.cancelada).sort((a, b) => fim(b) - fim(a));
    fechadas.forEach((t, i) => { if (i >= MAX_FEITAS || !(fim(t) >= lim)) delete d.tarefas[t.id]; });
    for (const e of Object.keys(d.recibos || {})) if (!d.recibos[e] || !d.tarefas[d.recibos[e].id]) delete d.recibos[e];   /* (o recibo sai com a tarefa) */
    const tmp = arq + '.tmp-' + process.pid;
    try {
      fs.mkdirSync(path.dirname(arq), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(d));
      fs.renameSync(tmp, arq);   /* troca inteira: queda no meio não deixa o arquivo pela metade */
      return true;
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch (e2) { /* (não chegou a existir) */ }
      return false;
    }
  }
  const ERRO_GRAVAR = { ok: false, st: 500, erro: 'não consegui gravar as tarefas do galpão — nada foi mudado' };

  /* a do SISTEMA que a rota mandou (o que ela leu agora) → a tarefa da fila | null (malformada: fica fora, nunca inventada) */
  function doSistema(s) {
    if (!s || typeof s !== 'object' || typeof s.id !== 'string' || s.id.indexOf('sis:') !== 0 || !ID_RE.test(s.id)) return null;
    /* (o dono: as do sistema, só 🟡 e 🟢 — e a 🔴 da ⬇️ reposição urgente, a D20 de 17/12: só ela; outra 🔴 do sistema fica fora) */
    if (s.prioridade !== 'amarela' && s.prioridade !== 'verde' && !(s.prioridade === 'vermelha' && tipoSis(s.id) === 'rp')) return null;
    const titulo = String(s.titulo == null ? '' : s.titulo).trim();
    if (!titulo) return null;
    return Object.assign({ id: s.id, origem: 'sistema', tipo: String(s.tipo || ''), prioridade: s.prioridade, titulo: titulo.slice(0, MAX_TITULO),
      criada_em: typeof s.criada_em === 'string' ? s.criada_em : null },
    s.detalhe ? { detalhe: String(s.detalhe).slice(0, 300) } : {}, s.posicao ? { posicao: String(s.posicao) } : {}, s.sku ? { sku: String(s.sku) } : {},
    s.link ? { link: String(s.link) } : {});
  }
  /* a pega de uma do SISTEMA só vale pra ESTA vez dela: o id é o tipo + a posição (+ o produto), e a mesma tarefa volta depois de
     feita (o "não tem aqui" de novo, outra caixa sem resposta) — a pega de antes de ela nascer de novo não vale, e a tarefa volta
     pra fila de todos (Codex #1232). A vez de agora nasceu em `criada_em` (a marca, a contagem mais velha sem resposta) */
  function pegaDoSistema(d, t) {
    const p = d.pegas[t.id];
    if (!p) return null;
    const nasceu = Date.parse(t.criada_em || '');
    return nasceu > 0 && !(Date.parse(p.em || '') >= nasceu) ? null : p;
  }
  /* o tipo da do sistema pelo id ('sis:rc:…' → 'rc') */
  const tipoSis = (id) => String(id).split(':')[1] || '';
  const nasceNaLista = (id) => NASCE_NA_LISTA.indexOf(tipoSis(id)) >= 0;
  /* a do sistema da lista de agora, com a data de nascimento dela (a sem data própria: a gravada aqui) */
  function sisDe(d, s) {
    const t = doSistema(s);
    if (t && nasceNaLista(t.id)) t.criada_em = d.nascidas[t.id] ? d.nascidas[t.id].em : null;
    return t;
  }
  /* a hora da leitura da fonte da tarefa `id` (ms; NaN: não se sabe) — a dela em `lidos`, senão a da lista */
  const lidoDe = (id, lidoEm, lidos) => Date.parse((lidos && typeof lidos === 'object' && typeof lidos[tipoSis(id)] === 'string' ? lidos[tipoSis(id)] : lidoEm) || '');
  /* (18/12) o NASCIMENTO das sem data própria: `nascidas[id]` = { em (a data dela), visto (a leitura mais nova que a viu) }. A que
     a lista vê e não tem data ganha a de agora; a que a fonte leu SEM ela sai — volta como outra vez (`sumidas[id]`: a leitura que
     não a viu). As leituras vão pela ordem em que COMEÇARAM: a lenta, que começou antes, não apaga a que outra viu depois, nem faz
     nascer de novo a que outra viu sumir. Sem a hora da leitura: não apaga e não refaz. Muda `d` → true se mudou (quem chama grava).
     (o Codex, #1403) A hora é a de CADA fonte: `lidos[tipo]` quando ela é outra (a conta guardada do 🧩 juntar), senão `lidoEm` — a
     hora velha de uma fonte não segura a ordem das outras */
  function nascer(d, sistema, fontes, lidoEm, lidos) {
    const vivas = new Set(), em = iso(), leu = Array.isArray(fontes) ? fontes : [];
    let mudou = false;
    for (const id of Object.keys(d.sumidas)) {
      if (!(Date.parse(d.sumidas[id]) > agoraPadrao() - SUMIDA_MS)) { delete d.sumidas[id]; mudou = true; }
    }
    for (const t of (Array.isArray(sistema) ? sistema : []).map(doSistema)) {
      if (!t || !nasceNaLista(t.id)) continue;
      vivas.add(t.id);
      const lido = lidoDe(t.id, lidoEm, lidos), lidoIso = lido > 0 ? new Date(lido).toISOString() : null;
      const n = d.nascidas[t.id];
      if (n) {
        if (lidoIso && !(Date.parse(n.visto || '') >= lido)) { n.visto = lidoIso; mudou = true; }   /* (viva nesta leitura) */
        continue;
      }
      if (d.sumidas[t.id] && !(lido > Date.parse(d.sumidas[t.id]))) continue;   /* (lida antes de ela sumir: é a vez que acabou) */
      d.nascidas[t.id] = { em, visto: lidoIso || em }; delete d.sumidas[t.id]; mudou = true;
    }
    for (const id of Object.keys(d.nascidas)) {
      if (vivas.has(id) || leu.indexOf(tipoSis(id)) < 0) continue;
      const lido = lidoDe(id, lidoEm, lidos), lidoIso = lido > 0 ? new Date(lido).toISOString() : null;
      if (!lidoIso || !(lido > Date.parse(d.nascidas[id].visto || ''))) continue;   /* (começou antes da última que a viu: não sei) */
      delete d.nascidas[id]; d.sumidas[id] = lidoIso; mudou = true;
    }
    return mudou;
  }
  /* a tarefa vista por `quem`: minha (pegou ela), livre, ou com outro */
  function comEstado(t, pega, quem) {
    const c = Object.assign({}, t);
    if (pega) c.pegou = { quem: pega.quem, em: pega.em };
    c.estado = !pega ? 'livre' : igual(pega.quem, quem) ? 'minha' : 'de_outro';
    return c;
  }
  const rank = (t) => PRIORIDADES.indexOf(t.prioridade);
  const rankEstado = (t) => (t.estado === 'minha' ? 0 : t.estado === 'livre' ? 1 : 2);
  function ordenar(lista) {
    return lista.sort((a, b) => rank(a) - rank(b) || rankEstado(a) - rankEstado(b) || String(a.criada_em || '').localeCompare(String(b.criada_em || '')) || a.id.localeCompare(b.id));
  }

  /* a fila de `quem`: as do admin abertas e as do sistema de agora, 🔴 → 🟡 → 🟢 (dentro de cada uma: as minhas, as livres, as dos
     outros; a mais velha primeiro). `novas`: as que chegaram depois da última vez que ele abriu a lista (o sinal do botão) — as
     que estão com outro não contam */
  function listar(o) {
    const quem = nomeDe(o && o.quem);
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler as tarefas do galpão' };
    const avisos = [];
    if (nascer(d, o && o.sistema, o && o.fontes, o && o.lido_em, o && o.lidos) && !gravar(d)) avisos.push('não consegui gravar quando as tarefas do sistema apareceram: o sinal das novas pode acender de novo');
    const fila = [];
    for (const t of Object.values(d.tarefas)) {
      if (t.feita || t.cancelada) continue;
      fila.push(comEstado(t, t.pegou || null, quem));
    }
    for (const s of Array.isArray(o && o.sistema) ? o.sistema : []) {
      const t = sisDe(d, s);
      if (t) fila.push(comEstado(t, pegaDoSistema(d, t), quem));
    }
    const visto = quem ? d.vistos[quem.toLowerCase()] || null : null;
    const novas = fila.filter((t) => t.estado !== 'de_outro' && t.criada_em && (!visto || t.criada_em > visto)).length;
    return Object.assign({ ok: true, tarefas: ordenar(fila), novas, visto_em: visto }, avisos.length ? { avisos } : {});
  }

  function feitas(o) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler as tarefas do galpão' };
    const dias = Number.isInteger(o && o.dias) && o.dias > 0 ? Math.min(o.dias, GUARDAR_FEITAS_DIAS) : 7;
    const lim = agoraPadrao() - dias * 86400000;
    const fim = (t) => Date.parse((t.feita && t.feita.em) || (t.cancelada && t.cancelada.em) || '');
    return { ok: true, tarefas: Object.values(d.tarefas).filter((t) => (t.feita || t.cancelada) && fim(t) >= lim).sort((a, b) => fim(b) - fim(a)).map((t) => Object.assign({}, t)) };
  }

  function criarTarefa(o) {
    const quem = nomeDe(o && o.quem);
    if (!quem) return { ok: false, st: 401, erro: 'precisa estar logado' };
    const titulo = String((o && o.titulo) == null ? '' : o.titulo).replace(/\s+/g, ' ').trim();
    if (!titulo) return { ok: false, st: 400, erro: 'escreva o que é pra fazer' };
    if (titulo.length > MAX_TITULO) return { ok: false, st: 400, erro: 'o texto passou de ' + MAX_TITULO + ' letras — resuma' };
    if (PRIORIDADES.indexOf(o.prioridade) < 0) return { ok: false, st: 400, erro: 'escolha a prioridade: 🔴 urgente, 🟡 moderada ou 🟢 leve' };
    const para = nomeDe(o.para);
    const envio = o.envio == null ? null : o.envio;
    if (envio !== null && (typeof envio !== 'string' || !ENVIO_RE.test(envio))) return { ok: false, st: 400, erro: 'envio inválido' };
    const d = ler(); if (!d) return ERRO_LER;
    /* (Codex, revisão de 11/12 — item 7) O RECIBO DA AÇÃO DE CRIAR: a resposta que se perdeu depois de gravar, e o admin toca Criar
       de novo — o mesmo envio devolve a tarefa que ele já criou (uma só, nunca duas pra mesma ordem). Outra ação (o formulário aberto
       de novo) é outro envio: a segunda tarefa com o mesmo texto continua possível */
    const rec = envio && d.recibos[envio], ja = rec && d.tarefas[rec.id];
    if (ja) return { ok: true, repetido: true, tarefa: Object.assign({}, ja) };
    if (Object.values(d.tarefas).filter((t) => !t.feita && !t.cancelada).length >= MAX_ABERTAS) {
      return { ok: false, st: 409, erro: 'já tem ' + MAX_ABERTAS + ' tarefas abertas — feche ou cancele algumas antes' };
    }
    const em = iso();
    let id;
    do { id = 'T' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); } while (d.tarefas[id]);
    const t = Object.assign({ id, origem: 'admin', prioridade: o.prioridade, titulo, criada_em: em, criada_por: quem },
      o.posicao ? { posicao: String(o.posicao) } : {}, o.sku ? { sku: String(o.sku).trim().toUpperCase().slice(0, 120) } : {},
      para ? { para, pegou: { quem: para, em } } : {});   /* (com nome: já é dele — o "para quem" do admin) */
    d.tarefas[id] = t;
    if (envio) d.recibos[envio] = { id, em };
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, tarefa: Object.assign({}, t) };
  }

  /* a tarefa aberta `id` (a do admin, do arquivo; a do sistema, da lista de agora) → { t, sis } | { erro }. `fontes`: os tipos das do
     sistema que a rota CONSEGUIU ler agora — a que não está na lista só "já foi feita" se a fonte dela carregou (senão: não sei) */
  function acharAberta(d, id, sistema, fontes) {
    if (typeof id !== 'string' || !ID_RE.test(id)) return { erro: { ok: false, st: 400, erro: 'tarefa inválida' } };
    if (id.indexOf('sis:') === 0) {
      const t = (Array.isArray(sistema) ? sistema : []).map((s) => sisDe(d, s)).find((x) => x && x.id === id);
      if (t) return { t, sis: true };
      if (!(Array.isArray(fontes) && fontes.indexOf(tipoSis(id)) >= 0)) return { erro: { ok: false, st: 503, erro: 'não consegui ler agora as tarefas do sistema — nada foi mudado, tente de novo' } };
      return { erro: { ok: false, st: 404, erro: 'essa tarefa já foi feita (ou mudou) — atualize a lista' } };
    }
    const t = d.tarefas[id];
    if (!t) return { erro: { ok: false, st: 404, erro: 'tarefa não encontrada — atualize a lista' } };
    if (t.feita) return { erro: { ok: false, st: 409, erro: 'essa tarefa já foi feita por ' + t.feita.quem } };
    if (t.cancelada) return { erro: { ok: false, st: 409, erro: 'essa tarefa foi cancelada' } };
    return { t, sis: false };
  }

  function pegar(o) {
    const quem = nomeDe(o && o.quem);
    if (!quem) return { ok: false, st: 401, erro: 'precisa estar logado' };
    const d = ler(); if (!d) return ERRO_LER;
    /* (a que a lista ainda não viu nasce agora: a pega é desta vez dela). O que o nascimento mudou é gravado mesmo quando a pega
       não acontece (o Codex, #1396: a que sumiu e a pega recusada — sem gravar, a volta dela herdava a data e o dono de antes) */
    const mudou = nascer(d, o.sistema, o.fontes, o.lido_em, o.lidos);
    const sem = (r) => { if (mudou) gravar(d); return r; };
    const a = acharAberta(d, o.id, o.sistema, o.fontes); if (a.erro) return sem(a.erro);
    const atual = a.sis ? pegaDoSistema(d, a.t) : a.t.pegou;
    if (atual && !igual(atual.quem, quem)) return sem({ ok: false, st: 409, erro: 'essa tarefa está com ' + atual.quem });
    if (atual) return sem({ ok: true, tarefa: comEstado(a.t, atual, quem) });   /* (já era dele: a pega não muda) */
    const pega = { quem, em: iso() };
    if (a.sis) {
      /* as pegas que não valem mais saem junto: a de uma vez anterior da tarefa, e a da que sumiu (feita) — só das fontes que
         carregaram agora (a fonte que não carregou não diz que a tarefa foi feita: a pega dela fica) e só a pega de ANTES de a
         leitura começar (o Codex, #1396: a lista lenta não tira a pega que outro acabou de fazer numa tarefa que ela não viu; quem
         não diz quando leu fica como era) */
      const fontes = Array.isArray(o.fontes) ? o.fontes : [];
      const vivas = new Map((Array.isArray(o.sistema) ? o.sistema : []).map((s) => sisDe(d, s)).filter(Boolean).map((t) => [t.id, t]));
      for (const k of Object.keys(d.pegas)) {
        const v = vivas.get(k), lido = lidoDe(k, o.lido_em, o.lidos);   /* (a hora da fonte DELA) */
        if (v ? !pegaDoSistema(d, v) : fontes.indexOf(tipoSis(k)) >= 0 && (!(lido > 0) || Date.parse((d.pegas[k] && d.pegas[k].em) || '') < lido)) delete d.pegas[k];
      }
      d.pegas[a.t.id] = pega;
    } else a.t.pegou = pega;
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, tarefa: comEstado(a.t, pega, quem) };
  }

  function soltar(o) {
    const quem = nomeDe(o && o.quem);
    if (!quem) return { ok: false, st: 401, erro: 'precisa estar logado' };
    const d = ler(); if (!d) return ERRO_LER;
    const a = acharAberta(d, o.id, o.sistema, o.fontes); if (a.erro) return a.erro;
    const atual = a.sis ? pegaDoSistema(d, a.t) : a.t.pegou;
    if (!atual) return { ok: true, tarefa: comEstado(a.t, null, quem) };
    if (!igual(atual.quem, quem) && o.admin !== true) return { ok: false, st: 403, erro: 'essa tarefa está com ' + atual.quem + ' — só ele (ou o admin) solta' };
    if (a.sis) delete d.pegas[a.t.id];
    else { delete a.t.pegou; delete a.t.para; }   /* (solta: volta pra fila de todos) */
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, tarefa: comEstado(a.t, null, quem) };
  }

  /* o FEITO (só as do admin: a do sistema some sozinha quando o sistema vê que foi feita). A que tem posição pede o BIPE dela
     (`posicao`, a etiqueta já no código do cadastro): a prova de que a pessoa foi lá */
  function feito(o) {
    const quem = nomeDe(o && o.quem);
    if (!quem) return { ok: false, st: 401, erro: 'precisa estar logado' };
    if (typeof (o && o.id) === 'string' && o.id.indexOf('sis:') === 0) return { ok: false, st: 400, erro: 'essa tarefa some sozinha quando o sistema vê que foi feita — faça e atualize a lista' };
    const d = ler(); if (!d) return ERRO_LER;
    const a = acharAberta(d, o.id, null); if (a.erro) return a.erro;
    const t = a.t;
    if (t.pegou && !igual(t.pegou.quem, quem) && o.admin !== true) return { ok: false, st: 409, erro: 'essa tarefa está com ' + t.pegou.quem };
    if (t.posicao) {
      if (!o.posicao) return { ok: false, st: 400, erro: 'bipe a etiqueta da posição ' + t.posicao + ' pra confirmar' };
      if (String(o.posicao) !== t.posicao) return { ok: false, st: 400, erro: 'a posição bipada (' + String(o.posicao).slice(0, 30) + ') não é a da tarefa (' + t.posicao + ') — nada foi marcado' };
    }
    t.feita = Object.assign({ quem, em: iso() }, t.posicao ? { bipe: t.posicao } : {});
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, tarefa: Object.assign({}, t) };
  }

  function cancelar(o) {
    const quem = nomeDe(o && o.quem);
    if (!quem) return { ok: false, st: 401, erro: 'precisa estar logado' };
    if (typeof (o && o.id) === 'string' && o.id.indexOf('sis:') === 0) return { ok: false, st: 400, erro: 'a tarefa do sistema não se cancela — ela some quando for feita' };
    const d = ler(); if (!d) return ERRO_LER;
    const a = acharAberta(d, o.id, null); if (a.erro) return a.erro;
    a.t.cancelada = { quem, em: iso() };
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, tarefa: Object.assign({}, a.t) };
  }

  function visto(o) {
    const quem = nomeDe(o && o.quem);
    if (!quem) return { ok: false, st: 401, erro: 'precisa estar logado' };
    const d = ler(); if (!d) return ERRO_LER;
    const em = iso();
    d.vistos[quem.toLowerCase()] = em;
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, visto_em: em };
  }

  return { listar, feitas, criarTarefa, pegar, soltar, feito, cancelar, visto };
}

module.exports = { criar, arquivo, PRIORIDADES, MAX_TITULO, MAX_ABERTAS, GUARDAR_FEITAS_DIAS, MAX_FEITAS, NASCE_NA_LISTA };
