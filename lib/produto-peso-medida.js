'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/produto-peso-medida.js — O PESO E A MEDIDA QUE O ESTOQUISTA INFORMA, DO PRODUTO SEM ELES NO BLING (24/12/2026)

   O dono: "se o produto no Bling tá sem peso e medida, quando o estoquista bipar o produto pra incluir no WMS, vai pedir pra ele medir e
   pesar, certo?" … "obrigatório, se tiver sem peso e sem medidas, pede pro estoquista fazer isso. Coloca um aviso, ATENÇÃO, favor
   informar os dados reais do produto" … "senão eles informam qqer besteira, e esses dados são enviados depois do Bling pros
   marketpalces, pode dar erro, problema de frete, infração, e problemas até de suspensão de conta."

   É o peso e a medida de UMA PEÇA (com a embalagem dela) — não os da caixa master, nem os de cada caixa do produto em 2+ volumes
   (lib/produto-volumes-caixas). Pede uma vez só: informado, vale pra todo mundo.

   O BLING MANDA: o que está aqui só vale onde o Bling não tem (peso: lib/galpao-pesos; medida: a tabela, lib/galpao-catalogo). O peso
   ou a medida que entrar no Bling depois passa por cima sozinho. Daqui NADA vai pro Bling sem o admin conferir.

   CONTRA "QUALQUER BESTEIRA" (`conferir`): o impossível é recusado (mais pesado que ferro maciço, mais leve que ar); o estranho — peso
   de grama digitado como quilo, milímetro como centímetro, as três medidas iguais, leve ou pesado demais pro tamanho — volta com o
   motivo, e só grava se a pessoa confirmar que mediu (`confirmo`; fica marcado `estranho`, pro admin ver primeiro).

   O arquivo, por empresa: <CACHE_DIR>/produto-peso-medida.json
     { skus: { "ABC": { id, kg, medida: { l, a, p }, por, em, estranho? } }, historico: [ { em, por, sku, de, para } ] }

     ler(dir)                 → { ok, skus, historico } | { ok: false, erro } (não lê: nunca vira "ninguém informou")
     falta(dir, prod)         → ['kg', 'medida'] — o que o produto (o DETALHE do Bling) não tem lá nem aqui ([] = tem tudo) | null: não se
                                sabe (o detalhe veio sem os campos, ou o arquivo daqui não lê) — quem pergunta não obriga ninguém
     doBling(prod)            → { kg?, medida? } — o que o detalhe do Bling TEM (em kg e cm), pra conta de `conferir` | null
     conferir({ kg, medida }, outra?) → { erro } | { estranho: [frases] } — `outra` = o que já se tem do que não foi informado agora (o do
                                Bling; sem ele, o informado antes): o peso de agora contra a medida de lá (e o contrário). Que não bate é
                                ESTRANHO, nunca erro: pode ser o de lá que está errado, e o estoquista não tem como consertar ali
     definir(dir, sku, { id, kg, medida, confirmo, bling? }, por, agora) → { ok, sku, kg, medida, igual? } | { ok: false, st, erro, confirmar? }
     pesoComInformado(dir, pz) → o `pz` de lib/galpao-pesos › lerArquivo com o informado onde o Bling não tem peso
     medidaDe(dir, { id, codigo }) → { l, a, p } | null
   PRO ADMIN (24/12, a lista ⚖️ Peso e medida — lib/checkout/rotas-peso-medida-admin): `em` = a hora do que a tela mostrou; mudou depois: 409
     lista(dir)               → { ok, itens: [{ sku, id, kg?, medida?, por, em, estranho?, bling? }] } — os que faltam mandar primeiro (os
                                estranhos no alto), depois os mandados, do mais novo pro mais velho
     marcarBling(dir, sku, em, { por, o_que }, agora) → o que foi mandado pro Bling (o informado de novo perde a marca)
     apagar(dir, sku, em, por, agora) → tira o informado: o próximo bipe pede de novo (o histórico guarda)
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const NOME = 'produto-peso-medida.json';
const MAX_KG = 500, MAX_HIST = 1000;
const chave = (sku) => String(sku == null ? '' : sku).trim().toUpperCase();
const arquivo = (dir) => path.join(dir, NOME);
const medidaValida = (m) => require('./galpao-estoque').medidaValida(m);
const br = (n) => String(n).replace('.', ',');
const texto = (m) => br(m.l) + ' × ' + br(m.a) + ' × ' + br(m.p) + ' cm';

