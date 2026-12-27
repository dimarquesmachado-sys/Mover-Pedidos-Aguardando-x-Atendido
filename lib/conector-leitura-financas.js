'use strict';
/* 26/12/2026 — A CONSULTA `financeiro_guardado` DO CONECTOR DE LEITURA (F3 de docs/NORTE-FINANCAS.md). O dono, depois de subir as notas de serviço de outubro
   do Magalu: "As NFs de serviço eu subi no finanças, consulte la". Não dava: o conector não enxergava o Financeiro.
     · por ano (ou por mês): o que há guardado, de quem é, o que é, de que mês, e que mês falta no que chega todo mês;
     · num mês: as notas de serviço do Magalu lidas por dentro, com o total de cada uma e, com `linhas` (ou `pedido`), linha por linha.
   Pergunta por dentro à rota `<prefixo>/financas-consulta` (só GET; não grava nem dispara leitura). O NOME do arquivo e a observação saem desde 26/12 (o dono: "Tem q
   dar um jeito pra vc entrar com o conector e ver tudo leitura 100%"), com CPF, e-mail e telefone cobertos. O conteúdo de extrato, não: tem nome de cliente em Pix. */
const { limpo } = require('./conector-leitura-telas');
const NOME = 'financeiro_guardado', POR_PAGINA = 500, ARQUIVOS_POR_PAGINA = 200;
const ficha = (emp) => ({ name: NOME, description: 'O que está guardado no Financeiro da empresa (a tela dentro do DRE): extratos, guias, faturas, notas de serviço e relatórios, por origem, tipo e mês, e os meses que faltam. Com `mes`, também lê por dentro as notas de serviço do Magalu (Financeiro › Notas fiscais de serviço do portal): o total e quantos pedidos em cada uma; com `linhas: true`, cada linha (dia, pedido, valor); com `pedido`, só as linhas daquele pedido. Não mostra o conteúdo de extrato.',
  inputSchema: { type: 'object', properties: { empresa: emp, ano: { type: 'string', description: 'AAAA; sem ano e sem mês, o de agora' }, mes: { type: 'string', description: 'AAAA-MM: só os arquivos que cobrem este mês (no lugar do ano)' },
    linhas: { type: 'boolean', description: 'true = as linhas das notas de serviço do Magalu do `mes`' }, pedido: { type: 'string', description: 'o número do pedido no Magalu, com `mes`: só as linhas dele, em todas as notas do mês' }, pagina: { type: 'integer', description: 'a página das linhas (veja total_paginas); sem ela, a 1ª' }, pagina_dos_arquivos: { type: 'integer', description: 'a página da lista de arquivos, ' + ARQUIVOS_POR_PAGINA + ' por vez (veja total_paginas_dos_arquivos); sem ela, a 1ª' } }, required: ['empresa'] } });

/* o que veio do Claude, conferido antes de virar caminho → { consulta, pedido, pagina } ou { erro } */
function pedir(args) {
  const v = (k) => (args[k] == null ? '' : String(args[k]).trim()), mes = v('mes'), ano = v('ano'), pedido = v('pedido'), l = v('linhas').toLowerCase(), pagina = v('pagina') ? Number(v('pagina')) : 1, arquivos = v('pagina_dos_arquivos') ? Number(v('pagina_dos_arquivos')) : 1;
  if (mes && ano) return { erro: 'diga o `ano` ou o `mes`, um dos dois' };
  if (mes && !/^20[2-9]\d-(0[1-9]|1[0-2])$/.test(mes)) return { erro: '`mes` é AAAA-MM' };
  if (ano && !/^20[2-9]\d$/.test(ano)) return { erro: '`ano` é AAAA' };
  if (!['', 'true', 'false'].includes(l)) return { erro: '`linhas` é true ou false' };
  if (pedido && !/^\d{1,25}$/.test(pedido)) return { erro: '`pedido` é o número do pedido no Magalu, só números' };
  if (!Number.isInteger(pagina) || pagina < 1) return { erro: '`pagina` é um número inteiro, de 1 em diante' };
  if (!Number.isInteger(arquivos) || arquivos < 1 || arquivos > 99999) return { erro: '`pagina_dos_arquivos` é um número inteiro, de 1 em diante' };
  const linhas = l === 'true' || !!pedido, dosArquivos = arquivos > 1 ? { arquivos: String(arquivos) } : {};
  if (linhas && !mes) return { erro: 'as linhas das notas são de um mês: diga o `mes`' };
  if (pagina > 1 && !linhas) return { erro: '`pagina` é das linhas: peça com `linhas: true`' };
  return { consulta: mes ? Object.assign({ mes }, linhas ? { linhas: '1', pagina: String(pagina) } : {}, pedido ? { pedido } : {}, dosArquivos) : ano || arquivos > 1 ? Object.assign(ano ? { ano } : {}, dosArquivos) : null, pedido, linhas, pagina, arquivos };
}
/* as linhas de todas as notas do mês, uma nota por vez: conta e soma todas (só as do `pedido`, se houver) e guarda só as da página. É a ROTA que corta: a resposta
   por dentro tem teto de 8 MB (lib/http/chamar-por-dentro), e com o mês inteiro nela nem pedir uma página ou um pedido só resolvia (Codex #2114) */
