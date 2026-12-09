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
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');

const ARQUIVO = () => process.env.GALPAO_CARRINHOS_FILE || '/data/galpao-carrinhos.json';
const PREFIXO = 'CAR-';
const MAX_CARRINHOS = 9;
const MAX_CAIXAS = 60;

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
    if (!fs.existsSync(f)) return { carrinhos: {} };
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

/* o carrinho como a tela recebe: com o código de cada caixa */
const comCaixas = (c) => Object.assign({}, c, { codigos: Array.from({ length: c.caixas }, (_, i) => codigo(c.numero, i + 1)) });

/* os carrinhos em ordem → { ok, carrinhos } | erro */
function listar() {
  const d = lerCadastro();
  if (!d) return { ok: false, erro: 'não consegui ler o cadastro dos carrinhos' };
  const l = Object.values(d.carrinhos).filter((c) => c && inteiro(c.numero) >= 1).sort((a, b) => a.numero - b.numero);
  return { ok: true, carrinhos: l.map(comCaixas) };
}

/* cria ou muda um carrinho: { numero (1–9), caixas (1–60), nome?, quem, agora } → { ok, carrinho, novo } | erro */
function salvar(o) {
  const numero = inteiro(o && o.numero), caixas = inteiro(o && o.caixas);
  if (!(numero >= 1 && numero <= MAX_CARRINHOS)) return { ok: false, erro: 'o número do carrinho é de 1 a ' + MAX_CARRINHOS };
  if (!(caixas >= 1 && caixas <= MAX_CAIXAS)) return { ok: false, erro: 'o carrinho tem de 1 a ' + MAX_CAIXAS + ' caixas' };
  const nome = String((o && o.nome) == null ? '' : o.nome).trim().slice(0, 30);
  const d = lerCadastro();
  if (!d) return ERRO_LER;
  const agora = new Date(o.agora == null ? Date.now() : o.agora).toISOString(), quem = String(o.quem || '').slice(0, 60) || null;
  const antes = d.carrinhos[numero], novo = !antes;
  d.carrinhos[numero] = Object.assign({ numero, criado_em: agora, criado_por: quem }, antes || {}, { caixas, nome: nome || null },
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

module.exports = { ler, codigo, listar, salvar, tirar, buscar, PREFIXO, MAX_CARRINHOS, MAX_CAIXAS };
