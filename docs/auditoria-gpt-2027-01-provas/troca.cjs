// node troca.cjs <raiz-Mover>. Casos sintéticos, diretório temporário e consultas em memória.
const path = require('node:path'), fs=require('node:fs'), assert=require('node:assert/strict');
const m=path.resolve(process.argv[2]||process.cwd());
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'qa-troca-'));
const GE=require(m+'/lib/galpao-entradas'),TD=require(m+'/lib/galpao-triagem-devolucao');
const itens=['A','B'].map(codigo=>({codigo,descricao:codigo,quantidade:1,unidade:'PC',cfop:'1202'}));
const base={id:33,numero:'033',serie:1,tipo:0,situacao:6,dataEmissao:'2026-12-31 14:00:00'};
const ler=async c=>({ok:true,status:200,data:{data:c==='/nfe/33'?{...base,situacao:{valor:6},itens}:c.startsWith('/nfe?tipo=0&situacao=6&')&&c.endsWith('pagina=1')?[base]:[]}});
const tri={triada:true,itens:['A','Y'].map(sku=>({sku,boas:1,defeito:0,indefinido:0,sem_chegada:0,...(sku==='Y'?{trocadas:1}:{})}))};
(async()=>{
  for(const parcial of [false,true]){
    const ge=GE.criar({arquivo:path.join(tmp,parcial+'.json'),guardados:path.join(tmp,parcial+'g.json'),agora:()=>Date.parse('2026-12-31T18:00:00Z')});
    const r=await ge.atualizar({ler,leituras:40,trocas:async()=>({ok:false})});
    assert.equal(r.trocas_sem_resposta,1);
    assert.equal(TD.conferirGuarda({tri:{ok:true,...tri},codigo:'A',qtd:1,defeito:false,admin:false}).pode,true);
    if(parcial)assert.equal(ge.registrarGuarda({nota:'33',item:0,endereco:'A-01',qtd:1,envio:'envio-0001'}).ok,true);
    let consultas=0;
    for(let i=0;i<3;i++) await ge.atualizar({ler,leituras:40,trocas:async()=>{consultas++;return {ok:true,triagens:{33:tri}}}});
    const nota=ge.lista().notas.find(n=>n.id==='33'),resultado=nota.itens.map(i=>i.codigo);
    console.log({parcial,consultas,resultado,pendencia:ge.lista().ultima.trocas_sem_resposta});
    if(!resultado.includes('Y')&&!ge.lista().ultima.trocas_sem_resposta)process.exitCode=1;
  }
})().finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
