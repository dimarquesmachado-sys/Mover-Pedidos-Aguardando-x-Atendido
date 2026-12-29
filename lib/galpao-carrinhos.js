'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-carrinhos.js — OS CARRINHOS DE PICKING (08/12/2026, passo 7 do WMS — docs/NORTE-WMS.md)

   O dono (06/12): "Mais pra frente eu vou querer endereçar os pacotes da separação. Vou arrumar um carrinho de picking,
   colocar caixas, etiqueto cada caixa com um código, e vc poderá atribuir cada pedido e seus produtos a uma caixa". E (08/12),
   as escolhas: cada carrinho cadastrado com o número de caixas dele; o estoquista bipa a caixa depois do produto (caixa errada
   é recusada); a lista não passa do carrinho (um pedido por caixa); as etiquetas o sistema imprime, na Zebra.

   Esta peça é o CADASTRO (7a): os carrinhos (1 a 9) e quantas caixas cada um tem (1 a 60), e o CÓDIGO de cada caixa:
     CAR-1-07 = carrinho 1, caixa 07
   O código de barras é o próprio código: o prefixo CAR- (como o LOC- do endereço) faz o leitor nunca confundir a caixa com
   EAN, SKU ou posição — e só letras, dígitos e hífen (símbolo muda conforme o teclado do leitor).

   O cadastro é UM SÓ pro galpão (não por empresa), como os endereços: o carrinho é físico, e as duas empresas que dividem o
   galpão usam os mesmos. Fica em /data (o disco do serviço).

   09/12 (o 1º passo das ONDAS — docs/NORTE-WMS.md): o dono, "cada lugar vai ter sua medida"; "cadastrar tb carrinho pra
   ruas, pois vai q um carrinho é mto grande e não entre numa rua"; "a gte cria um carrinho só pra itens volumosos". Cada
   carrinho guarda também:
     medidas    uma por lugar, na ordem das caixas: { l, a, p } em cm (largura × altura × profundidade) | null (não medido)
     ruas       as ruas da planta em que ele entra | null (todas — a rua nova da planta entra sozinha)
     volumosos  true: o carrinho é só pra itens volumosos
   Quem não manda um deles mantém o que estava (o cadastro de antes do 09/12 continua valendo: sem medida, todas as ruas).
   A onda (o 3º passo) é quem usa.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const arquivoExiste = require('./arquivo-existe');   /* (29/12: o disco que falha não é "não existe") */
const path = require('path');

const ARQUIVO = () => process.env.GALPAO_CARRINHOS_FILE || '/data/galpao-carrinhos.json';
const PREFIXO = 'CAR-';
const MAX_CARRINHOS = 9;
const MAX_CAIXAS = 60;
const MAX_MEDIDA = 500;   /* cm — maior que isso é digitação errada (um lugar de carrinho de 5 m) */

const dois = (n) => String(n).padStart(2, '0');
const inteiro = (v) => { const n = Number(v); return Number.isInteger(n) ? n : NaN; };
/* o código da caixa: CAR-1-07 */
const codigo = (carrinho, caixa) => PREFIXO + carrinho + '-' + dois(caixa);

/* aceita "CAR-1-07", " car-1-7 " → { carrinho, caixa, codigo } | null. Sem o CAR- na frente não é caixa (pode ser SKU) */
const RE = /^CAR-([1-9])-(\d{1,2})$/;
function ler(txt) {
  const m = RE.exec(String(txt == null ? '' : txt).trim().toUpperCase());
  if (!m) return null;
  const carrinho = Number(m[1]), caixa = Number(m[2]);
  if (caixa < 1 || caixa > MAX_CAIXAS) return null;
  return { carrinho, caixa, codigo: codigo(carrinho, caixa) };
}

