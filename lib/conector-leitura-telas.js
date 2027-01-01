'use strict';
/* 26/12/2026 — A CONSULTA `ler_tela` DO CONECTOR DE LEITURA. O dono: "Tem q dar um jeito pra vc entrar com o conector e ver tudo leitura 100%". Cada vez que
   ele mandava olhar uma tela, faltava uma consulta pra ela. Aqui a tela é uma linha da lista `TELAS`: a rota que a própria tela usa pra ler, os filtros que ela aceita
   e o que ela mostra. O número é o MESMO da tela: nada é recalculado.

   PRA ENTRAR NA LISTA a rota tem que ser: GET; que aceite a chave de admin (o pedido por dentro); que não grave nada, nem na primeira vez (o /custo-historico grava, e por
   isso não está aqui); e que não vá ao Bling nem ao marketplace (o /saude-integracoes vai). Confira lendo o handler, não o comentário dele.

   O QUE NÃO SAI, venha de que tela vier (`limpo`): o campo que é dado de cliente ou senha, pelo NOME dele, e CPF, e-mail e telefone escritos no meio de um texto.
   E a rede da saída do serviço (lib/http/saida-sem-segredo) continua valendo por cima. */
const NOME = 'ler_tela', MAX_LETRAS = 300 * 1024;
const MES = [/^20[2-9]\d-(0[1-9]|1[0-2])$/, 'AAAA-MM'], ANO = [/^20[2-9]\d$/, 'AAAA'], DIA = [/^20[2-9]\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'AAAA-MM-DD'], DIAS = [/^(7|30|90|180)$/, '7, 30, 90 ou 180'], DIAS_V = [/^(7|14|30)$/, '7, 14 ou 30'], ID = [/^[A-Z0-9-]{3,40}$/, 'letras maiúsculas, números e traço'], BUSCA = [/^.{1,60}$/, 'até 60 letras'], DIAS_G = [/^([1-9]\d?|[12]\d\d|3[0-5]\d|36[0-6])$/, 'de 1 a 366'];
/* filtros: { nome na consulta: [parâmetro da rota, formato, obrigatório?] } */
const TELAS = Object.freeze({
  dre_mes: { rota: 'dre-mes-ler', filtros: { mes: ['mes', MES] }, diz: 'o DRE do mês em cascata, da receita ao lucro líquido, e se o mês está fechado (sem `mes`, o de agora)' },
  dre_lancamentos: { rota: 'dre-lancamentos-ler', filtros: { mes: ['mes', MES] }, diz: 'as despesas, receitas e saques lançados no mês, com categoria, fornecedor, vencimento e situação' },
  dre_tributos: { rota: 'dre-tributos-ler', filtros: { ano: ['ano', ANO] }, diz: 'os tributos do Lucro Presumido no ano, período a período, e o que mudou neles' },
  dre_notas: { rota: 'dre-notas-ler', filtros: { mes: ['mes', MES] }, diz: 'o resumo das notas fiscais guardadas no DRE: impostos, DIFAL por estado, a comparação com o apurado e as notas das vendas canceladas' },
  dre_lembretes: { rota: 'dre-lembretes-ler', filtros: {}, diz: 'o que está vencendo ou faltando no DRE' },
  dre_configuracao: { rota: 'dre-config-ler', filtros: {}, diz: 'os regimes tributários por período, as categorias, os sócios e o que falta configurar' },
  dre_inscricoes_estaduais: { rota: 'dre-ie-ler', filtros: {}, diz: 'em que estados a empresa tem inscrição estadual' },
  dre_simulador: { rota: 'dre-simulador-ler', filtros: {}, diz: 'as vendas dos últimos 90 dias com o imposto do Lucro Presumido de cada período do ano: a margem como foi e a que seria, por produto, canal e estado (simulação; só a empresa do Presumido)' },
  dre_icms_por_estado: { rota: 'dre-uf-ler', filtros: {}, diz: 'a alíquota de ICMS e o FCP de cada estado, valendo hoje' },
  financas_carteira_shopee: { rota: 'financas-carteira-shopee', filtros: { ano: ['ano', ANO] }, diz: 'o dinheiro da Shopee: o saldo parado na carteira dela, o que entrou e saiu por mês, cada saque e se ele caiu no banco (em centavos; sem `ano`, o de agora)' },
  financas_repasse_tiktok: { rota: 'financas-repasse-tiktok', filtros: { ano: ['ano', ANO] }, diz: 'o dinheiro do TikTok: cada pagamento que ele diz que fez e se caiu no banco, o total por mês, e o depósito dele sem pagamento na lista lida (ela começa em `desde`; não prova que o pagamento não existe); e `sem_pagamento`: cada venda de mais de 45 dias sem pagamento e o que houve com ela (perdida, entregue, cancelada, compensada), e os ajustes do extrato por tipo (em centavos; sem `ano`, o de agora)' },
  shopee_vendas_desfeitas: { rota: 'shopee/vendas-desfeitas', filtros: {}, diz: 'as vendas da Shopee que foram devolvidas, canceladas ou ficaram sem repasse, uma por uma, com o repasse que ela respondeu e a devolução do pedido (é a prova: as que têm `fora` já saíram do faturamento e do lucro do dashboard, e `custo` é o que a loja perdeu em cada uma)' },
  tiktok_vendas_desfeitas: { rota: 'tiktok-vendas-desfeitas', filtros: {}, diz: 'as vendas do TikTok que foram devolvidas, canceladas ou que ele indenizou, uma por uma, pelo extrato dele (é a prova: as que têm `fora` já saíram do faturamento e do lucro do dashboard, e `custo` é o que a loja perdeu em cada uma)' },
  agentes: { rota: 'agentes-ler', filtros: { dias: ['dias', DIAS] }, diz: 'a página 🤖 Agentes: os avisos, os anúncios, o Ads do ML e da Shopee, as promoções e as decisões, no período (sem `dias`, 30)' },
  agentes_promocao: { rota: 'agentes-promo', filtros: { id: ['id', ID, true] }, diz: 'os anúncios de uma promoção do Mercado Livre com o que sobra no preço da oferta (`id`: o da promoção, que a tela `agentes` mostra)' },
  agentes_publicidade_da_fatura: { rota: 'agentes-fatura', filtros: { dias: ['dias', DIAS] }, diz: 'a publicidade cobrada na fatura do Mercado Livre, por campanha' },
  agentes_relatorio: { rota: 'agentes-relatorio', filtros: { dia: ['dia', DIA] }, diz: 'o relatório do dia do Mercado Livre: vendas contra o normal, o que mudou, quem subiu e caiu, as mudanças de preço em teste, os anúncios do mesmo produto e o estoque acabando (sem `dia`, o último)' },
  agentes_vendas: { rota: 'agentes-vendas', filtros: { dias: ['dias', DIAS_V] }, diz: 'cada anúncio ativo do Mercado Livre: visitas, vendas, vendas por 100 visitas e lucro por dia, e o período anterior (sem `dias`, 30)' },
  agentes_vendas_anuncio: { rota: 'agentes-vendas-anuncio', filtros: { id: ['id', ID, true] }, diz: 'um anúncio do Mercado Livre: cada preço que ele teve e o dia por dia (`id`: o MLB)' },
  estoque_fotos: { rota: 'estoque-foto-lista', filtros: {}, diz: 'os dias que têm a foto do estoque guardada, com o total de cada um' },
  estoque_do_dia: { rota: 'estoque-foto-dia', filtros: { dia: ['dia', DIA, true], busca: ['q', BUSCA] }, pagina: ['pular', 100], diz: 'o estoque de um dia, produto por produto (saldo, custo, peso, medida), 100 por página' },
  /* o galpão (27/12): `galpao: true` = a rota pede o login de uma pessoa, e quem abre pro conector é lib/checkout/leitura-por-dentro. Fora daqui, de propósito, porque
     GRAVAM ao ler (conferido no código): as listas de separação e os carrinhos (confirmam a separação que ficou no meio), as tarefas (marcam quando nasceram), a
     reposição e o juntar (perguntam às listas de separação) e a lista da contagem; e porque vão ao Bling: a posição, o produto, os saldos e o Aprovar */
  galpao_estoque: { rota: 'localizacao-tudo', galpao: true, filtros: {}, diz: 'tudo que está contado no galpão: cada produto, em que posições, quantas peças, quem contou e quando, com peso, volume e custo (das duas empresas que dividem o galpão)' },
  galpao_historico: { rota: 'localizacao-historico', galpao: true, filtros: { sku: ['sku', BUSCA], busca: ['q', BUSCA] }, pagina: ['pular', 200], diz: 'o histórico do galpão, do mais novo pro mais velho: quem lançou, quando, qual produto, onde, quanto tinha e quanto ficou (200 por página; `mais` diz se há outra)' },
  galpao_casas: { rota: 'localizacao-casas', galpao: true, filtros: {}, diz: 'a casa de separação de cada produto: a sugerida e a fixada pelo admin' },
  galpao_trocas: { rota: 'localizacao-trocas', galpao: true, filtros: {}, diz: 'as trocas de lugar propostas na semana' },
  galpao_espaco: { rota: 'localizacao-espaco', galpao: true, filtros: {}, diz: 'quanto cada posição está cheia, por produto' },
  galpao_planta: { rota: 'enderecos-planta', galpao: true, filtros: {}, diz: 'a planta do galpão: ruas, prédios, níveis, lugares, áreas de defeito, distâncias e limites de peso' },
  galpao_medidas: { rota: 'galpao-medidas-ler', galpao: true, filtros: {}, diz: 'as medidas de cada prédio que a equipe preencheu' },
  galpao_configuracoes: { rota: 'galpao-configuracoes-ler', galpao: true, filtros: {}, diz: 'as configurações do galpão (carrinho de separação, inventário terminado)' },
  galpao_etiquetas_de_caixa: { rota: 'enderecos-lpn', galpao: true, filtros: {}, diz: 'os lotes de código de caixa já gerados' },
  galpao_saidas: { rota: 'galpao-relatorios-saidas', galpao: true, filtros: { dias: ['dias', DIAS_G] }, diz: 'o que mais sai do galpão no período (sem `dias`, desde o começo)' },
  galpao_caminho: { rota: 'galpao-relatorios-caminho', galpao: true, filtros: { dias: ['dias', DIAS_G] }, diz: 'o caminho do estoquista: a ordem dos bipes de cada pessoa em cada lista de separação' },
  galpao_resultado: { rota: 'galpao-relatorios-resultado', galpao: true, filtros: {}, diz: 'o resultado do galpão guardado de cada dia, das empresas que o dividem' },
  galpao_pesos_e_medidas: { rota: 'peso-medida-lista', galpao: true, filtros: {}, diz: 'o peso e a medida que a equipe informou no galpão, e o que não coube no carrinho' },
  rotina_da_madrugada: { rota: 'noturna-status', filtros: {}, diz: 'o que a rotina da madrugada fez na última vez, e onde ela está' },
  recarga_do_historico: { rota: 'backfill-status', filtros: {}, diz: 'o andamento da recarga do histórico de vendas (backfill)' },
  reaplicar_imposto: { rota: 'reaplicar-status', filtros: {}, diz: 'o andamento da reaplicação do imposto nas vendas já guardadas' },
});
const FILTROS = [...new Set(Object.values(TELAS).flatMap((t) => Object.keys(t.filtros)))];
const EXPLICA = { mes: 'AAAA-MM', ano: 'AAAA', dia: 'AAAA-MM-DD', dias: '7, 30, 90 ou 180 (em agentes_vendas, 7, 14 ou 30; nos relatórios do galpão, de 1 a 366)', sku: 'o SKU do produto, inteiro', id: 'o identificador, como a outra tela mostra', busca: 'um pedaço do nome ou do SKU' };
const aceita = (t) => Object.keys(t.filtros).map((k) => '`' + k + '`' + (t.filtros[k][2] ? ' (obrigatório)' : '')).join(', ') || 'nenhum filtro';
const ficha = (emp) => ({ name: NOME, description: 'Lê uma tela do sistema, com o mesmo número que o dono vê nela. Só leitura: nada é gravado, e nada vai ao Bling. As telas: ' + Object.keys(TELAS).map((k) => k + ' = ' + TELAS[k].diz + ' [' + aceita(TELAS[k]) + ']').join('; ') + '. O que não couber numa resposta vem em páginas (`cortado` diz quantas).',
  inputSchema: { type: 'object', properties: Object.assign({ empresa: emp, tela: { type: 'string', enum: Object.keys(TELAS), description: 'qual tela' } }, Object.fromEntries(FILTROS.map((k) => [k, { type: 'string', description: EXPLICA[k] }])), { pagina: { type: 'integer', description: 'a página (começa em 1)' } }), required: ['empresa', 'tela'] } });

