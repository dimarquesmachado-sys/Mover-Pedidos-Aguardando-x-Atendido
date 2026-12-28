/* 27/12/2026 — a tela de criar as 12 fotos (o dono: GPT de um lado, Gemini do outro, "em qual posição que ela vai ser … até a 12").
   A rota de produção das duas empresas e o script da tela compilando. Marcador estável [IMAGENS-FOTOS]. */
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const raiz = path.join(__dirname, '..');
const TELA = (() => { const c = require('vm').createContext({}); require('vm').runInContext(fs.readFileSync(path.join(raiz, 'public', 'comum', 'editor-foto.js'), 'utf8'), c); return c; })();

(async () => {
  for (const [pasta, empresa, logo] of [['amb-drive-imagens', 'AMBTotal', true], ['good-drive-imagens', 'GOOD Import', false], ['girassol-drive-imagens', 'Magazine Girassol', false]]) {
    const T = '[IMAGENS-FOTOS] ' + pasta + ': ';
    const mod = require(path.join(raiz, pasta, 'index.js'));
    const srv = http.createServer(async (q, s) => { if (!await mod.routes(async () => ({}))(q, s, new URL(q.url, 'http://x'))) { s.writeHead(404); s.end(); } });
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    const pedir = async (rota) => { const x = await fetch('http://127.0.0.1:' + srv.address().port + rota); return { st: x.status, tipo: x.headers.get('content-type'), corpo: Buffer.from(await x.arrayBuffer()) }; };
    const r = await pedir('/' + pasta + '/fotos');
    const html = String(r.corpo);
    assert.ok(r.st === 200 && html.includes(empresa) && !html.includes('{{'), T + 'a tela abre preenchida');
    new Function(/<script>([\s\S]*)<\/script>/.exec(html)[1]);
    /* 28/12, o dono: "o logo ficou mto grande … se eu quiser em baixo e à direita?" — o monta() da tela, com um canvas que anota onde desenhou */
    const js = /<script>([\s\S]*)<\/script>/.exec(html)[1], trecho = (ini, fim) => js.slice(js.indexOf(ini), js.indexOf(fim, js.indexOf(ini)));
    const onde = async (cfg1, logoW, logoH, i = 2) => {
      const LOGO = { width: logoW, height: logoH }, d = [], ctx = { fillRect() {}, drawImage: (im, x, y, w, h) => { if (im === LOGO) d.push([x, y, w, h].map(Math.round)); } };
      const f = new Function('LOGO', 'cfg1', 'ctx', 'window', `const temLogo=true,vez={},i=${i},orig={[i]:{width:1200,height:1920}},pronta={},cfg={},$=()=>({value:'1200x1920'}),document={createElement:()=>({getContext:()=>ctx,toDataURL:()=>'ok'})};
        ${trecho('const lugar=', '\n')}\n${trecho('const modoDe=', '\n')}\n${trecho('async function monta(', 'async function ponhaEm(')}\ncfg[i]=lugar(cfg1);return monta(i).then(()=>pronta[i])`);
      assert.strictEqual(await f(LOGO, cfg1, ctx, TELA), 'ok'); return d;
    };
    const base = { modo: 'auto', clara: false };
    assert.deepStrictEqual(await onde({ ...base, logo: 'cd', lt: .1 }, 400, 400, 1), [], T + 'a foto 1 (a capa) nunca leva o logo');
    assert.ok(/src="\/comum\/editor-foto\.js\?v=[0-9a-f]{6,}"/.test(html), T + 'o mini editor, com a versão do arquivo');
    assert.deepStrictEqual([await onde({ ...base, logo: 'cd', lt: .1 }, 400, 400), await onde({ ...base, logo: 'ce', lt: .1 }, 400, 400), await onde({ ...base, logo: 'bd', lt: .2 }, 400, 200), await onde({ ...base, logo: 'be', lt: .1 }, 200, 400)],
      [[[1056, 24, 120, 120]], [[24, 24, 120, 120]], [[936, 1776, 240, 120]], [[24, 1776, 60, 120]]], T + 'o canto e o tamanho do logo');
    assert.deepStrictEqual([await onde({ ...base, logo: true }, 400, 400), await onde({ ...base, logo: false }, 400, 400), await onde({ ...base, logo: '', lt: .1 }, 400, 400), await onde({ ...base, logo: true }, 200, 400), await onde({ ...base, logo: 'cd', lt: .15, larg: true }, 200, 400)], [[[996, 24, 180, 180]], [], [], [[996, 24, 180, 360]], [[996, 24, 180, 360]]], T + 'pastinha guardada antes: o logo fica como estava');
    /* editar guarda a foto NOVA (as escolhas trazem o arquivo antigo junto), e refazer todas trata a 1 como a 1 (Codex #2267) */
    const g = await new Function('createImageBitmap', `const orig={},cfg={},vistos=[],desenha=()=>{},monta=async i=>{vistos.push(i)};${trecho('const cheias=', '\n')}\n${trecho('const lugar=', '\n')}\n${trecho('async function ponhaEm(', '\n')}\n${trecho('async function remonta(', '\n')}
      return (async()=>{await ponhaEm(1,'velha',{modo:'auto',logo:'cd',lt:.1});await ponhaEm(1,'nova',cfg[1]);vistos.length=0;await remonta();return{blob:cfg[1].blob,logo:cfg[1].logo,vistos}})()`)(async (b) => ({ b }));
    assert.deepStrictEqual(g, { blob: 'nova', logo: 'cd', vistos: [1] }, T + JSON.stringify(g));
    const med = new Function(trecho('const medida=', '\n') + ';return medida')();
    assert.deepStrictEqual(['1000 x 1500', '1000x1500px', ' 800 X 600 ', '1000 por 1500', '1000×1500', '100x150', '3000x3000', '1000', 'x', '', null, '1000x1500x2'].map(med), ['1000x1500', '1000x1500', '800x600', '1000x1500', '1000x1500', null, null, null, null, null, null, null], T + 'a medida livre');
    assert.ok(html.includes("CL='" + pasta + "_logo'"), T + 'o logo guardado é o desta empresa');
    const usa = /usaLogo\('([^']*)'\)/.exec(html)[1];
    assert.strictEqual(!!usa, logo, T + 'o logo');
    if (usa) {
      const l = await pedir(usa);
      assert.ok(l.st === 200 && /image\/png/.test(l.tipo) && l.corpo.subarray(1, 4).toString() === 'PNG', T + 'o endereço do logo entrega a imagem');
    }
    assert.ok(String((await pedir('/' + pasta + '/')).corpo).includes('/' + pasta + '/fotos"'), T + 'o botão na tela de Imagens');
  }
  console.log('[IMAGENS-FOTOS] ok — a tela, o logo e o botão, nas três empresas');
  process.exit(0);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
