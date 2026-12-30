'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-galpao-aprovar.js — APROVAR A CONTAGEM DO GALPÃO NO BLING (30/11/2026, contagem de 01/12)

   O dono: "uma tela extra pro admin, eu, só pra bater o martelo do que vai atualizar somando ou debitando estoque do
   produto no Bling". E: "se der muita discrepância do que ele contou versus o que tem no Bling, é sinal de alerta".

   Por produto: o CONTADO (a soma dos endereços — lib/galpao-estoque) contra o saldo FÍSICO do Bling no depósito da
   empresa (a mesma env <TAG>_DEPOSITO_GERAL da contagem) NA HORA DA CONTAGEM. Aprovar lança a DIFERENÇA nesse depósito:
   entrada se contou mais, saída se contou menos (lib/checkout/estoque-entrada — a peça que escreve no Bling).

   A BASE É O BLING DA HORA DA CONTAGEM (revisão de 30/11): contou 5 às 10h com o Bling em 5; às 11h saíram 2 vendidos
   (prateleira 3, Bling 3); aprovar às 15h contra o Bling de AGORA dava "+2" e lançava 2 que não existem. Cada contagem
   guarda o saldo daquela hora (rotas-galpao-local); a diferença é contado − esse saldo, e o lançamento (que soma ou
   tira a diferença) continua certo seja quando for aprovado. Sem essa referência — contado antes desta versão, o Bling
   não respondeu na hora, ou o Bling MUDOU entre a contagem de um endereço e a de outro (vendeu no meio, não dá pra
   saber de qual) — a diferença é contra o Bling de agora, com o aviso, e só um a um.

   ⚠️ É ESCRITA DE MÃO ÚNICA. Por isso:
     · só admin EXPLÍCITO (sem lista de admins configurada, ninguém passa — a regra da contagem);
     · o admin aprova o que VIU: a tela manda o contado e o saldo que ele viu, e o servidor relê os dois na hora — se
       qualquer um mudou, recusa ("atualize e confira");
     · produto com pedido em aberto NA HORA DA CONTAGEM (ATENDIDO ainda não conferido, ou AGUARDANDO) fica BLOQUEADO: a
       unidade vendida podia estar na prateleira (contada) e já baixada no Bling, ou já na separação (não contada) — a
       diferença não diz a verdade. Só passa se o admin marcar que conferiu, item por item (sem a referência, vale a
       fila de agora, como antes);
     · diferença grande (5+ unidades e 20%+ do saldo) é ALERTA: não vai no "aprovar todos", só um a um;
     · o registro é gravado ANTES de chamar o Bling (em andamento) e completado depois: se o processo cair no meio, o
       item aparece como "confira no Bling", nunca como pendente (lançar de novo poderia duplicar). Resposta perdida do
       Bling (ambíguo) idem. O admin resolve dizendo se entrou ou não;
     · um lote por vez, em fila, com pausa entre os itens; 3 falhas de conexão seguidas param o lote.
   Kit / pai de grade: a peça de escrita recusa (o estoque é dos componentes).
   02/12 — A ÁREA DE DEFEITO (lib/galpao-planta › ehDefeito; o dono: "o da GOOD, o J-13 todo já pode deixar como DEFEITO"):
   o que está contado numa posição de área de defeito NÃO é estoque bom — fica fora do contado, das referências e do
   lançamento no GERAL (estoque().resumo(doGeral) e companhia), e aparece numa lista à parte (`defeito`), só pra ver: o
   lançamento no depósito DEFEITO é o passo seguinte. Levou da posição boa pra área de defeito e marcou "não está aqui"
   na de antes: o GERAL mostra a baixa.

   Rotas (sessão + admin explícito):
     GET  <prefixo>/galpao-aprovar                 a tela
     GET  <prefixo>/galpao-aprovar-lista           { ok, deposito, produtos:[…], aprovados:[…] }
     POST <prefixo>/galpao-aprovar-aplicar         { itens:[{ chave, contado, bling, base, forcar?, um_a_um? }] } → { ok, itens:[…] }
                                                   (base 'contagem' = bling é o saldo da hora da contagem; 'agora' = sem ela)
     POST <prefixo>/galpao-aprovar-resolver        { chave, entrou } — o admin conferiu no Bling o que ficou ambíguo
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const arquivoExiste = require('../arquivo-existe');   /* (29/12: o disco que falha não é "não existe") */
const path = require('path');
const { criar: criarEstoque } = require('../galpao-estoque');

const EM_ANDAMENTO_MS = 120000;     /* registro "em andamento" mais velho que isso = o processo caiu no meio */
const MAX_LOTE = 100;
const HIST_MAX = 20;                /* aprovações guardadas por produto */

