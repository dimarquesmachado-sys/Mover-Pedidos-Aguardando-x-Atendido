'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/galpao-sku-trocado.js — O SKU TROCADO NO BLING: O WMS ACOMPANHA SOZINHO (30/12/2026)

   O dono, na madrugada de 30/12, um dia depois de a equipe contar 13 lixas: "e o sku no BLing tb tava errado , ajustei tb". A contagem do galpão é guardada pelo SKU: com o código
   novo o produto apareceria sem lugar nenhum, a separação não o acharia, e contar de novo daria em dobro. O id do produto no Bling não muda: é por ele que se sabe.

   Quem chama é lib/checkout/produtos-novos-indice, que de 10 em 10 minutos já lê os produtos alterados no Bling (nenhuma chamada a mais): o contado aqui com o mesmo id e outro
   código passa pro código novo — a contagem (lib/galpao-estoque › trocarSku) e o que é guardado por SKU ao lado dela: a 🏠 casa fixada, o peso e a medida informados, a medida do
   que não coube, a da peça solta que a equipe mediu, o que já coube, o peso lido do Bling (o da madrugada e o da tabela do catálogo) e as aprovações. As listas de separação e os pedidos de antes seguem achando o produto (galpao-estoque › skuDeHoje).

   É tudo ou nada: se um arquivo ao lado ou a contagem não ler ou não gravar, tudo fica com o código velho e a próxima passada tenta de novo.
   Quando não dá pra saber (o código novo já é de outro produto, a mesma posição com os dois códigos, o produto em 2+ volumes), nada muda e o motivo sai em `pendentes`.

   acompanhar({ CACHE_DIR, produtos: [{ id, codigo, situacao? }], agora? }) → { ok, trocados: [{ de, para }], pendentes: [{ id, de, para, motivo }] } | { ok: false, erro }
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const { criar, chaveSku } = require('./galpao-estoque');
const VOL = require('./produto-volumes');
const { trocaDeCodigo } = require('./galpao-catalogo');

const porQuando = (a, b) => (String((a && a.quando) || '') < String((b && b.quando) || '') ? -1 : 1);
/* o arquivo, a coleção por SKU, e o que fazer se o código novo já tem o dele (sem `junta`: fica o do código novo) */
const AO_LADO = [
  ['galpao-casas-fixas.json', 'fixas'],
  ['galpao-pesos.json', 'skus'],   /* (Codex #2539: sem ele, a trava do peso da posição ficava sem a conta até a madrugada) */
  ['produto-peso-medida.json', 'skus'],
  ['produto-nao-coube.json', 'skus'],
  ['galpao-medida-peca.json', 'skus'],
  ['galpao-ja-coube.json', 'produtos', (a, b) => a.concat(b)],
  ['galpao-aprovacoes.json', 'aprovacoes', (a, b) => a.concat(b).sort(porQuando)],
];
/* o que mudaria num arquivo → { arq, antes, depois } | null (nada dele aqui) | lança (não leu). Só lê: quem grava é o `migrar` */
function mudanca(dir, [nome, campo, junta], k0, k1, id, codigos) {
  const arq = path.join(dir, nome);
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return null; throw new Error('não consegui ler ' + nome); }
  let d = null;
  try { d = JSON.parse(txt); } catch (e) { d = null; }
  const m = d && d[campo];
  if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Error('não consegui ler ' + nome);
  if (!Object.prototype.hasOwnProperty.call(m, k0)) return null;
  /* (Codex #2539) o que está no código novo só fica se for DESTE produto: o de outro (o `id` dele diz) vai pro código em que o outro está agora; sem saber qual, o lido do Bling se lê de
     novo, e o que a equipe informou segura a troca */
  const outro = (r) => r && typeof r === 'object' && !Array.isArray(r) && r.id != null && String(r.id) !== id;
  if (outro(m[k0])) return null;
  if (outro(m[k1])) {
    const k2 = chaveSku(codigos.get(String(m[k1].id)));
    if (k2 && k2 !== k1) { if (!m[k2]) m[k2] = m[k1]; } else if (nome !== 'galpao-pesos.json') throw new Error('o que está em ' + nome + ' com o código ' + k1 + ' é de outro produto do Bling');
    m[k1] = m[k0];
  } else if (!Object.prototype.hasOwnProperty.call(m, k1)) m[k1] = m[k0]; else if (junta) m[k1] = junta(m[k0], m[k1]);
  delete m[k0];
  return { arq, antes: txt, depois: JSON.stringify(d) };
}
/* (Codex #2539) TUDO OU NADA: os arquivos ao lado e a contagem. Um que não lê para antes de qualquer gravação; uma gravação que falha (deles ou da contagem) devolve os outros ao que eram —
   o peso no código novo com o estoque ainda no velho deixava a trava do peso da posição sem a conta → o que o trocarSku respondeu */
