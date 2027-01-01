'use strict';
/* lib/drive-imagens-kit-sonda.js — (31/12/2026) A SONDA DAS FOTOS NO KIT. É diagnóstico: mexe só em produtos de TESTE que ela mesma criou no Bling (SKU "ZZSONDA…"; inativos, ou ativos quando pedido).
   O dono, com as fotos que não copiavam pro kit de variações ("não tá conseguindo copiar as imagens, pq será?"): o Bling ACEITA o PATCH da foto e não grava.
   O QUE JÁ SE MEDIU (as duas rodadas da 1ª versão, 31/12 à noite, e três testes em kit de verdade, com o ok do dono):
     · pelo campo oficial da referência da API ("imagensURL") a foto NÃO entra de jeito nenhum em família de teste: PATCH e PUT da variação, PUT e PATCH do pai com a lista das
       variações, nem criando o produto já com a foto — com foto pequena (289 × 432) e com grande (1200 × 1200). Nenhum campo se perdeu. O PUT do pai sem a lista é recusado (400);
     · pelo campo do painel ("externa") também não entrou nos kits de verdade à noite — nem a foto grande que está gravada no kit irmão (o 10x10-AE-8f-225mm-PAI tem, no pai, o
       mesmo link da origem: lá a cópia funcionou mais cedo). Não é o tamanho da foto;
     · a 1ª versão só media o campo oficial: o que o painel usa todo dia ficou de fora. E o `DELETE` dela não apagou nada: sobraram os produtos de teste.
   O QUE A 2ª VERSÃO MEDIU (duas rodadas, 31/12 às 22h40): pelo caminho do painel a foto NÃO entrou em nenhum tipo de produto de teste — nem no simples solto recém-criado —,
     com link do Google Drive e com link de outro site (1800 × 1200). E o `DELETE` é recusado por falta de permissão do acesso (403, insufficient_scope): o produto de teste
     vai pra lixeira do Bling (isso o acesso pode). MAS os produtos de teste nasciam INATIVOS — e os que se sabe que gravaram (os do painel, o kit 10x10-AE) são ativos.
   (31/12, 3ª versão) `ativos: true` cria os produtos de teste ATIVOS (ficam à vista no Bling pelos ~2 minutos da rodada e vão pra lixeira no fim), pra tirar essa dúvida; e
     a rodada cria mais um produto simples JÁ COM A FOTO pelo campo do painel ("externa" na criação: o kit novo pode nascer com a foto?).
   O dono, 31/12: "acho q por ser variação, o caminho é diferente. tanto q cada variação tem um identificador próprio" … "até planilha pra variação tem diferente" … "composição".
   ESTA VERSÃO mede, PELO CAMINHO DO PAINEL (o `atualizarImagens` de produção: o "externa" e, se ele não gravar, o oficial), CADA TIPO em separado, em produto recém-criado:
     o produto simples solto · o kit (composição) solto · o pai com variações · a variação com composição · a variação simples — e, numa 2ª família, as variações ANTES do pai
     (a variação só guarda a foto que o pai já tem?). Com `velha` (o id do pai de uma família de teste que sobrou), tenta também nela: o que foi criado há horas grava?
   A cada passo lê todos de volta: quantas fotos cada um tem e se algum campo mudou. No fim apaga o que criou NESTA rodada (a família antiga fica: sai com `limpar`).
   · APAGAR: o `DELETE` direto; recusado, o produto vai antes pra lixeira (`PATCH …/situacoes` com "E") e aí o `DELETE`. O que o Bling respondeu na recusa fica dito
     (`naoApagouPorque`). NUNCA diz que apagou sem conferir: cada SKU termina em `apagou` (não se lê mais, ou está na lixeira — dito) ou em `sobrou`;
   · `limpar`: [ids dos produtos PAI de teste] apaga o que sobrou de rodadas de antes — cada id é LIDO e só é apagado se for mesmo de teste (o SKU "ZZSONDA…-PAI" E o nome
     de teste); as variações saem com ele. Como o acesso não pode apagar de vez, "apagar" aqui acaba sendo mandar pra lixeira do Bling — e fica dito;
   · as variações de teste nascem com EAN de teste (faixa 29, de uso interno: não bate com EAN de produto de verdade); se o Bling recusar a criação com eles, nasce sem, e diz;
   · roda em segundo plano (umas 130 consultas ao Bling, pela fila da conta): a rota começa e depois só mostra o andamento; o andamento também vai pro disco — se o serviço
     reiniciar no meio, a rota diz que a rodada foi interrompida e que pode ter ficado produto "ZZSONDA" no Bling;
   · só o admin, uma por vez; a resposta não leva link de foto nem credencial;
   · TRAVA: só grava foto e apaga o que está em `ids` da família — e ali só entra o pai que ela acabou de criar (ou o antigo, conferido como de teste) e a variação DELE cujo
     SKU é o daquela família; o componente indicado é só lido. */
