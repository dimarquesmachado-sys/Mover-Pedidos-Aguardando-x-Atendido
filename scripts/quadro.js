'use strict';
/* ============================================================================
   scripts/quadro.js — O QUADRO DAS CONVERSAS (23/12/2026)

   O dono: "De um jeito de fazer q nao colida e q sempre as conversas se leiam, e saibam o q uma fez no projeto ou esta
   fazendo, antes de avançar. Tem como?"

   As conversas do Claude não se enxergam — o que TODAS enxergam é o GitHub. O quadro mora lá:
     · O QUE ESTÁ SENDO FEITO AGORA: uma issue aberta com a etiqueta `em-andamento`, neste repositório (o Mover), pra
       qualquer um dos repositórios do dono — quem pegou, o quê, em qual repositório, em quais arquivos (ou fichas). É o que
       faltava: o PR só aparece no FIM do trabalho (depois do verifica), e até lá ninguém via que alguém estava mexendo ali.
     · O QUE ESTÁ PRA ENTRAR: os PRs abertos de cada repositório, com os arquivos que cada um toca.
     · O QUE ACABOU DE ENTRAR: os PRs mergeados nas últimas 24 h.

   Uso (de dentro do clone de qualquer um dos repositórios, ou com --repo):
     node scripts/quadro.js ver [--registro N] [arquivo|ficha …]   o quadro; com arquivos, diz se COLIDE (sai com 2);
                                                           --registro N: o MEU registro (não colido com ele)
     node scripts/quadro.js pegar --o-que "…" [--conversa "…"] [--branch x] [--mesmo-assim "por quê"] arquivo|ficha …
                                                           confere e, sem colisão, registra (a issue); colidiu: NÃO pega — a não
                                                           ser com --mesmo-assim e o motivo (fica escrito no registro)
     node scripts/quadro.js conferir <nº do PR> [--repo x]  os arquivos do PR × o que o registro dele reservou (sai com 2 se não bate)
     node scripts/quadro.js soltar <nº> [--pr N] [--motivo "…"]   terminou (ou desistiu): fecha o registro

   Um item é um ARQUIVO (lib/checkout/painel/guardar.html), uma PASTA (lib/checkout/painel/ — colide com tudo dentro) ou
   uma FICHA (letras + número: A086, R08 — colide com a igual; a ficha que está no TÍTULO de um PR aberto ou
   mergeado nos últimos 3 dias também conta: é o "já fizeram" que a lista de pendências desatualizada esconde). Registro parado há mais de 12 h é dito "parado":
   continua valendo (quem decide soltar é o dono ou quem pegou), mas o aviso diz que pode estar esquecido.

   O QUE NÃO FOI LIDO É "DESCONHECIDO" (auditoria de 25/12/2026, item 23): sem ler o GitHub, o quadro dizia "nada" e "nenhum", que é
   o mesmo que "livre". Agora cada parte que faltou é dita na linha dela, e o `ver` sai com 3.
   O PR × O REGISTRO (item 23): cada PR aberto diz o que ele mexe FORA do que o registro dele reservou ("Quadro: #N" no corpo, ou a
   mesma branch) e, com ✋, o que está reservado por OUTRO registro.

   Nada aqui leva segredo: o repositório é público. O texto não aceita "@" (acordaria o robô do repositório).
   As funções de conta são puras e exportadas — scripts/teste-quadro.js roda elas sem rede.
   ============================================================================ */
const { execFileSync } = require('child_process');

const DONO = 'dimarquesmachado-sys';
const REPOS = {
  mover: 'Mover-Pedidos-Aguardando-x-Atendido',
  expedicao: 'GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling',
  devolucoes: 'GOOD-Devolucoes-x-Marketplaces-x-NFsBLING',
  shopee: 'ambtotal-shopee-nf-sync-x-bling',
};
const QUADRO = 'mover';            /* o repositório onde os registros (issues) moram */
const ETIQUETA = 'em-andamento';
const MARCA = '<!-- quadro v1 -->';
const PARADO_MS = 12 * 3600000, RECENTE_MS = 24 * 3600000, MOSTRAR = 15;
const FICHAS_MS = 72 * 3600000;   /* até onde se leem os mergeados: a ficha que entrou nos últimos 3 dias é dita "já entrou" */

