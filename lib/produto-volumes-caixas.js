'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/produto-volumes-caixas.js — O PESO E A MEDIDA DE CADA CAIXA DO PRODUTO EM MAIS DE UM VOLUME (22/12/2026)

   O produto em mais de um volume (lib/produto-volumes, docs/PRODUTO-VOLUMES.md — o GH1T em 2 caixas) tem UM cadastro no Bling: o
   peso e a medida de lá são os do produto, não os de cada caixa. No WMS cada caixa fica na posição dela (lib/galpao-volume), e a
   ⚖️ trava do peso e o 📏 espaço precisam saber quanto pesa e mede CADA UMA. O Bling não tem onde guardar isso: fica aqui.

   Quem informa — o dono (22/12), perguntado se era o estoquista no 📍 Mapeamento ou o admin na busca do produto: "Os dois. Pq ppr
   exemplo, eu ja tenho aqui o peso e a medida, entao dessa vez posso preencher. Mas deixa tb pra ele preencher la … Entao os 2
   podem." Qualquer pessoa logada grava; fica quem e quando, e o histórico.

   O arquivo, por empresa: <CACHE_DIR>/produto-volumes-caixas.json
     { skus: { "GH1T": { "1": { kg, medida: { l, a, p }, por, em }, "2": { … } } }, historico: [ { em, por, sku, parte, de, para } ] }
     kg: o peso da caixa fechada, em kg (0,01 a MAX_KG, até 3 casas) | ausente = não se sabe
     medida: largura × altura × profundidade em cm (lib/galpao-estoque › medidaValida) | ausente = não se sabe
   Só do produto MARCADO com 2+ volumes nesta empresa, e só das caixas que ele tem (1 a N). O que foi informado e o produto deixou
   de ter (os volumes caíram pra 1) fica guardado, mas ninguém lê: `caixasDe` só responde do que vale agora.

   NÃO SEI ≠ ZERO: o arquivo que não lê devolve { ok: false, erro } — quem soma peso trata como "sem peso" (nunca 0 kg), e gravar
   por cima de arquivo ilegível é recusado (apagaria o que os outros informaram).

     ler(dir)                         → { ok, skus, historico } | { ok: false, erro }
     caixasDe(dir, sku)               → { ok, volumes, caixas: { 1: { kg, medida, por, em }, … } } (só as informadas; {} = nenhuma)
                                        | { ok: true, volumes: 1, caixas: {} } (não é produto de 2+ volumes) | { ok: false, erro }
     definir(dir, sku, parte, { kg?, medida? }, por, agora) → { ok, sku, parte, caixa, igual? } | { ok: false, st, erro }
       `kg` / `medida` ausentes (undefined) = não mexe naquele; null ou '' = apaga (volta a "não se sabe").
     paraTela(caixas)                 → { 1: { kg?, medida? }, … } — o que vai pra tela: sem o nome de quem informou nem a hora
     pesoComCaixas(dir, pz)           → o `pz` de lib/galpao-pesos › lerArquivo com as caixas por cima (ver lá embaixo)
     medidaDaPeca(dir, sku, daTabela) → { l, a, p } (cm) | null — (22/12, as contas de ESPAÇO: quantas cabem na posição) a medida de
                                        UMA peça daquela linha do estoque: a informada da caixa (a 1 = o SKU; a 2+ = SKU-parteN);
                                        a caixa 2+ sem informar: null (nunca a do produto); o resto: `daTabela()` (a do Bling)
     medidasDasLinhas(dir)            → { ok, porChave: { 'GH1T': { medida, m3 }, 'GH1T-PARTE2': { … } } } — a medida informada de cada
                                        LINHA do estoque (a caixa 1 = o SKU; a 2+ = SKU-PARTEN), só as que valem | { ok: false, erro }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const VOL = require('./produto-volumes');

const NOME = 'produto-volumes-caixas.json';
const MAX_KG = 2000;
const MAX_HIST = 300;
const chave = (sku) => String(sku == null ? '' : sku).trim().toUpperCase();
const arquivo = (dir) => path.join(dir, NOME);
const medidaValida = (m) => require('./galpao-estoque').medidaValida(m);

/* o peso digitado: número ou texto com vírgula ou ponto, até 3 casas → kg | null (inválido) */
function kgValido(v) {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim().replace(',', '.') : '';
  if (!/^\d{1,4}(\.\d{1,3})?$/.test(s)) return null;
  const n = Number(s);
  return n >= 0.01 && n <= MAX_KG ? n : null;
}

