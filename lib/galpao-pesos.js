'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-pesos.js — O PESO DE CADA PRODUTO CONTADO NO GALPÃO (12/12/2026 — passos 5 e 6 do WMS, docs/NORTE-WMS.md)

   O dono (08/12): "peso tem q ser considerado no futuro no nosso WMS tambem"; (12/12) os limites do porta-palete por apartamento,
   por nível e por módulo, e a pergunta: "Hj ja da pra saber os pesos e termos uma noção de cada predio? Depois a gente define os
   limites?". Esta peça é o primeiro passo: saber o peso de cada produto que está no galpão. O mapa (o peso de cada apartamento,
   nível e prédio) e os limites vêm depois, em cima dela.

   DE ONDE VEM: o detalhe do produto no Bling (GET /produtos/{id} → `pesoBruto` e `pesoLiquido`, em kg — o que o cadastro diz; a
   casa já usa o `pesoBruto` no frete do Magalu, lib/checkout/magalu-frete). O id é o que a contagem guarda em cada produto
   (lib/galpao-estoque › resumo). Só os produtos CONTADOS com alguma peça no galpão — o resto não pesa em estrutura nenhuma.
   QUANDO: de madrugada (a etapa da noturna da empresa — a cota do Bling é da conta, e a rotina pesada é fora do horário do
   galpão), um produto por vez, pelo porteiro do Bling, no máximo MAX_POR_NOITE por noite (o resto, na próxima). CADA PRODUTO É
   LIDO UMA VEZ; depois, só o que o Bling dá como ALTERADO (o dono: "vai pegar mta cota. A gte nao tinha feito um negócio de pegar
   ean de produto sku q tivesse tido só alteração? Nao da pra fazer igual?" — o mesmo das fotos do catálogo, lib/checkout/
   fotos-catalogo: a lista dos produtos alterados desde a véspera da última noite que deu certo, `dataAlteracaoInicial`, 100 por
   página — poucas páginas). O peso guardado de um produto ALTERADO ganha a marca `alterado` (pelo SKU ou pelo id do Bling — o SKU
   renomeado no Bling continua com o mesmo id), esteja ele contado agora ou não; o contado com a marca é relido (antes dos nunca
   lidos), e a leitura tira a marca. Codex #1260: a marca é o que guarda o andamento — com mais alterados que o teto da noite, a
   próxima lê os que faltaram (não os mesmos de novo); o produto zerado que mudou no Bling é relido quando voltar ao galpão; e a
   noite avança assim que a lista veio inteira. A lista que NÃO veio (o Bling não respondeu uma página) não avança: a próxima pede
   desde antes. A que bateu no teto de páginas (5 mil alterados: a reindexação de tudo) marca TODOS os guardados — relidos aos
   poucos, no teto de cada noite — e avança. O arquivo de pesos de antes desta regra (sem `alterados_em`, Codex #1260): a lista
   pede desde a véspera do peso mais antigo guardado.

   O QUE SE GUARDA (no arquivo da empresa, galpao-pesos.json): por produto (a chave da contagem) { id, bruto, liquido, em } — o
   que o Bling mandou, em kg. Zero, negativo ou sem o campo: `null` — SEM PESO (número errado é pior que ausente: quem mostra diz
   "sem peso", nunca 0 kg). O produto que o Bling diz que não existe (404/400/422 — o cadastro apagado) fica `nao_achado`.
   O QUE NÃO VIRA RESPOSTA: o Bling que não responde (sem rede, 429, 5xx, a resposta sem o produto) PÁRA a noite — o que já foi
   lido fica gravado, o resto vai na próxima, e a etapa diz por quê. O arquivo que não lê não vira "nenhum peso": a rodada não
   grava em cima (apagaria o que foi lido) e diz o erro.

   A PLANILHA DO BLING (12/12 — o dono: "Nao precisa fazer requisição api um de cada item. Baixa a planilha do bling q ja vem
   com peso"; e "As duas": a planilha E a leitura da madrugada). A exportação de produtos do Bling (XLS, campos Padrão — até 1.000
   produtos por arquivo; lida por lib/planilha-xls) traz o ID, o Código e o "Peso líquido (Kg)" / "Peso bruto (Kg)" de TODOS os
   produtos: o admin sobe na ⚙️ Configurações do WMS e o peso entra na hora, de todos (o que ainda não foi contado também — quando
   for, já tem peso). A madrugada continua: lê o que a planilha não trouxe e o que mudou no Bling depois dela. Cuidados:
     - a hora da planilha é a da EXPORTAÇÃO (o nome do arquivo do Bling, `produtos_AAAA-MM-DD-hh-mm-ss`, na hora de Brasília;
       sem ela, a hora do arquivo no computador): o peso guardado lido do Bling DEPOIS dela fica (é mais novo);
     - a noite volta pra véspera da planilha, se ela for mais velha que a noite: o que mudou no Bling depois da exportação aparece
       na lista dos alterados (senão a planilha antiga apagaria uma mudança sem ninguém saber);
     - a marca `alterado` que já estava fica (não se sabe se a planilha é de antes ou depois da mudança: relê);
     - com a leitura da madrugada rodando, a planilha espera (as duas gravam o mesmo arquivo);
     - (12/12) A PLANILHA DE OUTRA EMPRESA é recusada antes de gravar — o dono subiu a da Girassol na tela da GOOD e a tela disse
       "8.019 produtos gravados", sem aviso; e pediu: "é bom o sistema recusar e falar se ver algum problema no futuro, outras
       empresas cnpj". O ID do Bling é de cada conta: se os produtos contados AQUI que estão na planilha (pelo código) têm todos
       OUTRO ID, ela é de outra empresa (recusa); se nenhum dos contados está numa planilha grande (MIN_CONFERE produtos ou
       mais), pergunta antes (`forcar` sobe mesmo assim — a exportação de uma categoria que ninguém contou ainda). E diz quantos
       dos contados têm outro ID nela e — na grande — quantos não estão nela, com exemplos.

   criar({ CACHE_DIR, blingGet, estoque?, agora?, dorme?, pausaMs?, maxPorNoite? })
     → { rodar() → resultado | 'PULADO: …', pesos(chaves?) → { ok, pesos } | erro, estado() → { ok, … } | erro,
         importar(produtos, { quando, quem, forcar? }) → { ok, … } | { ok: false, status, erro, confirmar? } }
   daPlanilha(linhas) → { ok, produtos: [{ chave, id, bruto, liquido }], … } | { ok: false, erro }   (as linhas de lib/planilha-xls)
   quandoDoNome(nome) → a hora da exportação no nome do arquivo do Bling (ms) | null
   lerArquivo(CACHE_DIR) → { ok, skus } | { ok: false, erro }   (só leitura, pro 🗺️ Mapa — guardado enquanto o arquivo não muda)
   kgDaPeca(guardado, id) → o peso de UMA peça em kg | null (sem peso)
   texto(resultado) → a linha da etapa da madrugada
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const arquivoExiste = require('./arquivo-existe');   /* (29/12: o disco que falha não é "não existe") */
const path = require('path');
const { criar: criarEstoque } = require('./galpao-estoque');

const ARQUIVO = 'galpao-pesos.json';
const MAX_POR_NOITE = 1500;   /* (a Girassol tem ~9 mil SKUs no Bling; o galpão conta menos — em poucas noites todos têm peso) */
const POR_PAGINA = 100, MAX_PAGINAS = 50;   /* (a lista dos alterados: 5 mil produtos alterados num dia é a reindexação de tudo — aí a noite não avança) */
const DIA_MS = 86400000;
const MIN_CONFERE = 50;   /* (12/12: a planilha deste tamanho sem NENHUM dos contados daqui: pergunta antes — parece de outra empresa) */
/* o dia em São Paulo (AAAA-MM-DD) — o Bling filtra a alteração na hora dele (como lib/checkout/fotos-catalogo) */
const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.trim().replace(',', '.')) : NaN);
/* o peso do Bling em kg → número | null (sem peso). Sem arredondar pra 3 casas: a peça de 0,4 g viraria 0 kg (o "sem peso" que vira zero) */
const pesoDe = (v) => { const n = num(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 1e6) / 1e6 : null; };
const DEFINITIVO = new Set([400, 404, 422]);

