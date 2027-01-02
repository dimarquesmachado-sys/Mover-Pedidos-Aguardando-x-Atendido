/* 29/12/2026 (Codex A343) — PEÇA DA TELA DE VENDAS (dashboard.html): a conta de UM pedido: tarifa de cada marketplace, frete, imposto e lucro (calcPL).
   Ninguém a carrega sozinha: tela-em-pecas.js (pelo lib/checkout/dashboard-modelo) põe este texto no lugar do marcador dela, dentro da mesma tela. */
/* 19-20/08 — "TARIFA REAL (Bling)" ERA UMA PROMESSA FALSA NO TIKTOK
   O Diego viu o pedido 119933 (TikTok) com "Tarifa REAL (Bling) R$ 4,19" — 12% de 34,90. A tarifa
   real do TikTok, medida no extrato da própria plataforma, é bem maior. Não é erro de cálculo: o
   extrato sai por pagamento e demora dias, então venda recente entra com a taxa do Bling e se
   corrige depois. O erro estava no RÓTULO — chamar de REAL um número que sabemos subestimado.
   Escopo deste PR, de propósito: SÓ o rótulo, e só onde o dado vem do cache. Marcar o histórico,
   o card do topo e a planilha exige reconhecer a assinatura em pedido multi-item e na busca — vai
   numa frente própria, para não travar esta correção. */
const _BLING_SUBESTIMA = { tiktok: { real_pct: 'maior — quanto, depende do ticket e do afiliado (a taxa fixa por item pesa mais em pedido pequeno)', bling_pct: '~12%' } };
function _tarifaProvisoria(ck, feeReal, feeBling){
  return feeReal == null && feeBling != null && !!_BLING_SUBESTIMA[ck];
}
function _seloTarifa(ck, feeReal, feeBling, feeEst){
  if (feeReal != null) return ' <span class="st ok" style="font-size:9px">REAL</span>';
  if (feeEst != null) return ' <span class="st" style="font-size:9px;background:#78350f55;color:#fbbf24;border-color:#f59e0b55" title="calculada pela tabela do TikTok (comissão 10% abaixo de R$ 50 ou 6% acima + taxa fixa por item + 6% do Frete Grátis). NÃO inclui comissão de afiliado — se a venda veio de creator, a tarifa real virá um pouco maior. Quando o extrato chegar, vira REAL">ESTIMADA</span>';
  if (feeBling == null) return '';
  if (_tarifaProvisoria(ck, feeReal, feeBling)) {
    const m = _BLING_SUBESTIMA[ck];
    return ' <span class="st" style="font-size:9px;background:#78350f55;color:#fbbf24;border-color:#f59e0b55" title="taxa que o Bling importou (' + m.bling_pct + '). A tarifa REAL deste canal, que vem no extrato do marketplace, é ' + m.real_pct + ' — esta margem está OTIMISTA">PROVISÓRIA</span>';
  }
  return ' <span class="st ok" style="font-size:9px">BLING</span>';
}
/* ═══ 20/08 — TARIFA DO TIKTOK ESTIMADA PELA REGRA, NA HORA DA VENDA ═══════════════
   O Diego: "preciso sempre do mais próximo da realidade... realmente tem q trabalhar assim no
   tiktok? não tem mm como saber antes já certinho o lucro da venda de imediato?".
   Tem. A tabela do TikTok é determinística e está publicada (vigente desde 15/07/2026):
     · comissão      10% se o pedido for < R$ 50 · 6% de R$ 50 pra cima
     · taxa fixa     R$ 4,00 (< R$ 50) · R$ 6,00 (>= R$ 50) — POR ITEM, não por pedido
     · PTE           6% do produto (as duas lojas participam — confirmado pelo Diego em 19/08)
   Só o AFILIADO não dá pra prever: depende de a venda ter vindo de creator.
   Por que não usar a média do mês: a taxa fixa por item domina o pedido pequeno (R$ 4 num pedido
   de R$ 10 é 40%) e some no grande — média achata exatamente a diferença que decide preço. No
   pedido 3642 do print dele: produtos 10,90, Bling cobrou 1,23 (11%), a regra dá 5,74 (53%).
   A estimativa vale só enquanto o extrato não chega; quando chega, vira REAL e o selo troca. */
