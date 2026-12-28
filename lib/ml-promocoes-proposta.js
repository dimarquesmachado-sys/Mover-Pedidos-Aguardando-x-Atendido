'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-promocoes-proposta.js — ENTRAR NA PROMOÇÃO (E SAIR DELA) DIRETO DA PROPOSTA (28/12/2026; comando C4 de docs/NORTE-INDICADORES-ML.md).

   O dono concordou com "Entrar na promoção Anittaço" no CM6, leu "Só anotado: no Mercado Livre nada mudou" e perguntou: "Pq nessa o mlivre nada mudou?" — e, em seguida: "Indicar se é pq a
   promoção começa em outro dia, mais pra frente quem sabe, e até dizer quando termina." O botão que escreve só existia nas propostas de preço; na promoção ele tinha que procurar o anúncio na aba Promoções.

   Aqui não há trilho novo: a conferência, o número da revisão, o diário e a leitura do fim são os de lib/ml-promocoes-envio e lib/ml-promocoes-margem. Esta peça só diz o que o botão da proposta faz,
   confere que a proposta é a que está guardada (preço, anúncio e promoção nunca vêm da tela) e junta os dois passos num clique.

   O ANÚNCIO NOVO PODE ENTRAR ABAIXO DA MÍNIMA (`abaixo_ok`): é a tática que ele pediu em 27/12 ("Acho legal ativar promocao sempre q um anúncio novo ta no ar", "Queremos forçar a venda agora pro
   anúncio ranquear"), a proposta diz isso com todas as letras, e sem isso a conferência recusava o que a própria proposta mandava fazer. Prejuízo, na Coleta/Full ou no Flex (`flex_barra`), barra TODA proposta:
   na aba Promoções o do Flex é um aviso que ele lê antes de clicar; aqui ninguém leria, e o custo pode ter mudado desde a proposta (Codex #2280).
   QUEM SOBE O PREÇO E ESTÁ EM PROMOÇÃO (28/12): "se 1 anúncio tá participando de alguma promoção campanha, e eu tento subir o preço dele, acaba não me deixando". A proposta traz em quais ele está (`sai_de`),
   e o botão de mudar só existe depois da saída. Com a entrada só marcada, o preço de hoje não muda ao sair: a tela sai e muda em seguida, no mesmo clique (`depois_muda`). Na que já está valendo, ao sair o
   preço volta pro cheio, e o preço da proposta foi pensado sem ele: o botão só sai, e pede a leitura nova.
   A oferta relâmpago pede quantas unidades reservar: nela o botão leva pra promoção, onde se escreve a quantidade.
   ═════════════════════════════════════════════════════════════════════ */
const path = require('path'), crypto = require('crypto');
const PE = require('./ml-promocoes-envio'), PM = require('./ml-promocoes-margem');

const R = (v) => 'R$\u00a0' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), P = (v) => String(Math.round(v * 10) / 10).replace('.', ',') + '%', br = (d) => d.slice(8) + '/' + d.slice(5, 7);
const diaSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), agoraDe = (o) => (o.agora == null ? Date.now() : o.agora);
const diaDe = (t) => (typeof t === 'string' && Number.isFinite(Date.parse(t)) ? diaSP(Date.parse(t)) : null);
/** Quando a promoção vale, em português. p: a promoção como o ML manda { status, start_date, finish_date } → { de (só se ainda não começou), ate, por_vir, diz } */
function quando(p, hoje) {
  const de = diaDe(p && p.start_date), ate = diaDe(p && p.finish_date), por_vir = de ? de > hoje : !!p && p.status === 'pending';
  const diz = por_vir ? (de ? 'A promoção começa em ' + br(de) + (ate ? ' e acaba em ' + br(ate) : '') : 'A promoção ainda não começou' + (ate ? '; acaba em ' + br(ate) : '')) + '.' : ate ? 'A promoção já está valendo e acaba em ' + br(ate) + '.' : '';
  return { de: por_vir ? de : null, ate, por_vir, diz };
}

