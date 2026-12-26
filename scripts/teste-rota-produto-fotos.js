'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 20/10 — rota das FOTOS dos produtos do painel (/produto-fotos) virou PEÇA ÚNICA (lib/checkout/rotas-painel-produto-fotos).
   Era cópia na AMB e na fábrica (GOOD); a Girassol não tinha — e a tela única mostra a foto de cada produto no ranking.
   Prova: as três montam a peça (sem cópia sobrando); com a peça de produção e peças de mentira: sem login responde 401
   (inclusive o ?diag=, que nas cópias respondia sem sessão); com login, devolve a foto do cadastro do SKU; peça faltando
   vira aviso honesto (não erro). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const { criarRotaProdutoFotos } = require('../lib/checkout/rotas-painel-produto-fotos');
/* a AMB é atendida pela FÁBRICA do painel (que monta a mesma peça com as peças dela) — sem rota própria nem cópia */
{ const sA = fs.readFileSync(path.join(raiz, 'amb-checkout-offline', 'index.js'), 'utf8');
  const mR = [require('./_rotas-proprias').texto(sA)];   /* 18/11 (passo 24): a lista é da fábrica (ROTAS_DAS_PECAS) + o que o arquivo escrever */
  assert.ok(mR && !/'produto-fotos'/.test(mR[0]), 'a AMB ainda reserva produto-fotos pra si (a fábrica cederia a vez)');
  assert.ok(!/p === '\/amb-checkout-offline\/produto-fotos'/.test(sA), 'sobrou a cópia da rota das fotos na AMB'); }

