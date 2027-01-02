'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-atacado-envio.js — PREENCHER O PREÇO DE ATACADO MÍNIMO DE UM ANÚNCIO DO MERCADO LIVRE, NO CLIQUE DO DONO (27/12/2026; comando C6 de docs/NORTE-INDICADORES-ML.md).

   O dono, em 27/12: "O ideal seria todos anúncios terem o atacado recomendado preenchido" e "Faz enbtão o mínimo q o MLivre pede. Pq isso ajuda na relevância do anúncio. Se for prejuízo algo assim,
   deixa um alerta ao lado." É isso: o menor desconto que o ML aceita, um anúncio por clique, só na AMBTotal, nada sozinho. O PREJUÍZO NÃO TRAVA: a tela avisa ao lado do botão, e quem decide é ele.

   28/12, A REGRA MUDOU (lib/ml-atacado-regra): "se eu tomar prejuízo nao quero nao … deixar o atacado só onde compensa e acima de X margem … exclui a opção de atacado em 5 pecas p exemplo se ela der prejuízo".
   O botão manda o PLANO do anúncio: as quantidades recomendadas que pagam a mínima do atacado (`minimo`), as que ele já tem e pagam (`fica`), ou nada (`tira`: o anúncio fica sem atacado).

   O TRILHO (o de lib/ml-preco-envio):
     1. A tela manda qual anúncio e o plano que mostrava. Se não é o que a regra dá agora, com a leitura guardada, não vai.
     2. Confere AO VIVO: ativo e no mesmo preço da leitura. No `minimo`, o recomendado é perguntado de novo: se o ML agora pede desconto MAIOR, não vai. E o atacado que está lá (ou a falta dele) tem que ser o da leitura:
        o que mudou por fora ele não viu.
     3. Lê a tabela de hoje (e a versão dela) e guarda no diário como era. Sem conseguir anotar, não envia. Envia UMA vez.
     4. Lê de novo e diz como ficou DE VERDADE.

   O QUE A DOCUMENTAÇÃO DO ML DIZ (developers.mercadolivre.com.br/pt_br/pxq-porcentaje-b2b, lida pela busca em 27/12: a página não abre daqui):
     · POST /items/{id}/prices/price-per-quantity { price_per_quantity: [{ type: 'discount_percentage', percentage, conditions: { context_restrictions, min_purchase_unit, eligible: true } }] }, com o cabeçalho x-version
       = o `version` do GET /items/{id}/prices. A lista SUBSTITUI a tabela: a faixa que não vai é apagada.
     · o anúncio que tem o atacado antigo, em valor fixo, recusa a porcentagem com 400; ?remove-absolute-pxq=true troca um pelo outro de uma vez.
     · `eligible` "debe enviarse con el valor true": sem ele, 400 "Condition eligible must be true" (01/01/2027: os primeiros "Trocar" do dono foram todos recusados por isso; o "Tirar", sem faixa nenhuma, passava).
     · até 5 faixas, o desconto cresce com a quantidade, e cada um tem que ser maior ou igual ao recomendado.
     · a lista vazia tira o atacado inteiro ("Para eliminar todos los rangos … envía el array price_per_quantity vacío", na versão argentina da mesma página, lida pela busca em 28/12).
     · se o ML recusar a lista vazia num anúncio que ainda tem o valor fixo antigo, a saída é a do cadastro antigo: POST /items/{id}/prices/standard/quantity { prices: [{ id }] } só com os preços que ficam — o que
       não vai é apagado. Só nesse caso, só depois de uma recusa (nada mudou), e no fim confere que o preço normal continua lá.
     · o desconto é porcentagem: muda o preço do anúncio (ou entra promoção), o atacado acompanha.
   O desconto por quantidade aberto a todo comprador (B2C) mora na mesma lista: anúncio que tem um não vai por aqui, senão seria apagado.
   DA PROPOSTA (28/12): sobre os 25 anúncios com atacado no prejuízo ele escreveu "Mas fik no prejuízo nao da nao". O Vendedor Piloto passa a propor a troca (e o preenchimento de quem está sem), com o botão na linha
   e no "Mudar vários", que ele já usa no preço: `naProposta` e `comecarDaProposta`. O caminho é o mesmo `comecar`, um por vez, só no clique dele.
   VOLTAR ATRÁS (02/01/2027): "será q não tem como sair e entrar de novo nos novos preços de atacado, e já analisar se valem ou não a pena?". Trocar pra testar só serve se dá pra voltar: `comecarVolta` põe o atacado
   como era antes da última mudança feita por aqui (o `era` do diário), pelo mesmo trilho, só no clique dele. O que era em valor fixo volta em porcentagem, que é o que o ML aceita hoje (pode dar um ou dois centavos a
   mais). O de antes que desse prejuízo não volta: "se eu tomar prejuízo nao quero nao". Se alguém mudou o atacado por fora depois, também não: o de antes já não é o de antes.
   `ML_ATACADO_ENVIO=desligada` no Render desliga na hora, sem deploy.
   ═════════════════════════════════════════════════════════════════════ */
