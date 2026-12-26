'use strict';

/**
 * lib/canario-conserto.js — o canário deixa de só apontar e passa a consertar (06/09).
 *
 * O dono perguntou por que a venda que o canário acha não é reimportada sozinha, e a resposta
 * honesta era: porque ninguém tinha feito. Os dois casos que ele detecta são bem diferentes:
 *
 *   • POUCAS vendas fora do Bling → dá pra reimportar uma a uma, e o sistema já sabe
 *     (girassol/importarPedido.js). É o que esta lib faz.
 *   • MUITAS vendas fora → é integração caída ou token vencido, e aí reimportar uma a uma não
 *     resolve nada: precisa de reautorização no navegador, que nenhum código faz. Esse caso
 *     vira aviso na tela do checkout e do dashboard.
 *
 * AS TRAVAS existem por uma razão medida, não teórica: nesta mesma semana o canário acusou 54
 * vendas que estavam todas no Bling (era a janela de datas). Se ele reimportasse sozinho, teria
 * criado 54 pedidos duplicados — com estoque, NF e imposto. Então:
 *   1. TETO BAIXO. Acima de `maxAuto` vendas não conserta nada: muita falta é sintoma de
 *      integração, não de venda perdida.
 *   2. CONFERE ANTES DE CRIAR. Cada venda é reconferida no Bling na hora, com a janela larga —
 *      se já estiver lá, não duplica.
 *   3. UMA POR VEZ, com pausa, pra não estourar a cota do Bling.
 *   4. REGISTRA TUDO em disco: o que criou, o que pulou e por quê.
 *
 * 25/12/2026 — O PEDIDO EM DOBRO (auditoria do Codex A044/A049; o dono: "Ainda mais mexendo em estoques. Tem q arrumar isso
 * urgente"). Mais quatro travas, e a regra de todas: NA DÚVIDA, NÃO CRIA.
 *   5. UM PEDIDO POR CARRINHO. As vendas do mesmo carrinho são uma só tentativa; sem saber quais são as irmãs, não cria.
 *   6. A RECONFERÊNCIA TEM TRÊS RESPOSTAS: 'sim', 'nao' e 'nao_sei' (inclusive exceção). Só o 'nao' deixa criar.
 *   7. TENTATIVA GRAVADA ANTES DE CRIAR (_canario_tentativas.json, por carrinho). Resposta perdida, queda ou reinício: não tenta de
 *      novo sozinho. Sem conseguir gravar (ou ler) a tentativa, não cria. Só a recusa certa (nada foi escrito) libera outra.
 *   8. CANARIO_MAX_AUTO=0 desliga a criação automática (antes o zero voltava pros 5).
 */

const fs = require('fs');
const path = require('path');

function arq(cacheDir) { return path.join(cacheDir, '_canario_conserto.json'); }

function historico(cacheDir, limite) {
  try {
    const h = JSON.parse(fs.readFileSync(arq(cacheDir), 'utf8'));
    return Array.isArray(h) ? h.slice(0, limite || 50) : [];
  } catch (e) { return []; }
}

/* as tentativas de criar, por carrinho: { [canal:chave]: { em, vendas, estado: 'tentando'|'criado'|'incerto', pedido } }. null = não deu
   pra ler (≠ nunca tentou): quem chama não cria */
