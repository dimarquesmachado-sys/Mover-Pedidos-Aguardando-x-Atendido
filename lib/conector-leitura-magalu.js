'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   A CONSULTA `vendas_magalu` DO CONECTOR DE LEITURA (25/12/2026)

   O dono, ao subir os relatórios do Magalu da AMBTotal no Financeiro: "tem q armazenar, e sempre ser consultado por qqer conversa qdo precisar, motor do
   dashboard, etc, agentes vendedores". Os valores de cada pedido já ficam no cofre (lib/magalu-financeiro-cofre: a API do Magalu e o relatório do portal); aqui
   qualquer conversa os lê. Só leitura, sem ir ao Magalu nem ao Bling, das três empresas. Só o número do pedido e valores: nada do comprador.

     26/12: com `lancamentos: true`, os lançamentos do financeiro um por um (lib/magalu-lancamentos). Vai ao Magalu na hora, só lendo.
     26/12: com `modalidade: true`, como cada pedido foi entregue (Agência, Full, Vapt), se o Magalu disser (lib/magalu-modalidade), ao lado da
     coparticipação que ele cobrou (o cofre). Também vai ao Magalu na hora, só lendo.

     ficha(propEmpresa) → { name, description, inputSchema }
     consultar({ id, cofreId, args, cofre }) → { ok, resumo, por_mes, relatorio, pedidos?, … } | { ok:false, erro }
   ───────────────────────────────────────────────────────────────────────────── */
const NOME = 'vendas_magalu', MAX_DIAS = 92, POR_PAGINA = 200, MAX_DETALHE = 120 * 1024;   /* (Codex #1919) o detalhe dos que não fecham cabe na resposta, que tem teto */
const VALORES = ['venda', 'servicos', 'tarifa_fixa', 'coparticipacao', 'desconto_loja', 'desconto_magalu'];
const cent = (v) => Math.round(v * 100) / 100, ou = (v) => (v === undefined ? null : v);
const simNao = (v) => (v == null || v === '' || v === false || v === 'false' ? false : v === true || v === 'true' ? true : null);   /* null = outra coisa */
const ehDia = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x + 'T12:00:00Z')) && new Date(x + 'T12:00:00Z').toISOString().slice(0, 10) === x;

const ficha = (emp) => ({ name: NOME, description: 'O que o Magalu cobrou de cada venda, guardado no nosso banco: da API do Magalu e do relatório de vendas do portal que o dono sobe no Financeiro. Sem datas: o total por mês (venda, serviços, tarifa fixa, coparticipação de frete, descontos pagos pela loja e pelo Magalu, cancelados) e a situação do relatório, com os pedidos que não fecharam a conta e os valores deles. Com `de` e `ate` (até ' + MAX_DIAS + ' dias, pela data da compra): também pedido a pedido, ' + POR_PAGINA + ' por página. Use pra conferir margem, repasse e cancelamento do Magalu. Sem dado de cliente.',
  inputSchema: { type: 'object', properties: { empresa: emp, de: { type: 'string', description: 'primeiro dia da compra, AAAA-MM-DD (com `ate`: traz os pedidos)' }, ate: { type: 'string', description: 'último dia da compra (incluído), AAAA-MM-DD' }, pagina: { type: 'integer', description: 'a página dos pedidos (começa em 1)' }, lancamentos: { type: 'boolean', description: 'true: em vez dos pedidos, os lançamentos do financeiro do Magalu criados entre `de` e `ate` (até 15 dias), lidos na hora: crédito e débito um por um, com a categoria. Pra ver o que entrou fora do pedido: desconto devolvido, reembolso de entrega' },
    modalidade: { type: 'boolean', description: 'true: como os pedidos dos últimos `dias` foram entregues (Agência, Full, Vapt…), se o Magalu disser, lido na hora, ao lado da coparticipação cobrada; vai sem `de` e `ate`' }, dias: { type: 'integer', description: 'só com `modalidade`: quantos dias pra trás (de 1 a 120; sem ele, 40)' } }, required: ['empresa'] } });

