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
   25/12/2026 (auditoria do Codex A045 a A048) — SÓ CRIA O QUE CONFIRMOU. Quem chama é o canário, sozinho, de madrugada: um pedido
   criado errado baixa o estoque de outro produto, sai com meio carrinho, no nome de outro cliente ou sem endereço. Antes de escrever
   qualquer coisa no Bling, tudo é lido e conferido: o carrinho inteiro (todas as ordens lidas, pagas, com quantidade e preço), cada SKU
   num produto só e com o código igual, o CPF/CNPJ da cobrança (e o contato com ESSE documento) e o endereço de entrega. Faltou ou não
   deu pra saber qualquer um: nada é escrito, e o erro diz o que faltou (`impedimentos`) — a venda fica no aviso do canário.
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

  /* leitura com até 3 tentativas: 429, 5xx e queda de rede não respondem nada (status 0 = não respondeu) */
  async function lerDeNovo(ler) {
    let r = { status: 0, data: {} };
    for (let t = 0; t < 3; t++) {
      if (t) await sleep(1500 * t);
      try { r = await ler(); } catch (e) { r = { status: 0, data: {} }; }
      if (r.status && r.status !== 429 && r.status < 500) return r;
    }
    return r;
  }
  const lerMl = (mlToken, path, h) => lerDeNovo(() => mlGet(mlToken, path, h));
  const lerBling = (token, path) => lerDeNovo(() => blingGet(token, path));
  const listaDe = (r) => (r.status === 200 && r.data && Array.isArray(r.data.data) ? r.data.data : null);   /* null = não deu pra ler (≠ lista vazia) */
  const digitos = (v) => String(v == null ? '' : v).replace(/\D/g, '');

  // ── ML: order (+ pack) ────────────────────────────────────────────────
  async function buscarOrder(mlToken, numeroML) {
    const { status, data } = await lerMl(mlToken, `/orders/${numeroML}`);
    if (status !== 200) {
      throw new Error(`ML /orders/${numeroML} HTTP ${status}: ${JSON.stringify(data).slice(0, 200)}`);
    }
    if (String(data && data.id) !== String(numeroML)) throw new Error(`ML /orders/${numeroML}: a resposta não é desta venda`);
    return data;
  }

  /* o carrinho INTEIRO ou nada (A046): ordem irmã que não deu pra ler não some calada. Irmã cancelada é resposta certa: fica de fora */
  async function coletarItensML(mlToken, order, impedimentos) {
    const orders = [order];
    if (order.pack_id) {
      const { status, data } = await lerMl(mlToken, `/packs/${order.pack_id}`);
      const ids = status === 200 && Array.isArray(data.orders) ? data.orders.map(o => (o && o.id != null ? String(o.id) : '')) : [];
      if (!ids.includes(String(order.id)) || ids.some(id => !id)) impedimentos.push(`não consegui ler o carrinho inteiro no ML (pacote ${order.pack_id}, HTTP ${status})`);
      for (const id of Array.from(new Set(ids)).filter(id => id && id !== String(order.id))) {
        try { orders.push(await buscarOrder(mlToken, id)); }
        catch (e) { impedimentos.push(`não consegui ler a venda ${id} do mesmo carrinho`); }
        await sleep(300);
      }
    }
    const itens = [], usadas = [];
    for (const o of orders) {
      const st = String(o.status || '');
      if (st === 'cancelled' && o !== order) continue;
      if (st !== 'paid') { impedimentos.push(`a venda ${o.id} não está paga no ML (${st || 'sem situação'})`); continue; }
      usadas.push(String(o.id));
      const linhas = Array.isArray(o.order_items) ? o.order_items : [];
      if (!linhas.length) impedimentos.push(`a venda ${o.id} veio sem itens do ML`);
      for (const oi of linhas) {
        const it = (oi && oi.item) || {}, qtd = oi && oi.quantity, valor = oi && oi.unit_price;
        const sku = it.seller_sku || it.seller_custom_field || null;
        if (!Number.isInteger(qtd) || qtd <= 0) impedimentos.push(`o item ${sku || it.id || '?'} veio sem quantidade`);
        if (typeof valor !== 'number' || !isFinite(valor) || valor <= 0) impedimentos.push(`o item ${sku || it.id || '?'} veio sem preço`);
        itens.push({ sku, mlb: it.id || null, titulo: it.title || '', quantidade: qtd, valor });
      }
    }
    return { itens, ordersIds: usadas, ehPack: !!order.pack_id };
  }

  // ── ML: cobrança (nome + documento) ───────────────────────────────────
  async function buscarBilling(mlToken, numeroML) {
    const { status, data } = await lerMl(mlToken, `/orders/${numeroML}/billing_info`, { 'x-version': '2' });
    if (status !== 200) return { doc: null, nome: null, status };
    const bi = data?.buyer?.billing_info || data?.billing_info || data || {};
    const ids = bi.identification || bi.doc || {};
    const doc = digitos(bi.doc_number || ids.number) || null;
    const nome = [bi.first_name || bi.name || bi.business_name, bi.last_name].filter(Boolean).join(' ').trim() || null;
    return { doc, nome, status };
  }

  // ── ML: endereço de entrega (do shipment) ─────────────────────────────
  /* A048: o ML manda o endereço em `receiver_address` ou, no formato novo, em `destination.shipping_address` — o mesmo leitor do
     conserto da NF (lib/fiscal/nf-conserto-endereco). Dado mascarado ("XXXXXXX") é a falta dele. */
  async function buscarEndereco(mlToken, shipmentId, impedimentos) {
    if (!shipmentId) { impedimentos.push('a venda não tem envio no ML (sem endereço de entrega)'); return { parsed: null, raw: null }; }
    const E = require('./fiscal/nf-conserto-endereco');
    const { status, data } = await lerMl(mlToken, `/shipments/${shipmentId}`, { 'x-format-new': 'true' });
    if (status !== 200) { impedimentos.push(`não consegui ler o envio no ML (HTTP ${status})`); return { parsed: null, raw: { status } }; }
    const e = E.enderecoDoML(data);
    const falta = !e ? ['endereço'] : [['rua', E.mascarado(e.endereco)], ['cidade', E.mascarado(e.municipio)], ['UF', !/^[A-Z]{2}$/.test(e.uf)], ['CEP', !/^\d{8}$/.test(e.cep)]].filter(x => x[1]).map(x => x[0]);
    if (falta.length) impedimentos.push('o endereço de entrega veio incompleto do ML (falta: ' + falta.join(', ') + ')');
    return { parsed: e ? Object.assign({ nome: E.nomeDoRecebedorNoML(data) }, e) : null, raw: (data && (data.receiver_address || (data.destination && data.destination.shipping_address))) || null };
  }

  // ── Bling: produto por SKU (com diagnóstico) ──────────────────────────
  /* A045: só vale o produto com o código IGUAL e um só — a 1ª linha de uma resposta que ignorou o filtro é o produto de outro */
  async function buscarProdutoPorSku(token, sku) {
    if (!sku) return { prod: null, diag: 'item sem SKU no ML' };
    const status = {};
    let vistos = [];
    for (const via of ['codigo', 'pesquisa']) {
      const r = await lerBling(token, `/produtos?${via}=${encodeURIComponent(sku)}&limite=100`);
      const lista = listaDe(r);
      status[via] = r.status;
      if (!lista) return { prod: null, diag: `não consegui procurar o produto no Bling (${via}=, HTTP ${r.status}${r.status === 200 ? ' sem lista' : ''})` };
      const iguais = lista.filter(p => p && p.id && String(p.codigo == null ? '' : p.codigo).trim() === String(sku).trim());
      const ids = Array.from(new Set(iguais.map(p => String(p.id))));
      if (ids.length > 1) return { prod: null, diag: `${ids.length} produtos no Bling com o mesmo código` };
      if (ids.length === 1) {
        const p = iguais[0];
        return { prod: { id: p.id, unidade: p.unidade || 'UN', nome: p.nome }, diag: `OK via ${via}= (codigo no Bling: "${p.codigo}")` };
      }
      vistos = lista;
    }
    const cand = vistos.slice(0, 3).map(p => `${p && p.codigo}="${((p && p.nome) || '').slice(0, 30)}"`).join(' | ') || '(nenhum)';
    return { prod: null, diag: `NAO achou no Bling | candidatos: ${cand}` };
  }

  // ── Bling: achar contato (read) ───────────────────────────────────────
  /* A047: o contato é o do DOCUMENTO da cobrança — nunca o 1º da busca, nem por nome. { contato } · { contato: null } (lido, não existe:
     pode criar) · { erro } (não deu pra saber: nem usa, nem cria outro) */
  async function acharContato(token, doc) {
    const r = await lerBling(token, `/contatos?pesquisa=${encodeURIComponent(doc)}&limite=100`);
    const lista = listaDe(r);
    if (!lista) return { erro: `não consegui procurar o cliente no Bling (HTTP ${r.status})` };
    const semDoc = [];
    for (const c of lista) {
      if (!c || !c.id) continue;
      if (digitos(c.numeroDocumento) === doc) return { contato: { id: c.id, nome: c.nome } };
      if (!digitos(c.numeroDocumento)) semDoc.push(c);
    }
    /* a lista pode não trazer o documento: abre o cadastro (até 5) antes de dizer que não existe */
    for (const c of semDoc.slice(0, 5)) {
      const d = await lerBling(token, `/contatos/${encodeURIComponent(c.id)}`);
      const x = d.status === 200 && d.data && d.data.data;
      if (!x) return { erro: `não consegui abrir o cadastro de um cliente no Bling (HTTP ${d.status})` };
      if (digitos(x.numeroDocumento) === doc) return { contato: { id: c.id, nome: c.nome } };
    }
    if (semDoc.length > 5 || lista.length >= 100) return { erro: 'a busca do cliente no Bling voltou com cadastros demais pra confirmar' };
    return { contato: null };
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
    /* 25/12 (Codex A044, #1883): só a recusa explícita do Bling (4xx, menos o 408) diz que nada foi criado — `recusado` */
    const resp = await _porteiro.chamar(() => fetch(`${BLING_API}/pedidos/vendas`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }));
    const data = await resp.json().catch(() => ({}));
    if (resp.status < 200 || resp.status >= 300) {
      throw Object.assign(new Error(`Bling POST /pedidos/vendas HTTP ${resp.status}: ${JSON.stringify(data).slice(0, 400)}`), { recusado: resp.status >= 400 && resp.status < 500 && resp.status !== 408 });
    }
    return data?.data || data;
  }

  // ── Fluxo principal ───────────────────────────────────────────────────
  /* todo erro sai dizendo se o pedido PODE ter sido criado. `nadaEscrito` só em dois casos certos: o envio nem saiu, ou o Bling recusou.
     Depois que saiu, qualquer outro erro (rede, 5xx, resposta estranha, defeito daqui) é "pode ter criado" */
  async function testarImportarPedido(numeroML, confirmar = false) {
    const passo = { enviou: false };
    try { return await _importar(numeroML, confirmar, passo); }
    catch (e0) {
      const e = e0 && typeof e0 === 'object' ? e0 : new Error(String(e0));
      e.nadaEscrito = !passo.enviou || e.recusado === true;
      throw e;
    }
  }
  async function _importar(numeroML, confirmar, passo) {
    /* Codex #485 (P2): a checagem do canal ficava lá embaixo, ao montar o pedido — depois de
       criarContato() já ter ESCRITO um contato no Bling. Falhar depois de escrever deixa lixo
       na conta do dono, e o reparo automático do canário chama isto sozinho. Confere antes de
       tocar em qualquer coisa. */
    lojaIdObrigatorio();

    const log = [], impedimentos = [];
    const blingToken = await garantirToken();
    const mlToken    = await garantirTokenML();

    // diagnóstico de escopo: o app do Mover-Pedidos enxerga /produtos?
    const _scopeResp = await blingGet(blingToken, `/produtos?limite=1`);
    const checkProdutos = { httpStatus: _scopeResp.status, corpo: _scopeResp.status !== 200 ? JSON.stringify(_scopeResp.data).slice(0,250) : 'OK (200) — escopo Produtos presente' };

    const order = await buscarOrder(mlToken, numeroML);
    const { itens: itensML, ordersIds, ehPack } = await coletarItensML(mlToken, order, impedimentos);
    log.push(`ML order ${numeroML} | pack=${ehPack} | orders=${ordersIds.join(',')} | itens=${itensML.length}`);

    const billing  = await buscarBilling(mlToken, numeroML);
    const shipId   = order?.shipping?.id || null;
    const endereco = await buscarEndereco(mlToken, shipId, impedimentos);
    const docOk = /^(\d{11}|\d{14})$/.test(billing.doc || '');
    if (!docOk) impedimentos.push(`o ML não deu o CPF/CNPJ do comprador (HTTP ${billing.status})`);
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
        impedimentos.push(`produto ${it.sku || it.mlb || '?'}: ${diag}`);
        mapeamento.push({ sku: it.sku, mlb: it.mlb, produtoId: null, ok: false, diag });
      }
    }

    // contato — só lê aqui; quem cria é o "confirmar", depois de tudo conferido
    const busca = docOk ? await acharContato(blingToken, billing.doc) : { contato: null };
    if (busca.erro) impedimentos.push(busca.erro);
    let contato = busca.contato || null;
    let contatoStatus = contato ? `encontrado id=${contato.id} (${contato.nome})` : `NAO existe — seria criado: { nome:"${nomeCliente}", doc:"${billing.doc || '—'}", tipo:${tipoCliente} }`;
    if (!contato && docOk && !busca.erro && !billing.nome) impedimentos.push('o cliente não existe no Bling e o ML não deu o nome da cobrança pra cadastrar');

    /* a porta: daqui pra baixo começa a escrita. Com qualquer impedimento, nem o contato é criado */
    if (confirmar) {
      if (!itensBling.length && !impedimentos.length) impedimentos.push('a venda veio sem itens');
      if (impedimentos.length) { const e = new Error('não criei no Bling: ' + impedimentos.join(' · ')); e.impedimentos = impedimentos.slice(); throw e; }
      if (!contato) {
        contato = await criarContato(blingToken, { nome: billing.nome, doc: billing.doc });
        contatoStatus = `CRIADO id=${contato.id} tipo=${contato.tipo}`;
      }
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
        impedimentos,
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

    if (!payload.contato || !payload.contato.id) throw new Error('Sem contato.id — nao da pra criar o pedido');
    passo.enviou = true;
    const criado = (await criarPedido(blingToken, payload)) || {};   /* aceitou (2xx) sem corpo: criou, só não disse o número */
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
