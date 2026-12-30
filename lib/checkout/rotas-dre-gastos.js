'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-dre-gastos.js — O QUE É CADA GASTO DO EXTRATO, NA TELA E NO DRE (28/12/2026 — F5 de docs/NORTE-FINANCAS.md; a conta é de lib/financas-gastos)

   GET  /financas-gastos?ano=AAAA → { ok, ano, rev, faltam, quem: [{ chave, nome, quantas, valor, meses, ultimo, regra, sugestao, dre: { lancado, a_mao, mexido, apagado, fechado, pergunta, espera } }], marketplace, categorias, socios, fora, rendimentos: [{ conta, numero, mes, estado, presumido }] (lib/financas-rendimentos) }
   POST /financas-gastos-dizer { rev, regras, tirar } → { ok, rev, feito: { criados, mudados, tirados, confirmados, fechados, recusados } } | 409 com `duplica` e `chave` (o que o sistema já conta)
   Chamada por rotas-dre depois da guarda dela (só admin).

     lancar() → Promise<feito | null>    põe no DRE o que já foi dito: pouco depois do deploy, de cada envio ao Financeiro e de cada resposta na tela
   O mês fechado não é mexido: o que cairia nele é contado e dito. Extrato por ler, ou que não fechou, não apaga nada: o que não se leu não é o que não existe.
   ═════════════════════════════════════════════════════════════════════ */