const TIKTOK_PTE = true;   // ambas as lojas no Programa de Frete Grátis
function tarifaEstimadaTikTok(valorProdutos, itens){
  const v = Number(valorProdutos) || 0;
  if (!(v > 0)) return null;
  const abaixo = v < 50;
  const nItens = Math.max(1, Number(itens) || 1);
  const comissao = v * (abaixo ? 0.10 : 0.06);
  const fixa = (abaixo ? 4 : 6) * nItens;
  const pte = TIKTOK_PTE ? v * 0.06 : 0;
  return Math.round((comissao + fixa + pte) * 100) / 100;
}
/* ═══ MADEIRA MADEIRA — A COMISSÃO É POR GRUPO DO PRODUTO (19/12/2026) ═══
   O dono colou a tabela do Portal do MM (Termos › Comissões) e disse: "é por produto. Luminárias caem no Iluminação. Tudo q é
   ferramentas, no grupo de ferramentas. É fácil. Só analisar os nossos itens e conseguirá saber o que é o que".
   Antes o painel usava UM % pro canal inteiro (17,6%, ou o da ⚙️): a lixa (Ferramentas, 15%) pagava como luminária, e o
   móvel (19%) também — a margem do MM saía errada nos dois sentidos.
   Agora cada item do pedido é classificado pelo NOME (o do pedido, senão o do cadastro) num dos grupos da tabela, e a taxa do
   pedido é a média dos itens pesada pelo valor de cada um. O item que não casa com grupo nenhum NÃO é adivinhado: usa o % do
   canal (o da ⚙️, senão 17,6%, como era) e aparece na lista da ⚙️ pra o dono dizer de que grupo é.
   A ordem dos grupos importa — fica o PRIMEIRO que casar, o mais específico na frente ("luminária de mesa" é Iluminação, não
   Móveis; "mesa de serra" é Ferramentas). Os termos são nomes de produto inteiros (nunca um pedaço de palavra), sem acento.
   Madeira Envios (taxa fixa): R$ 5,00 por pedido leve e R$ 15,00 por pedido pesado. A tabela não diz onde o leve vira pesado:
   segue R$ 5,00 por pedido (como era) até o dono mandar o critério.
   ⚠️ O Mês e o Ano (o histórico, no servidor) usam a MESMA regra: de `const MM_GRUPOS` até o fim do `grupoMadeira` há uma
   cópia fiel em lib/checkout/madeira-comissao.js — mudou aqui, mude lá (scripts/teste-historico-madeira-grupos.js compara
   letra por letra e diz a linha que divergiu). O 17,6 e os R$ 5,00 também moram lá (TAXA_SEM_GRUPO, FIXA_POR_PEDIDO). */
