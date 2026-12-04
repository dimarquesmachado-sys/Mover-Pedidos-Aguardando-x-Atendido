'use strict';
/* scripts/teste-estoque-celular-descontinuado.js — O 📱 ESTOQUE (CELULAR) DESLIGADO (04/12/2026)

   O dono: "o botão 📱 Estoque (celular) ainda funciona pra efeitos desse nosso WMS agora? … melhor descontinuar e tirar esse
   botão dos menus ali do checkout offline? e também inviabilizar o uso dele? pois ele serve pra informar localização de um
   produto lá dentro do Bling. Mas não diz a posição no porta palete, no prédio". Ele gravava no campo Localização do Bling o
   texto digitado — o mesmo campo que o WMS grava com as posições contadas. Com as rotas de PRODUÇÃO dos dois (estoque/ = GOOD,
   estoque-girassol/ = Girassol):
     A. a tela (o endereço de sempre, e o atalho salvo no celular) é o aviso que leva pro 📍 Mapeamento de Estoque DA EMPRESA;
     B. o salvar (os dois caminhos) recusa ANTES de tudo: não lê o pedido, não procura o produto, não grava no Bling;
     C. a busca e o resto continuam (só leem);
     D. a página do aviso: o caminho do WMS conferido e o nome escapado;
     E. o painel do Checkout Offline (o dono: "tem q ajustar tb o checkout offline, pq lá dentro na separação, tinha como o
        funcionário editar localizações dos produtos a separar"): com o WMS ligado, não pede a localização antes de imprimir,
        a separação fica sem o ✏️ e a busca sem o editar; desligado (a AMB), como era. A rota que grava recusa:
        scripts/teste-rotas-separacao.js. */
const assert = require('assert');
const path = require('path');

const raiz = path.join(__dirname, '..');
const D = require('../lib/estoque-celular-descontinuado');

