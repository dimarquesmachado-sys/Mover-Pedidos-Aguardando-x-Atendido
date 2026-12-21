'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/produto-volumes.js — O PRODUTO QUE VEM EM MAIS DE UM VOLUME (21/12/2026)

   O caso: o GH1T (guincho hidráulico) chega e sai em 2 caixas, com o MESMO EAN nas duas. O Bling tem o campo "Volumes" no cadastro,
   mas não dá um código pra cada caixa. O dono (21/12):
     "acho q o melhor era criar um gerar um código interno GH1T-parte2 e q imprimisse isso num cód d barras … Se amanhã chegar outro
     item com 2 volumes, eu conseguir cadastrar pegar essa etiqueta em algum lugar"
     "E dashboard entender que não são tipo 2 custos duas vezes, não duplicar nada, pois é 1 produto só, apenas 2 ou mais volumes"
     "se for acima de 2 volumes, me liberar pra escolher se quero imprimir a etiqueta do volume 1 (no caso o 1 é sempre o EAN já
     próprio) e o restante … SKU-parte2 ou SKU-parte3 ou SKU-parte4 e um código de barras q identifique isso pra ser lido no leitor"
   E depois: "se atualizar o sistema nosso tem q pegar essa informação de volumes" (o campo Volumes do cadastro do Bling) e "pedir ao
   chinês pra que no 2o volume já venha … SKU-parte2 sku-parte3" (a caixa já chega com o código).
   Então: o produto continua UM SKU no Bling (um custo, um estoque em unidades). Quantos volumes ele tem fica AQUI, por empresa (o
   arquivo na pasta de cache dela), de uma de duas fontes:
     · `bling` — o campo Volumes do cadastro (≥ 2), gravado aqui sozinho quando o produto é lido (doBling); o Volumes que volta pra 1
       no Bling fica como "1" (não some: Codex #1438 — o valor velho guardado num kit não o traz de volta; só o produto que já teve
       mais de um volume guarda o 1, o arquivo não cresce com o catálogo inteiro);
     · `painel` — o admin marcou na tela de produto; vale POR CIMA do Bling (inclusive "1": o Volumes do Bling está errado).
   O volume 1 é o código de sempre (o EAN, ou o SKU); do 2 em diante, o código é "<SKU>-parte<N>" (a etiqueta impressa pelo painel, ou a
   que o fornecedor já mandou na caixa), e quem lê um código pergunta aqui se é a parte de um produto. Docs: docs/PRODUTO-VOLUMES.md.

   Só o que está MARCADO aqui vale: "X-parte2" de um produto sem volumes marcados é só um código (a busca segue como sempre) — um SKU
   que por acaso termine assim não vira volume de outro.

     arquivo(dir)                  → o caminho do arquivo da empresa
     codigoDaParte(sku, n)         → "GH1T-parte2" (n ≥ 2) | o SKU (n = 1) | null
     lerCodigo(codigo)             → { sku, parte } (o código tem a forma "<SKU>-parte<N>", N ≥ 2 — sem conferir o cadastro) | null
     ler(dir)                      → { ok: true, skus: { SKU: { volumes, fonte, por, em } } } | { ok: false, erro } (ilegível: não se sabe)
     volumesDe(dir, sku)           → N (1 = um volume só, o normal) | null (o arquivo não lê: não se sabe)
     parteDe(dir, codigo)          → { sku, parte, volumes } (a parte de um produto MARCADO, N ≤ volumes) | { erro } (marcado, mas
                                     sem aquele volume) | null (não é parte de nada marcado)
     marcar(dir, sku, n, por, agora) → { ok, sku, volumes, igual? } | { ok: false, erro, st }   (o admin: fonte `painel`)
     doBling(dir, sku, n, agora, op?) → { ok, mudou } (o Volumes do Bling lido agora; não mexe no que o admin marcou). op.soSeNovo: o
                                     valor GUARDADO (o kit do cache): só preenche o produto sem registro nenhum — nunca muda o que
                                     uma leitura nova já gravou (Codex #1438)
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const NOME = 'produto-volumes.json';
const MAX_VOLUMES = 9;   /* (um produto em mais de 9 caixas é engano de digitação; e o "-parte" de 1 dígito cabe na etiqueta) */
const MAX_SKU = 60;
const MAX_HIST = 300;
const RX = /^(.+)-parte([2-9])$/i;

const arquivo = (dir) => path.join(String(dir || ''), NOME);
const chave = (sku) => String(sku == null ? '' : sku).trim().toUpperCase();

function codigoDaParte(sku, n) {
  const s = String(sku == null ? '' : sku).trim();
  if (!s || !Number.isInteger(n) || n < 1 || n > MAX_VOLUMES) return null;
  return n === 1 ? s : s + '-parte' + n;
}

function lerCodigo(codigo) {
  const m = RX.exec(String(codigo == null ? '' : codigo).trim());
  if (!m || !m[1].trim()) return null;
  return { sku: m[1].trim(), parte: Number(m[2]) };
}

function ler(dir) {
  let txt;
  try { txt = fs.readFileSync(arquivo(dir), 'utf8'); } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, skus: {}, historico: [] };
    return { ok: false, erro: 'não deu pra ler os volumes dos produtos (' + (e && e.message) + ')' };
  }
  let j;
  try { j = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'o arquivo dos volumes dos produtos está ilegível (' + e.message + ')' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j) || !j.skus || typeof j.skus !== 'object' || Array.isArray(j.skus)) return { ok: false, erro: 'o arquivo dos volumes dos produtos está num formato desconhecido' };
  const skus = {};
  for (const k of Object.keys(j.skus)) {
    const v = j.skus[k];
    const fonte = v && v.fonte === 'bling' ? 'bling' : v && v.fonte === 'painel' ? 'painel' : null;
    if (k !== chave(k) || !k || k.length > MAX_SKU || !v || !fonte || !Number.isInteger(v.volumes) || v.volumes < 1 || v.volumes > MAX_VOLUMES) {
      return { ok: false, erro: 'o arquivo dos volumes dos produtos tem um SKU inválido: ' + String(k).slice(0, 20) };
    }
    skus[k] = { volumes: v.volumes, fonte, por: typeof v.por === 'string' ? v.por : null, em: typeof v.em === 'string' ? v.em : null };
  }
  return { ok: true, skus, historico: Array.isArray(j.historico) ? j.historico.filter((h) => h && typeof h === 'object').slice(-MAX_HIST) : [] };
}

