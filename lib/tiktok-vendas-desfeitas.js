'use strict';
/* ═══ AS VENDAS DO TIKTOK QUE FORAM DESFEITAS, PELO EXTRATO DELE (01/01/2027, peça única, as três empresas) ═══

   O caso: medido em 01/01, numa amostra das três empresas, 29 de 32 vendas do TikTok devolvidas ou canceladas ainda contavam no dashboard como venda cheia. A varredura de cancelados
   só tirava a venda paga e estornada que estivesse na tela; a cancelada vem no extrato com receita ZERO, e essa ninguém via. O dono: "Dashboard faz sair no dia então" (31/12), e "Tem.q
   ser no centavo, real, com prova e conferência" (30/12). É o mesmo que a Shopee já faz (lib/shopee-vendas-desfeitas); o que mexe no histórico é comum: lib/vendas-fora-da-conta.

   A PROVA É O EXTRATO, que a madrugada já guarda com cada linha da venda (lib/tiktok-financeiro, formato 3). Nada é perguntado de novo a ele. De cada venda somam-se TODAS as linhas:
   · a receita que FICOU (a da venda menos a estornada). Sobrou receita e houve reembolso: devolveu uma parte (`parcial`), e a venda fica;
   · não ficou nada e o comprador foi reembolsado: voltou inteira (`desfeita`);
   · o repasse somado é o dinheiro que a loja viu, ou perdeu, naquela venda: a taxa que ele não devolveu, o frete da volta. O frete que a devolução diz que a loja pagou, e que o extrato não
     traz, soma à parte (o mesmo que o card já fazia).
   A CANCELADA quem diz é o pedido (GET /order/…/orders, de 50 em 50): a do extrato que não deixou receita, e a que ainda não está em extrato nenhum. Do pedido só fica a situação.
   INDENIZADA: o pacote que o TikTok perdeu, e o que ele reembolsou ao comprador e pagou à loja assim mesmo. O dinheiro vem como ajuste do extrato, sem o número da venda no lugar de
   sempre (lib/tiktok-sem-pagamento já os guarda). Pagou pelo menos metade do que voltou: o produto se perdeu, e o custo dele entra na conta.
   NÃO SEI ≠ VOLTOU: o estorno cuja venda não está no extrato lido, ou a guardada pela regra antiga (`incompleta`), e a que o TikTok não diz em que situação está (`sem_resposta`), ficam na
   conta, ditas assim.

   A CONTA: a `desfeita`, a `cancelada` e a `indenizada` saem do dashboard no dia da venda, e o que custaram entra no card das devoluções do TikTok (lib/tiktok-custo-devolucoes, que lê
   `naConta` daqui e deixa de contar os débitos delas). A venda desfeita que nunca esteve no histórico (`sem_linha`: cancelada no Bling antes) também tem o custo contado, e só ele; a
   indenizada sem linha não, porque não se sabe o custo do produto.
   NÃO ENTRA AINDA: o produto que não voltou, ou voltou com defeito, sem o TikTok ter pago por ele; e a parte devolvida antes de o TikTok pagar (o extrato já vem com a receita menor).

   O QUE FICA GUARDADO (`_tiktok_vendas_desfeitas_<conta>.json`, junto dos outros do TikTok): de cada uma, o dia, a situação, as somas do extrato, o frete da volta e o que o TikTok compensou. Nada do comprador.

     contasDe(pedido do financeiro) → { vendida, estornada, ficou, devolvido, recebido, inteiro } (em reais) · classificar(ficha) → 'cancelada' | 'desfeita' | 'indenizada' | 'parcial' | 'incompleta' | 'sem_resposta' | 'nao_fecha' | 'sem_receita' | 'normal'
     criar({ empresa, conta?, supaReq, marcas?, chamar?, conectada? }) → { empresa, conferir, aplicar, rodar, jaRodou, ligado }
       marcas: { marcar(numeros, texto), desmarcar(numeros), limparCache() } de lib/checkout/cancelados-empresa. Sem elas, só a prova
     naConta(conta, de?, ate?) → { vendas: [{ pedido, dia, tipo, valor, custo, compensou }] vendidas no período, pedidos: Map(pedido → custo) todas } das que estão FORA do histórico
     paraTela(conta) → o que está guardado · registrar(peca) + depoisDoDeploy() */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica'), CONTA = require('./vendas-fora-da-conta'), SEMPG = require('./tiktok-sem-pagamento');