const path = require('path'), crypto = require('crypto');
const PE = require('./ml-promocoes-envio'), REC = require('./ml-atacado-recomendado'), LEITURA = require('./ml-anuncios-leitura'), ATACADO = require('./ml-atacado-leitura'), EMPRESAS = require('./empresas'), REGRA = require('./ml-atacado-regra'), { transporteML } = require('./ads-coleta'), { comPrazo } = require('./checkout/com-prazo');

const AUTORIZADAS = ['ambtotal'];                 /* empresa nova só com o sim do dono, escrito no norte */
const PASTA = path.join('agentes-preco', 'atacado-envio'), API = 'https://api.mercadolibre.com', ITEM = /^MLB\d{5,15}$/, PRAZO_MS = 25000, ESPERAS = [1500, 4000, 10000, 20000], VELHA_MS = 3 * 86400000, MUDADOS_MS = 60 * 86400000, B2B = ['channel_marketplace', 'user_type_business'];
const R = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
function autorizada(empresa) { const c = empresa ? EMPRESAS.canonico(String(empresa)) : null; return !!c && AUTORIZADAS.includes(c) && process.env.ML_ATACADO_ENVIO !== 'desligada'; }
const agoraDe = (o) => (o.agora == null ? Date.now() : o.agora);

const _envios = new Map(), _mudando = new Set();
const historico = (CACHE_DIR) => PE.lerDiario(CACHE_DIR, PASTA, (e) => (_envios.get(e) || {}).rodando);

/** A foto dos anúncios com o que o botão já mudou depois dela: o atacado (e o recomendado delas) do anúncio confirmado passa a ser as faixas que foram, com as tarifas delas. Sem isso ele seguia em "Sem atacado", e a
    tela mostrava preço que não é o de lá (Codex #2236). Não grava: a próxima leitura traz do ML. */
function comFeitos(foto, CACHE_DIR) {
  let h; try { h = historico(CACHE_DIR); } catch (e) { return foto; }
  const f = Object.assign({}, foto, { atacado: Object.assign({}, foto.atacado), recomendado: Object.assign({}, foto.recomendado), tarifas: Object.assign({}, foto.tarifas) }), vistos = new Set(); let mudou = false;
  for (const x of h) {
    if (Date.parse(x.em) <= Date.parse(foto.lido_em) || vistos.has(x.anuncio)) continue; if (x.resultado !== 'confirmado') continue;   /* a tentativa que falhou depois não desfaz a que entrou */
    vistos.add(x.anuncio); const a = foto.anuncios.find((y) => y.id === x.anuncio); if (!a || !Array.isArray(x.faixas)) continue; mudou = true;
    f.atacado[a.id] = x.faixas.map((y) => ({ min: y.min, preco: y.preco, conferido: true })); if ((x.modo || 'minimo') === 'minimo') f.recomendado[a.id] = (f.recomendado[a.id] || x.faixas).map((y) => x.faixas.find((z) => z.min === y.min) || y); Object.assign(f.tarifas, x.tarifas || {});
  }
  return mudou && foto.atacado && foto.recomendado ? f : foto;
}
/* o atacado que está lá é o recomendado? (o preço de cada faixa vem arredondado) */
const noMinimo = (at, rec) => at.length === rec.length && rec.every((f, i) => at[i].min === f.min && at[i].preco != null && Math.abs(at[i].preco - f.preco) < 0.025);
/** Põe em cada linha da aba Margem: `preencher` (o plano do botão em texto, ou null), `preenchido` (a última tentativa depois da leitura) e `no_minimo` (já está no recomendado).
    O botão é o do plano (`plano_atacado`, da regra): o atacado que paga a mínima fica como está. Diário ilegível = não se sabe, e o botão não aparece. */
