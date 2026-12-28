'use strict';
/* scripts/teste-conector-telas.js — A CONSULTA `ler_tela` DO CONECTOR (26/12/2026). O dono: "Tem q dar um jeito pra vc entrar com o conector e ver tudo
   leitura 100%". O SERVIDOR DE VERDADE sobe (index.js inteiro, disco vazio, sem rede) e a consulta de produção lê cada tela da lista, nas três empresas.
   (27/12) E as do galpão, que só conhecem o login de uma pessoa: lib/checkout/leitura-por-dentro abre só as da lista, só pra ler.
   O que segura: toda tela da lista existe e responde; sem a chave de admin nenhuma responde; ler não grava nada; o dado de cliente é coberto; filtro que a
   tela não tem é dito; e o que não cabe vem em páginas, sem perder nem repetir item. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { spawn } = require('child_process'), { portaDeTeste } = require('./_porta-de-teste');
const RAIZ = path.join(__dirname, '..'), CHAVE = 'chave-do-teste-conector-telas';
const T = require('../lib/conector-leitura-telas'), K = require('../lib/conector-leitura-consultas'), DC = require('../lib/dre-config'), DL = require('../lib/dre-lancamentos'), LPD = require('../lib/checkout/leitura-por-dentro');
const EMPRESAS = [['girassol', 'g', '/girassol-backup-offline'], ['ambtotal', 'a', '/amb-checkout-offline'], ['good', 'o', '/good-checkout-offline']];
const OBRIGA = { id: 'P-MLB123', dia: '2026-12-20' };   /* (o filtro obrigatório de cada tela) */

/* ═══ sem servidor: o pedido, o que não sai e as páginas ═══ */
for (const [a, diz] of [[{}, /diga a `tela`/], [{ tela: 'toString' }, /diga a `tela`/], [{ tela: 'dre-mes-ler' }, /diga a `tela`/], [{ tela: 'dre_mes', dia: '2026-12-01' }, /não tem o filtro `dia`: ela aceita `mes`/], [{ tela: 'dre_lembretes', mes: '2026-12' }, /nenhum filtro/], [{ tela: 'dre_mes', mes: '2026-12&k=1' }, /`mes` é AAAA-MM/], [{ tela: 'dre_mes', mes: '2026-13' }, /`mes` é/],
  [{ tela: 'agentes', dias: '31' }, /`dias` é 7, 30, 90 ou 180/], [{ tela: 'agentes_promocao' }, /precisa de `id`/], [{ tela: 'agentes_promocao', id: 'a b' }, /`id` é/], [{ tela: 'estoque_do_dia' }, /precisa de `dia`/], [{ tela: 'estoque_do_dia', dia: '2026-12-32' }, /`dia` é/], [{ tela: 'dre_mes', pagina: 0 }, /`pagina`/], [{ tela: 'dre_mes', pagina: 1.5 }, /`pagina`/]]) assert.ok(diz.test(T.pedir(a).erro || ''), JSON.stringify(a) + ' → ' + JSON.stringify(T.pedir(a)));
assert.deepStrictEqual(T.pedir({ tela: 'dre_mes' }), { tela: 'dre_mes', rota: 'dre-mes-ler', consulta: null, pagina: 1 });
assert.deepStrictEqual(T.pedir({ tela: 'estoque_do_dia', dia: '2026-12-20', busca: 'FL-1', pagina: '3' }).consulta, { dia: '2026-12-20', q: 'FL-1', pular: '200' });
{ const v = T.limpo({ cliente: 'João', nomeCliente: 'João', nome: 'Luminária', comprador: { nome: 'x' }, itens: [{ cpf: '1', destinatario: 'y', sku: 'A', obs: 'ligar 123.456.789-09, (11) 98888-7777, +55 (11) 3333-4444, joao.silva@x.com.br' }], access_token: 'z', conta: 'DAS', valor: 0, nada: null, cnpj: '11.222.333/0001-81', pedido: '1500000000123456', chave_da_nota: '3'.repeat(44) });
  assert.deepStrictEqual(v, { nome: 'Luminária', itens: [{ sku: 'A', obs: 'ligar [CPF], [telefone], [telefone], [e-mail]' }], conta: 'DAS', valor: 0, nada: null, cnpj: '11.222.333/0001-81', pedido: '1500000000123456', chave_da_nota: '3'.repeat(44) }, 'o número que é da operação não é tocado'); }
