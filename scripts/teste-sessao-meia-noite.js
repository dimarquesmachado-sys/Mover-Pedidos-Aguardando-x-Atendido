'use strict';
/* scripts/teste-sessao-meia-noite.js — A SESSÃO CAI À MEIA-NOITE E AS TELAS DO GALPÃO TÊM A TELA DE ENTRAR (03/12/2026)

   O dono: "sempre qdo der 0h, desconecta os usuários, assim fazem os estoquistas sempre logarem pela manhã. e será q tem
   como eles entrarem direto pela tela do mapeamento ou tem sempre q vir pelo checkout offline? como funciona isso".
   Confere:
     A. lib/checkout/sessao-operador: vale até o que vier primeiro — as 14 h ou a meia-noite (Brasília) do dia em que
        entrou (exp − 14 h; o cookie de antes também), e ninguém cai antes da hora; o Max-Age do cookie vai até a meia-noite;
     B. o login (lib/checkout/rotas-comuns) manda o Max-Age até a meia-noite;
     C. o portão (lib/checkout/portao-sessao): a PÁGINA do Mapeamento, dos Endereços e do Aprovar sem sessão vem com a tela
        de entrar (401, HTML); os dados delas, o POST, outra rota e a empresa com o WMS desligado continuam no 401 de sempre;
        com sessão ou chave, passa;
     D. a tela de entrar (lib/checkout/painel/entrar-galpao), rodando: os nomes do checkout, o último deste aparelho já
        escolhido, entrou → o painel fica sabendo e a página recarrega; senha errada; sem operadores; sem servidor;
        o olho da senha (04/12: mostra/esconde, não manda o formulário, o cursor volta pro campo);
     E. as telas do galpão: a sessão que cai recarrega a página (e abre a tela de entrar). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const SO = require('../lib/checkout/sessao-operador');
const T = (iso) => Date.parse(iso);
const H = 3600 * 1000;

(async () => {
  /* ═══ A ═══ */
  assert.deepStrictEqual([SO.diaEmBrasilia(T('2026-12-04T02:59:59Z')), SO.diaEmBrasilia(T('2026-12-04T03:00:00Z'))], ['2026-12-03', '2026-12-04'], 'o dia de Brasília vira às 03:00 UTC');
  assert.deepStrictEqual([SO.segundosAteMeiaNoite(T('2026-12-03T23:00:00-03:00')), SO.segundosAteMeiaNoite(T('2026-12-03T00:00:00-03:00')), SO.segundosAteMeiaNoite(T('2026-12-03T23:59:59-03:00'))], [3600, 86400, 1]);
  /* entrou de manhã: vale o dia todo; à meia-noite, caiu */
  let c = SO.assinarSessao('lucas', T('2026-12-03T07:00:00-03:00'));
  assert.deepStrictEqual([SO.validarSessao('bkp_sess=' + c, T('2026-12-03T07:00:00-03:00')), SO.validarSessao('bkp_sess=' + c, T('2026-12-03T20:59:59-03:00')),
    SO.validarSessao('bkp_sess=' + c, T('2026-12-03T21:00:01-03:00'))], ['lucas', 'lucas', null], 'as 14 h continuam valendo (entrou às 7h: até as 21h)');
  c = SO.assinarSessao('lucas', T('2026-12-03T22:00:00-03:00'));
  assert.deepStrictEqual([SO.validarSessao('bkp_sess=' + c, T('2026-12-03T23:59:59-03:00')), SO.validarSessao('bkp_sess=' + c, T('2026-12-04T00:00:00-03:00')),
    SO.validarSessao('bkp_sess=' + c, T('2026-12-04T07:00:00-03:00'))], ['lucas', null, null], 'entrou às 22h: cai à meia-noite (não às 12h do outro dia)');
  /* o cookie de ANTES desta mudança (o mesmo formato): o dia dele é o de exp − 14 h — cai na meia-noite do dia em que foi
     feito, e ninguém que entrou hoje cai na hora em que isto entra no ar */
  const crypto = require('crypto');
  const velho = (feito) => { const pl = Buffer.from(JSON.stringify({ n: 'maria', exp: feito + SO.SESS_TTL })).toString('base64url'); return 'bkp_sess=' + pl + '.' + crypto.createHmac('sha256', SO.SESS_SECRET).update(pl).digest('base64url'); };
  assert.deepStrictEqual([SO.validarSessao(velho(T('2026-12-03T08:00:00-03:00')), T('2026-12-03T20:00:00-03:00')), SO.validarSessao(velho(T('2026-12-03T20:00:00-03:00')), T('2026-12-03T23:00:00-03:00')),
    SO.validarSessao(velho(T('2026-12-03T20:00:00-03:00')), T('2026-12-04T00:30:00-03:00'))], ['maria', 'maria', null], 'o cookie de antes: vale hoje, cai à meia-noite');
  /* o Max-Age do cookie: até a meia-noite, no máximo as 14 h; nunca 0 */
  assert.deepStrictEqual([SO.validadeDoCookie(T('2026-12-03T06:00:00-03:00')), SO.validadeDoCookie(T('2026-12-03T23:00:00-03:00')), SO.validadeDoCookie(T('2026-12-03T23:59:59.5-03:00'))], [14 * 3600, 3600, 1]);
  /* sem `agora`, a hora de agora (o que as rotas chamam) */
  assert.strictEqual(SO.validarSessao('bkp_sess=' + SO.assinarSessao('ana')), 'ana');
  assert.ok(Math.abs(SO.validadeDoCookie() - Math.min(14 * 3600, SO.segundosAteMeiaNoite(Date.now()))) <= 1);

  /* ═══ B ═══ */
  const comuns = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-comuns.js'), 'utf8');
  assert.ok(comuns.includes("'; HttpOnly; SameSite=Lax' + (_https ? '; Secure' : '') + '; Max-Age=' + _so.validadeDoCookie()]") && comuns.includes("const _so = require('./sessao-operador')") && !comuns.includes('Max-Age=\' + Math.floor(SESS_TTL/1000)'), 'o login: o cookie até a meia-noite');

  /* ═══ C ═══ */
  const PS = require('../lib/checkout/portao-sessao');
  delete process.env.ADMIN_KEY;
  const rodar = (empresa, metodo, caminho, sessao) => {
    const port = PS.criar(empresa, { validarSessao: () => sessao || null, lerChaveAdmin: () => null, json: (res, st, o) => { res.st = st; res.json = o; } });
    const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { this.corpo = b; } };
    const barrou = port({ method: metodo, headers: {} }, res, caminho, new URL('http://x' + caminho));
    return Object.assign(res, { barrou });
  };
  assert.deepStrictEqual(PS.PAGINAS_COM_ENTRAR, { '/localizacao': '📍 Mapeamento de Estoque', '/separar': '📦 Separar pela posição', '/localizacao-caixas': '🗃️ Caixa master pendente', '/localizacao-repor': '⬇️ Reposição', '/localizacao-caixa-codigo': '🔖 Caixas com código', '/guardar': '🚚 A guardar', '/galpao-medidas': '📏 Medidas do galpão', '/enderecos': '🏷️ Endereços', '/galpao-aprovar': '✅ Aprovar contagem', '/logins-abertos': '🔓 Logins abertos', '/peso-medida': '⚖️ Peso e medida', '/sem-cadastro': '🚫 Sem cadastro no Bling', '/galpao-relatorios': '📊 Relatórios', '/galpao-configuracoes': '⚙️ Configurações' }, 'as telas do menu do galpão, menos o Checkout (05/12: e a 📦 Separar pela posição, e a 🗃️ Caixa master pendente; 09/12: as ⚙️ Configurações; 15/12: a 📏 Medidas do galpão)');
  for (const [tela, nome] of [['/localizacao', '📍 Mapeamento de Estoque'], ['/separar', '📦 Separar pela posição'], ['/localizacao-caixas', '🗃️ Caixa master pendente'], ['/localizacao-caixa-codigo', '🔖 Caixas com código'], ['/enderecos', '🏷️ Endereços'], ['/galpao-aprovar', '✅ Aprovar contagem']]) {
    const r = rodar('girassol', 'GET', '/girassol-backup-offline' + tela);
    assert.deepStrictEqual([r.barrou, r.st, r.h['Content-Type'], r.h['Cache-Control'], r.json], [true, 401, 'text/html; charset=utf-8', 'no-store', undefined], tela);
    assert.ok(r.corpo.includes('<h1>' + nome + '</h1>') && r.corpo.includes('<div class="emp">Girassol</div>') && r.corpo.includes('var P="/girassol-backup-offline"'), tela + ': a tela de entrar dela');
  }
  assert.ok(rodar('good', 'GET', '/good-checkout-offline/localizacao').corpo.includes('<div class="emp">GOOD</div>'), 'a GOOD também');
  for (const [empresa, metodo, caminho] of [['girassol', 'GET', '/girassol-backup-offline/localizacao-ver'], ['girassol', 'GET', '/girassol-backup-offline/localizacao-tudo'],
    ['girassol', 'POST', '/girassol-backup-offline/localizacao'], ['girassol', 'GET', '/girassol-backup-offline/localizacao-historico'], ['girassol', 'GET', '/girassol-backup-offline/localizacao/'],
    ['amb', 'GET', '/amb-checkout-offline/localizacao']]) {
    const r = rodar(empresa, metodo, caminho);
    assert.deepStrictEqual([r.barrou, r.st, r.json, r.corpo], [true, 401, PS.ERRO_SEM_SESSAO, undefined], empresa + ' ' + metodo + ' ' + caminho + ': o 401 de sempre');
  }
  assert.deepStrictEqual([rodar('girassol', 'GET', '/girassol-backup-offline/localizacao', 'lucas').barrou, rodar('girassol', 'GET', '/girassol-backup-offline/painel').barrou], [false, false], 'com sessão passa; o painel continua público');

  /* ═══ D — a tela de entrar, rodando (o fetch e a página de mentira) ═══ */
  const EG = require('../lib/checkout/painel/entrar-galpao');
  assert.throws(() => EG.renderizar({ prefixo: 'x"; alert(1)' }), /prefixo inválido/);
  assert.ok(!EG.renderizar({ prefixo: '/g', tela: '<b>', empresa: '<i>' }).includes('<b>') && !/<\/script/i.test(EG.renderizar({ prefixo: '/g' }).slice(0, EG.renderizar({ prefixo: '/g' }).lastIndexOf('</script>'))), 'escapado; o script não fecha antes');
  const pagina = EG.renderizar({ prefixo: '/girassol-backup-offline', tela: '📍 Mapeamento de Estoque', empresa: 'Girassol' });
  const js = pagina.slice(pagina.indexOf('<script>') + 8, pagina.lastIndexOf('</script>'));
  const montar = (resp) => {
    const els = {}, armaz = Object.assign({}, resp.guardado || {}), pedidos = [];
    const el = (id) => els[id] || (els[id] = { id, value: '', textContent: '', innerHTML: '', disabled: false, ouv: {}, focou: 0, sel: 0, type: id === 'senha' ? 'password' : '', title: '', attrs: {},
      addEventListener(t, f) { this.ouv[t] = f; }, focus() { this.focou++; }, select() { this.sel++; }, setAttribute(k, v) { this.attrs[k] = String(v); } });
    const ctx = { recarregou: 0 };
    const fetchF = (u, o) => { pedidos.push([u, o && o.method || 'GET', o && o.body]); const f = resp[u.replace('/girassol-backup-offline', '')];
      return f ? Promise.resolve(f(o)).then((d) => (d instanceof Error ? Promise.reject(d) : { json: async () => d })) : Promise.reject(new Error('sem rota')); };
    new Function('document', 'fetch', 'localStorage', 'location', js)({ getElementById: el }, fetchF,
      { getItem: (k) => (k in armaz ? armaz[k] : null), setItem: (k, v) => { armaz[k] = String(v); } }, { reload: () => { ctx.recarregou++; } });
    return { els, el, armaz, pedidos, ctx };
  };
  const folga = () => new Promise((ok) => setTimeout(ok, 5));
  let pg = montar({ '/operadores': () => ({ operadores: ['Diego', 'Lucas', 'Ygor'], login_ativo: true }), '/login': (o) => (JSON.parse(o.body).senha === '123' ? { ok: true, nome: 'Lucas' } : { ok: false, erro: 'nome ou senha inválidos' }), guardado: { gbkp_op: 'Lucas' } });
  await folga();
  assert.deepStrictEqual([pg.pedidos[0], pg.el('nome').value, pg.el('senha').focou], [['/girassol-backup-offline/operadores', 'GET', undefined], 'Lucas', 1], 'os nomes do checkout; o último deste aparelho já escolhido; o cursor na senha');
  assert.ok(pg.el('nome').innerHTML === '<option value="Diego">Diego</option><option value="Lucas">Lucas</option><option value="Ygor">Ygor</option>');
  pg.el('senha').value = 'errada';
  pg.el('f').ouv.submit({ preventDefault() {} }); await folga();
  assert.deepStrictEqual([pg.el('msg').textContent, pg.el('entrar').disabled, pg.el('senha').sel, pg.ctx.recarregou, pg.armaz.gbkp_logado], ['nome ou senha inválidos', false, 1, 0, undefined], 'senha errada: diz, e dá pra tentar de novo');
  pg.el('senha').value = '123';
  pg.el('f').ouv.submit({ preventDefault() {} }); await folga();
  assert.deepStrictEqual([pg.pedidos[pg.pedidos.length - 1], pg.ctx.recarregou, pg.armaz.gbkp_logado, pg.armaz.gbkp_op], [['/girassol-backup-offline/login', 'POST', '{"nome":"Lucas","senha":"123"}'], 1, '1', 'Lucas'], 'entrou: o painel do checkout fica sabendo, e a página abre a tela');
  /* 04/12 — o olho da senha ("Qdo digita a senha nao tem como ver nem aquele olho. Fica só *****"): dentro do campo, à
     direita, do tipo "button" (tocar nele não manda o formulário); com a senha à mostra o teclado não muda as letras */
  assert.ok(/<div class="cs"><input id="senha" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" required><button type="button" class="olho" id="olho" aria-label="Mostrar a senha" aria-pressed="false" title="Mostrar a senha"><svg [^>]*aria-hidden="true">(?:(?!<\/svg>)[\s\S])*<circle [^>]*\/><\/svg><\/button><\/div>/.test(pagina),
    'o olho dentro do campo, do tipo button, com o nome pra quem usa leitor de tela; o campo sem maiúscula nem corretor');
  { const css = pagina.slice(pagina.indexOf('<style>'), pagina.indexOf('</style>'));
    const regra = (sel) => { const m = new RegExp('(?:^|[}>])' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}').exec(css); return m ? m[1] : ''; };
    const ol = regra('.olho');
    assert.ok(/position:absolute/.test(ol) && /top:1px/.test(ol) && /right:1px/.test(ol) && /bottom:1px/.test(ol) && /width:46px/.test(ol) && /margin:0/.test(ol) && /background:transparent/.test(ol) && /-webkit-tap-highlight-color:transparent/.test(ol),
      'o olho por cima do campo, à direita, sem herdar o botão amarelo de largura inteira: ' + ol);
    assert.ok(/position:relative/.test(regra('.cs')) && /padding-right:50px/.test(regra('.cs input')), 'o texto da senha não passa por baixo do olho'); }
  pg = montar({ '/operadores': () => ({ operadores: ['Lucas'], login_ativo: true }) }); await folga();
  { const s = pg.el('senha'), b = pg.el('olho'), f0 = s.focou;
    b.ouv.click();
    assert.deepStrictEqual([s.type, b.attrs['aria-pressed'], b.attrs['aria-label'], b.title, /<path d="M4 4l16 16"\/><\/svg>$/.test(b.innerHTML), s.focou - f0], ['text', 'true', 'Esconder a senha', 'Esconder a senha', true, 1], 'tocou no olho: a senha aparece, o olho fica riscado, o cursor volta pro campo');
    b.ouv.click();
    assert.deepStrictEqual([s.type, b.attrs['aria-pressed'], b.attrs['aria-label'], b.title, /M4 4l16 16/.test(b.innerHTML), /<circle /.test(b.innerHTML), s.focou - f0], ['password', 'false', 'Mostrar a senha', 'Mostrar a senha', false, true, 2], 'tocou de novo: esconde, e o olho volta');
    assert.strictEqual(pg.pedidos.filter((p) => p[1] === 'POST').length, 0, 'tocar no olho não tenta entrar'); }
  pg = montar({ '/operadores': () => ({ operadores: [], login_ativo: false }) }); await folga();
  assert.deepStrictEqual([pg.el('msg').textContent, pg.el('entrar').disabled], ['Operadores não configurados — avise o admin', true]);
  pg = montar({ '/operadores': () => new Error('caiu') }); await folga();
  assert.strictEqual(pg.el('msg').textContent, 'Não consegui falar com o servidor — confira a internet e recarregue a página');
  pg = montar({ '/operadores': () => ({ operadores: ['Diego'], login_ativo: true }), '/login': () => new Error('caiu') }); await folga();
  pg.el('f').ouv.submit({ preventDefault() {} }); await folga();
  assert.deepStrictEqual([pg.el('msg').textContent, pg.el('entrar').disabled, pg.ctx.recarregou], ['Não consegui falar com o servidor — tente de novo', false, 0]);
  pg = montar({ '/operadores': () => ({ operadores: ['A"<b>'], login_ativo: true }), guardado: { gbkp_op: 'Outro' } }); await folga();
  assert.deepStrictEqual([pg.el('nome').innerHTML, pg.el('nome').value], ['<option value="A&quot;&lt;b&gt;">A&quot;&lt;b&gt;</option>', ''], 'o nome escapado; o guardado que não está na lista não é escolhido');

  /* ═══ E — as telas do galpão: a sessão que cai recarrega (e abre a tela de entrar) ═══ */
  for (const f of ['localizacao.html', 'enderecos.html', 'galpao-aprovar.html']) {
    const s = fs.readFileSync(path.join(raiz, 'lib/checkout/painel', f), 'utf8');
    const i = s.indexOf('async function api('), corpo = s.slice(i, s.indexOf('\n}\n', i));
    assert.ok(corpo.includes("  if (r.status === 401) { setTimeout(() => { if (typeof location !== 'undefined') location.reload(); }, 1500); throw new Error('a sessão caiu (ela cai todo dia à meia-noite) — abrindo a tela de entrar…'); }") &&
      !s.includes('entre de novo no checkout e volte aqui'), f);
  }

  console.log('✓ teste-sessao-meia-noite: a sessão cai à meia-noite de Brasília (ou nas 14 h, o que vier primeiro — o cookie de antes também), e o Mapeamento, os Endereços e o Aprovar abrem com a tela de entrar; a sessão que cai recarrega a tela');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