/* 16/11 (montarCheckout, passo 4): a Girassol também é atendida pela FÁBRICA — montava a mesma peça à parte (passo `fotos` da fila), com as
   mesmas peças; a fábrica (que vem depois) nunca era alcançada. Saiu a cópia e o passo. */
{ const sG = fs.readFileSync(path.join(raiz, 'girassol-backup-offline', 'gbo-app.js'), 'utf8');
  assert.ok(!/criarRotaProdutoFotos/.test(sG) && !/fotos: \{ montar/.test(sG), 'a Girassol voltou a montar a peça das fotos à parte (a fábrica já serve)');
  const mR = [require('./_rotas-proprias').texto(sG)]; assert.ok(mR && !/'produto-fotos'/.test(mR[0]), 'a Girassol reserva produto-fotos pra si');
  assert.ok(!require('../lib/checkout/rotas-empresa').ORDEM.includes('fotos'), 'o passo fotos voltou pra fila'); }
for (const [arq, padrao] of [
  ['lib/checkout/fabrica-rotas-painel.js', /require\('\.\/rotas-painel-produto-fotos'\)\.criarRotaProdutoFotos\(\{ PREFIXO,/],
]) {
  const s = fs.readFileSync(path.join(raiz, arq), 'utf8');
  assert.ok(padrao.test(s), arq + ': não monta a peça da rota das fotos');
  assert.ok(!/p === '\/amb-checkout-offline\/produto-fotos'/.test(s) && !/p === \(PREFIXO \+ '\/produto-fotos'\)/.test(s), arq + ': sobrou cópia da rota das fotos');
}

(async () => {
  const resp = () => ({ code: 0, body: null });
  const json = (r, code, body) => { r.code = code; r.body = body; };
  const disco = {};
  const deps = { CACHE_DIR: '/c', primeiraImagem: (p) => (p && p.img) || null,
    blingGet: async (u) => ({ ok: true, status: 200, data: { data: /codigo=A/.test(u) ? [{ id: 1, codigo: 'A', img: 'http://foto/a.jpg' }] : [] } }),
    readJson: (p, d) => (p in disco ? JSON.parse(JSON.stringify(disco[p])) : d), writeJson: (p, v) => { disco[p] = JSON.parse(JSON.stringify(v)); } };
  let sessao = null;
  const rota = criarRotaProdutoFotos({ PREFIXO: '/x', json, validarSessao: () => sessao, deps: () => deps });
  const chama = async (qs) => { const r = resp(); const u = new URL('http://h/x/produto-fotos' + qs); const t = await rota({ headers: {} }, r, u, 'GET', '/x/produto-fotos'); return { t, r }; };

  // sem login: 401 — inclusive o diagnóstico (nas cópias antigas ele respondia sem sessão)
  for (const qs of ['?skus=A', '?diag=A']) {
    const { t, r } = await chama(qs);
    assert.ok(t === true && r.code === 401, 'sem login, ' + qs + ' respondeu ' + r.code);
  }
  // com login: a foto do cadastro do SKU
  sessao = { usuario: 'diego', admin: true };
  const { t, r } = await chama('?skus=A');
  assert.ok(t === true && r.code === 200 && r.body && r.body.ok && r.body.fotos && r.body.fotos.A === 'http://foto/a.jpg', 'com login, não veio a foto: ' + JSON.stringify(r.body));
  // rota de outro caminho: não é dela
  assert.strictEqual(await rota({ headers: {} }, resp(), new URL('http://h/x/outra'), 'GET', '/x/outra'), false);
  // peça faltando: aviso honesto, não erro
  const rota2 = criarRotaProdutoFotos({ PREFIXO: '/x', json, validarSessao: () => sessao, deps: () => Object.assign({}, deps, { blingGet: null }) });
  const r2 = resp(); await rota2({ headers: {} }, r2, new URL('http://h/x/produto-fotos?skus=A'), 'GET', '/x/produto-fotos');
  assert.ok(r2.code === 200 && r2.body && r2.body.ok === false && /blingGet/.test(JSON.stringify(r2.body)), 'peça faltando não virou aviso: ' + JSON.stringify(r2.body));
  console.log('ok — rota das fotos: peça única nas três (a Girassol ganha), login antes de tudo (inclusive o diagnóstico), foto do cadastro, peça faltando vira aviso');

  /* 07/12 (caso real do dono, AMB, SKU CM5: a foto foi trocada no Bling e o dashboard seguiu meses com a antiga) — a foto
     achada não vale pra sempre: passados 15 dias do carimbo, o Bling é consultado de novo; quem não tem foto nenhuma vai antes;
     e uma conferida que volta sem resposta não apaga a foto que o SKU já tinha. Com a peça de produção e um Bling de mentira. */
  {
    const PRAZO = 15 * 86400000, F = path.join('/c', '_prod_compra.json');
    const disco2 = {}, pedidos = [], fotoBling = { CM5: 'http://foto/nova.jpg' };
    let falha = false, estoura = false;
    const deps2 = Object.assign({}, deps, {
      readJson: (p, d) => (p in disco2 ? JSON.parse(JSON.stringify(disco2[p])) : d), writeJson: (p, v) => { disco2[p] = JSON.parse(JSON.stringify(v)); },
      blingGet: async (u) => {
        pedidos.push(u);
        if (estoura) throw new Error('rede caiu');
        if (falha) return { ok: false, status: 429, data: null };
        const m = /codigo=([^&]+)/.exec(u), sk = m ? decodeURIComponent(m[1]) : null;
        return { ok: true, status: 200, data: { data: sk && fotoBling[sk] ? [{ id: 7, codigo: sk, img: fotoBling[sk] }] : [] } };
      } });
    const rotaV = criarRotaProdutoFotos({ PREFIXO: '/x', json, validarSessao: () => sessao, deps: () => deps2 });
    const pede = async (skus) => { const r = resp(); pedidos.length = 0; await rotaV({ headers: {} }, r, new URL('http://h/x/produto-fotos?skus=' + skus), 'GET', '/x/produto-fotos'); return r.body; };
    const velha = 'http://foto/velha.jpg', agoraHa = (ts) => Date.now() - ts < 60000;

    // conferida há menos de 15 dias: vem do cache, sem ir ao Bling
    disco2[F] = { CM5: { img: velha, ts_img: Date.now() - PRAZO + 60000, foto_v: 6, saldo: 3, ts: 111 } };
    let b = await pede('CM5');
    assert.ok(b.fotos.CM5 === velha && pedidos.length === 0, 'a foto conferida há menos de 15 dias foi ao Bling: ' + JSON.stringify({ b, pedidos }));
    // passados 15 dias: o Bling é consultado e vale a foto nova — o saldo do Plano de Compra (saldo/ts) fica intacto
    disco2[F].CM5.ts_img = Date.now() - PRAZO - 60000;
    b = await pede('CM5');
    assert.ok(b.fotos.CM5 === 'http://foto/nova.jpg' && pedidos.some((u) => /codigo=CM5&/.test(u)), 'passados 15 dias, a foto trocada no Bling não veio: ' + JSON.stringify({ b, pedidos }));
    const g = disco2[F].CM5;
    assert.ok(g.img === 'http://foto/nova.jpg' && agoraHa(g.ts_img) && g.saldo === 3 && g.ts === 111, 'o cache não guardou a foto nova (ou mexeu no saldo): ' + JSON.stringify(g));
    // sem carimbo da foto (gravada por outra peça): é velha
    disco2[F] = { CM5: { img: velha } };
    b = await pede('CM5');
    assert.ok(b.fotos.CM5 === 'http://foto/nova.jpg', 'a foto sem carimbo não foi conferida: ' + JSON.stringify(b));
    // a conferida sem resposta do Bling (429): fica a foto que o SKU tinha, com o carimbo novo
    disco2[F] = { CM5: { img: velha, ts_img: 1 } }; falha = true;
    b = await pede('CM5'); falha = false;
    assert.ok(b.fotos.CM5 === velha && pedidos.length > 0, 'o Bling sem responder apagou a foto da tela: ' + JSON.stringify({ b, pedidos }));
    assert.ok(disco2[F].CM5.img === velha && agoraHa(disco2[F].CM5.ts_img), 'o Bling sem responder apagou a foto do cache: ' + JSON.stringify(disco2[F].CM5));
    // nem quando a chamada estoura
    disco2[F] = { CM5: { img: velha, ts_img: 1 } }; estoura = true;
    b = await pede('CM5'); estoura = false;
    assert.ok(b.fotos.CM5 === velha && pedidos.length > 0, 'a chamada que estourou apagou a foto da tela: ' + JSON.stringify(b));
    // quem não tem foto nenhuma vai primeiro: com 16 sem foto na tela, a velha espera a vez (e segue aparecendo)
    const sem = Array.from({ length: 16 }, (_, i) => 'S' + i);
    disco2[F] = { CM5: { img: velha, ts_img: 1 } };
    b = await pede(['CM5'].concat(sem).join(','));
    assert.ok(b.fotos.CM5 === velha && !pedidos.some((u) => /CM5/.test(u)) && sem.every((s) => pedidos.some((u) => u.includes('codigo=' + s + '&'))),
      'a foto velha passou na frente de quem não tem foto: ' + JSON.stringify({ fotos: b.fotos, pedidos: pedidos.filter((u) => /codigo=/.test(u)) }));
    console.log('ok — a foto achada é conferida de novo no Bling passados 15 dias (a trocada lá aparece), sem resposta não apaga, quem não tem foto vai antes');
  }
  process.exit(0);
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
