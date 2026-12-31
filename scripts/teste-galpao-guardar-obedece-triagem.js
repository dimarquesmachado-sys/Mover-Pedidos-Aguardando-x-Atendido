'use strict';
/* scripts/teste-galpao-guardar-obedece-triagem.js — 31/12/2026 — A SUGESTÃO DO 🚚 A GUARDAR OBEDECE A TRIAGEM.
   O dono, com três cards de defeito sugerindo posição de venda: "as devoluções q a gte coloca pro depósito DEFEITOS, não tão refletindo
   no A GUARDAR … manda guardar em qqer lugar do galpão, sendo q o certo seria nas posições de DEFEITOS" · "item por item, o roteiro tb,
   nada pode vazar deixar guardar produto DEFEITO em lugar de estoque BOM" · "tem q fazer uma cor diferente pro card quando for defeito".
   Só o bipe perguntava à triagem; o 📍 Onde guardar, o 🧭 roteiro e a dica do 📥 Guardar pediam posição pro que FALTA do item.
   O código de PRODUÇÃO:
     A  a rota GET /guardar-notas (lib/checkout/rotas-galpao-entradas) — cada item de devolução sai com o `tri` do que falta dele: boas,
        defeito, o que a triagem não recebeu; a nota sem triagem; o Devoluções que não respondeu (nunca "boa" no escuro) e o que demora
        (a lista não espera); a nota de compra e o serviço sem a ligação: sem `tri` (como antes); a resposta boa não é pedida de novo;
     B  a tela (lib/checkout/painel/guardar): o card do defeito em outra cor, com a frase; o 📍 Onde guardar pede posição SÓ das boas
        (e nenhuma quando não há boa); o 🧭 roteiro não leva o defeito pra parada de venda e diz o que ficou fora; a dica do 📥 Guardar. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-guardar-tri-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'cad.json');   /* (o cadastro das posições: nunca o de /data) */
const G = require('../lib/galpao-enderecos');
const RE = require('../lib/checkout/rotas-galpao-entradas');
const raiz = path.join(__dirname, '..');
const folga = async () => { for (let i = 0; i < 30; i++) await new Promise((s) => setImmediate(s)); };

const L = (codigo, quantidade, extra) => Object.assign({ codigo, descricao: 'Nome ' + codigo, quantidade, unidade: 'PC', gtin: '7890000000001', cfop: '1202' }, extra || {});
const TR = (sku, boas, defeito, indefinido, sem) => ({ sku, boas: boas || 0, defeito: defeito || 0, indefinido: indefinido || 0, sem_chegada: sem || 0 });
const T = (...itens) => ({ triada: true, itens });
const AGORA = Date.parse('2026-12-31T18:00:00Z');
const NOTA = (id, itens) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: '2026-12-31 14:00:00', itens });
const bling = (det) => async (c) => (/^\/nfe\?tipo=0&situacao=6&/.test(c) && /pagina=1$/.test(c) ? { ok: true, status: 200, data: { data: Object.values(det).map((d) => ({ id: d.id, numero: d.numero, serie: 1, tipo: 0, situacao: 6, dataEmissao: d.dataEmissao })) } }
  : /^\/nfe\?/.test(c) ? { ok: true, status: 200, data: { data: [] } } : (() => { const m = /^\/nfe\/(\d+)$/.exec(c); return m && det[m[1]] ? { ok: true, status: 200, data: { data: det[m[1]] } } : { ok: false, status: 404, data: {} }; })());

