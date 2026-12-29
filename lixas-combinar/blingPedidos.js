'use strict';

/**
 * blingPedidos.js — Edita pedidos Bling pra trocar item "A COMBINAR" pelos graos reais
 *
 * Estrategia:
 *   1. GET pedido por numeroLoja (cruzamento ML order_id ↔ Bling)
 *   2. GET detalhe completo do pedido
 *   3. Valida que pode editar (cancelado nao) e acha a linha A COMBINAR
 *   4. Calcula rateio fiscal (regra Diego):
 *      - mult 10 (padrao): qty = pacotes (1 pacote = 10 lixas)
 *      - mult 1 (folhas): qty = lixas avulsas
 *      - preco_unit = valor_total / total_unidades_finais (max 10 decimais)
 *      - se sobrar centavo: desconto/acrescimo no rodape
 *   5. PUT body completo com array itens substituido
 *   6. Mantem cliente, frete, parcelas, observacoes etc
 *   7. Le de volta e confere os itens e o total, ao centavo, antes de liberar pra NF
 *
 * Multi-empresa friendly: aceita parametro `loja` ('GIRASSOL'|'GOOD'|'AMB')
 * Por hora so GIRASSOL implementado.
 */

const tokenManager = require('./tokenManager');

const BLING_API = 'https://api.bling.com.br/Api/v3';
const PAUSA_MS = parseInt(process.env.LIXAS_BLING_PAUSA_MS || '500');
const MAX_DECIMAIS = 10;
const MAX_RETRIES_429 = 6;
const SIT_CANCELADO = 12;
const ESPERA_CONFERIR_MS = parseInt(process.env.LIXAS_CONFERIR_ESPERA_MS || '2000');

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/**
 * Faz request HTTP autenticado pra API Bling.
 * Usa fetchComRetry do tokenManager (que ja lida com refresh automatico de token).
 * Adicionalmente faz retry em HTTP 429 com backoff exponencial.
 */
async function fetchBling(method, path, body) {
  const url = `${BLING_API}${path}`;
  const opts = {
    method,
    headers: {}
  };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }

  for (let tentativa = 1; tentativa <= MAX_RETRIES_429; tentativa++) {
    await sleep(PAUSA_MS);
    const resp = await tokenManager.fetchComRetry(url, opts);

    // 429 = rate limit - espera e tenta de novo
    if (resp.status === 429) {
      const espera = 1500 * tentativa; // 1.5s, 3s, 4.5s, 6s, 7.5s, 9s
      console.warn(`[blingPedidos] HTTP 429 em ${method} ${path} (tentativa ${tentativa}/${MAX_RETRIES_429}) - aguardando ${espera}ms`);
      if (tentativa === MAX_RETRIES_429) {
        const text = await resp.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch (_) { data = { _raw: text }; }
        return { ok: false, status: 429, data, erro: `Rate limit excedido apos ${MAX_RETRIES_429} tentativas` };
      }
      await sleep(espera);
      continue;
    }

    const text = await resp.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = { _raw: text }; }

    return { ok: resp.ok, status: resp.status, data };
  }
}

/**
 * Busca pedido Bling pelo numeroLoja (= order_id ML).
 *
 * ⚠️ A API Bling V3 NAO suporta filtrar /pedidos/vendas por numeroLoja
 * (parametro eh ignorado, retorna todos pedidos da pagina).
 *
 * Estrategia: Buscar pedidos por intervalo de DATA (dataInicial/dataFinal)
 * e filtrar em memoria.
 *
 * @param {string} orderId - numero loja ML
 * @param {string} dataInicial - YYYY-MM-DD, opcional
 * @param {string} dataFinal - YYYY-MM-DD, opcional
 * @param {{ janelaInteira?: boolean }} opcoes - quem vai ESCREVER le a janela ate o fim (Codex A170): sem isso o
 *   segundo pedido com o mesmo numero, na pagina seguinte, passava calado. Volta `aviso` (mais de um que vale) e
 *   `incompleta` (nao deu pra ler tudo). Quem so consulta para no primeiro, pra nao gastar a cota do Bling.
 */
async function buscarPedidoPorOrderId(orderId, dataInicial, dataFinal, { janelaInteira = false } = {}) {
  if (!orderId) return { ok: false, erro: 'orderId obrigatorio' };

  // Janela padrao: ultimos 60 dias (cobre maioria dos casos)
  if (!dataFinal) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    dataFinal = d.toISOString().split('T')[0];
  }
  if (!dataInicial) {
    const d = new Date();
    d.setDate(d.getDate() - 60);
    dataInicial = d.toISOString().split('T')[0];
  }

  const orderIdStr = String(orderId);
  const MAX_PAGINAS = 30; // ate 3000 pedidos
  let pagina = 1;
  let totalPedidosVistos = 0;
  let achados = [];
  let completa = false; // leu a janela ate o fim?
  let falha = null;
  const datasVistas = new Set();
  const amostraNumerosLoja = [];

  while (pagina <= MAX_PAGINAS) {
    const params = new URLSearchParams({
      dataInicial: dataInicial,
      dataFinal: dataFinal,
      pagina: String(pagina),
      limite: '100'
    });
    const r = await fetchBling('GET', `/pedidos/vendas?${params}`);
    if (!r.ok) { falha = { erro: `Bling HTTP ${r.status} buscando pedidos`, detalhe: r.data }; break; }
    if (!Array.isArray(r.data?.data)) { falha = { erro: 'o Bling respondeu sem a lista de pedidos', detalhe: r.data }; break; }

    const arr = r.data.data;
    totalPedidosVistos += arr.length;
    for (const p of arr) {
      if (p.data) datasVistas.add(String(p.data).slice(0,10));
      if (amostraNumerosLoja.length < 10 && p.numeroLoja) {
        amostraNumerosLoja.push(p.numeroLoja);
      }
    }

    // o pedido pode aparecer em duas paginas se entrar venda nova durante a leitura: conta uma vez
    for (const p of arr) {
      if (String(p.numeroLoja || '') === orderIdStr && !achados.some(a => a.id === p.id)) achados.push(p);
    }
    if (arr.length < 100) { completa = true; break; }
    if (achados.length && !janelaInteira) break;
    pagina++;
  }

  if (achados.length) {
    // O cancelado nao disputa com o que vale: pedido refeito no Bling deixa o velho cancelado com o mesmo numero
    const vivos = achados.filter(p => Number(p.situacao?.id) !== SIT_CANCELADO);
    if (vivos.length) achados = vivos;
    achados.sort((a, b) => a.id - b.id);
    const escolhido = achados[0];
    const ret = {
      ok: true,
      pedidoId: escolhido.id,
      numero: escolhido.numero,
      numeroLoja: escolhido.numeroLoja,
      situacaoId: escolhido.situacao?.id,
      valorTotal: escolhido.total,
      raw: escolhido
    };
    if (vivos.length > 1) {
      ret.aviso = `Duplicidade: ${vivos.length} pedidos`;
      ret.outrosIds = achados.slice(1).map(x => x.id);
    }
    if (janelaInteira && !completa) {
      ret.incompleta = true;
      ret.falha = (falha && falha.erro) || `passou de ${MAX_PAGINAS} paginas`;
    }
    return ret;
  }
  if (falha) return { ok: false, ...falha };
  if (!completa) return { ok: false, incompleta: true, erro: `A busca parou em ${MAX_PAGINAS} paginas sem chegar ao fim da janela ${dataInicial} a ${dataFinal}: nao da pra dizer se o pedido existe` };

  // Nao achou - retorna info detalhada pra debug
  return {
    ok: false,
    erro: `Nenhum pedido encontrado com numeroLoja=${orderId} na janela ${dataInicial} a ${dataFinal}`,
    debug: {
      paginas_verificadas: pagina,
      total_pedidos_vistos: totalPedidosVistos,
      datas_vistas_amostra: Array.from(datasVistas).sort().slice(0, 10),
      amostra_numerosLoja: amostraNumerosLoja
    }
  };
}

