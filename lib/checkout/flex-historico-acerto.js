'use strict';
/* lib/checkout/flex-historico-acerto.js — O FLEX DO MERCADO LIVRE QUE JÁ ESTÁ GRAVADO (27/12/2026). As três empresas.

   O dono, com o Ano da AMBTotal na tela ("895 pedidos com comissão/frete NÃO CONFIRMADO … ml 854"): "Isso ta estranho 800 e poucas vendas nao
   confirmadas. Ta doido, mta coisa" … "Tem q achar solução e as respostas, e configurar o motor corretamente pra pegar esses cálculos".
   Eram as vendas Flex, com o motoboy inteiro no frete: o que o ML repassa pelo envio (R$ 8 a R$ 11 quando o comprador pagou o frete) não entrava, e o
   lucro saía menor do que é. A conferência que existia pedia ao Bling pra refazer o dia inteiro, 3 dias por noite, e não dava conta.

   AQUI A LINHA É CORRIGIDA NO LUGAR, sem o Bling: pra cada venda Flex, frete = motoboy − repasse (lib/checkout/flex-repasse-mp: o extrato do Mercado
   Pago manda; sem ele, o frete que o comprador pagou), a margem é refeita e a fonte vira "real" quando o repasse se sabe. Nada mais da linha muda.

   QUAIS SÃO FLEX: a linha do ML com o frete "estimado" (no ML só o motoboy do Flex sai assim); a sem frete em que o comprador pagou o frete (nas 2.643
   vendas do ML que não são Flex isso não acontece); e as que o livro já conhece e ainda podem mudar (o estorno que chega depois) ou que não se sabe se foram gravadas (`a_gravar`).
   A sem frete e sem frete do comprador NÃO é adivinhada: segue fora da conta.

   31/12/2026 — A QUE NEM O EXTRATO NEM O COMPRADOR DIZEM é perguntada ao ML (lib/checkout/flex-repasse-envio), e a linha já sai com o repasse, sem esperar os ~9 dias do extrato.

   NÃO ANDA PRA TRÁS: o que o extrato já disse não volta a "não sei" (nem ao frete do comprador, nem ao que o ML disse na hora) porque o extrato não abriu hoje.
   O motoboy é o que valia: o do livro; sem livro, o da ⚙️. O que muda é guardado ANTES em `_flex-acerto-antes.jsonl` (a pasta tem backup diário);
   sem conseguir guardar, não muda nada. Rodar de novo não faz nada: a linha certa não é regravada.

     criar({ empresa, CACHE_DIR, supaReq, readJson, garantirTokenML?, fetchML?, pausaMl?, fetch?, tokenMP?, pausa?, agora? }) → { acertar({ de, ate, gravar }) → o resumo, rodar() → o texto }
     daEmpresa(empresa) → a peça registrada dela, ou null · registrar(peca) + depoisDoDeploy(): a 1ª rodada desta regra sai sozinha minutos depois do deploy, sem esperar a madrugada */
const fs = require('fs'), path = require('path');
const F = require('./flex-repasse-mp'), LIVRO = require('./flex-repasse-livro');
const { repartir } = require('./magalu-historico-acerto');
const { pecaAcertada } = require('./vigia-vendas');
const REGRA = 2;   /* mudou a regra: aumente, e o ano é acertado de novo depois do deploy */
const VOLTA_DIAS = 400, CONFERE_DIAS = 120;   /* até onde procura as sem repasse; e até quando relê as que ainda podem mudar */
const cent = (v) => Math.round(v * 100) / 100, num = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v));
const DIA = /^\d{4}-\d{2}-\d{2}$/, mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const CAMPOS = 'id,numero_pedido,numero_loja,data_venda,sku,quantidade,valor_produto,valor_nota,custo,comissao,frete_vendedor,imposto,margem,comissao_fonte,frete_fonte';
const fraco = (x) => !!(x.do_comprador || x.do_ml);   /* o repasse que o extrato ainda não confirmou: quando ele chega, manda */
const soma = (ls, k) => cent(ls.reduce((s, l) => s + (num(l[k]) || 0), 0));

/* as linhas de UMA venda e o que se sabe do repasse → a linha nova de cada uma que muda */
function novas(ls, p) {
  const fre = repartir(p.frete, ls), fonte = p.estado === 'sem_dado' ? 'estimado' : 'real', out = [];
  ls.forEach((l, i) => {
    const d = { frete_vendedor: fre[i], frete_fonte: fonte }; if (d.frete_vendedor === num(l.frete_vendedor) && d.frete_fonte === l.frete_fonte) return;
    const custo = num(l.custo), com = num(l.comissao), imp = num(l.imposto) || 0;
    d.margem = custo != null && com != null && (imp > 0 || l.margem != null) ? cent((num(l.valor_produto) || 0) - custo - com - d.frete_vendedor - imp) : null;
    out.push({ antes: l, depois: d });
  });
  return out;
}

