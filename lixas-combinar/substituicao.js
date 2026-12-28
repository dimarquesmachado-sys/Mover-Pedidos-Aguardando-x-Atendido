'use strict';

/**
 * substituicao.js — Motor DETERMINÍSTICO de substituição de grãos (lixas-combinar)
 *
 * Usado em DUAS pontas, com o MESMO miolo:
 *   1) Botão manual do admin ("Montar com substituição + NF") — palavra do vendedor, executa já.
 *   2) Resolução automática da escada (último caso, pós-5ª mensagem, cliente calado).
 *
 * Regra de negócio (definida com o Diego em 15/06/2026):
 *   - Grão pedido SEM estoque → troca pelo grão DISPONÍVEL numericamente mais próximo.
 *   - Empate de distância → desempata pelo MAIOR estoque (mais folga operacional).
 *   - NÃO existe trava de "longe demais": a troca só roda como ÚLTIMO caso (admin ou
 *     pós-escada), então mesmo um salto grande (24→100) é aceito de propósito —
 *     é melhor despachar o mais perto possível do que deixar o pedido atrasar.
 *   - Grãos repetidos após a troca são FUNDIDOS (somam quantidades).
 *   - Valida que o total final bate com o esperado (lixas_por_kit). NÃO emite nada aqui.
 *
 * Nada de IA aqui: é aritmética + estoque. Puro e testável.
 */

/**
 * Extrai o pedido LITERAL do cliente de um texto livre, em pares {grao, quantidade}.
 * Foca nos casos com QUANTIDADE EXPLÍCITA (que é exatamente quando a substituição se aplica).
 * Tolera erros comuns: "grao"/"grão"/"garo"/"gr", "lixas"/"un"/"pacotes", "N do G".
 *
 * Retorna { ok, itens:[{grao,quantidade}], naoEntendido:bool }.
 * Se não conseguir extrair nada com quantidade, ok=false (cai pra tratamento humano/IA).
 */