/**
 * Obtem detalhe completo do pedido (com itens, cliente, frete, parcelas etc).
 */
async function obterPedidoCompleto(pedidoId) {
  const r = await fetchBling('GET', `/pedidos/vendas/${pedidoId}`);
  if (!r.ok) {
    return { ok: false, erro: `Bling HTTP ${r.status} detalhe pedido`, detalhe: r.data };
  }
  return { ok: true, pedido: r.data?.data || r.data };
}

/**
 * Trunca um numero pra max N decimais (sem arredondar pra cima — corta).
 * Usado SOMENTE pro preco unitario (que pode ter ate 10 decimais).
 * Ex: truncarDecimais(0.789, 10) = 0.789
 *     truncarDecimais(11.27142857142857, 10) = 11.2714285714
 */
function truncarDecimais(num, maxDecimais = MAX_DECIMAIS) {
  const fator = Math.pow(10, maxDecimais);
  return Math.trunc(num * fator) / fator;
}

/**
 * Arredonda matematicamente pra 2 decimais (banker's rounding nao - usa Math.round padrao).
 * Usado pro CALCULO DE SUBTOTAIS (evita erros de floating-point).
 * Ex: arredondar2(78.89999999) = 78.9
 */
function arredondar2(num) {
  return Math.round(num * 100) / 100;
}

/**
 * O saldo da a conta de TUDO que se escolheu? null = da; senao o erro, dizendo de qual grao falta e quanto.
 * Codex A173 (28/12/2026): a conferencia era linha por linha. Com 100 lixas do g80, duas linhas de 60 passavam, e dois
 * kits do carrinho com o mesmo pai olhavam o mesmo saldo cada um por si. Aqui soma pelo PRODUTO do Bling, em todos os
 * kits; se dois kits leram saldos diferentes dele, vale o menor.
 * kits: [{ graosEscolhidos, graosDisponiveis }]
 */
function faltaDeSaldo(kits) {
  const porProduto = new Map();
  for (const k of kits) for (const g of Array.isArray(k.graosEscolhidos) ? k.graosEscolhidos : []) {
    const filho = k.graosDisponiveis.find(x => String(x.grao) === String(g.grao));
    if (!filho || filho.estoque_lixas == null || !Number.isFinite(Number(filho.estoque_lixas))) continue;
    const id = filho.id_bling ? `id ${Number(filho.id_bling)}` : `g${g.grao}`, disp = Number(filho.estoque_lixas);
    const x = porProduto.get(id) || { grao: String(g.grao), pedido: 0, disponivel: disp };
    x.pedido += Number(g.quantidade) || 0; x.disponivel = Math.min(x.disponivel, disp);
    porProduto.set(id, x);
  }
  const semSaldo = [...porProduto.values()].filter(x => x.pedido > x.disponivel);
  if (!semSaldo.length) return null;
  return {
    ok: false, etapa: 'estoque', faltam: semSaldo,
    erro: `Estoque insuficiente — ${semSaldo.map(x => `g${x.grao}: pedido ${x.pedido}, em estoque ${x.disponivel} (faltam ${x.pedido - x.disponivel})`).join(' · ')}`,
    graos_com_saldo: kits.flatMap(k => k.graosDisponiveis).filter(x => Number(x.estoque_lixas) > 0).map(x => ({ grao: String(x.grao), disponivel: Number(x.estoque_lixas) }))
      .filter((x, i, l) => l.findIndex(y => y.grao === x.grao && y.disponivel === x.disponivel) === i)
  };
}

/**
 * Calcula o rateio fiscal pros itens do pedido.
 *
 * INPUT:
 *   valorTotalPedido: ex 78.90 (R$)
 *   graosEscolhidos: [{grao:"24", quantidade:20}, ...] (em LIXAS)
 *   graosDisponiveis: [{grao:"24", sku:"...", id_bling:..., ...}, ...] (do lixasService)
 *   unidadesPorPacote: 10 (padrao) ou 1 (folhas)
 *
 * OUTPUT:
 *   { ok, linhas:[{idProduto, codigo, descricao, quantidade, valor}], ajuste:{tipo:'desconto'|'acrescimo'|null, valor:N} }
 */
function calcularRateio({ valorTotalPedido, graosEscolhidos, graosDisponiveis, unidadesPorPacote, descricaoBase }) {
  if (!Array.isArray(graosEscolhidos) || graosEscolhidos.length === 0) {
    return { ok: false, erro: 'graosEscolhidos vazio' };
  }
  if (!valorTotalPedido || valorTotalPedido <= 0) {
    return { ok: false, erro: 'valorTotalPedido invalido' };
  }

  const mult = Number(unidadesPorPacote) || 10;

  // 1. Soma total de LIXAS pedidas
  const totalLixas = graosEscolhidos.reduce((s, g) => s + Number(g.quantidade || 0), 0);
  if (totalLixas <= 0) {
    return { ok: false, erro: 'total de lixas pedidas eh zero' };
  }

  // 2. Preco unitario por LIXA (max 10 decimais)
  const precoUnitLixa = truncarDecimais(valorTotalPedido / totalLixas, MAX_DECIMAIS);

  // 3. Preco unitario por PACOTE (= preco por LIXA × mult), em 2 CASAS.
  // CRITICO: manter 2 casas faz o total que o Bling calcula (valor × qtd, qtd inteira)
  // bater EXATO com o nosso — senao o arredondamento do Bling diverge por centavos e
  // a venda nao salva ("somatorio das parcelas difere do total"). A sobra de centavo
  // (se houver) e absorvida no ajuste (desconto/outrasDespesas) mais abaixo.
  const precoUnitPacote = arredondar2(precoUnitLixa * mult);

  // 4. Monta linhas - mapeia grao → produto Bling
  const linhas = [];
  let somaSubtotais = 0;

  // 4a. ESTOQUE ANTES DE TUDO. graosDisponiveis ja traz estoque_lixas (lixasService), mas
  // ate aqui so se conferia que o grao EXISTE — a quantidade nunca era checada, e o
  // Bling recusava com code 67 ("saldo insuficiente") so na hora do PUT, depois de a IA
  // ter escolhido e o operador ter clicado. Aqui a falta aparece ANTES, dizendo QUAL grao
  // e QUANTO ha, pra ele redistribuir. Grao sem o campo (chamador antigo) nao e barrado.
  const falta = faltaDeSaldo([{ graosEscolhidos, graosDisponiveis }]);
  if (falta) return falta;

  for (const g of graosEscolhidos) {
    const filho = graosDisponiveis.find(x => String(x.grao) === String(g.grao));
    if (!filho) {
      return { ok: false, erro: `Grao ${g.grao} nao encontrado em graosDisponiveis (Bling)` };
    }
    if (!filho.id_bling) {
      return { ok: false, erro: `Grao ${g.grao} sem id_bling cadastrado` };
    }

    const quantidade = Number(g.quantidade) / mult;   // converte LIXAS → PACOTES (ou mantem se mult=1)
    if (!Number.isFinite(quantidade) || quantidade <= 0) {
      return { ok: false, erro: `Grao ${g.grao} quantidade invalida: ${g.quantidade}` };
    }
    if (mult > 1 && quantidade !== Math.trunc(quantidade)) {
      return { ok: false, erro: `Grao ${g.grao} quantidade ${g.quantidade} nao eh multiplo de ${mult}` };
    }

    const subtotal = arredondar2(precoUnitPacote * quantidade);
    somaSubtotais = arredondar2(somaSubtotais + subtotal);

    linhas.push({
      produto: { id: Number(filho.id_bling) },
      codigo: filho.sku,
      descricao: descricaoBase ? `${descricaoBase} GRÃO ${g.grao}` : `Lixa grão ${g.grao}`,
      quantidade,
      valor: precoUnitPacote,
      unidade: mult === 1 ? 'UN' : 'KIT'
    });
  }

  // 5. Calcula ajuste se nao bater (usa arredondamento matematico, evita FP bug)
  const diff = arredondar2(valorTotalPedido - somaSubtotais);
  let ajuste = null;
  if (Math.abs(diff) >= 0.01) {
    ajuste = {
      tipo: diff > 0 ? 'acrescimo' : 'desconto',
      valor: Math.abs(diff)
    };
  }

  return {
    ok: true,
    linhas,
    ajuste,
    somaSubtotais,
    valorTotalPedido,
    totalLixas,
    precoUnitLixa,
    precoUnitPacote
  };
}

