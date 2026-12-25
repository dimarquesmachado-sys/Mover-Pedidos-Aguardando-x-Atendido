'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   A FATURA DO MERCADO LIVRE, LINHA POR LINHA (23/12/2026) — consulta de leitura do chat de análise e do conector. As três empresas.

   O dono: "especialmente coleta FULL no endereço da empresa, a gente acho q lançava manualmente, mas pode ser q o Dashboard já registrasse
   isso. também o custo diário de pacotes no FULL, ver se tão sendo lançados ou não. enfim, um a um … chegar no centavo e fechar a conta".

   A coleta (lib/checkout/ml-billing) guarda cada cobrança com a descrição que o ML mandou. Aqui elas são somadas por DESCRIÇÃO, e cada uma
   diz ONDE o dashboard a conta:
     despesa_do_periodo   nas "Despesas do Mercado Livre" (as categorias de DESPESAS: as mesmas que a tela soma — o teste confere)
     ligado_a_uma_venda   tarifa/frete com o número da VENDA: é por ele que a margem do pedido a acha (não se confere aqui se o pedido está
                          no histórico). O número do ENVIO não serve: a coleta o põe no mesmo campo quando não há venda (Codex #1572)
     credito              o que o ML devolveu: aparece à parte; só o bônus de envio do Flex entra, no pedido
     NAO_CONTADO          nenhuma conta a pega: descrição que ninguém reconheceu, ou tarifa/frete sem venda ligada. É o que se procura aqui.

   O arquivo é GRANDE (dezenas de MB por leitura — já derrubou o serviço, 04/09): lido uma vez por versão, e só o resumo por descrição e dia
   fica na memória. Número comprido dentro da descrição (envio, venda) vira "#": junta as iguais e não leva identificador.
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');

const { _mlbDiaDaConta } = require('./ml-tarifa-categoria');

const DESPESAS = Object.freeze(['ads', 'full', 'devolucao', 'assinatura', 'imposto', 'decola']);
const DO_PEDIDO = Object.freeze(['comissao', 'frete', 'mp', 'parcelamento', 'antecipacao']);
const MAX_LINHAS = 80, MAX_DIAS_ABERTOS = 100;
/* venda e pacote do ML: 16 algarismos começando em 2000; o envio tem 11 */
const ehVenda = (x) => /^2000\d{12}$/.test(String(x == null ? '' : x));
const r2 = (v) => Math.round(Number(v) * 100) / 100;
const semAcento = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function onde(categoria, temVenda) {
  if (DESPESAS.includes(categoria)) return 'despesa_do_periodo';
  if (categoria === 'credito') return 'credito';
  return DO_PEDIDO.includes(categoria) && temVenda ? 'ligado_a_uma_venda' : 'NAO_CONTADO';
}

const _guardado = new Map();   /* caminho → { mtimeMs, tam, v } */
function resumoDoArquivo(o) {
  const arq = path.join(o.CACHE_DIR, '_ml_billing.json');
  let st; try { st = fs.statSync(arq); } catch (e) { if (e && e.code === 'ENOENT') return { falta: true }; throw e; }
  const c = _guardado.get(arq);
  if (c && c.mtimeMs === st.mtimeMs && c.tam === st.size) return c.v;
  const b = o.readJson(arq, null);
  if (!b || !b.tarifas || typeof b.tarifas !== 'object' || Array.isArray(b.tarifas)) return { ilegivel: true };
  const grupos = new Map(); let de = null, ate = null, semDia = 0;
  for (const t of Object.values(b.tarifas)) {
    if (!t || typeof t !== 'object') continue;
    const dd = _mlbDiaDaConta(t, b.tarifas) || '', dia = /^\d{4}-\d{2}-\d{2}$/.test(dd) ? dd : null, v = Number(t.v);
    if (!dia || !Number.isFinite(v)) { semDia++; continue; }
    if (!de || dia < de) de = dia; if (!ate || dia > ate) ate = dia;
    const texto = String(t.t || '(sem descrição)').replace(/\d{5,}/g, '#').trim(), cat = String(t.c || 'outros'), venda = ehVenda(t.o) || ehVenda(t.p), cartao = t.cartao === true;
    const k = JSON.stringify([texto, cat, venda, cartao]);
    let g = grupos.get(k); if (!g) grupos.set(k, g = { texto, cat, venda, cartao, dias: new Map() });
    const x = g.dias.get(dia); if (x) { x.v += v; x.n++; } else g.dias.set(dia, { v, n: 1 });
  }
  const v = { grupos: [...grupos.values()], cobre: de ? { de, ate } : null, semDia, atualizado: b.atualizado || null };
  _guardado.set(arq, { mtimeMs: st.mtimeMs, tam: st.size, v });
  return v;
}

function consultar(o, inp) {
  const per = o.validarPeriodo(inp && inp.de, inp && inp.ate, o.hoje);
  const filtro = semAcento(inp && inp.texto).trim(), categoria = inp && typeof inp.categoria === 'string' ? inp.categoria : '';
  const a =resumoDoArquivo(o);
  if (a.falta || (!a.ilegivel && !a.cobre)) return { disponivel: false, motivo: 'esta loja não tem a fatura do Mercado Livre gravada' };
  if (a.ilegivel) return { disponivel: false, motivo: 'a fatura gravada não deu pra ler — não é "nenhuma cobrança"' };
  const linhas = [], porOnde = {}, porCategoria = {}, porDia = new Map();
  for (const g of a.grupos) {
    if (filtro && !semAcento(g.texto).includes(filtro)) continue;
    if (categoria && g.cat !== categoria) continue; /* o painel dos agentes pede só 'ads': pela categoria, o estorno de publicidade (descrição em espanhol) também vem — Codex #1806 */
    let v = 0, n = 0; const dias = new Set();
    for (const [d, x] of g.dias) if (d >= per.de && d <= per.ate) { v += x.v; n += x.n; dias.add(d); const p = porDia.get(d) || { v: 0, n: 0 }; p.v += x.v; p.n += x.n; porDia.set(d, p); }
    if (!n) continue;
    const q = onde(g.cat, g.venda);
    porOnde[q] = (porOnde[q] || 0) + v; porCategoria[g.cat] = (porCategoria[g.cat] || 0) + v;
    linhas.push({ descricao: g.texto, categoria: g.cat, onde_e_contado: q, valor: r2(v), cobrancas: n, dias_com_cobranca: dias.size, tem_venda_ligada: g.venda, vai_pro_cartao: g.cartao });
  }
  /* o que não é contado primeiro: é o que se procura; depois, do maior pro menor */
  linhas.sort((x, y) => (y.onde_e_contado === 'NAO_CONTADO') - (x.onde_e_contado === 'NAO_CONTADO') || Math.abs(y.valor) - Math.abs(x.valor));
  const arred = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, r2(v)]));
  const avisos = [];
  if (per.ate > a.cobre.ate) avisos.push('A fatura gravada vai só até ' + a.cobre.ate + ': depois disso ainda não foi lançado/coletado (não é zero).');
  if (per.de < a.cobre.de) avisos.push('A fatura gravada começa em ' + a.cobre.de + '.');
  if (a.semDia) avisos.push(a.semDia + ' cobrança(s) do arquivo estão sem dia ou sem valor e ficaram fora de qualquer período.');
  if (linhas.length > MAX_LINHAS) avisos.push('Só as ' + MAX_LINHAS + ' primeiras das ' + linhas.length + ' descrições; os totais são de todas. Use `texto` pra filtrar.');
  const r = { disponivel: true, periodo: per, fatura_atualizada_em: a.atualizado, fatura_cobre: a.cobre, filtro: filtro || null, total_por_onde_e_contado: arred(porOnde), total_por_categoria: arred(porCategoria), linhas: linhas.slice(0, MAX_LINHAS),
    leia: 'Cada linha é uma descrição da fatura do ML somada no período. `onde_e_contado`: despesa_do_periodo = nas Despesas do Mercado Livre do dashboard; ligado_a_uma_venda = tarifa/frete com o número da venda: é dela que a margem do pedido lê — esta consulta NÃO confere se aquele pedido está no histórico; cobrança que só tem número de envio não conta como ligada; credito = devolvido pelo ML, mostrado à parte (só o bônus de envio do Flex entra, no pedido); o estorno de Ads, Full e tarifa de devolução já abate a despesa dele (valor negativo em despesa_do_periodo), no dia da cobrança que ele devolve quando o ML diz qual é; NAO_CONTADO = nenhuma conta do dashboard a pega. O dia é o da venda, quando há venda; senão, o da cobrança. Valor negativo = crédito. Não é o extrato do Mercado Pago: esse o sistema não lê.', avisos };
  if (filtro) { const ds = [...porDia.keys()].sort(); r.por_dia = ds.slice(0, MAX_DIAS_ABERTOS).map((d) => ({ dia: d, valor: r2(porDia.get(d).v), cobrancas: porDia.get(d).n })); if (ds.length > MAX_DIAS_ABERTOS) avisos.push('O dia a dia mostra só os ' + MAX_DIAS_ABERTOS + ' primeiros dias.'); }
  return r;
}

const FERRAMENTA = { name: 'fatura_mercado_livre',
  description: 'As cobranças da fatura do Mercado Livre num período, somadas por DESCRIÇÃO (armazenagem e coleta do Full, publicidade, Minha página, tarifas de venda, envios, impostos…), com o valor, a quantidade e ONDE o dashboard conta cada uma — inclusive o que NÃO é contado em lugar nenhum. Use pra saber se um custo do ML já está no sistema, conferir a fatura no centavo, ou ver uma cobrança dia a dia (com `texto`).',
  input_schema: { type: 'object', properties: { de: { type: 'string', description: 'primeiro dia, AAAA-MM-DD' }, ate: { type: 'string', description: 'último dia (incluído), AAAA-MM-DD' },
    texto: { type: 'string', description: 'só as descrições que contêm este trecho (ex.: full, coleta, armazenamento); com ele vem também o dia a dia' } }, required: ['de', 'ate'] } };

module.exports = { consultar, FERRAMENTA, DESPESAS, onde };
