'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   AS CONSULTAS DO CONECTOR DE LEITURA (23/12/2026) — o que o Claude pode perguntar ao sistema. As três empresas.

   O dono: "Nao é melhor criar um acesso ao dashboard checkout etc tudo nosso só com visao sem edição?" … "As 3 d uma vez"
   (dashboard, checkout e saúde). A porta e a senha são de `lib/conector-leitura.js`; aqui está só O QUE dá pra ler.

   TRÊS GRUPOS, todos de LEITURA:
     1. DASHBOARD — as consultas do chat de análise (`lib/checkout/chat-analise.js` e `chat-olhos.js`), sem tirar nem pôr:
        totais do período, comparação, ranking, item, Ads, reputação, anúncios, saúde da conta. O conector NÃO refaz conta
        nenhuma: pede a consulta à rota do chat DAQUELA empresa (`<prefixo>/chat-analise`, modo `{ consulta, entrada }`),
        por dentro do próprio processo. É o mesmo número da tela.
     2. CHECKOUT — a fila do galpão (`expedicao_do_galpao`, do chat) e as notas travadas (`<prefixo>/nf-travadas`).
     3. SAÚDE — o porteiro do Bling, o canário de tokens, a rodada das notas do Magalu Full e a vigia do ML Full.

   O QUE FICA DE FORA, DE PROPÓSITO:
     · `estoque_atual` (a única consulta do chat que vai ao Bling ao vivo): a cota do Bling é da conta, e o conector não
       gasta nada dela. Sai do catálogo E vai no `sem` do pedido — a rota do chat também recusa.
     · o texto do erro que o marketplace mandou na nota travada (pode trazer documento ou endereço do cliente): vai o
       motivo já classificado e o que fazer, que é o que a tela do galpão mostra.
     · qualquer rota que grava. A lista de caminhos chamados por dentro é FECHADA (`CAMINHOS_PERMITIDOS`): `chat-analise`
       (só com `consulta`), `nf-travadas` (só GET, sem `?resolver=`) e `historico-linhas` (só GET, com as datas, o canal e a
       página conferidos aqui — o campo de busca por texto da rota não é oferecido).
     4. PEDIDO A PEDIDO (23/12, depois da 1ª conferência com o Jodda: o total do mês fechava em 0,16% e os canais não — "ok
        investigar", o dono): `pedidos_do_periodo` lê a MESMA lista do dashboard (`<prefixo>/historico-linhas`): o número do
        pedido no marketplace, os itens, o valor, a comissão, o frete, a margem, a FONTE da comissão/frete (real, estimado,
        ausente — a origem do número) e se a margem do pedido está incompleta (outra coisa: a fonte ausente pode ter margem). Sem nome, documento nem endereço de cliente — a rota não tem esses campos.

     6. AS VENDAS QUE O SISTEMA RECRIOU NO BLING (25/12, o dono: "Claude conector sim, vc consegue acessar"): `vendas_recriadas` lê o
        histórico do conserto do canário (`<prefixo>/canario-estado?completo=1`, só GET): o que ele criou sozinho, com o número do pedido
        no Bling, e o que não criou e por quê — sem o corpo da resposta do Bling (pode trazer dado do cliente).
     5. A MARGEM DE CADA ANÚNCIO DO ML (25/12): `margem_por_anuncio` lê a aba Margem da página dos agentes (`<prefixo>/agentes-margem`, só GET; a
        conta é de `lib/ml-anuncios-margem`, sobre a foto que a madrugada guardou): nada vai ao Mercado Livre, e a leitura NÃO se dispara daqui.

     8. QUEM ENTROU E QUEM MEXEU (26/12): `quem_entrou` (lib/conector-leitura-acessos) lê `<prefixo>/quem-mexeu` (só GET) e o registro de logins.
     9. O PACOTE SAIU DO GALPÃO? (26/12): `saida_na_expedicao` (lib/conector-leitura-expedicao) lê `<prefixo>/expedicao-saida` (só GET): os últimos 7 dias, ou um pedido.
     10. O QUE HÁ NO FINANCEIRO (26/12): `financeiro_guardado` (lib/conector-leitura-financas) lê `<prefixo>/financas-consulta` (só GET): sem o nome dos arquivos.
     11. AS OUTRAS TELAS (26/12): `ler_tela` (lib/conector-leitura-telas): uma lista fechada de rotas de leitura (DRE, agentes, estoque do dia, rotinas), só GET, com os filtros conferidos.
     7. O QUE O MAGALU COBROU (25/12): `vendas_magalu` lê o cofre do Magalu direto do disco (lib/conector-leitura-magalu).
     13. OS ANÚNCIOS NO BLING (28/12): `anuncios_no_bling` (lib/conector-leitura-anuncios-bling) — vai ao Bling, um SKU por vez, só leitura.
     12. O EXTRATO DA LEROY (28/12): `extrato_leroy` (lib/conector-leitura-leroy) lê o último extrato guardado (lib/checkout/mirakl-extrato).

   COMO CHAMA POR DENTRO: `chamar(metodo, caminho, corpo)` — no serviço de verdade é um pedido ao próprio processo
   (127.0.0.1) com a chave de admin no cabeçalho; a chave nunca entra na resposta (e a rede da saída a cobre). Sem a
   ADMIN_KEY no ambiente, as consultas das empresas respondem "não disponível".
   ───────────────────────────────────────────────────────────────────────────── */

const MAGALU = require('./conector-leitura-magalu');
const ACESSOS = require('./conector-leitura-acessos');
const LEROY = require('./conector-leitura-leroy');
const ANBLING = require('./conector-leitura-anuncios-bling');
const SAIDA = require('./conector-leitura-expedicao');
const FINANCAS = require('./conector-leitura-financas');
const TELAS = require('./conector-leitura-telas');
const SEM_BLING = ['estoque_atual'];
const CAMINHOS_PERMITIDOS = ['chat-analise', 'nf-travadas', 'historico-linhas', 'agentes-margem', 'canario-estado', 'quem-mexeu', 'expedicao-saida', 'financas-consulta'].concat(Object.values(TELAS.TELAS).map((t) => t.rota));
const PEDIDOS_MAX_DIAS = 31;        /* o período de uma consulta de pedidos (a rota pagina de 200 em 200 pedidos) */
const PEDIDOS_POR_PAGINA = 200;
const SITUACOES_DA_MARGEM = ['prejuizo', 'abaixo', 'ok', 'sem_conta'], ANUNCIOS_POR_PAGINA = 100;
const PRAZO_MS = 170000;   /* a leitura do histórico tem 160 s de cinto (chat-analise); o pedido por dentro espera um pouco mais */

function criar(o) {
  o = o || {};
  for (const n of ['empresas', 'chamar']) if (typeof o[n] !== 'function') throw new Error('lib/conector-leitura-consultas: falta ' + n);
  const C = o.chat || require('./checkout/chat-analise');
  const OLHOS = o.olhos || require('./checkout/chat-olhos');

  /* as empresas de AGORA (o contrato e o que o deploy ligou): [{ id, nome, prefixo, aliases }] */
  const lojas = () => (o.empresas() || []).filter((e) => e && e.id && e.prefixo);
  const achar = (v) => { const n = String(v == null ? '' : v).toLowerCase().trim(); return lojas().find((e) => e.id === n || (e.aliases || []).map((a) => String(a).toLowerCase()).includes(n)) || null; };
  const propEmpresa = () => ({ type: 'string', enum: lojas().map((e) => e.id), description: 'a empresa: ' + lojas().map((e) => e.id + ' (' + e.nome + ')').join(', ') });

  const doChat = () => C.FERRAMENTAS.concat(OLHOS.FERRAMENTAS).filter((f) => !SEM_BLING.includes(f.name));

  function catalogo() {
    const emp = propEmpresa();
    const lista = doChat().map((f) => ({ name: f.name, description: f.description,
      inputSchema: { type: 'object', properties: Object.assign({ empresa: emp }, (f.input_schema && f.input_schema.properties) || {}), required: ['empresa'].concat((f.input_schema && f.input_schema.required) || []) } }));
    lista.unshift({ name: 'empresas', description: 'As empresas que este conector enxerga (id e nome). Chame primeiro: o id é o que as outras consultas pedem em `empresa`.',
      inputSchema: { type: 'object', properties: {}, required: [] } });
    lista.push({ name: 'notas_travadas', description: 'As notas fiscais que o marketplace recusou e a rotina parou de tentar (o aviso vermelho do checkout do galpão): o número da nota, o motivo já classificado, o que fazer, desde quando e quantas tentativas. Sem dado de cliente.',
      inputSchema: { type: 'object', properties: { empresa: emp }, required: ['empresa'] } });
    lista.push({ name: 'pedidos_do_periodo', description: 'Os pedidos de um período (até ' + PEDIDOS_MAX_DIAS + ' dias), um por linha, como a lista de vendas do dashboard: o número do pedido no marketplace, o dia, o canal, os itens (SKU e quantidade), o valor dos produtos, o valor da nota, o custo, a comissão, o frete pago pelo vendedor, o imposto, a margem e a fonte da comissão/frete (real, estimado ou ausente). Use pra conferir pedido a pedido — por exemplo contra outro sistema — ou pra achar quais vendas estão com a origem da comissão/frete não confirmada e quais estão com a margem incompleta (são duas coisas: leia o `leia` da resposta). Vem em páginas de ' + PEDIDOS_POR_PAGINA + ' pedidos (`pagina`). Sem dado de cliente.',
      inputSchema: { type: 'object', properties: { empresa: emp, de: { type: 'string', description: 'primeiro dia, AAAA-MM-DD' }, ate: { type: 'string', description: 'último dia (incluído), AAAA-MM-DD' },
        canal: { type: 'string', description: 'só um canal: ml, shopee, magalu, tiktok, amazon, madeira… (como o resumo_periodo mostra em por_canal); sem ele, todos' }, pagina: { type: 'integer', description: 'a página (começa em 1)' } }, required: ['empresa', 'de', 'ate'] } });
    lista.push({ name: 'margem_por_anuncio', description: 'Quanto sobra de 1 unidade de cada anúncio ativo do Mercado Livre no preço do dia da leitura (já com a promoção): preço, custo, tarifa que o ML respondeu, frete no peso que ele cobrou nas vendas reais e imposto; a pior margem primeiro, e o que falta quando não dá pra calcular. É a aba Margem da página dos agentes. Não inclui Ads, afiliados, devolução, embalagem, armazenagem do Full nem a entrega pelo Flex. Vem em páginas de ' + ANUNCIOS_POR_PAGINA + ' (`pagina`).',
      inputSchema: { type: 'object', properties: { empresa: emp, situacao: { type: 'string', enum: SITUACOES_DA_MARGEM, description: 'só uma situação: prejuizo, abaixo (da margem mínima configurada), ok, sem_conta (falta algum dado)' }, sku: { type: 'string', description: 'só este SKU' }, pagina: { type: 'integer', description: 'a página (começa em 1)' } }, required: ['empresa'] } });
    lista.push({ name: 'vendas_recriadas', description: 'As vendas do Mercado Livre que não chegaram ao Bling e o sistema recriou SOZINHO de madrugada (o conserto do canário): quando, o número da venda e o número do pedido criado no Bling; e as que ele não criou, com o motivo. Use pra conferir pedido criado automaticamente (produto, quantidade, repetido). Sem dado de cliente.',
      inputSchema: { type: 'object', properties: { empresa: emp }, required: ['empresa'] } });
    lista.push(MAGALU.ficha(emp));
    lista.push(LEROY.ficha(emp));
    lista.push(ANBLING.ficha(emp));
    lista.push(ACESSOS.ficha(emp));
    lista.push(SAIDA.ficha(emp));
    lista.push(FINANCAS.ficha(emp));
    lista.push(TELAS.ficha(emp));
    lista.push({ name: 'saude_do_sistema', description: 'A saúde do serviço e das rotinas AGORA: a memória (o uso, o teto, o maior uso e as quedas do serviço, com o que rodava), o porteiro da cota do Bling de cada empresa (pausa por 429, chamadas do dia, quem gastou), o canário dos tokens do Bling (qual módulo está com o login quebrado), o que cada rotina de depois do deploy respondeu, a última rodada das notas do Magalu Full até onde a vigia do ML Full já cobriu, se o backup dos dados está saindo, se o e-mail do código da coleta do ML saiu (e por que não) e os sinais da extensão Toolbox. Só estado — não dispara nada.',
      inputSchema: { type: 'object', properties: {}, required: [] } });
    return lista;
  }

  async function porDentro(metodo, loja, rota, corpo, consulta) {
    if (!CAMINHOS_PERMITIDOS.includes(rota)) throw new Error('caminho fora da lista do conector');
    /* os parâmetros da consulta são montados AQUI, com valores já conferidos por quem chama — nunca o texto que veio do Claude */
    const qs = consulta ? '?' + new URLSearchParams(consulta).toString() : '';
    const r = await o.chamar(metodo, loja.prefixo + '/' + rota + qs, corpo, PRAZO_MS);
    if (!r || r.status !== 200 || !r.corpo || typeof r.corpo !== 'object') {
      const dito = r && r.corpo && typeof r.corpo === 'object' ? (r.corpo.erro || r.corpo.error) : null;
      return { falhou: true, status: (r && r.status) || null, dito: !!dito && !/^(not found|não encontrado)$/.test(String(dito)), ilegivel: !!(r && r.corpo && r.corpo.ilegivel), erro: 'a loja não respondeu a consulta' + (r && r.status ? ' (HTTP ' + r.status + ')' : '') + (dito ? ': ' + String(dito).slice(0, 200) : '') };
    }
    return { corpo: r.corpo };
  }

  async function executar(nome, args) {
    args = (args && typeof args === 'object' && !Array.isArray(args)) ? args : {};
    if (nome === 'empresas') return { ok: true, empresas: lojas().map((e) => ({ id: e.id, nome: e.nome })) };
    if (nome === 'saude_do_sistema') return Object.assign({ ok: true }, typeof o.saude === 'function' ? await o.saude(lojas()) : { disponivel: false, motivo: 'a saúde não está ligada neste serviço' });

    const ehDoChat = doChat().some((f) => f.name === nome);
    if (!ehDoChat && nome !== 'notas_travadas' && nome !== 'pedidos_do_periodo' && nome !== 'margem_por_anuncio' && nome !== 'vendas_recriadas' && nome !== MAGALU.NOME && nome !== LEROY.NOME && nome !== ANBLING.NOME && nome !== ACESSOS.NOME && nome !== SAIDA.NOME && nome !== FINANCAS.NOME && nome !== TELAS.NOME) return { ok: false, erro: 'consulta desconhecida' };
    const loja = achar(args.empresa);
    if (!loja) return { ok: false, erro: 'diga a empresa: ' + lojas().map((e) => e.id).join(', ') };

    if (nome === LEROY.NOME) return LEROY.consultar({ id: loja.id, chave: require('./checkout/config-empresa').configCheckout(loja.id).loja, pagina: args && args.pagina, guardado: o.extratoLeroy });
    if (nome === ANBLING.NOME) return ANBLING.consultar({ id: loja.id, sku: args.sku, acessos: o.acessosBling, lojasML: o.lojasML });
    if (nome === MAGALU.NOME) return MAGALU.consultar({ id: loja.id, cofreId: require('./checkout/config-empresa').configCheckout(loja.id).loja, args, cofre: o.cofreMagalu || require('./magalu-financeiro-cofre').criarCofre() });

    if (nome === SAIDA.NOME) {
      const q = SAIDA.pedir(args); if (q.erro) return { ok: false, empresa: loja.id, erro: q.erro };
      const r = await porDentro('GET', loja, 'expedicao-saida', null, q.consulta);
      return r.falhou ? { ok: false, empresa: loja.id, erro: r.erro } : SAIDA.montar(loja.id, r.corpo, q.consulta);
    }

    if (nome === TELAS.NOME) {
      const q = TELAS.pedir(args); if (q.erro) return { ok: false, empresa: loja.id, erro: q.erro };
      const r = await porDentro('GET', loja, q.rota, null, q.consulta);
      /* 404 sem explicação = a loja não tem esta tela (o DRE da GOOD, por exemplo): não é "nada lá" */
      if (r.falhou) return { ok: false, empresa: loja.id, tela: q.tela, erro: r.status === 404 && !r.dito ? 'esta empresa não tem esta tela ligada' : r.erro };
      return TELAS.montar(loja.id, r.corpo, q);
    }

    if (nome === FINANCAS.NOME) {
      const q = FINANCAS.pedir(args); if (q.erro) return { ok: false, empresa: loja.id, erro: q.erro };
      const r = await porDentro('GET', loja, 'financas-consulta', null, q.consulta);
      /* a loja sem DRE não tem a rota (404, de propósito): não é "nada guardado" */
      if (r.falhou) return { ok: false, empresa: loja.id, erro: r.status === 404 ? 'esta empresa não tem o Financeiro ligado (ele fica junto do DRE)' : r.erro };
      return FINANCAS.montar(loja.id, r.corpo, q);
    }

    if (nome === ACESSOS.NOME) {
      const r = await porDentro('GET', loja, 'quem-mexeu', null);
      if (r.falhou || r.corpo.ok !== true || !Array.isArray(r.corpo.nomes)) return { ok: false, empresa: loja.id, erro: r.erro || 'os registros desta loja não vieram' };
      return ACESSOS.montar({ id: loja.id, prefixo: loja.prefixo, mexeu: r.corpo, registro: (o.acessos || require('./acessos-registro')).ler(), pagina: args.pagina, celulares: (o.sessoes || require('./checkout/sessao-operador')).celularesAbertos() });
    }

    if (nome === 'notas_travadas') {
      const r = await porDentro('GET', loja, 'nf-travadas', null);
      if (r.falhou) return { ok: false, empresa: loja.id, erro: r.ilegivel ? 'a lista de notas travadas desta loja existe e não deu pra ler (arquivo ilegível) — não é "nenhuma nota travada"' : r.erro };
      if (r.corpo.ok !== true || !Array.isArray(r.corpo.travadas)) return { ok: false, empresa: loja.id, erro: 'a lista de notas travadas não veio' };
      return { ok: true, empresa: loja.id, total: r.corpo.travadas.length,
        travadas: r.corpo.travadas.map((t) => ({ numero: t && t.numero != null ? t.numero : null, motivo: (t && t.motivo) || null, como_resolver: (t && t.como_resolver) || null,
          desde: (t && t.desde) || null, tentativas: t && t.tentativas != null ? t.tentativas : null, ultima: (t && t.ultima) || null })),
        regime_das_notas: r.corpo.regime || null,
        leia: 'São as notas que o marketplace recusou por erro que só mão humana resolve (cancelar, corrigir e reemitir no Bling), as paradas em "Consultar situação" e as que estão no regime tributário errado (o `motivo` diz se a nota valeu ou se está rejeitada, bloqueada ou pendente). Lista vazia = nenhuma agora. `regime_das_notas`: no último ciclo, quantas notas dos pedidos que estão no checkout saíram no regime certo, quantas têm aviso de regime errado e de quantas ainda não se leu o regime (essas não são "certas") e quantas são de antes da mudança de regime (`de_antes`, não se releem); null = não conferido.' };
    }

    if (nome === 'vendas_recriadas') {
      const r = await porDentro('GET', loja, 'canario-estado', null, { completo: '1' });
      if (r.falhou) return { ok: false, empresa: loja.id, erro: r.erro };
      if (r.corpo.ok !== true || !Array.isArray(r.corpo.historico)) return { ok: false, empresa: loja.id, erro: 'o histórico do conserto não veio' };
      if (r.corpo.historico_ilegivel) return { ok: false, empresa: loja.id, erro: 'o histórico do conserto desta loja existe e não deu pra ler (arquivo ilegível) — não é "nada foi recriado"' };
      const H = r.corpo.historico.filter((h) => h && typeof h === 'object'), l = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []), t = (v) => (v == null ? null : String(v).slice(0, 40));
      /* a mensagem de erro pode levar o corpo da resposta do Bling, com dado do cliente: vai até o código HTTP */
      const motivo = (v) => (v == null ? null : String(v).replace(/(HTTP \d+):[\s\S]*$/, '$1').slice(0, 300));
      const criadas = H.flatMap((h) => l(h.criados).map((x) => ({ em: h.quando || null, canal: t(x.canal), venda: t(x.venda), pedido_no_bling: t(x.pedido) })));
      /* Codex #1896: "pode ter criado" é o que impede alguém de criar de novo — vai num campo dele, não some com o corpo da resposta */
      const naoCriadas = H.flatMap((h) => l(h.erros).map((x) => ({ em: h.quando || null, canal: t(x.canal), venda: t(x.venda), pode_ter_criado: typeof x.incerto === 'boolean' ? x.incerto : null, motivo: motivo(x.erro) })));
      /* … e o que ele nem tentou: venda demais faltando, cara de integração caída, ou a criação automática desligada */
      const semTentar = H.flatMap((h) => l(h.nao_automatico).map((x) => ({ em: h.quando || null, canal: t(x.canal), faltando: x.faltando != null ? x.faltando : null, de: x.de != null ? x.de : null, motivo: motivo(x.motivo) })));
      /* as que ele pulou, com o motivo de cada uma: "já está no Bling" (confirmado) não é o mesmo que "é do carrinho de outra venda" */
      const puladas = H.flatMap((h) => l(h.pulados).map((x) => ({ em: h.quando || null, canal: t(x.canal), venda: t(x.venda), motivo: motivo(x.motivo) })));
      return { ok: true, empresa: loja.id, registros: H.length, registro_mais_antigo: H.length ? H[H.length - 1].quando || null : null, total_criadas: criadas.length, criadas, total_nao_criadas: naoCriadas.length, nao_criadas: naoCriadas.slice(0, 200), total_sem_tentar: semTentar.length, sem_tentar: semTentar.slice(0, 200), total_puladas: puladas.length, puladas: puladas.slice(0, 200),
        leia: 'O sistema guarda os últimos 200 registros do conserto. "criadas" = pedidos que ele criou sozinho no Bling (as Observações do pedido começam com "[TESTE API]"). Até 25/12/2026 ele criava sem confirmar produto, carrinho, cliente e endereço (PRs #1871 e #1883): os de antes precisam ser conferidos no Bling. "pode_ter_criado": true = o Bling não respondeu se criou: procure a venda lá ANTES de criar à mão; null = registro antigo, que não guardava isso: trate como "pode ter criado". "puladas" = o motivo diz se já estava no Bling ou se é do mesmo carrinho de outra venda da lista (aí vale o resultado daquela). Cada lista traz até 200; os totais são os de verdade. "sem_tentar" = rodadas em que ele não tentou criar nada daquele canal (venda demais faltando, integração caída ou criação desligada). "nao_criadas" repete a mesma venda a cada madrugada em que ela seguiu faltando.' };
    }

    if (nome === 'margem_por_anuncio') {
      const situacao = args.situacao == null || args.situacao === '' ? null : String(args.situacao), sku = args.sku == null ? '' : String(args.sku).trim().toUpperCase(), pagina = args.pagina == null ? 1 : Number(args.pagina);
      if (situacao && !SITUACOES_DA_MARGEM.includes(situacao)) return { ok: false, empresa: loja.id, erro: '`situacao` é uma destas: ' + SITUACOES_DA_MARGEM.join(', ') };
      if (!Number.isInteger(pagina) || pagina < 1) return { ok: false, empresa: loja.id, erro: '`pagina` é um número inteiro, de 1 em diante' };
      const r = await porDentro('GET', loja, 'agentes-margem', null);
      if (r.falhou) return { ok: false, empresa: loja.id, erro: r.erro };
      const M = r.corpo;
      if (M.ok !== true || !Array.isArray(M.linhas)) return { ok: false, empresa: loja.id, erro: 'a margem dos anúncios não veio' };
      const tentativa = M.tentativa ? { inicio: M.tentativa.inicio || null, erro: M.tentativa.erro ? String(M.tentativa.erro).slice(0, 200) : null } : null, base = { empresa: loja.id, leitura_liberada: M.autorizada === true, lendo_agora: M.rodando === true, ultima_tentativa: tentativa };
      if (!M.dia) return Object.assign({ ok: true, disponivel: false, motivo: M.autorizada === true ? 'os anúncios desta empresa ainda não foram lidos (a leitura é de madrugada, ou no botão da aba Margem)' : 'a leitura dos anúncios não está liberada pra esta empresa' }, base);
      const hoje = typeof o.hoje === 'function' ? o.hoje() : C.hojeSP(), avisos = [];
      if (M.dia !== hoje) avisos.push('Os preços e as tarifas são do dia ' + M.dia + ', não de hoje (' + hoje + '): preço e promoção podem ter mudado.');
      if (tentativa && tentativa.erro && !base.lendo_agora) avisos.push('A última leitura falhou (' + tentativa.erro + '): os números são da anterior.');
      if (M.nao_lidos > 0) avisos.push(M.nao_lidos + ' anúncio(s) não responderam na leitura e estão fora da lista.');
      if (M.aliquota && M.aliquota.presumido) avisos.push(M.aliquota.presumido + '.');
      if (M.aliquota && M.aliquota.de_outro_mes) avisos.push('O imposto deste mês ainda não foi lançado: a conta usa o de ' + M.aliquota.mes + '.');
      if (M.recomendado_erro || M.recomendado_nao_lidos > 0) avisos.push('O atacado que o Mercado Livre recomenda não veio ' + (M.recomendado_erro ? 'inteiro: ' + String(M.recomendado_erro).slice(0, 240) : 'de ' + M.recomendado_nao_lidos + ' anúncio(s): ' + String(M.recomendado_motivo || 'sem motivo').slice(0, 160)) + '.');
      if (M.piso_pct == null) avisos.push('Não há margem mínima configurada nesta empresa: nenhum anúncio sai como "abaixo" (não quer dizer que nenhum esteja).');
      const l = M.linhas.filter((x) => x && (!situacao || x.situacao === situacao) && (!sku || String(x.sku || '').trim().toUpperCase() === sku)), paginas = Math.max(1, Math.ceil(l.length / ANUNCIOS_POR_PAGINA));
      if (pagina > paginas) return { ok: false, empresa: loja.id, erro: 'não existe a página ' + pagina + ': são ' + paginas };
      return Object.assign({ ok: true, disponivel: true }, base, { dia: M.dia, lido_em: M.lido_em || null, avisos, aliquota: M.aliquota || null, margem_minima_pct: M.piso_pct == null ? null : M.piso_pct, resumo: M.resumo || null, pagina, total_paginas: paginas, total_do_filtro: l.length,
        anuncios: l.slice((pagina - 1) * ANUNCIOS_POR_PAGINA, pagina * ANUNCIOS_POR_PAGINA).map((x) => { const y = Object.assign({}, x); delete y.foto; return y; }),
        leia: 'Uma linha por anúncio e SKU (o anúncio com variações aparece uma vez por SKU). "sobra" = preço − custo − tarifa − frete − imposto, de 1 unidade; fora da conta: Ads, afiliados, devolução, embalagem, armazenagem do Full, despesa fixa e a entrega pelo Flex. ok=false = falta o que está em "falta": não é margem zero. "peso_duvida": true = as vendas desse SKU pagaram frete de mais de uma faixa de peso. "frete_kits": [6, 10] = este kit ainda não tem frete conhecido e o dele é ESTIMADO pelo peso que o ML cobrou nos kits de 6 e de 10 do mesmo produto. "tambem_flex": true = o anúncio também entrega pelo Flex, e ali a conta é outra.' });
    }

    if (nome === 'pedidos_do_periodo') {
      const de = String(args.de == null ? '' : args.de), ate = String(args.ate == null ? '' : args.ate);
      const dia = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x + 'T12:00:00Z')) && new Date(x + 'T12:00:00Z').toISOString().slice(0, 10) === x;
      if (!dia(de) || !dia(ate)) return { ok: false, empresa: loja.id, erro: 'diga `de` e `ate` como AAAA-MM-DD' };
      const dias = Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 86400000) + 1;
      if (dias < 1) return { ok: false, empresa: loja.id, erro: '`ate` vem antes de `de`' };
      if (dias > PEDIDOS_MAX_DIAS) return { ok: false, empresa: loja.id, erro: 'o período passa de ' + PEDIDOS_MAX_DIAS + ' dias — peça um período menor (pedido a pedido é pra conferir, não pra somar o ano)' };
      const canal = args.canal == null || args.canal === '' ? '' : String(args.canal).trim().toLowerCase();
      if (canal && !/^[a-z0-9_]{1,20}$/.test(canal)) return { ok: false, empresa: loja.id, erro: 'canal inválido — use o nome que o resumo_periodo mostra em por_canal (ml, shopee, magalu, tiktok…)' };
      const pagina = args.pagina == null ? 1 : Number(args.pagina);
      if (!Number.isInteger(pagina) || pagina < 1 || pagina > 10000) return { ok: false, empresa: loja.id, erro: '`pagina` é um número inteiro, de 1 em diante' };
      const r = await porDentro('GET', loja, 'historico-linhas', null, Object.assign({ de, ate, lim: String(PEDIDOS_POR_PAGINA), pagina: String(pagina) }, canal ? { canal } : {}));
      if (r.falhou) return { ok: false, empresa: loja.id, erro: r.erro };
      if (r.corpo.ok !== true || !Array.isArray(r.corpo.pedidos)) return { ok: false, empresa: loja.id, erro: String(r.corpo.erro || 'a lista de pedidos não veio').slice(0, 300) };
      /* a página que a rota devolveu tem que ser a pedida: pedir além da última devolve a última — e isso não pode parecer página nova */
      if (Number(r.corpo.pagina) !== pagina) return { ok: false, empresa: loja.id, erro: 'não existe a página ' + pagina + ': o período tem ' + (r.corpo.total_paginas != null ? r.corpo.total_paginas : '?') + ' página(s)', total_paginas: r.corpo.total_paginas != null ? r.corpo.total_paginas : null, total_pedidos: r.corpo.total_pedidos != null ? r.corpo.total_pedidos : null };
      const n2 = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 100) / 100);
      /* Codex #1544: a lista vem da BASE HISTÓRICA, refeita de madrugada — os mesmos avisos que o chat dá nos totais
         (chat-analise › avisosDoPeriodo): hoje está incompleto, e os dias recentes têm comissão e frete provisórios.
         Sem isto, a conferência contra outro sistema acusaria como "faltando" a venda que só não entrou ainda. */
      const hoje = typeof o.hoje === 'function' ? o.hoje() : C.hojeSP();
      const recente = new Date(Date.parse(hoje + 'T12:00:00Z') - C.DIAS_RECENTES * 86400000).toISOString().slice(0, 10);
      const avisos = [];
      if (ate >= hoje) avisos.push('O período inclui hoje (' + hoje + '): a base histórica só tem de hoje as vendas que existiam na última atualização dela (de madrugada) — a lista de hoje está MUITO incompleta. Pedido de hoje que não aparece aqui NÃO é pedido faltando.');
      if (ate >= recente) avisos.push('DIAS RECENTES: de ' + (de > recente ? de : recente) + ' em diante a comissão e o frete ainda podem estar PROVISÓRIOS (a tarifa real de alguns canais e parte dos fretes entram nos dias seguintes) e venda ou cancelamento que entrou depois da madrugada ainda não aparece: não conclua divergência desses dias sem olhar de novo depois.');
      return { ok: true, empresa: loja.id, periodo: { de, ate, dias }, canal: canal || 'todos', pagina, avisos, total_paginas: r.corpo.total_paginas != null ? r.corpo.total_paginas : null, total_pedidos: r.corpo.total_pedidos != null ? r.corpo.total_pedidos : null,
        pedidos: r.corpo.pedidos.map((p) => ({ pedido_no_marketplace: (p && p.numero_loja) || null, pedido_no_bling: (p && p.numero) || null, dia: p && p.data ? String(p.data).slice(0, 10) : null, canal: (p && p.canal) || null,
          itens: (Array.isArray(p && p.itens) ? p.itens : []).map((i) => ({ sku: (i && i.sku) || '', qtd: i && i.qtd != null ? i.qtd : null })), unidades: p && p.un != null ? p.un : null,
          valor_produtos: n2(p && p.vprod), valor_nota: n2(p && p.vnota), custo: n2(p && p.custo), unidades_sem_custo: p && p.semCusto ? p.semCusto : 0, comissao: n2(p && p.comissao), frete_do_vendedor: n2(p && p.frete), imposto: n2(p && p.imposto),
          margem: n2(p && p.margem), margem_incompleta: !!(p && p.margem_incompleta), fonte_da_comissao_e_frete: (p && p.financeiro) || null })),
        /* Codex #1544: a FONTE e a MARGEM INCOMPLETA são coisas diferentes (scripts/teste-fonte-financeira.js) — a venda antiga com
           valor gravado e sem a fonte registrada vem "ausente" COM margem; a da Magalu com o frete recuperado na leitura também.
           Quem diz se a margem do pedido está inteira é `margem_incompleta`. */
        leia: 'É a lista de vendas do dashboard, pedido a pedido (o mesmo banco dos totais do resumo_periodo). "fonte_da_comissao_e_frete" é a PIOR das fontes das linhas do pedido e fala só da ORIGEM do número: real = veio do marketplace; estimado = pela regra, o extrato ainda não chegou; ausente = origem não confirmada — pode haver valor gravado (venda de antes de a fonte ser registrada, frete completado na leitura) ou não haver. Quem diz se a MARGEM do pedido está inteira é "margem_incompleta": true = alguma linha do pedido está sem margem, o valor em "margem" é só a parte que existe e esse pedido pesa na margem PARCIAL do período; false = a margem do pedido está inteira, mesmo com a fonte ausente. Comissão ou frete 0 com fonte ausente não prova "custou zero". O imposto segue a alíquota cadastrada do mês.' };
    }

    const entrada = Object.assign({}, args); delete entrada.empresa;
    const r = await porDentro('POST', loja, 'chat-analise', { consulta: nome, entrada, sem: SEM_BLING });
    if (r.falhou) return { ok: false, empresa: loja.id, erro: r.erro };
    if (r.corpo.ok !== true) return { ok: false, empresa: loja.id, erro: String(r.corpo.erro || 'a consulta não respondeu').slice(0, 300) };
    return { ok: true, empresa: loja.id, consulta: nome, hoje: r.corpo.hoje || null, resultado: r.corpo.resultado };
  }

  return { catalogo, executar };
}

