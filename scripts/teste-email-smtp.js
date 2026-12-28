'use strict';
/* 27/12/2026 — O E-MAIL DAS TRÊS EMPRESAS PAROU JUNTO EM 25/12: a porta 465 "não atende" (Connection timeout). lib/email-smtp manda pela outra porta e, se nenhuma abre, diz quem barra.
   A: as portas (com o nodemailer de mentira) · B: o servidor de verdade, na máquina · C: o texto que a Central e o conector mostram, e o e-mail da etiqueta */
const assert = require('assert'), net = require('net'), S = require('../lib/email-smtp'), CC = require('../lib/checkout/ml-codigo-coleta');
const E = (porta) => ({ SMTP_HOST: 'smtp.x.com', SMTP_PORT: porta, EMAIL_USER: 'loja@x.com', EMAIL_PASS: 'p' }), M = { to: 'a@b.c', subject: 's', text: 't' };
const naoAbre = () => Object.assign(new Error('Connection timeout'), { code: 'ETIMEDOUT', command: 'CONN' });
/* responde: { porta: () => erro | null } */
const falso = (responde) => { const idas = [], fechou = []; return { idas, fechou, nodemailer: { createTransport: (c) => ({ sendMail: async (m) => { idas.push([c.port, c.secure, c.requireTLS === true, m.from, m.to]); assert.ok(c.connectionTimeout <= 10000 && c.socketTimeout > 0, 'com prazo'); const e = responde[c.port] && responde[c.port](); if (e) throw e; }, close: () => fechou.push(c.port) }) } }; };
(async () => {
  const log = console.log, dito = []; console.log = (t) => dito.push(t);
  try {
    /* ═══ A ═══ */
    S._limpar(); let f = falso({}); assert.deepStrictEqual(await S.enviar(E(465), M, f), { porta: 465 }); assert.deepStrictEqual([f.idas, f.fechou, dito], [[[465, true, false, 'loja@x.com', 'a@b.c']], [465], []], 'a que atende: igual a antes');
    f = falso({ 465: naoAbre }); assert.deepStrictEqual(await S.enviar(E(465), M, f), { porta: 587 }); assert.deepStrictEqual([f.idas.map((x) => x.slice(0, 3)), f.fechou], [[[465, true, false], [587, false, true]], [465, 587]], 'a 587 só com criptografia: a senha nunca vai aberta'); assert.ok(/saiu pela 587/.test(dito.join()));
    f = falso({ 465: naoAbre }); await S.enviar(E(465), M, f); assert.deepStrictEqual(f.idas.map((x) => x[0]), [587], 'lembra a que atendeu: não espera a outra de novo'); f = falso({ 587: naoAbre }); assert.deepStrictEqual([await S.enviar(E(465), M, f), f.idas.map((x) => x[0])], [{ porta: 465 }, [587, 465]], 'e volta, se ela parar');
    S._limpar(); await S.enviar(E(465), M, falso({ 465: naoAbre })); await S.enviar(Object.assign(E(465), { SMTP_HOST: 'terceiro.com' }), M, f = falso({})); assert.strictEqual(f.idas[0][0], 465, 'o servidor de uma empresa não ensina o de outra');
    S._limpar(); f = falso({ 587: naoAbre }); assert.deepStrictEqual(await S.enviar(E(587), M, f), { porta: 465 }, 'quem usa a 587 também tem a outra'); await S.enviar(Object.assign(E(465), { SMTP_HOST: 'outro.com' }), M, f = falso({})); assert.strictEqual(f.idas[0][0], 465, 'a lembrança é do servidor');
    /* recusou a senha, ou caiu depois de conectar: nada de outra porta (o e-mail podia sair duas vezes) */
    for (const e of [{ code: 'EAUTH', command: 'AUTH PLAIN', responseCode: 535 }, { code: 'ETIMEDOUT', command: 'DATA' }, { code: 'ECONNECTION', command: 'CONN', responseCode: 554 }, {}]) { S._limpar(); f = falso({ 465: () => Object.assign(new Error('x'), e) }); const r = await S.enviar(E(465), M, f).catch((x) => x); assert.deepStrictEqual([f.idas.length, r.barrado_por, r.message], [1, undefined, 'x'], JSON.stringify(e)); assert.deepStrictEqual(f.fechou, [465]); }
    /* nenhuma abriu: quem barra */
    for (const [atende, quem] of [[true, 'hospedagem'], [false, 'servico']]) { S._limpar(); f = falso({ 465: naoAbre, 587: () => Object.assign(new Error('recusou'), { code: 'ECONNREFUSED', command: 'CONN' }) }); const r = await S.enviar(E(465), M, Object.assign(f, { atendeDeFora: async () => atende })).catch((x) => x); assert.deepStrictEqual([r.message, r.portas, r.barrado_por], ['Connection timeout', [465, 587], quem]); }
    f = falso({ 2525: naoAbre }); { const r = await S.enviar(E(2525), M, Object.assign(f, { atendeDeFora: async () => true })).catch((x) => x); assert.deepStrictEqual([r.portas, f.idas.length], [[2525], 1], 'porta de outro tipo: só ela'); }

    /* ═══ B — na máquina: o que não abre, o que atende, e a conferência de fora com a resposta guardada ═══ */
    const srv = net.createServer((s) => { s.on('error', () => {}); }); let abriu = 0; srv.on('connection', () => abriu++); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const aberta = srv.address().port;
    S._limpar(); assert.strictEqual(await S.atendeDeFora({ host: '127.0.0.1', port: aberta }), true); assert.strictEqual(await S.atendeDeFora({ host: '127.0.0.1', port: 1 }), true, 'a resposta vale uns minutos: não bate toda hora'); S._limpar(); await new Promise((ok) => srv.close(ok)); assert.strictEqual(await S.atendeDeFora({ host: '127.0.0.1', port: aberta }), false); assert.strictEqual(abriu, 1);
    { const r = await S.enviar({ SMTP_HOST: '127.0.0.1', SMTP_PORT: aberta, EMAIL_USER: 'u@x', EMAIL_PASS: 'p' }, M, { atendeDeFora: async () => true }).catch((x) => x); assert.strictEqual(r.barrado_por, 'hospedagem', 'o erro do nodemailer de verdade quando a porta não abre: ' + r.command + ' ' + r.code); }

    /* ═══ C ═══ */
    const erro = (quem, portas) => Object.assign(naoAbre(), { portas, barrado_por: quem }), conta = E(465);
    assert.deepStrictEqual(CC.falhaDoEmail(erro('hospedagem', [587, 465]), conta), { ok: false, via: 'falha_envio', insistir: true, erro: 'o servidor de e-mail (smtp.x.com, portas 465 e 587) não atendeu: Connection timeout. Outro servidor de e-mail atendeu daqui: quem barra (ou está fora do ar) é a hospedagem deste' });
    assert.ok(/porta 465\) não atendeu: Connection timeout\. Nenhum servidor de e-mail atende daqui: quem barra é onde o sistema roda \(o Render\)$/.test(CC.falhaDoEmail(erro('servico', [465]), conta).erro)); assert.strictEqual(CC.falhaDoEmail(naoAbre(), conta).erro, 'o servidor de e-mail (smtp.x.com, porta 465) não atendeu: Connection timeout'); assert.strictEqual(CC.falhaDoEmail(Object.assign(new Error('535'), { code: 'EAUTH', responseCode: 535 }), conta).insistir, false);
    assert.ok(CC.falhaDoEmail(erro('hospedagem', [587, 465]), Object.assign({}, conta, { SMTP_HOST: 'br226.hostgator.com.br' })).erro.length < 220, 'cabe inteiro no conector'); assert.strictEqual(CC.PRAZOS_SMTP, S.PRAZOS);
    /* o e-mail da etiqueta (lib/checkout/email-docs), com a peça de produção: a folha pronta, e o erro que a tela mostra */
    { const fs = require('fs'), os = require('os'), path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mail-')); fs.mkdirSync(path.join(dir, '7')); fs.writeFileSync(path.join(dir, '7', 'pedido.json'), JSON.stringify({ numero: 7, marketplace: 'shopee', cliente: 'X' })); const real = S.enviar, foi = [];
      const D = require('../lib/checkout/email-docs').criar({ tag: 'T', base: Object.assign(E(465), { ARQUIVO_DIR: dir, CACHE_DIR: dir, EMAIL_DEST: 'estoque@x.com', ETIQ_FORMATO: 'ZPL', MKT_NOME: {}, readJson: (a, d) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return d; } } }), pecas: { nf: {}, etiquetas: { etiquetaPdf: async () => Buffer.from('%PDF') }, 'danfe-simplificado': {}, 'fusao-etiqueta': {} } });
      try { S.enviar = async (e, m) => { foi.push([e.SMTP_HOST, e.SMTP_PORT, m.to, m.attachments.length]); }; assert.strictEqual((await D.enviarEmailDocs('7', 'eu')).ok, true); assert.deepStrictEqual(foi, [['smtp.x.com', 465, 'estoque@x.com', 1]]);
        S.enviar = async () => { throw erro('hospedagem', [465, 587]); }; assert.strictEqual((await D.enviarEmailDocs('7', 'eu')).erro, 'o e-mail não saiu: o servidor de e-mail (smtp.x.com, portas 465 e 587) não atendeu. Outro servidor de e-mail atendeu daqui: quem barra (ou está fora do ar) é a hospedagem deste'); S.enviar = async () => { throw new Error('535 senha'); }; assert.strictEqual((await D.enviarEmailDocs('7', 'eu')).erro, 'falha no envio SMTP: 535 senha');
      } finally { S.enviar = real; fs.rmSync(dir, { recursive: true, force: true }); } }
  } finally { console.log = log; }
  console.log('✓ o e-mail num lugar só: a outra porta quando a configurada não abre, só com criptografia, sem mandar duas vezes; e quem está barrando, dito');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
