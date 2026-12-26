'use strict';
/* 25/10 — a poda do bucket da expedição virou PEÇA ÚNICA (lib/checkout/limpeza-expedicao): era limpeza.js (Girassol) e
   amb-limpeza.js (AMB), idênticos a menos do prefixo da rota. Prova de EQUIVALÊNCIA com o código de antes (fixture),
   contra um Storage de mentira local (o formato da API do Supabase): a poda (rotina da madrugada) e a rota (simular e
   apagar) fazem as MESMAS chamadas e respondem igual; sem admin, 404; cada empresa no prefixo dela.
   26/12 (Codex A160) — o que mudou de propósito: só conta como apagado (e como MB liberado) o que o Supabase CONFIRMOU na resposta; e a
   lista recusada, ilegível, vazia ou sem resposta é ERRO, nunca "nada a apagar". Se a poda falha calada, o depósito enche (1 GB) e a foto
   nova da Expedição para de subir. */
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const raiz = path.join(__dirname, '..');

(async () => {
  const velhosArq = Array.from({ length: 5 }, (_, i) => ({ name: 'velho' + i + '.jpg', created_at: '2026-01-0' + (i + 1) + 'T00:00:00Z', metadata: { size: 1048576 } }));
  const novos = [{ name: 'novo.jpg', created_at: new Date().toISOString(), metadata: { size: 2048 } }];
  let log = [], modo = '';   /* o que o Storage de mentira faz de errado */
  const srv = http.createServer((req, res) => {
    let corpo = ''; req.on('data', (c) => { corpo += c; }); req.on('end', () => {
      log.push(req.method + ' ' + req.url + ' ' + corpo);
      res.setHeader('Content-Type', 'application/json');
      if (req.method === 'POST' && /\/storage\/v1\/object\/list\//.test(req.url)) {
        const b = JSON.parse(corpo || '{}'); let todos = velhosArq.concat(novos);
        if (modo === 'lista500') { res.statusCode = 500; return res.end('{}'); }
        if (modo === 'listaIlegivel') return res.end('[');
        if (modo === 'listaObjeto') return res.end('{"message":"x"}');
        if (modo === 'listaVazia') return res.end('[]');   /* a chave sem permissão de ver: 200 com nada */
        if (modo === 'listaPendura') return;
        if (modo === 'muitos' || modo === 'pagina2Ilegivel' || modo === 'umLoteFalha') todos = Array.from({ length: 250 }, (_, i) => ({ name: 'm' + i, created_at: '2026-01-01T00:00:00Z', metadata: { size: 1048576 } })).concat(novos);
        if (modo === 'pagina2Ilegivel' && b.offset) return res.end('[');
        return res.end(JSON.stringify(todos.slice(b.offset || 0, (b.offset || 0) + (b.limit || 100))));
      }
      if (req.method === 'DELETE' && modo === 'del500') { res.statusCode = 500; return res.end('{}'); }
      if (req.method === 'DELETE' && modo === 'del403') { res.statusCode = 403; return res.end('{}'); }
      if (req.method === 'DELETE' && modo === 'delCalado') return res.end('[]');   /* a chave que lista e não apaga: 200 com a lista vazia */
      if (req.method === 'DELETE' && modo === 'delIlegivel') return res.end('ok');
      if (req.method === 'DELETE' && modo === 'delParcial') return res.end(JSON.stringify(JSON.parse(corpo).prefixes.slice(1).map((n) => ({ name: n }))));
      if (req.method === 'DELETE' && modo === 'umLoteFalha' && /"m0"/.test(corpo)) { res.statusCode = 502; return res.end(''); }
      if (req.method === 'DELETE') return res.end(JSON.stringify(JSON.parse(corpo || '{}').prefixes.map((n) => ({ name: n }))));
      res.statusCode = 404; res.end('{}');
    });
  });
  await new Promise((r) => srv.listen(0, r));
  process.env.EXPEDICAO_SUPABASE_URL = 'http://127.0.0.1:' + srv.address().port;
  process.env.EXPEDICAO_STORAGE_KEY = 'k-teste';
  process.env.ADMIN_KEY = 'adm-teste';
  const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);   /* sem as pausas entre lotes */
  const _agora = Date.now; const FIXO = Date.now(); Date.now = () => FIXO;   /* o mesmo "agora" nas duas rodadas (o corte da poda) */

  const arqAntigo = path.join(raiz, 'amb-checkout-offline', '_limpeza_antiga_teste.js');
  fs.writeFileSync(arqAntigo, fs.readFileSync(path.join(__dirname, 'fixtures', 'limpeza-antes-da-peca.js'), 'utf8'));
  try {
    const velho = require(arqAntigo), novo = require(path.join(raiz, 'amb-checkout-offline', 'amb-limpeza.js'));
    const rodar = async (fn) => { log = []; const r = await fn(); return JSON.stringify({ r, log }); };
    // a poda da madrugada
    const soAntigo = async () => { const r = await novo.podarExpedicao(45, 3); return { apagados: r.apagados, mb: r.mb, erro: r.erro }; };   /* (os campos novos ficam fora da comparação) */
    assert.strictEqual(await rodar(soAntigo), await rodar(() => velho.podarExpedicao(45, 3)), 'a poda (madrugada) fez diferente');
    // a rota: sem admin, simular e apagar
    const chamar = async (mod, q) => {
      const h = mod.rotasLimpeza({ validarSessao: () => null });
      const res = { c: 0, b: '', writeHead(c) { this.c = c; }, setHeader() {}, end(x) { this.b = String(x || ''); } };
      const u = new URL('http://h/amb-checkout-offline/limpar-expedicao' + q);
      const tratou = await h({ method: 'GET', headers: {} }, res, u);
      return { tratou, c: res.c, b: res.b };
    };
    for (const q of ['', '?k=adm-teste&dias=3', '?k=adm-teste&dias=3&gravar=1']) {
      assert.strictEqual(await rodar(() => chamar(novo, q)), await rodar(() => chamar(velho, q)), 'a rota respondeu diferente (' + (q || 'sem chave') + ')');
    }
    const semChave = await chamar(novo, '');
    assert.ok(semChave.tratou && semChave.c === 404, 'a rota da limpeza respondeu sem admin');
    const apagou = JSON.parse((await chamar(novo, '?k=adm-teste&dias=30&gravar=1')).b);
    assert.ok(apagou && (apagou.apagados > 0 || apagou.ok), 'o caso de teste não apagou nada (a comparação não provaria nada): ' + JSON.stringify(apagou).slice(0, 200));

    /* 26/12 (Codex A160): cada jeito de falhar → [apagados, mb, candidatos, teto] e o motivo */
    const caso = async (m, max) => { modo = m; log = []; const r = await novo.podarExpedicao(45, max || 3000); modo = ''; return r; };
    const conf = async (m, esperado, motivo, max) => { const r = await caso(m, max); assert.deepStrictEqual([r.apagados, r.mb, r.candidatos, r.teto], esperado, m + ': ' + JSON.stringify(r)); assert.ok(motivo ? motivo.test(String(r.erro)) : r.erro === null, m + ': ' + r.erro); };
    await conf('', [5, 5, 5, false], null);
    await conf('', [3, 3, 3, true], null, 3);                                       // chegou no máximo da noite: sobrou
    await conf('del500', [0, 0, 5, false], /DELETE HTTP 500/);                       // o caso do Codex: anunciava os MB que não saíram
    await conf('del403', [0, 0, 5, false], /DELETE HTTP 403/);
    await conf('delCalado', [0, 0, 5, false], /não confirmou 5 de 5/);               // 200 com nada: era "5 arquivos, 5 MB liberados"
    await conf('delIlegivel', [0, 0, 5, false], /resposta do DELETE veio ilegível/);
    await conf('delParcial', [4, 4, 5, false], /não confirmou 1 de 5/);
    await conf('lista500', [0, 0, 0, false], /listagem HTTP 500/);
    await conf('listaIlegivel', [0, 0, 0, false], /ilegível \(página 1\)/);
    await conf('listaObjeto', [0, 0, 0, false], /ilegível/);
    await conf('listaVazia', [0, 0, 0, false], /sem nenhuma foto/);
    await conf('muitos', [250, 250, 250, false], null);
    await conf('pagina2Ilegivel', [100, 100, 100, false], /ilegível \(página 2\)/);   // apaga o que viu, e diz que parou
    await conf('umLoteFalha', [150, 150, 250, false], /DELETE HTTP 502/);             // um lote recusado não para os outros (senão o depósito enche)
    await caso('del403'); const quantos = log.filter((l) => l.startsWith('DELETE')).length; assert.strictEqual(quantos, 1);
    { const _t = AbortSignal.timeout; AbortSignal.timeout = () => _t.call(AbortSignal, 200); try { await conf('listaPendura', [0, 0, 0, false], /sem resposta/); } finally { AbortSignal.timeout = _t; } }   // não segura a madrugada
    /* a rota: não diz "está no prazo" sem ter visto nada, nem "apagou" o que não foi confirmado */
    const rota = async (m, q) => { modo = m; const r = JSON.parse((await chamar(novo, '?k=adm-teste&dias=30' + q)).b); modo = ''; return r; };
    for (const q of ['', '&gravar=1']) { const r = await rota('listaVazia', q); assert.ok(r.ok === false && /sem nenhuma foto/.test(r.erro) && !r.msg && !r.simulacao, JSON.stringify(r)); }
    let rr = await rota('delCalado', '&gravar=1'); assert.ok(rr.ok === false && rr.apagados === 0 && rr.falhas === 5 && /EXPEDICAO_STORAGE_KEY/.test(rr.o_que_fazer), JSON.stringify(rr));
    rr = await rota('delParcial', '&gravar=1'); assert.ok(rr.ok === false && rr.apagados === 4 && rr.falhas === 1 && /não confirmou 1/.test(rr.erro.motivo), JSON.stringify(rr));
    rr = await rota('umLoteFalha', '&gravar=1'); assert.ok(rr.ok === false && rr.apagados === 150 && rr.falhas === 100, JSON.stringify(rr));
    rr = await rota('', ''); assert.ok(rr.ok && rr.simulacao && rr.para_apagar === 5 && !rr.gravou, JSON.stringify(rr));
  } finally { try { fs.unlinkSync(arqAntigo); } catch (e) {} global.setTimeout = _st; Date.now = _agora; srv.closeAllConnections(); srv.close(); }

  // cada empresa no prefixo dela, pela peça
  for (const [arq, pref] of [['girassol-backup-offline/limpeza.js', '/girassol-backup-offline'], ['amb-checkout-offline/amb-limpeza.js', '/amb-checkout-offline']]) {
    const s = fs.readFileSync(path.join(raiz, arq), 'utf8');
    assert.ok(s.includes("criarLimpeza({ base: require('./base'), prefixo: '" + pref + "' })") && s.split('\n').length < 8, arq + ': não é a peça com o prefixo da empresa');
  }
  console.log('ok — limpeza da expedição em peça única: a poda e a rota fazem as mesmas chamadas ao Storage e respondem igual ao código de antes; só conta o que o Supabase confirmou, e a lista que não veio é erro');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