function umaCaixa(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const o = {};
  if (c.kg != null) { const k = kgValido(c.kg); if (k === null) return null; o.kg = k; }
  if (c.medida != null) { const m = medidaValida(c.medida); if (!m) return null; o.medida = m; }
  if (o.kg == null && !o.medida) return null;
  o.por = typeof c.por === 'string' ? c.por : null;
  o.em = typeof c.em === 'string' ? c.em : null;
  return o;
}

function ler(dir) {
  let txt;
  try { txt = fs.readFileSync(arquivo(dir), 'utf8'); } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, skus: {}, historico: [] };
    return { ok: false, erro: 'não deu pra ler o peso e a medida das caixas dos volumes (' + (e && e.message) + ')' };
  }
  let j;
  try { j = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'o arquivo do peso e da medida das caixas dos volumes está ilegível (' + e.message + ')' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j) || !j.skus || typeof j.skus !== 'object' || Array.isArray(j.skus)) return { ok: false, erro: 'o arquivo do peso e da medida das caixas dos volumes está num formato desconhecido' };
  const skus = {};
  for (const k of Object.keys(j.skus)) {
    const cx = j.skus[k];
    if (k !== chave(k) || !k || !cx || typeof cx !== 'object' || Array.isArray(cx)) return { ok: false, erro: 'o arquivo do peso e da medida das caixas tem um SKU inválido: ' + String(k).slice(0, 20) };
    skus[k] = {};
    for (const n of Object.keys(cx)) {
      const c = umaCaixa(cx[n]);
      if (!/^[1-9]$/.test(n) || !c) return { ok: false, erro: 'o arquivo do peso e da medida das caixas tem uma caixa inválida: ' + String(k).slice(0, 20) + ' · ' + String(n).slice(0, 4) };
      skus[k][n] = c;
    }
  }
  return { ok: true, skus, historico: Array.isArray(j.historico) ? j.historico.filter((h) => h && typeof h === 'object').slice(-MAX_HIST) : [] };
}

function gravar(dir, skus, hist) {
  const f = arquivo(dir), tmp = f + '.novo-' + process.pid + '-' + Math.random().toString(36).slice(2, 8);
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify({ skus, historico: hist.slice(-MAX_HIST) }));
    fs.renameSync(tmp, f);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (_) { /* não chegou a existir */ }
    return { ok: false, st: 500, erro: 'não deu pra gravar o peso e a medida da caixa (' + (e && e.message) + ') — nada foi mudado' };
  }
  return { ok: true };
}

const copia = (c) => Object.assign({}, c, c.medida ? { medida: Object.assign({}, c.medida) } : {});

const paraTela = (caixas) => { const o = {}; for (const i of Object.keys(caixas || {})) o[i] = Object.assign({}, caixas[i].kg != null ? { kg: caixas[i].kg } : {}, caixas[i].medida ? { medida: Object.assign({}, caixas[i].medida) } : {}); return o; };

/* as caixas que VALEM agora: o produto marcado com 2+ volumes, as de 1 a N */
function caixasDe(dir, sku) {
  const k = chave(sku);
  const v = VOL.ler(dir);
  if (!v.ok) return { ok: false, erro: v.erro };
  const n = v.skus[k] ? v.skus[k].volumes : 1;
  if (!(n >= 2)) return { ok: true, volumes: 1, caixas: {} };
  const l = ler(dir);
  if (!l.ok) return { ok: false, erro: l.erro };
  const caixas = {}, cx = l.skus[k] || {};
  for (let i = 1; i <= n; i++) if (cx[i]) caixas[i] = copia(cx[i]);
  return { ok: true, volumes: n, caixas };
}

