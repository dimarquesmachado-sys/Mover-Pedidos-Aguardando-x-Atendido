'use strict';
/* lib/drive-imagens-fotos-kit.js — as fotos do KIT a partir das do produto pai (tela Criar fotos, as três empresas).

   O dono, 28/12/2026: "será q a gente não consegue usar aqui a força do Claude, pra ver as imagens do SKU principal, e quando for kit, tentar ler as 12 imagens e gerar
   o kit? … muitas fotos não mudam. Seria mais a primeira e locais onde nas fotos estivesse indicando 5 peças" … "A primeira foto também sempre precisa repensar".
     · ler: o Claude olha as fotos e diz, de cada uma, se fica igual, se muda (e o pedido do que mudar) ou se é a pessoa quem decide. A 1ª (a capa) SEMPRE muda;
     · fazer: o Gemini refaz UMA foto, com o pedido (a pessoa pode ter mexido nele). O Claude não desenha;
     · contar: o Claude conta os itens da foto nova — a IA de imagem erra conta. É aviso: quem aceita é a pessoa, na tela.

   É PAGO POR USO, fora dos planos mensais: desligado até existir a chave do Gemini no Render, e com um LIMITE POR MÊS que vale pras três juntas (docs/FOTOS-DO-KIT.md).
   O gasto é reservado ANTES de cada chamada e acertado depois: a resposta que se perdeu no caminho conta como gasta, e sem conseguir ler ou anotar o gasto nada é
   chamado. O valor é ESTIMADO pela tabela de preços; a conta de verdade é a do Google e a da Anthropic. As chaves nunca saem do servidor. */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica'), { diaSP } = require('./dia-operacional'), { itensDoPai, palavraContada } = require('./drive-imagens-kit');
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models/', CLAUDE = 'https://api.anthropic.com/v1/messages';
/* US$, lidos em 28/12/2026 (ai.google.dev/gemini-api/docs/pricing, foto de até 2K, com a folga do texto e da foto que vai). Modelo fora da tabela: o mais caro */
const PRECO_FOTO = { 'gemini-3-pro-image': 0.14, 'gemini-3.1-flash-image': 0.11 }, FOTO_DESCONHECIDA = 0.25;
const PRECO_MTOK = { 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5], 'claude-opus-5-5': [4, 20] }, MTOK_DESCONHECIDO = [5, 25];
const LIMITE_PADRAO = 10, RESERVA_LER = 0.15, RESERVA_CONTAR = 0.03, MAX = 12, MAX_ITENS = 2000;
const PROPORCOES = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];
const env = (n) => String(process.env[n] || '').trim();
class Aviso extends Error { constructor(m, st) { super(m); this.st = st || 502; } }

const chaves = () => ({ gemini: env('GEMINI_API_KEY_FOTOS'), claude: env('ANTHROPIC_API_KEY_FOTOS') || env('ANTHROPIC_API_KEY_DASHBOARD_CHAT') });
const modelos = () => ({ foto: env('FOTOS_KIT_MODELO_FOTO') || 'gemini-3-pro-image', leitura: env('FOTOS_KIT_MODELO_LEITURA') || 'claude-sonnet-5-5' });
const precoFoto = () => PRECO_FOTO[modelos().foto] || FOTO_DESCONHECIDA;
/** O limite do mês em US$: a env, ou 10. Escrita errada ("dez") vale 10, nunca "sem limite". */
function limite() { const t = env('FOTOS_KIT_LIMITE_USD').replace(',', '.'), n = Number(t); return t && Number.isFinite(n) && n >= 0 ? n : LIMITE_PADRAO; }

