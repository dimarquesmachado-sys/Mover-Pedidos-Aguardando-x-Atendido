'use strict';
/* ═══ QUANTAS LINHAS O BANCO DE CADA EMPRESA DEVOLVE POR RESPOSTA (01/01/2027, auditoria do GPT: pergunta de campo nº 4) ═══

   O histórico de vendas é lido em pedaços de 1.000 linhas, e "veio menos de 1.000" quer dizer "acabou". Isso só vale se o banco aceita devolver 1.000 de uma vez: o teto é uma configuração de cada
   projeto no Supabase, que não se vê daqui. Se algum devolvesse menos, o Mês e o Ano sairiam com venda a menos sem aviso nenhum. Aqui ele é medido, só lendo (o número da linha e mais nada), minutos
   depois de cada deploy; a resposta fica na saúde do conector (./rotinas-do-deploy). Menos de 1.000 sai como erro.

     criar({ empresa, supaReq, contar }) → { rodar() → o texto }     registrar(peca) + depoisDoDeploy() */
const PEDE = 5000, PRECISA = 1000;
const N = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const _pecas = new Map();
function criar(o) {
  for (const n of ['empresa', 'supaReq', 'contar']) if (!o || !o[n]) throw new Error('supabase-teto: falta ' + n);
  async function rodar() {
    const r = await o.supaReq(o.empresa, 'GET', 'vendas_historico?empresa=eq.' + encodeURIComponent(o.empresa) + '&select=id&limit=' + PEDE, null);
    let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
    if (!Array.isArray(l)) throw new Error('não li o histórico (' + ((r && r.status) || 'sem resposta') + ')');
    if (l.length >= PEDE) return 'devolve ' + N(PEDE) + ' linhas ou mais por resposta';
    const total = await o.contar(o.empresa);
    if (!Number.isFinite(total) || total < 0) throw new Error('não contei as linhas da tabela');
    if (total <= l.length) return 'a empresa tem ' + N(total) + ' linhas e veio numa resposta: o teto não aparece';
    if (l.length < PRECISA) throw new Error('devolve só ' + N(l.length) + ' linhas por resposta, e as leituras do histórico contam com ' + N(PRECISA) + ': aumente o "Max rows" na configuração da API do Supabase');
    return 'devolve no máximo ' + N(l.length) + ' linhas por resposta (a empresa tem ' + N(total) + ')';
  }
  return { empresa: o.empresa, rodar, jaRodou: () => false };
}
function registrar(peca) { _pecas.set(peca.empresa, peca); return peca; }
const depoisDoDeploy = () => require('./rotinas-do-deploy').cada({ rotina: 'linhas por resposta do banco', servico: 'teto-do-banco', rotulo: 'teto do banco', pecas: _pecas.values() });
module.exports = { criar, registrar, depoisDoDeploy, PEDE, PRECISA, _limpar: () => _pecas.clear() };
