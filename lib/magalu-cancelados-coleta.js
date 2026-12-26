'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   A COLETA DOS CANCELADOS DO MAGALU (30/08; saiu do magalu-oauth/index.js em 26/12/2026 pra tratar as fichas A165, A166 e A167 da auditoria do Codex)

   Todo dia pergunta ao Magalu os pedidos cancelados e os guarda em <pasta>/cancelados-<empresa>.json. É o arquivo que o card do dashboard lê e que tira a
   venda cancelada do histórico e do DRE. O histórico guardado é MAIOR que a janela de cada coleta (120 dias por dia, o ano uma vez): perdeu, não volta sozinho.
     · A165: o erro ao LER o arquivo não é "arquivo novo". Antes, uma falha de disco no começo e a coleta regravava só o que viu na janela, apagando o resto.
       Agora: não leu, não coleta e não grava. O arquivo ESTRAGADO (abre, mas não é o nosso) é guardado ao lado (`.ilegivel-…`) e começa outro; sem a marca
       do ano, a coleta do dia seguinte refaz o ano inteiro (faltaOAno).
     · A166: a rotina do serviço, a noturna da loja e a rota manual podem disparar juntas; cada uma lia, demorava minutos e regravava por cima da outra. Agora
       é uma por vez em cada empresa: a segunda espera a primeira e lê o que ela gravou.
     · A167: a consulta pendurada segurava a loja seguinte e a noturna. Agora cada pedido tem 30 s (com o corpo) e a coleta inteira, 10 min. O que já tinha
       sido visto é guardado, e a coleta sai como falha: `ok_em` não anda.
   Multiempresa: a empresa é parâmetro; a pasta, o login e a rede vêm de quem chama.
     criar({ pasta: () => dir, token: async (emp) => …, fetch, agora? }) → { coletar(emp, dias, { seller }), faltaOAno(emp), ler(emp) }
     coletar → { ok, empresa, dias, paginas, vistos, novos, de_outra_loja, truncou, guardados, erro } — empresa sem login ou login pendurado rejeita, como antes
     ler → { estado: 'ok' | 'novo' | 'estragado' | 'sem_leitura', g, erro? }
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs'), path = require('path');
const CANC = require('./magalu-cancelados');
const PRAZO_MS = 30000, TOTAL_MS = 10 * 60000, VOLTAS = 40, POR_PAGINA = 50;

/* a promessa, ou o erro quando passa do prazo (o relógio não fica ligado depois) */
function comPrazo(p, ms, msg) {
  let t; const relogio = new Promise((_, nao) => { t = setTimeout(() => nao(new Error(msg)), ms); });
  return Promise.race([p, relogio]).finally(() => clearTimeout(t));
}

