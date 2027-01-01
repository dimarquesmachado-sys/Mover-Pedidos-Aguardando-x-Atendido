// Na raiz do Mover: node compra.cjs [--regressao]. Totalmente local.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const root=process.cwd(), pasta=fs.mkdtempSync(path.join(os.tmpdir(),'plano-local-'));
const {criarRotasPainel}=require(root+'/lib/checkout/fabrica-rotas-painel');
const PP=require(root+'/lib/checkout/plano-compra-periodo'),MP=require(root+'/lib/checkout/plano-compra-mesmo-produto');
const antes=global.fetch, t=Date.now(), ok=data=>({ok:true,status:200,data:{data}}), dia=n=>PP.diaSP(t-n*86400000);
const falhas=[];
async function rodar(empresa,prefixo,codigoCompra,idCompra,duasVendas=false){
 const cache={ANTIGO:{id:null,foi:5,ts_cad:t,ts:t,saldo:null},NOVO:{id:5,cod:'NOVO',ts_cad:t,ts:t,saldo:8}};
 const cadastroFalhou=idCompra===-1;
 if(cadastroFalhou)cache.NOVO={id:900,cod:'OUTRO',ts_cad:t,ts:t-86400000,saldo:17};
 const vendas=duasVendas?[['ANTIGO',90],['NOVO',90]]:[['NOVO',180]];
 const linhas=vendas.map(([sku,quantidade],i)=>({id:i+1,sku,quantidade,data_venda:dia(60+i),valor_produto:quantidade*10,margem:quantidade}));
 global.fetch=async(url)=>({ok:true,status:200,json:async()=>new URL(url).pathname.endsWith('_trocas')?[]:linhas});
 const pedido={id:100,numero:100,dataPrevista:dia(-10),situacao:{id:28,valor:0},itens:[{quantidade:12,produto:{codigo:codigoCompra,id:idCompra},notaFiscal:{id:0,quantidade:0}}]};
 let resp;
 const pecas={json:(_,code,body)=>{resp={code,body}},lerChaveAdmin:()=>null,validarSessao:()=>({usuario:'simulado'}),ehAdmin:()=>true,
  readJson:(a,p)=>a.endsWith('_prod_compra.json')?cache:p,writeJson:()=>{},CACHE_DIR:pasta,fsx:fs,pathx:path,readBody:async()=>({}),estadoRotinas:{custo:{},vendas:{}},travaPesada:{quemEsta:()=>null},_urlStatus:()=>'',_inferCanal:()=>'outro',LOJA_MKT:{},CONFERIDOS_FILE:path.join(pasta,'c.json'),primeiraImagem:()=>null,
  supaCfg:()=>({url:'https://simulacao.invalid/',key:'dummy'}),skuEanCache:()=>({}),
  blingGet:async c=>{
   if(cadastroFalhou){
    if(c.startsWith('/pedidos/compras'))return ok([]);
    if(c.startsWith('/produtos?'))return {ok:false,status:429};
    if(c.startsWith('/estoques/saldos')&&c.endsWith('=900'))return ok([{produto:{id:900,codigo:'OUTRO'},saldoVirtualTotal:21}]);
   }
   if(c.startsWith('/pedidos/compras'))return ok(c.includes('?')?[pedido]:pedido);throw Error('chamada imprevista local') }};
 const rot=criarRotasPainel({empresa,prefixo,nomeEmpresa:empresa.toUpperCase(),pecas});
 const u=new URL('http://local.invalid'+prefixo+'/plano-compra?caminho=novo&lead=0&cob=1&curva=todas&base=180');
 await rot({method:'GET',headers:{}},{},u.pathname,'GET',u);
 assert.equal(resp.code,200);assert.equal(resp.body.itens.length,1);
 const x=resp.body.itens[0], {sku,un,precisa,saldo,a_caminho,comprar}=x;
 if(cadastroFalhou){
  console.log(JSON.stringify({empresa,sku,cache:cache.NOVO.cod,precisa,saldo,comprar,sem_saldo:x.sem_saldo,saldos_com_falha:resp.body.saldos_com_falha}));
  if(comprar!=null||saldo!=null)falhas.push({empresa,cadastroFalhou,saldo,comprar});return;
 }
 const deve=idCompra===5?10:22;
 console.log(JSON.stringify({empresa,codigoCompra,idCompra,duasVendas,aliases:MP.codigosDoProduto('NOVO',cache),sku,un,precisa,saldo,a_caminho,comprar,deve,fora:resp.body.a_caminho.skus_fora_do_plano}));
 assert.deepEqual([sku,un,precisa,saldo],['NOVO',180,30,8]);
 if(comprar!==deve&&comprar!==null)falhas.push({empresa,codigoCompra,idCompra,comprar,deve});
}
(async()=>{try{
for(const [emp,pref] of [['good','/good-checkout-offline'],['girassol','/girassol-backup-offline'],['amb','/amb-checkout-offline']]){
 await rodar(emp,pref,'NOVO',5);await rodar(emp,pref,'ANTIGO',5,true);
 await rodar(emp,pref,'ANTIGO',5);await rodar(emp,pref,'NOVO',900);await rodar(emp,pref,'OUTRO',-1);
}
if(process.argv.includes('--regressao'))assert.deepEqual(falhas,[]);
}finally{global.fetch=antes;fs.rmSync(pasta,{recursive:true,force:true})}})();
