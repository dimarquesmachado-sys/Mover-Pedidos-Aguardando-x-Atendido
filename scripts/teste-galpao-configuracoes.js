'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 09/12 — AS ⚙️ CONFIGURAÇÕES DO WMS, POR EMPRESA. O dono: "Deixa uma opção área de configurações. Pra ativar ou desativar o
   carrinho e caixas de picking". Prova, com as peças de produção (arquivos temporários):
     A  o arquivo (lib/galpao-configuracoes): sem arquivo, o padrão (o carrinho ligado — nada muda pra ninguém); ligar e desligar
        (quem e quando); o que não é configuração, o que não é ligado/desligado; o arquivo que não lê (nunca o padrão calado,
        e salvar não grava por cima); a gravação que falha (nada muda)
     B  as rotas (lib/checkout/rotas-galpao-configuracoes): só admin (sem sessão 401, estoquista 403), a tela, ler e salvar
     C  quem usa a chave — a separação (lib/checkout/rotas-galpao-separacao): desligado, a escolha do carrinho nem aparece e a
        lista não sai com ele (409, nada criado); sem carrinho, como sempre; a lista que já está com carrinho termina; o arquivo
        que não lê (500); religado, volta
     D  a tela rodando: a chave mostra o de agora, liga e desliga (e o erro não muda a chave); (12/12) ⚖️ os pesos: o andamento
        (o "sem dado" não vira número) e a planilha do Bling — os arquivos um por vez, o resultado de cada um, o erro de um não
        para os outros, a sessão que caiu, sem rede, o botão parado enquanto sobe, e o andamento de novo no fim
     E  a ligação de verdade (lib/checkout/rotas-operacao): cada empresa com as dela (a Girassol desligada não desliga a GOOD);
        a AMB (WMS desligado) responde "desligado"; o menu do WMS: só pro admin */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-config-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const GC = require('../lib/galpao-configuracoes');
const GE = require('../lib/galpao-estoque');
const CAR = require('../lib/galpao-carrinhos');
const RC = require('../lib/checkout/rotas-galpao-configuracoes');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 9, 12, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens });
const folga = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };

(async () => {
  /* ═══ A — o arquivo ═══ */
  const dirA = path.join(tmp, 'a'), arqA = GC.arquivo(dirA);
  assert.strictEqual(arqA, path.join(dirA, 'galpao-configuracoes.json'), 'o arquivo é o da pasta de cache da empresa');
  assert.deepStrictEqual(GC.ler(arqA), { ok: true, config: { carrinho: true, inventario_terminado: false }, mudou_em: null, mudou_por: null }, 'sem arquivo: o padrão — o carrinho ligado (como era)');
  assert.deepStrictEqual(GC.PADRAO, { carrinho: true, inventario_terminado: false }, 'o inventário: em andamento até o dono dizer');
  let r = GC.salvar(arqA, { carrinho: false }, 'diego', Date.UTC(2026, 11, 9, 13, 0, 0));
  assert.deepStrictEqual(r, { ok: true, config: { carrinho: false, inventario_terminado: false }, mudou_em: '2026-12-09T13:00:00.000Z', mudou_por: 'diego' });
  assert.deepStrictEqual(GC.ler(arqA), { ok: true, config: { carrinho: false, inventario_terminado: false }, mudou_em: '2026-12-09T13:00:00.000Z', mudou_por: 'diego' }, 'gravado');
  assert.deepStrictEqual(ok(GC.salvar(arqA, { carrinho: true }, 'ana', Date.UTC(2026, 11, 9, 14, 0, 0))).config, { carrinho: true, inventario_terminado: false }, 'religado');
  /* o que não é configuração, o que não é ligado/desligado, o vazio: 400, nada muda */
  for (const [m, erro] of [[{}, 'nada pra mudar'], [null, 'nada pra mudar'], [[true], 'nada pra mudar'], [{ trava: true }, 'configuração desconhecida: trava'],
    [{ carrinho: 'false' }, 'carrinho: só ligado ou desligado (true ou false)'], [{ carrinho: 0 }, 'carrinho: só ligado ou desligado (true ou false)'], [{ carrinho: false, trava: false }, 'configuração desconhecida: trava']]) {
    assert.deepStrictEqual(GC.salvar(arqA, m, 'x'), { ok: false, status: 400, erro }, JSON.stringify(m));
  }
  assert.deepStrictEqual(GC.ler(arqA).config, { carrinho: true, inventario_terminado: false }, 'nada mudou');
  /* (16/12) o fim do inventário: liga e desliga sem mexer no carrinho; só ligado ou desligado */
  assert.deepStrictEqual(ok(GC.salvar(arqA, { inventario_terminado: true }, 'diego', Date.UTC(2026, 11, 16, 23, 0, 0))).config, { carrinho: true, inventario_terminado: true });
  assert.deepStrictEqual(GC.salvar(arqA, { inventario_terminado: 'sim' }, 'x'), { ok: false, status: 400, erro: 'inventario_terminado: só ligado ou desligado (true ou false)' });
  assert.deepStrictEqual(ok(GC.salvar(arqA, { inventario_terminado: false }, 'diego')).config, { carrinho: true, inventario_terminado: false });
  /* o que falta no arquivo vale o padrão; o arquivo que não lê NUNCA vira o padrão — e salvar não grava por cima */
  fs.writeFileSync(arqA, JSON.stringify({ config: {}, mudou_em: 5 }));
  assert.deepStrictEqual(GC.ler(arqA), { ok: true, config: { carrinho: true, inventario_terminado: false }, mudou_em: null, mudou_por: null }, 'a chave que falta: o padrão');
  for (const txt of ['{x', 'null', '[]', '{"config":[]}', '{"config":"x"}', '{}', '{"config":{"carrinho":0}}', '{"config":{"carrinho":"false"}}', '{"config":{"inventario_terminado":1}}']) {
    fs.writeFileSync(arqA, txt);
    const l = GC.ler(arqA);
    assert.ok(!l.ok && /^o arquivo das ⚙️ Configurações está estragado/.test(l.erro), txt + ': ' + JSON.stringify(l));
    const s = GC.salvar(arqA, { carrinho: false }, 'x');
    assert.deepStrictEqual([s.ok, s.status, / — nada foi mudado$/.test(s.erro), fs.readFileSync(arqA, 'utf8')], [false, 500, true, txt], txt + ': salvar não grava por cima');
  }
  { const d = path.join(tmp, 'a-dir'), arqD = GC.arquivo(d); fs.mkdirSync(arqD, { recursive: true });   /* o "arquivo" é uma pasta: não lê */
    const l = GC.ler(arqD);
    assert.ok(!l.ok && /^não consegui ler as ⚙️ Configurações/.test(l.erro), JSON.stringify(l)); }
  /* a gravação que falha: nada muda (o temporário no caminho é uma pasta) */
  fs.writeFileSync(arqA, JSON.stringify({ config: { carrinho: true } }));
  fs.mkdirSync(arqA + '.tmp-' + process.pid);
  r = GC.salvar(arqA, { carrinho: false }, 'x');
  assert.deepStrictEqual([r.ok, r.status, /^não gravou as ⚙️ Configurações .* — nada foi mudado$/.test(r.erro), GC.ler(arqA).config], [false, 500, true, { carrinho: true, inventario_terminado: false }], JSON.stringify(r));
  fs.rmdirSync(arqA + '.tmp-' + process.pid);

  /* ═══ B — as rotas ═══ */
  assert.throws(() => RC.criar({ prefixo: '/g' }), /rotas-galpao-configuracoes: falta json/);
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
  const dirB = path.join(tmp, 'b');
  const hc = RC.criar({ prefixo: '/g', json, readBody: async (req) => { if (req.corpo === 'torto') throw new Error('json'); return req.corpo; }, validarSessao: (c) => c || null, marca, souAdmin: (n) => n === 'chefe', CACHE_DIR: dirB, agora });
  const chamar = async (method, rota, quem, corpo) => {
    const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { this.html = b; } };
    const atendeu = await hc({ headers: { cookie: quem }, corpo }, res, new URL('http://x/g' + rota), method);
    return Object.assign(res, { atendeu });
  };
  assert.strictEqual((await chamar('GET', '/galpao-configuracoes-x', 'chefe')).atendeu, false, 'outra rota: não é com ela');
  assert.strictEqual((await chamar('GET', '/separar', 'chefe')).atendeu, false);
  for (const rota of ['/galpao-configuracoes', '/galpao-configuracoes-ler', '/galpao-configuracoes-salvar']) {
    assert.deepStrictEqual([(await chamar('GET', rota, '')).st, (await chamar('GET', rota, 'lucas')).st, (await chamar('POST', rota, 'lucas', { carrinho: false })).corpo], [401, 403, { ok: false, erro: 'só admin' }], rota + ': sem sessão 401, quem não é admin 403');
  }
  assert.ok(!fs.existsSync(GC.arquivo(dirB)), 'o estoquista não mudou nada');
  let x = await chamar('GET', '/galpao-configuracoes-ler', 'chefe');
  assert.deepStrictEqual([x.st, x.corpo], [200, { ok: true, config: { carrinho: true, inventario_terminado: false }, mudou_em: null, mudou_por: null }]);
  x = await chamar('POST', '/galpao-configuracoes-salvar', 'chefe', { carrinho: false });
  assert.deepStrictEqual([x.st, x.corpo.config, x.corpo.mudou_por], [200, { carrinho: false, inventario_terminado: false }, 'chefe']);
  assert.deepStrictEqual(GC.ler(GC.arquivo(dirB)).config, { carrinho: false, inventario_terminado: false }, 'no arquivo da empresa');
  x = await chamar('POST', '/galpao-configuracoes-salvar', 'chefe', { carrinho: 'nao' });
  assert.deepStrictEqual([x.st, x.corpo], [400, { ok: false, erro: 'carrinho: só ligado ou desligado (true ou false)' }]);
  assert.deepStrictEqual([(await chamar('POST', '/galpao-configuracoes-salvar', 'chefe', 'torto')).st, (await chamar('GET', '/galpao-configuracoes-salvar', 'chefe')).st, (await chamar('POST', '/galpao-configuracoes-ler', 'chefe')).st], [400, 405, 405]);
  /* o arquivo que não lê: ler 500 (a tela diz), salvar 500 (nada gravado) */
  { const salvo = fs.readFileSync(GC.arquivo(dirB), 'utf8'); fs.writeFileSync(GC.arquivo(dirB), '{x');
    x = await chamar('GET', '/galpao-configuracoes-ler', 'chefe');
    assert.deepStrictEqual([x.st, x.corpo.ok, /estragado/.test(x.corpo.erro)], [500, false, true]);
    x = await chamar('POST', '/galpao-configuracoes-salvar', 'chefe', { carrinho: true });
    assert.deepStrictEqual([x.st, x.corpo.ok, fs.readFileSync(GC.arquivo(dirB), 'utf8')], [500, false, '{x']);
    fs.writeFileSync(GC.arquivo(dirB), salvo); }
  /* a tela: a marca, o título, o menu do WMS com ela acesa */
  x = await chamar('GET', '/galpao-configuracoes', 'chefe');
  assert.ok(x.st === 200 && x.h['Cache-Control'] === 'no-store' && x.html.includes('<h1>⚙️ Configurações</h1>') && x.html.includes("const MOD = '" + marca.PREFIXO + "';") && !/\{\{[A-Z_]+\}\}/.test(x.html) &&
    x.html.includes('<span aria-current="page">⚙️ Configurações</span>') && x.html.includes('data-acao="sair"') && x.html.includes('Valem só pra ' + marca.NOME + '.') && x.html.includes('id="swCarrinho"'), 'a tela');
  const telaHtml = x.html;
  /* (12/12) a escolha dos arquivos deixa pegar o .csv (o dono: "Pq nao ta deixando eu subir os csv?") — e o .xls, vários de uma vez */
  { const inp = /<input [^>]*id="arqPlanilha"[^>]*>/.exec(telaHtml), acc = inp && /accept="([^"]*)"/.exec(inp[0]);
    assert.ok(acc && / multiple[ >]/.test(inp[0]), 'o seletor dos arquivos');
    assert.deepStrictEqual(['.xls', '.csv', 'text/csv'].map((t) => acc[1].split(',').includes(t)), [true, true, true], 'aceita o .xls e o .csv: ' + acc[1]);
    assert.ok(telaHtml.includes('a exportação de produtos (CSV até 50 MB ou XLS até 16 MB por arquivo, campos Padrão)'), 'a tela diz que o CSV vale, e os tetos'); }

  /* ═══ C — quem usa a chave: a separação ═══ */
  ok(CAR.salvar({ numero: 1, caixas: 2, nome: 'azul', quem: 'diego' }));
  const dirC = path.join(tmp, 'c');
  let pedidosHoje = [ped('301', [{ sku: 'P1', qtd: 1 }]), ped('302', [{ sku: 'P1', qtd: 1 }])];
  const hs = RS.criar({ prefixo: '/g', json, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: dirC, empresaId: 'girassol',
    montarSeparacaoPorPedido: () => ({ ok: true, pedidos: pedidosHoje }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }),
    erroDaPlanta: () => null, ehDefeito: () => false, agora, vizinha: () => null });
  const pedir = async (method, rota, corpo) => { const res = {}; await hs({ headers: { cookie: 'ana' }, corpo }, res, new URL('http://x/g' + rota), method); return res; };
  ok(GE.criar({ arquivo: path.join(dirC, 'galpao-estoque.json') }).definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 20, quem: 'conta', agora: agora() }));
  /* sem arquivo: ligado, como era */
  x = await pedir('GET', '/separar-carrinhos');
  assert.deepStrictEqual([x.st, x.corpo], [200, { ok: true, carrinhos: [{ numero: 1, caixas: 2, nome: 'azul', em_uso: null }] }], 'sem as configurações: o carrinho, como era');
  /* uma lista com o carrinho, aberta — e aí o admin desliga */
  x = await pedir('POST', '/separar-criar', { carrinho: 1 });
  assert.deepStrictEqual([x.st, x.corpo.lista.carrinho], [200, { numero: 1, caixas: 2 }]);
  const LC = x.corpo.lista;
  ok(GC.salvar(GC.arquivo(dirC), { carrinho: false }, 'diego'));
  x = await pedir('GET', '/separar-carrinhos');
  assert.deepStrictEqual([x.st, x.corpo], [200, { ok: true, desligado: true, carrinhos: [] }], 'desligado: a escolha nem aparece');
  pedidosHoje = [ped('303', [{ sku: 'P1', qtd: 1 }])];
  const antes = fs.readFileSync(path.join(dirC, 'galpao-separacao.json'), 'utf8');
  x = await pedir('POST', '/separar-criar', { carrinho: 1 });
  assert.deepStrictEqual([x.st, x.corpo, fs.readFileSync(path.join(dirC, 'galpao-separacao.json'), 'utf8') === antes],
    [409, { ok: false, desligado: true, erro: 'o 🛒 carrinho de picking está desligado nas ⚙️ Configurações do WMS — crie a lista sem carrinho' }, true], 'a lista não sai com ele (nada criado)');
  x = await pedir('POST', '/separar-criar', {});
  assert.deepStrictEqual([x.st, x.corpo.lista.carrinho || null, x.corpo.lista.pedidos.map((p) => p.id + (p.caixa ? ':' + p.caixa : ''))], [200, null, ['303']], 'sem carrinho: como sempre');
  /* a lista que já está com o carrinho termina como está: pega, põe na caixa, fecha */
  { const est = GE.criar({ arquivo: path.join(dirC, 'galpao-estoque.json') });   /* (o bipe pela peça: o endereço não é o desta prova) */
    ok(require('../lib/galpao-separacao').criar({ arquivo: path.join(dirC, 'galpao-separacao.json'), estoque: est, ehDefeito: () => false })
      .bipar({ id: LC.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 2, envio: 'bip-cfg-0001', quem: 'ana', agora: agora() })); }
  for (const [cx, env] of [['CAR-1-01', 'col-cfg-0001'], ['CAR-1-02', 'col-cfg-0002']]) {
    x = await pedir('POST', '/separar-colocar', { id: LC.id, sku: 'P1', caixa: cx, envio: env });
    assert.strictEqual(x.st, 200, JSON.stringify(x.corpo));
  }
  assert.strictEqual(x.corpo.lista.estado, 'concluida', 'a lista com carrinho de antes do desligar fechou');
  /* o arquivo que não lê: os carrinhos 500 (nunca "desligado" nem "ligado" no escuro); criar com ele 500; sem ele, segue */
  fs.writeFileSync(GC.arquivo(dirC), '{x');
  x = await pedir('GET', '/separar-carrinhos');
  assert.deepStrictEqual([x.st, x.corpo.ok, /estragado/.test(x.corpo.erro)], [500, false, true]);
  pedidosHoje = [ped('304', [{ sku: 'P1', qtd: 1 }])];
  x = await pedir('POST', '/separar-criar', { carrinho: 1 });
  assert.deepStrictEqual([x.st, / — nada foi criado$/.test(x.corpo.erro)], [500, true], JSON.stringify(x.corpo));
  x = await pedir('POST', '/separar-criar', {});
  assert.deepStrictEqual([x.st, x.corpo.lista.pedidos.map((p) => p.id)], [200, ['304']], 'sem carrinho, a lista sai mesmo com o arquivo estragado');
  /* religado: volta */
  fs.unlinkSync(GC.arquivo(dirC)); ok(GC.salvar(GC.arquivo(dirC), { carrinho: true }, 'diego'));
  x = await pedir('GET', '/separar-carrinhos');
  assert.deepStrictEqual([x.st, x.corpo.carrinhos.map((c) => c.numero)], [200, [1]], 'religado');

  /* ═══ D — a tela rodando ═══ */
  { const script = telaHtml.slice(telaHtml.lastIndexOf('<script>') + 8, telaHtml.lastIndexOf('</script>'));
    const els = {}, pedidos = [];
    const chave = (id, ch) => ({ id, atr: {}, disabled: true, dataset: { chave: ch }, txt: { textContent: '' },
      setAttribute(k, v) { this.atr[k] = String(v); }, querySelector(s) { assert.strictEqual(s, '.txt'); return this.txt; } });
    const sw = chave('swCarrinho', 'carrinho'), swI = chave('swInventario', 'inventario_terminado');
    els.swCarrinho = sw; els.swInventario = swI;
    /* (como no navegador: trocar o textContent tira os filhos) */
    const no = (extra) => Object.defineProperty(Object.assign({ _t: '', className: '', disabled: false, filhos: [], ouv: {}, cliques: 0,
      addEventListener(tp, f) { this.ouv[tp] = f; }, appendChild(c) { this.filhos.push(c); }, click() { this.cliques++; },
      querySelectorAll(s) { assert.strictEqual(s, 'button'); const r = [], anda = (l) => l.forEach((c) => { if (c.tag === 'button') r.push(c); anda(c.filhos || []); }); anda(this.filhos); return r; } }, extra),
      'textContent', { get() { return this._t; }, set(v) { this._t = v; this.filhos.length = 0; }, enumerable: true });
    const el = (id) => els[id] || (els[id] = no({ id }));
    const ESTADO = { ok: true, rodando: false, contados: 1234, com_peso: 1200, sem_peso: 20, nao_achados: 0, sem_id: 3, a_ler: 11, alterados_em: '2026-12-12', ultima: { em: '2026-12-12T06:40:00.000Z' }, planilha: { em: '2026-12-12T13:50:00.000Z', quem: 'Diego' } };
    const PESOS = '/galpao-pesos';
    let ouvClique = null, respostaPesos = () => ESTADO, resposta = () => ({ ok: true, config: { carrinho: true, inventario_terminado: false }, mudou_em: null, mudou_por: null });   /* (o padrão: o inventário em andamento) */
    /* (a trava da tela: `vivas` são as que seguram a tela; escondida, o navegador solta todas — como o de verdade) */
    const vis = [], tela = { pedidas: [], soltas: 0, vivas: [], espera: null };
    const mostrar = (estado) => { caixa.document.visibilityState = estado; if (estado === 'hidden') tela.vivas.length = 0; vis.slice().forEach((f) => f()); };
    const caixa = { document: { getElementById: el, createElement: (tag) => no({ tag }), addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; else if (tp === 'visibilitychange') vis.push(f); }, removeEventListener: (tp, f) => { const i = vis.indexOf(f); if (i >= 0) vis.splice(i, 1); }, visibilityState: 'visible' },
      navigator: { wakeLock: { request: async (t) => {
        tela.pedidas.push(t); if (tela.espera) await tela.espera;
        const s = { release() { tela.soltas++; const i = tela.vivas.indexOf(s); if (i >= 0) tela.vivas.splice(i, 1); } }; tela.vivas.push(s); return s; } } }, location: { reload() {} }, localStorage: { removeItem() {} }, setTimeout, console, JSON, Date, String, Array, Object, Error, Number,
      fetch: async (u, op) => {
        pedidos.push([u, op && typeof op.body === 'string' ? JSON.parse(op.body) : (op && op.body) || null]);
        const c = u.startsWith(marca.PREFIXO + PESOS) ? await respostaPesos(u, op) : resposta(u, op);
        if (c instanceof Error) throw c;
        return { ok: c.ok !== false && !c._st, status: c._st || 200, json: async () => c };
      } };
    vm.createContext(caixa); vm.runInContext(script, caixa);
    await folga();
    assert.deepStrictEqual([pedidos.map((p) => p[0]), sw.atr['aria-checked'], sw.txt.textContent, sw.disabled, /^Ligado: na 📦 Separar pela posição/.test(el('efeitoCarrinho').textContent), el('quem').textContent],
      [[marca.PREFIXO + '/galpao-configuracoes-ler', marca.PREFIXO + PESOS], 'true', 'Ligado', false, true, ''], 'carregou: ligado (e o andamento dos pesos)');
    assert.deepStrictEqual([swI.atr['aria-checked'], swI.txt.textContent, swI.disabled, /^Desligado: o inventário ainda anda — a 🏠 casa sugerida só usa as posições onde o produto já está/.test(el('efeitoInventario').textContent)],
      ['false', 'Desligado', false, true], '(16/12) o inventário: em andamento');
    assert.strictEqual(el('pesosEstado').textContent, '1.234 produtos contados no galpão · 1.200 com peso · 20 sem peso no Bling · 11 a ler do Bling · 3 sem o id do Bling na contagem\nÚltima leitura do Bling: 12/12, 03:40 · Última planilha: 12/12, 10:50 (Diego)', 'o andamento dos pesos');
    pedidos.splice(1, 1);   /* (a conta da chave, abaixo, segue a partir do ler) */
    const clicar = () => ouvClique({ target: { closest: () => sw } });
    resposta = (u, op) => ({ ok: true, config: { carrinho: false, inventario_terminado: false }, mudou_em: '2026-12-09T13:05:00.000Z', mudou_por: 'Diego' });
    clicar(); await folga();
    assert.deepStrictEqual([pedidos[1], sw.atr['aria-checked'], sw.txt.textContent, el('msg').textContent, el('quem').textContent, /^Desligado: a lista sai sem carrinho/.test(el('efeitoCarrinho').textContent)],
      [[marca.PREFIXO + '/galpao-configuracoes-salvar', { carrinho: false }], 'false', 'Desligado', '✓ Desligado', 'Mudou por Diego em 09/12, 10:05', true], 'desligou');
    /* o erro: a chave fica como estava */
    resposta = () => ({ _st: 500, ok: false, erro: 'não gravou as ⚙️ Configurações (disco) — nada foi mudado' });
    clicar(); await folga();
    assert.deepStrictEqual([pedidos[2][1], sw.atr['aria-checked'], sw.txt.textContent, el('msg').textContent, el('msg').className, sw.disabled],
      [{ carrinho: true }, 'false', 'Desligado', 'Não mudou: não gravou as ⚙️ Configurações (disco) — nada foi mudado', 'msg erro', false], 'não mudou');
    /* (16/12) a chave do inventário: manda só ela, e o carrinho fica como estava */
    resposta = () => ({ ok: true, config: { carrinho: false, inventario_terminado: true }, mudou_em: '2026-12-16T23:00:00.000Z', mudou_por: 'Diego' });
    ouvClique({ target: { closest: () => swI } }); await folga();
    assert.deepStrictEqual([pedidos[pedidos.length - 1], swI.atr['aria-checked'], swI.txt.textContent, sw.atr['aria-checked'], el('msg').textContent, /^Ligado: o inventário terminou/.test(el('efeitoInventario').textContent)],
      [[marca.PREFIXO + '/galpao-configuracoes-salvar', { inventario_terminado: true }], 'true', 'Ligado', 'false', '✓ Ligado', true], 'o inventário terminado');
    /* a tela que não carregou: a chave parada (não liga nem desliga no escuro) */
    resposta = () => ({ _st: 500, ok: false, erro: 'o arquivo das ⚙️ Configurações está estragado (x)' });
    vm.runInContext('carregar()', caixa); await folga();
    const n = pedidos.length;
    clicar(); await folga();
    assert.deepStrictEqual([sw.disabled, sw.txt.textContent, el('msg').textContent, pedidos.length - n, swI.disabled, swI.txt.textContent, el('efeitoInventario').textContent], [true, '…', 'Não carregou: o arquivo das ⚙️ Configurações está estragado (x)', 0, true, '…', ''], 'sem ler, as chaves ficam paradas');
    vm.runInContext("trocar('carrinho')", caixa); await folga();
    assert.strictEqual(pedidos.length - n, 0, 'nem chamada direto: sem ler, não manda nada');
    /* ⚖️ (12/12) o andamento que não carregou diz; o que não tem leitura nem planilha ainda não inventa hora */
    respostaPesos = () => ({ _st: 500, ok: false, erro: 'não consegui ler os pesos guardados' });
    vm.runInContext('carregarPesos()', caixa); await folga();
    assert.strictEqual(el('pesosEstado').textContent, 'Não carregou: não consegui ler os pesos guardados');
    respostaPesos = () => ({ ok: true, rodando: true, contados: 0, com_peso: 0, sem_peso: 0, a_ler: 0, ultima: null, planilha: null });
    vm.runInContext('carregarPesos()', caixa); await folga();
    assert.strictEqual(el('pesosEstado').textContent, '0 produtos contados no galpão · 0 com peso\nlendo do Bling agora…');
    /* (12/12) a tabela do Bling guardada (o dono: "Nao limite a tabela"): quantos produtos e colunas; a que não lê diz */
    respostaPesos = () => ({ ok: true, rodando: false, contados: 2, com_peso: 2, sem_peso: 0, a_ler: 0, ultima: null, planilha: null, tabela: { produtos: 8019, colunas: 55, planilha: null } });
    vm.runInContext('carregarPesos()', caixa); await folga();
    assert.strictEqual(el('pesosEstado').textContent, '2 produtos contados no galpão · 2 com peso\n📚 Tabela do Bling: 8.019 produtos · 55 colunas', 'a tabela guardada');
    respostaPesos = () => ({ ok: true, rodando: false, contados: 2, com_peso: 2, sem_peso: 0, a_ler: 0, ultima: null, planilha: null, tabela: { produtos: 0, colunas: 0, planilha: null } });
    vm.runInContext('carregarPesos()', caixa); await folga();
    assert.strictEqual(el('pesosEstado').textContent, '2 produtos contados no galpão · 2 com peso', 'a tabela vazia: nada a dizer');
    respostaPesos = () => ({ ok: true, rodando: false, contados: 2, com_peso: 2, sem_peso: 0, a_ler: 0, ultima: null, planilha: null, tabela_erro: 'não consegui ler a tabela guardada' });
    vm.runInContext('carregarPesos()', caixa); await folga();
    assert.strictEqual(el('pesosEstado').textContent, '2 produtos contados no galpão · 2 com peso\n⚠️ Tabela do Bling: não consegui ler a tabela guardada', 'a tabela que não lê');
    /* o botão abre a escolha dos arquivos */
    const btP = el('btPlanilha'); btP.dataset = { acao: 'planilha' };
    ouvClique({ target: { closest: () => btP } });
    assert.strictEqual(el('arqPlanilha').cliques, 1, 'o 📄 abre a escolha');
    /* os arquivos, UM POR VEZ: o 1º grava, o 2º não é planilha, o 3º sem rede, o 4º a sessão caiu — o erro de um não para os outros */
    const F = (name, lastModified) => ({ name, lastModified });
    const arqs = [F('produtos_2026-12-12-10-29-06.xls', 1797081000000), F('outra coisa.csv', 5), F('produtos_2026-12-12-10-29-18.xls', 7), F('produtos_2026-12-12-10-29-29.xls', 8), F('produtos_2026-12-12-10-29-41.xls', 9)];
    let emVoo = 0, maxVoo = 0, botaoDurante = null;
    const SAIDAS = [{ ok: true, gravados: 1000, sem_peso: 1, mais_novos: 2, sem_id: 0, contados: 1234, contados_na_planilha: 300 }, { _st: 400, ok: false, erro: 'não é uma planilha .xls (o arquivo não começa como uma)' }, new Error('Failed to fetch'), { _st: 401, ok: false, erro: 'precisa estar logado' }, { ok: true, gravados: 19, sem_peso: 0, mais_novos: 0, sem_id: 0, contados: 1234, contados_na_planilha: 0 }];
    let iS = 0;
    respostaPesos = async (u, op) => {
      if (!(op && op.method === 'POST')) return ESTADO;
      emVoo++; maxVoo = Math.max(maxVoo, emVoo); botaoDurante = btP.disabled;
      await folga(); emVoo--;
      return SAIDAS[iS++];
    };
    const ini = pedidos.length, inp = el('arqPlanilha'), lista = arqs.slice();
    const alvo = { files: lista, value: 'C:\\fakepath\\x' };
    inp.ouv.change({ target: alvo });
    assert.strictEqual(alvo.value, '', 'a escolha zera (o mesmo arquivo de novo sobe de novo)');
    vm.runInContext('subirPlanilhas([{ name: "outra vez.xls", lastModified: 1 }])', caixa);   /* (o 2º pedido no meio: espera) */
    for (let i = 0; i < 12; i++) await folga();
    const env = pedidos.slice(ini).filter((p) => p[0].includes('-planilha'));
    assert.deepStrictEqual(env.map((p) => [p[0], p[1] && p[1].name]), [
      [marca.PREFIXO + '/galpao-pesos-planilha?nome=produtos_2026-12-12-10-29-06.xls&quando=1797081000000', 'produtos_2026-12-12-10-29-06.xls'],
      [marca.PREFIXO + '/galpao-pesos-planilha?nome=outra%20coisa.csv&quando=5', 'outra coisa.csv'],
      [marca.PREFIXO + '/galpao-pesos-planilha?nome=produtos_2026-12-12-10-29-18.xls&quando=7', 'produtos_2026-12-12-10-29-18.xls'],
      [marca.PREFIXO + '/galpao-pesos-planilha?nome=produtos_2026-12-12-10-29-29.xls&quando=8', 'produtos_2026-12-12-10-29-29.xls'],
      [marca.PREFIXO + '/galpao-pesos-planilha?nome=produtos_2026-12-12-10-29-41.xls&quando=9', 'produtos_2026-12-12-10-29-41.xls']], 'cada arquivo, o nome e a hora dele, o próprio arquivo no corpo (o do meio da subida não entrou)');
    assert.deepStrictEqual([maxVoo, botaoDurante, btP.disabled], [1, true, false], 'um por vez; o botão parado enquanto sobe');
    assert.deepStrictEqual(el('pesosRes').filhos.map((f) => [f.className, f.textContent]), [
      ['msg ok', '✓ produtos_2026-12-12-10-29-06.xls: 1.000 produtos gravados (1 sem peso no Bling) · 2 já tinham peso mais novo · 300 dos contados no galpão'],
      ['msg erro', '✗ outra coisa.csv: não é uma planilha .xls (o arquivo não começa como uma)'],
      ['msg erro', '✗ produtos_2026-12-12-10-29-18.xls: sem resposta do servidor (a internet caiu?) — tente de novo'],
      ['msg erro', '✗ produtos_2026-12-12-10-29-29.xls: a sessão caiu (ela cai todo dia à meia-noite) — abrindo a tela de entrar…'],
      ['msg ok', '✓ produtos_2026-12-12-10-29-41.xls: 19 produtos gravados'],
      ['msg erro', '⏸ 1 arquivo não subiu porque a conexão caiu ']], 'o resultado de cada um (sem nenhum dos contados: não diz "0"); no fim, o que caiu pela conexão');
    assert.deepStrictEqual([tela.pedidas, tela.soltas], [['screen'], 1], '12/12: a tela acesa enquanto sobe, e solta no fim');
    /* (12/12) o "Tentar de novo": só o que caiu pela conexão, e as linhas de antes ficam */
    { const ult = el('pesosRes').filhos[el('pesosRes').filhos.length - 1];
      assert.deepStrictEqual(ult.filhos.map((b) => [b.className, b.textContent, b.type]), [['bt-sec', 'Tentar de novo', 'button']]);
      respostaPesos = async (u, op) => (op && op.method === 'POST' ? { ok: true, gravados: 7, sem_peso: 0 } : ESTADO);
      const ini4 = pedidos.length;
      ult.filhos[0].ouv.click();
      for (let i = 0; i < 8; i++) await folga();
      assert.deepStrictEqual(pedidos.slice(ini4).filter((x) => x[0].includes('-planilha')).map((x) => x[1] && x[1].name), ['produtos_2026-12-12-10-29-18.xls'], 'só o que caiu');
      const linhas = el('pesosRes').filhos.map((f) => f.textContent);
      assert.deepStrictEqual([linhas.length, linhas[0].slice(0, 35), linhas[5], linhas[6]], [7, '✓ produtos_2026-12-12-10-29-06.xls:', '', '✓ produtos_2026-12-12-10-29-18.xls: 7 produtos gravados'], 'as linhas de antes ficam; a do ⏸ se apaga; a nova no fim'); }
    /* (12/12) A TELA ESCONDIDA (o dono: "nao faz sentido interromper o upload só pq fui ver outra coisa no celular"): o próximo não sai
       com ela escondida — espera ela voltar; o que caiu porque ela se escondeu no meio sobe de novo sozinho na volta */
    { const envios = [], travas = [], p0 = tela.pedidas.length;
      let derruba = true;
      respostaPesos = async (u, op) => {
        if (!(op && op.method === 'POST')) return ESTADO;
        envios.push(op.body.name); travas.push(tela.vivas.length);
        if (derruba) { derruba = false; mostrar('hidden'); return new Error('Failed to fetch'); }   /* (a pessoa saiu da tela no meio da 1ª) */
        return { ok: true, gravados: 3, sem_peso: 0 };
      };
      vm.runInContext('subirPlanilhas([{ name: "a.csv", lastModified: 1 }, { name: "b.csv", lastModified: 2 }])', caixa);
      for (let i = 0; i < 8; i++) await folga();
      assert.deepStrictEqual([envios, el('pesosRes').filhos.map((f) => f.textContent), tela.vivas.length], [['a.csv'], ['a.csv: esperando — continua quando você voltar pra esta tela'], 0], 'escondida: nada sai, a linha diz (e o celular soltou a tela)');
      mostrar('visible');
      for (let i = 0; i < 12; i++) await folga();
      assert.deepStrictEqual([envios, el('pesosRes').filhos.map((f) => f.textContent)], [['a.csv', 'a.csv', 'b.csv'], ['✓ a.csv: 3 produtos gravados', '✓ b.csv: 3 produtos gravados']],
        'na volta: o que caiu sobe de novo e o resto segue — sem escolher de novo, sem "Tentar de novo"');
      /* (Codex, 12/12) a trava que o celular soltou ao esconder: na volta, pedida de novo — a que sobe depois sobe com a tela acesa; no fim, solta */
      assert.deepStrictEqual([tela.pedidas.length - p0, travas[2], tela.vivas.length], [2, 1, 0], 'na volta, a tela acesa de novo; no fim, solta');
      /* sem subida, esconder e voltar não pede nada */
      mostrar('hidden'); mostrar('visible'); await folga();
      assert.strictEqual(tela.pedidas.length - p0, 2, 'parada: a volta não pede a tela acesa');
      /* escondida ANTES do próximo: espera, sem mandar */
      envios.length = 0;
      respostaPesos = async (u, op) => { if (!(op && op.method === 'POST')) return ESTADO; envios.push(op.body.name); if (op.body.name === 'c.csv') mostrar('hidden'); return { ok: true, gravados: 1, sem_peso: 0 }; };
      vm.runInContext('subirPlanilhas([{ name: "c.csv", lastModified: 1 }, { name: "d.csv", lastModified: 2 }])', caixa);
      for (let i = 0; i < 8; i++) await folga();
      assert.deepStrictEqual(envios, ['c.csv'], 'o próximo espera a tela voltar');
      let deixa = null; tela.espera = new Promise((ok) => { deixa = ok; });   /* (a trava pedida na volta só chega depois do fim) */
      mostrar('visible');
      for (let i = 0; i < 8; i++) await folga();
      assert.deepStrictEqual([envios, vis.length], [['c.csv', 'd.csv'], 2], 'na volta, segue (e quem esperou deixa de ouvir: ficam as duas da tela)');
      tela.espera = null; deixa(); await folga();
      assert.strictEqual(tela.vivas.length, 0, 'a trava que chegou depois do fim é solta na hora'); }
    assert.deepStrictEqual([pedidos[pedidos.length - 1][0], el('pesosEstado').textContent.split('\n')[0]], [marca.PREFIXO + PESOS, '1.234 produtos contados no galpão · 1.200 com peso · 20 sem peso no Bling · 11 a ler do Bling · 3 sem o id do Bling na contagem'], 'no fim, o andamento de novo');
    /* (12/12) a que só PARECE de outra empresa (o dono subiu a da Girassol na tela da GOOD): o aviso com o "Subir mesmo assim" — que
       manda o mesmo arquivo de novo, forçado; e o que a planilha diz dos contados (os que não estão nela e os de outro ID, com exemplos) */
    const SAI2 = [{ _st: 409, ok: false, confirmar: true, erro: 'nenhum dos 264 produtos contados aqui está nesta planilha de 8019 produtos — parece ser de outra empresa (nada foi gravado)' },
      { ok: true, gravados: 8019, sem_peso: 1, mais_novos: 0, sem_id: 0, contados: 264, contados_na_planilha: 0, contados_fora: 158, exemplos_fora: ['A1', 'B2', 'C3'], contados_outro_id: 2, exemplos_outro_id: ['D4', 'E5'] }];
    let i2 = 0;
    respostaPesos = async (u, op) => (op && op.method === 'POST' ? SAI2[i2++] : ESTADO);
    const ini2 = pedidos.length, nAntes = 0;   /* (cada subida começa a lista de novo) */
    vm.runInContext('subirPlanilhas([{ name: "produtos_2026-12-12-10-28-49 (todos).xls", lastModified: 3 }])', caixa);
    for (let i = 0; i < 6; i++) await folga();
    const li2 = el('pesosRes').filhos[nAntes];
    assert.deepStrictEqual([li2.className, li2.textContent, li2.filhos.map((b) => [b.className, b.textContent, b.type])],
      ['msg erro', '⚠️ produtos_2026-12-12-10-28-49 (todos).xls: nenhum dos 264 produtos contados aqui está nesta planilha de 8019 produtos — parece ser de outra empresa (nada foi gravado) ', [['bt-sec', 'Subir mesmo assim', 'button']]], 'parece de outra: o aviso e o botão');
    li2.filhos[0].ouv.click();
    for (let i = 0; i < 6; i++) await folga();
    const base2 = marca.PREFIXO + '/galpao-pesos-planilha?nome=produtos_2026-12-12-10-28-49%20(todos).xls&quando=3';
    assert.deepStrictEqual(pedidos.slice(ini2).filter((p) => p[0].includes('-planilha')).map((p) => p[0]), [base2, base2 + '&forcar=1'], 'subir mesmo assim: o mesmo arquivo, forçado');
    assert.deepStrictEqual([li2.className, li2.textContent, el('pesosRes').filhos.length - nAntes],
      ['msg ok', '✓ produtos_2026-12-12-10-28-49 (todos).xls: 8.019 produtos gravados (1 sem peso no Bling) · 158 dos contados não estão nela (A1, B2, C3…) · 2 contados com outro ID no Bling (D4, E5)', 1], 'na mesma linha: o resultado, com o que ela diz dos contados');
    /* (Codex, 12/12) o botão de uma linha no meio de outra subida: parado — o "Tentar de novo" clicado enquanto o "Subir mesmo
       assim" sobe não se apaga nem some, e nada sai; no fim, solto, ele sobe o que caiu */
    { const envios = [];
      let solta = null, confDurante = null;
      respostaPesos = async (u, op) => {
        if (!(op && op.method === 'POST')) return ESTADO;
        const nome = op.body.name, forc = u.includes('&forcar=1'); envios.push(nome + (forc ? '!' : ''));
        if (nome === 'x.csv' && !forc) return { _st: 409, ok: false, confirmar: true, erro: 'parece de outra' };
        if (nome === 'y.csv' && envios.length === 2) { confDurante = el('pesosRes').filhos[0].filhos[0].disabled; return new Error('Failed to fetch'); }
        if (forc) await new Promise((ok) => { solta = ok; });
        return { ok: true, gravados: nome === 'x.csv' ? 4 : 2, sem_peso: 0 };
      };
      vm.runInContext('subirPlanilhas([{ name: "x.csv", lastModified: 1 }, { name: "y.csv", lastModified: 2 }])', caixa);
      for (let i = 0; i < 10; i++) await folga();
      const [lx, , lp] = el('pesosRes').filhos, conf = lx.filhos[0], tenta = lp.filhos[0];
      assert.deepStrictEqual([confDurante, conf.textContent, conf.disabled, tenta.textContent, tenta.disabled], [true, 'Subir mesmo assim', false, 'Tentar de novo', false], 'o botão de uma linha parado enquanto a subida anda; solto no fim');
      const p1 = tela.pedidas.length;
      conf.ouv.click(); for (let i = 0; i < 4; i++) await folga();
      assert.deepStrictEqual([tenta.disabled, el('btPlanilha').disabled, tela.pedidas.length - p1, tela.vivas.length], [true, true, 1, 1], 'subindo o forçado: o Tentar de novo parado, a tela acesa');
      tenta.ouv.click(); for (let i = 0; i < 4; i++) await folga();
      assert.deepStrictEqual([lp.textContent, lp.filhos.length, envios], ['⏸ 1 arquivo não subiu porque a conexão caiu ', 1, ['x.csv', 'y.csv', 'x.csv!']], 'o Tentar de novo no meio de outra subida: fica, e nada sai');
      mostrar('visible'); await folga();   /* (uma volta a mais: a trava de antes é solta, fica uma só) */
      assert.strictEqual(tela.vivas.length, 1, 'a trava trocada: fica uma só');
      solta(); for (let i = 0; i < 6; i++) await folga();
      assert.deepStrictEqual([lx.textContent, tenta.disabled, el('btPlanilha').disabled, tela.vivas.length], ['✓ x.csv: 4 produtos gravados', false, false, 0], 'o forçado subiu; o Tentar de novo solto; a tela solta');
      tenta.ouv.click(); for (let i = 0; i < 8; i++) await folga();
      assert.deepStrictEqual([envios.slice(3), el('pesosRes').filhos[3].textContent], [['y.csv'], '✓ y.csv: 2 produtos gravados'], 'e o Tentar de novo sobe o que caiu');
      /* o "Subir mesmo assim" espera a tela como os outros (o que caiu porque ela se escondeu sobe de novo, forçado); o que cai com
         a tela aberta ganha o "Tentar de novo" (forçado também) */
      envios.length = 0;
      let vez = 0;
      respostaPesos = async (u, op) => {
        if (!(op && op.method === 'POST')) return ESTADO;
        const forc = u.includes('&forcar=1'); envios.push(op.body.name + (forc ? '!' : ''));
        if (!forc) return { _st: 409, ok: false, confirmar: true, erro: 'parece de outra' };
        vez++;
        if (vez === 1) { mostrar('hidden'); return new Error('Failed to fetch'); }
        if (vez === 3) return new Error('Failed to fetch');
        return { ok: true, gravados: 5, sem_peso: 0 };
      };
      vm.runInContext('subirPlanilhas([{ name: "z.csv", lastModified: 1 }])', caixa);
      for (let i = 0; i < 6; i++) await folga();
      const lz = el('pesosRes').filhos[0];
      lz.filhos[0].ouv.click(); for (let i = 0; i < 6; i++) await folga();
      assert.deepStrictEqual([envios, lz.textContent], [['z.csv', 'z.csv!'], 'z.csv: esperando — continua quando você voltar pra esta tela'], 'o forçado com a tela escondida: espera');
      mostrar('visible'); for (let i = 0; i < 8; i++) await folga();
      assert.deepStrictEqual([envios, lz.textContent], [['z.csv', 'z.csv!', 'z.csv!'], '✓ z.csv: 5 produtos gravados'], 'na volta, sobe de novo, forçado');
      vm.runInContext('subirPlanilhas([{ name: "z.csv", lastModified: 1 }])', caixa);
      for (let i = 0; i < 6; i++) await folga();
      const lz2 = el('pesosRes').filhos[0];
      lz2.filhos[0].ouv.click(); for (let i = 0; i < 6; i++) await folga();
      assert.deepStrictEqual([lz2.textContent, lz2.filhos.map((b) => [b.textContent, b.disabled])], ['✗ z.csv: sem resposta do servidor (a internet caiu?) — tente de novo', [['Tentar de novo', false]]], 'o forçado que caiu pela conexão: o Tentar de novo');
      lz2.filhos[0].ouv.click(); for (let i = 0; i < 6; i++) await folga();
      assert.deepStrictEqual([envios.slice(3), lz2.textContent], [['z.csv', 'z.csv!', 'z.csv!'], '✓ z.csv: 5 produtos gravados'], 'e ele sobe de novo, forçado'); }
    /* um só: "1 dos contados não está nela", "1 contado com outro ID" */
    respostaPesos = async (u, op) => (op && op.method === 'POST' ? { ok: true, gravados: 259, sem_peso: 0, contados: 3, contados_na_planilha: 1, contados_fora: 1, exemplos_fora: ['A1'], contados_outro_id: 1, exemplos_outro_id: ['D4'] } : ESTADO);
    vm.runInContext('subirPlanilhas([{ name: "produtos_2026-12-12-12-54-17.csv", lastModified: 3 }])', caixa);
    for (let i = 0; i < 6; i++) await folga();
    assert.strictEqual(el('pesosRes').filhos[el('pesosRes').filhos.length - 1].textContent, '✓ produtos_2026-12-12-12-54-17.csv: 259 produtos gravados · 1 dos contados no galpão · 1 dos contados não está nela (A1) · 1 contado com outro ID no Bling (D4)', 'um só, no singular');
    /* (12/12) os pesos subiram, a tabela não: a linha diz */
    respostaPesos = async (u, op) => (op && op.method === 'POST' ? { ok: true, gravados: 5, sem_peso: 0, tabela_erro: 'não consegui ler a tabela guardada (galpao-catalogo.json) — nada foi gravado nela' } : ESTADO);
    vm.runInContext('subirPlanilhas([{ name: "produtos_2026-12-12-12-54-17.csv", lastModified: 3 }])', caixa);
    for (let i = 0; i < 6; i++) await folga();
    assert.strictEqual(el('pesosRes').filhos[el('pesosRes').filhos.length - 1].textContent, '✓ produtos_2026-12-12-12-54-17.csv: 5 produtos gravados · ⚠️ a tabela não foi guardada: não consegui ler a tabela guardada (galpao-catalogo.json) — nada foi gravado nela', 'a tabela que não gravou');
    /* (12/12) o tamanho, antes de mandar (o dono: "E avisa na tela?"): o .csv até 50 MB, o .xls até 16 MB, por arquivo — os
       mesmos da rota; o que passa não sobe (a linha diz) e os outros seguem */
    { const NE = require('../lib/checkout/noturna-empresa');
      assert.deepStrictEqual(JSON.parse(vm.runInContext('JSON.stringify([MAX_CSV, MAX_XLS])', caixa)), [NE.MAX_PLANILHA, NE.MAX_XLS], 'os tetos da tela são os da rota');
      respostaPesos = async (u, op) => (op && op.method === 'POST' ? { ok: true, gravados: 1, sem_peso: 0 } : ESTADO);
      const ini3 = pedidos.length, n3 = 0;   /* (cada subida começa a lista de novo) */
      vm.runInContext('subirPlanilhas([{ name: "tudo.csv", size: ' + (NE.MAX_PLANILHA + 1) + ', lastModified: 3 }, { name: "bloco.xls", size: ' + (NE.MAX_XLS + 1) + ', lastModified: 3 }, { name: "cabe.csv", size: ' + NE.MAX_PLANILHA + ', lastModified: 3 }, { name: "Bloco.XLS", size: ' + NE.MAX_XLS + ', lastModified: 3 }, { name: "GRANDE.XLS", size: ' + (NE.MAX_XLS + 1) + ', lastModified: 3 }])', caixa);
      for (let i = 0; i < 12; i++) await folga();
      assert.deepStrictEqual(el('pesosRes').filhos.slice(n3).map((li) => li.textContent), [
        '✗ tudo.csv: o arquivo passa de 50 MB — exporte do Bling em mais de um arquivo',
        '✗ bloco.xls: o .xls passa de 16 MB — o Bling exporta o .xls em blocos de 1.000 produtos; pro arquivo grande, exporte em .csv',
        '✓ cabe.csv: 1 produtos gravados', '✓ Bloco.XLS: 1 produtos gravados',
        '✗ GRANDE.XLS: o .xls passa de 16 MB — o Bling exporta o .xls em blocos de 1.000 produtos; pro arquivo grande, exporte em .csv'], 'o que passa do teto não sobe; o que cabe sobe (o .XLS também é .xls)');
      assert.deepStrictEqual(pedidos.slice(ini3).filter((p) => p[0].includes('-planilha')).map((p) => decodeURIComponent(p[0].split('nome=')[1].split('&')[0])), ['cabe.csv', 'Bloco.XLS'], 'só os que cabem foram mandados'); } }

  /* ═══ E — a ligação de verdade ═══ */
  { const { criar: criarOp, PECAS } = require('../lib/checkout/rotas-operacao');
    const V = require('../lib/checkout/galpao-vizinha'); V._limpar();
    const P = (id, pasta) => {
      const Pc = {}; for (const n of PECAS) Pc[n] = () => {};
      return Object.assign(Pc, { tag: id.toUpperCase(), marca: require(path.join(raiz, pasta, 'painel-marca.js')),
        PAUSA_MS: 0, CACHE_DIR: path.join(tmp, 'op-' + id), locCache: {}, MANIFEST_FILE: '/x', CONFERIDOS_FILE: path.join(tmp, 'op-' + id, 'conf.json'),
        statusValores: {}, statusDetalhes: {}, statusMlSync: {}, ehAdmin: (n) => n === 'chefe', lerAdmins: () => ['chefe'],
        validarSessao: (c) => c || null, readBody: async (req) => req.corpo, json: (res, st, o) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(o)); },
        readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (er) { return d; } },
        montarSeparacaoPorPedido: () => ({ ok: true, pedidos: [] }) });
    };
    const ops = { girassol: criarOp('girassol', P('girassol', 'girassol-backup-offline')), good: criarOp('good', P('good', 'good-checkout-offline')), amb: criarOp('ambtotal', P('amb', 'amb-checkout-offline')) };
    const pref = { girassol: '/girassol-backup-offline', good: '/good-checkout-offline', amb: '/amb-checkout-offline' };
    const op = async (emp, method, rota, quem, corpo) => { const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { this.html = b; } }; await ops[emp]({ headers: { cookie: quem }, corpo }, res, new URL('http://x' + pref[emp] + rota), method); return res; };
    x = await op('girassol', 'POST', '/galpao-configuracoes-salvar', 'chefe', { carrinho: false });
    assert.deepStrictEqual([x.st, x.corpo.config], [200, { carrinho: false, inventario_terminado: false }], 'a Girassol desliga');
    assert.deepStrictEqual(GC.ler(GC.arquivo(path.join(tmp, 'op-girassol'))).config, { carrinho: false, inventario_terminado: false }, 'no arquivo da pasta dela');
    assert.deepStrictEqual([(await op('girassol', 'GET', '/separar-carrinhos', 'ana')).corpo.desligado, (await op('good', 'GET', '/separar-carrinhos', 'ana')).corpo.desligado], [true, undefined], 'a GOOD continua com o dela (ligado)');
    assert.deepStrictEqual([(await op('good', 'GET', '/galpao-configuracoes-ler', 'ana')).st, (await op('good', 'GET', '/galpao-configuracoes-ler', 'chefe')).corpo.config], [403, { carrinho: true, inventario_terminado: false }]);
    x = await op('good', 'GET', '/galpao-configuracoes', 'chefe');
    assert.ok(x.st === 200 && x.html.includes("const MOD = '/good-checkout-offline';") && x.html.includes('<span aria-current="page">⚙️ Configurações</span>'), 'a tela da GOOD, com a marca dela');
    /* a AMB (o WMS desligado na ficha): os caminhos respondem "desligado" */
    x = await op('amb', 'GET', '/galpao-configuracoes', 'chefe');
    assert.ok(x.st === 404 && /está desligada pra/.test(x.html || ''), 'a AMB: a página de desligado — HTTP ' + x.st);
    x = await op('amb', 'POST', '/galpao-configuracoes-salvar', 'chefe', { carrinho: false });
    assert.deepStrictEqual([x.st, x.corpo.desligado], [404, true]);
    assert.ok(!fs.existsSync(GC.arquivo(path.join(tmp, 'op-amb'))), 'nada gravado na AMB');
    /* o menu do WMS: as ⚙️ Configurações só pro admin (na barra larga, só a engrenagem); a sessão que caiu abre a tela de entrar */
    const A = require('../lib/checkout/painel/atalhos-galpao');
    assert.deepStrictEqual(A.TELAS.find((tt) => tt[0] === 'configuracoes'), ['configuracoes', '⚙️ Configurações', '/galpao-configuracoes', 'admin']);
    const adm = A.html('/g', 'localizacao', true), est = A.html('/g', 'localizacao', false);
    assert.ok(adm.slice(adm.indexOf('<nav'), adm.indexOf('</nav>')).includes('<summary>🔐 Admin ▾</summary><div><a href="/g/galpao-aprovar">✅ Aprovar contagem</a><a href="/g/sem-cadastro">🚫 Sem cadastro no Bling</a><a href="/g/peso-medida">⚖️ Peso e medida</a><a href="/g/galpao-relatorios">📊 Relatórios</a><a href="/g/galpao-configuracoes">⚙️ Configurações</a>') &&
      adm.slice(adm.indexOf('<details class="atalhos-cel"')).includes('<a href="/g/galpao-configuracoes">⚙️ Configurações</a>') && !est.includes('galpao-configuracoes'), 'o admin vê (22/12: com o nome, no grupo 🔐 Admin da barra e do celular); o estoquista não');
    assert.strictEqual(require('../lib/checkout/portao-sessao').PAGINAS_COM_ENTRAR['/galpao-configuracoes'], '⚙️ Configurações');
    V._limpar(); }

  _fim = true;
  console.log('ok — as ⚙️ Configurações do WMS por empresa: sem arquivo, o carrinho ligado (como era); ligar e desligar (quem e quando); o arquivo que não lê nunca vira padrão; só admin; desligado, a separação não oferece nem cria lista com o 🛒 carrinho (a que já tem termina); a tela; ⚖️ os pesos (o andamento e a planilha do Bling, um arquivo por vez); cada empresa com as dela, a AMB desligada; o menu só pro admin');
})().catch((er) => { console.error(er); process.exit(1); });
