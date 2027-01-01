'use strict';
// Expedição local em pasta descartável do auxiliar de testes do próprio projeto.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const m=path.resolve(process.argv[2]||process.cwd()),e=path.resolve(process.argv[3]||path.join(m,'..','exp'));
const T=require(e+'/test/_servidor'),{estadoDe}=require(m+'/lib/checkout/expedicao-consulta');
(async()=>{
 const pasta=T.pastaNova(),s=await T.subir(pasta);
 try{
  assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):/.test(s.url));
  const local=await s.entrar('ana'),date=new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
  const dados={mkt:'ml',numero:'51',etiqueta:'E51',date},loteId='lote_ml_1',id=5001;
  async function informar(status){
   const r=await s.pedir('POST','/sync/packages',{packages:[{...dados,status,blingId:id,...(status==='problema'?{colT:'10:30',colTs:Date.now(),obs:'Retido na loja'}:{})}],confirmado:true,idsBling:[id]},local);
   assert.equal(r.st,200);
  }
  async function mostrar(etapa){
   const r=await s.pedir('GET','/info/expedido?ids='+id+'&k='+T.ADMIN_KEY);
   assert.equal(r.st,200);
   const item=r.j.pedidos[id],estado=estadoDe(item);
   console.log(JSON.stringify({etapa,status:item.status,retido:item.retido,fechado:item.lote_fechado,coletado:item.coletado,estado}));
   return estado;
  }
  await informar('pendente');assert.equal(await mostrar('antes'),'nao_expedido');
  const lote={tipo:'lote',id:loteId,mkt:'ml',date,time:'10:30',qtd:0,problemas:1,retidos:['51'],vinculo:1};
  const scan={...dados,time:'10:20',ts:Date.now()-1000,user:'ana',loteId};
  const r=await s.pedir('POST','/sync/scans',{scans:[lote,scan],removedKeys:[],remocoes:[],retiradas:[]},local);
  assert.equal(r.st,200);assert.equal(r.j.ok,true);
  const parcial=await mostrar('lote com retido recebido, pacote ainda pendente');
  let tempo=Date.now();
  const cliente=require(m+'/lib/checkout/expedicao-consulta').criar({
    url:'https://exemplo.invalid',chave:T.ADMIN_KEY,agora:()=>tempo,
    fetch:async(u)=>{const q=new URL(u);const r=await s.pedir('GET',q.pathname+q.search);return {status:r.st,json:async()=>r.j}}
  });
  const consultar=async(fresco=false)=>(await cliente.consultar([id],{fresco}))[id];
  const inicio=await consultar();assert.equal(inicio,parcial);
  await informar('problema');assert.equal(await mostrar('pacote recebido'),'retido');
  tempo+=119000;
  const lista119s=await consultar(),fresca119s=await consultar(true),apos=await consultar();
  console.log(JSON.stringify({inicio,lista119s,fresca119s,apos}));
  assert.equal(fresca119s,'retido');assert.equal(apos,'retido');
  if(parcial==='expedido'||lista119s==='expedido')process.exitCode=1;
 }finally{await s.parar();fs.rmSync(pasta,{recursive:true,force:true})}
})().catch(e=>{console.error(e.message);process.exitCode=2});