/* o peso de UMA peça: 1 grama (0,001) a MAX_KG, até 3 casas → kg | null */
function kgValido(v) {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim().replace(',', '.') : '';
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(s)) return null;
  const n = Number(s);
  return n >= 0.001 && n <= MAX_KG ? n : null;
}

function valido(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const o = {};
  if (x.kg != null) { const k = kgValido(x.kg); if (k === null) return null; o.kg = k; }
  if (x.medida != null) { const m = medidaValida(x.medida); if (!m) return null; o.medida = m; }
  if (o.kg == null && !o.medida) return null;
  return Object.assign(o, { id: x.id != null && x.id !== '' ? String(x.id) : null, por: typeof x.por === 'string' ? x.por : null, em: typeof x.em === 'string' ? x.em : null }, x.estranho === true ? { estranho: true } : {},
    x.bling && typeof x.bling === 'object' && typeof x.bling.em === 'string' ? { bling: { em: x.bling.em, por: typeof x.bling.por === 'string' ? x.bling.por : null, o_que: x.bling.o_que === 'ja_tinha' ? 'ja_tinha' : 'mandado' } } : {});
}

/* (a leitura fica guardada enquanto o arquivo não muda: o 🗺️ Mapa e a sugestão perguntam produto por produto. Quem grava trabalha numa cópia) */
const _lidos = new Map();
function ler(dir) {
  const f = arquivo(dir);
  let st;
  try { st = fs.statSync(f); } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, skus: {}, historico: [] };
    return { ok: false, erro: 'não deu pra ler o peso e a medida informados no WMS' };
  }
  const marca = st.ino + ':' + st.mtimeMs + ':' + st.size, g = _lidos.get(f);
  if (g && g.marca === marca) return g.r;
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return { ok: false, erro: 'o arquivo do peso e da medida informados no WMS está ilegível' }; }
  if (!j || typeof j !== 'object' || !j.skus || typeof j.skus !== 'object' || Array.isArray(j.skus)) return { ok: false, erro: 'o arquivo do peso e da medida informados no WMS está num formato desconhecido' };
  const skus = {};
  for (const k of Object.keys(j.skus)) {
    const x = valido(j.skus[k]);
    if (!k || k !== chave(k) || !x) return { ok: false, erro: 'o arquivo do peso e da medida informados no WMS tem um produto inválido: ' + String(k).slice(0, 20) };
    skus[k] = x;
  }
  const r = { ok: true, skus, historico: Array.isArray(j.historico) ? j.historico.filter((h) => h && typeof h === 'object') : [] };
  _lidos.set(f, { marca, r });
  return r;
}

/* o informado DESTE produto: o do SKU, se for o mesmo cadastro do Bling (o SKU reaproveitado noutro produto não herda) */
function doProduto(skus, sku, id) {
  const x = Object.prototype.hasOwnProperty.call(skus, chave(sku)) ? skus[chave(sku)] : null;
  if (!x) return null;
  return x.id && id != null && String(id) !== '' && x.id !== String(id) ? null : x;
}

function falta(dir, prod) {
  if (!prod || !prod.codigo) return null;
  const temPeso = prod.pesoBruto !== undefined || prod.pesoLiquido !== undefined;
  if (!temPeso || !prod.dimensoes || typeof prod.dimensoes !== 'object') return null;   /* (o detalhe sem os campos: não se sabe) */
  const { pesoDe } = require('./galpao-pesos'), { dimDoBling } = require('./checkout/medida-produto');
  const r = [];
  if (pesoDe(prod.pesoBruto) == null && pesoDe(prod.pesoLiquido) == null) r.push('kg');
  const d = dimDoBling(prod); if (!d || d.u !== 1) r.push('medida');   /* (30/12: a medida que não está em centímetros a tabela também não usa — a tarefa ⚖️ pedia, e a tela não) */
  if (!r.length) return r;
  const l = ler(dir);
  if (!l.ok) return null;
  const x = doProduto(l.skus, prod.codigo, prod.id);
  return x ? r.filter((c) => (c === 'kg' ? x.kg == null : !x.medida)) : r;
}

