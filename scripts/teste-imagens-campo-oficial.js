'use strict';
/* 31/12/2026 — as fotos que o Bling aceita pelo campo de sempre ("externa") e NÃO grava: a 2ª tentativa pelo campo OFICIAL da API, "imagensURL"
   (lib/drive-imagens-bling › atualizarImagens). O dono, com o kit de variações em que as fotos não copiavam: "não tá conseguindo copiar as imagens, pq será?" — o Bling respondia
   200 (só com um aviso de estoque) e os 7 produtos seguiam sem foto: o pai do kit, as variações com composição e a extra, sem composição. Na referência da API do Bling
   (PATCH /produtos/{idProduto}, lida em 31/12/2026) o campo de escrita é `midia.imagens.imagensURL`; "externa" não existe lá.
   A peça de produção, com a rede do Bling falsa e sem o porteiro (com ele cada chamada entra na fila da conta, e um 429 põe a conta em pausa).
   Marcador estável [FOTOS-CAMPO-OFICIAL]. */
const assert = require('assert');
const { criar } = require('../lib/drive-imagens-bling');
const T = (t) => '[FOTOS-CAMPO-OFICIAL] ' + t;
const B = { banco: {}, antes: null };
const resp = (st, c) => ({ ok: st < 300, status: st, headers: { get: () => null }, text: async () => JSON.stringify(c) });
/* como o Bling de verdade: pelo "externa" cada posição troca a que estava lá (o link vazio tira); pelo "imagensURL" fica a lista mandada. `comExterna` e `comOficial`: o que ESTE
   produto grava de cada campo (o kit de variações do dono aceitava o "externa" e não gravava nada); `diz`: o que vem junto do 200 */
const rede = async (url, op) => {
  const u = new URL(url), id = u.pathname.split('/').pop(); assert.strictEqual(u.origin + u.pathname.replace(/\/\d+$/, ''), 'https://api.bling.com.br/Api/v3/produtos'); assert.strictEqual(op.headers.Authorization, 'Bearer t');
  const x = B.antes && B.antes(op, id); if (x) return x;
  const p = B.banco[id]; if (!p) return resp(404, {});
  if (op.method === 'PATCH') { const c = JSON.parse(op.body), im = c.midia.imagens, campo = Object.keys(im)[0]; assert.deepStrictEqual(Object.keys(im), [campo], 'um campo de foto por pedido'); p.patch = c; (p.patches = p.patches || []).push(campo);
    if (campo === 'imagensURL') p.midia.imagens.externas = (p.comOficial || ((l) => l))(im.imagensURL).filter((f) => f.link);
    else { const e = p.midia.imagens.externas; (p.comExterna || ((l) => l))(im.externa).forEach((f, i) => { e[i] = f; }); p.midia.imagens.externas = e.filter((f) => f.link); }
    return resp(200, p.diz || {}); }
  return resp(200, { data: JSON.parse(JSON.stringify(p)) });
};
const BL = criar({ tokens: { garantirToken: async () => 't', renovarToken: async () => 't', lerTokens: () => ({ access_token: 't' }) }, conta: 'teste', rotulo: 'imagens-teste', pausaMs: 0, buscar: rede, porteiro: { chamar: (f) => f() } });
const prod = (id, o) => { B.banco[id] = Object.assign({ id, codigo: 'KV' + id, nome: 'KV' + id, formato: 'S', midia: { imagens: { externas: [], internas: [] } } }, o); return B.banco[id]; };
const nada = () => [], surdo = (id, o) => prod(id, Object.assign({ comExterna: nada }, o));
/* → ['gravou'] | [foi conferido e não entrou?, a mensagem] */
const falha = async (id, urls) => { try { await BL.atualizarImagens(id, urls); } catch (e) { return [e.naoGravou === true, e.message]; } return ['gravou']; };