const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
/* o que veio do Claude → { tela, consulta, pagina } | { erro }. Filtro que a tela não tem é dito: calado, a resposta pareceria filtrada */
function pedir(args) {
  const nome = String(args.tela == null ? '' : args.tela).trim(), t = tem(TELAS, nome) ? TELAS[nome] : null; if (!t) return { erro: 'diga a `tela`: ' + Object.keys(TELAS).join(', ') };
  const consulta = {}, pagina = args.pagina == null || args.pagina === '' ? 1 : Number(args.pagina);
  if (!Number.isInteger(pagina) || pagina < 1 || pagina > 9999) return { erro: '`pagina` é um número inteiro, de 1 em diante' };
  for (const k of FILTROS) {
    const v = args[k] == null ? '' : String(args[k]).trim(); if (!v) { if (tem(t.filtros, k) && t.filtros[k][2]) return { erro: 'a tela ' + nome + ' precisa de `' + k + '`' }; continue; }
    if (!tem(t.filtros, k)) return { erro: 'a tela ' + nome + ' não tem o filtro `' + k + '`: ela aceita ' + aceita(t) };
    if (!t.filtros[k][1][0].test(v)) return { erro: '`' + k + '` é ' + t.filtros[k][1][1] };
    consulta[t.filtros[k][0]] = v;
  }
  if (t.pagina && pagina > 1) consulta[t.pagina[0]] = String((pagina - 1) * t.pagina[1]);
  return { tela: nome, rota: t.rota, consulta: Object.keys(consulta).length ? consulta : null, pagina };
}

