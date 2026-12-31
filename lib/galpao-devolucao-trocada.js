'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/galpao-devolucao-trocada.js — A DEVOLUÇÃO EM QUE VOLTOU OUTRO PRODUTO (31/12/2026)

   O dono triou como divergente 2 G12-B-G9 que voltaram de uma venda de 2 GLOBO12-BRANCO (GOOD, NF 81895) e não achou no A guardar.
   O que ele quer: "O ideal, era eu conseguir gerar a devolução da NF com o mesmo produto X da NF de venda, mas no WMS, no A GUARDAR,
   refletisse os produtos que de fato vieram divergentes, entende? senão vai dar erro. No WMS o A GUARDAR vai entender que o produto
   q tá voltando é X, mas no caso é Y".

   A nota de devolução sai com o X, o da venda: foi ele que o Bling baixou. O Y a venda nunca baixou — no Bling ele nem mexe. Mas
   quem está na bancada é o Y, e é ele que ganha posição. Quem sabe disso é a triagem (o serviço de Devoluções responde quantas peças
   de cada produto vieram no lugar do que a nota diz: `trocadas` — lib/galpao-triagem-devolucao).

   itensQueVieram(itens, triagem, ehDevolucao) → os itens da nota como CHEGARAM, ou null (nada a trocar: a nota vale como está)
     itens     as linhas da nota ({ codigo, descricao, quantidade, unidade, gtin, cfop })
     triagem   { triada, itens: [{ sku, boas, defeito, indefinido, sem_chegada, trocadas?, titulo? }] } de UMA nota
     ehDevolucao(cfop)   a regra do CFOP (lib/galpao-entradas)
   · só com peça trocada na triagem; a nota de devolução comum não muda em nada;
   · vale a triagem: de cada produto, quantas peças ela recebeu. O que está na nota e veio fica na linha dele; o que veio e não está na
     nota toma a linha de quem não veio (ou entra no fim). O ÍNDICE de cada linha da nota nunca muda — o guardado aponta pra ele;
   · a linha trocada leva `trocado`: [{ codigo, qtd }], o que a nota diz e não veio — é o que a tela conta pro estoquista;
   · a linha da nota que não veio e que ninguém tomou fica com `nao_veio: true` (não se guarda, e não segura a nota);
   · a linha que não é de devolução (a nota mista), sem SKU ou sem quantidade fica como está;
   · a nota que já foi corrigida à mão no Bling (já diz o Y, na quantidade certa) não muda.
   ═════════════════════════════════════════════════════════════════════ */
const { chaveSku } = require('./galpao-estoque');

const n = (v) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : 0; };

function itensQueVieram(itens, triagem, ehDevolucao) {
  if (!Array.isArray(itens) || !triagem || triagem.triada !== true || !Array.isArray(triagem.itens)) return null;
  /* o que a triagem recebeu, por produto (o mesmo produto em duas linhas soma) */
  const veio = new Map();
  let trocadas = 0;
  for (const t of triagem.itens) {
    const k = chaveSku(t && t.sku), q = n(t && t.boas) + n(t && t.defeito) + n(t && t.indefinido);
    if (!q) continue;
    if (!k) return null;   /* (peça que a triagem recebeu sem dizer qual é: não dá pra montar a lista — a nota fica como está) */
    const v = veio.get(k) || { sku: String(t.sku).trim(), titulo: null, qtd: 0, trocadas: 0 };
    v.qtd += q; v.trocadas += n(t.trocadas); v.titulo = v.titulo || t.titulo || null; veio.set(k, v);
    trocadas += n(t.trocadas);
  }
  if (!trocadas) return null;
  const dev = [];
  itens.forEach((it, i) => { if (it && it.codigo && it.quantidade > 0 && ehDevolucao(it.cfop)) dev.push(i); });
  if (!dev.length) return null;
  const naNota = new Map();
  for (const i of dev) { const k = chaveSku(itens[i].codigo), x = naNota.get(k) || { codigo: itens[i].codigo, qtd: 0, linhas: [] }; x.qtd += itens[i].quantidade; x.linhas.push(i); naNota.set(k, x); }
  /* produto que veio CERTO e que a nota não tem (o SKU do anúncio, não o da nota): não dá pra casar as linhas — a nota fica como está */
  if ([...veio].some(([k, v]) => !naNota.has(k) && !v.trocadas)) return null;
  if (naNota.size === veio.size && [...naNota].every(([k, x]) => veio.has(k) && veio.get(k).qtd === x.qtd)) return null;
  const faltou = [...naNota].map(([k, x]) => ({ codigo: x.codigo, qtd: x.qtd - Math.min(x.qtd, veio.has(k) ? veio.get(k).qtd : 0) })).filter((x) => x.qtd > 0);
  const saida = itens.map((it) => Object.assign({}, it)), livres = [];
  /* o que está na nota e veio: na linha dele (o que passou da nota vai na última linha do produto) */
  for (const [k, x] of naNota) {
    let resta = veio.has(k) ? veio.get(k).qtd : 0;
    x.linhas.forEach((i, j) => {
      const q = j === x.linhas.length - 1 ? resta : Math.min(resta, itens[i].quantidade);
      if (!q) { livres.push(i); return; }
      if (q > itens[i].quantidade && faltou.length) saida[i].trocado = faltou;
      saida[i].quantidade = q; resta -= q;
    });
  }
  livres.sort((a, b) => a - b);
  /* o que veio e não está na nota: toma a linha de quem não veio; sem linha livre, entra no fim */
  const modelo = itens[dev[0]];
  for (const [k, v] of veio) {
    if (naNota.has(k)) continue;
    const novo = { codigo: v.sku, descricao: v.titulo, quantidade: v.qtd, unidade: modelo.unidade || null, gtin: null, cfop: modelo.cfop, trocado: faltou };
    if (livres.length) saida[livres.shift()] = novo; else saida.push(novo);
  }
  for (const i of livres) saida[i] = Object.assign({}, itens[i], { nao_veio: true });
  return saida;
}

module.exports = { itensQueVieram };