const REGRA = 1, VOLTA_DIAS = 400, NUMERO = /^\d{10,}$/, CANCELADA = /^cancelled$/i, TERMINOU = /^(completed|cancelled)$/i, COMPENSA = /REIMBURSE|COMPENSAT/, CONTA_DO_TIKTOK = /BILL_PAYMENT/;
const pasta = () => process.env.TIKTOK_CACHE_DIR || '/data', arquivo = (conta) => path.join(pasta(), '_tiktok_vendas_desfeitas_' + conta + '.json'), objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const cent = (v) => Math.round(v * 100) / 100 || 0, mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10), diaSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
/* → o conteúdo; null = não existe; LANÇA no que existe e não se lê: "não li" não é "nenhuma devolução" */
function abrir(nome) { let j; try { j = JSON.parse(fs.readFileSync(path.join(pasta(), nome), 'utf8')); } catch (e) { if (e && e.code === 'ENOENT') return null; throw new Error('não li ' + nome); } if (!objeto(j)) throw new Error('não li ' + nome); return j; }

/* as linhas do extrato de uma venda → as somas dela */
function contasDe(p) {
  const l = objeto(p) && objeto(p.lanc) ? Object.values(p.lanc) : [], n = (x, k) => Number(x[k]) || 0, soma = (f) => cent(l.reduce((s, x) => s + f(x), 0));
  const vendida = soma((x) => Math.max(0, n(x, 'receita'))), estornada = soma((x) => Math.max(0, -n(x, 'receita')));
  const c = { vendida, estornada, ficou: cent(vendida - estornada), devolvido: Math.max(soma((x) => n(x, 'rc')), estornada), recebido: soma((x) => n(x, 'repasse')), inteiro: l.length > 0 && !p.formato_antigo }, volta = soma((x) => n(x, 'fd'));
  return volta > 0 ? Object.assign(c, { frete_volta: volta }) : c;   /* o frete da volta que já está dentro do repasse */
}
const voltou = (c) => c.devolvido > 0 || c.estornada > 0;
/* o TikTok pagou a loja pela venda que não valeu: pelo menos metade do que voltou pro comprador */
const paga = (f) => f.compensou > 0 && f.compensou >= ((f.extrato && f.extrato.devolvido) || 0) / 2;
function classificar(f) {
  const c = f && f.extrato, cancelou = CANCELADA.test(String((f && f.situacao) || ''));
  if (c && (!c.inteiro || c.ficou < 0)) return 'incompleta';
  if (c && c.ficou > 0) return cancelou ? 'nao_fecha' : voltou(c) ? 'parcial' : 'normal';
  if (cancelou) return paga(f) ? 'indenizada' : 'cancelada';
  if (!c) return f && f.situacao ? 'normal' : 'sem_resposta';   /* fora do extrato e não cancelada: ainda vai ser paga */
  if (!f.situacao) return 'sem_resposta';
  return !voltou(c) ? 'sem_receita' : paga(f) ? 'indenizada' : 'desfeita';
}
const DIZ = { cancelada: 'cancelada(s)', desfeita: 'devolvida(s) inteira(s)', indenizada: 'que o TikTok indenizou', parcial: 'devolvida(s) em parte', incompleta: 'com o extrato incompleto', sem_resposta: 'sem resposta do TikTok', nao_fecha: 'cancelada(s) com receita no extrato', sem_receita: 'sem receita e sem reembolso' };
/* quanto a venda custou: menos o que ficou no extrato (negativo quando ele cobrou), mais o frete da volta que a loja pagou e o extrato não tem (o que a devolução diz: Codex #2687), menos o que
   ele compensou, mais o produto que se perdeu */
