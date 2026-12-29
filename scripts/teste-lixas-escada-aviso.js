'use strict';
/* 28/12/2026 — LIXAS A COMBINAR: O AVISO DA ESCADA SAI UMA VEZ, E ELA VÊ TODAS AS VENDAS (auditoria do Codex, A179, A180; a A173 na auto-emissão).
   A179: o ML aceitava o aviso, o banco falhava ao gravar "avisei" e, meia hora depois, o cliente recebia o mesmo de novo. A180: a escada lia só as 100 vendas mais novas de cada
   status — a mais velha, perto do corte, ficava de fora — e a leitura que falhava valia "nenhuma". A escada e o banco de produção, com um Supabase e um ML de mentira na rede. */
const assert = require('assert'), path = require('path');
Object.assign(process.env, { LIXAS_BLING_PAUSA_MS: '0', LIXAS_AVISO_ESPERA_MS: '0', LIXAS_AUTO_EMITIR_NF_HABILITADO: 'true', AUTO_MSG_GIRASSOL_SUPABASE_URL: 'http://banco', AUTO_MSG_GIRASSOL_SUPABASE_KEY: 'k' });
for (const m of ['log', 'warn', 'error']) { const v = console[m]; console[m] = (t, ...a) => (/^✓/.test(String(t)) || t instanceof Error ? v(t, ...a) : undefined); }
const lix = (f) => path.join(__dirname, '..', 'lixas-combinar', f), aut = (f) => path.join(__dirname, '..', 'auto-mensagens', f), copia = (x) => JSON.parse(JSON.stringify(x));
const finge = (arq, exports) => { const id = require.resolve(arq); require.cache[id] = { id, filename: id, loaded: true, exports }; return exports; };
finge(aut('mlTokenManager'), { garantirTokenML: async () => 't', getUserId: () => '999' });
const SKU = 'A-COMBINAR-100-lisa-180mm', resp = (st, c) => ({ ok: st < 300, status: st, text: async () => (typeof c === 'string' ? c : JSON.stringify(c)) });

/* o Supabase: filtro, ordem, corte e cursor como o PostgREST faz */
let T, BD, conversa, ML_;
const casa = (l, k, v) => { const [, op, x] = /^(is|eq|gte|lt|not\.in)\.(.*)$/s.exec(v) || []; const a = l[k]; if (op === 'is') return a == null; if (op === 'eq') return a != null && String(a) === x; if (op === 'gte') return a != null && String(a) >= x; if (op === 'lt') return a != null && String(a) < x; if (op === 'not.in') return !x.replace(/[()]/g, '').split(',').includes(String(a)); throw new Error('filtro ' + k + '=' + v); };
function banco(u, o) {
  const q = [...new URL(u).searchParams.entries()], m = o.method || 'GET'; BD.idas.push(m); const f = BD.falha && BD.falha(m, u, o.body && JSON.parse(o.body)); if (f) return resp(f, { message: 'fora' });
  const bate = (l) => q.every(([k, v]) => { if (['order', 'limit', 'offset'].includes(k)) return true; if (k === 'or') { const c = /data_venda\.lt\.(.+?),and\(data_venda\.eq\.(.+?),order_id\.lt\.(.+?)\)/.exec(v); return l.data_venda < c[1] || (l.data_venda === c[2] && String(l.order_id) < c[3]); } return casa(l, k, v); });
  if (m === 'PATCH') { const c = JSON.parse(o.body), l = T.filter(bate); l.forEach((x) => Object.assign(x, c)); BD.gravou.push(c); return resp(200, l.map(copia)); }
  const lim = Number((q.find(([k]) => k === 'limit') || [])[1] || 1e9), r = T.filter(bate).sort((a, b) => (a.data_venda < b.data_venda ? 1 : a.data_venda > b.data_venda ? -1 : String(a.order_id) < String(b.order_id) ? 1 : -1)).slice(0, lim).map(copia); if (BD.depoisDaPagina) BD.depoisDaPagina(); return resp(200, r);
}
global.fetch = async (u, o = {}) => { u = String(u); if (u.startsWith('http://banco')) return banco(u, o); const m = o.method || 'GET', p = u.replace('https://api.mercadolibre.com', '');
  if (/^\/orders\/\d+$/.test(p)) return resp(200, { id: Number(p.split('/').pop()), buyer: { id: 3 }, order_items: [{ quantity: 1, item: { seller_sku: SKU, title: '100 Lixas' } }] });
  if (/^\/messages\//.test(p)) { if (m === 'GET') { ML_.leu++; const f = ML_.ler && ML_.ler(ML_.leu); if (f) return resp(f, {}); return resp(200, { messages: copia(conversa) }); }
    const texto = JSON.parse(o.body).text, como = /action_guide/.test(p) ? 'guia' : 'direta', j = (ML_.mandar && ML_.mandar(como, ML_.tentou.length)) || {}; ML_.tentou.push(como); if (!j.http && !j.rede || j.entregou) conversa.push({ from: { user_id: 999 }, text: texto, message_date: { created: new Date(Date.now() + 5).toISOString() } }); if (j.rede) throw new Error('socket hang up'); return resp(j.http || 201, { id: 'm' }); }
  throw new Error('rede inesperada: ' + p); };
