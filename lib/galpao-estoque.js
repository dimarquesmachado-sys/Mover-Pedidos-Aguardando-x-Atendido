'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-estoque.js — O QUE TEM EM CADA ENDEREÇO DO GALPÃO (30/11/2026, contagem que começa em 01/12)

   O dono: "uma área pro estoquista conferir por localização: digitando ou bipando a localização, ver tudo que tem lá de
   produtos, EAN, SKU, título, imagem e quantidade, e conseguir editar também… e se ele quiser mover de um lugar pra
   outro, um De → Para". E: "pode ter um mesmo item em vários lugares", "hoje ele contou a estante 1, amanhã acha o mesmo
   item na estante 3 — tem que somar".

   POR EMPRESA (o produto e o saldo são de cada Bling; o ENDEREÇO é do galpão, lib/galpao-enderecos). Cada endereço guarda
   os SKUs com a quantidade CONTADA ali (quem e quando). O total do produto é a SOMA dos endereços (resumo()). NÃO é
   WMS: a separação continua pegando de qualquer lugar, então o número de cada endereço vale como foto da contagem, não
   como saldo vivo (o dono foi avisado disso).

   Tudo síncrono (ler → mudar → gravar inteiro, com troca atômica): no Node não há duas gravações intercaladas.

   A REFERÊNCIA DA CONTAGEM (revisão de 30/11): cada contagem de um endereço — e cada "não está aqui" — guarda o saldo do
   Bling no depósito e a fila de pedidos DAQUELA HORA (quem lê o Bling é a rota, depois de gravar: referencia()). A
   diferença que o admin aprova é contado × esse saldo, não o de quando ele aprova: o que vendeu e saiu do galpão entre
   a contagem e a aprovação baixou o Bling E a prateleira — comparar com o Bling de agora lançava essa venda como sobra.
   Mover leva a referência junto (não é contagem nova); a aprovação acerta a referência no número aprovado.

   O HISTÓRICO E O DESFAZER (01/12). O dono: "é legal também criar um histórico, por quem lançou, quando, hora, qual item,
   quantidade, o que tinha antes, onde, e quanto ficou daquela alteração" e "cria um botão de Desfazer, caso eles quiserem
   desfazer último lançamento".
   · Cada lançamento (contagem — o "não está aqui" é a contagem 0 —, mover e o próprio desfazer) vira UMA linha no
     histórico da empresa (lib/galpao-historico: um arquivo ao lado deste, só de acrescentar). Vai DEPOIS de a contagem
     ser gravada: se a linha não gravar, o lançamento vale e a resposta diz (`sem_historico`). O registro curto que
     ficava aqui dentro (`mov`, os últimos 5000) parou de crescer: o que já tem lá aparece no histórico como "antigo".
   · DESFAZER: cada pessoa pode desfazer o ÚLTIMO lançamento dela. O que o lançamento mexeu fica guardado junto da
     contagem (`desfaz`, por pessoa): a posição (ou as duas, no mover) como estava ANTES — com quem contou, quando e a
     referência da contagem de então — e, na contagem, o "contado zero" e os "não está aqui" do produto. Desfazer DEVOLVE
     exatamente isso (não é uma contagem nova: a referência que volta é a de antes, e a diferença que o admin vê volta a
     ser a de antes). Só vale enquanto NADA mais mexeu naquele produto: outro lançamento dele (de qualquer pessoa, em
     qualquer posição) ou a aprovação do admin apagam o que estava guardado — aí a correção é um lançamento novo.
   · 02/12 — A LISTA DO DESFAZER. O dono, depois de deletar um produto: "e se deletar mais de 1 item, tinha q pensar como
     mostrar, se abre uma listinha e a pessoa escolhe qual desfazer". O que fica guardado por pessoa virou uma LISTA (os
     últimos MAX_DESFAZ, o mais novo no fim) — um por produto: a regra de cima continua, então cada produto tem no máximo um
     lançamento pra desfazer no galpão inteiro (o mais novo dele), e desfazer qualquer um da lista é seguro. O arquivo de
     antes guardava um só (o objeto): é lido como a lista com ele.
   · 05/12 — DE QUEM É A LISTA: da PESSOA, que é a empresa + o nome (o dono: "é legal ter identificadores únicos no sistema
     pra cada usuario, no futuro impossibilitar esse problema"). O login é único dentro de cada empresa, mas a contagem
     da GOOD também recebe lançamento de quem entrou pela Girassol (lib/checkout/galpao-vizinha) — e o João de uma e o
     João da outra são duas pessoas. A rota manda `conta` = { empresa, nome } pra quem veio da vizinha: a chave dele neste
     arquivo é "girassol:joão" — o nome com os mesmos 60 caracteres de sempre, o prefixo À PARTE (Codex #1136: cortar o
     todo em 60 fazia dois nomes compridos que só mudam no fim virarem a mesma pessoa). `quem` continua o nome que aparece
     (contado por, Histórico). Sem `conta` (quem é da própria empresa), a chave é o nome, como sempre foi — e o que já
     estava guardado continua de quem era.
   · 05/12 — 📦 CAIXA MASTER FECHADA (o dono: "coloca opção caixa master fechada" — os estoquistas marcam no inventário;
     docs/NORTE-WMS.md, passo 3): `master: true` no lançamento de uma contagem (com peça) fica no item — tudo o que está
     contado ali daquele produto está em caixa master fechada. Contar de novo sem a marca tira; tirar peça pela separação
     tira (a caixa foi aberta). O ➡️ Mover leva a marca pro destino que não tinha o produto (no que tinha, só fica se os
     dois eram master — juntar com peça solta não é caixa fechada); na origem, o que ficou continua como estava.
   · 05/12 — 📦 QUANTAS PEÇAS EM CADA CAIXA MASTER (passo 3b; o dono: "melhor o estoquista confirmar na contagem. Cadastra uma
     vez … pq o fornecedor manda num modelo de caixa, mas vai q de um lote pra outro muda"): a contagem com a marca leva
     `por_caixa` (2 a MAX_POR_CAIXA) — fica no ITEM (as caixas daquela posição, de um lote) e vira a última conhecida do
     produto (`caixas`, o que a tela já traz preenchido na próxima vez; caixaDe). Com ela, o total tem que fechar em caixas
     inteiras (senão, recusado: tem peça solta ou a caixa é outra). Sem ela, a marca vale como sempre valeu (a contagem de
     antes deste passo). No ➡️ Mover: só caixas inteiras levam a marca (e com a mesma quantidade por caixa no destino); a
     origem que ficou com caixa aberta perde. O ↩️ Desfazer da contagem devolve a última conhecida como estava.
   · 05/12 — 📦 A RESPOSTA OBRIGATÓRIA (o dono: "poderia fazer obrigatório incluir estoque posição, dizer se é caixa master ou
     não"): `master` é true (sim) ou FALSE (não — respondido); sem a chave, a contagem de antes da pergunta (pendente). O "não"
     fica: a separação e o ➡️ Mover o mantêm; a caixa aberta (o que sobrou não fecha em caixas inteiras) vira "não"; juntar com
     uma pendente fica pendente; a master sem as peças por caixa aberta pela separação volta a pendente (não dá pra saber).
   · 05/12 — 📦 A RESPOSTA SEM RECONTAR (o dono: "informar se de repente a posição toda tem caixa master ou não, pra não ter que
     refazer de novo item por item"): pendentesCaixa lista o contado sem a resposta; responderCaixa responde um produto de uma
     posição (Sim com as peças por caixa — o total fecha em caixas inteiras — ou Não) e responderPosicao dá "Não" aos pendentes
     de uma posição que a lista mostrou. Só a resposta muda: a quantidade, a foto do Bling e quem contou ficam (não é uma
     contagem). A resposta é da VERSÃO que a lista mostrou (`contado_em` + `qtd`): contado de novo, mexido ou já respondido
     depois, "mudou" (Codex #1146). O Sim muda a última conhecida do produto — e o ↩️ Desfazer guardado dele passa a devolver
     essa, não a de antes.
   · 10/12 — 📦 A CAIXA COM CÓDIGO (WMS v144, a 2ª parte do LPN — lib/galpao-lpn gera os códigos CXM-000123). O dono, com um SKU
     em 4 caixas master de tamanhos diferentes: "não vai saber qual pegou … se tivesse um cód nelas, blz"; "ele vai lançando as
     medidas, o código da caixa master e a qtdade no sistema"; e "esse LPN tem q funcionar só pra qdo tiver caixas master
     diferente" — o código é a EXCEÇÃO (as caixas iguais seguem o Sim de sempre). O que cada caixa tem fica em `lpn` (o
     conteúdo: produto, peças, medida — continua sabido quando ela sai de uma posição) e onde ela está, no item da posição
     (`lpn`: os códigos dela ali). A posição de um produto com caixa com código fica SÓ com as caixas com código dele: a
     quantidade do item é a soma das peças delas, master Sim, sem "peças por caixa" (cada uma tem as suas). As iguais sem
     código e as peças soltas desse produto ficam em outra posição — misturar, não (contar, mover ou guardar a entrada ali
     recusa, com o porquê). Guardar a caixa numa posição é a CONTAGEM dela (a foto do Bling, o desfazer); trocar de posição é
     o ➡️ Mover da caixa.
   · 10/12 — 📦 A SEPARAÇÃO PELA CAIXA COM CÓDIGO (WMS v146, a 3ª parte do LPN; o dono: "o melhor então é começar pela caixa sem
     etiqueta … e deixa as c etiqueta em estoque pra sair depois" — a ordem é da lista: lib/galpao-separacao › alocar). Na posição
     das caixas com código a separação sai PELA CAIXA (a peça bipada não diz de qual saiu — recusada): inteira, ou aberta — o que
     sobra vai pra posição das soltas na hora (nunca caixa com código semiaberta). A etiqueta que saiu não vale mais (`saiu` no
     conteúdo dela; guardar de novo é recusado: cola uma nova) — separarDaCaixa.
   · 17/12 — ⬇️ A CAIXA ABERTA NA CASA (a reposição, passo 8b1c do docs/NORTE-ESTOQUE-INTELIGENTE.md): uma caixa master da reserva
     desce e é ABERTA na casa do produto — as peças dela entram soltas ali; a com código acaba (a etiqueta não vale mais) — abrirCaixa.
   · 10/12 — 🗑️ O ADMIN APAGA A CAIXA (WMS v148; o dono: "deixa o admin apagar caixas e o que quiser"). A caixa com código desta
     empresa sai de tudo: numa posição, a contagem dela pelas caixas que ficam (como o 🗑️ "não está mais lá" — com o ↩️ Desfazer,
     que traz ela de volta); e o conteúdo fica marcado `apagada` (a etiqueta não vale mais: guardar de novo é recusado, como a que
     saiu na separação). O número não volta a ser usado (a etiqueta está colada numa caixa) — apagarCaixa. A etiqueta que nunca
     foi usada, quem apaga é o cadastro dos códigos (lib/galpao-lpn › apagar), e aí o número volta.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const arquivoExiste = require('./arquivo-existe');   /* (29/12: o disco que falha não é "não existe") */
const path = require('path');
const VOLUMES = require('./produto-volumes');
const { criar: criarHistorico } = require('./galpao-historico');
const MedidaCaixa = require('./checkout/painel/caixa-medida-galpao');   /* (Codex, revisão de 11/12, item 6: é a MESMA caixa? — a regra do dono, até 2 cm por lado) */
const FormaItem = require('./galpao-forma-item');   /* (23/12, 6g4: as caixas fechadas e as soltas do mesmo produto na mesma posição) */

/* 30/12 — O SKU TROCADO NO BLING. O dono trocou o código das 13 lixas de 225 mm um dia depois de contadas: a contagem é por SKU, e o produto apareceria sem lugar nenhum com o
   código novo (e contado de novo, em dobro). O id do Bling é o mesmo: trocarSku passa tudo o que é do produto pro código novo, e `trocados` lembra o velho — quem chega com ele
   (o pedido e a lista de antes da troca, a referência que estava a caminho) acha o produto. O velho dado depois a OUTRO produto deixa de levar ao primeiro. */
const MAX_QTD = 999999;
/* 30/11 — produto que o ADMIN está lançando no Bling agora (rotas-galpao-aprovar): enquanto a aprovação dele está no ar,
   a contagem desse produto não muda (Codex #1021 — senão o Bling receberia a diferença de um número que já não vale).
   Por processo, chave = arquivo da empresa + SKU. */
const _travas = new Set();
const MAX_REF_ZERO = 30;   /* os "não está aqui" de um produto guardados até a próxima aprovação */
const MAX_DESFAZ = 10;     /* 02/12: os lançamentos de cada pessoa que ainda dá pra desfazer (a lista do ↩️ Desfazer) */
const GUARDAR_RECONTAGEM_DIAS = 30;   /* 06/12: quanto tempo a recontagem de cada posição fica lembrada (`recontado` — recontagensDe) */

/* 02/12 — o filtro de uma CONTA (resumo, fixarReferencias, deslocarReferencias): sem filtro, todo endereço vale; com ele,
   só o que ele diz que é dela (e um filtro que estoura não deixa nada passar — nunca "tudo") */
function valeDo(filtro) {
  if (typeof filtro !== 'function') return () => true;
  return (e) => { try { return filtro(e) === true; } catch (x) { return false; } };
}
/* 03/12 (Codex #1094) — o "não está aqui" e o "contado zero" guardam a CONTA em que nasceram (`defeito`: true/false, que a
   rota diz ao gravar): mudar depois a área de defeito do prédio não leva o zero de uma conta pra outra (um "não está aqui"
   da área de defeito viraria uma baixa no GERAL que ninguém contou). O filtro que diz a conta dele (`filtro.conta` =
   'geral' | 'defeito') usa a guardada; o registro de antes (sem a marca), ou filtro sem conta, segue o endereço */
function valeZeroDo(filtro) {
  const vale = valeDo(filtro), conta = typeof filtro === 'function' ? filtro.conta : undefined;
  if (conta !== 'geral' && conta !== 'defeito') return (z, endereco) => vale(endereco);
  return (z, endereco) => (z && typeof z.defeito === 'boolean' ? z.defeito === (conta === 'defeito') : vale(endereco));
}
const contaDo = (filtro) => (typeof filtro === 'function' && (filtro.conta === 'geral' || filtro.conta === 'defeito') ? { defeito: filtro.conta === 'defeito' } : {});
const contaDoZero = (o) => (o && typeof o.defeito === 'boolean' ? { defeito: o.defeito } : {});
function chaveSku(sku) { return String(sku == null ? '' : sku).trim().toUpperCase(); }
/* 02/12 — o SKU que entra na contagem vira CHAVE no arquivo da empresa e vai pro Bling (a trava de kit, a localização):
   lixo comprido (um bipe que juntou vários códigos, um texto colado no campo) é recusado, nunca cortado — cortar faria
   um produto que não existe. O teto é o mesmo da rota do plano de compras (rota-plano-foto): 120 caracteres.
   → o erro pra mostrar, ou null se o SKU serve */
const MAX_SKU = 120;
function erroDoSku(sku) {
  const s = String(sku == null ? '' : sku).trim();
  if (!s) return 'falta o SKU do produto';
  if (s.length > MAX_SKU) return 'SKU inválido: mais de ' + MAX_SKU + ' caracteres (confira o que foi bipado)';
  return null;
}
/* só número inteiro de verdade: Number('') e Number(null) são 0, e 0 TIRA o produto do endereço — campo vazio não pode apagar */
function qtdValida(q) {
  if (typeof q === 'number') return Number.isInteger(q) && q >= 0 && q <= MAX_QTD ? q : null;
  if (typeof q === 'string' && /^\s*\d{1,7}\s*$/.test(q)) { const n = Number(q); return n <= MAX_QTD ? n : null; }
  return null;
}
/* 05/12 (passo 3b) — quantas peças vêm em cada caixa master: número inteiro de 2 a MAX_POR_CAIXA (caixa de 1 não é caixa) */
const MAX_POR_CAIXA = 9999;
/* (passo 3b) quantos produtos o "nada aqui é caixa master" de UMA posição responde de uma vez */
const MAX_LISTA_POSICAO = 500;
function porCaixaValida(v) {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d{1,4}\s*$/.test(v) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 2 && n <= MAX_POR_CAIXA ? n : null;
}
/* 09/12 (passo 5, v138) — 📏 A MEDIDA DA CAIXA MASTER (o dono: "1x por produto … qdo responde sim. Nao deixar pra depois"; "pode
   ter caixa master em tamanhos diferentes … mostrar as medidas"): { l, a, p } — largura × altura × profundidade, em cm, cada uma
   de 0,1 a MAX_MEDIDA_CM, com uma casa depois da vírgula no máximo (a vírgula ou o ponto) → { l, a, p } | null */
const MAX_MEDIDA_CM = 500;
/* 11/12 (v151) — quantas caixas a mais entram junto com a caixa nova num cadastro só (ver guardarCaixa › juntas) */
const MAX_JUNTAS = 99;
function medidaValida(m) {
  if (!m || typeof m !== 'object') return null;
  const um = (v) => {
    const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim().replace(',', '.') : '';
    if (!/^\d{1,3}(\.\d)?$/.test(s)) return null;
    const n = Number(s);
    return n > 0 && n <= MAX_MEDIDA_CM ? n : null;
  };
  const l = um(m.l), a = um(m.a), p = um(m.p);
  return l != null && a != null && p != null ? { l, a, p } : null;
}
function texto(v, max) { return v == null ? null : String(v).slice(0, max) || null; }
/* a pessoa, pra guardar o último lançamento DELA (o nome da sessão, sem diferença de maiúsculas) */
function chaveQuem(q) { return String(q == null ? '' : q).trim().toLowerCase().slice(0, 60); }
/* 05/12 — a CHAVE DA PESSOA neste arquivo: o nome (chaveQuem), ou, pra quem veio da vizinha, { empresa, nome } → "empresa:nome"
   — o nome com os 60 de sempre e o prefixo à parte (Codex #1136) */
function chavePessoa(p) {
  if (!p || typeof p !== 'object') return chaveQuem(p);
  const e = String(p.empresa == null ? '' : p.empresa).trim().toLowerCase().slice(0, 40), n = chaveQuem(p.nome);
  return e && n ? e + ':' + n : n;
}
/* a `conta` que a rota mandou ({ empresa, nome }, de quem veio da vizinha); sem ela (ou torta), o nome */
function contaDe(o, quem) { const c = o && o.conta; return c && typeof c === 'object' && chaveQuem(c.nome) ? c : quem; }
const copia = (x) => (x == null ? null : JSON.parse(JSON.stringify(x)));
/* a 📦 do item, como vai pra fora (onde está o produto) e pro destino de um mover: a marca e, se tem, quantas por caixa */
const marcaMaster = (it) => (it && it.master === true ? Object.assign({ master: true }, it.por_caixa ? { por_caixa: it.por_caixa } : {}, it.medida ? { medida: copia(it.medida) } : {}) : {});
/* (23/12, passo 6g4a — D22) a marca como vai PRA FORA (onde está o produto, as listas): com quantas das peças dele ali estão SOLTAS junto das
   caixas (lib/galpao-forma-item). Pro destino de um mover de caixas inteiras vai a marcaMaster: as soltas da origem não acompanham a caixa */
const marcaPraFora = (it) => Object.assign(marcaMaster(it), FormaItem.soltasDe(it) ? { soltas: it.soltas } : {});
/* 10/12 (v144) — 📦 a caixa com código: CXM- e 6 números (lib/galpao-lpn); o item de uma posição que tem caixas com código */
const RE_CXM = /^CXM-\d{6}$/;
const cxmDe = (c) => { const s = String(c == null ? '' : c).trim().toUpperCase(); return RE_CXM.test(s) ? s : null; };
const comCodigo = (it) => !!(it && Array.isArray(it.lpn) && it.lpn.length);
const mesmaMedida = (a, b) => !!(a && b && a.l === b.l && a.a === b.a && a.p === b.p);
/* por que a etiqueta da caixa não vale mais (01/01/2027: o nº de caixas acertado também tira as que sobram — acertarCaixas) */
const porqueApagada = (reg) => (reg.apagada.acerto ? 'saiu no acerto do nº de caixas' : 'foi apagada pelo admin');
/* as peças e a 📏 de UMA caixa com código, pelo registro dela (o resumo com as caixas e o doEndereco com as caixas — 15/12) */
const caixaDoRegistro = (d, c) => ({ pecas: d.lpn[c] && Number.isInteger(d.lpn[c].pecas) ? d.lpn[c].pecas : null, medida: d.lpn[c] && d.lpn[c].medida ? copia(d.lpn[c].medida) : null });
/* o que a tela e o histórico mostram de um lançamento: as quantidades de antes e de depois em cada posição (o que foi
   guardado pra desfazer tem o item inteiro de antes; a linha do histórico já tem só o número) */
function resumoDoLancamento(s) {
  const r = { id: s.id, tipo: s.tipo, quando: s.quando, quem: s.quem || null, sku: s.sku, nome: s.nome || null,
    celulas: s.celulas.map((c) => ({ endereco: c.endereco, antes: c.antes && typeof c.antes === 'object' ? c.antes.qtd : (Number(c.antes) || 0), depois: c.depois })) };
  if (s.tipo === 'mover' || s.tipo === 'separacao' || s.tipo === 'entrada' || s.tipo === 'etiquetar' || s.tipo === 'acertar') r.qtd = s.qtd;   /* (v153: no etiquetar, quantas caixas) */
  if (s.tipo === 'acertar') r.eram = s.eram;   /* (01/01/2027) o nº de caixas acertado: eram `eram`, são `qtd` — as peças não mudaram */
  if (s.lista) r.lista = s.lista;   /* 05/12: a separação diz de que lista de separação foi */
  if (s.nota) r.nota = s.nota;   /* 07/12: a entrada diz de que nota de entrada foi */
  if (s.motivo) r.motivo = s.motivo;   /* 03/12: 'chapa' — o mover que juntou o nível que virou chapa (juntar()) */
  if (s.forma === 'caixas' || s.forma === 'soltas') r.forma = s.forma;   /* 24/12 (6g4e): o mover da posição com caixas fechadas e soltas diz o que foi */
  if (s.de_sku) r.de_sku = s.de_sku;   /* 30/12: o código que o produto tinha (tipo 'sku'); o produto de que as peças vieram (tipo 'virou') */
  if (s.para_sku) r.para_sku = s.para_sku;   /* 30/12 (tipo 'virou'): o produto que as peças passaram a ser */
  if (s.cxm) r.cxm = s.cxm;   /* 10/12 (v144): a 📦 caixa com código que foi guardada, mudou de lugar ou saiu */
  return r;
}
/* o registro curto de antes do histórico (o `mov` deste arquivo) no formato das linhas do histórico: a contagem tinha o
   antes e o depois; o mover só tinha quantas foram (as quantidades das duas posições não eram guardadas) */
function linhaAntiga(m, i) {
  if (!m || !m.quando || !m.sku) return null;
  const base = { id: 'antigo-' + i, quando: m.quando, quem: m.quem || null, sku: m.sku, chave: m.sku, nome: null, antigo: true };
  if (m.tipo === 'contagem') return Object.assign(base, { tipo: 'contagem', celulas: [{ endereco: m.endereco, antes: m.de, depois: m.para }] });
  if (m.tipo === 'mover') return Object.assign(base, { tipo: 'mover', qtd: m.qtd, celulas: [{ endereco: m.de, antes: null, depois: null }, { endereco: m.para, antes: null, depois: null }] });
  return null;
}
/* 05/12 — a última CONTAGEM de verdade de um item (o mover e a separação guardam a de antes em `contagem_em`) */
const ultimaContagem = (it) => (it && (it.contagem_em || it.contado_em)) || null;
/* 05/12 — a marca interna da SEPARAÇÃO no definir (separar() chama o definir com ela; corpo de rota nenhum carrega um Symbol) */
const SEP = Symbol('separacao');
/* 07/12 — e a da ENTRADA (guardar(): o que veio numa nota de entrada e foi posto na posição — passo 4 do WMS) */
const ENT = Symbol('entrada');
/* 10/12 (v144) — e a da 📦 CAIXA COM CÓDIGO (guardarCaixa/tirarCaixa chamam o definir com ela: { lpn, registro, cxm } — os códigos
   que ficam na posição, o conteúdo novo de uma caixa e qual caixa foi) */
const LPN = Symbol('caixa');
/* a referência nasce PENDENTE na hora da contagem (o id liga a foto do Bling, que chega depois, a esta contagem) */
function novaRef(quando) { return { id: Date.parse(quando).toString(36) + Math.random().toString(36).slice(2, 8), em: quando, pendente: true }; }
function filaLimpa(f) {
  if (!f || typeof f !== 'object') return null;
  const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  const at = f.atendido_incompleto ? String(f.atendido_incompleto).slice(0, 160) : null;   /* (25/12, A009: o que não deu pra ler do ATENDIDO) */
  return Object.assign({ atendido: n(f.atendido), aguardando: n(f.aguardando), incompleto: !!(f.incompleto || f.aguardando_incompleto || at) }, at ? { atendido_incompleto: at } : {});
}
function maiorFila(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  const at = a.atendido_incompleto || b.atendido_incompleto;
  return Object.assign({ atendido: Math.max(a.atendido || 0, b.atendido || 0), aguardando: Math.max(a.aguardando || 0, b.aguardando || 0), incompleto: !!(a.incompleto || b.incompleto) }, at ? { atendido_incompleto: at } : {});
}
const refFechada = (r) => !!(r && !r.pendente && !r.misto && r.bling != null && Number.isFinite(Number(r.bling)));
/* juntar no destino do Mover: a mesma contagem (ou duas com o MESMO saldo de referência) continua valendo; contagens de
   referências diferentes no mesmo endereço não dizem mais de quando é o número → "misto" (o admin só aprova um a um) */
function juntarRef(dest, orig, quando) {
  if (!dest && !orig) return undefined;
  if (dest && orig && dest.id && dest.id === orig.id) return dest;
  /* (12/12) a foto de OUTRO depósito do Bling não é a mesma referência, mesmo com o mesmo saldo */
  /* (19/12, auditoria A008) nem a de OUTRO cadastro do Bling (`produto_id`, o id de onde o saldo foi lido): as duas dizendo ids
     diferentes não se juntam. A de antes desta versão não diz o id — vale como sempre, e a junção guarda o id que uma delas tiver */
  const mesmoCadastro = !dest || !orig || !dest.produto_id || !orig.produto_id || String(dest.produto_id) === String(orig.produto_id);
  if (refFechada(dest) && refFechada(orig) && Number(dest.bling) === Number(orig.bling) && String(dest.deposito || '') === String(orig.deposito || '') && mesmoCadastro) {
    const pid = dest.produto_id || orig.produto_id;
    return Object.assign({}, dest, { em: dest.em > orig.em ? dest.em : orig.em, fila: maiorFila(dest.fila, orig.fila) }, pid ? { produto_id: String(pid) } : {});
  }
  return { id: novaRef(quando).id, em: quando, misto: true, bling: null };
}

/* 30/12 — a marca 🏷️ de duas porções do mesmo produto que se juntam: a de REETIQUETAR (`de`: de que produto é a etiqueta que está na peça — passarPara) não se perde pra outra */
function juntarSemEan(a, b) {
  if (!a || !b) return a || b ? { sem_ean: copia(a || b) } : {};
  const de = (a.de || []).concat((b.de || []).filter((x) => !(a.de || []).some((y) => chaveSku(y.sku) === chaveSku(x.sku))));
  return { sem_ean: Object.assign({}, copia(a), de.length ? { de: copia(de) } : {}) };
}
function criar(opcoes) {
  const arquivo = opcoes && opcoes.arquivo;
  if (!arquivo) throw new Error('galpao-estoque: falta o arquivo');
  const agoraPadrao = () => Date.now();
  /* o histórico desta empresa: ao lado da contagem dela (galpao-estoque.json → galpao-estoque-historico.jsonl) */
  const hist = criarHistorico({ arquivo: opcoes.historico || String(arquivo).replace(/\.json$/i, '') + '-historico.jsonl' });

  function ler() {
    try {
      if (!arquivoExiste(arquivo)) return { itens: {}, mov: [], zerados: {}, refZero: {}, desfaz: {}, caixas: {}, recontado: {}, lpn: {}, trocados: {} };
      const d = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
      /* 21/12 (auditoria do Codex A007 — "cadastro e contagem confirmam gravações que desaparecem na releitura"): cada coleção é um
         MAPA (por endereço, por produto…). Antes, `itens` como lista ([]) passava no teste de tipo — a contagem era gravada como
         propriedade da lista, que o JSON não guarda: "contado 4" e, relido, zero. Agora a coleção fora do formato (lista, nulo, outro
         tipo) é ILEGÍVEL (null — ninguém grava por cima, os bytes ficam); `itens` e `mov` são obrigatórios; as que vieram depois só
         nascem vazias quando NÃO EXISTEM no arquivo (o arquivo de antes delas) */
      const mapa = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
      if (!mapa(d) || !mapa(d.itens) || !Array.isArray(d.mov)) return null;
      if (!Object.keys(d.itens).every((end) => mapa(d.itens[end]))) return null;   /* (cada posição: o mapa por produto) */
      for (const c of ['zerados', 'refZero', 'desfaz', 'caixas', 'recontado', 'lpn', 'trocados']) {   /* (o "contado zero", a referência, o desfazer, as peças por caixa, a recontagem, a 📦 com código) */
        if (d[c] === undefined) d[c] = {};
        else if (!mapa(d[c])) return null;
      }
      return d;
    } catch (e) { return null; }   /* ilegível NÃO é vazio: quem grava recusa, pra não apagar a contagem */
  }
  function gravar(d) {
    try {
      fs.mkdirSync(path.dirname(arquivo), { recursive: true });
      const tmp = arquivo + '.tmp-' + process.pid;
      fs.writeFileSync(tmp, JSON.stringify(d));
      fs.renameSync(tmp, arquivo);
      return true;
    } catch (e) { return false; }
  }
  /* (30/12) os códigos trocados: { VELHO: { sku, id, em } } — relido só quando o arquivo muda. A contagem que não lê: nenhum (quem for ler a contagem diz o erro) */
  let _troc = { marca: null, m: {} };
  function trocados() {
    let marca = 'nada';
    try { const st = fs.statSync(arquivo); marca = st.ino + ':' + st.mtimeMs + ':' + st.size; } catch (e) { /* não existe */ }
    if (marca !== _troc.marca) { const d = marca === 'nada' ? null : ler(); _troc = { marca, m: (d && d.trocados) || {} }; }
    return _troc.m;
  }
  /* o código de hoje do produto (`id`: o de quem pede — o código velho que hoje é de outro produto é o dele mesmo) */
  function skuDeHoje(sku, id) {
    const m = trocados(), t = Object.prototype.hasOwnProperty.call(m, chaveSku(sku)) ? m[chaveSku(sku)] : null;
    return t && !(id != null && String(id).trim() !== '' && String(id).trim() !== t.id) ? t.sku : sku;
  }
  /* os códigos que o produto já teve → [CHAVE] */
  function skusDeAntes(sku) { const k = chaveSku(sku), m = trocados(); return Object.keys(m).filter((v) => chaveSku(m[v].sku) === k); }
  const ERRO_LER = { ok: false, erro: 'não consegui ler a contagem do galpão — nada foi gravado' };
  const ERRO_GRAVAR = { ok: false, erro: 'não consegui gravar a contagem do galpão' };

  const localDe = (end, it, d) => Object.assign({ endereco: end, qtd: it.qtd, contado_em: it.contado_em, contado_por: it.contado_por }, marcaPraFora(it), comCodigo(it) ? { lpn: it.lpn.slice(),
    caixas: it.lpn.map((c) => ({ codigo: c, pecas: d.lpn[c] && Number.isInteger(d.lpn[c].pecas) ? d.lpn[c].pecas : null })) } : {});   /* (v144: as 📦 caixas com código dali; v146: e as peças de cada uma — a separação escolhe a caixa; `d` obrigatório: Codex #1222) */
  const porEndereco = (a, b) => (a.endereco < b.endereco ? -1 : a.endereco > b.endereco ? 1 : 0);
  function locaisDe(d, k) {
    const l = [];
    for (const end of Object.keys(d.itens)) { const it = d.itens[end][k]; if (it && it.qtd > 0) l.push(localDe(end, it, d)); }
    return l.sort(porEndereco);
  }
  /* nome/EAN/foto/id do produto: o que veio agora; senão o que este endereço já tinha; senão o de outro endereço do
     mesmo produto (ele é o mesmo produto em qualquer lugar) */
  const CAMPOS_PRODUTO = [['nome', 200], ['ean', 20], ['img', 500], ['id', 20]];
  function dadosDoProduto(d, k, novo, velho) {
    const r = {};
    for (const [c, max] of CAMPOS_PRODUTO) {
      r[c] = texto(novo && novo[c], max) || (velho && velho[c]) || null;
      if (!r[c]) for (const end of Object.keys(d.itens)) { const it = d.itens[end][k]; if (it && it[c]) { r[c] = it[c]; break; } }
    }
    return r;
  }
  /* o SKU como já está escrito em qualquer endereço do produto: o 1º lançamento vem da busca (o código do Bling, que
     diferencia caixa) e não é trocado por um digitado em outra caixa depois */
  function codigoJa(d, k) {
    for (const end of Object.keys(d.itens)) { const it = d.itens[end][k]; if (it && it.sku) return it.sku; }
    return null;
  }
  /* ── o que fica guardado pra DESFAZER (por pessoa, o último lançamento dela) ── */
  /* outro lançamento no MESMO produto (de qualquer pessoa, em qualquer posição) ou a aprovação do admin: o que estava
     guardado pra desfazer daquele produto não vale mais — devolveria um estado que já não é o de antes */
  /* 02/12: o que a pessoa pode desfazer é uma LISTA (o mais novo no fim); o arquivo de antes guardava um só (o objeto) */
  function pilha(d, u) {
    const s = d.desfaz[u];
    return (Array.isArray(s) ? s : s && typeof s === 'object' ? [s] : []).filter((x) => x && typeof x === 'object' && Array.isArray(x.celulas));
  }
  function esquecerDesfazer(d, k) {
    for (const u of Object.keys(d.desfaz)) {
      const l = pilha(d, u).filter((s) => s.chave !== k);
      if (l.length) d.desfaz[u] = l; else delete d.desfaz[u];
    }
  }
  function guardarDesfazer(d, quem, s) {
    esquecerDesfazer(d, s.chave);
    const u = chavePessoa(quem);
    if (u) d.desfaz[u] = pilha(d, u).concat([s]).slice(-MAX_DESFAZ);   /* lançamento sem nome (não deveria existir: a rota exige sessão) não tem de quem desfazer */
  }
  /* a linha do histórico, depois de a contagem estar gravada → o resumo que a resposta leva (com o aviso, se a linha falhou) */
  function registrarLinha(linha) {
    const gravou = hist.registrar(linha);
    return Object.assign(resumoDoLancamento(linha), gravou ? {} : { sem_historico: true });
  }

  const travaDe = (k) => arquivo + '|' + k;
  const TRAVADO = { ok: false, travado: true, erro: 'o admin está lançando este produto no Bling agora — espere uns segundos e lance de novo' };
  /* a aprovação trava o produto enquanto lê, confere e lança; → true se travou (false = já está travado) */
  function travar(sku) { const c = travaDe(chaveSku(sku)); if (_travas.has(c)) return false; _travas.add(c); return true; }
  function soltar(sku) { _travas.delete(travaDe(chaveSku(sku))); }

  /* 03/12 — ACIMA DO BLING, CONFIRMADO (o dono: "testei inserir 200 e deixou mesmo assim … é legal aparecer uma mensagem pra
     confirmar … E nisso esses aí depois láaaa na tela de Aprovar, ter um destaque diferenciado"): a tela pergunta antes de
     lançar quando o total do produto no WMS passa do Bling GERAL, e o "sim" vem junto (`acima: { bling, total }` — o que o
     estoquista VIU). Fica no item até ele ser contado de novo (a contagem nova diz de novo, ou não); a aprovação destaca.
     Só número inteiro, com o total acima do Bling e contando o que vai nesta posição; fora disso, nada (nunca um chute) */
  function acimaDe(a, q) {
    if (!a || typeof a !== 'object') return null;   /* (o "0" apaga o item: não tem onde ficar) */
    const b = a.bling, t = a.total;
    if (!Number.isInteger(b) || !Number.isInteger(t) || b < -MAX_QTD || t <= b || t < q || t > MAX_QTD * 100) return null;
    return { bling: b, total: t };
  }

  /* o estoquista contou `qtd` do produto no endereço (0 = não está lá) → { ok, item|null, de, locais } */
  function definir(o) {
    const endereco = String(o && o.endereco || ''), k = chaveSku(o && o.sku), q = qtdValida(o && o.qtd);
    if (!endereco) return { ok: false, erro: 'falta o endereço' };
    const eSku = erroDoSku(o && o.sku); if (eSku) return { ok: false, erro: eSku };
    if (q == null) return { ok: false, erro: 'quantidade inválida (número inteiro de 0 a ' + MAX_QTD + ')' };
    /* 05/12 (passo 3b) — a 📦 com quantas peças em cada caixa: o total fecha em caixas inteiras */
    const comPc = o.master === true && q > 0 && o.por_caixa != null && o.por_caixa !== '', pc = comPc ? porCaixaValida(o.por_caixa) : null;
    const resp = q > 0 && (o.master === true || o.master === false) ? o.master : undefined;   /* (sim, não, ou sem resposta) */
    if (comPc && pc == null) return { ok: false, erro: 'peças por caixa inválida (número inteiro de 2 a ' + MAX_POR_CAIXA + ')' };
    /* 09/12 (passo 5, v138) — 📏 a medida da caixa master, com o Sim: fica no item (a caixa DESTA posição) e vira a última conhecida
       do produto (`caixas`). Quem pede é a rota (a pessoa que respondeu Sim); a separação e a entrada levam a do item */
    /* 23/12 (passo 6g4b — D22) — AS SOLTAS JUNTO DAS CAIXAS FECHADAS: com o Sim e as peças por caixa, `soltas` = quantas das peças ali estão
       fora de caixa (lib/galpao-forma-item). As caixas são (qtd − soltas) ÷ por_caixa, inteiras e pelo menos UMA (tudo solto não é
       posição de caixa master: conta-se sem a marca). Fora disso (sem o Sim, sem as peças por caixa, nas 📦 com código), `soltas` não vale */
    const temSoltas = o.soltas != null && o.soltas !== '' && o.soltas !== 0 && o.soltas !== '0';
    const soltas = temSoltas ? qtdValida(o.soltas) : 0;
    if (temSoltas && (soltas == null || !pc || o[LPN])) return { ok: false, erro: soltas == null ? 'quantidade de soltas inválida (número inteiro de 0 a ' + MAX_QTD + ')' : 'as peças soltas junto das caixas só valem na 📦 caixa master fechada com as peças por caixa informadas' };
    if (soltas >= q && soltas > 0) return { ok: false, erro: soltas > q ? 'são ' + soltas + ' soltas em ' + q + ' peças — confira' : 'as ' + q + ' peças estão todas soltas: não é 📦 caixa master fechada — conte sem a marca' };
    const med = resp === true ? medidaValida(o.medida) : null;
    if (resp === true && o.medida != null && !med) return { ok: false, erro: 'medida da caixa master inválida (largura × altura × profundidade, em cm, de 0,1 a ' + MAX_MEDIDA_CM + ')' };
    /* 07/12 (Codex #1167) — a CONTAGEM com `envio` (a do 📍 Contar e separar da lista de separação): a resposta perdida, mandada
       de novo, devolve o que a 1ª fez (`repetido`) e NÃO conta outra vez — senão a repetição punha de volta na posição as peças que
       alguém separou dali depois da 1ª. Como o ➡️ Mover (a memória curta: ver guardarEnvio). A separação tem o envio dela (SEP) */
    const envioC = !o[SEP] && o.envio != null && o.envio !== '' ? o.envio : null;
    if (envioC != null && (typeof envioC !== 'string' || !ENVIO_RE.test(envioC))) return { ok: false, erro: 'envio inválido' };
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const marcaC = envioC ? marcaDaContagem(endereco, k, q) : null;
    if (marcaC) { const rep = jaFeito(d, envioC, marcaC); if (rep) return rep.ok ? rep : { ok: false, erro: 'contagem inválida: este envio já foi usado em outra contagem — feche o quadro e conte de novo' }; }
    /* 10/12 (v144) — a posição deste produto que tem 📦 caixas com código se conta PELAS CAIXAS (guardarCaixa, tirarCaixa): a contagem
       de sempre, com peças, misturaria o número das caixas com outro. O "0" (não tem mais nada dele aqui) vale: as caixas saem
       dela (o conteúdo de cada uma continua sabido). A separação tira (ver separar) */
    const cx = o[LPN] || null, jaTem = d.itens[endereco] && d.itens[endereco][k];
    if (comCodigo(jaTem) && !cx && !o[SEP] && q > 0) return { ok: false, com_codigo: true, na_posicao: jaTem.qtd, erro: endereco + ' tem ' + jaTem.lpn.length + ' caixa(s) com código deste produto (' + jaTem.lpn.join(', ') + ') — conte pelas caixas, no 🔖 Caixas com código (ou 0, se não tem mais nada dele aqui)' };
    /* (Codex #1231) as caixas inteiras depois das com código: lá o total junta caixas de tamanhos diferentes (10 + 12 = 22) e a recusa
       que leva ao 🔖 (com as peças que já têm código) tem que chegar */
    if (pc && soltas && (q - soltas) % pc) return { ok: false, erro: q + ' peças menos as ' + soltas + ' soltas não fecham caixas de ' + pc + ' (' + Math.floor((q - soltas) / pc) + ' caixa(s) e ' + ((q - soltas) % pc) + ' a mais) — confira as caixas e as soltas' };
    if (pc && !soltas && q % pc) return { ok: false, erro: q + ' peças não fecham caixas de ' + pc + ' (' + Math.floor(q / pc) + ' caixa(s) e ' + (q % pc) + ' a mais) — quantidade inválida pra 📦 caixa master fechada: confira, ou conte sem a marca' };
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString();
    const lugar = d.itens[endereco] || (d.itens[endereco] = {});
    const antes = lugar[k] ? lugar[k].qtd : 0;
    /* 30/12 — O PRODUTO SEM CADASTRO NO BLING (o dono: "Nunca pode ter produto no WMS q não esteja vinculado no Bling. Nunca!"): peça a MAIS dele não entra, venha de onde vier
       (a contagem, a nota, a caixa com código). Tirar, mover e contar menos seguem: é o que conserta. Quem marca é lib/checkout/cadastro-excluido */
    if (q > antes) { const sc = require('./galpao-sem-cadastro').doSku(path.dirname(arquivo), k); if (sc) return { ok: false, sem_cadastro: true, erro: require('./galpao-sem-cadastro').recado(sc.virou ? Object.assign({}, sc, { virou: { sku: skuDeHoje(sc.virou.sku) } }) : sc) }; }
    if (d.trocados[k]) { const el = passarListas(); if (el) return el; delete d.trocados[k]; }   /* (30/12: o código velho que chega até aqui é de outro produto agora — skuDeHoje) */
    /* como estava ANTES, pra desfazer: a posição, o "contado zero", os "não está aqui" e a caixa conhecida deste produto */
    const itemAntes = copia(lugar[k]), zeradoAntes = copia(d.zerados[k]), refZeroAntes = copia(d.refZero[k]), caixaAntes = copia(d.caixas[k]);
    const codigo = codigoJa(d, k) || (d.zerados[k] && d.zerados[k].sku) || String(o.sku).trim();
    const dados = dadosDoProduto(d, k, o.produto, lugar[k] || d.zerados[k]);
    const ref = novaRef(quando), acima = acimaDe(o.acima, q);
    /* 11/12 (WMS v155) — 🏷️ SEM ETIQUETA EAN (o dono: "os estoquistas tão passando produto sem etiqueta pra não atrasar a contagem…
       Se não tiver, fica pra depois nas tarefas pendentes"): a contagem do 📍 Mapeamento diz (`sem_ean` true: marca — e fica a data de
       quando ficou; false: as peças têm etiqueta, a marca sai). Quem não pergunta (a separação, a entrada, as caixas com código) não
       mexe: a marca de antes fica. O "0" (nada dele aqui) apaga o item — e a marca com ele */
    const semEan = o.sem_ean === false && !(itemAntes && itemAntes.sem_ean && itemAntes.sem_ean.de) ? null :   /* (30/12: contar não troca a etiqueta de outro produto — essa só sai no ✅ Reetiquetei) */
      itemAntes && itemAntes.sem_ean ? copia(itemAntes.sem_ean) : o.sem_ean === true ? { em: quando, por: texto(o.quem, 60) } : null;
    /* 19/12 (passo 8b4b do norte do estoque, o Codex no #1420) — 🔢 a contagem que MUDOU o número deixa a marca no item
       (`divergiu_em`): a contagem cíclica (lib/galpao-ciclica) conta a posição de novo uma semana depois. Só a ✏️ contagem marca —
       a separação, a entrada e a caixa com código mudam o número sem dizer que ele estava errado: levam a marca de antes. A 1ª
       contagem do produto na posição (nada dele ali) não é recontagem; a contagem que confere o número tira a marca; o ↩️ Desfazer
       volta o item inteiro, com a marca de antes. (Era o histórico — o arquivo grande, lido só pelo fim: a recontagem velha sumia) */
    const divergiu = !o[SEP] && !o[ENT] && !cx ? (antes > 0 && q > 0 && antes !== q ? quando : null) : (itemAntes && typeof itemAntes.divergiu_em === 'string' ? itemAntes.divergiu_em : null);
    if (q === 0) delete lugar[k];
    else lugar[k] = Object.assign({ sku: codigo, qtd: q }, dados, { contado_em: quando, contado_por: texto(o.quem, 60), ref },
      acima ? { acima: Object.assign(acima, { quem: texto(o.quem, 60), quando }) } : {}, resp === true ? Object.assign({ master: true }, pc ? { por_caixa: pc } : {}, med ? { medida: med } : {}) : resp === false ? { master: false } : {},
      (o[SEP] || o[ENT]) && itemAntes ? { contagem_em: ultimaContagem(itemAntes) } : {}, cx ? { master: true, lpn: cx.lpn.slice().sort() } : {}, semEan ? { sem_ean: semEan } : {}, divergiu ? { divergiu_em: divergiu } : {});   /* (a separação e a entrada não são recontagem: ver contagensDe; v144: as 📦 caixas com código) */
    if (q > 0 && resp === false && o[SEP] && o[SEP].aberta) lugar[k].caixa_aberta_de = o[SEP].aberta;   /* (01/01/2027, GW06: a caixa que a separação abriu aqui — ver separar e fecharCaixa) */
    if (q > 0 && soltas) lugar[k].soltas = soltas;   /* (23/12, 6g4b: as soltas junto das caixas — só chegam aqui com o Sim e as peças por caixa) */
    if (!Object.keys(lugar).length) delete d.itens[endereco];
    /* (v144) o conteúdo novo de uma 📦 caixa com código, na MESMA gravação; o de antes fica pro ↩️ Desfazer */
    const lpnAntes = {};
    if (cx && cx.registro) for (const c of Object.keys(cx.registro)) { lpnAntes[c] = copia(d.lpn[c]); d.lpn[c] = copia(cx.registro[c]); }
    if ((pc || med) && !o[SEP] && !o[ENT]) d.caixas[k] = Object.assign({}, d.caixas[k], pc ? { n: pc } : {}, med ? { medida: med } : {}, { em: quando, quem: texto(o.quem, 60) });
    /* 06/12 (Codex #1155) — a RECONTAGEM da posição fica lembrada à parte do item (`recontado`): o ➡️ Mover que esvazia a posição,
       ou que traz pra ela uma contagem mais velha, não apaga que ela foi contada de novo. A aprovação usa (recontagensDe →
       separadoDaFila): o bipe da separação que a recontagem cobriu não é desconto. Por GUARDAR_RECONTAGEM_DIAS;
       `recontado_desde`: desde quando a lembrança está inteira (a separação também é uma contagem aqui: marca o começo) */
    if (!d.recontado_desde) d.recontado_desde = quando;
    if (!o[SEP] && !o[ENT]) {
      const lim = new Date(Date.parse(quando) - GUARDAR_RECONTAGEM_DIAS * 86400000).toISOString();
      for (const kk of Object.keys(d.recontado)) {
        for (const e of Object.keys(d.recontado[kk])) if (!(d.recontado[kk][e] >= lim)) delete d.recontado[kk][e];
        if (!Object.keys(d.recontado[kk]).length) delete d.recontado[kk];
      }
      if (d.recontado_desde < lim) d.recontado_desde = lim;
      (d.recontado[k] || (d.recontado[k] = {}))[endereco] = quando;
    }   /* (a última conhecida do produto: a tela traz preenchida — a separação só mantém a da posição) */
    /* contar o endereço de novo SUBSTITUI o "não está aqui" anterior DELE (Codex #1024): a foto velha daquele endereço não
       vale mais — sem isso, zerar com o Bling em 5 e depois contar 3 ali com o Bling em 3 deixava as duas, "divergentes" */
    if (d.refZero[k]) {
      d.refZero[k] = d.refZero[k].filter((z) => z.endereco !== endereco);
      if (!d.refZero[k].length) delete d.refZero[k];
    }
    /* o "não está aqui" também é contagem: o saldo do Bling desta hora entra na conta (vendeu de um endereço que foi
       zerado agora e o outro foi contado antes = o Bling mudou no meio, e a diferença não é de confiança) */
    if (q === 0) {
      const z = d.refZero[k] || (d.refZero[k] = []);
      z.push(Object.assign({ endereco }, ref, contaDoZero(o)));
      if (z.length > MAX_REF_ZERO) z.splice(0, z.length - MAX_REF_ZERO);
    }
    /* CONTADO ZERO (Codex #1021): o produto que fica sem nenhum lugar por um "0" do estoquista não some da contagem — vira
       "contado 0", diferente de "nunca contado", pra o admin poder aprovar a baixa até zero. Contou de novo em algum
       lugar, deixa de ser zero. */
    if (q > 0) delete d.zerados[k];
    else if (!locaisDe(d, k).length) d.zerados[k] = Object.assign({ sku: codigo }, dados, { contado_em: quando, contado_por: texto(o.quem, 60), em: endereco }, contaDoZero(o));
    /* 07/12 (WMS v121) — O EAN DE AGORA EM TODAS AS POSIÇÕES. O dono, do EAN trocado no Bling: "Só tem q checar atualizar pra nao
       conflitar depois na venda no checkout". O produto é o mesmo em qualquer posição: o EAN DO BLING que veio com o lançamento
       do 📍 Mapeamento (`produto.ean_bling` — o que a expedição aceita, conferido no Bling na hora: lib/checkout/rotas-catalogo)
       passa a ser o de TODAS as posições dele e do "contado zero". Só ele: o `ean` de sempre, o da nota de entrada (o do
       fornecedor) e o do pedido (o da contagem da separação, que pode ser de antes da troca) não mudam as outras posições (a
       separação nem manda o produto — separar). Só código de barras de verdade */
    const eanNovo = o.produto && !o[ENT] && /^\d{8,14}$/.test(String(o.produto.ean_bling == null ? '' : o.produto.ean_bling).trim()) ? String(o.produto.ean_bling).trim() : null;
    if (eanNovo) {
      for (const end of Object.keys(d.itens)) { const it = d.itens[end][k]; if (it) it.ean = eanNovo; }
      if (d.zerados[k]) d.zerados[k].ean = eanNovo;
    }
    /* o lançamento leva o id da contagem (o da referência dela): é ele que o histórico e o desfazer usam */
    const quem = texto(o.quem, 60), nome = dados.nome || null;
    /* 05/12 — a SEPARAÇÃO (separar(), abaixo) é esta contagem com o tipo dela, quantas saíram e de que lista */
    const sep = o[SEP] || null, ent = o[ENT] || null, tipo = sep ? 'separacao' : ent ? 'entrada' : 'contagem';
    const daSep = sep ? Object.assign({ qtd: sep.qtd }, sep.lista ? { lista: sep.lista } : {}) : ent ? Object.assign({ qtd: ent.qtd }, ent.nota ? { nota: ent.nota } : {}, ent.motivo ? { motivo: ent.motivo } : {}) : {};
    /* (v144, Codex #1220) a 📦 caixa que trocou de produto: o ↩️ Desfazer guardado do produto de ANTES não vale mais — desfazer
       um lançamento dele poria a caixa de volta numa posição dele, com o conteúdo de agora (do outro produto) */
    if (cx && cx.esquecer) esquecerDesfazer(d, cx.esquecer);
    if (sep || ent) esquecerDesfazer(d, k);   /* (Codex #1137 — a separação não entra no ↩️ Desfazer: ver separar; nem a entrada, ver guardar; e encerra o guardado do produto, como todo lançamento nele) */
    else guardarDesfazer(d, contaDe(o, quem), Object.assign({ id: ref.id, tipo, quando, quem, chave: k, sku: codigo, nome,
      celulas: [{ endereco, antes: itemAntes, depois: q }], zerado: zeradoAntes, refZero: refZeroAntes, caixa: caixaAntes }, daSep, eanNovo ? { ean: eanNovo } : {},
      cx && cx.cxm ? { cxm: cx.cxm } : {}, Object.keys(lpnAntes).length ? { lpn: lpnAntes } : {}));   /* (v121, Codex #1184: o EAN do Bling que ele espalhou fica no desfazer; v144: e o conteúdo de antes da 📦 caixa com código) */
    const linha = Object.assign({ id: ref.id, tipo, quando, quem, sku: codigo, chave: k, nome, celulas: [{ endereco, antes, depois: q }] }, daSep, cx && cx.cxm ? { cxm: cx.cxm } : {});
    const feito = { item: q ? Object.assign({ endereco }, d.itens[endereco][k]) : null, de: antes, referencia: { id: ref.id, sku: codigo, produto_id: dados.id || null } };
    if (sep) feito.separado = sep.qtd;
    if (sep && sep.forma && sep.por_caixa) feito.por_caixa_antes = sep.por_caixa;
    if (sep && sep.forma) feito.forma = sep.forma;   /* (23/12, 6g4c — vai na resposta e no envio guardado: a repetição diz o mesmo) */
    if (ent) feito.guardado = ent.qtd;
    /* (o envio da separação na MESMA gravação — como o do ➡️ Mover: a resposta perdida, mandada de novo, não tira duas vezes.
       A de uma LISTA fica em `separando`, sem prazo nem teto, até a lista confirmar — ver confirmarSeparacao) */
    if (marcaC) guardarEnvio(d, envioC, quando, marcaC, k, Object.assign({}, feito, { lancamento: resumoDoLancamento(linha) }));   /* (07/12: a contagem com envio, na mesma gravação) */
    if (sep && sep.envio) (sep.lista ? guardarSeparando : guardarEnvio)(d, sep.envio, quando, sep.marca, k, Object.assign({}, feito, { lancamento: Object.assign(resumoDoLancamento(linha), { sem_historico: true }) }));
    /* (07/12: a da entrada fica até a nota confirmar que gravou — como o bipe de uma lista; ver guardar) */
    if (ent) guardarSeparando(d, ent.envio, quando, ent.marca, k, Object.assign({}, feito, { lancamento: Object.assign(resumoDoLancamento(linha), { sem_historico: true }) }),
      ent.origem ? { entrada: Object.assign({}, ent.origem, { endereco, qtd: ent.qtd, quem: texto(o.quem, 60) }) } : null);
    if (!gravar(d)) return ERRO_GRAVAR;
    const lancamento = registrarLinha(linha);
    const envioFeito = (sep && sep.envio) || (ent && ent.envio) || null;
    const guardado = envioFeito ? envioGuardado(d, envioFeito) : null;
    if (guardado && !lancamento.sem_historico) { delete guardado.r.lancamento.sem_historico; gravar(d); }
    return Object.assign({ ok: true }, feito, { locais: locaisDe(d, k), lancamento });
  }

  /* 05/12 — SEPARAR (passos 1+2 do WMS — docs/NORTE-WMS.md): `qtd` peças do produto saem da posição pela separação de um
     pedido. É uma CONTAGEM da posição — o que tinha menos o que saiu, com a foto do Bling da hora (a rota tira, como em toda
     contagem): a aprovação compara o contado com o Bling DA HORA DA CONTAGEM, e uma saída que não renovasse essa foto faria
     ela lançar de novo, no Bling, a baixa que a NF já deu. Tipo `separacao` no 🕘 Histórico. NÃO entra no ↩️ Desfazer (Codex
     #1137): desfazer só aqui devolveria a peça e a lista de separação continuaria contando ela como pega — a correção de um
     bipe errado é contar a posição de novo (e, depois, o desfazer pela própria lista). Nunca
     tira mais do que está contado ali (`falta: true`, com quanto `tem`). `envio`: o mesmo do ➡️ Mover (a repetição devolve o
     de antes, `repetido`); `lista`: de que lista de separação. → o mesmo que definir, + `separado` */
  /* (v146: a da 📦 caixa com código leva a caixa e pra onde foi o que sobrou dela) */
  const marcaDaSeparacao = (endereco, k, q, lista, cxm, para) => 'sep:' + endereco + '|' + k + '|' + q + '|' + (lista || '') + (cxm ? '|' + cxm + '|' + (para || '') : '');
  function separar(o) {
    const endereco = String((o && o.endereco) || ''), k = chaveSku(o && o.sku), q = qtdValida(o && o.qtd);
    if (!endereco) return { ok: false, erro: 'falta a posição' };
    const eSku = erroDoSku(o && o.sku); if (eSku) return { ok: false, erro: eSku };
    if (q == null || q < 1) return { ok: false, erro: 'quantidade inválida (número inteiro, pelo menos 1)' };
    const envio = o && o.envio != null && o.envio !== '' ? o.envio : null;
    if (envio != null && (typeof envio !== 'string' || !ENVIO_RE.test(envio))) return { ok: false, erro: 'envio inválido' };
    const lista = texto(o && o.lista, 40);
    /* (v146) da 📦 caixa com código `caixa`; `para`: a posição das soltas, pro que sobra dela (separarDaCaixa) */
    const cxIn = o && o.caixa != null && o.caixa !== '' ? o.caixa : null, cxm = cxIn == null ? null : cxmDe(cxIn);
    if (cxIn != null && !cxm) return { ok: false, erro: 'código de caixa inválido (é CXM- e 6 números)' };
    const paraCx = cxm && o.para != null && o.para !== '' ? String(o.para) : null;
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const marca = marcaDaSeparacao(endereco, k, q, lista, cxm, paraCx);
    const repete = envio ? jaFeito(d, envio, marca) : null;
    if (repete) return repete;
    const it = d.itens[endereco] && d.itens[endereco][k], tem = it ? it.qtd : 0;
    if (q > tem) return { ok: false, falta: true, tem, erro: tem ? 'em ' + endereco + ' estão contados ' + tem + ' — não dá pra separar ' + q : 'esse produto não está contado em ' + endereco };
    /* (v146) a posição das 📦 caixas com código: sai pela caixa (a peça bipada não diz de qual caixa saiu) */
    if (comCodigo(it) && !cxm) return { ok: false, com_codigo: true, erro: 'em ' + endereco + ' as peças de ' + it.sku + ' estão nas 📦 caixas com código (' + it.lpn.join(', ') + ') — bipe a etiqueta da caixa (CXM)' };
    if (cxm) return separarDaCaixa(d, o, { endereco, k, q, lista, envio, marca, cxm, para: paraCx, it });
    /* a 📦 depois de tirar (passo 3b): o "não" continua; o "sim" com as peças por caixa continua se o que sobrou fecha em caixas
       inteiras (saiu caixa inteira) — senão a caixa foi aberta, "não"; a master sem as peças por caixa volta a pendente */
    const sobra = tem - q, pcIt = it.master === true ? porCaixaValida(it.por_caixa) : null;
    const resp = it.master === false ? false : it.master === true && pcIt ? sobra % pcIt === 0 : undefined;
    /* (23/12, 6g4c — D22) a posição com SOLTAS junto das caixas: a solta sai primeiro, e a caixa aberta ali soma o que sobrou às soltas (a marca
       fica) — lib/galpao-forma-item › depoisDeTirar. Sem soltas, a regra de sempre, acima */
    const c = Object.assign({}, o, { qtd: sobra, acima: undefined, produto: undefined, master: resp, por_caixa: resp === true ? pcIt : undefined, medida: resp === true ? it.medida : undefined });
    c.soltas = undefined;   /* (o pedido da separação não diz soltas: só a conta abaixo) */
    if (FormaItem.soltasDe(it)) { const fica = FormaItem.depoisDeTirar(it, q), m = fica.master === true; Object.assign(c, { master: fica.master, por_caixa: m ? pcIt : undefined, medida: m ? it.medida : undefined, soltas: m && sobra > 0 ? fica.soltas : undefined }); }   /* (09/12: a 📏 da caixa fica) */
    /* (23/12, 6g4c) `das_soltas`: a LISTA diz quantas das `q` saem soltas (o resto, de caixa) — ela mandou "as caixas inteiras que cabem, a
       solta no resto" (lib/galpao-separacao › alocar). Vale até as soltas que há; o que as caixas não cobrem sai das soltas. Sem dizer
       (o bipe fora de lista), ou na posição que não fecha, a solta primeiro (acima) */
    c.das_soltas = undefined;   /* (não é campo da contagem) */
    if (FormaItem.soltasDe(it) && Number.isInteger(o.das_soltas) && o.das_soltas >= 0) {
      const f = FormaItem.formaDoItem(it);
      if (f.caixas !== null) {
        const dasS = Math.max(Math.min(o.das_soltas, f.soltas, q), q - f.caixas * f.por_caixa), fica = FormaItem.depoisDeLevar(it, q - dasS, dasS), m = fica.master === true;
        Object.assign(c, { master: fica.master, por_caixa: m ? pcIt : undefined, medida: m ? it.medida : undefined, soltas: m && sobra > 0 ? fica.soltas : undefined });
      }
    }
    c[SEP] = { qtd: q, lista, envio, marca };
    /* (23/12, 6g4c) como a posição ESTAVA antes de tirar — 'mista' (caixas fechadas E soltas), 'master' (só caixas fechadas, com as peças por
       caixa) ou 'solta': a lista decide por isto se o que saiu abriu caixa (lib/galpao-separacao › aposTirar), não pelo que ela planejou */
    /* 01/01/2027 (auditoria do GPT, GW06) — DE QUE CAIXA SAIU: abrindo a caixa, a posição perde a marca e a 📏 dela até a lista fechar a caixa. O fechar
       devolvia a 📏 da ÚLTIMA caixa contada do produto, que podia ser a de outra posição (84 litros viravam 3 no mapa). A posição guarda as peças
       e a 📏 da caixa que estava ali (`caixa_aberta_de`) enquanto a separação dura; contar de novo a apaga (quem contou diz como está) */
    const abriu = it.master === true && pcIt ? Object.assign({ por_caixa: pcIt }, medidaValida(it.medida) ? { medida: medidaValida(it.medida) } : {}) : it.master === false && it.caixa_aberta_de ? copia(it.caixa_aberta_de) : null;
    if (abriu && !FormaItem.soltasDe(it)) c[SEP].aberta = abriu;
    c[SEP].forma = FormaItem.soltasDe(it) ? 'mista' : it.master === true && pcIt ? 'master' : 'solta';
    if (pcIt) c[SEP].por_caixa = pcIt;   /* (as peças por caixa de ANTES de tirar: a lista que não sabia que a posição voltou a ser de caixa passa a contar a caixa aberta) */
    return definir(c);
  }

  /* 10/12 (WMS v146) — A SEPARAÇÃO PELA 📦 CAIXA COM CÓDIGO (a 3ª parte do LPN; a ordem combinada com o dono: "começar pela caixa sem
     etiqueta … e deixa as c etiqueta em estoque pra sair depois" — lib/galpao-separacao › alocar). O estoquista bipou a etiqueta
     da caixa `cxm`, na posição dela:
     · as `q` são as peças dela: a caixa sai INTEIRA — a posição é contada pelas caixas que ficam (a separação, com a caixa);
     · menos: a caixa foi ABERTA — as que sobram vão pra `para` (a posição das soltas — o ➡️ Mover, com o motivo) e as `q` saem
       com ela. Nunca caixa com código semiaberta numa posição: ali fica só caixa fechada (como a master sem código: fecharCaixa).
     A etiqueta da caixa que saiu deixa de valer (`saiu` no conteúdo dela: guardarCaixa recusa — cole uma nova). Fora do ↩️
     Desfazer, como toda separação. Duas gravações (a sobra, depois a caixa): a repetição depois da 1ª acha a caixa já com as `q`
     e só tira ela. → o do separar, + `caixa`, `sobra` (e `para`) */
  function separarDaCaixa(d, o, x) {
    const { endereco, k, q, lista, envio, marca, cxm, para, it } = x;
    if (it.lpn.indexOf(cxm) < 0) { const at = ondeACaixa(d, cxm); return { ok: false, mudou: true, erro: cxm + (at ? ' está em ' + at.endereco : ' não está em posição nenhuma') + ' — não em ' + endereco }; }
    const reg = d.lpn[cxm], pecas = reg && Number.isInteger(reg.pecas) ? reg.pecas : null;
    if (!pecas) return { ok: false, erro: 'não sei quantas peças ' + cxm + ' tem — chame o suporte' };
    if (q > pecas) return { ok: false, erro: cxm + ' tem ' + pecas + ' — não dá pra separar ' + q + ' dela' };
    const sobra = pecas - q, quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), quem = texto(o.quem, 60);
    let mov = null;
    if (sobra > 0) {
      if (!para) return { ok: false, falta_para: true, sobra, erro: 'bipe a posição pra onde vão as ' + sobra + ' que sobram de ' + cxm };
      if (para === endereco) return { ok: false, erro: 'as que sobram não ficam em ' + endereco + ' (lá ficam só as caixas com código) — leve pra posição das soltas' };
      const dest = d.itens[para] && d.itens[para][k];
      if (dest && dest.master === true && !comCodigo(dest)) return { ok: false, erro: para + ' é de 📦 caixa master fechada desse produto — leve as soltas pra posição das soltas' };
      const lv = levar(d, endereco, para, k, sobra, quando, quem, cxm, true);
      if (lv.erro) return Object.assign({ ok: false, erro: lv.erro }, lv.com_codigo ? { com_codigo: true } : {});
      d.lpn[cxm] = Object.assign({}, reg, { pecas: q });
      esquecerDesfazer(d, k);
      if (!gravar(d)) return ERRO_GRAVAR;
      mov = registrarLinha({ id: lv.id, tipo: 'mover', quando, quem, sku: lv.codigo, chave: k, nome: lv.nome, qtd: sobra, cxm, motivo: 'sobra da 📦 caixa ' + cxm + ' aberta na separação',
        celulas: [{ endereco, antes: lv.origemAntes.qtd, depois: lv.origemAntes.qtd - sobra }, { endereco: para, antes: lv.ja, depois: lv.ja + sobra }] });
    }
    const ficam = it.lpn.filter((c) => c !== cxm), tinha = it.qtd - sobra;
    const saiu = Object.assign({ em: quando }, lista ? { lista } : {}, sobra ? { aberta: { tirou: q, sobra, para } } : {});
    const c = Object.assign({}, o, { qtd: tinha - q, acima: undefined, produto: undefined, master: undefined, por_caixa: undefined, medida: undefined });
    c[SEP] = { qtd: q, lista, envio, marca };
    c[LPN] = { lpn: ficam, registro: { [cxm]: Object.assign({}, d.lpn[cxm], { saiu }) }, cxm };
    const r = definir(c);
    if (!r.ok) return r;
    return Object.assign(r, { caixa: cxm, sobra }, sobra ? { para } : {}, mov ? { mover: mov } : {});
  }

  /* 07/12 — GUARDAR (passo 4 do WMS — docs/NORTE-WMS.md: "tudo que entra, entra numa posição"): `qtd` peças do produto de uma
     NOTA DE ENTRADA (lib/galpao-entradas) foram postas na posição. A separação ao contrário: uma CONTAGEM da posição — o que
     tinha mais o que entrou, com a foto do Bling da hora (a rota tira, como em toda contagem; a nota já subiu o Bling — o dono:
     "a gte ja lança antes"). Tipo `entrada` no 🕘 Histórico, com a nota. Fora do ↩️ Desfazer (como a separação: desfazer só aqui
     tiraria a peça e a nota continuaria contando ela como guardada — a correção é contar a posição de novo). Não é recontagem
     (contagensDe/recontagensDe: o número da posição é o de antes mais o que entrou, ninguém contou). O `envio` é obrigatório e
     fica guardado até a nota confirmar que gravou (confirmarSeparacao — como o bipe de uma lista: esquecido, a repetição da
     resposta perdida punha as peças duas vezes); a repetição devolve o de antes (`repetido`). A 📦: o "não" continua; o "sim"
     com as peças por caixa continua se o total fecha em caixas inteiras (entrou caixa inteira) — senão a posição tem peça solta,
     "não"; a pendente continua pendente; a posição nova fica pendente (o 🗃️ Caixa master pendente pergunta). `produto`: o
     nome, o EAN e a foto pra posição nova. (17/12, 6g2b2) `motivo`: o porquê de guardar fora da sugestão, na linha do 🕘 Histórico.
     → o mesmo que definir, + `guardado` */
  const marcaDaEntrada = (endereco, k, q, nota) => 'ent:' + endereco + '|' + k + '|' + q + '|' + (nota || '');
  function guardar(o) {
    const endereco = String((o && o.endereco) || ''), k = chaveSku(o && o.sku), q = qtdValida(o && o.qtd);
    if (!endereco) return { ok: false, erro: 'falta a posição' };
    const eSku = erroDoSku(o && o.sku); if (eSku) return { ok: false, erro: eSku };
    if (q == null || q < 1) return { ok: false, erro: 'quantidade inválida (número inteiro, pelo menos 1)' };
    const envio = o.envio;
    if (typeof envio !== 'string' || !ENVIO_RE.test(envio)) return { ok: false, erro: 'envio inválido' };
    const nota = texto(o.nota, 40);
    const d = ler(); if (!d) return ERRO_LER;   /* (a trava da aprovação: a de definir, abaixo — o repetido responde o de antes) */
    const marca = marcaDaEntrada(endereco, k, q, nota);
    const repete = jaFeito(d, envio, marca);
    if (repete) return repete;
    const it = d.itens[endereco] && d.itens[endereco][k], total = (it ? it.qtd : 0) + q;
    /* (v144) a posição das 📦 caixas com código deste produto fica só com elas: a entrada vai pra outra posição */
    if (comCodigo(it)) return { ok: false, com_codigo: true, erro: 'em ' + endereco + ' estão as caixas com código deste produto (' + it.lpn.join(', ') + ') — guarde em outra posição' };
    if (total > MAX_QTD) return { ok: false, erro: 'em ' + endereco + ' ficariam ' + total + ' — acima do máximo de uma posição (' + MAX_QTD + ')' };
    const pcIt = it && it.master === true ? porCaixaValida(it.por_caixa) : null;
    const resp = !it ? undefined : it.master === false ? false : it.master === true && pcIt ? total % pcIt === 0 : undefined;
    /* (23/12, 6g4c — D22) a posição que JÁ tem soltas junto das caixas mantém as duas: caixas inteiras que chegam não mexem nas soltas, a peça
       solta que chega soma a elas — lib/galpao-forma-item › depoisDeEntrar. Sem soltas, a regra de sempre, acima (a solta junto das
       caixas fechadas pelo 📥 Guardar é o 6g4d) */
    const c = Object.assign({}, o, { qtd: total, acima: undefined, envio: undefined, master: resp, por_caixa: resp === true ? pcIt : undefined, medida: resp === true ? it.medida : undefined });
    c.soltas = undefined;   /* (o pedido da entrada não diz soltas: só a conta abaixo) */
    if (FormaItem.soltasDe(it)) { const fica = FormaItem.depoisDeEntrar(it, q), m = fica.master === true; Object.assign(c, { master: fica.master, por_caixa: m ? pcIt : undefined, medida: m ? it.medida : undefined, soltas: m ? fica.soltas : undefined }); }   /* (09/12: a 📏 da caixa fica) */
    /* 23/12 (passo 6g4d — D22, o dono: "se tiver caixa fechada embaixo e espaço disponível, pede pra colocar junto sim, é melhor") — A PEÇA
       SOLTA QUE CHEGA NA POSIÇÃO SÓ DE CAIXAS FECHADAS do produto (a contagem fecha em caixas inteiras, e o que chega não é caixa inteira).
       `junto` é de quem chama (a rota sabe a zona da posição; a contagem, não):
         · true (a posição é EMBAIXO, 🟢/🟡): a marca das caixas FICA e as que chegam entram como `soltas` — antes a marca caía, calada;
         · false (é NO ALTO): não entra — peça solta só fica onde a separação pega sem escada (D22: "no alto, não");
         · sem dizer (a zona que não se sabe — falta a 📏 da posição): como sempre, a posição passa a valer como peça solta. */
    if (it && it.master === true && pcIt && !FormaItem.soltasDe(it) && it.qtd > 0 && it.qtd % pcIt === 0 && q % pcIt !== 0) {
      if (o.junto === false) return { ok: false, alto: true, erro: 'em ' + endereco + ' esse produto está em 📦 caixa fechada de ' + pcIt + ', no alto — ' + q + ' não ' + (q === 1 ? 'é' : 'são') + ' caixa inteira, e peça solta não fica no alto: guarde embaixo (nada foi guardado)' };
      if (o.junto === true) Object.assign(c, { master: true, por_caixa: pcIt, medida: it.medida, soltas: q });
    }
    /* `origem` ({ nota, item }: de que nota e de que produto dela): a entrada fica pendente com ele até a nota confirmar — ver
       entradasPendentes */
    const origem = o.origem && typeof o.origem === 'object' && /^\d{1,20}$/.test(String(o.origem.nota)) && Number.isInteger(o.origem.item) && o.origem.item >= 0
      ? { nota: String(o.origem.nota), item: o.origem.item } : null;
    /* (17/12, 6g2b2) `motivo`: por que guardou FORA da sugestão do 📥 Guardar (a rota escreve: "fora da sugestão (…): estava ocupada") —
       vai na linha do 🕘 Histórico; não entra na marca (a repetição do mesmo envio é o mesmo guardado, com o motivo da 1ª vez) */
    c[ENT] = { qtd: q, nota, envio, marca, origem, motivo: texto(o.motivo, 120) };
    delete c.motivo;
    return definir(c);
  }

  /* 05/12 (Codex #1137) — a lista acerta o bipe EM ANDAMENTO que ficou no arquivo dela perguntando se a contagem já tirou: a
     separação de uma lista fica guardada até a lista confirmar, então "não" quer dizer que não tirou → o resultado de antes
     (`repetido`) | { ok:false, erro } (o envio é de outra coisa, ou a contagem não leu) | null (não tirou) */
  function separacaoJaFeita(o) {
    const envio = o && o.envio;
    if (typeof envio !== 'string' || !ENVIO_RE.test(envio)) return { ok: false, erro: 'envio inválido' };
    const d = ler(); if (!d) return ERRO_LER;
    return jaFeito(d, envio, marcaDaSeparacao(String(o.endereco || ''), chaveSku(o.sku), qtdValida(o.qtd), texto(o.lista, 40), o.caixa ? cxmDe(o.caixa) : null, o.para ? String(o.para) : null));
  }
  /* (Codex #1180) as ENTRADAS que a posição já somou e a nota ainda não confirmou (a gravação da nota falhou depois da da
     posição): quem guarda registra na nota antes de qualquer outra coisa — o que falta guardar da nota nunca deixa de contar
     peça que já está na posição → { ok, pendentes: [{ envio, em, nota, item, endereco, qtd, quem, sku, referencia, nova }] } (na ordem em
     que entraram) | erro */
  function entradasPendentes() {
    const d = ler(); if (!d) return ERRO_LER;
    const s = d.separando || {}, pendentes = [];
    for (const envio of Object.keys(s)) {
      const x = s[envio], e = x && x.entrada;
      if (!e || typeof e !== 'object') continue;
      const r = x.r || {};
      pendentes.push({ envio, em: x.em, nota: e.nota, item: e.item, endereco: e.endereco, qtd: e.qtd, quem: e.quem || null,
        sku: (r.referencia && r.referencia.sku) || (r.item && r.item.sku) || x.chave, referencia: r.referencia || null, nova: !r.de });
    }
    return { ok: true, pendentes };
  }
  /* a lista gravou o bipe (ou a lista saiu do arquivo): a contagem esquece o envio da separação → { ok, confirmados } | erro */
  function confirmarSeparacao(envios) {
    const lista = [].concat(envios == null ? [] : envios).filter((x) => typeof x === 'string');
    const d = ler(); if (!d) return ERRO_LER;
    const sai = lista.filter((x) => d.separando && d.separando[x]);
    if (!sai.length) return { ok: true, confirmados: 0 };
    for (const x of sai) delete d.separando[x];
    if (!Object.keys(d.separando).length) delete d.separando;
    return gravar(d) ? { ok: true, confirmados: sai.length } : ERRO_GRAVAR;
  }

  /* o miolo do ➡️ Mover, no dado já lido (nada é gravado aqui): `q` do produto `k` sai de `de` e entra em `para`
     (03/12: o juntar() do nível em chapa usa o mesmo) → { erro } | { origemAntes, destinoAntes, ja, id, codigo, nome }
     10/12 (v144) — `cxm`: é a 📦 caixa com código que muda de posição (guardarCaixa; `q` = as peças dela). Sem ela, a posição de
     caixas com código só sai INTEIRA (todas as caixas vão juntas); e as caixas com código e o que não tem código desse produto
     não se juntam numa posição — recusado (`com_codigo`), com o porquê. (v146) `solta`: as `q` saem de DENTRO da caixa `cxm` (a
     sobra da caixa aberta na separação — separarDaCaixa): ela fica em `de` com o resto, e elas chegam em `para` sem código e
     sem a marca da master.
     01/01/2027 (auditoria do GPT, GW07) — `junto`: A PEÇA SOLTA QUE CHEGA NUMA POSIÇÃO SÓ DE CAIXAS FECHADAS do produto, a mesma regra do
     📥 Guardar (6g4d). O dono: "a preferência é guardar as soltas embaixo, fácil de pegar. Se essas caixas mãe estiverem embaixo no piso ou 1
     nível acima é tranquilo" … "Se já tem solta, junta com as soltas dela". Antes, a solta de uma posição de peça solta entrava e a posição
     inteira deixava de valer como caixa (sem as peças por caixa e sem a 📏), calada:
       · true (se alcança do chão — ou a altura não se sabe, ou as peças já estão no mesmo lugar: a chapa): entra como `soltas`, e a
         posição segue de caixas fechadas (o que está lá fica dito como é: "3 caixas de 10 + 2 soltas");
       · false (no alto): não entra — peça solta fica onde se pega sem subir;
       · undefined (quem não diz — a troca de SKU, a sobra da caixa, que recusam antes): como sempre */
  function levar(d, de, para, k, q, quando, quem, cxm, solta, forma, junto) {
    const origem = d.itens[de][k];
    const comCod = comCodigo(origem), destCod = !!(d.itens[para] && comCodigo(d.itens[para][k]));
    if (cxm && (!comCod || origem.lpn.indexOf(cxm) < 0)) return { erro: cxm + ' não está em ' + de, mudou: true };
    if (!cxm && comCod && q !== origem.qtd) return { erro: 'em ' + de + ' estão as caixas com código deste produto (' + origem.lpn.join(', ') + ') — mude cada uma de lugar no 🔖 Caixas com código, ou mova todas de uma vez', com_codigo: true };
    const levaCod = !solta && (!!cxm || comCod);
    if (d.itens[para] && d.itens[para][k] && levaCod !== destCod) return { com_codigo: true, erro: levaCod ? 'em ' + para + ' tem este produto sem código — as caixas com código ficam numa posição só delas' : 'em ' + para + ' estão as caixas com código deste produto (' + d.itens[para][k].lpn.join(', ') + ') — o que não tem código vai pra outra posição' };
    /* 11/12 (Codex, revisão de 11/12, item 6) — CAIXAS MASTER SEM CÓDIGO DE TAMANHOS DIFERENTES NÃO SE JUNTAM numa posição: ela guarda
       UMA medida (o dono, 10/12: "cada tamanho de caixa numa posição"; a de tamanho diferente ganha código — o 🔖). Antes, as caixas
       inteiras que chegavam ficavam com a medida das de lá, e o tamanho delas sumia. A mesma caixa é a do dono: "mm peças e medidas,
       em qqer ordem até 2cm cada lado diferença" (caixa-medida-galpao › mesma) */
    /* 23/12 (6g4a2 — D22) — O ➡️ MOVER DA POSIÇÃO COM CAIXAS FECHADAS E SOLTAS do produto (lib/galpao-forma-item). Quem move diz O QUE vai
       (`forma`: 'caixas' | 'soltas') — a posição tem as duas coisas e a quantidade sozinha não diz qual (10 peças: a caixa de 10 ou dez
       soltas?). Sem dizer, só vai TUDO (a posição inteira, as caixas e as soltas juntas). O mover MANTÉM a posição mista (a origem que
       fica, o destino que já era, a posição inteira que muda de lugar) e nunca CRIA uma onde não havia — a solta que chega numa
       posição só de caixas fechadas é o 📥 Guardar da solta junto, embaixo (o 6g4d): até lá, recusado com o porquê. `vai`: as peças
       que saem em caixa fechada e as que saem soltas (null: a origem não é mista — a conta de sempre, pelo total) */
    const sO = FormaItem.soltasDe(origem), dk0 = d.itens[para] && d.itens[para][k], sD = FormaItem.soltasDe(dk0);
    if (forma != null && forma !== '' && forma !== 'caixas' && forma !== 'soltas') return { erro: 'diga o que vai: as 📦 caixas fechadas ou as peças soltas' };
    if (forma && !sO) return { erro: 'em ' + de + ' este produto não está mais em 📦 caixas fechadas e soltas juntas — atualize a tela e mova de novo', mudou: true };
    let vai = null;
    if (sO) {
      const fO = FormaItem.formaDoItem(origem), emCaixa = fO.caixas === null ? null : fO.caixas * fO.por_caixa;
      if (emCaixa === null) return { erro: 'em ' + de + ' as caixas e as soltas deste produto não fecham — conte a posição de novo (✏️) antes de mover' };
      const tem = { caixas: fO.caixas, por_caixa: fO.por_caixa, soltas: sO };
      if (!forma) {
        if (q !== origem.qtd) return { tem, erro: 'em ' + de + ' este produto está em ' + fO.caixas + ' 📦 caixa(s) fechada(s) de ' + fO.por_caixa + ' e ' + sO + ' solta(s) — diga o que vai: caixas fechadas ou soltas (ou mova tudo)' };
        vai = { caixa: emCaixa, soltas: sO };
      } else if (forma === 'soltas') {
        if (q > sO) return { tem, erro: 'em ' + de + ' são ' + sO + ' solta(s) deste produto — não dá pra mover ' + q + ' soltas' };
        vai = { caixa: 0, soltas: q };
      } else {
        if (q % fO.por_caixa || q > emCaixa) return { tem, erro: q > emCaixa ? 'em ' + de + ' são ' + fO.caixas + ' 📦 caixa(s) fechada(s) (' + emCaixa + ' peças) — não dá pra mover ' + q + ' em caixa' : q + ' peças não fecham caixas de ' + fO.por_caixa + ' — caixa fechada se move inteira' };
        vai = { caixa: q, soltas: 0 };
      }
    }
    if (sD && FormaItem.formaDoItem(dk0).caixas === null) return { erro: 'em ' + para + ' as caixas e as soltas deste produto não fecham — conte a posição de novo (✏️) antes de mover pra lá' };
    /* (a origem mista que manda soltas, ou tudo, pra posição SÓ de caixas fechadas: criaria a mistura — o 6g4d) */
    if (junto === undefined && vai && vai.soltas && dk0 && dk0.master === true && !sD && !comCodigo(dk0)) return { erro: para + ' é de 📦 caixa master fechada desse produto — ' + (vai.caixa ? 'leve só as caixas fechadas pra lá, e as soltas pra posição das soltas' : 'leve as soltas pra posição das soltas') };
    /* as caixas INTEIRAS que saem (a marca vai com elas): na origem mista, as que `vai` diz; na de sempre, a master com o total fechando */
    const caixasInteiras = vai ? vai.caixa > 0 : origem.master === true && (!origem.por_caixa || q % origem.por_caixa === 0);
    const dk = d.itens[para] && d.itens[para][k], pcO = origem.master === true ? origem.por_caixa : undefined;
    /* (GW07) chega solta na posição só de caixas fechadas: junta, ou recusa no alto — a marca das caixas nunca cai calada */
    const juntaNova = junto !== undefined && !levaCod && !!dk && dk.qtd > 0 && dk.master === true && !comCodigo(dk) && !sD && !!(vai ? vai.soltas : !caixasInteiras || solta);
    if (juntaNova) {
      if (origem.master === undefined) return { erro: 'em ' + de + ' ainda não foi dito se este produto está em caixa fechada ou solto, e ' + para + ' é de 📦 caixa fechada dele — responda em ' + de + ' (✏️ Contagem Total) e mova de novo' };
      if (!porCaixaValida(dk.por_caixa) || dk.qtd % dk.por_caixa) return { erro: para + ' é de 📦 caixa fechada deste produto, mas ' + (porCaixaValida(dk.por_caixa) ? 'as ' + dk.qtd + ' peças de lá não fecham caixas de ' + dk.por_caixa : 'não está dito quantas peças tem cada caixa') + ' — conte ' + para + ' de novo (✏️) antes de mover pra lá' };
      if (junto === false) return { no_alto: true, erro: para + ' é de 📦 caixa fechada deste produto e fica no alto: peça solta fica embaixo, fácil de pegar' + (vai && vai.caixa ? ' — leve só as caixas fechadas pra lá' : '') };
    }
    const mO = !solta && caixasInteiras ? medidaValida(origem.medida) : null;   /* (a posição das caixas com código não guarda medida: cada caixa tem a dela no cadastro) */
    const mD = mO && dk ? medidaValida(dk.medida) : null;   /* (só a master guarda medida) */
    if (mO && mD && !MedidaCaixa.mesma(mO, mD)) return { erro: 'em ' + para + ' a 📦 caixa master deste produto é de outro tamanho (' + MedidaCaixa.texto(mD) + '; a de ' + de + ': ' + MedidaCaixa.texto(mO) + ') — cada tamanho numa posição: leve pra outra, ou dê código às caixas (🔖)' };
    /* 21/12 (auditoria do Codex A006 — "juntar masters de capacidades diferentes remove a tarefa de medir"): CAIXAS INTEIRAS COM
       QUANTIDADES POR CAIXA DIFERENTES (ou uma sem a quantidade informada) não se juntam numa posição — antes, a junção virava
       "peças soltas" (master falso) e a caixa que faltava medir saía do 📏 Medir sem ninguém medir nem abrir. Uma posição guarda
       UMA composição (como a medida, acima): leve pra outra, ou dê código às caixas (🔖, cada uma com a dela). Nas duas direções, e no
       juntar da chapa (o mesmo caminho). Peças soltas (caixa aberta) e as caixas com código não entram aqui */
    const inteiras = !solta && !levaCod && caixasInteiras;
    if (inteiras && dk && dk.qtd > 0 && dk.master === true && !comCodigo(dk) && dk.por_caixa !== origem.por_caixa) {
      const pcTxt = (x) => (porCaixaValida(x) ? x + ' peças por caixa' : 'sem a quantidade por caixa informada');
      return { erro: 'em ' + para + ' a 📦 caixa master deste produto tem ' + pcTxt(dk.por_caixa) + ' (a de ' + de + ': ' + pcTxt(origem.por_caixa) + ') — cada capacidade numa posição: leve pra outra, ou dê código às caixas (🔖)' };
    }
    const destino = d.itens[para] || (d.itens[para] = {});
    const ja = destino[k] ? destino[k].qtd : 0;
    if (ja + q > MAX_QTD) return { erro: 'a quantidade no destino passaria de ' + MAX_QTD };
    const lpnDest = levaCod ? (destCod ? destino[k].lpn : []).concat(cxm ? [cxm] : origem.lpn).sort() : null;
    const origemAntes = copia(origem), destinoAntes = copia(destino[k]);   /* as duas posições como estavam, pra desfazer */
    /* a referência vai junto: mover não é contar de novo */
    const ref = destino[k] ? juntarRef(destino[k].ref, origem.ref, quando) : (origem.ref ? Object.assign({}, origem.ref) : undefined);
    /* (03/12) o "acima do Bling" confirmado não some num mover nem fica em dobro: o do destino fica; levando TUDO da origem,
       o dela vai junto (levando uma parte, ele continua na origem) */
    const acima = (destino[k] && destino[k].acima) || (q === origem.qtd ? origem.acima : null);
    /* (05/12) a caixa master fechada vai junto pro destino sem o produto; no que tinha, só se os dois eram master. Com quantas
       peças por caixa (passo 3b): só caixas inteiras levam a marca, e no destino que tinha, com a mesma quantidade por caixa */
    const pc = origem.master === true ? origem.por_caixa : undefined;
    const master = !solta && caixasInteiras && (!destino[k] || (destino[k].master === true && destino[k].por_caixa === origem.por_caixa));
    /* (23/12, 6g4a2) AS SOLTAS DO DESTINO: as que ele já tinha mais as que chegam soltas — da origem mista (`vai`), ou a peça solta de
       sempre (o que não é caixa inteira). O destino que já era misto continua de caixa master (só soltas chegando: a marca dele, como
       está); o que recebe a posição mista INTEIRA sem ter o produto fica igual a ela */
    const chegamSoltas = vai ? vai.soltas : caixasInteiras && !solta ? 0 : q;
    const soltasD = sD || juntaNova ? sD + chegamSoltas : master && !destino[k] && vai ? vai.soltas : 0;
    const mistoFica = (sD > 0 || juntaNova) && !master;   /* (só soltas chegando no destino misto) */
    /* (passo 3b) o "não" respondido: o destino é "não" quando não é master e os dois lados têm resposta (uma pendente deixa pendente) */
    const nao = !master && origem.master !== undefined && (!destino[k] || destino[k].master !== undefined);
    /* 13/12 (Codex, revisão de 13/12, §7 item 6 — "Se uma medida estiver ausente, a junção ainda pode herdar a outra dimensão e
       eliminar a tarefa de medir […] Manter a pendência") — A MEDIDA NÃO PASSA PRA CAIXA QUE NINGUÉM MEDIU: no destino que já
       tinha caixas, a posição só fica com medida quando os DOIS lados tinham (a mesma — a de tamanho diferente foi recusada
       acima). Com um lado só medido, ela fica SEM (número errado é pior que ausente) e continua no 📏 Medir (semMedida), pra
       posição inteira; a última conhecida do produto (d.caixas) não muda, e a tela a traz preenchida pra quem for medir. No
       destino sem o produto, a medida da que chegou vai junto, como sempre */
    const marcaDoDestino = () => {
      const m = marcaMaster(origem);
      if (!destino[k]) return m;
      delete m.medida;
      return medidaValida(origem.medida) && medidaValida(destino[k].medida) ? Object.assign(m, { medida: destino[k].medida }) : m;
    };
    /* (05/12, Codex #1137) mover não é contar: a última contagem de verdade continua a de antes (no destino que já tinha o
       produto, a mais velha das duas) — ver contagensDe */
    const cOrig = ultimaContagem(origem), cDest = destino[k] ? ultimaContagem(destino[k]) : null;
    destino[k] = Object.assign({ sku: (destino[k] || origem).sku, qtd: ja + q }, dadosDoProduto(d, k, origem, destino[k]), { contado_em: quando, contado_por: quem }, ref ? { ref } : {}, acima ? { acima } : {},
      lpnDest ? { master: true, lpn: lpnDest } : master ? marcaDoDestino() : mistoFica ? marcaMaster(destino[k]) : nao ? { master: false } : {},   /* (09/12: no que tinha, a 📏 da caixa dele fica — 13/12: se os dois lados tinham medida; v144: as 📦 caixas com código) */
      soltasD > 0 ? { soltas: soltasD } : {},   /* (23/12, 6g4a2) */
      { contagem_em: cDest && String(cDest) < String(cOrig) ? cDest : cOrig },
      juntarSemEan(destino[k] && destino[k].sem_ean, origem.sem_ean),   /* (v155: as peças sem etiqueta EAN levam a marca; a do destino fica) */
      destino[k] && typeof destino[k].divergiu_em === 'string' ? { divergiu_em: destino[k].divergiu_em } : {});   /* (19/12, 8b4b: mover não é contar — a marca da 🔢 contagem que mudou o número, a do destino fica; a da origem fica na origem) */
    if (origem.qtd - q === 0) delete d.itens[de][k];
    else {
      d.itens[de][k] = Object.assign({}, origem, { qtd: origem.qtd - q, contado_em: quando, contado_por: quem, contagem_em: cOrig }, cxm && !solta ? { lpn: origem.lpn.filter((c) => c !== cxm) } : {});   /* (v144: a caixa que saiu) */
      if (pc && !vai && (origem.qtd - q) % pc) { d.itens[de][k].master = false; delete d.itens[de][k].por_caixa; delete d.itens[de][k].medida; }   /* (passo 3b: ficou caixa aberta na origem — "não") */
      /* (23/12, 6g4a2) a origem mista: saíram as soltas → só caixas (sem `soltas`); saíram todas as caixas → só peça solta ("não") */
      if (vai) {
        const fica = FormaItem.depoisDeLevar(origem, vai.caixa, vai.soltas), o2 = d.itens[de][k];
        if (fica.master === true && fica.soltas > 0) o2.soltas = fica.soltas; else delete o2.soltas;
        if (fica.master !== true) { o2.master = false; delete o2.por_caixa; delete o2.medida; }
      }
    }
    if (!Object.keys(d.itens[de]).length) delete d.itens[de];
    const id = novaRef(quando).id, codigo = destino[k].sku, nome = destino[k].nome || null;
    return Object.assign({ origemAntes, destinoAntes, ja, id, codigo, nome }, juntaNova ? { juntou: chegamSoltas } : {});
  }
  /* (GW07) onde o produto JÁ está em peça solta, fora as posições dadas: as de peça solta primeiro, depois as de caixas + soltas → [endereço]
     (o dono: "Se já tem solta, junta com as soltas dela"). Quem chama sabe a altura e a área de defeito (lib/checkout/rotas-galpao-local) */
  function soltasEm(d, k, fora) {
    const l = [];
    for (const end of Object.keys(d.itens)) { const it = d.itens[end][k]; if (fora.indexOf(end) < 0 && it && it.qtd > 0 && (it.master === false || FormaItem.soltasDe(it))) l.push({ endereco: end, so: it.master === false }); }
    return l.sort((a, b) => (b.so - a.so) || porEndereco(a, b)).map((x) => x.endereco);
  }

  /* 05/12 — O MOVER NÃO SE REPETE (achado da revisão do GPT, conferido no código: a resposta se perdeu — a internet caiu —,
     a tela disse "tente de novo" e o 2º envio moveu OUTRA VEZ). A tela manda um `envio` (um código dela, o mesmo enquanto
     ela tenta o mesmo movimento); o 1º grava o movimento e, NO MESMO arquivo e na mesma gravação, o envio com o que ele fez
     — vale depois de reiniciar. O mesmo envio de novo, com o mesmo movimento, devolve o resultado de antes (`repetido`) e
     não move nada; com outro movimento, é recusado. Guardados por ENVIO_DIAS, os ENVIO_MAX mais novos */
  const ENVIO_RE = /^[A-Za-z0-9_-]{8,64}$/, ENVIO_MS = 2 * 86400000, ENVIO_MAX = 500;
  const marcaDoMover = (de, para, k, qtd, forma) => de + '>' + para + '|' + k + '|' + (qtd == null || qtd === '' ? '*' : String(Number(qtd))) + (forma === 'caixas' || forma === 'soltas' ? '|' + forma : '');   /* (23/12, 6g4a2: o que vai da posição mista faz parte do movimento) */
  const marcaDaContagem = (endereco, k, q) => 'def:' + endereco + '|' + k + '|' + q;   /* (07/12: a contagem com envio — ver definir) */
  /* o envio guardado (o da separação de uma lista que ainda não confirmou, ou o da memória curta) | null */
  const envioGuardado = (d, envio) => (envio && ((d.separando && d.separando[envio]) || (d.envios && d.envios[envio]))) || null;
  /* o envio já feito → o resultado de antes | { ok:false, erro } (outro movimento) | null (não é repetição) */
  function jaFeito(d, envio, marca) {
    const e = envioGuardado(d, envio);
    if (!e) return null;
    if (e.marca !== marca) return { ok: false, erro: 'este envio já foi usado em outro movimento — atualize a tela e mova de novo' };
    const r = Object.assign({ ok: true, repetido: true }, copia(e.r), { locais: locaisDe(d, e.chave) });
    if (r.juntou) r.juntou.soltas_em = soltasEm(d, e.chave, [r.de.endereco, r.para.endereco]);   /* (Codex #2718: a repetição também diz que juntou; onde há outras soltas, o de agora) */
    return r;
  }
  function guardarEnvio(d, envio, quando, marca, k, r) {
    const t = Date.parse(quando), vivos = Object.keys(d.envios || {}).filter((x) => d.envios[x] && t - Date.parse(d.envios[x].em) < ENVIO_MS)
      .sort((a, b) => (d.envios[a].em < d.envios[b].em ? -1 : 1)).slice(-(ENVIO_MAX - 1));
    const n = {};
    for (const x of vivos) n[x] = d.envios[x];
    n[envio] = { em: quando, marca, chave: k, r };
    d.envios = n;
  }
  /* 05/12 (Codex #1137) — a SEPARAÇÃO DE UMA LISTA não vai pra memória curta (2 dias, os 500 mais novos): se a lista não
     chegou a gravar o bipe (fica "em andamento" nela), a repetição dele pode vir depois de 500 outros envios — e, esquecido,
     tiraria a peça de novo. Fica em `separando` até a lista confirmar que gravou (confirmarSeparacao) */
  function guardarSeparando(d, envio, quando, marca, k, r, extra) {
    (d.separando || (d.separando = {}))[envio] = Object.assign({ em: quando, marca, chave: k, r }, extra || {});
  }
  /* a tela pergunta antes de checar a planta e a posse: a repetição de um movimento que JÁ foi feito responde o que ele fez
     (mesmo que a planta ou a posição tenha mudado desde então) → o resultado de antes | { ok:false, erro } | null */
  function moverJaFeito(o) {
    const envio = o && o.envio;
    if (envio == null || envio === '') return null;
    if (typeof envio !== 'string' || !ENVIO_RE.test(envio)) return { ok: false, erro: 'envio inválido' };
    const d = ler(); if (!d) return ERRO_LER;
    return jaFeito(d, envio, marcaDoMover(String(o.de || ''), String(o.para || ''), chaveSku(o.sku), o.qtd, o.forma));
  }

  /* De → Para: `qtd` (ou tudo, sem qtd) do produto sai de um endereço e entra no outro → { ok, de, para, locais }
     05/12: com `envio` (ver acima), a repetição devolve o de antes, com `repetido: true` */
  function mover(o) {
    const de = String(o && o.de || ''), para = String(o && o.para || ''), k = chaveSku(o && o.sku);
    if (!de || !para) return { ok: false, erro: 'falta o endereço de origem ou o de destino' };
    if (de === para) return { ok: false, erro: 'origem e destino são o mesmo endereço' };
    const eSku = erroDoSku(o && o.sku); if (eSku) return { ok: false, erro: eSku };
    const envio = o && o.envio != null && o.envio !== '' ? o.envio : null;
    if (envio != null && (typeof envio !== 'string' || !ENVIO_RE.test(envio))) return { ok: false, erro: 'envio inválido' };
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const marca = marcaDoMover(de, para, k, o.qtd, o.forma);
    const repete = envio ? jaFeito(d, envio, marca) : null;
    if (repete) return repete;
    const origem = d.itens[de] && d.itens[de][k];
    if (!origem) return { ok: false, erro: 'esse produto não está contado em ' + de };
    const q = (o.qtd == null || o.qtd === '') ? origem.qtd : qtdValida(o.qtd);
    if (q == null || q < 1) return { ok: false, erro: 'quantidade inválida' };
    if (q > origem.qtd) return { ok: false, erro: 'em ' + de + ' estão contados ' + origem.qtd + ' — não dá pra mover ' + q };
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), quem = texto(o.quem, 60);
    /* (GW07) `junto` false: a posição `para` é no alto, e a solta não entra na de caixas fechadas — quem sabe a altura é a rota */
    const lv = levar(d, de, para, k, q, quando, quem, undefined, undefined, o.forma, o.junto !== false);
    if (lv.erro) return Object.assign({ ok: false, erro: lv.erro }, lv.no_alto ? { no_alto: true, soltas_em: soltasEm(d, k, [de, para]) } : {}, lv.mudou ? { mudou: true } : {}, lv.tem ? { tem: lv.tem } : {});   /* (23/12: `tem` — as caixas e as soltas da origem mista, pra tela perguntar o que vai) */
    const { origemAntes, destinoAntes, ja, id, codigo, nome } = lv;
    guardarDesfazer(d, contaDe(o, quem), { id, tipo: 'mover', quando, quem, chave: k, sku: codigo, nome, qtd: q,
      celulas: [{ endereco: de, antes: origemAntes, depois: origem.qtd - q }, { endereco: para, antes: destinoAntes, depois: ja + q }] });
    const linha = { id, tipo: 'mover', quando, quem, sku: codigo, chave: k, nome, qtd: q,
      celulas: [{ endereco: de, antes: origem.qtd, depois: origem.qtd - q }, { endereco: para, antes: ja, depois: ja + q }] };
    const feito = Object.assign({ de: { endereco: de, qtd: origem.qtd - q }, para: { endereco: para, qtd: ja + q } }, lv.juntou ? { juntou: { soltas: lv.juntou } } : {});   /* (GW07: as soltas que entraram na posição das caixas fechadas — vai no envio guardado) */
    if (o.forma === 'caixas' || o.forma === 'soltas') linha.forma = o.forma;   /* (24/12, 6g4e — D22: o 🕘 Histórico diz se foram as caixas fechadas ou as soltas) */
    /* (na MESMA gravação do movimento. O 🕘 Histórico é gravado DEPOIS: até ele confirmar, a repetição diz que ele pode não ter
       registrado — Codex #1135: o aviso de "não registrou" não pode sumir na resposta repetida) */
    if (envio) guardarEnvio(d, envio, quando, marca, k, Object.assign({}, feito, { lancamento: Object.assign(resumoDoLancamento(linha), { sem_historico: true }) }));
    if (!gravar(d)) return ERRO_GRAVAR;
    const lancamento = registrarLinha(linha);
    if (envio && !lancamento.sem_historico && d.envios[envio]) { delete d.envios[envio].r.lancamento.sem_historico; gravar(d); }   /* (o Histórico registrou: a repetição fica sem o aviso) */
    return Object.assign({ ok: true }, feito, { locais: locaisDe(d, k), lancamento }, feito.juntou ? { juntou: Object.assign({ soltas_em: soltasEm(d, k, [de, para]) }, feito.juntou) } : {});
  }

  /* 06/12 — A 📦 CAIXA ABERTA PELA SEPARAÇÃO É FECHADA NA HORA (passo 3b, b3 2ª parte — o dono: "abrir uma, separar o necessário,
     dizer pra onde vão as peças que sobraram (a posição de unidade solta daquele produto), e a master vazia sai. Nunca deixar uma
     caixa master semiaberta"). A separação tirou `tirado` peças de uma caixa de `por_caixa` em `endereco` (a lista sabe: o que
     ela tirou dali que não fecha caixas inteiras) e a posição perdeu a marca (separar). O estoquista diz quantas a caixa TINHA
     (`tinha`; o dono, 06/12: "pergunta pro estoquista confirmar se só aquela que mudou ou se todas da posição também mudam" —
     `todas`: as fechadas dali também têm `tinha`), e as que sobraram (`tinha` − `tirado`) vão pra `para` (a de unidade solta).
     Numa gravação só: a posição fica com as caixas fechadas que restam (a marca volta, com as peças por caixa de agora — a
     diferença que a caixa trouxe é um ajuste da posição, com o motivo no 🕘 Histórico; não é uma recontagem dela) e `para`
     recebe as soltas (o ➡️ Mover, com o motivo). Fora do ↩️ Desfazer, como a separação.
     · A posição que JÁ está em caixas fechadas (contada de novo com a marca) → `ja_fechada` (nada muda). A que foi contada ou
       mexida DEPOIS do último bipe da lista ali (`separado_em`: a hora dele — o lançamento de depois muda a hora da posição; Codex
       #1156: a conta de caixas sozinha aceitava a recontagem de 37 soltas como "a caixa aberta") ou que não fecha com a conta →
       `mudou` (nada muda: quem contou depois manda).
     · A posição que fica sem o produto guarda a foto do Bling dela (a do último bipe) como um "não está aqui" (`refZero`), como
       a separação que esvazia — sem ela, a aprovação não aceitava o zero (Codex #1156).
     · Com `envio`: a repetição devolve o de antes (como o ➡️ Mover).
     → { ok, fechadas, por_caixa, sobra, para, ajuste, locais } | { ok:true, ja_fechada } | { ok:false, erro, mudou?, travado? } */
  const marcaDaCaixa = (end, k, o) => 'cx:' + end + '|' + k + '|' + [o.tirado, o.por_caixa, o.tinha, o.todas ? 1 : 0, o.para || ''].join('|');
  function fecharCaixa(o) {
    const endereco = String((o && o.endereco) || ''), k = chaveSku(o && o.sku), para = o && o.para ? String(o.para) : null;
    if (!endereco) return { ok: false, erro: 'falta a posição' };
    const eSku = erroDoSku(o && o.sku); if (eSku) return { ok: false, erro: eSku };
    const pc = porCaixaValida(o && o.por_caixa), r = qtdValida(o && o.tirado), n = qtdValida(o && o.tinha), todas = !!(o && o.todas);
    if (!pc || r == null || r < 1 || r >= pc) return { ok: false, erro: 'a caixa aberta não confere (peças por caixa ' + (o && o.por_caixa) + ', separadas dela ' + (o && o.tirado) + ')' };
    if (n == null || n < r || n > MAX_POR_CAIXA) return { ok: false, erro: 'a caixa tinha quantas? (pelo menos as ' + r + ' que saíram dela)' };
    if (todas && n < 2) return { ok: false, erro: 'caixa de ' + n + ' não é caixa master' };
    const sobra = n - r;
    if (sobra > 0 && !para) return { ok: false, erro: 'bipe a posição pra onde vão as ' + sobra + ' que sobraram' };
    if (sobra > 0 && para === endereco) return { ok: false, erro: 'as que sobraram não ficam em ' + endereco + ' (lá fica só caixa fechada) — leve pra posição das soltas' };
    const envio = o && o.envio != null && o.envio !== '' ? o.envio : null;
    if (envio != null && (typeof envio !== 'string' || !ENVIO_RE.test(envio))) return { ok: false, erro: 'envio inválido' };
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const marca = marcaDaCaixa(endereco, k, { tirado: r, por_caixa: pc, tinha: n, todas, para: sobra > 0 ? para : '' });
    const repete = envio ? jaFeito(d, envio, marca) : null;
    if (repete) return repete;
    const it = d.itens[endereco] && d.itens[endereco][k], tem = it ? it.qtd : 0;
    const pcIt = it && it.master === true ? porCaixaValida(it.por_caixa) : null;
    if (pcIt && tem % pcIt === 0) return { ok: true, ja_fechada: true, por_caixa: pcIt, locais: locaisDe(d, k) };
    const fechadas = (tem - (pc - r)) / pc, sepEm = o && o.separado_em ? String(o.separado_em) : '';
    if (!it || it.master === true || !sepEm || String(it.contado_em || '') > sepEm || !(fechadas >= 0) || !Number.isInteger(fechadas)) return { ok: false, mudou: true, erro: endereco + ' foi contada ou mexida depois da separação (tem ' + tem + ') — a caixa não fecha por aqui: quem contou depois manda' };
    const pcNovo = todas ? n : pc, total = fechadas * pcNovo + sobra, ajuste = total - tem;
    if (total > MAX_QTD) return { ok: false, erro: 'a quantidade em ' + endereco + ' passaria de ' + MAX_QTD + ' — confira a quantidade da caixa' };   /* (Codex #1156: o "todas" que aumenta a caixa) */
    const destino = sobra > 0 ? (d.itens[para] || {})[k] : null;
    if (destino && destino.master === true) return { ok: false, erro: para + ' é de 📦 caixa master fechada desse produto — leve as soltas pra posição das soltas' };
    if (destino && destino.qtd + sobra > MAX_QTD) return { ok: false, erro: 'a quantidade em ' + para + ' passaria de ' + MAX_QTD };
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), quem = texto(o.quem, 60);
    const linhas = [];
    if (ajuste) {   /* (o que a caixa trouxe a mais ou a menos: a posição como ela está, antes de as soltas saírem) */
      d.itens[endereco][k] = Object.assign({}, it, { qtd: total, contado_em: quando, contado_por: quem, contagem_em: ultimaContagem(it) });
      linhas.push({ id: novaRef(quando).id, tipo: 'contagem', quando, quem, sku: it.sku, chave: k, nome: it.nome || null, motivo: 'a caixa master aberta tinha ' + n + (todas ? ' (todas de ' + endereco + ')' : ''),
        celulas: [{ endereco, antes: tem, depois: total }] });
    }
    if (sobra > 0) {
      const lv = levar(d, endereco, para, k, sobra, quando, quem);
      if (lv.erro) return { ok: false, erro: lv.erro };
      linhas.push({ id: lv.id, tipo: 'mover', quando, quem, sku: lv.codigo, chave: k, nome: lv.nome, qtd: sobra, motivo: 'sobra da caixa master aberta',
        celulas: [{ endereco, antes: total, depois: total - sobra }, { endereco: para, antes: lv.ja, depois: lv.ja + sobra }] });
    } else if (!total) {   /* (a caixa aberta era a última e não sobrou nada: a posição fica sem o produto — e, sem outro lugar, "contado 0", como a separação que esvazia) */
      delete d.itens[endereco][k];
      if (!Object.keys(d.itens[endereco]).length) delete d.itens[endereco];
      if (it.ref) {
        const z = d.refZero[k] || (d.refZero[k] = []);
        z.push(Object.assign({ endereco }, copia(it.ref), contaDoZero({ defeito: false })));
        if (z.length > MAX_REF_ZERO) z.splice(0, z.length - MAX_REF_ZERO);
      }
      if (!locaisDe(d, k).length) d.zerados[k] = Object.assign({ sku: it.sku }, dadosDoProduto(d, k, null, it), { contado_em: quando, contado_por: quem, em: endereco }, contaDoZero({ defeito: false }));
    }
    /* (09/12) a 📏 da caixa que volta a ser master: a última conhecida do produto (a caixa aberta era desse modelo) */
    /* (01/01/2027, GW06) a 📏 é a da caixa que estava AQUI, nunca a última conhecida do produto: sem ela, a posição fica sem medida e vai pro 📏 Medir
       (com a última conhecida só como sugestão da tela) — número errado é pior que ausente */
    const daqui = it.caixa_aberta_de && it.caixa_aberta_de.por_caixa === pc ? medidaValida(it.caixa_aberta_de.medida) : null;
    if (d.itens[endereco] && d.itens[endereco][k]) delete d.itens[endereco][k].caixa_aberta_de;
    if (fechadas > 0) Object.assign(d.itens[endereco][k], { master: true, por_caixa: pcNovo }, daqui ? { medida: daqui } : {});   /* (só caixa fechada: a marca volta) */
    if (todas) d.caixas[k] = Object.assign({}, daqui ? { medida: copia(daqui) } : d.caixas[k] && d.caixas[k].medida ? { medida: d.caixas[k].medida } : {}, { n: pcNovo, em: quando, quem });   /* (a última conhecida do produto: a tela traz preenchida) */
    esquecerDesfazer(d, k);
    const feito = { fechadas, por_caixa: pcNovo, sobra, para: sobra > 0 ? para : null, ajuste };
    if (envio) guardarEnvio(d, envio, quando, marca, k, Object.assign({}, feito, { lancamentos: linhas.map((x) => Object.assign(resumoDoLancamento(x), { sem_historico: true })) }));
    if (!gravar(d)) return ERRO_GRAVAR;
    const lancamentos = linhas.map((x) => registrarLinha(x));
    if (envio && d.envios[envio] && lancamentos.every((x) => !x.sem_historico)) { d.envios[envio].r.lancamentos = lancamentos; gravar(d); }
    return Object.assign({ ok: true }, feito, { locais: locaisDe(d, k), lancamentos });
  }

  /* 17/12 (passo 8b1c do docs/NORTE-ESTOQUE-INTELIGENTE.md) — ⬇️ ABRIR A CAIXA NA CASA (a reposição: descer UMA caixa master da
     reserva pra casa do produto). A casa guarda peça SOLTA (6f) e a mesma posição não junta caixa com código e peça solta — então a
     reposição não é o ➡️ Mover da caixa: a caixa é ABERTA na casa e as peças dela entram soltas ali ("bipar a caixa (o LPN) na
     reserva, bipar a casa, e as peças da caixa entram SOLTAS na casa, com o código baixado (a caixa acabou)").
     · `caixa` (a 📦 com código bipada): as peças são as DELA (o registro, não a média do produto — o aceite do Codex); a caixa de
       OUTRO produto é recusada (`outro_produto`); a que não está em `de`, `mudou`; a etiqueta que já saiu ou foi apagada não vale. A
       posição de origem fica contada pelas caixas que ficam, e a etiqueta deixa de valer (`saiu`: { em, reposicao: { casa } } — a
       caixa acabou: guardar de novo é recusado, como a que saiu na separação).
     · sem `caixa` (a master SEM código, contada antes do v154 — "desce pela quantidade de uma caixa (as peças por caixa), sem o bipe
       da caixa"): sai UMA caixa (as peças por caixa da posição); a posição de caixas com código pede o bipe da caixa (`com_codigo`);
       a que não é master (peça solta: o ➡️ Mover) ou sem as peças por caixa (a 🗃️ pergunta antes), recusada.
     · `para` (a casa): a casa de caixas fechadas (D11 — a caixa vai fechada, pelo ➡️ Mover) e a posição das caixas com código do
       produto recusam. A capacidade física da casa quem confere é quem chama (a rota sabe a planta e as medidas).
     Com o ↩️ Desfazer (as duas posições voltam como estavam, e a caixa volta a valer — o registro de antes) e o 🕘 Histórico (o mover,
     com o motivo e a caixa). Com `envio`: a repetição devolve o de antes (como o ➡️ Mover). (19/12, 10e1) `prioridade` ('vermelha' |
     'amarela': a cor da reposição na hora) vai na linha do histórico — o 📈 resultado conta as 🔴.
     → { ok, de: { endereco, qtd }, para: { endereco, qtd }, pecas, caixa|null, locais, lancamento } | { ok:false, erro, mudou?,
     outro_produto?, com_codigo?, travado?, saiu?, apagada? } */
  const marcaDaReposicao = (de, para, k, cxm) => 'abr:' + de + '>' + para + '|' + k + '|' + (cxm || '');
  function abrirCaixa(o) {
    const de = String((o && o.de) || ''), para = String((o && o.para) || ''), k = chaveSku(o && o.sku);
    if (!de || !para) return { ok: false, erro: 'falta a posição da caixa ou a casa' };
    if (de === para) return { ok: false, erro: 'a caixa e a casa são a mesma posição' };
    const eSku = erroDoSku(o && o.sku); if (eSku) return { ok: false, erro: eSku };
    const cxIn = o.caixa != null && o.caixa !== '' ? o.caixa : null, cxm = cxIn == null ? null : cxmDe(cxIn);
    if (cxIn != null && !cxm) return { ok: false, erro: 'código de caixa inválido (é CXM- e 6 números)' };
    const envio = o.envio != null && o.envio !== '' ? o.envio : null;
    if (envio != null && (typeof envio !== 'string' || !ENVIO_RE.test(envio))) return { ok: false, erro: 'envio inválido' };
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const marca = marcaDaReposicao(de, para, k, cxm);
    const repete = envio ? jaFeito(d, envio, marca) : null;
    if (repete) return repete;
    let reg = null;
    if (cxm) {   /* (a caixa primeiro: a de outro produto é recusada pelo que ela É, esteja onde estiver) */
      reg = d.lpn[cxm] || null;
      if (!reg) return { ok: false, erro: cxm + ' está em branco — não é uma caixa deste produto' };
      if (reg.saiu) return { ok: false, saiu: true, erro: cxm + ' já saiu' + (reg.saiu.reposicao ? ' (foi aberta na casa ' + reg.saiu.reposicao.casa + ')' : ' na separação') + ' — esta etiqueta não vale mais' };
      if (reg.apagada) return { ok: false, apagada: true, erro: cxm + ' ' + porqueApagada(reg) + ' — esta etiqueta não vale mais' };
      if (reg.chave !== k) return { ok: false, outro_produto: true, erro: cxm + ' é de ' + reg.sku + ', não deste produto — bipe a caixa do produto da casa' };
    }
    const origem = d.itens[de] && d.itens[de][k];
    if (!origem) return { ok: false, mudou: true, erro: 'esse produto não está contado em ' + de };
    let q;
    if (cxm) {
      if (!comCodigo(origem) || origem.lpn.indexOf(cxm) < 0) { const at = ondeACaixa(d, cxm); return { ok: false, mudou: true, erro: cxm + (at ? ' está em ' + at.endereco : ' não está em posição nenhuma') + ' — não em ' + de }; }
      q = Number.isInteger(reg.pecas) && reg.pecas > 0 ? reg.pecas : null;
      if (!q) return { ok: false, erro: 'não sei quantas peças ' + cxm + ' tem — chame o suporte' };
      /* (a posição fica contada pelas caixas que ficam: a conta tem que fechar — senão o número de lá já está errado) */
      if (somaDasCaixas(d, origem.lpn.filter((c) => c !== cxm)) !== origem.qtd - q) return { ok: false, erro: 'a contagem das caixas de ' + de + ' não fecha com as peças de cada uma — conte a posição de novo antes' };
    } else {
      if (comCodigo(origem)) return { ok: false, com_codigo: true, erro: 'em ' + de + ' as peças de ' + origem.sku + ' estão nas 📦 caixas com código (' + origem.lpn.join(', ') + ') — bipe a etiqueta da caixa (CXM)' };
      if (origem.master !== true) return { ok: false, erro: 'em ' + de + ' o produto não está em 📦 caixa master fechada — a reposição abre caixa fechada (a peça solta vai pelo ➡️ Mover)' };
      q = porCaixaValida(origem.por_caixa);
      if (!q) return { ok: false, erro: 'não sei quantas peças tem cada caixa master em ' + de + ' — responda na 🗃️ Caixa master pendente antes' };
      if (origem.qtd < q) return { ok: false, mudou: true, erro: 'em ' + de + ' estão contados ' + origem.qtd + ' — não fecha uma caixa de ' + q };
    }
    const dest = d.itens[para] && d.itens[para][k];
    if (dest && comCodigo(dest)) return { ok: false, com_codigo: true, erro: 'em ' + para + ' estão as caixas com código deste produto — a casa recebe as peças soltas' };
    if (dest && dest.master === true) return { ok: false, erro: para + ' é de 📦 caixa master fechada desse produto (a casa de caixas fechadas) — a caixa vai fechada, pelo ➡️ Mover' };
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), quem = texto(o.quem, 60);
    /* (24/12, 6g4e — D22) a reserva com SOLTAS junto das caixas: o que desce é UMA caixa fechada (`forma: 'caixas'` — o levar confere que há
       uma inteira e deixa as soltas onde estão); sem dizer, o levar perguntaria "caixas ou soltas?" a quem só bipou a reposição */
    const lv = levar(d, de, para, k, q, quando, quem, cxm, true, !cxm && FormaItem.soltasDe(origem) ? 'caixas' : undefined);
    if (lv.erro) return Object.assign({ ok: false, erro: lv.erro }, lv.com_codigo ? { com_codigo: true } : {}, lv.mudou ? { mudou: true } : {});
    const { origemAntes, destinoAntes, ja, id, codigo, nome } = lv, tinha = origemAntes.qtd;
    /* (a caixa acabou: sai da posição de origem e a etiqueta não vale mais — o levar das soltas não tira o código) */
    if (cxm && d.itens[de] && d.itens[de][k]) d.itens[de][k].lpn = d.itens[de][k].lpn.filter((c) => c !== cxm);
    const lpnAntes = cxm ? { [cxm]: copia(reg) } : null;
    if (cxm) d.lpn[cxm] = Object.assign({}, reg, { saiu: { em: quando, reposicao: { casa: para } } });
    const motivo = '⬇️ reposição: 📦 caixa ' + (cxm || 'master') + ' aberta na casa';
    const celulas = (a, b) => [{ endereco: de, antes: a, depois: tinha - q }, { endereco: para, antes: b, depois: ja + q }];
    guardarDesfazer(d, contaDe(o, quem), Object.assign({ id, tipo: 'mover', quando, quem, chave: k, sku: codigo, nome, qtd: q, motivo, celulas: celulas(origemAntes, destinoAntes) },
      cxm ? { cxm, lpn: lpnAntes } : {}));
    /* (19/12, passo 10e1 do norte do estoque) a cor da reposição na hora (🔴 vermelha: os pedidos de agora precisavam; 🟡 amarela: a
       casa abaixo do mínimo) vai na linha: o 📈 resultado conta as 🔴 da semana (lib/galpao-resultado) */
    const prioridade = o.prioridade === 'vermelha' || o.prioridade === 'amarela' ? o.prioridade : null;
    const linha = Object.assign({ id, tipo: 'mover', quando, quem, sku: codigo, chave: k, nome, qtd: q, motivo }, cxm ? { cxm } : {}, prioridade ? { prioridade } : {}, { celulas: celulas(tinha, ja) });
    const feito = { de: { endereco: de, qtd: tinha - q }, para: { endereco: para, qtd: ja + q }, pecas: q, caixa: cxm };
    if (envio) guardarEnvio(d, envio, quando, marca, k, Object.assign({}, feito, { lancamento: Object.assign(resumoDoLancamento(linha), { sem_historico: true }) }));
    if (!gravar(d)) return ERRO_GRAVAR;
    const lancamento = registrarLinha(linha);
    if (envio && !lancamento.sem_historico && d.envios[envio]) { delete d.envios[envio].r.lancamento.sem_historico; gravar(d); }
    return Object.assign({ ok: true }, feito, { locais: locaisDe(d, k), lancamento });
  }

  /* (17/12, 8b1d1) a tela pergunta antes de conferir a planta e a reposição de agora: a REPETIÇÃO de uma caixa que JÁ foi aberta (a
     resposta se perdeu) responde o que ela fez — a reposição de agora já não a pede (a casa encheu), e conferir de novo recusaria o que
     foi feito → o resultado de antes | { ok:false, erro } | null (não é repetição) */
  function abrirCaixaJaFeito(o) {
    const envio = o && o.envio;
    if (envio == null || envio === '') return null;
    if (typeof envio !== 'string' || !ENVIO_RE.test(envio)) return { ok: false, erro: 'envio inválido' };
    const d = ler(); if (!d) return ERRO_LER;
    return jaFeito(d, envio, marcaDaReposicao(String(o.de || ''), String(o.para || ''), chaveSku(o.sku), o.caixa == null || o.caixa === '' ? null : cxmDe(o.caixa)));
  }

  /* 03/12 — JUNTAR POSIÇÕES numa só (o nível do porta-palete que virou CHAPA — lib/galpao-planta, acao 'chapa'; o dono:
     "se tiver estoque nos dois apartamentos, o sistema ajusta e entende q vira tudo apartamento 01 naquele nível?"): tudo o
     que está contado em cada posição de `de` (cada produto, a quantidade inteira) vai pra `para`, somando — o miolo do ➡️
     Mover, de uma vez só: junta tudo ou nada (produto travado pela aprovação, destino passando do teto, arquivo que não lê
     ou não grava). Cada produto de cada posição vira uma linha do 🕘 Histórico (o mover, com o `motivo` e quem mudou a
     planta). Não fica pra desfazer — quem volta atrás é o admin, desligando a chapa (o contado fica no 01) — e encerra o
     desfazer guardado do produto, como qualquer lançamento nele. `conferir: true` faz a mesma conta sem gravar nada (a
     rota confere as duas empresas do galpão antes de mexer em qualquer uma).
     → { ok, juntados: [{ sku, chave, de, qtd }], lancamentos } | { ok:false, erro, travado? } */
  function juntar(o) {
    const para = String((o && o.para) || ''), de = Array.isArray(o && o.de) ? o.de.map(String).filter((x) => x && x !== para) : [];
    if (!para || !de.length) return { ok: false, erro: 'falta de onde e pra onde juntar' };
    const d = ler(); if (!d) return ERRO_LER;
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), quem = texto(o.quem, 60), motivo = texto(o.motivo, 40);
    const juntados = [], linhas = [];
    for (const end of de) {
      const lugar = d.itens[end] || {};
      for (const k of Object.keys(lugar)) {
        const origem = lugar[k];
        if (!origem || !(origem.qtd > 0)) continue;
        if (_travas.has(travaDe(k))) return Object.assign({}, TRAVADO, { erro: 'o admin está lançando ' + (origem.sku || k) + ' no Bling agora — espere uns segundos e tente de novo' });
        const lv = levar(d, end, para, k, origem.qtd, quando, quem, undefined, undefined, undefined, true);   /* (GW07: o nível virou chapa — as soltas e as caixas já estão no mesmo lugar: as duas ficam ditas) */
        if (lv.erro) return { ok: false, erro: (origem.sku || k) + ': ' + lv.erro };
        esquecerDesfazer(d, k);
        juntados.push({ sku: lv.codigo, chave: k, de: end, qtd: origem.qtd });
        linhas.push(Object.assign({ id: lv.id, tipo: 'mover', quando, quem, sku: lv.codigo, chave: k, nome: lv.nome, qtd: origem.qtd }, motivo ? { motivo } : {},
          { celulas: [{ endereco: end, antes: origem.qtd, depois: 0 }, { endereco: para, antes: lv.ja, depois: lv.ja + origem.qtd }] }));
      }
    }
    if (o.conferir === true || !juntados.length) return { ok: true, juntados, lancamentos: [] };
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, juntados, lancamentos: linhas.map(registrarLinha) };
  }

  /* o ÚLTIMO lançamento desta pessoa que ainda dá pra desfazer → { ok, ultimo: { id, tipo, quando, sku, nome, celulas:
     [{ endereco, antes, depois }], qtd? } | null } */
  function ultimoDe(quem) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const l = pilha(d, chavePessoa(quem));
    return { ok: true, ultimo: l.length ? resumoDoLancamento(l[l.length - 1]) : null };
  }
  /* 02/12 — TODOS os lançamentos desta pessoa que ainda dá pra desfazer, o mais novo primeiro (a lista do ↩️ Desfazer)
     → { ok, ultimo, lista: [resumo…] } */
  function desfaziveisDe(quem) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const lista = pilha(d, chavePessoa(quem)).slice().reverse().map(resumoDoLancamento);
    return { ok: true, ultimo: lista[0] || null, lista };
  }

  /* DESFAZ um lançamento da pessoa (02/12: qualquer um da lista dela — era só o último): cada posição que ele mexeu volta a ser o que era (o item inteiro de antes — a
     quantidade, quem contou, quando e a referência daquela contagem) e, na contagem, o "contado zero" e os "não está
     aqui" do produto também. `id` (o que a tela mostrou) tem que estar entre os guardados dela: o que já não dá pra desfazer
     (outro lançamento no produto, a aprovação) é recusado com o porquê. → { ok, desfeito, locais, sku, lancamento } */
  function desfazer(o) {
    const quem = texto(o && o.quem, 60), u = chavePessoa(contaDe(o, quem)), id = String((o && o.id) || '');
    if (!u) return { ok: false, erro: 'não sei de quem é o lançamento — entre de novo no checkout' };
    const d = ler(); if (!d) return ERRO_LER;
    const l = pilha(d, u), i = id ? l.findIndex((x) => x.id === id) : -1;
    if (!l.length) return { ok: false, nada: true, erro: 'não tem lançamento seu pra desfazer (outro lançamento no mesmo produto, ou a aprovação do admin, encerram o desfazer)' };
    if (i < 0) return { ok: false, mudou: true, erro: 'esse lançamento já não dá pra desfazer (outro lançamento no mesmo produto, ou a aprovação do admin, encerram o desfazer) — confira a lista do ↩️ Desfazer' };
    const s = l[i];
    const k = s.chave;
    if (_travas.has(travaDe(k))) return TRAVADO;
    /* conferência de segurança: cada posição está com a quantidade que o lançamento deixou (0 = sem o produto) */
    for (const c of s.celulas) {
      const it = d.itens[c.endereco] && d.itens[c.endereco][k];
      if ((it ? it.qtd : 0) !== c.depois) return { ok: false, mudou: true, erro: c.endereco + ' mudou depois do seu lançamento — não dá mais pra desfazer (lance a correção)' };
    }
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString();
    const celulas = [];
    for (const c of s.celulas) {
      celulas.push({ endereco: c.endereco, antes: c.depois, depois: c.antes ? c.antes.qtd : 0 });
      if (c.antes) (d.itens[c.endereco] || (d.itens[c.endereco] = {}))[k] = copia(c.antes);
      else if (d.itens[c.endereco]) delete d.itens[c.endereco][k];
      if (d.itens[c.endereco] && !Object.keys(d.itens[c.endereco]).length) delete d.itens[c.endereco];
    }
    /* (v121, Codex #1184) o lançamento que espalhou o EAN do Bling em todas as posições: desfazer volta a QUANTIDADE, não o EAN de
       antes — o produto segue com o de agora em todas (o que voltou e o "contado zero", abaixo) */
    if (s.ean) for (const c of s.celulas) { const it = c.antes && d.itens[c.endereco] && d.itens[c.endereco][k]; if (it) it.ean = s.ean; }
    if (s.tipo === 'contagem') {
      if (s.zerado) d.zerados[k] = Object.assign(copia(s.zerado), s.ean ? { ean: s.ean } : {}); else delete d.zerados[k];
      if (s.refZero && s.refZero.length) d.refZero[k] = copia(s.refZero); else delete d.refZero[k];
      if ('caixa' in s) { if (s.caixa) d.caixas[k] = copia(s.caixa); else delete d.caixas[k]; }   /* (o desfazer de antes das peças por caixa não tem: fica) */
    }
    if (s.tipo === 'acertar') { if (s.caixa) d.caixas[k] = copia(s.caixa); else delete d.caixas[k]; }   /* (01/01/2027: a última conhecida de antes do acerto) */
    /* (v144) a 📦 caixa com código que o lançamento cadastrou ou corrigiu volta ao conteúdo de antes (a que nasceu nele volta em branco) */
    /* (Codex #2785) desfeito o acerto do nº de caixas: a etiqueta das que tinham ficado diz outro nº de peças, e as que tinham saído voltam a valer */
    const etiquetas = s.tipo === 'acertar' && s.lpn ? { mudaram: Object.keys(s.lpn).filter((c) => d.lpn[c] && !d.lpn[c].apagada), voltaram: Object.keys(s.lpn).filter((c) => d.lpn[c] && d.lpn[c].apagada) } : null;
    if (s.lpn && typeof s.lpn === 'object') for (const c of Object.keys(s.lpn)) { if (s.lpn[c]) d.lpn[c] = copia(s.lpn[c]); else delete d.lpn[c]; }
    l.splice(i, 1);
    if (l.length) d.desfaz[u] = l; else delete d.desfaz[u];
    if (!gravar(d)) return ERRO_GRAVAR;
    const lancamento = registrarLinha({ id: novaRef(quando).id, tipo: 'desfazer', quando, quem, sku: s.sku, chave: k, nome: s.nome || null, celulas,
      desfez: { id: s.id, tipo: s.tipo, quando: s.quando } });
    return Object.assign({ ok: true, desfeito: resumoDoLancamento(s), locais: locaisDe(d, k), sku: s.sku, lancamento }, etiquetas && (etiquetas.mudaram.length || etiquetas.voltaram.length) ? { etiquetas } : {});
  }

  /* a FOTO do Bling que a rota tirou depois de gravar a contagem `id` (saldo no depósito, ou o erro, e a fila de pedidos
     daquela hora). Contagem que já mudou de novo (ou que o admin já aprovou) não leva: aquela foto não vale mais. */
  function referencia(o) {
    const k = chaveSku(o && o.sku), id = String((o && o.id) || '');
    if (!k || !id) return { ok: false, erro: 'falta o produto ou a contagem' };
    const d = ler(); if (!d) return ERRO_LER;
    const b = o.bling == null || o.bling === '' ? NaN : Number(o.bling);
    const valor = { bling: Number.isFinite(b) ? b : null, fila: filaLimpa(o.fila) };
    if (valor.bling == null) valor.erro = texto(o.erro, 200) || 'sem o saldo do Bling';
    else if (texto(o.deposito, 30)) valor.deposito = texto(o.deposito, 30);   /* (12/12) DE QUAL depósito do Bling é o saldo */
    /* (19/12, auditoria A008) e DE QUAL cadastro do Bling (o id): a aprovação só grava a diferença no produto de onde o saldo veio */
    if (valor.bling != null && /^\d+$/.test(String(o.produto_id == null ? '' : o.produto_id))) valor.produto_id = String(o.produto_id);
    let achou = 0;
    const preencher = (r) => { if (r && r.id === id && r.pendente) { delete r.pendente; Object.assign(r, valor); achou++; } };
    for (const end of Object.keys(d.itens)) { const it = d.itens[end][k]; if (it) preencher(it.ref); }
    for (const r of (d.refZero[k] || [])) preencher(r);
    /* a contagem que estava esperando a foto e foi trocada por um lançamento que ainda dá pra desfazer: a foto dela entra
       no que está guardado — se desfizerem, ela volta com a referência (senão voltaria "sem a referência" pra sempre) */
    const naTela = achou;
    for (const u of Object.keys(d.desfaz)) {
      for (const s of pilha(d, u)) {
        if (s.chave !== k) continue;
        for (const c of s.celulas) if (c.antes) preencher(c.antes.ref);
        for (const r of (s.refZero || [])) preencher(r);
      }
    }
    if (!achou) return { ok: true, achou: 0 };
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, achou: naTela };
  }
  /* depois de APROVADO (o Bling ficou com `bling`): toda contagem que compõe o total passa a ter essa referência — a
     diferença volta a 0, e só uma contagem NOVA (com a foto dela) abre diferença de novo. Os "não está aqui" viram um. */
  /* 02/12 — `filtro(endereço)` (opcional): só as contagens de uma CONTA (a área de defeito fica fora do GERAL — ver
     resumo()); os "não está aqui" da outra conta ficam como estão */
  function fixarReferencias(sku, bling, agora, filtro, deposito) {
    const k = chaveSku(sku), b = Number(bling);
    if (!k || !Number.isFinite(b)) return { ok: false, erro: 'falta o produto ou o saldo' };
    const d = ler(); if (!d) return ERRO_LER;
    const vale = valeDo(filtro), valeZ = valeZeroDo(filtro);
    const em = new Date(agora == null ? agoraPadrao() : agora).toISOString();
    const ref = Object.assign({ id: novaRef(em).id, em, bling: b, aprovado: true }, texto(deposito, 30) ? { deposito: texto(deposito, 30) } : {});
    let n = 0;
    for (const end of Object.keys(d.itens)) { if (!vale(end)) continue; const it = d.itens[end][k]; if (it) { it.ref = Object.assign({}, ref); n++; } }
    const zs = d.refZero[k] || [], fora = zs.filter((z) => !valeZ(z, z.endereco)), dentro = zs.filter((z) => valeZ(z, z.endereco));
    const zerado = d.zerados[k] && valeZ(d.zerados[k], d.zerados[k].em) ? d.zerados[k].em
      : filtro && dentro.length ? dentro.reduce((a, z) => (String(z.em) > String(a.em) ? z : a)).endereco : null;
    const novos = !n && zerado ? fora.concat([Object.assign({ endereco: zerado }, ref, contaDo(filtro))]) : fora;
    if (novos.length) d.refZero[k] = novos; else delete d.refZero[k];
    esquecerDesfazer(d, k);   /* aprovado: a contagem de antes não volta (o Bling já ficou com o número aprovado) */
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true };
  }
  /* o lançamento ambíguo que o admin confirmou que ENTROU, com a contagem mexida depois: as fotos de ANTES dele ganham a
     diferença que entrou (as de depois já leram o Bling com ela) */
  function deslocarReferencias(sku, delta, antesDe, filtro) {
    const k = chaveSku(sku), dl = Number(delta), lim = String(antesDe || '');
    if (!k || !Number.isFinite(dl) || !lim) return { ok: false, erro: 'falta o produto, a diferença ou a hora' };
    const d = ler(); if (!d) return ERRO_LER;
    const vale = valeDo(filtro), valeZ = valeZeroDo(filtro);
    const mexer = (r) => { if (refFechada(r) && String(r.em) < lim) r.bling = Number(r.bling) + dl; };
    for (const end of Object.keys(d.itens)) { if (!vale(end)) continue; const it = d.itens[end][k]; if (it) mexer(it.ref); }
    for (const r of (d.refZero[k] || [])) if (valeZ(r, r.endereco)) mexer(r);
    esquecerDesfazer(d, k);   /* as referências guardadas pra desfazer não levaram essa diferença: não voltam */
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true };
  }

  /* o que está contado num endereço → { ok, itens:[{sku, qtd, nome, ean, img, id, contado_em, contado_por}] } */
  /* 15/12 (passo 6b2) — `op.caixas`: o item com caixas com código leva `caixas: [{ codigo, pecas, medida }]` (a de CADA caixa — o
     registro dela; a posição etiquetada não tem a medida própria), como o resumo({ caixas: true }) */
  const comCaixas = (d, it, op) => (op && op.caixas && comCodigo(it) ? Object.assign(it, { caixas: it.lpn.map((c) => Object.assign({ codigo: c }, caixaDoRegistro(d, c))) }) : it);
  function doEndereco(endereco, op) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const lugar = d.itens[String(endereco || '')] || {};
    const itens = Object.keys(lugar).map((k) => comCaixas(d, Object.assign({}, lugar[k]), op))
      .sort((a, b) => String(a.nome || a.sku).localeCompare(String(b.nome || b.sku), 'pt'));
    return { ok: true, itens };
  }
  /* 16/12 (passo 6c, o retrato do espaço) — TODAS as posições com o que tem em cada uma, lidas UMA vez → { ok, posicoes: { endereço:
     [itens] } } (os itens como no doEndereco; com `op.caixas`, as caixas com código com a medida de cada uma). Só as posições com
     algo contado: a que não tem nada aqui NÃO é "vazia" — pode não ter sido contada ainda (o dono, 16/12: "os estoquistas ainda tao
     fazendo inventario") */
  function porPosicao(op) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const posicoes = {};
    for (const e of Object.keys(d.itens || {})) {
      const lugar = d.itens[e] || {}, its = Object.keys(lugar).map((k) => comCaixas(d, Object.assign({}, lugar[k]), op));
      if (its.length) posicoes[e] = its;
    }
    return { ok: true, posicoes };
  }

  /* 05/12 (Codex #1137) — quando cada posição do produto foi CONTADA de verdade pela última vez → { ok, contagens: { endereço:
     ISO } }. O `contado_em` do item muda também no ➡️ Mover e na separação (que não são recontagem): eles guardam a de antes
     em `contagem_em`. A lista de separação usa pra saber se a posição marcada "não tem aqui" foi recontada */
  function contagensDe(sku) {
    const k = chaveSku(sku);
    if (!k) return { ok: false, erro: 'falta o SKU do produto' };
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const r = {};
    for (const end of Object.keys(d.itens)) { const it = d.itens[end][k]; if (it) r[end] = ultimaContagem(it); }
    return { ok: true, contagens: r };
  }
  /* 09/12 (Codex #1210, 3º) — o contagensDe de VÁRIOS produtos, com a contagem lida UMA vez (a onda: como o ondeEstao) → { ok,
     contagens: { chave: { endereço: ISO } } } (a chave de cada SKU pedido; o que não está em lugar nenhum, {}) */
  function contagensDeVarios(skus) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const r = {};
    for (const s of Array.isArray(skus) ? skus : []) { const k = chaveSku(s); if (k) r[k] = {}; }
    for (const end of Object.keys(d.itens)) for (const k of Object.keys(d.itens[end])) { const it = d.itens[end][k]; if (r[k] && it) r[k][end] = ultimaContagem(it); }
    return { ok: true, contagens: r };
  }

  /* 06/12 (Codex #1155) — quando cada posição do produto foi RECONTADA (a contagem de verdade: não a separação nem o ➡️ Mover),
     inclusive a que ficou vazia depois → { ok, recontagens: { endereço: ISO }, desde: ISO | null }. `desde`: desde quando a
     lembrança está inteira (GUARDAR_RECONTAGEM_DIAS; null = nenhuma contagem nesta versão ainda) — o que for de antes, não dá
     pra saber */
  function recontagensDe(sku) {
    const k = chaveSku(sku);
    if (!k) return { ok: false, erro: 'falta o SKU do produto' };
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    return { ok: true, recontagens: Object.assign({}, d.recontado[k]), desde: d.recontado_desde || null };
  }

  /* onde o produto está contado → { ok, sku, codigo, locais:[{endereco, qtd…}], total }
     (`sku` é a chave, em maiúsculas; `codigo` é o SKU como o Bling escreve — o Bling diferencia caixa no código) */
  /* 05/12 (passo 3b) — quantas peças vêm em cada caixa master do produto, a última que uma contagem disse → { ok, sku, por_caixa|null } */
  function caixaDe(sku) {
    const k = chaveSku(sku);
    if (!k) return { ok: false, erro: 'falta o SKU do produto' };
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    return Object.assign({ ok: true, sku: k, por_caixa: (d.caixas[k] && d.caixas[k].n) || null }, d.caixas[k] && d.caixas[k].medida ? { medida: copia(d.caixas[k].medida) } : {});   /* (09/12: e a 📏 da caixa, a última conhecida) */
  }
  /* 15/12 (passo 6a) — o caixaDe de VÁRIOS produtos, com a contagem lida UMA vez (a nota de entrada: a montagem do palete de cada
     produto dela) → { ok, caixas: { SKU: { por_caixa|null, medida? } } } — só os produtos que têm a caixa master conhecida */
  function caixasDe(skus) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const r = {};
    for (const s of Array.isArray(skus) ? skus : []) {
      const k = chaveSku(s), c = k && d.caixas[k];
      if (!c || r[k] || !(c.n || c.medida)) continue;
      r[k] = Object.assign({ por_caixa: c.n || null }, c.medida ? { medida: copia(c.medida) } : {});
    }
    return { ok: true, caixas: r };
  }
  /* 05/12 (passo 3b) — o contado SEM a resposta da caixa master (a contagem de antes da pergunta) → { ok, itens:[{ endereco,
     sku, qtd, contado_em, nome, ean, img, id, por_caixa (a última conhecida do produto) }] } — na ordem do endereço.
     `contado_em` + `qtd` são a VERSÃO do que a lista mostrou: a resposta só vale pra ela (Codex #1146 — contado de novo,
     movido ou separado depois que a lista abriu, a resposta velha não cai no contado novo) */
  function pendentesCaixa() {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const itens = [];
    for (const end of Object.keys(d.itens).sort()) {
      for (const k of Object.keys(d.itens[end])) {
        const it = d.itens[end][k];
        if (!it || !(it.qtd > 0) || 'master' in it) continue;
        itens.push(Object.assign({ endereco: end, sku: it.sku, qtd: it.qtd, contado_em: it.contado_em || null, nome: it.nome || null, ean: it.ean || null, img: it.img || null, id: it.id || null, por_caixa: (d.caixas[k] && d.caixas[k].n) || null }, d.caixas[k] && d.caixas[k].medida ? { medida: copia(d.caixas[k].medida) } : {}));   /* (09/12: e a 📏 da caixa, a última conhecida) */
      }
    }
    return { ok: true, itens };
  }
  /* o item ainda é o que a lista mostrou (`v`: { qtd, contado_em }) e continua sem a resposta → null; senão o porquê (`mudou`) */
  function mudouDesde(it, v, endereco) {
    if (!it || !(it.qtd > 0)) return { ok: false, mudou: true, erro: 'esse produto não está mais contado em ' + endereco + ' — atualize a lista' };
    if ('master' in it) return { ok: false, mudou: true, erro: 'esse produto já foi respondido em ' + endereco + ' — atualize a lista' };
    if (it.qtd !== Number(v && v.qtd) || String(it.contado_em || '') !== String((v && v.contado_em) || '')) return { ok: false, mudou: true, erro: 'esse produto foi contado ou mexido em ' + endereco + ' depois que a lista abriu (agora ' + it.qtd + ') — atualize a lista' };
    return null;
  }
  /* a resposta de UM produto numa posição, sem recontar: `master` true (com `por_caixa`; o total fecha em caixas inteiras) ou
     false, pra versão que a lista mostrou (`qtd`, `contado_em`) → { ok, item } */
  function responderCaixa(o) {
    const endereco = String((o && o.endereco) || ''), k = chaveSku(o && o.sku);
    if (!endereco) return { ok: false, erro: 'falta a posição' };
    const eSku = erroDoSku(o && o.sku); if (eSku) return { ok: false, erro: eSku };
    if (o.master !== true && o.master !== false) return { ok: false, erro: 'falta a resposta: Sim ou Não' };
    const pc = o.master === true ? porCaixaValida(o.por_caixa) : null;
    if (o.master === true && !pc) return { ok: false, erro: 'peças por caixa inválida (número inteiro de 2 a ' + MAX_POR_CAIXA + ')' };
    /* 09/12 (passo 5, v138) — 📏 a medida da caixa master, com o Sim (quem pede é a rota): no item e na última conhecida do produto */
    const med = o.master === true ? medidaValida(o.medida) : null;
    if (o.master === true && o.medida != null && !med) return { ok: false, erro: 'medida da caixa master inválida (largura × altura × profundidade, em cm, de 0,1 a ' + MAX_MEDIDA_CM + ')' };
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const it = d.itens[endereco] && d.itens[endereco][k];
    const mudou = mudouDesde(it, o, endereco); if (mudou) return mudou;
    if (pc && it.qtd % pc) return { ok: false, erro: it.qtd + ' peças não fecham caixas de ' + pc + ' (' + Math.floor(it.qtd / pc) + ' caixa(s) e ' + (it.qtd % pc) + ' a mais) — confira as caixas, ou reconte a posição' };
    it.master = o.master;
    if (med) it.medida = med;
    if (pc) {
      it.por_caixa = pc;
      d.caixas[k] = Object.assign({}, d.caixas[k], { n: pc }, med ? { medida: med } : {}, { em: new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), quem: texto(o.quem, 60) });
      /* (Codex #1146) o ↩️ Desfazer guardado deste produto devolve a última conhecida de ANTES dele — com esta resposta
         depois, ele passa a devolver esta: desfazer uma contagem não apaga as peças por caixa que alguém respondeu depois */
      for (const u of Object.keys(d.desfaz)) for (const g of pilha(d, u)) if (g.chave === k && 'caixa' in g) g.caixa = copia(d.caixas[k]);
    }
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, item: Object.assign({ endereco }, it) };
  }
  /* "nada aqui é caixa master": Não pros produtos que a lista mostrou na posição (`itens`: [{ sku, qtd, contado_em }]) e que
     continuam como ela mostrou → { ok, respondidos, mudaram } — os que mudaram (ou entraram depois) ficam como estão; um travado
     segura todos */
  function responderPosicao(o) {
    const endereco = String((o && o.endereco) || '');
    if (!endereco) return { ok: false, erro: 'falta a posição' };
    const lista = o && Array.isArray(o.itens) ? o.itens : null;
    if (!lista || !lista.length || lista.length > MAX_LISTA_POSICAO) return { ok: false, erro: 'falta a lista dos produtos da posição' };
    const ks = [];
    for (const v of lista) {
      const eSku = erroDoSku(v && v.sku); if (eSku) return { ok: false, erro: eSku };
      ks.push(chaveSku(v.sku));
    }
    if (ks.some((k) => _travas.has(travaDe(k)))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const lugar = d.itens[endereco] || {};
    const vale = ks.filter((k, i) => !mudouDesde(lugar[k], lista[i], endereco));
    const mudaram = ks.length - vale.length;
    if (!vale.length) return { ok: true, respondidos: 0, mudaram };
    for (const k of vale) lugar[k].master = false;
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, respondidos: vale.length, mudaram };
  }

  /* ── 10/12 (WMS v145) — 📏 A CAIXA MASTER SEM MEDIDA, pro dia sem tarefa. O dono: "as q já contaram deixa pra lá. Vc pode
     deixar uma atividade por fazer disso, pra um dia q o estoquista não tenha mais tarefa por fazer. Aí pega o palete, as cxs
     master e etiqueta e mede elas, as q não tiverem tal informação". A medida ficou obrigatória com o Sim em 09/12 (v138): o
     que foi contado como caixa master antes disso ficou sem ela (e o de antes de 05/12, sem as peças por caixa). A lista é essa
     — a caixa master SEM código (a com código tem a medida dela), com quantidade — e a pessoa completa sem recontar. ── */
  const semMedida = (it) => !!(it && it.qtd > 0 && it.master === true && !comCodigo(it) && (!medidaValida(it.medida) || !porCaixaValida(it.por_caixa)));
  /* 11/12 (v153) — a caixa master contada SEM código (o dono: "Sempre q tiver cxa master etiquetar. De tamanho igual ou não"): o
     🏷️ Etiquetar do 📍 Mapeamento e a tarefa 🟢 do estoquista */
  const semCodigo = (it) => !!(it && it.qtd > 0 && it.master === true && !comCodigo(it));
  /* → { ok, itens:[{ endereco, sku, qtd, contado_em, nome, ean, img, id, por_caixa (a desta posição, ou a última conhecida do
     produto), medida (a última conhecida), falta: ['medida'|'por_caixa'] }] } — na ordem do endereço. `qual`: a sem medida (o
     📏 Medir), ou toda caixa master sem código (v153) */
  function caixasSemMedida(qual) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const itens = [], vale = qual === 'sem_codigo' ? semCodigo : semMedida;
    for (const end of Object.keys(d.itens).sort()) {
      for (const k of Object.keys(d.itens[end])) {
        const it = d.itens[end][k];
        if (!vale(it)) continue;
        if (qual === 'sem_codigo' && FormaItem.soltasDe(it)) continue;   /* (23/12, 6g4b — D22: a posição com soltas junto das caixas não ganha código — não entra na lista do 🏷️ Etiquetar) */
        const falta = [].concat(medidaValida(it.medida) ? [] : ['medida'], porCaixaValida(it.por_caixa) ? [] : ['por_caixa']);
        const conhecida = d.caixas[k] && d.caixas[k].medida ? d.caixas[k].medida : null;
        itens.push(Object.assign({ endereco: end, sku: it.sku, qtd: it.qtd, contado_em: it.contado_em || null, nome: it.nome || null, ean: it.ean || null, img: it.img || null, id: it.id || null,
          por_caixa: porCaixaValida(it.por_caixa) || (d.caixas[k] && d.caixas[k].n) || null, falta }, medidaValida(it.medida) ? { medida: copia(it.medida) } : conhecida ? { medida: copia(conhecida) } : {}));
      }
    }
    return { ok: true, itens };
  }
  const caixasSemCodigo = () => caixasSemMedida('sem_codigo');
  /* 11/12 (WMS v155) — 🏷️ as peças SEM ETIQUETA EAN (a marca da contagem — definir): a tarefa 🟢 do estoquista → { ok, itens:[{ endereco,
     sku, qtd, nome, desde, por }] } — na ordem do endereço */
  function semEtiquetaEan() {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const itens = [];
    for (const end of Object.keys(d.itens).sort()) {
      for (const k of Object.keys(d.itens[end])) {
        const it = d.itens[end][k];
        if (it && it.qtd > 0 && it.sem_ean) itens.push(Object.assign({ endereco: end, sku: it.sku, qtd: it.qtd, nome: it.nome || null, desde: it.sem_ean.em || null, por: it.sem_ean.por || null }, Array.isArray(it.sem_ean.de) && it.sem_ean.de.length ? { de: copia(it.sem_ean.de) } : {}));
      }
    }
    return { ok: true, itens };
  }
  /* ✅ ETIQUETEI: as peças de UM produto numa posição ganharam a etiqueta EAN — a marca sai, sem recontar. `desde` e `contado_em`: a
     marca e o item que a tela mostrou (Codex #1235: a recontagem marcada guarda a data da marca, então só ela não acusa a contagem
     nova — 15 peças sem etiqueta onde a tela viu 10; o item mexido depois: 409 `mudou`, e a pessoa confere de novo)
     → { ok, item } | { ok, ja_estava, item } | { ok:false, erro, mudou? travado? } */
  function etiquetouEan(o) {
    const endereco = String((o && o.endereco) || ''), k = chaveSku(o && o.sku);
    if (!endereco) return { ok: false, erro: 'falta a posição' };
    const eSku = erroDoSku(o && o.sku); if (eSku) return { ok: false, erro: eSku };
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const it = d.itens[endereco] && d.itens[endereco][k];
    if (!it || !(it.qtd > 0)) return { ok: false, mudou: true, erro: 'esse produto não está mais contado em ' + endereco + ' — atualize a tela' };
    if (!it.sem_ean) return { ok: true, ja_estava: true, item: Object.assign({ endereco }, it) };
    if (o.desde != null && String(o.desde) !== String(it.sem_ean.em || '')) return { ok: false, mudou: true, erro: 'esse produto foi marcado sem etiqueta de novo em ' + endereco + ' — atualize a tela' };
    if (o.contado_em != null && String(o.contado_em) !== String(it.contado_em || '')) return { ok: false, mudou: true, erro: 'esse produto foi contado ou mexido em ' + endereco + ' depois que a tela abriu (agora ' + it.qtd + ') — confira e toque de novo' };
    delete it.sem_ean;
    /* (Codex #1235) a etiqueta colada não sai num ↩️ Desfazer: o que ficou guardado pra desfazer deste produto, nesta posição, volta sem
       a marca (desfazer a contagem volta a QUANTIDADE — as peças continuam etiquetadas) */
    for (const u of Object.keys(d.desfaz)) for (const g of pilha(d, u)) if (g.chave === k) for (const c of g.celulas) if (c && c.endereco === endereco && c.antes && c.antes.sem_ean) delete c.antes.sem_ean;
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, item: Object.assign({ endereco }, it) };
  }
  /* completa a caixa master de UM produto numa posição, sem recontar: as peças por caixa (o total fecha em caixas inteiras) e a
     medida, pra versão que a lista mostrou (`qtd`, `contado_em`) → { ok, item } | { ok:false, erro, mudou? travado? } */
  function medirCaixa(o) {
    const endereco = String((o && o.endereco) || ''), k = chaveSku(o && o.sku);
    if (!endereco) return { ok: false, erro: 'falta a posição' };
    const eSku = erroDoSku(o && o.sku); if (eSku) return { ok: false, erro: eSku };
    const pc = porCaixaValida(o.por_caixa);
    if (!pc) return { ok: false, erro: 'peças por caixa inválida (número inteiro de 2 a ' + MAX_POR_CAIXA + ')' };
    const med = medidaValida(o.medida);
    if (!med) return { ok: false, falta_medida: true, erro: 'a medida da caixa master: largura × altura × profundidade, em cm (de 0,1 a ' + MAX_MEDIDA_CM + ')' };
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const it = d.itens[endereco] && d.itens[endereco][k];
    if (!semMedida(it)) return { ok: false, mudou: true, erro: !it || !(it.qtd > 0) ? 'esse produto não está mais contado em ' + endereco + ' — atualize a lista' : 'essa caixa master já foi medida (ou mudou) em ' + endereco + ' — atualize a lista' };
    if (it.qtd !== Number(o.qtd) || String(it.contado_em || '') !== String(o.contado_em || '')) return { ok: false, mudou: true, erro: 'esse produto foi contado ou mexido em ' + endereco + ' depois que a lista abriu (agora ' + it.qtd + ') — atualize a lista' };
    /* (23/12, 6g4b — D22) a posição com soltas junto das caixas: as caixas são as de (qtd − soltas) — o total não fecha, e não é erro */
    const sM = FormaItem.soltasDe(it);
    if (sM) { if ((it.qtd - sM) % pc) return { ok: false, erro: it.qtd + ' peças menos as ' + sM + ' soltas não fecham caixas de ' + pc + ' — confira as caixas, ou reconte a posição' }; }
    else
    if (it.qtd % pc) return { ok: false, erro: it.qtd + ' peças não fecham caixas de ' + pc + ' (' + Math.floor(it.qtd / pc) + ' caixa(s) e ' + (it.qtd % pc) + ' a mais) — confira as caixas, ou reconte a posição' };
    it.por_caixa = pc; it.medida = med;
    d.caixas[k] = Object.assign({}, d.caixas[k], { n: pc, medida: med, em: new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), quem: texto(o.quem, 60) });
    /* (como no responderCaixa — Codex #1146) o ↩️ Desfazer guardado deste produto passa a devolver esta última conhecida */
    for (const u of Object.keys(d.desfaz)) for (const g of pilha(d, u)) if (g.chave === k && 'caixa' in g) g.caixa = copia(d.caixas[k]);
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, item: Object.assign({ endereco }, it) };
  }
  /* 01/01/2027 — 📦 QUANTAS CAIXAS SÃO DE VERDADE: o nº de caixas fechadas de UM produto numa posição, sem recontar (lib/galpao-caixas-conferir: o "10" do pacote
     virou "10 peças por caixa", e 200 pacotes viraram 20 caixas onde há 1). O total de peças NÃO muda, nem a hora e quem contou, nem a referência do Bling (como no
     etiquetarSemContar): muda quantas caixas são, as peças de cada uma (todas iguais) e a 📏.
       { endereco, sku, qtd, contado_em, tinha, caixas, medida, quem, conta?, agora } — `qtd`, `contado_em` e `tinha` (o nº de caixas): o que a tela mostrou
     As com código: ficam as `caixas` primeiras; as outras etiquetas não valem mais (`apagada`, com `acerto`). Mais caixas do que as etiquetas que existem: não é
     aqui (a caixa nova nasce no 🏷️ Etiquetar). Com o ↩️ Desfazer e o 🕘 Histórico
     → { ok, item, caixas, por_caixa, ficaram: [CXM], sairam: [CXM], lancamento } | { ok:false, erro, mudou? travado? } */
  function acertarCaixas(o) {
    const endereco = String((o && o.endereco) || ''), k = chaveSku(o && o.sku);
    if (!endereco) return { ok: false, erro: 'falta a posição' };
    const eSku = erroDoSku(o && o.sku); if (eSku) return { ok: false, erro: eSku };
    const n = Number(o.caixas);
    if (!Number.isInteger(n) || n < 1 || n > MAX_POR_CAIXA) return { ok: false, erro: 'quantas caixas fechadas são? (número inteiro, pelo menos 1)' };
    const med = medidaValida(o.medida);
    if (!med) return { ok: false, falta_medida: true, erro: 'a medida da caixa master: largura × altura × profundidade, em cm (de 0,1 a ' + MAX_MEDIDA_CM + ')' };
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const it = d.itens[endereco] && d.itens[endereco][k], cod = comCodigo(it);
    if (!it || !(it.qtd > 0) || (it.master !== true && !cod)) return { ok: false, mudou: true, erro: 'esse produto não está mais em caixa fechada em ' + endereco + ' — atualize a tela' };
    const soltas = cod ? 0 : FormaItem.soltasDe(it), pecas = it.qtd - soltas, eram = cod ? it.lpn.length : porCaixaValida(it.por_caixa) ? pecas / it.por_caixa : null;
    if (it.qtd !== Number(o.qtd) || String(it.contado_em || '') !== String(o.contado_em || '') || eram !== Number(o.tinha)) return { ok: false, mudou: true, erro: 'esse produto foi contado ou mexido em ' + endereco + ' depois que a tela abriu (agora ' + it.qtd + ' peças) — atualize a tela' };
    const pc = pecas / n;
    if (!Number.isInteger(pc)) return { ok: false, erro: pecas + ' peças não fecham ' + n + ' caixas iguais — confira quantas são; se cada caixa tem um número de peças, conte a posição de novo' };
    if (!porCaixaValida(pc)) return { ok: false, erro: n + ' caixas pra ' + pecas + ' peças dá ' + pc + ' por caixa — caixa fechada tem de 2 a ' + MAX_POR_CAIXA + ' peças' };
    if (cod && n > it.lpn.length) return { ok: false, erro: 'aqui há ' + it.lpn.length + ' etiqueta(s) de caixa deste produto, e você disse ' + n + ' caixas — conte a posição de novo e etiquete as caixas' };
    const quem = texto(o.quem, 60), quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), antes = copia(it), lpnAntes = {}, caixaAntes = d.caixas[k] ? copia(d.caixas[k]) : null;
    const ordem = cod ? it.lpn.slice().sort() : [], ficaram = ordem.slice(0, n), sairam = ordem.slice(n);
    for (const c of ordem) lpnAntes[c] = copia(d.lpn[c]);
    for (const c of ficaram) d.lpn[c] = Object.assign({}, d.lpn[c], { pecas: pc, medida: copia(med) });
    for (const c of sairam) d.lpn[c] = Object.assign({}, d.lpn[c], { apagada: { em: quando, quem, acerto: true } });
    if (cod) it.lpn = ficaram; else { it.por_caixa = pc; it.medida = copia(med); }
    d.caixas[k] = Object.assign({}, d.caixas[k], { n: pc, medida: copia(med), em: quando, quem });
    const id = novaRef(quando).id, nome = it.nome || null;
    guardarDesfazer(d, contaDe(o, quem), { id, tipo: 'acertar', quando, quem, chave: k, sku: it.sku, nome, qtd: n, eram, celulas: [{ endereco, antes, depois: it.qtd }], lpn: lpnAntes, caixa: caixaAntes });
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, item: Object.assign({ endereco }, it), caixas: n, por_caixa: pc, ficaram, sairam,
      lancamento: registrarLinha({ id, tipo: 'acertar', quando, quem, sku: it.sku, chave: k, nome, qtd: n, eram, celulas: [{ endereco, antes: it.qtd, depois: it.qtd }] }) };
  }
  function ondeEsta(sku) {
    const k = chaveSku(sku);
    if (!k) return { ok: false, erro: 'falta o SKU do produto' };
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const locais = locaisDe(d, k);
    /* (12/12: o que zerou em todos os lugares também diz o código como o Bling escreve — o do último "não tem aqui": a localização
       "SEM ESTOQUE" vai pro produto certo — o ?codigo= do Bling distingue maiúscula; e diz `zerado`: o WMS contou e não tem —
       sem lugar e sem ele, o WMS nunca contou o produto (Codex #1275)) */
    return Object.assign({ ok: true, sku: k, codigo: codigoJa(d, k) || (d.zerados[k] && d.zerados[k].sku) || null, locais, total: locais.reduce((s, l) => s + l.qtd, 0) },
      !locais.length && d.zerados[k] ? { zerado: true } : {});
  }

  /* 06/12 (Codex #1148) — onde estão VÁRIOS produtos, com a contagem lida UMA vez: o ondeEsta de cada um relê e analisa o
     arquivo inteiro — mil SKUs eram mil leituras, com o Node parado no meio → { ok, locais: { chave: [{ endereco, qtd, … }] } }
     (a chave de cada SKU pedido; o que não está em lugar nenhum, []) */
  function ondeEstao(skus) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const r = {};
    for (const s of Array.isArray(skus) ? skus : []) { const k = chaveSku(s); if (k) r[k] = []; }
    for (const end of Object.keys(d.itens)) for (const k of Object.keys(d.itens[end])) { const it = d.itens[end][k]; if (r[k] && it && it.qtd > 0) r[k].push(localDe(end, it, d)); }
    for (const k of Object.keys(r)) r[k].sort(porEndereco);
    return { ok: true, locais: r };
  }

  /* por produto, a soma de todos os endereços (a base da aprovação do admin).
     02/12 — A CONTA (`filtro(endereço)`, opcional): só os endereços dela entram — o que é contado na ÁREA DE DEFEITO
     (lib/galpao-planta › ehDefeito) não é estoque bom e fica fora da conta do GERAL. Com o filtro, o produto que não tem
     nada contado na conta mas tem "não está aqui" nela (levou pra área de defeito e zerou onde estava) entra com 0 —
     senão sumia da conta, e o saldo dela ficava com o que saiu. Sem filtro, tudo como sempre foi.
     12/12 — `op.caixas`: cada lugar leva também a 📦 caixa master dele (master, por_caixa, a 📏 medida) e as caixas com código
     (as peças e a 📏 de cada uma) — o 🗺️ Mapa mede o volume do que está na posição pela caixa (lib/galpao-catalogo ›
     volumeNaPosicao). Sem `op`, como sempre foi */
  function resumo(filtro, op) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const vale = valeDo(filtro), valeZ = valeZeroDo(filtro);
    const m = {};
    /* contado ZERO: entra com total 0 e sem lugar (o último "0" diz onde e quem) */
    for (const k of Object.keys(d.zerados)) {
      const z = d.zerados[k];
      if (!valeZ(z, z.em)) continue;
      m[k] = { sku: z.sku, nome: z.nome, ean: z.ean, img: z.img, id: z.id, total: 0, locais: [], ultimo_em: z.contado_em, zerado: { em: z.em, por: z.contado_por }, refs: [] };
    }
    for (const end of Object.keys(d.itens)) for (const k of Object.keys(d.itens[end])) {
      const it = d.itens[end][k]; if (!(it.qtd > 0) || !vale(end)) continue;
      const r = m[k] || (m[k] = { sku: it.sku, nome: it.nome, ean: it.ean, img: it.img, id: it.id, total: 0, locais: [], ultimo_em: null, refs: [] });
      r.total += it.qtd; r.locais.push(Object.assign({ endereco: end, qtd: it.qtd, contado_em: it.contado_em, contado_por: it.contado_por }, it.acima ? { acima: it.acima } : {},
        op && op.caixas ? Object.assign(marcaPraFora(it), comCodigo(it) ? { caixas: it.lpn.map((c) => caixaDoRegistro(d, c)) } : {}) : {}));
      if (!r.ultimo_em || it.contado_em > r.ultimo_em) r.ultimo_em = it.contado_em;
      for (const c of ['nome', 'ean', 'img', 'id']) if (!r[c] && it[c]) r[c] = it[c];
      /* `refs`: a referência de cada contagem que compõe o total (e dos "não está aqui"); sem = contada antes dela */
      r.refs.push(Object.assign({ endereco: end }, it.ref || { sem: true }));
    }
    for (const k of Object.keys(m)) for (const z of (d.refZero[k] || [])) if (valeZ(z, z.endereco)) m[k].refs.push(Object.assign({ zero: true }, z));
    if (filtro) for (const k of Object.keys(d.refZero)) {
      if (m[k]) continue;
      const zs = (d.refZero[k] || []).filter((z) => valeZ(z, z.endereco));
      if (!zs.length) continue;
      const ult = zs.reduce((a, z) => (String(z.em) > String(a.em) ? z : a));
      let it = d.zerados[k] || null;
      for (const end of Object.keys(d.itens)) if (!it && d.itens[end][k]) it = d.itens[end][k];
      it = it || {};
      m[k] = { sku: it.sku || k, nome: it.nome, ean: it.ean, img: it.img, id: it.id, total: 0, locais: [], ultimo_em: ult.em, zerado: { em: ult.endereco, por: null }, refs: zs.map((z) => Object.assign({ zero: true }, z)) };
    }
    return { ok: true, produtos: Object.keys(m).sort().map((k) => Object.assign(m[k], { chave: k })) };
  }

  /* o HISTÓRICO dos lançamentos, o mais novo primeiro → { ok, linhas, mais } (o.limite, o.pular, o.filtro — as palavras
     procuradas no SKU, no nome, na posição e em quem lançou). O que foi lançado antes de o histórico existir (o registro
     curto que ficava aqui) entra atrás de tudo, marcado `antigo`, com o nome do produto de hoje */
  function historico(o) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    /* o registro curto não guardava o nome do produto (nem o SKU como o Bling escreve): vêm do que está contado hoje —
       quando o produto ainda está em algum lugar, ou ficou como "contado zero" */
    const hoje = {};
    for (const end of Object.keys(d.itens)) for (const k of Object.keys(d.itens[end])) {
      const it = d.itens[end][k];
      if (!hoje[k]) hoje[k] = { sku: it.sku, nome: it.nome || null }; else if (!hoje[k].nome && it.nome) hoje[k].nome = it.nome;
    }
    for (const k of Object.keys(d.zerados)) if (!hoje[k]) hoje[k] = { sku: d.zerados[k].sku, nome: d.zerados[k].nome || null };
    const antigas = d.mov.map(linhaAntiga).filter(Boolean).map((l) => (hoje[l.chave] ? Object.assign(l, { sku: hoje[l.chave].sku || l.sku, nome: hoje[l.chave].nome }) : l));
    const r = hist.ler(Object.assign({}, o, { antigas }, o && o.sku ? { sku: skuDeHoje(o.sku), codigoDeHoje: skuDeHoje } : {}));   /* (30/12: o histórico do produto traz o de quando ele tinha outro código) */
    if (!r.ok) return r;
    return { ok: true, linhas: r.linhas.map((l) => Object.assign(resumoDoLancamento(l), l.desfez ? { desfez: l.desfez } : {}, l.antigo ? { antigo: true } : {},
      { celulas: l.celulas.map((c) => ({ endereco: c.endereco, antes: c.antes == null ? null : Number(c.antes), depois: c.depois == null ? null : Number(c.depois) })) })), mais: r.mais };
  }

  /* 13/12 (📊 Relatórios) — os lançamentos de certos tipos de uma data pra cá, como estão no histórico desta empresa
     (lib/galpao-historico › varrer): { tipos, desde } → { ok, linhas, inteiro, antiga } | { ok:false, erro } */
  function lancamentosDesde(o) {
    return hist.varrer(Object.assign({}, o, { codigoDeHoje: skuDeHoje }));   /* (30/12: a saída com o código velho é do mesmo produto) */
  }

  /* ── 10/12 (WMS v144) — 📦 A CAIXA COM CÓDIGO (o cabeçalho; lib/galpao-lpn gera os códigos) ── */
  /* onde a caixa está (o item da posição que tem o código dela) → { endereco, chave, item } | null */
  function ondeACaixa(d, cxm) {
    for (const end of Object.keys(d.itens)) for (const k of Object.keys(d.itens[end])) { const it = d.itens[end][k]; if (comCodigo(it) && it.lpn.indexOf(cxm) >= 0) return { endereco: end, chave: k, item: it }; }
    return null;
  }
  /* a soma das peças das caixas `lpn` (`troca`: o conteúdo novo de alguma) → número | null (caixa sem conteúdo: não dá pra somar) */
  function somaDasCaixas(d, lpn, troca) {
    let s = 0;
    for (const c of lpn) { const x = (troca && troca[c]) || d.lpn[c]; if (!x || !Number.isInteger(x.pecas)) return null; s += x.pecas; }
    return s;
  }
  /* a caixa como vai pra fora: o conteúdo, onde está e as outras caixas com código do produto ali */
  function caixaComo(d, cxm) {
    const c = d.lpn[cxm], onde = ondeACaixa(d, cxm);
    if (!c) return { codigo: cxm, em_branco: true, endereco: onde ? onde.endereco : null };
    const it = onde ? onde.item : null, dados = dadosDoProduto(d, c.chave, null, it || d.zerados[c.chave]);
    return Object.assign({ codigo: cxm, sku: c.sku, chave: c.chave, pecas: c.pecas, medida: copia(c.medida), em: c.em || null, quem: c.quem || null, endereco: onde ? onde.endereco : null },
      c.saiu ? { saiu: copia(c.saiu) } : {},   /* (v146: saiu na separação — a etiqueta não vale mais) */
      c.apagada ? { apagada: copia(c.apagada) } : {},   /* (v148: o admin apagou — a etiqueta não vale mais) */
      { nome: dados.nome || c.nome || null, ean: dados.ean || null, img: dados.img || null, id: dados.id || null },
      it ? { junto: it.lpn.filter((x) => x !== cxm), na_posicao: it.qtd } : {});
  }
  /* o que se sabe da caixa → { ok, caixa: { codigo, em_branco } | { codigo, sku, chave, pecas, medida, nome, ean, img, endereco|null,
     junto?, na_posicao? } } */
  function verCaixa(codigo) {
    const cxm = cxmDe(codigo);
    if (!cxm) return { ok: false, erro: 'código de caixa inválido (é CXM- e 6 números)' };
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    return { ok: true, caixa: caixaComo(d, cxm) };
  }
  /* GUARDAR a caixa `caixa` na posição `endereco` (o estoquista bipou a caixa e depois a posição):
     · em branco: com o `conteudo` ({ sku, pecas, medida } — o produto, as peças dentro e a medida, obrigatórios) ela nasce;
     · em lugar nenhum: é a CONTAGEM da posição pelas caixas (as que já estavam + esta) — a foto do Bling, o ↩️ Desfazer. A posição
       com o produto contado SEM código: só com `substituir` (a pessoa confirmou que ali ficam só as caixas com código — o número
       de antes sai); sem ele, `sem_codigo: { qtd }`;
     · em outra posição: o ➡️ Mover da caixa (a referência vai junto; mover não é contar);
     · já nesta posição: nada muda (`ja_estava`) — ou, com o conteúdo diferente (as peças ou a medida corrigidas), a contagem da
       posição de novo. Trocar o PRODUTO de uma caixa que está numa posição, não: ela sai de lá antes (tirarCaixa).
     `de`: onde a tela viu a caixa ('' = em lugar nenhum) — mudou de lá, `mudou` (quem chama conferiu a posse dessas posições).
     → o do definir/mover, + `caixa` (como ficou) e `movida` | { ok:true, ja_estava, caixa } | { ok:false, erro, em_branco? sem_codigo?
     com_codigo? mudou? travado? falta_medida? } */
  function guardarCaixa(o) {
    const cxm = cxmDe(o && o.caixa), endereco = String((o && o.endereco) || '');
    if (!cxm) return { ok: false, erro: 'código de caixa inválido (é CXM- e 6 números)' };
    if (!endereco) return { ok: false, erro: 'falta a posição' };
    let novo = null;
    if (o.conteudo != null) {
      const c = o.conteudo && typeof o.conteudo === 'object' ? o.conteudo : {};
      const eSku = erroDoSku(c.sku); if (eSku) return { ok: false, erro: eSku };
      const pecas = porCaixaValida(c.pecas);
      if (!pecas) return { ok: false, erro: 'peças na caixa inválida (número inteiro de 2 a ' + MAX_POR_CAIXA + ')' };
      const medida = medidaValida(c.medida);
      if (!medida) return { ok: false, falta_medida: true, erro: 'a medida da caixa: largura × altura × profundidade, em cm (de 0,1 a ' + MAX_MEDIDA_CM + ')' };
      novo = { chave: chaveSku(c.sku), sku: String(c.sku).trim(), pecas, medida };
    }
    const d = ler(); if (!d) return ERRO_LER;
    const reg = d.lpn[cxm] || null, atual = ondeACaixa(d, cxm), onde = atual ? atual.endereco : '';
    if (o.de !== undefined && String(o.de == null ? '' : o.de) !== onde) return { ok: false, mudou: true, erro: cxm + (onde ? ' está em ' + onde : ' não está em posição nenhuma') + ' — atualize a tela (alguém mexeu nela)' };
    if (!reg && !novo) return { ok: false, em_branco: true, erro: cxm + ' está em branco — diga o produto, as peças e a medida dela' };
    /* (v146) a caixa que saiu na separação (inteira, ou aberta): a etiqueta não vale pra outra caixa — cola uma nova */
    if (reg && reg.saiu) return { ok: false, saiu: true, erro: cxm + (reg.saiu.reposicao ? ' foi aberta na casa ' + reg.saiu.reposicao.casa + ' (⬇️ reposição)' : ' saiu na separação' + (reg.saiu.aberta ? ' (foi aberta)' : '')) + ' — esta etiqueta não vale mais: cole uma etiqueta nova na caixa' };   /* (17/12, 8b1c: a aberta na casa) */
    if (reg && reg.apagada) return { ok: false, apagada: true, erro: cxm + ' ' + porqueApagada(reg) + ' — esta etiqueta não vale mais: cole uma etiqueta nova na caixa' };   /* (v148) */
    if (reg && novo && novo.chave !== reg.chave && atual) return { ok: false, erro: cxm + ' está em ' + onde + ' com ' + reg.sku + ' — pra trocar o produto da caixa, tire ela de lá antes (🗑️)' };
    const k = novo ? novo.chave : reg.chave;
    if (_travas.has(travaDe(k))) return TRAVADO;
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), quem = texto(o.quem, 60);
    const muda = !!novo && (!reg || reg.chave !== novo.chave || reg.pecas !== novo.pecas || !mesmaMedida(reg.medida, novo.medida));
    /* (o SKU como o Bling escreve, o que já está em alguma posição do produto) */
    const nomeP = texto(o.produto && o.produto.nome, 200) || (reg && reg.chave === k ? reg.nome : null);
    const cont = muda ? Object.assign({}, novo, { sku: codigoJa(d, k) || novo.sku, em: quando, quem }, nomeP ? { nome: nomeP } : {}) : reg;
    const registro = muda ? { [cxm]: cont } : null;
    /* 11/12 (v151) — `juntas` [{ caixa, conteudo, sem_codigo? }]: outras caixas EM BRANCO que entram na MESMA posição, na MESMA
       contagem: as iguais de um cadastro só ("quantas caixas assim") e as que estavam ali SEM código (`sem_codigo`: o dono — "toda
       caixa master na verdade tinha q ter uma etiqueta"; a posição não mistura as duas contas, então as de antes ganham código junto).
       Só com a caixa nova (em branco, em lugar nenhum) e do mesmo produto; as sem código fecham EXATAMENTE com o que a posição tinha
       contado sem código (não fechando, a contagem de lá está errada: recusa, nada muda) */
    /* 11/12 (v153) — `sem_codigo` (só pela rota da caixa nova): a caixa PRINCIPAL também é uma das que estavam aqui sem código — o
       🏷️ Etiquetar (todas ganham código, nenhuma caixa chega): entra na conta das sem código, como as juntas */
    const juntas = Array.isArray(o.juntas) ? o.juntas : [], regJuntas = {}, principalSemCodigo = o.sem_codigo === true;
    let semCodJuntas = 0;
    if (juntas.length || principalSemCodigo) {
      if (reg || atual || !novo) return { ok: false, erro: 'as caixas juntas entram só com uma caixa nova' };
      if (principalSemCodigo) semCodJuntas += novo.pecas;
      if (juntas.length > MAX_JUNTAS) return { ok: false, erro: 'caixas demais de uma vez (até ' + (MAX_JUNTAS + 1) + ')' };
      for (const j of juntas) {
        const cj = cxmDe(j && j.caixa), cc = j && j.conteudo && typeof j.conteudo === 'object' ? j.conteudo : {};
        if (!cj || cj === cxm || regJuntas[cj]) return { ok: false, erro: 'código de caixa inválido ou repetido entre as caixas' };
        if (d.lpn[cj]) return { ok: false, erro: cj + ' já foi cadastrada — não é uma caixa nova' };
        if (chaveSku(cc.sku) !== k) return { ok: false, erro: 'as caixas cadastradas juntas são do mesmo produto' };
        const pj = porCaixaValida(cc.pecas);
        if (!pj) return { ok: false, erro: 'peças na caixa inválida (número inteiro de 2 a ' + MAX_POR_CAIXA + ')' };
        const mj = medidaValida(cc.medida);
        if (!mj) return { ok: false, falta_medida: true, erro: 'a medida da caixa: largura × altura × profundidade, em cm (de 0,1 a ' + MAX_MEDIDA_CM + ')' };
        regJuntas[cj] = Object.assign({}, cont, { pecas: pj, medida: mj });
        if (j.sem_codigo === true) semCodJuntas += pj;
      }
    }
    if (atual && onde === endereco && !muda) return { ok: true, ja_estava: true, caixa: caixaComo(d, cxm) };
    if (atual && onde !== endereco) {
      if (muda) return { ok: false, erro: 'corrija a caixa em ' + onde + ' (onde ela está) antes de mudar ela de lugar' };
      const lv = levar(d, onde, endereco, k, reg.pecas, quando, quem, cxm);
      if (lv.erro) return Object.assign({ ok: false, erro: lv.erro }, lv.com_codigo ? { com_codigo: true } : {}, lv.mudou ? { mudou: true } : {});
      const { origemAntes, destinoAntes, ja, id, codigo, nome } = lv, q = reg.pecas, tinha = origemAntes.qtd;
      guardarDesfazer(d, contaDe(o, quem), { id, tipo: 'mover', quando, quem, chave: k, sku: codigo, nome, qtd: q, cxm,
        celulas: [{ endereco: onde, antes: origemAntes, depois: tinha - q }, { endereco, antes: destinoAntes, depois: ja + q }] });
      const linha = { id, tipo: 'mover', quando, quem, sku: codigo, chave: k, nome, qtd: q, cxm,
        celulas: [{ endereco: onde, antes: tinha, depois: tinha - q }, { endereco, antes: ja, depois: ja + q }] };
      if (!gravar(d)) return ERRO_GRAVAR;
      return { ok: true, movida: true, de: { endereco: onde, qtd: tinha - q }, para: { endereco, qtd: ja + q }, locais: locaisDe(d, k), lancamento: registrarLinha(linha), caixa: caixaComo(d, cxm) };
    }
    /* a contagem da posição pelas caixas: as que já estavam (ou nenhuma — o sem código sai, confirmado) + esta */
    const dest = d.itens[endereco] && d.itens[endereco][k];
    if (semCodJuntas && (!dest || comCodigo(dest))) return { ok: false, mudou: true, erro: endereco + ' não tem mais este produto contado sem código — atualize a tela' };
    /* (23/12, 6g4b — D22, o Codex #1645) a posição com SOLTAS junto das caixas: dar código às "caixas de lá" pelo total faria das soltas uma
       caixa (ou sumiria com elas) — a posição das caixas com código não guarda peça solta. As soltas saem antes (➡️ Mover) */
    if (semCodJuntas && FormaItem.soltasDe(dest)) return { ok: false, soltas: dest.soltas, erro: endereco + ' tem ' + dest.soltas + ' peça(s) solta(s) deste produto junto das caixas fechadas — a etiqueta com código é da posição só de caixas: leve as soltas pra outra posição (➡️ Mover) antes' };
    if (semCodJuntas && semCodJuntas !== dest.qtd) return { ok: false, sem_codigo: { qtd: dest.qtd, endereco }, erro: endereco + ' tem ' + dest.qtd + ' peça(s) deste produto contadas sem código, e as caixas de lá somam ' + semCodJuntas + ' — confira as caixas (ou conte a posição de novo antes)' };
    if (dest && !comCodigo(dest) && o.substituir !== true && !semCodJuntas) return { ok: false, sem_codigo: { qtd: dest.qtd, endereco }, erro: endereco + ' tem ' + dest.qtd + ' peça(s) deste produto contadas sem código — confirme que ali ficam só as caixas com código' };
    const lpn = (comCodigo(dest) ? dest.lpn.filter((c) => c !== cxm && !regJuntas[c]) : []).concat(Object.keys(regJuntas), cxm);
    /* (v153, Codex #1233) o 🏷️ Etiquetar: TODAS as caixas eram as que estavam aqui (nenhuma chegou) — não é uma contagem */
    if (principalSemCodigo && juntas.every((j) => j && j.sem_codigo === true)) return etiquetarSemContar(d, o, endereco, k, lpn, Object.assign({}, registro, regJuntas), cxm, quem, quando);
    return contarPelasCaixas(d, o, endereco, cont.sku, lpn, juntas.length ? Object.assign({}, registro, regJuntas) : registro, cxm, reg && reg.chave !== k ? reg.chave : null);   /* (o produto de antes da caixa: o desfazer dele não vale mais — Codex #1220) */
  }
  /* a posição `endereco` contada pelas caixas `lpn` (o definir com a marca da caixa) → o do definir, + `caixa` */
  function contarPelasCaixas(d, o, endereco, sku, lpn, registro, cxm, esquecer) {
    const q = somaDasCaixas(d, lpn, registro);
    if (q == null) return { ok: false, erro: 'a contagem das caixas de ' + endereco + ' não fecha (uma caixa sem conteúdo) — chame o suporte' };
    const c = { endereco, sku, qtd: q, master: q > 0 ? true : undefined, produto: o.produto, quem: o.quem, conta: o.conta, agora: o.agora, acima: o.acima };
    if (typeof o.defeito === 'boolean') c.defeito = o.defeito;   /* (a conta da posição, pro "não está aqui": ver definir) */
    c[LPN] = Object.assign({ lpn, registro, cxm }, esquecer ? { esquecer } : {});
    const r = definir(c);
    if (!r.ok) return r;
    const d2 = ler();
    return Object.assign(r, d2 ? { caixa: caixaComo(d2, cxm) } : {});
  }
  /* 11/12 (v153, Codex #1233) — 🏷️ ETIQUETAR SEM CONTAR: as caixas master que estavam em `endereco` sem código ganham código (`lpn`, o
     conteúdo de cada uma em `registro`) e a posição passa a ser contada por elas — mas nada entrou nem saiu: NÃO é uma contagem. A
     hora e quem contou, a referência do Bling (a foto da aprovação) e a marca da recontagem ficam as de antes (o 🏢 prédio todo
     etiqueta sem recontar: mexer nelas mudaria o ajuste da aprovação). Com o ↩️ Desfazer (as caixas voltam em branco) e o 🕘
     Histórico (🏷️ Etiquetou) → { ok, item, de, locais, lancamento, caixa, etiquetadas } */
  function etiquetarSemContar(d, o, endereco, k, lpn, registro, cxm, quem, quando) {
    const lugar = d.itens[endereco], it = lugar[k], itemAntes = copia(it), lpnAntes = {};
    for (const c of Object.keys(registro)) { lpnAntes[c] = copia(d.lpn[c]); d.lpn[c] = copia(registro[c]); }
    lugar[k] = Object.assign({}, it, { master: true, lpn: lpn.slice().sort() });
    delete lugar[k].por_caixa; delete lugar[k].medida;   /* (como a posição contada pelas caixas: as peças e a 📏 são as de cada caixa) */
    const id = novaRef(quando).id, nome = it.nome || null;
    guardarDesfazer(d, contaDe(o, quem), { id, tipo: 'etiquetar', quando, quem, chave: k, sku: it.sku, nome, cxm, celulas: [{ endereco, antes: itemAntes, depois: it.qtd }], lpn: lpnAntes });
    const linha = { id, tipo: 'etiquetar', quando, quem, sku: it.sku, chave: k, nome, cxm, qtd: lpn.length, celulas: [{ endereco, antes: it.qtd, depois: it.qtd }] };
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, item: Object.assign({ endereco }, lugar[k]), de: it.qtd, locais: locaisDe(d, k), lancamento: registrarLinha(linha), caixa: caixaComo(d, cxm), etiquetadas: lpn.length };
  }
  /* (v153, Codex #1233) as caixas `codigos` como estão AGORA (a etiqueta da fila 🖨️ sai com o conteúdo e a posição de agora — a caixa
     corrigida ou mudada depois de entrar na fila) → { ok, caixas: { CXM-…: caixa } } | erro — uma leitura só */
  function verCaixas(codigos) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const caixas = {};
    for (const c of Array.isArray(codigos) ? codigos : []) { const cxm = cxmDe(c); if (cxm && !caixas[cxm]) caixas[cxm] = caixaComo(d, cxm); }
    return { ok: true, caixas };
  }
  /* TIRAR a caixa da posição em que ela está (não está mais lá): a contagem da posição pelas que ficaram — sem nenhuma, o "não
     está aqui" do produto. O conteúdo dela continua sabido (bipada de novo, é só guardar). `de`: onde a tela viu a caixa
     → o do definir, + `caixa` | { ok:true, ja_fora, caixa } | { ok:false, erro, mudou? } */
  function tirarCaixa(o) {
    const cxm = cxmDe(o && o.caixa);
    if (!cxm) return { ok: false, erro: 'código de caixa inválido (é CXM- e 6 números)' };
    const d = ler(); if (!d) return ERRO_LER;
    const atual = ondeACaixa(d, cxm), onde = atual ? atual.endereco : '';
    if (o.de !== undefined && String(o.de == null ? '' : o.de) !== onde) return { ok: false, mudou: true, erro: cxm + (onde ? ' está em ' + onde : ' não está em posição nenhuma') + ' — atualize a tela (alguém mexeu nela)' };
    if (!atual) return { ok: true, ja_fora: true, caixa: caixaComo(d, cxm) };
    if (_travas.has(travaDe(atual.chave))) return TRAVADO;
    return contarPelasCaixas(d, o, onde, atual.item.sku, atual.item.lpn.filter((c) => c !== cxm), null, cxm);
  }

  /* 🗑️ APAGAR a caixa (o admin — WMS v148): numa posição, as peças dela saem de lá (a contagem pelas que ficam, com o ↩️ Desfazer) e
     o conteúdo fica `apagada` na MESMA gravação; fora de posição (ou que saiu na separação), só a marca. A etiqueta não vale mais.
     `de`: onde a tela viu a caixa → o do definir, + `caixa` | { ok:true, apagada, caixa } (fora de posição) | { ok:true, ja_apagada,
     caixa } | { ok:true, em_branco } (nada desta empresa nela) | { ok:false, erro, mudou? travado? } */
  function apagarCaixa(o) {
    const cxm = cxmDe(o && o.caixa);
    if (!cxm) return { ok: false, erro: 'código de caixa inválido (é CXM- e 6 números)' };
    const d = ler(); if (!d) return ERRO_LER;
    const reg = d.lpn[cxm] || null, atual = ondeACaixa(d, cxm), onde = atual ? atual.endereco : '';
    if (o.de !== undefined && String(o.de == null ? '' : o.de) !== onde) return { ok: false, mudou: true, erro: cxm + (onde ? ' está em ' + onde : ' não está em posição nenhuma') + ' — atualize a tela (alguém mexeu nela)' };
    if (!reg) return { ok: true, em_branco: true, caixa: caixaComo(d, cxm) };
    if (reg.apagada) return { ok: true, ja_apagada: true, caixa: caixaComo(d, cxm) };
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString();
    const marcada = Object.assign({}, reg, { apagada: { em: quando, quem: texto(o.quem, 60) } });
    if (!atual) {
      d.lpn[cxm] = marcada;
      /* (Codex #1224) o ↩️ Desfazer guardado do produto não vale mais (como todo lançamento nele): desfazer o 🗑️ "não está mais lá"
         de antes poria a caixa apagada de volta na posição */
      esquecerDesfazer(d, reg.chave);
      if (!gravar(d)) return ERRO_GRAVAR;
      return { ok: true, apagada: true, caixa: caixaComo(d, cxm) };
    }
    return contarPelasCaixas(d, o, onde, atual.item.sku, atual.item.lpn.filter((c) => c !== cxm), { [cxm]: marcada }, cxm);   /* (o produto travado pela aprovação: o definir recusa) */
  }

  /* ── 30/12 — O SKU TROCADO NO BLING (o cabeçalho; quem descobre a troca é lib/galpao-sku-trocado) ── */
  /* a caixa 2 em diante de um produto MARCADO com volumes nesta empresa; o SKU que termina em "-parteN" de verdade é um produto como outro (Codex #2539). O registro que não lê: quem
     segura a troca, com o motivo dito, é o galpao-sku-trocado */
  const ehVolume = (k) => VOLUMES.parteDe(path.dirname(arquivo), k) !== null;
  const idTxt = (x) => (x && x.id != null ? String(x.id).trim() : '');
  /* dos `produtos` do Bling ([{ id, codigo }]), os contados aqui com outro código → { ok, trocas: [{ id, para, de: [CHAVE] }] } | erro */
  function trocasDeSku(produtos) {
    const d = ler(); if (!d) return ERRO_LER;
    const porId = new Map();
    const ve = (k, x) => { const id = idTxt(x); if (id && !ehVolume(k)) (porId.get(id) || porId.set(id, new Map()).get(id)).set(k, x.sku); };
    for (const end of Object.keys(d.itens)) for (const k of Object.keys(d.itens[end])) ve(k, d.itens[end][k]);
    for (const k of Object.keys(d.zerados)) ve(k, d.zerados[k]);
    const trocas = [];
    for (const p of Array.isArray(produtos) ? produtos : []) {
      const id = idTxt(p), para = String((p && p.codigo) == null ? '' : p.codigo).trim(), m = porId.get(id);
      if (!m || erroDoSku(para)) continue;
      const de = [...m.keys()].filter((k) => m.get(k) !== para);
      if (de.length) trocas.push({ id, para, de });
    }
    return { ok: true, trocas };
  }
  /* o código velho que o Bling deu a OUTRO produto deixa de levar ao primeiro, mesmo sem o outro ter sido contado (Codex #2539: o pedido dele sairia com a peça errada) → { ok, mudou } | erro */
  /* (Codex #2539) TODO código velho que deixa de levar ao produto dele (a contagem de outro com esse código, a troca em cadeia, o soltarCodigos) passa por aqui ANTES: as listas de separação
     guardadas vão pro código de hoje no arquivo — senão a lista de antes mandaria pegar a peça do outro. Não leu ou não gravou: nada é solto → null | o erro */
  function passarListas() {
    try { require('./galpao-separacao').gravarCodigosDeHoje(path.join(path.dirname(arquivo), 'galpao-separacao.json'), skuDeHoje);
      const VC = require('./galpao-venda-cancelada'); VC.passarCodigos(path.join(path.dirname(arquivo), VC.ARQ), skuDeHoje); return null; }   /* (Codex #2817) e as vendas canceladas a guardar */
    catch (e) { return { ok: false, erro: 'as listas de separação não passaram pro código de hoje (' + String((e && e.message) || e).slice(0, 120) + ') — nada foi gravado, tente de novo' }; }
  }
  function soltarCodigos(produtos) {
    const m = trocados(), fora = (Array.isArray(produtos) ? produtos : []).filter((p) => { const k = chaveSku(p && p.codigo); return idTxt(p) && Object.prototype.hasOwnProperty.call(m, k) && m[k].id !== idTxt(p); }).map((p) => chaveSku(p.codigo));
    if (!fora.length) return { ok: true, mudou: false };
    const el = passarListas(); if (el) return el;
    const d = ler(); if (!d) return ERRO_LER;
    for (const k of fora) delete d.trocados[k];
    return gravar(d) ? { ok: true, mudou: true } : ERRO_GRAVAR;
  }
  /* passa a contagem do produto `id` do código `de` (a chave) pro `para` → { ok, de, para } | { ok:false, erro, motivo? }. Recusa, sem mudar nada, quando não dá pra
     saber: o código novo já é de OUTRO produto aqui ('outro'); os dois códigos na mesma posição, e o novo não é só contagem ('mesma_posicao' — a contagem nova da posição
     vale no lugar da velha; a peça que entrou por nota ou veio de outra posição, não); o produto em 2+ volumes ('volumes'); o admin lançando ele agora. `soVer`: só confere */
  function trocarSku(o) {
    const id = idTxt(o), k0 = chaveSku(o && o.de), sku = String((o && o.para) == null ? '' : o.para).trim(), k1 = chaveSku(sku);
    if (!/^\d+$/.test(id) || !k0 || erroDoSku(sku)) return { ok: false, erro: 'falta o produto, o código de antes ou o novo' };
    const nao = (motivo, erro) => ({ ok: false, motivo, erro });
    if (_travas.has(travaDe(k0)) || _travas.has(travaDe(k1))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const todas = (k) => Object.keys(d.itens).filter((e) => d.itens[e][k]).map((e) => d.itens[e][k]).concat(d.zerados[k] ? [d.zerados[k]] : []);
    if (!todas(k0).some((x) => idTxt(x) === id)) return nao('nada', 'esse produto não está contado com o código ' + k0);
    if (todas(k0).some((x) => idTxt(x) && idTxt(x) !== id)) return nao('outro', 'o código ' + k0 + ' tem dois produtos do Bling na contagem');
    if (k0 !== k1 && todas(k1).some((x) => idTxt(x) !== id)) return nao('outro', 'o código ' + sku + ' já é de outro produto na contagem');
    if (ehVolume(k0) || ehVolume(k1) || Object.keys(d.itens).some((e) => Object.keys(d.itens[e]).some((k) => k.startsWith(k0 + '-PARTE') && ehVolume(k)))) return nao('volumes', 'o produto tem mais de um volume: troque o código dele à mão no WMS');
    /* onde o produto já foi contado com o código novo, inclusive o ZERO (Codex #2539: o "não tem aqui" novo não deixa o item, só a lembrança — e a contagem velha voltava por cima) */
    const novaEm = (e) => (d.itens[e][k1] ? String(d.itens[e][k1].contado_em) : String((d.recontado[k1] && d.recontado[k1][e]) || ''));
    const juntos = k0 === k1 ? [] : Object.keys(d.itens).filter((e) => d.itens[e][k0] && (d.itens[e][k1] || novaEm(e) > String(d.itens[e][k0].contado_em))), sai = new Set();
    if (juntos.length) {
      const h = hist.ler({ sku: k1, limite: 1000 });
      for (const e of juntos) {
        const dali = h.ok ? h.linhas.filter((l) => l.celulas.some((c) => c && c.endereco === e)) : [];
        const recontou = dali.length > 0 && !h.mais && dali.every((l) => l.tipo === 'contagem') && novaEm(e) > String(d.itens[e][k0].contado_em);
        if (recontou) sai.add(e);
        if (!recontou) return Object.assign(nao('mesma_posicao', e + ' tem o produto contado com os dois códigos: conte ' + sku + ' de novo ali e apague o ' + d.itens[e][k0].sku), { endereco: e });
      }
    }
    const antigo = todas(k0)[0], r = { ok: true, de: antigo.sku, para: sku };
    if (o.soVer) return r;
    if (k0 !== k1 && d.trocados[k1]) { const el = passarListas(); if (el) return el; }   /* (A vira B, e o B de antes virou C: as listas dele passam pro C enquanto o B ainda diz isso) */
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), celulas = [];
    for (const e of Object.keys(d.itens)) {
      const l = d.itens[e], x = l[k0]; if (!x) continue;
      delete l[k0];
      if (!sai.has(e)) l[k1] = Object.assign({}, x, { sku });
      celulas.push({ endereco: e, antes: x.qtd, depois: l[k1] ? l[k1].qtd : 0 });
      if (!Object.keys(l).length) delete d.itens[e];
    }
    if (k0 !== k1) {
      const recente = (a, b, c) => (!a ? b : !b ? a : String(a[c]) > String(b[c]) ? a : b), passa = (c, junta) => { if (d[c][k0] !== undefined) { d[c][k1] = junta(d[c][k0], d[c][k1]); delete d[c][k0]; } };
      passa('zerados', (a, b) => Object.assign({}, recente(a, b, 'contado_em'), { sku }));
      passa('caixas', (a, b) => recente(a, b, 'em'));
      passa('refZero', (a, b) => (a || []).concat(b || []).sort((x, y) => (String(x.em) < String(y.em) ? -1 : 1)).slice(-MAX_REF_ZERO));
      passa('recontado', (a, b) => { const m = Object.assign({}, b); for (const e of Object.keys(a)) if (!(m[e] >= a[e])) m[e] = a[e]; return m; });
      for (const c of Object.keys(d.lpn)) if (d.lpn[c] && d.lpn[c].chave === k0) Object.assign(d.lpn[c], { chave: k1, sku });
      for (const m of [d.envios, d.separando]) for (const e of Object.keys(m || {})) if (m[e] && m[e].chave === k0) Object.assign(m[e], { chave: k1, marca: String(m[e].marca).replace('|' + k0 + '|', '|' + k1 + '|') });   /* (a repetição de um envio de antes é a mesma) */
      for (const v of Object.keys(d.trocados)) if (chaveSku(d.trocados[v].sku) === k0) d.trocados[v] = { sku, id, em: quando };
      d.trocados[k0] = { sku, id, em: quando };
      delete d.trocados[k1];
      if (locaisDe(d, k1).length) delete d.zerados[k1];
    }
    esquecerDesfazer(d, k0); esquecerDesfazer(d, k1);   /* (o ↩️ de antes devolveria a posição com o código velho) */
    if (!gravar(d)) return ERRO_GRAVAR;
    if (k0 !== k1) registrarLinha({ id: novaRef(quando).id, tipo: 'sku', quando, quem: 'Bling', sku, chave: k1, nome: antigo.nome || null, de_sku: antigo.sku, celulas });
    return r;
  }
  /* 30/12 — O ID DO BLING DE QUEM ENTROU SEM ELE. O dono, do LTJ40-BRANCO-A (o Bling tinha a medida, o WMS dizia que não): ele só entrou pelo 📥 Guardar da nota, que traz o código e não o
     id — e sem o id não há medida, custo, pergunta ao Bling nem troca de SKU. `idDe(chave)` → o id | null (não se sabe: fica como está). O id que já está em outra posição do mesmo código
     vale primeiro; dois diferentes, ninguém mexe → { ok, dados: [{ sku, id }] } */
  function completarIds(idDe) {
    const d = ler(); if (!d) return ERRO_LER;
    const linhas = new Map(), poe = (k, x) => { if (x && !ehVolume(k)) (linhas.get(k) || linhas.set(k, []).get(k)).push(x); };
    for (const e of Object.keys(d.itens)) for (const k of Object.keys(d.itens[e])) poe(k, d.itens[e][k]);
    for (const k of Object.keys(d.zerados)) poe(k, d.zerados[k]);
    const dados = [];
    for (const [k, xs] of linhas) {
      const sem = xs.filter((x) => !idTxt(x)); if (!sem.length || _travas.has(travaDe(k))) continue;
      const ja = [...new Set(xs.map(idTxt).filter(Boolean))], id = ja.length ? (ja.length === 1 ? ja[0] : '') : String(idDe(k) || '').trim();
      if (!/^\d{1,20}$/.test(id)) continue;
      for (const x of sem) x.id = id;
      dados.push({ sku: xs[0].sku, id });
    }
    return !dados.length || gravar(d) ? { ok: true, dados } : ERRO_GRAVAR;
  }
  /* 30/12 — O CADASTRO EXCLUÍDO E REFEITO NO BLING (o mesmo SKU, outro id): a contagem do SKU passa pro id do que está vivo. Só as linhas do id `de` (ou sem id); quem confere antes que é o
     mesmo produto é lib/checkout/cadastro-excluido → { ok, mudou }
     (Codex #2591) e a foto do saldo tirada do cadastro velho não vale pro novo (o estoque dele no Bling é outro): a aprovação passa a comparar com o Bling de agora, um a um, até contarem de novo */
  function religar(sku, de, para) {
    const k = chaveSku(sku), a = String(de == null ? '' : de).trim(), b = String(para == null ? '' : para).trim();
    if (!k || !/^\d{1,20}$/.test(b)) return { ok: false, erro: 'falta o produto' };
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    let mudou = 0;
    const semFoto = (r) => { if (r && typeof r === 'object' && (r.produto_id ? String(r.produto_id) !== b : a !== '') && !r.refeito) { for (const c of ['pendente', 'misto', 'aprovado', 'fila', 'deposito', 'produto_id']) delete r[c]; r.bling = null; r.erro = 'o cadastro foi excluído e refeito no Bling'; r.refeito = true; mudou++; } };   /* (`refeito`: a aprovação de antes também era do velho — rotas-galpao-aprovar › estado) */
    const poe = (x) => { if (x && idTxt(x) === a) { x.id = b; mudou++; if (a && !x.ref && x.contado_em) x.ref = { id: novaRef(x.contado_em).id, em: x.contado_em }; } if (x && idTxt(x) === b) semFoto(x.ref); };
    for (const e of Object.keys(d.itens)) poe(d.itens[e][k]);
    poe(d.zerados[k]); (d.refZero[k] || []).forEach(semFoto);
    for (const u of Object.keys(d.desfaz)) for (const s of pilha(d, u)) if (s.chave === k) { for (const c of s.celulas) poe(c && c.antes); poe(s.zerado); (s.refZero || []).forEach(semFoto); }   /* (o ↩️ Desfazer volta a quantidade, não o id do excluído) */
    return mudou && !gravar(d) ? ERRO_GRAVAR : { ok: true, mudou };
  }
  /* 30/12 — AS PEÇAS SÃO DE OUTRO PRODUTO. O dono, do cadastro excluído no Bling com caixa no galpão: "Ou no WMS precisa ser reetiquetado", e do que foi combinado ("escolhe o SKU certo; a contagem
     passa pra ele e vira tarefa de reetiquetar pro estoquista, em cada posição"): "OK". O contado do SKU `de` passa, em todas as posições, pro produto `para` { sku, id, nome, ean, img } — a
     quantidade, a caixa fechada, as soltas e as caixas com código; na posição que já tinha o `para`, juntam-se como no ➡️ Mover (levar). Cada posição fica com a marca 🏷️ `sem_ean.de` (a etiqueta
     que está nas peças), que vira a tarefa e só sai no ✅ Reetiquetei. A foto do Bling não vale (`refeito`: o saldo é de outro cadastro): a aprovação compara com o Bling de agora, um a um.
     Tudo ou nada; fora do ↩️ Desfazer. Quem confere antes (o `de` sem cadastro, o `para` ativo) é lib/checkout/cadastro-excluido › reetiquetar
     31/12 — O CONTADO ANTES DE VIRAR PACOTE. O dono fez do "100 lixas" já contado um kit de 20 × o pacote de 5: "Tem q fazer essa passagem sim acontecer, senão some com o q o Adriano
     contou e local". `vezes` (inteiro, de 1 pra cima; sem ele, 1): quantas do `para` vale cada unidade contada do `de` — a quantidade, as peças por caixa fechada e as soltas multiplicam
     (quem diz o número é o admin, com a conta à vista: lib/checkout/galpao-virou-pacote). Com mais de 1, o produto em 📦 caixa com código não passa (cada caixa tem a contagem dela: conta-se
     de novo), e a última caixa conhecida do `de` não vira a do `para`. `porque`: o que a aprovação diz das peças (sem ele, "que não tem cadastro no Bling").
     → { ok, para, qtd (as do `para`), posicoes, de_qtd? (com `vezes`: as contadas do `de`) } | { ok:false, erro, endereco?, travado? } */
  function passarPara(o) {
    const k0 = chaveSku(o && o.de), p = (o && o.para) || {}, sku = String(p.sku == null ? '' : p.sku).trim(), k1 = chaveSku(sku), id = idTxt(p), vezes = o && o.vezes != null ? o.vezes : 1;
    if (!k0 || erroDoSku(sku) || !/^\d{1,20}$/.test(id)) return { ok: false, erro: 'falta o produto' };
    if (!Number.isInteger(vezes) || vezes < 1 || vezes > MAX_QTD) return { ok: false, erro: 'diga quantas do ' + sku + ' vale cada unidade contada (um número inteiro, de 1 pra cima)' };
    if (k0 === k1) return { ok: false, erro: 'é o mesmo SKU' };
    if ([k0, k1].some((k) => _travas.has(travaDe(k)))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    if ([k0, k1].some((k) => VOLUMES.volumesDe(path.dirname(arquivo), k) !== 1 || ehVolume(k))) return { ok: false, erro: 'produto em mais de uma caixa não passa por aqui: na posição, conte o produto certo e 🗑️ delete este' };
    const onde = Object.keys(d.itens).filter((e) => d.itens[e][k0]).sort();
    if (!onde.length) return { ok: false, erro: 'esse produto não está mais contado no galpão' };
    if (Object.keys(d.itens).some((e) => d.itens[e][k1] && idTxt(d.itens[e][k1]) && idTxt(d.itens[e][k1]) !== id)) return { ok: false, erro: sku + ' está contado com outro cadastro do Bling — confira o cadastro dele antes' };
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), quem = texto(o.quem, 60), codigo = codigoJa(d, k1) || sku, deSku = d.itens[onde[0]][k0].sku, tmp = '*', sai = [], entra = [];
    let qtd = 0, deQtd = 0;
    if (vezes > 1 && Object.keys(d.lpn).some((c) => d.lpn[c] && d.lpn[c].chave === k0 && !d.lpn[c].saiu && !d.lpn[c].apagada)) return { ok: false, erro: deSku + ' tem 📦 caixa com código: cada caixa tem a contagem dela — conte o ' + codigo + ' pelas caixas, na posição, e 🗑️ apague o ' + deSku };
    for (const e of onde) {
      const x = d.itens[e][k0], antes = d.itens[e][k1] ? d.itens[e][k1].qtd : 0;
      if (vezes > 1 && (comCodigo(x) || x.qtd * vezes > MAX_QTD)) return { ok: false, endereco: e, erro: comCodigo(x) ? 'em ' + e + ' o ' + x.sku + ' está em 📦 caixas com código: conte o ' + codigo + ' ali pelas caixas e 🗑️ apague o ' + x.sku : 'em ' + e + ' daria ' + x.qtd * vezes + ' peças: é mais do que cabe numa posição (' + MAX_QTD + ')' };
      const novo = Object.assign({}, x, { sku: codigo, id, nome: texto(p.nome, 200), ean: texto(p.ean, 20), img: texto(p.img, 500), sem_ean: { em: quando, por: quem, de: [{ sku: x.sku, ean: x.ean || null }] } });
      if (x.sem_ean && x.sem_ean.de) novo.sem_ean.de = novo.sem_ean.de.concat(copia(x.sem_ean.de).filter((y) => chaveSku(y.sku) !== k1));
      delete novo.acima;
      if (vezes > 1) {   /* cada unidade contada vale `vezes`: o total, as peças de cada caixa fechada e as soltas. A caixa que passaria do que uma caixa leva volta a "não respondida" */
        const pc = x.master === true && x.por_caixa ? porCaixaValida(x.por_caixa * vezes) : null, soltas = FormaItem.soltasDe(x);
        novo.qtd = x.qtd * vezes;
        if (x.master === true && x.por_caixa && !pc) { for (const c of ['master', 'por_caixa', 'medida', 'soltas']) delete novo[c]; } else { if (pc) novo.por_caixa = pc; if (soltas) novo.soltas = soltas * vezes; }
      }
      delete d.itens[e][k0];
      if (antes) {
        d.itens[tmp] = { [k1]: novo };
        const lv = levar(d, tmp, e, k1, novo.qtd, quando, quem);
        if (lv.erro) return { ok: false, endereco: e, erro: 'em ' + e + ' já tem o ' + codigo + ' guardado de outro jeito (caixa fechada, caixa com código ou solta) — mova as peças do ' + x.sku + ' pra outra posição e tente de novo' };
      } else d.itens[e][k1] = novo;
      const it = d.itens[e][k1], r = novaRef(quando); delete r.pendente;
      it.sem_ean.em = quando; it.sem_ean.por = quem;
      it.ref = Object.assign(r, { bling: null, erro: 'as peças vieram do ' + x.sku + ', ' + (texto(o.porque, 160) || 'que não tem cadastro no Bling'), refeito: true });
      qtd += novo.qtd; deQtd += x.qtd; sai.push({ endereco: e, antes: x.qtd, depois: 0 }); entra.push({ endereco: e, antes, depois: it.qtd });
    }
    if (vezes === 1 && d.caixas[k0] && !d.caixas[k1]) d.caixas[k1] = d.caixas[k0];   /* (a caixa é a mesma: só muda de que produto é) */
    for (const c of ['caixas', 'zerados', 'refZero', 'recontado']) delete d[c][k0];
    delete d.zerados[k1];
    if (vezes === 1) for (const c of Object.keys(d.lpn)) if ((d.lpn[c] || {}).chave === k0) Object.assign(d.lpn[c], { chave: k1, sku: codigo });   /* (com `vezes`, a caixa que já saiu fica com o que ela era) */
    if (d.trocados[k1]) { const el = passarListas(); if (el) return el; delete d.trocados[k1]; }   /* (Codex #2599: o código do certo já foi de outro produto, que mudou de nome — sem soltar, procurar e mover o certo levava ao outro; como em definir) */
    for (const k of [k0, k1]) esquecerDesfazer(d, k);
    if (!gravar(d)) return ERRO_GRAVAR;
    registrarLinha({ id: novaRef(quando).id, tipo: 'virou', quando, quem, sku: deSku, chave: k0, nome: null, para_sku: codigo, celulas: sai });
    registrarLinha({ id: novaRef(quando).id, tipo: 'virou', quando, quem, sku: codigo, chave: k1, nome: texto(p.nome, 200), de_sku: deSku, celulas: entra });
    return Object.assign({ ok: true, para: codigo, qtd, posicoes: onde }, o.vezes != null ? { de_qtd: deQtd } : {});
  }
  /* 30/12 — O EAN TROCADO NO BLING (o do KJDD-E-060 preto estava igual ao do dourado): o detalhe que o Bling respondeu traz o EAN de agora do produto `id`; as posições e o "contado zero" dele
     passam a mostrar esse, sem esperar um lançamento (que já fazia isso — definir, `ean_bling`). Só código de barras de verdade; a caixa 2+ (outro código) e o produto em uso ficam
     → { ok, mudou: quantas linhas } */
  function eanDoBling(id, ean) {
    const i = String(id == null ? '' : id).trim(), e = String(ean == null ? '' : ean).trim();
    if (!/^\d{1,20}$/.test(i) || !/^\d{8,14}$/.test(e)) return { ok: true, mudou: 0 };
    const d = ler(); if (!d) return ERRO_LER;
    let mudou = 0;
    const dele = (k, x) => !!x && idTxt(x) === i && !ehVolume(k) && !_travas.has(travaDe(k)), poe = (k, x) => { if (dele(k, x) && x.ean !== e) { x.ean = e; mudou++; } };
    for (const end of Object.keys(d.itens)) for (const k of Object.keys(d.itens[end])) poe(k, d.itens[end][k]);
    for (const k of Object.keys(d.zerados)) poe(k, d.zerados[k]);
    /* (Codex #2566) e o que o ↩️ Desfazer guardou: ele volta a QUANTIDADE, nunca o EAN de antes */
    for (const u of Object.keys(d.desfaz)) for (const s of pilha(d, u)) {
      const antes = s.celulas.map((c) => c && c.antes).concat([s.zerado]);
      if (s.ean && s.ean !== e && antes.some((x) => dele(s.chave, x))) { s.ean = e; mudou++; }
      for (const x of antes) poe(s.chave, x);
    }
    return !mudou || gravar(d) ? { ok: true, mudou } : ERRO_GRAVAR;
  }
  /* quem pede com o código velho é atendido com o de hoje */
  const porHoje = (f) => (o) => {
    if (!o || typeof o !== 'object') return f(o);
    const n = Object.assign({}, o);
    if (o.sku != null) n.sku = skuDeHoje(o.sku, o.produto && o.produto.id);
    if (o.conteudo && o.conteudo.sku != null) n.conteudo = Object.assign({}, o.conteudo, { sku: skuDeHoje(o.conteudo.sku, o.produto && o.produto.id) });
    return f(n);
  };
  const doHoje = (f) => (sku, ...resto) => f(skuDeHoje(sku), ...resto);
  /* os de vários produtos respondem na chave de quem pediu */
  const deVarios = (f, campo) => (skus) => {
    const l = Array.isArray(skus) ? skus : [], r = f(l.map((s) => skuDeHoje(s)));
    if (r.ok) for (const s of l) { const k = chaveSku(s), h = chaveSku(skuDeHoje(s)); if (k && k !== h && r[campo][h]) r[campo][k] = r[campo][h]; }
    return r;
  };
  return { definir: porHoje(definir), separar: porHoje(separar), guardar: porHoje(guardar), entradasPendentes, verCaixa, verCaixas, guardarCaixa: porHoje(guardarCaixa), tirarCaixa, apagarCaixa, separacaoJaFeita: porHoje(separacaoJaFeita), confirmarSeparacao, contagensDe: doHoje(contagensDe), contagensDeVarios: deVarios(contagensDeVarios, 'contagens'), recontagensDe: doHoje(recontagensDe), mover: porHoje(mover), fecharCaixa: porHoje(fecharCaixa), abrirCaixa: porHoje(abrirCaixa), abrirCaixaJaFeito: porHoje(abrirCaixaJaFeito), moverJaFeito: porHoje(moverJaFeito), juntar, desfazer, ultimoDe, desfaziveisDe, historico, lancamentosDesde, doEndereco, porPosicao, ondeEsta: doHoje(ondeEsta), ondeEstao: deVarios(ondeEstao, 'locais'), caixaDe: doHoje(caixaDe), caixasDe: deVarios(caixasDe, 'caixas'), pendentesCaixa, responderCaixa: porHoje(responderCaixa), responderPosicao, caixasSemMedida, acertarCaixas: porHoje(acertarCaixas), caixasSemCodigo, semEtiquetaEan, etiquetouEan: porHoje(etiquetouEan), medirCaixa: porHoje(medirCaixa), resumo, travar: doHoje(travar), soltar: doHoje(soltar), referencia: porHoje(referencia), fixarReferencias: doHoje(fixarReferencias), deslocarReferencias: doHoje(deslocarReferencias),
    skuDeHoje, skusDeAntes, trocasDeSku, trocarSku, soltarCodigos, completarIds, eanDoBling, religar, passarPara };
}

module.exports = { criar, chaveSku, erroDoSku, porCaixaValida, medidaValida, MAX_QTD, MAX_SKU, MAX_DESFAZ, MAX_POR_CAIXA, MAX_MEDIDA_CM };
