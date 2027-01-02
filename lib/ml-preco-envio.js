'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-preco-envio.js — MUDAR O PREÇO DE UM ANÚNCIO DO MERCADO LIVRE, NO CLIQUE DO DONO (27/12/2026; comando C5 de docs/NORTE-INDICADORES-ML.md).

   O dono, na aba Propostas: "e dúvida, se eu concordo, isso já reflet no MLivre?" e "ja confirmei vários. Ja vai refletir?". À pergunta "posso construir o botão "Mudar no
   Mercado Livre", que altera o preço do anúncio na AMBTotal só quando você clicar?", em 27/12: "Sim". É isso e só isso: só no clique dele, só na AMBTotal, nada sozinho.
   No mesmo dia, depois do 1º que deu certo ("aqui deu certo, e já conferi no mlivre, mudou"):
     · "pq se eu concordo ainda tenho que clicar em Mudar no MLivre?" → um clique só: quem clica em Mudar numa proposta sem resposta também concordou.
     · "E se eu quiser desfazer o valor no MLivre?" → `comecarVolta`: o anúncio volta pro preço que tinha antes daquela mudança. Só a última de cada anúncio.
     · "dá um jeito de eu selecionar vários … e Mudar no ML em massa tb" → a tela manda um por vez, pelo mesmo caminho e com as mesmas conferências; para no primeiro que ficar sem confirmação.
     · "abaixo de R$ 79 é preciso desligar junto o frete grátis rápido do anúncio = vc não consegue já fazer o necessário pra resolver e ajustar o valor?" → o preço vai primeiro, e o frete grátis logo depois.

   01/01/2027, sobre a tela de condições de venda do ML: "Vc não consegue espelhar isso não pra dentro do nosso ap? E trazer essa inteligência pra dentro da nossa casa?" → `comecarDoQuadro`: o preço que ele
     escolhe no quadro Condições de venda (o de ganhar no catálogo, ou o que ele testou), com as mesmas conferências e o mesmo desfazer. Aqui o preço vem da tela: é ele quem digita.

   O TRILHO (o de lib/ml-promocoes-envio, com um clique só, como ele pediu lá: "Só um botão mesmo … sem confirmações extras"):
     1. Nas propostas o preço NÃO vem da tela: é o da proposta em que ele clicou em Concordo, ou o que ele escreveu em Sugerir. A tela manda qual proposta e o preço que o botão mostrava;
        se não é o mesmo que está guardado, não vai.
     2. Confere AO VIVO: o anúncio está ativo, sem variação, sem preço automático do ML, fora de promoção, no mesmo preço de quando a proposta foi feita; e a conta no preço novo,
        com a tarifa perguntada agora. Prejuízo não vai. Abaixo da mínima só vai se sobrar mais do que sobra hoje.
     3. O DIÁRIO anota "enviando" ANTES. Sem conseguir anotar, não envia. Envia UMA vez.
     4. Lê o anúncio de novo e diz como ficou DE VERDADE. Sem resposta, 429 ou 5xx não é "não foi": quem decide é essa leitura.

   O QUE A DOCUMENTAÇÃO DO ML DIZ (lida pela busca em 27/12):
     · muda com PUT /items/{id} { price } (developers.mercadolivre.com.br/pt_br/produto-sincronizacao-de-publicacoes). O POST /items/{id}/prices/standard ainda não está disponível.
     · com a automação de preços ligada, desde 18/03/2026 o ML recusa (400 item.price.not_modifiable); esses anúncios têm a etiqueta `dynamic_standard_price`
       (developers.mercadolivre.com.br/pt_br/automatizacoes-de-precos).
     · em promoção, o preço mexe na oferta (o ML pode tirar o anúncio dela): por isso aqui ele precisa estar fora.
     · variação: o PUT com a lista de variações incompleta apaga as que faltam. Anúncio com variação não vai por aqui.
     · de R$ 79 pra cima o frete grátis rápido é obrigatório (a etiqueta `mandatory_free_shipping`); sem a etiqueta, o `free_shipping` do anúncio pode ir como true ou false
       (developers.mercadolivre.com.br/pt_br/custos-de-envio). Por isso a ordem é o preço e depois o frete: PUT /items/{id} { shipping: { mode, local_pick_up, free_shipping: false, free_methods: [] } }.
       Se só o preço entrou, o resultado é `falta_frete`: não é "feito" (o frete segue cheio), a tela diz, e clicar de novo faz só o que falta.
   `ML_PRECO_ENVIO=desligada` no Render desliga na hora, sem deploy.
   ═════════════════════════════════════════════════════════════════════ */
