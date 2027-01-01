'use strict';
// node guarda-postgres.cjs <Mover> <Devolucoes>. Os auxiliares criam PostgreSQL 16 e PostgREST temporários.
// Somente base de teste recém-criada. Não aceita configuração de conexão externa.
const path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const m=path.resolve(process.argv[2]||process.cwd()),d=path.resolve(process.argv[3]||path.join(m,'..','dev'));
const fs=require('node:fs'),pasta=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'guarda-integracao-'));
process.env.GALPAO_ENDERECOS_FILE=path.join(pasta,'enderecos.json');
const G=require(m+'/lib/galpao-enderecos'),RE=require(m+'/lib/checkout/rotas-galpao-entradas'),GE=require(m+'/lib/galpao-estoque');
G.registrar(G.gerarFaixa({tipo:'palete',rua:'A',predioDe:1,nivelDe:1,nivelAte:1,aptos:1}).enderecos,'E1');
async function armazenar(nota,modo,lerTriagem,local,antes){
 const dir=path.join(pasta,nota);
 fs.mkdirSync(dir);
 let agora=Date.parse('2027-01-01T13:00:00Z');
 const t=td.criar({url:'https://exemplo.invalid',chave:local,agora:()=>agora,buscar:async (url,req)=>{
   const corpo=JSON.parse(req.body);assert.equal(corpo.empresa,'good');
   const r=await chamar(lerTriagem,null,corpo,req.headers);
   return {status:r.status,json:async()=>r};
 }});
 const n={id:+nota,numero:nota,serie:2,tipo:0,situacao:6,dataEmissao:'2026-12-31 14:00:00'};
 const det={...n,situacao:{valor:6},itens:[{codigo:'SKU-QA',descricao:'Teste',quantidade:1,cfop:'1202',unidade:'PC',gtin:null}]};
 const blingGet=async c=>({ok:true,status:200,data:{data:c==='/nfe/'+nota?det:c.startsWith('/nfe?tipo=0&situacao=6&')&&c.endsWith('pagina=1')?[n]:[]}});
 const rota=RE.criar({prefixo:'/good',empresaId:'good',CACHE_DIR:dir,validarSessao:()=>({nome:'E1'}),souAdmin:()=>false,
  blingGet,agora:()=>agora,readBody:async r=>r.corpo,json:(r,st,o)=>Object.assign(r,{st,o}),
  ehDefeito:()=>false,erroDaPlanta:()=>null,posicaoNaPlanta:()=>({existe:true}),conferirPeso:async()=>({passa:true}),depoisDaEntrada:async()=>null,triagemDaDevolucao:t});
 const pedir=async (metodo,caminho,corpo)=>{let res={};await rota({headers:{cookie:'local'},corpo},res,new URL('http://exemplo.invalid/good/'+caminho),metodo);return res};
 await pedir('GET','guardar-notas');assert.ok(await rota.rodada());
 if(antes){
  const l=await t.triagemDe({empresa:'good',nota});assert.equal(l.itens[0].boas,1);
  await antes();agora+=1500;
 }
 const lista=await pedir('GET','guardar-notas');
 const sugestao=lista.o.notas.find(x=>String(x.id)===nota).itens[0].tri;
 const corpo={nota,item:0,sku:'SKU-QA',codigo:'A-01-01-01',qtd:1,visto:0,envio:'qa-entrada-'+nota};
 const g=await pedir('POST','guardar-posicao',corpo);
 const g2=await pedir('POST','guardar-posicao',corpo);
 const e=GE.criar({arquivo:path.join(dir,'galpao-estoque.json')}).ondeEsta('SKU-QA');
 const saldo=e.locais.reduce((a,x)=>a+(x.qtd||0),0);
 const depois=await pedir('GET','guardar-notas');
 const guardado=depois.o.notas.find(x=>String(x.id)===nota)?.itens[0].guardado;
 console.log(JSON.stringify({nota,modo,sugestao,httpGuardar:g.st,triagem:g.o.triagem,reenvio:g2.o.repetido,saldoPosicaoDeVenda:saldo,guardado}));
 if(modo==='normal'){assert.equal(g.st,409);assert.equal(saldo,0)}
 if(antes)assert.equal(sugestao.defeito,1);
 if(saldo>0){assert.equal(saldo,1);assert.equal(g2.o.repetido,true);process.exitCode=1}
}

