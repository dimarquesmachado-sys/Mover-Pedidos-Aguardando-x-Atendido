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
   A GUIA QUE ESTÁ NO FINANCEIRO VEM SOZINHA (27/12/2026, lib/financas-guias): pouco depois do deploy e de cada envio lá. A que o extrato do banco prova que foi paga entra como
     confirmada, com o dia; a que não, como prevista, e se confirma quando o extrato chegar. O que alguém apagou, ou voltou pra previsto, não é refeito.
     do Financeiro: marcar(ms?) agenda · trazer() → Promise<{ lancadas, confirmadas, faltam }>
   Entra como PREVISTA, e só troca o imposto estimado depois de confirmada: o PDF é a cobrança, não o comprovante. `pago` é a pessoa dizendo que pagou.
   ───────────────────────────────────────────────────────────────────────────── */
const lerIsolado = require('../leitor-isolado').criar({ modulo: require.resolve('../dre-das'), funcao: 'ler' });   /* 26/12: o PDF é lido numa linha separada, com prazo e teto de memória */
const DA = require('../dre-anexos');
const DC = require('../dre-config');
const DL = require('../dre-lancamentos');
const { raizDe } = require('../dre-notas');
const { recusaCsrf } = require('../http/acao-segura');
const F = require('../financas-arquivo'), FG = require('../financas-guias'), MOV = require('../financas-movimento');
/* alguém já disse que não: estava confirmada e voltou pra previsto, no botão ou no formulário (Codex #2227) */
const desdita = (l) => l.historico.some((h) => h.antes && h.antes.status === 'confirmado');
const QUEM = 'Sistema (Financeiro)', ESPERA_BOOT = 150 * 1000, ESPERA_ENVIO = 5 * 1000, ESPERA_DE_NOVO = 60 * 1000, MAX_VEZES = 15;
const MULTA = 'multas-e-penalidades', mesBR = (m) => m.slice(5) + '/' + m.slice(0, 4), reais = (c) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function criar(o) {
  for (const n of ['prefixo', 'json', 'CACHE_DIR', 'cnpjDaEmpresa', 'paraLancar', 'trancado', 'agora']) if (!o || !o[n]) throw new Error('rotas-dre-das: falta ' + n);
  const { prefixo, json, CACHE_DIR, cnpjDaEmpresa, paraLancar, trancado, agora, movimento, ligado, agendar } = o, casar = o.casar || ((c) => c), depois = o.depois || (() => null), ENVIAR = prefixo + '/dre-das-enviar';

  function lancar(g, dito, conteudo, config, quem) {
    const arq = DL.arquivo(CACHE_DIR), avisos = [], sai = (situacao, motivo) => Object.assign({ mes: g.mes, numero: g.numero, complementar: g.complementar, principal: g.principal, acrescimos: g.acrescimos, total: g.total, situacao, avisos }, motivo ? { motivo } : {});
    if (g.cnpj.slice(0, 8) !== raizDe(cnpjDaEmpresa())) return sai('recusada', 'a guia é de outra empresa');
    const reg = DC.regimeDoMes(config, g.mes); if (!reg.ok || reg.regime !== 'simples') return sai('recusada', 'em ' + mesBR(g.mes) + ' o regime na Configuração não é o Simples');
    const cat = config.categorias.find((c) => c.tipo === 'imposto' && c.ativa); if (!cat) return sai('recusada', 'falta a categoria "Simples Nacional (DAS)": use o botão Sugeridas, na Configuração');
    const lido = DL.ler(arq); if (!lido.ok) return sai('recusada', lido.erro);
    const pedido = 'das-' + g.numero, status = dito.pago ? 'confirmado' : 'previsto', achar = (d, p) => d.lancamentos.find((l) => l.pedido === p);
    const pagaEm = dito.prova ? ' · paga em ' + dito.prova.dia.split('-').reverse().join('/') + ', pelo extrato do ' + (F.ORIGENS[dito.prova.conta] || 'banco') : '';
    /* o extrato do banco prova: a prevista vira confirmada. Se alguém já a voltou pra previsto, vale o que a pessoa disse; e o valor que ela mudou não é o que o banco pagou (Codex #2227) */
    const confirmar = (l, mes, valor) => { if (!dito.prova || l.status !== 'previsto' || l.centavos !== valor || desdita(l) || trancado([l.mes, mes])) return false; return agir({ acao: 'mudar', id: l.id, rev: l.rev, dados: Object.assign({}, l, { mes, status: 'confirmado', obs: (l.obs + pagaEm).slice(0, 500) }) }).ok; };
    const agir = (p, guardar) => DL.agir(arq, config, p, quem, agora(), guardar);
    let ja = achar(lido.dados, pedido);
    if (ja && ja.apagado) return sai('apagada', 'ela já foi lançada e alguém apagou: restaure em Apagados, no mês ' + mesBR(g.mes));
    if (!ja) {
      const f = trancado([g.mes]); if (f) return sai('recusada', f.erro);
      /* a mesma guia lançada à mão, ou emitida de novo por atraso (outro número, o mesmo imposto) */
      /* e a que não é complementar num mês que já tem guia: pode ser a que SUBSTITUI a outra (retificada, recalculada), e as duas somadas dobrariam o imposto (auditoria 25/12, item 14) */
      const valores = [g.principal, g.total], doMes = dito.mesmo.includes(g.numero) ? [] : lido.dados.lancamentos.filter((l) => !l.apagado && l.mes === g.mes && (config.categorias.find((c) => c.id === l.categoria) || {}).tipo === 'imposto');
      const igual = doMes.find((l) => valores.includes(l.centavos)), outra = igual || (g.complementar ? null : doMes[0]);
      /* a guia que o banco prova que foi paga conta, mesmo que o mês já tenha outra. Só ao lado das que vieram de guia: a lançada à mão pode ser esta mesma */
      const pagas = !!dito.prova && doMes.every((l) => /^das-\d+$/.test(l.pedido || ''));
      if (outra && !pagas) return sai('duvida', mesBR(g.mes) + ' já tem "' + outra.descricao + '", de ' + reais(outra.centavos) + (igual ? ': parece a mesma' : ': se esta substitui aquela, apague a antiga antes; se são duas a pagar, lance mesmo assim'));
      const r = agir({ acao: 'criar', pedido, dados: { categoria: cat.id, socio: null, fornecedor: 'Receita Federal', descricao: 'DAS ' + mesBR(g.mes) + (g.complementar ? ' complementar' : ''), centavos: g.principal, mes: g.mes, vencimento: g.pagar_ate, status, obs: 'Guia nº ' + g.numero + pagaEm } });
      if (!r.ok) return sai('recusada', r.erro);
    }
    /* daqui pra baixo, o que faltar é dito e entra quando o mesmo PDF subir de novo */
    let l = achar(DL.ler(arq).dados, pedido);
    if (!l.anexos.length) {
      const a = agir({ acao: 'anexar', id: l.id, rev: l.rev, anexo: { nome: dito.nome, tipo: 'boleto', ext: 'pdf', bytes: conteudo.length } }, (id, e) => { try { DA.guardar(CACHE_DIR, id, e, conteudo); } catch (x) { throw Object.assign(new Error('anexo'), { anexo: true, code: x && x.code }); } return () => DA.tirar(CACHE_DIR, id, e); });
      if (a.ok) l = a.lancamento; else avisos.push('o PDF não ficou anexado: ' + a.erro);
    }
    const confirmou = !!ja && confirmar(l, l.mes, g.principal);
    if (ja && dito.pago && l.status === 'previsto' && !confirmou) avisos.push('ela está como prevista: confirme em ' + mesBR(l.mes));
    if (g.acrescimos) {
      const mes = (dito.pago ? dito.pago_em : g.pagar_ate).slice(0, 7), jaMulta = achar(DL.ler(arq).dados, pedido + '-multa');
      if (!jaMulta) {
        const f = trancado([mes]), m = f ? { ok: false, erro: f.erro } : agir({ acao: 'criar', pedido: pedido + '-multa', dados: { categoria: MULTA, socio: null, fornecedor: 'Receita Federal', descricao: 'Multa e juros da guia de ' + mesBR(g.mes), centavos: g.acrescimos, mes, vencimento: g.pagar_ate, status, obs: 'Guia nº ' + g.numero } });
        if (!m.ok) avisos.push('a multa e os juros (' + reais(g.acrescimos) + ') não entraram: ' + m.erro);
      }
      /* a multa que já estava: o que falta nela é dito, como na guia (Codex #1793) */
      else if (jaMulta.apagado) avisos.push('a multa e os juros (' + reais(g.acrescimos) + ') foram apagados: restaure em Apagados, no mês ' + mesBR(jaMulta.mes));
      else if (dito.pago && jaMulta.status === 'previsto' && !confirmar(jaMulta, mes, g.acrescimos)) avisos.push('a multa e os juros estão como previstos: confirme em ' + mesBR(jaMulta.mes));
    }
    return sai(confirmou ? 'confirmada' : ja ? 'ja' : 'lancada');
  }

  /* ── as que estão no Financeiro ── */
  const guardadas = FG.criar({ pasta: () => F.pasta(CACHE_DIR), ler: lerIsolado, conteudo: (id) => F.conteudo(CACHE_DIR, id) });
  /* as guias guardadas, os extratos e o que cada saída pra Receita pagou. `limpo`: tudo foi lido (o que falta ler não pode virar "não existe") */
  async function ver() {
    const c = DC.ler(DC.arquivo(CACHE_DIR)), l = F.lista(CACHE_DIR), dre = DL.ler(DL.arquivo(CACHE_DIR)); if (!c.ok || !l.ok || !dre.ok || !raizDe(cnpjDaEmpresa())) return null;
    const { guias, faltam } = await guardadas.ler(l.docs), m = movimento ? await movimento.ler(l.docs) : { lidos: [], faltam: 0 }, contas = casar(MOV.juntar(m.lidos)), config = paraLancar(c.config);
    /* a saída do banco que já pagou uma guia do DRE (vinda daqui, do botão, ou lançada à mão) é dela, mesmo que alguém a tenha voltado pra previsto */
    const deImposto = new Set(config.categorias.filter((k) => k.tipo === 'imposto').map((k) => k.id)), multaDe = (k) => (k.pedido && dre.dados.lancamentos.find((y) => !y.apagado && y.pedido === k.pedido + '-multa')) || { centavos: 0 };
    const donas = dre.dados.lancamentos.filter((k) => !k.apagado && (k.status === 'confirmado' || desdita(k)) && deImposto.has(k.categoria)).map((k) => ({ numero: String(k.pedido || k.id).replace(/^das-/, ''), mes: k.mes, pagar_ate: k.vencimento || new Date(Date.UTC(+k.mes.slice(0, 4), +k.mes.slice(5) + 1, 0)).toISOString().slice(0, 10), total: k.centavos + multaDe(k).centavos }));
    /* a que foi apagada pra dar lugar a outra do mesmo mês e valor não disputa a saída com ela, nem a de outra empresa (Codex #2227) */
    const apagadas = new Set(dre.dados.lancamentos.filter((k) => k.apagado && /^das-\d+$/.test(k.pedido || '')).map((k) => k.pedido.slice(4))), minha = raizDe(cnpjDaEmpresa()), g0 = guias.map((x) => x.guia).filter((g) => g.cnpj.slice(0, 8) === minha), valem = g0.filter((g) => !apagadas.has(g.numero) || !g0.some((h) => !apagadas.has(h.numero) && h.mes === g.mes && h.total === g.total));
    return { guias, contas, config, prova: FG.provar(valem, contas, donas), faltam: faltam + m.faltam, limpo: !faltam && !m.faltam && m.lidos.every((x) => x.r && x.r.fecha) };
  }
  async function trazer() {
    const nada = { lancadas: [], confirmadas: [], faltam: 0 }, v = await ver(); if (!v) return nada; const { guias, config, prova } = v, vistas = new Set(); if (!guias.length) return Object.assign(nada, { faltam: v.faltam });
    /* a que o banco prova primeiro, na ordem em que foi paga: a que ela substituiu não toma o lugar dela */
    const ordem = (x) => { const p = prova.get(x.guia.numero); return p ? '0' + p.dia : '1' + x.guia.mes + (x.guia.complementar ? 'b' : 'a'); };
    for (const x of guias.slice().sort((a, b) => ordem(a).localeCompare(ordem(b)))) {
      const g = x.guia; if (vistas.has(g.numero)) continue; vistas.add(g.numero);
      const p = prova.get(g.numero) || null, lido = DL.ler(DL.arquivo(CACHE_DIR)); if (!lido.ok) break;
      const meus = lido.dados.lancamentos.filter((k) => k.pedido === 'das-' + g.numero || k.pedido === 'das-' + g.numero + '-multa');
      if (meus.length === (g.acrescimos ? 2 : 1) && meus.every((k) => k.apagado || k.anexos.length || /-multa$/.test(k.pedido)) && (!p || meus.every((k) => k.apagado || k.status === 'confirmado'))) continue;   /* (já está tudo lá: não abre o arquivo) */
      const b = F.conteudo(CACHE_DIR, x.id); if (!b.ok) { nada.faltam++; continue; }
      const r = lancar(g, { nome: x.nome, pago: !!p, pago_em: p && p.dia, mesmo: [], prova: p }, b.buf, config, QUEM);
      if (r.situacao === 'lancada') nada.lancadas.push(g.mes); if (r.situacao === 'confirmada') nada.confirmadas.push(g.mes);
    }
    return Object.assign(nada, { faltam: nada.faltam + v.faltam });
  }
  let marcado = null, trazendo = null, vezes = 0;
  const marcar = (ms) => { if (!ligado || marcado) return; marcado = (agendar || setTimeout)(() => { marcado = null; return rodar(); }, ms === undefined ? ESPERA_ENVIO : ms); if (marcado && marcado.unref) marcado.unref(); };
  async function rodar() {
    if (trazendo) { marcar(ESPERA_DE_NOVO); return; }
    let r = null; trazendo = trazer(); try { r = await trazendo; } catch (e) { console.log('[DRE] ' + prefixo + ': não trouxe as guias do Financeiro: ' + String((e && e.message) || e).slice(0, 120)); } finally { trazendo = null; }
    if (r && (r.lancadas.length || r.confirmadas.length)) console.log('[DRE] ' + prefixo + ': guias do Financeiro — lançadas: ' + (r.lancadas.join(', ') || 'nenhuma') + '; confirmadas pelo extrato: ' + (r.confirmadas.join(', ') || 'nenhuma'));
    /* (28/12, F5) e o que é cada gasto do extrato, com a guia já no lugar dela (lib/checkout/rotas-dre-gastos) */
    try { await depois(); } catch (e) { r = null; console.log('[DRE] ' + prefixo + ': não lancei os gastos do extrato: ' + String((e && e.message) || e).slice(0, 120)); }
    if (r && !r.faltam) { vezes = 0; return; }
    if (++vezes < MAX_VEZES) marcar(ESPERA_DE_NOVO); else vezes = 0;   /* (volta no próximo envio, ou no próximo deploy) */
  }
  marcar(ESPERA_BOOT);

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
    const lido = await lerIsolado(conteudo), r = lido.ok ? lido.r : { ok: false, erro: lido.motivo === 'ocupado' ? 'o servidor está sem memória livre agora: mande esta guia de novo daqui a pouco' : 'não consegui ler este PDF: confira se é a guia que a Receita gera' }; if (!r.ok) { json(res, lido.motivo === 'ocupado' ? 503 : 422, r); return true; }
    const config = paraLancar(c.config), guias = r.guias.map((g) => lancar(g, dito, conteudo, config, quem));
    if (guias.some((g) => g.situacao === 'lancada')) console.log('[DRE] ' + prefixo + ': ' + quem + ' — DAS pelo PDF: ' + guias.filter((g) => g.situacao === 'lancada').map((g) => g.mes).join(', '));
    json(res, 200, { ok: true, guias, outras: r.outras, ruins: r.ruins });
    return true;
  }
  return Object.assign(rota, { ENVIAR, marcar, trazer, ver });
}
module.exports = { criar };