function definir(dir, sku, parte, dados, por, agora) {
  const k = chave(sku);
  if (!k || /\s/.test(k) || VOL.lerCodigo(k)) return { ok: false, st: 400, erro: 'diga o SKU do produto (o do Bling, sem o -parteN) e o número da caixa' };
  const n = Number(parte);
  if (!Number.isInteger(n) || n < 1 || n > VOL.MAX_VOLUMES) return { ok: false, st: 400, erro: 'qual caixa: um número de 1 a ' + VOL.MAX_VOLUMES };
  const d = dados && typeof dados === 'object' ? dados : {};
  const temKg = d.kg !== undefined, temMed = d.medida !== undefined;
  if (!temKg && !temMed) return { ok: false, st: 400, erro: 'diga o peso (kg) ou a medida (largura × altura × profundidade, em cm) da caixa' };
  const vazio = (x) => x === null || x === '' || (x && typeof x === 'object' && ['l', 'a', 'p'].every((c) => x[c] == null || String(x[c]).trim() === ''));
  let kg, med;
  if (temKg && !vazio(d.kg)) { kg = kgValido(d.kg); if (kg === null) return { ok: false, st: 400, erro: 'peso inválido: em kg, de 0,01 a ' + MAX_KG + ' (até 3 casas depois da vírgula)' }; }
  if (temMed && !vazio(d.medida)) { med = medidaValida(d.medida); if (!med) return { ok: false, st: 400, erro: 'medida inválida: largura × altura × profundidade, em cm (as três, com uma casa depois da vírgula no máximo)' }; }
  const v = VOL.ler(dir);
  if (!v.ok) return { ok: false, st: 409, erro: v.erro + ' — nada foi mudado' };
  const vols = v.skus[k] ? v.skus[k].volumes : 1;
  if (!(vols >= 2)) return { ok: false, st: 409, erro: 'o ' + k + ' não está marcado como produto de 2 ou mais volumes — o peso e a medida dele são os do cadastro do Bling' };
  if (n > vols) return { ok: false, st: 409, erro: 'o ' + k + ' tem ' + vols + ' volumes — não existe a caixa ' + n };
  const l = ler(dir);
  if (!l.ok) return { ok: false, st: 409, erro: l.erro + ' — nada foi mudado' };
  const era = (l.skus[k] && l.skus[k][n]) || null;
  const nova = {};
  if (temKg ? kg != null : era && era.kg != null) nova.kg = temKg ? kg : era.kg;
  if (temMed ? !!med : era && era.medida) nova.medida = temMed ? med : Object.assign({}, era.medida);
  const mesma = (a, b) => (a == null && b == null) || (a != null && b != null && a.l === b.l && a.a === b.a && a.p === b.p);
  if ((era ? era.kg : undefined) === nova.kg && mesma(era && era.medida, nova.medida)) return { ok: true, sku: k, parte: n, caixa: era ? copia(era) : null, igual: true };
  const quando = new Date(typeof agora === 'number' ? agora : Date.now()).toISOString(), quem = String(por || '').slice(0, 60) || null;
  const resumo = (c) => (c ? Object.assign({}, c.kg != null ? { kg: c.kg } : {}, c.medida ? { medida: Object.assign({}, c.medida) } : {}) : null);
  const vaziaAgora = nova.kg == null && !nova.medida;
  l.skus[k] = Object.assign({}, l.skus[k]);
  if (vaziaAgora) { delete l.skus[k][n]; if (!Object.keys(l.skus[k]).length) delete l.skus[k]; }
  else l.skus[k][n] = Object.assign(nova, { por: quem, em: quando });
  const g = gravar(dir, l.skus, l.historico.concat([{ em: quando, por: quem, sku: k, parte: n, de: resumo(era), para: vaziaAgora ? null : resumo(nova) }]));
  return g.ok ? { ok: true, sku: k, parte: n, caixa: vaziaAgora ? null : copia(l.skus[k][n]) } : g;
}

/* ── O PESO: as caixas por cima do que o Bling diz ─────────────────────────────────────────────────────────────────────
   `pz` = lib/galpao-pesos › lerArquivo(dir): { ok, skus: { CHAVE: { id, bruto, liquido, … } } } — o peso do PRODUTO no Bling.
   Quem soma peso no WMS faz `GPESOS.kgDaPeca(pz.skus[chave da linha], id)`. Aqui, pro produto de 2+ volumes:
     · a linha da caixa 2+ (`GH1T-PARTE2`): o kg informado dela; sem informar, nada (sem peso — "não sei", nunca o do produto);
     · a linha da caixa 1 (o SKU, `GH1T`): o kg informado da caixa 1; sem informar, o do Bling — que é o do produto INTEIRO, as
       caixas todas: pesa a mais naquela posição, o lado seguro pra trava.
   Não muda o `pz` guardado (ele é reaproveitado enquanto o arquivo não muda): devolve outro, com o `skus` novo por cima do de lá.
   O registro dos volumes ou o das caixas que não lê: as caixas ficam sem peso (como antes desta peça) e `caixas_erro` diz. */