/* a densidade de verdade: a espuma ~15 kg/m³, o ferro maciço 7.870, o chumbo 11.340 */
function doBling(prod) {
  if (!prod) return null;
  const { pesoDe } = require('./galpao-pesos'), { dimDoBling } = require('./checkout/medida-produto');
  const kg = pesoDe(prod.pesoBruto) || pesoDe(prod.pesoLiquido), d = dimDoBling(prod), r = {};
  if (kg != null && kgValido(Math.round(kg * 1000) / 1000) !== null) r.kg = Math.round(kg * 1000) / 1000;
  if (d && d.u === 1) { const um = (x) => Math.round(x * 10) / 10, m = medidaValida({ l: um(d.l), a: um(d.a), p: um(d.p) }); if (m) r.medida = m; }   /* (unidade 1 = centímetro — lib/checkout/medida-produto; outra: fora da conta) */
  return Object.keys(r).length ? r : null;
}

/* Codex #1700: `kgDaOutra` = quem valida o peso GRAVADO da outra metade (a caixa aceita até 2000 kg; o padrão é o da peça, até 500) */
function conferir(d, outra, kgDaOutra) {
  const kg = d && d.kg, m = d && d.medida, estranho = [];
  if (kg > 60) estranho.push(br(kg) + ' kg numa peça só: é isso mesmo? O peso é em QUILOS (500 gramas = 0,5)');
  if (m) {
    if (Math.max(m.l, m.a, m.p) > 200) estranho.push(texto(m) + ': tem lado com mais de 2 metros. A medida é em CENTÍMETROS');
    if (Math.max(m.l, m.a, m.p) < 2) estranho.push(texto(m) + ': menor que 2 cm em todos os lados. A medida é em CENTÍMETROS');
    if (m.l === m.a && m.a === m.p) estranho.push('as três medidas iguais (' + br(m.l) + ' cm): mediu a largura, a altura e a profundidade?');
  }
  const bk = kg == null && outra ? (kgDaOutra || kgValido)(outra.kg) : null, bm = !m && outra ? medidaValida(outra.medida) : null;
  if ((kg != null && bm) || (m && bk != null)) {
    const k = kg != null ? kg : bk, x = m || bm, dens = k / ((x.l * x.a * x.p) / 1e6);
    if (dens > 3000 || dens < 15) estranho.push(br(k) + ' kg é ' + (dens < 15 ? 'pouco' : 'muito') + ' peso pra ' + texto(x) + ' (' + (bm ? 'a medida' : 'o peso') + ' que já está no cadastro)');
  }
  if (kg != null && m) {
    const dens = kg / ((m.l * m.a * m.p) / 1e6);
    if (dens > 12000) return { erro: br(kg) + ' kg em ' + texto(m) + ' não existe: seria mais pesado que chumbo. Pese (em quilos) e meça (em centímetros) de novo' };
    if (dens < 1) return { erro: br(kg) + ' kg em ' + texto(m) + ' não existe: seria mais leve que o ar. Pese (em quilos) e meça (em centímetros) de novo' };
    if (dens > 3000) estranho.push(br(kg) + ' kg é muito peso pra ' + texto(m));
    else if (dens < 15) estranho.push(br(kg) + ' kg é pouco peso pra ' + texto(m));
  }
  return { estranho };
}

function gravar(dir, skus, historico) {
  const f = arquivo(dir), tmp = f + '.novo-' + process.pid + '-' + Math.random().toString(36).slice(2, 8);
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(tmp, JSON.stringify({ skus, historico })); fs.renameSync(tmp, f); return true; } catch (e) {
    try { fs.unlinkSync(tmp); } catch (_) { /* não chegou a existir */ }
    return false;
  }
}