const fs = require('fs');
const { oQueDisse } = require('./drive-imagens-bling');
const { gravarAtomico } = require('./escrita-atomica');

const MAX_MUDOU = 60;   /* por passo: o que mudou, até aqui; o resto vira "… e mais N" */
const MAX_LIMPAR = 40;
const MARCA = 'TESTE SONDA FOTOS (pode apagar) ';   /* o começo do nome de todo produto de teste */
const SKU_PAI = /^ZZSONDA[0-9A-Z]{6,12}[A-E]-PAI$/;   /* o SKU do pai de teste: o prefixo da rodada, a letra da família e "-PAI" */
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const J = (x) => JSON.stringify(x === undefined ? null : x);
const linksDe = (p) => ((((p && p.midia) || {}).imagens || {}).externas || []).map((x) => x && x.link).filter(Boolean);
const fotosDe = (p) => linksDe(p).length + ((((p && p.midia) || {}).imagens || {}).internas || []).length;
const idDoComp = (c) => (c && ((c.produto && c.produto.id) || (c.componente && c.componente.id))) || null;
/** EAN-13 a partir de 12 dígitos (põe o verificador). Os de teste começam em 29: a faixa 020–029 da GS1 é de uso interno das lojas, nenhuma empresa a recebe. */
const ean13 = (doze) => doze + String((10 - [...doze].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0) % 10) % 10);
/* o Bling RECUSOU (4xx) — diferente de ficar sem resposta (queda, 408, 429, 5xx), em que não se sabe o que aconteceu */
const recusou = (e) => !!e && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;
const idValido = (n) => Number.isSafeInteger(n) && n > 0;
/** É o PAI de um produto de teste da sonda? O SKU ("ZZSONDA…-PAI") E o nome de teste, os dois — produto de verdade não tem nenhum. A situação não decide: com `ativos` a
    própria sonda cria produto ativo, e a rodada interrompida pode deixá-lo assim. Só pra MEDIR não serve o que já está na lixeira (`comLixeira`: pra apagar, serve). */
const deTeste = (p, comLixeira) => !!p && SKU_PAI.test(String(p.codigo || '')) && String(p.nome || '').startsWith(MARCA) && (!!comLixeira || p.situacao !== 'E');

/** O cadastro INTEIRO do produto, campo por campo ("estrutura.tipoEstoque": "V"), menos a foto — que é o que se quer mudar. É o que NÃO pode mudar quando só a foto é mexida.
    A composição vira [[id, quantidade]]; as variações, quantas são. */
function retrato(p) {
  if (!p) return null;
  const r = {}, c = Object.assign({}, p); delete c.midia; delete c.imagemURL;
  if (Array.isArray(c.variacoes)) c.variacoes = c.variacoes.length;
  if (c.estrutura && Array.isArray(c.estrutura.componentes)) c.estrutura = Object.assign({}, c.estrutura, { componentes: c.estrutura.componentes.map((x) => [idDoComp(x), x.quantidade]) });
  const anda = (x, cam) => { if (x && typeof x === 'object' && !Array.isArray(x)) for (const k of Object.keys(x)) anda(x[k], cam ? cam + '.' + k : k); else r[cam] = x; };
  anda(c, ''); return r;
}
/** O que mudou de um retrato pro outro → ['preco: 12.34 → 0', 'estrutura.componentes: [[50,2]] → (sem)', …]; o produto que não se lê mais: ['SUMIU']. */
function mudou(antes, depois) {
  if (!antes) return [];
  if (!depois) return ['SUMIU (não se lê mais no Bling)'];
  const diz = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined ? J(o[k]) : '(sem)');
  return [...new Set(Object.keys(antes).concat(Object.keys(depois)))].filter((k) => diz(antes, k) !== diz(depois, k)).map((k) => k + ': ' + diz(antes, k) + ' → ' + diz(depois, k));
}

