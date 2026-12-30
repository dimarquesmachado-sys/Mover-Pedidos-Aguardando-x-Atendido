'use strict';
/* Toolbox — AS AÇÕES DA CENTRAL (2.1.14, 11/11 — pedido do dono: "toda vez que subo, tenho que ficar um por um do toolbox
   validando... ter uma tela só que liste tudo, mostre qual precisa de senha, login, e 1 único botão que mande e valide
   tudo de uma vez — e que já deixe definir qual empresa").

   Cada módulo que precisava de um clique próprio (Sessão Shopee, Cookie Bling, Madeira Madeira, Respostas Rápidas,
   Alerta Frágil, código da coleta) vira aqui UMA AÇÃO que devolve sempre o mesmo formato:
       { estado: 'ok' | 'login' | 'chave' | 'abrir' | 'pendente' | 'erro' | 'info', msg, site? }
   · 'login'  = falta entrar no site (a Central mostra o atalho pra abrir);
   · 'chave'  = falta a chave (a Central mostra qual campo preencher);
   · 'abrir'  = o site precisa estar aberto numa aba (Madeira, Vendas do ML);
   · 'pendente' = começou e ainda não terminou, ou terminou faltando parte (etiqueta do Madeira não entregue);
   · 'info'   = não há o que mandar agora — só o estado (o código da coleta NÃO é reenviado pelo "atualizar tudo").
   Nenhuma ação abre página, clica ou navega sozinha (Termos do ML, cláusula 12; e o mesmo cuidado nos outros sites):
   elas leem os cookies do site em que o dono JÁ está logado e mandam pro NOSSO servidor — como as telas de cada módulo
   já faziam, uma por uma. As telas antigas continuam funcionando.

   Sem DOM aqui: dá pra testar num navegador de mentira (scripts/teste-toolbox-central.js). */
