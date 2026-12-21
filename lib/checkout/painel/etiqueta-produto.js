async function getImpressoraEtiqueta(){
  let p = localStorage.getItem('gbkp_printer_etq');
  if(p) return p;
  p = localStorage.getItem('gbkp_printer');     // cai na Zebra da postagem se não tiver uma separada
  if(p) return p;
  const lista = await qz.printers.find();
  return (lista||[]).find(n=>/zebra|zdesigner|zpl|\bzd\b|\bgk\b|\bgc\b/i.test(n)) || (lista||[])[0];
}
async function escolherImpressoraEtiqueta(){
  try{
    await conectarQZ();
    const lista = await qz.printers.find();
    if(!lista||!lista.length){ toast('Nenhuma impressora no QZ'); return; }
    const atual = localStorage.getItem('gbkp_printer_etq')||'';
    const msg = 'Impressoras:\n\n'+lista.map((n,i)=>(i+1)+') '+n+(n===atual?'  ← atual':'')).join('\n')+'\n\nNº da impressora da ETIQUETA de produto (4x2,5cm):';
    const r = prompt(msg, lista.indexOf(atual)>=0?String(lista.indexOf(atual)+1):'1');
    const idx = parseInt(r,10)-1;
    if(idx>=0&&idx<lista.length){ localStorage.setItem('gbkp_printer_etq', lista[idx]); toast('Impressora etiqueta: '+lista[idx]); }
  }catch(e){ toast('Erro: '+e.message); }
}
// 40x25mm @ 203dpi = 320x200 dots. Título até 3 linhas, SKU, código de barras Code128 do EAN + número embaixo.
// 21/12 — o VOLUME N de um produto em mais de um volume (lib/produto-volumes, docs/PRODUTO-VOLUMES.md — o dono: "SKU-parte2 ou
// SKU-parte3 … e um código de barras q identifique isso pra ser lido no leitor"): `p.parte` ≥ 2 → o título começa com "VOLUME 2/3",
// o SKU vira "GH1T-parte2" e as barras levam esse código (o volume 1 é a etiqueta de sempre, com o EAN)
function montarZplEtiqueta(p, copias){
  const clean = s => String(s||'').replace(/[\^~]/g,' ');
  const parte = Number(p.parte) >= 2 && Number(p.parte) <= 9 && Number.isInteger(Number(p.parte)) ? Number(p.parte) : 0;
  const codParte = parte ? String(p.sku||'').trim()+'-parte'+parte : '';
  const titulo = clean((parte ? 'VOLUME '+parte+(Number(p.volumes) >= parte ? '/'+Number(p.volumes) : '')+' · ' : '')+p.nome).slice(0,72);   // 72 chars garantem no máx. 3 linhas (ZPL sobrepõe o excesso na última linha!)
  const sku = clean(parte ? codParte : p.sku);
  const ean = parte ? '' : String(p.ean||'').replace(/\D/g,'');
  const dados = ean || sku.replace(/[^\x20-\x7E]/g,'');     // barras: EAN; se não tiver (ou é o volume 2 em diante), o SKU (o "GH1T-parte2")
  if(!dados) return null;
  // margens: 2,5mm esq/topo, ~5mm dir (compensa offset físico), ~1,5mm baixo
  const wSku = Math.max(10, Math.min(24, Math.floor(370/Math.max(sku.length,1))));  // SKU auto-encolhe pra caber na largura
  // barras CENTRALIZADAS: Code128 não estica (só degraus de 50%) → estima a largura real e centraliza; o número alinha junto
  const digitos = /^\d+$/.test(dados);
  const simbolos = digitos ? (Math.floor(dados.length/2) + (dados.length%2?2:0) + 2) : (dados.length+2);
  // (21/12) o código do volume ("GH1T-parte2", 11 letras ou mais) não cabe nos 284 dots com a barra de 2: vai com a de 1 (só ele)
  const modulo = parte && (11*simbolos + 13)*2 > 284 ? 1 : 2;
  const wBar = (11*simbolos + 13)*modulo;                   // largura estimada das barras (dots)
  if(parte && wBar > 284) return null;                      // (Codex #1437) nem com a barra fina cabe: não imprime barras cortadas (quem chama avisa)
  const xBar = Math.max(20, 20 + Math.floor((284-wBar)/2));
  const z = ['^XA','^CI28','^PW320','^LL200','^LH0,0',
    '^FO20,24^A0N,14,14^FB284,3,2,L^FD'+titulo+'^FS',       // título (letra menor, até 3 linhas)
    '^FO20,80^A0N,24,'+wSku+'^FD'+sku+'^FS',                // SKU
    '^FO'+xBar+',112^BY'+modulo+',2^BCN,52,N,N,N,A^FD'+dados+'^FS',  // código de barras (modo A, centralizado)
    '^FO20,168^A0N,'+(digitos?'20,24':'17,17')+'^FB284,1,0,C^FD'+dados+'^FS'];   // número embaixo, centralizado — 10/12 (WMS v142), o dono: "o número debaixo um pouco maior… e levemente mais espaçado horizontalmente": o EAN 20×24 (era 17×17), as barras 4 pontos mais baixas pra ele caber; o SKU (sem EAN) segue no tamanho de antes
  if(copias && copias>1) z.push('^PQ'+copias+',0,0,N');     // nº de cópias
  z.push('^XZ');
  return z.join('');
}
// prod opcional (cai no buscaProd); copias opcional (pergunta se não vier)
async function imprimirEtiquetaProduto(prod, copias){
  const p = prod || buscaProd;
  if(!p){ toast('Busca um produto primeiro'); return; }
  if(p.pai){ toast('⛔ '+p.sku+' é PRODUTO PAI (grade) — a etiqueta é a da variação'); return; }   // 10/12 (WMS v139): o pai não tem etiqueta
  if(copias == null){
    const r = prompt('Quantas cópias da etiqueta?', '1');
    if(r === null) return;                                  // cancelou
    copias = Math.max(1, Math.min(50, parseInt(r,10)||1));
  }
  const zpl = montarZplEtiqueta(p, copias);
  if(!zpl){ toast(Number(p.parte) >= 2 ? '⚠️ O código '+String(p.sku||'')+'-parte'+Number(p.parte)+' é comprido demais pra etiqueta 4x2,5 (as barras sairiam cortadas) — encurte o SKU' : 'Produto sem EAN nem SKU pra etiqueta'); return; }
  try{
    await conectarQZ();
    const printer = await getImpressoraEtiqueta();
    if(!printer){ toast('Sem impressora — clica no 🖨 pra escolher'); return; }
    const cfg = qz.configs.create(printer);
    await qz.print(cfg, [{ type:'raw', format:'command', flavor:'plain', data: zpl }]);
    toast('🏷️ '+copias+'x enviada(s) → '+printer);
  }catch(e){ toast('Erro na impressão: '+e.message); }
}
