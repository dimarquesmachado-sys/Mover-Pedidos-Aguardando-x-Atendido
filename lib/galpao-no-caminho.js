'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/galpao-no-caminho.js — AS 2 VIAS: O QUE DÁ PRA LEVAR E GUARDAR NO CAMINHO DA SEPARAÇÃO (24/12/2026 — docs/NORTE-WMS.md)

   O dono: "sair pruma onda de separacao e ter na tela um item ou devolução pra guardar … Usar o carrinho pras 2 vias". O estoquista já vai
   passar pelas ruas da lista: leva junto a peça pequena que está em 🚚 A guardar e a deixa no lugar dela, em vez de voltar só pra isso.

   O QUE ENTRA (é ajuda, nunca obrigação — o 📥 Guardar de sempre é que grava, com todas as travas dele):
     · peça SOLTA de devolução ou de outra entrada — a compra e a importação vão no palete, na empilhadeira (o dono, 11/12: "Qdo for
       recebimento de compra, aí é na empilhadeira, no palete"); até MAX_PECAS peças e, no peso que se sabe, até MAX_KG;
     · da devolução, só as peças que a TRIAGEM aprovou (lib/galpao-triagem-devolucao › conferirGuarda — a mesma regra do 📥 Guardar): a que
       não se sabe ou voltou com defeito não é sugerida;
     · o produto em 2+ volumes fica fora (são caixas grandes, cada uma no lugar dela);
     · o destino é o que o "💡 onde guardar" responde — embaixo (nada de escada nem empilhadeira) e numa RUA por onde a lista passa.
   Pergunta por no máximo MAX_PERGUNTAS produtos (cada uma faz a conta do galpão inteiro) e mostra até MAX_ITENS; os que já têm posição
   numa rua da lista vêm primeiro.

     candidatos(notas, onde, ruas, ehDevolucao) → [{ nota, numero, i, sku, nome, falta, devolucao, perto, data }]
     destino(resposta, falta) → { posicao, pecas } | null   (a resposta de /localizacao-guardar-onde)
     montar({ notas, ruas, onde(sku) → [posições], perguntar(sku, qtd) → resposta | null, ehDevolucao(cfop), aprovadas(item de devolução) → quantas peças podem ir pra posição boa | null (não se sabe),
              kg(sku) → kg | null, volumes(sku) → N | null }) → { itens: [{ nota, numero, i, sku, nome, pecas, falta, posicao }], sem_resposta }
       (`sem_resposta`: alguma pergunta não respondeu — pode faltar coisa na lista)
   ═══════════════════════════════════════════════════════════════════════════════ */
const MAX_PECAS = 10, MAX_KG = 15, MAX_PERGUNTAS = 8, MAX_ITENS = 5, MAX_TRIAGENS = 15;
const NO_PALETE = ['importacao', 'compra'];

const ruaDe = (codigo) => { const m = /^([A-Z]{1,2})-/.exec(String(codigo || '')); return m ? m[1] : null; };

function candidatos(notas, onde, ruas, ehDevolucao) {
  const r = [];
  for (const n of Array.isArray(notas) ? notas : []) {
    if (!n || n.fora || n.pedido_fora || n.completa || NO_PALETE.indexOf(n.tipo) >= 0) continue;
    (n.itens || []).forEach((it, i) => {
      const falta = it && it.codigo && !it.pendencia ? Number(it.quantidade) - (Number(it.guardado) || 0) : 0;
      if (!Number.isInteger(falta) || falta < 1 || falta > MAX_PECAS) return;
      const ali = (typeof onde === 'function' && onde(it.codigo)) || [];
      r.push({ nota: n.id, numero: n.numero || null, i, sku: it.codigo, nome: it.descricao || it.codigo, falta, devolucao: ehDevolucao(it.cfop) === true, perto: ali.some((c) => ruas.indexOf(ruaDe(c)) >= 0), data: String(n.data_emissao || '') });
    });
  }
  /* os que já moram numa rua da lista primeiro; depois a nota mais antiga (espera há mais tempo) */
  return r.sort((a, b) => (b.perto ? 1 : 0) - (a.perto ? 1 : 0) || (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
}

function destino(r, falta) {
  if (!r || !r.divisao || (r.divisao.reserva && r.divisao.reserva.caixas > 0)) return null;   /* (caixa fechada não vai no carrinho) */
  const alto = Array.isArray(r.alto) ? r.alto : [], c = r.divisao.casa;
  if (c && c.pecas > 0) return alto.indexOf(c.codigo) >= 0 ? null : { posicao: c.codigo, pecas: Math.min(falta, c.pecas) };
  const s = r.solta && Array.isArray(r.solta.sugestoes) ? r.solta.sugestoes.find((x) => x && alto.indexOf(x.codigo) < 0) : null;
  if (!s) return null;
  const pecas = s.cabe_mais == null ? falta : Math.min(falta, s.cabe_mais);
  return pecas > 0 ? { posicao: s.codigo, pecas } : null;
}

async function montar(o) {
  const ruas = Array.isArray(o.ruas) ? o.ruas : [], itens = [];
  let perguntas = 0, triagens = 0, semTriagem = false, semResposta = false;
  if (!ruas.length) return { itens, sem_resposta: false };
  for (const c of candidatos(o.notas, o.onde, ruas, o.ehDevolucao)) {
    if (itens.length >= MAX_ITENS || perguntas >= MAX_PERGUNTAS) break;
    if (o.volumes(c.sku) !== 1) continue;
    /* a triagem é outro serviço: até MAX_TRIAGENS perguntas, e a primeira sem resposta encerra (a tela não espera o prazo de cada uma) */
    if (c.devolucao && (semTriagem || triagens >= MAX_TRIAGENS)) continue;
    if (c.devolucao) triagens++;
    const boas = c.devolucao ? await o.aprovadas(c) : c.falta;
    if (boas === null) { semTriagem = semResposta = true; continue; }
    const kg = o.kg(c.sku), leva = Math.min(c.falta, boas, kg > 0 ? Math.floor(MAX_KG / kg) : Infinity);
    if (leva < 1) continue;
    perguntas++;
    const r = await o.perguntar(c.sku, leva);
    if (!r) { semResposta = true; continue; }
    const d = destino(r, leva);
    if (!d || ruas.indexOf(ruaDe(d.posicao)) < 0) continue;
    itens.push({ nota: c.nota, numero: c.numero, i: c.i, sku: c.sku, nome: c.nome, pecas: d.pecas, falta: c.falta, posicao: d.posicao });
  }
  itens.sort((a, b) => (a.posicao < b.posicao ? -1 : a.posicao > b.posicao ? 1 : 0));
  return { itens, sem_resposta: semResposta };
}

module.exports = { MAX_PECAS, MAX_KG, MAX_PERGUNTAS, MAX_ITENS, MAX_TRIAGENS, ruaDe, candidatos, destino, montar };