/* soma do que se sabe; `sem_*`: em quantos pedidos falta aquele valor (falta não é zero) */
function somar(l) {
  const vivos = l.filter((p) => p.cancelado !== true), t = { pedidos: vivos.length, cancelados: l.length - vivos.length, fechados: vivos.filter((p) => p.liquidado).length };
  for (const c of VALORES) { const com = vivos.filter((p) => p[c] != null); t[c] = com.length ? cent(com.reduce((s, p) => s + p[c], 0)) : null; const falta = vivos.length - com.length; if (falta) t['sem_' + c] = falta; }
  return t;
}
async function lancamentos({ id, cofreId, periodo, pagina, api }) {
  const a = api || { token: (e) => require('../magalu-oauth').getAccessToken(e), fetch: (...x) => fetch(...x) }, r = await require('./magalu-lancamentos').ler({ empresa: cofreId, de: periodo.de, ate: periodo.ate, token: a.token, fetch: a.fetch });
  if (!r.ok) return { ok: false, empresa: id, erro: r.erro };
  const paginas = Math.max(1, Math.ceil(r.lancamentos.length / POR_PAGINA)); if (paginas < pagina) return { ok: false, empresa: id, erro: 'não existe a página ' + pagina + ': são ' + paginas };
  return { ok: true, empresa: id, periodo, total_de_lancamentos: r.lancamentos.length, resumo: r.resumo, campos: r.campos, pagina, total_paginas: paginas, lancamentos: r.lancamentos.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA),
    leia: 'Lançamentos do financeiro do Magalu pela data em que foram CRIADOS, em reais e sempre positivos: quem diz se entrou ou saiu é o `tipo` (CREDIT entra, DEBIT sai, INFORMATIVE não mexe no saldo). `criado_em` = quando o Magalu lançou (é por ele que o período procura); `ocorreu_em` = a data do fato, que pode ser bem antes. "sem_pedido" = quantos não trazem número de pedido. "sem_valor" = o valor não veio: não é zero. `situacao` = a do Magalu: ready (pronto), payment_requested (pagamento pedido), concluded (concluído). `grupo` igual = lançamentos da mesma venda, e `lote` igual, do mesmo processamento (em qualquer página ou período). É o que o Magalu REGISTRA, não o que caiu no banco.' };
}
async function modalidade({ id, cofreId, dias, cofre, api }) {
  const a = api || { token: (e) => require('../magalu-oauth').getAccessToken(e), fetch: (...x) => fetch(...x) }, r = await require('./magalu-modalidade').ler({ empresa: cofreId, dias, token: a.token, fetch: a.fetch });
  if (!r.ok) return { ok: false, empresa: id, erro: r.erro || r.aviso };
  /* a coparticipação só existe depois que o Magalu fecha o frete: sem ela, null, nunca zero. O cofre que não abre não derruba a modalidade: é dito */
  let guardado = null; try { guardado = new Map(cofre.pedidos(cofreId).map((p) => [p.codigo, p])); } catch (e) { guardado = null; }
  const pedidos = r.exemplos.map((x) => { const p = guardado && x.pedido ? guardado.get(x.pedido) : null; return Object.assign({}, x, { fechado: p ? p.liquidado === true : null, cancelado: p ? ou(p.cancelado) : null, venda: p ? ou(p.venda) : null, coparticipacao: p ? ou(p.coparticipacao) : null }); });   /* (o cofre só guarda a do pedido que fechou) */
  return { ok: true, empresa: id, dias: r.dias, aviso: r.aviso, total_de_pedidos: r.pedidos, total_de_entregas: r.entregas, valores: r.valores, campos: r.campos, valores_do_cofre: guardado ? 'lidos' : 'o arquivo dos valores do Magalu não pôde ser lido: a coparticipação não veio', pedidos,
    leia: '`valores` conta o que apareceu em cada campo de transporte do pedido; em `campos`, só o NOME de todos os que vieram. Se nenhum campo disser a modalidade, o Magalu não a informa: não deduza. "coparticipacao" é a que o Magalu cobrou naquele pedido, do nosso banco (null = não fechou ou não temos; não é zero): serve pra conferir a modalidade (no Vapt ela é zero). Nada do comprador.' };
}
function consultar({ id, cofreId, args, cofre, api }) {
  const nao = (erro) => ({ ok: false, empresa: id, erro }), a = args || {}, tem = (v) => v != null && v !== '';
  let periodo = null, pagina = 1;
  const qualModalidade = simNao(a.modalidade); if (qualModalidade === null) return nao('`modalidade` é true ou false');
  if (qualModalidade) {
    if (['de', 'ate', 'pagina'].some((k) => tem(a[k])) || simNao(a.lancamentos) !== false) return nao('`modalidade` vai sozinha, só com `dias` (de 1 a 120)');
    const dias = tem(a.dias) ? Number(a.dias) : 40; if (!Number.isInteger(dias) || dias < 1 || dias > 120) return nao('`dias` é um número inteiro, de 1 a 120');
    return modalidade({ id, cofreId, dias, cofre, api });
  }
  if (tem(a.de) || tem(a.ate)) {
    if (!ehDia(String(a.de)) || !ehDia(String(a.ate))) return nao('diga `de` e `ate` como AAAA-MM-DD');
    const dias = Math.round((Date.parse(a.ate) - Date.parse(a.de)) / 864e5) + 1; if (dias < 1) return nao('`ate` vem antes de `de`'); if (dias > MAX_DIAS) return nao('o período passa de ' + MAX_DIAS + ' dias — peça em partes');
    periodo = { de: a.de, ate: a.ate, dias }; pagina = tem(a.pagina) ? Number(a.pagina) : 1; if (!Number.isInteger(pagina) || pagina < 1) return nao('`pagina` é um número inteiro, de 1 em diante');
  }
  /* (26/12: a conversa que abriu antes de o parâmetro existir manda "true" escrito — vale igual) */
  const quer = simNao(a.lancamentos);
  if (quer === null) return nao('`lancamentos` é true ou false');
  if (quer) return periodo ? lancamentos({ id, cofreId, periodo, pagina, api }) : nao('pra ver os lançamentos, diga `de` e `ate` (até 15 dias)');
  let todos, rel; try { todos = cofre.pedidos(cofreId); rel = require('./magalu-relatorio-portal').estado(cofre, cofreId); } catch (e) { return nao(String((e && e.message) || e).slice(0, 200)); }   /* cofre ilegível não é "nenhuma venda" */
  const por = {}; for (const p of todos) { const m = p.dia ? p.dia.slice(0, 7) : 'sem_dia'; (por[m] = por[m] || []).push(p); }
  const r = { ok: true, empresa: id, resumo: somar(todos), por_mes: Object.keys(por).sort().map((mes) => Object.assign({ mes }, somar(por[mes]))),
    relatorio: rel ? { pedidos: rel.pedidos, cancelados: rel.cancelados, de: rel.de, ate: rel.ate, sem_o_arquivo_dos_pacotes: rel.sem_pacotes, arquivos_recusados: (rel.recusados || []).map((x) => x.erro), nao_fecham: rel.nao_fecham } : null };
  if (r.relatorio) {   /* com período, só os dele; sem, todos os que couberem. `no_cofre`: o pedido tem valor guardado de antes (da API) e ESSE conta nos totais */
    const guardados = new Set(todos.map((p) => p.codigo)), l = (rel.quais || []).filter((x) => !periodo || (x.dia && x.dia >= periodo.de && x.dia <= periodo.ate)); let cabe = MAX_DETALHE; const vao = [];
    for (const x of l) { const y = Object.assign({}, x, { no_cofre: guardados.has(x.codigo) }); cabe -= JSON.stringify(y).length; if (cabe < 0) break; vao.push(y); }
    r.relatorio.quais_nao_fecham = vao; if (vao.length < l.length) r.relatorio.quais_que_nao_couberam = l.length - vao.length;
  }
  if (periodo) {
    const l = todos.filter((p) => p.dia && p.dia >= periodo.de && p.dia <= periodo.ate).sort((x, y) => (x.dia + x.codigo).localeCompare(y.dia + y.codigo)), paginas = Math.max(1, Math.ceil(l.length / POR_PAGINA));
    if (pagina > paginas) return nao('não existe a página ' + pagina + ': são ' + paginas);
    Object.assign(r, { periodo, total_do_periodo: somar(l), pagina, total_paginas: paginas, pedidos: l.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA).map((p) => ({ pedido: p.codigo, dia: p.dia, cancelado: ou(p.cancelado), fechado: p.liquidado === true, fonte: p.fonte, venda: ou(p.venda), servicos: ou(p.servicos), tarifa_fixa: ou(p.tarifa_fixa), coparticipacao: ou(p.coparticipacao), desconto_loja: ou(p.desconto_loja), desconto_magalu: ou(p.desconto_magalu), promocao: ou(p.promocao), devolucao: ou(p.devolucao), repasse: ou(p.repasse) })) });
  }
  r.leia = 'Os valores são os que o Magalu cobrou, em reais; os totais não contam os cancelados. "sem_*" = em quantos pedidos falta aquele valor: falta não é zero. "coparticipacao" é o frete que a loja paga (só existe depois que o Magalu fecha o frete do pedido: "fechado"). "repasse" muda de sentido pela fonte: na api já vem sem a coparticipação; no relatorio, ainda com ela dentro. "promocao" = a promoção que já saiu de "venda" e está também dentro dos descontos: o preço cheio é venda + promocao. Os descontos só o relatório diz, e o pago pelo Magalu também sai do líquido dele: ainda não se sabe se volta pra loja por outro caminho, então não some nem desconte na margem. "cancelado" null = a fonte não disse. "quais_nao_fecham" = pedidos do relatório em que itens + promoção − serviços − tarifa − descontos não dá o líquido, com os valores que o relatório trouxe: esses valores NÃO foram guardados nem somados. "no_cofre" true = o pedido tem um valor guardado de outra leitura (a API), e é esse que está nos totais; false = o pedido não está nos totais. Com `de` e `ate`, a lista traz só os do período. "quais_que_nao_couberam" = quantos ficaram de fora da lista por tamanho: peça um período menor.' + (rel ? '' : ' Esta empresa ainda não tem relatório do portal guardado: só o que veio da API (de 05/05/2026 em diante).');
  return r;
}
module.exports = { NOME, ficha, consultar, MAX_DIAS, POR_PAGINA };
