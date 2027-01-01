'use strict';
// --regressao sinaliza as divergências contra o critério proposto nesta revisão.
function conferir(id,condicao){
 if(!condicao&&process.argv.includes('--regressao')){process.exitCode=1;console.error('DIVERGÊNCIA',id)}
}
// Executar na raiz do Mover com dependências instaladas. Rede substituída inteiramente por dados locais.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),vm=require('node:vm');
const req=require('node:module').createRequire(path.join(process.cwd(),'package.json'));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qa-abc-'));
let linhas=[], emp;
const rede=async url=>{
 const p=new URL(url).searchParams;
 if(p.get('empresa')!=='eq.'+emp)throw Error('empresa divergente: '+p.get('empresa'));
 return {ok:true,status:200,json:async()=>linhas};
};
req.cache[req.resolve('node-fetch')]={loaded:true,exports:rede};
function pedido(id,sku,custo){
 return {numero_pedido:String(id),canal:'ml',data_venda:'2026-12-01',sku,quantidade:1,valor_produto:100,valor_nota:100,custo,imposto:10,frete_vendedor:5,comissao:15,margem:custo==null?null:70-custo,comissao_fonte:'real',frete_fonte:'real'};
}
async function montar(pasta,arquivo){
 const ctx={validarSessao:()=>({usuario:"demo"}),ehAdmin:()=>true,readJson:(_,fallback)=>fallback,writeJson:()=>{throw Error("gravação inadmitida")},supaCfg:()=>({url:'https://exemplo.invalid',key:'teste'}),histCache:{},CACHE_DIR:tmp,json:(res,st,obj)=>{res.status=st;res.dados=obj}};
 const h=req('./'+pasta+'/'+arquivo).rotasHistorico(ctx);
 let res={}; await h({method:'GET',headers:{}},res,new URL('http://exemplo.invalid/'+pasta+'/historico-longo?de=2026-01-01&ate=2026-12-31&so_leitura=1'));
 if(!res.dados?.ok)throw Error(res.dados?.erro||String(res.status));return res.dados;
}
function render(HIST){
 const html=fs.readFileSync('lib/checkout/painel/dashboard.html','utf-8');
 const parte=(ini,fim)=>html.slice(html.indexOf(ini),html.indexOf(fim,html.indexOf(ini)));
 const src=parte('const _qT = document.getElementById(\'qTop\')','// 📸 busca as fotos que faltam')+parte('function baixarTopProdutos()','function baixarPlanilha(')+'\nbaixarTopProdutos();';
 let planilha;
 const tabela={},ctx={HIST,usaHist:true,$:()=>tabela,document:{getElementById:()=>null},FOTOS:{},sortProd:{col:'fat',dir:-1},cmpNull:()=>0,N:String,BRL:v=>'R$'+v,esc:String,seta:()=>'',casaBusca:()=>true,buscaNoPeriodoInteiro:()=>null,notaDaBuscaTop:()=>({}),baixarPlanilha:(n,c,l)=>{planilha=l;console.log(n,l)}};
 vm.runInNewContext(src,ctx);
 if(linhas.some(x=>x.custo==null)){
   const a=planilha.find(x=>x[1]==='A'),b=planilha.find(x=>x[1]==='B');
   conferir('D03 '+emp, a&&b&&[a[8],b[7],b[8]].every(x=>x==null||x==='')&&!tabela.innerHTML.includes('>10%</span>'));
 }else{
   conferir('D09 '+emp, !tabela.innerHTML.includes('3000%'));
 }
 console.log('render',tabela.innerHTML.replace(/<\/td>/g,' ').replace(/<\/tr>/g,'\n').replace(/<[^>]+>/g,''));
}
(async()=>{
 for(const [empresa,pasta,arq] of [['good','good-checkout-offline','historico-good'],['amb','amb-checkout-offline','amb-historico'],['girassol','girassol-backup-offline','historico']]){
  emp=empresa;
  for(const teste of [[pedido(1,'A',40),pedido(2,'A',null),pedido(3,'B',null)],[pedido(1,'A',40),pedido(2,'B',100)]]){
   linhas=teste;
   const hist=await montar(pasta,arq);
   console.log(emp,hist.totais.margem,hist.skus);
   render(hist);
  }
 }
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
