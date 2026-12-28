'use strict';
/* ═══ O FRETE QUE A LOJA CONTRATA: O VALOR DA ETIQUETA, LIDO DO BLING (27/12/2026) ═══

   Na Leroy Merlin quem entrega é a loja. O dono: "Acho q no Bling, esses envios lero-lero eu contratava melhorenvio, comprando a etiqueta dentro do bling. Vc consegue consultar
   os valores?" O Bling guarda em cada etiqueta (o objeto de postagem) o `fretePrevisto`, ligado ao pedido de venda. O pedido em si não traz esse custo: o frete dele é o que o
   COMPRADOR pagou. As vendas da Leroy (26 no ano da GOOD) estavam fora do lucro por isso.

   O caminho no Bling: o pedido pelo número (e o mesmo número da loja) → o detalhe (os volumes) → o objeto de cada volume. A etiqueta só vale se o Bling disser que é daquele pedido
   (ou da nota dele). Sem valor em algum volume, não se sabe: a venda segue fora da conta.

   O custo da loja é a etiqueta menos o que o marketplace repassa do frete do comprador (`REGRA_DO_CANAL.repassa`). Enquanto o dono não confirma se repassa (null), o valor é lido e
   guardado, e a venda NÃO muda.

   A LEROY, provada no extrato do portal que o dono colou em 27/12 (Contabilidade › Transações, um ciclo inteiro): pedido 395,80 + envio 106,26 − comissão 90,37 − mensalidade 49,00 =
   362,69 pagos. Ela REPASSA o frete do comprador e cobra 18% de tudo, frete incluído (a tela da comissão diz "base total comissionável: 428,10" num pedido de 376,02 + 52,08). O Bling
   traz a comissão só dos produtos (67,68 no lugar de 77,06), então aqui ela também é corrigida (`comissao`: o percentual sobre produtos + frete) — só a que é exatamente essa conta sem
   o frete: outra comissão é de outra regra (a Venda Assistida tem mais 1,5%) e não se mexe.

     criar({ empresa, CACHE_DIR, supaReq, readJson, blingGet, canais?, pausa?, agora?, guardarAntes? }) → { rodar() → o texto da etapa (com `PARCIAL:` na frente se não leu tudo: a madrugada mostra), jaRodou() }
     O que se leu fica em `_etiqueta-frete.json`; o que muda no histórico é guardado ANTES em `_etiqueta-frete-antes.jsonl` */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('../escrita-atomica');
const { repartir } = require('./magalu-historico-acerto'), { pecaAcertada } = require('./vigia-vendas'), { semCustoConfirmado } = require('./amazon-frete');
const REGRA = 2;   /* mudou a regra: aumente, e tudo é refeito depois do deploy. 2 = a Leroy repassa o frete e cobra a comissão dele */
const LEITURA_DESDE = 1;   /* a LEITURA da etiqueta não mudou desde esta regra: o que já foi lido vale, sem gastar o Bling de novo. Mudou o jeito de ler: iguale à REGRA */
/* os marketplaces em que a loja contrata o frete. repassa: o frete que o comprador pagou vem no repasse? true | false | null (não se sabe ainda). comissao: o percentual cobrado sobre produtos + frete */
const REGRA_DO_CANAL = { leroy: { nome: 'Leroy', repassa: true, comissao: 0.18 } };
const VOLTA_DIAS = 400, NOVA_DIAS = 30, POR_RODADA = 120, SEM_RESPOSTA_SEGUIDAS = 5;
const cent = (v) => Math.round(v * 100) / 100, num = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v)), txt = (v) => String(v == null ? '' : v).trim();
const CAMPOS = 'id,numero_pedido,numero_loja,canal,data_venda,sku,quantidade,valor_produto,valor_nota,custo,comissao,frete_vendedor,imposto,margem,comissao_fonte,frete_fonte';
class SemResposta extends Error {} class SemPermissao extends Error {}

