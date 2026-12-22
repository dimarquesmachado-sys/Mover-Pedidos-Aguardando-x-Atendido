'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-enderecos.js — ENDEREÇOS DO GALPÃO E ETIQUETAS (30/11/2026)

   1º passo da contagem que começa em 01/12 (pedido do dono): o estoquista gera as etiquetas de endereço em lote (rua,
   prédios, níveis, apartamentos), vê a prévia, imprime na Zebra e cola nas vigas e prateleiras. O endereço impresso fica
   CADASTRADO (lib/galpao-enderecos): é o que a contagem por localização vai reconhecer quando ele bipar.

   O cadastro é um só pro galpão; a tela é servida no checkout de cada empresa (com a marca dela) — quem está logado no
   checkout da empresa pode gerar e imprimir (é o estoquista quem etiqueta o galpão).

   Rotas (todas exigem a sessão do checkout):
     GET  <prefixo>/enderecos                  → a tela
     POST <prefixo>/enderecos-gerar            { faixa | predios | codigos, registrar } → { ok, enderecos, novos?, ja? }
                                               registrar:false = só a prévia; true = cadastra (o que já existe fica)
                                               predios: ['A-02','A-03'] = todas as posições desses prédios, pela
                                               PLANTA do galpão (lib/galpao-planta — 01/12, o mapa da tela);
                                               codigos: ['A-02-03-02'] = endereços avulsos que existem na planta
     GET  <prefixo>/enderecos-planta           → { ok, ruas, totais, ajustes: { erro, ultima }, marcos, distancia, limites_peso } (o mapa que a tela desenha;
                                                 20/12: `marcos` — a 🧰 bancada e a 🚚 doca no desenho, lib/galpao-planta › marcos;
                                                 `distancia` — os metros (≈) da bancada até cada prédio, lib/galpao-distancia)
     POST <prefixo>/enderecos-planta-mudar     { acao: 'editar'|'novo'|'tirar'|'defeito'|'chapa'|'marco'|'peso', codigo?, rua?, lado?, niveis?, aptos?, defeito?,
                                                 tipo?, x?, y?, tirar? } (20/12: 'marco' — a 🧰 bancada ou a 🚚 doca, o ponto no desenho)
                                               → o resultado de P.mudar (02/12 — o dono muda a planta pelo painel). SÓ O
                                               ADMIN (ctx.souAdmin, a mesma regra do ✅ Aprovar); o estoquista recebe 403.
                                               03/12 (Codex #1094): ligar/desligar a área de defeito só com o prédio VAZIO
                                               nas empresas do galpão (ctx.contadoNoPredio e a vizinha) — senão 409 com o
                                               que está contado lá. 05/12: com o código de uma POSIÇÃO, marca ou
                                               desmarca só ela — e só com a POSIÇÃO vazia
                                               03/12 — { acao: 'chapa', codigo, nivel, chapa }: o NÍVEL EM CHAPA. Ligar junta
                                               ANTES, nas empresas do galpão (ctx.juntarPosicoes e a vizinha), o que está
                                               contado nos apartamentos 02 em diante do nível no 01 — sem conseguir, 409 e
                                               nada muda; a resposta leva `juntou` (o que foi pro 01, de quem)
     GET  <prefixo>/enderecos-lista[?rua=A]    → { ok, enderecos }
     GET  <prefixo>/enderecos-ver?codigo=…     → { ok, endereco | null, codigo? }
     08/12 — OS CARRINHOS DE PICKING (passo 7a do WMS — lib/galpao-carrinhos): cada carrinho (1 a 9) com o número de caixas
     dele (1 a 60), e a etiqueta de cada caixa (CAR-1-07) impressa nesta tela
     GET  <prefixo>/enderecos-carrinhos        → { ok, carrinhos: [{ numero, caixas, nome, codigos, medidas, ruas, volumosos }] }
     POST <prefixo>/enderecos-carrinhos-salvar { numero, caixas, nome?, medidas?, ruas?, volumosos? } → { ok, carrinho, novo } —
                                               SÓ O ADMIN (a regra da planta); o estoquista recebe 403. (09/12) medidas = uma
                                               por lugar ({ l, a, p } em cm | null); ruas = as da planta em que ele entra (null =
                                               todas; a que não está na planta: 400); volumosos = só pra itens volumosos
     POST <prefixo>/enderecos-carrinhos-tirar  { numero } → { ok } — só o admin
     10/12 — O CÓDIGO DE CADA CAIXA MASTER (LPN, WMS v143 — lib/galpao-lpn): CXM-000123, gerado em lotes, impresso nesta tela
     GET  <prefixo>/enderecos-lpn              → { ok, ultimo, lotes: [{ numero, de, ate, quantas, em, por }] } (os mais novos)
     POST <prefixo>/enderecos-lpn-gerar        { quantas } → { ok, lote, codigos } — quem está logado (10/12, v147 — o dono: "é bom
                                               ele conseguir imprimir essas etiquetas de cx master, pq ele q tá na operação, ele q vai
                                               medir"; na v143 era só o admin); quem gerou fica no lote (`por`). Os números continuam do
                                               último e nunca voltam
     POST <prefixo>/enderecos-lpn-lote         { numero } → { ok, lote, codigos } — os de um lote já gerado (imprimir de novo)
     POST <prefixo>/enderecos-lpn-apagar       { numero } → { ok, apagadas, em_uso, anuladas } — 10/12 (v148): SÓ O ADMIN (403). As
                                               etiquetas do lote que nenhuma empresa usou deixam de valer; as usadas ficam (`em_uso`). 11/12
                                               (item 5): o número só volta se a etiqueta nunca foi impressa — a impressa fica `anuladas`
     GET  <prefixo>/enderecos-lpn-fila         → { ok, itens: [{ codigo, numero, em, por, sku, pecas, medida, endereco, empresa }] } — 10/12
                                               (v149): as etiquetas das caixas cadastradas no 📍 Mapeamento, esperando o notebook
     POST <prefixo>/enderecos-lpn-impressas    { codigos } → { ok, tiradas } — impressas: saem da fila (quem está logado)
     POST <prefixo>/enderecos-lpn-pegar        { aba } → { ok, itens } — pegar as da fila pra imprimir: por uns minutos ninguém mais
                                               pega as mesmas (Codex #1225: duas abas imprimiam a mesma etiqueta duas vezes)
     POST <prefixo>/enderecos-lpn-soltar       { codigos, aba } → { ok } — não imprimiu: voltam a ser de quem pegar
     POST <prefixo>/enderecos-lpn-enviando     { codigos, aba, envio } → { ok, codigos } — 11/12 (item 5): ANTES da Zebra, as que esta aba
                                               pegou ficam marcadas com a remessa: não saem de novo sozinhas (só as marcadas vão)
     POST <prefixo>/enderecos-lpn-incerta      { codigos, saiu, envio | envios } → { ok, tiradas | voltaram } — a remessa em dúvida: `saiu` — a baixa;
                                               senão voltam pra fila (a Zebra recusou antes, ou quem olhou disse que não saiu); só as da
                                               remessa dita (Codex #1252: sem ela, 400)
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const G = require('../galpao-enderecos');
const P = require('../galpao-planta');
const CAR = require('../galpao-carrinhos');
const LPN = require('../galpao-lpn');

/* 03/12 (Codex #1094) — o que as empresas do galpão contaram num prédio: esta (ctx.contadoNoPredio) e a vizinha (a peça da
   localização dela, lib/checkout/galpao-vizinha). Sem a peça de alguma, "não deu pra conferir" — nunca "vazio" */
function contadoNoGalpaoDe(ctx, predio) {
  const pedir = (f, quem) => { try { const r = f(predio); return r && r.ok === true && Array.isArray(r.itens) ? r : { ok: false, erro: quem + ((r && r.erro) || 'sem resposta') }; } catch (e) { return { ok: false, erro: quem + String((e && e.message) || e) }; } };
  if (typeof ctx.contadoNoPredio !== 'function') return { ok: false, erro: 'a contagem do galpão não está ligada aqui' };
  const minhas = pedir(ctx.contadoNoPredio, '');
  if (!minhas.ok) return minhas;
  let v = null;
  try { v = typeof ctx.vizinha === 'function' ? ctx.vizinha() : null; } catch (e) { v = null; }
  if (!v) return minhas;
  if (!v.local || typeof v.local.contadoNoPredio !== 'function') return { ok: false, erro: 'o WMS da ' + v.nome + ' não está no ar' };
  const dela = pedir(v.local.contadoNoPredio, v.nome + ': ');
  if (!dela.ok) return dela;
  return { ok: true, itens: minhas.itens.concat(dela.itens.map((x) => Object.assign({}, x, { empresa: v.nome }))) };
}

/* 11/12 (WMS v153, Codex #1233) — A ETIQUETA DA FILA 🖨️ COM O QUE A CAIXA TEM AGORA: o conteúdo e a posição da hora em que ela entrou
   na fila podem ter mudado (a caixa corrigida, mudada de lugar, o ↩️ desfeito). Cada caixa pela empresa DONA (esta: ctx.caixasAgora; a
   vizinha: a peça da localização dela). A que não deu pra conferir, ou que não tem mais conteúdo (em branco, saiu, apagada), vai SÓ com o
   código (`sem_conteudo`) — nunca um conteúdo que pode estar errado na caixa */
function comoEstaoAgora(ctx, itens) {
  let v = null;
  try { v = typeof ctx.vizinha === 'function' ? ctx.vizinha() : null; } catch (e) { v = null; }
  const daVizinha = (x) => !!(v && x.empresa && x.empresa === v.id && x.empresa !== String(ctx.empresaId || ''));
  const ler = (f, cods) => {
    if (!cods.length || typeof f !== 'function') return {};
    try { const r = f(cods); return r && r.ok === true && r.caixas && typeof r.caixas === 'object' ? r.caixas : {}; } catch (e) { return {}; }
  };
  const agora = Object.assign({}, ler(ctx.caixasAgora, itens.filter((x) => !daVizinha(x)).map((x) => x.codigo)),
    ler(v && v.local && v.local.caixasAgora, itens.filter(daVizinha).map((x) => x.codigo)));
  return itens.map((x) => {
    const c = agora[x.codigo], vale = !!(c && c.sku && !c.em_branco && !c.saiu && !c.apagada);
    return Object.assign({}, x, vale ? { sku: c.sku, pecas: Number.isInteger(c.pecas) ? c.pecas : null, medida: c.medida || null, endereco: c.endereco || null }
      : { sku: null, pecas: null, medida: null, endereco: null, sem_conteudo: true });
  });
}

/* 03/12 — O NÍVEL QUE VIRA CHAPA: o que está contado nas posições `o.de` vai pra `o.para` em TODAS as empresas do galpão —
   esta (ctx.juntarPosicoes) e a vizinha (a peça da localização dela). Primeiro CONFERE nas duas (ler, produto travado pela
   aprovação, teto) e só então junta, uma de cada vez: a 2ª falhar depois de a 1ª juntar é raro (o disco), e aí a resposta
   diz o que já foi (`parcial`) — o que foi pro 01 está certo do mesmo jeito, só a planta ainda não mudou. Sem a peça de
   alguma, "não deu" — nunca juntar só numa. `preparar()` (opcional) roda depois de conferir, antes de juntar, só quando tem
   o que juntar: → { ok } | { ok:false, erro } (falhou: nada é juntado) — Codex #1106: cadastrar o destino.
   → { ok, juntados: [{ sku, chave, de, qtd, empresa? }], preparado? } | { ok:false, erro, parcial? } */
function juntarNoGalpaoDe(ctx, o, preparar) {
  if (typeof ctx.juntarPosicoes !== 'function') return { ok: false, erro: 'a contagem do galpão não está ligada aqui' };
  const pecas = [{ nome: null, f: ctx.juntarPosicoes }];
  let v = null;
  try { v = typeof ctx.vizinha === 'function' ? ctx.vizinha() : null; } catch (e) { v = null; }
  if (v) {
    if (!v.local || typeof v.local.juntarPosicoes !== 'function') return { ok: false, erro: 'o WMS da ' + v.nome + ' não está no ar' };
    pecas.push({ nome: v.nome, f: v.local.juntarPosicoes });
  }
  const chamar = (pc, conferir) => {
    const quem = pc.nome ? pc.nome + ': ' : '';
    try {
      const r = pc.f(Object.assign({}, o, { conferir }));
      return r && r.ok === true && Array.isArray(r.juntados) ? r : { ok: false, erro: quem + ((r && r.erro) || 'sem resposta') };
    } catch (e) { return { ok: false, erro: quem + String((e && e.message) || e) }; }
  };
  let tem = 0;
  for (const pc of pecas) { const r = chamar(pc, true); if (!r.ok) return r; tem += r.juntados.length; }
  let preparado = null;
  if (tem && typeof preparar === 'function') {
    try { preparado = preparar(); } catch (e) { preparado = { ok: false, erro: String((e && e.message) || e) }; }
    if (!preparado || preparado.ok !== true) return { ok: false, erro: (preparado && preparado.erro) || 'não deu pra preparar o destino' };
  }
  const juntados = [];
  for (const pc of pecas) {
    const r = chamar(pc, false);
    if (!r.ok) return Object.assign(r, { parcial: juntados });
    for (const x of r.juntados) juntados.push(Object.assign({}, x, pc.nome ? { empresa: pc.nome } : {}));
  }
  return Object.assign({ ok: true, juntados }, preparado ? { preparado } : {});
}

function criar(ctx) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'marca']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-enderecos: falta ' + n + ' no contexto');
  }
  const { prefixo, json, readBody, validarSessao, marca } = ctx;
  const agora = ctx.agora || (() => Date.now());
  const contadoNoGalpao = (predio) => contadoNoGalpaoDe(ctx, predio);

  function sessao(req) { return validarSessao(req.headers && req.headers['cookie']); }

  return async function rotasEnderecos(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (typeof p !== 'string' || (p !== prefixo + '/enderecos' && p.indexOf(prefixo + '/enderecos-') !== 0)) return false;

    const sess = sessao(req);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }

    if (method === 'GET' && p === prefixo + '/enderecos') {
      let tela;
      /* os atalhos levam o ✅ Aprovar só pra admin (ctx.souAdmin — a regra da aprovação); sem a peça, ninguém */
      try { tela = require('./painel/enderecos').renderizar(marca, { admin: typeof ctx.souAdmin === 'function' && ctx.souAdmin(String(sess.nome || sess || '')) === true }); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela de endereços: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }

    if (method === 'POST' && p === prefixo + '/enderecos-gerar') {
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      /* de onde vêm os endereços: os prédios tocados no mapa, endereços avulsos da planta ou a faixa digitada */
      const f = Array.isArray(body && body.predios) ? P.enderecosDosPredios(body.predios)
        : Array.isArray(body && body.codigos) ? P.enderecosDosCodigos(body.codigos)
          : G.gerarFaixa(Object.assign({}, body && body.faixa, { ladoDe: (rua, n) => { const pr = P.predio(rua + '-' + String(n).padStart(2, '0')); return pr ? pr.lado : null; } }));   /* (22/12: o lado é o da planta — o C-00 é do esquerdo) */
      if (!f.ok) { json(res, 400, f); return true; }
      /* faixa que contradiz o que já está colado (prédio de outro tipo, nível com/sem apartamento) é recusada JÁ NA PRÉVIA,
         e o registrar confere de novo antes de imprimir (409 = conflito com o cadastro; 500 = disco) */
      if (!(body && body.registrar === true)) {
        const c = G.conferir(f.enderecos);
        if (!c.ok) { json(res, c.conflitos ? 409 : 500, c); return true; }
        json(res, 200, { ok: true, enderecos: f.enderecos });
        return true;
      }
      const r = G.registrar(f.enderecos, String(sess.nome || sess || ''), agora());
      if (!r.ok) { json(res, r.conflitos ? 409 : 500, r); return true; }
      json(res, 200, { ok: true, enderecos: f.enderecos, novos: r.novos, ja: r.ja });
      return true;
    }

    /* 08/12 — os carrinhos de picking (passo 7a): ver é de quem está logado (o estoquista imprime as etiquetas das caixas);
       criar, mudar e tirar, só o admin — a mesma regra da planta */
    if (method === 'GET' && p === prefixo + '/enderecos-carrinhos') {
      const r = CAR.listar();
      json(res, r.ok ? 200 : 500, r);
      return true;
    }
    if (method === 'POST' && (p === prefixo + '/enderecos-carrinhos-salvar' || p === prefixo + '/enderecos-carrinhos-tirar')) {
      const nome = String(sess.nome || sess || '');
      if (!(typeof ctx.souAdmin === 'function' && ctx.souAdmin(nome) === true)) { json(res, 403, { ok: false, erro: 'só o admin cadastra os carrinhos' }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const r = p === prefixo + '/enderecos-carrinhos-salvar'
        ? CAR.salvar({ numero: body && body.numero, caixas: body && body.caixas, nome: body && body.nome, quem: nome, agora: agora(),
          medidas: body && body.medidas, ruas: body && body.ruas, volumosos: body && body.volumosos,   /* (09/12) */
          ruasValidas: Array.isArray(body && body.ruas) ? P.ruas().map((r) => r.rua) : undefined })
        : CAR.tirar({ numero: body && body.numero });
      json(res, r.ok ? 200 : r.st || (/não consegui/.test(r.erro || '') ? 500 : 400), Object.assign({}, r, { st: undefined }));
      return true;
    }

    /* 10/12 (WMS v143) — o código de cada caixa master (LPN): ver os lotes e imprimir de novo é de quem está logado (o estoquista
       reimprime a etiqueta que rasgou); gerar números novos, só o admin (o dono: "deixa eu cadastrar um cód interno nosso") */
    if (method === 'GET' && p === prefixo + '/enderecos-lpn') {
      const r = LPN.listar();
      json(res, r.ok ? 200 : 500, r);
      return true;
    }
    /* 10/12 (WMS v149) — 🖨️ A FILA DO NOTEBOOK: as etiquetas das caixas que nasceram no 📍 Mapeamento (o dono: "do celular, ele dar
       um comando, q imprima ali na zebra conectada ao notebook dele? ou q fique fácil dele achar num clique só"). Ver e marcar como
       impressas: quem está logado (como imprimir de novo) */
    if (method === 'GET' && p === prefixo + '/enderecos-lpn-fila') {
      const r = LPN.fila();
      json(res, r.ok ? 200 : 500, r.ok ? Object.assign({}, r, { itens: comoEstaoAgora(ctx, r.itens) }) : r);   /* (v153: o que vai sair na etiqueta) */
      return true;
    }
    if (method === 'POST' && (p === prefixo + '/enderecos-lpn-impressas' || p === prefixo + '/enderecos-lpn-pegar' || p === prefixo + '/enderecos-lpn-soltar' ||
      p === prefixo + '/enderecos-lpn-enviando' || p === prefixo + '/enderecos-lpn-incerta')) {   /* (11/12, item 5: a remessa marcada e a resolvida) */
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const b = body || {};
      const r = p === prefixo + '/enderecos-lpn-pegar' ? LPN.pegarDaFila({ aba: b.aba, quem: String(sess.nome || sess || ''), agora: agora() })
        : p === prefixo + '/enderecos-lpn-enviando' ? LPN.enviarDaFila({ codigos: b.codigos, aba: b.aba, envio: b.envio, agora: agora() })
        : p === prefixo + '/enderecos-lpn-incerta' ? LPN.resolverEnvio({ codigos: b.codigos, saiu: b.saiu === true, envio: typeof b.envio === 'string' ? b.envio : null, envios: b.envios && typeof b.envios === 'object' && !Array.isArray(b.envios) ? b.envios : null, agora: agora() })
        : p === prefixo + '/enderecos-lpn-soltar' ? LPN.soltarDaFila({ codigos: b.codigos, aba: b.aba }) : LPN.tirarDaFila({ codigos: b.codigos, impressas: true, agora: agora() });   /* (Codex, revisão de 11/12: a baixa do notebook = impressa) */
      json(res, r.ok ? 200 : /não consegui/.test(r.erro || '') ? 500 : 400, r.ok && Array.isArray(r.itens) ? Object.assign({}, r, { itens: comoEstaoAgora(ctx, r.itens) }) : r);   /* (v153: imprime o de agora) */
      return true;
    }
    /* 10/12 (WMS v148) — 🗑️ apagar um lote: só o admin (o dono: "deixa o admin apagar caixas e o que quiser. deixa reaproveitar sim se
       não tiver em uso") — a mesma regra do ✅ Aprovar */
    if (method === 'POST' && p === prefixo + '/enderecos-lpn-apagar') {
      const nome = String(sess.nome || sess || '');
      if (!(typeof ctx.souAdmin === 'function' && ctx.souAdmin(nome) === true)) { json(res, 403, { ok: false, erro: 'só o admin apaga etiquetas' }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const r = LPN.apagar({ lote: body && body.numero != null ? body.numero : NaN });
      json(res, r.ok ? 200 : r.st || (/não consegui/.test(r.erro || '') ? 500 : 400), Object.assign({}, r, { st: undefined }));
      return true;
    }
    if (method === 'POST' && (p === prefixo + '/enderecos-lpn-gerar' || p === prefixo + '/enderecos-lpn-lote')) {
      const nome = String(sess.nome || sess || ''), gerar = p === prefixo + '/enderecos-lpn-gerar';
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const r = gerar ? LPN.gerar({ quantas: body && body.quantas, quem: nome, agora: agora() }) : LPN.lote({ numero: body && body.numero, marcar: true });   /* (item 5: os códigos vão pra tela — podem ser impressos) */
      json(res, r.ok ? 200 : r.st || (/não consegui/.test(r.erro || '') ? 500 : 400), Object.assign({}, r, { st: undefined }));
      return true;
    }

    if (method === 'GET' && p === prefixo + '/enderecos-planta') {
      let distancia;
      try { distancia = require('../galpao-distancia').doGalpao(); } catch (e) { distancia = { ok: false, motivo: 'a conta dos metros falhou (' + e.message + ')' }; }
      let limites_peso;   /* (21/12, 6h4: os limites de peso que valem — a aba ⚖️ Peso) */
      try { limites_peso = P.limitesPeso(); } catch (e) { limites_peso = { ok: false, erro: 'os limites de peso não leram (' + e.message + ')' }; }
      json(res, 200, { ok: true, ruas: P.ruas(), totais: P.totais(), ajustes: P.ajustesInfo(), marcos: P.marcos(), distancia, limites_peso });
      return true;
    }

    /* 02/12 — o admin muda a planta pelo painel (o dono: "menos trabalho pra vc, mais autonomia aqui pra mim"). Quem decide
       se é admin é o SERVIDOR, pela mesma regra do ✅ Aprovar; sem a regra no contexto, ninguém muda */
    if (method === 'POST' && p === prefixo + '/enderecos-planta-mudar') {
      const nome = String(sess.nome || sess || '');
      if (!(typeof ctx.souAdmin === 'function' && ctx.souAdmin(nome) === true)) { json(res, 403, { ok: false, erro: 'só o admin muda a planta do galpão' }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      /* 03/12 (Codex #1094) — ligar ou desligar a ÁREA DE DEFEITO muda a CONTA do que já está contado no prédio (sai do
         GERAL, ou entra nele) sem ninguém aprovar: o Bling ficaria com o número de antes e a aprovação, sem o que lançar.
         Só muda com o prédio VAZIO nas empresas do galpão — mova (➡️) ou apague (🗑️) o que está lá antes. Sem dar pra
         conferir, não muda (nada foi mudado é melhor que a conta errada calada) */
      const pos = body && body.acao === 'defeito' && typeof body.defeito === 'boolean' ? G.ler(body.codigo) : null;
      if (pos) {   /* 05/12 — uma POSIÇÃO de área de defeito: só ela tem que estar vazia */
        const pr = P.predio(pos.rua + '-' + String(pos.predio).padStart(2, '0')), naPlanta = P.posicaoNaPlanta(pos.codigo);
        if (pr && !pr.defeito && naPlanta && naPlanta.existe && P.ehDefeito(pos.codigo) !== body.defeito) {   /* (o que a planta recusa, ela recusa sem conferir) */
          const c = contadoNoGalpao(pr.codigo);
          if (!c.ok) { json(res, 409, { ok: false, erro: 'não consegui conferir o que está contado no ' + pos.codigo + ' (' + c.erro + ') — nada foi mudado' }); return true; }
          const aqui = c.itens.filter((x) => x.endereco === pos.codigo);
          if (aqui.length) {
            const lista = aqui.slice(0, 3).map((x) => x.sku + ' ×' + x.qtd + (x.empresa ? ' (' + x.empresa + ')' : '')).join(', ') + (aqui.length > 3 ? ' e mais ' + (aqui.length - 3) : '');
            json(res, 409, { ok: false, contado: aqui.slice(0, 50), erro: 'o ' + pos.codigo + ' tem produto contado (' + lista + ') — mova (➡️) ou apague (🗑️) o que está lá antes de mudar a área de defeito' });
            return true;
          }
        }
      } else if (body && body.acao === 'defeito' && typeof body.defeito === 'boolean') {
        const pr = P.predio(body.codigo);
        if (pr && !!pr.defeito !== body.defeito) {
          const c = contadoNoGalpao(pr.codigo);
          if (!c.ok) { json(res, 409, { ok: false, erro: 'não consegui conferir o que está contado no ' + pr.codigo + ' (' + c.erro + ') — nada foi mudado' }); return true; }
          if (c.itens.length) {
            const lista = c.itens.slice(0, 3).map((x) => x.endereco + ' ' + x.sku + ' ×' + x.qtd + (x.empresa ? ' (' + x.empresa + ')' : '')).join(', ') + (c.itens.length > 3 ? ' e mais ' + (c.itens.length - 3) : '');
            json(res, 409, { ok: false, contado: c.itens.slice(0, 50), erro: 'o ' + pr.codigo + ' tem produto contado (' + lista + ') — mova (➡️) ou apague (🗑️) o que está lá antes de mudar a área de defeito' });
            return true;
          }
        }
      }
      /* 03/12 — o NÍVEL QUE VIRA CHAPA (o dono: "se tiver estoque nos dois apartamentos, o sistema ajusta e entende q vira tudo
         apartamento 01 naquele nível?"): antes de mudar a planta, o que está contado nos apartamentos 02 em diante do nível vai
         pro 01, nas empresas do galpão (somando, com uma linha no 🕘 Histórico de cada uma — quem mudou a planta). Só quando a
         mudança vai acontecer de verdade (o pedido vale, o nível ainda tem mais de um lugar, a planta mudada lê); sem conseguir
         juntar, nada muda. Desligar a chapa não mexe no estoque: o que está no 01 fica no 01 */
      let juntou = null, destino = null, cadastrou = null;
      if (body && body.acao === 'chapa' && body.chapa === true && !P.ajustesInfo().erro) {
        const pr = P.predio(body.codigo), nivel = body.nivel;
        if (pr && pr.tipo === 'palete' && Number.isInteger(nivel) && nivel >= 1 && nivel <= pr.niveis && P.aptosNoNivel(pr, nivel) > 1) {
          const n2 = String(nivel).padStart(2, '0'), de = [];
          for (let a = 2; a <= pr.aptos; a++) de.push(pr.codigo + '-' + n2 + '-' + String(a).padStart(2, '0'));
          destino = pr.codigo + '-' + n2 + '-01';
          /* Codex #1106 (P2): o 01 pode não estar no cadastro de endereços (só o 02 foi impresso, pelo "um endereço só"): o
             que fosse pra ele ficaria num endereço que o Mapeamento não abre (nem recebe lançamento). Tendo o que juntar, ele
             é cadastrado ANTES — sem conseguir, nada muda */
          const cadastrarDestino = () => {
            const b = G.buscar(destino);
            if (!b.ok) return { ok: false, erro: 'o cadastro de endereços: ' + b.erro };
            if (b.endereco) return { ok: true };
            const rg = G.registrar([{ codigo: destino, tipo: pr.tipo }], nome, agora());
            return rg.ok ? { ok: true, cadastrou: destino } : { ok: false, erro: 'não consegui cadastrar o ' + destino + ' (' + rg.erro + ')' };
          };
          /* 05/12 (Codex #1133, P1) — com a área de defeito por POSIÇÃO, um nível pode misturar as duas contas (o A-05-02-02 de
             defeito, o A-05-02-01 não): juntar no 01 passaria o que está contado de uma conta pra outra calado (o defeito
             virava estoque bom). Tendo produto contado numa posição de OUTRA conta que o 01 (nas duas empresas do galpão),
             não junta — mova (que recusa entre as contas) ou apague antes. Sem dar pra conferir, não muda */
          const outraConta = de.filter((c) => P.ehDefeito(c) !== P.ehDefeito(destino));
          if (outraConta.length) {
            const cnt = contadoNoGalpao(pr.codigo);
            if (!cnt.ok) { json(res, 409, { ok: false, erro: 'não consegui conferir o que está contado no nível ' + n2 + ' do ' + pr.codigo + ' (' + cnt.erro + ') — nada foi mudado' }); return true; }
            const aqui = cnt.itens.filter((x) => outraConta.indexOf(x.endereco) >= 0);
            if (aqui.length) {
              const lista = aqui.slice(0, 3).map((x) => x.endereco + ' ' + x.sku + ' ×' + x.qtd + (x.empresa ? ' (' + x.empresa + ')' : '')).join(', ') + (aqui.length > 3 ? ' e mais ' + (aqui.length - 3) : '');
              json(res, 409, { ok: false, contado: aqui.slice(0, 50), erro: 'o nível ' + n2 + ' do ' + pr.codigo + ' mistura área de defeito e estoque bom, e tem produto contado na outra conta (' + lista + ') — juntar no ' + destino +
                ' passaria de uma conta pra outra: apague (🗑️) o que está lá e conte de novo no lugar certo antes de virar chapa (nada foi mudado)' });
              return true;
            }
          }
          const j = juntarNoGalpaoDe(ctx, { de, para: destino, quem: nome, agora: agora(), motivo: 'chapa' }, cadastrarDestino);
          if (!j.ok) {
            const ja = (j.parcial || []).length;
            json(res, 409, { ok: false, erro: 'não deu pra juntar no ' + destino + ' o que está contado no nível ' + n2 + ' do ' + pr.codigo + ' (' + j.erro + ')' +
              (ja ? ' — ' + ja + (ja === 1 ? ' produto já foi' : ' produtos já foram') + ' pro ' + destino + ', mas a planta não mudou: tente de novo' : ' — nada foi mudado') });
            return true;
          }
          juntou = j.juntados;
          if (j.preparado && j.preparado.cadastrou) cadastrou = j.preparado.cadastrou;
        }
      }
      const r = P.mudar(body, nome, agora());
      if (cadastrou) r.cadastrou = cadastrou;   /* (o 01 entrou no cadastro agora: a etiqueta dele ainda não foi impressa) */
      if (juntou) {
        r.juntou = juntou;
        if (!r.ok && juntou.length) r.erro += ' — o que estava contado no nível já foi pro ' + destino + ' (lá está certo); tente de novo';
      }
      json(res, r.ok ? 200 : (r.status || 400), r);
      return true;
    }

    if (method === 'GET' && p === prefixo + '/enderecos-lista') {
      const r = G.listar(urlObj.searchParams.get('rua') || '');
      json(res, r.ok ? 200 : 500, r);
      return true;
    }

    if (method === 'GET' && p === prefixo + '/enderecos-ver') {
      const r = G.buscar(urlObj.searchParams.get('codigo') || '');
      json(res, r.ok ? 200 : (r.erro && /inválido/.test(r.erro) ? 400 : 500), r);
      return true;
    }

    json(res, 404, { ok: false, erro: 'rota de endereços desconhecida' });
    return true;
  };
}

module.exports = { criar, contadoNoGalpaoDe, juntarNoGalpaoDe };
