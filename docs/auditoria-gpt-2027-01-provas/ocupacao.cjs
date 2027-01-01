'use strict';
// Na raiz do Mover, sem dependências externas. Os dois componentes são medidos e conhecidos.
const mod=n=>require(process.cwd()+'/lib/'+n), P=mod('galpao-palete'), C=mod('galpao-catalogo'), assert=require('node:assert/strict');
const med={'A-01':{tipo:'estante',prof:40,niveis_med:[{nivel:1,largura:80,livre:20+P.FOLGA_BANDEJA}]}}, endereco='A-01-01-01';
const peca={l:10,a:10,p:10}, medida={l:20,a:20,p:20}, sku='TESTE';
let falhas=0;
const cap=(i,p)=>P.capacidadeDoItem(med,endereco,i,null,undefined,p);
const caixas={sku,master:true,medida,por_caixa:8,qtd:8};
const soltas={sku,master:false,qtd:8};
assert.equal(cap(caixas,peca).caixas,8);
assert.equal(cap(soltas,peca).caixas,64);
function avaliar(rotulo,itens,p,esperado){
 const ls=itens.map(it=>({...it,endereco,capacidade:cap(it,p)}));
 const r=P.retratoDoEspaco(ls);
 const volume=itens.map(i=>C.volumeNaPosicao(i,p?0.001:null));
 const ok=r.ocupacao===esperado;
 if(!ok)falhas++;
 console.log(ok?'PASSOU':'FALHOU',rotulo,{ocupacao:r.ocupacao,esperado,malUsada:r.mal_usadas.length,volume});
}
avaliar('só master',[caixas],peca,0.125);
avaliar('só soltas',[soltas],peca,0.125);
avaliar('duas linhas',[caixas,{...soltas,sku:'OUTRO'}],peca,0.25);
const mista={...caixas,soltas:8,qtd:16};
avaliar('mesma geometria, SKU único',[mista],peca,0.25);
avaliar('sem a medida da peça',[mista],null,null);
process.exitCode=falhas?1:0;