const MM_GRUPOS = [
  ['Iluminação', 17.6, ['luminaria','lustre','pendente','arandela','plafon','spot','refletor','lampada','abajur','balizador','fita led','fita de led','painel led','painel de led','luz de emergencia','trilho eletrificado','cordao de luz','mangueira led','mangueira de led']],
  ['Ar Condicionado', 14.5, ['ar condicionado']],
  ['Ferramentas', 15, ['ferramenta','lixa','lixadeira','disco de corte','disco de desbaste','disco flap','disco diamantado','disco de lixa','disco de polimento','cinta abrasiva','cinta de lixa','folha de lixa','rebolo','broca','serra','serrote','furadeira','parafusadeira','esmerilhadeira','retifica','tupia','plaina','politriz','martelete','martelo','marreta','alicate','chave de fenda','chave philips','chave phillips','chave allen','chave inglesa','chave de boca','chave combinada','chave catraca','chave de grifo','jogo de chave','jogo de soquete','soquete','trena','esquadro','paquimetro','estilete','formao','serra copo','pistola de pintura','pistola de cola','soprador termico','ferro de solda','maquina de solda','inversora de solda','compressor de ar','lavadora de alta pressao','rebitadeira','rebitador','grampeador','morsa','sargento','torques','escova de aco','pedra de afiar','nivel a laser','nivel de bolha','caixa de ferramenta','maleta de ferramenta','fresa','desempenadeira','colher de pedreiro','espatula','pe de cabra','arco de serra','macarico']],
  ['Eletroportáteis', 15, ['liquidificador','batedeira','ventilador','circulador de ar','ferro de passar','aspirador','sanduicheira','air fryer','fritadeira','cafeteira','mixer','espremedor','multiprocessador','processador de alimento','torradeira','chaleira eletrica','secador de cabelo','chapinha','umidificador','purificador de agua','panela eletrica','panela de arroz','grill eletrico']],
  ['Eletrodomésticos', 14.5, ['geladeira','refrigerador','freezer','frigobar','fogao','cooktop','micro ondas','microondas','maquina de lavar','lava e seca','lava louca','secadora de roupa','coifa','depurador','adega climatizada']],
  ['Áudio', 16, ['caixa de som','caixa acustica','soundbar','fone de ouvido','headphone','headset','microfone','amplificador','home theater','subwoofer','toca disco','vitrola']],
  ['TV e Vídeo', 14.5, ['televisao','televisor','smart tv','projetor','tv box','conversor digital']],
  ['Acabamentos de Construção', 17.6, ['torneira','ducha','chuveiro','cuba','vaso sanitario','bacia sanitaria','assento sanitario','porcelanato','revestimento','rodape','azulejo','sifao','valvula de descarga','ralo','tinta','verniz','massa corrida','papel de parede','fechadura digital']],
  ['Materiais Básicos de Construção', 15, ['cimento','argamassa','rejunte','tubo pvc','tubo de pvc','eletroduto','disjuntor','fio eletrico','cabo flexivel','caixa d agua','telha','tijolo','vergalhao','manta asfaltica','impermeabilizante']],
  ['Ferragens', 17.6, ['dobradica','fechadura','puxador','corredica','cadeado','trinco','ferrolho','rodizio','parafuso','prego','arruela','mao francesa','cantoneira','olho magico','macaneta','abracadeira']],
  ['Estofados', 19, ['sofa','poltrona','puff','pufe','recamier','namoradeira','colchao']],
  ['Moda Casa', 19, ['jogo de cama','roupa de cama','lencol','edredom','cobertor','travesseiro','toalha','colcha','fronha','panela','frigideira','faqueiro','talher','garrafa termica','lixeira','varal','tabua de passar','escorredor','organizador','cortina','tapete','almofada']],
  ['Decoração', 19, ['quadro decorativo','espelho','relogio de parede','porta retrato','planta artificial','vaso decorativo','enfeite','adesivo de parede','persiana']],
  ['Móveis', 19, ['banqueta','cadeira','mesa','escrivaninha','estante','armario','guarda roupa','rack','painel para tv','painel tv','comoda','criado mudo','sapateira','prateleira','nicho','aparador','buffet','cristaleira','cama','beliche','berco','banco','penteadeira','gaveteiro','balcao']],
];
const _mmTexto = t => ' ' + String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
/* cada termo vira "palavra inteira, com ou sem plural": 'disco de corte' casa "Discos de Corte" e não "discoteca".
   (Codex #1421) O plural do português não é só "s/es": fogão → fogões, colchão → colchões, mão → mãos; painel → painéis,
   varal → varais, lençol → lençóis; funil → funis; edredom → edredons. As palavrinhas de ligação (de, para…) ficam como estão. */
const _MM_LIGA = { de: 1, da: 1, do: 1, para: 1, com: 1, a: 1, e: 1, d: 1 };
const _mmPlural = w => _MM_LIGA[w] ? w
  : /ao$/.test(w) ? w.slice(0, -2) + '(?:ao|aos|oes|aes)'
  : /[aeou]l$/.test(w) ? w.slice(0, -1) + '(?:l|is)'
  : /il$/.test(w) ? w.slice(0, -2) + '(?:il|is|eis)'
  : /m$/.test(w) ? w.slice(0, -1) + '(?:m|ns)'
  : w + '(?:s|es)?';
const _MM_RE = MM_GRUPOS.map(g => new RegExp(' (?:' + g[2].map(t => t.split(' ').map(_mmPlural).join(' ')).join('|') + ') '));
function grupoMadeira(nome){   // → { grupo, pct } · null = não casou com grupo nenhum (não adivinha)
  const t = _mmTexto(nome);
  for (let i = 0; i < MM_GRUPOS.length; i++) if (_MM_RE[i].test(t)) return { grupo: MM_GRUPOS[i][0], pct: MM_GRUPOS[i][1] };
  return null;
}
/* 27/12: quanto da taxa fixa do Madeira Envios falta na comissão que veio do Bling. Ele traz um percentual só, o do canal, sem os R$ 5,00 (89 de 89
   pedidos da GOOD: 17,6% certinhos do valor) → 5. Já é a tarifa inteira, com os R$ 5,00 (`tabela` = a do pedido, por grupo; ou a do % do canal) → 0:
   vem primeiro, porque 15% + R$ 5 pode dar o mesmo que outro percentual (Codex #2188). Outro número não se adivinha → null, fica como veio.
   `linhas`: em quantas linhas a comissão foi repartida (cada uma arredondou o centavo dela) */