const path = require('path'), crypto = require('crypto');
const PE = require('./ml-promocoes-envio'), PM = require('./ml-promocoes-margem'), ANUNCIOS = require('./ml-anuncios-leitura'), EMPRESAS = require('./empresas'), { comPrazo } = require('./checkout/com-prazo');

const AUTORIZADAS = ['ambtotal'];                 /* empresa nova só com o sim do dono, escrito no norte */
const PASTA = path.join('agentes-preco', 'preco-envio'), API = 'https://api.mercadolibre.com/items/', ITEM = /^MLB\d{5,15}$/, PRAZO_MS = 25000, ESPERAS = [1500, 4000, 10000, 20000];
const MUDADOS_MS = 60 * 864e5, RAPIDO = 79, MUDANCA_MAX = 0.5, FOLGA = 0.05;   /* a mudança maior que a metade do preço é quase sempre erro de digitação (2799 no lugar de 279,90) */
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null), R = (v) => (v < 0 ? '-' : '') + 'R$ ' + Math.abs(v).toFixed(2).replace('.', ','), P = (v) => v.toFixed(1).replace('.', ',') + '%';
function autorizada(empresa) { const c = empresa ? EMPRESAS.canonico(String(empresa)) : null; return !!c && AUTORIZADAS.includes(c) && process.env.ML_PRECO_ENVIO !== 'desligada'; }

const _envios = new Map();     /* número → { rodando, chave, preco, resultado, motivo, fim } */
const _mudando = new Set();    /* pasta */
/** Cada mudança, da mais nova pra mais velha: { em, envio, chave, anuncio, titulo, de, para, sobra, quem, resultado, motivo } */
const historico = (CACHE_DIR) => PE.lerDiario(CACHE_DIR, PASTA, (e) => (_envios.get(e) || {}).rodando);

/* o preço que o dono aceitou nesta proposta. A proposta de antes do perfil do anúncio (27/12: "Aumentar preco em anuncio q ng vê é meio ruim") não vale: tem que simular de novo */
const aceito = (p) => (/^(subir|baixar)_preco$/.test(p.tipo) && 'perfil' in p ? num(p.resposta === 'sim' || !p.resposta ? p.para : p.resposta === 'outro' && p.sugestao ? p.sugestao.preco : null) : null);
const desceDosRapidos = (de, para) => de >= RAPIDO && para < RAPIDO;
/* o preço lá mudou por aqui: `falta_frete` é o preço que entrou sem o frete grátis desligado */
const entrou = (x) => ['confirmado', 'falta_frete'].includes(x.resultado);
/* dá pra desfazer o que entrou; a volta não se desfaz, só se completa */
const desfaz = (x) => entrou(x) && (!x.volta || x.resultado === 'falta_frete');
/* o diário sem o que uma leitura mais nova já desmentiu */
function valendo(CACHE_DIR) { const foto = ANUNCIOS.estado(CACHE_DIR).foto || { anuncios: [] }, lido = Date.parse(foto.lido_em), la = new Map(foto.anuncios.map((a) => [a.id, a.preco])); return historico(CACHE_DIR).filter((x) => !(Date.parse(x.em) <= lido) || la.get(x.anuncio) === x.para); }
/* a última que entrou, de cada anúncio */
const ultimaDe = (h, anuncio) => h.find((x) => x.anuncio === anuncio && entrou(x)) || null;
/** Os preços que o dono mudou por aqui e que seguem valendo, o último de cada anúncio, do mais novo pro mais velho → [{ envio, anuncio, titulo, sku, foto, tipo_anuncio, em, de, para, resultado, motivo, volta, pode_voltar }] | null (diário ilegível: não se sabe).
    É daqui que se desfaz depois: a proposta some na próxima simulação, porque o preço dela já é outro */
