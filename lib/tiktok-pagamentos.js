'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/tiktok-pagamentos.js — OS PAGAMENTOS QUE O TIKTOK DIZ QUE FEZ (29/12/2026 — F6 de docs/NORTE-FINANCAS.md)

   O financeiro do TikTok (lib/tiktok-financeiro) guarda os EXTRATOS: quanto cada pedido rendeu. O dinheiro que sai de lá pro banco é outra lista, a de PAGAMENTOS (um Pix quase todo
   dia, com o nome "BYTEDANCE"). É ela que se confere com o extrato do banco, uma a uma (lib/financas-repasse-tiktok).

   GET /finance/202309/payments (só leitura). Os campos, da documentação: `create_time` (quando o pagamento foi aberto), `paid_time` (quando foi pago), `status` (PROCESSING, PAID, FAILED),
   `amount` { value, currency } (o valor final do pagamento) e `reserve_amount` (o que ficou retido). O número da conta (`bank_account`) não é guardado.

     coletar(empresa, o?) → { ok, vistos, novos, guardados, desde, vazio?, erro? } | { pulado }     de madrugada, e uma vez depois do deploy
     ler(empresa, o?) → { ok, tem, pagamentos: [{ id, criado, pago_em (ms | null), situacao, valor (centavos | null: não se sabe) }], desde, ate } | { ok: false, erro }
        desde/ate: o que a coleta garante que está inteiro (null: ela ainda não provou)
     texto(coleta) → o que a madrugada mostra
     daEmpresa(empresa, o?) → { empresa, jaRodou, rodar } · depoisDoDeploy() → uma empresa depois da outra, só as conectadas que ainda não têm a lista (a que falhou tenta de novo na próxima subida)

   A 1ª coleta volta 400 dias. As outras voltam 45, ou até o pagamento mais velho que ainda não terminou: é o que pode ter mudado.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const DIA = 86400, INTEIRA = 400, VOLTA = 45, MAX_PAGINAS = 40, ESPERAS = [5000, 15000, 30000];
const TERMINOU = ['PAID', 'FAILED'];
const pasta = () => process.env.TIKTOK_CACHE_DIR || '/data', arquivo = (empresa) => path.join(pasta(), '_tiktok_pagamentos_' + empresa + '.json');
const objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x), seg = (x) => (Number(x) > 0 ? Math.floor(Number(x)) : null);
/* em reais: o valor de outra moeda, ou que não se lê, não vira número */
function centavos(x) { if (!objeto(x) || x.currency !== 'BRL' || x.value === '' || x.value == null) return null; const v = Number(x.value); return Number.isFinite(v) ? Math.round(v * 100) : null; }
/* o arquivo que existe e não se lê é erro: recomeçar do zero apagaria o que já se sabia */
function abrir(empresa) {
  let j; try { j = JSON.parse(fs.readFileSync(arquivo(empresa), 'utf8')); } catch (e) { if (e && e.code === 'ENOENT') return { pagamentos: {}, desde: null, ate: null }; throw new Error('não li os pagamentos do TikTok guardados: ' + ((e && e.message) || e)); }
  if (!objeto(j) || !objeto(j.pagamentos)) throw new Error('os pagamentos do TikTok guardados estão estragados'); return j;
}
const limitado = (r) => !!r && (r.http === 429 || /too many requests/i.test(String((r.corpo && r.corpo.message) || '')));
const conectada = (empresa, o) => !!(o && o.conectada ? o.conectada(empresa) : require('../tiktok-oauth').lerToken(empresa));