function fixaQueFaltaMadeira(comissao, valor, txCanal, tabela, linhas){
  const c = Number(comissao), v = Number(valor), folga = 0.0151 + 0.005 * (linhas || 1), e = x => Math.abs(c - x) <= folga, canal = [Number(txCanal), 17.6].filter(p => p > 0).map(p => v * p / 100);
  if (!(c > 0) || !(v > 0)) return null;
  if (e(Number(tabela)) || canal.some(x => e(x + 5))) return 0;
  return canal.some(e) ? 5 : null;
}
const _mmNomeNoPedido = it => (it && (it.descricao || it.titulo || it.nome)) || '';
const _mmNomeDoItem = it => _mmNomeNoPedido(it) || (it && typeof SKUINFO !== 'undefined' && SKUINFO[it.sku] && SKUINFO[it.sku].nome) || '';
/* (Codex #1421) O item que veio SEM nome no pedido depende do cadastro (SKUINFO), que chega depois e aos poucos. Quando o
   nome que chegou põe um item do MM num grupo, a comissão dele muda — e com ela os cards do topo, não só a Análise: quem
   busca os nomes pergunta aqui e, se mudou, refaz a tela inteira. → algum destes SKUs é de um item assim, nos pedidos da tela? */
function nomesMudamMadeira(skus){
  if (!skus || !skus.length) return false;
  const novos = new Set(skus.map(String));
  return (_pedidosDaTela || []).some(h => h && canalKey(h.marketplace) === 'madeira' && (h.itens || []).some(it =>
    it && it.sku != null && novos.has(String(it.sku)) && !_mmNomeNoPedido(it) && !!grupoMadeira(_mmNomeDoItem(it))));
}
const _mmValorDoItem = it => { const v = Number(it && it.valor_total); if (isFinite(v) && v > 0) return v; const u = Number(it && (it.valor || it.preco)) || 0; return u > 0 ? u * (Number(it.qtd) || 1) : 0; };
/* a taxa (%) de UM pedido do MM: a média dos itens pesada pelo valor; o item sem grupo entra com `txSemGrupo` (o % do canal).
   Sem valor em item nenhum (pedido antigo), a média simples. → { pct, semGrupo: quantos itens ficaram no % do canal, itens } */
function taxaMadeiraDoPedido(h, txSemGrupo){
  const itens = (h && h.itens) || [];
  let base = 0, com = 0, soma = 0, semGrupo = 0;
  const det = itens.map(it => {
    const g = grupoMadeira(_mmNomeDoItem(it)), pct = g ? g.pct : txSemGrupo, w = _mmValorDoItem(it);
    if (!g) semGrupo++;
    base += w; com += w * pct; soma += pct;
    return { sku: it && it.sku, nome: _mmNomeDoItem(it), grupo: g ? g.grupo : null, pct: pct, valor: w, qtd: Number(it && it.qtd) || 1 };
  });
  const pct = !itens.length ? txSemGrupo : (base > 0 ? com / base : soma / itens.length);
  return { pct: pct, semGrupo: semGrupo, itens: det };
}
/* os R$ 5,00 do Madeira Envios que a tarifa deste pedido do MM ainda não tem: a da tabela nunca tem; a do Bling, o que o
   `fixaQueFaltaMadeira` disser (uma conta só pro card do topo e pra linha do pedido) */
function fixaMadeiraDoPedido(h, valor){
  if (h.tarifa_ml != null && isFinite(Number(h.tarifa_ml))) return 0;
  const bling = Number(h.taxa_mkt), tx = Number(CFG.taxas.madeira) > 0 ? Number(CFG.taxas.madeira) : 17.6;
  return !(bling > 0) ? 5 : (fixaQueFaltaMadeira(bling, valor, tx, Number(valor) * taxaMadeiraDoPedido(h, tx).pct / 100 + 5) || 0);
}
/* pra ⚙️: os produtos do MM nos pedidos que estão na tela, cada um com o grupo que pegou — os sem grupo primeiro */
function madeiraNoPeriodo(pedidos, txSemGrupo){
  const por = new Map();
  (pedidos || []).forEach(h => {
    if (!h || canalKey(h.marketplace) !== 'madeira') return;
    taxaMadeiraDoPedido(h, txSemGrupo).itens.forEach(x => {
      const k = String(x.sku || x.nome || '?');
      const o = por.get(k) || { sku: x.sku || '', nome: x.nome, grupo: x.grupo, pct: x.pct, un: 0, valor: 0 };
      if (!o.nome && x.nome) { o.nome = x.nome; o.grupo = x.grupo; o.pct = x.pct; }
      o.un += x.qtd; o.valor = Math.round((o.valor + x.valor) * 100) / 100;
      por.set(k, o);
    });
  });
  const todos = Array.from(por.values()).sort((a, b) => (a.grupo ? 1 : 0) - (b.grupo ? 1 : 0) || b.valor - a.valor);
  return { produtos: todos, semGrupo: todos.filter(x => !x.grupo).length, comGrupo: todos.filter(x => x.grupo).length };
}
/* 15/12 (Codex A094/A095) — O FRETE DO PEDIDO, UMA DECISÃO SÓ pro card do topo (MC) e pra linha do pedido (calcPL). Cada um
   tinha a sua cascata, e elas discordavam: (1) na Magalu de coparticipação PROVISÓRIA (sem o repasse líquido) o pedido
   descontava o frete estimado e o topo não (venda 100, imposto 10, custo 40, comissão 10, frete previsto 8: topo 40,
   pedido 32 — o certo é 32 nos dois); (2) na Shopee de escrow FECHADO o frete do Bling (frete_mkt) passava na frente do
   escrow e saía da margem, mas o repasse fechado JÁ é líquido do frete (repasse 80, imposto 10, custo 40: 22 nos dois com
   o frete do Bling repetido — o certo é 30). Agora o escrow fechado vem antes do frete do Bling; o motoboy do Flex (serviço
   de fora, comprovado na ⚙️) continua na frente e continua saindo da margem.
   → { frV: o frete do vendedor exibido, frFonte, paraMC: o que sai da margem, embutido: o que já vem descontado no repasse } */
