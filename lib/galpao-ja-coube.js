'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-ja-coube.js — O QUE JÁ COUBE: a capacidade observada no galpão (16/12/2026 — passo 6c2 do norte do estoque,
   docs/NORTE-ESTOQUE-INTELIGENTE.md)

   O dono: "o padrão de ouro é conseguir tentar identificar como essas caixas e os produtos SKU estão guardados hoje no nosso
   estoque, para você aprender já do que o nosso estoquista já fazem hoje em dia"; e, em 16/12, "os estoquistas ainda tao fazendo
   inventario. Entao pode ter mais coisa ainda pra se contar". A conta da medida (lib/galpao-palete › capacidade) não sabe que a
   caixa cede um pouco, que a equipe empilha mais. O galpão sabe: o que a contagem achou numa posição JÁ COUBE lá.

   O QUE VIRA OBSERVAÇÃO — cada produto em caixa master contado numa posição, com a conta da posição (capacidadeDoItem):
     · com código (LPN): as caixas DELE, todas com a mesma medida (até 0,5 cm) — `fonte: 'caixas'`. De medidas diferentes: nada
       (a soma de tamanhos diferentes não prova quanto cabe de um);
     · sem código: as peças ÷ as peças por caixa DA POSIÇÃO, com a medida dela, fechando em caixas inteiras — `fonte: 'posicao'`.
       Nunca com a caixa de outra posição ou a última do produto (`fonte: 'produto'`, sem quantas).
     A peça solta na caixa dela (`unidade`) não entra: o norte fala da caixa master (fica pra quando o dono pedir).
   FORA: a área de defeito; o prédio com medida pra CONFERIR (o nível ou o prédio); as medidas que não leram (o ponto de partida
   com aviso não ensina nada). E o IMPOSSÍVEL: as caixas somando mais volume do que o lugar tem (largura × fundo × altura útil) —
   não é a equipe guardando melhor que a conta, é a medida da posição ou da caixa errada, ou a contagem. Esse vai na lista
   `impossiveis` (o "não fecha" do 6c) e não ensina nada (escolha minha, 16/12: número errado é pior que ausente — uma observação
   errada guardada só SOBE, nunca sairia).

   A CHAVE DE UMA OBSERVAÇÃO: o produto, a CAIXA (as três medidas, em qualquer ordem — a mesma caixa contada com o comprimento e a
   largura trocados é a mesma caixa) e a GEOMETRIA ÚTIL do lugar (lib/galpao-palete › lugarDoNivel: o tipo, estante ou
   porta-palete; a largura de cada lugar; o fundo; a altura livre ou a carga), com até 1 cm de diferença. Nunca passa pra um lugar
   de outra geometria (menor, maior ou de outro formato).
   SÓ SOBE: a mesma chave guarda o MAIOR número de caixas já visto; contagem menor não apaga o que já coube. A caixa master que
   muda de medida não casa mais com a observação antiga (vence sozinha). Até MAX_POR_PRODUTO chaves por produto (as mais novas).

   O ARQUIVO: galpao-ja-coube.json, na pasta da empresa (cada empresa aprende dos produtos DELA; o galpão dividido tem as duas).
   O que não lê não vira "nada aprendido": a rodada não grava em cima e diz o erro.
   QUANDO: a etapa da madrugada da empresa (lib/checkout/noturna-empresa). Só arquivos locais: nada do Bling.
   O USO (16/12, passo 6c3 — `aplicar`): quando o que já coube passa da conta das medidas, vale o que já coube — com as TRAVAS por
   cima (o norte: "nunca passa de uma TRAVA. Nem do peso (6h), nem do empilhamento da caixa (D4)"; o limite novo corta a observada
   na hora). A tela da posição diz "já couberam N".
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const GPAL = require('./galpao-palete');

const ARQUIVO = 'galpao-ja-coube.json';
const GEOMETRIA_IGUAL_CM = 1;     /* (o norte, 6c: "com até 1 cm de diferença") */
const MAX_POR_PRODUTO = 40;
const MAX_IMPOSSIVEIS = 200;      /* (os que vão na lista da resposta da rodada — o total vai em `nao_fecham`; o arquivo não guarda) */
const FONTES = ['caixas', 'posicao'];

