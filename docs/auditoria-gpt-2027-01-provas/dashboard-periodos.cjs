'use strict';
// --regressao sinaliza as divergências contra o critério proposto nesta revisão.
function conferir(id,condicao){
 if(!condicao&&process.argv.includes('--regressao')){process.exitCode=1;console.error('DIVERGÊNCIA',id)}
}
// Executar na raiz do Mover. A mesma venda entra no trecho de ranking curto e no rateio por SKU do backfill.
// Nenhum dado de produção. Nenhuma leitura de repositório externo. Sem operação de rede.
const fs=require('node:fs'),vm=require('node:vm'),ler=file=>fs.readFileSync('lib/checkout/'+file,'utf8');
const parte=(arquivo,ini,fim)=>{const f=ler(arquivo),i=f.indexOf(ini),j=f.indexOf(fim,i);if(i<0||j<i)throw Error('delimitador '+ini);return f.slice(i,j);};
const cli=ler('painel/dashboard-conta-do-pedido.js')+'\n'+parte('painel/dashboard.html','let fat=0, comValor=0','// resumo das pílulas:')+'\nthis.dados={porProd,mc:calcPL(DADOS[0]).mc,cTar};';
const banco=parte('backfill-motor.js','const numPed = String(det.numero', 'if(buffer.length >= 200) await flush()');
for(const frete of [10,null]){
 const itens=[{sku:'A',qtd:1,vt:100,custo:20},{sku:'B',qtd:1,vt:100,custo:90}];
 const pedido={numero:1,marketplace:'ml',valor:200,tarifa_ml:30,frete_ml:frete,itens:itens.map(it=>({...it,valor_total:it.vt}))};
 const ctx={PER:[pedido],DADOS:[pedido],SINT:[],CFG:{taxas:{}},_plMLFee:{},diaVenda:()=>'2026-12-01',aliqDe:()=>10,canalKey:k=>k};
 vm.runInNewContext(cli,ctx);
 const db={itens,_fonteFin:require(process.cwd()+'/lib/checkout/fonte-financeira'),_D:{custoVigenteEm:sku=>itens.find(it=>it.sku===sku).custo},_fa:null,_backfill:{itens:0},det:{numero:1},somaProd:200,total:200,frete,freFonte:frete==null?'zero':'billing',comFonte:'billing',comissao:30,imposto:20,nl:null,buffer:[],canal:'ml',empresa:'good',dataV:'2026-12-01',ufPed:'SP'};
 vm.runInNewContext(banco,db);
 if(frete===10)conferir('D01',ctx.dados.porProd.A.mc===50&&ctx.dados.porProd.B.mc===-20&&db.buffer.every(x=>ctx.dados.porProd[x.sku].mc===x.margem));
 else conferir('D12 - critério de margem fechada',ctx.dados.mc==null&&db.buffer.every(x=>x.margem==null));
 console.log({frete,margemPedidoCurto:ctx.dados.mc,curto:Object.values(ctx.dados.porProd).map(x=>[x.sku,x.mc]),longo:db.buffer.map(x=>[x.sku,x.margem])});
}
// Limite de seis dias do cache e virada UTC no mesmo dia de São Paulo.
const datas=parte('painel/dashboard.html','const hojeSP =','const dtBR =')+
  parte('painel/dashboard.html','function intervaloDe(periodo)','// mantém o Diego')+
  parte('painel/dashboard.html','const HIST_JANELA_DIAS','let _histFresh')+
  'const p=intervaloDe("7");this.dados={p,historico:precisaHistorico(p.de)}';
let anterior;
for(const local of ['20:59:59','21:00:00']){
 const agora=Date.parse('2026-12-01T'+local+'-03:00');
 class Relogio extends Date{
   constructor(...args){super(...(args.length?args:[agora]))}
   static now(){return agora}
 }
 const ctx={Date:Relogio};
 vm.runInNewContext(datas,ctx);
 if(anterior)conferir('D07',anterior.historico===ctx.dados.historico);
 anterior=ctx.dados;
 console.log(local,ctx.dados);
}
