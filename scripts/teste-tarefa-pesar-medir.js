'use strict';
/* 30/12 — ⚖️ A TAREFA DE PESAR E MEDIR. O dono, de 3 luminárias contadas antes de a tela obrigar: "Tem q dar um jeito de obrigar o estoquista informar ... como q passou sem isso?". O contado que
   não tem peso ou medida no Bling (perguntado agora há pouco) nem no WMS vira tarefa 🟡 pro estoquista, e só some quando ele informa (ou quando o Bling ganha). Com as peças de produção:
   a contagem, a tabela, o relógio que pergunta ao Bling, a lista de tarefas. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const CT = require('../lib/checkout/completar-tabela-wms'), GE = require('../lib/galpao-estoque'), PPM = require('../lib/produto-peso-medida'), VOL = require('../lib/produto-volumes'), R = require('../lib/checkout/rotas-galpao-tarefas');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pesar-')); process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } });
const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {};
let hora = Date.parse('2026-12-30T12:00:00Z'); const agora = () => hora;
const E = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), DEF = 'D-01-01-01', b = { produtos: {}, mudo: false };
const poe = (id, sku, kg, m, ...ends) => { b.produtos[id] = { id, codigo: sku, nome: sku, formato: 'S', pesoBruto: kg, pesoLiquido: kg, dimensoes: { largura: m, altura: m, profundidade: m, unidadeMedida: 1 }, fornecedor: { precoCusto: 1 } }; for (const e of ends) assert.ok(E.definir({ endereco: e, sku, qtd: 2, master: false, quem: 'x', agora: hora, produto: { id } }).ok); };
CT.registrar('good', { CACHE_DIR: dir, agora, dorme: async () => {}, blingGet: async (u) => { const p = b.produtos[u.split('/').pop()]; return b.mudo ? { ok: false, status: 500 } : p ? { ok: true, data: { data: JSON.parse(JSON.stringify(p)) } } : { ok: false, status: 404 }; } });
const h = R.criar({ prefixo: '/emp', json: (res, st, c) => { res.c = c; }, readBody: async () => ({}), validarSessao: () => ({ nome: 'ana' }), souAdmin: () => false, CACHE_DIR: dir, agora, ehDefeito: (e) => e === DEF });
const lista = async () => { const res = {}; await h({ headers: { cookie: 'u=ana' } }, res, new URL('http://x/emp/galpao-tarefas'), 'GET'); return res.c; };
const pesar = async () => (await lista()).tarefas.filter((t) => t.tipo === 'pesar').map((t) => t.titulo).sort();

(async () => {
  poe(1, 'KJDD-gold', 0, 0, DEF, 'J-07-03-02', 'J-07-03-01'); poe(2, 'SO-PESO', 0, 5, 'A-01-01-01'); poe(3, 'SO-MEDIDA', 1, 0, 'A-01-01-02'); poe(4, 'TEM', 1, 5, 'A-01-01-01'); poe(5, 'SO-DEFEITO', 0, 0, DEF); poe(6, 'GH1T', 0, 0, 'A-02-01-01'); poe(7, 'SUMIU', 0, 0, 'A-02-01-02'); delete b.produtos[7];
  assert.ok(VOL.marcar(dir, 'GH1T', 2, 'x', hora).ok); assert.ok(E.definir({ endereco: 'A-02-01-01', sku: 'SEMID', qtd: 1, quem: 'x', agora: hora }).ok);
  /* 1. antes de perguntar ao Bling não se sabe: ninguém é cobrado (foi o erro de 30/12: o Bling tinha, o WMS é que não sabia) */
  assert.deepStrictEqual(await pesar(), []); b.mudo = true; await CT.tocar('good'); assert.deepStrictEqual(await pesar(), []);
  /* 2. o Bling respondeu que não tem: vira tarefa, uma por produto, fora a área de defeito, os volumes e quem tem */
  b.mudo = false; hora += 60000; await CT.tocar('good');
  assert.deepStrictEqual(await pesar(), ['Medir SO-MEDIDA em A-01-01-02', 'Pesar SO-PESO em A-01-01-01', 'Pesar e medir KJDD-gold em J-07-03-01'], 'o SUMIU (404) não tem resposta de campo nenhum');
  /* (Codex #2540) a resposta pela metade não diz que falta o resto; a tela do bipe pede exatamente o que a tarefa pede */
  poe(8, 'METADE', 1, 0, 'A-02-01-02'); const inteiro = b.produtos[8]; b.produtos[8] = Object.assign({}, inteiro); delete b.produtos[8].dimensoes; hora += 60000; await CT.tocar('good'); assert.ok(!(await pesar()).some((x) => /METADE/.test(x))); assert.strictEqual(PPM.falta(dir, b.produtos[8]), null);
  b.produtos[8] = Object.assign({}, inteiro, { dimensoes: { largura: 2, altura: 2, profundidade: 2, unidadeMedida: 0 } }); hora += 3700000; await CT.tocar('good'); assert.ok((await pesar()).includes('Medir METADE em A-02-01-02')); assert.deepStrictEqual(PPM.falta(dir, b.produtos[8]), ['medida'], 'em metros: a tarefa e a tela pedem');
  const l = await lista(), t = l.tarefas.find((x) => x.sku === 'KJDD-gold');
  assert.deepStrictEqual([t.id, t.prioridade, t.link, /pese e meça 1 peça embalada e preencha no quadro/.test(t.detalhe), !!t.criada_em, l.avisos], ['sis:pm:J-07-03-01|KJDD-gold', 'amarela', '/emp/localizacao?pos=J-07-03-01', true, true, []]);
  /* o peso que a madrugada leu depois também vale */
  { const GP = require('../lib/galpao-pesos'), f = path.join(dir, GP.ARQUIVO), pz = (em) => fs.writeFileSync(f, JSON.stringify({ skus: { 'KJDD-GOLD': { id: '1', bruto: 3, liquido: null, em: new Date(em).toISOString() } } })); pz(hora + 1000); assert.ok((await pesar()).includes('Medir KJDD-gold em J-07-03-01')); fs.unlinkSync(f); assert.ok((await pesar()).includes('Pesar e medir KJDD-gold em J-07-03-01')); }
  /* (Codex #2540) a medida grande demais pro volume (mais de 3 m³) existe: a tela não pede, a tarefa também não */
  poe(9, 'GRANDE', 1, 200, 'A-02-01-02'); hora += 60000; await CT.tocar('good'); assert.strictEqual(require('../lib/galpao-catalogo').porId(dir).porId['9'].m3, null); assert.deepStrictEqual([PPM.falta(dir, b.produtos[9]), (await pesar()).some((x) => /GRANDE/.test(x))], [[], false]);
  /* 3. informou tudo: some; informou só o peso: fica o que falta */
  assert.ok(PPM.definir(dir, 'KJDD-gold', { id: 1, kg: 2, medida: { l: 30, a: 20, p: 25 } }, 'ana', hora).ok); assert.ok(!(await pesar()).some((x) => /KJDD/.test(x)));
  b.produtos[7] = Object.assign({}, b.produtos[1], { id: 7, codigo: 'SUMIU' }); hora += 3700000; await CT.tocar('good'); assert.ok((await pesar()).includes('Pesar e medir SUMIU em A-02-01-02'));
  assert.ok(PPM.definir(dir, 'SUMIU', { id: 7, kg: 2 }, 'ana', hora).ok); assert.ok((await pesar()).includes('Medir SUMIU em A-02-01-02'));
  /* (30/12, "AONDE ELE INFORMA A MEDIDA?") o produto da posição aberta diz o que falta dele, com o que o Bling tem do outro */
  { const f = CT.faltaDe(dir, agora()), de = (id, sku) => f.de({ id, sku }); assert.deepStrictEqual([de(3, 'SO-MEDIDA'), de(4, 'TEM'), de(6, 'GH1T'), de(null, 'SEMID'), de(777, 'NUNCA-LIDO')], [{ falta: ['medida'], bling: { kg: 1 } }, ...Array(4).fill({ falta: [], bling: null })]); }
  /* 4. preencheram no Bling: a pergunta da hora seguinte tira a tarefa */
  b.produtos[2].pesoBruto = 1; hora += 3700000; await CT.tocar('good'); assert.ok(!(await pesar()).some((x) => /SO-PESO/.test(x)));
  /* 5. o Bling fora do ar por mais de um dia: não se sabe mais, ninguém é cobrado; o arquivo que não lê vira aviso, nunca "nenhuma" */
  hora += 25 * 3600000; assert.deepStrictEqual(await pesar(), []); hora -= 25 * 3600000;
  for (const n of ['produto-peso-medida.json', 'produto-volumes.json']) { const f = path.join(dir, n), x = fs.readFileSync(f); fs.writeFileSync(f, '{'); const r = await lista(); assert.deepStrictEqual([r.tarefas.filter((y) => y.tipo === 'pesar').length, r.avisos.filter((a) => /pesar e medir não carregaram/.test(a)).length], [0, 1]); fs.writeFileSync(f, x); }
  assert.ok(E.definir({ endereco: 'A-01-01-02', sku: 'SO-MEDIDA', qtd: 0, quem: 'x', agora: hora }).ok); assert.ok(!(await pesar()).some((x) => /SO-MEDIDA/.test(x)), 'não está mais no galpão');
  console.log = log; console.log('ok — o contado sem peso ou medida no Bling e no WMS vira tarefa do estoquista, e só some com o dado informado');
})().catch((e) => { console.log = log; console.warn = warn; console.error(e); process.exit(1); });
