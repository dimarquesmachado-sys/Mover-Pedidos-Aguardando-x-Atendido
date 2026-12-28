'use strict';
/* lib/checkout/vigia-vendas.js — O VIGIA DAS VENDAS DO DASHBOARD (25/12/2026), código único das três empresas e de todos os canais.

   O dono: "Tem q ter um vigia q ve essas coisas, como q entra venda duplicada? E mais, vc ta arrumando pra q no futuro isso jamais se repita?
   Entendendo onde foi o erro e fechando o buraco contra reincidência?"

   COMO A VENDA ENTRAVA DUAS VEZES. O histórico (`vendas_historico`) não tem chave única por venda e a mesma venda chega por duas portas: direto do
   marketplace (`MG-<código>` do Magalu, `ML-<nº>` do Mercado Livre — a venda que o Bling ainda não tinha) e depois pelo pedido do Bling. O refazer do
   período só apaga o que está DENTRO dele: se o Bling põe a venda num dia e a cópia direta mora em outro, de fora, ficam as duas. O mesmo com o
   pedido do Bling que mudou de data.

   A PORTA (`tirarDeFora`): logo depois da troca do período (lib/checkout/troca-periodo-historico), o que acabou de entrar pelo Bling tira a cópia da
   MESMA venda que ficou noutro dia, e a venda direta que o Bling já tem noutro dia não fica. O VIGIA (`rodar`, toda madrugada, 60 dias): lê o que está gravado, tira sozinho a cópia que é certeza e mostra no
   dashboard o que precisa de gente — dois pedidos do Bling com o mesmo número da loja, e taxa maior que a própria venda.

   NUNCA apaga a única: só sai cópia de venda que tem outra linha gravada, conferida de novo no banco na hora de apagar; o que sai é guardado antes em
   `_vigia-vendas-antes.jsonl` (pasta com backup). Pedido do Bling que vale menos da metade da cópia não a tira (nota refeita a R$ 0,10): vai pro aviso.
   A PEÇA EM GARANTIA (27/12/2026, `garantias`). A Girassol tinha uma venda de milhares de reais e, semanas depois, um pedido de R$ 0,10 com o mesmo número. O dono: "Isso deve ter
   sido uma venda normal no marketplace, e depois 1 envio de 1 peça em garantia com valor simbólico". O motor busca a tarifa pelo número da venda, e a gravava nos dois: o
   mês do envio mostrava um prejuízo que não existe. Agora o pedido simbólico (até R$ 2 no total) com uma venda de verdade, já com tarifa, no mesmo número e canal fica sem
   comissão e sem frete (elas são da venda original) e com o custo da peça, que é despesa mesmo. Na porta, e de madrugada no histórico inteiro. Sem achar a original com a
   tarifa, não mexe: vai pro aviso. O que se pagou pra enviar a peça por fora não aparece em lugar nenhum: é despesa a lançar no DRE.
   Carrinho do ML: o nº do pacote é comum a vendas irmãs — a venda direta só é cópia do pedido do Bling com o nº DELA, ou quando o pedido do Bling
   tem as mesmas quantidades e o valor de todas as vendas diretas do pacote. Não conseguiu ler = "não conferi", nunca "está tudo certo". */
