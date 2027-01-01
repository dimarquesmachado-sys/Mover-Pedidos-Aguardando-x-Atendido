'use strict';
// Leitura de histórico sintético pela rota do WMS. Execução na raiz do Mover.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const pasta=fs.mkdtempSync(path.join(os.tmpdir(),'qa-parado-')),mod=n=>require(process.cwd()+'/lib/'+n);
const H=mod('galpao-historico'),RR=mod('checkout/rotas-galpao-relatorios'),P=mod('checkout/painel/relatorio-parado-galpao'),INV=mod('checkout/painel/inventario-galpao');
const agora=Date.parse('2027-01-01T15:00:00Z'),sku='TESTE',endereco='A-01-01-01';
const prod={sku,nome:sku,custo:2,locais:[{endereco,qtd:8,contado_em:'2026-12-08T12:00:00Z'}]};
async function rel(comPosicao){
 const arquivo=path.join(pasta,'mov.jsonl'), movimentacao={tipo:'separacao',lista:'L1',sku,qtd:2,quando:'2026-12-31T15:00:00.000Z',quem:'OPERADOR'};
 if(comPosicao)movimentacao.celulas=[{endereco,antes:10,depois:8}];
 fs.writeFileSync(arquivo,JSON.stringify(movimentacao)+'\n');
 const h=H.criar({arquivo}),casa={id:'girassol',nome:'Girassol'};
 const rota=RR.criar({prefixo:'/g',json:(r,s,c)=>{r.status=s;r.corpo=JSON.parse(JSON.stringify(c))},validarSessao:()=>({nome:'OPERADOR'}),marca:require(process.cwd()+'/girassol-backup-offline/painel-marca.js'),souAdmin:()=>true,empresaId:casa.id,empresaNome:casa.nome,agora:()=>agora,lancamentosDesde:p=>h.varrer(p),vizinha:()=>null});
 async function pedir(f){const r={};await rota({headers:{}},r,new URL('http://exemplo.invalid/g/galpao-relatorios-saidas'+f),'GET');assert.equal(r.status,200);return r.corpo}
 const t=await pedir(''),j=await pedir('?dias=30');
 const r=P.montar(mod('galpao-planta').ruas(),INV.indexar([prod]),t,j,{casa,agora,dias:7});
 const diagnostico={comPosicao,ignoradas:t.ignoradas,completo:t.completo,parados:r.total.parados,nunca:r.total.nunca,dias:r.parados?.[0]?.parado,csv:r.parados?.length?P.csv('parados',r.parados).trim().split('\n').at(-1):null};
 console.log(diagnostico);
 return diagnostico;
}
(async()=>{assert.equal((await rel(true)).parados,0);const r=await rel(false);if(r.nunca>0)process.exitCode=1;})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(pasta,{recursive:true,force:true}));
