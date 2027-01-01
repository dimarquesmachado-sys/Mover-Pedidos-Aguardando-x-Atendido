'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   CAÇA DE VENDAS DA MAGALU — PEÇA ÚNICA (29/10/2026). Era um bloco de ~340 linhas só da AMB (amb-checkout-offline/index.js).
   O que faz: pergunta à MAGALU o que ela vendeu no período, compara com o que já está no histórico (Supabase) e grava SÓ
   o que falta — o caso do Magalu Full, em que a NF é da Magalu e o pedido só entra no Bling quando o XML é importado.
   Aditiva (não duplica: confere pelo numero_loja); tira do histórico o que a Magalu diz que foi cancelado; ?refazer=1 troca
   as linhas sem SKU pelas completas. Roda de hora em hora (últimos 3 dias) e é usada pelo backfill (que apaga e reconstrói
   o período — sem ela, apagaria o que a caça recuperou).
   criarCacaMagalu({ empresa, magaluEmpresa?, supaReq, blingGet, readJson, CACHE_DIR, DEFAULT_ALIQ_BK, magaluFreteSkuLer?,
                     reparoAtivo?, histCache?, fetch? }) → { magaluLinhas, cacaMagalu, cacaMagaluCron, estado }
   O ESTADO (_mgc) é da empresa — dentro da fábrica (lição do #748). DEFAULT_ALIQ_BK/magaluEmpresa/reparoAtivo/histCache
   aceitam função (lidos na hora: a empresa pode defini-los depois de criar a peça).
   ───────────────────────────────────────────────────────────────────────────── */
const path = require('path');

function criarCacaMagalu(o) {
  if (!o || !o.empresa || typeof o.supaReq !== 'function' || typeof o.blingGet !== 'function' || typeof o.readJson !== 'function' || !o.CACHE_DIR) {
    throw new Error('lib/checkout/magalu-caca: falta peça da empresa (empresa, supaReq, blingGet, readJson, CACHE_DIR)');
  }
  const EMPRESA = o.empresa;
  const _val = (v, padrao) => (typeof v === 'function' ? v() : (v == null ? padrao : v));
  const MAGALU_EMP = () => _val(o.magaluEmpresa, EMPRESA) || EMPRESA;
  const ALIQ_BK = () => _val(o.DEFAULT_ALIQ_BK, null);
  /* 04/12 (auditoria do Codex, achado F04 — era o PR #790, refeito em cima da main): a alíquota de RESERVA da empresa, pro mês
     sem alíquota no painel NEM na tabela de fábrica — a MESMA do backfill dela (lib/checkout/backfill-motor › _ALIQ_RESERVA:
     a AMB declara 14,1; sem declarar, 15) */
  if (o.aliqReserva != null && !(Number(o.aliqReserva) > 0)) throw new Error('lib/checkout/magalu-caca: aliqReserva inválida');
  const ALIQ_RESERVA = o.aliqReserva != null ? Number(o.aliqReserva) : 15;
  const REPARO = () => !!_val(o.reparoAtivo, false);
  const HIST_CACHE = () => _val(o.histCache, {}) || {};
  const fetch = o.fetch || require('node-fetch');
  const supaReq = (...a) => o.supaReq(...a);
  const blingGet = (...a) => o.blingGet(...a);
  const readJson = (...a) => o.readJson(...a);
  const CACHE_DIR = o.CACHE_DIR;
  const magaluFreteSkuLer = () => (typeof o.magaluFreteSkuLer === 'function' ? (o.magaluFreteSkuLer() || {}) : {});

  // ─── 🛒 CAÇA DA MAGALU (11/08) ────────────────────────────────────────────────
  // POR QUE EXISTE: em julho o Jodda tinha 235 pedidos Magalu (R$ 37.503) e o nosso
  // histórico só 119 (R$ 17.469) — METADE do mês nunca chegou. Causa: no Magalu Full
  // quem emite a NF é a Magalu, e o pedido só entra no Bling quando o XML é importado
  // à mão. O que não desceu, não existe pro Bling — e some do faturamento.
  // O QUE FAZ: pergunta À MAGALU o que ela vendeu no período, compara com o que já
  // está no Supabase e grava SÓ o que falta. Não apaga nada: é aditivo, então rodar
  // de novo não duplica (a checagem é pelo numero_loja).
  /* 29/10 (passo 2): o estado é UM objeto, reiniciado NO LUGAR — a fábrica do painel guarda a referência; trocar o
     objeto (como era) deixava a rota /magalu-caca de quem recebe pela fábrica mostrando a caça velha */
  const _mgc = { rodando: false, em: null, de: null, ate: null, na_magalu: 0, ja_tinha: 0, inseridos: 0, linhas: 0, removidos_cancelados: 0, erro: null, parcial: false };

  // Busca os pedidos da Magalu do período e devolve LINHAS prontas pro vendas_historico.
  // Usada em DOIS lugares (Codex PR#25 P1): pela caça horária e pelo backfillVendas — porque
  // o backfill apaga o período e reconstrói, e sem isso ele apagaria justamente o que a caça
  // recuperou (as vendas que o Bling não tem), recriando o buraco a cada rodada.
  async function magaluLinhas(de, ate, empresa, jaTem) {
    const dorme2 = ms => new Promise(r => setTimeout(r, ms));
    /* 16/11 (P1-4): `financeiro` conta os lotes do /magalu/financeiro-lote que falharam — antes a falha era engolida
       (`catch (e) {}`) e as vendas saíam com comissão/frete zero com cara de margem fechada */
    const out = { linhas: [], pedidos: 0, na_magalu: 0, parcial: false, erro: null, cancelados: [], suspeitos: [], financeiro: { lotes: 0, falhas: 0, com_real: 0, frete_real: 0 } };
    const ADM = process.env.ADMIN_KEY || '';
    if (!ADM) { out.erro = 'sem ADMIN_KEY'; return out; }
    const PORT_L = process.env.PORT || 3000;
    const base = 'http://127.0.0.1:' + PORT_L + '/magalu/';
    const emp = encodeURIComponent(MAGALU_EMP());   /* a chave da empresa nas rotas /magalu/ (a AMB: AMBBKP_MAGALU_EMPRESA || 'amb') */
    /* ═══ 23/12 — O DIA DA VENDA DA MAGALU É O DE BRASÍLIA ═══════════════════════════════════════════
       Medido na AMBTotal (01–21/12, pedido a pedido contra o Jodda): 11 vendas da Magalu estavam EM DOBRO no histórico
       (R$ 1.526,47 a mais) — uma linha do Bling no dia D e outra `MG-…` no dia D+1. Dez das onze foram vendidas entre 21h e
       23h59 de Brasília. A causa: `purchased_at` vem em UTC e o dia era o corte dos 10 primeiros caracteres — a venda da
       noite caía no dia SEGUINTE ao do Bling. Quando o período refeito era um dia só (ou a venda encostava na borda), a
       linha do Bling ficava FORA da conferência (`jaTem`) e a caça gravava a venda de novo.
       Agora: (1) o dia é o de Brasília (`diaSP`, a mesma conversão do ML); (2) a lista é pedida até o dia SEGUINTE em UTC
       — a venda das 21h–23h59 de `ate` só existe lá — e o corte de verdade é feito aqui, pelo dia de Brasília; (3) antes de
       gravar, confere se o BLING já tem a venda num dia vizinho da janela (abaixo). */
    const _diaMl = require('./dia-venda-ml');
    const ateUtc = /^\d{4}-\d{2}-\d{2}$/.test(String(ate || '')) ? _diaMl.diaSeguinte(ate) : ate;
    const r = await fetch(base + 'pedidos-do-dia?empresa=' + emp + '&k=' + encodeURIComponent(ADM) +
                          '&desde=' + de + '&ate=' + ateUtc + '&paginas=40', { timeout: 120000 });
    const j = await r.json().catch(() => null);
    if (!j || !j.ok || !Array.isArray(j.pedidos)) { out.erro = 'rota da Magalu: ' + ((j && j.erro) || ('HTTP ' + r.status)); return out; }
    out.parcial = Boolean(j.parcial || j.truncado);
    out.na_magalu = j.pedidos.length;

    const cfgF = readJson(path.join(CACHE_DIR, '_config-fiscal.json'), { aliquotas: {}, taxas: {} });
    /* 04/12 (Codex F04): o mês sem alíquota no painel NEM na tabela de fábrica caía em ZERO — a venda entrava com imposto R$ 0
       e a margem inflada (a caça E o backfill, que monta as vendas da Magalu por aqui). Agora é a regra do backfill: painel →
       tabela de fábrica → a RESERVA da empresa, nunca zero. A estimativa fica dita: quantas LINHAS do histórico (uma por item
       — Codex #1132: contar por pedido dizia menos) e quais meses. `reserva` diz se a alíquota é a estimada */
    const aliqDe2 = m => { const a = cfgF.aliquotas && cfgF.aliquotas[m];
      if (a != null && isFinite(Number(a)) && Number(a) > 0) return { aliq: Number(a), reserva: false };   // 19/08: 0% salvo era campo em branco — cai no padrão
      if (ALIQ_BK() && ALIQ_BK()[m] != null) return { aliq: Number(ALIQ_BK()[m]), reserva: false };
      return { aliq: ALIQ_RESERVA, reserva: true }; };
    /* 01/01/2027: no Lucro Presumido o % é o da venda (./imposto-da-venda); o Magalu não diz aqui o estado do cliente, e vale o de SP até quem lê ter o estado. Sem a conta (falta percentual,
       arquivo ilegível), a caça para e diz por quê: a alíquota do Simples no lugar ficaria gravada (Codex #2699); a próxima caça traz a venda */
    const _impV = require('./imposto-da-venda').criar(CACHE_DIR), pctDaVenda = (dia) => { const i = _impV.da(dia, null); return i ? { aliq: i.pct, reserva: false, motivo: i.motivo } : aliqDe2(dia.slice(0, 7)); };
    const custos = readJson(path.join(CACHE_DIR, '_custos.json'), {});
    const cUn2 = sk => { const c = custos[String(sk || '').trim()]; return (c && c.custo != null && isFinite(Number(c.custo))) ? Number(c.custo) : null; };
    const pctMag = Number((cfgF.taxas && cfgF.taxas.magalu) || 0);

    // separa os que interessam: dentro da janela e não cancelados
    const vivos = [];
    for (const p of j.pedidos) {
      const cod = String(p.code || '').trim(); if (!cod) continue;
      /* instante completo (hora + fuso) → o dia de Brasília; data solta (sem hora) → vale como veio (não sei a hora real) */
      const dv = _diaMl.diaSP(String(p.purchased_at || '')) || String(p.purchased_at || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dv)) continue;
      /* Codex #1618: a linha velha `MG-` pode ter sido gravada no dia UTC (corte dos 10 primeiros caracteres). O CANCELADO
         vale se QUALQUER dos dois dias cai na janela — senão a receita cancelada ficava no histórico. A venda nova segue
         só pelo dia de Brasília. */
      const dUtc = String(p.purchased_at || '').slice(0, 10);
      const noDia = dv >= de && dv <= ate;
      const cancelado = /cancel/i.test(String(p.status || ''));
      if (cancelado && (noDia || (/^\d{4}-\d{2}-\d{2}$/.test(dUtc) && dUtc >= de && dUtc <= ate))) { out.cancelados.push(cod); continue; }
      /* Codex #1618 (3ª): a venda viva que o dia de Brasília manda pro dia ANTES da janela, mas que a linha velha `MG-` guardou
         no 1º dia dela (dia UTC), não pode sumir: o backfill apaga a janela e regrava, e a venda ficaria sem dia nenhum. Fica
         no dia onde a linha velha mora (`legado`) — até a conferência dos vizinhos (abaixo) achar a cópia no dia certo. */
      const legado = !noDia && dv < de && /^\d{4}-\d{2}-\d{2}$/.test(dUtc) && dUtc >= de && dUtc <= ate;
      if (!noDia && !legado) continue;
      // (Codex P1) status é olhado ANTES do jaTem: pedido que cancelou DEPOIS de gravado
      // precisa sair do histórico, senão fica somando faturamento pra sempre.
      if (cancelado) continue;
      /* Codex #1618 (5ª): o Bling pode gravar a venda com o UUID da Magalu no lugar do `code` (é o que o backfill guarda em
         `numero_loja`, e o que quem chama põe no `jaTem`). Conferir só pelo `code` deixava a venda que o Bling JÁ tem na janela
         entrar de novo como `MG-`. O refazer continua valendo: ele tira do `jaTem` a chave que estava gravada. */
      const uuidP = String(p.id || '').trim();
      if (jaTem && (jaTem.has(cod) || (uuidP && jaTem.has(uuidP)))) continue;
      // 11/08 GUARDA DE SANIDADE: um pedido acima de R$ 20.000 nesta operação é sinal de
      // formato mudado (foi o caso dos centavos, que jogaram julho pra R$ 1,87 milhão).
      // Melhor deixar a venda de fora e GRITAR do que gravar número absurdo no histórico.
      const totP = Number(p.total) || 0;
      if (totP > 20000) { out.suspeitos.push({ code: cod, total: totP, fonte: p.total_fonte || null }); continue; }
      vivos.push(Object.assign({}, p, { _dv: legado ? dUtc : dv, _dvBr: dv, _legado: legado, _cod: cod, _uuid: String(p.id || '').trim() }));   // 13/08: o Bling grava o UUID (id) da Magalu no numeroPedidoLoja, não o code
    }

    /* 23/12 — "nunca crio uma segunda cópia" (a regra do dia-venda-ml): a venda que o BLING já gravou num dia VIZINHO da
       janela (o Bling e a Magalu nem sempre concordam no dia — 1 das 11 dobradas era assim, fora do fuso) não entra de novo.
       Só linha do Bling conta (`numero_pedido` que NÃO começa com MG-): uma `MG-` vizinha é cópia velha desta caça, que some
       quando aquele dia for refeito — pular por causa dela poderia deixar a venda sem dia nenhum.
       Não deu pra perguntar à base → ERRO (quem chama aborta antes de apagar): "não sei" não vira "não tem". */
    out.ja_no_bling_vizinho = 0;
    if (vivos.length && /^\d{4}-\d{2}-\d{2}$/.test(String(de || '')) && /^\d{4}-\d{2}-\d{2}$/.test(String(ate || ''))) {
      const viz = new Set(), noBling = {};
      const diaCertoLegado = {};
      const diaUtcLegado = {}, legadoVisto = new Set();
      for (const v of vivos) if (v._legado) { diaCertoLegado[String(v._cod)] = v._dvBr; diaUtcLegado[String(v._cod)] = v._dv; }
      /* 25/12: eram 2 dias pra cada lado — o Bling pode receber a venda dias depois (o XML do Full) e o código do Magalu é de UMA venda só: longe também é ela */
      const longe = (dia, q) => new Date(Date.parse(dia + 'T12:00:00Z') + q * 86400000).toISOString().slice(0, 10), antes = longe(de, -60), depois = longe(ate, 60);
      for (let i1 = 0; i1 < vivos.length; i1 += 40) {
        /* Codex #1618 (4ª): o Bling pode gravar o UUID da Magalu no numeroPedidoLoja (o backfill guarda isso em `numero_loja`) —
           pergunta pelos DOIS identificadores e traz a linha de volta pro `code` do pedido */
        const lote40 = vivos.slice(i1, i1 + 40), uuidParaCod = {};
        for (const v of lote40) { uuidParaCod['LU-' + v._cod] = String(v._cod); if (v._uuid) uuidParaCod[String(v._uuid)] = String(v._cod); }   /* o Bling às vezes grava LU-<código> */
        const cods = [];
        for (const v of lote40) for (const ch of [v._cod, 'LU-' + v._cod, v._uuid]) if (ch) cods.push('"' + String(ch).replace(/["\\]/g, '') + '"');
        let rv = null;
        try {
          rv = await supaReq(empresa, 'GET', 'vendas_historico?empresa=eq.' + encodeURIComponent(empresa) + '&canal=eq.magalu' +
            '&data_venda=gte.' + antes + '&data_venda=lte.' + depois + '&numero_loja=in.(' + encodeURIComponent(cods.join(',')) + ')' +
            '&select=numero_loja,numero_pedido,data_venda,valor_produto&limit=1000', null);
        } catch (e) { rv = { ok: false, status: 0, erro: String(e && e.message || e) }; }
        let arrV = null;
        if (rv && rv.ok) { try { arrV = JSON.parse(rv.body || '[]'); } catch (e) { arrV = null; } }
        if (!Array.isArray(arrV)) { out.erro = 'não deu pra conferir na base as vendas da Magalu dos dias vizinhos (Supabase ' + ((rv && rv.status) || '?') + ')'; return out; }
        for (let l of arrV) {
          if (l && l.numero_loja && uuidParaCod[String(l.numero_loja)]) l = Object.assign({}, l, { numero_loja: uuidParaCod[String(l.numero_loja)] });
          const dL =String((l && l.data_venda) || '').slice(0, 10);
          if (!l || !l.numero_loja || !/^\d{4}-\d{2}-\d{2}$/.test(dL)) continue;
          if (dL >= de && dL <= ate) {                                           // dentro da janela: é assunto do `jaTem`…
            if (/^MG-/.test(String(l.numero_pedido || '')) && dL === diaUtcLegado[String(l.numero_loja)]) legadoVisto.add(String(l.numero_loja));   // …mas prova a linha velha da venda `legado`
            continue;
          }
          if (/^MG-/.test(String(l.numero_pedido || ''))) {                      // cópia velha da caça: não segura a venda…
            if (dL === diaCertoLegado[String(l.numero_loja)]) viz.add(String(l.numero_loja));   // …salvo a do dia de Brasília de uma venda `legado`
            continue;
          }
          /* 25/12 (Codex #1886): a nota refeita a R$ 0,10 leva o número da venda original — ela não prova que a venda está gravada */
          const kB = String(l.numero_loja) + '|' + String(l.numero_pedido || ''), vB = l.valor_produto == null ? NaN : Number(l.valor_produto);
          noBling[kB] = (kB in noBling ? noBling[kB] : 0) + vB;
        }
      }
      const totalDe = {}; for (const v of vivos) totalDe[String(v._cod)] = Number(v.total) || (v.itens || []).reduce((s, x) => s + (Number(x && x.valor) || 0) * (Number(x && x.qtd) || 1), 0);   /* sem o total: os itens, como na gravação */
      for (const kB of Object.keys(noBling)) { const c = kB.slice(0, kB.indexOf('|')); if (!(noBling[kB] < (totalDe[c] || 0) * 0.5)) viz.add(c); }   /* sem o valor = segura, como sempre foi */
      if (viz.size) {
        for (let i2 = vivos.length - 1; i2 >= 0; i2--) if (viz.has(String(vivos[i2]._cod))) { vivos.splice(i2, 1); out.ja_no_bling_vizinho++; }
      }
      /* a venda `legado` só fica se a linha velha `MG-` dela de fato mora no dia UTC (senão é venda nova: pertence ao dia de
         Brasília, fora desta janela — e gravá-la aqui criaria a cópia no dia errado) */
      for (let i3 = vivos.length - 1; i3 >= 0; i3--) if (vivos[i3]._legado && !legadoVisto.has(String(vivos[i3]._cod))) vivos.splice(i3, 1);
    }

    // (Codex P1) FRETE de coparticipação: a Magalu cobra e isso é custo do vendedor. Vem da
    // mesma rota /magalu/financeiro-lote que o sync já usa. Sem isto a margem das vendas
    // recuperadas sairia inflada — justo as que este recurso existe pra corrigir.
    let previstoMg = null;   /* lido 1× por rodada */
    const freteDe = {}, comReal = {};
    for (let i0 = 0; i0 < vivos.length; i0 += 50) {
      const lote = vivos.slice(i0, i0 + 50).map(v => v._cod);
      out.financeiro.lotes++;
      try {
        const rf = await fetch(base + 'financeiro-lote?empresa=' + emp + '&k=' + encodeURIComponent(ADM) +
                               '&dias=180&codes=' + encodeURIComponent(lote.join(',')), { timeout: 90000 });
        const jf = await rf.json().catch(() => null);
        if (jf && jf.ok && jf.pedidos) {
          for (const [cod, fin] of Object.entries(jf.pedidos)) {
            if (!fin) continue;
            /* 24/12/2026: a coparticipação (`SHIPPING_SHARE`), não o frete do comprador (`SHIPPING_COST`) — lib/magalu-financeiro-leitura.
               Com o frete liquidado, zero também é o real (não vira "previsto"). */
            if (fin.frete_liquidado === true && fin.coparticipacao != null && isFinite(Number(fin.coparticipacao))) freteDe[cod] = Math.abs(Number(fin.coparticipacao));
            const tx = Math.abs(Number(fin.comissao) || 0) + Math.abs(Number(fin.mdr) || 0) + Math.abs(Number(fin.tarifa_fixa) || 0);
            if (tx > 0) comReal[cod] = Math.round(tx * 100) / 100;
          }
        } else {
          /* 16/11 (P1-4): resposta sem `ok` é falha do financeiro — conta, e o erro vai pro log (antes: silêncio) */
          out.financeiro.falhas++;
          console.log('[MAGALU] financeiro-lote sem resposta válida (' + ((jf && jf.erro) || ('HTTP ' + (rf && rf.status))) + ') — ' + lote.length + ' pedido(s) ficam sem comissão/frete real');
        }
      } catch (e) { out.financeiro.falhas++; console.log('[MAGALU] financeiro-lote falhou: ' + String(e && e.message || e).slice(0, 120) + ' — ' + lote.length + ' pedido(s) ficam sem comissão/frete real'); }
      await dorme2(200);
    }
    /* 31/12/2026 — O QUE A API NÃO DISSE, O COFRE DIZ. A API do Magalu só responde o financeiro das vendas mais novas; o cofre guarda também o relatório de vendas que o dono sobe. Refeito um dia
       antigo, a venda que só existe pela caça nascia sem comissão e com o frete previsto, FORA do lucro, até o acerto da madrugada seguinte (15 vendas de 07 e 10/06 da AMBTotal, com R$ 19,40 e
       R$ 12,73 guardados no cofre o tempo todo). O dono: "Não aguento mais fazer backfill toda hora. Tem q apredner a pegar os valores dos locais corretos e lançar direito no dashboard" */
    const doCofre = vivos.some((v) => comReal[v._cod] == null || freteDe[v._cod] == null) ? require('./magalu-cobrado').criar({ empresa, CACHE_DIR, readJson, cofre: o.cofreMagalu, tolerante: true,
      aviso: (m) => { out.financeiro.cofre_ilegivel = m; console.log('[MAGALU] o cofre não pôde ser lido (' + m + ') — o que a API não disse fica estimado ou ausente'); } }) : null;
    if (doCofre) for (const v of vivos) {
      const c = doCofre.doCofre(v._cod);
      if (comReal[v._cod] == null && c.comissao != null) { comReal[v._cod] = c.comissao; out.financeiro.do_cofre = (out.financeiro.do_cofre || 0) + 1; }
      if (freteDe[v._cod] == null && c.frete != null) freteDe[v._cod] = c.frete;
    }
    out.financeiro.com_real = Object.keys(comReal).length; out.financeiro.frete_real = Object.keys(freteDe).length;
    const _fonte = require('./fonte-financeira');

    // ── 13/08 (regra do Diego): "todos os produtos são cadastrados no Bling; só então
    // exportamos pros marketplaces. Se tem venda, tem o SKU cadastrado no Bling."
    // A caça lia os itens da API da MAGALU, que às vezes devolve o pedido sem itens ou sem
    // código — e a linha ia pro histórico com sku:null. Resultado medido em julho/2026: 116
    // unidades e R$ 16.390 sem SKU, portanto SEM custo e SEM margem, subestimando o lucro.
    // Agora, quando falta SKU, os itens vêm do BLING (mesma fonte que a Girassol usa): o
    // pedido é encontrado pelo numeroPedidoLoja dentro do dia da venda, e o item vira
    // codigo/descricao/quantidade/valor do Bling. Sem pedido no Bling, NÃO grava linha
    // fantasma: conta em `sem_no_bling` pra aparecer como pendência.
    const _diaCache = {};
    const _bgM = async (pth) => { for (let t = 0; t < 3; t++) { const r = await blingGet(pth); if (r && r.ok) return r; await dorme2(1200 + t * 600); } return await blingGet(pth); };
    async function itensDoBlingPorNumeroLoja(chaves, diaISO) {
      // 13/08 — MEDIDO: a 1ª rodada devolveu sem_no_bling 116 de 116. Motivo: o pedido da Magalu
      // tem DOIS identificadores — `code` numérico (que vira MG-<code> no histórico) e `id` UUID.
      // O Bling grava o UUID no numeroPedidoLoja (as NFs mostram "Origem MagaluOpenApi (uuid)").
      // Procurávamos pelo code, então nunca casava. Agora tenta as duas chaves, UUID primeiro.
      const lista = (Array.isArray(chaves) ? chaves : [chaves]).map(x => String(x || '').trim()).filter(Boolean);
      if (!lista.length || !/^\d{4}-\d{2}-\d{2}$/.test(String(diaISO || ''))) return null;
      if (!_diaCache[diaISO]) {
        const mapa = {};
        for (let pg = 1; pg <= 12; pg++) {
          const r = await _bgM('/pedidos/vendas?dataInicial=' + diaISO + '&dataFinal=' + diaISO + '&pagina=' + pg + '&limite=100');
          const lote = (r && r.ok && r.data && r.data.data) || [];
          for (const pd of lote) { const nl = String((pd && (pd.numeroLoja || pd.numeroPedidoLoja)) || '').trim(); if (nl && !mapa[nl]) mapa[nl] = pd.id; }
          if (lote.length < 100) break;
          await dorme2(350);
        }
        _diaCache[diaISO] = mapa;
      }
      let idBling = null;
      for (const ch of lista) { if (_diaCache[diaISO][ch]) { idBling = _diaCache[diaISO][ch]; break; } }
      if (!idBling) return null;
      const rd = await _bgM('/pedidos/vendas/' + idBling);
      const det = (rd && rd.ok && rd.data && rd.data.data) || null;
      if (!det || !Array.isArray(det.itens) || !det.itens.length) return null;
      return det.itens.map(i2 => ({
        sku: String((i2.codigo || (i2.produto && i2.produto.codigo) || '')).trim() || null,
        desc: String((i2.descricao || (i2.produto && i2.produto.nome) || '')).slice(0, 120) || null,
        qtd: Number(i2.quantidade) || 1,
        valor: Number(i2.valor) || 0
      })).filter(x => x.sku || x.valor);
    }

    out.enriquecidos_bling = 0; out.sem_no_bling = 0;
    for (const p of vivos) {
      const cod = p._cod, dv = p._dv, dvBr = p._dvBr || p._dv;
      let its = Array.isArray(p.itens) && p.itens.length ? p.itens : [];
      if (!its.length || its.some(x => !x || !x.sku)) {
        let doBling = null;
        /* Codex #1618: o Bling pode datar a venda da noite no dia de Brasília OU no dia UTC (o seguinte) — procura nos dois e
           nos vizinhos, sem trocar o dia gravado (`dv`) */
        const dUtcP = String(p.purchased_at || '').slice(0, 10);
        const diasBling = [dvBr, /^\d{4}-\d{2}-\d{2}$/.test(dUtcP) ? dUtcP : null, _diaMl.diaSeguinte(dvBr), _diaMl.diaAnterior(dvBr)].filter((d, k, a) => d && a.indexOf(d) === k);
        for (const dB of diasBling) {
          try { doBling = await itensDoBlingPorNumeroLoja([p._uuid, cod], dB); } catch (e) {}
          if (doBling && doBling.length) break;
        }
        if (doBling && doBling.length) { its = doBling; out.enriquecidos_bling++; }
        else if (!its.length || its.every(x => !x || !x.sku)) { out.sem_no_bling++; continue; }
      }
      const soma = its.reduce((a, x) => a + (Number(x.valor) || 0) * (Number(x.qtd) || 1), 0);
      const totPed = Number(p.total) || soma;
      const { aliq: aq, reserva: aqReserva, motivo: semImposto } = pctDaVenda(dv);
      if (semImposto) { out.erro = 'o imposto do Lucro Presumido não saiu: ' + semImposto; return out; }
      if (aqReserva) {   /* (o pedido daqui em diante vira linha — um por item) */
        if (!out.meses_pela_reserva) out.meses_pela_reserva = [];
        if (!out.meses_pela_reserva.includes(dv.slice(0, 7))) out.meses_pela_reserva.push(dv.slice(0, 7));
      }
      const comTot = comReal[cod] != null ? comReal[cod] : (pctMag > 0 ? Math.round(totPed * pctMag / 100 * 100) / 100 : 0);
      /* 16/11 (P1-4): de onde veio — real (financeiro da Magalu), estimado (taxa % da config fiscal / frete previsto por
         SKU) ou ausente (zero sem saber). Vai gravado na linha; o leitor só chama a margem de completa quando tudo é real. */
      const comFonte = _fonte.fonteComissao(comReal[cod] != null ? 'magalu_financeiro' : (pctMag > 0 ? 'magalu_taxa' : 'zero'));
      let freFonte = freteDe[cod] != null ? 'magalu_financeiro' : 'zero';
      /* 20/08 — mesma correção de raiz: quando o financeiro da Magalu ainda não trouxe o frete
         real, grava o PREVISTO (média do frete real por SKU) em vez de zero. O real substitui
         quando o pedido liquida. */
      let freTot = freteDe[cod] != null ? freteDe[cod] : 0;
      if (freteDe[cod] == null) {
        /* 25/12/2026: a regra do Magalu com o preço da venda, a mesma dos outros três lugares (lib/checkout/magalu-frete-pacote); sem o banco de
           frete da empresa, vale a regra */
        if (!previstoMg) previstoMg = require('./magalu-frete-pacote').previstoDoDisco({ empresa, CACHE_DIR, readJson, lerBanco: magaluFreteSkuLer, registros: o.registrosMagalu });
        const _mp = previstoMg(dvBr, its.map((x) => ({ sku: x.sku, qtd: Number(x.qtd) || 1, valor: Math.round((Number(x.valor) || 0) * (Number(x.qtd) || 1) * 100) / 100 })), cod);
        if (_mp) { freTot = _mp.valor; freFonte = 'magalu_previsto'; }
      }
      const freteFonte = _fonte.fonteFrete(freFonte);
      for (const x of its) {
        const q2 = Number(x.qtd) || 1;
        const vt = Math.round((Number(x.valor) || 0) * q2 * 100) / 100;
        const frac = soma > 0 ? (vt / soma) : (1 / Math.max(1, its.length));
        const vnota = Math.round(totPed * frac * 100) / 100;
        const cu = cUn2(x.sku);
        const custo = cu != null ? Math.round(cu * q2 * 100) / 100 : null;
        /* 16/11 (P1-4): parcela AUSENTE vai NULA (o leitor deixa a margem fora do total) — zero com cara de fechado era o bug */
        const com = comFonte === _fonte.AUSENTE ? null : Math.round(comTot * frac * 100) / 100;
        const fre = freteFonte === _fonte.AUSENTE ? null : Math.round(freTot * frac * 100) / 100;
        const imp = Math.round(vnota * aq / 100 * 100) / 100;
        const mg = (custo != null && com != null && fre != null) ? Math.round((vt - custo - com - fre - imp) * 100) / 100 : null;
        out.linhas.push({ empresa, numero_pedido: 'MG-' + cod, numero_loja: cod, canal: 'magalu',
          data_venda: dv, sku: x.sku || null, descricao: (x.desc || null),
          quantidade: q2, valor_produto: vt, valor_nota: vnota, custo,
          comissao: com, frete_vendedor: fre, imposto: imp, margem: mg, comissao_fonte: comFonte, frete_fonte: freteFonte });
        if (aqReserva) out.imposto_pela_reserva = (out.imposto_pela_reserva || 0) + 1;   /* (uma por LINHA gravada) */
      }
      out.pedidos++;
    }
    return out;
  }

  async function cacaMagalu(de, ate, empresa, opts) {
    const dorme = ms => new Promise(r => setTimeout(r, ms));
    empresa = empresa || EMPRESA;
    if (_mgc.rodando) return _mgc;
    /* A caça também apaga e reinsere linhas do vendas_historico (ainda mais com ?refazer=1), então
       pode RECRIAR o SKU antigo por cima do PATCH do reparo. Aqui dentro pelo mesmo motivo do
       backfill: o cron horário chama esta função direto, sem passar por rota. */
    if (REPARO()) {
      console.log('[MAGALU] adiada: reparo de SKU em andamento (mexe nas mesmas linhas)');
      return Object.assign({}, _mgc, { adiado: 'reparo de SKU em andamento' });
    }
    if (opts && opts.acertar) return acertarGravado(de, ate, empresa, opts.acertar);
    const _ac = _mgc.acerto;   /* o último acerto continua à vista no estado */
    for (const _k of Object.keys(_mgc)) delete _mgc[_k];
    if (_ac) _mgc.acerto = _ac;
    Object.assign(_mgc, { rodando: true, em: new Date().toISOString(), de, ate, na_magalu: 0, ja_tinha: 0, inseridos: 0, linhas: 0, removidos_cancelados: 0, erro: null, parcial: false });
    try {
      const jaTem = new Set();
      for (let pg = 0; pg < 20; pg++) {
        const q = 'vendas_historico?empresa=eq.' + encodeURIComponent(empresa) + '&canal=eq.magalu' +
                  '&data_venda=gte.' + de + '&data_venda=lte.' + ate +
                  '&select=numero_loja&limit=1000&offset=' + (pg * 1000);
        const rr = await supaReq(empresa, 'GET', q, null);
        if (!rr.ok) throw new Error('Supabase ' + rr.status);
        let arr = []; try { arr = JSON.parse(rr.body || '[]'); } catch (e) {}
        for (const l of arr) if (l && l.numero_loja) jaTem.add(String(l.numero_loja));
        if (arr.length < 1000) break;
      }
      _mgc.ja_tinha = jaTem.size;

      // ── 13/08 — REFAZER as linhas ruins (?refazer=1). A caça só grava pedido NOVO, então as
      // linhas de julho gravadas SEM SKU (canal magalu, sku nulo) eram puladas por já existirem.
      // Com ?refazer=1: acha no histórico os pedidos magalu SEM SKU do período, tira do jaTem
      // (pra serem reprocessados com os itens do Bling) e APAGA as linhas velhas antes de gravar
      // as novas — senão o pedido ficaria duplicado (a linha ruim + a boa).
      /* 16/11 (P1-4): refazer também os PROVISÓRIOS — linhas cuja comissão ou frete não veio do financeiro da Magalu
         (`comissao_fonte`/`frete_fonte` ≠ 'real', ou nulo: gravadas antes de a fonte existir). O financeiro da Magalu
         chega dias depois da venda (liquidação), então a caça horária (3 dias) nunca o vê: `cacaMagaluProvisorios` roda
         de madrugada, nos últimos 60 dias, só com esses alvos (`refazer: 'provisorios'`); o `?refazer=1` manual pega os
         dois tipos (sem SKU e provisórios). A troca é a mesma de sempre, pedido a pedido e com restauração. */
      const refazer = Boolean(opts && opts.refazer);
      const soProvisorios = refazer && opts.refazer === 'provisorios';
      _mgc.refazendo = refazer ? (soProvisorios ? 'provisorios' : true) : false; _mgc.refazer_alvos = 0;
      const paraRefazer = new Set();
      /* Codex #917 (P1): dois tipos de alvo, dois tratamentos — o pedido SEM SKU é reconstruído inteiro (o que o ?refazer=1 sempre fez);
         o pedido só PROVISÓRIO (com SKU, comissão/frete não-real) recebe o reparo financeiro (mescla campo a campo, herda o que não é
         financeiro, só se melhorou, só se as linhas casam 1:1) — no manual TAMBÉM, não só de madrugada. Antes, o manual apagava e
         regravava inteiro um pedido provisório com SKU: comissão real virava estimativa, o custo histórico virava o de hoje. */
      const alvosSemSku = new Set();
      if (refazer) {
        const filtro = '&or=(' + (soProvisorios ? '' : 'sku.is.null,sku.eq.,') + 'comissao_fonte.is.null,frete_fonte.is.null,comissao_fonte.neq.real,frete_fonte.neq.real)';
        for (let pg = 0; pg < 20; pg++) {
          const q = 'vendas_historico?empresa=eq.' + encodeURIComponent(empresa) + '&canal=eq.magalu' +
                    '&data_venda=gte.' + de + '&data_venda=lte.' + ate + filtro +
                    '&select=numero_loja,sku&limit=1000&offset=' + (pg * 1000);
          const rr = await supaReq(empresa, 'GET', q, null);
          if (!rr.ok) throw new Error('Supabase (refazer) ' + rr.status);
          let arr = []; try { arr = JSON.parse(rr.body || '[]'); } catch (e) {}
          for (const l of arr) if (l && l.numero_loja) { paraRefazer.add(String(l.numero_loja)); jaTem.delete(String(l.numero_loja)); if (!soProvisorios && String(l.sku || '').trim() === '') alvosSemSku.add(String(l.numero_loja)); }
          if (arr.length < 1000) break;
        }
        _mgc.refazer_alvos = paraRefazer.size;
      }

      const res2 = await magaluLinhas(de, ate, empresa, jaTem);
      if (res2.erro) throw new Error(res2.erro);
      _mgc.na_magalu = res2.na_magalu; _mgc.parcial = res2.parcial; _mgc.inseridos = res2.pedidos;
      /* 04/12 (Codex F04): o imposto ESTIMADO pela reserva aparece no estado (o painel e o /backfill-status leem daqui) */
      if (res2.imposto_pela_reserva) { _mgc.imposto_pela_reserva = res2.imposto_pela_reserva; _mgc.meses_pela_reserva = res2.meses_pela_reserva || []; }
      /* 16/11 (P1-4): o financeiro que falhou aparece no estado (o painel e o /backfill-status leem daqui) */
      _mgc.financeiro = res2.financeiro;
      if (res2.financeiro && res2.financeiro.falhas) {
        _mgc.aviso_financeiro = res2.financeiro.falhas + ' de ' + res2.financeiro.lotes + ' lote(s) do financeiro da Magalu falharam — comissão/frete dessas vendas ficaram estimados ou ausentes (a margem delas NÃO está fechada; a próxima caça refaz)';
        console.log('[CACA-MAGALU] ⚠️ ' + _mgc.aviso_financeiro);
      }
      if (res2.suspeitos && res2.suspeitos.length) {
        _mgc.suspeitos = res2.suspeitos.slice(0, 20);
        _mgc.aviso = res2.suspeitos.length + ' pedido(s) com valor absurdo (>R$20k) foram DEIXADOS DE FORA — confira o formato do valor na API';
        console.log('[CACA-MAGALU] ⚠️ ' + _mgc.aviso);
      }

      // (Codex P1) cancelado DEPOIS de gravado: apaga do histórico
      for (const cod of res2.cancelados) {
        // Codex PR#51: alvo de refazer saiu do jaTem, mas se foi CANCELADO na Magalu a receita
        // velha tem que sumir igual — senão o refazer deixaria no histórico o que a rodada
        // normal apagaria.
        if (!jaTem.has(cod) && !paraRefazer.has(cod)) continue;
        const del = await supaReq(empresa, 'DELETE', 'vendas_historico?empresa=eq.' + encodeURIComponent(empresa) + '&canal=eq.magalu&numero_loja=eq.' + encodeURIComponent(cod), null);
        if (del.ok) _mgc.removidos_cancelados++;
        await dorme(80);
      }
      // 13/08: mostra no status quantos pedidos tiveram os itens buscados no BLING (regra do
      // Diego: se tem venda, tem SKU no Bling) e quantos ficaram sem pedido no Bling — estes
      // NÃO viram linha, aparecem aqui como pendência pra investigar.
      _mgc.enriquecidos_bling = res2.enriquecidos_bling || 0;
      _mgc.sem_no_bling = res2.sem_no_bling || 0;
      // ── Codex PR#51: TROCA SEGURA, pedido a pedido ────────────────────────────────────
      // Antes: apagava tudo e depois inseria em lote. Se um POST falhasse no meio, o pedido
      // ficava SEM linha nenhuma no histórico (sumia do faturamento); e um DELETE que falhasse
      // em silêncio deixava linha velha + nova (duplicada).
      // Agora, para cada alvo: guarda as linhas antigas → apaga (só segue se o apagar deu certo)
      // → grava as novas → se a gravação falhar, RESTAURA as antigas e conta o erro.
      // E só é elegível o alvo cujas linhas novas têm TODAS o SKU preenchido — pedido que
      // voltaria com item sem SKU fica intocado e é reportado como pendência.
      const porPedido = {};
      for (const l of res2.linhas) { const k = String(l.numero_loja); (porPedido[k] = porPedido[k] || []).push(l); }
      const completas = c => c.length > 0 && c.every(l => String(l.sku || '').trim() !== '');
      /* 16/11 (P1-4): no refazer de provisórios só troca quando as linhas novas são MELHORES (a pior fonte entre comissão
         e frete subiu: ausente → estimado → real). O financeiro que ainda não chegou devolve o mesmo provisório — trocar
         igual por igual seria apagar e regravar à toa, toda madrugada, com todos os riscos de uma troca. */
      const _rk = (f) => (f === 'real' ? 0 : f === 'estimado' ? 1 : 2);
      const _pior1 = (ls, campo) => { let m = 0; for (const l of ls || []) m = Math.max(m, _rk(l[campo])); return m; };
      /* Codex #913 (2 × P2): a troca de um pedido JÁ gravado (o filtro pega também pedido completo do Bling cujo numero_loja
         bate com o código da Magalu) não pode mexer no que não é financeiro nem piorar o que já era real:
         · linha a linha (mesmo SKU e mesma quantidade) as novas HERDAM das antigas número do pedido, UF, custo da data da venda
           e imposto — o custo de hoje (_custos.json) não vale pra venda antiga;
         · comissão e frete são decididos CAMPO A CAMPO: fica o de melhor fonte (o real que já estava gravado nunca é trocado
           por uma estimativa), e a margem é recalculada com o que sobrou. */
      /* 16/11 (revisão do commit do Codex): se as linhas NÃO casam 1:1 (SKU e quantidade — a Magalu devolveu itens
         diferentes do que está gravado, ou linha a mais/a menos), a troca automática de madrugada NÃO acontece: apagar o
         pedido e regravar o que a API trouxe perderia linha ou herdaria errado. Fica como está e conta em
         `refazer_divergentes` (o ?refazer=1 manual continua podendo trocar — é decisão de quem clicou). */
      const mesclar = (novas, antigas) => {
        const pool = (antigas || []).slice();
        if (novas.length !== pool.length) return null;
        const out = novas.map(n => {
          const i = pool.findIndex(a => a && String(a.sku || '').trim() === String(n.sku || '').trim() && Number(a.quantidade) === Number(n.quantidade));
          if (i < 0) return null;
          const a = pool.splice(i, 1)[0];
          /* Codex #914 (P2): a linha mesclada PARTE DA ANTIGA (data da venda, valores, descrição, UF, nº do pedido, custo da data,
             imposto — tudo o que não é comissão/frete fica como está: o refazer de provisórios é um reparo FINANCEIRO, não pode
             mudar receita nem data de período). Da nova entram só comissão e frete, e só quando a fonte melhorou. */
          const m = Object.assign({}, a); delete m.id;
          m.comissao = n.comissao; m.comissao_fonte = n.comissao_fonte; m.frete_vendedor = n.frete_vendedor; m.frete_fonte = n.frete_fonte;
          if (_rk(a.comissao_fonte) <= _rk(n.comissao_fonte)) { m.comissao = a.comissao; m.comissao_fonte = a.comissao_fonte; }
          if (_rk(a.frete_fonte) <= _rk(n.frete_fonte)) { m.frete_vendedor = a.frete_vendedor; m.frete_fonte = a.frete_fonte; }
          m.margem = (m.custo != null && m.comissao != null && m.frete_vendedor != null)
            ? Math.round((Number(m.valor_produto) - Number(m.custo) - Number(m.comissao) - Number(m.frete_vendedor) - Number(m.imposto || 0)) * 100) / 100 : null;
          return m;
        });
        return out.some(m => m == null) ? null : out;
      };
      /* melhorou = nenhum dos dois campos piorou e pelo menos um subiu (a pior fonte de CADA campo, não a do pedido todo) */
      const melhorou = (novas, antigas) => {
        const c1 = _pior1(novas, 'comissao_fonte'), c0 = _pior1(antigas, 'comissao_fonte');
        const f1 = _pior1(novas, 'frete_fonte'), f0 = _pior1(antigas, 'frete_fonte');
        return c1 <= c0 && f1 <= f0 && (c1 < c0 || f1 < f0);
      };
      _mgc.refazer_apagados = 0; _mgc.refazer_trocados = 0; _mgc.refazer_incompletos = 0; _mgc.refazer_falhas = 0; _mgc.refazer_sem_melhora = 0; _mgc.refazer_divergentes = 0;
      const jaGravados = new Set();

      if (refazer && paraRefazer.size) {
        for (const cod of paraRefazer) {
          const novas = porPedido[String(cod)];
          if (!novas || !novas.length) continue;                       // sem substituto: não mexe
          if (!completas(novas)) { _mgc.refazer_incompletos++; jaGravados.add(String(cod)); continue; }
          const qs = 'vendas_historico?empresa=eq.' + encodeURIComponent(empresa) + '&canal=eq.magalu&numero_loja=eq.' + encodeURIComponent(cod);
          // Codex PR#51 (2ª rodada): SEM cópia de segurança válida, não apaga. Se o GET falhar
          // ou vier corrompido, a restauração seria impossível e o pedido sumiria do histórico
          // pra sempre — o oposto do que este modo existe pra fazer.
          let antigas = null;
          try { const rOld = await supaReq(empresa, 'GET', qs + '&select=*', null); if (rOld.ok) { const j0 = JSON.parse(rOld.body || 'null'); if (Array.isArray(j0)) antigas = j0; } } catch (e) { antigas = null; }
          if (!antigas || !antigas.length) { _mgc.refazer_sem_backup = (_mgc.refazer_sem_backup || 0) + 1; jaGravados.add(String(cod)); continue; }
          let novasGravar = novas;
          if (soProvisorios || !alvosSemSku.has(String(cod))) {   /* alvo só provisório (de madrugada, ou no manual): reparo financeiro, nunca reconstrução */
            novasGravar = mesclar(novas, antigas);
            if (!novasGravar) { _mgc.refazer_divergentes++; jaGravados.add(String(cod)); continue; }   /* linhas não casam 1:1 — não troca */
            if (!melhorou(novasGravar, antigas)) { _mgc.refazer_sem_melhora++; jaGravados.add(String(cod)); continue; }   /* 16/11 (P1-4): o financeiro ainda não chegou — fica como está */
          }
          const del = await supaReq(empresa, 'DELETE', qs, null);
          if (!del.ok) {
            // Codex PR#51 (3ª rodada): DELETE com resposta perdida (timeout/socket) volta ok:false
            // mesmo tendo apagado — sair aqui removeria o pedido do histórico pra sempre. Então
            // CONFERE o estado real antes de decidir: se as linhas sumiram, segue a troca; se
            // continuam lá, não apagou mesmo e o pedido fica intocado.
            // Codex PR#51 (4ª rodada): se a conferência TAMBÉM cair, o estado fica desconhecido —
            // e abandonar aí pode ter apagado o pedido pra sempre. Insiste algumas vezes antes de
            // desistir; sem resposta, o pedido entra em `refazer_indefinidos` com o snapshot em
            // memória registrado no log, pra conserto manual (restaurar às cegas duplicaria caso
            // o DELETE não tenha acontecido).
            let aindaTem = null;
            for (let tv = 0; tv < 6 && aindaTem === null; tv++) {
              if (tv) await dorme(1200 + tv * 800);
              try { const rChk = await supaReq(empresa, 'GET', qs + '&select=numero_loja', null); if (rChk.ok) { const j1 = JSON.parse(rChk.body || 'null'); if (Array.isArray(j1)) aindaTem = j1.length; } } catch (e) { aindaTem = null; }
            }
            if (aindaTem === null) {
              (_mgc.refazer_indefinidos = _mgc.refazer_indefinidos || []).push(String(cod));
              console.log('[CACA-MAGALU] ⚠️ estado indefinido no pedido ' + cod + ' — snapshot tinha ' + antigas.length + ' linha(s); conferir no histórico');
              jaGravados.add(String(cod)); continue;
            }
            if (aindaTem > 0) { _mgc.refazer_falhas++; jaGravados.add(String(cod)); continue; }
            _mgc.refazer_delete_ambiguo = (_mgc.refazer_delete_ambiguo || 0) + 1;   // apagou de fato: segue e grava as novas
          }
          _mgc.refazer_apagados++;
          const ins = await supaReq(empresa, 'POST', 'vendas_historico', novasGravar);
          if (!ins.ok) {
            // Codex PR#51 (4ª rodada): o POST pode ter GRAVADO e só a resposta ter se perdido —
            // restaurar às cegas colocaria as linhas velhas AO LADO das novas (receita dobrada e
            // o SKU vazio de volta). Confere o que está no banco antes de decidir.
            let jaEntrou = null;
            for (let tv = 0; tv < 6 && jaEntrou === null; tv++) {
              if (tv) await dorme(1200 + tv * 800);
              try { const rChk2 = await supaReq(empresa, 'GET', qs + '&select=numero_loja', null); if (rChk2.ok) { const j2 = JSON.parse(rChk2.body || 'null'); if (Array.isArray(j2)) jaEntrou = j2.length; } } catch (e) { jaEntrou = null; }
            }
            if (jaEntrou !== null && jaEntrou > 0) { _mgc.linhas += novasGravar.length; _mgc.refazer_trocados++; }   // gravou: nada a restaurar
            else if (jaEntrou === 0) {
              _mgc.refazer_falhas++;
              let voltou = false;
              try { const rb = await supaReq(empresa, 'POST', 'vendas_historico', antigas.map(x => { const y = Object.assign({}, x); delete y.id; return y; })); voltou = Boolean(rb && rb.ok); } catch (e) { voltou = false; }
              if (!voltou) { (_mgc.refazer_perdidos = _mgc.refazer_perdidos || []).push(String(cod)); }
            } else {
              _mgc.refazer_falhas++;
              (_mgc.refazer_indefinidos = _mgc.refazer_indefinidos || []).push(String(cod));
              console.log('[CACA-MAGALU] ⚠️ gravação indefinida no pedido ' + cod + ' — conferir no histórico antes de rodar de novo');
            }
          } else { _mgc.linhas += novasGravar.length; _mgc.refazer_trocados++; }
          jaGravados.add(String(cod));
          await dorme(120);
        }
      }

      const restantes = res2.linhas.filter(l => !jaGravados.has(String(l.numero_loja)));
      for (let i0 = 0; i0 < restantes.length; i0 += 200) {
        const lote = restantes.slice(i0, i0 + 200);
        const ins = await supaReq(empresa, 'POST', 'vendas_historico', lote);
        if (!ins.ok) throw new Error('gravação: status ' + ins.status + ' ' + String(ins.body || '').slice(0, 120));
        _mgc.linhas += lote.length;
        await dorme(120);
      }
      try { const _hc = HIST_CACHE(); for (const k of Object.keys(_hc)) delete _hc[k]; } catch (e) {}
      if (_mgc.inseridos || _mgc.removidos_cancelados) console.log('[CACA-MAGALU] +' + _mgc.inseridos + ' pedido(s) / ' + _mgc.linhas + ' linha(s), -' + _mgc.removidos_cancelados + ' cancelado(s) (' + de + ' a ' + ate + ')');
    } catch (e) {
      _mgc.erro = String(e.message || e).slice(0, 200);
      console.log('[CACA-MAGALU] falhou: ' + _mgc.erro);
    }
    _mgc.rodando = false;
    _mgc.fim = new Date().toISOString();
    return _mgc;
  }

  /* 25/12/2026 — O ACERTO do que já está gravado (lib/checkout/magalu-historico-acerto): a comissão e o frete que o Magalu cobrou, do cofre, e o
     pedido contado duas vezes. modo 'ver' só mostra; 'gravar' muda. Mora aqui porque mexe nas mesmas linhas da caça: a trava `rodando` é a mesma
     (e o backfill, que olha a caça, também espera). */
  const codigosDe = (de, ate) => require('./magalu-cobrado').codigosDoPeriodo({ fetch, magaluEmpresa: MAGALU_EMP(), de, ate });
  async function acertarGravado(de, ate, empresa, modo) {
    const gravar = modo === 'gravar';
    _mgc.rodando = true; _mgc.acerto = { rodando: true, de, ate, gravar, em: new Date().toISOString() };
    try {
      const r = await require('./magalu-historico-acerto').criar({ empresa, supaReq, CACHE_DIR, readJson, lerBanco: magaluFreteSkuLer, cofre: o.cofreMagalu, pausa: o.pausaAcerto, codigosDe }).acertar({ de, ate, gravar });
      _mgc.acerto = Object.assign({ rodando: false, em: _mgc.acerto.em, fim: new Date().toISOString() }, r);
      if (gravar) { try { const _hc = HIST_CACHE(); for (const k of Object.keys(_hc)) delete _hc[k]; } catch (e) {} }
      if (r.mudadas || r.apagadas || r.falhas) console.log('[CACA-MAGALU] acerto pelo cofre (' + de + ' a ' + ate + '): ' + r.mudadas + ' linha(s) corrigida(s), ' + r.apagadas + ' repetida(s) apagada(s), ' + r.falhas + ' falha(s)');
    } catch (e) {
      _mgc.acerto = Object.assign(_mgc.acerto, { rodando: false, fim: new Date().toISOString(), erro: String((e && e.message) || e).slice(0, 200) });
      console.log('[CACA-MAGALU] acerto pelo cofre falhou: ' + _mgc.acerto.erro);
    }
    _mgc.rodando = false;
    return _mgc;
  }

  // roda de hora em hora: pega os últimos 3 dias (cobre o que a Magalu registrar com atraso)
  async function cacaMagaluCron() {
    /* 28/12/2026: a madrugada desta empresa está refazendo o histórico (e as vendas da Magalu saem de lá prontas): a de hora em hora cede — lib/checkout/noturna-fila */
    if (require('./noturna-fila').naMadrugadaDe(EMPRESA)) { console.log('[CACA-MAGALU] ' + EMPRESA + ': a madrugada está rodando, fica pra próxima hora'); return Object.assign({}, _mgc, { adiado: 'a madrugada da empresa está rodando' }); }
    const isoD = dt => dt.toISOString().slice(0, 10);
    const hoje = new Date();
    const ini = new Date(hoje); ini.setDate(ini.getDate() - 3);
    return cacaMagalu(isoD(ini), isoD(hoje), EMPRESA);
  }
  /* 16/11 (P1-4): de madrugada, refaz as linhas PROVISÓRIAS dos últimos 60 dias (comissão/frete que não vieram do
     financeiro) — quando o financeiro chegar, a estimativa vira real sem ninguém clicar em nada */
  async function cacaMagaluProvisorios() {
    const isoD = dt => dt.toISOString().slice(0, 10);
    const hoje = new Date();
    const ini = new Date(hoje); ini.setDate(ini.getDate() - 60);
    await cacaMagalu(isoD(ini), isoD(hoje), EMPRESA, { refazer: 'provisorios' });
    /* 25/12/2026: e o cofre, que a coleta diária do Magalu enche, corrige o que o Bling gravou errado — inclusive o que se dizia "real" */
    /* 26/12/2026: o ANO inteiro, não só 60 dias — o relatório de vendas subido no Financeiro diz o que o Magalu cobrou desde janeiro (na AMBTotal, agosto e setembro seguiam
       com a taxa do Bling). Só lê o banco e o cofre, e a linha já certa não é regravada.
       01/01/2027: desde 1º de janeiro do ano PASSADO. Na virada "o ano inteiro" virou um dia, e em janeiro só se olhavam 60: as vendas de 07 e 10/06 da AMBTotal, que o refazer de um
       dia da Shopee tinha recriado sem a comissão, não seriam acertadas nunca mais, com o valor delas no cofre */
    return cacaMagalu((Number(isoD(hoje).slice(0, 4)) - 1) + '-01-01', isoD(hoje), EMPRESA, { acertar: 'gravar' });
  }

  return { magaluLinhas, cacaMagalu, cacaMagaluCron, cacaMagaluProvisorios, estado: () => _mgc };
}

module.exports = { criarCacaMagalu };
