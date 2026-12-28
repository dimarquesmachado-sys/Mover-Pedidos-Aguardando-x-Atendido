'use strict';
/* 28/12/2026 — LIXAS A COMBINAR: A NOTA SÓ FECHA A VENDA DEPOIS DE IDENTIFICADA (auditoria do Codex, A178).
   O Bling respondia 200 vazio, ou "este pedido já tem nota" sem dizer qual, e a venda era fechada como emitida, com o número e a chave em branco; nota cancelada também fechava. Agora o
   robô olha antes de pedir, procura a nota depois, e sem saber qual é deixa a venda em atenção humana, conferindo sozinho até ela aparecer — e não pede outra por cima.
   As peças de produção (blingPedidos, a escada, a emissão automática, a conferência de fundo e as rotas) com o Bling, o ML e o banco de mentira. Números inventados. */
const assert = require('assert'), path = require('path');
Object.assign(process.env, { LIXAS_BLING_PAUSA_MS: '0', LIXAS_NF_ESPERA_MS: '0', LIXAS_AUTO_EMITIR_NF_HABILITADO: 'true' });
for (const m of ['log', 'warn', 'error']) { const v = console[m]; console[m] = (t, ...a) => (/^✓/.test(String(t)) || (m === 'error' && t instanceof Error) ? v(t, ...a) : undefined); }
const lix = (f) => path.join(__dirname, '..', 'lixas-combinar', f), aut = (f) => path.join(__dirname, '..', 'auto-mensagens', f), copia = (x) => JSON.parse(JSON.stringify(x));
const finge = (arq, exports) => { const id = require.resolve(arq); require.cache[id] = { id, filename: id, loaded: true, exports }; return exports; };
let B; const resp = (st, c) => ({ ok: st < 300, status: st, text: async () => (typeof c === 'string' ? c : JSON.stringify(c)) });
finge(lix('tokenManager'), { fetchComRetry: (u, o) => B.rede(new URL(u).pathname.replace('/Api/v3', ''), o.method), getStatus: () => ({}) });
const P = require(lix('blingPedidos')); let seq = 100;
/** o Bling: `nota` = a que o pedido mostra; `sair(n)` = o que o POST faz; `ler`/`lerNota` = falhas de leitura */
function bling(o = {}) {
  const b = Object.assign({ id: ++seq, nota: null, notas: { 9: { id: 9, numero: '321', serie: '1', chaveAcesso: 'CH', situacao: 5 } }, posts: 0, idas: 0, sit: 6 }, o);
  b.rede = async (p, m) => {
    b.idas++; if (p === '/pedidos/vendas') return resp(200, { data: [{ id: b.id, numeroLoja: '77', numero: 1, situacao: { id: b.sit } }] });
    if (m === 'POST') { b.posts++; const r = b.sair ? b.sair(b.posts) : [200, {}]; if (r instanceof Error) throw r; return resp(...r); }
    if (p.startsWith('/nfe/')) { const f = b.lerNota && b.lerNota(); if (f instanceof Error) throw f; if (f) return resp(f, {}); const n = b.notas[p.split('/').pop()]; return n ? resp(200, { data: n }) : resp(404, {}); }
    const f = b.ler && b.ler(b.posts); if (f instanceof Error) throw f; if (f) return typeof f === 'number' ? resp(f, {}) : resp(200, f); return resp(200, { data: { id: b.id, total: 10, itens: [{ codigo: 'A' }], situacao: { id: b.sit }, notaFiscal: b.nota ? { id: b.nota } : null } });
  };
  return (B = b);
}
const JA = [400, { error: { fields: [{ code: 74, msg: 'Esta venda possui nota fiscal referenciada' }] } }], resumo = (r) => [r.ok, !!r.pendente, r.nfeId || null, r.numero || null, !!r.jaExistia];

