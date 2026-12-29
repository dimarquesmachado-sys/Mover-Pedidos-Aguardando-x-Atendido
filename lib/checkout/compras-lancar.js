'use strict';
/* ─────────────────────────────────────────────────────────────────────────
   COMPRAS — LANÇAR O PEDIDO DE COMPRA NO BLING A PARTIR DOS ITENS MARCADOS NO PLANO (26/11/2026).

   O dono monta o pedido do fornecedor marcando os itens no Plano de Compra. Até aqui ele baixava a planilha e depois
   digitava o Pedido de Compra no Bling, item a item, pra a mercadoria aparecer como "a caminho". Esta peça cria o
   Pedido de Compra no Bling com os mesmos itens: fornecedor escolhido numa lista, data prevista, quantidade de cada
   item e o preço = o CUSTO cadastrado do produto.

   O que foi LIDO do Bling (não suposto):
     · GET /contatos/tipos → os tipos de contato; nas duas empresas existe "Fornecedor" (sonda de 26/11);
     · GET /contatos?pagina=&limite=&idTipoContato=<id> → o filtro por tipo funciona (9 na Girassol, 5 na AMB);
     · GET /pedidos/compras/{id} → { data, dataPrevista, fornecedor:{id}, itens:[{ quantidade, valor, produto:{id,codigo} }] }.
   O que NÃO foi lido: o corpo do POST /pedidos/compras. Ele é montado como espelho do GET. Se o Bling recusar algum
   campo, a recusa volta INTEIRA pra tela (tipo e mensagens de validação do Bling) — nada é criado numa recusa.

   criar({ blingGet, blingWrite, cadastro, custos, arquivo?, agora?, hojeSP?, aoCriar?, prazoMs? }) → {
     fornecedores(forcar?) → Promise<{ ok:true, lista:[{ id, nome }], lido_em } | { ok:false, motivo }>
         Só os contatos do tipo "Fornecedor". Guardado 10 min (falha: 1 min). Vai pra tela do dono (admin).
     montar(pedido) → Promise<{ ok:true, corpo, resumo, marca } | { ok:false, erros:[texto] }>
         pedido = { fornecedor, data_prevista, itens:[{ sku, quantidade }] }. NÃO fala com o Bling além da lista de
         fornecedores (guardada). Tudo ou nada: um item sem cadastro, quantidade torta ou fornecedor desconhecido
         recusa o pedido inteiro — pedido pela metade seria pior que nenhum.
         Item sem custo cadastrado vai com valor 0 e sai listado em resumo.sem_custo (a tela avisa antes de criar).
     lancar(pedido, chave) → Promise<resultado>
         { ok:true, id, numero }                      criado
         { ok:false, erros }                          não passou na conferência (nada foi enviado)
         { ok:false, mudou:true, erros, resumo, marca } o que seria criado não é o que foi conferido (nada foi enviado)
         { ok:false, recusado:true, status, bling }   o Bling recusou (nada foi criado)
         { ok:false, ambiguo:true, motivo }           NÃO SEI se criou (rede caiu / sem resposta): conferir no Bling
         { ok:false, repetido:true, anterior }        esta mesma chave já foi enviada — o resultado de antes
         { ok:false, em_andamento:true }              esta mesma chave (ou um pedido IGUAL) está sendo enviada agora
         { ok:false, igual_recente:true, estado, numero, ha_minutos }
                                                      um pedido IGUAL (mesmo fornecedor, mesmos itens e quantidades) foi
                                                      enviado há pouco por OUTRA chave — nada foi enviado agora
   }
   26/12/2026 — as fichas A117, A118 e A127 da auditoria do Codex:
   · A117: o item só entra com o produto CONFERIDO PELO CÓDIGO (`cod` no cadastro guardado — lib/checkout/plano-compra-saldos).
   · A118: a memória do que já foi enviado fica no disco (`arquivo`), gravada ANTES de o pedido sair: o reinício do serviço não abre
     a porta pra um pedido igual. Envio que o reinício pegou no meio volta como "não sei". Sem conseguir ler ou gravar esse
     registro, nada é enviado.
   · A127: a conferência devolve uma `marca` (fornecedor, data prevista, cada produto com a quantidade e o PREÇO); o envio tem de
     trazer a mesma. O custo mudou entre os dois cliques: volta a conta nova, e nada é enviado até o dono conferir.
   Codex #990 (3 rodadas no mesmo ponto): a chave só protege a tela que a gerou. Outra aba, outro computador ou uma página
   recarregada têm outra chave — e o mesmo pedido saía em dobro. A trava que vale pra TODOS mora aqui, no servidor: pedido
   IGUAL a um enviado nas últimas 6 h (criado, "não sei" ou ainda indo) é recusado, dizendo o que houve com o anterior.
   Só passa com `repetir: true` — a confirmação explícita de quem olhou o Bling e quer mesmo outro igual (e nunca enquanto
   o anterior ainda está sendo enviado). Recusa clara do Bling não conta: nada foi criado.
   ⚠️ Criar pedido NÃO é idempotente: uma tentativa só, sem repetir em erro de rede (blingWrite com semRetryDeRede).
   A `chave` vem da tela (uma por pedido aberto): clique duplo ou reenvio da mesma chave não cria dois pedidos. Depois
   de um "não sei", a mesma chave continua respondendo "não sei" — quem decide tentar de novo é o dono, depois de
   olhar o Bling.
   ───────────────────────────────────────────────────────────────────────── */

