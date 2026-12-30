'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   📸 O ESTOQUE DO DIA — a leitura, o relógio e as rotas da foto (24/12/2026; a conta e a guarda: lib/estoque-foto). As três empresas e as
   que vierem: a peça nasce em lib/checkout/rotas-operacao e se registra aqui; o relógio é UM no processo (index.js › iniciarRelogio) e
   faz uma empresa DEPOIS da outra, nunca duas juntas.

   A HORA: 23h45 em São Paulo. O dono (24/12): "a foto tem q ser às 23:59h não? senão pode ter venda depois disso". Não é 23h59 porque a
   leitura leva uns minutos por empresa: começando às 23h59 ela acabaria no dia seguinte, com o que saiu depois da virada. `em` é a hora em
   que o saldo ACABOU de ser lido, e a tela a mostra.
   A trava das rotinas pesadas (lib/checkout/trava-pesada): a rodada de custo das 23h pode estar com ela. A foto espera até 23h50; daí em
   diante sai assim mesmo — perder o dia não tem volta, e as duas pedem a vez ao porteiro do Bling. Falhou (Bling fora, deploy no meio):
   tenta de novo a cada 2 min até a meia-noite; se o dia virou sem foto, a cada 10 min até as 6h, e a foto sai marcada `atrasada` (é o
   estoque daquela madrugada, dito na tela e na planilha).
   NADA PELA METADE: página da lista ou lote de saldo que o Bling não responde (depois de 2 tentativas) → não há foto, e o relógio tenta
   de novo. O produto que o Bling não devolve no lote fica "saldo não lido", contado.

   O PESO E A MEDIDA (25/12): os da planilha e do WMS; onde faltam, os do cadastro do Bling (lib/estoque-foto-cadastro). A foto do relógio usa só o que
   já está guardado (ler produto por produto às 23h45 empurraria a empresa seguinte pra depois da virada); a tirada no botão lê até MAX_BOTAO
   na hora, e de madrugada (1h às 5h) o relógio completa os da última foto, uma vez por noite.

   SÓ ADMIN (a sessão do admin da empresa ou a ADMIN_KEY no header); quem não é: a tela leva pro painel, os dados respondem 404.
     GET  <prefixo>/estoque-foto            a tela
     GET  <prefixo>/estoque-foto-lista      { ok, hora, rodando, ultima_falha, fotos: [resumo] }
     GET  <prefixo>/estoque-foto-dia?dia=AAAA-MM-DD&so=&q=&pular=N   { ok, resumo, total, itens (100 por vez) } | 404 | 500
     GET  <prefixo>/estoque-foto-planilha?dia=AAAA-MM-DD   o .xlsx
     POST <prefixo>/estoque-foto-tirar      tira a de HOJE agora, em segundo plano → 202 | 409 (galpão aberto, outra rotina pesada, já rodando)
   ───────────────────────────────────────────────────────────────────────────── */
const path = require('path');
const F = require('../estoque-foto'), CAD = require('../estoque-foto-cadastro');
const trava = require('./trava-pesada');
const fundo = require('./contexto-fundo');
const { recusaCsrf } = require('../http/acao-segura');
const { HORA, MINUTO } = F;
const ESPERA = '23:50', ATE = 6, REPETIR_MS = 2 * 60000, REPETIR_ATRASADA_MS = 10 * 60000, POR_LOTE = 40, POR_PAGINA = 100, MAX_PAGINAS = 500, POR_TELA = 100, MAX_BOTAO = 300, MAX_NOITE = 1500, NOITE = [1, 5];
const _pecas = new Map();   /* empresa → a peça dela (pro relógio) */

