'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-galpao-separacao.js — AS ROTAS DA SEPARAÇÃO PELA POSIÇÃO (05/12/2026 — passos 1+2 do WMS, parte (b),
   docs/NORTE-WMS.md)

   O dono: "a listagem de separação tirada no checkout offline, precisa começar a vir com a localização exata de onde tirar o
   produto … ler a posição, e aí sim ler o produto". As peças são as do #1137: as listas (lib/galpao-separacao) sobre a
   contagem do galpão DA EMPRESA (lib/galpao-estoque), cada uma na pasta de cache dela. Aqui: os pedidos que vão na lista
   (os da separação de hoje), o bipe com a posição e o produto LIDOS, a posição que está com outra pessoa e o que a peça que
   saiu muda no Bling. Cada empresa separa o que é dela: o pedido e a contagem são da empresa do checkout (a vizinha do
   galpão não entra aqui).

   Rotas (todas com a sessão do checkout):
     GET  <prefixo>/separar            a tela (lib/checkout/painel/separar — 05/12, parte (b2)), com a marca da empresa
     GET  <prefixo>/separar-listas     { ok, listas:[{ id, criada_em, quem, mkt, estado, aberta, encerrada, fechada_em,
                                       fechada_por, pedidos, produtos, a_pegar, a_contar, pegou }] } — as abertas primeiro, depois as
                                       mais novas (06/12: `pegou`, as peças já pegas das posições — o andamento na tela; 07/12:
                                       `a_contar`, o fora do WMS que se conta na posição)
     GET  <prefixo>/separar-lista?id=  { ok, lista } — (06/12) `&leve=1`: só a lista, sem o que vem abaixo (a etiqueta da posição
                                       bipada confere se alguém já separou dali). A lista inteira; cada linha com a foto (do índice do catálogo, sem
                                       Bling), o local do Bling de hoje (`loc_bling` — pro que ficou sem posição) e (06/12) os
                                       códigos de barras do produto, pra tela contar cada peça bipada: `codigos` (os da peça)
                                       e `caixa_codigos` (os da 📦 caixa — o GTIN da embalagem: conta a caixa inteira)
     POST <prefixo>/separar-criar      { mkt?, partes? } → { ok, lista } — os pedidos da separação de hoje (no manifesto, não
                                       conferidos, com etiqueta; o filtro de marketplace, como na separação), menos os que
                                       já estão numa lista; e (06/12) o que faltou das listas encerradas, dos pedidos dela que
                                       ainda estão na fila (lib/galpao-separacao › sobraDe); (06/12, passo 9) `partes`: dividida
                                       entre 2 ou 3 estoquistas (cada parte, um trecho do galpão — lib/galpao-separacao ›
                                       cortarEmPartes)
     GET  <prefixo>/separar-carrinhos  { ok, carrinhos:[{ numero, caixas, nome, em_uso: { lista, quem, criada_em, empresa? } | null }],
                                       aviso? } — 08/12 (passo 7b): os 🛒 carrinhos do cadastro (lib/galpao-carrinhos) e o que está
                                       numa lista aberta, desta empresa ou da vizinha do galpão (`empresa`: o nome dela). A vizinha
                                       que não respondeu: `aviso` (o criar confere de novo e recusa). (09/12) Com o carrinho DESLIGADO
                                       nas ⚙️ Configurações da empresa: { ok, desligado: true, carrinhos: [] }. 11/12 (Codex, revisão de
                                       11/12 — item 4) + `presas`: [{ caixa, numero, pedido, empresa? }] — as caixas travadas esperando a
                                       embalagem (o pedido delas ainda na fila do checkout), das duas empresas: a lista usa as outras
     POST <prefixo>/separar-caixas-liberar { numero, caixas? } → { ok, liberou:[{ caixa, numero, pedido, empresa? }] } — 11/12 (item 4):
                                       🔓 as caixas travadas do carrinho (todas, ou as `caixas`) voltam a ser livres — quem libera tirou as
                                       peças e levou pra embalagem; o checkout continua achando o pedido pela caixa. Nas duas empresas
     POST <prefixo>/separar-criar      (08/12, passo 7b) `carrinho`: o número de um carrinho do cadastro — um pedido por caixa, até
                                       encher (lib/galpao-separacao); o carrinho numa lista aberta desta empresa ou da vizinha: 409
                                       `em_uso`; a vizinha que não deu pra conferir: 409 (nada criado); (09/12) o carrinho desligado nas
                                       ⚙️ Configurações: 409 `desligado`. (09/12, o 3º passo das ONDAS) com a medida dos lugares no cadastro, cada
                                       pedido num lugar em que cabe (lib/galpao-onda); a lista diz quantos da fila não couberam
                                       (`nao_couberam`) e o pedido com produto sem medida (`sem_medida`). (09/12, as ruas) com as ruas do
                                       cadastro, a lista só manda pegar nelas; o pedido com produto só fora delas fica (`fora_das_ruas`)
     POST <prefixo>/separar-onda       { mkt? } → { ok, listas, volumosos, fora, esperam, livres, erro? } — 09/12 (o 3º passo das ONDAS,
                                       3ª parte): uma lista por 🛒 carrinho LIVRE do cadastro (desta empresa e da vizinha), sem
                                       perguntar qual; os pedidos das mesmas ruas juntos; o volumoso no carrinho de volumosos; o que
                                       não cabe em carrinho nenhum, numa lista fora do carrinho (lib/galpao-separacao › criarOnda).
                                       O carrinho desligado nas ⚙️ Configurações: 409 `desligado`; a vizinha que não deu pra
                                       conferir: 409 (nada criado)
     POST <prefixo>/separar-parte      { id, parte, forcar? } → { ok, lista } — 06/12 (passo 9): quem pegou a parte (não tranca); a que
                                       está com outra pessoa e tem o que pegar: 409 { com } — `forcar` (ela confirmou) pega mesmo assim
     POST <prefixo>/separar-bipar      { id, endereco, sku, lido, qtd, envio, tirar?, caixa?, para? } → o `separar` da contagem + { lista,
                                       bling } — `endereco`: o que foi bipado na etiqueta da posição; `lido`: o que foi bipado
                                       no produto (o SKU dele ou um EAN dele); `envio`: o código do bipe (a repetição não
                                       tira duas vezes); `tirar`: as pessoas que a tela mostrou na posição e quem separa
                                       confirmou tirar (como no 📍 Mapeamento). (06/12) A lista que mudou por trás (outra pessoa
                                       separou daqui antes, ou fechou a lista): a recusa leva a lista de agora (`lista`), quem
                                       separou (`por`) e o quanto ainda dá (`resta`). (v123) A 📦 caixa aberta nesta posição por
                                       OUTRA lista (e ainda não fechada): 409 `caixa_de_outra` ({ quem }) — nada sai; na lista, a
                                       posição desta que ainda tem o que pegar ali leva o mesmo `caixa_de_outra`
     POST <prefixo>/separar-nao-tem    { id, endereco, sku } → { ok, lista, recontar, outras, sem_posicao }
     POST <prefixo>/separar-contar     { id, sku, parte, codigo, qtd, envio, tirar? } → { ok, contou: { codigo, qtd }, achou,
                                       sem_posicao, pegar, lista, bling, repetido? } — 07/12: o produto que ficou FORA DO WMS na lista
                                       é contado na posição onde está (`codigo`: a etiqueta bipada; `qtd`: todas as peças dele ali —
                                       a contagem do 📍 Mapeamento) e a lista manda separar dele (lib/galpao-separacao › realocar).
                                       `parte`: a da lista dividida de quem conta (0: a lista inteira). `envio`: o código da
                                       contagem (Codex #1167 — a repetição não conta de novo: `repetido`). A contagem que gravou e
                                       a lista que não: `contou: true` no erro (de novo, com o mesmo envio, só a lista)
     POST <prefixo>/separar-posicoes   { skus:[…] } → { ok, posicoes: { '<SKU>': [{ endereco, qtd }] } } — 06/12: as posições
                                       de cada produto na contagem desta empresa, fora a área de defeito (sem posição: []).
                                       SÓ LEITURA: é o que a 📋 Lista de Separação do painel mostra, com o WMS ligado, como
                                       consulta (o dono: "fica só visual pra facilitar. Pra realmente usar no sistema, tem
                                       que passar pelos bipes de separação da posição e de produto") — nada é reservado nem
                                       tirado. POST porque a lista do dia passa do tamanho de um endereço
     POST <prefixo>/separar-caixa      { id, endereco, sku, tinha, todas?, para?, envio } → { ok, fechadas, por_caixa, sobra,
                                       para, ajuste, lista, bling } — 06/12 (b3 2ª parte): FECHA A 📦 CAIXA ABERTA pela lista
                                       na posição (`caixa_aberta` na linha): `tinha` (quantas a caixa tinha), `todas` (as
                                       fechadas da posição também), `para` (a etiqueta da posição onde ficaram as que sobraram
                                       — estoque bom, na planta, sem outra pessoa contando). `ja_fechada`/`mudou`: a contagem
                                       já não tinha a caixa aberta — o passo fecha assim mesmo (lib/galpao-separacao)
     POST <prefixo>/separar-colocar    { id, sku, caixa, envio, mostrou? } → { ok, colocou: { caixa, pedido, numero, qtd }, lista, repetido? } —
                                       08/12 (passo 7c): a lista com o 🛒 carrinho — a etiqueta da caixa (CAR-1-03) bipada depois do
                                       produto: as peças pegas vão pra caixa do pedido que ainda leva o produto; a caixa errada (de outro
                                       carrinho, sem pedido, do pedido que não leva o produto): 400 e nada é posto. Na lista, cada linha
                                       com `caixas` ([{ caixa, numero, falta }]) e `a_colocar`; a lista só fecha com tudo posto. 11/12
                                       (Codex, revisão de 11/12): `mostrou` ({ 'CAR-1-01': 1 }, o que a tela mostrava pra cada caixa) —
                                       vai até o que a tela mostrou pra caixa bipada; mostrava mais ou nada: 409 `mudou` e nada é posto
                                       12/12 (o "não coube"): `fora` + `pedido` — o pedido fora da caixa: a peça fica com ele (sem caixa
                                       pra bipar; `mostrou` com 'FORA-<pedido>')
     POST <prefixo>/separar-medir { sku, medida: { l, a, p }, confirmo? }  (24/12, o "não coube", 2ª parte) a medida do produto que não
                                       coube no carrinho, medida no checkout (lib/produto-nao-coube) → { ok, sku, medida } | 409
                                       { confirmar: [frases] } (estranha: a tela pergunta) | 404 `nao_espera` (não está mais esperando)
     GET  <prefixo>/separar-caixas-livres?id=&pedido=  { ok, pedido: { id, numero, caixa }, livres:[{ caixa, medida, maior }] } —
                                       12/12 (o "não coube"): as caixas livres do 🛒 carrinho da lista (nem desta lista, nem travadas
                                       aqui ou na vizinha), as maiores que a do pedido primeiro (a medida do cadastro). A vizinha que
                                       não responde: 409; a fila do checkout que não leu: 409
     POST <prefixo>/separar-trocar-caixa { id, pedido, de, para? | fora?, sku, envio } → { ok, trocou: { pedido, numero, de, para,
                                       fora, mover }, lista, repetido? } — 12/12 (o "não coube"): o pedido sai da caixa `de` (a que a
                                       tela mostrava — outra pessoa já trocou: 409 `mudou`) pra caixa livre `para` (bipada), ou fica
                                       fora da caixa (`fora`); `sku`: o produto que não coube; `mover`: as peças que já estavam na de
                                       antes (a pessoa passa pra nova). A caixa ocupada ou travada: 409, nada muda
     GET  <prefixo>/separar-caixas-do-pedido?id=  { ok, caixas:[{ caixa, carrinho, lista, criada_em, aberta, postos }] } — 08/12 (passo
                                       7d): as caixas do 🛒 carrinho em que o pedido foi separado (a mais nova primeiro); o checkout mostra
                                       ao abrir o pedido. O arquivo que não lê: 500
     GET  <prefixo>/separar-pedido-da-caixa?caixa=  { ok, caixa, pedidos:[{ id, numero, lista, criada_em, aberta, postos }] } — 11/12
                                       (item 4 parte B): o pedido posto na caixa do 🛒 carrinho e não liberado (o checkout bipa a caixa
                                       e abre ele). Não é caixa: 400; o arquivo que não lê: 500
     POST <prefixo>/separar-cancelar   { id } → { ok, lista }   (só a lista sem nada pego)
     POST <prefixo>/separar-encerrar   { id } → { ok, lista }
     GET  <prefixo>/separar-do-pedido?id=  { ok, pode, separado?, sem_lista?, falta:[{ sku, descricao, precisa, pego, mudou? }], liberado?,
                                       antes_da_trava?, full? } — 07/12: A TRAVA DO CHECKOUT (o painel pergunta antes de imprimir a
                                       etiqueta; a finalização confere de novo — `travaDaFinalizacao`, abaixo): o pedido só finaliza
                                       separado pelas listas (lib/galpao-separacao › separacaoDoPedido)
     POST <prefixo>/separar-liberar    { id, motivo } → { ok, liberado: { por, em, motivo } } — 07/12: só admin; o pedido passa a
                                       finalizar sem a separação pelo WMS (fica registrado no arquivo da trava)
   Erro: { ok:false, erro, … } — 400 (o pedido), 401 (sem sessão), 404 (a lista não existe), 409 (o estado não deixa: lista
   fechada, área de defeito, a contagem travada pela aprovação, a posição com outra pessoa — `ocupada` —, a caixa aberta de
   outra lista — `caixa_de_outra` —, nada pra separar — `vazio`), 500 (o arquivo que não lê ou não grava).

   DEPOIS DE CADA PEÇA TIRADA (`ctx.depoisDaSeparacao`, da 📍 Localização — rotas-galpao-local): a foto do Bling daquela
   contagem (a referência da aprovação, como a de todo lançamento) e, quando a posição ficou SEM o produto, a localização dele
   no Bling (a lista de posições mudou; a cada peça tirada seria uma gravação no Bling à toa).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const G = require('../galpao-enderecos');
const { criar: criarEstoque, chaveSku } = require('../galpao-estoque');
const { criar: criarListas, separacaoDoPedido, saiuSemBaixar, caixasDoPedido, pedidosDaCaixa } = require('../galpao-separacao');
const GVOL = require('../galpao-volume');   /* (22/12: 📦 a caixa 2+ do produto em mais de um volume — a lista manda buscar cada caixa) */
const NC = require('../produto-nao-coube');   /* (24/12: o produto que não coube no carrinho — a medida que o WMS aprende) */
const GFIX = require('../galpao-casas-fixas');   /* (17/12, passo 6f3: a 🏠 casa fixada — a lista tira dela primeiro) */
const { itensDoPedido } = require('./separacao');
const Pres = require('../galpao-presenca');
const CAR = require('../galpao-carrinhos');
const { gravarAtomico } = require('../escrita-atomica');   /* (A013) a trava: o arquivo antigo inteiro, ou o novo inteiro */

const INDICE_VALIDADE_MS = 5 * 60 * 1000;
const ENVIO_RE = /^[A-Za-z0-9_-]{8,64}$/;   /* (07/12) o código do envio da tela — o mesmo de lib/galpao-estoque e lib/galpao-separacao */
const MAX_SKUS_POSICOES = 2000;   /* (06/12) os produtos da lista do painel numa consulta (a lista de separação: até 2000) */   /* o mapa SKU → EANs do índice do catálogo (como a foto: o índice muda pouco e é grande) */

function criar(ctx) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'CACHE_DIR', 'empresaId', 'montarSeparacaoPorPedido', 'depoisDaSeparacao', 'contarNaPosicao']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-galpao-separacao: falta ' + n + ' no contexto');
  }
  const { prefixo, json, readBody, validarSessao, CACHE_DIR } = ctx;
  const EU = String(ctx.empresaId || '');
  const agora = ctx.agora || (() => Date.now());
  /* a área de defeito é a da planta do galpão (a mesma da 📍 Localização; ctx.ehDefeito só nos testes) */
  const ehDefeito = typeof ctx.ehDefeito === 'function' ? ctx.ehDefeito : require('../galpao-planta').ehDefeito;
  /* (Codex #1148 — a regra da aprovação e do Mapeamento, Codex #1094) a planta mudada pelo painel que não dá pra ler VOLTA À DO
     CÓDIGO, sem as áreas de defeito que o admin marcou — e o ehDefeito dela responde "não é defeito", calado (não erra). Sem
     saber o que é defeito, criar a lista, tirar a peça, o "não tem aqui" e as posições da consulta ficam parados, com o motivo
     (conferido uma vez por pedido; ctx.erroDaPlanta só nos testes) */
  const erroDaPlanta = () => {
    try { return (typeof ctx.erroDaPlanta === 'function' ? ctx.erroDaPlanta() : require('../galpao-planta').ajustesInfo().erro) || null; }
    catch (e) { return String((e && e.message) || e); }
  };
  /* (06/12) a posição que saiu da planta não recebe peça (a regra do ➡️ Mover — rotas-galpao-local › foraDaPlanta; a planta
     mudada que não lê não recusa: nunca no escuro; ctx.posicaoNaPlanta só nos testes) → null | o erro */
  const posicaoNaPlanta = typeof ctx.posicaoNaPlanta === 'function' ? ctx.posicaoNaPlanta : require('../galpao-planta').posicaoNaPlanta;
  const foraDaPlanta = (cod) => {
    if (erroDaPlanta()) return null;
    let r = null;
    try { r = posicaoNaPlanta(cod); } catch (e) { r = null; }
    return r && r.existe === false ? r.erro + (r.certo ? ' (a etiqueta do ' + cod + ' saiu de uso: use a ' + r.certo + ')' : '') : null;
  };
  /* as listas desta empresa, sobre a contagem dela — abertas na 1ª requisição (montar a rota não mexe em disco) */
  let _listas = null, _estoque = null;
  const estoque = () => _estoque || (_estoque = criarEstoque({ arquivo: path.join(CACHE_DIR, 'galpao-estoque.json') }));
  /* (13/12 — Codex, revisão de 13/12, item 2.5) a empresa SEM o arquivo dos conferidos não tem prova da baixa a consultar: as listas
     nem recebem a função (vale só a fila, como sempre). Com ele, a consulta que falha é "não consegui consultar" (lib/galpao-separacao ›
     provaDaBaixa) — nunca "ninguém finalizou" */
  /* (17/12, passo 6f3 do norte do estoque) a 🏠 casa fixada pelo admin (lib/galpao-casas-fixas, o arquivo desta empresa): a lista tira
     dela primeiro. Lida a cada produto (o arquivo é pequeno e muda quando o admin fixa); o que não lê: sem casa — vale a regra de antes */
  const casaFixa = (k) => { const r = GFIX.ler(GFIX.arquivo(CACHE_DIR)); return r.ok && r.fixas[k] ? r.fixas[k].codigo : null; };
  const listas = () => _listas || (_listas = criarListas({ arquivo: path.join(CACHE_DIR, 'galpao-separacao.json'), estoque: estoque(), ehDefeito, finalizados: ctx.CONFERIDOS_FILE ? finalizadosAgora : undefined, casaFixa }));
  /* (Codex #1248, 2º acerto) os ids que o checkout FINALIZOU: a caixa deles solta por aí; o pedido cancelado/apagado no Bling (sumiu da
     fila sem checkout) segue travado até o 🔓 → Set. (13/12 — item 2.5: "Diferenciar 'registro válido sem finalizações' de 'não consegui
     consultar'") O arquivo que AINDA NÃO EXISTE é o registro vazio (ninguém finalizou: Set vazio); o que existe e não lê (o disco, o
     conteúdo torto) ESTOURA — antes virava null, igual a "sem arquivo", e a caixa do pedido cancelado soltava por cima da mercadoria */
  function finalizadosAgora() {
    let txt;
    try { txt = fs.readFileSync(ctx.CONFERIDOS_FILE, 'utf8'); }
    catch (e) { if (e && e.code === 'ENOENT') return new Set(); throw new Error('não consegui ler os pedidos finalizados no checkout'); }
    let conf;
    try { conf = JSON.parse(txt); } catch (e) { conf = null; }
    if (!conf || typeof conf !== 'object' || Array.isArray(conf)) throw new Error('o registro dos pedidos finalizados no checkout está ilegível');
    return new Set(Object.keys(conf));
  }
  /* a foto (do índice do catálogo, só leitura do arquivo — como no Mapeamento); sem o índice, sem foto */
  const _fotos = typeof ctx.lerIndiceEan === 'function' ? require('./galpao-foto-indice').criar({ lerIndice: ctx.lerIndiceEan, agora }) : null;
  const fotoDe = (sku) => { try { return (_fotos && _fotos.fotoDe(sku)) || null; } catch (e) { return null; } };
  const locDoBling = (sku) => { try { const m = typeof ctx.locCache === 'function' ? ctx.locCache() : null; return (m && m[sku]) || ''; } catch (e) { return ''; } };

  /* os EANs de cada produto, do índice do catálogo ({ '<ean>': { sku, ean?, eans?, emb? }, 'sku:<SKU>': { … } }); e, à parte,
     os da 📦 CAIXA (06/12): a chave marcada `emb` é o "GTIN/EAN da embalagem" do Bling — bipado, conta a caixa inteira, não
     uma peça (a tela separa os dois; a conferência do bipe aceita os dois, como antes) */
  let _eans = null, _caixas = null, _eansEm = 0;
  function eansDe(sku) {
    const t = agora();
    if (!_eans || t - _eansEm >= INDICE_VALIDADE_MS || t < _eansEm) {
      const m = new Map(), cx = new Map();
      let idx = null;
      try { idx = typeof ctx.lerIndiceEan === 'function' ? ctx.lerIndiceEan() : null; } catch (e) { idx = null; }
      if (idx && typeof idx === 'object') {
        for (const k of Object.keys(idx)) {
          const it = idx[k], s = it && typeof it === 'object' ? chaveSku(it.sku) : '';
          if (!s) continue;
          const set = m.get(s) || new Set();
          for (const e of [k.indexOf('sku:') === 0 ? null : k, it.ean].concat(Array.isArray(it.eans) ? it.eans : [])) if (e != null && String(e).trim()) set.add(String(e).trim());
          m.set(s, set);
          if (it.emb === true && k.indexOf('sku:') !== 0 && String(k).trim()) cx.set(s, (cx.get(s) || new Set()).add(String(k).trim()));
        }
      }
      _eans = m; _caixas = cx; _eansEm = t;
    }
    return _eans.get(chaveSku(sku)) || new Set();
  }
  /* os códigos de um produto pra tela contar os bipes: os da peça e os da 📦 caixa (o da caixa nunca conta como peça) */
  function codigosDe(sku) {
    const todos = eansDe(sku), cx = _caixas.get(chaveSku(sku)) || new Set();
    return { codigos: [...todos].filter((e) => !cx.has(e)), caixa_codigos: [...cx], skus_antes: estoque().skusDeAntes(sku) };
  }
  /* o que foi bipado no produto É o produto da linha? O SKU dele (sem diferença de caixa) ou um EAN dele — o do pedido ou um
     do índice. EAN não identifica produto sozinho neste catálogo (docs: o mesmo EAN em duas peças): aqui ele só CONFIRMA o
     produto que a lista mandou pegar → null (é ele) | o erro */
  function conferirLido(lido, ln) {
    const l = String(lido == null ? '' : lido).trim();
    if (!l) return 'bipe o produto (o código de barras dele ou o SKU)';
    if (chaveSku(estoque().skuDeHoje(l)) === ln.chave) return null;   /* (30/12: a etiqueta com o código de antes é do mesmo produto) */
    if ((ln.ean && String(ln.ean).trim() === l) || eansDe(ln.sku).has(l)) return null;
    return 'o que foi bipado (' + l.slice(0, 40) + ') não é ' + ln.sku + ' — confira o produto (nada foi separado)';
  }
  /* a etiqueta bipada → o código da posição no cadastro | { erro, st } */
  function posicao(cod) {
    const b = G.buscar(cod);
    if (!b.ok) return { erro: b.erro, st: /inválido/.test(b.erro) ? 400 : 500 };   /* cadastro ilegível é do servidor, não do pedido */
    if (!b.endereco) return { erro: (b.codigo || cod) + ' não está cadastrado', st: 400 };
    return { codigo: b.endereco.codigo };
  }
  /* o erro das listas → o status (as listas dizem o dela; criar não diz) */
  const stDe = (r) => r.st || (r.vazio || r.planta ? 409 : /não consegui/.test(r.erro || '') ? 500 : 400);
  const responder = (res, r) => { const st = r.ok ? 200 : stDe(r); const c = Object.assign({}, r); delete c.st; json(res, st, c); return true; };
  const leve = (l) => ({ id: l.id, criada_em: l.criada_em, quem: l.quem, mkt: l.mkt, estado: l.estado, aberta: l.aberta, encerrada: !!l.encerrada,
    fechada_em: l.fechada_em || null, fechada_por: l.fechada_por || null, pedidos: (l.pedidos || []).length, produtos: (l.linhas || []).length, a_pegar: l.a_pegar,
    a_contar: l.a_contar || 0,   /* (07/12: o fora do WMS que se conta — a lista não fecha sem ele) */
    pegou: (l.linhas || []).reduce((s, ln) => s + (ln.pegar || []).reduce((a, p) => a + (Number(p.pegou) || 0), 0), 0),   /* (06/12: o andamento — as peças pegas das posições) */
    sobras: (l.sobras || []).length, sobra_levada: l.sobra_levada || null,
    carrinho: l.carrinho ? l.carrinho.numero : null,   /* (08/12, passo 7b: o 🛒 carrinho da lista) */
    fora_do_carrinho: l.fora_do_carrinho === true,   /* (09/12, a onda: os pedidos que não cabem em carrinho nenhum) */
    partes: Array.isArray(l.partes) ? l.partes.map((x) => ({ n: x.n, quem: x.quem, a_pegar: x.a_pegar, a_contar: x.a_contar || 0 })) : null });   /* (06/12, passo 9) */   /* (06/12: o que faltou das encerradas que veio junto; a encerrada cujo resto foi pra outra) */

  /* quem separa (ou conta) confirmou tirar da posição as MESMAS pessoas que a tela mostrou: a mesma posição, a mesma pessoa e a mesma
     empresa (Codex #1130: o Lucas da GOOD não é o Lucas da Girassol) — chegou mais alguém, pergunta de novo */
  const confirmouTirar = (oc, body) => {
    const conf = Array.isArray(body.tirar) ? body.tirar : [];
    return oc.every((x) => conf.some((c) => c && String(c.codigo || '').toUpperCase() === x.codigo && String(c.quem || '').trim().toLowerCase() === x.quem.toLowerCase() && String(c.empresa || '') === x.empresa));
  };

  async function bipar(res, quem, body) {
    const id = String(body.id || '');
    const ps = posicao(body.endereco);
    if (ps.erro) { json(res, ps.st, { ok: false, erro: ps.erro }); return true; }
    const v = listas().ver({ id });
    if (!v.ok) return responder(res, v);
    const ln = v.lista.linhas.find((x) => x.chave && x.chave === chaveSku(estoque().skuDeHoje(body.sku)));
    if (!ln) { json(res, 400, { ok: false, erro: 'esse produto não está nesta lista' }); return true; }
    /* (v146) a 📦 CAIXA COM CÓDIGO bipada (`caixa`): ela é deste produto nesta posição — quem confere é a contagem (lib/galpao-estoque
       › separarDaCaixa); a peça não é bipada. Aberta, o que sobra vai pra `para` — a posição das soltas: no estoque bom, na planta e
       sem ninguém contando nela (como no fechar da caixa aberta) */
    const caixa = body.caixa != null && body.caixa !== '' ? String(body.caixa).trim().toUpperCase().slice(0, 20) : null;   /* (o código, a contagem confere) */
    let para = null;
    if (caixa && body.para != null && String(body.para).trim() !== '') {
      const pp = posicao(body.para);
      if (pp.erro) { json(res, pp.st, { ok: false, erro: pp.erro }); return true; }
      para = pp.codigo;
      let def;
      try { def = ehDefeito(para); } catch (e) { def = null; }
      if (def !== false) { json(res, def === true ? 400 : 409, { ok: false, defeito: def === true, erro: def === true ? para + ' é área de defeito — as que sobram da caixa vão pra uma posição do estoque bom' : 'a planta do galpão não pôde ser lida — chame o suporte' }); return true; }
      const fora = foraDaPlanta(para);
      if (fora) { json(res, 400, { ok: false, fora: true, erro: fora }); return true; }
      const ocP = para !== ps.codigo ? Pres.ocupadas([para], { empresa: EU, quem, agora: agora() }) : [];
      if (ocP.length) { json(res, 409, { ok: false, ocupada_para: ocP, erro: ocP.map((x) => x.codigo + ' está com ' + x.quem).join('; ') + ' (contando) — leve as que sobram pra outra posição das soltas, ou espere (nada foi separado)' }); return true; }
    }
    const eLido = caixa ? null : conferirLido(body.lido, ln);
    if (eLido) { json(res, 400, { ok: false, lido_errado: true, erro: eLido }); return true; }
    /* A POSIÇÃO QUE ESTÁ COM OUTRA PESSOA (lib/galpao-presenca › a posse, como no 📍 Mapeamento): tirar peça de uma posição
       que alguém está contando mudaria a contagem dele no meio — recusado (nada sai) até quem separa confirmar que tira ela
       (`tirar`: as mesmas que a tela mostrou; chegou mais alguém, pergunta de novo). Vale também pra repetição de um bipe
       (a resposta que se perdeu): a lista responde o de antes sem tirar de novo, mas só depois desta conferência. Quem
       estava lá só é tirado se o bipe passou (bipe recusado não tira ninguém — entre a conferência e o bipe nada roda) */
    const pessoa = { empresa: EU, quem, agora: agora() };
    const oc = Pres.ocupadas([ps.codigo], pessoa);
    if (oc.length) {
      const confirmou = confirmouTirar(oc, body);
      if (!confirmou) { json(res, 409, { ok: false, ocupada: oc, erro: oc.map((x) => x.codigo + ' está com ' + x.quem).join('; ') + ' — pra separar a peça, tire ' + (oc.length === 1 ? 'ele' : 'eles') + ' da posição (nada foi separado)' }); return true; }
    }
    const r = listas().bipar(Object.assign({ id, endereco: ps.codigo, sku: ln.sku, qtd: body.qtd, envio: body.envio, quem, agora: agora() }, caixa ? { caixa, para } : {}));
    if (r.ok && oc.length) Pres.tomar(oc.map((x) => x.codigo), pessoa);
    if (!r.ok || r.repetido) return responder(res, r);
    Pres.lancou([ps.codigo].concat(r.para ? [r.para] : []), { empresa: EU, quem, agora: agora() });   /* (quem mais está na posição fica sabendo que o número mudou) */
    let bling = null;
    try { bling = await ctx.depoisDaSeparacao({ sku: ln.sku, quem, referencia: r.referencia, esvaziou: !r.item || r.sobra > 0 }); }   /* (v146: a sobra da caixa numa posição nova — a localização no Bling) */
    catch (e) { bling = { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
    delete r.referencia;
    return responder(res, Object.assign(r, { bling }));
  }

  /* 06/12 (b3 2ª parte) FECHAR A 📦 CAIXA ABERTA: a posição da caixa e a das soltas conferidas no cadastro; a das soltas no estoque
     bom (nunca área de defeito — a conta muda), na planta e sem outra pessoa contando nela (o número dela mudaria no meio — aqui
     não tem pergunta: leve pra outra, ou espere). A posição da caixa também: alguém contando lá, espera */
  async function fecharCaixa(res, quem, body) {
    const ps = posicao(body.endereco);
    if (ps.erro) { json(res, ps.st, { ok: false, erro: ps.erro }); return true; }
    let para = null;
    if (body.para != null && String(body.para).trim() !== '') {
      const pp = posicao(body.para);
      if (pp.erro) { json(res, pp.st, { ok: false, erro: pp.erro }); return true; }
      para = pp.codigo;
      let def;
      try { def = ehDefeito(para); } catch (e) { def = null; }
      if (def !== false) { json(res, def === true ? 400 : 409, { ok: false, defeito: def === true, erro: def === true ? para + ' é área de defeito — as que sobraram da caixa vão pra uma posição do estoque bom' : 'a planta do galpão não pôde ser lida — sem saber o que é área de defeito, a caixa fica parada; chame o suporte' }); return true; }
      const fora = foraDaPlanta(para);
      if (fora) { json(res, 400, { ok: false, fora: true, erro: fora }); return true; }
    }
    const pessoa = { empresa: EU, quem, agora: agora() }, cods = [ps.codigo].concat(para && para !== ps.codigo ? [para] : []);
    const oc = Pres.ocupadas(cods, pessoa);
    if (oc.length) { json(res, 409, { ok: false, ocupada: oc, erro: oc.map((x) => x.codigo + ' está com ' + x.quem).join('; ') + ' (contando) — espere ' + (oc.length === 1 ? 'ele' : 'eles') + ' terminar' + (oc.some((x) => x.codigo === para) ? ', ou leve as soltas pra outra posição' : '') + ' (nada mudou)' }); return true; }
    const r = listas().fecharCaixa({ id: String(body.id || ''), endereco: ps.codigo, sku: body.sku, tinha: body.tinha, todas: body.todas === true, para,
      envio: body.envio, quem, agora: agora() });
    if (!r.ok || r.repetido || r.ja_fechada || r.mudou) return responder(res, r);
    Pres.lancou(cods, { empresa: EU, quem, agora: agora() });
    /* as posições do produto mudaram (as soltas num lugar novo, a da caixa vazia): a localização no Bling */
    let bling = null;
    if (r.sobra > 0 || !r.fechadas) {
      try { bling = await ctx.depoisDaSeparacao({ sku: body.sku, quem, referencia: null, esvaziou: true }); }
      catch (e) { bling = { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
    }
    return responder(res, Object.assign(r, { bling }));
  }

  /* 07/12 — O FORA DO WMS CONTADO NA POSIÇÃO (o dono: "Se tiver sem WMS, manda o funcionário informar e só depois libera … já faca
     ele ao menos informar o q tem ali"; "primeiro ele conta tudo, e só depois separa retirando as peças"). A CONTAGEM é a do 📍
     Mapeamento (`ctx.contarNaPosicao` — rotas-galpao-local › /localizacao-definir: a posição na planta, a conta dela, o kit, a foto do
     Bling e a localização no Bling), nunca uma segunda. Aqui, antes dela, o que só a separação sabe: a lista aberta tem esse produto
     fora do WMS (o da parte de quem conta), a posição é do estoque bom (o que vai pro pedido nunca sai da área de defeito) e está na
     planta, a quantidade é de pelo menos 1 (o que não está ali não se conta por aqui) e a posição com outra pessoa contando pergunta
     antes (a mesma pergunta do bipe: `tirar`). Contou: a lista manda separar dali (lib/galpao-separacao › realocar) */
  async function contar(res, quem, body) {
    const id = String(body.id || '');
    const ps = posicao(body.codigo);
    if (ps.erro) { json(res, ps.st, { ok: false, erro: ps.erro }); return true; }
    /* (Codex #1167) o `envio` da tela é obrigatório: a contagem reconhece a repetição (a resposta perdida, mandada de novo, não
       conta por cima do que alguém separou da posição depois — lib/galpao-estoque › definir) */
    if (typeof body.envio !== 'string' || !ENVIO_RE.test(body.envio)) { json(res, 400, { ok: false, erro: 'falta o código do envio — atualize a tela' }); return true; }
    const cf = listas().realocar({ id, sku: body.sku, parte: body.parte, conferir: true, quem, agora: agora() });
    if (!cf.ok) return responder(res, cf);
    let def;
    try { def = ehDefeito(ps.codigo); } catch (e) { def = null; }
    if (def !== false) { json(res, def === true ? 400 : 409, { ok: false, defeito: def === true, erro: def === true ? ps.codigo + ' é área de defeito — conte ' + cf.sku + ' onde está o estoque bom' : 'a planta do galpão não pôde ser lida — sem saber o que é área de defeito, a contagem fica parada; chame o suporte' }); return true; }
    const fora = foraDaPlanta(ps.codigo);
    if (fora) { json(res, 400, { ok: false, fora: true, erro: fora }); return true; }
    const q = typeof body.qtd === 'string' && /^\s*\d{1,6}\s*$/.test(body.qtd) ? Number(body.qtd) : body.qtd;
    if (!Number.isInteger(q) || q < 1 || q > 999999) { json(res, 400, { ok: false, erro: 'quantas peças de ' + cf.sku + ' tem em ' + ps.codigo + '? (número inteiro, pelo menos 1 — não está aí: procure onde ele está)' }); return true; }
    const pessoa = { empresa: EU, quem, agora: agora() };
    const oc = Pres.ocupadas([ps.codigo], pessoa);
    if (oc.length) {
      if (!confirmouTirar(oc, body)) { json(res, 409, { ok: false, ocupada: oc, erro: oc.map((x) => x.codigo + ' está com ' + x.quem).join('; ') + ' — pra contar, tire ' + (oc.length === 1 ? 'ele' : 'eles') + ' da posição (nada foi contado)' }); return true; }
      Pres.tomar(oc.map((x) => x.codigo), pessoa);   /* (como no Mapeamento: antes de gravar — a contagem confere a posse de novo na hora) */
    }
    let r;
    try { r = await ctx.contarNaPosicao(quem, { codigo: ps.codigo, sku: cf.sku, qtd: q, envio: body.envio, produto: { nome: cf.descricao || null, ean: cf.ean || null, img: fotoDe(cf.sku) } }, { codigos: [ps.codigo], empresa: EU, quem }); }
    catch (e) { r = { st: 500, corpo: { ok: false, erro: 'a contagem não respondeu: ' + String((e && e.message) || e).slice(0, 160) } }; }
    const c = (r && r.corpo && typeof r.corpo === 'object') ? r.corpo : { ok: false, erro: 'a contagem não respondeu' };
    if (!r || r.st !== 200 || c.ok === false) { json(res, r && r.st >= 400 ? r.st : 500, Object.assign({}, c, { ok: false, erro: 'não contou: ' + (c.erro || 'a contagem não respondeu') })); return true; }
    const rl = listas().realocar({ id, sku: cf.sku, parte: body.parte, quem, agora: agora() });
    if (!rl.ok) return responder(res, Object.assign({}, rl, { contou: true, erro: 'a contagem gravou (' + q + ' em ' + ps.codigo + '), mas a lista não: ' + rl.erro + ' — toque em ✓ Contei de novo (a contagem não se repete)' }));
    return responder(res, Object.assign(rl, { contou: { codigo: ps.codigo, qtd: q }, bling: c.bling || null }, c.repetido ? { repetido: true } : {}));   /* (repetido: a contagem já tinha ido — não contou de novo) */
  }

  /* 07/12 — A TRAVA DO CHECKOUT (o dono: "Não se libera pedido sem q o produto do pedido tenha sido separado seguindo o wms
     separação. A não ser q não tenha WMS. Se tiver sem WMS, manda o funcionário informar e só depois libera"): o pedido só é
     finalizado depois de separado pelas listas (lib/galpao-separacao › separacaoDoPedido — o fora do WMS se conta na posição e
     se separa por elas). Não entram na trava:
       · o pedido que entrou na fila ANTES da trava existir (`visto_em` antes de `desde` — a 1ª pergunta grava a hora, no arquivo
         da empresa): o que já estava na fila no dia do deploy foi separado do jeito de antes;
       · o Full do Mercado Livre (o estoque é o do ML: ninguém separa aqui);
       · o LIBERADO pelo admin, com o motivo (quem, quando e por quê ficam no arquivo) — o dono escolheu a saída: só admin.
     O arquivo que não lê não libera no escuro (e não é recriado: a hora da trava e os liberados se perderiam).
     (22/12 — auditoria A013) As duas gravações são ATÔMICAS (lib/escrita-atomica: temporário + troca): o disco que enche no
     meio da gravação deixava o arquivo cortado — ilegível — e a separação da empresa inteira parava de finalizar. Agora a
     gravação que falha não mexe no arquivo: a liberação nova não entra, a hora e as liberações de antes seguem valendo */
  let ARQ_TRAVA = null;   /* (o caminho na 1ª pergunta, não na montagem — como o resto da peça: os testes de ligação a montam com sentinelas) */
  function trava() {
    if (!ARQ_TRAVA) ARQ_TRAVA = path.join(CACHE_DIR, 'galpao-trava-separacao.json');
    let t = null;
    try { t = JSON.parse(fs.readFileSync(ARQ_TRAVA, 'utf8')); }
    catch (e) { if (!e || e.code !== 'ENOENT') return { erro: 'não consegui ler a trava da separação (' + path.basename(ARQ_TRAVA) + ')' }; t = null; }
    if (t && typeof t === 'object' && Date.parse(t.desde) > 0) { if (!t.liberados || typeof t.liberados !== 'object') t.liberados = {}; return t; }
    if (t !== null) return { erro: 'a trava da separação está ilegível (' + path.basename(ARQ_TRAVA) + ')' };
    t = { desde: new Date(agora()).toISOString(), liberados: {} };
    try { gravarAtomico(ARQ_TRAVA, JSON.stringify(t)); } catch (e) { return { erro: 'não consegui gravar a trava da separação' }; }
    return t;
  }
  /* o pedido pode ser finalizado? { id, visto_em, full_ml, finalizados } → { ok, pode, separado?, liberado?, antes_da_trava?,
     full?, sem_lista?, falta } | { ok:false, erro }. (v124) Com a COMPOSIÇÃO DE AGORA do pedido (o cache dele, com o kit nos
     componentes — lib/checkout/separacao › itensDoPedido, a mesma régua da lista): o que mudou depois da lista trava (`mudou` no
     que falta) e a próxima lista leva a diferença */
  /* (02/01/2027) a cancelada que teve peça guardada e voltou a valer: a separação de antes não conta mais (lib/galpao-venda-cancelada › reativar) */
  const vendasReativadas = () => (typeof ctx.reativarVendas === 'function' ? ctx.reativarVendas() : { ok: true });
  function situacaoDoPedido(o) {
    const id = String((o && o.id) || '').trim();
    if (!/^\d{1,20}$/.test(id)) return { ok: false, erro: 'pedido inválido' };
    const t = trava();
    if (t.erro) return { ok: false, erro: t.erro };
    const snap = lerJson(path.join(CACHE_DIR, id, 'pedido.json'), null);
    /* 21/12 (auditoria do Codex A012 — "uma dispensa antiga segue valendo se o conteúdo do pedido mudar"): a liberação vale pra
       COMPOSIÇÃO que o admin liberou (gravada com ela). O mesmo pedido reaberto e impresso de novo, com a mesma composição, segue
       liberado (a reimpressão do ciclo original); com produto a mais, a menos ou outra quantidade, a liberação NÃO vale — a
       separação de sempre decide, e a resposta leva a liberação de antes (`liberado_antes`, com o motivo) pra o admin analisar de
       novo. A liberação gravada antes desta versão (sem a composição) não tem com o que comparar: segue valendo. (Codex #1444) A
       composição que não se sabe (null — o cache do pedido não leu) nunca casa: "não sei" não libera */
    const lib = t.liberados[id];
    let liberadoAntes = null;
    if (lib) {
      if (!Object.prototype.hasOwnProperty.call(lib, 'composicao') || (typeof lib.composicao === 'string' && lib.composicao === composicaoDe(snap))) return { ok: true, pode: true, liberado: lib, falta: [] };
      liberadoAntes = { por: lib.por, em: lib.em, motivo: lib.motivo, mudou: true };
    }
    if (o.full_ml) return { ok: true, pode: true, full: true, falta: [] };
    const visto = Date.parse(o.visto_em);
    if (visto > 0 && visto < Date.parse(t.desde)) return { ok: true, pode: true, antes_da_trava: true, falta: [] };
    const ra = vendasReativadas(); if (!ra.ok) return { ok: false, erro: ra.erro };
    const r = separacaoDoPedido(path.join(CACHE_DIR, 'galpao-separacao.json'), id, o.finalizados, snap ? itensDoPedido(snap) : null, (s) => estoque().skuDeHoje(s));
    return r.ok ? Object.assign(r, { pode: r.separado }, liberadoAntes ? { liberado_antes: liberadoAntes } : {}) : r;
  }
  /* (A012) a composição do pedido, pra amarrar a liberação: "SKU×qtd" por produto (o kit nos componentes, a régua da lista), em
     ordem — null sem o cache do pedido */
  function composicaoDe(snap) {
    if (!snap) return null;
    const q = {};
    for (const it of itensDoPedido(snap)) q[it.sku] = (q[it.sku] || 0) + (Number(it.qtd) || 0);
    return Object.keys(q).sort().map((k) => k + '×' + q[k]).join('|');
  }
  /* o que o painel (e a finalização) sabem do pedido: o cache dele e os finalizados */
  const lerJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
  function doCache(id) {
    const snap = /^\d{1,20}$/.test(String(id)) ? lerJson(path.join(CACHE_DIR, String(id), 'pedido.json'), null) : null;
    const conf = ctx.CONFERIDOS_FILE ? lerJson(ctx.CONFERIDOS_FILE, {}) : {};
    /* (Codex #1173) o Full que o ciclo já despachou (o cache dele já se foi): Full, como na finalização (rotas-conferido) */
    const fullDespachado = !!(ctx.FULL_VAI_DESPACHADOS && typeof ctx.fullJaDespachado === 'function' && ctx.fullJaDespachado(String(id)));
    return { id, visto_em: snap && snap.visto_em, full_ml: !!(snap && snap.full_ml) || fullDespachado, finalizados: Object.keys(conf || {}) };
  }

  /* (08/12, passo 7b) OS 🛒 CARRINHOS: do cadastro do galpão (lib/galpao-carrinhos); o que está numa lista aberta, nesta empresa
     (as listas dela) e na VIZINHA do galpão (ctx.vizinha — lib/checkout/galpao-vizinha: os carrinhos são os mesmos). A vizinha
     que existe e não responde não vira "livre": quem cria recusa (nunca dois pedidos na mesma caixa) */
  const vizinhaDoGalpao = () => { try { return typeof ctx.vizinha === 'function' ? ctx.vizinha() : null; } catch (e) { return { nome: 'empresa vizinha' }; } };
  function carrinhosDaVizinha() {
    const v = vizinhaDoGalpao();
    if (!v) return { ok: true, em_uso: {} };
    const nome = v.nome || 'empresa vizinha';
    if (!v.separacao || typeof v.separacao.carrinhosEmUso !== 'function') return { ok: false, nome, erro: 'o WMS da ' + nome + ' não está no ar' };
    let r;
    try { r = v.separacao.carrinhosEmUso(); } catch (e) { r = { ok: false, erro: String((e && e.message) || e) }; }
    /* (Codex, revisão de 11/12 — item 4) e as caixas travadas dela (as caixas são do galpão): a vizinha de antes desta versão não diz — nenhuma */
    return r && r.ok && r.em_uso && typeof r.em_uso === 'object' ? Object.assign({ ok: true, nome, em_uso: r.em_uso, presas: r.presas && typeof r.presas === 'object' ? r.presas : {} }, r.sem_prova === true ? { sem_prova: true } : {})   /* (13/12 — item 2.5: a prova da baixa dela faltou) */
      : { ok: false, nome, erro: (r && r.erro) || 'não respondeu' };
  }
  /* (Codex, revisão de 11/12 — item 4) os ids da fila do checkout de AGORA (os pedidos ainda não finalizados — a caixa deles fica travada)
     → [ids] | null (não leu). Síncrona: a vizinha pergunta pelo carrinhosEmUso */
  function pendentesAgora() {
    let r;
    try { r = ctx.montarSeparacaoPorPedido(null); } catch (e) { return null; }
    return r && typeof r.then !== 'function' && Array.isArray(r.pedidos) ? r.pedidos.map((x) => x.id) : null;
  }
  /* as travadas das duas empresas, por carrinho → { '<n>': [{ caixa, numero, pedido, empresa? }] } */
  function juntarPresas(minhas, v) {
    const r = {};
    for (const n of Object.keys(minhas || {})) r[n] = minhas[n].map((x) => ({ caixa: x.caixa, numero: x.numero, pedido: x.pedido }));
    for (const n of Object.keys((v && v.presas) || {})) for (const x of v.presas[n] || []) (r[n] || (r[n] = [])).push({ caixa: x.caixa, numero: x.numero, pedido: x.pedido, empresa: v.nome });
    for (const n of Object.keys(r)) r[n].sort((a, b) => String(a.caixa).localeCompare(String(b.caixa)));
    return r;
  }

  /* os pedidos da separação de hoje pro criar (a lista e, 09/12, a onda): o filtro de marketplace, e (06/12) os ids de TODOS os que
     AINDA estão na fila (sem o filtro) — o que faltou das listas encerradas volta só pra eles → { filtro, pedidos, pendentes } | null */
  async function filaDeHoje(body) {
    const mkt = String(body.mkt || '').trim().slice(0, 30);
    const filtro = mkt && mkt !== 'todos' ? mkt : null;
    const sep = await ctx.montarSeparacaoPorPedido(filtro);
    if (!sep || !Array.isArray(sep.pedidos)) return null;
    const todos = filtro ? await ctx.montarSeparacaoPorPedido(null) : sep;
    /* (13/12 — item 2.5) a fila INTEIRA que não leu não vira "sem fila": sem ela, nenhuma caixa do carrinho contaria como travada (e o
       que faltou das encerradas não voltaria) — nada é criado, como com a fila do filtro que não leu */
    if (!todos || !Array.isArray(todos.pedidos)) return null;
    const pendentes = todos.pedidos.map((x) => x.id);
    /* 22/12 — 📦 O PRODUTO EM MAIS DE UM VOLUME (docs/PRODUTO-VOLUMES.md — o dono: "Mandar buscar as 2 caixas"): cada caixa 2+ entra
       no pedido como uma linha a mais (lib/galpao-volume › itensComCaixas) — a lista manda buscar na posição DELA e dá baixa na
       linha DELA do estoque. O registro dos volumes que não lê não para a separação: a lista sai sem as caixas 2+ e a resposta
       avisa (`aviso_volumes`) — quem separa sabe que tem que pegar a outra caixa por conta */
    let avisoVolumes = null;
    const comCaixas = (itens) => { const c = GVOL.itensComCaixas(CACHE_DIR, itens); if (c.erro) avisoVolumes = c.erro; return c.itens; };
    const pedidos = sep.pedidos.map((x) => ({ id: x.id, numero: x.numero, marketplace: x.marketplace, itens: NC.comMedida(CACHE_DIR, comCaixas(x.itens)) }));   /* (24/12: o que não coube, pela medida de quem mediu — sem medir, sem medida) */
    return Object.assign({ filtro, pendentes, pedidos }, avisoVolumes ? { aviso_volumes: '⚠️ Os volumes dos produtos não deram pra ler agora (' + String(avisoVolumes).slice(0, 120) + '): a lista saiu SEM a caixa 2 dos produtos que vêm em mais de uma caixa — pegue as outras caixas por conta e avise o suporte.' } : {});
  }

  /* (09/12) as ⚙️ Configurações da empresa (lib/galpao-configuracoes — o arquivo que a tela delas muda): com o 🛒 carrinho de
     picking DESLIGADO, ele não aparece pra escolher e a lista não sai com ele (as que já estão com carrinho terminam como estão).
     O arquivo que não lê não vira "ligado" nem "desligado": quem pergunta recebe o erro */
  const configuracoes = () => require('../galpao-configuracoes').ler(require('../galpao-configuracoes').arquivo(CACHE_DIR));

  const rotasGalpaoSeparacao = async function rotasGalpaoSeparacao(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (typeof p !== 'string' || (p !== prefixo + '/separar' && p.indexOf(prefixo + '/separar-') !== 0)) return false;
    const sess = validarSessao(req.headers && req.headers['cookie']);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String(sess.nome || sess || '');
    if (method === 'GET' && p === prefixo + '/separar') {
      /* os atalhos levam o ✅ Aprovar só pra admin (ctx.souAdmin — a regra da aprovação); sem a peça, ninguém */
      let tela;
      try { tela = require('./painel/separar').renderizar(ctx.marca, { admin: typeof ctx.souAdmin === 'function' && ctx.souAdmin(quem) === true }); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela da separação: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }
    let body = {};
    if (method === 'POST') {
      try { body = (await readBody(req)) || {}; } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
    }
    if (method === 'POST' && ['/separar-criar', '/separar-onda', '/separar-bipar', '/separar-nao-tem', '/separar-posicoes', '/separar-caixa', '/separar-contar'].indexOf(p.slice(prefixo.length)) >= 0) {
      const ep = erroDaPlanta();
      if (ep) { json(res, 409, { ok: false, planta: true, erro: 'a planta do galpão não pôde ser lida (' + String(ep).slice(0, 160) + ') — sem saber o que é área de defeito, a separação fica parada; chame o suporte' }); return true; }
    }
    if (method === 'GET' && p === prefixo + '/separar-carrinhos') {
      const cf = configuracoes();
      if (!cf.ok) { json(res, 500, { ok: false, erro: cf.erro }); return true; }
      if (!cf.config.carrinho) { json(res, 200, { ok: true, desligado: true, carrinhos: [] }); return true; }   /* (a escolha nem aparece) */
      const c = CAR.listar();
      if (!c.ok) { json(res, 500, { ok: false, erro: c.erro }); return true; }
      const meus = listas().carrinhosEmUso({ pendentes: pendentesAgora() });
      if (!meus.ok) return responder(res, meus);
      const v = carrinhosDaVizinha(), presas = juntarPresas(meus.presas, v.ok ? v : null);
      /* (13/12 — item 2.5) a prova da baixa que faltou (aqui ou na vizinha): as caixas com peça seguem travadas — a tela diz o porquê */
      const semProva = meus.sem_prova === true || (v.ok && v.sem_prova === true);
      const avisos = [];
      if (!v.ok) avisos.push('não deu pra conferir os carrinhos da ' + v.nome + ' (' + v.erro + ') — ao criar a lista, o sistema confere de novo');
      if (semProva) avisos.push('não consegui ler os pedidos finalizados no checkout' + (meus.sem_prova === true ? '' : ' da ' + v.nome) + ' — sem a prova da baixa, as caixas com peça continuam bloqueadas: use as livres, ou 🔓 libere as que já foram esvaziadas');
      json(res, 200, Object.assign({ ok: true, carrinhos: c.carrinhos.map((x) => Object.assign({ numero: x.numero, caixas: x.caixas, nome: x.nome || null,
        em_uso: meus.em_uso[x.numero] || (v.ok && v.em_uso[x.numero] ? Object.assign({}, v.em_uso[x.numero], { empresa: v.nome }) : null) }, presas[x.numero] ? { presas: presas[x.numero] } : {})) },
      semProva ? { sem_prova: true } : {}, avisos.length ? { aviso: avisos.join(' · ') } : {}));
      return true;
    }
    /* (08/12, passo 7d) as caixas do 🛒 carrinho do pedido — o checkout mostra ao abrir o pedido */
    /* (Codex, revisão de 11/12 — item 4 parte B) o pedido da caixa bipada — o checkout abre ele */
    if (method === 'GET' && p === prefixo + '/separar-pedido-da-caixa') {
      const r = pedidosDaCaixa(path.join(CACHE_DIR, 'galpao-separacao.json'), urlObj.searchParams.get('caixa') || '');
      json(res, r.ok ? 200 : r.st || 500, r.ok ? r : { ok: false, erro: r.erro });
      return true;
    }
    if (method === 'GET' && p === prefixo + '/separar-caixas-do-pedido') {
      const r = caixasDoPedido(path.join(CACHE_DIR, 'galpao-separacao.json'), urlObj.searchParams.get('id') || '');
      /* (24/12) `medir`: os produtos dele que não couberam no carrinho e ainda não foram medidos — o checkout pede a 📏 antes do bipe */
      if (r.ok) { const id = String(urlObj.searchParams.get('id') || '').trim(), snap = /^\d{1,20}$/.test(id) ? lerJson(path.join(CACHE_DIR, id, 'pedido.json'), null) : null; const m = snap ? NC.medir(CACHE_DIR, itensDoPedido(snap).map((x) => x.sku)) : []; if (m.length) r.medir = m; }
      json(res, r.ok ? 200 : 500, r);
      return true;
    }
    if (method === 'POST' && p === prefixo + '/separar-medir') {
      const csrf = require('../http/acao-segura').recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      const doSku = estoque().skuDeHoje(body.sku), pz = require('../galpao-pesos').lerArquivo(CACHE_DIR), kg = pz.ok ? require('../galpao-pesos').kgDaPeca(pz.skus[chaveSku(doSku)], null) : null;   /* (só pra conta de "não existe") */
      const r = NC.definir(CACHE_DIR, doSku, { medida: body.medida, confirmo: body.confirmo === true, kg }, quem, agora());
      return responder(res, r.st === 404 ? Object.assign({ nao_espera: true }, r) : r);
    }
    if (method === 'GET' && p === prefixo + '/separar-listas') {
      const r = listas().listas();
      return r.ok ? responder(res, { ok: true, listas: r.listas.map(leve) }) : responder(res, r);
    }
    if (method === 'GET' && p === prefixo + '/separar-lista') {
      const r = listas().ver({ id: urlObj.searchParams.get('id') || '' });
      /* (06/12) `leve=1`: só a lista (a etiqueta da posição bipada confere se alguém já separou dali — as fotos a tela já tem) */
      if (r.ok && urlObj.searchParams.get('leve') !== '1') for (const ln of r.lista.linhas) { ln.img = fotoDe(ln.sku); ln.loc_bling = locDoBling(ln.sku); Object.assign(ln, codigosDe(ln.sku)); }
      /* (22/12) a linha da 📦 caixa 2+ do produto em mais de um volume: a foto e o local do Bling do PRODUTO dela (ela não tem cadastro) */
      const inteira = urlObj.searchParams.get('leve') !== '1';
      if (r.ok && inteira) for (const ln of r.lista.linhas) { const doProd = GVOL.skuDoBling(CACHE_DIR, ln.sku); if (doProd !== ln.sku) { ln.img = fotoDe(doProd); ln.loc_bling = locDoBling(doProd); } }
      /* (02/01/2027) o pedido que saiu da fila com a lista aberta; não leu a fila ou os finalizados: nada dito */
      if (r.ok && inteira && r.lista.aberta) { let s = null; try { s = require('../galpao-separacao').sairamDaFila(path.join(CACHE_DIR, 'galpao-separacao.json'), r.lista.id, pendentesAgora(), finalizadosAgora()); } catch (e) { s = null; } if (s) r.lista.sairam = s; }
      return responder(res, r);
    }
    /* 06/12 — a lista do painel, com o WMS ligado, é SÓ CONSULTA: as posições de cada produto na contagem desta empresa,
       fora a área de defeito (a mesma régua da lista de separação). Planta que não lê: diz, não mostra posição de defeito */
    if (method === 'POST' && p === prefixo + '/separar-posicoes') {
      const skus = Array.isArray(body.skus) ? body.skus : null;
      if (!skus || skus.length > MAX_SKUS_POSICOES) { json(res, 400, { ok: false, erro: 'skus: a lista dos produtos (até ' + MAX_SKUS_POSICOES + ')' }); return true; }
      const posicoes = {};
      /* (Codex #1148) a contagem lida UMA vez pra todos — o ondeEsta de cada SKU relia o arquivo inteiro */
      const oe = estoque().ondeEstao(skus.filter((s) => typeof s === 'string'));
      if (!oe.ok) { json(res, 500, { ok: false, erro: oe.erro || 'não consegui ler a contagem do galpão' }); return true; }
      for (const sku of skus) {
        if (typeof sku !== 'string' || !chaveSku(sku) || sku in posicoes) continue;
        const ps = [];
        for (const l of oe.locais[chaveSku(sku)] || []) {
          let def;
          try { def = ehDefeito(l.endereco); } catch (e) { def = null; }
          if (def !== true && def !== false) { json(res, 409, { ok: false, planta: true, erro: 'a planta do galpão não pôde ser lida — sem saber o que é área de defeito, as posições não saem' }); return true; }
          if (!def) ps.push({ endereco: l.endereco, qtd: l.qtd });
        }
        posicoes[sku] = ps;
      }
      json(res, 200, { ok: true, posicoes });
      return true;
    }
    if (method === 'POST' && p === prefixo + '/separar-criar') {
      /* (08/12, passo 7b) o 🛒 carrinho escolhido: o do cadastro (o número e as caixas dele de agora) */
      let carrinho;
      if (body.carrinho != null && body.carrinho !== '') {
        const cf = configuracoes();
        if (!cf.ok) { json(res, 500, { ok: false, erro: cf.erro + ' — nada foi criado' }); return true; }
        if (!cf.config.carrinho) { json(res, 409, { ok: false, desligado: true, erro: 'o 🛒 carrinho de picking está desligado nas ⚙️ Configurações do WMS — crie a lista sem carrinho' }); return true; }
        const c = CAR.listar();
        if (!c.ok) { json(res, 500, { ok: false, erro: c.erro }); return true; }
        carrinho = c.carrinhos.find((x) => String(x.numero) === String(body.carrinho).trim());
        if (!carrinho) { json(res, 400, { ok: false, erro: 'o carrinho ' + String(body.carrinho).slice(0, 10) + ' não está cadastrado' }); return true; }
      }
      const fh = await filaDeHoje(body);
      if (!fh) { json(res, 500, { ok: false, erro: 'não consegui montar os pedidos da separação' }); return true; }
      /* (o carrinho na lista aberta da vizinha: conferido aqui, junto do criar — nada roda no meio) */
      let presasFora;
      if (carrinho) {
        const v = carrinhosDaVizinha();
        presasFora = ((v.presas || {})[carrinho.numero] || []).map((x) => x.caixa);   /* (Codex, revisão de 11/12 — item 4: as caixas travadas da vizinha) */
        if (!v.ok) { json(res, 409, { ok: false, erro: 'não deu pra conferir se o carrinho ' + carrinho.numero + ' está livre na ' + v.nome + ' (' + v.erro + ') — nada foi criado' }); return true; }
        const u = v.em_uso[carrinho.numero];
        if (u) { json(res, 409, { ok: false, em_uso: Object.assign({}, u, { empresa: v.nome }), erro: 'o carrinho ' + carrinho.numero + ' está numa lista aberta da ' + v.nome + ' (de ' + (u.quem || '—') + ') — feche ela ou escolha outro carrinho' }); return true; }
      }
      const comAviso = (r) => (r && r.ok && fh.aviso_volumes ? Object.assign({}, r, { aviso_volumes: fh.aviso_volumes }) : r);   /* (22/12: os volumes que não leram) */
      const ra = vendasReativadas(); if (!ra.ok) { json(res, 503, { ok: false, erro: ra.erro + ' — nada foi criado, tente de novo' }); return true; }
      return responder(res, comAviso(listas().criarLista({ pedidos: fh.pedidos, presasFora, semVolumes: !!fh.aviso_volumes,
        mkt: fh.filtro, pendentes: fh.pendentes, partes: body.partes == null || body.partes === '' ? undefined : body.partes, quem, agora: agora(),
        carrinho: carrinho ? { numero: carrinho.numero, caixas: carrinho.caixas, medidas: carrinho.medidas, ruas: carrinho.ruas } : undefined })));   /* (09/12: a medida de cada lugar — o pedido vai num em que cabe, lib/galpao-onda; e as ruas em que ele entra) */
    }
    /* (09/12, o 3º passo das ONDAS, 3ª parte) A ONDA: os carrinhos livres, sozinhos (o dono: "Se tem carrinho cadastrado no sistema e
       tá disponível, pode usar") — o da vizinha conferido aqui, junto do criar (nada roda no meio) */
    if (method === 'POST' && p === prefixo + '/separar-onda') {
      const cf = configuracoes();
      if (!cf.ok) { json(res, 500, { ok: false, erro: cf.erro + ' — nada foi criado' }); return true; }
      if (!cf.config.carrinho) { json(res, 409, { ok: false, desligado: true, erro: 'o 🛒 carrinho de picking está desligado nas ⚙️ Configurações do WMS — crie a lista sem carrinho' }); return true; }
      const c = CAR.listar();
      if (!c.ok) { json(res, 500, { ok: false, erro: c.erro }); return true; }
      const fh = await filaDeHoje(body);
      if (!fh) { json(res, 500, { ok: false, erro: 'não consegui montar os pedidos da separação' }); return true; }
      const v = carrinhosDaVizinha();
      if (!v.ok) { json(res, 409, { ok: false, erro: 'não deu pra conferir os carrinhos em uso na ' + v.nome + ' (' + v.erro + ') — nada foi criado' }); return true; }
      const presasFora = {}; for (const n of Object.keys(v.presas || {})) presasFora[n] = v.presas[n].map((x) => x.caixa);   /* (item 4: as travadas da vizinha) */
      const r = listas().criarOnda({ pedidos: fh.pedidos, mkt: fh.filtro, pendentes: fh.pendentes, quem, agora: agora(), semVolumes: !!fh.aviso_volumes, carrinhos: c.carrinhos, emUsoFora: Object.keys(v.em_uso || {}), presasFora });
      if (r.ok) { r.listas = r.listas.map(leve); if (r.fora) r.fora = leve(r.fora); }   /* (cada estoquista abre a do carrinho dele) */
      if (r.ok && fh.aviso_volumes) r.aviso_volumes = fh.aviso_volumes;   /* (22/12: os volumes dos produtos que não leram) */
      return responder(res, r);
    }
    /* (Codex, revisão de 11/12 — item 4) 🔓 liberar as caixas travadas do carrinho: as desta empresa e as da vizinha (as caixas são do galpão) */
    if (method === 'POST' && p === prefixo + '/separar-caixas-liberar') {
      const caixas = body.caixas == null ? undefined : body.caixas;
      const confirmadas = body.confirmadas == null ? undefined : body.confirmadas;   /* (3º acerto: só o que a pessoa viu na confirmação) */
      const meu = listas().liberarCaixas({ numero: body.numero, caixas, confirmadas, pendentes: pendentesAgora(), quem, agora: agora() });
      if (!meu.ok) return responder(res, meu);
      const v = vizinhaDoGalpao();
      let dela = { ok: true, liberou: [] };
      if (v && v.separacao && typeof v.separacao.liberarCaixas === 'function') {
        try { dela = v.separacao.liberarCaixas(Object.assign({ numero: body.numero, quem }, caixas !== undefined ? { caixas } : {}, confirmadas !== undefined ? { confirmadas } : {})); } catch (e) { dela = { ok: false, erro: String((e && e.message) || e) }; }
      }
      const liberou = meu.liberou.concat(dela && dela.ok ? dela.liberou.map((x) => Object.assign({}, x, { empresa: v.nome })) : []);
      if (!dela || !dela.ok) { json(res, 409, { ok: false, liberou, erro: 'não deu pra liberar as caixas da ' + ((v && v.nome) || 'empresa vizinha') + ' (' + ((dela && dela.erro) || 'não respondeu') + ')' + (liberou.length ? ' — as desta empresa foram liberadas' : '') }); return true; }
      json(res, 200, { ok: true, liberou });
      return true;
    }
    if (method === 'POST' && p === prefixo + '/separar-bipar') return bipar(res, quem, body);
    if (method === 'POST' && p === prefixo + '/separar-caixa') return fecharCaixa(res, quem, body);
    if (method === 'POST' && p === prefixo + '/separar-contar') return contar(res, quem, body);
    if (method === 'POST' && p === prefixo + '/separar-nao-tem') {
      const ps = posicao(body.endereco);
      if (ps.erro) { json(res, ps.st, { ok: false, erro: ps.erro }); return true; }
      return responder(res, listas().naoTem({ id: String(body.id || ''), endereco: ps.codigo, sku: body.sku, quem, agora: agora() }));
    }
    if (method === 'POST' && p === prefixo + '/separar-parte') return responder(res, listas().pegarParte({ id: String(body.id || ''), parte: body.parte, forcar: body.forcar === true, quem, agora: agora() }));
    if (method === 'POST' && p === prefixo + '/separar-cancelar') return responder(res, listas().cancelar({ id: String(body.id || ''), quem, agora: agora() }));
    if (method === 'POST' && p === prefixo + '/separar-encerrar') return responder(res, listas().encerrar({ id: String(body.id || ''), quem, agora: agora() }));
    /* (08/12, passo 7c) a caixa do carrinho bipada depois do produto: as peças vão pra caixa do pedido (lib/galpao-separacao › colocar) */
    if (method === 'POST' && p === prefixo + '/separar-colocar') return responder(res, listas().colocar({ id: String(body.id || ''), sku: body.sku, caixa: body.caixa, envio: body.envio, mostrou: body.mostrou,
      fora: body.fora === true, pedido: body.pedido, quem, agora: agora() }));   /* (12/12, o "não coube": o pedido fora da caixa — `fora` + `pedido`) */
    /* (12/12, o "NÃO COUBE" — Codex, revisão de 11/12: "Apresentar a capacidade como estimativa e oferecer ao estoquista a opção 'não
       coube' com replanejamento") o pedido vai pra outra caixa livre do carrinho, ou fica fora da caixa (lib/galpao-separacao ›
       caixasLivres, trocarCaixa). Livre: nem desta lista, nem travada esperando a embalagem — aqui (a fila do checkout de agora) e na
       vizinha (as caixas são do galpão). A vizinha que não responde não vira "nenhuma travada": nada muda */
    if ((method === 'GET' && p === prefixo + '/separar-caixas-livres') || (method === 'POST' && p === prefixo + '/separar-trocar-caixa')) {
      const v = carrinhosDaVizinha();
      if (!v.ok) { json(res, 409, { ok: false, erro: 'não deu pra conferir as caixas travadas na ' + v.nome + ' (' + v.erro + ') — nada mudou' }); return true; }
      const presasFora = {}; for (const n of Object.keys(v.presas || {})) presasFora[n] = v.presas[n].map((x) => x.caixa);
      if (method === 'POST') {
        const r = listas().trocarCaixa({ id: String(body.id || ''), pedido: body.pedido, de: body.de, para: body.para, fora: body.fora === true, sku: body.sku, envio: body.envio,
          pendentes: pendentesAgora(), presasFora, quem, agora: agora() });
        /* (24/12) o WMS aprende: a medida desse produto não vale mais no carrinho até alguém medir, no checkout (a troca já foi: o registro que não
           grava não a desfaz — fica no log). Na repetição também: a 1ª pode ter trocado sem conseguir anotar */
        if (r.ok) {
          const a = NC.anotar(CACHE_DIR, body.sku, { quem, pedido: r.trocou.numero, caixa: r.trocou.de }, agora());
          if (!a.ok) console.log('[WMS] ↔ o ' + body.sku + ' não coube, mas não ficou anotado: ' + a.erro); else if (a.medir) r.medir = chaveSku(body.sku);
        }
        return responder(res, r);
      }
      /* (a medida de cada caixa, a do cadastro de agora — só pra sugerir a maior) */
      const c = CAR.listar();
      if (!c.ok) { json(res, 500, { ok: false, erro: c.erro }); return true; }
      const medidas = {}; for (const x of c.carrinhos) medidas[x.numero] = Array.isArray(x.medidas) ? x.medidas : [];
      return responder(res, listas().caixasLivres({ id: String(urlObj.searchParams.get('id') || ''), pedido: urlObj.searchParams.get('pedido') || '', pendentes: pendentesAgora(), presasFora, medidas, agora: agora() }));
    }
    /* 07/12 — A TRAVA: o painel pergunta antes de imprimir a etiqueta (o que falta separar); o admin libera com o motivo */
    if (method === 'GET' && p === prefixo + '/separar-do-pedido') {
      const id = String(urlObj.searchParams.get('id') || '').trim(), r = situacaoDoPedido(doCache(id)), cxs = urlObj.searchParams.get('caixas');
      /* (25/12, A011) a caixa do 🛒 carrinho que o painel conferiu ainda é a dele? Senão não imprime */
      if (r.ok && r.pode && cxs !== null) { const cm = caixaConferida({ id, caixas: cxs.split(',').filter(Boolean).slice(0, 20) }, true); if (cm) return responder(res, cm.st === 409 ? Object.assign({}, r, { pode: false, caixa_mudou: true, caixas: cm.caixas, erro: cm.erro }) : cm); }
      return responder(res, r.ok ? r : Object.assign({ st: /inválido/.test(r.erro) ? 400 : 500 }, r));
    }
    if (method === 'POST' && p === prefixo + '/separar-liberar') {
      if (!(typeof ctx.souAdmin === 'function' && ctx.souAdmin(quem) === true)) { json(res, 403, { ok: false, erro: 'só admin libera pedido sem a separação pelo WMS' }); return true; }
      const id = String(body.id || '').trim(), motivo = String(body.motivo == null ? '' : body.motivo).trim().slice(0, 300);
      if (!/^\d{1,20}$/.test(id)) { json(res, 400, { ok: false, erro: 'pedido inválido' }); return true; }
      if (motivo.length < 3) { json(res, 400, { ok: false, erro: 'escreva o motivo de liberar sem a separação pelo WMS' }); return true; }
      const t = trava();
      if (t.erro) { json(res, 500, { ok: false, erro: t.erro }); return true; }
      /* (A012) com a composição de agora (a liberação vale pra ela); a de antes vai pro histórico do pedido (`anteriores`, as 10 últimas).
         (Codex #1444) Sem o cache do pedido a composição não se sabe: não libera (a liberação sem composição valeria pra qualquer uma) */
      const composicao = composicaoDe(lerJson(path.join(CACHE_DIR, id, 'pedido.json'), null));
      if (composicao === null) { json(res, 409, { ok: false, erro: 'não consegui ler o pedido ' + id + ' (o cache dele) — a liberação vale pro que está no pedido; atualize a lista e tente de novo' }); return true; }
      const antes = t.liberados[id];
      const anteriores = antes ? [{ por: antes.por, em: antes.em, motivo: antes.motivo }].concat(Array.isArray(antes.anteriores) ? antes.anteriores : []).slice(0, 10) : [];
      t.liberados[id] = Object.assign({ por: quem, em: new Date(agora()).toISOString(), motivo, composicao }, anteriores.length ? { anteriores } : {});
      try { gravarAtomico(ARQ_TRAVA, JSON.stringify(t)); } catch (e) { json(res, 500, { ok: false, erro: 'não consegui gravar a liberação' }); return true; }
      json(res, 200, { ok: true, liberado: t.liberados[id] });
      return true;
    }
    json(res, 404, { ok: false, erro: 'rota da separação desconhecida' });
    return true;
  };
  /* (08/12, passo 7b) os carrinhos nas listas abertas desta empresa — a vizinha do galpão pergunta (lib/checkout/galpao-vizinha) */
  rotasGalpaoSeparacao.carrinhosEmUso = () => listas().carrinhosEmUso({ pendentes: pendentesAgora() });   /* (item 4: e as caixas travadas — a fila desta empresa) */
  rotasGalpaoSeparacao.liberarCaixas = (o) => listas().liberarCaixas(Object.assign({}, o, { pendentes: pendentesAgora(), agora: agora() }));
  /* a finalização (lib/checkout/rotas-conferido) pergunta: { id, visto_em, full_ml, finalizados, caixas } → null (pode) | { st, … } (não).
     14/12 (revisão do Codex de 14/12, R03: "a caixa do pedido muda em outro aparelho ('não coube' → CAR-1-03) e a tela aberta continua
     aceitando CAR-1-01 (conta 2/2); aberta antes da 1ª peça, aceita até sem CAR. A finalização não diz qual caixa foi conferida") A
     CAIXA DO 🛒 CARRINHO CONFERIDA TEM QUE SER A DE AGORA: o painel manda as caixas que conferiu (`caixas`); as de agora são as que pedem
     o bipe (com peça posta e não liberadas — o mesmo critério do painel, painel-carrinho-caixa.js › caixasAConferir). Faltou alguma:
     409 `caixa_mudou` (com as de agora) — o painel pergunta de novo e pede o bipe. As listas que não leem: 503 (sem a prova, não finaliza) */
  /* 25/12 (auditoria do Codex A011 — "a troca de caixa ainda permite contar e imprimir antes da reconferência") cada conferida vem com a
     VERSÃO dela (`CAR-1-01|<rev>`, lib/galpao-separacao › revDaCaixa); sem a versão (a tela de antes), só vale a caixa que nunca trocou.
     E a pergunta é feita também ANTES de imprimir (/separar-do-pedido com `caixas`) */
  const caixaConferida = (o, antes) => {
    const cx = caixasDoPedido(path.join(CACHE_DIR, 'galpao-separacao.json'), o.id);
    if (!cx.ok) return { st: 503, ok: false, trava_wms: true, caixa_mudou: true, erro: 'não deu pra conferir a caixa do 🛒 carrinho deste pedido (' + cx.erro + ') — ' + (antes ? 'nada foi impresso' : 'o pedido não foi finalizado') };
    const pedem = cx.caixas.filter((c) => c && c.caixa && !c.liberada && Number(c.postos) > 0), agoraCx = pedem.map((c) => c.caixa);
    const conferidas = Array.isArray(o.caixas) ? o.caixas.map(String) : [];
    const falta = pedem.filter((c) => conferidas.indexOf(c.caixa + '|' + c.rev) < 0 && !(/:0$/.test(c.rev) && conferidas.indexOf(c.caixa) >= 0)).map((c) => c.caixa);
    if (!falta.length) return null;
    const nome = (c) => 'caixa ' + String(c).slice(-2) + ' do carrinho ' + String(c).split('-')[1];
    return { st: 409, ok: false, trava_wms: true, caixa_mudou: true, caixas: agoraCx,
      erro: 'confira a caixa do 🛒 carrinho de novo: bipe a ' + falta.map(nome).join(' e a ') + (conferidas.length ? ' (a conferida não é mais a dele — a caixa mudou em outro aparelho)' : '') + (antes ? ' — nada foi impresso' : ' — o pedido não foi finalizado') };
  };
  /* 02/01/2027 — O PEDIDO FINALIZADO SEM SEPARAR (liberado pelo admin, ou de antes da trava): a peça foi embora e ninguém bipou a posição, então a contagem não baixou. O que
     as listas não pegaram pra ele entra na fila de recontar (lib/galpao-trocados › anotarSaida). Não segura nada: o que falhar fica no log → { ok, saiu: [{ sku, qtd }] } */
  rotasGalpaoSeparacao.aposFinalizar = (o) => {
    if (!o.snap || o.snap.full_ml) return { ok: true, saiu: [] };
    /* (Codex #2824: cada caixa do produto em 2+ volumes — a que entrou no pedido depois da lista também) */
    const GT = require('../galpao-trocados'), lt = GT.ler(CACHE_DIR, agora());
    const r = saiuSemBaixar(path.join(CACHE_DIR, 'galpao-separacao.json'), o.id, o.finalizados, GVOL.itensComCaixas(CACHE_DIR, itensDoPedido(o.snap)).itens, (s) => estoque().skuDeHoje(s), lt.levou);
    if (!r.ok) return r;
    const soCaixa = (sku) => { const e = estoque().ondeEsta(sku), l = e.ok ? e.locais.filter((y) => { try { return ehDefeito(y.endereco) !== true; } catch (x) { return true; } }) : []; return l.length > 0 && l.every((y) => y.master === true && !(y.soltas > 0)); };
    const saiu = r.itens.map((x) => { const sku = estoque().skuDeHoje(x.sku); return Object.assign({}, x, { sku, caixa: x.qtd > 0 && soCaixa(sku) }); });
    const a = GT.anotarSaida(CACHE_DIR, { skus: saiu, pedido: o.snap.numero || o.id, id: o.id, em: agora() });
    return a.ok ? { ok: true, saiu: saiu.filter((x) => x.qtd > 0) } : a;
  };
  rotasGalpaoSeparacao.pedidosNaFila = pendentesAgora;   /* (01/01/2027: o 🚚 A guardar, pra saber quem saiu da fila) */
  rotasGalpaoSeparacao.travaDaFinalizacao = (o) => {
    const r = situacaoDoPedido(o);
    if (!r.ok) return { st: 503, ok: false, trava_wms: true, erro: r.erro + ' — o pedido não foi finalizado' };
    if (r.pode) return caixaConferida(o);
    return { st: 409, ok: false, trava_wms: true, sem_lista: !!r.sem_lista, falta: r.falta,
      erro: r.sem_lista ? 'este pedido não foi separado pelo WMS (não está em nenhuma lista de separação) — separe pelo 📍 Pela posição'
        : 'falta separar pelo WMS: ' + r.falta.map((x) => x.sku + ' (' + x.pego + ' de ' + x.precisa + ')').join(', ') +
          (r.falta.some((x) => x.na_mao) ? ' — tem peça na mão esperando a caixa do 🛒 carrinho' : '') +   /* (25/12, A010) */
          (r.falta.some((x) => x.mudou) ? ' — o pedido mudou depois da lista: crie uma lista nova no 📍 Pela posição (a diferença entra nela)' : '') };
  };
  return rotasGalpaoSeparacao;
}

module.exports = { criar };