function freteDoPedido(h){
  const ck = canalKey(h.marketplace);
  const num = v => (v!=null && isFinite(Number(v))) ? Number(v) : null;
  let frV = null, frFonte = null;
  if (h.peca_garantia) { frV = 0; frFonte = 'garantia'; }   // 27/12: o frete daquele número é da venda original (semTarifaRepetida)
  else if ((num(h.frete_ml)||0) > 0) { frV = Number(h.frete_ml); frFonte = 'ml'; }   // 0 nao e frete real: deixa cair no Bling/FLEX (senao o custo do motoboy sumia)
  else if (ck==='magalu' && (num(h.mag_frete_copart)||0) > 0) { frV = Number(h.mag_frete_copart); frFonte = 'magalu'; }   // frete de coparticipação Magalu (o frete REAL desse canal — não é motoboy, é logística Magalu)
  /* 24/12/2026 (Codex, #1741): coparticipação ZERO LIQUIDADA é fato (fonte 'real'; preço unitário abaixo de R$ 79, VAPT): a loja
     não paga frete. Sem este ramo caía no frete do Bling (frete_mkt) e descontava da margem um frete que o Magalu não cobrou. */
  /* 26/12: o zero PREVISTO também: é o Vapt, que não paga coparticipação (sem saber a entrega ou a medida, a fonte é 'sem', não 'prov') */
  else if (ck==='magalu' && (h.mag_frete_fonte==='real' || h.mag_frete_fonte==='prov') && num(h.mag_frete_copart)===0) { frV = 0; frFonte = 'magalu'; }
  else if (h.flex) { const fx = flexDe(ck); if (fx!=null && fx>0) { frV = fx; frFonte = 'flex'; } }   // d52: FLEX deduz o MOTOBOY da config — o "frete" que o Bling importa num flex é o frete do COMPRADOR (entra como crédito via escrow), não custo do vendedor (caso BRS 260722C6YRDNC0)
  /* 12/09 — SHOPEE: frete ZERO só vale quando o escrow FECHOU. O 4407 mostrou que tarifa
     REAL não prova fechamento (a dele veio de escrow provisório, sem o seguro de envio de
     0,49 que entrou depois), então usar a tarifa como prova subestimaria custo — o pecado
     oposto ao do selo. Com escrow_final o zero é fato e a linha fica fechada; sem ele, o
     ⏳ AGUARDANDO continua e a releitura do escrow (que agora insiste até fechar) traz o
     número certo sozinha.
     Codex #389: frete ZERO valia pra TODO pedido Shopee fechado, mas quando o
     final_shipping_fee negativo não é totalmente coberto pelo frete do comprador sobra
     custo REAL de frete pro vendedor (a mesma identidade de lib/shopee-escrow.js:
     frete_liquido_vendedor = -(comprador + final)). Zerar ali subestimava o "Frete
     vendedor" e o total do período — o mesmo pecado que o escrow_final foi criado pra evitar.
     15/12 (Codex A095): ANTES do frete do Bling — o escrow fechado é o número da Shopee; o do Bling é cópia dele. */
  else if (ck==='shopee' && h.escrow_final) {
    frV = ((num(h.frete_vendedor_shopee)||0) > 0) ? Number(h.frete_vendedor_shopee) : 0;
    frFonte = frV>0 ? 'escrow' : 'escrow-zero';
  }
  else if ((num(h.frete_mkt)||0) > 0) { frV = Number(h.frete_mkt); frFonte = 'bling'; }
  // M.C.: quando o pedido Magalu LIQUIDOU, renda_canal (saldo líquido oficial) JÁ desconta o frete real —
  // então o frete Magalu que aparece em frV é só pra EXIBIÇÃO e não pode ser descontado de novo (senão conta 2x).
  // No provisório (renda_canal null), a tarifa é só comissão, então o frete de frV É descontado (correto).
  // Codex #389: mesma regra do Magalu — quando o frete vendedor Shopee vem do PRÓPRIO
  // escrow (frFonte 'escrow'/'escrow-zero'), o repasse (rendaCanal) já é líquido dele.
  const temRenda = (num(h.renda_canal)||0) > 0;
  const noRepasse = temRenda && ((ck==='magalu' && frFonte==='magalu') || (ck==='shopee' && (frFonte==='escrow' || frFonte==='escrow-zero')));
  /* o que já veio descontado no repasse é medido À PARTE da fonte escolhida pra margem (Codex #1345): no Flex da Shopee
     fechada o motoboy sai da margem E o frete do escrow continua sendo frete (no card Taxas e Fretes) — são dois custos */
  let embutido = 0;
  if (temRenda && ck==='shopee' && h.escrow_final) embutido = Math.max(0, num(h.frete_vendedor_shopee)||0);
  else if (temRenda && ck==='magalu') embutido = Math.max(0, num(h.mag_frete_copart)||0);
  return { frV, frFonte, paraMC: noRepasse ? 0 : (frV||0), embutido };
}
/* 14/12 (o Diego: "isso é magalu […] Mas se passo o cursor em cima do aguardando, diz falando de Shopee") o ⏳ AGUARDANDO do frete
   vale pra qualquer canal (a linha tem M.C. e ainda não tem frete do vendedor), mas o texto explicava SÓ a Shopee. Agora cada canal
   diz o porquê dele: → { aviso: o texto do selo, mc: o motivo curto que entra no ⏳ da M.C. } */
