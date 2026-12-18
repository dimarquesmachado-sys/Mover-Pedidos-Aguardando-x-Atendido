'use strict';
/* 01/12/2026 — O WMS DO GALPÃO DESLIGADO PRA UMA EMPRESA, POR CONFIGURAÇÃO.

   O dono: "o estoque da ambtotal hoje não fica na good ou girassol. Precisa inutilizar pra lá o wms por hora. Mas ano
   que vem a ideia é estarem no mesmo galpão" e "pode deixar o wms lib multiempresa".

   O WMS (🏷️ Endereços, 📍 Localização, ✅ Aprovar contagem) continua UMA peça só, das três. A empresa que não está no galpão
   declara `galpao: false` na ficha dela (lib/checkout/config-empresa). Este teste cobra, com o código de produção:
     A · a ficha: só a AMB está desligada; a convenção (empresa nova, as outras duas) é LIGADO;
     B · a peça que responde "desligado" (lib/checkout/rotas-galpao-desligado): os caminhos do WMS — TODOS os que as três
         peças de verdade atendem —, com sessão; nada que não é do WMS;
     C · a operação da empresa (lib/checkout/rotas-operacao): desligada, NENHUMA das três peças do WMS é montada e os
         caminhos respondem "desligado"; RELIGADA (só a ficha), as três voltam com o prefixo dela;
     D · o painel (lib/checkout/painel/painel-galpao): sem os dois botões do galpão, e só eles; ligado, igual ao de sempre;
     E · a barra (public/comum/nav.js) anda JUNTO com a ficha — religar/desligar é nos dois lugares, e aqui aponta qual falta.
   O servidor de verdade (as três empresas, com login) está em scripts/teste-acesso-estoquista.js. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const CE = require('../lib/checkout/config-empresa');
const D = require('../lib/checkout/rotas-galpao-desligado');

const EMPRESAS = [['girassol', 'girassol-backup-offline'], ['amb', 'amb-checkout-offline'], ['good', 'good-checkout-offline']];
const PECAS_WMS = ['rotas-enderecos', 'rotas-galpao-local', 'rotas-galpao-separacao', 'rotas-galpao-entradas', 'rotas-galpao-aprovar', 'rotas-galpao-skus-repetidos', 'rotas-galpao-tarefas'];   /* 02/12: o SKU/EAN repetido entre as duas empresas; 05/12: a separação pela posição; 07/12: o 🚚 A guardar (na ordem em que a operação monta) */
let _fim = false;
process.on('exit', (c) => { if (c === 0 && !_fim) { console.error('FALHOU: o teste saiu antes do fim'); process.exitCode = 1; } });

