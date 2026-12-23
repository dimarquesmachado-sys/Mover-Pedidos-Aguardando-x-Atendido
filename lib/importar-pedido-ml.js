'use strict';
// ──────────────────────────────────────────────────────────────────────
// TESTE — importar pedido do ML criando o pedido de venda via API v3.
//
//   GET /debug/teste-importar/:numeroML              → DRY-RUN (só mostra, NÃO cria)
//   GET /debug/teste-importar/:numeroML?confirmar=1  → cria de verdade
//
// v2: detecta PF/PJ pelo documento, busca produto por código + pesquisa
//     (com diagnóstico), e devolve o endereço cru pra diagnosticar.
// ──────────────────────────────────────────────────────────────────────
/* ─────────────────────────────────────────────────────────────────────────────
   25/10/2026 — PEÇA ÚNICA (era girassol/importarPedido.js, só da Girassol). O canário usa pra RECOLOCAR no Bling a venda
   do ML que não chegou (até 5, uma por vez, reconferindo antes — lib/canario-conserto). A AMB e a GOOD não tinham:
   lá o conserto só avisava. criarImportadorMl(o) — tudo que é da empresa vem de fora:
     o.rotulo, o.tokenManager (Bling), o.mlTokenManager (ML), o.nfBlingApi (o intermediador da NF dela),
     o.envMeLojaIds (a variável do canal do ML no Bling dela), o.rotaDescobrir (a rota /descobrir-ids dela), o.fetch?
   ───────────────────────────────────────────────────────────────────────────── */