function freteAguardandoTexto(ck){
  if(ck==='shopee') return { aviso:'na Shopee o frete do vendedor s\u00f3 assenta no escrow perto da conclus\u00e3o; a noturna regrava e preenche sozinha', mc:'na Shopee ele s\u00f3 assenta no escrow perto da conclus\u00e3o do pedido' };
  if(ck==='magalu') return { aviso:'na Magalu o frete de coparticipa\u00e7\u00e3o deste pedido ainda n\u00e3o p\u00f4de ser estimado (o SKU ainda n\u00e3o tem frete real no hist\u00f3rico e o cadastro no Bling est\u00e1 sem as medidas, ou o Bling n\u00e3o respondeu); a rotina tenta de novo sozinha, e o frete REAL entra quando a Magalu entregar', mc:'na Magalu o frete n\u00e3o p\u00f4de ser estimado; o real entra quando a Magalu entregar' };
  return { aviso:'o frete do vendedor deste pedido ainda n\u00e3o chegou do marketplace; quando chegar, entra sozinho', mc:'o frete do vendedor ainda n\u00e3o chegou do marketplace' };
}
/* o pedido com lucro calculado e SEM o frete do vendedor: o lucro dele está sem esse custo, e é provisório. Uma regra só pra lista da Análise, pra busca e pro TOP Produtos (01/01/2027, GPT GD12).
   Não é pendência: o repasse da Shopee fechado, o frete que o ML já respondeu (e não cobrou da loja) e a venda com mais de 10 dias (Codex #365: frete que não veio até lá é zero legítimo) */
