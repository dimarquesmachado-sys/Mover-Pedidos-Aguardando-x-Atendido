'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/galpao-medida-peca.js — A MEDIDA DA PEÇA SOLTA COMO ELA ESTÁ GUARDADA, TIRADA PELA EQUIPE (01/01/2027)

   Medido na produção: 104 produtos de peça solta com mais peças contadas do que o volume da posição comporta (4.801 folhas de lixa onde a conta
   dizia caber 222). A medida do Bling é a da EMBALAGEM DE ENVIO — a que calcula o frete —, não a da peça na estante. O dono: "Se precisar, manda
   medir novamente. Coloca na rotina de tarefas dos funcionários."

   A folha de lixa não se mede uma a uma: a equipe junta um MONTE (ou pega 1 peça, se for grande), conta quantas são e mede o monte. A conta do
   quanto cabe usa o monte como se fosse uma caixa com `n` peças (lib/galpao-palete › capacidadeDoItem).

   ⚠️ VALE SÓ NO WMS. Nada daqui vai pro Bling, nem por um botão do admin: lá a medida é a do frete, e a do monte daria frete errado nos anúncios.
   (A medida de UMA peça embalada, a que pode ir pro Bling, é outra: lib/produto-peso-medida e lib/produto-nao-coube.)
   O produto em 2+ volumes fica fora: cada caixa dele tem a medida dela (lib/produto-volumes-caixas).

   O arquivo, por empresa: <CACHE_DIR>/galpao-medida-peca.json
     { skus: { "ABC": { id, n, medida: { l, a, p }, por, em, estranho? } }, historico: [ { em, por, sku, de, para } ] }
     O `id` é o do produto no Bling: o SKU reaproveitado noutro produto não herda a medida.

     ler(dir)                      → { ok, skus, historico } | { ok: false, erro } (não lê: nunca vira "ninguém mediu")
     daPeca(dir, { sku, id })      → { l, a, p, n, equipe: true } (o monte, pra conta) | null (ninguém mediu, ou não leu: vale a do Bling)
     paraTela(dir, { sku, id })    → { n, medida, por, em } | null
     precisaMedir(dir, item, cap)  → true: a peça solta que passa do volume com a medida do BLING (`cap` = a capacidadeDoItem dela)
     definir(dir, sku, { id, n, medida, contra?, confirmo }, por, agora) → { ok, sku, n, medida, igual? } | { ok: false, st, erro, confirmar? }
       `contra` = { tem, lugar: { largura, fundo, altura } }, a posição que a pessoa tem na frente: só entra na conferência, não é gravado. Se com a
       medida nova elas ainda não caberiam ali, é ESTRANHO (volta com `confirmar`), nunca recusado: pode ser a contagem ou a medida da posição.
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const NOME = 'galpao-medida-peca.json', MAX_N = 10000, MAX_HIST = 1000;
const arquivo = (dir) => path.join(dir, NOME);
const chave = (sku) => String(sku == null ? '' : sku).trim().toUpperCase();
const medidaValida = (m) => require('./galpao-estoque').medidaValida(m);
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const br = (n) => String(n).replace('.', ',');

/* quantas peças tem o monte: inteiro de 1 a MAX_N → número | null */
function nValido(v) {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  return /^\d{1,5}$/.test(s) && Number(s) > 0 && Number(s) <= MAX_N ? Number(s) : null;
}
function valido(x) {
  const n = x && typeof x === 'object' && !Array.isArray(x) ? nValido(x.n) : null, m = n ? medidaValida(x.medida) : null;
  return m ? Object.assign({ id: x.id != null && x.id !== '' ? String(x.id) : null, n, medida: m, por: typeof x.por === 'string' ? x.por : null, em: typeof x.em === 'string' ? x.em : null }, x.estranho === true ? { estranho: true } : {}) : null;
}

/* (guardado enquanto o arquivo não muda: o espaço e as tarefas perguntam produto por produto) */
const _lidos = new Map();
function ler(dir) {
  const f = arquivo(dir), nao = (erro) => ({ ok: false, erro });
  let st;
  try { st = fs.statSync(f); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, skus: {}, historico: [] } : nao('não deu pra ler as medidas das peças tiradas no galpão'); }
  const marca = st.ino + ':' + st.mtimeMs + ':' + st.size, g = _lidos.get(f);
  if (g && g.marca === marca) return g.r;
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return nao('o arquivo das medidas das peças tiradas no galpão está ilegível'); }
  if (!j || typeof j !== 'object' || !j.skus || typeof j.skus !== 'object' || Array.isArray(j.skus)) return nao('o arquivo das medidas das peças tiradas no galpão está num formato desconhecido');
  const skus = {};
  for (const k of Object.keys(j.skus)) {
    const x = valido(j.skus[k]);
    if (!k || k !== chave(k) || !x) return nao('o arquivo das medidas das peças tiradas no galpão tem um produto inválido: ' + String(k).slice(0, 20));
    skus[k] = x;
  }
  const r = { ok: true, skus, historico: Array.isArray(j.historico) ? j.historico.filter((h) => h && typeof h === 'object') : [] };
  _lidos.set(f, { marca, r });
  return r;
}

