// ════════════════════════════════════════════════════════════════════════════════════════
//  lib/imposto-cancelados.js — reaplicarImposto + varrerCancelados (25/08)
// ════════════════════════════════════════════════════════════════════════════════════════
//  As duas estavam escritas DUAS VEZES, byte a byte iguais entre
//  amb-checkout-offline/index.js e girassol-backup-offline/gbo-app.js. A única diferença
//  era a empresa padrão ('amb' × 'girassol') — agora vem por parâmetro, igual ao que a
//  lib/supabase.js fez no PR #188. São 120 linhas que deixam de existir em dobro.
//
//  ctx = { blingGet, readJson, log, garantirToken, garantirSitCancel, supaCfg,
//          path, CACHE_DIR, DEFAULT_ALIQ_BK, histCache }
//  (supaCfg vem de lib/supabase.js nos dois chamadores; a lib não o inventa)
//
//  A empresa é SEMPRE parâmetro explícito — sem padrão embutido, de propósito: um padrão
//  aqui dentro escolheria silenciosamente o Supabase de uma das empresas se o chamador
//  esquecesse de passar, e foi exatamente esse tipo de vazamento entre empresas que
//  apareceu no cache do catálogo em lib/custo.js.
// ════════════════════════════════════════════════════════════════════════════════════════

/* ⚠️ ESTADO POR EMPRESA. As duas funções tinham `let _reap` / `let _varre` no escopo do
   arquivo de cada empresa. Com uma variável só do módulo, AMB e Girassol dividiriam a
   mesma trava: reaplicar numa faria a outra responder "já rodando", e o painel de uma
   mostraria o progresso da outra. Não existia antes — é risco CRIADO pela extração, o
   mesmo do cache do catálogo em lib/custo.js e do _reapC/_varFor em lib/vendas-ops.js.
   O detector de órfãos do PR #190 apontou os 49 usos soltos aqui ANTES de eu abrir o PR. */
const _reapPorEmp  = new Map();
const _varrePorEmp = new Map();
const _reapVazio  = () => ({ rodando:false, meses:[], fila:[], mesAtual:null, linhas:0, atualizadas:0, erros:0, inicio:null, fim:null, msg:'' });
const _varreVazio = () => ({ rodando:false, dias:0, encontrados:0, apagados:0, erros:0, inicio:null, fim:null, situacoes:[], msg:'' });
function estadoReaplicarImposto(empresa) {
  const k = String(empresa || '?');
  if (!_reapPorEmp.has(k)) _reapPorEmp.set(k, _reapVazio());
  return _reapPorEmp.get(k);
}
function estadoVarrerCancelados(empresa) {
  const k = String(empresa || '?');
  if (!_varrePorEmp.has(k)) _varrePorEmp.set(k, _varreVazio());
  return _varrePorEmp.get(k);
}

