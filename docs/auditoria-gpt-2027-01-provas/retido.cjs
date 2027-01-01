// node retido.cjs <raiz-Mover> <raiz-Expedicao>. Avalia a rota real isolada em memória.
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const m=path.resolve(process.argv[2]||process.cwd()),exp=path.resolve(process.argv[3]||path.join(m,'..','exp'));
const {estadoDe}=require(m+'/lib/checkout/expedicao-consulta');
const s=fs.readFileSync(exp+'/server.js','utf8');
const rota=s.match(/app\.get\('\/info\/expedido',[\s\S]*?\n\}\);/)[0];
const reteve=s.match(/function reteve\(lote, numero, etiqueta\) \{[\s\S]*?\n\}/)[0];
let get;
const date='2026-12-31',numero='51',etiqueta='E51',blingId='101',loteId='lote_ml_1';
const pacote={date,numero,etiqueta,blingId,status:'pendente'};
const lote={tipo:'lote',date,id:loteId,qtd:0,problemas:1,retidos:[numero],vinculo:1};
const bipe={tipo:'scan',date,numero,etiqueta,loteId};
vm.runInNewContext(reteve+'\n'+rota,{app:{get(p,f){get=f}},adminOk:()=>true,retiradasDisponiveis:()=>true,sharedPackages:[pacote],sharedScans:[lote,bipe]});
function avaliar(status,retidos,esperado){
  pacote.status=status;lote.retidos=retidos;lote.qtd=retidos.length?0:1;
  let p;
  get({query:{ids:blingId}},{json:r=>{p=r.pedidos[blingId]}});
  const lido=estadoDe(p);
  console.log({status,retidos,retido:p.retido,loteFechado:p.lote_fechado,lido,esperado});
  if(lido!==esperado)process.exitCode=1;
}
avaliar('problema',[numero],'retido');
avaliar('pendente',[numero],'retido');
avaliar('coletado',[],'expedido');
