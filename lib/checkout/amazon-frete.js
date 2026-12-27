'use strict';
/* lib/checkout/amazon-frete.js — O FRETE QUE A AMAZON COBRA, NO HISTÓRICO (27/12/2026). As três empresas.

   O dono, quando pedi um relatório da Amazon: "Ué eu t passei toda tabela da amazon, custos fretes etc". Passou mesmo (25/12, lib/amazon-cobrancas) e só a
   calculadora usava. No histórico, ~1.200 vendas da GOOD no ano estavam fora do lucro por não ter frete.

   O FRETE DO BLING NÃO SERVE. Quase toda venda da Amazon chega com frete zero; as que vêm com valor trazem o que o COMPRADOR pagou (25 de 25 conferidas: valor da
   nota menos produtos), e ele era descontado como se fosse custo da loja. Aqui ele deixa de ser custo.

   A CONTA, por unidade, pela tabela oficial: DBA (a gente embala, a Amazon entrega) ou FBA (sai do armazém dela). É FBA o item com SKU `…-FBA` ou o pedido com
   o final `_X…` no número (os dois andam juntos nas 242 vendas de FBA vistas). Abaixo de R$ 79 é valor fixo; daí pra cima é pelo peso e pela medida do
   cadastro do Bling, os mesmos que o frete do Magalu já guarda. A fonte é "estimado": é a tabela, não a cobrança. Quando a API da Amazon entrar, ela manda.
   Sem a medida, acima do peso que a Amazon leva, ou antes da tabela: não se sabe, e a venda segue fora da conta.
   O Amazon Vantagens (até 2,5%) não entra: não se sabe se foi cobrado.

     previsto({ dia, numero, itens: [{ sku, qtd, valor (da linha) }], medidaDe(sku) }) → { ok, valor, partes (de cada item), medidos (os SKUs que usaram a medida) } | { ok: false, motivo, sem_medida: [sku] }
     doDisco({ CACHE_DIR, readJson }) → (venda) → o mesmo, com as medidas guardadas (o motor, que não espera o Bling)
     criar({ empresa, CACHE_DIR, supaReq, readJson, medidaSku?, pausa?, agora?, guardarAntes? }) → { acertar({ de, ate, gravar }), rodar(), jaRodou() } — corrige a linha
       gravada, toda madrugada; o que muda é guardado ANTES em `_amazon-frete-antes.jsonl`
     registrar(peca) + depoisDoDeploy(): a 1ª rodada desta regra sai sozinha depois do deploy */
const fs = require('fs'), path = require('path');
const A = require('../amazon-cobrancas');
const { gravarAtomico } = require('../escrita-atomica');
const REGRA = 1;   /* mudou a regra: aumente, e o ano é refeito depois do deploy */
const VOLTA_DIAS = 400, MAX_BLING = 150, MEDIDA_VALE_DIAS = 14 /* o prazo do magalu-frete, que é quem busca de novo */, PRAZO_BLING_MS = 30 * 60000;
/* 27/12: a 1ª rodada no ar parou no 1º produto: o prazo de 4 s por produto é o da tela, e de fundo o Bling dá 1 consulta a cada 2 s (duas ou três por produto) */
const POR_PRODUTO_MS = 90000, SEM_RESPOSTA_SEGUIDAS = 5;   /* um produto que o Bling não responde não segura os outros; vários seguidos, é o Bling fora */
const cent = (v) => Math.round(v * 100) / 100, num = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v));
const DIA = /^\d{4}-\d{2}-\d{2}$/, mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const CAMPOS = 'id,numero_pedido,numero_loja,data_venda,sku,quantidade,valor_produto,valor_nota,custo,comissao,frete_vendedor,imposto,margem,comissao_fonte,frete_fonte';
const semFba = (sku) => String(sku || '').trim().replace(/-FBA$/i, '');
const ehFba = (numero, sku) => /_\w+$/.test(String(numero || '').trim()) || /-FBA$/i.test(String(sku || '').trim());