const fs = require('fs'), path = require('path');
const cent = (v) => Math.round(v * 100) / 100, n = (v) => (v == null || !isFinite(Number(v)) ? 0 : Number(v));
const DIA = /^\d{4}-\d{2}-\d{2}$/, DIRETA = /^(MG|ML)-(.+)$/;
const maisDias = (dia, q) => new Date(Date.parse(dia + 'T12:00:00Z') + q * 86400000).toISOString().slice(0, 10);
const hojeSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
/* o número da venda no marketplace; número curto (loja física, "0") não identifica venda */
const lojaDe = (l) => { const s = String(l.numero_loja == null ? '' : l.numero_loja).trim().replace(/^LU-/i, ''); return s.length >= 6 ? s : ''; };
const numeroDe = (l) => String(l.numero_pedido == null ? '' : l.numero_pedido).trim();
const CAMPOS = 'id,numero_pedido,numero_loja,canal,data_venda,sku,quantidade,valor_produto,comissao,frete_vendedor,margem,comissao_fonte,frete_fonte';
/* pedido de valor simbólico: nenhum marketplace vende por isso */
const SIMBOLICO = 2, simbolico = (valor) => valor != null && isFinite(valor) && valor >= 0 && valor <= SIMBOLICO;
const JANELA_FORA = 90, DIAS = 60, POR_VEZ = 60;
const lerLista = (r) => { try { const l = r && r.ok ? JSON.parse(r.body || 'null') : null; return Array.isArray(l) ? l : null; } catch (e) { return null; } };

/* lê TUDO, página a página pela chave (uma linha apagada no meio não faz pular outra); null = não leu. Pedido cortado no meio pareceria valer menos */
async function lerTudo(supaReq, empresa, caminho) {
  const out = []; let ultimo = null;
  for (let pg = 0; pg < 200; pg++) {
    const l = lerLista(await supaReq(empresa, 'GET', caminho + (ultimo == null ? '' : '&id=gt.' + encodeURIComponent(ultimo)) + '&select=' + CAMPOS + '&order=id.asc&limit=1000', null));
    if (!l) return null;
    out.push(...l); if (l.length < 1000) return out;
    ultimo = l[l.length - 1].id;
  }
  return null;
}

/* comissão e frete zero CONFIRMADOS — ausente não é zero */
const zeroCerto = (l) => l.comissao != null && n(l.comissao) === 0 && l.comissao_fonte === 'real' && l.frete_vendedor != null && n(l.frete_vendedor) === 0;
/* as linhas de um pedido NUM dia: é a unidade que pode estar repetida */
function juntar(linhas) {
  const m = new Map();
  for (const l of linhas) {
    const numero = numeroDe(l), dia = String(l.data_venda || '').slice(0, 10), k = numero + '|' + dia;
    if (!numero) continue;
    if (!m.has(k)) m.set(k, { numero, loja: lojaDe(l), canal: String(l.canal || ''), dia, direta: (DIRETA.exec(numero) || [])[2] || null, ids: [], valor: 0, comissao: 0, frete: 0, zeroCerto: true, skus: new Map() });
    const g = m.get(k); g.ids.push(l.id); if (!zeroCerto(l)) g.zeroCerto = false; g.valor = cent(g.valor + n(l.valor_produto)); g.comissao = cent(g.comissao + n(l.comissao)); g.frete = cent(g.frete + n(l.frete_vendedor));
    const s = String(l.sku || '').trim(); if (s) g.skus.set(s, (g.skus.get(s) || 0) + n(l.quantidade));
  }
  return Array.from(m.values());
}
const iguais = (a, b) => a.skus.size === b.skus.size && a.skus.size > 0 && Array.from(a.skus).every(([s, q]) => b.skus.get(s) === q);
const emComum = (a, b) => Array.from(a.skus.keys()).some((s) => b.skus.has(s));
/* a peça em garantia já acertada: não é venda repetida, não pergunta nada a ninguém */
const acertada = (g) => !g.direta && simbolico(g.valor) && g.zeroCerto;
const vale = (fica, sai) => fica.valor >= sai.valor * 0.5;
const maiorId = (g) => (g.ids.every((i) => /^\d+$/.test(String(i))) ? Math.max(...g.ids.map(Number)) : null);