/** O total em centavos inteiros (Codex A176: 10,01 - 10,00 em ponto flutuante da menos que 0,01). Sem valor = NaN. */
const centavos = (v) => (v == null || v === '' ? NaN : Math.round(Number(v) * 100));
const mesmoTotal = (a, b) => Number.isFinite(centavos(a)) && centavos(a) === centavos(b);
const somaDosItens = (itens) => arredondar2((itens || []).reduce((s, it) => s + Number(it.valor || 0) * Number(it.quantidade || 0), 0));

/**
 * O centavo que sobrou do rateio (`liquido` > 0 = acrescimo, < 0 = desconto) somado ao que o pedido ja tinha.
 * Codex A174: o desconto pode vir em PERCENTUAL. Somar o centavo a "10" e chamar de real trocava 10% de R$ 200 por
 * R$ 10,01. Quando ha centavo pra acertar, o percentual vira o valor dele em reais; sem centavo, nada muda.
 */
function aplicarAjuste(body, pedidoOriginal, liquido) {
  if (!centavos(liquido)) return;
  let atual = Number(body.desconto?.valor || 0);
  if (atual > 0 && String(body.desconto?.unidade || 'REAL').toUpperCase() === 'PERCENTUAL') {
    const produtos = somaDosItens(pedidoOriginal.itens);
    const pelaConta = arredondar2(produtos * atual / 100);
    // o que o Bling descontou de verdade, pelo total do pedido: o arredondamento dele pode ser outro
    const peloTotal = arredondar2(produtos + Number(pedidoOriginal.outrasDespesas || 0) + Number(pedidoOriginal.transporte?.frete || 0) - Number(pedidoOriginal.total));
    atual = Math.abs(peloTotal - pelaConta) <= 0.02 ? peloTotal : pelaConta;
    body.desconto = { valor: atual, unidade: 'REAL' };
  }
  if (liquido < 0) body.desconto = { valor: arredondar2(atual - liquido), unidade: 'REAL' };
  else body.outrasDespesas = arredondar2(Number(body.outrasDespesas || 0) + liquido);
}