/* { dim: { largura, altura, profundidade, unidadeMedida }, peso (kg) } — o que o magalu-frete guarda do Bling → o peso que a Amazon considera, em kg | null */
function pesoDaMedida(m) {
  const d = (m && m.dim) || {}; if (d.unidadeMedida != null && Number(d.unidadeMedida) !== 1) return null;   /* 1 = centímetro, a única vista; outra não se adivinha */
  const cm3 = Number(d.largura) * Number(d.altura) * Number(d.profundidade), kg = Number(m && m.peso);
  return cm3 > 0 && kg > 0 ? A.pesoConsiderado({ pesoG: kg * 1000, cm3 }) : null;   /* só um dos dois pode cair numa faixa menor que a cobrada */
}
function previsto(o) {
  const x = o || {}, dia = String(x.dia || '').slice(0, 10), itens = Array.isArray(x.itens) ? x.itens : [], partes = [], sem_medida = [], medidos = []; let motivo = null;
  if (!itens.length) return { ok: false, motivo: 'sem_itens', sem_medida };
  for (const it of itens) {
    const qtd = Number(it.qtd), preco = Number(it.valor) / qtd; if (!(qtd > 0) || !(preco > 0)) return { ok: false, motivo: 'sem_o_preco', sem_medida: [] };
    const base = { programa: ehFba(x.numero, it.sku) ? 'fba' : 'dba', preco, dia }; let f = A.frete(base);
    if (f.motivo === 'sem_peso') { for (const s of [String(it.sku || '').trim(), semFba(it.sku)]) { const kg = pesoDaMedida(x.medidaDe && x.medidaDe(s)); if (kg != null) { f = A.frete(Object.assign({ pesoKg: kg }, base)); medidos.push(s); break; } } }   /* o cadastro do -FBA sem peso: o do produto */
    if (f.motivo === 'sem_peso') { motivo = 'sem_medida'; sem_medida.push(String(it.sku || '').trim()); continue; }
    if (!f.ok) return { ok: false, motivo: f.motivo, sem_medida: [] };
    partes.push(cent(f.valor * qtd));
  }
  return motivo ? { ok: false, motivo, sem_medida } : { ok: true, valor: cent(partes.reduce((a, b) => a + b, 0)), partes, medidos };
}
/* as medidas que o frete do Magalu já guardou do Bling (lib/checkout/magalu-frete), sem ligar pra maiúscula */
function medidasDoDisco(o) {
  const g = o.readJson(path.join(o.CACHE_DIR, '_magalu_dim_sku_v2.json'), {}) || {}, m = new Map(); for (const [k, v] of Object.entries(g)) if (v && !v.miss) m.set(k.trim().toUpperCase(), v);
  return (sku) => m.get(String(sku || '').trim().toUpperCase()) || null;   /* (`em`: quando veio do Bling) */
}
function doDisco(o) { let medidaDe = null; return (venda) => previsto(Object.assign({ medidaDe: (s) => (medidaDe = medidaDe || medidasDoDisco(o))(s) }, venda)); }

/* o frete da loja desta venda ainda não é conhecido? (sem frete, ou com o do comprador no lugar) — também na Leroy: lib/checkout/etiqueta-frete-bling */
const soma = (ls, k) => ls.reduce((s, l) => s + (num(l[k]) || 0), 0);
/* o "real" gravado até aqui é o frete do comprador, lido do Bling. Outro valor "real" (a API da Amazon, um dia) não é daqui */
/* o pedido que parou no meio (uma linha gravou, a outra não) continua daqui: vale o que ainda está "real", e o item barato pode ter ficado com R$ 0,00 do rateio */
const reais = (ls) => ls.filter((l) => l.frete_fonte === 'real');
const doComprador = (rs, meio) => { const f = cent(soma(rs, 'frete_vendedor')), c = cent(soma(rs, 'valor_nota') - soma(rs, 'valor_produto')); return (f > 0 || meio) && Math.abs(f - c) <= 0.02 * rs.length; };
const semCustoConfirmado = (ls) => { const rs = reais(ls); return !rs.length || doComprador(rs, rs.length < ls.length); };

