'use strict';
/* 19/12/2026 — CÓDIGO DA COLETA: A ÚLTIMA TENTATIVA FICA ANOTADA NO SERVIDOR (e o conferidor de chaves a mostra).
   O dono, com o código parado nas três empresas desde a noite em que trocou as chaves: "código coleta mlivre ainda não tá
   indo" … "verifica melhor aí pra eu não ter q ficar subindo extensão nova a cada 5minutos" … "pode ser, atualizei a tool
   box key, criei uma nova" … "se esse é o problema, ali na hora tinha q falar não se a chave funciona, se tá com erro não?".
   A TOOLBOX_KEY nova estava no Render e a antiga em cada navegador: o servidor recusava (401) sem deixar rastro nenhum.

   1) lib/checkout/ml-codigo-coleta — anotarTentativa / lerTentativas (as funções DE PRODUÇÃO), com o relógio e o disco na
      mão: a recusa conta as seguidas; a aceita zera a conta; a conferência da Central (sem código) não mexe na última
      entrega; a falha do e-mail fica com o motivo; o disco só é escrito quando MUDA ou de 10 em 10 min (a recusa é a parte
      aberta da rota); o que ficou no disco volta depois do reinício; arquivo torto = "sem tentativa" (nunca inventada);
      disco que não grava não derruba nada; e NADA do que é guardado leva chave nem código.
   2) o SERVIDOR DE VERDADE (index.js, com um servidor de e-mail de mentira): chave errada → 401, anotada só pra empresa
      daquela rota, UMA linha no log; pedido sem o header não conta; a conferência ({conferir:true}) responde sem mandar
      e-mail nem tocar no estado do dia; e-mail fora → falha_envio anotada; e-mail de pé → enviado; e o /diagnostico/chaves
      diz por empresa: sem tentativa / recusada (com o que fazer) / ok / chave certa mas o código não saiu. Depois de
      reiniciar, a anotação continua lá. Em nenhuma resposta nem no log aparece a chave certa nem a que veio errada.
   3) Codex #1412: a anotação vale pra chave que o serviço tinha quando foi feita — trocada a TOOLBOX_KEY (o caso do dono),
      a "aceita" de antes vira "chave trocada, ainda não vista com a nova" (não "ok"), sem a chave ir pro disco; e a
      empresa com o checkout desligado (SKIP_EMPRESAS) não é cobrada. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const { spawn } = require('child_process');
const { portaDeTeste } = require('./_porta-de-teste');
const raiz = path.join(__dirname, '..');
const ARQ_PECA = require.resolve('../lib/checkout/ml-codigo-coleta');

(async () => {
  /* ── 1) as funções de produção ── */
  {
    const cc = require(ARQ_PECA);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coleta-tent-'));
    let agora = Date.parse('2026-12-19T03:23:00.000Z'), escritas = 0, discoRuim = false;
    const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
    const writeJson = (f, o) => { if (discoRuim) return false; escritas++; fs.writeFileSync(f, JSON.stringify(o)); return true; };
    const CHAVE1 = 'TBX-chave-da-era-UM-0123456789', CHAVE2 = 'TBX-chave-da-era-DOIS-98765432';
    const d = { arquivo: path.join(dir, '_ml-codigo-coleta.json'), readJson, writeJson, agora: () => agora, chave: CHAVE1 };
    const ARQ = cc.arquivoDasTentativas(d);
    assert.strictEqual(ARQ, path.join(dir, '_ml-codigo-coleta-tentativas.json'), 'o arquivo das tentativas mora ao lado do estado da coleta (não é o mesmo)');
    assert.deepStrictEqual(cc.lerTentativas(d), { situacao: 'sem_tentativa', aceita: null, recusada: null, entrega: null }, 'sem nada anotado: sem tentativa');

    /* a recusa: conta as seguidas; o disco só na primeira (e depois de 10 min) */
    assert.deepStrictEqual(cc.anotarTentativa(d, 'chave_errada'), { novidade: true, vezes: 1 });
    agora += 1000; assert.deepStrictEqual(cc.anotarTentativa(d, 'chave_errada'), { novidade: false, vezes: 2 }, 'a 2ª recusa seguida não é novidade (nem log, nem disco)');
    agora += 1000; assert.deepStrictEqual(cc.anotarTentativa(d, 'chave_errada'), { novidade: false, vezes: 3 });
    assert.strictEqual(escritas, 1, 'três recusas seguidas = UMA escrita no disco (quem não tem a chave não faz o disco trabalhar)');
    assert.deepStrictEqual(cc.lerTentativas(d), { situacao: 'recusada', aceita: null, recusada: { em: '2026-12-19T03:23:02.000Z', vezes: 3 }, entrega: null }, 'a memória tem a conta certa, mesmo sem ter ido pro disco');
    agora += cc.TENTATIVA_GRAVA_MS; assert.deepStrictEqual(cc.anotarTentativa(d, 'chave_errada'), { novidade: true, vezes: 4 }, '10 min depois a mesma recusa volta a ser novidade (o disco e o log se atualizam)');
    assert.strictEqual(escritas, 2);
    { const z = readJson(ARQ, null);
      assert.deepStrictEqual([z.ultima, z.aceita, z.recusada, z.entrega], ['recusada', null, { em: new Date(agora).toISOString(), vezes: 4 }, null]); }

    /* a conferência da Central: a chave foi aceita; a entrega não é tocada */
    agora += 5000; assert.deepStrictEqual(cc.anotarTentativa(d, 'chave_conferida'), { novidade: true, vezes: 0 }, 'recusada → aceita é novidade na hora');
    let t = cc.lerTentativas(d);
    assert.ok(t.situacao === 'aceita' && t.aceita.em === new Date(agora).toISOString() && t.entrega === null && t.recusada.vezes === 4, 'a conferência marca a chave como aceita e NÃO inventa uma entrega: ' + JSON.stringify(t));

    /* a entrega que falha fica com o motivo; a que sai apaga o motivo */
    agora += 5000; cc.anotarTentativa(d, 'falha_envio', 'o servidor de e-mail não aceitou: Invalid login: 535');
    t = cc.lerTentativas(d);
    assert.deepStrictEqual(t.entrega, { em: new Date(agora).toISOString(), via: 'falha_envio', erro: 'o servidor de e-mail não aceitou: Invalid login: 535' });
    agora += 5000; cc.anotarTentativa(d, 'chave_conferida');
    assert.strictEqual(cc.lerTentativas(d).entrega.via, 'falha_envio', 'conferir a chave depois NÃO apaga que a última entrega falhou');
    agora += 5000; cc.anotarTentativa(d, 'enviado', null);
    assert.deepStrictEqual(cc.lerTentativas(d).entrega, { em: new Date(agora).toISOString(), via: 'enviado' }, 'a entrega que saiu não carrega erro velho');

    /* recusada DEPOIS de aceita: a conta recomeça do 1 */
    agora += 5000; assert.deepStrictEqual(cc.anotarTentativa(d, 'chave_errada'), { novidade: true, vezes: 1 }, 'a conta das recusas é das SEGUIDAS: depois de uma aceita, recomeça');
    t = cc.lerTentativas(d);
    assert.ok(t.situacao === 'recusada' && t.aceita && t.entrega.via === 'enviado', 'a última aceita e a última entrega continuam guardadas quando a chave passa a ser recusada');
    /* o que se lê é cópia: mexer nela não mexe na anotação */
    t.recusada.vezes = 99; t.entrega.via = 'x';
    assert.ok(cc.lerTentativas(d).recusada.vezes === 1 && cc.lerTentativas(d).entrega.via === 'enviado');
    /* sem motivo não anota nada */
    assert.deepStrictEqual(cc.anotarTentativa(d, ''), { novidade: false, vezes: 0 });
    assert.deepStrictEqual(cc.anotarTentativa(d, null), { novidade: false, vezes: 0 });
    assert.strictEqual(cc.lerTentativas(d).situacao, 'recusada');

    /* o disco: só nomes, datas, motivos e a ERA (o sal e a chave passada por função de mão única) — nunca a chave nem o código */
    const noDisco = readJson(ARQ, null);
    assert.deepStrictEqual(Object.keys(noDisco).sort(), ['aceita', 'entrega', 'era', 'recusada', 'sal', 'ultima']);
    assert.deepStrictEqual([Object.keys(noDisco.aceita), Object.keys(noDisco.recusada).sort(), Object.keys(noDisco.entrega).sort()], [['em'], ['em', 'vezes'], ['em', 'via']]);
    { const txt = fs.readFileSync(ARQ, 'utf8'), em = (c) => [CHAVE1, Buffer.from(CHAVE1).toString(c)].some((v) => txt.includes(v.slice(0, 16)) || txt.includes(v.slice(4, 20)));
      assert.ok(/^[0-9a-f]{24}$/.test(noDisco.sal) && /^[0-9a-f]{24}$/.test(noDisco.era) && !em('hex') && !em('base64'), 'o arquivo não leva a chave, nem pedaço, nem ela escrita de outro jeito (hex, base64)'); }
    /* quem lê recebe só situação, datas e motivos — o sal e a era não saem da peça */
    assert.deepStrictEqual(Object.keys(cc.lerTentativas(d)).sort(), ['aceita', 'entrega', 'recusada', 'situacao']);

    /* REINÍCIO com a MESMA chave (o deploy de todo dia): outra cópia da peça (memória vazia) lê do disco o que a anterior deixou */
    const outraPeca = () => { delete require.cache[ARQ_PECA]; return require(ARQ_PECA); };
    let cc2 = outraPeca();
    assert.deepStrictEqual(cc2.lerTentativas(d), cc.lerTentativas(d), 'depois do reinício com a mesma chave, a anotação é a mesma (o deploy não vira aviso)');

    /* A CHAVE DESTE SERVIÇO FOI TROCADA (Codex #1412 — o caso do dono): a "aceita" de antes não vale pra chave nova. Num
       arquivo só dele: aceita com a chave 1; reinicia com a chave 2 → "chave trocada" (as datas ficam, como história) */
    const dE = { arquivo: path.join(dir, 'era.json'), readJson, writeJson, agora: () => agora, chave: CHAVE1 };
    cc2.anotarTentativa(dE, 'enviado'); const aceitaEm = new Date(agora).toISOString();
    assert.strictEqual(cc2.lerTentativas(dE).situacao, 'aceita');
    const eraUm = readJson(cc2.arquivoDasTentativas(dE), null).era;
    cc2 = outraPeca();
    const dE2 = Object.assign({}, dE, { chave: CHAVE2 });
    assert.deepStrictEqual(cc2.lerTentativas(dE2), { situacao: 'chave_trocada', aceita: { em: aceitaEm }, recusada: null, entrega: { em: aceitaEm, via: 'enviado' } }, 'a chave deste serviço mudou: a aceita de antes vira história, não "ok"');
    assert.strictEqual(cc2.lerTentativas(dE).situacao, 'aceita', 'com a chave de antes (voltou atrás na troca), a anotação volta a valer');
    assert.strictEqual(cc2.lerTentativas(Object.assign({}, dE, { chave: '' })).situacao, 'aceita', 'sem chave neste serviço não há era pra comparar: fica o que está anotado');
    /* a 1ª chegada com a chave nova começa a era do zero: a Toolbox com a chave ANTIGA é recusada — 1 vez, sem "última aceita" */
    agora += 60000; assert.deepStrictEqual(cc2.anotarTentativa(dE2, 'chave_errada'), { novidade: true, vezes: 1 });
    assert.deepStrictEqual(cc2.lerTentativas(dE2), { situacao: 'recusada', aceita: null, recusada: { em: new Date(agora).toISOString(), vezes: 1 }, entrega: { em: aceitaEm, via: 'enviado' } }, 'era nova: a aceita antiga saiu; a última entrega (que é do e-mail, não da chave) fica');
    const eraDois = readJson(cc2.arquivoDasTentativas(dE2), null).era;
    assert.ok(eraDois !== eraUm && /^[0-9a-f]{24}$/.test(eraDois) && readJson(cc2.arquivoDasTentativas(dE2), null).sal === readJson(cc2.arquivoDasTentativas(dE), null).sal, 'a era gravada é a da chave nova (o sal do arquivo é o mesmo)');
    agora += 1000; cc2.anotarTentativa(dE2, 'chave_conferida');
    assert.strictEqual(cc2.lerTentativas(dE2).situacao, 'aceita', 'colada a chave nova na Toolbox, a conferência resolve');
    /* duas empresas com a MESMA chave não têm a mesma era no disco (o sal é de cada arquivo) */
    const dF = { arquivo: path.join(dir, 'era-outra.json'), readJson, writeJson, agora: () => agora, chave: CHAVE2 };
    cc2.anotarTentativa(dF, 'chave_conferida');
    assert.notStrictEqual(readJson(cc2.arquivoDasTentativas(dF), null).era, readJson(cc2.arquivoDasTentativas(dE2), null).era);

    /* o que veio do disco mexido à mão (com o sal e a era certos — o resto torto). Cada caso: anota pela peça, mexe no
       arquivo, e outra cópia da peça lê */
    const doDisco = (nome, mexer) => {
      const dx = { arquivo: path.join(dir, 'disco-' + nome + '.json'), readJson, writeJson, agora: () => agora, chave: CHAVE1 };
      cc2.anotarTentativa(dx, 'enviado'); agora += 1000; cc2.anotarTentativa(dx, 'chave_errada'); agora += 1000;
      const z = readJson(cc2.arquivoDasTentativas(dx), null); mexer(z);
      fs.writeFileSync(cc2.arquivoDasTentativas(dx), typeof z.cru === 'string' ? z.cru : JSON.stringify(z));
      return outraPeca().lerTentativas(dx);
    };
    const NADA = { situacao: 'sem_tentativa', aceita: null, recusada: null, entrega: null };
    /* sem o campo "ultima" (ou com ele torto): vale a data mais nova */
    assert.strictEqual(doDisco('rec-nova', (z) => { z.ultima = 'qualquer'; z.aceita.em = '2026-12-18T02:48:44.391Z'; z.recusada = { em: '2026-12-19T03:23:00.000Z', vezes: 7 }; }).situacao, 'recusada', 'recusa mais nova que a aceita = recusada');
    assert.strictEqual(doDisco('ace-nova', (z) => { delete z.ultima; z.aceita.em = '2026-12-19T03:23:00.000Z'; z.recusada = { em: '2026-12-18T02:48:44.391Z', vezes: 2 }; }).situacao, 'aceita', 'aceita mais nova que a recusa = aceita');
    /* arquivo torto: nada vira tentativa inventada */
    assert.deepStrictEqual(doDisco('lixo', (z) => { z.cru = 'isto não é json'; }), NADA);
    assert.deepStrictEqual(doDisco('lista', (z) => { z.cru = '[1,2]'; }), NADA);
    assert.deepStrictEqual(doDisco('nulo', (z) => { z.cru = 'null'; }), NADA);
    assert.deepStrictEqual(doDisco('datas', (z) => { z.recusada.em = 'ontem'; z.aceita.em = 12345; z.entrega.em = '2026-12-19'; }), NADA, 'data que não é data não vale');
    { const r = doDisco('vezes', (z) => { z.recusada.vezes = '3'; }); assert.ok(r.recusada === null && r.situacao === 'aceita', 'vezes que não é número: a recusa não vale (a aceita, boa, fica)'); }
    /* sem o sal ou sem a era não se sabe de que chave é a anotação: a aceita e a recusa não valem (a entrega, que é do e-mail, fica) */
    for (const [n, mexer] of [['sem-era', (z) => { delete z.era; }], ['sem-sal', (z) => { delete z.sal; }], ['era-torta', (z) => { z.era = 'zz'; }], ['sal-torto', (z) => { z.sal = 12; }]]) {
      const r = doDisco(n, mexer);
      assert.ok(r.situacao === 'sem_tentativa' && r.aceita === null && r.recusada === null && r.entrega && r.entrega.via === 'enviado', n + ': ' + JSON.stringify(r));
    }
    cc2 = outraPeca();

    /* disco que não grava: a anotação segue na memória e ninguém cai */
    const d5 = { arquivo: path.join(dir, 'd.json'), readJson, writeJson, agora: () => agora, chave: CHAVE1 };
    discoRuim = true;
    const logs = []; const logDeAntes = console.log; console.log = (...a) => logs.push(a.join(' '));
    let r5; try { r5 = cc2.anotarTentativa(d5, 'chave_errada'); } finally { console.log = logDeAntes; }
    discoRuim = false;
    assert.ok(r5.novidade === true && cc2.lerTentativas(d5).situacao === 'recusada' && logs.length === 1 && /não consegui gravar/.test(logs[0]) && !fs.existsSync(cc2.arquivoDasTentativas(d5)), 'disco fora: fica na memória, com uma linha no log');

    /* onde mora o estado de uma empresa: a peça é quem diz (a rota e o conferidor leem do mesmo lugar) */
    const pecas = { CACHE_DIR: dir, readJson, writeJson };
    const de = cc2.estadoDaEmpresa(pecas, CHAVE1);
    assert.ok(de.arquivo === path.join(dir, '_ml-codigo-coleta.json') && de.readJson === readJson && de.writeJson === writeJson && de.chave === CHAVE1 && cc2.estadoDaEmpresa(pecas).chave === '');
    assert.deepStrictEqual(cc2.lerTentativas(de), cc2.lerTentativas(d), 'o estado montado pela peça é o mesmo arquivo que a rota sempre usou');
    /* a lista do conferidor: as empresas do contrato com o checkout DE PÉ, pelo nome, em ordem — mesmo sem a rota delas ter
       sido chamada. Quem está de pé, quem diz é quem chama (os módulos que o processo carregou): sem isso, recusa */
    const CE = require('../lib/checkout/config-empresa');
    const ativas = require('../lib/empresas/registro').carregar({ servico: 'mover-pedidos' }).ativas();
    const modulos = ativas.map((e) => CE.configCheckout(e.id).modulo);
    assert.throws(() => cc2.tentativasDasEmpresas(), /faltam os módulos de pé/);
    assert.throws(() => cc2.tentativasDasEmpresas({}), /faltam os módulos de pé/);
    const lista = cc2.tentativasDasEmpresas({ modulos, chave: CHAVE1 });
    assert.deepStrictEqual(lista.map((x) => x.nome), ativas.map((e) => e.nome).sort(), 'uma entrada por empresa com o checkout de pé, em ordem de nome');
    for (const x of lista) assert.ok(['sem_tentativa', 'aceita', 'recusada', 'chave_trocada'].includes(x.situacao) && x.empresa && 'aceita' in x && 'recusada' in x && 'entrega' in x, JSON.stringify(x));
    /* CHECKOUT DESLIGADO (Codex #1412 — SKIP_EMPRESAS=good, ou o checkout dela pulado): a empresa segue no contrato e a pasta
       segue no disco, mas a rota não existe — ela não entra na lista (não se manda o dono atrás de uma rota desligada) */
    const semUma = modulos.filter((m) => m !== 'good-checkout-offline');
    assert.deepStrictEqual(cc2.tentativasDasEmpresas({ modulos: semUma, chave: CHAVE1 }).map((x) => x.empresa).sort(), ativas.map((e) => e.id).filter((id) => id !== 'good').sort(), 'o checkout desligado fica de fora');
    assert.deepStrictEqual(cc2.tentativasDasEmpresas({ modulos: [], chave: CHAVE1 }), []);
    assert.deepStrictEqual(cc2.tentativasDasEmpresas({ modulos: new Set(modulos.map((m) => m.toUpperCase()).concat([null, 'ponto'])), chave: CHAVE1 }).length, ativas.length, 'os módulos chegam como o orquestrador tem (qualquer lista; outros módulos no meio)');
    /* EMPRESA NOVA, só no contrato (o checkout dela é montado pela fábrica — lib/checkout/montar-checkout-empresa —, sem pasta):
       com o checkout de pé, ela entra sozinha, lida da pasta do cache DELA (a regra única da fábrica: <PREFIXO>CACHE_DIR);
       com o checkout dela fora dos módulos de pé, fica de fora; e as outras continuam saindo do mesmo jeito */
    const real = require('../lib/empresas/registro').carregar({ servico: 'mover-pedidos' });
    const comQuarta = Object.assign(Object.create(real), {
      ativas: () => real.ativas().concat([{ id: 'quartaloja', nome: 'Quarta Loja', prefixoEnv: 'QUARTA_' }]),
      normalizar: (x) => (x === 'quartaloja' ? 'quartaloja' : real.normalizar(x)),
      obter: (x) => (x === 'quartaloja' ? { id: 'quartaloja', nome: 'Quarta Loja', prefixoEnv: 'QUARTA_' } : real.obter(x)),
    });
    const moduloDaQuarta = CE.configCheckout('quartaloja', { registro: comQuarta }).modulo;
    const modulos4 = modulos.concat([moduloDaQuarta]);
    const cacheDaQuarta = fs.mkdtempSync(path.join(os.tmpdir(), 'coleta-quarta-'));
    const envAntes = process.env.QUARTABKP_CACHE_DIR; process.env.QUARTABKP_CACHE_DIR = cacheDaQuarta;
    try {
      assert.strictEqual(require('../lib/checkout/montar-checkout-empresa').cacheDirDe('quartaloja', { registro: comQuarta }), cacheDaQuarta, 'a pasta do cache da empresa nova é a da regra da fábrica');
      const nomes = (l) => l.map((x) => [x.nome, x.situacao]);
      const esperado = (sit) => ativas.map((e) => e.nome).concat(['Quarta Loja']).sort().map((n) => [n, n === 'Quarta Loja' ? sit : 'sem_tentativa']);
      /* as três: como o teste roda sem o disco delas, todas "sem tentativa" (o que importa aqui é quem entra na lista) */
      assert.deepStrictEqual(nomes(cc2.tentativasDasEmpresas({ registro: comQuarta, modulos: modulos4, chave: CHAVE1 })), esperado('sem_tentativa'), 'com o checkout de pé, a empresa nova entra (sem pasta nenhuma)');
      cc2.anotarTentativa({ arquivo: path.join(cacheDaQuarta, '_ml-codigo-coleta.json'), readJson, writeJson, agora: () => agora, chave: CHAVE1 }, 'chave_errada');
      assert.deepStrictEqual(nomes(cc2.tentativasDasEmpresas({ registro: comQuarta, modulos: modulos4, chave: CHAVE1 })), esperado('recusada'), 'a anotação que a rota dela fizer é a que o conferidor lê (o mesmo arquivo)');
      cc2 = outraPeca();
      assert.deepStrictEqual(nomes(cc2.tentativasDasEmpresas({ registro: comQuarta, modulos: modulos4, chave: CHAVE1 })), esperado('recusada'), '…e depois do reinício, lida do disco dela');
      assert.deepStrictEqual(cc2.tentativasDasEmpresas({ registro: comQuarta, modulos, chave: CHAVE1 }).map((x) => x.nome), ativas.map((e) => e.nome).sort(), 'com o checkout dela fora dos módulos de pé, ela fica de fora');
    } finally { if (envAntes == null) delete process.env.QUARTABKP_CACHE_DIR; else process.env.QUARTABKP_CACHE_DIR = envAntes; }
    /* …e a empresa COM pasta é lida pelas peças da pasta dela (o `base.js`), não pela regra da fábrica */
    const raizFalsa = fs.mkdtempSync(path.join(os.tmpdir(), 'coleta-raiz-'));
    { const cache = path.join(raizFalsa, moduloDaQuarta, 'cache-proprio'); fs.mkdirSync(cache, { recursive: true });
      cc2.anotarTentativa({ arquivo: path.join(cache, '_ml-codigo-coleta.json'), readJson, writeJson, agora: () => agora, chave: CHAVE1 }, 'chave_conferida');
      fs.writeFileSync(path.join(raizFalsa, moduloDaQuarta, 'base.js'), "const fs = require('fs');\nmodule.exports = { CACHE_DIR: " + JSON.stringify(cache) + ", readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, writeJson: () => true };\n");
      cc2 = outraPeca();
      const l = cc2.tentativasDasEmpresas({ registro: comQuarta, raiz: raizFalsa, modulos: [moduloDaQuarta], chave: CHAVE1 });
      assert.deepStrictEqual(l.map((x) => [x.empresa, x.situacao]), [['quartaloja', 'aceita']], 'com a pasta, valem as peças da pasta'); }
    delete require.cache[ARQ_PECA];
  }

  /* ── 2) o servidor de verdade ── */
  const PORTA = await portaDeTeste(), PSMTP = await portaDeTeste();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coleta-tent-srv-'));
  const ADM = 'adm-teste-coleta-0123456789', CERTA = 'tbx-CERTA-coleta-0123456789', ERRADA = 'tbx-ERRADA-coleta-987654321', NOVA = 'tbx-NOVA-coleta-5544332211';
  const env = Object.assign({}, process.env, { PORT: String(PORTA), ADMIN_KEY: ADM, TOOLBOX_KEY: CERTA, ML_FULL_DIR: tmp + '/mlf', ML_FULL_CONF_ARQ: tmp + '/mlf.json',
    GIRABKP_CACHE_DIR: tmp + '/g', AMBBKP_CACHE_DIR: tmp + '/a', GOODBKP_CACHE_DIR: tmp + '/o',
    AMBBKP_SMTP_HOST: '127.0.0.1', AMBBKP_SMTP_PORT: String(PSMTP), AMBBKP_EMAIL_USER: 'loja@teste.local', AMBBKP_EMAIL_PASS: 'senha-do-email-coleta-0123', AMBBKP_EMAIL_DEST: 'estoque@teste.local' });
  for (const k of ['SHOPEE_SYNC_KEY', 'GBO_SHOPEE_SYNC_KEY', 'AMBBKP_SHOPEE_SYNC_KEY', 'GOODBKP_SHOPEE_SYNC_KEY', 'DEVOLUCOES_KEY', 'DEVOLUCOES_URL']) delete env[k];   /* o conferidor não sai perguntando a ninguém no teste */
  for (const k of Object.keys(env)) if (/^EXPEDICAO_(KEY|URL)_/.test(k)) delete env[k];
  const LOG = tmp + '/mover.log';
  let srv = null;
  const subir = async () => {
    const saida = fs.openSync(LOG, 'a');
    srv = spawn(process.execPath, ['index.js'], { cwd: raiz, stdio: ['ignore', saida, saida], env });
    for (let i = 0; i < 120; i++) { await new Promise((ok) => setTimeout(ok, 500)); if ((await pedir('GET', '/comum/nav.js')).st === 200) return; }
    throw new Error('o servidor não subiu');
  };
  const parar = () => new Promise((ok) => { if (!srv) return ok(); srv.once('exit', () => ok()); try { srv.kill('SIGKILL'); } catch (e) { ok(); } });
  function pedir(metodo, caminho, headers, corpo) {
    return new Promise((ok) => {
      const dados = corpo == null ? null : Buffer.from(typeof corpo === 'string' ? corpo : JSON.stringify(corpo));   /* texto = o corpo cru (pra mandar um torto) */
      const h = Object.assign({}, headers || {}, dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {});
      const rq = http.request({ host: '127.0.0.1', port: PORTA, path: caminho, method: metodo, headers: h }, (r) => { let b = ''; r.on('data', (c) => { b += c; }); r.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) { j = null; } ok({ st: r.statusCode, b, j }); }); });
      rq.on('error', () => ok({ st: 0, b: '', j: null })); rq.setTimeout(30000, () => { rq.destroy(); ok({ st: 0, b: 'timeout', j: null }); });
      if (dados) rq.write(dados);
      rq.end();
    });
  }
  /* o servidor de e-mail de mentira (o mínimo do SMTP): guarda o que chega */
  const caixa = [];
  const smtp = net.createServer((s) => {
    let buf = '', emDados = false, msg = { para: [] };
    s.write('220 teste ESMTP\r\n');
    s.on('data', (c) => {
      buf += c.toString('utf8');
      for (;;) {
        if (emDados) { const i = buf.indexOf('\r\n.\r\n'); if (i < 0) return; msg.corpo = buf.slice(0, i); buf = buf.slice(i + 5); emDados = false; caixa.push(msg); msg = { para: [] }; s.write('250 ok\r\n'); continue; }
        const i = buf.indexOf('\r\n'); if (i < 0) return;
        const l = buf.slice(0, i); buf = buf.slice(i + 2);
        if (/^EHLO|^HELO/i.test(l)) s.write('250-teste\r\n250 AUTH PLAIN\r\n');
        else if (/^AUTH PLAIN/i.test(l)) s.write('235 ok\r\n');
        else if (/^RCPT TO/i.test(l)) { msg.para.push(l.replace(/^RCPT TO:\s*/i, '')); s.write('250 ok\r\n'); }
        else if (/^DATA/i.test(l)) { emDados = true; s.write('354 manda\r\n'); }
        else if (/^QUIT/i.test(l)) { s.write('221 tchau\r\n'); s.end(); }
        else s.write('250 ok\r\n');
      }
    });
    s.on('error', () => {});
  });
  const A = '/amb-checkout-offline/ml-codigo-coleta', G = '/girassol-backup-offline/ml-codigo-coleta';
  const estado = async (rota) => { const r = await pedir('GET', rota, { 'x-admin-key': ADM }); assert.strictEqual(r.st, 200, rota + ' (admin): ' + r.st + ' ' + r.b.slice(0, 120)); return r.j; };
  const lista = async () => { const r = await pedir('GET', '/amb-checkout-offline/lista', { 'x-admin-key': ADM }); assert.strictEqual(r.st, 200, '/lista: ' + r.st + ' ' + r.b.slice(0, 160)); return r.j; };
  const chaves = async () => { const r = await pedir('GET', '/diagnostico/chaves', { 'x-admin-key': ADM }); assert.strictEqual(r.st, 200, '/diagnostico/chaves: ' + r.st + ' ' + r.b.slice(0, 160)); return r.j; };
  const daToolbox = (r, nome) => r.itens.find((i) => i.variavel === 'TOOLBOX_KEY na Toolbox da ' + nome);
  const vistas = [];   /* tudo o que o servidor respondeu: no fim, nada pode levar chave */
  const guarda = (r) => { vistas.push(r.b); return r; };
  try {
    await subir();
    /* ninguém tentou ainda: as três empresas aparecem como "sem tentativa" (não conferida ≠ tudo certo) */
    let r = await chaves(); vistas.push(JSON.stringify(r));
    for (const nome of ['AMBTotal', 'GOOD Import (GIMPO)', 'Magazine Girassol']) {
      const i = daToolbox(r, nome);
      assert.ok(i && i.estado === 'sem_tentativa' && i.destino === 'mover-pedidos-aguardando-x-atendido' && i.variavel_la === 'TOOLBOX_KEY' && /Vendas do Mercado Livre/.test(i.o_que_fazer), nome + ': ' + JSON.stringify(i));
      assert.deepStrictEqual(Object.keys(i).sort(), ['destino', 'estado', 'o_que_fazer', 'servico', 'variavel', 'variavel_la'], 'o item só tem nomes e texto');
    }
    assert.ok(r.tudo_certo === false && /Sem tentativa ainda \(não conferida\): TOOLBOX_KEY na Toolbox da AMBTotal, TOOLBOX_KEY na Toolbox da GOOD Import \(GIMPO\), TOOLBOX_KEY na Toolbox da Magazine Girassol\./.test(r.resumo), 'o resumo diz quem ainda não foi conferido: ' + r.resumo);
    assert.ok(r.daqui_nao_da_pra_ver.some((x) => /outras chaves guardadas na Toolbox/.test(x)) && !r.daqui_nao_da_pra_ver.some((x) => x === 'As chaves guardadas na Toolbox (em cada navegador).'), 'a TOOLBOX_KEY saiu do "daqui não dá pra ver"');
    let e = await estado(A);
    assert.deepStrictEqual(e.tentativas, { situacao: 'sem_tentativa', aceita: null, recusada: null, entrega: null });

    /* CHAVE ERRADA (o caso do dono): 401, anotada, três vezes; sem o header não conta */
    for (let i = 0; i < 3; i++) { r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': ERRADA }, { codigo: 'AB12CD34', origem: 'pagina_vendas' })); assert.ok(r.st === 401 && r.j.via === 'chave_errada', 'chave errada: ' + r.st + ' ' + r.b); }
    r = guarda(await pedir('POST', A, {}, { codigo: 'AB12CD34' })); assert.ok(r.st === 401 && r.j.via === 'chave_errada', 'sem o header continua 401');
    e = await estado(A); vistas.push(JSON.stringify(e));
    assert.ok(e.tentativas.situacao === 'recusada' && e.tentativas.recusada.vezes === 3 && e.tentativas.aceita === null && e.tentativas.entrega === null, 'três recusas anotadas (o pedido sem o header não é a Toolbox e não conta): ' + JSON.stringify(e.tentativas));
    assert.deepStrictEqual(e.estado, {}, 'a recusa não mexe no estado do dia');
    assert.strictEqual(caixa.length, 0);
    r = await chaves(); vistas.push(JSON.stringify(r));
    let amb = daToolbox(r, 'AMBTotal');
    assert.ok(amb.estado === 'recusada' && amb.servico === 'Toolbox — navegador da AMBTotal' && /3 vezes seguidas/.test(amb.o_que_fazer) && /Render → mover-pedidos-aguardando-x-atendido → Environment/.test(amb.o_que_fazer) && /"TOOLBOX_KEY — código da coleta ML"/.test(amb.o_que_fazer) && !/a última aceita/.test(amb.o_que_fazer), 'recusada, com de onde copiar e onde colar: ' + JSON.stringify(amb));
    assert.ok(daToolbox(r, 'GOOD Import (GIMPO)').estado === 'sem_tentativa' && daToolbox(r, 'Magazine Girassol').estado === 'sem_tentativa', 'a recusa da AMB não vira recusa das outras');
    assert.ok(r.tudo_certo === false && /^TROCAR: TOOLBOX_KEY na Toolbox da AMBTotal — veja "o_que_fazer" de cada uma\./.test(r.resumo), 'o resumo manda trocar, pelo nome: ' + r.resumo);

    /* A CONFERÊNCIA DA CENTRAL: a chave certa, sem código — responde na hora, sem e-mail, sem tocar no estado do dia */
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': CERTA }, { conferir: true }));
    assert.ok(r.st === 200 && r.j.ok === true && r.j.via === 'chave_conferida' && Object.keys(r.j).join() === 'ok,via,entrega' && Object.keys(r.j.entrega).join() === 'hoje,ultimo_dia,ultima_em,esperando', 'a conferência: ' + r.st + ' ' + r.b);
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': ERRADA }, { conferir: true })); assert.ok(r.st === 401 && r.j.via === 'chave_errada', 'a conferência com a chave errada é recusada como qualquer pedido');
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': CERTA }, { conferir: true })); assert.strictEqual(r.st, 200);
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': CERTA }, { conferir: 'true', codigo: '' })); assert.ok(r.st === 400 && r.j.via === 'codigo_invalido', 'só `conferir: true` (booleano) é conferência; o resto segue o caminho do código: ' + r.b);
    e = await estado(A);
    assert.ok(e.tentativas.situacao === 'aceita' && e.tentativas.entrega.via === 'codigo_invalido' && caixa.length === 0, JSON.stringify(e.tentativas));
    assert.deepStrictEqual(e.estado, {}, 'a conferência não mexe no estado do dia');
    r = await chaves(); amb = daToolbox(r, 'AMBTotal');
    assert.ok(amb.estado === 'ok' && /mandou a chave certa em \d\d\/\d\d às \d\d:\d\d\./.test(amb.o_que_fazer), 'depois da conferência: ok (o código inválido não é "o e-mail não saiu"): ' + JSON.stringify(amb));

    /* 27/12: o checkout mostra o código de hoje com ou sem e-mail; chave errada, conferência e código torto não põem nada lá */
    let l = await lista(); assert.ok(l.coleta_ml && l.coleta_ml.codigo === null && l.coleta_ml.dia === new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), JSON.stringify(l.coleta_ml));
    /* O E-MAIL FORA: a chave está certa e o código não sai — fica dito, com o motivo */
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': CERTA }, { codigo: 'AB12CD34', origem: 'pagina_vendas' }));
    assert.ok(r.st === 502 && r.j.via === 'falha_envio', 'sem servidor de e-mail: ' + r.st + ' ' + r.b);
    e = await estado(A); vistas.push(JSON.stringify(e));
    assert.ok(e.tentativas.situacao === 'aceita' && e.tentativas.entrega.via === 'falha_envio' && /^o servidor de e-mail \(127\.0\.0\.1, porta \d+\) não atendeu: .* · o código ficou guardado aqui e eu tento de novo sozinho$/.test(e.tentativas.entrega.erro) && r.j.na_fila === true, JSON.stringify(e.tentativas));
    /* 27/12: o que não foi por e-mail fica na fila — a Central sabe por quê e a que horas volta (sem o código), e o checkout mostra o código */
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': CERTA }, { conferir: true })); assert.ok(r.j.entrega.ultimo_dia === null && r.j.entrega.esperando.tentativas === 1 && Date.parse(r.j.entrega.esperando.proxima_em) > Date.now() && !/AB12CD34/.test(r.b), r.b);
    l = await lista(); assert.ok(l.coleta_ml.codigo === 'AB12CD34' && Object.keys(l.coleta_ml).join() === 'dia,codigo', JSON.stringify(l.coleta_ml));
    r = await chaves(); vistas.push(JSON.stringify(r)); amb = daToolbox(r, 'AMBTotal');
    assert.ok(amb.estado === 'entrega_falhou' && /A chave está certa/.test(amb.o_que_fazer) && /não saiu: o servidor de e-mail \(127/.test(amb.o_que_fazer), 'chave certa, e-mail fora: ' + JSON.stringify(amb));
    assert.ok(r.tudo_certo === false && /Chave certa, mas o código da coleta NÃO saiu: TOOLBOX_KEY na Toolbox da AMBTotal — veja "o_que_fazer"\./.test(r.resumo), r.resumo);

    /* O E-MAIL DE PÉ: enviado, e o item volta a ok */
    await new Promise((ok) => smtp.listen(PSMTP, '127.0.0.1', ok));
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': CERTA }, { codigo: 'AB12CD34', origem: 'pagina_vendas' }));
    assert.ok(r.st === 200 && r.j.via === 'enviado' && caixa.length === 1 && /estoque@teste\.local/.test(caixa[0].para.join()), 'com o e-mail de pé: ' + r.st + ' ' + r.b);
    e = await estado(A);
    assert.ok(e.tentativas.entrega.via === 'enviado' && !('erro' in e.tentativas.entrega) && e.estado.enviados.length === 1);
    l = await lista(); assert.strictEqual(l.coleta_ml.codigo, 'AB12CD34', 'saiu por e-mail: continua no checkout (o dono: "não só mandar email")');
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': CERTA }, { conferir: true })); assert.ok(r.j.entrega.esperando === null && r.j.entrega.ultimo_dia === r.j.entrega.hoje && Math.abs(Date.now() - Date.parse(r.j.entrega.ultima_em)) < 60000, r.b);
    r = await chaves();
    assert.strictEqual(daToolbox(r, 'AMBTotal').estado, 'ok');
    /* um corpo que não é JSON, com a chave certa: o servidor lê como vazio — código inválido, nada enviado, e-mails na mesma */
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': CERTA }, '{"codigo": "AB12'));
    assert.ok(r.st === 400 && r.j.via === 'codigo_invalido' && caixa.length === 1, 'corpo torto: ' + r.st + ' ' + r.b);
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': CERTA }, { codigo: 'AB12CD34', origem: 'pagina_vendas' })); assert.ok(r.st === 200 && r.j.via === 'ja_enviado', r.b);

    /* a chave volta a ser recusada: a conta recomeça, e o texto lembra quando foi a última aceita. A Girassol tem a dela. */
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': ERRADA }, { codigo: 'ZZ99YY88' })); assert.strictEqual(r.st, 401);
    r = guarda(await pedir('POST', G, { 'X-Toolbox-Key': ERRADA }, { codigo: 'ZZ99YY88' })); assert.strictEqual(r.st, 401);
    r = guarda(await pedir('POST', G, { 'X-Toolbox-Key': ERRADA }, { codigo: 'ZZ99YY88' })); assert.strictEqual(r.st, 401);
    r = await chaves(); vistas.push(JSON.stringify(r)); amb = daToolbox(r, 'AMBTotal');
    assert.ok(amb.estado === 'recusada' && /\(1 vez seguida; a última em /.test(amb.o_que_fazer) && /a última aceita foi em \d\d\/\d\d às \d\d:\d\d/.test(amb.o_que_fazer), JSON.stringify(amb));
    assert.ok(daToolbox(r, 'Magazine Girassol').estado === 'recusada' && /2 vezes seguidas/.test(daToolbox(r, 'Magazine Girassol').o_que_fazer) && daToolbox(r, 'GOOD Import (GIMPO)').estado === 'sem_tentativa', 'cada empresa tem a sua anotação');
    assert.ok(/^TROCAR: TOOLBOX_KEY na Toolbox da AMBTotal, TOOLBOX_KEY na Toolbox da Magazine Girassol — /.test(r.resumo), r.resumo);
    const antes = (await estado(A)).tentativas;

    /* REINÍCIO (o deploy): a anotação continua lá */
    await parar(); await subir();
    e = await estado(A);
    assert.deepStrictEqual(e.tentativas, antes, 'depois de reiniciar, a última tentativa da AMB é a mesma');
    assert.strictEqual((await estado(G)).tentativas.situacao, 'recusada');
    assert.strictEqual(daToolbox(await chaves(), 'AMBTotal').estado, 'recusada');

    /* A TOOLBOX_KEY DESTE SERVIÇO É TROCADA (o que o dono fez — Codex #1412): reinicia com a chave NOVA. O que estava
       anotado era da chave de antes: ninguém fica "ok" de herança, e o aviso sai ANTES de qualquer Toolbox tentar */
    await parar(); env.TOOLBOX_KEY = NOVA; await subir();
    e = await estado(A); vistas.push(JSON.stringify(e));
    assert.ok(e.tentativas.situacao === 'chave_trocada' && e.tentativas.aceita && e.tentativas.entrega.via === 'ja_enviado', 'depois da troca da chave: ' + JSON.stringify(e.tentativas));
    r = await chaves(); vistas.push(JSON.stringify(r)); amb = daToolbox(r, 'AMBTotal');
    assert.ok(amb.estado === 'sem_tentativa' && /foi TROCADA depois da última vez que a Toolbox desse navegador falou com ele \(aceita em \d\d\/\d\d às \d\d:\d\d, com a chave de antes\)/.test(amb.o_que_fazer) && /Render → mover-pedidos-aguardando-x-atendido → Environment/.test(amb.o_que_fazer), 'a AMB, que estava aceita com a chave de antes: ' + JSON.stringify(amb));
    assert.ok(/\(recusada em \d\d\/\d\d às \d\d:\d\d, com a chave de antes\)/.test(daToolbox(r, 'Magazine Girassol').o_que_fazer) && /Ainda não vi a Toolbox/.test(daToolbox(r, 'GOOD Import (GIMPO)').o_que_fazer), 'a Girassol (só recusas, com a chave de antes) e a GOOD (nunca tentou)');
    assert.ok(r.tudo_certo === false && /Sem tentativa ainda \(não conferida\): TOOLBOX_KEY na Toolbox da AMBTotal, TOOLBOX_KEY na Toolbox da GOOD Import \(GIMPO\), TOOLBOX_KEY na Toolbox da Magazine Girassol\./.test(r.resumo) && !/TROCAR/.test(r.resumo), r.resumo);
    /* a Toolbox da AMB ainda com a chave ANTIGA (a que era a certa): recusada — a conta começa do 1, sem "última aceita" */
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': CERTA }, { codigo: 'QQ11WW22' })); assert.ok(r.st === 401 && r.j.via === 'chave_errada');
    amb = daToolbox(await chaves(), 'AMBTotal');
    assert.ok(amb.estado === 'recusada' && /\(1 vez seguida; a última em /.test(amb.o_que_fazer) && !/a última aceita/.test(amb.o_que_fazer), JSON.stringify(amb));
    /* colada a chave nova na Toolbox: a conferência resolve */
    r = guarda(await pedir('POST', A, { 'X-Toolbox-Key': NOVA }, { conferir: true })); assert.ok(r.st === 200 && r.j.via === 'chave_conferida');
    assert.strictEqual(daToolbox(await chaves(), 'AMBTotal').estado, 'ok');

    /* O CHECKOUT DE UMA EMPRESA DESLIGADO (SKIP_EMPRESAS=good — Codex #1412): ela não entra na conferência; as outras, sim */
    await parar(); env.SKIP_EMPRESAS = 'good'; await subir();
    r = await chaves(); vistas.push(JSON.stringify(r));
    assert.ok(daToolbox(r, 'GOOD Import (GIMPO)') === undefined && daToolbox(r, 'AMBTotal').estado === 'ok' && daToolbox(r, 'Magazine Girassol').estado === 'sem_tentativa' && !/GOOD/.test(r.resumo), 'empresa desligada não é cobrada: ' + r.resumo);

    /* o log: UMA linha por empresa pra sequência de recusas (não uma por pedido), e nada de chave em lugar nenhum */
    await parar(); srv = null;
    const log = fs.readFileSync(LOG, 'utf8');
    const linhas = log.split('\n').filter((l) => /\[COLETA (amb|girassol)\] chave_errada/.test(l));
    assert.deepStrictEqual(linhas.map((l) => /\[COLETA (\w+)\] chave_errada — a Toolbox mandou uma chave diferente da TOOLBOX_KEY deste serviço \((\d+) seguidas?\)/.exec(l).slice(1, 3).join(':')), ['amb:1', 'amb:1', 'amb:1', 'girassol:1', 'amb:1'],
      'recusas no log: a 1ª de cada SEQUÊNCIA (a AMB teve quatro sequências em seis recusas; a Girassol, uma em duas), não uma linha por pedido: ' + JSON.stringify(linhas));
    for (const [nome, v] of [['a TOOLBOX_KEY', CERTA], ['a TOOLBOX_KEY nova', NOVA], ['a chave errada que veio', ERRADA], ['a ADMIN_KEY', ADM], ['a senha do e-mail', env.AMBBKP_EMAIL_PASS]]) {
      assert.ok(!log.includes(v), 'o log levou ' + nome);
      for (const b of vistas) assert.ok(!b.includes(v), 'uma resposta levou ' + nome + ': ' + b.slice(0, 160));
    }
    for (const arq of [tmp + '/a/_ml-codigo-coleta-tentativas.json', tmp + '/g/_ml-codigo-coleta-tentativas.json']) {
      const t = fs.readFileSync(arq, 'utf8');
      assert.ok(!t.includes(CERTA) && !t.includes(NOVA) && !t.includes(ERRADA) && !t.includes(CERTA.slice(4, 16)) && !t.includes(NOVA.slice(4, 16)) && !/ZZ99YY88|AB12CD34|QQ11WW22/.test(t), 'o arquivo das tentativas levou chave ou código: ' + arq);
    }
    console.log('ok — código da coleta: cada chegada à rota fica anotada (chave aceita / recusada / no que deu a entrega), sem chave nem código, com o disco e o log poupados; a conferência da Central responde sem mandar e-mail; e o /diagnostico/chaves diz por empresa se a Toolbox está com a chave certa — e se o e-mail não saiu');
  } finally { await parar(); try { smtp.close(); } catch (e2) { /* nunca ouviu */ } }
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
