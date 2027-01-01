'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/imposto-medio.js — O IMPOSTO DE UMA VENDA QUE AINDA NÃO ACONTECEU (01/01/2027)

   O dono: "o dashboard da girassol não é um a alíquota única agora, é lucro presumido. veja o DRE". Na venda feita sabe-se o estado do cliente, e o
   imposto é o dele (./imposto-da-venda). Na calculadora de preço, na margem de cada anúncio, nas promoções e no atacado o cliente ainda não existe:
   ali o imposto é a MÉDIA dos estados pra onde a loja vende, cada um com o peso que teve no que ela faturou nos últimos 90 dias.

   NO FLEX quem entrega é o motoboy da loja, na região dela: o estado é SP, e a conta do Flex usa o de SP (`no_flex`). Por isso as vendas Flex do
   Mercado Livre (o livro de ./flex-repasse-livro) não entram na média: com elas, a Coleta e o Full sairiam com menos imposto do que têm.

   A empresa do Simples segue como sempre: a alíquota do mês e, sem ela, a do último mês lançado (o dono, 25/12: "dá pra usar o do último mês salvo").

     deAgora(CACHE_DIR, agora) → a alíquota das calculadoras
         do Simples: { valor, fonte: 'painel' | 'apurada' | 'padrao', mes } (valor e mes null = nenhuma lançada)
         do Presumido: { valor, fonte: 'presumido', mes, no_flex, menor: { uf, pct }, maior: { uf, pct }, base: { de, ate, pedidos } | null } — sem `base`
           (ninguém mediu ainda) vale o de SP; { valor: null, fonte: 'presumido', mes, motivo } se a configuração do DRE não dá a conta
     emPalavras(alíquota) → a frase do Presumido pras telas (null no Simples): quanto é a média, de quanto a quanto, e quanto no Flex; ou por que não há conta
     criar({ empresa, CACHE_DIR, supaReq, agora? }) → { rodar(), precisa(), jaRodou() } — mede quanto foi pra cada estado e guarda em _vendas-por-estado.json
     registrar(peca) + depoisDoDeploy() → a 1ª medida sai minutos depois do deploy; depois, toda madrugada
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('../escrita-atomica');
const IMPOSTO = require('./imposto-da-venda'), { lerAliquota, mesSP } = require('../agente-preco-margem');

const DIAS = 90, MINIMO_PEDIDOS = 30, SP = IMPOSTO.SEM_ESTADO;   /* com menos pedidos que isso, a média é sorte */
const arquivo = (dir) => path.join(dir, '_vendas-por-estado.json');
const hojeSP = (agora) => new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const menos = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x), r3 = (v) => Math.round(v * 1000) / 1000;

/* a medida guardada → { de, ate, pedidos, estados: { UF: centavos } } | null (nunca mediu, ilegível, ou de poucos pedidos) */
function medida(dir) {
  let j = null; try { j = JSON.parse(fs.readFileSync(arquivo(dir), 'utf8')); } catch (e) { return null; }
  const ok = ehObj(j) && ehObj(j.estados) && j.pedidos >= MINIMO_PEDIDOS && Object.values(j.estados).every((v) => v > 0) && Object.keys(j.estados).length > 0;
  return ok ? j : null;
}

function deAgora(dir, agora) {
  const mes = mesSP(agora), dia = hojeSP(agora), I = IMPOSTO.criar(dir), sp = I.da(dia, SP);
  if (!sp) {
    for (let n = 0; n <= 12; n++) { const m = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7) - 1 - n, 15)).toISOString().slice(0, 7), a = lerAliquota(dir, m); if (a.valor != null) return { valor: a.valor, fonte: a.fonte, mes: m }; }
    return { valor: null, fonte: 'padrao', mes: null };
  }
  const ruim = (motivo) => ({ valor: null, fonte: 'presumido', mes, motivo });
  if (sp.pct === null) return ruim(sp.motivo);
  const m = medida(dir), de = { [SP]: 1 }, pesos = Object.entries(m ? m.estados : de).map(([uf, peso]) => ({ uf, peso, i: I.da(dia, uf) }));
  const falta = pesos.find((x) => x.i.pct === null); if (falta) return ruim(falta.i.motivo);
  const total = pesos.reduce((s, x) => s + x.peso, 0), ordem = pesos.map((x) => ({ uf: x.uf, pct: r3(x.i.pct) })).sort((a, b) => a.pct - b.pct || (a.uf < b.uf ? -1 : 1));
  return { valor: r3(pesos.reduce((s, x) => s + x.peso * x.i.pct, 0) / total), fonte: 'presumido', mes, no_flex: r3(sp.pct), menor: ordem[0], maior: ordem[ordem.length - 1], base: m ? { de: m.de, ate: m.ate, pedidos: m.pedidos } : null };
}