const _rodando = new Set(), _pecas = new Map();
function criar(o) {
  for (const n of ['empresa', 'CACHE_DIR', 'supaReq', 'readJson']) if (!o || !o[n]) throw new Error('amazon-frete: falta ' + n);
  const agora = o.agora || (() => Date.now()), hojeSP = () => new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const dorme = (ms) => new Promise((r) => setTimeout(r, o.pausa == null ? ms : o.pausa)), base = 'vendas_historico?empresa=eq.' + encodeURIComponent(o.empresa) + '&canal=eq.amazon';
  async function ler(filtro) {
    const out = [];
    for (let pg = 0; ; pg++) {
      if (pg >= 100) throw new Error('mais de 100 mil linhas: peça um período menor');
      const r = await o.supaReq(o.empresa, 'GET', base + filtro + '&select=' + CAMPOS + '&order=id.asc&limit=1000&offset=' + pg * 1000, null);
      let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
      if (!Array.isArray(l)) throw new Error('não li o histórico (' + ((r && r.status) || 'sem resposta') + ')');
      out.push(...l); if (l.length < 1000) return out;
    }
  }
  const venda = (ls) => ({ dia: String(ls[0].data_venda || '').slice(0, 10), numero: ls[0].numero_loja, itens: ls.map((l) => ({ sku: l.sku, qtd: num(l.quantidade), valor: num(l.valor_produto) })) });
  function nova(l, frete) {
    const d = { frete_vendedor: frete, frete_fonte: frete == null ? 'ausente' : 'estimado' }; if (d.frete_vendedor === num(l.frete_vendedor) && d.frete_fonte === l.frete_fonte) return null;
    const custo = num(l.custo), com = num(l.comissao), imp = num(l.imposto) || 0;
    d.margem = frete != null && custo != null && com != null && (imp > 0 || l.margem != null) ? cent((num(l.valor_produto) || 0) - custo - com - frete - imp) : null;
    return { antes: l, depois: d };
  }

  async function acertar(q) {
    const { de, ate, gravar } = q || {};
    if (!DIA.test(String(de || '')) || !DIA.test(String(ate || '')) || de > ate) throw new Error('período inválido');
    if (_rodando.has(o.empresa)) return { ocupado: true };
    _rodando.add(o.empresa);
    try { return await _acertar(de, ate, gravar === true); } finally { _rodando.delete(o.empresa); }
  }
  async function _acertar(de, ate, gravar) {
    const res = { de, ate, gravou: gravar, vendas: 0, com_frete: 0, era_do_comprador: 0, sem_saber: {}, falta_medida: [], sem_resposta: 0, linhas_a_mudar: 0, voltaram_pra_conta: 0, lucro_antes: 0, lucro_depois: 0, mudadas: 0, sumiram: 0, falhas: 0 };
    const pedidos = new Map(); for (const l of await ler('&data_venda=gte.' + de + '&data_venda=lte.' + ate)) { const k = [String(l.numero_loja || '').trim(), l.numero_pedido || '', String(l.data_venda || '').slice(0, 10)].join('|'); if (!pedidos.has(k)) pedidos.set(k, []); pedidos.get(k).push(l); }
    const vendas = [...pedidos.values()].filter(semCustoConfirmado); res.vendas = vendas.length; if (!vendas.length) return res;
    /* as medidas que faltam no disco: o Bling, só na hora de gravar, com teto por rodada (a próxima continua) */
    let doBling = medidasDoDisco(o); const faltam = new Set(), velhas = new Set(), vencida = (s) => !(agora() - Date.parse((doBling(s) || {}).em) < MEDIDA_VALE_DIAS * 86400000);
    for (const ls of vendas) { const r = previsto(Object.assign({ medidaDe: doBling }, venda(ls))); for (const s of r.sem_medida || []) faltam.add(s); for (const s of r.medidos || []) if (vencida(s)) velhas.add(s); }
    if (gravar && o.medidaSku && faltam.size + velhas.size) {   /* a que falta primeiro; depois a que venceu (corrigida no Bling, o frete acompanha) */
      const orc = { bling: 0, max: MAX_BLING, ate: Date.now() + PRAZO_BLING_MS, por_consulta_ms: POR_PRODUTO_MS }; let seguidas = 0;
      for (const s of [...faltam, ...velhas]) {
        let m = await o.medidaSku(s, orc); if (typeof m !== 'string' && pesoDaMedida(m) == null && semFba(s) !== s) m = await o.medidaSku(semFba(s), orc);
        if (m === '__orcamento__') { res.parou = 'o teto de consultas ao Bling desta rodada'; break; }
        if (typeof m !== 'string') { seguidas = 0; continue; }
        res.sem_resposta++; if (++seguidas >= SEM_RESPOSTA_SEGUIDAS) { res.parou = 'o Bling não respondeu'; break; }
      }
      doBling = medidasDoDisco(o);
    }
    const mudam = [], semMedida = new Set();
    for (const ls of vendas) {
      const r = previsto(Object.assign({ medidaDe: doBling }, venda(ls))), comprador = reais(ls).length > 0; if (comprador) res.era_do_comprador++;
      /* o produto saiu do Bling e a medida dele se perdeu: o frete já calculado com ela fica (a venda não volta a ficar sem lucro) */
      if (r.motivo === 'sem_medida' && ls.every((l) => l.frete_fonte === 'estimado')) { res.com_frete++; continue; }
      if (r.ok) res.com_frete++; else { res.sem_saber[r.motivo] = (res.sem_saber[r.motivo] || 0) + 1; for (const s of r.sem_medida) semMedida.add(s); }
      ls.forEach((l, i) => { const m = nova(l, r.ok ? r.partes[i] : null); if (m) mudam.push(m); });
    }
    res.falta_medida = [...semMedida].sort(); res.linhas_a_mudar = mudam.length;
    for (const { antes: a, depois: d } of mudam) { res.lucro_antes = cent(res.lucro_antes + (num(a.margem) || 0)); res.lucro_depois = cent(res.lucro_depois + (d.margem || 0)); if (a.margem == null && d.margem != null) res.voltaram_pra_conta++; }
    if (!gravar || !mudam.length) return res;
    const em = new Date(agora()).toISOString(); (o.guardarAntes || ((t) => fs.appendFileSync(path.join(o.CACHE_DIR, '_amazon-frete-antes.jsonl'), t)))(mudam.map((m) => JSON.stringify({ em, empresa: o.empresa, antes: m.antes, depois: m.depois })).join('\n') + '\n');
    for (const m of mudam) {
      const r = await o.supaReq(o.empresa, 'PATCH', base + '&id=eq.' + encodeURIComponent(m.antes.id), m.depois);
      let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
      if (!Array.isArray(l)) res.falhas++; else if (!l.length) res.sumiram++; else res.mudadas++;   /* sumiu: o dia foi refeito no meio, e a linha nova já nasceu certa */
      await dorme(60);
    }
    return res;
  }

  const arqFeito = path.join(o.CACHE_DIR, '_amazon-frete.json'), brl = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
  /* a rodada inteira (a da madrugada e a de depois do deploy) → o texto da etapa; lança se alguma linha não foi gravada */
  async function rodar() {
    const hoje = hojeSP(), r = await acertar({ de: mais(hoje, -VOLTA_DIAS), ate: hoje, gravar: true }); if (r.ocupado) return 'já está rodando nesta empresa';
    const sem = Object.entries(r.sem_saber).map(([k, n]) => n + ' ' + ({ sem_medida: 'sem peso e medida no Bling (' + r.falta_medida.slice(0, 12).join(', ') + (r.falta_medida.length > 12 ? '…' : '') + ')', acima_do_limite: 'acima do peso que a Amazon leva', sem_regra_nesse_dia: 'de antes da tabela', sem_o_preco: 'sem preço' }[k] || k)).join(' · ');
    const txt = r.vendas + ' venda(s) da Amazon · ' + r.com_frete + ' com o frete da tabela · ' + r.mudadas + ' linha(s) acertada(s) · ' + r.voltaram_pra_conta + ' de volta à conta · lucro ' + brl(r.lucro_antes) + ' → ' + brl(r.lucro_depois) + (sem ? ' · ' + sem : '') + (r.sem_resposta ? ' · ' + r.sem_resposta + ' produto(s) sem resposta do Bling' : '') + (r.parou ? ' · parou: ' + r.parou : '');
    if (r.falhas) throw new Error(r.falhas + ' linha(s) não gravada(s) — ' + txt);
    if (!r.parou && !r.sem_resposta) gravarAtomico(arqFeito, JSON.stringify({ regra: REGRA, em: new Date(agora()).toISOString(), resumo: r }));
    return txt;
  }
  const jaRodou = () => { try { return JSON.parse(fs.readFileSync(arqFeito, 'utf8')).regra === REGRA; } catch (e) { return false; } };
  return { empresa: o.empresa, acertar, rodar, jaRodou };
}

function registrar(peca) { _pecas.set(peca.empresa, peca); return peca; }
/* uma empresa depois da outra, como rotina de fundo (a cota do Bling é primeiro da operação); a que falha não segura a próxima, e a madrugada continua */
async function depoisDoDeploy() {
  const feito = {};
  for (const p of _pecas.values()) { if (p.jaRodou()) continue; try { feito[p.empresa] = await require('./contexto-fundo').emFundo(p.empresa + '.amazon', () => p.rodar()); } catch (e) { feito[p.empresa] = 'erro: ' + ((e && e.message) || e); } console.log('[frete da Amazon] ' + p.empresa + ': ' + feito[p.empresa]); }
  return feito;
}
module.exports = { previsto, doDisco, semCustoConfirmado, criar, registrar, depoisDoDeploy, REGRA, _limpar: () => _pecas.clear() };