/* ── o que não sai ── */
const CAMPO_FORA = /^(cliente|nome_?(do_?)?(cliente|comprador)|comprador|buyer|destinatario|recebedor|contato|cpf|cpf_?cnpj|documento_?(do_?)?(cliente|comprador)|endereco_?(de_?)?entrega|logradouro|bairro|cep|telefone|celular|fone|e_?mail|chave_?pix|agencia|conta_?(bancaria|corrente)|senha|token|access_?token|refresh_?token|cookies?|secret|client_?secret|admin_?key|api_?key|sha)$/i;
/* no meio de um texto, do jeito que a pessoa escreve (Codex #2118: "12345678909" e "11 98888-7777" passavam). O CPF sem a pontuação certinha só é coberto se os dois
   dígitos finais conferem: assim número de envio e de nota ficam. O telefone tem o DDD, ou o 9 e o traço; ano, período e chave de nota não têm essa forma */
const ehCpf = (t) => { const d = t.replace(/\D/g, ''); if (/^(\d)\1*$/.test(d)) return false; const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); return s * 10 % 11 % 10; }; return dv(9) === +d[9] && dv(10) === +d[10]; };
const DDD = '(?:1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])';
const NO_TEXTO = [[/(?<![\w.+-])[\w.+-]{1,80}@[\w-]{1,80}(?:\.[\w-]{1,80}){1,6}/g, () => '[e-mail]'], [/(?<![\d.])\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/g, () => '[CPF]'], [/(?<![\d.])\d{3}[ .]?\d{3}[ .]?\d{3}[ .-]?\d{2}(?!\d)/g, (m) => (ehCpf(m) ? '[CPF]' : m)],
  [new RegExp('(?<!\\d)(?:\\+?55[ .-]?)?(?:\\(0?' + DDD + '\\)[ .-]?9?\\d{4}[ .-]?\\d{4}|0?' + DDD + '[ .-]?(?:9[ .]?\\d{4}[ .-]?\\d{4}|[2-5]\\d{3}-\\d{4}))(?!\\d)', 'g'), () => '[telefone]'], [/(?<![\d-])9\d{4}-\d{4}(?![\d-])/g, () => '[telefone]']];