function mudados(o) {
  let h; try { h = valendo(o.CACHE_DIR); } catch (e) { return null; }
  const agora = agoraDe(o), foto = ANUNCIOS.estado(o.CACHE_DIR).foto || { anuncios: [] }, vistos = new Set(), l = [];
  for (const x of h) {
    if (!entrou(x) || vistos.has(x.anuncio)) continue; vistos.add(x.anuncio); if (!(agora - Date.parse(x.em) < MUDADOS_MS)) continue; const a = foto.anuncios.find((y) => y.id === x.anuncio) || {};
    l.push({ envio: x.envio, anuncio: x.anuncio, titulo: x.titulo || a.titulo || null, sku: (a.skus || [])[0] || null, foto: a.foto || null, tipo_anuncio: require('./ml-margem-no-preco').TIPOS[a.tipo] || null, em: x.em, de: x.de, para: x.para, resultado: x.resultado, motivo: x.motivo || null, volta: !!x.volta, pode_voltar: desfaz(x) && autorizada(o.empresa) });
  }
  return l;
}
/** Põe em cada proposta: `mudar` (o preço do botão, ou null), `desliga_rapido` (o botão também desliga o frete grátis rápido), `mudanca` (a última tentativa neste mesmo preço) e `voltar` (o envio que dá pra desfazer). Diário ilegível = não se sabe, e o botão não aparece.
    A leitura dos anúncios mais nova que a tentativa é quem diz: achou o preço novo, a mudança continua valendo; achou outro (alguém voltou o preço), não vale mais (Codex #2192). */
function naTela(propostas, o) {
  if (!propostas.length) return; let h = null; try { h = valendo(o.CACHE_DIR); } catch (e) { h = null; }
  for (const p of propostas) {
    const preco = aceito(p), ultima = h && ultimaDe(h, p.anuncio), voltou = ultima && ultima.volta && ultima.para === p.de && ultima.chave === p.chave;
    let u = (h && preco && h.find((x) => x.chave === p.chave && x.de === p.de && x.para === preco)) || null; if (u && entrou(u) && u !== ultima) u = null;   /* o que entrou e depois mudou de novo não é como está lá */
    if (voltou && (!u || h.indexOf(ultima) < h.indexOf(u))) u = ultima;   /* (o diário vem do mais novo pro mais velho) */
    p.mudanca = u ? { em: u.em, preco: u.para, resultado: u === ultima && voltou && u.resultado === 'confirmado' ? 'voltou' : u.resultado, motivo: u.motivo || null } : null;
    p.mudar = h && preco && preco !== p.de && autorizada(o.empresa) && !(p.mudanca && p.mudanca.resultado === 'confirmado') ? preco : null;
    p.desliga_rapido = !!p.mudar && desceDosRapidos(p.de, p.mudar);
    p.voltar = u && desfaz(u) && autorizada(o.empresa) ? u.envio : null; p.falta_na_volta = !!p.voltar && !!u.volta;
  }
}