function naTela(linhas, o) {
  let h = null; try { h = historico(o.CACHE_DIR).filter((x) => !(Date.parse(x.em) <= Date.parse(o.lido_em))); } catch (e) { h = null; }
  for (const x of linhas) {
    if (!x.atacado) continue; const u = (h && h.find((y) => y.anuncio === x.anuncio)) || null; if (x.recomendado && x.recomendado.length) x.no_minimo = noMinimo(x.atacado, x.recomendado);
    x.preenchido = u ? { em: u.em, resultado: u.resultado, motivo: u.motivo || null } : null;
    x.preencher = h && autorizada(o.empresa) ? REGRA.codigo(x.plano_atacado) : null;
  }
}
const lerArq = (a, p) => { try { return JSON.parse(require('fs').readFileSync(a, 'utf8')); } catch (e) { return p; } };
/* as linhas da aba Margem agora: o plano vem daqui, com a leitura, o custo e a mínima deste instante */
const margem = (o) => require('./ml-anuncios-margem').montar({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, readJson: o.readJson || lerArq, agora: agoraDe(o) });
/** Põe em cada proposta de atacado (lib/vendedor-simulacao): `atacado_fazer` (o plano do botão, ou null) e `mudanca` (como ficou). Só o plano que a proposta mostrou, no preço que ela mostrou; o que já foi feito não
    tem botão; o que ele discordou ou sugeriu outra coisa, também não. Diário ilegível = não se sabe, e o botão não aparece */
function naProposta(propostas, o) {
  const minhas = propostas.filter((p) => p.tipo === 'atacado'); if (!minhas.length) return;
  const M = margem(o), feitas = mudados(o, M) || []; let h = null; try { h = historico(o.CACHE_DIR).filter((x) => !(Date.parse(x.em) <= Date.parse(M.lido_em))); } catch (e) { h = null; }
  for (const p of minhas) {
    p.atacado_fazer = null; p.atacado_voltar = null; p.atacado_nao_volta = null; const x = M.linhas.find((y) => y.anuncio === p.anuncio), q = REGRA.lerCodigo(p.plano); if (!x || !x.atacado || !h || !q) continue;
    /* o que entrou por aqui só vale se foi ESTE plano: com a mínima mudada depois, o de antes não é o de agora (Codex #2303) */
    const l = h.filter((y) => y.anuncio === p.anuncio), entrou = l.find((y) => y.resultado === 'confirmado'), deste = (y) => (y.modo || 'minimo') === q.modo && Array.isArray(y.faixas) && y.faixas.length === q.faixas.length && q.faixas.every((f, i) => y.faixas[i].min === f.min && y.faixas[i].pct <= f.pct), feito = entrou && deste(entrou) ? entrou : null, ja = !!feito || (x.preco === p.de && noMinimo(x.atacado, q.faixas.map((f) => ({ min: f.min, preco: p.de * (1 - f.pct / 100) })))), u = feito || (l[0] && l[0].resultado !== 'confirmado' ? l[0] : null);
    if (ja) p.mudanca = { em: u ? u.em : M.lido_em, preco: null, resultado: q.modo === 'tira' ? 'atacado_tirado' : 'atacado', motivo: feito ? feito.motivo || null : null };
    else if (u) p.mudanca = { em: u.em, preco: null, resultado: u.resultado, motivo: u.motivo || null };
    /* voltou como era: dá pra trocar de novo. A volta sem confirmação não pode sumir atrás do "já está no Mercado Livre" */
    const v = feitas.find((y) => y.anuncio === p.anuncio), ult = l[0]; if (ult && ult.modo === 'volta' && (ult.resultado === 'nao_confirmado' || (v && v.envio === ult.envio))) p.mudanca = { em: ult.em, preco: null, resultado: v && v.envio === ult.envio ? 'atacado_voltou' : ult.resultado, motivo: v && v.envio === ult.envio ? v.para : ult.motivo || null };
    p.atacado_voltar = v && v.pode_voltar ? v.envio : null; p.atacado_nao_volta = (v && v.porque) || null;
    if (!ja && ['sim', null].includes(p.resposta) && x.preco === p.de && x.preencher === p.plano) p.atacado_fazer = p.plano;
  }
}