/* o campo que é texto de gente; nos outros, o valor feito só de números é um identificador da operação, e fica como está */
const TEXTO_LIVRE = /^(obs|observac|descri|nome|name|fornecedor|texto|motivo|detalhe|aviso|mensagem|msg|historico|erro|nota_livre|titulo)/i;
function limpo(v, campo) {
  if (typeof v === 'string') return /^\d+$/.test(v) && !TEXTO_LIVRE.test(campo || '') ? v : NO_TEXTO.reduce((t, [r, p]) => t.replace(r, p), v);
  if (Array.isArray(v)) return v.map((x) => limpo(x, campo));
  if (!v || typeof v !== 'object') return v;
  const o = {}; for (const k of Object.keys(v)) if (!CAMPO_FORA.test(k)) o[limpo(k)] = limpo(v[k], k); return o;
}
/* ── o que não cabe: a maior lista da resposta vai em páginas, o resto vem sempre ── */
function maiorLista(v, caminho, fundo) {
  let melhor = null; if (!v || typeof v !== 'object' || fundo > 4) return melhor;
  for (const k of Object.keys(v)) { const x = v[k]; if (!x || typeof x !== 'object') continue; const c = caminho.concat(k), a = Array.isArray(x) && x.length > 1 ? { caminho: c, tam: JSON.stringify(x).length, n: x.length } : null, b = Array.isArray(x) ? null : maiorLista(x, c, fundo + 1); for (const y of [a, b]) if (y && (!melhor || y.tam > melhor.tam)) melhor = y; }
  return melhor;
}
function caber(corpo, pagina, max = MAX_LETRAS) {
  const total = JSON.stringify(corpo).length; if (total <= max) return pagina > 1 ? { erro: 'não existe a página ' + pagina + ': a tela inteira cabe na 1ª' } : { dados: corpo };
  const m = maiorLista(corpo, [], 0), sobra = m ? max - (total - m.tam) : 0; if (!m || sobra < max / 10) return { erro: 'esta tela é grande demais pra uma resposta: peça com um filtro menor' };
  /* as páginas são montadas pelo tamanho de cada item (um item sozinho nunca passa: a página leva ao menos um) */
  const lista = m.caminho.reduce((o, k) => o[k], corpo), cortes = [0]; let soma = 2;
  lista.forEach((x, i) => { const t = JSON.stringify(x === undefined ? null : x).length + 1; if (soma + t > sobra && i > cortes[cortes.length - 1]) { cortes.push(i); soma = 2; } soma += t; });
  if (pagina > cortes.length) return { erro: 'não existe a página ' + pagina + ': são ' + cortes.length };
  const de = cortes[pagina - 1], ate = pagina < cortes.length ? cortes[pagina] : lista.length, troca = (o, c) => Object.assign({}, o, { [c[0]]: c.length > 1 ? troca(o[c[0]], c.slice(1)) : lista.slice(de, ate) });
  return { dados: troca(corpo, m.caminho), cortado: { lista: m.caminho.join('.'), pagina, total_paginas: cortes.length, itens_nesta: ate - de, itens_no_total: lista.length } };
}
function montar(id, corpo, q) {
  const nao = (erro) => ({ ok: false, empresa: id, tela: q.tela, erro }); if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo) || corpo.ok === false) return nao(String((corpo && corpo.erro) || 'a tela não veio').slice(0, 300));
  const t = TELAS[q.tela], paginas = t.pagina && Number.isInteger(corpo.total) ? Math.max(1, Math.ceil(corpo.total / t.pagina[1])) : null; if (paginas && q.pagina > paginas) return nao('não existe a página ' + q.pagina + ': são ' + paginas);
  const c = caber(limpo(corpo), t.pagina ? 1 : q.pagina); if (c.erro) return nao(c.erro);
  return Object.assign({ ok: true, empresa: id, tela: q.tela, o_que_e: t.diz, pagina: q.pagina }, paginas ? { total_paginas: paginas } : {}, c.cortado ? { cortado: c.cortado } : {}, { dados: c.dados,
    leia: 'São os dados que a própria tela lê, sem conta nova. null ou campo que falta = sem dado, nunca zero.' + (c.cortado ? ' A lista `' + c.cortado.lista + '` veio em partes: some só depois de ler todas as páginas.' : '') + ' Dado de cliente (nome, documento, contato) é retirado antes de sair.' });
}
module.exports = { NOME, TELAS, ficha, pedir, limpo, caber, montar };