const r1 = (x) => Math.round(x * 10) / 10;
const medidas3 = (c) => (c ? ['l', 'a', 'p'].map((k) => Number(c[k])) : null);
const ordenadas = (c) => { const m = medidas3(c); return m && m.every((x) => x > 0) ? m.slice().sort((x, y) => x - y) : null; };
function mesmaCaixa(x, y) {
  const a = ordenadas(x), b = ordenadas(y);
  return !!(a && b && a.every((v, i) => Math.abs(v - b[i]) <= GPAL.MEDIDA_IGUAL_CM));
}
function mesmoLugar(x, y) {
  return !!(x && y && x.tipo === y.tipo && ['largura', 'fundo', 'altura'].every((k) => Number(x[k]) > 0 && Number(y[k]) > 0 && Math.abs(Number(x[k]) - Number(y[k])) <= GEOMETRIA_IGUAL_CM));
}

/* A OBSERVAÇÃO DE UM ITEM: `item` (o da contagem: endereco, sku, contado_em/contagem_em) e `cap` (lib/galpao-palete ›
   capacidadeDoItem dele) → null (não ensina) | { sku, caixa, lugar, caixas, endereco, contado_em } | { impossivel: true, sku,
   endereco, caixas, volume_caixas, volume_lugar } */
function observacaoDe(item, cap) {
  if (!item || !item.sku || !item.endereco || !cap || cap.caixas == null || FONTES.indexOf(cap.fonte) < 0) return null;
  const tem = Number(cap.tem), lugar = cap.lugar, cx = medidas3(cap.caixa);
  if (!(tem > 0) || !Number.isInteger(tem) || !lugar || !cx || !cx.every((x) => x > 0)) return null;
  if (!(lugar.tipo === 'palete' || lugar.tipo === 'estante') || !['largura', 'fundo', 'altura'].every((k) => Number(lugar[k]) > 0)) return null;
  const volCaixas = tem * cx[0] * cx[1] * cx[2], volLugar = Number(lugar.largura) * Number(lugar.fundo) * Number(lugar.altura);
  const contado = item.contagem_em || item.contado_em || null;
  if (volCaixas > volLugar + 1e-6) {
    return { impossivel: true, sku: item.sku, endereco: item.endereco, contado_em: contado, caixas: tem, volume_caixas: Math.round(volCaixas), volume_lugar: Math.round(volLugar) };
  }
  return { sku: item.sku, caixa: { l: cx[0], a: cx[1], p: cx[2] }, lugar: { tipo: lugar.tipo, largura: r1(Number(lugar.largura)), fundo: r1(Number(lugar.fundo)), altura: r1(Number(lugar.altura)) },
    caixas: tem, endereco: item.endereco, contado_em: contado };
}

/* JUNTAR as observações de uma rodada no que já estava guardado (`guardado`: { produtos: { chave: [entrada] } }) — a mesma chave
   fica com o MAIOR; nova chave entra. `chaveDe`: a chave do produto (lib/galpao-estoque › chaveSku). Não mexe em `guardado`.
   → { produtos, novas, subiram, mantidas } */
function juntar(guardado, observacoes, agora, chaveDe) {
  const em = new Date(agora).toISOString(), chave = typeof chaveDe === 'function' ? chaveDe : (s) => String(s || '').trim().toUpperCase();
  const produtos = {};
  for (const k of Object.keys((guardado && guardado.produtos) || {})) if (Array.isArray(guardado.produtos[k])) produtos[k] = guardado.produtos[k].map((e) => Object.assign({}, e));
  let novas = 0, subiram = 0, mantidas = 0;
  for (const o of observacoes || []) {
    if (!o || o.impossivel) continue;
    const k = chave(o.sku);
    if (!k) continue;
    const lista = produtos[k] || (produtos[k] = []);
    const e = lista.find((x) => mesmaCaixa(x.caixa, o.caixa) && mesmoLugar(x.lugar, o.lugar));
    if (!e) { lista.push({ caixa: o.caixa, lugar: o.lugar, caixas: o.caixas, endereco: o.endereco, contado_em: o.contado_em, em }); novas++; continue; }
    if (o.caixas > e.caixas) { Object.assign(e, { caixas: o.caixas, endereco: o.endereco, contado_em: o.contado_em, em }); subiram++; }
    else mantidas++;
  }
  for (const k of Object.keys(produtos)) {
    if (produtos[k].length > MAX_POR_PRODUTO) produtos[k] = produtos[k].sort((x, y) => (String(x.em) < String(y.em) ? 1 : String(x.em) > String(y.em) ? -1 : 0)).slice(0, MAX_POR_PRODUTO);
  }
  return { produtos, novas, subiram, mantidas };
}