/* o que o Bling sabe da etiqueta de UM pedido → { etiqueta, comprador, volumes, servico } | { motivo } (conclusivo). Lança SemResposta (tentar de novo) ou SemPermissao (o aplicativo) */
async function lerEtiqueta(blingGet, numero, loja) {
  const pedir = async (rota, daEtiqueta) => {
    let r = null; try { r = await blingGet(rota); } catch (e) { throw new SemResposta(txt(e && e.message).slice(0, 80)); }
    if (r && r.ok && r.data && r.data.data != null) return r.data.data; const s = r && r.status;
    if (s === 404) return null; if (s === 403 || (daEtiqueta && s === 401)) throw new SemPermissao('HTTP ' + s); throw new SemResposta('HTTP ' + (s || 'sem resposta'));
  };
  const lista = await pedir('/pedidos/vendas?numero=' + encodeURIComponent(numero) + '&limite=20'), p = (Array.isArray(lista) ? lista : []).find((x) => x && txt(x.numero) === numero && txt(x.numeroLoja) === loja);
  if (!p) return { motivo: 'pedido_nao_achado' };
  const det = await pedir('/pedidos/vendas/' + p.id); if (!det) return { motivo: 'pedido_nao_achado' };
  const t = det.transporte || {}, vols = (Array.isArray(t.volumes) ? t.volumes : []).filter((v) => v && v.id), nota = det.notaFiscal && det.notaFiscal.id; if (!vols.length) return { motivo: 'sem_etiqueta' };
  let total = 0;
  for (const v of vols) {
    const e = await pedir('/logisticas/objetos/' + v.id, true); if (!e) return { motivo: 'sem_etiqueta' };
    const dono = e.pedidoVenda && e.pedidoVenda.id, daNota = e.notaFiscal && e.notaFiscal.id; if (!(dono && txt(dono) === txt(p.id)) && !(daNota && nota && txt(daNota) === txt(nota))) return { motivo: 'etiqueta_de_outro_pedido' };
    const f = num(e.fretePrevisto); if (!(f > 0)) return { motivo: 'sem_valor' }; total = cent(total + f);
  }
  return { etiqueta: total, comprador: num(t.frete), volumes: vols.length, servico: txt(vols[0].servico).slice(0, 60) };
}

