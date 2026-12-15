'use strict';
/* 17/09 — 5ª e última fatia das rotas IDÊNTICAS do passo 4: `conferido` (o estoquista termina
   o pedido e ele é arquivado), `run` e `sincronizar`.

   O `conferido` só chegou aqui idêntico por um caminho que vale registrar: ao medir esta
   fatia, a diferença entre as empresas era o `nf_id` que só a AMB e a Girassol gravavam — o
   link ↗ pra NF no Bling nunca aparecia na GOOD. Portada a capacidade (#488), o Codex achou
   que ela vinha com um furo junto: sem a guarda `!snapC.nf_anexada`, o campo grava o id da
   nota CANCELADA quando o admin anexa a NF à mão. As três ficaram com a guarda, e SÓ ENTÃO o
   corpo ficou igual. Medir a fatia consertou um bug antes de extrair qualquer coisa. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { criar } = require('../lib/checkout/rotas-conferido');
const raiz = path.join(__dirname, '..');

const deps = {
  prefixo: '/x', tag: 'XBKP', json: () => {}, readBody: async () => ({}), readJson: () => ({}), writeJson: () => {},
  lerReservas: () => ({}), moverSituacao: async () => ({}), arquivarFinalizado: () => {},
  sincronizarConferidos: async () => ({}), rodarCiclo: async () => ({}),
  CONFERIDOS_FILE: '/tmp/c.json', RESERVAS_FILE: '/tmp/r.json', CACHE_DIR: '/tmp',
  SIT_VERIFICADO: 24, SYNC_ON: true, VERSAO: 'teste',
};

assert.throws(() => criar({}), /falta prefixo/);
for (const faltando of ['SIT_VERIFICADO', 'arquivarFinalizado', 'rodarCiclo', 'RESERVAS_FILE', 'tag']) {
  const parcial = Object.assign({}, deps); delete parcial[faltando];
  assert.throws(() => criar(parcial), new RegExp('falta ' + faltando),
    'dependência ausente derruba na criação, não na primeira chamada');
}
assert.strictEqual(typeof criar(deps), 'function');

/* O SIT_VERIFICADO é INJETADO, nunca lido de env aqui dentro: ele é o destino do pedido
   conferido e DEPENDE DA EXPEDIÇÃO (com app vai pra VERIFICADO, sem app vai direto pra
   DESPACHADOS). Uma lib não pode decidir o fluxo físico de uma empresa que ela não conhece. */
{
  const s = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-conferido.js'), 'utf8');
  assert.ok(!/process\.env/.test(s),
    'a lib não pode ler env: o destino do conferido depende da Expedição, que é decisão da empresa');
  assert.ok(/SIT_VERIFICADO/.test(s) && /cfg/.test(s), 'o destino tem que vir injetado');
}

/* a guarda do nf_id continua nas três — portar a capacidade sem ela portaria o buraco */
for (const arq of ['amb-checkout-offline/index.js', 'girassol-backup-offline/gbo-app.js', 'good-checkout-offline/index.js']) {
  const s = fs.readFileSync(path.join(raiz, arq), 'utf8');
  assert.ok(!/nf_id:\s*\(snapC && snapC\.nf/.test(s),
    arq + ': o nf_id voltou SEM a guarda !snapC.nf_anexada — gravaria o id da nota cancelada');
}

/* A POSIÇÃO É PARTE DA SEGURANÇA (lição do #480) e nenhuma cópia volta pras pastas */
for (const arq of ['amb-checkout-offline/index.js', 'girassol-backup-offline/gbo-app.js', 'good-checkout-offline/index.js']) {
  const s = fs.readFileSync(path.join(raiz, arq), 'utf8');
  /* 15/11: o portão e as delegações moram na CABEÇA COMUM (lib/checkout/cabeca-routes), que o arquivo da empresa monta e chama
     PRIMEIRO no tratador — a ordem é conferida na peça (com pedido de verdade: scripts/teste-cabeca-routes.js) */
  assert.ok(/cabeca-routes'\)\.criar\('[a-z]+', \{/.test(s) && s.includes('cabeca: _cabeca,'), arq + ': não monta/chama a cabeça comum');
  const cab = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'cabeca-routes.js'), 'utf8');
  const portao = cab.indexOf('portao(req, res, rota, urlObj)');
  /* 14/11: quem o arquivo da empresa chama agora é a peça lib/checkout/rotas-operacao (a ligação das cinco peças de rota
     da operação, uma pras três) — é ELA que tem que estar depois do portão, e é dentro dela que esta peça é chamada.
     (Com pedido de verdade, pelo routes real das três: scripts/teste-rotas-operacao-respondem.js.) */
  const delega = cab.indexOf('rotasOperacao(req, res, urlObj, m)');
  assert.ok(portao > 0 && delega > 0, arq + ': faltou o portão ou a delegação');
  assert.ok(delega > portao, arq + ': a delegação está ANTES do portão — as rotas responderiam sem autenticação');
  assert.ok(require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'checkout', 'rotas-operacao.js'), 'utf8').includes('if (await _rotasConferido(req, res, urlObj, method, validarSessao)) return true;'), 'a peça rotas-operacao não chama mais esta peça de rota');
  for (const rota of ['conferido', 'sincronizar']) {
    assert.ok(!new RegExp("p === '/[\\w-]+/" + rota + "'").test(s), arq + ': a cópia de /' + rota + ' voltou');
  }
}