function lista(dir) {
  const l = ler(dir);
  if (!l.ok) return l;
  const itens = Object.keys(l.skus).map((k) => Object.assign({ sku: k }, l.skus[k]));
  const grupo = (x) => (x.bling ? 2 : x.estranho ? 0 : 1), hora = (x) => String((x.bling && x.bling.em) || x.em || '');
  itens.sort((a, b) => grupo(a) - grupo(b) || (hora(a) < hora(b) ? 1 : hora(a) > hora(b) ? -1 : 0) || (a.sku < b.sku ? -1 : 1));
  return { ok: true, itens };
}
/* o produto da lista, ainda como a tela o mostrou → { l, k, x } | { recusa } */
function daLista(dir, sku, em) {
  const l = ler(dir), k = chave(sku);
  if (!l.ok) return { recusa: { ok: false, st: 409, erro: l.erro + ' — nada foi mudado' } };
  const x = Object.prototype.hasOwnProperty.call(l.skus, k) ? l.skus[k] : null;
  if (!x) return { recusa: { ok: false, st: 404, erro: 'o ' + k + ' não está mais na lista', mudou: true } };
  if (!x.em || x.em !== em) return { recusa: { ok: false, st: 409, erro: 'o peso ou a medida do ' + k + ' mudou depois que a lista abriu — confira de novo', mudou: true } };
  return { l, k, x };
}
function marcarBling(dir, sku, em, o, agora) {
  const r = daLista(dir, sku, em);
  if (r.recusa) return r.recusa;
  const bling = { em: new Date(typeof agora === 'number' ? agora : Date.now()).toISOString(), por: String((o && o.por) || '').slice(0, 60) || null, o_que: o && o.o_que === 'ja_tinha' ? 'ja_tinha' : 'mandado' };
  const skus = Object.assign({}, r.l.skus, { [r.k]: Object.assign({}, r.x, { bling }) });
  return gravar(dir, skus, r.l.historico.concat([{ em: bling.em, por: bling.por, sku: r.k, bling: bling.o_que }]).slice(-MAX_HIST)) ? { ok: true, sku: r.k, bling } : { ok: false, st: 500, erro: 'não deu pra anotar que o ' + r.k + ' foi pro Bling' };
}
function apagar(dir, sku, em, por, agora) {
  const r = daLista(dir, sku, em);
  if (r.recusa) return r.recusa;
  const skus = Object.assign({}, r.l.skus);
  delete skus[r.k];
  const h = { em: new Date(typeof agora === 'number' ? agora : Date.now()).toISOString(), por: String(por || '').slice(0, 60) || null, sku: r.k, de: Object.assign({}, r.x.kg != null ? { kg: r.x.kg } : {}, r.x.medida ? { medida: r.x.medida } : {}), para: null };
  return gravar(dir, skus, r.l.historico.concat([h]).slice(-MAX_HIST)) ? { ok: true, sku: r.k } : { ok: false, st: 500, erro: 'não deu pra apagar — nada foi mudado' };
}