/** O atacado de antes de uma mudança (o `era` do diário), no preço de hoje do anúncio → [{ min, preco, pct }] ([] = não tinha) | null: não se sabe, ou não dá pra mandar de volta */
function eraDe(x, hoje) {
  const e = x && x.era; if (!e || !e.repoe || !Array.isArray(e.pct) || !Array.isArray(e.fixas) || (e.pct.length && e.fixas.length) || !(x.preco > 0) || !(hoje > 0)) return null;
  const l = (e.pct.length ? e.pct.map((f) => ({ min: f.min, pct: f.pct })) : e.fixas.map((f) => ({ min: f.min, pct: f.preco > 0 ? REGRA.emPct(f.preco, x.preco) : null }))).sort((a, b) => a.min - b.min);
  return noFormato(l) ? l.map((f) => ({ min: f.min, preco: Math.round(hoje * (100 - f.pct)) / 100, pct: f.pct })) : null;
}
const noFormato = (l) => l.length <= 5 && l.every((f, i) => Number.isInteger(f.min) && f.min >= 2 && f.pct > 0 && f.pct < 100 && (!i || (f.min > l[i - 1].min && f.pct > l[i - 1].pct)));
const emTexto = (l) => (l.length ? l.map((f) => f.min + ' un. a ' + R(f.preco)).join(', ') : 'sem atacado');
/* este atacado dá prejuízo? → { porque (em texto) | null, sabe: a conta fechou em toda entrega }. Não se sabe a tabela do frete: vale a pior das duas (Codex #2850) */
const quemPerde = (o) => { const conta = require('./ml-anuncios-margem').calculadoraDoAtacado(Object.assign({}, o, { readJson: o.readJson || lerArq })); return (id, faixas, tarifas) => { if (!faixas.length) return { porque: null, sabe: true }; const l = conta(id, faixas, tarifas), f = l.flat().find((y) => y.passa === 'nao'); return f ? { porque: (f.prejuizo ? 'dá' : 'pode dar') + ' prejuízo no pedido de ' + f.passa_em + ' unidades', sabe: true } : { porque: null, sabe: l.length > 0 && l.flat().every((y) => y.passa === 'sim') }; }; };
/* a que guardou como era: a própria mudança; ou, quando ela só achou "já estava assim", a tentativa logo antes, com as mesmas faixas, que ficou sem confirmação e tinha entrado (aconteceu com ele em 01/01) | null */
function comEra(h, x) {
  if (x.era) return x; const l = h.slice(h.indexOf(x) + 1).filter((y) => y.anuncio === x.anuncio && y.era)[0], f = (y) => JSON.stringify((y.faixas || []).map((z) => [z.min, z.pct]));
  return l && l.resultado === 'nao_confirmado' && f(l) === f(x) ? l : null;
}
/** As mudanças de atacado feitas por aqui que seguem no ar, a última de cada anúncio, da mais nova pra mais velha → [{ envio, anuncio, titulo, sku, foto, tipo_anuncio, em, atacado: true, de, para (em texto), resultado, motivo, volta,
    pode_voltar, porque (por que não volta) }] | null (diário ilegível). A que entrou e já não é o que está no anúncio (a leitura achou outro) não vale mais. `M`: as linhas da aba Margem, se já foram montadas */
function mudados(o, M) {
  let h; try { h = historico(o.CACHE_DIR); } catch (e) { return null; }
  const foto = LEITURA.estado(o.CACHE_DIR).foto, vistos = new Set(), l = [], entraram = h.filter((x) => x.resultado === 'confirmado' && Array.isArray(x.faixas)); if (!foto || !entraram.length) return l; M = M || margem(o); const perdeEm = quemPerde(o);
  for (const x of entraram) {
    if (vistos.has(x.anuncio)) continue; vistos.add(x.anuncio); const a = foto.anuncios.find((y) => y.id === x.anuncio), y = M.linhas.find((z) => z.anuncio === x.anuncio);
    if (!a || !y || !y.atacado || !(agoraDe(o) - Date.parse(x.em) < MUDADOS_MS) || !noMinimo(y.atacado, x.faixas.map((f) => ({ min: f.min, preco: a.preco * (1 - f.pct / 100) })))) continue;
    const volta = x.modo === 'volta', era = eraDe(comEra(h, x), a.preco); if (!era) continue;   /* já estava assim: nada mudou por aqui, não há pra onde voltar */
    const perde = volta ? null : perdeEm(a.id, era).porque;
    l.push({ envio: x.envio, anuncio: a.id, titulo: x.titulo || a.titulo || null, sku: (a.skus || [])[0] || null, foto: a.foto || null, tipo_anuncio: require('./ml-margem-no-preco').TIPOS[a.tipo] || null, em: x.em, atacado: true, era, de: emTexto(era), para: emTexto(y.atacado), resultado: 'confirmado', motivo: null, volta,
      pode_voltar: !volta && perde == null && autorizada(o.empresa), porque: perde == null ? null : 'O de antes ' + perde + ': não volta.' });
  }
  return l;
}