/* ── a saúde das rotinas, lida das peças do processo (nenhuma chamada pra fora) ──
   `pecas` é trocável no teste; no serviço são as de verdade. Cada bloco que não dá pra ler diz isso — nunca some calado. */
function criarSaude(pecas) {
  const P = Object.assign({
    ritmo: () => require('../bling-ritmo'),
    canario: () => require('./canario-tokens'),
    magalu: () => require('../magalu-oauth'),
    mlFull: () => require('../ml-full'),
    backup: () => require('./backup-estado'),
    coleta: (ids) => require('./checkout/ml-codigo-coleta').entregaDasEmpresas({ modulos: ids.map((id) => require('./checkout/config-empresa').configCheckout(id).modulo) }),
    extensao: () => require('./canario-modulos').estadoCompleto(),
    etiquetaZip: (id) => require('./checkout/etiqueta-zip-registro').daEmpresa(id),
    backupDevolucoes: () => require('./backup-devolucoes'),
    memoria: () => require('./memoria-do-servico'),
    shopeeEnvio: (id) => require('./checkout/shopee-envio').daEmpresa(id),
    rotinasDoDeploy: () => require('./checkout/rotinas-do-deploy'),
    avisoBling: (id) => require('./checkout/aviso-bling').estado(id),
    processoDesde: () => new Date(Date.now() - Math.round(process.uptime() * 1000)).toISOString(),
  }, pecas || {});
  const bloco = (fn) => { try { return fn(); } catch (e) { return { disponivel: false, motivo: 'não deu pra ler: ' + String((e && e.message) || e).slice(0, 120) }; } };

  return async function saude(lojas) {
    const ids = (lojas || []).map((e) => e.id);
    /* 28/12: o envio da Shopee (o pedido que ficou travado lá), perguntado ao serviço dela — a leitura da faixa do admin, guardada 5 min */
    const daShopee = {};
    await Promise.all(ids.map(async (id) => { try { daShopee[id] = await P.shopeeEnvio(id); } catch (e) { daShopee[id] = { disponivel: false, motivo: 'não deu pra ler: ' + String((e && e.message) || e).slice(0, 120) }; } }));
    return {
      processo_no_ar_desde: bloco(() => P.processoDesde()),
      memoria: bloco(() => {
        const e = P.memoria().estado(); if (!e) return { disponivel: false, motivo: 'a memória não é anotada neste processo' };
        return Object.assign({}, e, { leia: '`usada_mb` é a memória do programa e `limite_mb` o teto dela: passou, o serviço cai e volta. `processo_mb` é tudo o que o processo ocupa (a máquina tem 512). `pico` = o maior uso desde que subiu, com as rotinas que rodavam. `quedas` = as vezes em que o serviço sumiu sem se despedir (deploy se despede e não entra), da mais nova pra mais velha, com o uso da última anotação antes; perto do limite, foi falta de memória. Antes de `desde_quando_se_anota` não se sabe.' });
      }),
      porteiro_do_bling: bloco(() => {
        const R = P.ritmo()._interno, out = {};
        for (const id of ids) {
          /* a conta do balde é o id do contrato (bling-ritmo › contaCanonica) */
          const e = R.estado((typeof R.contaCanonica === 'function' && R.contaCanonica(id)) || id) || {};
          /* Codex #1515: `ultimos_429` é só a história recente (o porteiro guarda os 20 últimos) — o TOTAL do dia é a soma
             do contador de cada serviço. A lista fica só pro "último". */
          const u = Array.isArray(e.ultimos_429) ? e.ultimos_429 : [];
          const ps = e.por_servico && typeof e.por_servico === 'object' ? e.por_servico : {};
          const comContador = Object.keys(ps).filter((k) => ps[k] && typeof ps[k].avisos_429 === 'number');
          /* sem contador nenhum e com 429 na lista = não dá pra dizer o total: "sem dado" (null), nunca zero nem o tamanho da lista */
          const total429 = comContador.length ? comContador.reduce((n, k) => n + ps[k].avisos_429, 0) : (u.length ? null : 0);
          out[id] = { dia: e.dia || null, chamadas_no_dia: e.usadas_no_dia != null ? e.usadas_no_dia : null, teto_dia_operacao: e.teto_dia_operacao != null ? e.teto_dia_operacao : null, teto_dia_fundo: e.teto_dia_fundo != null ? e.teto_dia_fundo : null,
            em_pausa_s: e.pausa_s != null ? e.pausa_s : null, fundo_em_pausa_s: e.pausa_fundo_s != null ? e.pausa_fundo_s : null, degrau: e.degrau != null ? e.degrau : null, registro_da_pausa: !e.disco ? null : !e.disco.ok ? 'não grava (' + e.disco.erro + ')' : e.disco.ao_iniciar || 'ok',
            por_servico_hoje: ps, avisos_429_hoje: total429, ultimo_429: u.length ? { em: u[u.length - 1].em || null, servico: u[u.length - 1].servico || null } : null,
            avisos_429_com_porteiro_folgado: e.avisos_429_com_porteiro_folgado != null ? e.avisos_429_com_porteiro_folgado : null,
            avisos_429_sem_como_classificar: e.avisos_429_sem_ficha != null ? e.avisos_429_sem_ficha : null };
        }
        return { por_empresa: out, leia: 'A cota do Bling é da CONTA de cada empresa. "em_pausa_s" > 0 = as rotinas daquela empresa estão esperando: o Bling mandou parar (429) ou o serviço acabou de subir (ele espera uma janela antes da 1ª chamada). "chamadas_no_dia" sobrevive ao reinício do serviço; "por_servico_hoje", os avisos de 429 e o "ultimo_429" NÃO — contam desde a virada do dia ou desde que o processo subiu (veja processo_no_ar_desde), o que for mais novo. "429 com o porteiro folgado" = a conta estourou sem o porteiro estar no limite: alguém gasta a cota por fora dele; "sem como classificar" = 429 de chamada sem ficha, fora dessa conta.' };
      }),
      /* 30/12: o Bling avisa na hora que um produto mudou (lib/checkout/aviso-bling) — o dono liga no aplicativo de cada empresa, e é aqui que se vê se chegou */
      avisos_do_bling: bloco(() => ({ por_empresa: Object.fromEntries(ids.map((id) => [id, bloco(() => P.avisoBling(id) || { disponivel: false, motivo: 'a empresa não tem o aviso montado' })])),
        leia: 'O aviso do Bling (webhook) de produto criado ou alterado, contado desde que o serviço subiu (`desde`). `recebidos` = os que vieram com a assinatura certa; `de_produto` = os de produto; `lidos` = quantos produtos foram lidos por causa deles; `recusados` = chegaram com a assinatura errada (outro aplicativo, ou não era o Bling). Zero recebidos = ninguém mudou produto, ou o aviso não está ligado no aplicativo daquela empresa: a passada de 10 em 10 minutos continua valendo.' })),
      rotinas_de_depois_do_deploy: bloco(() => ({ por_rotina: P.rotinasDoDeploy().estado(),
        leia: 'Os acertos do histórico que rodam uma vez, minutos depois do deploy, e o que cada um respondeu na última vez, por empresa. `situacao`: ok = fez tudo; parcial = faltou alguma coisa (o texto diz o quê; a madrugada ou o próximo deploy continua); pulado = não começou; erro = não deu certo. A rotina que não aparece ainda não rodou desde que isto é anotado (27/12/2026). A da madrugada está em ler_tela › rotina_da_madrugada.' })),
      canario_dos_tokens: bloco(() => {
        const Cn = P.canario(), e = Cn.lerEstado() || {};
        const mods = e.modulos && typeof e.modulos === 'object' ? e.modulos : {};
        return { verificado_em: e.verificadoEm || null, tem_alerta: !!Cn.temAlerta(),
          modulos: Object.keys(mods).map((id) => ({ id, nome: (mods[id] && mods[id].nome) || id, estado: (mods[id] && mods[id].estado) || null, em: (mods[id] && mods[id].em) || null })),
          leia: 'O canário renova de verdade o login do Bling de cada módulo, 1 vez por dia. "quebrado" = o Bling recusou: alguém precisa autorizar de novo. Sem verificação ainda = o serviço subiu há menos de 5 minutos.' };
      }),
      notas_do_magalu_full: bloco(() => {
        const MG = P.magalu()._interno, e = MG.nfLerEstado();
        if (!e || typeof e !== 'object') return { disponivel: false, motivo: 'nenhuma rodada registrada ainda' };
        /* a rodada sem fim só está "em andamento" se o processo de AGORA a está rodando: o estado fica em disco, e a que o
           reinício do serviço cortou ficaria "em andamento" pra sempre */
        const rodando = typeof MG.nfRodando === 'function' ? !!MG.nfRodando() : null;
        return { origem: e.origem || null, inicio: e.inicio || null, fim: e.fim || null, em_andamento: e.fim ? false : rodando, interrompida_pelo_reinicio: e.fim ? false : (rodando === null ? null : !rodando), erro_da_rodada: e.erro ? String(e.erro).slice(0, 200) : null,
          por_empresa: (Array.isArray(e.resultado) ? e.resultado : []).map((l) => ({ empresa: (l && l.empresa) || null, ok: !!(l && l.ok), vazio: l && l.vazio != null ? !!l.vazio : null, passou_do_prazo: !!(l && l.prazo), notas_que_nao_da_pra_ler: l && l.notas && Number(l.notas.indefinido) > 0 ? Number(l.notas.indefinido) : 0, erro: l && l.erro ? String(l.erro).slice(0, 200) : null })),
          leia: 'A última rodada que traz as notas que o Magalu emite no Full. "vazio" = rodou e não havia nota nova. Empresa com ok=false é refeita sozinha pela recuperação. `notas_que_nao_da_pra_ler` = XMLs do pacote que vieram cortados, sem chave ou sem tipo: ficam fora da importação. "interrompida_pelo_reinicio" = a rodada começou e o serviço reiniciou antes do fim (sem resultado por empresa): a recuperação refaz.' };
      }),
      backup_dos_dados: bloco(() => {
        const B = P.backup(), e = B.ler(), semLink = (t) => (t ? String(t).replace(/https?:\/\/\S+/g, '(link)').slice(0, 200) : null);
        const linha = (x) => (x ? { em: x.em || null, ok: x.ok === true, tipo: x.tipo || null, tamanho_mb: x.tamanho_mb == null ? null : x.tamanho_mb, mudaram_durante: x.mudaram_durante == null ? null : x.mudaram_durante, erro: semLink(x.erro) } : null);
        return Object.assign(B.situacao(), { ultimo: linha(e.ultimo), ultimo_que_deu_certo: linha(e.ultimo_ok),
          prova_de_restauracao: e.prova ? Object.assign({}, e.prova, { erros: (e.prova.erros || []).map(semLink) }) : null,
          leia: 'A cópia diária do disco do serviço pro GitHub (3h de São Paulo). "falhou" = a última tentativa não subiu; "parado" = mais de ' + B.LIMITE_H + ' h sem cópia boa. "ultimo" vazio = nenhuma tentativa registrada desde que este registro existe (25/12/2026) — não quer dizer que nunca houve backup. "prova_de_restauracao": toda noite o serviço baixa a última cópia do GitHub, restaura numa pasta à parte e confere com o disco (ok true = voltou inteira; false = NÃO restaura; null = não deu pra saber); null inteiro = ainda não rodou.' });
      }),
      copia_do_devolucoes: bloco(() => Object.assign(P.backupDevolucoes().estado(), { fotos_guardadas: bloco(() => P.backupDevolucoes().estadoFotos()),
        leia: 'A cópia das tabelas do Devoluções que o Mover guarda FORA do Supabase (entra no backup diário acima, cifrada). "copia_de" = quando ela foi tirada; ultima null = nenhuma chegou ainda. "fotos" = quantas fotos de devolução existem no Supabase, quanto ocupam e se o depósito é público (contado na última cópia das tabelas). "fotos_guardadas" = as que já têm cópia fora: pacotes cifrados no GitHub privado, cada um baixado de volta e conferido antes de contar; "erro" = por que o último pacote não foi.' })),
      envio_da_shopee: bloco(() => ({ por_empresa: Object.fromEntries(ids.map((id) => { const v = daShopee[id]; return [id, v && v.usa ? { situacao: v.lendo ? 'nao_sei' : v.nivel, lido_em: v.em || null, ultimo_ciclo_completo: v.ultimo_completo || null, pedidos_pra_tras: v.pendentes == null ? null : v.pendentes, avisos: (v.avisos || []).map((a) => ({ tipo: a.tipo, texto: a.texto, pedidos: a.pedidos })) } : v && v.disponivel === false ? v : { disponivel: false, motivo: 'a empresa não está no serviço da Shopee, ou ele ainda não tem esta consulta' }]; })),
        leia: 'O serviço da Shopee sobe a nota e organiza o envio de cada loja. `avisos` é o que precisa de alguém: o pedido que ele segurou de propósito (a nota de lá não é a da venda, dois pedidos no Bling, mais de um volume), a lista da Shopee fora do ar, o login com problema. `ultimo_ciclo_completo` = a última vez que leu as duas listas e deu conta de todos. nao_sei = o serviço não respondeu.' })),
      vigia_do_ml_full: bloco(() => {
        const M = P.mlFull()._interno, out = {};
        /* o motor do Full guarda pelo nome DELE (a AMBTotal é `amb`): `_empresaCanonica` resolve — ler pelo id do contrato
           abria outro arquivo e a AMB sairia sempre "sem data" */
        /* 26/12: e a última série (o que não fechou, e por quê) e quantos XMLs com problema estão anotados — a vigia parada em 01/12 não dizia o motivo */
        for (const id of ids) {
          const e = (typeof M._empresaCanonica === 'function' && M._empresaCanonica(id)) || id, v = M._lerVigia(e) || {};
          out[id] = { coberto_ate: v.coberto_ate || null, cobrir_desde: v.cobrir_desde || null, tentada_ate: v.tentada_ate || null, ultima_serie: M.resumoSerie ? M.resumoSerie(e) : null, xml_com_problema: M.EXC ? M.EXC.listar(e).length : null, ultimo_lote: P.mlFull().ultimoLote ? P.mlFull().ultimoLote(e) : null };
        }
        return { por_empresa: out, leia: 'Até que dia a vigia do Full do Mercado Livre já conferiu as notas de cada empresa. Sem data = a vigia ainda não rodou pra ela (por padrão, só a Girassol tem vigia diária). `ultima_serie` = a última conferência (da vigia ou à mão): completa false = algum período não fechou, e `nao_fecharam` diz qual e por quê; completa true = todas conferidas, e quem diz se falta alguma é `notas`: `faltam_no_bling` (as que o Mercado Livre emitiu e o Bling não tem), `canceladas_que_faltam` e `canceladas_que_valem_no_bling` (canceladas lá e válidas no Bling); null = não contado; as notas que o próprio Bling emitiu não entram na conta. `xml_com_problema` = notas que o Mercado Livre mandou com o XML errado, anotadas pra olhar. `ultimo_lote` (27/12) = o último download das notas do período, da conferência ou do DRE: quantas vieram de cada tipo, `parcial` = o Mercado Livre mandou só uma parte, e `como_veio` = o formato dos nomes dentro do zip.' };
      }),
      /* 27/12: a faixa "o e-mail não saiu" e o aviso "Extensão QUEBRADA" apareciam na tela do dono sem dizer por quê, e daqui não dava pra ver */
      codigo_da_coleta: bloco(() => ({ por_empresa: Object.fromEntries(P.coleta(ids).map((x) => { const y = Object.assign({}, x); delete y.empresa; return [x.empresa, y]; })),
        leia: 'O código de autorização da coleta do Mercado Livre: a Toolbox lê na página de vendas e o serviço manda por e-mail pro estoque. `ultimo_dia_com_email` = o último dia em que o e-mail saiu. `esperando` = o código de hoje chegou e o e-mail ainda não levou: `erro` diz por quê, e `tenta_sozinho` false = o servidor de e-mail recusou (senha ou endereço), alguém precisa acertar no Render. `chave_da_toolbox`: aceita = o navegador está com a chave certa. O código e o endereço não saem por aqui.' })),
      /* 29/12 (Codex A042): o arquivo zipado da etiqueta com mais de uma dentro — hoje o checkout usa a 1ª */
      etiquetas_em_zip: bloco(() => ({ por_empresa: Object.fromEntries(ids.map((id) => [id, bloco(() => P.etiquetaZip(id))])),
        leia: 'O Bling manda algumas etiquetas (a da Amazon, por exemplo) num arquivo zipado, e o checkout usa a primeira de dentro. `arquivos` = quantos vieram com uma e com mais de uma, desde `desde`. `casos` = os últimos que vieram com mais de uma, com o tamanho e as páginas de cada (`copia_do` = igual a outra do mesmo arquivo). null = nenhum arquivo zipado ainda.' })),
      extensao_toolbox: bloco(() => {
        const e = P.extensao(), L = Array.isArray(e.modulos) ? e.modulos : [];
        return { instalada: L.filter((x) => /^_extensao:/.test(x.chave)).map((x) => ({ empresa: x.empresa || null, versao: x.versao || null, ultimo_sinal: x.ultimo || null })),
          modulos: L.filter((x) => !/^_extensao:/.test(x.chave)).map((x) => ({ modulo: x.modulo || null, empresa: x.empresa || null, versao: x.versao || null, dias_com_sinal: x.diasComSinal == null ? null : x.diasComSinal, ultimo_montou: x.ultimoMontou || null, ultimo_carregou: x.ultimoCarregou || null, fora_de_uso: !!x.foraDeUso })),
          avisos_na_barra: (e.mudos || []).map((m) => ({ modulo: m.modulo, empresa: m.empresa, tipo: m.tipo, dias: m.dias == null ? null : m.dias, detalhe: m.detalhe || null })),
          leia: 'Os sinais de vida da extensão, uma vez por dia de cada (pelo relógio UTC). `carregou` = a página do site abriu com o módulo; `montou` = ele apareceu nela. "quebra" = carregou 10 minutos ou mais depois do último "montou", sem montar. `versao` = a da Toolbox que mandou o último sinal: versão antiga em outro computador também manda sinal.' };
      }),
    };
  };
}

module.exports = { criar, criarSaude, SEM_BLING, CAMINHOS_PERMITIDOS, PRAZO_MS, PEDIDOS_MAX_DIAS, PEDIDOS_POR_PAGINA, ANUNCIOS_POR_PAGINA };
