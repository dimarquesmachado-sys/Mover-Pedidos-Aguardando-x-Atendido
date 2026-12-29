'use strict';
/* A FOTO INTEIRA NO QUADRADO (07/12/2026). O dono, no dashboard (o CM5 com a foto nova): "só precisa ajustar a foto no quadrado,
   pq tá comendo área da foto original. eh como se a foto original precisasse estar mais longe"; "isso repete pra outras imagens de
   produtos". O quadrado cortava a foto pra preencher (object-fit:cover): o produto comprido perdia as pontas. Agora a foto cabe
   INTEIRA, num fundo branco (object-fit:contain — como o WMS já mostra: separar, Mapeamento):
     · o dashboard (o ranking de produtos: img.fotoTop), nas três empresas (a GOOD pelo modelo dela);
     · o checkout (a foto do item do pedido e a da busca: .thumb e .bcard .bimg), nas três;
     · o Plano de Compra (a foto da linha);
   e o quadro sem foto (📦) fica com o fundo de antes. Pelos arquivos MONTADOS como cada empresa serve. */
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const raiz = path.join(__dirname, '..');

/* a regra CSS de um seletor no texto (o bloco depois de `seletor{`) — falha se não achar, ou se achar mais de uma */
function regra(txt, seletor, oq) {
  const partes = txt.split('\n' + seletor + '{');   /* (no começo da linha: a do celular, mais recuada, é outra) */
  assert.strictEqual(partes.length, 2, oq + ': a regra ' + seletor + ' (uma vez)');
  const f = partes[1].indexOf('}');
  assert.ok(f > 0, oq + ': o fim da regra ' + seletor);
  return partes[1].slice(0, f);
}
const inteira = (css, oq) => {
  assert.ok(/(^|;)object-fit:contain(;|$)/.test(css) && !/object-fit:cover/.test(css), oq + ': a foto não cabe inteira (' + css + ')');
  assert.ok(/(^|;)background:#fff(;|$)/.test(css), oq + ': sem o fundo branco (' + css + ')');
};

/* o checkout das três empresas (o painel montado com a marca de cada uma) */
const PG = require('../lib/checkout/painel/painel-galpao');
for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
  const marca = require(path.join(raiz, pasta, 'painel-marca.js'));
  const h = PG.renderizar(marca, pasta === 'amb-checkout-offline' ? { galpao: false } : undefined);
  inteira(regra(h, '  .thumb', pasta), pasta + ' — a foto do item do pedido');
  inteira(regra(h, '  .bcard .bimg', pasta), pasta + ' — a foto da busca');
  assert.ok(/background:#0b0d12/.test(regra(h, '  .thumb.noimg', pasta)), pasta + ': o item sem foto com o fundo de antes');
  assert.ok(/background:var\(--card\)/.test(regra(h, '  .bcard .bimg.vazio', pasta)), pasta + ': a busca sem foto com o fundo de antes');
}

/* o dashboard das três, montado como cada uma serve (lib/checkout/painel/empresas › painelDaEmpresa) */
{ const E = require('../lib/checkout/painel/empresas');
  for (const id of Object.keys(E.PAINEL_EMPRESA)) {
    const dash = E.painelDaEmpresa(id, id === 'ambtotal' ? undefined : { defaultAliq: {} });   /* (a alíquota de fábrica: o arquivo da Girassol e o da GOOD passam a deles) */
    inteira(regra(dash, '  img.fotoTop', id), id + ' — o ranking de produtos do dashboard');
    assert.ok(/background:#0b1220/.test(regra(dash, '  .fotoTop.semFoto', id)), id + ': o produto sem foto (📦) com o fundo de antes');
  }
  assert.ok(Object.keys(E.PAINEL_EMPRESA).length >= 3, 'as três empresas'); }

/* o Plano de Compra: a foto da linha */
{ const pc = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel-plano-compra.js'), 'utf8');
  const i = pc.indexOf("'<img src=\"' + esc(i.img) + '\" alt=\"\" loading=\"lazy\" style=\""), f = pc.indexOf('" />\'', i);
  assert.ok(i > 0 && f > i && pc.split("'<img src=\"' + esc(i.img) + '\" alt=\"\" loading=\"lazy\" style=\"").length === 2, 'a foto da linha do Plano de Compra (uma vez)');
  inteira(pc.slice(i, f).split('style="')[1], 'a foto do Plano de Compra'); }

/* nenhuma foto de produto cortada nessas telas */
for (const arq of ['lib/checkout/painel/dashboard.html', 'lib/checkout/painel/painel-galpao.html', 'lib/checkout/painel-plano-compra.js']) {
  const s = require('./_tela-empresa').lerTela(arq);   /* 29/12 (Codex A343): a tela com as peças dela */
  const cortes = s.split('\n').filter((l) => /object-fit:cover/.test(l) && !/class="logo"/.test(l));
  assert.deepStrictEqual(cortes, [], arq + ': ainda corta foto (object-fit:cover)');
}
console.log('ok — a foto do produto inteira no quadrado (fundo branco, como no WMS): o dashboard, o checkout (item e busca) e o Plano de Compra, nas três empresas; o quadro sem foto como antes');