// ── QUAL LINHA, E SE JA FOI FEITO (Codex A171) ─────────────────────────────
const limpo = (v) => String(v == null ? '' : v).trim().toUpperCase();
const ehACombinar = (it, sku) => (!!sku && limpo(it.codigo) === limpo(sku))
  || /A-?\s?COMBINAR/i.test([it.codigo, it.descricao].map(x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')).join(' | '));
/** A linha do pedido e deste produto? Pelo id; sem o id na linha, pelo codigo. */
const ehDoProduto = (it, id, codigo) => (Number(it.produto?.id) > 0 ? Number(it.produto.id) === Number(id) : !!codigo && limpo(it.codigo) === limpo(codigo));
const quantos = (itens, id, codigo) => itens.filter(it => ehDoProduto(it, id, codigo)).reduce((s, it) => s + Number(it.quantidade || 0), 0);

/** Todos os graos desta lixa que o chamador conhece: os com saldo primeiro, e depois a familia inteira (zerados tambem). */
const todosOsGraos = (k) => [...(k.graosDisponiveis || []), ...(k.graosDaFamilia || [])];
/** A escolha em linhas de pedido: [{ id, codigo, quantidade }], um por produto. null = algum grao nao esta na lista. */
function linhasDaEscolha(k) {
  const mult = Number(k.unidadesPorPacote) || 10, conhecidos = todosOsGraos(k), out = new Map();
  for (const g of Array.isArray(k.graosEscolhidos) ? k.graosEscolhidos : []) {
    const f = conhecidos.find(x => String(x.grao) === String(g.grao));
    if (!f || !f.id_bling || !(Number(g.quantidade) > 0)) return null;
    const l = out.get(Number(f.id_bling)) || { id: Number(f.id_bling), codigo: f.sku, quantidade: 0 };
    l.quantidade += Number(g.quantidade) / mult;
    out.set(l.id, l);
  }
  return out.size ? [...out.values()] : null;
}
/**
 * O pedido ja esta com ESTA escolha: cada grao na quantidade certa, e nenhum outro grao da mesma lixa.
 * Pra dizer que o item que sobra e de outro produto e preciso a familia INTEIRA (graosDaFamilia): o grao a mais pode ser
 * justo um que esta zerado e nao aparece entre os disponiveis. Sem ela, item sobrando = nao da pra dizer que ja esta.
 */
function jaEstaComAEscolha(itens, linhas, kits) {
  if (!linhas || !linhas.every(l => centavos(quantos(itens, l.id, l.codigo)) === centavos(l.quantidade))) return false;
  const sobra = itens.filter(it => !linhas.some(l => ehDoProduto(it, l.id, l.codigo)));
  if (sobra.length && !kits.every(k => Array.isArray(k.graosDaFamilia) && k.graosDaFamilia.length)) return false;
  return !sobra.some(it => ehDaFamilia(it, kits.flatMap(todosOsGraos)));
}
const ehDaFamilia = (it, familia) => (familia || []).some(f => ehDoProduto(it, f.id_bling, f.sku));

/**
 * O total que o pedido tinha ANTES da edicao vai escrito na observacao interna dele: e o que diz, na proxima tentativa,
 * se o pedido que ja esta com os graos ficou tambem com o valor certo. Sem isso, a edicao que a conferencia recusou
 * (gravou os graos, mas o total saiu outro) era aceita na segunda tentativa.
 */
const escreverTotal = (total) => `total do pedido R$${arredondar2(Number(total) || 0).toFixed(2)}`;
function totalEscrito(pedido) {
  const m = [...String(pedido.observacoesInternas || '').matchAll(/total do pedido R\$(\d+\.\d{2})/g)].pop();
  return m ? Number(m[1]) : null;
}
/** null, ou o erro: o pedido ja montado esta com outro total. */
function totalMudou(pedido, pedidoId) {
  const era = totalEscrito(pedido);
  if (era === null || mesmoTotal(pedido.total, era)) return null;
  return { ok: false, etapa: 'conferir', pedidoId, erro: `o pedido ja esta com os graos, mas o total e R$${pedido.total} e era R$${era} antes da edicao. Nao mexi — conferir o valor no Bling antes da nota` };
}

/** O rateio que o pedido ja tem, na forma do calcularRateio: a tela mostra o que esta la. */
function rateioDoPedido(itens, linhas, unidadesPorPacote) {
  const dele = itens.filter(it => linhas.some(l => ehDoProduto(it, l.id, l.codigo)));
  const soma = somaDosItens(dele);
  return {
    ok: true, ajuste: null, somaSubtotais: soma, valorTotalPedido: soma,
    totalLixas: linhas.reduce((s, l) => s + l.quantidade, 0) * (Number(unidadesPorPacote) || 10),
    linhas: dele.map(it => ({ produto: { id: it.produto?.id }, codigo: it.codigo, descricao: it.descricao, quantidade: it.quantidade, valor: it.valor, unidade: it.unidade }))
  };
}

// ── CONFERIR DEPOIS DE GRAVAR (Codex A171, A176, A177) ─────────────────────
/**
 * Le o pedido ate ele estar `certo`, no maximo 4 vezes: a leitura pode falhar, ou vir de antes da gravacao.
 * → { pedido, certo }. Vale a ULTIMA leitura: se ela falhou, pedido null — nao se sabe como o pedido esta agora, e o que
 * uma leitura anterior mostrou nao autoriza escrever nele.
 */
async function lerAteEstar(pedidoId, certo) {
  let pedido = null;
  for (let i = 0; i < 4; i++) {
    if (i) await sleep(ESPERA_CONFERIR_MS * i);
    pedido = null;
    try {
      const d = await obterPedidoCompleto(pedidoId);
      if (!d.ok || !Array.isArray(d.pedido?.itens) || !Number.isFinite(centavos(d.pedido.total))) continue;
      pedido = d.pedido;
      if (certo(pedido)) return { pedido, certo: true };
    } catch (e) { console.warn(`[blingPedidos] conferir ${pedidoId}: ${e.message}`); }
  }
  return { pedido, certo: false };
}
/** Os itens lidos sao os gravados? A quantidade de cada produto, e nenhum a mais. */
function mesmosItens(lidos, gravados) {
  const total = (l) => centavos(l.reduce((s, it) => s + Number(it.quantidade || 0), 0));
  return total(lidos) === total(gravados)
    && gravados.every(g => centavos(quantos(lidos, g.produto?.id, g.codigo)) === centavos(quantos(gravados, g.produto?.id, g.codigo)));
}
/** Cada linha com tudo que a volta trocaria nela: produto, quantidade, preco, desconto, IPI e a descricao detalhada. */
const linhasPorExtenso = (itens) => (itens || []).map(it => [
  Number(it.produto?.id) > 0 ? Number(it.produto.id) : limpo(it.codigo),
  ...[it.quantidade, it.valor, it.desconto?.valor ?? it.desconto, it.aliquotaIPI].map(v => centavos(v || 0)), limpo(it.descricaoDetalhada)
].join('|')).sort().join('\n');
/** O pedido esta exatamente como eu gravei? Se nao, alguem mexeu depois, e o que ele fez nao se desfaz. */
function comoGravei(lido, body) {
  const desc = (p) => [centavos(p.desconto?.valor || 0), Number(p.desconto?.valor) ? limpo(p.desconto?.unidade || 'REAL') : ''].join();
  return linhasPorExtenso(lido.itens) === linhasPorExtenso(body.itens)
    && desc(lido) === desc(body) && centavos(lido.outrasDespesas || 0) === centavos(body.outrasDespesas || 0)
    && centavos(lido.transporte?.frete || 0) === centavos(body.transporte?.frete || 0);
}
/**
 * Depois do PUT: le o pedido e so diz que deu certo com os itens gravados e o MESMO total, ao centavo.
 *  - nao deu pra ler: resultado incerto. Nao escreve de novo (a edicao pode estar certa); quem repetir acha ela pronta;
 *  - total diferente, e o pedido como eu gravei: volta ao original e confere a volta;
 *  - pedido diferente do que gravei: alguem mexeu nesse meio-tempo. Nao desfaz.
 * → null (conferido) ou o erro.
 */
async function conferirEdicao({ pedidoId, pedidoOriginal, body, rotulo }) {
  const erro = (etapa, txt, mais) => Object.assign({ ok: false, etapa, erro: `${rotulo}: ${txt}`, pedidoId }, mais);
  const original = (p) => mesmoTotal(p.total, pedidoOriginal.total) && mesmosItens(p.itens, pedidoOriginal.itens || []);
  const { pedido: lido, certo } = await lerAteEstar(pedidoId, (p) => mesmoTotal(p.total, pedidoOriginal.total) && mesmosItens(p.itens, body.itens));
  if (certo) return null;
  if (!lido) return erro('conferir', 'gravei os graos, mas o Bling nao respondeu pra eu conferir. NAO mexi de novo no pedido: confira no Bling ou monte outra vez (se ja estiver certo, nada e regravado)', { incerto: true });
  if (original(lido)) return erro('conferir', 'o Bling aceitou a edicao, mas o pedido continua como estava. Nada mudou nele — tente de novo ou monte no Bling');

  const difere = `Bling R$${lido.total} vs original R$${pedidoOriginal.total}`;
  if (!comoGravei(lido, body)) return erro('conferir', `o pedido nao esta como eu gravei (${difere}): pode ter sido mexido nesse meio-tempo. NAO desfiz nada, conferir no Bling`);

  // volta so o que a edicao trocou; o resto (situacao, anotacao de alguem) fica como esta agora. As parcelas ja somam o
  // total de antes (montarBodyPUT)
  const volta = JSON.parse(JSON.stringify(lido));
  delete volta.id;
  for (const campo of ['itens', 'desconto', 'outrasDespesas']) {
    if (pedidoOriginal[campo] === undefined) delete volta[campo]; else volta[campo] = pedidoOriginal[campo];
  }
  if (volta.observacoesInternas === body.observacoesInternas) volta.observacoesInternas = pedidoOriginal.observacoesInternas || '';
  const put = await atualizarPedido(pedidoId, volta);
  const { pedido: depois, certo: voltou } = put.ok ? await lerAteEstar(pedidoId, original) : { pedido: null, certo: false };
  return erro('validar_total', `total divergiu apos edicao (${difere}) — pedido ${voltou ? 'RESTAURADO ao estado original' : put.ok && !depois ? 'mandado de volta ao original, mas nao consegui conferir: olhar no Bling!' : 'NAO PODE SER RESTAURADO, conferir no Bling!'} — tratar manual`);
}

/**
 * MONTA o body completo pra PUT pedido. Preserva tudo do pedido original
 * (cliente, frete, parcelas, etc) e SUBSTITUI apenas o array itens.
 */
function montarBodyPUT({ pedidoOriginal, rateio, observacaoExtra, outrosItens = null }) {
  // Clona o pedido original e troca apenas o que precisa
  const body = JSON.parse(JSON.stringify(pedidoOriginal));

  // Remove campos somente-leitura que Bling nao aceita no PUT
  delete body.id;

  const linhasGraos = rateio.linhas.map(l => ({
    produto: l.produto,
    codigo: l.codigo,
    descricao: l.descricao,
    unidade: l.unidade,
    quantidade: l.quantidade,
    valor: l.valor
  }));

  if (Array.isArray(outrosItens) && outrosItens.length > 0) {
    // ── MODO CARRINHO ──────────────────────────────────────────────
    // Preserva os demais itens do pedido (intocados) e injeta os graos
    // NO LUGAR da linha A COMBINAR. Ajuste de centavo SOMA ao desconto/
    // outras despesas originais (nao sobrescreve nada do pedido).
    const preservados = outrosItens.map(it => {
      const o = {
        produto: it.produto?.id ? { id: it.produto.id } : undefined,
        codigo: it.codigo,
        descricao: it.descricao,
        unidade: it.unidade,
        quantidade: it.quantidade,
        valor: it.valor
      };
      if (it.descricaoDetalhada) o.descricaoDetalhada = it.descricaoDetalhada;
      if (it.desconto) o.desconto = it.desconto;
      return o;
    });
    body.itens = [...preservados, ...linhasGraos];
  } else {
    // ── MODO PADRAO (pedido de 1 item) ──
    // Substitui os itens pelos graos e PRESERVA o desconto/outrasDespesas
    // ORIGINAIS do pedido (cupom do ML etc), apenas SOMANDO o ajuste de centavo
    // do rateio. Antes isso SOBRESCREVIA o desconto, apagando o cupom -> o total
    // mudava e as parcelas (presas no total original) nao fechavam (Bling code 22).
    // Ex.: Rangel tinha desconto 7,65; ao zerar, o total saltava 145,40 -> 153,05.
    // Mesma logica do modo carrinho: mantem o original e acumula o ajuste.
    body.itens = linhasGraos;
  }
  aplicarAjuste(body, pedidoOriginal, rateio.ajuste ? (rateio.ajuste.tipo === 'acrescimo' ? 1 : -1) * rateio.ajuste.valor : 0);

  // Anexa observacao interna marcando edicao automatica
  const obsAtual = body.observacoesInternas || '';
  const stamp = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const novaObs = `🤖 IA editou em ${stamp}: ${rateio.linhas.length} graos | total ${rateio.totalLixas} lixas | R$${rateio.valorTotalPedido} | ${escreverTotal(pedidoOriginal.total)}`;
  body.observacoesInternas = (obsAtual + '\n\n' + novaObs).slice(-1500);

  return body;
}

/**
 * AS PARCELAS FECHAM COM O TOTAL. O Bling exige soma(parcelas) == total da venda (code 22), e a edicao mantem o total
 * original: so sobra acertar o centavo da divisao, na ULTIMA parcela.
 * Codex A175 (28/12/2026): qualquer diferenca ia pra ultima. Com R$ 110 + R$ 1 num pedido de R$ 100, ela virava R$ -10.
 * Agora so entra a sobra da divisao (ate 1 centavo por parcela); parcela sem valor ou negativa, ou uma diferenca maior,
 * ja estava errada antes de mim: nada e gravado. → null, ou o erro.
 */
function acertarParcelas(body, total, pedidoId) {
  const lista = body.parcelas;
  if (!Array.isArray(lista) || !lista.length) return null;
  const erro = (txt) => ({ ok: false, etapa: 'parcelas', pedidoId, erro: `${txt}. Nao mexi — acertar as parcelas no Bling e montar de novo` });
  if (lista.some(p => !(centavos(p && p.valor) >= 0))) return erro(`o pedido tem parcela sem valor ou negativa (${lista.map(p => p && p.valor).join(' · ')})`);
  const soma = lista.reduce((s, p) => s + centavos(p.valor), 0), diff = centavos(total) - soma, ult = lista[lista.length - 1];
  if (!diff) return null;
  if (Math.abs(diff) > lista.length || centavos(ult.valor) + diff < 0) return erro(`as parcelas do pedido somam R$${(soma / 100).toFixed(2)} e o total e R$${arredondar2(Number(total)).toFixed(2)}`);
  ult.valor = (centavos(ult.valor) + diff) / 100;
  console.log(`[blingPedidos] parcelas ajustadas: soma ${soma / 100} -> ${total} (${diff} centavo(s) na ultima)`);
  return null;
}

/**
 * Faz o PUT do pedido editado no Bling.
 */
async function atualizarPedido(pedidoId, body) {
  const r = await fetchBling('PUT', `/pedidos/vendas/${pedidoId}`, body);
  if (!r.ok) {
    return {
      ok: false,
      status: r.status,
      erro: typeof r.data === 'string' ? r.data : JSON.stringify(r.data).slice(0, 500),
      raw: r.data
    };
  }
  return { ok: true, raw: r.data };
}

/** A venda que vai ser ESCRITA: uma so, com a janela lida inteira (Codex A170). */
async function acharUmaVenda(orderId, dataInicial, dataFinal) {
  const b = await buscarPedidoPorOrderId(orderId, dataInicial, dataFinal, { janelaInteira: true });
  if (!b.ok) return b;
  if (b.aviso) return { ok: false, etapa: 'duplicado', erro: `ha ${1 + b.outrosIds.length} pedidos no Bling com o numero desta venda (${[b.pedidoId, ...b.outrosIds].join(', ')}): nao mexi em nenhum — tratar manual`, pedidoId: b.pedidoId };
  if (b.incompleta) return { ok: false, erro: `achei o pedido, mas nao li a lista do Bling ate o fim (${b.falha}): pode haver outro com o mesmo numero. Nao mexi — tente de novo`, pedidoId: b.pedidoId };
  return b;
}

/**
 * Funcao orquestradora: dado order_id ML + lista de graos, edita pedido Bling.
 *
 * INPUT:
 *   orderId: ML order_id (string)
 *   graosEscolhidos: [{grao:"24", quantidade:20}, ...]
 *   graosDisponiveis: [{grao:"24", sku, id_bling, ...}, ...] (do lixasService)
 *   unidadesPorPacote: 10 ou 1
 *   descricaoBase: opcional, usar pra descricao das linhas
 *   skuACombinar: o SKU do anuncio, que diz QUAL linha e a dos graos (tambem no pedido de um item so)
 *   graosDaFamilia: TODOS os graos desta lixa, zerados tambem (graos_todos do lixasService). Todo chamador manda: e com
 *     ela que se sabe se o item que sobra no pedido e outro grao da mesma lixa ou outro produto do carrinho
 *   trocaManual: so nas rotas do painel, com gente clicando: um pedido de um item que ja esta com outro grao da mesma
 *     lixa pode ser trocado. O automatico nunca troca o que ja foi escolhido (Codex A171)
 *
 * OUTPUT:
 *   { ok, pedidoId, rateio, raw } ou { ok:false, etapa, erro }
 *   `jaEstava: true` = o pedido ja tinha exatamente estes graos: nada foi gravado, e segue pra NF
 */
async function editarPedidoComGraos({
  orderId, graosEscolhidos, graosDisponiveis,
  unidadesPorPacote, descricaoBase, dryRun,
  dataVenda, // opcional - YYYY-MM-DD da venda ML, usado pra estreitar busca
  skuACombinar, // SKU do anuncio A COMBINAR
  graosDaFamilia, trocaManual = false
}) {
  // 1. Busca pedido com janela centrada na data da venda (se conhecida)
  let dataInicial, dataFinal;
  if (dataVenda) {
    const d = new Date(dataVenda);
    const iniD = new Date(d); iniD.setDate(iniD.getDate() - 2);
    const fimD = new Date(d); fimD.setDate(fimD.getDate() + 2);
    dataInicial = iniD.toISOString().split('T')[0];
    dataFinal = fimD.toISOString().split('T')[0];
  }
  const buscar = await acharUmaVenda(orderId, dataInicial, dataFinal);
  if (!buscar.ok) return { etapa: 'buscar', ...buscar };

  // 2. Detalhe completo
  const detalhe = await obterPedidoCompleto(buscar.pedidoId);
  if (!detalhe.ok) return { ok: false, etapa: 'detalhe', ...detalhe };

  const pedido = detalhe.pedido;
  const totalOriginalPedido = Number(pedido.total);
  const situacaoId = pedido.situacao?.id;

  // 3. Status info (so loga, nao bloqueia - deixa Bling decidir)
  if (Number(situacaoId) === SIT_CANCELADO) { // cancelado: sempre bloquear
    return {
      ok: false,
      etapa: 'validar_status',
      erro: `Pedido ${buscar.pedidoId} esta cancelado (situacao ${situacaoId}). Nao da pra editar.`,
      situacaoId,
      pedidoId: buscar.pedidoId
    };
  }
  if (Number(situacaoId) === 9) {
    console.log(`[blingPedidos] Pedido ${buscar.pedidoId} esta em status 9 (Atendido). Tentando editar mesmo assim - se Bling rejeitar, sera necessario estornar estoque/contas.`);
  }

  // ── QUAL LINHA E A DOS GRAOS ────────────────────────────────────────
  // Acha a UNICA linha A COMBINAR (pelo SKU do anuncio, ou pelo codigo/descricao). Vale tambem pro pedido de 1 item:
  // sem conferir, a venda que alguem ja tinha arrumado no Bling era trocada por cima (Codex A171).
  //  - 1 item: rateia o valor dos PRODUTOS;
  //  - CARRINHO (2+ itens): rateia SO o valor da linha dela e preserva os demais itens intocados.
  const itensPedido = Array.isArray(pedido.itens) ? pedido.itens : [];
  if (!itensPedido.length || !(centavos(pedido.total) > 0)) return { ok: false, etapa: 'item', erro: 'o Bling nao mostrou os itens ou o total do pedido: nao mexi — tente de novo', pedidoId: buscar.pedidoId };
  const alvos = itensPedido.filter(it => ehACombinar(it, skuACombinar));
  let alvo = alvos.length === 1 ? alvos[0] : null;
  if (alvos.length > 1) {
    return {
      ok: false,
      etapa: 'carrinho',
      erro: `carrinho: ${alvos.length} linha(s) A COMBINAR no pedido (esperado exatamente 1) — tratar manual`,
      pedidoId: buscar.pedidoId
    };
  }
  if (!alvo) {
    const kit = { graosEscolhidos, graosDisponiveis, unidadesPorPacote, graosDaFamilia }, linhas = linhasDaEscolha(kit);
    const ja = jaEstaComAEscolha(itensPedido, linhas, [kit]);
    const troca = !ja && trocaManual && itensPedido.length === 1 && ehDaFamilia(itensPedido[0], todosOsGraos(kit));
    const outroTotal = (ja || troca) && totalMudou(pedido, buscar.pedidoId);
    if (outroTotal) return outroTotal;
    if (ja) {
      console.log(`[blingPedidos] Pedido ${buscar.pedidoId} ja esta com estes graos: nada a gravar`);
      return {
        ok: true, jaEstava: true, ...(dryRun ? { dryRun: true } : {}), pedidoId: buscar.pedidoId, numero: buscar.numero,
        rateio: rateioDoPedido(itensPedido, linhas, unidadesPorPacote), carrinho: itensPedido.length > linhas.length, raw: null
      };
    }
    if (troca) alvo = itensPedido[0];
    else {
      return {
        ok: false,
        etapa: 'item',
        erro: `o pedido nao tem a linha A COMBINAR (tem: ${itensPedido.map(it => `${it.quantidade}x ${it.codigo || it.descricao || '?'}`).join(', ').slice(0, 200)}): ja foi arrumado de outro jeito. Nao mexi — conferir no Bling`,
        pedidoId: buscar.pedidoId
      };
    }
  }
  // MODO PADRAO (1 item): rateia o valor dos PRODUTOS (soma dos itens), NUNCA o
  // pedido.total — porque o total INCLUI O FRETE. Se ratear o total-com-frete nos
  // itens, o frete fica contado em dobro (itens + frete) e o Bling rejeita a venda
  // ("somatorio das parcelas difere do total"). Assim frete/desconto ficam intactos
  // e o total volta a fechar: itens(produtos) + frete = total = parcelas.
  let outrosItens = null;
  let valorTotalPedido = somaDosItens(itensPedido) || totalOriginalPedido;
  if (itensPedido.length > 1) {
    outrosItens = itensPedido.filter(it => it !== alvo);
    valorTotalPedido = arredondar2(Number(alvo.valor) * Number(alvo.quantidade || 1));
    console.log(`[blingPedidos] CARRINHO: rateando so a linha ${alvo.codigo} (R$${valorTotalPedido}) e preservando ${outrosItens.length} item(ns)`);
  }

  // 4. Calcula rateio
  const rateio = calcularRateio({
    valorTotalPedido,
    graosEscolhidos,
    graosDisponiveis,
    unidadesPorPacote,
    descricaoBase
  });
  if (!rateio.ok) return { ok: false, etapa: 'rateio', ...rateio };

  // 5. Monta body
  const body = montarBodyPUT({
    pedidoOriginal: pedido,
    rateio,
    observacaoExtra: null,
    outrosItens
  });
  const parcelas = acertarParcelas(body, pedido.total, buscar.pedidoId);
  if (parcelas) return parcelas;

  // 6. Dry run: nao envia, apenas retorna preview
  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      pedidoId: buscar.pedidoId,
      rateio,
      preview_body: body
    };
  }

  // 7. PUT
  const upd = await atualizarPedido(buscar.pedidoId, body);
  if (!upd.ok) return { ok: false, etapa: 'put', pedidoId: buscar.pedidoId, ...upd };

  // 8. CONFERE: os itens gravados e o total do pedido, que NAO pode mudar (tem que
  // continuar batendo com o valor do ML). Vale pro pedido de 1 item tambem: a NF sai em seguida.
  const ruim = await conferirEdicao({ pedidoId: buscar.pedidoId, pedidoOriginal: pedido, body, rotulo: outrosItens ? 'carrinho' : 'pedido' });
  if (ruim) return ruim;
  console.log(`[blingPedidos] pedido ${buscar.pedidoId} conferido: itens e total (R$${totalOriginalPedido}) certos`);

  return {
    ok: true,
    pedidoId: buscar.pedidoId,
    numero: buscar.numero,
    rateio,
    carrinho: !!outrosItens,
    raw: upd.raw
  };
}

