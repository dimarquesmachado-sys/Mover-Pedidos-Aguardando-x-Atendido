const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const pasta=fs.mkdtempSync(path.join(os.tmpdir(),'wmsprovas-'));
process.env.GALPAO_ENDERECOS_FILE=path.join(pasta,'cad.json');
// Uso na raiz do Mover: node provas.cjs (evidências), ou node provas.cjs --regressao (exige correções).
const root=path.resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))||process.cwd());
const falhas=[];
function verificar(condicao,rotulo){if(!condicao)falhas.push(rotulo)}

const volume = require(root+'/lib/galpao-catalogo').volumeNaPosicao;
const GE=require(root+'/lib/galpao-estoque'), GS=require(root+'/lib/galpao-separacao');
const A='A-01-01-01',B='A-02-01-01',C='A-03-01-01',m1={l:60,a:40,p:35},m2={l:20,a:10,p:15};
const sku='PROVA', ok=r=>{assert.ok(r.ok,JSON.stringify(r));return r};
let i=0,t=Date.parse('2026-12-23T12:00:00Z');const agora=()=>t+=1000;
function preparar(finalizados){
 const e=GE.criar({arquivo:path.join(pasta,++i+'-estoque.json')});
 const s=GS.criar({arquivo:path.join(pasta,i+'-separacao.json'),estoque:e,finalizados,ehDefeito:()=>false});
 const contar=(endereco,qtd,pc,medida,quem='E1')=>ok(e.definir({endereco,sku,qtd,quem,agora:agora(),master:!!pc,...(pc?{por_caixa:pc,medida}:{})}));
 const lista=(qtd,quem='E2')=>ok(s.criarLista({pedidos:[{id:i,numero:'N'+i,marketplace:'ml',itens:[{sku,qtd}]}],quem,agora:agora()})).lista;
 const bipar=(id,qtd,endereco=A,quem='E2',envio='bip-estoque-0001')=>s.bipar({id,endereco,sku,qtd,envio,quem,agora:agora()});
 const fechar=(id,tinha)=>s.fecharCaixa({id,endereco:A,sku,quem:'E2',agora:agora(),tinha,para:C,envio:'fim-estoque-0001'});
 const ler=(endereco=A)=>{const it=e.ondeEsta(sku).locais.find(o=>o.endereco===endereco);if(!it)return null;const {qtd,master,por_caixa,medida,soltas}=it;return {qtd,master,por_caixa,soltas,medida}};
 return {e,s,contar,lista,bipar,fechar,ler};
}
try {
{
 const {contar,lista,bipar,fechar,ler}=preparar();
 contar(A,20,10,m1);contar(B,30,5,m2);
 const antes=ler(),l=lista(1);ok(bipar(l.id,1));ok(fechar(l.id,10));
 verificar(volume(ler(),null).m3===0.084&&ler().por_caixa===10&&ler().qtd===10&&ler(C).qtd===9,'volume da master intacta');
 console.log('medida', JSON.stringify({antes,depois:ler(),B:ler(B),C:ler(C),volumeMapa:volume(ler(),null),volumeCorreto:volume({...ler(),medida:antes.medida},null)}));
}
{
 const {e,contar,ler}=preparar();
 contar(A,30,10,m1);contar(B,2);
 const antes=ler();
 const r=e.mover({de:B,para:A,sku,qtd:2,quem:'E2',agora:agora(),envio:'mov-estoque-0001'});
 verificar((!r.ok&&ler(B)?.qtd===2&&ler().qtd===30&&ler().master===true)||(r.ok&&ler().master===true&&ler().qtd===32&&ler().soltas===2),'master ao movimentar as soltas');
 console.log('mover',JSON.stringify({antes,ok:r.ok,erro:r.erro,depois:ler(),B:ler(B)}));
}
for(const qtd of [10,15]){
 const {contar,lista,bipar,fechar,ler}=preparar();
 contar(A,30,10,m1);const l=lista(qtd);contar(A,30,15,m2,'E3');const antes=ler();
 const r=bipar(l.id,qtd);
 verificar((!r.ok&&ler().qtd===30)||(r.ok&&ler().qtd===30-qtd&&r.lista.caixas_abertas===(qtd===10?1:0)&&r.lista.linhas[0].pegar[0].por_caixa===15),'recontagem antes de bipar '+qtd);
 console.log('recontagem',JSON.stringify({qtd,antes,ok:r.ok,erro:r.erro,depois:ler(),estado:r.lista?.estado,abertas:r.lista?.caixas_abertas,pegar:r.lista?.linhas[0].pegar}));
}
{
 const {e,s,contar}=preparar();const O=require(root+'/lib/galpao-onda');
 contar(A,10);
 ok(e.definir({endereco:B,sku:'LONGO',qtd:10,quem:'E1',agora:agora(),master:false}));
 const medidas=[{l:50,a:25,p:10},{l:30,a:30,p:20}];
 const pedidos=[{id:101,numero:'101',itens:[{sku,qtd:1,dim:{l:24,a:24,p:9,u:1}}]},{id:102,numero:'102',itens:[{sku:'LONGO',qtd:1,dim:{l:48,a:8,p:6,u:1}}]}];
 const compatibilidade=pedidos.map(p=>medidas.map(m=>O.cabe(O.tamanhoDoPedido(p.itens),O.tamanhoDoLugar(m))));
 assert.deepEqual(compatibilidade,[[true,true],[true,false]]);
 const onda=ok(s.criarOnda({pedidos,pendentes:[101,102],quem:'E2',agora:agora(),carrinhos:[{numero:1,caixas:2,medidas}]}));
 verificar(onda.esperam===0&&onda.listas[0].pedidos.length===2,'aproveitamento da onda (melhoria)');
 console.log('onda', JSON.stringify({compatibilidade,esperam:onda.esperam,alocacao:onda.listas.map(l=>l.pedidos.map(p=>[p.id,p.caixa]))}));
}
{
 const {contar,lista,bipar,ler}=preparar();contar(A,20);
 const l=lista(5);ok(bipar(l.id,3));const reenvio=ok(bipar(l.id,3));
 const terceiro=bipar(l.id,3,A,'E3','bip-estoque-0003');
 assert.equal(reenvio.repetido,true);assert.equal(terceiro.ok,false);assert.equal(ler().qtd,17);
 console.log('controle',JSON.stringify({reenvio:reenvio.repetido,terceiro:terceiro.ok,saldo:ler().qtd}));
}

{
 const g=preparar(()=>{throw new Error('consulta local indisponível')}), d=preparar(()=>new Set());
 g.contar(A,15);d.contar(A,20);
 const ped=id=>({id,numero:'N'+id,marketplace:'ml',itens:[{sku,qtd:1}]});
 const carrinho={numero:1,caixas:2};
 const l=ok(g.s.criarLista({pedidos:[ped(201)],pendentes:[201],quem:'E1',agora:agora(),carrinho})).lista;
 ok(g.bipar(l.id,1,A,'E1'));
 ok(g.s.colocar({id:l.id,sku,caixa:'CAR-1-01',quem:'E1',envio:'caixa-estoque-01',agora:agora()}));
 const v=ok(g.s.carrinhosEmUso({pendentes:[]}));
 assert.equal(v.sem_prova,true);
 const pr=Object.fromEntries(Object.entries(v.presas).map(([n,x])=>[n,x.map(o=>o.caixa)]));
 const onda=ok(d.s.criarOnda({pedidos:[ped(301)],pendentes:[301],quem:'E2',agora:agora(),carrinhos:[carrinho],emUsoFora:Object.keys(v.em_uso),presasFora:pr}));
 assert.equal(onda.listas[0].pedidos[0].caixa,'CAR-1-02');
 assert.equal(g.ler().qtd,14);assert.equal(d.ler().qtd,20);
 console.log('controle multiempresa',JSON.stringify({sem_prova:v.sem_prova,caixasReservadas:pr,outraEmpresa:onda.listas[0].pedidos[0].caixa,saldos:[g.ler().qtd,d.ler().qtd]}));
}
console.log('Cenários a melhorar:',falhas);
if(process.argv.includes('--regressao'))assert.deepEqual(falhas,[]);
}finally{fs.rmSync(pasta,{recursive:true,force:true})}
