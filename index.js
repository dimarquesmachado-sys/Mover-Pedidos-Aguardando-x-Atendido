'use strict';

/* 27/12 — antes de tudo: o serviço sobe com a memória do `npm start`, mesmo quando o Render o chama por `node index.js` (lib/memoria-do-servico) */
if (require.main === module) require('./lib/memoria-do-servico').rearrancar();

// Rede de saída: esta instância NÃO tem rota IPv6 (ENETUNREACH em tudo).
// 1) ipv4first: coloca o IPv4 na frente na resolução de DNS.
// 2) autoSelectFamily(false): desliga o "Happy Eyeballs" do Node, que tentava
//    IPv4 e IPv6 em paralelo — o IPv6 quebrado matava a conexão no meio
//    ("Premature close"). Sem ele, o Node usa só IPv4, que funciona (testado:
//    Supabase 401, BrasilAPI 200, Bling 200 por IPv4). Vale p/ TODO o processo.
try { require('dns').setDefaultResultOrder('ipv4first'); } catch (e) { console.warn('dns ipv4first indisponível:', e.message); }
try { require('net').setDefaultAutoSelectFamily(false); } catch (e) { console.warn('autoSelectFamily indisponível:', e.message); }

/* 27/12 — a senha da equipe num lugar só (EQUIPE_SENHAS): antes de qualquer tela ler a lista dela, e da rede da saída (que esconde a senha nova) */
require('./lib/http/senhas-da-equipe').aplicar();

/* 17/12 — NENHUM SEGREDO SAI: a rede da saída (lib/http/saida-sem-segredo) entra ANTES de qualquer módulo carregar, pra
   valer também pro que cada um escreve no log ao subir. O dono: "Jamais pode entregar a admin key ou outras senhas." */
const saidaSemSegredo = require('./lib/http/saida-sem-segredo');
saidaSemSegredo.instalar({ pastasDeToken: [
  { pasta: process.env.SEGREDOS_PASTA || '/data', fundo: 1 },
  { pasta: process.env.MAGALU_DATA_DIR || '/data/magalu', fundo: 0, nome: /^(bling-cookie-)?[a-z]+\.json$/ },
] });

const http = require('http');
const cron = require('node-cron');
const agendas = require('./lib/agendas-do-processo');   /* 28/12 (Codex A155): o que dispara sozinho e não é cron de empresa — para no encerramento */
const { json, readBody } = require('./lib/http');
const { lerChaveAdmin } = require('./lib/http/chave-admin');
const empresas = require('./config/empresas');
const magaluOauth = require('./magalu-oauth');   // handler global das rotas /magalu/*
const tiktokOauth = require('./tiktok-oauth');
const tiktokAds = require('./tiktok-ads');     // 18/08: gasto com anúncios vem de OUTRA API (API for Business)   // handler global das rotas /tiktok/* (14/08)

const TZ = process.env.TZ || 'America/Sao_Paulo';

// ── Boot log ──────────────────────────────────────────────────────────
console.log('╔══════════════════════════════════════════╗');
console.log('║  Bling Automação UNIFICADO v3.0           ║');
console.log('║  Multi-empresa / Multi-funcionalidade     ║');
console.log('╚══════════════════════════════════════════╝');
console.log('Timezone:', TZ);
console.log('Iniciado:', new Date().toLocaleString('pt-BR', { timeZone: TZ }));
console.log('Empresas ativas:', empresas.map(e => e.nome).join(', ') || '(nenhuma)');

function ts() {
  return new Date().toLocaleString('pt-BR', { timeZone: TZ });
}

// ── Agendar crons de cada empresa ────────────────────────────────────
const _tarefasCron = [];   /* 15/11 (Codex P2-9): as agendas param no encerramento */
function agendarCron(empresa, expr, label, fn) {
  if (!expr) return;
  _tarefasCron.push(cron.schedule(expr, () => {
    console.log(`\n[${empresa.nome}] [CRON ${label}] ${ts()}`);
    // 13/10: a rotina AGENDADA roda num contexto de FUNDO — as chamadas ao Bling dela (lib/checkout/base-funcoes) pedem a
    // vez ao porteiro e aparecem no /bling-ritmo/estado com o nome '<empresa>.<rotina>'
    const { emFundo } = require('./lib/checkout/contexto-fundo');
    Promise.resolve()
      .then(() => emFundo(String(empresa.id || empresa.nome || 'mp') + '.' + label, () => fn()))
      .catch(e => console.error(`[${empresa.nome}] [${label}] erro:`, e.message));
  }, { timezone: TZ }));
  console.log(`  [${empresa.nome}] cron ${label}: ${expr}`);
}

// Aceita string OU array de expressões cron. Agenda todas.
function agendarCrons(empresa, expr, label, fn) {
  if (!expr || !fn) return;
  const arr = Array.isArray(expr) ? expr : [expr];
  arr.forEach((e, i) => agendarCron(empresa, e, arr.length > 1 ? `${label}-${i+1}` : label, fn));
}

console.log('\n── Agendando crons ──');
for (const emp of empresas) {
  const { crons: c, rotinas: r } = emp;

  // F1 — Expediente
  if (c.expediente && r.rotinaExpediente) {
    agendarCrons(emp, c.expediente, 'F1', r.rotinaExpediente);
  }

  // F2 — Virada
  if (c.virada && r.rotinaVirada) {
    agendarCrons(emp, c.virada, 'F2-Virada', r.rotinaVirada);
  }

  // F2 — Manhã / diurno
  if (c.manha && r.rotinaManha) {
    agendarCrons(emp, c.manha, 'F2-Manha', r.rotinaManha);
  }

  // Corrigir-NFs
  if (c.corrigirNFs && r.corrigirNFs) {
    agendarCrons(emp, c.corrigirNFs, 'CorrigirNFs', r.corrigirNFs);
  }

  // F3 — NF-e → Mercado Livre (envio dos dados fiscais)
  if (c.nfeMl && r.nfeMl) {
    agendarCrons(emp, c.nfeMl, 'F3-NFeML', r.nfeMl);
  }

  // ════════════════════════════════════════════════════════════════
  // Crons CUSTOMIZADOS — pega qualquer chave de c que NAO seja uma
  // das hardcoded acima, e tenta achar a rotina com mesmo nome em r.
  // Permite modulos novos (auto-mensagens, lixas-combinar, etc) usar
  // crons sem precisar editar este arquivo.
  // ════════════════════════════════════════════════════════════════
  const cronsConhecidos = new Set([
    'expediente', 'virada', 'manha', 'corrigirNFs', 'nfeMl'
  ]);
  if (c) {
    for (const chaveCron of Object.keys(c)) {
      if (cronsConhecidos.has(chaveCron)) continue;
      const fn = r?.[chaveCron];
      if (fn && c[chaveCron]) {
        agendarCrons(emp, c[chaveCron], chaveCron, fn);
      }
    }
  }
}