const DIAS_TENTATIVA = 90;
function arqTent(cacheDir) { return path.join(cacheDir, '_canario_tentativas.json'); }
function lerTentativas(cacheDir) {
  let txt;
  try { txt = fs.readFileSync(arqTent(cacheDir), 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? {} : null; }
  try { const t = JSON.parse(txt); return t && typeof t === 'object' && !Array.isArray(t) ? t : null; } catch (e) { return null; }
}
function gravarTentativa(cacheDir, chave, reg) {
  const t = lerTentativas(cacheDir);
  if (!t) return false;
  const corte = Date.now() - DIAS_TENTATIVA * 86400000;
  for (const k of Object.keys(t)) if (Date.parse((t[k] || {}).em) < corte) delete t[k];
  if (reg) t[chave] = reg; else delete t[chave];
  try { require('./escrita-atomica').gravarAtomico(arqTent(cacheDir), JSON.stringify(t, null, 2), { sincronizar: true }); return true; }
  catch (e) { return false; }
}

/* o histórico existe e não deu pra ler? (≠ "nunca consertou nada" — o `historico` devolve lista vazia nos dois) */
function historicoIlegivel(cacheDir) {
  try { return !Array.isArray(JSON.parse(fs.readFileSync(arq(cacheDir), 'utf8'))); } catch (e) { return !(e && e.code === 'ENOENT'); }
}

function anotar(cacheDir, registro) {
  const h = historico(cacheDir, 200);
  h.unshift(Object.assign({ quando: new Date().toISOString() }, registro));
  try { fs.mkdirSync(cacheDir, { recursive: true }); require('./escrita-atomica').gravarAtomico(arq(cacheDir), JSON.stringify(h.slice(0, 200), null, 2)); } catch (e) {}
}

/* O que PRECISA DE VOCÊ numa entrada do histórico (o aviso do painel). Dois jeitos de sobrar trabalho manual:
   `nao_automatico` (muita falta / grave) e `erros` (a reimportação não rolou — inclusive a empresa SEM importador do
   ML, como AMB e GOOD, onde 1–5 vendas faltando caem sempre aqui). Entrada de resolução ou só de criados: sem pendência. */
function pendencia(entrada) {
  if (!entrada) return null;
  const na = (entrada.nao_automatico || [])[0];
  if (na) return na;
  const er = entrada.erros || [];
  if (!er.length) return null;
  return { canal: er[0].canal || 'marketplace', faltando: er.length, de: null, pct: null,
    motivo: 'a reimportação automática não deu: ' + String(er[0].erro || 'sem detalhe').slice(0, 120) + ' (vendas: ' + er.slice(0, 5).map(e => e.venda).join(', ') + ')',
    o_que_fazer: 'Procure essas vendas no Bling primeiro; só importe na mão a que não estiver lá' };
}

/**
 * @param resultado  o que canario-marketplace.conferir() devolveu
 * @param ctx        { cacheDir, maxAuto, reimportar(canal, venda) -> {ok, pedido?, erro?},
 *                       (erro com `incerto: true` = pode ter criado; sem ele, nada foi escrito)
 *                     carrinhoDa(canal, venda) -> { pack, ordens:[ids] } | null (não deu pra saber),
 *                     jaEstaNoBling(canal, venda, { numeros, desde }) -> 'sim' | 'nao' | 'nao_sei' }
 */
const _rodando = new Set();
async function consertar(resultado, ctx) {
  /* duas rodadas da mesma empresa ao mesmo tempo criariam a mesma venda */
  if (_rodando.has(ctx.cacheDir)) return { tentou: 0, criados: [], pulados: [], erros: [], nao_automatico: [], ocupado: true };
  _rodando.add(ctx.cacheDir);
  try { return await _consertar(resultado, ctx); } finally { _rodando.delete(ctx.cacheDir); }
}
async function _consertar(resultado, ctx) {
  const maxAuto = ctx.maxAuto != null && isFinite(Number(ctx.maxAuto)) ? Math.max(0, Number(ctx.maxAuto)) : 5;
  const saida = { tentou: 0, criados: [], pulados: [], erros: [], nao_automatico: [] };
  if (!resultado || !resultado.ok || !Array.isArray(resultado.alertas)) return saida;

  for (const a of resultado.alertas) {
    const canal = a.canal;
    const info = (resultado.por_canal || {})[canal] || {};
    const faltando = info.exemplos || [];
    /* trava 1: muita falta = integração, não venda perdida. Não mexe — só sinaliza. */
    if (a.gravidade === 'grave' || a.faltando > maxAuto) {
      saida.nao_automatico.push({
        canal, faltando: a.faltando, de: a.de, pct: a.pct,
        motivo: maxAuto === 0
          ? (a.faltando + ' venda(s) fora do Bling — a criação automática está desligada (CANARIO_MAX_AUTO=0)')
          : a.faltando > maxAuto
          ? (a.faltando + ' vendas fora do Bling — acima do teto de ' + maxAuto + ' pra conserto automático. Muita falta é sintoma de integração caída, e reimportar uma a uma não resolveria.')
          : 'o canário classificou como GRAVE (provável integração caída ou token vencido)',
        o_que_fazer: a.o_que_fazer || null
      });
      continue;
    }
    if (typeof ctx.reimportar !== 'function') continue;
    const vistas = new Map();   /* venda → a que já representou o carrinho dela nesta rodada */
    for (const venda of faltando.slice(0, maxAuto).map(String)) {
      if (vistas.has(venda)) { saida.pulados.push({ canal, venda, motivo: 'mesmo carrinho da venda ' + vistas.get(venda) + ' — um pedido só' }); continue; }
      saida.tentou++;
      const naoCria = (erro, incerto) => saida.erros.push({ canal, venda, erro, incerto: !!incerto });
      /* trava 5: o carrinho inteiro, antes de tudo */
      let c = null;
      try { c = typeof ctx.carrinhoDa === 'function' ? await ctx.carrinhoDa(canal, venda) : null; } catch (e) { c = null; }
      const ordens = c && Array.isArray(c.ordens) ? c.ordens.map((o) => String(o).trim()).filter(Boolean) : [];
      if (!ordens.includes(venda)) { naoCria('não deu pra saber se a venda é de um carrinho — não criei nada'); continue; }
      const pack = c.pack ? String(c.pack).trim() : null;
      for (const o of ordens) if (!vistas.has(o)) vistas.set(o, venda);
      const numeros = Array.from(new Set(ordens.concat(pack || [])));
      const chave = canal + ':' + (pack || venda);
      /* trava 2 e 6: reconfere na hora — a venda, as irmãs e o pacote, na janela inteira da conferência */
      let ja = 'nao_sei';
      try { ja = typeof ctx.jaEstaNoBling === 'function' ? await ctx.jaEstaNoBling(canal, venda, { numeros, desde: (resultado.periodo || {}).de || null }) : 'nao_sei'; } catch (e) { ja = 'nao_sei'; }
      if (ja === 'sim') { saida.pulados.push({ canal, venda, motivo: 'reconferido: já está no Bling — o canário errou, nada a fazer' }); continue; }
      if (ja !== 'nao') { naoCria('não deu pra reconferir no Bling agora — não criei nada'); continue; }
      /* trava 7: já tentei este carrinho? */
      const tent = lerTentativas(ctx.cacheDir);
      if (!tent) { naoCria('não consegui ler o registro das tentativas (disco) — não criei nada'); continue; }
      const antes = tent[chave] || Object.values(tent).find((t) => t && Array.isArray(t.vendas) && t.vendas.some((v) => numeros.includes(String(v))));
      if (antes) {
        naoCria((antes.estado === 'criado' ? 'já criei este pedido' : 'já tentei criar este pedido') + ' em ' + String(antes.em || '').slice(0, 10).split('-').reverse().join('/') +
          (antes.pedido ? ' (nº ' + antes.pedido + ' no Bling)' : '') + ' e ele não aparece agora — não crio de novo', true);
        continue;
      }
      const reg = { em: new Date().toISOString(), vendas: numeros, estado: 'tentando' };
      if (!gravarTentativa(ctx.cacheDir, chave, reg)) { naoCria('não consegui gravar o registro da tentativa (disco) — não criei nada'); continue; }
      let r = null;
      try { r = await ctx.reimportar(canal, venda); }
      catch (e) { r = { ok: false, erro: String(e.message || e).slice(0, 200), incerto: !(e && e.nadaEscrito) }; }
      if (r && r.ok) { gravarTentativa(ctx.cacheDir, chave, Object.assign({}, reg, { estado: 'criado', pedido: r.pedido || null })); saida.criados.push({ canal, venda, pedido: r.pedido || null }); }
      else {
        const incerto = !r || r.incerto === true;
        gravarTentativa(ctx.cacheDir, chave, incerto ? Object.assign({}, reg, { estado: 'incerto' }) : null);
        naoCria(((r && r.erro) || 'falhou sem mensagem') + (incerto ? ' — o Bling pode ter criado: não tento de novo sozinho' : ''), incerto);
      }
      /* trava 3: uma por vez, com pausa */
      await new Promise(s => setTimeout(s, 1500));
    }
  }
  /* trava 4: registro do que foi feito */
  if (saida.tentou || saida.nao_automatico.length) anotar(ctx.cacheDir, saida);
  else if (!(resultado.alertas || []).length && !(resultado.nao_verificados || []).length &&
           !Object.values(resultado.por_canal || {}).some(c => c && c.nao_confirmadas) &&
           pendencia(historico(ctx.cacheDir, 1)[0])) {
    /* conferência CONCLUSIVA e limpa depois de uma pendência: grava a resolução, senão o aviso (que lê a entrada mais
       nova) ficaria pedindo reautorização pra sempre */
    anotar(ctx.cacheDir, Object.assign({ resolvido: true }, saida));
  }
  return saida;
}

module.exports = { consertar, historico, historicoIlegivel, pendencia, lerTentativas };