function criar(o) {
  if (!o || !o.CACHE_DIR || typeof o.blingGet !== 'function') throw new Error('lib/galpao-pesos: falta CACHE_DIR ou blingGet');
  const arquivo = path.join(o.CACHE_DIR, ARQUIVO);
  const estoque = o.estoque || criarEstoque({ arquivo: path.join(o.CACHE_DIR, 'galpao-estoque.json') });
  const agora = typeof o.agora === 'function' ? o.agora : () => Date.now();
  const dorme = typeof o.dorme === 'function' ? o.dorme : (ms) => new Promise((ok) => setTimeout(ok, ms));
  const pausa = Number(o.pausaMs) >= 0 ? Number(o.pausaMs) : 400;
  const max = Number(o.maxPorNoite) > 0 ? Math.floor(Number(o.maxPorNoite)) : MAX_POR_NOITE;
  let rodando = false;

  /* o arquivo → { skus, ultima } | null (não leu); o que não existe = nenhum peso ainda */
  function ler() {
    try {
      if (!arquivoExiste(arquivo)) return { skus: {}, ultima: null };
      const d = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
      if (!d || !d.skus || typeof d.skus !== 'object' || Array.isArray(d.skus)) return null;
      return d;
    } catch (e) { return null; }
  }
  function gravar(d) {
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    const tmp = arquivo + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(d));
    fs.renameSync(tmp, arquivo);
  }
  /* os produtos contados com alguma peça no galpão → [{ chave, id }] | o erro */
  function contados() {
    const r = estoque.resumo();
    if (!r || !r.ok) return { erro: (r && r.erro) || 'não consegui ler a contagem do galpão' };
    /* (22/12, Codex #1452) a 📦 caixa 2+ do produto em mais de um volume (lib/galpao-volume) NÃO é produto do Bling: fica fora — o peso
       dela é o que o galpão informar (ainda "não sei"), nunca o do produto inteiro de novo */
    const GVOL = require('./galpao-volume');
    return { lista: r.produtos.filter((p) => p && p.total > 0).filter((p) => !GVOL.parte(o.CACHE_DIR, p.chave)).map((p) => ({ chave: p.chave, id: p.id != null && String(p.id).trim() ? String(p.id).trim() : null })) };
  }

  /* os produtos ALTERADOS no Bling desde `desde` (AAAA-MM-DD) → { chaves: Set, ids: Set, inteira } | { erro } — página por página */
  async function alteradosDesde(desde) {
    const chaves = new Set(), ids = new Set();
    for (let pg = 1; pg <= MAX_PAGINAS; pg++) {
      let r;
      try { r = await o.blingGet('/produtos?pagina=' + pg + '&limite=' + POR_PAGINA + '&dataAlteracaoInicial=' + encodeURIComponent(desde + ' 00:00:00')); } catch (e) { r = null; }
      if (!r || !r.ok) return { erro: 'o Bling não respondeu a página ' + pg + ' dos alterados (HTTP ' + ((r && r.status) || '?') + ')' };
      const lista = r.data && Array.isArray(r.data.data) ? r.data.data : null;
      if (!lista) return { erro: 'o Bling respondeu a página ' + pg + ' dos alterados sem a lista de produtos' };
      for (const it of lista) {
        if (it && it.codigo != null && String(it.codigo).trim()) chaves.add(String(it.codigo).trim().toUpperCase());
        if (it && it.id != null && String(it.id).trim()) ids.add(String(it.id).trim());
      }
      if (lista.length < POR_PAGINA) return { chaves, ids, inteira: true };
      await dorme(pausa);
    }
    return { chaves, ids, inteira: false };
  }

  /* A RODADA DA MADRUGADA → { lidos, com_peso, sem_peso, nao_achados, sem_id, faltam, alterados?, alterados_todos?, parou?, alterados_parou? } |
     'PULADO: …' (lança se a contagem ou o arquivo não leem) */
  async function rodar() {
    if (rodando) return 'PULADO: os pesos já estão sendo lidos';
    rodando = true;
    try {
      const c = contados();
      if (c.erro) throw new Error(c.erro);
      const d = ler();
      if (!d) throw new Error('não consegui ler os pesos guardados (' + ARQUIVO + ') — nada foi lido do Bling');
      const hoje = diaSP(agora());
      /* o que mudou no Bling desde a véspera da última noite que avançou; o arquivo de antes desta regra (pesos guardados, sem a
         noite): desde a véspera do peso mais antigo; nenhum peso guardado: não precisa (tudo é "nunca lido") */
      const guardados = Object.keys(d.skus).filter((k) => d.skus[k] && typeof d.skus[k] === 'object');
      const marcar = (k) => { d.skus[k].alterado = true; };
      let desde = null, altErro = null, todos = null;   /* (todos: por que relê todos os guardados) */
      if (d.alterados_em) desde = diaSP(Date.parse(d.alterados_em + 'T12:00:00Z') - DIA_MS);
      else if (guardados.length) {
        const ems = guardados.map((k) => Date.parse(d.skus[k].em));
        if (ems.every(Number.isFinite)) desde = diaSP(Math.min.apply(null, ems) - DIA_MS); else todos = 'peso guardado sem a hora da leitura';
      }
      if (desde) {
        const a = await alteradosDesde(desde);
        if (a.erro) altErro = a.erro;
        else if (!a.inteira) todos = 'a lista dos alterados passou de ' + (MAX_PAGINAS * POR_PAGINA) + ' produtos';
        else guardados.forEach((k) => { if (a.chaves.has(k) || a.ids.has(String(d.skus[k].id))) marcar(k); });
      }
      if (todos) guardados.forEach(marcar);
      if (!altErro) d.alterados_em = hoje;   /* (a marca guarda o que falta reler: a noite avança com a lista inteira) */
      /* o que ler: sem id não dá (o produto contado antes de a contagem guardar o id — conta como `sem_id`); os NUNCA LIDOS primeiro
         (ou de outro cadastro: o id não bate — sem peso nenhum é pior que o peso talvez velho), depois os ALTERADOS no Bling, do lido
         há mais tempo pro mais recente (a lista de duas noites seguidas repete a véspera: o relido ontem vai pro fim, Codex #1260) */
      const semId = c.lista.filter((p) => !p.id).length;
      const nunca = (p) => !d.skus[p.chave] || String(d.skus[p.chave].id) !== p.id;
      const lidoEm = (p) => (nunca(p) ? '' : String(d.skus[p.chave].em || ''));
      const fila = c.lista.filter((p) => p.id && (nunca(p) || d.skus[p.chave].alterado === true))
        .sort((a, b) => (nunca(b) ? 1 : 0) - (nunca(a) ? 1 : 0) || (lidoEm(a) < lidoEm(b) ? -1 : lidoEm(a) > lidoEm(b) ? 1 : 0) || (a.chave < b.chave ? -1 : 1));
      const qAlt = fila.filter((p) => !nunca(p)).length;
      const r = Object.assign({ contados: c.lista.length, lidos: 0, com_peso: 0, sem_peso: 0, nao_achados: 0, sem_id: semId, faltam: 0 },
        desde || qAlt ? { alterados: qAlt } : {}, todos ? { alterados_todos: todos } : {}, altErro ? { alterados_parou: altErro } : {});
      let i = 0;
      for (; i < fila.length && i < max; i++) {
        const p = fila[i];
        let resp;
        try { resp = await o.blingGet('/produtos/' + encodeURIComponent(p.id)); } catch (e) { resp = { ok: false, status: 0, erro: e.message }; }
        const em = new Date(agora()).toISOString();
        if (resp && !resp.ok && DEFINITIVO.has(resp.status)) {
          d.skus[p.chave] = { id: p.id, bruto: null, liquido: null, nao_achado: true, em };
          r.nao_achados++; r.lidos++;
        } else {
          const prod = resp && resp.ok && resp.data && resp.data.data && typeof resp.data.data === 'object' ? resp.data.data : null;
          if (!prod) { r.parou = 'o Bling não respondeu o produto ' + p.chave + ' (HTTP ' + ((resp && resp.status) || '?') + ') — o resto fica pra próxima noite'; break; }
          const bruto = pesoDe(prod.pesoBruto), liquido = pesoDe(prod.pesoLiquido);
          d.skus[p.chave] = { id: p.id, bruto, liquido, em };
          if (bruto != null || liquido != null) r.com_peso++; else r.sem_peso++;
          r.lidos++;
        }
        if (r.lidos % 50 === 0) { d.ultima = Object.assign({ em: new Date(agora()).toISOString(), parcial: true }, r); gravar(d); }
        if (i + 1 < fila.length && i + 1 < max) await dorme(pausa);
      }
      r.faltam = fila.length - r.lidos;
      d.ultima = Object.assign({ em: new Date(agora()).toISOString() }, r);
      gravar(d);
      return r;
    } finally { rodando = false; }
  }

  /* os pesos guardados (de `chaves`, ou de todos) → { ok, pesos: { CHAVE: { bruto, liquido, em, nao_achado?, alterado? } } } | erro */
  function pesos(chaves) {
    const d = ler();
    if (!d) return { ok: false, erro: 'não consegui ler os pesos guardados' };
    const r = {};
    for (const k of (Array.isArray(chaves) ? chaves : Object.keys(d.skus))) {
      const x = d.skus[k];
      if (x) r[k] = Object.assign({ bruto: x.bruto, liquido: x.liquido, em: x.em }, x.nao_achado ? { nao_achado: true } : {}, x.alterado ? { alterado: true } : {});   /* (alterado: mudou no Bling e ainda não foi relido) */
    }
    return { ok: true, pesos: r };
  }

  /* o andamento (a tela do admin): quantos contados, quantos com peso, sem peso, não achados, sem id, a ler, e a última rodada */
  function estado() {
    const d = ler();
    if (!d) return { ok: false, erro: 'não consegui ler os pesos guardados' };
    const c = contados();
    if (c.erro) return { ok: false, erro: c.erro };
    let com = 0, sem = 0, nao = 0, aLer = 0, semId = 0;
    for (const p of c.lista) {
      const x = d.skus[p.chave];
      if (!p.id) { semId++; continue; }
      if (!x || String(x.id) !== p.id || x.alterado === true) { aLer++; continue; }   /* (a ler: o nunca lido e o alterado no Bling) */
      if (x.nao_achado) nao++; else if (x.bruto != null || x.liquido != null) com++; else sem++;
    }
    return { ok: true, rodando, contados: c.lista.length, com_peso: com, sem_peso: sem, nao_achados: nao, sem_id: semId, a_ler: aLer, alterados_em: d.alterados_em || null, ultima: d.ultima || null, planilha: d.planilha || null };
  }

  /* A PLANILHA DO BLING (os produtos de daPlanilha) → { ok, produtos, gravados, com_peso, sem_peso, mais_novos, sem_id,
     contados?, contados_na_planilha? } | { ok: false, status, erro } — grava na hora (ver o cabeçalho) */
  function importar(produtos, op) {
    if (rodando) return { ok: false, status: 409, erro: 'a leitura dos pesos no Bling está rodando agora — suba a planilha quando ela terminar' };
    if (!Array.isArray(produtos)) return { ok: false, status: 400, erro: 'a planilha não veio' };
    const quando = Number(op && op.quando), quem = String((op && op.quem) || ''), forcar = !!(op && op.forcar === true);
    if (!(quando > 0) || quando > agora() + 10 * 60000) return { ok: false, status: 400, erro: 'não sei a hora da planilha (ou ela está no futuro) — suba o arquivo como veio do Bling' };
    const d = ler();
    if (!d) return { ok: false, status: 500, erro: 'não consegui ler os pesos guardados (' + ARQUIVO + ') — nada foi gravado' };
    /* (12/12) a planilha × os produtos contados AQUI, antes de gravar: o mesmo código com o mesmo ID (bate) ou com outro (outro). A
       contagem que não lê (ou que tomba) não confere — grava (o mapa só usa o peso quando o ID bate) e não diz quantos */
    let c;
    try { c = contados(); } catch (e) { c = { erro: String((e && e.message) || e) }; }
    const ids = new Map(produtos.filter((p) => p && p.chave && p.id).map((p) => [p.chave, p.id]));
    let bate = 0, outro = 0, comId = 0;
    const exFora = [], exOutro = [];   /* (uns exemplos, pro admin ver quais — 3 de cada) */
    if (!c.erro) for (const p of c.lista) {
      if (!p.id) continue;
      comId++;
      if (!ids.has(p.chave)) { if (exFora.length < 3) exFora.push(p.chave); continue; }
      if (ids.get(p.chave) === p.id) bate++; else { outro++; if (exOutro.length < 3) exOutro.push(p.chave); }
    }
    if (!c.erro && !bate && outro) return { ok: false, status: 409, erro: 'esta planilha é de OUTRA empresa: ' + (outro === 1 ? 'o produto contado aqui com o mesmo código tem' : 'os ' + outro + ' produtos contados aqui com o mesmo código têm') + ' outro ID no Bling — confira se está na tela da empresa certa (nada foi gravado)' };
    if (!c.erro && !bate && comId && produtos.length >= MIN_CONFERE && !forcar) return { ok: false, status: 409, confirmar: true, erro: (comId === 1 ? 'o único produto contado aqui não está' : 'nenhum dos ' + comId + ' produtos contados aqui está') + ' nesta planilha de ' + String(produtos.length).replace(/\B(?=(\d{3})+$)/g, '.') + ' produtos — parece ser de outra empresa (nada foi gravado)' };
    const em = new Date(quando).toISOString();
    const r = { ok: true, produtos: produtos.length, gravados: 0, com_peso: 0, sem_peso: 0, mais_novos: 0, sem_id: 0 };
    for (const p of produtos) {
      if (!p || !p.chave) continue;
      if (!p.id) { r.sem_id++; continue; }   /* (sem o ID não dá pra saber se é o mesmo cadastro da contagem) */
      const x = d.skus[p.chave] && typeof d.skus[p.chave] === 'object' ? d.skus[p.chave] : null;
      if (x && Date.parse(x.em) > quando) { r.mais_novos++; continue; }   /* (o lido do Bling depois da exportação é mais novo) */
      d.skus[p.chave] = Object.assign({ id: p.id, bruto: p.bruto, liquido: p.liquido, em, planilha: true }, x && x.alterado === true ? { alterado: true } : {});
      r.gravados++;
      if (p.bruto != null || p.liquido != null) r.com_peso++; else r.sem_peso++;
    }
    /* a noite volta pra véspera da planilha (a lista dos alterados pega o que mudou depois da exportação) */
    const dia = diaSP(quando);
    if (d.alterados_em && dia < d.alterados_em) d.alterados_em = dia;
    d.planilha = { em: new Date(agora()).toISOString(), quem, exportada_em: em, produtos: r.produtos, gravados: r.gravados };
    /* Codex #1262: o disco que não grava (cheio, só leitura) vira o erro dito — quem sobe espera a resposta (a gravação é num
       arquivo ao lado e depois a troca: o de antes fica inteiro) */
    try { gravar(d); } catch (e) { return { ok: false, status: 500, erro: 'não consegui gravar os pesos (' + String((e && e.message) || e).slice(0, 120) + ') — nada foi gravado' }; }
    /* quantos dos contados no galpão a planilha trouxe (o mesmo cadastro: o ID bate), quantos têm OUTRO ID nela e — na planilha
       grande, que devia ter todos — quantos não estão nela, com exemplos (o dono, 12/12: 158 dos 264 contados ficaram "a ler") */
    if (!c.erro) {
      Object.assign(r, { contados: c.lista.length, contados_na_planilha: bate }, outro ? { contados_outro_id: outro, exemplos_outro_id: exOutro } : {});
      const fora = comId - bate - outro;
      if (fora && produtos.length >= MIN_CONFERE) Object.assign(r, { contados_fora: fora, exemplos_fora: exFora });
    }
    return r;
  }

  return { rodar, pesos, estado, importar };
}

