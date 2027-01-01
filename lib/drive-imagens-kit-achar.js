'use strict';
/* lib/drive-imagens-kit-achar.js — os kits que JÁ EXISTEM de um SKU, sem a pessoa digitar quantos vão em cada um (tela Criar kits, todas as empresas).
   O dono, 01/01/2027: "tenta colocar uma opção pra já trazer as variações de um SKU. Tipo, digito 60x115x22-FIBRA-PAI e ter um botão pra já trazer todas variações composições q tiver.
   ao invés de eu precisar ter q digitar lá 2, 3, 5 etc".
     · o SKU digitado pode ser o da ORIGEM (5x115x22-FIBRA-PAI) ou o de um KIT (60x115x22-FIBRA-PAI): do kit se chega à origem pela composição dele, nunca pelo nome;
     · quem diz quais são os kits é o Bling: a lista das composições que usam o produto (GET /produtos, tipo=E e idComponente). No pai com variações, a pergunta é por
       TODAS elas, página por página: o kit que só tem um dos grãos também aparece (Codex #2730). Passou de MAX_PAGINAS, a tela diz que pode faltar (`cortou`);
     · o digitado pode ser também uma variação SEM composição, a "A COMBINAR" do kit — ele, no mesmo dia: "tem sku nosso q alguns são composições e outros variação só, tipo o A COMBINAR":
       sobe pro produto pai dela e segue dali;
     · cada composição é LIDA e conferida (é mesmo só daquele produto, e quantos): se o Bling ignorar o filtro, nada de fora entra, e a tela diz que não deu;
     · o que usa o produto junto com outro (ou 1 só dele) não é kit desta tela: sai em `outros`, com o SKU. Só os ativos.
     · (01/01/2027, no Bling de verdade) a lista das composições vem INCOMPLETA: do 5x115x22-FIBRA-PAI ela só deu o kit de 10, e o de 60 existia, ativo e certo. Por isso há um
       segundo caminho, somado ao primeiro: os SKUs que um kit de 2 a MAX_VEZES deste produto teria (o padrão de hoje e os de antes), perguntados de uma vez (`codigos[]`). O SKU
       do próprio produto vai em cada pergunta: se não voltar, o Bling não atendeu, e a busca vai um por um, só nas quantidades mais comuns (COMUNS), dizendo que pode faltar.
       O kit com SKU fora do padrão só aparece se vier pela composição: a tela diz isso.
   Aqui só se lê. Quem monta a tela com eles é o "Ver os kits" de sempre (`kit-previa`), que confere tudo de novo. */
const PAGINA = 100, MAX_PAGINAS = 5, MAX_LER = 60, MAX_VEZES = 100, MAX_ABRIR = 30, POR_PERGUNTA = 60, COMUNS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 16, 18, 20, 25, 30, 40, 50, 100];

