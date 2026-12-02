'use strict';
/* O PAINEL SE ATUALIZA SOZINHO (02/12/2026). O dono, com o print do computador do estoquista ainda com os botões de antes
   ("ui b113" — o painel aberto antes da atualização da véspera, que já tinha um botão só): "tem q mudar o nome do botão…
   o botão Localização some. Fica só 1 botão pra esse grupo. ver nos demais funcionários e no da girassol tb".
   A. a impressão digital: o painel montado leva a dele (12 hex), a mesma pro mesmo painel, outra quando muda a empresa ou
      o liga/desliga do galpão; é o sha1 do painel com a marca no lugar (qualquer mudança no que a página tem dá outra)
   B. a /lista (a rota de produção) diz a do painel que o GET /painel entrega; sem a marca, null
   C. a página (as funções de produção, recortadas do modelo): versão igual = nada; diferente com a tela livre = recarrega,
      uma vez por versão; com pedido aberto, caixa aberta, busca preenchida ou campo digitado = só o aviso; recarregou e
      voltou a velha = aviso de Ctrl+Shift+R, sem recarregar de novo; sem como guardar = aviso, sem recarregar.
      Codex #1082: a gaveta da separação aberta (a localização sendo editada — apagada ou com o foco fora), a foto aberta e
      a tela de entrar com a senha digitada também são tela ocupada, com ou sem o foco num campo
   D. a ligação: a conferência vem depois de cada /lista desenhar a fila, nas três empresas; o trecho mora em
      painel-atualiza-sozinho.js (o modelo passaria do teto de ~3.000 linhas) e entra uma vez, no lugar do marcador */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const PG = require('../lib/checkout/painel/painel-galpao');
const marca = (pasta) => require(path.join(raiz, pasta, 'painel-marca.js'));

/* ═══ A ═══ */
const gira = PG.renderizar(marca('girassol-backup-offline')), v = PG.versaoDoPainel(gira);
assert.ok(/^[0-9a-f]{12}$/.test(v), 'a impressão digital: ' + v);
assert.strictEqual(PG.versaoDoPainel(PG.renderizar(marca('girassol-backup-offline'))), v, 'o mesmo painel, a mesma');
assert.strictEqual(crypto.createHash('sha1').update(gira.replace("const PAINEL_VERSAO = '" + v + "';", "const PAINEL_VERSAO = '__PAINEL_VERSAO__';")).digest('hex').slice(0, 12), v, 'é o sha1 do painel com a marca no lugar');
const vs = ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline'].map((p) => PG.versaoDoPainel(PG.renderizar(marca(p))));
assert.strictEqual(new Set(vs).size, 3, 'cada empresa a sua');
assert.notStrictEqual(PG.versaoDoPainel(PG.renderizar(marca('girassol-backup-offline'), { galpao: false })), v, 'sem o galpão, outra');
assert.ok(!gira.includes('__PAINEL_VERSAO__') && gira.split("const PAINEL_VERSAO = '").length === 2, 'a marca sai trocada, uma vez');
assert.deepStrictEqual([PG.versaoDoPainel(''), PG.versaoDoPainel(null), PG.versaoDoPainel("const PAINEL_VERSAO = '__PAINEL_VERSAO__';")], [null, null, null]);
assert.strictEqual(PG.painelDaEmpresa(marca('good-checkout-offline')), PG.painelDaEmpresa(marca('good-checkout-offline')), 'o painel servido é montado uma vez por processo (a versão não muda sozinha)');