(async () => {
  const ditos = [], fala = console.log; console.log = (...a) => ditos.push(a.join(' '));
  try {
    /* ═ o caso do dono: o produto sem foto em que o "externa" é aceito e não grava recebe a 2ª tentativa pelo oficial, na hora, e a foto é conferida de novo ═ */
    let p = surdo(30), r = await BL.atualizarImagens(30, ['a', 'b']);
    assert.deepStrictEqual([r, p.patches, p.patch, p.midia.imagens.externas], [{ ok: true, via: 'imagensURL', qtdExternas: 2, qtdInternasMantidas: 0, qtdExternasConfirmadas: 2 }, ['externa', 'imagensURL'], { midia: { imagens: { imagensURL: [{ link: 'a' }, { link: 'b' }] } } }, [{ link: 'a' }, { link: 'b' }]], T('o oficial entra, com os mesmos links e na ordem'));
    assert.deepStrictEqual(ditos, ['[imagens-teste] fotos do produto 30: o Bling aceitou o "externa" e não gravou; entraram pelo campo oficial (imagensURL)'], T('fica dito no registro, sem link nenhum'));
    /* o kit (formato E) leva a composição nas duas tentativas */
    p = surdo(31, { formato: 'E', estrutura: { componentes: [{ produto: { id: 50 }, quantidade: 4 }] } }); await BL.atualizarImagens(31, ['a']);
    assert.deepStrictEqual([p.patches, p.patch.estrutura.componentes, Object.keys(p.patch).sort()], [['externa', 'imagensURL'], [{ componente: { id: 50 }, quantidade: 4 }], ['estrutura', 'midia']], T('a composição vai junto no oficial também'));

    /* ═ o que já funciona não muda ═ */
    ditos.length = 0; p = prod(32); r = await BL.atualizarImagens(32, ['a']); assert.deepStrictEqual([r.via, p.patches, ditos], ['externa', ['externa'], []], T('quem grava pelo de sempre nem tenta o oficial'));
    /* tirar foto é com o "externa" (a lista menor, com o resto em branco — as 9 do TikTok): 3 viram 1, num pedido só */
    p = prod(39, { midia: { imagens: { externas: [{ link: 'x' }, { link: 'y' }, { link: 'z' }], internas: [{}] } } }); r = await BL.atualizarImagens(39, ['x']);
    assert.deepStrictEqual([r.via, r.qtdInternasMantidas, p.patches, p.patch.midia.imagens.externa, p.midia.imagens.externas], ['externa', 1, ['externa'], [{ link: 'x' }, { link: '' }, { link: '' }], [{ link: 'x' }]]);
    /* o pedido de deixar SEM foto o produto que já não tinha nenhuma (ficou com 0, e era pra ficar com 0) */
    p = prod(38); r = await BL.atualizarImagens(38, []); assert.deepStrictEqual([r.ok, r.via, r.qtdExternasConfirmadas, p.patches], [true, 'externa', 0, ['externa']]);

    /* ═ SÓ no caso visto, o produto que ficou sem NENHUMA foto: o que tinha foto e segue com ela não vai pro oficial, nem o que ficou com alguma das novas ═ */
    p = surdo(33, { midia: { imagens: { externas: [{ link: 'velha' }], internas: [] } } }); assert.deepStrictEqual([await falha(33, ['a', 'b']), p.patches], [[true, 'o Bling aceitou, mas ficou com 1 foto(s) em vez de 2 (e não disse por quê)'], ['externa']], T('tinha foto: fica como era'));
    /* (o que tinha foto e o "externa" só apagou — ficou sem nenhuma — é o mesmo caso: vai pelo oficial) */
    p = prod(40, { midia: { imagens: { externas: [{ link: 'velha' }], internas: [] } }, comExterna: (l) => l.map(() => ({ link: '' })) }); r = await BL.atualizarImagens(40, ['a', 'b']); assert.deepStrictEqual([r.via, p.patches, p.midia.imagens.externas], ['imagensURL', ['externa', 'imagensURL'], [{ link: 'a' }, { link: 'b' }]]); ditos.length = 0;
    p = surdo(34, { comExterna: (l) => l.slice(0, 1) }); assert.deepStrictEqual([await falha(34, ['a', 'b']), p.patches], [[true, 'o Bling aceitou, mas ficou com 1 foto(s) em vez de 2 (e não disse por quê)'], ['externa']], T('ficou com uma: não se manda de novo por cima'));

    /* ═ nem pelo oficial: a foto NÃO entrou, e a tela fica sabendo que foram os dois campos e o que o Bling respondeu no oficial ═ */
    p = surdo(35, { comOficial: nada }); assert.deepStrictEqual([await falha(35, ['a', 'b']), p.patches], [[true, 'o Bling aceitou, mas ficou com 0 foto(s) em vez de 2, pelos dois campos de foto da API dele (e não disse por quê)'], ['externa', 'imagensURL']]);
    surdo(36, { comOficial: nada, diz: { data: { id: 36, warnings: ['a URL não é de imagem'] } } }); assert.deepStrictEqual(await falha(36, ['a']), [true, 'o Bling aceitou, mas ficou com 0 foto(s) em vez de 1, pelos dois campos de foto da API dele — o Bling respondeu: a URL não é de imagem']);
    surdo(37, { comOficial: (l) => l.concat(l) }); assert.deepStrictEqual(await falha(37, ['a']), [true, 'o Bling aceitou, mas ficou com 2 foto(s) em vez de 1, pelos dois campos de foto da API dele (e não disse por quê)'], T('o oficial que dobra a foto não passa por certo'));
    assert.deepStrictEqual(ditos, [], T('só diz que entrou quando entrou'));

    /* ═ (01/01/2027) A CONTAGEM NÃO BASTA: o produto que JÁ TINHA a mesma quantidade de fotos, no Bling que aceita e ignora (a Girassol, na noite de 31/12) — as fotos que
       ficaram são exatamente as de antes e não as mandadas: NÃO gravou, num pedido só (quem tinha foto não vai pro oficial) ═ */
    const com = (...ls) => ({ midia: { imagens: { externas: ls.map((link) => ({ link })), internas: [] } } });
    p = surdo(70, com('velha')); assert.deepStrictEqual([await falha(70, ['a']), p.patches, p.midia.imagens.externas], [[true, 'o Bling aceitou, mas NÃO trocou as fotos: o produto continua com a(s) mesma(s) 1 de antes (e não disse por quê)'], ['externa'], [{ link: 'velha' }]], T('1 de antes, 1 mandada, nada trocado'));
    surdo(71, Object.assign(com('x', 'y'), { diz: { data: { id: 71, warnings: ['imagem ignorada'] } } })); assert.deepStrictEqual(await falha(71, ['a', 'b']), [true, 'o Bling aceitou, mas NÃO trocou as fotos: o produto continua com a(s) mesma(s) 2 de antes — o Bling respondeu: imagem ignorada']);
    /* a ORDEM também é foto trocada (as 9 do TikTok reordenam): as mesmas duas, na ordem de antes, não são o que foi pedido */
    surdo(72, com('x', 'y')); assert.deepStrictEqual((await falha(72, ['y', 'x']))[0], true, T('a ordem não mudou'));
    /* mandar de novo AS MESMAS fotos, na mesma ordem: não há o que trocar — vale, grave o Bling ou não */
    p = surdo(73, com('x', 'y')); r = await BL.atualizarImagens(73, ['x', 'y']); assert.deepStrictEqual([r.ok, r.via, r.qtdExternasConfirmadas, p.patches], [true, 'externa', 2, ['externa']], T('as mesmas de antes'));
    /* e o que funciona segue funcionando: a foto de antes trocada pela nova; a ordem trocada; a lista que encolhe */
    p = prod(74, com('velha')); r = await BL.atualizarImagens(74, ['a']); assert.deepStrictEqual([r.ok, p.midia.imagens.externas], [true, [{ link: 'a' }]]);
    p = prod(75, com('x', 'y')); r = await BL.atualizarImagens(75, ['y', 'x']); assert.deepStrictEqual([r.ok, p.midia.imagens.externas], [true, [{ link: 'y' }, { link: 'x' }]]);
    /* o Bling que trocou UMA das duas (a contagem bate, e não ficou como antes): segue valendo como antes desta conferência — ela só pega o "nada mudou" */
    p = prod(76, Object.assign(com('x', 'y'), { comExterna: (l) => l.slice(0, 1) })); r = await BL.atualizarImagens(76, ['a', 'b']); assert.deepStrictEqual([r.ok, p.midia.imagens.externas], [true, [{ link: 'a' }, { link: 'y' }]]);
    /* o produto sem foto que segue sem foto depois de pedir "nenhuma": nada de antes pra comparar, vale */
    p = surdo(77); r = await BL.atualizarImagens(77, []); assert.strictEqual(r.ok, true);

    /* ═ o Bling RECUSOU o oficial (4xx): a foto não entrou, com o que ele disse. Sem resposta (queda, 408, 429 até a última tentativa, 5xx, a leitura de volta que cai): não se
       sabe — o erro sobe como veio, e quem chama diz "não consegui conferir" ═ */
    const noOficial = (st, c) => { B.antes = (op) => (op.method === 'PATCH' && JSON.parse(op.body).midia.imagens.imagensURL ? resp(st, c) : null); };
    for (const st of [400, 401, 403, 404, 422, 499]) { surdo(1000 + st); noOficial(st, { error: { type: 'VALIDATION_ERROR', description: 'a URL da imagem é inválida' } }); const f = await falha(1000 + st, ['a']);
      assert.ok(f[0] === true && f[1].startsWith('o Bling aceitou pelo campo de sempre e não gravou; pelo campo oficial (imagensURL) ele recusou: Bling PATCH /produtos/' + (1000 + st) + ' ' + st + ':') && f[1].includes('a URL da imagem é inválida'), T(st + ': ' + f)); }
    for (const [st, diz] of [[408, /408/], [429, /429/], [500, /500/], [503, /fora do ar/], [399, /399/]]) { surdo(2000 + st); noOficial(st, {}); const f = await falha(2000 + st, ['a']); assert.ok(f[0] === false && diz.test(f[1]) && !/recusou/.test(f[1]), T(st + ' não é "não entrou": ' + f)); }
    surdo(60); B.antes = (op) => { if (op.method === 'PATCH' && JSON.parse(op.body).midia.imagens.imagensURL) throw new Error('socket hang up'); return null; }; assert.deepStrictEqual(await falha(60, ['a']), [false, 'socket hang up'], T('a rede caiu no oficial'));
    /* a leitura de volta do oficial que falha — caiu (500) ou foi negada (403, 404): o PATCH já tinha sido aceito, então não se sabe se a foto entrou; não é "recusou" */
    for (const st of [500, 403, 404]) { surdo(3000 + st); let lidas = 0; B.antes = (op, id) => (id === String(3000 + st) && op.method === 'GET' && ++lidas === 3 ? resp(st, {}) : null); const f = await falha(3000 + st, ['a']);
      assert.ok(f[0] === false && new RegExp('GET /produtos/' + (3000 + st) + ' ' + st).test(f[1]) && !/recusou/.test(f[1]), T('a leitura de volta do oficial deu ' + st + ': ' + f)); } B.antes = null;
    /* e o que NÃO mudou no 1º pedido: recusado (400) ou fora do ar, sobe como sempre, sem 2ª tentativa */
    p = surdo(62); B.antes = (op) => (op.method === 'PATCH' ? resp(400, { error: 'x' }) : null); { const f = await falha(62, ['a']); assert.ok(f[0] === false && /PATCH \/produtos\/62 400/.test(f[1]) && !p.patches, T('o 1º recusado: ' + f)); } B.antes = null;
    assert.deepStrictEqual(await falha(999, ['a']), [false, 'Bling GET /produtos/999 404: {}'], T('o produto que não existe'));
  } finally { console.log = fala; }
  console.log('[FOTOS-CAMPO-OFICIAL] ok — aceito e sem foto pelo campo de sempre, a 2ª tentativa vai pelo campo oficial da API; recusado é "não entrou", sem resposta é "não sei"; a contagem que bate com as fotos de antes intactas é "não trocou"; o que já funciona não muda');
})().catch((e) => { console.error('FALHOU', e.stack); process.exit(1); });
