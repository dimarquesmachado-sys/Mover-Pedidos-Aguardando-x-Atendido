'use strict';
/* ═════════════════════════════════════════════════════════════════
   lib/galpao-lpn.js — O CÓDIGO DE CADA CAIXA MASTER (LPN), 10/12/2026 (WMS v143 — docs/NORTE-WMS.md, "Caixa master com código")

   O dono, vendo um SKU com 4 caixas master de tamanhos diferentes: "o problema de caixa master na mesma posição é depois não?
   não vai saber qual pegou"; "deixa eu cadastrar um cód interno nosso de caixa master. assim cadastro, imprimo no padrão
   4x2,5cm e o funcionário cola na caixa. ou 10x15cm tb … as duas pra escolher. aí atribui a caixa master a 1 tipo de SKU,
   várias caixas master, e ele vai lançando as medidas, o código da caixa master e a qtdade no sistema". E: "LPN então" — um
   código POR CAIXA (não por tipo de caixa). E: "e se eu tiver 10 caixas mãe com mesma medida igual? Esse LPN tem q funcionar
   só pra qdo tiver caixas master diferente" — o código é a EXCEÇÃO: as caixas iguais seguem como hoje (o Sim, as peças por caixa
   e a medida na posição, sem etiqueta); só a de tamanho diferente leva o código.

   Esta peça é a 1ª parte: GERAR os códigos (em lotes) pra imprimir e colar. Cada código é de uma caixa só, pra sempre:
     CXM-000123 = a caixa master nº 123 do galpão
   O prefixo CXM- (como o LOC- da posição e o CAR- do carrinho) faz o leitor nunca confundir a caixa com EAN, SKU, posição ou
   carrinho — e só letras, dígitos e hífen (símbolo muda conforme o teclado do leitor). Os números seguem: o lote novo começa
   onde o último parou, e nenhum número volta (a etiqueta colada não pode valer pra outra caixa).
   A caixa nasce EM BRANCO: o SKU, as peças e a medida entram quando ela for bipada na 🔖 Caixas com código (a 2ª parte, v144 —
   lib/galpao-estoque › guardarCaixa).

   O cadastro é UM SÓ pro galpão (não por empresa), como os endereços e os carrinhos: a etiqueta é física e as empresas que
   dividem o galpão usam a mesma numeração. Fica em /data (o disco do serviço).

   10/12 (WMS v148) — O ADMIN APAGA (o dono: "deixa o admin apagar caixas e o que quiser. deixa reaproveitar sim se não tiver em
   uso"). Aqui, a etiqueta que NUNCA foi usada (nenhuma empresa guardou a caixa — sem `dono`): apagar o lote inteiro ou um código
   só. O número apagado vai pra `livres` e é o primeiro a sair no próximo gerar (o lote passa a guardar os números dele em
   `nums` quando não são uma sequência); apagados os do fim, a numeração volta (`ultimo` desce). A caixa já usada (com dono) não
   volta a numeração: a etiqueta dela está colada numa caixa — quem a apaga é a contagem da empresa (galpao-estoque ›
   apagarCaixa), e o número fica com ela.

   10/12 (WMS v149) — A CAIXA NASCE NO 📍 MAPEAMENTO, E A ETIQUETA SAI NO NOTEBOOK (o dono: "tem q dar um jeito de ser nessa tela aí
   pra cadastrar a nova caixa e já conseguir imprimir"; "do celular, ele dar um comando, q imprima ali na zebra conectada ao notebook
   dele? ou q fique fácil dele achar num clique só … pq ele estará quase sempre na rua contando"). A caixa GUARDADA (só depois de
   guardada — Codex #1225: a etiqueta de uma caixa recusada não pode existir) entra na FILA 🖨️ A IMPRIMIR (porNaFila, com o produto,
   as peças, a medida e a posição) — a aba 📦 Caixas master do 🏷️ Endereços, no notebook, imprime num toque (ou sozinha, aberta).
   Quem vai imprimir PEGA as etiquetas antes (pegarDaFila: por alguns minutos ninguém mais pega as mesmas — duas abas abertas não
   imprimem a mesma etiqueta duas vezes, Codex #1225); impressa, sai da fila (tirarDaFila); não imprimiu, solta (soltarDaFila).
   Apagada, sai também. O gerar guarda o `pedido` (o identificador do envio do celular): o mesmo envio de novo — a resposta que se
   perdeu na rede — acha a caixa que já nasceu, em vez de outra (doPedido, Codex #1225).
   ═════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');

const ARQUIVO = () => process.env.GALPAO_LPN_FILE || '/data/galpao-lpn.json';
const PREFIXO = 'CXM-';
const DIGITOS = 6;
const MAX_NUMERO = 999999;
const MAX_LOTE = 300;   /* etiquetas de uma vez (um rolo da Zebra tem umas 500 das pequenas; 300 já é um dia inteiro colando) */
const MAX_LOTES_LISTA = 30;   /* os lotes mais novos que a tela mostra pra imprimir de novo */

