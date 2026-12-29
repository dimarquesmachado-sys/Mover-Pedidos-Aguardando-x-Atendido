'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   A CÓPIA PRA REIMPRESSÃO DO PEDIDO FINALIZADO (28/12/2026, auditoria do Codex A159)

   Ao finalizar, a etiqueta, o pedido e os dados da nota são copiados da pasta ativa pro arquivo, que é de onde sai a reimpressão. A cópia parava na 1ª falha
   (disco cheio) só com um log, e no ciclo seguinte a pasta ativa era apagada: faltava o documento na hora de reimprimir.
     · cada documento é copiado num temporário ao lado, conferido pelo tamanho e só então toma o lugar; o que falha não impede os outros;
     · quem apaga a pasta ativa pergunta antes (lib/checkout/arquivo-empresa › podeApagar): com documento faltando, a pasta fica e a cópia é tentada no ciclo
       seguinte. Não mexe no Bling: a conferência já está registrada;
     · enquanto isso, a reimpressão lê da pasta que tem tudo.

     documentos(formato) → os nomes · copiar(de, para, formato) → { ok, falhas: [{ doc, erro }] }
     pastaDoPedido({ ARQUIVO_DIR, CACHE_DIR, ETIQ_FORMATO }, id) → a pasta de onde ler
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs'), path = require('path');

/* etiqueta.pdf: a que vem em PDF (Amazon, Madeira), guardada cedo; etiqueta-correios.zpl: o ZPL do Madeira; nf-simp.json: os dados do DANFE simplificado */
const documentos = (formato) => Array.from(new Set(['etiqueta.' + String(formato || 'zpl').toLowerCase(), 'etiqueta.pdf', 'etiqueta-correios.zpl', 'pedido.json', 'nf-simp.json']));
const info = (arq) => { try { return fs.statSync(arq); } catch (e) { if (e && (e.code === 'ENOENT' || e.code === 'ENOTDIR')) return null; throw e; } };

function copiar(de, para, formato) {
  const falhas = [];
  for (const doc of documentos(formato)) {
    const origem = path.join(de, doc), destino = path.join(para, doc), tmp = destino + '.copiando';
    try {
      const o = info(origem); if (!o) continue;
      const d = info(destino); if (d && d.size === o.size && d.mtimeMs >= o.mtimeMs) continue;   /* já está lá, e a origem não mudou depois */
      fs.copyFileSync(origem, tmp);
      if (fs.statSync(tmp).size !== o.size) throw new Error('a cópia saiu incompleta');
      fs.renameSync(tmp, destino);
    } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch (e2) { /* fica pro próximo */ } falhas.push({ doc, erro: String((e && e.message) || e) }); }
  }
  return { ok: !falhas.length, falhas };
}

/* o arquivo é a casa do finalizado; a pasta ativa vale enquanto o arquivo não tem tudo o que ela tem (ou o pedido ainda está na fila) */
function pastaDoPedido({ ARQUIVO_DIR, CACHE_DIR, ETIQ_FORMATO }, id) {
  const arq = path.join(ARQUIVO_DIR, String(id)), ativa = path.join(CACHE_DIR, String(id)), docs = documentos(ETIQ_FORMATO);
  const tem = (dir) => docs.filter((d) => fs.existsSync(path.join(dir, d))), noArq = tem(arq), naAtiva = tem(ativa);
  if (!naAtiva.includes('pedido.json')) return arq;
  return noArq.every((d) => naAtiva.includes(d)) && naAtiva.length > noArq.length ? ativa : arq;
}

module.exports = { documentos, copiar, pastaDoPedido };