/* as linhas da exportação de produtos do Bling (a 1ª aba, lib/planilha-xls; ou o .csv, lib/planilha-csv) → { ok, produtos: [{ chave, id, bruto, liquido }],
   linhas, sem_codigo, repetidos } | { ok: false, erro } — as colunas pelo nome (a ordem pode mudar), o cabeçalho na 1ª linha que
   tem "ID" e "Código". O código vem do Bling com um TAB no fim (pro Excel não virar número): sai. O ID é número (vira texto sem
   o ".0"). O peso vem como texto com vírgula ("0,450", "1.234,5"). */
const semAcento = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const COLUNAS = { id: 'id', codigo: 'codigo', liquido: 'peso liquido (kg)', bruto: 'peso bruto (kg)' };
const ehCabecalho = (l) => Array.isArray(l) && l.some((v) => semAcento(v) === 'id') && l.some((v) => semAcento(v) === 'codigo');
function kg(v) {
  if (typeof v === 'number') return pesoDe(v);
  const t = String(v == null ? '' : v).replace(/\s/g, '');
  if (!t) return null;
  return pesoDe(t.indexOf(',') >= 0 ? t.replace(/\./g, '').replace(',', '.') : t);
}
function idDe(v) {
  if (typeof v === 'number') return Number.isInteger(v) && v > 0 ? String(v) : null;
  const t = String(v == null ? '' : v).trim().replace(/\.0+$/, '');
  return /^\d+$/.test(t) ? t : null;
}
function daPlanilha(linhas) {
  if (!Array.isArray(linhas)) return { ok: false, erro: 'a planilha não veio' };
  const iCab = linhas.findIndex(ehCabecalho);
  if (iCab < 0) return { ok: false, erro: 'não achei o cabeçalho (as colunas "ID" e "Código") — é a exportação de produtos do Bling?' };
  const cab = linhas[iCab].map(semAcento), col = {};
  for (const [k, nome] of Object.entries(COLUNAS)) {
    col[k] = cab.indexOf(nome);
    if (col[k] < 0) return { ok: false, erro: 'a planilha não tem a coluna "' + { id: 'ID', codigo: 'Código', liquido: 'Peso líquido (Kg)', bruto: 'Peso bruto (Kg)' }[k] + '" — exporte do Bling com os campos Padrão' };
  }
  const produtos = [], vistos = new Set();
  let semCodigo = 0, repetidos = 0, n = 0;
  for (let i = iCab + 1; i < linhas.length; i++) {
    const l = linhas[i];
    if (!Array.isArray(l) || !l.some((v) => v != null && String(v).trim() !== '')) continue;   /* (a linha vazia) */
    n++;
    const chave = String(l[col.codigo] == null ? '' : l[col.codigo]).trim().toUpperCase();
    if (!chave) { semCodigo++; continue; }
    if (vistos.has(chave)) { repetidos++; continue; }
    vistos.add(chave);
    produtos.push({ chave, id: idDe(l[col.id]), bruto: kg(l[col.bruto]), liquido: kg(l[col.liquido]) });
  }
  return { ok: true, produtos, linhas: n, sem_codigo: semCodigo, repetidos };
}