/* o produto em 2+ volumes (ou uma caixa dele)? O registro que não lê: não se sabe — conta como se fosse (não pede a medida errada) */
function emVolumes(dir, k) {
  const VOL = require('./produto-volumes'), l = VOL.ler(dir), c = VOL.lerCodigo(k), v = (s) => l.skus[s] && l.skus[s].volumes >= 2;
  return !l.ok || !!(v(k) || (c && v(chave(c.sku))));
}
/* o medido DESTE produto: o do SKU, se for o mesmo cadastro do Bling */
function doProduto(dir, o) {
  const k = chave(o && o.sku), l = k ? ler(dir) : null;
  if (!l || !l.ok || !tem(l.skus, k)) return null;
  const x = l.skus[k];
  if (x.id && o.id != null && String(o.id) !== '' && x.id !== String(o.id)) return null;
  return emVolumes(dir, k) ? null : x;
}
function daPeca(dir, o) { const x = doProduto(dir, o); return x ? { l: x.medida.l, a: x.medida.a, p: x.medida.p, n: x.n, equipe: true } : null; }
function paraTela(dir, o) { const x = doProduto(dir, o); return x ? { n: x.n, medida: x.medida, por: x.por, em: x.em } : null; }
function precisaMedir(dir, item, cap) {
  const k = chave(item && item.sku);
  return !!(k && cap && cap.impossivel === true && cap.equipe !== true && ler(dir).ok && !emVolumes(dir, k));
}

function definir(dir, sku, d, por, agora) {
  const nao = (st, erro, mais) => Object.assign({ ok: false, st, erro }, mais || {});
  const k = chave(sku), o = d || {};
  if (!k || k.length > 60) return nao(400, 'falta o SKU do produto');
  const n = nValido(o.n), m = medidaValida(o.medida);
  if (!n) return nao(400, 'quantas peças tem o monte? De 1 a ' + MAX_N.toLocaleString('pt-BR') + ', número inteiro');
  if (!m) return nao(400, 'a largura, a altura e a profundidade do monte, em centímetros (ex.: 30,5)');
  const l = ler(dir);
  if (!l.ok) return nao(500, l.erro);   /* (gravar por cima apagaria o que os outros mediram) */
  if (emVolumes(dir, k)) return nao(409, k + ' vem em mais de um volume: a medida é a de cada caixa dele');
  const c = o.contra && typeof o.contra === 'object' ? o.contra : null, estranho = [];
  if (c && Number(c.tem) > 0 && require('./galpao-palete').passaDoLugar(Number(c.tem), { l: m.l, a: m.a, p: m.p, n }, c.lugar)) estranho.push('com essa medida, as ' + Number(c.tem).toLocaleString('pt-BR') + ' que estão aqui ainda não caberiam nesta posição. Contou as peças do monte e mediu ele inteiro?');
  if (estranho.length && o.confirmo !== true) return nao(409, estranho.join(' · '), { confirmar: estranho });
  const id = o.id != null && o.id !== '' ? String(o.id) : null, antes = tem(l.skus, k) ? l.skus[k] : null;
  const novo = Object.assign({ id, n, medida: m, por: String(por || '').slice(0, 60) || null, em: new Date(agora == null ? Date.now() : agora).toISOString() }, estranho.length ? { estranho: true } : {});
  const igual = !!(antes && antes.id === id && antes.n === n && ['l', 'a', 'p'].every((x) => antes.medida[x] === m[x]));
  const limpo = (x) => (x ? { id: x.id, n: x.n, medida: x.medida } : null);
  const skus = Object.assign({}, l.skus, { [k]: novo }), historico = l.historico.concat([{ em: novo.em, por: novo.por, sku: k, de: limpo(antes), para: limpo(novo) }]).slice(-MAX_HIST);
  try { fs.mkdirSync(dir, { recursive: true }); require('./escrita-atomica').gravarAtomico(arquivo(dir), JSON.stringify({ skus, historico })); } catch (e) { return nao(500, 'não deu pra gravar a medida — tente de novo'); }
  return Object.assign({ ok: true, sku: k, n, medida: m }, igual ? { igual: true } : {});
}
/* "100 peças = 23 × 28 × 5 cm" */
const texto = (x) => x.n.toLocaleString('pt-BR') + (x.n === 1 ? ' peça' : ' peças') + ' = ' + br(x.medida.l) + ' × ' + br(x.medida.a) + ' × ' + br(x.medida.p) + ' cm';

module.exports = { NOME, MAX_N, arquivo, ler, daPeca, paraTela, precisaMedir, definir, texto };