/* o anúncio como está AGORA */
async function lerAnuncio(pedir, id) { const x = await pedir('/items/' + id + '?attributes=id,status,price,original_price,listing_type_id,variations,tags,shipping'); if (x.id !== id || !num(x.price)) throw new Error('o Mercado Livre não disse o preço deste anúncio'); return x; }
/* sem promoção nenhuma, o ML manda a lista vazia ou 404 */
async function promocoesDe(pedir, id) { let l; try { l = await pedir('/seller-promotions/items/' + id + '?app_version=v2'); } catch (e) { if (/respondeu 404$/.test(e.message)) return []; throw e; } if (!Array.isArray(l)) throw new Error('o Mercado Livre não disse se este anúncio está em promoção'); return l.filter((x) => x && ['started', 'pending'].includes(x.status)); }
/* 27/12, o dono: "se vc coloca só que pode dar prejuízo de até R$1,17 não fica legal, pq a gente tá acostumado a esperar 2 valores, o menor e o maior": a mesma frase da proposta */
const flexDe = (conta) => [conta && conta.ok ? require('./vendedor-simulacao').doFlex(conta).trim().replace(/\.$/, '') : ''].filter(Boolean);
/* os dois são ditos pelo ML: a resposta que veio sem o frete não é "desligado" (Codex #2255) */
const freteGratis = (x) => !!(x.shipping && x.shipping.free_shipping === true), semGratis = (x) => !!(x.shipping && x.shipping.free_shipping === false);
/** Confere ao vivo. → { ja (já está como deveria), so_frete (o preço já entrou: falta o frete), impede: [], avisos: [], conta }. Na volta, o preço é o que ele já tinha: a margem se diz, e não trava */
async function conferir(o, p, preco, volta) {
  /* pelo quadro, ele pode descer dos R$ 79 em dois passos (100 → 78 → 75) antes de uma leitura nova: o frete grátis da leitura é o de antes do primeiro. Quem desceu desde a leitura é conferido sem ele, e só é desligado
     se ainda estiver ligado lá (Codex #2786) */
  const B = PM.preparar(o), { pedir } = PM.perguntador(o), a = B.porId.get(p.anuncio), impede = [], avisos = [], x = await lerAnuncio(pedir, p.anuncio), promos = await promocoesDe(pedir, p.anuncio);
  const emPromo = promos.length || num(x.original_price) > x.price, desceu = desceDosRapidos(p.de, preco) || (!!a && (p.quadro || p.rapido_era === false) && desceDosRapidos(a.preco, preco)), desliga = desceu && !(volta && p.rapido_era === true), opc = { sem_rapido: desliga }, la = x.price === preco && !emPromo;
  if (la && (!desliga || semGratis(x))) { const conta = B.conta(p.anuncio, preco, null, opc); return { ja: true, impede, avisos: flexDe(conta), conta }; }
  const frete = desliga && freteGratis(x) ? x.shipping : null;
  if (desliga && !(x.shipping && typeof x.shipping.free_shipping === 'boolean' && x.shipping.mode)) impede.push('o Mercado Livre não disse como está o frete deste anúncio: mude por lá');
  if (x.status !== 'active') impede.push('o anúncio não está ativo no Mercado Livre');
  if (emPromo) impede.push('ele está em promoção' + (promos[0] && promos[0].name ? ' (' + promos[0].name + ')' : '') + ': tire da promoção primeiro, na aba Promoções');
  else if (!la && x.price !== p.de) impede.push('o preço dele já é outro no Mercado Livre: ' + R(x.price) + (volta ? ', e não os ' + R(p.de) + ' que foram daqui' : ', e ' + (p.quadro ? 'aqui aparecia ' : 'a proposta era de ') + R(p.de)) + '. Clique em Ler agora, na aba Margem');
  if (Array.isArray(x.variations) && x.variations.length) impede.push('ele tem variações: mude pelo Mercado Livre');
  if (Array.isArray(x.tags) && x.tags.includes('dynamic_standard_price')) impede.push('o preço dele está no automático do Mercado Livre: desligue a automação lá primeiro');
  if (volta) {
    if (impede.length) return { ja: false, impede, avisos, conta: null }; let conta = B.conta(p.anuncio, preco, null, opc);
    if (a) try { const vivas = {}; await PM.tarifasVivas(B, a, preco, pedir, vivas); conta = B.conta(p.anuncio, preco, vivas, opc); } catch (e) { /* a conta é só informação: sem ela, volta igual */ }
    return { ja: false, so_frete: la, frete, rapido: freteGratis(x), impede, avisos: flexDe(conta), conta };
  }
  if (a && x.listing_type_id !== a.tipo) impede.push('o tipo do anúncio mudou: clique em Ler agora, na aba Margem');
  if (Math.abs(preco - p.de) > p.de * MUDANCA_MAX) impede.push('de ' + R(p.de) + ' pra ' + R(preco) + ' é mudança grande demais: confira o número ou mude pelo Mercado Livre');
  if (!B.foto || !((o.agora == null ? Date.now() : o.agora) - Date.parse(B.foto.lido_em) <= PM.VELHA_MS)) impede.push('a leitura dos anúncios é antiga: clique em Ler agora, na aba Margem');
  if (B.piso_pct == null) impede.push('falta você preencher a margem mínima, na aba Margem');
  if (impede.length) return { ja: false, impede, avisos, conta: null };
  /* a tarifa exata, perguntada agora; na comparação com hoje, a dos dois preços (Codex #2192) */
  const vivas = {}, contaEm = async (v) => { if (a) await PM.tarifasVivas(B, a, v, pedir, vivas); return B.conta(p.anuncio, v, vivas, v === preco ? opc : null); }, conta = await contaEm(preco), hoje = conta.ok && conta.situacao === 'abaixo' ? await contaEm(p.de) : null;
  if (!conta.ok) impede.push('sem conta: falta ' + conta.falta.join(', '));
  else {
    const visto = p.resposta === 'outro' && p.sugestao && typeof p.sugestao.sobra === 'number' ? p.sugestao.sobra : null;
    if (conta.situacao === 'prejuizo') impede.push('a ' + R(preco) + ' dá prejuízo de ' + R(-conta.sobra));
    else if (conta.situacao === 'abaixo' && !(hoje.ok && conta.sobra > hoje.sobra)) impede.push('a ' + R(preco) + ' o lucro é de ' + R(conta.sobra) + ' (' + P(conta.sobra_pct) + '), abaixo da sua margem mínima');
    else if (visto != null && conta.sobra < visto - FOLGA) impede.push('agora sobra menos do que você viu: ' + R(conta.sobra) + ', e não ' + R(visto) + '. ' + (p.quadro ? 'Calcule de novo' : 'Refaça a sugestão'));
    /* pelo quadro, baixar o preço baixa o atacado junto: se um pedido passasse a dar prejuízo, não vai (01/01/2027) */
    const at = p.quadro && !la && preco < p.de ? (B.atacado(p.anuncio, preco, vivas, Object.assign({ hoje: p.de }, opc)) || []).find((f) => f.prejuizo) : null;
    if (at) impede.push('o atacado acompanha o preço, e o pedido de ' + (at.prejuizo_em || at.min) + ' unidades daria prejuízo: ajuste ou tire o atacado primeiro, na aba Margem');
    avisos.push(...flexDe(conta));
  }
  return { ja: false, so_frete: la, frete, rapido: freteGratis(x), impede, avisos, conta };
}

