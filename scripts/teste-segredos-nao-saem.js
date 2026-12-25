'use strict';
/* 17/12/2026 — O SERVIDOR DE VERDADE NÃO DEVOLVE SEGREDO. O dono colou numa conversa o JSON de /magalu/nf-full/ext/estado e
   a ADMIN_KEY dele estava lá dentro ("Tem q ajustar essas configuracoes pra NUNCA LIBERAR A SENHA ADMIN KEY em nenhum
   acesso, teste, sonda, etc" … "Jamais pode entregar a admin key ou outras senhas").

   Este teste sobe o index.js inteiro, com SENTINELAS no lugar das senhas (a ADMIN_KEY, a chave do serviço da Shopee, os
   tokens do Bling no disco) e a rede cortada (scripts/fixtures/sem-rede.js: nada de fora é tocado), e chama as rotas com
   a chave. Nenhuma sentinela pode aparecer em corpo, em cabeçalho nem no log.

   DUAS VOLTAS:
   A) como roda em produção (a rede da saída ligada — lib/http/saida-sem-segredo): nada sai, inclusive pela rota que
      ainda monta URL com a chave do serviço da Shopee e devolve o erro de rede;
   B) com a rede DESLIGADA (SEGREDOS_SAIDA=desligado): as rotas CONSERTADAS NA ORIGEM não devolvem nada sozinhas — o
      estado do Magalu Full e do ML Full (o link do ZIP sem a chave), as telas do Magalu e do TikTok (os links sem a
      chave), o /dashboard-antigo (sem o 302 com a chave no Location) e as /debug/token* (sem o token).
   E a única rota que ENTREGA token de propósito (/interno/token, com a chave dedicada no header) continua entregando.

   Marcador estável: [SEGREDO-NA-SAIDA]. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { portaDeTeste } = require('./_porta-de-teste');

const RAIZ = path.join(__dirname, '..');
const S = { admin: 'S3NT-adminKey-9001x', leitura: 'S3NT-leitura-9002x', sync: 'S3NT-syncKey-9003x', gbo: 'S3NT-gboSync-9004x', toolbox: 'S3NT-toolbox-9005x',
  autoMsg: 'S3NT-automsg-acesso-0007', autoMsgRefresh: 'S3NT-automsg-refresh-0008', autoMsgSegredo: 'S3NT-automsg-segredo-0009',
  magaluAcesso: 'S3NT-magalu-acesso-0010', magaluRefresh: 'S3NT-magalu-refresh-0011', mpGirassol: 'S3NT-mp-girassol-0012', mpAmb: 'S3NT-mp-amb-000000013', mpGood: 'S3NT-mp-good-00000014',
  blingAcesso: 'S3NT-bling-acesso-0001', blingRefresh: 'S3NT-bling-refresh-0002', mlAcesso: 'S3NT-ml-acesso-0003', mlRefresh: 'S3NT-ml-refresh-0004', nfAcesso: 'S3NT-nf-acesso-0005', nfRefresh: 'S3NT-nf-refresh-0006' };
const TODAS = Object.values(S);
const ID_AMB = '999001';

function semear(dir) {
  for (const d of ['tok', 'mlf', 'g', 'a', 'o', 'magalu/nf', 'tiktok', 'automsg']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  fs.writeFileSync(path.join(dir, 'automsg', 'ml-tokens.json'), JSON.stringify({ access_token: S.autoMsg, refresh_token: S.autoMsgRefresh, obtained_at: Date.now(), expires_in: 21600, user_id: 4242 }));
  const fut = Date.now() + 5 * 3600e3;
  fs.writeFileSync(path.join(dir, 'tok', 'tokens.json'), JSON.stringify({ access_token: S.blingAcesso, refresh_token: S.blingRefresh, expira_em: fut }));
  fs.writeFileSync(path.join(dir, 'tok', 'ml_tokens.json'), JSON.stringify({ access_token: S.mlAcesso, refresh_token: S.mlRefresh, expira_em: fut }));
  fs.writeFileSync(path.join(dir, 'tok', 'nf_tokens.json'), JSON.stringify({ access_token: S.nfAcesso, refresh_token: S.nfRefresh, expira_em: fut }));
  /* a conexão do Magalu da AMB, com o access ainda válido (o /magalu/teste devolve o que está guardado, sem ir à rede) */
  fs.writeFileSync(path.join(dir, 'magalu', 'amb.json'), JSON.stringify({ access_token: S.magaluAcesso, access_exp: fut, refresh_token: S.magaluRefresh, conectado_em: '2026-12-01T00:00:00Z' }));
  /* um pacote do Magalu Full com 1 nota de saída NOVA pra AMB: é o que faz o estado devolver o link do ZIP */
  const AdmZip = require('adm-zip');
  const chave = '3526120000000000000055001000000001' + '1000000017';
  const z = new AdmZip();
  z.addFile('NFe' + chave + '.xml', Buffer.from('<nfeProc><NFe><infNFe Id="NFe' + chave + '"><ide><tpNF>1</tpNF></ide></infNFe></NFe></nfeProc>'));
  fs.writeFileSync(path.join(dir, 'magalu', 'nf', 'amb-2026-12-17-1300.zip'), z.toBuffer());
}

