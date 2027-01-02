'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-galpao-entradas.js — AS ROTAS DO 🚚 A GUARDAR (07/12/2026 — passo 4 do WMS, docs/NORTE-WMS.md: "tudo que
   entra, entra numa posição"). As notas de ENTRADA do Bling desta empresa (lib/galpao-entradas) com os produtos de cada uma e
   ONDE cada produto já está no WMS (a contagem desta empresa — quem procura espaço pra guardar vê onde já tem o mesmo
   produto). (v119) E o 📥 GUARDAR: o estoquista bipa a posição e diz quantas peças de um produto da nota pôs ali — a posição
   soma (lib/galpao-estoque › guardar: uma contagem dela, com a foto do Bling e a localização no Bling quando a posição é nova)
   e a nota conta o que já foi guardado (lib/galpao-entradas); a nota que "não vem pro galpão" sai da lista.

   Rotas (todas com a sessão do checkout):
     GET  <prefixo>/guardar         a tela (lib/checkout/painel/guardar), com a marca da empresa
     GET  <prefixo>/guardar-notas   { ok, notas:[{ id, numero, serie, data_emissao, tipo, cfops, itens:[{ codigo, descricao,
                                    quantidade, unidade, gtin, cfop, img, onde:[{ endereco, qtd }] | null }] }], atualizado_em,
                                    nao_lidas:[{ id, numero, data_emissao, motivo }], atualizando, leitura, planta_erro? } — as
                                    notas guardadas no arquivo, a mais nova primeiro (`nao_lidas`: as que o Bling não deixou ler).
                                    Passados ATUALIZAR_MS da última rodada (PROXIMA_MS quando ficou nota pra próxima ou a última
                                    não veio inteira — "não sei" tenta logo de novo), o pedido DISPARA a leitura do Bling por trás
                                    (não espera: `atualizando: true` e a tela pergunta de novo) — uma rodada por vez, até LEITURAS
                                    detalhes de nota por rodada. `atualizado_em`: a última lista que veio INTEIRA (null: nenhuma
                                    ainda); `leitura` (Codex #1179): como foi a última rodada — { em, inteira, problema?,
                                    ficaram_pra_proxima, mais } (`mais`: vem outra rodada; a tela pergunta de novo). `onde`: as posições do produto
                                    na contagem desta empresa, fora a área de defeito; a planta que não lê não diz o que é
                                    defeito: `onde` null e `planta_erro` (nunca "não está no WMS" no escuro). (v119) Cada nota com
                                    `completa` (tudo guardado) e `fora` ({ quem, em }: não vem pro galpão); cada item com `guardado`
                                    e `guardas` [{ endereco, qtd, quem, em, defeito? }]. (13/12) O item cujo CFOP é de devolução de
                                    venda vem com `devolucao: true` (o dele — a nota mista vale item por item) e o guardado que
                                    está numa posição de área de defeito, com `defeito: true` (sem a planta, sem a marca).
     POST <prefixo>/guardar-posicao { nota, item, codigo, qtd, envio, visto?, tirar?, defeito?, motivo?, sugeridas? } → { ok, repetido?, endereco, guardado, falta,
                                    na_posicao, bling } — v119: `qtd` peças do item `item` (o índice dele na nota) foram postas na
                                    posição da etiqueta `codigo`. Confere, nesta ordem: a planta; a nota (na lista, e não "fora");
                                    o item (com código e quantidade); a REPETIÇÃO (o mesmo `envio` já registrado na nota: responde o
                                    de antes sem tocar na posição); a quantidade (no máximo o que falta guardar); a posição
                                    (cadastrada, na planta, fora da área de defeito — menos a DEVOLUÇÃO com defeito, abaixo); quem
                                    está contando nela (`ocupada`, como na
                                    separação: só com `tirar` — as mesmas pessoas que a tela mostrou). Aí a posição soma e a nota
                                    registra; a nota que não gravou responde 500 com `na_posicao: true` (mandado de novo com o
                                    mesmo envio, a posição não soma duas vezes — lib/galpao-estoque guarda o envio até a nota
                                    confirmar). (v122) A nota "não vem pro galpão" responde com `fora: true`: como a planta que
                                    não lê (`planta`) e a nota fora da lista (404), vem ANTES de conferir a repetição — a tela não
                                    toma por decisão sobre o envio. `bling`: a localização no Bling (só quando a posição era nova pro produto).
                                    (Codex #1180) A posição que somou e a nota que não gravou fica PENDENTE na contagem
                                    (lib/galpao-estoque › entradasPendentes): todo pedido daqui (o GET das notas também) registra
                                    as pendentes na nota antes de qualquer outra coisa — o que falta guardar nunca deixa de contar
                                    peça que já está na posição; a que ainda não registrou conta como guardada pro que falta.
                                    25/12 (auditoria do Codex A002) — O QUE A TELA VIU: `visto` = quantas peças deste item a tela
                                    mostrava como guardadas quando o quadro abriu. Se agora são outras (outro celular, ou outra
                                    pessoa, guardou nesse meio — ou o próprio guardado cuja resposta se perdeu no outro aparelho),
                                    nada é guardado: 409 `mudou: true`, com `guardado`, `falta` e `guardas` (onde, quantas, quem,
                                    quando). A tela pergunta se é a MESMA peça (já está guardada: nada soma) ou OUTRA (manda de
                                    novo com o `visto` de agora). Duas guardas de verdade continuam somando. Sem `visto`: como antes.
                                    13/12 — A DEVOLUÇÃO QUE VOLTOU COM DEFEITO (revisão do Codex de 13/12, 2.1): a área de defeito
                                    recusava TODA nota, e a peça devolvida com defeito só tinha a posição boa pra entrar — de onde
                                    a separação tira pra vender. Agora o item de DEVOLUÇÃO entra na área de defeito quando quem
                                    guarda diz que a peça voltou com defeito (`defeito: true` — a confirmação da tela, que pergunta
                                    ao bipar a posição); sem dizer, 409 (`defeito`), como o que não é devolução — esse continua
                                    recusado sempre. E quem disse "com defeito" não guarda em posição boa (409): a peça com
                                    defeito não entra no estoque bom calada.
                                    17/12 (passo 6g2b2) — O MOTIVO de guardar FORA DA SUGESTÃO do 📥 Guardar: `motivo` (ocupada ·
                                    nao_coube · outro) e `sugeridas` (as que a tela mostrava, até 3) viram o texto da linha da entrada
                                    no 🕘 Histórico ("fora da sugestão (A-01-02-01): estava ocupada"); o que não é desses, 400 —
                                    conferido depois da repetição (o mesmo envio responde o de antes, com o motivo da 1ª vez).
     GET  <prefixo>/guardar-origem?nota=ID → { ok, origens:[{ marketplace, pedido, pedido_bling, nf_venda, nf_venda_serie, cliente }] }
                                    — 21/12: de onde veio a NF de DEVOLUÇÃO (o serviço de Devoluções responde, pela triagem que a
                                    gerou — lib/galpao-origem-devolucao). 404 a nota fora da lista; 409 a que não é devolução; 503
                                    sem as variáveis; 502 o Devoluções que não respondeu (nunca "sem origem" no escuro).
     GET  <prefixo>/guardar-no-caminho?ruas=A,C → { ok, itens:[{ nota, numero, i, sku, nome, img, pecas, falta, posicao }], sem_resposta?, atualizando? } —
                                    24/12, AS 2 VIAS: o que está a guardar e cabe levar junto na lista de separação que passa por essas ruas
                                    (lib/galpao-no-caminho). Só leitura: quem guarda é o 📥 Guardar de sempre.
     31/12 — VOLTOU OUTRO PRODUTO: o item da nota de devolução em que a triagem disse que veio o Y no lugar do X sai como Y (`trocado`:
                                    o que a nota diz e não veio; `nao_veio`: a linha da nota que não chegou — lib/galpao-devolucao-trocada).
                                    O /guardar-posicao recebe também o `sku` que a tela mostrava: se a linha já é outro produto, 409.
     POST <prefixo>/guardar-fora    { nota, voltar? } → { ok, fora } — v119: a nota "não vem pro galpão" (sai da lista; `voltar`:
                                    volta)
     POST <prefixo>/guardar-recibo  { nota, item, envio } → { ok, achou } — 14/12 (revisão do Codex de 14/12, R01): a tela RECEBEU a
                                    resposta do guardado `envio` (a do ✓, ou a do "já tinha ido"). Até isso, o guardado fica
                                    `sem_recibo` (lib/galpao-entradas › o RECIBO) e o GET das notas passa a QUEM GUARDOU, em cada
                                    item, os dela (`sem_recibo`: [{ envio, endereco, qtd, defeito? }]) — a tela volta neles como na
                                    tentativa sem resposta do navegador: com o armazenamento cheio, recarregada ou noutro celular,
                                    a repetição sai com o MESMO envio e não soma de novo. De outra pessoa, nunca.
     POST <prefixo>/guardar-atualizar → { ok, leu, recente?, problema?, faltam_ler?, atualizado_em } — 22/12, 🔄 ATUALIZAR AGORA (o dono: "teria como
                                    criar um botão de Atualizar Agora, ao invés de esperar … pra refletir os pedidos q tiveram triagem->
                                    NF devolução emitida … caso quisesse guardar na hora alguma coisa q foi triada"). Lê o Bling JÁ, sem
                                    esperar os 10 min, e ESPERA a rodada (até ESPERA_AGORA_MS) pra tela mostrar a lista nova de uma vez.
                                    `leu: true` = a rodada terminou, a lista veio inteira e NENHUMA nota ficou pra próxima rodada
                                    (`faltam_ler`: quantas ficaram — a rodada lê até LEITURAS notas novas); `problema`: ela terminou e não deu certo
                                    (nunca "atualizado" no escuro); nem um nem outro = ainda lendo (a tela pergunta de novo, como
                                    sempre). A cota do Bling é da conta: no máximo uma rodada a cada AGORA_MS — pedido antes disso não
                                    vai ao Bling e responde `recente: true` com a hora da última (a lista já é a de segundos atrás;
                                    se essa última não deu certo, o `problema` dela vem junto).
     01/01/2027 — A VENDA CANCELADA DEPOIS DE SEPARADA (lib/galpao-venda-cancelada) vem na mesma lista (`tipo: 'cancelada'`, `venda`: { pedido, como, nao_saiu, apagada,
                                    marketplace }) e se guarda pela mesma rota. Não tem triagem: quem guarda diz se a peça voltou com defeito (a área de defeito aceita).
                                    Cada item traz `de` (de onde saiu) e, na posição contada de novo depois de a peça sair, `recontada` (a hora): ela pode já ter voltado.
   Erro: { ok:false, erro } — 400 (o pedido), 401 (sem sessão), 404 (a nota não está na lista), 409 (a planta, a nota "fora", já
   guardado, área de defeito, a peça com defeito fora dela, a posição com outra pessoa — `ocupada` —, a contagem travada pela
   aprovação), 500 (os arquivos).
   ═══════════════════════════════════════════════════════════════════════════════ */
const path = require('path');
const G = require('../galpao-enderecos');
const Pres = require('../galpao-presenca');
const { criar: criarEntradas, ehDevolucao } = require('../galpao-entradas');
const Palete = require('../galpao-palete');   /* (15/12, passo 6a: como montar o palete com as caixas de cada produto da nota) */
const GCAT = require('../galpao-catalogo');   /* (16/12: a medida da embalagem de uma peça — o produto sem caixa mãe) */
const { criar: criarEstoque, chaveSku } = require('../galpao-estoque');
const ENVIO_RE = /^[A-Za-z0-9_-]{8,64}$/;   /* (v119) o código do envio da tela — o mesmo de lib/galpao-estoque */
/* (17/12, 6g2b2) o porquê de guardar fora da sugestão (o toque da tela) e o código de uma posição sugerida (A-01-02-01) */
const MOTIVOS = { ocupada: 'estava ocupada', nao_coube: 'não coube', outro: 'outro motivo' };
const POSICAO_RE = /^[A-Z0-9]{1,4}(-[A-Z0-9]{1,4}){1,5}$/;

const ATUALIZAR_MS = 10 * 60 * 1000;   /* a lista do Bling, no máximo a cada 10 min (a nota de entrada chega uma ou duas por dia) */
const PROXIMA_MS = 60 * 1000;          /* ficou nota pra próxima rodada (a 1ª vez, com o mês inteiro): a próxima já em 1 min */
const AGORA_MS = 30 * 1000;            /* (22/12) o 🔄 Atualizar agora: no máximo uma rodada a cada 30 s (a cota do Bling é da conta) */
const ESPERA_AGORA_MS = 25 * 1000;     /* quanto o 🔄 espera a rodada pra responder já com a lista nova (depois disso, a tela pergunta de novo) */
const LEITURAS = 40;                   /* detalhes de nota por rodada */
const PRAZO_MS = 20000;                /* cada ida ao Bling */

function criar(ctx) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'CACHE_DIR', 'blingGet', 'empresaId', 'depoisDaEntrada']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-galpao-entradas: falta ' + n + ' no contexto');
  }
  const { prefixo, json, readBody, validarSessao, CACHE_DIR } = ctx;
  /* 22/12 — quem é admin (a regra da aprovação — ctx.souAdmin); sem a peça, ninguém */
  const souAdmin = (nome) => typeof ctx.souAdmin === 'function' && ctx.souAdmin(nome) === true;
  const EU = String(ctx.empresaId || '');
  const agora = ctx.agora || (() => Date.now());
  const esperaAgora = Number.isFinite(ctx.esperaAgoraMs) && ctx.esperaAgoraMs >= 0 ? ctx.esperaAgoraMs : ESPERA_AGORA_MS;   /* (só os testes mudam) */
  const ehDefeito = typeof ctx.ehDefeito === 'function' ? ctx.ehDefeito : require('../galpao-planta').ehDefeito;
  /* 23/12 (6g4d — D22) a posição é EMBAIXO (true), NO ALTO (false) ou não se sabe (sem a 📏 dela, ou o mapa não leu → null) — a peça solta
     junto das caixas fechadas só fica embaixo. 01/01/2027 (GW07): a mesma conta do ➡️ Mover, por onde a mão alcança (lib/galpao-esforco ›
     pegaSemSubir): o 2º nível baixo do porta-palete também vale ("no piso ou 1 nível acima é tranquilo") */
  const embaixoDe = typeof ctx.embaixoDe === 'function' ? ctx.embaixoDe : (codigo) => {
    const GESF = require('../galpao-esforco');
    return GESF.pegaSemSubir(GESF.doGalpao().posicoes[codigo]);
  };
  /* (a regra da separação — rotas-galpao-separacao: a planta mudada que não lê volta à do código, sem as áreas de defeito
     marcadas, e o ehDefeito dela responde "não é defeito", calado) */
  const erroDaPlanta = () => {
    try { return (typeof ctx.erroDaPlanta === 'function' ? ctx.erroDaPlanta() : require('../galpao-planta').ajustesInfo().erro) || null; }
    catch (e) { return String((e && e.message) || e); }
  };
  /* (v119 — a regra da separação) a posição que saiu da planta não recebe peça; a planta mudada que não lê não recusa (nunca no
     escuro); ctx.posicaoNaPlanta só nos testes → null | o erro */
  const posicaoNaPlanta = typeof ctx.posicaoNaPlanta === 'function' ? ctx.posicaoNaPlanta : require('../galpao-planta').posicaoNaPlanta;
  const foraDaPlanta = (cod) => {
    if (erroDaPlanta()) return null;
    let r = null;
    try { r = posicaoNaPlanta(cod); } catch (e) { r = null; }
    return r && r.existe === false ? r.erro + (r.certo ? ' (a etiqueta do ' + cod + ' saiu de uso: use a ' + r.certo + ')' : '') : null;
  };
  /* a etiqueta bipada → o código da posição no cadastro | { erro, st } (o cadastro que não lê é do servidor) */
  function posicao(cod) {
    const b = G.buscar(cod);
    if (!b.ok) return { erro: b.erro, st: /inválido/.test(b.erro) ? 400 : 500 };
    if (!b.endereco) return { erro: (b.codigo || cod) + ' não está cadastrado', st: 400 };
    return { codigo: b.endereco.codigo };
  }
  /* quem guarda confirmou tirar da posição as MESMAS pessoas que a tela mostrou (a mesma posição, pessoa e empresa) */
  const confirmouTirar = (oc, body) => {
    const conf = Array.isArray(body.tirar) ? body.tirar : [];
    return oc.every((x) => conf.some((c) => c && String(c.codigo || '').toUpperCase() === x.codigo && String(c.quem || '').trim().toLowerCase() === x.quem.toLowerCase() && String(c.empresa || '') === x.empresa));
  };
  /* abertos na 1ª requisição (montar a rota não mexe em disco) */
  let _entradas = null, _estoque = null;
  const VC = require('../galpao-venda-cancelada');
  let _vendas = null;
  const vendas = () => _vendas || (_vendas = VC.criar({ arquivo: path.join(CACHE_DIR, VC.ARQ), separacao: path.join(CACHE_DIR, 'galpao-separacao.json'), agora }));
  const entradas = () => _entradas || (_entradas = criarEntradas({ arquivo: path.join(CACHE_DIR, 'galpao-entradas.json'), agora, vendas: vendas(), kits: kitsGuardados }));
  /* 02/01/2027 — a composição dos kits (lib/galpao-kits): a nota e a triagem com o SKU do kit valem os produtos dele. Não leu: nada se abre */
  const GK = require('../galpao-kits'), NK = require('../galpao-nota-kit');
  const kitsGuardados = () => { const r = GK.lerArquivo(CACHE_DIR); return r.ok ? r.dados : null; };
  /* já entrou peça desta venda — contando a que já está na posição e a nota ainda não registrou? Sem saber, sim: a separação de antes é que não pode valer (lib/galpao-venda-cancelada › reativar) */
  const comPecaOuPendente = (id) => { const p = estoque().entradasPendentes(); return !p.ok || p.pendentes.some((x) => x.nota === id) || entradas().comPeca(id); };
  const reativar = () => (typeof ctx.filaDoCheckout === 'function' ? vendas().reativar(ctx.filaDoCheckout(), comPecaOuPendente, (id) => entradas().aGuardar(id), (id) => entradas().itensDaNota(id)) : { ok: true });
  /* a rodada das vendas canceladas, depois da das notas: quem está na fila (ctx.filaDoCheckout), quem o checkout finalizou, e o que as telas dos cancelados já sabem. O
     arquivo que não existe é vazio; o que não lê é "não sei" (null) — dos finalizados isso para a rodada, dos outros dois só tira a pista */
  async function rodadaDasVendas() {
    if (typeof ctx.filaDoCheckout !== 'function' || !ctx.CONFERIDOS_FILE) return null;
    const le = (arq) => { try { const j = JSON.parse(require('fs').readFileSync(arq, 'utf8')); return j && typeof j === 'object' && !Array.isArray(j) ? j : null; } catch (e) { return e && e.code === 'ENOENT' ? {} : null; } };
    const l = entradas().lista(); if (!l.ok) return l;
    const vg = le(path.join(CACHE_DIR, 'cancelados-bling-nf.json')), tr = le(path.join(CACHE_DIR, 'cancelados-tratados.json'));
    return vendas().rodada({ ler, fila: ctx.filaDoCheckout(), conferidos: le(ctx.CONFERIDOS_FILE), vigia: vg && vg.pedidos, tratados: tr && (tr.pedidos || tr), guardados: comPecaOuPendente, aGuardar: (id) => entradas().aGuardar(id), itensDaNota: (id) => entradas().itensDaNota(id),
      cancelamentos: async () => { const s = await (ctx.garantirSitCancel || ((bg) => require('./situacoes-cancelamento').garantirSitCancel(bg, EU)))(ler); return (s && s.ids) || []; },
      hoje: (s) => estoque().skuDeHoje(s), notas: l.notas.filter((n) => !n.venda && !(n.fora && !n.fora.auto) && n.itens.some((it) => ehDevolucao(it.cfop))).map((n) => n.id), origem: (nota) => origem().origemDe({ empresa: EU, nota }) });
  }
  /* (21/12) quem pergunta ao Devoluções de onde veio a NF de devolução — ctx.origemDaDevolucao só nos testes */
  let _origem = null;
  const origem = () => _origem || (_origem = ctx.origemDaDevolucao || require('../galpao-origem-devolucao').criar({ url: process.env.DEVOLUCOES_URL, chave: process.env.DEVOLUCOES_KEY }));
  /* (22/12, A001) quem pergunta ao Devoluções o que a TRIAGEM decidiu da nota (boas × com defeito) — ctx.triagemDaDevolucao só nos testes */
  let _triagem = null, _avisouSemTriagem = false;
  function triagem() {
    if (_triagem) return _triagem;
    const t = ctx.triagemDaDevolucao || require('../galpao-triagem-devolucao').criar({ url: process.env.DEVOLUCOES_URL, chave: process.env.DEVOLUCOES_KEY }); _triagem = { triagemDe: async (q) => NK.triagem(await t.triagemDe(q), kitsGuardados()) };
    if (typeof t.triagensDe === 'function') _triagem.triagensDe = async (q) => { const r = await t.triagensDe(q), ks = kitsGuardados(); return r && r.triagens && typeof r.triagens === 'object' ? Object.assign({}, r, { triagens: Object.fromEntries(Object.entries(r.triagens).map(([k, x]) => [k, NK.triagem(x, ks)])) }) : r; };
    return _triagem;
  }
  const estoque = () => _estoque || (_estoque = criarEstoque({ arquivo: path.join(CACHE_DIR, 'galpao-estoque.json') }));
  const _fotos = typeof ctx.lerIndiceEan === 'function' ? require('./galpao-foto-indice').criar({ lerIndice: ctx.lerIndiceEan, agora }) : null;
  const fotoDe = (sku) => { try { return (_fotos && _fotos.fotoDe(sku)) || null; } catch (e) { return null; } };
  const eanDe = (sku) => { try { return (_fotos && _fotos.eanDe(sku)) || null; } catch (e) { return null; } };   /* (31/12: o produto que veio trocado não tem o EAN na nota) */

  /* uma ida ao Bling com prazo: passou dele, `prazo: true` (a rodada para ali — lib/galpao-entradas) e o pedido é CANCELADO de
     verdade (Codex #1179: só largar a espera deixava a conexão pendurada — a rodada seguinte abria outra por cima; o blingGet
     de lib/checkout/base-funcoes leva o `signal` até o fetch) */
  const ler = (caminho) => new Promise((res) => {
    const ac = new AbortController();
    const tm = setTimeout(() => { ac.abort(); res({ ok: false, status: 0, data: null, prazo: true }); }, Number(ctx.prazoMs) || PRAZO_MS);
    Promise.resolve().then(() => ctx.blingGet(caminho, undefined, ac.signal)).then((r) => { clearTimeout(tm); res(r); }, () => { clearTimeout(tm); res({ ok: false, status: 0, data: null }); });
  });
  /* A RODADA: uma por vez; a última diz quando pode a próxima — logo (PROXIMA_MS) quando ficou nota pra próxima ou ela não veio
     inteira (o 429, o prazo, o arquivo que não gravou: "não sei" tenta de novo logo, não daqui a 10 min) */
  let rodando = null, ultimaEm = null, ultimo = null;
  /* o problema da rodada (o resumo dela, desta vez do servidor; ou o `ultima` do arquivo, depois de reiniciar) | null */
  /* (Codex #1179) o detalhe que não veio (e fica pendente: lib/galpao-entradas) também é problema — e pergunta de novo logo */
  const problemaDe = (u) => (!u ? null : u.ok === false ? (u.erro || 'a leitura do Bling não deu certo') : u.lista_incompleta || (u.parou_no_prazo ? 'o Bling passou do prazo' : null) ||
    u.detalhe_incompleto || (u.inteira === false ? 'a lista do Bling não veio inteira' : null));
  const deNovoLogo = (u) => !!(u && (problemaDe(u) || u.ficaram_pra_proxima > 0 || u.trocas_sem_resposta > 0));   /* (31/12: o Devoluções não disse se veio outro produto — pergunta de novo logo) */
  /* (31/12) o que a triagem recebeu de cada nota de devolução — pra lista mostrar o produto que VOLTOU, não o da nota (lib/galpao-entradas) */
  const presas = () => { const p = estoque().entradasPendentes(); return p.ok ? p.pendentes.map((x) => x.nota) : null; };   /* (Codex #2651) a peça que já está na posição e a nota não registrou: essa nota não troca de produto */
  const trocas = (ids) => { const td = triagem(); return typeof td.triagensDe === 'function' ? td.triagensDe({ empresa: EU, notas: ids }) : { ok: false, sem_config: true }; };
  /* ═══ 31/12 — A SUGESTÃO OBEDECE A TRIAGEM (o dono, com os cards de defeito sugerindo posição de venda: "as devoluções q a gte coloca pro
     depósito DEFEITOS, não tão refletindo no A GUARDAR … manda guardar em qqer lugar do galpão" · "item por item, o roteiro tb, nada pode
     vazar deixar guardar produto DEFEITO em lugar de estoque BOM" · "tem q fazer uma cor diferente pro card quando for defeito").
     Só o bipe (guardarDentro) e o no-caminho perguntavam à triagem; o 📍 Onde guardar, o roteiro e a dica do 📥 Guardar pediam posição
     pro que FALTA do item, sem saber quantas peças a triagem aprovou. Agora cada item de devolução da LISTA sai com o `tri` dele:
       { boa, defeito, sobra }  das peças que faltam: quantas podem ir pra posição boa, quantas só pra área de defeito e quantas a
                                triagem não recebeu (a MESMA regra do bipe: lib/galpao-triagem-devolucao › conferirGuarda, sem ser admin);
       { sem_triagem: true }    a nota (ou este produto) não passou pela triagem: posição boa só pelo admin;
       { sabe: false }          o Devoluções não respondeu agora — nunca "boa" no escuro.
     Sem as variáveis do Devoluções, nada (como antes). A resposta boa vale TRI_LISTA_MS (a tela pede a lista de novo a cada pouco) e a
     lista espera no máximo TRI_ESPERA_MS por ela: o Devoluções lento não segura a tela — a lista sai com `sabe: false` e a próxima traz ═══ */
  const TRI_LISTA_MS = 20000, TRI_ESPERA_MS = Number(ctx.triEsperaMs) > 0 ? Number(ctx.triEsperaMs) : 2500;
  let _triLista = null, _triPedindo = null;   /* { em, chave, r } a última resposta boa · { chave, p } o pedido no ar */
  async function triagensDaLista(ids) {
    if (!ids.length) return { ok: true, triagens: {} };
    const chave = ids.slice().sort().join(','), t = agora();
    if (_triLista && _triLista.chave === chave && t - _triLista.em < TRI_LISTA_MS && t >= _triLista.em) return _triLista.r;
    if (!_triPedindo || _triPedindo.chave !== chave) {
      const meu = { chave, p: null };
      meu.p = Promise.resolve().then(() => { const td = triagem(); return typeof td.triagensDe === 'function' ? td.triagensDe({ empresa: EU, notas: ids, pra: 'lista' }) : { ok: false, sem_config: true }; }).catch(() => null).then((r) => {
        if (_triPedindo === meu) _triPedindo = null;
        if (r && r.ok === true && r.triagens && typeof r.triagens === 'object') _triLista = { em: agora(), chave, r };
        return r;
      });
      _triPedindo = meu;
    }
    let tm = null;
    const r = await Promise.race([_triPedindo.p, new Promise((ok) => { tm = setTimeout(() => ok(undefined), TRI_ESPERA_MS); })]);
    clearTimeout(tm);
    return r || { ok: false, erro: 'o Devoluções não respondeu a tempo' };
  }
  /* 02/01/2027 — A TRIAGEM DA NOTA, e o que já foi guardado que gasta ela. A nota que divide a venda com outra NF, com peça já guardada pela venda (`triagem_com` — lib/galpao-entradas ›
     pares): as triagens somam, e contam as peças guardadas por todas. Uma delas sem resposta é "não sei"; a própria sem triagem segue sem triagem */
  async function triagemDaNota(n, fresca) {
    const q = (id) => triagem().triagemDe(Object.assign({ empresa: EU, nota: String(id) }, fresca ? { fresca: true } : {})), t = await q(n.id); if (!n.triagem_com || !t || !t.ok || !t.triada) return t;
    let itens = t.itens; for (const id of n.triagem_com) { const u = await q(id); if (!u || !u.ok) return u; if (u.triada) itens = itens.concat(u.itens); }
    return Object.assign({}, t, { itens });
  }
  /* → [{ endereco, qtd }] do produto `k`. `pend`: o que já está na posição e a nota ainda não registrou (guardarDentro) */
  function jaGuardadas(n, todas, k, pend) {
    const ids = [String(n.id)].concat(n.triagem_com || []), l = [].concat((n.pela_venda && n.pela_venda[k]) || []);
    for (const m of todas) if (ids.includes(String(m.id))) for (const it of m.itens) if (it && ehDevolucao(it.cfop) && chaveSku(it.codigo) === k) l.push(...(it.guardas || []));
    for (const x of pend || []) { const m = ids.includes(String(x.nota)) && todas.find((y) => String(y.id) === String(x.nota)), it = m && m.itens[x.item]; if (it && ehDevolucao(it.cfop) && chaveSku(it.codigo) === k) l.push(x); }
    return l;
  }
  /* o `tri` de cada linha de UMA nota (pelo índice) — as linhas do mesmo SKU dividem a mesma franquia da triagem (como no bipe) */
  function triDasLinhas(n, tri, noDef, todas) {
    const TD = require('../galpao-triagem-devolucao'), saida = {}, grupos = new Map();
    n.itens.forEach((it, i) => {
      if (!it || !it.codigo || !(it.quantidade > 0) || it.nao_veio === true || !ehDevolucao(it.cfop)) return;
      const k = chaveSku(it.codigo);
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(i);
    });
    for (const linhas of grupos.values()) {
      const cod = n.itens[linhas[0]].codigo;
      const faltas = linhas.map((i) => Math.max(0, n.itens[i].quantidade - (Number(n.itens[i].guardado) || 0))), falta = faltas.reduce((s, x) => s + x, 0);
      if (!falta) continue;
      if (!tri) { for (const i of linhas) saida[i] = { sabe: false }; continue; }
      const p = tri.triada ? TD.doProduto(tri, cod) : null;
      if (!p) { for (const i of linhas) saida[i] = { sem_triagem: true }; continue; }
      const ja = jaGuardadas(n, todas, chaveSku(cod));   /* (Codex #2817: o que voltou pela venda cancelada gasta a mesma triagem) */
      const soma = (def) => ja.filter((g) => noDef(g.endereco) === def).reduce((t, g) => t + (Number(g.qtd) || 0), 0);
      /* (Codex #2669) pela conta, não peça a peça: a boa primeiro, e a de defeito só leva o que sobra do que a triagem recebeu */
      const cabe = TD.cabemAinda(p, soma(false), soma(true), falta);
      let boas = cabe.boa, defs = cabe.defeito;
      linhas.forEach((i, j) => {
        const boa = Math.min(faltas[j], boas), defeito = Math.min(faltas[j] - boa, defs);
        boas -= boa; defs -= defeito;
        saida[i] = { boa, defeito, sobra: faltas[j] - boa - defeito };
      });
    }
    return saida;
  }
  /* onde fica a área de defeito, pra tela dizer (os prédios inteiros e as posições marcadas uma a uma; até 8) → [código] | null (sem a planta) */
  function areasDeDefeito() {
    if (typeof ctx.areasDeDefeito === 'function') return ctx.areasDeDefeito();
    try {
      const r = [];
      for (const rua of require('../galpao-planta').ruas()) for (const p of [].concat(rua.impar || [], rua.par || [])) {
        if (p.defeito) r.push(p.codigo); else for (const c of p.defeitoPos || []) r.push(c);
      }
      return r.slice(0, 8);
    } catch (e) { return null; }
  }
  /* (22/12) `jaAgora`: o 🔄 Atualizar agora — a espera é só a AGORA_MS */
  function talvezAtualizar(jaAgora) {
    if (rodando) return rodando;
    const t = agora(), espera = jaAgora === true ? AGORA_MS : deNovoLogo(ultimo) ? PROXIMA_MS : ATUALIZAR_MS;
    if (ultimaEm != null && t - ultimaEm < espera && t >= ultimaEm) return null;
    ultimaEm = t;
    rodando = Promise.resolve().then(() => entradas().atualizar({ ler, leituras: LEITURAS, trocas, presas }))
      .catch((e) => ({ ok: false, erro: String((e && e.message) || e).slice(0, 200) }))
      .then(async (r) => {
        let v = null; try { v = await rodadaDasVendas(); } catch (e) { v = { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
        if (v && !v.ok) console.warn('[galpao/guardar ' + EU + '] vendas canceladas a guardar: ' + v.erro);
        ultimo = Object.assign({ em: new Date(t).toISOString() }, r, v && !v.ok ? { vendas_erro: v.erro } : {}); rodando = null; return r;
      });
    return rodando;
  }

  const rotasGalpaoEntradas = async function rotasGalpaoEntradas(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (typeof p !== 'string' || (p !== prefixo + '/guardar' && p.indexOf(prefixo + '/guardar-') !== 0)) return false;
    const sess = validarSessao(req.headers && req.headers['cookie']);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String(sess.nome || sess || '');
    if (method === 'GET' && p === prefixo + '/guardar') {
      let tela;
      try { tela = require('./painel/guardar').renderizar(ctx.marca, { admin: typeof ctx.souAdmin === 'function' && ctx.souAdmin(quem) === true }); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela do a guardar: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }
    if (method === 'GET' && p === prefixo + '/guardar-notas') {
      talvezAtualizar();
      reconciliar();   /* (Codex #1180: a entrada pendente entra na nota — a contagem que não lê responde abaixo) */
      const l = entradas().lista();
      if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      /* onde cada produto já está: a contagem lida UMA vez pra todos (fora a área de defeito) */
      const skus = [...new Set([].concat(...l.notas.map((n) => n.itens.map((it) => it.codigo))).filter(Boolean))];
      const oe = skus.length ? estoque().ondeEstao(skus) : { ok: true, locais: {} };
      if (!oe.ok) { json(res, 500, { ok: false, erro: oe.erro || 'não consegui ler a contagem do galpão' }); return true; }
      /* (15/12, passo 6a) a CAIXA MASTER conhecida de cada produto (a última que a contagem mediu) e como ela monta o palete: quantas
         caixas a nota traz e quantas vão em cada camada (em pé e, se cabe mais, deitada). A contagem que não lê: sem a montagem (a
         lista continua — o "onde já está" acima já respondeu por ela) */
      const cx = skus.length ? estoque().caixasDe(skus) : { ok: true, caixas: {} };
      /* (16/12) o produto SEM caixa master conhecida (o dono: "Da pra paletizar tb produto sem estar na caixa mae. Marteletes,
         plantadeiras, tem mtos itens q vem só a caixa unitaria sem estar em caixa mae"): cada peça na caixa dela, pela medida da
         embalagem do Bling (lib/galpao-catalogo › medidaDaPeca) — `unidade: true`, uma peça por caixa. O produto com caixa master
         conhecida SEM a medida dela não cai na peça (ele vem em caixa mãe: a conta da peça enganaria) */
      const paleteDe = (sku, qtd) => {
        const c = cx && cx.ok && sku ? cx.caixas[chaveSku(sku)] : null;
        const q = Number(qtd);
        if (!c) {
          let peca = null;
          try { peca = sku ? GCAT.medidaDaPeca(CACHE_DIR, { codigo: sku }) : null; } catch (e) { peca = null; }
          const mu = peca ? Palete.montar(peca) : null;
          if (!mu) return null;
          return Object.assign({ medida: peca, por_caixa: 1, unidade: true, em_pe: mu.em_pe, deitada: mu.deitada, area: mu.area }, q > 0 ? { caixas: Math.ceil(q) } : {});
        }
        const m = Palete.montar(c.medida);   /* (sem a medida, montar não monta) */
        if (!m) return null;
        return Object.assign({ medida: c.medida, por_caixa: c.por_caixa || null, em_pe: m.em_pe, deitada: m.deitada, area: m.area },
          c.por_caixa && q > 0 ? { caixas: Math.ceil(q / c.por_caixa) } : {});
      };
      const ep = erroDaPlanta();
      const ondeDe = (sku) => {
        if (ep || !sku) return null;
        const r = [];
        for (const x of oe.locais[chaveSku(sku)] || []) {
          let def; try { def = ehDefeito(x.endereco); } catch (e) { def = null; }
          if (def !== true && def !== false) return null;
          if (!def) r.push({ endereco: x.endereco, qtd: x.qtd });
        }
        return r;
      };
      /* (13/12) o guardado que está numa posição de área de defeito vem marcado (a devolução que voltou com defeito); sem a
         planta não se sabe: sem a marca */
      const noDefeito = (end) => { if (ep) return false; try { return ehDefeito(end) === true; } catch (e) { return false; } };
      /* (14/12, R01) os guardados sem recibo DE QUEM PEDIU (os de outra pessoa não vão: nem o envio, nem que existem) */
      const meus = (lst) => (Array.isArray(lst) ? lst : []).filter((x) => x && String(x.quem || '').trim().toLowerCase() === quem.trim().toLowerCase())
        .map((x) => Object.assign({ envio: x.envio, endereco: x.endereco, qtd: x.qtd }, noDefeito(x.endereco) ? { defeito: true } : {}));
      /* (01/01/2027) de onde a peça da venda cancelada saiu, e a posição que alguém contou de novo depois: ela pode já ter voltado pra lá */
      const saiuDe = (it) => { const ct = estoque().recontagensDe(it.codigo), rc = (ct && ct.ok && ct.recontagens) || {};
        return (it.de || []).map((x) => (Date.parse(rc[x.endereco]) > Date.parse(x.em) ? { endereco: x.endereco, recontada: rc[x.endereco] } : { endereco: x.endereco })); };
      const notas = l.notas.map((n) => ({ id: n.id, numero: n.numero, serie: n.serie, data_emissao: n.data_emissao, tipo: n.tipo, cfops: n.cfops, completa: n.completa, fora: n.fora, pedido_fora: n.pedido_fora || null, ...(n.rever ? { rever: n.rever } : {}), ...(n.venda ? { venda: n.venda } : {}),   /* (01/01/2027, GW10: o guardado não combina com a triagem) */
        sem_identificacao: n.sem_identificacao, qtd_desconhecida: n.qtd_desconhecida,   /* (A004) as linhas que seguram a nota */
        itens: n.itens.map((it) => Object.assign({}, it, (it.trocado || it.kit) && !it.gtin ? { gtin: eanDe(it.codigo) } : {}, { img: it.codigo ? fotoDe(it.codigo) : null, onde: ondeDe(it.codigo), palete: paleteDe(it.codigo, it.quantidade), guardas: it.guardas.map((g) => (noDefeito(g.endereco) ? Object.assign({}, g, { defeito: true }) : g)), sem_recibo: meus(it.sem_recibo) },
          n.venda ? { de: saiuDe(it) } : {}, ehDevolucao(it.cfop) ? { devolucao: true } : {})) }));
      /* 31/12 — o `tri` de cada item de devolução que ainda tem o que guardar (ver "A SUGESTÃO OBEDECE A TRIAGEM", acima) */
      const aTriar = l.notas.filter((n) => !n.completa && !n.fora && n.itens.some((it) => it && it.codigo && it.quantidade > (Number(it.guardado) || 0) && it.nao_veio !== true && ehDevolucao(it.cfop)));
      let areaDef = null;
      if (aTriar.length) {
        let tl;
        try { tl = await triagensDaLista([...new Set([].concat(...aTriar.map((n) => [String(n.id)].concat(n.triagem_com || []))))]); } catch (e) { tl = { ok: false }; }
        if (!(tl && tl.sem_config)) {
          const sabe = !!(tl && tl.ok === true && tl.triagens);
          for (const n of aTriar) {
            let tn = sabe ? tl.triagens[String(n.id)] : null; const alvo = notas.find((x) => x.id === n.id);
            const boa = (t) => t && typeof t.triada === 'boolean' && Array.isArray(t.itens);
            if (boa(tn) && tn.triada && n.triagem_com) { const us = n.triagem_com.map((id) => tl.triagens[id]); tn = us.every(boa) ? Object.assign({}, tn, { itens: tn.itens.concat(...us.filter((u) => u.triada).map((u) => u.itens)) }) : null; }
            const porLinha = triDasLinhas(n, boa(tn) ? tn : null, noDefeito, l.notas);
            for (const i of Object.keys(porLinha)) alvo.itens[i].tri = porLinha[i];
          }
          if (!ep) areaDef = areasDeDefeito();
        }
      }
      /* (Codex #1179) como foi a última rodada: a desta vez do servidor (inclui a que nem gravou) ou a do arquivo (depois de reiniciar) */
      const u = ultimo || l.ultima, problema = problemaDe(u);
      const leitura = u ? Object.assign({ em: u.em || null, inteira: !problema, ficaram_pra_proxima: Number(u.ficaram_pra_proxima) || 0, mais: deNovoLogo(u) },
        u.a_ler_de_novo > 0 ? { a_ler_de_novo: Number(u.a_ler_de_novo) } : {}, problema ? { problema: String(problema).slice(0, 200) } : {}) : null;
      json(res, 200, Object.assign({ ok: true, admin: souAdmin(quem), notas, nao_lidas: l.nao_lidas, atualizado_em: l.atualizado_em, atualizando: !!rodando, leitura }, l.vendas_erro || (u && u.vendas_erro) ? { vendas_erro: String(l.vendas_erro || u.vendas_erro).slice(0, 200) } : {}, Array.isArray(areaDef) && areaDef.length ? { area_defeito: areaDef } : {}, ep ? { planta_erro: String(ep).slice(0, 160) } : {}));
      return true;
    }
    if (method === 'GET' && p === prefixo + '/guardar-no-caminho') {
      const ruas = [...new Set(String(urlObj.searchParams.get('ruas') || '').toUpperCase().split(',').map((x) => x.trim()).filter(Boolean))];
      if (ruas.length > 40 || ruas.some((x) => !/^[A-Z]{1,2}$/.test(x))) { json(res, 400, { ok: false, erro: 'ruas inválidas (as letras, separadas por vírgula)' }); return true; }
      talvezAtualizar();   /* (o Codex, #1747) quem vai direto pro Separar também põe as notas em dia, no mesmo ritmo do 🚚 A guardar; a tela pergunta de novo */
      const { st, ...corpo } = await noCaminho(quem, ruas);
      if (rodando) corpo.atualizando = true;
      json(res, corpo.ok ? 200 : st || 500, corpo);
      return true;
    }
    /* 22/12 — 🔄 ATUALIZAR AGORA (ver o cabeçalho) */
    if (method === 'POST' && p === prefixo + '/guardar-atualizar') {
      const rd = talvezAtualizar(true);
      let fim = null;
      if (rd) {
        let tm = null;
        const prazo = new Promise((ok) => { tm = setTimeout(() => ok(null), esperaAgora); });
        fim = await Promise.race([rd, prazo]);
        clearTimeout(tm);
      }
      const l = entradas().lista();
      if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      /* o pedido que não foi ao Bling (`recente`) diz como foi a rodada de segundos atrás: a que falhou não vira "já é a de agora" */
      const u = fim || (!rd ? ultimo : null), problema = problemaDe(u);
      /* (Codex #1465) a rodada lê até LEITURAS notas novas: com mais que isso, ela termina bem e AINDA faltam notas (a devolução que a
         pessoa espera pode ser uma delas) — não é "lida": `faltam_ler` diz quantas ficaram pra próxima rodada (em PROXIMA_MS) */
      const faltamLer = u && Number(u.ficaram_pra_proxima) > 0 ? Number(u.ficaram_pra_proxima) : 0;
      json(res, 200, Object.assign({ ok: true, leu: !!fim && !problema && !faltamLer, atualizado_em: l.atualizado_em },
        !rd ? { recente: true } : {}, problema ? { problema: String(problema).slice(0, 160) } : {}, faltamLer ? { faltam_ler: faltamLer } : {}));
      return true;
    }
    /* 21/12 — DE ONDE VEIO A DEVOLUÇÃO (o dono: "clicar em cima pra ver algum dado extra … o nome do cliente … marketplace … NF de
       venda original, número do pedido"): só da nota de devolução que está na lista; quem sabe é o serviço de Devoluções
       (lib/galpao-origem-devolucao). Não sei (sem resposta, sem as variáveis) é erro — nunca "sem origem" */
    if (method === 'GET' && p === prefixo + '/guardar-origem') {
      const id = String((urlObj.searchParams && urlObj.searchParams.get('nota')) || '').trim();
      if (!/^\d{1,20}$/.test(id)) { json(res, 400, { ok: false, erro: 'nota inválida' }); return true; }
      const l = entradas().lista();
      if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      const n = l.notas.find((x) => x.id === id);
      if (!n) { json(res, 404, { ok: false, erro: 'a nota não está na lista do A guardar' }); return true; }
      if (n.tipo !== 'devolucao' && !n.itens.some((it) => ehDevolucao(it.cfop))) { json(res, 409, { ok: false, erro: 'esta nota não é de devolução' }); return true; }
      let r;
      try { r = await origem().origemDe({ empresa: EU, nota: id }); } catch (e) { r = { ok: false, erro: 'não consegui perguntar ao Devoluções — tente de novo' }; }
      if (!r || !r.ok) { json(res, r && r.sem_config ? 503 : r && r.erro === 'nota inválida' ? 400 : 502, { ok: false, erro: (r && r.erro) || 'não consegui perguntar ao Devoluções — tente de novo' }); return true; }
      json(res, 200, { ok: true, origens: r.origens });
      return true;
    }
    if (method === 'POST' && (p === prefixo + '/guardar-posicao' || p === prefixo + '/guardar-fora' || p === prefixo + '/guardar-pedir-remocao' || p === prefixo + '/guardar-recibo' || p === prefixo + '/guardar-dispensar')) {
      let body;
      try { body = (await readBody(req)) || {}; } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      if (p === prefixo + '/guardar-recibo') {
        const r = entradas().darRecibo({ nota: body.nota, item: body.item, envio: body.envio });
        json(res, r.ok ? 200 : /inválid/.test(r.erro || '') ? 400 : 500, r);
        return true;
      }
      if (p === prefixo + '/guardar-dispensar') {   /* (A004) a linha sem SKU ou sem quantidade "não vai pro estoque" (ou volta) */
        const r = entradas().dispensarItem({ nota: body.nota, item: body.item, voltar: body.voltar === true, quem, agora: agora() });
        json(res, r.ok ? 200 : /inválid/.test(r.erro) ? 400 : /não está na/.test(r.erro) ? 404 : /se guarda/.test(r.erro) ? 409 : 500, r);
        return true;
      }
      /* 22/12 — SÓ O ADMIN REMOVE DO A GUARDAR (o dono: "só o admin pode tirar. Se estoquista. Tem q ir email pro admin. Pq nao é
         pra ele remover. Nf devolucao tem q ser guardada"). O estoquista PEDE (/guardar-pedir-remocao): a nota fica na lista, com
         quem pediu, e vai um e-mail pro admin (ctx.avisarAdmin) — um por nota; o e-mail que não saiu é dito (o pedido fica na tela
         do admin do mesmo jeito). O admin, com `desistir`, deixa a nota na lista e some o pedido. Voltar pra lista: qualquer um */
      if (p === prefixo + '/guardar-pedir-remocao') {
        if (body.desistir === true && !souAdmin(quem)) { json(res, 403, { ok: false, so_admin: true, erro: 'só o admin decide o pedido de remoção' }); return true; }
        const r = entradas().pedirRemocao({ nota: body.nota, desistir: body.desistir === true, quem, agora: agora() });
        if (!r.ok) { json(res, /inválida/.test(r.erro) ? 400 : /não está na lista/.test(r.erro) ? 404 : /já foi removida/.test(r.erro) ? 409 : 500, r); return true; }
        if (body.desistir === true || r.repetido) { json(res, 200, r); return true; }
        let oque = 'NF —';
        try { const l = entradas().lista(); const n = l.ok && l.notas.find((x) => x.id === String(body.nota)); if (n && n.numero) oque = (n.venda ? 'venda cancelada ' : 'NF ') + n.numero; } catch (e) { /* o pedido sai sem o número */ }
        let av;
        try {
          av = typeof ctx.avisarAdmin === 'function' ? await ctx.avisarAdmin({
            assunto: 'WMS ' + (ctx.marca && ctx.marca.NOME ? ctx.marca.NOME + ' — ' : '') + 'pedido pra remover a ' + oque + ' do A guardar',
            texto: quem + ' pediu pra REMOVER a ' + oque + ' do A guardar.\n\nEla continua na lista: só o admin remove. Abra o 🚚 A guardar, veja e decida — 🚫 Remover do A guardar, ou "Deixar na lista" (a mercadoria tem que ser guardada).\n',
          }) : { ok: false, via: 'sem_aviso', erro: 'o e-mail pro admin não está ligado nesta empresa' };
        } catch (e) { av = { ok: false, via: 'falhou', erro: 'o e-mail pro admin não saiu' }; }
        json(res, 200, Object.assign({}, r, { email: av && av.ok ? { ok: true } : { ok: false, via: (av && av.via) || 'falhou', erro: String((av && av.erro) || 'o e-mail pro admin não saiu').slice(0, 200) } }));
        return true;
      }
      if (p === prefixo + '/guardar-fora') {
        if (body.voltar !== true && !souAdmin(quem)) { json(res, 403, { ok: false, so_admin: true, erro: 'só o admin remove do A guardar — peça pra ele (✉️ Pedir pro admin remover)' }); return true; }
        /* (01/01/2027) a que o sistema tirou porque a mesma venda já está na lista de outro jeito: só o admin traz de volta (as duas somam) */
        const lf = body.voltar === true ? entradas().lista() : null, nf = lf && lf.ok && lf.notas.find((x) => x.id === String(body.nota)), auto = !!(nf && nf.fora && nf.fora.auto);
        if (auto && !souAdmin(quem)) { json(res, 403, { ok: false, so_admin: true, erro: 'as peças desta venda já estão em outra entrada do A guardar — só o admin traz esta de volta' }); return true; }
        const r = entradas().foraDoGalpao({ nota: body.nota, voltar: body.voltar === true, mesmo_assim: auto, quem, agora: agora() });
        json(res, r.ok ? 200 : /inválida/.test(r.erro) ? 400 : /não está na lista/.test(r.erro) ? 404 : 500, r);
        return true;
      }
      return guardarNaPosicao(res, quem, body);
    }
    json(res, 404, { ok: false, erro: 'não achei ' + p });
    return true;
  };
  /* (Codex #1180) as entradas que a posição somou e a nota não confirmou: registradas na nota agora (e a contagem esquece o
     envio), com a localização no Bling que não chegou a ir (por trás) → { ok, ficou: as que ainda não registraram } | erro */
  /* 24/12 — AS 2 VIAS (lib/galpao-no-caminho): junta o que está a guardar com o que as outras peças sabem — o destino (o 💡 onde guardar), a triagem
     da devolução, o peso e os volumes */
  async function noCaminho(quem, ruas) {
    if (typeof ctx.ondeGuardar !== 'function' || !ruas.length) return { ok: true, itens: [] };
    const ep = erroDaPlanta();
    if (ep) return { ok: false, st: 409, erro: 'a planta do galpão não pôde ser lida (' + String(ep).slice(0, 120) + ')' };
    const rec = reconciliar(), l = rec.ok ? entradas().lista() : rec;
    if (!l.ok) return { ok: false, erro: l.erro };
    /* a entrada que a posição já somou e a nota ainda não registrou: o que falta não se sabe — essas notas ficam fora */
    const presas = new Set(rec.ficou.map((x) => String(x.nota))), notas = l.notas.filter((n) => !presas.has(String(n.id)));
    const NC = require('../galpao-no-caminho'), TD = require('../galpao-triagem-devolucao'), GP = require('../galpao-pesos');
    const skus = [...new Set([].concat(...notas.map((n) => n.itens.map((it) => it.codigo))).filter(Boolean))], oe = skus.length ? estoque().ondeEstao(skus) : { ok: true, locais: {} };
    if (!oe.ok) return { ok: false, erro: oe.erro || 'não consegui ler a contagem do galpão' };
    const pz = require('../produto-peso-medida').pesoComInformado(CACHE_DIR, GP.lerArquivo(CACHE_DIR));
    const noDef = (end) => { let d = false; try { d = ehDefeito(end) === true; } catch (e) { d = false; } return d; };
    /* as peças do item que a triagem deixa ir pra posição boa, com a mesma regra (e a mesma franquia do SKU na nota) do guardar */
    const aprovadas = async (c) => {
      const n = notas.find((x) => x.id === c.nota), it = n.itens[c.i];
      let tri;
      try { tri = await triagemDaNota(n); } catch (e) { return null; }
      if (!tri || (!tri.ok && !tri.sem_config)) return null;
      const ja = jaGuardadas(n, l.notas, chaveSku(it.codigo));
      const soma = (def) => ja.filter((g) => noDef(g.endereco) === def).reduce((t, g) => t + (Number(g.qtd) || 0), 0);
      for (let q = c.falta; q >= 1; q--) if (TD.conferirGuarda({ tri, codigo: it.codigo, defeito: false, qtd: q, admin: false, jaBoa: soma(false), jaDefeito: soma(true) }).pode) return q;
      return 0;
    };
    const r = await NC.montar({ notas, ruas, ehDevolucao, aprovadas, onde: (s) => (oe.locais[chaveSku(s)] || []).map((x) => x.endereco).filter((e) => !noDef(e)),
      kg: (s) => (pz && pz.ok ? GP.kgDaPeca(pz.skus[chaveSku(estoque().skuDeHoje(s))], null) : null), volumes: (s) => require('../produto-volumes').volumesDe(CACHE_DIR, s),
      perguntar: async (s, q) => { try { const x = await ctx.ondeGuardar(quem, s, q); return x && x.st === 200 && x.corpo && x.corpo.ok === true ? x.corpo : null; } catch (e) { return null; } } });
    return Object.assign({ ok: true, itens: r.itens.map((x) => Object.assign(x, { img: fotoDe(x.sku) })) }, r.sem_resposta ? { sem_resposta: true } : {});
  }
  function reconciliar() {
    const p = estoque().entradasPendentes();
    if (!p.ok) return { ok: false, erro: p.erro || 'não consegui ler a contagem do galpão' };
    const ficou = [], foram = [];
    for (const x of p.pendentes) {
      const g = entradas().registrarGuarda({ nota: x.nota, item: x.item, endereco: x.endereco, qtd: x.qtd, envio: x.envio, quem: x.quem, agora: Date.parse(x.em) });
      if (!g.ok) { ficou.push(x); continue; }
      foram.push(x.envio);
      if (!g.repetido) Promise.resolve().then(() => ctx.depoisDaEntrada({ sku: x.sku, quem: x.quem, referencia: x.referencia, novaPosicao: x.nova })).catch(() => {});
    }
    if (foram.length) estoque().confirmarSeparacao(foram);   /* (não gravou: na próxima, a nota responde "repetido" e esquece de novo) */
    return { ok: true, ficou };
  }
  /* 21/12 (passo 6h2 do norte do estoque) — ⚖️ O PESO, ANTES do guardar e na FILA DA UNIDADE (lib/galpao-peso-trava › comTrava — a mesma
     do ➡️ Mover, das duas empresas): o que se sabe passar do limite do dono na posição (o palete, ou a bandeja inteira) não é guardado;
     o que não se sabe inteiro vai, com o aviso. Codex #1435: a conferência espera a vizinha responder — feita DEPOIS das conferências
     do guardar, abria a porta pra dois pedidos com o mesmo envio passarem os dois pela repetição (a posição somava duas vezes). Agora
     ela vem primeiro e o guardar inteiro (a repetição, o que falta, a gravação) corre depois dela, sem espera no meio, dentro da fila.
     A repetição já feita (ou pendente) não é conferida (o peso dela já está lá). A conta é do WMS desta empresa (rotas-galpao-local ›
     conferirPesoGuardar, pela peça 'local'); sem ela no ar, segue sem a trava */
  async function guardarNaPosicao(res, quem, body) {
    const T = require('../galpao-peso-trava');
    let ps0 = null;
    try { ps0 = posicao(body.codigo); } catch (e) { ps0 = null; }
    const chave = ps0 && !ps0.erro ? T.chaveDa(ps0.codigo) : null;
    return T.comTrava(chave, async () => {
      let pw = { passa: true };
      const pesoLocal = typeof ctx.conferirPeso === 'function' ? ctx.conferirPeso : (() => { const pc = require('./galpao-vizinha').propria(EU); return pc && pc.local && typeof pc.local.conferirPesoGuardar === 'function' ? pc.local.conferirPesoGuardar : null; })();
      const entra = chave && pesoLocal ? entraDoGuardar(body) : null;
      if (entra) { try { pw = await pesoLocal(quem, ps0.codigo, entra); } catch (e) { pw = { passa: true, aviso: 'o peso da posição não foi conferido (' + String((e && e.message) || e).slice(0, 120) + ')' }; } }
      if (!pw.passa) { json(res, 409, { ok: false, peso: true, erro: pw.erro + ' (nada foi guardado)', kg: pw.kg, limite: pw.limite }); return true; }
      /* 22/12 (A001) — O QUE A TRIAGEM DECIDIU, perguntado AQUI (como o peso: antes do guardar, que corre depois sem espera no meio
         — Codex #1435). Só do item de DEVOLUÇÃO; o resto da nota (compra, importação) não pergunta nada.
         01/01/2027 (GPT GW03) — perguntado NA HORA (`fresca`): a resposta guardada 20 s deixava a peça que a triagem acabou de passar
         pra DEFEITO entrar em posição de venda. Quem grava não decide por resposta velha; sem resposta, não guarda (409, tente de novo) */
      let tri = null;
      const itDev = itemDeDevolucao(body);
      if (itDev) { try { tri = await triagemDaNota(itDev.nota, true); } catch (e) { tri = { ok: false, erro: 'não consegui perguntar ao Devoluções o que a triagem decidiu — tente de novo' }; } }
      /* 30/12 — O PRODUTO DA NOTA TEM CADASTRO NO BLING? (lib/checkout/cadastro-antes-de-contar) Só o que nunca teve lugar no galpão; o EXCLUÍDO não entra. O código que o Bling não conhece (o do
         fornecedor, na nota dele) segue entrando: a conferência da noite avisa o admin. Perguntado AQUI, como a triagem (Codex #2605: lá dentro, a espera deixava dois pedidos guardarem 12 de 10) */
      const novo = entraDoGuardar(body), onde = novo ? estoque().ondeEsta(novo.sku) : null;
      const sc = onde && onde.ok && onde.total === 0 ? await require('./cadastro-antes-de-contar').semCadastro(estoque().skuDeHoje(novo.sku), ctx.blingGet) : null;
      /* 02/01/2027 — "nunca 1 kit no WMS": o SKU que nunca teve lugar aqui é um kit? Aprende a composição, abre a nota, e quem guarda vê os produtos dele */
      const kit = !sc && onde && onde.ok && onde.total === 0 ? await GK.aprender(CACHE_DIR, novo.sku, ctx.blingGet, { agora: agora() }) : null;
      if (kit && kit.kit) {
        entradas().abrirKitsAgora(presas() || []);
        json(res, 409, { ok: false, kit: true, outro_produto: true, erro: novo.sku + ' é um KIT' + (kit.comps.length ? ' (' + kit.comps.map((c) => c.qtd + '× ' + c.sku).join(' + ') + '): guarde os produtos dele, um por um — a lista vai atualizar' : ' e o Bling não diz de que ele é feito: chame o admin') + ' (nada foi guardado)' }); return true;
      }
      return guardarDentro(res, quem, body, pw, tri, sc);
    });
  }
  /* (22/12, A001) o item do pedido é de DEVOLUÇÃO (o CFOP dele)? → { nota, it } | null (não é, ou o pedido que o guardar vai recusar) */
  function itemDeDevolucao(body) {
    const id = String(body.nota == null ? '' : body.nota), i = Number(body.item);
    if (!/^\d{1,20}$/.test(id)) return null;
    const l = entradas().lista();
    const n = l.ok ? l.notas.find((x) => x.id === id) : null;
    const it = n && Number.isInteger(i) && i >= 0 ? n.itens[i] : null;
    return it && it.codigo && ehDevolucao(it.cfop) ? { nota: n, it } : null;
  }
  /* o que entra pelo guardar → { sku, qtd } | null (não é pra conferir: o pedido que o guardar vai recusar, ou a repetição) */
  function entraDoGuardar(body) {
    const id = String(body.nota == null ? '' : body.nota), i = Number(body.item), q = Number(body.qtd);
    if (!Number.isInteger(q) || q < 1 || typeof body.envio !== 'string' || !ENVIO_RE.test(body.envio)) return null;
    const l = entradas().lista();
    const n = l.ok ? l.notas.find((x) => x.id === id) : null;
    const it = n && Number.isInteger(i) && i >= 0 ? n.itens[i] : null;
    if (!it || !it.codigo || it.nao_veio === true) return null;
    const ja = entradas().jaGuardado({ nota: id, item: i, envio: body.envio });
    if (ja) return null;
    const p = estoque().entradasPendentes();
    if (!p.ok || p.pendentes.some((x) => x.envio === body.envio)) return null;
    return { sku: it.codigo, qtd: q };
  }
  /* v119 — 📥 GUARDAR: ver o cabeçalho (/guardar-posicao). `pw`: o que a conferência do peso disse (o aviso vai na resposta) */
  async function guardarDentro(res, quem, body, pw, tri, sc) {
    const falha = (st, o) => { json(res, st, Object.assign({ ok: false }, o)); return true; };
    const rec = reconciliar();
    if (!rec.ok) return falha(500, { erro: rec.erro });
    const ep = erroDaPlanta();
    if (ep) return falha(409, { planta: true, erro: 'a planta do galpão não pôde ser lida (' + String(ep).slice(0, 160) + ') — sem saber o que é área de defeito, o guardar fica parado; chame o suporte' });
    const id = String(body.nota == null ? '' : body.nota), i = Number(body.item);
    const ra = reativar();   /* (Codex #2817: antes de olhar a lista) */
    const l = entradas().lista();
    if (!l.ok) return falha(500, { erro: l.erro });
    const n = l.notas.find((x) => x.id === id);
    if (!n) return falha(404, { erro: 'essa nota não está na lista (saiu do Bling?) — atualize a tela' });
    let ligada = !!n.venda; if (!ra.ok && !ligada) try { ligada = !!vendas().daNota(id); } catch (e) { /* (sem ler as vendas, as notas seguem como antes delas) */ }
    if (!ra.ok && ligada) return falha(503, { erro: 'não consegui conferir se a venda voltou a valer (' + ra.erro + ') — tente de novo' });
    if (n.fora && n.fora.auto) return falha(409, { fora: true, erro: 'as peças desta venda já estão em outra entrada do A guardar (' + n.fora.numero + ') — guardar aqui contaria duas vezes' });
    if (n.fora) return falha(409, { fora: true, erro: 'essa nota está como "não vem pro galpão" — volte ela pra lista antes de guardar' });
    const it = Number.isInteger(i) && i >= 0 ? n.itens[i] : null;
    if (!it || !it.codigo || !(it.quantidade > 0)) return falha(400, { erro: 'esse produto não dá pra guardar por aqui (sem o código ou a quantidade no Bling)' });
    const envio = body.envio;
    if (typeof envio !== 'string' || !ENVIO_RE.test(envio)) return falha(400, { erro: 'envio inválido' });
    /* 31/12 — a linha virou OUTRO produto depois que a tela abriu (a triagem disse que voltou o Y no lugar do X da nota): quem está com o
       quadro do X aberto não guarda Y sem saber. A tela de antes (sem o `sku`) segue como era. E a linha da nota que NÃO CHEGOU não entra
       na posição, venha de que tela vier (Codex #2651: o admin passava pela triagem, a posição somava e a nota recusava) */
    if (it.nao_veio === true && it.ja_voltou > 0) return falha(409, { erro: it.codigo + ' já voltou por ' + (n.venda ? 'uma NF de devolução desta venda' : 'uma venda cancelada desta nota') + ' — guardar aqui contaria duas vezes (nada foi guardado)' });
    if (it.nao_veio === true) return falha(409, { outro_produto: true, erro: it.codigo + ' não chegou nesta nota: voltou outro produto no lugar — a lista vai atualizar (nada foi guardado)' });
    if (body.sku != null && chaveSku(body.sku) !== chaveSku(it.codigo)) return falha(409, { outro_produto: true, erro: 'nesta nota voltou outro produto: ' + it.codigo + ', não ' + String(body.sku).slice(0, 120) + ' — a lista vai atualizar (nada foi guardado)' });
    /* a REPETIÇÃO (a resposta que se perdeu): o de antes, sem tocar na posição */
    const ja = entradas().jaGuardado({ nota: id, item: i, envio });
    if (ja && !ja.ok) return falha(/ler|ilegível/.test(ja.erro) ? 500 : 400, { erro: ja.erro });
    if (ja) { json(res, 200, { ok: true, repetido: true, guardado: ja.guardado, falta: ja.falta, bling: null }); return true; }
    /* este mesmo envio pendente (a posição somou, a nota ainda não grava): nada a fazer na posição — a nota é que falta */
    const pend = rec.ficou.filter((x) => x.nota === id && x.item === i), meu = pend.find((x) => x.envio === envio);
    if (meu) return falha(500, { na_posicao: true, erro: meu.qtd + ' já estão em ' + meu.endereco + ', mas a nota ainda não gravou — toque em ✓ Guardei de novo daqui a pouco (não soma duas vezes)' });
    /* o que falta: a nota menos o guardado — e menos o que já está na posição e a nota ainda não registrou */
    const q = Number(body.qtd), falta = Math.max(0, it.quantidade - (Number(it.guardado) || 0) - pend.reduce((s, x) => s + x.qtd, 0));
    if (!Number.isInteger(q) || q < 1) return falha(400, { erro: 'quantidade inválida (número inteiro, pelo menos 1)' });
    if (!falta) return falha(409, { erro: 'já foi tudo guardado de ' + it.codigo + ' desta nota', falta: 0 });
    /* (25/12, A002) mudou desde que a tela abriu o quadro: antes de somar, a pessoa diz se é a mesma peça */
    const jaTem = (Number(it.guardado) || 0) + pend.reduce((s, x) => s + x.qtd, 0);
    if (body.visto != null && (!Number.isInteger(body.visto) || body.visto < 0)) return falha(400, { erro: 'visto inválido' });
    if (body.visto != null && body.visto !== jaTem) return falha(409, { mudou: true, guardado: jaTem, falta, erro: 'este produto da nota mudou depois que você abriu — nada foi guardado',
      guardas: (it.guardas || []).concat(pend.map((x) => ({ endereco: x.endereco, qtd: x.qtd, quem: x.quem || null, em: x.em || null }))) });
    if (q > falta) return falha(409, { erro: 'desta nota faltam guardar ' + falta + ' de ' + it.codigo + ' — não ' + q, falta });
    /* 17/12 (6g2b2) — O MOTIVO de guardar FORA DA SUGESTÃO (a tela pergunta num toque): um dos de MOTIVOS e as sugeridas que ela mostrava
       (até 3, a 1ª de cada parte) → o texto da linha do 🕘 Histórico. Sem motivo (guardou na sugerida, ou a sugestão não veio): nada */
    let motivo = null;
    if (body.motivo != null) {
      if (typeof body.motivo !== 'string' || !Object.prototype.hasOwnProperty.call(MOTIVOS, body.motivo)) return falha(400, { erro: 'motivo inválido' });
      const sug = body.sugeridas == null ? [] : body.sugeridas;
      if (!Array.isArray(sug) || sug.length > 3 || sug.some((c) => typeof c !== 'string' || !POSICAO_RE.test(c))) return falha(400, { erro: 'sugeridas inválidas' });
      motivo = 'fora da sugestão' + (sug.length ? ' (' + sug.join(', ') + ')' : '') + ': ' + MOTIVOS[body.motivo];
    }
    const ps = posicao(body.codigo);
    if (ps.erro) return falha(ps.st, { erro: ps.erro });
    const fp = foraDaPlanta(ps.codigo);
    if (fp) return falha(409, { erro: fp });
    let def; try { def = ehDefeito(ps.codigo); } catch (e) { def = null; }
    if (def !== true && def !== false) return falha(409, { planta: true, erro: 'a planta do galpão não pôde ser lida — sem saber se ' + ps.codigo + ' é área de defeito, não guarda' });
    /* 13/12 — a área de defeito só recebe o item de DEVOLUÇÃO (o CFOP dele) e só quando quem guarda disse que a peça voltou com
       defeito; e quem disse "com defeito" não guarda em posição boa (ver o cabeçalho) */
    const dev = ehDevolucao(it.cfop), comDefeito = body.defeito === true;
    if (def && !dev && !n.venda) return falha(409, { defeito: true, erro: ps.codigo + ' é área de defeito — o que entra pela nota vai pro estoque bom' });
    if (def && !comDefeito) return falha(409, { defeito: true, erro: ps.codigo + ' é área de defeito — só entra aqui a peça da devolução que voltou com defeito: bipe a posição de novo e confirme (nada foi guardado)' });
    if (!def && comDefeito) return falha(409, { erro: ps.codigo + ' não é área de defeito — a peça que voltou com defeito não entra no estoque bom: bipe uma posição da área de defeito (nada foi guardado)' });
    /* 22/12 (A001 — o dono: "Sistema quem dita regra o máximo possivel. Evita erro do estoquista") — A TRIAGEM MANDA no item de
       devolução: posição boa só até as peças que ela APROVOU, área de defeito só até as que voltaram com problema/divergentes; a
       nota sem triagem não entra em posição boa (só pelo admin). A regra e os textos: lib/galpao-triagem-devolucao › conferirGuarda.
       O que já está guardado deste item conta pelo LUGAR onde está (com as pendentes). Recusa = 409: o servidor decidiu, nada guardou */
    let triAviso = null;
    if (dev) {
      const noDef = (end) => { let d = false; try { d = ehDefeito(end); } catch (e) { d = false; } return d === true; };   /* (a posição que a planta não sabe dizer conta como boa: o teto das boas é o que protege) */
      /* a franquia da triagem é do SKU (doProduto), não da linha: a nota com 2 linhas do mesmo SKU gasta a MESMA franquia —
         conta o guardado e o pendente de TODAS as linhas de devolução desse SKU na nota (Codex #1488) */
      const ja = jaGuardadas(n, l.notas, chaveSku(it.codigo), rec.ficou);
      const cg = require('../galpao-triagem-devolucao').conferirGuarda({ tri, codigo: it.codigo, defeito: def, qtd: q, admin: souAdmin(quem),
        jaBoa: ja.filter((g) => !noDef(g.endereco)).reduce((t, g) => t + (Number(g.qtd) || 0), 0), jaDefeito: ja.filter((g) => noDef(g.endereco)).reduce((t, g) => t + (Number(g.qtd) || 0), 0) });
      if (!cg.pode) return falha(409, Object.assign({ triagem: true, erro: cg.erro }, cg.sem_triagem ? { sem_triagem: true } : {}));
      triAviso = cg.aviso || null;
      /* o serviço sem as variáveis do Devoluções: a regra não tem como valer — guarda como antes (quem guarda diz), e o log diz uma vez */
      if (cg.sem_config && !_avisouSemTriagem) { _avisouSemTriagem = true; console.warn('[galpao/guardar ' + EU + '] a TRIAGEM das devoluções não está sendo conferida: ' + String(tri && tri.erro)); }
    }
    if (sc && sc.motivo === 'excluido') return falha(409, { sem_cadastro: true, erro: sc.erro });   /* (30/12: perguntado antes — guardarNaPosicao) */
    /* A POSIÇÃO QUE ESTÁ COM OUTRA PESSOA (lib/galpao-presenca, como na separação): somar no meio da contagem dela mudaria o
       número que ela está contando — só com `tirar` (as mesmas que a tela mostrou) */
    const pessoa = { empresa: EU, quem, agora: agora() };
    const oc = Pres.ocupadas([ps.codigo], pessoa);
    if (oc.length && !confirmouTirar(oc, body)) return falha(409, { ocupada: oc, erro: oc.map((x) => x.codigo + ' está com ' + x.quem).join('; ') + ' — pra guardar aqui, tire ' + (oc.length === 1 ? 'ele' : 'eles') + ' da posição (nada foi guardado)' });
    /* (a nota no 🕘 Histórico: o número dela, o que se lê no papel) */
    const antesDeGuardar = agora();
    let junto; try { junto = embaixoDe(ps.codigo); } catch (e) { junto = null; }   /* (o que não se sabe não recusa: entra dito como é, caixas + soltas — GW07) */
    const r = estoque().guardar({ endereco: ps.codigo, sku: it.codigo, qtd: q, envio, nota: n.venda ? 'venda cancelada ' + n.numero : n.numero || id, origem: { nota: id, item: i }, quem, agora: agora(), motivo, junto: junto !== false,
      produto: { nome: it.descricao, ean: it.gtin && it.gtin !== 'SEM GTIN' ? it.gtin : null, img: it.codigo ? fotoDe(it.codigo) : null } });
    if (!r.ok && r.alto) return falha(409, { alto: true, erro: r.erro });   /* (6g4d: a peça solta na posição de caixa fechada no alto — o servidor decidiu, nada guardou) */
    if (!r.ok) return falha(r.travado ? 409 : /não consegui/.test(r.erro || '') ? 500 : 400, { erro: r.erro, travado: r.travado || undefined });
    /* 31/12 — a peça TROCADA voltou pra prateleira: os dois produtos entram na 🔢 fila de recontar (lib/galpao-trocados). Assim que a posição somou: a nota que não
       gravou é registrada depois, sem passar por aqui de novo (Codex #2667). Não segura nada */
    if (Array.isArray(it.trocado) && it.trocado.length) { const at = require('../galpao-trocados').anotar(CACHE_DIR, { veio: it.codigo, dizia: it.trocado.map((x) => x.codigo), nota: String(n.numero || id), em: antesDeGuardar }); if (!at.ok) console.warn('[galpao/guardar ' + EU + '] ' + at.erro); }
    if (oc.length) Pres.tomar(oc.map((x) => x.codigo), pessoa);
    const g = entradas().registrarGuarda({ nota: id, item: i, endereco: ps.codigo, qtd: q, envio, quem, agora: agora() });
    /* (a nota que não gravou: a entrada fica pendente — o próximo pedido registra, e a localização no Bling vai com ela) */
    if (!g.ok) return falha(500, { na_posicao: true, erro: q + ' entraram em ' + ps.codigo + ', mas a nota não gravou (' + g.erro + ') — toque em ✓ Guardei de novo (não soma duas vezes)' });
    estoque().confirmarSeparacao([envio]);   /* (a nota gravou: a contagem esquece o envio — a repetição sai da nota, acima) */
    Pres.lancou([ps.codigo], { empresa: EU, quem, agora: agora() });
    let bling = null;
    try { bling = await ctx.depoisDaEntrada({ sku: it.codigo, quem, referencia: r.referencia, novaPosicao: !r.de }); }
    catch (e) { bling = { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
    json(res, 200, Object.assign({ ok: true, endereco: ps.codigo, guardado: q, falta: g.falta, na_posicao: r.item ? r.item.qtd : null, bling }, r.item && r.item.master === true && r.item.soltas > 0 ? { soltas: r.item.soltas, por_caixa: r.item.por_caixa } : {}, pw.aviso ? { peso_aviso: pw.aviso } : {}, triAviso ? { triagem_aviso: triAviso } : {}));
    return true;
  }
  /* (os testes esperam a rodada que o pedido disparou) */
  rotasGalpaoEntradas.rodada = () => rodando;
  /* (02/01/2027) a venda que voltou a valer, antes de a trava do checkout ou a lista nova olharem a separação dela */
  rotasGalpaoEntradas.reativar = reativar;
  return rotasGalpaoEntradas;
}

module.exports = { criar, ATUALIZAR_MS, PROXIMA_MS, AGORA_MS, ESPERA_AGORA_MS, LEITURAS };