function criarImportadorMl(o) {
  if (!o || !o.rotulo || !o.tokenManager || !o.mlTokenManager || !o.nfBlingApi || typeof o.nfBlingApi.intermediador !== 'function' || !o.envMeLojaIds) {
    throw new Error('lib/importar-pedido-ml: falta peça da empresa (rotulo, tokenManager, mlTokenManager, nfBlingApi.intermediador, envMeLojaIds)');
  }
  const fetch = o.fetch || require('node-fetch');
  const { garantirToken }   = o.tokenManager;
  const { garantirTokenML } = o.mlTokenManager;

  const BLING_API = 'https://api.bling.com.br/Api/v3';
  const ML_API    = 'https://api.mercadolibre.com';

  /* 16/09 — este padrão é o id da PRÓPRIA Girassol, então nunca foi contaminação cruzada como
     o do bling-api (que era o da AMB). Mesmo assim vira env obrigatória: id de canal cravado em
     código é dado de conta dentro de lógica, e a env já existe e está certa em produção — a
     rota /descobrir-ids provou o canal contra a conta do ML. */
  /* 16/09 — o padrão aqui era o id da PRÓPRIA Girassol, então nunca foi contaminação cruzada
     como o do bling-api (que era o da AMB). Mesmo assim o id sai do código: é dado de conta
     dentro de lógica.
     Mas a checagem NÃO pode lançar na carga do módulo — isso derruba o boot pelo require, e o
     servidor inteiro cai porque UMA empresa não declarou o canal. Quem usa é que exige. */
  const LOJA_ID = (() => {
    const n = parseInt(String(process.env[o.envMeLojaIds] || '').trim().split(',')[0], 10);
    return (n && !isNaN(n)) ? n : null;
  })();
  function lojaIdObrigatorio() {
    if (!LOJA_ID) {
      throw new Error('[' + o.rotulo + ' importarPedido] falta ' + o.envMeLojaIds + ' — rode ' +
        (o.rotaDescobrir || '/descobrir-ids') + ' (prova o canal contra a conta do ML) e cole o valor no Render');
    }
    return LOJA_ID;
  }
  /* 25/10: o intermediador é EXATAMENTE o da NF desta empresa (o nfBlingApi dela: a variável e o padrão próprios —
     MAGAZINEGIRASSOL, AMBTOTAL, GIMPO) — nunca o da Girassol emprestado pra outra */
  const _inter = o.nfBlingApi.intermediador();
  const INTERMEDIADOR_CNPJ = _inter.cnpj;
  const INTERMEDIADOR_NOME = _inter.nome;

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ── helpers de fetch ──────────────────────────────────────────────────
  async function mlGet(mlToken, path, extraHeaders = {}) {
    const resp = await fetch(`${ML_API}${path}`, {
      headers: { Authorization: `Bearer ${mlToken}`, ...extraHeaders }
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, data };
  }

  /* 22/12 (Codex A085): as chamadas ao Bling daqui (procurar produto e contato, criar contato e pedido) saíam direto —
     consumo na conta da empresa sem contar no porteiro e sem avisar o 429. Agora cada uma pede a vez, como as do fiscal
     (lib/fiscal/porteiro-fiscal: mesma classe do F1 — é pedido do galpão que não chegou; nunca segura mais de 20 s e,
     com o porteiro fora do ar, segue). */
  const _porteiro = require('./fiscal/porteiro-fiscal').criarPorteiroFiscal(o.rotulo, { servico: String(o.rotulo).toLowerCase() + '.importar-pedido' });
  async function blingGet(token, path) {
    const resp = await _porteiro.chamar(() => fetch(`${BLING_API}${path}`, {
      headers: { Authorization: `Bearer ${token}` }
    }));
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, data };
  }

  // ── ML: order (+ pack) ────────────────────────────────────────────────
  async function buscarOrder(mlToken, numeroML) {
    const { status, data } = await mlGet(mlToken, `/orders/${numeroML}`);
    if (status !== 200) {
      throw new Error(`ML /orders/${numeroML} HTTP ${status}: ${JSON.stringify(data).slice(0, 200)}`);
    }
    return data;
  }

  async function coletarItensML(mlToken, order) {
    const orders = [order];
    if (order.pack_id) {
      const { status, data } = await mlGet(mlToken, `/packs/${order.pack_id}`);
      if (status === 200 && Array.isArray(data.orders)) {
        const outros = data.orders
          .map(o => String(o.id))
          .filter(id => id && id !== String(order.id));
        for (const id of outros) {
          try { orders.push(await buscarOrder(mlToken, id)); } catch (e) { /* ignora */ }
          await sleep(300);
        }
      }
    }
    const itens = [];
    for (const o of orders) {
      for (const oi of (o.order_items || [])) {
        itens.push({
          sku:        oi.item?.seller_sku || oi.item?.seller_custom_field || null,
          mlb:        oi.item?.id || null,
          titulo:     oi.item?.title || '',
          quantidade: oi.quantity || 1,
          valor:      oi.unit_price || 0
        });
      }
    }
    return { itens, ordersIds: orders.map(o => String(o.id)), ehPack: !!order.pack_id };
  }

  // ── ML: cobrança (nome + documento) ───────────────────────────────────
  async function buscarBilling(mlToken, numeroML) {
    const { status, data } = await mlGet(mlToken, `/orders/${numeroML}/billing_info`, { 'x-version': '2' });
    if (status !== 200) return { doc: null, nome: null };
    const bi = data?.buyer?.billing_info || data?.billing_info || data || {};
    const ids = bi.identification || bi.doc || {};
    const doc = (bi.doc_number || ids.number || '').toString().replace(/\D/g, '') || null;
    const nome = [bi.first_name || bi.name || bi.business_name, bi.last_name].filter(Boolean).join(' ').trim() || null;
    return { doc, nome };
  }

  // ── ML: endereço de entrega (do shipment) ─────────────────────────────
  async function buscarEndereco(mlToken, shipmentId) {
    if (!shipmentId) return { parsed: null, raw: null };
    const { status, data } = await mlGet(mlToken, `/shipments/${shipmentId}`, { 'x-format-new': 'true' });
    if (status !== 200) return { parsed: null, raw: { status } };
    const r = data?.receiver_address || {};
    const parsed = {
      nome:        data?.receiver_name || r.receiver_name || '',
      endereco:    r.street_name || r.address_line || '',
      numero:      (r.street_number || r.number || 'SN').toString(),
      complemento: r.comment || '',
      bairro:      r.neighborhood?.name || r.neighborhood || '',
      municipio:   r.city?.name || r.city || '',
      uf:          (r.state?.id || r.state?.name || '').toString().replace('BR-', ''),
      cep:         (r.zip_code || '').toString().replace(/\D/g, '')
    };
    return { parsed, raw: r };
  }

  // ── Bling: produto por SKU (com diagnóstico) ──────────────────────────
  async function buscarProdutoPorSku(token, sku) {
    if (!sku) return { prod: null, diag: 'item sem SKU no ML' };

    // 1) match por código
    let r = await blingGet(token, `/produtos?codigo=${encodeURIComponent(sku)}&limite=5`);
    const stCod = r.status;
    let lista = r.status === 200 ? (r.data.data || []) : [];
    let achado = lista.find(p => String(p.codigo) === String(sku)) || lista[0];
    if (achado) {
      return { prod: { id: achado.id, unidade: achado.unidade || 'UN', nome: achado.nome },
               diag: `OK via codigo= (codigo no Bling: "${achado.codigo}")` };
    }

    // 2) fallback: pesquisa (código + nome)
    r = await blingGet(token, `/produtos?pesquisa=${encodeURIComponent(sku)}&limite=5`);
    const stPesq = r.status;
    lista = r.status === 200 ? (r.data.data || []) : [];
    achado = lista.find(p => String(p.codigo) === String(sku));
    if (achado) {
      return { prod: { id: achado.id, unidade: achado.unidade || 'UN', nome: achado.nome },
               diag: `OK via pesquisa= (codigo no Bling: "${achado.codigo}")` };
    }

    // 3) nada — devolve candidatos + STATUS HTTP (pra detectar falta de escopo)
    const erroCorpo = r.status !== 200 ? ` | corpo: ${JSON.stringify(r.data).slice(0, 200)}` : '';
    const cand = lista.slice(0, 3).map(p => `${p.codigo}="${(p.nome || '').slice(0, 30)}"`).join(' | ') || '(nenhum)';
    return { prod: null, diag: `NAO achou. HTTP codigo=${stCod} pesquisa=${stPesq} | candidatos: ${cand}${erroCorpo}` };
  }

  // ── Bling: achar contato (read) ───────────────────────────────────────
  async function acharContato(token, doc, nome) {
    const termo = doc || nome;
    if (!termo) return null;
    const { status, data } = await blingGet(token, `/contatos?pesquisa=${encodeURIComponent(termo)}&limite=1`);
    if (status !== 200) return null;
    const c = (data.data || [])[0];
    return c ? { id: c.id, nome: c.nome } : null;
  }

  // ── Bling: criar contato (write) — detecta PF/PJ ──────────────────────
  async function criarContato(token, { nome, doc }) {
    const numeros = (doc || '').replace(/\D/g, '');
    const tipo = numeros.length === 14 ? 'J' : 'F';
    const payload = { nome: nome || 'Cliente Mercado Livre', tipo };
    if (numeros) payload.numeroDocumento = numeros;
    const resp = await _porteiro.chamar(() => fetch(`${BLING_API}/contatos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }));
    const data = await resp.json().catch(() => ({}));
    if (resp.status < 200 || resp.status >= 300) {
      throw new Error(`Bling criar contato HTTP ${resp.status}: ${JSON.stringify(data).slice(0, 250)}`);
    }
    return { id: data?.data?.id, criado: true, tipo };
  }

  // ── Bling: criar pedido (write) ───────────────────────────────────────
  async function criarPedido(token, payload) {
    const resp = await _porteiro.chamar(() => fetch(`${BLING_API}/pedidos/vendas`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }));
    const data = await resp.json().catch(() => ({}));
    if (resp.status < 200 || resp.status >= 300) {
      throw new Error(`Bling POST /pedidos/vendas HTTP ${resp.status}: ${JSON.stringify(data).slice(0, 400)}`);
    }
    return data?.data || data;
  }

  // ── Fluxo principal ───────────────────────────────────────────────────
  async function testarImportarPedido(numeroML, confirmar = false) {
    /* Codex #485 (P2): a checagem do canal ficava lá embaixo, ao montar o pedido — depois de
       criarContato() já ter ESCRITO um contato no Bling. Falhar depois de escrever deixa lixo
       na conta do dono, e o reparo automático do canário chama isto sozinho. Confere antes de
       tocar em qualquer coisa. */
    lojaIdObrigatorio();

    const log = [];
    const blingToken = await garantirToken();
    const mlToken    = await garantirTokenML();

    // diagnóstico de escopo: o app do Mover-Pedidos enxerga /produtos?
    const _scopeResp = await blingGet(blingToken, `/produtos?limite=1`);
    const checkProdutos = { httpStatus: _scopeResp.status, corpo: _scopeResp.status !== 200 ? JSON.stringify(_scopeResp.data).slice(0,250) : 'OK (200) — escopo Produtos presente' };

    const order = await buscarOrder(mlToken, numeroML);
    const { itens: itensML, ordersIds, ehPack } = await coletarItensML(mlToken, order);
    log.push(`ML order ${numeroML} | pack=${ehPack} | orders=${ordersIds.join(',')} | itens=${itensML.length}`);

    const billing  = await buscarBilling(mlToken, numeroML);
    const shipId   = order?.shipping?.id || null;
    const endereco = await buscarEndereco(mlToken, shipId);
    const nomeCliente = billing.nome || endereco.parsed?.nome || order?.buyer?.nickname || 'Cliente Mercado Livre';
    const tipoCliente = (billing.doc || '').length === 14 ? 'PJ' : 'PF';

    // mapeia itens por SKU
    const itensBling = [];
    const mapeamento = [];
    for (const it of itensML) {
      const { prod, diag } = await buscarProdutoPorSku(blingToken, it.sku);
      if (prod) {
        itensBling.push({ codigo: it.sku, descricao: it.titulo, unidade: prod.unidade,
                          quantidade: it.quantidade, valor: it.valor, produto: { id: prod.id } });
        mapeamento.push({ sku: it.sku, mlb: it.mlb, produtoId: prod.id, ok: true, diag });
      } else {
        itensBling.push({ descricao: it.titulo || `Item ML ${it.mlb || ''}`, unidade: 'UN',
                          quantidade: it.quantidade, valor: it.valor });
        mapeamento.push({ sku: it.sku, mlb: it.mlb, produtoId: null, ok: false, diag });
      }
    }

    // contato — só lê no dry-run; cria no confirmar
    let contato = await acharContato(blingToken, billing.doc, nomeCliente);
    let contatoStatus;
    if (contato) {
      contatoStatus = `encontrado id=${contato.id} (${contato.nome})`;
    } else if (confirmar) {
      contato = await criarContato(blingToken, { nome: nomeCliente, doc: billing.doc });
      contatoStatus = `CRIADO id=${contato.id} tipo=${contato.tipo}`;
    } else {
      contatoStatus = `NAO existe — seria criado: { nome:"${nomeCliente}", doc:"${billing.doc || '—'}", tipo:${tipoCliente} }`;
    }

    // monta payload
    const dataPedido = (order.date_created || new Date().toISOString()).split('T')[0];
    const payload = {
      numeroLoja: String(numeroML),
      data: dataPedido,
      loja: { id: lojaIdObrigatorio() },
      contato: contato ? { id: contato.id } : undefined,
      itens: itensBling,
      intermediador: { cnpj: INTERMEDIADOR_CNPJ, nomeUsuario: INTERMEDIADOR_NOME },
      observacoes: `[TESTE API] No Pedido na Loja: ${numeroML}` + (ehPack ? ` | pack: ${ordersIds.join(',')}` : '')
    };
    if (endereco.parsed) {
      payload.transporte = { fretePorConta: 0, frete: 0, etiqueta: {
        nome: endereco.parsed.nome || nomeCliente, endereco: endereco.parsed.endereco,
        numero: endereco.parsed.numero, complemento: endereco.parsed.complemento,
        bairro: endereco.parsed.bairro, municipio: endereco.parsed.municipio,
        uf: endereco.parsed.uf, cep: endereco.parsed.cep
      } };
    }

    if (!confirmar) {
      return {
        modo: 'DRY-RUN (nada foi gravado)',
        numeroML, ehPack, ordersIds, tipoCliente,
        contato: contatoStatus,
        mapeamentoItens: mapeamento,
        cobrancaML: { nome: billing.nome, doc: billing.doc },
        enderecoCru: endereco.raw,
        checkProdutos,
        payloadQueSeriaEnviado: payload,
        log,
        proximo: 'Se o mapeamento estiver certo, rode com ?confirmar=1 para criar'
      };
    }

    if (!payload.contato) throw new Error('Sem contato.id — nao da pra criar o pedido');
    const criado = await criarPedido(blingToken, payload);
    return {
      modo: 'CRIADO',
      numeroML,
      pedidoCriado: { id: criado.id, numero: criado.numero, numeroLoja: criado.numeroLoja },
      contato: contatoStatus,
      mapeamentoItens: mapeamento,
      log,
      proximo: `Abra o vendas.lojas.virtuais.php e veja se o pedido ${numeroML} virou "Ja importado" ou continuou idImportado=0`
    };
  }

  return { testarImportarPedido };
}

module.exports = { criarImportadorMl };
