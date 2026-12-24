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

   A CASA COM OUTRO PRODUTO contado (`outros` — só a fixada pelo admin fica assim; `tipo`: o da posição): a regra do 📥 Guardar (D6) —
   no porta-palete ou na bandeja com 2 outros, nada desce ('casa_ocupada'); na bandeja com 1 outro, só até o nível (o lugar que sobra
   não se sabe), dito.

   O LIMITE DE PESO (24/12, passo 6h3) — `pesoCabe(de)`: quantas peças ainda podem vir de `de` sem a casa passar do limite (a bandeja da
   estante: 50 kg, todos os lugares dela — lib/galpao-peso-trava); null: sem limite, ou não se sabe. A caixa que passaria é pulada, como a que
   não cabe, e é dito. Em `daEmpresa`, as casas da mesma bandeja dividem o limite, a mais urgente primeiro (`peso(codigo)` e `kgPeca(sku, codigo)`: o peso de uma peça do item daquela posição).

   repor({ casa: { codigo, tem, minimo, alvo, maximo, master?, pequena_demais?, outros?, tipo? }, demanda?, reserva: [{ posicao, desde?, caixas:
     [{ lpn?, pecas }] }], pesoCabe? }) → { casa, tem, motivo, urgente, abaixo, nivel, descer: [{ posicao, lpn, pecas }], fica, falta_onda, avisos }
     `motivo`: 'repor' (há caixa pra descer) · 'ok' (a casa cobre: acima do mínimo e da demanda) · 'nao_cabe' (precisa, mas nenhuma
     caixa inteira cabe agora) · 'sem_reserva' (precisa, e não há caixa do produto na reserva) · 'sem_conta' (falta o número: a
     contagem da casa, o mínimo, a capacidade) · 'casa_com_caixa' (D11) · 'casa_ocupada' (outro produto ali). `fica`: o que a casa terá com as caixas que descem;
     `falta_onda`: as peças da demanda de agora que nem assim a casa cobre (0 sem urgência). Pura: não lê nem grava nada.

   AS REPOSIÇÕES DE UMA EMPRESA (8b1b, 17/12) — `daEmpresa`: cada casa DELA (lib/galpao-casa › juntar, as duas empresas do galpão) com o
   que tem nela (`itens`: a contagem dela, posição por posição — a de /localizacao-casas com o detalhe; a casa com caixa master ou caixa
   com código do produto é `master`), a demanda de agora (`demanda`: SKU → as peças da fila do checkout ainda não separadas; o produto
   fora do mapa é 0 — a fila foi lida; `demanda` null: a fila não leu, e a urgência não se sabe) e a reserva (`livres`: o de
   lib/galpao-separacao › livres — só o que nenhuma lista aberta vai pegar): a caixa com código pelas peças dela, até somar o livre; a caixa master SEM
   código pelas peças por caixa da posição (as caixas inteiras do livre); a peça solta noutra posição não é reserva (juntar é o 8b2). "A
   mais antiga" é a posição contada há mais tempo.
   A COR (D20 — o dono, 17/12): 🔴 a urgente com caixa pra descer ("se tiver q pegar mais caixas, durante a separação, aí tem q ser na
   hora sim"); 🟡 a normal (a casa abaixo do mínimo, os pedidos de agora cobertos); a que não tem caixa pra descer vai SEM cor — é dita
   (a falta da onda, sem reserva, não cabe, sem a conta), não é tarefa. A ordem: 🔴, 🟡, as sem cor; dentro, a maior falta da onda e a
   menor casa primeiro (a que esvazia antes).
     daEmpresa({ empresa, casas (com o `tipo` da posição), itens, demanda, livres, peso?, kgPeca? }) → { reposicoes: [{ sku, nome, img, classe, prioridade, …repor }], cobertas }
     (`cobertas`: quantas casas dela não precisam de nada agora)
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
  const base = { casa: codigo, tem, urgente: false, abaixo: false, nivel: null, descer: [], fica: tem, falta_onda: 0 };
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
  /* (o Codex, #1390) a casa com OUTRO produto contado (só a fixada pelo admin fica assim — `outros`, das duas empresas): a medida da
     casa é a da posição inteira, e o outro já ocupa parte. A mesma regra do 📥 Guardar (lib/galpao-guardar-onde › dividir, D6): no
     porta-palete (um produto por posição) ou na bandeja que já tem 2 outros, nada desce pra lá; na bandeja com 1 outro, o que sobra não
     se sabe — desce só até o nível (nunca além), dito, e sem o nível nada */
  const outros = Array.isArray(c.outros) ? c.outros.filter((o2) => typeof o2 === 'string' && o2) : [];
  if (outros.length && (c.tipo !== 'estante' || outros.length >= 2)) {
    avisos.push('na casa ' + codigo + ' tem outro produto contado (' + outros.slice(0, 3).join(', ') + '): nada desce pra lá — confira a casa');
    return fim('casa_ocupada', { falta_onda: faltaSem });
  }
  const incerta = outros.length > 0;
  if (incerta) avisos.push('a casa ' + codigo + ' divide a bandeja com ' + outros[0] + ': o lugar que sobra não se sabe — desce só até o nível, confira se cabe');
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
  if (incerta && nivel === null) { avisos.push('na casa dividida, sem o nível nada desce'); return fim('sem_conta', { falta_onda: faltaSem }); }
  const teto = incerta ? Math.min(cap, nivel) : cap;
  const ps = ordenarReserva(x.reserva, codigo);
  const pesoCabe = typeof x.pesoCabe === 'function' ? x.pesoCabe : () => null;
  let fica = tem, pesou = 0, pulouPeso = false;
  const descer = [];
  fora: for (const p of ps) {
    for (const cx of p.caixas) {
      if (nivel === null ? descer.length >= 1 : fica >= nivel) break fora;
      if (fica + cx.pecas > teto) continue;   /* (não cabe: a próxima que couber) */
      const mp = pesoCabe(p.posicao);
      if (mp !== null && pesou + cx.pecas > mp) { pulouPeso = true; continue; }   /* (24/12, 6h3: passaria do limite de peso — a próxima, mais leve) */
      if (mp !== null) pesou += cx.pecas;
      descer.push({ posicao: p.posicao, lpn: typeof cx.lpn === 'string' && cx.lpn ? cx.lpn : null, pecas: cx.pecas });
      fica += cx.pecas;
    }
  }
  if (pulouPeso && descer.length) avisos.push('⚖️ a casa ' + codigo + ' não aguenta todas as caixas que faltam: passaria do limite de peso');
  const falta = urgente && demanda > fica ? demanda - fica : 0;
  if (falta > 0) avisos.push('a casa não comporta a onda: ' + falta + (falta === 1 ? ' peça sai' : ' peças saem') + ' direto da reserva');
  if (descer.length) return fim('repor', { descer, fica, falta_onda: falta });
  if (!ps.length) { avisos.push('nenhuma caixa do produto na reserva'); return fim('sem_reserva', { falta_onda: falta }); }
  avisos.push(pulouPeso ? '⚖️ a casa ' + codigo + ' não aguenta mais uma caixa: passaria do limite de peso' : 'nenhuma caixa inteira cabe na casa agora');
  return fim('nao_cabe', { falta_onda: falta });
}