function parsePedidoLiteral(texto) {
  if (!texto || typeof texto !== 'string') return { ok: false, itens: [], motivo: 'texto_vazio' };
  const t = ' ' + texto.toLowerCase().replace(/\s+/g, ' ') + ' ';

  const achados = [];
  const push = (q, g) => {
    const qn = parseInt(q, 10), gn = parseInt(g, 10);
    if (Number.isFinite(qn) && Number.isFinite(gn) && qn > 0 && gn > 0) achados.push({ grao: gn, quantidade: qn });
  };

  // Padrão A: "<qtd> [lixas|un|unidades|pacotes|pc] <grao|grão|garo|gr> <num>"
  //   ex: "50 lixas grao 24", "20 lixas garo 150", "30 un grão 80"
  const reA = /(\d+)\s*(?:lixas?|unidades?|un\.?|pacotes?|pc\.?|folhas?)?\s*(?:gr[aã]o|garo|gr\.?|#)\s*(\d+)/gi;
  let m;
  while ((m = reA.exec(t)) !== null) push(m[1], m[2]);

  // Padrão B: "<qtd> do <grao>"  ex: "50 do 24", "30 do 120"
  const reB = /(\d+)\s*do\s*(\d+)/gi;
  while ((m = reB.exec(t)) !== null) push(m[1], m[2]);

  // Padrão C: "<grao|grão> <num> : <qtd>"  ex: "grão 24: 50", "grao 80 = 20"
  const reC = /(?:gr[aã]o|garo)\s*(\d+)\s*[:=\-]\s*(\d+)/gi;
  while ((m = reC.exec(t)) !== null) push(m[2], m[1]);

  if (achados.length === 0) return { ok: false, itens: [], motivo: 'nenhum_par_com_quantidade' };

  // Dedup por (grao,quantidade) idêntico que os 3 regex possam ter capturado em dobro
  const vistos = new Set();
  const itens = [];
  for (const it of achados) {
    const k = `${it.grao}:${it.quantidade}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    itens.push(it);
  }
  return { ok: true, itens };
}

/**
 * Os grãos com o saldo POR LER (Codex A168): o Bling não respondeu por eles, e isso não é estar zerado. Se outro produto
 * do mesmo grão tem saldo, o grão está resolvido.
 *   tem(g)              o saldo deste grão está por ler?
 *   maisPertoQue(g, d)  há algum por ler a até `d` de distância de g (ou um que nem o grão se sabe)? → "do g60" ou null
 */
function graosSemLer(graos) {
  const lista = graos || [], lidoCom = new Set(lista.filter(g => Number(g.estoque_pacotes ?? g.estoque_lixas) > 0).map(g => Number(g.grao)));
  const falta = lista.filter(g => g.estoque_lido === false && !lidoCom.has(Number(g.grao)));
  const numeros = falta.filter(g => g.grao != null).map(g => Number(g.grao)), semNome = falta.length > numeros.length;
  const conhecido = (g) => lista.some(x => x.grao != null && Number(x.grao) === Number(g));
  return {
    tem: (g) => numeros.includes(Number(g)) || (semNome && !conhecido(g)),
    maisPertoQue(g, d) {
      const n = numeros.filter(x => Math.abs(x - Number(g)) <= d).sort((a, b) => Math.abs(a - g) - Math.abs(b - g))[0];
      return n !== undefined ? `do g${n}` : semNome ? 'de uma variacao' : null;
    }
  };
}

/**
 * Dado um grão pedido (sem estoque), devolve o grão DISPONÍVEL mais próximo.
 * graosDisponiveis: [{ grao:Number, estoque_pacotes:Number }, ...]
 * Empate de distância → maior estoque → menor grão (desempate final estável).
 * Retorna { grao, estoque, dist } ou null se não houver nenhum com estoque.
 */
function escolherGraoSubstituto(graoPedido, graosDisponiveis) {
  const alvo = Number(graoPedido);
  const cand = (graosDisponiveis || [])
    .filter(g => Number(g.estoque_pacotes) > 0)
    .map(g => ({ grao: Number(g.grao), estoque: Number(g.estoque_pacotes), dist: Math.abs(Number(g.grao) - alvo) }));
  if (cand.length === 0) return null;
  cand.sort((a, b) => a.dist - b.dist || b.estoque - a.estoque || a.grao - b.grao);
  return cand[0];
}

/**
 * Resolve o pedido inteiro aplicando substituição onde precisa, fundindo repetidos
 * e validando o total. NÃO emite nada.
 *
 * @param {Array}  pedidoCliente  [{grao, quantidade}] — o que o cliente pediu (literal)
 * @param {Array}  graosDisponiveis [{grao, estoque_pacotes, estoque_lido}] — TODOS os grãos (graos_todos do lixasService):
 *                 com os zerados e os que o Bling não deixou ler. Se a troca depende de um não lido, devolve
 *                 erro 'saldo_nao_lido' e nada é trocado: tentar de novo quando o Bling responder
 * @param {Number} totalEsperado  lixas_por_kit (ex: 100)
 * @param {Number} unidadesPorPacote  (ex: 10) — pra checar múltiplos
 *
 * Retorna {
 *   ok, total, totalEsperado, multiplosOk,
 *   trocas:[{de,para,qtd,dist}], pedidoFinal:[{grao,quantidade}],
 *   avisos:[...]
 * }
 */
function resolverPedidoComSubstituicao(pedidoCliente, graosDisponiveis, totalEsperado, unidadesPorPacote = 10) {
  const disponiveis = new Set(
    (graosDisponiveis || []).filter(g => Number(g.estoque_pacotes) > 0).map(g => Number(g.grao))
  );
  const semLer = graosSemLer(graosDisponiveis);
  const naoLido = (qual, porque) => ({ ok: false, erro: 'saldo_nao_lido', detalhe: `nao li o saldo ${qual} no Bling${porque}: nao troco sem saber — tente de novo em instantes`, trocas: [], pedidoFinal: [] });
  const trocas = [];
  const avisos = [];
  const mapa = new Map(); // grao final -> quantidade somada

  for (const item of (pedidoCliente || [])) {
    const g = Number(item.grao);
    const q = Number(item.quantidade);
    if (!Number.isFinite(g) || !Number.isFinite(q) || q <= 0) { avisos.push(`item inválido ignorado: ${JSON.stringify(item)}`); continue; }

    let finalGrao = g;
    if (!disponiveis.has(g)) {
      if (semLer.tem(g)) return naoLido(`do g${g}`, '');
      const sub = escolherGraoSubstituto(g, graosDisponiveis);
      const perto = semLer.maisPertoQue(g, sub ? sub.dist : Infinity);
      if (perto) return naoLido(perto, `, e pode ser ele o mais proximo do g${g}`);
      if (!sub) return { ok: false, erro: 'sem_grao_disponivel', detalhe: `nenhum grão com estoque pra substituir ${g}`, trocas, pedidoFinal: [] };
      finalGrao = sub.grao;
      trocas.push({ de: g, para: sub.grao, qtd: q, dist: sub.dist });
    }
    mapa.set(finalGrao, (mapa.get(finalGrao) || 0) + q);
  }

  const pedidoFinal = [...mapa.entries()]
    .map(([grao, quantidade]) => ({ grao, quantidade }))
    .sort((a, b) => a.grao - b.grao);

  const total = pedidoFinal.reduce((s, x) => s + x.quantidade, 0);
  const multiplosOk = pedidoFinal.every(x => x.quantidade % unidadesPorPacote === 0);
  if (!multiplosOk) avisos.push(`alguma quantidade final não é múltipla de ${unidadesPorPacote}`);

  return {
    ok: total === Number(totalEsperado) && multiplosOk,
    total,
    totalEsperado: Number(totalEsperado),
    multiplosOk,
    trocas,
    pedidoFinal,
    avisos
  };
}

/**
 * Monta a mensagem de FECHAMENTO pro cliente quando houve substituição de grão.
 * Determinística, ≤350 chars (limite do ML), cita os grãos exatos. Tom: cordial,
 * benefício do cliente (não atrasar o envio) — sem citar penalidade interna do ML.
 * Retorna null se não houve troca (aí não manda nada).
 *
 * @param {Array}  trocas       [{de, para, qtd, dist}]
 * @param {Array}  pedidoFinal  [{grao, quantidade}]
 * @param {Number} totalLixas
 */
function montarMsgSubstituicao(trocas, pedidoFinal, totalLixas) {
  if (!Array.isArray(trocas) || trocas.length === 0) return null;

  let fraseTroca;
  if (trocas.length === 1) {
    const t = trocas[0];
    fraseTroca = `O grão g${t.de} estava sem estoque e não recebemos sua escolha a tempo. Para não atrasar o envio do seu pedido, substituímos pelo grão g${t.para}, o mais próximo disponível.`;
  } else {
    const des = trocas.map(t => `g${t.de}`).join(', ');
    const par = trocas.map(t => `g${t.de} por g${t.para}`).join(', ');
    fraseTroca = `Os grãos ${des} estavam sem estoque e não recebemos sua escolha a tempo. Para não atrasar o envio, substituímos pelos mais próximos disponíveis: ${par}.`;
  }

  const comp = (pedidoFinal || []).map(g => `${g.quantidade}un de g${g.grao}`).join(', ');
  const rastreio = 'O rastreamento do envio você acompanha dentro da sua compra no Mercado Livre.';

  let msg = `Olá! ${fraseTroca} Seu pedido: ${comp} (total ${totalLixas} lixas). ${rastreio} Qualquer dúvida, estamos à disposição!`;
  if (msg.length > 350) {
    // sem a composicao detalhada (caso muitos graos estourem o limite)
    msg = `Olá! ${fraseTroca} ${rastreio} Qualquer dúvida, estamos à disposição!`;
  }
  if (msg.length > 350) {
    // sem o "qualquer duvida"
    msg = `Olá! ${fraseTroca} ${rastreio}`;
  }
  if (msg.length > 350) msg = msg.slice(0, 347) + '...';
  return msg;
}

/**
 * Lista os grãos do pedido que estão INDISPONÍVEIS (sem estoque / inexistentes). O que está com o saldo por ler não entra:
 * é o que vai na mensagem "está sem estoque" pro cliente.
 * @returns [{grao}]
 */
function graosIndisponiveisDoPedido(pedidoCliente, graosDisponiveis) {
  const disp = new Set((graosDisponiveis || []).filter(g => Number(g.estoque_pacotes) > 0).map(g => Number(g.grao)));
  const vistos = new Set(), semLer = graosSemLer(graosDisponiveis);
  const out = [];
  for (const item of (pedidoCliente || [])) {
    const g = Number(item.grao);
    if (!Number.isFinite(g) || disp.has(g) || vistos.has(g) || semLer.tem(g)) continue;
    vistos.add(g);
    out.push({ grao: g });
  }
  return out;
}

/**
 * Sugere os N grãos disponíveis (com estoque) mais próximos de um grão alvo.
 * @returns [grao, ...]
 */
function sugerirGraosProximos(grao, graosDisponiveis, n = 2) {
  const alvo = Number(grao);
  return (graosDisponiveis || [])
    .filter(g => Number(g.estoque_pacotes) > 0)
    .map(g => Number(g.grao))
    .sort((a, b) => Math.abs(a - alvo) - Math.abs(b - alvo) || a - b)
    .slice(0, n);
}

/**
 * Mensagem de REENGAJAMENTO (escada): dá à cliente a chance de escolher um grão
 * válido ANTES da substituição automática. Escalonada por nível (1/2/3).
 * Determinística, ≤350 chars. Retorna null se não há grão indisponível.
 *
 * @param {Array}  indisponiveis [{grao, sugestoes:[a,b]}] — grãos sem estoque do pedido
 * @param {Number} nivel 1=primeiro aviso · 2=reforço · 3=última chamada (avisa que vai trocar)
 */
function montarMsgReengajamento(indisponiveis, nivel = 1) {
  if (!Array.isArray(indisponiveis) || indisponiveis.length === 0) return null;
  const umGrao = indisponiveis.length === 1;

  const listaGraos = umGrao
    ? `o grão g${indisponiveis[0].grao}`
    : `os grãos ${indisponiveis.map(i => 'g' + i.grao).join(', ')}`;

  // sugestões agregadas, sem repetir (ordem de proximidade vem pronta do chamador)
  const sug = [];
  for (const i of indisponiveis) for (const s of (i.sugestoes || [])) if (s != null && !sug.includes(s)) sug.push(s);
  const A = sug[0];
  const sugG = sug.map(s => 'g' + s);
  const listaSug = sugG.length >= 2
    ? `${sugG.slice(0, -1).join(', ')} ou ${sugG[sugG.length - 1]}`
    : (sugG.length === 1 ? `${sugG[0]}` : '');

  let msg;
  if (nivel >= 3) {
    const escolhido = A != null ? `o grão g${A} (o mais próximo)` : 'o grão mais próximo disponível';
    msg = `Última chamada sobre seu pedido de lixas: ${listaGraos} segue sem estoque. Pra não atrasar seu envio, se não recebermos sua escolha em breve enviaremos ${escolhido}. Se preferir outro, é só avisar! 🙂`;
  } else if (nivel === 2) {
    const onde = listaSug ? `entre ${listaSug}` : 'outro grão da lista';
    msg = `Oi! Reforçando sobre seu pedido de lixas: ${listaGraos} segue sem estoque. Pode escolher ${onde} no lugar? Assim garantimos o envio no prazo. 🙂`;
  } else {
    const quais = listaSug ? ` Os mais próximos disponíveis são ${listaSug}.` : '';
    msg = `Oi! Sobre seu pedido de lixas: ${listaGraos} que você pediu está sem estoque no momento.${quais} Qual prefere no lugar? É só responder por aqui que ajustamos pra você. 🙂`;
  }

  if (msg.length > 350) msg = msg.replace(' É só responder por aqui que ajustamos pra você.', ' É só responder por aqui.');
  if (msg.length > 350) msg = msg.slice(0, 347) + '...';
  return msg;
}

/**
 * REALOCA pelo ESTOQUE, deterministico, depois que a IA respondeu.
 * A IA recebe o estoque e a regra, mas nao obedece de forma confiavel: devolvia
 * "50 do 80" com 20 em estoque, e o operador so descobria no Montar+NF.
 *   - com regra de substituicao na instrucao: o grao fica com o que ha; a sobra vai pro
 *     grao mais proximo (valor) que tenha capacidade; empate -> o de cima; repete ate zerar
 *   - sem regra: devolve a falta pra virar "ambiguo" ANTES do botao aparecer
 * Grao com o saldo por ler nao e grao zerado (Codex A168): se o pedido depende dele, volta `naoLido` e nada e trocado.
 * @returns {{ pedido, notas:string[], faltou:null|string, naoLido?:string }}
 */
function realocarPorEstoque(pedido, graos, temRegra, mult) {
  const cap = {};   // capacidade restante por grao
  // dois produtos podem ter o mesmo grao (um descontinuado, zerado): vale o que tem mais
  for (const g of graos) if (g.estoque_lido !== false) cap[String(g.grao)] = Math.max(cap[String(g.grao)] || 0, Number(g.estoque_lixas) || 0);
  const semLer = graosSemLer(graos);
  const itens = pedido.map(p => ({ grao: String(p.grao), quantidade: Number(p.quantidade) || 0 }));
  const pedidoSemLer = itens.filter(it => semLer.tem(it.grao));
  if (pedidoSemLer.length) return { pedido: itens, notas: [], faltou: null, naoLido: `nao li o saldo do g${pedidoSemLer.map(it => it.grao).join(', g')} no Bling` };
  const notas = [];
  // 1) reserva o que cabe em cada grao pedido
  const sobras = [];
  for (const it of itens) {
    const disp = cap[it.grao] != null ? cap[it.grao] : Infinity;   // grao sem info: nao barra
    if (it.quantidade > disp) {
      sobras.push({ de: it.grao, qtd: it.quantidade - disp });
      it.quantidade = disp;
    }
    if (cap[it.grao] != null) cap[it.grao] -= it.quantidade;
  }
  if (!sobras.length) return { pedido: itens, notas, faltou: null };
  if (!temRegra) {
    const txt = sobras.map(s => `g${s.de}: faltam ${s.qtd} (tem ${Number(graos.find(g => String(g.grao) === s.de)?.estoque_lixas) || 0})`).join(' · ');
    return { pedido: itens, notas, faltou: txt };
  }
  // 2) realoca cada sobra pro mais proximo com capacidade (em multiplos de `mult`)
  for (const s of sobras) {
    let resto = s.qtd;
    const alvo = Number(s.de);
    // Mesma regra do modo vendedor: o mais proximo que JA esta no pedido e pulado em favor
    // do proximo disponivel (juntar dois itens num so nao e o que o vendedor pediu); so
    // cai num grao ja presente se nao houver nenhum outro com saldo.
    const jaNoPedido = new Set(itens.filter(i => i.quantidade > 0).map(i => i.grao));
    const candidatos = Object.keys(cap)
      .filter(g => cap[g] >= mult)
      .sort((x, y) => (jaNoPedido.has(x) - jaNoPedido.has(y))
                   || (Math.abs(Number(x) - alvo) - Math.abs(Number(y) - alvo))
                   || (Number(y) - Number(x)));
    for (const g of candidatos) {
      if (resto <= 0) break;
      const pode = Math.floor(Math.min(cap[g], resto) / mult) * mult;
      if (pode <= 0) continue;
      const perto = semLer.maisPertoQue(alvo, Math.abs(Number(g) - alvo));
      if (perto) return { pedido: itens, notas: [], faltou: null, naoLido: `nao li o saldo ${perto} no Bling, e pode ser ele o mais proximo do g${s.de}` };
      const ja = itens.find(i => i.grao === g);
      if (ja) ja.quantidade += pode; else itens.push({ grao: g, quantidade: pode });
      cap[g] -= pode; resto -= pode;
      notas.push(`g${s.de} so tinha ${s.qtd === resto + pode ? '' : ''}${Number(graos.find(x => String(x.grao) === s.de)?.estoque_lixas) || 0}: ${pode} foram pro g${g} (o mais proximo com saldo)`);
    }
    const semSaber = resto > 0 && semLer.maisPertoQue(alvo, Infinity);
    if (semSaber) return { pedido: itens, notas: [], faltou: null, naoLido: `faltam ${resto} lixas do g${s.de}, e nao li o saldo ${semSaber} no Bling` };
    if (resto > 0) return { pedido: itens, notas, faltou: `nao ha estoque suficiente em nenhum grao pra realocar ${resto} lixas do g${s.de}` };
  }
  return { pedido: itens.filter(i => i.quantidade > 0), notas, faltou: null };
}

module.exports = { graosSemLer, realocarPorEstoque, parsePedidoLiteral, escolherGraoSubstituto, resolverPedidoComSubstituicao, montarMsgSubstituicao, graosIndisponiveisDoPedido, sugerirGraosProximos, montarMsgReengajamento };