/* o nome do arquivo da exportação do Bling (`produtos_2026-12-12-10-30-24.xls`, a hora de Brasília — UTC-3, sem horário de
   verão desde 2019) → ms | null */
function quandoDoNome(nome) {
  const m = /(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})/.exec(String(nome || ''));
  if (!m) return null;
  const [a, mes, dia, h, mi, se] = m.slice(1).map(Number);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || h > 23 || mi > 59 || se > 59) return null;
  return Date.UTC(a, mes - 1, dia, h + 3, mi, se);
}

/* a linha da etapa da madrugada */
function texto(r) {
  if (typeof r === 'string') return r;
  if (!r || typeof r !== 'object') return 'sem resultado';
  return r.lidos + ' produto(s) lido(s) (' + r.com_peso + ' com peso, ' + r.sem_peso + ' sem peso no Bling' + (r.nao_achados ? ', ' + r.nao_achados + ' não achado(s)' : '') + ')' +
    (r.alterados != null ? ' · ' + r.alterados + ' alterado(s) no Bling' : '') + (r.alterados_todos ? ' · todos os pesos guardados são relidos aos poucos (' + r.alterados_todos + ')' : '') + (r.faltam ? ' · faltam ' + r.faltam : ' · todos os contados lidos') +
    (r.sem_id ? ' · ' + r.sem_id + ' sem o id do Bling na contagem' : '') + (r.parou ? ' · ⚠️ ' + r.parou : '') + (r.alterados_parou ? ' · ⚠️ ' + r.alterados_parou : '');
}