require(aut('supabaseTracker')).configurado = () => true;
const LS = require(lix('lixasService')), graos = (l) => ({ ok: true, graos: l.filter((g) => g[1]).map(([grao, n]) => ({ grao, estoque_lixas: n, estoque_pacotes: n / 10, id_bling: Number(grao), sku: 'g' + grao })), graos_todos: l.map(([grao, n]) => ({ grao, estoque_lido: true, estoque_lixas: n, estoque_pacotes: n / 10, id_bling: Number(grao), sku: 'g' + grao })), lixas_por_kit: 100, unidades_por_pacote: 10 }); let G = graos([['80', 0], ['100', 500]]); LS.getGraosDisponiveisPorSkuACombinar = async () => G;
const ML = require(aut('mlApi')); Object.assign(ML, { getPrazoPostagem: async () => ({ order_status: 'paid', shipment_bruto: {} }) });
Object.assign(require(aut('prazoPostagem')), { calcularPrazoPostagem: () => ({ ok: true, prazo_postagem: new Date(Date.now() + 40 * 36e5).toISOString() }), calcularCorteColeta: () => ({ ok: true, corte_iso: new Date(Date.now() + 30 * 36e5).toISOString() }) });
const escada = require(aut('escada')).rotinaEscadaIndisponivel, LCP = require(aut('lixasCombinarPendentes')), H = (h) => new Date(Date.now() - h * 36e5).toISOString();
const V = (order_id, o) => Object.assign({ order_id: String(order_id), pack_id: null, sku_a_combinar: SKU, status: 'precisa_atencao_humano', bling_erro: 'auto: grao 80 indisponivel no Bling', data_venda: H(24), ia_pedido_estruturado: JSON.stringify([{ grao: '80', quantidade: 100 }]), escada_avisos: 0, escada_avisado_em: null, ia_processado_em: null, nf_emitida_em: null, processado_manual_em: null, ml_etiqueta_em: null, venda_cancelada_em: null }, o);
const mundo = (linhas, bd, ml) => { T = linhas; BD = Object.assign({ idas: [], gravou: [] }, bd); conversa = []; ML_ = Object.assign({ leu: 0, tentou: [] }, ml); }, avisos = () => conversa.length, passou = (h) => { for (const v of T) { if (v.escada_avisado_em) v.escada_avisado_em = new Date(Date.parse(v.escada_avisado_em) - h * 36e5).toISOString(); } for (const m of conversa) m.message_date.created = new Date(Date.parse(m.message_date.created) - h * 36e5).toISOString(); };