/* o livre de UMA posição (lib/galpao-separacao › livres) → as caixas que podem descer dela (as com código, pelas peças de cada uma; a
   master sem código, quantas inteiras cabem no livre, pelas peças por caixa); outra coisa (peça solta): nenhuma.
   (o Codex, #1390) as com código também cabem no LIVRE: a lista feita antes de as caixas ganharem código reservou PEÇAS ali, não uma
   caixa — o `cx` traz todas, o `livre` já desconta a reserva. Desce só a soma que cabe no livre (as que sobram ficam pra lista) */
function caixasDoLivre(c) {
  if (!c || typeof c !== 'object') return [];
  const pc = inteiroPos(c.pc), livre = inteiroNaoNeg(c.livre);
  if (Array.isArray(c.cx) && c.cx.length) {
    if (livre === null) return [];
    const out = [];
    let soma = 0;
    for (const x of c.cx) {
      if (!x || typeof x.codigo !== 'string' || !x.codigo || !inteiroPos(x.pecas) || soma + x.pecas > livre) continue;
      out.push({ lpn: x.codigo, pecas: x.pecas });
      soma += x.pecas;
    }
    return out;
  }
  if (c.master !== true || !pc || livre === null) return [];
  /* (24/12, 6g4e — D22) a posição com peças SOLTAS junto das caixas (`sol`: as soltas livres dela — lib/galpao-separacao › livresDe): as
     soltas não são caixa — 3 caixas de 10 + 12 soltas são 3 caixas pra descer, não 4 */
  const sol = inteiroNaoNeg(c.sol) || 0;
  return Array.from({ length: Math.floor(Math.max(0, livre - sol) / pc) }, () => ({ lpn: null, pecas: pc }));
}
const RANK = { vermelha: 0, amarela: 1 };
const cor = (r) => (r.motivo === 'repor' ? (r.urgente ? 'vermelha' : 'amarela') : null);

