'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   AS NOTAS DO DRE — as rotas (24/12/2026; docs/NORTE-DRE-PRESUMIDO.md, P5a). Chamada por lib/checkout/rotas-dre DEPOIS da guarda do DRE
   (só admin, só empresa com DRE): sozinha ela não confere sessão. A tela: <prefixo>/dre-notas (lib/checkout/painel/dre-notas).
     GET  <prefixo>/dre-notas-ler?mes=AAAA-MM   (sem mês: o mais novo com nota, ou o de agora) { ok, mes, meses, impostos, sabe_cnpj, resumo, difal: { linhas: [{ uf, mensal, notas, valor }] } | { erro },
          comparacao: { linhas } (lib/dre-notas-apurado) | { erro } | null (o mês não é do Lucro Presumido) }
          regra: null (o mês não tem regime configurado) | { erro } | { regime, notas, certas, propria, faltam, problemas } (01/01/2027, lib/dre-notas-regra: as notas de venda contra a regra do mês)
          canceladas: null (ainda não conferiu) | { erro } | lib/checkout/notas-cancelados-mkt › lista (as notas das vendas que o marketplace cancelou ou devolveu — Magalu, Mercado Livre, TikTok e Shopee —, do ano todo)
          ml: null (empresa sem Mercado Livre) | lib/dre-notas-ml › estado, e `sozinho` (puxa todo dia)
          bling: null (a empresa que não usa as notas) | lib/dre-notas-bling › estado (02/01/2027: as de todos os canais, toda noite)
     POST <prefixo>/dre-notas-puxar  { mes } ou { de, ate } (30/12: as datas que a pessoa quiser, até ontem) → 202 { ok, de, ate }: puxa do Mercado Livre as notas e os CT-e, em segundo plano | 400 | 409 | 500
     POST <prefixo>/dre-notas-enviar   o corpo são os arquivos CRUS, um colado no outro; no header x-dre-notas, os tamanhos ("1200,3400") →
          { ok, novas, trocadas, repetidas, eventos, ignorados, recusados: [{ nome, erro }], recusados_total, meses } | 400 | 409 | 413 | 500
          O nome de um .xml volta como "#N" (a posição no envio: a tela sabe qual é); o de dentro do zip, com o nome dele. Nenhum é guardado nem vai pro log.
   ───────────────────────────────────────────────────────────────────────────── */
const N = require('../dre-notas');
const IE = require('../dre-ie');
const { comparar } = require('../dre-notas-apurado');
const ML = require('../dre-notas-ml');
const NR = require('../dre-notas-regra');
const NB = require('../dre-notas-bling');
/* 30/12/2026 — o dono: "E puxar tudo de mes em mês a partir de Janeiro 2026". A empresa que puxa sozinha busca uma vez tudo desde este dia (lib/dre-notas-ml › desde) */
const ML_DESDE = '2026-01-01';
const DA = require('../dre-anexos');
const NC = require('./notas-cancelados-mkt');
const { recusaCsrf } = require('../http/acao-segura');
const MAX_ENVIO = 40 * 1024 * 1024, MAX_ARQUIVOS = 200;