const _envios = new Map(), _indo = new Set();
const ENTRAR = 'entrar', SAIR = 'sair', LA_DENTRO = ['started', 'pending'], deles = (p) => p.tipo === 'entrar_promo' || p.tipo === 'sair_promo';
/* um anúncio numa promoção: a última tentativa daqui (u) e a última que deu certo (c), se a leitura não é mais nova que elas; e o que a leitura mostra (y) */
function comoFicou(h, foto, q, anuncio) {
  const lido = Date.parse(q.lido_em || foto.lido_em), l = h.filter((x) => x.promo === q.id && x.anuncio === anuncio && !(Date.parse(x.em) <= lido)), linhas = (q.anuncios || []).filter((x) => x && x.id === anuncio);
  return { lido, u: l[0] || null, c: l.find((x) => x.resultado === 'confirmado') || null, y: linhas.find((x) => LA_DENTRO.includes(x.status)) || linhas[0] || null };
}
/* a de mudar o preço, com o anúncio em promoção: `mudar` só fica se ele já saiu de todas; senão o botão é o de sair, e `depois_muda` diz o preço que vai em seguida */
function antesDoPreco(p, o, h, foto) {
  const preco = p.mudar; p.mudar = null; if (!h || !foto) return;   /* não se sabe se ainda está: não há botão */
  const l = p.sai_de.map((s) => { const q = foto.promocoes.find((x) => x && x.id === s.promo), e = q ? comoFicou(h, foto, q, p.anuncio) : { u: null, c: null, y: null }; return Object.assign({ s, dentro: e.c ? e.c.acao === ENTRAR : !!e.y && LA_DENTRO.includes(e.y.status) }, e); });
  const u = l.map((x) => x.u).filter((x) => x && x.acao === SAIR).sort((a, b) => (a.em < b.em ? 1 : -1))[0], ficam = l.filter((x) => x.dentro).map((x) => x.s), so_marcada = p.sai_de.every((s) => s.vai);
  if (u && !(p.mudanca && p.mudanca.em >= u.em)) p.mudanca = { em: u.em, preco: null, resultado: u.resultado === 'confirmado' ? 'saiu' : u.resultado, motivo: u.resultado === 'confirmado' ? (so_marcada ? null : LER_DE_NOVO) : u.motivo || null };
  if (!ficam.length) { if (so_marcada) p.mudar = preco; return; }
  if (!ficam.every((s) => s.da) || !PE.autorizada(o.empresa)) return;
  p.promo_fazer = { acao: SAIR, preco: null, promo: ficam[0].promo }; p.depois_muda = so_marcada ? preco : null; if (!so_marcada) p.desliga_rapido = false;
}
const LER_DE_NOVO = 'o preço voltou pro cheio: clique em Ler agora, na aba Margem, e depois em Simular agora';

/** Põe em cada proposta de promoção: `promo_fazer` ({ acao, preco } do botão, ou null), `promo_desfazer` (dá pra sair do que ele entrou por aqui), `promo_abrir` (se faz na aba Promoções) e `mudanca` (como ficou).
    O diário vale até a próxima leitura daquela promoção, que é quem diz o estado de verdade. Diário ilegível = não se sabe, e o botão não aparece */
function naTela(propostas, o) {
  const minhas = propostas.filter(deles), sobe = propostas.filter((p) => p.mudar && Array.isArray(p.sai_de) && p.sai_de.length); if (!minhas.length && !sobe.length) return;
  let h = null; try { h = PE.historico(o.CACHE_DIR); } catch (e) { h = null; }
  const foto = PM.ultimaFoto(o.CACHE_DIR), hoje = diaSP(agoraDe(o));
  for (const p of sobe) antesDoPreco(p, o, h, foto);
  for (const p of minhas) {
    Object.assign(p, { promo_fazer: null, promo_desfazer: false, promo_abrir: false }); const q = foto && foto.promocoes.find((x) => x && x.id === p.promo); if (!q || !h) continue;
    const { lido, u, c, y } = comoFicou(h, foto, q, p.anuncio), quer = p.tipo === 'entrar_promo' ? ENTRAR : SAIR, w = quando(q, hoje);
    /* o que ele fez por aqui depois da leitura; senão, o que a leitura mostra (Codex #2280: reler a promoção sumia com o "Sair") */
    const dentro = c ? c.acao === ENTRAR : y ? LA_DENTRO.includes(y.status) : quer === SAIR;
    if (u) p.mudanca = { em: u.em, preco: u.para || null, resultado: u.resultado !== 'confirmado' ? u.resultado : u.acao === ENTRAR ? 'entrou' : 'saiu', motivo: u.resultado === 'confirmado' && u.acao === ENTRAR ? comoEntrou(u, w) : u.motivo || null };
    else if (y && dentro === (quer === ENTRAR)) p.mudanca = { em: new Date(lido).toISOString(), preco: y.price > 0 ? y.price : null, resultado: dentro ? 'entrou' : 'saiu', motivo: dentro ? comoEntrou({ ficou: y.status, para: y.price }, w) : null };
    if (!PE.autorizada(o.empresa)) continue;
    const vai = PE.TIPOS.includes(q.type), unidades = PM.COM_UNIDADES.includes(q.type);
    if (dentro) { if (quer === ENTRAR) p.promo_desfazer = vai; else if (vai && p.resposta !== 'nao') p.promo_fazer = { acao: SAIR, preco: null }; continue; }
    if (quer === SAIR || p.resposta === 'nao' || (c && c.ficou !== 'candidate')) continue;   /* saiu e o ML não convidou de novo: não há o que clicar */
    if (!vai || unidades) { p.promo_abrir = true; continue; }
    const preco = p.resposta === 'outro' ? (PM.PRECO_LIVRE.includes(q.type) && p.sugestao ? p.sugestao.preco : null) : p.para; if (preco > 0) p.promo_fazer = { acao: ENTRAR, preco };
  }
}
/* "vai entrar em 05/01, quando a promoção começar, a R$ 415,06, com lucro de R$ 43,45 (10,5%)" */
const comoEntrou = (u, w) => (u.ficou === 'pending' || w.por_vir ? 'vai entrar ' + (w.de ? 'em ' + br(w.de) + ', ' : '') + 'quando a promoção começar' : 'está na promoção') + (u.para > 0 ? ', a ' + R(u.para) + (typeof u.sobra === 'number' ? ', com lucro de ' + R(u.sobra) + ' (' + P(u.sobra / u.para * 100) + ')' : '') : '') + (w.ate ? '. Acaba em ' + br(w.ate) : '');