/* o que fazer com o que está gravado — sem gravar nada. tirar: [{ sai, fica, porque }]; casos: o que precisa de gente */
function planejar(linhas, estornadas) {
  const pedidos = juntar(linhas), tirar = [], casos = [], saiu = new Set();
  const sai = (g, fica, porque) => { if (!saiu.has(g)) { saiu.add(g); tirar.push({ sai: g, fica, porque }); } };
  const caso = (tipo, gs) => casos.push({ chave: tipo + ':' + gs.map((g) => g.numero + '@' + g.dia).sort().join('+'), tipo, canal: gs[0].canal, loja: gs[0].loja || gs[0].direta || '',
    pedidos: gs.map((g) => ({ numero: g.numero, dia: g.dia, valor: g.valor, comissao: g.comissao, frete: g.frete })) });
  /* 1. o MESMO pedido em dois dias (mudou de data no Bling): fica o gravado por último, se os produtos são os mesmos */
  const porNumero = new Map();
  for (const g of pedidos) { const k = g.numero + '|' + g.loja; if (!porNumero.has(k)) porNumero.set(k, []); porNumero.get(k).push(g); }
  for (const gs of porNumero.values()) {
    if (gs.length < 2) continue;
    const ord = gs.slice().sort((a, b) => maiorId(a) - maiorId(b)), ult = ord[ord.length - 1];
    if (gs.every((g) => maiorId(g) != null && iguais(g, ult) && vale(ult, g))) ord.slice(0, -1).forEach((g) => sai(g, ult, 'o pedido mudou de dia'));
    else caso('dois_dias', gs);
  }
  /* 2. a mesma venda por portas diferentes: o número da loja, por canal */
  const porLoja = new Map(), por = (canal, loja) => { const k = canal + '|' + loja; if (!porLoja.has(k)) porLoja.set(k, []); return porLoja.get(k); };
  const vivos = pedidos.filter((g) => !saiu.has(g));
  for (const g of vivos) if (g.loja && g.canal) por(g.canal, g.loja).push(g);
  for (const g of vivos) if (g.direta && g.direta !== g.loja) por(g.canal, g.direta).push(g);
  for (const [k, gs] of porLoja) {
    const loja = k.slice(k.indexOf('|') + 1), bling = gs.filter((g) => !g.direta && !saiu.has(g)), diretas = gs.filter((g) => g.direta && !saiu.has(g));
    const numeros = new Set(bling.map((g) => g.numero));
    if (numeros.size > 1) { const vendas = bling.filter((g) => !acertada(g)), par = vendas.filter((g) => vendas.some((h) => h.numero !== g.numero && emComum(g, h))); if (par.length) caso('dois_no_bling', par); }
    if (!bling.length || !diretas.length) continue;
    const fica = bling.slice().sort((a, b) => b.valor - a.valor)[0];
    const exatas = diretas.filter((g) => g.direta === loja), irmas = diretas.filter((g) => g.direta !== loja);
    for (const g of exatas) if (vale(fica, g)) sai(g, fica, 'o Bling já tem a venda'); else if (!acertada(fica)) caso('valor_diferente', [fica, g]);
    if (irmas.length) {
      const soma = cent(irmas.reduce((s, g) => s + g.valor, 0));
      /* o carrinho INTEIRO: as mesmas quantidades de cada produto, e o valor (Codex #1886: 1 de A direta + 2 de A no Bling são duas vendas) */
      const todas = { skus: new Map() }; for (const g of irmas) for (const [s, q] of g.skus) todas.skus.set(s, (todas.skus.get(s) || 0) + q);
      if (numeros.size === 1 && fica.valor >= soma * 0.95 && irmas.every((g) => g.skus.size) && iguais(todas, fica)) irmas.forEach((g) => sai(g, fica, 'o pedido do Bling já é o carrinho inteiro'));
      else { const com = irmas.filter((g) => emComum(g, fica)); if (com.length) caso('valor_diferente', [fica].concat(com)); }
    }
  }
  /* 28/12: na venda que o portal estornou ao cliente (lib/checkout/mirakl-extrato) a `comissao` leva o dinheiro devolvido: é prejuízo sabido, não é erro */
  /* 3. a comissão maior que a própria venda: reenvio de R$ 1 ou nota refeita a R$ 0,10 repetindo a taxa da venda original. Produto barato com a tarifa por
     unidade e o frete dá prejuízo, mas não é erro (AMB: R$ 12,90 com R$ 8,38 de taxa) — por isso é só a comissão, e maior que o valor inteiro */
  const jaMostra = new Set(casos.flatMap((c) => c.pedidos.map((p) => p.numero + '@' + p.dia)));
  for (const g of pedidos) if (!saiu.has(g) && g.comissao > 1 && g.comissao > g.valor && !(estornadas && estornadas.has(g.loja)) && !jaMostra.has(g.numero + '@' + g.dia)) caso('taxa_maior', [g]);
  return { tirar, casos, pedidos: pedidos.length };
}