/* as duas chamadas que escrevem: só este caminho, só o preço ou só o frete grátis, uma vez, com prazo. Nunca falham: → { status | null, corpo } */
const escrevePreco = (o, token, id, preco) => (num(preco) && Math.round(preco * 100) / 100 === preco ? escreve(o, token, id, { price: preco }) : Promise.resolve({ status: 400, corpo: { message: 'fora do formato' } }));
const escreveFrete = (o, token, id, s) => escreve(o, token, id, { shipping: { mode: s.mode, local_pick_up: s.local_pick_up === true, free_shipping: false, free_methods: [] } });
async function escreve(o, token, id, muda) {
  if (!ITEM.test(id)) return { status: 400, corpo: { message: 'fora do formato' } };
  try {
    return await comPrazo(o.prazoMs || PRAZO_MS, async (sinal) => {
      const r = await o.fetch(API + id, { method: 'PUT', signal: sinal, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(muda) });
      let corpo = null; try { corpo = await r.json(); } catch (e) { corpo = null; } return { status: r.status, corpo };
    }, () => ({ status: null, corpo: null }));
  } catch (e) { return { status: null, corpo: null }; }   /* caiu no meio: não se sabe se chegou */
}
const recusa = (r) => (/not_modifiable/.test(JSON.stringify(r.corpo || '')) ? 'o Mercado Livre não deixa mudar o preço deste anúncio agora: ele está em promoção ou com o preço automático ligado' : PE.recusaDoML(r));