function ambiente(dir, porta, extra) {
  /* do zero: nada do ambiente de quem roda o teste entra no servidor (se houver credencial de verdade na máquina, ela fica fora) */
  return Object.assign({ PATH: process.env.PATH, HOME: dir, TMPDIR: dir, TZ: 'America/Sao_Paulo', PORT: String(porta),
    ADMIN_KEY: S.admin, ADMIN_TOKEN_LEITURA_KEY: S.leitura, SHOPEE_SYNC_KEY: S.sync, GBO_SHOPEE_SYNC_KEY: S.gbo, TOOLBOX_KEY: S.toolbox,
    TOKEN_FILE: path.join(dir, 'tok', 'tokens.json'), ML_TOKEN_FILE: path.join(dir, 'tok', 'ml_tokens.json'), NF_TOKEN_FILE: path.join(dir, 'tok', 'nf_tokens.json'),
    SEGREDOS_PASTA: path.join(dir, 'tok'), ML_FULL_DIR: path.join(dir, 'mlf'), ML_FULL_CONF_ARQ: path.join(dir, 'mlf.json'),
    GIRABKP_CACHE_DIR: path.join(dir, 'g'), AMBBKP_CACHE_DIR: path.join(dir, 'a'), GOODBKP_CACHE_DIR: path.join(dir, 'o'),
    MAGALU_DATA_DIR: path.join(dir, 'magalu'), MAGALU_NF_DIR: path.join(dir, 'magalu', 'nf'), BLING_EMPRESA_AMB: ID_AMB, TIKTOK_CACHE_DIR: path.join(dir, 'tiktok'),
    AUTO_MSG_DATA_DIR: path.join(dir, 'automsg'), AUTO_MSG_GIRASSOL_ML_CLIENT_ID: '123', AUTO_MSG_GIRASSOL_ML_CLIENT_SECRET: S.autoMsgSegredo,
    MP_ACCESS_TOKEN_GIRASSOL: S.mpGirassol, MP_ACCESS_TOKEN_AMB: S.mpAmb, MP_ACCESS_TOKEN_GOOD: S.mpGood }, extra || {});
}

function pedir(porta, caminho, headers) {
  return new Promise((ok) => {
    const rq = http.request({ host: '127.0.0.1', port: porta, path: caminho, method: 'GET', headers: headers || {}, agent: false }, (r) => {
      const p = []; r.on('data', (c) => p.push(c)); r.on('end', () => ok({ st: r.statusCode, h: r.headers, b: Buffer.concat(p).toString('utf8') }));
    });
    rq.on('error', (e) => ok({ st: 0, h: {}, b: 'erro: ' + e.message })); rq.setTimeout(40000, () => { rq.destroy(); }); rq.end();
  });
}
/* toda sentinela começa com S3NT- : o começo dela em qualquer lugar já é vazamento (inclusive a chave CORTADA no meio) */
const MARCA = 'S3NT-';
assert.ok(TODAS.every((s) => s.startsWith(MARCA)));
function semSentinela(r, onde) {
  const tudo = r.b + '\n' + JSON.stringify(r.h);
  const i = tudo.indexOf(MARCA);
  assert.ok(i < 0, '[SEGREDO-NA-SAIDA] ' + onde + ' devolveu um segredo: …' + tudo.slice(Math.max(0, i - 140), i + 40) + '…');
}

