/* Rode com node guarda.cjs <raiz-Mover> <raiz-Devolucoes>. Tudo em memória. Só usa cartões fictícios. */
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const m=path.resolve(process.argv[2]||process.cwd()), d=path.resolve(process.argv[3]||path.join(m,'..','dev'));
const TD=require(m+'/lib/galpao-triagem-devolucao'),{compor}=require(d+'/lib/triagem-da-devolucao');
const appRoutes=require(d+'/amb-devolucoes/lib-AMB/rotas-admin-AMB');
const base={id:1,tipo:'aprovado',produto_sku:'PROVA',produto_qtd:1,nf_serie:'2'};
const nf={nf_devolucao_id_bling:'123',nf_devolucao_numero:'321'};
const tri=card=>({ok:true,triada:true,...compor([card])['123']});
const pode=(tri,defeito=false)=>TD.conferirGuarda({tri,codigo:'PROVA',qtd:1,defeito,admin:false}).pode;
const regFn=fs.readFileSync(d+'/amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js','utf8').match(/async function registroConfirmado\(resp\) \{[\s\S]*?\n    \}/)[0];
const confirmado=vm.runInNewContext('('+regFn+')');
function ambiente(card,falha){
  const handlers={},rota=(p,...f)=>handlers[p]=f.at(-1), app={post:rota,put:rota,get:rota,use(){},patch:rota,delete:rota};
  const supabase={from(){
    let u=null,match=true;
    return {select(){return this},eq(k,v){match&&=String(card[k])===String(v);return this},neq(k,v){match&&=String(card[k])!==String(v);return this},is(k,v){match&&=card[k]==v;return this},not(k,op,v){match&&=card[k]!=v;return this},limit(){return this},single(){return {data:match?{...card}:null}},update(p){u=p;return this},
      then(cb){if(u&&falha&&'nf_devolucao_deposito' in u)return cb({error:{message:'falha simulada'}});if(u&&match)Object.assign(card,u);return cb({data:match?[{...card}]:[]})}};
  }};
  appRoutes(app,{supabase,requerAdmin(){},adminOk:()=>true,chamarBling:async url=>{assert.match(url,/nfe\/123\/lancar-estoque\/2/);return {ok:true,status:200,data:{}}},tabelaDevolucoes:'devolucoes',listarDepositos:async()=>({ok:true,depositos:[{id:'1',descricao:'GERAL',padrao:true},{id:'2',descricao:'DEFEITOS'}]})});
  return async (p,body)=>{let status=200,ret;await handlers['/api/admin/'+p+'/:id']({params:{id:'1'},body},{status(s){status=s;return this},json(r){ret=r}});return {status,...ret}};
}
const check=(nome,ok,evidencia)=>{console.log(ok?'PASSOU':'FALHOU',nome,JSON.stringify(evidencia));if(!ok)process.exitCode=1};
(async()=>{
  let card={...base,...nf};
  let r=await ambiente(card)('full-lancar-estoque',{idDeposito:'2'});
  assert.equal(r.persistiu,true);
  check('FULL deve restringir a guarda ao depósito de defeito',!pode(tri(card))&&pode(tri(card),true),{ret:r,deposito:card.estoque_deposito,triagem:tri(card),permiteBoa:pode(tri(card)),permiteDefeito:pode(tri(card),true)});
  for(const falha of [false,true]){
    card={...base};
    r=await ambiente(card,falha)('registrar-devolucao-gerada',{...nf,deposito_nome:'DEFEITOS'});
    let confirma=await confirmado({ok:r.status===200,json:async()=>r});
    const boa=card.nf_devolucao_id_bling&&pode(tri(card));
    check('registro da NF, erro simulado de depósito='+falha, falha ? !confirma&&!boa : confirma&&!boa,{ret:r,confirma,permiteBoa:boa});
  }
  card={...base,...nf};
  let t=0;
  const srv=TD.criar({url:'https://exemplo.invalid',chave:'simulada',agora:()=>t,buscar:async()=>({status:200,json:async()=>({ok:true,triagens:compor([card])})})});
  const consulta=()=>srv.triagemDe({empresa:'good',nota:'123'});
  assert.equal(pode(await consulta()),true);
  card.nf_devolucao_deposito='123:DEFEITOS';
  t=1500;
  const lote=(await srv.triagensDe({empresa:'good',notas:['123']})).triagens[123];
  const cedo=pode(await consulta());t=21000;const tarde=pode(await consulta());
  check('cache não pode contrariar lote mais novo',!cedo&&!tarde,{lote,permiteBoa1500ms:cedo,permiteBoa21000ms:tarde});
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>process.exit(process.exitCode||0));
