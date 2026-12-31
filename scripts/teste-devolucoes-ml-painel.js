/* 02/10 — DEVOLUÇÕES DO ML no painel, peça compartilhada.

   Mesmo desenho que deu certo no Plano de Compra (#582/#583) e pelo mesmo motivo: extrair do
   painel da AMB não funciona (ele monta a tela concatenando strings dentro do JS), e colar
   entre painéis quebra os testes próprios de cada empresa. A seção é escrita contra a resposta
   REAL da rota, com a empresa como parâmetro.

   E o teste EXERCITA o script num DOM de mentira — foi o que faltou no #581 e deixou passar uma
   peça que mostraria lixo na tela. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const { scriptDasDevolucoes } = require(path.join(raiz, 'lib', 'checkout', 'painel-devolucoes-ml'));

const PREFIXOS = ['/good-checkout-offline', '/amb-checkout-offline', '/girassol-backup-offline'];
for (const base of PREFIXOS) {
  const s = scriptDasDevolucoes(base);
  assert.doesNotThrow(() => new Function(s), 'o script de ' + base + ' não compila — a seção sumiria sem erro');
  assert.ok(s.includes(base), base + ': sem o prefixo da empresa');
  for (const outra of PREFIXOS) {
    if (outra !== base) assert.ok(!s.includes(outra), base + ' carrega o prefixo de ' + outra);
  }
  assert.ok(!/onclick=/.test(s), base + ': onclick inline');
}

/* ════ desenha? ════ */
{
  const els = {};
  const novo = (id) => ({ id, innerHTML: '', textContent: '', value: '', disabled: false, _ev: {},
    addEventListener(e, f) { this._ev[e] = f; }, click() { this._ev.click && this._ev.click(); } });
  els['devolucoesMlAqui'] = novo('devolucoesMlAqui');
  /* o painel da GOOD guarda o período em PERIODO + janela(), não em campos #de/#ate */
  const JANELAS = {
    mesant: { de: '2026-09-01', ate: '2026-09-30' }, hoje: { de: '2026-10-03', ate: '2026-10-03' },
    sem: { de: '2026-09-26', ate: '2026-10-02' }, ano: { de: '2026-01-01', ate: '2026-10-03' },
    novo: { de: '2025-01-01', ate: '2025-01-31' },
    a: { de: '2024-01-01', ate: '2024-01-31' }, b: { de: '2024-02-01', ate: '2024-02-29' }, c: { de: '2022-02-01', ate: '2022-02-28' } };
  global.PERIODO = 'mesant';
  global.janela = (p) => JANELAS[p];
  global.document = { getElementById: (id) => els[id] || (els[id] = novo(id)) };
  /* a peça liga um setInterval de verdade; sem isto ele seguraria o processo vivo até o timeout
     do verifica.js. Guardo o callback pra disparar o "olhar" na mão. */
  let olhar = null;
  global.setInterval = (fn) => { olhar = fn; return 0; };
  const pausa = (ms) => new Promise(r => setTimeout(r, ms || 20));
  const resp = (extra) => ({ json: async () => Object.assign({ ok: true, quantidade: 0, valor_devolvido: 0, coleta_ok_em: new Date().toISOString() }, extra) });
  let urls = [];
  global.fetch = async (u) => { urls.push(u); return resp({
    quantidade: 7, valor_devolvido: 1850.4, custo_retorno_informado: 120,
    nao_concretizadas: 3, ainda_com_dinheiro_retido: 2, reclamacoes_sem_devolucao: 1,
    por_motivo: { 'produto com defeito': 4, 'arrependimento': 3 },
    por_status: { 'finalizada': 5, 'em análise': 2 },
    por_sku: [{ sku: 'SKU-A', nome: 'Peça A', qtd: 4, valor: 925.2 }, { sku: 'SKU-B', nome: 'Peça B', qtd: 3, valor: 925.2 }] }); };

  new Function(scriptDasDevolucoes('/good-checkout-offline'))();
  assert.ok(/Devoluções do Mercado Livre/.test(els['devolucoesMlAqui'].innerHTML), 'a seção não foi montada');
  assert.strictEqual(typeof olhar, 'function', 'sem carga automática: a peça não observa o período');

  module.exports = (async () => {
    await pausa(60);
    /* carga automática: abriu e já pediu o período do painel, sem clicar */
    assert.strictEqual(urls.length, 1, 'não carregou sozinha ao abrir');
    /* ⚠️ usa o MESMO período do painel, não um inventado: número de outro período ao lado dos
       cards do período escolhido é a pior forma de errar — parece certo */
    assert.ok(/de=2026-09-01/.test(urls[0]) && /ate=2026-09-30/.test(urls[0]),
      'a seção não respeita o período escolhido no painel — mostraria outro intervalo');

    const info = els['dvInfo'].textContent;
    assert.ok(/01\/09\/2026 → 30\/09\/2026/.test(info), 'não mostra o período consultado');
    assert.ok(/7 devolução/.test(info), 'não mostra a quantidade');
    assert.ok(/1\.850,40/.test(info), 'não mostra o valor devolvido');
    assert.ok(/frete de retorno/.test(info), 'esconde o custo do frete de retorno, que é prejuízo real');
    assert.ok(/dinheiro ainda retido/.test(info), 'não avisa das que ainda têm dinheiro retido');
    assert.ok(/3 não concretizada/.test(info), 'não explica as expiradas/canceladas que ficam fora do total');
    assert.ok(!/desatualizado|não foram coletadas/.test(info), 'coleta fresca não deveria avisar');
    assert.ok(/ML atualizado em \d\d\/\d\d\/\d{4}/.test(info), 'não mostra a data da coleta (a embutida mostra sempre)');

    const t = els['dvTab'].innerHTML;
    assert.ok(/produto com defeito/.test(t) && /finalizada/.test(t), 'faltam os quadros por motivo/status');
    assert.ok(t.indexOf('produto com defeito') < t.indexOf('arrependimento'),
      'não ordena por quantidade — o motivo mais comum tem que vir primeiro');
    /* a embutida da AMB/Girassol lista os SKUs que mais voltaram */
    assert.ok(/SKU que mais voltou/.test(t) && /SKU-A/.test(t) && /50%/.test(t), 'faltam os SKUs que mais voltaram');
    /* (13/12) sem nada sem valor, nada pela conta antiga e tudo cabendo na tabela: nenhum aviso, nenhuma linha "demais" */
    assert.ok(!/sem valor|conta antiga|não deixa mais/.test(info) && !/dvDemais/.test(t), 'aviso ou linha "demais" sem motivo');

    /* 28/12 (Codex A113): o clique no mesmo período PERGUNTA de novo — a retida que a madrugada viu cancelada some da tela */
    { const antes = global.fetch; global.fetch = async (u) => { urls.push(u); return resp({ quantidade: 6, ainda_com_dinheiro_retido: 0, nao_concretizadas: 4, por_sku: [{ sku: 'SKU-A', qtd: 6, valor: 0 }] }); };
      els['dvCalc'].click(); await pausa();
      assert.strictEqual(urls.length, 2, 'o clique redesenhou o dado velho');
      assert.ok(/6 devolução/.test(els['dvInfo'].textContent) && /4 não concretizada/.test(els['dvInfo'].textContent) && !/dinheiro ainda retido/.test(els['dvInfo'].textContent), 'o clique não mostrou o cancelamento');
      /* voltar sozinho a um período já visto usa o guardado — por 10 minutos */
      const DN = Date.now, vai = async (per) => { global.PERIODO = per; const k = urls.length; olhar(); await pausa(); return urls.length - k; }, era = global.PERIODO;
      assert.deepStrictEqual([await vai('c'), await vai(era)], [1, 0], 'o guardado não foi usado'); assert.ok(/01\/09\/2026 → 30\/09\/2026: 6 devolução/.test(els['dvInfo'].textContent) && /SKU-A/.test(els['dvTab'].innerHTML), 'o guardado desenhou diferente');
      const t0 = DN(); Date.now = () => t0 + 11 * 60000; try { assert.deepStrictEqual([await vai('c'), await vai(era)], [1, 1], 'depois de 10 minutos, pergunta'); } finally { Date.now = DN; }
      global.fetch = antes; }

    /* cache nunca coletado: zero NÃO pode parecer "sem devolução" */
    global.PERIODO = 'hoje';
    global.fetch = async (u) => { urls.push(u); return resp({ coleta_ok_em: null }); };
    els['dvCalc'].click();
    await pausa();
    assert.ok(/ainda não foram coletadas/.test(els['dvInfo'].textContent), 'cache vazio apareceria como zero devoluções');
    /* coleta velha */
    global.PERIODO = 'sem';
    global.fetch = async (u) => { urls.push(u); return resp({ coleta_ok_em: '2026-01-01T00:00:00Z' }); };
    els['dvCalc'].click();
    await pausa();
    assert.ok(/desatualizado/.test(els['dvInfo'].textContent), 'coleta velha sem aviso');

    /* Codex: a resposta vai pra chave do que foi PEDIDO, não do período de quando ela chega */
    global.PERIODO = 'ano';
    let solta1; urls = [];
    global.fetch = (u) => { urls.push(u); return new Promise((ok) => { solta1 = () => ok(resp({ quantidade: 99 })); }); };
    els['dvCalc'].click();
    assert.strictEqual(els['dvCalc'].disabled, true, 'não travou o botão durante a consulta');
    global.PERIODO = 'hoje';          /* troca com a consulta de "ano" em voo */
    solta1(); await pausa();
    global.PERIODO = 'ano';
    global.fetch = async (u) => { urls.push(u); return resp({ quantidade: 5 }); };
    olhar(); await pausa();
    assert.strictEqual(urls.length, 1, 'a resposta de "ano" não foi guardada sob "ano"');
    assert.ok(/99 devolução/.test(els['dvInfo'].textContent), 'cache de "ano" servido errado');
    global.PERIODO = 'hoje'; els['dvCalc'].click(); await pausa();
    assert.ok(!/99 devolução/.test(els['dvInfo'].textContent), 'a resposta de "ano" vazou pro período "hoje"');

    /* Codex: voltar a um período em cache com outra consulta em voo solta o botão */
    urls = []; let solta2;
    global.fetch = (u) => { urls.push(u); return new Promise((ok) => { solta2 = () => ok(resp({})); }); };
    global.PERIODO = 'novo'; olhar();
    assert.strictEqual(els['dvCalc'].disabled, true);
    global.PERIODO = 'mesant'; olhar(); await pausa();     /* automático: em cache, pinta e destrava */
    assert.strictEqual(els['dvCalc'].disabled, false, 'botão ficou "carregando…" depois de pintar o cache');
    assert.strictEqual(els['dvCalc'].textContent, 'carregar');
    solta2(); await pausa();

    /* Codex: o automático adiado por haver consulta em voo é refeito quando ela termina */
    urls = []; let solta3;
    global.fetch = (u) => { urls.push(u); return urls.length === 1 ? new Promise((ok) => { solta3 = () => ok(resp({})); }) : Promise.resolve(resp({ quantidade: 8 })); };
    global.PERIODO = 'a'; olhar();                 /* inicia a consulta de "a" */
    global.PERIODO = 'b'; olhar();                 /* "b" chega com "a" em voo: adiada */
    assert.strictEqual(urls.length, 1);
    solta3(); await pausa();
    olhar(); await pausa();                        /* próxima rodada do relógio */
    assert.strictEqual(urls.length, 2, 'o período "b" nunca foi consultado depois que a consulta em voo terminou');
    assert.ok(/de=2024-02-01/.test(urls[1]));

    /* 13/12 (Codex 6.1) — O VALOR É POR ITEM, e a tela DIZ o que ficou de fora: as devoluções com item sem valor (fora do
       total) e as que ainda estão pela conta antiga (até a madrugada refazer). E a tabela FECHA com o total: o que não
       coube nas 10 linhas (o resto da lista + os `demais_skus` da rota) vai somado na última */
    {
      global.PERIODO = 'novo';
      const lista = []; for (let i = 1; i <= 12; i++) lista.push({ sku: 'S' + i, nome: 'n', qtd: 20 - i, valor: 10 * i });
      global.fetch = async () => resp({ quantidade: 40, valor_devolvido: 880, sem_valor: 2, na_regra_antiga: 3, ml_nao_mostra: 4, por_sku: lista, demais_skus: { skus: 4, qtd: 9, valor: 100 } });
      els['dvCalc'].click(); await pausa();
      const inf = els['dvInfo'].textContent, tab = els['dvTab'].innerHTML;
      assert.ok(/ · 2 com item sem valor \(não deu pra casar com o pedido: fora do total\)/.test(inf), 'não diz as devoluções sem valor: ' + inf);
      assert.ok(/ · ⚠️ 3 ainda pela conta antiga \(1º item × quantidade comprada\) — a madrugada refaz/.test(inf), 'não avisa das que ainda estão pela conta antiga: ' + inf);
      assert.ok(/ · 4 que o Mercado Livre não deixa mais consultar \(ficam como estavam\)/.test(inf), '(31/12) não diz as que o ML não deixa mais ler: ' + inf);
      /* as linhas do corpo da tabela dos SKUs, célula por célula */
      const linhas = tab.slice(tab.indexOf('<tbody>', tab.indexOf('SKU que mais voltou'))).split('<tr').slice(1).map((l) => ('<tr' + l).replace(/<[^>]+>/g, '|').split('|').filter(Boolean));
      assert.deepStrictEqual([linhas.length, linhas[9][0], linhas[10]], [11, 'S10', ['demais 6 SKU(s)', '26', 'R$ 330,00', '37.5%']],
        'as 10 primeiras e a linha dos demais (S11 + S12 + os 4 da rota: 9 + 8 + 9 un. e R$ 110 + 120 + 100): ' + JSON.stringify(linhas[10]));
      const brl = (txt) => Number(String(txt).replace(/[^0-9,]/g, '').replace(',', '.'));
      assert.strictEqual(linhas.reduce((a, l) => a + brl(l[2]), 0), 880, 'a soma da tabela não bate com o total');
    }

    /* 28/12 (Codex A111): o que não se sabe é traço, o que se sabe em parte diz que falta, e sem o valor não há porcentagem */
    {
      const por_sku = [{ sku: 'K1', qtd: 3, valor: 50, sem_qtd: 1, sem_valor: 1 }, { sku: 'K2', qtd: 1, valor: 50, sem_qtd: 0, sem_valor: 0 }, { sku: 'K3', qtd: null, valor: null, sem_qtd: 2, sem_valor: 2 }];
      const celulas = async (o) => { global.fetch = async () => resp(Object.assign({ quantidade: 5, valor_devolvido: 100, sem_valor: 3, por_sku }, o)); els['dvCalc'].click(); await pausa(); const tab = els['dvTab'].innerHTML; return tab.slice(tab.indexOf('SKU que mais voltou')).split('<tr').slice(1).map((l) => ('<tr' + l).replace(/<[^>]+>/g, '|').split('|').map((x) => x.trim()).filter(Boolean)); };
      assert.deepStrictEqual(await celulas({ demais_skus: { skus: 2, qtd: 0, valor: 0, sem_qtd: 2, sem_valor: 2 } }), [['K1', '3', '+?', 'R$ 50,00', '+?', '—'], ['K2', '1', 'R$ 50,00', '50%'], ['K3', '—', '—', '—'], ['demais 2 SKU(s)', '—', '—', '—']]);
      assert.ok(/title="do que tem valor: 3 devolução[^"]*">% valor</.test(els['dvTab'].innerHTML), 'a porcentagem é do que tem valor'); assert.ok(/title="1 devolução\(ões\) sem a quantidade"/.test(els['dvTab'].innerHTML));
      const l12 = Array.from({ length: 12 }, (_, i) => (i === 11 ? { sku: 'Z', qtd: null, valor: null, sem_qtd: 1, sem_valor: 1 } : { sku: 'S' + i, qtd: 2, valor: 10, sem_qtd: 0, sem_valor: 0 }));
      assert.deepStrictEqual((await celulas({ por_sku: l12, demais_skus: null })).pop(), ['demais 2 SKU(s)', '2', '+?', 'R$ 10,00', '+?', '—'], 'o desconhecido fora das dez linhas também é dito');
    }

    /* AMB/Girassol expõem o período em intervalo(), não em janela(PERIODO) */
    delete global.janela; delete global.PERIODO;
    global.intervalo = () => ({ de: '2023-05-01', ate: '2023-05-31' });
    urls = []; global.fetch = async (u) => { urls.push(u); return resp({ quantidade: 2 }); };
    els['dvCalc'].click(); await pausa();
    assert.ok(urls.length === 1 && /de=2023-05-01/.test(urls[0]), 'não lê o período de intervalo() (AMB/Girassol)');

    /* sem período legível: não pede sem datas */
    delete global.intervalo;
    let pediu = false; global.fetch = async () => { pediu = true; return { json: async () => ({}) }; };
    els['dvCalc'].click();
    await pausa();
    assert.ok(!pediu, 'pediu a rota sem período (levaria 400)');

    console.log('OK: devolucoes do ML desenham, respeitam o periodo do painel, ordenam por motivo, usam cache, dizem o que ficou sem valor ou pela conta antiga e fecham a tabela com o total');
  })();
}

/* a fábrica serve e a GOOD liga */
{
  const fab = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'fabrica-rotas-painel.js'), 'utf8');
  assert.ok(/devolucoes-ml\.js/.test(fab), 'a fábrica não serve o script');
  assert.ok(/devolucoes-ml indisponível/.test(fab), 'erro ao gerar derrubaria o painel');
  const tela = require('./_tela-empresa').lerTela('good-checkout-offline/dashboard.html');   /* 29/10: a tela única da GOOD */
  assert.ok(/id="devolucoesMlAqui"/.test(tela), 'GOOD: sem o espaço da seção');
  assert.ok(/js\/devolucoes-ml\.js/.test(tela) || /\[\s*'dvScript'\s*,\s*'devolucoes-ml'/.test(tela), 'GOOD: não inclui o script');   /* a tela única injeta pelo carregador */
  assert.ok(require('../lib/checkout/portao-sessao').publicasDe(require('../lib/checkout/config-empresa').configCheckout('good')).includes('/good-checkout-offline/js/devolucoes-ml.js'),   /* 15/11: a lista pública é da peça do portão */
    'o script não está liberado na guarda — quem abre por ?k= tomaria 401 e a seção não carregaria');
}