/**
 * MULTI-KIT: edita um pedido com VARIAS linhas A COMBINAR (carrinho com 2+
 * anuncios A COMBINAR diferentes, ex: kit 5pol lisa + kit 7pol furos).
 *
 * INPUT:
 *   orderId: ML order_id (ou pack_id)
 *   kits: [{
 *     skuACombinar,        // codigo EXATO da linha no pedido (obrigatorio aqui)
 *     graosEscolhidos,     // [{grao, quantidade}] em LIXAS, ja validado pra ESTE kit
 *     graosDisponiveis,    // do lixasService pra ESTE kit
 *     graosDaFamilia,      // graos_todos do lixasService (zerados tambem)
 *     unidadesPorPacote,
 *     descricaoBase
 *   }, ...]
 *   dataVenda, dryRun: como no editarPedidoComGraos
 *
 * REGRAS:
 *   - Cada kit casa com EXATAMENTE UMA linha do pedido (match exato de codigo).
 *   - Linhas que nao sao alvo ficam INTOCADAS.
 *   - Rateio por linha: cada kit rateia SO o valor da sua linha (valor x qtd).
 *   - Ajustes de centavo dos kits sao SOMADOS (liquido) em desconto/outras despesas.
 *   - Validacao final: conferirEdicao (itens gravados e o MESMO total, ao centavo).
 */