/* ───── as contas (puras) ───── */
const limpo = (t, max) => String(t == null ? '' : t).replace(/@/g, '(a)').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 200);
/* FICHA é letra(s) + número (A086, R08, D16); o resto é caminho — `docs` (sem barra) é a pasta docs, não uma ficha */
const ehFicha = (item) => /^[A-Za-z]{1,3}\d{1,4}$/.test(item);
/* o caminho num jeito só (Codex #1505, 4ª): `lib/./a.js`, `lib/x/../a.js` e `lib//a.js` são `lib/a.js`; a barra do fim (pasta) fica */
function normalizar(item) {
  const t = String(item == null ? '' : item).trim();
  if (!t) return '';
  if (ehFicha(t)) return t.toUpperCase();
  const cru = t.replace(/\\/g, '/'), pasta = /\/$/.test(cru), partes = [];
  for (const parte of cru.split('/')) {
    if (!parte || parte === '.') continue;
    if (parte === '..') { if (partes.length && partes[partes.length - 1] !== '..') partes.pop(); else partes.push('..'); continue; }
    partes.push(parte);
  }
  return partes.length ? partes.join('/') + (pasta ? '/' : '') : '';
}
/* dois itens colidem: a mesma ficha; o mesmo arquivo; ou um é a pasta do outro */
function itensColidem(a, b) {
  const x = normalizar(a), y = normalizar(b);
  if (!x || !y) return false;
  if (ehFicha(x) || ehFicha(y)) return ehFicha(x) && ehFicha(y) && x === y;
  if (x === y) return true;
  const pasta = (p, q) => p.endsWith('/') ? q.startsWith(p) : q.startsWith(p + '/');
  return pasta(x, y) || pasta(y, x);
}
function repoDe(nome) {
  const t = String(nome || '').trim().toLowerCase();
  if (REPOS[t]) return t;
  const achado = Object.keys(REPOS).find((k) => REPOS[k].toLowerCase() === t.replace(/^.*\//, '').replace(/\.git$/, ''));
  return achado || null;
}
/* o corpo do registro: texto que gente lê e a máquina relê */
function corpoDoRegistro(r) {
  const itens = (r.itens || []).map(normalizar).filter(Boolean);
  return [MARCA, 'repo: ' + r.repo, 'conversa: ' + (limpo(r.conversa, 80) || 'não dita'), 'branch: ' + (limpo(r.branch, 120) || 'ainda sem'),
    'o que: ' + limpo(r.oQue, 300)].concat(r.mesmoAssim ? ['mesmo assim: ' + limpo(r.mesmoAssim, 300)] : [], ['itens:']).concat(itens.map((i) => '- ' + limpo(i, 200))).join('\n') + '\n';
}
function lerRegistro(issue) {
  const corpo = String((issue && issue.body) || '');
  if (!corpo.includes(MARCA)) return null;
  const campo = (n) => { const m = corpo.match(new RegExp('^' + n + ': (.*)$', 'm')); return m ? m[1].trim() : ''; };
  const repo = repoDe(campo('repo'));
  if (!repo) return null;
  const depois = corpo.split(/^itens:\s*$/m)[1] || '';
  const itens = depois.split('\n').map((l) => (l.match(/^- (.+)$/) || [])[1]).filter(Boolean).map(normalizar).filter(Boolean);
  return { numero: issue.number, repo, conversa: campo('conversa'), branch: campo('branch'), oQue: campo('o que'), itens,
    desde: issue.created_at || null, mexido: issue.updated_at || issue.created_at || null, url: issue.html_url || null };
}
/* o quadro: { registros, prs, entraram } — cada coisa com o repositório e os itens */
function montarQuadro(d, agora) {
  const t = Number(agora) || Date.now();
  const registros = (d.issues || []).map(lerRegistro).filter(Boolean).map((r) => {
    const idade = t - Date.parse(r.mexido || r.desde || 0);
    return Object.assign(r, { parado: !(idade >= 0) || idade > PARADO_MS, horas: idade >= 0 ? Math.floor(idade / 3600000) : null });
  });
  const prs = [], entraram = [];
  for (const repo of Object.keys(d.repos || {})) {
    const x = d.repos[repo] || {};
    for (const p of x.abertos || []) prs.push({ repo, numero: p.number, titulo: limpo(p.title, 140), branch: (p.head && p.head.ref) || '', daqui: !!(p.head && p.head.repo && String(p.head.repo.full_name || '').toLowerCase() === (DONO + '/' + REPOS[repo]).toLowerCase()), rascunho: p.draft === true, itens: (p.arquivos || []).map(normalizar).filter(Boolean).concat(fichasDoTitulo(p.title)), arquivos: (p.arquivos || []).map(normalizar).filter(Boolean), registros: registrosDoCorpo(p.body), arquivosLidos: Array.isArray(p.arquivos), mexido: p.updated_at || null, url: p.html_url || null });
    for (const p of x.fechados || []) {
      const em = Date.parse(p.merged_at || '');
      /* só o que ENTROU (o fechado sem merge não tem data: fica fora) nos 3 dias ditos — a página que cruza o corte traz mais velhos (Codex #1505, 3ª) */
      if (!(t - em >= 0 && t - em <= FICHAS_MS)) continue;
      entraram.push({ repo, numero: p.number, titulo: limpo(p.title, 140), em: p.merged_at, fichas: fichasDoTitulo(p.title), recente: t - em >= 0 && t - em <= RECENTE_MS });
    }
  }
  entraram.sort((a, b) => String(b.em).localeCompare(String(a.em)));
  return { registros, prs, entraram, falhas: d.falhas || [], semAbertos: d.semAbertos || [], semFechados: d.semFechados || [] };
}
/* o que colide com os itens que eu quero, no repositório em que vou mexer. `meu`: o NÚMERO do meu próprio registro (`--registro N`)
   e a minha branch. Não colido com o MEU registro — que é o do número, nunca "o da mesma branch" (Codex #1505: outra conversa pode
   estar na mesma branch, e o registro dela vale) — nem com o PR da minha branch NESTE repositório (é o PR em que estou trabalhando). O PR cujos
   arquivos não deram pra ler conta como colisão POSSÍVEL (não se sabe: confira) */
function colisoes(quadro, repo, itens, meu) {
  const quero = (itens || []).map(normalizar).filter(Boolean), m = meu || {};
  const bate = (lista) => quero.filter((q) => (lista || []).some((i) => itensColidem(q, i)));
  const fora = [];
  for (const r of quadro.registros) {
    if (r.repo !== repo || (m.registro && r.numero === m.registro)) continue;
    const em = bate(r.itens);
    if (em.length) fora.push({ tipo: 'registro', numero: r.numero, quem: r.conversa, oQue: r.oQue, parado: r.parado, horas: r.horas, em });
  }
  for (const p of quadro.prs) {
    if (p.repo !== repo || (m.branch && p.daqui && p.branch === m.branch)) continue;   /* (o PR de um FORK com o mesmo nome de branch não é o meu — Codex #1505, 3ª) */
    const em = bate(p.itens);
    if (em.length) fora.push({ tipo: 'pr', numero: p.numero, oQue: p.titulo, em });
    else if (!p.arquivosLidos && quero.some((q) => !ehFicha(q))) fora.push({ tipo: 'pr', numero: p.numero, oQue: p.titulo, incerto: true, em: [] });
  }
  /* a ficha que JÁ ENTROU (o título de um PR mergeado nos últimos 3 dias — FICHAS_MS): não é pra fazer de novo */
  for (const p of quadro.entraram) {
    if (p.repo !== repo) continue;
    const em = quero.filter((q) => ehFicha(q) && (p.fichas || []).includes(q));
    if (em.length) fora.push({ tipo: 'entrou', numero: p.numero, oQue: p.titulo, em });
  }
  return fora;
}
/* as fichas ditas num título de PR ("auditoria A090", "Codex A324 + A325", "R08") */
const fichasDoTitulo = (t) => Array.from(new Set((String(t || '').match(/\b[AR]\d{2,3}\b/g) || []).map((x) => x.toUpperCase())));
/* os registros que o corpo do PR diz serem dele ("Quadro: #1768", "Quadro: #10 e #11") */
const registrosDoCorpo = (t) => Array.from(new Set([].concat.apply([], (String(t || '').match(/\bQuadro:[ \t*]*#\d+(?:[ \t]*(?:,|e|\+)[ \t]*#\d+)*/gi) || []).map((x) => x.match(/#\d+/g).map((n) => Number(n.slice(1)))))));
/* O PR × O REGISTRO DELE (auditoria de 25/12/2026, item 23). O registro do PR é o que o corpo DIZ; só quando
   ele não diz nenhum vale o da mesma branch, e só se for um (Codex #1819: duas conversas na mesma branch — o registro da outra não é meu).
   → { situacao: 'desconhecido' (não deu pra ler os registros ou os arquivos) | 'sem registro' | 'registro solto' (o citado não está aberto)
       | 'ambíguo' (não diz qual, e há mais de um na branch) | 'ok',
       registros: [nº], soltos: [nº citados que não estão abertos], fora: [arquivos que o registro não reservou], deOutro: [{ numero, em: [arquivos] }] (reservados por OUTRA conversa) } */
function conferirPr(quadro, p) {
  if (quadro.falhas.includes('registros') || !p.arquivosLidos) return { situacao: 'desconhecido', registros: [], soltos: [], fora: [], deOutro: [] };
  const doRepo = quadro.registros.filter((r) => r.repo === p.repo);
  const daBranch = p.registros.length ? [] : doRepo.filter((r) => p.daqui && p.branch && r.branch === p.branch);
  if (daBranch.length > 1) return { situacao: 'ambíguo', registros: daBranch.map((r) => r.numero), soltos: [], fora: [], deOutro: [] };
  const meus = p.registros.length ? doRepo.filter((r) => p.registros.includes(r.numero)) : daBranch;
  const bate = (r, a) => r.itens.some((i) => itensColidem(i, a));
  const deOutro = doRepo.filter((r) => !meus.includes(r)).map((r) => ({ numero: r.numero, em: p.arquivos.filter((a) => bate(r, a)) })).filter((x) => x.em.length);
  const situacao = meus.length ? 'ok' : p.registros.length ? 'registro solto' : 'sem registro';
  /* cada nº citado é conferido (Codex #1819, 2ª): um aberto não esconde o outro que já foi solto */
  const soltos = p.registros.filter((n) => !meus.some((r) => r.numero === n));
  return { situacao, registros: meus.map((r) => r.numero), soltos, fora: meus.length ? p.arquivos.filter((a) => !meus.some((r) => bate(r, a))) : [], deOutro };
}
/* faltou ler alguma parte: os registros, os PRs de um repositório ou os arquivos de um PR (Codex #1819) */
const incompleto = (q) => q.falhas.length > 0 || q.prs.some((p) => !p.arquivosLidos);
const alguns = (l, n) => l.slice(0, n).join(', ') + (l.length > n ? ' … +' + (l.length - n) : '');
function textoDaConferencia(c) {
  const L = [];
  if (c.situacao === 'desconhecido') return ['❓ PR × registro: DESCONHECIDO (não deu pra ler os registros ou os arquivos)'];
  if (c.situacao === 'ambíguo') L.push('⚠️ há mais de um registro nesta branch (#' + c.registros.join(', #') + '): ponha "Quadro: #N" no corpo do PR pra dizer qual é o dele');
  if (c.situacao === 'sem registro') L.push('⚠️ sem registro no quadro');
  if (c.soltos.length) L.push('⚠️ cita registro que não está aberto neste repositório: #' + c.soltos.join(', #'));
  if (c.fora.length) L.push('⚠️ fora do registro #' + c.registros.join(', #') + ': ' + alguns(c.fora, 6));
  for (const o of c.deOutro) L.push('✋ reservado por OUTRO registro (#' + o.numero + '): ' + alguns(o.em, 6));
  return L;
}
/* DOIS PEGARAM JUNTO (Codex #1505): as duas conversas leem o quadro vazio e as duas registram. Depois de criar o meu registro, o
   quadro é relido: o registro que NÃO estava na leitura de antes, é do mesmo repositório e colide com o meu, é de quem pegou junto —
   vale o de número MENOR (o GitHub numera na ordem em que criou; as duas conversas fazem a mesma conta e chegam à mesma resposta).
   → os registros que ganham de mim (vazio: é meu) */
function quemPegouAntes(meuNumero, numerosDeAntes, registrosDepois, repo, itens) {
  const antes = new Set(numerosDeAntes || []);
  return (registrosDepois || []).filter((r) => r.repo === repo && r.numero !== meuNumero && !antes.has(r.numero) && r.numero < meuNumero
    && (itens || []).some((q) => (r.itens || []).some((i) => itensColidem(q, i))));
}
const hora = (iso) => { const d = new Date(iso); return isNaN(d) ? '—' : d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
function textoDoQuadro(q) {
  const L = ['🚦 QUADRO DAS CONVERSAS', ''];
  /* o que não foi lido nunca é "nada": parte lida + o que falta, ou só DESCONHECIDO */
  const conta = (n, vazio, semLer) => semLer.length ? (n ? n + ' lidos; ' : '') + 'DESCONHECIDO (não deu pra ler' + (semLer[0] === 'registros' ? '' : ': ' + semLer.join(', ')) + ')' : (n || vazio);
  L.push('EM ANDAMENTO (alguém pegou e ainda não entregou): ' + conta(q.registros.length, 'nada', q.falhas.includes('registros') ? ['registros'] : []));
  for (const r of q.registros) L.push('  #' + r.numero + ' [' + r.repo + '] ' + r.oQue + ' — ' + r.conversa + ' · desde ' + hora(r.desde) + (r.parado ? ' · ⏳ PARADO há ' + (r.horas == null ? '?' : r.horas) + ' h (pode estar esquecido)' : '') + (r.branch && r.branch !== 'ainda sem' ? ' · branch ' + r.branch : '') + '\n      ' + (r.itens.join(', ') || '(sem itens)'));
  L.push('', 'PRs ABERTOS (pra entrar): ' + conta(q.prs.length, 'nenhum', q.semAbertos));
  for (const p of q.prs) L.push('  [' + p.repo + '] #' + p.numero + (p.rascunho ? ' (rascunho)' : '') + ' ' + p.titulo + '\n      ' + (p.arquivosLidos ? p.itens.slice(0, 12).join(', ') + (p.itens.length > 12 ? ' … +' + (p.itens.length - 12) : '') : 'os arquivos não deram pra ler') + textoDaConferencia(conferirPr(q, p)).map((x) => '\n      ' + x).join(''));
  const rec = q.entraram.filter((p) => p.recente);
  L.push('', 'ENTRARAM NAS ÚLTIMAS 24 h: ' + conta(rec.length, 'nada', q.semFechados) + (rec.length > MOSTRAR ? ' (os ' + MOSTRAR + ' mais novos)' : ''));
  for (const p of rec.slice(0, MOSTRAR)) L.push('  [' + p.repo + '] #' + p.numero + ' ' + p.titulo + ' · ' + hora(p.em));
  if (q.falhas.length) L.push('', '⚠️ NÃO DEU PRA LER (o quadro está incompleto nessa parte): ' + q.falhas.map((f) => f === 'registros' ? 'os registros em andamento' : 'os PRs de ' + f).join('; '));
  return L.join('\n');
}
function textoDasColisoes(lista) {
  return lista.map((c) => c.tipo === 'registro'
    ? '  ✋ registro #' + c.numero + ' — ' + c.oQue + ' (' + c.quem + ')' + (c.parado ? ' · ⏳ parado há ' + (c.horas == null ? '?' : c.horas) + ' h: pergunte ao dono antes de passar por cima' : '') + ' · em: ' + c.em.join(', ')
    : c.tipo === 'entrou' ? '  ✅ JÁ ENTROU no PR #' + c.numero + ' — ' + c.oQue + ' · ficha: ' + c.em.join(', ') + ' (confira antes de refazer)'
    : c.incerto ? '  ❓ PR #' + c.numero + ' — ' + c.oQue + ' · os arquivos dele não deram pra ler: confira antes'
      : '  ✋ PR aberto #' + c.numero + ' — ' + c.oQue + ' · em: ' + c.em.join(', ')).join('\n');
}

/* ───── a rede (o `gh` do ambiente) ───── */
function gh(args, corpo) {
  const out = execFileSync('gh', ['api'].concat(args), { encoding: 'utf8', input: corpo == null ? undefined : JSON.stringify(corpo), stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024 });
  return out.trim() ? JSON.parse(out) : null;
}
/* TODAS as páginas (Codex #1505): a 1ª página sozinha diria "livre" pro arquivo que está na 2ª. Passou do teto de páginas: não se
   sabe o resto → lança (quem chama trata como "não deu pra ler", nunca como lista completa) */
const POR_PAGINA = 100, PAGINAS_MAX = 30;
function ghTodas(caminho, pedir) {
  const ler = pedir || gh, tudo = [];
  for (let pg = 1; pg <= PAGINAS_MAX; pg++) {
    const parte = ler([caminho + (caminho.includes('?') ? '&' : '?') + 'per_page=' + POR_PAGINA + '&page=' + pg]);
    if (!Array.isArray(parte)) throw new Error('resposta que não é lista');
    for (const x of parte) tudo.push(x);
    if (parte.length < POR_PAGINA) return tudo;
  }
  throw new Error('lista longa demais: não deu pra ler até o fim');
}
/* OS QUE ENTRARAM (Codex #1505, 2ª): a lista dos fechados vem do mais mexido pro menos; o PR mergeado dentro da janela foi mexido
   dentro dela (o merge mexe), então lê-se página a página ATÉ passar do corte — 40 de uma vez perdia o merge de ontem num dia de
   muito PR. Passou do teto de páginas sem chegar ao corte: lança (não se sabe o resto) */
function lerFechadosAte(caminho, corteMs, pedir) {
  const ler = pedir || gh, tudo = [];
  for (let pg = 1; pg <= PAGINAS_MAX; pg++) {
    const parte = ler([caminho + '&per_page=' + POR_PAGINA + '&page=' + pg]);
    if (!Array.isArray(parte)) throw new Error('a resposta dos fechados não é lista');
    for (const x of parte) tudo.push(x);
    const ultimo = parte[parte.length - 1];
    if (parte.length < POR_PAGINA || !(Date.parse((ultimo && ultimo.updated_at) || '') >= corteMs)) return tudo;
  }
  throw new Error('lista longa demais: não deu pra ler até o corte');
}
/* os caminhos de um arquivo do PR: o de agora e, no arquivo RENOMEADO, o de antes (Codex #1505, 2ª: quem mexe no nome antigo
   também encontra o PR) */
const caminhosDoArquivo = (f) => [f && f.filename, f && f.previous_filename].filter(Boolean);
function lerRegistros(pedir) { return ghTodas('repos/' + DONO + '/' + REPOS[QUADRO] + '/issues?state=open&labels=' + ETIQUETA, pedir).filter((i) => !i.pull_request); }
function lerTudo(pedir) {
  const ler = pedir || gh;
  const d = { issues: [], repos: {}, falhas: [], semAbertos: [], semFechados: [] };
  try { d.issues = lerRegistros(ler); }
  catch (e) { d.falhas.push('registros'); }
  for (const repo of Object.keys(REPOS)) {
    const base = 'repos/' + DONO + '/' + REPOS[repo], x = { abertos: [], fechados: [] };
    try {
      x.abertos = ghTodas(base + '/pulls?state=open', ler);
      for (const p of x.abertos) { try { p.arquivos = [].concat.apply([], ghTodas(base + '/pulls/' + p.number + '/files', ler).map(caminhosDoArquivo)); } catch (e) { /* fica sem: "não deram pra ler" */ } }
    } catch (e) { x.abertos = []; d.semAbertos.push(repo); }
    /* uma leitura que falha não esconde a outra: os abertos que vieram continuam no quadro */
    try { x.fechados = lerFechadosAte(base + '/pulls?state=closed&sort=updated&direction=desc', Date.now() - FICHAS_MS, ler); }
    catch (e) { d.semFechados.push(repo); }
    if (d.semAbertos.includes(repo) || d.semFechados.includes(repo)) d.falhas.push(repo);
    d.repos[repo] = x;
  }
  return d;
}
function repoDaqui() {
  try { return repoDe(execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()); } catch (e) { return null; }
}
function branchDaqui() {
  try { const b = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); return b && b !== 'HEAD' ? b : ''; } catch (e) { return ''; }
}
function argumentos(v) {
  const o = { _: [] };
  for (let i = 0; i < v.length; i++) {
    const m = String(v[i]).match(/^--([a-z-]+)$/);
    if (m) o[m[1]] = i + 1 < v.length && !/^--/.test(v[i + 1]) ? v[++i] : true; else o._.push(v[i]);
  }
  return o;
}

function principal(argv) {
  const cmd = argv[0] || 'ver', a = argumentos(argv.slice(1));
  const repo = a.repo ? repoDe(a.repo) : repoDaqui();
  if (cmd === 'ver' || cmd === 'pegar') {
    const q = montarQuadro(lerTudo(), Date.now());
    console.log(textoDoQuadro(q));
    const itens = a._.map(normalizar).filter(Boolean);
    if (!itens.length && cmd === 'ver') return incompleto(q) ? 3 : 0;   /* 3: o quadro está incompleto (não é "nada em andamento") */
    if (!repo) { console.error('\n✗ em qual repositório? rode de dentro do clone ou diga --repo ' + Object.keys(REPOS).join('|')); return 1; }
    /* a branch do clone só diz qual PR é o MEU quando o clone é do repositório em que vou mexer (Codex #1505, 4ª: com --repo de outro,
       a branch daqui não é de lá — um PR de lá com o mesmo nome não é meu); dita na mão (--branch), vale a dita */
    const branch = a.branch === true ? '' : a.branch || (repoDaqui() === repo ? branchDaqui() : '');
    const meuReg = Number(a.registro) > 0 ? Number(a.registro) : null;
    const col = colisoes(q, repo, itens, { branch, registro: meuReg });
    console.log('\nVOU MEXER em [' + repo + ']: ' + itens.join(', '));
    /* só o que não leu DESTE repositório (ou os registros) impede dizer "livre": outro repositório fora do alcance não trava este */
    const cego = q.falhas.includes('registros') || q.falhas.includes(repo);
    const assim = a['mesmo-assim'] && a['mesmo-assim'] !== true ? limpo(a['mesmo-assim'], 200) : '';
    if (col.length) {
      console.log('✗ COLIDE — não avance sem resolver:\n' + textoDasColisoes(col));
      if (cmd !== 'pegar' || !assim) return 2;
      console.log('… pegando MESMO ASSIM: ' + assim);
    }
    if (cego) { console.log('✗ o quadro não leu ' + (q.falhas.includes('registros') ? 'os registros' : 'os PRs de ' + repo) + ': não dá pra dizer que está livre. Tente de novo.'); return 3; }
    if (!col.length)
console.log('✓ livre: ninguém registrou, não há PR aberto nesses itens e nenhuma dessas fichas entrou há pouco.');
    if (cmd === 'ver') return 0;
    if (!itens.length || !a['o-que'] || a['o-que'] === true) { console.error('✗ pegar precisa de --o-que "…" e de pelo menos um arquivo ou ficha'); return 1; }
    const base = 'repos/' + DONO + '/' + REPOS[QUADRO];
    try { gh([base + '/labels', '--method', 'POST', '--input', '-'], { name: ETIQUETA, color: 'fbca04', description: 'Quadro das conversas: trabalho em andamento' }); } catch (e) { /* já existe */ }
    const i = gh([base + '/issues', '--method', 'POST', '--input', '-'], { title: limpo('🚧 [' + repo + '] ' + a['o-que'], 120), labels: [ETIQUETA], body: corpoDoRegistro({ repo, conversa: a.conversa === true ? '' : a.conversa, branch, oQue: a['o-que'], itens, mesmoAssim: col.length ? assim + ' (colidia com ' + col.map((c) => '#' + c.numero).join(', ') + ')' : '' }) });
    /* quem pegou junto? (relê os registros; sem conseguir reler, o meu fica — segura o lugar — mas não digo que é meu) */
    let depois;
    try { depois = lerRegistros().map(lerRegistro).filter(Boolean); }
    catch (e) { console.log('✗ registrei (#' + i.number + '), mas não consegui reler o quadro pra ver se alguém pegou junto. Rode: node scripts/quadro.js ver --registro ' + i.number + ' ' + itens.join(' ')); return 3; }
    const ganhou = quemPegouAntes(i.number, q.registros.map((r) => r.numero), depois, repo, itens);
    if (ganhou.length) {
      gh([base + '/issues/' + i.number + '/comments', '--method', 'POST', '--input', '-'], { body: 'Solto — outra conversa pegou junto e registrou antes (' + ganhou.map((r) => '#' + r.numero).join(', ') + ').' });
      gh([base + '/issues/' + i.number, '--method', 'PATCH', '--input', '-'], { state: 'closed' });
      console.log('✗ OUTRA CONVERSA PEGOU JUNTO e registrou antes — o meu registro (#' + i.number + ') foi solto:\n' + ganhou.map((r) => '  ✋ registro #' + r.numero + ' — ' + r.oQue + ' (' + r.conversa + ')').join('\n'));
      return 2;
    }
    console.log('✓ PEGO: registro #' + i.number + ' — ' + i.html_url + '\n  Ao abrir o PR, ponha "Quadro: #' + i.number + '" no corpo; pra conferir de novo sem colidir comigo: ver --registro ' + i.number + ' …; ao terminar (ou desistir): node scripts/quadro.js soltar ' + i.number);
    return 0;
  }
  if (cmd === 'conferir') {
    const n = Number(a._[0]);
    if (!Number.isInteger(n) || n <= 0 || !repo) { console.error('✗ conferir <nº do PR> (de dentro do clone, ou com --repo)'); return 1; }
    const q = montarQuadro(lerTudo(), Date.now()), p = q.prs.find((x) => x.repo === repo && x.numero === n);
    if (!p) {
      const cego = q.semAbertos.includes(repo);
      console.log(cego ? '❓ DESCONHECIDO: não deu pra ler os PRs de ' + repo + '. Tente de novo.' : '✗ o PR #' + n + ' não está aberto em ' + repo);
      return cego ? 3 : 1;
    }
    const c = conferirPr(q, p), linhas = textoDaConferencia(c);
    console.log('PR #' + n + ' [' + repo + ']: ' + (linhas.length ? '\n  ' + linhas.join('\n  ') : '✓ tudo o que ele mexe está no registro #' + c.registros.join(', #')));
    return c.situacao === 'desconhecido' ? 3 : linhas.length ? 2 : 0;
  }
  if (cmd === 'soltar') {
    const n = Number(a._[0]);
    if (!Number.isInteger(n) || n <= 0) { console.error('✗ soltar <nº do registro>'); return 1; }
    const base = 'repos/' + DONO + '/' + REPOS[QUADRO];
    const i = gh([base + '/issues/' + n]);
    if (!lerRegistro(i) || !(i.labels || []).some((l) => l.name === ETIQUETA)) { console.error('✗ a #' + n + ' não é um registro do quadro'); return 1; }
    gh([base + '/issues/' + n + '/comments', '--method', 'POST', '--input', '-'], { body: limpo('Solto' + (a.pr && a.pr !== true ? ' — entregue no PR #' + limpo(a.pr, 10) : '') + (a.motivo && a.motivo !== true ? ' — ' + a.motivo : '') + '.', 300) });
    gh([base + '/issues/' + n, '--method', 'PATCH', '--input', '-'], { state: 'closed' });
    console.log('✓ solto: registro #' + n);
    return 0;
  }
  console.error('uso: node scripts/quadro.js ver|pegar|conferir|soltar … (o cabeçalho do arquivo explica)');
  return 1;
}

module.exports = { REPOS, ETIQUETA, MARCA, PARADO_MS, RECENTE_MS, limpo, ehFicha, normalizar, itensColidem, repoDe, corpoDoRegistro, lerRegistro, montarQuadro, colisoes, fichasDoTitulo, registrosDoCorpo, conferirPr, incompleto, textoDaConferencia, lerTudo, quemPegouAntes, ghTodas, lerFechadosAte, caminhosDoArquivo, FICHAS_MS, POR_PAGINA, PAGINAS_MAX, textoDoQuadro, textoDasColisoes, argumentos };
if (require.main === module) { try { process.exitCode = principal(process.argv.slice(2)); } catch (e) { console.error('✗ o quadro não rodou: ' + String(e.message || e).split('\n')[0].slice(0, 200)); process.exitCode = 3; } }
