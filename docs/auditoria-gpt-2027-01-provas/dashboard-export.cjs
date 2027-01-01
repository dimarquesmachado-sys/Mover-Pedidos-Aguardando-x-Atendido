'use strict';
// --regressao sinaliza as divergências contra o critério proposto nesta revisão.
function conferir(id,condicao){
 if(!condicao&&process.argv.includes('--regressao')){process.exitCode=1;console.error('DIVERGÊNCIA',id)}
}
// Rodar na raiz do Mover com node /caminho/dashboard-export.cjs. Só dados sintéticos e rede simulada.
const fs=require('node:fs'), vm=require('node:vm');
const ler=file=>fs.readFileSync('lib/checkout/painel/'+file,'utf8');
const html=ler('dashboard.html');
function parte(de,ate){ const a=html.indexOf(de), b=html.indexOf(ate,a); if(a===-1||b===-1) throw new Error('Rever os delimitadores do painel');return html.slice(a,b); }
const venda=n=>({numero:String(n),canal:'ml',vnota:100,custo:40,comissao:10,imposto:10,frete:0,margem:40,data:'2026-12-01'});
const iv={de:'2026-12-01',ate:'2026-12-31'};
async function longo(total,acao){
 let linhas,alertas=[],chamadas=0,canal=[],btn={dataset:{},textContent:'Excel'};
 const ambiente={
  N:String,MOD:'', anCanal:'ml', anSku:acao==='cancelar'?'pesquisa':'',nomeCanal:k=>k,canalKey:k=>k,confirm:()=>false,
  document:{querySelectorAll:()=>[btn]},alert:x=>alertas.push(String(x)),baixarPlanilha:(nome,cab,col)=>{linhas=col},
  fetch:async u=>{chamadas++;canal.push(new URL('http://exemplo.invalid'+u).searchParams.get('canal'));if(acao==='troca') ambiente.anCanal='shopee';
  const falha=chamadas===2&&acao==='erro';const pgs=Math.ceil(total/200),quant=Math.min(total-((chamadas-1)*200),200);
  return {status:falha?502:200,ok:!falha,json:async()=>falha?{ok:false,erro:'histórico incompleto'}:{ok:true,pagina:chamadas,total_pedidos:total,total_paginas:pgs,pedidos:Array.from({length:quant},(_,i)=>venda(200*(chamadas-1)+i))}};}
 };
 vm.runInNewContext(parte('function canalArquivo(k)','// ⬆⬇ NAVEGADOR'),ambiente);
 await ambiente.baixarHistoricoCompleto(iv);
 if(acao==='controle')require('node:assert/strict').equal(linhas?.length,total);
 if(acao==='erro'||acao==='limite')conferir('D04 '+acao,linhas?.length===total||(!linhas?.length&&alertas.length>0));
 if(acao==='troca')conferir('D04 canal',new Set(canal).size===1);
 if(acao==='cancelar')conferir('D11',!btn.disabled);
 console.log('Histórico',acao,{total,chamadas,linhasBaixadas:linhas?.length,alertas,botaoDesabilitado:btn.disabled,canais:[...new Set(canal)]});
}
async function curto() {
 const sel={},chips={},titulo={},agora='2026-12-31';let linhas;
 const exemplo={marketplace:'tiktok',valor:100,conferido_em:agora,itens:[{qtd:1,valor_total:100,custo:40,sku:'PROVA'}],taxa_mkt:12,frete_mkt:1};
 const ambiente={HIST:null,DADOS:[{...exemplo,numero:'A',_cancelado:true,_sit:'Devolvida'},{...exemplo,numero:'B'}],SINT:[], CFG:{taxas:{}}, _plMLFee:{}, _anLP:[],
  skuinfo:{},anPer:'dia',anCanal:'',anPage:0,anLP:'lucro',anAg:true,anSku:'',N:String, BRL:String, tMs:()=>0,hojeSP:()=>agora,diaVenda:()=>agora,aliqDe:()=>10,canalKey:k=>k,nomeCanal:k=>k,ehFantasmaReg:()=>false,
  window:{},document:{getElementById:()=>null},$:id=>id==='anCanalSel'?sel:id==='anLPChips'?chips:id==='anResumo'?titulo:null,alert:console.log,
  baixarPlanilha:(nome,cab,col)=>{linhas=col}, notaBateCard:()=>{throw new Error('fim-da-captura')}
 };
 vm.runInNewContext(ler('dashboard-conta-do-pedido.js')+'\n'+ler('dashboard-analise.js'),ambiente);
 try{ambiente.renderAnalise()}catch(e){if(e.message!=='fim-da-captura')throw e;}
 await ambiente.baixarCSV();
 conferir('D02',linhas?.length===1&&linhas[0][3]==='B'&&linhas[0][21]===31);
 const ativa=linhas.find(x=>x[3]==='B');
 conferir('D08',ativa&&ativa[16]===18&&/estim|tiktok|previst/i.test(ativa[17]));
 console.log('Curto',{filtro:chips.innerHTML.match(/Lucro \(\d+\)/)?.[0],linhas:linhas.map(x=>({pedido:x[3],sit:x[9],NF:x[12],tarifa:x[16],fonte:x[17],mc:x[21]}))});
}
(async()=>{await longo(201,'controle');await longo(201,'erro');await longo(40001,'limite');await longo(201,'cancelar');await longo(201,'troca');await curto()})().catch(e=>{console.error(e);process.exitCode=1})
