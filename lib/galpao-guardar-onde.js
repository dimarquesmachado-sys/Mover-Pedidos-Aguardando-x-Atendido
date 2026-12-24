'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-guardar-onde.js — ONDE GUARDAR O QUE CHEGA (17/12/2026 — passo 6g1 do norte do estoque,
   docs/NORTE-ESTOQUE-INTELIGENTE.md). A CONTA, pura: quem lê os arquivos e mostra a sugestão é o 📥 Guardar (6g2).

   O dono, 15/12: "não mexer a empilhadeira à toa … o estoquista andar o mínimo". É a decisão que mais pesa — tudo que entra passa
   por ela: acerta a entrada e o galpão melhora sozinho, sem mover nada. Em três etapas, nesta ordem (o norte, 6g):

   1. DIVIDIR a quantidade que chega, sempre em CAIXAS INTEIRAS (`dividir`):
      · as peças que chegam fora de caixa (o que não fecha em caixas inteiras, ou o produto sem caixa master) são SOLTAS: vão pra
        CASA até a capacidade dela; o que não couber vai pra uma posição 🟢/🟡 de peça solta (nunca pra reserva aérea);
      · pra CASA vão as caixas que levam a casa até a META, cada uma ABERTA INTEIRA lá — e só a caixa que ainda cabe inteira na
        CAPACIDADE (o alvo é meta; a capacidade é trava). A que não cabe inteira não abre: vai FECHADA pra reserva. O caso do Codex:
        80 soltas na casa, alvo 100, capacidade 300, chega 1 caixa de 100 → abre inteira (180); com capacidade 150, vai pra reserva;
      · a META é o alvo da casa (6f1); sem ele (sem o volume da área de picking), o mínimo + 1 caixa — o piso do alvo; sem os dois,
        nenhuma caixa abre (vai tudo pra reserva, dito). Sem a medida da casa, a caixa só abre se não passa da meta (dito);
      · pra RESERVA vão as caixas fechadas que sobraram;
      · o produto sem casa (o C, ou o A/B que ainda não tem uma) não tem parte da casa: as caixas são de reserva e as soltas, de
        solta. (A casa de caixas fechadas, D11, ainda não existe — o padrão do dono: toda casa é de peças soltas.)
      · a casa onde o produto está contado em 📦 caixa master FECHADA (`casa.master`): a contagem da posição é uma só por produto —
        peça solta ali apagaria a marca das caixas. Nada vai pra casa (as caixas, pra reserva; as soltas, pra solta), dito: a casa
        volta a receber quando as caixas dela forem abertas (a separação abre);
      · (o Codex, #1380) a casa com OUTRO produto contado (a fixada pelo admin pode estar assim — `casa.outros`, `casa.tipo`): no
        porta-palete (um produto por posição) ou na bandeja que já tem 2 outros, nada vai pra lá (dito); na bandeja com 1 outro, o
        lugar que sobra não se sabe — mas a capacidade conhecida continua TETO (o Codex, #1380: o outro junto deixa o que sobra
        incerto, nunca maior): as soltas vão até ela, e a caixa só abre se não passa da meta nem dela;
      · (o Codex, #1376) o produto SEM CLASSE (menos de 14 dias de venda — lib/galpao-giro dá null) vale como B, como o norte manda
        (6d): nunca como C, que mandaria o produto novo pro alto.
      dividir({ chegam, por_caixa, classe, casa: { codigo, tem, alvo, minimo, capacidade, master?, outros?, tipo? } | null }) →
        { casa: { codigo, pecas, soltas, caixas_abertas } | null, reserva: { caixas, pecas }, solta: { pecas }, avisos }

   2. as TRAVAS de cada parte, e 3. a NOTA das posições que sobraram (`lugares`):
      travas (a posição sai da lista; a nota NUNCA passa por cima de uma trava):
      · área de defeito; a casa de OUTRO produto, mesmo vazia; a posição de porta-palete com OUTRO produto contado (um produto por
        posição) e a bandeja da estante que já tem 2 outros (D6: até 2 produtos por bandeja); a posição com as 📦 caixas com código
        do produto — pra qualquer parte (o Codex, #1376: a entrada recusa ali — lib/galpao-estoque › guardar: "guarde em outra
        posição"); e a posição com o produto em OUTRA FORMA (a caixa fechada onde ele está solto, a peça solta onde ele está em
        caixa master, a caixa com outras peças por caixa, ou de OUTRA MEDIDA — a regra do dono, até 2 cm por lado: lib/checkout/
        painel/caixa-medida-galpao › mesma; o Codex, #1376): a contagem da posição é uma só por produto, com uma medida de caixa —
        misturar apagaria a marca da caixa master (a separação perderia as caixas inteiras) ou a medida da que chega;
      · NÃO CABE: a posição que se SABE sem lugar pra uma peça (a solta) ou uma caixa inteira (a reserva — e o que cabe ali conta em
        caixas inteiras: o Codex, #1376); a que não se sabe vale,
        com o aviso "sem medida: confira se cabe", e vem depois das medidas;
      · o PESO (D3, até os limites do 6h): a caixa de 25 kg ou mais não vai acima do nível 01;
      · a ZONA: a solta, e TUDO do A/B sem casa, só 🟢/🟡 (a separação vai buscar ali — nunca o alto, nem quando há posição aérea do
        mesmo produto pela metade: a zona vem antes de qualquer nota); a reserva vai pro alto (🔴 empilhadeira e 🟠 escada) e, sem
        nenhuma lá, pro chão — dito;
      a nota, nesta ordem:
        1. o MESMO PRODUTO com espaço: completa antes de abrir outra posição (consolida já na entrada);
        2. a RESERVA PERTO DA CASA: a mesma rua da casa do produto, o andar mais perto (a reposição desce menos);
        3. a MEDIDA conhecida antes da que não se sabe;
        4. o MENOR LUGAR EM QUE CABE: a que cobre tudo antes da que cobre parte; entre as que cobrem, a de menos espaço sobrando
           (não usa um porta-palete inteiro pra 1 caixa quando há bandeja que serve);
        5. o PESO DESCE: a caixa a partir de 15 kg (o padrão, D19 do norte — o dono decide) vai no nível mais baixo;
        6. o CAMINHO: a de menos esforço (lib/galpao-esforco › comparar: a zona, o andar da rua, o código).
      lugares({ parte: 'solta'|'reserva', pecas, por_caixa, medida_caixa, kg_caixa, classe, tem_casa, casa: { codigo, rua, andar } | null,
                posicoes, ocupacao: { codigo: [{ empresa, sku, qtd, master?, por_caixa?, medida?, lpn? }] }, casasDeOutros,
                livre(codigo) → peças | null, eu: { empresa, sku }, quantas, evitar? })
      (`evitar`: as posições já sugeridas pra OUTRA parte do mesmo produto — a caixa fechada e a peça solta na mesma posição se
      misturam; o Codex, #1380)
        → { sugestoes: [{ codigo, zona, rua, nivel, porque, cabe_mais, cobre, sem_medida?, no_chao? }], avisos,
            onde_esta?: [{ codigo, qtd, motivo }] }   (23/12: as posições em que o produto JÁ ESTÁ e que uma trava tirou desta parte, com o porquê)
      (a parte da CASA vai pra casa — é ela; não tem escolha — e a casa dele nunca aparece aqui: a caixa fechada nela a faria
      posição de caixa master, e a peça solta que não coube nela não cabe de novo)
   soEmbaixo(parte, classe, temCasa) → a parte vai só embaixo (a solta; e tudo do A/B sem casa) — a regra da zona acima (17/12, 6g2b2).
   encher(sugestoes, pecas, porCaixa?) → o plano de uma parte: as posições, na ordem, até cobrir as peças (17/12, 6g3 — ver abaixo).
   O que não se sabe fica sem número (null) e é dito; nunca um chute. A sugestão é de leitura: não reserva a posição (quem grava é o
   bipe, como hoje).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const E = require('./galpao-esforco');
const FormaItem = require('./galpao-forma-item');   /* (23/12, 6g4d: as caixas fechadas e as soltas do produto na posição) */
const MedidaCaixa = require('./checkout/painel/caixa-medida-galpao');   /* (é a MESMA caixa? a regra do dono: até 2 cm por lado) */

const COM_CASA = ['A', 'B'];                  /* (o C não tem casa — lib/galpao-casa) */
const ZONAS_BAIXO = ['ouro', 'mao'];          /* 🟢/🟡: onde a separação pega sem subir */
const ZONAS_ALTO = ['empilhadeira', 'escada']; /* 🔴/🟠: a reserva */
const PESO_NAO_SOBE_KG = 25;                  /* (D3: a caixa de 25 kg ou mais não vai acima do nível 01) */
const PESO_DESCE_KG = 15;                     /* (D19, o padrão: a nota "o peso desce" — o dono decide) */
const QUANTAS = 3;                            /* a sugerida e 2 alternativas */
const QUANTAS_PLANO = 40;                     /* (6g3) as posições que o plano da nota pode encher numa parte */
/* 22/12 — a POSIÇÃO ESPECIAL DE VOLUME (o C-00): o produto que combina com ela (ver `serveEspecial`, em lugares). O ponto de partida
   mostrado ao dono (22/12: "caixas grandes e volumosas … Coisa fácil, grande e leve, com caixa boa … produto repetido, no máximo uns 3
   diferentes"): a caixa de 60 litros pra cima (uns 40 × 40 × 40 cm), até 15 kg, pelo menos 4 caixas chegando, e até 3 produtos lá */
const ESPECIAL_LITROS_MIN = 60;
const ESPECIAL_KG_MAX = 15;
const ESPECIAL_CAIXAS_MIN = 4;
const ESPECIAL_PRODUTOS = 3;
const ROTULO_ZONA = { ouro: '🟢', mao: '🟡', escada: '🟠', empilhadeira: '🔴' };

const inteiroNaoNeg = (x) => (Number.isInteger(x) && x >= 0 ? x : null);
const numero = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
/* a classe que vale: o produto sem classe (null, "—": menos de 14 dias de venda) é B (o norte, 6d — o Codex, #1376) */
const classeDe = (c) => (c === 'A' || c === 'B' || c === 'C' ? c : 'B');

function dividir(o) {
  const x = o || {}, avisos = [];
  const chegam = inteiroNaoNeg(x.chegam) || 0;
  const pc = Number.isInteger(x.por_caixa) && x.por_caixa >= 1 ? x.por_caixa : null;
  let caixas = pc ? Math.floor(chegam / pc) : 0;
  const soltas = chegam - caixas * (pc || 0);
  const c = x.casa && typeof x.casa === 'object' && typeof x.casa.codigo === 'string' && x.casa.codigo ? x.casa : null;
  const classe = classeDe(x.classe);
  if (!c || COM_CASA.indexOf(classe) < 0) {
    /* 21/12 — o dono: "o qyue é isso de produto é B? verde / amarelo... tá mto confuso isso, não daá pra entender nada": o aviso diz
       em palavras — o produto que vende (A muito, B médio; o sem classe vale como B) ainda não tem a casa dele (o lugar fixo de onde a
       separação tira), então tudo vai pra uma posição embaixo, que a separação alcança sem escada nem empilhadeira */
    if (COM_CASA.indexOf(classe) >= 0) avisos.push((classe === 'A' && classe === x.classe ? 'produto que vende muito' : 'produto que vende') + ' e ainda sem um lugar fixo de separação: guarde tudo embaixo (🟢 entre o joelho e o ombro, ou 🟡 no alcance da mão), onde a separação pega sem escada');
    return { casa: null, reserva: { caixas, pecas: caixas * (pc || 0) }, solta: { pecas: soltas }, avisos };
  }
  const outros = Array.isArray(c.outros) ? c.outros.filter(Boolean) : [];
  if (outros.length && (c.tipo !== 'estante' || outros.length >= 2)) {
    avisos.push('na casa ' + c.codigo + ' tem outro produto contado (' + outros.slice(0, 3).join(', ') + '): nada vai pra lá — confira a casa');
    return { casa: { codigo: c.codigo, pecas: 0, soltas: 0, caixas_abertas: 0 }, reserva: { caixas, pecas: caixas * (pc || 0) }, solta: { pecas: soltas }, avisos };
  }
  if (outros.length) avisos.push('a casa ' + c.codigo + ' divide a bandeja com ' + outros[0] + ': o lugar que sobra não se sabe');
  if (c.master === true) {
    avisos.push('na casa ' + c.codigo + ' o produto está em 📦 caixa master fechada: nada vai pra lá até as caixas dela serem abertas (peça solta ali apagaria a marca das caixas)');
    return { casa: { codigo: c.codigo, pecas: 0, soltas: 0, caixas_abertas: 0 }, reserva: { caixas, pecas: caixas * (pc || 0) }, solta: { pecas: soltas }, avisos };
  }
  let tem = inteiroNaoNeg(c.tem) || 0;
  /* (24/12, 6h3) `cabe_peso`: quantas peças ainda entram na casa pelo limite de peso (null: sem limite, ou não se sabe) — a trava do 📥
     Guardar recusaria o que passa; então o plano nem manda */
  const temAntes = tem, peso = inteiroNaoNeg(c.cabe_peso);
  const cap = inteiroNaoNeg(c.capacidade), incerta = outros.length > 0;   /* (dividida com outro: o que sobra não se sabe — a conta é teto) */
  const alvo = inteiroNaoNeg(c.alvo), minimo = inteiroNaoNeg(c.minimo);
  const meta = alvo !== null ? alvo : minimo !== null ? minimo + (pc || 1) : null;
  /* as soltas: na casa até a capacidade; o resto, em posição de solta */
  const naCasa = Math.min(cap === null ? soltas : Math.max(0, Math.min(soltas, cap - tem)), peso === null ? Infinity : peso);
  let faltouPeso = peso !== null && naCasa < (cap === null ? soltas : Math.min(soltas, cap - tem));
  if (cap === null && soltas > 0) avisos.push('sem a medida da casa ' + c.codigo + ': confira se as ' + soltas + ' peças soltas cabem');
  tem += naCasa;
  /* as caixas: abertas INTEIRAS na casa até a meta, só a que cabe inteira na capacidade; a outra, fechada pra reserva */
  let abertas = 0;
  if (caixas > 0 && pc) {
    if (meta === null) avisos.push('sem o alvo nem o mínimo da casa: as caixas vão fechadas pra reserva');
    else {
      while (caixas > 0 && tem < meta) {
        if (cap !== null && !incerta ? tem + pc > cap : tem + pc > Math.min(meta, cap === null ? Infinity : cap)) break;
        if (peso !== null && tem + pc - temAntes > peso) { faltouPeso = true; break; }
        tem += pc; caixas--; abertas++;
      }
      if (cap === null && abertas === 0 && tem < meta) avisos.push('sem a medida da casa ' + c.codigo + ': a caixa só abre lá se não passa do alvo (' + meta + ')');
    }
  }
  if (faltouPeso) avisos.push('pelo limite de peso, na casa ' + c.codigo + (peso ? ' só cabem mais ' + peso + (peso === 1 ? ' peça' : ' peças') : ' não cabe mais nenhuma peça'));
  return { casa: { codigo: c.codigo, pecas: naCasa + abertas * (pc || 0), soltas: naCasa, caixas_abertas: abertas },
    reserva: { caixas, pecas: caixas * (pc || 0) }, solta: { pecas: soltas - naCasa }, avisos };
}

/* (17/12, 6g2b2) a parte que vai SÓ embaixo (🟢/🟡): a solta, e tudo do A/B (o sem classe vale B) que ainda não tem casa — a mesma regra
   da zona do `lugares`; o 📥 Guardar confirma o alto pra ela (a rota diz, a tela não adivinha) */
function soEmbaixo(parte, classe, temCasa) { return parte === 'solta' || (COM_CASA.indexOf(classeDe(classe)) >= 0 && !temCasa); }

function lugares(o) {
  const x = o || {}, avisos = [];
  const parte = x.parte === 'reserva' ? 'reserva' : 'solta';
  const pecas = inteiroNaoNeg(x.pecas) || 0;
  const pc = Number.isInteger(x.por_caixa) && x.por_caixa >= 1 ? x.por_caixa : null;
  const kg = numero(x.kg_caixa);
  const posicoes = x.posicoes && typeof x.posicoes === 'object' ? x.posicoes : {};
  const ocup = x.ocupacao && typeof x.ocupacao === 'object' ? x.ocupacao : {};
  const outrasCasas = new Set(Array.isArray(x.casasDeOutros) ? x.casasDeOutros : x.casasDeOutros instanceof Set ? Array.from(x.casasDeOutros) : []);
  const eu = x.eu || {}, meu = (it) => it && it.sku === eu.sku && (it.empresa || null) === (eu.empresa || null);
  const casa = x.casa && typeof x.casa === 'object' && x.casa.codigo ? x.casa : null;
  const livre = typeof x.livre === 'function' ? x.livre : () => null;
  /* 24/12 (6h3) `peso(codigo)` → { max, chave } (lib/galpao-peso-trava › pecasQueCabem) ou null: a posição que passaria do limite sai */
  const peso = typeof x.peso === 'function' ? x.peso : () => null;
  const evitar = new Set(Array.isArray(x.evitar) ? x.evitar : []);
  /* a zona: a solta e tudo do A/B sem casa embaixo; a reserva no alto (sem nenhuma lá: o chão, dito) */
  const soBaixo = soEmbaixo(parte, x.classe, x.tem_casa);
  /* o produto já na posição na MESMA forma: a caixa fechada com a caixa master do mesmo tamanho (o tamanho que não se sabe vale); a
     peça solta com a peça solta */
  const med = x.medida_caixa && typeof x.medida_caixa === 'object' ? x.medida_caixa : null;
  const mesmaForma = (it) => (parte === 'reserva' ? it.master === true && (!Number.isInteger(it.por_caixa) || !pc || it.por_caixa === pc)
    && (!it.medida || !med || MedidaCaixa.mesma(it.medida, med)) : it.master !== true);
  /* 23/12 (passo 6g4d — D22, o dono: "se tiver caixa fechada embaixo e espaço disponível, pede pra colocar junto sim, é melhor") — A PEÇA
     SOLTA JUNTO DAS CAIXAS FECHADAS do produto: a posição dele em 📦 caixa master SEM código, com as peças por caixa e a conta fechando
     (lib/galpao-forma-item — as soltas que já estão lá contam). A zona é a da parte solta (só 🟢/🟡 — no alto a trava da zona vem antes,
     e diz). A posição especial (o C-00) fica de fora: ali só caixa fechada. O estoque guarda assim: lib/galpao-estoque › guardar, `junto` */
  const juntoDasCaixas = (it) => parte === 'solta' && it.master === true && !it.lpn && Number.isInteger(it.por_caixa) && it.por_caixa >= 2
    && FormaItem.formaDoItem(it).caixas > 0;
  /* 22/12 — O PRODUTO QUE COMBINA COM A POSIÇÃO ESPECIAL DE VOLUME (os números são o ponto de partida que o dono viu — 22/12; mudam
     aqui): só CAIXA FECHADA; GRANDE (o volume da caixa master, pela medida dela); LEVE (o peso da caixa); REPETIDO (chegando pelo menos
     tantas caixas). O que não se sabe — a caixa sem medida, sem peso — NÃO combina (nunca "serve" no escuro) */
  const litros = med && med.l > 0 && med.a > 0 && med.p > 0 ? (med.l * med.a * med.p) / 1000 : null;
  const caixasChegando = pc ? Math.floor(pecas / pc) : 0;
  const serveEspecial = parte === 'reserva' && litros !== null && litros >= ESPECIAL_LITROS_MIN && kg !== null && kg > 0 && kg <= ESPECIAL_KG_MAX && caixasChegando >= ESPECIAL_CAIXAS_MIN;
  /* a trava de UMA posição: { item } (entra na lista) ou { motivo } (fica de fora — e por quê, em palavras de quem guarda: 23/12, `onde_esta`).
     { motivo: null }: fica de fora sem o que dizer (a área de defeito, a casa dele — que é a parte da casa) */
  const trava = (codigo, zonas) => {
    const q = posicoes[codigo];
    if (!q || q.defeito) return { motivo: null };
    /* 22/12 — A POSIÇÃO ESPECIAL (o C-00, a madeira no chão — o dono: "C-00 é especial … tem q ter tratamento diferente"; "caixas grandes
       e volumosas … produto repetido, no máximo uns 3 diferentes só nesse lugar … Coisa fácil, grande e leve, com caixa boa"). Ela
       entra na lista em dois casos, em qualquer zona pedida e mesmo com outro produto junto (ali convivem até uns 3):
         · o produto JÁ ESTÁ LÁ (mais do mesmo, enquanto couber);
         · o produto COMBINA com ela (`serveEspecial`, abaixo) e ela tem menos de ESPECIAL_PRODUTOS produtos diferentes — a SUGESTÃO que
           o dono pediu ("algum sistema de sugestão e o funcionário aceita ou não. Senão o funcionário vai sempre esperar o sistema
           dizer e vai deixar lá vazio").
       Fora isso, nunca: peça solta, caixa pequena ou pesada, um produto picado — a escolha continua da equipe, bipando */
    const especial = q.avulso === true;
    if (!especial && zonas.indexOf(q.zona) < 0) {
      return { motivo: !q.zona ? 'falta a altura dela na 📏 Medidas (não se sabe se é embaixo ou no alto)'
        : ZONAS_ALTO.indexOf(q.zona) >= 0 ? 'fica no alto (' + (ROTULO_ZONA[q.zona] || q.zona) + '): ' + (parte === 'solta' ? 'peça solta só vai onde a separação pega sem escada' : 'o produto que vende e ainda não tem lugar fixo vai todo embaixo')
          : ZONAS_BAIXO.indexOf(q.zona) >= 0 ? 'fica embaixo: a caixa fechada de reserva vai pro alto' : 'fica fora do alcance da empilhadeira' };
    }
    /* 24/12 (o Codex, #1679) — o mezanino é posição especial, mas a REGRA DA ZONA vale nele: lá se sobe. A peça solta e o que vende sem ter
       casa ficam embaixo, mesmo já tendo do produto lá */
    if (q.sala === true && soBaixo) return { motivo: 'fica no mezanino, e lá se sobe: ' + (parte === 'solta' ? 'a peça solta fica embaixo' : 'o que vende e não tem lugar fixo fica embaixo') };
    if (outrasCasas.has(codigo)) return { motivo: 'virou o lugar fixo de separação de outro produto' };
    if (casa && codigo === casa.codigo) return { motivo: null };   /* (a casa dele é a parte da casa — dividir; a reserva nunca vai pra ela, nem no chão) */
    if (evitar.has(codigo)) return { motivo: 'já está no plano de outra parte ou de outro produto desta nota' };   /* (a posição já sugerida pra outra parte dele — o Codex, #1380) */
    const ali = Array.isArray(ocup[codigo]) ? ocup[codigo] : [];
    const outros = ali.filter((it) => !meu(it)), dele = ali.filter(meu);
    let sugerida = false;   /* (a posição especial que entra pela SUGESTÃO — o produto ainda não está nela) */
    if (especial) {
      if (!dele.length) {
        const diferentes = new Set(outros.map((it) => String(it.empresa || '') + '|' + String(it.sku))).size;
        if (q.sala === true) return { motivo: null };   /* (24/12: o mezanino — só mais do que já está lá; levar produto novo pra cima é escolha da equipe) */
        if (!serveEspecial || diferentes >= ESPECIAL_PRODUTOS) return { motivo: null };
        sugerida = true;
      }
    }
    else if (q.tipo === 'estante' ? outros.length >= 2 : outros.length > 0) return { motivo: q.tipo === 'estante' ? 'a bandeja já tem outros 2 produtos junto' : 'tem outro produto contado junto (porta-palete: um produto por posição)' };
    if (dele.some((it) => it.lpn)) return { motivo: 'as caixas dele lá têm código próprio (📦): a entrada não mistura com elas' };   /* (a entrada recusa a posição das caixas com código — o Codex, #1376) */
    const junto = !especial && dele.length > 0 && dele.every(juntoDasCaixas);   /* (6g4d) */
    if (!junto && !dele.every(mesmaForma)) {
      return { motivo: parte === 'solta' ? 'lá ele está em 📦 caixa fechada: a peça solta junto apagaria a marca das caixas'
        : dele.some((it) => it.master !== true) ? 'lá ele está em peça solta: a caixa fechada junto se misturaria' : 'lá a caixa dele é de outro tamanho (peças por caixa ou medida)' };
    }
    if (kg !== null && kg >= PESO_NAO_SOBE_KG && parte === 'reserva' && q.nivel > 1) return { motivo: 'a caixa pesa ' + PESO_NAO_SOBE_KG + ' kg ou mais: não sobe do nível 01' };
    let lv;
    try { lv = livre(codigo); } catch (e) { lv = null; }
    lv = numero(lv);
    /* (o Codex, #1376) o que cabe em PEÇAS INTEIRAS e, na reserva, em CAIXAS INTEIRAS: 15 de lugar com caixas de 10 é 10 — a caixa
       fechada não se divide (peça solta no alto, ou a marca da caixa master perdida na posição) */
    if (lv !== null) lv = Math.max(0, parte === 'reserva' && pc ? Math.floor(lv / pc) * pc : Math.floor(lv));
    if (lv === 0) return { motivo: 'pela medida, não cabe mais ' + (parte === 'reserva' ? 'nenhuma caixa' : 'nenhuma peça') + ' lá' };   /* (não cabe nem uma caixa inteira — a reserva — ou uma peça — a solta) */
    let ps;
    try { ps = peso(codigo); } catch (e) { ps = null; }
    let kp = ps ? inteiroNaoNeg(ps.max) : null;
    if (kp !== null && parte === 'reserva' && pc) kp = Math.floor(kp / pc) * pc;
    if (kp === 0) return { motivo: 'pelo limite de peso, não cabe mais ' + (parte === 'reserva' ? 'nenhuma caixa' : 'nenhuma peça') + ' lá' };
    const porPeso = kp !== null && (lv === null ? kp < pecas : kp < lv);   /* (é o peso, e não o lugar, que diz quantas vão) */
    if (porPeso && lv !== null) lv = kp;
    return { item: Object.assign(porPeso ? { por_peso: kp } : {}, kp !== null ? { peso_chave: ps.chave, peso_max: kp } : {}, q, { codigo, lv, tem: dele.reduce((s, it) => s + (inteiroNaoNeg(it.qtd) || 0), 0) }, sugerida ? { volume: true } : {}, junto ? { junto: true } : {}) };
  };
  const travadas = (zonas) => {
    const l = [];
    for (const codigo of Object.keys(posicoes)) { const t = trava(codigo, zonas); if (t.item) l.push(t.item); }
    return l;
  };
  let zonas = soBaixo ? ZONAS_BAIXO : ZONAS_ALTO, cand = travadas(zonas), noChao = false, tentouChao = false;
  /* (22/12, Codex #1477) a posição especial entra em qualquer zona — sozinha na lista, ela não é "tem lugar no alto": sem NENHUMA posição
     comum no alto, as do chão entram como sempre (ela fica, uma vez só) */
  if (!cand.some((q) => q.avulso !== true) && parte === 'reserva' && !soBaixo) {
    tentouChao = true;   /* (o Codex, #1556: o chão foi TENTADO — mesmo que nenhuma posição dele tenha servido) */
    const chao = travadas(ZONAS_BAIXO).filter((q) => q.avulso !== true);
    noChao = chao.length > 0;
    cand = cand.concat(chao);
    if (noChao) avisos.push('nenhuma posição no alto com lugar: a reserva vai no chão');
  }
  /* a nota */
  const perto = (q) => (casa && q.rua === casa.rua ? Math.abs((numero(q.andar) || 0) - (numero(casa.andar) || 0)) : Infinity);
  const cobre = (q) => q.lv !== null && q.lv >= pecas;
  cand.sort((a, b) =>
    (b.tem > 0) - (a.tem > 0)                                                                   /* 1. o mesmo produto */
    || (a.junto === true) - (b.junto === true)                                                  /* 1a. (23/12, 6g4d) a solta com a solta antes da solta junto das caixas fechadas */
    || (b.volume === true) - (a.volume === true)                                                /* 1b. (22/12) a posição de volume, pro produto que combina com ela */
    || (parte === 'reserva' ? perto(a) - perto(b) || 0 : 0)                                     /* 2. perto da casa */
    || (a.lv === null) - (b.lv === null)                                                        /* 3. a medida conhecida */
    || (cobre(b) - cobre(a)) || (a.lv !== null && b.lv !== null ? (cobre(a) ? a.lv - b.lv : b.lv - a.lv) : 0)   /* 4. o menor que cabe */
    || (kg !== null && kg >= PESO_DESCE_KG ? (numero(a.nivel) || 0) - (numero(b.nivel) || 0) : 0)   /* 5. o peso desce */
    || E.comparar(a, b));                                                                       /* 6. o caminho */
  const n = Number.isInteger(x.quantas) && x.quantas > 0 ? x.quantas : QUANTAS;
  const sugestoes = cand.slice(0, n).map((q) => {
    const motivo = q.junto === true ? 'junto das 📦 caixas fechadas desse produto (' + q.tem + ' lá)'   /* (6g4d) */
      : q.tem > 0 ? 'completa a posição que já tem ' + q.tem + ' desse produto'
      : q.volume === true ? '📦 posição de volume: caixa grande e leve, produto repetido'
      : parte === 'reserva' && Number.isFinite(perto(q)) ? 'perto da casa (' + casa.codigo + ')'
        : parte === 'reserva' && !noChao && !soBaixo ? 'no alto (reserva)' : 'embaixo, onde a separação pega';   /* (17/12, 6g3: a caixa do A/B sem casa vai embaixo — dizia "🟢 no alto") */
    const quanto = q.lv === null ? 'sem medida: confira se cabe' + (q.por_peso ? ' (pelo limite de peso, no máximo ' + q.por_peso + ')' : '')
      : (cobre(q) ? 'cabe mais ' + q.lv : 'cabem ' + q.lv + ' de ' + pecas + ': o resto vai em outra') + (q.por_peso ? ' (limite de peso)' : '');
    return Object.assign({ codigo: q.codigo, zona: q.zona, rua: q.rua, nivel: q.nivel, porque: (ROTULO_ZONA[q.zona] ? ROTULO_ZONA[q.zona] + ' ' : '') + motivo + ' · ' + quanto,
      cabe_mais: q.lv, cobre: cobre(q) }, q.lv === null ? { sem_medida: true } : {}, noChao ? { no_chao: true } : {}, q.volume === true ? { volume: true } : {}, q.junto === true ? { junto: true } : {}, q.peso_chave ? { peso: { chave: q.peso_chave, max: q.peso_max } } : {});
  });
  /* 23/12 — POR QUE NÃO FOI PRA ONDE O PRODUTO JÁ ESTÁ (o dono, com o KJDD-E-187 que já estava em D-18-01-02 e foi sugerido em B-08-01-01:
     "o aonde guardar, sempre deve procurar guardar onde já tenha o produto no estoque. agrupando os SKUs juntos. Isso q tem q priorizar").
     O mesmo produto com espaço já é a 1ª nota — mas uma TRAVA vem antes de qualquer nota. Cada posição em que ele está contado (fora a
     área de defeito e a casa dele) e que uma trava tirou desta parte vem aqui, com a trava em palavras: a tela diz, e o dono decide
     qual afrouxar. As zonas são as que foram TENTADAS (com o chão, se a reserva tentou o chão — mesmo sem achar lugar lá: o Codex, #1556) */
  const zonasQueValeram = tentouChao ? ZONAS_ALTO.concat(ZONAS_BAIXO) : zonas;
  const onde_esta = [];
  for (const codigo of Object.keys(posicoes).sort()) {
    const ali = Array.isArray(ocup[codigo]) ? ocup[codigo] : [], dele = ali.filter(meu);
    if (!dele.length || (casa && codigo === casa.codigo)) continue;   /* (a casa dele é a parte da casa: não é desta parte, e não há o que explicar) */
    const t = trava(codigo, zonasQueValeram);
    if (t.motivo) onde_esta.push({ codigo, qtd: dele.reduce((s, it) => s + (inteiroNaoNeg(it.qtd) || 0), 0), motivo: t.motivo });
  }
  if (!sugestoes.length) avisos.push(parte === 'reserva' ? 'nenhuma posição livre onde caiba uma caixa' : 'nenhuma posição 🟢/🟡 livre pra peça solta');
  if (sugestoes.length && sugestoes.every((s) => s.sem_medida)) avisos.push('nenhuma das posições tem a medida: confira se cabe');
  return Object.assign({ sugestoes, avisos }, onde_esta.length ? { onde_esta } : {});
}

/* 17/12 (passo 6g3) — ENCHER: o plano de uma parte (a reserva ou as soltas) — as posições na ordem do `lugares` até cobrir as peças: em
   cada uma, o que cabe (na reserva, em caixas inteiras: o `cabe_mais` já vem assim), e o resto na próxima. A posição sem medida
   (`cabe_mais` null) não entra: não se sabe quanto cabe ali (nunca um chute) — o que sobra sem lugar certo é `falta` (dito na tela).
   encher(sugestoes, pecas, porCaixa?) → { posicoes: [{ codigo, zona, pecas, caixas? }], falta } */
function encher(sugestoes, pecas, porCaixa) {
  let resto = inteiroNaoNeg(pecas) || 0;
  const pc = Number.isInteger(porCaixa) && porCaixa >= 1 ? porCaixa : null, posicoes = [];
  const noPeso = new Map();   /* (24/12, 6h3) o limite de peso é da BANDEJA inteira: dois lugares dela no mesmo plano dividem o que ainda entra */
  for (const s of Array.isArray(sugestoes) ? sugestoes : []) {
    if (resto <= 0) break;
    const lv = s && typeof s.codigo === 'string' && s.codigo ? inteiroNaoNeg(s.cabe_mais) : null;
    if (!lv) continue;
    const jaVai = s.peso ? noPeso.get(s.peso.chave) || 0 : 0;
    const cabe = s.peso ? Math.min(lv, Math.max(0, s.peso.max - jaVai)) : lv;
    /* (a caixa fechada não se divide: na reserva, o que vai é sempre caixa inteira — o lugar e o resto já vêm em caixas inteiras) */
    const vai = pc ? Math.floor(Math.min(cabe, resto) / pc) * pc : Math.min(cabe, resto);
    if (!vai) continue;
    posicoes.push(Object.assign({ codigo: s.codigo, zona: s.zona || null, pecas: vai }, pc ? { caixas: vai / pc } : {}));
    if (s.peso) noPeso.set(s.peso.chave, jaVai + vai);
    resto -= vai;
  }
  return { posicoes, falta: resto };
}

module.exports = { COM_CASA, ZONAS_BAIXO, ZONAS_ALTO, PESO_NAO_SOBE_KG, PESO_DESCE_KG, QUANTAS, QUANTAS_PLANO, ESPECIAL_LITROS_MIN, ESPECIAL_KG_MAX, ESPECIAL_CAIXAS_MIN, ESPECIAL_PRODUTOS, dividir, lugares, soEmbaixo, encher };