const _rodando = new Set(), _pecas = new Map();
function criar(o) {
  for (const n of ['empresa', 'CACHE_DIR', 'supaReq', 'readJson', 'blingGet']) if (!o || !o[n]) throw new Error('etiqueta-frete-bling: falta ' + n);
  const agora = o.agora || (() => Date.now()), dia = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), canais = o.canais || REGRA_DO_CANAL;
  const base = 'vendas_historico?empresa=eq.' + encodeURIComponent(o.empresa), dorme = (ms) => new Promise((r) => setTimeout(r, o.pausa == null ? ms : o.pausa));
  const arq = path.join(o.CACHE_DIR, '_etiqueta-frete.json');

  async function ler() {
    const out = [];
    for (let pg = 0; ; pg++) {
      if (pg >= 50) throw new Error('linhas demais');
      const r = await o.supaReq(o.empresa, 'GET', base + '&canal=in.(' + Object.keys(canais).join(',') + ')&data_venda=gte.' + dia(agora() - VOLTA_DIAS * 86400000) + '&select=' + CAMPOS + '&order=id.asc&limit=1000&offset=' + pg * 1000, null);
      let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
      if (!Array.isArray(l)) throw new Error('não li o histórico (' + ((r && r.status) || 'sem resposta') + ')');
      out.push(...l); if (l.length < 1000) return out;
    }
  }
  /* a comissão da venda com o frete dentro → uma por linha, ou null (o canal não cobra do frete, ou a que está gravada é de outra regra). A linha já corrigida vale: a gravação que parou no meio termina */
  function comissaoComFrete(ls, comprador, pct) {
    if (!pct) return null; const perto = (a, b) => Math.abs(a - b) <= 0.03, p = repartir(cent((ls.reduce((s, l) => s + (num(l.valor_produto) || 0), 0) + comprador) * pct), ls);
    return ls.every((l, i) => { const c = num(l.comissao); return c == null || perto(c, (num(l.valor_produto) || 0) * pct) || perto(c, p[i]); }) ? p : null;
  }
  /* as linhas de uma venda com o custo do frete (e a comissão corrigida, se for o caso) → [{ antes, depois }] das que mudam */
  function novas(ls, custo, comissoes) {
    const partes = repartir(custo, ls), out = [];
    ls.forEach((l, i) => {
      const d = { frete_vendedor: partes[i], frete_fonte: 'estimado' }; if (comissoes && num(l.comissao) !== comissoes[i]) Object.assign(d, { comissao: comissoes[i], comissao_fonte: 'estimado' });
      if (num(l.frete_vendedor) === d.frete_vendedor && l.frete_fonte === d.frete_fonte && !('comissao' in d)) return;
      const cus = num(l.custo), com = 'comissao' in d ? d.comissao : num(l.comissao), imp = num(l.imposto) || 0; d.margem = cus != null && com != null && (imp > 0 || l.margem != null) ? cent((num(l.valor_produto) || 0) - cus - com - d.frete_vendedor - imp) : null; out.push({ antes: l, depois: d });
    });
    return out;
  }

  async function rodar() {
    if (_rodando.has(o.empresa)) return 'PULADO: já está rodando nesta empresa';
    _rodando.add(o.empresa); try { return await _rodar(); } finally { _rodando.delete(o.empresa); }
  }
  async function _rodar() {
    const vendas = new Map();
    for (const l of await ler()) { const n = txt(l.numero_pedido), nl = txt(l.numero_loja); if (!n || !nl) continue; const k = [l.canal, nl, n].join('|'); if (!vendas.has(k)) vendas.set(k, []); vendas.get(k).push(l); }
    /* o custo que outra fonte já confirmou, e a peça em garantia, não são daqui. O frete do COMPRADOR que o Bling puser no lugar do custo não é confirmação (Codex #2202) */
    for (const [k, ls] of vendas) if (!semCustoConfirmado(ls) || pecaAcertada(ls)) vendas.delete(k);
    const guardado = o.readJson(arq, null), livro = guardado && guardado.regra >= LEITURA_DESDE && guardado.vendas ? guardado.vendas : {}, hoje = dia(agora()), nova = dia(agora() - NOVA_DIAS * 86400000);
    let lidas = 0, mudos = 0, seguidas = 0, parou = null; const salvar = (completo, resumo) => gravarAtomico(arq, JSON.stringify({ regra: REGRA, em: new Date(agora()).toISOString(), completo: !!completo, resumo: resumo || null, vendas: livro }));
    for (const [k, ls] of vendas) {
      const e = livro[k]; if (e && (e.etiqueta != null || e.dia === hoje || txt(ls[0].data_venda).slice(0, 10) < nova)) continue;   /* a sem etiqueta é procurada de novo só enquanto a venda é nova */
      if (lidas >= POR_RODADA) { parou = 'o teto de vendas desta rodada'; break; }
      const [, nl, n] = k.split('|'); lidas++;
      try { livro[k] = Object.assign({ dia: hoje }, await lerEtiqueta(o.blingGet, n, nl)); seguidas = 0; }
      catch (x) { if (x instanceof SemPermissao) { parou = 'o aplicativo do Bling não deixou ler a etiqueta (' + x.message + ')'; break; } if (!(x instanceof SemResposta)) throw x; mudos++; if (++seguidas >= SEM_RESPOSTA_SEGUIDAS) { parou = 'o Bling não respondeu'; break; } }
      await dorme(300);
    }
    if (lidas) salvar(false);

    const mudam = [], motivos = {}, tot = { com: 0, etiqueta: 0, comprador: 0, espera: 0 };
    for (const [k, ls] of vendas) {
      const e = livro[k]; if (!e) continue; if (e.etiqueta == null) { motivos[e.motivo] = (motivos[e.motivo] || 0) + 1; continue; }
      const c = e.comprador != null ? e.comprador : cent(ls.reduce((s, l) => s + (num(l.valor_nota) || 0) - (num(l.valor_produto) || 0), 0)), regra = canais[ls[0].canal], repassa = regra.repassa;
      tot.com++; tot.etiqueta = cent(tot.etiqueta + e.etiqueta); tot.comprador = cent(tot.comprador + c); if (repassa == null) { tot.espera++; continue; }
      mudam.push(...novas(ls, cent(e.etiqueta - (repassa ? c : 0)), comissaoComFrete(ls, c, regra.comissao)));
    }
    let gravou = 0, falhas = 0;
    if (mudam.length) {
      const em = new Date(agora()).toISOString(); (o.guardarAntes || ((t) => fs.appendFileSync(path.join(o.CACHE_DIR, '_etiqueta-frete-antes.jsonl'), t)))(mudam.map((m) => JSON.stringify({ em, empresa: o.empresa, antes: m.antes, depois: m.depois })).join('\n') + '\n');
      for (const m of mudam) { const r = await o.supaReq(o.empresa, 'PATCH', base + '&id=eq.' + encodeURIComponent(m.antes.id), m.depois); let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; } if (Array.isArray(l)) gravou += l.length; else falhas++; await dorme(60); }
    }
    const R$ = (v) => 'R$ ' + v.toFixed(2).replace('.', ','), DIZ = { sem_etiqueta: 'sem etiqueta no Bling', sem_valor: 'com a etiqueta sem valor', pedido_nao_achado: 'com o pedido não achado no Bling', etiqueta_de_outro_pedido: 'com a etiqueta de outro pedido' };
    const texto = (parou || mudos ? 'PARCIAL: ' : '') + vendas.size + ' venda(s) com frete contratado pela loja (' + Object.values(canais).map((c) => c.nome).join(', ') + ') · ' + tot.com + ' com o valor da etiqueta: ' + R$(tot.etiqueta) + ' (o comprador pagou ' + R$(tot.comprador) + ')'
      + Object.entries(motivos).map(([m, n]) => ' · ' + n + ' ' + (DIZ[m] || m)).join('') + (tot.espera ? ' · ' + tot.espera + ' à espera de saber se o marketplace repassa o frete do comprador' : '') + (gravou ? ' · ' + gravou + ' linha(s) acertada(s)' : '')
      + (mudos ? ' · ' + mudos + ' sem resposta do Bling' : '') + (parou ? ' · parou: ' + parou : '');
    if (falhas) throw new Error(falhas + ' linha(s) não gravada(s) — ' + texto);
    if (!parou && !mudos) salvar(true, texto);
    return texto;
  }
  const jaRodou = () => { const j = o.readJson(arq, null); return !!j && j.regra === REGRA && j.completo === true && !!j.resumo; };   /* a de antes de guardar a resposta roda de novo: sai do livro, sem o Bling */
  return { empresa: o.empresa, rodar, jaRodou };
}

function registrar(peca) { _pecas.set(peca.empresa, peca); return peca; }
/* uma empresa depois da outra, como rotina de fundo; a que falha não segura a próxima, e a madrugada continua */
const depoisDoDeploy = () => require('./rotinas-do-deploy').cada({ rotina: 'valor da etiqueta nas vendas da Leroy', servico: 'etiqueta', rotulo: 'frete da etiqueta', pecas: _pecas.values() });
module.exports = { criar, lerEtiqueta, registrar, depoisDoDeploy, REGRA_DO_CANAL, REGRA, SemResposta, SemPermissao, _limpar: () => _pecas.clear() };
