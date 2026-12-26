'use strict';
/* lib/ml-full-excecoes.js — O QUE A VARREDURA DO ML FULL NÃO PODE DEIXAR PASSAR EM SILÊNCIO (26/12/2026, auditoria do Codex, A082).

   A varredura lê o ZIP de notas que o Mercado Livre manda. Duas coisas entravam só na lista `anomalias` da resposta, que a série joga fora: o período era dado
   como conferido e a vigia seguia em frente.
     · A CANCELADA QUE NÃO SAIU DA FILA: o ML cancelou uma nota cujo XML já estava salvo pra importar, e mover o arquivo falhou. Ela continuava no ZIP de
       importação — entraria no Bling como nota válida. Agora a chave é BLOQUEADA antes de mexer no arquivo: quem oferece XML pra importar pula a bloqueada, tenha o
       arquivo saído ou não. O bloqueio fica na memória e no disco, e sai quando a mudança dá certo.
     · O XML COM PROBLEMA (a chave de dentro não é a do nome, ou não diz se é entrada ou saída): não dá pra importar nem pra dizer que está no Bling, e refazer a
       varredura traz o mesmo arquivo. Vira uma EXCEÇÃO gravada, com o XML ao lado: o período fecha porque ela está anotada e aparece na saúde do sistema. Sem
       conseguir anotar, a nota conta como não conferida e o período NÃO fecha. Se um dia o ML mandar o XML certo, a exceção sai sozinha.

   criar(dir) → { bloquear, soltar, bloqueada }(empresa, chave) · registrar(empresa, id, dados, xml) → true | false · resolver(empresa, id) · listar(empresa) */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica');

function criar(dir) {
  const pastaBloq = path.join(dir, 'canceladas-bloqueadas'), pastaExc = path.join(dir, 'excecoes'), naMemoria = new Set();
  const nome = (empresa, x) => String(empresa) + '-' + String(x).replace(/[^\w-]/g, '');
  const apagar = (arq) => { try { fs.unlinkSync(arq); } catch (e) { /* não havia, ou o disco recusou: fica pra próxima */ } };

  function bloquear(empresa, chave) {
    const n = nome(empresa, chave); naMemoria.add(n);
    try { fs.mkdirSync(pastaBloq, { recursive: true }); gravarAtomico(path.join(pastaBloq, n + '.json'), JSON.stringify({ empresa, chave, desde: new Date().toISOString() })); }
    catch (e) { console.error('[ml-full] ' + empresa + ': a cancelada ' + String(chave).slice(25, 34) + ' ficou bloqueada só na memória (' + String((e && (e.code || e.message)) || e).slice(0, 80) + ')'); }
  }
  function soltar(empresa, chave) { const n = nome(empresa, chave); naMemoria.delete(n); apagar(path.join(pastaBloq, n + '.json')); }
  const bloqueada = (empresa, chave) => { if (!chave) return false; const n = nome(empresa, chave); return naMemoria.has(n) || fs.existsSync(path.join(pastaBloq, n + '.json')); };

  function registrar(empresa, id, dados, xml) {
    const base = path.join(pastaExc, nome(empresa, id));
    try {
      if (fs.existsSync(base + '.json')) return true;   /* já anotada: o `desde` é o da 1ª vez */
      fs.mkdirSync(pastaExc, { recursive: true });
      gravarAtomico(base + '.xml', String(xml == null ? '' : xml)); gravarAtomico(base + '.json', JSON.stringify(Object.assign({ empresa, id }, dados, { desde: new Date().toISOString() })));
      return true;
    } catch (e) { return false; }
  }
  function resolver(empresa, id) { const base = path.join(pastaExc, nome(empresa, id)); apagar(base + '.json'); apagar(base + '.xml'); }
  function listar(empresa) {
    let ns = []; try { ns = fs.readdirSync(pastaExc); } catch (e) { return []; }
    const out = [];
    for (const n of ns) { if (!n.endsWith('.json') || !n.startsWith(empresa + '-')) continue; try { out.push(JSON.parse(fs.readFileSync(path.join(pastaExc, n), 'utf8'))); } catch (e) { out.push({ empresa, id: n.slice(empresa.length + 1, -5), erro: 'a anotação não abre' }); } }
    return out;
  }
  return { bloquear, soltar, bloqueada, registrar, resolver, listar };
}
module.exports = { criar };