(async () => {
  /* ═══ B ═══ a /lista de produção */
  const { criarRotasComuns, PECAS } = require('../lib/checkout/rotas-comuns');
  const lista = async (pm) => {
    const o = { prefixo: '/x', tag: 'T', empresa: 'girassol' };
    for (const k of PECAS) o[k] = () => undefined;
    let resp = null;
    Object.assign(o, { CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conf.json', manifest: () => ({}), salvarManifest() {}, lerReservas: () => ({}), readJson: (f, d) => d,
      json: (res, code, body) => { resp = body; } }, pm === undefined ? {} : { painelMarca: pm });
    const R = criarRotasComuns(o);
    await R.handle({ method: 'GET', headers: {} }, {}, '/x/lista', 'GET', new URL('http://h/x/lista'));
    return resp;
  };
  const cfg = require('../lib/checkout/config-empresa').configCheckout('girassol');
  const r1 = await lista(() => marca('girassol-backup-offline'));
  assert.strictEqual(r1.painel_versao, PG.versaoDoPainel(PG.painelDaEmpresa(marca('girassol-backup-offline'), { galpao: cfg.galpao })), 'a /lista diz a do painel que o /painel entrega');
  assert.strictEqual((await lista(() => undefined)).painel_versao, null, 'sem a marca: null (a página não faz nada)');

  /* ═══ C ═══ as funções de produção da página */
  const modelo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
  const codigo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-atualiza-sozinho.js'), 'utf8');
  assert.ok(codigo.includes('function painelOcupado(){') && codigo.includes('function verVersaoDoPainel(v){') && codigo.includes('function avisoPainelNovo(txt){'), 'as funções no arquivo delas');
  const rodar = (o) => {
    const corpo = [], guardado = Object.assign({}, o.guardado), els = {};
    const cl = (...tem) => ({ contains: (c) => tem.includes(c) });
    const fixos = {
      sep: { classList: o.sep ? cl('sep', 'on') : cl('sep') },
      lightbox: { classList: o.foto ? cl('lightbox', 'show') : cl('lightbox') },
      loginback: { classList: o.login ? cl('loginback') : cl('loginback', 'hide') },
      loginSenha: { value: (o.login && o.login.senha) || o.senhaFicou || '' },
    };
    const doc = {
      activeElement: o.foco || null,
      createElement: () => { const e = { remove() { delete els[e.id]; corpo.splice(corpo.indexOf(e), 1); }, setAttribute(k, x) { this[k] = x; } }; return e; },
      body: { appendChild: (e) => { els[e.id] = e; corpo.push(e); } },
    };
    const c = {
      document: doc, recarregou: 0, location: { reload() { c.recarregou++; } }, pedidoAtual: o.pedido || null,
      modalAberto: () => !!o.modal,
      $: (id) => (id === 'busca' ? { value: o.busca || '' } : (o.semFixos ? null : fixos[id]) || els[id] || null),
      sessionStorage: o.semGuarda ? { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } }
        : o.semLer ? { getItem() { throw new Error('não lê'); }, setItem: (k, x) => { guardado[k] = String(x); } }
        : { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, x) => { if (o.semGravar) throw new Error('cheio'); guardado[k] = String(x); } },
    };
    vm.createContext(c);
    vm.runInContext("const PAINEL_VERSAO = 'aaaaaaaaaaaa';\n" + codigo + '\nthis.ver = verVersaoDoPainel;', c);
    return { c, guardado, aviso: () => (els.painelNovo ? els.painelNovo.textContent : null), els, corpo };
  };
  let t = rodar({});
  t.c.ver('aaaaaaaaaaaa'); t.c.ver(null); t.c.ver(undefined);
  assert.deepStrictEqual([t.c.recarregou, t.aviso()], [0, null], 'a mesma versão (ou nenhuma): nada');
  t.c.ver('bbbbbbbbbbbb');
  assert.deepStrictEqual([t.c.recarregou, t.guardado.painel_recarregou_para], [1, 'bbbbbbbbbbbb'], 'versão nova com a tela livre: recarrega e guarda pra qual');
  t = rodar({ guardado: { painel_recarregou_para: 'bbbbbbbbbbbb' } });
  t.c.ver('bbbbbbbbbbbb');
  assert.deepStrictEqual([t.c.recarregou, t.aviso()], [0, '🔄 Saiu versão nova do painel e ela não carregou sozinha — aperte Ctrl + Shift + R'], 'já recarregou pra essa e voltou a velha: não recarrega de novo');
  t.c.ver('cccccccccccc');
  assert.strictEqual(t.c.recarregou, 1, 'outra versão mais nova ainda: tenta de novo, uma vez');
  for (const [o, nome] of [[{ pedido: { id: 1 } }, 'pedido aberto'], [{ modal: true }, 'caixa aberta'], [{ busca: ' 123 ' }, 'busca preenchida'],
    [{ foco: { tagName: 'INPUT', value: 'x' } }, 'campo digitado'], [{ foco: { tagName: 'TEXTAREA', value: 'obs' } }, 'texto digitado'],
    /* Codex #1082: a localização sendo editada na gaveta — apagada (o campo com o foco, vazio) ou com o foco fora dele */
    [{ sep: true, foco: { tagName: 'INPUT', value: '' } }, 'gaveta da separação com a localização apagada'], [{ sep: true }, 'gaveta da separação, o foco fora do campo'],
    [{ foto: true }, 'a foto aberta'], [{ login: { senha: 'x' } }, 'a tela de entrar com a senha digitada']]) {
    t = rodar(o); t.c.ver('bbbbbbbbbbbb');
    assert.deepStrictEqual([t.c.recarregou, t.aviso(), t.guardado.painel_recarregou_para], [0, '🔄 Saiu versão nova do painel — ela entra sozinha quando a tela ficar livre', undefined], nome + ': só o aviso');
  }
  t = rodar({ foco: { tagName: 'INPUT', value: '' } }); t.c.ver('bbbbbbbbbbbb');
  assert.strictEqual(t.c.recarregou, 1, 'campo com o foco mas vazio (o de bipar): a tela está livre');
  t = rodar({ login: {} }); t.c.ver('bbbbbbbbbbbb');
  assert.strictEqual(t.c.recarregou, 1, 'a tela de entrar sem nada digitado: livre (volta a mesma tela, já nova)');
  t = rodar({ senhaFicou: 'x' }); t.c.ver('bbbbbbbbbbbb');
  assert.strictEqual(t.c.recarregou, 1, 'já entrou (a tela de entrar escondida, com a senha ainda no campo): livre');
  t = rodar({ semFixos: true }); t.c.ver('bbbbbbbbbbbb');
  assert.strictEqual(t.c.recarregou, 1, 'sem gaveta, foto nem tela de entrar na página: livre (não quebra)');
  t = rodar({ semGuarda: true }); t.c.ver('bbbbbbbbbbbb');
  assert.deepStrictEqual([t.c.recarregou, t.aviso()], [0, '🔄 Saiu versão nova do painel — aperte Ctrl + Shift + R'], 'sem como guardar: nunca recarrega (podia virar um atrás do outro)');
  t = rodar({ semLer: true }); t.c.ver('bbbbbbbbbbbb'); t.c.ver('bbbbbbbbbbbb');
  assert.deepStrictEqual([t.c.recarregou, t.aviso()], [0, '🔄 Saiu versão nova do painel — aperte Ctrl + Shift + R'], 'grava mas não lê: não sabe se já recarregou — nunca recarrega (seria um atrás do outro)');
  t = rodar({ semGravar: true }); t.c.ver('bbbbbbbbbbbb');
  assert.deepStrictEqual([t.c.recarregou, t.aviso()], [0, '🔄 Saiu versão nova do painel — aperte Ctrl + Shift + R'], 'não conseguiu gravar: não recarrega');
  /* o aviso some quando a versão volta a bater; aparece uma vez só */
  t = rodar({ pedido: { id: 1 } }); t.c.ver('bbbbbbbbbbbb'); t.c.ver('bbbbbbbbbbbb');
  assert.deepStrictEqual([Object.keys(t.els).length, t.corpo.length], [1, 1], 'um aviso só');
  assert.strictEqual(t.els.painelNovo.role, 'status');
  t.c.ver('aaaaaaaaaaaa');
  assert.strictEqual(t.aviso(), null, 'versão igual de novo: o aviso some');

  /* ═══ D ═══ a ligação */
  assert.ok(modelo.includes("    renderChips();\n    renderLista();\n    verVersaoDoPainel(d.painel_versao);   /* 02/12: saiu painel novo? se atualiza sozinho */\n  }catch(e){"), 'a conferência vem depois de a /lista desenhar a fila');
  assert.strictEqual(modelo.split('verVersaoDoPainel(').length - 1, 1, 'no modelo, UMA chamada (a função vem do arquivo dela)');
  assert.ok(modelo.split('\n').length < 3000, 'o modelo abaixo do teto de ~3.000 linhas');
  assert.strictEqual(modelo.split('/*{{PAINEL_ATUALIZA}}*/').length, 2, 'o marcador, uma vez');
  for (const p of ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline']) {
    const h = PG.renderizar(marca(p));
    assert.ok(h.includes(codigo) && h.split('function verVersaoDoPainel(v){').length === 2 && h.split('verVersaoDoPainel(').length === 3 && !h.includes('{{PAINEL_ATUALIZA}}') &&
      h.indexOf(codigo) < h.indexOf('\nasync function carregarLista(){') && /const PAINEL_VERSAO = '[0-9a-f]{12}';/.test(h), p + ': o trecho inteiro, uma vez, antes do carregarLista');
  }

  console.log('✓ teste-painel-atualiza-sozinho: o painel aberto há dias percebe a versão nova pela /lista e se recarrega sozinho com a tela livre — uma vez por versão; ocupado, só o aviso');
})().catch((e) => { console.error(e); process.exit(1); });