/* o jeito que a pessoa escreve (Codex #2118), e os números da operação que não podem ser cobertos */
{ const obs = (t) => T.limpo({ obs: t }).obs;
  for (const t of ['12345678909', 'cpf 12345678909', '123456789-09', '123.456.78909', '123 456 789 09', '529.982.247-25', '52998224725', '111.111.111-11']) assert.ok(/^(cpf )?\[CPF\]$/.test(obs(t)), t + ' → ' + obs(t));
  for (const t of ['11 98888-7777', '11988887777', '(11)98888-7777', '(11) 3333-4444', '(11) 33334444', '11 3333-4444', '011 98888-7777', '+55 11 98888-7777', '5511988887777', '11 9 8888-7777', '11.98888.7777', '98888-7777', '21-98888-7777']) assert.strictEqual(obs('falar ' + t + ' hoje'), 'falar [telefone] hoje', t);
  for (const t of ['pedido 1500000000123456', 'NF 049304 série 2', 'de 2026-12-01 a 2026-12-31', '2026 2027', '01/2026 a 12/2026', 'R$ 1.234.567,89', '11.222.333/0001-81', '11222333000181', '3526 1200 0000 0000 0000 5500 1000 0000 0110 0000 0017', '35261200000000000000550010000000011000000017', 'envio 44012345678', 'EAN 7891234567895', '10x15 cm 3,4', 'venda 2000018307797668', 'SKU 12345678901', '12/12/2026 10:30', 'lote 2026-0620', 'FL-1011 2026-1201']) assert.strictEqual(obs(t), t, 'não é dado de pessoa');
  { const t0 = Date.now(); for (const x of ['a', '1', '1 ', 'a.', '9-']) T.limpo({ obs: x.repeat(200000) }); assert.ok(Date.now() - t0 < 3000, 'texto enorme não segura o servidor'); }
  assert.deepStrictEqual(T.limpo({ pedido: '12345678909', envio: '11988887777', por_pedido: { 12345678909: 1 }, nomes: ['12345678909'], textos_x: 'x 12345678909' }), { pedido: '12345678909', envio: '11988887777', por_pedido: { 12345678909: 1 }, nomes: ['[CPF]'], textos_x: 'x [CPF]' }, 'só números, num campo que não é texto, é identificador'); }
{ const corpo = { ok: true, total: 57, bloco: { linhas: Array.from({ length: 57 }, (_, i) => ({ i, t: 'x'.repeat(i % 7 * 10) })) }, curta: [1, 2] }, todos = []; let p = 1, r;
  do { r = T.caber(corpo, p, 900); assert.ok(r.dados && JSON.stringify(r.dados).length <= 900, 'página ' + p + ' cabe'); assert.deepStrictEqual([r.dados.total, r.dados.curta, r.cortado.lista, r.cortado.itens_no_total, r.cortado.itens_nesta], [57, [1, 2], 'bloco.linhas', 57, r.dados.bloco.linhas.length]); todos.push(...r.dados.bloco.linhas.map((x) => x.i)); } while (++p <= r.cortado.total_paginas);
  assert.ok(p > 3); assert.deepStrictEqual(todos, corpo.bloco.linhas.map((x) => x.i), 'nada se perde nem se repete'); assert.strictEqual(corpo.bloco.linhas.length, 57, 'o que veio não é mudado');
  assert.ok(/não existe a página/.test(T.caber(corpo, p, 900).erro) && /cabe na 1ª/.test(T.caber(corpo, 2).erro)); assert.deepStrictEqual(T.caber(corpo, 1), { dados: corpo });
  assert.ok(/grande demais/.test(T.caber({ ok: true, texto: 'x'.repeat(2000) }, 1, 900).erro) && /grande demais/.test(T.caber({ ok: true, texto: 'x'.repeat(850), l: ['y'.repeat(50), 'z'.repeat(50)] }, 1, 900).erro)); }