const freteFora = (f) => (f.extrato && f.extrato.frete_volta > 0 ? 0 : f.frete_volta || 0);
const custoDe = (f) => cent(freteFora(f) - ((f.extrato && f.extrato.recebido) || 0) - (f.avulso || 0) - (f.compensou || 0) + (classificar(f) === 'indenizada' ? f.produto || 0 : 0));
const contar = (vendas) => { const n = {}; for (const f of Object.values(vendas)) { const k = classificar(f); n[k] = (n[k] || 0) + 1; } return n; };
const textoDe = (n) => Object.keys(DIZ).filter((k) => n[k]).map((k) => n[k] + ' ' + DIZ[k]).join(' · ') || 'nenhuma desfeita';
const guardado = (conta) => { let v = null; try { v = abrir(path.basename(arquivo(conta))); } catch (e) { v = null; } return v && v.regra === REGRA && objeto(v.vendas) ? v : { regra: REGRA, inteira: false, em: null, vendas: {} }; };   /* o que não se lê se refaz: a prova está no extrato e o rótulo, no banco */

/* o que as coletas da madrugada já guardam: o extrato por venda, e os ajustes que vêm sem o número dela (em reais) */
function doDisco(conta) {
  const fin = abrir('_tiktok_financeiro_' + conta + '.json'), a = abrir(path.basename(SEMPG.arquivo(conta))), compensou = new Map(), avulso = new Map(), volta = new Map(), soma = (m, p, v) => m.set(p, cent((m.get(p) || 0) + v / 100));
  for (const x of Object.values(objeto(a && a.ajustes) ? a.ajustes : {})) { if (!objeto(x) || !x.pedido || !Number(x.valor) || CONTA_DO_TIKTOK.test(String(x.tipo || ''))) continue; soma(COMPENSA.test(String(x.tipo || '')) ? compensou : avulso, String(x.pedido), Number(x.valor)); }
  /* o frete da volta que a loja paga, pelo que a devolução diz; a cancelada não voltou */
  const d = abrir('_tiktok_devolucoes_' + conta + '.json'); for (const x of Object.values(objeto(d && d.devolucoes) ? d.devolucoes : {})) if (objeto(x) && x.order_id && !/CANCEL/i.test(String(x.status || '')) && Number(x.frete_devolucao_vendedor) > 0) soma(volta, String(x.order_id), Number(x.frete_devolucao_vendedor) * 100);
  /* o arquivo que existe é quem manda, também quando diz que não há mais nada (o frete corrigido pra zero, a devolução cancelada); só o que sumiu do disco deixa valer o que já se sabia (Codex #2687) */
  const valor = (m, tem) => (sn, antes) => (tem ? m.get(sn) || 0 : antes || 0), temAjustes = !!a && objeto(a.ajustes);
  return { fin: fin && objeto(fin.pedidos) ? fin : null, compensou: valor(compensou, temAjustes), avulso: valor(avulso, temAjustes), volta: valor(volta, !!d && objeto(d.devolucoes)) };
}