const de=require('node:module').createRequire(d+'/package.json');
const {subirPostgres}=de('./test/_postgres-descartavel'),{subirPostgrestReal}=de('./test/_postgrest-real');
const {createClient}=de('@supabase/supabase-js');
const rotas=de('./amb-devolucoes/lib-AMB/rotas-admin-AMB'),triagem=de('./lib/triagem-da-devolucao'),td=require(m+'/lib/galpao-triagem-devolucao');
async function chamar(fn,id,body,headers={}){
 let status=200,out;
 await fn({params:{id},body,headers},{status(s){status=s;return this},json(r){out=r}});
 return {status,...out};
}
(async()=>{
 const pg=await subirPostgres();
 let rest;
 try{
  rest=await subirPostgrestReal(pg);
  assert.equal(new URL(rest.url).hostname,'127.0.0.1');
  const supabase=createClient(rest.url,rest.chave('service_role'),{auth:{persistSession:false,autoRefreshToken:false}});
  const local=crypto.randomUUID(),lerTriagem=triagem.criarRota({supabase:()=>supabase,adminKey:()=>local,obterEmpresa:de('./lib/empresas').obterEmpresa});
  const h={},registrar=(p,...cb)=>h[p]=cb.at(-1);
  let lancamentos=0;
  rotas({post:registrar,get:registrar,put:registrar,delete:registrar,patch:registrar,use(){}},{supabase,tabelaDevolucoes:'devolucoes',requerAdmin(){},adminOk:()=>true,
   chamarBling:async u=>{assert.match(u,/nfe\/501\/lancar-estoque\/2$/);lancamentos++;return {ok:true,status:200,data:{}}},
   listarDepositos:async()=>({ok:true,depositos:[{id:'1',descricao:'GERAL',padrao:true},{id:'2',descricao:'DEFEITOS'}]})});
  const tab='public.devolucoes';
  for(const [nota,modo] of [['500','normal'],['501','manual-FULL'],['502','interrupcao']]){
   const id=pg.sql("insert into "+tab+" (shipment_id,tipo,nf_serie,produto_sku,produto_qtd) values ('EXEMPLO-"+nota+"','aprovado','2','SKU-QA',1) returning id").trim();
   assert.match(id,/^[0-9a-f-]+$/);
   if(modo==='interrupcao')pg.sql("alter table "+tab+" add constraint so_neste_teste check (shipment_id <> 'EXEMPLO-502' or nf_devolucao_deposito is null)");
   const manual=modo==='manual-FULL';
   if(manual)pg.sql("update "+tab+" set nf_devolucao_id_bling='501',nf_devolucao_numero='501' where id='"+id+"'");
   const nome=manual?'full-lancar-estoque':'registrar-devolucao-gerada';
   const r=await chamar(h['/api/admin/'+nome+'/:id'],id,manual?{idDeposito:'2'}:{nf_devolucao_id_bling:nota,nf_devolucao_numero:nota,deposito_nome:'DEFEITOS'});
   const row=pg.sql("select nf_devolucao_id_bling,estoque_deposito,nf_devolucao_deposito from "+tab+" where id='"+id+"'");
   const t=await chamar(lerTriagem,null,{empresa:'good',ids:[nota]},{'x-admin-key':local});
   assert.equal(t.status,200);
   const reg=t.triagens[nota];
   const aval=defeito=>td.conferirGuarda({tri:{ok:true,triada:!!reg,...reg},codigo:'SKU-QA',qtd:1,defeito,admin:false}).pode;
   console.log(JSON.stringify({modo,http:r.status,ok:r.ok,salvo:r.deposito?.gravado??r.persistiu,campos:row,itens:reg?.itens,permiteBoa:aval(false),permiteDefeito:aval(true)}));
   await armazenar(nota,modo,lerTriagem,local);
   if(modo==='normal')assert.equal(aval(false),false);
   else if(aval(false))process.exitCode=1;
  }
  assert.equal(lancamentos,1);
  const tardio=pg.sql("insert into public.devolucoes(shipment_id,tipo,nf_serie,produto_sku,produto_qtd,nf_devolucao_id_bling,nf_devolucao_numero) values ('EXEMPLO-503','aprovado','2','SKU-QA',1,'503','503') returning id").trim();
  await armazenar('503','cache',lerTriagem,local,async()=>{
    const r=await de('./lib/nf-devolucao-deposito').gravar(supabase,'devolucoes',tardio,'503','DEFEITOS');
    assert.equal(r.gravado,true);
  });
 }finally{if(rest)rest.parar();pg.parar()}
})().catch(e=>{console.error(e.stack);process.exitCode=2}).finally(()=>{fs.rmSync(pasta,{recursive:true,force:true});process.exit(process.exitCode||0)});