const G = require('../financas-gastos'), RD = require('../financas-rendimentos'), DL = require('../dre-lancamentos'), F = require('../financas-arquivo'), { recusaCsrf } = require('../http/acao-segura');
const mais = (m, n) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'CACHE_DIR', 'trancado', 'agora', 'ver']) if (!o || !o[n]) throw new Error('rotas-dre-gastos: falta ' + n);
  const { prefixo, json, readBody, CACHE_DIR, trancado, agora, ver } = o, LER = prefixo + '/financas-gastos', DIZER = prefixo + '/financas-gastos-dizer';
  const arqD = () => DL.arquivo(CACHE_DIR), arqG = () => G.arquivo(CACHE_DIR);

  const agrupar = (v) => G.agrupar(v.contas, new Set([...v.prova.values()].map((p) => p.linha)));
  /* tudo o que a conta usa, lido agora. Depois do `ver` não há espera: ninguém mexe no meio */
  async function juntar() {
    const v = await ver(); if (!v) return { ok: false, erro: 'não consegui ler o DRE ou o Financeiro desta empresa' };
    const r = G.ler(arqG()); if (!r.ok) return r;
    const grupos = agrupar(v), dias = grupos.quem.flatMap((g) => g.linhas.map((x) => x.dia.slice(0, 7))).concat(RD.itens(v.contas).map((x) => x.mes)).sort(), d = DL.ler(arqD()); if (!d.ok) return d;
    /* os lançamentos, com os que se repetem todo mês e ainda não foram confirmados: o aluguel previsto é o que o banco pagou */
    const lancamentos = d.dados.lancamentos.slice(); if (dias.length) for (let m = mais(dias[0], -2); m <= mais(dias[dias.length - 1], 1); m = mais(m, 1)) { const x = DL.doMes(arqD(), v.config, m); if (!x.ok) return x; lancamentos.push(...x.lancamentos.filter((l) => String(l.id).includes('@'))); }
    /* um lançamento à mão prova uma coisa só: o que já é um gasto do extrato não serve pro imposto da aplicação (Codex #2477) */
    const plano = G.planejar({ grupos: grupos.quem, regras: r.regras, config: v.config, lancamentos });
    return { ok: true, v, r, grupos, plano, rende: RD.planejar({ contas: v.contas, config: v.config, lancamentos, ocupados: plano.usados }) };
  }
  let vez = Promise.resolve();
  const lancar = () => (vez = vez.catch(() => null).then(aplicar));   /* um de cada vez: a tela e a rotina não lançam o mesmo juntas */
  async function aplicar() {
    const j = await juntar(); if (!j.ok) throw new Error(j.erro);
    /* (29/12) e o que a aplicação rendeu (lib/financas-rendimentos), pelo mesmo caminho */
    const { v } = j, plano = RD.juntar(j.plano, j.rende), feito = { criados: 0, mudados: 0, tirados: 0, confirmados: 0, fechados: 0, recusados: [] };
    const faz = (meses, pedido, conta) => { if (trancado(meses)) { feito.fechados++; return null; } const r = DL.agir(arqD(), v.config, pedido, G.QUEM, agora()); if (!r.ok) { feito.recusados.push(r.erro); return null; } if (conta) feito[conta]++; return r.lancamento; };
    for (const { l } of plano.confirmar) faz([l.mes], { acao: 'status', id: l.id, rev: l.rev, status: 'confirmado' }, 'confirmados');
    for (const x of plano.criar) faz([x.d.mes], { acao: 'criar', pedido: x.id, dados: x.d, ciente: x.ciente }, 'criados');
    for (const { l, d, ciente } of plano.mudar) faz([l.mes, d.mes], { acao: 'mudar', id: l.id, rev: l.rev, dados: d, ciente }, 'mudados');
    for (const { l, d, ciente } of plano.restaurar) { const x = faz([l.mes, d.mes], { acao: 'restaurar', id: l.id, rev: l.rev }, 'criados'); if (x) faz([x.mes, d.mes], { acao: 'mudar', id: x.id, rev: x.rev, dados: d, ciente }); }
    if (v.limpo) { for (const { l } of plano.apagar) faz([l.mes], { acao: 'apagar', id: l.id, rev: l.rev }, 'tirados'); for (const { l } of plano.voltar) faz([l.mes], { acao: 'status', id: l.id, rev: l.rev, status: 'previsto' }, 'mudados'); }
    /* (29/12) no Lucro Presumido, o que ela rendeu também paga IRPJ e CSLL: o DRE lê daqui */
    { const d = await juntar(); if (!d.ok) throw new Error(d.erro); RD.guardar(RD.arquivo(CACHE_DIR), d.v.contas, d.rende, d.v.limpo); }   /* (de novo: o previsto que se repete ganhou um número ao ser confirmado) */
    if (feito.criados || feito.mudados || feito.tirados || feito.confirmados || feito.recusados.length) console.log('[DRE] ' + prefixo + ': gastos do extrato — ' + feito.criados + ' lançado(s), ' + feito.mudados + ' mudado(s), ' + feito.tirados + ' tirado(s), ' + feito.confirmados + ' previsto(s) confirmado(s)' + (feito.fechados ? ', ' + feito.fechados + ' em mês fechado' : '') + (feito.recusados.length ? ', ' + feito.recusados.length + ' recusado(s): ' + feito.recusados[0] : ''));
    return feito;
  }

  async function rota(req, res, urlObj, method, quem) {
    const p = urlObj.pathname;
    if (p === LER && method === 'GET') {
      const ano = urlObj.searchParams.get('ano') || ''; if (!/^20[2-9]\d$/.test(ano)) { json(res, 400, { ok: false, erro: 'diga o ano' }); return true; }
      await vez.catch(() => null); const j = await juntar(); if (!j.ok) { json(res, 500, { ok: false, erro: j.erro }); return true; }
      const { v, r, grupos, plano } = j, fechado = new Map(), estaFechado = (m) => { if (!fechado.has(m)) fechado.set(m, !!trancado([m])); return fechado.get(m); }, porCriar = new Map(plano.criar.concat(plano.restaurar).map((x) => [x.id, x.d.mes]));
      const de = G.regrasDe(r.regras, grupos.quem.map((g) => g.chave)), linha = (g) => {
        const l = g.linhas.filter((x) => x.dia.slice(0, 4) === ano); if (!l.length) return null; const regra = r.regras[de.get(g.chave)] || null, dre = { lancado: 0, a_mao: 0, mexido: 0, apagado: 0, fechado: 0, pergunta: 0, espera: 0 };
        for (const x of l) { const e = plano.estado.get(x.id), m = porCriar.get(x.id); if (e === 'espera') dre[estaFechado(m) ? 'fechado' : 'espera']++; else if (e === 'a-mao') dre.a_mao++; else if (e && e !== 'fora') dre[e]++; }
        return { chave: g.chave, nome: regra ? regra.nome : g.nome, quantas: l.length, valor: l.reduce((s, x) => s + x.valor, 0), meses: [...new Set(l.map((x) => +x.dia.slice(5, 7)))], ultimo: l[l.length - 1].dia, contas: [...new Set(l.map((x) => F.ORIGENS[x.conta]))],
          regra: regra && { vai: regra.vai, categoria: regra.categoria, socio: regra.socio, mes: regra.mes, porque: regra.porque }, sugestao: regra ? null : G.sugerir(g, v.config), dre };
      };
      json(res, 200, { ok: true, ano, rev: r.rev, faltam: v.faltam, limpo: v.limpo, quem: grupos.quem.map(linha).filter(Boolean).sort((a, b) => b.valor - a.valor), marketplace: grupos.marketplace[ano] || null, sem_dono: grupos.semDono[ano] || null, fora: G.FORA, rendimentos: RD.noMes(v.contas, j.rende, estaFechado, v.config).filter((x) => x.mes.slice(0, 4) === ano),
        categorias: v.config.categorias.filter((c) => c.ativa && G.TIPOS.includes(c.tipo)).map((c) => ({ id: c.id, nome: c.nome, tipo: c.tipo })), socios: v.config.socios.filter((s) => s.ativo).map((s) => ({ id: s.id, nome: s.nome })) });
      return true;
    }
    if (p !== DIZER || method !== 'POST') { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
    const csrf = recusaCsrf(req, method); if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
    let b; try { b = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
    const v = await ver(); if (!v) { json(res, 500, { ok: false, erro: 'não consegui ler o DRE ou o Financeiro desta empresa' }); return true; }
    const d = G.dizer(arqG(), b, v.config, quem, agora(), agrupar(v).quem); if (!d.ok) { json(res, d.status, d); return true; }
    console.log('[DRE] ' + prefixo + ': ' + quem + ' — disse o que é ' + (b.regras || []).length + ' gasto(s) do extrato' + ((b.tirar || []).length ? ', e desfez ' + b.tirar.length : ''));
    let feito = null; try { feito = await lancar(); } catch (e) { json(res, 500, { ok: false, erro: 'guardei o que você disse, mas não consegui lançar no DRE agora: ' + String((e && e.message) || e).slice(0, 160) + '. Ele tenta de novo sozinho.' }); return true; }
    json(res, 200, { ok: true, rev: d.rev, feito }); return true;
  }
  return Object.assign(rota, { LER, DIZER, lancar });
}
module.exports = { criar };
