'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   🏷️ É OUTRO PRODUTO: O CADASTRO EXCLUÍDO NO BLING VIRA O SKU CERTO E A TAREFA DE REETIQUETAR (30/12/2026) — o dono: "Ou no WMS precisa ser reetiquetado" … o admin escolhe o SKU certo, a contagem
   passa pra ele e o estoquista recebe a tarefa em cada posição: "OK". As peças de PRODUÇÃO (lib/galpao-estoque › passarPara, lib/checkout/cadastro-excluido › reetiquetar, as rotas, a tarefa, a linha
   da posição e a aprovação); só o Bling e o relógio são falsos.
   ═══════════════════════════════════════════════════════════════════════════════ */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const C = require('../lib/checkout/cadastro-excluido'), SC = require('../lib/galpao-sem-cadastro'), GE = require('../lib/galpao-estoque'), V = require('../lib/produto-volumes');
console.warn = () => {}; const log = console.log;
const P1 = 'A-01-01-01-01', P2 = 'B-01-01-01-01', P3 = 'C-01-01-01-01', DEF = 'J-13-01-01-01';

async function montar() {
  const g = { dir: fs.mkdtempSync(path.join(os.tmpdir(), 'reetiquetar-')), fora: null, relogio: Date.parse('2026-12-30T18:00:00Z') };
  g.CAT = [{ id: 1, codigo: 'VELHO', nome: 'Luz velha', situacao: 'A', formato: 'S', gtin: '7898680302803' }, { id: 2, codigo: 'Certo', nome: 'Luz certa', situacao: 'A', formato: 'S', gtin: '7898680307983' }, { id: 3, codigo: 'KIT', nome: 'k', situacao: 'A', formato: 'E' },
    { id: 4, codigo: 'PAI', nome: 'p', situacao: 'A', formato: 'V' }, { id: 5, codigo: 'PARADO', nome: 'i', situacao: 'I', formato: 'S' }, { id: 6, codigo: 'MORTO', nome: 'm', situacao: 'E', formato: 'S' }];
  const blingGet = async (u) => {
    if (g.fora && g.fora.test(u)) return { ok: false, status: 503 };
    if (g.noMeio) { const f = g.noMeio; g.noMeio = null; f(); }
    const det = /^\/produtos\/(\d+)$/.exec(u), q = new URLSearchParams(u.split('?')[1] || '');
    if (det) { const x = g.CAT.find((y) => String(y.id) === det[1]); return x ? { ok: true, data: { data: Object.assign({}, x) } } : { ok: false, status: 404 }; }
    return { ok: true, data: { data: g.CAT.filter((x) => x.codigo.toUpperCase() === String(q.get('codigo')).toUpperCase()) } };
  };
  C.registrar('good', { blingGet, CACHE_DIR: g.dir, agora: () => g.relogio, dorme: async () => {}, avisar: async () => ({ ok: true }), fotoDe: (id) => (id === '2' ? 'https://x/certa.jpg' : null) });
  g.arq = path.join(g.dir, 'galpao-estoque.json'); g.E = GE.criar({ arquivo: g.arq });
  g.conta = (endereco, sku, id, qtd, o) => { const r = g.E.definir(Object.assign({ endereco, sku, qtd, quem: 'Lucas', agora: g.relogio += 1000, produto: { id: String(id), nome: 'Produto ' + sku, ean: id === 1 ? '7898680302803' : null } }, o)); return r; };
  g.exclui = async (id) => { g.CAT.find((x) => x.id === id).situacao = 'E'; C.daLista('good', g.CAT); g.relogio += 1000; await C.tocar('good'); };
  g.itens = (e) => (JSON.parse(fs.readFileSync(g.arq, 'utf8')).itens[e] || {});
  g.troca = (o) => C.reetiquetar('good', Object.assign({ sku: 'VELHO', para: 'certo', total: 15, quem: 'chefe' }, o));
  return g;
}

