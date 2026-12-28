/* 28/12/2026 — as fotos de um SKU a partir das de outro (o dono: "eu seleciono de qual origem quero q venha as fotos … ele puxa (do K5G), mas me deixando depois exportar
   como K15G" … "quero gastar nao, isso do gemini, não rola não"). O que os títulos no Bling dizem, nas três empresas, e o código da tela. Marcador estável [IMAGENS-FOTOS-KIT]. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..'), T = (t) => '[IMAGENS-FOTOS-KIT] ' + t, tela = fs.readFileSync(path.join(raiz, 'lib', 'drive-imagens-fotos-tela.html'), 'utf8');
const js = /<script>([\s\S]*)<\/script>/.exec(tela)[1], pedaco = (a, z) => { const i = js.indexOf(a), f = js.indexOf(z, i + 1); assert.ok(i >= 0 && f > i, T('sumiu: ' + a)); return js.slice(i, f); };

(async () => {
  /* OS TÍTULOS */
  const NOMES = { K5G: 'Kit 5 Ganchos Painel K5G', K10G: 'Kit 10 Ganchos Painel K10G', L9: 'Lâmpada LED 9W' };
  const le = async (de, para) => { let st, j; await require('../lib/drive-imagens-fotos-kit').criar({ rotulo: 'teste', bling: { buscarProdutoPorCodigo: async (x) => { if (x === 'CAIU') throw new Error('fora'); return NOMES[x] ? { nome: NOMES[x] } : x === 'NADA' ? null : { encontrado: false }; } } })
    .rota({ metodo: 'GET', sub: 'fotoskit', query: new URLSearchParams({ de, para }), json: (_, s, b) => { st = s; j = b; }, res: {} }); return st === 200 ? [j.itens, j.item, j.total] : st; };
  assert.deepStrictEqual([await le('K5G', 'K10G'), await le('K5G', 'K15G'), await le('L9', 'NADA'), await le('CAIU', 'K10G'), await le(' ', 'K10G'), await le('K5G', '')],
    [[5, 'ganchos', 10], [5, 'ganchos', null], [1, null, null], [null, 'ganchos', 10], 400, 400], T('o que os títulos dizem; sem o título não é "vem com 1"'));
  /* o K15G ainda não está no Bling: a quantidade sai do SKU, só quando é certo */
  const tot = new Function(pedaco('function totalDoSku', '\n') + ';return totalDoSku')();
  assert.deepStrictEqual([['K5G', 'K15G', 5], ['K10G', 'k25g', 10], ['K5G', 'PM1', 5], ['K5G', 'K5G-AZUL', 5], ['K55G', 'K15G', 5], ['5K5G', '5K10G', 5], ['L9', 'L18', 1], ['K5G', 'K0G', 5], ['K5G', 'X15G', 5]].map((a) => tot(...a)), [15, 25, null, null, null, null, null, null, null], T('a quantidade pelo SKU'));

  /* O PEDIDO de cada foto, já com a conta */
  const texto = (kit, i) => new Function('kit', pedaco('/** Fileiras iguais', '/** A foto como vai pro anúncio') + `;return [kitPedido(${i}),kitRegras(${i})]`)(kit);
  const G = { itens: 5, total: 10, item: 'ganchos', de: 'K5G' };
  assert.ok(/capa de um kit com 10 ganchos\. Mostre exatamente 10 ganchos, em 2 fileiras de 5/.test(texto(G, 1)[0]) && /nenhum texto, número, selo ou logotipo/.test(texto(G, 1)[1]) && /exatamente 10 ganchos/.test(texto(G, 1)[1]), T(texto(G, 1).join()));
  assert.ok(/pacote com 5 ganchos\. Agora o kit tem 10 ganchos\. Onde a quantidade estiver escrita, troque para 10/.test(texto(G, 2)[0]) && /logotipo que já existe fica igual/.test(texto(G, 2)[1]) && !/nenhum texto/.test(texto(G, 2)[1]), T(texto(G, 2).join()));
  const fil = new Function(pedaco('function fileiras', '\n') + ';return fileiras')(); assert.deepStrictEqual([2, 4, 7, 10, 12, 25, 50, 26].map(fil), ['', '2 fileiras de 2', '', '2 fileiras de 5', '3 fileiras de 4', '5 fileiras de 5', '5 fileiras de 10', ''], T('fileiras'));

  /* A MEDIDA em todo pedido (o dono, 28/12: "já dar a orientação para o GPT ou para o Gemini qual que é o tamanho … em pixels") */
  const comM = (tam, txt) => new Function('tam', 'txt', "const $=()=>({value:tam}),tamAtual='1200x1200';" + pedaco('function comMedida', 'function copiaPedido') + ';return comMedida(txt)')(tam, txt);
  assert.strictEqual(comM('1440x1920', 'a parede'), 'a parede\n\n- Tamanho da imagem: 1440 x 1920 pixels (em pé, proporção 3:4), com a cena até as bordas, sem moldura.', T('a medida'));
  assert.ok(/ 1200 x 1200 pixels \(quadrada, proporção 1:1\)/.test(comM('1200x1200', 'x')) && / 1500 x 1000 pixels \(deitada, proporção 3:2\)/.test(comM('1500x1000', 'x')) && / 1201 x 1500 pixels \(em pé\)/.test(comM('1201x1500', 'x')) && / 1200 x 1200 /.test(comM('', 'x')), T('os formatos'));
  { const um = comM('1440x1920', 'faça\n- regra'), dois = comM('1200x1200', um); assert.ok(/- regra\n- Tamanho/.test(um) && /1200 x 1200/.test(dois) && !/1440/.test(dois) && dois.match(/Tamanho da imagem/g).length === 1, T('trocou o tamanho: sai o novo, uma vez só: ' + dois)); }
  for (const p of ['faça em 800x800', 'tamanho 1000 × 1500 px']) assert.strictEqual(comM('1440x1920', p), p, T('a medida que a pessoa escreveu vale'));
  { const v = {}, doc = { execCommand: () => { v.copiou = v.c.value; return true; } }; v.c = { value: 'oi', focus() {}, select() {} }; const ok = new Function('$', 'document', 'comMedida', pedaco('function copiaPedido', '\n') + ';return copiaPedido()')(() => v.c, doc, (x) => x + '+M'); assert.deepStrictEqual([ok, v.copiou, v.c.value], [true, 'oi+M', 'oi'], T('copia com a medida, e o campo fica como estava')); }
  assert.ok(/dado\?dado\.pedido:\$\('ped'\)\.value\.trim\(\)&&comMedida\(/.test(js) && !/Mesma proporção da foto original/.test(js), T('o pedido solto também leva'));

  /* MANDAR: vai a foto do PAI (não a que já foi trocada), sem o nosso logo, com o pedido e as regras, e a posição fica escolhida pro Ctrl+V */
  const base = (chave) => `let sel=9,ref=null;const comMedida=(t)=>t+'\\n- Tamanho da imagem: X';const chaveAtual='${chave}',skuAtual=chaveAtual,chaveDe=(x)=>x,cfg={1:{blob:'pai1'},2:{blob:'nova2'},3:{blob:'pai3'}};const foi=[],ditos=[],tb=TB,abas=false,DENTRO=false;
    const kp={hidden:false},ped={value:'o meu'},$=(i)=>i==='ped'?ped:kp,desenha=()=>{},guardaJa=()=>{},msg=(t)=>ditos.push(t),janela=(u,n)=>{foi.push(['abre',n]);return 1},aba=()=>{},urlGemini=()=>'g',URL={createObjectURL:()=>'u',revokeObjectURL(){}},navigator={clipboard:{writeText:async(t)=>{foi.push(['copia',t.length>200])}}},
    retratoDe=async(im,c,i)=>im+(c.logo||''),manda=(k,j,d)=>foi.push([k,j.join('+'),d.foto,d.pedido]);
    kit={sku:'K10G',de:'K5G',total:10,itens:5,item:'ganchos',fotos:[{im:'P1',c:{blob:'pai1',logo:'cd'},nova:new Set(),edit:new Set()},{marca:true,im:'P2',pedido:'só isto',c:{blob:'pai2',logo:'cd'},nova:new Set(['nova2']),edit:new Set()},{im:'P3',c:{blob:'pai3'},nova:new Set(),edit:new Set()}]};const abreIm=async(b)=>{if(b==='ruim')throw new Error('x');return 'im-'+b},orig={1:1,2:1,3:1},cheias=()=>[1,2,3,4].filter(i=>orig[i]),troca=(a,b)=>{[cfg[a],cfg[b]]=[cfg[b],cfg[a]]};`;
  const roda = (corpo, chave = 'K10G', TB = true) => new Function('TB', 'let kit=null;' + base(chave) + pedaco('const kitDaqui=', "$('kt').onclick").replace(/(async )?function retratoDe[^\n]*/, '').replaceAll('createImageBitmap(', 'abreIm(') + pedaco('function kitPrompt', '/** Manda uma') + pedaco('async function kitManda', 'function mostraKit') + pedaco('const kitEscolhas=', '\n') + `;return (async()=>{${corpo}})()`)(TB);
  let v = await roda("await kitManda(2,['gpt','gemini']);return {foi,sel,fim:ditos.pop(),kp:kp.hidden}");
  assert.deepStrictEqual([v.foi.map((x) => x.slice(0, 3)), v.sel, v.kp], [[['copia', true], ['gpt', 'gpt+gemini', 'P2'], ['gemini', 'gpt+gemini', 'P2']], 2, true], T(JSON.stringify(v))); assert.ok(/^só isto\n\nRegras:/.test(v.foi[1][3]) && /Tamanho da imagem: X$/.test(v.foi[1][3]) && /posição 2/.test(v.fim), T('o pedido que a pessoa mudou vale'));
  v = await roda("await kitManda(1,['gpt']);return foi", 'K10G', false); assert.deepStrictEqual(v, [['copia', true], ['abre', 'gpt']], T('sem a Toolbox: copia e abre'));
  assert.deepStrictEqual(await roda("await kitManda(1,['gpt']);return [foi.length,kitFalta(),kitEscolhas(1)]", 'K15G'), [0, [], null], T('com outro SKU aberto, nada do kit vai nem vale'));
  assert.deepStrictEqual(await roda("kit.total=null;await kitManda(1,['gpt']);return [foi.length,/quantos ganchos tem o K10G/.test(ditos[0])]"), [0, true], T('sem a quantidade, não manda pedido com conta errada'));
  assert.deepStrictEqual(await roda('return [kitFalta(),kitEscolhas(1),kitEscolhas(7)]'), [[1], { modo: 'auto', logo: 'cd', lt: undefined, larg: undefined, clara: false }, null], T('falta só a marcada que ainda é a do pai; a nova leva as escolhas da do pai'));
  /* o campo do prompt leva o pedido (o Copiar o prompt copia ele), e o que a pessoa tinha volta (Codex #2345) */
  assert.deepStrictEqual(await roda("await kitManda(1,['gpt']);const a=ped.value===foi[1][3];await kitManda(3,['gpt']);kitPrompt(null);const b=ped.value;await kitManda(1,['gpt']);ped.value+=' mexi';kitPrompt(null);const c=/mexi$/.test(ped.value);kitPrompt(null);return [a,b,c]"), [true, 'o meu', true], T('o campo do prompt'));
  assert.ok(/kitPrompt\(null\)\}catch/.test(js), T('a foto nova devolve o prompt'));
  /* fechou no meio e voltou: as fotos do navegador voltam com outra identidade, e a lista continua certa (Codex #2345) */
  assert.deepStrictEqual(await roda("cfg[3].blob='corte';kit.fotos[2].edit.add('corte');kit.fotos[2].marca=true;delete orig[4];const g=kitGuarda();for(const i of [1,2,3])cfg[i]={blob:'volta'+i};kit=null;await kitVolta(g);const a=[kitFalta(),kit.de,kit.total,kitEm(2).pedido,kitEscolhas(1).logo,kit.fotos.map(f=>f.im)];cfg[1]={blob:'outra'};const b=kitFalta();g.fotos[0].c.blob='ruim';await kitVolta(g);return [...a,b,kit]"),
    [[1, 3], 'K5G', 10, 'só isto', 'cd', ['im-pai1', 'im-pai2', 'im-pai3'], [3], null], T('a lista guardada'));
  assert.ok(/kit:kitGuarda\(\)/.test(js) && /await kitVolta\(g\.kit\)/.test(js), T('vai com a pastinha'));
  /* arrastar, Ctrl+Z, Tirar e Editar: a lista segue a foto, não o número (Codex #2345) */
  assert.deepStrictEqual(await roda("const l=[];troca(1,3);l.push(kitFalta());await kitManda(3,['gpt']);l.push(foi[1][2]);kit.fotos[0].marca=true;l.push(kitFalta());troca(1,3);kitTroca(1,'nova1');cfg[1]={blob:'nova1'};l.push(kitFalta());troca(1,2);l.push(kitFalta(),kitEm(1).im);cfg[2]={blob:'pai1'};l.push(kitFalta());delete orig[2];l.push(kitFalta());return l"),
    [[1], 'P1', [1, 3], [], [], 'P2', [2], []], T('a lista segue a foto'));
  assert.deepStrictEqual(await roda("kitTroca(1,'corte',true);cfg[1]={blob:'corte'};const a=kitFalta();kitTroca(1,'nova1');cfg[1]={blob:'nova1'};const b=kitFalta();kitTroca(1,'corte2',true);cfg[1]={blob:'corte2'};return [a,b,kitFalta()]"), [[1], [], []], T('recortar não é trocar'));
  assert.ok(/ponhaEm\(i,c\?c\.blob:f,c\|\|kitEscolhas\(i\)\|\|/.test(js) && ['function esvazia()', 'const sem=!de&&s,'].every((x) => pedaco(x, '\n').includes('kit=null')), T('o Ctrl+V usa as escolhas, e trocar de pastinha fecha o kit'));

  /* OS DOIS SKUS (o dono, 28/12: "lá no topo fica aparecendo K5G, se esqueço, já era" … "tem q vir em branco ou perguntar o novo nome") */
  const El = `const cria=(n,p,...f)=>Object.assign({n,style:{},filhos:f,setAttribute(){},focus(){foco=this.id}},p),kp={hidden:false},cheias=()=>FOTOS,chaveDe=(x)=>x.trim().toUpperCase(),api=async()=>({pastas:[]});let foco='',kitLista=null;const foi=[],kitTraz=(a,b,m)=>()=>foi.push([a,b,m]),campoMedida=()=>({value:'1440x1920'});`;
  const campos = (skuAtual, FOTOS, corpo) => new Function('skuAtual', 'FOTOS', El + pedaco('function kitCampos(', 'function kitForma') + `const [g,bt,e]=kitCampos(()=>{foi.push('fecha')}),de=g.filhos[1].filhos[0],para=g.filhos[3];` + corpo)(skuAtual, FOTOS);
  assert.deepStrictEqual([campos('K5G', [1], 'return [de.value,para.value]'), campos('K15G', [], 'return [de.value,para.value]')], [['K5G', ''], ['', '']], T('o SKU novo vem sempre em branco'));
  assert.deepStrictEqual(campos('K5G', [1], "const l=[];for(const v of ['','k5g ','K15G']){para.value=v;bt.onclick();l.push([foco,e.textContent,foi.length])}return [...l,foi]"),
    [['kq', 'Escreva o SKU que você vai montar.', 0], ['kq', 'Os dois SKUs estão iguais. Embaixo vai o SKU novo.', 0], ['kq', 'Os dois SKUs estão iguais. Embaixo vai o SKU novo.', 2], ['fecha', ['K5G', 'K15G', '1440x1920']]], T('sem o SKU novo não copia'));
  /* copiou: a tela inteira passa a ser do SKU novo (topo, onde guarda, onde salva), e a origem errada não tira a pessoa de onde estava */
  const traz = (o) => new Function('o', `const poeMedida=(m)=>{v.tam=m;v.antes=tela.length},v={sku:'K5G',ped:'o meu'},$=(i)=>i==='sku'?{set value(x){v.sku=x}}:{get value(){return v.ped},set value(x){v.ped=x}},comDrive=(n,f)=>f,msg=(t)=>v.msg=t,chaveDe=(x)=>x.toUpperCase(),passo=()=>{},perguntas=[],confirm=(t)=>{perguntas.push(t);return o.sim!==false};
    let chaveAtual=o.aberto||'K5G',skuAtual=chaveAtual,ref='r',kit=null,tela=[9];const padrao={lt:'p'},cfg={1:{}},orig={},cheias=()=>tela,podeLargar=async()=>o.larga!==false,esvazia=()=>{tela=[];ref=null},zeraPassos=()=>v.zerou=true,ponhaEm=async(i,b)=>tela.push(i),guardaJa=()=>{},desenha=()=>{},totalDoSku=()=>15,retratoDe=()=>'',mostraKit=()=>v.lista=true,banco=1,kitPrompt=()=>{},bd=async()=>{if(o.leu===false)throw new Error('navegador');return o.guardada},carrega=async(g)=>{tela=g.fotos.map(()=>8);v.ped=g.ped||'';ref=g.ref||null;v.sku=g.sku};
    const api=async(u)=>u.startsWith('pastinha?')?(o.semPasta?{existe:false,fotos:[]}:{existe:true,fotos:[{i:1,id:'a'},{i:2,id:'b'}]}):u.startsWith('pastinha-foto')?(o.cai?Promise.reject(new Error('caiu')):'blob'):{itens:5,item:'ganchos'};` + pedaco('const kitTraz=', '/** O pedido vai pro campo') +
    `;return kitTraz('K5G',o.para||'K15G',o.tam)().catch(()=>v.caiu=true).then(()=>[v.sku,chaveAtual,skuAtual,tela.join(),v.ped,kit&&kit.sku,perguntas.length,ref].concat(o.tam?[v.tam||null]:[]))`)(o);
  const FICOU = ['K5G', 'K5G', 'K5G', '9', 'o meu', null], FOI = ['K15G', 'K15G', 'K15G', '1,2'];
  assert.deepStrictEqual([await traz({}), await traz({ semPasta: true }), await traz({ cai: true }), await traz({ larga: false }), await traz({ guardada: { fotos: [1, 2] }, sim: false }), await traz({ leu: false }), await traz({ aberto: 'K15G' })],
    [[...FOI, '', 'K15G', 0, null], [...FICOU, 0, 'r'], [...FICOU, 0, 'r'], [...FICOU, 0, 'r'], [...FICOU, 1, 'r'], [...FICOU, 0, 'r'], ['K5G', ...FOI.slice(1), 'o meu', 'K15G', 1, 'r']], T('copiar troca o SKU de cima'));
  /* o tamanho escolhido no quadro entra junto com as fotos, também por cima do guardado; se nada foi copiado, nada muda */
  assert.deepStrictEqual([(await traz({ tam: 'T' }))[8], (await traz({ tam: 'T', guardada: { fotos: [], ped: 'x' } }))[8], (await traz({ tam: 'T', cai: true }))[8]], ['T', 'T', null], T('o tamanho escolhido'));
  /* o prompt e a foto pra editar que o SKU novo já tinha guardados não se perdem (Codex #2362) */
  assert.deepStrictEqual([await traz({ guardada: { sku: 'k15g', fotos: [], ped: 'dele', ref: 'rd' } }), await traz({ guardada: { sku: 'K15G', fotos: [1], ped: 'dele' } })], [[...FOI, 'dele', 'K15G', 0, 'rd'], [...FOI, 'dele', 'K15G', 1, null]], T('o que o SKU novo já tinha fica'));

  /* ABRIR EM BRANCO (o dono, 28/12: "Não tem como vir tudo em branco" … "tipo Novo"): a última a um clique; só o F5 continua */
  const abre = (o) => new Function('o', `const B={...o.b},ls={u:o.ult},v={},localStorage={getItem:()=>ls.u??null,setItem:(_,x)=>{ls.u=x}},ULT='u',sujo=0,cheias=()=>[],temAlgo=(g)=>g.fotos.length>0,avisa=()=>{},msg=(t)=>v.msg=t,carrega=async(g)=>{v.na=g.chave},comeco=(g)=>{v.pergunta=g?g.chave:'nada'};
    const bd=async(m,f)=>{if(o.cheio&&m==='readwrite')throw new Error('cheio');return f({get:(k)=>B[k],delete:(k)=>{delete B[k]},put:(x)=>{B[x.chave]=x}})};` + pedaco('async function retoma(', '(async()=>{desenha()') + `;return retoma(o.f5).then(()=>[v.na??null,v.pergunta??null,ls.u??null,Object.keys(B).join()])`)(o);
  const g5 = { chave: 'K5G', sku: 'K5G', em: 7, fotos: [1] }, g0 = { chave: '', sku: '', em: 7, fotos: [1] };
  assert.deepStrictEqual([await abre({}), await abre({ ult: 'K5G', b: { K5G: g5 } }), await abre({ ult: 'K5G', b: { K5G: g5 }, f5: true }), await abre({ ult: '', b: { '': g0 } }), await abre({ ult: '', b: { '': g0 }, f5: true }), await abre({ ult: '', b: { '': g0 }, cheio: true }), await abre({ ult: 'K5G', b: { K5G: { ...g5, fotos: [] } } })],
    [[null, 'nada', null, ''], [null, 'K5G', 'K5G', 'K5G'], ['K5G', null, 'K5G', 'K5G'], [null, 'sem sku 7', 'sem sku 7', 'sem sku 7'], ['', null, '', ''], ['', null, '', ''], [null, 'nada', 'K5G', 'K5G']], T('abrir em branco sem perder a última'));

  /* o dono, 28/12: "quero gastar nao" — nenhuma IA paga por uso na tela nem nas peças dela */
  for (const f of fs.readdirSync(path.join(raiz, 'lib')).filter((x) => /^drive-imagens/.test(x))) assert.ok(!/generativelanguage\.googleapis|api\.anthropic\.com|api\.openai\.com/.test(fs.readFileSync(path.join(raiz, 'lib', f), 'utf8')), T(f + ' chama IA paga por uso'));

  /* AS TRÊS EMPRESAS: só o admin */
  for (const pasta of ['amb-drive-imagens', 'good-drive-imagens', 'girassol-drive-imagens']) {
    const auth = require(path.join(raiz, pasta, 'auth.js')); auth.validarSessao = (x) => (x === 't' ? { usuario: 'diego', perfil: 'admin' } : x === 'f' ? { usuario: 'f', perfil: 'funcionario' } : null);
    const h = require(path.join(raiz, pasta, 'index.js')).routes(async () => ({})), pede = async (tk) => { let st; await h({ method: 'GET', headers: { 'x-session-token': tk } }, { writeHead: (s) => { st = s; }, end() {} }, new URL('http://x/' + pasta + '/api/fotoskit')); return st; };
    assert.deepStrictEqual([await pede('t'), await pede('f'), await pede('')], [400, 403, 401], T(pasta));
  }
  console.log('[IMAGENS-FOTOS-KIT] ok — o pedido com a conta do kit, a foto do pai na posição certa, nada pago por uso, só o admin, nas três'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