/* ── o cadastro ── */
function lerCadastro() {
  try {
    const f = ARQUIVO();
    if (!arquivoExiste(f)) return { carrinhos: {} };
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    return d && d.carrinhos && typeof d.carrinhos === 'object' && !Array.isArray(d.carrinhos) ? d : null;
  } catch (e) { return null; }   /* arquivo ilegível: NÃO é "vazio" — quem grava recusa, pra não apagar o que existe */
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
const ERRO_LER = { ok: false, erro: 'não consegui ler o cadastro dos carrinhos — nada foi mudado' };

/* o carrinho como a tela recebe: com o código de cada caixa (09/12: e as medidas, as ruas e o volumosos — o de antes, sem eles,
   sai sem medida, em todas as ruas, não volumosos) */
const comCaixas = (c) => Object.assign({}, c, {
  medidas: Array.from({ length: c.caixas }, (_, i) => (Array.isArray(c.medidas) && c.medidas[i]) || null),
  ruas: Array.isArray(c.ruas) ? c.ruas : null, volumosos: c.volumosos === true,
  codigos: Array.from({ length: c.caixas }, (_, i) => codigo(c.numero, i + 1)) });

/* os carrinhos em ordem → { ok, carrinhos } | erro */
function listar() {
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro dos carrinhos' };
  const l = Object.values(d.carrinhos).filter((c) => c && inteiro(c.numero) >= 1).sort((a, b) => a.numero - b.numero);
  return { ok: true, carrinhos: l.map(comCaixas) };
}

/* (09/12) a medida de um lugar: { l, a, p } em cm, cada uma > 0 e até MAX_MEDIDA (uma casa decimal) | null → { ok, m } */
function medidaDe(m) {
  if (m == null) return { ok: true, m: null };
  if (typeof m !== 'object' || Array.isArray(m)) return { ok: false };
  const r = {};
  for (const k of ['l', 'a', 'p']) {
    const v = typeof m[k] === 'number' ? m[k] : typeof m[k] === 'string' && m[k].trim() ? Number(m[k].replace(',', '.')) : NaN;
    r[k] = Math.round(v * 10) / 10;   /* (arredonda antes de conferir: 0,04 vira 0 e não vale) */
    if (!(r[k] > 0 && r[k] <= MAX_MEDIDA)) return { ok: false };
  }
  return { ok: true, m: r };
}
/* (09/12) as ruas em que o carrinho entra: null = todas; a lista, em maiúsculas, sem repetir, em ordem; `validas` (as da
   planta, quando quem chama sabe) recusa a que não existe → { ok, ruas } | { ok:false, erro } */
function ruasDe(ruas, validas) {
  if (ruas === null) return { ok: true, ruas: null };
  if (!Array.isArray(ruas)) return { ok: false, erro: 'as ruas: uma lista (ou nenhuma, pra todas)' };
  const l = [...new Set(ruas.map((r) => String(r == null ? '' : r).trim().toUpperCase()))].sort();
  const torta = l.find((r) => !/^[A-Z]{1,2}$/.test(r));
  if (torta !== undefined) return { ok: false, erro: 'rua inválida: ' + (torta || '(vazia)').slice(0, 10) };
  if (!l.length) return { ok: false, erro: 'escolha ao menos uma rua em que o carrinho entra' };
  if (Array.isArray(validas)) { const fora = l.find((r) => validas.indexOf(r) < 0); if (fora) return { ok: false, erro: 'a rua ' + fora + ' não existe na planta do galpão' }; }
  return { ok: true, ruas: l };
}

/* cria ou muda um carrinho: { numero (1–9), caixas (1–60), nome?, medidas?, ruas?, volumosos?, ruasValidas?, quem, agora }
   → { ok, carrinho, novo } | erro. (09/12) medidas / ruas / volumosos que não vêm ficam como estavam; as medidas acompanham o
   número de caixas (a caixa que sai leva a dela; a que entra nasce sem medida) */
function salvar(o) {
  const numero = inteiro(o && o.numero), caixas = inteiro(o && o.caixas);
  if (!(numero >= 1 && numero <= MAX_CARRINHOS)) return { ok: false, erro: 'o número do carrinho é de 1 a ' + MAX_CARRINHOS };
  if (!(caixas >= 1 && caixas <= MAX_CAIXAS)) return { ok: false, erro: 'o carrinho tem de 1 a ' + MAX_CAIXAS + ' caixas' };
  const nome = String((o && o.nome) == null ? '' : o.nome).trim().slice(0, 30);
  let medidasNovas = null;
  if (o.medidas !== undefined) {
    if (!Array.isArray(o.medidas) || o.medidas.length > caixas) return { ok: false, erro: 'as medidas: uma por lugar (o carrinho tem ' + caixas + ')' };
    medidasNovas = [];
    for (let i = 0; i < o.medidas.length; i++) {
      const r = medidaDe(o.medidas[i]);
      if (!r.ok) return { ok: false, erro: 'a medida do lugar ' + dois(i + 1) + ': largura, altura e profundidade em cm (de 0,1 a ' + MAX_MEDIDA + ')' };
      medidasNovas.push(r.m);
    }
  }
  let ruasNovas;
  if (o.ruas !== undefined) { const r = ruasDe(o.ruas, o.ruasValidas); if (!r.ok) return r; ruasNovas = r.ruas; }
  if (o.volumosos !== undefined && typeof o.volumosos !== 'boolean') return { ok: false, erro: 'volumosos: sim ou não (true ou false)' };
  const d = lerCadastro();
  if (!d) return ERRO_LER;
  const agora = new Date(o.agora == null ? Date.now() : o.agora).toISOString(), quem = String(o.quem || '').slice(0, 60) || null;
  const antes = d.carrinhos[numero], novo = !antes;
  const med = medidasNovas || (antes && Array.isArray(antes.medidas) ? antes.medidas : []);
  d.carrinhos[numero] = Object.assign({ numero, criado_em: agora, criado_por: quem }, antes || {}, { caixas, nome: nome || null,
    medidas: Array.from({ length: caixas }, (_, i) => med[i] || null),
    ruas: ruasNovas !== undefined ? ruasNovas : (antes && Array.isArray(antes.ruas) ? antes.ruas : null),
    volumosos: o.volumosos !== undefined ? o.volumosos : !!(antes && antes.volumosos) },
    novo ? {} : { mudado_em: agora, mudado_por: quem });
  if (!gravarCadastro(d)) return { ok: false, erro: 'não consegui gravar o cadastro dos carrinhos' };
  return { ok: true, novo, carrinho: comCaixas(d.carrinhos[numero]) };
}

/* tira um carrinho do cadastro → { ok } | erro */
function tirar(o) {
  const numero = inteiro(o && o.numero);
  if (!(numero >= 1 && numero <= MAX_CARRINHOS)) return { ok: false, erro: 'o número do carrinho é de 1 a ' + MAX_CARRINHOS };
  const d = lerCadastro();
  if (!d) return ERRO_LER;
  if (!d.carrinhos[numero]) return { ok: false, st: 404, erro: 'o carrinho ' + numero + ' não está cadastrado' };
  delete d.carrinhos[numero];
  if (!gravarCadastro(d)) return { ok: false, erro: 'não consegui gravar o cadastro dos carrinhos' };
  return { ok: true };
}

/* a caixa bipada existe? "CAR-1-07" → { ok, caixa: { carrinho, caixa, codigo } | null, erro? } */
function buscar(txt) {
  const c = ler(txt);
  if (!c) return { ok: false, erro: 'caixa inválida (ex.: CAR-1-07)' };
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro dos carrinhos' };
  const x = d.carrinhos[c.carrinho];
  if (!x) return { ok: true, caixa: null, erro: 'o carrinho ' + c.carrinho + ' não está cadastrado' };
  if (c.caixa > x.caixas) return { ok: true, caixa: null, erro: 'o carrinho ' + c.carrinho + ' tem ' + x.caixas + ' caixas — não existe a ' + dois(c.caixa) };
  return { ok: true, caixa: c };
}

module.exports = { ler, codigo, listar, salvar, tirar, buscar, medidaDe, ruasDe, PREFIXO, MAX_CARRINHOS, MAX_CAIXAS, MAX_MEDIDA };
