'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   🚫 O PRODUTO CONTADO NO GALPÃO SEM CADASTRO NO BLING (30/12/2026) — o dono: "Nunca pode ter produto no WMS q não esteja vinculado no Bling. Nunca!" … "Se foi excluído, é por alguma razão.
   Mas se tem caixa no WMS, tem q sinalizar". As peças de PRODUÇÃO (lib/checkout/cadastro-excluido, galpao-sem-cadastro, a contagem, os produtos novos, o aviso do Bling, as rotas); só o
   Bling, o relógio e o e-mail são falsos.
   ═══════════════════════════════════════════════════════════════════════════════ */
const assert = require('assert'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const C = require('../lib/checkout/cadastro-excluido'), SC = require('../lib/galpao-sem-cadastro'), GE = require('../lib/galpao-estoque');
console.warn = () => {}; const log = console.log;

function montar(o) {
  const g = Object.assign({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'sem-cadastro-')), fora: null, urls: [], emails: [], email: { ok: true }, relogio: Date.parse('2026-12-30T17:00:00Z') }, o);
  g.CAT = [{ id: 1, codigo: 'LUZ-1', nome: 'Luz um', situacao: 'A', formato: 'S' }, { id: 2, codigo: 'LUZ-2', nome: 'Luz dois', situacao: 'A', formato: 'S' }, { id: 3, codigo: 'NAO-CONTADO', nome: 'x', situacao: 'E', formato: 'S' }];
  g.blingGet = async (u) => {
    g.urls.push(u); if (g.fora) return { ok: false, status: g.fora };
    const det = /^\/produtos\/(\d+)$/.exec(u), q = new URLSearchParams(u.split('?')[1] || '');
    if (det) { const x = g.CAT.find((y) => String(y.id) === det[1]); return x ? { ok: true, data: { data: Object.assign({}, x) } } : { ok: false, status: 404 }; }
    const vivos = q.get('criterio') === '5' ? g.CAT : g.CAT.filter((x) => x.situacao === 'A');   /* (sem o critério, o Bling não mostra os excluídos) */
    return { ok: true, data: { data: q.has('codigo') ? vivos.filter((x) => x.codigo === q.get('codigo')) : q.get('pagina') === '1' ? vivos : [] } };
  };
  C.registrar('good', { blingGet: g.blingGet, CACHE_DIR: g.dir, telaUrl: 'https://x/good/sem-cadastro', agora: () => g.relogio, dorme: async () => {}, avisar: async (m) => { g.emails.push(m); return g.email; } });
  g.E = GE.criar({ arquivo: path.join(g.dir, 'galpao-estoque.json') });
  g.conta = (endereco, sku, id, qtd) => g.E.definir({ endereco, sku, qtd, quem: 'Lucas', produto: id ? { id: String(id), nome: 'Produto ' + sku } : { nome: 'Produto ' + sku } });
  g.marcados = () => Object.keys(SC.ler(g.dir).skus); g.suspeitos = () => Object.keys(SC.ler(g.dir).suspeitos); g.excluir = (id) => { g.CAT.find((x) => x.id === id).situacao = 'E'; };
  return g;
}