/** O clique. o: { empresa, CACHE_DIR, readJson, chave, de, acao, preco (o do botão; na saída, null), quem, garantirTokenML, fetch, dorme?, pausaMs?, agora? } → { ok: true, envio } | { ok: false, status, erro } */
function comecar(o) {
  const nao = (status, erro) => ({ ok: false, status, erro }), pasta = path.resolve(o.CACHE_DIR), V = require('./vendedor-simulacao'); if (!PE.autorizada(o.empresa)) return nao(403, 'o envio está desligado ou não está liberado pra esta empresa');
  if (_indo.has(pasta)) return nao(409, 'já tem uma mudança em andamento: espere ela acabar');
  const p = V.paraTela(o).propostas.find((x) => x.chave === o.chave && x.de === o.de), f = p && p.promo_fazer, faz = !!f && f.acao === o.acao && f.preco === (o.preco == null ? null : o.preco); if (!faz && !(p && p.promo_desfazer && o.acao === SAIR)) return nao(409, 'esta proposta mudou: atualize a página');
  if (faz && !p.resposta) try { V.responder(Object.assign({}, o, { para: p.para, resposta: 'sim' })); } catch (e) { return nao(e.status || 500, e.status ? e.message : 'não consegui guardar a sua resposta: nada foi enviado'); }
  const envio = crypto.randomBytes(12).toString('hex'), st = { rodando: true, chave: p.chave, promo: (faz && f.promo) || p.promo, preco: faz ? f.preco : null, resultado: 'conferindo', motivo: null };
  for (const k of _envios.keys()) if (_envios.size > 50 && !_envios.get(k).rodando) _envios.delete(k);
  _indo.add(pasta); _envios.set(envio, st);
  st.fim = mandar(o, p, st, envio).catch((e) => { st.resultado = st.foi ? 'nao_confirmado' : 'nao_enviado'; st.motivo = st.foi ? 'parou no meio: confira no Mercado Livre' : 'nada foi enviado: ' + String((e && e.message) || e).slice(0, 160); }).finally(() => { st.rodando = false; _indo.delete(pasta); });
  return { ok: true, envio };
}
async function mandar(o, p, st, envio) {
  const sair = o.acao === SAIR, base = { empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, promo: st.promo, garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs, agora: o.agora, env: o.env };
  const novo = !!p.perfil && p.perfil.id === 'novo', r = await (sair ? PM.revisarSaida(Object.assign({ itens: [p.anuncio] }, base)) : PM.revisar(Object.assign({ itens: [Object.assign({ anuncio: p.anuncio, preco: st.preco, flex_barra: true }, novo ? { abaixo_ok: true } : {})] }, base)));
  const x = r.itens[0], la = LA_DENTRO.includes(x.esta);
  /* fica no mesmo diário da aba Promoções. `ja`: nada foi mandado, então não conta como o 1º envio que deu certo */
  const fim = (resultado, motivo, mais) => { st.resultado = resultado; st.motivo = motivo; try { PE.anotar(o.CACHE_DIR, agoraDe(o), Object.assign({ envio, acao: o.acao, promo: r.promocao.id, promo_tipo: r.promocao.tipo, promo_nome: r.promocao.nome, anuncio: p.anuncio, titulo: p.titulo, de: x.preco_hoje, para: x.preco, sobra: x.conta && x.conta.ok ? x.conta.sobra : null, quem: o.quem || null, resultado, motivo }, mais)); } catch (e) { console.error('[promoção da proposta] não anotei:', e && e.message); } };
  if (sair && !la) return fim('confirmado', 'já estava fora da promoção', { ja: true, ficou: x.esta });
  if (!sair && la && Math.abs(x.preco_la - st.preco) < 0.01) return fim('confirmado', 'já estava na promoção', { ja: true, ficou: x.esta });
  if (x.impede.length) return fim('nao_enviado', x.impede.join('; '));
  const g = PE.guardar({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, acao: o.acao, r, agora: o.agora }); if (!g.pode) return fim('nao_enviado', g.motivo);
  const c = PE.comecar(Object.assign({ revisao: g.revisao, quem: o.quem }, base)); if (!c.ok) return fim('nao_enviado', c.erro);
  st.foi = true; st.resultado = 'enviando'; await PE._fim(c.envio);   /* daqui em diante o diário é o de lá */
  const s = PE.andamento(c.envio).itens[0]; st.resultado = s.resultado; st.motivo = s.motivo; if (s.preco) st.preco = sair ? null : s.preco;
}
function andamento(envio) { const s = _envios.get(String(envio || '')); return s ? { rodando: s.rodando, chave: s.chave, preco: s.preco, resultado: s.resultado, motivo: s.motivo } : null; }

module.exports = { quando, naTela, comecar, andamento, _fim: (e) => (_envios.get(e) || {}).fim };
