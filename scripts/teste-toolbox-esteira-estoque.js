'use strict';
/* 25/12/2026 — Toolbox 2.1.41: SINCRONIZAR ESTOQUE na Esteira. O dono: "sabe o q tá faltando na nossa esteira? O sincronizar estoque". A janela
   do Bling daqui imita a dos prints dele (os mesmos ids). O que não pode: mandar "Todos os Depósitos" (defeito + Full), mandar a loja errada,
   confirmar às cegas, ou dizer que foi sem ter ido. */
const assert = require('assert'); const fs = require('fs'), path = require('path'), vm = require('vm');
const T = path.join(__dirname, '..', 'toolbox-extensao');
const { esteiraEnviarEstoque } = require('../toolbox-extensao/ct-esteira-estoque.js');
const ct = fs.readFileSync(path.join(T, 'ct-esteira.js'), 'utf8'), manifesto = JSON.parse(fs.readFileSync(path.join(T, 'manifest.json'), 'utf8'));
let _fim = false; process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
/* os ajudantes DE PRODUÇÃO da Esteira, recortados do arquivo dela */
const recorte = (de, ate) => { const i = ct.indexOf(de), j = ct.indexOf(ate, i); assert.ok(i >= 0 && j > i, 'marcadores: ' + de); return ct.slice(i, j); };
const caixa = vm.createContext({}); vm.runInContext("var DEPOSITO_PADRAO = 'geral';" + recorte('  function txt(el)', '  function dialogoVisivelContendo') + recorte('  function botaoNoDialogo', '  function setSelect')
  + 'function visivel(e) { return e.visivel(); }' + recorte('  function resolverLojaNoSelect', '  // Limpa o texto do modal'), caixa);

const LOJAS = [['', 'Selecione a loja'], ['28027', 'AMAZON'], ['5237', 'MLIVRE'], ['11178', 'SHOPEE'], ['15088', 'TikTok Shop']];
const DEPS = [['', 'Todos os Depósitos'], ['1041781848', 'DEFEITOS'], ['7492619980', 'FULL Filial'], ['933846907', 'Geral']];
function bling(o) {
  o = Object.assign({ lojas: LOJAS, deps: DEPS }, o); let t = 0, abriuEm = 0; const enviados = [], cancelou = [];
  const el = (texto, ver, extra) => Object.assign({ textContent: texto, visivel: ver || (() => true), click() {} }, extra);
  const sel = (ops, ver) => el('', ver, { value: '', options: ops.map(([value, x]) => el(x, null, { value })) });
  const j = { aberta: false, classes: new Set(['slideIn']) };
  const aberta = () => j.aberta;
  const s = { loja: sel(o.lojas, aberta), dep: sel(o.deps, () => j.aberta && !o.semDeposito), trava: el('Há uma sincronização em andamento', () => j.aberta && !!o.trava), varios: el('', () => j.aberta && o.varios === s.loja.value), id: el('', () => j.aberta && !!o.pedeId) };
  const fecha = () => { j.classes.delete('open'); if (!o.desliza) j.aberta = false; };
  const confirmar = el('Sincronizar estoque', null, { click() { enviados.push([s.loja.value, s.dep.value]); if (o.travaDepois) o.trava = true; else if (!o.naoFecha) fecha(); } }), cancelar = el('Cancelar', null, { click() { cancelou.push(1); fecha(); } });
  const dialogo = { classList: { contains: (c) => j.classes.has(c) }, querySelectorAll: () => (o.semBotao ? [cancelar] : [cancelar, confirmar]), querySelector: () => null };
  const abrir = el('', null, { click() { if (o.naoAbre) return; j.aberta = true; j.classes.add('open'); s.loja.value = ''; s.dep.value = ''; abriuEm = t; } });
  const doc = { querySelector: (q) => ({ '#sincEstoqueLojasVirtuais': o.semAbrir ? null : abrir, '#listaLojasAtivasGeneralStock': s.loja, '#listaDeposistosStock': s.dep, '#stockMassSyncLockAlert': s.trava, '#accordion-multiple-warehouses-stock': s.varios, '#divIdEstoque': s.id }[q] || null) };
  const espera = async (ms) => { t += ms; if (o.refazEm && t - abriuEm >= o.refazEm) { o.refazEm = o.refazSempre ? o.refazEm : 0; abriuEm = t; s[o.refazQual || 'loja'].value = ''; } if (o.aoEsperar) o.aoEsperar(t); };
  const amb = { doc, visivel: (e) => e.visivel(), txt: caixa.txt, setSelect: (x, v) => { x.value = o.naoGuarda ? '' : v; }, espera, resolverLoja: caixa.resolverLojaNoSelect, resolverDeposito: caixa.resolverDeposito, botao: caixa.botaoNoDialogo,
    dialogoCom: () => (j.aberta ? dialogo : null), parar: () => !!o.parar, esperarPor: async (f, ms, d) => { const fim = t + ms; for (;;) { const v = f(); if (v) return v; if (t > fim) throw new Error('timeout: ' + d); await espera(500); } } };
  return { amb, enviados, cancelou, j };
}
const falha = async (o, nome, rx) => { const b = bling(o); await assert.rejects(esteiraEnviarEstoque(nome, b.amb), (e) => { assert.match(e.message, rx); return true; }); return b; };

