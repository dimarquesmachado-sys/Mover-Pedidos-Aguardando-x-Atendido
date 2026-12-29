'use strict';
/* ═══ MADEIRA MADEIRA — A COMISSÃO PELO GRUPO DO PRODUTO, NO SERVIDOR (19/12/2026) ═══

   O dono colou a tabela do Portal do MM (Termos › Comissões) e disse: "é por produto. Luminárias caem no Iluminação. Tudo q é
   ferramentas, no grupo de ferramentas. É fácil. Só analisar os nossos itens e conseguirá saber o que é o que". O #1421 pôs
   a tabela na TELA (hoje, ontem, 7 dias, a Análise e a busca dos dias recentes). O Mês e o Ano leem o histórico gravado
   (`vendas_historico`), onde o pedido do MM sem a comissão do Bling fica com a comissão AUSENTE e a margem FORA da conta —
   o mesmo pedido tinha margem no "7 dias" e não tinha no "Mês" (apontamento do Codex no #1421). É o padrão que o dono já
   cobrou no TikTok e no frete da Magalu: "já ajusta pra resolver em qqer marketplace e pra todos e sempre" — o que o
   período curto completa, o longo também completa.

   AQUI: a MESMA regra da tela, aplicada nas LINHAS do histórico antes de qualquer leitura somar (o agregado do período, a
   lista de pedidos e a busca — lib/checkout/historico). O pedido do MM sem comissão gravada ganha:
     · comissão = Σ (valor do item × % do grupo dele) + R$ 5,00 do Madeira Envios, uma vez por pedido (a mesma conta do
       `calcPL` da tela: valor × taxa + 5), repartida pelas linhas pelo valor de cada uma — fonte `estimado`;
     · frete do vendedor = 0 quando não veio do Bling (no MM o frete do vendedor É a taxa fixa do Madeira Envios, que já
       está na comissão acima — a tela também não desconta outro) — fonte `estimado`;
     · a margem GRAVADA (linha antiga, de antes de a fonte existir: foi gravada com comissão zero) perde a comissão estimada;
       a margem nula é reconstruída pela regra de sempre do leitor (custo, imposto e despesas conhecidos).
   O pedido que TEM comissão gravada (> 0, a do Bling): a comissão é a dele, e entram só os R$ 5,00 do Madeira Envios (27/12: o Bling traz o
   percentual e nada da taxa fixa; os 116 pedidos do ano da GOOD ficavam sem lucro por falta do frete). Comissão que não é o percentual
   do canal nem a tarifa inteira não muda. O zero CONFIRMADO (a peça em garantia, vigia-vendas) também não. O item que não casa com grupo nenhum usa o % do canal (o da
   ⚙️ — `taxas.madeira` do _config-fiscal.json —, senão 17,6%), como na tela. Nada é regravado no banco: a tabela mudou, a
   leitura seguinte já sai com a nova.

   ⚠️ A REGRA ABAIXO (a tabela e o classificador) É CÓPIA FIEL do bloco da tela (lib/checkout/painel/dashboard-conta-do-pedido.js) — a
   tela roda no navegador e não importa módulo. `scripts/teste-historico-madeira-grupos.js` compara os dois blocos letra
   por letra: mudou um, mude o outro (o teste diz qual linha diverge). */

/* ══ a regra — igual à da tela, letra por letra ══ */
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
/* ══ fim da regra ══ */

const TAXA_SEM_GRUPO = 17.6;   /* o % do canal quando a ⚙️ não tem (o padrão da tela) */
const FIXA_POR_PEDIDO = 5;     /* Madeira Envios: R$ 5,00 por pedido (o pesado, R$ 15,00, espera o critério do dono) */
const _r2 = (v) => Math.round(v * 100) / 100;

/* o % do item SEM grupo: o da ⚙️ (config fiscal da empresa), senão o padrão — a mesma decisão do calcPL da tela */
function taxaDoCanal(cfgFiscal) {
  const t = cfgFiscal && cfgFiscal.taxas && cfgFiscal.taxas.madeira;
  return (t != null && Number.isFinite(Number(t)) && Number(t) > 0) ? Number(t) : TAXA_SEM_GRUPO;
}

/* A tarifa estimada de UM pedido do MM. linhas = [{ descricao, vp }] (o pedido inteiro)
   → null (sem valor pra calcular) | { alvo: a tarifa do pedido, partes: [a de cada linha, na ordem — somam o alvo], semGrupo }
   Cada linha leva a comissão dela (valor × % do grupo) mais a parte dela na taxa fixa, pelo valor; a última leva a sobra do
   centavo (o mesmo rateio do backfill). */
function tarifaDoPedido(linhas, txSemGrupo) {
  const ls = linhas || [];
  const vps = ls.map((x) => { const v = Number(x && x.vp); return (Number.isFinite(v) && v > 0) ? v : 0; });
  const vpTot = vps.reduce((a, v) => a + v, 0);
  if (!(vpTot > 0)) return null;
  const tx = (Number.isFinite(Number(txSemGrupo)) && Number(txSemGrupo) > 0) ? Number(txSemGrupo) : TAXA_SEM_GRUPO;
  let semGrupo = 0;
  const brutas = ls.map((x, i) => { const g = grupoMadeira(x && x.descricao); if (!g) semGrupo++; return vps[i] * (g ? g.pct : tx) / 100 + FIXA_POR_PEDIDO * vps[i] / vpTot; });
  const alvo = _r2(brutas.reduce((a, v) => a + v, 0));
  let sobra = alvo;
  const partes = brutas.map((b, i) => { const p = (i === ls.length - 1) ? sobra : _r2(b); sobra = _r2(sobra - p); return p; });
  return { alvo, partes, semGrupo };
}