async function reaplicarImposto(ctx, meses, empresa){
  if (!empresa) throw new Error('reaplicarImposto: empresa é obrigatória (ver o cabeçalho da lib)');
  const _k = String(empresa);
  let _reap = estadoReaplicarImposto(_k);
  const _setReap = (o) => { _reapPorEmp.set(_k, o); _reap = o; return o; };
  if (_reap.rodando) {
    /* Codex #498 (P1): salvar uma alíquota nova ENQUANTO a rodada anterior ainda busca ou
       grava perdia o segundo pedido em silêncio — o arquivo já tinha a config mais nova, mas
       o histórico persistido ficava preso na alíquota do primeiro save, sem erro nenhum, até
       alguém salvar de novo por acaso. Agora entra na fila da rodada em curso: ela reprocessa
       estes meses (com a config já atualizada, lida de novo por mês) assim que terminar os
       que já estava fazendo. */
    const novos = meses.filter(m => _reap.fila.indexOf(m) === -1);
    if (novos.length) { _reap.fila = _reap.fila.concat(novos); _reap.msg = 'na fila: ' + _reap.fila.join(', '); }
    return _reap;
  }
  const { url, key } = ctx.supaCfg(empresa);
  if (!url || !key) { _reap.msg = 'Supabase não configurado'; return _reap; }
  const H = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  const base = url.replace(/\/+$/, '') + '/rest/v1/vendas_historico';
  // lido POR MÊS (não uma vez só no início): com a fila, um mês pode ser processado depois de
  // um novo save ter mudado a config — ler uma vez só serviria a alíquota velha pro atrasado.
  const aliqDe = m => { const cfg = ctx.readJson(ctx.path.join(ctx.CACHE_DIR, '_config-fiscal.json'), { aliquotas: {} });
    const a = cfg.aliquotas && cfg.aliquotas[m];
    if (a != null && isFinite(Number(a)) && Number(a) > 0) return Number(a);   // 19/08: 0% salvo era campo em branco — cai no padrão
    return (ctx.DEFAULT_ALIQ_BK && ctx.DEFAULT_ALIQ_BK[m] != null) ? Number(ctx.DEFAULT_ALIQ_BK[m]) : null; };

  let I = null;   /* 01/01/2027: no Lucro Presumido, o % de cada venda (lib/checkout/imposto-da-venda) — lido de novo a cada mês da fila, como a alíquota */
  _setReap({ rodando:true, meses:meses.slice(), fila:[], mesAtual:null, linhas:0, atualizadas:0, erros:0,
            inicio:new Date().toISOString(), fim:null, msg:'' });
  console.log('[FISCAL] reaplicando imposto em: ' + meses.join(', '));
  try {
    let fila = meses.slice();
    while (fila.length) {
      const mes = fila.shift();
      if (_reap.meses.indexOf(mes) === -1) _reap.meses.push(mes);
      _reap.mesAtual = mes;
      const aq = aliqDe(mes); I = require('./checkout/imposto-da-venda').criar(ctx.CACHE_DIR);
      if (aq == null && !I.da(mes + '-01')) { console.log('[FISCAL] ' + mes + ': sem alíquota — pulando'); }
      else {
      const ini = mes + '-01';
      const d2 = new Date(Number(mes.slice(0,4)), Number(mes.slice(5,7)), 0);
      const fim = mes + '-' + String(d2.getDate()).padStart(2,'0');
      let off = 0;
      while (off < 200000) {
        const rq = await fetch(base + '?empresa=' + require('./vendas-fora-da-conta').comDevolvidas(empresa) + '&data_venda=gte.' + ini + '&data_venda=lte.' + fim +   /* 31/12: com as devolvidas da Shopee, que o DRE ainda lê */
          '&select=id,numero_pedido,data_venda,uf,valor_nota,imposto,margem&order=data_venda.asc,numero_pedido.asc,sku.asc&limit=500&offset=' + off, { headers: H });
        if (!rq.ok) { _reap.erros++; break; }
        const ln = await rq.json().catch(() => []);
        if (!Array.isArray(ln) || !ln.length) break;
        _reap.linhas += ln.length;
        const mudar = [];
        for (const l of ln) {
          const vn = Number(l.valor_nota) || 0, im0 = Number(l.imposto) || 0;
          if (!(vn > 0)) continue;
          const iv = I.da(String(l.data_venda || '').slice(0, 10), l.uf, l.numero_pedido), pct = iv ? iv.pct : aq;
          if (pct == null) continue;
          const novo = Math.round(vn * pct / 100 * 100) / 100;
          if (Math.abs(novo - im0) <= 0.005) continue;
          const mg = (l.margem == null) ? null : Math.round((Number(l.margem) - (novo - im0)) * 100) / 100;
          mudar.push({ id: l.id, imposto: novo, margem: mg });
        }
        // grava em paralelo, de 8 em 8 (PATCH por linha; o Supabase aguenta bem)
        for (let i = 0; i < mudar.length; i += 8) {
          const lote = mudar.slice(i, i + 8);
          await Promise.all(lote.map(async x => {
            try {
              const corpo = (x.margem == null) ? { imposto: x.imposto } : { imposto: x.imposto, margem: x.margem };
              const rp = await fetch(base + '?id=eq.' + x.id, { method: 'PATCH', headers: H, body: JSON.stringify(corpo) });
              if (rp.ok) _reap.atualizadas++; else _reap.erros++;
            } catch (e) { _reap.erros++; }
          }));
        }
        if (ln.length < 500) break;
        off += 500;
      }
      console.log('[FISCAL] ' + mes + ' (' + (I.da(mes + '-01') ? 'Lucro Presumido, pelo estado' : 'alíquota ' + aq + '%') + '): ' + _reap.atualizadas + ' linha(s) atualizadas até agora');
      }
      if (!fila.length && _reap.fila.length) {
        fila = _reap.fila.splice(0);
        console.log('[FISCAL] fila recebida durante a rodada — retomando: ' + fila.join(', '));
      }
    }
    // o agregado do Mês/Ano tem que refletir na hora
    try { for (const k of Object.keys(ctx.histCache)) delete ctx.histCache[k]; } catch (e) {}
    _reap.msg = 'concluído';
  } catch (e) { _reap.msg = 'erro: ' + (e.message || e); _reap.erros++; }
  _reap.rodando = false; _reap.fim = new Date().toISOString(); _reap.mesAtual = null;
  console.log('[FISCAL] reaplicar imposto CONCLUÍDO — ' + _reap.atualizadas + ' linha(s) de ' + _reap.linhas + ' | erros: ' + _reap.erros);
  return _reap;
}

