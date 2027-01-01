'use strict';
/* 01/01/2027 — GPT GD04 e GD11 (docs/AUDITORIA-GPT-2027-01.md, D04 e D11): o Excel do período longo saía com 200 das 201 vendas quando a 2ª página falhava, parava em 40 mil calado, misturava canais se o
   filtro mudasse no meio, e quem desistia no aviso da busca ficava com o botão travado. Roda a peça de PRODUÇÃO (dashboard-excel-historico.js) dentro da tela gerada de cada empresa, contra um servidor
   de mentira que pagina como a rota /historico-linhas. */
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path'), T = require('./_tela-empresa');
const PECA = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/dashboard-excel-historico.js'), 'utf8'), copia = (x) => JSON.parse(JSON.stringify(x));
const IV = { de: '2026-01-01', ate: '2026-12-31' }, venda = (n, canal) => ({ numero: 'P' + n, numero_loja: 'L' + n, canal: canal || 'ml', data: '2026-12-01', itens: [{ sku: 'A', qtd: 2 }, { sku: 'B', qtd: 1 }], un: 3, vnota: 100, vprod: 90, custo: 40, imposto: 10, comissao: 10, frete: 5, margem: 25, financeiro: 'real' });
const cheio = (n, canal) => Array.from({ length: n }, (_, i) => venda(i + 1, canal));
/* responde como a rota: a página de 200 da lista que existe AGORA; `antes(nº da chamada, url)` mexe no mundo ou devolve a resposta no lugar */
function rodar(lista, o) {
  const op = o || {}, mundo = { lista }, sai = { linhas: null, nome: null, cab: null, alertas: [], urls: [], perguntas: [], esperas: [], noBotao: [] };
  const botao = { disabled: false, dataset: {}, innerHTML: '⬇︎<span class="soDesk"> Excel</span>', get textContent() { return this.innerHTML; }, set textContent(v) { sai.noBotao.push(v); this.innerHTML = v; } };
  const amb = { MOD: '/x', N: (x) => String(x), anCanal: op.canal || '', anSku: op.busca || '', nomeCanal: (k) => ({ ml: 'MercadoLivre', shopee: 'Shopee' }[k] || k), canalKey: (k) => k, encodeURIComponent, isFinite, setTimeout: (f, ms) => { sai.esperas.push(ms); f(); }, document: { querySelectorAll: (q) => { assert.strictEqual(q, '[onclick*="baixarCSV"]'); return [botao]; } },
    confirm: (t) => { sai.perguntas.push([t, botao.disabled]); return op.confirma !== false; }, alert: (t) => sai.alertas.push(t), baixarPlanilha: (nome, cab, l) => { assert.strictEqual(botao.disabled, true); sai.nome = nome; sai.cab = copia(cab); sai.linhas = copia(l); },
    fetch: async (u) => { sai.urls.push(u); const q = new URL('http://h' + u).searchParams, r = op.antes && op.antes(sai.urls.length, u, mundo, amb); if (r) { if (r.cai) throw new Error('caiu'); return r; }
      const l = mundo.lista.filter((x) => !q.get('canal') || x.canal === q.get('canal')), paginas = Math.max(1, Math.ceil(l.length / 200)), pg = Math.min(+q.get('pagina'), paginas); return { ok: true, status: 200, json: async () => ({ ok: true, pagina: pg, total_paginas: paginas, total_pedidos: l.length, pedidos: l.slice((pg - 1) * 200, pg * 200) }) }; } };
  vm.createContext(amb); vm.runInContext(PECA, amb);
  return { sai, botao, amb, mundo, baixar: () => vm.runInContext('baixarHistoricoCompleto(' + JSON.stringify(IV) + ')', amb) };
}
const erro = (status, corpo) => ({ ok: false, status, json: async () => corpo });
const solto = (t) => assert.deepStrictEqual([t.botao.disabled, t.botao.innerHTML], [false, '⬇︎<span class="soDesk"> Excel</span>'], 'o botão volta como era');
const nada = (t, re) => { assert.strictEqual(t.sai.linhas, null, 'não pode haver arquivo'); assert.strictEqual(t.sai.alertas.length, 1, JSON.stringify(t.sai.alertas)); assert.match(t.sai.alertas[0], re); solto(t); };

