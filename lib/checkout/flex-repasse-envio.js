'use strict';
/* lib/checkout/flex-repasse-envio.js — O QUE O MERCADO LIVRE PAGA PELO ENVIO NO FLEX, PERGUNTADO A ELE NA HORA (31/12/2026). As três empresas.

   O dono, com ~490 vendas do ML "estimadas" no Ano da AMBTotal: "MLivre disponibiliza na hora a comissão frete etc. … Não aguento mais fazer backfill toda hora. Tem q apredner a pegar os
   valores dos locais corretos e lançar direito no dashboard".
   A comissão já entrava certa. Faltava o que o ML devolve pelo envio na venda Flex com frete grátis (R$ 0,80 a R$ 1,50): o histórico só aprendia no extrato do Mercado Pago, uns 9 dias depois da
   venda, e até lá deixava o motoboy inteiro e a marca "estimado". As vendas de hoje já perguntavam ao ML (lib/ml-pesca, `credito_ml`); aqui o histórico pergunta igual, a mesma conta:
       a compensação, se ele deu uma · o bruto do envio, se a loja não paga nada · senão, base_cost − o que ele cobra da loja (11,00 − 9,90 = 1,10, o que a tela da venda mostra)

   QUEM MANDA segue sendo o extrato (lib/checkout/flex-repasse-mp): é nele que está o estorno. Isto vale enquanto ele não diz, e a venda fica "provisória": a madrugada confere quando ele chega. E, nas vendas
   em que os dois já disseram, a resposta é comparada (`confere`): se passar a não bater, para de valer, e a rotina diz.

   O QUE NÃO SE ADIVINHA fica como estava, com o motivo: o envio que não é Flex, a venda cancelada, a que o ML não mostra, o valor que não veio ou veio negativo, a do carrinho em que o mesmo envio é de
   mais de uma venda (o valor é um só, e a parte de cada uma não se sabe) e a que saiu em mais de um envio (são vários motoboys, e a linha leva um: somar só o que o ML paga daria lucro que não existe — Codex #2665). Só leitura (GET), no ritmo de ads-coleta; nada vai ao Bling.

   O livro: <CACHE>/_flex_envio/AAAA-MM.json = { venda: { dia, valor | motivo | falhou, em, n, extrato? } } — sem dado de comprador. `extrato`: o que ele trouxe depois, é a prova da comparação — fica no livro
   porque a venda conferida sai da fila da madrugada, e a prova não pode sair com ela (Codex #2665). O motor o lê quando refaz o dia (flex-repasse-mp).

     valorDoEnvio(envio, custos) → reais | null · valor(CACHE_DIR, venda, dia) → reais | null
     confere(pares: [{ ml, extrato }]) → { comparadas, bateram, vale }
     criar({ CACHE_DIR, garantirTokenML, fetch, pausaMs?, agora? }) → { perguntar([{ venda, dia }], { minutos }) → o resumo · rodada({ faltam: [{ venda, dia }], sabidas: [{ venda, dia, extrato }], minutos }) → o resumo, com
          `confere`: primeiro compara as PROVAS mais novas (pergunta das sabidas o que faltar pra 10; com o veredito "não bate", 10 novas por rodada, pra ele poder voltar), guarda o veredito em `_confere.json`, e só
          pergunta as que faltam se ele vale. Com menos de 5 provas, segue o veredito que havia } */
const fs = require('fs'), path = require('path'), { gravarAtomico } = require('../escrita-atomica');
const PASTA = '_flex_envio', TETO = 25, RECENTE_DIAS = 45, DE_NOVO = { recente: 1, antiga: 30 };   /* de quantos em quantos dias se pergunta outra vez a que ficou sem valor */
const MINIMO = 5, BATE = 0.9, AMOSTRA = 10, PROVAS = 20;   /* das 20 provas mais novas: com 5 comparações ou mais, 9 em cada 10 têm que bater; e se procuram 10 */
const cent = (v) => Math.round(v * 100) / 100, pos = (v) => (isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0), ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x), DIA = /^\d{4}-\d{2}-\d{2}$/;
const entre = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);