/* 12/12 — O PESO NO 🗺️ MAPA (o dono: "E sobre os pesos nos prédios?"). O mapa lê os pesos a cada toque (a lista do estoque
   contado, lib/checkout/rotas-galpao-local › /localizacao-tudo): o arquivo fica guardado na memória enquanto não muda (a
   gravação troca o arquivo inteiro: outro inode). O arquivo que não existe = nenhum peso ainda (todos "sem peso"); o que não lê
   é o erro dito — o mapa não mostra peso nenhum (nunca "0 kg"). */
const _lidos = new Map();
function lerArquivo(CACHE_DIR) { const r = lerGuardados(CACHE_DIR); return r.ok ? comATabela(CACHE_DIR, r) : r; }
function lerGuardados(CACHE_DIR) {
  const arq = path.join(String(CACHE_DIR || ''), ARQUIVO);
  let st;
  try { st = fs.statSync(arq); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, skus: {} } : { ok: false, erro: 'não consegui ler os pesos guardados' }; }
  const c = _lidos.get(arq);
  if (c && c.ino === st.ino && c.mtime === st.mtimeMs && c.tam === st.size) return c.r;
  let d = null;
  try { d = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { d = null; }
  if (!d || typeof d.skus !== 'object' || d.skus === null || Array.isArray(d.skus)) return { ok: false, erro: 'não consegui ler os pesos guardados' };
  const r = { ok: true, skus: d.skus };
  _lidos.set(arq, { ino: st.ino, mtime: st.mtimeMs, tam: st.size, r });
  return r;
}
/* 30/12 — o produto cadastrado hoje só ganhava peso na madrugada. A tabela de produtos (lib/galpao-catalogo) agora recebe o detalhe na hora do bipe: o peso de lá vale
   onde o daqui falta ou foi lido antes. A tabela que não lê não derruba os pesos */
