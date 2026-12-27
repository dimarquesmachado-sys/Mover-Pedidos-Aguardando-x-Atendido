/* 27/12/2026 — a tela de criar as 12 fotos (o dono: GPT de um lado, Gemini do outro, "em qual posição que ela vai ser … até a 12").
   A rota de produção das duas empresas e o script da tela compilando. Marcador estável [IMAGENS-FOTOS]. */
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const raiz = path.join(__dirname, '..');

(async () => {
  for (const [pasta, empresa, logo] of [['amb-drive-imagens', 'AMBTotal', true], ['good-drive-imagens', 'GOOD Import', false]]) {
    const T = '[IMAGENS-FOTOS] ' + pasta + ': ';
    const mod = require(path.join(raiz, pasta, 'index.js'));
    const srv = http.createServer(async (q, s) => { if (!await mod.routes(async () => ({}))(q, s, new URL(q.url, 'http://x'))) { s.writeHead(404); s.end(); } });
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    const pedir = async (rota) => { const x = await fetch('http://127.0.0.1:' + srv.address().port + rota); return { st: x.status, tipo: x.headers.get('content-type'), corpo: Buffer.from(await x.arrayBuffer()) }; };
    const r = await pedir('/' + pasta + '/fotos');
    const html = String(r.corpo);
    assert.ok(r.st === 200 && html.includes(empresa) && !html.includes('{{'), T + 'a tela abre preenchida');
    new Function(/<script>([\s\S]*)<\/script>/.exec(html)[1]);
    assert.ok(html.includes("CL='" + pasta + "_logo'"), T + 'o logo guardado é o desta empresa');
    const usa = /usaLogo\('([^']*)'\)/.exec(html)[1];
    assert.strictEqual(!!usa, logo, T + 'o logo');
    if (usa) {
      const l = await pedir(usa);
      assert.ok(l.st === 200 && /image\/png/.test(l.tipo) && l.corpo.subarray(1, 4).toString() === 'PNG', T + 'o endereço do logo entrega a imagem');
    }
    assert.ok(fs.readFileSync(path.join(raiz, 'public', pasta, 'index.html'), 'utf8').includes('/' + pasta + '/fotos"'), T + 'o botão na tela de Imagens');
  }
  console.log('[IMAGENS-FOTOS] ok — a tela, o logo e o botão, nas duas empresas');
  process.exit(0);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