for (const c of [null, [], 'x', { ok: false, erro: 'caiu' }]) assert.strictEqual(T.montar('x', c, T.pedir({ tela: 'dre_mes' })).ok, false);
{ const q = (pagina) => T.pedir({ tela: 'estoque_do_dia', dia: '2026-12-20', pagina }), d = { ok: true, total: 101, itens: [{ sku: 'A' }] }; assert.deepStrictEqual([T.montar('x', d, q(2)).total_paginas, T.montar('x', d, q(2)).ok, T.montar('x', d, q(3)).ok], [2, true, false]); }

/* ═══ a sessão da leitura do galpão ═══ */
{ const antes = process.env.ADMIN_KEY; process.env.ADMIN_KEY = CHAVE; const vistos = [], L = LPD.criar({ prefixo: '/g', validarSessao: (c) => { vistos.push(c); return c === 'zé' ? { nome: 'zé' } : c === 'esperto' ? { nome: LPD.NOME } : c === 'texto' ? LPD.NOME : null; }, souAdmin: (n) => n === 'chefe' });
  const p = (rota, metodo, cab) => { const req = { headers: Object.assign({ cookie: 'zé' }, cab === undefined ? { 'x-admin-key': CHAVE } : cab) }, ok = L.marcar(req, new URL('http://x' + rota), metodo || 'GET'); return [ok, L.validarSessao(req.headers.cookie), req.headers.cookie]; };
  { const [ok, s, c] = p('/g/localizacao-tudo'); assert.deepStrictEqual([ok, s, L.souAdmin(s.nome)], [true, { nome: LPD.NOME }, true]); assert.ok(/^leitura_do_conector=[0-9a-f]{64}$/.test(c) && !vistos.includes(c), 'o valor sorteado nem chega na conferência do login'); }
  for (const [rota, metodo, cab] of [['/g/localizacao-tudo', 'POST'], ['/g/localizacao-definir', 'GET'], ['/g/localizacao-saldo', 'GET'], ['/g/separar-listas', 'GET'], ['/g/galpao-tarefas', 'GET'], ['/g/dre-mes-ler', 'GET'], ['/outra/localizacao-tudo', 'GET'], ['/g/localizacao-tudo/', 'GET'], ['/g/localizacao-tudo?k=' + CHAVE, 'GET', {}], ['/g/localizacao-tudo', 'GET', { 'x-admin-key': 'outra' }], ['/g/localizacao-tudo', 'GET', { 'x-admin-key': '' }]]) assert.deepStrictEqual(p(rota, metodo, cab), [false, { nome: 'zé' }, 'zé'], (metodo || 'GET') + ' ' + rota + ' não entra como leitura');
  assert.deepStrictEqual([L.validarSessao('esperto'), L.validarSessao('texto'), L.validarSessao('leitura_do_conector=' + '0'.repeat(64)), L.souAdmin('chefe'), L.souAdmin('zé')], [null, null, null, true, false], 'quem se chama como o leitor não vira ele');
  delete process.env.ADMIN_KEY; for (const k of [undefined, '', 'undefined']) assert.strictEqual(p('/g/localizacao-tudo', 'GET', { 'x-admin-key': k })[0], false, 'sem a chave no serviço, ninguém entra'); if (antes !== undefined) process.env.ADMIN_KEY = antes; }