function criar(o) {
  for (const n of ['prefixo', 'json', 'CACHE_DIR', 'cnpjDaEmpresa', 'mesDeAgora', 'apuracaoDe']) if (!o || !o[n]) throw new Error('rotas-dre-notas: falta ' + n);
  const { prefixo, json, CACHE_DIR, cnpjDaEmpresa, mesDeAgora, apuracaoDe } = o, LER = prefixo + '/dre-notas-ler', ENVIAR = prefixo + '/dre-notas-enviar', PUXAR = prefixo + '/dre-notas-puxar';
  const raiz = () => N.raizDe(cnpjDaEmpresa());
  const temML = o.atendeML || ((e) => require('../../ml-full').atendeML(e));
  const ml = o.empresa && temML(o.empresa) ? ML.criar({ empresa: o.empresa, dir: CACHE_DIR, raiz, sozinho: o.mlSozinho || (() => false), desde: ML_DESDE, agora: o.agora }) : null;
  const bl = o.empresa && o.blingGet && o.blingDesde ? NB.criar({ empresa: o.empresa, dir: CACHE_DIR, raiz, sozinho: () => !!o.blingDesde(), desde: o.blingDesde, ler: (c, sinal) => o.blingGet(c, undefined, sinal), agora: o.agora }) : null;
  async function rotas(req, res, urlObj, method, quem) {
    const p = urlObj.pathname;
    if (p === LER && method === 'GET') {
      const pedido = urlObj.searchParams.get('mes'); let meses;
      try { meses = N.meses(CACHE_DIR); } catch (e) { json(res, 500, { ok: false, erro: 'não consegui ler as notas guardadas' }); return true; }
      const mes = pedido == null ? meses[0] || mesDeAgora() : pedido, r = N.doMes(CACHE_DIR, mes);
      if (r.erro) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      const ie = IE.ler(IE.arquivo(CACHE_DIR)), difal = ie.ok ? { linhas: IE.separar(r.difal, ie.estado) } : { erro: ie.erro };   /* (sem saber da IE, não se diz de que jeito a guia sai) */
      const a = apuracaoDe(mes), comparacao = !a || a.erro ? a : { linhas: comparar(r.grupos, a.tributos, a.apurados) };
      const g = o.regraDe ? o.regraDe(mes) : null, cf = g && !g.erro ? NR.doMes(CACHE_DIR, mes, g, g.marca) : g, regra = cf && !cf.erro ? Object.assign({ regime: g.regime }, cf) : cf && { erro: cf.erro };
      let canceladas; try { canceladas = NC.lista(CACHE_DIR); if (!canceladas.rodou_em) canceladas = null; } catch (e) { canceladas = { erro: 'não consegui ler a conferência das notas canceladas' }; }
      json(res, 200, { ok: true, mes, meses, canceladas, impostos: N.IMPOSTOS, sabe_cnpj: !!raiz(), resumo: Object.assign({}, r, { difal: undefined }), difal, comparacao, regra, ml: ml && Object.assign(ml.estado(), { sozinho: ml.sozinho() }), bling: bl && bl.sozinho() ? bl.estado() : null });
      return true;
    }
    if (p === PUXAR && method === 'POST' && ml) {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let corpo; try { corpo = await o.readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const r = ml.pedir(corpo && (corpo.de !== undefined || corpo.ate !== undefined) ? { de: corpo.de, ate: corpo.ate } : corpo && corpo.mes, quem);
      if (r.ok) console.log('[DRE] ' + prefixo + ': ' + quem + ' — puxar do Mercado Livre as notas de ' + r.de + ' a ' + r.ate);
      json(res, r.ok ? 202 : r.status, r.ok ? r : { ok: false, erro: r.erro }); return true;
    }
    if (p === ENVIAR && method === 'POST') {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      /* recusado antes de ler tudo: a conexão fecha depois da resposta (como no anexo) */
      const parar = (st, erro) => { if (res.setHeader) res.setHeader('Connection', 'close'); json(res, st, { ok: false, erro }); return true; };
      const dito = String((req.headers && req.headers['x-dre-notas']) || ''), tam = /^\d{1,9}(,\d{1,9})*$/.test(dito) ? dito.split(',').map(Number) : null;
      if (!tam || tam.length > MAX_ARQUIVOS || tam.some((t) => !(t > 0))) return parar(400, 'o envio veio sem os dados dos arquivos — recarregue a tela');
      let corpo; try { corpo = await DA.receber(req, MAX_ENVIO); } catch (e) { return parar(e.status || 400, e.message); }
      if (tam.reduce((a, b) => a + b, 0) !== corpo.length) { json(res, 400, { ok: false, erro: 'o envio chegou incompleto — tente de novo' }); return true; }
      let i = 0; const r = await N.importar(CACHE_DIR, raiz(), tam.map((t, k) => ({ nome: '#' + (k + 1), conteudo: corpo.subarray(i, i += t) })));
      if (r.erro) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      console.log('[DRE] ' + prefixo + ': ' + quem + ' — subiu notas: ' + r.novas + ' novas, ' + r.repetidas + ' repetidas, ' + r.eventos + ' eventos, ' + r.recusados_total + ' recusadas');
      json(res, 200, Object.assign({ ok: true }, r)); return true;
    }
    json(res, 405, { ok: false, erro: 'método não aceito' }); return true;
  }
  /* (01/01/2027) o Financeiro pergunta se o CT-e do mês veio do Mercado Livre; empresa sem ele: null (não se sabe) */
  return Object.assign(rotas, { LER, ENVIAR, PUXAR, cteDoMes: ml ? (mes) => ml.cteDoMes(mes) : null });
}
module.exports = { criar };