(async () => {
  for (const emp of ['girassol', 'good', 'ambtotal']) { const h = T.telaDaEmpresa(emp); assert.ok(h.includes(PECA), emp + ': a tela gerada traz a peça'); assert.strictEqual(h.split('async function baixarHistoricoCompleto(').length, 2, emp + ': uma vez só'); assert.ok(/await baixarHistoricoCompleto\(iv\)/.test(h)); }
  /* inteiro */
  { const t = rodar(cheio(201)); await t.baixar(); assert.deepStrictEqual([t.sai.linhas.length, t.sai.alertas, t.sai.urls.length, t.sai.nome], [201, [], 2, 'analise-vendas-2026-01-01_a_2026-12-31']); solto(t);
    assert.deepStrictEqual(t.sai.linhas[200], ['01/12/2026', 'P201', 'L201', 'MercadoLivre', '2x A | 1x B', 3, 100, 90, 40, 10, 10, 5, 25, 25, 'real']); assert.strictEqual(t.sai.cab.length, t.sai.linhas[0].length); assert.deepStrictEqual(t.sai.noBotao, ['⏳ montando…', '⏳ 200 de 201…', '⏳ 201 de 201…']); assert.strictEqual(t.sai.urls[1], '/x/historico-linhas?de=2026-01-01&ate=2026-12-31&pagina=2&lim=200'); }
  { const t = rodar([Object.assign(venda(1), { margem_incompleta: true })]); await t.baixar(); assert.deepStrictEqual(t.sai.linhas[0].slice(12, 14), ['', ''], 'margem incompleta vai em branco'); }
  /* mais de 40 mil: não para calado */
  { const t = rodar(cheio(40001)); await t.baixar(); assert.deepStrictEqual([t.sai.linhas.length, t.sai.urls.length], [40001, 201]); }
  /* a página que falha é pedida de novo; voltou, o arquivo sai inteiro */
  for (const falha of [() => erro(502, { ok: false, erro: 'x' }), () => erro(500, null), () => ({ cai: 1 }), () => erro(200, { ok: true, pedidos: null, pagina: 2, total_paginas: 3, total_pedidos: 450 }), () => erro(200, { ok: true, pedidos: [] })]) { const t = rodar(cheio(450), { antes: (n) => (n === 2 || n === 3 ? falha() : null) }); await t.baixar(); assert.deepStrictEqual([t.sai.linhas && t.sai.linhas.length, t.sai.alertas, t.sai.urls.length, t.sai.esperas], [450, [], 5, [1500, 3000]]); solto(t); }
  /* não voltou: não há arquivo, e diz por quê */
  { const t = rodar(cheio(201), { antes: (n) => (n >= 2 ? erro(502, { ok: false, erro: 'histórico incompleto' }) : null) }); await t.baixar(); nada(t, /^Não baixei a planilha, pra ela não sair incompleta: a página 2 não veio: histórico incompleto\.\n\nTente de novo\.$/); assert.strictEqual(t.sai.urls.length, 4); }
  { const t = rodar(cheio(5), { antes: () => ({ cai: 1 }) }); await t.baixar(); nada(t, /a página 1 não veio: sem resposta do servidor \(caiu\)/); }
  for (const st of [401, 403, 404]) { const t = rodar(cheio(5), { antes: () => erro(st, { error: 'not found' }) }); await t.baixar(); nada(t, /o acesso de admin caiu .*entre de novo/); assert.strictEqual(t.sai.urls.length, 1, 'sem acesso, não insiste'); }
  /* uma venda nova no meio empurra as outras: a 2ª página repete uma. Lê tudo de novo e fecha */
  { const t = rodar(cheio(201), { antes: (n, u, m) => { if (n === 2) m.lista = [venda(999)].concat(m.lista); } }); await t.baixar(); const num = t.sai.linhas.map((x) => x[1]); assert.deepStrictEqual([num.length, new Set(num).size, t.sai.urls.length], [202, 202, 4]); solto(t); }
  /* uma venda antiga entrou no FIM: nenhuma repete e a conta bateria com o total de antes (600), mas falta uma */
  { const t = rodar(cheio(600), { antes: (n, u, m) => { if (n === 2) m.lista = m.lista.concat(venda(999)); } }); await t.baixar(); assert.deepStrictEqual([t.sai.linhas.length, t.sai.urls.length], [601, 6]); }
  /* a repetição com o MESMO total (o índice guardado no servidor é o de antes) também não passa */
  { const t = rodar(cheio(201), { antes: (n) => (n % 2 === 0 ? { ok: true, status: 200, json: async () => ({ ok: true, pagina: 2, total_paginas: 2, total_pedidos: 201, pedidos: [venda(200)] }) } : null) }); await t.baixar(); nada(t, /as vendas do período mudaram durante a leitura \(li 201 de 201\)\. Espere alguns minutos/); assert.strictEqual(t.sai.urls.length, 6); }
  /* mesmo total e nenhuma repetida, mas o servidor refez a lista no meio (`versao`): lê de novo */
  { const t = rodar(cheio(450), { antes: (n, u) => { const pg = +/pagina=(\d+)/.exec(u)[1]; return { ok: true, status: 200, json: async () => ({ ok: true, pagina: pg, total_paginas: 3, total_pedidos: 450, versao: n < 3 ? 'a' : 'b', pedidos: cheio(450).slice((pg - 1) * 200, pg * 200) }) }; } }); await t.baixar(); assert.deepStrictEqual([t.sai.linhas.length, t.sai.urls.length], [450, 6]); }
  /* venda a menos numa página (200 OK e total que não bate) */
  { const t = rodar(cheio(201), { antes: (n) => (n % 2 ? { ok: true, status: 200, json: async () => ({ ok: true, pagina: 1, total_paginas: 2, total_pedidos: 201, pedidos: cheio(167) }) } : null) }); await t.baixar(); nada(t, /li 168 de 201/); }
  /* o período encolheu no meio */
  { const t = rodar(cheio(401), { antes: (n, u, m) => { if (n === 3) m.lista = m.lista.slice(0, 150); } }); await t.baixar(); assert.strictEqual(t.sai.linhas.length, 150); }
  /* o filtro do clique vale até o fim, mesmo que a tela mude */
  { const t = rodar(cheio(201, 'ml').concat(cheio(50, 'shopee').map((x) => Object.assign(x, { numero: 'S' + x.numero }))), { canal: 'ml', antes: (n, u, m, a) => { a.anCanal = 'shopee'; } }); await t.baixar(); assert.deepStrictEqual([t.sai.linhas.length, [...new Set(t.sai.linhas.map((x) => x[3]))], t.sai.nome], [201, ['MercadoLivre'], 'analise-vendas-mercadolivre-2026-01-01_a_2026-12-31']); assert.ok(t.sai.urls.every((u) => /&canal=ml$/.test(u))); }
  /* GD11: desistir do aviso não trava o botão, e dá pra tentar de novo */
  { const op = { busca: 'martelo', confirma: false }, t = rodar(cheio(3), op); await t.baixar(); assert.deepStrictEqual([t.sai.urls.length, t.sai.linhas, t.sai.alertas], [0, null, []]); assert.strictEqual(t.sai.perguntas[0][1], false, 'pergunta antes de travar'); solto(t); op.confirma = true; await t.baixar(); assert.strictEqual(t.sai.linhas.length, 3); solto(t); }
  /* nada vendido */
  { const t = rodar([]); await t.baixar(); nada(t, /^sem vendas no filtro atual$/); }
  console.log('ok — o Excel do período longo sai inteiro ou não sai: página que falha é pedida de novo, a conta bate com o total do servidor, o filtro é o do clique, e desistir não trava o botão');
})().catch((e) => { console.error('FALHOU:', e); process.exitCode = 1; });
