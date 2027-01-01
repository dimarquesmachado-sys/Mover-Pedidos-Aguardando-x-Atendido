'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/galpao-caixas-conferir.js — AS CAIXAS FECHADAS QUE NÃO PODEM ESTAR TODAS ALI (01/01/2027)

   Medido na produção: a E-03-05-02 tinha 120 caixas que, pela medida delas, ocupariam 8 vezes o espaço da posição; a A-11-05-01, 7,8; a E-02-06-02,
   6,5. A medida da caixa estava certa (46 × 24 × 64 cm): o que entrou errado foi o "peças por caixa" — o produto é um pacote de 10 lixas, e o 10 do
   pacote virou "10 peças por caixa". 200 pacotes viraram 20 caixas (e 20 etiquetas) onde há 1 ou 2. O dono: "Se precisar, manda medir novamente. Coloca
   na rotina de tarefas dos funcionários."

   Isto só ACHA (pelo volume: o que não depende do jeito de empilhar) e guarda o "está certo" de quem conferiu. Quem acerta é a pessoa, na posição
   (painel/acertar-caixas-galpao): quantas caixas são de verdade (lib/galpao-estoque › acertarCaixas — o total de peças não muda).

   LIMITE: as caixas somam mais que 1,25 × o espaço útil da posição. De 1,07 a 1,18 são as joelheiras e afins (o fardo cede, o palete passa um pouco da
   beirada): não é erro, e pedir pra conferir seria barulho.
   A conta é a das caixas DESTA empresa: o que a vizinha tem na mesma posição só deixaria mais cheio.

   Por empresa: <CACHE_DIR>/galpao-caixas-conferidas.json  { itens: { "E-03-05-02|SKU": { ass, por, em } } }
     `ass` = a assinatura do que a pessoa viu (peças, caixas e medidas): mudou qualquer uma, a conferência não vale mais.

     quais({ medidas, posicoes, conferidos? }) → [{ endereco, vezes, itens: [{ sku, qtd, caixas, medida, ass }] }] — a pior primeiro; só os produtos não conferidos
     aoLancar({ medidas, endereco, itens, sku, caixas, medida, somar }) → { vezes, caixas } | null — ANTES de gravar: as caixas que a pessoa disse deixam a posição acima do
       LIMITE? `itens`: o que está lá agora (o deste SKU sai da conta, é o que vai ser trocado; com `somar`, fica: são caixas que chegam). Avisa só quando é ESTE
       lançamento que estoura (sozinho, ou somado ao que ainda cabia): o erro de outro produto da posição não cai em quem lança certo
     ler(dir) → { ok, itens } | { ok: false, erro } · conferir(dir, { endereco, sku, ass }, por, agora) → { ok } | { ok: false, st, erro }
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const NOME = 'galpao-caixas-conferidas.json', LIMITE = 1.25, MAX = 2000;
const arquivo = (dir) => path.join(dir, NOME);
const chave = (sku) => String(sku == null ? '' : sku).trim().toUpperCase();
const par = (endereco, sku) => String(endereco) + '|' + chave(sku);

