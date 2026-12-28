'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-preco-envio.js — MUDAR O PREÇO DE UM ANÚNCIO DO MERCADO LIVRE, NO CLIQUE DO DONO (27/12/2026; comando C5 de docs/NORTE-INDICADORES-ML.md).

   O dono, na aba Propostas: "e dúvida, se eu concordo, isso já reflet no MLivre?" e "ja confirmei vários. Ja vai refletir?". À pergunta "posso construir o botão "Mudar no
   Mercado Livre", que altera o preço do anúncio na AMBTotal só quando você clicar?", em 27/12: "Sim". É isso e só isso: um anúncio por clique, só na AMBTotal, nada sozinho.

   O TRILHO (o de lib/ml-promocoes-envio, com um clique só, como ele pediu lá: "Só um botão mesmo … sem confirmações extras"):
     1. O preço NÃO vem da tela: é o da proposta em que ele clicou em Concordo, ou o que ele escreveu em Sugerir. A tela manda qual proposta e o preço que o botão mostrava;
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
   De R$ 79 pra cima o frete grátis rápido é obrigatório; quem desce de R$ 79 tem que desligá-lo no anúncio, senão paga o frete cheio. Isso é lá no ML: a descida não tem botão, e a tela diz onde se faz (`mudar_la`).
   `ML_PRECO_ENVIO=desligada` no Render desliga na hora, sem deploy.
   ═════════════════════════════════════════════════════════════════════ */
const path = require('path'), crypto = require('crypto');
const PE = require('./ml-promocoes-envio'), PM = require('./ml-promocoes-margem'), ANUNCIOS = require('./ml-anuncios-leitura'), EMPRESAS = require('./empresas'), { comPrazo } = require('./checkout/com-prazo');

const AUTORIZADAS = ['ambtotal'];                 /* empresa nova só com o sim do dono, escrito no norte */
const PASTA = path.join('agentes-preco', 'preco-envio'), API = 'https://api.mercadolibre.com/items/', ITEM = /^MLB\d{5,15}$/, PRAZO_MS = 25000, ESPERAS = [1500, 4000, 10000, 20000];
const RAPIDO = 79, MUDANCA_MAX = 0.5, FOLGA = 0.05;   /* a mudança maior que a metade do preço é quase sempre erro de digitação (2799 no lugar de 279,90) */
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null), R = (v) => (v < 0 ? '-' : '') + 'R$ ' + Math.abs(v).toFixed(2).replace('.', ','), P = (v) => v.toFixed(1).replace('.', ',') + '%';
function autorizada(empresa) { const c = empresa ? EMPRESAS.canonico(String(empresa)) : null; return !!c && AUTORIZADAS.includes(c) && process.env.ML_PRECO_ENVIO !== 'desligada'; }

const _envios = new Map();     /* número → { rodando, chave, preco, resultado, motivo, fim } */
const _mudando = new Set();    /* pasta */
/** Cada mudança, da mais nova pra mais velha: { em, envio, chave, anuncio, titulo, de, para, sobra, quem, resultado, motivo } */
const historico = (CACHE_DIR) => PE.lerDiario(CACHE_DIR, PASTA, (e) => (_envios.get(e) || {}).rodando);

/* o preço que o dono aceitou nesta proposta. A proposta de antes do perfil do anúncio (27/12: "Aumentar preco em anuncio q ng vê é meio ruim") não vale: tem que simular de novo */
const aceito = (p) => (/^(subir|baixar)_preco$/.test(p.tipo) && 'perfil' in p ? num(p.resposta === 'sim' ? p.para : p.resposta === 'outro' && p.sugestao ? p.sugestao.preco : null) : null);
const desceDosRapidos = (de, para) => de >= RAPIDO && para < RAPIDO;
/** Põe em cada proposta: `mudar` (o preço do botão, ou null), `mudar_la` (este só se muda no Mercado Livre, junto com o frete grátis rápido) e `mudanca` (a última tentativa neste mesmo preço). Diário ilegível = não se sabe, e o botão não aparece.
    A leitura dos anúncios mais nova que a tentativa é quem diz: achou o preço novo, a mudança continua valendo; achou outro (alguém voltou o preço), não vale mais (Codex #2192). */
