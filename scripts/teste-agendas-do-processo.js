'use strict';
/* 28/12/2026 — NO DEPLOY NADA NOVO COMEÇA, E O QUE JÁ RODA É ESPERADO E DITO (auditoria do Codex A155, lib/agendas-do-processo).
   A  a peça, com o contexto-fundo e o encerramento de produção: um segundo antes dos disparos, com outra rotina rodando, a parada solta os relógios; o que já
      começou conta como em curso até a promessa acabar, e sai em "cortadas" se não deu tempo;
   B  a série do ML Full: larga no pedaço em que está, sem dizer que terminou, e o serviço que sobe retoma; esperando entre pedaços não segura o deploy;
   C  as voltas que passam por várias empresas (canário, TikTok, coletas, notas do Magalu) não começam a próxima;
   D  o código: temporizador novo solto que dispara trabalho é acusado aqui. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const raiz = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agendas-'));
process.env.ENCERRAMENTO_FILE = path.join(dir, 'enc.json'); process.env.ML_FULL_DIR = path.join(dir, 'ml'); process.env.ML_FULL_EXPEDIENTE = 'off'; process.env.MAGALU_DATA_DIR = path.join(dir, 'mag'); process.env.CANARIO_TOKENS_FILE = path.join(dir, 'canario.json');
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
let fim = false; process.exitCode = 1; process.on('exit', () => { if (!fim) console.error('FALHOU: o teste não chegou ao fim'); });
const vira = async (n) => { for (let i = 0; i < (n || 5); i++) await new Promise((s) => setImmediate(s)); };
/* um "processo" novo: os módulos do repositório renascem (a porta do encerramento, fechada, não reabre) */
const renasce = () => { for (const k of Object.keys(require.cache)) if (k.startsWith(raiz) && !k.includes('node_modules') && k !== __filename) delete require.cache[k]; };
const calado = async (f) => { const g = [console.log, console.error, console.warn], l = []; console.log = console.error = console.warn = (...x) => l.push(x.join(' ')); try { await f(l); } finally { [console.log, console.error, console.warn] = g; } return l; };