const _ehMadeira = (l) => String((l && l.canal) || '').toLowerCase() === 'madeira';
/* o pedido da linha: o número do Bling + o dia (as leituras ordenam por dia e número — as linhas do pedido vêm juntas).
   Linha sem número não tem pedido pra fechar a conta (a taxa fixa é do pedido): fica como está. */
const _pedidoDe = (l) => { const n = String((l && l.numero_pedido) || '').trim(); return n ? String(l.data_venda || '').slice(0, 10) + '|' + n : ''; };

/* a comissão do Bling, mais o que falta da taxa fixa do pedido, repartido pelo valor (a última linha leva a sobra); sem saber, como veio */
function _comAFixa(ls, tx) {
  const vps = ls.map((l) => Math.max(0, Number(l.valor_produto) || 0)), tot = vps.reduce((a, v) => a + v, 0);
  const t = tarifaDoPedido(ls.map((l) => ({ descricao: l.descricao, vp: l.valor_produto })), tx), falta = fixaQueFaltaMadeira(ls.reduce((a, l) => a + (Number(l.comissao) || 0), 0), tot, tx, t && t.alvo, ls.length);
  if (falta == null) return ls;
  let sobra = falta;
  return ls.map((l, i) => {
    const p = i === ls.length - 1 ? sobra : _r2(falta * vps[i] / tot); sobra = _r2(sobra - p);
    return _somaTarifa(l, p, _r2((Number(l.comissao) || 0) + p));
  });
}
/* a linha com a comissão nova (`mais` = o que a margem gravada ainda não descontou) */
function _somaTarifa(l, mais, comissao) {
  const n = Object.assign({}, l, { comissao, comissao_fonte: mais === 0 && l.comissao_fonte === 'real' ? 'real' : 'estimado' });   /* nada mudou: segue confirmada (Codex #2188) */
  if (!(Number(l.frete_vendedor) > 0) && !(l.frete_fonte === 'real' && l.frete_vendedor != null)) { n.frete_vendedor = 0; n.frete_fonte = 'estimado'; }   /* o frete do MM é a taxa fixa, que já está na comissão */
  if (l.margem != null && Number.isFinite(Number(l.margem))) n.margem = _r2(Number(l.margem) - mais);   /* gravada sem essa parte */
  return n;
}

/* completa UM pedido do MM (todas as linhas dele). → as linhas (novas, quando mudou) e se estimou */
function _completarPedido(ls, tx) {
  if (ls.some((l) => Number(l.comissao) > 0)) return { linhas: _comAFixa(ls, tx), estimou: false };   /* a comissão veio (a do Bling): é ela */
  if (ls.every((l) => l.comissao != null && l.comissao_fonte === 'real')) return { linhas: ls, estimou: false };   /* zero confirmado: a peça em garantia */
  const t = tarifaDoPedido(ls.map((l) => ({ descricao: l.descricao, vp: l.valor_produto })), tx);
  if (!t) return { linhas: ls, estimou: false };
  return { estimou: true, semGrupo: t.semGrupo, linhas: ls.map((l, i) => _somaTarifa(l, t.partes[i], t.partes[i])) };
}

/* AS LINHAS DE UMA LEITURA QUE TRAZ PEDIDOS INTEIROS (a lista e a busca). Devolve a lista na MESMA ordem, com os pedidos do
   MM completados. cfgFiscal = o _config-fiscal.json da empresa. → { linhas, pedidos (quantos foram estimados) } */
function completarLinhas(linhas, cfgFiscal) {
  const tx = taxaDoCanal(cfgFiscal);
  const grupos = new Map();
  (linhas || []).forEach((l, i) => { if (!_ehMadeira(l)) return; const k = _pedidoDe(l); if (!k) return; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(i); });
  if (!grupos.size) return { linhas: linhas || [], pedidos: 0 };
  const saida = (linhas || []).slice();
  let pedidos = 0;
  for (const idx of grupos.values()) {
    const r = _completarPedido(idx.map((i) => linhas[i]), tx);
    if (r.estimou) pedidos++;
    idx.forEach((i, j) => { saida[i] = r.linhas[j]; });
  }
  return { linhas: saida, pedidos };
}

/* A LEITURA EM PÁGINAS (o agregado do período lê de 1.000 em 1.000, por dia e número do pedido). O pedido do MM que ficou
   no FIM de uma página cheia pode continuar na próxima: as linhas dele esperam a página seguinte (a taxa fixa e a decisão
   "veio comissão?" são do pedido inteiro). `ultima` = não vem mais página: nada fica esperando.
   → { passar(pagina, ultima) → as linhas pra somar agora, pedidos() → quantos foram estimados } */
function fluxo(cfgFiscal) {
  let espera = [], pedidos = 0;
  return {
    passar(pagina, ultima) {
      let ls = espera.concat(pagina || []);
      espera = [];
      if (!ultima && ls.length) {
        const kFim = _ehMadeira(ls[ls.length - 1]) ? _pedidoDe(ls[ls.length - 1]) : '';
        if (kFim) {
          let i = ls.length - 1;
          while (i > 0 && _ehMadeira(ls[i - 1]) && _pedidoDe(ls[i - 1]) === kFim) i--;
          espera = ls.slice(i); ls = ls.slice(0, i);
        }
      }
      const r = completarLinhas(ls, cfgFiscal);
      pedidos += r.pedidos;
      return r.linhas;
    },
    pedidos() { return pedidos; },
  };
}

module.exports = { MM_GRUPOS, grupoMadeira, fixaQueFaltaMadeira, TAXA_SEM_GRUPO, FIXA_POR_PEDIDO, taxaDoCanal, tarifaDoPedido, completarLinhas, fluxo };
