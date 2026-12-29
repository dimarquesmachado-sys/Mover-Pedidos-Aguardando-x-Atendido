'use strict';
/* Teste da contagem de importação do Bling (tb-importacao.js) — nasceu do raio-x
   de 07/09: 31 duplicadas contadas como falha travaram o _importado desde 03/09.
   Exercita a função DE PRODUÇÃO (a mesma que os blocos Magalu e Shopee usam).
   Rodar: node scripts/teste-ct-nf-contagem.js */
const assert = require('assert');
const { resumirImportacaoBling, estadoFbsShopee, comAlertaFbs, falhaDownloadZip, comChave } = require('../toolbox-extensao/tb-importacao.js');

const DUP = '<li>XML não importado. A nota fiscal com a chave 3526...86 já está registrada no sistema.</li>';
const REAL = '<li>XML não importado. Motivo: certificado do emitente inválido.</li>';

// 1) O caso do raio-x: 31 duplicadas → contagem bruta 31/31, mas ZERO falha real
let r = resumirImportacaoBling(DUP.repeat(31));
assert.strictEqual(r.ja_registradas, 31);
assert.strictEqual(r.nao_importados, 31, 'bruto continua contando a frase (compat)');
assert.strictEqual(r.falhas_reais, 0, 'duplicada NUNCA é falha');
assert.strictEqual(r.corpo_vazio, false);

// 2) Falha real sozinha → 1
r = resumirImportacaoBling(REAL);
assert.strictEqual(r.falhas_reais, 1);
assert.strictEqual(r.ja_registradas, 0);

// 3) Mistura: 2 duplicadas + 1 real → só a real conta (janela limitada à próxima ocorrência)
r = resumirImportacaoBling(DUP + REAL + DUP);
assert.strictEqual(r.ja_registradas, 2);
assert.strictEqual(r.falhas_reais, 1);

// 4) Layout desconhecido (motivo ANTES da frase) → conservador: vira falha real,
//    o gate NÃO marca (re-tenta visível) — nunca o erro na direção de marcar por engano
r = resumirImportacaoBling('<li>A nota já está registrada — XML não importado</li>');
assert.strictEqual(r.falhas_reais, 1, 'na dúvida, falha real (segura o registro)');
assert.strictEqual(r.ja_registradas, 1);

// 5) Resposta vazia → corpo_vazio (200 sem conteúdo não marca nada)
r = resumirImportacaoBling('   <html> </html> ');
assert.strictEqual(r.corpo_vazio, true);
assert.strictEqual(r.falhas_reais, 0);

// 6) Notas de entrada no lote de saída seguem contadas; corpo guardado pra diagnóstico
r = resumirImportacaoBling('<p>Para importar notas de entrada use a outra tela</p>' + DUP);
assert.strictEqual(r.eram_de_entrada, 1);
assert.ok(r.corpo.includes('já está registrada') && r.corpo.length <= 2000);

/* 7) 16/12/2026 (Codex A240/A246): o bloco da Shopee Full mostra a falha da última busca — mesmo com zero notas novas e no
   automático (antes: "nada novo", invisível, justamente quando havia nota que não chegou) */
