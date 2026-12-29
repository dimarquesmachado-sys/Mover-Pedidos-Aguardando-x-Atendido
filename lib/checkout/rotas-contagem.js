'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-contagem.js — CONTAGEM DE ESTOQUE (registro interno)

   O que o dono pediu (22/09): uma tela pro funcionário procurar um produto por
   SKU, EAN ou PARTE DO NOME, ver o nome completo e a foto, e lançar a
   quantidade que ele contou.

   Três decisões que ele tomou e que moldam tudo aqui:

   1) NÃO GRAVA NO BLING. É registro interno; ele revisa depois e decide o que
      enviar. Por isso nenhuma rota daqui chama blingWrite — a única coisa que
      este módulo escreve é o próprio arquivo de contagens.
   2) É CONTAGEM, não entrada/saída. O funcionário informa o saldo que contou,
      não um delta. A divergência contra o Bling é calculada na hora do
      lançamento e guardada junto: é ela que interessa na revisão.
   3) Girassol primeiro. Mas o código nasce com a empresa como parâmetro, como
      toda peça nova — plugar as outras duas é passar o contexto.

   ⚠️ BUSCA POR NOME É LOCAL, DE PROPÓSITO. O funcionário digitando um nome
   dispararia uma consulta ao Bling por tecla, e a cota é da conta — a operação
   perde primeiro. O índice de EAN já guarda { sku, nome, id } de tudo que
   passou pela busca ou pela indexação, então o nome é procurado ali. SKU e EAN
   continuam indo ao Bling, porque precisam do saldo e da foto do momento.
   ═══════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const arquivoExiste = require('../arquivo-existe');   /* (29/12: o disco que falha não é "não existe") */
const path = require('path');
const { escolher, POR_BUSCA } = require('./cadastro-do-sku');

/* ctx precisa de: prefixo, json, validarSessao, blingGet, lerIndiceEan, CACHE_DIR,
   readJson, writeJson, empresa, produtoDetalhe, localizacaoDeProduto, locCache */