/** Começa a mudança. → { ok: true, envio } | { ok: false, status, erro }. o: { empresa, CACHE_DIR, readJson, chave, de, preco (o que o botão mostrava), quem, garantirTokenML, fetch, dorme?, pausaMs?, agora? } */
function comecar(o) {
  const nao = (status, erro) => ({ ok: false, status, erro }), pasta = path.resolve(o.CACHE_DIR); if (!autorizada(o.empresa)) return nao(403, 'mudar o preço está desligado ou não está liberado pra esta empresa');
  if (_mudando.has(pasta)) return nao(409, 'já tem uma mudança em andamento: espere ela acabar');
  const p = require('./vendedor-simulacao').paraTela(o).propostas.find((x) => x.chave === o.chave && x.de === o.de); if (!p || !p.mudar || p.mudar !== o.preco) return nao(409, 'esta proposta mudou: atualize a página');
  /* clicou em Mudar sem ter respondido: concordou (27/12: "pq se eu concordo ainda tenho que clicar em Mudar no MLivre?"). Não deu pra guardar a resposta, não muda */
  if (!p.resposta) try { require('./vendedor-simulacao').responder(Object.assign({}, o, { para: p.para, resposta: 'sim' })); } catch (e) { return nao(e.status || 500, e.status ? e.message : 'não consegui guardar a sua resposta: nada foi enviado'); }
  return dispara(o, pasta, p, p.mudar, null);
}
/** Muda pro preço que ele escolheu no quadro Condições de venda. o: { …comecar sem chave, anuncio, de (o preço de hoje que o quadro mostrava), preco, sobra (o lucro que o quadro mostrava: se agora sobra menos, não vai) } → igual */
function comecarDoQuadro(o) {
  const nao = (status, erro) => ({ ok: false, status, erro }), pasta = path.resolve(o.CACHE_DIR); if (!autorizada(o.empresa)) return nao(403, 'mudar o preço está desligado ou não está liberado pra esta empresa');
  if (!ITEM.test(String(o.anuncio)) || !num(o.de) || !num(o.preco) || o.de === o.preco || typeof o.sobra !== 'number' || !Number.isFinite(o.sobra)) return nao(400, 'o quadro mudou: abra as condições de venda de novo');
  if (_mudando.has(pasta)) return nao(409, 'já tem uma mudança em andamento: espere ela acabar');
  const a = (ANUNCIOS.estado(o.CACHE_DIR).foto || { anuncios: [] }).anuncios.find((x) => x.id === o.anuncio); if (!a) return nao(404, 'este anúncio não está na leitura da aba Margem: clique em Ler agora');
  return dispara(o, pasta, { chave: 'quadro|' + a.id, anuncio: a.id, titulo: a.titulo || null, de: o.de, quadro: true, resposta: 'outro', sugestao: { preco: o.preco, sobra: o.sobra } }, o.preco, null);
}
/** A última mudança feita por aqui neste anúncio que segue valendo → { em, de, para, … } | null (nenhuma, ou o diário não deu pra ler) */
function ultimaMudanca(CACHE_DIR, anuncio) { try { return ultimaDe(valendo(CACHE_DIR), anuncio); } catch (e) { return null; } }
/** Volta o anúncio pro preço de antes da última mudança feita aqui. o: { …comecar, envio (o da mudança) } → igual */
function comecarVolta(o) {
  const nao = (status, erro) => ({ ok: false, status, erro }), pasta = path.resolve(o.CACHE_DIR); if (!autorizada(o.empresa)) return nao(403, 'mudar o preço está desligado ou não está liberado pra esta empresa');
  if (_mudando.has(pasta)) return nao(409, 'já tem uma mudança em andamento: espere ela acabar');
  let h; try { h = historico(o.CACHE_DIR); } catch (e) { return nao(500, 'o registro das mudanças não deu pra ler: volte o preço pelo Mercado Livre'); }
  const x = h.find((y) => y.envio === o.envio); if (!x || !desfaz(x) || ultimaDe(h, x.anuncio) !== x || !num(x.de)) return nao(409, 'esta mudança não é mais a última deste anúncio: atualize a página');
  const p = { chave: x.chave, anuncio: x.anuncio, titulo: x.titulo, rapido_era: x.rapido_era };
  /* a volta em que só o preço entrou: clicar de novo faz o frete que falta */
  return x.volta ? dispara(o, pasta, Object.assign(p, { de: x.de }), x.para, x.volta) : dispara(o, pasta, Object.assign(p, { de: x.para }), x.de, x.envio);
}
function dispara(o, pasta, p, preco, volta) {
  const envio = crypto.randomBytes(12).toString('hex'), st = { rodando: true, chave: p.chave, preco, resultado: 'conferindo', motivo: null };
  for (const k of _envios.keys()) if (_envios.size > 50 && !_envios.get(k).rodando) _envios.delete(k);
  _mudando.add(pasta); _envios.set(envio, st);
  const linha = { envio, chave: p.chave, anuncio: p.anuncio, titulo: p.titulo, de: p.de, para: preco, quem: o.quem || null, ...(volta ? { volta } : {}), ...(typeof p.rapido_era === 'boolean' ? { rapido_era: p.rapido_era } : {}) };
  /* `enviando` só se marca depois de anotado: antes disso, o que quebrou não mandou nada */
  st.fim = mudar(o, p, linha, st).catch((e) => (st.resultado === 'enviando' ? fica(o, linha, st, 'nao_confirmado', 'parou no meio: confira no Mercado Livre') : fica(o, linha, st, 'nao_enviado', 'nada foi enviado: ' + String((e && e.message) || e).slice(0, 160)))).finally(() => { st.rodando = false; _mudando.delete(pasta); });
  return { ok: true, envio };
}
const agoraDe = (o) => (o.agora == null ? Date.now() : o.agora);
/* como terminou, na memória e no diário. O diário aqui é a melhor tentativa: o "enviando" já está lá quando algo foi mandado */
function fica(o, linha, st, resultado, motivo, mais) { st.resultado = resultado; st.motivo = motivo || null; try { PE.anotar(o.CACHE_DIR, agoraDe(o), Object.assign({}, linha, { resultado, motivo: st.motivo }, mais), PASTA); } catch (e) { console.error('[preço no ML] não anotei como terminou:', e && e.message); } }
async function mudar(o, p, linha, st) {
  const preco = st.preco, espera = o.dorme || ((ms) => new Promise((y) => setTimeout(y, ms)));
  const fim = (resultado, motivo, mais) => fica(o, linha, st, resultado, motivo, mais);
  const C = await conferir(o, p, preco, !!linha.volta), lucro = C.conta && C.conta.ok ? 'lucro de ' + R(C.conta.sobra) + ' (' + P(C.conta.sobra_pct) + ')' : null, junto = (t) => [[t, lucro].filter(Boolean).join(', com ')].concat(C.avisos).filter(Boolean).join('. ');
  /* como o frete grátis estava ANTES da mudança: quem volta pra baixo dos R$ 79 volta como era. Com o preço já lá (a tentativa de antes entrou e ninguém viu), quem sabe é a leitura feita no preço antigo (Codex #2255, 2×) */
  if (!linha.volta) { const a = (ANUNCIOS.estado(o.CACHE_DIR).foto || { anuncios: [] }).anuncios.find((y) => y.id === p.anuncio), era = !C.ja && !C.so_frete ? C.rapido : a && a.preco === p.de ? a.frete_gratis : null; if (typeof era === 'boolean') linha.rapido_era = era; }
  if (C.ja) return fim('confirmado', junto('já estava nesse preço'));
  if (C.impede.length) return fim('nao_enviado', C.impede.join('; '));
  const token = await PE.pegarToken(o); if (!token) return fim('nao_enviado', 'o Mercado Livre não liberou o acesso agora');
  /* anota ANTES; se não conseguiu, lança daqui e nada vai */
  PE.anotar(o.CACHE_DIR, agoraDe(o), Object.assign({}, linha, { resultado: 'enviando', motivo: null, sobra: C.conta && C.conta.ok ? C.conta.sobra : null }), PASTA); st.resultado = 'enviando';
  if (C.so_frete) return desligaFrete(o, p, preco, C.frete, token, espera, fim, junto);
  const r = await escrevePreco(o, token, p.anuncio, preco), foi = r.status >= 200 && r.status < 300;
  if (r.status >= 400 && r.status < 500 && ![408, 429].includes(r.status)) return fim('recusado', recusa(r), { ml: PE.recusaDoML(r) });
  /* como ficou de verdade: o "aceito" do ML pode vir com o preço ignorado, e o sem resposta pode ter entrado */
  let x = null, entrouSem = false; for (const ms of ESPERAS) {
    await espera(ms); try { x = await lerAnuncio(PM.perguntador(o).pedir, p.anuncio); } catch (e) { continue; } if (x.price !== preco) continue;
    if (!C.frete || semGratis(x)) return fim('confirmado', junto(C.frete ? 'frete grátis rápido desligado' : '')); if (freteGratis(x)) return desligaFrete(o, p, preco, x.shipping, token, espera, fim, junto); entrouSem = true;
  }
  if (entrouSem) return fim('falta_frete', FALTA_FRETE('o Mercado Livre não disse como ele está'));
  return fim('nao_confirmado', (foi ? 'o Mercado Livre aceitou, mas ' : 'o Mercado Livre ' + (r.status == null ? 'não respondeu' : 'respondeu ' + r.status) + ', e ') + (x ? 'lá ele ainda aparece a ' + R(x.price) : 'não deu pra conferir') + ': confira no Mercado Livre');
}
const FALTA_FRETE = (t) => 'o preço mudou, mas o frete grátis rápido não saiu, e com ele o frete é o cheio: ' + t + '. Clique de novo ou desligue no Mercado Livre';
/* o preço já está lá; falta o frete grátis rápido. O que não deu certo aqui não desfaz o preço sozinho: a tela diz, e ele escolhe entre tentar de novo e voltar */
async function desligaFrete(o, p, preco, s, token, espera, fim, junto) {
  const falta = (t) => fim('falta_frete', FALTA_FRETE(t));
  const r = await escreveFrete(o, token, p.anuncio, s); if (r.status >= 400 && r.status < 500 && ![408, 429].includes(r.status)) return falta(PE.recusaDoML(r));
  let leu = null; for (const ms of ESPERAS) { await espera(ms); let x; try { x = await lerAnuncio(PM.perguntador(o).pedir, p.anuncio); } catch (e) { continue; } leu = x; if (x.price === preco && semGratis(x)) return fim('confirmado', junto('frete grátis rápido desligado')); }
  /* o preço já não é o que foi: alguém mudou lá no meio, e aí não é "feito" nem "falta o frete" (Codex #2255) */
  if (leu && leu.price !== preco) return fim('nao_confirmado', 'o preço entrou, mas agora lá ele aparece a ' + R(leu.price) + ': confira no Mercado Livre');
  return falta(leu ? 'o Mercado Livre ' + (r.status >= 200 && r.status < 300 ? 'aceitou e não desligou' : r.status == null ? 'não respondeu' : 'respondeu ' + r.status) : 'não deu pra conferir');
}
function andamento(envio) { const s = _envios.get(String(envio || '')); return s ? { rodando: s.rodando, chave: s.chave, preco: s.preco, resultado: s.resultado, motivo: s.motivo } : null; }

module.exports = { autorizada, naTela, mudados, comecar, comecarDoQuadro, comecarVolta, ultimaMudanca, desceDosRapidos, MUDANCA_MAX, andamento, historico, AUTORIZADAS, PASTA, _fim: (e) => (_envios.get(e) || {}).fim };
