'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   SUBIR A GUIA DO SIMPLES (DAS) EM PDF E ELA SE LANÇA SOZINHA (25/12/2026 — D5 de docs/NORTE-DRE.md), chamada por lib/checkout/rotas-dre depois da guarda dela.

     POST <prefixo>/dre-das-enviar   o corpo é UM PDF cru, até 10 MB; no header x-dre-das, em JSON com encodeURIComponent: { nome, pago: true|false, pago_em: 'AAAA-MM-DD' (com pago: o dia em que pagou), mesmo?: [números] }
       → { ok, guias: [{ mes, numero, complementar, principal, acrescimos, total, situacao, motivo?, avisos }], outras, ruins } | 400 | 413 | 415 | 422 (o PDF não abre) | 500

   Cada guia vira um lançamento em "Simples Nacional (DAS)", no mês das VENDAS, com o valor do IMPOSTO; o mês já tem outra (a complementar): as duas somam, como sempre.
   Multa e juros não são imposto da venda: vão à parte, em Multas e Penalidades, no mês em que se PAGOU (`pago_em`: o "pagar até" da guia é o prazo, não o pagamento —
   Codex #1793); a que ainda não foi paga, no mês do prazo. O PDF fica anexado.
     situacao: lancada · ja (o número dela já está lançado: subir de novo não dobra; se faltou o anexo, ele entra) · apagada (alguém apagou: não volta sozinha) ·
               duvida (o mês já tem outra guia e esta não é complementar: a mesma lançada à mão, emitida de novo, ou uma que substitui a outra — só entra com o número dela em `mesmo`) ·
               recusada (motivo)
   Entra como PREVISTA, e só troca o imposto estimado depois de confirmada: o PDF é a cobrança, não o comprovante. `pago` é a pessoa dizendo que pagou.
   ───────────────────────────────────────────────────────────────────────────── */
const lerIsolado = require('../leitor-isolado').criar({ modulo: require.resolve('../dre-das'), funcao: 'ler' });   /* 26/12: o PDF é lido numa linha separada, com prazo e teto de memória */
const DA = require('../dre-anexos');
const DC = require('../dre-config');
const DL = require('../dre-lancamentos');
const { raizDe } = require('../dre-notas');
const { recusaCsrf } = require('../http/acao-segura');
const MULTA = 'multas-e-penalidades', mesBR = (m) => m.slice(5) + '/' + m.slice(0, 4), reais = (c) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function criar(o) {
  for (const n of ['prefixo', 'json', 'CACHE_DIR', 'cnpjDaEmpresa', 'paraLancar', 'trancado', 'agora']) if (!o || !o[n]) throw new Error('rotas-dre-das: falta ' + n);
  const { prefixo, json, CACHE_DIR, cnpjDaEmpresa, paraLancar, trancado, agora } = o, ENVIAR = prefixo + '/dre-das-enviar';

  function lancar(g, dito, conteudo, config, quem) {
    const arq = DL.arquivo(CACHE_DIR), avisos = [], sai = (situacao, motivo) => Object.assign({ mes: g.mes, numero: g.numero, complementar: g.complementar, principal: g.principal, acrescimos: g.acrescimos, total: g.total, situacao, avisos }, motivo ? { motivo } : {});
    if (g.cnpj.slice(0, 8) !== raizDe(cnpjDaEmpresa())) return sai('recusada', 'a guia é de outra empresa');
    const reg = DC.regimeDoMes(config, g.mes); if (!reg.ok || reg.regime !== 'simples') return sai('recusada', 'em ' + mesBR(g.mes) + ' o regime na Configuração não é o Simples');
    const cat = config.categorias.find((c) => c.tipo === 'imposto' && c.ativa); if (!cat) return sai('recusada', 'falta a categoria "Simples Nacional (DAS)": use o botão Sugeridas, na Configuração');
    const lido = DL.ler(arq); if (!lido.ok) return sai('recusada', lido.erro);
    const pedido = 'das-' + g.numero, status = dito.pago ? 'confirmado' : 'previsto', achar = (d, p) => d.lancamentos.find((l) => l.pedido === p);
    const agir = (p, guardar) => DL.agir(arq, config, p, quem, agora(), guardar);
    let ja = achar(lido.dados, pedido);
    if (ja && ja.apagado) return sai('apagada', 'ela já foi lançada e alguém apagou: restaure em Apagados, no mês ' + mesBR(g.mes));
    if (!ja) {
      const f = trancado([g.mes]); if (f) return sai('recusada', f.erro);
      /* a mesma guia lançada à mão, ou emitida de novo por atraso (outro número, o mesmo imposto) */
      /* e a que não é complementar num mês que já tem guia: pode ser a que SUBSTITUI a outra (retificada, recalculada), e as duas somadas dobrariam o imposto (auditoria 25/12, item 14) */
      const valores = [g.principal, g.total], doMes = dito.mesmo.includes(g.numero) ? [] : lido.dados.lancamentos.filter((l) => !l.apagado && l.mes === g.mes && (config.categorias.find((c) => c.id === l.categoria) || {}).tipo === 'imposto');
      const igual = doMes.find((l) => valores.includes(l.centavos)), outra = igual || (g.complementar ? null : doMes[0]);
      if (outra) return sai('duvida', mesBR(g.mes) + ' já tem "' + outra.descricao + '", de ' + reais(outra.centavos) + (igual ? ': parece a mesma' : ': se esta substitui aquela, apague a antiga antes; se são duas a pagar, lance mesmo assim'));
      const r = agir({ acao: 'criar', pedido, dados: { categoria: cat.id, socio: null, fornecedor: 'Receita Federal', descricao: 'DAS ' + mesBR(g.mes) + (g.complementar ? ' complementar' : ''), centavos: g.principal, mes: g.mes, vencimento: g.pagar_ate, status, obs: 'Guia nº ' + g.numero } });
      if (!r.ok) return sai('recusada', r.erro);
    }
    /* daqui pra baixo, o que faltar é dito e entra quando o mesmo PDF subir de novo */
    const l = achar(DL.ler(arq).dados, pedido);
    if (!l.anexos.length) {
      const a = agir({ acao: 'anexar', id: l.id, rev: l.rev, anexo: { nome: dito.nome, tipo: 'boleto', ext: 'pdf', bytes: conteudo.length } }, (id, e) => { try { DA.guardar(CACHE_DIR, id, e, conteudo); } catch (x) { throw Object.assign(new Error('anexo'), { anexo: true, code: x && x.code }); } return () => DA.tirar(CACHE_DIR, id, e); });
      if (!a.ok) avisos.push('o PDF não ficou anexado: ' + a.erro);
    }
    if (ja && dito.pago && l.status === 'previsto') avisos.push('ela está como prevista: confirme em ' + mesBR(l.mes));
    if (g.acrescimos) {
      const mes = (dito.pago ? dito.pago_em : g.pagar_ate).slice(0, 7), jaMulta = achar(DL.ler(arq).dados, pedido + '-multa');
      if (!jaMulta) {
        const f = trancado([mes]), m = f ? { ok: false, erro: f.erro } : agir({ acao: 'criar', pedido: pedido + '-multa', dados: { categoria: MULTA, socio: null, fornecedor: 'Receita Federal', descricao: 'Multa e juros da guia de ' + mesBR(g.mes), centavos: g.acrescimos, mes, vencimento: g.pagar_ate, status, obs: 'Guia nº ' + g.numero } });
        if (!m.ok) avisos.push('a multa e os juros (' + reais(g.acrescimos) + ') não entraram: ' + m.erro);
      }
      /* a multa que já estava: o que falta nela é dito, como na guia (Codex #1793) */
      else if (jaMulta.apagado) avisos.push('a multa e os juros (' + reais(g.acrescimos) + ') foram apagados: restaure em Apagados, no mês ' + mesBR(jaMulta.mes));
      else if (dito.pago && jaMulta.status === 'previsto') avisos.push('a multa e os juros estão como previstos: confirme em ' + mesBR(jaMulta.mes));
    }
    return sai(ja ? 'ja' : 'lancada');
  }

  let lendo = false;
  async function rota(req, res, method, quem) {
    if (method !== 'POST') { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
    const csrf = recusaCsrf(req, method);
    if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
    const parar = (st, erro) => { if (res.setHeader) res.setHeader('Connection', 'close'); json(res, st, { ok: false, erro }); return true; };   /* (antes de ler tudo: como no anexo) */
    let dito; try { dito = JSON.parse(decodeURIComponent(String((req.headers && req.headers['x-dre-das']) || ''))); } catch (e) { dito = null; }
    if (!dito || typeof dito !== 'object' || typeof dito.pago !== 'boolean') return parar(400, 'faltam os dados do envio — recarregue a tela');
    /* pagou: em que dia (é o que diz o mês da multa). Dia que não existe, ou que ainda não chegou, não é pagamento */
    const hoje = new Date(agora() - 3 * 3600000).toISOString().slice(0, 10), dia = dito.pago ? dito.pago_em : null;
    if (dito.pago && (typeof dia !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(dia) || Number.isNaN(Date.parse(dia + 'T12:00:00Z')) || new Date(dia + 'T12:00:00Z').toISOString().slice(0, 10) !== dia || dia > hoje)) return parar(400, 'diga o dia em que pagou (até hoje)');
    dito = { nome: String(dito.nome || 'DAS.pdf').slice(-120), pago: dito.pago, pago_em: dia, mesmo: Array.isArray(dito.mesmo) ? dito.mesmo : [] };
    if (lendo) return parar(409, 'outra guia está entrando agora: espere terminar');   /* (um por vez, antes de receber o arquivo: cada um fica inteiro na memória — Codex #2042) */
    lendo = true; try { return await receber(req, res, dito, quem, parar); } finally { lendo = false; }
  }
  async function receber(req, res, dito, quem, parar) {
    let conteudo; try { conteudo = await DA.receber(req); } catch (e) { return parar(e.status || 400, e.message); }
    if (DA.extensaoDe(conteudo) !== 'pdf') { json(res, 415, { ok: false, erro: 'só PDF' }); return true; }
    const c = DC.ler(DC.arquivo(CACHE_DIR)); if (!c.ok) { json(res, 500, c); return true; }
    if (!raizDe(cnpjDaEmpresa())) { json(res, 500, { ok: false, erro: 'não sei o CNPJ desta empresa, então não dá pra conferir de quem é a guia' }); return true; }
    const lido = await lerIsolado(conteudo), r = lido.ok ? lido.r : { ok: false, erro: 'não consegui ler este PDF: confira se é a guia que a Receita gera' }; if (!r.ok) { json(res, 422, r); return true; }
    const config = paraLancar(c.config), guias = r.guias.map((g) => lancar(g, dito, conteudo, config, quem));
    if (guias.some((g) => g.situacao === 'lancada')) console.log('[DRE] ' + prefixo + ': ' + quem + ' — DAS pelo PDF: ' + guias.filter((g) => g.situacao === 'lancada').map((g) => g.mes).join(', '));
    json(res, 200, { ok: true, guias, outras: r.outras, ruins: r.ruins });
    return true;
  }
  return Object.assign(rota, { ENVIAR });
}
module.exports = { criar };