/* a tabela de atacado do anúncio AGORA → { versao, pct: [{ min, pct }], fixas: [{ min, preco }], abertas, ficam (os ids do que não é atacado, ou null se algum veio sem), normal (o preço de 1 unidade), bruto (a resposta) } */
function tabelaDe(c) {
  if (!c || !Number.isInteger(c.version)) throw new Error('o Mercado Livre não disse a versão dos preços deste anúncio');
  const t = { versao: c.version, pct: [], fixas: [], abertas: 0, ficam: [], normal: null, bruto: c }, onde = (x) => (x && x.conditions && Array.isArray(x.conditions.context_restrictions) ? x.conditions.context_restrictions : []), min = (x) => x && x.conditions && x.conditions.min_purchase_unit;
  for (const x of Array.isArray(c.price_per_quantity) ? c.price_per_quantity : []) { if (onde(x).includes('user_type_business')) t.pct.push({ min: min(x), pct: x.percentage }); else t.abertas++; }
  for (const x of Array.isArray(c.prices) ? c.prices : []) if (x && x.type === 'standard' && min(x) != null) { if (onde(x).includes('user_type_business')) t.fixas.push({ min: min(x), preco: x.amount }); else t.abertas++; }
  for (const x of Array.isArray(c.prices) ? c.prices : []) if (x && !(x.type === 'standard' && min(x) != null)) { if (x.type === 'standard' && !onde(x).length) t.normal = x.amount; if (t.ficam) t.ficam = x.id == null ? null : t.ficam.concat({ id: String(x.id) }); }
  t.pct.sort((a, b) => a.min - b.min); return t;
}
/* quantas faixas valem agora, neste canal: a agendada pra depois ou de outro canal não é a que foi pedida (Codex #2755) */
const valendo = (t, preco, o) => ATACADO.faixasDe(t.bruto, preco, agoraDe(o)).faixas.length;
/* dá pra pôr esta tabela de volta igual? Todas valem agora, com preço que se lê, sem data pra acabar e sem condição que `escreve` não manda: a oferta temporária voltaria como permanente (Codex #2850) */
const repoe = (t, preco, o) => {
  const q = ATACADO.faixasDe(t.bruto, preco, agoraDe(o)).faixas, b = [].concat(t.bruto.price_per_quantity || [], t.bruto.prices || []).map((x) => x && x.conditions).filter((c) => c && c.min_purchase_unit != null);
  return q.length === t.pct.length + t.fixas.length && q.every((f) => f.previsto != null) && b.every((c) => !c.end_time && (c.context_restrictions || []).every((k) => B2B.includes(k)));
};
const igual = (t, faixas) => !t.fixas.length && t.pct.length === faixas.length && faixas.every((f, i) => t.pct[i].min === f.min && Math.abs(t.pct[i].pct - f.pct) < 0.005);