/* o EAN de cada SKU pelo índice do catálogo (30/12: nunca o que o produto não tem mais — `velho`, lib/checkout/produtos) → (sku) → EAN | null */
function eansDoIndice(indice) {
  const idx = indice || {}, m = new Map();
  for (const k of Object.keys(idx)) { const x = idx[k], sku = x && String(x.sku || '').trim().toUpperCase(); if (sku && /^\d{8,14}$/.test(k) && !x.emb && !x.velho && !m.has(sku)) m.set(sku, Array.isArray(x.eans) && x.eans[0] ? String(x.eans[0]) : k); }
  return (sku) => m.get(String(sku || '').trim().toUpperCase()) || null;
}
function criar(o) {
  for (const n of ['prefixo', 'json', 'validarSessao', 'lerChaveAdmin', 'souAdmin', 'marca', 'CACHE_DIR', 'readJson', 'blingGet', 'lerIndiceEan', 'empresa']) if (!o || !o[n]) throw new Error('rotas-estoque-foto: falta ' + n);
  const { prefixo, json, validarSessao, lerChaveAdmin, souAdmin, marca, CACHE_DIR, readJson, blingGet, lerIndiceEan, empresa } = o;
  const agora = o.agora || (() => Date.now()), dorme = o.dorme || ((ms) => new Promise((r) => setTimeout(r, ms))), pausa = o.pausaMs == null ? 400 : o.pausaMs;
  let rodando = null, falha = null, minhaTrava = false, noite = null;

  /* uma leitura do Bling com uma repetição → a lista (`data`), ou lança */
  async function pedir(url, oQue) {
    let st = '?';
    for (let t = 0; t < 2; t++) {
      if (t) await dorme(pausa * 10);
      let r = null; try { r = await blingGet(url); } catch (e) { r = null; }
      if (r && r.ok && r.data && Array.isArray(r.data.data)) return r.data.data;
      st = (r && r.status) || 'sem resposta';
    }
    throw new Error('o Bling não respondeu ' + oQue + ' (' + st + ')');
  }
  async function lerBling(idsDoWms) {
    const produtos = [], vistos = new Set();
    for (let pg = 1; ; pg++) {
      if (pg > MAX_PAGINAS) throw new Error('a lista de produtos do Bling não acabou em ' + MAX_PAGINAS + ' páginas');
      const l = await pedir('/produtos?pagina=' + pg + '&limite=' + POR_PAGINA + '&criterio=5', 'a página ' + pg + ' dos produtos');
      for (const p of l) if (p && p.id != null && !vistos.has(String(p.id))) { vistos.add(String(p.id)); produtos.push({ id: p.id, codigo: p.codigo, nome: p.nome, tipo: p.tipo, formato: p.formato, situacao: p.situacao, precoCusto: p.precoCusto, idProdutoPai: p.idProdutoPai }); }
      if (minhaTrava) trava.renovar();
      if (l.length < POR_PAGINA) break;
      await dorme(pausa);
    }
    if (!produtos.length) throw new Error('o Bling respondeu sem nenhum produto');
    const ids = produtos.filter((p) => !F.motivoFora(p) || F.motivoFora(p) === 'pai').map((p) => String(p.id)).concat(idsDoWms.filter((id) => /^\d+$/.test(id) && !vistos.has(id))), saldos = new Map();
    for (let i = 0; i < ids.length; i += POR_LOTE) {
      await dorme(pausa);
      for (const e of await pedir('/estoques/saldos?' + ids.slice(i, i + POR_LOTE).map((id) => 'idsProdutos[]=' + id).join('&'), 'o saldo dos produtos')) {
        const s = F.saldoDoBling(e); if (s && e.produto && e.produto.id != null) saldos.set(String(e.produto.id), s);
      }
      if (minhaTrava) trava.renovar();
    }
    if (ids.length && !saldos.size) throw new Error('o Bling respondeu os saldos sem nenhum número');
    return { produtos, saldos };
  }
  /* o custo que vale no dashboard no dia: sem diferença de maiúscula, a faixa que cobre o dia (a regra de lib/custo › custoVigenteEm, com o arquivo lido UMA vez) */
  function custosDoDia(dia) {
    const v = readJson(path.join(CACHE_DIR, '_custos-vigencia.json'), {}) || {}, m = new Map();
    for (const k of Object.keys(v)) {
      const l = Array.isArray(v[k]) ? v[k] : [];
      for (let i = l.length - 1; i >= 0; i--) { const f = l[i]; if (f && String(f.de) <= dia && (!f.ate || dia <= String(f.ate)) && Number(f.custo) > 0) { m.set(k.trim().toUpperCase(), Number(f.custo)); break; } }
    }
    return (sku) => m.get(String(sku || '').trim().toUpperCase()) || null;
  }
  /* a foto pequena de cada produto da tela (o índice do catálogo de hoje): SKU → link */
  function fotos(itens) {
    const quero = new Set(itens.map((it) => it.sku.toUpperCase())), m = new Map(), idx = lerIndiceEan() || {};
    for (const k of Object.keys(idx)) { const x = idx[k], sku = x && String(x.sku || '').trim().toUpperCase(); if (sku && x.img && quero.has(sku) && !m.has(sku)) m.set(sku, x.img); }
    return itens.map((it) => (m.has(it.sku.toUpperCase()) ? Object.assign({}, it, { img: m.get(it.sku.toUpperCase()) }) : it));
  }
  const eans = () => eansDoIndice(lerIndiceEan());
  function lerWms() {
    if (!o.galpao) return { wms: null };
    const r = require('../galpao-estoque').criar({ arquivo: path.join(CACHE_DIR, 'galpao-estoque.json') }).resumo(null, { caixas: true });
    return r.ok ? { wms: r } : { wms: null, erro: r.erro };
  }

  /* o que a planilha e o WMS já dizem do peso e da medida → (sku, id) → { kg, m3 } */
  function jaSei(pesos, tab) {
    const GP = require('../galpao-pesos');
    return (sku, id) => ({ kg: pesos.ok ? GP.kgDaPeca(pesos.skus[String(sku || '').trim().toUpperCase()], id) : null, m3: (tab.ok && tab.porId[id] && tab.porId[id].m3) || null });
  }
  const fontes = () => ({ pesos: require('../galpao-pesos').lerArquivo(CACHE_DIR), tab: require('../galpao-catalogo').porId(CACHE_DIR) });
  const lerCadastro = (ids, max) => CAD.completar({ CACHE_DIR, blingGet, ids, max, agora, dorme, pausaMs: pausa, sinal: () => { if (minhaTrava) trava.renovar(); } });
  /* a noite: o peso e a medida dos produtos da última foto. Uma vez por noite; o que o Bling não respondeu fica pra próxima */
  function devidaNoite() {
    const t = agora(), h = Number(new Date(t).toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit' }).slice(0, 2)), hoje = F.diaSP(t);
    return !rodando && noite !== hoje && h >= NOITE[0] && h < NOITE[1] && F.dias(CACHE_DIR).length > 0;
  }
  async function completarNoite() {
    if (rodando) return null;
    const nome = empresa + '.peso-e-medida', t = trava.tentarEntrar(nome);
    if (!t.ok) return null;   /* (tenta no minuto seguinte) */
    minhaTrava = true; noite = F.diaSP(agora());
    rodando = { dia: noite, desde: new Date(agora()).toISOString() };
    try {
      const f = F.ler(CACHE_DIR, F.dias(CACHE_DIR)[0]), x = fontes(), sei = jaSei(x.pesos, x.tab);
      if (!f.ok) throw new Error(f.erro);
      const r = await lerCadastro(f.itens.filter((it) => it.id && it.fis > 0 && !it.fora && !it.caixa_de && ((s) => s.kg === null || s.m3 === null)(sei(it.sku, it.id))).map((it) => it.id), MAX_NOITE);
      console.log('[FOTO DO ESTOQUE] ' + empresa + ': peso e medida de ' + r.lidos + ' produto(s) lidos no Bling' + (r.faltam ? ', faltam ' + r.faltam : '') + (r.parou ? ' (' + r.parou + ')' : ''));
      return r;
    } catch (e) { console.error('[FOTO DO ESTOQUE] ' + empresa + ': ✗ peso e medida: ' + ((e && e.message) || e)); return null; }
    finally { rodando = null; minhaTrava = false; trava.sair(nome); }
  }

  async function tirar(dia, op) {
    if (rodando) return { ok: false, erro: 'o estoque desta empresa já está sendo lido' };
    const nome = empresa + '.foto-do-estoque', t = trava.tentarEntrar(nome);
    if (!t.ok && !(agora() >= Date.parse(dia + 'T' + ESPERA + ':00-03:00'))) return { ok: false, ocupado: true, erro: 'outra rotina pesada está rodando (' + t.ocupadoPor + ')' };
    minhaTrava = t.ok;   /* (sem ela, não se dá sinal de vida pela rotina que a tem) */
    rodando = { dia, desde: new Date(agora()).toISOString() };
    try {
      const avisos = [], ids = lerWms(), { pesos, tab } = fontes(), sei = jaSei(pesos, tab);
      if (!pesos.ok) avisos.push('os pesos dos produtos não foram lidos');
      if (!tab.ok) avisos.push('a tabela de produtos (medidas e custo) não foi lida');
      const b = await lerBling(((ids.wms && ids.wms.produtos) || []).map((x) => String(x.id == null ? '' : x.id)));
      let depositos = [];
      try { depositos = (await pedir('/depositos?limite=100', 'os depósitos')).map((d) => ({ id: d.id, nome: String(d.descricao || d.nome || d.id) })); } catch (e) { avisos.push('os nomes dos depósitos não foram lidos'); }
      if (o.galpao) require('./cadastro-excluido').daLista(empresa, b.produtos, true);   /* (30/12: a lista inteira do Bling já está aqui — o contado que não está nela, ou foi excluído; a próxima passada confere e avisa) */
      const w = lerWms(), PL = require('../galpao-planta'), GV = require('../galpao-volume');   /* (o WMS depois do Bling: mais perto da hora da foto) */
      if (w.erro) avisos.push('o WMS não foi lido: ' + w.erro);
      const em = agora();
      if (op && op.origem === 'admin') {   /* depois de `em`: a hora da foto é a do saldo. Não ler o cadastro não derruba a foto */
        const quero = b.produtos.filter((p) => !F.motivoFora(p) && (b.saldos.get(String(p.id)) || {}).fis > 0 && ((s) => s.kg === null || s.m3 === null)(sei(p.codigo, String(p.id)))).map((p) => String(p.id));
        try { const r = await lerCadastro(quero, MAX_BOTAO); if (r.parou || r.faltam) avisos.push('o peso e a medida de ' + r.faltam + ' produto(s) ainda não foram lidos no cadastro do Bling' + (r.parou ? ': ' + r.parou : '')); }
        catch (e) { avisos.push('o peso e a medida do cadastro do Bling não puderam ser guardados'); }
      }
      const cad = CAD.ler(CACHE_DIR), doCad = (id) => CAD.valores(cad[String(id)]);
      const foto = F.montar({ dia, em, atrasada: F.diaSP(em) !== dia, origem: (op && op.origem) || 'relogio', produtos: b.produtos, saldos: b.saldos, depositos, wms: w.wms, wms_erro: w.erro,
        ehDefeito: (e) => PL.ehDefeito(e), caixaDe: (sku) => GV.parte(CACHE_DIR, sku), custoDe: custosDoDia(dia), daPeca: (id) => { const x = (tab.ok && tab.porId[id]) || {}; return { custo: x.custo || null, m3: x.m3 || doCad(id).m3 }; },
        kgDe: (sku, id) => sei(sku, id).kg || (id ? doCad(id).kg : null), eanDe: eans(), avisos });
      const g = F.gravar(CACHE_DIR, foto, F.diaSP(em));
      if (!g.ok) throw new Error(g.erro);
      F.podar(CACHE_DIR, F.diaSP(em));
      falha = null;
      console.log('[FOTO DO ESTOQUE] ' + empresa + ': ' + dia + ' — ' + foto.resumo.skus + ' SKUs' + (foto.resumo.atrasada ? ' (atrasada)' : ''));   /* (sem o valor) */
      return { ok: true, resumo: foto.resumo };
    } catch (e) {
      falha = { em: new Date(agora()).toISOString(), dia, erro: String((e && e.message) || e).slice(0, 200) };
      console.error('[FOTO DO ESTOQUE] ' + empresa + ': ✗ ' + falha.erro);
      return { ok: false, erro: falha.erro };
    } finally { rodando = null; minhaTrava = false; trava.sair(nome); }
  }

  /* o dia que o relógio deve fotografar agora, ou null */
  function devido() {
    const t = agora(), [h, m] = new Date(t).toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).split(':').map(Number), hoje = F.diaSP(t);
    const dia = h > HORA || (h === HORA && m >= MINUTO) ? hoje : h < ATE ? F.vespera(hoje) : null;
    if (!dia || rodando || (falha && t - Date.parse(falha.em) < (dia === hoje ? REPETIR_MS : REPETIR_ATRASADA_MS))) return null;
    /* a que alguém tirou à mão ANTES da hora do relógio não é a do fim do dia: o relógio tira de novo (também na madrugada) */
    return !F.existe(CACHE_DIR, dia) || F.provisoria(F.resumoDe(CACHE_DIR, dia)) ? dia : null;
  }

  function quemE(req, urlObj) {
    const s = validarSessao(req.headers && req.headers.cookie), nome = String((s && s.nome) || s || '');
    if (nome && souAdmin(nome) === true) return nome;
    const k = lerChaveAdmin(req, urlObj);
    return process.env.ADMIN_KEY && k === process.env.ADMIN_KEY ? 'admin-key' : null;
  }
  const R = prefixo + '/estoque-foto', ROTAS = [R, R + '-lista', R + '-dia', R + '-planilha', R + '-tirar'];
  async function rotas(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (!ROTAS.includes(p)) return false;
    const tela = p === R && method === 'GET', quem = quemE(req, urlObj), q = urlObj.searchParams;
    if (!quem) {
      if (tela) { res.writeHead(302, { Location: prefixo + '/painel', 'Cache-Control': 'no-store' }); res.end(); } else json(res, 404, { error: 'not found' });
      return true;
    }
    try {
      if (tela) {
        const html = require('./barra-dos-sistemas').comBarra(require('./painel/estoque-foto').renderizar(marca));
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(html); return true;
      }
      if (p === R + '-lista' && method === 'GET') { json(res, 200, { ok: true, hora: HORA + 'h' + MINUTO, hoje: F.diaSP(agora()), rodando, ultima_falha: falha, fotos: F.lista(CACHE_DIR) }); return true; }
      if ((p === R + '-dia' || p === R + '-planilha') && method === 'GET') {
        const f = F.ler(CACHE_DIR, q.get('dia') || '');
        if (!f.ok) { json(res, f.status, { ok: false, erro: f.erro }); return true; }
        if (p === R + '-dia') {
          const l = F.filtrar(f.itens, q.get('so') || '', q.get('q') || ''), pular = /^\d{1,6}$/.test(q.get('pular') || '') ? +q.get('pular') : 0;
          json(res, 200, { ok: true, resumo: f.resumo, total: l.length, itens: fotos(l.slice(pular, pular + POR_TELA)) }); return true;
        }
        const xlsx = require('../planilha-xlsx').gerar(F.abas(f));
        res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="estoque-' + empresa + '-' + f.resumo.dia + '.xlsx"', 'Content-Length': xlsx.length, 'Cache-Control': 'no-store' });
        res.end(xlsx); return true;
      }
      if (p === R + '-tirar' && method === 'POST') {
        const csrf = recusaCsrf(req, method), jan = fundo.janelaRotinaPesada(() => new Date(agora())), dona = trava.quemEsta();
        if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
        const nao = rodando ? 'o estoque já está sendo lido' : !jan.ok ? 'o galpão está trabalhando, e ler o estoque inteiro deixa o Bling lento pra eles: tente depois das 18h05' : dona ? 'outra rotina pesada está rodando — tente daqui a pouco' : null;
        if (nao) { json(res, 409, { ok: false, erro: nao }); return true; }
        const r = fundo.emFundo(empresa + '.foto-do-estoque', () => tirar(F.diaSP(agora()), { origem: 'admin' }));
        if (r && r.adiado) { json(res, 409, { ok: false, erro: 'o servidor está reiniciando — tente daqui a pouco' }); return true; }
        json(res, 202, { ok: true }); return true;
      }
      json(res, 405, { ok: false, erro: 'método não aceito' });
    } catch (e) { console.error('[FOTO DO ESTOQUE] ' + empresa + ': ' + ((e && e.message) || e)); json(res, 500, { ok: false, erro: 'não consegui responder' }); }
    return true;
  }
  _pecas.set(empresa, { devido, tirar, devidaNoite, completarNoite });
  return Object.assign(rotas, { tirar, devido, devidaNoite, completarNoite });
}

/* o relógio do processo: de minuto em minuto, uma empresa depois da outra */
let _passando = false;
async function passada() {
  if (_passando) return [];
  _passando = true;
  const feitas = [];
  try {
    for (const [empresa, p] of _pecas) {
      const dia = p.devido(); if (!dia) continue;
      const r = await fundo.emFundo(empresa + '.foto-do-estoque', () => p.tirar(dia));
      feitas.push({ empresa, dia, ok: !!(r && r.ok) });
    }
    if (!feitas.length) for (const [empresa, p] of _pecas) if (p.devidaNoite()) await fundo.emFundo(empresa + '.peso-e-medida', () => p.completarNoite());   /* (a foto que falta vem antes) */
  } catch (e) { console.error('[FOTO DO ESTOQUE] relógio: ' + ((e && e.message) || e)); }
  finally { _passando = false; }
  return feitas;
}
function iniciarRelogio(op) { const A = require('../agendas-do-processo'); return (op && op.setInterval ? A.criar(op) : A).aCada('foto-do-estoque', 60000, () => passada()); }

module.exports = { eansDoIndice, criar, passada, iniciarRelogio, _limpar: () => _pecas.clear() };
