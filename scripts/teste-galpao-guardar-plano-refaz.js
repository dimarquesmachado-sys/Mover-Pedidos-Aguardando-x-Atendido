'use strict';
/* scripts/teste-galpao-guardar-plano-refaz.js — 23/12/2026 — O 📍 ONDE GUARDAR SE REFAZ SOZINHO no 🚚 A guardar.
   O dono, com 5 devoluções paradas: "se um prédio fica cheio, se é alterado, se excluído, se vira defeito, etc, enquanto não guardar, o
   sistema precisa tá lendo e se precisar, muda o local de onde guardar" … "vai que antes do estoquista guardar, vem outro estoquista e
   armazene outros produtos na mm posição e a deixe sem espaço".
   A conta sempre foi a do servidor na hora (nada gravado na nota) — o que ficava velho era o plano já ABERTO na tela.
   Com a tela de PRODUÇÃO (lib/checkout/painel/guardar › renderizar), o script dela rodando numa caixa, e o servidor de mentira:
     A  o relógio (2 min, a tela à vista): cada plano aberto é pedido de novo; o velho fica na tela até o novo chegar inteiro; a posição
        nova troca a velha, com a hora de quando foi refeita;
     B  a tela escondida não pede; voltar pra tela pede (se já passou meio minuto do último), e não pede duas vezes seguidas;
     C  o 🔄 Atualizar agora refaz; a lista que se atualiza sozinha NÃO (o que prova o teste do plano aberto continua valendo);
     D  o plano que a pessoa fechou não é pedido; fechar no meio do refazer joga fora o que vinha; a nota guardada não é pedida;
     E  o refazer que falha DIZ que parou (o plano velho não passa por novo); o seguinte conserta;
     F  depois de guardar, o plano é refeito com o que falta agora;
     G  o pedido que chega no meio de um refazer roda depois (não se perde, não corre junto);
     H  o plano que ainda está montando (a pessoa acabou de abrir) não é pedido por cima;
     I  a LISTA das notas também é lida de novo no relógio e na volta pra tela (a nota nova aparece; o que outro guardou conta); a leitura
        sozinha que falha não apaga a tela;
     K  a posição que MUDOU numa atualização sozinha é avisada no plano (a hora, o produto, a de antes); sem mudança, sem aviso; o aviso
        fica nas atualizações seguintes e some quando a pessoa fecha o plano; depois de um plano que parou, nada é dito (não se sabe);
     J  (o Codex, #1528) uma fila de perguntas só (a leitura nova mata a pergunta marcada pela anterior); a pergunta da leitura calada
        continua calada; a tela diz "Tela atualizada às HH:MM" quando se atualizou sozinha. */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-guardar-plano-refaz: terminou sem chegar ao fim'); process.exitCode = 1; } });
const folga = async () => { for (let i = 0; i < 40; i++) await new Promise((s) => setImmediate(s)); };
const EM = '2026-12-23T13:04:00.000Z';
const it = (codigo, quantidade, guardado) => ({ codigo, descricao: 'Produto ' + codigo, quantidade, guardado: guardado || 0, guardas: [], onde: [] });
const nota = (id, itens, extra) => Object.assign({ id: String(id), numero: '0' + id, data_emissao: '2026-12-22 10:00:00', tipo: 'devolucao', cfops: ['1202'], completa: false, fora: null, itens }, extra || {});
const plano = (sku, qtd, pos) => ({ ok: true, sku, qtd, divisao: { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: qtd }, avisos: [] }, reserva: null,
  solta: { sugestoes: [{ codigo: pos, zona: 'ouro', porque: 'embaixo', cabe_mais: 50, cobre: true }], encher: { posicoes: [{ codigo: pos, zona: 'ouro', pecas: qtd }], falta: 0 }, avisos: [] }, avisos: [], alto: [], embaixo: 'tudo' });

for (const emp of ['good-checkout-offline', 'girassol-backup-offline', 'amb-checkout-offline']) {
  const marca = require(path.join(raiz, emp, 'painel-marca.js'));
  const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
  const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
  assert.ok(bloco.includes('async function refazerPlanos(){') && bloco.includes('vigiarPlanos();'), emp + ': a tela desta empresa é a mesma peça');
}
const marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js'));
const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));