/* ═══ o servidor de verdade ═══ */
const ir = (porta, metodo, caminho, cab) => new Promise((ok) => { const q = http.request({ host: '127.0.0.1', port: porta, path: caminho, method: metodo, headers: cab || {}, agent: false }, (r) => { const p = []; r.on('data', (c) => p.push(c)); r.on('end', () => { const t = Buffer.concat(p).toString('utf8'); let j = null; try { j = JSON.parse(t); } catch (e) { j = null; } ok({ status: r.statusCode, corpo: j }); }); }); q.on('error', () => ok({ status: 0, corpo: null })); q.setTimeout(40000, () => q.destroy()); q.end(); });
const retrato = (dir) => { const o = {}; const anda = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) anda(p); else { const s = fs.statSync(p); o[path.relative(dir, p)] = s.mtimeMs + ':' + s.size; } } }; anda(dir); return o; };
const mudou = (a, b) => [...new Set(Object.keys(a).concat(Object.keys(b)))].filter((k) => a[k] !== b[k]);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'con-telas-')), porta = await portaDeTeste(); for (const [, d] of EMPRESAS) fs.mkdirSync(path.join(dir, d));
  /* um lançamento com dado de pessoa na observação, e uma foto do estoque, gravados pelas peças de produção */
  const g = path.join(dir, 'g'), CFG = Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }] }); assert.ok(DC.salvar(DC.arquivo(g), { revisao: 0, config: CFG }, 'chefe').ok);
  const cat = DC.ler(DC.arquivo(g)).config.categorias.find((c) => c.tipo === 'despesa');
  const l = DL.agir(DL.arquivo(g), DC.ler(DC.arquivo(g)).config, { acao: 'criar', pedido: 'pedido-001', dados: { categoria: cat.id, socio: null, fornecedor: 'Papelaria da Vila', descricao: 'bobina de etiqueta', centavos: 123456, mes: '2026-12', vencimento: '2026-12-20', status: 'confirmado', obs: 'ligar 123.456.789-09 ze@x.com' } }, 'chefe', Date.parse('2026-12-20T12:00:00Z')); assert.ok(l.ok, l.erro);
  /* e o galpão: uma posição cadastrada com um produto contado, pelas peças de produção */
  const GAL = { GALPAO_ENDERECOS_FILE: path.join(dir, 'end.json'), GALPAO_CARRINHOS_FILE: path.join(dir, 'car.json'), GALPAO_LPN_FILE: path.join(dir, 'lpn.json'), GALPAO_MEDIDAS_FILE: path.join(dir, 'med.json'), GALPAO_PLANTA_FILE: path.join(dir, 'pla.json') }; Object.assign(process.env, GAL);
  { const G = require('../lib/galpao-enderecos'), f = G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, aptos: 1 }); const e = f.ok ? f.enderecos : null; assert.ok(e, JSON.stringify(f)); assert.ok(G.registrar(e, 'chefe').ok);
    const c = require('../lib/galpao-estoque').criar({ arquivo: path.join(g, 'galpao-estoque.json') }).definir({ endereco: e[0].codigo, sku: 'LUM-1', qtd: 7, master: false, produto: { nome: 'Luminária', img: null }, quem: 'Lucas', agora: Date.parse('2026-12-20T12:00:00Z') }); assert.ok(c.ok, c.erro); }
  const srv = spawn(process.execPath, ['-r', path.join(__dirname, 'fixtures', 'sem-rede.js'), 'index.js'], { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, GAL, { GIRABKP_OPERADORES: 'zé:1234', PATH: process.env.PATH, HOME: dir, TMPDIR: dir, TZ: 'America/Sao_Paulo', PORT: String(porta), ADMIN_KEY: CHAVE,
    GIRABKP_CACHE_DIR: g, AMBBKP_CACHE_DIR: path.join(dir, 'a'), GOODBKP_CACHE_DIR: path.join(dir, 'o'), TIKTOK_CACHE_DIR: path.join(dir, 't'), MAGALU_DATA_DIR: path.join(dir, 'm'), ML_FULL_DIR: path.join(dir, 'f'), AUTO_MSG_DATA_DIR: path.join(dir, 'u') }) });
  let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    let pronto = false; for (let i = 0; i < 80 && !pronto; i++) { await new Promise((ok) => setTimeout(ok, 500)); pronto = (await ir(porta, 'GET', '/comum/nav.js')).status === 200; } assert.ok(pronto, 'o servidor não subiu:\n' + log.slice(-1500));
    const idas = [], con = K.criar({ empresas: () => EMPRESAS.map(([id, , prefixo]) => ({ id, nome: id, prefixo })), chamar: (metodo, caminho, corpo) => { assert.strictEqual(corpo, null); idas.push(metodo + ' ' + caminho); return ir(porta, metodo, caminho, { 'x-admin-key': CHAVE }); } });
    let antes = null; for (let i = 0; i < 20; i++) { const a = retrato(dir); await new Promise((ok) => setTimeout(ok, 700)); if (!mudou(a, retrato(dir)).length) { antes = a; break; } } assert.ok(antes, 'o disco não parou de mudar depois do boot');
    const veio = {};
    for (const [id, , prefixo] of EMPRESAS) for (const [tela, t] of Object.entries(T.TELAS)) {
      const args = { empresa: id, tela }; for (const k of Object.keys(t.filtros)) if (t.filtros[k][2]) args[k] = OBRIGA[k];
      idas.length = 0; const r = await con.executar('ler_tela', args), rot = id + ' › ' + tela + ': ' + JSON.stringify(r).slice(0, 200); veio[id + '/' + tela] = r;
      assert.strictEqual(idas.length, 1, rot); assert.ok(idas[0].startsWith('GET ' + prefixo + '/' + t.rota), rot);
      if (id === 'good' && /^(dre|financas)-/.test(t.rota)) assert.ok(r.ok === false && /não tem esta tela ligada/.test(r.erro), rot);
      else if (id === 'ambtotal' && t.galpao) assert.ok(r.ok === false && /desligad|não tem esta tela ligada/.test(r.erro), 'a loja sem o galpão diz isso — ' + rot);
      else if (tela === 'agentes_promocao') assert.ok(r.ok === false && /não está na última leitura/.test(r.erro), rot);
      else if (tela === 'agentes_vendas_anuncio') assert.ok(r.ok === false && /ainda não há dias lidos/.test(r.erro), rot);
      else if (tela === 'estoque_do_dia') assert.ok(r.ok === false && !/não tem esta tela/.test(r.erro), 'o dia sem foto é dito como a tela diz — ' + rot);
      else assert.ok(r.ok === true && r.dados && typeof r.dados === 'object', rot);
      /* a mesma rota, sem a chave ou com outra: não existe */
      const cam = idas[0].slice(4); for (const cab of [{}, { 'x-admin-key': 'outra' }]) assert.ok([401, 404].includes((await ir(porta, 'GET', cam, cab)).status), cam + ' respondeu sem a chave de admin');
    }
    assert.deepStrictEqual(mudou(antes, retrato(dir)), [], 'ler as telas gravou no disco');
    const la = await con.executar('ler_tela', { empresa: 'girassol', tela: 'dre_lancamentos', mes: '2026-12' }), x = la.dados.lancamentos[0]; assert.deepStrictEqual([x.fornecedor, x.descricao, x.centavos, x.obs], ['Papelaria da Vila', 'bobina de etiqueta', 123456, 'ligar [CPF] [e-mail]']);
    { const e = veio['girassol/galpao_estoque'].dados, x = e.produtos.find((y) => y.sku === 'LUM-1'); assert.deepStrictEqual([x.total, x.nome, x.locais[0].contado_por, x.locais[0].qtd], [7, 'Luminária', 'Lucas', 7]); assert.ok('custo' in x || e.tabela_erro, 'o custo é o que o admin vê');
      assert.ok(veio['girassol/galpao_historico'].dados.linhas.some((y) => y.quem === 'Lucas')); assert.ok(!JSON.stringify(veio).includes('leitura_do_conector'), 'a sessão não sai na resposta'); }
    /* o que grava ou vai ao Bling continua fechado pra leitura, e a gravação também */
    for (const [m, c] of [['GET', 'separar-listas'], ['GET', 'galpao-tarefas'], ['GET', 'localizacao-reposicao'], ['GET', 'localizacao-saldo?sku=LUM-1'], ['GET', 'galpao-aprovar-lista'], ['POST', 'localizacao-tudo'], ['POST', 'localizacao-definir'], ['POST', 'galpao-medidas-salvar'], ['POST', 'galpao-configuracoes-salvar']]) assert.strictEqual((await ir(porta, m, '/girassol-backup-offline/' + c, { 'x-admin-key': CHAVE })).status, 401, m + ' ' + c);
    assert.strictEqual(veio['girassol/dre_configuracao'].dados.configurado, true); assert.strictEqual((await con.executar('ler_tela', { empresa: 'girassol', tela: 'dre_mes', mes: '2026-12', dia: '1' })).ok, false);
    const f = con.catalogo().find((y) => y.name === 'ler_tela'); assert.deepStrictEqual([f.inputSchema.required, f.inputSchema.properties.tela.enum], [['empresa', 'tela'], Object.keys(T.TELAS)]); assert.ok(Object.keys(T.TELAS).every((t) => f.description.includes(t + ' = ')));
  } finally { srv.kill('SIGKILL'); await new Promise((ok) => setTimeout(ok, 200)); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log('✓ teste-conector-telas: ' + Object.keys(T.TELAS).length + ' telas lidas nas três empresas, sem gravar nada e sem dado de cliente');
})().catch((e) => { console.error(e); process.exit(1); });