const inteiro = (v) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return Number.isInteger(n) ? n : NaN; };
/* o código da caixa: CXM-000123 */
const codigo = (n) => PREFIXO + String(n).padStart(DIGITOS, '0');

/* aceita "CXM-000123", " cxm-000123 " → { numero, codigo } | null. Sem o CXM- e os 6 dígitos não é caixa (pode ser SKU) */
const RE = /^CXM-(\d{6})$/;
function ler(txt) {
  const m = RE.exec(String(txt == null ? '' : txt).trim().toUpperCase());
  if (!m) return null;
  const numero = Number(m[1]);
  if (numero < 1) return null;
  return { numero, codigo: codigo(numero) };
}

/* ── o cadastro: { ultimo, lotes: [{ numero, de, ate, em, por, nums? }], donos?, livres?, fila?, pedidos? } (v149: `fila` = [{ numero,
   em, por, sku, pecas, medida, endereco, empresa, pego? }], as etiquetas que esperam o notebook; `pedidos` = [{ id, numero }], os
   últimos envios do 📍 Mapeamento) (de/ate = os números da 1ª e da última
   caixa do lote; `nums`, quando o lote não é uma sequência — v148: um apagado no meio, ou números reaproveitados; `livres`: os
   apagados que voltam no próximo gerar, do menor pro maior) ── */
function lerCadastro() {
  try {
    const f = ARQUIVO();
    if (!fs.existsSync(f)) return { ultimo: 0, lotes: [] };
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    return d && Number.isInteger(d.ultimo) && d.ultimo >= 0 && Array.isArray(d.lotes) ? d : null;
  } catch (e) { return null; }   /* arquivo ilegível: NÃO é "vazio" — quem grava recusa, pra não repetir número já colado */
}
function gravarCadastro(d) {
  const f = ARQUIVO();
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const tmp = f + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(d));
    fs.renameSync(tmp, f);   /* troca inteira: queda no meio não deixa o cadastro pela metade */
    return true;
  } catch (e) { return false; }
}

/* os números de um lote (v148: `nums`, ou a sequência de/ate) e os apagados que voltam */
const numsDe = (l) => (Array.isArray(l.nums) ? l.nums.slice() : Array.from({ length: l.ate - l.de + 1 }, (_, i) => l.de + i));
const livresDe = (d) => (Array.isArray(d.livres) ? d.livres.filter((n) => Number.isInteger(n) && n >= 1 && n <= d.ultimo) : []);
/* o lote como a tela recebe: com os códigos da 1ª e da última e quantas */
const doLote = (l) => { const n = numsDe(l); return { numero: l.numero, de: codigo(n[0]), ate: codigo(n[n.length - 1]), quantas: n.length, em: l.em || null, por: l.por || null }; };

/* os lotes mais novos primeiro (v148: o lote apagado inteiro some) → { ok, lotes, ultimo } | erro */
function listar() {
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  return { ok: true, ultimo: d.ultimo, lotes: d.lotes.filter((l) => numsDe(l).length).slice(-MAX_LOTES_LISTA).reverse().map(doLote) };
}

