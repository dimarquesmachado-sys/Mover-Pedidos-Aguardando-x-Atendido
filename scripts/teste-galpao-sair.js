'use strict';
/* scripts/teste-galpao-sair.js — O 🚪 SAIR DO 📍 MAPEAMENTO (04/12/2026)

   O dono: "adiciona um botãozinho de Sair, do mapeamento. assim se eu atualizo algo, os funcionários conseguem deslogar se
   precisar, e logar pegando a versão atualizada no celular ou notebook". Com o código de PRODUÇÃO:
     A. a rota POST /logout de verdade das TRÊS empresas: apaga o cookie da sessão (o mesmo nome e o mesmo Path do login,
        HttpOnly, vencido; Secure por https); sem sessão, o 401 do portão (nada pra apagar); GET não tira ninguém; sem o
        cookie, a tela do Mapeamento volta a ser a de ENTRAR;
     B. o botão no menu do galpão (lib/checkout/painel/atalhos-galpao): por último na barra e no fim da lista do "opções",
        só na tela que pede (o Mapeamento sim, os Endereços não); na barra, só a porta até caber o nome (1440 px; 1600 pro
        admin, que tem o ✅ Aprovar a mais); no "opções", com o nome;
     C. a `sair()` da tela (lib/checkout/painel/localizacao.html), rodando: pede o /logout por POST; saiu (ou a sessão já
        tinha caído) → o painel do checkout fica sabendo (gbkp_logado) e a página recarrega; sem rede ou com erro → NÃO
        recarrega, diz no aviso de baixo da tela, e o botão volta. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
process.env.ADMIN_KEY = process.env.ADMIN_KEY || 'chave-teste-sair';

let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A. a rota de verdade das três ═══ */
  const EMPRESAS = [['girassol', 'girassol-backup-offline/gbo-app.js', '/girassol-backup-offline', 'GIRABKP_OPERADORES', true],
    ['amb', 'amb-checkout-offline/index.js', '/amb-checkout-offline', 'AMBBKP_OPERADORES', false],
    ['good', 'good-checkout-offline/index.js', '/good-checkout-offline', 'GOODBKP_OPERADORES', true]];
  for (const [, , , env] of EMPRESAS) process.env[env] = 'Lucas:senha-lucas-1';
  async function pedir(h, metodo, url, corpo, headers) {
    const req = { method: metodo, url, headers: Object.assign({ 'content-type': 'application/json', 'cf-connecting-ip': '177.0.0.1' }, headers || {}), _corpo: corpo };
    const cab = {};
    const res = { _s: 200, _b: '', headersSent: false, writeHead(s, h2) { this._s = s; if (h2) for (const k of Object.keys(h2)) cab[k.toLowerCase()] = h2[k]; }, setHeader(k, v) { cab[k.toLowerCase()] = v; }, getHeader(k) { return cab[k.toLowerCase()]; }, write(b) { this._b += String(b || ''); }, end(b) { this._b += String(b || ''); } };
    const tratou = await h(req, res, new URL('http://x' + url));
    let j = null; try { j = JSON.parse(res._b); } catch (e) { /* html */ }
    return { st: res._s, j, corpo: res._b, cookie: cab['set-cookie'] || null, tipo: cab['content-type'] || '', tratou };
  }
  for (const [emp, arq, P, , galpao] of EMPRESAS) {
    const h = require(path.join(raiz, arq)).routes(async (req) => req._corpo || {});   /* (o readBody do servidor: o corpo do pedido) */
    const ent = await pedir(h, 'POST', P + '/login', { nome: 'Lucas', senha: 'senha-lucas-1' });
    assert.ok(ent.j && ent.j.ok === true && ent.cookie, emp + ': entrou');
    const valor = /^bkp_sess=([^;]+);/.exec(ent.cookie)[1], caminho = /; Path=([^;]+);/.exec(ent.cookie)[1];
    assert.strictEqual(caminho, P, emp + ': o cookie do login é da empresa');
    const comCookie = { cookie: 'bkp_sess=' + valor };
    let r = await pedir(h, 'POST', P + '/logout', {}, comCookie);
    assert.deepStrictEqual([r.st, r.j, r.cookie], [200, { ok: true }, 'bkp_sess=; Path=' + P + '; HttpOnly; SameSite=Lax; Max-Age=0'],
      emp + ': o /logout apaga o cookie da sessão — o mesmo nome e o mesmo Path do login, vencido: ' + JSON.stringify(r));
    r = await pedir(h, 'POST', P + '/logout', {}, Object.assign({ 'x-forwarded-proto': 'https' }, comCookie));
    assert.strictEqual(r.cookie, 'bkp_sess=; Path=' + P + '; HttpOnly; SameSite=Lax; Secure; Max-Age=0', emp + ': por https, Secure como o do login');
    r = await pedir(h, 'POST', P + '/logout', {});
    assert.deepStrictEqual([r.st, r.j, r.cookie], [401, { ok: false, erro: 'Sessão necessária. Faça login.' }, null], emp + ': sem sessão: o 401 do portão (já estava fora)');
    r = await pedir(h, 'GET', P + '/logout', undefined, comCookie);
    assert.ok(!/Max-Age=0/.test(String(r.cookie || '')), emp + ': GET (um link, uma pré-carga) não tira ninguém: ' + JSON.stringify(r.cookie));
    /* sem o cookie (o navegador largou), a página do Mapeamento é a de ENTRAR; com ele, a tela */
    r = await pedir(h, 'GET', P + '/localizacao');
    assert.strictEqual(r.st, 401, emp + ': sem o cookie, o Mapeamento não abre');
    if (galpao) assert.ok(/text\/html/.test(r.tipo) && r.corpo.includes('<form id="f">') && r.corpo.includes('Mapeamento de Estoque'), emp + ': a tela de ENTRAR, ali mesmo');
  }

  /* ═══ B. o botão no menu do galpão ═══ */
  const A = require('../lib/checkout/painel/atalhos-galpao');
  assert.strictEqual(A.BOTAO_SAIR, '<button type="button" data-acao="sair" aria-label="Sair" title="Sair: a tela volta pra de entrar (entrando de novo, a versão mais nova)">🚪<span class="sair-rotulo"> Sair</span></button>', 'o botão');
  for (const [admin, largo] of [[false, 1440], [true, 1600]]) {
    const m = A.html('/girassol-backup-offline', 'localizacao', admin, { instrucoes: true, desfazer: true, sair: true });
    const bt = A.BOTAO_SAIR.replace('data-acao="sair"', 'data-acao="sair" data-rotulo="' + largo + '"');
    const barra = /<nav class="atalhos"[^>]*>([\s\S]*?)<\/nav>/.exec(m)[1], lista = /<details class="atalhos-cel"[^>]*>[\s\S]*?<div>([\s\S]*?)<\/div><\/details>/.exec(m)[1];
    assert.ok(barra.endsWith(A.BOTAO_INSTRUCOES + '<i aria-hidden="true"></i>' + bt), (admin ? 'admin' : 'estoquista') + ', na barra: por último, depois das 📖 Instruções, com o nome a partir de ' + largo + ' px');
    assert.ok(lista.endsWith(A.BOTAO_INSTRUCOES + bt + '<small>WMS ' + A.VERSAO_TEXTO + '</small>'), (admin ? 'admin' : 'estoquista') + ', no "opções" do celular: no fim da lista, antes da versão');
    assert.strictEqual(m.split('<button type="button" data-acao="sair"').length - 1, 2, 'um na barra, um no "opções"');
    /* o estilo: na barra só a porta; o nome volta na largura em que cabe na linha do título; no "opções" sempre com ele */
    const css = m.slice(0, m.indexOf('</style>'));
    assert.ok(css.includes('.atalhos[data-barra="galpao"]>[data-acao="sair"] .sair-rotulo{display:none}') && !/\.atalhos-cel[^{]*sair-rotulo/.test(css), 'na barra só a porta; no "opções" o nome');
    assert.ok(css.includes('@media (min-width:1440px){.atalhos[data-barra="galpao"]>[data-acao="sair"][data-rotulo="1440"] .sair-rotulo{display:inline}}') &&
      css.includes('@media (min-width:1600px){.atalhos[data-barra="galpao"]>[data-acao="sair"] .sair-rotulo{display:inline}}'), 'o nome a partir de 1440 px (estoquista) e 1600 px (todos)');
    assert.ok(css.indexOf('.sair-rotulo{display:none}') < css.indexOf('@media (min-width:1440px){.atalhos[data-barra="galpao"]>[data-acao="sair"]'), 'o "mostra" vem depois do "esconde"');
  }
  for (const opc of [undefined, {}, { instrucoes: true }, { sair: 1 }, { sair: 'sim' }]) {
    assert.ok(!A.html('/girassol-backup-offline', 'localizacao', true, opc).includes('<button type="button" data-acao="sair"'), 'sem pedir (' + JSON.stringify(opc) + '): sem o Sair');
  }
  const marca = { LOGO: 'x.png', PREFIXO: '/girassol-backup-offline', NOME: 'Girassol' };
  const TELA = require('../lib/checkout/painel/localizacao').renderizar(marca);
  assert.strictEqual(TELA.split('<button type="button" data-acao="sair" data-rotulo="1440" aria-label="Sair"').length - 1, 2, 'o 📍 Mapeamento tem o Sair (barra e "opções")');
  assert.ok(!require('../lib/checkout/painel/enderecos').renderizar(marca).includes('<button type="button" data-acao="sair"'), 'os 🏷️ Endereços não (o pedido é do Mapeamento)');

  /* ═══ C. a sair() da tela ═══ */
  const HTML = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/localizacao.html'), 'utf8');
  assert.ok(HTML.includes("  else if (a === 'instrucoes') alternarInstrucoes(bt);\n  else if (a === 'sair') sair(bt);\n"), 'o clique no 🚪 Sair chama a sair()');
  const ini = HTML.indexOf('\nasync function sair(bt){\n'), fim = HTML.indexOf("\n$('instrucoes').addEventListener('toggle', marcarInstrucoes);", ini);
  assert.ok(ini > 0 && fim > ini, 'achei a sair() na tela');
  const fonte = HTML.slice(ini, fim);
  const SEM_REDE = 'sem resposta do servidor — confira a internet do celular e tente de novo';
  assert.ok(HTML.includes("const SEM_REDE = '" + SEM_REDE + "';"), 'o aviso de sem rede é o da tela');
  function tela(resposta, opc) {
    const o = opc || {};
    const guardado = { gbkp_logado: '1', gbkp_op: 'Lucas' };
    const ls = { removeItem(k) { if (o.semArmazenamento) throw new Error('bloqueado'); delete guardado[k]; } };
    const menu = { open: true };
    const bts = [{ disabled: false, closest: () => null }, { disabled: false, closest: (s) => (s === 'details.atalhos-cel' ? menu : null) }];
    const pedidos = [], msgs = [];
    let recarregou = 0, solta = null;
    const doc = { querySelectorAll: (s) => { assert.strictEqual(s, '[data-acao="sair"]'); return bts; } };
    const fetch = (url, init) => { pedidos.push([url, init]); return new Promise((ok, falha) => { solta = () => (resposta instanceof Error ? falha(resposta) : ok(resposta)); }); };
    const sair = new Function('document', 'fetch', 'localStorage', 'location', 'MOD', 'SEM_REDE', 'toast', fonte + '\nreturn sair;')(
      doc, fetch, ls, { reload() { recarregou++; } }, '/girassol-backup-offline', SEM_REDE, (t) => msgs.push(t));
    return { sair, bts, menu, guardado, pedidos, msgs, recarregou: () => recarregou, soltar: () => solta(), botao: (k) => bts[k] };
  }
  for (const [st, nome] of [[200, 'saiu'], [401, 'a sessão já tinha caído']]) {
    const t = tela({ ok: st === 200, status: st });
    const p = t.sair(t.botao(1));
    assert.deepStrictEqual([t.bts.map((b) => b.disabled), t.pedidos], [[true, true], [['/girassol-backup-offline/logout', { method: 'POST', credentials: 'same-origin', cache: 'no-store' }]]],
      nome + ': pede o /logout por POST, e os dois botões (barra e "opções") esperam');
    t.soltar(); await p;
    assert.deepStrictEqual([t.guardado, t.recarregou(), t.msgs], [{ gbkp_op: 'Lucas' }, 1, []], nome + ': o painel do checkout fica sabendo (o nome do último continua) e a página recarrega');
  }
  { const t = tela(new TypeError('Failed to fetch'));
    const p = t.sair(t.botao(1)); t.soltar(); await p;
    assert.deepStrictEqual([t.recarregou(), t.guardado, t.bts.map((b) => b.disabled), t.menu.open, t.msgs], [0, { gbkp_logado: '1', gbkp_op: 'Lucas' }, [false, false], false, ['⚠️ Não saiu: ' + SEM_REDE]],
      'sem rede: NÃO saiu — não recarrega, nada apagado, o botão volta, a lista do "opções" fecha e o aviso de baixo da tela diz'); }
  { const t = tela({ ok: false, status: 500 });
    const p = t.sair(t.botao(0)); t.soltar(); await p;
    assert.deepStrictEqual([t.recarregou(), t.guardado.gbkp_logado, t.bts.map((b) => b.disabled), t.menu.open, t.msgs], [0, '1', [false, false], true, ['⚠️ Não saiu: o servidor respondeu HTTP 500 — toque em Sair de novo']],
      'o servidor deu erro: NÃO saiu, diz o erro (o da barra não mexe no "opções")'); }
  { const t = tela({ ok: true, status: 200 }, { semArmazenamento: true });
    const p = t.sair(t.botao(0)); t.soltar(); await p;
    assert.strictEqual(t.recarregou(), 1, 'o navegador sem o armazenamento: saiu do mesmo jeito (o cookie é que vale)'); }

  _fim = true;
  console.log('ok — o 🚪 Sair do Mapeamento: o /logout das três empresas apaga o cookie (POST, o mesmo Path, Secure por https), o botão por último no menu (só no Mapeamento) e a tela recarrega na de entrar — sem rede, não sai e diz');
})().catch((e) => { console.error('FALHOU:', e && e.stack ? e.stack : e); process.exit(1); });