/* 17/09 (2 P2 do Codex) — O RÓTULO E O PREFIXO TINHAM FICADO CRAVADOS COMO AMB.
   As três empresas rodam no MESMO processo: o log da Girassol sairia como [AMBBKP], e a
   resposta do /run dela mandaria o operador olhar /amb-checkout-offline/status. Log que
   atribui a ação à empresa errada é pior que log nenhum — manda investigar a conta errada. */
{
  const s = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-conferido.js'), 'utf8');
  /* tirar os comentários DE VERDADE: meu filtro por linha não pegava continuação de bloco,
     e o teste acusava a menção que está dentro do próprio comentário que explica o conserto. */
  const codigo = s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
  assert.ok(!/AMBBKP|amb-checkout-offline/.test(codigo),
    'a lib tem rótulo ou slug da AMB cravado — as três rodam no mesmo processo');
  assert.ok(/\[\$\{tag\}\]/.test(codigo), 'o log tem que usar o rótulo injetado');
  assert.ok(/\$\{prefixo\}\/status/.test(codigo), 'a rota de status tem que sair do prefixo injetado');

  /* prova de verdade: três instâncias, três respostas */
  const base = {
    json: () => {}, readBody: async () => ({}), readJson: () => ({}), writeJson: () => {},
    lerReservas: () => ({}), moverSituacao: async () => ({}), arquivarFinalizado: () => {},
    sincronizarConferidos: async () => ({}), rodarCiclo: async () => ({}),
    CONFERIDOS_FILE: '/tmp/c.json', RESERVAS_FILE: '/tmp/r.json', CACHE_DIR: '/tmp',
    SIT_VERIFICADO: 24, SYNC_ON: true, VERSAO: 't',
  };
  const vistas = [];
  for (const [pref, rot] of [['/a', 'A'], ['/b', 'B']]) {
    const h = criar(Object.assign({}, base, {
      prefixo: pref, tag: rot,
      json: (r, c, corpo) => vistas.push(corpo && corpo.mensagem),
    }));
    h({ headers: {} }, {}, { pathname: pref + '/run', searchParams: new URLSearchParams() }, 'GET', () => true);
  }
  assert.ok(vistas[0] !== vistas[1], 'duas empresas responderam a MESMA rota de status');
  assert.ok(/\/a\/status/.test(vistas[0]) && /\/b\/status/.test(vistas[1]),
    'cada empresa tem que apontar pro PRÓPRIO status');
}

/* 16/10 (acerto do #701, Codex): finalizar o card de uma venda Full do ML (snapshot full_ml) NÃO leva pra VERIFICADO
   — o destino dela é DESPACHADOS e quem move é o ciclo; o conferido fica registrado. Pedido comum segue indo. */
