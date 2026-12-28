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
    const g = await new Function('createImageBitmap', `const orig={},cfg={},vistos=[],kitTroca=()=>{},desenha=()=>{},monta=async i=>{vistos.push(i)};${trecho('const cheias=', '\n')}\n${trecho('const lugar=', '\n')}\n${trecho('async function ponhaEm(', '\n')}\n${trecho('async function remonta(', '\n')}
      return (async()=>{await ponhaEm(1,'velha',{modo:'auto',logo:'cd',lt:.1});await ponhaEm(1,'nova',cfg[1]);vistos.length=0;await remonta();return{blob:cfg[1].blob,logo:cfg[1].logo,vistos}})()`)(async (b) => ({ b }));
    assert.deepStrictEqual(g, { blob: 'nova', logo: 'cd', vistos: [1] }, T + JSON.stringify(g));
    /* 28/12: Ctrl+C na foto e Ctrl+V de volta — a mesma foto com as escolhas dela; a mexida por fora, ou de outro tamanho, é foto nova */
    { const tudo = trecho('let copia=null', 'async function poe(f)');
      const roda = (corpo, falha) => new Function('W', 'falha', `const sel=W.sel,orig=W.orig,cfg=W.cfg,pronta={3:'A'},ocupado=0,leva=null,sinais=[],janela={},addEventListener=(t,f)=>janela[t]=f,fez={n:0},cria=(t,p)=>Object.assign({remove(){}},p),ditos=[],foi=[],msg=(t)=>ditos.push(t),$=(i)=>i==='cf'?{click:()=>foi.push('ref')}:{value:'2x2'},createImageBitmap=async(f)=>f,
        pinta=(x)=>{x.cv.px=Array(4).fill(7)},document={createElement:()=>{const cv={};cv.getContext=()=>({cv,drawImage:(im)=>{cv.px=im.px},getImageData:()=>({data:{buffer:new Uint32Array(cv.px).buffer}})});cv.toDataURL=()=>{fez.n++;return 'data:,'+btoa('png')};return cv},querySelector:()=>({append:(s)=>sinais.push(s.textContent)}),hasFocus:()=>!W.fora},
        navigator={clipboard:{write:async(l)=>{if(falha||W.fora)throw new Error('não');foi.push(await (await l[0].o['image/png']).text())}}},ClipboardItem=class{constructor(o){this.o=o}};${tudo};return (async()=>{${corpo}})()`);
      const W = { sel: 3, orig: { 3: 1 }, cfg: { 3: { blob: 'original', logo: 'cd' } } };
      assert.deepStrictEqual(await roda("await copiaFoto();return [foi,copia.o,await ehCopia({width:2,height:2,px:[7,7,7,7]}),await ehCopia({width:2,height:2,px:[7,7,7,8]}),await ehCopia({width:4,height:1,px:[7,7,7,7]}),/Foto 3 copiada/.test(ditos[0])&&sinais.join()==='✔ copiada']")(W), [['png'], { blob: 'original', logo: 'cd' }, true, false, false, true], T + 'copiar e colar de volta');
      assert.deepStrictEqual(await roda('await copiaFoto();return [copia,/não deixou/.test(ditos[0])]')(W, true), [null, true], T + 'o navegador recusou');
      assert.deepStrictEqual(await roda('await copiaFoto();return [foi,/vazia/.test(ditos[0]),await ehCopia({})]')({ sel: 5, orig: {}, cfg: {} }), [[], true, false]); assert.deepStrictEqual(await roda('await copiaFoto();return foi')({ sel: 0, orig: {}, cfg: {} }), ['ref'], T + 'o quadro de cima copia a dele'); }
    /* 28/12, o dono: "de 10, 20 vezes … 1 ou 2 vezes ele acerta": a foto escolhida já fica pronta, a que mudou é preparada de novo, e a janela que saiu antes copia na volta */
    { const tudo = trecho('let copia=null', 'async function ehCopia'); assert.ok(!/toBlob/.test(tudo.replace(/\/\*[\s\S]*?\*\//g, '')) && /deixaPronta\(\)\}/.test(trecho('function desenha()', 'let leva=null')), T + 'sem esperar o navegador ficar à toa');
      const r = await new Function('W', `const orig={3:1},cfg={3:{blob:'b'}},pronta={3:'A'},foi=[],ditos=[],janela={},msg=(t)=>ditos.push(t),pinta=()=>{},cria=()=>({remove(){}}),addEventListener=(t,f)=>janela[t]=f,$=()=>({value:'2x2'}),setTimeout=(f)=>{f();return 1};let sel=3,ocupado=0,leva=null,n=0,foco=true;
        const document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:{buffer:new ArrayBuffer(4)}})}),toDataURL:()=>{n++;return 'data:,'+btoa('png'+n)}}),querySelector:()=>null,hasFocus:()=>foco},navigator={clipboard:{write:async(l)=>{if(!foco)throw 1;foi.push(await l[0].o['image/png'].text())}}},ClipboardItem=class{constructor(o){this.o=o}};${tudo};
        return (async()=>{const l=[];deixaPronta();l.push(n);await copiaFoto();l.push(n);pronta[3]='B';await copiaFoto();l.push(n);foco=false;await copiaFoto();l.push(foi.length,/a janela mudou antes/.test(ditos.pop()));foco=true;await janela.focus();l.push(foi.length);await janela.focus();l.push(foi.length);const x=n;orig[4]=1;cfg[4]={blob:'outro',logo:'cd'};pronta[4]=pronta[3];sel=4;await copiaFoto();l.push(n-x,copia.o.blob);return l})()`)();
      assert.deepStrictEqual(r, [1, 1, 2, 2, true, 3, 3, 0, 'outro'], T + 'a cópia pronta: ' + r); }
    /* Ctrl+Z: o código da tela, com as mudanças de verdade passando pelo anota (é o que o guardaJa chama) */
    { const tudo = trecho('let passos=[]', 'const livre=()=>'), roda = (corpo) => new Function(`const orig={},cfg={},pronta={},vez={},ditos=[],montou=[];let sel=1,ref=null,chaveAtual='K1',tamAtual='10x10';const TAM={value:'10x10'},$=()=>TAM,msg=(t)=>ditos.push(t),desenha=()=>{},URL={createObjectURL:()=>'u',revokeObjectURL(){}},
        poeMedida=(v)=>{TAM.value=tamAtual=v},monta=async(i)=>{montou.push(i);pronta[i]='p'+orig[i]},emFila=(f)=>f();${trecho('const cheias=', '\n')}\n${tudo};const guardaJa=()=>anota(),poe=(i,im,c)=>{orig[i]=im;cfg[i]={blob:im,...c}},ve=()=>cheias().map((i)=>i+orig[i]+(cfg[i].logo||'')+(cfg[i].aj?cfg[i].aj.z:'')).join(' ');zeraPassos();return (async()=>{${corpo}})()`)();
      assert.deepStrictEqual(await roda("poe(1,'a');guardaJa();poe(2,'b',{logo:'cd',aj:{z:1}});guardaJa();guardaJa();cfg[2].logo='be';cfg[2].aj.z=3;guardaJa();delete orig[1];delete cfg[1];delete pronta[1];guardaJa();const l=[ve()];for(let k=0;k<5;k++){await desfaz();l.push(ve())}for(let k=0;k<5;k++){await refazer();l.push(ve())}return l"),
        ['2bbe3', '1a 2bbe3', '1a 2bcd1', '1a', '', '', '1a', '1a 2bcd1', '1a 2bbe3', '2bbe3', '2bbe3'], T + 'um passo por vez, ida e volta');
      assert.deepStrictEqual(await roda("poe(1,'a');guardaJa();await desfaz();poe(3,'c');guardaJa();await refazer();return [ve(),ditos.pop()]"), ['3c', 'Nada pra refazer.'], T + 'mudou depois de desfazer: não refaz o velho');
      assert.deepStrictEqual(await roda("poe(1,'a');poe(2,'b');guardaJa();poeMedida('20x30');guardaJa();montou.length=0;await desfaz();return [TAM.value,montou,ditos.pop()]"), ['10x10', [1, 2], 'Desfeito: medida 10 x 10.'], T + 'a medida volta em todas');
      assert.deepStrictEqual(await roda("ref={png:'r1',url:'x'};guardaJa();ref=null;guardaJa();await desfaz();return [ref.png,ve()]"), ['r1', '']);
      assert.deepStrictEqual(await roda("poe(1,'a');guardaJa();chaveAtual='K2';poe(1,'z');guardaJa();await desfaz();const x=ve();zeraPassos();for(let k=0;k<30;k++){poe(1,'n'+k);guardaJa()}return [x,ditos.pop(),passos.length]"), ['1z', 'Nada pra desfazer.', 10], T + 'a foto de um SKU não volta em outro'); }
    /* 28/12, o dono, clicando em Enviar pro Bling: "aparece falando de lixeira Drive.. achei estranho" — os dois botões de verdade, cancelando o aviso */
    { const roda = (botao, p, sim) => new Function('p', 'sim', `const B={sd:{},eb:{}},$=(i)=>B[i],ditos=[],idas=[],perguntas=[],msg=(t)=>ditos.push(t),passo=()=>{},comDrive=(t,f)=>f,skuAtual='K5G',versao=1,pronta={1:'x,a',2:'x,b'},cheias=()=>[1,2],chaveDe=(x)=>x,
        confirm=(t)=>{perguntas.push(t);return sim},api=async(r)=>{idas.push(r.split('?')[0]);return r==='processar-e-enviar'?{resultados:{K5G:{envio:{qtdConfirmadas:2,qtdEnviadas:2}}}}:r.startsWith('pastinha?')?p:{sku:'K5G',pastaId:'P',id:'n'}};let noDrive=null;
        ${trecho('const avisoTroca=', "$('pd').onclick")}\n${trecho("$('sd').onclick", "addEventListener('beforeunload'")}
        return B.${botao}.onclick().then(()=>[perguntas.join(),ditos.pop(),idas.join()])`)(p, sim);
      const tem = { sku: 'K5G', podeGravar: true, total: 12 }, [a, b, c, d, e] = [await roda('eb', tem), await roda('sd', tem), await roda('eb', { ...tem, antiga: true }), await roda('eb', tem, true), await roda('eb', { ...tem, total: 0 }, false)];
      assert.ok(/^O Bling pega as fotos no Google Drive, então primeiro eu salvo lá\.\n\nA pasta K5G no Drive já tem 12 foto\(s\)\. Trocar por estas 2 e mandar pro Bling\?/.test(a[0]) && a[1] === 'Nada mudou no Drive e nada foi pro Bling.' && a[2] === 'pastinha', T + a);
      assert.ok(/^A pasta K5G/.test(b[0]) && !/Bling/.test(b[0] + b[1]) && b[2] === 'pastinha', T + b);
      assert.ok(/na pasta antiga do Drive\. Salvar estas 2 na pasta nova e mandar pro Bling\?/.test(c[0]), T + c);
      assert.ok(/2 de 2 foto\(s\) confirmadas/.test(d[1]) && d[2] === 'pastinha,pastinha-comecar,pastinha-foto,pastinha-foto,pastinha-terminar,processar-e-enviar', T + d);
      assert.ok(e[0] === '' && /processar-e-enviar$/.test(e[2]), T + 'pasta vazia: não pergunta'); }
    const med = new Function(trecho('const medida=', '\n') + ';return medida')();
    assert.deepStrictEqual(['1000 x 1500', '1000x1500px', ' 800 X 600 ', '1000 por 1500', '1000×1500', '100x150', '3000x3000', '1000', 'x', '', null, '1000x1500x2'].map(med), ['1000x1500', '1000x1500', '800x600', '1000x1500', '1000x1500', null, null, null, null, null, null, null], T + 'a medida livre');
    /* 28/12, o dono: "como ele também salva no Drive, você pode escrever salvar mais enviar Bling. Vai ficar mais claro o botão" */
    assert.ok(/id="eb"[^>]*>Salvar \+ enviar Bling</.test(html) && !/Enviar pro Bling/.test(html), T + 'o botão diz que também salva');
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