const coletando = new Map();
function coletar(empresa, o) { if (!coletando.has(empresa)) coletando.set(empresa, _coletar(empresa, o || {}).finally(() => coletando.delete(empresa))); return coletando.get(empresa); }
async function _coletar(empresa, o) {
  if (!conectada(empresa, o)) return { pulado: 'TikTok não conectado nesta empresa' };
  const g = abrir(empresa), chamar = o.chamar || require('../tiktok-oauth').chamar, espera = o.espera || ((ms) => new Promise((r) => setTimeout(r, ms))), agora = Math.floor((o.agora || Date.now)() / 1000);
  const longe = agora - INTEIRA * DIA, abertos = Object.values(g.pagamentos).filter((p) => !TERMINOU.includes(p.situacao)).map((p) => p.criado - 1);
  /* a volta curta só vale se encosta no que já estava garantido: senão ficaria um buraco no meio */
  const curta = Math.min(agora - VOLTA * DIA, ...abertos), segue = seg(g.desde) && seg(g.ate) && g.ate >= curta, desde = Math.max(longe, segue ? curta : longe);
  let token = '', vistos = 0, novos = 0, erro = null, acabou = false, vazio = false; const deAntes = new Set();
  for (let pag = 0; pag < MAX_PAGINAS && !erro && !acabou; pag++) {
    const params = { page_size: '50', sort_field: 'create_time', sort_order: 'DESC', create_time_ge: String(desde) }; if (token) params.page_token = token;
    let r = null; try { for (let t = 0; ; t++) { r = await chamar('/finance/202309/payments', params, {}, empresa); if (!limitado(r) || t >= ESPERAS.length) break; await espera(ESPERAS[t]); } } catch (e) { erro = String((e && e.message) || e).slice(0, 160); break; }
    const c = r && r.corpo, d = c && c.data; if (!r || !r.ok || !c || c.code !== 0 || !objeto(d)) { erro = 'pagamentos: ' + ((c && c.code !== 0 && c.message) || 'HTTP ' + (r && r.http) + (r && r.ok ? ', resposta que não dá pra ler' : '')); break; }
    /* sem a lista: a loja pode não ter pagamento nenhum, ou a resposta veio pela metade. Não se sabe, então nada fica garantido */
    if (!Array.isArray(d.payments)) { if (pag || d.payments != null || d.next_page_token) erro = 'pagamentos: resposta sem a lista'; else vazio = true; break; }
    for (const p of d.payments) {
      const id = p && p.id != null ? String(p.id) : '', criado = seg(p && p.create_time); if (!id || !criado) { erro = 'pagamentos: veio um sem o número ou sem a data'; continue; }
      vistos++; if (!g.pagamentos[id]) novos++;
      g.pagamentos[id] = { id, criado, pago_em: seg(p.paid_time), situacao: String(p.status || '').toUpperCase(), valor: centavos(p.amount), retido: centavos(p.reserve_amount) };
    }
    const proximo = String(d.next_page_token || ''); if (!proximo) { acabou = true; break; }
    if (deAntes.has(proximo)) { erro = 'pagamentos: o TikTok repetiu a página'; break; } deAntes.add(proximo); token = proximo; await espera(250);
  }
  if (!erro && !acabou && !vazio) erro = 'pagamentos: passou de ' + MAX_PAGINAS + ' páginas';
  if (acabou && !erro) { if (!segue) g.desde = desde; g.ate = agora; }
  g.vazio = vazio; g.em = agora; require('./escrita-atomica').gravarAtomico(arquivo(empresa), JSON.stringify(g));
  return { ok: !erro, vistos, novos, guardados: Object.keys(g.pagamentos).length, desde: g.desde || null, ...(vazio ? { vazio } : {}), ...(erro ? { erro } : {}) };
}
function ler(empresa) {
  let g; try { g = abrir(empresa); } catch (e) { return { ok: false, erro: e.message }; }
  const ms = (s) => (seg(s) ? s * 1000 : null), pagamentos = Object.values(g.pagamentos).filter((p) => objeto(p) && seg(p.criado)).map((p) => ({ id: String(p.id), criado: ms(p.criado), pago_em: ms(p.pago_em), situacao: String(p.situacao || ''), valor: Number.isFinite(p.valor) ? p.valor : null }))
    .sort((a, b) => a.criado - b.criado || (a.id < b.id ? -1 : 1));
  return { ok: true, tem: pagamentos.length > 0, pagamentos, desde: ms(g.desde), ate: ms(g.ate) };
}
const texto = (r) => (r.pulado ? 'PULADO: ' + r.pulado : r.erro ? 'erro: ' + r.erro : r.vazio ? 'o TikTok não listou pagamento nenhum' : r.vistos + ' pagamento(s) conferido(s) · ' + r.novos + ' novo(s) · ' + r.guardados + ' no total');
function daEmpresa(empresa, o) { return { empresa, jaRodou: () => { try { const g = abrir(empresa); return !conectada(empresa, o) || !!g.ate || !!g.vazio; } catch (e) { return false; } }, rodar: async () => texto(await coletar(empresa, o)) }; }
const depoisDoDeploy = (o) => require('./checkout/rotinas-do-deploy').cada({ rotina: 'pagamentos do TikTok', servico: 'tiktok', rotulo: 'pagamentos do TikTok', pecas: require('./empresas').lista().map((e) => daEmpresa(e, o)) });
module.exports = { coletar, ler, texto, daEmpresa, depoisDoDeploy, arquivo };
