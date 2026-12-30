'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/galpao-sem-cadastro.js — O PRODUTO CONTADO NO GALPÃO SEM CADASTRO NO BLING: O REGISTRO (30/12/2026)

   O dono, ao achar nos excluídos do Bling um produto que o WMS mostrava: "Até pq se não tem cadastro no Bling, é erro, tem q ser consertado. Nunca pode ter produto no WMS q não esteja
   vinculado no Bling. Nunca!" … "Se foi excluído, é por alguma razão. Mas se tem caixa no WMS, tem q sinalizar. Algum erro. Ou o Bling excluído errado. Ou no WMS precisa ser reetiquetado".

   <cache da empresa>/galpao-sem-cadastro.json: { skus: { SKU: { sku, id, nome, motivo: 'excluido' | 'sumiu', desde, avisado?, tentativas?, virou?: { sku, em, quem } } }, suspeitos: { SKU: { id, em: a última pergunta | null } } }
     · `skus`: os que o Bling confirmou que não têm cadastro (quem confirma é lib/checkout/cadastro-excluido);
     · `virou`: o admin disse que as peças são deste outro produto (lib/checkout/cadastro-excluido › reetiquetar): quem bipar a etiqueta velha fica sabendo qual colar;
     · `suspeitos`: vistos numa lista ou num aviso do Bling, ainda sem a confirmação (o Bling pode não ter respondido): a próxima passada confere.
   Quem usa: a contagem não aceita peça a MAIS deles (lib/galpao-estoque › definir — tirar, mover e contar menos seguem), a posição aberta os mostra em vermelho e a tela 🚫 do admin os lista.
   O arquivo que não lê: ninguém é barrado (não se sabe), e o erro é dito a quem lista.
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');

const ARQUIVO = 'galpao-sem-cadastro.json';
const chave = (s) => String(s == null ? '' : s).trim().toUpperCase();
const objeto = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : null);

function ler(dir) {
  let t; try { t = fs.readFileSync(path.join(String(dir), ARQUIVO), 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, skus: {}, suspeitos: {} } : { ok: false, erro: 'não consegui ler os produtos sem cadastro' }; }
  let d = null; try { d = JSON.parse(t); } catch (e) { d = null; }
  return objeto(d) && objeto(d.skus) && objeto(d.suspeitos) ? { ok: true, skus: d.skus, suspeitos: d.suspeitos } : { ok: false, erro: 'não consegui ler os produtos sem cadastro' };
}
function gravar(dir, d) {
  try { gravarAtomico(path.join(String(dir), ARQUIVO), JSON.stringify({ v: 1, skus: d.skus, suspeitos: d.suspeitos })); return { ok: true }; } catch (e) { return { ok: false, erro: 'não consegui gravar os produtos sem cadastro' }; }
}
/* o produto está marcado? → o registro | null (não está, ou não se sabe) */
/* (Codex #2591) a caixa 2 em diante de um produto em volumes (GH1T-parte2) é do cadastro dele */
function doSku(dir, sku) { const d = ler(dir); if (!d.ok || !Object.keys(d.skus).length) return null; const v = require('./galpao-volume').parte(dir, sku), k = chave(v ? v.base : sku); return d.ok && Object.prototype.hasOwnProperty.call(d.skus, k) ? d.skus[k] : null; }
const MOTIVO = { excluido: 'o cadastro foi EXCLUÍDO no Bling', sumiu: 'não existe cadastro no Bling' };
const recado = (x) => '🚫 ' + x.sku + ': ' + (MOTIVO[x.motivo] || MOTIVO.sumiu) + (x.virou && x.virou.sku ? '. Essas peças agora são o ' + x.virou.sku + ': cole a etiqueta dele e bipe de novo — nada foi lançado' : '. Separe a caixa e avise o admin — nada foi lançado');

module.exports = { ARQUIVO, MOTIVO, chave, ler, gravar, doSku, recado };