/* o gasto do mês, um arquivo só pras três empresas. Ler e gravar são síncronos: dois pedidos juntos não furam o limite */
const arquivoGasto = () => env('FOTOS_KIT_GASTO_ARQUIVO') || '/data/fotos-kit-gasto.json';
function gasto(agora = Date.now()) {
  const mes = diaSP(agora).slice(0, 7); let t;
  try { t = fs.readFileSync(arquivoGasto(), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return { mes, usd: 0, fotos: 0 }; throw new Aviso('não consegui ler quanto já foi gasto no mês: nada foi pedido'); }
  let g; try { g = JSON.parse(t); } catch { g = null; }
  if (!g || typeof g.usd !== 'number' || !Number.isFinite(g.usd) || typeof g.mes !== 'string') throw new Aviso('a anotação do gasto do mês está ilegível: nada foi pedido');
  return g.mes === mes ? g : { mes, usd: 0, fotos: 0 };
}
function reservar(usd, foto) {
  const g = gasto(), teto = limite();
  if (g.usd + usd > teto + 1e-9) throw new Aviso('o limite do mês (US$ ' + teto.toFixed(2).replace('.', ',') + ') não cobre mais este pedido: já foram US$ ' + g.usd.toFixed(2).replace('.', ',') + '. Pra aumentar, mude FOTOS_KIT_LIMITE_USD no Render', 409);
  const grava = (x) => gravarAtomico(arquivoGasto(), JSON.stringify(x), { sincronizar: true });
  try { grava({ mes: g.mes, usd: g.usd + usd, fotos: g.fotos + (foto ? 1 : 0) }); } catch { throw new Aviso('não consegui anotar o gasto do mês: nada foi pedido'); }
  /* o acerto: `real` é o que custou (0 = o serviço recusou sem fazer). Virou o mês no meio: o do mês passado já não conta */
  return (real) => { try { const a = gasto(); if (a.mes === g.mes) grava({ mes: a.mes, usd: Math.max(0, a.usd - usd + real), fotos: a.fotos - (foto && !real ? 1 : 0) }); } catch (e) { console.error('[FOTOS-KIT] não acertei o gasto: ' + e.message); } };
}

async function pedir(buscar, url, cab, corpo, ms, quem, acerta) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  let r, txt;
  try { r = await buscar(url, { method: 'POST', signal: c.signal, headers: Object.assign({ 'content-type': 'application/json' }, cab), body: JSON.stringify(corpo) }); txt = await r.text(); }
  catch (e) { throw new Aviso(e.name === 'AbortError' ? 'o ' + quem + ' demorou demais: tente de novo' : 'não consegui falar com o ' + quem); }   /* pode ter sido feito e cobrado: a reserva fica */
  finally { clearTimeout(t); }
  let j = null; try { j = JSON.parse(txt); } catch { j = null; }
  if (!r.ok) {
    acerta(0); const m = String((j && j.error && j.error.message) || '').slice(0, 160);
    if (r.status === 401 || r.status === 403 || /api key/i.test(m)) throw new Aviso('a chave do ' + quem + ' no Render não foi aceita');
    if (r.status === 429) throw new Aviso('o ' + quem + ' pediu pra esperar (muitos pedidos, ou a conta está sem saldo): tente de novo daqui a pouco');
    throw new Aviso('o ' + quem + ' recusou (HTTP ' + r.status + ')' + (m ? ': ' + m : ''));
  }
  if (!j) throw new Aviso('o ' + quem + ' não respondeu direito: tente de novo');
  return j;
}

/** Uma pergunta ao Claude com fotos; devolve o objeto no formato de `schema`. */
async function perguntar(buscar, { fotos, texto, schema, reserva, max, ms }) {
  const acerta = reservar(reserva), modelo = modelos().leitura, content = [];
  for (const f of fotos) content.push({ type: 'text', text: 'Foto ' + f.i + ':' }, { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: f.dados } });
  const j = await pedir(buscar, CLAUDE, { 'x-api-key': chaves().claude, 'anthropic-version': '2023-06-01' },
    { model: modelo, max_tokens: max, messages: [{ role: 'user', content: content.concat({ type: 'text', text: texto }) }], output_config: { format: { type: 'json_schema', schema } } }, ms, 'Claude', acerta);
  const [pe, ps] = PRECO_MTOK[modelo] || MTOK_DESCONHECIDO, u = j.usage;
  if (u && u.input_tokens > 0) acerta((u.input_tokens * pe + (u.output_tokens || 0) * ps) / 1e6);
  const t = (j.content || []).find((b) => b.type === 'text');
  if (j.stop_reason !== 'end_turn' || !t) throw new Aviso('o Claude não terminou a resposta: tente de novo');
  try { return JSON.parse(t.text); } catch { throw new Aviso('o Claude não respondeu direito: tente de novo'); }
}