let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  for (const [pasta, pref, empresa, wms] of [['estoque', '/estoque', 'GOOD', '/good-checkout-offline/localizacao?aba=planta'],
    ['estoque-girassol', '/estoque-girassol', 'Girassol', '/girassol-backup-offline/localizacao?aba=planta']]) {
    /* o Bling da ferramenta: qualquer toque nele é erro (o salvar não pode chegar lá) */
    const BP = require(path.join(raiz, pasta, 'blingProdutos'));
    const tocou = [];
    for (const f of ['resolverProduto', 'atualizarLocalizacao']) {
      const orig = BP[f];
      BP[f] = async (...a) => { tocou.push(f); return orig ? { ok: false, erro: 'teste: o Bling não deveria ser chamado' } : null; };
    }
    let leu = 0;
    const h = require(path.join(raiz, pasta, 'index.js')).routes(async () => { leu++; return { key: 'x', codigo: '463', tipo: 'SKU', novaLocalizacao: 'PRATELEIRA 3' }; });
    const pedir = async (method, url) => {
      const cab = {};
      const res = { _s: 200, _b: '', writeHead(s, h2) { this._s = s; if (h2) for (const k of Object.keys(h2)) cab[k.toLowerCase()] = h2[k]; }, setHeader(k, v) { cab[k.toLowerCase()] = v; }, write(b) { this._b += String(b || ''); }, end(b) { this._b += String(b || ''); } };
      const tratou = await h({ method, url, headers: { 'content-type': 'application/json' } }, res, new URL('http://x' + url));
      let j = null; try { j = JSON.parse(res._b); } catch (e) { /* html */ }
      return { tratou, st: res._s, corpo: res._b, j, cab };
    };
    /* A — a tela */
    let r = await pedir('GET', pref + '/celular');
    assert.deepStrictEqual([r.tratou, r.st, /text\/html/.test(r.cab['content-type'] || ''), r.cab['cache-control']], [true, 410, true, 'no-store'], pasta + ': a tela é o aviso (410, sem cache)');
    assert.ok(r.corpo.includes('📱 O Estoque (celular) foi desligado') && r.corpo.includes('<a class="ir" href="' + wms.replace(/&/g, '&amp;') + '">📍 Abrir o Mapeamento de Estoque</a>') &&
      r.corpo.includes('<div class="emp">' + empresa + '</div>') && !/<script|\/salvar|\/buscar/.test(r.corpo), pasta + ': o aviso leva pro Mapeamento DA ' + empresa + ', sem a tela velha: ' + r.corpo.slice(0, 200));
    r = await pedir('GET', pref);
    assert.deepStrictEqual([r.st, r.cab.location], [302, pref + '/celular'], pasta + ': o endereço curto cai no aviso');
    /* B — o salvar */
    for (const rota of ['/salvar', '/api/salvar']) {
      r = await pedir('POST', pref + rota);
      assert.deepStrictEqual([r.tratou, r.st, r.j, leu, tocou], [true, 410, { ok: false, sucesso: false, descontinuado: true, erro: D.ERRO_SALVAR, mensagem: D.ERRO_SALVAR }, 0, []],
        pasta + rota + ': recusa antes de tudo (sem ler o pedido, sem o Bling)');
    }
    /* C — o resto continua: a busca (sem credencial, o 401 dela — não o aviso de desligado) */
    r = await pedir('GET', pref + '/buscar?tipo=SKU&codigo=463');
    assert.ok(r.tratou && r.st !== 410 && !(r.j && r.j.descontinuado), pasta + ': a busca continua (só lê): HTTP ' + r.st);
  }
  /* D — a página */
  assert.throws(() => D.pagina('GOOD', 'https://outro.site/x'), /caminho do WMS inválido/);
  assert.throws(() => D.pagina('GOOD', '/good-checkout-offline/painel'), /caminho do WMS inválido/);
  assert.ok(D.pagina('<b>X</b>', '/x/localizacao').includes('<div class="emp">&lt;b&gt;X&lt;/b&gt;</div>'), 'o nome escapado');
  assert.ok(/Localização|Mapeamento/.test(D.ERRO_SALVAR) && /nada foi gravado no Bling/.test(D.ERRO_SALVAR), 'o erro do salvar diz que nada foi gravado');

  /* E — o painel */
  { const PG = require('../lib/checkout/painel/painel-galpao');
    const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
    const com = PG.renderizar(marca), sem = PG.renderizar(marca, { galpao: false });
    for (const [nome, h, ligado] of [['ligado', com, true], ['desligado', sem, false]]) {
      assert.ok(h.includes('const WMS_LIGADO = ' + ligado + ';'), nome + ': o painel sabe');
      assert.ok(h.includes("  if(!WMS_LIGADO && faltaLocalizacao()){ abrirPopupLocalizacao(modo); return; }"), 'a localização obrigatória antes de imprimir só sem o WMS');
      assert.ok(h.includes("        (WMS_LIGADO ? '' : '<button class=\"sepedit\" onclick=\"editarLoc('+i+')\" title=\"editar localização\">✏️</button>')+"), 'o ✏️ da separação só sem o WMS');
      assert.ok(h.includes("    (WMS_LIGADO\n      ? '<div class=\"bloc bloc-wms\">📍 A posição se lança no Mapeamento de Estoque (WMS) — o Bling recebe de lá</div>'\n      : '<div class=\"bloc\">'+\n      '<label>✏️ Editar localização (salva no Bling)</label>'"), 'o editar da busca só sem o WMS');
    }
    /* o liga/desliga sai da ficha da empresa, na rota do painel (a AMB desligada) */
    assert.ok(require('fs').readFileSync(path.join(raiz, 'lib/checkout/rotas-comuns.js'), 'utf8').includes("require('./painel/painel-galpao').painelDaEmpresa(painelMarca(), { galpao: _cfg.galpao })"), 'a rota do painel passa a ficha'); }

  _fim = true;
  console.log('ok — o 📱 Estoque (celular) desligado nos dois (GOOD e Girassol): a tela leva pro Mapeamento da empresa, o salvar recusa sem tocar no Bling, a busca continua');
  process.exit(0);   /* (os módulos das duas ferramentas ligam relógios ao carregar — a limpeza das sessões —, que seguram o processo) */
})().catch((e) => { console.error('FALHOU:', e && e.stack ? e.stack : e); process.exit(1); });