function leitor(o) {
  const get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs });
  const pedir = async (caminho, cabecalhos) => { const r = await get({ metodo: 'GET', url: API + caminho, cabecalhos }); if (r.status !== 200 || !r.body || typeof r.body !== 'object') throw new Error('o Mercado Livre respondeu ' + (r.status == null ? 'fora do prazo' : r.status)); return r.body; };
  return { pedir, tabela: async (id) => tabelaDe(await pedir('/items/' + id + '/prices?display_version=true', { 'show-all-prices': 'true' })) };
}
/* a chamada que escreve, uma vez, com prazo. `faixas` vazia = tirar. Nunca falha: → { status | null, corpo } */
async function escreve(o, token, id, faixas, t) {
  if (!ITEM.test(id) || !noFormato(faixas)) return { status: 400, corpo: { message: 'fora do formato' } };
  const corpo = { price_per_quantity: faixas.map((f) => ({ type: 'discount_percentage', percentage: f.pct, conditions: { context_restrictions: B2B, min_purchase_unit: f.min, eligible: true } })) };
  return mandar(o, token, '/items/' + id + '/prices/price-per-quantity' + (t.fixas.length ? '?remove-absolute-pxq=true' : ''), corpo, { 'x-version': String(t.versao) });
}
/* o cadastro antigo, em valor fixo: fica só o que vai na lista */
const tiraFixas = (o, token, id, t) => mandar(o, token, '/items/' + id + '/prices/standard/quantity', { prices: t.ficam }, {});
async function mandar(o, token, caminho, corpo, cabecalhos) {
  try {
    return await comPrazo(o.prazoMs || PRAZO_MS, async (sinal) => {
      const r = await o.fetch(API + caminho, { method: 'POST', signal: sinal, headers: Object.assign({ Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, cabecalhos), body: JSON.stringify(corpo) });
      let c = null; try { c = await r.json(); } catch (e) { c = null; } return { status: r.status, corpo: c };
    }, () => ({ status: null, corpo: null }));
  } catch (e) { return { status: null, corpo: null }; }   /* caiu no meio: não se sabe se chegou */
}

/** Começa. → { ok: true, envio } | { ok: false, status, erro }. o: { empresa, CACHE_DIR, anuncio, faixas (o plano em texto que a tela mostrava), quem, garantirTokenML, fetch, readJson?, dorme?, pausaMs?, agora? } */
function comecar(o) {
  const nao = (status, erro) => ({ ok: false, status, erro }), pasta = path.resolve(o.CACHE_DIR); if (!autorizada(o.empresa)) return nao(403, 'preencher o atacado está desligado ou não está liberado pra esta empresa');
  if (_mudando.has(pasta)) return nao(409, 'já tem um atacado sendo preenchido: espere ele acabar');
  const foto = LEITURA.estado(o.CACHE_DIR).foto, a = foto && foto.anuncios.find((x) => x.id === o.anuncio), M = a ? margem(o) : null, x = M && M.linhas.find((y) => y.anuncio === a.id), plano = x && x.plano_atacado;
  if (!x || !x.preencher || x.preencher !== o.faixas) return nao(409, 'o atacado deste anúncio mudou: atualize a página');
  const rec = plano.faixas.map((f) => ({ min: f.min, preco: f.preco, pct: f.pct }));
  if (!(agoraDe(o) - Date.parse(foto.lido_em) <= VELHA_MS)) return nao(409, 'a leitura dos anúncios é antiga: clique em Ler agora');
  return dispara(o, pasta, a, rec, plano.modo, x.atacado);
}
/** Volta o atacado como era antes da última mudança feita por aqui. o: { …comecar, envio (o da mudança) } no lugar de { anuncio, faixas } → igual */
function comecarVolta(o) {
  const nao = (status, erro) => ({ ok: false, status, erro }), pasta = path.resolve(o.CACHE_DIR); if (!autorizada(o.empresa)) return nao(403, 'mudar o atacado está desligado ou não está liberado pra esta empresa');
  if (_mudando.has(pasta)) return nao(409, 'já tem um atacado sendo preenchido: espere ele acabar');
  const M = margem(o), l = mudados(o, M); if (!l) return nao(500, 'o registro das mudanças não deu pra ler: volte o atacado pelo Mercado Livre');
  const m = l.find((y) => y.envio === o.envio); if (!m) return nao(409, 'esta mudança não é mais a última deste anúncio: atualize a página'); if (!m.pode_voltar) return nao(409, m.porque || 'esta mudança não dá pra voltar por aqui');
  const foto = LEITURA.estado(o.CACHE_DIR).foto, a = foto.anuncios.find((y) => y.id === m.anuncio); if (!(agoraDe(o) - Date.parse(foto.lido_em) <= VELHA_MS)) return nao(409, 'a leitura dos anúncios é antiga: clique em Ler agora');
  return dispara(o, pasta, a, m.era, 'volta', M.linhas.find((y) => y.anuncio === a.id).atacado);
}
function dispara(o, pasta, a, rec, modo, tinha) {
  const envio = crypto.randomBytes(12).toString('hex'), st = { rodando: true, anuncio: a.id, resultado: 'conferindo', motivo: null }, linha = { envio, anuncio: a.id, titulo: a.titulo, preco: a.preco, modo, faixas: rec, quem: o.quem || null, ...(modo === 'volta' ? { volta: o.envio } : {}) };
  for (const k of _envios.keys()) if (_envios.size > 50 && !_envios.get(k).rodando) _envios.delete(k);
  _mudando.add(pasta); _envios.set(envio, st);
  st.fim = preencher(o, a, rec, linha, st, tinha).catch((e) => (st.resultado === 'enviando' ? fica(o, linha, st, 'nao_confirmado', 'parou no meio: confira no Mercado Livre') : fica(o, linha, st, 'nao_enviado', 'nada foi enviado: ' + String((e && e.message) || e).slice(0, 160)))).finally(() => { st.rodando = false; _mudando.delete(pasta); });
  return { ok: true, envio };
}
/** O clique na proposta: concorda e começa. o: o de `comecar`, com { chave, de, readJson } no lugar de { anuncio, faixas }: os dois vêm da proposta guardada, nunca da tela */
function comecarDaProposta(o) {
  const nao = (status, erro) => ({ ok: false, status, erro }), V = require('./vendedor-simulacao'); if (!autorizada(o.empresa)) return nao(403, 'preencher o atacado está desligado ou não está liberado pra esta empresa');
  if (_mudando.has(path.resolve(o.CACHE_DIR))) return nao(409, 'já tem um atacado sendo preenchido: espere ele acabar');
  const p = V.paraTela(o).propostas.find((x) => x.tipo === 'atacado' && x.chave === o.chave && x.de === o.de); if (!p || !p.atacado_fazer) return nao(409, 'esta proposta mudou: atualize a página');
  if (!p.resposta) try { V.responder(Object.assign({}, o, { para: p.para, resposta: 'sim' })); } catch (e) { return nao(e.status || 500, e.status ? e.message : 'não consegui guardar a sua resposta: nada foi enviado'); }
  return comecar(Object.assign({}, o, { anuncio: p.anuncio, faixas: p.atacado_fazer }));
}
/* como terminou, na memória e no diário. O diário aqui é a melhor tentativa: o "enviando" já está lá quando algo foi mandado */
function fica(o, linha, st, resultado, motivo, mais) { st.resultado = resultado; st.motivo = motivo || null; try { PE.anotar(o.CACHE_DIR, agoraDe(o), Object.assign({}, linha, { resultado, motivo: st.motivo }, mais), PASTA); } catch (e) { console.error('[atacado no ML] não anotei como terminou:', e && e.message); } }
/* o ML pode ter baixado o recomendado: a tarifa do preço que vai, se a foto não tem. Não veio, a tela diz que falta (e o preenchimento segue).
   `naHora` (a volta): pergunta todas, porque a da leitura pode ter mudado e é ela que diz se dá prejuízo; não veio, não vai (Codex #2850) */
async function tarifasNovas(o, a, faixas, naHora) {
  const foto = LEITURA.estado(o.CACHE_DIR).foto, f = { site: foto.site, tarifas: naHora ? {} : Object.assign({}, foto.tarifas) }, get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs });
  try { for (const x of faixas) await require('./ml-tarifas-do-preco-novo').umaTarifa({ get, foto: f, a, preco: x.preco, conta: () => {} }); } catch (e) { if (naHora) throw e; /* fica sem */ }
  return naHora ? f.tarifas : Object.fromEntries(Object.entries(f.tarifas).filter(([k]) => !(k in foto.tarifas)));
}
async function preencher(o, a, rec, linha, st, tinha) {
  const espera = o.dorme || ((ms) => new Promise((y) => setTimeout(y, ms))), fim = (resultado, motivo, mais) => fica(o, linha, st, resultado, motivo, mais), L = leitor(o);
  const x = await L.pedir('/items/' + a.id + '?attributes=id,status'), v = await L.pedir('/items/' + a.id + '/sale_price?context=channel_marketplace');
  if (x.id !== a.id) throw new Error('o Mercado Livre respondeu outro anúncio');
  if (x.status !== 'active') return fim('nao_enviado', 'o anúncio não está ativo no Mercado Livre');
  if (v.amount !== a.preco) return fim('nao_enviado', 'o preço dele mudou no Mercado Livre' + (v.amount > 0 ? ' (' + R(v.amount) + ')' : '') + ': clique em Ler agora');
  let t = await L.tabela(a.id);
  if (t.abertas) return fim('nao_enviado', 'ele tem desconto por quantidade pra todo comprador: mude pelo Mercado Livre');
  const token = await PE.pegarToken(o); if (!token) return fim('nao_enviado', 'o Mercado Livre não liberou o acesso agora');
  let ja = rec;
  if (linha.modo === 'minimo') {
    const q = await REC.perguntar(o, token, a.id, REC.cheioDe(a)); if (q.status === 204) return fim('nao_enviado', 'o Mercado Livre não recomenda mais atacado neste anúncio'); if (q.status !== 200) throw new Error('o Mercado Livre não disse o recomendado agora (' + (q.status == null ? 'sem resposta' : q.status) + ')');
    const agora = REC.faixasDe(q.corpo, a.preco, REC.cheioDe(a)); ja = rec.map((f) => agora.find((g) => g.min === f.min)); if (!ja.every((g, i) => g && g.pct <= rec[i].pct)) return fim('nao_enviado', 'o Mercado Livre agora recomenda outro desconto: clique em Ler agora');
  }
  const pronto = (x) => igual(x, ja) && valendo(x, a.preco, o) === ja.length;
  if (!pronto(t)) {
    /* o que está lá tem que ser o que ele viu: as mesmas quantidades, aos mesmos preços, lidas do mesmo jeito que a leitura da madrugada (Codex #2303) */
    const la = []; for (const f of ATACADO.faixasDe(t.bruto, a.preco, agoraDe(o)).faixas) {
      let s = null; try { s = await L.pedir('/items/' + a.id + '/sale_price?context=channel_marketplace,user_type_business&quantity=' + f.min); } catch (e) { s = null; }   /* sem resposta: vale o preço da faixa, como lá */
      const y = ATACADO.precoDaFaixa(f, s && (s.currency_id == null || s.currency_id === 'BRL') && s.amount > 0 ? Math.round(s.amount * 100) / 100 : null, a.preco); if (y) la.push(y);
    }
    if (la.length !== tinha.length || !la.every((f, i) => f.min === tinha[i].min && f.preco === tinha[i].preco)) return fim('nao_enviado', 'o atacado dele mudou no Mercado Livre: clique em Ler agora');
  }
  linha.faixas = ja; linha.tarifas = await tarifasNovas(o, a, ja, linha.modo === 'volta');
  if (pronto(t)) return fim('confirmado', ja.length ? 'já estava assim' : 'já estava sem atacado');
  if (linha.modo === 'volta') { const q = quemPerde(o)(a.id, ja, linha.tarifas); if (q.porque) return fim('nao_enviado', 'o atacado de antes ' + q.porque); if (!q.sabe) return fim('nao_enviado', 'não consegui conferir se o atacado de antes dá prejuízo: falta a tarifa, o frete ou o custo (a aba Margem diz qual)'); }
  /* anota ANTES, com a tabela de como era; se não conseguiu, lança daqui e nada vai */
  const era = { pct: t.pct, fixas: t.fixas, repoe: repoe(t, a.preco, o) };
  PE.anotar(o.CACHE_DIR, agoraDe(o), Object.assign({}, linha, { resultado: 'enviando', motivo: null, era }), PASTA); st.resultado = 'enviando';
  const recusou = (y) => y.status >= 400 && y.status < 500 && ![408, 429].includes(y.status); let r = await escreve(o, token, a.id, ja, t);
  /* 01/01/2027: 1 dos 24 do dono voltou com 409 "The version provided is not the current one": os preços mudaram de versão entre a nossa leitura e o envio. No caso dele o atacado TINHA entrado (o clique seguinte achou
     "já estava assim"): o 409 não diz que nada foi gravado. Lê de novo: está como foi pedido, está feito; está como ele viu, manda UMA vez com a versão nova; está de outro jeito, não vai */
  if (r.status === 409 && /version/i.test(PE.recusaDoML(r))) {
    const n = await L.tabela(a.id).catch(() => null), w = n && await L.pedir('/items/' + a.id + '/sale_price?context=channel_marketplace').catch(() => null), 
      /* a faixa inteira, com as condições (canal, quando começa e acaba), e não só a quantidade e o desconto; o id e a data da mudança não contam (Codex #2755) */
      que = (q) => JSON.stringify([q.bruto.price_per_quantity, q.bruto.prices].map((l) => (Array.isArray(l) ? l : []).map((p) => JSON.stringify(p && [p.type, p.percentage, p.amount, p.regular_amount, p.amount_tax_inclusion_type, Object.entries(p.conditions || {}).sort()])).sort()));
    if (n && pronto(n) && w && w.amount === a.preco) return fim('confirmado', ja.length ? ja.map((f) => f.min + ' un. a ' + R(f.preco)).join(', ') : 'sem atacado');
    if (n && w) { if (w.amount !== a.preco || que(n) !== que(t)) return fim('nao_enviado', 'os preços dele mudaram no Mercado Livre agora mesmo: clique em Ler agora'); t = n; r = await escreve(o, token, a.id, ja, t); }
  }
  const antigo = recusou(r) && r.status !== 409 && !ja.length && t.fixas.length && !t.pct.length && t.ficam && t.ficam.length && t.normal > 0; if (antigo) r = await tiraFixas(o, token, a.id, t);
  const foi = r.status >= 200 && r.status < 300; if (recusou(r)) return fim('recusado', PE.recusaDoML(r));
  let leu = false; for (const ms of ESPERAS) { await espera(ms); let d; try { d = await L.tabela(a.id); } catch (e) { continue; } leu = true; if (antigo && d.normal !== t.normal) return fim('nao_confirmado', 'o atacado saiu, mas o preço normal dele não é mais o mesmo: confira no Mercado Livre'); if (pronto(d)) return fim('confirmado', ja.length ? ja.map((f) => f.min + ' un. a ' + R(f.preco)).join(', ') : 'sem atacado'); }
  return fim('nao_confirmado', (foi ? 'o Mercado Livre aceitou, mas ' : 'o Mercado Livre ' + (r.status == null ? 'não respondeu' : 'respondeu ' + r.status) + ', e ') + (leu ? 'o atacado ainda não aparece lá como deveria' : 'não deu pra conferir') + ': confira no Mercado Livre');
}
function andamento(envio) { const s = _envios.get(String(envio || '')); return s ? { rodando: s.rodando, anuncio: s.anuncio, resultado: s.resultado, motivo: s.motivo } : null; }

module.exports = { autorizada, naTela, naProposta, mudados, eraDe, comFeitos, comecar, comecarDaProposta, comecarVolta, andamento, historico, tabelaDe, AUTORIZADAS, PASTA, _fim: (e) => (_envios.get(e) || {}).fim };