const objeto = (p) => ({ type: 'object', additionalProperties: false, required: Object.keys(p), properties: p }), texto = { type: 'string' }, inteiro = { type: 'integer' };
const S_LER = objeto({ itens_no_pai: inteiro, item: texto, fotos: { type: 'array', items: objeto({ foto: inteiro, decisao: { type: 'string', enum: ['igual', 'muda', 'pessoa'] }, motivo: texto, pedido: texto }) } });
const S_CONTAR = objeto({ itens_vistos: inteiro, escritos_errados: { type: 'array', items: texto }, defeito: texto });
const curto = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
const pedidoDaCapa = (total, item) => 'Refaça a foto mostrando exatamente ' + total + ' ' + item + ', no mesmo estilo e cenário, arrumados em fileiras fáceis de contar. Se houver um detalhe com as unidades do pacote, mostre nele também exatamente ' + total + '.';

/** O Claude lê as fotos do pai. `itens`: quantos vêm no pai, se a pessoa disse; senão o título do produto, senão o que ele viu. */
async function ler(buscar, { sku, nome, vezes, itens, fotos }) {
  const doTitulo = itensDoPai(nome), certos = itens || (doTitulo > 1 ? doTitulo : null);
  const r = await perguntar(buscar, { fotos, schema: S_LER, reserva: RESERVA_LER, max: 8000, ms: 180000, texto:
    'Estas são as fotos do anúncio do produto ' + sku + (nome ? ' ("' + curto(nome, 200) + '")' : '') + ', numeradas pela posição no anúncio. Vamos anunciar um KIT com ' + vezes + ' unidades deste produto.'
    + (certos ? ' Cada produto vem com ' + certos + ' item(ns), então o kit tem ' + certos * vezes + '.' : ' Descubra pelas fotos e pelo nome quantos itens vêm em cada produto (na dúvida, 1); o kit tem ' + vezes + ' vezes isso.')
    + '\n\nQueremos aproveitar o máximo de fotos sem mexer. Para cada foto, decida:'
    + '\n- "muda": a foto escreve a quantidade do pacote, ou mostra o conteúdo do pacote (as unidades que o cliente recebe). A foto 1 é a capa e sempre muda.'
    + '\n- "igual": não fala de quantidade: medidas, detalhe, textos sem quantidade, produto em uso.'
    + '\n- "pessoa": o produto aparece em uso numa quantidade que pode confundir quem compra o kit, sem nada escrito.'
    + '\n\nResponda em português do Brasil:'
    + '\n- itens_no_pai: quantos itens vêm em UM produto. item: o nome deles no plural, como o cliente fala (ex.: "ganchos").'
    + '\n- motivo: uma frase curta, dizendo o que você viu nesta foto.'
    + '\n- pedido: só quando for "muda" ou "pessoa" (senão, vazio): a instrução para um editor de imagem por IA que recebe esta mesma foto. Diga exatamente o que trocar, com os números do kit, e o texto exato que deve ficar escrito. Quando os itens tiverem de aparecer, diga quantos e em quantas fileiras de quantos, para dar para contar. Na foto 1 não pode haver texto nem logotipo.' });
  const noPai = certos || (Number.isInteger(r.itens_no_pai) && r.itens_no_pai >= 1 ? r.itens_no_pai : 1), total = noPai * vezes, item = curto(r.item, 40) || 'unidades';
  if (total > MAX_ITENS) throw new Aviso('deu ' + total + ' itens no kit: confira quantos vêm no produto pai', 400);
  const dele = new Map((Array.isArray(r.fotos) ? r.fotos : []).map((f) => [f.foto, f]));
  return { itensPai: noPai, vezes, total, item: (palavraContada(nome, noPai) || item).toLowerCase(), fotos: fotos.map(({ i }) => {
    const f = dele.get(i) || { decisao: 'pessoa', motivo: 'Não consegui avaliar esta foto: olhe você.' }, decisao = i === 1 ? 'muda' : ['igual', 'muda'].includes(f.decisao) ? f.decisao : 'pessoa';
    return { i, decisao, motivo: curto(i === 1 && f.decisao !== 'muda' ? 'A capa é sempre refeita no kit.' : f.motivo, 240), pedido: String(f.pedido || '').trim().slice(0, 3000) || (decisao === 'igual' ? '' : pedidoDaCapa(total, item)) };
  }) };
}

