'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-caminho.js — 📊 RELATÓRIOS DO WMS · 10c: O CAMINHO DO ESTOQUISTA (13/12/2026)

   O dono: "mapa de onde as caixas q mais saem e caminho q o estoquista mais percorre … pense td q da pra bolar e entregar de
   relatorio e dados e apresentar nessa tela de relatórios".

   O que o WMS sabe do caminho: a ORDEM DOS BIPES. Cada separação é uma linha 'separacao' no histórico da empresa dona do
   produto (lib/galpao-estoque › separar) — { quando, quem, lista?, celulas: [{ endereco, antes, depois }], qtd }. De onde a
   pessoa veio antes do 1º bipe e pra onde foi depois do último (a bancada de embalagem), o WMS não sabe — e o relatório não
   inventa: a planta não tem metro nem a posição de uma rua em relação à outra, então NÃO HÁ DISTÂNCIA aqui, só a ordem.

   Aqui só a CONTA (pura; quem lê o histórico das duas empresas do galpão é a rota — lib/checkout/rotas-galpao-relatorios):
     viagens(partes) → { viagens: [{ quem, lista, inicio, fim, bipes, unidades, paradas: [[prédio, bipes, unidades], …],
                         empresa?, empresa_nome? }], ignoradas }
       `partes`: [{ linhas, dona: { id, nome } | null }] — as linhas de cada empresa (a da vizinha carimbada, como no
       /localizacao-tudo: a viagem leva a empresa do histórico em que o 1º bipe dela está)
   UMA VIAGEM = os bipes seguidos da MESMA PESSOA na MESMA LISTA (ou sem lista), na ordem da hora. Mais de PAUSA_MIN minutos
   entre um bipe e o seguinte, começa outra viagem (a pessoa foi fazer outra coisa: a passagem de uma rua pra outra depois de
   uma hora parada não é caminho andado). As `paradas` são os prédios na ordem em que ela bipou — bipes seguidos no mesmo
   prédio são uma parada só.
   A linha que não dá pra pôr no caminho (sem posição que se leia, sem data, sem quantidade) NÃO entra — e é CONTADA
   (`ignoradas`): número a menos calado é pior que o aviso.
   O nome de quem separou (`quem`) VAI na resposta: é o assunto do relatório — e a rota é só de admin.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const { qtdDa } = require('./galpao-saidas');

const PAUSA_MIN = 30;
const PREDIO_RE = /^([A-Z]{1,2}-\d{2})-\d{2}-\d{2}$/;   /* a posição 'D-21-01-01' → o prédio 'D-21' (como lib/checkout/painel/inventario-galpao › predioDe) */

function viagens(partes) {
  const bipes = [];
  let ignoradas = 0, ordem = 0;
  for (const p of Array.isArray(partes) ? partes : []) {
    if (!p || !Array.isArray(p.linhas)) continue;
    const dona = p.dona && p.dona.id ? { empresa: String(p.dona.id), empresa_nome: String(p.dona.nome || p.dona.id) } : null;
    for (const l of p.linhas) {
      if (!l || l.tipo !== 'separacao') continue;
      const c = Array.isArray(l.celulas) ? l.celulas[0] : null;
      const m = PREDIO_RE.exec(c && typeof c.endereco === 'string' ? c.endereco.trim().toUpperCase() : '');
      const t = Date.parse(String(l.quando || ''));
      const qtd = c ? qtdDa(l, c) : 0;
      if (!m || !isFinite(t) || !qtd) { ignoradas++; continue; }
      bipes.push({ t, ordem: ordem++, quando: new Date(t).toISOString(), quem: String(l.quem == null ? '' : l.quem).trim(), lista: l.lista ? String(l.lista) : '', predio: m[1], qtd, dona });
    }
  }
  /* na ordem da hora (as duas empresas juntas); na mesma hora, a ordem em que vieram */
  bipes.sort((a, b) => a.t - b.t || a.ordem - b.ordem);
  const abertas = new Map(), todas = [];
  for (const b of bipes) {
    const k = b.quem + '\u0000' + b.lista;
    let v = abertas.get(k);
    if (!v || b.t - v.ultimo > PAUSA_MIN * 60000) {
      v = { ultimo: b.t, viagem: Object.assign({ quem: b.quem, lista: b.lista, inicio: b.quando, fim: b.quando, bipes: 0, unidades: 0, paradas: [] }, b.dona) };
      abertas.set(k, v); todas.push(v.viagem);
    }
    const g = v.viagem, ult = g.paradas[g.paradas.length - 1];
    v.ultimo = b.t; g.fim = b.quando; g.bipes++; g.unidades += b.qtd;
    if (ult && ult[0] === b.predio) { ult[1]++; ult[2] += b.qtd; } else g.paradas.push([b.predio, 1, b.qtd]);
  }
  return { viagens: todas, ignoradas };
}

module.exports = { viagens, PAUSA_MIN };
