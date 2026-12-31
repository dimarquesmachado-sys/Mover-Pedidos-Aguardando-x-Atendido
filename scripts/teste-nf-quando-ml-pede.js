'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 17/10 — "a nota quando o ML pede". Com a emissão automática do Bling desligada (Girassol, out/2026), o pedido do ML em
   invoice_pending ("Pronta para emitir NF-e" — o dono clicou "Já tenho os produtos" ou chegou o dia da coleta) e SEM nota
   ganha a nota gerada pelo sistema. Prova, com as funções DE PRODUÇÃO (lib/fiscal/nf-quando-ml-pede):
   espera a emissão automática; não gera com nota, nem lixas A-COMBINAR, nem desligado; não repete em 6 h; erro tenta de
   novo; o F2 só chama no invoice_pending sem etiqueta; e o POST do Bling não é repetido em erro de rede. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');

let _fim = false;
process.on('beforeExit', () => { if (!_fim) { console.error('FALHOU: o teste terminou sem chegar ao fim'); process.exitCode = 1; } });
(async () => {
  for (const [onde, arq, rot] of [['lib (AMB/GOOD)', 'lib/fiscal/fluxos-pedidos.js', 'AMB'], ['Girassol', 'girassol/fluxos.js', 'GIRASSOL']]) {
    const src = fs.readFileSync(path.join(raiz, arq), 'utf8');
    /* 25/12 (Codex A058/A059): a regra é peça única — os dois fluxos a montam com o nome da empresa, e aqui roda a de produção */
    assert.ok(/const _emitirNFQuandoMLPede = require\('(?:\.|\.\.\/lib\/fiscal)\/nf-quando-ml-pede'\)\.criarNFQuandoMLPede\(\{/.test(src), onde + ': não usa a peça única da nota');
    const montar = (nfTM) => { const chamadas = [];
      process.env.CACHE_DIR = fs.mkdtempSync(path.join(require('os').tmpdir(), 'nfp-'));   /* registro novo a cada caso */
      const fn = require('../lib/fiscal/nf-quando-ml-pede').criarNFQuandoMLPede({ rotulo: rot, envLigada: rot + '_EMITIR_NF_QUANDO_ML_PEDIR', nfTokenManager: nfTM,
        gerarNFeDoPedido: async (tk, id) => { chamadas.push(String(id) + (tk === 'tkNF' ? '@NF' : '')); const r = montar.resposta; return (typeof r === 'function' ? r(tk) : r) || { ok: true, nfId: 9 }; } });
      return { fn, chamadas }; };
    const ped = (id, extra) => [{ id }, Object.assign({ id, itens: [{ codigo: 'SKU1' }], notaFiscal: null }, extra)];
    // a) sem nota: 1ª vez espera; passada a espera gera UMA vez; depois não repete
    process.env.EMITIR_NF_ESPERA_MIN = '0';
    let m = montar(); await m.fn('tk', ...ped(1)); assert.deepStrictEqual(m.chamadas, [], onde + ': gerou na 1ª vez (sem dar o tempo da emissão automática)');
    await m.fn('tk', ...ped(1)); assert.deepStrictEqual(m.chamadas, ['1'], onde + ': não gerou depois da espera');
    await m.fn('tk', ...ped(1)); assert.deepStrictEqual(m.chamadas, ['1'], onde + ': gerou de novo antes de o Bling mostrar a nota');
    // b) já tem nota · c) lixas A-COMBINAR · d) desligado
    m = montar(); await m.fn('tk', ...ped(2, { notaFiscal: { id: 77 } })); await m.fn('tk', ...ped(2, { notaFiscal: { id: 77 } }));
    assert.deepStrictEqual(m.chamadas, [], onde + ': gerou nota pra pedido que já tem ({ id })');
    m = montar(); await m.fn('tk', ...ped(21, { notaFiscal: 12345 })); await m.fn('tk', ...ped(21, { notaFiscal: 12345 }));   // Codex #712: id direto
    assert.deepStrictEqual(m.chamadas, [], onde + ': gerou nota pra pedido que já tem');
    m = montar(); await m.fn('tk', ...ped(3, { itens: [{ codigo: 'A-COMBINAR-100-lisa-125mm' }] })); await m.fn('tk', ...ped(3, { itens: [{ codigo: 'A-COMBINAR-100-lisa-125mm' }] }));
    assert.deepStrictEqual(m.chamadas, [], onde + ': gerou nota de lixa A-COMBINAR (antes de acertar o grão)');
    process.env[rot + '_EMITIR_NF_QUANDO_ML_PEDIR'] = '0';
    m = montar(); await m.fn('tk', ...ped(4)); await m.fn('tk', ...ped(4)); delete process.env[rot + '_EMITIR_NF_QUANDO_ML_PEDIR'];
    assert.deepStrictEqual(m.chamadas, [], onde + ': gerou com a emissão desligada');
    const lixaAninhada = { itens: [{ produto: { codigo: 'A-COMBINAR-100-lisa-125mm' } }] };
    m = montar(); await m.fn('tk', ...ped(6, lixaAninhada)); await m.fn('tk', ...ped(6, lixaAninhada));
    assert.deepStrictEqual(m.chamadas, [], onde + ': gerou nota de lixa A-COMBINAR com o código em item.produto.codigo');
    // 403 (app comum sem o escopo de notas) -> repete com o token do app NF; sem NF manager não repete; outro erro não repete
    m = montar({ garantirTokenNF: async () => 'tkNF' }); montar.resposta = tk => tk === 'tkNF' ? { ok: true, nfId: 1 } : { ok: false, status: 403, erro: 'HTTP 403' };
    await m.fn('tk', ...ped(7)); await m.fn('tk', ...ped(7)); await m.fn('tk', ...ped(7));
    assert.deepStrictEqual(m.chamadas, ['7', '7@NF'], onde + ': 403 não caiu pro token NF (ou repetiu depois de gerada)');
    m = montar(); montar.resposta = { ok: false, status: 403, erro: 'HTTP 403' }; await m.fn('tk', ...ped(8)); await m.fn('tk', ...ped(8));
    assert.deepStrictEqual(m.chamadas, ['8'], onde + ': sem token NF devia tentar uma só vez');
    m = montar({ garantirTokenNF: async () => 'tkNF' }); montar.resposta = { ok: false, status: 400, erro: 'HTTP 400' }; await m.fn('tk', ...ped(9)); await m.fn('tk', ...ped(9));
    assert.deepStrictEqual(m.chamadas, ['9'], onde + ': erro que não é 403 foi repetido com o token NF');
    m = montar({ garantirTokenNF: async () => { throw new Error('sem escopo'); } }); montar.resposta = { ok: false, status: 403, erro: 'HTTP 403' }; await m.fn('tk', ...ped(10)); await m.fn('tk', ...ped(10));
    assert.deepStrictEqual(m.chamadas, ['10'], onde + ': falha do token NF devia virar erro, não exceção');
    montar.resposta = null;
    // estado não vaza: pedido que sumiu do invoice_pending por mais de 12 h (uma volta inteira do rodízio) recomeça a espera (relógio falso)
    { const real = Date.now; let t = real(); Date.now = () => t; process.env.EMITIR_NF_ESPERA_MIN = '30';
      try { m = montar(); await m.fn('tk', ...ped(11)); t += 13 * 3600000; await m.fn('tk', ...ped(11));   /* 13 h: além da volta inteira do rodízio (12 h) */
        assert.deepStrictEqual(m.chamadas, [], onde + ': reaproveitou o 1º horário de um pedido que sumiu por horas');
        t += 31 * 60000; await m.fn('tk', ...ped(11)); assert.deepStrictEqual(m.chamadas, ['11'], onde + ': não gerou depois da espera nova'); }
      finally { Date.now = real; process.env.EMITIR_NF_ESPERA_MIN = '0'; } }
    // e) erro do Bling (não ambíguo): tenta de novo no ciclo seguinte
    m = montar(); montar.resposta = { ok: false, erro: 'HTTP 400' };
    await m.fn('tk', ...ped(5)); await m.fn('tk', ...ped(5)); await m.fn('tk', ...ped(5)); montar.resposta = null;
    assert.deepStrictEqual(m.chamadas, ['5', '5'], onde + ': erro do Bling travou a nova tentativa');
    delete process.env.EMITIR_NF_ESPERA_MIN;
    assert.ok(/if \(_det\) \{ pDetalhe = _det; detalheOk = true; \}/.test(src) && /!deveAtender && !_envF2\.indeterminado && detalheOk && _trava\.vigente\('F2'\) && String\(_envF2/.test(src), onde + ': o F2 gera nota sem ter lido o detalhe do pedido');
    // f) o F2 só chama quando o ML pede a nota e não há etiqueta; temEtiquetaML entrega o status
    assert.ok(/s\.status = status; s\.substatus = substatus;/.test(fs.readFileSync(path.join(raiz, 'lib', 'fiscal', 'fluxos-etiqueta.js'), 'utf8')), 'temEtiquetaML (peça comum) não entrega o status do envio');
    assert.ok(/deveAtender = await temEtiquetaML\(mlToken, numeroLoja, _envF2\);\n(?:[^\n]*\n)+?\s*if \(!deveAtender && !_envF2\.indeterminado && detalheOk && _trava\.vigente\('F2'\) && String\(_envF2\.substatus \|\| ''\) === 'invoice_pending'\) await _emitirNFQuandoMLPede\(token, p, pDetalhe\);/.test(src), onde + ': o F2 não chama a nota quando o ML pede (ou chama fora do invoice_pending)');
  }
  // h) Codex #712: pedido ADIADO pelo ML (aguardando estoque / coleta programada) é acompanhado além da janela de 15 dias
  { const os = require('os'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f2ad-')); const antes = process.env.CACHE_DIR; process.env.CACHE_DIR = dir;
    const ad = require('../lib/fiscal/f2-adiados');
    assert.ok(ad.adiado('manufacturing') && ad.adiado('buffered') && !ad.adiado('invoice_pending') && !ad.adiado('ready_to_print'));
    assert.ok(ad.registrar('teste', 10, { substatus: 'buffered' })); assert.ok(ad.ler('teste')['10']);
    assert.ok(ad.remover('teste', 10)); assert.ok(!ad.ler('teste')['10']);
    ad.registrar('teste', 11); const m = ad.ler('teste'); m['11'].desde = new Date(Date.now() - (ad.MAX_DIAS + 1) * 86400000).toISOString();
    fs.writeFileSync(ad.arquivo('teste'), JSON.stringify(m)); assert.ok(!ad.podar('teste')['11'], 'adiado velho demais não saiu da lista');
    if (antes === undefined) delete process.env.CACHE_DIR; else process.env.CACHE_DIR = antes; fs.rmSync(dir, { recursive: true, force: true });
    for (const [onde, arq] of [['lib', 'lib/fiscal/fluxos-pedidos.js'], ['Girassol', 'girassol/fluxos.js']]) {
      const src = fs.readFileSync(path.join(raiz, arq), 'utf8');
      /* Codex #712 (rodada 2): a janela é a curta de sempre; o adiado de fora dela é buscado PELO ID (a lista é paginada) */
      assert.ok(!/F2_JANELA_ADIADOS_DIAS/.test(src), onde + ': a janela alargada voltou (a lista paginada não alcança tudo)');
      assert.ok(/try \{ detA = await getPedidoDetalhe\(token, idA\); \}/.test(src) && /if \(_adiados\.noAguardando\(detA, SITUACAO_AGUARDANDO\)\) batch\.push\(detA\);/.test(src)   /* 15/12 (Codex A075): só entra no lote quem está provadamente no AGUARDANDO */, onde + ': o adiado de fora da janela não é buscado pelo id');
      /* Codex #712: a fila dos adiados anda pela hora marcada (com mais de 40, ninguém fica sempre de fora) */
      assert.ok(/const _filaA = Object\.entries\(_adiadosF2\)\.sort\(\(a, b\) => \(Number\(a\[1\] && a\[1\]\.proxima\) \|\| 0\) - \(Number\(b\[1\] && b\[1\]\.proxima\) \|\| 0\)\);/.test(src) && /for \(const \[idA, regA\] of _filaA\)/.test(src), onde + ': a fila dos adiados não anda pela hora marcada');
      { /* e a ordenação DE PRODUÇÃO, rodando: 100 adiados, 20 por rodada — todos vistos em 5 rodadas */
        const ordenar = new Function('_adiadosF2', 'return ' + src.match(/const _filaA = (Object\.entries\(_adiadosF2\)\.sort\([^\n]*\));/)[1] + ';');
        const mapa = {}; for (let i = 1; i <= 100; i++) mapa[i] = { desde: 'x' };
        const vistos = new Set(); let agora = 1000;
        for (let r = 0; r < 5; r++) { let n = 0; for (const [id, reg] of ordenar(mapa)) { if (n >= 20) break; if (reg.proxima && agora < reg.proxima) continue; n++; vistos.add(id); reg.proxima = agora + 30; } agora += 10; }
        assert.strictEqual(vistos.size, 100, onde + ': com 100 adiados, só ' + vistos.size + ' foram conferidos em 5 rodadas'); }
      assert.ok(/if \(_extra >= 20\) break;/.test(src) && /_adiados\.agendar\(.*?, idA, Date\.now\(\) \+ 30 \* 60000\);/.test(src), onde + ': a busca dos adiados não tem limite por rodada / intervalo por pedido');
      assert.ok(/if \(_adiados\.saiuDoAguardando\(detA, SITUACAO_AGUARDANDO\)\) \{ _adiados\.remover\(/.test(src)   /* 15/12 (Codex A075): a prova vive em f2-adiados.saiuDoAguardando (teste-f3-fila-notas a exercita) */, onde + ': o adiado só pode sair com o detalhe CONFIRMANDO que deixou o AGUARDANDO');
      assert.ok(/if \(!temEtiqueta && _adiados\.adiado\(_envF1\.substatus\) && !_adiados\.registrar\(/.test(src), onde + ': o F1 não registra o adiado (ou não avisa quando a lista não grava)');
      assert.ok(/if \(!deveAtender && _adiados\.adiado\(_envF2\.substatus\) && !_adiados\.registrar\(/.test(src), onde + ': o F2 não registra o adiado (ou não avisa quando a lista não grava)');
      assert.ok(!/await alterarSituacao\(token, p\.id, SITUACAO_ATENDIDO\);\n\s*_adiados\.remover\(/.test(src), onde + ': o adiado não pode sair só porque o PATCH respondeu');
      /* Codex #712: o lote do F1 põe os já resolvidos hoje no fim (o adiado mais antigo não fica sempre de fora) */
      /* 15/12 (Codex A056): os pendentes em rodízio, só os do Mercado Envios (o teste-fluxos-etiqueta roda o lote) */
      assert.ok(/const batch = _etq\.loteRodizio\(_pendF1, MAX_F1, _cursorF1\)\.concat\(_feitosF1\)\.slice\(0, MAX_F1\);/.test(src) && /_elegF1\.filter\(p => !jaProcessado\('F1', p\.id\) \|\| _movidosPorNos\.has\(String\(p\.id\)\)\)/.test(src), onde + ': o lote do F1 ainda deixa os já resolvidos ocuparem as vagas');
      /* e o marcador "o ML pediu a nota" dura mais que uma volta inteira do rodízio do F2 */
      assert.ok(/const ESQUECE_MS = 12 \* 3600000;/.test(fs.readFileSync(path.join(raiz, 'lib', 'fiscal', 'nf-quando-ml-pede.js'), 'utf8')), onde + ': o marcador da espera da nota expira antes de uma volta do rodízio');
      assert.ok(/_lista2\.slice\(_ini2, _ini2 \+ MAX_F2\)/.test(src) && /_cursorF2 \+= MAX_F2;/.test(src), onde + ': o lote do F2 não roda (pedidos além de MAX_F2 ficariam sempre de fora)');
    }
    /* Codex #712: lixas pelo CATÁLOGO (marcador fora do prefixo, SKU sem marcador, SKU aninhado) */
    const lx = require('../lib/fiscal/lixas-a-combinar');
    assert.strictEqual(lx.temLixaACombinar([{ codigo: '100-lisa-225mm-A-COMBINAR' }]), true);
    assert.strictEqual(lx.temLixaACombinar([{ produto: { codigo: '100-AE-8F-180mm-KIT97' } }]), true, 'SKU do catálogo sem o marcador passou');
    assert.strictEqual(lx.temLixaACombinar([{ codigo: 'KP28' }]), false);
    /* 31/12/2026 — o SKU que termina em "-COMBINAR", sem o "A-" (o dono: "pra economizar letras"): segurado pelo marcador; "COMBINAR" grudado em outra palavra, não */
    assert.strictEqual(lx.temLixaACombinar([{ codigo: '100-225x275-SECO-COMBINAR' }]), true, 'o SKU terminado em -COMBINAR ganharia nota antes de o cliente escolher os grãos');
    assert.deepStrictEqual(['RECOMBINAR-1', '100-COMBINARIA', '100-XCOMBINAR'].map((codigo) => lx.temLixaACombinar([{ codigo }])), [false, false, false]);
    /* o nome da variável de desligar vem da empresa (prefixo registrado) */
    const lsrc = fs.readFileSync(path.join(raiz, 'lib', 'fiscal', 'fluxos-pedidos.js'), 'utf8');
    assert.ok(/envLigada: cfg\.envEmitirNfMl \|\| \(rotulo \+ '_EMITIR_NF_QUANDO_ML_PEDIR'\)/.test(lsrc), 'a lib não lê o nome da variável pela configuração da empresa');
    for (const [fac, nome] of [['ambtotal/fluxos.js', 'AMB_EMITIR_NF_QUANDO_ML_PEDIR'], ['good/fluxos.js', 'GOOD_EMITIR_NF_QUANDO_ML_PEDIR']]) assert.ok(fs.readFileSync(path.join(raiz, fac), 'utf8').includes("envEmitirNfMl: '" + nome + "'"), fac + ' não passa o nome da variável');
    assert.ok(/envEmitirNfMl: env\('EMITIR_NF_QUANDO_ML_PEDIR'\)/.test(fs.readFileSync(path.join(raiz, 'lib', 'fiscal', 'montar-empresa.js'), 'utf8')), 'empresa nova não recebe o nome da variável'); }
  // g) o POST do Bling: URL certa, uma tentativa só em erro de rede (ambíguo), 429 adia, 200 devolve o id
  const resp = []; let modo = 'rede';
  require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (u, o) => {
    resp.push([o && o.method, String(u)]);
    if (modo === 'rede') throw new Error('ECONNRESET');
    if (modo === 'pendura') return new Promise((res, rej) => { if (o && o.signal) o.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))); });
    if (modo === '429') return { status: 429, headers: { get: () => null }, text: async () => '' };
    if (modo === '500') return { status: 500, headers: { get: () => null }, text: async () => 'erro interno' };
    if (modo === '400') return { status: 400, headers: { get: () => null }, text: async () => '{"error":"pedido invalido"}' };
    return { status: 200, headers: { get: () => null }, text: async () => '{"data":{"id":123}}' }; } };
  delete require.cache[require.resolve('../lib/fiscal/bling-api')];
  const api = require('../girassol/blingApi');
  let r = await api.gerarNFeDoPedido('tk', 555);
  assert.ok(r.ambiguo && !r.ok, 'erro de rede tinha que voltar ambíguo'); assert.strictEqual(resp.length, 1, 'o POST foi repetido em erro de rede');
  assert.deepStrictEqual(resp[0], ['POST', 'https://api.bling.com.br/Api/v3/pedidos/vendas/555/gerar-nfe']);
  /* Codex #712: POST sem resposta não prende o F2 — estoura o prazo e volta AMBÍGUO, sem repetir */
  modo = 'pendura'; process.env.GERAR_NFE_TIMEOUT_MS = '80'; const n0 = resp.length;
  r = await api.gerarNFeDoPedido('tk', 556); delete process.env.GERAR_NFE_TIMEOUT_MS;
  assert.ok(r.ambiguo && !r.ok && /prazo/.test(r.erro), 'POST pendurado tinha que estourar o prazo e voltar ambíguo: ' + JSON.stringify(r));
  assert.strictEqual(resp.length, n0 + 1, 'o POST pendurado foi repetido');
  /* acerto do #712: 5xx = ambíguo (a nota pode ter sido criada) — uma tentativa só */
  modo = '500'; const n5 = resp.length; r = await api.gerarNFeDoPedido('tk', 557);
  assert.ok(r.ambiguo && !r.ok && r.status === 500, '5xx tinha que voltar ambíguo: ' + JSON.stringify(r)); assert.strictEqual(resp.length, n5 + 1, 'o POST com 5xx foi repetido');
  modo = '400'; r = await api.gerarNFeDoPedido('tk', 558); assert.ok(!r.ok && !r.ambiguo && r.status === 400, '4xx é falha definitiva (não ambígua)');
  modo = '429'; r = await api.gerarNFeDoPedido('tk', 555); assert.ok(!r.ok && !r.ambiguo && /429/.test(r.erro));
  modo = 'ok'; r = await api.gerarNFeDoPedido('tk', 555); assert.ok(r.ok && r.nfId === 123, 'não leu o id da nota: ' + JSON.stringify(r));
  _fim = true;
  console.log('ok — a nota quando o ML pede: espera, não duplica, respeita lixas/nota existente/desligado, e o POST não repete em erro de rede (lib e Girassol)');
  process.exit(0);
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
