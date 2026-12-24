'use strict';
/* 24/12/2026 — A NOTA DO PEDIDO É A QUE O BLING LIGA A ELE, nunca a de número próximo.
   O caso: uma venda Flex da Girassol (22/10) foi separada e despachada SEM nota. Quando o Bling não tinha nota ligada, o checkout ficava
   com a nota de número interno mais próximo — que pode ser a de outro cliente — e o card mostrava "🧾 ✓" com a DANFE do outro.
   A. nfVinculadaAoPedido (o nf.js de produção das três empresas): { nf } · { semNF } só com o Bling respondendo tudo · { falhou }.
   B. o ciclo de produção (AMB), Bling falso: o pedido sem nota não herda a nota vizinha; o que tem, casa pela que o pedido cita.
   C. os palpites que já estavam guardados: confirma, troca, tira, ou espera a próxima (lib/checkout/nf-conferir-palpite). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vigia = setTimeout(() => { console.error('FALHOU: o teste travou — 90s'); process.exit(1); }, 90000);
const raiz = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-palpite-'));
for (const e of ['AMBBKP', 'GOODBKP', 'GIRABKP']) { process.env[e + '_CACHE_DIR'] = path.join(dir, e); process.env[e + '_ARQUIVO_DIR'] = path.join(dir, e, 'arq'); process.env[e + '_PAUSA_MS'] = '1'; process.env[e + '_SYNC_ON'] = '0'; }

let rotas = {};   /* caminho → dado | { status } | Error */
const chamadas = [];
const resp = (status, data) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => (status < 400 ? { data } : { error: {} }), text: async () => JSON.stringify({ data }) });
const fake = async (url) => {
  const u = String(url), c = u.replace(/^https?:\/\/[^/]+(\/Api\/v3)?/i, ''); chamadas.push(c);
  const chave = Object.keys(rotas).find((k) => c === k) || Object.keys(rotas).find((k) => k.endsWith('*') && c.startsWith(k.slice(0, -1)));
  if (!chave) return resp(200, []);
  const v = rotas[chave];
  if (v instanceof Error) throw v;
  return v && v.status ? resp(v.status) : resp(200, v);
};
const nfm = require.resolve('node-fetch', { paths: [raiz] }); require.cache[nfm] = { id: nfm, filename: nfm, loaded: true, exports: fake }; global.fetch = fake;
for (const m of ['../ambtotal/tokenManager', '../good/tokenManager', '../girassol/tokenManager']) { let r = null; try { r = require.resolve(m); } catch (e) { continue; } require.cache[r] = { id: r, filename: r, loaded: true, exports: { garantirToken: async () => 'tok', renovarToken: async () => 'tok' } }; }

const NF = (id, numero, mais) => Object.assign({ id, numero: String(numero), serie: '1', situacao: 5, dataEmissao: '2026-12-24 10:00:00' }, mais);
const PED = (id, mais) => Object.assign({ id, numero: String(id), numeroLoja: 'L' + id, situacao: { id: 9 }, loja: { id: 1 }, itens: [], transporte: {}, contato: { nome: 'Cliente de teste' } }, mais);
const P = '/pedidos/vendas/';