(function (root) {
  const HOST = 'https://mover-pedidos-aguardando-x-atendido.onrender.com';
  /* 2.1.20 (V-09): nome, pasta do checkout e loja das Respostas vêm da FICHA (tb-empresas.js, carregada antes) —
     aqui não há mais mapa por empresa. Mapas por chave continuam existindo só pra quem já os lia (compatibilidade). */
  const CHECKOUT = {}, NOME = {}, LOJA_RESPOSTAS = {};
  /* Codex #845 (P1): os identificadores de loja do SERVIDOR das Respostas são MAIÚSCULOS (os mesmos de respostas.js) — os
     minúsculos são só o caminho do painel; com eles a API devolvia zero respostas e o painel do ML ficava vazio */
  for (const k of tbEmpresas()) { const f = tbFicha(k); CHECKOUT[k] = f.checkout; NOME[k] = f.nome; LOJA_RESPOSTAS[k] = f.respostas.loja; }

  /* o que existe — e a FICHA diz quem tem (`modulo` só nos que nem toda empresa tem; sem `modulo` = todas) */
  const ITENS = [
    { id: 'shopee', nome: '🍊 Sessão Shopee', oque: 'cookies do Seller Center pro checkout', chave: 'admin', site: 'https://seller.shopee.com.br/', sessao: true },
    { id: 'bling', modulo: 'bling', nome: '🍪 Cookie Bling', oque: 'sessão do Bling pro importador de NF do Magalu Full', chave: 'admin', site: 'https://www.bling.com.br/', sessao: true },
    { id: 'mm', modulo: 'mm', nome: '🪵 Etiquetas Madeira Madeira', oque: 'sincroniza os lotes do painel MM', chave: 'mm', site: 'https://painelmarketplace.madeiramadeira.com.br/', sessao: true },
    { id: 'respostas', nome: '💬 Respostas Rápidas ML', oque: 'confere a conexão com o servidor das respostas', chave: 'respostas' },
    { id: 'fragil', nome: '⚠️ Alerta Frágil', oque: 'baixa a lista de SKUs frágeis' },
    { id: 'situacao', nome: '📄 NF em "Consultar situação"', oque: 'destrava sozinha as notas paradas (com o Bling aberto)', chave: 'toolbox', site: 'https://www.bling.com.br/notas.fiscais.php' },
    { id: 'coleta', nome: '🔐 Código da coleta ML', oque: 'confere a chave no servidor e mostra o último envio (não reenvia)', chave: 'toolbox' },
  ];
  function itensDa(emp) { if (!tbFicha(emp)) return []; return ITENS.filter((i) => !i.modulo || tbTem(emp, i.modulo)); }

  const local = (ks) => chrome.storage.local.get(ks);
  const sync = (ks) => new Promise((ok) => { try { chrome.storage.sync.get(ks, (v) => ok(v || {})); } catch (e) { ok({}); } });
  const curto = (t) => String(t == null ? '' : t).slice(0, 220);

  const ORIGENS_BLING = ['https://www.bling.com.br/*', 'https://*.bling.com.br/*'];
  /* tudo o que a Toolbox lê — pra pedir as permissões de uma vez, NO CLIQUE (o Firefox só deixa pedir dentro do gesto).
     2.1.49 (27/12): TODO site em que ela trabalha, e não só os que a Central lê. O Magalu entrou na 2.1.47 e ficou de fora daqui: no Firefox a página da reputação abria, a
     Toolbox não tinha permissão de olhar e o aviso do dashboard não sumia ("e o dizer não tá sumindo, mm eu abrindo a tela reputação da magalu"). O
     teste-toolbox-permissoes acusa o site do manifest que faltar aqui. */
  const ORIGENS = ORIGENS_BLING.concat(['https://*.shopee.com.br/*', 'https://painelmarketplace.madeiramadeira.com.br/*', 'https://seller.magalu.com/*',
    'https://www.mercadolivre.com.br/*', 'https://mercadolivre.com.br/*', 'https://vendedores.mercadolivre.com.br/*', HOST + '/*', 'https://good-devolucoes-x-marketplaces-x-nfsbling.onrender.com/*',
    'https://chatgpt.com/*', 'https://gemini.google.com/*',   /* 2.1.50: a tela Criar fotos preenche o pedido e a foto lá */
    'https://*.s3.amazonaws.com/*']);   /* 2.1.71: o zip de DIFAL que a pessoa baixa no Mercado Livre vem de um link da Amazon — sem essa permissão o fundo não vê o download (bg-ml-difal.js; Codex #2600) */
  /* os que o navegador ainda não deixou, pelo nome que a pessoa conhece ([] = todos liberados, ou o navegador não sabe dizer) */
  const NOME_SITE = [[/good-devolucoes/, 'Devoluções'], [/bling/, 'Bling'], [/shopee/, 'Shopee'], [/madeira/, 'Madeira Madeira'], [/magalu/, 'Magalu'], [/mercadolivre/, 'Mercado Livre'], [/onrender/, 'o servidor (Render)'], [/chatgpt/, 'ChatGPT'], [/gemini/, 'Gemini'], [/amazonaws/, 'o download do DIFAL do Mercado Livre (Amazon)']];
  async function sitesSemPermissao() {
    const faltam = [];
    for (const o of ORIGENS) { if (await temPermissao([o])) continue; const n = (NOME_SITE.find((x) => x[0].test(o)) || [null, o])[1]; if (faltam.indexOf(n) === -1) faltam.push(n); }
    return faltam;
  }
  /* os cookies de um site em TODOS os "potes" do navegador (o padrão, as abas contêiner do Firefox, a janela anônima),
     pela página e pelo domínio. Devolve [{ id, cookies }] — quem chama escolhe o pote que tem a sessão. */
  async function cookiesDoSite(url, dominio) {
    let potes = [null];
    try { if (chrome.cookies.getAllCookieStores) { const ls = await chrome.cookies.getAllCookieStores(); if (ls && ls.length) potes = ls.map((l) => l.id); } } catch (e) { potes = [null]; }
    const saida = [];
    for (const id of potes) {
      const achados = new Map();
      for (const q of [{ url }, { domain: dominio }, { domain: dominio, partitionKey: {} }]) {
        let cs = [];
        try { cs = await chrome.cookies.getAll(Object.assign({}, q, id ? { storeId: id } : {})); } catch (e) { cs = []; /* consulta que este navegador não aceita */ }
        for (const c of (cs || [])) if (c && c.name && !achados.has(c.name)) achados.set(c.name, c);
      }
      saida.push({ id, cookies: Array.from(achados.values()) });
    }
    return saida;
  }

  /* Firefox (AMB): as permissões de host não vêm concedidas na instalação — sem elas o cookie volta vazio */
  async function garantirPermissao(origins) {
    try {
      if (!chrome.permissions || !chrome.permissions.contains) return true;
      if (await chrome.permissions.contains({ origins })) return true;
      return !!(await chrome.permissions.request({ origins }));
    } catch (e) { return true; }
  }
  /* só consulta (não pede): pra quem roda fora do clique */
  async function temPermissao(origins) {
    try { return (!chrome.permissions || !chrome.permissions.contains) ? true : !!(await chrome.permissions.contains({ origins })); } catch (e) { return true; }
  }
  async function postJson(url, corpo, cabecalhos) {
    const r = await fetch(url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, cabecalhos || {}), body: JSON.stringify(corpo) });
    let d = null; try { d = await r.json(); } catch (e) { d = null; }
    return { r, d };
  }

  /* ── as chaves, num lugar só (cada módulo continua lendo a SUA chave de sempre) ── */
  async function lerChaves() {
    const l = await local(['sceKey', 'tbBlingKey', 'chave', 'sp_chave', 'coleta_key', 'syncKey', 'renderBase']);
    const s = await sync(['apiUrl', 'apiKey', 'loja']);
    /* 2.1.37: as chaves dos painéis de NF-e do Bling moram AQUI (o painel não tem mais campo de senha). `chave` é a
       ADMIN_KEY que o painel antigo salvou: se a Central estava sem, é ela que aparece — nada que já estava cadastrado
       se perde. `shopeefull` é a ADMIN_KEY do serviço da Shopee (NF-e Shopee Full), que só o painel guardava. */
    return { admin: l.sceKey || l.tbBlingKey || l.chave || '', toolbox: l.coleta_key || '', mm: l.syncKey || '', respostas: s.apiKey || '', respostasUrl: s.apiUrl || '', shopeefull: l.sp_chave || '' };
  }
  /* quem tem o campo da chave do Shopee Full na Central: a empresa com conta FBS na ficha (blingFull.shopee) */
  function temShopeeFull(emp) { const f = tbFicha(emp); return !!(f && tbTem(emp, 'mlfull') && f.blingFull && f.blingFull.shopee); }
  async function gravarChaves(c, emp) {
    const g = {};
    /* 2.1.37: a mesma ADMIN_KEY vale pros painéis de NF-e do Bling (Magalu Full e ML Full liam `chave`) — trocou aqui, trocou lá */
    if (c.admin != null) { g.sceKey = String(c.admin).trim(); g.tbBlingKey = String(c.admin).trim(); g.chave = String(c.admin).trim(); }
    if (c.shopeefull != null) g.sp_chave = String(c.shopeefull).trim();
    if (c.toolbox != null) g.coleta_key = String(c.toolbox).trim();
    if (c.mm != null) g.syncKey = String(c.mm).trim();
    await chrome.storage.local.set(g);
    if (c.respostas != null) {
      const atual = await sync(['apiUrl', 'loja']);
      /* a loja que já estava salva (escolhida na tela das Respostas) NÃO é sobrescrita; só preenche a que falta */
      await new Promise((ok) => chrome.storage.sync.set({ apiKey: String(c.respostas).trim(), apiUrl: atual.apiUrl || HOST, loja: atual.loja || LOJA_RESPOSTAS[emp] || '' }, ok));
    }
  }

  /* ── 2.1.33 (19/12) — A CENTRAL CONFERE CADA CHAVE NO SERVIDOR, NA HORA ──
     O dono criou uma TOOLBOX_KEY nova no Render, os três navegadores seguiram com a antiga, o código da coleta ficou dois
     dias sem chegar ao estoque — e a Central dizia "chave salva": ela guardava a chave e não testava. "se esse é o problema,
     ali na hora tinha q falar não se a chave funciona, se tá com erro não?" … "as outras chaves tb precisam dizer se tão
     certas e foi tudo OK ou se erro por conta de chave incorreta, pra cada chave e pra cada loja".
     Cada chave é PERGUNTADA ao servidor que a usa, na rota da empresa desta instalação, com a pergunta mais barata que
     existe — nenhuma grava nada, manda e-mail nem mexe em sessão:
       · admin     GET  <checkout da empresa>/ml-codigo-coleta, chave no header   200 = aceita · 404 = recusada
                   (404 COM `path` é o servidor sem o checkout da empresa no ar: "não deu pra conferir", não "recusada")
       · toolbox   POST <checkout da empresa>/ml-codigo-coleta {conferir:true}     200 = aceita · 401 = recusada
                   (o servidor de antes da conferência responde 400 "código inválido" pra chave certa: também é aceita)
       · mm        GET  <empresa>-mm-etiquetas/conferir-chave, chave no header     200 = aceita · 401 = recusada
                   (o servidor de antes responde 404 "rota não encontrada" DEPOIS de aceitar a chave: também é aceita)
       · respostas GET  /respostas-rapidas/api/respostas?loja=, chave no header    200 = aceita · 401/403 = recusada
     Qualquer outra resposta (servidor acordando, rede) é "não deu pra conferir" — NÃO SEI não vira "recusada".
     Devolve, por chave que a empresa usa: { estado: 'ok' | 'recusada' | 'vazia' | 'nao_sei', msg }. Nunca devolve chave. */
  const ONDE_ESTA = {
    admin: () => 'ADMIN_KEY (Render → mover-pedidos → Environment)',
    toolbox: () => 'TOOLBOX_KEY (Render → mover-pedidos → Environment)',
    mm: (emp) => String(emp).toUpperCase() + '_MM_SYNC_KEY (Render → mover-pedidos → Environment)',
    respostas: () => 'RESPOSTAS_API_KEY (Render → mover-pedidos → Environment)',
  };
  /* nunca rejeita: { st, d } — st 0 = sem resposta (rede, servidor acordando, prazo) */
  async function perguntar(url, opt) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const tm = ctl ? setTimeout(() => ctl.abort(), 25000) : null;
    try {
      const r = await fetch(url, Object.assign(ctl ? { signal: ctl.signal } : {}, opt || {}));
      let d = null; try { d = await r.json(); } catch (e) { d = null; }
      return { st: Number(r.status) || 0, d };
    } catch (e) { return { st: 0, d: null }; } finally { if (tm) clearTimeout(tm); }
  }
  const chaveOk = () => ({ estado: 'ok', msg: 'confere com a do servidor' });
  const chaveRecusada = (id, emp) => ({ estado: 'recusada', msg: 'o servidor RECUSOU esta chave: copie o valor de ' + ONDE_ESTA[id](emp) + ' e cole aqui' });
  const chaveNaoSei = (r) => ({ estado: 'nao_sei', msg: 'não deu pra conferir agora (' + (r.st ? 'o servidor respondeu ' + r.st : 'sem resposta do servidor') + ') — clique de novo em instantes' });
  const CONFERIR = {
    async admin(emp, k) {
      const r = await perguntar(HOST + '/' + CHECKOUT[emp] + '/ml-codigo-coleta', { headers: { 'X-Admin-Key': k } });
      if (r.st === 200) return chaveOk();
      /* o servidor esconde a rota de admin de quem erra a chave com um 404 SEM `path`; o 404 de "essa rota não existe em
         módulo nenhum" (o checkout desta empresa fora do ar) vem COM `path` — esse não é chave recusada, é "não sei" */
      if (r.st === 404 && r.d && r.d.path) return { estado: 'nao_sei', msg: 'o servidor não está com o checkout da ' + NOME[emp] + ' no ar (respondeu 404) — não deu pra conferir' };
      return (r.st === 401 || r.st === 403 || r.st === 404) ? chaveRecusada('admin', emp) : chaveNaoSei(r);
    },
    async toolbox(emp, k, l) {
      /* o MESMO servidor pra onde o código da coleta vai (bg-coleta.js) */
      const base = String(l.tb_servidor || l.renderBase || HOST).replace(/\/+$/, '');
      const r = await perguntar(base + '/' + CHECKOUT[emp] + '/ml-codigo-coleta', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Toolbox-Key': k }, body: JSON.stringify({ conferir: true }) });
      const via = r.d && r.d.via;
      if ((r.st === 200 && via === 'chave_conferida') || (r.st === 400 && via === 'codigo_invalido')) return Object.assign(chaveOk(), r.d.entrega && typeof r.d.entrega === 'object' ? { entrega: r.d.entrega } : {});   /* 2.1.49: + como está a entrega do código no servidor */
      if (r.st === 401) return chaveRecusada('toolbox', emp);
      if (r.st === 503 && via === 'sem_chave_no_servidor') return { estado: 'nao_sei', msg: 'o servidor está SEM a TOOLBOX_KEY: crie a variável no Render (mover-pedidos → Environment) com este mesmo valor' };
      return chaveNaoSei(r);
    },
    async mm(emp, k, l) {
      /* o MESMO servidor pra onde os lotes vão (bg-mm.js) */
      const base = String(l.renderBase || HOST).replace(/\/+$/, '');
      const r = await perguntar(base + '/' + emp + '-mm-etiquetas/conferir-chave', { headers: { 'X-MM-Key': k } });
      if ((r.st === 200 && r.d && r.d.ok === true) || (r.st === 404 && r.d && /rota n[ãa]o encontrada/i.test(String(r.d.erro || '')))) return chaveOk();
      return r.st === 401 ? chaveRecusada('mm', emp) : chaveNaoSei(r);
    },
    async respostas(emp, k, l, s) {
      const base = String(s.apiUrl || HOST).replace(/\/+$/, '');
      const r = await perguntar(base + '/respostas-rapidas/api/respostas?loja=' + encodeURIComponent(s.loja || LOJA_RESPOSTAS[emp] || ''), { headers: { 'X-API-Key': k } });
      if (r.st === 200) return chaveOk();
      if (r.st === 401 || r.st === 403) return (r.d && /n[ãa]o configurada no servidor/i.test(String(r.d.erro || '')))
        ? { estado: 'nao_sei', msg: 'o servidor está SEM a RESPOSTAS_API_KEY: crie a variável no Render (mover-pedidos → Environment) com este mesmo valor' } : chaveRecusada('respostas', emp);
      return chaveNaoSei(r);
    },
  };
  /* as chaves que a empresa usa (a do Madeira só quem tem o módulo) */
  function chavesDa(emp) { return tbFicha(emp) ? ['admin', 'toolbox'].concat(tbTem(emp, 'mm') ? ['mm'] : []).concat(['respostas']) : []; }
  /* confere as chaves GUARDADAS (salve antes). `so`: só estas (ids). → { admin: {estado,msg}, toolbox: …, mm?: …, respostas: … } */
  async function conferirChaves(emp, so) {
    const ids = chavesDa(emp).filter((id) => !so || so.indexOf(id) !== -1);
    const saida = {};
    if (!ids.length) return saida;
    /* sem a permissão de site o navegador nem deixa a pergunta sair (no Firefox ela nasce desligada): isso não é chave
       recusada nem servidor fora — diz o que falta. Só CONSULTA a permissão: o pedido é feito no clique, pela tela */
    if (!(await temPermissao([HOST + '/*']))) { for (const id of ids) saida[id] = { estado: 'nao_sei', msg: 'o navegador não deu à extensão a permissão de acessar o servidor — clique de novo e aceite o pedido da extensão' }; return saida; }
    const l = await local(['sceKey', 'tbBlingKey', 'chave', 'coleta_key', 'syncKey', 'renderBase', 'tb_servidor']);
    const s = await sync(['apiUrl', 'apiKey', 'loja']);
    const valor = { admin: l.sceKey || l.tbBlingKey || l.chave || '', toolbox: l.coleta_key || '', mm: l.syncKey || '', respostas: s.apiKey || '' };
    await Promise.all(ids.map(async (id) => {
      const k = String(valor[id] || '').trim();
      if (!k) { saida[id] = { estado: 'vazia', msg: 'falta preencher' }; return; }
      try { saida[id] = await CONFERIR[id](emp, k, l, s); } catch (e) { saida[id] = { estado: 'nao_sei', msg: 'não deu pra conferir agora (' + curto((e && e.message) || e) + ')' }; }
    }));
    return saida;
  }

  /* ── as ações ── */
  async function shopee(emp) {
    const dir = CHECKOUT[emp]; if (!dir) return { estado: 'erro', msg: 'escolha a empresa desta instalação' };
    const key = (await lerChaves()).admin; if (!key) return { estado: 'chave', msg: 'falta a ADMIN_KEY' };
    if (!(await garantirPermissao(['https://*.shopee.com.br/*', HOST + '/*']))) return { estado: 'erro', msg: 'sem permissão de acesso aos sites — aceite o pedido da extensão' };
    const todos = await chrome.cookies.getAll({ url: 'https://seller.shopee.com.br/' });
    if (!todos || !todos.length) return { estado: 'login', msg: 'entre no Seller Center da Shopee (conta da ' + NOME[emp] + ')', site: 'https://seller.shopee.com.br/' };
    const porNome = new Map(); for (const c of todos) porNome.set(c.name, c);
    const cookie = Array.from(porNome.values()).map((c) => c.name + '=' + c.value).join('; ');
    const { r, d } = await postJson(HOST + '/' + dir + '/shopee-sessao-cookies', { cookie }, { 'X-Admin-Key': key });   /* 2.1.68: a chave só no header */
    if (r.status === 401 || r.status === 403 || r.status === 404) return { estado: 'chave', msg: 'o servidor recusou a ADMIN_KEY (HTTP ' + r.status + ')' };
    if (!(r.ok && d && d.ok)) return { estado: 'erro', msg: curto((d && d.erro) || ('HTTP ' + r.status)) };
    if (!d.viva) return { estado: 'login', msg: 'sessão gravada, mas o teste não confirmou' + (d.teste && d.teste.motivo ? ' (' + curto(d.teste.motivo) + ')' : '') + ' — entre de novo no Seller Center', site: 'https://seller.shopee.com.br/' };
    return { estado: 'ok', msg: 'sessão gravada e VIVA (' + porNome.size + ' cookies)' };
  }

  async function bling(emp) {
    if (!tbTem(emp, 'bling')) return { estado: 'info', msg: 'não se aplica a esta empresa' };
    const key = (await lerChaves()).admin; if (!key) return { estado: 'chave', msg: 'falta a ADMIN_KEY' };
    if (!(await garantirPermissao(ORIGENS_BLING.concat([HOST + '/*'])))) return { estado: 'erro', msg: 'sem permissão de acesso aos sites — aceite o pedido da extensão' };
    /* 2.1.16 (12/11 — caso real do dono, AMB no Firefox: "cookie salvo, mas sem a sessão (PHPSESSID)" mesmo depois de sair e
       entrar de novo no Bling). O navegador é quem decide quais cookies entrega à extensão: no Firefox as permissões de
       site nascem desligadas e o cookie da sessão vale pro DOMÍNIO inteiro (bling.com.br) — com só o "www" ligado ele não
       vem; e o login pode estar em outro "pote" (aba contêiner). Então: procura em TODOS os potes, pela página e pelo
       domínio; SEM o cookie da sessão NADA é mandado (não sobrescreve o cookie bom do servidor por um sem sessão) e a
       tela diz o que veio e o que ligar — em vez de mandar "entrar de novo", que não resolve. */
    const potes = await cookiesDoSite('https://www.bling.com.br/', 'bling.com.br');
    const temSessao = (p) => p.cookies.some((c) => /^PHPSESSID$/i.test(c.name));
    const comSessaoTodos = potes.filter(temSessao);
    let comSessao = comSessaoTodos.length === 1 ? comSessaoTodos[0] : null;
    if (comSessaoTodos.length > 1) {
      /* Codex #847 (P1): com sessão do Bling em MAIS DE UM pote (o padrão + uma aba contêiner, por exemplo) não dá pra
         pegar "o primeiro" — podia ser a sessão de OUTRA empresa indo pro servidor desta. Vale o pote da aba do Bling
         que está aberta; se ainda assim sobrar dúvida, NADA é enviado e a tela pede pra deixar só a aba certa. */
      let abas = [];
      try { abas = await chrome.tabs.query({ url: ORIGENS_BLING }); } catch (e) { abas = []; }
      const potesDasAbas = Array.from(new Set((abas || []).map((a) => a && a.cookieStoreId).filter(Boolean)));
      const candidatos = comSessaoTodos.filter((p) => potesDasAbas.indexOf(p.id) !== -1);
      if (candidatos.length !== 1) return { estado: 'pendente', msg: 'há sessão do Bling em mais de um lugar neste navegador (aba contêiner / janela anônima) e não dá pra saber qual é a da ' + NOME[emp] + ' — deixe aberta só a aba do Bling da ' + NOME[emp] + ' e clique de novo. Nada foi enviado.', site: 'https://www.bling.com.br/' };
      comSessao = candidatos[0];
    }
    const cookies = (comSessao || potes.find((p) => p.cookies.length) || { cookies: [] }).cookies;
    if (!cookies || !cookies.length) return { estado: 'login', msg: 'entre no Bling (conta da ' + NOME[emp] + ')', site: 'https://www.bling.com.br/' };
    if (!comSessao) {
      const nomes = cookies.map((c) => c.name).slice(0, 12).join(', ');
      return { estado: 'pendente', msg: 'o navegador não entregou à Toolbox o cookie da sessão do Bling (PHPSESSID) — vieram ' + cookies.length + ' (' + nomes + '). Se você está logado no Bling: no Firefox, abra about:addons → Toolbox → Permissões e LIGUE todas as do bling.com.br (a do domínio inteiro, não só a do www); recarregue o Bling (F5) e clique de novo. Nada foi enviado. (As NF do Magalu Full continuam entrando pela própria aba do Bling — isto aqui é só o cookie do importador do servidor.)', site: 'https://www.bling.com.br/' };
    }
    const header = cookies.map((c) => c.name + '=' + c.value).join('; ');
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    const { r, d } = await postJson(HOST + '/magalu/nf-full/cookie?empresa=' + emp, { texto: 'cookie: ' + header + '\nuser-agent: ' + ua }, { 'X-Admin-Key': key });   /* 2.1.68: a chave só no header */
    if (r.status === 401 || r.status === 403 || r.status === 404) return { estado: 'chave', msg: 'o servidor recusou a ADMIN_KEY (HTTP ' + r.status + ')' };
    if (!(r.ok && d && d.ok)) return { estado: 'erro', msg: curto((d && d.erro) || ('HTTP ' + r.status)) };
    /* 2.1.21: a Toolbox SÓ manda quando achou o PHPSESSID — se o servidor diz que não veio, o problema é no caminho (o
       servidor cortou o header), não no login: a tela diz o que chegou lá em vez de mandar "entrar de novo" */
    if (!d.tem_phpsessid) return { estado: 'erro', msg: 'a Toolbox mandou ' + cookies.length + ' cookies com a sessão, mas o servidor guardou sem o PHPSESSID (chegaram: ' + ((d.nomes || []).join(', ') || '?') + ') — o servidor precisa da versão b44+ do módulo Magalu; nada de sair e entrar no Bling' };
    /* Codex #845: salvar o cookie NÃO prova que a sessão vale — o Bling pode tê-la derrubado do lado dele com o navegador
       ainda guardando o PHPSESSID. O servidor tem o teste de verdade (/cookie-testar abre a página do importador com o
       cookie salvo): só fica verde com `viva`. Três desfechos: viva → ok; o Bling recusou → login; o teste em si não
       rodou (rede, configuração) → erro dizendo que NÃO foi possível testar (não é o mesmo que "sessão ruim"). */
    let rt = null, dt = null;
    try { rt = await fetch(HOST + '/magalu/nf-full/cookie-testar?empresa=' + emp, { headers: { 'X-Admin-Key': key } }); dt = await rt.json(); } catch (e) { dt = null; }
    /* Codex #847 (P1): "viva" não basta — o teste do servidor também diz DE QUEM é a sessão (`confere`: o idEmpresa da
       página do Bling × o desta empresa). Sessão de outra conta = vermelho, dizendo o que fazer; sem conseguir conferir
       (null) = amarelo: não afirma o que não sabe. */
    if (dt && dt.viva && dt.confere === false) return { estado: 'erro', msg: 'a sessão enviada é de OUTRA conta do Bling (não a da ' + NOME[emp] + '): entre no Bling da ' + NOME[emp] + ' neste navegador e clique de novo — o cookie que ficou no servidor precisa ser trocado pelo certo', site: 'https://www.bling.com.br/' };
    if (dt && dt.viva && dt.confere == null) return { estado: 'pendente', msg: 'cookie salvo e sessão viva, mas não deu pra confirmar que é a conta da ' + NOME[emp] + ' — abra o Bling da ' + NOME[emp] + ' e clique de novo', site: 'https://www.bling.com.br/' };
    if (dt && dt.viva) return { estado: 'ok', msg: 'cookie salvo e sessão do Bling VIVA, na conta da ' + NOME[emp] + ' (' + d.caracteres + ' caracteres)' };
    if (dt && dt.ok && dt.viva === false) return { estado: 'login', msg: 'cookie salvo, mas o Bling recusou a sessão' + (dt.motivo ? ' (' + curto(dt.motivo) + ')' : '') + ' — entre de novo no Bling', site: 'https://www.bling.com.br/' };
    return { estado: 'erro', msg: 'cookie salvo, mas não consegui testar a sessão: ' + curto((dt && dt.erro) || (rt ? 'HTTP ' + rt.status : 'sem resposta do servidor')) };
  }

  async function respostas(emp) {
    const s = await sync(['apiUrl', 'apiKey', 'loja']);
    const apiUrl = String(s.apiUrl || HOST).replace(/\/$/, '');
    const loja = s.loja || LOJA_RESPOSTAS[emp] || '';
    if (!s.apiKey) return { estado: 'chave', msg: 'falta a chave das Respostas Rápidas' };
    const r = await fetch(apiUrl + '/respostas-rapidas/api/respostas?loja=' + encodeURIComponent(loja), { headers: { 'X-API-Key': s.apiKey } });
    if (r.status === 401 || r.status === 403) return { estado: 'chave', msg: 'o servidor recusou a chave das Respostas (HTTP ' + r.status + ')' };
    if (!r.ok) return { estado: 'erro', msg: 'HTTP ' + r.status };
    let d = null; try { d = await r.json(); } catch (e) { d = null; }
    return { estado: 'ok', msg: ((d && d.respostas) || []).length + ' respostas para ' + loja };
  }

  /* o Frágil já sincroniza sozinho; aqui pede uma rodada agora. Sem o endereço do servidor configurado (instalação nova),
     usa o de produção — é o mesmo do atalho "Painel Frágil" do menu. */
  async function fragil() {
    const g = await local(['extension_config']);
    const cfg = g.extension_config || {};
    if (!cfg.servidorUrl) await chrome.storage.local.set({ extension_config: Object.assign({ intervaloMin: 5 }, cfg, { servidorUrl: HOST }) });
    const resp = await new Promise((ok) => { try { chrome.runtime.sendMessage({ type: 'SYNC_AGORA' }, (x) => { void chrome.runtime.lastError; ok(x); }); } catch (e) { ok(null); } });
    if (resp && resp.ok) return { estado: 'ok', msg: resp.skus + ' SKU(s) frágeis na lista' };
    if (resp && resp.ok === false) return { estado: 'erro', msg: curto(resp.erro || 'a sincronização falhou') };
    const d = (await local(['fragile_data'])).fragile_data;
    if (d && d.skus) return { estado: 'ok', msg: Object.keys(d.skus).length + ' SKU(s) frágeis na lista (da última sincronização)' };
    return { estado: 'erro', msg: 'sem resposta da sincronização — recarregue a extensão e tente de novo' };
  }

  /* o Madeira precisa da aba do painel aberta e logada (a página é quem lê os lotes) */
  async function mm(emp, opc) {
    if (!tbTem(emp, 'mm')) return { estado: 'info', msg: 'não se aplica a esta empresa' };
    const c = await local(['syncKey', 'tb_empresa']); if (!c.syncKey) return { estado: 'chave', msg: 'falta a chave do Madeira Madeira' };
    /* Codex #845 (4): o fundo da extensão manda os lotes pra empresa GRAVADA na hora do envio — se outra tela (popup, outra
       aba da Central) trocou a empresa, a confirmada aqui não é mais o destino: não começa */
    if (c.tb_empresa && c.tb_empresa !== emp) return { estado: 'erro', msg: 'a empresa desta instalação mudou em outra tela — recarregue a Central e confira a empresa antes de sincronizar o Madeira' };
    let tabs = [];
    try { tabs = await chrome.tabs.query({ url: 'https://painelmarketplace.madeiramadeira.com.br/*' }); } catch (e) { tabs = []; }
    if (!tabs || !tabs.length) return { estado: 'abrir', msg: 'abra o painel do Madeira Madeira e faça login', site: 'https://painelmarketplace.madeiramadeira.com.br/' };
    const pedido = Date.now() + '-' + Math.random().toString(36).slice(2);
    const meu = (s) => !!s && s.motivo === 'manual' && Array.isArray(s.pedidos) && s.pedidos.indexOf(pedido) !== -1;
    const esperaMs = (opc && opc.esperaMs) || 90000;
    const limiteMs = (opc && opc.limiteMs) || 10 * 60000;
    /* Codex #845: a rodada do Madeira pode passar dos 90 s (60 s por etiqueta, 200 s por rodada, e fila atrás de uma rodada
       automática) — depois do aviso o ouvinte CONTINUA (até 10 min) e o resultado de verdade substitui o aviso, pelo
       `opc.depois`. Sem isso uma sincronização boa deixava a tela vermelha pra sempre. */
    let avisou = false, tAviso = null, tLimite = null, resolver = null;
    const fim = new Promise((ok) => { resolver = ok; });
    const ouvinte = (mud, area) => {
      /* empresa trocada por outra tela no meio da rodada = o destino dos lotes mudou: o resultado não vale pra empresa pedida */
      if (area === 'local' && mud.tb_empresa && mud.tb_empresa.newValue && mud.tb_empresa.newValue !== emp) {
        chrome.storage.onChanged.removeListener(ouvinte); clearTimeout(tAviso); clearTimeout(tLimite);
        const r = { estado: 'erro', msg: 'a empresa foi trocada em outra tela durante a sincronização — os lotes podem ter ido pra outra empresa; confira e sincronize de novo' };
        if (avisou) { if (opc && typeof opc.depois === 'function') opc.depois(r); } else resolver({ __empresa: r });
        return;
      }
      if (area !== 'local' || !mud.ultimoStatus) return;
      const nv = mud.ultimoStatus.newValue || {};
      if (!meu(nv)) return;
      chrome.storage.onChanged.removeListener(ouvinte); clearTimeout(tAviso); clearTimeout(tLimite);
      if (avisou) { if (opc && typeof opc.depois === 'function') opc.depois(lerResultadoMM(nv)); } else resolver(nv);
    };
    chrome.storage.onChanged.addListener(ouvinte);
    tAviso = setTimeout(() => { avisou = true; resolver(null); }, esperaMs);
    tLimite = setTimeout(() => { chrome.storage.onChanged.removeListener(ouvinte); if (opc && typeof opc.depois === 'function') opc.depois({ estado: 'erro', msg: 'a sincronização não terminou em ' + Math.round(limiteMs / 60000) + ' min — VPN ligada? painel logado? Recarregue a página do Madeira (F5) e tente de novo' }); }, limiteMs);
    const entregue = await new Promise((ok) => { try { chrome.tabs.sendMessage(tabs[0].id, { tipo: 'MM_SYNC_AGORA', pedido }, () => ok(!chrome.runtime.lastError)); } catch (e) { ok(false); } });
    if (!entregue) {
      chrome.storage.onChanged.removeListener(ouvinte); clearTimeout(tAviso); clearTimeout(tLimite);
      return { estado: 'abrir', msg: 'recarregue a página do Madeira Madeira (F5) e tente de novo', site: 'https://painelmarketplace.madeiramadeira.com.br/' };
    }
    const s = await fim;
    if (s && s.__empresa) return s.__empresa;
    /* `andando: true` = a rodada CONTINUA lá na página do Madeira; o fim chega pelo `opc.depois` (resultado ou limite) */
    if (!s) return { estado: 'pendente', andando: true, msg: 'ainda sincronizando (lendo os lotes e baixando as etiquetas — pode levar alguns minutos); o resultado aparece aqui quando terminar' };
    return lerResultadoMM(s);
  }
  /* o resultado de uma rodada do Madeira, no formato da Central. Codex #845: lote lido com ETIQUETA NÃO ENTREGUE não é
     "tudo certo" — o bg-mm grava ok:true com `zpl_falhas`, e a tela do módulo já mostrava; aqui também. */
  function lerResultadoMM(s) {
    if (s.etapa === 'ler_mm') return { estado: 'login', msg: 'não consegui ler os lotes (status ' + (s.status || '?') + ') — o painel está logado?', site: 'https://painelmarketplace.madeiramadeira.com.br/' };
    if (!s.ok) return { estado: 'erro', msg: curto(s.erro || ('status ' + s.status)) };
    const base = 'lidos ' + (s.lidos || 0) + ', prontos ' + (s.prontos || 0) + (s.etiquetas ? ', etiquetas ' + s.etiquetas : '');
    const falhas = Array.isArray(s.zpl_falhas) ? s.zpl_falhas : [];
    if (falhas.length) return { estado: 'pendente', msg: 'sincronizado (' + base + '), mas ' + falhas.length + ' etiqueta(s) ainda não entregue(s): ' + curto(falhas.map((f) => 'lote ' + f.batch + ' — ' + f.motivo + (f.esperando ? ' (tenta de novo sozinho)' : '')).join('; ')) };
    return { estado: 'ok', msg: 'sincronizado: ' + base };
  }

  /* o código da coleta NÃO é reenviado pelo "atualizar tudo" (cada reenvio manda e-mail pro estoque): só o estado.
     2.1.33: a chave é CONFERIDA no servidor (antes era só "chave salva": a chave errada ficava verde) e a última tentativa
     que NÃO saiu aparece com o motivo — o que o fundo guardou (bg-coleta.js › coleta_status), que a Central escondia. */
  const COLETA_NAO_SAIU = ['falha_envio', 'sem_destino', 'email_nao_configurado', 'sem_chave_no_servidor', 'resposta_ilegivel', 'rede'];
  /* 2.1.49 (27/12): quem sabe se o código foi é o SERVIDOR (ele guarda o que o e-mail não levou e tenta de novo sozinho). A Central lia só a lembrança deste navegador, sem dizer
     o dia: uma falha de ontem, já resolvida, ou o e-mail fora do ar viravam "o servidor não respondeu (acordando?)". */
  const diaDe = (t) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)); return /^\d{4}-\d{2}-\d{2}$/.test(p) ? p : ''; };
  const quandoFoi = (t) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(t)).replace(',', ' às');
  const diaBonito = (d) => String(d).split('-').reverse().join('/');
  async function coleta(emp) {
    const c = await local(['coleta_key', 'coleta_ok', 'coleta_status']);
    if (!c.coleta_key) return { estado: 'chave', msg: 'falta a TOOLBOX_KEY' };
    const ch = (await conferirChaves(emp, ['toolbox'])).toolbox;
    const aqui = c.coleta_ok && c.coleta_ok.empresa === emp ? String(c.coleta_ok.dia) : '', srv = ch && ch.entrega, dia = srv && srv.ultimo_dia > aqui ? String(srv.ultimo_dia) : aqui;
    const ultimo = 'último código entregue: ' + (dia ? diaBonito(dia) : 'nenhum ainda');
    if (!ch) return { estado: 'erro', msg: 'escolha a empresa desta instalação' };
    if (ch.estado === 'recusada') return { estado: 'chave', msg: 'a TOOLBOX_KEY foi RECUSADA pelo servidor — o código da coleta NÃO está chegando ao estoque. Copie o valor de ' + ONDE_ESTA.toolbox() + ', cole no campo da TOOLBOX_KEY, salve e recarregue a página de Vendas do ML · ' + ultimo };
    if (ch.estado !== 'ok') return { estado: 'erro', msg: 'TOOLBOX_KEY: ' + ch.msg + ' · ' + ultimo };
    const e = srv && srv.esperando;
    if (e) return { estado: e.proxima_em ? 'pendente' : 'erro', msg: 'o código de hoje chegou ao servidor, mas o e-mail pro estoque não saiu: ' + curto(e.erro) + ' · ' + (e.proxima_em ? 'ele tenta de novo sozinho às ' + quandoFoi(e.proxima_em).split(' às ')[1] : 'isso não passa sozinho: tem que acertar no Render') + ' · enquanto isso o código aparece no checkout · ' + ultimo };
    const s = c.coleta_status;
    /* a falha que este navegador lembra só está resolvida se um e-mail saiu DEPOIS dela: o que foi mais cedo no mesmo dia não prova nada (Codex #2144) */
    const saiuDepois = !!(srv && s && (srv.ultima_em ? Date.parse(srv.ultima_em) > s.quando : srv.ultimo_dia && srv.ultimo_dia > diaDe(s.quando)));
    /* Codex #1416: só a tentativa DESTA empresa (bg-coleta.js grava de quem foi o envio) — a falha da empresa de antes, ou
       uma tentativa sem dono (gravada por versão anterior), não decide o estado do módulo desta */
    if (s && s.ok === false && s.empresa === emp && COLETA_NAO_SAIU.indexOf(s.via) !== -1 && !saiuDepois) return { estado: 'erro', msg: 'a chave confere, mas a última tentativa de mandar o código (' + quandoFoi(s.quando) + ') NÃO saiu: ' + curto(s.msg || s.via) + ' · ' + ultimo };
    return { estado: 'ok', msg: 'chave conferida no servidor · ' + ultimo + ' (vai sozinho quando alguém abre a página de Vendas do ML)' };
  }

  /* 2.1.17 — NF em "Consultar situação": a rodada acontece DENTRO da página do Bling (ct-situacao.js); aqui a Central pede
     uma rodada agora e mostra o resultado. Sem aba do Bling aberta não há onde rodar. */
  function lerStatusSituacao(s) {
    const B = 'https://www.bling.com.br/notas.fiscais.php';
    if (!s) return { estado: 'pendente', msg: 'a rodada começou e ainda não terminou — clique de novo em instantes' };
    if (s.via === 'vazio') return { estado: 'ok', msg: 'nenhuma nota parada em "Consultar situação"' };
    if (s.via === 'validadas') return { estado: 'ok', msg: curto(s.msg) };
    if (s.via === 'nao_logado') return { estado: 'login', msg: curto(s.msg), site: B };
    if (s.via === 'sem_chave' || s.via === 'chave_recusada') return { estado: 'chave', msg: curto(s.msg) };
    if (s.via === 'pendente') return { estado: 'pendente', msg: curto(s.msg) };
    return { estado: 'erro', msg: curto(s.msg || s.via) };
  }
  async function situacao(emp, opc) {
    const B = 'https://www.bling.com.br/notas.fiscais.php';
    { const ch = await lerChaves(); if (!ch.toolbox && !ch.admin) return { estado: 'chave', msg: 'falta a TOOLBOX_KEY (ou a ADMIN_KEY)' }; }   /* 2.1.18: basta a chave da Toolbox */
    const antes = ((await local(['sit_status'])).sit_status || {}).quando || 0;
    const chegou = new Promise((ok) => {
      let t = null;
      const ouv = (mud, area) => { if (area !== 'local' || !mud.sit_status) return; const nv = mud.sit_status.newValue; if (!nv || !(nv.quando > antes)) return; chrome.storage.onChanged.removeListener(ouv); clearTimeout(t); ok(nv); };
      chrome.storage.onChanged.addListener(ouv);
      t = setTimeout(() => { chrome.storage.onChanged.removeListener(ouv); ok(null); }, (opc && opc.esperaMs) || 45000);
    });
    const r = await new Promise((ok) => { try { chrome.runtime.sendMessage({ tipo: 'SITUACAO_AGORA' }, (x) => { void chrome.runtime.lastError; ok(x); }); } catch (e) { ok(null); } });
    if (!r || !r.abas) return { estado: 'abrir', msg: 'abra o Bling da ' + NOME[emp] + ' (qualquer página) — a consulta roda dentro dele, sozinha', site: B };
    if (r.ocupado) { const s2 = await chegou; return s2 ? lerStatusSituacao(s2) : { estado: 'pendente', msg: 'já tem uma rodada em andamento — o resultado aparece aqui em instantes (clique de novo)' }; }
    if (!r.chamou) return { estado: 'abrir', msg: 'recarregue a página do Bling (F5) e clique de novo', site: B };
    return lerStatusSituacao(await chegou);
  }

  const ACOES = { shopee, bling, mm, respostas, fragil, situacao, coleta };

  /* O "ATUALIZAR E VALIDAR TUDO": uma ação por vez, na ordem da lista da empresa; uma que falha não derruba as outras */
  async function atualizarTudo(emp, aoAndar, acoes) {
    const A = acoes || ACOES; const saida = [];
    for (const item of itensDa(emp)) {
      if (aoAndar) aoAndar(item.id, { estado: 'rodando', msg: 'conferindo…' });
      let r;
      try { r = await A[item.id](emp, { depois: (r2) => { if (aoAndar && r2 && r2.estado) aoAndar(item.id, r2, true); } }); } catch (e) { r = { estado: 'erro', msg: curto((e && e.message) || e) }; }
      if (!r || !r.estado) r = { estado: 'erro', msg: 'sem resposta' };
      saida.push(Object.assign({ id: item.id }, r));
      if (aoAndar) aoAndar(item.id, r);
    }
    return saida;
  }

  root.tbAcoes = { HOST, CHECKOUT, NOME, LOJA_RESPOSTAS, ITENS, ORIGENS, sitesSemPermissao, lerStatusSituacao, itensDa, lerChaves, gravarChaves, temShopeeFull, ACOES, atualizarTudo, lerResultadoMM, cookiesDoSite, conferirChaves, chavesDa };
})(typeof self !== 'undefined' ? self : this);