/* O MAIOR QUE JÁ COUBE de um produto, numa caixa e num lugar (os guardados) → null | { caixas, endereco, contado_em, em } */
function melhor(guardado, sku, caixa, lugar, chaveDe) {
  const chave = typeof chaveDe === 'function' ? chaveDe : (s) => String(s || '').trim().toUpperCase();
  const lista = (guardado && guardado.produtos && guardado.produtos[chave(sku)]) || [];
  let m = null;
  for (const e of lista) if (mesmaCaixa(e.caixa, caixa) && mesmoLugar(e.lugar, lugar) && (!m || e.caixas > m.caixas)) m = e;
  return m ? { caixas: m.caixas, endereco: m.endereco || null, contado_em: m.contado_em || null, em: m.em || null } : null;
}

/* 16/12 (passo 6c3) — A CONTA COM O QUE JÁ COUBE. `cap`: lib/galpao-palete › capacidadeDoItem (a conta das medidas); `obs`: o
   `melhor` daquela caixa naquele lugar (ou null); `lim`: os mesmos limites da conta ({ max_camadas, peso_caixa_kg, limite_kg }).
   Vale só pra caixa master (a da posição, a com código, a última do produto — nunca a peça solta). Quando o que já coube passa da
   conta: `caixas` = o que já coube, cortado pelas travas — o empilhamento (as camadas que a caixa aguenta × o máximo por camada,
   em pé ou deitada) e o peso (o limite ÷ o peso de uma caixa); `calculada` = a conta das medidas; `ja_coube` = de onde veio. A
   trava que deixa no máximo a conta: a conta, sem mudar nada. → a capacidade (a mesma, ou uma nova) */
const FONTES_CONTA = ['caixas', 'posicao', 'produto'];
function aplicar(cap, obs, lim) {
  if (!cap || cap.caixas == null || !obs || !(Number(obs.caixas) > 0) || FONTES_CONTA.indexOf(cap.fonte) < 0) return cap;
  const calc = GPAL.cabemDe(cap), L = lim || {};
  let n = Number(obs.caixas), por = null;
  if (L.max_camadas != null && L.max_camadas >= 0) {
    const porCamada = Math.max(Number(cap.por_camada) || 0, (cap.deitada && Number(cap.deitada.por_camada)) || 0), t = Math.floor(L.max_camadas) * porCamada;
    if (n > t) { n = t; por = 'empilhamento'; }
  }
  if (L.peso_caixa_kg > 0 && L.limite_kg != null && L.limite_kg >= 0) {
    const t = Math.floor((L.limite_kg + 1e-9) / L.peso_caixa_kg);
    if (n > t) { n = t; por = 'peso'; }
  }
  if (!(n > calc)) return cap;   /* (o que já coube não passa da conta, ou a trava deixa no máximo a conta) */
  const r = Object.assign({}, cap, { caixas: n, calculada: calc, limitado_por: por, ja_coube: { caixas: Number(obs.caixas), endereco: obs.endereco || null, contado_em: obs.contado_em || null } });
  delete r.deitada;   /* (a deitada é da conta; o que já coube é o número) */
  if (L.peso_caixa_kg > 0) r.peso_kg = Math.round(n * L.peso_caixa_kg * 10) / 10;
  return r;
}

/* o arquivo guardado → { ok, dados } | { ok:false, erro } (o que não existe: nada aprendido ainda) */
function lerArquivo(arq) {
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, dados: { produtos: {} } } : { ok: false, erro: 'não deu pra ler o que já coube (' + ((e && e.message) || e) + ')' }; }
  let j;
  try { j = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'o arquivo do que já coube está ilegível' }; }
  if (!j || typeof j !== 'object' || !j.produtos || typeof j.produtos !== 'object' || Array.isArray(j.produtos)) return { ok: false, erro: 'o arquivo do que já coube está num formato desconhecido' };
  return { ok: true, dados: j };
}

/* A RODADA DA EMPRESA. `o`: { CACHE_DIR, agora?, ehDefeito?, medidas? (() → lib/galpao-medidas › todas()), estoque? (a contagem:
   lib/galpao-estoque › criar) } → { rodar, estado, ler } */