function valorDoEnvio(envio, custos) {
  if (!ehObj(envio) || !ehObj(custos) || !Array.isArray(custos.senders) || custos.senders.length !== 1 || !ehObj(custos.senders[0])) return null;   /* mais de um remetente: não se sabe qual é a loja */
  const s = custos.senders[0], cobra = s.cost == null ? null : Number(s.cost), base = envio.base_cost == null ? null : Number(envio.base_cost); if (cobra === null || !(cobra >= 0)) return null;
  const compensa = pos(s.compensation) + (Array.isArray(s.compensations) ? s.compensations : []).reduce((t, x) => t + pos(x && x.amount), 0);
  const v = compensa > 0 ? compensa : cobra === 0 && pos(custos.gross_amount) > 0 ? Number(custos.gross_amount) : base !== null && base > 0 ? base - cobra : null;
  return v === null || cent(v) < 0 || cent(v) > TETO ? null : cent(v);
}

/* ── o livro ── */
const arq = (dir, mes) => path.join(dir, PASTA, mes + '.json');
function lerMes(dir, mes) { try { const j = JSON.parse(fs.readFileSync(arq(dir, mes), 'utf8')); return ehObj(j) ? j : {}; } catch (e) { return {}; } }   /* não existe ou ilegível: pergunta de novo */
function anotar(dir, fichas) {
  const meses = new Map(); for (const [v, x] of fichas) { const k = x.dia.slice(0, 7); if (!meses.has(k)) meses.set(k, {}); meses.get(k)[v] = x; }
  for (const [mes, novo] of meses) { fs.mkdirSync(path.join(dir, PASTA), { recursive: true }); gravarAtomico(arq(dir, mes), JSON.stringify(Object.assign(lerMes(dir, mes), novo))); }
}
const ficha = (dir, venda, dia) => (dir && venda && DIA.test(String(dia || '')) ? lerMes(dir, dia.slice(0, 7))[venda] || null : null);
const doLivro = (dir, venda, dia) => { const x = ficha(dir, String(venda || ''), dia); return x && typeof x.valor === 'number' && x.valor >= 0 && x.valor <= TETO ? x.valor : null; };
/* as vendas em que os dois já disseram, das mais novas: é o que o ML responde HOJE que interessa */
function provas(dir) {
  let nomes = []; try { nomes = fs.readdirSync(path.join(dir, PASTA)).filter((n) => /^\d{4}-\d{2}\.json$/.test(n)).sort().reverse(); } catch (e) { return []; }
  const out = []; for (const n of nomes) { if (out.length >= PROVAS) break; for (const x of Object.values(lerMes(dir, n.slice(0, 7)))) if (x && typeof x.valor === 'number' && typeof x.extrato === 'number') out.push({ dia: x.dia, ml: x.valor, extrato: x.extrato }); }
  return out.sort((a, b) => b.dia.localeCompare(a.dia)).slice(0, PROVAS);
}
/* o veredito da última comparação: "não bate" cala o livro inteiro, até voltar a bater */
const arqConfere = (dir) => path.join(dir, PASTA, '_confere.json'), vale = (dir) => { try { return JSON.parse(fs.readFileSync(arqConfere(dir), 'utf8')).vale !== false; } catch (e) { return true; } };
function valor(dir, venda, dia) { const v = doLivro(dir, venda, dia); return v !== null && vale(dir) ? v : null; }

/* o que o ML disse na hora × o que o extrato trouxe depois. Sem comparação bastante, vale: é a mesma conta das vendas de hoje, conferida em 13/08 contra a tela do ML */
function confere(pares) { const bateram = pares.filter((x) => Math.abs(x.ml - x.extrato) < 0.011).length; return { comparadas: pares.length, bateram, vale: pares.length < MINIMO || bateram / pares.length >= BATE }; }