(async () => {
  /* ═══ A ═══ */
  {
    renasce(); const F = require('../lib/checkout/contexto-fundo'), A = require('../lib/agendas-do-processo'), E = require('../lib/encerramento');
    /* o relógio de mentira: anda e dispara o que venceu */
    let t = 0, n = 0; const rel = new Map(), poe = (f, ms, cada) => { const x = { id: ++n, f, em: t + ms, cada: cada ? ms : 0, unref() { x.solto = true; } }; rel.set(x.id, x); return x; };
    const anda = async (ms) => { const ate = t + ms; for (;;) { const p = [...rel.values()].filter((x) => x.em <= ate).sort((a, b) => a.em - b.em)[0]; if (!p) break; t = p.em; if (p.cada) p.em += p.cada; else rel.delete(p.id); p.f(); await vira(); } t = ate; };
    const crons = [], P = A.criar({ setTimeout: (f, ms) => poe(f, ms), setInterval: (f, ms) => poe(f, ms, true), clearTimeout: (x) => rel.delete(x.id), clearInterval: (x) => rel.delete(x.id), cron: { schedule: (e, f, op) => { const c = { e, f, op, parado: false, stop() { c.parado = true; } }; crons.push(c); return c; } } });
    const fez = []; let solta;
    P.depoisDe('retomada', 1000, () => { fez.push('retomada'); }); P.aCada('coletas', 1000, () => { fez.push('coletas'); }, { unref: true }); P.noHorario('vigia', '0 3 * * *', () => { fez.push('vigia'); }, { timezone: 'X' });
    P.depoisDe('longa', 500, () => new Promise((s) => { fez.push('longa'); solta = s; }));
    assert.deepStrictEqual([crons[0].e, crons[0].op, [...rel.values()].map((x) => !!x.solto)], ['0 3 * * *', { timezone: 'X' }, [false, true, false]]);
    /* sem parada nenhuma, tudo dispara; o erro (na hora ou na promessa) vai pro log e não derruba; o que já disparou não fica marcado */
    const Q = A.criar({ setTimeout: (f) => ({ f }), cron: { schedule: (e, f) => ({ f, stop() { throw new Error('não para'); } }) } }), viu = [];
    let l = await calado(async () => { await Q.depoisDe('a', 1, () => { viu.push('a'); return 7; }).f(); await Q.depoisDe('b', 1, () => { throw new Error('na hora'); }).f(); await Q.depoisDe('c', 1, async () => { throw new Error('depois'); }).f(); Q.noHorario('d', 'x', () => {}); Q.depoisDe('e', 1, () => {}); assert.deepStrictEqual(Q.parar(), ['d', 'e']); assert.deepStrictEqual(Q.parar(), []); });
    assert.ok(viu.length === 1 && l.some((x) => /\[agendas\] b: na hora/.test(x)) && l.some((x) => /\[agendas\] c: depois/.test(x)) && l.some((x) => /parar d: não para/.test(x)), l.join('\n')); assert.deepStrictEqual(F.emCurso(), []);
    /* a rotina longa começou; aos 900 ms (a 100 dos outros disparos) chega o sinal, com ela e mais uma de fundo rodando */
    await anda(900); assert.deepStrictEqual([fez, F.emCurso().map((x) => x.servico)], [['longa'], ['longa']]); let soltaF; F.emFundo('amb.ciclo', () => new Promise((s) => { soltaF = s; }));
    const saiu = [], enc = E.criar({ server: { close: (f) => f() }, sair: (c) => saiu.push(c), log() {}, prazoMs: 20000, passoMs: 250, agora: () => t, uptime: () => 1, esperar: async (ms) => { await anda(ms); if (t > 5900) soltaF(); await vira(); } });
    enc.registrarParada('agendas do processo', () => { P.parar(); }); const r = await enc.encerrar('SIGTERM');
    assert.deepStrictEqual([fez, r.agendas_paradas, r.terminaram_a_tempo, r.cortadas.map((x) => x.servico), r.esperou_ms, saiu, crons[0].parado, rel.size], [['longa'], ['agendas do processo'], ['amb.ciclo'], ['longa'], 20000, [0], true, 0], 'nada novo começou, a que acabou a tempo e a cortada estão no registro');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(process.env.ENCERRAMENTO_FILE, 'utf8')).cortadas.map((x) => x.servico), ['longa']);
    /* mesmo o disparo que escapou da parada (cron que tocou no mesmo instante) não começa */
    l = await calado(async () => { crons[0].f(); await vira(); }); assert.deepStrictEqual([fez, l.length], [['longa'], 1]); assert.ok(/vigia: não começa/.test(l[0])); solta(); await vira(); assert.deepStrictEqual(F.emCurso(), []);
    /* acompanhar: conta como em curso, sem o contexto de fundo (a vez no Bling não muda), e não começa com o serviço saindo */
    assert.strictEqual(F.acompanhar('x', () => { throw new Error('não devia'); }).adiado, true);
    renasce(); const F2 = require('../lib/checkout/contexto-fundo'); let s2, ctx = 'nada'; const p2 = F2.acompanhar('login', () => { ctx = F2.contexto.getStore(); return new Promise((s) => { s2 = s; }); }); assert.deepStrictEqual([F2.emCurso().map((x) => x.servico), ctx], [['login'], undefined]); s2(7); assert.strictEqual(await p2, 7); assert.deepStrictEqual(F2.emCurso(), []);
    assert.strictEqual(F2.emFundo('y', () => F2.contexto.getStore().servico), 'y');
  }

  /* ═══ B ═══ a série do ML Full */
  {
    const nova = () => { renasce(); const M = require('../ml-full')._interno, F = require('../lib/checkout/contexto-fundo'); M.feitos = []; M._serieDeps.sleep = async () => {}; M._serieDeps.reconciliarSalvas = async () => { M.feitos.push('salvas'); return { salvas: 0 }; };
      M._serieDeps.varrerLote = async (e, de) => { M.feitos.push(de); if (M.aoVarrer) await M.aoVarrer(de); return { ok: true, ja_no_bling: 1, pendentes_novas: 0, nao_conferidas: 0, novas: [] }; }; return { M, F }; };
    const op = (origem) => ({ passo: 1, respiroS: 0, origem }), espera = async (f) => { for (let i = 0; i < 3000 && !f(); i++) await vira(1); assert.ok(f(), 'a série não chegou lá'); };
    /* o sinal chega no meio do 2º pedaço de quatro: ele termina e fica gravado, o 3º não começa, e a série segue "interrompida" */
    let { M, F } = nova(), durante = null; M.aoVarrer = async (de) => { if (de === '20261202') { durante = F.emCurso().map((x) => x.servico); F.marcarEncerrando(); await vira(); } };
    assert.strictEqual(M.iniciarSerie('girassol', '20261201', '20261204', op('vigia')).ok, true); await espera(() => M.feitos.length >= 2); await vira(30);
    assert.deepStrictEqual([M.feitos, durante, F.emCurso(), M._serie.girassol.terminou, M._serie.girassol.completa], [['20261201', '20261202'], ['ml-full.serie.girassol'], [], null, null]);
    assert.deepStrictEqual([M.iniciarSerie('good', '20261201', '20261202', op()).resultado, M.vigiaDiaria(['good'], Date.parse('2026-12-20T06:00:00Z'), { uptimeS: 99999 })[0].resultado], ['reiniciando', 'reiniciando']);
    /* o serviço que sobe: retoma do 3º e termina */
    ({ M, F } = nova()); const d = M._lerSerieDoDisco('girassol'); assert.deepStrictEqual([d.interrompida, d.retomar_de, d.resultados.length], [true, '20261203', 2]); let feitas; await calado(async () => { feitas = M.retomarSeriesInterrompidas(); await espera(() => M._serie.girassol && !M._serie.girassol.rodando); });
    assert.deepStrictEqual([feitas.map((x) => x.empresa), M.feitos, M._serie.girassol.completa, M._lerSerieDoDisco('girassol').interrompida], [['girassol'], ['20261203', '20261204', 'salvas'], true, undefined]);
    /* o sinal no ÚLTIMO pedaço: ele fechou tudo — terminou de verdade; a revisão dos salvos não começa */
    ({ M, F } = nova()); M.aoVarrer = async () => { F.marcarEncerrando(); }; M.iniciarSerie('girassol', '20261201', '20261201', op('vigia')); await espera(() => !M._serie.girassol.rodando); assert.deepStrictEqual([M.feitos, M._serie.girassol.completa, M._lerSerieDoDisco('girassol').rodando], [['20261201'], true, false]);
    /* esperando entre pedaços, entre passadas, ou o expediente: não aparece em curso (não segura o deploy), e não volta a varrer */
    for (const [nome, prep, arm] of [['entre pedaços', () => ({ respiroS: 60 }), 60000], ['entre passadas', (X) => { X._serieDeps.varrerLote = async (e, de) => { X.feitos.push(de); return { ok: false, resultado: 'erro' }; }; return {}; }, 120000], ['nova tentativa', (X) => { X._serieDeps.varrerLote = async (e, de) => { X.feitos.push(de); return { ok: false, resultado: 'transitorio_tente_de_novo' }; }; return {}; }, 120000]]) {
      ({ M, F } = nova()); let dorme = null; const ex = prep(M); M._serieDeps.sleep = (ms) => new Promise((s) => { dorme = { ms, s }; }); M.iniciarSerie('good', '20261201', nome === 'entre pedaços' ? '20261202' : '20261201', Object.assign(op('manual'), ex)); await espera(() => dorme);
      assert.deepStrictEqual([dorme.ms, F.emCurso(), M.feitos.length], [arm, [], 1], nome); F.marcarEncerrando(); dorme.s(); await vira(30); assert.deepStrictEqual([M.feitos.length, M._serie.good.terminou], [1, null], nome); delete M._serie.good; const no = M._lerSerieDoDisco('good'); assert.deepStrictEqual([no.interrompida, no.resultados.map((x) => x.resultado || 'ok')], [true, { 'entre pedaços': ['ok'], 'entre passadas': ['erro'], 'nova tentativa': ['transitorio_tente_de_novo'] }[nome]], nome);
    }
  }

  /* ═══ C ═══ as voltas por empresa */
  {
    renasce(); let F = require('../lib/checkout/contexto-fundo'); const chamou = [], feito = await require('../lib/coletas-diarias').rodar({ empresas: ['girassol', 'amb', 'good'], sellerMagalu: (e) => e, dias: 1, esperaMs: 0, magalu: () => ({ coletarCancelados: async (e) => { chamou.push(e); if (e === 'amb') F.marcarEncerrando(); return { ok: true, vistos: 1 }; } }) });
    assert.deepStrictEqual([chamou, feito.empresas.good.magalu], [['girassol', 'amb'], 'não começou: o serviço está reiniciando']);
    /* TikTok: a renovação vale uma vez só — a próxima loja não começa */
    renasce(); F = require('../lib/checkout/contexto-fundo'); F.marcarEncerrando(); const T = require('../tiktok-oauth'); const s = await T.renovarTodasSeNecessario(true); assert.ok(T.LOJAS.length && s.length === T.LOJAS.length && s.every((x) => x.erro === 'o serviço está reiniciando'), JSON.stringify(s));
    /* canário: a volta cortada guarda o que viu e não conta como verificação */
    renasce(); F = require('../lib/checkout/contexto-fundo'); const C = require('../lib/canario-tokens'); F.marcarEncerrando(); const e = await C.verificarTodos(); assert.deepStrictEqual([e.verificadoEm == null, Object.keys(e.modulos)], [true, []]);
    /* os relógios desses módulos nascem pela peça */
    renasce(); const A = require('../lib/agendas-do-processo'), marc = []; for (const k of ['depoisDe', 'aCada']) A[k] = (n, ms) => { marc.push([k, n, ms]); return {}; }; require('../tiktok-oauth').agendarRenovacaoTikTok(); require('../lib/canario-tokens').iniciar(); require('../lib/dre-notas-ml').iniciarRelogio(); require('../lib/checkout/rotas-estoque-foto').iniciarRelogio(); require('../lib/checkout/rotas-fotos-tiktok').iniciarVigia();
    assert.deepStrictEqual(marc.map((x) => x.slice(0, 2)), [['depoisDe', 'tiktok.renovacao'], ['aCada', 'tiktok.renovacao'], ['depoisDe', 'canario-tokens'], ['aCada', 'canario-tokens'], ['aCada', 'dre.notas-do-ml'], ['aCada', 'foto-do-estoque'], ['aCada', 'fotos-tiktok.vigia']]);
  }

  /* ═══ D ═══ o código */
  {
    const idx = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8'), conta = (re) => (idx.match(re) || []).length;
    assert.deepStrictEqual([conta(/cron\.schedule\(/g), conta(/\bsetTimeout\(/g), conta(/\bsetInterval\(/g)], [1, 0, 1], 'index.js: o único cron solto é o das empresas (agendarCron, que para e passa pelo emFundo), e o único intervalo, o vigia da memória — trabalho novo nasce em lib/agendas-do-processo');
    assert.ok(/registrarParada\('agendas do processo', \(\) => \{ agendas\.parar\(\); \}\);\n_encerramento\.instalar\(\);/.test(idx));
    /* setInterval ou cron em módulo do servidor: só os que não começam trabalho que se perde, cada um com o porquê */
    const PODE = { 'index.js': 'o vigia da memória e os crons das empresas', 'lib/agendas-do-processo.js': 'a peça', 'estoque/auth.js': 'limpeza da memória', 'estoque-girassol/auth.js': 'limpeza da memória', 'fragil/auth.js': 'limpeza da memória', 'lixas-combinar/auth.js': 'limpeza da memória', 'respostas-rapidas/auth.js': 'limpeza da memória',
      'estoque/blingProdutos.js': 'só leitura (A192)', 'estoque-girassol/blingProdutos.js': 'só leitura (A192)', 'fragil/blingProdutos.js': 'só leitura (A192)', 'lib/checkout/chat-analise.js': 'o batimento de uma resposta aberta', 'lib/checkout/rotas-contagem.js': 'segura a reserva do pedido em andamento', 'lib/http/saida-sem-segredo.js': 'relê o ambiente', 'lib/leitor-isolado.js': 'vigia um processo filho',
      'lib/checkout/painel-devolucoes-ml.js': 'tela', 'lib/checkout/refazer-historico.js': 'tela' };
    const achados = [], anda = (d) => { for (const x of fs.readdirSync(path.join(raiz, d), { withFileTypes: true })) { const p = d ? d + '/' + x.name : x.name; if (x.isDirectory()) { if (!/^(node_modules|\.git|scripts|test|public|toolbox-extensao|docs|sql|backup-dados)$/.test(p) && p !== 'lib/checkout/painel') anda(p); } else if (/\.js$/.test(x.name) && /\bsetInterval\(|\bcron\w*(\(\))?\.schedule\(/.test(fs.readFileSync(path.join(raiz, p), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))) achados.push(p); } }; anda('');
    assert.deepStrictEqual(achados.filter((p) => !PODE[p]), [], 'temporizador solto: use lib/agendas-do-processo (ou diga aqui por que ele pode)'); assert.ok(achados.includes('lib/agendas-do-processo.js') && achados.includes('index.js'), 'a varredura achou os que existem');
  }
  fim = true; process.exitCode = 0;
  console.log('ok — agendas do processo: no deploy nada novo começa, o que roda é esperado e dito; a série do ML Full larga onde está e retoma; as voltas por empresa param na atual; e temporizador solto é acusado');
  process.exit(0);
})().catch((e) => { fim = true; console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