function definir(dir, sku, dados, por, agora) {
  const k = chave(sku), d = dados && typeof dados === 'object' ? dados : {};
  const no = (st, erro, mais) => Object.assign({ ok: false, st, erro }, mais || {});
  if (!k || k.length > 60 || /\s/.test(k)) return no(400, 'diga o SKU do produto');
  const temKg = d.kg != null && String(d.kg).trim() !== '', temMed = d.medida != null;
  if (!temKg && !temMed) return no(400, 'diga o peso e a medida do produto');
  const kg = temKg ? kgValido(d.kg) : null, med = temMed ? medidaValida(d.medida) : null;
  if (temKg && kg === null) return no(400, 'peso inválido: em quilos, de 0,001 a ' + MAX_KG + ' (500 gramas = 0,5)');
  if (temMed && !med) return no(400, 'medida inválida: largura, altura e profundidade em centímetros (as três, com uma casa depois da vírgula no máximo)');
  const l = ler(dir);
  if (!l.ok) return no(409, l.erro + ' — nada foi gravado');
  const id = d.id != null && /^\d{1,20}$/.test(String(d.id)) ? String(d.id) : null;
  const era = doProduto(l.skus, k, id);
  const novo = { kg: temKg ? kg : era && era.kg != null ? era.kg : undefined, medida: temMed ? med : era && era.medida ? era.medida : undefined };
  /* (Codex #1687) a conta é do que a pessoa informou AGORA; a outra metade é a do Bling e, sem ela, a informada antes — e a outra metade
     nunca trava: a tela só pede o que falta, quem está medindo não teria como corrigi-la */
  const lb = d.bling && typeof d.bling === 'object' ? d.bling : {}, bm = medidaValida(lb.medida), bk = kgValido(lb.kg);
  const c = conferir({ kg, medida: med }, { kg: bk !== null ? bk : era && era.kg, medida: bm || (era && era.medida) });
  if (c.erro) return no(400, c.erro);
  if (c.estranho.length && d.confirmo !== true) return no(409, 'confira antes de gravar: ' + c.estranho.join('; '), { confirmar: c.estranho });
  const limpo = (x) => (x ? Object.assign({}, x.kg != null ? { kg: x.kg } : {}, x.medida ? { medida: Object.assign({}, x.medida) } : {}) : null);
  if (era && JSON.stringify(limpo(era)) === JSON.stringify(limpo(novo))) return Object.assign({ ok: true, sku: k, igual: true }, limpo(era));
  const em = new Date(typeof agora === 'number' ? agora : Date.now()).toISOString(), quem = String(por || '').slice(0, 60) || null;
  const skus = Object.assign({}, l.skus);
  skus[k] = Object.assign({ id: id || (era && era.id) || null }, limpo(novo), { por: quem, em }, c.estranho.length ? { estranho: true } : {});
  const historico = l.historico.concat([Object.assign({ em, por: quem, sku: k, de: limpo(era), para: limpo(novo) }, c.estranho.length ? { estranho: true } : {})]).slice(-MAX_HIST);
  if (!gravar(dir, skus, historico)) return no(500, 'não deu pra gravar o peso e a medida — nada foi mudado');
  return Object.assign({ ok: true, sku: k }, limpo(novo));
}

function pesoComInformado(dir, pz) {
  if (!pz || !pz.ok) return pz;
  const l = ler(dir);
  if (!l.ok) return Object.assign({}, pz, { informado_erro: l.erro });
  const { kgDaPeca } = require('./galpao-pesos'), skus = Object.create(pz.skus);
  let algum = false;
  for (const k of Object.keys(l.skus)) {
    const x = l.skus[k];
    if (x.kg == null || kgDaPeca(pz.skus[k], x.id) != null) continue;   /* (o Bling tem: é o dele) */
    /* (o guardado do Bling com peso, mas de OUTRO cadastro que o informado: o SKU mudou de produto — fica o do Bling, o id decide lá) */
    if (x.id && pz.skus[k] && pz.skus[k].id != null && String(pz.skus[k].id) !== x.id && kgDaPeca(pz.skus[k], null) != null) continue;
    skus[k] = Object.assign({ bruto: x.kg, liquido: null, informado: true }, x.id ? { id: x.id } : {});
    algum = true;
  }
  return algum ? Object.assign({}, pz, { skus }) : pz;
}

function medidaDe(dir, o) {
  const l = ler(dir);
  if (!l.ok || !o) return null;
  let x = null;
  if (o.codigo != null) x = doProduto(l.skus, o.codigo, o.id);
  else if (o.id != null) {
    let m = _porId.get(l);
    if (!m) { m = {}; for (const k of Object.keys(l.skus)) if (l.skus[k].id) m[l.skus[k].id] = l.skus[k]; _porId.set(l, m); }
    x = m[String(o.id)] || null;
  }
  return x && x.medida ? Object.assign({}, x.medida) : null;
}
const _porId = new WeakMap();

module.exports = { NOME, MAX_KG, arquivo, kgValido, ler, falta, doBling, conferir, definir, lista, daLista, marcarBling, apagar, pesoComInformado, medidaDe };