function montar(estado) {
  const els = {}, planos = [], outros = [], timers = [], ouv = {}, listas = [];
  const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false, ouv: {}, addEventListener(tp, f) { this.ouv[tp] = f; }, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} });
  const relogio = { agora: Date.parse('2026-12-23T13:05:00.000Z') };
  const doc = { getElementById: el, addEventListener: (tp, f) => { ouv[tp] = f; }, activeElement: null, hidden: false };
  const fetch = async (u, op) => {
    const c = String(u).slice(marca.PREFIXO.length), rota = c.split('?')[0], q = new URLSearchParams(c.split('?')[1] || ''), corpo = op && op.body ? JSON.parse(op.body) : undefined;
    const ok = (r) => ({ ok: true, status: 200, json: async () => r });
    if (rota === '/guardar-notas') { listas.push(1); const l = estado.lista(); if (!l) throw new Error('Failed to fetch'); return ok(l); }
    if (rota === '/guardar-atualizar') return ok({ ok: true, leu: true });
    if (rota === '/localizacao-guardar-onde') {
      if (q.get('encher') !== '1') return ok(plano(q.get('sku'), Number(q.get('qtd')), 'A-06-01-01'));   /* (a sugestão do quadro do 📥 Guardar) */
      planos.push(q.get('sku') + '×' + q.get('qtd'));
      const r = await estado.onde(q.get('sku'), Number(q.get('qtd')));
      if (!r) throw new Error('Failed to fetch');
      return ok(r);
    }
    outros.push(rota);
    const f = estado.rotas && estado.rotas[rota];
    if (!f) throw new Error('Failed to fetch');
    return ok(await f(corpo, c));
  };
  const caixa = { document: doc, fetch, location: { reload() {} }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, console, URLSearchParams, __agora: () => relogio.agora };
  caixa.PesoMedida = { html: () => '', ler() {}, pendente: () => false };   /* (24/12: o peso e a medida que faltam no Bling — scripts/teste-galpao-guardar-peso.js) */
  vm.createContext(caixa); vm.runInContext('Date.now = () => __agora()', caixa); vm.runInContext(bloco, caixa);
  const clicar = async (dados) => { ouv.click({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: dados, disabled: false, textContent: '' } : null) } }); await folga(); };
  const h = () => el('notas').innerHTML;
  /* o relógio dos 2 min: o último agendado com esse prazo (o vigia se agenda de novo a cada volta) */
  const relogioDoPlano = async () => { const ts = timers.filter((t) => t.ms === 120000); assert.ok(ts.length >= 1, 'o vigia dos planos está agendado (2 min)'); ts[ts.length - 1].f(); await folga(); };
  return { h, el, planos, outros, listas, clicar, relogio, doc, timers, relogioDoPlano, vigias: () => timers.filter((t) => t.ms === 120000).length,
    voltar: async () => { ouv.visibilitychange(); await folga(); }, recarregar: async () => { vm.runInContext('carregar()', caixa); await folga(); },
    enter: async (id) => { el(id).ouv.keydown({ key: 'Enter', preventDefault() {} }); await folga(); },
    aberto: (id) => h().includes('data-acao="plano" data-id="' + id + '" aria-expanded="true"') };
}

/* a tela sem os avisos de "🔄 Mudou" (que citam a posição de ANTES): onde se confere que a posição velha saiu do plano */
let p;
const corpo = () => p.h().replace(/<div class="pl-it pl-mudou">.*?<\/div>/g, '');
const avisos = () => (p.h().match(/<div class="pl-it pl-mudou">.*?<\/div>/g) || []);

