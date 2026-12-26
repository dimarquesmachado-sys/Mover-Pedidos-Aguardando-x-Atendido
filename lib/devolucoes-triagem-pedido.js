'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   ESTE PEDIDO PASSOU NA TRIAGEM DO DEVOLUÇÕES? (25/12/2026)

   O dono, das vendas que o Magalu cancelou (lib/checkout/notas-cancelados-mkt): "ver tb se passaram na triagem do devoluções". Quem sabe é o serviço de
   Devoluções; esta peça pergunta a ele pelo número do pedido (POST /api/interno/triagem-do-pedido, a chave no cabeçalho — lá: lib/triagem-do-pedido.js).
   As variáveis são as mesmas da lib/galpao-triagem-devolucao: DEVOLUCOES_URL e DEVOLUCOES_KEY.

   criar({ empresa (como o Devoluções a chama: good, ambtotal, girassol), url, chave, buscar?, prazoMs? }) → async consultar([{ codigo, numeros, pedidos_bling }])
     → { ok: true, por: { '<codigo>': 'aprovado' | 'problema' | 'divergente' | 'triado' | 'sem_chegada' | 'nao' } }
          triado: passou, mas o card não diz o caminho, ou são cards de caminhos diferentes (boas e com defeito);
          sem_chegada: tem o card da estornada sem retorno, e ninguém bipou a peça; nao: não há card nenhum
     → { ok: false, erro }     não deu pra saber de TODOS: nunca "não passou" no lugar do erro. A chave não vai em erro nem em log
   ───────────────────────────────────────────────────────────────────────────── */
const PRAZO_MS = 20000, POR_VEZ = 40;
const CAMINHOS = ['aprovado', 'problema', 'divergente'];

function resumo(cards) {
  if (!cards.length) return 'nao'; const vieram = cards.filter((c) => !c.sem_chegada); if (!vieram.length) return 'sem_chegada';
  const c = new Set(vieram.map((x) => x.caminho)); return c.size === 1 && CAMINHOS.includes(vieram[0].caminho) ? vieram[0].caminho : 'triado';
}
function criar(o) {
  let base = null; try { const u = new URL(String((o && o.url) || '').trim()); if (/^https?:$/.test(u.protocol)) base = u.origin; } catch (e) { base = null; }
  const chave = String((o && o.chave) || '').trim(), buscar = (o && o.buscar) || fetch;
  async function lote(corpo) {
    const ac = new AbortController(); let tm = null;
    const prazo = new Promise((_, nao) => { tm = setTimeout(() => { ac.abort(); nao(new Error('prazo')); }, (o && o.prazoMs) || PRAZO_MS); });
    try {
      const r = await Promise.race([buscar(base + '/api/interno/triagem-do-pedido', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-key': chave }, body: JSON.stringify(corpo), signal: ac.signal }), prazo]);
      if (r.status !== 200) return { erro: r.status === 403 ? 'a chave DEVOLUCOES_KEY foi recusada' : 'HTTP ' + r.status };
      const j = await Promise.race([r.json(), prazo]), bom = j && j.ok === true && Array.isArray(j.cards) && j.cards.every((c) => c && typeof c === 'object' && typeof c.sem_chegada === 'boolean' && (c.caminho === null || CAMINHOS.includes(c.caminho)));
      return bom ? { cards: j.cards } : { erro: 'resposta fora do combinado' };
    } catch (e) { return { erro: e && e.message === 'prazo' ? 'passou do prazo' : 'sem resposta' }; } finally { clearTimeout(tm); }
  }
  return async function consultar(pedidos) {
    if (!base || !chave) return { ok: false, erro: 'falta ligar ao Devoluções (DEVOLUCOES_URL e DEVOLUCOES_KEY)' };
    const por = {};
    for (let i = 0; i < pedidos.length; i += POR_VEZ) {
      const l = pedidos.slice(i, i + POR_VEZ), r = await lote({ empresa: o.empresa, pedidos: [...new Set(l.flatMap((p) => p.numeros))], pedidos_bling: [...new Set(l.flatMap((p) => p.pedidos_bling))] });
      if (r.erro) return { ok: false, erro: 'não consegui perguntar ao Devoluções sobre a triagem (' + r.erro + ')' };
      for (const p of l) por[p.codigo] = resumo(r.cards.filter((c) => p.numeros.includes(c.pedido) || p.pedidos_bling.includes(c.pedido_bling)));
    }
    return { ok: true, por };
  };
}
module.exports = { criar };