/* diferença grande: 5 unidades ou mais E 20% ou mais do saldo (saldo 0 com contado 5+ também é) */
function alerta(delta, bling) {
  const d = Math.abs(Number(delta) || 0);
  return d >= 5 && d >= 0.2 * Math.max(0, Number(bling) || 0);
}

/* a BASE da diferença de um produto, pelas referências das contagens que compõem o total (lib/galpao-estoque resumo().refs):
   todas com o saldo do Bling lido e IGUAL → { ok, bling, em, fila } (a fila = a maior vista na hora de qualquer uma);
   senão → { ok:false, motivo }. (12/12, revisão do Codex de 11/12) `dep` = o depósito da empresa AGORA: a foto tirada em
   OUTRO depósito (a env mudou — a incorporação das empresas) não vale; a de antes desta versão não diz o depósito: vale */
const SEM_REF = 'contado antes da referência do Bling (antes desta versão)';
function referenciaDe(p, dep) {
  const refs = (p && Array.isArray(p.refs)) ? p.refs : [];
  if (!refs.length) return { ok: false, motivo: SEM_REF };
  let fila = { atendido: 0, aguardando: 0, incompleto: false }, em = '', primeira = null, ultima = null, id = null;
  /* o motivo diz ONDE: é esse endereço que o estoquista reconta pra ter a referência */
  for (const r of refs) {
    const onde = r && r.endereco ? ' — ' + r.endereco : '';
    if (!r || r.sem) return { ok: false, motivo: SEM_REF + onde };
    if (r.pendente) return { ok: false, motivo: 'o saldo do Bling da hora da contagem ainda não chegou' + onde };
    if (r.misto) return { ok: false, motivo: 'movido pra um endereço que tinha outra contagem dele' + onde };
    if (dep && r.deposito != null && String(r.deposito) !== String(dep)) return { ok: false, motivo: 'o saldo da contagem é de outro depósito do Bling (' + r.deposito + '; o desta empresa agora é ' + dep + ') — reconte' + onde };
    if (r.bling == null || !Number.isFinite(Number(r.bling))) return { ok: false, motivo: 'o Bling não respondeu na hora da contagem' + (r.erro ? ' (' + String(r.erro).slice(0, 120) + ')' : '') + onde };
    /* (19/12, A008) DE QUAL cadastro do Bling é o saldo da foto (a de antes desta versão não diz): duas fotos de cadastros
       diferentes não são a mesma base — o código mudou de dono entre uma contagem e outra */
    if (r.produto_id != null && r.produto_id !== '') {
      if (id && id !== String(r.produto_id)) return { ok: false, motivo: 'as contagens deste produto leram o saldo de cadastros DIFERENTES do Bling (ids ' + id + ' e ' + r.produto_id + ') — reconte' + onde };
      id = String(r.produto_id);
    }
    if (!primeira || String(r.em) < String(primeira.em)) primeira = r;
    if (!ultima || String(r.em) > String(ultima.em)) ultima = r;
    if (String(r.em) > em) em = String(r.em);
    const f = r.fila || {};
    const at = fila.atendido_incompleto || f.atendido_incompleto;   /* (25/12, A009) */
    fila = Object.assign({ atendido: Math.max(fila.atendido, Number(f.atendido) || 0), aguardando: Math.max(fila.aguardando, Number(f.aguardando) || 0), incompleto: fila.incompleto || !!f.incompleto || !!at }, at ? { atendido_incompleto: at } : {});
  }
  if (refs.some((r) => Number(r.bling) !== Number(refs[0].bling))) {
    return { ok: false, motivo: 'o Bling mudou entre a contagem de um endereço e a de outro (' + Number(primeira.bling) + ' em ' + primeira.endereco + ' → ' +
      Number(ultima.bling) + ' em ' + ultima.endereco + ') — vendeu ou entrou no meio' };
  }
  return { ok: true, bling: Number(refs[0].bling), em, fila, id };
}
/* (06/12) o atendido que ainda pode estar na PRATELEIRA: sem o que a 📦 separação pela posição já tirou pra esses pedidos
   (`separado` — a fila de agora traz; a da hora da contagem já vem sem, lib/checkout/rotas-galpao-local › tirarReferencia).
   O dono: o que a lista tirou de um pedido ainda não conferido não é "pedido em aberto" pra aprovação */
const naFila = (f) => (f ? Math.max(0, (Number(f.atendido) || 0) - (Number(f.separado) || 0)) + (Number(f.aguardando) || 0) : 0);
const temPedido = (f) => !!(f && (naFila(f) > 0 || f.incompleto || f.aguardando_incompleto || f.atendido_incompleto));