(async () => {
  /* ═══ 0 — a conta (Codex #2669): cabemAinda dá o MESMO que perguntar ao conferirGuarda, peça a peça — e a `indefinido` não vale duas vezes ═══ */
  { const TD = require('../lib/galpao-triagem-devolucao');
    let casos = 0;
    for (let boas = 0; boas <= 2; boas++) for (let def = 0; def <= 2; def++) for (let ind = 0; ind <= 2; ind++) for (let jb = 0; jb <= 2; jb++) for (let jd = 0; jd <= 2; jd++) for (let falta = 0; falta <= 4; falta++) {
      const tri = { ok: true, triada: true, itens: [TR('X', boas, def, ind, 1)] }, p = TD.doProduto(tri, 'X');
      const pode = (defeito, q, jaBoa, jaDefeito) => q >= 1 && TD.conferirGuarda({ tri, codigo: 'X', defeito, qtd: q, admin: false, jaBoa, jaDefeito }).pode === true;
      let boa = 0; for (let q = falta; q >= 1; q--) if (pode(false, q, jb, jd)) { boa = q; break; }
      let d = 0; for (let q = falta - boa; q >= 1; q--) if (pode(true, q, jb + boa, jd)) { d = q; break; }   /* (a de defeito, DEPOIS de as boas entrarem) */
      assert.deepStrictEqual(TD.cabemAinda(p, jb, jd, falta), { boa, defeito: d }, 'a conta = o bipe — boas ' + boas + ', defeito ' + def + ', indefinido ' + ind + ', já boa ' + jb + ', já defeito ' + jd + ', falta ' + falta);
      casos++;
    }
    assert.strictEqual(casos, 3 * 3 * 3 * 3 * 3 * 5);
    assert.deepStrictEqual(TD.cabemAinda({ boas: 0, defeito: 0, indefinido: 1, sem_chegada: 1 }, 0, 0, 2), { boa: 1, defeito: 0 }, '⚠️ Codex — a nota diz 2 e só 1 chegou (indefinida): 1 pede posição e a outra NÃO vira defeito (não chegou)');
    assert.deepStrictEqual([TD.cabemAinda(null, 0, 0, 3), TD.cabemAinda({ boas: 0, defeito: 0, indefinido: 0, sem_chegada: 2 }, 0, 0, 2)], [{ boa: 0, defeito: 0 }, { boa: 0, defeito: 0 }], 'sem o produto na triagem, ou estornada sem retorno: nada cabe');
    const t0 = Date.now();
    for (let i = 0; i < 200; i++) TD.cabemAinda({ boas: 0, defeito: 1000000, indefinido: 0, sem_chegada: 0 }, 0, 0, 1000000);
    assert.ok(Date.now() - t0 < 200, '⚠️ Codex — a nota grande não custa uma tentativa por peça'); }

  /* ═══ A — a rota, nas empresas do galpão ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  for (const id of ['girassol', 'good']) {
    const cache = path.join(dir, id); fs.mkdirSync(cache);
    /* 51: o caso do dono (luminária com defeito + lâmpada boa na mesma nota) · 52: 3 peças, 2 boas e 1 com defeito · 53: sem triagem ·
       54: a nota diz 2, a triagem recebeu 1 · 55: compra (não é devolução) · 56: o mesmo SKU em duas linhas, 1 boa e 1 com defeito · 57: nota mista (uma linha importada, uma de devolução) */
    const det = { 51: NOTA(51, [L('LUM', 1), L('LAMP', 1)]), 52: NOTA(52, [L('KIT', 3)]), 53: NOTA(53, [L('SEM', 1)]), 54: NOTA(54, [L('MENOS', 2)]),
      55: NOTA(55, [L('COMPRA', 5, { cfop: '1102' })]), 56: NOTA(56, [L('DUAS', 1), L('duas', 1)]), 57: NOTA(57, [L('IMP', 2, { cfop: '3101' }), L('DEV', 1)]), 58: NOTA(58, [L('IND', 2)]) };
    const tri = { 51: T(TR('LUM', 0, 1), TR('LAMP', 1, 0)), 52: T(TR('KIT', 2, 1)), 54: T(TR('MENOS', 1, 0)), 56: T(TR('DUAS', 1, 1)), 57: T(TR('DEV', 1, 0)), 58: T(TR('IND', 0, 0, 1, 1)) };
    const idas = [];
    let modo = 'responde', relogio = AGORA, soltar = null;
    const triagensDe = async (o) => {
      if (o.pra !== 'lista') return { ok: true, triagens: {} };   /* (a rodada: nenhuma troca de produto) */
      idas.push(o.notas.slice().sort());
      if (modo === 'cai') return { ok: false, triagens: {}, erro: 'não consegui perguntar ao Devoluções' };
      if (modo === 'demora') await new Promise((ok) => { soltar = ok; });
      const t = {}; for (const n of o.notas) t[n] = tri[n] || { triada: false, itens: [] };
      return { ok: true, triagens: t };
    };
    const criar = (triagem) => RE.criar({ prefixo: '/' + id, json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'lucas' }), CACHE_DIR: cache, blingGet: bling(det), empresaId: id,
      agora: () => relogio, esperaAgoraMs: 2000, triEsperaMs: 60, souAdmin: () => false, depoisDaEntrada: async () => null, ehDefeito: (e) => /^J-13/.test(String(e)), erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }),
      conferirPeso: async () => ({ passa: true }), embaixoDe: () => true, areasDeDefeito: () => ['J-13'], lerIndiceEan: () => ({}), triagemDaDevolucao: triagem });
    let rota = criar({ triagemDe: async (o) => Object.assign({ ok: true }, tri[o.nota] || { triada: false, itens: [] }), triagensDe });
    const pedir = async (caminho) => { const res = {}; await rota({ headers: { cookie: 'u' } }, res, new URL('http://x/' + id + caminho), 'GET'); return res; };
    await pedir('/guardar-notas'); await rota.rodada();
    let l = (await pedir('/guardar-notas')).o;
    const triDe = (nota) => l.notas.find((x) => x.id === String(nota)).itens.map((it) => it.tri);
    assert.deepStrictEqual(triDe(51), [{ boa: 0, defeito: 1, sobra: 0 }, { boa: 1, defeito: 0, sobra: 0 }], '⚠️ ' + id + ': o caso do dono — a luminária só área de defeito, a lâmpada em posição de venda');
    assert.deepStrictEqual(triDe(52), [{ boa: 2, defeito: 1, sobra: 0 }], id + ': 3 peças, 2 boas e 1 com defeito');
    assert.deepStrictEqual(triDe(53), [{ sem_triagem: true }], id + ': a nota sem triagem — dito, nunca "boa"');
    assert.deepStrictEqual(triDe(54), [{ boa: 1, defeito: 0, sobra: 1 }], id + ': a nota diz 2 e a triagem recebeu 1 — a outra não tem o que guardar');
    assert.deepStrictEqual(triDe(55), [undefined], id + ': a compra não leva `tri` (não é devolução)');
    assert.deepStrictEqual(triDe(56), [{ boa: 1, defeito: 0, sobra: 0 }, { boa: 0, defeito: 1, sobra: 0 }], id + ': o mesmo SKU em duas linhas divide a MESMA franquia (1 boa numa, 1 com defeito na outra)');
    assert.deepStrictEqual(triDe(57), [undefined, { boa: 1, defeito: 0, sobra: 0 }], '⚠️ ' + id + ': na nota mista, só a linha de devolução leva `tri` (a importada, não)');
    assert.deepStrictEqual(triDe(58), [{ boa: 1, defeito: 0, sobra: 1 }], '⚠️ ' + id + ': Codex — a nota diz 2 e a triagem recebeu 1 (sem dizer se boa): 1 pede posição e a outra é a que não chegou, não "defeito"');
    assert.deepStrictEqual([l.area_defeito, idas.length, idas[0]], [['J-13'], 1, ['51', '52', '53', '54', '56', '57', '58']], id + ': a lista diz onde é a área de defeito; a triagem é pedida só das notas de devolução com o que guardar');
    /* a resposta boa vale uns segundos: a lista pedida de novo não vai ao Devoluções */
    await pedir('/guardar-notas'); await pedir('/guardar-notas');
    assert.strictEqual(idas.length, 1, id + ': a lista pedida de novo logo em seguida não pergunta de novo (a resposta boa fica guardada)');
    relogio += 21 * 1000;
    await pedir('/guardar-notas');
    assert.strictEqual(idas.length, 2, id + ': passados 20 s, pergunta de novo (a triagem pode ter mudado)');
    /* o Devoluções caiu: nunca "boa" no escuro */
    modo = 'cai'; relogio += 21 * 1000;
    l = (await pedir('/guardar-notas')).o;
    assert.deepStrictEqual([triDe(51), triDe(53), triDe(55)], [[{ sabe: false }, { sabe: false }], [{ sabe: false }], [undefined]], '⚠️ ' + id + ': o Devoluções não respondeu — `sabe: false` em todo item de devolução (nem "boa", nem "sem triagem")');
    /* o Devoluções demora: a lista não espera */
    modo = 'demora'; relogio += 21 * 1000;
    const t0 = Date.now();
    l = (await pedir('/guardar-notas')).o;
    assert.ok(Date.now() - t0 < 1500 && l.ok === true && l.notas.length === 8, '⚠️ ' + id + ': o Devoluções lento não segura a lista');
    assert.deepStrictEqual(triDe(52), [{ sabe: false }], id + ': e o que não se soube a tempo é dito');
    modo = 'responde'; soltar(); await folga();
    l = (await pedir('/guardar-notas')).o;
    assert.deepStrictEqual(triDe(52), [{ boa: 2, defeito: 1, sobra: 0 }], id + ': a resposta que chegou depois serve a próxima lista');
    /* o serviço sem a ligação com o Devoluções: como antes (sem `tri`) */
    rota = criar({ triagemDe: async () => ({ ok: false, sem_config: true, erro: 'falta ligar' }), triagensDe: async () => ({ ok: false, sem_config: true, triagens: {} }) });
    l = (await pedir('/guardar-notas')).o;
    assert.ok(l.notas.every((n) => n.itens.every((it) => it.tri === undefined)) && l.area_defeito === undefined, id + ': sem as variáveis do Devoluções, a lista sai como antes');
  }

  /* ═══ B — a tela ═══ */
  for (const emp of ['good-checkout-offline', 'girassol-backup-offline', 'amb-checkout-offline']) {
    const m = require(path.join(raiz, emp, 'painel-marca.js'));
    const h = require('../lib/checkout/painel/guardar').renderizar(m);
    assert.ok(h.includes('const boaDe = (it) =>') && h.includes('.item.com-def{'), emp + ': a tela desta empresa é a mesma peça');
  }
  const marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js'));
  const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
  /* (o aviso tem lugar no desenho do item no notebook E no celular: sem a linha "d d d" nos dois, o card do defeito desmontava no celular) */
  const desenhos = HTML.match(/\.item\{[^}]*grid-template-areas:[^;}]*/g) || [];
  assert.ok(desenhos.length === 2 && desenhos.every((x) => x.includes('"d d d" "t t t"')), '⚠️ o desenho do item tem a linha do aviso da triagem nos DOIS tamanhos de tela (notebook e celular)');
  const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
  const EM = '2026-12-31T18:03:00.000Z';
  const it = (codigo, quantidade, tri, extra) => Object.assign({ codigo, descricao: 'Produto ' + codigo, quantidade, guardado: 0, guardas: [], onde: [], devolucao: true }, tri ? { tri } : {}, extra || {});
  const nota = (id, itens) => ({ id: String(id), numero: '0' + id, data_emissao: '2026-12-31 10:00:00', tipo: 'devolucao', cfops: ['1202'], completa: false, fora: null, itens });
  const plano = (sku, qtd) => ({ ok: true, sku, qtd, divisao: { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: qtd }, avisos: [] }, reserva: null,
    solta: { encher: { posicoes: [{ codigo: 'A-06-01-01', zona: 'embaixo', pecas: qtd }], falta: 0 }, avisos: [] }, avisos: [] });
  function montar(notas) {
    const els = {}, pedidos = [];
    const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} });
    let ouvClique = null;
    const fetch = async (u) => {
      const c = String(u).slice(marca.PREFIXO.length), rota = c.split('?')[0], q = new URLSearchParams(c.split('?')[1] || '');
      if (rota === '/guardar-notas') return { ok: true, status: 200, json: async () => ({ ok: true, notas, area_defeito: ['J-13'], atualizado_em: EM, atualizando: false, leitura: null }) };
      if (rota === '/localizacao-guardar-onde') { pedidos.push(q.get('sku') + '×' + q.get('qtd')); return { ok: true, status: 200, json: async () => plano(q.get('sku'), Number(q.get('qtd'))) }; }
      throw new Error('Failed to fetch');
    };
    const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; }, activeElement: null }, fetch, location: { reload() {} },
      localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, setTimeout: () => 0, console, URLSearchParams };
    caixa.PesoMedida = { html: () => '', ler() {}, pendente: () => false };   /* (o peso e a medida que faltam no Bling: outro teste) */
    vm.createContext(caixa); vm.runInContext(bloco, caixa);
    const clicar = async (dados) => { ouvClique({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: dados, disabled: false } : null) } }); await folga(); };
    return { h: () => el('notas').innerHTML, rot: () => el('roteiro').innerHTML, sug: () => el('guSug').innerHTML, pedidos, clicar };
  }
  const DEF1 = '⚠️ 1 peça voltou COM DEFEITO — só na área de defeito (J-13), nunca em posição de venda';
  /* 61: o caso do dono · 62: 3 peças, 2 boas e 1 com defeito · 63: sem triagem · 64: o Devoluções não respondeu · 65: a triagem não recebeu · 66: sem `tri` (compra) */
  const notas = [nota(61, [it('LUM', 1, { boa: 0, defeito: 1, sobra: 0 }), it('LAMP', 1, { boa: 1, defeito: 0, sobra: 0 })]), nota(62, [it('KIT', 3, { boa: 2, defeito: 1, sobra: 0 })]),
    nota(63, [it('SEM', 1, { sem_triagem: true })]), nota(64, [it('NSEI', 2, { sabe: false })]), nota(65, [it('MENOS', 2, { boa: 1, defeito: 0, sobra: 1 })]), nota(66, [it('COMPRA', 4, null, { devolucao: undefined })]), nota(67, [it('TRES', 3, { boa: 1, defeito: 1, sobra: 1 })])];
  let p = montar(notas); await folga(); await folga();
  let h = p.h();
  /* o 📍 Onde guardar: a posição é pedida SÓ das peças boas */
  assert.deepStrictEqual(p.pedidos, ['LAMP×1', 'KIT×2', 'SEM×1', 'NSEI×2', 'MENOS×1', 'COMPRA×4', 'TRES×1'],
    '⚠️ B — a luminária com defeito NÃO pede posição de venda; do kit só as 2 boas; do que a triagem não recebeu, só a que veio; sem triagem e sem resposta pedem (com o aviso); a compra, como sempre');
  assert.ok(!p.pedidos.some((x) => /^LUM×/.test(x)), '⚠️ nenhuma posição de venda é pedida pro produto que voltou todo com defeito');
  /* o card em outra cor, com a frase */
  const cardDe = (sku) => { const i = h.indexOf('<div class="sku">SKU ' + sku + '</div>'), a = h.lastIndexOf('<div class="item', i); return h.slice(a, h.indexOf('<div class="gu">', i)); };
  assert.ok(cardDe('TRES').includes('<div class="tris"><div class="tri def">' + DEF1 + '</div><div class="tri av">⚠️ A triagem não recebeu 1 peça deste produto: não há o que guardar dela — peça pro admin remover do A guardar</div></div>'),
    '⚠️ Codex — dois avisos no mesmo card ficam DENTRO de um lugar só do desenho (um embaixo do outro, não um em cima do outro)');
  assert.ok(/\.item \.tris\{grid-area:d/.test(HTML) && !/\.item \.tri\{[^}]*grid-area/.test(HTML), '  e é o quadro dos avisos que ocupa a linha do desenho, não cada aviso');
  assert.ok(cardDe('LUM').startsWith('<div class="item com-def">') && cardDe('LUM').includes('<div class="tris"><div class="tri def">' + DEF1 + '</div></div>'), '⚠️ o card da luminária com defeito sai em outra cor (com-def) e diz pra onde vai');
  assert.ok(cardDe('KIT').startsWith('<div class="item com-def">') && cardDe('KIT').includes(DEF1), '  o card com parte das peças com defeito também');
  assert.ok(cardDe('LAMP').startsWith('<div class="item">') && !cardDe('LAMP').includes('class="tri'), '⚠️ o card da lâmpada boa fica como sempre (sem cor, sem aviso)');
  assert.ok(cardDe('COMPRA').startsWith('<div class="item">') && !cardDe('COMPRA').includes('class="tri'), '  o item que não é devolução, como sempre');
  assert.ok(cardDe('SEM').startsWith('<div class="item">') && cardDe('SEM').includes('<div class="tri av">⚠️ Esta devolução ainda não passou pela triagem: em posição de venda só o admin guarda. Se voltou com defeito, vai pra área de defeito (J-13)</div>'), '  sem triagem: o aviso, sem a cor de defeito');
  assert.ok(cardDe('NSEI').includes('⚠️ Não deu pra saber agora o que a triagem decidiu (o Devoluções não respondeu). A posição sugerida vale só pra peça BOA — o bipe confere'), '  o Devoluções não respondeu: dito no card');
  assert.ok(cardDe('MENOS').includes('⚠️ A triagem não recebeu 1 peça deste produto: não há o que guardar dela — peça pro admin remover do A guardar'), '  a peça que a triagem não recebeu: dita no card');
  /* o plano da nota do dono: a luminária sem posição de venda, a lâmpada com a dela */
  const planoDe = (num) => { const a = h.indexOf('📍 Onde guardar os produtos da NF ' + num); return h.slice(a, h.indexOf('</div></section>', a) < 0 ? undefined : h.indexOf('</section>', a)); };
  const p61 = planoDe('061');
  assert.ok(p61.includes('<b>Produto LUM</b>') && p61.includes('<div class="pl-def">' + DEF1 + '</div>') && p61.includes('<b>1 solta</b> → <b class="nw">A-06-01-01</b>'), '⚠️ o 📍 Onde guardar da nota do dono: a luminária com "só na área de defeito", a lâmpada com a posição dela');
  assert.ok(!/Produto LUM<\/b>[^]*?<div class="pl-def">[^<]*<\/div>(<div>🧩|<div>📦|<div>🏠)/.test(p61.slice(0, p61.indexOf('<b>Produto LAMP</b>'))), '⚠️ e a luminária não tem NENHUMA posição de venda no plano');
  assert.ok(planoDe('062').includes('<div class="pl-def">' + DEF1 + '</div>') && planoDe('062').includes('<b>2 soltas</b>'), '  o kit: 1 pra área de defeito e as 2 boas com posição');
  /* o 🧭 roteiro: o defeito não entra em parada de venda, e o que ficou fora é dito */
  const antes = p.pedidos.length;
  await p.clicar({ acao: 'roteiro' }); await folga();
  assert.deepStrictEqual(p.pedidos.slice(antes), ['LAMP×1', 'KIT×2', 'SEM×1', 'NSEI×2', 'MENOS×1', 'COMPRA×4', 'TRES×1'], '⚠️ o 🧭 roteiro também pede posição só das peças boas (a luminária não entra)');
  const rot = p.rot();
  assert.ok(rot.includes('🧭 Guardar tudo de uma vez'), 'o roteiro abriu');
  const fora = rot.slice(rot.indexOf('⚠️ Fora do roteiro (não vai pra posição de venda):'));
  assert.ok(rot.includes('⚠️ Fora do roteiro (não vai pra posição de venda):') && fora.includes('<b>Produto LUM</b> <span class="sub">· SKU LUM · NF 061</span><div class="pl-def">' + DEF1 + '</div>') && fora.includes('SKU KIT · NF 062'),
    '⚠️ e o roteiro diz o que ficou fora dele, por produto e nota — nunca some');
  assert.ok(!/data-acao="rot-guardar" data-k="LUM"/.test(rot), '⚠️ nenhuma parada do roteiro manda guardar a luminária com defeito');
  /* a dica do 📥 Guardar */
  await p.clicar({ acao: 'guardar', id: '61', i: '0' }); await folga();
  assert.ok(p.sug().includes(DEF1) && !/A-06-01-01/.test(p.sug()) && !p.pedidos.slice(antes + 7).some((x) => /^LUM×/.test(x)), '⚠️ o 📥 Guardar da luminária: diz "só na área de defeito" e NÃO sugere posição de venda');

  _fim = true;
  console.log('ok — a sugestão do A guardar obedece a triagem: o defeito vai pra área de defeito (card, plano, roteiro e dica), só as boas pedem posição de venda');
})().catch((e) => { console.error('FALHOU:', e); process.exitCode = 1; });
