'use strict';
/* 11/12 (passo 8 do WMS) — 📋 AS TAREFAS DO ESTOQUISTA no checkout (lib/checkout/painel/painel-tarefas.js, executado com o que o
   painel declara simulado e uma página de mentira). Prova:
   A. com o WMS desligado, ou sem operador, nada (nem o botão, nem a consulta);
   B. o botão: quantas são pra mim (as minhas e as livres) e o SINAL das novas; a 🔴 numa faixa no alto, na hora (escapada);
   C. com a fila de pedidos vazia, as tarefas no lugar do "nenhum pedido" (até 5);
   D. a lista: abrir apaga o sinal (o visto); os botões de cada uma (pegar, soltar, ✅, o ↗ da do sistema); o feito da com posição
      pede o bipe (vazio não manda; o erro limpa o campo); o clique duplo manda uma vez; o erro do servidor aparece;
   E. o admin: cria (os nomes do login, uma consulta só; o recibo da ação — sem resposta, o Criar de novo manda o mesmo envio),
      cancela (com o "tem certeza"), vê as feitas;
   F. de minuto em minuto com a página à vista; o painel das três empresas leva o trecho;
   G. (12/12, o dono: "ve de permitir abrir as tarefas ali do lado esquerdo clicando em cima … deixa aquele marcador Vermelho … Pois o
      funcinário abre uma vez, já some") o número do botão é vermelho enquanto houver tarefa pra mim, mesmo depois de abrir; tocar numa
      tarefa da fila vazia abre a lista NELA (marcada, e rola até ela uma vez só). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-tarefas.js'), 'utf8');
let _fim = false;
process.on('exit', (c) => { if (c === 0 && !_fim) { console.error('o teste parou no meio (promessa que nunca resolveu)'); process.exitCode = 1; } });
const folga = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

function montar(o) {
  o = o || {};
  const els = new Map(), obs = { gets: [], posts: [], toasts: [], confirma: [], timers: [], docOuv: {}, rolou: [] };
  class El {
    constructor(tag) { this.tag = tag; this.style = {}; this.hidden = false; this.value = ''; this._h = ''; this.focos = 0; this.ouvintes = {}; this.title = ''; }
    set innerHTML(h) { this._h = String(h); for (const m of this._h.matchAll(/id="([A-Za-z]+)"/g)) { const e = new El('x'); e.id = m[1]; els.set(m[1], e); } }
    get innerHTML() { return this._h; }
    addEventListener(k, f) { this.ouvintes[k] = f; }
    focus() { this.focos++; }
    remove() { if (els.get(this.id) === this) els.delete(this.id); this.removido = true; }
    /* (12/12) as tarefas desenhadas, com o data-tf de cada uma (o HTML decodificado, como o navegador) e o rolar até ela */
    querySelectorAll(sel) {
      if (sel !== '.tf-it') throw new Error('seletor não simulado: ' + sel);
      return [...this._h.matchAll(/<div class="tf-it[^"]*"(?: data-tf="([^"]*)")?/g)].map((m) => {
        const tf = m[1] == null ? undefined : m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
        return { dataset: tf === undefined ? {} : { tf }, scrollIntoView: (o) => obs.rolou.push([tf, JSON.parse(JSON.stringify(o))]) };   /* (o objeto é de outro contexto: a cópia compara) */
      });
    }
  }
  const bt = new El('button'); bt.id = 'btTarefas'; bt.style.display = 'none'; els.set('btTarefas', bt);
  const reg = (e) => { if (e.id) els.set(e.id, e); return e; };
  const document = { getElementById: (id) => els.get(id) || null, createElement: (t) => new El(t), head: { appendChild: reg }, body: { firstChild: null, insertBefore: reg, appendChild: reg },
    hidden: false, addEventListener: (k, f) => { obs.docOuv[k] = f; } };
  const resp = (u) => (typeof o.get === 'function' ? o.get(u) : o.get);
  const ctx = {
    document, console, String, Promise, Math, Date, JSON, Array, Object, Number,
    WMS_LIGADO: o.wms !== false, opAtual: () => (o.op === undefined ? 'ana' : o.op),
    esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    toast: (t, ms) => obs.toasts.push([t, ms]), confirm: (t) => { obs.confirma.push(t); return o.confirma !== false; },
    api: async (u) => { obs.gets.push(u); if (o.seguraGet) await o.seguraGet; if (u === '/emp/operadores') return { operadores: ['ana', 'Lucas'] }; const r = resp(u); return r == null ? r : JSON.parse(JSON.stringify(r)); },   /* (uma resposta nova a cada consulta, como a rede) */
    postJson: async (u, b) => { obs.posts.push([u, JSON.parse(JSON.stringify(b))]);   /* (o objeto da página é de outro contexto: a cópia compara) */ if (o.seguraPost) await o.seguraPost; const r = (o.post && o.post(u, b)) || { ok: true }; return r; },
    setInterval: (f, ms) => { obs.timers.push([f, ms]); return 1; },
  };
  vm.createContext(ctx);
  vm.runInContext(SRC.split('{{PREFIXO}}').join('/emp'), ctx);
  return { f: ctx, els, obs, o, bt, el: (id) => els.get(id) || null };
}
const T = (id, prioridade, estado, x) => Object.assign({ id, prioridade, estado, titulo: 'tarefa ' + id, origem: 'admin', criada_em: '2026-12-11T11:00:00.000Z' }, x || {});
const LISTA = { ok: true, novas: 2, admin: false, avisos: [], tarefas: [
  T('Tu', 'vermelha', 'livre', { titulo: 'descer <b>a</b> caixa', posicao: 'A-08-05-01' }),
  T('Tm', 'amarela', 'minha', { pegou: { quem: 'ana' } }),
  T('sis:rc:A-01-01-01|P1', 'amarela', 'livre', { origem: 'sistema', link: '/emp/localizacao?pos=A-01-01-01', detalhe: 'a separação não achou' }),
  T('To', 'verde', 'de_outro', { pegou: { quem: 'Lucas' } }),
  T('Tp', 'verde', 'minha', { posicao: 'A-02-01-01', pegou: { quem: 'ana' } }),
] };