function juntador({ pedido, pagina }) {
  const de = (pagina - 1) * POR_PAGINA, vao = []; let total = 0, soma = 0, falta = false;
  return {
    por: (nota, linhas) => { for (const l of linhas) { if (pedido && l.pedido !== pedido) continue; if (total >= de && vao.length < POR_PAGINA) vao.push({ nota, dia: l.dia, pedido: l.pedido, valor: l.valor }); total++; if (typeof l.valor === 'number') soma += Math.round(l.valor * 100); else falta = true; } },
    fim: () => ({ total, soma: total && !falta ? soma / 100 : null, pagina, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)), linhas: vao }),
  };
}
const rotulo = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : k);
function montar(id, d, q) {
  const nao = (erro) => ({ ok: false, empresa: id, erro });
  if (!d || d.ok !== true || !Array.isArray(d.docs) || !Array.isArray(d.notas) || !Array.isArray(d.quadro) || !Number.isInteger(d.total_docs)) return nao('o Financeiro desta empresa não veio');
  /* a lista de arquivos também vai em páginas, cortadas na rota: um mês com muito arquivo passava do teto da resposta do conector (Codex #2118) */
  const folhas = Math.max(1, Math.ceil(d.total_docs / ARQUIVOS_POR_PAGINA)); if (q.arquivos > folhas) return nao('não existe a página ' + q.arquivos + ' dos arquivos: são ' + folhas);
  const r = { ok: true, empresa: id, periodo: d.mes || d.ano, total_de_arquivos: d.total_docs, pagina_dos_arquivos: q.arquivos, total_paginas_dos_arquivos: folhas,
    arquivos: d.docs.map((x) => ({ id: x.id, nome: limpo(x.nome || null, 'nome'), observacao: limpo(x.obs || null, 'obs'), de_quem: rotulo(d.origens, x.origem), o_que_e: rotulo(d.tipos, x.tipo), de: x.de, ate: x.ate, da_empresa: x.geral === true, formato: x.formato, guardado_em: x.guardado_em, avisos: x.avisos || [] })) };
  if (!d.mes) r.chega_todo_mes = d.quadro.map((x) => ({ de_quem: rotulo(d.origens, x.origem), o_que_e: rotulo(d.tipos, x.tipo), arquivos_por_mes: x.guardados, meses_que_faltam: x.faltam }));
  if (d.mes) {
    r.notas_de_servico_do_magalu = d.notas.map((x) => (x.erro ? { id: x.id, lida: false, motivo: x.erro } : { id: x.id, lida: true, total: x.total, pedidos: x.pedidos, linhas: x.quantas_linhas }));
    r.leia_as_notas = 'Cada nota é um serviço cobrado no mês (a planilha não diz qual; o portal mostra o total ao lado do nome). Valor positivo = cobrado da loja; negativo = abatido ou devolvido. O dia é o do lançamento na nota, não o da venda. '
      + 'total null = alguma linha sem valor. Nota com "lida": false não entrou nas linhas: não conclua nada sobre ela.';
  }
  if (q.linhas) {
    const l = d.linhas; if (!l || !Array.isArray(l.linhas)) return nao('as linhas das notas não vieram');
    if (q.pagina > l.paginas) return nao('não existe a página ' + q.pagina + ': são ' + l.paginas);
    Object.assign(r, { total_de_linhas: l.total, soma_das_linhas: l.soma, pagina: l.pagina, total_paginas: l.paginas, linhas: l.linhas });
    if (q.pedido) r.pedido = q.pedido;
  }
  r.leia = 'É o que foi GUARDADO na tela Financeiro, não tudo o que existe: arquivo que não está aqui pode só não ter sido enviado.';
  return r;
}
module.exports = { NOME, ficha, pedir, juntador, montar, POR_PAGINA, ARQUIVOS_POR_PAGINA };
