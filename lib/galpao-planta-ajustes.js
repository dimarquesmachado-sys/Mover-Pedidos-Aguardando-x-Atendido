'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-planta-ajustes.js — A PLANTA MUDADA PELO PAINEL (02/12/2026)

   O dono, depois de pedir três mudanças na planta no mesmo dia (o B-04 sem o nível 7, o B-19 novo, o J-02 com 1 palete):
   "depois tinha q ver uma forma de eu conseguir editar isso já lá dentro do painel não? menos trabalho pra vc, mais
   autonomia aqui pra mim".

   A planta medida continua no código (lib/galpao-planta.js › PLANTA). O que o ADMIN muda pela tela fica AQUI, num arquivo
   em /data (o disco do serviço, como o cadastro de endereços), e vale POR CIMA dela:
     · predios: { 'B-04': { niveis, aptos } } — níveis e apartamentos (paletes por nível) de um prédio que já existe;
     · novos:   { 'B:impar': [{ niveis, aptos }] } — prédios acrescentados no FIM de um lado da rua (depois do último);
     · defeito: { 'J-13': true } — 02/12: a ÁREA DE DEFEITO ligada (true) ou desligada (false) pelo admin, por cima da
       planta do código (lib/galpao-planta.js: o que é área de defeito de saída); o que volta a ser o do código sai daqui;
     · chapas:  { 'D-03': [2] } — 03/12: os NÍVEIS EM CHAPA do porta-palete (o dono: "se eu tenho um nível no chão com 2
       apartamentos no porta paletes, mas no nível acima, é 1 prateleira chapa de madeira que ocupa todo espaço" … "de
       marcar um porta paletes, escolhendo se algum nível dele é uma chapa de madeira sendo tudo 01"): o nível tem um lugar
       só, o apartamento 01 (lib/galpao-planta.js aplica e decide o que pode);
     · defeitoPos: { 'A-05-02-01': true } — 05/12: as POSIÇÕES de área de defeito, uma a uma, num prédio que não é todo de
       defeito (o dono: "editar e criar uma área ou posições em um prédio específicas, pra tornar espaço de defeito");
       só posições marcadas (desmarcar apaga a chave);
     · marcos:  { bancada: { x, y }, doca: { x, y } } — 20/12 (passo 6e2a do docs/NORTE-ESTOQUE-INTELIGENTE.md, a decisão D1:
       "onde fica a bancada de embalagem e a doca de entrada — marcar uma vez no mapa"): o PONTO de cada uma no desenho da
       planta (lib/checkout/painel/planta-galpao.html), em px do desenho (inteiros de 0 a MAX_COORD). É de onde sai a distância
       de cada posição (6e2b);
     · pesos:   { palete: { 2, 3, 4, 5, alto }, bandeja } — 21/12 (passo 6h4 do docs/NORTE-ESTOQUE-INTELIGENTE.md): os LIMITES DE
       PESO que o dono digita no painel (o dono: "Ou tem lugar no wms pra eu informar la dentro?"), em kg inteiros — por palete do
       nível 02, 03, 04, 05 e do 06 pra cima (`alto`), e por bandeja da estante. Vazio = os do código
       (lib/checkout/painel/relatorio-peso-galpao › LIMITES). Sempre o conjunto inteiro (nunca metade);
     · historico: quem mudou o quê e quando (os últimos MAX_HIST).
   Este módulo só lê, confere e grava o arquivo; quem aplica na planta e decide o que pode é lib/galpao-planta.js.

   Arquivo que não dá pra ler (corrompido, formato estranho, número fora da faixa) NÃO vira "sem ajustes": quem lê recebe
   { ok:false, erro } — a planta mostra a do código com o aviso, e salvar fica recusado (gravar por cima apagaria o que o
   dono mudou). Arquivo que não existe = nenhum ajuste ainda (o normal antes da 1ª mudança).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const ARQUIVO = () => process.env.GALPAO_PLANTA_FILE || '/data/galpao-planta-ajustes.json';
const MAX_NIVEIS = 12;   /* o porta-palete mais alto do galpão tem 6; 12 é folga sem deixar "70" passar por engano */
const MAX_APTOS = 4;     /* paletes (ou lugares) por nível */
const MAX_NOVOS = 20;    /* prédios acrescentados por lado de rua */
const MAX_HIST = 300;
const MAX_DEFEITO_POS = 5000;   /* posições marcadas como área de defeito, uma a uma (o galpão inteiro tem menos que isso) */
const MAX_COORD = 5000;   /* (20/12) o desenho da planta tem 1587 × 1123 px: 5000 é folga sem deixar número sem sentido passar */
const MARCOS = ['bancada', 'doca'];
/* (21/12, 6h4) os limites de peso: as chaves de nível do porta-palete e o teto de cada número (folga sem deixar "13000" passar) */
const NIVEIS_PESO = ['2', '3', '4', '5', 'alto'];
const MAX_KG_PALETE = 5000, MAX_KG_BANDEJA = 500;

function vazio() { return { predios: {}, novos: {}, defeito: {}, defeitoPos: {}, chapas: {}, marcos: {}, pesos: {}, historico: [] }; }
/* (20/12) um ponto do desenho válido → { x, y } (só os dois números); senão null */
function ponto(p) {
  const ok = (v) => Number.isInteger(v) && v >= 0 && v <= MAX_COORD;
  return p && typeof p === 'object' && !Array.isArray(p) && ok(p.x) && ok(p.y) ? { x: p.x, y: p.y } : null;
}

/* (21/12, 6h4) os limites de peso válidos → { palete: { '2', '3', '4', '5', alto }, bandeja } (só os números, inteiros de 1 ao teto;
   o conjunto INTEIRO — faltando um, não vale); senão null */
function pesos(x) {
  const ok = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
  const pl = x && x.palete;
  if (!x || typeof x !== 'object' || Array.isArray(x) || !pl || typeof pl !== 'object' || Array.isArray(pl)) return null;
  if (Object.keys(pl).length !== NIVEIS_PESO.length || !ok(x.bandeja, MAX_KG_BANDEJA)) return null;
  const r = { palete: {}, bandeja: x.bandeja };
  for (const k of NIVEIS_PESO) { if (!ok(pl[k], MAX_KG_PALETE)) return null; r.palete[k] = pl[k]; }
  return r;
}

/* um { niveis, aptos } válido → o mesmo, só com os dois números; senão null */
function medida(x) {
  const n = x && x.niveis, a = x && x.aptos;
  const ok = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
  return ok(n, MAX_NIVEIS) && ok(a, MAX_APTOS) ? { niveis: n, aptos: a } : null;
}

/* → { ok:true, ajustes } | { ok:false, erro } */
function ler() {
  let txt;
  try { txt = fs.readFileSync(ARQUIVO(), 'utf8'); }
  catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, ajustes: vazio() };
    return { ok: false, erro: 'não deu pra ler a planta mudada pelo painel (' + (e && e.message) + ')' };
  }
  let j;
  try { j = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'a planta mudada pelo painel está ilegível (' + e.message + ')' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, erro: 'a planta mudada pelo painel está num formato desconhecido' };
  const aj = vazio();
  const predios = j.predios == null ? {} : j.predios, novos = j.novos == null ? {} : j.novos;
  if (typeof predios !== 'object' || Array.isArray(predios) || typeof novos !== 'object' || Array.isArray(novos)) {
    return { ok: false, erro: 'a planta mudada pelo painel está num formato desconhecido' };
  }
  for (const k of Object.keys(predios)) {
    const m = /^[A-Z]{1,2}-\d{2}$/.test(k) ? medida(predios[k]) : null;
    if (!m) return { ok: false, erro: 'a planta mudada pelo painel tem um prédio com medida inválida: ' + String(k).slice(0, 12) };
    aj.predios[k] = m;
  }
  for (const k of Object.keys(novos)) {
    const l = novos[k];
    if (!/^[A-Z]{1,2}:(impar|par)$/.test(k) || !Array.isArray(l) || l.length > MAX_NOVOS) {
      return { ok: false, erro: 'a planta mudada pelo painel tem um lado de rua inválido: ' + String(k).slice(0, 12) };
    }
    const ms = l.map(medida);
    if (ms.some((m) => !m)) return { ok: false, erro: 'a planta mudada pelo painel tem um prédio novo com medida inválida (' + k + ')' };
    if (ms.length) aj.novos[k] = ms;
  }
  /* 02/12 — a área de defeito: prédio válido → true/false (outra coisa = arquivo estranho, não "sem defeito") */
  const defeito = j.defeito == null ? {} : j.defeito;
  if (typeof defeito !== 'object' || Array.isArray(defeito)) return { ok: false, erro: 'a planta mudada pelo painel está num formato desconhecido' };
  for (const k of Object.keys(defeito)) {
    if (!/^[A-Z]{1,2}-\d{2}$/.test(k) || typeof defeito[k] !== 'boolean') return { ok: false, erro: 'a planta mudada pelo painel tem uma área de defeito inválida: ' + String(k).slice(0, 12) };
    aj.defeito[k] = defeito[k];
  }
  /* 05/12 — as posições de área de defeito: posição válida (A-05-02-01) → true; outra coisa = arquivo estranho */
  const defeitoPos = j.defeitoPos == null ? {} : j.defeitoPos;
  if (typeof defeitoPos !== 'object' || Array.isArray(defeitoPos) || Object.keys(defeitoPos).length > MAX_DEFEITO_POS) return { ok: false, erro: 'a planta mudada pelo painel está num formato desconhecido' };
  for (const k of Object.keys(defeitoPos)) {
    if (!/^[A-Z]{1,2}-\d{2}-\d{2}-\d{2}$/.test(k) || defeitoPos[k] !== true) return { ok: false, erro: 'a planta mudada pelo painel tem uma posição de defeito inválida: ' + String(k).slice(0, 14) };
    aj.defeitoPos[k] = true;
  }
  /* 03/12 — os níveis em chapa: prédio válido → os níveis (inteiros de 1 a MAX_NIVEIS, sem repetir; lista vazia não fica) */
  const chapas = j.chapas == null ? {} : j.chapas;
  if (typeof chapas !== 'object' || Array.isArray(chapas)) return { ok: false, erro: 'a planta mudada pelo painel está num formato desconhecido' };
  for (const k of Object.keys(chapas)) {
    const l = chapas[k];
    const ok = /^[A-Z]{1,2}-\d{2}$/.test(k) && Array.isArray(l) && l.every((n) => Number.isInteger(n) && n >= 1 && n <= MAX_NIVEIS) && new Set(l).size === l.length;
    if (!ok) return { ok: false, erro: 'a planta mudada pelo painel tem um nível em chapa inválido: ' + String(k).slice(0, 12) };
    if (l.length) aj.chapas[k] = l.slice().sort((a, b) => a - b);
  }
  /* 20/12 — a bancada e a doca: só elas, cada uma um ponto do desenho (outra coisa = arquivo estranho, não "sem marca") */
  const marcos = j.marcos == null ? {} : j.marcos;
  if (typeof marcos !== 'object' || Array.isArray(marcos)) return { ok: false, erro: 'a planta mudada pelo painel está num formato desconhecido' };
  for (const k of Object.keys(marcos)) {
    const pt = MARCOS.indexOf(k) >= 0 ? ponto(marcos[k]) : null;
    if (!pt) return { ok: false, erro: 'a planta mudada pelo painel tem uma marca inválida: ' + String(k).slice(0, 12) };
    aj.marcos[k] = pt;
  }
  /* 21/12 (6h4) — os limites de peso: vazio (os do código) ou o conjunto inteiro válido (outra coisa = arquivo estranho, não "os do código") */
  const ps = j.pesos == null ? {} : j.pesos;
  if (typeof ps !== 'object' || Array.isArray(ps)) return { ok: false, erro: 'a planta mudada pelo painel está num formato desconhecido' };
  if (Object.keys(ps).length) {
    const v = pesos(ps);
    if (!v) return { ok: false, erro: 'a planta mudada pelo painel tem limites de peso inválidos' };
    aj.pesos = v;
  }
  if (Array.isArray(j.historico)) aj.historico = j.historico.filter((h) => h && typeof h === 'object').slice(-MAX_HIST);
  return { ok: true, ajustes: aj };
}

/* grava inteiro (num arquivo do lado e troca — quem lê no meio nunca pega metade) → { ok } | { ok:false, erro } */
function gravar(aj) {
  const f = ARQUIVO(), tmp = f + '.novo-' + process.pid;
  const limpo = { predios: aj.predios || {}, novos: aj.novos || {}, defeito: aj.defeito || {}, defeitoPos: aj.defeitoPos || {}, chapas: aj.chapas || {}, marcos: aj.marcos || {}, pesos: aj.pesos || {}, historico: (aj.historico || []).slice(-MAX_HIST) };
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(limpo));
    fs.renameSync(tmp, f);
    return { ok: true };
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (_) { /* não chegou a existir */ }
    return { ok: false, erro: 'não deu pra gravar a planta (' + (e && e.message) + ') — nada foi mudado' };
  }
}

module.exports = { ler, gravar, medida, ponto, pesos, vazio, NIVEIS_PESO, MAX_KG_PALETE, MAX_KG_BANDEJA, ARQUIVO, MAX_NIVEIS, MAX_APTOS, MAX_NOVOS, MAX_HIST, MAX_DEFEITO_POS, MAX_COORD, MARCOS };