const AL = '🚨 A última busca de NF do Shopee Full FALHOU: 1 download(s) falharam. Pode haver nota que não apareceu.';
let v = estadoFbsShopee({ precisa: false, novas_saida: 0, novas_entrada: 0, alerta: AL }, 'AMB', null);
assert.ok(v.modo === 'alerta' && v.texto === AL && v.mostrarSempre === true && v.cor === '#f28b82', 'sem nota nova, o alerta aparece sozinho: ' + JSON.stringify(v));
v = estadoFbsShopee({ precisa: false, alerta: '⚠️ veio INCOMPLETA' }, 'AMB', 'HTTP 500');
assert.ok(v.modo === 'alerta' && v.cor === '#fdd663', 'parcial é amarelo e vale mais que a busca forçada que falhou');
v = estadoFbsShopee({ precisa: true, novas_saida: 2, novas_entrada: 1, alerta: AL }, 'AMB', null);
assert.ok(v.modo === 'importar' && v.texto.startsWith(AL) && /2 de saída e 1 de entrada pra importar/.test(v.texto), 'com nota nova, o alerta vai junto');
v = estadoFbsShopee({ precisa: true, novas_saida: 1 }, 'AMB', null);
assert.ok(v.modo === 'importar' && v.texto === 'AMB: 1 de saída pra importar.' && v.cor === null, 'sem alerta, a mensagem de sempre');
v = estadoFbsShopee({ precisa: false }, 'AMB', 'HTTP 502');
assert.ok(v.modo === 'busca_falhou' && /HTTP 502/.test(v.texto) && v.mostrarSempre === false, 'a busca forçada que falhou, como antes');
v = estadoFbsShopee({ precisa: false, alerta: null }, 'AMB', null);
assert.ok(v.modo === 'nada' && v.mostrarSempre === false, 'nada novo e sem falha: invisível no automático, como antes');
const fs = require('fs'); const path = require('path');
const ctnf = fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'ct-nf.js'), 'utf8');
assert.ok(/const vis = estadoFbsShopee\(j, quem, _buscaFalhou\);[\s\S]{0,300}if \(forcado \|\| vis\.mostrarSempre\) abrir\(\);/.test(ctnf), 'o bloco da Shopee decide pelo estadoFbsShopee e abre o painel quando ele pede');
/* Codex #1360: na importação (o automático chama logo em seguida), o alerta fica na tela e o painel não some sozinho */
let w = comAlertaFbs(AL, '✓ Pronto.', '#81c995');
assert.ok(w.texto.startsWith(AL) && /✓ Pronto\./.test(w.texto) && w.cor === '#f28b82' && w.podeSumir === false, 'o "pronto" não apaga nem esconde o alerta: ' + JSON.stringify(w));
w = comAlertaFbs('⚠️ veio INCOMPLETA', 'Baixando 2 notas de saída…');
assert.ok(w.cor === '#fdd663' && /^⚠️ veio INCOMPLETA\nBaixando/.test(w.texto), 'o progresso também leva o alerta');
w = comAlertaFbs(AL, '✗ deu ruim', '#f28b82');
assert.ok(w.cor === '#f28b82', 'erro segue vermelho');
w = comAlertaFbs(null, '✓ Pronto.', '#81c995');
assert.ok(w.texto === '✓ Pronto.' && w.cor === '#81c995' && w.podeSumir === true, 'sem alerta, tudo como antes');
assert.ok(/const msgR = \(t, cor\) => \{ const v = comAlertaFbs\(_alertaBusca, t, cor\);/.test(ctnf) && /if \(_podeSumir\) sumirDepois\(8000\);/.test(ctnf), 'a importação da Shopee escreve pelo msgR e só some sem alerta');
const rodarShopee = ctnf.slice(ctnf.lastIndexOf('  async function rodar(manual) {'), ctnf.indexOf('    } finally {', ctnf.lastIndexOf('  async function rodar(manual) {')));
assert.ok(!/(^|[^A-Za-z_.])msg\(/.test(rodarShopee.replace('msg(v.texto, v.cor)', '')), 'nenhuma mensagem da importação da Shopee escapa do msgR');
const manif = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'manifest.json'), 'utf8'));
const grupo = manif.content_scripts.find((c) => c.js.includes('ct-nf.js'));
assert.ok(grupo && grupo.js.indexOf('tb-importacao.js') >= 0 && grupo.js.indexOf('tb-importacao.js') < grupo.js.indexOf('ct-nf.js'), 'tb-importacao.js carrega antes do ct-nf.js');

/* 17/12/2026 — A CHAVE NÃO VOLTA DO SERVIDOR: o link do ZIP chega SEM chave (o estado devolvia `&k=<a chave>` e ela saiu num
   JSON colado em conversa) e a Toolbox põe a que ela tem guardada. Não repete (servidor antigo ainda manda com chave), não
   inventa chave vazia, e codifica o que precisar. */