const _juntos = new Map();
function comATabela(dir, r) {
  const GCAT = require('./galpao-catalogo'), t = GCAT.pesos(dir), c = _juntos.get(String(dir));
  if (c && c.r === r && c.t === t) return c.saida;
  let skus = null;
  for (const k of Object.keys(t)) {
    const x = r.skus[k], y = t[k];
    if (y.bruto == null && y.liquido == null && !(x && y.respondeu)) continue;   /* (Codex #2539: o peso apagado no Bling depois da madrugada também é resposta; a linha que nunca teve o peso perguntado, não) */
    if (x && Date.parse(x.em) >= Date.parse(y.em)) continue;   /* (Codex #2536: a madrugada que leu "sem peso" depois também é resposta) */
    (skus || (skus = Object.assign({}, r.skus)))[k] = { id: y.id, bruto: y.bruto, liquido: y.liquido, em: y.em, tabela: true };
  }
  const saida = skus ? Object.assign({}, r, { skus }) : r;
  _juntos.set(String(dir), { r, t, saida });
  return saida;
}
/* o peso de UMA peça, pro mapa: o BRUTO (com a embalagem — é o que pesa na estrutura), senão o líquido; o guardado de OUTRO
   cadastro (o id da contagem não bate — a madrugada relê) e o não achado no Bling: sem peso → kg | null */
function kgDaPeca(x, id) {
  if (!x || typeof x !== 'object' || x.nao_achado) return null;
  const meu = id == null ? '' : String(id).trim();
  if (meu && x.id != null && String(x.id) !== meu) return null;
  return x.bruto > 0 ? x.bruto : x.liquido > 0 ? x.liquido : null;
}

module.exports = { criar, texto, pesoDe, daPlanilha, quandoDoNome, lerArquivo, kgDaPeca, ARQUIVO, MAX_POR_NOITE, MIN_CONFERE };