const proporcao = (w, h) => PROPORCOES.reduce((m, p) => { const d = (x) => { const [a, b] = x.split(':'); return Math.abs(Math.log(a / b) - Math.log(w / h)); }; return d(p) < d(m) ? p : m; });
/** O Gemini refaz uma foto. */
async function fazer(buscar, { i, dados, pedido, total, item, w, h }) {
  const preco = precoFoto(), acerta = reservar(preco, true);
  const regras = pedido + '\n\nRegras:\n- Edite a foto enviada. O que o pedido não manda mudar fica igual: o produto (formato, material, cor e proporção), o cenário, a luz e o estilo.'
    + '\n- O kit tem exatamente ' + total + ' ' + item + '. Conte antes de terminar: nem mais, nem menos onde o conteúdo do kit aparece.'
    + (i === 1 ? '\n- Esta é a capa do anúncio: nenhum texto, número, selo ou logotipo na imagem.' : '\n- Os textos ficam em português do Brasil, sem erro de escrita, com a mesma letra e no mesmo lugar. O logotipo que já existe fica idêntico, no mesmo lugar. Não acrescente textos nem selos.')
    + '\n- Foto realista de produto, nítida, sem moldura.';
  const j = await pedir(buscar, GEMINI + encodeURIComponent(modelos().foto) + ':generateContent', { 'x-goog-api-key': chaves().gemini },
    { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: dados } }, { text: regras }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: proporcao(w, h), imageSize: '2K' } } }, 240000, 'Gemini', acerta);
  const c = (j.candidates || [])[0] || {}, p = ((c.content || {}).parts || []).filter((x) => x.inlineData && x.inlineData.data && !x.thought).pop();
  if (!p || !/^image\/(png|jpeg|webp)$/.test(p.inlineData.mimeType)) {
    const porque = String((j.promptFeedback || {}).blockReason || c.finishReason || '');
    throw new Aviso(/SAFETY|PROHIBITED|BLOCK|RECITATION/.test(porque) ? 'o Gemini não quis fazer esta foto (regra dele): mude o pedido e tente de novo' : 'o Gemini respondeu sem a foto: tente de novo');
  }
  return { tipo: p.inlineData.mimeType, dados: p.inlineData.data };
}

/** O Claude confere a foto nova. É só um aviso pra pessoa. */
async function contar(buscar, { i, dados, total, item }) {
  const r = await perguntar(buscar, { fotos: [{ i, dados }], schema: S_CONTAR, reserva: RESERVA_CONTAR, max: 3000, ms: 90000, texto:
    'Esta foto é de um anúncio de um kit com ' + total + ' ' + item + '. Confira com cuidado, em português do Brasil:'
    + '\n- itens_vistos: quantos ' + item + ' aparecem no maior grupo da foto (conte fileira por fileira). 0 se nenhum aparece.'
    + '\n- escritos_errados: cada texto da foto que diz uma quantidade diferente de ' + total + ', ou que tem erro de escrita. Vazio se não há.'
    + '\n- defeito: um defeito evidente (item torto, derretido, cortado), numa frase curta. Vazio se não há.' });
  const vistos = Number.isInteger(r.itens_vistos) && r.itens_vistos >= 0 ? r.itens_vistos : null, errados = (Array.isArray(r.escritos_errados) ? r.escritos_errados : []).map((x) => curto(x, 80)).filter(Boolean).slice(0, 3), defeito = curto(r.defeito, 140);
  return { vistos, total, errados, defeito, certo: vistos === total && !errados.length && !defeito };
}

const jpeg = (d, max) => typeof d === 'string' && d.length <= max && /^\/9j\/[A-Za-z0-9+/]+=*$/.test(d);
const entre = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;

