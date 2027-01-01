'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-financas-conferente.js — O QUE FALTA NO MÊS, NA TELA DO FINANCEIRO (30/12/2026 — F7a de docs/NORTE-FINANCAS.md; a conta é de lib/financas-conferente)

   GET <prefixo>/financas-falta?ano=AAAA → { ok, ano, meses, faltam, nao_sei, sem_conferir } (lib/financas-conferente › conferir) | 400 | 500
   Chamada por rotas-dre depois da guarda dela (só admin). Só leitura, e nada vai ao Bling:
     as vendas de cada mês   <prefixo>/historico-longo (a mesma leitura do DRE e do dashboard), um mês por vez; o que não veio inteiro fica "não sei"
     o que está guardado     lib/financas-arquivo › lista
     os CT-e lidos           lib/dre-notas › doMes (o grupo "frete", de qualquer transportadora); o mês que não se leu fica null
     se vieram do ML         `cteDoMes(mes)` (lib/dre-notas-ml, por rotas-dre-notas) → { veio, dias }; sem a função, ou se ela falhar, null (não se sabe)
     o regime do mês         lib/dre-config
   ═════════════════════════════════════════════════════════════════════ */
const C = require('../financas-conferente'), F = require('../financas-arquivo'), N = require('../dre-notas'), DC = require('../dre-config');
const PRAZO_MS = 170000;
const fim = (m) => m + '-' + String(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate()).padStart(2, '0');
const diaSP = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

function criar(o) {
  for (const n of ['prefixo', 'json', 'CACHE_DIR', 'agora', 'chamar']) if (!o || !o[n]) throw new Error('rotas-financas-conferente: falta ' + n);
  const { prefixo, json, CACHE_DIR, agora, chamar } = o, cteDoMes = typeof o.cteDoMes === 'function' ? o.cteDoMes : null, LER = prefixo + '/financas-falta';
  /* os pedidos de cada canal no mês, ou null: resposta que falhou, cortada ou sem os canais não é "não vendeu" */
  async function vendasDo(mes) {
    let r; try { r = await chamar('GET', prefixo + '/historico-longo?de=' + mes + '-01&ate=' + fim(mes) + '&so_leitura=1&devolvidas=dentro', null, PRAZO_MS); } catch (e) { return null; }
    const c = r && r.status === 200 && ehObj(r.corpo) && r.corpo.ok === true && !r.corpo.truncado ? r.corpo.canais : null; if (!ehObj(c)) return null;
    const v = {}; for (const k of Object.keys(c)) { const n = ehObj(c[k]) ? c[k].pedidos : null; if (!Number.isInteger(n) || n < 0) return null; v[k] = n; }
    return v;
  }
  async function rotas(req, res, urlObj, method) {
    if (urlObj.pathname !== LER || method !== 'GET') return false;
    const hoje = diaSP(agora()), ano = urlObj.searchParams.get('ano') || hoje.slice(0, 4);
    if (!/^20\d\d$/.test(ano) || ano > hoje.slice(0, 4)) { json(res, 400, { ok: false, erro: 'ano inválido' }); return true; }
    const l = F.lista(CACHE_DIR); if (!l.ok) { json(res, l.status || 500, { ok: false, erro: l.erro }); return true; }
    const cfg = DC.ler(DC.arquivo(CACHE_DIR)), vendas = {}, fretes = {}, fretes_ml = {};
    for (let i = 1; i <= 12; i++) {
      const mes = ano + '-' + String(i).padStart(2, '0'); if (mes >= hoje.slice(0, 7)) break;
      vendas[mes] = await vendasDo(mes);
      let n; try { n = N.doMes(CACHE_DIR, mes); } catch (e) { n = { erro: 'x' }; }
      fretes[mes] = !n || n.erro || !Array.isArray(n.grupos) ? null : ((n.grupos.find((g) => g.id === 'frete') || {}).notas || 0);
      let c = null; if (cteDoMes) try { c = cteDoMes(mes); } catch (e) { c = null; }
      fretes_ml[mes] = ehObj(c) ? c : null;
    }
    const regimeDe = (m) => { if (!cfg.ok) return null; const g = DC.regimeDoMes(cfg.config, m); return g.ok ? g.regime : null; };
    json(res, 200, Object.assign({ ok: true }, C.conferir({ ano, hoje, vendas, docs: l.docs, fretes, fretes_ml, regimeDe })));
    return true;
  }
  return Object.assign(rotas, { LER });
}
module.exports = { criar };
