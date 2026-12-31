'use strict';
/* ──────────────────────────────────────────────────────────────────────────────────────────────────
   O COFRE DO FINANCEIRO DO MAGALU — o que o Magalu cobrou de cada pedido, guardado UMA vez (25/12/2026)

   O dono, 25/12/2026: "nao tem como baixar esses dados e salvar tb em algum lugar? senao fica fazendo backfill
   baixando infinito. basta baixar 1 x e pronto. por exemplo, magalu eu t mandei de janeiro a novembro 2026, salva em
   algum lugar, se outra conversa precisar desses dados, fica tudo num banco, e criar tb uma rotina de sempre baixar e
   armazenar, pra ficar fácil de consultar se precisar".

   Até aqui o financeiro do Magalu não ficava em lugar nenhum: o dashboard do dia consultava a API pros 30 pedidos mais
   novos e o histórico (o backfill) gravava a taxa e o frete do BLING — não o que o Magalu cobrou. O ano inteiro errado
   (`docs/MAGALU-COBRANCAS.md`). Agora cada pedido tem um registro aqui, por empresa, e quem precisa LÊ daqui:

     · a ROTINA diária (magalu-oauth) baixa da API financeira o que liquidou e guarda;
     · o RELATÓRIO de vendas do portal (o que a API não tem: antes de 05/05/2026) entra como carga;
     · o histórico (lib/checkout/backfill-motor) lê daqui, sem chamar o Magalu a cada mês refeito.

   O REGISTRO de um pedido (tudo em reais, positivo; só valores — nenhum dado de cliente):
     { dia, fonte: 'api' | 'relatorio', liquidado, cancelado, venda, servicos, tarifa_fixa, coparticipacao,
       repasse, devolucao, desconto_loja, desconto_magalu, promocao, guardado_em }
     · `servicos` = comissão + intermediação (os % do contrato); `tarifa_fixa` = a tarifa por unidade;
     · `coparticipacao` = o frete que a LOJA paga (`SHIPPING_SHARE`); null enquanto o frete não foi liquidado;
     · `liquidado` = o Magalu já fechou o frete do pedido — só aí comissão e frete são o número final;
     · `desconto_loja` e `desconto_magalu` = quem banca o desconto da vitrine (à vista, promoção, cupom); só aparecem quando a fonte diz (o relatório). Guardados, e nenhuma
       margem os usa ainda: falta o extrato dizer se a parte do Magalu volta pra loja;
     · `promocao` = a promoção que JÁ saiu de `venda` e também está dentro dos descontos (só o relatório diz): o preço cheio é `venda + promocao`, e o que a
       loja deu é `desconto_loja` sobre o cheio. Sem o campo, `venda` já é o cheio;
     · `frete_dito` = na API, a linha da coparticipação veio: o zero dela é zero de verdade (cobrada e devolvida). Registro de antes de 25/12/2026 não tem;
     · `da_api` = os valores são do relatório, mas a API desta loja TAMBÉM conhece o pedido (27/12): ele é dela, venha o relatório de onde vier (`confirmado`);
     · `dia` = o dia da compra (Brasília) quando a fonte diz; `cancelado`: true/false quando a fonte diz, senão null.

   QUEM VENCE quando o mesmo pedido chega de novo (`guardar`):
     1. registro LIQUIDADO nunca é trocado por um não liquidado (a prévia não desfaz o fechamento) — menos o zero de coparticipação que a API gravou sem prova;
     2. entre dois liquidados, a API vence o relatório (é a fonte viva: traz a devolução que chega depois); o relatório
        só entra onde a API não tem liquidado;
     3. o que a fonte nova não diz (`dia`, `cancelado`, os descontos) fica com o valor que já estava;
     4. CANCELADO não volta atrás: a fonte que diz que cancelou vale, seja quem for que vença nos valores.
   Devolve 'novo' | 'atualizado' | 'igual' | 'mantido'.

   ARQUIVO: um por empresa (`<pasta>/financeiro/<empresa>.json`), gravação atômica. Arquivo que EXISTE e não pôde ser
   lido NÃO é regravado (seria apagar o cofre): `abrir` lança, e quem chama para.
   ────────────────────────────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');

const FONTES = ['api', 'relatorio'];
/* o zero que a API gravou antes de 25/12/2026 podia ser só "a coparticipação ainda não veio" (lib/magalu-financeiro-leitura): não vale como fechado, nem como o frete cobrado (lib/checkout/magalu-cobrado) */
const zeroSemProva = (r) => r.fonte === 'api' && r.coparticipacao === 0 && r.frete_dito !== true;
const cent = (n) => Math.round(Number(n) * 100) / 100;
const numOuNull = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : cent(Math.abs(Number(v))));
const EMPRESA_OK = /^[a-z0-9_-]{1,40}$/;
const DIA_OK = /^\d{4}-\d{2}-\d{2}$/;