/* ── o Mercado Livre ── */
function criar(o) {
  for (const n of ['CACHE_DIR', 'garantirTokenML', 'fetch']) if (!o || !o[n]) throw new Error('flex-repasse-envio: falta ' + n);
  const agora = o.agora || (() => Date.now()), F = require('./ml-frete-que-faltava'), pausa = o.pausaMs == null ? 250 : o.pausaMs;
  const transporte = () => require('../ads-coleta').transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, pausaMs: pausa });
  async function uma(get, venda) {
    const r = await F.perguntar(get, venda, { flex: true }); if (r.motivo) return { motivo: r.motivo }; if (!r.flex) return { motivo: 'nao_e_flex' };
    if (r.pacote && r.envios.some((e) => e.irmas.length)) return { motivo: 'carrinho' };
    if (r.envios.length !== 1) return { motivo: 'varios_envios' };
    const v = valorDoEnvio(r.envios[0].envio, r.envios[0].custos); return v === null ? { motivo: 'sem_valor' } : { valor: v };
  }
  const eu = {
    async rodada(q) {
      const dir = o.CACHE_DIR, antes = vale(dir), marcar = () => { const f = new Map(); for (const x of q.sabidas) { const y = ficha(dir, x.venda, x.dia); if (y && typeof y.valor === 'number' && y.extrato !== x.extrato) f.set(x.venda, Object.assign({}, y, { extrato: x.extrato })); } if (f.size) anotar(dir, f); return provas(dir); };
      const tem = marcar().length, novas = q.sabidas.filter((x) => doLivro(dir, x.venda, x.dia) === null).sort((a, b) => b.dia.localeCompare(a.dia)).slice(0, antes ? Math.max(0, AMOSTRA - tem) : AMOSTRA), a = novas.length ? await eu.perguntar(novas, { minutos: q.minutos }) : null;
      const c = confere(marcar()); if (c.comparadas < MINIMO) c.vale = antes; fs.mkdirSync(path.join(dir, PASTA), { recursive: true }); gravarAtomico(arqConfere(dir), JSON.stringify(Object.assign({ em: new Date(agora()).toISOString() }, c)));
      const r = c.vale && !(a && a.parou) && q.faltam.length ? await eu.perguntar(q.faltam, { minutos: q.minutos }) : { perguntadas: 0, com_valor: 0, motivos: {}, sem_resposta: 0, restam: c.vale ? q.faltam.length : 0 };
      return Object.assign(r, { confere: c }, a && a.parou ? { parou: a.parou } : {});
    },
    async perguntar(vendas, q) {
      const hoje = new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), prazo = agora() + ((q && q.minutos) || 10) * 60000, res = { perguntadas: 0, com_valor: 0, motivos: {}, sem_resposta: 0, restam: 0 };
      const fila = vendas.map((x) => Object.assign({ ja: ficha(o.CACHE_DIR, x.venda, x.dia) }, x)).filter((x) => DIA.test(x.dia) && !(x.ja && (typeof x.ja.valor === 'number' || entre(x.ja.em, hoje) < (entre(x.dia, hoje) <= RECENTE_DIAS ? DE_NOVO.recente : DE_NOVO.antiga))));
      fila.sort((a, b) => ((a.ja || {}).n || 0) - ((b.ja || {}).n || 0) || b.dia.localeCompare(a.dia));   /* a nunca perguntada primeiro, da mais nova pra mais velha */
      let get = transporte(), seguidas = 0, fichas = new Map(); const guarda = () => { if (fichas.size) anotar(o.CACHE_DIR, fichas); fichas = new Map(); };
      try { for (const [i, x] of fila.entries()) {
        if (agora() >= prazo) { res.parou = 'o tempo desta rodada acabou'; res.restam = fila.length - i; break; }
        if (res.perguntadas && res.perguntadas % 300 === 0) get = transporte();   /* o login do ML vale 6 h */
        res.perguntadas++; const base = { dia: x.dia, em: hoje, n: ((x.ja || {}).n || 0) + 1 };
        try { const r = await uma(get, x.venda); seguidas = 0; if (r.motivo) res.motivos[r.motivo] = (res.motivos[r.motivo] || 0) + 1; else res.com_valor++; fichas.set(x.venda, Object.assign(base, r)); } catch (e) {
          if (e instanceof F.Parar) { res.parou = e.message; res.restam = fila.length - i; break; }
          const negou = e instanceof F.Negou; if (!negou && !(e instanceof F.Falhou)) throw e;
          if (negou) res.motivos.negou = (res.motivos.negou || 0) + 1; else res.sem_resposta++;
          fichas.set(x.venda, Object.assign(base, negou ? { motivo: 'negou' } : { falhou: e.message }));
          if (++seguidas >= 10) { res.parou = 'o Mercado Livre não respondeu 10 vendas seguidas (' + e.message + ')'; res.restam = fila.length - i - 1; break; }
        }
        if (fichas.size >= 25) guarda();
      } } finally { guarda(); }
      return res;
    },
  };
  return eu;
}
module.exports = { valorDoEnvio, valor, ficha, confere, vale, criar, anotar, PASTA };