/** @param {{ bling: any, rotulo: string, buscar?: typeof fetch }} o   o Bling é o da empresa, só pra ler o nome do produto pai */
function criar({ bling, rotulo, buscar = (...a) => fetch(...a) }) {
  function estado() {
    const c = chaves(), falta = [!c.gemini && 'GEMINI_API_KEY_FOTOS', !c.claude && 'ANTHROPIC_API_KEY_FOTOS'].filter(Boolean), g = gasto();
    return { ligado: !falta.length, falta, gasto: g.usd, fotos: g.fotos, limite: limite(), precoFoto: precoFoto() };
  }
  async function rota({ metodo, sub, lerCorpo, quem, json, res }) {
    if (!/^fotoskit(-ler|-fazer|-contar)?$/.test(sub)) return false;
    try {
      if (metodo === 'GET' && sub === 'fotoskit') { json(res, 200, estado()); return true; }
      if (metodo !== 'POST' || sub === 'fotoskit') return false;
      const e = estado(); if (!e.ligado) throw new Aviso('falta no Render: ' + e.falta.join(' e '), 409);
      const b = await lerCorpo() || {}, item = curto(b.item, 40) || 'unidades'; let r;
      if (sub === 'fotoskit-ler') {
        const sku = String(b.sku || '').trim(), l = Array.isArray(b.fotos) ? b.fotos : [];
        if (!sku || sku.length > 80) throw new Aviso('escreva o SKU do produto pai', 400);
        if (!entre(b.vezes, 2, 1000)) throw new Aviso('diga quantos do produto pai vão no kit (2 ou mais)', 400);
        if (b.itens != null && !entre(b.itens, 1, 1000)) throw new Aviso('quantos itens vêm no produto pai não parece certo', 400);
        if (!l.length || l.length > MAX || new Set(l.map((f) => f && f.i)).size !== l.length || !l.every((f) => f && entre(f.i, 1, MAX) && jpeg(f.dados, 1500000))) throw new Aviso('as fotos não chegaram direito', 400);
        let nome = ''; try { nome = ((await bling.buscarProdutoPorCodigo(sku)) || {}).nome || ''; } catch { /* sem o nome, ele lê só as fotos */ }
        r = Object.assign({ nome }, await ler(buscar, { sku, nome, vezes: b.vezes, itens: b.itens || null, fotos: l }));
        console.log('[' + rotulo + ' FOTOS-KIT] ' + quem + ' leu ' + l.length + ' foto(s) do ' + sku);
      } else {
        if (!entre(b.i, 1, MAX) || !jpeg(b.dados, 6000000)) throw new Aviso('a foto não chegou direito', 400);
        if (!entre(b.total, 2, MAX_ITENS)) throw new Aviso('a quantidade do kit não parece certa', 400);
        if (sub === 'fotoskit-contar') r = await contar(buscar, { i: b.i, dados: b.dados, total: b.total, item });
        else {
          const pedido = String(b.pedido || '').trim(); if (!pedido || pedido.length > 4000) throw new Aviso('escreva o que mudar na foto ' + b.i, 400);
          if (!entre(b.w, 200, 4000) || !entre(b.h, 200, 4000)) throw new Aviso('o tamanho da foto não parece certo', 400);
          r = await fazer(buscar, { i: b.i, dados: b.dados, pedido, total: b.total, item, w: b.w, h: b.h });
          console.log('[' + rotulo + ' FOTOS-KIT] ' + quem + ' refez a foto ' + b.i);
        }
      }
      let conta = null; try { conta = estado(); } catch { /* a foto já foi paga: vai sem a conta */ }
      json(res, 200, Object.assign(r, { conta }));
    } catch (e) { if (!(e instanceof Aviso)) console.error('[' + rotulo + ' FOTOS-KIT] ' + e.message); json(res, e.st || 502, { erro: e instanceof Aviso ? e.message : 'não deu certo com as fotos do kit: tente de novo' }); }
    return true;
  }
  return { rota };
}
module.exports = { criar, gasto, limite, proporcao };
