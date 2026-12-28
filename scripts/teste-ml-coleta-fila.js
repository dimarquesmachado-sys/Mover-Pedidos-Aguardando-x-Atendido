'use strict';
/* 27/12/2026 — o código da coleta que o e-mail não levou (lib/checkout/ml-coleta-fila + a parte do e-mail de lib/checkout/ml-codigo-coleta).
   O caso: AMBTotal, o servidor de e-mail não atendia, a Toolbox desistia nos 60 s com "acordando?", e o último código entregue seguiu sendo o de 23/12.
   O que se prova, com o relógio e o disco na mão: o que chegou fica guardado e vai de novo sozinho (2, 5, 10, 15, 15… min) até sair, sem mandar dois; senha recusada não
   insiste; o dia virou, larga; reiniciou, retoma; chegou outro código no meio, vale o novo; e o e-mail tem prazo menor que o da Toolbox, com o motivo em português. */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net');
const F = require('../lib/checkout/ml-coleta-fila');
const cc = require('../lib/checkout/ml-codigo-coleta');

(async () => {
  let agora = Date.parse('2026-12-28T13:00:00Z');   /* 10h em Brasília */
  const disco = {}, marcados = [], anotados = [], logs = []; let mandados = [], resposta = () => ({ ok: true, via: 'enviado' });
  const fila = (o) => F.criarFila(Object.assign({ arquivo: 'f', readJson: (f, d) => (f in disco ? JSON.parse(disco[f]) : d), writeJson: (f, x) => { disco[f] = JSON.stringify(x); },
    mandar: async (e) => { mandados.push(e); return resposta(e); }, dia: () => cc.diaBR(agora), agora: () => agora, agendar: (fn, ms) => { marcados.push({ fn, ms, em: agora + ms }); }, anotar: (v, e) => anotados.push([v, e]), log: (t) => logs.push(t) }, o || {}));
  const passa = async () => { const p = marcados.shift(); agora = p.em; return p.fn(); };
  const fora = { ok: false, via: 'falha_envio', insistir: true, erro: 'o servidor de e-mail (h, porta 465) não atendeu: Connection timeout' };

  /* 1) o e-mail não atendeu: guarda, espera 2 min, 5, 10, 15, 15… e para quando sai */
  let f = fila(); assert.strictEqual(f.pendente(), null);
  f.chegou({ codigo: 'ab12cd34', detalhes: { horario: '15 h - 17 h' }, forcar: true }, fora);
  assert.deepStrictEqual(f.pendente(), { codigo: 'AB12CD34', desde: '2026-12-28T13:00:00.000Z', ultima_em: '2026-12-28T13:00:00.000Z', tentativas: 1, proxima_em: '2026-12-28T13:02:00.000Z', erro: fora.erro });
  resposta = () => fora; const esperas = [marcados[0].ms / 60000];
  for (let i = 0; i < 5; i++) { await passa(); esperas.push(marcados[0].ms / 60000); }
  assert.deepStrictEqual(esperas, [2, 5, 10, 15, 15, 15]);
  assert.ok(f.pendente().tentativas === 6 && f.pendente().desde === '2026-12-28T13:00:00.000Z', 'desde é a primeira');
  assert.deepStrictEqual(mandados[0], { codigo: 'AB12CD34', detalhes: { horario: '15 h - 17 h' }, origem: 'fila', dia: '2026-12-28' }, 'vai pelo mesmo caminho, sem forçar: se já tiver ido, não repete');
  assert.deepStrictEqual(anotados[0], ['falha_envio', fora.erro]);
  resposta = () => ({ ok: true, via: 'enviado' }); await passa();
  assert.ok(f.pendente() === null && marcados.length === 0 && disco.f === '{}' && anotados[5][0] === 'enviado' && anotados[5][1] === null, 'saiu: para, e solta do disco');

  /* 2) a senha ou o endereço recusados: guarda e mostra, sem insistir (senha errada em série faz o provedor bloquear) */
  f.chegou({ codigo: 'AB12CD34' }, { ok: false, via: 'falha_envio', insistir: false, erro: 'senha' });
  assert.ok(f.pendente().proxima_em === null && f.pendente().codigo === 'AB12CD34' && marcados.length === 0);
  /* …chegou de novo e agora foi: solta. O OK de outro código não solta este */
  f.chegou({ codigo: 'ZZ99YY88' }, { ok: true, via: 'enviado' }); assert.ok(f.pendente());
  f.chegou({ codigo: ' ab12cd34 ' }, { ok: true, via: 'ja_enviado' }); assert.strictEqual(f.pendente(), null);
  /* o que não é falha do e-mail não entra */
  for (const r of [null, { ok: false, via: 'codigo_invalido' }, { ok: false, via: 'limite_dia' }, { ok: false, via: 'sem_destino' }]) { f.chegou({ codigo: 'AB12CD34' }, r); assert.strictEqual(f.pendente(), null); }

  /* 3) a Toolbox manda de novo no meio da espera: um agendamento só vale (o velho não faz nada) */
  mandados = []; resposta = () => fora; f.chegou({ codigo: 'AB12CD34' }, fora); f.chegou({ codigo: 'AB12CD34' }, fora);
  assert.ok(marcados.length === 2 && f.pendente().tentativas === 2); await marcados.shift().fn(); assert.strictEqual(mandados.length, 0, 'o agendamento velho não manda');
  await passa(); assert.strictEqual(mandados.length, 1);
  /* …e o código novo do mesmo dia toma o lugar, com a conta dele */
  f.chegou({ codigo: 'QQ77WW66' }, fora); assert.ok(f.pendente().codigo === 'QQ77WW66' && f.pendente().tentativas === 1);
  /* chegou outro ENQUANTO um estava sendo mandado: o resultado do velho não mexe no novo */
  marcados.length = 0; f.chegou({ codigo: 'AA11BB22' }, fora);
  resposta = (e) => { if (e.codigo === 'AA11BB22') f.chegou({ codigo: 'CC33DD44' }, fora); return { ok: true, via: 'enviado' }; };
  await marcados.shift().fn(); assert.ok(f.pendente() && f.pendente().codigo === 'CC33DD44' && marcados.length === 1);

  /* 4) reiniciou: o que ficou no disco e é de hoje volta em 30 s; o que mandar estourar vira falha, e não derruba nada */
  marcados.length = 0; let g = fila(); g.retomar(); assert.ok(g.pendente().codigo === 'CC33DD44' && marcados.length === 1 && marcados[0].ms === F.RETOMA_MS);
  g.retomar(); assert.strictEqual(marcados.length, 1, 'retomar duas vezes não duplica');
  resposta = () => { throw new Error('caiu'); }; await passa(); assert.ok(g.pendente().erro === 'caiu' && g.pendente().tentativas === 2 && marcados.length === 1);
  /* a resposta que nunca vai dar certo (o limite do dia) solta */
  resposta = () => ({ ok: false, via: 'limite_dia', erro: 'x' }); await passa(); assert.ok(g.pendente() === null && marcados.length === 0);
  /* recusada antes do reinício; arquivo torto ou de outro dia não volta */
  disco.f = JSON.stringify({ dia: cc.diaBR(agora), codigo: 'AB12CD34', desde: 'x', insistir: false, tentativas: 0 }); g = fila(); g.retomar();
  assert.ok(g.pendente().tentativas === 1 && marcados.length === 1 && marcados[0].ms === F.RETOMA_MS, 'recusada: tenta UMA vez depois do reinício (é o que acontece quando a senha é acertada no Render)');
  resposta = () => ({ ok: false, via: 'falha_envio', insistir: false, erro: 'senha' }); await passa(); assert.ok(g.pendente().proxima_em === null && marcados.length === 0, 'recusou de novo: não insiste'); disco.f = '{}';
  for (const x of ['{}', 'null', '{"dia":"2026-12-28"}', JSON.stringify({ dia: '2026-12-27', codigo: 'AB12CD34', desde: 'x' }), JSON.stringify({ dia: cc.diaBR(agora), codigo: '<b>', desde: 'x' })]) { disco.f = x; g = fila(); g.retomar(); assert.ok(g.pendente() === null && marcados.length === 0, x); }

  /* 5) o dia virou em Brasília: o código velho não sai mais, nem aparece */
  marcados.length = 0; mandados = []; g = fila(); g.chegou({ codigo: 'AB12CD34' }, fora);
  agora = Date.parse('2026-12-29T03:05:00Z'); assert.strictEqual(g.pendente(), null, 'virou: some da tela na hora');
  await marcados.shift().fn(); assert.ok(mandados.length === 0 && disco.f === '{}' && marcados.length === 0 && /dia virou/.test(logs[logs.length - 1]));
  /* …e virou ENQUANTO o e-mail tentava (Codex #2144): o código de ontem não renasce como o de hoje, nem pela fila nem pela chegada da Toolbox */
  agora = Date.parse('2026-12-30T02:59:00Z'); g = fila(); g.chegou({ codigo: 'AB12CD34' }, fora, '2026-12-29'); assert.ok(g.pendente());
  resposta = () => { agora = Date.parse('2026-12-30T03:01:00Z'); return fora; }; agora = Date.parse('2026-12-30T02:59:30Z'); await marcados.shift().fn();
  assert.ok(g.pendente() === null && disco.f === '{}' && marcados.length === 0 && /dia virou/.test(logs[logs.length - 1]), 'a fila');
  g.chegou({ codigo: 'AB12CD34' }, fora, '2026-12-29'); assert.ok(g.pendente() === null && marcados.length === 0, 'a chegada');
  /* o "Mandar agora" do que já tinha ido: falhou, segue como REENVIO (senão ouvia "já foi" e sumia); a página lida de novo não o apaga; o reenvio que saiu, sim */
  mandados = []; resposta = () => fora; g.chegou({ codigo: 'AB12CD34', forcar: true }, Object.assign({ reenvio: true }, fora)); await passa(); await passa();
  assert.deepStrictEqual(mandados.map((m) => m.forcar), [true, true]); g.chegou({ codigo: 'AB12CD34' }, { ok: true, via: 'ja_enviado' }); assert.ok(g.pendente() && marcados.length === 1);
  resposta = () => ({ ok: true, via: 'reenviado' }); await passa(); assert.ok(g.pendente() === null && marcados.length === 0);
  /* motorista e placa na fila (Codex #2144): o mesmo código chegando sem eles — já entregue, ou entregue agora — não os apaga; entregue COM eles, solta */
  const MOT = { motorista: 'JOSE', placa: 'abc1d23' };
  for (const [r, fica] of [[{ ok: true, via: 'ja_enviado', completo: false }, true], [{ ok: true, via: 'enviado', completo: false }, true], [{ ok: true, via: 'ja_enviado', completo: true }, false], [{ ok: true, via: 'atualizado', completo: true }, false]]) {
    marcados.length = 0; g = fila(); g.chegou({ codigo: 'AB12CD34', detalhes: MOT }, fora); g.chegou({ codigo: 'AB12CD34' }, r); assert.strictEqual(!!g.pendente(), fica, JSON.stringify(r));
  }
  /* …e a falha seguinte, lida sem eles, soma em vez de trocar; o reenvio pedido também não se perde */
  marcados.length = 0; mandados = []; g = fila(); g.chegou({ codigo: 'AB12CD34', detalhes: Object.assign({ horario: '12h' }, MOT) }, Object.assign({ reenvio: true }, fora)); g.chegou({ codigo: 'AB12CD34', detalhes: { horario: '15h' } }, fora);
  const falhouEm = new Date(agora).toISOString(); marcados.shift(); resposta = () => ({ ok: true, via: 'reenviado' }); await passa(); assert.deepStrictEqual(mandados, [{ codigo: 'AB12CD34', detalhes: { horario: '15h', motorista: 'JOSE', placa: 'ABC1D23' }, origem: 'fila', dia: '2026-12-30', forcar: true, depois_de: falhouEm }]);
  /* outro código do mesmo dia não herda nada disso */
  mandados = []; g.chegou({ codigo: 'AB12CD34', detalhes: MOT }, Object.assign({ reenvio: true }, fora)); g.chegou({ codigo: 'QQ77WW66' }, fora); marcados.shift(); await passa(); assert.deepStrictEqual(mandados, [{ codigo: 'QQ77WW66', detalhes: {}, origem: 'fila', dia: '2026-12-30' }]);
  /* disco cheio: segue na memória, e diz no log */
  g = fila({ writeJson: () => false }); g.chegou({ codigo: 'AB12CD34' }, fora); assert.ok(g.pendente() && /não consegui gravar/.test(logs[logs.length - 1]));

  /* 6) o motivo em português, e se adianta insistir */
  const email = { SMTP_HOST: 'mail.x', SMTP_PORT: 465 }, erro = (o) => Object.assign(new Error(o.m || 'msg'), o);
  for (const code of ['ETIMEDOUT', 'ESOCKET', 'EDNS', 'ECONNECTION', 'ENOTFOUND']) { const r = cc.falhaDoEmail(erro({ code, m: 'Connection timeout' }), email); assert.deepStrictEqual(r, { ok: false, via: 'falha_envio', insistir: true, erro: 'o servidor de e-mail (mail.x, porta 465) não atendeu: Connection timeout' }); }
  for (const o of [{ code: 'EAUTH', responseCode: 535 }, { code: 'EENVELOPE' }, { responseCode: 550 }, { code: 'ESOCKET', responseCode: 554 }]) { const r = cc.falhaDoEmail(erro(o), email); assert.ok(r.insistir === false && /^o servidor de e-mail não aceitou: msg$/.test(r.erro), JSON.stringify(o)); }
  for (const o of [{ code: 'EMESSAGE', responseCode: 451 }, { code: 'EENVELOPE', responseCode: 450 }, { code: 'EAUTH', responseCode: 454 }]) assert.ok(cc.falhaDoEmail(erro(o), email).insistir === true, 'recusa temporária (4xx): ' + JSON.stringify(o));
  assert.ok(cc.falhaDoEmail('x', null).insistir === true);

  /* 6b) o reenvio pedido que falha avisa que era reenvio; o 1º envio, não. E a tentativa daqui anota só a ENTREGA: não vira "a Toolbox mostrou a chave certa", nem apaga a recusa */
  {
    const D = {}, dd = { arquivo: 'c.json', readJson: (f2, x) => (f2 in D ? JSON.parse(D[f2]) : x), writeJson: (f2, x) => { D[f2] = JSON.stringify(x); }, email: Object.assign({ EMAIL_USER: 'u', EMAIL_PASS: 'p', EMAIL_DEST: 'e@x' }, email), tag: 'T', nomeEmpresa: 'N', agora: () => agora, chave: 'CHAVE' };
    let cai = false; dd.enviarEmail = async () => { if (cai) throw erro({ code: 'ETIMEDOUT' }); };
    cai = true; assert.strictEqual('reenvio' in await cc.receber({ codigo: 'AB12CD34', forcar: true }, dd), false, 'nunca tinha ido: é o 1º envio');
    cai = false; assert.strictEqual((await cc.receber({ codigo: 'AB12CD34' }, dd)).via, 'enviado'); cai = true; const rr = await cc.receber({ codigo: 'AB12CD34', forcar: true }, dd); assert.ok(rr.reenvio === true && rr.via === 'falha_envio');
    cc.anotarTentativa(dd, cc.VIA_CHAVE_ERRADA); cc.anotarEntrega(dd, 'enviado', null); let t = cc.lerTentativas(dd);
    assert.ok(t.situacao === 'recusada' && t.recusada.vezes === 1 && t.aceita === null && t.entrega.via === 'enviado' && !('erro' in t.entrega) && JSON.parse(D['c-tentativas.json']).entrega.via === 'enviado', JSON.stringify(t));
    cc.anotarEntrega(dd, 'falha_envio', 'x'.repeat(400)); cc.anotarEntrega(dd, null); t = cc.lerTentativas(dd); assert.ok(t.entrega.via === 'falha_envio' && t.entrega.erro.length === 340 && t.situacao === 'recusada');
    assert.strictEqual(cc.lerTentativas(Object.assign({}, dd, { chave: 'NOVA' })).situacao, 'chave_trocada'); cc.anotarEntrega(Object.assign({}, dd, { chave: 'NOVA' }), 'enviado'); assert.strictEqual(cc.lerTentativas(Object.assign({}, dd, { chave: 'NOVA' })).situacao, 'chave_trocada', 'a fila não prova a chave nova');
  }

  assert.ok(/anotar: \(via, erro\) => cc\.anotarEntrega\(estado\(\), via, erro\)/.test(fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/rotas-comuns.js'), 'utf8')), 'a rota liga a fila na anotação da ENTREGA, não na da chave');

  /* 6c) o último e-mail que saiu: a HORA em que saiu (não a em que o pedido chegou), o mais novo do dia; de dias anteriores, só o dia */
  {
    const D = {}, dd = { arquivo: 'u.json', readJson: (f2, x) => (f2 in D ? JSON.parse(D[f2]) : x), writeJson: (f2, x) => { D[f2] = JSON.stringify(x); }, email: Object.assign({ EMAIL_USER: 'u', EMAIL_PASS: 'p', EMAIL_DEST: 'e@x' }, email), tag: 'T', nomeEmpresa: 'N', agora: () => agora, enviarEmail: async () => { agora += 30000; } };
    agora = Date.parse('2026-12-30T13:00:00Z'); const ue = () => cc.ultimaEntrega(JSON.parse(D['u.json']));
    await cc.receber({ codigo: 'AB12CD34' }, dd); assert.deepStrictEqual(ue(), { ultimo_dia: '2026-12-30', ultima_em: '2026-12-30T13:00:30.000Z' });
    await cc.receber({ codigo: 'AB12CD34', detalhes: MOT }, dd); assert.strictEqual(ue().ultima_em, '2026-12-30T13:01:00.000Z'); await cc.receber({ codigo: 'AB12CD34', forcar: true }, dd); assert.strictEqual(ue().ultima_em, '2026-12-30T13:01:30.000Z');
    assert.deepStrictEqual(cc.ultimaEntrega({ dia: '2026-12-31', enviados: [], anteriores: [{ dia: '2026-12-23' }, { dia: '2026-12-30' }] }), { ultimo_dia: '2026-12-30', ultima_em: null });
    assert.deepStrictEqual(cc.ultimaEntrega({ dia: '2026-12-23', enviados: [{ em: '2026-12-23T13:50:03.707Z' }] }), { ultimo_dia: '2026-12-23', ultima_em: '2026-12-23T13:50:03.707Z' }, 'o que foi gravado antes desta versão');
    assert.strictEqual(cc.ultimaEntrega({ dia: '2026-12-23', enviados: [{ em: '2026-12-23T15:00:00.000Z' }, { em: '2026-12-23T13:00:00.000Z' }, { em: 'torto' }] }).ultima_em, '2026-12-23T15:00:00.000Z', 'dois códigos no dia: o mais novo');
    for (const x of [null, {}, 'x', { enviados: [null], anteriores: [null] }]) assert.deepStrictEqual(cc.ultimaEntrega(x), { ultimo_dia: null, ultima_em: null });
  }
  /* 6d) o "Mandar agora" de novo ENQUANTO a fila tentava o reenvio (Codex #2144): com o `receber` de verdade, os dois entram na mesma vez e sai UM e-mail só */
  {
    const D = {}, saiu = []; let segura = null, cai = false; agora = Date.parse('2026-12-30T14:00:00Z');
    const dd = { arquivo: 'v.json', readJson: (f2, x) => (f2 in D ? JSON.parse(D[f2]) : x), writeJson: (f2, x) => { D[f2] = JSON.stringify(x); }, email: Object.assign({ EMAIL_USER: 'u', EMAIL_PASS: 'p', EMAIL_DEST: 'e@x' }, email), tag: 'T', nomeEmpresa: 'N', agora: () => agora,
      enviarEmail: async (m) => { if (cai) throw erro({ code: 'ETIMEDOUT' }); if (segura) await segura; agora += 5000; saiu.push(m.text); } };
    const manda = (e) => cc.receber(e, dd), REEN = { codigo: 'AB12CD34', forcar: true };
    marcados.length = 0; const h = fila({ arquivo: 'fila-v', mandar: manda }); await manda({ codigo: 'AB12CD34' }); assert.strictEqual(saiu.length, 1);
    cai = true; h.chegou(REEN, await manda(REEN)); cai = false; assert.ok(h.pendente()); agora += 120000;
    let solta; segura = new Promise((ok) => { solta = ok; }); const pessoa = manda(REEN), daFila = marcados.shift().fn(); segura = null; solta(); const [r1, r2] = await Promise.all([pessoa, daFila]);
    assert.ok(r1.via === 'reenviado' && r2.via === 'ja_enviado' && saiu.length === 2 && h.pendente() === null, JSON.stringify([r1.via, r2.via, saiu.length]));
    /* sem ninguém no meio, a fila reenvia; e o que leva o motorista que faltava vai mesmo tendo saído um depois */
    cai = true; h.chegou(REEN, await manda(REEN)); cai = false; agora += 120000; assert.strictEqual((await marcados.shift().fn()).via, 'reenviado'); assert.strictEqual(saiu.length, 3);
    assert.strictEqual((await manda(Object.assign({ depois_de: '2026-12-30T13:00:00.000Z' }, REEN))).via, 'ja_enviado');
    assert.strictEqual((await manda(Object.assign({ depois_de: '2026-12-30T13:00:00.000Z', detalhes: MOT }, REEN))).via, 'reenviado'); assert.ok(saiu.length === 4 && /JOSE/.test(saiu[3]));
  }

  /* 6e) a meia-noite passou enquanto a tentativa esperava a VEZ (outro envio na frente): o código de ontem não sai como o de hoje — Codex #2144 */
  {
    const D = {}, saiu = []; let solta; const segura = new Promise((ok) => { solta = ok; }); let prende = false; agora = Date.parse('2026-12-31T02:57:00Z');
    const dd = { arquivo: 'w.json', readJson: (f2, x) => (f2 in D ? JSON.parse(D[f2]) : x), writeJson: (f2, x) => { D[f2] = JSON.stringify(x); }, email: Object.assign({ EMAIL_USER: 'u', EMAIL_PASS: 'p', EMAIL_DEST: 'e@x' }, email), tag: 'T', nomeEmpresa: 'N', agora: () => agora, enviarEmail: async (m) => { if (prende) { prende = false; await segura; agora = Date.parse('2026-12-31T03:00:30Z'); } saiu.push(m.subject); } };
    marcados.length = 0; const h = fila({ arquivo: 'fila-w', mandar: (e) => cc.receber(e, dd) }); h.chegou({ codigo: 'AB12CD34' }, fora, '2026-12-30'); agora = Date.parse('2026-12-31T02:59:00Z');
    prende = true; const outro = cc.receber({ codigo: 'ZZ99YY88', dia: '2026-12-30' }, dd), daFila = marcados.shift().fn(); solta(); const [r1, r2] = await Promise.all([outro, daFila]);
    assert.ok(r1.via === 'enviado' && r2.via === 'dia_virou' && /era de 30\/12\/2026/.test(r2.erro) && saiu.length === 1 && h.pendente() === null && marcados.length === 0, JSON.stringify([r1, r2, saiu]));
    assert.strictEqual((await cc.receber({ codigo: 'AB12CD34', dia: '2026-12-31' }, dd)).via, 'enviado', 'o de hoje sai');
  }

  /* 7) o e-mail de verdade contra um servidor que aceita a conexão e nunca responde: desiste antes dos 60 s da Toolbox */
  const p = cc.PRAZOS_SMTP; assert.ok(p.dnsTimeout <= 10000 && p.connectionTimeout + p.greetingTimeout + p.socketTimeout < 60000 && p.socketTimeout >= 10000);
  const mudo = net.createServer((s) => { s.on('error', () => {}); }); await new Promise((ok) => mudo.listen(0, '127.0.0.1', ok));
  const antes = Object.assign({}, p); Object.assign(p, { greetingTimeout: 300 });
  const t0 = Date.now(); let e = null; try { await cc.enviarPorSmtp({ SMTP_HOST: '127.0.0.1', SMTP_PORT: mudo.address().port, EMAIL_USER: 'u@x', EMAIL_PASS: 'p' })({ to: 'a@b.c', subject: 's', text: 't' }); } catch (x) { e = x; }
  Object.assign(p, antes); mudo.close();
  assert.ok(e && Date.now() - t0 < 5000 && cc.falhaDoEmail(e, email).insistir === true && /não atendeu/.test(cc.falhaDoEmail(e, email).erro), String(e));

  /* 8) a linha no checkout: só com código pendente; some quando sai; o texto é escapado */
  {
    const vm = require('vm'), nos = {}; const cab = { nextSibling: 'depois', parentNode: { insertBefore: (n, d) => { assert.strictEqual(d, 'depois'); nos[n.id] = n; } } };
    const ctx = { $: (id) => nos[id] || null, esc: (t) => String(t).replace(/</g, '&lt;'), document: { querySelector: (q) => (q === 'header' ? cab : null), createElement: () => ({ style: {}, setAttribute() {}, innerHTML: '', remove() { delete nos[this.id]; } }) } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/painel-codigo-coleta.js'), 'utf8'), ctx);
    ctx.codigoDaColeta(null); ctx.codigoDaColeta({}); assert.deepStrictEqual(Object.keys(nos), []);
    ctx.codigoDaColeta({ codigo: 'AB<12' }); assert.ok(/AB&lt;12/.test(nos.codColeta.innerHTML) && /hoje/.test(nos.codColeta.innerHTML) && /o e-mail não saiu/.test(nos.codColeta.innerHTML));
    ctx.codigoDaColeta(undefined); assert.deepStrictEqual(Object.keys(nos), []);
    /* 27/12 — o OK (o dono: "tem q ter um jeito de tirar isso da frente"): sai neste aparelho, fica o atalho na linha dos números, e o código de amanhã aparece */
    {
      const G = {}, abre = (guarda) => { const n = {}, c = { $: (id) => n[id] || null, esc: (t) => String(t), localStorage: guarda, document: { querySelector: () => ({ nextSibling: null, parentNode: { insertBefore: (x) => { n[x.id] = x; } } }), createElement: () => ({ style: {}, setAttribute() {}, innerHTML: '', remove() { delete n[this.id]; } }) } };
        n.stats = { html: '', insertAdjacentHTML(_, h) { this.html += h; n.coletaChip = { remove() { delete n.coletaChip; } }; } }; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/painel-codigo-coleta.js'), 'utf8').split('{{PREFIXO}}').join('/amb'), c); return { n, c }; };
      const disco = { getItem: (k) => (k in G ? G[k] : null), setItem: (k, v) => { G[k] = String(v); } }; let { n, c } = abre(disco);
      c.codigoDaColeta({ codigo: 'B7646A75' }); assert.ok(/onclick="coletaOk\(\)"[^>]*>OK</.test(n.codColeta.innerHTML)); assert.strictEqual(c.avisoColeta(), '', 'com a faixa à vista, sem atalho');
      c.coletaOk(); assert.ok(!n.codColeta && /onclick="coletaVer\(\)"/.test(n.stats.html) && n.coletaChip); c.coletaOk(); assert.strictEqual(n.stats.html.split('coletaChip').length, 2, 'um atalho só'); assert.deepStrictEqual(G, { 'coletaVista/amb': 'B7646A75' }, 'a marca é da empresa');
      c.codigoDaColeta({ codigo: 'B7646A75' }); assert.ok(!n.codColeta && /código da coleta/.test(c.avisoColeta()), 'a lista que chega de 20 em 20 s não traz a faixa de volta');
      ({ n, c } = abre(disco)); c.codigoDaColeta({ codigo: 'B7646A75' }); assert.ok(!n.codColeta, 'nem recarregar a página'); c.codigoDaColeta(null); assert.strictEqual(c.avisoColeta(), '', 'o e-mail saiu: nem o atalho'); c.coletaOk();
      c.codigoDaColeta({ codigo: 'B7646A75' }); n.coletaChip = { remove() { delete n.coletaChip; } }; c.coletaVer(); assert.ok(n.codColeta && !n.coletaChip && c.avisoColeta() === '', 'o atalho traz a faixa de volta'); c.coletaOk();
      c.codigoDaColeta({ codigo: 'C1111111' }); assert.ok(n.codColeta && c.avisoColeta() === '', 'o código de amanhã aparece');
      for (const g of [undefined, { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } }]) { ({ n, c } = abre(g)); c.codigoDaColeta({ codigo: 'B7646A75' }); c.coletaOk(); c.codigoDaColeta({ codigo: 'B7646A75' }); assert.ok(!n.codColeta, 'sem guardar no navegador, vale na página aberta'); }
    }
    const html = require('../lib/checkout/painel/painel-galpao');
    assert.ok(/codigoDaColeta\(d\.coleta\);/.test(fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/painel-galpao.html'), 'utf8')) && html);
  }
  console.log('✅ ml-coleta-fila: o código que o e-mail não levou fica guardado, vai de novo sozinho e aparece no checkout; senha recusada não insiste');
  process.exit(0);
})().catch((e) => { console.log('FALHOU: ' + (e && e.stack)); process.exit(1); });
