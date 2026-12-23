'use strict';
/* 23/12/2026 — DA MARGEM AO LUCRO LÍQUIDO (lib/dre-resultado, D6 de docs/NORTE-DRE.md), com o código de produção: os lançamentos são gravados
   e lidos por lib/dre-lancamentos, e a rota é a de verdade.
     A  a conta fecha nos dois resultados (confirmado × com o previsto), por categoria e por sócio; os indicadores;
     B  a guia do imposto, o que o sistema já conta e o apagado não entram; o motoboy: o pago à vista, a diferença "sem dado";
     C  sem margem, margem negativa, sem receita, sem despesa: sem dado, nunca zero nem divisão por zero;
     D  a rota: o resultado sai junto da cascata; os lançamentos que não leem não viram "sem despesa". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const DR = require('../lib/dre-resultado');
const DL = require('../lib/dre-lancamentos');
const DC = require('../lib/dre-config');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dreres-'));
const T = Date.parse('2026-12-23T12:00:00Z'), MES = '2026-11';
const config = Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }], socios: [{ id: 'um', nome: 'Um', ativo: true }, { id: 'dois', nome: 'Dois', ativo: true }] });
let n = 0;
const lancar = (arq, categoria, centavos, status, mais) => { const r = DL.agir(arq, config, { acao: 'criar', pedido: 'pedido-' + (++n), dados: Object.assign({ categoria, socio: null, fornecedor: '', descricao: 'x' + n, centavos, mes: MES, vencimento: null, status, obs: '' }, mais) }, 'd', T); assert.ok(r.ok, r.erro); return r.lancamento; };
const fechar = (arq, margem, receita) => DR.fechar({ margem, receita, lancado: DL.doMes(arq, config, MES), config });

(async () => {
  const a = path.join(dir, 'a.json');
  lancar(a, 'aluguel', 60000, 'previsto'); lancar(a, 'honorarios-contabeis', 10000, 'confirmado'); lancar(a, 'honorarios-contabeis', 5000, 'confirmado'); lancar(a, 'honorarios-contabeis', 1000, 'previsto');
  lancar(a, 'outras-receitas', 2000, 'confirmado'); lancar(a, 'outras-receitas', 300, 'previsto');
  lancar(a, DC.RETIRADA, 7000, 'confirmado', { socio: 'um' }); lancar(a, DC.RETIRADA, 9000, 'previsto', { socio: 'dois' });

  /* ═══ A ═══ */
  let r = fechar(a, 200000, 1000000);
  assert.deepStrictEqual(r.confirmado, { despesas: 15000, outras_receitas: 2000, lucro_operacional: 187000, retiradas: 7000, lucro_liquido: 180000, lucro_liquido_pct: 18, ponto_equilibrio: 75000, indice_cobertura: 13.33, margem_seguranca_pct: 92.5 });
  assert.deepStrictEqual(r.com_previsto, { despesas: 76000, outras_receitas: 2300, lucro_operacional: 126300, retiradas: 16000, lucro_liquido: 110300, lucro_liquido_pct: 11.03, ponto_equilibrio: 380000, indice_cobertura: 2.63, margem_seguranca_pct: 62 });
  assert.deepStrictEqual(r.despesas.map((x) => [x.id, x.nome, x.confirmado, x.previsto]), [['aluguel', 'Aluguel', 0, 60000], ['honorarios-contabeis', 'Honorários Contábeis', 15000, 1000]]);
  assert.deepStrictEqual(r.retiradas.map((x) => [x.nome, x.confirmado, x.previsto]), [['Dois', 0, 9000], ['Um', 7000, 0]], 'o saque abre por sócio');
  assert.ok(r.avisos.length === 1 && /^4 lançamento\(s\) ainda previsto/.test(r.avisos[0]) && r.motoboy_flex === null, JSON.stringify(r.avisos));

  /* ═══ B ═══ */
  const antes = JSON.stringify([r.confirmado, r.com_previsto]);
  lancar(a, 'simples-nacional-das', 88000, 'confirmado', { vencimento: '2026-12-20' }); lancar(a, 'motoboy-flex', 45000, 'confirmado'); lancar(a, 'motoboy-flex', 5000, 'previsto'); lancar(a, 'cobrancas-dos-marketplaces', 9900, 'confirmado');
  { const x = lancar(a, 'aluguel', 777, 'confirmado'); assert.ok(DL.agir(a, config, { acao: 'apagar', id: x.id, rev: x.rev }, 'd', T).ok); }
  r = fechar(a, 200000, 1000000);
  assert.strictEqual(JSON.stringify([r.confirmado, r.com_previsto]), antes, 'nem a guia, nem o já contado, nem o apagado mexem no lucro');
  assert.deepStrictEqual([r.motoboy_flex.pago, r.motoboy_flex.previsto, r.motoboy_flex.descontado, r.motoboy_flex.diferenca], [45000, 5000, null, null]);
  assert.ok(r.conferencia.length === 2 && r.avisos.some((t) => /motoboy do Flex pago não entra/.test(t)) && r.avisos.some((t) => /^4 lançamento/.test(t)), 'o previsto do motoboy não é despesa a confirmar');

  /* ═══ C ═══ */
  const semIndice = (c) => assert.deepStrictEqual([c.ponto_equilibrio, c.indice_cobertura, c.margem_seguranca_pct], [null, null, null]);
  r = fechar(a, null, 1000000); assert.deepStrictEqual([r.confirmado.lucro_operacional, r.confirmado.lucro_liquido, r.confirmado.lucro_liquido_pct, r.confirmado.despesas], [null, null, null, 15000], 'sem a margem não há lucro; a despesa continua à vista'); semIndice(r.confirmado);
  for (const m of [0, -5000]) { r = fechar(a, m, 1000000); assert.strictEqual(r.confirmado.lucro_liquido, m + 2000 - 15000 - 7000, 'prejuízo aparece'); semIndice(r.confirmado); }
  for (const rec of [0, null]) { r = fechar(a, 100, rec); assert.strictEqual(r.confirmado.lucro_liquido_pct, null); semIndice(r.confirmado); }
  r = fechar(path.join(dir, 'vazio.json'), 200000, 1000000);
  assert.deepStrictEqual([r.confirmado.lucro_liquido, r.confirmado.ponto_equilibrio, r.confirmado.indice_cobertura, r.confirmado.margem_seguranca_pct], [200000, 0, null, 100]); assert.ok(/só a margem/.test(r.avisos[0]));

  /* ═══ D ═══ */
  const d = path.join(dir, 'loja'); fs.mkdirSync(d); assert.ok(DC.salvar(DC.arquivo(d), { revisao: 0, config: Object.assign(DC.padrao(), { regimes: config.regimes }) }, 'x').ok);
  const vendas = { ok: true, truncado: false, aliquotas_usadas: { [MES]: { valor: 10, fonte: 'painel' } }, canais: {}, totais: { faturamento: 1000, imposto: 100, custo: 300, frete: 50, margem: 400, pedidos: 3, fora_da_conta: { faturamento: 0, imposto: 0, custo: 0, frete: 0, pedidos: 0 }, financeiro: { linhas: 3, completo: true } } };
  const ml = { ok: true, categorias: { ads: 100 }, periodos_ok: { '2026-11-01': '2026-12-23T07:00:00Z', '2026-12-01': '2026-12-23T07:00:00Z' } };
  const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, readBody: async () => ({}), validarSessao: () => 'chefe', lerChaveAdmin: () => null, marca: { LOGO: '/l', PREFIXO: '/g', NOME: 'X' }, souAdmin: () => true, CACHE_DIR: d, ligado: true, semShopee: true,
    agora: () => T, chamar: async (m, u) => ({ status: 200, corpo: u.includes('historico') ? vendas : ml }) });
  const pede = async () => { const res = {}; await rota({ headers: {} }, res, new URL('http://x/g/dre-mes-ler?mes=' + MES), 'GET'); return res; };
  lancar(DL.arquivo(d), 'aluguel', 12000, 'confirmado');
  let x = await pede(); assert.deepStrictEqual([x.st, x.corpo.margem_contribuicao, x.corpo.resultado.confirmado.lucro_liquido, x.corpo.resultado.confirmado.ponto_equilibrio, x.corpo.fontes.lancamentos.estado], [200, 30000, 18000, 40000, 'ok']);
  fs.writeFileSync(DL.arquivo(d), '{');
  x = await pede(); assert.ok(x.st === 200 && x.corpo.resultado === null && x.corpo.fontes.lancamentos.estado === 'falhou' && /^Sem o lucro: falta ler os lançamentos/.test(x.corpo.avisos[0]), 'arquivo estragado não é mês sem despesa');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — da margem ao lucro líquido: confirmado e com o previsto separados, a guia e o já contado fora, e sem dado nunca vira zero');
})().catch((e) => { console.error(e); process.exit(1); });