const _rodando = new Set(), _pecas = new Map();
function criar(o) {
  for (const n of ['empresa', 'supaReq']) if (!o || !o[n]) throw new Error('tiktok-vendas-desfeitas: falta ' + n);
  const nome = o.conta || o.empresa, agora = o.agora || (() => Date.now()), conta = CONTA.criarConta({ empresa: o.empresa, canal: 'tiktok', numero: NUMERO, supaReq: o.supaReq });
  /* só trabalha na empresa com o TikTok conectado e o extrato já lido */
  const ligado = () => SEMPG.ligado(nome, { conectada: o.conectada });

  async function conferir() {
    const disco = doDisco(nome), res = { vendas: 0, perguntadas: 0, parou: null }; if (!disco.fin) return { pulado: 'o extrato do TikTok ainda não foi lido' };
    if (!(Number(disco.fin.formato) >= 3)) return { pulado: 'o extrato do TikTok guardado ainda é o da regra antiga' };
    const G = guardado(nome), hoje = diaSP(agora()), de = mais(hoje, -VOLTA_DIAS), no = (sn) => (Object.prototype.hasOwnProperty.call(disco.fin.pedidos, sn) && objeto(disco.fin.pedidos[sn]) ? disco.fin.pedidos[sn] : null);
    const vendas = await conta.vendasDe(de, hoje), tem = new Set(vendas.map((v) => v.sn)); res.vendas = vendas.length;
    /* a que o extrato mostra desfeita e o histórico não tem: o custo dela existe do mesmo jeito. A velha demais pra estar no período fica de fora */
    for (const [sn, p] of Object.entries(disco.fin.pedidos)) { const q = objeto(p) && Number(p.criado_em); if (tem.has(sn) || !NUMERO.test(sn) || !(q > 0) || diaSP(q * 1000) < de) continue; const c = contasDe(p), g = G.vendas[sn]; if (c.ficou <= 0 && (voltou(c) || c.recebido)) vendas.push({ sn, dia: diaSP(q * 1000), fora: null, sem_linha: true }); else if (g && !g.fora && !g.marcada) delete G.vendas[sn]; }   /* a receita voltou pra ela: não há mais o que contar */
    const fichas = [];
    for (const v of vendas) {
      const antes = G.vendas[v.sn] || {}, p = no(v.sn), c = p ? contasDe(p) : antes.extrato || null;
      if (c && c.inteiro && c.ficou > 0 && !voltou(c) && !antes.dia && !v.fora) continue;   /* venda boa, e sempre foi: não há o que guardar */
      fichas.push({ v, antes, c });
    }
    /* a situação: de quem não está no extrato, de quem não deixou receita, e de quem já saiu; a que terminou não muda mais */
    const perguntar = fichas.filter(({ c, antes }) => (!c || c.ficou <= 0 || antes.fora) && !TERMINOU.test(String(antes.situacao || ''))).map(({ v }) => v.sn), sit = new Map();
    if (perguntar.length) {
      const pede = SEMPG.comEspera(nome, o), r = await require('./checkout/rotas-cancelados-mkt').leitura({ tiktokConta: nome, tiktokOAuth: () => ({ chamar: (cam, q) => pede(cam, q) }) }).consultarTikTok(perguntar);
      for (const [sn, x] of Object.entries(r.porId || {})) if (x && x.status) sit.set(sn, String(x.status).toUpperCase().slice(0, 30)); res.perguntadas = perguntar.length; if (r.erro) res.parou = String(r.erro).slice(0, 160);
    }
    for (const { v, antes, c } of fichas) {
      const situacao = sit.get(v.sn) || antes.situacao || null; if (!c && !situacao) continue;   /* nem o extrato nem o pedido disseram nada desta vez: fica como estava */
      const f = { dia: v.dia, situacao, extrato: c };
      const compensou = disco.compensou(v.sn, antes.compensou), avulso = disco.avulso(v.sn, antes.avulso), volta = disco.volta(v.sn, antes.frete_volta); if (compensou > 0) f.compensou = compensou; if (avulso) f.avulso = avulso; if (volta > 0) f.frete_volta = volta;
      if (v.produto != null || antes.produto != null) f.produto = v.produto != null ? v.produto : antes.produto;
      if (v.fora || antes.fora) { f.fora = v.fora || antes.fora; f.saiu = v.valor != null ? v.valor : antes.saiu; } else if (antes.marcada) f.marcada = antes.marcada;
      if (v.sem_linha && !f.fora && !f.marcada) f.sem_linha = true;
      if (classificar(f) !== 'normal') G.vendas[v.sn] = f; else if (f.fora || f.marcada) G.vendas[v.sn] = Object.assign({ dia: v.dia, voltou: true }, f.fora ? { fora: f.fora } : { marcada: f.marcada }); else delete G.vendas[v.sn];
    }
    G.em = new Date(agora()).toISOString(); if (!res.parou) { G.inteira = true; G.ok_em = G.em; } gravarAtomico(arquivo(nome), JSON.stringify(G));
    return Object.assign(res, { guardadas: contar(G.vendas), sem_linha: Object.values(G.vendas).filter((f) => f.sem_linha).length });
  }
  async function aplicar() {
    if (!o.marcas) return { sairam: 0, voltaram: 0 };
    const G = guardado(nome);
    return conta.aplicar({ vendas: G.vendas, marcas: o.marcas, guardar: () => gravarAtomico(arquivo(nome), JSON.stringify(G)),
      rotulo: (f) => (f.voltou || f.sem_linha ? null : CONTA.ROTULO[classificar(f)] || null), naConta: (f) => ['parcial', 'nao_fecha', 'sem_receita'].includes(classificar(f)) });
  }
  async function rodar() {
    if (_rodando.has(nome)) return 'PULADO: já está rodando nesta empresa'; _rodando.add(nome);
    try {
      const r = await conferir(); if (r.pulado) return 'PULADO: ' + r.pulado; const a = await aplicar();   /* o que já se sabe vale, mesmo que o TikTok não tenha respondido tudo */
      return (r.parou ? 'PARCIAL: ' : '') + r.vendas + ' venda(s) do TikTok conferida(s) pelo extrato' + (r.perguntadas ? ', ' + r.perguntadas + ' pela situação do pedido' : '') + ' · guardadas: ' + textoDe(r.guardadas) + (r.sem_linha ? ' · ' + r.sem_linha + ' delas nunca estiveram no dashboard' : '') +
        (a.sairam ? ' · ' + a.sairam + ' saíram do faturamento e do lucro' : '') + (a.voltaram ? ' · ' + a.voltaram + ' voltaram pra conta' : '') + (r.parou ? ' · parei: ' + r.parou : '');
    } finally { _rodando.delete(nome); }
  }
  const jaRodou = () => { try { return !ligado() || guardado(nome).inteira === true; } catch (e) { return false; } };
  return { empresa: o.empresa, conferir, aplicar, rodar, jaRodou, ligado };
}