(async () => {
  for (const [rotulo, snap, esperaMover, flag] of [['Full do ML (AMB/GOOD)', { numero: 5692, full_ml: true }, false, true], ['Full do ML (Girassol, sem a flag)', { numero: 5692, full_ml: true }, true, undefined], ['comum', { numero: 5600 }, true, true]]) {
    const movidos = []; let resposta = null; let gravado = null;
    const h = criar(Object.assign({}, deps, { FULL_VAI_DESPACHADOS: flag,
      readBody: async () => ({ id: '777', user: 'op' }),
      readJson: (arq, padrao) => (/pedido\.json$/.test(arq) ? snap : (gravado || padrao)),
      writeJson: (arq, v) => { if (arq === deps.CONFERIDOS_FILE) gravado = JSON.parse(JSON.stringify(v)); },
      moverSituacao: async (id, sit) => { movidos.push([id, sit]); return { ok: true }; },
      json: (r, c, corpo) => { resposta = corpo; },
    }));
    await h({ headers: {} }, {}, { pathname: '/x/conferido', searchParams: new URLSearchParams() }, 'POST', () => true);
    assert.ok(resposta && resposta.ok === true, rotulo + ': a finalização não respondeu ok');
    assert.ok(gravado && gravado['777'], rotulo + ': o conferido não ficou registrado');
    assert.strictEqual(movidos.length > 0, esperaMover, rotulo + (esperaMover ? ': pedido comum deixou de ir pra VERIFICADO' : ': venda Full foi pra VERIFICADO na finalização'));
  }
  /* Codex #702: Full já despachado pelo ciclo (cache/manifesto apagados → sem snapshot) e finalizado por card velho:
     NÃO volta pra VERIFICADO e o conferido nasce resolvido (o sync não o pega depois de um restart) */
  /* 15/12 (K1, A020 da conferência das 354 fichas): o pedido sem snapshot que NÃO é o Full despachado — a tela antiga de um pedido
     que já saiu da lista — antes era finalizado e movido no Bling (com registro sem itens); agora é recusado (409, fora_do_cache)
     e nada é gravado nem movido */
  for (const [rotulo, despachado, esperaMover] of [['Full já despachado', true, false], ['pedido sem snapshot e sem move do Full', false, false]]) {
    const movidos = []; let gravado = null; let resp = null, st = 0;
    const h = criar(Object.assign({}, deps, { FULL_VAI_DESPACHADOS: true, fullJaDespachado: id => despachado && id === '777',
      readBody: async () => ({ id: '777', user: 'op' }),
      readJson: (arq, padrao) => (/pedido\.json$/.test(arq) ? null : (gravado || padrao)),
      writeJson: (arq, v) => { if (arq === deps.CONFERIDOS_FILE) gravado = JSON.parse(JSON.stringify(v)); },
      moverSituacao: async (id, sit) => { movidos.push([id, sit]); return { ok: true }; },
      json: (r, c, corpo) => { st = c; resp = corpo; },
    }));
    await h({ headers: {} }, {}, { pathname: '/x/conferido', searchParams: new URLSearchParams() }, 'POST', () => true);
    assert.strictEqual(movidos.length > 0, esperaMover, rotulo + (esperaMover ? ': deixou de mover' : ': a ação velha moveu no Bling um pedido que já saiu da lista'));
    if (!despachado) assert.deepStrictEqual([st, resp.ok, resp.fora_do_cache, gravado], [409, false, true, null], rotulo + ': tem que ser recusado sem gravar nada (A020)');
    if (despachado) assert.strictEqual(gravado['777'].sync_resolvido, 'full-ml-despachado', rotulo + ': conferido não nasceu resolvido');
  }
  /* Codex #702: o espelho da lista velha não apaga conferido sincronizado depois do começo do ciclo (AMB e GOOD) */
  for (const emp of ['amb', 'good']) {
    const cic = require('./_fonte-ciclo').ler(raiz, emp + '-checkout-offline/ciclo.js');   /* 30/10: o ciclo como a empresa o roda (peça única) */
    assert.ok(/conf\[id\]\.sincronizado && idsAtend\.has\(String\(id\)\) && !\(conf\[id\]\.sincronizado_em && Date\.parse\(conf\[id\]\.sincronizado_em\) >= t0\)/.test(cic), emp + ': o espelho apaga conferido sincronizado depois do início do ciclo');
    assert.ok(/fullJaDespachado,/.test(fs.readFileSync(path.join(raiz, emp + '-checkout-offline/index.js'), 'utf8')), emp + ': fullJaDespachado não chega ao handler');
  }
  /* a flag que desvia o Full do VERIFICADO só pode estar ligada onde o ciclo leva o Full pra DESPACHADOS (AMB e GOOD,
     #701); na Girassol (sem esse bloco) o Full finalizado segue pro VERIFICADO na hora, pra Expedição (Codex #702) */
  for (const [arq, deveTer] of [['amb-checkout-offline/index.js', true], ['good-checkout-offline/index.js', true], ['girassol-backup-offline/gbo-app.js', true]]) {   /* 30/10: a Girassol na peça do ciclo — a opção e o bloco andam juntos (a opção sai false com o destino 0) */
    const src = fs.readFileSync(path.join(raiz, arq), 'utf8');
    assert.strictEqual(/FULL_VAI_DESPACHADOS:\s*!!require\('\.\/base'\)\.SIT_DESPACHADOS/.test(src), deveTer, arq + (deveTer ? ': sem a flag — o Full finalizado iria pra VERIFICADO' : ': flag ligada sem o bloco Full→DESPACHADOS no ciclo'));
    const cic = require('./_fonte-ciclo').ler(raiz, path.dirname(arq) + '/ciclo.js');   /* 30/10: o ciclo como a empresa o roda (peça única) */
    assert.strictEqual(/Full do ML na loja comum → DESPACHADOS/.test(cic), deveTer, arq + ': a flag e o bloco do ciclo têm que andar juntos');
  }
  console.log('OK: finalizar o card de venda Full do ML não leva pra VERIFICADO (o ciclo leva pra DESPACHADOS); pedido comum segue igual');
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
console.log('OK: rotas de conferência — uma lib para as três, o destino do conferido vem injetado (depende da Expedição) e a guarda do nf_id segue de pé');
