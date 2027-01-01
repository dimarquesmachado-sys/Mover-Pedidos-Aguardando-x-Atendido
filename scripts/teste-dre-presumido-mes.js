'use strict';
/* OS TRIBUTOS DO PRESUMIDO NO MÊS DO DRE (24/12/2026 — P3 de docs/NORTE-DRE-PRESUMIDO.md), com o código de produção.
   A: a provisão com os números do pedido do dono · B: a soma dos meses é a do trimestre, mesmo mudando percentual no meio · C: o que falta não vira zero
   D: os impostos da venda · E: a rota (dezembro Simples, janeiro Presumido) · F: a tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const PM = require('../lib/dre-presumido-mes'), P = require('../lib/dre-presumido'), DT = require('../lib/dre-tributos'), DC = require('../lib/dre-config');
const R = (x) => Math.round(x * 100);
const conf = (regimes) => Object.assign(DC.padrao(), { regimes: regimes || [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }] });
const C = conf(), ZERO = { revisao: 0, mudancas: [] };
const meses = (v, ano) => Object.fromEntries(v.map((x, i) => [(ano || 2027) + '-' + String(i + 1).padStart(2, '0'), x === null ? null : R(x)]));
const lucro = (mes, v, o) => { o = o || {}; const c = o.config || C, e = o.estado || ZERO; return PM.lucro({ mes, hoje: o.hoje || '2029-01-05', regimeDe: (m) => DC.regimeDoMes(c, m), tributosDe: (m, visto) => DT.doMes(c, e, m, visto), receitas: meses(v, +mes.slice(0, 4)) }); };
const muda = (tributo, de, campos, liga) => ({ tributo, de, campos: campos || {}, liga: liga === undefined ? null : liga, restaura: false });

(async () => {
  /* ═══ A ═══ (a partir do 2º trimestre, como no pedido) */
  const Q1 = [100, 100, 100];
  for (const m of ['2027-04', '2027-05', '2027-06']) { const r = lucro(m, Q1.concat([180000, 180000, 180000])); assert.strictEqual(r.irpj.mes + r.csll.mes, R(4104), m); }
  assert.deepStrictEqual(['2027-04', '2027-05', '2027-06'].map((m) => lucro(m, Q1.concat([540000, 0, 0])).irpj.mes), [R(8800), R(-2000), R(-320)], 'devolve o que provisionou a mais');
  { const r = lucro('2027-06', [1000000, 0, 0, 1500000, 0, 0]);
    assert.deepStrictEqual([r.sobra_anterior, r.limite, r.excedente, r.irpj.conta.total, r.csll.conta.total], [R(250000), R(1500000), 0, R(24000), R(16200)], 'a sobra do 1º trimestre cobre o 2º'); }
  { const r = lucro('2027-06', [1250000, 0, 0, 1500000, 0, 0]); assert.deepStrictEqual([r.excedente, r.irpj.conta.total, r.csll.conta.total, r.irpj.conta.adicional], [R(250000), R(25000), R(16740), R(6400)]); assert.ok(r.avisos.some((t) => /passou do limite/.test(t))); }
  { const v = [1250000, 0, 0, 1500000, 0, 0, 1000000, 0, 0, 1000000, 0, 0], r = lucro('2027-12', v, { hoje: '2028-01-03' });
    assert.deepStrictEqual(r.ajustes.map((x) => [x.trimestre, x.irpj, x.csll]), [[2, R(-1000), R(-540)]]); assert.ok(r.avisos.some((t) => /a favor de R\$ 1\.000,00 de IRPJ e R\$ 540,00/.test(t)));
    assert.deepStrictEqual(lucro('2027-12', v, { hoje: '2027-12-20' }).ajustes, [], 'com o ano aberto não se acerta'); }
  /* janeiro: R$ 60 mil em dez dias não dispara o adicional */
  { const r = lucro('2027-01', [60000], { hoje: '2027-01-11' }); assert.deepStrictEqual([r.irpj.mes, r.irpj.conta.adicional, r.csll.mes, r.estado, r.projecao], [R(720), 0, R(648), 'provisao', null]); }
  /* a CSLL do 1º trimestre com excedente: pela menor, e diz a diferença; sem excedente, nada pendente */
  { const r = lucro('2027-03', [1000000, 0, 500000]); assert.strictEqual(r.csll.conta.total, R((1250000 * 0.12 + 250000 * 0.132) * 0.09)); assert.strictEqual(r.csll.conta.em_revisao, R(250000 * 0.012 * 0.09)); assert.ok(r.avisos.some((t) => /pode ser até R\$ 270,00 maior/.test(t)));
    assert.ok(!lucro('2027-03', [100, 100, 100]).avisos.length); }
  /* o ritmo: avisa antes de passar, só depois de duas semanas e só no mês aberto */
  assert.ok(lucro('2027-01', [500000], { hoje: '2027-01-21' }).avisos.some((t) => /No ritmo de hoje.*R\$ 2\.250\.000,00/.test(t)));
  assert.ok(!lucro('2027-01', [500000], { hoje: '2027-01-14' }).avisos.length && !lucro('2027-01', [500000], { hoje: '2027-02-21' }).avisos.length);

  /* ═══ B ═══ */
  { const estado = { revisao: 3, mudancas: [muda('irpj', '2027-05', { percentual: 14, presuncao: 9 }), muda('csll', '2027-06', { percentual: 8 }), muda('faixa', '2027-05', { trimestre: R(300000) })] };
    let s = 7; const sorte = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
    for (let n = 0; n < 25; n++) { const v = Array.from({ length: 12 }, () => sorte(90000000) / 100);
      for (const [q, e] of [[1, ZERO], [2, estado], [3, ZERO], [4, ZERO]]) { const ms = [1, 2, 3].map((k) => '2027-' + String(q * 3 - 3 + k).padStart(2, '0')), rs = ms.map((m) => lucro(m, v, { estado: e }));
        for (const k of ['irpj', 'csll']) assert.strictEqual(rs.reduce((a, r) => a + r[k].mes, 0), rs[2][k].conta.total, 'os três meses são a conta do trimestre');
        if (e === ZERO) { const a = P.ano({ ano: 2027, trimestres: [1, 2, 3, 4].slice(0, q).map((i) => ({ receita: [1, 2, 3].reduce((x, k) => x + R(v[i * 3 - 4 + k]), 0) })) }).trimestres[q - 1]; assert.deepStrictEqual([rs[2].irpj.conta.total, rs[2].csll.conta.total, rs[2].excedente], [a.irpj.total, a.csll.total, a.excedente], 'e a de lib/dre-presumido'); } } }
    const m = ['2027-04', '2027-05'].map((x) => lucro(x, Q1.concat([100000, 100000]), { estado })); assert.deepStrictEqual([m[0].irpj.mes, m[1].irpj.antes, m[1].irpj.conta.aliquota], [R(1200), R(1200), 140000], 'o mês que já passou não muda'); }

  /* o acréscimo editado pra depois não mexe no mês de antes; a troca que a LEI marcou pra março continua à vista em janeiro (Codex #1653) */
  { const e = { revisao: 1, mudancas: [muda('irpj', '2027-02', { acrescimo: 0 })] }, v = [1500000, 0, 0], jan = lucro('2027-01', v, { estado: e }), fev = lucro('2027-02', v, { estado: e });
    assert.deepStrictEqual([jan.irpj.mes, fev.irpj.antes, jan.irpj.mes], [lucro('2027-01', v).irpj.mes, jan.irpj.mes, R(29000)]); assert.ok(jan.csll.conta.em_revisao > 0 && fev.avisos.some((t) => /^O IRPJ deste trimestre pode/.test(t))); }

  /* editar SÓ o percentual em janeiro não esconde a troca do acréscimo que a lei faz em março */
  { const e = { revisao: 1, mudancas: [muda('csll', '2027-01', { percentual: 10 })] }, r = lucro('2027-01', [1500000], { estado: e }); assert.deepStrictEqual([r.csll.conta.aliquota, r.csll.conta.em_revisao], [100000, R(250000 * 0.012 * 0.1)]); }
  assert.strictEqual(lucro('2027-04', [null, null, null, 1500000]).ok, false);
  assert.strictEqual(lucro('2027-05', [null, null, null, 1500000, -500000]).ok, false, 'maio depende de abril, que depende da sobra que não li');

  /* ═══ C ═══ */
  const nao = (r, re) => assert.ok(r.ok === false && re.test(r.motivo), JSON.stringify(r).slice(0, 200));
  nao(lucro('2027-02', [100, null]), /vendas de 02\/2027/); nao(lucro('2027-02', [null, 100]), /vendas de 01\/2027/);
  nao(lucro('2027-06', [null, 0, 0, 1500000, 0, 0]), /quanto sobrou/);
  nao(lucro('2027-05', [null, 0, 0, 1500000, -500000]), /quanto sobrou/);   /* o mês anterior é que passava do limite */
  assert.ok(lucro('2027-06', [null, 0, 0, 100000, 0, 0]).ok, 'dentro do limite, a sobra que não se conhece não muda nada');
  nao(lucro('2027-05', [1, 1, 1, 1, 1], { config: conf([{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-04' }]) }), /01\/2027 o regime não era/);
  assert.deepStrictEqual([lucro('2027-02', [-50, 20]).irpj.mes, lucro('2027-01', [0]).csll.mes], [0, 0], 'só devolução: não há imposto negativo');
  { const r = lucro('2027-06', Q1.concat([9e6, 0, 0]), { estado: { revisao: 2, mudancas: [muda('faixa', '2027-01', {}, false), muda('csll', '2027-01', {}, false)] } }); assert.deepStrictEqual([r.excedente, r.faixa, r.csll.conta.total, r.irpj.conta.base], [0, false, 0, R(720000)], 'a faixa e a CSLL desligadas pelo dono'); }
  assert.deepStrictEqual(PM.trimestresAte('2027-05'), [{ de: '2027-01', ate: '2027-03' }, { de: '2027-04', ate: '2027-05' }]);

  /* ═══ D ═══ */
  const venda = (mes, muds) => PM.venda({ tributos: DT.doMes(C, { revisao: 0, mudancas: muds || [] }, mes), receita: R(1000) });
  { const j = venda('2027-01'), m = venda('2027-03');
    assert.deepStrictEqual([j.total, j.faltam], [null, ['PIS', 'Cofins', 'ICMS próprio', 'ICMS DIFAL de vendas', 'FCP', 'ICMS-ST', 'IPI nas saídas']]); assert.deepStrictEqual(j.itens.slice(0, 2).map((x) => [x.centavos, x.no_maximo]), [[null, 650], [null, 3000]]);
    assert.deepStrictEqual([m.total, m.faltam], [null, ['CBS', 'IBS', 'ICMS próprio', 'ICMS DIFAL de vendas', 'FCP', 'ICMS-ST']], 'em março o PIS e a Cofins acabam; a importação nunca entra na venda');
    const fora = ['difal', 'fcp', 'icms-st', 'ipi'].map((t) => muda(t, '2027-01', {}, false)); assert.strictEqual(venda('2027-01', fora).total, null, 'sem o ICMS não há base');
    const t = venda('2027-01', fora.concat(muda('icms', '2027-01', {}, false))); assert.deepStrictEqual([t.total, t.itens.map((x) => x.centavos)], [3650, [650, 3000]]); }

  /* ═══ E ═══ */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dre-pm-')), pedidos = []; let ruim = null, semDias = false, corta = null, torto = null, agora = '2027-03-10T15:00:00Z', vendeu = { '2027-01-05': 100000, '2027-01-31': 80000, '2027-02-10': 180000, '2027-03-02': 50000, '2026-12-10': 1000 };
  assert.ok(DC.salvar(DC.arquivo(dir), { revisao: 0, config: C }, 'chefe').ok);
  const chamar = async (m, u) => { pedidos.push(u); const q = new URL('http://x' + u).searchParams, de = q.get('de'), ate = q.get('ate'), dias = {}; let f = 0;
    if (ruim && ruim(u)) return { status: 500, corpo: { erro: 'caiu' } };
    for (const [d, v] of Object.entries(vendeu)) if (de <= d && d <= ate) { dias[d] = { fat: v, pedidos: 1 }; f += v; }
    if (u.includes('historico')) return { status: 200, corpo: { ok: true, truncado: corta === de.slice(0, 7), dias: semDias ? {} : dias, aliquotas_usadas: { [de.slice(0, 7)]: { valor: 10 } }, totais: { faturamento: torto === de.slice(0, 7) ? 'x' : f, imposto: f * 0.1, custo: f * 0.3, frete: f * 0.05, margem: f * 0.4, pedidos: f ? 3 : 0, fora_da_conta: { faturamento: 0, imposto: 0, custo: 0, frete: 0, pedidos: 0 }, financeiro: { linhas: 1, completo: true } } } };
    if (u.includes('ml-billing')) { const b = '2027-04-30T07:00:00Z', p = {}; for (let n = 1; n <= 9; n++) p['2027-0' + n + '-01'] = b; p['2026-12-01'] = b; return { status: 200, corpo: { ok: true, categorias: { ads: 100 }, periodos_ok: p } }; }
    if (u.includes('tiktok-custo')) return { status: 200, corpo: { ok: true, custo_total: 0 } };
    return { status: 404, corpo: null }; };
  const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, readBody: async () => ({}), validarSessao: () => 'chefe', lerChaveAdmin: () => null, marca: { LOGO: '/l', PREFIXO: '/g', NOME: 'X' }, souAdmin: () => true, CACHE_DIR: dir, ligado: true, semShopee: true, agora: () => Date.parse(agora), chamar });
  const pede = async (m) => { pedidos.length = 0; const res = {}; await rota({ headers: {} }, res, new URL('http://x/g/dre-mes-ler?mes=' + m), 'GET'); assert.strictEqual(res.st, 200, JSON.stringify(res.corpo)); return res.corpo; };
  let d = await pede('2026-12');
  assert.ok(d.presumido === undefined && d.margem_antes_impostos === undefined && !('sobre_o_lucro' in d.resultado) && d.imposto.estado === 'estimado' && d.margem_contribuicao === R(400 - 100) && pedidos.length === 4, 'dezembro continua no Simples, sem leitura a mais');
  d = await pede('2027-02');
  assert.deepStrictEqual(pedidos.filter((u) => u.includes('historico')).map((u) => u.split('?')[1]).sort(), ['de=2027-01-01&ate=2027-01-31&so_leitura=1&devolvidas=dentro', 'de=2027-02-01&ate=2027-02-28&so_leitura=1&devolvidas=dentro'], 'uma leitura por mês, e a deste mês é a mesma da receita bruta');
  assert.deepStrictEqual([d.margem_contribuicao, d.margem_pedidos, d.margem_dashboard, d.imposto, d.margem_antes_impostos], [null, null, null, null, R(180000 * 0.5 - 100)], 'sem o ICMS a margem não tem número; a parte de antes dos impostos, sim');
  assert.ok(/falta o imposto \(PIS, Cofins, ICMS/.test(d.avisos.join()) && d.avisos.some((t) => /O dashboard desconta, de cada venda, o imposto do Lucro Presumido pelo estado/.test(t)));
  assert.deepStrictEqual([d.presumido.lucro.irpj.mes + d.presumido.lucro.csll.mes, d.resultado.sobre_o_lucro, d.resultado.confirmado.lucro_liquido], [R(4104), { irpj: R(2160), csll: R(1944) }, null]);
  assert.strictEqual(d.linhas.find((l) => l.id === 'tarifas').centavos, R(180000 * 0.15), 'a tarifa não absorve o imposto');
  /* com o que falta desligado pelo dono, fecha até o fim */
  let rev = 0; for (const t of ['icms', 'difal', 'fcp', 'icms-st', 'ipi']) assert.ok(DT.gravar(DT.arquivo(dir), C, { revisao: rev++, acao: 'mudar', tributo: t, de: '2027-01', liga: false, motivo: 'teste' }, 'chefe').ok);
  d = await pede('2027-02');
  const imp = R(180000 * 0.0365), mar = R(180000 * 0.5) - imp - R(100);
  assert.deepStrictEqual([d.margem_contribuicao, d.linhas.reduce((s, l) => s + l.sinal * l.centavos, 0), d.resultado.confirmado.lucro_liquido, d.margem_dashboard], [mar, mar, mar - R(4104), R(180000 * 0.4 - 100)], 'troca a alíquota do Simples pelos impostos do Presumido, e o lucro desconta o IRPJ e a CSLL');
  /* a consulta não consegue dar uma receita pro DRE e outra pro IRPJ (auditoria 25/12, item 02): mesmo com os dias vazios, a base é a da receita bruta */
  semDias = true; d = await pede('2027-02'); semDias = false; assert.deepStrictEqual([d.presumido.lucro.meses.map((x) => x.receita), d.linhas.find((l) => l.id === 'receita_bruta').centavos, d.presumido.lucro.irpj.mes], [[R(180000), R(180000)], R(180000), R(2160)]); assert.ok(!/Nenhuma venda/.test(d.avisos.join()));
  torto = '2027-01'; d = await pede('2027-02'); torto = null; assert.ok(!d.presumido.lucro.ok && /não li as vendas de 01\/2027/.test(d.presumido.lucro.motivo), 'o total que não é número não vira zero');
  corta = '2027-01'; d = await pede('2027-02'); corta = null; assert.ok(!d.presumido.lucro.ok && /não li as vendas de 01\/2027/.test(d.presumido.lucro.motivo) && d.resultado.confirmado.lucro_liquido === null, 'o mês cortado não vira parte da conta');
  { const v = vendeu; vendeu = { '2027-02-10': 180000 }; d = await pede('2027-02'); vendeu = v; assert.ok(d.presumido.lucro.ok && d.presumido.lucro.receita === R(180000) && d.avisos.some((a) => /Nenhuma venda no histórico em 01\/2027: entrou como zero/.test(a)), 'o mês sem venda é zero, e é dito'); }
  ruim = (u) => u.includes('de=2027-01-01'); d = await pede('2027-02'); assert.ok(d.presumido.lucro.ok === false && d.resultado.sobre_o_lucro === null && d.resultado.confirmado.lucro_liquido === null && d.resultado.confirmado.lucro_operacional === mar && /^Sem o IRPJ e a CSLL: não li as vendas/.test(d.avisos[0]), 'a leitura do ano caiu: sem lucro líquido, com a margem'); ruim = null;
  fs.writeFileSync(DT.arquivo(dir), '{'); d = await pede('2027-01'); assert.ok(d.margem_contribuicao === null && d.presumido.venda === null && d.resultado.sobre_o_lucro === null && /não li os tributos/.test(d.avisos.join()), 'tributos estragados não viram o padrão'); fs.unlinkSync(DT.arquivo(dir));

  /* ═══ F ═══ */
  const html = require('../lib/checkout/painel/dre').renderizar({ LOGO: '/l', PREFIXO: '/g', NOME: 'G' }), js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')), els = {};
  const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', setAttribute() {}, append() {}, after() {} });
  const tela = new Function('document', 'window', 'location', 'history', 'fetch', js + '\nreturn { desenharAno, linhasDoMes, linhasDaConta, tocou, noOutro };')({ getElementById: el, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] }, {}, { search: '', pathname: '/g/dre' }, { replaceState() {} },
    async (u) => ({ ok: true, status: 200, json: async () => (/config/.test(u) ? { ok: true, config: C } : /lancamentos/.test(u) ? { ok: true, mes: '2027-02', lancamentos: [] } : pede(u.split('=')[1])) }));
  for (const mes of ['2027-01', '2027-02', '2027-03']) { rev = 0; d = await pede(mes); assert.ok(tela.linhasDoMes(d, 'confirmado').filter((l) => l.id === 'irpj' || l.id === 'csll').every((l) => l.v !== null && / \(provisão\)/.test(l.nome)) && tela.linhasDaConta(d, 'venda').every((l) => l.v === (/^(IPI nas|Imposto Sel)/.test(l.nome) && mes === '2027-03' ? '—' : null) && l.nota)); }
  for (const t of ['icms', 'difal', 'fcp', 'icms-st', 'ipi']) DT.gravar(DT.arquivo(dir), C, { revisao: rev++, acao: 'mudar', tributo: t, de: '2027-01', liga: false, motivo: 'teste' }, 'chefe');
  d = await pede('2027-02'); { let s = 0; const l = tela.linhasDoMes(d, 'confirmado'); for (const x of l) if (x.total) assert.strictEqual(x.v, s, x.nome); else s += x.v; assert.ok(l.some((x) => x.nome === 'Lucro antes do IRPJ e da CSLL')); }
  { const l = tela.linhasDaConta(d, 'irpj'); assert.deepStrictEqual(l.map((x) => [x.nome, x.v]).filter((x) => /Receita|Total|contado|Deste/.test(x[0])), [['Receita do 1º trimestre até aqui', '360.000,00'], ['Total do trimestre até aqui', '4.320,00'], ['Já contado nos meses anteriores', '2.160,00'], ['Deste mês', '2.160,00']]); }
  { const semLucro = JSON.parse(JSON.stringify(d)); for (const k of ['confirmado', 'com_previsto']) semLucro.resultado[k].lucro_liquido = null;
    tela.desenharAno([['2027-02', semLucro]], null); assert.ok(!/Soma<\/span>/.test(els['vista-ano'].innerHTML), 'mês sem lucro não entra na soma como zero'); tela.desenharAno([['2027-02', d], ['2027-01', semLucro]], null); assert.ok(/Somados: 1 mês/.test(els['vista-ano'].innerHTML)); }
  for (let i = 0; i < 60; i++) await new Promise((k) => setImmediate(k));
  assert.ok(/IRPJ \(provisão\)/.test(els.cascata.innerHTML) && /data-tipo="conta" data-id="venda"/.test(els.cascata.innerHTML));
  tela.tocou({ dataset: { tipo: 'conta', id: 'csll' } }); for (let i = 0; i < 6; i++) await new Promise((k) => setImmediate(k));
  assert.ok(/A conta da CSLL/.test(els.lado.innerHTML) && /3\.888,00/.test(els.lado.innerHTML) && els.lado.hidden === false);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — o Presumido no mês: a provisão soma o trimestre ao centavo, IRPJ e CSLL depois da margem, e o imposto que falta não vira zero');
})().catch((e) => { console.error(e); process.exit(1); });
