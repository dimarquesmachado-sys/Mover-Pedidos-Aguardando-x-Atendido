'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-reposicao.js — A REPOSIÇÃO DA CASA: QUANDO, QUANTO E DE ONDE (17/12/2026 — passo 8b1a do norte do estoque,
   docs/NORTE-ESTOQUE-INTELIGENTE.md, "8b1 — Reposição")

   O dono, 15/12: "evitando movimentar empilhadeira à toa"; e (11/12) "precisa pegar reposição da caixa master e levar pra posições
   mais embaixo … Pra ser inteligente e o menos redundante possível". A separação tira da CASA (6f, embaixo); a empilhadeira desce
   caixa master da RESERVA pra casa na reposição — planejada, e não no meio da separação por uma peça. Esta peça é a CONTA, pura,
   de UMA casa (uma casa, uma reposição: nunca duas tarefas pra mesma casa); quem lê a contagem, a fila e as listas e monta a
   tarefa vem depois (8b1b). Refeita a cada consulta: o que a separação ou a contagem mudaram já entra (não manda descer o que já
   desceu).

   QUANDO NASCE
     · a casa caiu do MÍNIMO (6f) — a reposição normal (a fila a põe na hora ociosa);
     · ou a DEMANDA DE AGORA passa do que a casa tem — URGENTE: a separação vai faltar. A demanda de agora são as peças do produto
       AINDA NÃO SEPARADAS dos pedidos da fila do checkout, cada pedido uma vez (quem chama conta — a lista aberta e a fila são o
       mesmo pedido; o já separado não conta). Sem a demanda (null), a urgência não se sabe: só o mínimo vale, e é dito.
   QUANTO — caixas INTEIRAS, contadas pelas peças de CADA caixa (o registro dela; a sem código, as peças por caixa da posição —
   princípio 8), até o NÍVEL DE REPOSIÇÃO: o ALVO (6f); na urgente, o MAIOR entre o alvo e "a demanda de agora + o mínimo" (a casa
   cobre a onda e ainda fica com o mínimo — o exemplo do Codex: 80 na casa, alvo 100, mínimo 20, capacidade 300, demanda 150 → até
   170, não até 100). As caixas descem até a casa chegar no nível (a última pode passar dele: a caixa não se divide), e NUNCA
   passando da CAPACIDADE física (a trava): a caixa que não cabe é pulada e vai a próxima que cabe. Sem o alvo (sem o volume da
   peça, 6f), desce UMA caixa — a que couber — e é dito.
   DE ONDE — a posição da reserva com MENOS caixas do produto primeiro (esvazia e libera a posição) e, empatando, a mais antiga (o
   que entrou primeiro sai primeiro); dentro da posição, as caixas na ordem dela. A casa nunca é "reserva" de si mesma.
   A FALTA DA ONDA — o que a casa terá depois das caixas que CABEM ainda não cobre a demanda de agora: a diferença sai DIRETO da
   reserva, pela separação (a regra 3b: caixas fechadas inteiras; a menor que uma caixa, em etapas — `lib/galpao-separacao`). Aqui
   ela é só DITA (`falta_onda`, em peças: "a casa não comporta a onda: N peças saem da reserva"), seja o motivo a capacidade, a
   folga que sobrou ou a reserva que não tem caixa que caiba.
   O QUE NÃO SE FAZ AQUI — sem a capacidade da casa (sem a medida), nenhuma caixa é proposta (poderia não caber — número errado é
   pior que número ausente); a casa com CAIXA FECHADA do produto (a casa de caixas fechadas, D11 — a reposição de hoje ABRE a caixa
   na casa, e a mesma posição não junta caixa com código e peça solta) fica de fora, dita.

   repor({ casa: { codigo, tem, minimo, alvo, maximo, master?, pequena_demais? }, demanda?, reserva: [{ posicao, desde?, caixas:
     [{ lpn?, pecas }] }] }) → { casa, motivo, urgente, abaixo, nivel, descer: [{ posicao, lpn, pecas }], fica, falta_onda, avisos }
     `motivo`: 'repor' (há caixa pra descer) · 'ok' (a casa cobre: acima do mínimo e da demanda) · 'nao_cabe' (precisa, mas nenhuma
     caixa inteira cabe agora) · 'sem_reserva' (precisa, e não há caixa do produto na reserva) · 'sem_conta' (falta o número: a
     contagem da casa, o mínimo, a capacidade) · 'casa_com_caixa' (D11). `fica`: o que a casa terá com as caixas que descem;
     `falta_onda`: as peças da demanda de agora que nem assim a casa cobre (0 sem urgência). Pura: não lê nem grava nada.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const inteiroNaoNeg = (x) => (Number.isInteger(x) && x >= 0 ? x : null);
const inteiroPos = (x) => (Number.isInteger(x) && x > 0 ? x : null);

/* a reserva arrumada: só as posições com caixa de peças conhecidas (a casa nunca), a de MENOS caixas primeiro, empatando a mais
   antiga (a sem data por último), e por fim o código — a mesma ordem pra mesma contagem */