(async () => {
  /* ═══ A ═══ */
  let n = montar({ wms: false, get: LISTA }); await folga();
  assert.deepStrictEqual([n.obs.gets, n.obs.timers.length, n.bt.style.display, n.f.tarefasNoVazio()], [[], 0, 'none', ''], 'WMS desligado: nada');
  await n.f._tfCarregar();
  assert.deepStrictEqual(n.obs.gets, [], 'WMS desligado: nem chamada direto ela consulta');
  n = montar({ op: '', get: LISTA }); await folga();
  assert.deepStrictEqual([n.obs.gets, n.bt.style.display], [[], 'none'], 'sem operador: não consulta');

  /* ═══ B — o botão e a faixa ═══ */
  n = montar({ get: LISTA }); await folga();
  assert.deepStrictEqual(n.obs.gets, ['/emp/galpao-tarefas']);
  assert.deepStrictEqual([n.bt.style.display, n.bt.innerHTML], ['', '📋 Tarefas<span class="tf-n">4</span><span class="tf-sinal" title="2 nova(s)"></span>'], 'o número (sem a do Lucas) e o sinal');
  assert.strictEqual(n.bt.title, '4 tarefa(s) do galpão — 2 nova(s)');
  assert.deepStrictEqual([!!n.el('tfFaixa'), n.el('tfFaixa').innerHTML], [true, '<span>🔴 Tarefa urgente: descer &lt;b&gt;a&lt;/b&gt; caixa</span><button class="btn sm" onclick="abrirTarefas()">Ver</button>'], 'a 🔴 na hora, escapada');
  assert.ok(n.el('tfCss'), 'o estilo entra');
  /* sem 🔴 (ou ela com outro): a faixa sai; sem novas: sem o sinal */
  n.o.get = Object.assign({}, LISTA, { novas: 0, tarefas: LISTA.tarefas.slice(1).concat([T('Tx', 'vermelha', 'de_outro', { pegou: { quem: 'Lucas' } })]) });
  const faixa = n.el('tfFaixa');
  await n.f._tfCarregar();
  assert.deepStrictEqual([faixa.removido, n.el('tfFaixa'), n.bt.innerHTML], [true, null, '📋 Tarefas<span class="tf-n">3</span>'], 'sem 🔴 pra mim: sem faixa; sem novas: sem sinal');
  n.o.get = { ok: true, novas: 0, tarefas: [] }; await n.f._tfCarregar();
  assert.deepStrictEqual([n.bt.innerHTML, n.bt.title], ['📋 Tarefas', 'nenhuma tarefa do galpão agora']);
  /* a consulta que falha: o botão fica com o que sabia */
  n.o.get = { ok: false, erro: 'não consegui ler as tarefas do galpão' }; await n.f._tfCarregar();
  assert.strictEqual(n.bt.innerHTML, '📋 Tarefas', 'a consulta que falha: o botão fica');

  /* ═══ C — a fila vazia ═══ */
  n = montar({ get: LISTA }); await folga();
  let v = n.f.tarefasNoVazio();
  assert.ok(v.startsWith('<div class="tf-vazio"><h4>📋 Sem pedidos agora — tarefas do galpão (4)</h4>') && v.includes('🔴 descer &lt;b&gt;a&lt;/b&gt; caixa') && v.includes('<div class="tf-sub">com você</div>') &&
    !v.includes('tarefa To') && v.endsWith('<button class="btn sec sm" onclick="abrirTarefas()">Ver as tarefas</button></div>'), v);
  n.o.get = Object.assign({}, LISTA, { tarefas: [1, 2, 3, 4, 5, 6, 7].map((i) => T('T' + i, 'verde', 'livre')) }); await n.f._tfCarregar();
  v = n.f.tarefasNoVazio();
  assert.deepStrictEqual([(v.match(/class="tf-it /g) || []).length, v.includes('(7)'), v.includes('tarefa T6')], [5, true, false], 'até 5, com o total');
  n.o.get = { ok: true, novas: 0, tarefas: [T('To', 'verde', 'de_outro')] }; await n.f._tfCarregar();
  assert.strictEqual(n.f.tarefasNoVazio(), '', 'só a de outro: nada');

  /* ═══ D — a lista ═══ */
  n = montar({ get: LISTA }); await folga();
  n.obs.gets.length = 0;
  await n.f.abrirTarefas(); await folga();
  assert.deepStrictEqual([n.el('tfFundo').hidden, n.obs.posts, n.obs.gets], [false, [['/emp/galpao-tarefas-visto', {}]], ['/emp/galpao-tarefas']], 'abrir: o visto e a lista');
  let h = n.el('tfCorpo').innerHTML;
  const bloco = (id) => { const i = h.indexOf('tarefa ' + id), j = h.indexOf('<div class="tf-it', i); return h.slice(h.lastIndexOf('<div class="tf-it', i), j < 0 ? h.length : j); };
  assert.ok(!h.includes('+ Nova tarefa') && !h.includes('Ver as feitas'), 'não é admin: sem criar e sem as feitas');
  assert.ok(bloco('Tm').includes("_tfAcao('soltar','Tm')") && bloco('Tm').includes("_tfFeito('Tm')") && !bloco('Tm').includes("'pegar'") && bloco('Tm').includes('<b>com você</b>'), 'a minha: soltar e ✅');
  assert.ok(bloco('sis:rc').includes('href="/emp/localizacao?pos=A-01-01-01"') && bloco('sis:rc').includes("_tfAcao('pegar','sis:rc:A-01-01-01|P1')") && !bloco('sis:rc').includes('_tfFeito') && bloco('sis:rc').includes('some sozinha quando for feita'), 'a do sistema: o ↗, pegar, sem ✅');
  assert.ok(!bloco('To').includes('<button') && bloco('To').includes('com Lucas') && bloco('To').includes('class="tf-it verde de_outro"'), 'a de outro: sem botão');
  assert.ok(bloco('Tp').includes("_tfBipar('Tp')") && bloco('Tp').includes('📍 A-02-01-01'), 'a com posição: o ✅ pede o bipe');
  assert.ok(h.indexOf('tarefa Tu') < 0 && h.includes('descer &lt;b&gt;a&lt;/b&gt; caixa'), 'escapada');
  /* pegar: manda e recarrega */
  n.obs.gets.length = 0;
  await n.f._tfAcao('pegar', 'Tu'); await folga();
  assert.deepStrictEqual([n.obs.posts.slice(-1)[0], n.obs.gets], [['/emp/galpao-tarefas-pegar', { id: 'Tu' }], ['/emp/galpao-tarefas']]);
  /* o erro do servidor: aparece, e não recarrega */
  n.o.post = (u) => (/pegar/.test(u) ? { ok: false, erro: 'essa tarefa está com Lucas' } : null);
  n.obs.gets.length = 0; await n.f._tfAcao('pegar', 'Tu');
  assert.deepStrictEqual([n.el('tfMsg').textContent, n.obs.gets], ['⚠️ essa tarefa está com Lucas', []]);
  n.o.post = () => { throw new Error('rede'); };
  await n.f._tfAcao('soltar', 'Tm');
  assert.strictEqual(n.el('tfMsg').textContent, '⚠️ sem rede — tente de novo');
  n.o.post = null;
  /* o feito com posição: o campo do bipe; vazio não manda; o erro limpa; o certo marca */
  n.f._tfBipar('Tp');
  h = n.el('tfCorpo').innerHTML;
  assert.ok(h.includes('<input id="tfBipe" placeholder="bipe a etiqueta de A-02-01-02"') === false && h.includes('<input id="tfBipe" placeholder="bipe a etiqueta de A-02-01-01"') && n.el('tfBipe').focos === 1, 'o campo do bipe, com o foco');
  const nP = n.obs.posts.length;
  await n.f._tfFeito('Tp');
  assert.deepStrictEqual([n.obs.posts.length, n.el('tfMsg').textContent], [nP, '⚠️ bipe a etiqueta da posição'], 'vazio: não manda');
  n.el('tfBipe').value = ' A-01-01-01 ';
  n.o.post = (u) => (/feito/.test(u) ? { ok: false, erro: 'a posição bipada (A-01-01-01) não é a da tarefa (A-02-01-01) — nada foi marcado' } : null);
  await n.f._tfFeito('Tp');
  assert.deepStrictEqual([n.obs.posts.slice(-1)[0], n.el('tfMsg').textContent, n.el('tfBipe').value, n.el('tfBipe').focos >= 1], [['/emp/galpao-tarefas-feito', { id: 'Tp', bipe: 'A-01-01-01' }], '⚠️ a posição bipada (A-01-01-01) não é a da tarefa (A-02-01-01) — nada foi marcado', '', true]);
  /* (Codex #1232) a atualização de minuto em minuto não apaga o bipe que está sendo digitado; o de outra tarefa não vem junto */
  n.o.post = null; n.el('tfBipe').value = 'A-02-0';
  await n.f._tfCarregar();
  assert.deepStrictEqual([n.el('tfBipe').value, n.el('tfBipe').focos], ['A-02-0', 1], 'a atualização: o bipe fica (e o foco nele)');
  n.f._tfBipar('Tu'); assert.strictEqual(n.el('tfBipe').value, '', 'o bipe de outra tarefa não vem junto');
  n.f._tfBipar('Tp'); assert.strictEqual(n.el('tfBipe').value, '');
  /* o erro com a lista redesenhada durante a espera: limpa o campo de AGORA */
  { let solta; n.o.seguraPost = new Promise((ok2) => { solta = ok2; });
    n.el('tfBipe').value = 'A-09-09-09'; n.o.post = (u) => (/feito/.test(u) ? { ok: false, erro: 'x' } : null);
    const p = n.f._tfFeito('Tp'); await folga(); await n.f._tfCarregar();
    assert.strictEqual(n.el('tfBipe').value, 'A-09-09-09', 'redesenhou na espera: o bipe veio junto');
    solta(); await p; n.o.seguraPost = null;
    assert.deepStrictEqual([n.el('tfBipe').value, n.el('tfMsg').textContent], ['', '⚠️ x'], 'o erro limpa o campo de agora'); }
  n.o.post = null; n.el('tfBipe').value = 'LOC-123';
  await n.f._tfFeito('Tp'); await folga();
  assert.deepStrictEqual([n.obs.posts.slice(-1)[0], n.obs.toasts.slice(-1)[0], n.el('tfCorpo').innerHTML.includes('id="tfBipe"')], [['/emp/galpao-tarefas-feito', { id: 'Tp', bipe: 'LOC-123' }], ['✅ tarefa feita', 2500], false]);
  /* sem posição: o ✅ direto */
  await n.f._tfFeito('Tm'); await folga();
  assert.deepStrictEqual(n.obs.posts.slice(-1)[0], ['/emp/galpao-tarefas-feito', { id: 'Tm' }]);
  /* o clique duplo: uma vez */
  { let solta; n.o.seguraPost = new Promise((r) => { solta = r; }); const antes = n.obs.posts.length;
    const p1 = n.f._tfAcao('pegar', 'Tu'), p2 = n.f._tfAcao('pegar', 'Tu'), q = n.f._tfFeito('Tm');
    solta(); await p1; await p2; await q; n.o.seguraPost = null;
    assert.deepStrictEqual(n.obs.posts.slice(antes), [['/emp/galpao-tarefas-pegar', { id: 'Tu' }]], 'o segundo clique (e o ✅ no meio) não mandou nada'); }
  /* fechar; o toque no fundo fecha */
  n.f.fecharTarefas(); assert.strictEqual(n.el('tfFundo').hidden, true);
  await n.f.abrirTarefas(); const fundo = n.el('tfFundo');
  fundo.ouvintes.click({ target: {} }); assert.strictEqual(fundo.hidden, false, 'o toque dentro não fecha');
  fundo.ouvintes.click({ target: fundo }); assert.strictEqual(fundo.hidden, true, 'o toque no fundo fecha');
  /* o erro e os avisos aparecem na lista; o visto que falha não apaga o sinal */
  n.o.get = Object.assign({}, LISTA, { avisos: ['as posições pra recontar não carregaram: x'] });
  n.o.post = (u) => (/visto/.test(u) ? { ok: false, erro: 'x' } : null);
  await n.f.abrirTarefas();
  assert.ok(n.el('tfCorpo').innerHTML.includes('<div class="tf-msg">⚠️ as posições pra recontar não carregaram: x</div>') && n.bt.innerHTML.includes('tf-sinal'), 'o aviso; o sinal fica');
  n.o.get = { ok: false, erro: 'não consegui ler as tarefas do galpão' }; await n.f._tfCarregar();
  assert.ok(n.el('tfCorpo').innerHTML.includes('⚠️ não consegui ler as tarefas do galpão'));
  n.o.post = null;
  /* o sinal segue o visto, não a próxima consulta: com a lista falhando, o visto que falhou deixa o sinal; o que deu certo apaga */
  n = montar({ get: LISTA }); await folga();
  n.o.get = { ok: false, erro: 'x' }; n.o.post = (u) => (/visto/.test(u) ? { ok: false, erro: 'x' } : null);
  await n.f.abrirTarefas();
  assert.ok(n.bt.innerHTML.includes('tf-sinal'), 'o visto que falhou: o sinal fica');
  n.o.post = null; await n.f.abrirTarefas();
  assert.strictEqual(n.bt.innerHTML, '📋 Tarefas<span class="tf-n">4</span>', 'o visto que deu certo: o sinal apaga');

  /* ═══ E — o admin ═══ */
  const ADM = Object.assign({}, LISTA, { admin: true, feitas: [T('Tf', 'verde', null, { criada_em: new Date(Date.now() - 2100000).toISOString(), feita: { quem: 'bia', em: new Date(Date.now() - 600000).toISOString() } }), T('Tc', 'verde', null, { cancelada: { quem: 'chefe', em: new Date().toISOString() } })] });
  n = montar({ get: ADM }); await folga(); await n.f.abrirTarefas();
  h = n.el('tfCorpo').innerHTML;
  assert.ok(h.includes('onclick="_tfNova()">+ Nova tarefa</button>') && h.includes("_tfAcao('cancelar','Tm')") && !h.includes("_tfAcao('cancelar','sis:") && h.includes("_tfAcao('soltar','To')") && h.includes('✅ Ver as feitas (7 dias)'), 'o admin: criar, cancelar (não a do sistema), soltar a de outro');
  await n.f._tfNova(); await n.f._tfNova();
  assert.deepStrictEqual([n.obs.gets.filter((u) => u === '/emp/operadores').length, n.el('tfCorpo').innerHTML.includes('<option value="Lucas">Lucas</option>'), n.el('tfTitulo').focos], [1, true, 1], 'os nomes do login (uma consulta só)');
  /* (Codex #1232) o que o admin está escrevendo sobrevive à atualização da lista */
  const CAMPOS = ['tfTitulo', 'tfPrio', 'tfPara', 'tfPos', 'tfSku'];
  CAMPOS.forEach((k, i) => { n.el(k).value = ['descer', 'vermelha', 'Lucas', 'A-0', 'P'][i]; });
  await n.f._tfCarregar();
  assert.deepStrictEqual(CAMPOS.map((k) => n.el(k).value), ['descer', 'vermelha', 'Lucas', 'A-0', 'P'], 'a atualização não apaga o formulário');
  CAMPOS.forEach((k) => { n.el(k).value = ''; });
  await n.f._tfCriar();
  assert.deepStrictEqual([n.el('tfMsg').textContent, n.obs.posts.filter((p) => /criar/.test(p[0])).length], ['⚠️ escreva o que é pra fazer', 0]);
  n.el('tfTitulo').value = ' juntar '; n.el('tfPrio').value = 'vermelha'; n.el('tfPos').value = 'A-08-05-01'; n.el('tfSku').value = 'P1'; n.el('tfPara').value = 'Lucas';
  n.o.post = (u) => (/criar/.test(u) ? { ok: false, erro: 'A-99 não está cadastrado' } : null);
  await n.f._tfCriar();
  const env0 = n.obs.posts.slice(-1)[0][1].envio;
  assert.deepStrictEqual([n.obs.posts.slice(-1)[0], n.el('tfMsg').textContent, !!n.el('tfTitulo'), /^tf-[a-z0-9]+-[a-z0-9]{6,}$/.test(env0)],
    [['/emp/galpao-tarefas-criar', { titulo: 'juntar', prioridade: 'vermelha', posicao: 'A-08-05-01', sku: 'P1', para: 'Lucas', envio: env0 }], '⚠️ A-99 não está cadastrado', true, true]);
  /* (Codex, revisão de 11/12 — item 7) a resposta que se perdeu: "pode ter sido criada", o formulário fica, e o Criar de novo manda o
     MESMO envio — o servidor devolve a que já tinha criado; o formulário aberto de novo (outra ação) é outro envio */
  n.o.post = () => { throw new Error('Failed to fetch'); };
  await n.f._tfCriar();
  assert.deepStrictEqual([n.obs.posts.slice(-1)[0][1].envio, n.el('tfMsg').textContent, !!n.el('tfTitulo')],
    [env0, '⚠️ ficou sem resposta — pode ter sido criada: toque Criar tarefa de novo pra conferir (não cria outra)', true], 'sem resposta: o formulário fica');
  /* fechar o formulário (Cancelar) e abrir de novo é OUTRA ação: outro envio (o admin decidiu criar de novo) */
  { const n2 = montar({ get: ADM }); await folga(); await n2.f.abrirTarefas(); await n2.f._tfNova();
    n2.el('tfTitulo').value = 'juntar'; n2.o.post = () => { throw new Error('Failed to fetch'); };
    await n2.f._tfCriar(); const e1 = n2.obs.posts.slice(-1)[0][1].envio;
    vm.runInContext('_tfCriando=false;_tfDesenhar()', n2.f);   /* (o Cancelar do formulário) */
    await n2.f._tfNova(); n2.el('tfTitulo').value = 'juntar'; n2.o.post = null;
    await n2.f._tfCriar(); const e2 = n2.obs.posts.slice(-1)[0][1].envio;
    assert.ok(/^tf-/.test(e1) && /^tf-/.test(e2) && e1 !== e2, 'o formulário aberto de novo: outro envio (' + e1 + ' / ' + e2 + ')'); }
  n.o.post = (u) => (/criar/.test(u) ? { ok: true, repetido: true, tarefa: { id: 'Tx' } } : null);
  await n.f._tfCriar(); await folga();
  assert.deepStrictEqual([n.obs.posts.slice(-1)[0][1].envio, n.obs.toasts.slice(-1)[0], n.el('tfCorpo').innerHTML.includes('id="tfTitulo"')],
    [env0, ['✅ a tarefa já tinha sido criada (não duplicou)', 2500], false], 'o mesmo envio: a que já tinha sido criada');
  await n.f._tfNova();
  n.o.post = null; n.el('tfTitulo').value = 'juntar'; n.el('tfPrio').value = 'verde';
  await n.f._tfCriar(); await folga();
  const env1 = n.obs.posts.slice(-1)[0][1].envio;
  assert.deepStrictEqual([n.obs.toasts.slice(-1)[0], n.el('tfCorpo').innerHTML.includes('id="tfTitulo"'), env1 !== env0 && /^tf-/.test(env1)], [['✅ tarefa criada', 2500], false, true], 'outra ação: outro envio');
  n.o.confirma = false; const nC = n.obs.posts.length; await n.f._tfAcao('cancelar', 'Tm');
  assert.deepStrictEqual([n.obs.posts.length, n.obs.confirma.slice(-1)[0]], [nC, 'Cancelar esta tarefa?'], 'o "Cancelar" do confirmar: nada');
  n.o.confirma = true; await n.f._tfAcao('cancelar', 'Tm');
  assert.deepStrictEqual(n.obs.posts.slice(-1)[0], ['/emp/galpao-tarefas-cancelar', { id: 'Tm' }]);
  n.obs.gets.length = 0; await n.f._tfVerFeitas(); await folga();
  h = n.el('tfCorpo').innerHTML;
  assert.ok(n.obs.gets.includes('/emp/galpao-tarefas?feitas=1') && h.includes('✅ tarefa Tf') && h.includes('feita por bia há 10 min · levou 25 min') && h.includes('🗑️ tarefa Tc') && h.includes('cancelada por chefe') && h.includes('Esconder as feitas'), h);

  /* ═══ F — de minuto em minuto, com a página à vista ═══ */
  n = montar({ get: LISTA }); await folga();
  assert.deepStrictEqual(n.obs.timers.map((t) => t[1]), [60000]);
  n.obs.gets.length = 0; n.f.document.hidden = true; n.obs.timers[0][0](); n.obs.docOuv.visibilitychange(); await folga();
  assert.deepStrictEqual(n.obs.gets, [], 'escondida: não consulta');
  n.f.document.hidden = false; n.obs.timers[0][0](); n.obs.docOuv.visibilitychange(); await folga();
  assert.deepStrictEqual(n.obs.gets, ['/emp/galpao-tarefas', '/emp/galpao-tarefas'], 'à vista: consulta');
  /* o painel das três empresas leva o trecho, com o prefixo de cada uma, e o botão */
  const PG = require('../lib/checkout/painel/painel-galpao');
  for (const emp of ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline']) {
    const marca = require(path.join(raiz, emp, 'painel-marca'));
    const html = PG.renderizar(marca);
    assert.ok(html.split('async function abrirTarefas(').length === 2 && html.includes("api('" + marca.PREFIXO + "/galpao-tarefas'") && html.includes('id="btTarefas" onclick="abrirTarefas()"') && html.includes("+tarefasNoVazio(); return; }"), emp);
  }

  /* ═══ G — (12/12) o número vermelho enquanto houver; a tarefa da fila vazia abre a lista nela ═══ */
  n = montar({ get: LISTA }); await folga();
  const css = n.el('tfCss').textContent;
  assert.ok(/\.tf-n\{[^}]*background:#dc2626[;}]/.test(css) && !/\.tf-n\.nova/.test(css), 'o número é vermelho por si (não por ter nova): ' + css.slice(0, 200));
  assert.ok(n.bt.innerHTML.includes('tf-sinal'), 'antes de abrir: o sinal das novas');
  n.o.get = Object.assign({}, LISTA, { novas: 0 });   /* (o servidor, depois do visto) */
  await n.f.abrirTarefas(); await folga();
  assert.strictEqual(n.bt.innerHTML, '📋 Tarefas<span class="tf-n">4</span>', 'abriu a lista: o sinal da nova apaga, o número (vermelho) fica');
  n.f.fecharTarefas();
  /* a fila vazia: cada tarefa abre a lista nela — pelo data-tf (o id não entra no onclick: o id do sistema tem : e |) */
  n.o.get = Object.assign({}, LISTA, { tarefas: LISTA.tarefas.concat([T('T"q\'<', 'verde', 'livre')]) }); await n.f._tfCarregar();
  v = n.f.tarefasNoVazio();
  assert.ok(v.includes('<div class="tf-it tf-abre amarela" data-tf="sis:rc:A-01-01-01|P1" onclick="abrirTarefas(this.dataset.tf)" title="abrir as tarefas">') &&
    v.includes('<div class="tf-it tf-abre verde" data-tf="T&quot;q\'&lt;" onclick="abrirTarefas(this.dataset.tf)"') && (v.match(/onclick="abrirTarefas\(this\.dataset\.tf\)"/g) || []).length === 5, v);
  n.obs.rolou.length = 0;
  await n.f.abrirTarefas('Tp'); await folga();
  h = n.el('tfCorpo').innerHTML;
  assert.ok(h.includes('<div class="tf-it verde minha alvo" data-tf="Tp">') && (h.match(/ alvo"/g) || []).length === 1, 'a tocada vem marcada (só ela)');
  assert.deepStrictEqual(n.obs.rolou, [['Tp', { block: 'center' }]], 'rola até ela — uma vez, não a cada redesenho (abrir redesenha duas)');
  await n.f._tfCarregar();
  assert.deepStrictEqual([n.obs.rolou.length, n.el('tfCorpo').innerHTML.includes(' minha alvo" data-tf="Tp"')], [1, true], 'a atualização de minuto em minuto: continua marcada, não rola de novo');
  n.f.fecharTarefas(); await n.f.abrirTarefas('T"q\'<'); await folga();
  assert.deepStrictEqual([n.obs.rolou.slice(-1)[0], n.el('tfCorpo').innerHTML.includes('class="tf-it verde livre alvo" data-tf="T&quot;q\'&lt;"')], [['T"q\'<', { block: 'center' }], true], 'o id com aspas: acha a tarefa');
  /* pelo botão (sem tarefa tocada): nenhuma marcada, não rola */
  n.f.fecharTarefas(); n.obs.rolou.length = 0; await n.f.abrirTarefas(); await folga();
  assert.deepStrictEqual([n.el('tfCorpo').innerHTML.includes(' alvo"'), n.obs.rolou], [false, []], 'pelo botão: nada marcado');
  /* a tocada que já saiu da lista (alguém fez): não rola; e quando a lista chega depois (abriu "carregando…"), rola nela */
  n.f.fecharTarefas(); await n.f.abrirTarefas('Tsumiu'); await folga();
  assert.deepStrictEqual([n.obs.rolou, n.el('tfCorpo').innerHTML.includes(' alvo"')], [[], false], 'a que saiu: nada');
  { const n3 = montar({ get: { ok: false, erro: 'x' } }); await folga();
    n3.o.get = LISTA; await n3.f.abrirTarefas('Tm'); await folga();
    assert.deepStrictEqual(n3.obs.rolou, [['Tm', { block: 'center' }]], 'abriu sem a lista: rola quando ela chega'); }

  _fim = true;
  console.log('ok — 📋 as tarefas no checkout: só com o WMS e o operador; o botão com o número e o sinal das novas; a 🔴 na faixa na hora; as tarefas na fila vazia; pegar/soltar/✅ (o bipe da posição), o ↗ da do sistema; o admin cria, cancela e vê as feitas; de minuto em minuto à vista; o número vermelho enquanto houver; a tarefa da fila vazia abre a lista nela');
})().catch((e) => { console.error(e); process.exit(1); });