const pct = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',') + '%';
function emPalavras(a) {
  if (!a || a.fonte !== 'presumido') return null;
  if (a.valor == null) return 'Sem a conta do imposto do Lucro Presumido: ' + a.motivo;
  if (!a.base) return 'Lucro Presumido: ainda sem a média dos estados (sai de madrugada), a conta usa o imposto de SP, ' + pct(a.valor);
  return 'Lucro Presumido: o imposto é a média dos estados pra onde a loja vendeu em ' + DIAS + ' dias, ' + pct(a.valor) + (a.menor.pct < a.maior.pct ? ' (de ' + pct(a.menor.pct) + ' em ' + a.menor.uf + ' a ' + pct(a.maior.pct) + ' em ' + a.maior.uf + ')' : '') + '; no Flex, o de SP, ' + pct(a.no_flex);
}

const _pecas = new Map(), _rodando = new Set();
function criar(o) {
  for (const n of ['empresa', 'CACHE_DIR', 'supaReq']) if (!o || !o[n]) throw new Error('imposto-medio: falta ' + n);
  const agora = o.agora || (() => Date.now());
  /* só a empresa que está no Presumido, ou entra nele no mês que vem: nas outras ninguém usa a média */
  const precisa = () => { const I = IMPOSTO.criar(o.CACHE_DIR), d = hojeSP(agora()); return !!(I.da(d) || I.da(menos(d, -31))); };

  async function rodar() {
    if (!precisa()) return 'PULADO: a empresa não está no Lucro Presumido';
    if (_rodando.has(o.empresa)) return 'PULADO: já está rodando nesta empresa';
    _rodando.add(o.empresa);
    try {
      const ate = menos(hojeSP(agora()), 1), de = menos(ate, DIAS - 1), livro = require('./flex-repasse-livro').vendasDe(o.CACHE_DIR, de, ate);
      const flex = new Set([...livro].flatMap(([venda, x]) => (x.loja ? [venda, String(x.loja)] : [venda])));   /* (a venda direta do ML guarda o nº do carrinho em `loja`) */
      const estados = {}, pedidos = new Set(), doFlex = new Set(), sem = new Set();
      for (let pg = 0; ; pg++) {
        if (pg >= 200) throw new Error('mais de 200 mil linhas em ' + DIAS + ' dias');
        const r = await o.supaReq(o.empresa, 'GET', 'vendas_historico?empresa=eq.' + encodeURIComponent(o.empresa) + '&data_venda=gte.' + de + '&data_venda=lte.' + ate + '&select=numero_pedido,numero_loja,canal,uf,valor_nota&order=id.asc&limit=1000&offset=' + pg * 1000, null);
        let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
        if (!Array.isArray(l)) throw new Error('não li o histórico (' + ((r && r.status) || 'sem resposta') + ')');
        for (const x of l) {
          const k = String(x.numero_pedido || x.numero_loja || ''), v = Math.round(Number(x.valor_nota) * 100), uf = IMPOSTO.ufDe(x.uf); if (!(v > 0)) continue;
          if (x.canal === 'ml' && flex.has(String(x.numero_loja || '').trim())) { doFlex.add(k); continue; }
          if (!uf) { sem.add(k); continue; }
          estados[uf] = (estados[uf] || 0) + v; pedidos.add(k);
        }
        if (l.length < 1000) break;
      }
      const extra = (doFlex.size ? ' · ' + doFlex.size + ' do Flex fora da média' : '') + (sem.size ? ' · ' + sem.size + ' sem o estado' : '');
      if (pedidos.size < MINIMO_PEDIDOS) return 'PARCIAL: só ' + pedidos.size + ' pedido(s) com o estado em ' + DIAS + ' dias: fica a medida anterior, se há' + extra;
      gravarAtomico(arquivo(o.CACHE_DIR), JSON.stringify({ em: new Date(agora()).toISOString(), de, ate, pedidos: pedidos.size, estados }));
      const a = deAgora(o.CACHE_DIR, agora());
      return pedidos.size + ' pedido(s) de ' + Object.keys(estados).length + ' estado(s)' + (a.fonte === 'presumido' && a.valor != null ? ' · a média do imposto é ' + String(a.valor).replace('.', ',') + '%' : '') + extra;
    } finally { _rodando.delete(o.empresa); }
  }
  return { empresa: o.empresa, rodar, precisa, jaRodou: () => !precisa() || medida(o.CACHE_DIR) !== null };
}

function registrar(peca) { _pecas.set(peca.empresa, peca); return peca; }
const depoisDoDeploy = () => require('./rotinas-do-deploy').cada({ rotina: 'vendas por estado (imposto médio)', servico: 'imposto-medio', rotulo: 'imposto médio', pecas: _pecas.values() });
module.exports = { deAgora, emPalavras, criar, registrar, depoisDoDeploy, arquivo, DIAS, MINIMO_PEDIDOS, _limpar: () => _pecas.clear() };