/* ml-full b8 — VIGIA DIARIA do Full do ML (pedido do dono, 02/10). A nativa do Bling
   importa o Full; a vigia confere toda madrugada a semana que terminou anteontem e
   deixa no ZIP (/ml-full/zip) o que faltar. Padrao: so a Girassol, 03:00 de Sao Paulo
   (fora do horario do galpao). Env: ML_FULL_VIGIA_EMPRESAS=girassol,amb,good pra
   ampliar ("" = nenhuma); ML_FULL_VIGIA_CRON=off pra desligar ou outra expressao.
   25/12: de 04/12 a 25/12 ela nao comecou nenhuma noite. O node-cron so dispara se o processo estiver livre no SEGUNDO
   marcado, e o backup do /data roda as 03:00:00 segurando o processo (tar sincrono): o disparo se perde, sem aviso. Um
   reinicio nessa hora perde do mesmo jeito. Por isso sao varias chances, das 3h as 5h30, e `umaPorNoite` faz valer so uma. */
{
  const exprVigia = String(process.env.ML_FULL_VIGIA_CRON || '0,30 3-5 * * *').trim();
  let empresasVigia = [];
  /* Codex #570 (P2): so empresas ATIVAS (EMPRESAS/SKIP_EMPRESAS ja aplicados em config/empresas) — a
     vigia chama ML/Bling e grava em /data, nao pode acordar loja que o deploy desligou. */
  try {
    /* alias x id canonico (achado E): a env pode trazer `amb` e a lista de ativas devolve `ambtotal` */
    const { ativas: ativasVigia, fora } = require('./ml-full').vigiaSelecionar(require('./ml-full').vigiaEmpresas(), (empresas.lojas || []).map(l => l.id));
    empresasVigia = ativasVigia;
    if (fora.length) console.log('  [ml-full] vigia diaria: ignorando empresa(s) inativa(s): ' + fora.join(', '));
  } catch (e) { console.error('[ml-full] vigia: modulo nao carregou:', e && e.message); }
  if (exprVigia.toLowerCase() !== 'off' && empresasVigia.length && cron.validate(exprVigia)) {
    agendas.noHorario('ml-full.vigia', exprVigia, () => {
      try { console.log('[ml-full] vigia diaria:', JSON.stringify(require('./ml-full').vigiaDiaria(empresasVigia, Date.now(), { umaPorNoite: true }))); }
      catch (e) { console.error('[ml-full] vigia diaria erro:', e && e.message); }
    }, { timezone: TZ });
    console.log(`  [ml-full] vigia diaria: ${exprVigia} (${TZ}) — ${empresasVigia.join(', ')}`);
  } else if (exprVigia.toLowerCase() !== 'off' && empresasVigia.length) {
    console.error(`  [ml-full] vigia diaria NAO agendada: expressao invalida "${exprVigia}"`);
  }
}

// ── HTTP server ──────────────────────────────────────────────────────
// Carrega handlers de cada empresa
const handlers = empresas.map(e => ({
  nome: e.nome,
  id: e.id,
  handle: e.routes(readBody)
}));