/* as caixas fechadas de um item contado → { caixas, pecas, volume, medida (a 1ª), ass } | null (não é caixa fechada, ou falta alguma medida: não se sabe) */
function caixasDoItem(it) {
  if (!it || !it.sku || !(Number(it.qtd) > 0)) return null;
  const vol = (m) => (m ? Number(m.l) * Number(m.a) * Number(m.p) : NaN), txt = (m) => [m.l, m.a, m.p].join('x');
  if (Array.isArray(it.lpn) && it.lpn.length) {
    const cs = Array.isArray(it.caixas) ? it.caixas : [], v = cs.reduce((s, c) => s + vol(c && c.medida), 0);
    if (cs.length !== it.lpn.length || !(v > 0)) return null;
    return { caixas: cs.length, pecas: Number(it.qtd), volume: v, medida: cs[0].medida, ass: [it.qtd, cs.length].concat([...new Set(cs.map((c) => c.pecas + ':' + txt(c.medida)))].sort()).join('/') };
  }
  if (it.master !== true || !it.medida || !(Number(it.por_caixa) > 1)) return null;
  const f = require('./galpao-forma-item').formaDoItem(Object.assign({}, it, { qtd: Number(it.qtd), por_caixa: Number(it.por_caixa) })), v = vol(it.medida);
  if (!f || !(f.caixas > 0) || !(v > 0)) return null;
  return { caixas: f.caixas, pecas: f.caixas * Number(it.por_caixa), volume: f.caixas * v, medida: it.medida, ass: [it.qtd, f.caixas, it.por_caixa + ':' + txt(it.medida)].join('/') };
}
/* o espaço útil da posição, em cm³ → número | null (sem medida, ou com medida pra conferir: não se sabe) */
function espacoDe(medidas, codigo) {
  const e = require('./galpao-enderecos').ler(codigo), p = e && medidas ? medidas[e.rua + '-' + String(e.predio).padStart(2, '0')] : null;
  const n = p && Array.isArray(p.niveis_med) ? p.niveis_med.find((x) => x.nivel === e.nivel) : null;
  if (!n || p.situacao === 'conferir' || n.conferir) return null;
  const l = require('./galpao-palete').lugarDoNivel(p, n);
  if (!l || l.motivo || (l.tipo !== 'palete' && l.tipo !== 'estante') || !['largura', 'fundo', 'altura'].every((k) => Number(l[k]) > 0)) return null;
  return Number(l.largura) * Number(l.fundo) * Number(l.altura);
}
function daPosicao(medidas, endereco, itens, conferidos) {
  const cs = (Array.isArray(itens) ? itens : []).map((it) => ({ it, c: caixasDoItem(it) })).filter((x) => x.c);
  const espaco = cs.length ? espacoDe(medidas, endereco) : null;
  if (!espaco) return null;
  const vezes = cs.reduce((s, x) => s + x.c.volume, 0) / espaco;
  if (!(vezes > LIMITE)) return null;
  const ja = conferidos || {};
  /* (1 caixa só não tem o que dividir: o erro está nas outras) */
  const falta = cs.filter((x) => { const g = Object.prototype.hasOwnProperty.call(ja, par(endereco, x.it.sku)) ? ja[par(endereco, x.it.sku)] : null; return x.c.caixas > 1 && !(g && g.ass === x.c.ass); });
  return falta.length ? { endereco, vezes: Math.round(vezes * 10) / 10, itens: falta.map((x) => ({ sku: x.it.sku, qtd: Number(x.it.qtd), pecas: x.c.pecas, caixas: x.c.caixas, medida: x.c.medida, ass: x.c.ass })) } : null;
}
function aoLancar(o) {
  const x = o || {}, n = Number(x.caixas), m = require('./galpao-estoque').medidaValida(x.medida), espaco = m && Number.isInteger(n) && n > 1 ? espacoDe(x.medidas, x.endereco) : null;
  if (!espaco) return null;
  const la = (Array.isArray(x.itens) ? x.itens : []).filter((it) => it && (x.somar === true || chave(it.sku) !== chave(x.sku))).map(caixasDoItem).filter(Boolean).reduce((s, c) => s + c.volume, 0);
  const seu = n * m.l * m.a * m.p, teto = LIMITE * espaco;
  return seu > teto || (la <= teto && la + seu > teto) ? { vezes: Math.round(((la + seu) / espaco) * 10) / 10, caixas: n } : null;
}
function quais(o) {
  const x = o || {}, ps = x.posicoes || {};
  return Object.keys(ps).map((e) => daPosicao(x.medidas, e, ps[e], x.conferidos)).filter(Boolean).sort((a, b) => b.vezes - a.vezes || (a.endereco < b.endereco ? -1 : 1));
}

function ler(dir) {
  let t;
  try { t = fs.readFileSync(arquivo(dir), 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, itens: {} } : { ok: false, erro: 'não deu pra ler as caixas já conferidas' }; }
  try { const j = JSON.parse(t); if (j && j.itens && typeof j.itens === 'object' && !Array.isArray(j.itens)) return { ok: true, itens: j.itens }; } catch (e) { /* (abaixo) */ }
  return { ok: false, erro: 'o arquivo das caixas já conferidas está ilegível' };
}
function conferir(dir, o, por, agora) {
  const nao = (st, erro) => ({ ok: false, st, erro }), x = o || {};
  if (!x.endereco || !chave(x.sku) || !x.ass) return nao(400, 'falta a posição ou o produto');
  const l = ler(dir);
  if (!l.ok) return nao(500, l.erro);   /* (gravar por cima apagaria o que os outros conferiram) */
  const itens = Object.assign({}, l.itens, { [par(x.endereco, x.sku)]: { ass: String(x.ass), por: String(por || '').slice(0, 60) || null, em: new Date(agora == null ? Date.now() : agora).toISOString() } });
  const ks = Object.keys(itens);
  if (ks.length > MAX) ks.sort((a, b) => (String(itens[a].em) < String(itens[b].em) ? -1 : 1)).slice(0, ks.length - MAX).forEach((k) => delete itens[k]);
  try { fs.mkdirSync(dir, { recursive: true }); require('./escrita-atomica').gravarAtomico(arquivo(dir), JSON.stringify({ itens })); } catch (e) { return nao(500, 'não deu pra gravar — tente de novo'); }
  return { ok: true };
}

module.exports = { NOME, LIMITE, arquivo, caixasDoItem, espacoDe, daPosicao, aoLancar, quais, ler, conferir };