function daEmpresa(o) {
  const x = o || {}, empresa = x.empresa, itens = x.itens && typeof x.itens === 'object' ? x.itens : {};
  const demanda = x.demanda && typeof x.demanda === 'object' ? x.demanda : null, livres = x.livres && typeof x.livres === 'object' ? x.livres : {};
  const nova = () => require('./galpao-peso-trava').contaDasSugestoes(x.peso);
  const kgDe = (s, c) => { const k = typeof x.kgPeca === 'function' ? x.kgPeca(s, c) : null; return k > 0 ? k : null; };
  const lista = [], contas = new Map();
  let cobertas = 0;
  for (const c of Array.isArray(x.casas) ? x.casas : []) {
    if (!c || c.empresa !== empresa || typeof c.sku !== 'string' || !c.sku || typeof c.codigo !== 'string' || !c.codigo) continue;
    const ali = (Array.isArray(itens[c.codigo]) ? itens[c.codigo] : []).filter((it) => it && it.sku === c.sku);
    const tem = ali.reduce((n, it) => n + (Number.isInteger(it.qtd) && it.qtd > 0 ? it.qtd : 0), 0);
    const master = ali.some((it) => it.qtd > 0 && (it.master === true || it.lpn === true));
    /* (o Codex, #1390) o outro produto contado na casa: o da outra empresa vem da escolha (`outros`); o desta, da contagem também */
    const outros = [...new Set((Array.isArray(c.outros) ? c.outros : []).concat((Array.isArray(itens[c.codigo]) ? itens[c.codigo] : [])
      .filter((it) => it && typeof it.sku === 'string' && it.sku !== c.sku && it.qtd > 0).map((it) => it.sku)))];
    const reserva = (Array.isArray(livres[c.sku]) ? livres[c.sku] : []).map((l) => ({ posicao: l && l.endereco, desde: l && l.contado_em, caixas: caixasDoLivre(l) }));
    const conta = (pesos) => repor({ casa: { codigo: c.codigo, tem, minimo: c.minimo, alvo: c.alvo, maximo: c.maximo, master, pequena_demais: c.pequena_demais === true, outros, tipo: c.tipo || null },
      demanda: demanda === null ? null : Number.isInteger(demanda[c.sku]) ? demanda[c.sku] : demanda[c.sku] == null ? 0 : demanda[c.sku], reserva, pesoCabe: (de) => pesos.cabe(c.codigo, de, kgDe(c.sku, de)) });
    const r = conta(nova());
    if (r.motivo === 'ok') { cobertas++; continue; }
    const linha = Object.assign({ sku: c.sku, nome: c.nome || null, img: c.img || null, classe: c.classe || null, prioridade: cor(r) }, r);
    contas.set(linha, conta);
    lista.push(linha);
  }
  const rank = (r) => (r.prioridade in RANK ? RANK[r.prioridade] : 2);
  const ordem = (a, b) => rank(a) - rank(b) || b.falta_onda - a.falta_onda || (a.tem == null ? 1 : 0) - (b.tem == null ? 1 : 0) || (a.tem || 0) - (b.tem || 0) || a.sku.localeCompare(b.sku);
  lista.sort(ordem);
  /* (24/12, 6h3) as casas na mesma bandeja dividem um limite só: na ordem da fila, cada uma refeita com o que as de antes já levam */
  const pesos = nova();
  for (const l of lista) {
    if (l.motivo !== 'repor') continue;
    const r = contas.get(l)(pesos);
    for (const d of r.descer) pesos.entra(l.casa, d.posicao, (kgDe(l.sku, d.posicao) || 0) * d.pecas);
    Object.assign(l, r, { prioridade: cor(r) });
  }
  lista.sort(ordem);
  return { reposicoes: lista, cobertas };
}

module.exports = { repor, ordenarReserva, daEmpresa, caixasDoLivre };