function pesoComCaixas(dir, pz) {
  if (!pz || !pz.ok) return pz;
  const v = VOL.ler(dir);
  if (!v.ok) return Object.assign({}, pz, { caixas_erro: v.erro });
  const marcados = Object.keys(v.skus).filter((k) => v.skus[k].volumes >= 2);
  if (!marcados.length) return pz;
  const l = ler(dir);
  if (!l.ok) return Object.assign({}, pz, { caixas_erro: l.erro });
  const skus = Object.create(pz.skus);
  for (const k of marcados) {
    const cx = l.skus[k] || {}, n = v.skus[k].volumes;
    if (cx[1] && cx[1].kg != null) skus[k] = Object.assign({}, pz.skus[k] && pz.skus[k].id != null ? { id: pz.skus[k].id } : {}, { bruto: cx[1].kg, liquido: null, da_caixa: true });
    for (let i = 2; i <= n; i++) if (cx[i] && cx[i].kg != null) skus[VOL.codigoDaParte(k, i).toUpperCase()] = { bruto: cx[i].kg, liquido: null, da_caixa: true };
  }
  return Object.assign({}, pz, { skus });
}

/* ── A MEDIDA: a informada de cada linha do estoque, de uma vez (o 🗺️ Mapa passa por milhares de linhas: uma leitura só).
   A linha que não está aqui segue com o que tinha: a do Bling na caixa 1 (a do produto inteiro), nenhuma na 2+ ("sem medida"). */
function medidasDasLinhas(dir) {
  const v = VOL.ler(dir);
  if (!v.ok) return { ok: false, erro: v.erro };
  const marcados = Object.keys(v.skus).filter((k) => v.skus[k].volumes >= 2);
  if (!marcados.length) return { ok: true, porChave: {} };
  const l = ler(dir);
  if (!l.ok) return { ok: false, erro: l.erro };
  const porChave = {};
  for (const k of marcados) {
    const cx = l.skus[k] || {};
    for (let i = 1; i <= v.skus[k].volumes; i++) if (cx[i] && cx[i].medida) {
      const m = cx[i].medida;
      porChave[i === 1 ? k : VOL.codigoDaParte(k, i).toUpperCase()] = { medida: Object.assign({}, m), m3: Math.round(m.l * m.a * m.p * 1e3) / 1e9 };
    }
  }
  return { ok: true, porChave };
}

/* ── A MEDIDA DE UMA PEÇA pras contas de espaço (a capacidade da posição — lib/checkout/rotas-galpao-local › pecaDe): a linha da caixa
   com a medida informada usa a DELA; a caixa 2+ sem informar não tem medida (a do Bling é a do produto inteiro: diria que cabe
   menos, ou mais, do que cabe — "não sei"); a caixa 1 sem informar e todo o resto: a da tabela do Bling, como sempre.
   As medidas informadas ficam guardadas enquanto os dois arquivos não mudam (quem chama passa por centenas de posições). */
const _guardado = new Map();
const marcaDe = (f) => { try { const s = fs.statSync(f); return s.mtimeMs + ':' + s.size; } catch (e) { return 'sem'; } };
function medidasGuardadas(dir) {
  const marca = marcaDe(VOL.arquivo(dir)) + '|' + marcaDe(arquivo(dir)), g = _guardado.get(dir);
  if (g && g.marca === marca) return g.m;
  const m = medidasDasLinhas(dir);
  _guardado.set(dir, { marca, m });
  return m;
}
function medidaDaPeca(dir, sku, daTabela) {
  const k = chave(sku), m = medidasGuardadas(dir);
  if (m.ok && m.porChave[k]) return Object.assign({}, m.porChave[k].medida);
  const p = VOL.lerCodigo(k) ? VOL.parteDe(dir, k) : null;
  if (p && !p.erro) return null;   /* (a caixa 2+ de um produto marcado, sem medida informada — ou com o registro dela ilegível) */
  return typeof daTabela === 'function' ? daTabela() : null;
}

module.exports = { NOME, MAX_KG, arquivo, kgValido, ler, caixasDe, paraTela, definir, pesoComCaixas, medidasDasLinhas, medidaDaPeca };
