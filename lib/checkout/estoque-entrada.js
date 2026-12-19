/* ══════════════════════════════════════════════════════════════════════════════
   ENTRADA DE ESTOQUE NO BLING — lib única, empresa como parâmetro.

   Caminho PROVADO: é o mesmo que roda em produção no ciclo de defeitos do
   Devoluções (lib/defeitos-ciclo.js do repo GOOD-Devolucoes). O dono mandou a
   função inteira justamente pra não redescobrirmos as armadilhas.

   ⚠️ DAS 4 ARMADILHAS DE LÁ, DUAS NÃO SE APLICAM AQUI — e é importante dizer
   por quê, pra ninguém "consertar" o que não está quebrado:
     · "o corpo vai em `data`, não em `body`" é do cliente axios da GOOD. O
       nosso `blingWrite` é fetch e manda em `body` mesmo.
     · "URL completa" também é de lá: o nosso concatena BLING_BASE.
     · a re-tentativa no 429 o `blingWrite` já faz.
   AS DUAS QUE VALEM, e que são as que erram calado:
     · o endpoint quer o **id** do produto, não o SKU;
     · o casamento tem que ser EXATO por código — pegar `lista[0]` cego lança
       no PRODUTO ERRADO, e ninguém descobre olhando a tela.

   ⚠️ ESTA É A ÚNICA PEÇA DESTE PROJETO QUE ESCREVE NO BLING, e é de mão única:
   lançamento aplicado só se desfaz com outro lançamento. Toda dúvida aqui é
   resolvida RECUSANDO.
   ══════════════════════════════════════════════════════════════════════════════ */

