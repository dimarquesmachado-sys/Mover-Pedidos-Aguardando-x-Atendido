'use strict';
/* ───────────────────────────────────────────────────────────────────────────
   📋 AS TAREFAS DO ESTOQUISTA — as rotas (passo 8 do WMS, 11/12/2026; docs/NORTE-WMS.md). Uma FILA ÚNICA (lib/galpao-tarefas):
   as que o ADMIN cria (🔴 🟡 🟢, a posição, o produto e pra quem, se quiser) e as que o SISTEMA gera sozinho a qualquer hora, só
   🟡 e 🟢 (e a 🔴 da reposição urgente), montadas aqui a cada consulta do que a contagem e a separação desta empresa dizem AGORA:
     🟡 recontar  — a posição dada como "não tem aqui" na separação que ninguém recontou (lib/galpao-separacao › recontarAbertos);
                    a separação não tira de lá até alguém contar. Some quando alguém conta o produto nela.
     🟢 master    — a posição com produto contado sem a resposta "Caixa master fechada?" (a 🗃️ Caixa master pendente). Some
                    quando todos dela têm a resposta.
     🟢 etiquetar — (v153, no lugar do "medir": o 🏷️ Etiquetar pede a 📏 e as peças que faltam) a posição com caixa master SEM
                    código (o dono: "Sempre q tiver cxa master etiquetar. De tamanho igual ou não"; as já contadas, pra depois do
                    inventário). Abre a posição no 📍 Mapeamento; some quando todas dela ganharem código.
     🔴/🟡 repor — (18/12, passo 8b1d2b do docs/NORTE-ESTOQUE-INTELIGENTE.md) a casa do produto que precisa de caixa da reserva (a conta
                    do ⬇️ Reposição — `o.reposicao`, a mesma do GET /localizacao-reposicao): 🔴 a urgente (os pedidos de agora precisam
                    de mais do que a casa tem — D20), 🟡 a casa abaixo do mínimo. Abre a tela ⬇️ Reposição no produto; some quando a casa
                    fica coberta (a caixa aberta nela). A que precisa mas não tem caixa pra descer não vira tarefa (a tela diz).
                    Ela não tem data própria: nasce quando a lista a vê (lib/galpao-tarefas › NASCE_NA_LISTA — o Codex, #1396). A
                    conta que veio pela metade (um aviso dela: o giro de uma empresa, a fila do checkout, as medidas) mostra o que
                    deu e o aviso, mas não diz que a que falta foi feita (a pega dela fica).
     🟢 juntar    — (18/12, passo 8b2b2) a juntada que libera espaço (a conta do 🧩 juntar — `o.juntar`, a do GET /localizacao-juntar,
                    guardada por 2 minutos): a peça solta fora da casa vai pra casa, as caixas da reserva mal usada vão pra outra
                    posição do produto. Uma por posição de origem. Abre a posição no 📍 Mapeamento (o ➡️ Mover leva). Sem data
                    própria, como a reposição; a conta guardada diz de quando é (`calculado_em`: a leitura DAS JUNTADAS vale dessa
                    hora — `lidos.jt`; as outras fontes ficam na hora da lista). A conta pela metade (as casas de uma empresa, as
                    medidas): o aviso, sem dar a que falta por feita.
     🟢 troca     — (19/12, passo 8b3c do norte do estoque) a 🔁 troca de lugar da semana (a lista do sábado de madrugada — `o.trocas`,
                    lib/galpao-troca), no estado de agora: os dois por trocar, ou o que falta (quem sobe subir / quem desce descer).
                    Abre no 📍 Mapeamento a posição de onde sai o que falta levar (o ➡️ Mover leva). Quando quem desce chega e quem
                    sobe sai, o lançamento que terminou grava a casa nova dele e ela some (a casa fixada; e a troca que mudou por outro
                    caminho também some — o 🏠 Casas segue). Tem data: a da lista.
     🟡/🟢 contar — (19/12, passo 8b4b do norte do estoque) a 🔢 contagem cíclica (`o.ciclica` — lib/galpao-ciclica): a posição pra
                    contar de novo — 🟡 a que a última recontagem mudou o número (de novo uma semana depois), 🟢 a de rotina pela classe
                    (D9: A 30 dias, B 60, C 90) e a quase vazia (contar é rápido). No máximo 10 ao mesmo tempo (D21): contou uma, entra a
                    próxima. A posição que já tem o recontar fica de fora (uma tarefa por posição). Abre a posição no 📍 Mapeamento (a ✏️
                    contagem de sempre); some quando a posição é contada. Sem data própria: nasce quando a lista a vê.
     🟢 medir     — (01/01/2027; o dono: "manda medir novamente. Coloca na rotina de tarefas dos funcionários") a peça solta que passa do VOLUME da
                    posição pela medida do Bling (a da embalagem de envio — `o.medir`, lib/galpao-medida-peca). Uma por produto, na posição onde a
                    conta mais erra, as piores primeiro, no máximo MAX_MEDIR ao mesmo tempo (D21: a fila não enterra o resto). Abre a posição no
                    📍 Mapeamento, com o quadro 📏 no produto; some quando a medida é gravada. Sem data própria: nasce quando a lista a vê.
     🟢 caixas    — (01/01/2027) a posição com mais caixas fechadas do que cabem no espaço dela (`o.conferirCaixas`, lib/galpao-caixas-conferir): o "10" do
                    pacote virou "10 peças por caixa". Uma por posição, no máximo MAX_CONFERIR; some com o nº de caixas acertado, ou com o "está certo".
   (A área de defeito fica fora, como nas telas delas.) A fonte que não lê NUNCA some calada: a resposta leva o aviso.
   Rotas (com a sessão do checkout):
     GET  <prefixo>/galpao-tarefas             { ok, tarefas:[…], novas, visto_em, eu, admin, avisos:[…], feitas?:[…] (admin, ?feitas=1) }
     POST <prefixo>/galpao-tarefas-criar       SÓ ADMIN { titulo, prioridade, posicao?, sku?, para?, envio? } → { ok, tarefa, repetido? }
                                               (`envio`, Codex — revisão de 11/12: o mesmo de novo devolve a tarefa que ele criou)
     POST <prefixo>/galpao-tarefas-pegar       { id } → { ok, tarefa } | 409 (está com outro)
     POST <prefixo>/galpao-tarefas-soltar      { id } → { ok, tarefa } | 403 (está com outro; o admin solta qualquer uma)
     POST <prefixo>/galpao-tarefas-feito       { id, bipe? } → { ok, tarefa } — a do admin; com posição, o BIPE da etiqueta dela
     POST <prefixo>/galpao-tarefas-cancelar    SÓ ADMIN { id } → { ok, tarefa }
     POST <prefixo>/galpao-tarefas-visto       → { ok, visto_em } (abriu a lista: o sinal do botão apaga)
   ─────────────────────────────────────────────────────────────────────────── */