function criar(ctx) {
  for (const n of ['prefixo', 'json', 'validarSessao', 'lerIndiceEan', 'CACHE_DIR',
                   'readJson', 'writeJson', 'empresa', 'blingGet',
                   'produtoDetalhe', 'localizacaoDeProduto', 'locCache']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-contagem: falta ' + n + ' no contexto');
  }
  const { prefixo, json, validarSessao, lerIndiceEan, CACHE_DIR, readJson, writeJson, empresa,
          produtoDetalhe, localizacaoDeProduto, locCache } = ctx;

  /* Codex #509 (P1): o saldo é o dado que torna a divergência auditável, e ele precisa ser o
     do INSTANTE do lançamento. Esta função é a mesma usada pela rota /contagem-saldo (que a
     tela chama ao abrir o produto) e pelo próprio lançamento — duas cópias divergiriam, e a do
     lançamento é a que vai pro registro permanente.

     Codex #509 (P1, r3): o saldo vinha do `estoque` embutido em /produtos (lista) ou no
     detalhe — mas no Bling v3 esses campos são OPCIONAIS na resposta, e o próprio saldo em
     lote da casa (gbo-app.js, "SALDO em LOTE") já sabia disso: usa /estoques/saldos, que é a
     fonte dedicada. Ir pelo /produtos podia devolver saldo nulo (e a contagem gravava sem
     divergência, ou com o valor herdado da tela) mesmo com o produto TENDO saldo — só não veio
     junto da lista/detalhe. Agora resolve o ID e busca o saldo no endpoint certo.

     Codex #509 (P1, r3): blingGet não tem timeout — documentado nele mesmo, e um Bling que
     aceita a conexão e nunca responde deixava esta chamada (e o botão Salvar, que espera por
     ela) pendurados pra sempre. Um abort de 15s cobre a busca inteira (até 3 variantes de
     caixa, 2 chamadas cada): generoso pro Bling normal, finito pro caso ruim — melhor gravar
     sem saldo confirmado do que travar quem está contando. */
  /* `formato === 'E'` é composição no Bling — está documentado em amb-drive-imagens, que
     preserva a estrutura justamente porque o Bling recusa sem ela. Se a consulta falhar,
     NÃO bloqueia: recusar um produto legítimo por causa de uma falha de rede é pior que
     deixar passar um kit que a busca já escondeu.

     Codex #511 (P1): sem abort, um Bling que aceita a conexão e nunca responde deixava
     /contagem-lancar (e o botão Salvar) pendurados pra sempre — mesmo bug que o #509 já
     tinha achado em `saldoAoVivo`, só que aqui ainda sem o remédio. Mesmo abort de 15s.

     Codex #511 (P2): `?codigo=` do Bling é case-sensitive (documentado em `saldoAoVivo` e em
     `porSku` de rotas-catalogo.js) — só tentar a grafia recebida deixava um SKU de kit em
     caixa diferente da cadastrada responder "não achei" aqui, mesmo que `saldoAoVivo` ache o
     produto pela variante certa logo depois. Mesmas 3 variantes dos outros dois caminhos. */
  /* dá nome aos componentes: o Bling às vezes devolve só `produto.id`. Resolve no máximo 6 —
     além disso a lista já não cabe na tela, e recusar um lançamento não pode custar uma rajada
     de chamadas. Quem não resolver sai com o id, que ainda é melhor que nada. */
  async function resolverComponentes(comps, sinal) {
    const saida = [];
    let buscados = 0;
    for (const c of comps) {
      const qtd = Number(c.quantidade || c.qtd || 1) || 1;
      let sku = (c.produto && c.produto.codigo) || c.codigo || '';
      let nome = (c.produto && c.produto.nome) || c.nome || '';
      const id = (c.produto && c.produto.id) || c.idProduto || c.id || null;
      if (!sku && !nome && id && buscados < 6) {
        buscados++;
        try {
          const d = await ctx.blingGet(`/produtos/${id}`, 3, sinal);
          const pd = d && d.ok && d.data && d.data.data;
          if (pd) { sku = pd.codigo || ''; nome = pd.nome || ''; }
        } catch (e) {}
      }
      if (!sku && !nome && id) sku = 'id ' + id;   // nunca sai vazio
      if (sku || nome) saida.push({ sku, nome, qtd });
    }
    return saida;
  }

  async function ehKitNoBling(sku) {
    const variantes = [...new Set([sku, sku.toUpperCase(), sku.toLowerCase()])];
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), 15000);
    try {
      for (const v of variantes) {
        try {
          const r = await ctx.blingGet(`/produtos?codigo=${encodeURIComponent(v)}&limite=${POR_BUSCA}`, 3, controle.signal);
          const it = escolher(r.ok && r.data && r.data.data, v).provavel;   /* (29/12) o produto DESTE código, nunca o 1º da lista (lib/checkout/cadastro-do-sku) */
          if (!it) continue;

          /* 23/09 — O `formato` DA LISTAGEM NÃO BASTA, e o dono trouxe os três casos:
             · a LISTA pode dizer "S" pra algo que é kit — a estrutura nem sempre vem nela;
             · `V` é pai de variação (grade), que também não tem estoque próprio;
             · quem decide de verdade é `estrutura.componentes`: se tem componente, é kit,
               independente do que o `formato` disser.
             Como esta trava roda UMA vez por lançamento (não por produto do catálogo), buscar
             o detalhe aqui é barato — e é o único ponto onde não pode passar. */
          const det = await ctx.blingGet(`/produtos/${it.id}`, 3, controle.signal).catch(() => null);
          const prod = (det && det.ok && det.data && det.data.data) || it;
          const comps = (prod.estrutura && (prod.estrutura.componentes || prod.estrutura.itens))
                     || prod.composicao || prod.componentes || [];
          const temComponentes = Array.isArray(comps) && comps.length > 0;
          const fmt = String(prod.formato || it.formato || '').toUpperCase();

          if (temComponentes || fmt === 'E') {
            /* devolve OS COMPONENTES: dizer "é kit" sem dizer o que contar deixa a pessoa
               parada. Aqui ela já sai sabendo quais SKUs lançar. */
            return {
              kit: true, sabido: true, motivo: temComponentes ? 'composicao' : 'formato-E',
              /* Codex #515 (P2): o componente pode vir SÓ com `produto.id`, sem código nem
                 nome — o atualizador de imagens e os testes de composição já tratam essa
                 forma. Sem resolver, a mensagem sairia "conte os produtos que o compõem:"
                 e nada depois, que é pior que não listar.
                 Resolve no máximo 6, pra não transformar uma recusa em rajada de chamadas. */
              componentes: await resolverComponentes(comps.slice(0, 12), controle.signal),
            };
          }
          if (fmt === 'V') {
            /* pai de grade: o estoque mora nas variações filhas, não nele */
            return { kit: true, sabido: true, motivo: 'pai-de-variacao', componentes: [] };
          }
          return { kit: false, sabido: true };
        } catch (e) {}
      }
      return { kit: false, sabido: false };
    } finally {
      clearTimeout(relogio);
    }
  }

  async function saldoAoVivo(sku, detalhado) {
    const variantes = [...new Set([sku, sku.toUpperCase(), sku.toLowerCase()])];
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), 15000);
    try {
      let saldo = null, achou = false, localizacao = '', porque = null;
      for (const v of variantes) {
        try {
          const r = await ctx.blingGet(`/produtos?codigo=${encodeURIComponent(v)}&limite=${POR_BUSCA}`, 3, controle.signal);
          /* 29/12 — O SALDO É O DO PRODUTO DESTE CÓDIGO. Aqui valia o 1º da lista: o saldo de outro produto (ou do cadastro excluído)
             virava divergência GRAVADA, e é ela que o dono olha pra lançar. Dois cadastros com o código: não dá pra dizer o saldo,
             e saldo ausente é honesto (lib/checkout/cadastro-do-sku) */
          const { produto: it, provavel, motivo } = escolher(r.ok && r.data && r.data.data, v);
          if (!it) { porque = motivo || (r.ok ? porque : 'o Bling não respondeu agora'); if (provavel) break; continue; }
          achou = true; porque = null;
          const r2 = await ctx.blingGet(`/estoques/saldos?idsProdutos[]=${it.id}`, 3, controle.signal);
          const arr = (r2.ok && r2.data && r2.data.data) || [];
          const e2 = arr.find(x => x && x.produto && String(x.produto.id) === String(it.id));   /* (29/12) a linha dele, e só ela: o `|| arr[0]` era o saldo de outro */
          const sv = e2 && (e2.saldoVirtualTotal != null ? e2.saldoVirtualTotal : e2.saldoFisicoTotal);
          saldo = (sv != null && isFinite(Number(sv))) ? Number(sv) : null;
          /* Codex #522 (P2): a busca por nome do card inline não tem como mostrar a localização
             — o índice local que ela usa (lerIndiceEan) nunca guardou esse campo, e adicioná-lo
             ali exigiria varrer o catálogo de novo. Resolve aqui, sob demanda, no mesmo foco que
             já busca o saldo — mesma lógica de /buscar-produto: 1º o Bling (fonte da verdade,
             precisa do DETALHE — a listagem não traz), 2º o cache local (localização editada
             pelo painel, pra produto sem localização cadastrada no Bling). Só quando `detalhado`
             (a rota /contagem-saldo, chamada uma vez por produto focado) — o lançamento
             (`/contagem-lancar`) não precisa disto e não paga o custo da chamada extra. */
          if (detalhado) {
            const det = await produtoDetalhe(it.id);
            localizacao = localizacaoDeProduto(det);
            if (!localizacao) {
              const lc = locCache(); const sk = it.codigo || sku;
              localizacao = lc[sk] || lc[sk.toUpperCase()] || lc[sk.toLowerCase()] || '';
            }
          }
          break;
        } catch (e) { if (!achou) porque = 'o Bling não respondeu agora'; }
      }
      return detalhado ? { saldo, achou, localizacao, porque } : saldo;
    } finally {
      clearTimeout(relogio);
    }
  }

  /* a lib da entrada nasce com a empresa como parâmetro (regra da casa: peça nova em /lib) */
  let _libEstoque = null;
  const _estoqueEntrada = () => {
    /* Codex #526 (P2, r4): sem PAUSA_MS/sleep, a lib de entrada não tem como espaçar as
       chamadas de dentro de UM item (busca, cadastro, POST) — só o lote de fora espaçava entre
       itens. Se o contexto desta empresa ainda não os passa (a rota nasceu só pra Girassol),
       cai num respiro fixo em vez de derrubar a lib inteira. */
    if (!_libEstoque) _libEstoque = require('./estoque-entrada').criar({
      blingGet: ctx.blingGet, blingWrite: ctx.blingWrite,
      PAUSA_MS: ctx.PAUSA_MS || 350, sleep: ctx.sleep || (ms => new Promise(r => setTimeout(r, ms))),
    });
    return _libEstoque;
  };
  /* o depósito é POR EMPRESA e vem de env — o da GOOD é 4956031259, o da Girassol precisa ser
     levantado (rota /contagem-depositos lista). Sem ele a entrada é recusada, nunca chutada. */
  const depositoDaEmpresa = () => {
    const nome = (ctx.empresa && ctx.empresa.envDeposito) || '';
    return (nome && process.env[nome]) || (ctx.empresa && ctx.empresa.depositoGeral) || '';
  };

  /* Codex #524 (P1): `ehAdmin` sozinho libera TODO MUNDO quando a env de admin está vazia —
     comportamento herdado de rotas menos arriscadas (reabrir/reverter pedido), documentado como
     "vazio = sem restrição". Nas DUAS rotas que tocam a escrita real no Bling (aplicar e a
     descoberta de depósito que ela depende) isso é errado demais pra herdar calado: uma
     implantação com operadores configurados mas sem admin explícito deixaria QUALQUER um lançar
     estoque de verdade. Aqui é fail-closed: sem admin configurado, ninguém passa. */
  const ehAdminExplicito = (sess) => {
    if (typeof ctx.ehAdmin !== 'function' || typeof ctx.lerAdmins !== 'function') return false;
    if (ctx.lerAdmins().length === 0) return false;
    return ctx.ehAdmin(String(sess.nome || sess || ''));
  };

  /* Codex #509 (P2): o carimbo `quando` é ISO (UTC); quem lê e decide (a lista do dia, e agora
     também a observação gravada no Bling) trabalha em dia/hora de São Paulo. Extraído aqui pra
     as duas pontas não divergirem. */
  const diaSP = (iso) => {
    try { return new Date(iso).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 10); }
    catch (e) { return String(iso).slice(0, 10); }
  };

  /* Codex #524 (P1): `aplicado_em` só existe DEPOIS que o Bling responde — enquanto
     /contagem-aplicar está esperando essa resposta, o lançamento carrega só `aplicando_em`, e as
     outras quatro rotas de mutação (ajustar, definir, excluir, trocar tipo) checavam apenas
     `aplicado_em`. Nessa janela outra aba podia mudar a quantidade ou o tipo por baixo do pedido
     em voo: o Bling recebe o número antigo, mas a rota relê o registro DEPOIS e carimba
     `aplicado_em` em cima do valor já editado — o registro aplicado passa a descrever uma
     quantidade que nunca foi a enviada. Mesmo TTL de 120s da trava de duplo-clique do aplicar:
     depois disso o lock é considerado morto (processo caiu no meio) e não deve travar a tela pra
     sempre. */
  const emAndamento = (l) => !!(l.aplicando_em && (Date.now() - Date.parse(l.aplicando_em)) < 120000);

  /* Codex #526 (P2, r3): duas abas (ou dois admins) chamando /contagem-lancar-todas quase
     juntas liam a mesma fila antes de qualquer uma reservar — cada uma via o pendente inteiro,
     recortava as 200 primeiras e disparava seu próprio laço SEQUENCIAL, mas os dois laços
     corriam em PARALELO um do outro: duas rodadas de chamadas ao Bling ao mesmo tempo pra
     mesma conta, exatamente o cenário de 429 que o laço sequencial existe pra evitar. Trava de
     processo, só pra este lote — não é a `trava-pesada` (essa é global entre as rotinas
     agendadas das três empresas; usá-la aqui prenderia o custo diário atrás de um clique
     manual de admin). */
  let _loteLancandoTodas = false;

  const ARQ = () => path.join(CACHE_DIR, '_contagem-estoque.json');

  /* Codex #509 (P1): `writeJson` abre o arquivo TRUNCANDO. Se o disco encher ou o processo cair
     no meio, o histórico inteiro fica vazio ou pela metade — e o `ler()` de antes, ao encontrar
     um arquivo quebrado, devolvia `{lancamentos: []}` em silêncio. A próxima gravação partiria
     dessa lista vazia e o registro do dia todo sumiria sem ninguém perceber.
     Duas mudanças: grava num temporário e RENOMEIA por cima (rename é atômico — ou o arquivo
     velho inteiro, ou o novo inteiro, nunca meio), e arquivo ilegível vira ERRO em vez de lista
     vazia, pra ninguém escrever por cima do que não conseguiu ler. */
  const gravar = (d) => {
    const alvo = ARQ();
    const tmp = alvo + '.tmp';
    try {
      fs.writeFileSync(tmp, JSON.stringify(d, null, 2));
      fs.renameSync(tmp, alvo);
      return true;
    } catch (e) {
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (e2) {}
      return false;
    }
  };

  /* Codex #511 (P2): os lançamentos gravados ANTES desta versão não têm `id` — o campo só
     nasce no caminho novo. No primeiro deploy por cima de um arquivo existente, todos eles
     apareceriam SEM os botões + e −, e sem explicação nenhuma na tela: o funcionário veria
     umas linhas ajustáveis e outras não.
     Carimba na leitura e grava uma vez só, quando faltar. */
  const carimbarIds = (d) => {
    let mudou = false;
    for (const l of d.lancamentos) {
      if (l && !l.id) {
        l.id = 'v1' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        mudou = true;
      }
    }
    return mudou;
  };

  const ler = () => {
    const alvo = ARQ();
    if (!arquivoExiste(alvo)) return { lancamentos: [] };   // primeira contagem: vazio é a verdade
    const d = readJson(alvo, null);
    if (d && Array.isArray(d.lancamentos)) return d;
    /* existe mas não dá pra ler: NÃO devolve vazio. Vazio aqui faria a próxima gravação apagar
       o que sobrou — perder o resto é pior que recusar o lançamento. */
    throw new Error('arquivo de contagens ilegível');
  };

  /* sem acento e sem caixa: o funcionário digita "luminaria" e o catálogo tem
     "Luminária" — exigir o acento seria uma busca que só funciona pra quem já
     sabe o nome exato, e quem sabe o nome exato usa o SKU */
  const simples = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  /* a assinatura segue a da casa — rotas-catalogo e as irmãs recebem
     (req, res, urlObj, method). Escrevi diferente primeiro e o próprio registro
     no módulo mostrou; alinhar aqui é mais barato que ter duas convenções. */
  const rotasContagem = async function rotasContagem(req, res, urlObj, method) {
    const p = urlObj.pathname;
    /* ── tela ── */
    /* 27/10: a tela é a PEÇA ÚNICA (lib/checkout/painel/contagem) com a marca da empresa; sem marca, o arquivo da pasta
       (o jeito antigo) */
    if (method === 'GET' && p === (prefixo + '/contagem')) {
      const _marca = ctx && ctx.marca;
      const f = path.join(__dirname, '..', '..', empresa.pasta, 'contagem.html');
      if (!_marca && !fs.existsSync(f)) { json(res, 404, { ok: false, erro: 'tela de contagem não habilitada nesta empresa' }); return true; }
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      let _tela;
      try { _tela = _marca ? require('./painel/contagem').renderizar(_marca) : fs.readFileSync(f, 'utf8'); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela de contagem: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(_tela);
      return true;
    }

    /* ── busca por PARTE DO NOME (local, sem tocar no Bling) ── */
    /* ── busca por nome: MUDOU DE CASA (22/09) ───────────────────────────────
       O dono perguntou por que a contagem não usava a busca do 🔎 do painel. Usava a mesma
       rota pra SKU e EAN; o que estava só aqui era a busca por PARTE DO NOME — e o lugar dela
       é a lib de CATÁLOGO, que as três empresas já registram. Movida pra lá como
       /buscar-produto-nome, o painel das três ganhou junto e sumiu a cópia.
       A tela da contagem chama a rota do catálogo direto; não sobra atalho aqui. */

    /* ── lançar a contagem ── */
    if (method === 'POST' && p === (prefixo + '/contagem-lancar')) {
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      let body = {};
      try { body = await ctx.readBody(req); } catch (e) { body = {}; }

      const sku = String(body.sku || '').trim();
      if (!sku) { json(res, 200, { ok: false, erro: 'sem SKU' }); return true; }

      /* a quantidade é o ponto do recurso inteiro: número errado aqui vira
         inventário errado. Recusa o que não for inteiro >= 0 e diz por quê —
         não aceita texto, não arredonda, não assume zero */
      const bruto = String(body.contado == null ? '' : body.contado).trim().replace(',', '.');
      const n = Number(bruto);
      if (bruto === '' || !isFinite(n) || n < 0 || Math.floor(n) !== n) {
        json(res, 200, { ok: false, erro: 'quantidade inválida — use um número inteiro a partir de 0' });
        return true;
      }
      if (n > 1000000) { json(res, 200, { ok: false, erro: 'quantidade acima do razoável — confira o que digitou' }); return true; }

      /* Codex #509 (P1): o saldo vinha DO NAVEGADOR, capturado quando o produto foi aberto.
         Entre abrir e salvar há a contagem física — minutos, às vezes mais — e nesse intervalo
         cabe uma venda ou um ajuste. A divergência gravada nascia comparando o contado de agora
         com o saldo de antes, e fica assim PARA SEMPRE: é registro, ninguém recalcula depois.
         Agora o saldo é buscado AQUI, no servidor, no instante do lançamento.
         Se a consulta falhar, grava com saldo nulo e diz isso no campo — divergência ausente é
         honesta; divergência errada não. */
      /* 22/09 — TRAVA NO LANÇAMENTO: kit não entra. A busca já esconde, mas ela depende da
         marca vir da indexação — índice antigo não tem, e o funcionário pode digitar o SKU do
         kit direto. Aqui a resposta do Bling é a autoridade, no instante que importa.
         Por que isso é mais que arrumação: contar um kit gera um número que NUNCA vai poder
         ser lançado, e quem conferir depois vai gastar tempo entendendo por quê. */
      const infoKit = await ehKitNoBling(sku);
      if (infoKit.kit) {
        const comps = infoKit.componentes || [];
        const lista = comps.map(c => (c.qtd > 1 ? c.qtd + '× ' : '') + (c.sku || c.nome)).join(', ');
        json(res, 200, {
          ok: false,
          erro: infoKit.motivo === 'pai-de-variacao'
            ? 'esse SKU é o PAI da grade — conte a variação (cor/tamanho), não o pai'
            : ('esse SKU é um KIT — conte os produtos que o compõem' + (lista ? ': ' + lista : '')),
          componentes: comps,
        });
        return true;
      }

      let saldoBling = await saldoAoVivo(sku);
      const saldoVeioDoBling = saldoBling != null;
      if (saldoBling == null && body.saldo_bling != null && body.saldo_bling !== '') {
        /* último recurso: o que o navegador tinha. Marcado como tal, pra revisão saber que
           aquele número não foi conferido na hora. */
        const doNav = Number(body.saldo_bling);
        if (isFinite(doNav)) saldoBling = doNav;
      }
      let d;
      try { d = ler(); } catch (e) {
        json(res, 200, { ok: false, erro: 'o arquivo de contagens está ilegível — NÃO lance nada e avise o responsável, pra não perder o que já foi contado' });
        return true;
      }
      /* 22/09 — cada lançamento ganha ID. Sem ele não há como ajustar UMA linha depois (o dono
         pediu + e − na lista), e usar a posição no array seria frágil: basta outro funcionário
         lançar ao mesmo tempo pra o índice apontar pra outra coisa. */
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      d.lancamentos.push({
        id,
        sku,
        nome: String(body.nome || ''),
        /* 22/09 — a FOTO fica guardada no lançamento. O dono pediu vê-la na linha das contagens,
           e buscá-la de novo por linha custaria uma chamada ao Bling por item da lista — a cota
           é da conta. A tela já tem a URL na mão quando o produto foi escolhido; só viaja junto.
           Aceita só http(s): outros esquemas não têm o que fazer num <img> a não ser surpresa. */
        img: (() => {
          const u = String(body.img || '').trim();
          return /^https?:\/\//i.test(u) ? u.slice(0, 500) : '';
        })(),
        ean: String(body.ean || ''),
        /* 23/09 — O TIPO DO LANÇAMENTO. O dono: "eu quero olhar aqui do meu lado, se tem 10
           produtos A, e só digitar 10, pra ADICIONAR 10 ao total". Isso é outra coisa do que a
           tela fazia: ela gravava "há 10 na prateleira" e calculava divergência contra o Bling.
           Os dois usos são legítimos — hoje ele está registrando estoque que NÃO está na
           prateleira do galpão; amanhã quer inventário de verdade —, mas o registro PRECISA
           dizer qual é. Quem for aplicar isso no Bling tem que saber se 10 significa "deixa em
           10" ou "soma 10"; misturar os dois sem marca põe o estoque errado sem ninguém
           descobrir por quê. */
        tipo: (String(body.tipo || '') === 'somar') ? 'somar' : 'contagem',
        contado: n,
        /* o saldo do Bling é guardado COMO ESTAVA NO MOMENTO da contagem: é o
           que torna a divergência auditável depois. Recalcular na revisão
           compararia a contagem de ontem com o saldo de hoje */
        saldo_bling_na_hora: (saldoBling != null && isFinite(saldoBling)) ? saldoBling : null,
        /* de onde veio o saldo: conferido no Bling no instante do lançamento, ou herdado da
           tela. A revisão precisa saber a diferença antes de confiar na divergência. */
        saldo_conferido_na_hora: saldoVeioDoBling,
        /* divergência só existe em CONTAGEM: no modo somar, 10 não é "a prateleira tem 10",
           é "chegaram 10" — comparar com o saldo daria um número sem significado, e número
           errado é pior que número ausente. */
        divergencia: (String(body.tipo || '') !== 'somar' && saldoBling != null && isFinite(saldoBling))
                     ? (n - saldoBling) : null,
        quem: String(sess.nome || sess || ''),
        quando: new Date().toISOString(),
        enviado_ao_bling: false,   // o dono decide depois; nada aqui escreve no Bling
      });
      /* Codex #509 (P1): writeJson engole a exceção e só loga — se o disco estiver cheio
         ou read-only, a gravação falha e o retorno CONTINUAVA ok:true. O funcionário via
         "salva" e ia pro próximo item com a contagem perdida. Sem checar o retorno, esta
         checagem não existe pra ninguém. */
      if (!gravar(d)) {
        json(res, 200, { ok: false, erro: 'não consegui gravar a contagem no disco — avise o responsável antes de continuar' });
        return true;
      }
      json(res, 200, { ok: true, total: d.lancamentos.length });
      return true;
    }

    /* ── ajustar a quantidade de um lançamento (+ / −) ───────────────────────
       Pedido do dono: na lista do dia, poder acrescentar ou tirar unidades sem refazer a
       contagem inteira — o funcionário acha mais uma caixa no canto e soma.

       ⚠️ O registro continua AUDITÁVEL: o ajuste não apaga o valor anterior, ele empilha em
       `ajustes` com quem mexeu e quando. Sobrescrever calado transformaria um registro de
       conferência numa caixa preta — e o ponto desta tela é justamente poder conferir depois. */
    if (method === 'POST' && p === (prefixo + '/contagem-ajustar')) {
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      let body = {};
      try { body = await ctx.readBody(req); } catch (e) { body = {}; }

      const id = String(body.id || '').trim();
      const delta = Number(body.delta);
      if (!id) { json(res, 200, { ok: false, erro: 'sem id do lançamento' }); return true; }
      /* Codex #511 (P2): a rota é chamável direto, sem passar pelos dois botões. Qualquer
         inteiro passava — inclusive um que levasse a contagem acima do teto que o LANÇAMENTO
         recusa, deixando os dois caminhos com regras diferentes pro mesmo campo. O ajuste é de
         UMA unidade por vez, que é o que os botões fazem. */
      if (delta !== 1 && delta !== -1) {
        json(res, 200, { ok: false, erro: 'ajuste inválido — use os botões + e − (uma unidade por vez)' });
        return true;
      }

      let d;
      try { d = ler(); } catch (e) {
        json(res, 200, { ok: false, erro: 'o arquivo de contagens está ilegível — avise o responsável' });
        return true;
      }
      if (carimbarIds(d)) gravar(d);   // arquivo antigo: dá id a quem não tem, uma vez só
      const l = d.lancamentos.find(x => x && x.id === id && !x.excluido);
      if (!l) { json(res, 200, { ok: false, erro: 'lançamento não encontrado' }); return true; }
      /* Codex #524 (P2): já aplicado no Bling é um FATO consumado — editar o número aqui muda o
         registro auditado sem tocar no Bling, e quem revisar depois vai comparar um contra o
         outro sem saber qual valeu. */
      if (l.aplicado_em) { json(res, 200, { ok: false, erro: 'este lançamento já foi aplicado no Bling em ' + l.aplicado_em + ' — não é mais editável' }); return true; }
      if (emAndamento(l)) { json(res, 200, { ok: false, erro: 'este lançamento está sendo aplicado no Bling agora — espere terminar antes de editar' }); return true; }

      const novo = Number(l.contado) + delta;
      /* não deixa a contagem ficar negativa: unidade negativa não existe na prateleira, e o
         botão − seguido de cliques rápidos chegaria lá sem querer */
      if (novo < 0) { json(res, 200, { ok: false, erro: 'a contagem não pode ficar negativa' }); return true; }
      /* Codex #511 (P2, r2): um lançamento já no teto de 1.000.000 (o mesmo limite do
         lançamento e do /contagem-definir) aceitava +1 e ia pra 1.000.001 — o botão + não
         tinha o mesmo teto dos outros dois caminhos pro mesmo campo. */
      if (novo > 1000000) { json(res, 200, { ok: false, erro: 'quantidade acima do razoável — confira o que digitou' }); return true; }

      if (!Array.isArray(l.ajustes)) l.ajustes = [];
      l.ajustes.push({ de: l.contado, para: novo, quem: String(sess.nome || sess || ''), quando: new Date().toISOString() });
      l.contado = novo;
      /* a divergência acompanha: ela é o que o dono olha na revisão */
      if (l.tipo !== 'somar' && l.saldo_bling_na_hora != null) l.divergencia = novo - Number(l.saldo_bling_na_hora);

      if (!gravar(d)) {
        json(res, 200, { ok: false, erro: 'não consegui salvar o ajuste — NÃO confie no número da tela' });
        return true;
      }
      json(res, 200, { ok: true, contado: novo, divergencia: l.divergencia });
      return true;
    }

    /* ── definir a quantidade direto (sem ficar clicando no +) ───────────────
       Pedido do dono: "pra eu não ter que digitar de novo o 404 caso queira adicionar mais 1".
       Os botões resolvem de 1 em 1; quando a diferença é grande, digitar o número certo é mais
       rápido e erra menos que clicar dez vezes. Mesma validação do lançamento — o número é o
       ponto do recurso inteiro. */
    if (method === 'POST' && p === (prefixo + '/contagem-definir')) {
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      let body = {};
      try { body = await ctx.readBody(req); } catch (e) { body = {}; }

      const id = String(body.id || '').trim();
      if (!id) { json(res, 200, { ok: false, erro: 'sem id do lançamento' }); return true; }

      const bruto = String(body.contado == null ? '' : body.contado).trim().replace(',', '.');
      const n = Number(bruto);
      if (bruto === '' || !isFinite(n) || n < 0 || Math.floor(n) !== n) {
        json(res, 200, { ok: false, erro: 'quantidade inválida — use um número inteiro a partir de 0' });
        return true;
      }
      if (n > 1000000) { json(res, 200, { ok: false, erro: 'quantidade acima do razoável — confira o que digitou' }); return true; }

      let d;
      try { d = ler(); } catch (e) {
        json(res, 200, { ok: false, erro: 'o arquivo de contagens está ilegível — avise o responsável' });
        return true;
      }
      if (carimbarIds(d)) gravar(d);
      const l = d.lancamentos.find(x => x && x.id === id && !x.excluido);
      if (!l) { json(res, 200, { ok: false, erro: 'lançamento não encontrado' }); return true; }
      if (l.aplicado_em) { json(res, 200, { ok: false, erro: 'este lançamento já foi aplicado no Bling em ' + l.aplicado_em + ' — não é mais editável' }); return true; }
      if (emAndamento(l)) { json(res, 200, { ok: false, erro: 'este lançamento está sendo aplicado no Bling agora — espere terminar antes de editar' }); return true; }
      if (Number(l.contado) === n) { json(res, 200, { ok: true, contado: n, divergencia: l.divergencia }); return true; }

      if (!Array.isArray(l.ajustes)) l.ajustes = [];
      l.ajustes.push({ de: l.contado, para: n, quem: String(sess.nome || sess || ''), quando: new Date().toISOString() });
      l.contado = n;
      if (l.tipo !== 'somar' && l.saldo_bling_na_hora != null) l.divergencia = n - Number(l.saldo_bling_na_hora);

      if (!gravar(d)) { json(res, 200, { ok: false, erro: 'não consegui salvar — NÃO confie no número da tela' }); return true; }
      json(res, 200, { ok: true, contado: n, divergencia: l.divergencia });
      return true;
    }

    /* ── excluir um lançamento ────────────────────────────────────────────────
       Pedido do dono, com confirmação na tela. O registro NÃO some do arquivo: fica marcado
       como excluído, com quem tirou e quando, e some só da LISTA.
       Apagar de verdade tiraria do dono a chance de saber que alguém contou e desfez — e é
       exatamente isso que uma conferência precisa poder mostrar depois. */
    if (method === 'POST' && p === (prefixo + '/contagem-excluir')) {
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      let body = {};
      try { body = await ctx.readBody(req); } catch (e) { body = {}; }
      const id = String(body.id || '').trim();
      if (!id) { json(res, 200, { ok: false, erro: 'sem id do lançamento' }); return true; }

      let d;
      try { d = ler(); } catch (e) {
        json(res, 200, { ok: false, erro: 'o arquivo de contagens está ilegível — avise o responsável' });
        return true;
      }
      if (carimbarIds(d)) gravar(d);
      const l = d.lancamentos.find(x => x && x.id === id);
      if (!l) { json(res, 200, { ok: false, erro: 'lançamento não encontrado' }); return true; }
      /* Codex #524 (P2): lançamento JÁ APLICADO no Bling vira registro histórico. Editar a
         quantidade, ajustar no + / −, trocar o tipo ou excluir depois disso faz a linha deixar
         de descrever o que foi enviado — e o estoque real não muda junto. Congela. Excluir um
         lançamento já aplicado também esconderia da lista a evidência de um movimento real. */
      if (l.aplicado_em) {
        json(res, 200, { ok: false, erro: 'este lançamento já foi aplicado no Bling em ' + String(l.aplicado_em).slice(0, 10) + ' — não dá mais pra alterar. Para corrigir, faça um lançamento novo.' });
        return true;
      }
      if (emAndamento(l)) { json(res, 200, { ok: false, erro: 'este lançamento está sendo aplicado no Bling agora — espere terminar antes de excluir' }); return true; }
      if (l.excluido) { json(res, 200, { ok: true, ja: true }); return true; }

      l.excluido = true;
      l.excluido_por = String(sess.nome || sess || '');
      l.excluido_em = new Date().toISOString();
      if (!gravar(d)) { json(res, 200, { ok: false, erro: 'não consegui excluir — a linha continua valendo' }); return true; }
      json(res, 200, { ok: true });
      return true;
    }

    /* ── trocar o TIPO de um lançamento já gravado ────────────────────────────
       O dono lançou ~10 itens antes de os dois modos existirem, querendo SOMAR, e tudo ficou
       gravado como contagem — com divergências absurdas ("Bling tinha 1115, contado 7,
       divergência −1108"). Os números que ele digitou estão certos; o que está errado é o que
       eles SIGNIFICAM.
       Não reescrevo isso sozinho: adivinhar a intenção de um registro é o mesmo erro, ao
       contrário. Ele marca, e fica registrado quem marcou e quando. */
    /* ── marcar TODAS as de um dia como acréscimo ─────────────────────────────
       O dono lançou ~10 itens antes de os dois modos existirem, todos querendo SOMAR, e cada
       um ficou como contagem. Trocar um a um é o que existia; isto faz de uma vez.

       ⚠️ NÃO mexe em: lançamento já APLICADO no Bling (é fato consumado), lançamento em
       aplicação, e — de propósito — em nada fora do dia pedido. Um botão que varre o arquivo
       inteiro transformaria um inventário legítimo de outro dia em acréscimos, e isso ninguém
       desfaz depois porque a intenção original se perde.
       Devolve quantas mudaram, pra ele conferir contra o que via na tela. */
    if (method === 'POST' && p === (prefixo + '/contagem-marcar-todas')) {
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      let body = {};
      try { body = await ctx.readBody(req); } catch (e) { body = {}; }

      const novoTipo = String(body.tipo || '').trim();
      const dia = String(body.dia || '').trim();
      if (novoTipo !== 'somar' && novoTipo !== 'contagem') {
        json(res, 200, { ok: false, erro: 'tipo inválido' }); return true;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) {
        json(res, 200, { ok: false, erro: 'informe o dia (AAAA-MM-DD) — sem ele isto varreria o arquivo inteiro' });
        return true;
      }

      let d;
      try { d = ler(); } catch (e) {
        json(res, 200, { ok: false, erro: 'o arquivo de contagens está ilegível — avise o responsável' });
        return true;
      }
      if (carimbarIds(d)) gravar(d);

      const quem = String(sess.nome || sess || '');
      const quando = new Date().toISOString();
      let mudadas = 0, puladas = 0;
      for (const l of d.lancamentos) {
        if (!l || l.excluido) continue;
        if (diaSP(l.quando) !== dia) continue;
        if ((l.tipo || 'contagem') === novoTipo) continue;
        if (l.aplicado_em || emAndamento(l)) { puladas++; continue; }
        const antes = l.tipo || 'contagem';
        l.tipo = novoTipo;
        l.divergencia = (novoTipo === 'contagem' && l.saldo_bling_na_hora != null)
                        ? (Number(l.contado) - Number(l.saldo_bling_na_hora)) : null;
        if (!Array.isArray(l.tipo_trocas)) l.tipo_trocas = [];
        l.tipo_trocas.push({ de: antes, para: novoTipo, quem, quando, em_lote: true });
        mudadas++;
      }

      if (mudadas && !gravar(d)) {
        json(res, 200, { ok: false, erro: 'não consegui salvar — nada foi alterado' });
        return true;
      }
      json(res, 200, { ok: true, mudadas, puladas });
      return true;
    }

    if (method === 'POST' && p === (prefixo + '/contagem-tipo')) {
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      let body = {};
      try { body = await ctx.readBody(req); } catch (e) { body = {}; }

      const id = String(body.id || '').trim();
      const novoTipo = String(body.tipo || '').trim();
      if (!id) { json(res, 200, { ok: false, erro: 'sem id do lançamento' }); return true; }
      if (novoTipo !== 'somar' && novoTipo !== 'contagem') {
        json(res, 200, { ok: false, erro: 'tipo inválido' }); return true;
      }

      let d;
      try { d = ler(); } catch (e) {
        json(res, 200, { ok: false, erro: 'o arquivo de contagens está ilegível — avise o responsável' });
        return true;
      }
      if (carimbarIds(d)) gravar(d);
      const l = d.lancamentos.find(x => x && x.id === id && !x.excluido);
      if (!l) { json(res, 200, { ok: false, erro: 'lançamento não encontrado' }); return true; }
      /* Codex #524 (P2): lançamento JÁ APLICADO no Bling vira registro histórico. Editar a
         quantidade, ajustar no + / −, trocar o tipo ou excluir depois disso faz a linha deixar
         de descrever o que foi enviado — e o estoque real não muda junto. Congela. */
      if (l.aplicado_em) {
        json(res, 200, { ok: false, erro: 'este lançamento já foi aplicado no Bling em ' + String(l.aplicado_em).slice(0, 10) + ' — não dá mais pra alterar. Para corrigir, faça um lançamento novo.' });
        return true;
      }
      if (emAndamento(l)) { json(res, 200, { ok: false, erro: 'este lançamento está sendo aplicado no Bling agora — espere terminar antes de trocar o tipo' }); return true; }

      const antes = l.tipo || 'contagem';
      if (antes === novoTipo) { json(res, 200, { ok: true, tipo: novoTipo, divergencia: l.divergencia }); return true; }

      l.tipo = novoTipo;
      /* a divergência acompanha o significado: em somar ela deixa de existir, em contagem
         volta a ser calculada contra o saldo que foi guardado NO MOMENTO do lançamento */
      l.divergencia = (novoTipo === 'contagem' && l.saldo_bling_na_hora != null)
                      ? (Number(l.contado) - Number(l.saldo_bling_na_hora)) : null;
      if (!Array.isArray(l.tipo_trocas)) l.tipo_trocas = [];
      l.tipo_trocas.push({ de: antes, para: novoTipo, quem: String(sess.nome || sess || ''), quando: new Date().toISOString() });

      if (!gravar(d)) { json(res, 200, { ok: false, erro: 'não consegui salvar — o tipo NÃO foi alterado' }); return true; }
      json(res, 200, { ok: true, tipo: novoTipo, divergencia: l.divergencia });
      return true;
    }

    /* ── quais são os depósitos desta empresa ────────────────────────────────
       O id do depósito é obrigatório na entrada, e é diferente em cada empresa (o da GOOD é
       4956031259; o da Girassol ninguém tinha levantado). Em vez de mandar o dono caçar no
       Bling, esta rota lista. Admin, e só leitura.
       Codex #524 (P2): expõe a mesma metadata privilegiada (ids/nomes de depósito) da descoberta
       de ids, que lá exige chave de admin — aqui exigia só sessão válida. Mesma trava explícita
       da rota de aplicar. */
    if (method === 'GET' && p === (prefixo + '/contagem-depositos')) {
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      if (!ehAdminExplicito(sess)) {
        json(res, 200, { ok: false, erro: 'só o responsável pode consultar os depósitos do Bling' });
        return true;
      }
      const lib = _estoqueEntrada();
      try {
        json(res, 200, { ok: true, depositos: await lib.listarDepositos(), configurado: depositoDaEmpresa() || null });
      } catch (e) {
        json(res, 200, { ok: false, erro: String(e.message || e) });
      }
      return true;
    }

    /* ── APLICAR no estoque do Bling ──────────────────────────────────────────
       ⚠️ A ÚNICA OPERAÇÃO DESTE PROJETO QUE ESCREVE NO BLING, e é de mão única: aplicado só
       se desfaz com outro lançamento. Por isso cada trava abaixo RECUSA em vez de tentar.

       Exige ADMIN: o desenho que o dono descreveu em 22/09 é o funcionário informar e ELE
       aprovar depois. Enquanto é ele mesmo lançando não muda nada; quando o Lucas e o Ygor
       usarem, muda tudo. */
  /* 24/09 — O MIOLO DE APLICAR, EXTRAÍDO. Existe porque agora há DOIS caminhos que escrevem no
     estoque (um item, ou todos do dia), e travas duplicadas divergem: uma delas deixaria passar
     o que a outra recusa, e o erro só apareceria como estoque errado no Bling — sem desfazer.
     Uma função, as mesmas recusas, os dois caminhos. */
  /* `reservaDoLote`: quando o lote já reservou a fila inteira, a reserva dele NÃO é
     concorrência alheia — sem isto a própria `aplicarUm` recusaria cada item com "já há um
     lançamento deste item em andamento". */
  async function aplicarUm(id, sess, dep, reservaDoLote) {
      let d;
    try { d = ler(); } catch (e) {
      return { ok: false, erro: 'o arquivo de contagens está ilegível — avise o responsável' };
    }
    if (carimbarIds(d)) gravar(d);
    const l = d.lancamentos.find(x => x && x.id === id && !x.excluido);
    if (!l) { return { ok: false, erro: 'lançamento não encontrado' }; }

    /* as três recusas que evitam estoque errado no Bling */
    if (l.aplicado_em) {
      return { ok: false, ja: true, erro: 'este lançamento já foi aplicado no Bling em ' + l.aplicado_em + ' — aplicar de novo somaria em dobro' };
    }
    if (l.tipo !== 'somar') {
      return { ok: false, erro: 'só lançamento do tipo SOMAR entra no estoque: uma CONTAGEM diz quanto TEM, e somar esse número duplicaria o saldo' };
    }
    /* trava de concorrência: dois cliques quase juntos não podem virar duas entradas */
    if (l.aplicando_em && l.aplicando_em !== reservaDoLote && (Date.now() - Date.parse(l.aplicando_em)) < 120000) {
      return { ok: false, erro: 'já há um lançamento deste item em andamento — espere terminar' };
    }
    l.aplicando_em = new Date().toISOString();
    if (!gravar(d)) { return { ok: false, erro: 'não consegui reservar o lançamento — nada foi enviado ao Bling' }; }

    const lib = _estoqueEntrada();
    const r = await lib.entrada({
      sku: l.sku,
      quantidade: Number(l.contado),
      /* Codex #524 (P2): `quando` é ISO/UTC; a observação é lida em SP junto com o resto da
         tela — fatiar o ISO cru rotulava lançamentos das 21h-23h59 de SP com o dia seguinte. */
      observacao: 'Contagem ' + diaSP(l.quando) + ' por ' + String(l.quem || ''),
      depositoId: dep,
    });

    /* relê antes de gravar o resultado: a rodada pode ter demorado e outra mão ter mexido */
    try { d = ler(); } catch (e) { d = null; }
    const l2 = d && d.lancamentos.find(x => x && x.id === id);
    let marcado = false;
    if (l2) {
      delete l2.aplicando_em;
      if (r.ok) {
        l2.aplicado_em = new Date().toISOString();
        l2.aplicado_por = String(sess.nome || sess || '');
        l2.bling_produto_id = r.produto_id;
        l2.bling_deposito = r.deposito;
        l2.bling_link = r.link;
        /* Codex #524 (P2): uma falha anterior ficava registrada pra sempre — depois de um
           retry bem-sucedido a lista mostrava "✅ no Bling" E "⚠ falhou ao lançar" juntos,
           pro mesmo lançamento, sem dizer qual valia. */
        delete l2.ultima_falha;
        delete l2.ultima_falha_em;
        delete l2.ultima_falha_ambigua;
      } else {
        l2.ultima_falha = String(r.erro || '').slice(0, 300);
        l2.ultima_falha_em = new Date().toISOString();
        /* Codex #526 (P1): marca SEPARADA pra escrita ambígua (timeout ou sem resposta no
           POST). `ultima_falha` é só texto pra ler; o lote precisa DECIDIR com base nisso, e
           decidir por texto é o caminho pra reapresentar um item que talvez já tenha entrado. */
        if (r.ambiguo) l2.ultima_falha_ambigua = true; else delete l2.ultima_falha_ambigua;
      }
      marcado = gravar(d);
    }
    /* Codex #524 (P1): o Bling já aceitou a entrada — não dá pra "recusar" isso agora. Mas se
       o marcador local (`aplicado_em`) não persistiu, nada impede o mesmo lançamento de ser
       aplicado de novo daqui a pouco (ou depois de um restart) e duplicar o estoque de
       verdade. Reporta com um aviso explícito em vez de um `ok:true` mudo, pra alguém
       confirmar manualmente antes de qualquer novo clique. */
    if (r.ok && !marcado) {
      return {
        ok: true, link: r.link, quantidade: r.quantidade, custo: r.custo,
        aviso: 'aplicado no Bling, mas não consegui gravar o marcador local — avise o responsável e NÃO aplique este lançamento de novo antes de conferir',
      };
    }
    return r.ok ? { ok: true, link: r.link, quantidade: r.quantidade, custo: r.custo } : r;
  }

    /* ── lançar TODOS os acréscimos do dia, de uma vez ───────────────────────
       O dono: "esses eu lancei de manhã quando eu achava que já tava certo... só pra eu não
       perder tempo de novo". Dez cliques no 📦 é o que existia.

       ⚠️ São N ESCRITAS IRREVERSÍVEIS seguidas. Por isso NÃO tem trava própria: chama a mesma
       `aplicarUm` do botão individual, uma por vez. Duplicar as recusas aqui seria o caminho
       mais curto pra uma delas divergir e deixar passar o que a outra recusa — e o erro só
       apareceria como estoque errado no Bling.
       Sequencial de propósito: a cota é da conta, e em paralelo o Bling recusa por limite. */
    if (method === 'POST' && p === (prefixo + '/contagem-lancar-todas')) {
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      if (!ehAdminExplicito(sess)) {
        json(res, 200, { ok: false, erro: 'só o responsável pode lançar no estoque do Bling' });
        return true;
      }
      let body = {};
      try { body = await ctx.readBody(req); } catch (e) { body = {}; }
      const dia = String(body.dia || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) {
        json(res, 200, { ok: false, erro: 'informe o dia (AAAA-MM-DD) — sem ele isto varreria o arquivo inteiro' });
        return true;
      }
      const dep = depositoDaEmpresa();
      if (!dep) {
        json(res, 200, { ok: false, erro: 'depósito desta empresa não configurado — veja /contagem-depositos antes de lançar' });
        return true;
      }

      /* Codex #526 (P2, r3): serializa o LOTE em si — ver comentário da declaração de
         `_loteLancandoTodas` acima. Recusa em vez de esperar: esperar formaria fila de
         requisições HTTP penduradas, e quem clicou de novo não tem como saber que já tem um
         lote seu rodando (a tela não mostra "em andamento" entre um clique e outro). */
      if (_loteLancandoTodas) {
        json(res, 200, { ok: false, erro: 'já há um lote de lançamento em andamento — espere terminar antes de clicar de novo' });
        return true;
      }
      _loteLancandoTodas = true;
      try {
        let d;
        try { d = ler(); } catch (e) {
          json(res, 200, { ok: false, erro: 'o arquivo de contagens está ilegível — avise o responsável' });
          return true;
        }
        if (carimbarIds(d)) gravar(d);

        /* a lista é montada AGORA e não muda: aplicarUm relê o arquivo a cada item, então
           trabalhar sobre uma lista viva faria o mesmo item entrar duas vezes. */
        const fila = d.lancamentos
          .filter(l => l && !l.excluido && l.id && l.tipo === 'somar' && !l.aplicado_em && !emAndamento(l))
        /* Codex #526 (P1): quando um POST perde a resposta, a `aplicarUm` grava a falha e NÃO
           marca `aplicado_em` — mas o Bling PODE ter processado. Sem esta linha, a rodada
           seguinte pegaria o mesmo item e somaria DE NOVO no estoque real.
           Escrita ambígua sai da fila automática: quem decide relançar é o dono, item a item,
           depois de conferir no Bling. O 📦 individual continua disponível pra isso. */
        .filter(l => !l.ultima_falha_ambigua)
          .filter(l => diaSP(l.quando) === dia)
          .map(l => ({ id: l.id, sku: l.sku, qtd: Number(l.contado) }));

        /* Codex #526 (P1): a tela manda a FOTO do que confirmou (ids e quantidades). Se o que
         está no arquivo agora não bate — outra pessoa criou, editou ou o dono mexeu numa linha
         depois de carregar a página —, RECUSA em vez de lançar algo diferente do que ele viu.
         Numa escrita sem desfazer, divergir do confirmado é o erro mais caro possível. */
      /* 24/09 — A FOTO AGORA ESCOLHE, não só confere. Antes ela era só validação (o servidor
         montava a fila do dia inteiro e recusava se divergisse); com as caixinhas de seleção,
         ela passa a DEFINIR quais vão. As duas coisas na mesma estrutura de propósito: a
         quantidade enviada continua sendo comparada com a que ele viu na tela, item a item —
         escolher 3 de 10 não pode abrir mão da conferência que evita lançar número diferente
         do confirmado, numa escrita sem desfazer. */
      const foto = Array.isArray(body.itens) ? body.itens : null;
      /* Codex #527 (P2): "sem marcar nada, vão todos" é uma promessa sobre a fila INTEIRA, não
         só sobre a foto — sem o modo, um item elegível que surgiu depois que a tela carregou
         (alguém criou ou converteu um novo acréscimo) não estava na foto e simplesmente não
         entrava em `escolhidos`, sem aviso: "todos" saía incompleto e reportava sucesso. */
      const modoSelecao = body.modo === 'selecao';
      if (foto) {
        if (!foto.length) { json(res, 200, { ok: false, erro: 'nenhum item selecionado' }); return true; }
        const elegiveis = new Map(fila.map(f => [String(f.id), f]));
        /* Codex #527 (P1): a foto é `body.itens`, controlado pelo cliente — sem isto, um id
           duplicado virava DUAS entradas na fila. A primeira recusaria a segunda só se
           `aplicado_em` já tivesse persistido; numa falha ambígua (Bling aceitou, marcador
           local não gravou) `aplicado_em` continua vazio e a segunda ocorrência repetia a
           MESMA escrita irreversível antes de alguém conferir o aviso. */
        const vistos = new Set();
        const problemas = [];
        const escolhidos = [];
        for (const i2 of foto) {
          const id2 = String(i2.id || '');
          if (vistos.has(id2)) continue;
          vistos.add(id2);
          const f = elegiveis.get(id2);
          if (!f) { problemas.push('um item selecionado já não está disponível pra lançar'); continue; }
          if (Number(i2.qtd) !== f.qtd) { problemas.push(f.sku + ': a quantidade mudou (você viu ' + Number(i2.qtd) + ', agora é ' + f.qtd + ')'); continue; }
          escolhidos.push(f);
        }
        if (!modoSelecao) {
          const vistosFila = new Set(escolhidos.map(f => String(f.id)));
          const sobrando = fila.filter(f => !vistosFila.has(String(f.id)));
          if (sobrando.length) problemas.push(sobrando.length + ' novo(s) acréscimo(s) pronto(s) que a tela ainda não mostrava');
        }
        if (problemas.length) {
          json(res, 200, { ok: false, desatualizado: true,
            erro: 'a lista mudou desde que você abriu a tela — nada foi lançado:\n· ' + [...new Set(problemas)].join('\n· ') +
                  '\nAtualize a página e confira antes de lançar.' });
          return true;
        }
        fila.length = 0;
        fila.push(...escolhidos);
      }

      if (!fila.length) { json(res, 200, { ok: true, feitos: 0, falhas: 0, itens: [] }); return true; }
        /* Codex #526 (P2): eu recusava acima de 200 mandando "lance por partes", mas não havia
           COMO lançar por partes — a rota sempre remontava a fila inteira e recusava de novo.
           Agora ela própria fatia: pega as 200 primeiras e informa quantas ficaram, pra a tela
           oferecer a rodada seguinte. */
        const restantes = Math.max(0, fila.length - 200);
        if (restantes) fila.length = 200;

        /* Codex #526 (P1): só o item DA VEZ recebia `aplicando_em`. Os outros da fila ficavam
           editáveis enquanto as chamadas ao Bling rodavam — e a `aplicarUm` relê o registro, então
           mexer no + / − de uma linha ainda não enviada mandava pro Bling um número DIFERENTE do
           que ele confirmou na tela. Reserva a fila inteira antes de começar. */
        const marca = new Date().toISOString();
        for (const l of d.lancamentos) {
          if (fila.some(f => f.id === l.id)) l.aplicando_em = marca;
        }
        if (!gravar(d)) {
          json(res, 200, { ok: false, erro: 'não consegui reservar a fila — nada foi enviado ao Bling' });
          return true;
        }

        const itens = [];
        let feitos = 0, falhas = 0, seguidas = 0;
        /* Codex #526 (P1, r2): a fila inteira ganha UM carimbo (`marca`), mas o TTL de 120s do
           `emAndamento` foi pensado pra detectar um APLICAR ÚNICO que caiu no meio — não pra
           cobrir um lote de até 200 itens, cada um com chamadas ao Bling que podem levar segundos
           (mais ainda sob 429). Passados 120s do início do lote, os itens que AINDA esperam a vez
           voltavam a aparecer como "não em andamento" pras rotas de edição (ajustar, definir,
           excluir, trocar tipo) — reabrindo a MESMA janela que a reserva upfront existe pra
           fechar. Renova o carimbo do resto da fila a cada item: a folga entre um item e o
           seguinte nunca chega perto do TTL, então o lock nunca esfria enquanto o lote avança. */
        let marcaAtual = marca;
        function renovarReserva() {
          try {
            const dh = ler();
            const agora = new Date().toISOString();
            let mexeu = false;
            for (const l of dh.lancamentos) {
              if (l && l.aplicando_em === marcaAtual && !l.aplicado_em) { l.aplicando_em = agora; mexeu = true; }
            }
            if (mexeu && gravar(dh)) marcaAtual = agora;
          } catch (e) {}
        }
        for (const f of fila) {
          renovarReserva();
          /* Codex #526 (P1, r4): a renovação de cima só roda ENTRE itens — mas cada etapa da
             `entrada` agora tem teto de 45s (comTeto), e um item pode encadear até três
             (busca, cadastro, POST): 135s possíveis num item só, mais que o TTL de 120s. Nesse
             intervalo, os OUTROS itens ainda na fila ficavam com o carimbo velho, `emAndamento`
             os via como livres, e as rotas de editar/excluir aceitavam mexer numa linha que o
             lote ainda ia processar — mandando pro Bling um número diferente do confirmado.
             Renova também DURANTE o item em andamento, não só antes dele. */
          const batendo = setInterval(renovarReserva, 60000);
          let r;
          try {
            r = await aplicarUm(f.id, sess, dep, marcaAtual);
          } finally {
            clearInterval(batendo);
          }
          /* o `id` vai junto (Codex #527, P1): é como a tela sabe quais das selecionadas
             foram DE FATO tentadas nesta rodada, pra não perder de vista o resto quando o
             lote for maior que 200 e `restantes` mandar clicar de novo. */
          itens.push({ id: f.id, sku: f.sku, qtd: f.qtd, ok: !!(r && r.ok), erro: (r && r.erro) || '', aviso: (r && r.aviso) || '' });
          if (r && r.ok) { feitos++; seguidas = 0; }
          else {
            falhas++;
            /* Codex #526 (P2): eu parava em 3 falhas SEGUIDAS supondo problema geral, mas as
               recusas mais comuns são DO ITEM (kit, sem custo, sem SKU, quantidade inválida) —
               três kits em sequência abortavam todos os válidos que vinham depois, e a nova
               tentativa parava no mesmo lugar. Agora só falha GERAL interrompe.
               Codex #526 (P1, r3): "não recebi confirmação do Bling (falha de rede)" — de
               estoque-entrada.js — NÃO batia aqui. É o pior caso possível: o Bling pode já ter
               recebido a escrita, só a confirmação que se perdeu, e sem contar como geral o
               laço seguia mandando as próximas 197 escritas sobre a MESMA conexão ruim. */
            /* Codex #526 (P1, r4): o texto sozinho não cobre tudo — o teto de 45s por etapa
               (`comTeto`, em estoque-entrada.js) devolve "a resposta do Bling não chegou a
               tempo" e "não obtive resposta do Bling", que não batem em nenhuma palavra do
               regex. Confiar só no texto deixava a rodada seguir mandando as próximas 197
               escritas sobre a MESMA conexão travada. `r.ambiguo` é a marca estruturada que
               cobre qualquer caminho ambíguo, escrito hoje ou amanhã. */
            const geral = (r && r.ambiguo) || /não consegui consultar|HTTP 401|HTTP 403|HTTP 429|depósito|token|falha de rede/i.test(String((r && r.erro) || ''));
            seguidas = geral ? seguidas + 1 : 0;
            if (seguidas >= 3) { itens.push({ parou: true, erro: 'parei depois de 3 falhas de conexão/permissão seguidas — parece problema geral, não dos itens' }); break; }
          }
          await new Promise(s2 => setTimeout(s2, 400));   // respiro pra cota do Bling
        }
        /* libera a reserva de quem não chegou a ser processado (parada por falha geral) */
        try {
          const d2 = ler();
          let mexeu = false;
          for (const l of d2.lancamentos) {
            if (l && l.aplicando_em === marcaAtual && !l.aplicado_em) { delete l.aplicando_em; mexeu = true; }
          }
          if (mexeu) gravar(d2);
        } catch (e) {}
        json(res, 200, { ok: true, feitos, falhas, total: fila.length, restantes, itens });
        return true;
      } finally {
        _loteLancandoTodas = false;
      }
    }

    if (method === 'POST' && p === (prefixo + '/contagem-aplicar')) {
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      if (!ehAdminExplicito(sess)) {
        json(res, 200, { ok: false, erro: 'só o responsável pode lançar no estoque do Bling' });
        return true;
      }
      /* Codex #527 (P2): o lote reserva a fila inteira e serializa as chamadas ao Bling pra
         evitar tráfego paralelo (ver `_loteLancandoTodas` acima) — mas este lançamento
         individual não olhava o mesmo trava. Enquanto um lote roda, outra linha (não
         reservada por ele) ainda podia ser lançada por aqui ao mesmo tempo, reabrindo o
         paralelismo que a trava existe pra impedir. */
      if (_loteLancandoTodas) {
        json(res, 200, { ok: false, erro: 'há um lote de lançamento em andamento — espere terminar antes de lançar individualmente' });
        return true;
      }
      let body = {};
      try { body = await ctx.readBody(req); } catch (e) { body = {}; }
      const id = String(body.id || '').trim();
      if (!id) { json(res, 200, { ok: false, erro: 'sem id do lançamento' }); return true; }
      const dep = depositoDaEmpresa();
      if (!dep) {
        json(res, 200, { ok: false, erro: 'depósito desta empresa não configurado — veja /contagem-depositos e configure a env antes de lançar' });
        return true;
      }
      json(res, 200, await aplicarUm(id, sess, dep));
      return true;
    }

    /* ── lista pra revisão ── */
    if (method === 'GET' && p === (prefixo + '/contagem-lista')) {
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      let d;
      try { d = ler(); } catch (e) {
        json(res, 200, { ok: false, erro: 'arquivo de contagens ilegível' });
        return true;
      }
      if (carimbarIds(d)) gravar(d);   // arquivo antigo: sem isto a lista vem sem os botões
      const de = String(urlObj.searchParams.get('de') || '');
      /* Codex #509 (P2): o carimbo `quando` é ISO (UTC) e o `de` chega como dia de SÃO PAULO.
         Comparar os dois por prefixo de texto punha os lançamentos das 21h-23h59 de ontem
         dentro do "hoje" do dia seguinte inteiro — o turno da noite aparecia duas vezes e o
         funcionário via contagem que não era dele. Converte o carimbo pro dia de SP antes
         (helper `diaSP` definido no topo do módulo). */
      /* excluído some da LISTA, não do arquivo: o registro guarda quem tirou e quando, porque
         uma conferência precisa poder mostrar que alguém contou e desfez. */
      const vivos = d.lancamentos.filter(l => l && !l.excluido);
      const lista = de ? vivos.filter(l => diaSP(l.quando) >= de) : vivos;
      /* mais recente primeiro, com paginação: sem isto, um dia com mais de 500
         lançamentos (contagem geral do galpão) perdia os mais antigos da revisão
         em silêncio — a lista dizia "acabou" sem ter mostrado tudo */
      const ordenada = lista.slice().reverse();
      const off = Math.max(0, parseInt(urlObj.searchParams.get('offset'), 10) || 0);
      const pagina = ordenada.slice(off, off + 500);

      /* 24/09 — o ID DO PRODUTO NO BLING, pra a tela poder linkar o SKU direto pra tela de
         estoque (estoque.php?buscaid=ID). O dono pediu pra conferir sem procurar no Bling.
         Vem do ÍNDICE LOCAL, que já tem id por produto: zero chamada ao Bling, e a cota é da
         conta. Lançamento já aplicado traz o seu próprio (`bling_produto_id`), que é o mais
         confiável — foi com ele que a entrada foi feita.
         Sem id conhecido, o campo fica vazio e a tela mostra o SKU como texto: link que abre a
         tela errada é pior que link nenhum. */
      const idx = lerIndiceEan() || {};
      const idPorSku = Object.create(null);   // Codex #528 (P2): SKU tipo "constructor"/"__proto__" não pode
                                               // resolver pra propriedade herdada de {}
      for (const chave of Object.keys(idx)) {
        const it = idx[chave];
        if (it && it.sku && it.id && !idPorSku[it.sku]) idPorSku[it.sku] = it.id;
      }
      const comId = pagina.map(l => (l && !l.bling_produto_id && idPorSku[l.sku])
        ? Object.assign({}, l, { bling_produto_id: idPorSku[l.sku] })
        : l);

      json(res, 200, {
        ok: true,
        lancamentos: comId,
        total_no_filtro: lista.length,
        total: vivos.length,
        tem_mais: off + pagina.length < ordenada.length,
        proximo_offset: off + pagina.length,
        com_divergencia: lista.filter(l => l.divergencia != null && l.divergencia !== 0).length,
      });
      return true;
    }

    /* ── saldo AO VIVO (sem cache) pro card de contagem ──
       Codex (P1): buscar-produto usa produtoDetalhe, cujo cache não tem TTL e só é
       limpo quando o ciclo do checkout roda — pra quem já foi resolvido no ciclo
       atual, o saldo mostrado pode ser de horas atrás. Aqui o saldo É o dado: uma
       venda ou ajuste no meio do caminho vira uma divergência gravada errada e
       permanente. Mesmo padrão do /estoque-pedido: vai direto ao Bling. */
    if (method === 'GET' && p === (prefixo + '/contagem-saldo')) {
      const sess = validarSessao(req.headers['cookie']);
      if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      const sku = String(urlObj.searchParams.get('sku') || '').trim();
      if (!sku) { json(res, 200, { ok: false, erro: 'sem SKU' }); return true; }
      const r = await saldoAoVivo(sku, true);
      if (!r.achou) { json(res, 200, { ok: false, erro: r.porque ? 'não dá pra dizer o saldo: ' + r.porque : 'produto não encontrado no Bling' }); return true; }
      json(res, 200, { ok: true, saldo: r.saldo, localizacao: r.localizacao || '' });
      return true;
    }

    return false;
  };
  /* 30/11 — a LOCALIZAÇÃO (rotas-galpao-local) usa a MESMA trava de kit da contagem, na 1ª vez que um SKU entra no galpão */
  rotasContagem.ehKitNoBling = ehKitNoBling;
  return rotasContagem;
}

module.exports = { criar };