/* ── o ML e o banco ── */
finge(aut('mlTokenManager'), { garantirTokenML: async () => 't', getUserId: () => '999' });
const ML = require(aut('mlApi')), LCP = require(aut('lixasCombinarPendentes')), SKU = 'A-COMBINAR-100-lisa-180mm'; let linhas, falou, naoGrava = null; require(aut('supabaseTracker')).configurado = () => true;
const acha = (id) => linhas.find((v) => String(v.order_id) === String(id));
Object.assign(LCP, { configurado: () => true, listarPendentes: async ({ status }) => ({ ok: true, data: linhas.filter((v) => v.status === status).map(copia) }), buscar: async (id) => ({ ok: true, data: copia(acha(id) || null) }), atualizarVenda: async (id, c) => { if (naoGrava && String(c.nf_erro || '').includes(P.NF_PENDENTE)) return naoGrava.r; Object.assign(acha(id), c); return { ok: true, data: [{}] }; }, reservarEmissao: async () => ({ ok: true, token: 'k' }), renovarEmissao: async () => true, liberarEmissao: async () => true, recheckAposReserva: async () => ({ ok: true }), semReservaAtiva: () => '', fecharLease: () => ({}) });
global.fetch = async () => resp(200, { id: 5, buyer: { id: 3 }, order_items: [{ quantity: 1, item: { seller_sku: SKU, variation_attributes: [{ value_name: 'A COMBINAR' }] } }] });
Object.assign(ML, { getEnvioResumo: async () => ({ ok: true, temEtiqueta: false, status: 'ready' }), getOrderStatusResumo: async () => ({ ok: true, status: 'paid' }), getPrazoPostagem: async () => ({ order_status: 'paid' }), consultarConversa: async () => ({ ok: true, totalCliente: 0, messages: [] }), enviarMensagemDireta: async (m) => { falou.push(m.texto); return { ok: true }; } });
Object.assign(require(aut('prazoPostagem')), { calcularPrazoPostagem: () => ({ ok: true, prazo_postagem: new Date().toISOString() }), calcularCorteColeta: () => ({ ok: true, corte_iso: new Date(Date.now() - 36e5).toISOString() }) });
const graos = [{ grao: '80', estoque_pacotes: 0, estoque_lixas: 0, id_bling: 1, sku: 'g80' }, { grao: '100', estoque_pacotes: 90, estoque_lixas: 900, id_bling: 2, sku: 'g100' }].map((g) => Object.assign(g, { estoque_lido: true }));
require(lix('lixasService')).getGraosDisponiveisPorSkuACombinar = async () => ({ ok: true, lixas_por_kit: 100, unidades_por_pacote: 10, descricao: 'x', graos: graos.slice(1), graos_todos: graos });
P.editarPedidoComGraos = async () => ({ ok: true, pedidoId: B.id });
const venda = (o) => Object.assign({ order_id: 5, pack_id: 77, sku_a_combinar: SKU, data_venda: '2026-12-27T10:00:00Z', ultima_resposta_em: new Date().toISOString() }, o);
const fechou = () => { const v = linhas[0]; return [v.status, !!v.nf_emitida_em, v.nf_id || null, v.nf_numero || null, v.nf_chave || null]; }, ABERTA = ['precisa_atencao_humano', false, null, null, null], FECHADA = ['processado', true, 9, '321', 'CH'];