async function editarPedidoComGraosMulti({ orderId, kits, dataVenda, dryRun }) {
  if (!Array.isArray(kits) || kits.length === 0) {
    return { ok: false, etapa: 'input', erro: 'kits vazio' };
  }
  for (const k of kits) {
    if (!k.skuACombinar) return { ok: false, etapa: 'input', erro: 'todo kit precisa de skuACombinar (match exato no multi-kit)' };
  }

  // 1. Busca pedido (mesma janela do single)
  let dataInicial, dataFinal;
  if (dataVenda) {
    const d = new Date(dataVenda);
    const iniD = new Date(d); iniD.setDate(iniD.getDate() - 2);
    const fimD = new Date(d); fimD.setDate(fimD.getDate() + 2);
    dataInicial = iniD.toISOString().split('T')[0];
    dataFinal = fimD.toISOString().split('T')[0];
  }
  const buscar = await acharUmaVenda(orderId, dataInicial, dataFinal);
  if (!buscar.ok) return { etapa: 'buscar', ...buscar };

  const detalhe = await obterPedidoCompleto(buscar.pedidoId);
  if (!detalhe.ok) return { ok: false, etapa: 'detalhe', ...detalhe };

  const pedido = detalhe.pedido;
  const totalOriginalPedido = Number(pedido.total);
  const situacaoId = pedido.situacao?.id;
  if (Number(situacaoId) === SIT_CANCELADO) {
    return { ok: false, etapa: 'validar_status', erro: `Pedido ${buscar.pedidoId} cancelado (situacao ${situacaoId})`, pedidoId: buscar.pedidoId };
  }

  const itensPedido = Array.isArray(pedido.itens) ? pedido.itens : [];
  if (!itensPedido.length || !(centavos(pedido.total) > 0)) return { ok: false, etapa: 'item', erro: 'o Bling nao mostrou os itens ou o total do pedido: nao mexi — tente de novo', pedidoId: buscar.pedidoId };

  // Repetir a mesma resolucao nao grava de novo (Codex A171)
  if (!itensPedido.some(it => kits.some(k => limpo(it.codigo) === limpo(k.skuACombinar)))) {
    const porKit = kits.map(k => linhasDaEscolha(k));
    const juntas = porKit.every(Boolean) ? [...porKit.flat().reduce((m, l) => { const x = m.get(l.id) || { ...l, quantidade: 0 }; x.quantidade += l.quantidade; return m.set(l.id, x); }, new Map()).values()] : null;
    if (jaEstaComAEscolha(itensPedido, juntas, kits)) {
      const outroTotal = totalMudou(pedido, buscar.pedidoId);
      if (outroTotal) return outroTotal;
      return { ok: true, jaEstava: true, ...(dryRun ? { dryRun: true } : {}), pedidoId: buscar.pedidoId, numero: buscar.numero, rateios: [], netAjuste: 0, multiKit: true, raw: null };
    }
  }

  // 2. Casa cada kit com sua linha (match exato de codigo, sem ambiguidade)
  const usados = new Set();
  const planos = []; // { kit, linha }
  for (const kit of kits) {
    const matches = itensPedido.filter(it =>
      String(it.codigo || '').trim() === String(kit.skuACombinar).trim() && !usados.has(it)
    );
    if (matches.length !== 1) {
      return {
        ok: false, etapa: 'carrinho_multi',
        erro: `kit ${kit.skuACombinar}: ${matches.length} linha(s) no pedido (esperado exatamente 1)`,
        pedidoId: buscar.pedidoId
      };
    }
    usados.add(matches[0]);
    planos.push({ kit, linha: matches[0] });
  }
  const outrosItens = itensPedido.filter(it => !usados.has(it));

  // 3. O saldo de TODOS os kits juntos (Codex A173), e o rateio por kit, sobre o valor DA SUA linha
  const falta = faltaDeSaldo(planos.map(p => p.kit));
  if (falta) return { ...falta, pedidoId: buscar.pedidoId };
  const todasLinhasGraos = [];
  const rateios = [];
  let netAjuste = 0; // >0 = acrescimo liquido, <0 = desconto liquido
  for (const { kit, linha } of planos) {
    const valorBase = arredondar2(Number(linha.valor) * Number(linha.quantidade || 1));
    const rateio = calcularRateio({
      valorTotalPedido: valorBase,
      graosEscolhidos: kit.graosEscolhidos,
      graosDisponiveis: kit.graosDisponiveis,
      unidadesPorPacote: kit.unidadesPorPacote,
      descricaoBase: kit.descricaoBase
    });
    if (!rateio.ok) return { ok: false, etapa: 'rateio', erro: `kit ${kit.skuACombinar}: ${rateio.erro}`, pedidoId: buscar.pedidoId };
    rateios.push({ sku: kit.skuACombinar, ...rateio });
    if (rateio.ajuste) netAjuste += (rateio.ajuste.tipo === 'acrescimo' ? 1 : -1) * rateio.ajuste.valor;
    for (const l of rateio.linhas) {
      todasLinhasGraos.push({
        produto: l.produto, codigo: l.codigo, descricao: l.descricao,
        unidade: l.unidade, quantidade: l.quantidade, valor: l.valor
      });
    }
  }
  netAjuste = arredondar2(netAjuste);

  // 4. Body: preservados + todas as linhas de graos; ajuste liquido SOMA ao original
  const body = JSON.parse(JSON.stringify(pedido));
  delete body.id;
  const preservados = outrosItens.map(it => {
    const o = {
      produto: it.produto?.id ? { id: it.produto.id } : undefined,
      codigo: it.codigo, descricao: it.descricao, unidade: it.unidade,
      quantidade: it.quantidade, valor: it.valor
    };
    if (it.descricaoDetalhada) o.descricaoDetalhada = it.descricaoDetalhada;
    if (it.desconto) o.desconto = it.desconto;
    return o;
  });
  body.itens = [...preservados, ...todasLinhasGraos];
  aplicarAjuste(body, pedido, netAjuste);
  const stamp = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  body.observacoesInternas = ((body.observacoesInternas || '') + `\n\n🤖 IA multi-kit editou em ${stamp}: ${kits.length} kits | ajuste liquido R$${netAjuste} | ${escreverTotal(pedido.total)}`).slice(-1500);

  const parcelas = acertarParcelas(body, pedido.total, buscar.pedidoId);
  if (parcelas) return parcelas;

  if (dryRun) {
    return { ok: true, dryRun: true, pedidoId: buscar.pedidoId, rateios, netAjuste, preview_body: body };
  }

  // 5. PUT + conferencia (itens e total) + restauracao
  const upd = await atualizarPedido(buscar.pedidoId, body);
  if (!upd.ok) return { ok: false, etapa: 'put', pedidoId: buscar.pedidoId, ...upd };

  const ruim = await conferirEdicao({ pedidoId: buscar.pedidoId, pedidoOriginal: pedido, body, rotulo: 'multi-kit' });
  if (ruim) return ruim;
  console.log(`[blingPedidos] MULTI-KIT: ${kits.length} kits editados, total validado OK (R$${totalOriginalPedido})`);

  return { ok: true, pedidoId: buscar.pedidoId, numero: buscar.numero, rateios, netAjuste, multiKit: true, raw: upd.raw };
}