/** @param {{ bling: any, rotulo: string, montarCorpo: Function, arquivo?: string, pausaMs?: number }} o */
function criar({ bling, rotulo, montarCorpo, arquivo, pausaMs = Number(process.env.IMAGENS_BLING_PAUSA_MS || 400) }) {
  let estado = null;   /* a rodada (ou a limpeza) de agora ou a última: { rodando, quem, desde, fim?, passos: [], familias: [], apagou?, sobrou? } — sem link nem credencial */
  /* o andamento no disco: se o serviço reiniciar no meio (um deploy), o que a rodada já tinha criado não fica sem registro */
  const guarda = (E) => { if (arquivo) try { gravarAtomico(arquivo, JSON.stringify(E)); } catch (e) { /* o disco não segura a sonda */ } };
  const doDisco = () => { let E; try { E = JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (e) { return null; }
    return E && E.rodando ? Object.assign(E, { rodando: false, interrompida: 'o serviço reiniciou no meio desta rodada (começou ' + E.desde + '): o que ela já tinha criado pode ter ficado no Bling — procure por "ZZSONDA" lá e apague o que achar' }) : E; };

  /* o que o Bling respondeu num erro; `tira`: o link da foto, que não vai na resposta da sonda (o Bling pode repeti-lo na recusa) */
  const dizErro = (e, tira) => { const t = e.status ? 'HTTP ' + e.status + ': ' + J(e.corpo).slice(0, 500) : String(e.message).slice(0, 300); return tira ? t.split(tira).join('(o link da foto)') : t; };
  const ler = async (id) => { try { return await bling.buscarProdutoPorId(id); } catch (e) { if (e.status === 404) return null; throw e; } };
  /* lê a família inteira → { apelido: produto | null } */
  const lerTodos = async (f) => { const r = {}; for (const a of Object.keys(f.ids)) r[a] = await ler(f.ids[a]); return r; };
  /* apaga ou manda pra lixeira UM produto de teste: sempre pelo apelido dentro da família (`f.ids`), nunca por um id solto */
  const pedir = (metodo, f, a, corpo, mais = '') => bling.blingReq(metodo, '/produtos/' + f.ids[a] + mais, corpo);
  /* o produto de teste é INATIVO, e a busca de sempre (`buscarProdutoPorCodigo`) só vê os ativos — visto nas rodadas de 31/12. Aqui a busca vai com `criterio=5` (todos).
     → o id, ou null se o Bling respondeu e não tem; lança se ele não respondeu */
  const achar = async (sku) => { const d = await bling.blingReq('GET', '/produtos?codigo=' + encodeURIComponent(sku) + '&criterio=5&limite=10&pagina=1'), x = ((d && d.data) || []).find((p) => p && String(p.codigo || '').toUpperCase() === sku.toUpperCase()); return x && x.id ? Number(x.id) : null; };

  /* completa `f.ids` com o que dá pra PROVAR que é desta família: as variações que o pai tem agora e os ids que o Bling devolveu na criação — cada um só entra se o SKU
     dele é o desta família. Na família nova, a que tem o SKU de uma que já está na conta é uma RECRIADA (o Bling pode apagar a variação e criar outra, com outro id).
     `paiLido`: o pai, quando quem chama acabou de ler. Não lança — devolve se ficou COMPLETO: false quando o pai ou alguma variação dele não se deixou ler (pode haver
     variação que não entrou). Na família nova isso aparece pelas esperadas que faltam; na antiga não há lista de esperadas, e quem chama tem que parar (Codex, #2678). */
  const identificar = async (f, paiLido) => {
    let completo = true; const cods = new Map(f.candidatas.map((id) => [id, '']));
    try { for (const v of ((paiLido || await ler(f.ids.PAI)) || {}).variacoes || []) if (v && v.id) cods.set(Number(v.id), String(v.codigo || '')); } catch (e) { completo = false;   /* fica com os ids da criação */ }
    const tem = new Set(Object.values(f.ids).map(Number));
    for (const [id, visto] of cods) {
      if (tem.has(id)) continue;
      let cod = visto; if (!cod) { try { cod = String(((await ler(id)) || {}).codigo || ''); } catch (e) { completo = false; continue; } }
      if (!cod.startsWith(f.pre + '-')) continue;
      const a = cod.slice(f.pre.length + 1); f.ids[!f.ids[a] && (f.velha || f.esperadas.includes(a)) ? a : a + ' (recriada, id ' + id + ')'] = id; tem.add(id);
    }
    return completo;
  };

  /* apaga UMA família de teste (o pai e as variações dele) e confere: cada SKU vai pra `E.apagou` ou pra `E.sobrou`. `tira`: o link da foto (não vai na resposta). */
  async function apagar(f, E, tira) {
    await identificar(f);   /* de novo: o Bling pode ter recriado variações, e a leitura que falhou na criação pode responder agora */
    const porque = E.naoApagouPorque = E.naoApagouPorque || [];
    const anota = (como, e) => { const t = como + ' — ' + dizErro(e, tira); if (porque.length < 6 && !porque.includes(t)) porque.push(t); };
    /* 'sim' | 'nao' (não se lê mais) | 'lixeira' (situação Excluído: saiu das listas) | 'nao sei' (a leitura falhou) */
    const vivo = async (a) => { try { const p = await ler(f.ids[a]); return !p ? 'nao' : p.situacao === 'E' ? 'lixeira' : 'sim'; } catch (e) { return 'nao sei'; } };
    const deVez = async (a, como) => { try { await pedir('DELETE', f, a); return null; } catch (e) { anota(como, e); return e; } };
    /* apagar UM, conforme o estado dele (`v`): o que já está na lixeira, só o DELETE; o resto, o DELETE direto e — RECUSADO (4xx) — a lixeira antes e o DELETE de novo.
       Sem resposta não se manda pra lixeira no escuro: o que não apagar aparece em `sobrou` */
    const tenta = async (a, v) => {
      if (v === 'nao') return;
      if (v === 'lixeira') await deVez(a, 'o DELETE do que já está na lixeira');
      else {
        const e = await deVez(a, 'o DELETE');
        if (e && recusou(e)) {
          let foi = false; try { await pedir('PATCH', f, a, { situacao: 'E' }, '/situacoes'); foi = true; } catch (e2) { anota('mandar pra lixeira', e2); }
          if (foi) { await espera(pausaMs); await deVez(a, 'o DELETE do que já está na lixeira'); }
        }
      }
      await espera(pausaMs);
    };
    const filhas = Object.keys(f.ids).filter((a) => a !== 'PAI');
    await tenta('PAI', 'sim');   /* o pai primeiro: as variações costumam ir junto */
    for (const a of filhas) await tenta(a, await vivo(a));
    await tenta('PAI', await vivo('PAI'));   /* há Bling que só apaga o pai depois das variações */
    for (const a of ['PAI'].concat(filhas)) {
      const v = await vivo(a), sku = f.pre + '-' + a;
      if (v === 'nao' || v === 'lixeira') E.apagou.push(sku + (v === 'lixeira' ? ' (na lixeira do Bling)' : '')); else E.sobrou.push(sku + (v === 'nao sei' ? ' (não consegui conferir)' : ''));
    }
    /* a variação que foi criada e a sonda NÃO achou (nem na resposta da criação, nem no pai): não dá pra apagar nem conferir — nunca é dada por apagada */
    for (const a of f.esperadas) if (!f.ids[a]) E.sobrou.push(f.pre + '-' + a + ' (não achei pra apagar: procure no Bling)');
  }

  /* o produto de teste, como o Criar kits monta (o `montarCorpo` de produção), com valores que dá pra ver se sumiram. `o.ativo`: nasce ATIVO (senão, inativo);
     `o.foto`: nasce JÁ COM A FOTO, pelo campo do painel ("externa") */
  const peca = (base, sku, formato, ean, o) => {
    const c = montarCorpo(base, { sku, nome: MARCA + sku, preco: 12.34, vezes: 2, peso: 0.123, altura: 3, largura: 4, profundidade: 5, ean: ean || '' });
    c.situacao = o.ativo ? 'A' : 'I'; c.formato = formato; if (formato !== 'E') delete c.estrutura;
    if (o.foto) c.midia = { imagens: { externa: [{ link: o.foto }] } };
    return c;
  };
  /* o produto solto (formato S ou E, sem variações) ou a família (o pai, formato V e sem EAN — como nos kits do dono — e as variações) — `filhas`: { apelido: 'E' (com
     composição) | 'S' (simples) }; `eans`: { apelido: EAN } ou nada. As variações nascem como as do Criar kits: sem clonar os dados do pai. */
  const corpoDe = (base, pre, formato, filhas, eans, o) => { const pai = peca(base, pre + '-PAI', formato, '', o), as = Object.keys(filhas);
    return as.length ? Object.assign(pai, { variacoes: as.map((a, i) => Object.assign(peca(base, pre + '-' + a, filhas[a], eans && eans[a], o), { variacao: { nome: 'TESTE:' + a, ordem: i + 1, produtoPai: { cloneInfo: false } } })) }) : pai; };

  async function rodar(base, foto, E, velha, ativo) {
    const fams = [], incertas = [], carimbo = String(Date.now()).slice(-8); let nEan = 0;
    /* grava a foto num produto de teste PELO CAMINHO DO PAINEL (a peça de produção): sempre pelo apelido dentro da família, nunca por um id solto */
    const gravar = (f, a) => bling.atualizarImagens(f.ids[a], [foto]);
    const semLink = (t) => String(t).split(foto).join('(o link da foto)');
    const fotosDaFamilia = (f) => { const r = {}; for (const a of Object.keys(f.ids)) r[a] = f.agora[a] ? fotosDe(f.agora[a]) : null; return r; };
    /* um passo: grava a foto no produto `a`, espera, lê a família de volta e diz as fotos de cada um e o que mudou no resto.
       `gravou` é o que a LEITURA DE VOLTA mostra — ESTA foto está no produto? —, não a contagem do painel: o produto que já tinha OUTRA foto segue com 1 mesmo se o Bling
       ignorar o pedido (Codex, #2678). true (está lá) | false (não está, e o Bling respondeu: aceitou sem gravar, ou recusou) | null (NÃO SEI: o pedido ficou sem resposta,
       ou não deu pra ler de volta — as `fotos` dizem o que se vê). O produto que JÁ TINHA esta foto não mede nada: nem é mexido. */
    const passo = async (f, nome, a) => {
      const p = { passo: nome, familia: f.pre, produto: a }; E.passos.push(p);
      if (linksDe(f.agora[a]).includes(foto)) { Object.assign(p, { gravou: null, bling: 'este produto já tinha esta foto antes do passo: nele não dá pra medir (não mexi)', fotos: fotosDaFamilia(f), mudou: [] }); guarda(E); return p; }
      let pedido;   /* 'ok' (o painel deu por gravado) | 'nao' (o Bling aceitou e o painel não viu a foto, ou o Bling recusou) | 'sem' (ficou sem resposta) */
      try { const r = await gravar(f, a); pedido = 'ok'; p.bling = 'gravou, pelo campo "' + r.via + '"'; }
      catch (e) { pedido = e.naoGravou || (e.noPatch && recusou(e)) ? 'nao' : 'sem'; p.bling = e.naoGravou ? semLink(e.message).slice(0, 600) : (pedido === 'nao' ? 'recusou — ' : 'não sei se gravou — ') + dizErro(e, foto); }
      await espera(pausaMs);
      let esta = null;   /* lida de volta, ESTA foto está no produto? null = não deu pra ler */
      try {
        const depois = await lerTodos(f); p.fotos = {}; p.mudou = [];
        for (const x of Object.keys(f.ids)) { p.fotos[x] = depois[x] ? fotosDe(depois[x]) : null; for (const m of mudou(retrato(f.agora[x]), retrato(depois[x]))) p.mudou.push(x + ' — ' + m); }
        if (p.mudou.length > MAX_MUDOU) p.mudou = p.mudou.slice(0, MAX_MUDOU).concat('… e mais ' + (p.mudou.length - MAX_MUDOU) + ' campo(s)');
        esta = linksDe(depois[a]).includes(foto); f.agora = depois;
      } catch (e) { p.leitura = 'não consegui ler de volta: ' + dizErro(e, foto); }
      /* sem a leitura de volta não se afirma nada; com ela: a foto está lá → gravou; não está e o Bling RESPONDEU ao pedido → não gravou; não está e o pedido ficou sem resposta → não sei */
      p.gravou = esta === null ? null : esta ? true : pedido === 'sem' ? null : false;
      if (pedido === 'ok' && esta === false) p.bling = 'o painel deu por gravado (a contagem de fotos bateu), mas ESTA foto não está no produto: o Bling ignorou o pedido';
      if (pedido !== 'ok' && esta) p.bling += ' — mas, lida de volta, a foto ESTÁ no produto';
      guarda(E); return p;
    };
    /* cria o produto (solto ou a família) e identifica as variações. Devolve a família (mesmo incompleta: o que foi criado tem que ser apagado) ou null se não criou. */
    const nasce = async (pre, formato, filhas, oQue, comFoto) => {
      const as = Object.keys(filhas), eans = {}; for (const a of as) eans[a] = ean13('29' + carimbo + String(++nEan).padStart(2, '0'));
      const f = { pre, ids: {}, agora: {}, esperadas: as, candidatas: [], eans }, p = { passo: 'criar ' + oQue + ' (' + pre + ')', familia: pre }; E.passos.push(p);
      /* os corpos montados ANTES de pedir: se a montagem quebrar (é código nosso), a rodada para aqui e vai apagar o que já criou */
      const corpos = (as.length ? [eans, null] : [null]).map((e) => corpoDe(base, pre, formato, filhas, e, { ativo, foto: comFoto ? foto : null })), cria = (i) => bling.blingReq('POST', '/produtos', corpos[i]);
      let r = null, recusa = false;
      try { r = await cria(0); }
      catch (e) {
        recusa = recusou(e); p.bling = dizErro(e, foto);
        /* RECUSOU com os EANs de teste: tenta sem eles — a sonda segue, só não mede o EAN nesta família. (Sem resposta não se tenta de novo: podia criar duas.) */
        if (recusa && corpos.length > 1) try { r = await cria(1); f.eans = {}; recusa = false; p.semEan = 'o Bling recusou a criação com os EANs de teste (' + p.bling + '): criada SEM EAN — nesta família a sonda não mede se o EAN se perde'; } catch (e2) { recusa = recusou(e2); p.bling = dizErro(e2, foto); }
      }
      let id = r && r.data && r.data.id;
      if (r) { p.bling = semLink(oQueDisse(r)) || '(criou, sem aviso)'; f.candidatas = ((((r.data || {}).variations || {}).saved) || []).map((v) => Number(v && v.id)).filter(Boolean); }
      if (!id && !recusa) { try { id = await achar(pre + '-PAI'); } catch (e) { /* segue sem saber */ } }
      /* o Bling não recusou e não confirmou (queda, 5xx): pode ter criado — fica dito em `sobrou`, pelo SKU, pra ser procurado */
      if (!id) { p.aceito = false; if (!recusa) incertas.push(pre + '-PAI (não sei se foi criada: procure no Bling)'); guarda(E); return null; }
      f.ids.PAI = id; fams.push(f); E.familias.push({ sku: pre, ids: f.ids }); p.aceito = true; guarda(E);
      await espera(pausaMs);
      try {
        await identificar(f);
        const faltam = f.esperadas.filter((a) => !f.ids[a]); if (faltam.length) p.leitura = 'não achei no Bling a(s) variação(ões) ' + faltam.join(', ');
        f.agora = await lerTodos(f); p.fotos = fotosDaFamilia(f);
        /* criado já com a foto: ela ficou? (a leitura decide — ESTA foto, não a contagem) */
        if (comFoto) p.nasceuComFoto = linksDe(f.agora.PAI).includes(foto);
        /* os EANs de teste ficaram gravados? Onde o Bling não guardou, a sonda não tem como medir se eles se perdem — e diz */
        const com = Object.keys(f.eans), sem = com.filter((a) => !f.agora[a] || String(f.agora[a].gtin || '') !== f.eans[a]);
        if (com.length) p.eans = sem.length ? 'o Bling NÃO guardou o EAN de teste em ' + sem.join(', ') + ': nessa(s) a sonda não mede se o EAN se perde' : 'os ' + com.length + ' EANs de teste ficaram gravados';
      } catch (e) { p.leitura = (p.leitura ? p.leitura + '; ' : '') + 'não consegui ler a família de volta: ' + dizErro(e, foto); }
      guarda(E); return f;
    };
    /* a família de teste que sobrou de uma rodada de antes (criada há horas): o id do pai é LIDO e só serve se for mesmo de teste. Não é apagada por esta rodada. */
    const antiga = async (id) => {
      const p = { passo: 'achar a família de teste antiga (o pai é o id ' + id + ')', familia: null }; E.passos.push(p); p.aceito = false;
      let pai; try { pai = await ler(id); } catch (e) { p.bling = 'não consegui ler: ' + dizErro(e, foto); guarda(E); return null; }
      if (!deTeste(pai)) { p.bling = pai ? 'o id ' + id + ' não é o pai de uma família de teste da sonda (o SKU, o nome ou a situação não batem): não mexo' : 'o id ' + id + ' não existe no Bling'; guarda(E); return null; }
      const f = { pre: String(pai.codigo).slice(0, -4), ids: { PAI: id }, agora: {}, esperadas: [], candidatas: [], eans: {}, velha: true };
      /* a família inteira ou nada: com variação que não se deixou ler, a medição sairia pela metade sem ninguém saber */
      try { if (!await identificar(f, pai)) throw new Error('alguma variação dela não se deixou ler'); f.agora = await lerTodos(f); } catch (e) { p.bling = 'não consegui ler a família inteira (' + dizErro(e, foto) + '): não mexo nela'; guarda(E); return null; }
      E.familias.push({ sku: f.pre, ids: f.ids, antiga: true }); Object.assign(p, { aceito: true, familia: f.pre, bling: 'é de teste: ' + Object.keys(f.ids).join(', '), fotos: fotosDaFamilia(f) }); guarda(E); return f;
    };
    const TIPOS = { PAI: 'o PAI com variações', E1: 'a variação COM composição', S1: 'a variação simples' };

    try {
      const pre = 'ZZSONDA' + Date.now().toString(36).toUpperCase();
      /* ── o produto simples e o kit, soltos: o painel grava neles todo dia — o controle ── */
      const fa = await nasce(pre + 'A', 'S', {}, 'um produto SIMPLES solto'); if (fa) await passo(fa, 'o produto SIMPLES solto, recém-criado', 'PAI');
      const fb = await nasce(pre + 'B', 'E', {}, 'um KIT (composição) solto'); if (fb) await passo(fb, 'o KIT (composição) solto, recém-criado', 'PAI');
      /* ── a família como o Criar kits cria: o pai primeiro (é a ordem do Copiar as fotos), depois a variação com composição e a simples (a "A COMBINAR" do dono é simples) ── */
      const fc = await nasce(pre + 'C', 'V', { E1: 'E', S1: 'S' }, 'uma família (o pai, uma variação com composição e uma simples)');
      if (fc) for (const a of ['PAI', 'E1', 'S1']) if (fc.ids[a]) await passo(fc, TIPOS[a] + ', recém-criad' + (a === 'PAI' ? 'o' : 'a'), a);
      /* ── outra família: as variações ANTES do pai (a variação só guarda a foto que o pai já tem?) ── */
      const fd = await nasce(pre + 'D', 'V', { E1: 'E', S1: 'S' }, 'outra família, pra gravar nas variações ANTES do pai');
      if (fd) for (const a of ['E1', 'S1']) if (fd.ids[a]) await passo(fd, TIPOS[a] + ', recém-criada, com o pai ainda SEM foto', a);
      /* ── a família antiga: o que foi criado há horas grava? ── */
      const fv = velha ? await antiga(velha) : null;
      if (fv) for (const a of ['PAI', 'E1', 'S1']) if (fv.ids[a]) await passo(fv, TIPOS[a] + ', de uma família criada há horas', a);
      /* ── o produto simples criado JÁ COM A FOTO, pelo campo do painel: o kit novo pode nascer com ela? (só a criação: `nasceuComFoto` diz) ── */
      await nasce(pre + 'E', 'S', {}, 'um produto SIMPLES solto JÁ COM A FOTO (o campo do painel, na criação)', true);
    } finally {
      /* apaga o que criou NESTA rodada — sempre, também se um passo quebrou */
      E.apagou = []; E.sobrou = incertas.slice();
      for (const f of fams) await apagar(f, E, foto);
    }
  }

  /* apaga o que sobrou de rodadas de antes: cada id é lido e só entra se for o pai de um produto de teste (`deTeste`) */
  async function limpar(ids, E) {
    E.apagou = []; E.sobrou = []; E.recusados = [];
    for (const id of ids) {
      let pai; try { pai = await ler(id); } catch (e) { E.sobrou.push('id ' + id + ' (não consegui ler: ' + dizErro(e) + ')'); continue; }
      if (!pai) { E.recusados.push('id ' + id + ': não existe (mais) no Bling'); continue; }
      if (!deTeste(pai, true)) { E.recusados.push('id ' + id + ': não é o pai de um produto de teste da sonda (o SKU, o nome ou a situação não batem) — não mexo'); continue; }
      const f = { pre: String(pai.codigo).slice(0, -4), ids: { PAI: id }, esperadas: [], candidatas: [], velha: true };
      /* as variações saem da leitura do pai que ACABOU de ser feita. Alguma não se deixou ler: não se apaga o pai — sem ele, a variação que ficou não seria mais achada (Codex, #2678) */
      if (!await identificar(f, pai)) { E.sobrou.push(f.pre + '-PAI (não consegui ler todas as variações dele: não apaguei nada desta família — mande de novo)'); continue; }
      E.familias.push({ sku: f.pre, ids: f.ids }); await apagar(f, E); guarda(E);
    }
  }

  /* começa em segundo plano e devolve na hora; o fim (também quando quebra) fica no estado e no disco */
  const comeca = (E, fazer, tira, oQue) => {
    fazer().catch((e) => { const t = String(e.message); E.quebrou = (tira ? t.split(tira).join('(o link da foto)') : t).slice(0, 300); })
      .then(() => { E.rodando = false; E.fim = new Date().toISOString(); guarda(E); console.log('[' + rotulo + ' SONDA] ' + oQue + ' acabou: ' + E.passos.length + ' passo(s), apagou ' + ((E.apagou || []).length) + ', sobrou ' + ((E.sobrou || []).length) + (E.quebrou ? ' — quebrou: ' + E.quebrou : '')); });
    return { st: 200, r: { comecou: true, desde: E.desde } };
  };

  /** A rota (a sessão já conferida pelo módulo). `{ ver: true }` mostra o andamento; `{ componente, link, velha?, ativos? }` começa uma rodada; `{ limpar: [ids] }` apaga o que sobrou. → { st, r } */
  async function rota({ corpo, quem, perfil }) {
    if (perfil !== 'admin') return { st: 403, r: { erro: 'a sonda é só do administrador' } };
    const c = corpo || {}, ocupada = () => (estado && estado.rodando ? { st: 409, r: { erro: 'já tem uma sonda rodando (começou ' + estado.desde + ')' } } : null);
    if (c.ver) return { st: 200, r: estado || doDisco() || { nunca: true } };
    if (c.limpar !== undefined) {
      const ids = Array.isArray(c.limpar) ? [...new Set(c.limpar.map(Number))] : [];
      if (!ids.length || ids.length > MAX_LIMPAR || !ids.every(idValido)) return { st: 400, r: { erro: 'mande em "limpar" a lista dos ids (no Bling) dos produtos PAI de teste pra apagar — até ' + MAX_LIMPAR } };
      const emCurso = ocupada(); if (emCurso) return emCurso;
      const E = estado = { rodando: true, limpando: true, quem, desde: new Date().toISOString(), passos: [], familias: [] }; guarda(E);
      console.log('[' + rotulo + ' SONDA] ' + quem + ' mandou apagar ' + ids.length + ' produto(s) de teste');
      return comeca(E, () => limpar(ids, E), null, 'a limpeza');
    }
    const link = String(c.link || '').trim(), sku = String(c.componente || '').trim(), velha = c.velha === undefined || c.velha === null ? null : Number(c.velha), ativo = c.ativos === true;
    if (!/^https:\/\/[^\s"'<>\\]{8,400}$/.test(link)) return { st: 400, r: { erro: 'mande o link (https) de uma foto pública pra usar no teste' } };
    if (!sku) return { st: 400, r: { erro: 'mande o SKU de um produto simples pra servir de componente do kit de teste (ele só é lido)' } };
    if (velha !== null && !idValido(velha)) return { st: 400, r: { erro: 'em "velha" vai o id (no Bling) do produto PAI de uma família de teste que sobrou' } };
    let base;
    try { const a = await bling.buscarProdutoPorCodigo(sku); if (!a.encontrado) return { st: 400, r: { erro: 'o SKU "' + sku + '" não existe no Bling' } }; base = await bling.buscarProdutoPorId(a.id); }
    catch (e) { return { st: 502, r: { erro: 'o Bling não respondeu direito: ' + String(e.message).slice(0, 200) } }; }
    if (!base || !base.id) return { st: 502, r: { erro: 'não consegui ler o ' + sku + ' no Bling' } };
    /* uma por vez — conferido DEPOIS das leituras: duas que chegam juntas passam pelas leituras, e só uma começa */
    if (ocupada()) return ocupada();
    const E = estado = { rodando: true, quem, desde: new Date().toISOString(), componente: base.codigo, ativos: ativo, passos: [], familias: [] }; guarda(E);
    console.log('[' + rotulo + ' SONDA] ' + quem + ' começou a sonda das fotos (componente ' + base.codigo + (ativo ? ', produtos de teste ATIVOS' : '') + ')');
    return comeca(E, () => rodar(base, link, E, velha, ativo), link, 'a rodada');
  }
  return { rota, estado: () => estado };
}

module.exports = { criar, retrato, mudou, ean13, deTeste };
