/* lib/checkout/painel/painel-volumes.js — O BIPE DO PRODUTO EM MAIS DE UM VOLUME NO CHECKOUT (21/12/2026 — parte 2 de 5)
   Trecho do painel do galpão (lib/checkout/painel/painel-galpao.html), à parte pelo teto de ~3.000 linhas: painel-galpao.js põe
   este arquivo junto do PAINEL_SEPARACAO_WMS ao montar o painel. Roda no navegador, dentro do <script> do painel: usa pedidoAtual,
   norm, normSku, esc, beep, toast e renderItens de lá; quem chama é o prepararPedido (cada peça), o onScan (antes do bipe comum),
   o unitRow (a linha da peça) e o manualUnit (o +1 do admin).
   A regra inteira: docs/PRODUTO-VOLUMES.md. O dono: "no checkout, o funcionário … consegue fazer o bipe de checkout do pedido lendo
   os 2 cód d barras, do SKU principal e do SKU-parte2". O pedido (GET <prefixo>/pedido/:id — lib/checkout/rotas-comuns) traz em
   cada peça `volumes` (só quando não é 1; null = o registro não leu). A peça de N volumes guarda o bipe de cada volume (`vb`): o
   volume 1 é o código de sempre (o EAN, ou o SKU), o volume N é o "<SKU>-parteN". A peça fica pronta (`bipado`) com o MENOR deles —
   1 guincho = o EAN + o GH1T-parte2. Nada soma unidade: os volumes são do mesmo produto.
   `volumes: null` (não se sabe): a peça conta como 1 volume, COM O AVISO na linha dela pra conferir a caixa — o pedido não para por
   um arquivo que não leu (a operação do dia segue), e ninguém fica achando que sabe. */
const RX_PARTE_VOL = /^(.+)-parte([2-9])$/i;

/* a peça → quantos volumes contam (null → 1, com o aviso) */
function volumesDaPeca(u){ const n = u && u.volumes; return Number.isInteger(n) && n >= 2 && n <= 9 ? n : 1; }

/* o prepararPedido, em cada peça: o contador de cada volume (só na de 2 ou mais) */
function prepararVolumesDaPeca(u){
  if(volumesDaPeca(u) >= 2){ u.vb = []; for(let i=0;i<volumesDaPeca(u);i++) u.vb.push(0); u.bipado = 0; }
  return u;
}
function _recontar(u){ u.bipado = Math.min.apply(null, u.vb); }

/* o onScan, ANTES do bipe comum → true: o bipe era de uma peça de vários volumes (contou, ou avisou o que falta); false: segue o
   bipe de sempre. `q` = a quantidade do bipe (o campo Qtd) — vale pra aquele volume.
   (Codex #1438) O mesmo produto em MAIS DE UMA linha (dois kits com o GH1T): o bipe procura em TODAS as linhas dele a que ainda
   falta aquele volume. E só devolve false quando TODAS as linhas de vários volumes com aquele código estão prontas — senão o bipe
   de sempre achava a linha com `bipado` < qtd e contava a unidade inteira sem o 2º volume. */
function bipeDeVolume(code, q){
  const ped = pedidoAtual;
  if(!ped || !Array.isArray(ped.unidades)) return false;
  const multi = ped.unidades.filter(x=> Array.isArray(x.vb));
  if(!multi.length) return false;
  const m = RX_PARTE_VOL.exec(code);
  let linhas = [], vol = 1;
  if(m){
    const sku = normSku(m[1]), n = Number(m[2]);
    linhas = multi.filter(x=> normSku(x.sku)===sku && n <= x.vb.length); vol = n;
  }
  /* o código de sempre (o EAN, ou o SKU) = o volume 1 — também quando o código TEM a forma "-parteN" mas é o SKU de verdade de uma
     peça de vários volumes (o "PECA-parte2" que não é volume de nenhuma peça do pedido — Codex #1438) */
  if(!linhas.length){
    linhas = multi.filter(x=> (x.ean && norm(x.ean)===code) || (x.sku && norm(x.sku).toUpperCase()===code.toUpperCase())); vol = 1;
    if(!linhas.length) return false;   /* (não é de peça de vários volumes deste pedido: o bipe de sempre) */
  }
  const alvo = linhas.find(x=> x.vb[vol-1] < x.qtd);
  if(!alvo){
    /* aquele volume já está todo bipado em todas as linhas: diz o que falta (o EAN é o mesmo nas caixas); com tudo pronto, o bipe
       de sempre trata (as linhas prontas não contam de novo — outra peça com o mesmo código, ou não confere) */
    const falta = [];
    for(const x of linhas) for(let i=0;i<x.vb.length;i++) if(x.vb[i] < x.qtd){ const c = i===0 ? 'o volume 1 (EAN)' : x.sku+'-parte'+(i+1); if(falta.indexOf(c) < 0) falta.push(c); }
    if(!falta.length) return false;
    beep(false); toast('📦 O volume '+vol+' do '+linhas[0].sku+' já foi bipado — bipe '+falta.join(' / ')); return true;
  }
  const add = Math.min(q, alvo.qtd - alvo.vb[vol-1]);
  alvo.vb[vol-1] += add; _recontar(alvo);
  beep(true); renderItens();
  const faltam = []; for(let i=0;i<alvo.vb.length;i++) if(alvo.vb[i] < alvo.qtd) faltam.push(i===0 ? 'o volume 1 (EAN)' : alvo.sku+'-parte'+(i+1));
  if(faltam.length) toast('📦 Volume '+vol+' de '+alvo.vb.length+' do '+alvo.sku+' ✓ — falta '+faltam.join(' e '));
  return true;
}

/* depois do bipe de um volume, o campo Qtd volta pra 1 — como no bipe de sempre (07/12: o campo que mudou enquanto o Bling respondia
   é do próximo bipe) */
function qtdDepoisDoVolume(doBling){ const qi=$('qtdConf'); if(qi && (!doBling || qi.value===doBling.campo)) qi.value='1'; }

/* o +1 do admin: uma unidade inteira (todos os volumes dela) */
function maisUmComVolumes(u){
  if(!Array.isArray(u.vb)) return false;
  for(let i=0;i<u.vb.length;i++) if(u.vb[i] < u.bipado + 1) u.vb[i] = Math.min(u.qtd, u.bipado + 1);
  _recontar(u); return true;
}

/* a linha da peça: quantos volumes, e quanto de cada um já foi bipado (ou o aviso do "não se sabe") */
function volumesDaPecaHtml(u){
  if(u && u.volumes === null) return '<div class="pvol aviso">⚠️ Não deu pra saber se este produto vem em mais de uma caixa — confira</div>';
  if(!u || !Array.isArray(u.vb)) return '';
  return '<div class="pvol">📦 <b>'+u.vb.length+' volumes</b>'+u.vb.map((n,i)=>
    '<span class="'+(n>=u.qtd?'ok':'')+'">'+(i===0?'vol 1 (EAN)':esc(u.sku)+'-parte'+(i+1))+' '+n+'/'+u.qtd+'</span>').join('')+'</div>';
}