const path = require('path');
const G = require('../galpao-enderecos');
const GT = require('../galpao-tarefas');
const GCIC = require('../galpao-ciclica');   /* (19/12, 8b4b/8b4c: o porquê da 🔢 contagem, o mesmo texto da ⬇️ reposição) */
const { criar: criarEstoque } = require('../galpao-estoque');
const { criar: criarListas } = require('../galpao-separacao');

const MAX_MEDIR = 10, MAX_CONFERIR = 10;
function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'souAdmin', 'CACHE_DIR']) if (!o || !o[n]) throw new Error('rotas-galpao-tarefas: falta ' + n);
  const { prefixo, json, readBody, validarSessao, souAdmin, CACHE_DIR } = o;
  const agora = o.agora || (() => Date.now());
  /* a área de defeito é a da planta do galpão (a mesma das telas; o.ehDefeito só nos testes) */
  const ehDefeito = typeof o.ehDefeito === 'function' ? o.ehDefeito : require('../galpao-planta').ehDefeito;
  /* as desta empresa, sobre a contagem e as listas dela — abertas na 1ª requisição (montar a rota não mexe em disco) */
  let _tarefas = null, _estoque = null, _listas = null;
  const tarefas = () => _tarefas || (_tarefas = GT.criar({ arquivo: GT.arquivo(CACHE_DIR), agora }));
  const estoque = () => _estoque || (_estoque = criarEstoque({ arquivo: path.join(CACHE_DIR, 'galpao-estoque.json') }));
  const listas = () => _listas || (_listas = criarListas({ arquivo: path.join(CACHE_DIR, 'galpao-separacao.json'), estoque: estoque(), ehDefeito }));
  const ROTAS = [prefixo + '/galpao-tarefas', prefixo + '/galpao-tarefas-criar', prefixo + '/galpao-tarefas-pegar', prefixo + '/galpao-tarefas-soltar',
    prefixo + '/galpao-tarefas-feito', prefixo + '/galpao-tarefas-cancelar', prefixo + '/galpao-tarefas-visto'];

  /* a etiqueta (ou o código digitado) → o código da posição no cadastro | { erro, st } */
  function posicao(cod) {
    const b = G.buscar(String(cod == null ? '' : cod).trim());
    if (!b.ok) return { erro: b.erro, st: /inválido/.test(b.erro || '') ? 400 : 500 };
    if (!b.endereco) return { erro: (b.codigo || cod) + ' não está cadastrado', st: 400 };
    return { codigo: b.endereco.codigo };
  }
  const defeito = (end) => { try { return ehDefeito(end) === true; } catch (e) { return false; } };
  const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

  /* as do SISTEMA de agora → { itens, avisos, fontes, lido_em, lidos } (cada fonte que não lê vira um aviso — nunca "nenhuma tarefa"
     calado; `lido_em`: quando a leitura começou — lib/galpao-tarefas › nascer; `lidos`: a hora da fonte que é outra — a conta guardada
     do 🧩 juntar, o Codex no #1403: a hora velha dela não vale pras outras) */
  async function sistema(quem) {
    const lido_em = new Date(agora()).toISOString(), lidos = {};
    const itens = [], avisos = [], fontes = [];   /* fontes: os tipos que carregaram (a pega da que sumiu só sai se a fonte dela leu) */
    let rc;
    try { rc = listas().recontarAbertos(); } catch (e) { rc = { ok: false, erro: String((e && e.message) || e) }; }
    if (!rc || !rc.ok) avisos.push('as posições pra recontar não carregaram: ' + ((rc && rc.erro) || 'erro desconhecido'));
    else {
      fontes.push('rc');
      for (const x of rc.itens) {
        if (defeito(x.endereco)) continue;
        itens.push({ id: 'sis:rc:' + x.endereco + '|' + encodeURIComponent(x.sku), tipo: 'recontar', prioridade: 'amarela',
          titulo: 'Recontar ' + x.sku + ' em ' + x.endereco, detalhe: 'a separação não achou o produto aqui' + (x.quem ? ' (' + x.quem + ')' : '') + ' — até alguém contar, ela não tira daqui',
          posicao: x.endereco, sku: x.sku, criada_em: x.em, link: prefixo + '/localizacao?pos=' + encodeURIComponent(x.endereco) });
      }
    }
    /* 30/12 — ⚖️ PESAR E MEDIR: o contado sem peso ou medida no Bling e no WMS. Uma por produto, na 1ª posição boa dele: bipou lá, a tela só lança com os dois informados, e a tarefa some */
    const pm = require('./completar-tabela-wms').semNoBling(CACHE_DIR, agora());
    if (!pm.ok) avisos.push('os produtos pra ⚖️ pesar e medir não carregaram: ' + pm.erro);
    else {
      fontes.push('pm');
      for (const x of pm.itens) {
        const end = x.locais.find((e) => !defeito(e)); if (!end) continue;
        const oque = x.falta.length === 2 ? 'Pesar e medir ' : x.falta[0] === 'kg' ? 'Pesar ' : 'Medir ';
        itens.push({ id: 'sis:pm:' + end + '|' + encodeURIComponent(x.sku), tipo: 'pesar', prioridade: 'amarela', titulo: oque + x.sku + ' em ' + end,
          detalhe: 'não tem no Bling — toque em ↗ Abrir, ' + (x.falta.length === 2 ? 'pese e meça' : x.falta[0] === 'kg' ? 'pese' : 'meça') + ' 1 peça embalada e preencha no quadro ⚠️ ATENÇÃO do produto',
          posicao: end, sku: x.sku, criada_em: null, link: prefixo + '/localizacao?pos=' + encodeURIComponent(end) });
      }
    }
    /* 01/01/2027 — 📏 MEDIR a peça solta de novo (o cabeçalho) */
    if (typeof o.medir === 'function') {
      let mm;
      try { mm = await o.medir(); } catch (e) { mm = { ok: false, erro: String((e && e.message) || e) }; }
      if (!mm || mm.ok !== true || !Array.isArray(mm.itens)) avisos.push('as peças pra 📏 medir não carregaram: ' + ((mm && mm.erro) || 'erro desconhecido'));
      else {
        fontes.push('mm');
        const mil = (n) => Number(n).toLocaleString('pt-BR');
        for (const x of mm.itens.filter((y) => y && y.sku && y.endereco && !defeito(y.endereco)).slice(0, MAX_MEDIR)) {
          itens.push({ id: 'sis:mm:' + x.endereco + '|' + encodeURIComponent(x.sku), tipo: 'medir', prioridade: 'verde', titulo: 'Medir ' + x.sku + ' em ' + x.endereco,
            detalhe: 'tem ' + mil(x.tem) + ' onde a conta diz que cabem ' + mil(x.cabem) + ': a medida do Bling é a da embalagem de envio — toque em ↗ Abrir, meça um monte de peças e preencha o quadro 📏 do produto (vale só no galpão)',
            posicao: x.endereco, sku: x.sku, criada_em: null, link: prefixo + '/localizacao?pos=' + encodeURIComponent(x.endereco) });
        }
      }
    }
    /* 📦 (01/01/2027) as caixas fechadas que não caberiam na posição (lib/galpao-caixas-conferir): uma por posição, a pior primeiro */
    if (typeof o.conferirCaixas === 'function') {
      let cv;
      try { cv = await o.conferirCaixas(); } catch (e) { cv = { ok: false, erro: String((e && e.message) || e) }; }
      if (!cv || cv.ok !== true || !Array.isArray(cv.itens)) avisos.push('as 📦 caixas pra conferir não carregaram: ' + ((cv && cv.erro) || 'erro desconhecido'));
      else {
        fontes.push('cv');
        for (const x of cv.itens.filter((y) => y && y.endereco && !defeito(y.endereco)).slice(0, MAX_CONFERIR)) {
          itens.push({ id: 'sis:cv:' + x.endereco, tipo: 'caixas', prioridade: 'verde', titulo: 'Conferir quantas caixas há em ' + x.endereco + ' (' + plural(x.skus.length, 'produto', 'produtos') + ')',
            detalhe: 'o sistema diz ' + plural(x.caixas, 'caixa fechada', 'caixas fechadas') + ', que ocupariam ' + String(x.vezes).replace('.', ',') + ' vezes o espaço da posição — toque em ↗ Abrir, conte as caixas de cada produto e preencha o quadro 📦 dele',
            posicao: x.endereco, criada_em: null, link: prefixo + '/localizacao?pos=' + encodeURIComponent(x.endereco) });
        }
      }
    }
    /* as da caixa master: UMA tarefa por posição (a pessoa vai lá e resolve a posição inteira) */
    const porPosicao = (r, tipo, rotulo, oque, link, detalhe) => {
      if (!r || !r.ok) { avisos.push(rotulo + ' não carregou: ' + ((r && r.erro) || 'erro desconhecido')); return; }
      fontes.push(tipo);
      const g = new Map();
      for (const x of r.itens) {
        if (!x || !x.endereco || defeito(x.endereco)) continue;
        const a = g.get(x.endereco) || { n: 0, desde: null };
        a.n++;
        const t = x.desde || x.contado_em;   /* (v155: a do sem etiqueta EAN, desde quando ficou marcada) */
        if (t && (!a.desde || t < a.desde)) a.desde = t;
        g.set(x.endereco, a);
      }
      for (const [end, a] of g) {
        itens.push(Object.assign({ id: 'sis:' + tipo + ':' + end, tipo: tipo === 'mp' ? 'master' : tipo === 'ea' ? 'ean' : 'etiquetar', prioridade: 'verde', titulo: oque(end, a.n), posicao: end,
          criada_em: a.desde, link: link(end) }, detalhe ? { detalhe } : {}));
      }
    };
    let mp, et;
    try { mp = estoque().pendentesCaixa(); } catch (e) { mp = { ok: false, erro: String((e && e.message) || e) }; }
    porPosicao(mp, 'mp', 'a 🗃️ Caixa master pendente', (end, n) => 'Responder "Caixa master fechada?" em ' + end + ' (' + plural(n, 'produto', 'produtos') + ')', () => prefixo + '/localizacao-caixas');
    try { et = estoque().caixasSemCodigo(); } catch (e) { et = { ok: false, erro: String((e && e.message) || e) }; }
    porPosicao(et, 'et', 'a 🏷️ caixa master sem etiqueta', (end, n) => 'Etiquetar as caixas master de ' + end + ' (' + plural(n, 'produto', 'produtos') + ')',
      (end) => prefixo + '/localizacao?pos=' + encodeURIComponent(end), 'no 📍 Mapeamento: 🏷️ Etiquetar — as etiquetas saem no notebook (🏷️ Endereços › 📦 Caixas master)');
    /* 11/12 (v155) — 🏷️ as peças que a contagem marcou SEM ETIQUETA EAN (o dono: "Se não tiver, fica pra depois nas tarefas pendentes") */
    let ea;
    try { ea = estoque().semEtiquetaEan(); } catch (e) { ea = { ok: false, erro: String((e && e.message) || e) }; }
    /* 30/12 — 🏷️ REETIQUETAR: as peças do cadastro excluído no Bling que o admin disse serem de outro produto (lib/galpao-estoque › passarPara; `de`: a etiqueta que está nelas). Uma por produto, em
       toda posição (a área de defeito também: a etiqueta velha não abre mais nada). 🟡: o pedido do produto certo não passa no bipe com a etiqueta velha */
    if (ea && ea.ok) {
      fontes.push('re');
      for (const x of ea.itens.filter((y) => y.de)) {
        const de = x.de.map((y) => y.sku).join(' e ');
        itens.push({ id: 'sis:re:' + x.endereco + '|' + encodeURIComponent(x.sku), tipo: 'ean', prioridade: 'amarela', titulo: 'Reetiquetar em ' + x.endereco + ': ' + de + ' agora é ' + x.sku,
          detalhe: 'as peças com a etiqueta ' + de + ' são ' + x.sku + ' — toque em ↗ Abrir, imprima a 🏷️ etiqueta, cole em cima da velha e toque ✅ Reetiquetei', posicao: x.endereco, sku: x.sku, criada_em: x.desde,
          link: prefixo + '/localizacao?pos=' + encodeURIComponent(x.endereco) });
      }
      ea = { ok: true, itens: ea.itens.filter((y) => !y.de) };
    }
    porPosicao(ea, 'ea', 'a 🏷️ peça sem etiqueta EAN', (end, n) => 'Etiquetar o EAN em ' + end + ' (' + plural(n, 'produto', 'produtos') + ')',
      (end) => prefixo + '/localizacao?pos=' + encodeURIComponent(end), 'no 📍 Mapeamento: a 🏷️ etiqueta do produto, cole nas peças e toque ✅ Etiquetei');
    /* 18/12 (passo 8b1d2b) — ⬇️ REPOR: as reposições com caixa pra descer (a 🔴 urgente, a 🟡 abaixo do mínimo). Sem data própria: nasce
       quando a lista a vê (lib/galpao-tarefas). Os avisos da conta vêm junto (o Codex, #1396: a conta pela metade não fica calada) */
    if (typeof o.reposicao === 'function') {
      let rp;
      try { rp = await o.reposicao(quem); } catch (e) { rp = { st: 500, corpo: { ok: false, erro: String((e && e.message) || e) } }; }
      if (!rp || rp.st !== 200 || !rp.corpo || rp.corpo.ok !== true || !Array.isArray(rp.corpo.reposicoes)) avisos.push('a ⬇️ reposição não carregou: ' + ((rp && rp.corpo && rp.corpo.erro) || 'erro desconhecido'));
      else {
        const meio = (Array.isArray(rp.corpo.avisos) ? rp.corpo.avisos : []).concat(rp.corpo.medidas_erro ? [rp.corpo.medidas_erro] : []).filter((a) => a != null && String(a).trim());
        for (const a of meio) avisos.push('a ⬇️ reposição: ' + String(a));
        if (!meio.length) fontes.push('rp');   /* (pela metade: a que falta pode ser a que a parte que não leu tiraria — "não sei", não "feita") */
        for (const x of rp.corpo.reposicoes) {
          if (!x || (x.prioridade !== 'vermelha' && x.prioridade !== 'amarela') || !x.casa || !x.sku || !Array.isArray(x.descer) || !x.descer.length || defeito(x.casa)) continue;
          const de = [...new Set(x.descer.map((d) => d && d.posicao).filter(Boolean))];
          itens.push({ id: 'sis:rp:' + x.casa + '|' + encodeURIComponent(x.sku), tipo: 'repor', prioridade: x.prioridade,
            titulo: 'Repor ' + x.sku + ' na ' + x.casa + ' (' + plural(x.descer.length, 'caixa', 'caixas') + ')',
            detalhe: (x.prioridade === 'vermelha' ? 'na hora — os pedidos de agora precisam de mais do que a casa tem' : 'a casa está abaixo do mínimo') +
              ': desça de ' + de.join(', ') + ' e abra na casa (a ⬇️ Reposição)',
            posicao: x.casa, sku: x.sku, criada_em: null, link: prefixo + '/localizacao-repor?sku=' + encodeURIComponent(x.sku) });
        }
      }
    }
    /* 18/12 (passo 8b2b2) — 🧩 JUNTAR: as juntadas que liberam espaço (🟢). Sem data própria: nasce quando a lista a vê. A conta vem
       guardada (2 minutos): a leitura desta lista vale da hora em que ela foi feita */
    if (typeof o.juntar === 'function') {
      let jt;
      try { jt = await o.juntar(quem); } catch (e) { jt = { st: 500, corpo: { ok: false, erro: String((e && e.message) || e) } }; }
      if (!jt || jt.st !== 200 || !jt.corpo || jt.corpo.ok !== true || !Array.isArray(jt.corpo.propostas)) avisos.push('o 🧩 juntar não carregou: ' + ((jt && jt.corpo && jt.corpo.erro) || 'erro desconhecido'));
      else {
        const meio = (Array.isArray(jt.corpo.avisos) ? jt.corpo.avisos : []).concat(jt.corpo.medidas_erro ? [jt.corpo.medidas_erro] : []).filter((a) => a != null && String(a).trim());
        for (const a of meio) avisos.push('o 🧩 juntar: ' + String(a));
        if (!meio.length) fontes.push('jt');
        const cal = Date.parse(jt.calculado_em || '');
        lidos.jt = cal > 0 && cal < Date.parse(lido_em) ? new Date(cal).toISOString() : lido_em;
        for (const x of jt.corpo.propostas) {
          if (!x || (x.tipo !== 'pra_casa' && x.tipo !== 'reserva') || !x.de || !x.para || !x.sku || !(x.qtd > 0) || defeito(x.de) || defeito(x.para)) continue;
          const oque = x.tipo === 'reserva' ? plural(x.caixas, 'caixa', 'caixas') : plural(x.qtd, 'peça solta', 'peças soltas');
          const ganho = [x.libera ? 'a ' + x.de + ' fica livre' : null, x.do_alto ? 'tira a peça solta do alto' : null, x.tipo === 'pra_casa' && !x.libera && !x.do_alto ? 'a peça solta vai pra casa' : null].filter(Boolean);
          itens.push({ id: 'sis:jt:' + x.de + '|' + encodeURIComponent(x.sku), tipo: 'juntar', prioridade: 'verde',
            titulo: 'Juntar ' + x.sku + ': ' + oque + ' da ' + x.de + ' pra ' + (x.tipo === 'pra_casa' ? 'a casa ' : '') + x.para,
            detalhe: ganho.join(' e ') + ' — leve com o ➡️ Mover no 📍 Mapeamento',
            posicao: x.de, sku: x.sku, criada_em: null, link: prefixo + '/localizacao?pos=' + encodeURIComponent(x.de) });
        }
      }
    }
    /* 19/12 (passo 8b3c) — 🔁 TROCAR DE LUGAR: as trocas da semana que ainda têm o que fazer (🟢; a data é a da lista do sábado) */
    if (typeof o.trocas === 'function') {
      let tr;
      try { tr = await o.trocas(quem); } catch (e) { tr = { ok: false, erro: String((e && e.message) || e) }; }
      if (!tr || tr.ok !== true || !Array.isArray(tr.trocas)) avisos.push('as 🔁 trocas de lugar não carregaram: ' + ((tr && tr.erro) || 'erro desconhecido'));
      else {
        fontes.push('tr');
        for (const x of tr.trocas) {
          if (!x || !x.de || !x.para || !x.sku || !x.sobe || !x.sobe.sku || defeito(x.de) || defeito(x.para)) continue;
          const casa = x.para + ' (a casa nova dele)';
          const ganho = x.ganho_semana > 0 ? String(x.ganho_semana).replace('.', ',') + ' idas ao alto a menos por semana' : null;
          const peso = x.peso_nao_sabido ? 'confira o peso do ' + x.sobe.sku + ' antes de subir' : null;
          let detalhe, pos;
          if (x.estado === 'a_fazer') { detalhe = 'o ' + x.sku + ' desce pra ' + casa + ' e o ' + x.sobe.sku + ' sobe pra ' + x.de; pos = x.de; }
          else if (x.estado === 'falta_subir') { detalhe = 'o ' + x.sku + ' já desceu — falta o ' + x.sobe.sku + ' subir pra ' + x.de; pos = x.para; }
          else if (x.estado === 'falta_descer') { detalhe = 'o ' + x.sobe.sku + ' já saiu — falta o ' + x.sku + ' descer pra ' + casa; pos = x.de; }
          else continue;
          itens.push({ id: 'sis:tr:' + x.de + '|' + encodeURIComponent(x.sku), tipo: 'troca', prioridade: 'verde',
            titulo: 'Trocar de lugar: ' + x.sku + ' (' + x.de + ') ↔ ' + x.sobe.sku + ' (' + x.para + ')',
            detalhe: [detalhe, ganho, peso].filter(Boolean).join(' — ') + '; leve com o ➡️ Mover no 📍 Mapeamento',
            posicao: pos, sku: x.sku, criada_em: typeof tr.em === 'string' ? tr.em : null, link: prefixo + '/localizacao?pos=' + encodeURIComponent(pos) });
        }
      }
    }
    /* 19/12 (passo 8b4b) — 🔢 CONTAR A POSIÇÃO: a contagem cíclica (a posição que já tem o recontar fica de fora: uma tarefa por posição) */
    if (typeof o.ciclica === 'function') {
      let cc;
      const excluir = itens.filter((x) => x.tipo === 'recontar').map((x) => x.posicao);
      try { cc = await o.ciclica(quem, excluir); } catch (e) { cc = { ok: false, erro: String((e && e.message) || e) }; }
      if (!cc || cc.ok !== true || !Array.isArray(cc.contar)) avisos.push('as 🔢 contagens de rotina não carregaram: ' + ((cc && cc.erro) || 'erro desconhecido'));
      else {
        fontes.push('cc');
        if (cc.aviso) avisos.push(String(cc.aviso));
        for (const x of cc.contar) {
          /* (a área de defeito a conta já tirou — antes da fila, pra posição de defeito não ocupar vaga; o recontar, de novo aqui: a
             tarefa nunca sai repetida) */
          if (!x || !x.codigo || excluir.indexOf(x.codigo) >= 0) continue;
          const quais = Array.isArray(x.skus) && x.skus.length ? (x.skus.length <= 3 ? x.skus.join(', ') : x.skus.slice(0, 3).join(', ') + ' e mais ' + (x.skus.length - 3)) : null;
          const detalhe = GCIC.porque(x);   /* (19/12, 8b4c: o mesmo texto da ⬇️ reposição) */
          itens.push({ id: 'sis:cc:' + x.codigo, tipo: 'contar', prioridade: x.motivo === 'divergencia' || x.motivo === 'trocado' || x.motivo === 'saiu' ? 'amarela' : 'verde',
            titulo: 'Contar a posição ' + x.codigo + (quais ? ' (' + quais + ')' : ''),
            detalhe: detalhe + ' — conte com o ✏️ no 📍 Mapeamento', posicao: x.codigo, criada_em: null,
            link: prefixo + '/localizacao?pos=' + encodeURIComponent(x.codigo) });
        }
      }
    }
    return { itens, avisos, fontes, lido_em, lidos };
  }
  const responder = (res, r) => { const c = Object.assign({}, r); const st = c.ok ? 200 : c.st || 500; delete c.st; json(res, st, c); return true; };

  return async function rotasGalpaoTarefas(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (ROTAS.indexOf(p) < 0) return false;
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String((sess && sess.nome) || sess || '');
    const admin = souAdmin(quem) === true;
    if (p === ROTAS[0]) {
      if (method !== 'GET') { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
      const s = await sistema(quem);
      const r = tarefas().listar({ quem, sistema: s.itens, fontes: s.fontes, lido_em: s.lido_em, lidos: s.lidos });
      if (!r.ok) { json(res, 500, { ok: false, erro: r.erro }); return true; }
      const out = Object.assign({}, r, { eu: quem, admin, avisos: s.avisos.concat(r.avisos || []) });
      if (admin && /[?&]feitas=1(&|$)/.test(String(urlObj.search || ''))) {
        const f = tarefas().feitas({ dias: 7 });
        if (f.ok) out.feitas = f.tarefas; else out.avisos = out.avisos.concat(['as feitas não carregaram: ' + f.erro]);
      }
      json(res, 200, out);
      return true;
    }
    if (method !== 'POST') { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
    let body;
    try { body = (await readBody(req)) || {}; } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
    if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
    if (p === ROTAS[1] || p === ROTAS[5]) {   /* criar e cancelar: só admin */
      if (!admin) { json(res, 403, { ok: false, erro: 'só admin cria ou cancela tarefa' }); return true; }
      if (p === ROTAS[5]) return responder(res, tarefas().cancelar({ id: body.id, quem }));
      let pos = null;
      if (body.posicao != null && String(body.posicao).trim()) {
        const e = posicao(body.posicao);
        if (e.erro) { json(res, e.st, { ok: false, erro: e.erro }); return true; }
        pos = e.codigo;
      }
      const r = tarefas().criarTarefa({ titulo: body.titulo, prioridade: body.prioridade, posicao: pos, sku: body.sku, para: body.para, quem, envio: body.envio });
      if (r.ok && !r.repetido) console.log('[WMS] ' + quem + ' criou a tarefa ' + r.tarefa.id + ' (' + r.tarefa.prioridade + ')' + (r.tarefa.para ? ' pra ' + r.tarefa.para : ''));
      return responder(res, r);
    }
    if (p === ROTAS[2] || p === ROTAS[3]) {   /* pegar e soltar: a do sistema, pela lista de agora (e as fontes que carregaram) */
      const s = String(body.id || '').indexOf('sis:') === 0 ? await sistema(quem) : { itens: null, fontes: null, lido_em: null, lidos: null };
      if (p === ROTAS[2]) return responder(res, tarefas().pegar({ id: body.id, quem, sistema: s.itens, fontes: s.fontes, lido_em: s.lido_em, lidos: s.lidos }));
      return responder(res, tarefas().soltar({ id: body.id, quem, admin, sistema: s.itens, fontes: s.fontes }));
    }
    if (p === ROTAS[4]) {
      let pos = null;
      if (body.bipe != null && String(body.bipe).trim()) {
        const e = posicao(body.bipe);
        if (e.erro) { json(res, e.st, { ok: false, erro: e.erro + ' — nada foi marcado' }); return true; }
        pos = e.codigo;
      }
      const r = tarefas().feito({ id: body.id, quem, posicao: pos, admin });
      if (r.ok) console.log('[WMS] ' + quem + ' fez a tarefa ' + r.tarefa.id);
      return responder(res, r);
    }
    return responder(res, tarefas().visto({ quem }));   /* (ROTAS[6]) */
  };
}

module.exports = { criar };
