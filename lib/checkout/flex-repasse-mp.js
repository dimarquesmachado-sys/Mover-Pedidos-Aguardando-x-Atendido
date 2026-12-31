'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/checkout/flex-repasse-mp.js — O QUE O MERCADO LIVRE REPASSA PELO ENVIO NO FLEX (25/12/2026). As três empresas.

   No Flex quem entrega é o motoboy da loja (o custo da ⚙️) e o ML REPASSA um valor pelo envio: o que o comprador pagou (~R$ 10,99) ou
   a ajuda do ML (~R$ 1,49). As vendas do dia já somavam isso (`credito_ml`, do /shipments/costs); no histórico sumia — a fatura do ML
   não traz esse crédito (a distribuição de ml-billing › aplicarCreditosFlex nunca achou um "bônus de envio") e a tabela da Girassol
   nem tem a coluna. Medido na AMBTotal contra o extrato do Mercado Pago, venda a venda (outubro/2026): em 52 das 57 vendas Flex a
   diferença entre o que entrou no saldo e o dashboard é, no centavo, o lançamento `shipping` da venda.

   A fonte é o extrato (relatório de Liberações, lib/checkout/chat-extrato-mp — o arquivo baixado fica no disco): `shipping` menos
   `shipping_cancel` da venda. O histórico grava frete = motoboy − repasse, como o Flex da Shopee já faz (pode dar crédito).

   27/12/2026 — O FRETE QUE O COMPRADOR PAGOU JÁ DIZ O REPASSE. O dono, com "895 pedidos não confirmados" no Ano da AMBTotal: "Tem q achar solução …
   e configurar o motor corretamente pra pegar esses cálculos". O extrato só traz o repasse uns 9 dias depois da venda (e só existe de 01/10 em diante):
   até lá, e no ano todo, a venda ficava com o motoboy inteiro. Medido contra o extrato, de outubro a dezembro: em 86 de 86 vendas Flex em que o
   comprador pagou o frete, o ML repassou esse valor no centavo. E nas 2.643 vendas do ML que não são Flex (as três empresas) a nota nunca vale
   mais que os produtos. Então: valor da nota − produtos = o repasse, sabido na hora. O extrato, quando chega, manda (o estorno está nele).
   Na venda com frete grátis o ML ajuda com R$ 0,80 a R$ 1,50. 31/12/2026 — ESSE VALOR O ML TAMBÉM DIZ NA HORA, no custo do envio (o dono: "MLivre disponibiliza na hora … Não aguento mais fazer backfill"): quem pergunta
   e guarda é lib/checkout/flex-repasse-envio, e aqui ele vale (`do_ml`) até o extrato chegar. Sem nenhum dos três, o motoboy fica inteiro e a fonte é "estimado".

   NÃO SEI ≠ ZERO: sem token, sem relatório que cubra a liberação, ou venda ainda não liberada = null; o motoboy fica inteiro (como era)
   e a rodada conta (`_backfill.flex_ml`). Venda em que o ML também DESCONTOU envio não é adivinhada: null.
   E a soma só vale INTEIRA (Codex #1782): o estorno pode estar no relatório que não deu pra ler. Relatório que falhou = ninguém recebe
   repasse nesta rodada; dia sem relatório no meio = null pra venda que já tinha lançamento antes dele.
   PROVISÓRIO (auditoria de 25/12, item 18): o último relatório pode acabar no meio do dia, com o estorno depois dele. O valor vale, mas marcado;
   cada parte e o estado vão pro livro (lib/checkout/flex-repasse-livro), e a madrugada confere até ficar definitivo.
   ═════════════════════════════════════════════════════════════════════ */
const EXT = require('./chat-extrato-mp');
const LIBERA_ATE_DIAS = 60;   /* a venda é liberada depois da entrega; em reclamação, bem depois */
const JANELA_DIAS = 30;       /* (Codex #1782) os relatórios são diários e a leitura abre até 45 por vez: o período vai em janelas que cabem nela */
const ENVIO = new Set(['shipping', 'shipping_cancel']);
const COMPRADOR_MIN = 5, COMPRADOR_MAX = 25;   /* o ML cobra do comprador de R$ 7,99 a R$ 14,99 no Flex: fora disso não é o frete dele (desconto na nota, outra despesa) */
const cent = (v) => Math.round(v * 100) / 100;
/* o frete que o comprador pagou, em reais: o que a nota tem a mais que os produtos — ou null */
function doComprador(nota, produtos) { const v = cent(Number(nota) - Number(produtos)); return v >= COMPRADOR_MIN && v <= COMPRADOR_MAX ? v : null; }
/* o motoboy do ML na ⚙️ da empresa (`flex.ml`); config nunca salva ou ilegível = 12, o DEFAULT_FLEX.ml do dashboard */
function motoboyDe(config) { const v = ((config || {}).flex || {}).ml; return v != null && v !== '' && isFinite(Number(v)) ? Number(v) : 12; }

/* os lançamentos (e os dias SEM relatório no meio deles) → { vendas: Map(venda → centavos | null), pacotes: Map(pacote → centavos | null) } */
function somar(linhas, buracos) {
  const vendas = new Map(), pacotes = new Map();
  const poe = (m, k, x) => {
    if (!k) return;
    const s = m.get(k) || { n: 0, r: 0, e: 0, duvida: false, buraco: false };
    if ((buracos || []).some((g) => g >= x.dia)) s.buraco = true;
    if (ENVIO.has(x.descricao)) { s.n++; if (x.credito == null || x.debito == null) s.duvida = true; else if (x.descricao === 'shipping_cancel') s.e += x.debito - x.credito; else s.r += x.credito - x.debito; }
    if (x.envio !== 0) s.duvida = true;   /* o ML também cobrou envio nesta venda — ou não dá pra ler se cobrou (Codex #1782) */
    m.set(k, s);
  };
  for (const x of linhas) { poe(vendas, x.venda, x); poe(pacotes, x.pacote, x); }
  /* (Codex #1782) movimento de envio que não diz de QUAL venda é (o estorno de um carrinho traz só o pacote ou o envio, e há várias vendas
     nele): a parte de cada uma não se sabe — todas as que dividem aquele pacote ou envio ficam em dúvida. O mesmo pro pacote. */
  const duvidar = (m, dono) => {
    const pac = new Set(), rem = new Set();
    for (const x of linhas) if (!x[dono] && (ENVIO.has(x.descricao) || x.envio !== 0)) { if (x.pacote) pac.add(x.pacote); if (x.remessa) rem.add(x.remessa); }
    for (const x of linhas) if (x[dono] && (pac.has(x.pacote) || rem.has(x.remessa))) m.get(x[dono]).duvida = true;
  };
  duvidar(vendas, 'venda'); duvidar(pacotes, 'pacote');
  return { vendas, pacotes };
}
const somaDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const valor = (s) => (!s || !s.n || s.duvida || s.buraco ? null : Math.max(0, s.r - s.e) / 100);
const tokenDe = (o) => (o.tokenMP != null ? o.tokenMP : process.env['MP_ACCESS_TOKEN_' + String(o.empresa).toUpperCase()]);

/* { empresa, CACHE_DIR, de, ate, fetch?, tokenMP? } → { daVenda(numero_loja, { dia, motoboy, comprador? }?) → reais | null, partes(venda, dia, motoboy, comprador?) →
   { motoboy, repasse, estorno, frete, estado, do_comprador?, do_ml? }, anunciar() antes da troca, guardar(completo) depois, estado } — lê o extrato uma vez, na 1ª venda Flex */
function criar(o) {
  const estado = { com_repasse: 0, sem_repasse: 0, provisorios: 0, do_comprador: 0, valor: 0, erro: null };
  const registros = [], falhouLivro = (e) => { estado.erro_livro = String((e && e.message) || e).slice(0, 160); console.error('[flex] o livro do repasse não foi gravado:', estado.erro_livro); };
  let lido = null, furos = null;
  const ler = async () => {
    try {
      const token = tokenDe(o);
      if (!token) { estado.erro = 'sem o acesso ao Mercado Pago'; return null; }
      const de = String(o.de).slice(0, 10), fim = somaDias(String(o.ate).slice(0, 10), LIBERA_ATE_DIAS);
      const linhas = [], sem = []; let faltou = 0, semData = 0, ultimo = '';
      /* janelas sem dia repetido: cada lançamento (pelo dia da liberação) entra em uma só */
      for (let d = de; d <= fim; d = somaDias(d, JANELA_DIAS)) {
        const z = somaDias(d, JANELA_DIAS - 1);
        const a = await EXT.lancamentos({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, fetch: o.fetch || ((...x) => global.fetch(...x)), token }, { de: d, ate: z < fim ? z : fim });
        if (a.erro) { estado.erro = String(a.erro).slice(0, 160); return null; }
        for (const x of a.linhas) linhas.push(x);
        faltou += a.falharam.length + a.semTempo + a.naoLidos; semData += a.semDia;
        sem.push(...a.sem, ...a.parciais); for (const u of a.usados) if (u.ate > ultimo) ultimo = u.ate;
      }
      if (faltou) { estado.erro = faltou + ' relatório(s) não lidos'; return null; }
      if (semData) { estado.erro = 'lançamento sem data legível no extrato'; return null; }   /* pode ser o estorno de qualquer venda */
      furos = sem.slice();   /* os dias que os relatórios não cobrem POR INTEIRO — o último, quando acaba no meio do dia, é um deles */
      EXT.ligarPelaRemessa(linhas);   /* de novo, com tudo junto: o estorno que só traz o envio pode estar noutra janela */
      /* buraco é o que falta NO MEIO. O que vem depois do último relatório (e o resto do último dia dele) é o que ainda não aconteceu ou não
         foi publicado: vale pra toda venda recente, e contar como dúvida tiraria o repasse de todas — refazer o período atualiza */
      return somar(linhas, sem.filter((d) => d < ultimo));
    } catch (e) { estado.erro = String((e && e.message) || e).slice(0, 160); return null; }
  };
  const achar = async (nl) => {
    const k = String(nl == null ? '' : nl).trim();
    if (!lido) lido = ler();
    const m = await lido;
    return m && k ? (m.vendas.has(k) ? m.vendas.get(k) : m.pacotes.get(k)) : null;   /* o número da venda; no carrinho, o do pacote */
  };
  /* o que um extrato lido ANTES já disse desta venda (o livro). Vale mais que o frete do comprador quando o de hoje não abre ou não cobre: é nele que está o estorno, e refazer o
     dia sem ele devolvia como lucro o repasse que o ML já tinha tirado (Codex #2151). O que o livro só sabe pelo comprador não conta como extrato */
  const meses = new Map();
  const doLivro = (k, dia) => {
    const m = String(dia || '').slice(0, 7); if (!k || !/^\d{4}-\d{2}$/.test(m) || !o.CACHE_DIR) return null;
    if (!meses.has(m)) meses.set(m, require('./flex-repasse-livro').lerMes(o.CACHE_DIR, m).vendas);
    const l = meses.get(m)[k];
    return l && typeof l === 'object' && !l.do_comprador && !l.do_ml && (l.estado === 'final' || l.estado === 'provisorio') && typeof l.repasse === 'number' && l.repasse >= 0 ? { repasse: l.repasse, estorno: typeof l.estorno === 'number' ? l.estorno : 0, estado: l.estado } : null;
  };
  /* cada parte, em reais. Definitivo = coberto por inteiro até 60 dias depois da venda; aí a venda sem lançamento de envio é "não repassou" */
  const separar = (s, dia, motoboy, comprador, k) => {
    const v = valor(s), fechou = !!s && !s.duvida && !s.buraco && !!furos && !furos.some((f) => f >= dia && f <= somaDias(dia, LIBERA_ATE_DIAS)), sabe = v !== null || fechou;
    /* o extrato ainda não disse: vale o frete que o comprador pagou — menos na venda em que o ML também mexeu no envio (dúvida), que não se adivinha */
    const l = !sabe && !(s && s.duvida) ? doLivro(k, dia) : null;
    if (l) return { motoboy, repasse: l.repasse, estorno: l.estorno, frete: cent(motoboy - Math.max(0, l.repasse - l.estorno)), estado: l.estado };
    if (!sabe && comprador != null && !(s && s.duvida)) return { motoboy, repasse: comprador, estorno: 0, frete: cent(motoboy - comprador), estado: 'provisorio', do_comprador: true };
    const ml = !sabe && !(s && s.duvida) && o.CACHE_DIR ? require('./flex-repasse-envio').valor(o.CACHE_DIR, k, dia) : null;
    if (ml !== null) return { motoboy, repasse: ml, estorno: 0, frete: cent(motoboy - ml), estado: 'provisorio', do_ml: true };
    return { motoboy, repasse: sabe ? s.r / 100 : null, estorno: sabe ? s.e / 100 : null, frete: cent(motoboy - (v || 0)), estado: fechou ? 'final' : sabe ? 'provisorio' : 'sem_dado' };
  };
  return {
    estado,
    /* x: { dia, motoboy, comprador? } → o que o ML repassou (0 = conferido até o fim, não repassou), ou null = ninguém sabe */
    async daVenda(nl, x) {
      const s = await achar(nl), k = String(nl == null ? '' : nl).trim(); let v = valor(s);
      if (x && k && /^\d{4}-\d{2}-\d{2}$/.test(String(x.dia))) {
        const p = separar(s, x.dia, x.motoboy, x.comprador, k); if (p.estado === 'provisorio') estado.provisorios++; if (p.do_comprador) estado.do_comprador++; registros.push(Object.assign({ venda: k, dia: x.dia }, p));
        v = p.estado === 'sem_dado' ? null : cent(p.motoboy - p.frete);
      }
      if (v == null) estado.sem_repasse++;
      else { estado.com_repasse++; estado.valor = cent(estado.valor + v); }
      return v;
    },
    async partes(nl, dia, motoboy, comprador) { return separar(await achar(nl), dia, motoboy, comprador, String(nl == null ? '' : nl).trim()); },
    /* ANTES da troca (Codex #2128): o livro fica sabendo da venda, marcada `a_gravar`. Caindo entre a troca e o `guardar`, o acerto da madrugada confere
       a venda em vez de ela ficar "real" sem ninguém olhar o estorno. Falhou: a rodada segue, e diz */
    anunciar() { try { require('./flex-repasse-livro').anotar(o.CACHE_DIR, registros.map((r) => Object.assign({}, r, { a_gravar: true }))); } catch (e) { falhouLivro(e); } },
    /* só depois da troca feita no histórico: o livro diz o que está gravado lá. Falhou: a rodada segue, e diz */
    guardar(completo) {
      try { require('./flex-repasse-livro').guardar(o.CACHE_DIR, String(o.de).slice(0, 10), String(o.ate).slice(0, 10), registros, { completo }); }
      catch (e) { falhouLivro(e); }
    },
  };
}

module.exports = { criar, somar, valor, tokenDe, doComprador, motoboyDe, LIBERA_ATE_DIAS };
