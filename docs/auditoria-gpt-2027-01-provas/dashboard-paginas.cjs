'use strict';
// --regressao sinaliza as divergências contra o critério proposto nesta revisão.
function conferir(id,condicao){
 if(!condicao&&process.argv.includes('--regressao')){process.exitCode=1;console.error('DIVERGÊNCIA',id)}
}
// Executar na raiz do Mover, com npm ci. Sem conexão de rede. Chamadas ao banco substituídas em memória.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const req=require('node:module').createRequire(path.join(process.cwd(),'package.json'));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qa-linhas-'));
let n=0,q=1,emp='',ins=0;
const rede=async url=>{
 const p=new URL(url).searchParams;
 if(p.get('empresa')!=='eq.'+emp)throw Error('empresa divergente: '+p.get('empresa'));
 const off=+p.get('offset'),lim=Math.min(+p.get('limit'),1000);
 const linhas=Array.from({length:Math.max(0,Math.min(lim,(n+ins)*q-off))},(_,i)=>{
   const id=String(999999+ins-Math.floor((off+i)/q)); 
   return p.get('select')==='numero_pedido'?{numero_pedido:id}:
   {numero_pedido:id,canal:'ml',data_venda:'2026-12-01',sku:'P'+(q-1-(off+i)%q),quantidade:1,valor_produto:100,valor_nota:100,custo:40,imposto:10,frete_vendedor:5,comissao:10,margem:35,comissao_fonte:'real',frete_fonte:'real'};
 });
 return {ok:true,status:200,json:async()=>linhas};
};
req.cache[req.resolve('node-fetch')]={loaded:true,exports:rede};
function montar(pasta,arquivo){
 const ctx={validarSessao:()=>({usuario:"demo"}),ehAdmin:()=>true,readJson:(_,fallback)=>fallback,writeJson:()=>{throw Error("gravação inadmitida")},supaCfg:()=>({url:'https://exemplo.invalid',key:'teste'}),histCache:{},CACHE_DIR:tmp,json:(res,st,obj)=>{res.status=st;res.dados=obj}};
 const h=req('./'+pasta+'/'+arquivo).rotasHistorico(ctx);
 return async pagina=>{let res={};await h({method:'GET',headers:{}},res,new URL('http://exemplo.invalid/'+pasta+'/historico-linhas?de=2026-01-01&ate=2026-12-31&pagina='+pagina+'&lim=200')); if(!res.dados?.ok)throw Error(res.dados?.erro||String(res.status));return res.dados};
}
(async()=>{
 for(const [empresa,pasta,arq] of [['good','good-checkout-offline','historico-good'],['amb','amb-checkout-offline','amb-historico'],['girassol','girassol-backup-offline','historico']]){
  emp=empresa;ins=0;
  for(const [ped,un] of [[201,1],[80001,1],[200,6]]){
   n=ped;q=un;const dados=await montar(pasta,arq)(1);
   if(ped===201)require('node:assert/strict').equal(dados.pedidos.length,200);
   else conferir('D05 '+emp+' '+ped+'x'+un,dados.truncado===true||(dados.total_pedidos===ped&&dados.pedidos.length===200&&dados.pedidos.every(x=>x.un===un)));
   console.log(emp,{pedidos:n,linhasPorPedido:q,informados:dados.total_pedidos,p1:dados.pedidos.length,itensUltimo:dados.pedidos.at(-1)?.un,truncado:dados.truncado,ok:dados.ok});
  }
  n=201;q=1;const ler=montar(pasta,arq); const pg1=await ler(1);ins=1;const pg2=await ler(2);
  conferir('D05 '+emp+' páginas',new Set(pg1.pedidos.concat(pg2.pedidos).map(x=>x.numero)).size===pg2.total_pedidos);
  console.log(emp,'novo pedido entre as duas páginas', {ultimoPg1:pg1.pedidos.at(-1).numero,primeiroPg2:pg2.pedidos[0].numero,itensDistintos:new Set(pg1.pedidos.concat(pg2.pedidos).map(x=>x.numero)).size,totalAnunciado:pg2.total_pedidos});
 }
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