(async () => {
  /* ═══ A — o relógio ═══ */
  let notas = [nota(54, [it('LTJ40', 2)]), nota(44, [it('KJDD', 1)])];
  let pos = 'B-08-01-01', soltar = null;
  const est = { lista: () => ({ ok: true, notas, atualizado_em: EM, atualizando: false, leitura: null }),
    onde: (sku, qtd) => (soltar ? new Promise((ok) => soltar.push(() => ok(plano(sku, qtd, pos)))) : plano(sku, qtd, pos)) };
  p = montar(est); await folga();
  assert.deepStrictEqual(p.planos, ['LTJ40×2', 'KJDD×1'], 'ao abrir, um plano por nota (como sempre)');
  assert.ok(p.h().includes('<b class="nw">B-08-01-01</b>') && !/· às \d\d:\d\d: nada/.test(p.h()), 'o plano de quando abriu, sem a hora de refeito');
  assert.strictEqual(p.vigias(), 1, 'o vigia agendado uma vez');
  pos = 'C-03-02-01'; soltar = [];   /* o B-08 virou área de defeito (ou encheu): o servidor agora responde outra posição */
  await p.relogioDoPlano();
  assert.deepStrictEqual(p.planos.slice(2), ['LTJ40×2'], 'A — passou o prazo: o 1º plano aberto é pedido de novo (um por vez)');
  assert.ok(p.h().includes('<b class="nw">B-08-01-01</b>') && !corpo().includes('montando o plano…') && !corpo().includes('C-03-02-01'), 'enquanto o novo não chega, o velho fica na tela (sem piscar)');
  assert.strictEqual(p.vigias(), 2, 'o vigia se agenda de novo');
  soltar.shift()(); await folga();
  assert.deepStrictEqual(p.planos.slice(2), ['LTJ40×2', 'KJDD×1'], 'terminou o 1º: o 2º é pedido');
  assert.ok(/NF 054 <span class="sub">· às \d\d:\d\d: nada fica reservado<\/span><\/div>/.test(p.h()), 'o plano refeito diz a hora: ' + p.h().slice(p.h().indexOf('NF 054 <span'), p.h().indexOf('NF 054 <span') + 160));
  soltar.shift()(); await folga();
  assert.ok(!corpo().includes('B-08-01-01') && (p.h().match(/<b class="nw">C-03-02-01<\/b>/g) || []).length === 2, 'os dois planos com a posição de agora; a velha saiu da tela');
  assert.ok(p.aberto('54') && p.aberto('44'), 'os planos continuam abertos');
  soltar = null;
  /* ═══ K — o aviso de que a posição MUDOU (o dono: "se … 1 posição muda, aí sim acho q vale avisar … se nada mudar, nada tb muda") ═══ */
  assert.strictEqual(avisos().length, 2, 'K — mudou nos dois planos: um aviso em cada');
  assert.ok(/^<div class="pl-it pl-mudou">🔄 <b>Mudou às \d\d:\d\d<\/b> · era <b class="nw">B-08-01-01<\/b><\/div>$/.test(avisos()[0]), 'o aviso diz a hora e a posição de antes (um produto só: sem repetir o SKU): ' + avisos()[0]);
  { const dito = avisos().join(''); p.relogio.agora += 1; await p.relogioDoPlano();
    assert.strictEqual(avisos().join(''), dito, 'a atualização seguinte sem mudança mantém o aviso (ele pode estar no caminho)'); }
  assert.ok(/nada fica reservado<\/span><\/div><div class="pl-it pl-mudou">/.test(p.h()), 'o aviso vem no alto do plano, antes dos produtos');
  await p.clicar({ acao: 'plano', id: '44' }); await p.clicar({ acao: 'plano', id: '44' });
  assert.deepStrictEqual([avisos().length, p.aberto('44')], [1, true], 'fechou e abriu o plano: o aviso dele some (o plano é o de agora)');
  await p.relogioDoPlano();
  assert.strictEqual(avisos().length, 1, 'nada mudou: nenhum aviso novo (nada muda pro estoquista)');

  /* ═══ B — a tela escondida, e a volta ═══ */
  let antes = p.planos.length;
  const vg = p.vigias(); p.doc.hidden = true; await p.relogioDoPlano();
  assert.deepStrictEqual([p.planos.length, p.vigias()], [antes, vg + 1], 'B — a tela escondida não pede (e o vigia continua agendado)');
  p.doc.hidden = false; p.relogio.agora += 31000; pos = 'D-01-01-01'; await p.voltar();
  assert.strictEqual(p.planos.length, antes + 2, 'voltou pra tela depois de meio minuto: refaz');
  assert.ok(p.h().includes('D-01-01-01') && !corpo().includes('C-03-02-01'));
  antes = p.planos.length; p.relogio.agora += 5000; await p.voltar();
  assert.strictEqual(p.planos.length, antes, 'voltou de novo 5 s depois: não pede outra vez');
  p.doc.hidden = true; p.relogio.agora += 600000; await p.voltar();
  assert.strictEqual(p.planos.length, antes, 'o aviso de que a tela foi ESCONDIDA não pede nada');
  p.doc.hidden = false;

  /* ═══ C — o 🔄 Atualizar agora refaz; a lista sozinha, não ═══ */
  antes = p.planos.length; pos = 'E-02-01-01';
  await p.recarregar(); await p.recarregar();
  assert.strictEqual(p.planos.length, antes, 'C — a lista que se atualiza sozinha não pede plano (o relógio é quem refaz)');
  await p.clicar({ acao: 'atualizar' });
  assert.deepStrictEqual([p.planos.length, p.h().includes('E-02-01-01'), corpo().includes('D-01-01-01')], [antes + 2, true, false], 'o 🔄 Atualizar agora refaz os planos abertos');

  /* ═══ D — o fechado, o fechado no meio, a nota guardada ═══ */
  await p.clicar({ acao: 'plano', id: '44' });   /* a pessoa fechou o da 44 */
  antes = p.planos.length; await p.relogioDoPlano();
  assert.deepStrictEqual([p.planos.slice(antes), p.aberto('44')], [['LTJ40×2'], false], 'D — o plano fechado não é pedido nem reaberto');
  soltar = []; pos = 'F-01-01-01'; antes = p.planos.length; await p.relogioDoPlano();
  await p.clicar({ acao: 'plano', id: '54' });   /* fechou o da 54 com o refazer no ar */
  soltar.shift()(); await folga(); soltar = null;
  assert.ok(!p.aberto('54') && !corpo().includes('F-01-01-01') && !corpo().includes('<div class="plano">'), 'fechado no meio do refazer: o que vinha é jogado fora (não reabre)');
  await p.clicar({ acao: 'plano', id: '54' }); await p.clicar({ acao: 'plano', id: '44' });
  assert.ok(p.aberto('54') && p.aberto('44') && p.h().includes('F-01-01-01'));
  notas = [nota(54, [it('LTJ40', 2)]), nota(44, [it('KJDD', 1, 1)], { completa: true })];   /* a 44 foi toda guardada (por outro) */
  await p.recarregar(); antes = p.planos.length; await p.relogioDoPlano();
  assert.deepStrictEqual(p.planos.slice(antes), ['LTJ40×2'], 'a nota que não tem mais o que guardar não é pedida');

  /* ═══ E — o refazer que falha é DITO ═══ */
  notas = [nota(54, [it('LTJ40', 2)])];
  p = montar({ lista: est.lista, onde: (sku, qtd) => (pos ? plano(sku, qtd, pos) : null) }); pos = 'B-08-01-01'; await folga();
  assert.ok(p.h().includes('B-08-01-01'));
  pos = null; await p.relogioDoPlano();
  assert.ok(p.h().includes('⚠️ O plano parou aqui: ') && !corpo().includes('B-08-01-01') && /· às \d\d:\d\d: nada/.test(p.h()), 'E — sem resposta: a tela diz que parou, e a posição velha não fica passando por nova');
  pos = 'C-03-02-01'; await p.relogioDoPlano();
  assert.ok(p.h().includes('C-03-02-01') && !corpo().includes('O plano parou aqui'), 'o refazer seguinte conserta');
  assert.strictEqual(avisos().length, 0, 'depois de um plano que parou não se sabe o que mudou: sem aviso (nunca um chute)');
  pos = 'D-01-01-01'; await p.relogioDoPlano();
  assert.ok(avisos().length === 1 && avisos()[0].includes('era <b class="nw">C-03-02-01</b>'), 'e a mudança seguinte é dita');
  pos = null; await p.relogioDoPlano();
  assert.ok(p.h().includes('O plano parou aqui') && avisos().length === 1 && avisos()[0].includes('C-03-02-01'), 'o refazer que falha guarda o aviso que já havia');

  /* ═══ F — depois de guardar ═══ */
  notas = [nota(54, [it('LTJ40', 2)])]; pos = 'B-08-01-01';
  p = montar({ lista: est.lista, onde: (sku, qtd) => plano(sku, qtd, pos), rotas: {
    '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'A-06-01-01' }, itens: [] }),
    '/guardar-posicao': () => { notas = [nota(54, [it('LTJ40', 2, 1)])]; return { ok: true, endereco: 'A-06-01-01', guardado: 1, falta: 1 }; },
    '/guardar-recibo': () => ({ ok: true }) } });
  await folga();
  assert.deepStrictEqual(p.planos, ['LTJ40×2']);
  await p.clicar({ acao: 'guardar', id: '54', i: '0' });
  p.el('fGuPos').value = 'A-06-01-01'; await p.enter('fGuPos');
  p.el('fGuQtd').value = '1'; await p.enter('fGuQtd');
  assert.ok(p.outros.includes('/guardar-posicao'), 'o guardado foi mandado: ' + p.outros.join(' ') + ' · ' + p.el('msgGuardar').textContent);
  assert.deepStrictEqual(p.planos, ['LTJ40×2', 'LTJ40×1'], 'F — guardou 1: o plano é refeito com o que falta AGORA (1), pela lista nova');
  await p.recarregar();
  assert.strictEqual(p.planos.length, 2, 'e uma vez só: a lista seguinte não pede de novo');

  /* ═══ G — o pedido que chega no meio ═══ */
  notas = [nota(54, [it('LTJ40', 2)])]; pos = 'B-08-01-01'; soltar = null;
  p = montar(est); await folga();
  soltar = []; await p.relogioDoPlano();
  assert.strictEqual(p.planos.length, 2);
  p.relogio.agora += 60000; await p.voltar(); await p.clicar({ acao: 'atualizar' });
  assert.strictEqual(p.planos.length, 2, 'G — com um refazer no ar, o outro pedido não corre junto');
  pos = 'C-03-02-01'; soltar.shift()(); await folga();
  assert.strictEqual(p.planos.length, 3, 'e roda depois, uma vez (não se perde)');
  soltar.shift()(); await folga();
  assert.ok(p.h().includes('C-03-02-01') && p.planos.length === 3 && soltar.length === 0, 'o último vale');

  /* (K) a nota de DOIS produtos: o aviso diz QUAL mudou */
  notas = [nota(70, [it('AA1', 2), it('BB2', 3)])]; soltar = null; let muda = 'P-01-01-01';
  p = montar({ lista: est.lista, onde: (sku, qtd) => plano(sku, qtd, sku === 'BB2' ? muda : 'Q-01-01-01') }); await folga();
  muda = 'P-02-01-01'; await p.relogioDoPlano();
  assert.deepStrictEqual(avisos().map((x) => x.replace(/\d\d:\d\d/, 'HH:MM')), ['<div class="pl-it pl-mudou">🔄 <b>Mudou às HH:MM</b> · <span class="nw">BB2</span>: era <b class="nw">P-01-01-01</b></div>'], 'dois produtos: só o que mudou é avisado, com o SKU dele');

  /* (K, o Codex no #1540) um aviso POR PRODUTO: o de um não apaga o do outro; o mesmo produto mudando de novo troca o dele; o plano
     que para no meio não deixa o aviso sem dizer de quem é; o produto todo guardado perde o aviso */
  { const lim = (x) => x.replace(/\d\d:\d\d/, 'HH:MM').replace(/<\/?(div|b|span)[^>]*>/g, '');
    const onde2 = { AA1: 'Q-01-01-01', BB2: 'P-02-01-01' }; let falha = null;
    notas = [nota(71, [it('AA1', 2), it('BB2', 3)])];
    p = montar({ lista: est.lista, onde: (sku, qtd) => (sku === falha ? null : plano(sku, qtd, onde2[sku])) }); await folga();
    onde2.AA1 = 'Q-02-01-01'; await p.relogioDoPlano();
    assert.deepStrictEqual(avisos().map(lim), ['🔄 Mudou às HH:MM · AA1: era Q-01-01-01']);
    onde2.BB2 = 'P-03-01-01'; await p.relogioDoPlano();
    assert.deepStrictEqual(avisos().map(lim), ['🔄 Mudou às HH:MM · AA1: era Q-01-01-01', '🔄 Mudou às HH:MM · BB2: era P-02-01-01'], 'o BB2 mudou depois: o aviso do AA1 fica (um por produto)');
    onde2.AA1 = 'Q-03-01-01'; await p.relogioDoPlano();
    assert.deepStrictEqual(avisos().map(lim), ['🔄 Mudou às HH:MM · AA1: era Q-02-01-01', '🔄 Mudou às HH:MM · BB2: era P-02-01-01'], 'o AA1 mudou de novo: o aviso DELE é trocado (a posição de antes é a última que a tela mostrou)');
    falha = 'BB2'; await p.relogioDoPlano();
    assert.ok(p.h().includes('O plano parou aqui'), 'o plano parou no BB2');
    assert.deepStrictEqual(avisos().map(lim), ['🔄 Mudou às HH:MM · AA1: era Q-02-01-01', '🔄 Mudou às HH:MM · BB2: era P-02-01-01'], 'o plano que parou no meio: os avisos ficam, cada um com o SKU dele (nunca o de um em cima do outro sem nome)');
    falha = null; notas = [nota(71, [it('AA1', 2, 2), it('BB2', 3)])];   /* o AA1 foi todo guardado */
    await p.recarregar(); await p.relogioDoPlano();
    assert.deepStrictEqual(avisos().map(lim), ['🔄 Mudou às HH:MM · BB2: era P-02-01-01'], 'o produto todo guardado perde o aviso; a nota continua de vários produtos (o SKU segue dito)'); }

  /* ═══ H — o plano que a pessoa acabou de abrir (ainda montando) não é pedido por cima ═══ */
  notas = [nota(54, [it('LTJ40', 2)])]; pos = 'B-08-01-01'; soltar = null;
  p = montar(est); await folga();
  await p.clicar({ acao: 'plano', id: '54' });   /* fechou */
  soltar = []; await p.clicar({ acao: 'plano', id: '54' });   /* abriu de novo: montando */
  assert.ok(p.h().includes('montando o plano…') && p.planos.length === 2);
  await p.relogioDoPlano();
  assert.deepStrictEqual([p.planos.length, soltar.length], [2, 1], 'H — o plano que está montando já é o de agora: o relógio não pede outro por cima');
  soltar.shift()(); await folga();
  assert.ok(p.h().includes('B-08-01-01') && !corpo().includes('montando o plano…') && !/· às \d\d:\d\d: nada/.test(p.h()), 'e ele termina, como o plano aberto no botão');
  soltar = null;

  /* ═══ I — a LISTA também se atualiza sozinha (o dono: "faz a tela do A Guardar atualizar sozinha se ficar parada … ou toda vez q alguém a acessa") ═══ */
  notas = [nota(54, [it('LTJ40', 2)])]; pos = 'B-08-01-01'; soltar = null; let cai = false;
  p = montar({ lista: () => (cai ? null : est.lista()), onde: est.onde }); await folga();
  assert.deepStrictEqual([p.listas.length, p.planos], [1, ['LTJ40×2']]);
  notas = [nota(60, [it('NOVO', 3)]), nota(54, [it('LTJ40', 2, 1)])];   /* chegou uma devolução nova, e outro estoquista guardou 1 da 54 */
  await p.relogioDoPlano();
  assert.strictEqual(p.listas.length, 2, 'I — no relógio, a lista das notas é lida de novo (sem toque)');
  assert.ok(p.h().includes('NF 060') && p.aberto('60'), 'a nota nova aparece, com o plano dela aberto');
  assert.deepStrictEqual(p.planos.slice(1).sort(), ['LTJ40×1', 'NOVO×3'], 'e o plano da que mudou é refeito com o que falta agora');
  p.doc.hidden = true; await p.relogioDoPlano();
  assert.strictEqual(p.listas.length, 2, 'a tela escondida não lê');
  p.doc.hidden = false; p.relogio.agora += 31000; await p.voltar();
  assert.strictEqual(p.listas.length, 3, 'voltar pra tela lê a lista de novo');
  await p.clicar({ acao: 'plano', id: '60' }); await p.clicar({ acao: 'plano', id: '54' });   /* (sem plano aberto: nada redesenha a lista depois) */
  cai = true; p.relogio.agora += 31000; await p.voltar();
  assert.ok(p.listas.length === 4 && p.h().includes('NF 060') && p.el('notas').className !== 'msg erro', 'a leitura sozinha que falha não apaga a lista da tela');
  await p.recarregar();
  assert.deepStrictEqual([p.el('notas').className, p.el('notas').textContent.slice(0, 22)], ['msg erro', 'Não carregou as notas:'], 'a leitura pedida (a 1ª, o 🔄) que falha continua dizendo');

  /* ═══ J — (o Codex, #1528) UMA fila de perguntas, e a pergunta da leitura calada continua calada; a tela diz quando se atualizou ═══ */
  notas = [nota(54, [it('LTJ40', 2)])]; pos = 'B-08-01-01'; soltar = null; cai = false;
  let extra = { leitura: { em: EM, inteira: false, ficaram_pra_proxima: 3, mais: true } };
  p = montar({ lista: () => (cai ? null : Object.assign(est.lista(), extra)), onde: est.onde }); await folga();
  const filas = () => p.timers.filter((t) => t.ms === 65000 || t.ms === 8000);
  assert.deepStrictEqual([p.listas.length, filas().length], [1, 1], 'a 1ª leitura marcou a pergunta dela (65 s)');
  assert.ok(!/Tela atualizada/.test(p.el('sobre').textContent), 'ao abrir, sem o "tela atualizada"');
  await p.relogioDoPlano(); await p.relogioDoPlano();
  assert.deepStrictEqual([p.listas.length, filas().length], [3, 3], 'duas leituras sozinhas: cada uma marcou a dela');
  assert.ok(/\(em seguida\)\. Tela atualizada às \d\d:\d\d\.$/.test(p.el('sobre').textContent), 'J — a tela diz quando se atualizou sozinha: ' + p.el('sobre').textContent);
  filas()[0].f(); await folga(); filas()[1].f(); await folga();
  assert.deepStrictEqual([p.listas.length, filas().length], [3, 3], 'as perguntas marcadas pelas leituras de antes morreram (uma fila só)');
  filas()[2].f(); await folga();
  assert.deepStrictEqual([p.listas.length, filas().length], [4, 4], 'a da última leitura roda, e marca a próxima');
  await p.clicar({ acao: 'plano', id: '54' });   /* (sem plano aberto: nada redesenha a lista depois) */
  cai = true; const diz = p.el('sobre').textContent; filas()[3].f(); await folga();
  assert.ok(p.listas.length === 5 && p.el('notas').className !== 'msg erro' && p.h().includes('NF 054') && p.el('sobre').textContent === diz, 'a pergunta da leitura calada que falha não apaga a lista (nem muda a hora)');
  /* a leitura PEDIDA (a de abrir a tela) marca a pergunta dela como sempre — e essa, falhando, diz */
  cai = false; p = montar({ lista: () => (cai ? null : Object.assign(est.lista(), extra)), onde: est.onde }); await folga();
  cai = true; p.timers.filter((t) => t.ms === 65000)[0].f(); await folga();
  assert.deepStrictEqual([p.listas.length, p.el('notas').className], [2, 'msg erro'], 'a pergunta da leitura pedida que falha continua dizendo');

  _fim = true;
  console.log('✓ teste-galpao-guardar-plano-refaz: o 📍 Onde guardar aberto se refaz (relógio, volta pra tela, 🔄, depois de guardar), sem piscar, e diz quando não deu');
})().catch((e) => { console.error('✗ teste-galpao-guardar-plano-refaz:', e && e.stack || e); process.exit(1); });