/** @param {{ bling: any, motivo: (p: any) => string | null, K: { num: any, componentesDe: any, vezesServe: any, skusDoKit: (base: any, vezes: number) => string[], max: number } }} o */
function criar({ bling, motivo, K }) {
  const filhas = (p) => (p && p.formato === 'V' && Array.isArray(p.variacoes) ? p.variacoes : []).filter((v) => v && v.id);
  const idComp = (c) => String(((c && (c.produto || c.componente)) || {}).id || '');
  const paiDe = (p) => { const v = ((p && p.variacao) || {}).produtoPai, id = (v && v.id) || (p && p.idProdutoPai); return id ? String(id) : null; };
  const ler = async (id) => { const p = await bling.buscarProdutoPorId(id); if (!p) throw new Error('não devolveu o produto ' + id); return p; };
  const composto = (p) => K.componentesDe(p).length > 0;

  /** O produto de que o digitado é feito (ele mesmo, se não é kit) → { base, deKit } | { erro } */
  async function origemDe(sku) {
    const r = await bling.buscarProdutoPorCodigo(sku); if (!r.encontrado) return { erro: 'o SKU "' + sku + '" não existe no Bling' + (r.parecido ? ' (tem "' + r.parecido + '")' : '') };
    const dito = await ler(r.id); let kit = composto(dito) ? dito : null; const p = !kit && paiDe(dito) ? await ler(paiDe(dito)) : dito;   /* a variação sem composição: a família dela */
    /* a 1ª variação com composição, olhando TODAS (a "A COMBINAR" não tem): parar antes faria do kit a própria origem, e a tela diria "nenhum kit" (Codex #2730) */
    /* a inativa não decide (o "Ver os kits" também não a usa): a composição dela só vale se não há variação ativa nenhuma */
    let velha = null, ativas = 0;
    if (!kit) for (const f of filhas(p)) { const x = await ler(f.id), ativa = !x.situacao || x.situacao === 'A'; if (ativa) ativas++; if (!composto(x)) continue; if (ativa) { kit = x; break; } velha = velha || x; }
    if (!kit && !ativas) kit = velha;
    if (!kit) return { base: p, deKit: null };
    const cs = K.componentesDe(kit); if (cs.length !== 1) return { erro: 'o ' + sku + ' é feito de ' + cs.length + ' produtos diferentes: digite o SKU do produto pai dele' };
    const comp = await ler(idComp(cs[0])), pai = paiDe(comp);
    return { base: pai ? await ler(pai) : comp, deKit: dito.codigo };
  }

  /** As composições ativas que usam este produto → { l: [{ id, idProdutoPai, codigo }], cortou } */
  async function queUsam(id) {
    const l = [];
    for (let pg = 1; pg <= MAX_PAGINAS; pg++) {
      const d = await bling.blingReq('GET', '/produtos?pagina=' + pg + '&limite=' + PAGINA + '&criterio=2&tipo=E&idComponente=' + encodeURIComponent(id));
      if (!d || !Array.isArray(d.data)) throw new Error('não devolveu a lista das composições');
      l.push(...d.data.filter((x) => x && x.id)); if (d.data.length < PAGINA) return { l, cortou: false };
    }
    return { l, cortou: true };
  }

  /** Os kits achados pelo SKU que teriam → { l: [{ vezes, sku, id }], cortou } */
  async function peloSku(base) {
    const igual = (s) => String(s || '').trim().toUpperCase(), de = new Map(), l = [];
    for (let v = 2; v <= MAX_VEZES; v++) for (const s of K.skusDoKit(base, v)) if (!de.has(igual(s)) && igual(s) !== igual(base.codigo)) de.set(igual(s), [v, s]);
    const todos = [...de.values()];
    for (let i = 0; i < todos.length; i += POR_PERGUNTA) {
      const d = await bling.blingReq('GET', '/produtos?pagina=1&limite=' + PAGINA + '&criterio=2&' + [base.codigo, ...todos.slice(i, i + POR_PERGUNTA).map((x) => x[1])].map((s) => encodeURIComponent('codigos[]') + '=' + encodeURIComponent(s)).join('&'));
      const veio = ((d && Array.isArray(d.data) && d.data) || []).filter(Boolean);
      if (!veio.some((p) => igual(p.codigo) === igual(base.codigo))) return umPorUm(base, l);   /* o que já veio fica (Codex #2763) */
      for (const p of veio) { const a = de.get(igual(p.codigo)); if (a) l.push({ vezes: a[0], sku: String(p.codigo).trim(), id: p.id }); }
    }
    return { l, cortou: false };
  }
  async function umPorUm(base, l) {
    for (const v of COMUNS) { const s = K.skusDoKit(base, v)[0], r = await bling.buscarProdutoPorCodigo(s); if (r.encontrado) l.push({ vezes: v, sku: s, id: r.id }); }
    return { l, cortou: true };
  }

  /** O que é, pela COMPOSIÇÃO, o produto achado pelo SKU (o SKU só diz onde olhar: outro produto pode ter um igual — Codex #2763) → { vezes } | { outro: true } (usa o produto de
      outro jeito) | null (não é dele) */
  async function oQueE(id, conhecidos) {
    const p = await ler(id); if (p.situacao && p.situacao !== 'A') return null;
    const diz = (x) => { const cs = K.componentesDe(x); if (!cs.some((c) => conhecidos.has(idComp(c)))) return null; const v = cs.length === 1 ? K.num(cs[0].quantidade) : null; return K.vezesServe(v) ? { vezes: v } : { outro: true }; };
    if (composto(p)) return diz(p);
    let r = null; for (const f of filhas(p)) { const x = await ler(f.id); if (x.situacao && x.situacao !== 'A') continue; const d = diz(x); if (d && d.vezes) return d; r = r || d; }   /* olha todas: a que serve pode ser a última (Codex #2763) */
    return r;
  }

  /** → { base: SKU da origem, deKit: SKU digitado | null, kits: [{ vezes, sku }], outros: [SKU], faltou: quantos ficaram de fora, cortou: a lista do Bling era grande demais } | { erro } */
  async function achar(digitado) {
    const sku = String(digitado || '').trim(); if (!sku) return { erro: 'digite o SKU' };
    const { base, deKit, erro } = await origemDe(sku); if (erro) return { erro };
    const nao = motivo(base); if (nao) return { erro: nao };
    const conhecidos = new Set((base.formato === 'V' ? filhas(base).map((v) => v.id) : [base.id]).map(String));
    if (!conhecidos.size) return { erro: 'o ' + base.codigo + ' é um produto com variações, e o Bling não devolveu nenhuma' };   /* sem ter o que perguntar, "nenhum kit" seria mentira */
    /* por família: `prontas` = já tem o kit dela; `naoServe` = só se viu variação que não é N x uma só (junto com outro produto, ou 1 dele). Estas continuam sendo olhadas: a
       variação seguinte pode ser a que serve (Codex #2730) */
    const prontas = new Set(), naoServe = new Map(), deFora = new Set(), olhadas = new Set(), kits = []; let daqui = 0, alheias = 0, cortou = false; const SEM_FILTRO = { erro: 'o Bling não soube filtrar as composições deste produto: digite quantos vão em cada kit' };
    for (const id of conhecidos) {
      if (alheias >= 5 && !daqui) break;   /* o filtro não pegou: não varre o resto */
      const q = await queUsam(id); cortou = cortou || q.cortou;
      for (const c of q.l) {
        const dono = String(c.idProdutoPai || c.id); if (prontas.has(dono) || olhadas.has(String(c.id))) continue;
        if (olhadas.size >= MAX_LER) { if (naoServe.has(dono)) cortou = true; else deFora.add(dono); continue; }   /* a família já vista pela metade: pode faltar */
        olhadas.add(String(c.id)); const x = await ler(c.id), cs = K.componentesDe(x);
        if (!cs.some((y) => conhecidos.has(idComp(y)))) { alheias++; if (alheias >= 5 && !daqui) break; continue; }
        daqui++; const doPai = paiDe(x) || dono; if (prontas.has(doPai)) continue;   /* a lista pode vir sem o pai: quem diz é o cadastro */
        const v = cs.length === 1 ? K.num(cs[0].quantidade) : null, serve = K.vezesServe(v); if (!serve && naoServe.has(doPai)) continue;
        const kit = doPai === String(x.id) ? x : await ler(doPai), nome = String(kit.codigo || kit.id).trim();
        if (kit.situacao && kit.situacao !== 'A') { prontas.add(doPai); continue; }   /* o filtro é da variação: o kit inativo não entra por causa dela */
        if (serve) { prontas.add(doPai); kits.push({ vezes: v, sku: nome }); } else naoServe.set(doPai, nome);
      }
    }
    const outros = [...naoServe].filter(([f]) => !prontas.has(f)).map(([, nome]) => nome);
    /* só o kit confirmado dispensa abrir: o que está em `outros` pode ter outra variação que serve */
    const tem = new Set(kits.map((k) => k.sku.toUpperCase())), larga = (s) => { const i = outros.findIndex((o) => o.toUpperCase() === s.toUpperCase()); if (i >= 0) outros.splice(i, 1); }, s2 = await peloSku(base); cortou = cortou || s2.cortou;
    let abertos = 0, semAbrir = 0;
    for (const k of s2.l) {
      if (tem.has(k.sku.toUpperCase())) continue; tem.add(k.sku.toUpperCase());
      if (abertos >= MAX_ABRIR) { if (!deFora.has(String(k.id))) semAbrir++; continue; }
      abertos++; const e = await oQueE(k.id, conhecidos); prontas.add(String(k.id)); if (e) larga(k.sku); if (e && e.vezes) kits.push({ vezes: e.vezes, sku: k.sku }); else if (e) outros.push(k.sku);
    }
    const faltou = semAbrir + [...deFora].filter((f) => !prontas.has(f)).length;
    if (alheias && !daqui) { if (!kits.length) return SEM_FILTRO; cortou = true; }   /* pela composição só veio o que não é dele, mesmo que pouco: não se sabe se há mais */
    kits.sort((a, b) => a.vezes - b.vezes || a.sku.localeCompare(b.sku));
    const vezes = [...new Set(kits.map((k) => k.vezes))], ficam = new Set(vezes.slice(0, K.max));
    return { base: base.codigo, deKit, kits: kits.filter((k) => ficam.has(k.vezes)), outros, faltou: faltou + kits.filter((k) => !ficam.has(k.vezes)).length, cortou };
  }
  return { achar };
}
module.exports = { criar };