(async () => {
  const _log = console.log; const logs = [];
  try {
    /* ── A ── */
    for (const pasta of ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline']) {
      const N = require(path.join(raiz, pasta, 'nf.js'));
      const ver = async (r) => { rotas = r; chamadas.length = 0; const v = await N.nfVinculadaAoPedido(100); const d = await N.nfDoPedido(100); assert.strictEqual(d && d.id, (v.nf || {}).id || (d && d.id), pasta); assert.strictEqual(!!d, !!v.nf, pasta + ': nfDoPedido não acompanha o vínculo'); return v; };
      const vizinha = { '/nfe?*': [NF(101, 9001)] };   /* a nota de OUTRO pedido, com número interno logo acima do 100 */
      let v = await ver(Object.assign({ [P + '100/nfe']: { status: 404 }, [P + '100']: PED(100) }, vizinha));
      assert.deepStrictEqual(v, { semNF: true }, pasta + ': pedido sem nota ligada tinha que dar semNF: ' + JSON.stringify(v));
      assert.ok(!chamadas.some((c) => c.startsWith('/nfe?')), pasta + ': voltou a varrer as notas atrás de um palpite');
      v = await ver({ [P + '100/nfe']: [NF(500, 9100)] });
      assert.ok(v.nf && v.nf.id === 500 && v.nf._criterio === 'direto', pasta + ': o endpoint direto');
      v = await ver({ [P + '100/nfe']: { status: 404 }, [P + '100']: PED(100, { notaFiscal: { id: 501 } }), '/nfe/501': NF(501, 9101) });
      assert.ok(v.nf && v.nf.id === 501 && v.nf.numero === '9101' && v.nf._criterio === 'direto', pasta + ': o vínculo no detalhe');
      v = await ver({ [P + '100/nfe']: { status: 404 }, [P + '100']: PED(100, { notaFiscal: 502 }), '/nfe/502': NF(502, 9102) });
      assert.ok(v.nf && v.nf.id === 502, pasta + ': notaFiscal que vem direto como número');
      v = await ver({ [P + '100/nfe']: { status: 404 }, [P + '100']: PED(100, { notaFiscal: { id: 0 } }) });
      assert.deepStrictEqual(v, { semNF: true }, pasta + ': notaFiscal { id: 0 } é sem nota');
      /* "não sei" não é "não tem" */
      for (const [nome, r] of [['o direto falhou', { [P + '100/nfe']: { status: 400 }, [P + '100']: PED(100) }], ['o detalhe falhou', { [P + '100/nfe']: { status: 404 }, [P + '100']: { status: 400 } }],
        ['a nota ligada não leu', { [P + '100/nfe']: { status: 404 }, [P + '100']: PED(100, { notaFiscal: { id: 503 } }), '/nfe/503': { status: 400 } }], ['veio outro pedido', { [P + '100/nfe']: { status: 404 }, [P + '100']: PED(777) }],
        ['detalhe vazio', { [P + '100/nfe']: { status: 404 } }]]) {
        v = await ver(r); assert.deepStrictEqual(v, { falhou: true }, pasta + ': ' + nome + ' tinha que dar falhou, deu ' + JSON.stringify(v));
      }
    }

    /* ── B ── */
    const base = require('../amb-checkout-offline/base'), C = require('../amb-checkout-offline/ciclo.js');
    const cache = path.join(dir, 'AMBBKP'); fs.mkdirSync(cache, { recursive: true });
    const lerJ = (f) => JSON.parse(fs.readFileSync(path.join(cache, f), 'utf8'));
    console.log = (...a) => logs.push(a.join(' '));
    rotas = { '/pedidos/vendas?*': [PED(200), PED(210), PED(220), PED(230)], '/nfe?*': [NF(201, 8001), NF(211, 8002), NF(221, 8003), NF(231, 8004, { numeroPedidoLoja: 'L230' })],
      [P + '200/nfe']: { status: 404 }, [P + '200']: PED(200),                                     /* sem nota: a 201 é de outro */
      [P + '210']: PED(210, { notaFiscal: { id: 211 } }),                                          /* a de número próximo É a dele */
      [P + '220/nfe']: { status: 404 }, [P + '220']: PED(220, { notaFiscal: { id: 299 } }), '/nfe/299': NF(299, 8099),   /* cita outra: vale a citada */
      [P + '230']: PED(230) };                                                                     /* casada pelo número da venda na loja */
    await C.rodarCiclo('t1');
    console.log = _log;
    const s = (id) => lerJ(id + '/pedido.json'), man = lerJ('manifest.json');
    assert.ok(s(200).tem_nf === false && s(200).nf === null && man[200].tem_nf === false && man[200].nf_numero === null, 'o pedido SEM nota herdou a do vizinho: ' + JSON.stringify([s(200).nf, man[200].nf_numero]));
    assert.ok(s(210).tem_nf === true && s(210).nf.id === 211 && s(210).nf._criterio === 'direto' && man[210].nf_numero === '8002', 'a nota que o pedido cita tinha que valer: ' + JSON.stringify(s(210).nf));
    assert.ok(s(220).nf && s(220).nf.id === 299 && man[220].nf_numero === '8099', 'o pedido que cita OUTRA nota tem que ficar com a citada: ' + JSON.stringify(s(220).nf));
    assert.ok(s(230).nf && s(230).nf.id === 231 && s(230).nf._criterio === 'exato', 'o casamento pelo número da venda continua: ' + JSON.stringify(s(230).nf));
    assert.ok(!chamadas.some((c) => c === P + '210/nfe'), 'a nota confirmada pelo detalhe não gasta outra consulta');

    /* ── C ── os palpites guardados, no ciclo de verdade: pedidos já com etiqueta (não são baixados de novo) */
    const guardar = (id, snap, mais) => { const d = path.join(cache, String(id)); fs.mkdirSync(d, { recursive: true }); const nf = { id: id + 1, numero: 'N' + (id + 1), _criterio: 'faixa' };
      fs.writeFileSync(path.join(d, 'pedido.json'), JSON.stringify(Object.assign({ bling_id: id, numero: String(id), itens: [], marketplace: 'ml', tem_etiqueta: true, tem_nf: true, tem_danfe: true, nf, cacheado_em: new Date().toISOString() }, snap)));
      for (const f of ['danfe.pdf', 'nf-simp.json']) fs.writeFileSync(path.join(d, f), f === 'danfe.pdf' ? '%PDF velho' : '{"velha":true}');
      return Object.assign({ numero: String(id), tem_etiqueta: true, tem_nf: true, tem_danfe: true, nf_numero: 'N' + (id + 1), schema: base.SCHEMA, cacheado_em: new Date().toISOString() }, mais); };
    const m2 = { 300: guardar(300), 310: guardar(310), 320: guardar(320), 330: guardar(330), 340: guardar(340, { nf_anexada: true }, { nf_anexada: true }) };
    fs.writeFileSync(path.join(cache, 'manifest.json'), JSON.stringify(m2));
    const lista = [300, 310, 320, 330, 340].map((i) => PED(i));
    rotas = { '/pedidos/vendas?*': lista, [P + '300/nfe']: { status: 404 }, [P + '300']: PED(300), [P + '310/nfe']: [NF(311, 'N311')], [P + '320/nfe']: [NF(399, 'N399')],
      [P + '330/nfe']: { status: 400 }, [P + '330']: { status: 400 }, [P + '340/nfe']: { status: 404 }, [P + '340']: PED(340) };
    chamadas.length = 0; console.log = (...a) => logs.push(a.join(' '));
    await C.rodarCiclo('t2');
    console.log = _log;
    const man2 = lerJ('manifest.json'), tem = (id, f) => { try { return /velh/.test(fs.readFileSync(path.join(cache, String(id), f), 'utf8')); } catch (e) { return false; } };
    assert.ok(s(300).nf === null && s(300).tem_nf === false && man2[300].tem_nf === false && man2[300].nf_numero === null && !tem(300, 'danfe.pdf') && !tem(300, 'nf-simp.json'), 'o palpite sem nota no Bling tinha que sair, com a DANFE do outro: ' + JSON.stringify([s(300), man2[300]]));
    assert.ok(s(310).nf.id === 311 && s(310).nf._criterio === 'direto' && tem(310, 'danfe.pdf') && man2[310].tem_nf === true, 'o palpite certo é confirmado e mantém a DANFE: ' + JSON.stringify(s(310).nf));
    assert.ok(s(320).nf.id === 399 && man2[320].nf_numero === 'N399' && man2[320].tem_nf === true && !tem(320, 'danfe.pdf') && !tem(320, 'nf-simp.json'), 'o palpite errado é trocado pela nota certa: ' + JSON.stringify([s(320).nf, man2[320].nf_numero]));
    assert.ok(s(330).nf.id === 331 && s(330).nf._criterio === 'faixa' && s(330).tem_nf === true && tem(330, 'danfe.pdf'), 'sem resposta do Bling, nada muda: ' + JSON.stringify(s(330).nf));
    assert.ok(s(340).nf.id === 341 && s(340).tem_nf === true && tem(340, 'danfe.pdf'), 'a nota ANEXADA pelo admin não é mexida');
    assert.ok(!chamadas.includes(P + '340/nfe'), 'nem gasta consulta com a nota anexada');
    assert.ok(logs.some((l) => /notas de palpite: 1 confirmada\(s\) · 1 trocada\(s\) pela certa · 1 sem nota no Bling · 1 sem resposta/.test(l)), 'o log diz o que aconteceu: ' + logs.filter((l) => /palpite/.test(l)).join(' | '));

    /* o teto por rodada, e o admin que anexa no meio da pergunta */
    const { conferir, MAX } = require('../lib/checkout/nf-conferir-palpite');
    const mem = {}; for (let i = 1; i <= MAX + 5; i++) mem[i] = { nf: { id: 9, _criterio: 'faixa' } };
    const ler = (f, d) => { const o = mem[path.basename(path.dirname(f))]; return o ? JSON.parse(JSON.stringify(o)) : d; }, gravar = (f, o) => { mem[path.basename(path.dirname(f))] = o; };
    const vistos1 = [];
    let r = await conferir({ CACHE_DIR: dir, ids: Object.keys(mem), man: {}, readJson: ler, writeJson: gravar, nfVinculadaAoPedido: async (id) => { vistos1.push(String(id)); return { falhou: true }; } });
    assert.ok(r.olhados === MAX && r.nao_sei === MAX && r.mudou === false, 'no máximo ' + MAX + ' por rodada: ' + JSON.stringify(r));
    /* a rodada seguinte começa onde a anterior parou: as notas depois da 15ª também são olhadas */
    const vistos = [];
    r = await conferir({ CACHE_DIR: dir, ids: Object.keys(mem), man: {}, readJson: ler, writeJson: gravar, nfVinculadaAoPedido: async (id) => { vistos.push(String(id)); return { falhou: true }; } });
    assert.ok(vistos.length === MAX && vistos.some(i => !vistos1.includes(i)) && vistos[0] !== vistos1[0], 'a 2ª rodada tinha que seguir adiante na fila: ' + vistos.join(','));
    /* a fila é de cada empresa: a de uma no meio não muda onde a outra continua */
    const q = async (cache, n) => { const v = []; await conferir({ CACHE_DIR: cache, ids: Object.keys(mem).slice(0, n), max: 4, man: {}, readJson: ler, writeJson: gravar, nfVinculadaAoPedido: async (id) => { v.push(String(id)); return { falhou: true }; } }); return v.join(','); };
    assert.deepStrictEqual([await q('/a', 12), await q('/b', 8), await q('/a', 12), await q('/b', 8), await q('/a', 12)], ['1,2,3,4', '1,2,3,4', '5,6,7,8', '5,6,7,8', '9,10,11,12'], 'cada empresa segue a fila dela');
    /* confirmar a mesma nota não apaga a chave/data que o resumo do Bling não trouxe */
    mem.c1 = { nf: { id: 7, chave: 'CH', dataEmissao: '2026-12-01', _criterio: 'faixa' } };
    await conferir({ CACHE_DIR: dir, ids: ['c1'], max: 1, man: {}, readJson: ler, writeJson: gravar, nfVinculadaAoPedido: async () => ({ nf: { id: 7, chave: null, dataEmissao: undefined, _criterio: 'direto' } }) });
    assert.ok(mem.c1.nf.chave === 'CH' && mem.c1.nf.dataEmissao === '2026-12-01' && mem.c1.nf._criterio === 'direto', 'confirmar não pode apagar o que já havia: ' + JSON.stringify(mem.c1.nf));
    delete mem.c1;
    r = await conferir({ CACHE_DIR: dir, ids: ['1'], man: {}, readJson: ler, writeJson: gravar, nfVinculadaAoPedido: async () => { mem[1].nf_anexada = true; return { semNF: true }; } });
    assert.ok(mem[1].nf && r.sem_nota === 0 && r.mudou === false, 'a nota anexada durante a pergunta fica: ' + JSON.stringify([mem[1], r]));
    clearTimeout(vigia);
    console.log('ok — a nota do pedido é só a ligada a ele (três empresas); o ciclo não herda a nota vizinha; os palpites guardados são confirmados, trocados ou tirados');
    fs.rmSync(dir, { recursive: true, force: true });
    process.exit(0);
  } catch (e) { console.log = _log; console.error('FALHOU: ' + ((e && e.stack) || e) + '\n' + logs.slice(-12).join('\n').slice(0, 2500)); process.exit(1); }
})();