/* as linhas de um pedido são a peça em garantia já acertada? Quem busca tarifa ou frete pelo número da venda (pescaria, acertos do Magalu e do Flex, extrato do TikTok) pergunta antes de gravar:
   sozinha no período dele, sem a venda original à vista, a peça ganharia a tarifa de volta */
const pecaAcertada = (ls) => ls.length > 0 && simbolico(ls.reduce((s, l) => s + n(l.valor_produto), 0)) && ls.every(zeroCerto);
/* A PEÇA EM GARANTIA (ver o topo). o: { empresa, supaReq, de?, ate? (o dia do pedido simbólico; sem eles, o histórico inteiro), gravar, guardarAntes?(texto), em? }
   → { achadas: [{ numero, dia, valor, venda, dia_venda, taxa_tirada }], mudadas (linhas), falhas }. Lança se o banco não deixar ler */
async function garantias(o) {
  const enc = encodeURIComponent, base = 'vendas_historico?empresa=eq.' + enc(o.empresa), out = { achadas: [], mudadas: 0, falhas: 0 };
  const dentro = (d) => (!o.de || d >= o.de) && (!o.ate || d <= o.ate);
  const cand = await lerTudo(o.supaReq, o.empresa, base + '&valor_produto=lte.' + SIMBOLICO + (o.de ? '&data_venda=gte.' + o.de : '') + (o.ate ? '&data_venda=lte.' + o.ate : ''));
  if (!cand) throw new Error('não li os pedidos de valor simbólico');
  /* a linha barata pode ser de um pedido maior, e a original pode estar em qualquer data: lê a venda inteira */
  const lojas = Array.from(new Set(juntar(cand).filter((g) => !g.direta && g.loja && g.canal).map((g) => g.loja))), mudar = [];
  for (let i = 0; i < lojas.length; i += POR_VEZ) {
    const l = await lerTudo(o.supaReq, o.empresa, base + '&numero_loja=in.(' + lojas.slice(i, i + POR_VEZ).flatMap((x) => [x, 'LU-' + x]).map((x) => enc('"' + x.replace(/["\\]/g, '') + '"')).join(',') + ')');
    if (!l) throw new Error('não li as vendas originais');
    const porId = new Map(l.map((x) => [x.id, x])), grupos = juntar(l);
    for (const g of grupos) {
      if (g.direta || !simbolico(g.valor) || !dentro(g.dia)) continue;
      const venda = grupos.filter((v) => v.numero !== g.numero && v.loja === g.loja && v.canal === g.canal && v.valor >= 10 * SIMBOLICO && v.comissao > 0).sort((a, b) => b.valor - a.valor)[0];
      if (!venda) continue;
      /* o pedido inteiro ou nada: a linha que já era zero, mas sem a confirmação, deixaria o acerto do Magalu pôr a tarifa de volta (Codex #2165) */
      const linhas = g.ids.map((x) => porId.get(x)), certo = linhas.every((x) => zeroCerto(x) && x.frete_fonte === 'real');
      if (certo) continue;
      out.achadas.push({ numero: g.numero, dia: g.dia, canal: g.canal, valor: g.valor, venda: venda.numero, dia_venda: venda.dia, taxa_tirada: cent(g.comissao + g.frete) }); mudar.push(...linhas.map((x) => x.id));
    }
  }
  if (!o.gravar) return out;
  for (let i = 0; i < mudar.length; i += 100) {
    const ids = mudar.slice(i, i + 100), l = lerLista(await o.supaReq(o.empresa, 'GET', base + '&id=in.(' + ids.map(enc).join(',') + ')&select=*&limit=1000', null));
    if (!l) { out.falhas += ids.length; continue; }
    out.falhas += ids.length - l.length;
    if (o.guardarAntes && l.length) o.guardarAntes(l.map((x) => JSON.stringify({ em: o.em, empresa: o.empresa, acao: 'garantia', antes: x })).join('\n') + '\n');
    for (const x of l) {
      const novo = { comissao: 0, frete_vendedor: 0, comissao_fonte: 'real', frete_fonte: 'real', /* sem o custo, ou sem a alíquota do mês (imposto zero e margem em branco), a margem segue sem número — a regra dos acertos do Flex e do Magalu */
        margem: x.custo == null || !(n(x.imposto) > 0 || x.margem != null) ? null : cent(n(x.valor_produto) - n(x.custo) - n(x.imposto)) };
      const r = await o.supaReq(o.empresa, 'PATCH', base + '&id=eq.' + enc(x.id), novo), volta = lerLista(r);
      if (volta && volta.length) out.mudadas++; else out.falhas++;
    }
  }
  return out;
}

/* A PORTA: depois da troca de [de, ate], a mesma venda não pode ficar aqui dentro e lá fora. Não lança: a troca já está feita,
   e o que não der pra tirar aqui o vigia pega de madrugada.
   o: { empresa, de, ate, supaReq, lerLotes } → { tiradas, pedidos: [...], erro? } */
async function tirarDeFora(o) {
  const out = { tiradas: 0, pedidos: [] };
  try {
    const novos = new Map(), diretas = new Map();
    for await (const lote of o.lerLotes(500)) for (const l of lote) {
      const numero = numeroDe(l), loja = lojaDe(l), dir = DIRETA.exec(numero); if (!numero || (!loja && !dir)) continue;
      const g = novos.get(numero) || { numero, loja, canal: l.canal, valor: 0 }; g.valor += n(l.valor_produto); novos.set(numero, g); if (dir) diretas.set(dir[2], g);
    }
    const lista = Array.from(novos), enc = encodeURIComponent, base = 'vendas_historico?empresa=eq.' + enc(o.empresa);
    const entre = (ks) => '(' + ks.map((k) => enc('"' + String(k).replace(/["\\]/g, '') + '"')).join(',') + ')';
    const fora = async (filtro) => {
      const l = await lerTudo(o.supaReq, o.empresa, base + '&data_venda=gte.' + maisDias(o.de, -JANELA_FORA) + '&data_venda=lte.' + maisDias(o.ate, JANELA_FORA) +
        '&or=(data_venda.lt.' + o.de + ',data_venda.gt.' + o.ate + ')&' + filtro);
      if (!l) throw new Error('não li o histórico fora do período');
      return juntar(l);
    };
    const apagar = async (filtro, gs, dia) => {
      const r = await o.supaReq(o.empresa, 'DELETE', base + filtro, null);
      if (!r || !r.ok) throw new Error('o banco não deixou apagar (' + ((r && r.status) || 'sem resposta') + ')');
      for (const g of gs) { out.tiradas++; out.pedidos.push(g.numero + '@' + (g.dia || dia)); }
    };
    /* 1. sai a cópia de fora do que acabou de entrar: o mesmo pedido no dia velho e, se entrou pelo Bling, a direta da mesma venda */
    for (let i = 0; i < lista.length; i += POR_VEZ) {
      const donos = new Map();
      for (const [numero, g] of lista.slice(i, i + POR_VEZ)) {
        donos.set(numero, g);
        const pre = g.canal === 'magalu' ? 'MG-' : g.canal === 'ml' ? 'ML-' : null, velha = pre && donos.get(pre + g.loja);
        if (pre && (!velha || g.valor > velha.valor)) donos.set(pre + g.loja, g);
      }
      const saem = (await fora('numero_pedido=in.' + entre(Array.from(donos.keys())))).filter((g) => { const d = donos.get(g.numero); return d && (g.direta || g.loja === d.loja) && vale(d, g); });
      if (saem.length) await apagar('&id=in.(' + saem.flatMap((g) => g.ids).map(enc).join(',') + ')', saem);
    }
    /* 2. entrou direto do marketplace, mas o Bling já tem a MESMA venda noutro dia: sai a que acabou de entrar */
    const codigos = Array.from(diretas.keys());
    for (let i = 0; i < codigos.length; i += POR_VEZ) {
      const tem = (await fora('numero_loja=in.' + entre(codigos.slice(i, i + POR_VEZ).flatMap((c) => (diretas.get(c).canal === 'magalu' ? [c, 'LU-' + c] : [c]))))).filter((g) => { const d = !g.direta && diretas.get(g.loja); return d && g.canal === d.canal && vale(g, d); });
      const saem = Array.from(new Set(tem.map((g) => diretas.get(g.loja))));
      if (saem.length) await apagar('&data_venda=gte.' + o.de + '&data_venda=lte.' + o.ate + '&numero_pedido=in.' + entre(saem.map((g) => g.numero)), saem, o.de);
    }
  } catch (e) { out.erro = String((e && e.message) || e).slice(0, 160); }
  /* 3. a peça em garantia que entrou agora veio com a tarifa da venda original */
  try { const g = await garantias({ empresa: o.empresa, supaReq: o.supaReq, de: o.de, ate: o.ate, gravar: true }); if (g.achadas.length) { out.garantias = g; console.log('[VIGIA-VENDAS] ' + o.empresa + ' ' + o.de + ' a ' + o.ate + ': ' + g.achadas.length + ' peça(s) em garantia sem a tarifa da venda original' + (g.falhas ? ' — ' + g.falhas + ' linha(s) não gravaram' : '')); } }
  catch (e) { out.erro_garantia = String((e && e.message) || e).slice(0, 160); console.log('[VIGIA-VENDAS] ' + o.empresa + ': não olhei as peças em garantia — ' + out.erro_garantia); }
  if (out.tiradas || out.erro) console.log('[VIGIA-VENDAS] ' + o.empresa + ' ' + o.de + ' a ' + o.ate + ': ' + out.tiradas + ' cópia(s) de fora do período tirada(s)' + (out.tiradas ? ' — ' + out.pedidos.slice(0, 20).join(', ') : '') + (out.erro ? ' — PAROU: ' + out.erro : ''));
  return out;
}

/** o: { empresa, supaReq, CACHE_DIR, limparCache?, agora?, guardarAntes?(texto) } — uma por empresa (a trava é dela) */
function criar(o) {
  const ARQ = path.join(o.CACHE_DIR, '_vigia-vendas.json'), agora = o.agora || Date.now, base = 'vendas_historico?empresa=eq.' + encodeURIComponent(o.empresa);
  const guardar = o.guardarAntes || ((t) => fs.appendFileSync(path.join(o.CACHE_DIR, '_vigia-vendas-antes.jsonl'), t));
  const ler = () => { try { return JSON.parse(fs.readFileSync(ARQ, 'utf8')) || {}; } catch (e) { return {}; } };
  const gravar = (x) => { fs.writeFileSync(ARQ + '.tmp', JSON.stringify(x)); fs.renameSync(ARQ + '.tmp', ARQ); };
  let rodando = false;

  async function lerPeriodo(de, ate) {
    const l = await lerTudo(o.supaReq, o.empresa, base + '&data_venda=gte.' + de + '&data_venda=lte.' + ate);
    if (!l) throw new Error('não li o histórico de vendas');
    return l;
  }

  /* tira as cópias certas: guarda antes, confere que a que FICA continua no banco, e só então apaga */
  async function tirar(lista) {
    const r = { tiradas: 0, linhas: 0, falhas: 0, itens: [] };
    /* em levas de até 500 linhas: a leitura do "antes" não pode ser cortada na página (Codex #1886) */
    const levas = []; let cabem = 0;
    for (const t of lista) { const q = t.sai.ids.length + t.fica.ids.length; if (!levas.length || cabem + q > 500) { levas.push([]); cabem = 0; } levas[levas.length - 1].push(t); cabem += q; }
    for (const parte of levas) {
      const ficam = Array.from(new Set(parte.flatMap((t) => t.fica.ids)));
      const vivas = lerLista(await o.supaReq(o.empresa, 'GET', base + '&id=in.(' + ficam.map(encodeURIComponent).join(',') + ')&select=id&limit=1000', null));
      const estao = new Set((vivas || []).map((l) => String(l.id))), comFica = vivas ? parte.filter((t) => t.fica.ids.every((x) => estao.has(String(x)))) : [];
      const lidas = comFica.length ? lerLista(await o.supaReq(o.empresa, 'GET', base + '&id=in.(' + comFica.flatMap((t) => t.sai.ids).map(encodeURIComponent).join(',') + ')&select=*&limit=1000', null)) : null;
      /* só sai o pedido com TODAS as linhas no "antes" */
      const copia = new Map((lidas || []).map((l) => [String(l.id), l])), certas = comFica.filter((t) => t.sai.ids.every((x) => copia.has(String(x))));
      r.falhas += parte.length - certas.length;
      if (!certas.length) continue;
      const em = new Date(agora()).toISOString(), ids = certas.flatMap((t) => t.sai.ids), antes = ids.map((x) => copia.get(String(x)));
      guardar(antes.map((l) => JSON.stringify({ em, empresa: o.empresa, acao: 'apagar', antes: l })).join('\n') + '\n');
      const d = await o.supaReq(o.empresa, 'DELETE', base + '&id=in.(' + ids.map(encodeURIComponent).join(',') + ')', null);
      if (!d || !d.ok) { r.falhas += certas.length; continue; }
      for (const t of certas) { r.tiradas++; r.linhas += t.sai.ids.length; r.itens.push({ numero: t.sai.numero, dia: t.sai.dia, canal: t.sai.canal, valor: t.sai.valor, ficou: t.fica.numero, dia_ficou: t.fica.dia, porque: t.porque }); }
    }
    return r;
  }

  /* p: { de?, ate?, consertar? } — sem período: os últimos 60 dias, e o resultado vira o aviso do dashboard. Com período: só responde. */
  async function rodar(p) {
    const q = p || {}, rotina = !q.de && !q.ate, ate = q.ate || hojeSP(agora()), de = q.de || maisDias(ate, -DIAS), em = new Date(agora()).toISOString();
    if (!DIA.test(de) || !DIA.test(ate) || de > ate) throw new Error('período inválido');
    if (rodando) return { ok: false, erro: 'já está conferindo' };
    rodando = true;
    try {
      /* antes de ler: o que ela acerta sai dos avisos. De madrugada, o histórico inteiro (é uma leitura pequena); não conseguir não impede a conferência */
      let garantia = null;
      try { garantia = await garantias(Object.assign({ empresa: o.empresa, supaReq: o.supaReq, gravar: q.consertar === true, guardarAntes: guardar, em }, rotina ? {} : { de, ate })); if (garantia.mudadas && o.limparCache) o.limparCache(); }
      catch (e) { garantia = { erro: String((e && e.message) || e).slice(0, 160) }; }
      if (garantia.erro || garantia.falhas || garantia.mudadas) console.log('[VIGIA-VENDAS] ' + o.empresa + ': peça em garantia — ' + (garantia.erro || garantia.mudadas + ' linha(s) sem a tarifa da venda original, ' + garantia.falhas + ' não gravaram'));
      const linhas = await lerPeriodo(de, ate), plano = planejar(linhas, require('./mirakl-extrato').estornadas(o.empresa)), res = { ok: true, em, de, ate, linhas: linhas.length, pedidos: plano.pedidos, casos: plano.casos, garantias: garantia,
        copias: plano.tirar.map((t) => ({ numero: t.sai.numero, dia: t.sai.dia, canal: t.sai.canal, valor: t.sai.valor, fica: t.fica.numero, dia_fica: t.fica.dia, porque: t.porque })) };
      if (q.consertar === true && plano.tirar.length) { res.tirou = await tirar(plano.tirar); if (res.tirou.tiradas && o.limparCache) o.limparCache(); }
      if (rotina) {
        const a = ler(), chaves = new Set(res.casos.map((c) => c.chave));
        gravar({ em, de, ate, pedidos: res.pedidos, casos: res.casos, copias_presas: res.tirou ? res.tirou.falhas : res.copias.length, cientes: (a.cientes || []).filter((c) => chaves.has(c)),
          tiradas: ((res.tirou && res.tirou.itens) || []).map((t) => Object.assign({ em }, t)).concat(a.tiradas || []).slice(0, 50) });
      }
      if (rotina || (res.tirou && res.tirou.tiradas)) console.log('[VIGIA-VENDAS] ' + o.empresa + ' ' + de + ' a ' + ate + ': ' + res.pedidos + ' pedido(s), ' + ((res.tirou && res.tirou.tiradas) || 0) + ' cópia(s) tirada(s), ' + res.casos.length + ' pra conferir');
      return res;
    } catch (e) {
      const erro = String((e && e.message) || e).slice(0, 160);
      if (rotina) { try { gravar(Object.assign(ler(), { erro_em: em, erro })); } catch (e2) { /* o aviso já é o do estado velho */ } }
      console.log('[VIGIA-VENDAS] ' + o.empresa + ': NÃO CONFERI — ' + erro);
      return { ok: false, erro };
    } finally { rodando = false; }
  }

  /* o que o dashboard mostra: os casos que ninguém deu ciência; `parado` = a última conferência que deu certo tem mais de 2 dias (ou nunca houve) */
  function estado() {
    const a = ler(), cientes = new Set(a.cientes || []), h = a.em ? (agora() - Date.parse(a.em)) / 3600000 : null;
    return { ok: true, em: a.em || null, de: a.de || null, ate: a.ate || null, casos: (a.casos || []).filter((c) => !cientes.has(c.chave)), cientes: cientes.size,
      copias_presas: a.copias_presas || 0, tiradas: a.tiradas || [], parado: h == null ? !!a.erro_em : h > 50, erro: a.erro || null };
  }
  function ciente(chave) {
    const a = ler(); if (!(a.casos || []).some((c) => c.chave === chave)) return false;
    a.cientes = Array.from(new Set((a.cientes || []).concat(chave))); gravar(a); return true;
  }
  return { rodar, estado, ciente };
}

/* uma instância por empresa: a rotina da madrugada e a rota do dashboard dividem a mesma trava */
const _daEmpresa = new Map();
function daEmpresa(o) { const k = o.empresa + '|' + o.CACHE_DIR; if (!_daEmpresa.has(k)) _daEmpresa.set(k, criar(o)); return _daEmpresa.get(k); }

module.exports = { criar, daEmpresa, planejar, tirarDeFora, garantias, pecaAcertada, simbolico, SIMBOLICO };
