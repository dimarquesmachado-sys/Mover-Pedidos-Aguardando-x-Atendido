/* 28/12/2026 — procurar um SKU na tela Criar fotos (o dono: "a gente quer pesquisar alguns SKU … ir digitando parte do SKU, porque se a gente quiser editar um produto que já está lá
   no Drive … e reenviar para o Bling, a gente tem que achar"). O código da tela, com o navegador de mentira. A rota dos nomes: teste-imagens-pastas.js. Marcador estável [BUSCA-SKU]. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const T = (t) => '[BUSCA-SKU] ' + t, js = /<script>([\s\S]*)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'drive-imagens-fotos-tela.html'), 'utf8'))[1];
const pedaco = (a, z) => { const i = js.indexOf(a), f = js.indexOf(z, i + 1); assert.ok(i >= 0 && f > i, T('sumiu: ' + a)); return js.slice(i, f); };
const BASE = "const chaveDe=s=>s.toUpperCase(),temAlgo=x=>(x.fotos||[]).length||x.ref||(x.ped||'').trim();";

(async () => {
  /* ═ 1. a lista: uma linha por SKU, do Drive e deste navegador ═ */
  const { junta, acha } = new Function(BASE + pedaco("const quando=", '/** Liga a lista') + ';return{junta:juntaSkus,acha:achaSkus}')();
  const D = [{ sku: 'K5G', em: '2026-12-01T00:00:00Z' }, { sku: 'MK5-GX', em: '2026-12-20T00:00:00Z' }, { sku: 'K10G', em: '2026-12-10T00:00:00Z' }, { sku: 'k5g-Azul', em: null }], AGORA = Date.parse('2026-12-28T00:00:00Z');
  const l = junta(D, [{ chave: 'K10G', sku: 'k10g', em: AGORA, fotos: [1, 2] }, { chave: 'K77G', sku: 'K77G', em: 5, fotos: [1] }, { chave: 'VAZIA', sku: 'VAZIA', em: 5, fotos: [] }, { chave: 'sem sku 5', sku: '', em: 5, fotos: [1] }]);
  assert.deepStrictEqual(l.map((x) => [x.sku, x.drive, x.n || 0]), [['K5G', true, 0], ['MK5-GX', true, 0], ['K10G', true, 2], ['k5g-Azul', true, 0], ['K77G', false, 1], ['', false, 1]], T('juntou'));
  const v = (t, o = 'nova') => acha(l, t, o).map((x) => x.sku);
  assert.deepStrictEqual([v('k5'), v('5g'), v('K5G'), v('k-5 g'), v('nada'), v('').slice(0, 2), v('', 'az').slice(1, 4)],
    [['K5G', 'k5g-Azul', 'MK5-GX'], ['MK5-GX', 'K5G', 'k5g-Azul'], ['K5G', 'k5g-Azul', 'MK5-GX'], ['K5G', 'k5g-Azul', 'MK5-GX'], [], ['K10G', 'MK5-GX'], ['K5G', 'k5g-Azul', 'K10G']], T('acha pelo pedaço, o igual na frente'));

  /* ═ 2. Enter e Abrir: o igual abre, o pedaço pede pra escolher, o que não existe é novo ═ */
  const monta = (o = {}) => new Function('o', BASE + `const foi=[],no=(n)=>({n,hidden:n==='cx',value:'',style:{},classList:{add(){}},filhos:[],setAttribute(){},replaceChildren(...f){this.filhos=f},querySelector:()=>null,focus(){},select(){this.sel=true}}),inp=no('inp'),cx=no('cx'),$=()=>null,skuAtual='',chaveAtual='',naTela=()=>false,cheias=()=>[],guarda=async()=>{},filaOp=Promise.resolve(),banco=null;
    const cria=(n,p,...f)=>Object.assign(no(n),p,{filhos:f}),noDriveSkus=null;let ordemSku='nova';const leSkus=()=>new Promise((k,x)=>setTimeout(()=>o.cai?x(new Error('fora')):k({pastas:o.pastas}),o.demora||5));` + pedaco("const quando=", '/** Abre um SKU que já existe') + ";const b=ligaBusca(inp,cx,(x,t)=>foi.push([x?x.sku:null,t]));return{inp,cx,b,foi}")(Object.assign({ pastas: D }, o));
  const tecla = (m, key) => m.inp.onkeydown({ key, preventDefault() {} }), digita = (m, t) => { m.inp.value = t; m.inp.oninput(); }, espera = (ms = 30) => new Promise((r) => setTimeout(r, ms)), diz = (m) => m.cx.filhos[0].filhos[0].textContent;
  let m = monta(); digita(m, 'k5g'); tecla(m, 'Enter'); await espera(); assert.deepStrictEqual([m.foi, m.cx.hidden], [[['K5G', 'k5g']], true], T('o igual abre, mesmo com a lista ainda chegando'));
  m = monta(); digita(m, 'k5'); await espera(); tecla(m, 'Enter'); await espera(); assert.deepStrictEqual([m.foi, m.cx.hidden, /Escolha um da lista/.test(diz(m))], [[], false, true], T('o pedaço não vira SKU'));
  assert.ok(/Começar o SKU novo k5/.test(m.cx.filhos[m.cx.filhos.length - 1].filhos[0]), T('o novo fica à vista, no fim')); m.cx.filhos[m.cx.filhos.length - 1].onclick(); assert.deepStrictEqual(m.foi, [[null, 'k5']]);
  m = monta(); digita(m, 'k5'); await espera(); tecla(m, 'ArrowDown'); tecla(m, 'ArrowDown'); tecla(m, 'Enter'); assert.deepStrictEqual(m.foi, [['k5g-Azul', 'k5g-Azul']], T('as setas'));
  m = monta(); digita(m, 'K99G'); tecla(m, 'Enter'); await espera(); assert.deepStrictEqual(m.foi, [[null, 'K99G']], T('o que não existe é novo'));
  m = monta({ cai: true }); digita(m, 'K5'); await espera(); assert.ok(/Não consegui ler a lista do Drive/.test(diz(m)), T(diz(m))); tecla(m, 'Enter'); await espera(); assert.deepStrictEqual(m.foi, [[null, 'K5']], T('sem a lista, o SKU escrito vale'));
  m = monta(); m.inp.value = 'K10G'; m.inp.onclick(); await espera(); assert.ok(/^4 SKUs/.test(diz(m)), T('ao clicar, mostra todos, não só o que está aberto: ' + diz(m))); tecla(m, 'Escape'); assert.strictEqual(m.cx.hidden, true);

  /* ═ 3. saiu do campo com um pedaço: não vira nome da pastinha aberta ═ */
  const sai = (o) => new Function('o', BASE + "const s={value:o.t},$=()=>s,foi=[],msg=()=>{},nomeiaSku=()=>foi.push('novo'),guardaJa=()=>{},skuDe=()=>s.value.trim(),busca={igual:()=>o.igual,parecidos:()=>o.n||0,pronta:()=>o.pronta!==false};let calado=!!o.calado,chaveAtual=o.aberto||'',skuAtual=o.aberto||'';" + pedaco("$('sku').onchange", "\n$('sku').onblur") + ';s.onchange();return[s.value,foi.length]')(o);
  assert.deepStrictEqual([sai({ aberto: 'K10G', t: 'K1', n: 3 }), sai({ aberto: 'K10G', t: '' }), sai({ aberto: 'K10G', t: 'K5G', igual: {} }), sai({ aberto: 'K10G', t: 'K1', pronta: false }), sai({ aberto: 'K10G', t: 'K20G' }), sai({ t: 'K1', n: 3 }), sai({ aberto: 'K10G', t: 'K20G', calado: true })],
    [['K10G', 0], ['K10G', 0], ['K10G', 0], ['K10G', 0], ['K20G', 1], ['K1', 1], ['K20G', 0]], T('saiu do campo'));

  /* ═ 4. abrir: a pastinha daqui, ou as fotos do Drive; o que estava sem SKU não se perde ═ */
  const abre = async (o) => new Function('o', BASE + `const v={},$=()=>({set value(x){v.campo=x}}),B=Object.assign({},o.b),banco=1,msg=(t)=>v.msg=t,emFila=async(f)=>f(),podeLargar=async()=>o.larga!==false,naTela=()=>!!o.tela,nomeDela=()=>'',carrega=async(g)=>{v.abriu=g.chave},esvazia=()=>v.esvaziou=true,poeMedida=(t)=>v.tam=t,remonta=async()=>{},guardaJa=()=>{},zeraPassos=()=>{},desenha=()=>{},puxa=()=>v.puxou=skuAtual,quando=()=>'';
    let chaveAtual=o.aberto||'',skuAtual=o.aberto||'';const bd=async(m,f)=>f({get:(k)=>B[k],delete:(k)=>{delete B[k]},put:(x)=>{B[x.chave]=x}});` + pedaco('const abreSku=', 'const busca=') + ";return abreSku(o.x,o.tam).then(()=>[v.abriu||null,v.puxou||null,skuAtual,v.tam||null,Object.keys(B).join()])")(o);
  const X = { chave: 'K5G', sku: 'K5G', drive: true }, LOC = { K5G: { chave: 'K5G', sku: 'K5G', em: 1, fotos: [1] } };
  assert.deepStrictEqual([await abre({ x: X }), await abre({ x: { ...X, local: 1 }, b: LOC, tam: 'T' }), await abre({ x: { ...X, local: 1 }, b: {} }), await abre({ x: X, aberto: 'K10G', tela: 1, larga: false }), await abre({ x: X, aberto: 'K5G', tela: 1 }), await abre({ x: X, tela: 1, b: { '': { chave: '', em: 9, fotos: [1] } } })],
    [[null, 'K5G', 'K5G', null, ''], ['K5G', null, '', 'T', 'K5G'], [null, 'K5G', 'K5G', null, ''], [null, null, 'K10G', null, ''], [null, null, 'K5G', null, ''], [null, 'K5G', 'K5G', null, 'sem sku 9']], T('abrir'));
  /* o quadro dos prompts tem como fechar (o dono, 28/12: "clico editar prompt, não tem como fechar ele mais"), e o Cancelar fica em cima */
  assert.ok(/b,fechaPl\(\)\)/.test(pedaco('function mostraPedidos', 'function editaPrompt')) && /c\.append\(l,e,n,t\)/.test(pedaco('function editaPrompt', "$('ps').onclick")), T('fechar os prompts'));
  assert.ok(/pastinha-terminar'[^;]*;lendoSkus=null/.test(js), T('o SKU salvo agora aparece na próxima busca'));
  console.log('[BUSCA-SKU] ok — acha pelo pedaço, abre o que existe, e um pedaço não vira SKU'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e.stack.split('\n').slice(0, 25).join('\n')); process.exit(1); });