function criar(ctx) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'marca', 'CACHE_DIR', 'blingGet', 'blingWrite', 'ehAdmin', 'lerAdmins', 'filaDe', 'envDeposito']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-galpao-aprovar: falta ' + n + ' no contexto');
  }
  const { prefixo, json, readBody, validarSessao, marca, CACHE_DIR } = ctx;
  const GVOL = require('../galpao-volume'), VOL = require('../produto-volumes');   /* (22/12: a caixa 2+ do produto em mais de um volume) */
  const agora = ctx.agora || (() => Date.now());
  const dormir = typeof ctx.sleep === 'function' ? ctx.sleep : ((ms) => new Promise((r) => setTimeout(r, ms)));
  let _estoque = null, _lib = null;
  const estoque = () => _estoque || (_estoque = criarEstoque({ arquivo: path.join(CACHE_DIR, 'galpao-estoque.json') }));
  const lib = () => _lib || (_lib = require('./estoque-entrada').criar({ blingGet: ctx.blingGet, blingWrite: ctx.blingWrite, PAUSA_MS: ctx.PAUSA_MS || 350, sleep: dormir }));
  const deposito = () => process.env[ctx.envDeposito] || '';
  /* 02/12 — a conta do GERAL é tudo que NÃO é área de defeito (a planta é uma só, a do galpão; ctx.ehDefeito só nos testes) */
  const ehDefeito = typeof ctx.ehDefeito === 'function' ? ctx.ehDefeito : require('../galpao-planta').ehDefeito;
  const doGeral = (endereco) => ehDefeito(endereco) !== true, daAreaDeDefeito = (endereco) => ehDefeito(endereco) === true;
  /* 03/12 (Codex #1094) — cada filtro diz a CONTA dele: o "não está aqui" guardado com a conta em que nasceu fica nela, mesmo
     que a área de defeito do prédio mude depois (lib/galpao-estoque › valeZeroDo) */
  doGeral.conta = 'geral'; daAreaDeDefeito.conta = 'defeito';
  /* Codex #1094 (P1): a planta mudada pelo painel que não dá pra ler volta à do código — as áreas de defeito que o admin
     marcou somem dela, e o contado nelas entraria no GERAL calado. Sem saber o que é defeito, a lista, o lançamento e o
     "resolver" ficam parados, com o motivo (ctx.erroDaPlanta só nos testes) */
  const erroDaPlanta = () => {
    try { return (typeof ctx.erroDaPlanta === 'function' ? ctx.erroDaPlanta() : require('../galpao-planta').ajustesInfo().erro) || null; }
    catch (e) { return String((e && e.message) || e); }
  };
  const ehAdminExplicito = (sess) => {
    if (typeof ctx.ehAdmin !== 'function' || typeof ctx.lerAdmins !== 'function') return false;
    if (ctx.lerAdmins().length === 0) return false;
    return !!ctx.ehAdmin(String(sess.nome || sess || ''));
  };

  /* ── o registro das aprovações (por empresa) ── */
  const ARQ = () => path.join(CACHE_DIR, 'galpao-aprovacoes.json');
  function lerAprov() {
    try {
      if (!arquivoExiste(ARQ())) return { aprovacoes: {} };
      const d = JSON.parse(fs.readFileSync(ARQ(), 'utf8'));
      return d && d.aprovacoes && typeof d.aprovacoes === 'object' && !Array.isArray(d.aprovacoes) ? d : null;
    } catch (e) { return null; }   /* ilegível NÃO é vazio: sem o registro, o que já foi lançado voltaria a pendente */
  }
  function gravarAprov(d) {
    try {
      fs.mkdirSync(path.dirname(ARQ()), { recursive: true });
      const tmp = ARQ() + '.tmp-' + process.pid;
      fs.writeFileSync(tmp, JSON.stringify(d));
      fs.renameSync(tmp, ARQ());
      return true;
    } catch (e) { return false; }
  }
  function anotar(chave, reg) {
    const d = lerAprov(); if (!d) return false;
    const h = d.aprovacoes[chave] || (d.aprovacoes[chave] = []);
    const i = h.findIndex((x) => x.id === reg.id);
    if (i >= 0) h[i] = reg; else h.push(reg);
    if (h.length > HIST_MAX) h.splice(0, h.length - HIST_MAX);
    return gravarAprov(d);
  }

  /* o estado de um produto diante da última aprovação dele. Aprovado = o número aprovado é o contado de agora e a base
     não abriu diferença nova: com a referência, ela é o próprio número aprovado (a aprovação acerta a referência) — ou
     ainda a MESMA que a aprovação usou, se acertar falhou; mover não muda isso (não é contagem). Sem referência, a regra
     de antes: a mesma contagem (hora e número). */
  function estado(p, hist, ref) {
    const u = hist && hist.length ? hist[hist.length - 1] : null;
    if (!u) return 'pendente';
    if (u.em_andamento && !u.resolvido_em) return agora() - Date.parse(u.quando) < EM_ANDAMENTO_MS ? 'lancando' : 'conferir';
    if (u.ambiguo && !u.resolvido_em) return 'conferir';
    if (!u.ok || u.contado !== p.total) return 'pendente';
    if ((p.refs || []).some((r) => r && r.refeito)) return 'pendente';   /* (30/12, Codex #2591) aprovado no cadastro que foi excluído: no refeito, o saldo é outro (lib/galpao-estoque › religar) */
    if (u.deposito && deposito() && String(u.deposito) !== String(deposito())) return 'pendente';   /* (12/12) aprovado em OUTRO depósito do Bling: neste, não */
    if (ref && ref.ok) return ref.bling === p.total || (u.base === 'contagem' && u.bling_contagem === ref.bling && ref.em <= u.quando) ? 'aprovado' : 'pendente';
    return u.contagem_em === p.ultimo_em ? 'aprovado' : 'pendente';
  }

  /* PRAZO nas consultas ao Bling (Codex #1021): o blingGet não tem prazo próprio, e um Bling que aceita a conexão e
     nunca responde deixava a aprovação presa — com o produto TRAVADO e o lote ocupado. Passado o prazo, a consulta é
     CANCELADA e o item falha pelos caminhos de sempre (solta a trava, libera o lote). */
  const PRAZO_MS = Number(ctx.blingPrazoMs) || 30000;
  async function comPrazo(fazer, oQue) {
    const ctl = new AbortController();
    let relogio;
    const prazo = new Promise((_, nao) => { relogio = setTimeout(() => { ctl.abort(); nao(new Error('o Bling não respondeu ' + oQue + ' em ' + Math.round(PRAZO_MS / 1000) + ' s')); }, PRAZO_MS); });
    try { return await Promise.race([fazer(ctl.signal), prazo]); } finally { clearTimeout(relogio); }
  }

  /* o id de cada produto no Bling (a contagem guarda o que a tela mandou; sem ele, busca pelo código exato) */
  /* (19/12, A008) `_porque`: quando a busca não achou e NÃO foi um "não existe" limpo (a consulta falhou, a busca ficou
     incompleta, o EAN está em dois produtos…), o motivo dela — é o que a tela diz, em vez de "produto não achado" */
  const _ids = new Map(), _porque = new Map();
  async function idDe(p) {
    if (p.id && /^\d+$/.test(String(p.id))) return String(p.id);
    if (_ids.has(p.chave)) return _ids.get(p.chave);
    const a = await comPrazo((sinal) => lib().acharProduto(p.sku, sinal), 'ao procurar o produto');
    const id = a && a.produto && a.produto.id ? String(a.produto.id) : null;
    if (id) _ids.set(p.chave, id);
    if (!id && a && (a.falhou || a.incompleta || a.ean_repetido || a.divergente) && a.erro) _porque.set(p.chave, String(a.erro).slice(0, 300)); else _porque.delete(p.chave);
    return id;
  }

  async function montarLista() {
    const r = estoque().resumo(doGeral);
    if (!r.ok) return r;
    const ap = lerAprov();
    if (!ap) return { ok: false, erro: 'não consegui ler o registro das aprovações — nada a mostrar sem ele (o que já foi lançado voltaria a pendente)' };
    const dep = deposito();
    const produtos = [], aprovados = [], caixas = [];
    for (const p of r.produtos) {
      /* 22/12 — 📦 a CAIXA 2 em diante do produto em mais de um volume (`GH1T-parte2`, lib/galpao-volume) NÃO vai pro Bling: o estoque
         é do SKU, em unidades (a caixa 1). Sai da lista de aprovar e vai pra carta dela, com o contado da caixa 1 ao lado (o dono:
         "o sistema avisa se as caixas 2 não baterem") */
      const cx = GVOL.parte(CACHE_DIR, p.sku || p.chave);
      if (cx) {
        const b = r.produtos.find((x) => x.chave === cx.base);
        caixas.push({ chave: p.chave, sku: p.sku, nome: p.nome, total: p.total, locais: p.locais, base: cx.base, parte: cx.parte, volumes: cx.volumes, total_base: b ? b.total : 0, bate: (b ? b.total : 0) === p.total });
        continue;
      }
      const hist = ap.aprovacoes[p.chave] || [];
      const ref = referenciaDe(p, dep);
      const st = estado(p, hist, ref);
      const ult = hist[hist.length - 1] || null;
      if (st === 'aprovado') { aprovados.push({ chave: p.chave, sku: p.sku, nome: p.nome, img: p.img, total: p.total, ultima: ult }); continue; }
      produtos.push({ chave: p.chave, sku: p.sku, nome: p.nome, img: p.img, ean: p.ean, total: p.total, locais: p.locais, ultimo_em: p.ultimo_em, zerado: p.zerado || null, estado: st, ultima: ult, id: null, bling: null,
        base: ref.ok ? 'contagem' : 'agora', bling_contagem: ref.ok ? ref.bling : null, ref_em: ref.ok ? ref.em : null, fila_contagem: ref.ok ? ref.fila : null, incerta: ref.ok ? null : ref.motivo });
    }
    /* o saldo de AGORA de quem está pendente, em lote, no depósito da empresa: é a base de quem não tem a da contagem, e
       pros outros só aparece ao lado ("agora") */
    let erroSaldo = null;
    if (dep && produtos.length) {
      let resolvidos = 0;
      for (const x of produtos) {
        if (x.estado !== 'pendente') continue;
        const orig = r.produtos.find((p) => p.chave === x.chave);
        const precisaBuscar = !(orig.id && /^\d+$/.test(String(orig.id))) && !_ids.has(x.chave);
        /* sem o id guardado, achar pelo código custa chamadas: no máximo 30 por vez (o resto aparece no próximo atualizar);
           e um Bling que não respondeu a um não é perguntado de novo nesta lista (30 s cada somariam minutos) */
        if (precisaBuscar) { if (resolvidos >= 30 || erroSaldo) continue; resolvidos++; }
        try { x.id = await idDe(orig); } catch (e) { x.id = null; erroSaldo = String(e.message || e); }
      }
      const s = await comPrazo((sinal) => lib().saldosNoDeposito(produtos.map((x) => x.id).filter(Boolean), dep, sinal), 'ao ler o saldo').catch((e) => ({ ok: false, erro: String(e.message || e) }));
      if (!s.ok) erroSaldo = s.erro;
      else for (const x of produtos) if (x.id && s.saldos[x.id] != null) x.bling = s.saldos[x.id];
    }
    for (const x of produtos) {
      x.fila = await ctx.filaDe(x.sku);
      const contagem = x.base === 'contagem', b = contagem ? x.bling_contagem : x.bling;
      x.delta = b == null ? null : x.total - b;
      x.alerta = x.delta != null && alerta(x.delta, b);
      x.bloqueio = x.estado === 'conferir' ? 'o último lançamento ficou sem confirmação do Bling — confira lá e diga se entrou'
        : x.estado === 'lancando' ? 'lançando agora'
          : !dep ? 'depósito desta empresa não configurado (' + ctx.envDeposito + ')'
            : b == null ? (x.id ? 'sem o saldo deste produto no depósito' : erroSaldo ? 'o Bling não respondeu agora — atualize daqui a pouco' : (_porque.get(x.chave) || 'produto não achado no Bling pelo código')) + ' — sem o número não há diferença pra aprovar'
              : temPedido(contagem ? x.fila_contagem : x.fila) ? 'pedidos' : null;
    }
    produtos.sort((a, b) => (Math.abs(b.delta || 0) - Math.abs(a.delta || 0)) || String(a.chave).localeCompare(String(b.chave)));
    aprovados.sort((a, b) => String((b.ultima && b.ultima.quando) || '').localeCompare(String((a.ultima && a.ultima.quando) || '')));
    /* 02/12 — o que está na área de defeito: só pra ver (não entra no GERAL; o lançamento no DEFEITO é o passo seguinte) */
    const rd = estoque().resumo(daAreaDeDefeito);
    const defeito = rd.ok ? rd.produtos.filter((p) => p.total > 0).map((p) => ({ chave: p.chave, sku: p.sku, nome: p.nome, img: p.img, ean: p.ean, total: p.total, locais: p.locais, ultimo_em: p.ultimo_em })) : null;
    /* (22/12) e o produto de 2+ volumes com a caixa 1 contada e NENHUMA caixa 2+ contada: também não bate */
    for (const p of r.produtos) {
      if (GVOL.parte(CACHE_DIR, p.sku || p.chave) || !(p.total > 0)) continue;
      const n = VOL.volumesDe(CACHE_DIR, p.sku || p.chave);
      for (let k = 2; n && k <= n; k++) if (!caixas.some((c) => c.base === p.chave && c.parte === k)) caixas.push({ chave: p.chave + '-PARTE' + k, sku: (p.sku || p.chave) + '-parte' + k, nome: p.nome, total: 0, locais: [], base: p.chave, parte: k, volumes: n, total_base: p.total, bate: false });
    }
    caixas.sort((a, b) => (a.bate === b.bate ? String(a.chave).localeCompare(String(b.chave)) : a.bate ? 1 : -1));
    return { ok: true, deposito: dep || null, env_deposito: ctx.envDeposito, erro_saldo: erroSaldo, produtos, aprovados: aprovados.slice(0, 100), defeito, erro_defeito: rd.ok ? null : rd.erro, caixas };
  }

  let _aplicando = false;
  async function aplicar(itens, sess) {
    const dep = deposito();
    if (!dep) return { ok: false, erro: 'depósito desta empresa não configurado (' + ctx.envDeposito + ') — nada foi lançado' };
    const quem = String(sess.nome || sess || '').slice(0, 60);
    const saida = [];
    let seguidas = 0;
    const vistos = new Set();
    for (const it of itens.slice(0, MAX_LOTE)) {
      const chave = String((it && it.chave) || '').toUpperCase();
      if (!chave || vistos.has(chave)) continue;
      vistos.add(chave);
      const fim = (o) => { saida.push(Object.assign({ chave }, o)); };
      { const cx = GVOL.parte(CACHE_DIR, chave);   /* (22/12) a caixa 2+ nunca é lançada no Bling — nem pedida à mão */
        if (cx) { fim({ ok: false, erro: 'é a caixa ' + cx.parte + ' do ' + cx.base + ' — o estoque do Bling é o do ' + cx.base + ' (a caixa 1); nada foi lançado' }); continue; } }
      /* o produto fica TRAVADO do 1º ler ao lançamento (Codex #1021): o estoquista não muda a contagem dele no meio — o
         número que vai pro Bling é o que foi lido e conferido aqui, não um que mudou durante as consultas */
      if (!estoque().travar(chave)) { fim({ ok: false, erro: 'este produto já está sendo lançado agora' }); continue; }
      try {
        const r = estoque().resumo(doGeral);
        if (!r.ok) { fim({ ok: false, erro: r.erro }); break; }
        const p = r.produtos.find((x) => x.chave === chave);
        if (!p) { fim({ ok: false, erro: 'não está mais na contagem' }); continue; }
        if (Number(it.contado) !== p.total) { fim({ ok: false, erro: 'a contagem mudou (você viu ' + it.contado + ', agora é ' + p.total + ') — atualize e confira' }); continue; }
        const ap = lerAprov();
        if (!ap) { fim({ ok: false, erro: 'não consegui ler o registro das aprovações — nada foi lançado' }); break; }
        const ref = referenciaDe(p, dep);
        const st = estado(p, ap.aprovacoes[chave], ref);
        if (st === 'aprovado') { fim({ ok: true, ja: true }); continue; }
        if (st !== 'pendente') { fim({ ok: false, erro: 'o último lançamento deste produto está sem confirmação — confira no Bling e resolva antes' }); continue; }
        /* a base que o admin VIU tem que ser a de agora: a referência pode ter chegado, ou deixado de valer, depois */
        const base = ref.ok ? 'contagem' : 'agora';
        if ((it.base === 'contagem' ? 'contagem' : 'agora') !== base) {
          fim({ ok: false, erro: base === 'contagem' ? 'chegou o saldo do Bling da hora da contagem — a diferença mudou de base; atualize e confira'
            : 'a diferença deste produto não é mais contra o Bling da hora da contagem (' + ref.motivo + ') — atualize e confira' });
          continue;
        }
        if (!ref.ok && it.um_a_um !== true) { fim({ ok: false, erro: 'sem o saldo do Bling da hora da contagem (' + ref.motivo + ') — aprove este sozinho, conferindo' }); continue; }
        const fila = ref.ok ? ref.fila : await ctx.filaDe(p.sku);
        if (temPedido(fila) && it.forcar !== true) {
          if (!naFila(fila) && fila.atendido_incompleto) { fim({ ok: false, erro: 'não deu pra ler ' + fila.atendido_incompleto + (ref.ok ? ' na hora da contagem' : '') + ' — pode ter venda deste produto lá; marque que conferiu pra aprovar' }); continue; }
          fim({ ok: false, erro: 'tinha pedido em aberto deste produto' + (ref.ok ? ' na hora da contagem' : '') + ' (' + naFila(fila) + ' un.) — a diferença pode ser a venda; marque que conferiu pra aprovar' });
          continue;
        }
        /* (19/12, A008) `idCalculo`: o cadastro do Bling de onde veio o saldo desta diferença — a gravação só vale NELE (a peça que
           escreve confere). Pela foto: o id que ela guardou, ou o que a contagem guardou (a foto leu por ele); pelo Bling de agora:
           o id lido aqui. Só a foto de antes desta versão, de uma contagem sem id, não tem como dizer — aí vale o achado pelo
           código, pelas regras de acharProduto */
        let baseBling, idCalculo = null;
        if (ref.ok) {
          if (Number(it.bling) !== ref.bling) { fim({ ok: false, erro: 'o saldo da hora da contagem mudou (você viu ' + it.bling + ', agora é ' + ref.bling + ') — atualize e confira' }); continue; }
          baseBling = ref.bling;
          idCalculo = ref.id || (p.id && /^\d+$/.test(String(p.id)) ? String(p.id) : null);
        } else {
          let id = null;
          let erroId = null;
          try { id = await idDe(p); } catch (e) { id = null; erroId = String(e.message || e); }
          if (!id) {
            fim({ ok: false, erro: erroId || _porque.get(p.chave) || ('produto não achado no Bling pelo código ' + p.sku) });
            if (erroId) { seguidas++; if (seguidas >= 3) { saida.push({ parou: true, erro: 'parei: 3 falhas seguidas falando com o Bling' }); break; } }
            continue;
          }
          const s = await comPrazo((sinal) => lib().saldosNoDeposito([id], dep, sinal), 'ao ler o saldo').catch((e) => ({ ok: false, erro: String(e.message || e) }));
          const agoraBling = s.ok ? s.saldos[id] : undefined;
          if (agoraBling == null) {
            fim({ ok: false, erro: s.ok ? 'sem o saldo deste produto no depósito' : s.erro });
            seguidas++; if (seguidas >= 3) { saida.push({ parou: true, erro: 'parei: 3 falhas seguidas falando com o Bling' }); break; }
            continue;
          }
          if (Number(it.bling) !== agoraBling) { fim({ ok: false, erro: 'o saldo do Bling mudou (você viu ' + it.bling + ', agora é ' + agoraBling + ') — atualize e confira' }); continue; }
          baseBling = agoraBling;
          idCalculo = id;
        }
        const delta = p.total - baseBling;
        if (alerta(delta, baseBling) && it.um_a_um !== true) { fim({ ok: false, erro: 'diferença grande (' + (delta > 0 ? '+' : '') + delta + ') — aprove este sozinho, conferindo' }); continue; }
        const reg = { id: agora().toString(36) + Math.random().toString(36).slice(2, 6), contagem_em: p.ultimo_em, contado: p.total, base,
          bling_contagem: ref.ok ? ref.bling : undefined, ref_em: ref.ok ? ref.em : undefined, bling_antes: ref.ok ? undefined : baseBling, delta,
          operacao: delta > 0 ? 'E' : delta < 0 ? 'S' : null, quem, quando: new Date(agora()).toISOString(), forcado: it.forcar === true || undefined, deposito: dep };
        /* aprovado: a referência de toda contagem dele vira o número aprovado (a diferença volta a 0 até contar de novo).
           Se não gravar, o estado ainda reconhece a aprovação (a mesma referência que ela usou) — só avisa */
        const acertar = () => (estoque().fixarReferencias(chave, p.total, agora(), doGeral, dep).ok ? undefined : 'aprovado, mas não consegui acertar a referência da contagem');
        if (delta === 0) {
          if (!anotar(chave, Object.assign(reg, { ok: true }))) { fim({ ok: false, erro: 'não consegui gravar o registro' }); break; }
          fim({ ok: true, delta: 0, operacao: null, aviso: acertar() });
          continue;
        }
        /* o registro vai ANTES da escrita: se o processo cair no meio, o item volta como "confira no Bling", não pendente */
        if (!anotar(chave, Object.assign({}, reg, { em_andamento: true }))) { fim({ ok: false, erro: 'não consegui gravar o registro — nada foi lançado' }); break; }
        const locais = p.locais.map((l) => l.endereco + ':' + l.qtd).join(' ');
        const obs = 'Contagem do galpão: contado ' + p.total + ' (' + locais + '), Bling tinha ' + baseBling + (ref.ok ? ' na contagem' : '') + ' — aprovado por ' + quem;
        let w;
        try { w = await (delta > 0 ? lib().entrada : lib().saida)({ sku: p.sku, quantidade: Math.abs(delta), observacao: obs, depositoId: dep, produtoId: idCalculo || undefined }); }
        catch (e) { w = { ok: false, ambiguo: true, erro: 'a escrita no Bling lançou erro (' + String(e.message || e).slice(0, 120) + ') — NÃO SEI se entrou' }; }
        const fechado = Object.assign({}, reg, { ok: !!(w && w.ok), ambiguo: !!(w && w.ambiguo) || undefined, erro: (w && !w.ok && w.erro) || undefined, link: (w && w.link) || undefined });
        if (!anotar(chave, fechado)) {
          fim({ ok: !!(w && w.ok), erro: 'lançado no Bling (' + (w && w.ok ? 'ok' : 'falhou') + '), mas não consegui gravar o registro — NÃO aprove de novo sem conferir' });
          break;
        }
        fim({ ok: fechado.ok, ambiguo: fechado.ambiguo, delta, operacao: reg.operacao, erro: fechado.erro, link: fechado.link, aviso: fechado.ok ? acertar() : undefined });
        if (fechado.ok) seguidas = 0;
        else if (fechado.ambiguo || /consultar|HTTP 401|HTTP 403|HTTP 429|token|rede/i.test(String(fechado.erro || ''))) {
          seguidas++;
          if (seguidas >= 3) { saida.push({ parou: true, erro: 'parei: 3 falhas seguidas falando com o Bling — parece problema geral' }); break; }
        } else seguidas = 0;
      } finally { estoque().soltar(chave); }
      await dormir(400);
    }
    return { ok: true, itens: saida };
  }

  return async function rotasGalpaoAprovar(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (typeof p !== 'string' || (p !== prefixo + '/galpao-aprovar' && p.indexOf(prefixo + '/galpao-aprovar-') !== 0)) return false;
    const sess = validarSessao(req.headers && req.headers['cookie']);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    if (!ehAdminExplicito(sess)) { json(res, 403, { ok: false, erro: 'só o responsável (admin) aprova a contagem no Bling' }); return true; }

    if (method === 'GET' && p === prefixo + '/galpao-aprovar') {
      let tela;
      try { tela = require('./painel/galpao-aprovar').renderizar(marca); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela de aprovação: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }
    { const ep = erroDaPlanta();
      if (ep) { json(res, 409, { ok: false, erro: 'a planta do galpão não pôde ser lida (' + ep + ') — sem saber o que é área de defeito, a aprovação fica parada; chame o suporte' }); return true; } }
    if (method === 'GET' && p === prefixo + '/galpao-aprovar-lista') {
      const r = await montarLista();
      json(res, r.ok ? 200 : 500, r);
      return true;
    }
    if (method === 'POST' && (p === prefixo + '/galpao-aprovar-aplicar' || p === prefixo + '/galpao-aprovar-resolver')) {
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      body = body || {};
      if (p === prefixo + '/galpao-aprovar-resolver') {
        const chave = String(body.chave || '').toUpperCase();
        if (typeof body.entrou !== 'boolean') { json(res, 400, { ok: false, erro: 'diga se o lançamento entrou no Bling (entrou: true/false)' }); return true; }
        if (_aplicando) { json(res, 409, { ok: false, erro: 'há um lote sendo lançado agora — espere terminar' }); return true; }
        const ap = lerAprov();
        if (!ap) { json(res, 500, { ok: false, erro: 'não consegui ler o registro das aprovações' }); return true; }
        const h = ap.aprovacoes[chave] || [], u = h[h.length - 1];
        if (!u || !(u.ambiguo || u.em_andamento) || u.resolvido_em) { json(res, 400, { ok: false, erro: 'não há lançamento sem confirmação pra este produto' }); return true; }
        /* o produto fica travado enquanto resolve: a referência da contagem é acertada junto */
        if (!estoque().travar(chave)) { json(res, 409, { ok: false, erro: 'este produto está sendo lançado agora — espere terminar' }); return true; }
        try {
          /* entrou = vale como aprovado (o número que estava contado); não entrou = volta a pendente */
          const novo = Object.assign({}, u, { em_andamento: undefined, ok: body.entrou === true, resolvido_em: new Date(agora()).toISOString(), resolvido_por: String(sess.nome || sess || '').slice(0, 60), entrou: body.entrou });
          if (!anotar(chave, novo)) { json(res, 500, { ok: false, erro: 'não consegui gravar' }); return true; }
          /* ENTROU: a contagem que não mudou desde o lançamento fica com a referência no número aprovado; a que mudou depois,
             as fotos de ANTES do lançamento ganham a diferença que entrou (as de depois já leram o Bling com ela) */
          let aviso;
          if (body.entrou === true && Number.isFinite(Number(u.delta))) {
            const r = estoque().resumo(doGeral), p = r.ok ? r.produtos.find((x) => x.chave === chave) : null;
            const acerto = !p ? { ok: true } : (p.total === u.contado && p.ultimo_em === u.contagem_em) ? estoque().fixarReferencias(chave, u.contado, agora(), doGeral, u.deposito)
              : estoque().deslocarReferencias(chave, u.delta, u.quando, doGeral);
            if (!r.ok || !acerto.ok) aviso = 'resolvido, mas não consegui acertar a referência da contagem';
          }
          json(res, 200, Object.assign({ ok: true }, aviso ? { aviso } : {}));
          return true;
        } finally { estoque().soltar(chave); }
      }
      const itens = Array.isArray(body.itens) ? body.itens : null;
      if (!itens || !itens.length) { json(res, 400, { ok: false, erro: 'nenhum item escolhido' }); return true; }
      if (_aplicando) { json(res, 409, { ok: false, erro: 'já há um lote sendo lançado — espere terminar antes de clicar de novo' }); return true; }
      _aplicando = true;
      try { json(res, 200, await aplicar(itens, sess)); }
      finally { _aplicando = false; }
      return true;
    }
    json(res, 404, { ok: false, erro: 'rota de aprovação desconhecida' });
    return true;
  };
}

module.exports = { criar, alerta, referenciaDe };