/* o código do pedido como a API usa: só os dígitos ("LU-1500000000000001" do relatório → "1500000000000001") */
function codigoLimpo(codigo) {
  const s = String(codigo == null ? '' : codigo).trim().replace(/^LU-/i, '');
  return /^\d{6,25}$/.test(s) ? s : null;
}

/* o registro normalizado; null quando não dá pra guardar (sem fonte válida) */
function registroDe(bruto) {
  const b = bruto || {};
  if (!FONTES.includes(b.fonte)) return null;
  const liquidado = b.liquidado === true;
  const copart = numOuNull(b.coparticipacao);
  const r = {
    dia: DIA_OK.test(String(b.dia || '')) ? String(b.dia) : null,
    fonte: b.fonte,
    liquidado,
    cancelado: b.cancelado === true ? true : (b.cancelado === false ? false : null),
    venda: numOuNull(b.venda),
    servicos: numOuNull(b.servicos),
    tarifa_fixa: numOuNull(b.tarifa_fixa),
    coparticipacao: liquidado ? (copart == null ? 0 : copart) : null,   /* sem frete liquidado não se sabe: nunca zero */
    repasse: (b.repasse == null || !isFinite(Number(b.repasse))) ? null : cent(b.repasse),   /* pode ser negativo (devolução) */
    devolucao: numOuNull(b.devolucao) || 0
  };
  for (const c of ['desconto_loja', 'desconto_magalu', 'promocao']) { const v = numOuNull(b[c]); if (v !== null) r[c] = v; }   /* só quando a fonte diz */
  if (b.fonte === 'api' && liquidado && b.frete_dito === true) r.frete_dito = true;
  return r;
}

/* o resumo da leitura da API (lib/magalu-financeiro-leitura › resumirTransacoes) → o bruto do cofre */
function daApi(resumo, dia) {
  const r = resumo || {};
  return { fonte: 'api', dia: dia || null, liquidado: r.frete_liquidado === true, cancelado: null,
    venda: r.sale, servicos: cent((Number(r.comissao) || 0) + (Number(r.mdr) || 0)), tarifa_fixa: r.tarifa_fixa,
    coparticipacao: r.coparticipacao, frete_dito: r.coparticipacao_na_api === true, repasse: r.repasse, devolucao: r.refund };
}

const CAMPOS = ['dia', 'fonte', 'liquidado', 'cancelado', 'venda', 'servicos', 'tarifa_fixa', 'coparticipacao', 'repasse', 'devolucao', 'desconto_loja', 'desconto_magalu', 'promocao', 'frete_dito'];
/* a API da loja conhece este pedido: é dela com certeza. Só o relatório não prova (pode ter subido na loja errada) */
const confirmado = (r) => !!r && (r.fonte === 'api' || r.da_api === true);
const igual = (a, b) => CAMPOS.every((c) => (a[c] === undefined ? null : a[c]) === (b[c] === undefined ? null : b[c]));   /* (registro de antes dos descontos não os tem: é o mesmo que null) */
/* o que só uma das fontes diz: quem vence nos valores fica com o que a outra já tinha contado */
function completar(fica, outro, doNovo) {
  /* (o desconto só o relatório diz: no pedido que a API venceu, o relatório mais novo atualiza o que o anterior tinha posto — Codex #1900) */
  for (const c of ['dia', 'desconto_loja', 'desconto_magalu', 'promocao']) if (outro[c] != null && (fica[c] == null || (doNovo && c !== 'dia' && fica.fonte === 'api'))) fica[c] = outro[c];
  /* a devolução só a API diz: o relatório lido de novo não a apaga, mesmo que quem a guardasse já fosse o relatório (Codex #1941) */
  if (fica.fonte === 'relatorio' && outro.devolucao > 0 && (outro.fonte === 'api' || !(fica.devolucao > 0))) fica.devolucao = outro.devolucao;
  if (fica.fonte !== 'api' && confirmado(outro)) fica.da_api = true;   /* (Codex #2141) */
  if (outro.cancelado === true || (fica.cancelado == null && outro.cancelado != null)) fica.cancelado = outro.cancelado;
  return fica;
}