function criar(o) {
  if (!o || !o.CACHE_DIR) throw new Error('lib/galpao-ja-coube: falta CACHE_DIR');
  const GE = require('./galpao-estoque');
  const arq = path.join(o.CACHE_DIR, ARQUIVO);
  const agora = typeof o.agora === 'function' ? o.agora : () => Date.now();
  const ehDefeito = typeof o.ehDefeito === 'function' ? o.ehDefeito : require('./galpao-planta').ehDefeito;
  const lerMedidas = typeof o.medidas === 'function' ? o.medidas : () => require('./galpao-medidas').todas();
  let _est = o.estoque || null, ultima = null;
  const estoque = () => _est || (_est = GE.criar({ arquivo: path.join(o.CACHE_DIR, 'galpao-estoque.json') }));

  /* (a rodada é toda síncrona — arquivos locais —: duas ao mesmo tempo não se cruzam. O que estourar — o disco que não grava —
     vira { ok:false, erro }, nunca derruba a madrugada) */
  async function rodar() {
    try { ultima = Object.assign(rodada(), { fim: new Date(agora()).toISOString() }); }
    catch (e) { ultima = { ok: false, erro: String((e && e.message) || e).slice(0, 200), fim: new Date(agora()).toISOString() }; }
    return ultima;
  }
  function rodada() {
    const pos = estoque().porPosicao({ caixas: true });
    if (!pos || !pos.ok) return { ok: false, erro: (pos && pos.erro) || 'não consegui ler a contagem do galpão' };
    let med = null;
    try { med = lerMedidas(); } catch (e) { med = null; }
    if (!med || med.ok !== true || !med.medidas) return { ok: false, erro: 'as medidas do galpão não leram' };
    if (med.aviso) return { ok: false, erro: 'as medidas do galpão não leram (' + String(med.aviso).slice(0, 120) + ')' };
    const guardado = lerArquivo(arq);
    if (!guardado.ok) return { ok: false, erro: guardado.erro };
    const E = require('./galpao-enderecos');
    const obs = [], impossiveis = [];
    let posicoes = 0, itens = 0, conferir = 0, naoFecham = 0;
    for (const end of Object.keys(pos.posicoes)) {
      if (ehDefeito(end)) continue;
      const e = E.ler(end);
      const predio = e && med.medidas[e.rua + '-' + String(e.predio).padStart(2, '0')];
      const nivel = predio && Array.isArray(predio.niveis_med) ? predio.niveis_med.find((n) => n.nivel === e.nivel) : null;
      posicoes++;
      if (predio && (predio.situacao === 'conferir' || (nivel && nivel.conferir))) { conferir++; continue; }
      for (const it of pos.posicoes[end]) {
        itens++;
        const ob = observacaoDe(Object.assign({ endereco: end }, it), GPAL.capacidadeDoItem(med.medidas, end, it));
        if (!ob) continue;
        if (ob.impossivel) { naoFecham++; if (impossiveis.length < MAX_IMPOSSIVEIS) impossiveis.push(ob); continue; }
        obs.push(ob);
      }
    }
    const j = juntar(guardado.dados, obs, agora(), GE.chaveSku);
    if (j.novas || j.subiram) gravarAtomico(arq, JSON.stringify({ versao: 1, produtos: j.produtos }));
    return { ok: true, posicoes, itens, conferir, observadas: obs.length, novas: j.novas, subiram: j.subiram, mantidas: j.mantidas, nao_fecham: naoFecham, impossiveis,
      produtos: Object.keys(j.produtos).length };
  }
  return {
    rodar,
    estado: () => ({ ok: true, rodando: false, ultima }),
    ler: () => lerArquivo(arq),
  };
}

/* a linha da etapa da madrugada */
function texto(r) {
  if (!r || typeof r !== 'object') return '✗ sem resposta';
  if (!r.ok) return '✗ ' + (r.erro || 'sem resposta');
  return r.observadas + ' observação(ões) em ' + r.posicoes + ' posição(ões) contada(s): ' + r.novas + ' nova(s), ' + r.subiram + ' subiram, ' +
    r.mantidas + ' iguais ou menores' + (r.nao_fecham ? ' · ' + r.nao_fecham + ' não fecham pelo volume (medida ou contagem errada)' : '') +
    (r.conferir ? ' · ' + r.conferir + ' posição(ões) em prédio com medida pra conferir (fora)' : '') + ' · ' + r.produtos + ' produto(s) com o que já coube';
}

module.exports = { ARQUIVO, GEOMETRIA_IGUAL_CM, MAX_POR_PRODUTO, mesmaCaixa, mesmoLugar, observacaoDe, juntar, melhor, aplicar, lerArquivo, criar, texto };