function fretePendente(h, P){
  if(!P || P.mc==null || P.frV!=null || h._cancelado || h.escrow_final || Number(h.ml_costs_v3)>0 || Number(h.ml_real)>=2) return false;
  const d = new Date(String(h.venda_dia||h.data||'')).getTime(); return isFinite(d) && Date.now()-d < 10*86400000;
}
function calcPL(h){
  const mes = diaVenda(h).slice(0,7);
  const ck = canalKey(h.marketplace);
  const rp = (h.vprod_nf!=null&&isFinite(Number(h.vprod_nf)))?Number(h.vprod_nf):(((h.itens||[]).reduce((a,i)=>a+(Number(i.valor_total)||0),0))||null);
  const tot = (h.valor!=null&&isFinite(Number(h.valor)))?Number(h.valor):null;
  const frete = (tot!=null&&rp!=null)?tot-rp:null;
  const imp = impostoDe(diaVenda(h), h.uf, h.imposto_nota), aliq = imp.pct;   /* 01/01/2027: no Lucro Presumido, o % do estado do cliente */
  const imposto = (aliq!=null&&tot!=null)?tot*aliq/100:null;
  const feeReal = (h.tarifa_ml!=null&&isFinite(Number(h.tarifa_ml)))?Number(h.tarifa_ml):_plMLFee[h.id];
  const feeBling = (h.taxa_mkt!=null&&isFinite(Number(h.taxa_mkt))&&Number(h.taxa_mkt)>0)?Number(h.taxa_mkt):null;   // 💎 comissão importada pelo Bling (TikTok/Shopee/Magalu)
  let tx = CFG.taxas[ck];
  if(tx != null && !(Number(tx) > 0)) tx = null;   // idem: 0 salvo = nao configurado
  /* d50: tabela oficial MM (Diego 22/07) — padrão 17,6%. 19/12: a comissão é por GRUPO do produto (taxaMadeiraDoPedido); o
     item sem grupo fica no % do canal (o da ⚙️, senão 17,6) */
  const mmTaxa = (ck==='madeira') ? taxaMadeiraDoPedido(h, tx!=null ? Number(tx) : 17.6) : null;
  if(mmTaxa) tx = mmTaxa.pct;
  /* No TikTok a taxa do Bling é ~12% cravados, sem a fixa por item — sempre otimista. A regra
     oficial é melhor que ela em todo pedido, então entra na frente. O extrato (feeReal) continua
     mandando quando existe. */
  /* Codex (P2): a tabela só passou a valer em 15/07/2026 — antes disso era outra (6% para todos,
     fixa de R$ 4). Pedido antigo aberto pela busca teria a tarifa da época trocada por uma que não
     existia, e a margem sairia errada. E a base é o valor EFETIVO da venda (com desconto), o mesmo
     que a margem reconhece: produtos de R$ 55 vendidos por R$ 45 pagam pela faixa de ABAIXO de 50. */
  const _tkRegraDe = '2026-07-15';
  // o mesmo critério do rpEf lá embaixo (NF menor que a soma dos itens = desconto ao cliente):
  // aqui ele ainda não foi declarado, e usá-lo antes daria erro de inicialização.
  const _rpTk = (tot != null && rp != null && tot < rp) ? tot : rp;
  const feeEstTk = (ck==='tiktok' && feeReal==null && diaVenda(h) >= _tkRegraDe)
      ? tarifaEstimadaTikTok(_rpTk, (h.itens||[]).reduce((a,i)=>a+(Number(i.qtd)||1),0))
      : null;
  let tarifa = (feeReal!=null)?feeReal:(feeEstTk!=null?feeEstTk:(feeBling!=null?feeBling:((tx!=null&&rp!=null)?rp*tx/100:null)));
  if(ck==='madeira' && tarifa!=null) tarifa += fixaMadeiraDoPedido(h, rp);   // Madeira Envios: taxa fixa R$ 5,00 por pedido
  let custo=0, cusUn=0, unTot=0;
  (h.itens||[]).forEach(it=>{ const q=Number(it.qtd||1); unTot+=q; let c=(it.custo!=null&&isFinite(Number(it.custo)))?Number(it.custo):null; if(c==null){ const inf=SKUINFO[it.sku]; if(inf&&inf.custo!=null) c=Number(inf.custo); } if(c!=null){ custo+=c*q; cusUn+=q; } });   // 27/07: custo do SERVIDOR (banco _custos.json) primeiro; SKUINFO é reserva — antes a Análise e os cards usavam fontes diferentes e davam lucros diferentes
  const custoOk = cusUn===unTot && unTot>0;
  const _fr = freteDoPedido(h);   /* 15/12 (Codex A094/A095): a mesma decisão do card do topo */
  const frV = _fr.frV, frFonte = _fr.frFonte;
  /* Codex (P2, PR#133): o ramo da renda oficial não usa `tarifa` em conta nenhuma, mas o
     predicado exigia — pedido de tarifa zero/subsidiada com repasse conhecido ficava com M.C.
     nula e FORA dos totais de margem. Renda oficial válida satisfaz a exigência de tarifa. */
  /* `rendaCanal` só é declarado mais abaixo — usar a const aqui daria ReferenceError (TDZ) e
     derrubaria o dashboard inteiro, que o node --check não pega. Checagem direta no campo. */
  const _temRendaOficial = (h.renda_canal!=null && isFinite(Number(h.renda_canal)) && Number(h.renda_canal)>0);
  const completo = [rp,imposto].every(v=>v!=null) && (tarifa!=null || _temRendaOficial) && custoOk;
  // ESTORNO do ML (compensação de envio, típica do Flex): crédito que o ML devolve pra loja — SOMA na M.C.
  const credito = (h.credito_ml!=null && isFinite(Number(h.credito_ml)) && Number(h.credito_ml)!==0) ? Number(h.credito_ml) : null;
  // d51: FINO no centavo (caso BRS 260722C6YRDNC0 x extrato Shopee) —
  // (a) NF menor que a soma dos itens = DESCONTO dado ao cliente: a receita efetiva de produto é o tot (o que o comprador pagou), não o preço cheio;
  // (b) frete que o COMPRADOR paga (capturado do escrow da Shopee, buyer_paid_shipping_fee) entra como crédito na M.C.
  const rpEf = (tot!=null && rp!=null && tot < rp) ? tot : rp;
  const desconto = (tot!=null && rp!=null && tot < rp) ? Math.round((rp-tot)*100)/100 : null;
  const freteRec = (h.frete_recebido!=null && isFinite(Number(h.frete_recebido)) && Number(h.frete_recebido)>0) ? Number(h.frete_recebido) : null;
  // d53: RENDA OFICIAL do canal (escrow da Shopee) — o depósito exato: já liquida taxas, moedas Shopee, cupons e frete do comprador.
  // Quando existe, a M.C. ancora nela (e NÃO soma tarifa/desconto/freteRec de novo — tudo já está dentro).
  const rendaCanal = (h.renda_canal!=null && isFinite(Number(h.renda_canal)) && Number(h.renda_canal)>0) ? Number(h.renda_canal) : null;
  // Magalu: fonte do frete de coparticipação embutido na tarifa — 'real' (liquidado, da API),
  // 'prov' (estimado pela tabela/histórico, ainda vai mudar) ou null. Governa a cor no painel.
  const magFreteFonte = (ck==='magalu' && h.mag_frete_fonte) ? h.mag_frete_fonte : null;
  const magFreteCopart = (ck==='magalu' && h.mag_frete_copart!=null && isFinite(Number(h.mag_frete_copart))) ? Number(h.mag_frete_copart) : null;
  const frVparaMC = _fr.paraMC;   // o frete que já vem descontado no repasse (Magalu liquidada, Shopee fechada) não sai de novo — freteDoPedido
  const mc = completo? (rendaCanal!=null ? (rendaCanal-imposto-custo-frVparaMC+(credito||0)) : (rpEf-imposto-tarifa-custo-frVparaMC+(credito||0)+(freteRec||0))) : null;
  return {mes,ck,rp,feeEstTk,rpEf,desconto,freteRec,rendaCanal,tot,frete,aliq,imp,imposto,feeReal,feeBling,tx,tarifa,custo,cusUn,unTot,custoOk,frV,frFonte,credito,completo,mc,magFreteFonte,magFreteCopart,mmTaxa};
}
/* de onde veio a tarifa do pedido — a coluna da planilha da Análise (19/12: o MM diz que foi pela tabela de grupos).
   01/01/2027 (GPT GD08): na MESMA ordem em que o calcPL escolhe o valor. Faltava a regra do TikTok, que passa na frente da taxa do Bling: o Excel escrevia R$ 18,00 (a regra) com o rótulo
   "Bling" (que dizia R$ 12,00). E o REAL é do canal da venda: dizia "ML" também na Shopee e no TikTok. */
function fonteDaTarifa(P){
  if(P.feeReal!=null) return 'REAL ('+nomeCanal(P.ck)+')';
  if(P.feeEstTk!=null) return 'estimada pela regra do TikTok';
  if(P.feeBling!=null) return P.mmTaxa && P.tarifa>P.feeBling ? 'Bling + R$ 5,00 do Madeira Envios' : 'Bling';
  if(P.mmTaxa) return 'tabela MM por grupo'+(P.mmTaxa.semGrupo?' ('+P.mmTaxa.semGrupo+' item(ns) sem grupo: % do canal)':'');
  return P.tx!=null ? '% configurada' : '';
}
/* de onde veio o frete do vendedor, na ordem do freteDoPedido. Faltavam o do repasse da Shopee e o da peça em garantia, que saíam sem rótulo */
function fonteDoFrete(P){
  if(P.frFonte==='magalu') return 'Magalu '+(P.magFreteFonte==='prov'?'previsto':'real');
  return {ml:'real ML', bling:'Bling', flex:'FLEX (config)', escrow:'repasse da Shopee', 'escrow-zero':'repasse da Shopee', garantia:'peça em garantia'}[P.frFonte] || '';
}