(async () => {
  /* ═ o caminho certo: reserva, manda, segue; o seguinte só no intervalo, e com o outro texto ═ */
  mundo([V(1)]); let r = await escada(); assert.deepStrictEqual([r.avisados, r.erros, avisos(), T[0].escada_avisos, T[0].status, BD.gravou[0].escada_avisos, 'status' in BD.gravou[0]], [1, 0, 1, 1, 'aguardando_resposta', 1, false], JSON.stringify(r.lista)); assert.ok(/^Oi! Sobre seu pedido de lixas: o grão g80/.test(conversa[0].text));
  r = await escada(); assert.deepStrictEqual([r.avisados, avisos()], [0, 1]); passou(20); await escada(); assert.deepStrictEqual([avisos(), T[0].escada_avisos], [2, 2]); assert.ok(/^Oi! Reforçando/.test(conversa[1].text)); mundo([V(1)]); await escada({ dryRun: true }); assert.ok(!BD.gravou.length && !avisos());

  /* ═ A179 ═ o caso da ficha: o envio aceito e a gravação depois dele falhando — o nível já estava gravado */
  mundo([V(1)], { falha: (m, u, c) => (m === 'PATCH' && c.status ? 503 : 0) }); await escada(); assert.deepStrictEqual([avisos(), T[0].escada_avisos], [1, 1]); await escada(); assert.strictEqual(avisos(), 1, 'a rodada seguinte não repete'); passou(20); await escada(); assert.deepStrictEqual(conversa.map((m) => m.text.slice(0, 7)), ['Oi! Sob', 'Oi! Ref']);
  /* sem conseguir reservar, não manda */
  mundo([V(1)], { falha: (m) => (m === 'PATCH' ? 503 : 0) }); r = await escada(); assert.deepStrictEqual([avisos(), ML_.tentou.length, r.lista[0].motivo], [0, 0, 'nao_reservei_o_aviso']);
  /* outra rodada passou na frente, ou a venda foi cancelada/emitida no meio */
  for (const c of [{ escada_avisos: 1 }, { venda_cancelada_em: H(0) }, { nf_emitida_em: H(0) }, { ml_etiqueta_em: H(0) }, { processado_manual_em: H(0) }]) { let n = 0; mundo([V(1)], { depoisDaPagina: () => { if (++n === 2) Object.assign(T[0], c); } }); r = await escada(); assert.deepStrictEqual([avisos(), r.lista[0].motivo], [0, 'a_venda_mudou'], JSON.stringify(c)); }
  { mundo([V(1, { escada_avisos: null })]); await escada(); assert.deepStrictEqual([avisos(), T[0].escada_avisos], [1, 1], 'a coluna vazia vale zero'); }
  /* o ML recusou: nada saiu — tenta o outro caminho; recusou os dois: devolve o nível e tenta na próxima */
  mundo([V(1)], {}, { mandar: (c) => (c === 'direta' ? { http: 403 } : null) }); r = await escada(); assert.deepStrictEqual([ML_.tentou, avisos(), r.avisados], [['direta', 'guia'], 1, 1]);
  mundo([V(1)], {}, { mandar: () => ({ http: 400 }) }); r = await escada(); assert.deepStrictEqual([ML_.tentou.length, r.lista[0].motivo, T[0].escada_avisos, T[0].escada_avisado_em, T[0].status], [2, 'falha_envio_aviso', 0, null, 'precisa_atencao_humano']); ML_.mandar = null; await escada(); assert.deepStrictEqual([avisos(), T[0].escada_avisos], [1, 1]);
  /* a resposta se perdeu: não manda pelo outro caminho. Entregue: acha na conversa. Não entregue: a próxima rodada manda, uma vez */
  for (const j of [{ rede: 1 }, { http: 503 }, { http: 408 }]) {
    mundo([V(1)], {}, { mandar: (c, n) => (n ? null : Object.assign({ entregou: 1 }, j)) }); r = await escada(); assert.deepStrictEqual([ML_.tentou.length, avisos(), r.avisados, T[0].escada_avisos], [1, 1, 1, 1], JSON.stringify(j)); await escada(); assert.strictEqual(avisos(), 1);
    mundo([V(1)], {}, { mandar: (c, n) => (n ? null : j) }); r = await escada(); assert.deepStrictEqual([ML_.tentou.length, avisos(), r.lista[0].motivo, T[0].escada_avisos], [1, 0, 'aviso_incerto', 0]); await escada(); assert.deepStrictEqual([avisos(), T[0].escada_avisos], [1, 1]);
    /* entregue, e a conversa fora do ar na hora de conferir: a próxima rodada lê e vê que já saiu */
    mundo([V(1)], {}, { mandar: (c, n) => (n ? null : Object.assign({ entregou: 1 }, j)), ler: (n) => (n === 2 ? 500 : 0) }); r = await escada(); assert.strictEqual(r.lista[0].motivo, 'aviso_incerto'); r = await escada(); assert.deepStrictEqual([ML_.tentou.length, avisos(), T[0].escada_avisos, T[0].status, r.avisados], [1, 1, 1, 'aguardando_resposta', 1]);
  }
  /* não leu a conversa antes: não manda agora */
  mundo([V(1)], {}, { ler: () => 500 }); r = await escada(); assert.deepStrictEqual([ML_.tentou.length, r.lista[0].motivo, T[0].escada_avisos], [0, 'falha_envio_aviso', 0]);
  /* o aviso de troca só tem uma chance: sem ler a conversa, manda; já estando lá, não repete */
  { const { mandarUmaVez } = require(aut('avisoUmaVez')), m = { ml: ML, orderId: '1', texto: 'Olá! O grão g80 estava sem estoque e não recebemos sua escolha a tempo.' }; mundo([], {}, { ler: () => 500 }); assert.deepStrictEqual([(await mandarUmaVez(Object.assign({ naDuvidaManda: true }, m))).ok, (await mandarUmaVez(m)).ok, avisos()], [true, false, 1]); ML_.ler = null; assert.deepStrictEqual([await mandarUmaVez(m), avisos()], [{ ok: true, jaEstava: true }, 1]); assert.deepStrictEqual([await mandarUmaVez(Object.assign({ desde: Date.now() + 6e4 }, m)), avisos()], [{ ok: true }, 2], 'o de antes do último aviso não conta'); }

  /* Codex, no PR #2423: o cliente copiou o nosso texto na resposta dele — o aviso ainda não saiu. Vindo da loja, no formato antigo do campo, saiu */
  const copiou = (de) => Object.assign({ text: 'Oi! Sobre seu pedido de lixas: o grão g80 está sem estoque? quero o 100', message_date: { created: H(1) } }, de);
  mundo([V(1)]); conversa.push(copiou({ from: { user_id: 3 } })); r = await escada(); assert.deepStrictEqual([ML_.tentou.length, r.avisados, T[0].escada_avisos], [1, 1, 1], 'o texto é do cliente');
  mundo([V(1)]); conversa.push(copiou({ from_user_id: '999' })); r = await escada(); assert.deepStrictEqual([ML_.tentou.length, r.avisados], [0, 1], 'o texto é da loja'); mundo([V(1)]); conversa.push(copiou({})); await escada(); assert.strictEqual(ML_.tentou.length, 1, 'sem remetente não é prova');
  { const tm = require(aut('mlTokenManager')), era = tm.getUserId; delete require.cache[require.resolve(aut('avisoUmaVez'))]; tm.getUserId = () => null; mundo([]); const A2 = require(aut('avisoUmaVez')); assert.strictEqual(await A2.jaMandou({ ml: ML, orderId: '1', assinatura: 'Oi' }), null, 'sem saber quem é a loja, não sabe se mandou'); tm.getUserId = era; }

  /* ═ A180 ═ a venda 101, atrás de cem sem problema de grão; e uma que entra no meio da leitura */
  const outras = (n, st) => Array.from({ length: n }, (_, i) => V(5000 + i, { data_venda: H(1 + i / 100), bling_erro: 'outro', status: st || 'precisa_atencao_humano' }));
  for (const st of ['precisa_atencao_humano', 'aguardando_resposta']) { let n = 0; mundo([...outras(100, st), V(7, { data_venda: H(48), status: st })], { depoisDaPagina: () => { if (++n < 3) T.push(V(9000 + n, { data_venda: H(0), bling_erro: 'outro', status: st })); } }); r = await escada(); assert.deepStrictEqual([r.verificados, avisos(), r.lista.map((x) => x.order_id), r.leitura_incompleta], [1, 1, ['7'], undefined], st); }
  mundo([...outras(250), V(7, { data_venda: H(48) })].map((v) => Object.assign(v, v.order_id === '7' ? {} : { data_venda: H(3) }))); const l = await LCP.listarTodas({ dias: 30, status: 'precisa_atencao_humano' }); assert.deepStrictEqual([l.data.length, l.completa, new Set(l.data.map((v) => v.order_id)).size], [251, true, 251], 'com a mesma hora em todas');
  /* a lista que não veio é dita; a outra segue */
  mundo([V(1), V(2, { status: 'aguardando_resposta' })], { falha: (m, u) => (m === 'GET' && /precisa_atencao/.test(u) ? 503 : 0) }); r = await escada(); assert.deepStrictEqual([r.verificados, r.lista[0].order_id, r.erros, r.leitura_incompleta], [1, '2', 1, ['nao li a lista precisa_atencao_humano (503)']]);
  { let n = 0; mundo([...outras(150), V(7, { data_venda: H(0.5) })], { falha: (m, u) => (m === 'GET' && /precisa_atencao/.test(u) && ++n === 2 ? 500 : 0) }); r = await escada(); assert.deepStrictEqual([r.verificados, r.leitura_incompleta.length], [1, 1], 'caiu na segunda página: trata o que leu e diz'); }
  { const antes = LCP.listarPendentes, cheia = outras(100); LCP.listarPendentes = async () => ({ ok: true, data: cheia }); assert.ok(/repetiu a mesma pagina/.test((await LCP.listarTodas({ dias: 1, status: 'x' })).erro)); let k = 0; LCP.listarPendentes = async () => ({ ok: true, data: [V(++k), V(++k)] }); assert.ok(/passou de 6 vendas/.test((await LCP.listarTodas({ dias: 1, status: 'x', pagina: 2, maxPaginas: 3 })).erro)); LCP.listarPendentes = async () => { throw new Error('caiu'); }; assert.deepStrictEqual(await LCP.listarTodas({ dias: 1, status: 'x' }), { data: [], completa: false, erro: 'nao li a lista x (caiu)' }); LCP.listarPendentes = antes; }

  /* ═ A173 na auto-emissão ═ duas linhas do g80, 60 + 60, com 100 em estoque */
  { mundo([V(5, { status: 'cliente_confirmou_pedido', bling_erro: null })]); G = graos([['80', 100]]); const linhas = [{ grao: '80', quantidade: 60 }, { grao: '80', quantidade: 40 }], emite = (q, g) => require(aut('fluxos')).processarAutoEmissao({ lcp: LCP, orderId: '5', venda: copia(T[0]), iaResult: { categoria: 'claro', confianca: 99, pedido_estruturado: q }, graosResult: Object.assign(g, { lixas_por_kit: q.reduce((s, x) => s + x.quantidade, 0) }) });
    Object.assign(ML, { getOrderStatusResumo: async () => ({ ok: true, status: 'paid' }), getEnvioResumo: async () => ({ ok: true, temEtiqueta: false }) }); r = await emite([{ grao: '80', quantidade: 60 }, { grao: 80, quantidade: 60 }], graos([['80', 100]])); assert.ok(r.motivo === 'estoque_insuficiente' && /grao 80 \(tem 100, pediu 120\)/.test(T[0].bling_erro), JSON.stringify([r, T[0].bling_erro]));
    const bp = require(lix('blingPedidos')); bp.buscarPedidoPorOrderId = async () => ({ ok: false, erro: 'chegou no Bling' }); r = await emite(linhas, graos([['80', 100]])); assert.notStrictEqual(r.motivo, 'estoque_insuficiente', JSON.stringify(r)); }
  console.log('✓ lixas a combinar: o aviso da escada sai uma vez, com a prova na conversa, e ela vê todas as vendas travadas');
  process.exit(0);
})().catch((e) => { process.exitCode = 1; console.error(e); process.exit(1); });