function criar({ pasta, token, fetch: busca, agora: rel }) {
  const agora = rel || (() => Date.now()), arquivo = (emp) => path.join(pasta(), 'cancelados-' + emp + '.json'), fila = new Map();
  const vazio = () => ({ pedidos: {}, atualizado: null, ok_em: null });

  function ler(emp) {
    let cru; try { cru = fs.readFileSync(arquivo(emp), 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { estado: 'novo', g: vazio() } : { estado: 'sem_leitura', g: null, erro: String((e && (e.code || e.message)) || e).slice(0, 60) }; }
    try { const g = JSON.parse(cru); if (g && typeof g === 'object' && g.pedidos && typeof g.pedidos === 'object' && !Array.isArray(g.pedidos)) return { estado: 'ok', g }; } catch (e) { /* estragado */ }
    return { estado: 'estragado', g: null, erro: 'o conteúdo não é o esperado' };
  }
  /* falta quando nenhuma volta do ano terminou bem; sem conseguir ler também falta (a coleta é quem diz o motivo) */
  const faltaOAno = (emp) => { const l = ler(String(emp || '').toLowerCase().trim()); return !(l.estado === 'ok' && l.g.ano_em); };

  async function umaColeta(emp, dias, seller) {
    const total = Math.min(365, Math.max(1, Number(dias) || 90)), nada = (erro) => ({ ok: false, empresa: emp, dias: total, paginas: 0, vistos: 0, novos: 0, de_outra_loja: 0, truncou: false, guardados: null, erro });
    const l = ler(emp); let g = l.g;
    if (l.estado === 'sem_leitura') return nada('não consegui ler os cancelados já guardados (' + l.erro + '): não mexi neles');
    if (l.estado === 'estragado') {
      const ao_lado = arquivo(emp) + '.ilegivel-' + new Date(agora()).toISOString().replace(/[:.]/g, '-');
      try { fs.renameSync(arquivo(emp), ao_lado); } catch (e) { return nada('os cancelados guardados estão estragados e não consegui separar o arquivo: não mexi nele'); }
      console.error('[magalu-cancelados] ' + emp + ': o arquivo guardado estava estragado; ficou em ' + path.basename(ao_lado) + ' e comecei outro (o ano é refeito na próxima coleta diária)');
      g = vazio();
    }
    const filtroSeller = String(seller || '').trim().toLowerCase(), comeco = agora();
    const H = { Authorization: 'Bearer ' + await comPrazo(Promise.resolve(token(emp)), PRAZO_MS, 'o login do Magalu não respondeu em ' + PRAZO_MS / 1000 + ' s'), Accept: 'application/json' };
    const desdeISO = new Date(agora() - total * 86400000).toISOString();
    let vistos = 0, novos = 0, deOutra = 0, paginas = 0, erro = null, truncou = false, recusas = 0, respondeu = false;
    for (const status of ['cancelled', 'canceled']) {
      let offset = 0;
      for (let volta = 0; volta < VOLTAS; volta++) {
        if (agora() - comeco > TOTAL_MS) { erro = 'a coleta passou de ' + TOTAL_MS / 60000 + ' min e parou na página ' + (paginas + 1); break; }
        let r = null, d = null;
        try {
          [r, d] = await comPrazo((async () => {
            const x = await busca('https://api.magalu.com/seller/v1/orders?_limit=' + POR_PAGINA + '&_offset=' + offset + '&status=' + encodeURIComponent(status) + '&updated_at__gte=' + encodeURIComponent(desdeISO), { headers: H, signal: AbortSignal.timeout(PRAZO_MS) });
            /* 25/12/2026 (Codex #1862): resposta 200 que não abre, ou sem a lista, é ERRO — virava "página vazia" e a volta do ano
               ficava dada como feita sem ter visto nada */
            let corpo = null; if (x.ok) { try { corpo = await x.json(); } catch (e) { corpo = null; } }
            return [x, corpo];
          })(), PRAZO_MS, 'o Magalu não respondeu em ' + PRAZO_MS / 1000 + ' s');
        } catch (e) { erro = String((e && e.message) || e).slice(0, 140); break; }
        if (!r.ok) { if (r.status === 400 || r.status === 422) { recusas++; break; } erro = 'HTTP ' + r.status; break; }
        const lista = Array.isArray(d) ? d : (d && [d.results, d.data, d.orders].find(Array.isArray));
        if (!lista) { erro = 'a API respondeu sem a lista de pedidos'; break; }
        if (!lista.length) break;
        paginas++;
        respondeu = true;
        for (const ped of lista) {
          vistos++;
          const resumo = CANC.resumirPedido(ped);
          if (!resumo || !resumo.code) continue;
          if (filtroSeller && String(resumo.seller || '').toLowerCase() !== filtroSeller) { deOutra++; continue; }
          if (!g.pedidos[resumo.code]) novos++;
          g.pedidos[resumo.code] = resumo;
        }
        if (lista.length < POR_PAGINA) break;
        /* estourar as 40 voltas com página pendente é varredura TRUNCADA — quem lê precisa saber, senão o período aparece como coberto sem ter sido. */
        if (volta === VOLTAS - 1) truncou = true;
        offset += POR_PAGINA;
        await new Promise((s) => setTimeout(s, 250));
      }
      if (erro) break;
    }
    /* Codex #305: os DOIS status recusados com 400/422 (ex.: a API mudou o filtro de data) não é "não há cancelados" — é a consulta que foi rejeitada.
       Marcar ok_em aí faria o dashboard mostrar zero com cara de número bom, que é o silêncio que este trabalho todo veio matar. */
    if (!erro && !respondeu && recusas >= 2) erro = 'a API recusou a consulta nos dois status (400/422) — filtro pode ter mudado';
    g.atualizado = new Date(agora()).toISOString();
    if (!erro) { g.ok_em = g.atualizado; g.varreu_dias = total; g.truncou_paginas = truncou; if (total >= 365 && !truncou) g.ano_em = g.atualizado; }
    /* Codex #305 r2: falha ao GRAVAR era engolida e a coleta se dizia bem-sucedida — o cache ficava velho e o dashboard mostrava número antigo achando que
       era o de hoje. */
    let erroGravacao = null;
    try { require('./escrita-atomica').gravarAtomico(arquivo(emp), JSON.stringify(g, null, 2)); }
    catch (e) { erroGravacao = 'não deu pra gravar o cache: ' + String(e.message || e).slice(0, 120); }
    const falhou = erro || erroGravacao;
    return { ok: !falhou, empresa: emp, dias: total, paginas, vistos, novos, de_outra_loja: deOutra, truncou, guardados: Object.keys(g.pedidos).length, erro: falhou || null };
  }

  /* uma por vez em cada empresa; a que falhou não trava a seguinte */
  function coletar(emp, dias, seller) {
    const eu = (fila.get(emp) || Promise.resolve()).catch(() => {}).then(() => umaColeta(emp, dias, seller));
    fila.set(emp, eu); const solta = () => { if (fila.get(emp) === eu) fila.delete(emp); }; eu.then(solta, solta);
    return eu;
  }
  return { coletar, faltaOAno, ler };
}
module.exports = { criar, PRAZO_MS, TOTAL_MS };