const _rodando = new Set(), _pecas = new Map();
function criar(o) {
  for (const n of ['empresa', 'CACHE_DIR', 'supaReq', 'readJson']) if (!o || !o[n]) throw new Error('flex-historico-acerto: falta ' + n);
  const agora = o.agora || (() => Date.now()), hojeSP = () => new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const dorme = (ms) => new Promise((r) => setTimeout(r, o.pausa == null ? ms : o.pausa)), base = 'vendas_historico?empresa=eq.' + encodeURIComponent(o.empresa) + '&canal=eq.ml';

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

  async function acertar(q) {
    const { de, ate, gravar } = q || {};
    if (!DIA.test(String(de || '')) || !DIA.test(String(ate || '')) || de > ate) throw new Error('período inválido');
    if (_rodando.has(o.empresa)) throw new Error('já tem um acerto do Flex rodando nesta empresa');
    _rodando.add(o.empresa);
    try { return await _acertar(de, ate, gravar === true); } finally { _rodando.delete(o.empresa); }
  }
  async function _acertar(de, ate, gravar) {
    const livro = LIVRO.vendasDe(o.CACHE_DIR, de, ate), relerDesde = mais(hojeSP(), -CONFERE_DIAS), abertas = [...livro].filter(([, x]) => x.a_gravar || (x.estado !== 'final' && (x.dia >= relerDesde || fraco(x)))), daLoja = abertas.map(([k, x]) => x.loja || k);
    const dentro = '&data_venda=gte.' + de + '&data_venda=lte.' + ate, achadas = await ler(dentro + '&or=(frete_fonte.is.null,frete_fonte.in.(estimado,ausente))');
    /* o frete é do PEDIDO: lê todas as linhas de cada venda, mesmo as já acertadas — dividir pelas que sobraram de uma rodada que parou no meio gravava
       o frete inteiro de novo nelas (Codex #2126) */
    const vendas = [...new Set(achadas.map((l) => String(l.numero_loja || '').trim()).concat(daLoja))].filter((k) => /^\d{6,30}$/.test(k)), linhas = [];
    for (let i = 0; i < vendas.length; i += 60) linhas.push(...await ler(dentro + '&numero_loja=in.(' + vendas.slice(i, i + 60).join(',') + ')'));
    const pedidos = new Map(); for (const l of linhas) { const nl = String(l.numero_loja || '').trim(); if (!nl || !DIA.test(String(l.data_venda || '').slice(0, 10))) continue; const k = nl + '|' + (l.numero_pedido || ''); if (!pedidos.has(k)) pedidos.set(k, []); pedidos.get(k).push(l); }

    const FRETE_ML = require('./ml-frete-que-faltava'), conhecidas = new Set(abertas.map(([k]) => k)), motoboy = F.motoboyDe(o.readJson(path.join(o.CACHE_DIR, '_config-fiscal.json'), {})), flex = [];
    const res = { de, ate, gravou: gravar, vendas: 0, sem_frete_que_eram_flex: 0, com_repasse: 0, do_comprador: 0, do_ml: 0, sem_dado: 0, linhas_a_mudar: 0, frete_antes: 0, frete_depois: 0, margem_a_mais: 0, voltaram_pra_conta: 0 };
    if (!(motoboy >= 0)) return Object.assign(res, { aviso: 'o motoboy do Mercado Livre na ⚙️ está negativo: nada foi mudado' });
    for (const [k, ls] of pedidos) {
      if (pecaAcertada(ls)) continue;   /* a peça em garantia: o frete da venda está na original (vigia-vendas) */
      /* a venda direta do ML guarda na loja o número do CARRINHO: a ficha dela no livro, o repasse e o motoboy são os da venda (Codex #2168) */
      const nl = k.split('|')[0], venda = FRETE_ML.vendaDe(ls[0]), comprador = F.doComprador(soma(ls, 'valor_nota'), soma(ls, 'valor_produto')), semFrete = ls.some((l) => l.frete_fonte !== 'estimado' && l.frete_fonte !== 'real' && !(num(l.frete_vendedor) > 0));
      if (!ls.some((l) => l.frete_fonte === 'estimado') && !conhecidas.has(venda) && !conhecidas.has(nl) && !(semFrete && comprador != null)) continue;
      flex.push({ nl, venda, ls, comprador, semFrete, dia: String(ls[0].data_venda).slice(0, 10), ja: livro.get(venda) || livro.get(nl) || null });
    }
    res.vendas = flex.length; if (!flex.length) return res;
    const dias = flex.map((x) => x.dia).sort(), leitor = F.criar({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, de: dias[0], ate: dias[dias.length - 1], fetch: o.fetch, tokenMP: o.tokenMP });
    const plano = [], freteMl = FRETE_ML.doLivro(o.CACHE_DIR, dias[0], dias[dias.length - 1]);
    const partesDe = (x) => { const parte = num((freteMl.get(x.venda) || {}).motoboy);   /* 27/12: a entrega dividida no carrinho, ou mais de uma na venda (ml-frete-que-faltava) */
      return leitor.partes(x.venda, x.dia, parte != null ? parte : x.ja && num(x.ja.motoboy) != null ? num(x.ja.motoboy) : motoboy, x.comprador); };
    if (gravar && o.garantirTokenML && o.fetchML) {   /* o que o ML não responder fica pra próxima: nada aqui segura o acerto */
      const faltam = [], sabidas = [];
      for (const x of flex) { if (x.comprador != null) continue; const p = await partesDe(x), so = { venda: x.venda, dia: x.dia }; if (p.estado === 'sem_dado' || p.do_ml) faltam.push(so); else if (p.repasse != null) sabidas.push(Object.assign(so, { extrato: p.repasse })); }   /* (Codex #2665) o zero que o extrato confirma também é prova */
      try { res.ml = await require('./flex-repasse-envio').criar({ CACHE_DIR: o.CACHE_DIR, garantirTokenML: o.garantirTokenML, fetch: o.fetchML, pausaMs: o.pausaMl, agora: o.agora }).rodada({ faltam, sabidas, minutos: 10 }); } catch (e) { res.ml = { erro: String((e && e.message) || e).slice(0, 160) }; }
    }
    for (const x of flex) {
      const p = await partesDe(x);
      /* o que o extrato já tinha dito não anda pra trás porque ele não abriu (ou perdeu um relatório) hoje */
      if (x.ja && x.ja.estado !== 'sem_dado' && !fraco(x.ja) && (p.estado === 'sem_dado' || fraco(p))) continue;
      res[p.estado === 'sem_dado' ? 'sem_dado' : p.do_comprador ? 'do_comprador' : p.do_ml ? 'do_ml' : 'com_repasse']++; if (x.semFrete) res.sem_frete_que_eram_flex++;
      const mudam = novas(x.ls, p);
      for (const { antes: a, depois: d } of mudam) { res.linhas_a_mudar++; res.frete_antes = cent(res.frete_antes + (num(a.frete_vendedor) || 0)); res.frete_depois = cent(res.frete_depois + d.frete_vendedor); if (a.margem == null) { if (d.margem != null) res.voltaram_pra_conta++; } else if (d.margem != null) res.margem_a_mais = cent(res.margem_a_mais + d.margem - num(a.margem)); }
      plano.push({ registro: Object.assign({ venda: x.venda, dia: x.dia }, x.venda !== x.nl ? { loja: x.nl } : {}, p), mudam });
    }
    if (leitor.estado.erro) res.aviso = 'o extrato do Mercado Pago não abriu: ' + leitor.estado.erro;
    if (!gravar) return res;

    const em = new Date(agora()).toISOString(), todas = plano.flatMap((x) => x.mudam); Object.assign(res, { mudadas: 0, sumiram: 0, falhas: 0 });
    if (todas.length) (o.guardarAntes || ((t) => fs.appendFileSync(path.join(o.CACHE_DIR, '_flex-acerto-antes.jsonl'), t)))(todas.map((m) => JSON.stringify({ em, empresa: o.empresa, antes: m.antes, depois: m.depois })).join('\n') + '\n');
    /* o livro sabe da venda ANTES da linha mudar: caindo no meio (ou sem conseguir anotar no fim), ela volta na próxima rodada em vez de ficar "real" sem
       ninguém pra conferir o estorno depois (Codex #2128). Sem conseguir anotar, nada muda */
    const vaiMudar = plano.filter((x) => x.mudam.length).map((x) => Object.assign({}, x.registro, { a_gravar: true })); if (vaiMudar.length) LIVRO.anotar(o.CACHE_DIR, vaiMudar);
    const certos = [];
    for (const x of plano) {
      let ok = true;
      for (const m of x.mudam) {
        const r = await o.supaReq(o.empresa, 'PATCH', base + '&id=eq.' + encodeURIComponent(m.antes.id), m.depois);
        let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
        if (!Array.isArray(l)) { res.falhas++; ok = false; } else if (!l.length) { res.sumiram++; ok = false; } else res.mudadas++;   /* sumiu: o dia foi refeito no meio, e a linha nova já nasceu certa */
        await dorme(60);
      }
      if (ok) certos.push(x.registro);   /* só a venda que ficou inteira certa perde a marca `a_gravar` */
    }
    if (certos.length) LIVRO.anotar(o.CACHE_DIR, certos);
    return res;
  }

  const arqFeito = path.join(o.CACHE_DIR, '_flex-acerto.json');
  /* o que o ML disse na hora: quantas valem por ele, a comparação com o extrato e por que alguma ficou sem */
  const MOTIVO = { nao_e_flex: 'não são Flex no ML', carrinho: 'de carrinho com o envio dividido', varios_envios: 'com mais de um envio', sem_valor: 'sem o valor no ML', cancelada: 'canceladas no ML', nao_achou: 'que o ML não achou', sem_envio: 'sem envio', transportadora: 'por transportadora', negou: 'que o ML não mostra' };
  function doMl(r) {
    const m = r.ml, c = m.confere || {}; if (m.erro) return ' · não perguntei ao ML: ' + m.erro;
    const porque = Object.entries(m.motivos || {}).map(([k, n]) => n + ' ' + (MOTIVO[k] || k)).concat(m.sem_resposta ? m.sem_resposta + ' sem resposta' : []).join(', ');
    return (r.do_ml ? ' · ' + r.do_ml + ' com o valor que o ML diz na hora' : '') + (c.comparadas ? ' · o que o ML diz na hora bateu com o extrato em ' + c.bateram + ' de ' + c.comparadas + (c.vale ? '' : ': NÃO USEI') : '') + (porque ? ' · perguntadas sem valor: ' + porque : '') + (m.parou ? ' · parei de perguntar: ' + m.parou : '');
  }
  /* a rodada inteira (a da madrugada e a de depois do deploy) → o texto da etapa; lança se algo ficou pra trás */
  async function rodar() {
    const hoje = hojeSP(), r = await acertar({ de: mais(hoje, -VOLTA_DIAS), ate: hoje, gravar: true });
    const txt = r.vendas + ' venda(s) Flex conferida(s) · ' + (r.mudadas || 0) + ' linha(s) acertada(s)' + (r.voltaram_pra_conta ? ' (' + r.voltaram_pra_conta + ' voltaram pra conta)' : '') + ' · lucro ' + (r.margem_a_mais >= 0 ? '+' : '−') + 'R$ ' + Math.abs(r.margem_a_mais).toFixed(2).replace('.', ',') + ' · ' + r.sem_dado + ' esperando o extrato' + (r.ml ? doMl(r) : '');
    if (r.falhas || r.aviso) throw new Error((r.falhas ? r.falhas + ' linha(s) não gravada(s) — ' : '') + (r.aviso ? r.aviso + ' — ' : '') + txt);
    require('../escrita-atomica').gravarAtomico(arqFeito, JSON.stringify({ regra: REGRA, em: new Date(agora()).toISOString(), resumo: r }));
    return txt;
  }
  const jaRodou = () => { try { return JSON.parse(fs.readFileSync(arqFeito, 'utf8')).regra === REGRA; } catch (e) { return false; } };
  return { empresa: o.empresa, perguntaAoMl: !!(o.garantirTokenML && o.fetchML), acertar, rodar, jaRodou };
}

function registrar(peca) { _pecas.set(peca.empresa, peca); return peca; }
const daEmpresa = (empresa) => _pecas.get(empresa) || null;   /* quem recebe o relatório do Mercado Pago chama o acerto dela na hora (lib/financas-mp-api) */
/* uma empresa depois da outra; a que falha não segura a próxima, e a madrugada tenta de novo */
async function depoisDoDeploy() {
  const feito = {};
  for (const p of _pecas.values()) { if (p.jaRodou()) continue; try { feito[p.empresa] = await p.rodar(); console.log('[flex] ' + p.empresa + ': ' + feito[p.empresa]); } catch (e) { feito[p.empresa] = 'erro: ' + ((e && e.message) || e); console.error('[flex] ' + p.empresa + ':', feito[p.empresa]); } require('./rotinas-do-deploy').anotar('repasse do Flex do Mercado Livre', p.empresa, feito[p.empresa]); }
  return feito;
}
module.exports = { criar, novas, registrar, daEmpresa, depoisDoDeploy, REGRA, _limpar: () => _pecas.clear() };