(async () => {
  console.log = () => {};
  /* 1. o caso: 10 + 5 do excluído em duas posições, uma delas já com o certo; o admin escolhe o certo */
  let g = await montar(); g.conta(P1, 'VELHO', 1, 10); g.conta(P2, 'VELHO', 1, 5); g.conta(P2, 'Certo', 2, 4); g.conta(P3, 'Certo', 2, 7); await g.exclui(1);
  assert.deepStrictEqual(Object.keys(SC.ler(g.dir).skus), ['VELHO']); g.relogio += 5000;
  const r = await g.troca(); assert.deepStrictEqual(r, { ok: true, para: 'Certo', qtd: 15, posicoes: [P1, P2] });
  { const a = g.itens(P1), b = g.itens(P2), em = new Date(g.relogio).toISOString();
    assert.deepStrictEqual([Object.keys(a), a.CERTO.sku, a.CERTO.qtd, a.CERTO.id, a.CERTO.nome, a.CERTO.ean, a.CERTO.img, a.CERTO.contado_por], [['CERTO'], 'Certo', 10, '2', 'Luz certa', '7898680307983', 'https://x/certa.jpg', 'Lucas']);
    assert.deepStrictEqual([Object.keys(b), b.CERTO.qtd], [['CERTO'], 9], 'junta com o que já tinha');
    for (const x of [a, b]) assert.deepStrictEqual(x.CERTO.sem_ean, { em, por: 'chefe', de: [{ sku: 'VELHO', ean: '7898680302803' }] });
    assert.deepStrictEqual([g.itens(P3).CERTO.qtd, 'sem_ean' in g.itens(P3).CERTO], [7, false], 'a posição só do certo fica como estava');
    assert.ok(!('*' in JSON.parse(fs.readFileSync(g.arq, 'utf8')).itens)); assert.deepStrictEqual(C.lista(g.dir).itens, [], 'sai da lista do admin'); }
  /* a etiqueta velha bipada: não entra, e diz qual colar */
  { const x = g.conta(P1, 'VELHO', 1, 1); assert.ok(!x.ok && /agora são o Certo: cole a etiqueta dele/.test(x.erro), x.erro); }
  /* o histórico conta a história dos dois */
  { const h = (sku) => g.E.historico({ sku }).linhas.find((l) => l.tipo === 'virou'), v = h('VELHO'), c = h('Certo');
    assert.deepStrictEqual([v.para_sku, v.quem, v.celulas], ['Certo', 'chefe', [{ endereco: P1, antes: 10, depois: 0 }, { endereco: P2, antes: 5, depois: 0 }]]);
    assert.deepStrictEqual([c.de_sku, c.celulas], ['VELHO', [{ endereco: P1, antes: 0, depois: 10 }, { endereco: P2, antes: 4, depois: 9 }]]);
    const I = require('../lib/checkout/painel/inventario-galpao'); for (const l of [v, c]) assert.ok(I.historicoHtml([l]).includes('Virou outro produto: VELHO → Certo')); }
  assert.strictEqual((await g.troca()).st, 409, 'de novo (dois toques): não está mais na lista'); assert.strictEqual(g.itens(P1).CERTO.qtd, 10);
  log('ok  a contagem passa pro produto certo, em todas as posições, e o histórico diz');

  /* 2. a tarefa em cada posição (a área de defeito também) e o ✅ Reetiquetei; contar e mover não a apagam */
  { const pede = async (gg) => { let c; const h = require('../lib/checkout/rotas-galpao-tarefas').criar({ prefixo: '/good', json: (res, st, x) => { c = x; }, readBody: async () => ({}), validarSessao: () => ({ nome: 'Lucas' }), souAdmin: () => false, CACHE_DIR: gg.dir, agora: () => gg.relogio, ehDefeito: (e) => e === DEF });
      await h({ headers: {} }, {}, new URL('http://x/good/galpao-tarefas'), 'GET'); return c.tarefas.filter((t) => t.tipo === 'ean').map((t) => [t.id, t.prioridade, t.titulo]); };
    const re = (e) => ['sis:re:' + e + '|Certo', 'amarela', 'Reetiquetar em ' + e + ': VELHO agora é Certo'];
    assert.deepStrictEqual(await pede(g), [re(P1), re(P2)]);
    g.conta(P1, 'Certo', 2, 11, { sem_ean: false }); assert.ok(g.itens(P1).CERTO.sem_ean.de, 'contar de novo não troca a etiqueta');
    const mv = g.E.mover({ de: P2, para: P3, sku: 'Certo', qtd: 9, quem: 'Lucas', agora: g.relogio += 1000 }); assert.ok(mv.ok); assert.deepStrictEqual(await pede(g), [re(P1), re(P3)], 'a marca vai com as peças');
    g.conta(DEF, 'Certo', 2, 1, { sem_ean: true }); assert.strictEqual((await pede(g)).length, 2, 'a sem etiqueta comum, na área de defeito, continua fora');
    assert.ok(g.E.mover({ de: P3, para: DEF, sku: 'Certo', qtd: 1, quem: 'Lucas', agora: g.relogio += 1000 }).ok); assert.deepStrictEqual((await pede(g)).map((x) => x[0]), [re(P1), re(P3), re(DEF)].map((x) => x[0]), 'juntou com a comum: vale a de reetiquetar');
    for (const e of [P1, P3, DEF]) { const it = g.itens(e).CERTO; assert.ok(g.E.etiquetouEan({ endereco: e, sku: 'Certo', desde: it.sem_ean.em, contado_em: it.contado_em }).ok); } assert.deepStrictEqual(await pede(g), []);
    global.esc = (s) => String(s); global.quando = () => 'hoje'; const L = require('../lib/checkout/painel/sem-etiqueta-ean-galpao').linha, x = { sku: 'Certo', qtd: 9, sem_ean: { em: 'x', por: 'chefe', de: [{ sku: 'VELHO', ean: '789' }] } };
    for (const defeito of [false, true]) assert.ok(/Reetiquetar:.*VELHO.*\(EAN 789\).*agora são <b>Certo<\/b>.*✅ Reetiquetei/.test(L(x, 0, defeito))); assert.ok(/Sem etiqueta EAN.*✅ Etiquetei/.test(L({ sku: 'C', qtd: 1, sem_ean: { em: 'x' } }, 0, false))); assert.strictEqual(L({ sku: 'C', qtd: 1, sem_ean: { em: 'x' } }, 0, true), ''); }
  log('ok  a tarefa de reetiquetar em cada posição, e só o Reetiquetei a tira');

  /* (Codex #2599) em cadeia: o VELHO virou o Certo, o Certo também foi excluído e virou o Novo — as duas etiquetas mandam pro Novo, e pro código de hoje dele */
  { g = await montar(); g.CAT.push({ id: 9, codigo: 'Novo', nome: 'Luz nova', situacao: 'A', formato: 'S' }); g.conta(P1, 'VELHO', 1, 15); await g.exclui(1); assert.ok((await g.troca()).ok); await g.exclui(2); assert.ok((await g.troca({ sku: 'Certo', para: 'Novo' })).ok);
    const diz = () => ['VELHO', 'Certo'].map((s) => /agora são o (\S+):/.exec(g.conta(P2, s, 1, 1).erro)[1]); assert.deepStrictEqual(diz(), ['Novo', 'Novo']); assert.deepStrictEqual(g.itens(P1).NOVO.sem_ean.de.map((x) => x.sku), ['Certo', 'VELHO'], 'a tarefa diz as duas etiquetas');
    assert.ok(g.E.trocarSku({ id: '9', de: 'NOVO', para: 'Novo-2' }).ok); assert.deepStrictEqual(diz(), ['Novo-2', 'Novo-2']); }
  /* (Codex #2599) o código do certo já foi de outro produto, que mudou de nome no Bling: as peças ficam no certo, não no outro */
  { g = await montar(); g.conta(P2, 'Certo', 8, 5); assert.ok(g.E.trocarSku({ id: '8', de: 'CERTO', para: 'OUTRO' }).ok); g.conta(P1, 'VELHO', 1, 15); await g.exclui(1); assert.ok((await g.troca()).ok);
    assert.deepStrictEqual(g.E.ondeEsta('Certo').locais.map((x) => [x.endereco, x.qtd]), [[P1, 15]]); assert.ok(g.E.mover({ de: P1, para: P3, sku: 'Certo', qtd: 15, quem: 'Lucas' }).ok); assert.strictEqual(g.itens(P2).OUTRO.qtd, 5); }
  /* 3. a aprovação: a foto do saldo era de outro cadastro — não serve de base, nem a aprovação de antes do certo */
  { g = await montar(); const foto = (x, bling) => assert.ok(g.E.referencia({ sku: x.referencia.sku, id: x.referencia.id, bling, produto_id: x.referencia.produto_id }).ok), base = () => require('../lib/checkout/rotas-galpao-aprovar').referenciaDe(g.E.resumo().produtos.find((x) => x.chave === 'CERTO'));
    foto(g.conta(P1, 'VELHO', 1, 10), 10); foto(g.conta(P3, 'Certo', 2, 7), 7); assert.deepStrictEqual([base().ok, base().bling], [true, 7], 'o cenário'); await g.exclui(1); assert.ok((await g.troca({ total: 10 })).ok);
    assert.ok(!base().ok && /vieram do VELHO/.test(base().motivo), JSON.stringify(base())); assert.ok(g.E.resumo().produtos.find((x) => x.chave === 'CERTO').refs.some((x) => x.refeito)); }
  log('ok  a aprovação compara com o Bling de agora');

  /* 4. a caixa fechada, as soltas e a caixa com código vão junto; o que não se junta é recusado, e nada muda */
  { g = await montar(); g.conta(P1, 'VELHO', 1, 23, { master: true, por_caixa: 10, soltas: 3, medida: { l: 40, a: 30, p: 20 } }); g.conta(P2, 'VELHO', 1, 12);
    const d = JSON.parse(fs.readFileSync(g.arq, 'utf8')); Object.assign(d.itens[P2].VELHO, { master: true, lpn: ['CXM-000001'] }); d.lpn = { 'CXM-000001': { chave: 'VELHO', sku: 'VELHO', pecas: 12 } }; fs.writeFileSync(g.arq, JSON.stringify(d));
    await g.exclui(1); assert.ok((await g.troca({ total: 35 })).ok); const a = g.itens(P1).CERTO, b = g.itens(P2).CERTO, f = JSON.parse(fs.readFileSync(g.arq, 'utf8'));
    assert.deepStrictEqual([a.qtd, a.master, a.por_caixa, a.soltas, a.medida, b.lpn, f.lpn['CXM-000001'].chave, f.lpn['CXM-000001'].sku, f.caixas.CERTO.n, 'VELHO' in f.caixas], [23, true, 10, 3, { l: 40, a: 30, p: 20 }, ['CXM-000001'], 'CERTO', 'Certo', 10, false]);
    g = await montar(); g.conta(P1, 'VELHO', 1, 10); g.conta(P2, 'VELHO', 1, 20, { master: true, por_caixa: 10 }); g.conta(P2, 'Certo', 2, 24, { master: true, por_caixa: 12 }); await g.exclui(1);
    const antes = fs.readFileSync(g.arq, 'utf8'), x = await g.troca({ total: 30 }); assert.deepStrictEqual([x.st, x.erro.includes(P2) && /mova as peças do VELHO/.test(x.erro), fs.readFileSync(g.arq, 'utf8') === antes], [409, true, true], 'tudo ou nada: ' + x.erro);
    assert.ok(g.E.mover({ de: P2, para: P3, sku: 'VELHO', qtd: 20, quem: 'Lucas', agora: g.relogio += 1000 }).ok); assert.ok((await g.troca({ total: 30 })).ok, 'moveu: agora vai'); }
  log('ok  as caixas vão junto, e é tudo ou nada');

  /* 5. o que não pode: nada muda, e o motivo sai */
  { g = await montar(); g.conta(P1, 'VELHO', 1, 15); g.conta(P2, 'MORTO', 6, 2);
    const nao = async (o, st, re) => { const antes = fs.readFileSync(g.arq, 'utf8'), x = await g.troca(o); assert.deepStrictEqual([x.ok, x.st, re.test(x.erro)], [false, st, true], JSON.stringify([o, x])); assert.strictEqual(fs.readFileSync(g.arq, 'utf8'), antes); };
    await nao({}, 409, /não está mais na lista/);   /* (o vivo nunca passa) */
    await g.exclui(1); await nao({ total: 14 }, 409, /mudou/); await nao({ para: 'velho' }, 400, /mesmo SKU/); await nao({ para: '' }, 400, /falta/); await nao({ para: 'KIT' }, 409, /é um kit/); await nao({ para: 'PAI' }, 409, /produto pai/); await nao({ para: 'PARADO' }, 409, /inativo/);
    await nao({ para: 'NAO-EXISTE' }, 409, /não achei/); await nao({ para: 'MORTO' }, 409, /não tem cadastro/);
    g.fora = /codigo=VELHO/; await nao({}, 502, /não respondeu/); g.fora = /codigo=certo/i; await nao({}, 502, /não respondeu/); g.fora = /produtos\/2$/; await nao({}, 502, /não respondeu/); g.fora = null;
    V.marcar(g.dir, 'CERTO', 2, 'chefe'); await nao({}, 409, /mais de uma caixa/); V.marcar(g.dir, 'CERTO', 1, 'chefe');
    assert.ok(g.E.travar('Certo')); await nao({}, 423, /lançando/); g.E.soltar('Certo');
    { let foi = null; g.noMeio = () => { foi = g.conta(P1, 'VELHO', 1, 9); }; const x = await g.troca(); assert.deepStrictEqual([foi.ok, x.st, g.itens(P1).VELHO.qtd], [true, 409, 9], 'contaram durante a espera do Bling'); }
    g.CAT[0].situacao = 'A'; await nao({ total: 9 }, 409, /tem cadastro no Bling de novo/); assert.deepStrictEqual(Object.keys(SC.ler(g.dir).skus), ['MORTO'], 'restaurado: solta'); }
  { g = await montar(); g.conta(P1, 'VELHO', 1, 15); g.conta(P2, 'Certo', 77, 1); await g.exclui(1); const x = await g.troca(); assert.ok(x.st === 409 && /outro cadastro/.test(x.erro), JSON.stringify(x)); }
  log('ok  o que não pode é recusado, sem mexer em nada');

  /* 6. a rota: só o admin, com a proteção de sempre */
  { g = await montar(); g.conta(P1, 'VELHO', 1, 15); await g.exclui(1);
    const R = require('../lib/checkout/rotas-sem-cadastro').criar({ prefixo: '/good', json: (res, st, c) => { res.st = st; res.c = c; }, readBody: async (q) => q.corpo, validarSessao: (c) => c, marca: { LOGO: 'x', PREFIXO: '/good', NOME: 'GOOD' }, souAdmin: (n) => n === 'chefe', CACHE_DIR: g.dir, empresa: 'good' });
    const pede = async (quem, corpo, h, m) => { const res = {}; await R({ headers: Object.assign({ cookie: quem, host: 'x', 'content-type': 'application/json' }, h), method: m || 'POST', corpo }, res, new URL('http://x/good/sem-cadastro-reetiquetar'), m || 'POST'); return res; }, bom = { sku: 'VELHO', para: 'Certo', total: 15 };
    assert.deepStrictEqual([(await pede('', bom)).st, (await pede('Lucas', bom)).st, (await pede('chefe', bom, { origin: 'https://outro' })).st, (await pede('chefe', bom, {}, 'GET')).st], [401, 403, 403, 405]);
    for (const c of [{ sku: 'VELHO', total: 15 }, { sku: 'VELHO', para: 'Certo' }, { sku: 'VELHO', para: 'Certo', total: '15' }, { para: 'Certo', total: 15 }]) assert.strictEqual((await pede('chefe', c)).st, 400);
    assert.ok(g.itens(P1).VELHO, 'nada passou'); const x = await pede('chefe', bom); assert.deepStrictEqual([x.st, x.c.qtd, g.itens(P1).CERTO.sem_ean.por], [200, 15, 'chefe']); }
  log('ok  a rota, só do admin');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.stack ? e.stack : e); process.exit(1); });