/* ctx: { blingGet, blingWrite, empresa } — empresa traz o depósito e o rótulo */
function criar(ctx) {
  for (const n of ['blingGet', 'blingWrite']) {
    if (typeof ctx[n] !== 'function') throw new Error('estoque-entrada: falta ' + n);
  }
  /* Codex #526 (P2, r4): um item lança até 3 chamadas ao Bling seguidas (busca, cadastro,
     POST). O lote (rotas-contagem.js) só espaçava ENTRE itens — nada espaçava as chamadas de
     DENTRO de um item, e a conta é limitada a ~3 req/s. Respostas rápidas do Bling bastavam pra
     estourar o limite sozinho, fabricando os próprios 429 que a rodada trata como falha geral.
     Paceia CADA chamada, não só o laço de fora — mesmo PAUSA_MS (350ms) usado no resto desta
     pasta pra essa mesma conta. */
  const _PAUSA_MS = Number(ctx.PAUSA_MS) || 350;
  const _sleep = typeof ctx.sleep === 'function' ? ctx.sleep : (ms => new Promise(r => setTimeout(r, ms)));
  async function blingGet(...args) { await _sleep(_PAUSA_MS); return ctx.blingGet(...args); }
  async function blingWrite(...args) { await _sleep(_PAUSA_MS); return ctx.blingWrite(...args); }

  /* acha o produto pelo código EXATO; só então tenta o EAN. A busca do Bling é
     "contém", então `lista[0]` pode ser outro produto cujo código apenas comece
     igual — `10-lisa-125mm-100` e `10-lisa-125mm-1000` convivem no catálogo dele.
     Codex #524 (P2): a v3 não tem um filtro "só exato" pra `codigo` (o `criterio` do Bling é
     outra coisa — já documentado em fragil/blingProdutos.js), então o único jeito de não perder
     o código exato é PAGINAR: um catálogo com mais de 5 (ou 100) prefixos iguais escondia o
     código certo numa página seguinte e devolvia "não encontrado" pra um produto que existe.
     Teto de 5 páginas de 100 (500 candidatos) pra não virar rajada num catálogo enorme. */
  /* `signal` (opcional, 30/11): o prazo de quem chama cancela as consultas — a aprovação da contagem não pode ficar
     presa num Bling que aceita a conexão e nunca responde (Codex #1021). Sem ele, segue como sempre foi. */
  /* 19/12 — auditoria do Codex, A008 ("a busca por EAN pode direcionar a baixa a outro produto"). Sem achar o código, um número
     de 12 a 14 dígitos caía na busca por EAN e levava O PRIMEIRO resultado que tivesse código — sem conferir se aquele produto
     tem mesmo esse EAN, nem se era o único. Um filtro ignorado pelo Bling, um EAN em dois cadastros (acontece neste catálogo)
     ou uma busca de código cortada nos 500 mandavam o lançamento pro produto errado. Agora são dois caminhos que não se
     confundem, e a resposta diz por qual veio (`via`):
       · 'codigo' — o SKU: o código EXATO. Se as 5 páginas vieram cheias sem ele, a busca é INCOMPLETA (`incompleta`) —
         não é "não encontrado", e não cai no EAN: o produto pode estar na página seguinte;
       · 'ean' — a leitura por EAN: vale UM produto só, e o cadastro dele (lido pelo id) tem que trazer ESSE EAN. Nenhum com
         o EAN = não é este produto; dois = não dá pra saber qual (recusa); a página da busca cheia = não dá pra garantir
         que é o único (recusa). O achado ainda é reconferido pelo código — e tem que dar o MESMO id.
     `op.soCodigo`: só o código exato (a reconferência do próprio EAN usa — não volta a procurar por EAN).
     O que NÃO é um "não encontrado" limpo vem marcado, pra quem chama não dizer "não existe" do que não sabe: `falhou` (uma
     consulta não respondeu), `incompleta` (há mais do que foi visto), `ean_repetido` e `divergente` (o código do produto do
     EAN leva a outro cadastro). */
  const EAN_LIMITE = 5;
  const soNumero = (v) => String(v == null ? '' : v).replace(/\D/g, '').replace(/^0+/, '');
  const temEsteEan = (det, ean) => { const a = soNumero(ean); return !!a && [det && det.gtin, det && det.gtinEmbalagem].some((g) => soNumero(g) === a); };
  async function acharProduto(sku, signal, op) {
    const comPrazo = signal ? [3, signal] : [];
    const alvo = String(sku || '').trim();
    if (!alvo) return { erro: 'sem SKU' };
    let cortada = false;

    /* Codex #524 (P2): `blingGet` já esgota as próprias tentativas antes de devolver `ok: false`
       — se chegou aqui falho, é token vencido, limite ou rede fora, não "essa página acabou".
       Tratar como página vazia (o código de antes) parava a paginação e concluía "não encontrado"
       pra um produto que existe; o operador ia tentar CORRIGIR o SKU quando o problema era a
       conexão com o Bling. Falha de consulta tem que voltar diferente de busca esgotada. */
    for (let pagina = 1; pagina <= 5; pagina++) {
      const r = await blingGet('/produtos?codigo=' + encodeURIComponent(alvo) + '&limite=100&pagina=' + pagina, ...comPrazo);
      if (!r || !r.ok) {
        return { falhou: true, erro: 'não consegui consultar o Bling pra achar ' + alvo + ' (HTTP ' + ((r && r.status) || '?') + ') — a busca falhou, o produto pode existir' };
      }
      const lista = (r.data && r.data.data) || [];
      const exato = lista.find(x => String(x.codigo || '').toUpperCase() === alvo.toUpperCase());
      if (exato && exato.id) return { produto: exato, via: 'codigo' };
      if (lista.length < 100) break;   // acabaram as páginas
      if (pagina === 5) cortada = true;   // (A008) a 5ª veio cheia: há mais candidatos que não foram vistos
    }
    if (cortada) {
      return { incompleta: true, erro: 'a busca pelo código ' + alvo + ' no Bling passou de 500 produtos parecidos sem chegar ao código exato — busca incompleta, o produto pode existir' };
    }

    if (!(op && op.soCodigo) && /^\d{12,14}$/.test(alvo)) {
      const rg = await blingGet('/produtos?gtin=' + encodeURIComponent(alvo) + '&limite=' + EAN_LIMITE, ...comPrazo);
      if (!rg || !rg.ok) {
        return { falhou: true, erro: 'não consegui consultar o Bling pelo EAN ' + alvo + ' (HTTP ' + ((rg && rg.status) || '?') + ') — a busca falhou, o produto pode existir' };
      }
      const lg = ((rg.data && rg.data.data) || []).filter(x => x && x.id);
      if (lg.length >= EAN_LIMITE) {
        return { incompleta: true, erro: 'a busca pelo EAN ' + alvo + ' devolveu ' + lg.length + ' produtos ou mais no Bling — não dá pra garantir qual é; use o código (SKU) do produto' };
      }
      /* o cadastro de cada candidato, pelo id: é ele que diz se o produto tem MESMO esse EAN (a lista da busca não garante) */
      const comEan = [];
      for (const c of lg) {
        const d = await blingGet('/produtos/' + c.id, ...comPrazo);
        const det = (d && d.ok && d.data && d.data.data) || null;
        if (!det) {
          return { falhou: true, erro: 'não consegui ler no Bling o cadastro do produto ' + (c.codigo || c.id) + ' pra conferir o EAN ' + alvo + ' (HTTP ' + ((d && d.status) || '?') + ') — a busca falhou, o produto pode existir' };
        }
        if (temEsteEan(det, alvo) && !comEan.some(x => String(x.id) === String(c.id))) comEan.push({ id: c.id, codigo: String(det.codigo || c.codigo || '') });
      }
      if (comEan.length > 1) {
        return { ean_repetido: true, erro: 'o EAN ' + alvo + ' está em mais de um produto no Bling (' + comEan.map(x => x.codigo || ('id ' + x.id)).join(', ') + ') — não dá pra saber qual; use o código (SKU) do produto' };
      }
      if (comEan.length === 1 && comEan[0].codigo) {
        const conf = await acharProduto(comEan[0].codigo, signal, { soCodigo: true });   // reconfere pelo código
        if (conf.produto) {
          if (String(conf.produto.id) !== String(comEan[0].id)) {
            return { divergente: true, erro: 'o EAN ' + alvo + ' é do produto ' + comEan[0].codigo + ' (id ' + comEan[0].id + '), mas esse código aponta pra OUTRO cadastro no Bling (id ' + conf.produto.id + ') — não uso' };
          }
          return { produto: conf.produto, via: 'ean' };
        }
        if (conf.incompleta || conf.falhou) return conf;
      }
    }
    return { erro: 'produto ' + alvo + ' não encontrado no Bling (nem por código exato, nem por EAN)' };
  }

  /* (A008) O PRODUTO DA GRAVAÇÃO É O DO CÁLCULO. Quem calculou a diferença com o saldo de um id manda esse id (`produtoId`):
     se o código hoje leva a outro cadastro (o SKU mudou de dono, o EAN caiu em outro), nada é lançado. Sem `produtoId`
     (quem lança sem ter lido saldo) vale o achado — pelas regras de acharProduto. → o texto da recusa, ou null */
  function outroProduto(ach, produtoId, sku) {
    if (produtoId == null || produtoId === '') return null;
    if (String(ach.produto.id) === String(produtoId)) return null;
    return 'o código ' + sku + ' leva hoje a outro produto no Bling (id ' + ach.produto.id + (ach.via === 'ean' ? ', achado pelo EAN' : '') + '), mas a diferença foi calculada com o saldo do id ' + produtoId + ' — nada foi lançado; atualize e confira';
  }

  /* kit e pai de grade NÃO recebem entrada: o saldo mora nos componentes/variações,
     e lançar no pai põe saldo onde ele não existe. Mesma regra da tela de contagem. */
  async function podeReceberEntrada(produtoId) {
    const d = await blingGet('/produtos/' + produtoId);
    const det = (d && d.ok && d.data && d.data.data) || null;
    /* Codex #524 (P1): falha de rede/Bling aqui devolvia "pode" — e sem `det` o chamador não
       tem como saber se é kit/pai de grade nem o custo do cadastro, e ainda assim mandava o
       POST de estoque adiante (custo nulo, tipo não conferido). O cabeçalho deste arquivo é
       claro: "toda dúvida aqui é resolvida RECUSANDO" — dúvida por falha de consulta entra na
       mesma regra. */
    if (!det) return { pode: false, sabido: false, motivo: 'falha-consulta' };
    const comps = (det.estrutura && (det.estrutura.componentes || det.estrutura.itens))
               || det.composicao || det.componentes || [];
    const fmt = String(det.formato || '').toUpperCase();
    if (Array.isArray(comps) && comps.length > 0) return { pode: false, motivo: 'kit', sabido: true, det };
    if (fmt === 'E') return { pode: false, motivo: 'kit', sabido: true, det };
    if (fmt === 'V') return { pode: false, motivo: 'pai-de-variacao', sabido: true, det };
    return { pode: true, sabido: true, det };
  }

  /* o custo do próprio cadastro: sem ele a peça entra valendo ZERO e distorce a
     margem depois. O Bling guarda em lugares diferentes conforme o produto foi
     criado — a lista de candidatos veio do código de produção do Devoluções. */
  function custoDoCadastro(det) {
    const cand = det ? [
      det.precoCusto, det.estoque && det.estoque.precoCusto, det.custo,
      det.precos && det.precos.custo, det.precos && det.precos.precoCusto,
      det.custos && det.custos.custo, det.custos && det.custos.precoCusto,
      det.fornecedor && det.fornecedor.precoCusto,
      det.fornecedores && det.fornecedores[0] && det.fornecedores[0].precoCusto,
      det.precoCompra,
    ] : [];
    for (const c of cand) {
      const n = Number(c);
      if (Number.isFinite(n) && n > 0) return n;
    }
    return null;
  }

  /* lista os depósitos, pra o dono levantar o id da empresa dele sem caçar no Bling.
     Codex #524 (P2): falha de token/rede/Bling virava lista VAZIA em silêncio — a rota que
     chama isto documenta "aqui é como se descobre o id do depósito", e reportar "não há
     depósitos" quando na verdade a consulta falhou esconde a causa real e não deixa ninguém
     corrigir. Lança pra quem chama tratar (a rota já tem try/catch pronto pra isso). */
  /* 03/12 (Codex #1096): com `signal`, a consulta é cancelável (o card de lançar tem prazo — um /depositos que nunca responde
     não fica pendurado pra sempre) */
  async function listarDepositos(signal) {
    const r = await (signal ? blingGet('/depositos?limite=100', 3, signal) : blingGet('/depositos?limite=100'));
    if (!r || !r.ok) throw new Error('não consegui consultar os depósitos no Bling (HTTP ' + ((r && r.status) || '?') + ')');
    const l = (r.data && r.data.data) || [];
    return l.map(d => ({ id: d.id, descricao: d.descricao || d.nome || '', situacao: d.situacao }));
  }

  /* A ENTRADA. Devolve sempre um motivo legível: quem vê isto é o dono decidindo
     se relança, não um log. */
  /* Codex #526 (P1): `blingGet` não tem timeout. Uma conexão que nunca responde deixava o
     `await` pendurado pra sempre — a rodada em lote não chegava à limpeza das reservas, e os
     itens ficavam travados até a reserva expirar, com a página do dono esperando eternamente.
     Teto de 45s por item: o suficiente pra uma chamada lenta, curto o bastante pra o lote não
     morrer em cima de um item. */
  function comTeto(promessa, ms, oQue) {
    let t;
    return Promise.race([
      promessa,
      new Promise((_, rej) => { t = setTimeout(() => rej(new Error('tempo esgotado ' + oQue)), ms); }),
    ]).finally(() => clearTimeout(t));
  }

  async function entrada({ sku, quantidade, observacao, depositoId, produtoId }) {
    const qtd = Number(quantidade);
    if (!Number.isFinite(qtd) || qtd <= 0 || Math.floor(qtd) !== qtd) {
      return { ok: false, erro: 'quantidade inválida' };
    }
    if (!depositoId) {
      return { ok: false, erro: 'depósito não configurado para esta empresa — sem ele o Bling recusa ou lança no lugar errado' };
    }

    let ach;
    try { ach = await comTeto(acharProduto(sku), 45000, 'ao procurar o produto'); }
    catch (e) { return { ok: false, erro: String(e.message || e) + ' — nada foi lançado' }; }
    if (!ach.produto) return { ok: false, erro: ach.erro };
    { const outro = outroProduto(ach, produtoId, sku); if (outro) return { ok: false, erro: outro }; }

    let chk;
    try { chk = await comTeto(podeReceberEntrada(ach.produto.id), 45000, 'ao ler o cadastro'); }
    catch (e) { return { ok: false, erro: String(e.message || e) + ' — nada foi lançado' }; }
    if (!chk.pode) {
      let erro;
      if (chk.motivo === 'pai-de-variacao') erro = 'esse SKU é o PAI da grade — o saldo mora nas variações, lançar aqui não soma em lugar nenhum';
      else if (chk.motivo === 'falha-consulta') erro = 'não consegui confirmar no Bling se este produto é kit ou pai de grade — não lanço sem essa confirmação';
      else erro = 'esse SKU é um KIT — o saldo mora nos componentes, lançar aqui não soma em lugar nenhum';
      return { ok: false, erro };
    }

    const corpo = {
      produto: { id: ach.produto.id },
      deposito: { id: Number(depositoId) },
      operacao: 'E',
      quantidade: qtd,
      observacoes: String(observacao || 'Entrada pela tela de contagem').slice(0, 200),
    };
    const custo = custoDoCadastro(chk.det);
    /* Codex #524 (P1): sem custo resolvido, o corpo antes seguia pro POST só sem os campos de
       preço — e o Bling lança a peça valendo ZERO, exatamente o que o comentário da função acima
       diz que "distorce a margem depois". O cabeçalho do arquivo é claro: dúvida aqui é RECUSA,
       não "manda mesmo assim e deixa o custo pra lá". */
    if (custo == null) {
      return { ok: false, erro: 'não achei o custo deste produto no cadastro do Bling — não lanço sem custo, a peça entraria valendo ZERO' };
    }
    corpo.precoUnitario = custo; corpo.custo = custo; corpo.preco = custo;

    /* Codex #524 (P1): sem `semRetryDeRede`, uma exceção de rede aqui faria o blingWrite
       REPETIR o POST — mas isto cria um lançamento no Bling, não é idempotente. Se o Bling
       processou o primeiro e só a resposta se perdeu, a repetição dobra o estoque. Com a opção,
       uma falha de rede vira resultado AMBÍGUO (r.ambiguo), tratado abaixo como recusa que exige
       conferência manual — nunca como "tenta de novo sozinho". */
    let r;
    try { r = await comTeto(blingWrite('POST', '/estoques', corpo, { semRetryDeRede: true }), 45000, 'ao lançar no estoque'); }
    catch (e) {
      /* ⚠️ AQUI "tempo esgotado" NÃO é "nada foi lançado": o POST pode ter sido processado e só
         a resposta ter se perdido. Dizer que não entrou levaria o dono a lançar de novo e
         duplicar o estoque. Marca como AMBÍGUO, pra quem chama nunca reapresentar sozinho. */
      return {
        ok: false, ambiguo: true,
        erro: 'a resposta do Bling não chegou a tempo — NÃO SEI se a entrada foi registrada. Confira no Bling antes de lançar de novo.',
      };
    }
    if (!r || !r.ok) {
      if (r && r.ambiguo) {
        /* Codex #526 (P1, r4): esta devolução perdia o `ambiguo: true` que o `blingWrite`
           mandou — `aplicarUm` só marca `ultima_falha_ambigua` (e tira o item da fila
           automática do lote) quando VÊ a marca aqui. Sem ela, o item ambíguo voltava a
           entrar na fila da rodada seguinte e podia somar DE NOVO um lançamento que talvez
           já tivesse entrado no Bling. */
        return {
          ok: false, ambiguo: true,
          erro: 'não recebi confirmação do Bling (falha de rede) — CONFIRA MANUALMENTE no Bling se este lançamento já foi feito antes de tentar de novo, pra não duplicar o estoque',
        };
      }
      /* o MOTIVO REAL do Bling, não "falhou": é o que permite decidir se relança */
      let motivo = '';
      try {
        const d = (r && (r.data || r.error)) || {};
        motivo = (d.error && (d.error.description || d.error.message))
              || (d.error && d.error.fields && d.error.fields[0] && (d.error.fields[0].msg || d.error.fields[0].message))
              || (r && r.raw) || '';
      } catch (e) {}
      /* status 0 / sem status = a requisição não obteve resposta. Com `semRetryDeRede` não há
         repetição, mas TAMBÉM não dá pra afirmar que o Bling não processou: é ambíguo, e quem
         chama não pode reapresentar sozinho. Uma recusa com status (400, 422…) é conclusiva.
         05/12 — o ERRO DO LADO DO BLING (5xx) também é incerto: o Bling pode ter gravado a entrada e só depois falhado ao
         responder. Tratado como recusa, a aprovação do galpão voltava a "pendente" e deixava aprovar de novo — a entrada
         entrava duas vezes (achado da revisão do GPT, 05/12, conferido no código). Agora: "NÃO SEI", e quem chama manda
         conferir no Bling antes de qualquer novo lançamento */
      const semResposta = !r || !r.status, doLadoDoBling = !semResposta && r.status >= 500;
      return {
        ok: false,
        ambiguo: semResposta || doLadoDoBling,
        erro: (semResposta ? 'não obtive resposta do Bling — NÃO SEI se a entrada foi registrada. Confira antes de lançar de novo. '
          : doLadoDoBling ? 'o Bling deu erro do lado dele — NÃO SEI se a entrada foi registrada. Confira antes de lançar de novo. ' : '') +
              (doLadoDoBling ? 'o Bling respondeu com erro (HTTP ' : 'o Bling recusou (HTTP ') + ((r && r.status) || '?') + ')' + (motivo ? ': ' + String(motivo).slice(0, 300) : ''),
      };
    }
    return {
      ok: true,
      produto_id: ach.produto.id,
      deposito: String(depositoId),
      quantidade: qtd,
      custo,
      link: 'https://www.bling.com.br/estoque.php?buscaid=' + ach.produto.id,
    };
  }

  /* 30/11 — A SAÍDA (a aprovação da contagem do galpão: contou MENOS do que o Bling tem). Mesmas travas da entrada —
     código exato, kit/pai de grade recusados, depósito obrigatório, POST sem repetição sozinha, resposta perdida =
     AMBÍGUO (nunca "não entrou") —, operação 'S'. Não exige custo: a saída não valora a peça que sai. */
  async function saida({ sku, quantidade, observacao, depositoId, produtoId }) {
    const qtd = Number(quantidade);
    if (!Number.isFinite(qtd) || qtd <= 0 || Math.floor(qtd) !== qtd) return { ok: false, erro: 'quantidade inválida' };
    if (!depositoId) return { ok: false, erro: 'depósito não configurado para esta empresa — sem ele o Bling recusa ou lança no lugar errado' };
    let ach;
    try { ach = await comTeto(acharProduto(sku), 45000, 'ao procurar o produto'); }
    catch (e) { return { ok: false, erro: String(e.message || e) + ' — nada foi lançado' }; }
    if (!ach.produto) return { ok: false, erro: ach.erro };
    { const outro = outroProduto(ach, produtoId, sku); if (outro) return { ok: false, erro: outro }; }
    let chk;
    try { chk = await comTeto(podeReceberEntrada(ach.produto.id), 45000, 'ao ler o cadastro'); }
    catch (e) { return { ok: false, erro: String(e.message || e) + ' — nada foi lançado' }; }
    if (!chk.pode) {
      return { ok: false, erro: chk.motivo === 'pai-de-variacao' ? 'esse SKU é o PAI da grade — o saldo mora nas variações'
        : chk.motivo === 'falha-consulta' ? 'não consegui confirmar no Bling se este produto é kit ou pai de grade — não lanço sem essa confirmação'
          : 'esse SKU é um KIT — o saldo mora nos componentes' };
    }
    const corpo = { produto: { id: ach.produto.id }, deposito: { id: Number(depositoId) }, operacao: 'S', quantidade: qtd,
      observacoes: String(observacao || 'Saída pela aprovação da contagem').slice(0, 200) };
    let r;
    try { r = await comTeto(blingWrite('POST', '/estoques', corpo, { semRetryDeRede: true }), 45000, 'ao lançar no estoque'); }
    catch (e) { return { ok: false, ambiguo: true, erro: 'a resposta do Bling não chegou a tempo — NÃO SEI se a saída foi registrada. Confira no Bling antes de lançar de novo.' }; }
    if (!r || !r.ok) {
      if (r && r.ambiguo) return { ok: false, ambiguo: true, erro: 'não recebi confirmação do Bling (falha de rede) — CONFIRA MANUALMENTE no Bling se esta saída já foi feita antes de tentar de novo' };
      let motivo = '';
      try { const d = (r && (r.data || r.error)) || {}; motivo = (d.error && (d.error.description || d.error.message)) || (r && r.raw) || ''; } catch (e) { motivo = ''; }
      /* (05/12: o 5xx também é incerto — ver a entrada) */
      const semResposta = !r || !r.status, doLadoDoBling = !semResposta && r.status >= 500;
      return { ok: false, ambiguo: semResposta || doLadoDoBling,
        erro: (semResposta ? 'não obtive resposta do Bling — NÃO SEI se a saída foi registrada. Confira antes de lançar de novo. '
          : doLadoDoBling ? 'o Bling deu erro do lado dele — NÃO SEI se a saída foi registrada. Confira antes de lançar de novo. ' : '') +
              (doLadoDoBling ? 'o Bling respondeu com erro (HTTP ' : 'o Bling recusou (HTTP ') + ((r && r.status) || '?') + ')' + (motivo ? ': ' + String(motivo).slice(0, 300) : '') };
    }
    return { ok: true, produto_id: ach.produto.id, deposito: String(depositoId), quantidade: qtd, link: 'https://www.bling.com.br/estoque.php?buscaid=' + ach.produto.id };
  }

  /* 30/11 — o saldo FÍSICO de cada produto NO DEPÓSITO da empresa (a aprovação compara a contagem com ele e lança a
     diferença nele). Em lote, 40 por chamada. Lê o total do depósito pedido; se vier a lista de depósitos, o do id
     certo. Produto sem número legível fica FORA do mapa — sem saldo não há diferença pra aprovar (número errado é pior
     que ausente). → { ok, saldos: { <idProduto>: físico } } | { ok:false, erro } */
  async function saldosNoDeposito(ids, depositoId, signal) {
    if (!depositoId) return { ok: false, erro: 'depósito não configurado para esta empresa' };
    const lista = [...new Set((ids || []).map(String).filter((x) => /^\d+$/.test(x)))];
    const saldos = {};
    for (let i = 0; i < lista.length; i += 40) {
      const qs = lista.slice(i, i + 40).map((id) => 'idsProdutos[]=' + id).join('&');
      const r = await (signal ? blingGet('/estoques/saldos/' + encodeURIComponent(depositoId) + '?' + qs, 3, signal) : blingGet('/estoques/saldos/' + encodeURIComponent(depositoId) + '?' + qs));
      const arr = r && r.ok && r.data && Array.isArray(r.data.data) ? r.data.data : null;
      if (!arr) return { ok: false, erro: 'não consegui ler o saldo no Bling (HTTP ' + ((r && r.status) || '?') + ')' };
      for (const e of arr) {
        const pid = e && e.produto && e.produto.id;
        if (pid == null) continue;
        let v = null;
        const deps = Array.isArray(e.depositos) ? e.depositos : null;
        if (deps) { const d = deps.find((x) => x && String(x.id) === String(depositoId)); v = d ? d.saldoFisico : null; }
        else v = e.saldoFisicoTotal;
        if (v != null && v !== '' && Number.isFinite(Number(v))) saldos[String(pid)] = Number(v);
      }
    }
    return { ok: true, saldos };
  }

  return { entrada, saida, saldosNoDeposito, acharProduto, podeReceberEntrada, listarDepositos, custoDoCadastro };
}

module.exports = { criar };