const FORN_OK_MS = 10 * 60 * 1000, FORN_FALHA_MS = 60 * 1000;
const POR_PAGINA = 100, MAX_PAGINAS = 5;
const MAX_ITENS = 300, MAX_QTD = 1000000;
const PRAZO_MS = 45000;
const CHAVES_MS = 6 * 3600 * 1000, MAX_CHAVES = 200;
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const CONFIRA = ' — NÃO SEI se o pedido foi criado. Confira em Pedidos de Compra no Bling antes de tentar de novo.';

const { mesmoCodigo } = require('./plano-compra-saldos');
const { custoDoProduto } = require('./plano-compra-mesmo-produto');
function semAcento(t) { return String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function diaValido(t) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t == null ? '' : t).trim());
  if (!m) return null;
  const d = m[1] + '-' + m[2] + '-' + m[3];
  return (Number(m[1]) >= 2000 && new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).toISOString().slice(0, 10) === d) ? d : null;
}
function idValido(v) { return (typeof v === 'string' || typeof v === 'number') && /^\d{1,20}$/.test(String(v)) && Number(v) > 0; }
function centavos(v) { return Math.round(Number(v) * 100) / 100; }
/* o que o Bling disse numa recusa: o tipo, a descrição e as mensagens de validação — texto do Bling sobre o PEDIDO
   (campo tal inválido), aparado; nunca o corpo cru */
function recusaDoBling(data) {
  const e = data && data.error;
  if (!e || typeof e !== 'object') return null;
  const txt = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : null);
  const campos = Array.isArray(e.fields) ? e.fields.slice(0, 12).map((f) => (f && typeof f === 'object')
    ? { campo: txt(f.element, 80) || txt(f.namespace, 80), msg: txt(f.msg, 200) } : null).filter((f) => f && (f.campo || f.msg)) : [];
  return { tipo: txt(e.type, 60), mensagem: txt(e.message, 200), descricao: txt(e.description, 300), campos };
}