function ordenarReserva(reserva, casa) {
  const ps = [];
  for (const r of Array.isArray(reserva) ? reserva : []) {
    if (!r || typeof r.posicao !== 'string' || !r.posicao || r.posicao === casa) continue;
    const caixas = (Array.isArray(r.caixas) ? r.caixas : []).filter((c) => c && inteiroPos(c.pecas));
    if (!caixas.length) continue;
    ps.push({ posicao: r.posicao, desde: typeof r.desde === 'string' && r.desde ? r.desde : null, caixas });
  }
  return ps.sort((a, b) => a.caixas.length - b.caixas.length || (a.desde && b.desde ? a.desde.localeCompare(b.desde) : a.desde ? -1 : b.desde ? 1 : 0) || a.posicao.localeCompare(b.posicao));
}

function repor(o) {
  const x = o || {}, c = x.casa || {}, avisos = [];
  const codigo = typeof c.codigo === 'string' && c.codigo ? c.codigo : null;
  const tem = inteiroNaoNeg(c.tem), minimo = inteiroNaoNeg(c.minimo), alvo = inteiroPos(c.alvo), cap = inteiroPos(c.maximo);
  let demanda = null;
  if (x.demanda != null) {
    demanda = inteiroNaoNeg(x.demanda);
    if (demanda === null) avisos.push('a demanda da fila veio estranha: a urgência não se sabe');
  } else avisos.push('sem a fila do checkout: a urgência não se sabe (só o mínimo vale)');
  const base = { casa: codigo, urgente: false, abaixo: false, nivel: null, descer: [], fica: tem, falta_onda: 0 };
  const fim = (motivo, extra) => Object.assign({}, base, extra || {}, { motivo, avisos });
  if (!codigo) { avisos.push('sem a casa'); return fim('sem_conta'); }
  if (tem === null) { avisos.push('sem a contagem da casa'); return fim('sem_conta'); }
  const urgente = demanda !== null && demanda > tem, abaixo = minimo !== null && tem < minimo;
  base.urgente = urgente; base.abaixo = abaixo;
  /* a falta da onda sem nenhuma caixa descer (a casa como está) — o que a separação tira direto da reserva */
  const faltaSem = urgente ? demanda - tem : 0;
  if (!urgente && !abaixo) {
    if (minimo === null) { avisos.push('sem o mínimo da casa (sem o giro): não se sabe se precisa repor'); return fim('sem_conta'); }
    return fim('ok');
  }
  if (c.master === true) {
    avisos.push('a casa tem caixa fechada do produto: a reposição abre a caixa na casa — fica pra casa de caixas fechadas (D11)');
    return fim('casa_com_caixa', { falta_onda: faltaSem });
  }
  if (cap === null) {
    avisos.push('sem a medida da casa: não se sabe quantas caixas cabem — confira');
    return fim('sem_conta', { falta_onda: faltaSem });
  }
  if (c.pequena_demais === true) avisos.push('a casa é pequena demais pro produto (6f): pode não caber caixa inteira');
  /* o NÍVEL: o alvo; na urgente, o maior entre o alvo e a demanda + o mínimo. Sem o alvo, uma caixa só (dito) */
  let nivel = alvo;
  if (urgente) nivel = Math.max(alvo || 0, demanda + (minimo || 0));
  if (nivel === null) avisos.push('sem o alvo da casa (sem o volume da peça): desce uma caixa só');
  else if (nivel <= tem) { nivel = null; avisos.push('o alvo da casa não passa do que ela tem: desce uma caixa só'); }   /* (a 6f não deixa: o alvo é o mínimo + 1 caixa ou mais) */
  base.nivel = nivel;
  const ps = ordenarReserva(x.reserva, codigo);
  let fica = tem;
  const descer = [];
  fora: for (const p of ps) {
    for (const cx of p.caixas) {
      if (nivel === null ? descer.length >= 1 : fica >= nivel) break fora;
      if (fica + cx.pecas > cap) continue;   /* (não cabe: a próxima que couber) */
      descer.push({ posicao: p.posicao, lpn: typeof cx.lpn === 'string' && cx.lpn ? cx.lpn : null, pecas: cx.pecas });
      fica += cx.pecas;
    }
  }
  const falta = urgente && demanda > fica ? demanda - fica : 0;
  if (falta > 0) avisos.push('a casa não comporta a onda: ' + falta + (falta === 1 ? ' peça sai' : ' peças saem') + ' direto da reserva');
  if (descer.length) return fim('repor', { descer, fica, falta_onda: falta });
  if (!ps.length) { avisos.push('nenhuma caixa do produto na reserva'); return fim('sem_reserva', { falta_onda: falta }); }
  avisos.push('nenhuma caixa inteira cabe na casa agora');
  return fim('nao_cabe', { falta_onda: falta });
}

module.exports = { repor, ordenarReserva };
