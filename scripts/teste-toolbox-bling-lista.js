'use strict';
/* 30/11 — TOOLBOX 2.1.25: o link do checkout abre a LISTA do Bling já pesquisada (pedido pelo nº do pedido, nota pelo nº
   da nota), em vez da tela de dentro. O ct-bling-lista.js REAL roda contra um Bling de mentira com a mesma estrutura que o
   dono mostrou no Inspecionar (caixa #pesquisa-mini, lupa #btn-mini-search, período #dtButton/#dialog-picker com dois campos
   de data — ids diferentes em cada tela — e o botão "Filtrar"; a lista #datatable apaga enquanto carrega). Prova:
   A. só age na lista de pedidos/notas, com número só de dígitos; data torta é ignorada;
   B. tira os parâmetros do endereço, espera a lista da abertura assentar, escreve o número SÓ com "change" (o "input"
      abriria o autocompletar da tela de pedidos) e toca na lupa — duas vezes, a 2ª depois de a lista assentar;
   C. com `tb_desde` dentro do período da tela (e o fim em hoje), não mexe no período; data no futuro vale hoje;
   D. mais velho que o período: abre o início até a data (o fim fica), toca em Filtrar e confere AS DUAS PONTAS no botão;
   E. o período não pegou (ou a janela sem "Filtrar"): pesquisa mesmo assim e avisa pra ajustar à mão;
   F. sem a caixa (outra tela, Bling mudou): não clica em nada e avisa; G. a caixa que demora a aparecer é esperada;
   H. a pesquisa só sai depois que a lista da abertura chegou;
   I. a tela de notas (lupa achada pelo título) e o aviso dizem "a NF";
   J. (Codex #1016) o período tem que cobrir da data até HOJE: começar antes não basta se terminar antes — o fim vai
      pra hoje (também sem data pedida); fim vazio idem;
   K. sem o período (ou sem os dois campos): com data pedida, pesquisa e avisa; sem data, só pesquisa;
   L. início ilegível → abre o período (sem data pedida: não mexe); M. fora das duas telas → nada, nem o endereço muda;
   N. registrado nas páginas do www.bling.com.br, versão 2.1.25, e não fala com a rede nem com o fundo. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'ct-bling-lista.js'), 'utf8');
let _chegouAoFim = false;
process.on('exit', (c) => { if (!_chegouAoFim && c === 0) { console.error('FALHOU: o teste parou no meio'); process.exitCode = 1; } });

function carregar() {
  const ctx = { URLSearchParams, Date, String, Number, Object, Array, Promise, Math, JSON, isNaN, __tbBlingListaTeste: true };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return ctx.tbBlingLista;
}

function bling(op) {
  op = op || {};
  const o = { relogio: 0, buscas: [], eventos: [], avisos: [], cliques: { dt: 0, filtrar: 0, lupa: 0, cancelar: 0 }, troca: [] };
  const agenda = [];
  const pre = op.caminho && /notas/.test(op.caminho) ? '' : 'Data do pedido: ';
  const el = (props) => Object.assign({ value: '', textContent: '', style: { opacity: '1' },
    dispatchEvent(ev) { o.eventos.push(this._nome + ':' + ev.type); return true; }, click() {}, querySelectorAll() { return []; } }, props);
  const datatable = el({ _nome: 'datatable' });
  const caixa = el({ _nome: 'caixa' });
  const ini = el({ _nome: 'ini', value: op.ini === undefined ? '31/10/2026' : op.ini });
  const fim = el({ _nome: 'fim', value: op.fim === undefined ? '30/11/2026' : op.fim });
  const span = el({ _nome: 'span', textContent: pre + ini.value + ' até ' + fim.value });
  function carrega(ms) { datatable.style.opacity = '0.5'; agenda.push([o.relogio + ms, () => { datatable.style.opacity = '1'; }]); }
  const lupa = el({ _nome: 'lupa', click() { o.cliques.lupa++; o.buscas.push({ t: o.relogio, termo: caixa.value, periodo: span.textContent }); carrega(400); } });
  const filtrar = el({ _nome: 'filtrar', textContent: ' Filtrar ', click() {
    o.cliques.filtrar++;
    if (op.periodoPega !== false) span.textContent = pre + ini.value + ' até ' + fim.value;
    o.buscas.push({ t: o.relogio, termo: caixa.value, periodo: span.textContent, filtrar: true }); carrega(400);
  } });
  const cancelar = el({ _nome: 'cancelar', textContent: 'Cancelar', click() { o.cliques.cancelar++; } });
  const dt = el({ _nome: 'dt', click() { o.cliques.dt++; } });
  const janela = el({ _nome: 'janela', querySelectorAll(sel) {
    if (sel === 'button') return op.semFiltrar ? [cancelar] : [cancelar, filtrar];
    if (sel === '.input-daterange input[type="text"]') return op.semCampos ? [ini] : [ini, fim];
    return [];
  } });
  const ids = { 'pesquisa-mini': caixa, 'btn-mini-search': op.lupaSoPorTitulo ? null : lupa, datatable, dtButton: dt,
    'dialog-picker': op.semPeriodo ? null : janela, interval_tmp_calendar: span };
  const doc = {
    getElementById(id) {
      if (id === 'pesquisa-mini' && (op.semCaixa || (op.caixaEm != null && o.relogio < op.caixaEm))) return null;
      return ids[id] || null;
    },
    querySelector(sel) { return op.lupaSoPorTitulo && sel === '#search-input .search-actions [title="Pesquisar"]' ? lupa : null; },
  };
  if (op.carregandoAte) { datatable.style.opacity = '0.5'; agenda.push([op.carregandoAte, () => { datatable.style.opacity = '1'; }]); }
  const loc = { pathname: op.caminho || '/vendas.php', search: op.busca == null ? '?tb_busca=125646' : op.busca, hash: '#list' };
  const hist = { state: null, replaceState(s, t, url) { o.troca.push(url); } };
  class Evento { constructor(type) { this.type = type; } }
  const env = { doc, loc, hist, Evento, hoje: () => '2026-11-30', avisar: (m, tipo) => o.avisos.push([tipo, m]),
    dorme: (ms) => {
      o.relogio += ms;
      const vencidos = agenda.filter((a) => a[0] <= o.relogio);
      for (const a of vencidos) { agenda.splice(agenda.indexOf(a), 1); a[1](); }
      return new Promise((r) => setImmediate(r));
    } };
  return { o, env, caixa, ini, fim, span };
}

(async () => {
  const L = carregar();

  /* ═══ A ═══ */
  const lp = (pathname, search) => JSON.parse(JSON.stringify(L.lerPedido({ pathname, search }) || null));
  assert.deepStrictEqual(lp('/vendas.php', '?tb_busca=125646&tb_desde=2026-09-05'), { tela: 'pedido', numero: '125646', desde: '2026-09-05' });
  assert.deepStrictEqual(lp('/notas.fiscais.php', '?tb_busca=006323'), { tela: 'nf', numero: '006323', desde: null }, 'zero à esquerda da NF fica');
  assert.deepStrictEqual(lp('/b/vendas.php', '?tb_busca=7331'), { tela: 'pedido', numero: '7331', desde: null });
  assert.deepStrictEqual(lp('/b/notas.fiscais.php', '?tb_busca=131255'), { tela: 'nf', numero: '131255', desde: null });
  for (const s of ['?tb_busca=12a', '?tb_busca=', '', '?tb_busca=1234567890123456', '?tb_busca=12%2034', '?x=1']) assert.strictEqual(lp('/vendas.php', s), null, s);
  assert.strictEqual(lp('/produtos.php', '?tb_busca=125646'), null, 'outra tela do Bling');
  assert.strictEqual(lp('/vendas.php', '?tb_busca=125646&tb_desde=05/09/2026').desde, null, 'data em outro formato é ignorada');
  assert.strictEqual(lp('/vendas.php', '?tb_busca=125646&tb_desde=2026-13-45').desde, null, 'data impossível é ignorada');
  assert.strictEqual(L.isoDe(' 31/10/2026 '), '2026-10-31'); assert.strictEqual(L.isoDe(''), null); assert.strictEqual(L.br('2026-09-05'), '05/09/2026');

  const J = (x) => JSON.parse(JSON.stringify(x));
  const SEM = { mudou: false };
  /* ═══ B ═══ */
  let b = bling(), r = await L.rodar(b.env);
  assert.deepStrictEqual(J(r), { via: 'pesquisou', periodo: SEM });
  assert.deepStrictEqual(b.o.troca, ['/vendas.php#list'], 'o endereço fica sem os parâmetros');
  assert.deepStrictEqual([b.o.cliques.lupa, b.o.buscas.map((x) => x.termo)], [2, ['125646', '125646']], 'lupa duas vezes com o número');
  assert.ok(b.o.buscas[1].t - b.o.buscas[0].t >= 1200 + 600, 'a 2ª pesquisa só depois de a lista assentar: ' + (b.o.buscas[1].t - b.o.buscas[0].t));
  assert.deepStrictEqual(b.o.eventos.filter((e) => /^caixa:/.test(e)), ['caixa:change'], 'na caixa só "change" (sem "input" — o autocompletar)');
  assert.deepStrictEqual([b.o.cliques.dt, b.o.cliques.filtrar], [0, 0], 'sem data e com o fim em hoje: o período nem é aberto');
  assert.deepStrictEqual(b.o.avisos, [['ok', '🔎 Toolbox: pesquisei o pedido 125646']]);

  /* ═══ C ═══ */
  for (const d of ['2026-11-05', '2026-10-31', '2026-12-25']) {
    b = bling({ busca: '?tb_busca=125646&tb_desde=' + d }); r = await L.rodar(b.env);
    assert.deepStrictEqual([J(r), b.o.cliques.dt, b.o.cliques.filtrar, b.ini.value, b.fim.value], [{ via: 'pesquisou', periodo: SEM }, 0, 0, '31/10/2026', '30/11/2026'], 'dentro do período: não mexe (' + d + ')');
  }

  /* ═══ D ═══ */
  b = bling({ busca: '?tb_busca=125646&tb_desde=2026-09-05' }); r = await L.rodar(b.env);
  assert.deepStrictEqual(J(r), { via: 'pesquisou', periodo: { mudou: true, de: '2026-09-05', ate: '2026-11-30' } });
  assert.deepStrictEqual([b.o.cliques.dt, b.o.cliques.filtrar, b.ini.value, b.fim.value], [1, 1, '05/09/2026', '30/11/2026'], 'abre até a data e o fim fica');
  assert.ok(b.o.eventos.includes('ini:change') && b.o.eventos.includes('ini:keyup') && !b.o.eventos.some((e) => /^fim:/.test(e)), b.o.eventos.join(','));
  const ult = b.o.buscas[b.o.buscas.length - 1];
  assert.ok(ult.termo === '125646' && ult.periodo === 'Data do pedido: 05/09/2026 até 30/11/2026' && !ult.filtrar, 'a última pesquisa é pela lupa, no período aberto: ' + JSON.stringify(ult));
  assert.strictEqual(b.o.cliques.cancelar, 0);
  assert.deepStrictEqual(b.o.avisos, [['ok', '🔎 Toolbox: pesquisei o pedido 125646 — período (05/09/2026 até 30/11/2026)']]);

  /* ═══ E ═══ */
  b = bling({ busca: '?tb_busca=125646&tb_desde=2026-09-05', periodoPega: false }); r = await L.rodar(b.env);
  assert.deepStrictEqual(J(r), { via: 'pesquisou', periodo: { erro: 'periodo_nao_pegou', de: '2026-09-05', ate: '2026-11-30' } });
  assert.strictEqual(b.o.cliques.lupa, 2, 'pesquisa mesmo assim');
  assert.deepStrictEqual(b.o.avisos, [['erro', '⚠️ Toolbox: pesquisei o pedido 125646, mas não consegui ajustar o período da tela (05/09/2026 até 30/11/2026) — se não aparecer, ajuste o período e pesquise de novo']]);
  b = bling({ busca: '?tb_busca=125646&tb_desde=2026-09-05', semFiltrar: true }); r = await L.rodar(b.env);
  assert.deepStrictEqual([J(r), b.o.cliques.dt, b.ini.value, b.o.cliques.lupa, b.o.avisos.map((a) => a[0])], [{ via: 'pesquisou', periodo: { erro: 'sem_filtrar', de: '2026-09-05', ate: '2026-11-30' } }, 0, '31/10/2026', 2, ['erro']], 'sem "Filtrar": nem abre a janela');
  /* o período "pegou" só pela metade (o texto do botão mostra o início pedido, mas o fim velho) não vale */
  b = bling({ busca: '?tb_busca=125646&tb_desde=2026-09-05', ini: '01/09/2026', fim: '20/11/2026', periodoPega: false });
  b.span.textContent = 'Data do pedido: 01/09/2026 até 20/11/2026'; r = await L.rodar(b.env);
  assert.deepStrictEqual(J(r.periodo), { erro: 'periodo_nao_pegou', de: '2026-09-01', ate: '2026-11-30' }, 'confere as duas pontas');

  /* ═══ F, G ═══ */
  b = bling({ semCaixa: true }); r = await L.rodar(b.env);
  assert.deepStrictEqual(J(r), { via: 'sem_caixa', periodo: null });
  assert.deepStrictEqual([b.o.cliques.lupa, b.o.cliques.dt, b.o.avisos.map((a) => a[0])], [0, 0, ['erro']]);
  assert.ok(b.o.relogio >= 20000 && b.o.relogio < 21000, 'espera uns 20 s pela caixa: ' + b.o.relogio);
  b = bling({ caixaEm: 6000 }); r = await L.rodar(b.env);
  assert.deepStrictEqual([r.via, b.o.cliques.lupa, b.o.buscas[0].t >= 6000], ['pesquisou', 2, true]);

  /* ═══ H ═══ */
  b = bling({ carregandoAte: 5000 }); r = await L.rodar(b.env);
  assert.ok(b.o.buscas[0].t >= 5000 + 600, 'a 1ª pesquisa saiu com a lista da abertura ainda carregando: ' + b.o.buscas[0].t);

  /* ═══ I ═══ */
  b = bling({ caminho: '/notas.fiscais.php', busca: '?tb_busca=006323&tb_desde=2026-09-01', lupaSoPorTitulo: true }); r = await L.rodar(b.env);
  assert.deepStrictEqual(J(r), { via: 'pesquisou', periodo: { mudou: true, de: '2026-09-01', ate: '2026-11-30' } });
  assert.deepStrictEqual([b.o.troca, b.o.cliques.lupa, b.o.buscas.map((x) => x.termo)], [['/notas.fiscais.php#list'], 2, ['006323', '006323', '006323']]);
  assert.ok(b.span.textContent === '01/09/2026 até 30/11/2026', b.span.textContent);
  assert.deepStrictEqual(b.o.avisos, [['ok', '🔎 Toolbox: pesquisei a NF 006323 — período (01/09/2026 até 30/11/2026)']]);

  /* ═══ J ═══ */
  b = bling({ busca: '?tb_busca=125646&tb_desde=2026-09-05', ini: '01/08/2026', fim: '31/08/2026' }); r = await L.rodar(b.env);
  assert.deepStrictEqual([J(r.periodo), b.ini.value, b.fim.value, b.o.cliques.filtrar], [{ mudou: true, de: '2026-08-01', ate: '2026-11-30' }, '01/08/2026', '30/11/2026', 1], 'começa antes mas termina antes: o fim vai pra hoje (o caso do Codex)');
  assert.ok(!b.o.eventos.some((e) => /^ini:/.test(e)) && b.o.eventos.includes('fim:change'), 'só o fim é mexido');
  b = bling({ busca: '?tb_busca=125646&tb_desde=2026-09-05', fim: '' }); r = await L.rodar(b.env);
  assert.deepStrictEqual([b.ini.value, b.fim.value, r.periodo.mudou], ['05/09/2026', '30/11/2026', true], 'fim vazio vira hoje');
  b = bling({ busca: '?tb_busca=125646&tb_desde=2026-09-05', ini: '10/09/2026', fim: '01/09/2026' }); r = await L.rodar(b.env);
  assert.deepStrictEqual([b.ini.value, b.fim.value], ['05/09/2026', '30/11/2026'], 'fim antes da data vira hoje');
  b = bling({ ini: '01/08/2026', fim: '31/08/2026' }); r = await L.rodar(b.env);
  assert.deepStrictEqual([J(r.periodo), b.ini.value, b.fim.value], [{ mudou: true, de: '2026-08-01', ate: '2026-11-30' }, '01/08/2026', '30/11/2026'], 'sem data pedida, um período que termina antes de hoje também não cobre');

  /* ═══ K ═══ */
  for (const k of ['semPeriodo', 'semCampos']) {
    b = bling({ busca: '?tb_busca=125646&tb_desde=2026-09-05', [k]: true }); r = await L.rodar(b.env);
    assert.deepStrictEqual(J(r), { via: 'pesquisou', periodo: { erro: 'sem_periodo' } }, k);
    assert.deepStrictEqual([b.o.cliques.lupa, b.o.cliques.dt, b.o.avisos], [2, 0, [['erro', '⚠️ Toolbox: pesquisei o pedido 125646, mas não consegui ajustar o período da tela — se não aparecer, ajuste o período e pesquise de novo']]], k);
    b = bling({ [k]: true }); r = await L.rodar(b.env);
    assert.deepStrictEqual([J(r.periodo), b.o.cliques.lupa, b.o.avisos.map((a) => a[0])], [SEM, 2, ['ok']], k + ' sem data pedida: não reclama');
  }

  /* ═══ L ═══ */
  b = bling({ busca: '?tb_busca=125646&tb_desde=2026-09-05', ini: '' }); r = await L.rodar(b.env);
  assert.deepStrictEqual([r.periodo.mudou, b.ini.value], [true, '05/09/2026'], 'início ilegível: abre o período');
  b = bling({ busca: '?tb_busca=125646&tb_desde=2026-12-25', ini: '' }); r = await L.rodar(b.env);
  assert.deepStrictEqual([J(r.periodo), b.ini.value], [{ mudou: true, de: '2026-11-30', ate: '2026-11-30' }, '30/11/2026'], 'data no futuro vale hoje (nunca um período invertido)');
  b = bling({ ini: '', fim: '31/08/2026' }); r = await L.rodar(b.env);
  assert.deepStrictEqual([J(r.periodo), b.o.cliques.dt, b.fim.value], [SEM, 0, '31/08/2026'], 'sem data e início ilegível: não monta período');

  /* ═══ M ═══ */
  b = bling({ caminho: '/produtos.php' }); r = await L.rodar(b.env);
  assert.deepStrictEqual([r.via, b.o.troca.length, b.o.cliques.lupa, b.o.avisos.length], ['nada', 0, 0, 0]);
  b = bling({ busca: '?tb_busca=abc' }); r = await L.rodar(b.env);
  assert.deepStrictEqual([r.via, b.o.troca.length], ['nada', 0]);

  /* ═══ N ═══ */
  const man = JSON.parse(fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'manifest.json'), 'utf8'));
  { const v = man.version.split('.').map(Number); assert.ok(v[0] > 2 || (v[0] === 2 && (v[1] > 1 || (v[1] === 1 && v[2] >= 25))), 'a Toolbox voltou pra antes da 2.1.25: ' + man.version); }
  const grupo = man.content_scripts.find((c) => c.matches.length === 1 && c.matches[0] === 'https://www.bling.com.br/*');
  assert.ok(grupo && grupo.js.includes('ct-bling-lista.js'), 'não está nas páginas do Bling');
  assert.strictEqual(man.content_scripts.filter((c) => c.js.includes('ct-bling-lista.js')).length, 1, 'só no grupo do Bling');
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|chrome\.|sendMessage/.test(SRC), 'a pesquisa é só na tela: nada de rede nem fundo');
  _chegouAoFim = true;
  console.log('ok — Toolbox 2.1.25: o link do checkout abre a lista do Bling já pesquisada (pedido/NF), espera a lista da abertura, pesquisa sem abrir o autocompletar, ajusta o período (da data até hoje) só quando precisa e confere as duas pontas; sem a caixa, só avisa');
})().catch((e) => { console.error(e); process.exit(1); });