// 13/09 - O CONTADOR DE APAGADOS SEMPRE DEU ZERO. As duas limpezas do ano fecharam com
// apagados:0 e erros:0 (bom demais pra ser verdade) porque o codigo lia o lado errado do
// Content-Range: num DELETE com count=exact o PostgREST poe o total DEPOIS da barra, e a
// leitura pegava o pedaco antes dela (um asterisco, que vira NaN e soma zero). Ou seja,
// mesmo apagando linhas o relatorio dizia zero e nao dava pra saber se a limpeza do
// historico funcionou. Le os dois formatos e devolve zero so quando nao ha cabecalho.
function _apagadosDoCabecalho(cr) {
  const txt = String(cr || '').trim();
  if (!txt) return 0;
  const depois = txt.split('/')[1];
  const n = Number(depois);
  return isFinite(n) ? n : 0;
}

async function varrerCancelados(ctx, dias, empresa) {
  if (!empresa) throw new Error('varrerCancelados: empresa é obrigatória (ver o cabeçalho da lib)');
  const _kv = String(empresa);
  let _varre = estadoVarrerCancelados(_kv);
  const _setVarre = (o) => { _varrePorEmp.set(_kv, o); _varre = o; return o; };
  if (_varre.rodando) return _varre;
  dias = Math.min(400, Math.max(1, Number(dias) || 45));
  // 04/08 CONSERTO: 'dorme' nunca existiu neste escopo (o base exporta 'sleep'). Toda vez que uma
  // pagina do Bling voltava CHEIA (100 itens) o await abaixo estourava ReferenceError, caia no catch
  // la embaixo e a varredura morria calada com encontrados=0 — parecia "nao tem cancelado nenhum".
  const dorme = ms => new Promise(r => setTimeout(r, ms));
  const bg = async pth => { for (let t = 0; t < 4; t++) { const r = await ctx.blingGet(pth); if (r.ok || r.status === 404) return r; await dorme(1400 + t * 600); } return await ctx.blingGet(pth); };

  /* Codex #391 (P2, segunda leitura): sc.ids vazio não era o único jeito de abortar ANTES
     da Shopee — token vencido em garantirToken() (ou o próprio garantirSitCancel) lançava
     e matava a função inteira antes mesmo de _setVarre rodar, então nem o aviso sobrevivia.
     Com os dois num try próprio, Bling fora do ar vira aviso — a fase Shopee roda igual. */
  let sc = { ids: [], nomes: [], erro: null };
  let avisoBling = null;
  try {
    await ctx.garantirToken();
    sc = await ctx.garantirSitCancel(bg);
  } catch (e) {
    avisoBling = 'não consegui consultar o Bling (' + String(e.message || e).slice(0, 120) + ') — vale o que vier da Shopee';
  }
  _setVarre({ rodando:true, dias, encontrados:0, apagados:0, erros:0, inicio:new Date().toISOString(), fim:null,
             situacoes: sc.nomes.slice(), msg: sc.ids.length ? '' : ('sem IDs de cancelamento: ' + (sc.erro || avisoBling || '?')) });
  if (avisoBling) _varre.aviso_bling = avisoBling;
  /* Codex #391: sem situação de cancelamento descoberta no Bling (ou com o Bling fora do
     ar), a função voltava ANTES de perguntar à Shopee — ou seja, a fonte da verdade só era
     consultada quando o espelho já tinha achado algo. Agora segue: o bloco do Bling é
     pulado e o da Shopee roda do mesmo jeito. */
  const semSituacaoBling = !sc.ids.length;

  const hoje = new Date();
  const ate = hoje.toISOString().slice(0, 10);
  const de = new Date(hoje.getTime() - dias * 86400000).toISOString().slice(0, 10);
  const nums = new Set();
  try {
    for (const sid of (semSituacaoBling ? [] : sc.ids)) {
      for (let pag = 1; pag <= 60; pag++) {
        const r = await bg('/pedidos/vendas?idsSituacoes=' + sid + '&dataInicial=' + de + '&dataFinal=' + ate + '&limite=100&pagina=' + pag);
        const lista = (r.ok && r.data && r.data.data) || [];
        if (!lista.length) break;
        for (const p of lista) { const n = String(p.numero || '').trim(); if (n) nums.add(n); }
        if (lista.length < 100) break;
        await dorme(420);
      }
    }
    _varre.encontrados = nums.size;

    /* 13/09 — A SHOPEE É A FONTE DA VERDADE DO CANCELAMENTO. Até aqui a varredura olhava
       só a situação no BLING, que é espelho: se a integração não descer o cancelamento, a
       venda fantasma segue contando faturamento e IMPOSTO (foi o caso do 4645, que só
       apareceu porque o Bling por acaso acompanhou). Agora perguntamos direto ao
       marketplace quais pedidos ele cancelou no período, e o resultado SOMA ao do Bling —
       nenhuma fonte sozinha decide. Serviço fora do ar não derruba a varredura: o que veio
       do Bling continua valendo, e a contagem separada diz o que cada lado trouxe. */
    _varre.do_bling = nums.size;
    _varre.da_shopee = 0;
    const snsForaDoIndice = [];
    if (typeof ctx.canceladosNoMarketplace === 'function') {
      /* PR #392 (Codex, P2): o cliente do sync tinha um teto de 60 dias por chamada — era
         o serviço externo, não esta lib, quem impunha isso, e por isso a varredura avisava
         quando `dias` (pode chegar a 400 pela rota manual) passava de 60. O serviço foi
         ajustado em par com o cliente (fatia de 15 em 15 dias e pagina por dentro; o que
         chega aqui já é a lista completa do período pedido), então o teto do cliente
         (Math.min(400, ...), linha acima) voltou a ser a única fronteira real — não sobrou
         excedente pra avisar. */
      try {
        let snsCancelados = await ctx.canceladosNoMarketplace(dias);
        /* 17/12/2026 (auditoria do Codex A266): lista da Shopee INCOMPLETA (trechos sem cobertura) — os cancelamentos que
           vieram valem; cada trecho que faltou é refeito UMA vez, só ele; o que continuar sem cobertura fica registrado
           (a janela não é dada como coberta) e volta na próxima varredura */
        const faltam = Array.isArray(snsCancelados && snsCancelados.incompleto) ? snsCancelados.incompleto.slice() : [];
        if (faltam.length) {
          const uniao = new Set((snsCancelados || []).map(String));
          const aindaFaltam = [];
          for (const t of faltam.slice(0, 10)) {
            try {
              const r2 = (t && t.ini && t.fim) ? await ctx.canceladosNoMarketplace(dias, { ini: t.ini, fim: t.fim }) : null;
              if (!r2) { aindaFaltam.push(t); continue; }
              for (const sn of r2) uniao.add(String(sn));
              if (r2.incompleto && r2.incompleto.length) aindaFaltam.push(...r2.incompleto);
            } catch (e) { aindaFaltam.push(Object.assign({}, t, { motivo: 'refazer falhou: ' + String(e.message || e).slice(0, 80) })); }
          }
          aindaFaltam.push(...faltam.slice(10));
          snsCancelados = [...uniao];
          _varre.trechos_refeitos = Math.min(faltam.length, 10);
          if (aindaFaltam.length) {
            _varre.cobertura_shopee = 'incompleta';
            _varre.trechos_sem_cobertura = aindaFaltam.map(t => ({ de: t && t.de, ate: t && t.ate, motivo: t && t.motivo }));
            _varre.aviso_shopee = 'lista da Shopee INCOMPLETA em ' + aindaFaltam.length + ' trecho(s) — os cancelamentos que vieram foram aplicados; a próxima varredura refaz o resto';
          }
        }
        const porSn = ctx.indicePorNumeroLoja ? ctx.indicePorNumeroLoja() : null;
        for (const sn of (snsCancelados || [])) {
          if (String(sn).startsWith('__')) continue;
          _varre.da_shopee++;   /* Codex #391: conta TODA cancelada que a Shopee reportou — o
                                   contador serve pra comparar as fontes, e só contar o que o
                                   Bling não tinha escondia justamente a divergência */
          const snTrim = String(sn).trim();
          /* Codex #391 (2ª leitura, P1): tombstone persistente por numero_loja. Sem isso, um
             backfill (manual, noturno ou do ano) reconstrói o período direto do Bling e só
             exclui pela situação DELE (lib/bling: `_sitCancel.ids`) — se o Bling não
             acompanhou o cancelamento, a venda fantasma reaparece, inclusive fora da janela
             de 45 dias que esta varredura cobre. */
          if (ctx.marcarCanceladoMkt) { try { ctx.marcarCanceladoMkt(snTrim); } catch (e) {} }
          /* Codex #391 (2ª leitura, P1): `_vendas_dia.json` pode ter MAIS DE UM pedido do
             Bling com o mesmo numero_loja (duplicata — o próprio lib/bling-duplicatas.js
             existe pra caçar esse caso). Um mapa escalar mantinha só o último e deixava o(s)
             outro(s) ativo(s), contando faturamento e imposto. Agora o índice devolve todas
             as ocorrências e marcamos cada uma. */
          const grupo = porSn && porSn[snTrim];
          if (grupo && grupo.length) {
            for (const v of grupo) {
              if (!v.cancelado_mkt) v.cancelado_mkt = 1;
              /* Codex #391: a situação já vinha preenchida ('Atendido'), então o || nunca
                 trocava e a linha seguia com status velho — cancelamento é mais recente. */
              v.situacao = 'Cancelado na Shopee';
              v.escrow_final = 1;                    /* cancelado não gera escrow: sai da fila */
              const n = String(v.numero || '').trim();
              if (n) nums.add(n);
            }
          } else {
            /* Codex #391 (P1): o índice só guarda a janela recente (hoje-3..hoje+1), então
               cancelamento de 7 a 45 dias atrás não estava lá e ficava sem tratamento. O
               histórico, sim, guarda o numero_loja — a limpeza abaixo apaga por ele. */
            snsForaDoIndice.push(snTrim);
          }
        }
        if (ctx.gravarIndice) ctx.gravarIndice(porSn);   /* o mapa carrega o objeto do arquivo — grava as marcas */
      } catch (e) {
        _varre.aviso_shopee = 'não consegui consultar a Shopee (' + String(e.message || e).slice(0, 120) + ') — vale o que veio do Bling';
      }
    }
    /* 25/12/2026 — O MAGALU, a 3ª fonte. Mesma regra da Shopee: quem diz que cancelou é o marketplace. A lista é a de
       TODOS os cancelados guardados (não só os `dias`): é o que tira do histórico os que já tinham entrado. A linha é apagada
       pelo nº do pedido na loja, só no canal do Magalu; ler falhou é aviso, nunca "nenhum cancelado". */
    const doMagalu = [];
    _varre.do_magalu = 0;
    if (typeof ctx.canceladosNoMagalu === 'function') {
      try {
        const m = await ctx.canceladosNoMagalu();
        if (m.avisos && m.avisos.length) _varre.aviso_magalu = m.avisos.join('; ');
        if (m.numeros.length) {
          if (ctx.marcarCanceladosMkt) ctx.marcarCanceladosMkt(m.numeros, 'magalu');
          const porCod = ctx.indicePorNumeroLoja ? ctx.indicePorNumeroLoja() : null;
          for (const cod of m.numeros) {
            if (/^\d+$/.test(cod)) _varre.do_magalu++;   /* o pedido conta uma vez; o LU- e o UUID são outros números do mesmo */
            doMagalu.push(cod);
            for (const v of ((porCod && porCod[cod]) || [])) {
              if (require('./magalu-cancelados').deOutroCanal(v)) continue;
              v.cancelado_mkt = v.cancelado_mkt || 1; v.situacao = 'Cancelado no Magalu';
            }
          }
          if (ctx.gravarIndice) ctx.gravarIndice(porCod);
        }
      } catch (e) { _varre.aviso_magalu = 'não consegui ler os cancelados do Magalu (' + String((e && e.message) || e).slice(0, 120) + ')'; }
    }
    _varre.encontrados = nums.size;
    console.log('[CANCEL] ' + nums.size + ' pedido(s) cancelado(s) no Bling nos últimos ' + dias + ' dias');

    if (nums.size) {
      const { url, key } = ctx.supaCfg(empresa);
      if (url && key) {
        const H = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'count=exact' };
        const base = url.replace(/\/+$/, '') + '/rest/v1/vendas_historico';
        const arr = Array.from(nums);
        for (let i = 0; i < arr.length; i += 80) {
          const lote = arr.slice(i, i + 80).map(x => '"' + x + '"').join(',');
          try {
            const rd = await fetch(base + '?empresa=eq.' + empresa + '&numero_pedido=in.(' + encodeURIComponent(lote) + ')', { method: 'DELETE', headers: H });
            if (rd.ok) { _varre.apagados += _apagadosDoCabecalho(rd.headers.get('content-range')); }
            else _varre.erros++;
          } catch (e) { _varre.erros++; }
        }
      }
      try { for (const k of Object.keys(ctx.histCache)) delete ctx.histCache[k]; } catch (e) {}
    }
    /* Codex #391 (P1): cancelada que a Shopee reportou e o índice já não tem (fora da
       janela recente) some do histórico pelo numero_loja, que a tabela guarda — sem isso a
       cobertura de 45 dias que a rota anuncia seria mentira. */
    /* do Magalu: o número só de dígitos, no canal dele; o UUID e o LU- só o Magalu usa, e a venda gravada por eles pode ter ficado com o canal
       adivinhado errado (inferir-canal: hífen = "amazon"), então valem em qualquer canal (Codex #1889) */
    const soDigitos = (x) => /^\d+$/.test(x), listas = [[snsForaDoIndice, '', false], [doMagalu.filter(soDigitos), '&canal=eq.magalu', true], [doMagalu.filter((x) => !soDigitos(x)), '', true]];
    for (const [lista, soCanal, magalu] of listas) {
      if (!lista.length) continue;
      const { url, key } = ctx.supaCfg(empresa);
      if (url && key) {
        const H = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'count=exact' };
        const base = url.replace(/\/+$/, '') + '/rest/v1/vendas_historico';
        for (let i = 0; i < lista.length; i += 80) {
          const lote = lista.slice(i, i + 80).map(x => '"' + x + '"').join(',');
          try {
            const rd = await fetch(base + '?empresa=eq.' + empresa + soCanal + '&numero_loja=in.(' + encodeURIComponent(lote) + ')', { method: 'DELETE', headers: H });
            if (rd.ok) { const n = _apagadosDoCabecalho(rd.headers.get('content-range')); _varre.apagados += n; if (magalu) _varre.apagados_magalu = (_varre.apagados_magalu || 0) + n; }
            else _varre.erros++;
          } catch (e) { _varre.erros++; }
        }
        if (!magalu) _varre.fora_do_indice = lista.length;
        try { for (const k of Object.keys(ctx.histCache)) delete ctx.histCache[k]; } catch (e) {}
      }
    }
    _varre.msg = _varre.cobertura_shopee === 'incompleta' ? 'concluído — Shopee INCOMPLETA (ver trechos_sem_cobertura)' : 'concluído';
  } catch (e) { _varre.msg = 'erro: ' + (e.message || e); _varre.erros++; }
  _varre.rodando = false; _varre.fim = new Date().toISOString();
  console.log('[CANCEL] varredura concluída — ' + _varre.encontrados + ' cancelado(s), linhas removidas do histórico | erros: ' + _varre.erros);
  return _varre;
}

module.exports = { reaplicarImposto, varrerCancelados,
                   estadoReaplicarImposto, estadoVarrerCancelados };