(async () => {
  /* ═ gerarNFe ═ */
  let b = bling({ sair: () => [200, { data: { id: 9 } }] }), r = await P.gerarNFe(b.id); assert.deepStrictEqual(resumo(r), [true, false, 9, '321', false], JSON.stringify(r)); assert.deepStrictEqual([r.serie, r.chave, r.situacao, r.status, b.posts], ['1', 'CH', 5, 200, 1]);
  b = bling({ sair() { b.nota = 9; return [200, {}]; } }); r = await P.gerarNFe(b.id); assert.deepStrictEqual(resumo(r), [true, false, 9, '321', false], 'o id veio do pedido');
  /* o id que veio não é o da nota: procura no pedido */
  b = bling({ sair() { b.nota = 9; return [200, { data: { id: b.id } }]; } }); assert.strictEqual((await P.gerarNFe(b.id)).numero, '321');
  /* demorou a aparecer: insiste */
  let n = 0; b = bling({ ler: (p) => { if (p && ++n === 3) b.nota = 9; } }); assert.strictEqual((await P.gerarNFe(b.id)).numero, '321');
  /* já tinha: não pede outra */
  b = bling({ nota: 9 }); r = await P.gerarNFe(b.id); assert.deepStrictEqual([resumo(r), b.posts], [[true, false, 9, '321', true], 0]);
  /* o caso da ficha: 200 vazio, e o pedido também não mostra → não é sucesso, e não pede de novo por cima */
  b = bling(); r = await P.gerarNFe(b.id); assert.deepStrictEqual(resumo(r), [false, true, null, null, false], JSON.stringify(r)); assert.ok(r.erro.startsWith(P.NF_PENDENTE + ': pedi a nota') && !r.detalhe); r = await P.gerarNFe(b.id); assert.ok(r.pendente && b.posts === 1 && /pedida ha pouco/.test(r.erro), 'pediu outra nota'); b.nota = 9; assert.deepStrictEqual([resumo(await P.gerarNFe(b.id)), b.posts], [[true, false, 9, '321', true], 1]);
  { b = bling(); await P.gerarNFe(b.id); const agora = Date.now; Date.now = () => agora() + 31 * 6e4; await P.gerarNFe(b.id); Date.now = agora; assert.strictEqual(b.posts, 2, 'passada a meia hora sem nota nenhuma, pode pedir'); }
  /* code 74: acha qual é; sem achar, pendente (antes fechava com tudo em branco) */
  n = 0; b = bling({ sair: () => JA, ler: (p) => { b.nota = p ? 9 : null; } }); assert.deepStrictEqual(resumo(await P.gerarNFe(b.id)), [true, false, 9, '321', true]); b = bling({ sair: () => JA }); r = await P.gerarNFe(b.id); assert.ok(r.pendente && !r.ok && /ja tem nota, mas nao mostrou/.test(r.erro) && !r.detalhe, JSON.stringify(r));
  /* a recusa é recusa; sem resposta, olha se saiu */
  b = bling({ sair: () => [400, { error: { fields: [{ code: 1, msg: 'CEP' }] } }] }); r = await P.gerarNFe(b.id); assert.ok(!r.ok && !r.pendente && r.status === 400 && r.detalhe.error && b.idas === 2, JSON.stringify([r, b.idas])); await P.gerarNFe(b.id); assert.strictEqual(b.posts, 2, 'recusada, pode tentar de novo');
  for (const falha of [[502, {}], new Error('socket hang up')]) { b = bling({ sair() { b.nota = 9; return falha; } }); assert.strictEqual((await P.gerarNFe(b.id)).numero, '321', 'a nota saiu: ' + falha); b = bling({ sair: () => falha, ler: (p) => (p ? 503 : 0) }); r = await P.gerarNFe(b.id); assert.ok(r.pendente && /pode ter saido/.test(r.erro));
    /* li o pedido e a nota ainda não está nele: demorar não é não ter saído (Codex #2355) — pendente, sem pedir outra, e a conferência acha quando ela aparece */
    b = bling({ sair: () => falha }); r = await P.gerarNFe(b.id); assert.ok(r.pendente && r.erro.startsWith(P.NF_PENDENTE) && /pode ter saido/.test(r.erro), JSON.stringify(r)); r = await P.gerarNFe(b.id); assert.ok(r.pendente && b.posts === 1, 'pediu outra nota por cima'); b.nota = 9; assert.strictEqual((await P.gerarNFe(b.id)).numero, '321'); }
  b = bling({ sair: () => [408, {}] }); assert.ok((await P.gerarNFe(b.id)).pendente, '408: desistiu de esperar, não recusou'); b = bling({ sair: () => [403, {}] }); r = await P.gerarNFe(b.id); assert.ok(!r.ok && !r.pendente && r.status === 403, '403: sem permissão é recusa');
  /* o Bling disse o id e a leitura dele falhou uma vez, com o pedido ainda sem a nota: insiste no id (Codex #2355) */
  { let f = 1; b = bling({ sair: () => [200, { data: { id: 9 } }], lerNota: () => (f-- > 0 ? 503 : 0) }); r = await P.gerarNFe(b.id); assert.deepStrictEqual(resumo(r), [true, false, 9, '321', false], JSON.stringify(r)); assert.deepStrictEqual(await P.notaDoPedido(b.id), { ok: true, nota: null }, 'achada, o id não fica guardado'); }
  b = bling({ nota: 9, lerNota: () => new Error('caiu') }); assert.deepStrictEqual(await P.notaDoPedido(b.id), { ok: false, nfeId: 9 });
  /* falhou em todas: pendente com o id, e a próxima (e a conferência de fundo) procura por ele, sem depender do pedido */
  { let fora = true; b = bling({ sair: () => [200, { data: { id: 9 } }], lerNota: () => (fora ? 503 : 0) }); r = await P.gerarNFe(b.id); assert.deepStrictEqual(resumo(r), [false, true, 9, null, false]); fora = false; assert.strictEqual((await P.notaDoPedido(b.id)).nota.numero, '321'); assert.deepStrictEqual([resumo(await P.gerarNFe(b.id)), b.posts], [[true, false, 9, '321', true], 1]); assert.deepStrictEqual(await P.notaDoPedido(b.id), { ok: true, nota: null }, 'achou: o id guardado sai'); }
  /* o id dito não é de nota nenhuma: não vira "tem nota"; e a que o pedido mostra vale mais que ele */
  b = bling({ sair: () => [200, { data: { id: 77 } }] }); r = await P.gerarNFe(b.id); assert.deepStrictEqual([r.pendente, r.nfeId], [true, null]); b.notas[8] = { id: 8, numero: '888', situacao: 5 }; b.notas[77] = { id: 77, numero: '777', situacao: 5 }; b.nota = 8; assert.strictEqual((await P.notaDoPedido(b.id)).nota.numero, '888');
  /* nota do pedido que dá 404: tem nota, e não sei qual é */ b = bling({ nota: 55 }); assert.deepStrictEqual(await P.notaDoPedido(b.id), { ok: false, nfeId: 55 });
  /* a situação: sem ver, pendente; cancelada e denegada não valem; a rejeitada existe (o robô das notas conserta) */
  b = bling({ nota: 9, lerNota: () => 503 }); r = await P.gerarNFe(b.id); assert.ok(r.pendente && r.nfeId === 9 && !b.posts && /nao mostrou a situacao/.test(r.erro)); for (const f of [{ situacao: undefined }, { situacao: {} }]) { b = bling({ nota: 9 }); Object.assign(b.notas[9], f); assert.ok((await P.gerarNFe(b.id)).pendente, JSON.stringify(f)); }
  for (const s of [2, 9]) { b = bling({ nota: 9 }); b.notas[9].situacao = s; r = await P.gerarNFe(b.id); assert.ok(!r.ok && r.notaMorta && !r.pendente && !b.posts && /321 .*(CANCELADA|DENEGADA)/.test(r.erro), JSON.stringify(r)); } for (const s of [1, 4, 5, 6, { valor: 5 }]) { b = bling({ nota: 9 }); b.notas[9].situacao = s; assert.ok((await P.gerarNFe(b.id)).ok, JSON.stringify(s)); }
  /* notaDoPedido: não saber não é "não tem" */
  b = bling(); assert.deepStrictEqual(await P.notaDoPedido(b.id), { ok: true, nota: null }); for (const f of [503, new Error('x'), { data: { id: 1 } }, { data: null }]) { b = bling({ ler: () => f }); assert.deepStrictEqual(await P.notaDoPedido(b.id), { ok: false }, String(f)); }

  /* ═ a emissão automática e a escada ═ */
  const F = require(aut('fluxos')), escada = require(aut('escada')).rotinaEscadaIndisponivel, pedido = [{ grao: '100', quantidade: 100 }];
  const auto = async () => { falou = []; linhas = [venda({ status: 'cliente_confirmou_pedido' })]; return F.processarAutoEmissao({ venda: copia(linhas[0]), iaResult: { confianca: 99, pedido_estruturado: pedido }, graosResult: { ok: true, lixas_por_kit: 100, unidades_por_pacote: 10, graos, graos_todos: graos }, lcp: LCP }); };
  bling({ sair: () => [200, { data: { id: 9 } }] }); r = await auto(); assert.ok(r.emitida, JSON.stringify([r, linhas])); assert.deepStrictEqual(fechou(), FECHADA);
  bling(); r = await auto(); assert.deepStrictEqual([r.emitida, r.motivo, fechou()], [undefined, 'nf_pendente', ABERTA], JSON.stringify([r, linhas])); assert.ok(linhas[0].nf_erro.includes(P.NF_PENDENTE));
  const sobe = async () => { falou = []; linhas = [venda({ status: 'precisa_atencao_humano', bling_erro: 'auto: grao 80 indisponivel no Bling', ia_pedido_estruturado: '[{"grao":"80","quantidade":100}]', escada_avisos: 0 })]; return escada(); };
  bling({ sair: () => [200, { data: { id: 9 } }] }); r = await sobe(); assert.deepStrictEqual([fechou(), falou.length], [FECHADA, 1], JSON.stringify(r.lista)); for (const sair of [() => JA, () => [200, {}]]) { bling({ sair }); r = await sobe(); assert.deepStrictEqual([fechou(), falou.length, r.lista[0].motivo, r.lista[0].aviso_cliente], [ABERTA, 1, 'nf_pendente', true], JSON.stringify([r.lista, linhas]));
    assert.strictEqual((await escada()).verificados, 0, 'a mesma venda não volta pra escada: a cliente é avisada uma vez só (Codex #2355)'); }
  /* o estado não foi gravado (a venda foi cancelada no meio, o banco caiu): a cliente não recebe "Pedido confirmado" nem o aviso da troca (Codex #2355) */
  const NAO_GRAVOU = [{ r: { ok: true, data: [] } }, { r: { ok: false } }, { r: null }]; for (naoGrava of NAO_GRAVOU) { bling(); r = await sobe(); assert.deepStrictEqual([falou.length, r.lista[0].motivo, 'aviso_cliente' in r.lista[0]], [0, 'nf_pendente', false], JSON.stringify(naoGrava)); } naoGrava = null;
  bling({ sair: () => [400, { error: {} }] }); r = await sobe(); assert.deepStrictEqual([fechou(), falou.length, r.lista[0].motivo], [ABERTA, 0, 'nf_falhou'], 'recusa de verdade: a pessoa resolve antes de falar com a cliente');

  /* ═ a conferência de fundo: acha a nota e fecha, em qualquer situação do pedido ═ */
  const fila = require(aut('retryFila'))({ processarAutoEmissao: async () => ({}) }), revisa = async (o) => { linhas = [venda(Object.assign({ status: 'precisa_atencao_humano', bling_editado_em: 'x', nf_erro: '200: ' + P.NF_PENDENTE + ': pedi' }, o))]; await fila.revisarAtencaoHumana({ lcp: LCP }); return fechou(); };
  for (const sit of [6, 9]) { bling({ nota: 9, sit }); assert.deepStrictEqual(await revisa(), FECHADA, 'situação ' + sit); assert.strictEqual(linhas[0].nf_erro, null); }
  bling({ sit: 6 }); assert.deepStrictEqual(await revisa(), ABERTA); assert.ok(linhas[0].nf_erro.includes(P.NF_PENDENTE)); bling({ nota: 9, sit: 6 }); assert.deepStrictEqual(await revisa({ nf_erro: '400: CEP' }), ABERTA, 'o que não é pendente segue a regra de antes: só no pedido concluído'); bling({ nota: 9, sit: 9 }); assert.deepStrictEqual(await revisa({ nf_erro: null }), FECHADA);
  b = bling({ nota: 9, sit: 9 }); b.notas[9].situacao = 2; assert.deepStrictEqual(await revisa(), ABERTA, 'a cancelada não fecha'); bling({ nota: 9, sit: 9, lerNota: () => 503 }); assert.deepStrictEqual(await revisa(), ABERTA, 'sem ver a nota, espera a próxima');
  bling({ sit: 6 }); await revisa({ ia_categoria: 'claro', ia_pedido_estruturado: '[1]', ia_confianca: 99, bling_editado_em: null }); assert.strictEqual(linhas[0].status, 'precisa_atencao_humano', 'pendente não volta pra emissão automática');

  /* ═ as rotas do painel ═ */
  { require(lix('auth')).validarSessao = () => ({ usuario: 'x' }); const rota = require(lix('index')).routes(async () => ({}));
    const posta = async (fim, o) => { falou = []; linhas = [venda(Object.assign({ status: 'cliente_confirmou_pedido', bling_pedido_id: B.id, bling_editado_em: 'x' }, o))]; const sai = {}; await rota({ method: 'POST', headers: {} }, { writeHead: (s) => { sai.status = s; }, setHeader() {}, end: (t) => { sai.corpo = JSON.parse(t); } }, new URL('http://x/lixas-combinar/api/pedido/5/' + fim)); return sai; };
    for (const fim of ['emitir-nf', 'recuperar-nf']) {
      bling({ sair: () => [200, { data: { id: 9 } }] }); r = await posta(fim); assert.ok(r.corpo.ok && !r.corpo.jaEmitida, fim + JSON.stringify(r)); assert.deepStrictEqual(fechou(), FECHADA); bling({ nota: 9 }); r = await posta(fim); assert.ok(r.corpo.ok && r.corpo.jaEmitida && /já tinha a NF 321/.test(r.corpo.mensagem) && !B.posts, fim + JSON.stringify(r)); assert.deepStrictEqual(fechou(), FECHADA);
      for (const sair of [() => JA, () => [200, {}]]) { bling({ sair }); r = await posta(fim); assert.ok(!r.corpo.ok && r.corpo.pendente, fim + JSON.stringify(r)); assert.ok(r.corpo.confirmacao_cliente && !falou.length, 'venda sem o pedido claro: a confirmação é tentada, e a regra dela é que não manda'); assert.deepStrictEqual(fechou(), ABERTA, fim); assert.ok(linhas[0].nf_erro.includes(P.NF_PENDENTE)); }
      /* a nota pendente é fechada depois pelo robô, que não fala com a cliente: a confirmação do pedido sai na hora (Codex #2355) */
      bling({ sair: () => [200, {}] }); r = await posta(fim, { ia_categoria: 'claro', ia_pedido_estruturado: JSON.stringify(pedido) }); assert.deepStrictEqual([r.corpo.pendente, r.corpo.confirmacao_cliente.ok, falou.length], [true, true, 1], fim + JSON.stringify(r));
      for (naoGrava of NAO_GRAVOU) { bling({ sair: () => [200, {}] }); r = await posta(fim, { ia_categoria: 'claro', ia_pedido_estruturado: JSON.stringify(pedido) }); assert.deepStrictEqual([r.corpo.pendente, 'confirmacao_cliente' in r.corpo, falou.length], [true, false, 0], fim + JSON.stringify([naoGrava, r])); } naoGrava = null;
      bling({ sair: () => [400, { error: {} }] }); r = await posta(fim, { ia_categoria: 'claro', ia_pedido_estruturado: JSON.stringify(pedido) }); assert.ok(!r.corpo.ok && !falou.length, 'recusa de verdade não confirma nada');
      bling({ sair: () => [400, { error: {} }] }); r = await posta(fim); assert.ok(!r.corpo.ok && !r.corpo.pendente && linhas[0].nf_erro.startsWith(fim === 'emitir-nf' ? '400: ' : 'recuperar nf 400: '), JSON.stringify([r, linhas]));
    } }
  console.log('✓ lixas a combinar: a venda só fecha com a nota identificada e válida; a que ainda não apareceu fica pendente, o robô confere e não pede outra por cima');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