assert.strictEqual(comChave('/magalu/nf-full/arquivo?nome=x.zip&tipo=saida&novas=amb', 'Ab+c/1 2'), '/magalu/nf-full/arquivo?nome=x.zip&tipo=saida&novas=amb&k=Ab%2Bc%2F1%202');
assert.strictEqual(comChave('/amb/fbs/zip/lote.zip', 'chave'), '/amb/fbs/zip/lote.zip?k=chave', 'sem `?` no link: a chave abre a consulta');
assert.strictEqual(comChave('/ml-full/zip?empresa=amb&tipo=saida&max=40&k=velha', 'nova'), '/ml-full/zip?empresa=amb&tipo=saida&max=40&k=velha', 'link que já veio com chave (servidor antigo) fica como veio');
assert.strictEqual(comChave('/amb/fbs/zip/lote.zip?k=velha', 'nova'), '/amb/fbs/zip/lote.zip?k=velha');
assert.strictEqual(comChave('/ml-full/zip?empresa=amb', ''), '/ml-full/zip?empresa=amb', 'sem chave guardada: o link vai como veio (o servidor recusa e a tela diz)');
assert.strictEqual(comChave('', 'chave'), '', 'sem link, nada');
assert.strictEqual(comChave('/x?pack=1', 'c'), '/x?pack=1&k=c', '`pack=` não é a chave');
{ const tb = fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'ct-nf.js'), 'utf8'), mlf = fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'ct-mlfull.js'), 'utf8');
  /* 2.1.68 (29/12): a chave guardada vai pelo CARTEIRO (tb-importacao.js › tbCarteiro: no cabeçalho; pelo endereço só com o servidor que ainda não o aceita) */
  const pelo = (srv, ch) => 'tbCarteiroDe(cfg.' + srv + ', cfg.' + ch + ').pedir(cfg.' + srv + ' + url)';
  assert.ok(tb.includes(pelo('servidor', 'chave')) && tb.includes(pelo('sp_servidor', 'sp_chave')) && mlf.includes(pelo('servidor', 'chave')),
    'os três downloads de ZIP (Magalu, Shopee, ML Full) põem a chave guardada na Toolbox');
  assert.ok(!/\bfetch\(cfg\.(sp_)?servidor/.test(tb) && !/\bfetch\(cfg\.servidor/.test(mlf), 'nenhum pedido ao nosso servidor sai direto pelo fetch (iria sem a chave, ou com ela no endereço)');
  const manifesto = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'manifest.json'), 'utf8'));
  const gML = manifesto.content_scripts.find((c) => c.js.includes('ct-mlfull.js'));
  assert.ok(gML && gML.js.indexOf('tb-importacao.js') >= 0 && gML.js.indexOf('tb-importacao.js') < gML.js.indexOf('ct-mlfull.js'), 'tb-importacao.js (o comChave) carrega antes do ct-mlfull.js'); }
console.log('OK: o link do ZIP chega sem chave e a Toolbox põe a dela (sem repetir, sem inventar)');

/* 17/12/2026 (o dono, print da AMB: "não consegui baixar o ZIP de saída (HTTP 404)"): a falha do download leva o motivo do servidor */
(async () => {
  const resp = (status, corpo) => ({ status, ok: false, text: async () => corpo });
  let e = await falhaDownloadZip(resp(404, JSON.stringify({ ok: false, erro: 'nenhuma nota nova nesse arquivo' })), 'saída');
  assert.strictEqual(e.message, 'não consegui baixar o ZIP de saída (HTTP 404: nenhuma nota nova nesse arquivo)', e.message);
  e = await falhaDownloadZip(resp(404, JSON.stringify({ error: 'not found', path: '/magalu/nf-full/arquivo' })), 'saída');
  assert.ok(/HTTP 404: not found\)$/.test(e.message), 'a chave errada (404 genérico) também diz: ' + e.message);
  e = await falhaDownloadZip(resp(502, '<html><body>Bad Gateway</body></html>'), 'entrada');
  assert.ok(/HTTP 502: Bad Gateway\)$/.test(e.message), 'corpo que não é JSON vira texto: ' + e.message);
  e = await falhaDownloadZip({ status: 500, ok: false, text: async () => { throw new Error('x'); } }, 'saída');
  assert.strictEqual(e.message, 'não consegui baixar o ZIP de saída (HTTP 500)', 'sem corpo: como antes');
  e = await falhaDownloadZip(resp(404, JSON.stringify({ erro: 'x'.repeat(500) })), 'saída');
  assert.ok(e.message.length < 260, 'motivo longo é cortado');
  const ml = fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'ct-mlfull.js'), 'utf8');
  assert.ok((ctnf.match(/throw await falhaDownloadZip\(rz, rotulo\)/g) || []).length === 2 && /throw await falhaDownloadZip\(rz, lote\.rotulo\)/.test(ml)
    && !/não consegui baixar o ZIP de ' \+/.test(ctnf + ml), 'os três downloads de ZIP (Magalu, Shopee, ML Full) usam a falha com motivo');
})().then(() => console.log('OK: a falha do download do ZIP diz o motivo do servidor'), (err) => { console.error(err); process.exit(1); });
console.log('OK: 7 cenários — duplicada é presença, só falha real (ou corpo vazio) segura o registro; e a falha da última busca do Shopee Full aparece mesmo sem nota nova');