function volumesDe(dir, sku) {
  const l = ler(dir);
  if (!l.ok) return null;
  const v = l.skus[chave(sku)];
  return v ? v.volumes : 1;
}

function parteDe(dir, codigo) {
  const c = lerCodigo(codigo);
  if (!c) return null;
  const l = ler(dir);
  if (!l.ok) return null;   /* (não se sabe: a busca segue como sempre — o código não vira parte de nada no escuro) */
  const v = l.skus[chave(c.sku)];
  if (!v || v.volumes < 2) return null;   /* (o 1 que o admin marcou: o produto não tem parte nenhuma) */
  if (c.parte > v.volumes) return { erro: 'o ' + c.sku + ' tem ' + v.volumes + ' volumes — não existe a parte ' + c.parte, sku: c.sku, volumes: v.volumes };
  return { sku: c.sku, parte: c.parte, volumes: v.volumes };
}

function marcar(dir, sku, n, por, agora) {
  const k = chave(sku);
  if (!k || k.length > MAX_SKU || /\s/.test(k)) return { ok: false, st: 400, erro: 'diga o SKU do produto' };
  if (RX.test(k)) return { ok: false, st: 400, erro: 'o ' + k + ' já é o código de um volume — marque no SKU do produto' };
  if (!Number.isInteger(n) || n < 1 || n > MAX_VOLUMES) return { ok: false, st: 400, erro: 'quantos volumes: um número de 1 a ' + MAX_VOLUMES };
  const l = ler(dir);
  if (!l.ok) return { ok: false, st: 409, erro: l.erro + ' — nada foi mudado' };
  const at = l.skus[k] || null, era = at ? at.volumes : 1;
  if (at && at.fonte === 'painel' && era === n) return { ok: true, sku: k, volumes: n, igual: true };
  const quando = new Date(typeof agora === 'number' ? agora : Date.now()).toISOString(), quem = String(por || '').slice(0, 60) || null;
  l.skus[k] = { volumes: n, fonte: 'painel', por: quem, em: quando };   /* (o "1" também fica: vale por cima do Volumes do Bling) */
  const g = gravar(dir, l.skus, l.historico.concat([{ em: quando, por: quem, sku: k, de: era, para: n }]));
  return g.ok ? { ok: true, sku: k, volumes: n } : g;
}

function doBling(dir, sku, n, agora, op) {
  const k = chave(sku);
  if (!k || k.length > MAX_SKU) return { ok: false, mudou: false };
  const v = Number.isInteger(n) && n >= 2 ? Math.min(n, MAX_VOLUMES) : 1;
  const l = ler(dir);
  if (!l.ok) return { ok: false, mudou: false };
  const at = l.skus[k] || null;
  if (at && at.fonte === 'painel') return { ok: true, mudou: false };   /* (o admin manda) */
  if (at && op && op.soSeNovo) return { ok: true, mudou: false };   /* (o guardado não muda o que uma leitura nova gravou) */
  if ((at ? at.volumes : 1) === v) return { ok: true, mudou: false };
  const quando = new Date(typeof agora === 'number' ? agora : Date.now()).toISOString();
  l.skus[k] = { volumes: v, fonte: 'bling', por: 'Bling', em: quando };   /* (o 1 só chega aqui no produto que já teve mais de um) */
  const g = gravar(dir, l.skus, l.historico.concat([{ em: quando, por: 'Bling', sku: k, de: at ? at.volumes : 1, para: v }]));
  return { ok: g.ok, mudou: g.ok };
}

function gravar(dir, skus, hist) {
  const historico = hist.slice(-MAX_HIST);
  const f = arquivo(dir), tmp = f + '.novo-' + process.pid + '-' + Math.random().toString(36).slice(2, 8);
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify({ skus, historico }));
    fs.renameSync(tmp, f);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (_) { /* não chegou a existir */ }
    return { ok: false, st: 500, erro: 'não deu pra gravar os volumes (' + (e && e.message) + ') — nada foi mudado' };
  }
  return { ok: true };
}

module.exports = { arquivo, codigoDaParte, lerCodigo, ler, volumesDe, parteDe, marcar, doBling, MAX_VOLUMES, NOME };
