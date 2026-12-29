'use strict';
/* ──────────────────────────────────────────────────────────────────────────────
   O ZIP DA ETIQUETA TRAZ MAIS DE UMA? (29/12/2026, auditoria do Codex A042 — a 1ª parte)

   A etiqueta da Amazon vem do Bling num arquivo zipado, e o checkout usa o 1º PDF de dentro. Se um dia o Bling mandar DOIS (um
   por volume, por exemplo), o segundo ficaria pra trás sem ninguém saber. Ninguém viu acontecer, e juntar os dois sem saber o
   que o segundo é pode sair errado também: a mesma etiqueta em dois tamanhos viraria duas etiquetas na mesma caixa.
   Então aqui só se ANOTA, com o arquivo de verdade: quantos ZIPs vieram com um e com mais de um, e, dos que vieram com mais, o
   tamanho e as páginas de cada um e se um é cópia do outro. Quem lê é a saúde do sistema (conector de leitura). Com o primeiro
   caso à vista, dá pra decidir.

   Não guarda a etiqueta, o nome do arquivo nem dado do comprador — só as medidas e o número interno do pedido no Bling.
   O que falha aqui não atrapalha a etiqueta: a anotação que não deu certo é dita no log.
   ────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { gravarAtomico } = require('../escrita-atomica');
const { zplCompleto } = require('./etiqueta-valida');

const ARQUIVO = '_etiquetas-zip.json', CASOS = 20;
const MM = 25.4 / 72;   /* ponto do PDF → milímetro */

const _doTipo = { pdf: (e) => /\.pdf$/i.test(e.entryName), zpl: (e) => /\.(txt|zpl)$/i.test(e.entryName) };

async function _medir(tipo, buf) {
  const m = { kb: Math.round(buf.length / 102.4) / 10 };
  if (tipo === 'zpl') return Object.assign(m, { etiquetas: zplCompleto(buf.toString('utf8')).blocos });
  try {
    const p = (await require('pdf-lib').PDFDocument.load(buf)).getPages();
    return Object.assign(m, { paginas: p.length, tamanhos_mm: [...new Set(p.map((x) => Math.round(x.getWidth() * MM) + 'x' + Math.round(x.getHeight() * MM)))] });
  } catch (e) { return Object.assign(m, { paginas: null, tamanhos_mm: null, motivo: 'o PDF não abre' }); }
}

function _ler(pasta) {
  let t; try { t = fs.readFileSync(path.join(pasta, ARQUIVO), 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return null; throw e; }
  const d = JSON.parse(t); if (!d || typeof d !== 'object' || !d.arquivos || !Array.isArray(d.casos)) throw new Error('registro ilegível');
  return d;
}

/* `entradas`: as do adm-zip (entryName, getData). Nunca lança. */
async function anotar(pasta, tipo, blingId, entradas, o) {
  const op = o || {};
  try {
    if (!pasta || !_doTipo[tipo]) return null;
    const docs = (entradas || []).filter(_doTipo[tipo]); if (!docs.length) return null;
    const em = new Date(typeof op.agora === 'function' ? op.agora() : Date.now()).toISOString();
    let caso = null;
    if (docs.length > 1) {
      const lidos = []; const vistos = new Map();
      for (const [i, e] of docs.entries()) {
        const buf = e.getData(), h = crypto.createHash('sha256').update(buf).digest('hex');
        lidos.push(Object.assign(await _medir(tipo, buf), vistos.has(h) ? { copia_do: vistos.get(h) } : {})); if (!vistos.has(h)) vistos.set(h, i + 1);
      }
      caso = { em, tipo, pedido_bling: String(blingId), documentos: lidos };
    }
    /* daqui pra baixo sem espera no meio: duas etiquetas ao mesmo tempo não apagam a anotação uma da outra */
    let d = null; try { d = _ler(pasta); } catch (e) { d = null; }
    if (!d) d = { desde: em, arquivos: {}, casos: [] };
    const c = d.arquivos[tipo] || (d.arquivos[tipo] = { com_um: 0, com_mais_de_um: 0 }); c[caso ? 'com_mais_de_um' : 'com_um']++;
    if (caso) d.casos = [caso, ...d.casos.filter((x) => !(x.tipo === tipo && x.pedido_bling === caso.pedido_bling))].slice(0, CASOS);   /* o ciclo baixa o mesmo pedido de novo: uma linha só */
    gravarAtomico(path.join(pasta, ARQUIVO), JSON.stringify(d));
    return caso;
  } catch (e) { console.error('[etiqueta-zip] não anotei: ' + ((e && e.message) || e)); return null; }
}

/* a pasta do checkout da empresa → o que está anotado (null = nenhum arquivo zipado desde que o registro existe) */
function daEmpresa(id, o) {
  const op = o || {}, raiz = op.raiz || path.join(__dirname, '..', '..');
  const base = path.join(raiz, require('./config-empresa').configCheckout(id).modulo, 'base.js');
  return _ler(fs.existsSync(base) ? require(base).CACHE_DIR : require('./montar-checkout-empresa').cacheDirDe(id));
}

module.exports = { anotar, daEmpresa, ARQUIVO, CASOS };
