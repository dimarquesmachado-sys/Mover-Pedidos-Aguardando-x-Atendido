'use strict';
/* scripts/teste-galpao-especial-produtos.js — 22/12/2026 — QUANTOS PRODUTOS DIFERENTES A POSIÇÃO ESPECIAL (o C-00) TEM.
   O dono: "produto repetido, no máximo uns 3 diferentes só nesse lugar" … "C-00 é especial, então é por aí mm, tem q ter tratamento
   diferente". Com as rotas de PRODUÇÃO (lib/checkout/rotas-galpao-local), duas empresas no mesmo galpão, e as telas de produção:
     A  a posição comum não diz nada; o C-00 diz { limite: 3, produtos, lista } — os produtos das DUAS empresas, cada um uma vez;
     B  a vizinha fora do ar: `produtos: null` (não se sabe — nunca o número de uma empresa só);
     C  o galpão de uma empresa só: conta os dela;
     D  o 📥 Guardar: produto novo no C-00 → diz quantos já tem (alerta do 3º em diante, sem travar); produto que já está lá → nada;
        e não pergunta "por que aqui?" (o sistema não sugere o C-00: a escolha é da equipe);
     E  o 📍 Mapeamento: a posição aberta mostra "N de 3 produtos diferentes" (alerta quando passa). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'especial-produtos-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
const G = require('../lib/galpao-enderecos');
const P = require('../lib/galpao-planta');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('✗ teste-galpao-especial-produtos: terminou sem chegar ao fim'); process.exitCode = 1; } });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };

(async () => {
  assert.ok(G.registrar(P.enderecosDosPredios(['C-00', 'C-01']).enderecos, 'chefe').ok);
  let relogio = Date.parse('2026-12-22T19:00:00Z');
  const empresa = (id, extra) => {
    const dir = path.join(tmp, id);
    const ctx = Object.assign({ prefixo: '/' + id, json, readBody: async (req) => req.corpo, validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      marca: { nome: id }, readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
      ehKitNoBling: async () => ({ kit: false, sabido: true }), salvarLocalizacao: async () => ({ ok: true }), agora: () => (relogio += 1000), empresaId: id, vizinha: () => V.de(id) }, extra || {});
    const h = R.criar(ctx);
    const pedir = async (method, rota, corpo) => { const res = {}; await h({ headers: { cookie: 'u=lucas' }, corpo }, res, new URL('http://x/' + id + rota), method); return res; };
    return { h, pedir };
  };
  V._limpar();
  const gira = empresa('girassol'), good = empresa('good');
  V.registrar('girassol', 'local', { atender: gira.h.atender }); V.registrar('good', 'local', { atender: good.h.atender });
  const contar = async (e, codigo, sku, qtd, dona) => { const r = await e.pedir('POST', '/localizacao-definir', Object.assign({ codigo, sku, qtd }, dona ? { empresa: dona } : {})); assert.strictEqual(r.st, 200, JSON.stringify(r.corpo).slice(0, 200)); };
  const ver = async (e, codigo) => (await e.pedir('GET', '/localizacao-ver?codigo=' + codigo)).corpo;

  /* ═══ A ═══ */
  let r = await ver(good, 'C-00-01-01');
  assert.deepStrictEqual(r.especial, { limite: 3, produtos: 0, lista: [] }, 'o C-00 vazio: 0 de 3');
  assert.strictEqual('especial' in (await ver(good, 'C-01-01-01')), false, 'a posição comum não tem a marca');
  await contar(good, 'C-00-01-01', 'PUFE', 12);
  await contar(good, 'C-00-01-01', 'BANQUETA', 8);
  await contar(good, 'C-01-01-01', 'OUTRO', 5);
  r = await ver(good, 'C-00-01-01');
  assert.deepStrictEqual([r.especial.produtos, r.especial.lista.slice().sort()], [2, ['BANQUETA', 'PUFE']], 'dois produtos da GOOD');
  /* o da Girassol na mesma posição conta — e o MESMO código nas duas empresas são dois produtos (cada conta tem o dela) */
  await contar(gira, 'C-00-01-01', 'CESTO', 4);
  await contar(gira, 'C-00-01-01', 'PUFE', 2);
  r = await ver(good, 'C-00-01-01');
  assert.deepStrictEqual([r.especial.limite, r.especial.produtos], [3, 4], 'das duas empresas: 4 (o PUFE de cada uma é um)');
  assert.deepStrictEqual((await ver(gira, 'C-00-01-01')).especial.produtos, 4, 'do lado da Girassol, o mesmo número');
  /* zerado (não tem mais): sai da conta */
  await contar(gira, 'C-00-01-01', 'PUFE', 0);
  assert.strictEqual((await ver(good, 'C-00-01-01')).especial.produtos, 3, 'o que zerou não conta');
  assert.strictEqual('especial' in (await ver(good, 'C-01-01-01')), false, 'a comum com produto: continua sem a marca');

  /* (Codex #1476) o produto em mais de um volume é UM produto — a caixa 2 dele (`CESTO-parte2`) não é outro —, seja da empresa de quem
     olha, seja da vizinha (quem sabe que é caixa é a DONA: a rota dela marca o item — `do_volume`) */
  { const VOL = require('../lib/produto-volumes');
    VOL.marcar(path.join(tmp, 'girassol'), 'CESTO', 2, 'Diego', 1); VOL.marcar(path.join(tmp, 'good'), 'PUFE', 2, 'Diego', 1);
    await contar(gira, 'C-00-01-01', 'CESTO-parte2', 4); await contar(good, 'C-00-01-01', 'PUFE-parte2', 12);
    const dg = await ver(good, 'C-00-01-01'), dr = await ver(gira, 'C-00-01-01');
    assert.deepStrictEqual([dg.especial.produtos, dr.especial.produtos], [3, 3], 'a caixa 2 de cada um não vira produto novo — dos dois lados o mesmo número: ' + JSON.stringify([dg.especial, dr.especial]));
    assert.deepStrictEqual(dg.itens.filter((x) => x.do_volume).map((x) => [x.sku.toUpperCase(), x.do_volume, x.empresa || 'good']).sort(), [['CESTO-PARTE2', 'CESTO', 'girassol'], ['PUFE-PARTE2', 'PUFE', 'good']], 'cada caixa diz de quem é');
    /* só a caixa 2 na posição (a caixa 1 em outro lugar): é o produto */
    await contar(good, 'C-00-01-01', 'BANQUETA', 0); await contar(good, 'C-00-01-01', 'PUFE', 0);
    assert.strictEqual((await ver(gira, 'C-00-01-01')).especial.produtos, 2, 'o PUFE (pela caixa 2) e o CESTO');
    await contar(good, 'C-00-01-01', 'PUFE', 12); await contar(good, 'C-00-01-01', 'BANQUETA', 8); }

  /* ═══ B — a vizinha fora do ar ═══ */
  V._limpar(); V.registrar('good', 'local', { atender: good.h.atender });   /* (a Girassol não se apresentou) */
  r = await ver(good, 'C-00-01-01');
  assert.deepStrictEqual([r.especial, !!(r.vizinha && r.vizinha.erro)], [{ limite: 3, produtos: null, lista: [] }, true], 'sem a vizinha: não se sabe — nunca os 2 da GOOD como se fosse o total');

  /* ═══ C — uma empresa só no galpão ═══ */
  { const so = empresa('solo', { vizinha: () => null });
    await contar(so, 'C-00-01-01', 'A', 1); await contar(so, 'C-00-01-01', 'B', 1);
    assert.deepStrictEqual((await ver(so, 'C-00-01-01')).especial, { limite: 3, produtos: 2, lista: ['A', 'B'] }); }

  /* ═══ D — o 📥 Guardar ═══ */
  { const marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js'));
    const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
    const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
    const caixa = { document: { getElementById: () => ({ innerHTML: '', textContent: '', className: '', value: '', hidden: false, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} }), addEventListener() {}, activeElement: null },
      fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, notas: [], atualizado_em: null, atualizando: false, leitura: null }) }), location: { reload() {} }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, setTimeout: () => 0, console };
    caixa.PesoMedida = { html: () => '', ler() {}, pendente: () => false }; /* (24/12: scripts/teste-galpao-guardar-peso.js) */ vm.createContext(caixa); vm.runInContext(bloco, caixa);
    const av = (esp, ja) => JSON.parse(JSON.stringify(vm.runInContext('avisoEspecial(' + JSON.stringify(esp) + ', "C-00-01-01", ' + ja + ')', caixa)));
    assert.deepStrictEqual(av(null, false), null, 'a posição comum: nada');
    assert.deepStrictEqual(av({ limite: 3, produtos: 3, lista: [] }, true), null, 'o produto já está lá: nada (mais do mesmo é o uso dela)');
    assert.deepStrictEqual(av({ limite: 3, produtos: 1, lista: [] }, false), { t: '📦 C-00-01-01 é a posição de volume: 1 de 3 produtos diferentes.', tipo: '' }, 'com lugar pra mais um: só informa');
    assert.deepStrictEqual(av({ limite: 3, produtos: 3, lista: [] }, false), { t: '⚠️ C-00-01-01 já tem 3 produtos diferentes — o combinado é até 3. Pode guardar, se for o caso.', tipo: 'alerta' }, 'o 4º: avisa, sem travar');
    assert.strictEqual(av({ limite: 3, produtos: 5, lista: [] }, false).tipo, 'alerta');
    assert.deepStrictEqual(av({ limite: 3, produtos: null, lista: [] }, false), { t: '⚠️ C-00-01-01 é a posição de volume (até 3 produtos diferentes): não deu pra ver o que a outra empresa tem nela — confira antes de pôr mais um.', tipo: 'alerta' }, 'sem saber: diz que não sabe');
    /* o bipe da posição especial não pergunta "por que aqui?", e o aviso vai depois do quadro da quantidade (não é apagado por ele) */
    assert.ok(bloco.includes('const fora = esp ? null : foraDaSugestao(g0, cod);'), 'a posição especial não é "fora da sugestão"');
    const i = bloco.indexOf("Object.assign(g0, { passo: 'qtd', pos: cod, ja: it ? it.qtd : null, tirar: null, defeito: false, motivo: null });"), j = bloco.indexOf("const av = avisoEspecial(esp, cod, jaLa); if (av) dizer(av.t, av.tipo, 'msgGuardar'); }", i), k = bloco.indexOf('mostrarGuardar();', i);
    assert.ok(i > 0 && k > i && j > k, 'o aviso é dito depois de montar o quadro da quantidade'); }

  /* ═══ D2 — o 📥 Guardar DE VERDADE (a tela inteira, pelo clique e pelo bipe): o que ela diz ao bipar o C-00 (Codex #1476: "já está lá" é
     o PRODUTO — a caixa 2 dele na posição conta; o mesmo código da vizinha, não) ═══ */
  { const marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js'));
    const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
    const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
    const folga = async () => { for (let i = 0; i < 30; i++) await new Promise((s) => setImmediate(s)); };
    const bipar = async (itensDaPosicao, produtos) => {
      const els = {}; let ouvClique = null;
      const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false, ouv: {}, addEventListener(tp, f) { this.ouv[tp] = f; }, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} });
      const nota = { id: '1', numero: '082757', data_emissao: '2026-12-22 10:00:00', tipo: 'devolucao', cfops: ['1202'], completa: false, fora: null, itens: [{ codigo: 'PUFE', descricao: 'Pufe', quantidade: 2, guardado: 0, guardas: [], onde: [], devolucao: true }] };
      const fetch = async (u) => {
        const c = String(u).slice(marca.PREFIXO.length).split('?')[0];
        const corpo = c === '/guardar-notas' ? { ok: true, notas: [nota], atualizado_em: '2026-12-22T19:00:00.000Z', atualizando: false, leitura: null }
          : c === '/localizacao-ver' ? { ok: true, endereco: { codigo: 'C-00-01-01', tipo: 'palete' }, codigo: 'C-00-01-01', itens: itensDaPosicao, ocupacao: { ocupacao: null, motivo: 'x' }, especial: { limite: 3, produtos, lista: [] } }
            : c === '/localizacao-guardar-onde' ? { ok: true, divisao: { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: 2 }, avisos: [] }, reserva: null, solta: { sugestoes: [{ codigo: 'E-01-01-02', zona: 'ouro', porque: 'x', cabe_mais: 5, cobre: true }], avisos: [] }, avisos: [], alto: [] } : { ok: true };
        return { ok: true, status: 200, json: async () => corpo };
      };
      const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; }, activeElement: null }, fetch, location: { reload() {} }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, setTimeout: () => 0, console };
      caixa.PesoMedida = { html: () => '', ler() {}, pendente: () => false }; /* (24/12: scripts/teste-galpao-guardar-peso.js) */ vm.createContext(caixa); vm.runInContext(bloco, caixa);
      await folga();
      ouvClique({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: { acao: 'guardar', id: '1', i: '0' }, disabled: false } : null) } });
      await folga();
      el('fGuPos').value = 'C-00-01-01';
      el('fGuPos').ouv.keydown({ key: 'Enter', preventDefault() {} });
      await folga();
      return { msg: el('msgGuardar').textContent, tipo: el('msgGuardar').className, pergunta: el('guPergunta').hidden };
    };
    let b = await bipar([{ sku: 'A', qtd: 1 }, { sku: 'B', qtd: 1 }, { sku: 'C', qtd: 1, empresa: 'girassol' }], 3);
    assert.deepStrictEqual([b.msg, b.tipo, b.pergunta], ['⚠️ C-00-01-01 já tem 3 produtos diferentes — o combinado é até 3. Pode guardar, se for o caso.', 'msg alerta', true], 'produto novo, com 3 lá: avisa — e sem a pergunta do "por que aqui?"');
    b = await bipar([{ sku: 'PUFE', qtd: 4 }, { sku: 'B', qtd: 1 }, { sku: 'C', qtd: 1, empresa: 'girassol' }], 3);
    assert.strictEqual(b.msg, '', 'o PUFE já está lá: nada');
    b = await bipar([{ sku: 'PUFE-parte2', qtd: 4, do_volume: 'PUFE' }, { sku: 'B', qtd: 1 }, { sku: 'C', qtd: 1, empresa: 'girassol' }], 3);
    assert.strictEqual(b.msg, '', '(Codex #1476) só a CAIXA 2 do PUFE lá: é o PUFE — nada (não é um 4º produto)');
    b = await bipar([{ sku: 'PUFE', qtd: 4, empresa: 'girassol' }, { sku: 'B', qtd: 1 }, { sku: 'C', qtd: 1 }], 3);
    assert.strictEqual(b.tipo, 'msg alerta', 'o PUFE da vizinha é outro produto: avisa');
    b = await bipar([{ sku: 'X-parte2', qtd: 4, do_volume: 'X' }, { sku: 'B', qtd: 1 }], 2);
    assert.strictEqual(b.msg, '📦 C-00-01-01 é a posição de volume: 2 de 3 produtos diferentes.', 'a caixa 2 de OUTRO produto não é ele'); }

  /* ═══ E — o 📍 Mapeamento ═══ */
  { const tela = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'localizacao.html'), 'utf8');
    const i = tela.indexOf('const especialTag = (e) => {'), f = tela.indexOf('const ocupacaoTag = (o) => {', i);
    assert.ok(i > 0 && f > i);
    const tag = vm.runInNewContext('(' + tela.slice(i + 'const especialTag = '.length, f).trim().replace(/;$/, '') + ')');
    assert.deepStrictEqual([tag(null), tag(undefined)], ['', ''], 'a posição comum: nada');
    /* um SELO na linha do "Já está nesta posição" (sem gastar uma linha só pra isso — o padrão do dono) */
    assert.strictEqual(tag({ limite: 3, produtos: 2 }), '<span class="tag-cap" title="posição de volume: o combinado é até 3 produtos diferentes">📦 2 de 3 produtos</span>');
    assert.strictEqual(tag({ limite: 3, produtos: 3 }), '<span class="tag-cap" title="posição de volume: o combinado é até 3 produtos diferentes">📦 3 de 3 produtos</span>', 'no combinado: sem alerta');
    assert.strictEqual(tag({ limite: 3, produtos: 4 }), '<span class="tag-cap nao" title="posição de volume: o combinado é até 3 produtos diferentes — passou">⚠️ 4 de 3 produtos</span>');
    assert.strictEqual(tag({ limite: 3, produtos: null }), '<span class="tag-cap nao" title="posição de volume (até 3 produtos diferentes): não deu pra ver o que a outra empresa tem nela">📦 ? de 3 produtos</span>', 'sem saber: "?" — nunca um número');
    assert.strictEqual((tela.match(/especialAtual = j\.especial \|\| null;/g) || []).length, 3, 'as três vezes que a posição é lida guardam a marca (abrir, recarregar, atualizar sozinha)');
    assert.ok(tela.includes("(it.length > 1 ? ocupacaoTag(atual.ocupacao) : '') + especialTag(especialAtual) + '</span></div>'"), 'e a posição aberta mostra, na linha do título'); }
  _fim = true;
  console.log('ok — a posição especial (o C-00): quantos produtos diferentes ela tem (das duas empresas; sem a vizinha, não se sabe), o aviso no 📥 Guardar e o selo no 📍 Mapeamento');
})().catch((e) => { console.error(e); process.exit(1); });