const autorizacaoConfirmada = require('./lib/http/autorizacao-confirmada').criar({ chave: () => process.env.ADMIN_KEY || '' });
const passeAdmin = require('./lib/checkout/passe-rotas').criar();   /* 27/12: o login único do admin entre os sistemas */
const fotosIa = require('./lib/drive-imagens-entrada').criar();   /* 28/12: o 🖼️ Fotos IA da barra, com o login do checkout */
const _porta = require('./lib/encerramento').criarPorta();   /* 26/12 (Codex A154): os pedidos em aberto — o deploy espera por eles */
const server = http.createServer(_porta.vigia(require('./lib/http/resposta-sempre').sempreResponde(async (req, res) => {   /* 26/12: endereço inválido e erro solto também têm resposta */
  saidaSemSegredo.protegerResposta(res, req);   /* 17/12: corpo e cabeçalho de TODA resposta passam pela rede dos segredos */
  const { method, url } = req;
  const urlObj = new URL(url, 'http://localhost');
  const path = urlObj.pathname;

  // ── TRAVA CENTRAL DE SEGURANÇA (ampliada 04/07/2026) ────────────────
  // Rotas administrativas que disparam rotinas reais (/run, /robo, /forcar),
  // trocam tokens (/setup*) ou VAZAM credenciais/dados (/debug*). Estavam
  // abertas p/ internet nos módulos fiscais (girassol/amb/good, auth=0) e no
  // auto-mensagens. Agora exigem ADMIN_KEY (header ou ?k=). Sem a env, ficam
  // 404 (seguro).
  // NÃO afeta: callbacks OAuth (Bling/ML/Shopee redirecionam pra cá — esses pedem a confirmação do admin, 26/12) nem o
  // login/painéis dos módulos com autenticação própria (ponto, estoque, etc).
  //
  // 14/09 (Codex, P2): esta trava rodava ANTES da leitura por header dos módulos
  // (lerChaveAdmin), então uma chamada só-com-header pra /debug-cobertura, /setup*
  // ou /run das empresas morria aqui com 404 antes de a rota migrada nem ver o
  // header. Agora a trava central lê pela mesma função.
  const ADMIN_KEY = process.env.ADMIN_KEY || '';
  /* 01/11 (auditoria Codex F01): a regra é a MESMA do porteiro de cada empresa (lib/http/rotas-protegidas) — o que a
     empresa deixa passar sem sessão é exatamente o que este porteiro tranca com a chave. Callback = caminho que TERMINA
     em /callback (antes: qualquer caminho que contivesse '/callback') */
  const { ehRotaCentralAdmin: _ehCentral, ehCallbackOAuth: _ehCallback, ehRotaRoboToolbox: _ehRoboToolbox, chaveToolboxConfere: _toolboxConfere } = require('./lib/http/rotas-protegidas');
  const ehCallback = _ehCallback(path); // OAuth — nunca trancar
  let ehAdmin = _ehCentral(path);
  if (ehAdmin && !ehCallback) {
    /* 12/11: as duas rotas do "Consultar situação" da Toolbox passam também com a CHAVE DA TOOLBOX (só no header) — pra a
       Toolbox rodar nos computadores do galpão sem a chave de admin. O resto continua só admin. */
    const _passaToolbox = _ehRoboToolbox(path) && _toolboxConfere(req.headers['x-toolbox-key'], process.env.TOOLBOX_KEY);
    if (!_passaToolbox && (!ADMIN_KEY || lerChaveAdmin(req, urlObj) !== ADMIN_KEY)) {
      return json(res, 404, { error: 'not found', path });
    }
  }

  /* 26/12: a volta do OAuth só troca o login da empresa depois que o admin confirma (lib/http/autorizacao-confirmada) */
  if (await autorizacaoConfirmada(req, res, urlObj)) return;
  if (await passeAdmin(req, res, urlObj)) return;
  if (await fotosIa(req, res, urlObj)) return;

  /* 23/12 — CONECTOR DE LEITURA (lib/conector-leitura): o Claude consulta o dashboard, a fila do galpão e a saúde das
     rotinas, sem editar nada. O dono: "Nao é melhor criar um acesso ao dashboard checkout etc tudo nosso só com visao sem
     edição?". Nasce DESLIGADO (sem a env CONECTOR_LEITURA_SENHA a peça devolve false e o caminho segue pro 404 de sempre). */
  if (path.startsWith('/conector-leitura') || path.startsWith('/.well-known/oauth-')) {
    try { if (await require('./lib/conector-leitura').doServico().tratar(req, res, urlObj)) return; }
    catch (e) { console.error('[conector-leitura] erro:', e && e.message); return json(res, 500, { error: 'erro no conector de leitura' }); }
  }

  /* Estáticos COMUNS a todos os painéis (28/08): /comum/<arquivo> — hoje a barra de
     navegação (nav.js), peça ÚNICA que cada painel carrega com uma linha de <script>.
     Só serve arquivos existentes dentro de public/comum, sem path traversal. */
  if (path.startsWith('/comum/')) {
    const rel = path.replace('/comum/', '');
    const dirComum = require('path').join(__dirname, 'public', 'comum');
    const full = require('path').join(dirComum, rel);
    const fsx = require('fs');
    if (full.startsWith(dirComum) && fsx.existsSync(full) && fsx.statSync(full).isFile()) {
      const ext = require('path').extname(full).toLowerCase();
      const mime = { '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' }[ext] || 'application/octet-stream';
      /* o arquivo com a versão no nome (chart-4.4.1.umd.js) nunca muda: o navegador guarda e não baixa de novo a cada tela */
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': /-\d+\.\d+\.\d+\./.test(rel) ? 'public, max-age=31536000, immutable' : 'no-cache' });
      return fsx.createReadStream(full).pipe(res);
    }
    res.writeHead(404); return res.end('not found');
  }

  /* Canário de tokens Bling (28/08): detalhes exigem ADMIN_KEY; o /alerta é público mas só
     devolve um booleano — a barra de navegação usa pra mostrar o aviso sem expor nada. */
  /* 20/10: ESTADO DO F1/F2 de cada empresa (lib/fiscal/trava-fluxos) — última rodada, duração, erro, se está rodando
     (e há quanto tempo), contagens e uma amostra do que decidiu de cada pedido (mover / fica / loja fora do Mercado
     Envios). Responde o "por que o pedido com etiqueta não foi pro ATENDIDO?" sem caçar no log. ADMIN_KEY. */
  if (path === '/diagnostico/fluxos') {
    const ADMIN_KEY_F = process.env.ADMIN_KEY || '';
    if (!ADMIN_KEY_F || lerChaveAdmin(req, urlObj) !== ADMIN_KEY_F) { res.writeHead(404); return res.end('not found'); }
    const out = {};
    for (const emp of empresas) {
      try { out[emp.id || emp.nome] = (emp.rotinas && typeof emp.rotinas.estadoFluxos === 'function') ? emp.rotinas.estadoFluxos() : null; }
      catch (e) { out[emp.id || emp.nome] = { erro: String(e.message || e) }; }
    }
    return json(res, 200, { ok: true, agora: new Date().toISOString(), trava_max_min: Number(process.env.FLUXOS_TRAVA_MAX_MIN || 30), empresas: out });
  }

  /* 18/12 -- AS CHAVES QUE ESTE SERVIÇO GUARDA DOS OUTROS AINDA BATEM? (lib/conferir-chaves) O dono, depois de trocar a
     ADMIN_KEY que vazou: "acho q troquei tudo, não faço ideia" … "checar" … "se alguma env var tem q mudar". Pergunta a
     cada serviço de destino e responde pelo NOME da variável; nunca devolve chave. ADMIN_KEY. */
  if (path === '/diagnostico/chaves') {
    const ADMIN_KEY_C = process.env.ADMIN_KEY || '';
    if (!ADMIN_KEY_C || lerChaveAdmin(req, urlObj) !== ADMIN_KEY_C) { res.writeHead(404); return res.end('not found'); }
    /* 19/12: + a TOOLBOX_KEY que a Toolbox de cada navegador manda (a anotação da rota do código da coleta), só das empresas
       com o checkout DE PÉ — os módulos que este processo carregou (config/empresas, com EMPRESAS / SKIP_EMPRESAS aplicados) */
    const toolbox = () => require('./lib/checkout/ml-codigo-coleta').tentativasDasEmpresas({ modulos: empresas.map((m) => m && m.id) });
    return require('./lib/conferir-chaves').criar({ toolbox }).conferir().then((r) => json(res, 200, r)).catch((e) => json(res, 500, { ok: false, erro: String((e && e.message) || e) }));
  }

  if (path === '/diagnostico/tokens') {
    const canario = require('./lib/canario-tokens');
    const ADMIN_KEY_D = process.env.ADMIN_KEY || '';
    if (!ADMIN_KEY_D || lerChaveAdmin(req, urlObj) !== ADMIN_KEY_D) {
      res.writeHead(404); return res.end('not found');
    }
    if (urlObj.searchParams.get('agora') === '1') {
      return canario.verificarTodos().then(e => json(res, 200, e)).catch(e => json(res, 500, { erro: e.message }));
    }
    return json(res, 200, canario.lerEstado());
  }
  /* 25/12: o backup do /data ficou 40 dias parado sem ninguém ver. Pública como as outras da barra: só diz se parou, por quê
     (falhou / parado) e há quantos dias — o erro inteiro fica no /backup-github/health, com a chave. */
  if (path === '/diagnostico/backup/alerta') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    return json(res, 200, require('./lib/backup-estado').situacao());
  }
  if (path === '/diagnostico/tokens/alerta') {
    const canario = require('./lib/canario-tokens');
    /* 30/09 - CORS: a barra de paineis (nav.js) e carregada tambem pelo Devolucoes,
       em OUTRO host, e agora chama este alerta de la. A rota ja era publica por
       desenho (so um booleano, sem detalhe) — liberar a origem nao expoe nada. */
    res.setHeader('Access-Control-Allow-Origin', '*');
    return json(res, 200, { alerta: canario.temAlerta() });
  }

  /* Canário dos MÓDULOS de extensão (29/08): a extensão manda sinal de vida ao montar.
     POST é aberto (a extensão não tem ADMIN_KEY e o dado não é sensível), mas só aceita
     ids conhecidos e tem teto de registros — id estranho é ignorado, não incha nada.
     Detalhes exigem ADMIN_KEY; /alerta é público e devolve só o que a barra precisa. */
  if (path === '/diagnostico/modulos' && method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }
  if (path === '/diagnostico/modulos' && method === 'POST') {
    res.setHeader('Access-Control-Allow-Origin', '*');   /* sinal vem de páginas de terceiros (Bling, ML, MM) */
    const canario = require('./lib/canario-modulos');
    return readBody(req).then(body => {
      const ok = canario.registrar(body && body.modulo, body && body.empresa, body && body.versao, body && body.fase, !!(body && body.alvo === true));
      json(res, ok ? 200 : 400, { ok });
    }).catch(() => json(res, 400, { ok: false }));
  }
  /* Heartbeat da extensão (1x/dia por empresa) — separa extensão removida de módulo não usado. */
  if (path === '/diagnostico/modulos/vivo' && method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }
  if (path === '/diagnostico/modulos/vivo' && method === 'POST') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const canario = require('./lib/canario-modulos');
    return readBody(req).then(body => {
      const ok = canario.registrarVivo(body && body.empresa, body && body.versao);
      json(res, ok ? 200 : 400, { ok });
    }).catch(() => json(res, 400, { ok: false }));
  }

  if (path === '/diagnostico/modulos' && method === 'GET') {
    const canario = require('./lib/canario-modulos');
    const ADMIN_KEY_M = process.env.ADMIN_KEY || '';
    if (!ADMIN_KEY_M || lerChaveAdmin(req, urlObj) !== ADMIN_KEY_M) { res.writeHead(404); return res.end('not found'); }
    return json(res, 200, canario.estadoCompleto());
  }
  /* 27/10 -- A PARTNER KEY DA SHOPEE de cada empresa (o dono: "me apareça um aviso bem na cara no checkout tipo 5 dias
     antes"): a barra dos painéis (nav.js) consulta e mostra uma faixa por empresa. Pública como as outras da barra
     (sem segredo: empresa, dias, data e o NOME da variável), com CORS. As empresas vêm do registro canônico. */
  if (path === '/diagnostico/shopee-chave/alerta') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const cfgE = require('./lib/checkout/config-empresa');
      const regA = require('./lib/empresas/registro').carregar({ servico: 'mover-pedidos' });
      const emps = [];
      for (const x of regA.ativas()) {
        if (!regA.temCapacidade(x.id, 'checkout')) continue;
        let c = null; try { c = cfgE.configCheckout(x.id); } catch (e) { c = null; }
        if (!c || !c.loja) continue;
        let cacheDir = null; try { cacheDir = require('./' + c.modulo + '/base').CACHE_DIR; } catch (e) { cacheDir = null; }
        /* Codex #754: a loja da Shopee RESOLVIDA (pode ser trocada por variável) — a mesma que o canário confere */
        let lojaSh = c.loja; try { if (c.vendasDia && c.vendasDia.shopeeLoja) lojaSh = c.ler(c.vendasDia.shopeeLoja) || c.loja; } catch (e) { lojaSh = c.loja; }
        emps.push({ id: x.id, nome: x.nome || x.id, tag: c.tag, loja: lojaSh, cacheDir });
      }
      const fsA = require('fs');
      return json(res, 200, require('./lib/checkout/aviso-chave-shopee').montarAlerta(emps, {
        lerJson: (arq) => { try { return JSON.parse(fsA.readFileSync(arq, 'utf8')); } catch (e) { return null; } } }));
    } catch (e) { return json(res, 200, { alerta: false, itens: [], erro: e.message }); }
  }
  /* 27/12 — o Mercado Livre recusou de vez a leitura das notas do Full (ml-full.js › alertaRecusa): a barra avisa. Só o nome da empresa e desde quando */
  if (path === '/diagnostico/ml-full/alerta') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try { return json(res, 200, require('./ml-full').alertaRecusa()); } catch (e) { return json(res, 200, { alerta: false, itens: [] }); }
  }
  if (path === '/diagnostico/modulos/alerta') {
    res.setHeader('Access-Control-Allow-Origin', '*');   // 30/09 - idem tokens/alerta
    const canario = require('./lib/canario-modulos');
    const m = canario.mudos();
    /* 19/12: + o `tipo` ('quebra' | 'sem_leitura' | 'silencio') — a barra (public/comum/nav.js) escolhe o texto por ele, e
       sem ele dizia "sem sinal" pra tudo (a "QUEBRADA" nunca aparecia com esse nome) */
    return json(res, 200, { alerta: m.length > 0, mudos: m.map(x => Object.assign({ modulo: x.modulo, empresa: x.empresa, dias: x.dias, tipo: x.tipo }, x.desde ? { desde: x.desde } : {})), some_em_dias: canario.DIAS_FORA_DE_USO });
  }

  /* 15/09 — PÁGINA DE EMBARQUE: uma tela com o que falta autorizar em cada empresa. Antes
     eram três URLs por empresa e nenhum jeito de saber o que já estava feito sem tentar. O
     desenho repete o do tiktok-oauth, que virou página de botões depois de ele reclamar de
     "4 URLs na mão". Protegida por chave: diz quais contas faltam autorizar, e isso é mapa
     de quem quiser entrar. */
  /* 24/10 — SAÚDE DOS DADOS de cada empresa (o dono: "tinha que ter um esquema que quando ligasse a empresa, isso fosse
     buscado logo de cara"): banco do histórico com a troca segura, histórico do ano começando em janeiro e em dia,
     rotina diária ligada, TikTok coletado — com o que fazer em cada pendência. As empresas vêm da configuração única
     (registro canônico + lib/checkout/config-empresa): empresa nova entra na lista sozinha. Só lê. */
  if (path === '/embarque/dados' && method === 'GET') {
    const kD = require('./lib/http/chave-admin').lerChaveAdmin(req, urlObj);
    if (!process.env.ADMIN_KEY || kD !== process.env.ADMIN_KEY) { res.writeHead(404); return res.end('not found'); }
    const cfgE = require('./lib/checkout/config-empresa');
    const sd = require('./lib/checkout/saude-dados-empresa');
    const pathD = require('path');
    const saida = [];
    /* Codex #735: as empresas vêm do REGISTRO canônico (ativas no deploy e com checkout) — o HISTORICO da configuração só
       guarda as EXCEÇÕES das três antigas; empresa nova (sem exceção nenhuma) ficaria fora da lista */
    const regD = require('./lib/empresas/registro').carregar({ servico: 'mover-pedidos' });
    const idsD = regD.ativas().map((x) => x.id).filter((id) => regD.temCapacidade(id, 'checkout'));
    for (const chave of idsD) {
      let c = null; try { c = cfgE.configCheckout(chave); } catch (e) { c = null; }
      if (!c || !c.loja) continue;
      const e = c.loja;
      const d = {
        supa: require('./lib/supabase').para(e),
        tiktokConectado: () => { try { return !!require('./tiktok-oauth').lerToken(c.tiktokConta || e); } catch (er) { return false; } },
        arquivoTikTok: pathD.join(process.env.TIKTOK_CACHE_DIR || '/data', '_tiktok_financeiro_' + e + '.json'),
        inicioVendas: c.inicioVendas || null,   /* 24/10: a AMB começou em 09/04/2026 — o "começo do ano" dela é dali */
      };
      if (e === 'good') {   /* a única empresa com a chave de desligar a rotina diária do histórico */
        d.diarioDesligado = () => process.env.GOOD_DIARIO_HISTORICO === '0';
        d.comoLigarDiario = 'apagar a variável GOOD_DIARIO_HISTORICO (Render → mover-pedidos-aguardando-x-atendido → Environment)';
      }
      try { saida.push(await sd.verificar(e, d)); } catch (er) { saida.push({ empresa: e, erro: String((er && er.message) || er).slice(0, 160) }); }
    }
    return json(res, 200, { ok: true, pendencias: saida.reduce((n, x) => n + (x.pendencias || 0), 0), empresas: saida });
  }
  if (path === '/embarque') {
    /* usa o helper de hoje: header primeiro, query como compatibilidade. Eu tinha lido o
       ?k= direto e o próprio teste que criei mais cedo pegou — a chave na URL é justamente o
       que a migração existe pra evitar. */
    const k = require('./lib/http/chave-admin').lerChaveAdmin(req, urlObj);
    if (!process.env.ADMIN_KEY || k !== process.env.ADMIN_KEY) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, erro: 'chave inválida' }));
    }
    const painel = require('./lib/fiscal/painel-embarque').criar({
      base: process.env.HOST_PUBLICO || 'https://mover-pedidos-aguardando-x-atendido.onrender.com',
      html: true,
      /* 18/12/2026 (auditoria do Codex, A335) — a lista era escrita aqui à mão com as três históricas: a quarta empresa
         ATIVA ficava sem diagnóstico e a DESLIGADA de propósito aparecia como pendente. Agora sai da seleção fiscal efetiva
         (os módulos que o config/empresas montou), com os caminhos históricos das três preservados (15/09: a ENV precede
         o padrão do código — "pendente" falso manda o dono reautorizar uma conta que funciona, e a reautorização do Bling
         invalida o refresh anterior) e quem ficou fora deste deploy À PARTE. lib/fiscal/embarque-empresas.js. */
      ...(() => {
        let regE = null;
        try { regE = require('./lib/empresas/registro').carregar({ servico: 'mover-pedidos' }); } catch (e) { regE = null; }
        return require('./lib/fiscal/embarque-empresas').listar({ lojas: empresas.lojas || [], registro: regE, raiz: __dirname });
      })(),
    });
    if (urlObj.searchParams && urlObj.searchParams.get('json') === '1') return json(res, 200, { ok: true, empresas: painel.estado(), fora: painel.fora() });
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(painel.pagina());
  }

  // Rota global de health
  if (path === '/health' || path === '/') {
    return json(res, 200, {
      status: 'ok',
      service: 'bling-automacao-unificado',
      time: ts(),
      empresas: empresas.map(e => ({ id: e.id, nome: e.nome })),
      /* 15/11 (Codex P2-9/P2-10/P2-12): o processo que está no ar — versão do Node, teto do heap (prova de que o `npm start`
         valeu), rotinas de fundo em curso e o último encerramento (o que foi cortado no deploy anterior). Sem dado de gente. */
      processo: _encerramento.diagnostico()
    });
  }

  // ── MAGALU OAUTH (handler global /magalu/*) ─────────────────────────
  // Conecta cada empresa à API oficial do Magalu e mantém o refresh_token.
  // Fica ANTES dos handlers de empresa e só trata paths /magalu/*.
  // /magalu/conectar e /magalu/status exigem ADMIN_KEY (?k=); /magalu/callback
  // é OAuth e já passa livre pela trava (path inclui /callback).
  if (path.startsWith('/magalu/')) {
    const precisaAdmin = (path === '/magalu/conectar' || path === '/magalu/status' || path === '/magalu/teste' || path === '/magalu/sonda' || path === '/magalu/valores' || path === '/magalu/financeiro' || path === '/magalu/financeiro-lote' || path === '/magalu/financeiro-cofre' || path === '/magalu/financeiro-coletar' ||
      /* 30/08: cancelamentos/devoluções do Magalu — dado financeiro, mesmo guard das demais */
      path === '/magalu/cancelados' || path === '/magalu/cancelados-coletar' || path === '/magalu/sonda-listagem' ||
      path === '/magalu/cruzar-cancelados' || path === '/magalu/sonda-eventos' ||   /* as duas: cada PR acrescentou uma */
      path === '/magalu/sonda-modalidade');
    if (precisaAdmin) {
      if (!ADMIN_KEY || lerChaveAdmin(req, urlObj) !== ADMIN_KEY) {
        return json(res, 404, { error: 'not found', path });
      }
    }
    try {
      const tratou = await magaluOauth.tratar(req, res, urlObj);
      if (tratou) return;
    } catch (e) {
      console.error('[magalu-oauth] erro:', e.message);
      return json(res, 500, { error: e.message });
    }
  }

  // ── TikTok Shop (14/08) ────────────────────────────────────────────────
  // Bloco IRMÃO do magalu (não aninhado — aninhar faria a rota nunca ser alcançada).
  // Só admin: todas as rotas /tiktok/* exigem ?k=ADMIN_KEY, exceto /tiktok/callback,
  // que é o retorno do OAuth e chega sem chave.
  /* 30/08 — EMBARCAR EMPRESA: um comando pra ligar uma empresa nova, em vez de caçar token,
     histórico e coleta um por um. Diagnóstico com ?so_conferir=1 (não mexe em nada) e o
     embarque de verdade sem ele. Rota GLOBAL porque o embarque atravessa vários módulos. */
  /* 30/08 (Codex #307) — COLETA DIÁRIA DE TODAS AS EMPRESAS DA LISTA. As noturnas existem
     só pras empresas que têm checkout (Girassol e AMB); uma empresa nova entraria em
     EMPRESAS, seria embarcada... e depois NUNCA MAIS coletaria — o /embarcar prometia que
     "as coletas diárias já cobrem ela" e não era verdade. Este agendador roda as coletas de
     marketplace de cada empresa da lista, uma vez ao dia, sem depender de checkout. */
  if (path === '/coletas-diarias/estado') {
    if (!ADMIN_KEY || lerChaveAdmin(req, urlObj) !== ADMIN_KEY) { json(res, 404, { error: 'not found' }); return; }
    json(res, 200, global.__coletasDiarias || { nunca_rodou: true });
    return;
  }

  if (path === '/embarcar') {
    if (!ADMIN_KEY || lerChaveAdmin(req, urlObj) !== ADMIN_KEY) { json(res, 404, { error: 'not found' }); return; }
    const emb = require('./lib/embarcar-empresa');
    const empresa = String(urlObj.searchParams.get('empresa') || '').toLowerCase().trim();
    if (!empresa) { json(res, 400, { ok: false, erro: 'informe ?empresa=<girassol|good|amb>' }); return; }
    if (urlObj.searchParams.get('so_conferir') === '1') { json(res, 200, emb.conferir(empresa)); return; }

    /* os passos são as coletas que JÁ existem — nada aqui reimplementa nada */
    /* o ctx do TikTok é o mesmo que a noturna monta — escrito aqui porque eu tinha chamado
       duas funções que NÃO existem (ctxTikTok/lojaTikTok); o node --check não pega isso,
       só quebraria na hora de rodar. */
    const fsE = require('fs'), pathE = require('path');
    const ctxTk = {
      CACHE_DIR: process.env.TIKTOK_CACHE_DIR || '/data', path: pathE,
      readJson: (a, p) => { try { return JSON.parse(fsE.readFileSync(a, 'utf8')); } catch (e) { return p; } },
      writeJson: (a, v) => { try { fsE.mkdirSync(pathE.dirname(a), { recursive: true }); } catch (e) {} fsE.writeFileSync(a, JSON.stringify(v, null, 2)); },
      chamar: require('./tiktok-oauth').chamar,
    };
    /* a loja no TikTok é o próprio nome da empresa (env TIKTOK_LOJAS) */
    const passos = [
      { nome: 'cancelamentos do Magalu', integracao: 'magalu', rodar: async (e, d) => {   /* Codex A333: segue a capacidade */
          const m = require('./magalu-oauth');
          /* Codex #307: passa o seller da empresa — o <EMPRESA>_MAGALU_SELLER que criei não
             tinha efeito nenhum porque ninguém o usava. */
          const r = await m.coletarCancelados(e, d, { seller: require('./lib/empresas').sellerMagalu(e) });
          return { ok: r.ok, erro: r.erro, resumo: r.vistos + ' visto(s), ' + r.novos + ' novo(s)' };
      } },
      { nome: 'financeiro do TikTok', integracao: 'tiktok', rodar: async (e, d) => {
          const fin = require('./lib/tiktok-financeiro');
          const r = await fin.coletarFinanceiro(ctxTk, e, d, {});
          return { ok: !r.erro, erro: r.erro, resumo: r.pedidos_novos + ' pedido(s) novo(s)' };
      } },
      { nome: 'devoluções do TikTok', integracao: 'tiktok', rodar: async (e, d) => {
          const fin = require('./lib/tiktok-financeiro');
          const r = await fin.coletarDevolucoesTikTok(ctxTk, e, d);
          return { ok: !r.erro, erro: r.erro, resumo: r.vistas + ' vista(s), ' + r.novas + ' nova(s)' };
      } },
    ];
    /* roda em BACKGROUND: o embarque leva minutos e o navegador desistiria antes */
    const idEmb = Date.now().toString(36);
    if (!global.__embarques) global.__embarques = {};
    global.__embarques[empresa] = { id: idEmb, estado: 'rodando', iniciado: new Date().toISOString() };
    emb.embarcar(empresa, passos, { dias: urlObj.searchParams.get('dias'), forcar: urlObj.searchParams.get('forcar') === '1' })
      .then(r => { global.__embarques[empresa] = Object.assign({ id: idEmb, estado: r.ok ? 'ok' : 'com falhas', terminado: new Date().toISOString() }, r); })
      .catch(e => { global.__embarques[empresa] = { id: idEmb, estado: 'erro', erro: String(e.message || e).slice(0, 160) }; });
    json(res, 202, { ok: true, empresa, em_background: true,
      acompanhe: '/embarcar/status?empresa=' + empresa + '&k=SUA_ADMIN_KEY',
      conferencia: emb.conferir(empresa) });
    return;
  }
  if (path === '/embarcar/status') {
    if (!ADMIN_KEY || lerChaveAdmin(req, urlObj) !== ADMIN_KEY) { json(res, 404, { error: 'not found' }); return; }
    const empresa = String(urlObj.searchParams.get('empresa') || '').toLowerCase().trim();
    const st = (global.__embarques || {})[empresa];
    json(res, 200, st || { ok: false, erro: 'nenhum embarque para ' + empresa + ' neste processo' });
    return;
  }

  if (path.startsWith('/tiktok/')) {
    if (path !== '/tiktok/callback') {
      if (!ADMIN_KEY || lerChaveAdmin(req, urlObj) !== ADMIN_KEY) {
        return json(res, 404, { error: 'not found', path });
      }
    }
    try {
      const tratou = await tiktokOauth.tratar(req, res, urlObj, json);
      if (tratou) return;
    } catch (e) {
      console.error('[tiktok-oauth] erro:', e.message);
      return json(res, 500, { ok: false, erro: String(e.message || e).slice(0, 200) });
    }
    return json(res, 404, { error: 'not found', path });
  }

  // ── TikTok ADS (18/08) — API for Business, app SEPARADO do Shop ────────────────
  if (path.startsWith('/tiktok-ads/')) {
    if (path !== '/tiktok-ads/callback') {
      if (!ADMIN_KEY || lerChaveAdmin(req, urlObj) !== ADMIN_KEY) {
        return json(res, 404, { error: 'not found', path });
      }
    }
    try {
      const tratou = await tiktokAds.tratar(req, res, urlObj, json);
      if (tratou) return;
    } catch (e) {
      console.error('[tiktok-ads] erro:', e.message);
      return json(res, 500, { ok: false, erro: String(e.message || e).slice(0, 200) });
    }
    return json(res, 404, { error: 'not found', path });
  }

  // ── PORTEIRO DE RITMO DO BLING (08/09) — a cota é POR CONTA (CNPJ) ────────────
  // Expedição e módulos daqui dividem a MESMA cota da Girassol (3/s pra conta toda);
  // o porteiro dá permissão antes da chamada, com reserva pra operação (bipagem) e
  // pausa global de 429 em que todos recuam juntos. Contrato: bling-ritmo.js.
  if (path.startsWith('/bling-ritmo/')) {
    /* auth DENTRO do módulo, por header x-ritmo-key com chave DEDICADA (BLING_RITMO_KEY)
       — ?k= foi banido e a ADMIN_KEY geral não serve aqui (Codex #356 r2/r3). */
    try {
      const tratou = await require('./bling-ritmo').tratar(req, res, urlObj, json);
      if (tratou) return;
    } catch (e) {
      console.error('[bling-ritmo] erro:', e.message);
      return json(res, 500, { ok: false, erro: String(e.message || e).slice(0, 200) });
    }
    return json(res, 404, { error: 'not found', path });
  }

  // ── AS CAIXAS DOS PEDIDOS, PROS SERVIÇOS IRMÃOS (22/12) — a Expedição pede uma foto por volume e pergunta aqui quais pedidos têm
  // produto em mais de uma caixa; só leitura do registro, com a chave dedicada dos serviços (x-ritmo-key).
  // Contrato: lib/pedidos-volumes-servico.js.
  if (path === '/servico/pedidos-volumes') {
    try {
      if (require('./lib/pedidos-volumes-servico').tratar(req, res, urlObj, json)) return;
    } catch (e) {
      console.error('[pedidos-volumes-servico] erro:', e.message);
      return json(res, 500, { ok: false, erro: String(e.message || e).slice(0, 200) });
    }
    return json(res, 404, { error: 'not found', path });
  }

  // ── LEITURA DE TOKEN (08/09) — passo 2 do contrato de empresas ────────────────
  // O Devoluções LÊ o token vigente aqui em vez de renovar (dono eleito: este serviço;
  // o refresh do ML é de uso único). Chave PRÓPRIA (ADMIN_TOKEN_LEITURA_KEY), nunca a
  // ADMIN_KEY — e sem a env a rota nasce desligada (503). Contrato e decisões:
  // contrato-empresas.json → passo_2_eleicao.mecanica e interno-token.js.
  /* 25/12: o Devoluções entrega aqui a cópia diária das tabelas dele, pra ela existir FORA do Supabase (lib/backup-devolucoes) — a mesma
     chave dedicada, só no header */
  if (path === '/interno/backup-devolucoes' || path.startsWith('/interno/backup-devolucoes/')) {
    return require('./lib/backup-devolucoes').tratar(req, res, urlObj, json);
  }
  if (path.startsWith('/interno/token/')) {
    try {
      const tratou = await require('./interno-token').tratar(req, res, urlObj, json);
      if (tratou) return;
    } catch (e) {
      console.error('[interno-token] erro:', e.message);
      return json(res, 500, { ok: false, erro: String(e.message || e).slice(0, 200) });
    }
    return json(res, 404, { error: 'not found', path });
  }

  // ── ML FULL (06/09) — NF-e que o PRÓPRIO ML emite no Fulfillment (série 2) ────
  // Fase sonda: provar o contrato da API de invoices com vendas reais antes do motor.
  // Tudo atrás da ADMIN_KEY (sem callback: usa os mlTokenManager que já existem).
  if (path.startsWith('/ml-full/')) {
    /* 29/12 — a PRÉ-CONSULTA (OPTIONS) das rotas que a Toolbox chama de dentro do Bling passa sem chave: é o navegador
       perguntando se pode mandar o cabeçalho X-Admin-Key (o navegador nunca põe a chave nessa pergunta). Ela não lê nem
       grava nada — o ml-full.js responde 204 e pronto; o pedido de verdade, que vem depois, é conferido aqui como sempre. */
    const _preConsulta = method === 'OPTIONS' && require('./ml-full').rotaDaToolbox(path);
    if (!_preConsulta && (!ADMIN_KEY || lerChaveAdmin(req, urlObj) !== ADMIN_KEY)) {
      return json(res, 404, { error: 'not found', path });
    }
    try {
      const tratou = await require('./ml-full').tratar(req, res, urlObj, json);
      if (tratou) return;
    } catch (e) {
      console.error('[ml-full] erro:', e.message);
      return json(res, 500, { ok: false, erro: String(e.message || e).slice(0, 200) });
    }
    return json(res, 404, { error: 'not found', path });
  }

  // Tenta cada handler de empresa
  try {
    for (const h of handlers) {
      const tratou = await h.handle(req, res, urlObj);
      if (tratou) return;
    }
  } catch (e) {
    console.error('[server] Erro no handler:', e.message);
    return json(res, 500, { error: e.message });
  }

  // Nenhum handler tratou
  return json(res, 404, { error: 'not found', path });
})));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🌐 HTTP ouvindo na porta ${PORT}\n`);
  /* b6 (ml-full): uma serie encadeada que um deploy/reinicio matou no meio RETOMA
     SOZINHA — o progresso dela fica em disco; 7 min apos o boot (depois do canario
     e das coletas) o motor relanca do primeiro pedaco nao fechado. Pedido do dono:
     "coloco pra rodar e depois de um tempinho ja estara tudo no jeito". */
  agendas.depoisDe('ml-full.retomada', 7 * 60000, () => {
    try { require('./ml-full').retomarSeriesInterrompidas(); }
    catch (e) { console.error('[ml-full] retomada no boot:', e && e.message); }
  });
  /* Canário de tokens Bling: 1a checagem 5 min após o boot, depois 1x/dia. Renova de
     verdade — arquivo existir não prova que o Bling ainda aceita o refresh. */
  /* 29/08: renovação automática dos tokens do TikTok — não existia, e por isso as 3 lojas
     venceram sozinhas em datas diferentes (22, 24 e 27/08). */
  /* Codex #307: coletas diárias por EMPRESA (não por checkout) — sem isto, empresa nova
     ficava sem coleta depois do embarque. Roda 10 min após o boot e a cada 24h. */
  try {
    /* 18/12 (Codex A330): a coleta é a peça lib/coletas-diarias — a lista da empresa nova e sem repetição (lib/empresas) */
    const rodarColetas = async () => {
      const emps = require('./lib/empresas');
      let regC = null;   /* contrato ilegível não para a coleta: aí todas as da lista são chamadas, como era */
      try { regC = require('./lib/empresas/registro').carregar({ servico: 'mover-pedidos' }); } catch (e) { regC = null; }
      const feito = await require('./lib/coletas-diarias').rodar({
        empresas: emps.lista(),
        magalu: () => require('./magalu-oauth'),
        sellerMagalu: emps.sellerMagalu,
        dias: Number(process.env.MAGALU_CANCELADOS_DIAS) || 120,
        temMagalu: regC ? (e) => regC.temCapacidade(e, 'magalu') : null,
      });
      global.__coletasDiarias = feito;
      console.log('[coletas diarias]', JSON.stringify(feito).slice(0, 200));
    };
    agendas.depoisDe('coletas-diarias', 10 * 60000, () => rodarColetas().catch(e => console.error('[coletas diarias]', e.message)));
    agendas.aCada('coletas-diarias', 24 * 3600000, () => rodarColetas().catch(e => console.error('[coletas diarias]', e.message)));
    console.log('[coletas diarias] agendadas (boot + 24h)');
  } catch (e) { console.error('[coletas diarias] nao iniciou:', e.message); }

  try { require('./tiktok-oauth').agendarRenovacaoTikTok(); console.log('[tiktok renovacao] agendada (boot + 6h)'); }
  catch (e) { console.error('[tiktok renovacao] nao iniciou:', e.message); }

  try { require('./lib/canario-tokens').iniciar(); console.log('[canario-tokens] agendado'); }
  catch (e) { console.error('[canario-tokens] nao iniciou:', e.message); }

  /* 24/12: as notas do Mercado Livre pro DRE (todo dia, a partir das 5h; só a empresa do Lucro Presumido) — lib/dre-notas-ml */
  try { require('./lib/dre-notas-ml').iniciarRelogio(); console.log('[DRE] notas do Mercado Livre: agendada (5h)'); }
  catch (e) { console.error('[DRE] notas do Mercado Livre: nao iniciou:', e.message); }

  /* 02/01/2027: e as que o Bling emite, de todos os canais (toda noite, das 19h às 7h; a mesma empresa) — lib/dre-notas-bling */
  try { require('./lib/dre-notas-bling').iniciarRelogio(); console.log('[DRE] notas do Bling: agendada (19h)'); }
  catch (e) { console.error('[DRE] notas do Bling: nao iniciou:', e.message); }

  /* 01/01/2027: quantas linhas cada banco devolve por resposta (lib/checkout/supabase-teto): uma leitura por empresa, e o resultado na saúde do conector */
  agendas.depoisDe('depois-do-deploy.teto-do-banco', 2 * 60000, () => require('./lib/checkout/supabase-teto').depoisDoDeploy(), { unref: true });

  /* 27/12: o Flex do ML que já está gravado — uma vez por regra, minutos depois do deploy (lib/checkout/flex-historico-acerto; a madrugada segue conferindo) */
  agendas.depoisDe('depois-do-deploy.flex', 4 * 60000, () => require('./lib/checkout/flex-historico-acerto').depoisDoDeploy());

  /* 27/12: as vendas do ML que ficaram sem frete — perguntadas ao Mercado Livre uma vez por regra, uma empresa depois da outra (lib/checkout/ml-frete-que-faltava) */
  agendas.depoisDe('depois-do-deploy.frete-do-ml', 7 * 60000, () => require('./lib/checkout/ml-frete-que-faltava').depoisDoDeploy(), { unref: true });

  /* 27/12: o frete da Amazon pela tabela dela, nas vendas já gravadas — uma vez por regra (lib/checkout/amazon-frete) — e, em seguida, o peso e a medida dos produtos do Magalu
     (lib/checkout/medidas-da-noite): as duas buscam no Bling, uma depois da outra */
  agendas.depoisDe('depois-do-deploy.frete-da-amazon-e-medidas', 9 * 60000, () => require('./lib/checkout/amazon-frete').depoisDoDeploy().catch((e) => console.error('[frete da Amazon]', e && e.message))
    .then(() => require('./lib/checkout/medidas-da-noite').depoisDoDeploy()), { unref: true });

  /* 27/12: o valor da etiqueta nas vendas em que a loja contrata o frete (Leroy) — uma vez por regra (lib/checkout/etiqueta-frete-bling); poucas consultas ao Bling */
  agendas.depoisDe('depois-do-deploy.frete-da-etiqueta', 6 * 60000, () => require('./lib/checkout/etiqueta-frete-bling').depoisDoDeploy(), { unref: true });

  /* 01/01/2027: pra que estados vende a empresa do Lucro Presumido (lib/checkout/imposto-medio), pra média do imposto das calculadoras — na 1ª subida; depois, toda madrugada */
  agendas.depoisDe('depois-do-deploy.imposto-medio', 3 * 60000, () => require('./lib/checkout/imposto-medio').depoisDoDeploy(), { unref: true });

  /* 29/12: os pagamentos que o TikTok diz que fez (lib/tiktok-pagamentos), pra conferir com o banco no Financeiro — na 1ª subida; depois, toda madrugada */
  agendas.depoisDe('depois-do-deploy.pagamentos-do-tiktok', 5 * 60000, () => require('./lib/tiktok-pagamentos').depoisDoDeploy(), { unref: true });

  /* 30/12: a venda antiga do TikTok que nunca foi paga, e o que houve com ela (lib/tiktok-sem-pagamento) — na 1ª subida; depois, toda madrugada */
  agendas.depoisDe('depois-do-deploy.tiktok-sem-pagamento', 11 * 60000, () => require('./lib/tiktok-sem-pagamento').depoisDoDeploy(), { unref: true });

  /* 30/12: o mês fechado do Mercado Pago vira extrato no Financeiro, pela API (lib/financas-mp-api) — a cada subida, só o que ainda falta; e toda madrugada */
  agendas.depoisDe('depois-do-deploy.extrato-do-mercado-pago', 10 * 60000, () => require('./lib/financas-mp-api').depoisDoDeploy(), { unref: true });

  /* 30/12: e o do Banco do Brasil (lib/financas-bb-api), nas empresas com a credencial no Render. Salvar a variável reinicia o serviço: é aqui que a primeira leitura acontece */
  agendas.depoisDe('depois-do-deploy.extrato-do-banco-do-brasil', 3 * 60000, () => require('./lib/financas-bb-api').depoisDoDeploy(), { unref: true });

  /* 27/12: o extrato do portal da Leroy (lib/checkout/mirakl-extrato) — na 1ª subida com a chave no Render; depois, toda madrugada */
  agendas.depoisDe('depois-do-deploy.extrato-da-leroy', 8 * 60000, () => require('./lib/checkout/mirakl-extrato').depoisDoDeploy(), { unref: true });

  /* 31/12: as vendas que a Shopee desfez, o ano inteiro na 1ª subida (lib/shopee-vendas-desfeitas; só leitura, nada vai ao Bling) — depois, toda madrugada */
  agendas.depoisDe('depois-do-deploy.vendas-desfeitas-da-shopee', 2 * 60000, () => require('./lib/shopee-vendas-desfeitas').depoisDoDeploy(), { unref: true });
  /* 01/01/2027: e as do TikTok (lib/tiktok-vendas-desfeitas), pelo extrato já guardado */
  agendas.depoisDe('depois-do-deploy.vendas-desfeitas-do-tiktok', 3 * 60000, () => require('./lib/tiktok-vendas-desfeitas').depoisDoDeploy(), { unref: true });

  /* 27/12: a madrugada que o reinício cortou (ou que o serviço perdeu a hora de começar) continua — só de madrugada, uma empresa de cada vez (lib/checkout/noturna-fila) */
  const _retomarNoturnas = () => { try { const r = require('./lib/checkout/noturna-fila').depoisDoBoot(); if (Object.values(r).some(Boolean)) console.log('[NOTURNA] depois do reinício:', JSON.stringify(r)); } catch (e) { console.error('[NOTURNA] retomada:', e && e.message); } };
  agendas.depoisDe('madrugada.retomada', 5 * 60000, _retomarNoturnas, { unref: true }); agendas.aCada('madrugada.retomada', 10 * 60000, _retomarNoturnas, { unref: true });

  /* 24/12: 📸 a foto do estoque todo fim de dia (23h45), uma empresa depois da outra — lib/checkout/rotas-estoque-foto */
  try { require('./lib/checkout/rotas-estoque-foto').iniciarRelogio(); console.log('[foto do estoque] agendada (23h45)'); }
  catch (e) { console.error('[foto do estoque] nao iniciou:', e.message); }

  /* 28/12: as fotos tiradas pra exportar pro TikTok voltam sozinhas, se a Esteira não devolveu — lib/checkout/rotas-fotos-tiktok */
  try { require('./lib/checkout/rotas-fotos-tiktok').iniciarVigia(); } catch (e) { console.error('[fotos-tiktok] a vigia nao iniciou:', e.message); }

  // Bootstrap de módulos que precisam (ex: fragil carrega índice de produtos)
  for (const e of empresas) {
    if (typeof e.bootstrap === 'function') {
      try {
        e.bootstrap();
        console.log(`[${e.nome}] bootstrap disparado`);
      } catch (err) {
        console.error(`[${e.nome}] erro no bootstrap:`, err.message);
      }
    }
  }
});

/* 15/11 (auditoria do Codex, P2 nº 9): o SIGTERM do deploy não sai mais na hora — para as agendas, fecha a porta pra rotina
   nova, deixa o que está em curso terminar (até ENCERRAMENTO_PRAZO_MS, 20 s) e registra o que foi cortado (lib/encerramento). */
const _encerramento = require('./lib/encerramento').criar({ server, porta: _porta });
_encerramento.registrarParada('crons das empresas', () => { for (const t of _tarefasCron) { try { t.stop(); } catch (e) {} } });
_encerramento.registrarParada('agendas do processo', () => { agendas.parar(); });
_encerramento.instalar();
/* 27/12: o uso de memória fica anotado, e a queda do serviço também (a consulta saude_do_sistema do conector mostra) */
require('./lib/memoria-do-servico').doServico({ encerramento: () => _encerramento.ultimoEncerramento() }).iniciar();

// Rede de segurança p/ operacao desassistida: uma promise rejeitada nao tratada
// NAO derruba mais o processo (Node 22 mataria) — so loga e o servico segue de pe.
/* 04/09 — VIGIA DE MEMÓRIA. O Node, sem o --max-old-space-size, assume ~2.1 GB de heap e só
   coleta lixo agressivamente perto disso; o container do Render tem 512 MB, então ele era
   MORTO (status 134) antes de o V8 achar que precisava limpar. Foi a causa de fundo das
   quedas: o backfill não tinha uma estrutura grande — tinha lixo que nunca era recolhido.
   Agora o limite é declarado no start (340 MB) e este vigia avisa e força a coleta quando
   passa de 75% (ou o processo, de 78% da máquina), pra o problema aparecer no log ANTES de virar queda. */
setInterval(() => {
  try {
    /* 02/01/2027: olha também o que o processo ocupa da máquina (lib/memoria-do-servico › limpar): em 02/01 caiu com o programa em 186 MB e o processo em 431 */
    const porque = require('./lib/memoria-do-servico').limpar(process.memoryUsage(), require('v8').getHeapStatistics().heap_size_limit);
    if (porque) {
      console.warn('[memoria] ' + porque + ' — forçando coleta');
      if (global.gc) global.gc();
    }
  } catch (e) {}
}, 60000);

process.on('unhandledRejection', (e) => { console.error('[server] unhandledRejection (ignorado p/ nao derrubar):', (e && e.message) || e); });
