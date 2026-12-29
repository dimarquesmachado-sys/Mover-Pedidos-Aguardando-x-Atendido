'use strict';
/* 28/12/2026 — O PORTEIRO DO BLING (auditoria do Codex, A148 a A153). Relógio e transporte de mentira, código de produção.
   A. o recuo é de cada classe (A150); B. Retry-After em data (A151); C. o dia vira junto (A153); D. a vez conferida na hora de enviar (A149), no
   porteiro e no blingGet/blingWrite; E. o registro no disco que falha (A152); F. a varredura à mão na fila do fundo (A148), pelas rotas. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ritmo-classes-'));
process.env.BLING_RITMO_DIR = DIR; process.env.ADMIN_KEY = 'k';
const P = require('../bling-ritmo')._interno;
let t = Date.parse('2026-12-28T15:00:00Z');
P._agoraRef.fn = () => t;
const zera = () => { P._contas.clear(); };
const DIA = 86400000;
const calado = async (f) => { const l = console.log, w = console.warn, linhas = []; console.log = (x) => linhas.push(String(x)); console.warn = console.log; try { await f(linhas); } finally { console.log = l; console.warn = w; } return linhas; };

process.exitCode = 1;
let terminou = false;
process.on('exit', () => { if (!terminou) { console.log('FALHOU: o teste não chegou ao fim'); process.exitCode = 1; } });

(async () => {
  /* ═══ A150 — cada classe com o seu recuo ═══ */
  {
    zera();
    /* quatro 429 do fundo, cada um no fim da pausa do anterior: 15, 30, 60, 120. O 1º da operação é 1 s (era 15) */
    const pausas = []; for (let i = 0; i < 4; i++) { const r = P.aviso429('girassol', '', 'fundo'); pausas.push(r.pausa_s); t += r.pausa_s * 1000; }
    assert.deepStrictEqual([pausas, P.aviso429('girassol', '', 'operacao').pausa_s, P.aviso429('good', '', 'operacao').pausa_s], [[15, 30, 60, 120], 1, 1]);
    let e = P.estado('girassol'); assert.deepStrictEqual([e.degrau, e.degrau_operacao, e.degrau_fundo], [4, 1, 4]);
    /* a pausa da operação continua valendo pras duas */
    assert.deepStrictEqual([P.permissao('girassol', 'operacao').ok, P.permissao('girassol', 'fundo').ok], [false, false]);
    /* o sucesso da operação zera o recuo DELA, e o do fundo segue onde estava */
    t += 2000; const op = P.permissao('girassol', 'operacao'); assert.strictEqual(op.ok, true); P.avisoOk('girassol', op.ficha);
    e = P.estado('girassol'); assert.deepStrictEqual([e.degrau_operacao, e.degrau_fundo], [0, 4]); assert.strictEqual(P.aviso429('girassol', '', 'fundo').pausa_s, 300, 'o fundo continua na escada dele');
    /* um 429 do fundo que chega depois não faz o sucesso da operação ser ignorado; o da própria operação, faz */
    t += 1000 * 1000; P.aviso429('girassol', '', 'operacao'); t += 2000; const a = P.permissao('girassol', 'operacao'); P.aviso429('girassol', '', 'fundo'); assert.ok(!P.avisoOk('girassol', a.ficha).ignorado); assert.strictEqual(P.estado('girassol').degrau_operacao, 0);
    const b = P.permissao('girassol', 'operacao'); P.aviso429('girassol', '', 'operacao'); assert.ok(P.avisoOk('girassol', b.ficha).ignorado); assert.strictEqual(P.estado('girassol').degrau_operacao, 1);
    /* sucesso do fundo zera o do fundo e não solta a pausa que a operação levou depois */
    zera(); P.aviso429('good', '', 'fundo'); t += 16000; const f = P.permissao('good', 'fundo'); P.aviso429('good', '', 'operacao'); P.avisoOk('good', f.ficha);
    e = P.estado('good'); assert.deepStrictEqual([e.degrau_fundo, e.degrau_operacao, e.pausa_s], [0, 1, 1]);
    /* cliente antigo (sem prioridade): pausa os dois na escada longa, e qualquer sucesso posterior zera */
    zera(); assert.deepStrictEqual([P.aviso429('good', '').pausa_s, P.permissao('good', 'operacao').ok], [15, false]); t += 16000; assert.strictEqual(P.aviso429('good', '', 'operacao').pausa_s, 1); t += 2000;
    const g = P.permissao('good', 'operacao'); P.avisoOk('good', g.ficha); assert.strictEqual(P.estado('good').degrau, 0);
    const h = P.permissao('good', 'operacao'); P.aviso429('good', ''); assert.ok(P.avisoOk('good', h.ficha).ignorado, 'o sucesso anterior ao aviso antigo não conta');
    /* os degraus atravessam o reinício, cada um no seu; o arquivo de antes (um só) continua no fundo */
    zera(); P.aviso429('good', '', 'fundo'); P.aviso429('good', '', 'fundo'); P.aviso429('good', '', 'operacao'); zera(); P._carregar(); e = P.estado('good'); assert.deepStrictEqual([e.degrau_fundo, e.degrau_operacao], [2, 1]);
    fs.writeFileSync(P.ARQ, JSON.stringify({ good: { pausaAte: 0, pausaFundoAte: t + 90000, degrau: 3, dia: '2026-12-28', usadasDia: 7, ts429: t, tsDesce: t } })); zera(); P._carregar(); e = P.estado('good');
    assert.deepStrictEqual([e.degrau_fundo, e.degrau_operacao, e.pausa_fundo_s, e.usadas_no_dia], [3, 0, 90, 7]);
  }

  /* ═══ A151 — Retry-After em segundos ou em data ═══ */
  {
    zera(); const http = (ms) => new Date(t + ms).toUTCString();
    t = Math.ceil(t / 1000) * 1000;
    const casos = [['300', 300], [300, 300], [http(300000), 300], [' ' + http(300000) + ' ', 300], [new Date(t + 300000).toISOString(), 300], [http(2 * 3600000), 3600], [http(-60000), 15], ['ontem', 15], ['Mon', 15], ['', 15], [null, 15], ['0', 15], ['-5', 15], ['Infinity', 15], ['2', 5]];
    for (const [v, s] of casos) { zera(); assert.strictEqual(P.aviso429('good', v, 'fundo').pausa_s, s, JSON.stringify(v)); }
    /* pela rota que os outros serviços usam */
    process.env.BLING_RITMO_KEY = 'chave'; zera(); let resp = null;
    await require('../bling-ritmo').tratar({ method: 'POST', headers: { 'x-ritmo-key': 'chave' } }, {}, new URL('http://h/bling-ritmo/aviso-429?conta=good&prioridade=fundo&retry_after_s=' + encodeURIComponent(http(300000))), (r, s, c) => { resp = c; });
    assert.strictEqual(resp.pausa_s, 300);
  }

  /* ═══ A153 — o dia vira junto, sem chamada nova e em pausa ═══ */
  {
    zera(); t = Date.parse('2026-12-28T23:59:59Z'); assert.ok(P.permissao('good', 'operacao', 'tela').ok); P.aviso429('good', '3600', 'operacao', 'tela');
    let e = P.estado('good'); assert.deepStrictEqual([e.dia, e.usadas_no_dia, e.por_servico.tela.permitidas], ['2026-12-28', 1, 1]);
    t += 2000; e = P.estado('good'); assert.deepStrictEqual([e.dia, e.usadas_no_dia, Object.keys(e.por_servico), e.pausa_s > 3500, e.por_servico_desde, /UTC/.test(e.fuso_do_dia)], ['2026-12-29', 0, [], true, '2026-12-29T00:00:01.000Z', true]);
    /* a negada durante a pausa já é do dia novo */
    zera(); t = Date.parse('2026-12-28T23:59:59Z'); P.permissao('good', 'operacao'); P.aviso429('good', '3600', 'operacao'); t += 2000; P.permissao('good', 'operacao', 'tela'); assert.deepStrictEqual([P._contas.get('good').dia, P._contas.get('good').usadasDia], ['2026-12-29', 0]);
  }

  /* ═══ A149 — a vez conferida na hora de enviar ═══ */
  {
    zera(); t = Date.parse('2026-12-29T15:00:00Z');
    const vez = (pri) => P.permissao('good', pri || 'fundo', 'rotina'), usadas = () => P.estado('good').usadas_no_dia;
    let v = vez(); assert.deepStrictEqual([P.confirmar('good', v.ficha), usadas()], [{ ok: true }, 1]); t += 999; assert.strictEqual(P.confirmar('good', v.ficha).ok, true);
    /* venceu: devolvida — sai do total, do serviço e da janela (a próxima cabe já) */
    t += 1; const r = P.confirmar('good', v.ficha); assert.deepStrictEqual([r.ok, r.motivo, usadas()], [false, 'a vez venceu', 0]);
    let s = P.estado('good').por_servico.rotina; assert.deepStrictEqual([s.permitidas, s.devolvidas], [0, 1]); v = vez(); assert.strictEqual(v.ok, true, 'a devolvida não ocupa a janela do fundo');
    assert.strictEqual(P.devolver('good', 'de-outro-processo'), false); assert.strictEqual(P.confirmar('good', 'de-outro-processo').ok, true, 'não saber não segura');
    /* a conta entrou em pausa entre a vez e o envio */
    P.aviso429('good', '300', 'operacao'); let p = P.confirmar('good', v.ficha); assert.deepStrictEqual([p.ok, p.motivo, p.pausa_s, usadas()], [false, 'a conta entrou em pausa', 300, 0]);
    /* 429 do fundo não barra a operação que já tem a vez; barra a do fundo */
    zera(); const o1 = vez('operacao'), f1 = vez('fundo'); P.aviso429('good', '300', 'fundo'); assert.deepStrictEqual([P.confirmar('good', o1.ficha).ok, P.confirmar('good', f1.ficha).ok], [true, false]);
    zera(); v = vez(); t += 5000; assert.strictEqual(P.confirmar('good', v.ficha, { soPausa: true }).ok, true, 'quem demora sempre mais de 1 s não fica pedindo pra sempre');
    /* a vez de ontem devolvida hoje não mexe na conta de hoje */
    zera(); t = Date.parse('2026-12-29T23:59:59Z'); v = vez('operacao'); t += 2000; P.permissao('good', 'operacao'); P.devolver('good', v.ficha); assert.strictEqual(usadas(), 1);

    /* no blingGet e no blingWrite, dentro de uma rotina de fundo */
    const F = require('../lib/checkout/contexto-fundo'), base = require('../lib/checkout/base-funcoes'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ritmo-base-')), q = (n) => path.join(tmp, n);
    let validacoes = 0, naValidacao = () => {}; const envios = [], fetchReal = global.fetch;
    global.fetch = async (u, op) => { envios.push({ em: t, url: u, auth: op.headers.Authorization, metodo: op.method || 'GET' }); return { ok: true, status: 200, text: async () => '{"data":[]}', headers: { get: () => '' } }; };
    const B = base.criar({ tag: 'T', envOperadores: 'X', envAdmin: 'Y', BLING_BASE: 'https://bling', garantirToken: async () => { validacoes++; await naValidacao(validacoes); return 'tk' + validacoes; }, PAUSA_MS: 0, sleep: async (ms) => { t += ms; },
      MANIFEST_FILE: q('m'), SKU_EAN_FILE: q('s'), LOC_FILE: q('l'), EAN_INDEX_FILE: q('e'), RESERVAS_FILE: q('r'), RESERVA_TTL_MS: 1000, CONFERIDOS_FILE: q('c'), contaPorteiro: 'good' });
    const noFundo = (fn) => F.emFundo('good.rotina', fn), novo = () => { zera(); t += DIA; validacoes = 0; envios.length = 0; naValidacao = () => {}; };
    try {
      for (const [nome, chama] of [['blingGet', () => B.blingGet('/x')], ['blingWrite', () => B.blingWrite('PATCH', '/x', {})]]) {
        /* na 2ª validação do token, a operação leva 429 com 300 s: a chamada só sai depois da pausa, com a conta certa */
        novo(); const t0 = t; naValidacao = (n) => { if (n === 2) P.aviso429('good', '300', 'operacao', 'tela'); };
        let resp = await noFundo(chama); assert.deepStrictEqual([resp.ok, envios.length, envios[0].em - t0 >= 300000, usadas(), P.estado('good').por_servico['good.rotina'].devolvidas], [true, 1, true, 1, 1], nome + ': esperou a pausa: ' + (envios[0].em - t0));
        assert.strictEqual(envios[0].auth, 'Bearer tk' + validacoes, nome + ': com o token da última validação');
        /* a validação demora 3 s numa vez: a vez venceu, pede outra */
        novo(); naValidacao = (n) => { if (n === 2) t += 3000; }; resp = await noFundo(chama); assert.deepStrictEqual([resp.ok, envios.length, validacoes, usadas()], [true, 1, 3, 1], nome);
        /* demora sempre: depois de 5 devolvidas segue (não pede pra sempre), contando uma */
        novo(); naValidacao = () => { t += 1500; }; resp = await noFundo(chama); assert.deepStrictEqual([resp.ok, envios.length, usadas(), P.estado('good').por_servico['good.rotina'].devolvidas], [true, 1, 1, 5], nome);
        /* o token falhou depois da vez: a chamada não sai e a vez volta */
        novo(); naValidacao = (n) => { if (n === 2) throw new Error('sem token'); }; resp = await noFundo(chama); assert.deepStrictEqual([resp.status, resp.erro, envios.length, usadas()], [401, 'token: sem token', 0, 0], nome);
        /* fora de rotina (a tela): uma validação só, sem porteiro, como sempre */
        novo(); resp = await chama(); assert.deepStrictEqual([resp.ok, validacoes, usadas()], [true, 1, 0], nome);
      }
      /* a conferência de quem escreve continua sendo a última antes do envio (depois da vez e do token) */
      novo(); const ordem = []; naValidacao = () => { ordem.push('token'); }; await noFundo(() => B.blingWrite('PATCH', '/x', {}, { antesDeEscrever: () => { ordem.push('antes'); return envios.length === 0; } })); assert.deepStrictEqual([ordem, envios.length], [['token', 'token', 'antes'], 1]);
      novo(); const n = await noFundo(() => B.blingWrite('PATCH', '/x', {}, { antesDeEscrever: () => false })); assert.deepStrictEqual([n.recusado, envios.length], [true, 0]);
      /* cancelada enquanto o token renovava: não sai, e a vez volta */
      novo(); const ac = new AbortController(); naValidacao = (k) => { if (k === 2) ac.abort(); }; const c = await noFundo(() => B.blingGet('/x', 3, ac.signal)); assert.deepStrictEqual([c.erro, envios.length, usadas()], ['abortado', 0, 0]);
    } finally { global.fetch = fetchReal; }
  }

  /* ═══ A152 — o registro que não grava, e o que não abre ═══ */
  {
    zera(); t = Date.parse('2027-01-05T15:00:00Z'); P._persistir(); assert.deepStrictEqual([P.estado('good').disco.ok, P.estado('good').disco.idade_s, fs.existsSync(P.ARQ_RESERVA)], [true, 0, false]);
    const rename = fs.renameSync, stReal = global.setTimeout, marcados = []; let recusa = true;
    fs.renameSync = (de, para) => { if (recusa && String(para) === P.ARQ) { const e = new Error('disco cheio'); e.code = 'ENOSPC'; throw e; } return rename(de, para); };
    global.setTimeout = (f, ms) => { marcados.push({ f, ms }); return { unref() {} }; };
    let linhas;
    try {
      linhas = await calado(async () => { P.aviso429('good', '300', 'operacao'); P.aviso429('good', '300', 'fundo'); });
      const d = P.estado('good').disco; assert.deepStrictEqual([d.ok, d.falhas_seguidas, d.erro, d.ultima_gravacao], [false, 2, 'ENOSPC', '2027-01-05T15:00:00.000Z'], 'a falha aparece, com a idade da última inteira');
      assert.deepStrictEqual([linhas.filter((l) => /não gravou \(ENOSPC\)/.test(l)).length, marcados.map((m) => m.ms)], [1, [5000]], 'avisa uma vez e tenta de novo em 5 s, uma tentativa por vez');
      t += 60000; assert.strictEqual(P.estado('good').disco.idade_s, 60);
      /* reinício com a gravação pendente: a pausa volta da cópia, e o estado diz */
      zera(); await calado(async () => P._carregar()); let e = P.estado('good'); assert.deepStrictEqual([e.pausa_s, e.pausa_fundo_s, /retomei da cópia/.test(e.disco.ao_iniciar)], [240, 240, true]);
      /* a nova tentativa grava: limpa a cópia e volta ao normal */
      recusa = false; linhas = await calado(async () => marcados[0].f()); assert.ok(linhas.some((l) => /voltou a gravar/.test(l))); assert.deepStrictEqual([P.estado('good').disco.ok, P.estado('good').disco.falhas_seguidas, fs.existsSync(P.ARQ_RESERVA)], [true, 0, false]);
      /* a cópia esquecida e mais velha que o arquivo não vale */
      fs.writeFileSync(P.ARQ_RESERVA, JSON.stringify({ _salvo_em: t - DIA, good: { pausaAte: t + 999000, dia: '', usadasDia: 0 } })); zera(); P._carregar(); assert.deepStrictEqual([P.estado('good').pausa_s, P.estado('good').disco.ao_iniciar], [240, null]); fs.unlinkSync(P.ARQ_RESERVA);
    } finally { fs.renameSync = rename; global.setTimeout = stReal; }
    /* arquivo cortado, com lista, ou que o disco não deixa ler: o fundo espera 2 minutos em todas as contas; a operação só o resfriamento de sempre */
    for (const ruim of ['{"good":{"pausaA', '[]', 'null', '']) {
      fs.writeFileSync(P.ARQ, ruim); zera(); await calado(async () => P._carregar());
      for (const conta of ['girassol', 'good', 'ambtotal']) { const e = P.estado(conta); assert.deepStrictEqual([e.pausa_fundo_s, e.pausa_s], [120, 2], ruim + ' / ' + conta); } assert.ok(/não abriu/.test(P.estado('good').disco.ao_iniciar));
      t += 3000; assert.deepStrictEqual([P.permissao('good', 'operacao').ok, P.permissao('good', 'fundo').ok], [true, false]); }
    /* sem arquivo nenhum (serviço novo): começa limpo, sem aviso */
    fs.unlinkSync(P.ARQ); zera(); P._carregar(); assert.deepStrictEqual([P.estado('good').pausa_fundo_s, P.estado('good').pausa_s, P.estado('good').disco.ao_iniciar], [0, 0, null]);
    assert.ok(!P._contas.has('_salvo_em')); P._persistir(); zera(); P._carregar(); assert.deepStrictEqual(Array.from(P._contas.keys()).filter((k) => k.startsWith('_')), []);
  }

  /* ═══ A148 — a varredura à mão na fila do fundo ═══ */
  {
    zera(); const F = require('../lib/checkout/contexto-fundo'), VM = require('../lib/checkout/varredura-a-mao'), jan = F.janelaRotinaPesada, agoraP = P._agoraRef.fn; P._agoraRef.fn = () => Date.now();
    const roda = async (o) => { let dentro = null; const linhas = await calado(async () => { const r = VM.disparar(Object.assign({ empresa: 'amb', servico: 'fotos-do-catalogo-a-mao', rodar: async () => { dentro = F.contexto.getStore(); return { n: 3 }; }, texto: (x) => 'leu ' + x.n }, o)); roda.r = r; await new Promise((s) => setTimeout(s, 5)); }); return [roda.r.status, roda.r.corpo, dentro, linhas]; };
    try {
      F.janelaRotinaPesada = () => ({ ok: true }); let x = await roda({}); assert.deepStrictEqual([x[0], x[1].ok, x[1].comeca, x[2], x[3]], [202, true, 'agora', { fundo: true, servico: 'amb.fotos-do-catalogo-a-mao' }, ['[amb.fotos-do-catalogo-a-mao] leu 3']]);
      F.janelaRotinaPesada = () => ({ ok: false, esperaMs: 3600000 }); x = await roda({}); assert.deepStrictEqual([x[0], x[1].ok, x[2]], [409, false, null]); assert.ok(/depois das \d\d:\d\d/.test(x[1].erro), x[1].erro);
      x = await roda({ mesmoNoGalpao: true }); assert.deepStrictEqual([x[0], x[2].servico], [202, 'amb.fotos-do-catalogo-a-mao']);
      F.janelaRotinaPesada = () => ({ ok: true }); P.aviso429('ambtotal', '600', 'fundo'); x = await roda({}); assert.ok(x[0] === 202 && /^às \d\d:\d\d: a conta está em pausa no Bling$/.test(x[1].comeca), JSON.stringify(x[1]));
      { const enc = F.encerrando; F.encerrando = () => true; x = await roda({}); F.encerrando = enc; assert.deepStrictEqual([x[0], x[1].ok, x[2]], [503, false, null], 'reiniciando: não começa o que vai ser cortado'); }
      x = await roda({ rodar: async () => { throw new Error('caiu'); } }); assert.deepStrictEqual(x[3], ['[amb.fotos-do-catalogo-a-mao] ✗ caiu']);
    } finally { F.janelaRotinaPesada = jan; P._agoraRef.fn = agoraP; }
    const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'noturna-empresa.js'), 'utf8');
    assert.strictEqual((src.match(/require\('\.\/varredura-a-mao'\)\.disparar\(\{ empresa: EMP, servico: '/g) || []).length, 2, 'as duas rotas (fotos e pesos) passam por aqui');
  }
  terminou = true; process.exitCode = 0;
  console.log('ok — porteiro do Bling: cada classe com o seu recuo; Retry-After em data; o dia vira junto; a vez conferida na hora de enviar (e devolvida quando a chamada não sai); o disco que falha aparece e a pausa volta da cópia; a varredura à mão entra na fila do fundo');
  process.exit(0);
})().catch((e) => { console.log('FALHOU: ' + (e && e.stack || e)); terminou = true; process.exit(1); });