function naTela(propostas, o) {
  if (!propostas.length) return; const foto = ANUNCIOS.estado(o.CACHE_DIR).foto || { anuncios: [] }, lido = Date.parse(foto.lido_em), la = new Map(foto.anuncios.map((a) => [a.id, a.preco])); let h = null; try { h = historico(o.CACHE_DIR).filter((x) => !(Date.parse(x.em) <= lido) || la.get(x.anuncio) === x.para); } catch (e) { h = null; }
  for (const p of propostas) {
    const preco = aceito(p), u = (h && preco && h.find((x) => x.chave === p.chave && x.de === p.de && x.para === preco)) || null;
    p.mudanca = u ? { em: u.em, preco: u.para, resultado: u.resultado, motivo: u.motivo || null } : null;
    p.mudar = h && preco && preco !== p.de && autorizada(o.empresa) && !(u && u.resultado === 'confirmado') ? preco : null;
    p.mudar_la = !!p.mudar && desceDosRapidos(p.de, p.mudar); if (p.mudar_la) p.mudar = null;   /* sem botão que só serve pra recusar: a tela diz onde se faz */
  }
}

/* o anúncio como está AGORA */
async function lerAnuncio(pedir, id) { const x = await pedir('/items/' + id + '?attributes=id,status,price,original_price,listing_type_id,variations,tags'); if (x.id !== id || !num(x.price)) throw new Error('o Mercado Livre não disse o preço deste anúncio'); return x; }
/* sem promoção nenhuma, o ML manda a lista vazia ou 404 */
async function promocoesDe(pedir, id) { let l; try { l = await pedir('/seller-promotions/items/' + id + '?app_version=v2'); } catch (e) { if (/respondeu 404$/.test(e.message)) return []; throw e; } if (!Array.isArray(l)) throw new Error('o Mercado Livre não disse se este anúncio está em promoção'); return l.filter((x) => x && ['started', 'pending'].includes(x.status)); }
/* 27/12, o dono: "se vc coloca só que pode dar prejuízo de até R$1,17 não fica legal, pq a gente tá acostumado a esperar 2 valores, o menor e o maior": a mesma frase da proposta */
const flexDe = (conta) => [conta && conta.ok ? require('./vendedor-simulacao').doFlex(conta).trim().replace(/\.$/, '') : ''].filter(Boolean);
/** Confere ao vivo. → { ja (já está no preço), impede: [], avisos: [], conta } */
async function conferir(o, p, preco) {
  const B = PM.preparar(o), { pedir } = PM.perguntador(o), a = B.porId.get(p.anuncio), impede = [], avisos = [], x = await lerAnuncio(pedir, p.anuncio), promos = await promocoesDe(pedir, p.anuncio);
  const emPromo = promos.length || num(x.original_price) > x.price;
  if (x.price === preco && !emPromo) { const conta = B.conta(p.anuncio, preco); return { ja: true, impede, avisos: flexDe(conta), conta }; }
  if (x.status !== 'active') impede.push('o anúncio não está ativo no Mercado Livre');
  if (emPromo) impede.push('ele está em promoção' + (promos[0] && promos[0].name ? ' (' + promos[0].name + ')' : '') + ': tire da promoção primeiro, na aba Promoções');
  else if (x.price !== p.de) impede.push('o preço dele já é outro no Mercado Livre: ' + R(x.price) + ', e a proposta era de ' + R(p.de) + '. Clique em Ler agora, na aba Margem');
  if (Array.isArray(x.variations) && x.variations.length) impede.push('ele tem variações: mude pelo Mercado Livre');
  if (Array.isArray(x.tags) && x.tags.includes('dynamic_standard_price')) impede.push('o preço dele está no automático do Mercado Livre: desligue a automação lá primeiro');
  if (a && x.listing_type_id !== a.tipo) impede.push('o tipo do anúncio mudou: clique em Ler agora, na aba Margem');
  if (Math.abs(preco - p.de) > p.de * MUDANCA_MAX) impede.push('de ' + R(p.de) + ' pra ' + R(preco) + ' é mudança grande demais: confira o número ou mude pelo Mercado Livre');
  if (!B.foto || !((o.agora == null ? Date.now() : o.agora) - Date.parse(B.foto.lido_em) <= PM.VELHA_MS)) impede.push('a leitura dos anúncios é antiga: clique em Ler agora, na aba Margem');
  if (B.piso_pct == null) impede.push('falta você preencher a margem mínima, na aba Margem');
  if (impede.length) return { ja: false, impede, avisos, conta: null };
  /* a tarifa exata, perguntada agora; na comparação com hoje, a dos dois preços (Codex #2192) */
  const vivas = {}, contaEm = async (v) => { if (a) await PM.tarifasVivas(B, a, v, pedir, vivas); return B.conta(p.anuncio, v, vivas); }, conta = await contaEm(preco), hoje = conta.ok && conta.situacao === 'abaixo' ? await contaEm(p.de) : null;
  if (!conta.ok) impede.push('sem conta: falta ' + conta.falta.join(', '));
  else {
    const visto = p.resposta === 'outro' && p.sugestao && typeof p.sugestao.sobra === 'number' ? p.sugestao.sobra : null;
    if (conta.situacao === 'prejuizo') impede.push('a ' + R(preco) + ' dá prejuízo de ' + R(-conta.sobra));
    else if (conta.situacao === 'abaixo' && !(hoje.ok && conta.sobra > hoje.sobra)) impede.push('a ' + R(preco) + ' o lucro é de ' + R(conta.sobra) + ' (' + P(conta.sobra_pct) + '), abaixo da sua margem mínima');
    else if (visto != null && conta.sobra < visto - FOLGA) impede.push('agora sobra menos do que você viu: ' + R(conta.sobra) + ', e não ' + R(visto) + '. Refaça a sugestão');
    avisos.push(...flexDe(conta));
  }
  return { ja: false, impede, avisos, conta };
}