(async () => {
  console.log = () => {};
  /* 1. excluído com peça no galpão: suspeita pela lista, confirmação no Bling, marca e UM e-mail com o que o dono precisa */
  let g = montar(); g.conta('A-01-01-01-01', 'LUZ-1', 1, 10); g.conta('B-02-01-01-01', 'LUZ-1', 1, 5); g.conta('A-01-01-01-01', 'LUZ-2', 2, 7);
  assert.strictEqual(C.daLista('good', g.CAT), 0, 'tudo vivo: nada'); assert.deepStrictEqual(await C.tocar('good'), { ok: true, marcados: 0, soltos: 0, religados: 0, faltam: 0 }); assert.strictEqual(g.urls.length, 0, 'e nenhuma pergunta ao Bling');
  g.excluir(1); assert.strictEqual(C.daLista('good', g.CAT), 1); assert.deepStrictEqual([g.suspeitos(), g.marcados(), g.urls.length], [['LUZ-1'], [], 0], 'suspeito não é marcado');
  assert.strictEqual((await C.tocar('good')).marcados, 1); assert.deepStrictEqual([g.marcados(), g.suspeitos()], [['LUZ-1'], []]);
  assert.strictEqual(g.emails.length, 1); assert.ok(/LUZ-1[\s\S]*EXCLUÍDO[\s\S]*15 peças no galpão[\s\S]*A-01-01-01-01 \(10\), B-02-01-01-01 \(5\)[\s\S]*Restaure[\s\S]*https:\/\/x\/good\/sem-cadastro/.test(g.emails[0].texto) && !/LUZ-2|NAO-CONTADO/.test(g.emails[0].texto), g.emails[0].texto);
  C.daLista('good', g.CAT); await C.tocar('good'); await C.tocar('good'); assert.strictEqual(g.emails.length, 1, 'um e-mail só');
  /* 2. a trava: peça a mais não entra; contar menos, igual, mover e zerar seguem; o outro produto da posição, normal */
  { const r = g.conta('A-01-01-01-01', 'luz-1', 1, 11); assert.deepStrictEqual([r.ok, r.sem_cadastro, /EXCLUÍDO no Bling.*nada foi lançado/.test(r.erro)], [false, true, true]);
    assert.strictEqual(g.conta('C-01-01-01-01', 'LUZ-1', 1, 1).ok, false, 'nem em outra posição'); assert.ok(g.conta('A-01-01-01-01', 'LUZ-1', 1, 10).ok, 'o mesmo número'); assert.ok(g.conta('A-01-01-01-01', 'LUZ-1', 1, 8).ok, 'menos');
    assert.ok(g.conta('A-01-01-01-01', 'LUZ-2', 2, 9).ok); const m = g.E.mover({ de: 'B-02-01-01-01', para: 'C-01-01-01-01', sku: 'LUZ-1', qtd: 5, quem: 'Lucas' }); assert.ok(m.ok, JSON.stringify(m)); assert.ok(g.conta('C-01-01-01-01', 'LUZ-1', 1, 0).ok, 'zerar'); }
  { const l = C.lista(g.dir); assert.deepStrictEqual([l.itens.length, l.itens[0].sku, l.itens[0].motivo, l.itens[0].total, l.itens[0].locais], [1, 'LUZ-1', 'excluido', 8, [{ endereco: 'A-01-01-01-01', qtd: 8 }]]); }
  /* 3. "Excluí errado": restaurou — pelo botão, e sozinho pela lista */
  assert.deepStrictEqual(await C.conferir('good', 'LUZ-1'), { ok: true, situacao: 'marcado' }, 'ainda excluído'); g.CAT[0].situacao = 'A'; assert.deepStrictEqual(await C.conferir('good', 'luz-1'), { ok: true, situacao: 'livre' });
  assert.deepStrictEqual([g.marcados(), g.conta('A-01-01-01-01', 'LUZ-1', 1, 12).ok], [[], true]);
  g.excluir(1); C.daLista('good', g.CAT); await C.tocar('good'); assert.deepStrictEqual([g.marcados(), g.emails.length], [['LUZ-1'], 2], 'excluiu de novo: avisa de novo'); g.CAT[0].situacao = 'A'; C.daLista('good', g.CAT); assert.strictEqual((await C.tocar('good')).soltos, 1); assert.deepStrictEqual(g.marcados(), []);
  log('ok  excluído com peça: marca, avisa uma vez, trava o que é a mais e solta quando restaura');

  /* 4. o Bling não respondeu: não marca, não solta, e tenta de novo */
  g = montar(); g.conta('A-01-01-01-01', 'LUZ-1', 1, 10); g.excluir(1); C.daLista('good', g.CAT); g.fora = 429; assert.deepStrictEqual([(await C.tocar('good')).faltam, g.marcados(), g.suspeitos()], [1, [], ['LUZ-1']]);
  assert.strictEqual((await C.conferir('good', 'LUZ-1')).st, 502); g.fora = null; await C.tocar('good'); assert.deepStrictEqual(g.marcados(), ['LUZ-1']); g.fora = 503; assert.strictEqual((await C.conferir('good', 'LUZ-1')).ok, false); assert.deepStrictEqual(g.marcados(), ['LUZ-1'], 'sem resposta: continua marcado');
  /* a página cheia (pode haver um cadastro vivo fora dela) não prova que todos foram excluídos */
  g = montar(); g.conta('A-01-01-01-01', 'LUZ-1', 1, 10); g.excluir(1); for (let i = 0; i < 12; i++) g.CAT.push({ id: 100 + i, codigo: 'LUZ-1', nome: 'x', situacao: 'E', formato: 'S' }); C.daLista('good', g.CAT); await C.tocar('good'); assert.deepStrictEqual([g.marcados(), g.suspeitos()], [[], ['LUZ-1']], 'não deu pra concluir');
  /* (Codex #2591) o que não deu pra concluir não prende os outros da fila */
  g.conta('A-01-01-01-01', 'LUZ-2', 2, 4); g.excluir(2); C.daLista('good', g.CAT); await C.tocar('good'); assert.deepStrictEqual([g.marcados(), g.suspeitos()], [['LUZ-2'], ['LUZ-1']]);
  /* e com o Bling fora do ar não insiste na fila inteira; na volta seguinte começa pelos que não foram perguntados */
  g = montar(); for (let i = 0; i < 8; i++) { g.CAT.push({ id: 200 + i, codigo: 'F' + i, nome: 'f', situacao: 'E', formato: 'S' }); g.conta('A-01-01-01-01', 'F' + i, 200 + i, 1); } C.daLista('good', g.CAT); g.relogio += 1000; g.fora = 503; g.urls.length = 0; await C.tocar('good'); const doze = new Set(g.urls.map((u) => (/codigo=(F\d)/.exec(u) || [])[1]).filter(Boolean)); assert.deepStrictEqual([...doze], ['F0', 'F1', 'F2']);
  g.relogio += 600000; g.urls.length = 0; await C.tocar('good'); assert.deepStrictEqual([...new Set(g.urls.map((u) => (/codigo=(F\d)/.exec(u) || [])[1]).filter(Boolean))], ['F3', 'F4', 'F5']);
  /* (Codex #2591) SKU que é só número (o JavaScript põe os menores na frente): o já confirmado não toma a vez, e quem chegou antes é perguntado antes */
  g = montar(); for (let i = 100; i < 125; i++) { g.CAT.push({ id: i, codigo: String(i), nome: 'f', situacao: 'E', formato: 'S' }); g.conta('A-01-01-01-01', String(i), i, 1); }
  for (let v = 0; v < 2; v++) { C.daLista('good', g.CAT); g.relogio += 1000; await C.tocar('good'); } assert.strictEqual(g.marcados().length, 25); assert.strictEqual(C.daLista('good', g.CAT), 0);
  g = montar(); g.CAT.push({ id: 500, codigo: '500', nome: 'f', situacao: 'E', formato: 'S' }, { id: 100, codigo: '100', nome: 'f', situacao: 'E', formato: 'S' }); g.conta('A-01-01-01-01', '500', 500, 1); C.daLista('good', g.CAT); g.relogio += 1000; g.conta('A-01-01-01-01', '100', 100, 1); C.daLista('good', g.CAT); g.urls.length = 0; await C.tocar('good'); assert.ok(/codigo=500/.test(g.urls[0]), g.urls[0]);
  /* (Codex #2591) muitos de uma vez: o e-mail corta em 4.000 letras — vão em vários, e todos aparecem */
  g = montar(); for (let i = 0; i < 20; i++) { const s = 'PRODUTO-COMPRIDO-' + (100 + i); g.CAT.push({ id: 300 + i, codigo: s, nome: 'n', situacao: 'E', formato: 'S' }); g.E.definir({ endereco: 'A-01-01-01-01', sku: s, qtd: 1, quem: 'x', produto: { id: String(300 + i), nome: 'Nome bem comprido '.repeat(11) } }); }
  C.daLista('good', g.CAT); await C.tocar('good'); assert.ok(g.emails.length > 1 && g.emails.every((m) => m.texto.length < 4000)); assert.strictEqual(new Set(g.emails.flatMap((m) => m.texto.match(/PRODUTO-COMPRIDO-\d+/g))).size, 20); { const n = g.emails.length; await C.tocar('good'); assert.strictEqual(g.emails.length, n); }
  /* (Codex #2591) o produto em 2 volumes: a caixa 2 é do cadastro dele — também barrada, e aparece na lista (até quando só ela está contada) */
  g = montar(); require('../lib/produto-volumes').marcar(g.dir, 'LUZ-1', 2, 'chefe'); g.conta('B-01-01-01-01', 'LUZ-1-parte2', null, 4); g.excluir(1); C.daLista('good', g.CAT, true); await C.tocar('good');
  assert.deepStrictEqual([g.marcados(), g.conta('B-01-01-01-01', 'LUZ-1-parte2', null, 5).sem_cadastro, g.conta('B-01-01-01-01', 'LUZ-1-parte2', null, 3).ok, C.lista(g.dir).itens[0].locais], [['LUZ-1'], true, true, [{ endereco: 'B-01-01-01-01', qtd: 3, caixa: 2 }]]); assert.ok(g.emails[0].texto.includes('  4 da caixa 2 no galpão: B-01-01-01-01 (4, caixa 2)'), g.emails[0].texto);
  { const q = () => C.lista(g.dir).itens[0].quantos; assert.strictEqual(q(), '3 da caixa 2'); g.conta('B-01-01-01-01', 'LUZ-1-parte2', null, 1); assert.strictEqual(q(), '1 da caixa 2'); }
  { const h = montar(); require('../lib/produto-volumes').marcar(h.dir, 'LUZ-1', 2, 'chefe'); h.conta('A-01-01-01-01', 'LUZ-1', 1, 1); h.conta('B-01-01-01-01', 'LUZ-1-parte2', null, 4); h.excluir(1); C.suspeitar('good', ['1']); await C.tocar('good'); assert.deepStrictEqual([C.lista(h.dir).itens[0].quantos, C.lista(h.dir).itens[0].total], ['1 peça + 4 da caixa 2', 1]); }
  /* o e-mail que não saiu vai na próxima, até 5 vezes */
  g = montar({ email: { ok: false } }); g.conta('A-01-01-01-01', 'LUZ-1', 1, 10); g.excluir(1); C.daLista('good', g.CAT); for (let i = 0; i < 8; i++) await C.tocar('good'); assert.strictEqual(g.emails.length, 5, 'não insiste pra sempre');

  /* 5. excluiu e refez com o mesmo SKU: é o mesmo produto — a contagem passa pro id do vivo, sem alarme; o Desfazer não volta o velho */
  g = montar(); g.conta('A-01-01-01-01', 'LUZ-1', 1, 10); const ref = g.conta('A-01-01-01-01', 'LUZ-1', 1, 12).referencia.id; g.excluir(1); g.CAT.push({ id: 50, codigo: 'LUZ-1', nome: 'Luz um nova', situacao: 'A', formato: 'S' });
  C.daLista('good', g.CAT); assert.strictEqual((await C.tocar('good')).religados, 1); const ids = () => { const d = JSON.parse(fs.readFileSync(path.join(g.dir, 'galpao-estoque.json'), 'utf8')); return Object.values(d.itens).flatMap((x) => Object.values(x)).map((x) => x.sku + ':' + x.id + ':' + x.qtd); };
  assert.deepStrictEqual([ids(), g.marcados(), g.emails.length], [['LUZ-1:50:12'], [], 0]); assert.ok(g.E.desfazer({ quem: 'Lucas', id: ref }).ok); assert.deepStrictEqual(ids(), ['LUZ-1:50:10']);
  /* (Codex #2591) a foto do saldo era do cadastro velho: não serve de base pra aprovar no novo — nem a que volta no Desfazer, nem a do "não está aqui" */
  { g = montar(); const foto = (r, pid, bling) => g.E.referencia({ sku: 'LUZ-1', id: r.referencia.id, bling, produto_id: pid }), base = () => require('../lib/checkout/rotas-galpao-aprovar').referenciaDe(g.E.resumo().produtos.find((x) => x.sku === 'LUZ-1'));
    foto(g.conta('A-01-01-01-01', 'LUZ-1', 1, 10), 1, 10); foto(g.conta('B-01-01-01-01', 'LUZ-1', 1, 3), 1, 10); foto(g.conta('B-01-01-01-01', 'LUZ-1', 1, 0), 1, 10); const ult = g.conta('A-01-01-01-01', 'LUZ-1', 1, 12); foto(ult, 1, 10); assert.deepStrictEqual([base().ok, base().id], [true, '1'], 'o cenário');
    g.excluir(1); g.CAT.push({ id: 50, codigo: 'LUZ-1', nome: 'nova', situacao: 'A', formato: 'S' }); C.daLista('good', g.CAT); await C.tocar('good'); assert.ok(!base().ok && /excluído e refeito/.test(base().motivo), JSON.stringify(base()));
    const fotos = () => g.E.resumo().produtos.find((x) => x.sku === 'LUZ-1').refs.map((r) => [r.endereco, r.zero ? 'zero' : 'conta', r.bling, r.produto_id || null]).sort().map(String);
    assert.deepStrictEqual(fotos(), ['A-01-01-01-01,conta,,', 'B-01-01-01-01,zero,,'], 'uma por uma: a da posição e a do "não está aqui"');
    assert.ok(g.E.desfazer({ quem: 'Lucas', id: ult.referencia.id }).ok); assert.ok(!base().ok && /excluído e refeito/.test(base().motivo), 'o que voltou no Desfazer: ' + JSON.stringify(base()));
    foto(g.conta('A-01-01-01-01', 'LUZ-1', 50, 10), 50, 4); assert.ok(!base().ok, 'falta a do "não está aqui"'); foto(g.conta('B-01-01-01-01', 'LUZ-1', 50, 0), 50, 4); assert.deepStrictEqual([base().ok, base().id, base().bling], [true, '50', 4], 'contou de novo: a base é a do novo'); C.suspeitar('good', ['50']); await C.tocar('good'); assert.strictEqual(base().ok, true, 'e fica'); }
  { const g = montar(), foto = (r, pid, bling) => g.E.referencia({ sku: 'LUZ-1', id: r.referencia.id, bling, produto_id: pid }); foto(g.conta('A-01-01-01-01', 'LUZ-1', 1, 10), 1, 10); foto(g.conta('B-01-01-01-01', 'LUZ-1', 1, 3), 1, 10); foto(g.conta('B-01-01-01-01', 'LUZ-1', 50, 4), 50, 7);
    assert.ok(g.E.religar('LUZ-1', 1, 50).mudou > 0); assert.deepStrictEqual(g.E.resumo().produtos[0].refs.map((r) => [r.endereco, r.bling]).sort().map(String), ['A-01-01-01-01,', 'B-01-01-01-01,7'], 'a foto que já era do cadastro novo fica'); }
  /* o código passou pra OUTRO produto, e o contado está vivo com código novo: nunca religa no errado */
  g = montar(); g.conta('A-01-01-01-01', 'LUZ-1', 1, 10); C.suspeitar('good', ['1']); g.CAT[0].codigo = 'LUZ-1-NOVO'; g.CAT.push({ id: 51, codigo: 'LUZ-1', nome: 'outro', situacao: 'A', formato: 'S' }); assert.strictEqual((await C.tocar('good')).soltos, 1); assert.deepStrictEqual(ids(), ['LUZ-1:1:10'], 'quem acompanha a troca de código é outra peça');
  /* o SKU que virou KIT ou PAI não é o cadastro da peça */
  g = montar(); g.conta('A-01-01-01-01', 'LUZ-1', 1, 10); g.excluir(1); g.CAT.push({ id: 52, codigo: 'LUZ-1', nome: 'kit', situacao: 'A', formato: 'E' }); C.daLista('good', g.CAT); await C.tocar('good'); assert.deepStrictEqual([g.marcados(), ids()], [['LUZ-1'], ['LUZ-1:1:10']]);
  log('ok  o Bling fora do ar, o cadastro refeito, o código que mudou de dono');

  /* 6. a lista INTEIRA da noite: o apagado de vez e o que nunca teve vínculo; a lista em pedaço não prova ausência */
  g = montar(); g.conta('A-01-01-01-01', 'LUZ-1', 1, 10); assert.strictEqual(C.daLista('good', g.CAT.slice(1)), 0, 'não estar num pedaço da lista não prova nada'); assert.strictEqual(C.daLista('good', g.CAT.slice(1), true), 1);
  g = montar(); g.conta('A-01-01-01-01', 'LUZ-1', 1, 10); g.conta('A-01-01-01-01', 'SEM-VINCULO', null, 3); g.conta('A-01-01-01-01', 'LUZ-2', null, 4); g.CAT.splice(0, 1);
  assert.strictEqual(C.daLista('good', g.CAT), 0, 'o pedaço da lista'); assert.strictEqual(C.daLista('good', g.CAT, true), 2); await C.tocar('good');
  assert.deepStrictEqual(g.marcados().sort(), ['LUZ-1', 'SEM-VINCULO']); assert.deepStrictEqual(C.lista(g.dir).itens.map((x) => x.motivo), ['sumiu', 'sumiu']); assert.ok(/não existe cadastro/.test(g.conta('B-01-01-01-01', 'SEM-VINCULO', null, 1).erro));
  /* contou zero: sai da lista (e do registro, quando a passada olhar) */
  g.conta('A-01-01-01-01', 'SEM-VINCULO', null, 0); assert.deepStrictEqual(C.lista(g.dir).itens.map((x) => x.sku), ['LUZ-1']); assert.strictEqual((await C.conferir('good', 'SEM-VINCULO')).situacao, 'marcado', 'zerado, continua sem cadastro: não volta a entrar');
  /* (Codex #2591) o marcado que zerou, restaurado (ou cadastrado) no Bling: solta sozinho */
  g.conta('A-01-01-01-01', 'LUZ-1', 1, 0); C.daLista('good', g.CAT); await C.tocar('good'); assert.deepStrictEqual(g.marcados().sort(), ['LUZ-1', 'SEM-VINCULO']);
  g.CAT.push({ id: 1, codigo: 'LUZ-1', nome: 'x', situacao: 'A', formato: 'S' }, { id: 60, codigo: 'SEM-VINCULO', nome: 'x', situacao: 'A', formato: 'S' }); C.daLista('good', g.CAT); await C.tocar('good'); assert.deepStrictEqual([g.marcados(), g.conta('A-01-01-01-01', 'LUZ-1', 1, 3).ok], [[], true]);
  /* o registro que não lê: ninguém é barrado, e a tela diz */
  fs.writeFileSync(path.join(g.dir, SC.ARQUIVO), '{quebrado'); assert.strictEqual(g.conta('A-01-01-01-01', 'LUZ-1', 1, 11).ok, true); assert.strictEqual(C.lista(g.dir).ok, false); assert.strictEqual((await C.tocar('good')).ok, false);

  /* 7. as duas portas: a passada dos 10 minutos (os alterados vêm com os excluídos) e o aviso do Bling na hora */
  const portas = (x) => {
    const IDX = path.join(x.dir, 'idx.json'), readJson = (f, v) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return v; } }, lerIndiceEan = () => readJson(IDX, {});
    const P = require('../lib/checkout/produtos').criar({ tag: 'T', base: { blingGet: x.blingGet, sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan, writeJson: (f, y) => fs.writeFileSync(f, JSON.stringify(y)), readJson, EAN_INDEX_FILE: IDX, CACHE_DIR: x.dir } });
    P.salvarNoIndiceEan(x.CAT[0]); const base = { blingGet: x.blingGet, lerIndiceEan, salvarNoIndiceEan: P.salvarNoIndiceEan, produtoDetalhe: P.produtoDetalhe, esquecerDetalhe: P.esquecerDetalhe, primeiroEan: P.primeiroEan, CACHE_DIR: x.dir, agora: () => x.relogio, dorme: async () => {}, pausaMs: 0 };
    require('../lib/checkout/produtos-novos-indice').registrar('good', base); require('../lib/checkout/aviso-bling').registrar('good', Object.assign({ segredos: () => ['s'.repeat(20)], novos: async () => ({ ok: true }) }, base)); };
  g = montar(); g.conta('A-01-01-01-01', 'LUZ-1', 1, 10); portas(g); g.excluir(1); assert.ok((await require('../lib/checkout/produtos-novos-indice').tocar('good')).ok); assert.deepStrictEqual(g.suspeitos(), ['LUZ-1'], 'a passada viu: ' + g.urls); await C.tocar('good'); assert.deepStrictEqual(g.marcados(), ['LUZ-1']);
  /* (Codex #2591) o contado sem o id do Bling — só a caixa 2 dele, ou contado antes de guardar o id: as duas portas o acham pelo código */
  for (const contar of [(x) => { require('../lib/produto-volumes').marcar(x.dir, 'LUZ-1', 2, 'chefe'); x.conta('B-01-01-01-01', 'LUZ-1-parte2', null, 4); }, (x) => x.conta('A-01-01-01-01', 'LUZ-1', null, 10)]) {
    g = montar(); contar(g); portas(g); g.excluir(1); assert.ok((await require('../lib/checkout/produtos-novos-indice').tocar('good')).ok); await C.tocar('good'); assert.deepStrictEqual(g.marcados(), ['LUZ-1'], 'a passada de 10 minutos');
    const aviso = async () => { const A = require('../lib/checkout/aviso-bling'), c = JSON.stringify({ event: 'product.updated', data: { id: 1 } }); A.receber('good', c, 'sha256=' + crypto.createHmac('sha256', 's'.repeat(20)).update(c).digest('hex')); await A.parado('good'); return g.marcados(); };
    g = montar(); contar(g); portas(g); assert.deepStrictEqual(await aviso(), []); g.excluir(1); assert.deepStrictEqual(await aviso(), ['LUZ-1'], 'o aviso do Bling');
    g = montar(); contar(g); g.excluir(1); g.CAT.push({ id: 60, codigo: 'LUZ-1', nome: 'x', situacao: 'A', formato: 'S' }); assert.strictEqual(C.daLista('good', g.CAT), 0, 'tem um vivo com o mesmo código na lista'); }
  for (const [evento, some] of [['product.updated', false], ['product.deleted', true]]) {
    g = montar(); g.conta('A-01-01-01-01', 'LUZ-1', 1, 10); portas(g); if (some) g.CAT.splice(0, 1); else g.excluir(1);
    const A = require('../lib/checkout/aviso-bling'), c = JSON.stringify({ event: evento, data: { id: 1 } }); assert.strictEqual(A.receber('good', c, 'sha256=' + crypto.createHmac('sha256', 's'.repeat(20)).update(c).digest('hex')).status, 200); await A.parado('good');
    assert.deepStrictEqual([g.marcados(), g.emails.length], [['LUZ-1'], 1], evento + ': na hora'); }
  log('ok  a lista da noite, a passada dos 10 minutos e o aviso do Bling');

  /* 8. as rotas: só o admin; a tela com a marca e sem o que é de outro */
  const R = require('../lib/checkout/rotas-sem-cadastro').criar({ prefixo: '/good', json: (res, st, c) => { res.st = st; res.c = c; }, readBody: async (q) => q.corpo, validarSessao: (c) => c, marca: { LOGO: 'x', PREFIXO: '/good', NOME: 'GOOD' }, souAdmin: (n) => n === 'chefe', CACHE_DIR: g.dir, empresa: 'good' });
  const pede = async (m, u, quem, corpo, h) => { const res = { writeHead: (s) => { res.st = s; }, end: (t) => { res.t = t; } }; return (await R({ headers: Object.assign({ cookie: quem, host: 'x', 'content-type': 'application/json' }, h), method: m, corpo }, res, new URL('http://x' + u), m)) ? res : null; };
  assert.strictEqual(await pede('GET', '/good/outra', 'chefe'), null);
  for (const [m, u] of [['GET', '/good/sem-cadastro'], ['GET', '/good/sem-cadastro-lista'], ['POST', '/good/sem-cadastro-conferir']]) assert.deepStrictEqual([(await pede(m, u, '')).st, (await pede(m, u, 'Lucas', { sku: 'LUZ-1' })).st], [401, 403], u);
  assert.deepStrictEqual((await pede('GET', '/good/sem-cadastro-lista', 'chefe')).c.itens.map((x) => x.sku), ['LUZ-1']); { const t = (await pede('GET', '/good/sem-cadastro', 'chefe')).t; assert.ok(t.includes("const MOD = '/good'") && !/\{\{/.test(t) && /Sem cadastro no Bling/.test(t)); }
  assert.strictEqual((await pede('POST', '/good/sem-cadastro-conferir', 'chefe', {})).st, 400); assert.strictEqual((await pede('GET', '/good/sem-cadastro-conferir', 'chefe')).st, 405); assert.strictEqual((await pede('POST', '/good/sem-cadastro-conferir', 'chefe', { sku: 'LUZ-1' }, { origin: 'https://outro' })).st, 403);
  g.CAT.push({ id: 1, codigo: 'LUZ-1', nome: 'x', situacao: 'A', formato: 'S' }); assert.deepStrictEqual((await pede('POST', '/good/sem-cadastro-conferir', 'chefe', { sku: 'LUZ-1' })).c, { ok: true, situacao: 'livre' });
  { const M = require('../lib/checkout/painel/atalhos-galpao'); assert.ok(M.html('/good', 'localizacao', true).includes('/good/sem-cadastro') && !M.html('/good', 'localizacao', false).includes('sem-cadastro'), 'no menu, só do admin'); }
  log('ok  as rotas e o menu, só do admin');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.stack ? e.stack : e); process.exit(1); });