async function volta(nome, extraEnv, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'segredos-saida-'));
  semear(dir);
  const porta = await portaDeTeste();
  let log = '';
  const srv = spawn(process.execPath, ['-r', path.join(__dirname, 'fixtures', 'sem-rede.js'), 'index.js'], { cwd: RAIZ, env: ambiente(dir, porta, extraEnv), stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    let pronto = false;
    for (let i = 0; i < 80 && !pronto; i++) { await new Promise((ok) => setTimeout(ok, 500)); pronto = (await pedir(porta, '/comum/nav.js')).st === 200; }
    assert.ok(pronto, nome + ': o servidor não subiu:\n' + log.slice(-1500));
    await fn((caminho, headers) => pedir(porta, caminho, headers), () => log);
    await new Promise((ok) => setTimeout(ok, 1500));   /* o que as rotas dispararam em segundo plano termina de escrever no log */
  } finally { try { srv.kill('SIGKILL'); } catch (e) {} await new Promise((ok) => setTimeout(ok, 300)); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
  return log;
}

const K = '?k=' + encodeURIComponent(S.admin);
const KE = '&k=' + encodeURIComponent(S.admin);

/* as rotas consertadas NA ORIGEM — conferidas nas duas voltas */
async function fontes(get, rotulo) {
  /* 1. o estado do Magalu Full: o caso do dono. O link do ZIP vem SEM a chave */
  let r = await get('/magalu/nf-full/ext/estado?idEmpresa=' + ID_AMB + KE);
  let j = JSON.parse(r.b);
  assert.ok(r.st === 200 && j.ok && j.empresa === 'amb' && j.precisa === true, rotulo + ': o estado do Magalu tinha que dizer que há nota nova: ' + r.b.slice(0, 300));
  assert.strictEqual(j.url_zip_saida, '/magalu/nf-full/arquivo?nome=amb-2026-12-17-1300.zip&tipo=saida&novas=amb', rotulo + ': o link do ZIP de saída, sem a chave');
  semSentinela(r, rotulo + ' › /magalu/nf-full/ext/estado');
  /* …e o link, com a chave que a TOOLBOX põe (comChave), baixa o ZIP */
  const { comChave } = require('../toolbox-extensao/tb-importacao.js');
  const z = await get(comChave(j.url_zip_saida, S.admin));
  assert.ok(z.st === 200 && /application\/zip/.test(z.h['content-type'] || ''), rotulo + ': o ZIP baixa com a chave posta pela Toolbox: ' + z.st + ' ' + z.b.slice(0, 120));
  assert.strictEqual((await get(j.url_zip_saida)).st, 404, rotulo + ': sem a chave o ZIP não sai');

  /* 2. o estado do ML Full */
  r = await get('/ml-full/ext/estado?empresa=girassol&idEmpresa=1' + KE);
  assert.ok(r.st === 200 || r.st === 409, rotulo + ': /ml-full/ext/estado respondeu ' + r.st);
  semSentinela(r, rotulo + ' › /ml-full/ext/estado');

  /* 3. as telas do Magalu Full: os links saem sem a chave, marcados, e o script do navegador põe */
  for (const tela of ['/magalu/nf-full' + K, '/magalu/nf-full/cookie?empresa=amb' + KE, '/magalu/nf-full/rodar?empresa=amb' + KE]) {
    r = await get(tela);
    assert.ok(r.st === 200 && /text\/html/.test(r.h['content-type'] || ''), rotulo + ': ' + tela.split('?')[0] + ' → ' + r.st);
    semSentinela(r, rotulo + ' › ' + tela.split('?')[0]);
    assert.ok(/<a data-chave [^>]*href="\/magalu\/nf-full/.test(r.b) && r.b.includes("querySelectorAll('a[data-chave]')"), rotulo + ': ' + tela.split('?')[0] + ' tem os links marcados e o script que põe a chave no navegador');
    assert.ok(!/href="[^"]*[?&]k=/.test(r.b) && !/http-equiv="refresh"/.test(r.b), rotulo + ': ' + tela.split('?')[0] + ' ainda escreve k= num link (ou o refresh com a chave)');
  }
  assert.ok((await get('/magalu/nf-full/rodar?empresa=amb' + KE)).b.includes('location.replace(comK("/magalu/nf-full"))'), rotulo + ': a tela do "rodar" volta pro painel pelo navegador');

  /* 3b. 25/12/2026 — o cofre do financeiro do Magalu: sem a chave de admin a rota NÃO existe; com ela, responde sem credencial */
  for (const rota of ['/magalu/financeiro-cofre?empresa=amb', '/magalu/financeiro-coletar?empresa=amb&de=2026-12-10&ate=2026-12-01']) {
    assert.strictEqual((await get(rota)).st, 404, rotulo + ': ' + rota.split('?')[0] + ' sem a chave de admin tem que ser 404');
    assert.strictEqual((await get(rota + '&k=chave-errada')).st, 404, rotulo + ': ' + rota.split('?')[0] + ' com a chave errada tem que ser 404');
  }
  r = await get('/magalu/financeiro-cofre?empresa=amb' + KE);
  assert.ok(r.st === 200 && JSON.parse(r.b).ok === true && JSON.parse(r.b).guardado.pedidos === 0, rotulo + ': /magalu/financeiro-cofre com a chave responde o que tem guardado: ' + r.st + ' ' + r.b.slice(0, 120));
  semSentinela(r, rotulo + ' › /magalu/financeiro-cofre');
  assert.strictEqual((await get('/magalu/financeiro-coletar?empresa=amb&de=2026-12-10&ate=2026-12-01' + KE)).st, 400, rotulo + ': com a chave, o período torto é recusado pela rota (a trava deixou passar)');

  /* 4. a tela do TikTok */
  r = await get('/tiktok/painel' + K);
  assert.ok(r.st === 200 && /<a data-chave href="\/tiktok\/conectar\?loja=[a-z]+&ir=1"/.test(r.b) && r.b.includes("querySelectorAll('a[data-chave]')"), rotulo + ': /tiktok/painel com os botões marcados e sem a chave: ' + r.st);
  semSentinela(r, rotulo + ' › /tiktok/painel');

  /* 5. o /dashboard-antigo das três: segue pelo navegador, sem a chave no Location */
  for (const mod of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    r = await get('/' + mod + '/dashboard-antigo' + K);
    assert.ok(r.st === 200 && !r.h.location && r.b.includes('location.replace("/' + mod + '/dashboard"+location.search'), rotulo + ': /' + mod + '/dashboard-antigo tinha que seguir pelo navegador: ' + r.st + ' ' + JSON.stringify(r.h.location));
    semSentinela(r, rotulo + ' › /' + mod + '/dashboard-antigo');
  }

  /* 6. as /debug/token* (a Girassol é a do prefixo vazio; os tokens dela estão nos arquivos semeados): dizem que HÁ token, sem o token */
  r = await get('/debug/token' + K); j = JSON.parse(r.b);
  assert.ok(r.st === 200 && j.ok === true && j.tem_token === true && j.tamanho === S.blingAcesso.length && /^[0-9a-f]{10}$/.test(j.versao) && !('token' in j), rotulo + ': /debug/token → ' + r.b);
  semSentinela(r, rotulo + ' › /debug/token');
  /* (o da NF e o do ML conferem o token no Bling/ML antes de responder — sem rede, respondem o erro; o que importa aqui: sem token) */
  r = await get('/debug/token-nf' + K);
  assert.ok(!/"token"\s*:/.test(r.b), rotulo + ': /debug/token-nf não devolve mais o campo token: ' + r.b.slice(0, 160));
  semSentinela(r, rotulo + ' › /debug/token-nf');
  r = await get('/debug/token-ml' + K);
  assert.ok(!/"token"\s*:/.test(r.b), rotulo + ': /debug/token-ml não devolve mais o campo token: ' + r.b.slice(0, 160));
  semSentinela(r, rotulo + ' › /debug/token-ml');
  r = await get('/auto-mensagens/debug/token' + K); j = JSON.parse(r.b);
  assert.ok(r.st === 200 && j.ok === true && j.tem_token === true && j.tamanho === S.autoMsg.length && j.user_id === 4242 && !('prefixo' in j), rotulo + ': /auto-mensagens/debug/token diz que há token, sem pedaço dele: ' + r.b.replace(/S3NT-[^\s"]*/g, '«SEGREDO»'));
  semSentinela(r, rotulo + ' › /auto-mensagens/debug/token');

  /* 7. /magalu/teste: devolvia os 12 primeiros caracteres do token ("preview") */
  r = await get('/magalu/teste?empresa=amb' + KE); j = JSON.parse(r.b);
  assert.ok(r.st === 200 && j.ok === true && j.empresa === 'amb' && j.access_token_len === S.magaluAcesso.length && !('preview' in j), rotulo + ': /magalu/teste diz que o token veio e o tamanho, sem pedaço dele: ' + r.b.replace(/S3NT-[^\s"…]*/g, '«SEGREDO»'));
  semSentinela(r, rotulo + ' › /magalu/teste');

  /* 8. a sonda do Mercado Pago (as três empresas): devolvia os 8 primeiros caracteres do token ("mp_token_prefixo") */
  for (const mod of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    r = await get('/' + mod + '/sonda-mp' + K); j = JSON.parse(r.b);
    assert.ok(r.st === 200 && j.mp_token_comeca_com_APP_USR === false && !('mp_token_prefixo' in j) && /passe \?pid=/.test(j.erro || ''), rotulo + ': /' + mod + '/sonda-mp diz só se o token tem o formato certo: ' + r.b.replace(/S3NT-[^\s"]*/g, '«SEGREDO»'));
    semSentinela(r, rotulo + ' › /' + mod + '/sonda-mp');
  }

  /* 9. /diagnostico/chaves (18/12): confere as chaves que este serviço guarda dos outros — só com a ADMIN_KEY, e a resposta
     tem o NOME das variáveis, nunca o valor (aqui a rede está cortada: cada uma cai em "não consegui conferir") */
  r = await get('/diagnostico/chaves');
  assert.ok(r.st === 404, rotulo + ': /diagnostico/chaves sem a chave de admin tinha que ser 404: ' + r.st);
  r = await get('/diagnostico/chaves?k=chaveErrada-123456');
  assert.ok(r.st === 404, rotulo + ': /diagnostico/chaves com a chave errada tinha que ser 404: ' + r.st);
  r = await get('/diagnostico/chaves' + K); j = JSON.parse(r.b);
  assert.ok(r.st === 200 && j.ok === true && j.tudo_certo === false && j.itens.some((i) => i.variavel === 'SHOPEE_SYNC_KEY' && i.estado === 'nao_consegui_conferir') && j.itens.some((i) => i.variavel === 'GBO_SHOPEE_SYNC_KEY') && j.itens.some((i) => i.variavel === 'DEVOLUCOES_KEY'),
    rotulo + ': /diagnostico/chaves lista cada variável pelo nome: ' + r.b.replace(/S3NT-[^\s"]*/g, '«SEGREDO»').slice(0, 600));
  semSentinela(r, rotulo + ' › /diagnostico/chaves');
}

(async () => {
  /* ── A) como em produção ── */
  const logA = await volta('A', {}, async (get, log) => {
    assert.ok(/\[segredos\] saída protegida: \d+ valor\(es\) de variável e 8 de arquivo de token \(4 arquivo\(s\)\)/.test(log()), 'a rede da saída tinha que subir com o servidor e ler os 4 arquivos de token (os 3 do Bling/ML/NF e a conexão do Magalu): ' + (/\[segredos\][^\n]*/.exec(log()) || ['(sem a linha)'])[0]);
    await fontes(get, 'A');

    /* a rota que AINDA monta a URL do serviço da Shopee com a chave e devolve o erro de rede: a mensagem do erro já NASCE
       sem a chave (a rede limpa o erro do node-fetch na criação — o `k=` vira `***`, e o que é fatiado depois não tem chave) */
    let r = await get('/girassol-backup-offline/vendas-sync' + K);
    assert.ok(r.st === 200, 'vendas-sync respondeu ' + r.st);
    semSentinela(r, 'A › /girassol-backup-offline/vendas-sync');
    /* a sincronização roda em segundo plano e escreve no LOG o erro de rede com a URL (era …&k=<chave do serviço da Shopee>,
       cortada pelo meio); a 2ª chamada devolve o estado com esse erro */
    for (let i = 0; i < 120 && !/\[VENDAS-SYNC\][^\n]*shopee_direto falhou/.test(log()); i++) await new Promise((ok) => setTimeout(ok, 250));
    assert.ok(/\[VENDAS-SYNC\][^\n]*shopee_direto falhou: request to https:\/\/[^\n]*[?&]k=\*{3}( |$|\n)/.test(log()), 'o erro de rede da Shopee (com a URL) tinha que estar no log, e com a chave coberta: ' + (/\[VENDAS-SYNC\][^\n]*/.exec(log()) || ['(sem a linha)'])[0].replace(/S3NT-\S*/g, '«SEGREDO»'));
    /* o ESTADO (?status=1) — a rota de sonda que o dono abre e cola em conversa — traz o erro de rede com a URL INTEIRA, e a
       chave do serviço da Shopee ia dentro dela: é a rede que cobre (sem ela, este teste cai aqui) */
    r = await get('/girassol-backup-offline/vendas-sync?status=1' + KE);
    assert.ok(r.st === 200 && /"shopee_direto":\{"erro":"request to https:\/\/[^"]*[?&]k=\*{3} failed/.test(r.b), 'o estado tinha que trazer o erro de rede da Shopee com a chave COBERTA: ' + r.b.slice(0, 400).replace(/S3NT-[^\s"&]*/g, '«SEGREDO»'));
    semSentinela(r, 'A › /girassol-backup-offline/vendas-sync?status=1');
    r = await get('/girassol-backup-offline/varrer-cancelados-status' + K);
    semSentinela(r, 'A › /girassol-backup-offline/varrer-cancelados-status');

    /* o 404 das rotas centrais REPETE o caminho de quem pediu (sem chave nenhuma): a chave inteira colada no caminho por
       engano sai coberta — é a prova de que a resposta do servidor passa pela rede… */
    r = await get('/debug/' + S.admin);
    assert.ok(r.st === 404 && r.b.includes('"path":"/debug/' + '*'.repeat(S.admin.length) + '"'), 'o 404 que repete o caminho tinha que sair com a chave coberta: ' + r.b.slice(0, 200).replace(/S3NT-[^\s"&]*/g, '«SEGREDO»'));
    semSentinela(r, 'A › 404 com a chave no caminho');
    /* …e SEM ORÁCULO: o começo da chave (o palpite de quem está de fora) volta como veio — a resposta não muda conforme
       o palpite acerta ou erra */
    r = await get('/debug/apikey=' + S.admin.slice(0, 4) + '?k=' + S.admin.slice(0, 4));
    assert.ok(r.st === 404 && r.b.includes('"path":"/debug/apikey=' + S.admin.slice(0, 4) + '"'), 'o começo de uma chave refletido não pode ser coberto (viraria oráculo): ' + r.b.slice(0, 200));

    /* rota que não existe, com a chave na URL: o 404 não devolve o que veio depois do `?` */
    r = await get('/nao-existe-xyz' + K);
    semSentinela(r, 'A › 404');
    /* a chave no HEADER vale igual e também não volta */
    r = await get('/magalu/status', { 'x-admin-key': S.admin });
    semSentinela(r, 'A › /magalu/status (chave no header)');

    /* a ÚNICA rota que entrega token: de propósito, pro Devoluções, com a chave dedicada no header — continua entregando */
    r = await get('/interno/token/girassol/bling', { 'x-token-leitura': S.leitura });
    const j = JSON.parse(r.b);
    assert.ok(r.st === 200 && j.ok && j.access === S.blingAcesso, 'o /interno/token tinha que entregar o token vigente (é o contrato com o Devoluções): ' + r.b.slice(0, 200).replace(/S3NT-\S*/g, '«SEGREDO»'));
    assert.strictEqual(r.b.split(MARCA).length - 1, 1, 'o /interno/token entrega o token e SÓ ele (nem a chave de leitura, nem a de admin, nem o refresh)');
    assert.strictEqual((await get('/interno/token/girassol/bling', { 'x-admin-key': S.admin })).st, 401, 'a ADMIN_KEY não abre o /interno/token');
    assert.strictEqual((await get('/interno/token/girassol/bling?k=' + S.leitura)).st, 400, 'a chave de leitura na URL não é aceita');
  });
  /* o log da volta A: nem as chaves nem os tokens (o do /interno/token é entregue na RESPOSTA, nunca escrito no log) */
  { const i = logA.indexOf(MARCA);
    assert.ok(i < 0, '[SEGREDO-NA-SAIDA] o log do servidor tem um segredo: …' + logA.slice(Math.max(0, i - 200), i).replace(/\n/g, ' ⏎ ') + '«aqui»'); }

  /* ── B) a rede desligada: o conserto na ORIGEM se sustenta sozinho ── */
  await volta('B', { SEGREDOS_SAIDA: 'desligado' }, async (get, log) => {
    assert.ok(/a proteção da saída está DESLIGADA/.test(log()), 'a volta B roda sem a rede da saída');
    await fontes(get, 'B (sem a rede)');
  });

  console.log('ok — o servidor de verdade não devolve segredo: com a rede da saída, nada sai em resposta nem em log; sem ela, o estado do Magalu/ML Full, as telas do Magalu e do TikTok, o /dashboard-antigo, as /debug/token*, o /magalu/teste e a sonda do Mercado Pago já não devolvem nada na origem; o /interno/token segue entregando só com a chave dedicada no header');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
