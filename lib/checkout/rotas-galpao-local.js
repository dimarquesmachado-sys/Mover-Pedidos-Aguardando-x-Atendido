'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-galpao-local.js — LOCALIZAÇÃO: o que tem em cada endereço (30/11/2026, contagem de 01/12)

   O dono: o estoquista bipa ou digita a localização e vê tudo que tem lá (foto, título, SKU, EAN e quantidade), edita,
   adiciona, e move de um lugar pro outro (De → Para). "Se tiver algum pedido, em atendido ou aguardando, tem que ser
   sinalizado a quantidade do produto pro estoquista saber."

   O endereço tem que estar CADASTRADO (impresso pela tela de Endereços — lib/galpao-enderecos). O que é contado fica na
   contagem do galpão DA EMPRESA (lib/galpao-estoque, na pasta de cache dela). Kit não se conta (o estoque é dos
   componentes): na 1ª vez que um SKU entra no galpão, o Bling diz se é kit — se não der pra perguntar agora, entra e
   fica marcado (a aprovação do admin confere de novo antes de mexer no Bling).

   "Em pedidos": a fila do checkout desta empresa — todo pedido no manifesto que ainda não foi conferido, menos o Full
   (sai do galpão do marketplace); os com prazo do ML ("aguardando o ML liberar") contam como AGUARDANDO, o resto como
   ATENDIDO. Kit explode nos componentes, como na separação.

   Rotas (todas com a sessão do checkout):
     GET  <prefixo>/localizacao                   a tela
     GET  <prefixo>/localizacao-ver?codigo=       { ok, endereco|null, codigo, itens:[… fila] }
     GET  <prefixo>/localizacao-produto?sku=      { ok, sku, locais, total, fila, por_caixa?, medida_caixa? }
     GET  <prefixo>/localizacao-tudo              { ok, produtos:[{ sku, nome, ean, img, total, locais:[{ endereco, qtd,
                                                  contado_em, contado_por }] }] } — o inventário da tela (01/12: a planta,
                                                  o prédio de frente, o "todo o estoque"); só o que está contado em algum
                                                  lugar, e nada da referência da aprovação
     GET  <prefixo>/localizacao-espaco            { ok, itens:[{ endereco, sku, nome, contado_em, capacidade, empresa?, empresa_nome? }],
                                                  medidas_erro?, retrato, vizinha? } — 16/12 (passo 6c): o 📏 espaço de cada posição
                                                  contada, das duas empresas (lib/galpao-palete › retratoDoEspaco). SÓ O ADMIN (403),
                                                  como os 📊 Relatórios
     GET  <prefixo>/localizacao-casas             { ok, inventario_terminado, empresas, casas:[{ empresa, sku, nome, img, classe, visitas_dia, codigo,
                                                  zona, rua, andar, ja_esta, …o tamanho }], sem_casa, uso_rua, area_cm3, medidas_erro? } — 16/12
                                                  (passo 6f2b): a 🏠 casa sugerida de cada produto A e B das duas empresas, numa escolha
                                                  só (lib/galpao-casa › juntar). SÓ O ADMIN (403). Sem a resposta da vizinha: 502 (a
                                                  posição pode ter o dela — nada sugerido no escuro)
     GET  <prefixo>/localizacao-guardar-onde?sku=&qtd=   { ok, sku, qtd, classe, por_caixa, kg_caixa, casa, divisao, reserva,
                                                  solta, inventario_terminado, avisos (o que não leu, por empresa), alto, embaixo, giro_erro?,
                                                  medidas_erro? } — 17/12 (passo 6g2): 📥 ONDE GUARDAR `qtd` peças do produto (lib/galpao-
                                                  guardar-onde): a divisão casa/reserva/solta em caixas inteiras (`divisao`) e, de cada
                                                  parte fora da casa, a posição sugerida com 2 alternativas e o porquê (`reserva`,
                                                  `solta`: { sugestoes, avisos } | null). Qualquer sessão (é a tela do estoquista). As
                                                  DUAS empresas do galpão numa conta só (as posições são as mesmas; as casas, uma
                                                  escolha); cada uma lê a contagem UMA vez. Sem a resposta da vizinha: 502 (a posição
                                                  que parece livre pode ter o dela). É LEITURA: não reserva posição (quem grava é o bipe).
                                                  (6g2b2) `alto`: as posições cadastradas no alto (🔴/🟠), pra tela confirmar a peça
                                                  que vai embaixo antes de pôr lá; `embaixo`: 'tudo' | 'parte' | null — o que do que
                                                  chega vai embaixo (a regra da zona da conta). (6g3, o plano da nota) `evitar`: as
                                                  posições que o plano já deu a outro produto da nota (a reserva e as soltas não vão
                                                  nelas; até 300, 400 se não é código de posição); `encher=1`: cada parte com
                                                  `encher` { posicoes:[{ codigo, zona, pecas, caixas? }], falta } — as posições, na
                                                  ordem, até cobrir as peças (a sem medida não entra: `falta`)
     GET  <prefixo>/localizacao-reposicao         { ok, reposicoes:[{ sku, nome, img, classe, prioridade, casa, tem, motivo, urgente, abaixo,
                                                  nivel, descer:[{ posicao, lpn, pecas }], fica, falta_onda, avisos }], cobertas, casas,
                                                  avisos, inventario_terminado, medidas_erro? } — 17/12 (passo 8b1b): ⬇️ a reposição de cada
                                                  casa desta empresa (lib/galpao-reposicao › daEmpresa): as casas das duas empresas
                                                  (sem a vizinha: 502), a demanda da fila (demandaDaFila) e só a reserva que nenhuma lista
                                                  vai pegar (livres). 🔴 a urgente com caixa, 🟡 a normal (D20). Qualquer sessão; leitura
     GET  <prefixo>/localizacao-juntar            { ok, propostas:[{ empresa, sku, tipo, de, para, qtd, caixas?, libera, do_alto, para_tem,
                                                  para_cabem, empilhadeira }], resumo, avisos, inventario_terminado, medidas_erro? } —
                                                  (`empilhadeira`: a origem ou o destino é do nível da empilhadeira — 8b2c: a ⬇️
                                                  Reposição mostra as da mesma rua, a mesma volta) — 18/12 (passo
                                                  8b2b1): 🧩 juntar e liberar espaço, os produtos desta empresa (lib/galpao-juntar ›
                                                  propor) no galpão das duas: as casas (sem a vizinha: 502), o que está em cada posição
                                                  com a conta do quanto cabe (o 📏 espaço das duas) e só o que nenhuma lista escolheu
                                                  (livres). Qualquer sessão; leitura
     GET  <prefixo>/localizacao-trocas            { ok, em, propostas:[{ empresa, sku, nome, classe, visitas_semana, de, de_zona, para,
                                                  para_zona, qtd, caixas?, solta, ganho_semana, sobe: { sku, nome, classe,
                                                  visitas_semana, qtd, caixas?, solta }, peso_nao_sabido? }], resumo, avisos,
                                                  inventario_terminado, espera_inventario? } — 19/12 (passo 8b3b): as
                                                  🔁 trocas de lugar da semana desta empresa (lib/galpao-troca), a lista GUARDADA na
                                                  madrugada de sábado (trocasDaNoite — a conta é trocasAgora: o galpão das duas, o giro
                                                  daqui com todas as classes, os pesos, as listas). Nunca calculada: `em` null.
                                                  Qualquer sessão; leitura
     GET  <prefixo>/localizacao-repor             a tela ⬇️ Reposição (18/12, passo 8b1d2)
     POST <prefixo>/localizacao-repor             { sku, de, para, caixa?, envio?, empresa? } → { ok, de, para, pecas, caixa, locais, lancamento,
                                                  bling, repetido?, contar, contar_erro? } — 17/12 (passo 8b1d1): ⬇️ FAZER a reposição — a caixa bipada
                                                  (a 📦 com código, ou a master sem código de `de`) é ABERTA na casa `para` (lib/galpao-
                                                  estoque › abrirCaixa). Conferida contra a reposição de agora: a casa do produto, que
                                                  precisa de caixa, e a caixa entre as que a conta manda descer (409 `mudou` com
                                                  `descer`). Na planta, fora da área de defeito; a posse das duas posições. (o Codex,
                                                  #1393) A conta da casa é refeita com o estoque de AGORA logo antes de abrir (síncrono
                                                  até gravar): duas ao mesmo tempo não abrem duas caixas onde cabia uma.
                                                  (19/12, 8b4c) `contar`: a casa aberta está pra 🔢 contar agora (contarNaReposicao) —
                                                  o porquê; null: não precisa; sem a conta: `contar_erro`
     POST <prefixo>/localizacao-casa-fixar        { sku, codigo, empresa? } → { ok, sku, fixa, antes } — 17/12 (passo 6f2c2): o admin fixa
                                                  (ou troca) a 🏠 casa de um produto A ou B; `codigo` vazio solta (volta a sugestão).
                                                  SÓ O ADMIN (403). A posição tem que estar na planta e não ser área de defeito; a que
                                                  já é a casa fixada de outro produto, nas DUAS empresas, é recusada (409); sem a
                                                  resposta da vizinha pra conferir isso: 502
     POST <prefixo>/localizacao-definir           { codigo, sku, qtd, produto, master?, por_caixa?, medida?, sem_ean? } → { ok, item, de, locais, kit_nao_conferido?, bling, lancamento }
     POST <prefixo>/localizacao-mover             { de, para, sku, qtd?, envio? } → { ok, de, para, locais, bling, lancamento, repetido? }
                                                  (05/12: o mesmo `envio` de novo, com o mesmo movimento, devolve o de antes e
                                                  não move — a resposta que se perdeu não vira movimento em dobro)
     POST <prefixo>/localizacao-bling             { sku }                      → { ok, bling }   (tentar de novo)
     GET  <prefixo>/localizacao-caixas            a tela 🗃️ Caixa master pendente (05/12)
     GET  <prefixo>/localizacao-caixa-pendentes   { ok, itens:[{ endereco, sku, qtd, contado_em, nome, ean, img, por_caixa }] } —
                                                  05/12: o contado sem a resposta da 📦 caixa master (fora a área de defeito)
     POST <prefixo>/localizacao-caixa-responder   { codigo, sku, qtd, contado_em, master, por_caixa?, medida? } → { ok, item } — a
                                                  resposta sem recontar, pro que a lista mostrou (mudou depois: 409 `mudou`)
     POST <prefixo>/localizacao-caixa-nada        { codigo, itens:[{ sku, qtd, contado_em }] } → { ok, respondidos, mudaram } —
                                                  "nada aqui é caixa master"
     GET  <prefixo>/localizacao-caixa-semmedida   { ok, itens:[{ endereco, sku, qtd, contado_em, nome, ean, img, por_caixa, medida?, falta }] } —
                                                  10/12 (v145): a caixa master contada sem a medida, pro dia sem tarefa
     GET  <prefixo>/localizacao-caixa-semcodigo   o mesmo formato — 11/12 (v153): toda caixa master contada SEM código (o 🏷️
                                                  Etiquetar do prédio todo), fora a área de defeito
     POST <prefixo>/localizacao-caixa-medir       { codigo, sku, qtd, contado_em, por_caixa, medida } → { ok, item } — completa, sem recontar
     POST <prefixo>/localizacao-caixa-acertar     { codigo, sku, qtd, contado_em, tinha, caixas, medida } → { ok, caixas, por_caixa, ficaram, sairam, fila_erro? }
                                                  — (01/01/2027) quantas caixas são de verdade; as peças não mudam (lib/galpao-estoque › acertarCaixas)
     GET  <prefixo>/localizacao-caixa-cabe?codigo=&sku=&caixas=&l=&a=&p=[&somar=1] → { ok, demais: { vezes, caixas } | null } — antes de lançar: essas caixas não caberiam
     POST <prefixo>/localizacao-caixa-certa       { codigo, sku, ass } → { ok } — conferi: são essas mesmo (lib/galpao-caixas-conferir)
     POST <prefixo>/localizacao-ean-ok            { codigo, sku, desde?, contado_em? } → { ok, item } | { ok, ja_estava, item } — 11/12 (v155): ✅ Etiquetei — as
                                                  peças sem etiqueta EAN ganharam a etiqueta (a marca `sem_ean` da contagem sai; 409 `mudou`)
     GET  <prefixo>/localizacao-caixa-codigo      a tela 🔖 Caixas com código (10/12, v144)
     GET  <prefixo>/localizacao-caixa?c=CXM-…     { ok, caixa: { codigo, em_branco } | { codigo, sku, pecas, medida, nome, img, endereco|null,
                                                  junto?, na_posicao? } } — 404 `nao_gerada`; a da outra empresa vem dela (carimbada)
     POST <prefixo>/localizacao-caixa-guardar     { c, codigo, de, conteudo?: { sku, pecas, medida }, substituir?, acima?, produto? }
                                                  → { ok, item|para…, caixa, bling, lancamento } | { ok, ja_estava } — 400 `em_branco`,
                                                  `sem_codigo` (a posição tem o produto sem código: com `substituir`), `com_codigo`; 409 `mudou`
     POST <prefixo>/localizacao-caixa-tirar       { c, de } → { ok, item|null, caixa, bling, lancamento } — a caixa não está mais lá
     POST <prefixo>/localizacao-caixa-apagar      { c, de } → { ok, livre, caixa } (a etiqueta que ninguém usou: o número volta) |
                                                  { ok, item|null, caixa, bling, lancamento } (estava numa posição) | { ok, apagada|ja_apagada,
                                                  caixa } — 10/12 (v148): SÓ O ADMIN (403); a caixa não vale mais
     POST <prefixo>/localizacao-caixa-nova        { codigo, conteudo: { sku, pecas, medida }, produto?, acima?, pedido } → o do guardar +
                                                  `nova` (o código) [+ `fila_erro`] | { ok, nova, repetido, caixa } (o mesmo `pedido` de
                                                  novo: a caixa que já nasceu) | 409 `em_andamento` — 10/12 (v149): a caixa de tamanho
                                                  diferente cadastrada no 📍 Mapeamento: o código nasce aqui (o que voltou primeiro, ou o
                                                  próximo); o resto é o /localizacao-caixa-guardar de sempre; guardada, a etiqueta vai pra
                                                  fila 🖨️ do notebook. Não guardou: o número volta. 11/12 (v151): `quantas` (as caixas
                                                  iguais desse cadastro, 1 a 50, cada uma com o seu código) e `converter` { caixas,
                                                  pecas, medida } (as caixas do produto que estavam na posição SEM código: ganham
                                                  código junto, e a posição passa a ser contada pelas caixas) → + `novas` (todos).
                                                  11/12 (v153): `quantas: 0` com `converter` — o 🏷️ Etiquetar: só as que estavam
                                                  aqui ganham código (nenhuma caixa chega; a conta fecha com o contado)
                                                  11/12 (Codex, revisão de 11/12): o mesmo `pedido` um por vez (409 `em_andamento`);
                                                  o servidor que caiu no meio: retoma com os mesmos códigos / completa a fila
     GET  <prefixo>/localizacao-caixa-pedido?pedido=  { ok, estado: nenhum|andamento|pendente|feito|desfeita|apagada, nova?, novas?,
                                                  caixa?, fila_erro? } — 11/12 (Codex, revisão de 11/12): o que foi feito do cadastro
                                                  que ficou sem resposta
     GET  <prefixo>/localizacao-desfazer          { ok, ultimo | null, lista } — o último lançamento DESTA pessoa que ainda dá
                                                  pra desfazer (01/12: "cria um botão de Desfazer") e (02/12) a lista de
                                                  todos os que ainda dá, o mais novo primeiro ("se abre uma listinha e a
                                                  pessoa escolhe qual desfazer")
     POST <prefixo>/localizacao-desfazer          { id } → { ok, desfeito, locais, lancamento, bling } — devolve o que o
                                                  lançamento mexeu (lib/galpao-estoque.desfazer); 409 se já não dá
     GET  <prefixo>/localizacao-historico         ?q= &limite= &pular= → { ok, linhas, mais } — quem lançou, quando, o
                                                  produto, a posição, o que tinha e quanto ficou (lib/galpao-historico)
     GET  <prefixo>/localizacao-saldo?sku=        { ok, sku, geral, defeito } — o saldo FÍSICO do produto no Bling, no
                                                  depósito GERAL e no DEFEITOS (03/12, o card de lançar — saldosPorDeposito)
     GET  <prefixo>/localizacao-saldos?endereco=  { ok, saldos: { <sku>: { geral, defeito } | { erro } } } — o mesmo, de
                                                  TODOS os produtos da posição, de uma vez (03/12 — saldosDaPosicaoNoBling)
   `lancamento` = { id, tipo, quando, quem, sku, nome, celulas:[{ endereco, antes, depois }], qtd?, sem_historico? } — o
   que acabou de ser lançado (é o que o ↩️ Desfazer da tela mostra e desfaz)
   `bling` = { ok, localizacao } | { ok:true, mantida } | { ok:false, erro, pendente? } — a localização do produto no Bling (12/12:
   as posições separadas por "/", até 50 caracteres; o que zerou em todos os lugares, "SEM ESTOQUE" — lib/checkout/localizacoes-bling
   › textoDoWms; o que o WMS nunca contou, `mantida`: a localização de antes fica)

   A REFERÊNCIA DA CONTAGEM (revisão de 30/11): depois de gravar cada contagem (e cada "não está aqui"), lê o saldo do
   Bling no depósito da empresa (<TAG>_DEPOSITO_GERAL, o mesmo da aprovação) e a fila de pedidos DAQUELA HORA e guarda
   junto (lib/galpao-estoque.referencia). A aprovação compara o contado com esse saldo — o que vender depois não vira
   sobra. Só LÊ o Bling (1 chamada; 2 se o produto ainda não tem o id guardado).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');   /* (17/12, 8b1b: os pedidos finalizados no checkout — finalizadosAgora) */
const path = require('path');
const G = require('../galpao-enderecos');
const { criar: criarEstoque, chaveSku, erroDoSku, medidaValida, MAX_DESFAZ: GE_MAX_DESFAZ } = require('../galpao-estoque');
const GPESOS = require('../galpao-pesos');   /* (12/12: o peso de cada produto, pro 🗺️ Mapa — lerArquivo, kgDaPeca) */
const GCAT = require('../galpao-catalogo');   /* (12/12: o volume e o custo de cada produto, pro 🗺️ Mapa — porId) */
const LOCBLING = require('./localizacoes-bling');   /* (12/12: o texto da localização no Bling — textoDoWms) */
const { separadoDaFila, criar: criarListasSep } = require('../galpao-separacao');   /* (06/12: o que a separação já tirou pros pedidos da fila — a aprovação desconta; 17/12, 8b1b: o livre de cada posição — a reposição) */
const FormaItem = require('../galpao-forma-item');   /* (23/12, 6g4d: as caixas fechadas e as soltas do produto, pro lugar que sobra) */
const GRP = require('../galpao-reposicao');   /* (17/12, passo 8b1b: ⬇️ a reposição de cada casa) */
const GJUN = require('../galpao-juntar');   /* (18/12, passo 8b2b1: 🧩 juntar e liberar espaço) */
const GTROCA = require('../galpao-troca');   /* (19/12, passo 8b3b: 🔁 a troca de lugar — a conta e a lista da semana) */
const GCIC = require('../galpao-ciclica');   /* (19/12, passo 8b4b: 🔢 a contagem cíclica) */
const GRES = require('../galpao-resultado');   /* (19/12, passo 10e1: 📈 o resultado de cada dia) */
const GMED = require('../galpao-medidas');   /* (15/12, passo 6b2: as medidas das posições — quanto cabe em cada uma) */
const GPAL = require('../galpao-palete');   /* (15/12, passo 6b2: capacidadeDoItem) */
const GJC = require('../galpao-ja-coube');   /* (16/12, passo 6c3: o que já coube — a conta passa a valer o que a equipe já guardou) */
const GCASA = require('../galpao-casa');   /* (16/12, passo 6f2b: as 🏠 casas — a escolha das duas empresas do galpão) */
const GFIX = require('../galpao-casas-fixas');   /* (17/12, passo 6f2c2: a 🏠 casa fixada pelo admin, por empresa) */
const GW = require('../galpao-guardar-onde');   /* (17/12, passo 6g2: 📥 onde guardar o que chega — a conta) */

const FILA_CACHE_MS = 30000;
/* 11/12 (WMS v151) — as caixas que entram JUNTO com a caixa nova do 🔖 (as iguais de um cadastro e as que estavam ali sem código): só o
   /localizacao-caixa-nova manda, por dentro (atender) — corpo vindo de fora (JSON) não carrega um Symbol */
const JUNTAS = Symbol('juntas');
/* 11/12 (WMS v153) — e o 🏷️ Etiquetar: a caixa principal também é uma das que estavam ali sem código (nenhuma caixa chega) */
const CONVERTE = Symbol('converte');
/* (v151) quantas caixas um cadastro do 🔖 faz de uma vez (as iguais + as que estavam ali sem código) */
const MAX_CAIXAS_CADASTRO = 100;
/* 09/12 (passo 5, v138) — 📏 o Sim da caixa master leva a medida dela (o dono: "1x por produto … qdo responde sim. Nao deixar pra
   depois"): a tela traz preenchida a desta posição ou a última conhecida do produto; sem ela, a contagem não vai */
const faltaMedida = () => ({ ok: false, falta_medida: true, erro: 'falta a medida da 📦 caixa master: largura × altura × profundidade, em cm' });

function criar(ctx) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'marca', 'readJson', 'CACHE_DIR', 'MANIFEST_FILE', 'CONFERIDOS_FILE']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-galpao-local: falta ' + n + ' no contexto');
  }
  const { prefixo, readBody, validarSessao, marca, readJson, CACHE_DIR, MANIFEST_FILE, CONFERIDOS_FILE } = ctx;
  /* 02/12 — a resposta sai pelo `json` de sempre; quando quem pede é a própria peça (juntar com a vizinha, ou a vizinha
     pedindo a esta), a resposta é ENTREGUE em vez de escrita (res._captura) */
  const json = (res, st, corpo) => (res && typeof res._captura === 'function' ? res._captura(st, corpo) : ctx.json(res, st, corpo));
  const agora = ctx.agora || (() => Date.now());
  /* a contagem do galpão DESTA empresa, na pasta de cache dela — aberta na 1ª requisição (montar a rota não mexe em disco) */
  let _estoque = null;
  const estoque = () => _estoque || (_estoque = criarEstoque({ arquivo: path.join(CACHE_DIR, 'galpao-estoque.json') }));
  /* 02/12 — a ÁREA DE DEFEITO (lib/galpao-planta › ehDefeito; a planta é uma só, a do galpão — ctx.ehDefeito só nos testes):
     a posição diz se é, o produto diz em quais dos lugares dele está, e mover entre ela e o estoque bom é recusado */
  const ehDefeito = typeof ctx.ehDefeito === 'function' ? ctx.ehDefeito : require('../galpao-planta').ehDefeito;
  /* Codex #1094 (P1 — a mesma regra da aprovação): a planta mudada pelo painel que não dá pra ler volta à do código, sem as
     áreas de defeito que o admin marcou; mover sem saber o que é defeito levaria o de defeito pro estoque bom calado */
  const defeitoMudouDesde = typeof ctx.defeitoMudouDesde === 'function' ? ctx.defeitoMudouDesde : require('../galpao-planta').defeitoMudouDesde;
  const erroDaPlanta = () => {
    try { return (typeof ctx.erroDaPlanta === 'function' ? ctx.erroDaPlanta() : require('../galpao-planta').ajustesInfo().erro) || null; }
    catch (e) { return String((e && e.message) || e); }
  };
  /* 01/01/2027 (GW07) — a mão alcança a posição, sem subir? → (codigo) => true | false | null (não se sabe), pelo mapa de agora — a mesma conta
     do 📥 Guardar (lib/galpao-esforco › pegaSemSubir). O mapa que não lê não para o ➡️ Mover: responde null */
  const alcancaDaqui = () => {
    if (typeof ctx.embaixoDe === 'function') return (c) => { try { return ctx.embaixoDe(c); } catch (e) { return null; } };
    const GESF = require('../galpao-esforco');
    let pos = {};
    try { pos = GESF.doGalpao().posicoes || {}; } catch (e) { console.warn('[galpao/mover] o mapa da altura não leu: ' + e.message); }
    return (c) => GESF.pegaSemSubir(pos[c]);
  };
  /* (GW07) a resposta do ➡️ Mover diz onde as soltas do produto já estão: só as posições em que a mão alcança e que estão na planta (até 2) —
     a 1ª resposta e a repetida (Codex #2718); dentro da área de defeito, nenhuma. → a mesma resposta */
  const ondeAsSoltas = (r, para, alcanca) => {
    const alvo = r && (r.no_alto ? r : r.juntou);
    if (!alvo) return r;
    alvo.soltas_em = ehDefeito(para) ? [] : (alvo.soltas_em || []).filter((c) => !foraDaPlanta(c) && alcanca(c) === true).slice(0, 2);
    if (r.no_alto) r.erro += alvo.soltas_em.length ? ' — as soltas dele estão em ' + alvo.soltas_em.join(' e em ') + ': leve pra lá (nada foi movido)' : ' (nada foi movido)';
    return r;
  };
  /* 03/12 — A POSIÇÃO QUE SAIU DA PLANTA (o nível que virou CHAPA, o prédio que perdeu um nível): a etiqueta velha pode
     continuar colada, e o cadastro de endereços ainda a conhece. Lançar ou mover PRA ela é recusado, dizendo o lugar certo;
     tirar DELA (o 🗑️, o ➡️ de lá pra outro lugar) continua valendo — é assim que o que sobrou lá sai. Com a planta mudada
     pelo painel ilegível não se recusa nada (a planta do código não sabe o que o admin mudou: nunca recusar no escuro).
     → null (pode) | { erro, certo? } */
  const posicaoNaPlanta = typeof ctx.posicaoNaPlanta === 'function' ? ctx.posicaoNaPlanta : require('../galpao-planta').posicaoNaPlanta;
  const foraDaPlanta = (cod) => {
    if (erroDaPlanta()) return null;
    let r = null;
    try { r = posicaoNaPlanta(cod); } catch (e) { r = null; }
    return r && r.existe === false ? { erro: r.erro + (r.certo ? ' (a etiqueta do ' + cod + ' saiu de uso: lance no ' + r.certo + ')' : ' — lance no lugar certo'), certo: r.certo || null } : null;
  };
  /* 02/12 — A FOTO de quem foi contado sem ela vem do índice do catálogo da empresa (lib/checkout/galpao-foto-indice: só
     lê o arquivo que o checkout já mantém — nenhuma chamada ao Bling). `ctx.lerIndiceEan` é opcional: sem ele, ou se a
     leitura falhar, o produto fica sem foto como antes — a tela nunca deixa de abrir por causa da foto.
     07/12 — A FOTO DO ÍNDICE VEM PRIMEIRO (o dono: "criar um mecanismo q atualize essas imagens, pra ficar sempre atualizado
     nessas frentes … pq não pega tudo de um lugar?"): o índice passou a ser atualizado toda madrugada com a foto do Bling
     (lib/checkout/fotos-catalogo) — a guardada na contagem é a foto do dia em que contaram e só vale pra quem não está nele */
  const _fotos = typeof ctx.lerIndiceEan === 'function' ? require('./galpao-foto-indice').criar({ lerIndice: ctx.lerIndiceEan, agora }) : null;
  const fotoDoIndice = (sku) => { try { return (_fotos && _fotos.fotoDe(sku)) || null; } catch (e) { return null; } };

  /* ── A FILA DE PEDIDOS por SKU → { SKU: { atendido, aguardando, pedidos } } ──
     ATENDIDO: o manifesto do checkout (é só o que está na situação ATENDIDO do Bling, na janela de 60 dias), menos os já
     conferidos e o Full; kit explode nos componentes como na separação (o snapshot já traz a qtd × a do kit).
     AGUARDANDO: a situação pra onde o F1 manda o pedido sem etiqueta — NÃO está no manifesto, então vem do Bling: a lista
     no máximo a cada 5 min, só quando a tela pede; os itens de cada pedido são lidos UMA vez (pedido não muda de itens),
     no máximo 25 por vez. Kit: pelo cache de kits do checkout da empresa; produto fora dele, pelo detalhe do Bling.
     O que não deu pra ler sai marcado (aguardando_incompleto) — a tela diz "pode ter mais", nunca um número mentindo. */
  /* (17/12, 8b1b — o Codex, #1390) `estrito`: a leitura que NÃO engole o erro. O readJson devolve o padrão pra qualquer erro (o manifesto
     estragado vira fila vazia, o pedido.json que não lê some da conta) — pra a aprovação e o mapeamento é "melhor esforço", mas a
     ⬇️ reposição decide a URGÊNCIA pela demanda: a fila lida pela metade faria a urgente virar normal (ou sumir), calada. Estrito: o
     arquivo que não existe é o padrão (fila nova, nenhum finalizado); o que existe e não lê (disco, conteúdo estragado, formato que não é
     um mapa), ou o pedido da fila sem o pedido.json legível com os itens, LANÇA — quem chama diz "a urgência não se sabe" */
  function lerEstrito(file, fb) {
    let txt;
    try { txt = fs.readFileSync(file, 'utf8'); }
    catch (e) { if (e && e.code === 'ENOENT') return fb; throw new Error(path.basename(String(file)) + ' não leu (' + ((e && e.code) || (e && e.message) || 'erro') + ')'); }
    try { return JSON.parse(txt); } catch (e) { throw new Error(path.basename(String(file)) + ' com o conteúdo estragado'); }
  }
  const ehMapa = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  /* 25/12 (auditoria do Codex A009 — "um pedido atendido ilegível desaparece da proteção da aprovação") o que o manifesto guarda do que
     PEGAR no pedido (`pick`, do mesmo ciclo que grava o pedido.json; kit já nos componentes): vale quando o pedido.json não lê — só se
     disser tudo (nenhum item sem SKU, quantidade em todos). Senão null */
  function itensDoManifesto(e) {
    const l = e && Array.isArray(e.pick) ? e.pick : [];
    if (!l.length || !Array.isArray(e.skus) || Number(e.itens) !== e.skus.length) return null;
    return l.every((x) => x && String(x.sku || '').trim() && Number(x.qtd) > 0) ? l.map((x) => ({ sku: x.sku, qtd: Number(x.qtd) })) : null;
  }
  /* `falhas`: o que NÃO deu pra ler (A009) — a leitura de "melhor esforço" segue com o resto, mas DIZ que falta: a fila sai marcada
     (atendido_incompleto) e a aprovação trata como produto com pedido em aberto. "Não li" nunca é "não tem pedido" */
  function filaAtendido(estrito) {
    let man, conf;
    const falhas = [];
    const ler = (arq, oque) => {
      try { const o = lerEstrito(arq, {}); if (ehMapa(o)) return o; } catch (e) { /* (o motivo é o mesmo pra quem lê a tela) */ }
      falhas.push(oque); return {};
    };
    if (estrito) {
      man = lerEstrito(MANIFEST_FILE, {}); conf = lerEstrito(CONFERIDOS_FILE, {});
      if (!ehMapa(man)) throw new Error('o manifesto não é um mapa de pedidos');
      if (!ehMapa(conf)) throw new Error('a lista de finalizados não é um mapa de pedidos');
    } else { man = ler(MANIFEST_FILE, 'a fila de pedidos do checkout'); conf = ler(CONFERIDOS_FILE, 'a lista de pedidos finalizados'); }
    const pedidos = {}, ids = new Set(Object.keys(man));
    for (const id of ids) {
      const e = man[id];
      if (!e || conf[id] || e.full_ml) continue;
      let snap = estrito ? lerEstrito(path.join(CACHE_DIR, String(id), 'pedido.json'), null) : readJson(path.join(CACHE_DIR, String(id), 'pedido.json'), null);
      if (!estrito && !(snap && Array.isArray(snap.itens))) snap = { itens: itensDoManifesto(e) };
      if (!snap || !Array.isArray(snap.itens)) {
        if (estrito) throw new Error('o pedido ' + String(id).slice(0, 20) + ' da fila sem o pedido.json com os itens');
        falhas.push('o pedido ' + String(e.numero || id).slice(0, 20)); continue;
      }
      const itens = [];
      for (const it of snap.itens) {
        if (it && it.tipo === 'kit' && Array.isArray(it.componentes) && it.componentes.length) for (const c of it.componentes) itens.push({ sku: c.sku, qtd: c.qtd });
        else if (it) itens.push({ sku: it.sku, qtd: it.qtd });
      }
      pedidos[id] = itens;
    }
    return { pedidos, ids, falhas };
  }

  const AG_LISTA_MS = 5 * 60000, AG_REFAZ_MS = 60000, AG_DETALHES_POR_VEZ = 25, AG_JANELA_DIAS = 60, AG_ESPERA_MS = 4000;
  const _agItens = new Map();          /* id do pedido → [{sku, qtd}] (já com o kit explodido) */
  let _agLista = null, _agEmVoo = null;
  let _agVersao = 0;                   /* muda a cada leitura do Bling que termina: a fila incompleta só é refeita aí */
  const dia = (t) => new Date(t).toISOString().slice(0, 10);
  const pausa = () => (typeof ctx.sleep === 'function' ? ctx.sleep(Number(ctx.PAUSA_MS) || 350) : Promise.resolve());
  function lerKits() { const k = readJson(path.join(CACHE_DIR, 'kit-estrutura.json'), null); return (k && k.kits && typeof k.kits === 'object') ? k.kits : {}; }

  async function itensDoPedidoAguardando(id, kits) {
    const r = await ctx.blingGet('/pedidos/vendas/' + encodeURIComponent(id));
    const ped = r && r.ok && r.data && r.data.data;
    if (!ped || !Array.isArray(ped.itens)) return null;
    const saida = [];
    for (const it of ped.itens) {
      const q = Number(it && it.quantidade || 0), prodId = it && it.produto && it.produto.id;
      let comps = prodId && Array.isArray(kits[prodId]) && kits[prodId].every((c) => c && c.sku) ? kits[prodId] : null;
      let prodLido = null;
      if (!comps && prodId && typeof ctx.produtoDetalhe === 'function') {
        await pausa();
        const prod = await ctx.produtoDetalhe(prodId);
        if (!prod) return null;                                     /* não sei se é kit: o pedido fica pra próxima */
        prodLido = prod;
        const est = prod.estrutura && Array.isArray(prod.estrutura.componentes) ? prod.estrutura.componentes : [];
        if (est.length) {
          comps = [];
          for (const c of est) {   /* o kit INTEIRO (Codex #1020): cortar deixava componente sem demanda e sem aviso */
            await pausa();
            const pc = await ctx.produtoDetalhe(c && c.produto && c.produto.id);
            if (!pc || !pc.codigo) return null;
            comps.push({ sku: pc.codigo, qtd: Number(c.quantidade || 1) });
          }
        }
      }
      if (comps && comps.length) { for (const c of comps) saida.push({ sku: c.sku, qtd: Number(c.qtd || 1) * q }); continue; }
      /* o SKU como o ciclo do checkout resolve (Codex #1020): o código do item, senão o do produto lido, senão o do
         produto no item. Sem nenhum, o pedido fica INCOMPLETO (pra próxima), nunca lido com a unidade sumida */
      const sku = (it && it.codigo) || (prodLido && prodLido.codigo) || (it && it.produto && it.produto.codigo) || '';
      if (!String(sku).trim()) return null;
      saida.push({ sku, qtd: q });
    }
    return saida;
  }

  async function atualizarAguardando() {
    const sit = Number(ctx.sitAguardando);
    const ids = [];
    let completa = true;
    for (let pag = 1; pag <= 3; pag++) {
      const r = await ctx.blingGet('/pedidos/vendas?idSituacao=' + sit + '&dataInicial=' + dia(agora() - AG_JANELA_DIAS * 86400000) +
        '&dataFinal=' + dia(agora() + 86400000) + '&limite=100&pagina=' + pag);
      const l = r && r.ok && r.data && Array.isArray(r.data.data) ? r.data.data : null;
      if (!l) { completa = false; break; }
      /* o filtro de situação é conferido aqui também: se o Bling ignorar o parâmetro, não entra pedido de outra situação */
      for (const p of l) if (p && p.id && p.situacao && Number(p.situacao.id) === sit) ids.push(String(p.id));
      if (l.length < 100) break;
      if (pag === 3) completa = false;
      await pausa();
    }
    /* lista que falhou (ou passou de 3 páginas) não prova que um pedido SAIU do aguardando: o que já se sabia continua */
    const todos = completa ? ids : [...new Set(ids.concat(_agLista ? _agLista.ids : []))];
    const kits = lerKits();
    let lidos = 0;
    for (const id of todos) {
      if (_agItens.has(id)) continue;
      if (lidos >= AG_DETALHES_POR_VEZ) break;
      lidos++;
      let itens = null;
      try { itens = await itensDoPedidoAguardando(id, kits); } catch (e) { itens = null; }
      if (itens) _agItens.set(id, itens);
      await pausa();
    }
    if (completa) for (const id of [..._agItens.keys()]) if (ids.indexOf(id) < 0) _agItens.delete(id);   /* saiu do AGUARDANDO */
    /* completa = a lista veio inteira E cada pedido dela tem os itens lidos (o que passou do teto ou falhou fica de fora);
       incompleta tenta de novo em 1 min, não em 5 */
    const inteira = completa && todos.every((id) => _agItens.has(id));
    _agLista = { t: inteira ? agora() : agora() - AG_LISTA_MS + AG_REFAZ_MS, ids: todos, completa: inteira };
    _agVersao++;   /* a lista e os itens desta leitura: a fila refaz com eles */
  }

  /* quem DISPARA a leitura espera no máximo AG_ESPERA_MS; quem chega com ela em andamento não espera: o bipe não pode
     ficar preso no Bling — o que faltar segue carregando por trás e aparece no próximo bipe */
  async function filaAguardando() {
    if (!ctx.sitAguardando || typeof ctx.blingGet !== 'function') return { ids: [], completa: false };
    if ((!_agLista || agora() - _agLista.t >= AG_LISTA_MS) && !_agEmVoo) {
      _agEmVoo = atualizarAguardando().catch(() => { _agLista = { t: agora() - AG_LISTA_MS + AG_REFAZ_MS, ids: _agLista ? _agLista.ids : [], completa: false }; _agVersao++; })
        .then(() => { _agEmVoo = null; });
      let relogio;
      await Promise.race([_agEmVoo, new Promise((ok) => { relogio = setTimeout(ok, AG_ESPERA_MS); })]);
      clearTimeout(relogio);
    }
    return _agLista ? { ids: _agLista.ids, completa: _agLista.completa && !_agEmVoo } : { ids: [], completa: false };
  }

  let _fila = null;
  async function fila() {
    if (_fila && agora() - _fila.t < FILA_CACHE_MS && !_fila.parcial) return _fila.m;
    const ag = await filaAguardando();
    /* incompleta é refeita assim que chega coisa NOVA do Bling — e só aí (revisão de 30/11): a lista da aprovação pede a
       fila de cada produto, e com o aguardando ainda chegando cada pedido relia o manifesto e o pedido.json de todos os
       pedidos em aberto (centenas de produtos × centenas de pedidos, numa requisição só) */
    if (_fila && _fila.parcial && !ag.completa && _fila.versao === _agVersao && agora() - _fila.t < FILA_CACHE_MS) return _fila.m;
    const at = filaAtendido();
    const m = {};
    const somar = (itens, tipo) => {
      const viu = new Set();
      for (const it of itens) {
        const k = chaveSku(estoque().skuDeHoje(it.sku)); if (!k || k === '(SEM SKU)') continue;   /* (30/12: o pedido de antes de o código mudar no Bling) */
        const x = m[k] || (m[k] = { atendido: 0, aguardando: 0, pedidos: 0 });
        x[tipo] += Number(it.qtd || 0);
        if (!viu.has(k)) { viu.add(k); x.pedidos++; }
      }
    };
    for (const id of Object.keys(at.pedidos)) somar(at.pedidos[id], 'atendido');
    /* um pedido que o F1 acabou de mover ainda pode estar no manifesto até a reconciliação: conta uma vez só */
    for (const id of ag.ids) if (!at.ids.has(id) && _agItens.has(id)) somar(_agItens.get(id), 'aguardando');
    _fila = { t: agora(), m, parcial: !ag.completa, versao: _agVersao, atendidos: new Set(Object.keys(at.pedidos)),
      falhou: at.falhas.length ? at.falhas.slice(0, 3).join(', ') + (at.falhas.length > 3 ? ' e mais ' + (at.falhas.length - 3) : '') : null };   /* (A009: guardado os mesmos 30 s — refazer a cada produto da lista leria a fila inteira centenas de vezes) */
    return m;
  }
  /* (06/12) `separado`: do atendido, o que a 📦 separação pela posição já tirou das posições (lib/galpao-separacao ›
     separadoDaFila) — a aprovação desconta (a peça não está mais na prateleira); a tela do Mapeamento mostra a fila como era. O
     caminho na hora de ler, como o do estoque (quem monta as rotas sem a pasta, pra conferir a ligação, não quebra) */
  const arqSeparacao = () => path.join(CACHE_DIR, 'galpao-separacao.json');
  /* 17/12 (passo 8b1b) — A DEMANDA DE AGORA de cada produto (`skus`: Set das chaves): as peças dos pedidos da FILA do checkout (o
     que filaAtendido lê — o kit já nos componentes, o conferido e o Full fora) menos o que a separação já tirou pra eles
     (separadoDaFila — a lista aberta e a fila são o mesmo pedido: cada pedido conta UMA vez, e o já separado não conta) → { SKU: peças }
     (o produto sem pedido não aparece: é 0). Local: não chama o Bling */
  function demandaDaFila(skus) {
    const at = filaAtendido(true), soma = {};
    for (const id of Object.keys(at.pedidos)) for (const it of at.pedidos[id]) {
      const k = chaveSku(estoque().skuDeHoje(it.sku));
      if (k && skus.has(k)) soma[k] = (soma[k] || 0) + Number(it.qtd || 0);
    }
    const ids = new Set(Object.keys(at.pedidos)), out = {};
    for (const k of Object.keys(soma)) out[k] = Math.max(0, soma[k] - Math.min(soma[k], separadoDaFila(arqSeparacao(), k, ids, (kk) => estoque().recontagensDe(kk), estoque().skusDeAntes(k))));
    return out;
  }
  /* (8b1b) as listas de separação desta empresa, pra ler o LIVRE de cada posição (lib/galpao-separacao › livres — a mesma regra da
     lista: o que as listas abertas reservaram não desce na reposição). Com os pedidos finalizados no checkout, como as rotas da
     separação (rotas-galpao-separacao › finalizadosAgora: o arquivo que ainda não existe é o registro vazio; o que não lê estoura) */
  function finalizadosAgora() {
    let txt;
    try { txt = fs.readFileSync(CONFERIDOS_FILE, 'utf8'); }
    catch (e) { if (e && e.code === 'ENOENT') return new Set(); throw new Error('não consegui ler os pedidos finalizados no checkout'); }
    let conf;
    try { conf = JSON.parse(txt); } catch (e) { conf = null; }
    if (!conf || typeof conf !== 'object' || Array.isArray(conf)) throw new Error('o registro dos pedidos finalizados no checkout está ilegível');
    return new Set(Object.keys(conf));
  }
  let _listasSep = null;
  const listasSep = () => _listasSep || (_listasSep = criarListasSep({ arquivo: arqSeparacao(), estoque: estoque(), ehDefeito, finalizados: finalizadosAgora }));
  /* 22/12 — a CAIXA 2 em diante do produto em mais de um volume (`GH1T-parte2`, lib/galpao-volume) não é produto do Bling: a fila de
     pedidos dela é a do produto (cada unidade vendida leva uma caixa de cada) */
  const GVOL = require('../galpao-volume');
  const caixaDe = (sku) => GVOL.parte(CACHE_DIR, sku);
  /* 22/12 — o PESO de cada linha: o do Bling (lib/galpao-pesos) com o de cada CAIXA do produto em mais de um volume por cima
     (lib/produto-volumes-caixas — o que o estoquista ou o admin informou): a linha da caixa 2+ pesa o que foi informado dela (sem
     informar, "sem peso"); a da caixa 1, o informado dela (sem informar, o do Bling — o produto inteiro). É o que o 🗺️ Mapa, a ⚖️
     trava, o 📥 Guardar e o ➡️ Mover somam: todos leem por aqui */
  const PVC = require('../produto-volumes-caixas'), PPM = require('../produto-peso-medida'), GMP = require('../galpao-medida-peca'), GCC = require('../galpao-caixas-conferir');
  const pesosDoGalpao = () => PVC.pesoComCaixas(CACHE_DIR, PPM.pesoComInformado(CACHE_DIR, GPESOS.lerArquivo(CACHE_DIR)));   /* (24/12: e o que o estoquista informou do produto sem peso no Bling) */
  async function filaDe(sku) {
    sku = estoque().skuDeHoje(GVOL.skuDoBling(CACHE_DIR, sku));
    const f = (await fila())[chaveSku(sku)] || { atendido: 0, aguardando: 0, pedidos: 0 };
    const separado = f.atendido > 0 ? Math.min(f.atendido, separadoDaFila(arqSeparacao(), sku, _fila.atendidos, (k) => estoque().recontagensDe(k), estoque().skusDeAntes(sku))) : 0;   /* (a recontagem da posição cobre o bipe de antes) */
    return Object.assign({}, f, separado ? { separado } : {}, _fila.parcial ? { aguardando_incompleto: true } : {}, _fila.falhou ? { atendido_incompleto: _fila.falhou } : {});
  }

  /* ── a FOTO do Bling na hora da contagem (a referência da aprovação) ──
     O saldo FÍSICO no depósito da empresa, pela mesma peça que a aprovação usa (estoque-entrada, que aqui só LÊ), e a
     fila de pedidos desse produto agora. Com prazo: um Bling parado não segura a contagem — sem a foto, a aprovação
     desse produto fica "sem a referência" (só um a um, contra o Bling de agora). A resposta espera até REF_ESPERA_MS;
     depois disso a foto segue por trás e é guardada quando chegar (se a contagem não tiver mudado de novo). */
  const REF_PRAZO_MS = Number(ctx.refPrazoMs) || 20000, REF_ESPERA_MS = Number(ctx.refEsperaMs) || 8000;
  let _libRef = null;
  const libRef = () => _libRef || (_libRef = require('./estoque-entrada').criar({ blingGet: ctx.blingGet,
    blingWrite: async () => ({ ok: false, erro: 'a referência da contagem só lê o Bling' }), PAUSA_MS: ctx.PAUSA_MS, sleep: ctx.sleep }));
  async function saldoDaContagem(codigo, idGuardado) {
    const dep = ctx.envDeposito ? String(process.env[ctx.envDeposito] || '').trim() : '';
    if (!dep) return { erro: 'depósito desta empresa não configurado (' + (ctx.envDeposito || '?') + ')' };
    if (typeof ctx.blingGet !== 'function') return { erro: 'o Bling não está ligado nesta empresa' };
    const ctl = new AbortController();
    let relogio;
    const prazo = new Promise((_, nao) => { relogio = setTimeout(() => { ctl.abort(); nao(new Error('o Bling não respondeu em ' + Math.round(REF_PRAZO_MS / 1000) + ' s')); }, REF_PRAZO_MS); });
    const ler = async () => {
      let id = /^\d+$/.test(String(idGuardado || '')) ? String(idGuardado) : null;
      if (!id) {
        const a = await libRef().acharProduto(GVOL.skuDoBling(CACHE_DIR, codigo), ctl.signal);   /* (22/12: a referência da caixa 2+ é o saldo do produto dela) */
        id = a && a.produto && a.produto.id ? String(a.produto.id) : null;
        if (!id) return { erro: (a && a.erro) || 'produto não achado no Bling' };
      }
      const s = await libRef().saldosNoDeposito([id], dep, ctl.signal);
      if (!s || !s.ok) return { erro: (s && s.erro) || 'não consegui ler o saldo no Bling' };
      return s.saldos[id] == null ? { erro: 'sem o saldo deste produto no depósito' } : { bling: s.saldos[id], deposito: dep, produto_id: id };   /* (12/12: e de qual depósito; 19/12, A008: e de qual CADASTRO do Bling — a aprovação só grava nele) */
    };
    try { return await Promise.race([ler(), prazo]); }
    catch (e) { return { erro: String((e && e.message) || e).slice(0, 160) }; }
    finally { clearTimeout(relogio); }
  }
  /* a fila NA HORA da foto (Codex #1024): sem o cache de 30 s — um pedido que entrou no manifesto há segundos já baixou
     o Bling que a foto lê; com a fila guardada de antes, a referência ficava "sem pedido" e a venda virava sobra que a
     aprovação não bloqueava */
  function filaAgora(sku) { _fila = null; return filaDe(sku); }
  async function tirarReferencia(rf) {
    const [f, s] = await Promise.all([
      filaAgora(rf.sku).catch(() => ({ atendido: 0, aguardando: 0, aguardando_incompleto: true })),
      saldoDaContagem(rf.sku, rf.produto_id),
    ]);
    /* (06/12) o atendido da foto é o que ainda pode estar na PRATELEIRA: sem o que a separação já tirou pra esses pedidos (a
       peça tirada pela lista é contagem nova — com o pedido dela ainda na fila, o produto ficava "com pedido em aberto") */
    return estoque().referencia({ sku: rf.sku, id: rf.id, bling: s.bling, erro: s.erro, deposito: s.deposito, produto_id: s.produto_id,
      fila: { atendido: Math.max(0, (f.atendido || 0) - (f.separado || 0)), aguardando: f.aguardando, incompleto: !!f.aguardando_incompleto, atendido_incompleto: f.atendido_incompleto } });
  }
  function referenciaDaResposta(rf) {
    if (!rf || !rf.id) return Promise.resolve(null);
    const foto = tirarReferencia(rf).catch(() => null);
    let relogio;
    return Promise.race([foto, new Promise((ok) => { relogio = setTimeout(() => ok(null), REF_ESPERA_MS); })]).finally(() => clearTimeout(relogio));
  }

  /* ── 03/12 — O SALDO DO PRODUTO NO BLING, DEPÓSITO POR DEPÓSITO (o card de lançar da tela) ──
     O dono, com o desenho do card: "coloquei Bling GERAL: e o número em verde. Isso é pra facilitar a visualização de mostrar
     qto estoque tem no Bling, e no depósito GERAL. Era legal fazer uma cor pra depósito DEFEITO e indicar ali também, mm
     esquema, mas outra cor". O card mostrava "Bling agora" — o saldo de TODOS os depósitos somados (rotas-contagem ›
     saldoAoVivo), que junta o bom com o de defeito. Aqui é o FÍSICO de cada depósito, pela mesma leitura da aprovação
     (estoque-entrada › saldosNoDeposito): o GERAL é o da contagem (<TAG>_DEPOSITO_GERAL); o DEFEITOS, a env
     <TAG>_DEPOSITO_DEFEITOS. Sem a env, o depósito do Bling com esse NOME (o dono: "o nome do depósito do bling é GERAL e o
     outro DEFEITOS, no plural" — o DEFEITO no singular também vale; sem diferença de maiúscula e espaço); nenhum, ou mais de
     um com o nome, é "esta empresa não tem o depósito" — nunca um chute (número errado é pior que ausente). A lista dos depósitos do Bling fica guardada por DEP_LISTA_MS. Produto da vizinha: a rota vai pra peça
     DELA (empresa=…), que lê o Bling dela com os depósitos dela.
     → { ok, sku, geral: { nome, saldo|null, erro? } | null, defeito: … | null }   (null = sem o depósito nesta empresa) */
  const DEP_LISTA_MS = Number(ctx.depListaMs) || 30 * 60 * 1000;
  let _depsBling = null;   /* { em, lista } */
  const nomeDep = (x) => String(x || '').trim().toUpperCase();
  async function depositoDe(env, nome, nomes, sinal) {
    const id = env ? String(process.env[env] || '').trim() : '';
    if (id) return { id, nome };
    /* (Codex #1096) a lista vai com o sinal do prazo: o Bling parado não deixa a consulta pendurada (e a próxima tenta de novo) */
    if (!_depsBling || agora() - _depsBling.em > DEP_LISTA_MS) _depsBling = { em: agora(), lista: await libRef().listarDepositos(sinal) };
    const achados = (_depsBling.lista || []).filter((d) => d && d.id != null && nomes.indexOf(nomeDep(d.descricao)) >= 0);
    return achados.length === 1 ? { id: String(achados[0].id), nome } : null;
  }
  /* o saldo de VÁRIOS produtos (ids do Bling) nos dois depósitos: UMA leitura por depósito pra todos (saldosNoDeposito
     lê 40 por chamada) → { <id>: { geral, defeito } } (cada um: { nome, saldo|null, erro? } | null = sem o depósito) */
  async function saldosDosIds(ids, sinal) {
    const noDeposito = async (env, nome, nomes) => {
      let dep;
      try { dep = await depositoDe(env, nome, nomes, sinal); } catch (e) { return { erro: 'não consegui ler os depósitos do Bling' }; }
      if (!dep) return null;
      const s = await libRef().saldosNoDeposito(ids, dep.id, sinal).catch((e) => ({ ok: false, erro: String((e && e.message) || e) }));
      if (!s || !s.ok) return { erro: String((s && s.erro) || 'não consegui ler o saldo no Bling').slice(0, 160) };
      return { mapa: s.saldos || {} };
    };
    const g = await noDeposito(ctx.envDeposito, 'GERAL', ['GERAL']);
    const d = await noDeposito(ctx.envDepositoDefeito, 'DEFEITOS', ['DEFEITOS', 'DEFEITO']);
    const um = (dep, nome, id) => (!dep ? null : dep.erro ? { nome, saldo: null, erro: dep.erro }
      : dep.mapa[id] == null ? { nome, saldo: null, erro: 'sem o saldo deste produto no depósito' } : { nome, saldo: dep.mapa[id] });
    const r = {};
    for (const id of ids) r[id] = { geral: um(g, 'GERAL', id), defeito: um(d, 'DEFEITOS', id) };
    return r;
  }
  /* a leitura com o PRAZO (um Bling parado não segura a tela): passado REF_PRAZO_MS, tudo é cancelado e vira erro dito */
  async function comPrazoDoBling(ler) {
    const ctl = new AbortController();
    let relogio;
    const prazo = new Promise((_, nao) => { relogio = setTimeout(() => { ctl.abort(); nao(new Error('o Bling não respondeu em ' + Math.round(REF_PRAZO_MS / 1000) + ' s')); }, REF_PRAZO_MS); });
    try { return await Promise.race([ler(ctl.signal), prazo]); }
    catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
    finally { clearTimeout(relogio); }
  }
  async function saldosPorDeposito(codigo) {
    if (typeof ctx.blingGet !== 'function') return { ok: false, erro: 'o Bling não está ligado nesta empresa' };
    return comPrazoDoBling(async (sinal) => {
      const a = await libRef().acharProduto(GVOL.skuDoBling(CACHE_DIR, codigo), sinal);   /* (22/12: o saldo da caixa 2+ é o do produto dela) */
      const id = a && a.produto && a.produto.id ? String(a.produto.id) : null;
      if (!id) return { ok: false, erro: (a && a.erro) || 'produto não achado no Bling' };
      const s = (await saldosDosIds([id], sinal))[id];
      return { ok: true, sku: codigo, geral: s.geral, defeito: s.defeito };
    });
  }
  /* 03/12 — o saldo no Bling de TODOS os produtos de uma posição (o dono, com o print da lista "Já está nesta posição": "aqui
     q me referi a também mostrar o estoque do Bling"). Os produtos são os que ESTA empresa tem contados ali (os da vizinha,
     a tela pede pra peça dela). O id do Bling é o que ficou guardado na contagem (veio da busca do produto); sem ele, a
     busca pelo código. Um produto que o Bling não acha não derruba os outros: ele vem com o erro dele. TODOS os produtos da
     posição (Codex #1098: com um teto, o 31º ficava sempre sem número) — a leitura do saldo já vai em lotes de 40
     (saldosNoDeposito) e o prazo do Bling vale pra resposta inteira.
     → { ok, saldos: { <sku como está na posição>: { geral, defeito } | { erro } } } */
  async function saldosDaPosicaoNoBling(endereco) {
    if (typeof ctx.blingGet !== 'function') return { ok: false, erro: 'o Bling não está ligado nesta empresa' };
    const r = estoque().doEndereco(endereco);
    if (!r.ok) return r;
    const itens = r.itens.filter((x) => x && x.sku);
    return comPrazoDoBling(async (sinal) => {
      const saldos = {}, idDe = {};
      for (const x of itens) {
        let id = /^\d+$/.test(String(x.id || '')) ? String(x.id) : null;
        if (!id) {
          const a = await libRef().acharProduto(GVOL.skuDoBling(CACHE_DIR, x.sku), sinal).catch((e) => ({ erro: String((e && e.message) || e).slice(0, 160) }));
          id = a && a.produto && a.produto.id ? String(a.produto.id) : null;
          if (!id) { saldos[x.sku] = { erro: (a && a.erro) || 'produto não achado no Bling' }; continue; }
        }
        idDe[x.sku] = id;
      }
      const ids = Object.keys(idDe).map((s) => idDe[s]);
      const porId = ids.length ? await saldosDosIds(ids, sinal) : {};
      for (const sku of Object.keys(idDe)) saldos[sku] = porId[idDe[sku]];
      return { ok: true, saldos };
    });
  }

  /* ── o campo "localização" do produto no Bling (Codex #1020) ──
     Sobe DO SERVIDOR, numa fila desta empresa (uma escrita por vez), e cada escrita lê a contagem MAIS NOVA na hora em
     que vai escrever: dois estoquistas lançando o mesmo produto em lugares diferentes nunca deixam o Bling com a lista
     velha — a última escrita é sempre a do estado de agora. Pedido pro mesmo produto que ainda está esperando a vez
     não entra de novo (pega a mesma escrita, que vai ler o estado mais novo). Resposta em até 8 s: depois disso a tela diz
     que segue subindo. 12/12 — o TEXTO (o dono: "Sempre tem q tá ajustado"; "Apenas coloque um / ou ; separando as
     posições"; o Bling aceita 50 caracteres): lib/checkout/localizacoes-bling › textoDoWms — e o produto que zerou em todos
     os lugares grava "SEM ESTOQUE" ("Se zerou em todos lugares, aí sim, limpa a localização no Bling … ou alguma sinalização
     SEM ESTOQUE"; antes, o Bling ficava com a posição velha). O produto que o WMS NUNCA contou (sem lugar e sem o "zerado")
     não é mexido — a localização de antes fica (o dono: "Se já tiver a posição ou posições novas no WMS, sim, apaga lá no Bling";
     Codex #1275: o "Tentar de novo" de um SKU nunca contado gravava SEM ESTOQUE) */
  const BLING_ESPERA_MS = Number(ctx.blingEsperaMs) || 8000;
  /* o PRAZO da escrita (Codex #1020): um Bling que nunca responde não pode prender a fila da empresa inteira — passado
     o prazo, a consulta e a gravação são canceladas e a fila anda (gravar a localização de novo depois é inofensivo:
     ela é o texto inteiro, não soma) */
  const BLING_PRAZO_MS = Number(ctx.blingPrazoMs) || 30000;
  let _filaBling = Promise.resolve();
  const _esperandoBling = new Map();
  async function escreverBling(k, quem) {
    if (caixaDe(k)) return { ok: true, mantida: true, caixa: true };   /* (22/12) a caixa 2+ não é produto do Bling: não tem localização lá */
    if (typeof ctx.salvarLocalizacao !== 'function') return { ok: false, erro: 'a gravação da localização no Bling não está ligada nesta empresa' };
    const r = estoque().ondeEsta(k);
    if (!r.ok) return { ok: false, erro: r.erro };
    if (!r.locais.length && !r.zerado) return { ok: true, mantida: true };
    const localizacao = LOCBLING.textoDoWms(r.locais);
    let w, relogio;
    const ctl = new AbortController();
    const prazo = new Promise((ok) => { relogio = setTimeout(() => { ctl.abort(); ok({ ok: false, erro: 'o Bling não respondeu em ' + Math.round(BLING_PRAZO_MS / 1000) + ' s — tente de novo' }); }, BLING_PRAZO_MS); });
    try { w = await Promise.race([ctx.salvarLocalizacao(r.codigo || k, localizacao, quem, ctl.signal), prazo]); }
    catch (e) { return { ok: false, erro: 'não consegui gravar no Bling: ' + String((e && e.message) || e).slice(0, 160) }; }
    finally { clearTimeout(relogio); }
    return w && w.ok ? { ok: true, localizacao } : { ok: false, erro: (w && w.erro) || 'o Bling não confirmou a gravação' };
  }
  function subirBling(sku, quem) {
    const k = chaveSku(sku);
    if (_esperandoBling.has(k)) return _esperandoBling.get(k);
    const vez = _filaBling.then(() => { _esperandoBling.delete(k); return escreverBling(k, quem); });
    _esperandoBling.set(k, vez);
    _filaBling = vez.catch(() => {});
    return vez;
  }
  async function blingDaResposta(sku, quem) {
    let relogio;
    const r = await Promise.race([subirBling(sku, quem), new Promise((ok) => { relogio = setTimeout(() => ok(null), BLING_ESPERA_MS); })]);
    clearTimeout(relogio);
    return r || { ok: false, pendente: true, erro: 'o Bling está demorando — a localização segue subindo sozinha' };
  }

  /* kit não se conta: na 1ª vez que o SKU entra no galpão, pergunta ao Bling (uma vez por produto, não por bipe) — o ✏️ lançar e
     (10/12, v144) a 📦 caixa com código que nasce → { kit: <o corpo do 400> } | { nao_conferido: true } (não deu pra perguntar
     agora: entra e fica marcado) | {} */
  async function perguntaDeKit(sku) {
    if (!sku || typeof ctx.ehKitNoBling !== 'function') return {};
    if (caixaDe(sku)) return {};   /* (22/12) a caixa 2+ de um produto marcado: não é kit, e o Bling não conhece o código dela */
    const ja = estoque().ondeEsta(sku);
    if (!(ja.ok && ja.total === 0)) return {};
    let k = null;
    try { k = await ctx.ehKitNoBling(sku); } catch (er) { k = null; }
    if (k && k.kit) {
      const comps = (k.componentes || []).map((c) => c.sku || c.codigo || c.nome).filter(Boolean);
      return { kit: { ok: false, kit: true, componentes: k.componentes || [], erro: sku + ' é ' + (k.motivo === 'pai-de-variacao' ? 'pai de variação (grade)' : 'kit') +
        ' — o estoque é dos ' + (k.motivo === 'pai-de-variacao' ? 'produtos da grade' : 'componentes') + (comps.length ? ': conte ' + comps.join(', ') : '') } };
    }
    if (k && k.sabido) return {};
    /* 30/12 — não achou o produto: o cadastro pode ter sido EXCLUÍDO no Bling (lib/checkout/cadastro-antes-de-contar) — esse não entra no galpão */
    const sc = await require('./cadastro-antes-de-contar').semCadastro(estoque().skuDeHoje(sku), ctx.blingGet, ctx.blingEsperaMs);
    return sc ? { kit: { ok: false, sem_cadastro: true, erro: sc.erro } } : { nao_conferido: true };
  }

  /* 11/12 (Codex, revisão de 11/12, item 2) — a caixa GUARDADA cujas etiquetas não entraram na fila (o servidor caiu depois de guardar e
     antes da fila, ou a fila não gravou): entram agora as que NUNCA entraram (a impressa não sai de novo — lib/galpao-lpn › etiqueta),
     com o que a caixa tem agora. Fecha o recibo quando todas estão na fila. → os erros (texto), [] = tudo certo */
  function filaQueFaltou(LPN, codigos, pedido, quem) {
    const erros = [], vc = estoque().verCaixas(codigos);
    if (!vc.ok) return [vc.erro];
    for (const cod of codigos) {
      const et = LPN.etiqueta(cod);
      if (!et.ok) { erros.push(cod + ': ' + et.erro); continue; }
      if (et.estado) continue;
      const cx = vc.caixas[cod] || {};
      const f = LPN.porNaFila({ codigo: cod, sku: cx.sku, pecas: cx.pecas, medida: cx.medida, endereco: cx.endereco, empresa: EU, quem, agora: agora() });
      if (!f.ok) erros.push(cod + ': ' + f.erro);
    }
    if (!erros.length) LPN.marcarPedido({ pedido, estagio: 'pronto' });
    return erros;
  }

  /* (17/12, 6g2) o item de uma posição como o detalhe de /localizacao-casas o mostra (a forma: quantas, caixa master, peças por caixa, a
     medida, caixa com código) — (18/12, 8b1d1) o mesmo pro ⬇️ fazer refazer a conta da casa com o estoque de agora */
  const itemDoDetalhe = (it) => Object.assign({ sku: chaveSku(it.sku), qtd: it.qtd, master: it.master === true ? true : it.master === false ? false : null },
    Number.isInteger(it.por_caixa) ? { por_caixa: it.por_caixa } : {}, it.medida ? { medida: it.medida } : {}, Array.isArray(it.lpn) && it.lpn.length ? { lpn: true } : {},
    it.master === true && Number.isInteger(it.soltas) && it.soltas > 0 ? { soltas: it.soltas } : {});   /* (23/12, 6g4d: as soltas junto das caixas) */
  function enderecoCadastrado(cod) {
    const b = G.buscar(cod);
    if (!b.ok) return { erro: b.erro, st: /inválido/.test(b.erro) ? 400 : 500 };   /* cadastro ilegível é do servidor, não do pedido */
    if (!b.endereco) return { erro: (b.codigo || cod) + ' não está cadastrado — imprima a etiqueta em 🏷️ Endereços primeiro' };
    return { endereco: b.endereco };
  }

  /* ── 02/12 — A VIZINHA NO GALPÃO (lib/checkout/galpao-vizinha) ──
     O dono: "tanto GOOD, quanto funcionário da GIRASSOL, podem acessar e ter os dois mundos de produtos no WMS pra incluir
     estoque". A tela é uma; o dado fica com a DONA do produto: o que é da vizinha é lido e gravado pela peça DELA (a
     contagem, o Bling, o histórico dela). `empresa` no pedido diz de quem é o produto; sem ela, é desta empresa.
     ctx.vizinha() → { id, nome, local: { atender } } | null (sem par, ou a peça dela ainda não montou) */
  const EU = String(ctx.empresaId || '');
  /* 04/12 (2) — os pedidos que gravam numa posição (a posse: ver o rotasGalpaoLocal) e as posições de cada um */
  const POSSE_ROTAS = ['/localizacao-definir', '/localizacao-mover', '/localizacao-desfazer', '/localizacao-caixa-guardar', '/localizacao-caixa-tirar', '/localizacao-caixa-apagar', '/localizacao-caixa-nova'];   /* (10/12, v144: a 📦 caixa com código; v148: e o 🗑️ apagar dela; v149: a nova do Mapeamento) */
  POSSE_ROTAS.push('/localizacao-repor');   /* (17/12, 8b1d1: o ⬇️ abrir a caixa na casa — a posição dela e a casa) */   /* (10/12, v144: a 📦 caixa com código; v148: e o 🗑️ apagar dela; v149: a nova do Mapeamento) */
  function recusarOcupada(res, oc) {
    json(res, 409, { ok: false, ocupada: oc, erro: oc.map((x) => x.codigo + ' está com ' + x.quem).join('; ') + ' — pra lançar, tire ' + (oc.length === 1 ? 'ele' : 'eles') + ' da posição (nada foi gravado)' });
    return true;
  }
  /* Codex #1130: entre a conferência (rotasGalpaoLocal) e a gravação pode haver espera — a pergunta de kit ao Bling, no
     produto que entra no galpão pela 1ª vez —, e outra pessoa pode pegar a posição nesse meio. `posse` ({ codigos, empresa,
     quem }, de quem chamou) vai até o núcleo (desta empresa ou da vizinha) e é conferida de novo NA HORA de gravar */
  function posseMudou(res, posse) {
    if (!posse) return false;
    const oc = require('../galpao-presenca').ocupadas(posse.codigos, { empresa: posse.empresa, quem: posse.quem, agora: typeof ctx.agora === 'function' ? ctx.agora() : Date.now() });
    return oc.length ? recusarOcupada(res, oc) : false;
  }
  /* gravou: quem mais está nas posições fica sabendo que os números mudaram (lib/galpao-presenca › lancou — Codex #1130) */
  /* depois de todo lançamento que mexeu na contagem daqui: a presença (quem lançou onde) e (19/12, passo 8b3c) a 🔁 troca da semana
     que esse lançamento terminou ganha a casa nova (casasDasTrocas — o que falha não desfaz o lançamento, que já foi) */
  async function avisarQueLancou(posse, quem) {
    if (posse) require('../galpao-presenca').lancou(posse.codigos, { empresa: posse.empresa, quem: posse.quem, agora: typeof ctx.agora === 'function' ? ctx.agora() : Date.now() });
    try { await casasDasTrocas(quem); } catch (e) { console.log('[WMS] 🔁 a casa das trocas não foi conferida: ' + ((e && e.message) || e)); }
  }
  /* 21/12 (passo 6h2 do norte do estoque) — ⚖️ A TRAVA DO PESO: o que vai entrar em `para` (`entra`: { qtd, kg }) cabe no limite do dono
     (lib/galpao-peso-trava)? Soma o que já está na unidade (o palete, ou a bandeja inteira) DESTA empresa e da VIZINHA (o /localizacao-ver
     dela, com o `kg` de cada item). `de` na mesma unidade: o peso não muda (passa). → { passa: true, aviso? } | { passa: false, erro }.
     Só o que se SABE passar do limite recusa; o que não se sabe (a vizinha fora, produto sem peso, os pesos que não leram) passa com o
     aviso. A planta que não lê: passa sem dizer nada (o limite é por nível — sem a planta, não se sabe o nível de quê) */
  async function conferirPeso(quem, para, entra, de) {
    let pr = null;
    try { const m = /^([A-Z]{1,2}-\d{2})-/.exec(String(para || '').toUpperCase()); pr = m ? require('../galpao-planta').predio(m[1]) : null; } catch (e) { pr = null; }
    let lims = null;   /* (21/12, 6h4: os limites digitados no painel; sem conseguir ler, os do código) */
    try { lims = require('../galpao-planta').limitesPeso().limites; } catch (e) { lims = null; }
    const u = require('../galpao-peso-trava').unidade(pr, para, lims);
    if (!u || !u.limite) return { passa: true };
    if (de && u.codigos.indexOf(String(de).toUpperCase()) >= 0) return { passa: true };
    const itens = [];
    const pz = pesosDoGalpao();
    for (const c of u.codigos) {
      const r = estoque().doEndereco(c);
      if (!r.ok) { itens.push({ qtd: 1 }); continue; }   /* (a contagem que não lê: o peso daqui não se sabe — sem o `kg`) */
      for (const it of r.itens) itens.push(pz.ok ? { qtd: it.qtd, kg: GPESOS.kgDaPeca(pz.skus[chaveSku(it.sku)], it.id) } : { qtd: it.qtd });
    }
    let faltou = null;
    const v = vizinha();
    if (v) {
      for (const c of u.codigos) {
        const o = await daVizinha(v, quem, '/localizacao-ver', 'GET', { codigo: c });
        if (!(o.st === 200 && o.corpo && o.corpo.ok === true && Array.isArray(o.corpo.itens))) { faltou = v.nome; break; }
        for (const it of o.corpo.itens) itens.push('kg' in it ? { qtd: it.qtd, kg: it.kg } : { qtd: it.qtd });
      }
    }
    const r = require('../galpao-peso-trava').conferir({ limite: u.limite, itens, entra, faltou, nome: u.nome });
    return r.passa ? Object.assign({ passa: true }, r.aviso ? { aviso: r.aviso } : {}) : { passa: false, erro: r.erro, kg: r.kg, limite: u.limite.kg };
  }
  /* 24/12 (6h3, 2ª parte) — ⚖️ O LIMITE DE PESO nas sugestões que MOVEM (a ⬇️ reposição, o 🧩 juntar, a 🔁 troca): quantos kg a unidade de
     cada posição ainda aguenta (lib/galpao-peso-trava › restoDe — a mesma régua e os mesmos limites da trava). O daqui, lido na hora; o da
     vizinha, do que ela respondeu nesta conta (`corpoVz`: o /localizacao-casas dela com o detalhe — a área de defeito, em `pesam`). O que
     não se sabe não tira nada: quem segura é a trava. A contagem daqui é lida UMA vez por conta (o Codex, #1719: cada leitura abre o arquivo
     inteiro): conta nova, pesoDasSugestoes nova. O peso de uma peça é o do item daquela posição (o ID dele: o mesmo SKU pode estar contado com
     o ID de um cadastro antigo em outra — o Codex, #1719). → { peso(codigo), kgPeca(sku, codigo) } */
  function pesoDasSugestoes(corpoVz) {
    const T = require('../galpao-peso-trava'), GPL = require('../galpao-planta'), pz = pesosDoGalpao();
    let lims = null, contado = null;
    const lidos = new Map();
    try { lims = GPL.limitesPeso().limites; } catch (e) { lims = null; }
    const daqui = (c) => { if (!contado) { const r = estoque().porPosicao(); contado = r.ok ? r.posicoes : {}; } return contado[c] || []; };
    const kgDe = (k, id) => { const kg = pz.ok ? GPESOS.kgDaPeca(pz.skus[k], id) : null; return kg > 0 ? kg : null; };
    const itensDe = (c) => {
      const vz = corpoVz || {};
      return daqui(c).map((it) => ({ qtd: it.qtd, kg: kgDe(chaveSku(it.sku), it.id) })).concat((vz.itens && vz.itens[c]) || [], (vz.pesam && vz.pesam[c]) || []);
    };
    return {
      peso(codigo) {
        if (!lidos.has(codigo)) {
          let w = null;
          try { const m = /^([A-Z]{1,2}-\d{2})-/.exec(codigo); w = m ? T.restoDe({ predio: GPL.predio(m[1]), codigo, limites: lims, itensDe }) : null; } catch (e) { w = null; }
          lidos.set(codigo, w);
        }
        return lidos.get(codigo);
      },
      kgPeca(sku, codigo) { const k = chaveSku(sku), it = daqui(codigo).find((x) => chaveSku(x.sku) === k); return it ? kgDe(k, it.id) : null; }
    };
  }
  /* o que entra pelo ➡️ Mover: a quantidade (sem ela, tudo o que está em `de`) e o peso de uma peça, do produto DESTA empresa em `de` */
  function entraDoMover(de, sku, qtd) {
    const r = estoque().doEndereco(de);
    const k = chaveSku(sku), it = r.ok ? r.itens.find((x) => chaveSku(x.sku) === k) : null;
    if (!it) return null;
    const q = qtd == null || qtd === '' ? it.qtd : Number(qtd);
    if (!(q > 0)) return null;
    const pz = pesosDoGalpao();
    return pz.ok ? { qtd: q, kg: GPESOS.kgDaPeca(pz.skus[k], it.id) } : { qtd: q };
  }
  async function posicoesDoLancamento(rota, corpo, dona, v, quem) {
    if (rota === '/localizacao-definir') return [corpo.codigo];
    if (rota === '/localizacao-mover') return [corpo.de, corpo.para];
    if (rota === '/localizacao-repor') return [corpo.de, corpo.para];   /* (17/12, 8b1d1: a posição da caixa e a casa) */
    if (rota === '/localizacao-caixa-guardar') return [corpo.de, corpo.codigo].filter(Boolean);
    if (rota === '/localizacao-caixa-nova') return [corpo.codigo].filter(Boolean);   /* (v149: a caixa nasce nesta posição) */   /* (v144: onde a tela viu a caixa e pra onde ela vai — o núcleo confere que ela ainda está lá) */
    if (rota === '/localizacao-caixa-tirar' || rota === '/localizacao-caixa-apagar') return [corpo.de].filter(Boolean);
    /* o desfazer: as posições do lançamento que ele desfaz (o da vizinha, na lista dela) */
    const r = v && dona === v.id ? await daVizinha(v, quem, '/localizacao-desfazer', 'GET', {}) : await atender(quem, '/localizacao-desfazer', 'GET', {});
    const alvo = r.st === 200 && r.corpo && Array.isArray(r.corpo.lista) ? r.corpo.lista.find((x) => x.id === String(corpo.id || '')) : null;
    return alvo ? (alvo.celulas || []).map((c) => c.endereco) : [];
  }
  const vizinha = () => { let v = null; try { v = typeof ctx.vizinha === 'function' ? ctx.vizinha() : null; } catch (e) { v = null; } return v && v.id && v.id !== EU ? v : null; };
  /* esta peça respondendo SEM a sessão (quem chama já validou a dele) e sem escrever na resposta → { st, corpo }.
     05/12 — `deEmpresa`: a empresa de quem pede (a vizinha diz a dela): a pessoa é a empresa + o nome (galpao-estoque › conta) */
  async function atender(quem, rota, method, params, corpo, posse, deEmpresa) {
    let fora = null;
    const res = { _captura: (st, c) => { fora = { st, corpo: c }; } };
    await nucleo({ headers: {} }, res, { pathname: prefixo + rota, searchParams: new URLSearchParams(params || {}) }, method, String(quem || ''), corpo == null ? {} : corpo, posse, deEmpresa);
    return fora || { st: 500, corpo: { ok: false, erro: 'a localização não respondeu' } };
  }
  /* a vizinha respondendo → { st, corpo } (nunca estoura: fora do ar = erro dito) */
  async function daVizinha(v, quem, rota, method, params, corpo, posse) {
    if (!v.local || typeof v.local.atender !== 'function') return { st: 503, corpo: { ok: false, erro: 'o WMS da ' + v.nome + ' não está no ar' } };
    try { return await v.local.atender(quem, rota, method, params, corpo, posse, EU); }
    catch (e) { return { st: 500, corpo: { ok: false, erro: String((e && e.message) || e).slice(0, 160) } }; }
  }
  const carimbo = (v) => ({ empresa: v.id, empresa_nome: v.nome });
  const carimbar = (x, v) => (x && typeof x === 'object' ? Object.assign(x, carimbo(v)) : x);
  /* o que a vizinha respondeu, com o nome dela em tudo que é DO PRODUTO (a tela mostra de quem é e devolve no próximo pedido) */
  function respostaDaVizinha(v, r) {
    const c = r.corpo && typeof r.corpo === 'object' ? r.corpo : { ok: false, erro: 'resposta inválida da ' + v.nome };
    carimbar(c, v); carimbar(c.lancamento, v); carimbar(c.item, v); carimbar(c.ultimo, v);
    return c;
  }

  /* o que não leu em cada empresa na escolha das casas (o giro, as fixadas, as configurações), dito — a ⬇️ reposição e o 🧩 juntar */
  function avisosDasCasas(j) {
    const avisos = [];
    for (const e of j.empresas) {
      if (e.giro_erro) avisos.push('o giro da ' + e.nome + ' não leu (' + String(e.giro_erro).slice(0, 120) + '): as casas dela ficam de fora');
      if (e.fixas_erro) avisos.push('as casas fixadas da ' + e.nome + ' não leram (' + String(e.fixas_erro).slice(0, 120) + '): vale a sugestão');
      if (e.config_erro) avisos.push('as ⚙️ Configurações da ' + e.nome + ' não leram: conta como inventário andando');
    }
    return avisos;
  }

  /* 17/12 (passo 8b1b; 8b1d1: a mesma conta serve o ⬇️ fazer — o POST /localizacao-repor confere a caixa bipada contra ela) — ⬇️ A
     REPOSIÇÃO de cada casa DESTA empresa, agora → { st, corpo } (o corpo do GET /localizacao-reposicao). Sem a sessão (quem chama já
     validou a dele) */
  async function reposicaoAgora(quem) {
    const v = vizinha();
    const meu = await atender(quem, '/localizacao-casas', 'GET', { detalhe: '1' });
    if (meu.st !== 200 || !meu.corpo || meu.corpo.ok !== true) return meu;
    const partes = [{ id: EU, nome: String(ctx.empresaNome || EU), corpo: meu.corpo }];
    if (v) {
      const o = await daVizinha(v, quem, '/localizacao-casas', 'GET', { detalhe: '1' });
      if (!(o.st === 200 && o.corpo && o.corpo.ok === true && o.corpo.itens)) {
        return { st: 502, corpo: { ok: false, erro: 'sem a resposta da ' + v.nome + ' (' + String((o.corpo && o.corpo.erro) || 'sem resposta').slice(0, 160) + '): as casas são escolhidas com as duas empresas — sem ela, nenhuma reposição é proposta' } };
      }
      partes.push({ id: v.id, nome: v.nome, corpo: o.corpo });
    }
    const mapa = mapaCadastrado(), med = medidasDoGalpao();
    if (!mapa.ok) return { st: mapa.status || 500, corpo: { ok: false, erro: mapa.erro } };
    const capacidade = (emp, s, codigo, caixa) => {
      if (!med || !caixa || !caixa.medida) return null;
      const c = GPAL.capacidadeDoItem(med, codigo, { sku: s, master: true }, caixa, undefined, null);
      return c && Number.isInteger(c.caixas) ? c.caixas : null;
    };
    const j = GCASA.juntar(partes, { posicoes: mapa.posicoes, capacidade });
    const minhas = j.casas.filter((c) => c.empresa === EU), skus = minhas.map((c) => c.sku);
    const avisos = avisosDasCasas(j);
    let demanda = null;
    try { demanda = demandaDaFila(new Set(skus)); }
    catch (e) { avisos.push('a fila do checkout não leu (' + String((e && e.message) || e).slice(0, 120) + '): a urgência não se sabe — só o mínimo vale'); }
    let lv;
    try { lv = listasSep().livres(skus); } catch (e) { lv = { ok: false, erro: String((e && e.message) || e) }; }
    if (!lv || !lv.ok) {
      return { st: 500, corpo: { ok: false, erro: 'o que está livre em cada posição não leu (' + String((lv && lv.erro) || 'erro desconhecido').slice(0, 160) + '): sem saber o que as listas reservaram, nenhuma reposição é proposta' } };
    }
    /* (o Codex, #1390) a casa leva o TIPO da posição: a fixada pode ter outro produto contado (`outros`, das duas empresas) — no
       porta-palete nada desce pra lá; na estante com 1 outro (D6), só até o alvo, dito (a mesma regra do 📥 Guardar) */
    const casas = j.casas.map((c) => Object.assign({}, c, { tipo: mapa.posicoes[c.codigo] ? mapa.posicoes[c.codigo].tipo || null : null }));
    const pesos = () => pesoDasSugestoes(partes[1] && partes[1].corpo);   /* (24/12, 6h3: o ⬇️ fazer pede outra, com a contagem de novo) */
    const r = GRP.daEmpresa(Object.assign({ empresa: EU, casas, itens: meu.corpo.itens, demanda, livres: lv.livres }, pesos()));
    return { st: 200, corpo: Object.assign({ ok: true, reposicoes: r.reposicoes, cobertas: r.cobertas, casas: minhas.length, avisos, inventario_terminado: j.inventario_terminado },
      mapa.aviso || !med ? { medidas_erro: mapa.aviso || 'as medidas das posições não leram' } : {}),
      interno: { casas, demanda, pesos } };   /* (8b1d1: o ⬇️ fazer refaz a conta da casa com o estoque de agora — não vai na resposta) */
  }

  /* 19/12 (passo 8b3b) — O GALPÃO DAS DUAS, como o 🧩 juntar e a 🔁 troca leem (a mesma leitura, uma peça): as casas (a escolha das
     duas — lib/galpao-casa › juntar), o que está em cada posição com a conta do quanto cabe (o 📏 espaço daqui e o da vizinha — sem
     ela, nada: a posição pode ter o dela, 502), o mapa (a zona de cada posição) e as medidas; fora a área de defeito → { g } ou
     { resp } (a resposta de erro). `oQue`: o que fica sem fazer, pra dizer ("nada é juntado") */
  async function galpaoDasDuas(quem, oQue) {
    const v = vizinha();
    const meu = await atender(quem, '/localizacao-casas', 'GET', { detalhe: '1' });
    if (meu.st !== 200 || !meu.corpo || meu.corpo.ok !== true) return { resp: meu };
    const meuEsp = await atender(quem, '/localizacao-espaco', 'GET', {});
    if (meuEsp.st !== 200 || !meuEsp.corpo || meuEsp.corpo.ok !== true || !Array.isArray(meuEsp.corpo.itens)) return { resp: meuEsp.st === 200 ? { st: 500, corpo: { ok: false, erro: 'o espaço das posições não leu' } } : meuEsp };
    const partes = [{ id: EU, nome: String(ctx.empresaNome || EU), corpo: meu.corpo }];
    let itensVz = [];
    if (v) {
      const semVz = (o) => ({ resp: { st: 502, corpo: { ok: false, erro: 'sem a resposta da ' + v.nome + ' (' + String((o.corpo && o.corpo.erro) || 'sem resposta').slice(0, 160) + '): o galpão é das duas — sem ela, ' + oQue + ' (a posição pode ter o produto dela)' } } });
      const o = await daVizinha(v, quem, '/localizacao-casas', 'GET', { detalhe: '1' });
      if (!(o.st === 200 && o.corpo && o.corpo.ok === true && o.corpo.itens)) return semVz(o);
      const oe = await daVizinha(v, quem, '/localizacao-espaco', 'GET', {});
      if (!(oe.st === 200 && oe.corpo && oe.corpo.ok === true && Array.isArray(oe.corpo.itens))) return semVz(oe);
      partes.push({ id: v.id, nome: v.nome, corpo: o.corpo });
      itensVz = oe.corpo.itens.map((x) => Object.assign({}, x, { empresa: v.id }));
    }
    const mapa = mapaCadastrado(), med = medidasDoGalpao();
    if (!mapa.ok) return { resp: { st: mapa.status || 500, corpo: { ok: false, erro: mapa.erro } } };
    const capacidade = (emp, s, codigo, caixa) => {
      if (!med || !caixa || !caixa.medida) return null;
      const c = GPAL.capacidadeDoItem(med, codigo, { sku: s, master: true }, caixa, undefined, null);
      return c && Number.isInteger(c.caixas) ? c.caixas : null;
    };
    const j = GCASA.juntar(partes, { posicoes: mapa.posicoes, capacidade });
    /* o que está em cada posição (das duas), fora a área de defeito; e as posições que podem receber (as cadastradas, fora o defeito) */
    const itens = {}, posicoes = {};
    /* 22/12 — a POSIÇÃO ESPECIAL (o C-00 — lib/galpao-esforco, `avulso`; o dono: "C-00 é especial … tem q ter tratamento diferente"): o
       🧩 juntar e a 🔁 troca não mexem nela — nem tiram o que a equipe pôs lá, nem mandam nada pra lá. Fica fora dos dois lados */
    const especial = (c) => !!(mapa.posicoes[c] && mapa.posicoes[c].avulso === true);
    for (const x of meuEsp.corpo.itens.map((y) => Object.assign({}, y, { empresa: EU })).concat(itensVz)) {
      if (!x || !x.endereco || ehDefeito(x.endereco) || especial(x.endereco)) continue;
      (itens[x.endereco] || (itens[x.endereco] = [])).push(Object.assign({}, x, { sku: chaveSku(x.sku) }));
    }
    for (const c of Object.keys(mapa.posicoes)) if (mapa.posicoes[c] && mapa.posicoes[c].defeito !== true && !ehDefeito(c) && !especial(c)) posicoes[c] = mapa.posicoes[c];
    return { g: { meu, meuEsp, mapa, med, j, itens, posicoes, pesos: pesoDasSugestoes(partes[1] && partes[1].corpo) } };   /* (24/12, 6h3: o limite de peso) */
  }
  /* as medidas que não leram (do mapa, as do galpão ou as do espaço daqui), ditas na resposta */
  const medidasErro = (g) => (g.mapa.aviso || !g.med || g.meuEsp.corpo.medidas_erro ? { medidas_erro: g.mapa.aviso || g.meuEsp.corpo.medidas_erro || 'as medidas das posições não leram' } : {});

  /* 18/12 (passo 8b2b1) — 🧩 JUNTAR E LIBERAR ESPAÇO, os produtos DESTA empresa, agora → { st, corpo } (o corpo do GET
     /localizacao-juntar). O galpão é das duas: as casas são a escolha das duas (lib/galpao-casa › juntar) e o que está em cada posição,
     com a conta do quanto cabe, é o 📏 espaço das duas (a parte daqui e a da vizinha — sem ela, nada: a posição pode ter o dela, 502).
     Só o que nenhuma lista escolheu (listasSep › livres — sem ele, nada). Fora a área de defeito. Sem a sessão (quem chama já validou a
     dele); leitura: nada é reservado nem gravado */
  async function juntarAgora(quem) {
    const { g, resp } = await galpaoDasDuas(quem, 'nada é juntado');
    if (resp) return resp;
    const { meu, mapa, med, j, itens, posicoes, pesos } = g;
    const avisos = avisosDasCasas(j);
    const skus = [...new Set(Object.keys(itens).reduce((a, c) => a.concat(itens[c].filter((x) => x.empresa === EU).map((x) => x.sku)), []))];
    let lv;
    try { lv = listasSep().livres(skus); } catch (e) { lv = { ok: false, erro: String((e && e.message) || e) }; }
    if (!lv || !lv.ok) return { st: 500, corpo: { ok: false, erro: 'o que está livre em cada posição não leu (' + String((lv && lv.erro) || 'erro desconhecido').slice(0, 160) + '): sem saber o que as listas reservaram, nada é juntado' } };
    const classes = {};
    for (const s of Object.keys(meu.corpo.produtos || {})) if (meu.corpo.produtos[s] && typeof meu.corpo.produtos[s].classe === 'string') classes[chaveSku(s)] = meu.corpo.produtos[s].classe;
    const cabeVazia = (codigo, s) => (med ? comJaCoube(GPAL.capacidadeDoItem(med, codigo, { sku: s, master: false, qtd: 1 }, null, undefined, pecaDe({ sku: s })), s, null) : null);
    const r = GJUN.propor({ empresa: EU, posicoes, itens, casas: j.casas, livres: lv.livres, classes, inventario_terminado: j.inventario_terminado, cabeVazia, peso: pesos.peso, kgPeca: pesos.kgPeca });
    /* (18/12, 8b2c) a juntada que precisa da empilhadeira (a origem ou o destino no nível dela): vai na mesma volta da reposição da rua */
    const empilha = (c) => !!(mapa.posicoes[c] && mapa.posicoes[c].zona === 'empilhadeira');
    const propostas = r.propostas.map((p) => Object.assign({}, p, { empilhadeira: empilha(p.de) || empilha(p.para) }));
    return { st: 200, corpo: Object.assign({ ok: true, propostas, resumo: r.resumo, avisos, inventario_terminado: j.inventario_terminado }, medidasErro(g)) };
  }

  /* 19/12 (passo 8b3b) — 🔁 A TROCA DE LUGAR dos produtos DESTA empresa, agora → { st, corpo } (lib/galpao-troca › propor). O galpão
     das duas (galpaoDasDuas: as casas, o que está em cada posição, o mapa); quem desce e quem sobe são DAQUI, então a conta do quanto
     cabe na posição do outro vem do item como está contado aqui (a caixa master conhecida, a medida da peça, as caixas com código e as
     peças de cada uma — o peso), sem o "já coube" (é de outra posição). O giro DAQUI com todas as classes (quem sobe é o C): o que não
     lê não vira "ninguém sai" — erro (nenhuma troca no escuro). Só o que nenhuma lista escolheu. Leitura: nada é gravado — quem guarda
     a lista da semana é a madrugada (trocasDaNoite) */
  async function trocasAgora(quem) {
    const { g, resp } = await galpaoDasDuas(quem, 'nenhuma troca');
    if (resp) return resp;
    const { mapa, med, j, itens, posicoes } = g;
    const avisos = avisosDasCasas(j);
    const lg = require('../galpao-giro').lerArquivo(CACHE_DIR);
    if (!lg.ok || !lg.dados) {   /* (o que lê vem com os produtos — lib/galpao-giro › lerArquivo; sem o arquivo: o giro nunca rodou) */
      return { st: 500, corpo: { ok: false, erro: 'o giro da ' + String(ctx.empresaNome || EU) + ' não leu (' + String(lg.erro || 'ainda não foi calculado').slice(0, 160) + '): sem saber quem quase não sai, nenhuma troca' } };
    }
    /* (o Codex, #1415) a troca só sabe quais posições são CASA de alguém (a fixada pelo admin, a sugerida) com as casas das DUAS
       empresas lidas: o giro que não leu (ou que nunca rodou) ou as fixadas que não leram tiram as casas daquela empresa da conta — e a
       troca tomaria a casa reservada de alguém, guardada pra semana inteira. Nenhuma troca (fica a lista da semana passada) */
    const semCasas = [];
    for (const e of j.empresas) {
      if (e.giro_erro) semCasas.push('o giro da ' + e.nome + ' não leu: ' + String(e.giro_erro).slice(0, 120));
      else if (!e.giro) semCasas.push('o giro da ' + e.nome + ' ainda não foi calculado');
      if (e.fixas_erro) semCasas.push('as casas fixadas da ' + e.nome + ' não leram: ' + String(e.fixas_erro).slice(0, 120));
    }
    if (semCasas.length) return { st: 500, corpo: { ok: false, erro: 'sem as casas das duas empresas (' + semCasas.join('; ') + '): sem saber quais posições são casa, nenhuma troca' } };
    /* (o mesmo, auditando a função) as medidas que não leram: sem a conta do quanto cabe, a lista sairia vazia por falta de dado — e
       tomaria o lugar da semana passada como "nenhuma troca". Nenhuma (fica a da semana passada) */
    const me = medidasErro(g).medidas_erro;
    if (me) return { st: 500, corpo: { ok: false, erro: 'as medidas das posições não leram (' + String(me).slice(0, 160) + '): sem a conta do quanto cabe, nenhuma troca' } };
    const produtos = {};
    for (const s of Object.keys(lg.dados.produtos)) if (lg.dados.produtos[s] && typeof lg.dados.produtos[s] === 'object') produtos[chaveSku(s)] = lg.dados.produtos[s];
    /* os itens daqui como estão contados (o id, as caixas com código e as peças de cada uma) */
    const r0 = estoque().porPosicao({ caixas: true });
    if (!r0.ok) return { st: 500, corpo: { ok: false, erro: r0.erro } };
    const brutos = new Map();
    for (const e of Object.keys(r0.posicoes)) for (const it of r0.posicoes[e]) {
      const k = chaveSku(it.sku);
      if (!k) continue;
      brutos.set(e + '|' + k, it);
    }
    const skus = [...new Set(Object.keys(itens).reduce((a, c) => a.concat(itens[c].filter((x) => x.empresa === EU).map((x) => x.sku)), []))];
    const cx = skus.length ? estoque().caixasDe(skus) : { ok: true, caixas: {} };
    const conhecidas = cx && cx.ok ? cx.caixas : {};
    /* as peças de cada caixa com código (o peso da caixa mais pesada que sobe) */
    for (const c of Object.keys(itens)) itens[c] = itens[c].map((x) => {
      const b = x.empresa === EU && x.lpn ? brutos.get(c + '|' + x.sku) : null;
      return b && Array.isArray(b.caixas) ? Object.assign({}, x, { pecas_caixas: b.caixas.map((y) => (y && Number.isInteger(y.pecas) ? y.pecas : null)) }) : x;
    });
    let lv;
    try { lv = listasSep().livres(skus); } catch (e) { lv = { ok: false, erro: String((e && e.message) || e) }; }
    if (!lv || !lv.ok) return { st: 500, corpo: { ok: false, erro: 'o que está livre em cada posição não leu (' + String((lv && lv.erro) || 'erro desconhecido').slice(0, 160) + '): sem saber o que as listas reservaram, nenhuma troca' } };
    const capacidade = (codigo, it) => {
      const b = it && it.endereco ? brutos.get(it.endereco + '|' + it.sku) : null;
      if (!med || !b) return null;
      return GPAL.capacidadeDoItem(med, codigo, b, conhecidas[chaveSku(b.sku)], undefined, pecaDe(b));
    };
    const pz = pesosDoGalpao();
    const kgPeca = g.pesos.kgPeca;   /* (24/12: o do item daquela posição) */
    const r = GTROCA.propor({ empresa: EU, posicoes, itens, casas: j.casas, sem_casa: j.sem_casa, produtos, livres: lv.livres, capacidade, kgPeca, peso: g.pesos.peso, inventario_terminado: j.inventario_terminado });
    /* o nome de cada produto (do que está contado), pra tela e a tarefa dizerem qual é */
    const nomes = {};
    for (const c of Object.keys(itens)) for (const x of itens[c]) if (x.empresa === EU && x.nome && !nomes[x.sku]) nomes[x.sku] = x.nome;
    const propostas = r.propostas.map((p) => Object.assign({}, p, { nome: nomes[p.sku] || null, sobe: Object.assign({}, p.sobe, { nome: nomes[p.sobe.sku] || null }) }));
    if (!pz.ok) avisos.push('os pesos dos produtos não leram (' + String(pz.erro || '').slice(0, 120) + '): o peso de quem sobe não se sabe');
    return { st: 200, corpo: Object.assign({ ok: true, propostas, resumo: r.resumo, avisos, inventario_terminado: j.inventario_terminado },
      r.espera_inventario ? { espera_inventario: true } : {}) };
  }
  /* 19/12 (passo 8b3b) — A LISTA DA SEMANA, de madrugada (a etapa da madrugada da empresa — lib/checkout/noturna-empresa): só no SÁBADO
     (D8, São Paulo) calcula (trocasAgora) e guarda (lib/galpao-troca › gravar); nos outros dias, a da semana fica. A conta que falha
     não grava nada (fica a da semana passada) e a etapa diz → { ok, texto } | { ok:false, erro }.
     (8b3c) Antes, toda madrugada: a casa da troca que terminou e escapou (casasDasTrocas). A que não gravou segura a lista (o Codex,
     #1417); e a lista que ficou da semana passada (o sábado que passou sem trocá-la) troca na madrugada seguinte */
  async function trocasDaNoite() {
    const t = agora();
    /* (19/12, 8b3c) primeiro, a casa da troca da semana que terminou e escapou de ser gravada (antes de a lista do sábado trocar) */
    let cs;
    try { cs = await casasDasTrocas('madrugada'); } catch (e) { cs = { gravadas: [], pendente: String((e && e.message) || e) }; }
    const casas = cs.gravadas.length ? ' · 🏠 ' + (cs.gravadas.length === 1 ? 'a casa nova de 1 troca gravada' : 'as casas novas de ' + cs.gravadas.length + ' trocas gravadas') : '';
    /* (o Codex, #1417) a casa da troca que terminou e não gravou segura a lista da semana: trocá-la perderia a troca de vez */
    if (cs.pendente) return { ok: false, erro: 'as 🔁 trocas que terminaram não foram conferidas ou gravadas (' + String(cs.pendente).slice(0, 200) + ') — a lista da semana fica até dar certo' + casas };
    /* a lista que é da semana passada (o sábado que ficou pra trás: a casa pendente segurou, o serviço estava fora) troca na madrugada seguinte */
    const lg = GTROCA.ler(GTROCA.arquivo(CACHE_DIR)), atrasada = !!(lg.ok && lg.lista && Date.parse(lg.lista.em) < GTROCA.inicioDoSabado(t));
    if (!GTROCA.ehSabado(t) && !atrasada) return { ok: true, texto: 'só no sábado (D8) — a lista da semana fica como está' + casas };
    const r = await trocasAgora('madrugada');
    if (r.st !== 200 || !r.corpo || r.corpo.ok !== true) return { ok: false, erro: String((r.corpo && r.corpo.erro) || 'a conta não respondeu') };
    const lista = Object.assign({ em: new Date(t).toISOString() }, r.corpo);
    delete lista.ok;
    /* (o Codex, #1417) a troca da lista velha que terminou ENQUANTO a conta nova rodava: de novo a casa dela (com as fixadas da vizinha:
       a posição que virou casa de outro não é pendência — o Codex, #1417); o que ficou pendente segura a lista. (A que terminar depois
       disso termina num lançamento, e o lançamento grava a casa ele mesmo — avisarQueLancou) */
    let cs2;
    try { cs2 = await casasDasTrocas('madrugada'); } catch (e) { cs2 = { gravadas: [], pendente: String((e && e.message) || e) }; }
    if (cs2.pendente) return { ok: false, erro: 'as 🔁 trocas que terminaram não foram conferidas ou gravadas (' + String(cs2.pendente).slice(0, 200) + ') — a lista da semana fica até dar certo' + casas };
    const gv = GTROCA.gravar(GTROCA.arquivo(CACHE_DIR), lista);
    if (!gv.ok) return { ok: false, erro: gv.erro };
    const todas = cs.gravadas.length + cs2.gravadas.length;
    const casas2 = todas ? ' · 🏠 ' + (todas === 1 ? 'a casa nova de 1 troca gravada' : 'as casas novas de ' + todas + ' trocas gravadas') : '';
    return { ok: true, texto: GTROCA.texto(lista) + casas2 };
  }

  /* 19/12 (passo 8b3c) — AS TROCAS DA SEMANA, AGORA. A lista guardada (lib/galpao-troca › ler — a do sábado) → { ok, em, props, feitas }
     | { ok:false, erro } (a proposta torta fica fora; `feitas`: as que já terminaram — lib/galpao-troca › marcarFeitas) */
  function listaDasTrocas() {
    const l = GTROCA.ler(GTROCA.arquivo(CACHE_DIR));
    if (!l.ok) return { ok: false, erro: l.erro };
    const props = l.lista ? l.lista.propostas.filter((p) => p && typeof p.sku === 'string' && p.sku && p.de && p.para && p.sobe && typeof p.sobe.sku === 'string' && p.sobe.sku) : [];
    return { ok: true, em: l.lista ? l.lista.em : null, props, feitas: (l.lista && l.lista.feitas) || {} };
  }
  /* o estado de agora de cada uma (lib/galpao-troca › estado), lido NA HORA e sem esperar nada (o Codex, #1417: quem grava a casa decide
     com o que está no disco naquele instante): as peças dos dois produtos nas duas posições, pela contagem DAQUI (a troca é de uma
     empresa), as casas fixadas daqui e as da vizinha que vieram (`fixasVz`). A posição que virou área de defeito ou saiu da planta tira
     a troca (o Codex, #1417: a casa não vai pra lá — a mesma conferência do 📌 Fixar). O que não lê — a planta, o cadastro das posições,
     a contagem, a área de defeito — é erro, nunca "a troca mudou" (o Codex, #1417: a fila diria que a fonte leu e tiraria a tarefa e a
     pega dela no escuro) → { ok, trocas: [{ …proposta, estado }] } | { ok:false, erro } */
  function estadosDasTrocas(props, fixasVz, feitas) {
    const ep = erroDaPlanta();
    if (ep) return { ok: false, erro: 'a planta do galpão não leu (' + String(ep).slice(0, 120) + '): sem saber o que é área de defeito, nenhuma troca' };
    const fx = GFIX.ler(GFIX.arquivo(CACHE_DIR));
    if (!fx.ok) return { ok: false, erro: 'as casas fixadas daqui não leram (' + fx.erro + ')' };
    /* cada posição das trocas, lida uma vez: o que está contado nela e se ela saiu do lugar (defeito, fora da planta, fora do cadastro) */
    const lugares = new Map();
    for (const p of props) for (const c of [p.de, p.para]) {
      if (lugares.has(c)) continue;
      const b = G.buscar(c);
      if (!b.ok && !/inválido/.test(b.erro || '')) return { ok: false, erro: 'o cadastro das posições não leu (' + String(b.erro || '').slice(0, 120) + ')' };
      const r = estoque().doEndereco(c);
      if (!r.ok) return { ok: false, erro: 'a contagem do galpão não leu (' + String(r.erro || '').slice(0, 120) + ')' };
      let def;
      try { def = ehDefeito(c) === true; } catch (e) { return { ok: false, erro: 'a área de defeito não leu (' + String((e && e.message) || e).slice(0, 120) + ')' }; }
      lugares.set(c, { itens: r.itens, fora: def || !b.ok || !b.endereco || !!foraDaPlanta(c) });
    }
    const pecas = (c, s) => lugares.get(c).itens.filter((it) => chaveSku(it.sku) === chaveSku(s)).reduce((t, it) => t + (Number(it.qtd) || 0), 0);
    const fixadaEm = (fixas, c, menos) => Object.keys(fixas || {}).some((s) => fixas[s] && fixas[s].codigo === c && s !== menos);
    const foraDoLugar = (c) => lugares.get(c).fora;
    const marcada = (p) => !!(feitas && feitas[GTROCA.chave(p)]);
    const trocas = props.map((p) => Object.assign({}, p, { estado: marcada(p) ? 'feita' : foraDoLugar(p.de) || foraDoLugar(p.para) ? 'mudou' : GTROCA.estado({ para: p.para,
      x_de: pecas(p.de, p.sku), x_para: pecas(p.para, p.sku), y_para: pecas(p.para, p.sobe.sku),
      fixa_x: fx.fixas[chaveSku(p.sku)] ? fx.fixas[chaveSku(p.sku)].codigo : null, outro_fixou: fixadaEm(fx.fixas, p.para, chaveSku(p.sku)) || fixadaEm(fixasVz, p.para, null) }) }));
    return { ok: true, trocas };
  }
  /* as trocas da semana com o estado de agora (as 📋 tarefas) → { ok, em, trocas } | { ok:false, erro } */
  function trocasDeAgora() {
    const l = listaDasTrocas();
    if (!l.ok) return l;
    if (!l.props.length) return { ok: true, em: l.em, trocas: [] };
    const e = estadosDasTrocas(l.props, null, l.feitas);
    return e.ok ? { ok: true, em: l.em, trocas: e.trocas } : e;
  }
  /* 19/12 (passo 8b3c) — A CASA NOVA GRAVADA NO MESMO MOVIMENTO (o norte, 8b3: "a troca é o ÚNICO passo que muda a casa de um produto:
     a casa nova é gravada no mesmo movimento"): depois do lançamento que deixou a troca PRONTA (quem desce chegou na posição de quem
     sobe, e quem sobe saiu de lá), a casa fixada de quem desce passa a ser a de destino — nas fixadas daqui, com quem lançou. Chamada
     depois de todo lançamento daqui (avisarQueLancou), de cada peça tirada pela separação e guardada pela entrada (depoisDaSeparacao —
     o Codex, #1417) e toda madrugada (trocasDaNoite: o que escapou, no máximo até a noite). A posição que virou a casa de outro produto
     na semana (das duas empresas: o admin manda) não é tomada: as fixadas da vizinha são lidas — e, depois de esperar por ela, TUDO é
     lido de novo e decidido e gravado sem esperar mais nada (o Codex, #1417: o admin pode ter fixado a casa nesse meio tempo). O que
     não lê ou não grava fica no log, e a próxima vez tenta de novo. A troca que terminou fica MARCADA na lista (o Codex, #1417: o admin
     que solta a casa depois não a vê voltar) → { gravadas: [{ sku, casa }], pendente: o que ficou por gravar | null } */
  async function casasDasTrocas(quem) {
    const nada = { gravadas: [], pendente: null };
    const l0 = listaDasTrocas();
    if (!l0.ok) { console.log('[WMS] 🔁 as trocas da semana não leram: ' + l0.erro); return nada; }   /* (a lista torta: não há o que guardar dela) */
    if (!l0.props.length) return nada;
    const e0 = estadosDasTrocas(l0.props, null, l0.feitas);
    if (!e0.ok) { console.log('[WMS] 🔁 as trocas da semana não leram: ' + e0.erro); return { gravadas: [], pendente: e0.erro }; }
    const semMarca = (e, l) => e.trocas.filter((t) => t.estado === 'feita' && !l.feitas[GTROCA.chave(t)]);
    if (!e0.trocas.some((t) => t.estado === 'pronta') && !semMarca(e0, l0).length) return nada;
    let fixasVz = null;
    const v = e0.trocas.some((t) => t.estado === 'pronta') ? vizinha() : null;
    if (v) {
      const o = await daVizinha(v, quem, '/localizacao-casas', 'GET', {});
      if (!(o.st === 200 && o.corpo && o.corpo.ok === true) || o.corpo.fixas_erro) {
        const porque = 'sem as casas fixadas da ' + v.nome + ' (' + String((o.corpo && (o.corpo.fixas_erro || o.corpo.erro)) || 'sem resposta').slice(0, 160) + ')';
        console.log('[WMS] 🔁 ' + porque + ': a casa da troca fica pra próxima');
        return { gravadas: [], pendente: porque };
      }
      fixasVz = o.corpo.fixas && typeof o.corpo.fixas === 'object' ? o.corpo.fixas : {};
    }
    /* daqui até gravar, sem esperar nada: o que está no disco agora */
    const l = listaDasTrocas(), e = l.ok ? estadosDasTrocas(l.props, fixasVz, l.feitas) : l;
    if (!e.ok) { console.log('[WMS] 🔁 as trocas da semana não leram: ' + e.erro); return { gravadas: [], pendente: e.erro }; }
    const gravadas = [], falhas = [], marcas = {}, quando = new Date(agora()).toISOString(), por = (String(quem || '').slice(0, 60) || 'alguém') + ' (🔁 troca)';
    for (const x of e.trocas) {
      if (x.estado !== 'pronta') continue;
      const r = GFIX.gravar(GFIX.arquivo(CACHE_DIR), { sku: x.sku, codigo: x.para, quem: por, agora: agora() });
      if (!r.ok) { console.log('[WMS] 🔁 a casa do ' + x.sku + ' na ' + x.para + ' não gravou: ' + r.erro); falhas.push('a casa do ' + x.sku + ': ' + r.erro); continue; }
      gravadas.push({ sku: chaveSku(x.sku), casa: x.para });
      marcas[GTROCA.chave(x)] = { em: quando, por, casa: x.para };
      console.log('[WMS] 🔁 ' + (quem || 'alguém') + ' terminou a troca: a casa do ' + x.sku + ' agora é ' + x.para + ' (o ' + x.sobe.sku + ' subiu pra ' + x.de + ')');
    }
    /* a que terminou pela casa fixada (a do admin, ou a gravada sem a marca): marcada agora — soltar a casa depois não a refaz (o Codex, #1417) */
    for (const x of semMarca(e, l)) if (!marcas[GTROCA.chave(x)]) marcas[GTROCA.chave(x)] = { em: quando, por: null, casa: x.para };
    if (Object.keys(marcas).length) {
      const m = GTROCA.marcarFeitas(GTROCA.arquivo(CACHE_DIR), l.em, marcas);
      if (!m.ok) { console.log('[WMS] 🔁 a marca da troca terminada não gravou: ' + m.erro); falhas.push(m.erro); }
    }
    return { gravadas, pendente: falhas.length ? falhas.join('; ') : null };
  }

  /* 19/12 (passo 8b4b) — 🔢 A CONTAGEM CÍCLICA DESTA EMPRESA, AGORA (lib/galpao-ciclica › propor): o que está contado em cada posição
     (fora a área de defeito), com a última contagem DE VERDADE de cada item (o Mover e a separação guardam a de antes —
     lib/galpao-estoque › contagem_em) e a marca da contagem que mudou o número (lib/galpao-estoque › divergiu_em); e a classe do giro
     daqui (o que não está nele, ou o giro que nunca rodou: sem classe — vale B). `excluir`: as posições que já têm a tarefa de
     recontar do "não tem aqui" (uma tarefa por posição).
     (o Codex, #1420) Fora da conta, até ter como confirmar: o produto em 📦 caixas com código — a ✏️ contagem recusa o número dele
     ("conte pelas caixas") e bipar a caixa que já está lá não muda a data da contagem; a tarefa nunca sairia da fila, ocupando a vaga.
     A posição só com elas não entra.
     A FILA (D21): todas as que precisam, na ordem (propor sem limite), e daí as 10 da fila — a que já está nela fica até ser
     contada; a vaga que abre é da próxima (lib/galpao-ciclica › manter, com o arquivo galpao-ciclica.json desta empresa). Tudo
     síncrono: duas leituras ao mesmo tempo não gravam por cima uma da outra.
     O que não lê — a contagem, o giro, a planta (o que é área de defeito: o Codex, #1420 — a planta que não lê não faz o ehDefeito
     falhar, ele cai na planta de fábrica) — é erro, nunca "nada a contar" no escuro; o arquivo da fila que não lê só reordena (vai
     como `aviso`)
     → { ok, contar, resumo, aviso? } | { ok:false, erro }
     (8b4c) ciclicaTodas: a conta sem a fila (todas as que precisam, na ordem) — a da ⬇️ reposição (ciclicaDaPosicao) e a da fila */
  function ciclicaTodas(excluir) {
    const ep = erroDaPlanta();
    if (ep) return { ok: false, erro: 'a planta do galpão não leu (' + String(ep).slice(0, 120) + '): sem saber o que é área de defeito, nenhuma contagem' };
    const r = estoque().porPosicao();
    if (!r.ok) return { ok: false, erro: r.erro };
    const lg = require('../galpao-giro').lerArquivo(CACHE_DIR);
    if (!lg.ok) return { ok: false, erro: 'o giro da ' + String(ctx.empresaNome || EU) + ' não leu (' + String(lg.erro || '').slice(0, 120) + ')' };
    const classes = {};
    const gp = lg.dados && lg.dados.produtos ? lg.dados.produtos : {};
    for (const s of Object.keys(gp)) if (gp[s] && typeof gp[s] === 'object') classes[chaveSku(s)] = gp[s].classe || null;
    const t = agora();
    const posicoes = {};
    for (const e of Object.keys(r.posicoes)) {
      let def;
      try { def = ehDefeito(e) === true; } catch (err) { return { ok: false, erro: 'a área de defeito não leu (' + String((err && err.message) || err).slice(0, 120) + ')' }; }
      if (def) continue;
      const its = r.posicoes[e].filter((it) => !(Array.isArray(it.lpn) && it.lpn.length));
      if (its.length) posicoes[e] = its.map((it) => ({ sku: chaveSku(it.sku), qtd: it.qtd, contado_em: it.contagem_em || it.contado_em || null, divergiu_em: it.divergiu_em || null, fechada: it.master === true && !(it.soltas > 0) }));
    }
    const tr = require('../galpao-trocados').ler(CACHE_DIR, t);   /* (31/12: a devolução trocada pede a recontagem dos dois produtos) */
    const p = GCIC.propor({ posicoes, classes, excluir, trocados: tr.ok ? tr.produtos : {}, saidas: tr.ok ? tr.saidas : {}, agora: t, limite: Number.MAX_SAFE_INTEGER });
    return Object.assign({ ok: true, contar: p.contar, resumo: p.resumo, agora: t }, tr.ok ? {} : { aviso: tr.erro });
  }
  function ciclicaAgora(excluir) {
    const p = ciclicaTodas(excluir);
    if (!p.ok) return p;
    const t = p.agora;
    const arq = path.join(CACHE_DIR, GCIC.ARQUIVO), lf = GCIC.lerFila(arq);
    const m = GCIC.manter({ contar: p.contar, fila: lf.fila });
    let aviso = [p.aviso, lf.ok ? null : lf.erro + ' — a fila recomeçou pela ordem de agora'].filter(Boolean).join('; ') || null;
    if (!lf.ok || m.fila.join('\n') !== lf.fila.join('\n')) {
      const g = GCIC.gravarFila(arq, m.fila, new Date(t).toISOString());
      if (!g.ok) aviso = (aviso ? aviso + '; ' : '') + g.erro + ' — a ordem da fila pode mudar sozinha';
    }
    return Object.assign({ ok: true, contar: m.contar, resumo: p.resumo }, aviso ? { aviso } : {});
  }

  /* 19/12 (passo 8b4c) — 🔢 A CASA DA ⬇️ REPOSIÇÃO ESTÁ PRA CONTAR? O norte: "na hora barata … logo depois de uma reposição, que já
     está aberta". A caixa acabou de ser aberta na casa: se a casa desta empresa precisa de contagem AGORA (qualquer motivo — a
     divergência, a classe vencida, a quase vazia; fora a fila de 10: a hora é esta), a resposta diz, e a tela oferece o ✏️ no 📍
     Mapeamento. Abrir a caixa não é contar (a data da última contagem fica — lib/galpao-estoque › abrirCaixa): o motivo é o de antes.
     Só leitura: não mexe na fila. A conta que não lê não pesa na reposição (já feita): vai `contar_erro` (a 📋 fila avisa o mesmo)
     → { contar: { codigo, motivo, classe, dias, skus, pecas, porque } | null } | { contar: null, contar_erro } */
  function contarNaReposicao(casa) {
    let c;
    try { c = ciclicaTodas([]); } catch (e) { c = { ok: false, erro: String((e && e.message) || e) }; }
    if (!c || !c.ok) return { contar: null, contar_erro: String((c && c.erro) || 'erro desconhecido').slice(0, 200) };
    const x = c.contar.find((y) => y.codigo === casa);
    return { contar: x ? Object.assign({}, x, { porque: GCIC.porque(x) }) : null };
  }

  /* 19/12 (passo 10e1 do norte do estoque) — 📈 O RESULTADO DO DIA, GRAVADO DE MADRUGADA (lib/galpao-resultado): o dia de ONTEM e o
     de ANTEONTEM (refeito: a lista que confirmou depois, o desfazer da manhã seguinte), do histórico desta empresa lido desde o começo
     de anteontem (São Paulo); a zona de cada posição é a de agora (lib/galpao-esforco, só as cadastradas — mapaCadastrado); os pedidos,
     dos conferidos do checkout. O que não lê — a planta, o cadastro, as medidas, o histórico, os conferidos, o arquivo guardado — é erro, e nada é
     gravado por cima (os conferidos que não existem: o dia vai com `pedidos` null, sem dado). O dia que o histórico lido não cobre
     inteiro fica de fora, dito. Só arquivos locais; síncrono do ler ao gravar.
     (10e2) Antes, a FOTO DO ESPAÇO (espacoDaNoite — a espera pela vizinha fica FORA do trecho síncrono): vai no dia de ontem; a que
     não saiu, `espaco: null` com o porquê (`espaco_erro`) — o dia vale pelo resto
     → { ok, gravados: { DIA: registro }, faltou, espaco_erro? } | { ok:false, erro } */
  /* (10e2) o 📏 espaço do galpão agora: o desta empresa e o da vizinha juntos (como o GET /localizacao-espaco do admin — o retrato é
     das duas; sem a resposta dela, o "mal usada" não se diz); o produto em 3+ posições, dos itens daqui (já sem a área de defeito)
     → { ok, espaco } | { ok:false, erro } */
  async function espacoDaNoite() {
    const meu = await atender('madrugada', '/localizacao-espaco', 'GET', {});
    if (meu.st !== 200 || !meu.corpo || meu.corpo.ok !== true || !Array.isArray(meu.corpo.itens)) return { ok: false, erro: 'o espaço das posições não leu (' + String((meu.corpo && meu.corpo.erro) || 'sem resposta').slice(0, 160) + ')' };
    if (meu.corpo.medidas_erro) return { ok: false, erro: String(meu.corpo.medidas_erro).slice(0, 160) };
    const daqui = meu.corpo.itens;
    let itens = daqui, vizOk = true;
    const v = vizinha();
    if (v) {
      const o = await daVizinha(v, 'madrugada', '/localizacao-espaco', 'GET', {});
      vizOk = o.st === 200 && o.corpo && o.corpo.ok === true && Array.isArray(o.corpo.itens);
      if (vizOk) itens = itens.concat(o.corpo.itens.map((x) => carimbar(x, v)));
    }
    let espaco;
    try { espaco = GRES.espacoDe({ retrato: GPAL.retratoDoEspaco(itens, { vizinha_ok: vizOk }), itens: daqui }); }
    catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
    return { ok: true, espaco };
  }
  /* 22/12 — QUANTO CADA POSIÇÃO ESTÁ CHEIA, PRO 🗺️ MAPA (o dono, com o D-09 "6 de 6 posições com estoque (100% · cheio)" e 18
     unidades no nível 01: "como vc sabe q tá cheio? vc analisou posição por posição e comparou tamanho das caixas com o tamanho do
     vão que o estoquista … informou?"). O mapa contava posição COM ALGO; a conta por medida (ocupacaoDaPosicao — a do "🧱 71% cheia"
     da posição aberta) passa a ir pra ele: { 'D-09-03-02': 71 } — o estoque das DUAS empresas do galpão; só a posição em que TODOS
     os itens têm a conta (a que falta medida não entra: não se sabe — o mapa trata). Só o número da posição: nem produto, nem
     quantidade, nem custo (o retrato inteiro continua só do admin). Sem a vizinha ou sem as medidas: `posicoes` null, com o porquê.
     → { ok, posicoes: { end: pct } | null, erro?, calculado_em } */
  async function ocupacaoDasPosicoesAgora() {
    const meu = await atender('mapa', '/localizacao-espaco', 'GET', {});
    if (meu.st !== 200 || !meu.corpo || meu.corpo.ok !== true || !Array.isArray(meu.corpo.itens)) return { ok: true, posicoes: null, erro: 'o espaço das posições não leu' };
    if (meu.corpo.medidas_erro) return { ok: true, posicoes: null, erro: String(meu.corpo.medidas_erro).slice(0, 160) };
    let itens = meu.corpo.itens;
    const v = vizinha();
    if (v) {
      const o = await daVizinha(v, 'mapa', '/localizacao-espaco', 'GET', {});
      if (!(o.st === 200 && o.corpo && o.corpo.ok === true && Array.isArray(o.corpo.itens)) || o.corpo.medidas_erro) return { ok: true, posicoes: null, erro: 'sem o estoque contado da ' + (v.nome || 'outra empresa do galpão') };
      itens = itens.concat(o.corpo.itens);
    }
    const porPos = {};
    for (const it of itens) if (it && it.endereco) (porPos[it.endereco] || (porPos[it.endereco] = [])).push(it);
    const posicoes = {};
    for (const e of Object.keys(porPos)) {
      const oc = GPAL.ocupacaoDaPosicao(porPos[e]);
      if (!oc.motivo && Number.isFinite(oc.ocupacao)) posicoes[e] = Math.round(oc.ocupacao * 100);
    }
    return { ok: true, posicoes };
  }
  /* (Codex #1494) SEM guardar: a resposta é a do estoque e das medidas de AGORA — o guardado de 15 s mostrava o de antes do
     lançamento a quem pedia logo depois dele. Quem segura a frequência é a tela (refrescarOcupacao) */
  async function ocupacaoDasPosicoes() {
    const em = new Date(agora()).toISOString();
    return Object.assign({}, await ocupacaoDasPosicoesAgora(), { calculado_em: em });
  }
  async function resultadoDaNoite() {
    let esp;
    try { esp = await espacoDaNoite(); } catch (e) { esp = { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
    const t = agora();
    const ontem = GRES.diaSP(t - 86400000), anteontem = GRES.diaSP(t - 2 * 86400000);
    const mp = mapaCadastrado();
    if (!mp.ok) return { ok: false, erro: mp.erro };
    /* (o Codex, #1424) as medidas que não leem viram o ponto de partida com um aviso (lib/galpao-medidas › todas): a zona sairia da
       medida de fábrica (a estante, o alcance da empilhadeira) e o dia guardado ficaria errado por cima do certo — erro, nada gravado */
    if (mp.aviso) return { ok: false, erro: 'as medidas do galpão não leram (' + String(mp.aviso).slice(0, 160) + ') — sem a zona de verdade, nada gravado' };
    const h = estoque().lancamentosDesde({ tipos: ['separacao', 'mover', 'entrada', 'contagem', 'desfazer'], desde: GRES.inicioDoDia(anteontem) });
    if (!h || !h.ok || !Array.isArray(h.linhas)) return { ok: false, erro: 'o histórico do galpão não leu (' + String((h && h.erro) || 'erro desconhecido').slice(0, 120) + ')' };
    let conferidos;
    const SEM_ARQUIVO = {};   /* (o arquivo que não existe: sem dado — `pedidos` null) */
    try { conferidos = lerEstrito(CONFERIDOS_FILE, SEM_ARQUIVO); } catch (e) { return { ok: false, erro: String((e && e.message) || e) }; }
    /* (o Codex, #1424) o JSON que lê mas não é o mapa dos pedidos (uma lista, um número, null) é estragado — como o filaAtendido(true) */
    if (conferidos === SEM_ARQUIVO) conferidos = null;
    else if (!ehMapa(conferidos)) return { ok: false, erro: path.basename(String(CONFERIDOS_FILE)) + ' com o conteúdo estragado (não é o mapa dos pedidos)' };
    const arq = path.join(CACHE_DIR, GRES.ARQUIVO), lg = GRES.ler(arq);
    if (!lg.ok) return { ok: false, erro: lg.erro };
    const zonaDe = (c) => (mp.posicoes[c] ? mp.posicoes[c].zona || null : null);
    const c = GRES.calcular({ dias: [anteontem, ontem], linhas: h.linhas, inteiro: h.inteiro, antiga: h.antiga, zonaDe, conferidos });
    if (c.dias[ontem]) Object.assign(c.dias[ontem], esp.ok ? { espaco: esp.espaco } : { espaco: null, espaco_erro: esp.erro });   /* (10e2: a foto é da madrugada — vai em ontem) */
    if (Object.keys(c.dias).length) {
      const g = GRES.gravar(arq, GRES.juntar(lg.dados, c.dias, t));
      if (!g.ok) return { ok: false, erro: g.erro };
    }
    return Object.assign({ ok: true, gravados: c.dias, faltou: c.faltou }, esp.ok ? {} : { espaco_erro: esp.erro });
  }

  /* 18/12 (passo 8b2b2) — o 🧩 juntar das 📋 TAREFAS: a mesma conta (juntarAgora), guardada por JUNTAR_TAREFAS_MS — a lista das tarefas é
     pedida a cada minuto em cada tela aberta, e a conta lê o galpão inteiro das duas empresas (princípio 6 do norte: no dia, só a conta
     leve). Quem pede junto espera a mesma; a que falhou não fica guardada; a mais nova vale (uma conta que começou antes não passa por
     cima). `calculado_em`: quando a conta começou — a fila usa pra pôr as leituras em ordem (lib/galpao-tarefas › nascer) */
  const JUNTAR_TAREFAS_MS = 120000;
  let _juntarTarefas = null;
  function juntarParaTarefas(quem) {
    const t = agora();
    if (_juntarTarefas && t - _juntarTarefas.em >= 0 && t - _juntarTarefas.em < JUNTAR_TAREFAS_MS) return _juntarTarefas.p;
    const ent = { em: t, p: null };
    ent.p = juntarAgora(quem).then((r) => Object.assign({}, r, { calculado_em: new Date(t).toISOString() }));
    _juntarTarefas = ent;
    const larga = () => { if (_juntarTarefas === ent) _juntarTarefas = null; };
    ent.p.then((r) => { if (r.st !== 200) larga(); }, larga);
    return ent.p;
  }

  const rotasGalpaoLocal = async function rotasGalpaoLocal(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (typeof p !== 'string' || (p !== prefixo + '/localizacao' && p.indexOf(prefixo + '/localizacao-') !== 0)) return false;
    const sess = validarSessao(req.headers && req.headers['cookie']);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String(sess.nome || sess || '');
    if (p === prefixo + '/localizacao') return nucleo(req, res, urlObj, method, quem);

    const rota = p.slice(prefixo.length), q = urlObj.searchParams, v = vizinha();
    /* (12/12, Codex #1268) o custo de cada produto (o 💰 valor parado do 🗺️ Mapa) só pro admin DESTA sessão — também no que veio da
       vizinha (ela manda sempre pro pedido interno: quem decide é daqui) */
    const admAqui = typeof ctx.souAdmin === 'function' && ctx.souAdmin(quem) === true;
    const semCusto = (c) => { if (!admAqui && c && Array.isArray(c.produtos)) for (const x of c.produtos) if (x && typeof x === 'object') delete x.custo; return c; };
    let corpo;
    if (method === 'POST') {
      try { corpo = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      corpo = corpo || {};
    }
    /* 10/12 (WMS v148) — 🗑️ apagar uma caixa com código é do ADMIN DESTA EMPRESA (a regra do ✅ Aprovar), conferido AQUI — antes de ir
       pra vizinha, que recebe o pedido sem a sessão (o dono: "deixa o admin apagar caixas e o que quiser") */
    if (method === 'POST' && rota === '/localizacao-caixa-apagar' && !(typeof ctx.souAdmin === 'function' && ctx.souAdmin(quem) === true)) {
      json(res, 403, { ok: false, erro: 'só o admin apaga caixa' });
      return true;
    }
    /* 16/12 (passo 6c) — o 📏 retrato do espaço é dos 📊 Relatórios: SÓ ADMIN, como eles (o dono, 11/12: "Deixa esse número de sku,
       quantos itens já contados, pra admin só ver"). Conferido AQUI, antes da vizinha (que recebe o pedido sem a sessão) */
    /* (22/12) a ocupação por medida de cada posição, pro 🗺️ Mapa: de quem está logado (só o número da posição) */
    if (method === 'GET' && rota === '/localizacao-ocupacao') { json(res, 200, await ocupacaoDasPosicoes()); return true; }
    if (rota === '/localizacao-espaco' && !admAqui) {
      json(res, 403, { ok: false, erro: 'só o admin vê o espaço do galpão' });
      return true;
    }
    /* 16/12 (passo 6f2b) — 🏠 AS CASAS: só o admin, como os 📊 Relatórios. A escolha é UMA pras duas empresas do galpão (disputam as
       mesmas posições boas): a parte daqui e a da vizinha, juntas (lib/galpao-casa › juntar). Sem a vizinha, nada é sugerido — a
       posição que parece livre pode ter o dela */
    if (rota === '/localizacao-casas') {
      if (!admAqui) { json(res, 403, { ok: false, erro: 'só o admin vê as casas' }); return true; }
      if (method !== 'GET') { json(res, 405, { ok: false, erro: 'só GET' }); return true; }
      const meu = await atender(quem, rota, 'GET', {});
      if (meu.st !== 200 || !meu.corpo || meu.corpo.ok !== true) { json(res, meu.st, meu.corpo); return true; }
      const partesDoGalpao = [{ id: EU, nome: String(ctx.empresaNome || EU), corpo: meu.corpo }];
      if (v) {
        const o = await daVizinha(v, quem, rota, 'GET', {});
        if (!(o.st === 200 && o.corpo && o.corpo.ok === true)) {
          json(res, 502, { ok: false, erro: 'sem a resposta da ' + v.nome + ' (' + String((o.corpo && o.corpo.erro) || 'sem resposta').slice(0, 160) + '): a casa não é sugerida — a posição que parece livre pode ter o produto dela' });
          return true;
        }
        partesDoGalpao.push({ id: v.id, nome: v.nome, corpo: o.corpo });
      }
      /* a zona e o andar de cada posição CADASTRADA (lib/galpao-esforco — 17/12: a da planta sem etiqueta não se bipa, não é casa) e
         quantas caixas master do produto cabem em cada uma (as medidas lidas UMA vez; sem elas, nenhuma conta — a casa fica sem máximo, dito) */
      const mapa = mapaCadastrado(), med = medidasDoGalpao();
      if (!mapa.ok) { json(res, mapa.status || 500, { ok: false, erro: mapa.erro }); return true; }
      const capacidade = (emp, sku, codigo, caixa) => {
        if (!med || !caixa || !caixa.medida) return null;
        const c = GPAL.capacidadeDoItem(med, codigo, { sku, master: true }, caixa, undefined, null);
        return c && Number.isInteger(c.caixas) ? c.caixas : null;
      };
      json(res, 200, Object.assign({ ok: true }, GCASA.juntar(partesDoGalpao, { posicoes: mapa.posicoes, capacidade }),
        mapa.aviso || !med ? { medidas_erro: mapa.aviso || 'as medidas das posições não leram' } : {}));
      return true;
    }
    /* 17/12 (passo 6g2) — 📥 ONDE GUARDAR o que chega (lib/galpao-guardar-onde). Qualquer sessão (é o estoquista guardando). As duas
       empresas do galpão: a parte de cada uma (a de /localizacao-casas, com o detalhe de cada posição) lida UMA vez; as casas, a escolha
       das duas (lib/galpao-casa › juntar); a casa DESTE produto, a dele. O que cabe em cada posição: as medidas lidas uma vez e a conta da
       caixa (lib/galpao-palete › capacidadeDoItem) — a posição com outro produto contado não tem conta (null: "confira se cabe"). Sem a
       vizinha, nada sugerido no escuro (502). Leitura: não reserva nada */
    if (rota === '/localizacao-guardar-onde') return guardarOnde(res, q, method, quem, v);
    /* 17/12 (passo 8b1b do docs/NORTE-ESTOQUE-INTELIGENTE.md) — ⬇️ A REPOSIÇÃO de cada casa DESTA empresa (lib/galpao-reposicao ›
       daEmpresa): as casas são a escolha das DUAS empresas (lib/galpao-casa › juntar — sem a vizinha, nada é proposto: 502, como as
       casas); o que tem em cada casa e a forma (a contagem desta, o detalhe de /localizacao-casas); a demanda de agora (demandaDaFila —
       a fila que não lê vai dita, e a urgência não se sabe); a reserva, só o que nenhuma lista vai pegar (listasSep › livres — sem ele,
       nada é proposto: descer a caixa que uma lista escolheu tiraria a peça dela). Qualquer sessão (as tarefas do estoquista vêm daqui —
       8b1d). Leitura: nada é reservado nem gravado */
    if (rota === '/localizacao-reposicao') {
      if (method !== 'GET') { json(res, 405, { ok: false, erro: 'só GET' }); return true; }
      const r = await reposicaoAgora(quem);
      json(res, r.st, r.corpo);
      return true;
    }
    /* 18/12 (passo 8b2b1) — 🧩 JUNTAR E LIBERAR ESPAÇO dos produtos DESTA empresa (juntarAgora). Qualquer sessão (as tarefas do
       estoquista vêm daqui — 8b2b2). Leitura: nada é reservado nem gravado */
    if (rota === '/localizacao-juntar') {
      if (method !== 'GET') { json(res, 405, { ok: false, erro: 'só GET' }); return true; }
      const r = await juntarAgora(quem);
      json(res, r.st, r.corpo);
      return true;
    }
    /* 19/12 (passo 8b3b) — 🔁 AS TROCAS DE LUGAR da semana desta empresa: a lista GUARDADA de madrugada (a conta não roda de dia — o
       norte: "nunca no horário do galpão"). Qualquer sessão. Nunca calculada: `em` null e nenhuma; o arquivo torto: erro (nunca
       "nenhuma troca" calado) */
    if (rota === '/localizacao-trocas') {
      if (method !== 'GET') { json(res, 405, { ok: false, erro: 'só GET' }); return true; }
      const l = GTROCA.ler(GTROCA.arquivo(CACHE_DIR));
      if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      json(res, 200, l.lista ? Object.assign({ ok: true }, l.lista, { ok: true }) : { ok: true, em: null, propostas: [], resumo: null });
      return true;
    }
    /* 17/12 (passo 6f2c2) — 📌 FIXAR A CASA: só o admin DESTA sessão (conferido aqui, antes da vizinha, que recebe sem a sessão). A
       casa de um produto não é casa de outro NAS DUAS EMPRESAS: antes de fixar, as fixadas das duas são lidas — a posição que já é a
       casa fixada de outro produto é recusada (409); sem a resposta da vizinha, não se fixa no escuro (502). Soltar não confere nada */
    if (rota === '/localizacao-casa-fixar') {
      if (!admAqui) { json(res, 403, { ok: false, erro: 'só o admin fixa a casa' }); return true; }
      if (method !== 'POST') { json(res, 405, { ok: false, erro: 'só POST' }); return true; }
      const dn = String(corpo.empresa || '').trim(), daVz = !!(v && dn === v.id);
      if (dn && dn !== EU && !daVz) { json(res, 400, { ok: false, erro: 'não conheço a empresa "' + dn.slice(0, 40) + '" neste galpão' }); return true; }
      const sku = chaveSku(daVz ? corpo.sku : deHoje(corpo.sku)), pedido = String(corpo.codigo || '').trim();
      if (pedido && sku) {
        const b = G.buscar(pedido), cod = b.ok && b.endereco ? b.endereco.codigo : null;
        if (cod) {
          const ler = [{ id: EU, nome: String(ctx.empresaNome || EU), r: await atender(quem, '/localizacao-casas', 'GET', {}) }];
          if (v) ler.push({ id: v.id, nome: v.nome, r: await daVizinha(v, quem, '/localizacao-casas', 'GET', {}), vz: true });
          for (const l of ler) {
            const c = l.r.corpo;
            if (!(l.r.st === 200 && c && c.ok === true) || c.fixas_erro) {
              const porque = String((c && (c.fixas_erro || c.erro)) || 'sem resposta').slice(0, 160);
              json(res, l.vz ? 502 : 500, { ok: false, erro: 'sem as casas fixadas da ' + l.nome + ' (' + porque + '): não dá pra saber se ' + cod + ' já é a casa de um produto dela — nada foi mudado' });
              return true;
            }
            const fx = c.fixas && typeof c.fixas === 'object' ? c.fixas : {};
            const de = Object.keys(fx).find((s) => fx[s] && fx[s].codigo === cod && !(s === sku && (l.vz ? daVz : !daVz)));
            if (de) { json(res, 409, { ok: false, erro: cod + ' já é a casa fixada do ' + de + (v ? ' (' + l.nome + ')' : '') + ' — solte a dele antes (a casa de um produto não é casa de outro)' }); return true; }
          }
        }
      }
      const r = daVz ? await daVizinha(v, quem, rota, 'POST', {}, corpo) : await atender(quem, rota, 'POST', {}, corpo);
      json(res, r.st, daVz ? respostaDaVizinha(v, r) : r.corpo);
      return true;
    }
    /* de quem é o produto deste pedido: '' ou esta empresa = daqui; a vizinha = dela; outra coisa NUNCA cai na contagem
       daqui calada (gravar na empresa errada é pior que não gravar) */
    const dona = String((method === 'POST' ? corpo.empresa : q.get('empresa')) || '').trim();
    if (dona && dona !== EU && !(v && dona === v.id)) { json(res, 400, { ok: false, erro: 'não conheço a empresa "' + dona.slice(0, 40) + '" neste galpão' }); return true; }
    /* 04/12 (2) — A POSIÇÃO QUE ESTÁ COM OUTRA PESSOA (lib/galpao-presenca › a posse; o dono: "pra lançar, aí um tem q tirar
       o outro"). Lançar, contar, mover (a origem e o destino — também pelo Mover da busca do produto) e desfazer (as posições
       do lançamento) numa posição que está com outra pessoa: recusado (409, `ocupada`: quem está em qual), sem gravar nada,
       até quem lança confirmar que tira ela (`tirar`: as mesmas que a tela mostrou — chegou mais alguém, pergunta de novo).
       Aqui, antes de ir pra vizinha: a pessoa é a desta empresa (a contagem da vizinha não sabe de quem é a posição) */
    let posse = null;
    if (method === 'POST' && POSSE_ROTAS.indexOf(rota) >= 0) {
      const Pres = require('../galpao-presenca'), pessoa = { empresa: EU, quem, agora: typeof ctx.agora === 'function' ? ctx.agora() : Date.now() };
      const codigos = (await posicoesDoLancamento(rota, corpo, dona, v, quem)).map((c) => { const b = G.buscar(c); return b.ok && b.endereco ? b.endereco.codigo : null; }).filter(Boolean);
      const oc = Pres.ocupadas(codigos, pessoa);
      if (oc.length) {
        const conf = Array.isArray(corpo.tirar) ? corpo.tirar : [];
        /* (a mesma posição, a mesma pessoa E a mesma empresa — Codex #1130: o Lucas da GOOD não é o Lucas da Girassol) */
        const confirmou = oc.every((x) => conf.some((c) => c && String(c.codigo || '').toUpperCase() === x.codigo && String(c.quem || '').trim().toLowerCase() === x.quem.toLowerCase() && String(c.empresa || '') === x.empresa));
        if (!confirmou) return recusarOcupada(res, oc);
        Pres.tomar(oc.map((x) => x.codigo), pessoa);
      }
      posse = { codigos, empresa: EU, quem };
    }
    if (v && dona === v.id) {
      const params = {}; for (const [k, val] of q) params[k] = val;
      const r = await daVizinha(v, quem, rota, method, params, corpo, posse);
      json(res, r.st, rota === '/localizacao-tudo' ? semCusto(respostaDaVizinha(v, r)) : respostaDaVizinha(v, r));
      return true;
    }
    /* 04/12 — o histórico de UM produto sem a dona dita é o DAQUI (o mesmo SKU da vizinha é outro produto: juntar as duas
       misturaria os dois). O da vizinha chega com `empresa` e foi pra ela logo acima */
    if (!v || method !== 'GET' || dona || (rota === '/localizacao-historico' && String(q.get('sku') || '').trim())) return nucleo(req, res, urlObj, method, quem, corpo, posse);

    /* as LEITURAS sem dono: o que as duas empresas têm, junto. O que é daqui sai como sempre saiu; o que é da vizinha
       entra com o nome dela. A vizinha fora do ar NÃO esconde o que é daqui — e a resposta diz (`vizinha.erro`), pra tela
       avisar que pode ter mais (número faltando calado é pior que o aviso) */
    const params = {}; for (const [k, val] of q) params[k] = val;
    const info = { id: v.id, nome: v.nome };
    if (rota === '/localizacao-historico') {
      /* as duas listas vêm da mais nova pra mais velha: pede de cada uma o bastante pra página pedida e junta pela hora */
      const H = require('../galpao-historico');
      const limite = Math.max(1, Math.min(H.LIMITE_MAX, Math.floor(Number(q.get('limite'))) || H.LIMITE_PADRAO)), pular = Math.max(0, Math.floor(Number(q.get('pular'))) || 0);
      /* a página pedida precisa das (pular + limite) linhas mais novas das DUAS juntas — então basta ter esse tanto de
         CADA uma (mais uma, pra saber se tem mais). Cada contagem entrega no máximo LIMITE_MAX por pedido: lê em páginas
         até dar o tanto ou ela acabar (Codex #1073: lendo só a 1ª página, o que passava de LIMITE_MAX ficava inalcançável —
         histórico que a tela de uma empresa só mostrava inteiro) */
      const preciso = pular + limite + 1;
      const juntar = async (ler) => {
        const linhas = []; let mais = true, primeira = null;
        while (mais && linhas.length < preciso) {
          const r = await ler(Object.assign({}, params, { pular: String(linhas.length), limite: String(Math.min(H.LIMITE_MAX, preciso - linhas.length)) }));
          if (!primeira) primeira = r;
          if (r.st !== 200 || !r.corpo || r.corpo.ok !== true || !Array.isArray(r.corpo.linhas)) return { erro: r, linhas, primeira };
          for (const l of r.corpo.linhas) linhas.push(l);
          mais = r.corpo.mais === true && r.corpo.linhas.length > 0;
        }
        return { linhas, mais, primeira };
      };
      const [a, b] = await Promise.all([juntar((p2) => atender(quem, rota, 'GET', p2)), juntar((p2) => daVizinha(v, quem, rota, 'GET', p2))]);
      if (a.erro) { json(res, a.erro.st, a.erro.corpo); return true; }
      /* a vizinha que falhou no meio: nada dela entra (metade do histórico dela, sem dizer, seria número faltando calado) */
      const todas = a.linhas.concat(b.erro ? [] : b.linhas.map((l) => carimbar(l, v)));
      todas.sort((x, y) => (String(x.quando || '') < String(y.quando || '') ? 1 : String(x.quando || '') > String(y.quando || '') ? -1 : 0));
      json(res, 200, { ok: true, linhas: todas.slice(pular, pular + limite), mais: todas.length > pular + limite,   /* (cada contagem foi lida até dar a página + 1, ou até acabar: sobrou linha = tem mais) */
        inteiro: a.primeira.corpo.inteiro, vizinha: b.erro ? Object.assign({ erro: (b.erro.corpo && b.erro.corpo.erro) || 'sem resposta' }, info) : info });
      return true;
    }
    if (['/localizacao-ver', '/localizacao-tudo', '/localizacao-desfazer', '/localizacao-caixa-pendentes', '/localizacao-caixa-semmedida', '/localizacao-caixa-semcodigo', '/localizacao-espaco'].indexOf(rota) < 0) return nucleo(req, res, urlObj, method, quem);
    const meu = await atender(quem, rota, 'GET', params);
    if (meu.st !== 200 || !meu.corpo || meu.corpo.ok !== true) { json(res, meu.st, meu.corpo); return true; }
    const m = meu.corpo;
    if (rota === '/localizacao-ver' && !m.endereco) { json(res, 200, m); return true; }   /* posição não cadastrada: não tem o que juntar */
    const o = await daVizinha(v, quem, rota, 'GET', params);
    const okO = o.st === 200 && o.corpo && o.corpo.ok === true;
    m.vizinha = okO ? info : Object.assign({ erro: (o.corpo && o.corpo.erro) || 'sem resposta' }, info);
    if (okO && rota === '/localizacao-ver') m.itens = m.itens.concat((o.corpo.itens || []).map((x) => carimbar(x, v)));
    /* 16/12 — o quanto a posição está cheia é com o que as DUAS têm nela; sem a resposta da vizinha, não se diz (pode ter o dela) */
    if (rota === '/localizacao-ver' && !m.defeito) {
      const oc = GPAL.ocupacaoDaPosicao(m.itens);
      m.ocupacao = okO ? { ocupacao: oc.ocupacao, motivo: oc.motivo } : { ocupacao: null, motivo: 'sem_vizinha' };
    }
    /* (22/12) a posição especial: os produtos diferentes dela são os das DUAS — sem a resposta da vizinha, não se sabe */
    if (rota === '/localizacao-ver') { const esp = especialDe(m.endereco.codigo, m.itens, okO); if (esp) m.especial = esp; else delete m.especial; }
    /* 16/12 (passo 6c) — o retrato do espaço do galpão é das DUAS: os itens dela entram nas mesmas posições, e a conta é refeita
       com tudo. Sem a resposta dela, o "mal usada" não se diz (a posição pode ter o dela) — o "não fecha" (de cada item) fica */
    if (rota === '/localizacao-espaco') {
      if (okO) m.itens = m.itens.concat((o.corpo.itens || []).map((x) => carimbar(x, v)));
      m.retrato = GPAL.retratoDoEspaco(m.itens, { vizinha_ok: okO });
    }
    if (okO && rota === '/localizacao-tudo') m.produtos = m.produtos.concat((o.corpo.produtos || []).map((x) => carimbar(x, v)));
    /* 12/12 (Codex #1263) — sem o estoque da vizinha, o PESO das posições do galpão dividido não se sabe (o dela pesa nelas): o daqui
       vai sem `kg` (o 🗺️ Mapa não mostra peso nenhum — nunca o de uma empresa só como se fosse o total); o resto (o que tem, as
       quantidades) fica, como sempre */
    if (!okO && rota === '/localizacao-tudo') { for (const x of m.produtos || []) delete x.kg; m.pesos_erro = 'sem o estoque contado da ' + (info.nome || 'outra empresa do galpão') + ', o peso não se sabe'; }
    /* (12/12) e o volume e o valor, pelo mesmo motivo (o dela ocupa e vale nas posições do galpão dividido) */
    if (!okO && rota === '/localizacao-tudo') { for (const x of m.produtos || []) { delete x.m3; delete x.custo; for (const l of x.locais || []) delete l.volume; } m.tabela_erro = 'sem o estoque contado da ' + (info.nome || 'outra empresa do galpão') + ', o volume e o valor não se sabem'; }
    if (okO && (rota === '/localizacao-caixa-pendentes' || rota === '/localizacao-caixa-semmedida' || rota === '/localizacao-caixa-semcodigo')) m.itens = m.itens.concat((o.corpo.itens || []).map((x) => carimbar(x, v)));   /* (05/12: a caixa master pendente das duas; 10/12, v145: e a sem medida; 11/12, v153: e a sem código) */
    /* o ↩️ Desfazer é o ÚLTIMO lançamento da pessoa — o mais novo entre as duas contagens; a lista (02/12), as duas juntas,
       o mais novo primeiro (a de cada contagem já vem assim), cada um com a dona */
    if (okO && rota === '/localizacao-desfazer') {
      const daLista = (c) => (Array.isArray(c.lista) ? c.lista : c.ultimo ? [c.ultimo] : []);
      const lista = daLista(m).concat(daLista(o.corpo).map((x) => carimbar(x, v)));
      lista.sort((x, y) => (String(x.quando || '') < String(y.quando || '') ? 1 : String(x.quando || '') > String(y.quando || '') ? -1 : 0));
      m.lista = lista.slice(0, GE_MAX_DESFAZ);
      m.ultimo = m.lista[0] || null;   /* o último da pessoa: o mais novo das duas */
    }
    if (rota === '/localizacao-tudo') semCusto(m);
    json(res, 200, m);
    return true;
  };

  /* o 📥 ONDE GUARDAR (a rota /localizacao-guardar-onde, a sessão já conferida) — e, com a resposta entregue (res._captura), as 2 vias (24/12) */
  async function guardarOnde(res, q, method, quem, v) {
      if (method !== 'GET') { json(res, 405, { ok: false, erro: 'só GET' }); return true; }
      const original = String(deHoje(q.get('sku') || '')).trim(), sku = chaveSku(original), qtd = Number(q.get('qtd'));   /* (`original`: o código como o Bling escreve — a tabela do catálogo procura assim; o Codex, #1380) */
      if (!sku) { json(res, 400, { ok: false, erro: 'falta o SKU do produto' }); return true; }
      if (!Number.isInteger(qtd) || qtd < 1 || qtd > 1000000) { json(res, 400, { ok: false, erro: 'quantidade inválida (número inteiro, pelo menos 1)' }); return true; }
      /* (17/12, 6g3 — o plano da nota) `evitar`: as posições que o plano já deu a outro produto da mesma nota (a reserva e as soltas não vão
         nelas); `encher=1`: cada parte vem com o plano dela (GW.encher: as posições até cobrir as peças) */
      const evitar = String(q.get('evitar') || '').split(',').map((x) => x.trim()).filter(Boolean);
      if (evitar.length > 300 || evitar.some((c) => !/^[A-Z0-9]{1,4}(-[A-Z0-9]{1,4}){1,5}$/.test(c))) { json(res, 400, { ok: false, erro: 'evitar inválido (códigos de posição separados por vírgula)' }); return true; }
      const encher = q.get('encher') === '1';
      const meu = await atender(quem, '/localizacao-casas', 'GET', { detalhe: '1', sku });
      if (meu.st !== 200 || !meu.corpo || meu.corpo.ok !== true) { json(res, meu.st, meu.corpo); return true; }
      const partes = [{ id: EU, nome: String(ctx.empresaNome || EU), corpo: meu.corpo }];
      if (v) {
        const o = await daVizinha(v, quem, '/localizacao-casas', 'GET', { detalhe: '1' });
        if (!(o.st === 200 && o.corpo && o.corpo.ok === true && o.corpo.itens)) {
          json(res, 502, { ok: false, erro: 'sem a resposta da ' + v.nome + ' (' + String((o.corpo && o.corpo.erro) || 'sem resposta').slice(0, 160) + '): não dá pra sugerir onde guardar — a posição que parece livre pode ter o produto dela' });
          return true;
        }
        partes.push({ id: v.id, nome: v.nome, corpo: o.corpo });
      }
      const mapa = mapaCadastrado(), med = medidasDoGalpao();
      if (!mapa.ok) { json(res, mapa.status || 500, { ok: false, erro: mapa.erro }); return true; }
      const capCaixas = (codigo, it, caixa, peca) => {
        if (!med) return null;
        const c = GPAL.capacidadeDoItem(med, codigo, it, caixa, undefined, peca);
        return c && Number.isInteger(c.caixas) ? c.caixas : null;
      };
      const j = GCASA.juntar(partes, { posicoes: mapa.posicoes, capacidade: (emp, s, codigo, caixa) => (caixa && caixa.medida ? capCaixas(codigo, { sku: s, master: true }, caixa, null) : null) });
      const pr = meu.corpo.produto || { sku, classe: null, caixa: null, kg_peca: null, id: null };
      const casa = j.casas.find((x) => x.empresa === EU && x.sku === sku) || null;
      /* o que está em cada posição, das duas empresas */
      const ocup = {};
      for (const pt of partes) for (const e of Object.keys(pt.corpo.itens || {})) ocup[e] = (ocup[e] || []).concat(pt.corpo.itens[e].map((it) => Object.assign({ empresa: pt.id }, it)));
      const naCasa = casa ? (ocup[casa.codigo] || []).find((it) => it.empresa === EU && it.sku === sku) : null;
      /* (o Codex, #1380) o que MAIS está contado na casa (a fixada pode ter outro produto): a divisão não a trata como vazia */
      const outrosNaCasa = casa ? (ocup[casa.codigo] || []).filter((it) => !(it.empresa === EU && it.sku === sku)).map((it) => it.sku) : [];
      const pc = pr.caixa && Number.isInteger(pr.caixa.por_caixa) && pr.caixa.por_caixa >= 1 ? pr.caixa.por_caixa : null;
      const kgCaixa = typeof pr.kg_peca === 'number' && pr.kg_peca > 0 && pc ? Math.round(pr.kg_peca * pc * 10) / 10 : null;
      /* (a peça solta conta pela medida da embalagem de UMA peça — lib/galpao-catalogo, pelo código como o Bling escreve; o Codex, #1380:
         lida ANTES da divisão — a casa do produto sem caixa master tem a capacidade pela peça) */
      const pecaBling = (() => { try { return GMP.daPeca(CACHE_DIR, { sku: original, id: pr.id }) || GCAT.medidaDaPeca(CACHE_DIR, pr.id != null ? { id: pr.id } : { codigo: original }); } catch (e) { return null; } })();
      const peca = (() => { try { return PVC.medidaDaPeca(CACHE_DIR, original, () => pecaBling); } catch (e) { return pecaBling; } })();   /* (22/12: o produto em mais de um volume chega pela medida da CAIXA 1, se informada) */
      const capCasa = !casa ? null : casa.maximo != null ? casa.maximo : peca ? capCaixas(casa.codigo, { sku, master: false }, null, peca) : null;
      /* 24/12 (6h3 do norte do estoque) — ⚖️ O LIMITE DE PESO na sugestão: a posição que a trava do 📥 Guardar recusaria (lib/galpao-peso-trava)
         não é oferecida, e a que aguenta só uma parte diz quanto. A mesma conta e os mesmos limites da trava. Os limites que não leram: os do código */
      /* (o Codex, #1670) `jaVai`: as peças que ESTA resposta já mandou pra unidade (a casa, depois a reserva) — a bandeja com mais de um lugar
         é um limite só: a parte seguinte não gasta de novo o mesmo peso. E a área de defeito da mesma bandeja também pesa (`pesam`) */
      const T = require('../galpao-peso-trava'), GPL = require('../galpao-planta'), jaVai = new Map();
      const naUnidade = (e) => (ocup[e] || []).concat(...partes.map((pt) => (pt.corpo.pesam && pt.corpo.pesam[e]) || []));
      let limsPeso = null; try { limsPeso = GPL.limitesPeso().limites; } catch (e) { limsPeso = null; }
      const peso = (codigo) => {
        const mp = /^([A-Z]{1,2}-\d{2})-/.exec(codigo);
        const c = mp ? T.pecasQueCabem({ predio: GPL.predio(mp[1]), codigo, limites: limsPeso, itensDe: naUnidade, kg: pr.kg_peca }) : null;
        return c ? { chave: c.chave, max: Math.max(0, c.max - (jaVai.get(c.chave) || 0)) } : null;
      };
      const mandou = (codigo, n) => { const k = T.chaveDa(codigo); if (k && n > 0) jaVai.set(k, (jaVai.get(k) || 0) + n); };
      const pesoCasa = casa ? (() => { try { return peso(casa.codigo); } catch (e) { return null; } })() : null;
      const divisao = GW.dividir({ chegam: qtd, por_caixa: pc, classe: pr.classe,
        casa: casa ? { codigo: casa.codigo, tem: naCasa ? naCasa.qtd : 0, alvo: casa.alvo, minimo: casa.minimo, capacidade: capCasa, cabe_peso: pesoCasa ? pesoCasa.max : null, master: !!(naCasa && naCasa.master === true),
          outros: outrosNaCasa, tipo: mapa.posicoes[casa.codigo] ? mapa.posicoes[casa.codigo].tipo : null } : null });
      /* o lugar livre em cada posição, em peças: a conta da posição VAZIA primeiro — o que não cabe nem nela é 0 (o Codex, #1380: dividir a
         bandeja com outro produto não faz caber a caixa que não cabe) —, menos o que ele já tem lá (o que só ele já enche é 0); com outro
         produto contado, o que sobra não se sabe (null: "confira se cabe") */
      const livre = (parte) => (codigo) => {
        const ali = ocup[codigo] || [], dele = ali.filter((it) => it.empresa === EU && it.sku === sku);
        let cab;
        if (parte === 'reserva') { cab = pr.caixa && pr.caixa.medida && pc ? capCaixas(codigo, { sku, master: true }, pr.caixa, null) : null; if (cab != null) cab *= pc; }
        else cab = peca ? capCaixas(codigo, { sku, master: false }, null, peca) : null;
        if (cab == null) return null;
        /* 23/12 (6g4d — D22) a peça solta na posição onde ele está em 📦 CAIXA FECHADA: o lugar que sobra é o que as caixas deixam — a parte
           da posição que elas ocupam (as caixas de lá ÷ as que cabem, pela medida da caixa) sai, e o resto conta pela medida da PEÇA, menos
           as soltas que já estão lá. Sem a medida da caixa, ou a conta das caixas não fecha: não se sabe (null: "confira se cabe") */
        const cx = parte === 'solta' ? dele.find((it) => it.master === true) : null;
        if (cx) {
          const f = FormaItem.formaDoItem(cx), m = cx.medida || (pr.caixa && pr.caixa.medida) || null;
          const cabemCx = f.caixas > 0 && m ? capCaixas(codigo, { sku, master: true }, { medida: m }, null) : null;
          if (!(cabemCx > 0)) return null;
          const sobra = Math.max(0, Math.floor(cab * Math.max(0, 1 - f.caixas / cabemCx)) - f.soltas);
          if (sobra === 0) return 0;
          return ali.length > dele.length ? null : sobra;
        }
        /* (o Codex, #1380) o que ELE já tem lá desconta antes: se só ele já enche a conta, não cabe mais — com ou sem outro junto */
        const tem = dele.reduce((n, it) => n + (Number.isInteger(it.qtd) ? it.qtd : 0), 0), resto = Math.max(0, cab - tem);
        if (resto === 0) return 0;
        return ali.length > dele.length ? null : resto;
      };
      const base = { por_caixa: pc, medida_caixa: pr.caixa && pr.caixa.medida ? pr.caixa.medida : null, kg_caixa: kgCaixa, classe: pr.classe, tem_casa: !!casa,
        casa: casa ? { codigo: casa.codigo, rua: casa.rua, andar: casa.andar } : null, posicoes: mapa.posicoes, ocupacao: ocup,
        casasDeOutros: j.casas.filter((x) => !(x.empresa === EU && x.sku === sku)).map((x) => x.codigo), eu: { empresa: EU, sku } };
      base.peso = peso;
      if (divisao.casa) mandou(divisao.casa.codigo, divisao.casa.pecas);
      const reserva = divisao.reserva.caixas > 0 ? GW.lugares(Object.assign({}, base, { parte: 'reserva', pecas: divisao.reserva.pecas, livre: livre('reserva'), evitar })) : null;
      /* (6g3) o plano da reserva: as posições da lista maior (QUANTAS_PLANO), na mesma ordem, até cobrir as caixas */
      if (reserva && encher) reserva.encher = GW.encher(GW.lugares(Object.assign({}, base, { parte: 'reserva', pecas: divisao.reserva.pecas, livre: livre('reserva'), evitar, quantas: GW.QUANTAS_PLANO })).sugestoes, divisao.reserva.pecas, pc);
      /* (o Codex, #1380) a solta não vai pra posição sugerida pra caixa fechada (o A/B sem casa, ou a reserva no chão: as duas embaixo) — as
         duas na mesma posição se misturam e a contagem perde a marca da caixa master. (6g3) Com o plano, as do plano também (as sugeridas
         continuam: o plano que não encheu nenhuma — sem medida — não solta a sugerida pra peça solta) */
      const daReserva = !reserva ? [] : reserva.sugestoes.map((x) => x.codigo).concat(reserva.encher ? reserva.encher.posicoes.map((x) => x.codigo) : []);
      const evitarSolta = evitar.concat(daReserva);
      /* o que a reserva leva: as posições do plano ou, sem ele, a 1ª sugerida (é pra ela que a tela manda) */
      const s0 = reserva && reserva.sugestoes[0], cabe0 = s0 && s0.cabe_mais != null ? s0.cabe_mais : Infinity;
      if (reserva && reserva.encher && reserva.encher.posicoes.length) for (const x of reserva.encher.posicoes) mandou(x.codigo, x.pecas);
      else if (s0) mandou(s0.codigo, Math.min(divisao.reserva.pecas, cabe0));
      const solta = divisao.solta.pecas > 0 ? GW.lugares(Object.assign({}, base, { parte: 'solta', pecas: divisao.solta.pecas, livre: livre('solta'), evitar: evitarSolta })) : null;
      if (solta && encher) solta.encher = GW.encher(GW.lugares(Object.assign({}, base, { parte: 'solta', pecas: divisao.solta.pecas, livre: livre('solta'), evitar: evitarSolta, quantas: GW.QUANTAS_PLANO })).sugestoes, divisao.solta.pecas, null);
      /* (o Codex, #1380) o que não leu em cada empresa (o giro: sem ele, a classe e as casas dela somem — a sugestão muda; as casas
         fixadas; as configurações): dito, pra tela não tomar a sugestão por certa — e o produto sem classe por falta de leitura não
         passa por "ainda não tem classe" */
      const avisos = [];
      for (const e of j.empresas) {
        if (e.giro_erro) avisos.push('o giro da ' + e.nome + ' não leu (' + String(e.giro_erro).slice(0, 120) + '): as classes e as casas dela ficam de fora — confira a sugestão');
        if (e.fixas_erro) avisos.push('as casas fixadas da ' + e.nome + ' não leram (' + String(e.fixas_erro).slice(0, 120) + '): vale a sugestão');
        if (e.config_erro) avisos.push('as ⚙️ Configurações da ' + e.nome + ' não leram: conta como inventário andando');
      }
      /* (17/12, 6g2b2) as posições cadastradas NO ALTO (🔴/🟠 — lib/galpao-esforco): o 📥 Guardar confirma antes de pôr ali a peça que
         vai embaixo (a da casa e a solta) — a zona é a do servidor, nunca adivinhada na tela */
      const alto = Object.keys(mapa.posicoes).filter((c) => GW.ZONAS_ALTO.indexOf(mapa.posicoes[c].zona) >= 0).sort();
      /* e o que do que chega vai EMBAIXO, pela regra da zona da conta (lib/galpao-guardar-onde › soEmbaixo): 'tudo' (nada sobe — o A/B sem
         casa, ou só casa e soltas), 'parte' (a casa ou as soltas embaixo e as caixas da reserva no alto) ou null (nada desce: o C) */
      const reservaBaixo = divisao.reserva.caixas > 0 && GW.soEmbaixo('reserva', pr.classe, !!casa);
      const temBaixo = !!(divisao.casa && divisao.casa.pecas > 0) || divisao.solta.pecas > 0 || reservaBaixo;
      const embaixo = !temBaixo ? null : divisao.reserva.caixas > 0 && !reservaBaixo ? 'parte' : 'tudo';
      json(res, 200, Object.assign({ ok: true, sku, qtd, classe: pr.classe, por_caixa: pc, kg_caixa: kgCaixa, avisos, alto, embaixo,
        casa: casa ? Object.assign({ codigo: casa.codigo, zona: casa.zona, ja_esta: casa.ja_esta === true, fixa: casa.fixa === true }, outrosNaCasa.length ? { outros: outrosNaCasa.slice(0, 5) } : {}) : null, divisao, reserva, solta,
        inventario_terminado: j.inventario_terminado }, meu.corpo.giro_erro ? { giro_erro: meu.corpo.giro_erro } : {},
        mapa.aviso || !med ? { medidas_erro: mapa.aviso || 'as medidas das posições não leram' } : {}));
      return true;
  }

  /* 15/12-16/12 (passos 6b2 e 6c) — o que a conta do 🧱 quanto cabe lê, UMA cópia pra 📍 posição e pro 📏 espaço: as medidas do galpão
     (o que não lê: null — a tela não diz número nenhum) e a medida da PEÇA SOLTA na caixa dela (martelete, plantadeira — sem caixa
     mãe: a da embalagem de uma peça, da tabela do Bling guardada; a caixa master e a com código não usam a da peça) */
  const medidasDoGalpao = () => { try { return GMED.todas().medidas; } catch (e) { return null; } };
  /* 22/12 — A POSIÇÃO ESPECIAL (o C-00, a madeira no chão — o prédio `avulso` da planta). O dono: "produto repetido, no máximo uns 3
     diferentes só nesse lugar" … "C-00 é especial … tem q ter tratamento diferente". A posição diz, pra quem a abre (o 📥 Guardar e o
     📍 Mapeamento), QUANTOS PRODUTOS DIFERENTES ela tem — das duas empresas do galpão; a caixa 2 de um produto em mais de um volume é o
     mesmo produto. `completo: false` (a vizinha não respondeu): não se sabe — `produtos: null`, nunca o número de uma empresa só.
     → null (a posição comum) | { limite, produtos | null, lista } */
  const LIMITE_ESPECIAL = 3;
  function especialDe(codigo, itens, completo) {
    let av = false;
    try { const e = G.ler(codigo), pr = e && require('../galpao-planta').predio(e.rua + '-' + String(e.predio).padStart(2, '0')); av = !!(pr && pr.avulso === true && pr.sala !== true);   /* (24/12: a parede do mezanino guarda muitos produtos — o limite de 3 é do C-00) */ } catch (e) { av = false; }
    if (!av) return null;
    if (completo !== true) return { limite: LIMITE_ESPECIAL, produtos: null, lista: [] };
    const vistos = new Map();
    for (const it of Array.isArray(itens) ? itens : []) {
      if (!it || !it.sku || !(Number(it.qtd) > 0)) continue;
      /* (Codex #1476) a caixa 2+ é o mesmo produto: a marca `do_volume` vem de quem é a dona do item (a rota dela põe) */
      const base = it.do_volume ? String(it.do_volume) : String(it.sku);
      const k = String(it.empresa || '') + '|' + chaveSku(base);
      if (!vistos.has(k)) vistos.set(k, base);
    }
    return { limite: LIMITE_ESPECIAL, produtos: vistos.size, lista: Array.from(vistos.values()).slice(0, 10) };
  }
  /* (17/12, 6g2) a zona e o andar de cada posição (lib/galpao-esforco), só das CADASTRADAS — a da planta sem etiqueta não se bipa (o 📥
     Guardar recusa), então não é casa nem lugar de guardar. O cadastro que não lê: erro (nunca "nenhuma posição" calado) */
  const mapaCadastrado = () => {
    /* (o Codex, #1380) a planta mudada pelo painel que não lê volta à do código, SEM as áreas de defeito que o admin marcou: sugerir
       assim mandaria pra área de defeito. Parado, dito (como o desfazer e o mover) */
    const ep = erroDaPlanta();
    if (ep) return { ok: false, status: 409, erro: 'a planta do galpão não pôde ser lida (' + ep + ') — sem saber o que é área de defeito, nada é sugerido; chame o suporte' };
    const cad = G.listar();
    if (!cad.ok) return { ok: false, erro: cad.erro };
    const tem = new Set(cad.enderecos.map((e) => e.codigo)), m = require('../galpao-esforco').doGalpao(), posicoes = {};
    for (const c of Object.keys(m.posicoes)) if (tem.has(c)) posicoes[c] = m.posicoes[c];
    return { ok: true, posicoes, aviso: m.aviso };
  };
  /* (01/01/2027) as caixas com código do produto na posição que uma lista de separação aberta vai pegar → null (pode mexer) | { st, corpo } */
  const caixasEmLista = (codigo, sku) => {
    const v = estoque().doEndereco(codigo), it = v.ok ? v.itens.find((x) => chaveSku(x.sku) === chaveSku(sku)) : null;
    if (!v.ok) return { st: 500, corpo: { ok: false, erro: v.erro } };
    if (!it || !Array.isArray(it.lpn) || !it.lpn.length) return null;
    const em = listasSep().caixaEmLista(it.lpn);
    if (!em.ok) return { st: 500, corpo: { ok: false, erro: em.erro || 'as listas de separação não leram — tente de novo' } };
    return em.caixa ? { st: 409, corpo: { ok: false, em_lista: true, erro: 'a ' + em.caixa.codigo + ' está numa lista de separação aberta' + (em.caixa.quem ? ' (' + em.caixa.quem + ')' : '') + ' — termine a lista e volte aqui' } } : null;
  };
  /* (Codex #2785) o ↩️ do acerto das caixas: as que tinham ficado saem de novo com o nº de peças de antes; as que tinham saído da fila sem imprimir voltam pra ela → o erro | null */
  const etiquetasDoDesfeito = (e, quem) => {
    const LPN = require('../galpao-lpn'), vc = estoque().verCaixas(e.mudaram.concat(e.voltaram));
    if (!vc.ok) return vc.erro;
    let erro = null;
    for (const c of Object.keys(vc.caixas)) {
      const x = vc.caixas[c], et = e.mudaram.indexOf(c) >= 0 ? null : LPN.etiqueta(c);
      if (et && !et.ok) { erro = et.erro; continue; }
      if (et && et.estado !== 'fila') continue;   /* (a impressa vale como está) */
      const f = LPN.porNaFilaDeNovo({ codigo: c, sku: x.sku, pecas: x.pecas, medida: x.medida, endereco: x.endereco, empresa: EU, quem, agora: agora() });
      if (!f.ok) erro = f.erro;
    }
    return erro;
  };
  /* (01/01/2027) 📦 os produtos de uma posição com caixas demais pro espaço dela → { SKU: { vezes, caixas, pecas, medida, ass } } (as conferidas que não leem: ninguém
     é cobrado à toa — a tarefa avisa) */
  const caixasPraConferir = (med, codigo, itens) => {
    const l = GCC.ler(CACHE_DIR), p = l.ok ? GCC.daPosicao(med, codigo, itens, l.itens) : null, r = {};
    for (const x of p ? p.itens : []) r[chaveSku(x.sku)] = { vezes: p.vezes, caixas: x.caixas, pecas: x.pecas, medida: x.medida, ass: x.ass };
    return r;
  };
  /* (01/01/2027) a que a EQUIPE mediu no galpão passa na frente da do Bling, que é a da embalagem de envio (lib/galpao-medida-peca) */
  const pecaDoBling = (it) => GMP.daPeca(CACHE_DIR, it) || GCAT.medidaDaPeca(CACHE_DIR, it.id != null ? { id: it.id } : { codigo: it.sku });
  /* (01/01/2027) o que o card do produto mostra dela: `medir_peca` (falta medir) ou `medida_peca` (a que a equipe tirou) — painel/medida-peca-galpao */
  const medidaPecaDe = (it, cap) => {
    if (cap && cap.fonte === 'unidade' && GMP.precisaMedir(CACHE_DIR, it, cap)) return { medir_peca: true };
    /* (Codex #2777) a medida guardada aparece mesmo sem conta: o monte mais alto que o vão dá "não se sabe", e sem a linha ninguém conseguia corrigir */
    const temSolta = !(Array.isArray(it.lpn) && it.lpn.length) && (it.master !== true || it.soltas > 0), m = temSolta ? GMP.paraTela(CACHE_DIR, it) : null;
    return m ? { medida_peca: m } : {};
  };
  /* 22/12 — 📦 a caixa do produto em mais de um volume cabe pela medida DELA (lib/produto-volumes-caixas › medidaDaPeca): a informada
     da caixa; a caixa 2+ sem informar, nenhuma (a conta não sai — nunca a do produto inteiro); o resto, a do Bling, como sempre */
  const pecaDe = (it) => { if ((it.master === true && !(it.soltas > 0)) || (Array.isArray(it.lpn) && it.lpn.length)) return null;   /* (01/01, GW08: a caixa com soltas junto precisa da medida da peça) */ try { return PVC.medidaDaPeca(CACHE_DIR, it.sku, () => pecaDoBling(it)); } catch (e) { return null; } };
  /* 16/12 (passo 6c3) — o que JÁ COUBE (lib/galpao-ja-coube, guardado de madrugada a partir da contagem desta empresa), lido UMA vez
     por pedido: quando passa da conta das medidas, vale ele (aplicar). O que não lê: nada — vale a conta (nunca um número inventado) */
  const jaCoubeGuardado = () => GJC.lerArquivo(path.join(CACHE_DIR, GJC.ARQUIVO)).dados || null;   /* (o que não lê vem sem `dados`) */
  const comJaCoube = (cap, sku, jc) => (jc && cap && cap.caixa ? GJC.aplicar(cap, GJC.melhor(jc, sku, cap.caixa, cap.lugar, chaveSku)) : cap);

  /* o que esta empresa faz com a contagem DELA — a sessão já foi conferida por quem chama (a rota, ou a vizinha) e o
     corpo do POST já vem lido (`body`) */
  /* 30/12 (Codex #2539) — O PEDIDO COM O CÓDIGO DE ANTES (a tela aberta, a etiqueta velha) VIRA O DE HOJE NA ENTRADA, pra conferência e gravação falarem do mesmo produto: o ➡️ Mover com o
     código velho não achava o peso e passava sem a trava. O id do produto, quando vem, manda (o código velho que hoje é de outro) */
  const deHoje = (sku, produto) => estoque().skuDeHoje(sku, produto && produto.id);
  function corpoDeHoje(b) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) return b;
    const n = Object.assign({}, b), troca = (x) => (x && typeof x === 'object' && x.sku != null ? Object.assign({}, x, { sku: deHoje(x.sku, b.produto) }) : x);
    if (b.sku != null) n.sku = deHoje(b.sku, b.produto);
    if (b.conteudo) n.conteudo = troca(b.conteudo);
    if (Array.isArray(b.itens)) n.itens = b.itens.map(troca);
    return n;
  }
  async function nucleo(req, res, urlObj, method, quem, corpo, posse, deEmpresa) {
    const p = urlObj.pathname, body = corpoDeHoje(corpo);
    /* 05/12 — a PESSOA é a empresa + o nome: quem entrou pela vizinha tem a lista do ↩️ Desfazer dele aqui como "empresa:nome"
       (o João da Girassol não é o João da GOOD); quem é daqui, o nome, como sempre */
    const conta = deEmpresa && deEmpresa !== EU ? { empresa: deEmpresa, nome: quem } : undefined;

    /* 04/12 — a versão do WMS no ar: a página do Mapeamento pergunta a cada minuto (e quando volta a ficar à vista) e, se mudou,
       se atualiza sozinha (localizacao.html › verVersao). Não toca no Bling nem no disco */
    if (method === 'GET' && p === prefixo + '/localizacao-versao') {
      json(res, 200, { ok: true, versao: require('./painel/atalhos-galpao').versaoId() });
      return true;
    }
    /* 04/12 — QUEM MAIS ESTÁ NESTA POSIÇÃO (lib/galpao-presenca; o dono: "se o Lucas for contar o A-01-01-01 e tiver com a
       posição aberta, e o Adriano depois for tb contar essa posição, mostra pro Adriano q o Lucas tá lá"). A página avisa ao
       abrir a posição e reavisa enquanto ela está aberta; { sair: true } quando sai. Só aviso: não trava nada. A memória é
       uma só pras duas empresas (o galpão é um só) — por isso não passa pela vizinha */
    if (method === 'POST' && p === prefixo + '/localizacao-presenca') {
      const b = body || {}, Pres = require('../galpao-presenca');
      if (b.sair === true) { Pres.sai({ empresa: EU, quem }); json(res, 200, { ok: true }); return true; }
      const e = enderecoCadastrado(b.codigo);
      if (e.erro) { json(res, e.st || 400, { ok: false, erro: e.erro }); return true; }
      const r = Pres.estou({ codigo: e.endereco.codigo, empresa: EU, quem, agora: typeof ctx.agora === 'function' ? ctx.agora() : Date.now() });
      json(res, 200, Object.assign({ ok: true, codigo: e.endereco.codigo }, r));   /* (04/12 (2): e de quem ela é pra lançar — a posse) */
      return true;
    }
    if (method === 'GET' && p === prefixo + '/localizacao') {
      let tela;
      /* os atalhos levam o ✅ Aprovar só pra admin (ctx.souAdmin — a regra da aprovação); sem a peça, ninguém */
      /* 04/12 — com o galpão dividido com a vizinha, a tela sabe de quem ela é (o produto daqui também leva o selo da dona) */
      const v = vizinha(), casa = v ? { id: EU, nome: String(ctx.empresaNome || EU) } : null;
      try { tela = require('./painel/localizacao').renderizar(marca, { admin: typeof ctx.souAdmin === 'function' && ctx.souAdmin(quem) === true, casa }); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela de localização: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }

    /* 05/12 (passo 3b) — a tela 🗃️ Caixa master pendente (lib/checkout/painel/caixa-pendente): o contado sem a resposta, respondido
       sem recontar — os atalhos do WMS (o ✅ Aprovar só pra admin, a mesma regra do Mapeamento) */
    if (method === 'GET' && p === prefixo + '/localizacao-caixas') {
      let tela;
      try { tela = require('./painel/caixa-pendente').renderizar(marca, { admin: typeof ctx.souAdmin === 'function' && ctx.souAdmin(quem) === true }); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela da caixa master: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }
    /* 18/12 (passo 8b1d2) — a tela ⬇️ Reposição (lib/checkout/painel/repor): as reposições de agora pela rua, e o fazer (bipar a caixa e
       a casa — o POST do mesmo caminho, abaixo) */
    if (method === 'GET' && p === prefixo + '/localizacao-repor') {
      let tela;
      try { tela = require('./painel/repor').renderizar(marca, { admin: typeof ctx.souAdmin === 'function' && ctx.souAdmin(quem) === true }); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela da reposição: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }
    /* 10/12 (v144) — a tela 🔖 Caixas com código (lib/checkout/painel/caixa-codigo): bipar a caixa, o que ela tem e onde guardar */
    if (method === 'GET' && p === prefixo + '/localizacao-caixa-codigo') {
      let tela;
      try { tela = require('./painel/caixa-codigo').renderizar(marca, { admin: typeof ctx.souAdmin === 'function' && ctx.souAdmin(quem) === true }); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela das caixas com código: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }

    /* 16/12 (passo 6c) — 📏 O RETRATO DO ESPAÇO: cada item contado desta empresa, em cada posição, com quanto cabe dele ali
       (lib/galpao-palete › capacidadeDoItem — caixa master, caixa com código, peça na caixa dela), e o retrato (retratoDoEspaco). O
       estoque, as medidas, as caixas conhecidas e a tabela do Bling lidos UMA vez. Fora a área de defeito. As medidas que não leem:
       os itens vão sem a conta (tudo "sem conta", dito — nunca um número inventado) */
    if (method === 'GET' && p === prefixo + '/localizacao-espaco') {
      const r = estoque().porPosicao({ caixas: true });
      if (!r.ok) { json(res, 500, r); return true; }
      const med = medidasDoGalpao();
      const ends = Object.keys(r.posicoes).filter((e) => !ehDefeito(e));
      const skus = [];
      for (const e of ends) for (const it of r.posicoes[e]) skus.push(it.sku);
      const cx = skus.length ? estoque().caixasDe(skus) : { ok: true, caixas: {} };
      const conhecidas = cx && cx.ok ? cx.caixas : {};
      const jc = med ? jaCoubeGuardado() : null;   /* (16/12, 6c3: o que já coube vale quando passa da conta) */
      const itens = [];
      for (const e of ends) for (const it of r.posicoes[e]) {
        const cap = med ? comJaCoube(GPAL.capacidadeDoItem(med, e, it, conhecidas[chaveSku(it.sku)], undefined, pecaDe(it)), it.sku, jc) : null;
        /* (18/12, 8b2b1) a FORMA do item vai junto — o 🧩 juntar (lib/galpao-juntar) precisa: as peças, a caixa master e a medida dela, e
           a medida de CADA caixa com código (a conta do quanto cabe usa uma de referência) */
        const forma = itemDoDetalhe(it), cxs = Array.isArray(it.caixas) ? it.caixas : [];
        delete forma.sku;   /* (o SKU da contagem, como sempre) */
        if (forma.lpn) forma.caixas_medidas = cxs.map((c) => (c && c.medida) || null);
        itens.push(Object.assign({ endereco: e, sku: it.sku, nome: it.nome || null, contado_em: it.contagem_em || it.contado_em || null, capacidade: cap }, forma));
      }
      json(res, 200, { ok: true, itens, medidas_erro: med ? undefined : 'as medidas das posições não leram', retrato: GPAL.retratoDoEspaco(itens, { vizinha_ok: true }) });
      return true;
    }
    /* 16/12 (passo 6f2b) — 🏠 AS CASAS: a PARTE desta empresa na escolha (quem junta é a rota de quem pediu — o galpão é um só): o
       giro dela (lib/galpao-giro, só A e B), o que está contado em cada posição (fora a área de defeito), as caixas master desses
       produtos e se o inventário DELA terminou (D18, ⚙️ Configurações). O que não lê vai dito: o giro que não lê, sem produtos; a
       configuração que não lê, o inventário em andamento (o lado seguro: só onde o produto já está) */
    if (method === 'GET' && p === prefixo + '/localizacao-casas') {
      const r = estoque().porPosicao();
      if (!r.ok) { json(res, 500, r); return true; }
      const ocupacao = {};
      for (const e of Object.keys(r.posicoes)) if (!ehDefeito(e)) ocupacao[e] = r.posicoes[e].map((it) => chaveSku(it.sku)).filter(Boolean);
      const lg = require('../galpao-giro').lerArquivo(CACHE_DIR), produtos = {};
      const gp = lg.ok && lg.dados ? lg.dados.produtos : {};
      for (const s of Object.keys(gp)) if (gp[s] && GCASA.COM_CASA.indexOf(gp[s].classe) >= 0) produtos[s] = gp[s];
      const cx = Object.keys(produtos).length ? estoque().caixasDe(Object.keys(produtos)) : { ok: true, caixas: {} };
      /* (17/12, 6f2c1) o NOME e a FOTO de cada produto, pra tela 🏠 Casas dizer qual é: do que está contado (o giro não guarda nome);
         o que não está contado em lugar nenhum vai sem (a tela mostra o SKU) */
      const nomes = {};
      for (const e of Object.keys(r.posicoes)) for (const it of r.posicoes[e]) {
        const k = chaveSku(it.sku);
        if (k && produtos[k] && !nomes[k] && (it.nome || it.img)) nomes[k] = { nome: it.nome || null, img: fotoDoIndice(it.sku) || it.img || null };
      }
      const GCF = require('../galpao-configuracoes'), cfg = GCF.ler(GCF.arquivo(CACHE_DIR));
      const fx = GFIX.ler(GFIX.arquivo(CACHE_DIR));   /* (17/12, 6f2c2: as casas fixadas pelo admin; o arquivo que não lê vai dito, e vale a sugestão) */
      /* (17/12, 6g2 — `detalhe=1`, pro 📥 onde guardar) o que está em cada posição, com a forma (quantas, caixa master, peças por caixa,
         a medida dela, caixa com código) — a mesma leitura da contagem; e (`sku`) o produto que chega: a classe no giro (sem classe:
         null — vale B), a caixa master conhecida e o peso de uma peça (lib/galpao-pesos; sem ele, null) */
      const detalhe = urlObj.searchParams.get('detalhe') === '1';
      const extra = {};
      if (detalhe) {
        extra.itens = {};
        const pzDet = pesosDoGalpao();
        for (const e of Object.keys(r.posicoes)) {
          if (ehDefeito(e)) {   /* (o Codex, #1670) a área de defeito nunca é sugerida, mas PESA na bandeja que divide com o lugar bom — só a quantidade e o peso, à parte */
            (extra.pesam || (extra.pesam = {}))[e] = r.posicoes[e].map((it) => { const kg = pzDet.ok ? GPESOS.kgDaPeca(pzDet.skus[chaveSku(it.sku)], it.id) : null; return { qtd: it.qtd, kg: kg > 0 ? kg : null }; });
            continue;
          }
          /* (24/12, 6h3) com o peso de UMA peça, quando se sabe: a sugestão soma o que já está na unidade, das duas empresas */
          extra.itens[e] = r.posicoes[e].map((it) => { const kg = pzDet.ok ? GPESOS.kgDaPeca(pzDet.skus[chaveSku(it.sku)], it.id) : null; return Object.assign(itemDoDetalhe(it), kg > 0 ? { kg } : {}); }).filter((x) => x.sku);
        }
        const ks = chaveSku(deHoje(urlObj.searchParams.get('sku') || ''));
        if (ks) {
          const cxs = estoque().caixasDe([ks]), pz = pesosDoGalpao();
          let id = null;
          for (const e of Object.keys(r.posicoes)) { const it = r.posicoes[e].find((x) => chaveSku(x.sku) === ks && x.id != null); if (it) { id = it.id; break; } }
          extra.produto = { sku: ks, classe: gp[ks] && typeof gp[ks].classe === 'string' ? gp[ks].classe : null, caixa: cxs && cxs.ok && cxs.caixas[ks] ? cxs.caixas[ks] : null,
            kg_peca: pz.ok ? GPESOS.kgDaPeca(pz.skus[ks], id) : null, id };
        }
      }
      json(res, 200, Object.assign({ ok: true, ocupacao, produtos, nomes, fixas: fx.ok ? fx.fixas : {}, caixas: cx && cx.ok ? cx.caixas : {}, ...extra,
        giro: lg.ok && lg.dados ? Object.assign({ em: lg.dados.em || null, de: lg.dados.de || null, ate: lg.dados.ate || null, dias_de_dado: lg.dados.dias_de_dado == null ? null : lg.dados.dias_de_dado, com_classe: lg.dados.com_classe === true },
          /* (18/12, 6d4b) a 📅 temporada que não leu de madrugada: a 🏠 Casas diz (só vale a classe dos últimos 30 dias) */
          lg.dados.temporada && typeof lg.dados.temporada === 'object' && lg.dados.temporada.erro ? { temporada_erro: String(lg.dados.temporada.erro).slice(0, 300) } : {}) : null,
        inventario_terminado: cfg.ok ? cfg.config.inventario_terminado === true : false },
        lg.ok ? {} : { giro_erro: lg.erro }, cfg.ok ? {} : { config_erro: cfg.erro }, fx.ok ? {} : { fixas_erro: fx.erro }));
      return true;
    }
    /* 17/12 (passo 6f2c2) — 📌 FIXAR (ou trocar, ou soltar) a 🏠 casa de um produto DESTA empresa. Quem chega aqui já é o admin (a rota
       de quem pediu conferiu) e a posição já não é a casa fixada de um produto da outra empresa (idem). Aqui: a posição existe na planta,
       não é área de defeito, e o produto é A ou B no giro desta empresa (o C não tem casa fixa). Soltar vale sempre */
    if (method === 'POST' && p === prefixo + '/localizacao-casa-fixar') {
      const sku = chaveSku(body && body.sku), pedido = String((body && body.codigo) || '').trim();
      if (!sku) { json(res, 400, { ok: false, erro: 'falta o SKU do produto' }); return true; }
      let codigo = '';
      if (pedido) {
        const b = G.buscar(pedido);
        if (!b.ok) { json(res, /inválido/.test(b.erro) ? 400 : 500, b); return true; }
        if (!b.endereco) { json(res, 400, { ok: false, erro: b.codigo + ' não está cadastrada na planta' }); return true; }
        if (ehDefeito(b.endereco.codigo)) { json(res, 400, { ok: false, erro: b.endereco.codigo + ' é área de defeito: não é casa de produto' }); return true; }
        const lg = require('../galpao-giro').lerArquivo(CACHE_DIR);
        if (!lg.ok || !lg.dados) { json(res, 409, { ok: false, erro: 'sem o giro desta empresa (' + (lg.erro || 'ainda não feito') + '): não dá pra saber se o ' + sku + ' é A ou B' }); return true; }
        const pg = lg.dados.produtos && lg.dados.produtos[sku];
        if (!pg || GCASA.COM_CASA.indexOf(pg.classe) < 0) { json(res, 400, { ok: false, erro: 'o ' + sku + (pg && pg.classe ? ' é classe ' + pg.classe : ' não está no giro') + ': só o A e o B têm casa fixa' }); return true; }
        codigo = b.endereco.codigo;
      }
      const r = GFIX.gravar(GFIX.arquivo(CACHE_DIR), { sku, codigo, quem, agora: typeof ctx.agora === 'function' ? ctx.agora() : Date.now() });
      if (!r.ok) { json(res, r.status || 500, { ok: false, erro: r.erro }); return true; }
      json(res, 200, { ok: true, sku: r.sku, fixa: r.fixa, antes: r.antes });
      return true;
    }
    if (method === 'GET' && p === prefixo + '/localizacao-ver') {
      const b = G.buscar(urlObj.searchParams.get('codigo') || '');
      if (!b.ok) { json(res, /inválido/.test(b.erro) ? 400 : 500, b); return true; }
      if (!b.endereco) { json(res, 200, Object.assign({ ok: true, endereco: null, codigo: b.codigo, itens: [] }, ehDefeito(b.codigo) ? { defeito: true } : {})); return true; }
      const r = estoque().doEndereco(b.endereco.codigo, { caixas: true });
      if (!r.ok) { json(res, 500, r); return true; }
      /* 15/12 (passo 6b2) — 🧱 QUANTO CABE AQUI de cada produto em caixa master (lib/galpao-palete › capacidadeDoItem): as medidas do
         galpão e as caixas conhecidas dos produtos, lidas UMA vez pra posição. Fora a área de defeito (não é lugar de guardar); o que
         não lê, ou falta medida: sem `capacidade` (a tela não diz nada — nunca um número inventado) */
      /* (16/12) e a PEÇA SOLTA na caixa dela (martelete, plantadeira — sem caixa mãe): a medida da embalagem de uma peça, da tabela
         do Bling guardada (lib/galpao-catalogo › medidaDaPeca; sem a tabela ou a medida: sem conta) */
      let med = null, conhecidas = {}, jc = null;
      if (!ehDefeito(b.endereco.codigo) && r.itens.length) {
        med = medidasDoGalpao();
        const cx = estoque().caixasDe(r.itens.map((it) => it.sku));
        conhecidas = cx && cx.ok ? cx.caixas : {};
        jc = med ? jaCoubeGuardado() : null;   /* (16/12, 6c3: o que já coube vale quando passa da conta — "já couberam N") */
      }
      const itens = [], confVer = med ? caixasPraConferir(med, b.endereco.codigo, r.itens) : {};   /* (01/01/2027: 📦 as caixas que não podem estar todas aqui) */
      const pmVer = ehDefeito(b.endereco.codigo) ? null : require('./completar-tabela-wms').faltaDe(CACHE_DIR, agora());   /* (30/12: o que falta de peso e medida em cada produto, pro quadro no card; não leu: não se sabe, a tela não pede) */
      const pzVer = pesosDoGalpao();   /* (21/12, 6h2: o peso de uma peça — a trava do peso soma a posição com as duas empresas) */
      for (const it of r.itens) {
        if (pzVer.ok) it.kg = GPESOS.kgDaPeca(pzVer.skus[chaveSku(it.sku)], it.id);
        const cap = med ? comJaCoube(GPAL.capacidadeDoItem(med, b.endereco.codigo, it, conhecidas[chaveSku(it.sku)], undefined, pecaDe(it)), it.sku, jc) : null;
        delete it.caixas;   /* (as caixas de cada uma só servem pra conta: a tela da posição não lista caixa por caixa aqui) */
        /* (22/12, Codex #1476) a caixa 2+ do produto em mais de um volume diz de QUEM ela é (`do_volume`, como no /localizacao-tudo): só a
           dona sabe — a vizinha, ao juntar a posição, não lê o registro de volumes daqui (a posição especial conta produtos diferentes) */
        const semCad = require('../galpao-sem-cadastro').doSku(CACHE_DIR, it.sku);   /* (30/12: 🚫 o cadastro excluído no Bling) */
        const cxv = caixaDe(it.sku), pmIt = pmVer && pmVer.ok ? pmVer.de(it) : null;
        itens.push(Object.assign(it, semCad ? { sem_cadastro: { motivo: semCad.motivo, desde: semCad.desde } } : {}, pmIt && pmIt.falta.length ? Object.assign({ pm_falta: pmIt.falta }, pmIt.bling ? { pm_bling: pmIt.bling } : {}) : {}, { img: fotoDoIndice(it.sku) || it.img, fila: await filaDe(it.sku) }, cap ? { capacidade: cap } : {}, cxv ? { do_volume: cxv.base } : {}, medidaPecaDe(it, cap), confVer[chaveSku(it.sku)] ? { conferir_caixas: confVer[chaveSku(it.sku)] } : {}));
      }
      /* 16/12 — QUANTO A POSIÇÃO ESTÁ CHEIA pela conta, com todos os itens dela (lib/galpao-palete › ocupacaoDaPosicao; o dono: o "cabem"
         de cada um "boiando la qdo tem mais várias outras caixas na posicao, nao vale de nada"). Com a vizinha, quem junta refaz */
      const oc = GPAL.ocupacaoDaPosicao(itens);
      const esp = especialDe(b.endereco.codigo, itens, true);   /* (22/12: a posição especial — com a vizinha, quem junta refaz com as duas) */
      json(res, 200, Object.assign({ ok: true, endereco: b.endereco, codigo: b.endereco.codigo, itens }, ehDefeito(b.endereco.codigo) ? { defeito: true } : { ocupacao: { ocupacao: oc.ocupacao, motivo: oc.motivo } }, esp ? { especial: esp } : {}));
      return true;
    }

    if (method === 'GET' && p === prefixo + '/localizacao-tudo') {
      const r = estoque().resumo(undefined, { caixas: true });   /* (12/12: com a 📦 caixa master de cada lugar — o volume dela) */
      if (!r.ok) { json(res, 500, r); return true; }
      /* 12/12 — o PESO de uma peça de cada produto (lib/galpao-pesos: a madrugada e a planilha do Bling), pro 🗺️ Mapa somar por
         posição, nível e prédio (o dono: "E sobre os pesos nos prédios?"): `kg` = número, ou null (sem peso); os pesos que não
         leram não mandam `kg` nenhum (e `pesos_erro` diz) — a tela não mostra peso (nunca "0 kg") */
      const pz = pesosDoGalpao();
      /* 12/12 — e o VOLUME (m³) e o CUSTO de uma peça (lib/galpao-catalogo › porId: a tabela do Bling guardada, pelo ID da contagem
         — o dono: "Faz tudo": o volume ocupado e o valor parado). O custo só pro ADMIN (funcionário não vê custo — o dono decide se
         muda); a tabela que não lê não manda nenhum dos dois (e `tabela_erro` diz): o mapa não mostra volume nem valor.
         Quem é admin: a sessão DAQUI. O pedido da VIZINHA (`deEmpresa`, o atender interno) leva o custo sempre — quem tira é a borda
         DELA, com a sessão de quem pediu lá (Codex #1268: o nome de quem pediu lá não é uma pessoa daqui — o funcionário de lá com o
         nome de um admin daqui veria o custo; o admin de lá que não está na lista daqui ficaria sem) */
      const tb = GCAT.porId(CACHE_DIR), adm = (!!deEmpresa && deEmpresa !== EU) || (typeof ctx.souAdmin === 'function' && ctx.souAdmin(quem) === true);
      const daTabela = (x) => { const y = x.id != null ? tb.porId[String(x.id)] : null; const mi = y && y.m3 != null ? null : PPM.medidaDe(CACHE_DIR, { id: x.id, codigo: x.sku }); return Object.assign({ m3: y && y.m3 != null ? y.m3 : mi ? Math.round(mi.l * mi.a * mi.p * 1e3) / 1e9 : null }, adm ? { custo: y ? y.custo : null } : {}); };
      /* (12/12, o dono: "Mapa de volume é o q tiver na posicao, seja caixa master ou produto unitario") cada lugar leva o `volume` do
         que está nele — a caixa master pela 📏 dela, o solto pela peça (lib/galpao-catalogo › volumeNaPosicao) */
      /* 22/12 (Codex #1452) — 📦 a caixa 2+ do produto em mais de um volume (lib/galpao-volume) leva o ID do produto (o saldo é o dele), mas
         NÃO é outro produto: vai marcada (`do_volume`), sem o custo (é o da caixa 1 — contar de novo dobrava o valor parado) e sem o
         volume da peça (o da tabela é o do produto INTEIRO; o da caixa ainda não se sabe: "sem medida", nunca o do produto de novo) */
      /* 22/12 — a MEDIDA informada de cada caixa (lib/produto-volumes-caixas): o volume da linha da caixa 2+ é o dela (sem informar,
         "sem medida"); o da caixa 1, o informado dela (sem informar, o da tabela — o produto inteiro) */
      const medCx = PVC.medidasDasLinhas(CACHE_DIR);
      const produtos = r.produtos.filter((x) => x.total > 0).map((x) => { const cxv = caixaDe(x.sku); const mcx = medCx.ok ? medCx.porChave[x.chave] : null; const t = !tb.ok ? null : cxv ? Object.assign({ m3: mcx ? mcx.m3 : null }, adm ? { custo: null } : {}) : mcx ? Object.assign(daTabela(x), { m3: mcx.m3 }) : daTabela(x); return Object.assign(cxv ? { do_volume: cxv.base } : {}, { sku: x.sku, nome: x.nome || null, ean: x.ean || null, img: fotoDoIndice(x.sku) || x.img || null, total: x.total,
        locais: x.locais.map((l) => Object.assign({ endereco: l.endereco, qtd: l.qtd, contado_em: l.contado_em || null, contado_por: l.contado_por || null }, ehDefeito(l.endereco) ? { defeito: true } : {}, t ? { volume: GCAT.volumeNaPosicao(l, t.m3) } : {})) },
        pz.ok ? { kg: GPESOS.kgDaPeca(pz.skus[x.chave], x.id) } : {}, t || {}); });
      json(res, 200, Object.assign({ ok: true, produtos }, pz.ok ? {} : { pesos_erro: pz.erro }, tb.ok ? {} : { tabela_erro: tb.erro }));
      return true;
    }

    if (method === 'GET' && p === prefixo + '/localizacao-produto') {
      const r = estoque().ondeEsta(urlObj.searchParams.get('sku') || '');
      if (!r.ok) { json(res, /falta/.test(r.erro) ? 400 : 500, r); return true; }
      for (const l of r.locais) if (ehDefeito(l.endereco)) l.defeito = true;   /* 02/12: o lugar que é área de defeito vem marcado */
      const cx = estoque().caixaDe(r.sku);   /* 05/12 (passo 3b): quantas peças em cada caixa master, a última conhecida — a tela traz preenchida */
      json(res, 200, Object.assign(r, { fila: await filaDe(r.sku) }, cx.ok && cx.por_caixa ? { por_caixa: cx.por_caixa } : {}, cx.ok && cx.medida ? { medida_caixa: cx.medida } : {}));   /* (09/12: e a 📏 da caixa) */
      return true;
    }

    /* 03/12 — o saldo do produto no Bling, no depósito GERAL e no DEFEITOS (o card de lançar) */
    if (method === 'GET' && p === prefixo + '/localizacao-saldo') {
      const sku = String(deHoje(urlObj.searchParams.get('sku') || '')).trim();
      if (!sku) { json(res, 400, { ok: false, erro: 'falta o SKU' }); return true; }
      json(res, 200, await saldosPorDeposito(sku));
      return true;
    }
    /* 03/12 — o mesmo, de todos os produtos da posição (a lista "Já está nesta posição") */
    if (method === 'GET' && p === prefixo + '/localizacao-saldos') {
      const endereco = String(urlObj.searchParams.get('endereco') || '').trim();
      if (!endereco) { json(res, 400, { ok: false, erro: 'falta a posição' }); return true; }
      json(res, 200, await saldosDaPosicaoNoBling(endereco));
      return true;
    }

    /* 01/12 — o HISTÓRICO dos lançamentos do galpão desta empresa (o dono: "por quem lançou, quando, hora, qual item,
       quantidade, o que tinha antes, onde, e quanto ficou daquela alteração"). Só lê */
    if (method === 'GET' && p === prefixo + '/localizacao-historico') {
      const q = urlObj.searchParams;
      /* 04/12 — `sku`: o 🕘 Histórico de UM produto (o botão ao lado da 🏷️ Etiqueta) — só as linhas dele */
      const r = estoque().historico({ filtro: String(q.get('q') || '').slice(0, 120), sku: String(q.get('sku') || '').slice(0, 120), limite: q.get('limite'), pular: q.get('pular') });
      json(res, r.ok ? 200 : 500, r);
      return true;
    }

    /* 01/12 — DESFAZER o último lançamento DA PESSOA da sessão (nunca o de outra): o GET diz qual é; o POST desfaz aquele
       (o id que a tela mostrou) e sobe pro Bling a lista de posições do produto como ficou */
    if (p === prefixo + '/localizacao-desfazer' && method === 'GET') {
      const r = estoque().desfaziveisDe(conta || quem);   /* 02/12: o último E a lista dos que ainda dá pra desfazer */
      json(res, r.ok ? 200 : 500, r);
      return true;
    }
    if (p === prefixo + '/localizacao-desfazer' && method === 'POST') {
      /* Codex #1094 (4ª): o lançamento de ANTES de a área de defeito do prédio mudar não se desfaz — devolveria o contado
         pra outra conta (o de defeito apagado pra esvaziar o prédio voltaria direto pro GERAL). A planta ilegível: parado */
      const ep = erroDaPlanta();
      if (ep) { json(res, 409, { ok: false, erro: 'a planta do galpão não pôde ser lida (' + ep + ') — sem saber o que é área de defeito, o desfazer fica parado; chame o suporte' }); return true; }
      const lz = estoque().desfaziveisDe(conta || quem), alvo = lz.ok ? (lz.lista || []).find((x) => x.id === String((body && body.id) || '')) : null;
      /* 03/12 — desfazer que DEVOLVERIA produto pra uma posição que saiu da planta (o nível virou chapa depois do lançamento):
         parado — o contado iria pra um lugar que não existe mais */
      for (const c of (alvo && alvo.celulas) || []) {
        const fora = Number(c.antes) > 0 ? foraDaPlanta(c.endereco) : null;
        if (fora) { json(res, 409, { ok: false, mudou: true, fora: true, erro: c.endereco + ' saiu da planta depois do seu lançamento (' + fora.erro + ') — não dá mais pra desfazer: lance a correção' }); return true; }
      }
      for (const c of (alvo && alvo.celulas) || []) {
        const mudou = defeitoMudouDesde(c.endereco, alvo.quando);
        if (mudou !== false) {
          json(res, 409, { ok: false, mudou: true, erro: mudou === null ? 'a planta do galpão não pôde ser lida — sem saber o que é área de defeito, o desfazer fica parado; chame o suporte'
            : c.endereco + ' mudou de conta (a área de defeito do prédio) depois do seu lançamento — não dá mais pra desfazer (lance a correção)' });
          return true;
        }
      }
      /* (Codex #2785) o acerto das caixas não se desfaz com uma delas numa lista aberta, como ele não se faz */
      const emL = alvo && alvo.tipo === 'acertar' ? caixasEmLista(alvo.celulas[0].endereco, alvo.sku) : null;
      if (emL) { json(res, emL.st, emL.corpo); return true; }
      if (posseMudou(res, posse)) return true;
      const r = estoque().desfazer({ id: body && body.id, quem, conta, agora: agora() });
      if (!r.ok) { json(res, (r.travado || r.mudou || r.nada) ? 409 : /não consegui/.test(r.erro) ? 500 : 400, r); return true; }
      if (r.etiquetas) { let fe; try { fe = etiquetasDoDesfeito(r.etiquetas, quem); } catch (err) { fe = String((err && err.message) || err).slice(0, 120); } if (fe) r.fila_erro = fe; }
      await avisarQueLancou(posse, quem);
      json(res, 200, Object.assign(r, { bling: await blingDaResposta(r.sku, quem) }));
      return true;
    }

    /* 05/12 (passo 3b) — 📦 A CAIXA MASTER SEM RECONTAR (o dono: "informar se de repente a posição toda tem caixa master ou não,
       pra não ter que refazer de novo item por item"): o contado sem a resposta — fora a área de defeito (de lá a separação não
       tira; a planta ilegível não esconde nada) —, a resposta de um produto e o "nada aqui é caixa master" de uma posição. Só a
       resposta muda: a quantidade, a foto do Bling e quem contou ficam (lib/galpao-estoque) */
    if (method === 'GET' && (p === prefixo + '/localizacao-caixa-pendentes' || p === prefixo + '/localizacao-caixa-semmedida' || p === prefixo + '/localizacao-caixa-semcodigo')) {   /* (10/12, v145: e a sem medida — abaixo; 11/12, v153: e a sem código) */
      const r = p === prefixo + '/localizacao-caixa-semmedida' ? estoque().caixasSemMedida() : p === prefixo + '/localizacao-caixa-semcodigo' ? estoque().caixasSemCodigo() : estoque().pendentesCaixa();
      if (!r.ok) { json(res, 500, r); return true; }
      const defeito = (end) => { try { return ehDefeito(end) === true; } catch (e) { return false; } };
      json(res, 200, { ok: true, itens: r.itens.filter((x) => !defeito(x.endereco)).map((x) => Object.assign(x, { img: fotoDoIndice(x.sku) || x.img || null })) });
      return true;
    }
    if (method === 'POST' && (p === prefixo + '/localizacao-caixa-responder' || p === prefixo + '/localizacao-caixa-nada')) {
      const e = enderecoCadastrado((body && body.codigo) || '');
      if (e.erro) { json(res, e.st || 400, { ok: false, erro: e.erro }); return true; }
      if (p === prefixo + '/localizacao-caixa-responder' && body.master === true && !medidaValida(body.medida)) { json(res, 400, faltaMedida()); return true; }   /* (09/12: o Sim leva a 📏) */
      const r = p === prefixo + '/localizacao-caixa-nada' ? estoque().responderPosicao({ endereco: e.endereco.codigo, itens: body.itens, quem })
        : estoque().responderCaixa({ endereco: e.endereco.codigo, sku: body.sku, qtd: body.qtd, contado_em: body.contado_em, master: body.master, por_caixa: body.por_caixa, medida: body.medida, quem, agora: agora() });
      if (!r.ok) { json(res, r.travado || r.mudou ? 409 : /falta|inválid|não fecham/.test(r.erro) ? 400 : 500, r); return true; }
      json(res, 200, r);
      return true;
    }
    /* 10/12 (WMS v145) — 📏 A CAIXA MASTER SEM MEDIDA, pro dia sem tarefa (o dono: "pega o palete, as cxs master e etiqueta e mede
       elas, as q não tiverem tal informação"): a lista é a da pendente, acima (fora a área de defeito, com a foto do índice), com
       a caixa master contada sem a medida (ou sem as peças por caixa); e o completar dela, sem recontar (lib/galpao-estoque ›
       medirCaixa) */
    /* 11/12 (WMS v155) — ✅ ETIQUETEI: as peças sem etiqueta EAN de um produto numa posição ganharam a etiqueta (lib/galpao-estoque ›
       etiquetouEan) — a marca sai, sem recontar; a tarefa 🟢 some */
    if (method === 'POST' && p === prefixo + '/localizacao-ean-ok') {
      const e = enderecoCadastrado((body && body.codigo) || '');
      if (e.erro) { json(res, e.st || 400, { ok: false, erro: e.erro }); return true; }
      const r = estoque().etiquetouEan({ endereco: e.endereco.codigo, sku: body.sku, desde: body.desde, contado_em: body.contado_em });
      if (!r.ok) { json(res, r.travado || r.mudou ? 409 : /não consegui/.test(r.erro) ? 500 : 400, r); return true; }
      json(res, 200, r);
      return true;
    }
    if (method === 'POST' && p === prefixo + '/localizacao-caixa-medir') {
      const e = enderecoCadastrado((body && body.codigo) || '');
      if (e.erro) { json(res, e.st || 400, { ok: false, erro: e.erro }); return true; }
      const r = estoque().medirCaixa({ endereco: e.endereco.codigo, sku: body.sku, qtd: body.qtd, contado_em: body.contado_em, por_caixa: body.por_caixa, medida: body.medida, quem, agora: agora() });
      if (!r.ok) { json(res, r.travado || r.mudou ? 409 : /não consegui/.test(r.erro) ? 500 : 400, r); return true; }
      json(res, 200, r);
      return true;
    }

    /* 01/01/2027 — 📦 CABE? Antes de gravar: as caixas que a pessoa disse, com a medida dela, passariam do espaço da posição? Só avisa (a tela pergunta); o que não se
       sabe (a posição sem medida, a área de defeito, o que não leu) é `demais: null` — lança como sempre */
    if (method === 'GET' && p === prefixo + '/localizacao-caixa-cabe') {
      const q = urlObj.searchParams, e = enderecoCadastrado(q.get('codigo') || ''), cod = e.erro ? null : e.endereco.codigo;
      const med = cod && !ehDefeito(cod) ? medidasDoGalpao() : null, v = med ? estoque().doEndereco(cod, { caixas: true }) : null;
      json(res, 200, { ok: true, demais: v && v.ok ? GCC.aoLancar({ medidas: med, endereco: cod, itens: v.itens, sku: deHoje(q.get('sku') || ''), caixas: q.get('caixas'), medida: { l: q.get('l'), a: q.get('a'), p: q.get('p') }, somar: q.get('somar') === '1' }) : null });
      return true;
    }
    /* 01/01/2027 — 📦 QUANTAS CAIXAS SÃO DE VERDADE: o acerto do nº de caixas (as peças não mudam) e o "está certo" */
    if (method === 'POST' && (p === prefixo + '/localizacao-caixa-acertar' || p === prefixo + '/localizacao-caixa-certa')) {
      const e = enderecoCadastrado((body && body.codigo) || '');
      if (e.erro) { json(res, e.st || 400, { ok: false, erro: e.erro }); return true; }
      const cod = e.endereco.codigo;
      if (p === prefixo + '/localizacao-caixa-certa') {
        const v = estoque().doEndereco(cod, { caixas: true }), med = v.ok ? medidasDoGalpao() : null;
        if (!v.ok || !med) { json(res, 500, { ok: false, erro: v.ok ? 'as medidas das posições não leram — tente de novo' : v.erro }); return true; }
        const x = caixasPraConferir(med, cod, v.itens)[chaveSku(body.sku)];
        if (!x || x.ass !== String(body.ass || '')) { json(res, 409, { ok: false, mudou: true, erro: 'esse produto mudou em ' + cod + ' depois que a tela abriu — atualize a tela' }); return true; }
        const r = GCC.conferir(CACHE_DIR, { endereco: cod, sku: body.sku, ass: x.ass }, quem, agora());
        if (r.ok) console.log('[WMS] ' + quem + ' conferiu as caixas de ' + body.sku + ' em ' + cod + ': são ' + x.caixas + ' mesmo');
        json(res, r.ok ? 200 : r.st || 500, r);
        return true;
      }
      /* a caixa que uma lista de separação aberta já escolheu não muda no meio do caminho (a pessoa vai até ela com a etiqueta e o nº de peças da lista) */
      const emL = caixasEmLista(cod, body.sku);
      if (emL) { json(res, emL.st, emL.corpo); return true; }
      const r = estoque().acertarCaixas({ endereco: cod, sku: body.sku, qtd: body.qtd, contado_em: body.contado_em, tinha: body.tinha, caixas: body.caixas, medida: body.medida, quem, conta, agora: agora() });
      if (!r.ok) { json(res, r.travado || r.mudou ? 409 : /não consegui/.test(r.erro) ? 500 : 400, r); return true; }
      /* a etiqueta das que ficaram diz o nº de peças antigo: sai de novo no notebook; a das que saíram não vale mais */
      const extra = {};
      if (r.ficaram.length) {
        const LPN = require('../galpao-lpn');
        try {
          if (r.sairam.length) LPN.tirarDaFila({ codigos: r.sairam });
          for (const c of r.ficaram) { const f = LPN.porNaFilaDeNovo({ codigo: c, sku: r.item.sku, pecas: r.por_caixa, medida: medidaValida(body.medida), endereco: cod, empresa: EU, quem, agora: agora() }); if (!f.ok) extra.fila_erro = f.erro; }
        } catch (err) { extra.fila_erro = String((err && err.message) || err).slice(0, 120); }
      }
      console.log('[WMS] ' + quem + ' acertou as caixas de ' + r.item.sku + ' em ' + cod + ': eram ' + r.lancamento.eram + ', são ' + r.caixas + ' de ' + r.por_caixa);
      json(res, 200, Object.assign({}, r, extra));
      return true;
    }

    /* ── 10/12 (WMS v144) — 📦 A CAIXA COM CÓDIGO (lib/galpao-estoque › guardarCaixa; os códigos: lib/galpao-lpn). O dono: "ele vai
       lançando as medidas, o código da caixa master e a qtdade no sistema" — e só pra caixa de tamanho DIFERENTE (as iguais seguem
       o Sim de sempre). A caixa é de UMA empresa (a 1ª que guarda: LPN.reivindicar) — bipada na outra, a leitura vai pra dona ── */
    /* 10/12 (WMS v149) — 🔖 A CAIXA NOVA PELO 📍 MAPEAMENTO (o dono: "tem q dar um jeito de ser nessa tela aí pra cadastrar a nova caixa
       e já conseguir imprimir"): o código nasce aqui — um só, o que voltou primeiro (lib/galpao-lpn) — e a caixa é guardada pelo
       /localizacao-caixa-guardar de sempre (a planta, o kit, a medida, a posse, o sem código, a dona). Não guardou: o código volta pra
       numeração (o próximo cadastro sai com ele). Guardou: SÓ AGORA a etiqueta entra na fila 🖨️ do notebook (Codex #1225: a de uma
       caixa recusada não pode sair impressa). O `pedido` (o mesmo nas tentativas de um cadastro): a resposta que se perdeu na rede e o
       envio de novo acham a caixa que já nasceu — nunca uma segunda (Codex #1225) */
    if (method === 'POST' && p === prefixo + '/localizacao-caixa-nova') {
      const LPN = require('../galpao-lpn'), b = body || {}, c = b.conteudo && typeof b.conteudo === 'object' ? b.conteudo : {};
      const e = enderecoCadastrado(b.codigo);
      if (e.erro) { json(res, e.st || 400, { ok: false, erro: e.erro }); return true; }
      /* 11/12 (v151) — "quantas caixas assim" (as iguais, cada uma com o seu código) e as que estavam aqui SEM código (o dono: "toda
         caixa master na verdade tinha q ter uma etiqueta" — a posição é contada pelas caixas OU pelo número, nunca as duas) */
      const quantas = b.quantas == null ? 1 : b.quantas;
      const cv = b.converter && typeof b.converter === 'object' ? b.converter : null;
      /* 11/12 (v153) — 🏷️ ETIQUETAR (o dono: "Sempre q tiver cxa master etiquetar"): `quantas: 0` — nenhuma caixa chega, só as que estavam
         aqui sem código ganham código (a principal é uma delas) */
      if (!(Number.isInteger(quantas) && quantas >= (cv ? 0 : 1) && quantas <= 50)) { json(res, 400, { ok: false, erro: 'quantas caixas assim: de 1 a 50' }); return true; }
      const nConv = cv ? cv.caixas : 0;
      if (cv && !(Number.isInteger(nConv) && nConv >= 1 && nConv <= 99)) { json(res, 400, { ok: false, erro: 'as caixas que já estavam aqui: de 1 a 99' }); return true; }
      if (quantas + nConv > MAX_CAIXAS_CADASTRO) { json(res, 400, { ok: false, erro: 'caixas demais num cadastro só (até ' + MAX_CAIXAS_CADASTRO + ')' }); return true; }
      /* 11/12 (Codex, revisão de 11/12, itens 1 e 2 — "uma caixa física de 12 peças pode virar 24"): o MESMO envio, um por vez (o
         segundo ouve "ainda gravando" — nunca um cadastro paralelo); o recibo `reservado` que não está em curso é o de um servidor que
         caiu entre reservar os códigos e guardar a caixa: retoma com os MESMOS códigos; a caixa guardada sem as etiquetas na fila
         (caiu depois de guardar — `guardado`): completa a fila — só as que nunca entraram (lib/galpao-lpn › etiqueta: a impressa não
         sai de novo). A caixa em branco de um recibo que JÁ guardou (`guardado`/`pronto`) ou de antes desta versão (sem estágio) foi
         desfeita (o ↩️ desfazer apaga a caixa): nunca refaz — o estoque que o estoquista tirou não volta sozinho (Codex #1244) */
      if (!LPN.comecarPedido(b.pedido)) {
        const jx = LPN.doPedido(b.pedido);
        json(res, 409, Object.assign({ ok: false, em_andamento: true, erro: 'este cadastro ainda está sendo gravado — confira em instantes' }, jx.ok && jx.codigo ? { nova: jx.codigo } : {}));
        return true;
      }
      try {
        const ja = LPN.doPedido(b.pedido);
        if (!ja.ok) { json(res, 500, { ok: false, erro: ja.erro }); return true; }
        let novas = null;
        if (ja.codigo) {
          const vc = estoque().verCaixa(ja.codigo);
          if (!vc.ok) { json(res, 500, vc); return true; }
          if (vc.caixa.apagada) { json(res, 409, { ok: false, em_andamento: true, nova: ja.codigo, erro: ja.codigo + ' (deste cadastro) foi apagada pelo admin' }); return true; }
          if (!vc.caixa.em_branco) {
            const fe = ja.estagio === 'reservado' || ja.estagio === 'guardado' ? filaQueFaltou(LPN, ja.codigos, b.pedido, quem) : [];
            json(res, 200, Object.assign({ ok: true, nova: ja.codigo, novas: ja.codigos, repetido: true, caixa: vc.caixa }, fe.length ? { fila_erro: fe.join('; ') } : {}));
            return true;
          }
          /* em branco: o servidor caiu antes de guardar — o mesmo cadastro (o celular manda o mesmo corpo), com os códigos que já nasceram */
          if (ja.estagio !== 'reservado') { json(res, 409, { ok: false, desfeita: true, nova: ja.codigo, erro: ja.codigo + ' (deste cadastro) não está guardada — foi desfeita: se a caixa está aqui, cadastre de novo' }); return true; }
          if (ja.codigos.length !== quantas + nConv) { json(res, 409, { ok: false, mudou: true, erro: 'este cadastro era de ' + ja.codigos.length + ' caixa(s), e agora veio com ' + (quantas + nConv) + ' — atualize a tela' }); return true; }
          novas = ja.codigos;
        } else {
          const g = LPN.gerar({ quantas: quantas + nConv, quem, agora: agora(), pedido: b.pedido, cadastro: true });   /* (item 5: a etiqueta só sai pela fila) */
          if (!g.ok) { json(res, /não consegui/.test(g.erro) ? 500 : 400, { ok: false, erro: g.erro }); return true; }
          novas = g.codigos;
        }
        const nova = novas[0];
        /* não guardou: todos os números deste cadastro voltam (ninguém usou) */
        const devolver = () => { for (const x of novas) { LPN.soltar({ txt: x, empresa: EU }); LPN.apagar({ codigo: x }); } };
        /* (v151) as outras: desta empresa ANTES de gravar (a principal o guardar reivindica — Codex #1220), e juntas na mesma contagem */
        const juntas = [];
        for (let i = 1; i < novas.length; i++) {
          const rv = LPN.reivindicar({ txt: novas[i], empresa: EU });
          if (!rv.ok) { devolver(); json(res, rv.dono ? 409 : 500, { ok: false, erro: rv.dono ? novas[i] + ' acabou de ser guardada na outra empresa — tente de novo' : rv.erro }); return true; }
          juntas.push(i < quantas ? { caixa: novas[i], conteudo: c } : { caixa: novas[i], conteudo: { sku: c.sku, pecas: cv.pecas, medida: cv.medida }, sem_codigo: true });
        }
        const corpo = { c: nova, codigo: e.endereco.codigo, de: '', conteudo: c, produto: b.produto, acima: b.acima };
        if (juntas.length) corpo[JUNTAS] = juntas;
        if (quantas === 0) {   /* (v153: a principal é uma das que estavam aqui — o conteúdo delas; o total não muda: sem "acima do Bling") */
          corpo.conteudo = { sku: c.sku, pecas: cv.pecas, medida: cv.medida }; delete corpo.acima;
          corpo[CONVERTE] = true;
        }
        const r = await atender(quem, '/localizacao-caixa-guardar', 'POST', {}, corpo, posse, deEmpresa);
        if (r.st !== 200 || !r.corpo || r.corpo.ok === false) {
          devolver();
          json(res, r.st === 200 ? 500 : r.st, r.corpo || { ok: false, erro: 'a caixa não foi guardada' });
          return true;
        }
        LPN.marcarPedido({ pedido: b.pedido, estagio: 'guardado' });   /* (Codex #1244: daqui pra frente, a caixa em branco deste recibo foi desfeita — nunca refaz) */
        const cx = r.corpo.caixa || {}, ende = cx.endereco || e.endereco.codigo, filaErros = [];
        for (let i = 0; i < novas.length; i++) {
          const conv = i >= quantas;
          const f = LPN.porNaFila({ codigo: novas[i], sku: cx.sku || c.sku, pecas: conv ? cv.pecas : (i === 0 ? cx.pecas : c.pecas), medida: conv ? cv.medida : (i === 0 ? cx.medida : c.medida), endereco: ende, empresa: EU, quem, agora: agora() });
          if (!f.ok) filaErros.push(novas[i] + ': ' + f.erro);
        }
        if (!filaErros.length) LPN.marcarPedido({ pedido: b.pedido, estagio: 'pronto' });   /* (a que não entrou na fila: o mesmo envio de novo completa) */
        json(res, 200, Object.assign(r.corpo, { nova, novas }, filaErros.length ? { fila_erro: filaErros.join('; ') } : {}));
        return true;
      } finally { LPN.terminarPedido(b.pedido); }
    }
    /* 11/12 (Codex, revisão de 11/12, itens 1 e 2) — O QUE FOI FEITO DE UM CADASTRO (o envio que ficou sem resposta no celular): `nenhum`
       (não chegou — ou ainda está chegando: o celular manda o MESMO envio, Codex #1244 — ou não guardou e os números voltaram),
       `andamento` (gravando agora), `pendente` (o servidor caiu antes de guardar: o mesmo envio de novo conclui), `feito` (guardado — e a
       fila que faltou, completada; não deu: `fila_erro`), `desfeita` (guardou e o ↩️ desfazer tirou: não refaz) ou `apagada` */
    if (method === 'GET' && p === prefixo + '/localizacao-caixa-pedido') {
      const LPN = require('../galpao-lpn'), pid = urlObj.searchParams.get('pedido');
      if (LPN.pedidoEmCurso(pid)) { json(res, 200, { ok: true, estado: 'andamento' }); return true; }
      const ja = LPN.doPedido(pid);
      if (!ja.ok) { json(res, 500, { ok: false, erro: ja.erro }); return true; }
      if (!ja.codigo) { json(res, 200, { ok: true, estado: 'nenhum' }); return true; }
      const vc = estoque().verCaixa(ja.codigo);
      if (!vc.ok) { json(res, 500, vc); return true; }
      if (vc.caixa.apagada) { json(res, 200, { ok: true, estado: 'apagada', nova: ja.codigo, novas: ja.codigos }); return true; }
      if (vc.caixa.em_branco) { json(res, 200, { ok: true, estado: ja.estagio === 'reservado' ? 'pendente' : 'desfeita', nova: ja.codigo, novas: ja.codigos }); return true; }
      if (!LPN.comecarPedido(pid)) { json(res, 200, { ok: true, estado: 'andamento' }); return true; }
      try {
        const fe = ja.estagio === 'reservado' || ja.estagio === 'guardado' ? filaQueFaltou(LPN, ja.codigos, pid, quem) : [];
        json(res, 200, Object.assign({ ok: true, estado: 'feito', nova: ja.codigo, novas: ja.codigos, caixa: vc.caixa }, fe.length ? { fila_erro: fe.join('; ') } : {}));
      } finally { LPN.terminarPedido(pid); }
      return true;
    }
    if (p === prefixo + '/localizacao-caixa' || p === prefixo + '/localizacao-caixa-guardar' || p === prefixo + '/localizacao-caixa-tirar' || p === prefixo + '/localizacao-caixa-apagar') {
      const LPN = require('../galpao-lpn'), b = body || {};
      const txt = method === 'GET' ? urlObj.searchParams.get('c') : b.c;
      const bx = LPN.buscar(txt);
      if (!bx.ok) { json(res, /inválid/.test(bx.erro) ? 400 : 500, { ok: false, erro: bx.erro }); return true; }
      if (!bx.caixa) { json(res, 404, Object.assign({ ok: false }, bx.apagada ? { apagada: true } : { nao_gerada: true }, { erro: bx.erro })); return true; }   /* (v148: a apagada) */
      const cxm = bx.caixa.codigo, dono = bx.caixa.dono;
      if (dono && dono !== EU) {
        /* de outra empresa: a leitura vai pra dona (a vizinha do galpão); gravar aqui, não — a tela manda pra ela (`empresa`) */
        const v = vizinha();
        if (method === 'GET' && v && dono === v.id && deEmpresa !== v.id) {
          const r = await daVizinha(v, quem, '/localizacao-caixa', 'GET', { c: cxm });
          json(res, r.st, respostaDaVizinha(v, r));
          return true;
        }
        json(res, 409, { ok: false, mudou: true, dono, erro: cxm + ' é de ' + (v && dono === v.id ? 'produto da ' + v.nome : 'outra empresa') + ' — atualize a tela' });
        return true;
      }
      if (method === 'GET') {
        const r = estoque().verCaixa(cxm);
        if (!r.ok) { json(res, 500, r); return true; }
        if (r.caixa.sku) r.caixa.img = fotoDoIndice(r.caixa.sku) || r.caixa.img || null;
        json(res, 200, r);
        return true;
      }
      if (method !== 'POST') { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
      /* 10/12 (WMS v148) — 🗑️ O ADMIN APAGA (quem pede já foi conferido como admin, lá fora): a etiqueta que nenhuma empresa usou
         deixa de valer (LPN.apagar — item 5: o número só volta se ela nunca foi impressa); a desta empresa sai da contagem e fica
         marcada (galpao-estoque › apagarCaixa) */
      if (p === prefixo + '/localizacao-caixa-apagar') {
        const livrar = () => { const r = LPN.apagar({ codigo: cxm }); json(res, r.ok ? 200 : r.st || (r.em_uso ? 409 : 500), r.ok ? { ok: true, livre: true, volta: !(r.anuladas || []).length, caixa: { codigo: cxm, apagada: true } } : r); return true; };   /* (item 5: `volta` — o número só volta se a etiqueta nunca foi impressa) */
        if (!dono) return livrar();
        let de = '';
        if (b.de) { const e0 = enderecoCadastrado(b.de); if (e0.erro) { json(res, e0.st || 400, { ok: false, erro: e0.erro }); return true; } de = e0.endereco.codigo; }
        const oa = { caixa: cxm, de, quem, conta, agora: agora() };
        if (de && !erroDaPlanta()) oa.defeito = ehDefeito(de) === true;   /* (a conta da posição, pro "não está aqui" — como no tirar) */
        if (posseMudou(res, posse)) return true;
        const r = estoque().apagarCaixa(oa);
        if (!r.ok) { json(res, r.travado || r.mudou ? 409 : /não consegui/.test(r.erro) ? 500 : 400, r); return true; }
        /* (desta empresa sem nada guardado — a reivindicada que não gravou: ninguém usou, volta pra numeração) */
        if (r.em_branco) { LPN.soltar({ txt: cxm, empresa: EU }); return livrar(); }
        LPN.tirarDaFila({ codigos: [cxm] });   /* (v149: a apagada não espera impressão) */
        if (r.apagada || r.ja_apagada) { json(res, 200, r); return true; }
        await avisarQueLancou(posse, quem);
        const [bling] = await Promise.all([blingDaResposta((r.caixa && r.caixa.sku) || (r.item && r.item.sku) || '', quem), r.referencia ? referenciaDaResposta(r.referencia) : null]);
        delete r.referencia;
        json(res, 200, Object.assign(r, { bling }));
        return true;
      }
      const guardar = p === prefixo + '/localizacao-caixa-guardar';
      /* onde a tela viu a caixa ('' = em lugar nenhum) e, no guardar, pra onde ela vai */
      let de = '';
      if (b.de) { const e0 = enderecoCadastrado(b.de); if (e0.erro) { json(res, e0.st || 400, { ok: false, erro: e0.erro }); return true; } de = e0.endereco.codigo; }
      if (!guardar && !de) { json(res, 400, { ok: false, erro: 'de onde a caixa sai? (a posição em que ela está)' }); return true; }
      const e = guardar ? enderecoCadastrado(b.codigo) : null;
      if (e && e.erro) { json(res, e.st || 400, { ok: false, erro: e.erro }); return true; }
      const para = e ? e.endereco.codigo : de;
      /* guardar PRA uma posição que saiu da planta, não — nem corrigir lá o que a caixa tem (Codex #1220: é uma contagem nova dela); tirar
         de lá e mudar de lá pra outra, sim (é assim que o que sobrou lá sai) */
      const conteudo = guardar && b.conteudo && typeof b.conteudo === 'object' ? b.conteudo : undefined;
      const naPara = guardar && (para !== de || !!conteudo);   /* (a caixa entra em `para`, ou muda o que tem lá) */
      if (naPara) {
        const fora = foraDaPlanta(para);
        if (fora) { json(res, 400, Object.assign({ ok: false, fora: true }, fora)); return true; }
      }
      /* a conta da posição (área de defeito ou o GERAL): mudar a caixa entre as duas não é mover (ver /localizacao-mover) */
      const ep = erroDaPlanta();
      if (ep && de && para !== de) { json(res, 409, { ok: false, erro: 'a planta do galpão não pôde ser lida (' + ep + ') — sem saber o que é área de defeito, mudar a caixa de lugar fica parado; chame o suporte' }); return true; }
      const defPara = ep ? undefined : ehDefeito(para) === true;
      if (!ep && de && para !== de && (ehDefeito(de) === true) !== defPara) {
        json(res, 400, { ok: false, defeito: true, erro: (defPara ? para : de) + ' é área de DEFEITO — entre ela e o estoque bom a caixa não muda de lugar: tire ela de ' + de + ' (🗑️) e guarde em ' + para });
        return true;
      }
      const eSku = conteudo ? erroDoSku(conteudo.sku) : null;   /* (o SKU comprido demais é recusado antes da pergunta de kit ao Bling, como no ✏️ lançar) */
      if (eSku) { json(res, 400, { ok: false, erro: eSku }); return true; }
      if (conteudo && !medidaValida(conteudo.medida)) { json(res, 400, Object.assign(faltaMedida(), { erro: 'falta a medida da caixa: largura × altura × profundidade, em cm' })); return true; }
      /* o produto que entra no galpão pela 1ª vez numa caixa nova: kit não se conta (como no ✏️ lançar) */
      const pk = conteudo ? await perguntaDeKit(String(conteudo.sku == null ? '' : conteudo.sku).trim()) : {};
      if (pk.kit) { json(res, 400, pk.kit); return true; }
      if (naPara) {
        const foraDepois = foraDaPlanta(para);   /* (Codex #1106: enquanto o Bling respondia, a chapa pode ter sido ligada) */
        if (foraDepois) { json(res, 400, Object.assign({ ok: false, fora: true }, foraDepois)); return true; }
      }
      if (posseMudou(res, posse)) return true;
      /* de quem é a caixa, AGORA (a pergunta de kit esperou o Bling) — e, a que ainda não é de ninguém, fica desta empresa ANTES de gravar
         (Codex #1220: depois, uma falha no cadastro deixava a contagem gravada e a etiqueta livre pra outra empresa cadastrar de novo).
         Daqui até gravar não tem espera: a outra empresa não pega a mesma no meio. Não gravou (recusada — em branco, sem código… —, ou o
         disco): a caixa volta a ser de ninguém */
      const dn = guardar ? LPN.reivindicar({ txt: cxm, empresa: EU }) : { ok: true };
      if (!dn.ok) { json(res, dn.dono ? 409 : 500, Object.assign({ ok: false }, dn.dono ? { mudou: true, dono: dn.dono } : {}, { erro: dn.dono ? cxm + ' acabou de ser guardada na outra empresa — atualize a tela' : dn.erro })); return true; }
      const o = { caixa: cxm, de, quem, conta, agora: agora() };
      if (defPara !== undefined) o.defeito = defPara;   /* (a conta da posição, pro "não está aqui" — ver lib/galpao-estoque › definir) */
      /* (v151) as caixas que entram junto: só as do 🔖 do Mapeamento (o Symbol), cada uma DESTA empresa (a rota de lá reivindicou) */
      const juntas = guardar && Array.isArray(b[JUNTAS]) ? b[JUNTAS] : [];
      for (const j of juntas) {
        const bj = LPN.buscar(j && j.caixa);
        if (!bj.ok || !bj.caixa || bj.caixa.dono !== EU) { json(res, 409, { ok: false, mudou: true, erro: String(j && j.caixa) + ' não é desta empresa — atualize a tela' }); return true; }
      }
      const r = guardar ? estoque().guardarCaixa(Object.assign(o, { endereco: para, conteudo, substituir: b.substituir === true, produto: b.produto,
        acima: defPara ? undefined : b.acima }, juntas.length ? { juntas } : {}, b[CONVERTE] === true ? { sem_codigo: true } : {})) : estoque().tirarCaixa(o);   /* (v153: o 🏷️ Etiquetar) */
      if (!r.ok) {
        if (guardar && !dono) { const vc = estoque().verCaixa(cxm); if (vc.ok && vc.caixa.em_branco) LPN.soltar({ txt: cxm, empresa: EU }); }   /* (era de ninguém e não gravou: volta a ser) */
        json(res, r.travado || r.mudou ? 409 : /não consegui/.test(r.erro) ? 500 : 400, r);
        return true;
      }
      if (r.ja_estava || r.ja_fora) { json(res, 200, r); return true; }
      await avisarQueLancou(posse, quem);
      const sku = (r.caixa && r.caixa.sku) || (r.item && r.item.sku) || '';
      /* a foto do Bling da contagem (guardar numa posição, corrigir, tirar) e a localização no Bling, juntas — o ➡️ da caixa só a localização.
         (v153, Codex #1233) o 🏷️ Etiquetar não é contagem nem muda de lugar: nem foto nem localização (o 🏢 prédio todo não gasta o Bling) */
      const [bling] = r.etiquetadas ? [null] : await Promise.all([blingDaResposta(sku, quem), r.referencia ? referenciaDaResposta(r.referencia) : null]);
      delete r.referencia;
      json(res, 200, Object.assign(r, pk.nao_conferido ? { kit_nao_conferido: true } : {}, { bling }));
      return true;
    }

    /* tentar de novo a localização no Bling (a que falhou ou demorou) — sempre com o estado de agora */
    if (method === 'POST' && p === prefixo + '/localizacao-bling') {
      const sku = String((body && body.sku) || '').trim();
      const eSku = erroDoSku(sku);   /* (o SKU vazio ou comprido demais não vai pro Bling) */
      if (eSku) { json(res, 400, { ok: false, erro: eSku }); return true; }
      json(res, 200, { ok: true, bling: await blingDaResposta(sku, quem) });
      return true;
    }

    /* 17/12 (passo 8b1d1 do docs/NORTE-ESTOQUE-INTELIGENTE.md) — ⬇️ FAZER A REPOSIÇÃO: o estoquista bipou a caixa (`caixa`, a 📦 com código;
       sem ela, a master sem código da posição `de`) e a casa (`para`). A caixa é ABERTA na casa (lib/galpao-estoque › abrirCaixa: as peças
       entram soltas). Antes, conferido contra a REPOSIÇÃO DE AGORA (reposicaoAgora — a mesma conta da 📋 fila): `para` é a casa do produto,
       a casa precisa de caixa agora ('repor') e a caixa é uma das que a conta manda descer (`descer`: a da posição, e com o código dela —
       a conta já respeitou a capacidade da casa, o nível e o que as listas reservaram). Assim nunca desce o que já desceu (a conta se
       refaz a cada caixa), nem caixa que não cabe, nem a que uma lista vai pegar. As duas posições na planta (a casa não pode ter saído
       dela) e fora da área de defeito (a reposição é do estoque bom). A repetição do `envio` responde o que foi feito, antes de conferir
       de novo (a casa já encheu). A posse das duas posições (POSSE_ROTAS), como o ➡️ Mover */
    if (method === 'POST' && p === prefixo + '/localizacao-repor') {
      const b = body || {};
      if (b.envio != null && b.envio !== '') {
        const ld = G.ler(b.de), lp = G.ler(b.para);
        const rj = estoque().abrirCaixaJaFeito({ de: ld ? ld.codigo : String(b.de || ''), para: lp ? lp.codigo : String(b.para || ''), sku: b.sku, caixa: b.caixa, envio: b.envio });
        if (rj && !rj.ok) { json(res, /não consegui/.test(rj.erro) ? 500 : 400, rj); return true; }
        if (rj) { json(res, 200, Object.assign(rj, { bling: await blingDaResposta(b.sku, quem) }, contarNaReposicao(rj.para && rj.para.endereco))); return true; }
      }
      const de = enderecoCadastrado(b.de);
      if (de.erro) { json(res, de.st || 400, { ok: false, erro: de.erro }); return true; }
      const para = enderecoCadastrado(b.para);
      if (para.erro) { json(res, para.st || 400, { ok: false, erro: para.erro }); return true; }
      const foraCasa = foraDaPlanta(para.endereco.codigo);
      if (foraCasa) { json(res, 400, Object.assign({ ok: false, fora: true }, foraCasa)); return true; }
      const ep = erroDaPlanta();
      if (ep) { json(res, 409, { ok: false, erro: 'a planta do galpão não pôde ser lida (' + ep + ') — sem saber o que é área de defeito, a reposição fica parada; chame o suporte' }); return true; }
      const def = [de, para].find((x) => ehDefeito(x.endereco.codigo) === true);
      if (def) { json(res, 400, { ok: false, defeito: true, erro: def.endereco.codigo + ' é área de DEFEITO — a reposição é do estoque bom (nada foi aberto)' }); return true; }
      const sku = chaveSku(b.sku), cxm = b.caixa == null || b.caixa === '' ? null : String(b.caixa).trim().toUpperCase();
      if (!sku) { json(res, 400, { ok: false, erro: 'falta o SKU do produto' }); return true; }
      const rp = await reposicaoAgora(quem);
      if (rp.st !== 200 || !rp.corpo || rp.corpo.ok !== true) {
        json(res, rp.st === 200 ? 500 : rp.st, { ok: false, erro: 'a reposição de agora não leu (' + String((rp.corpo && rp.corpo.erro) || 'erro desconhecido').slice(0, 200) + ') — nada foi aberto' });
        return true;
      }
      const ag = rp.corpo.reposicoes.find((x) => chaveSku(x.sku) === sku);
      if (!ag) { json(res, 409, { ok: false, mudou: true, erro: b.sku + ' não precisa de reposição agora (a casa cobre) — nada foi aberto' }); return true; }
      if (ag.casa !== para.endereco.codigo) { json(res, 400, { ok: false, erro: para.endereco.codigo + ' não é a casa de ' + ag.sku + ' (a casa é ' + ag.casa + ') — nada foi aberto' }); return true; }
      if (ag.motivo !== 'repor') { json(res, 409, { ok: false, mudou: true, erro: 'a casa ' + ag.casa + ' não recebe caixa agora' + (ag.avisos && ag.avisos.length ? ': ' + ag.avisos[ag.avisos.length - 1] : '') + ' — nada foi aberto' }); return true; }
      if (!ag.descer.some((x) => x.posicao === de.endereco.codigo && (cxm ? x.lpn === cxm : !x.lpn))) {
        const quais = ag.descer.map((x) => (x.lpn ? x.lpn + ' (' + x.posicao + ')' : 'uma caixa de ' + x.posicao)).filter((x, i, l) => l.indexOf(x) === i);
        json(res, 409, { ok: false, mudou: true, descer: ag.descer, erro: (cxm || 'a caixa de ' + de.endereco.codigo) + ' não está na reposição de agora — desça ' + quais.join(', ') + ' (nada foi aberto)' });
        return true;
      }
      /* 24/12 (o Codex, #1719) — ⚖️ a mesma trava do ➡️ Mover: a conferência com o que a VIZINHA tem agora e a abertura, na fila da unidade da
         casa (a conta acima leu a vizinha antes: ela pode ter posto peso na mesma bandeja desde então) */
      const TP = require('../galpao-peso-trava');
      const ehEla = (x) => x.posicao === de.endereco.codigo && (cxm ? x.lpn === cxm : !x.lpn);
      let pw = { passa: true };
      const r = await TP.comTrava(TP.chaveDa(para.endereco.codigo), async () => {
        if (b.envio != null && b.envio !== '') {   /* (o mesmo envio que esperou aqui enquanto o 1º gravava: responde o dele) */
          const rj = estoque().abrirCaixaJaFeito({ de: de.endereco.codigo, para: para.endereco.codigo, sku: b.sku, caixa: b.caixa, envio: b.envio });
          if (rj) return rj;
        }
        const entra = { qtd: ag.descer.find(ehEla).pecas, kg: rp.interno.pesos().kgPeca(ag.sku, de.endereco.codigo) };
        pw = await conferirPeso(quem, para.endereco.codigo, entra, de.endereco.codigo);
        if (!pw.passa) return null;
        if (posseMudou(res, posse)) return true;
        /* (o Codex, #1393) A CONTA ACIMA ESPEROU (a vizinha): outro pedido pode ter mexido no meio — duas reposições ao mesmo tempo abriam
           duas caixas onde a conta pedia uma (e passavam da capacidade). Daqui até gravar é SÍNCRONO (nada se intercala no Node): a conta
           DESTA casa é refeita com o estoque de AGORA — o que tem na casa (doEndereco) e o que está livre (livres: a lista que escolheu a
           caixa no meio também) —, e a caixa tem que estar entre as que ELA manda descer */
        const casaObj = rp.interno.casas.find((c) => c && c.empresa === EU && c.sku === ag.sku && c.codigo === ag.casa);
        const naCasa = estoque().doEndereco(ag.casa);
        let lv2;
        try { lv2 = listasSep().livres([ag.sku]); } catch (e) { lv2 = { ok: false, erro: String((e && e.message) || e) }; }
        if (!casaObj || !naCasa.ok || !lv2 || !lv2.ok) {
          json(res, 500, { ok: false, erro: 'a conta da casa agora não leu (' + String((!naCasa.ok && naCasa.erro) || (lv2 && lv2.erro) || 'a casa sumiu da conta').slice(0, 160) + ') — nada foi aberto' });
          return true;
        }
        const agora2 = GRP.daEmpresa(Object.assign({ empresa: EU, casas: [casaObj], itens: { [ag.casa]: naCasa.itens.map(itemDoDetalhe).filter((x) => x.sku) }, demanda: rp.interno.demanda, livres: lv2.livres }, rp.interno.pesos())).reposicoes[0];   /* (24/12, 6h3: com o limite de peso, o daqui lido de novo) */
        const cx2 = agora2 && agora2.descer.find(ehEla);
        if (cx2 && cx2.pecas !== entra.qtd) { json(res, 409, { ok: false, mudou: true, descer: agora2.descer, erro: 'a caixa mudou enquanto o peso era conferido — tente de novo (nada foi aberto)' }); return true; }
        if (!agora2 || agora2.motivo !== 'repor' || !agora2.descer.some((x) => x.posicao === de.endereco.codigo && (cxm ? x.lpn === cxm : !x.lpn))) {
          json(res, 409, { ok: false, mudou: true, descer: agora2 ? agora2.descer : [], erro: 'a casa ' + ag.casa + ' ou a reserva mudou agora (outra caixa aberta nela, a separação, uma lista) — ' +
            (agora2 && agora2.motivo === 'repor' ? (cxm || 'a caixa de ' + de.endereco.codigo) + ' não está mais na reposição' : ag.sku + ' não precisa mais dessa caixa') + ' (nada foi aberto)' });
          return true;
        }
        return estoque().abrirCaixa({ de: de.endereco.codigo, para: para.endereco.codigo, sku: b.sku, caixa: cxm, envio: b.envio, quem, conta, agora: agora(), prioridade: agora2.prioridade });   /* (19/12, 10e1: a cor da hora vai pro histórico) */
      });
      if (!pw.passa) { json(res, 409, { ok: false, mudou: true, peso: true, erro: pw.erro + ' (nada foi aberto)', kg: pw.kg, limite: pw.limite }); return true; }
      if (r === true) return true;   /* (já respondido) */
      if (!r.ok) { json(res, r.travado || r.mudou ? 409 : /não consegui/.test(r.erro) ? 500 : 400, r); return true; }
      if (!r.repetido) await avisarQueLancou(posse, quem);
      json(res, 200, Object.assign(r, pw.aviso ? { peso_aviso: pw.aviso } : {}, { bling: await blingDaResposta(b.sku, quem) }, contarNaReposicao(r.para.endereco)));   /* (19/12, 8b4c: a casa aberta está pra contar?) */
      return true;
    }

    if (method === 'POST' && (p === prefixo + '/localizacao-definir' || p === prefixo + '/localizacao-mover')) {
      if (p === prefixo + '/localizacao-definir') {
        const e = enderecoCadastrado(body.codigo);
        if (e.erro) { json(res, e.st || 400, { ok: false, erro: e.erro }); return true; }
        const sku = String(body.sku == null ? '' : body.sku).trim();
        /* 02/12 — SKU comprido demais é recusado AQUI, antes da pergunta de kit ao Bling (lib/galpao-estoque.erroDoSku) */
        const eSku = erroDoSku(sku);
        if (eSku) { json(res, 400, { ok: false, erro: eSku }); return true; }
        if (body.master === true && Number(body.qtd) > 0 && !medidaValida(body.medida)) { json(res, 400, faltaMedida()); return true; }   /* (09/12: o Sim leva a 📏) */
        /* 03/12 — contar numa posição que saiu da planta, não (apagar dela, o "0", sim) */
        const fora = Number(body.qtd) > 0 ? foraDaPlanta(e.endereco.codigo) : null;
        if (fora) { json(res, 400, Object.assign({ ok: false, fora: true }, fora)); return true; }
        const pk = Number(body.qtd) > 0 ? await perguntaDeKit(sku) : {};
        if (pk.kit) { json(res, 400, pk.kit); return true; }
        const kitNaoConferido = pk.nao_conferido === true;
        /* Codex #1106 (P2): enquanto o Bling respondia se é kit, o admin pode ter ligado a chapa do nível — confere de novo */
        const foraDepois = Number(body.qtd) > 0 ? foraDaPlanta(e.endereco.codigo) : null;
        if (foraDepois) { json(res, 400, Object.assign({ ok: false, fora: true }, foraDepois)); return true; }
        /* 03/12 (Codex #1094): o "não está aqui" nasce com a CONTA da posição (área de defeito ou o GERAL) e fica nela; com a
           planta ilegível, sem a marca (segue o endereço, como antes) — nunca uma conta chutada */
        const contaDaPosicao = erroDaPlanta() ? {} : { defeito: ehDefeito(e.endereco.codigo) === true };
        /* 03/12 — `acima`: o estoquista confirmou que tem MAIS que o Bling GERAL (lib/galpao-estoque › acimaDe). Na área de
           defeito não vale (o dono: "Só defeitos q tanto faz, nao precisa confirmar deixa eles lançarem livremente") */
        const acima = contaDaPosicao.defeito ? undefined : body.acima;
        if (posseMudou(res, posse)) return true;   /* (Codex #1130: a pergunta de kit esperou o Bling — a posição pode ter mudado de mão) */
        /* (22/12, Codex #1452) a 📦 caixa 2+ do produto em mais de um volume NÃO guarda o ID do produto: quem acha produto pelo ID (o custo
           da tabela, o peso da madrugada, o componente do kit) leria a caixa como se fosse o produto inteiro — o saldo e a referência dela
           perguntam pelo SKU do produto (saldoDaContagem › GVOL.skuDoBling) */
        if (caixaDe(sku) && body.produto && typeof body.produto === 'object') body.produto = Object.assign({}, body.produto, { id: undefined });
        /* (23/12, 6g4b) `soltas`: as peças SOLTAS junto das caixas fechadas (o campo "soltas junto" da contagem) — lib/galpao-estoque › definir confere */
        const r = estoque().definir(Object.assign({ endereco: e.endereco.codigo, sku, qtd: body.qtd, soltas: body.soltas, produto: body.produto, quem, conta, agora: agora(), acima, master: body.master === true ? true : body.master === false ? false : undefined, por_caixa: body.por_caixa, medida: body.medida,
          sem_ean: body.sem_ean === true ? true : body.sem_ean === false ? false : undefined }, body.envio != null && body.envio !== '' ? { envio: body.envio } : {}, contaDaPosicao));   /* (07/12, Codex #1167: o envio da contagem — a repetição devolve a de antes: lib/galpao-estoque › definir) */
        if (!r.ok && !r.travado && /soltas/.test(r.erro || '')) { json(res, 400, r); return true; }   /* (23/12, 6g4b: as soltas que não valem são pedido errado — 400, não erro do servidor) */
        if (!r.ok) { json(res, r.travado ? 409 : /falta|inválida/.test(r.erro) ? 400 : 500, r); return true; }
        await avisarQueLancou(posse, quem);
        /* a foto do Bling desta contagem e a localização no Bling, juntas */
        const [bling] = await Promise.all([blingDaResposta(sku, quem), referenciaDaResposta(r.referencia)]);
        delete r.referencia;
        json(res, 200, Object.assign(r, kitNaoConferido ? { kit_nao_conferido: true } : {}, { bling }));
        return true;
      }

      /* 05/12 — a REPETIÇÃO de um movimento já feito (a resposta se perdeu e a tela mandou de novo, com o mesmo `envio`):
         responde o que ele fez, antes de conferir a planta e as posições de novo (elas podem ter mudado desde então) */
      if (body.envio != null && body.envio !== '') {
        const ld = G.ler(body.de), lp = G.ler(body.para);
        const rj = estoque().moverJaFeito({ de: ld ? ld.codigo : String(body.de || ''), para: lp ? lp.codigo : String(body.para || ''), sku: body.sku, qtd: body.qtd, envio: body.envio, forma: body.forma });
        if (rj && !rj.ok) { json(res, /não consegui/.test(rj.erro) ? 500 : 400, rj); return true; }
        if (rj) { json(res, 200, Object.assign(ondeAsSoltas(rj, rj.para.endereco, alcancaDaqui()), { bling: await blingDaResposta(body.sku, quem) })); return true; }
      }
      const de = enderecoCadastrado(body.de);
      if (de.erro) { json(res, de.st || 400, { ok: false, erro: de.erro }); return true; }
      const para = enderecoCadastrado(body.para);
      if (para.erro) { json(res, para.st || 400, { ok: false, erro: para.erro }); return true; }
      /* 03/12 — mover PRA uma posição que saiu da planta, não (DE uma, sim: é assim que o que sobrou lá sai) */
      const foraPara = foraDaPlanta(para.endereco.codigo);
      if (foraPara) { json(res, 400, Object.assign({ ok: false, fora: true }, foraPara)); return true; }
      /* 02/12 — entre a ÁREA DE DEFEITO e o estoque bom não é mover: muda a CONTA (sai do GERAL, entra no defeito, ou o
         contrário), e mover leva a referência da contagem junto, como se nada tivesse mudado — o GERAL nem veria a baixa.
         Contar lá e zerar aqui deixa as duas contas certas */
      const ep = erroDaPlanta();
      if (ep) { json(res, 409, { ok: false, erro: 'a planta do galpão não pôde ser lida (' + ep + ') — sem saber o que é área de defeito, mover fica parado; chame o suporte' }); return true; }
      const defDe = ehDefeito(de.endereco.codigo), defPara = ehDefeito(para.endereco.codigo);
      if (defDe !== defPara) {
        json(res, 400, { ok: false, defeito: true, erro: (defPara ? para.endereco.codigo : de.endereco.codigo) + ' é área de DEFEITO — entre ela e o estoque bom não dá pra mover: conte o produto em ' +
          para.endereco.codigo + ' e apague (🗑️) em ' + de.endereco.codigo });
        return true;
      }
      /* 21/12 (6h2) — ⚖️ o peso: o que se sabe passar do limite do dono em `para` não é movido (a repetição já respondeu acima). Codex
         #1435: a conferência e a gravação na fila da unidade (lib/galpao-peso-trava › comTrava — a mesma do 📥 Guardar e das duas empresas) */
      let pw = { passa: true };
      const feito = await require('../galpao-peso-trava').comTrava(require('../galpao-peso-trava').chaveDa(para.endereco.codigo), async () => {
        /* (Codex #1435) o mesmo envio que passou pela repetição lá em cima enquanto o 1º ainda gravava: dentro da fila, o 1º já gravou —
           responde o dele, sem conferir o peso de novo (o peso dele já está lá) */
        if (body.envio != null && body.envio !== '') {
          const rj = estoque().moverJaFeito({ de: de.endereco.codigo, para: para.endereco.codigo, sku: body.sku, qtd: body.qtd, envio: body.envio, forma: body.forma });
          if (rj) return rj.ok ? ondeAsSoltas(rj, rj.para.endereco, alcancaDaqui()) : rj;
        }
        /* (Codex #1435) o que se confere é o que se move: a conferência espera a vizinha, e nesse meio outro lançamento pode mudar o que está
           em `de` (o "mover tudo" sem qtd levaria mais do que o conferido). Depois da conferência, sem espera até gravar, a quantidade é
           lida de novo: mudou, confere de novo (até 3 vezes; depois, recusa — "não sei" não grava) */
        for (let vez = 0; vez < 3; vez++) {
          const ent = entraDoMover(de.endereco.codigo, body.sku, body.qtd);
          pw = ent ? await conferirPeso(quem, para.endereco.codigo, ent, de.endereco.codigo) : { passa: true };
          if (!pw.passa) return null;
          const ent2 = entraDoMover(de.endereco.codigo, body.sku, body.qtd);
          if ((ent ? ent.qtd : null) !== (ent2 ? ent2.qtd : null)) continue;
          if (posseMudou(res, posse)) return 'respondido';
          const alcanca = alcancaDaqui();
          return ondeAsSoltas(estoque().mover({ de: de.endereco.codigo, para: para.endereco.codigo, sku: body.sku, qtd: body.qtd, quem, conta, agora: agora(), envio: body.envio, forma: body.forma, junto: alcanca(para.endereco.codigo) !== false }), para.endereco.codigo, alcanca);   /* (a área de defeito: a altura não decide — null) */
        }
        return { ok: false, erro: 'a quantidade em ' + de.endereco.codigo + ' mudou enquanto o peso era conferido — tente de novo (nada foi movido)', travado: true };
      });
      if (!pw.passa) { json(res, 409, { ok: false, peso: true, erro: pw.erro + ' (nada foi movido)', kg: pw.kg, limite: pw.limite }); return true; }
      if (feito === 'respondido') return true;
      if (feito && feito.ok && feito.repetido) { json(res, 200, Object.assign(feito, { bling: await blingDaResposta(body.sku, quem) })); return true; }
      const r = feito;
      if (!r.ok) { json(res, r.travado ? 409 : /não consegui/.test(r.erro) ? 500 : 400, r); return true; }
      await avisarQueLancou(posse, quem);
      json(res, 200, Object.assign(r, pw.aviso ? { peso_aviso: pw.aviso } : {}, { bling: await blingDaResposta(body.sku, quem) }));
      return true;
    }

    json(res, 404, { ok: false, erro: 'rota de localização desconhecida' });
    return true;
  }
  /* 24/12 (as 2 vias) — o 💡 onde guardar, pro que vai no caminho da separação (rotas-galpao-entradas): { st, corpo } */
  rotasGalpaoLocal.ondeGuardar = async (quem, sku, qtd) => {
    let fora = null;
    await guardarOnde({ _captura: (st, corpo) => { fora = { st, corpo }; } }, new URLSearchParams({ sku: String(sku), qtd: String(qtd) }), 'GET', quem, vizinha());
    return fora || { st: 500, corpo: { ok: false, erro: 'a localização não respondeu' } };
  };
  rotasGalpaoLocal.atender = atender;   /* a vizinha pede por aqui (lib/checkout/galpao-vizinha) */
  /* 21/12 (6h2) — ⚖️ a trava do peso pro 📥 Guardar (lib/checkout/rotas-galpao-entradas): `entra` = { qtd, sku } do produto DESTA empresa
     (o peso de uma peça sai daqui) → o do conferirPeso */
  rotasGalpaoLocal.conferirPesoGuardar = async function conferirPesoGuardar(quem, para, o) {
    const pz = pesosDoGalpao(), k = chaveSku(o && o.sku != null ? deHoje(o.sku) : ''), q = Number(o && o.qtd);
    if (!(q > 0)) return { passa: true };
    let id;
    try { const r = estoque().resumo(); const x = r.ok ? r.produtos.find((y) => y.chave === k) : null; id = x ? x.id : undefined; } catch (e) { id = undefined; }
    return conferirPeso(quem, para, pz.ok ? { qtd: q, kg: GPESOS.kgDaPeca(pz.skus[k], id) } : { qtd: q });
  };
  /* 07/12 — A CONTAGEM DE UMA POSIÇÃO pela separação (lib/checkout/rotas-galpao-separacao › o fora do WMS contado na posição): a
     mesma do ✏️ lançar daqui (a planta, a conta da posição, o kit, a foto e a localização no Bling), sem a sessão de novo (quem chama
     já validou a dele) e com a posse que ele conferiu (`posse` — conferida de novo na hora de gravar) → { st, corpo } */
  rotasGalpaoLocal.contarNaPosicao = (quem, corpo, posse) => atender(quem, '/localizacao-definir', 'POST', {}, corpo, posse);
  /* 03/12 (Codex #1094) — o que está contado nas posições de um prédio, nesta empresa (o resumo só traz o lugar com quantidade): a ÁREA DE DEFEITO só muda
     com o prédio vazio (lib/checkout/rotas-enderecos) → { ok, itens: [{ endereco, sku, qtd }] } | { ok:false, erro } */
  rotasGalpaoLocal.contadoNoPredio = function contadoNoPredio(predio) {
    const pr = String(predio == null ? '' : predio).trim().toUpperCase();
    if (!/^[A-Z]{1,2}-\d{2}$/.test(pr)) return { ok: false, erro: 'prédio inválido' };
    const r = estoque().resumo();
    if (!r.ok) return { ok: false, erro: r.erro || 'não consegui ler a contagem' };
    const itens = [];
    for (const x of r.produtos) for (const l of x.locais) if (String(l.endereco).indexOf(pr + '-') === 0) itens.push({ endereco: l.endereco, sku: x.sku, qtd: l.qtd });
    return { ok: true, itens };
  };
  /* 03/12 — o NÍVEL QUE VIROU CHAPA (lib/checkout/rotas-enderecos, antes de mudar a planta): o que está contado nas posições
     `o.de` desta empresa vai pra `o.para` (lib/galpao-estoque.juntar — `o.conferir` só confere). Juntou: a localização no
     Bling de cada produto que mudou de lugar sobe sozinha, na fila de sempre (a resposta não espera o Bling).
     → o do juntar, com `bling` = quantos produtos estão subindo */
  rotasGalpaoLocal.juntarPosicoes = function juntarPosicoes(o) {
    const r = estoque().juntar(o);
    if (!r.ok || (o && o.conferir === true)) return r;
    const skus = [];
    for (const x of r.juntados) if (skus.indexOf(x.chave) < 0) skus.push(x.chave);
    for (const k of skus) subirBling(k, o && o.quem).catch(() => {});
    return Object.assign(r, { bling: skus.length });
  };
  /* 11/12 (v153, Codex #1233) — as 📦 caixas com código desta empresa como estão AGORA (a fila 🖨️ do 🏷️ Endereços imprime o conteúdo e a
     posição de agora, não o da hora em que a etiqueta entrou na fila) → { ok, caixas: { CXM-…: { codigo, sku, pecas, medida, endereco,
     em_branco?, saiu?, apagada? } } } | { ok:false, erro } */
  rotasGalpaoLocal.caixasAgora = function caixasAgora(codigos) { return estoque().verCaixas(codigos); };
  /* 13/12 (📊 Relatórios — o que mais sai) — os lançamentos desta empresa de uma data pra cá (lib/galpao-estoque › lancamentosDesde):
     a rota dos relatórios soma os daqui e os da vizinha (o galpão é um só; a saída fica no histórico da DONA do produto) */
  rotasGalpaoLocal.lancamentosDesde = function lancamentosDesde(o) { return estoque().lancamentosDesde(o); };
  /* a APROVAÇÃO (rotas-galpao-aprovar) bloqueia produto com pedido em aberto: a mesma fila que o estoquista vê */
  rotasGalpaoLocal.filaDe = filaDe;
  /* 18/12 (passo 8b1d2b) — a conta da ⬇️ reposição (a do GET /localizacao-reposicao) pras 📋 tarefas do sistema (lib/checkout/rotas-
     galpao-tarefas): { st, corpo } */
  rotasGalpaoLocal.reposicaoAgora = reposicaoAgora;
  /* 18/12 (passo 8b2b2) — o 🧩 juntar pras 📋 tarefas do sistema (guardado por 2 minutos): { st, corpo, calculado_em } */
  rotasGalpaoLocal.juntarParaTarefas = juntarParaTarefas;
  /* 19/12 (passo 8b3b) — a lista das 🔁 trocas da semana, de madrugada (só no sábado): { ok, texto } | { ok:false, erro } */
  rotasGalpaoLocal.trocasDaNoite = trocasDaNoite;
  rotasGalpaoLocal.resultadoDaNoite = () => resultadoDaNoite();
  /* (19/12, 10e3a) o 📈 resultado guardado desta empresa, pros 📊 Relatórios (só leitura) → { ok, dados: { em, dias } } | { ok:false, erro } */
  rotasGalpaoLocal.resultadoGuardado = () => GRES.ler(path.join(CACHE_DIR, GRES.ARQUIVO));   /* (19/12, 10e1: 📈 o resultado de ontem, de madrugada) */
  /* 19/12 (passo 8b3c) — as 🔁 trocas da semana com o estado de agora, pras 📋 tarefas: { ok, em, trocas } | { ok:false, erro } */
  rotasGalpaoLocal.trocasParaTarefas = async () => trocasDeAgora();
  /* 01/01/2027 — 📏 as peças soltas pra medir de novo (a medida do Bling é a da embalagem de envio: o que está contado passa do volume da posição), pras
     📋 tarefas → { ok, itens: [{ sku, endereco, tem, cabem }] } (uma por produto, na posição onde a conta mais erra; as piores primeiro) | { ok: false, erro } */
  rotasGalpaoLocal.medirPecasParaTarefas = function medirPecasParaTarefas() {
    const l = GMP.ler(CACHE_DIR), med = l.ok ? medidasDoGalpao() : null;
    if (!l.ok) return { ok: false, erro: l.erro };
    if (!med) return { ok: false, erro: 'as medidas das posições não leram' };
    const r = estoque().porPosicao();
    if (!r.ok) return { ok: false, erro: r.erro };
    const pior = new Map();
    for (const e of Object.keys(r.posicoes)) {
      if (ehDefeito(e)) continue;
      for (const it of r.posicoes[e]) {
        if (it.master === true || (Array.isArray(it.lpn) && it.lpn.length)) continue;
        const cap = GPAL.capacidadeDoItem(med, e, it, null, undefined, pecaDe(it));
        if (!GMP.precisaMedir(CACHE_DIR, it, cap)) continue;
        const k = chaveSku(it.sku), erra = cap.tem / Math.max(cap.caixas, 0.5), a = pior.get(k);
        if (!a || erra > a.erra || (erra === a.erra && e < a.endereco)) pior.set(k, { sku: it.sku, endereco: e, tem: cap.tem, cabem: cap.caixas, erra });
      }
    }
    return { ok: true, itens: [...pior.values()].sort((a, b) => b.erra - a.erra || (a.sku < b.sku ? -1 : 1)).map(({ sku, endereco, tem, cabem }) => ({ sku, endereco, tem, cabem })) };
  };
  /* 01/01/2027 — 📦 as posições com caixas demais pro espaço delas, pras 📋 tarefas, a pior primeiro → { ok, itens: [{ endereco, vezes, caixas, skus }] } | { ok:false, erro } */
  rotasGalpaoLocal.conferirCaixasParaTarefas = function conferirCaixasParaTarefas() {
    const l = GCC.ler(CACHE_DIR), med = l.ok ? medidasDoGalpao() : null;
    if (!l.ok) return { ok: false, erro: l.erro };
    if (!med) return { ok: false, erro: 'as medidas das posições não leram' };
    const r = estoque().porPosicao({ caixas: true });
    if (!r.ok) return { ok: false, erro: r.erro };
    return { ok: true, itens: GCC.quais({ medidas: med, posicoes: r.posicoes, conferidos: l.itens }).filter((x) => !ehDefeito(x.endereco)).map((x) => ({ endereco: x.endereco, vezes: x.vezes, caixas: x.itens.reduce((s, y) => s + y.caixas, 0), skus: x.itens.map((y) => y.sku) })) };
  };
  /* 19/12 (passo 8b4b) — 🔢 as contagens cíclicas desta empresa, pras 📋 tarefas: { ok, contar, resumo } | { ok:false, erro } */
  rotasGalpaoLocal.ciclicaParaTarefas = async (excluir) => ciclicaAgora(excluir);
  /* 19/12 (passo 8b4c) — a casa da ⬇️ reposição está pra contar? (o mesmo da resposta do POST /localizacao-repor) */
  rotasGalpaoLocal.contarNaReposicao = (casa) => contarNaReposicao(casa);
  /* 05/12 — DEPOIS DE UMA PEÇA TIRADA PELA SEPARAÇÃO (lib/checkout/rotas-galpao-separacao): ela saiu da posição como uma
     contagem dela (lib/galpao-estoque › separar) — a foto do Bling desta contagem, como a de todo lançamento (`referencia`,
     a referência da aprovação); e a localização no Bling só quando a posição ficou SEM o produto (`esvaziou`: a lista de
     posições dele mudou — a cada peça tirada seria uma gravação no Bling à toa) → bling | null (a localização não mudou) */
  rotasGalpaoLocal.depoisDaSeparacao = async function depoisDaSeparacao(o) {
    const [bling] = await Promise.all([o && o.esvaziou ? blingDaResposta(o.sku, o.quem) : Promise.resolve(null), referenciaDaResposta(o && o.referencia)]);
    /* (19/12, 8b3c — o Codex, #1417) a peça que a separação tirou (ou a entrada guardou) também pode terminar uma 🔁 troca da semana */
    try { await casasDasTrocas(o && o.quem); } catch (e) { console.log('[WMS] 🔁 a casa das trocas não foi conferida: ' + ((e && e.message) || e)); }
    return bling;
  };
  return rotasGalpaoLocal;
}

module.exports = { criar };