(async () => {
  { const b = bling(); for (const n of ['MLIVRE', 'SHOPEE', 'tiktok shop']) await esteiraEnviarEstoque(n, b.amb);
    assert.deepStrictEqual(b.enviados, [['5237', '933846907'], ['11178', '933846907'], ['15088', '933846907']], 'a loja certa, sempre do depósito Geral'); assert.strictEqual(b.cancelou.length, 0); }
  /* a janela que fecha deslizando (continua ocupando lugar, sem a classe "open") conta como fechada */
  { const b = bling({ desliza: true }); await esteiraEnviarEstoque('MLIVRE', b.amb); await esteiraEnviarEstoque('SHOPEE', b.amb); assert.strictEqual(b.enviados.length, 2); }
  /* o Bling refez a lista de lojas por cima da escolha: escolhe de novo; se nunca guarda, não confirma */
  { const b = bling({ refazEm: 1700 }); await esteiraEnviarEstoque('SHOPEE', b.amb); assert.deepStrictEqual(b.enviados, [['11178', '933846907']]); }
  for (const o of [{ refazEm: 1700, refazSempre: true }, { refazEm: 1700, refazSempre: true, refazQual: 'dep' }, { naoGuarda: true }]) { const b = await falha(o, 'SHOPEE', /não guardou a loja e o depósito/); assert.deepStrictEqual([b.enviados, b.cancelou.length], [[], 1]); }
  /* sem o Geral, NADA vai — nem com "Todos os Depósitos" no padrão da janela */
  for (const o of [{ deps: DEPS.slice(0, 3) }, { semDeposito: true }]) { const b = await falha(o, 'SHOPEE', /depósito "Geral" não aparece/); assert.deepStrictEqual([b.enviados, b.cancelou.length, b.j.aberta], [[], 1, false], 'fecha a janela e não envia'); }
  { const b = await falha({}, 'SHEIN', /a loja "SHEIN" não aparece/); assert.deepStrictEqual([b.enviados, b.j.aberta], [[], false]); }
  { const b = await falha({ trava: true }, 'SHOPEE', /travou a sincronização: Há uma sincronização em andamento/); assert.deepStrictEqual(b.enviados, []); }
  { const b = await falha({ varios: '11178' }, 'SHOPEE', /pede mais um dado/); assert.deepStrictEqual(b.enviados, []); await esteiraEnviarEstoque('AMAZON', b.amb); assert.strictEqual(b.enviados.length, 1, 'só a loja que pede fica de fora'); }
  { const b = await falha({ pedeId: true }, 'SHOPEE', /pede mais um dado/); assert.deepStrictEqual(b.enviados, []); }
  { const b = await falha({ parar: true }, 'SHOPEE', /^interrompido$/); assert.deepStrictEqual([b.enviados, b.j.aberta], [[], false]); }
  await falha({ semAbrir: true }, 'SHOPEE', /não está nesta tela/); await falha({ naoAbre: true }, 'SHOPEE', /timeout: a janela de sincronizar estoque abrir/); await falha({ semBotao: true }, 'SHOPEE', /"Sincronizar estoque" não está na janela/);
  /* confirmou e a janela ficou: não é "enviado" nem "não foi" — manda conferir */
  { const b = await falha({ naoFecha: true }, 'SHOPEE', /confirmei, mas a janela do Bling não fechou: confira/); assert.deepStrictEqual([b.enviados.length, b.j.aberta], [1, false]); }
  await falha({ travaDepois: true }, 'SHOPEE', /não fechou \(o Bling travou/);

  /* A ESTEIRA: a função de produção, com os ajudantes trocados */
  const corpo = recorte('  async function sincronizarEstoqueSelecionados()', '  // ---- Sincronizar precos pro marketplace');
  async function esteira(o) {
    o = Object.assign({ ids: ['1', '2'], lojas: ['MLIVRE', 'SHOPEE', 'SHEIN'], sem: {} }, o); const log = [], chamadas = [], paradas = []; let marcados = o.ids.slice();
    const c = vm.createContext({ rodando: !!o.rodando, ocupado: !!o.ocupado, pararPedido: false, PAUSA_ENTRE_MS: 1, document: {}, log: (m, t) => log.push([t || '', m]), idsProdutosSelecionados: () => marcados.slice(), lojasEscolhidas: () => o.lojas, atualizarBotoes() {}, atualizarPill() {}, espera: async () => {},
      alternarSelecao: (ids, m) => { marcados = m ? o.ids.filter((x) => marcados.includes(x) || ids.includes(x)) : marcados.filter((x) => !ids.includes(x)); }, visivel: 0, txt: 0, setSelect: 0, esperarPor: 0, resolverLojaNoSelect: 0, resolverDeposito: 0, dialogoVisivelContendo: 0, botaoNoDialogo: 0,
      preChecarVinculos: async (l) => { if (o.checar) throw new Error(o.checar); if (o.semChecar) return { falhou: true }; const p = {}; l.forEach((n) => { const f = o.sem[n] || []; p[n] = { tem: o.ids.length - f.length, total: o.ids.length, idsFaltando: f }; }); return { porMarketplace: p }; } });
    c.esteiraEnviarEstoque = async (n, amb) => { assert.strictEqual(c.rodando, true); chamadas.push([n, marcados.slice()]); if (o.pararEm === n) { c.pararPedido = true; } paradas.push(amb.parar() === c.pararPedido); if (o.falha === n) throw new Error('motivo X'); };
    if (o.semPeca) delete c.esteiraEnviarEstoque;
    vm.runInContext(corpo, c); await c.sincronizarEstoqueSelecionados(); assert.ok(paradas.every(Boolean), 'o Parar chega na peça'); return { log: log.map((x) => x[1]).join('\n'), chamadas, marcados, rodando: c.rodando };
  }
  { const r = await esteira({ sem: { SHOPEE: ['2'], SHEIN: ['1', '2'] } }); assert.deepStrictEqual(r.chamadas, [['MLIVRE', ['1', '2']], ['SHOPEE', ['1']]], 'só quem tem vínculo; o Mercado Livre entra');
    assert.deepStrictEqual([r.marcados, r.rodando], [['1', '2'], false], 'a seleção dele volta'); assert.match(r.log, /\[PULADO\] SHEIN/); assert.match(r.log, /1 SKU\(s\) sem vinculo ficam de fora/); assert.match(r.log, /2 enviada\(s\), 0 nao foi\(ram\), 1 pulada/); assert.match(r.log, /segundo plano/); assert.ok(!/sincronizad[oa]/i.test(r.log), 'nunca diz que sincronizou'); }
  { const r = await esteira({ falha: 'MLIVRE' }); assert.match(r.log, /\[NAO FOI\] MLIVRE - motivo X/); assert.strictEqual(r.chamadas.length, 3, 'uma loja que falha não para as outras'); assert.match(r.log, /2 enviada\(s\), 1 nao foi/); }
  { const r = await esteira({ pararEm: 'MLIVRE', sem: { MLIVRE: ['2'] } }); assert.strictEqual(r.chamadas.length, 1); assert.match(r.log, /Interrompido: SHOPEE, SHEIN nao foram enviados/); assert.deepStrictEqual([r.marcados, r.rodando], [['1', '2'], false]); }
  { const r = await esteira({ falha: 'SHOPEE', lojas: ['SHOPEE'], sem: { SHOPEE: ['2'] } }); assert.deepStrictEqual(r.marcados, ['1', '2'], 'falhou: a seleção volta'); assert.ok(!/segundo plano/.test(r.log)); }
  { const r = await esteira({ sem: { MLIVRE: ['2'] } }); assert.deepStrictEqual(r.chamadas.map((x) => x[1]), [['1'], ['1', '2'], ['1', '2']], 'a loja seguinte recebe todos de novo'); }
  { const r = await esteira({ semChecar: true }); assert.strictEqual(r.chamadas.length, 3); }
  { const r = await esteira({ checar: 'interrompido' }); assert.deepStrictEqual([r.chamadas, r.rodando], [[], false]); assert.match(r.log, /nada mais foi enviado/); }
  for (const [o, rx] of [[{ ids: [] }, /Selecione os SKUs/], [{ lojas: [] }, /Marque os marketplaces/], [{ ocupado: true }, /Aguarde/], [{ rodando: true }, /Aguarde/], [{ semPeca: true }, /Recarregue/]]) { const r = await esteira(o); assert.deepStrictEqual(r.chamadas, []); assert.match(r.log, rx); }
  assert.match(ct, /btnSyncEstoque\.addEventListener\('click', sincronizarEstoqueSelecionados\);\s*linhaBtns4\.appendChild\(btnSyncEstoque\);/);
  const js = manifesto.content_scripts.map((c) => c.js).find((l) => l.includes('ct-esteira.js')); assert.ok(js.indexOf('ct-esteira-estoque.js') >= 0 && js.indexOf('ct-esteira-estoque.js') < js.indexOf('ct-esteira.js'));
  _fim = true; console.log('✓ Sincronizar estoque da Esteira: a loja certa, só o depósito Geral, nada às cegas, e "enviado" só quando foi');
})().catch((e) => { console.error(e); process.exit(1); });