/* a chamada que escreve: só este caminho, só o preço, uma vez, com prazo. Nunca falha: → { status | null, corpo } */
async function escreve(o, token, id, preco) {
  if (!ITEM.test(id) || !num(preco) || Math.round(preco * 100) / 100 !== preco) return { status: 400, corpo: { message: 'fora do formato' } };
  try {
    return await comPrazo(o.prazoMs || PRAZO_MS, async (sinal) => {
      const r = await o.fetch(API + id, { method: 'PUT', signal: sinal, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ price: preco }) });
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
  const envio = crypto.randomBytes(12).toString('hex'), st = { rodando: true, chave: p.chave, preco: p.mudar, resultado: 'conferindo', motivo: null };
  for (const k of _envios.keys()) if (_envios.size > 50 && !_envios.get(k).rodando) _envios.delete(k);
  _mudando.add(pasta); _envios.set(envio, st);
  const linha = { envio, chave: p.chave, anuncio: p.anuncio, titulo: p.titulo, de: p.de, para: p.mudar, quem: o.quem || null };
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
  const C = await conferir(o, p, preco), lucro = C.conta && C.conta.ok ? 'lucro de ' + R(C.conta.sobra) + ' (' + P(C.conta.sobra_pct) + ')' : null, junto = (t) => [[t, lucro].filter(Boolean).join(', com ')].concat(C.avisos).filter(Boolean).join('. ');
  if (C.ja) return fim('confirmado', junto('já estava nesse preço'));
  if (C.impede.length) return fim('nao_enviado', C.impede.join('; '));
  const token = await PE.pegarToken(o); if (!token) return fim('nao_enviado', 'o Mercado Livre não liberou o acesso agora');
  /* anota ANTES; se não conseguiu, lança daqui e nada vai */
  PE.anotar(o.CACHE_DIR, agoraDe(o), Object.assign({}, linha, { resultado: 'enviando', motivo: null, sobra: C.conta.sobra }), PASTA); st.resultado = 'enviando';
  const r = await escreve(o, token, p.anuncio, preco), foi = r.status >= 200 && r.status < 300;
  if (r.status >= 400 && r.status < 500 && ![408, 429].includes(r.status)) return fim('recusado', recusa(r), { ml: PE.recusaDoML(r) });
  /* como ficou de verdade: o "aceito" do ML pode vir com o preço ignorado, e o sem resposta pode ter entrado */
  let x = null; for (const ms of ESPERAS) { await espera(ms); try { x = await lerAnuncio(PM.perguntador(o).pedir, p.anuncio); } catch (e) { continue; } if (x.price === preco) return fim('confirmado', junto()); }
  return fim('nao_confirmado', (foi ? 'o Mercado Livre aceitou, mas ' : 'o Mercado Livre ' + (r.status == null ? 'não respondeu' : 'respondeu ' + r.status) + ', e ') + (x ? 'lá ele ainda aparece a ' + R(x.price) : 'não deu pra conferir') + ': confira no Mercado Livre');
}
function andamento(envio) { const s = _envios.get(String(envio || '')); return s ? { rodando: s.rodando, chave: s.chave, preco: s.preco, resultado: s.resultado, motivo: s.motivo } : null; }

module.exports = { autorizada, naTela, comecar, andamento, historico, AUTORIZADAS, PASTA, _fim: (e) => (_envios.get(e) || {}).fim };