/* gera um lote: { quantas (1–MAX_LOTE), quem, agora, pedido? } → { ok, lote, codigos } | erro. Os números continuam do último (v148:
   os apagados que voltam saem primeiro, do menor pro maior). (v149) `pedido`: o envio do 📍 Mapeamento que pediu este código */
function gerar(o) {
  const quantas = inteiro(o && o.quantas);
  if (!(quantas >= 1 && quantas <= MAX_LOTE)) return { ok: false, erro: 'quantas etiquetas: de 1 a ' + MAX_LOTE + ' de uma vez' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master — nenhum código foi gerado' };
  const livres = livresDe(d), volta = livres.slice(0, quantas), novos = quantas - volta.length;
  const de = d.ultimo + 1, ate = d.ultimo + novos;
  if (ate > MAX_NUMERO) return { ok: false, erro: 'a numeração das caixas master acabou (' + codigo(MAX_NUMERO) + ')' };
  const em = new Date(o.agora == null ? Date.now() : o.agora).toISOString(), por = String(o.quem || '').slice(0, 60) || null;
  const nums = volta.concat(Array.from({ length: novos }, (_, i) => de + i));
  const seguida = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
  const lote = Object.assign({ numero: (d.lotes.length ? d.lotes[d.lotes.length - 1].numero : 0) + 1, de: nums[0], ate: nums[nums.length - 1], em, por }, seguida ? {} : { nums });
  if (novos) d.ultimo = ate;
  d.livres = livres.slice(volta.length); d.lotes.push(lote);
  const pid = pedidoValido(o.pedido);
  if (pid) d.pedidos = aparar((Array.isArray(d.pedidos) ? d.pedidos : []).filter((x) => x && x.id !== pid).concat([Object.assign({ id: pid, numero: nums[0] }, nums.length > 1 ? { nums: nums.slice() } : {}, { em, estagio: 'reservado' })]), Date.parse(em));   /* (Codex, revisão de 11/12: o recibo com a data e o estágio) */   /* (v151: as várias de um cadastro) */
  if (!gravarCadastro(d)) return { ok: false, erro: 'não consegui gravar o cadastro das caixas master — nenhum código foi gerado' };
  return { ok: true, lote: doLote(lote), codigos: codigosDe(lote) };
}

/* os códigos de um lote já gerado (pra imprimir de novo) → { ok, lote, codigos } | erro */
function lote(o) {
  const numero = inteiro(o && o.numero);
  if (!(numero >= 1)) return { ok: false, erro: 'qual lote? (o número dele)' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  const l = d.lotes.find((x) => x && x.numero === numero);
  if (!l || !numsDe(l).length) return { ok: false, st: 404, erro: 'o lote ' + numero + (l ? ' foi apagado' : ' não existe') };
  return { ok: true, lote: doLote(l), codigos: codigosDe(l) };
}
const codigosDe = (l) => numsDe(l).map(codigo);

/* a caixa bipada existe? "CXM-000123" → { ok, caixa: { numero, codigo, dono } | null, erro? } (só os números já gerados).
   10/12 (v144) — `dono`: a empresa em que ela foi cadastrada (null = em branco em todas) — ver reivindicar */
function buscar(txt) {
  const c = ler(txt);
  if (!c) return { ok: false, erro: 'caixa master inválida (ex.: CXM-000123)' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  if (c.numero > d.ultimo) return { ok: true, caixa: null, erro: c.codigo + ' ainda não foi gerada' };
  if (livresDe(d).indexOf(c.numero) >= 0) return { ok: true, caixa: null, apagada: true, erro: c.codigo + ' foi apagada — esta etiqueta não vale' };   /* (v148) */
  return { ok: true, caixa: Object.assign(c, { dono: (d.donos && d.donos[c.numero]) || null }) };
}

/* 10/12 (WMS v144, a 2ª parte) — DE QUAL EMPRESA É A CAIXA. A numeração é uma só pro galpão, e o que a caixa tem fica na
   contagem da empresa dona do produto (lib/galpao-estoque › guardarCaixa): a 1ª empresa que guarda a caixa fica com ela —
   bipada na outra, a rota manda pra dona (ou recusa), em vez de cadastrar a mesma etiqueta duas vezes. { txt, empresa }
   → { ok, dono } (já era dela, ou ficou agora) | { ok:false, dono, erro } (é de outra) | erro */
function reivindicar(o) {
  const c = ler(o && o.txt), emp = String((o && o.empresa) || '').trim().slice(0, 40);
  if (!c) return { ok: false, erro: 'caixa master inválida (ex.: CXM-000123)' };
  if (!emp) return { ok: false, erro: 'falta a empresa' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  if (c.numero > d.ultimo) return { ok: false, erro: c.codigo + ' ainda não foi gerada' };
  if (livresDe(d).indexOf(c.numero) >= 0) return { ok: false, erro: c.codigo + ' foi apagada — esta etiqueta não vale' };   /* (v148) */
  const ja = (d.donos && d.donos[c.numero]) || null;
  if (ja) return ja === emp ? { ok: true, dono: ja } : { ok: false, dono: ja, erro: c.codigo + ' é de outra empresa do galpão' };
  (d.donos || (d.donos = {}))[c.numero] = emp;
  if (!gravarCadastro(d)) return { ok: false, erro: 'não consegui gravar o cadastro das caixas master' };
  return { ok: true, dono: emp };
}

/* (Codex #1220) a caixa que esta empresa reivindicou e NÃO chegou a guardar (a contagem recusou ou não gravou): volta a ser de
   ninguém — reivindicar ANTES de gravar é o que impede as duas empresas de cadastrarem a mesma etiqueta; soltar depois de não
   gravar é o que impede a recusada de ficar presa numa empresa que não a tem. Só a dona solta. { txt, empresa } → { ok } | erro */
function soltar(o) {
  const c = ler(o && o.txt), emp = String((o && o.empresa) || '').trim().slice(0, 40);
  if (!c || !emp) return { ok: false, erro: 'caixa ou empresa inválida' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  if (!d.donos || d.donos[c.numero] !== emp) return { ok: true };
  delete d.donos[c.numero];
  return gravarCadastro(d) ? { ok: true } : { ok: false, erro: 'não consegui gravar o cadastro das caixas master' };
}

/* 10/12 (WMS v148) — O ADMIN APAGA etiquetas que nunca foram usadas: o `lote` inteiro (as dele sem dono), ou `codigo` (uma só).
   A usada (com dono) fica — no lote, a resposta diz quais (`em_uso`); a uma só com dono é recusada (`em_uso`: quem apaga é a
   contagem da dona). Os apagados vão pra `livres` (o próximo gerar começa por eles) e saem do lote; os do fim descem o `ultimo`.
   { lote | codigo } → { ok, apagadas: [códigos], em_uso: [códigos] } | { ok:false, erro, st?, em_uso? } */
function apagar(o) {
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master — nada foi apagado' };
  const livres = livresDe(d), dono = (n) => (d.donos && d.donos[n]) || null;
  let alvo;
  if (o && o.lote != null) {
    const numero = inteiro(o.lote);
    const l = numero >= 1 ? d.lotes.find((x) => x && x.numero === numero) : null;
    if (!(numero >= 1)) return { ok: false, erro: 'qual lote? (o número dele)' };
    if (!l || !numsDe(l).length) return { ok: false, st: 404, erro: 'o lote ' + numero + (l ? ' já foi apagado' : ' não existe') };
    alvo = numsDe(l);
  } else {
    const c = ler(o && o.codigo);
    if (!c) return { ok: false, erro: 'caixa master inválida (ex.: CXM-000123)' };
    if (c.numero > d.ultimo || livres.indexOf(c.numero) >= 0) return { ok: false, st: 404, erro: c.codigo + (c.numero > d.ultimo ? ' ainda não foi gerada' : ' já foi apagada') };
    if (dono(c.numero)) return { ok: false, em_uso: true, erro: c.codigo + ' já foi usada (está na contagem) — quem a apaga é a caixa, na 🔖 Caixas com código' };
    alvo = [c.numero];
  }
  const sai = alvo.filter((n) => !dono(n)), fica = alvo.filter((n) => dono(n));
  if (sai.length) {
    for (const l of d.lotes) { const n = numsDe(l); if (n.some((x) => sai.indexOf(x) >= 0)) { const resto = n.filter((x) => sai.indexOf(x) < 0); l.nums = resto; if (resto.length) { l.de = resto[0]; l.ate = resto[resto.length - 1]; } } }
    let lv = livres.concat(sai).filter((n, i, a) => a.indexOf(n) === i).sort((a, b) => a - b);
    while (lv.length && lv[lv.length - 1] === d.ultimo) { lv.pop(); d.ultimo--; }   /* (os do fim: a numeração volta) */
    d.livres = lv;
    if (Array.isArray(d.fila)) d.fila = d.fila.filter((x) => sai.indexOf(x && x.numero) < 0);   /* (v149: a apagada não espera impressão) */
    if (d.impressao) for (const n of sai) delete d.impressao[n];   /* (Codex, revisão de 11/12: o número volta sem a história da etiqueta) */
    if (Array.isArray(d.pedidos)) d.pedidos = d.pedidos.filter((x) => !x || ![x.numero].concat(Array.isArray(x.nums) ? x.nums : []).some((n) => sai.indexOf(n) >= 0));   /* (v151: qualquer uma do cadastro) */   /* (e o envio que a pediu não acha mais ela) */
    if (!gravarCadastro(d)) return { ok: false, erro: 'não consegui gravar o cadastro das caixas master — nada foi apagado' };
  }
  return { ok: true, apagadas: sai.map(codigo), em_uso: fica.map(codigo) };
}

/* 10/12 (WMS v149) — O ENVIO DO 📍 MAPEAMENTO (Codex #1225): o identificador que a tela manda (o mesmo nas tentativas de um
   cadastro) → o código que ele já pediu, ou null — (v151) e `codigos`: todos os que o mesmo cadastro gerou (a 1ª é o `codigo`).
   11/12 (Codex, revisão de 11/12, itens 1 e 2 — "uma caixa física de 12 peças pode virar 24"): o RECIBO guarda a data (`em`) e o
   ESTÁGIO (`reservado`: os códigos nasceram e a caixa ainda não foi guardada; `guardado`: guardada, as etiquetas ainda não na fila —
   Codex #1244: a caixa em branco de um recibo que já guardou foi desfeita, nunca se refaz; `pronto`: guardada e com as etiquetas na fila) e fica
   RECIBO_DIAS — era só os últimos 200, e depois de 200 outros cadastros o mesmo envio de novo virava outra caixa. O celular guarda
   o envio que ficou sem resposta (cadastro-pendente-galpao.js) por menos tempo que isso. `estagio: null` = recibo de antes desta
   versão. EM CURSO (comecarPedido/terminarPedido): o mesmo envio, um por vez neste servidor — o segundo ouve "ainda gravando";
   o recibo `reservado` que NÃO está em curso é o de um servidor que caiu no meio: a rota retoma com os MESMOS códigos */
const MAX_PEDIDOS = 5000;
const RECIBO_DIAS = 30;
/* os recibos que ficam: os de até RECIBO_DIAS (o sem data, de antes, fica até o teto), no máximo MAX_PEDIDOS — os mais novos */
const aparar = (lista, agora) => { const lim = agora - RECIBO_DIAS * 864e5; return lista.filter((x) => x && (!x.em || !(Date.parse(x.em) < lim))).slice(-MAX_PEDIDOS); };
const pedidoValido = (v) => (typeof v === 'string' && /^[A-Za-z0-9_-]{6,40}$/.test(v) ? v : null);
function doPedido(id) {
  const pid = pedidoValido(id);
  if (!pid) return { ok: true, codigo: null, codigos: [] };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  const x = (Array.isArray(d.pedidos) ? d.pedidos : []).find((p) => p && p.id === pid);
  if (!x || !Number.isInteger(x.numero)) return { ok: true, codigo: null, codigos: [] };
  /* (v151) as várias que o mesmo cadastro gerou, na ordem — a primeira é a de sempre */
  const ns = Array.isArray(x.nums) && x.nums.length && x.nums.every(Number.isInteger) ? x.nums : [x.numero];
  return { ok: true, codigo: codigo(x.numero), codigos: ns.map(codigo), estagio: x.estagio || null };
}
/* o estágio do recibo: { pedido, estagio } → { ok } | erro (o recibo que não existe mais: nada) */
function marcarPedido(o) {
  const pid = pedidoValido(o && o.pedido);
  if (!pid) return { ok: true };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  const x = (Array.isArray(d.pedidos) ? d.pedidos : []).find((p) => p && p.id === pid);
  if (!x || x.estagio === o.estagio) return { ok: true };
  x.estagio = String(o.estagio || '').slice(0, 20);
  return gravarCadastro(d) ? { ok: true } : { ok: false, erro: 'não consegui gravar o cadastro das caixas master' };
}
const emCurso = new Set();
/* o mesmo envio, um por vez: false = já está em curso (neste servidor). Sem identificador, sempre (o envio de antes desta versão) */
function comecarPedido(id) { const pid = pedidoValido(id); if (!pid) return true; if (emCurso.has(pid)) return false; emCurso.add(pid); return true; }
function terminarPedido(id) { const pid = pedidoValido(id); if (pid) emCurso.delete(pid); }
const pedidoEmCurso = (id) => { const pid = pedidoValido(id); return !!pid && emCurso.has(pid); };
/* 11/12 (Codex, revisão de 11/12, item 2) — A SITUAÇÃO DA ETIQUETA de cada código (`impressao`: { [numero]: { estado, em } }): `fila`
   (entrou na fila 🖨️ do notebook) ou `impressa` (o notebook deu baixa). O código sem situação nunca entrou na fila. É o que deixa a
   rota completar a fila depois de uma queda sem mandar de novo uma que já saiu. codigo → { ok, estado: 'fila'|'impressa'|null, em } */
function etiqueta(txt) {
  const c = ler(txt);
  if (!c) return { ok: false, erro: 'caixa master inválida (ex.: CXM-000123)' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  const x = d.impressao && d.impressao[c.numero];
  return { ok: true, estado: x ? x.estado : null, em: x ? x.em : null };
}
/* a caixa GUARDADA entra na fila 🖨️: { codigo, sku, pecas, medida, endereco, empresa, quem, agora } → { ok } | erro (já estava: nada) */
function porNaFila(o) {
  const c = ler(o && o.codigo);
  if (!c) return { ok: false, erro: 'caixa master inválida (ex.: CXM-000123)' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  const f = Array.isArray(d.fila) ? d.fila : [];
  if (f.some((x) => x && x.numero === c.numero)) return { ok: true };
  const txt = (v, n) => (v == null || v === '' ? null : String(v).slice(0, n)), em = new Date(o.agora == null ? Date.now() : o.agora).toISOString();
  (d.impressao || (d.impressao = {}))[c.numero] = { estado: 'fila', em };   /* (Codex, revisão de 11/12: a situação da etiqueta) */
  d.fila = f.concat([{ numero: c.numero, em, por: txt(o.quem, 60), sku: txt(o.sku, 120),
    pecas: Number.isInteger(o.pecas) ? o.pecas : null, medida: o.medida && typeof o.medida === 'object' ? { l: o.medida.l, a: o.medida.a, p: o.medida.p } : null,
    endereco: txt(o.endereco, 40), empresa: txt(o.empresa, 40) }]);
  return gravarCadastro(d) ? { ok: true } : { ok: false, erro: 'não consegui gravar o cadastro das caixas master' };
}
/* A FILA 🖨️ A IMPRIMIR: as etiquetas das caixas cadastradas no 📍 Mapeamento, a mais velha primeiro (`pego`: quem pegou pra
   imprimir e até quando) → { ok, itens: [{ codigo, numero, em, por, sku, pecas, medida, endereco, empresa, pego? }] } | erro */
function fila() {
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  return { ok: true, itens: (Array.isArray(d.fila) ? d.fila : []).filter((x) => x && Number.isInteger(x.numero)).map((x) => Object.assign({ codigo: codigo(x.numero) }, x)) };
}
/* impressas (ou apagadas pela caixa): saem da fila. { codigos, impressas?, agora? } → { ok, tiradas } | erro (as que não estavam, nada).
   (Codex, revisão de 11/12) `impressas: true` (a baixa do notebook): a situação delas vira `impressa` */
function tirarDaFila(o) {
  const nums = (Array.isArray(o && o.codigos) ? o.codigos : []).map(ler).filter(Boolean).map((c) => c.numero);
  if (!nums.length) return { ok: false, erro: 'quais etiquetas? (os códigos CXM-…)' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  const antes = Array.isArray(d.fila) ? d.fila : [], ficam = antes.filter((x) => !x || nums.indexOf(x.numero) < 0);
  if (ficam.length === antes.length) return { ok: true, tiradas: 0 };
  d.fila = ficam;
  if (o.impressas === true) { const em = new Date(o.agora == null ? Date.now() : o.agora).toISOString(); for (const x of antes) if (x && nums.indexOf(x.numero) >= 0) (d.impressao || (d.impressao = {}))[x.numero] = { estado: 'impressa', em }; }
  if (!gravarCadastro(d)) return { ok: false, erro: 'não consegui gravar o cadastro das caixas master' };
  return { ok: true, tiradas: antes.length - ficam.length };
}

/* PEGAR as da fila pra imprimir (Codex #1225 — duas abas com o "Imprimir sozinho" mandavam a mesma etiqueta duas vezes): as que
   ninguém pegou (ou cujo prazo passou) ficam desta `aba` por PEGA_MS. { aba, quem, agora } → { ok, itens } | erro */
const PEGA_MS = 5 * 60 * 1000;
const pegaVale = (x, agora) => !!(x && x.pego && Date.parse(x.pego.ate) > agora);
function pegarDaFila(o) {
  const aba = String((o && o.aba) || '').slice(0, 40);
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(aba)) return { ok: false, erro: 'qual aba? (o identificador da tela)' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  const agora = o.agora == null ? Date.now() : o.agora, ate = new Date(agora + PEGA_MS).toISOString(), quem = String((o && o.quem) || '').slice(0, 60) || null;
  const minhas = (Array.isArray(d.fila) ? d.fila : []).filter((x) => x && Number.isInteger(x.numero) && (!pegaVale(x, agora) || x.pego.aba === aba));
  if (!minhas.length) return { ok: true, itens: [] };
  for (const x of minhas) x.pego = { aba, quem, ate };
  if (!gravarCadastro(d)) return { ok: false, erro: 'não consegui gravar o cadastro das caixas master' };
  return { ok: true, itens: minhas.map((x) => Object.assign({ codigo: codigo(x.numero) }, x)) };
}
/* não imprimiu: as que esta `aba` pegou voltam a ser de quem pegar. { codigos, aba } → { ok } | erro */
function soltarDaFila(o) {
  const nums = (Array.isArray(o && o.codigos) ? o.codigos : []).map(ler).filter(Boolean).map((c) => c.numero), aba = String((o && o.aba) || '');
  if (!nums.length || !aba) return { ok: false, erro: 'quais etiquetas, e de qual aba?' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro das caixas master' };
  let mudou = false;
  for (const x of (Array.isArray(d.fila) ? d.fila : [])) if (x && x.pego && x.pego.aba === aba && nums.indexOf(x.numero) >= 0) { delete x.pego; mudou = true; }
  if (mudou && !gravarCadastro(d)) return { ok: false, erro: 'não consegui gravar o cadastro das caixas master' };
  return { ok: true };
}

module.exports = { ler, codigo, listar, gerar, lote, buscar, reivindicar, soltar, apagar, doPedido, marcarPedido, comecarPedido, terminarPedido, pedidoEmCurso, etiqueta, RECIBO_DIAS, MAX_PEDIDOS, porNaFila, fila, tirarDaFila, pegarDaFila, soltarDaFila, PREFIXO, MAX_LOTE, MAX_NUMERO, PEGA_MS };