// ── A NOTA ──────────────────────────────────────────────────────────────────
/** O comeco do aviso quando a nota foi pedida e ainda nao se sabe qual e: o revisarAtencaoHumana (retryFila) procura por ele. */
const NF_PENDENTE = 'NF pendente de conferencia';
const NF_MORTA = { 2: 'CANCELADA', 9: 'DENEGADA pela SEFAZ' };
const ESPERA_NF_MS = Number(process.env.LIXAS_NF_ESPERA_MS || 1500);
const PEDIDA_HA_POUCO_MS = 30 * 60 * 1000;
const _pedidas = new Map(); // pedidoId -> { em, id }: quando a nota foi pedida e o id que o Bling disse (ou null), ate ela aparecer

/** a nota pelo id → { nota } | { naoExiste: true } (404) | {} = nao deu pra saber */
async function _lerNota(nfeId) {
  try {
    const rn = await fetchBling('GET', `/nfe/${nfeId}`), d = rn.ok ? (rn.data?.data || rn.data) : null;
    const sit = (d && d.situacao && typeof d.situacao === 'object') ? d.situacao.valor : (d && d.situacao);
    if (d && /^\d+$/.test(String(sit ?? ''))) return { nota: { nfeId, numero: d.numero ?? null, serie: d.serie ?? null, chave: d.chaveAcesso || d.chave || null, situacao: Number(sit) } };
    console.warn(`[blingPedidos] GET /nfe/${nfeId} -> HTTP ${rn.status}, sem a situacao`);
    return rn.status === 404 ? { naoExiste: true } : {};
  } catch (e) {
    console.warn(`[blingPedidos] nao consegui ler a nota ${nfeId}: ${e.message}`);
    return {};
  }
}