(async () => {
  /* ═══ A — a ficha ═══ */
  assert.deepStrictEqual(EMPRESAS.map(([e]) => CE.configCheckout(e).galpao), [true, false, true], 'o WMS do galpão: ligado na Girassol e na GOOD, desligado SÓ na AMB (o estoque dela não fica neste galpão)');
  assert.strictEqual(CE.configCheckout('ambtotal').galpao, false, 'a AMB pelo nome inteiro');
  { const regNova = { normalizar: (x) => x, obter: (id) => (id === 'nova' ? { id: 'nova', prefixoEnv: 'NOVA_' } : null) };
    assert.strictEqual(CE.configCheckout('nova', { registro: regNova }).galpao, true, 'a convenção é LIGADO: empresa nova entra no galpão do grupo sem declarar nada'); }

  /* ═══ B — a peça "desligado" ═══ */
  assert.deepStrictEqual(D.TELAS, ['/enderecos', '/localizacao', '/galpao-aprovar', '/separar', '/guardar', '/galpao-configuracoes', '/galpao-tarefas', '/galpao-relatorios', '/galpao-medidas'], 'os começos de caminho do WMS (05/12: a separação pela posição; 07/12: o 🚚 A guardar; 09/12: as ⚙️ Configurações)');
  assert.deepStrictEqual(D.PAGINAS, D.TELAS.filter((t) => t !== '/galpao-tarefas').concat(['/localizacao-caixas', '/localizacao-caixa-codigo', '/localizacao-repor']), 'as páginas (18/12: e a ⬇️ Reposição; 05/12: a 🗃️ Caixa master pendente; 10/12: a 🔖 Caixas com código — num caminho /localizacao-…)');
  const PREF = '/amb-checkout-offline';
  const json = (res, st, obj) => { res.st = st; res.obj = obj; };
  const sessoes = [];
  const peca = D.criar({ prefixo: PREF, json, validarSessao: (c) => { sessoes.push(c); return c === 'ok'; }, nome: 'AMBTotal' });
  const pedir = async (h, metodo, caminho, cookie) => {
    const res = { writeHead(st, hd) { this.st = st; this.hd = hd; }, end(b) { this.corpo = b; } };
    const pegou = await h({ headers: cookie ? { cookie } : {} }, res, new URL('http://x' + caminho), metodo);
    return { pegou, st: res.st, obj: res.obj, corpo: res.corpo, hd: res.hd };
  };
  for (const t of D.PAGINAS) {
    const x = await pedir(peca, 'GET', PREF + t, 'ok');
    assert.deepStrictEqual([x.pegou, x.st, x.hd, x.obj], [true, 404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }, undefined], t + ': a página do "desligado"');
    assert.ok(/<h1>🏭 A Gestão de Estoque \(WMS\) está desligada pra AMBTotal<\/h1>/.test(x.corpo) && /o 📍 Mapeamento de Estoque, os 🏷️ Endereços e o ✅ Aprovar contagem não estão em uso/.test(x.corpo) && x.corpo.includes('<a href="' + PREF + '/painel">'), t + ': a página tem que dizer o que houve e levar de volta pro checkout DELA');
    assert.ok(!/<script|<nav|LOC-/.test(x.corpo), t + ': a página do "desligado" não carrega nada do galpão');
    /* sem sessão: 401, e nada da página */
    for (const cookie of [undefined, 'outro']) {
      const s = await pedir(peca, 'GET', PREF + t, cookie);
      assert.deepStrictEqual([s.pegou, s.st, s.obj, s.corpo], [true, 401, { ok: false, erro: 'precisa estar logado' }, undefined], t + ': sem sessão é 401');
    }
    /* qualquer outra coisa naquele caminho (gravar, por exemplo) é o "desligado" em JSON */
    const g = await pedir(peca, 'POST', PREF + t, 'ok');
    assert.deepStrictEqual([g.pegou, g.st, g.obj && g.obj.ok, g.obj && g.obj.desligado, g.corpo], [true, 404, false, true, undefined], t + ': POST na tela');
  }
  assert.ok(sessoes.includes('ok') && sessoes.includes('outro') && sessoes.includes(undefined), 'a sessão é conferida com o cookie do pedido');
  /* TODAS as rotas que as três peças do WMS atendem caem no "desligado" (rota nova do WMS com outro começo = este teste avisa) */
  const rotasWms = [];
  for (const p of PECAS_WMS) for (const m of fs.readFileSync(path.join(raiz, 'lib/checkout', p + '.js'), 'utf8').matchAll(/prefixo \+ '(\/[a-z-]+)'/g)) if (!rotasWms.includes(m[1])) rotasWms.push(m[1]);
  assert.ok(rotasWms.length >= 15 && ['/enderecos-gerar', '/localizacao-definir', '/localizacao-mover', '/galpao-aprovar-aplicar', '/separar-bipar', '/separar-criar'].every((r) => rotasWms.includes(r)), 'não achei as rotas das peças do WMS (o jeito de declarar mudou?): ' + rotasWms);
  for (const r of rotasWms) for (const metodo of ['GET', 'POST']) {
    const caminho = PREF + r + (/-$/.test(r) ? 'qualquer' : '');
    const x = await pedir(peca, metodo, caminho + (metodo === 'GET' ? '?codigo=A-02-01-01' : ''), 'ok');
    assert.ok(x.pegou === true && x.st === 404, metodo + ' ' + caminho + ': rota do WMS que a peça "desligado" não segura (passaria pras outras peças da empresa)');
    if (!(metodo === 'GET' && D.PAGINAS.includes(r))) {
      assert.deepStrictEqual(x.obj, { ok: false, desligado: true, erro: 'a Gestão de Estoque (WMS) está desligada pra AMBTotal — o estoque dela não fica neste galpão' }, metodo + ' ' + caminho);
      assert.strictEqual((await pedir(peca, metodo, caminho, undefined)).st, 401, metodo + ' ' + caminho + ': sem sessão é 401');
    }
  }
  /* o que NÃO é do WMS não é com ela: nem responde, nem confere sessão */
  sessoes.length = 0;
  for (const caminho of [PREF + '/salvar-localizacao', PREF + '/contagem', PREF + '/painel', PREF + '/localizacaox', PREF + '/enderecos/x', PREF + '/galpao-aprovarx', PREF + '/x/localizacao', PREF, '/good-checkout-offline/localizacao', '/girassol-backup-offline/enderecos-gerar', PREF + 'x/localizacao', '/localizacao']) {
    for (const metodo of ['GET', 'POST']) {
      const x = await pedir(peca, metodo, caminho, 'ok');
      assert.deepStrictEqual([x.pegou, x.st, x.obj, x.corpo], [false, undefined, undefined, undefined], metodo + ' ' + caminho + ': não é do WMS desta empresa');
    }
  }
  assert.deepStrictEqual(sessoes, [], 'caminho que não é do WMS nem chega a conferir a sessão');
  assert.strictEqual(await peca({ headers: {} }, {}, null, 'GET'), false, 'sem caminho, não é com ela');
  /* nenhuma OUTRA peça tem rota com o começo dos caminhos do WMS (a "desligado" engoliria) */
  { const donas = new Set(PECAS_WMS.concat(['rotas-galpao-desligado']).map((p) => p + '.js'));
    const achou = [];
    const olhar = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) { if (e.name !== 'painel' && e.name !== 'node_modules') olhar(path.join(dir, e.name)); continue; }
      if (!/\.js$/.test(e.name) || donas.has(e.name)) continue;
      const t = fs.readFileSync(path.join(dir, e.name), 'utf8');
      for (const m of t.matchAll(/['"`]\/(?:enderecos|localizacao|galpao-aprovar|separar|guardar)(?:-[a-z-]*)?['"`?]/g)) achou.push(path.relative(raiz, path.join(dir, e.name)) + ' ' + m[0]);
    } };
    olhar(path.join(raiz, 'lib', 'checkout'));
    for (const [, pasta] of EMPRESAS) olhar(path.join(raiz, pasta));
    assert.deepStrictEqual(achou, [], 'rota de OUTRA peça com o começo dos caminhos do WMS — na empresa desligada ela responderia "desligado"'); }
  /* o contexto incompleto não sobe; o nome vai escapado pra página */
  for (const falta of ['prefixo', 'json', 'validarSessao', 'nome']) {
    const ctx = { prefixo: PREF, json, validarSessao: () => true, nome: 'X' }; delete ctx[falta];
    assert.throws(() => D.criar(ctx), new RegExp('rotas-galpao-desligado: falta ' + falta + ' no contexto'), 'sem ' + falta);
  }
  assert.throws(() => D.criar(), /falta prefixo/);
  { const x = await pedir(D.criar({ prefixo: '/p"<x>', json, validarSessao: () => true, nome: '<b>A&B\'s</b>' }), 'GET', '/p%22%3Cx%3E/localizacao', 'ok');
    const y = await pedir(D.criar({ prefixo: '/p', json, validarSessao: () => true, nome: '<b>A&B\'s "x"</b>' }), 'GET', '/p/localizacao', 'ok');
    assert.ok(x.pegou === false && y.pegou === true && y.corpo.split('&lt;b&gt;A&amp;B&#39;s &quot;x&quot;&lt;/b&gt;').length === 4 && !/<b>A/.test(y.corpo), 'o nome da empresa tem que ir escapado pra página'); }

  /* ═══ C — a operação da empresa ═══ */
  { const montou = [], desligou = [];
    const salvos = PECAS_WMS.map((p) => { const k = require.resolve('../lib/checkout/' + p); return [k, require.cache[k]]; });
    for (const [i, [k]] of salvos.entries()) {
      require.cache[k] = { id: k, filename: k, loaded: true, exports: { criar: (cfg) => { montou.push(PECAS_WMS[i] + ' ' + cfg.prefixo); return Object.assign(async () => false, { filaDe: async () => ({}) }); } } };
    }
    const criarD = D.criar, cfgReal = CE.configCheckout;
    D.criar = (ctx) => { desligou.push(ctx.prefixo + ' ' + ctx.nome); return criarD(ctx); };
    delete require.cache[require.resolve('../lib/checkout/rotas-operacao')];
    try {
      const { criar, PECAS } = require('../lib/checkout/rotas-operacao');
      const P = {}; for (const n of PECAS) P[n] = () => {};
      Object.assign(P, { tag: 'T', marca: {}, PAUSA_MS: 7, CACHE_DIR: '/tmp/x', locCache: {}, MANIFEST_FILE: '/tmp/m', CONFERIDOS_FILE: '/tmp/c', statusValores: {}, statusDetalhes: {}, statusMlSync: {},
        json, validarSessao: (c) => c === 'ok' });
      const ops = {};
      for (const [emp] of EMPRESAS) ops[emp] = criar(emp, P);
      assert.deepStrictEqual(montou, ['girassol-backup-offline', 'good-checkout-offline'].flatMap((pasta) => PECAS_WMS.map((p) => p + ' /' + pasta)), 'com a ficha de hoje, as três peças do WMS só são montadas pra Girassol e pra GOOD — pra AMB, NENHUMA');
      assert.deepStrictEqual(desligou, ['/amb-checkout-offline AMBTotal'], 'a peça "desligado" entra só na AMB, com o prefixo e o nome DELA');
      /* pela operação inteira da AMB: os caminhos do WMS respondem "desligado" (e não chegam nas outras peças dela) */
      for (const [metodo, r] of [['GET', '/localizacao-tudo'], ['POST', '/localizacao-definir'], ['POST', '/localizacao-mover'], ['POST', '/enderecos-gerar'], ['POST', '/galpao-aprovar-aplicar'], ['GET', '/enderecos-planta'], ['GET', '/separar-listas'], ['POST', '/separar-bipar']]) {
        const x = await pedir(ops.amb, metodo, PREF + r, 'ok');
        assert.deepStrictEqual([x.pegou, x.st, x.obj && x.obj.desligado], [true, 404, true], 'AMB ' + metodo + ' ' + r + ': tinha que responder "desligado"');
      }
      for (const t of D.PAGINAS) { const x = await pedir(ops.amb, 'GET', PREF + t, 'ok'); assert.ok(x.pegou === true && x.st === 404 && /está desligada pra AMBTotal/.test(x.corpo), 'AMB ' + t + ': a página do "desligado"'); }
      assert.strictEqual((await pedir(ops.amb, 'GET', PREF + '/localizacao', undefined)).st, 401, 'AMB: sem sessão é 401');
      /* RELIGAR é só a ficha: as três peças voltam pra AMB, com o prefixo dela, e a "desligado" não entra */
      montou.length = 0; desligou.length = 0;
      CE.configCheckout = (e, o) => Object.assign({}, cfgReal(e, o), { galpao: true });
      criar('amb', P);
      assert.deepStrictEqual([montou, desligou], [PECAS_WMS.map((p) => p + ' /amb-checkout-offline'), []], 'religada na ficha, a AMB tem que voltar a ter as três peças do WMS');
      /* e o contrário: qualquer empresa desligada na ficha fica sem as três */
      montou.length = 0; desligou.length = 0;
      CE.configCheckout = (e, o) => Object.assign({}, cfgReal(e, o), { galpao: false });
      criar('good', P);
      assert.deepStrictEqual([montou, desligou], [[], ['/good-checkout-offline GOOD Import']], 'desligar é pela ficha, pra qualquer empresa (não tem nada escrito só pra AMB)');
    } finally {
      CE.configCheckout = cfgReal; D.criar = criarD;
      for (const [k, v] of salvos) { if (v) require.cache[k] = v; else delete require.cache[k]; }
      delete require.cache[require.resolve('../lib/checkout/rotas-operacao')];
    } }

  /* ═══ D — o painel ═══ */
  { const PG = require('../lib/checkout/painel/painel-galpao');
    for (const [emp, pasta] of EMPRESAS) {
      const marca = require(path.join(raiz, pasta, 'painel-marca.js'));
      const com = PG.renderizar(marca), sem = PG.renderizar(marca, { galpao: false });
      /* 01/12 (8): o botão do galpão no painel é UM — 🏭 Gestão de Estoque (WMS), que cai no inventário na 🗺️ Planta */
      const botoes = ["window.open('/" + pasta + "/localizacao?aba=planta','_blank')"];
      assert.deepStrictEqual([botoes.map((b) => com.split(b).length - 1), com.split('>' + require('../lib/checkout/painel/atalhos-galpao').AREA + '</button>').length - 1], [[1], 1], emp + ': ligado, o painel tem o botão da Gestão de Estoque (uma vez), com o nome da área');
      /* (o "📍 Localização atual:" da busca de produto é a localização do cadastro do Bling, não o WMS — esse fica) */
      assert.ok(!/\/localizacao[^']*'|\/enderecos'|Gestão de Estoque|>📍 Localização<|>🏷️ Endereços</.test(sem) && !/\/enderecos'|>📍 Localização<|>🏷️ Endereços</.test(com), emp + ': desligado, o painel ainda tem botão do galpão (ou, ligado, sobrou botão antigo)');
      assert.ok(!/GALPAO-(INI|FIM)/.test(com + sem), emp + ': o marcador do trecho do galpão foi parar na tela');
      /* desligado = o painel de sempre MENOS aquele trecho, e mais nada */
      const ini = com.lastIndexOf('\n', com.indexOf('<!-- 30/11: a contagem do galpão (01/12)')) + 1, fim = com.indexOf('\n', com.indexOf(botoes[0])) + 1;
      assert.ok(ini > 0 && fim > ini, emp + ': não achei o trecho do galpão no painel');
      assert.deepStrictEqual([com.split('id="btTarefas"').length - 1, sem.split('id="btTarefas"').length - 1], [1, 0], emp + ': o 📋 Tarefas é do galpão — ligado aparece, desligado some');
      /* 02/12: fora o trecho, só a impressão digital do painel muda (é o painel que a página compara pra se atualizar sozinha
         — lib/checkout/painel/painel-galpao.js); ela tem que ser outra, e o resto igual */
      /* 04/12: e o WMS_LIGADO — ligado, a localização é do 📍 Mapeamento (o painel não pede nem edita); desligado, como era */
      assert.deepStrictEqual([com.split('const WMS_LIGADO = true;').length, sem.split('const WMS_LIGADO = false;').length, /\{\{WMS_LIGADO\}\}/.test(com + sem)], [2, 2, false], emp + ': o painel sabe se o WMS está ligado');
      const digital = /const PAINEL_VERSAO = '([0-9a-f]{12})';/, semDigital = (h) => h.replace(digital, "const PAINEL_VERSAO = '';").replace('const WMS_LIGADO = true;', 'const WMS_LIGADO = false;');
      assert.ok(digital.test(com) && digital.test(sem) && digital.exec(com)[1] !== digital.exec(sem)[1], emp + ': ligado e desligado com a mesma impressão digital');
      assert.strictEqual(semDigital(sem), semDigital(com.slice(0, ini) + com.slice(fim)), emp + ': desligar o galpão mexeu em mais coisa do painel que o botão dele');
      for (const fica of ['📋 Separar', '🕘 Histórico', '🔎 Produto', '🖨 Zebra']) assert.ok(sem.includes(fica), emp + ': o painel sem galpão perdeu o ' + fica);
      for (const opc of [undefined, null, {}, { galpao: true }, { galpao: undefined }]) assert.strictEqual(PG.renderizar(marca, opc), com, emp + ': só `galpao: false` desliga (' + JSON.stringify(opc) + ')');
      /* o painel guardado por processo não mistura o ligado com o desligado, em nenhuma ordem */
      assert.deepStrictEqual([PG.painelDaEmpresa(marca, { galpao: false }) === sem, PG.painelDaEmpresa(marca) === com, PG.painelDaEmpresa(marca, { galpao: true }) === com, PG.painelDaEmpresa(marca, { galpao: false }) === sem], [true, true, true, true], emp + ': o painel guardado misturou ligado com desligado');
    }
    /* o modelo sem o trecho marcado não sobe (senão "desligar" deixaria os botões lá sem ninguém ver) */
    const kPG = require.resolve('../lib/checkout/painel/painel-galpao'), ler = fs.readFileSync, marca = require('../girassol-backup-offline/painel-marca');
    for (const [de, para] of [['<!--GALPAO-FIM-->', ''], ['<!--GALPAO-INI-->', ''], ['<!--GALPAO-INI-->', '<!--GALPAO-INI-->\n<!--GALPAO-INI-->'], ['<!--GALPAO-INI-->', '<!--GALPAO-COMECO-->'], ['      <!--GALPAO-FIM-->\n', '<b></b><!--GALPAO-FIM-->\n']]) {
      delete require.cache[kPG];
      fs.readFileSync = function (a) { const t = ler.apply(fs, arguments); return /painel-galpao\.html$/.test(String(a)) ? String(t).replace(de, para) : t; };
      try { const PG2 = require(kPG); for (const opc of [undefined, { galpao: false }]) assert.throws(() => PG2.renderizar(marca, opc), /painel-galpao: o modelo não tem \(uma vez\) o trecho do galpão/, 'modelo com ' + JSON.stringify(de) + ' → ' + JSON.stringify(para)); }
      finally { fs.readFileSync = ler; delete require.cache[kPG]; }
    }
    /* a rota do painel passa a FICHA da empresa (o servidor de verdade confere o resultado: scripts/teste-acesso-estoquista.js) */
    assert.ok(fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-comuns.js'), 'utf8').includes("require('./painel/painel-galpao').painelDaEmpresa(painelMarca(), { galpao: _cfg.galpao })"), 'a rota do painel não passa a ficha da empresa'); }

  /* ═══ E — a barra anda junto com a ficha ═══ */
  { const nav = fs.readFileSync(path.join(raiz, 'public/comum/nav.js'), 'utf8');
    const ini = nav.indexOf('function itensEstoque() {'), fim = nav.indexOf('\n  }\n', ini) + 5;
    assert.ok(ini > 0 && fim > ini, 'não achei o itensEstoque da barra');
    const itens = (pathname) => new Function('window', nav.slice(ini, fim) + '\nreturn itensEstoque();')({ location: { pathname } });
    const doGalpao = (l) => l.map((d) => d[1]).filter((h) => /\/(enderecos|localizacao|galpao-aprovar)(\?aba=\w*)?$/.test(h));
    for (const [emp, pasta] of EMPRESAS) {
      const ligado = CE.configCheckout(emp).galpao;
      for (const tela of ['/painel', '/dashboard', '/localizacao']) {
        const l = itens('/' + pasta + tela);
        assert.deepStrictEqual(l.filter((d) => doGalpao([d]).length), ligado ? [[require('../lib/checkout/painel/atalhos-galpao').AREA, '/' + pasta + '/localizacao?aba=planta']] : [],
          emp + ': a ficha (lib/checkout/config-empresa) diz galpão ' + (ligado ? 'LIGADO' : 'DESLIGADO') + ' e a barra (public/comum/nav.js) diz outra coisa — religar/desligar é nos DOIS lugares');
        /* fora o galpão, NADA (04/12: o 📱 Estoque (celular) foi desligado — ele gravava no campo Localização do Bling o mesmo
           que o WMS grava; e o da AMB abria o da GOOD) */
        assert.deepStrictEqual(l.filter((d) => !doGalpao([d]).length), [], emp + ': a barra da empresa com outro item além do WMS: ' + JSON.stringify(l));
      }
    }
    /* 04/12 — fora das telas de empresa (o Ponto, as Devoluções, o Frágil…): o 🏭 WMS de CADA empresa com o galpão ligado na ficha
       (o dono: "só o novo WMS nos 3 menus dessas páginas, pra todas lojas"), e nada do Estoque (celular) desligado */
    for (const neutro of ['/dashboard', '/ponto/admin.html', '/fragil', '/girassol/', '/']) {
      const l = itens(neutro);
      assert.deepStrictEqual(l, EMPRESAS.filter(([emp]) => CE.configCheckout(emp).galpao).map(([emp, pasta]) => ['🏭 WMS ' + ({ girassol: 'Girassol', good: 'GOOD', amb: 'AMB' }[emp] || emp), '/' + pasta + '/localizacao?aba=planta']),
        neutro + ': o painel neutro com o WMS de cada empresa ligada (e só elas): ' + JSON.stringify(l));
    } }

  _fim = true;
  console.log('ok — WMS do galpão por ficha da empresa: só a AMB desligada (convenção = ligado); desligada, nenhuma das três peças é montada e os caminhos do WMS respondem "desligado" (com sessão), o painel sai sem os dois botões e a barra sem os atalhos; religar é só a ficha + a barra, e a lib segue das três');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