function criar(deps) {
  const d = deps || {};
  for (const n of ['blingGet', 'blingWrite', 'cadastro', 'custos']) {
    if (typeof d[n] !== 'function') throw new Error('lib/checkout/compras-lancar: falta ' + n);
  }
  const agora = typeof d.agora === 'function' ? d.agora : Date.now;
  const hojeSP = typeof d.hojeSP === 'function' ? d.hojeSP : () => new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const prazoMs = Number(d.prazoMs) > 0 ? Number(d.prazoMs) : PRAZO_MS;

  /* ── os fornecedores ── */
  let _forn = null, _fornEmVoo = null;
  async function lerFornecedores() {
    const ctl = new AbortController();
    const ESTOUROU = {};
    let timer = null;
    const prazo = new Promise((ok) => { timer = setTimeout(() => { ctl.abort(); ok(ESTOUROU); }, prazoMs); });
    const pedir = async (caminho) => {
      let r;
      try { r = await Promise.race([Promise.resolve().then(() => d.blingGet(caminho, 3, ctl.signal)), prazo]); } catch (e) { r = null; }
      if (r === ESTOUROU) throw ESTOUROU;
      return (r && typeof r === 'object' && r.ok && r.data && Array.isArray(r.data.data)) ? r.data.data : null;
    };
    try {
      const tipos = await pedir('/contatos/tipos');
      if (!tipos) return { ok: false, motivo: 'não consegui ler os tipos de contato do Bling — tente de novo' };
      const tipo = tipos.filter((t) => t && idValido(t.id) && semAcento(t.descricao).includes('fornecedor'))[0];
      if (!tipo) return { ok: false, motivo: 'o Bling desta empresa não tem o tipo de contato "Fornecedor"' };
      const porId = new Map();
      let completo = false;
      for (let pg = 1; pg <= MAX_PAGINAS; pg++) {
        const lista = await pedir('/contatos?pagina=' + pg + '&limite=' + POR_PAGINA + '&idTipoContato=' + encodeURIComponent(String(tipo.id)));
        if (!lista) return { ok: false, motivo: 'não consegui ler os fornecedores do Bling — tente de novo' };
        for (const c of lista) {
          if (!c || !idValido(c.id)) continue;
          const nome = String(c.nome == null ? '' : c.nome).replace(/\s+/g, ' ').trim().slice(0, 120);
          if (nome) porId.set(String(c.id), nome);
        }
        if (lista.length < POR_PAGINA) { completo = true; break; }
      }
      const lista = [...porId].map(([id, nome]) => ({ id, nome })).sort((a, b) => semAcento(a.nome).localeCompare(semAcento(b.nome)) || a.id.localeCompare(b.id));
      if (!lista.length) return { ok: false, motivo: 'nenhum contato do tipo "Fornecedor" no Bling desta empresa — cadastre o fornecedor lá' };
      return { ok: true, lista, incompleto: !completo };
    } catch (e) {
      if (e !== ESTOUROU) throw e;
      return { ok: false, motivo: 'o Bling não respondeu em ' + Math.round(prazoMs / 1000) + ' s — tente de novo' };
    } finally { clearTimeout(timer); }
  }
  function fornecedores(forcar) {
    const t = agora();
    if (!forcar && _forn && (t - _forn.ts) < (_forn.val.ok ? FORN_OK_MS : FORN_FALHA_MS)) return Promise.resolve(_forn.val);
    if (_fornEmVoo) return _fornEmVoo;
    _fornEmVoo = lerFornecedores()
      .then((v) => v, () => ({ ok: false, motivo: 'erro ao ler os fornecedores' }))
      .then((v) => { const val = Object.assign({}, v, { lido_em: new Date(agora()).toISOString() }); _forn = { ts: agora(), val }; _fornEmVoo = null; return val; });
    return _fornEmVoo;
  }

  /* ── a conferência e o corpo ── */
  async function montar(pedido) {
    const p = (pedido && typeof pedido === 'object') ? pedido : {};
    const erros = [];
    const hoje = hojeSP();
    /* fornecedor: tem de ser um da lista lida do Bling (id digitado à mão não vale) */
    let fornecedor = null;
    if (!idValido(p.fornecedor)) erros.push('escolha o fornecedor');
    else {
      const f = await fornecedores(false);
      if (!f.ok) erros.push('não consegui conferir o fornecedor: ' + f.motivo);
      else {
        fornecedor = f.lista.filter((x) => x.id === String(p.fornecedor))[0] || null;
        if (!fornecedor) erros.push('o fornecedor escolhido não está entre os fornecedores do Bling desta empresa');
      }
    }
    /* data prevista: opcional; se veio, é um dia que existe e não é passado */
    let dataPrevista = null;
    if (p.data_prevista != null && String(p.data_prevista).trim() !== '') {
      dataPrevista = diaValido(p.data_prevista);
      if (!dataPrevista) erros.push('a data prevista não é uma data válida');
      else if (dataPrevista < hoje) erros.push('a data prevista já passou');
    }
    /* itens */
    const entrada = Array.isArray(p.itens) ? p.itens : [];
    if (!entrada.length) erros.push('nenhum item no pedido');
    if (entrada.length > MAX_ITENS) erros.push('o pedido tem ' + entrada.length + ' itens — o máximo é ' + MAX_ITENS + ' por pedido');
    const cad = d.cadastro() || {}, cus = d.custos() || {};
    const vistos = new Set(), doProduto = new Map(), itens = [], semCusto = [];
    let unidades = 0, total = 0;
    for (const it of entrada.slice(0, MAX_ITENS)) {
      const sku = (it && it.sku != null) ? String(it.sku) : '';
      const rot = sku ? ('"' + sku.slice(0, 60) + '"') : '(item sem SKU)';
      if (!sku) { erros.push('há um item sem SKU'); continue; }
      if (vistos.has(sku)) { erros.push('o SKU ' + rot + ' aparece mais de uma vez'); continue; }
      vistos.add(sku);
      const q = (it.quantidade === '' || it.quantidade == null) ? NaN : Number(it.quantidade);
      if (!(Number.isInteger(q) && q > 0 && q <= MAX_QTD)) { erros.push('a quantidade do SKU ' + rot + ' tem de ser um número inteiro maior que zero'); continue; }
      const c = Object.prototype.hasOwnProperty.call(cad, sku) ? cad[sku] : null;
      if (c && c.id == null && c.motivo) { erros.push('o SKU ' + rot + ': ' + String(c.motivo).slice(0, 120) + ' — acerte lá e recalcule o plano'); continue; }
      if (!c || !idValido(c.id) || !mesmoCodigo(c.cod, sku)) { erros.push('o SKU ' + rot + ' não tem o cadastro do Bling guardado — recalcule o plano e tente de novo'); continue; }
      /* 28/12 (Codex A124): SKU renomeado — dois códigos do mesmo produto do Bling fariam duas linhas dele no pedido */
      if (doProduto.has(String(c.id))) { erros.push('os SKUs "' + doProduto.get(String(c.id)).slice(0, 60) + '" e ' + rot + ' são o mesmo produto no Bling — deixe só um deles no pedido'); continue; }
      doProduto.set(String(c.id), sku);
      const cu = custoDoProduto(sku, cad, cus);   /* o custo que o plano mostrou: se só o código antigo do produto tem, é o dele (Codex #2434) */
      const custo = cu != null && cu > 0 ? centavos(cu) : null;
      if (custo == null) semCusto.push(sku);
      const nome = String(c.nome == null ? '' : c.nome).replace(/\s+/g, ' ').trim().slice(0, 120);
      itens.push({ produto: { id: Number(c.id) }, descricao: nome || sku, quantidade: q, valor: custo == null ? 0 : custo });
      unidades += q; total += q * (custo == null ? 0 : custo);
    }
    if (erros.length) return { ok: false, erros };
    const corpo = { data: hoje, fornecedor: { id: Number(fornecedor.id) }, itens };
    if (dataPrevista) corpo.dataPrevista = dataPrevista;
    const marca = crypto.createHash('sha256').update(JSON.stringify([corpo.fornecedor.id, dataPrevista, itens.map((i) => [i.produto.id, i.quantidade, i.valor])])).digest('hex').slice(0, 24);
    return { ok: true, corpo, marca, resumo: { fornecedor: fornecedor.nome, data_prevista: dataPrevista, itens: itens.length, unidades, total: centavos(total), sem_custo: semCusto } };
  }

  /* ── o envio ── */
  /* a "cara" do pedido: fornecedor + cada produto com a quantidade, em ordem — a data prevista e o preço não entram
     (o mesmo pedido com outra data ainda é o mesmo pedido) */
  function caraDoPedido(corpo) {
    return String(corpo.fornecedor.id) + '|' + corpo.itens.map((i) => i.produto.id + 'x' + i.quantidade).sort().join(',');
  }
  const _recentes = new Map();   /* cara → { ts, chave, estado:'indo'|'criado'|'nao_sei', numero } */
  function lembrarRecente(cara, v) {
    _recentes.delete(cara); _recentes.set(cara, v);
    const t = agora();
    for (const [k, x] of _recentes) { if (x.estado === 'indo') continue; if ((t - x.ts) >= CHAVES_MS || _recentes.size > MAX_CHAVES) _recentes.delete(k); }
  }
  const _chaves = new Map();   /* chave → { ts, estado:'indo'|'feito', resultado } */
  function lembrar(chave, v) {
    _chaves.delete(chave); _chaves.set(chave, v);   /* vai pro fim: o Map guarda a ordem de chegada */
    const t = agora();
    /* esquece as vencidas e, passando do teto, as mais antigas — nunca uma que está sendo enviada agora */
    for (const [k, x] of _chaves) {
      if (x.estado === 'indo') continue;
      if ((t - x.ts) >= CHAVES_MS || _chaves.size > MAX_CHAVES) _chaves.delete(k);
    }
  }
  /* ── o registro no disco (A118) ── a memória é o espelho vivo; o arquivo é o que sobra de um reinício */
  let _lido = !d.arquivo;
  function lerRegistro() {
    if (_lido) return null;
    let cru; try { cru = fs.readFileSync(d.arquivo, 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') { _lido = true; return null; } return 'não consegui ler o registro dos pedidos já enviados (' + String((e && e.code) || 'erro') + ') — nada foi enviado, tente de novo'; }
    let g = null; try { g = JSON.parse(cru); } catch (e) { g = null; }
    const objeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    if (!objeto(g) || !objeto(g.recentes) || !objeto(g.chaves)) {
      try { fs.renameSync(d.arquivo, d.arquivo + '.ilegivel-' + new Date(agora()).toISOString().replace(/[:.]/g, '-')); } catch (e) { return 'o registro dos pedidos já enviados está estragado e não consegui separar o arquivo — nada foi enviado'; }
      _lido = true;
      return 'o registro dos pedidos já enviados estava estragado — nada foi enviado. Confira em Pedidos de Compra no Bling se este pedido já está lá; se não estiver, clique em criar de novo';
    }
    /* o que estava "indo" quando o serviço caiu: não se sabe o desfecho */
    for (const [k, v] of Object.entries(g.recentes)) if (objeto(v) && Number.isFinite(v.ts)) _recentes.set(k, v.estado === 'indo' ? Object.assign({}, v, { estado: 'nao_sei' }) : v);
    for (const [k, v] of Object.entries(g.chaves)) if (objeto(v) && Number.isFinite(v.ts)) _chaves.set(k, v.estado === 'indo' || !objeto(v.resultado) ? { ts: v.ts, estado: 'feito', resultado: { ok: false, ambiguo: true, motivo: 'o serviço reiniciou no meio do envio' + CONFIRA } } : v);
    _lido = true; return null;
  }
  function gravarRegistro() {
    if (!d.arquivo) return true;
    try { require('../escrita-atomica').gravarAtomico(d.arquivo, JSON.stringify({ recentes: Object.fromEntries(_recentes), chaves: Object.fromEntries(_chaves) }), { sincronizar: true }); return true; }
    catch (e) { console.error('[compras-lancar] não gravei ' + path.basename(d.arquivo) + ': ' + String((e && (e.code || e.message)) || e).slice(0, 80)); return false; }
  }
  async function lancar(pedido, chave) {
    if (typeof chave !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(chave)) return { ok: false, erros: ['pedido sem a chave de envio — recarregue a tela e tente de novo'] };
    const semRegistro = lerRegistro(); if (semRegistro) return { ok: false, erros: [semRegistro] };
    const ja = _chaves.get(chave);
    if (ja && (agora() - ja.ts) < CHAVES_MS) {
      if (ja.estado === 'indo') return { ok: false, em_andamento: true };
      return { ok: false, repetido: true, anterior: ja.resultado };
    }
    lembrar(chave, { ts: agora(), estado: 'indo', resultado: null });
    let resultado, caraAtual = null, caraAntes = null;
    try {
      const m = await montar(pedido);
      if (!m.ok) { _chaves.delete(chave); return { ok: false, erros: m.erros }; }   /* nada foi enviado: a chave volta a valer */
      /* A127: o que vai ser criado é o que o dono conferiu — o mesmo preço, não só os mesmos itens */
      if (!(pedido && pedido.marca === m.marca)) {
        _chaves.delete(chave);
        return { ok: false, mudou: true, resumo: m.resumo, marca: m.marca, erros: ['o custo ou o cadastro de algum item mudou depois da conferência — clique em conferir de novo (se repetir, recarregue a tela)'] };
      }
      /* um pedido IGUAL enviado há pouco por outra chave (outra aba, outro computador, página recarregada) */
      const cara = caraDoPedido(m.corpo);
      const rec = _recentes.get(cara);
      if (rec && rec.chave !== chave && (agora() - rec.ts) < CHAVES_MS) {
        if (rec.estado === 'indo') { _chaves.delete(chave); return { ok: false, em_andamento: true }; }
        if (!(pedido && pedido.repetir === true)) {
          _chaves.delete(chave);
          return { ok: false, igual_recente: true, estado: rec.estado, numero: rec.numero == null ? null : rec.numero, ha_minutos: Math.max(0, Math.round((agora() - rec.ts) / 60000)) };
        }
      }
      caraAtual = cara;
      /* Codex #990 (P2): um "repetir" autorizado passa por cima do registro do pedido anterior. Se o Bling RECUSAR a
         repetição, o anterior continua valendo (criado ou "não sei") — guarda pra devolver */
      caraAntes = (rec && rec.chave !== chave && (agora() - rec.ts) < CHAVES_MS) ? rec : null;
      lembrarRecente(cara, { ts: agora(), chave, estado: 'indo', numero: null });
      /* A118: no disco ANTES de o pedido sair. Não gravou, não sai: um reinício esqueceria este envio */
      if (!gravarRegistro()) {
        _chaves.delete(chave); if (caraAntes) lembrarRecente(cara, caraAntes); else _recentes.delete(cara);
        return { ok: false, erros: ['não consegui guardar o registro do envio no disco do servidor — nada foi enviado, tente de novo'] };
      }
      const ctl = new AbortController();
      const ESTOUROU = {};
      let timer = null, r;
      const prazo = new Promise((ok) => { timer = setTimeout(() => { ctl.abort(); ok(ESTOUROU); }, prazoMs); });
      try { r = await Promise.race([Promise.resolve().then(() => d.blingWrite('POST', '/pedidos/compras', m.corpo, { semRetryDeRede: true, signal: ctl.signal })), prazo]); }
      catch (e) { r = { ambiguo: true }; }
      finally { clearTimeout(timer); }
      const status = (r && r !== ESTOUROU && Number.isFinite(Number(r.status))) ? Number(r.status) : null;
      const criado = r && r !== ESTOUROU && r.ok && r.data && r.data.data && idValido(r.data.data.id) ? r.data.data : null;
      if (criado) {
        resultado = { ok: true, id: String(criado.id), numero: (criado.numero != null && /^\d{1,12}$/.test(String(criado.numero))) ? Number(criado.numero) : null, resumo: m.resumo };
        try { if (typeof d.aoCriar === 'function') d.aoCriar(resultado); } catch (e) {}
      } else if (r === ESTOUROU || !r || r.ambiguo || status === 0 || status == null || (r.ok && !criado) || status >= 500) {
        /* sem resposta, rede caída, erro do servidor do Bling, ou um "ok" sem o id do pedido: NÃO SEI se criou */
        resultado = { ok: false, ambiguo: true, motivo: (r === ESTOUROU ? 'o Bling não respondeu em ' + Math.round(prazoMs / 1000) + ' s' : (status >= 500 ? 'o Bling respondeu erro ' + status : (r && r.ok ? 'o Bling respondeu sem o número do pedido' : 'a conexão com o Bling caiu'))) +
          ' — NÃO SEI se o pedido foi criado. Confira em Pedidos de Compra no Bling antes de tentar de novo.' };
      } else {
        /* 4xx: o Bling recusou — nada foi criado. 401/403/429 dizem o que é; o resto traz a validação do Bling */
        const motivo = status === 401 ? 'token do Bling recusado — tente de novo em instantes'
          : status === 403 ? 'o app desta empresa no Bling não tem a permissão de Pedidos de Compra'
          : status === 429 ? 'limite do Bling — tente de novo daqui a pouco'
          : 'o Bling recusou o pedido (' + status + ')';
        resultado = { ok: false, recusado: true, status, motivo, bling: recusaDoBling(r.data) };
      }
    } catch (e) {
      resultado = { ok: false, ambiguo: true, motivo: 'erro inesperado no envio — NÃO SEI se o pedido foi criado. Confira em Pedidos de Compra no Bling antes de tentar de novo.' };
    }
    /* recusa clara: nada foi criado, a mesma chave pode tentar de novo (o dono corrige e reenvia). Criado ou "não sei":
       a chave fica gasta. */
    if (resultado.recusado) _chaves.delete(chave);
    else lembrar(chave, { ts: agora(), estado: 'feito', resultado });
    /* e a "cara": criado ou "não sei" ficam lembrados pra qualquer chave; recusado sai (nada foi criado) */
    if (caraAtual) {
      if (resultado.recusado) { const r0 = _recentes.get(caraAtual); if (r0 && r0.chave === chave) { if (caraAntes) lembrarRecente(caraAtual, caraAntes); else _recentes.delete(caraAtual); } }
      else lembrarRecente(caraAtual, { ts: agora(), chave, estado: resultado.ok ? 'criado' : 'nao_sei', numero: resultado.ok ? resultado.numero : null });
    }
    gravarRegistro();   /* falhou aqui: no disco fica "indo", que o reinício lê como "não sei" — o lado seguro */
    return resultado;
  }

  return { fornecedores, montar, lancar };
}

module.exports = { criar, MAX_ITENS, MAX_QTD, PRAZO_MS, POR_PAGINA, MAX_PAGINAS };