/**
 * A nota do pedido, so lendo: a que o pedido mostra; enquanto ele nao mostra, a do id que o gerar-nfe disse.
 * → { ok:true, nota:{ nfeId, numero, serie, chave, situacao } } · { ok:true, nota:null } = o pedido nao tem nota ·
 *   { ok:false, nfeId? } = nao deu pra saber (com nfeId: tem nota, mas nao vi a situacao dela)
 */
async function notaDoPedido(pedidoId) {
  let leu = false, noPedido = 0;
  try {
    const det = await obterPedidoCompleto(pedidoId);
    if (det.ok && det.pedido && Array.isArray(det.pedido.itens)) {
      leu = true;
      const nf = det.pedido.notaFiscal;
      noPedido = Number((nf && typeof nf === 'object') ? nf.id : nf) || 0;
    }
  } catch (e) {
    console.warn(`[blingPedidos] nao consegui ler o pedido ${pedidoId}: ${e.message}`);
  }
  const nfeId = noPedido || Number((_pedidas.get(String(pedidoId)) || {}).id) || 0;
  const semNota = leu ? { ok: true, nota: null } : { ok: false };
  if (!(nfeId > 0)) return semNota;
  const l = await _lerNota(nfeId);
  if (l.nota) return { ok: true, nota: l.nota };
  // o id dito pelo gerar-nfe que nao e de nota nenhuma nao prova nada: vale o que o pedido mostrou
  return l.naoExiste && !noPedido ? semNota : { ok: false, nfeId };
}

/** A nota encontrada vale? Cancelada ou denegada nao fecha venda nenhuma. */
function comNota(nota, mais) {
  if (NF_MORTA[nota.situacao]) return { ok: false, notaMorta: true, nfeId: nota.nfeId, erro: `a nota ${nota.numero || nota.nfeId} deste pedido esta ${NF_MORTA[nota.situacao]} no Bling: resolver la antes de emitir outra` };
  return { ok: true, ...nota, ...mais };
}

/**
 * Emite NF-e a partir de um pedido de venda.
 * Bling endpoint: POST /pedidos/vendas/{idPedidoVenda}/gerar-nfe
 *
 * IMPORTANTE: requer scope adicional no app Bling = "Notas Fiscais Eletronicas".
 * Sem o scope retorna HTTP 403 insufficient_scope.
 *
 * Codex A178: so devolve ok com a nota IDENTIFICADA e a situacao dela conferida. Antes, o Bling respondia 200 vazio e a
 * venda era fechada como emitida, com id, numero e chave em branco.
 *   - olha antes de pedir: se o pedido ja tem nota, e ela (`jaExistia`), e nada e emitido de novo;
 *   - pediu e nao viu qual e (o Bling diz que ja existe — code 74 — e nao mostra; ou nao respondeu, e a nota pode ter saido e
 *     ainda nao estar no pedido): `pendente`. Quem chama NAO fecha a
 *     venda; o revisarAtencaoHumana confere sozinho, e pedir de novo antes de 30 min nao emite outra.
 *
 * @param {number|string} pedidoId - ID do pedido Bling (NAO orderId)
 * @returns {object} { ok, status, nfeId, numero, serie, chave, situacao, jaExistia, raw } ou { ok:false, erro, pendente? }
 */
async function gerarNFe(pedidoId) {
  if (!pedidoId) return { ok: false, erro: 'pedidoId obrigatorio' };
  const k = String(pedidoId);
  const pendente = (porque, mais) => ({ ok: false, pendente: true, erro: `${NF_PENDENTE}: ${porque}. NAO emitir outra — o robo confere sozinho`, ...mais });

  const antes = await notaDoPedido(pedidoId);
  if (antes.ok && antes.nota) { _pedidas.delete(k); return comNota(antes.nota, { jaExistia: true }); }
  if (antes.nfeId) return pendente('o pedido ja tem nota, mas o Bling nao mostrou a situacao dela', { nfeId: antes.nfeId });
  if (Date.now() - ((_pedidas.get(k) || {}).em || 0) < PEDIDA_HA_POUCO_MS) return pendente('a nota foi pedida ha pouco e o Bling ainda nao mostrou qual e');

  let r;
  try { r = await fetchBling('POST', `/pedidos/vendas/${pedidoId}/gerar-nfe`, {}); }
  catch (e) { r = { ok: false, status: 0, data: { _rede: e.message } }; }
  const campos = r.data?.error?.fields;
  const ja = !r.ok && Array.isArray(campos) && campos.some(f => Number(f.code) === 74 || /nota fiscal referenciada/i.test(String(f.msg || '')));
  // recusa de verdade (falta dado, sem saldo, sem permissao). Sem resposta, 408 ou erro do servidor: a nota pode ter saido
  if (!r.ok && !ja && r.status && r.status < 500 && r.status !== 408) return { ok: false, status: r.status, erro: `Bling HTTP ${r.status} gerando NFe`, detalhe: r.data };

  // O gerar-nfe do Bling v3 devolve pouco (na pratica so o id, e nem sempre no mesmo lugar), e a nota pode demorar a
  // aparecer no pedido: guarda o id que veio (a conferencia de fundo tambem procura por ele) e olha ate 4 vezes. Nao
  // apareceu: PENDENTE, mesmo que o pedido tenha sido lido — a nota que demora nao e a nota que nao saiu (Codex #2355)
  console.log(`[blingPedidos] gerar-nfe pedido ${pedidoId} respondeu ${r.status}: ${JSON.stringify(r.data).slice(0, 400)}`);
  _pedidas.set(k, { em: Date.now(), id: r.ok ? _acharIdNota(r.data) : null });
  let achou = { ok: false };
  for (let i = 0; i < 4; i++) {
    if (i) await sleep(ESPERA_NF_MS * i);
    achou = await notaDoPedido(pedidoId);
    if (achou.ok && achou.nota) { _pedidas.delete(k); return comNota(achou.nota, { status: r.status, jaExistia: ja, raw: r.data }); }
  }
  return pendente(ja ? 'o Bling diz que o pedido ja tem nota, mas nao mostrou qual e' : r.ok ? 'pedi a nota e o Bling ainda nao mostrou qual e' : 'o Bling nao respondeu, e a nota pode ter saido', { status: r.status, nfeId: achou.nfeId || null });
}

/** Acha o id da nota em qualquer formato que o Bling ja devolveu ou possa devolver. */
function _acharIdNota(raw) {
  if (!raw) return null;
  const d = raw.data ?? raw;
  const cand = [
    d?.id, d?.idNotaFiscal, d?.notaFiscal?.id, d?.nfe?.id,
    Array.isArray(d) ? d[0]?.id : null,
    Array.isArray(d?.notasFiscais) ? d.notasFiscais[0]?.id : null
  ].find(x => x != null && Number(x) > 0);
  return cand != null ? Number(cand) : null;
}

module.exports = {
  buscarPedidoPorOrderId,
  obterPedidoCompleto,
  calcularRateio,
  montarBodyPUT,
  atualizarPedido,
  editarPedidoComGraos,
  editarPedidoComGraosMulti,
  gerarNFe,
  notaDoPedido,
  NF_PENDENTE,
  NF_MORTA,
  truncarDecimais
};