function migrar(dir, E, x, agora, codigos) {
  const k0 = x.de, k1 = chaveSku(x.para), feitos = [];
  const mudancas = (k0 === k1 ? [] : AO_LADO.map((a) => mudanca(dir, a, k0, k1, x.id, codigos))).concat([trocaDeCodigo(dir, x.id, codigos, agora == null ? Date.now() : agora), require('./galpao-trocados').trocaDeCodigo(dir, k0, k1)]).filter(Boolean);
  try {
    for (const m of mudancas) { gravarAtomico(m.arq, m.depois); feitos.push(m); }
    const r = E.trocarSku(Object.assign({ agora }, x));
    if (!r.ok) throw new Error(r.erro);
    return r;
  } catch (e) {
    for (const m of feitos) { try { gravarAtomico(m.arq, m.antes); } catch (_) { /* (segue devolvendo os outros; o motivo que sai é o da falha) */ } }
    throw e;
  }
}

function acompanhar(o) {
  const dir = o && o.CACHE_DIR, arquivo = path.join(String(dir || ''), 'galpao-estoque.json');
  if (!dir || !fs.existsSync(arquivo)) return { ok: true, trocados: [], pendentes: [] };   /* (sem WMS) */
  const E = criar({ arquivo }), agora = typeof o.agora === 'function' ? o.agora() : undefined;
  const vivos = (Array.isArray(o.produtos) ? o.produtos : []).filter((p) => p && p.situacao !== 'E'), t = E.trocasDeSku(vivos);
  if (!t.ok) return { ok: false, erro: t.erro };
  const trocados = [], codigos = new Map(vivos.filter((p) => p.id != null && String(p.codigo || '').trim()).map((p) => [String(p.id).trim(), String(p.codigo).trim()]));
  let fila = [].concat(...t.trocas.map((x) => x.de.map((de) => ({ id: x.id, de, para: x.para })))), pendentes = [];
  /* a troca em cadeia (A vira B, e o B de antes vira C): a que espera a outra sair do caminho vai na volta seguinte */
  for (let andou = true; andou && fila.length;) {
    andou = false; pendentes = [];
    const resta = [];
    for (const x of fila) {
      let r;
      try {
        /* (Codex #2539) o registro dos volumes decide, não só o que está contado: com a caixa 2 ainda por contar, a troca deixaria o código novo como produto de um volume só */
        r = [x.de, x.para].some((s) => VOL.volumesDe(dir, s) !== 1) ? { ok: false, erro: 'o produto tem mais de um volume (ou o registro deles não lê): troque o código dele à mão no WMS' } : E.trocarSku(Object.assign({ soVer: true }, x));
        if (r.ok) r = migrar(dir, E, x, agora, codigos);
      } catch (e) { r = { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
      if (r.ok) { andou = true; trocados.push({ de: r.de, para: r.para }); } else { resta.push(x); pendentes.push({ id: x.id, de: x.de, para: x.para, motivo: r.erro }); }
    }
    fila = resta;
  }
  const s = E.soltarCodigos(vivos);
  if (!s.ok) return { ok: false, erro: s.erro };
  return { ok: true, trocados, pendentes };
}

module.exports = { acompanhar };