function criarCofre(opcoes) {
  const o = opcoes || {};
  const pasta = path.join(String(o.pasta || process.env.MAGALU_DATA_DIR || '/data/magalu'), 'financeiro');
  const agora = typeof o.agora === 'function' ? o.agora : () => new Date().toISOString();
  const arquivo = (emp) => path.join(pasta, emp + '.json');
  const abertos = new Map();   /* empresa → { mtimeMs, dados } — relido quando o arquivo muda (outra instância não há; é barato) */

  function empresaOk(emp) {
    const e = String(emp || '').toLowerCase().trim();
    if (!EMPRESA_OK.test(e)) throw new Error('magalu-financeiro-cofre: empresa inválida');
    return e;
  }

  /* → { pedidos: {codigo: registro}, coletas: {...} }. Ausente = cofre vazio; ilegível = LANÇA (nunca vira vazio) */
  function abrir(emp) {
    const e = empresaOk(emp);
    const arq = arquivo(e);
    let st = null;
    try { st = fs.statSync(arq); } catch (err) { if (err && err.code === 'ENOENT') st = null; else throw new Error('magalu-financeiro-cofre: não consegui ver o cofre de ' + e + ' (' + ((err && err.code) || 'erro') + ')'); }
    if (!st) { abertos.delete(e); return { pedidos: {}, coletas: {} }; }
    const c = abertos.get(e);
    if (c && c.mtimeMs === st.mtimeMs && c.size === st.size) return c.dados;
    let dados;
    try { dados = JSON.parse(fs.readFileSync(arq, 'utf8')); }
    catch (err) { throw new Error('magalu-financeiro-cofre: o cofre de ' + e + ' existe e não pôde ser lido — não mexo nele'); }
    if (!dados || typeof dados !== 'object' || Array.isArray(dados) || !dados.pedidos || typeof dados.pedidos !== 'object' || Array.isArray(dados.pedidos)) {
      throw new Error('magalu-financeiro-cofre: o cofre de ' + e + ' não tem o formato esperado — não mexo nele');
    }
    if (!dados.coletas || typeof dados.coletas !== 'object' || Array.isArray(dados.coletas)) dados.coletas = {};
    abertos.set(e, { mtimeMs: st.mtimeMs, size: st.size, dados });
    return dados;
  }

  /* (Codex, #1761) o que está aberto na memória só vale enquanto for o que está no DISCO. O `guardarVarios` altera o
     que está aberto e grava: gravou OU FALHOU, o aberto é jogado fora e a próxima leitura vem do arquivo — senão, com a
     gravação falhando (disco cheio), o `ler` mostraria um registro que o disco não tem e a nova tentativa diria 'igual'. */
  function fechar(emp, dados) {
    const e = empresaOk(emp);
    try { gravarAtomico(arquivo(e), JSON.stringify(dados)); }
    finally { abertos.delete(e); }
  }

  /* os valores são os mesmos: fica o que estava, a não ser que tenha aprendido que a API conhece o pedido (aí grava, sem dizer que o valor mudou) */
  const mesmo = (n, atual) => ((n.da_api === true) === (atual.da_api === true) ? atual : n);
  /* decide, sem gravar: o registro que fica e o que aconteceu */
  function decidir(atual, novo) {
    if (!atual) return { fica: novo, desfecho: 'novo' };
    let vence;
    if (atual.liquidado && !novo.liquidado) vence = zeroSemProva(atual) && novo.fonte === 'api';
    else if (atual.liquidado && novo.liquidado) vence = !(atual.fonte === 'api' && novo.fonte === 'relatorio') || zeroSemProva(atual);
    else vence = true;                                                    /* o que estava não era liquidado */
    if (!vence) {
      /* o que ficou pode aprender o que só a fonte nova diz (o dia, o cancelado) */
      const comp = completar(Object.assign({}, atual), novo, true);
      return igual(comp, atual) ? { fica: mesmo(comp, atual), desfecho: 'mantido' } : { fica: comp, desfecho: 'atualizado' };
    }
    const fica = completar(Object.assign({}, novo), atual);
    return igual(fica, atual) ? { fica: mesmo(fica, atual), desfecho: 'igual' } : { fica, desfecho: 'atualizado' };
  }

  /* guarda VÁRIOS pedidos numa gravação só: lista de { codigo, ...bruto }. `coleta` (opcional) fica registrada.
     → { novo, atualizado, igual, mantido, recusado } */
  function guardarVarios(emp, lista, coleta) {
    const e = empresaOk(emp);
    const dados = abrir(e);
    const conta = { novo: 0, atualizado: 0, igual: 0, mantido: 0, recusado: 0 };
    let mudou = false;
    for (const item of (Array.isArray(lista) ? lista : [])) {
      const cod = codigoLimpo(item && item.codigo);
      const novo = registroDe(item);
      if (!cod || !novo) { conta.recusado++; continue; }
      const d = decidir(dados.pedidos[cod], novo);
      conta[d.desfecho]++;
      if (d.fica !== dados.pedidos[cod]) {
        dados.pedidos[cod] = Object.assign({}, d.fica, { guardado_em: agora() });
        mudou = true;
      }
    }
    if (coleta && typeof coleta === 'object' && coleta.nome) {
      /* o resultado é o que QUEM COLETOU diz (a coleta guarda janela a janela e registra no fim, com a lista vazia — a
         contagem daqui sairia zerada, como saiu em 25/12); sem ele, o desta gravação */
      dados.coletas[String(coleta.nome)] = Object.assign({}, coleta, { nome: undefined, em: agora(), resultado: coleta.resultado && typeof coleta.resultado === 'object' ? coleta.resultado : conta });
      mudou = true;
    }
    if (mudou) fechar(e, dados);
    return conta;
  }

  /* (27/12) o relatório subiu na empresa errada e foi mandado pra certa: os pedidos que só o RELATÓRIO trouxe saem daqui. O que a API desta loja confirmou é dela e fica → quantos saíram */
  function soltar(emp, codigos) {
    const e = empresaOk(emp), dados = abrir(e); let n = 0;
    for (const c of (codigos || []).map(codigoLimpo)) if (c && dados.pedidos[c] && !confirmado(dados.pedidos[c])) { delete dados.pedidos[c]; n++; }
    if (n) fechar(e, dados);
    return n;
  }

  function guardar(emp, codigo, bruto) {
    const c = guardarVarios(emp, [Object.assign({}, bruto, { codigo })]);
    return ['novo', 'atualizado', 'igual', 'mantido'].find((k) => c[k]) || 'recusado';
  }

  /* o registro de um pedido, ou null (não está no cofre) */
  function ler(emp, codigo) {
    const cod = codigoLimpo(codigo);
    if (!cod) return null;
    const r = abrir(emp).pedidos[cod];
    return r ? Object.assign({}, r) : null;
  }

  function coletaDe(emp, nome) {
    const c = abrir(emp).coletas[String(nome)];
    return c ? Object.assign({}, c) : null;
  }

  /* todos os registros da empresa (cópias), pra quem mede a loja (lib/magalu-margem) */
  function registros(emp) { return Object.values(abrir(emp).pedidos).map((r) => Object.assign({}, r)); }

  /* os mesmos, cada um com o código dele (a consulta do conector de leitura) */
  function pedidos(emp) { const p = abrir(emp).pedidos; return Object.keys(p).map((codigo) => Object.assign({ codigo }, p[codigo])); }

  /* os códigos dos pedidos que a fonte diz CANCELADOS (o relatório do portal; a API não diz, e aí é null) — quem tira a
     venda cancelada do histórico lê daqui (lib/checkout/cancelados-empresa) */
  function cancelados(emp) { const p = abrir(emp).pedidos; return Object.keys(p).filter((c) => p[c] && p[c].cancelado === true); }

  /* o que tem guardado: total, por fonte, e por mês (o mês da compra; "sem_dia" = a fonte não disse) */
  function resumo(emp) {
    const dados = abrir(emp);
    const out = { pedidos: 0, liquidados: 0, por_fonte: { api: 0, relatorio: 0 }, por_mes: {}, coletas: JSON.parse(JSON.stringify(dados.coletas)) };
    for (const r of Object.values(dados.pedidos)) {
      out.pedidos++;
      if (r.liquidado) out.liquidados++;
      out.por_fonte[r.fonte] = (out.por_fonte[r.fonte] || 0) + 1;
      const mes = r.dia ? r.dia.slice(0, 7) : 'sem_dia';
      const m = out.por_mes[mes] = out.por_mes[mes] || { pedidos: 0, liquidados: 0, venda: 0, servicos: 0, tarifa_fixa: 0, coparticipacao: 0 };
      m.pedidos++;
      if (r.liquidado) m.liquidados++;
      for (const k of ['venda', 'servicos', 'tarifa_fixa', 'coparticipacao']) m[k] = cent(m[k] + (Number(r[k]) || 0));
    }
    return out;
  }

  return { guardar, guardarVarios, soltar, ler, registros, pedidos, cancelados, resumo, coletaDe, arquivo };
}

module.exports = { criarCofre, zeroSemProva, confirmado, registroDe, daApi, codigoLimpo, FONTES };