/* as que estão fora do histórico: `vendas` pelo dia da VENDA no período; `pedidos`, todas → quanto custou. `custo` positivo = a loja perdeu */
function naConta(conta, de, ate) {
  const vendas = [], pedidos = new Map();
  for (const [sn, f] of Object.entries(guardado(conta).vendas)) {
    const tipo = f.voltou ? null : classificar(f); if (f.voltou || !(f.fora || (f.sem_linha && ['desfeita', 'cancelada'].includes(tipo)))) continue;
    pedidos.set(sn, custoDe(f)); if ((de && f.dia < de) || (ate && f.dia > ate)) continue;
    vendas.push({ pedido: sn, dia: f.dia, tipo, valor: f.sem_linha ? 0 : f.saiu != null ? f.saiu : (f.extrato && f.extrato.devolvido) || 0, custo: custoDe(f), compensou: f.compensou || 0 });
  }
  return { vendas, pedidos };
}

/* pra conferir venda por venda: o que está guardado, da mais nova pra mais velha */
function paraTela(conta) {
  const G = guardado(conta), vendas = Object.entries(G.vendas).map(([sn, f]) => Object.assign({ pedido: sn, tipo: f.voltou ? 'voltou' : classificar(f) }, f, { custo: custoDe(f) })).sort((a, b) => b.dia.localeCompare(a.dia) || a.pedido.localeCompare(b.pedido));
  return { ok: true, em: G.em, terminou_em: G.ok_em || null, inteira: G.inteira === true, resumo: contar(G.vendas), vendas,
    leia: 'As vendas do TikTok em que o dinheiro mexeu, pelo extrato dele. `fora` preenchido = ela saiu do faturamento e do lucro, e `custo` (o que a loja perdeu) entrou no card das devoluções do TikTok no dia da venda; custo negativo = sobrou dinheiro. `extrato.ficou` é a receita que sobrou na venda; `extrato.devolvido`, o que voltou pro comprador; `extrato.recebido`, o repasse somado; `frete_volta`, o frete da devolução que a loja pagou (só entra no `custo` quando o extrato não o traz); `compensou`, o que o TikTok pagou à loja por ela num ajuste; `produto`, o custo do produto, que só entra no `custo` da indenizada. `sem_linha` = nunca esteve no dashboard: só o custo conta. `parcial`, `incompleta`, `sem_resposta`, `nao_fecha` e `sem_receita` continuam contando como venda.' + (G.inteira ? '' : ' AINDA NÃO TERMINOU: falta a situação de algumas.') };
}

function registrar(peca) { _pecas.set(peca.empresa, peca); return peca; }
const depoisDoDeploy = () => require('./checkout/rotinas-do-deploy').cada({ rotina: 'vendas desfeitas do TikTok', servico: 'tiktok', rotulo: 'vendas desfeitas do TikTok', pecas: _pecas.values() });
module.exports = { criar, contasDe, classificar, custoDe, naConta, paraTela, registrar, depoisDoDeploy, arquivo, REGRA, _limpar: () => _pecas.clear() };
