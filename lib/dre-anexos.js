'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/dre-anexos.js — OS ARQUIVOS DOS LANÇAMENTOS DO DRE (23/12/2026 — D3 de docs/NORTE-DRE.md)

   O dono: "subir boleto, comprovante, alguma NF, enfim, uma área de anexo pra aquela linha de despesa". Aqui só o ARQUIVO: conferir,
   guardar, ler e tirar. A lista (de quem é, o nome, quem anexou) mora no lançamento (lib/dre-lancamentos).

   · O TIPO SAI DO CONTEÚDO, não do nome nem do que o navegador diz: PDF, JPEG, PNG ou WebP. O resto é recusado.
   · O NOME NO DISCO é nosso (A12.pdf, na pasta dre-anexos da empresa): o nome que vem de fora é só texto pra mostrar.
   · A pasta não é de pedido (só dígitos), então entra nos dois tipos de backup (backup-github).
   · Nada é apagado sozinho: só quando alguém tira o anexo.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');

const MAX_BYTES = 10 * 1024 * 1024;   /* a sugestão do D0: 10 MB por arquivo */
const MAX_POR_LANCAMENTO = 10;
const TIPOS = Object.freeze({ boleto: 'Boleto', comprovante: 'Comprovante', nf: 'NF', outro: 'Outro' });
const MIMES = Object.freeze({ pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' });

/* a extensão pelo começo do arquivo; null = não é um dos aceitos */
function extensaoDe(b) {
  if (!Buffer.isBuffer(b) || b.length < 12) return null;
  if (b.subarray(0, 1024).includes('%PDF-')) return 'pdf';   /* (há PDF com lixo antes do cabeçalho; os leitores aceitam até 1 KB) */
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}
/* o nome pra mostrar: sem pasta, sem caractere de controle nem de direção de texto; a extensão é a do conteúdo */
function nomeLimpo(nome, ext) {
  const t = String(nome == null ? '' : nome).split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069"<>|:*?]+/g, ' ').replace(/\s+/g, ' ').trim();
  const base = t.replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/^[.\s]+/, '');
  return (Array.from(base).slice(0, 80).join('').trim() || 'anexo') + '.' + ext;
}
const ehId = (id) => typeof id === 'string' && /^A[1-9]\d{0,9}$/.test(id);
function caminho(CACHE_DIR, id, ext) {
  if (!ehId(id) || !Object.prototype.hasOwnProperty.call(MIMES, ext)) throw new Error('dre-anexos: anexo inválido');
  return path.join(CACHE_DIR, 'dre-anexos', id + '.' + ext);
}
const guardar = (CACHE_DIR, id, ext, conteudo) => gravarAtomico(caminho(CACHE_DIR, id, ext), conteudo, { sincronizar: true });
const ler = (CACHE_DIR, id, ext) => fs.readFileSync(caminho(CACHE_DIR, id, ext));
function tirar(CACHE_DIR, id, ext) { try { fs.unlinkSync(caminho(CACHE_DIR, id, ext)); return true; } catch (e) { return !!(e && e.code === 'ENOENT'); } }

/* lê o corpo cru do pedido → Buffer. Passou do teto: para de guardar e recusa (`status` 413); a conexão que caiu no meio não vira
   arquivo pela metade */
function receber(req, max) {
  const teto = max || MAX_BYTES;
  return new Promise((ok, nao) => {
    const erro = (m, status) => nao(Object.assign(new Error(m), { status }));
    const dito = Number(req.headers && req.headers['content-length']);
    if (dito > teto) { erro('o arquivo passa de ' + Math.round(teto / 1048576) + ' MB', 413); return; }
    let partes = [], tam = 0, fim = false;
    req.on('data', (c) => { if (fim) return; tam += c.length; if (tam > teto) { fim = true; partes = []; erro('o arquivo passa de ' + Math.round(teto / 1048576) + ' MB', 413); return; } partes.push(c); });
    req.on('end', () => { if (fim) return; fim = true; ok(Buffer.concat(partes)); });
    const caiu = () => { if (fim) return; fim = true; partes = []; erro('o envio foi interrompido', 400); };
    req.on('error', caiu); req.on('close', caiu);
  });
}

module.exports = { MAX_BYTES, MAX_POR_LANCAMENTO, TIPOS, MIMES, extensaoDe, nomeLimpo, ehId, caminho, guardar, ler, tirar, receber };
