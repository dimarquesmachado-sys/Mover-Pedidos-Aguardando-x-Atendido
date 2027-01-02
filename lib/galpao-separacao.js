'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-separacao.js — AS LISTAS DE SEPARAÇÃO DO GALPÃO (05/12/2026 — passos 1+2 do WMS, docs/NORTE-WMS.md)

   O dono (04/12): "a listagem de separação tirada no checkout offline, precisa começar a vir com a localização exata de
   onde tirar o produto … ler a posição, e aí sim ler o produto … E de forma inteligente, nunca aleatória … o ideal é o
   estoquista pegar de onde tem menos primeiro, pq aí vai livrando aquele espaço". E (05/12): "nunca pegar da área
   defeito"; "cria a lista de separação, e daí não deixa 2 pessoas pegarem coisas da mesma lista ao mesmo tempo. Ok
   reservando na posição".

   UMA LISTA (por empresa, no arquivo dela): os pedidos que quem criou recebeu (o que a separação de hoje mostra — quem
   chama monta, com o kit já nos componentes), menos os que já estão em outra lista aberta; uma linha por produto, com a
   quantidade somada e DE ONDE TIRAR:
     · as posições em que o produto está contado NA CONTAGEM DESTA EMPRESA (lib/galpao-estoque), fora a área de defeito
       (`ehDefeito`, da planta — planta que não lê não vira "nenhuma é defeito": a lista não sai), fora as marcadas "não
       tem aqui" que ninguém recontou depois, menos o que outras listas abertas reservaram;
     · da que tem MENOS (o que sobra livre) pra que tem mais; empate, a ordem do endereço; vai pegando até completar;
     · (05/12, passo 3b) a UNIDADE SOLTA antes da 📦 caixa master fechada (o dono: "a separação tira primeiro da unidade
       solta"; "nunca deixar uma caixa master semiaberta") — a master só entra no que a solta não cobre; entre as masters, a
       mesma regra (a que tem menos). A caixa aberta pela separação perde a marca (lib/galpao-estoque) e vira solta;
     · (05/12, passo 3b — b3) a solta NÃO cobre: as 📦 CAIXAS FECHADAS INTEIRAS que cabem no pedido (a master com as peças por
       caixa; a que tem menos primeiro), a solta no resto, e só então ABRIR caixa — a posição que cobre o resto numa caixa só
       vem antes. O dono: "acho melhor pegar 1 cxa fechada + 2 soltas mesmo … senão ele vai pegar as 5 soltas, vai ter q abrir
       a caixa fechada com 10, e no fim deixar 3 na posição das soltas"; "Mas se tivesse 20 soltas, aí pegava das 20 soltas".
       A posição da master guarda só as peças por caixa (`por_caixa`): quantas caixas fechadas e quanto de uma aberta saem do que
       FALTA pegar nela (Codex #1147 — guardado de uma vez, ficava velho depois de um bipe parcial e somava errado no "não tem
       aqui"): as fechadas inteiras são o que falta ÷ por_caixa, e o resto sai de uma caixa aberta;
     · o que não couber fica `sem_posicao` (produto ainda não contado no inventário — a tela mostra o local do Bling).
     · (17/12, passo 6f3 do docs/NORTE-ESTOQUE-INTELIGENTE.md) A 🏠 CASA PRIMEIRO: a casa FIXADA do produto (a decisão do admin —
       `opcoes.casaFixa(chave)` → a posição | null; lib/galpao-casas-fixas) vem antes das outras posições do mesmo tipo (entre as
       soltas, e entre as masters), e o "de onde tem menos" vale depois dela. O norte: "A separação tira SEMPRE da casa, embaixo; a
       empilhadeira só desce a reserva, em lote" — a casa que cobre o pedido não manda ninguém pra reserva. O resto da regra do 3b
       fica: a solta que não cobre ainda puxa as caixas fechadas inteiras, e abrir caixa é o último. Sem casa fixada (ou a que não lê):
       a regra de antes — a separação nunca para por causa da casa.
   A RESERVA é o que as listas ABERTAS ainda não pegaram, posição por posição. A lista fecha quando tudo foi pego (ou dado
   como "não tem aqui"); quem não vai terminar ENCERRA (o que faltou fica "não separado" e deixa de estar reservado).
   CANCELAR só a lista em que nada foi pego. O PEDIDO entra numa lista uma vez só: o de uma lista que não foi cancelada não
   entra em outra — mesmo concluída (o pedido continua na fila do checkout até ser conferido, e listar de novo mandaria
   separar outra vez o que já saiu da posição).
   (06/12) O QUE FALTOU DE UMA LISTA ENCERRADA VOLTA NA PRÓXIMA — o dono: "a lista pode permanecer se já tiver 1 item bipado …
   pq já vai ter dado baixa no WMS. Mas aí, se o funcionário quiser fechar aquela lista, o que não foi bipado tem que sair e ir
   pro espaço dos itens que virão entrar numa nova lista"; "novos itens pode ser que já estejam na mesma posição da lista
   anterior, assim ele passa só 1 vez no local pra pegar". Ver sobraDe.
   O BIPE (bipar): a posição, o produto e quantas — só posição que está na linha daquele produto, e no máximo o que falta
   pegar ali; a peça sai da posição pelo `separar` da contagem (uma contagem da posição, com a foto do Bling da hora, o 🕘
   Histórico — fora do ↩️ Desfazer: ver lib/galpao-estoque). O `envio` da tela é obrigatório: a contagem e a lista reconhecem a
   repetição (a resposta perdida, mandada de novo, não tira duas vezes nem conta duas vezes na lista).
   "NÃO TEM AQUI" (naoTem): o que faltava pegar naquela posição vai pra próxima (a mesma regra), e a posição fica marcada
   pra recontar — sai da conta de onde tirar até alguém contar o produto nela de novo.

   (08/12, passo 7b) O 🛒 CARRINHO DE PICKING (lib/galpao-carrinhos): criada com um carrinho, a lista leva UM PEDIDO POR CAIXA e não
   passa dele — os que voltam (o que faltou de uma encerrada, a diferença de quem mudou) primeiro, depois os da fila, até encher; o
   resto fica pra próxima. Cada pedido leva a caixa dele (`caixa`: CAR-1-03). O carrinho numa lista aberta não entra em outra
   (carrinhosEmUso: a vizinha do galpão pergunta); a lista que fecha o solta. Dividida entre os estoquistas, não.
   (09/12, o 3º passo das ONDAS — lib/galpao-onda) com a MEDIDA dos lugares do carrinho (o cadastro), cada pedido vai num lugar em que
   cabe (o maior no maior); o da fila que não coube fica pra próxima (`nao_couberam`); o pedido com produto sem medida vai pro maior
   lugar livre, marcado (`sem_medida`). O carrinho sem medida nenhuma, como antes.
   (09/12, as RUAS do carrinho) com as ruas em que o carrinho entra (o cadastro), a lista só manda pegar nelas (candidatosDe — também
   o "não tem aqui" e o contado na hora); o pedido da fila que precisa de produto que só está fora delas fica pra próxima
   (`fora_das_ruas`).
   (08/12, passo 7c) O ESTOQUISTA BIPA A CAIXA DEPOIS DO PRODUTO (colocar): as peças pegas vão pra caixa do pedido que ainda leva o
   produto — a caixa errada é recusada; a lista com carrinho só fecha com toda peça pega posta numa caixa (`postos`).
   (12/12, o "NÃO COUBE" — trocarCaixa) a medida é estimativa: o pedido que não coube vai pra outra caixa livre do carrinho, ou fica
   fora da caixa (marcado — a peça fica com ele, e quem separa confirma); a troca fica na lista (`trocas`).
   Arquivo que não lê NÃO vira "sem listas" (quem grava recusa — apagaria as reservas); que não existe = nenhuma lista.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const arquivoExiste = require('./arquivo-existe');   /* (29/12: o disco que falha não é "não existe") */
const path = require('path');
const { chaveSku, porCaixaValida } = require('./galpao-estoque');
const CAR = require('./galpao-carrinhos');   /* (08/12, passo 7b: o código de cada caixa do carrinho) */
const ONDA = require('./galpao-onda');   /* (09/12, o 3º passo das ONDAS: cada pedido num lugar do carrinho em que cabe) */

const MAX_LINHAS = 2000;      /* produtos numa lista (a fila de um dia cheio tem algumas centenas) */
const MAX_PEDIDOS = 5000;
const MAX_PARTES = 3;        /* (06/12, passo 9) a lista dividida entre os estoquistas — o dono: "lá são 3 estoquistas" */
const GUARDAR_DIAS = 30;      /* lista fechada fica esse tempo: o pedido dela não entra em outra (o que fica preso na fila do
                                 checkout mais de um mês é caso pra olhar à mão) */
const MAX_LISTAS = 2000;

const ENVIO_RE = /^[A-Za-z0-9_-]{8,64}$/;
/* só número inteiro (Codex #1137: 1,5 viraria uma reserva que bipe nenhum completa) */
const inteiro = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? v : NaN) : (typeof v === 'string' && /^\s*\d{1,7}\s*$/.test(v) ? Number(v) : NaN));
/* o que falta pegar numa posição: o que a lista manda, menos o pego e o "não tem aqui" (o bipe EM ANDAMENTO que ficou no
   arquivo é acertado antes de qualquer conta — ver acertar) */
const restaDe = (p) => Math.max(0, p.qtd - p.pegou - p.falta);
const idDe = (p) => String(p.id).trim();   /* o id do pedido, como a lista guarda e compara */
/* a posição da 📦 caixa master leva as peças por caixa (passo 3b) — o resto (quantas fechadas, quanto de uma aberta) sai do que
   falta pegar nela */
const caixasDe = (p) => (p.por_caixa ? { por_caixa: p.por_caixa } : Array.isArray(p.caixas) && p.caixas.length ? { caixas: p.caixas.map((c) => Object.assign({}, c)) } : {});   /* (v146: as 📦 caixas com código que a lista escolheu ali) */
/* 23/12 (passo 6g4c do docs/NORTE-ESTOQUE-INTELIGENTE.md — D22, o dono: "pede pra colocar junto sim, é melhor") — A POSIÇÃO COM 📦 CAIXAS
   FECHADAS E SOLTAS do produto (o item `master` com `soltas` — lib/galpao-forma-item). A lista a trata como as duas coisas: as SOLTAS
   dali entram na regra como unidade solta (saem antes de abrir caixa — o dono, 05/12: "a separação tira primeiro da unidade solta") e
   as caixas, como caixa master. A posição da lista guarda `soltas` (quantas das peças dali a lista manda pegar soltas) e
   `soltas_pegou` (quantas já saíram) */
/* o que falta pegar SOLTO na posição; e, de um bipe de `q` peças, quantas saem soltas (a lista manda a solta primeiro) */
const soltasResta = (p) => Math.max(0, Math.min(restaDe(p), (p.soltas || 0) - (p.soltas_pegou || 0)));
const soltasDoBipe = (p, q) => Math.min(q, Math.max(0, (p.soltas || 0) - (p.soltas_pegou || 0)));
/* as soltas que a conta (alocar) mandou pegar em cada posição vão pra posição da lista */
const levarSoltas = (pegar, de) => { for (const x of de) if (x.soltas > 0) { const p = pegar.find((y) => y.endereco === x.endereco); if (p) p.soltas = (p.soltas || 0) + x.soltas; } };
/* (06/12, passo 9 — o dono: "quando tiver 2 estoquistas bipando, dá pra criar lista de separação por estoquista? O sistema vê
   metade pra um, tipo rua A pro Adriano, e metade pra outro pegar na rua B e rua C?"; "Dividir a lista em 1, 2 ou 3 acho legal.
   Pq lá são 3 estoquistas. Daria pra cada um no começo do dia ir pegando um pouco") A LISTA EM PARTES: os mesmos pedidos, uma
   lista só; cada parte é um trecho do galpão na ordem de andar (a posição de começo de cada uma — `partes[i].de`). As posições
   (paradas) divididas por igual, com o corte puxado pra onde a rua muda quando ela muda perto dele. O que ficou fora do WMS (sem
   posição) é da parte 1. (Codex #1158) O "NÃO TEM AQUI" fica com a parte de quem estava procurando — a da posição que não tinha:
   a outra posição pra onde o resto vai (o `parte` dela na lista, quando o trecho dela é de outra parte) e o que ficou sem
   posição (`fora_partes`: { parte: quantas }, a parte 1 fica com o resto do `sem_posicao`). Senão a parte que já tinha acabado
   — e quem estava nela, que já foi embora — ganhava uma parada que ninguém ia ver, e o fora do WMS seria dito a duas pessoas.
   A exceção: a outra posição que já está pra pegar o mesmo produto (falta pegar lá) soma ali, com a parte dela.
   → os começos [{ de }] (uma parte só: []) */
const ruaDe = (end) => String(end).split('-')[0];
function cortarEmPartes(posicoes, n) {
  const ps = Array.from(new Set(posicoes)).sort(), q = Math.min(n, ps.length);
  if (q < 2) return [];
  const comecos = [0], folga = Math.floor(ps.length / (4 * q));   /* (perto: até um quarto da parte — a divisão continua quase por igual) */
  for (let i = 1; i < q; i++) {
    const alvo = Math.floor((i * ps.length) / q);
    let c = alvo;
    for (let dd = 0; dd <= folga; dd++) {   /* (a rua que muda mais perto do corte, sem sair da folga nem passar dos vizinhos) */
      const ok = (j) => j > comecos[comecos.length - 1] && j < ps.length && ruaDe(ps[j]) !== ruaDe(ps[j - 1]);
      if (ok(alvo - dd)) { c = alvo - dd; break; }
      if (ok(alvo + dd)) { c = alvo + dd; break; }
    }
    if (c <= comecos[comecos.length - 1]) c = comecos[comecos.length - 1] + 1;
    if (c >= ps.length) break;
    comecos.push(c);
  }
  return comecos.length < 2 ? [] : comecos.map((i) => ({ de: ps[i] }));
}
/* a parte da posição (1, 2…) — a lista sem partes: 1 */
function parteDe(l, end) {
  let n = 1;
  if (l && Array.isArray(l.partes)) for (let i = 1; i < l.partes.length; i++) if (String(end) >= l.partes[i].de) n = i + 1;
  return n;
}
/* a parte de uma posição da lista: a que ela guardou (o "não tem aqui" de outra parte) ou a do trecho */
const parteDaPosicao = (l, p) => p.parte || parteDe(l, p.endereco);
/* (06/12, b3 2ª parte) a 📦 CAIXA ABERTA pela lista que ainda não foi fechada: na posição da master toda pega (o que falta nela é
   0), o que ela tirou dali que não fecha caixas inteiras (o resto de `pegou` ÷ `por_caixa`) saiu de uma caixa aberta — que
   espera o estoquista dizer quantas tinha e pra onde foram as que sobraram (fecharCaixa). (Codex #1156) Conta o que foi tirado
   DEPOIS da última caixa fechada (`caixa.pegou`): o "não tem aqui" de outra posição que manda mais pra cá abre outra caixa, que
   também espera. → as peças tiradas dela | 0 */
const caixaAbertaDe = (p) => (p.por_caixa >= 2 && restaDe(p) === 0 ? (p.pegou - ((p.caixa && p.caixa.pegou) || 0)) % p.por_caixa : 0);
/* (v123) a 📦 caixa que a lista ABRIU na posição e ainda não fechou — também no meio, antes de pegar tudo dali: o que ela tirou
   depois da última caixa fechada não fecha caixas inteiras */
const abriuCaixa = (p) => p.por_caixa >= 2 && (p.pegou - ((p.caixa && p.caixa.pegou) || 0)) % p.por_caixa !== 0;
/* 07/12 — O FORA DO WMS QUE SE CONTA (o dono: "Se tiver sem WMS, manda o funcionário informar e só depois libera … já faca ele ao
   menos informar o q tem ali"; "primeiro ele conta tudo, e só depois separa retirando as peças"): o que ficou sem posição de um
   produto com SKU e quantidade inteira — quem separa conta o produto na posição onde ele está (realocar) e separa bipando, como o
   resto. A lista só fecha sem ele (talvezConcluir) e, encerrada, ele volta na próxima (sobraDe). A quantidade quebrada (metro,
   quilo…) e o sem SKU continuam como antes: pega como hoje, a lista não espera */
/* 07/12 (Codex #1173) — o item SEM SKU: a separação do checkout (lib/checkout/separacao › montarSeparacaoPorPedido) o manda com o
   SKU '(sem SKU)', pra tela mostrar. Aqui ele é o sem SKU (pega como hoje: não se conta, não se reserva, não trava), não um produto
   com esse código: a lista nova o guarda sem chave (criarLista), e a criada antes disso, com a chave '(SEM SKU)', vale igual */
const SEM_SKU = '(SEM SKU)';
const temSku = (ln) => !!(ln && ln.chave) && ln.chave !== SEM_SKU;
const aContar = (ln) => (temSku(ln) && !ln.fracionada ? ln.sem_posicao : 0);
/* (08/12, passo 7c) a lista com o 🛒 CARRINHO: o que foi pego do produto e ainda não foi posto na caixa de um pedido (`postos`: o
   pedido → quantas peças foram pra caixa dele) — o estoquista bipa a caixa depois do produto */
const postoDe = (ln) => Object.keys(ln.postos || {}).reduce((s, k) => s + (Number(ln.postos[k]) || 0), 0);
const aColocar = (l, ln) => (l && l.carrinho && ln.chave ? Math.max(0, ln.pegar.reduce((s, p) => s + (Number(p.pegou) || 0), 0) - postoDe(ln)) : 0);
/* o fora do WMS da linha em cada parte da lista dividida ([parte 1, parte 2…]): (Codex #1158) o "não tem aqui" deixa o dele na
   parte de quem procurava (`fora_partes`: { parte: quantas }); a parte 1 fica com o resto */
function foraPorParte(l, ln) {
  const fp = ln.fora_partes || {}, r = l.partes.map((x, i) => (i === 0 ? 0 : Number(fp[i + 1]) || 0));
  r[0] = Math.max(0, ln.sem_posicao - r.reduce((a, b) => a + b, 0));
  return r;
}

/* a linha `b` dentro da `a`, do mesmo produto: as peças, os pedidos, as caixas e o que já foi pego somam (Codex #2539: com as duas, a do código velho não se achava mais no bipe) */
function juntarLinhas(a, b) {
  const soma = (x, y) => (Number(x) || 0) + (Number(y) || 0), mapa = (x, y) => { const m = Object.assign({}, x); for (const k of Object.keys(y)) m[k] = soma(m[k], y[k]); return m; };
  a.qtd = Math.round(soma(a.qtd, b.qtd) * 1000) / 1000; a.sem_posicao = soma(a.sem_posicao, b.sem_posicao);
  for (const c of ['por_pedido', 'leva', 'postos', 'fora_partes']) if (b[c]) a[c] = mapa(a[c], b[c]);
  if (b.colocados) a.colocados = (a.colocados || []).concat(b.colocados);
  if (b.fracionada) a.fracionada = true;
  for (const c of ['descricao', 'ean']) if (!a[c] && b[c]) a[c] = b[c];
  for (const p of b.pegar || []) {
    const q = a.pegar.find((x) => x.endereco === p.endereco);
    if (!q) { a.pegar.push(p); continue; }
    for (const c of ['qtd', 'pegou', 'falta', 'soltas', 'soltas_pegou']) if (p[c] != null) q[c] = soma(q[c], p[c]);
    for (const c of ['envios', 'pendentes', 'caixas']) if (p[c]) q[c] = (q[c] || []).concat(p[c]);
  }
}
/* 30/12 — os produtos das listas com o código de hoje (`hoje`: sku → sku). As marcas "não tem aqui" também: a mais nova vale */
function comOsCodigosDeHoje(d, hoje) {
  if (typeof hoje !== 'function') return d;
  for (const id of Object.keys(d.listas)) {
    const l = d.listas[id];
    for (const ln of (l && Array.isArray(l.linhas) ? l.linhas.slice() : [])) {
      if (!ln || !ln.chave) continue;
      const s = hoje(ln.sku), k = chaveSku(s);
      if (k === ln.chave || chaveSku(ln.sku) !== ln.chave) continue;
      const ja = l.linhas.find((x) => x && x.chave === k && Array.isArray(x.pegar));
      if (ja) { juntarLinhas(ja, ln); l.linhas.splice(l.linhas.indexOf(ln), 1); } else Object.assign(ln, { sku: s, chave: k });
    }
  }
  for (const c of Object.keys(d.recontar || {})) {
    const i = c.indexOf('|'), n = i > 0 ? c.slice(0, i + 1) + chaveSku(hoje(c.slice(i + 1))) : c;
    if (n === c) continue;
    if (!d.recontar[n] || String(d.recontar[n].em) < String(d.recontar[c].em)) d.recontar[n] = d.recontar[c];
    delete d.recontar[c];
  }
  return d;
}

/* 30/12 (Codex #2539) — as listas passam pro código de hoje NO ARQUIVO: o código velho que o Bling vai dar a outro produto só solta depois disto (a lista lida mais tarde mandaria pegar o
   outro) → true | lança (não leu, não gravou) */
function gravarCodigosDeHoje(arquivo, hoje) {
  if (!arquivoExiste(arquivo)) return true;
  const txt = fs.readFileSync(arquivo, 'utf8'), d = JSON.parse(txt);
  if (!d || !d.listas || typeof d.listas !== 'object' || Array.isArray(d.listas)) throw new Error('não consegui ler as listas de separação');
  const novo = JSON.stringify(comOsCodigosDeHoje(d, hoje));
  if (novo !== txt) require('./escrita-atomica').gravarAtomico(arquivo, novo);
  return true;
}

/* (02/01/2027, lib/galpao-venda-cancelada › reativar) o pedido `de` das listas de antes passa a se chamar `para`, em tudo o que a lista guarda por pedido (as peças de cada um,
   a caixa, as trocas): pro pedido de verdade, é como se ele nunca tivesse sido separado. Lança se não leu ou não gravou */
const MAPAS_POR_PEDIDO = ['por_pedido', 'leva', 'postos'];   /* { pedido: peças } — e o `pid` de cada bipe na caixa e de cada troca de caixa */
function trocarPedido(arquivo, de, para) {
  if (!arquivoExiste(arquivo)) return;
  const txt = fs.readFileSync(arquivo, 'utf8'), d = JSON.parse(txt), eu = (v) => v != null && String(v).trim() === de;
  if (!d || !d.listas || typeof d.listas !== 'object' || Array.isArray(d.listas)) throw new Error('não consegui ler as listas de separação');
  const andar = (v) => {
    if (Array.isArray(v)) { v.forEach(andar); return; } if (!v || typeof v !== 'object') return;
    for (const k of Object.keys(v)) {
      if (MAPAS_POR_PEDIDO.includes(k) && v[k] && typeof v[k] === 'object') v[k] = Object.fromEntries(Object.entries(v[k]).map(([p, q]) => [p === de ? para : p, q]));
      else if (k === 'pid' && eu(v[k])) v[k] = para; else andar(v[k]);
    }
  };
  for (const id of Object.keys(d.listas)) { const l = d.listas[id]; if (!l || l.estado === 'cancelada') continue; andar(l); for (const p of Array.isArray(l.pedidos) ? l.pedidos : []) if (p && eu(p.id)) p.id = para; }
  const novo = JSON.stringify(d); if (novo !== txt) require('./escrita-atomica').gravarAtomico(arquivo, novo);
}

/* (01/01/2027, lib/galpao-venda-cancelada) as listas não canceladas, só leitura → [lista] (não existe o arquivo: nenhuma) | null (não leu) */
function lerListas(arquivo) {
  try {
    if (!arquivoExiste(arquivo)) return [];
    const d = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    return d && d.listas && typeof d.listas === 'object' && !Array.isArray(d.listas) ? Object.values(d.listas).filter((l) => l && l.estado !== 'cancelada') : null;
  } catch (e) { return null; }
}

function criar(opcoes) {
  const arquivo = opcoes && opcoes.arquivo, estoque = opcoes && opcoes.estoque, ehDefeito = opcoes && opcoes.ehDefeito;
  if (!arquivo || !estoque || typeof estoque.ondeEsta !== 'function' || typeof estoque.separar !== 'function' || typeof estoque.separacaoJaFeita !== 'function'
    || typeof estoque.confirmarSeparacao !== 'function' || typeof ehDefeito !== 'function') {
    throw new Error('galpao-separacao: falta o arquivo, a contagem ou a área de defeito');
  }
  const agoraPadrao = () => Date.now();
  /* 30/12 — o SKU trocado no Bling (lib/galpao-estoque › trocarSku): as listas, o "não tem aqui" e os pedidos que chegam são lidos com o código de hoje */
  const hoje = (sku) => (typeof estoque.skuDeHoje === 'function' ? estoque.skuDeHoje(sku) : sku), chaveDeHoje = (sku) => chaveSku(hoje(sku));
  const iso = (a) => new Date(a == null ? agoraPadrao() : a).toISOString();
  /* (17/12, 6f3) a 🏠 casa fixada do produto `k` (a chave do galpão) → a posição | null — o que não responde direito: sem casa */
  const casaDe = (k) => {
    if (typeof (opcoes && opcoes.casaFixa) !== 'function') return null;
    try { const c = opcoes.casaFixa(k); return typeof c === 'string' && c ? c : null; } catch (e) { return null; }
  };

  function ler() {
    try {
      if (!arquivoExiste(arquivo)) return { listas: Object.create(null), recontar: {} };
      const d = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
      if (!d || !d.listas || typeof d.listas !== 'object' || Array.isArray(d.listas)) return null;
      d.listas = Object.assign(Object.create(null), d.listas);   /* 29/12: o id vem da tela — 'constructor' achava a peça interna do JavaScript em vez de "lista não encontrada" */
      if (!d.recontar || typeof d.recontar !== 'object' || Array.isArray(d.recontar)) d.recontar = {};
      return comOsCodigosDeHoje(d, hoje);
    } catch (e) { return null; }
  }
  function gravar(d, agora) {
    let saem;
    try {
      /* a ABERTA fica sempre (Codex #1137: cortar uma aberta soltaria a reserva e os pedidos dela no meio da separação); da
         FECHADA, a de mais de GUARDAR_DIAS sai, e ficam no máximo MAX_LISTAS, as mais novas */
      const lim = (agora == null ? agoraPadrao() : agora) - GUARDAR_DIAS * 86400000, quando = (l) => Date.parse(l.fechada_em || l.criada_em);
      const todas = Object.keys(d.listas).filter((id) => d.listas[id]);
      const fechadas = todas.filter((id) => d.listas[id].estado !== 'aberta' && quando(d.listas[id]) >= lim)
        .sort((a, b) => quando(d.listas[a]) - quando(d.listas[b])).slice(-MAX_LISTAS);
      /* (Codex #1248, acerto) a fechada com CAIXA OCUPADA do carrinho (peça posta pra um pedido, e a caixa não foi liberada — nem pelo 🔓
         nem pelo checkout: marcarEmbaladas) fica, de qualquer idade: a trava sai dela (caixasPresas) — cortada, a caixa cheia viraria livre */
      const ficam = new Set(fechadas);
      for (const id of todas) if (!ficam.has(id) && d.listas[id].estado !== 'aberta' && caixaOcupada(d.listas[id])) ficam.add(id);
      const listas = {};
      for (const id of todas.filter((x) => d.listas[x].estado === 'aberta' || ficam.has(x))) listas[id] = d.listas[id];
      saem = todas.filter((id) => !listas[id]).map((id) => d.listas[id]);
      d.listas = listas;
      fs.mkdirSync(path.dirname(arquivo), { recursive: true });
      const tmp = arquivo + '.tmp-' + process.pid;
      fs.writeFileSync(tmp, JSON.stringify(d));
      fs.renameSync(tmp, arquivo);
      _indiceSep.delete(arquivo);   /* (o que a aprovação guardou desta versão: separadoDaFila) */
      _totais.delete(d);   /* (Codex #1199, 2ª: o que cada pedido leva e o que foi posto — a conta seguinte vê o que mudou) */
    } catch (e) { return false; }
    /* (Codex #1137) a lista que saiu do arquivo não tem mais bipe pra repetir: a contagem esquece os envios dela que ainda
       guardava (a confirmação que não chegou a gravar) */
    const envios = [];
    for (const l of saem) for (const ln of l.linhas || []) for (const p of ln.pegar || []) for (const x of p.envios || []) if (x && x.e) envios.push(x.e);
    if (envios.length) estoque.confirmarSeparacao(envios);
    return true;
  }
  const ERRO_LER = { ok: false, erro: 'não consegui ler as listas de separação — nada foi mudado' };
  const ERRO_GRAVAR = { ok: false, erro: 'não consegui gravar a lista de separação' };

  /* O BIPE EM ANDAMENTO QUE FICOU NO ARQUIVO (Codex #1137). O bipar grava o em andamento e, na MESMA chamada, a contagem tira
     a peça — nada roda no meio. Achado depois, ele é de uma chamada que não terminou (o processo parou; a lista não gravou o
     fim). A contagem guarda a separação de uma lista até a lista confirmar, então ela responde de verdade: TIROU → vira pego;
     NÃO TIROU → sai (a peça está na posição: volta a faltar pegar ali e a ser reservada; a repetição dele é um bipe novo).
     Toda entrada acerta ANTES de olhar a lista — a reserva, o que falta, o fechar e o cancelar nunca contam com um bipe
     incerto → { ok, mudou, confirmar:[envios que viraram pego] } | { ok:false, erro } (a contagem não leu: não dá pra saber) */
  function acertar(d, agora) {
    const confirmar = [];
    let mudou = false;
    for (const id of Object.keys(d.listas)) {
      const l = d.listas[id];
      let quem = null, tirou = false;
      for (const ln of l.linhas) for (const p of ln.pegar) {
        if (!('pendentes' in p)) continue;
        for (const x of (Array.isArray(p.pendentes) ? p.pendentes : [])) {
          const q = inteiro(x && x.q);
          const fx = x && typeof x.e === 'string' && q > 0 ? estoque.separacaoJaFeita(Object.assign({ endereco: p.endereco, sku: ln.sku, qtd: q, lista: l.id, envio: x.e }, x.caixa ? { caixa: x.caixa, para: x.para || null } : {})) : null;
          if (fx && fx.ok) { p.pegou += q; aposTirar(d, ln, p, q, x.caixa ? 0 : soltasDoBipe(p, q), fx); p.envios = p.envios.concat([Object.assign({ e: x.e, q }, x.em ? { em: x.em } : {}, x.quem ? { quem: x.quem } : {}, x.caixa ? { caixa: x.caixa } : {})]); confirmar.push(x.e); tirou = true; quem = x.quem || quem; }
          else if (fx && /não consegui/.test(fx.erro || '')) return { ok: false, erro: fx.erro };
        }
        delete p.pendentes;
        mudou = true;
      }
      if (tirou) talvezConcluir(l, quem, agora);
    }
    return { ok: true, mudou, confirmar };
  }
  /* lê e acerta; o acerto que mudou algo é gravado já (e a contagem esquece o que virou pego) → { d } | { erro } */
  function lerAcertado(agora) {
    const d = ler(); if (!d) return { erro: ERRO_LER };
    const ac = acertar(d, agora);
    if (!ac.ok) return { erro: { ok: false, erro: ac.erro } };
    if (ac.mudou && gravar(d, agora) && ac.confirmar.length) estoque.confirmarSeparacao(ac.confirmar);
    acertarCaixas(d);   /* (GW05: sempre refeito da contagem de agora — grava junto do que vier depois) */
    return { d };
  }

  const aberta = (l) => !!(l && l.estado === 'aberta');
  /* (v123 — revisão de 08/12: "duas listas reservando e retirando da mesma posição master antes de resolverem a caixa aberta …
     a sobra ficou sem o tratamento esperado de caixa fechada versus unidades soltas") A 📦 CAIXA ABERTA É DE UMA LISTA SÓ:
     enquanto uma lista aberta tem uma caixa aberta numa posição (abriu e não fechou — abriuCaixa), outra lista não tira o mesmo
     produto de lá, nem caixa inteira — a peça que sai no meio sai da caixa dela, ou faz o fechamento dela virar "mexida depois"
     (sem levar as sobras pra posição das soltas). Ela espera a caixa fechar (ou a lista dela ser encerrada).
     → Map('endereço|CHAVE' → { lista, quem }) — `quem`: quem bipou ali por último */
  function caixasAbertas(d) {
    const m = new Map();
    for (const id of Object.keys(d.listas)) {
      const l = d.listas[id];
      if (!aberta(l)) continue;
      for (const ln of l.linhas) for (const p of ln.pegar) if (ln.chave && abriuCaixa(p)) {
        const env = Array.isArray(p.envios) ? p.envios : [], ult = env.length ? env[env.length - 1] : null;
        m.set(p.endereco + '|' + ln.chave, { lista: l.id, quem: (ult && ult.quem) || null });
      }
    }
    return m;
  }
  const caixaDeOutra = (mapa, l, chave, end) => { const x = mapa.get(end + '|' + chave); return x && x.lista !== l.id ? x : null; };
  /* o que as listas abertas ainda não pegaram → Map('endereço|CHAVE' → qtd) */
  /* (23/12, 6g4c — Codex #1625) as SOLTAS que as listas abertas ainda vão pegar em cada posição (a parte solta do reservado): a caixa
     inteira que outra lista reservou numa posição mista não gasta as soltas dela */
  function soltasReservadas(d) {
    const m = new Map();
    for (const id of Object.keys(d.listas)) {
      const l = d.listas[id];
      if (!aberta(l)) continue;
      for (const ln of l.linhas) for (const p of ln.pegar) {
        const r = soltasResta(p); if (!r) continue;
        const c = p.endereco + '|' + ln.chave;
        m.set(c, (m.get(c) || 0) + r);
      }
    }
    return m;
  }
  function reservado(d) {
    const m = new Map();
    for (const id of Object.keys(d.listas)) {
      const l = d.listas[id];
      if (!aberta(l)) continue;
      for (const ln of l.linhas) for (const p of ln.pegar) {
        const r = restaDe(p); if (!r) continue;
        const c = p.endereco + '|' + ln.chave;
        m.set(c, (m.get(c) || 0) + r);
      }
    }
    return m;
  }
  const semPlanoDe = (p) => { if (p.soltas_pegou > 0) p.soltas = p.soltas_pegou; else delete p.soltas; };
  /* (23/12, 6g4c) as soltas que a lista manda pegar na posição `p`, refeitas com a posição como está (`it`, de caixas de `pc`) */
  function refazerSoltas(d, ln, p, it, pc) {
    /* as soltas e as caixas LIVRES de agora (fora o que as outras listas ainda vão pegar ali) e a regra da lista no que falta aqui: a
       solta que cobre, só ela; senão as caixas inteiras que cabem e a solta no resto */
    const chave = p.endereco + '|' + ln.chave, resta = restaDe(p), sIt = Number.isInteger(it.soltas) && it.soltas > 0 ? it.soltas : 0;
    semPlanoDe(p);   /* (o que esta posição ainda esperava solto sai da conta do reservado antes de refazer) */
    const outrasS = (soltasReservadas(d).get(chave) || 0), outrasT = (reservado(d).get(chave) || 0) - resta;
    const s = Math.max(0, sIt - outrasS), cx = Math.floor(Math.max(0, (it.qtd - sIt) - Math.max(0, outrasT - outrasS)) / pc);
    const soltasAgora = s >= resta ? resta : Math.min(s, resta - Math.min(cx, Math.floor(resta / pc)) * pc);
    if (soltasAgora > 0) p.soltas = (p.soltas_pegou || 0) + soltasAgora;
  }
  /* 01/01/2027 (auditoria do GPT, GW05) — A LISTA ACOMPANHA A RECONTAGEM QUE MUDOU A CAIXA. Uma pessoa abriu a lista com 3 caixas de 10 na
     posição; outra recontou 2 de 15. A lista seguia mandando pegar caixa de 10. Toda vez que as listas são lidas, a posição que ainda tem o
     que pegar fica com as peças por caixa que a contagem diz AGORA (e as soltas que ela tem). O que já foi separado não muda: o marco da
     última caixa fechada vai pro que já saiu (nada daquilo é caixa aberta da caixa nova). Não mexe: na caixa que a lista abriu e ainda não
     fechou (quem resolve é o fecharCaixa), nas 📦 caixas com código, na posição que não tem mais o produto, e com a contagem que não leu */
  function acertarCaixas(d) {
    if (typeof estoque.ondeEstao !== 'function') return;
    const alvo = [];
    for (const id of Object.keys(d.listas)) {
      const l = d.listas[id];
      if (aberta(l)) for (const ln of l.linhas) if (ln.chave) for (const p of ln.pegar) if (restaDe(p) && !abriuCaixa(p) && !Array.isArray(p.caixas)) alvo.push({ ln, p });
    }
    if (!alvo.length) return;
    const oe = estoque.ondeEstao(Array.from(new Set(alvo.map((x) => x.ln.sku))));
    if (!oe.ok) return;
    for (const { ln, p } of alvo) {
      const it = (oe.locais[chaveSku(ln.sku)] || []).find((x) => x.endereco === p.endereco);
      if (!it || Array.isArray(it.caixas)) continue;
      const pc = it.master === true ? porCaixaValida(it.por_caixa) : null;
      if (pc === (p.por_caixa >= 2 ? p.por_caixa : null)) continue;
      if (!pc) { delete p.por_caixa; semPlanoDe(p); continue; }
      p.por_caixa = pc; p.caixa = Object.assign({}, p.caixa, { pegou: p.pegou });
      refazerSoltas(d, ln, p, it, pc);
    }
  }
  /* 23/12 (6g4c — Codex #1625) — O BIPE TIROU `q` PEÇAS DA POSIÇÃO `p` (já somadas em `pegou`): o que a lista faz com isso. Quem diz como a
     posição ESTAVA é a contagem (`r.forma` — lib/galpao-estoque › separar), não o que a lista planejou (outra lista, um ➡️ Mover ou uma
     recontagem podem ter mudado a posição depois):
       · 'mista' (caixas fechadas E soltas): NADA do que saiu é "caixa aberta esperando fechar" — o que sobra da caixa aberta ali soma às
         soltas (a contagem). As `q` ficam fora da conta da caixa aberta. Continua de caixa master → as soltas que a lista manda pegar
         ali são refeitas com o que ficou (as que sobraram da caixa aberta entram: o próximo bipe não abre outra caixa à toa); deixou de
         ser (não sobrou caixa fechada, ou acabou) → a posição da lista não é mais de caixa;
       · 'master' (só caixas fechadas): a regra de sempre — tudo entra na conta da caixa aberta; soltas que a lista ainda esperava ali
         não existem mais (saem do plano); a posição que a lista tinha como de peça solta volta a ser de caixa (`por_caixa_antes`);
       · 'solta' (a posição era de peça solta): se ESTA lista tem ali uma caixa aberta esperando fechar (o que ela tirou depois da última
         caixa fechada não fecha caixas inteiras), o que sai agora é do resto dela — entra na conta, como sempre; se não tem, tudo o que
         saiu é peça solta (outra lista abriu a última caixa, ou a posição foi recontada): fica TUDO fora da conta — nunca uma caixa
         aberta que esta lista não abriu —, e a posição da lista deixa de ser de caixa (o que falta ali é peça solta);
       · a resposta de antes desta regra (sem `forma` — o bipe em andamento de antes do deploy): como era.
     "Fora da conta": o marco da última caixa fechada (`caixa.pegou`) anda junto — o que já estava esperando fechar continua esperando */
  function aposTirar(d, ln, p, q, das, r) {
    const forma = r && r.forma;
    const fora = (n) => { if (n > 0 && p.por_caixa >= 2) p.caixa = Object.assign({}, p.caixa, { pegou: ((p.caixa && p.caixa.pegou) || 0) + n }); };
    const semPlano = () => semPlanoDe(p);
    /* (Codex #1625, 5ª) a posição que a lista tinha como de peça solta e que a contagem diz que ERA de caixas fechadas (recontada no meio):
       ela volta a ser de caixa na lista, com as peças por caixa da contagem — o que saiu ANTES deste bipe não foi de caixa aberta */
    /* (Codex #1625, 6ª) o mesmo na posição recontada como MISTA (caixas fechadas e soltas): a lista passa a ter as peças por caixa, pra o que
       sobra de caixa aparecer no plano refeito (e o `fora(q)` abaixo anda o marco a partir daqui) */
    /* (01/01/2027, auditoria do GPT, GW05) e a que a lista tinha com OUTRAS peças por caixa (3 caixas de 10 recontadas como 2 de 15): a conta
       da caixa aberta é a da caixa que estava lá — com a de antes, tirar a caixa de 15 pedia pra fechar uma de 10 que não existe, e tirar 10
       não pedia pra guardar as 5 que sobraram */
    if ((forma === 'master' || forma === 'mista') && r.por_caixa_antes >= 2 && p.por_caixa !== r.por_caixa_antes) { p.por_caixa = r.por_caixa_antes; p.caixa = Object.assign({}, p.caixa, { pegou: p.pegou - q }); }
    if (forma === 'master') { semPlano(); return; }
    if (forma !== 'mista') {
      const esperando = p.por_caixa >= 2 ? (p.pegou - q - ((p.caixa && p.caixa.pegou) || 0)) % p.por_caixa : 0;   /* (antes deste bipe) */
      if (forma === 'solta' && !esperando) { fora(q); delete p.por_caixa; semPlano(); return; }   /* (a posição é de peça solta: o que falta ali também — a tela não manda abrir caixa que não existe) */
      if (das > 0) p.soltas_pegou = (p.soltas_pegou || 0) + das;
      return;
    }
    fora(q);
    if (das > 0) p.soltas_pegou = (p.soltas_pegou || 0) + das;
    const it = r.item, pc = it && it.master === true && Number.isInteger(it.por_caixa) && it.por_caixa >= 2 ? it.por_caixa : null;
    if (!pc) { delete p.por_caixa; semPlano(); return; }   /* (não sobrou caixa fechada, ou acabou: dali pra frente é peça solta) */
    refazerSoltas(d, ln, p, it, pc);
  }
  /* (08/12, passo 7b) os 🛒 carrinhos nas listas ABERTAS → { '<n>': { lista, quem, criada_em } } — um estoquista por carrinho */
  function carrinhosDe(d) {
    const r = {};
    for (const id of Object.keys(d.listas)) { const l = d.listas[id]; if (aberta(l) && l.carrinho) r[l.carrinho.numero] = { lista: l.id, quem: l.quem || null, criada_em: l.criada_em }; }
    return r;
  }
  /* (Codex, revisão de 11/12 — item 4: "o carrinho volta à onda antes da entrega física ao packing"; o dono: "só liberar qdo terminar
     tudo, os produtos das caixas acabarem"; "se o funcionario quiser ir pegar mais uns 5 pedidos, mesmo q tenha coisa no carrinho, ele
     desbloqueia, e o wms trava aquelas posições de endereco no carrinho, designando outras pra outros pedidos") AS CAIXAS PRESAS: a
     lista que fecha não solta as caixas dela sozinha — a caixa com peça posta pra um pedido que AINDA está na fila do checkout
     (`pendentes`: Set dos ids — a fila de agora) fica TRAVADA até o pedido ser finalizado (a embalagem esvaziou ela). O carrinho sai de
     novo com as outras: a lista nova só usa as livres. O 🔓 liberar (quem tirou as peças e levou pra embalagem — liberarCaixas) solta
     antes → { '<n>': [{ caixa, numero, pedido, lista }] } (pela ordem da caixa) */
  function caixasPresas(d, pendentes, prova) {
    const r = {};
    if (!pendentes) return r;
    /* (Codex #1248, 2º acerto) o pedido que SUMIU da fila sem ter passado pelo checkout (cancelado/apagado no Bling — o ciclo o tira do
       manifesto) NÃO libera a caixa: a mercadoria segue lá até alguém dar o 🔓. A prova da baixa (provaDaBaixa — `prova`: a de quem
       chama, pra dizer na resposta quando ela faltou) diz quem de fato saiu pela embalagem */
    const pv = prova || provaDaBaixa();
    for (const id of Object.keys(d.listas)) {
      const l = d.listas[id];
      if (!l || !l.carrinho || aberta(l) || l.estado === 'cancelada') continue;
      for (const x of naEmbalagem(l, pendentes, pv)) (r[l.carrinho.numero] || (r[l.carrinho.numero] = [])).push(x);
    }
    for (const n of Object.keys(r)) r[n].sort((a, b) => a.caixa.localeCompare(b.caixa));
    return r;
  }
  /* (13/12 — Codex, revisão de 13/12, item 2.5: "Diferenciar 'registro válido sem finalizações' de 'não consegui consultar'. Manter
     ocupadas as caixas com conteúdo sem baixa confirmada") A PROVA DA BAIXA — quem o checkout FINALIZOU (`opcoes.finalizados`: função →
     Set dos ids) → { fin: Set | null, falhou }:
       · quem criou as listas não passou a função: não há prova a consultar — vale só a fila de agora, como sempre;
       · ela devolveu o Set: a prova (vazio = ninguém finalizou — um registro válido);
       · ela FALHOU (estourou, ou não devolveu um Set): "não consegui consultar" — que não é "ninguém finalizou" nem "sem prova a
         consultar". O caso: o pedido 101, com peça na CAR-1-01, foi cancelado (saiu da fila sem checkout); com o registro dos
         finalizados sem ler, valia só a fila — a caixa soltava e o 102 entrava nela, por cima da mercadoria do 101. Agora, sem a
         prova, a caixa com peça que ninguém liberou CONTINUA OCUPADA; quem separa segue com as comprovadamente livres (as sem peça e
         as liberadas), e o 🔓 solta a que já foi esvaziada */
  function provaDaBaixa() {
    if (typeof opcoes.finalizados !== 'function') return { fin: null, falhou: false };
    let f;
    try { f = opcoes.finalizados(); } catch (e) { f = undefined; }
    return f instanceof Set ? { fin: f, falhou: false } : { fin: null, falhou: true };
  }
  const SEM_PROVA = 'não consegui ler os pedidos finalizados no checkout: sem a prova da baixa, a caixa com peça continua ocupada';
  /* as caixas da lista FECHADA `l` esperando a embalagem: a do pedido ainda na fila (`pendentes`: Set) com peça posta nela, que ninguém
     liberou (`liberadas`: { caixa: { em, quem } }); fora da fila, a de quem não está provado que saiu pela embalagem (`prova` —
     provaDaBaixa: não está nos finalizados, ou a consulta deles falhou) */
  function naEmbalagem(l, pendentes, prova) {
    const lib = l.liberadas && typeof l.liberadas === 'object' ? l.liberadas : {};
    return (Array.isArray(l.pedidos) ? l.pedidos : []).filter((p) => p && p.caixa && !lib[p.caixa] && (pendentes.has(idDe(p)) || prova.falhou || (prova.fin && !prova.fin.has(idDe(p)))) && postosDoPedido(l, idDe(p)) > 0)
      .map((p) => ({ caixa: p.caixa, numero: p.numero || idDe(p), pedido: idDe(p), lista: l.id }));
  }
  /* (Codex #1248, acerto) a lista fechada tem caixa do carrinho OCUPADA: peça posta pra um pedido, e a caixa não foi liberada */
  const caixaOcupada = (l) => !!(l && l.carrinho && l.estado !== 'cancelada' && Array.isArray(l.pedidos) &&
    l.pedidos.some((p) => p && p.caixa && !(l.liberadas && l.liberadas[p.caixa]) && postosDoPedido(l, idDe(p)) > 0));
  /* (Codex #1248, acerto) A CAIXA QUE O CHECKOUT ESVAZIOU FICA LIBERADA DE VEZ: o pedido finalizado (`opcoes.finalizados`) solta a caixa
     dele — e a soltura fica GRAVADA na lista (`liberadas[caixa] = { em, quem: null, checkout: true }`): o pedido REABERTO no checkout sai
     dos finalizados (lib/checkout/rotas-comuns) e, sem a marca, prenderia de novo a caixa que já recebeu outro pedido. Marca no `d`
     (quem chama grava) → quantas marcou. Sem a lista dos finalizados: nenhuma */
  function marcarEmbaladas(d, agora) {
    const fin = provaDaBaixa().fin;
    if (!fin) return 0;
    let n = 0;
    for (const id of Object.keys(d.listas)) {
      const l = d.listas[id];
      if (!l || !l.carrinho || aberta(l) || l.estado === 'cancelada' || !Array.isArray(l.pedidos)) continue;
      for (const p of l.pedidos) {
        if (!p || !p.caixa || (l.liberadas && l.liberadas[p.caixa]) || !fin.has(idDe(p)) || !(postosDoPedido(l, idDe(p)) > 0)) continue;
        l.liberadas = Object.assign({}, l.liberadas, { [p.caixa]: { em: iso(agora), quem: null, checkout: true } });
        n++;
      }
    }
    return n;
  }
  const textoPresas = (presas) => presas.map((x) => 'caixa ' + x.caixa.slice(-2) + ' → pedido ' + x.numero).join(', ');
  const postosDoPedido = (l, pid) => (Array.isArray(l.linhas) ? l.linhas : []).reduce((s, ln) => s + ((ln && ln.postos && Number(ln.postos[pid])) || 0), 0);
  const conjunto = (ids) => (Array.isArray(ids) ? new Set(ids.filter((x) => x != null).map((x) => String(x).trim())) : null);
  /* (08/12, passo 7c) quanto do produto da linha ainda vai pra caixa do pedido `pid` NESTA lista: o que ela traz pra ele (`leva` — a
     lista de antes do 7c: o `por_pedido`) menos o que já foi posto aqui, e nunca mais do que falta no TODO (Codex #1199): a precisão
     inteira dele (a maior das listas — a mesma conta da trava) menos o que foi posto pra ele em todas as listas. O que voltou de
     uma encerrada já foi, em parte, pra caixa de lá; o pedido que cresceu recebe a diferença na lista dela sem travar a de antes */
  /* (Codex #1199, 2ª) a precisão inteira de cada pedido em cada produto (a maior das listas) e o que foi posto pra ele (a soma), por
     produto e pedido, contados UMA VEZ por leitura do arquivo (`d`) — antes, cada conta varria todas as listas guardadas (até 2.000) e
     a tela das listas ficava quadrática no histórico. Toda gravação esquece (gravar): o que mudou entra na próxima conta */
  const _totais = new WeakMap();
  function totaisDe(d) {
    let m = _totais.get(d);
    if (m) return m;
    m = new Map();
    for (const id of Object.keys(d.listas)) {
      const x = d.listas[id];
      if (!x || x.estado === 'cancelada') continue;
      for (const y of x.linhas) {
        if (!y.chave || !(y.por_pedido || y.postos)) continue;
        for (const pid of new Set(Object.keys(y.por_pedido || {}).concat(Object.keys(y.postos || {})))) {
          const k = y.chave + '|' + pid, t = m.get(k) || { prec: 0, posto: 0 };
          t.prec = Math.max(t.prec, (y.por_pedido && Number(y.por_pedido[pid])) || 0);
          t.posto += (y.postos && Number(y.postos[pid])) || 0;
          m.set(k, t);
        }
      }
    }
    _totais.set(d, m);
    return m;
  }
  function faltaPor(d, ln, pid) {
    const t = totaisDe(d).get(ln.chave + '|' + pid) || { prec: 0, posto: 0 };
    const leva = ln.leva ? Number(ln.leva[pid]) || 0 : (ln.por_pedido && Number(ln.por_pedido[pid])) || 0;
    return Math.max(0, Math.min(t.prec - t.posto, leva - ((ln.postos && Number(ln.postos[pid])) || 0)));
  }
  /* (08/12, passo 7c — Codex #1199) PRA QUAL CAIXA VAI O QUE ESTÁ NA MÃO: as caixas na ordem do carrinho, cada uma com o que o pedido
     dela ainda leva (faltaPor), até acabar o da mão → [{ pedido, caixa, numero, q }]. É o que a tela mostra E o que o bipe da caixa
     põe — na ordem que for bipada, cada caixa recebe o que a tela disse. (12/12, o "não coube") o pedido FORA DA CAIXA (`fora_da_caixa`)
     também recebe: `caixa` null e `fora` — a peça fica com ele (na mão, em cima do carrinho), e quem separa confirma */
  function destinosDe(d, l, ln) {
    let resto = aColocar(l, ln);
    const r = [];
    for (const p of l.pedidos) {
      if (resto <= 0) break;
      if (!p.caixa && !p.fora_da_caixa) continue;
      const q = Math.min(faltaPor(d, ln, idDe(p)), resto);
      if (q > 0) { r.push(Object.assign({ pedido: idDe(p), caixa: p.caixa || null, numero: p.numero, q }, p.caixa ? {} : { fora: true })); resto -= q; }
    }
    return r;
  }
  /* o nome do destino na tela: "caixa 03" | "pedido 117610 (fora da caixa)" */
  const nomeDestino = (x) => (x.caixa ? 'caixa ' + String(x.caixa).slice(-2) : 'pedido ' + x.numero + ' (fora da caixa)');
  /* de onde tirar `qtd` do produto `k` → { ok, pegar:[{ endereco, qtd, por_caixa? }], sem_posicao } | { ok:false, erro, planta? }
     — `por_caixa`: a posição é master com as peças por caixa (no `qtd`, as caixas fechadas inteiras são `qtd` ÷ `por_caixa`, e o
     resto sai de uma caixa aberta) */
  /* as posições de onde se pode tirar o produto `k` agora → { ok, cand:[{ endereco, livre, master, pc }] } | { ok:false, erro, planta? }:
     fora a área de defeito, o "não tem aqui" que ninguém recontou e o reservado por outra lista (`res`). (09/12 — as RUAS do 🛒
     carrinho) com `ruas` (as do cadastro do carrinho da lista), só as posições delas: o carrinho que não entra numa rua não manda
     ninguém lá */
  function candidatosDe(d, k, res, ruas) {
    const oe = estoque.ondeEsta(k), ct = typeof estoque.contagensDe === 'function' ? estoque.contagensDe(k) : { ok: false };
    if (!oe.ok) return { ok: false, erro: oe.erro };
    if (!ct.ok) return { ok: false, erro: ct.erro || 'não consegui ler quando as posições foram contadas' };
    return livresDe(d, k, res, ruas, oe.locais, ct.contagens);
  }
  /* (Codex #1210, 3º) a regra do candidatosDe sobre os locais e as contagens JÁ LIDOS — a onda lê os de todos os produtos de uma vez
     (ondeEstao, contagensDeVarios) e decide com a MESMA regra da lista */
  /* (v146) as 📦 caixas com código que as listas abertas escolheram e ainda não pegaram — a outra lista não escolhe a mesma */
  function caixasReservadas(d) {
    const s = new Set();
    for (const id of Object.keys(d.listas)) {
      const l = d.listas[id];
      if (!aberta(l)) continue;
      for (const ln of l.linhas) for (const p of ln.pegar) if (restaDe(p) && Array.isArray(p.caixas)) for (const c of p.caixas) s.add(c.codigo);
    }
    return s;
  }
  /* (Codex #1222) a lista aberta (fora `menos`) que escolheu a caixa `cxm` e ainda vai pegar nela → { lista, quem } | null */
  function listaDaCaixa(d, cxm, menos) {
    for (const id of Object.keys(d.listas)) {
      const l = d.listas[id];
      if (!aberta(l) || l.id === menos) continue;
      for (const ln of l.linhas) for (const p of ln.pegar) if (restaDe(p) && Array.isArray(p.caixas) && p.caixas.some((c) => c.codigo === cxm)) return { lista: l.id, quem: l.quem || null };
    }
    return null;
  }
  function livresDe(d, k, res, ruas, locais, contagens) {
    const cand = [];
    let resCx = null, resSol = null;
    for (const l of locais) {
      let def;
      try { def = ehDefeito(l.endereco); } catch (e) { def = null; }
      if (def !== true && def !== false) return { ok: false, planta: true, erro: 'a planta do galpão não pôde ser lida — sem saber o que é área de defeito, a lista não sai; chame o suporte' };
      if (def) continue;
      if (ruas && ruas.indexOf(ruaDe(l.endereco)) < 0) continue;
      const marca = d.recontar[l.endereco + '|' + k];
      /* "não tem aqui" que ninguém recontou depois — CONTOU de verdade: mover e separar mexem no item sem recontar (Codex #1137) */
      if (marca && !(String(contagens[l.endereco] || '') > String(marca.em))) continue;
      let livre = l.qtd - (res.get(l.endereco + '|' + k) || 0);
      /* (v146) a posição das 📦 caixas com código: o livre são as caixas que nenhuma lista escolheu (`cx`: { codigo, pecas }) */
      let cx = null;
      if (Array.isArray(l.caixas) && l.caixas.length) {
        resCx = resCx || caixasReservadas(d);
        cx = l.caixas.filter((c) => Number.isInteger(c.pecas) && c.pecas > 0 && !resCx.has(c.codigo));
        livre = Math.min(livre, cx.reduce((t, c) => t + c.pecas, 0));
      }
      /* (23/12, 6g4c) as SOLTAS da posição de caixa master (`sol`): as que há, menos as SOLTAS que as listas abertas ainda vão pegar ali
         (soltasReservadas — a caixa inteira reservada não gasta solta) — só na master com as peças por caixa, sem código, e com a conta
         fechando em caixas inteiras (a que não fecha segue como master de sempre) */
      const pcL = l.master === true && !cx ? porCaixaValida(l.por_caixa) : null;
      const mista = pcL && Number.isInteger(l.soltas) && l.soltas > 0 && l.qtd > l.soltas && (l.qtd - l.soltas) % pcL === 0;
      if (mista && !resSol) resSol = soltasReservadas(d);
      const sol = mista ? Math.min(livre, Math.max(0, l.soltas - (resSol.get(l.endereco + '|' + k) || 0))) : 0;
      if (livre > 0) cand.push(Object.assign({ endereco: l.endereco, livre, master: l.master === true, pc: pcL }, cx ? { cx } : {}, sol > 0 ? { sol } : {}));
    }
    return { ok: true, cand };
  }
  /* (`ruas`: as do carrinho da lista — candidatosDe) */
  function alocar(d, k, qtd, ruas) {
    const cd = candidatosDe(d, k, reservado(d), ruas || null);
    if (!cd.ok) return cd;
    /* (23/12, 6g4c) a posição com caixas fechadas E soltas entra como DUAS: as soltas dela (unidade solta) e as caixas (master) */
    const cand = [];
    for (const c of cd.cand) {
      if (!(c.sol > 0)) { cand.push(c); continue; }
      cand.push({ endereco: c.endereco, livre: c.sol, master: false, pc: c.pc, mista: true });   /* (as peças por caixa vão junto: a posição É de caixa — a tela e a conta da caixa aberta precisam delas) */
      if (c.livre - c.sol > 0) cand.push({ endereco: c.endereco, livre: c.livre - c.sol, master: true, pc: c.pc });
    }
    /* da que tem MENOS pra que tem mais; empate, a ordem do endereço */
    const menos = (a, b) => a.livre - b.livre || (a.endereco < b.endereco ? -1 : a.endereco > b.endereco ? 1 : 0);
    /* (17/12, 6f3) a 🏠 casa fixada antes; depois, de onde tem menos */
    const casa = casaDe(k), daCasa = (c) => (casa && c.endereco === casa ? 0 : 1);
    const ordem = (a, b) => daCasa(a) - daCasa(b) || menos(a, b);
    const soltas = cand.filter((c) => !c.master).sort(ordem), masters = cand.filter((c) => c.master && !c.cx).sort(ordem), comCod = cand.filter((c) => c.cx);
    const pegar = [], deEnd = new Map();
    let falta = qtd;
    /* (uma entrada por posição: a caixa fechada e a aberta da mesma posição vão juntas) */
    const tirar = (c, q) => {
      let p = deEnd.get(c.endereco);
      if (!p) { p = Object.assign({ endereco: c.endereco, qtd: 0 }, c.pc ? { por_caixa: c.pc } : {}); deEnd.set(c.endereco, p); pegar.push(p); }
      p.qtd += q; c.livre -= q; falta -= q;
      if (c.mista) p.soltas = (p.soltas || 0) + q;
    };
    /* (v146) a 📦 caixa com código: inteira (`q` = as peças dela) ou aberta (menos) — fica escolhida na lista */
    const tirarCx = (c, b, q) => {
      tirar(c, q);
      const p = deEnd.get(c.endereco);
      (p.caixas || (p.caixas = [])).push(Object.assign({ codigo: b.codigo, pecas: b.pecas }, q < b.pecas ? { abrir: q } : {}));
    };
    /* 1) a solta não cobre: as caixas fechadas INTEIRAS que cabem no pedido (só a master com as peças por caixa sabe o que é
       uma caixa inteira) */
    if (soltas.reduce((t, c) => t + c.livre, 0) < falta) {
      for (const c of masters) {
        if (!c.pc) continue;
        const n = Math.min(Math.floor(c.livre / c.pc), Math.floor(falta / c.pc));
        if (n > 0) tirar(c, n * c.pc);
      }
    }
    /* 2) a solta, no resto */
    for (const c of soltas) { if (falta <= 0) break; tirar(c, Math.min(c.livre, falta)); }
    /* 3) só então abrir caixa: a posição que cobre o resto de uma vez vem antes (abrir UMA caixa) */
    if (falta > 0) {
      const cobre = (c) => c.livre >= falta;
      const abrir = masters.filter((c) => c.livre > 0).sort((a, b) => (cobre(a) === cobre(b) ? 0 : cobre(a) ? -1 : 1) || ordem(a, b));
      /* (aqui o resto é menos que uma caixa de cada master com as peças por caixa: as inteiras que cabiam já foram no 1) */
      for (const c of abrir) {
        if (falta <= 0) break;
        const q = Math.min(c.livre, falta);
        tirar(c, q);
      }
    }
    /* 4) (v146 — o dono: "o melhor então é começar pela caixa sem etiqueta … e deixa as c etiqueta em estoque pra sair depois") só
       então a 📦 caixa com código: inteiras as que cabem no que falta (a maior primeiro); o resto, de UMA aberta — a menor que cobre
       (sobra menos pra levar pra posição das soltas) */
    if (falta > 0 && comCod.length) {
      const todas = [];
      for (const c of comCod) for (const b of c.cx) todas.push({ c, b });
      const ordem = (a, b) => menos(a.c, b.c) || (a.b.codigo < b.b.codigo ? -1 : 1);
      todas.sort((a, b) => b.b.pecas - a.b.pecas || ordem(a, b));
      for (const x of todas) if (falta > 0 && x.b.pecas <= falta && x.b.pecas <= x.c.livre) { tirarCx(x.c, x.b, x.b.pecas); x.foi = true; }
      if (falta > 0) {
        const ab = todas.filter((x) => !x.foi && x.c.livre >= falta && x.b.pecas > falta).sort((a, b) => a.b.pecas - b.b.pecas || ordem(a, b))[0];
        if (ab) tirarCx(ab.c, ab.b, falta);
      }
    }
    return { ok: true, pegar, sem_posicao: Math.max(0, falta) };
  }
  /* a lista pra quem chama: sem os envios lembrados, com quanto falta pegar em cada posição e no todo */
  /* (06/12) as posições de UNIDADE SOLTA do produto (sem a marca da 📦 master), fora `menos` e a área de defeito: pra onde vão as
     que sobraram da caixa aberta (a tela sugere; o estoquista bipa onde deixou) */
  function soltasDe(sku, menos) {
    const oe = estoque.ondeEsta(sku);
    if (!oe || !oe.ok) return [];
    return oe.locais.filter((x) => {
      if (x.endereco === menos || x.master === true) return false;
      try { return ehDefeito(x.endereco) === false; } catch (e) { return false; }
    }).map((x) => x.endereco);
  }
  function resumoDaLista(l, d) {
    const r = JSON.parse(JSON.stringify(l)), ab = aberta(l), cx = ab && d ? caixasAbertas(d) : null;
    let falta = 0, caixas = 0;
    /* (06/12, passo 9) as partes: o trecho de cada uma, quem pegou, quantas posições e o que falta nela (a caixa aberta dela) */
    const partes = Array.isArray(l.partes) ? l.partes.map((x, i) => ({ n: i + 1, de: x.de, ate: null, quem: x.quem || null, em: x.em || null, posicoes: 0, a_pegar: 0, caixas_abertas: 0, a_contar: 0 })) : null;
    const vistas = new Set();
    let contar = 0;   /* (07/12) o fora do WMS que se conta: a lista não fecha sem ele */
    let colocar = 0;   /* (08/12, passo 7c) o que foi pego e espera a caixa do pedido */
    const dd = d || { listas: { [l.id]: l } };
    for (const ln of r.linhas) {
      /* (08/12, passo 7c) com o 🛒 carrinho: as caixas dos pedidos que levam o produto (a caixa, o número, quanto ainda vai pra ela) e o
         que foi pego e espera caixa */
      if (l.carrinho && ln.chave) { ln.a_colocar = aColocar(l, ln); colocar += ln.a_colocar; }
      if (l.carrinho && ln.chave && ab) {   /* (Codex #1199, 2ª: as caixas e o pra onde vai, só da lista aberta — a fechada não põe mais nada) */
        ln.caixas = r.pedidos.filter((p) => p.caixa && ln.por_pedido && Number(ln.por_pedido[idDe(p)]) > 0)
          .map((p) => ({ caixa: p.caixa, numero: p.numero, falta: faltaPor(dd, ln, idDe(p)) }));
        ln.vai = destinosDe(dd, r, ln).map((x) => Object.assign({ caixa: x.caixa, numero: x.numero, q: x.q }, x.fora ? { pedido: x.pedido, fora: true } : {}));   /* (Codex #1199: o que a tela mostra; 12/12: o fora da caixa — sem caixa, o pedido) */
      }
      delete ln.colocados; delete ln.leva;
      delete ln.por_pedido;
      contar += aContar(ln);
      /* (Codex #1158) o fora do WMS de cada parte: a 1 fica com o que não é das outras */
      if (partes) {
        ln.fora_por_parte = foraPorParte(l, ln);
        if (aContar(ln)) ln.fora_por_parte.forEach((q, i) => { partes[i].a_contar += q; });
      }
      delete ln.fora_partes;
      for (const p of ln.pegar) {
        /* (07/12) quem separou dali e quando (o último bipe): o 👁️ Ver da lista fechada mostra — os envios em si não saem */
        const env = Array.isArray(p.envios) ? p.envios : [], por = Array.from(new Set(env.map((x) => x && x.quem).filter(Boolean)));
        const ult = env.reduce((m, x) => (x && x.em && (!m || x.em > m) ? x.em : m), null);
        if (por.length) p.quem_pegou = por;
        if (ult) p.pegou_em = ult;
        /* (v146) as 📦 caixas com código que a lista escolheu e ainda não saíram (a tela diz quais bipar) */
        if (Array.isArray(p.caixas)) { const foi = new Set(env.map((x) => x && x.caixa).filter(Boolean)); p.caixas = p.caixas.filter((c) => !foi.has(c.codigo)); }
        p.resta = restaDe(p); delete p.envios; delete p.pendentes; falta += p.resta;
        { const sr = soltasResta(p); if (sr > 0) p.soltas_resta = sr; }   /* (23/12, 6g4c: a tela diz "🧩 N soltas" antes das caixas) */
        /* (06/12) a caixa aberta que espera ser fechada (só na lista aberta: a encerrada deixou como estava) */
        const t = ab ? caixaAbertaDe(p) : 0;
        if (t) { p.caixa_aberta = { tirado: t, por_caixa: p.por_caixa, soltas: soltasDe(ln.sku, p.endereco) }; caixas++; }
        /* (v123) a caixa aberta por OUTRA lista onde esta ainda tem o que pegar: a tela segura o produto ali */
        const co = cx && p.resta ? caixaDeOutra(cx, l, ln.chave, p.endereco) : null;
        if (co) p.caixa_de_outra = { quem: co.quem };
        if (partes) {
          const x = partes[(p.parte = parteDaPosicao(l, p)) - 1];
          const k = p.parte + '|' + p.endereco;   /* (a mesma posição pode estar em duas partes: o "não tem aqui" de outra) */
          if (!vistas.has(k)) { vistas.add(k); x.posicoes++; if (!x.ate || p.endereco > x.ate) x.ate = p.endereco; }
          x.a_pegar += p.resta; if (t) x.caixas_abertas++;
        }
      }
    }
    return Object.assign(r, { aberta: ab, a_pegar: falta, caixas_abertas: caixas, a_contar: contar }, l.carrinho ? { a_colocar: colocar } : {}, partes ? { partes } : {});
  }
  /* a lista fecha quando toda posição de toda linha foi pega ou dada como "não tem aqui" — e (06/12) a 📦 caixa que ela abriu foi
     fechada (nunca deixar caixa master semiaberta) — e (07/12) o fora do WMS que se conta foi contado e separado (aContar) — e
     (08/12, passo 7c) com o 🛒 carrinho, cada peça pega foi posta na caixa do pedido dela (aColocar) */
  function talvezConcluir(l, quem, agora) {
    if (l.estado !== 'aberta') return;
    if (l.linhas.every((ln) => !aContar(ln) && !aColocar(l, ln) && ln.pegar.every((p) => restaDe(p) === 0 && !caixaAbertaDe(p)))) Object.assign(l, { estado: 'concluida', fechada_em: iso(agora), fechada_por: quem || null });
  }

  /* (06/12) O QUE FALTOU DE UMA LISTA ENCERRADA, que volta na próxima → [{ chave, sku, descricao, ean, qtd, de: { pedido: qtd } }].
     Por produto: o que os pedidos dela AINDA NA FILA (`pendentes`: os ids da separação de hoje) precisam, menos o que foi pego e
     não serviu aos que já saíram da fila (as peças são iguais: o pego serve primeiro a quem já foi conferido) — e nunca mais do
     que ficou sem pegar nas posições (e, 07/12, o fora do WMS que se conta — abaixo). A lista de antes desta versão (sem
     `por_pedido`): o que ficou sem pegar, se algum pedido dela ainda está
     na fila (fica com o primeiro deles).
     (Codex #1152) O que volta leva a PRECISÃO INTEIRA de cada pedido que ainda está na fila (`de`), nunca o resto repartido pela
     ordem dos pedidos: repartido, o pedido que ficou sem a parte dele na conta perdia a peça na corrente seguinte (701 e 702 com
     1 A cada, 1 pego: o resto ia só no 701; o 701 conferido com a peça pega, o do 702 não voltava mais). A lista seguinte não
     sabe o que foi pego antes, mas não precisa: o que volta dela nunca passa do que ficou sem pegar nas posições dela, e isso já
     é a precisão menos o pego antes.
     (07/12) O FORA DO WMS QUE SE CONTA TAMBÉM VOLTA (aContar): agora ele é contado na posição e separado pela lista — encerrada,
     a lista não o separou. A quantidade quebrada e o sem SKU, não (pega como hoje).
     (08/12, passo 7c — Codex #1199, 3ª) `leva`: o que ELA ainda trazia pra cada pedido (o `leva` dela — a de antes do 7c: o
     `por_pedido` — menos o que ela pôs na caixa dele). É o que a próxima traz: a precisão inteira (`de`) deixaria a próxima levar a
     peça de outra lista aberta do mesmo pedido (a dele de antes, com a diferença encerrada), e aquela não fecharia mais. E o que volta
     nunca passa da soma dessas partes (Codex #1199, 4ª — o acerto): com carrinho, a peça que foi pra caixa de um pedido é dele — o
     outro saiu da fila sem a dele, e o que ficou não ganha outra peça que nenhuma caixa recebe (sem carrinho, as partes são o que
     ela trazia: a conta de antes não muda) */
  function sobraDe(l, pendentes) {
    const r = [];
    for (const ln of l.linhas) {
      const naoPego = ln.pegar.reduce((s, p) => s + restaDe(p), 0) + aContar(ln);
      if (!ln.chave || ln.fracionada || !naoPego) continue;
      const pp = ln.por_pedido && typeof ln.por_pedido === 'object' ? ln.por_pedido : null, de = {}, leva = {};
      const lv = ln.leva && typeof ln.leva === 'object' ? ln.leva : null;
      let q;
      if (pp) {
        let precisa = 0, saiu = 0, partes = 0;
        for (const id of Object.keys(pp)) {
          const v = Number(pp[id]) || 0;
          if (!pendentes.has(id)) { saiu += v; continue; }
          precisa += v;
          if (v > 0) { de[id] = v; leva[id] = Math.max(0, (lv ? Number(lv[id]) || 0 : v) - ((ln.postos && Number(ln.postos[id])) || 0)); partes += leva[id]; }
        }
        const pego = ln.pegar.reduce((s, p) => s + p.pegou, 0);
        q = Math.min(naoPego, Math.max(0, precisa - Math.max(0, pego - saiu)), partes);
      } else {
        const um = l.pedidos.find((p) => pendentes.has(idDe(p)));
        q = um ? naoPego : 0;
        if (q) de[idDe(um)] = leva[idDe(um)] = q;
      }
      if (q > 0) r.push({ chave: ln.chave, sku: ln.sku, descricao: ln.descricao || '', ean: ln.ean || '', qtd: q, de, leva });
    }
    return r;
  }

  /* o mesmo pedido duas vezes na mesma chamada (Codex #1137): somaria os itens dele duas vezes — quem chama errou, recusa (a lista e,
     09/12, a onda) → o erro | null */
  function repetido(pedidos) {
    const vistos = new Set();
    for (const p of pedidos) {
      if (!p || p.id == null || !idDe(p)) continue;
      if (vistos.has(idDe(p))) return { ok: false, erro: 'o pedido ' + idDe(p) + ' veio duas vezes — nada foi criado' };
      vistos.add(idDe(p));
    }
    return null;
  }
  /* (09/12, as ruas do carrinho) o que o pedido precisa de cada produto, em peças → { precisa: Map(chave → peças), quebra: Set(chave) }.
     O produto que ele pede com quantidade quebrada (metro, quilo…) fica com a linha sem posição: vai no `quebra`, não no `precisa`
     (a mesma conta das linhas, no criarLista). Uma conta só pra lista e pra onda (Codex #1210, 3º: a onda decidia por outra) */
  function precisaDoPedido(p) {
    const precisa = new Map(), quebra = new Set();
    for (const it of (Array.isArray(p && p.itens) ? p.itens : [])) {
      const k = it && it.sku != null ? chaveDeHoje(it.sku) : '', bruto = Number(it && it.qtd), q = inteiro(it && it.qtd);
      if (!k || k === SEM_SKU || !(bruto > 0)) continue;
      if (q > 0) precisa.set(k, (precisa.get(k) || 0) + q); else quebra.add(k);
    }
    for (const k of quebra) precisa.delete(k);
    return { precisa, quebra };
  }
  /* CRIAR → { ok, lista } | { ok:false, erro, vazio?, planta? }. `pedidos`: [{ id, numero, marketplace, itens:[{ sku, ean,
     descricao, qtd }] }] (o kit já nos componentes) — os que já estão numa lista aberta ficam de fora. (06/12) `pendentes`: os ids
     de TODOS os pedidos da separação de hoje (sem o filtro de marketplace) — com ele, a lista leva junto o que faltou das
     encerradas (sobraDe) do mesmo marketplace (a de "todos" só numa de "todos"); sem ele, não leva */
  function criarLista(o) {
    const pedidos = Array.isArray(o && o.pedidos) ? o.pedidos.slice(0, MAX_PEDIDOS) : [];
    const agora = o && o.agora != null ? o.agora : agoraPadrao(), quem = String((o && o.quem) || '').slice(0, 60);
    const rep = repetido(pedidos); if (rep) return rep;
    const lr = lerAcertado(agora); if (lr.erro) return lr.erro;
    const d = lr.d;
    const ocupados = new Set();
    for (const id of Object.keys(d.listas)) if (d.listas[id].estado !== 'cancelada') for (const p of d.listas[id].pedidos) ocupados.add(idDe(p));
    const escolhidos = pedidos.filter((p) => p && p.id != null && idDe(p) && !ocupados.has(idDe(p)));
    const mkt = o && o.mkt ? String(o.mkt).slice(0, 30) : null;
    const pend = o && Array.isArray(o.pendentes) ? new Set(o.pendentes.filter((x) => x != null).map((x) => String(x).trim())) : null;
    const sobras = [];
    if (pend) for (const id of Object.keys(d.listas)) {
      const x = d.listas[id];
      if (x.estado !== 'concluida' || !x.encerrada || x.sobra_levada || (mkt && x.mkt !== mkt)) continue;
      const sb = sobraDe(x, pend);
      if (sb.length) sobras.push({ x, sb });
    }
    /* (v124 — revisão de 08/12) O PEDIDO QUE MUDOU DEPOIS DA LISTA: o da fila que já está numa lista e hoje precisa de MAIS de um
       produto do que as listas guardaram pra ele (o maior `por_pedido` dele no produto — a mesma conta da trava,
       separacaoDoPedido), ou de um produto que elas não têm: a DIFERENÇA entra nesta lista — o que já foi separado vale. Não o
       que veio junto de uma encerrada (o resto dele vem por ela; a diferença, na próxima). O produto quebrado e a linha de antes do
       `por_pedido` (não diz de quem é cada peça) não se comparam */
    const deSobra = new Set(); for (const { sb } of sobras) for (const y of sb) for (const k of Object.keys(y.de)) deSobra.add(k);
    const mudaram = [];
    for (const p of pedidos) {
      const pid = p && p.id != null ? idDe(p) : '';
      if (!pid || !ocupados.has(pid) || deSobra.has(pid)) continue;
      const agoraP = composicaoDe(p.itens);
      if (!agoraP) continue;
      const guardado = new Map(), naoCompara = new Set();
      for (const lid of Object.keys(d.listas)) {
        const l = d.listas[lid];
        if (l.estado === 'cancelada') continue;
        const temP = l.pedidos.some((x) => idDe(x) === pid);
        for (const ln of l.linhas) {
          if (!ln.chave) continue;
          const pp = ln.por_pedido && typeof ln.por_pedido === 'object' ? ln.por_pedido : null;
          if (ln.fracionada && (pp ? Number(pp[pid]) > 0 : temP)) { naoCompara.add(ln.chave); continue; }
          if (pp) { if (Number(pp[pid]) > 0) guardado.set(ln.chave, Math.max(guardado.get(ln.chave) || 0, Number(pp[pid]))); } else if (temP) naoCompara.add(ln.chave);
        }
      }
      const dif = [];
      for (const [k, x] of agoraP) { const a = x.qtd - (guardado.get(k) || 0); if (!x.quebrada && !naoCompara.has(k) && a > 0) dif.push({ k, x, a }); }
      if (dif.length) mudaram.push({ p, pid, dif });
    }
    /* (08/12, passo 7b) A LISTA COM O 🛒 CARRINHO (`carrinho`: { numero, caixas } — o do cadastro, lib/galpao-carrinhos): UM PEDIDO
       POR CAIXA e a lista não passa do carrinho (o dono, 08/12). Entram primeiro os que voltam (o que faltou de uma encerrada, a
       diferença de quem mudou), depois os da fila, na ordem dela, até encher; o resto fica pra próxima. O carrinho que está numa
       lista aberta desta empresa não entra em outra (a da vizinha, quem chama confere). Dividida entre os estoquistas, não: o
       carrinho é um só */
    let car = null, dist = null, livresDoCar = null;
    const foraDasRuas = [];
    if (o && o.carrinho != null) {
      const n = inteiro(o.carrinho && o.carrinho.numero), cx = inteiro(o.carrinho && o.carrinho.caixas);
      if (!(n >= 1 && n <= CAR.MAX_CARRINHOS) || !(cx >= 1 && cx <= CAR.MAX_CAIXAS)) return { ok: false, erro: 'carrinho inválido' };
      if (o.partes != null && inteiro(o.partes) > 1) return { ok: false, erro: 'a lista com carrinho não se divide entre os estoquistas — o carrinho é um só' };
      const usa = carrinhosDe(d)[n];
      if (usa) return { ok: false, st: 409, em_uso: usa, erro: 'o carrinho ' + n + ' está numa lista aberta (de ' + (usa.quem || '—') + ') — feche ela ou escolha outro carrinho' };
      /* (Codex, revisão de 11/12 — item 4) as caixas TRAVADAS (esperando a embalagem — caixasPresas) ficam de fora: a lista só usa as
         livres (`livresCx`: os números delas, na ordem do carrinho) */
      /* (as da VIZINHA do galpão — `presasFora`: os códigos; quem chama confere — também: as caixas são do galpão) */
      const doCad = (c) => { const x = CAR.ler(c); return !!x && x.carrinho === n && x.caixa <= cx; };   /* (só as caixas que o carrinho tem hoje) */
      /* (Codex #1248, acerto: as que o checkout esvaziou ficam liberadas de vez — gravadas JÁ: a lista que não sai, 409, não grava — #1249) */
      if (marcarEmbaladas(d, agora) && !gravar(d, agora)) return Object.assign({ st: 500 }, ERRO_GRAVAR);
      const pv = provaDaBaixa();   /* (13/12 — item 2.5: sem a prova da baixa, a caixa com peça continua ocupada; a recusa diz o porquê) */
      const minhas = (caixasPresas(d, pend, pv)[n] || []).filter((x) => doCad(x.caixa));
      const fora = (Array.isArray(o.presasFora) ? o.presasFora : []).filter(doCad).map((c) => CAR.ler(c)).filter((x) => !minhas.some((y) => y.caixa === x.codigo))
        .map((x) => ({ caixa: x.codigo, numero: '(outra empresa)', pedido: null }));
      const presas = minhas.concat(fora), presasCod = new Set(presas.map((x) => x.caixa));
      const livresCx = Array.from({ length: cx }, (_, i) => i + 1).filter((k) => !presasCod.has(CAR.codigo(n, k)));
      if (!livresCx.length) {
        const semProva = pv.falhou && minhas.length > 0;
        return Object.assign({ ok: false, st: 409, presas }, semProva ? { sem_prova: true } : {}, { erro: 'todas as caixas do carrinho ' + n + ' estão esperando a embalagem (' + textoPresas(presas) + ') — ' +
          (semProva ? SEM_PROVA + '. Tente de novo, use outro carrinho ou 🔓 libere as caixas que já foram esvaziadas' : 'finalize os pedidos no checkout ou 🔓 libere as caixas que já foram esvaziadas') });
      }
      const voltam = new Set(deSobra); for (const { pid } of mudaram) voltam.add(pid);
      /* (09/12, as RUAS do carrinho — o dono: "vai q um carrinho é mto grande e nao entre numa rua") com as ruas do cadastro
         (`carrinho.ruas`; null = todas), a lista só manda pegar nelas (alocar), e o pedido da fila que precisa de produto que só
         está FORA delas fica pra próxima lista (`fora_das_ruas`) — somando o que os de antes nesta lista já levam do mesmo produto.
         O produto sem posição no WMS (ou sem o bastante em lugar nenhum) não decide: sai sem posição, como sem o carrinho. O que
         VOLTA (o que faltou de uma encerrada, a diferença de quem mudou) não fica pra trás: fora das ruas, a lista não sai (409) */
      const ruas = o.carrinho.ruas == null ? null : Array.isArray(o.carrinho.ruas) && o.carrinho.ruas.length &&
        o.carrinho.ruas.every((r) => typeof r === 'string' && /^[A-Z]{1,2}$/.test(r)) ? o.carrinho.ruas.slice() : undefined;
      if (ruas === undefined) return { ok: false, erro: 'carrinho inválido' };
      let pode = null, usarPedido = null, conferirVolta = null;
      if (ruas) {
        const res = reservado(d), disp = new Map(), usado = new Map();
        /* (Codex #1209, 2º) a contagem de cada produto se lê só quando um pedido que o pede chega a vez (e uma vez só): ler a fila
           inteira antes era ler o arquivo do estoque duas vezes por produto da fila, pro carrinho de 1 caixa também. A leitura que
           falha (a planta que não lê…) guarda o erro, ninguém mais entra, e a lista não sai (conferirVolta) */
        let erroLer = null;
        /* quanto do produto `k` há livre nas ruas do carrinho e fora delas (o reservado por outra lista, fora) */
        const dispDe = (k) => {
          if (!disp.has(k)) {
            const t = candidatosDe(d, k, res, null);
            if (!t.ok) { erroLer = t; return null; }
            let dentro = 0, fora = 0;
            for (const c of t.cand) { if (ruas.indexOf(ruaDe(c.endereco)) >= 0) dentro += c.livre; else fora += c.livre; }
            disp.set(k, { dentro, fora });
          }
          return disp.get(k);
        };
        /* (Codex #1209, 1º) o produto que fica com a linha FRACIONADA (quantidade quebrada num pedido da lista: metro, quilo…) sai
           sem posição nenhuma — as ruas não decidem por ele: o que o pedido pede quebrado não entra no `precisa` dele, e o que entrou
           quebrado fica de fora pros próximos (`quebrados`) */
        const quebrados = new Set();
        /* `precisa`: Map(chave → peças) → cabe nas ruas, somando o que a lista já leva (`ja`)? (o que não há em lugar nenhum não
           decide: sai sem posição, como sem o carrinho) */
        const nasRuas = (precisa, ja) => {
          for (const [k, q] of precisa) {
            if (erroLer) return false;
            if (quebrados.has(k)) continue;
            const x = dispDe(k);
            if (!x) return false;
            const u = ((ja && ja.get(k)) || 0) + q;
            if (Math.min(u, x.dentro + x.fora) > x.dentro) return false;
          }
          return true;
        };
        const usar = (precisa) => { for (const [k, q] of precisa) usado.set(k, (usado.get(k) || 0) + q); };
        const daVolta = new Map(), precisaDe = new Map(), quebraDe = new Map();
        for (const { sb } of sobras) for (const y of sb) if (y.chave) daVolta.set(y.chave, (daVolta.get(y.chave) || 0) + y.qtd);
        for (const { dif } of mudaram) for (const x of dif) daVolta.set(x.k, (daVolta.get(x.k) || 0) + x.a);
        for (const p of escolhidos) { const x = precisaDoPedido(p); precisaDe.set(idDe(p), x.precisa); quebraDe.set(idDe(p), x.quebra); }
        /* o que VOLTA entra primeiro no que a lista leva; se ele cabe nas ruas, só se sabe depois da fila (um da fila que entra com
           o produto quebrado tira as posições dele) */
        usar(daVolta);
        conferirVolta = () => {
          const cabe = nasRuas(daVolta, null);
          if (erroLer) return erroLer;
          return cabe ? null : { ok: false, st: 409, erro: 'o que volta de listas encerradas (ou de quem mudou) tem produto que só está fora das ruas do carrinho ' + n + ' — use outro carrinho ou crie a lista sem carrinho' };
        };
        /* o da fila: decidido junto com o lugar (lib/galpao-onda › distribuir) — só o que ENTROU conta pro próximo */
        pode = (id) => nasRuas(precisaDe.get(id) || new Map(), usado);
        usarPedido = (id) => { usar(precisaDe.get(id) || new Map()); for (const k of quebraDe.get(id) || []) quebrados.add(k); };
      }
      if (voltam.size > livresCx.length) return { ok: false, st: 409, erro: 'os ' + voltam.size + ' pedidos que voltam de listas encerradas (ou que mudaram) não cabem nas ' + livresCx.length + (livresCx.length < cx ? ' caixas livres' : ' caixas') + ' do carrinho ' + n + ' — crie a lista sem carrinho ou com um maior' };
      /* (09/12, o 3º passo das ONDAS — lib/galpao-onda) com a MEDIDA de algum lugar (o cadastro: `carrinho.medidas`), cada pedido num
         lugar em que cabe: os que voltam, todos; os da fila, na ordem dela, enquanto couberem; o que não coube fica pra próxima
         (`nao_couberam`); o pedido com produto sem medida vai pro maior lugar livre, marcado. Sem medida nenhuma, como antes: um por
         caixa, na ordem */
      const med = livresCx.map((k) => (Array.isArray(o.carrinho.medidas) && o.carrinho.medidas[k - 1]) || null);   /* (item 4: as livres) */
      if (med.some(Boolean)) {
        const porId = new Map(pedidos.filter((p) => p && p.id != null && idDe(p)).map((p) => [idDe(p), p]));
        /* (Codex #1208, 2º) o que VOLTA se mede pelo que ESTA lista leva dele — o que faltou da encerrada (o `leva` da sobra) e a
           diferença de quem mudou —, não pelo pedido inteiro (o que já foi separado não vem de novo). A medida de cada produto, a do
           pedido de agora; o que não leva nada aqui não ocupa espaço */
        const levaVolta = new Map();
        const somar = (pid, k, q) => { if (!(q > 0)) return; const m = levaVolta.get(pid) || new Map(); m.set(k, (m.get(k) || 0) + q); levaVolta.set(pid, m); };
        for (const { sb } of sobras) for (const y of sb) for (const pid of Object.keys(y.leva || {})) somar(pid, y.chave, Number(y.leva[pid]) || 0);
        for (const { pid, dif } of mudaram) for (const x of dif) somar(pid, x.k, x.a);
        const itensQueVoltam = (pid) => {
          const its = ((porId.get(pid) || {}).itens) || [];
          return [...(levaVolta.get(pid) || new Map())].map(([k, q]) => {
            const it = its.find((x) => x && x.sku != null && chaveDeHoje(x.sku) === k && x.dim) || null;
            return { sku: k, qtd: q, dim: it ? it.dim : null };
          });
        };
        dist = ONDA.distribuir({ voltam: [...voltam].map((id) => (levaVolta.has(id) ? { id, itens: itensQueVoltam(id) } : { id, tamanho: ONDA.NADA })),
          fila: escolhidos.map((p) => ({ id: idDe(p), itens: p.itens })), medidas: med, pode, usar: usarPedido });
        if (!dist.ok) return { ok: false, st: 409, erro: 'os ' + voltam.size + ' pedidos que voltam de listas encerradas (ou que mudaram) não cabem juntos nos lugares do carrinho ' + n + ', pela medida — crie a lista sem carrinho ou com outro' };
        const entra = new Set(dist.entram);
        for (let i = escolhidos.length - 1; i >= 0; i--) if (!entra.has(idDe(escolhidos[i]))) escolhidos.splice(i, 1);
        foraDasRuas.push(...dist.fora);
      } else if (ruas) {
        /* (sem medida, com as ruas: a mesma escolha, cada lugar aceita qualquer um — a fila na ordem, até encher, sem o fora das ruas) */
        const sel = ONDA.distribuir({ voltam: [...voltam].map((id) => ({ id, tamanho: ONDA.NADA })), fila: escolhidos.map((p) => ({ id: idDe(p), itens: p.itens })), medidas: med, pode, usar: usarPedido });
        const entra = new Set(sel.entram);
        for (let i = escolhidos.length - 1; i >= 0; i--) if (!entra.has(idDe(escolhidos[i]))) escolhidos.splice(i, 1);
        foraDasRuas.push(...sel.fora);
      } else escolhidos.splice(livresCx.length - voltam.size);
      if (conferirVolta) { const e = conferirVolta(); if (e) return e; }
      car = Object.assign({ numero: n, caixas: cx }, ruas ? { ruas } : {}, presas.length ? { presas: presas.map((x) => x.caixa) } : {});
      livresDoCar = livresCx;
    }
    /* (09/12, as ruas) nenhum da fila tem os produtos nas ruas do carrinho (e nenhum coube, se tem medida) — não é "já estão em
       outra lista" */
    if (!escolhidos.length && !sobras.length && !mudaram.length && foraDasRuas.length) {
      const nc = dist ? dist.nao_couberam.length : 0, nr = foraDasRuas.length;
      return Object.assign({ ok: false, vazio: true, fora_das_ruas: nr }, nc ? { nao_couberam: nc } : {}, {
        erro: (nc ? 'nenhum dos ' + (nr + nc) + ' pedidos da fila serve pro carrinho ' + car.numero + ': ' + nr + ' com produto só fora das ruas dele, ' + nc + ' não ' + (nc === 1 ? 'coube' : 'couberam') + ' nos lugares'
          : (nr === 1 ? 'o pedido da fila tem produto só fora das ruas do carrinho ' : 'os ' + nr + ' pedidos da fila têm produto só fora das ruas do carrinho ') + car.numero) +
          ' — escolha outro carrinho ou crie a lista sem carrinho' });
    }
    /* (09/12) com a medida: nenhum da fila coube nos lugares do carrinho — não é "já estão em outra lista" */
    if (!escolhidos.length && !sobras.length && !mudaram.length && dist && dist.nao_couberam.length) return { ok: false, vazio: true, nao_couberam: dist.nao_couberam.length,
      erro: (dist.nao_couberam.length === 1 ? 'o pedido da fila não coube' : 'nenhum dos ' + dist.nao_couberam.length + ' pedidos da fila coube') + ' nos lugares do carrinho ' + car.numero + ', pela medida — escolha outro carrinho ou crie a lista sem carrinho' };
    if (!escolhidos.length && !sobras.length && !mudaram.length) return { ok: false, vazio: true, erro: pedidos.length ? 'os pedidos da fila já estão em outra lista' : 'nenhum pedido pra separar' };
    const linhas = new Map();
    /* (06/12) de quem é cada peça da linha (o pedido → quanto; o que veio de uma encerrada, com a precisão inteira de cada pedido): o
       que faltou dela, se esta lista também for encerrada (sobraDe) */
    const doPedido = (ln, id, q) => { if (!ln.por_pedido) ln.por_pedido = {}; ln.por_pedido[id] = (ln.por_pedido[id] || 0) + q; };
    /* (08/12, passo 7c — Codex #1199) o que ESTA lista traz pra cada pedido (`leva`): o novo, o que ele pede; o que mudou, só a
       diferença; o que voltou de uma encerrada, o que ela ainda trazia pra ele (sobraDe — 3ª rodada; duas encerradas do mesmo
       pedido somam: cada uma trazia a parte dela). O teto é o que falta no todo (faltaPor). O `por_pedido` guarda a precisão
       inteira (a trava e o que volta contam por ele); a caixa do pedido nesta lista recebe no máximo o que ela traz */
    const levar = (ln, id, q) => { if (!ln.leva) ln.leva = {}; ln.leva[id] = (ln.leva[id] || 0) + q; };
    /* (Codex #1188) o que vem de uma encerrada ou da diferença é a precisão INTEIRA do pedido (não uma parte dela): duas encerradas
       do mesmo pedido (a lista dele e a da diferença) no mesmo produto não somam — vale a maior (somar dava 3 + 5 = 8 pra quem
       precisa de 5, e o 6 de depois não virava diferença) */
    const precisaoInteira = (ln, id, q) => { if (!ln.por_pedido) ln.por_pedido = {}; ln.por_pedido[id] = Math.max(ln.por_pedido[id] || 0, q); };
    for (const { sb } of sobras) for (const x of sb) {
      const ln = linhas.get(x.chave) || { chave: x.chave, sku: x.sku, descricao: '', ean: '', qtd: 0, pegar: [], sem_posicao: 0 };
      ln.qtd += x.qtd;
      if (!ln.descricao && x.descricao) ln.descricao = x.descricao;
      if (!ln.ean && x.ean) ln.ean = x.ean;
      for (const id of Object.keys(x.de)) { precisaoInteira(ln, id, x.de[id]); levar(ln, id, Number(x.leva[id]) || 0); }
      linhas.set(x.chave, ln);
    }
    /* (v124) a diferença do que mudou: só ela a separar, e o pedido com a precisão inteira de agora (como o que vem de uma encerrada —
       a trava conta pelo maior) */
    for (const { pid, dif } of mudaram) for (const { k, x, a } of dif) {
      const ln = linhas.get(k) || { chave: k, sku: x.sku, descricao: '', ean: '', qtd: 0, pegar: [], sem_posicao: 0 };
      ln.qtd += a;
      precisaoInteira(ln, pid, x.qtd); levar(ln, pid, a);
      if (!ln.descricao && x.descricao) ln.descricao = String(x.descricao).slice(0, 200);
      if (!ln.ean && x.ean) ln.ean = x.ean;
      linhas.set(k, ln);
    }
    for (const p of escolhidos) for (const it of (Array.isArray(p.itens) ? p.itens : [])) {
      const bruto = Number(it && it.qtd), q = inteiro(it && it.qtd);
      if (!(bruto > 0)) continue;
      const sku0 = String((it && it.sku) || '').trim(), sku = chaveSku(sku0) === SEM_SKU ? '' : hoje(sku0), k = sku ? chaveSku(sku) : '';
      const c = k || '(sem SKU)';
      const ln = linhas.get(c) || { chave: k, sku: sku || '(sem SKU)', descricao: '', ean: '', qtd: 0, pegar: [], sem_posicao: 0 };
      /* quantidade que não é inteira (metro, quilo…): a linha fica SEM POSIÇÃO — quem separa pega como hoje; reservar ou bipar
         isso deixaria a lista sem fechar (Codex #1137) */
      if (!(q > 0)) ln.fracionada = true;
      ln.qtd = Math.round((ln.qtd + (q > 0 ? q : bruto)) * 1000) / 1000;
      if (q > 0) { doPedido(ln, idDe(p), q); levar(ln, idDe(p), q); }
      if (!ln.descricao && it.descricao) ln.descricao = String(it.descricao).slice(0, 200);
      if (!ln.ean && it.ean) ln.ean = String(it.ean).slice(0, 20);
      linhas.set(c, ln);
    }
    if (!linhas.size) return { ok: false, vazio: true, erro: 'os pedidos não têm itens pra separar' };
    if (linhas.size > MAX_LINHAS) return { ok: false, erro: 'lista grande demais (' + linhas.size + ' produtos) — filtre por marketplace' };
    for (const ln of linhas.values()) {
      if (!ln.chave || ln.fracionada) { ln.sem_posicao = ln.qtd; continue; }
      const a = alocar(d, ln.chave, ln.qtd, car && car.ruas);   /* (09/12: só nas ruas do carrinho) */
      if (!a.ok) return a;
      ln.pegar = a.pegar.map((p) => Object.assign({ endereco: p.endereco, qtd: p.qtd }, caixasDe(p), { pegou: 0, falta: 0, envios: [] }));
      levarSoltas(ln.pegar, a.pegar);   /* (23/12, 6g4c) */
      ln.sem_posicao = a.sem_posicao;
    }
    const em = iso(agora), id = Date.parse(em).toString(36) + Math.random().toString(36).slice(2, 8);
    /* ordem de andar: pela primeira posição de cada linha (as sem posição, no fim) */
    const ord = Array.from(linhas.values()).sort((a, b) => {
      const pa = a.pegar[0] ? a.pegar[0].endereco : '￿', pb = b.pegar[0] ? b.pegar[0].endereco : '￿';
      return pa < pb ? -1 : pa > pb ? 1 : String(a.sku).localeCompare(String(b.sku));
    });
    /* os pedidos: os novos e, de cada encerrada que veio junto, os dela que ainda têm o que pegar (`de`: a lista de onde vieram) */
    const doPed = escolhidos.map((p) => ({ id: idDe(p), numero: p.numero != null ? String(p.numero) : idDe(p), marketplace: p.marketplace || null }));
    for (const { x, sb } of sobras) {
      const ids = new Set(); for (const y of sb) for (const k of Object.keys(y.de)) ids.add(k);
      for (const p of x.pedidos) if (ids.has(idDe(p)) && !doPed.some((q) => q.id === idDe(p))) { const q = Object.assign({}, p, { de: x.id }); delete q.caixa; delete q.fora_da_caixa; doPed.push(q); }   /* (a caixa é da lista de antes; 12/12: o fora da caixa também) */
    }
    for (const { p, pid } of mudaram) if (!doPed.some((q) => q.id === pid)) doPed.push({ id: pid, numero: p.numero != null ? String(p.numero) : pid, marketplace: p.marketplace || null, mudou: true });
    /* (06/12, passo 9) dividida entre os estoquistas: os trechos do galpão */
    const nPartes = inteiro(o && o.partes);
    if (o && o.partes != null && !(nPartes >= 1 && nPartes <= MAX_PARTES)) return { ok: false, erro: 'dividir em 1, 2 ou 3 partes' };
    const partes = nPartes > 1 ? cortarEmPartes([].concat(...ord.map((ln) => ln.pegar.map((p) => p.endereco))), nPartes) : [];
    if (car && !dist) doPed.forEach((p, i) => { p.caixa = CAR.codigo(car.numero, livresDoCar[i]); });   /* (08/12, 7b: a caixa de cada pedido, na ordem — item 4: das livres) */
    if (dist) {   /* (09/12: o lugar em que ele cabe; o sem medida, marcado) */
      const semMedida = new Set(dist.sem_medida);
      doPed.forEach((p) => { p.caixa = CAR.codigo(car.numero, livresDoCar[dist.lugar.get(p.id)]); if (semMedida.has(p.id)) p.sem_medida = true; });
    }
    const l = Object.assign({ id, criada_em: em, quem, mkt, estado: 'aberta', pedidos: doPed, linhas: ord }, car ? { carrinho: car } : {},
      dist && dist.nao_couberam.length ? { nao_couberam: dist.nao_couberam.length } : {},
      foraDasRuas.length ? { fora_das_ruas: foraDasRuas.length } : {},
      !car && o && o.foraDoCarrinho === true ? { fora_do_carrinho: true } : {},   /* (09/12, a onda: os que não cabem em carrinho nenhum — criarOnda) */
      /* 22/12 — 📦 os volumes dos produtos NÃO LERAM quando a lista foi criada (lib/galpao-volume › itensComCaixas, quem chama diz): ela
         pode estar sem a caixa 2+ dos produtos de mais de uma caixa. Fica NA LISTA — quem abrir ela, a qualquer hora, vê o aviso */
      o && o.semVolumes === true ? { sem_volumes: true } : {},
      sobras.length ? { sobras: sobras.map(({ x }) => ({ id: x.id, criada_em: x.criada_em, quem: x.quem || null })) } : {}, partes.length ? { partes } : {});
    talvezConcluir(l, quem, agora);   /* (tudo sem posição: não tem o que reservar nem bipar) */
    d.listas[id] = l;
    for (const { x } of sobras) x.sobra_levada = id;   /* (o que faltou dela foi pra esta: não vai pra outra) */
    if (!gravar(d, agora)) return ERRO_GRAVAR;
    return { ok: true, lista: resumoDaLista(l, d) };
  }

  /* (09/12, o 3º passo das ONDAS, 3ª parte — v137) A ONDA → { ok, listas: [o resumo de cada uma, na ordem], volumosos: [números dos
     carrinhos de volumosos usados], fora: o resumo da lista fora do carrinho | null, esperam, livres } | { ok:false, erro, vazio? }.
     O dono: "já definir quais carrinhos disponíveis pra cada onda … não precisa perguntar pro estoquista. Se tem carrinho cadastrado
     no sistema e tá disponível, pode usar"; "tentar acertar pedidos d uma mesma rua num único carrinho". `carrinhos`: o cadastro
     inteiro ({ numero, caixas, medidas, ruas, volumosos } — lib/galpao-carrinhos); `emUsoFora`: os números dos que estão numa lista
     aberta da vizinha do galpão (quem chama confere). Uma lista por carrinho LIVRE (um estoquista por carrinho), cada uma com
     criarLista — a de depois vê o que as de antes já levaram:
       · o pedido que não serve pra nenhum carrinho comum do cadastro (não cabe sozinho em lugar nenhum dele, ou não tem nas ruas
         dele o livre que precisa) vai pros de VOLUMOSOS; o que não serve pra carrinho nenhum do cadastro vai FORA DO CARRINHO (último
         caso): uma lista sem carrinho só com eles, marcada;
       · pra cada carrinho, a fila na ordem de andar menos, pelas ruas em que os produtos estão (lib/galpao-onda › ordenarPorRuas);
       · o que volta (o que faltou das encerradas, a diferença de quem mudou) vai no primeiro carrinho que o aceita (os que o
         recusaram tentam de novo depois, sem ele); nenhum livre o levou, vai na lista fora do carrinho, se houver uma;
       · o resto espera a próxima onda (o carrinho encheu, não coube, rua, nenhum de volumosos livre).
     A lista que deu errado no meio (não gravou, a planta) pára a onda: as de antes ficam, e a resposta diz o erro */
  function criarOnda(o) {
    const agora = o && o.agora != null ? o.agora : agoraPadrao(), quem = String((o && o.quem) || '').slice(0, 60);
    const pedidos = Array.isArray(o && o.pedidos) ? o.pedidos.slice(0, MAX_PEDIDOS) : [];
    const rep = repetido(pedidos); if (rep) return rep;
    const cad = (Array.isArray(o && o.carrinhos) ? o.carrinhos : []).filter((c) => c && inteiro(c.numero) >= 1 && inteiro(c.caixas) >= 1);
    if (!cad.length) return { ok: false, erro: 'nenhum 🛒 carrinho cadastrado — crie a lista sem carrinho' };
    const medidasDe = (c) => Array.from({ length: c.caixas }, (_, i) => (Array.isArray(c.medidas) && c.medidas[i]) || null);
    const lr = lerAcertado(agora); if (lr.erro) return lr.erro;
    const ocupados = new Set();
    for (const id of Object.keys(lr.d.listas)) if (lr.d.listas[id].estado !== 'cancelada') for (const p of lr.d.listas[id].pedidos) ocupados.add(idDe(p));
    const emUso = carrinhosDe(lr.d), emUsoFora = new Set(((o && o.emUsoFora) || []).map(String));
    /* (Codex, revisão de 11/12 — item 4) o carrinho com TODAS as caixas esperando a embalagem não é livre (o com algumas, é: a lista dele
       usa as outras — criarLista) */
    const pv = provaDaBaixa();   /* (13/12 — item 2.5) */
    const presasAgora = caixasPresas(lr.d, conjunto(o && o.pendentes), pv), presasFora = (o && o.presasFora && typeof o.presasFora === 'object') ? o.presasFora : {};
    const semProva = pv.falhou && Object.keys(presasAgora).length > 0;
    const temLivre = (c) => Array.from({ length: c.caixas }, (_, i) => CAR.codigo(c.numero, i + 1))
      .some((k) => !(presasAgora[c.numero] || []).some((x) => x.caixa === k) && !(Array.isArray(presasFora[c.numero]) && presasFora[c.numero].indexOf(k) >= 0));
    const livres = cad.filter((c) => !emUso[c.numero] && !emUsoFora.has(String(c.numero)) && temLivre(c));
    const fila = pedidos.filter((p) => p && p.id != null && idDe(p) && !ocupados.has(idDe(p)));
    /* (Codex #1210, 1º e 2º) os da chamada que JÁ ESTÃO numa lista não entram na fila, mas vão junto pra lista que leva o que volta
       (enquanto ninguém o levou): é por eles que o criarLista acha o pedido que MUDOU depois da lista (a diferença) e a medida de hoje
       do produto que volta de uma encerrada — sem eles, a diferença nunca saía na onda, e o que volta ia "sem medida" pra qualquer
       lugar */
    const jaEmLista = pedidos.filter((p) => p && p.id != null && idDe(p) && ocupados.has(idDe(p)));
    /* quanto há LIVRE de cada produto em cada rua — a contagem lida UMA vez, com a MESMA regra da lista (livresDe: fora a área de
       defeito, o "não tem aqui" que ninguém recontou e o reservado por outra lista). (Codex #1210, 3º) a presença não basta: o
       pedido de 2 com 1 na A e 10 na J não serve pro carrinho só da A (a lista o recusa), e contado como comum esperava pra sempre */
    const skus = new Set();
    for (const p of fila) for (const k of precisaDoPedido(p).precisa.keys()) skus.add(k);
    const oe = typeof estoque.ondeEstao === 'function' ? estoque.ondeEstao([...skus]) : { ok: false };
    if (!oe.ok) return { ok: false, erro: oe.erro || 'não consegui ler a contagem do galpão' };
    const ct = typeof estoque.contagensDeVarios === 'function' ? estoque.contagensDeVarios([...skus]) : { ok: false };
    if (!ct.ok) return { ok: false, erro: ct.erro || 'não consegui ler quando as posições foram contadas' };
    /* (Codex, revisão de 11/12 — "aproveitamento das ondas": "Um carrinho reservou a última peça disponível em uma rua. Havia saldo em
       outra rua e um segundo carrinho livre capaz de atendê-la, mas ele só foi usado no clique seguinte. Reavaliar os pedidos restantes
       depois de cada reserva") A CONTA REFEITA DEPOIS DE CADA LISTA DA ONDA (avaliar, com as listas de agora): o que ela reservou sai do
       livre, e quem ainda espera é classificado de novo — o comum que só servia pelo livre que a lista de antes levou vai, no mesmo
       clique, pro de volumosos (ou fora do carrinho), como iria no clique seguinte. Os pedidos já numa lista não mudam; e a classe só
       piora (Codex #1257 — abaixo) */
    const comuns = cad.filter((c) => c.volumosos !== true), vols = cad.filter((c) => c.volumosos === true), naLista = new Set();
    const precisa0 = new Map(fila.map((p) => [idDe(p), [...precisaDoPedido(p).precisa]])), tamanho = new Map(fila.map((p) => [idDe(p), ONDA.tamanhoDoPedido(p.itens)]));
    const livreDoSku = new Map(), ruasPed = new Map(), classe = new Map(), ORDEM_CLASSE = { comum: 0, volumoso: 1, fora: 2 };
    const avaliar = (d) => {
      const res = reservado(d);
      livreDoSku.clear();
      for (const k of skus) {
        const t = livresDe(d, k, res, null, oe.locais[k] || [], ct.contagens[k] || {});
        if (!t.ok) return t.planta ? { ok: false, planta: true, erro: 'a planta do galpão não pôde ser lida — sem saber o que é área de defeito, a onda não sai; chame o suporte' } : t;
        const porRua = new Map();
        for (const c of t.cand) porRua.set(ruaDe(c.endereco), (porRua.get(ruaDe(c.endereco)) || 0) + c.livre);
        if (porRua.size) livreDoSku.set(k, porRua);
      }
      for (const p of fila) {
        if (naLista.has(idDe(p))) continue;
        /* o que o pedido precisa (o produto quebrado e o sem nada livre não decidem: a linha dele sai sem posição) e as ruas em que
           cada produto dele tem o que pegar */
        const pr = precisa0.get(idDe(p)).filter(([k]) => livreDoSku.has(k)), t = tamanho.get(idDe(p));
        ruasPed.set(idDe(p), pr.map(([k]) => new Set(livreDoSku.get(k).keys())));
        /* comum, volumoso ou fora, pelo cadastro inteiro (o pedido que serve pra um carrinho comum ocupado espera por ele): SERVE pro
           carrinho o pedido que cabe sozinho num lugar dele E tem o que precisa nas ruas em que ele entra (a conta do criarLista: de cada
           produto, o que ele pede — até o que há — tem que estar livre nelas) — o grande da rua J que só o carrinho grande da rua A
           comportaria não serve pra comum nenhum: vai pro de volumosos (ou fora), não espera pra sempre */
        const nasRuas = (c) => !Array.isArray(c.ruas) || pr.every(([k, q]) => {
          let dentro = 0, tudo = 0;
          for (const [rua, v] of livreDoSku.get(k)) { tudo += v; if (c.ruas.indexOf(rua) >= 0) dentro += v; }
          return Math.min(q, tudo) <= dentro;
        });
        const serve = (cs) => cs.some((c) => ONDA.cabeNoCarrinho(t, medidasDe(c)) && nasRuas(c));
        /* (Codex #1257) a conta refeita só PIORA a classe — comum → volumoso → fora, a ordem em que a onda passa pelos carrinhos: o
           produto que ACABOU sai da conta (a linha dele sai sem posição) e "melhoraria" quem espera (o volumoso viraria comum), mas os
           carrinhos comuns já passaram — ele esperaria, quando o de volumosos de depois o leva, como antes */
        const nova = serve(comuns) ? 'comum' : serve(vols) ? 'volumoso' : 'fora', antes = classe.get(idDe(p));
        classe.set(idDe(p), antes && ORDEM_CLASSE[antes] > ORDEM_CLASSE[nova] ? antes : nova);
      }
      return null;
    };
    const a0 = avaliar(lr.d); if (a0) return a0;
    /* depois de uma lista: as listas de agora (a que acabou de ser gravada junto) → null | o erro */
    const reavaliar = () => { const d = ler(); return d ? avaliar(d) : { ok: false, erro: 'não consegui ler as listas de separação depois de criar uma lista da onda — as já criadas ficaram; crie a onda de novo pro resto' }; };
    const porId = new Map(fila.map((p) => [idDe(p), p])), listas = [], volumosos = [];
    let voltam = true, recusou = null;
    const esperamAgora = () => fila.filter((p) => !naLista.has(idDe(p))).length;
    /* (os que já estão numa lista vão só enquanto o que volta não foi levado: depois, nada deles volta nesta onda — o carrinho
       seguinte não o recusa no meio) */
    const comVolta = (ps) => (voltam ? ps.concat(jaEmLista) : ps);
    const montar = (c) => {
      const cand = fila.filter((p) => !naLista.has(idDe(p)) && classe.get(idDe(p)) === (c.volumosos === true ? 'volumoso' : 'comum')).map((p) => ({ id: idDe(p), ruas: ruasPed.get(idDe(p)) }));
      const ids = ONDA.ordenarPorRuas(cand, Array.isArray(c.ruas) ? c.ruas : null, Math.max(20, c.caixas * 4));
      if (!ids.length && !voltam) return null;
      return criarLista({ pedidos: comVolta(ids.map((id) => porId.get(id))), mkt: o.mkt, pendentes: o.pendentes, quem, agora, semVolumes: o.semVolumes, presasFora: presasFora[c.numero],
        carrinho: { numero: c.numero, caixas: c.caixas, medidas: c.medidas, ruas: c.ruas } });
    };
    /* a lista que deu errado no meio: as de antes ficam, e a resposta diz o erro */
    let fora = null;
    const parou = (r) => (listas.length || fora ? { ok: true, listas, volumosos, fora, esperam: esperamAgora(), livres: livres.length, erro: r.erro } : r);
    /* os comuns, depois os de volumosos (cada um na ordem do número); o que recusou o que volta tenta de novo depois, sem ele */
    const deNovo = [];
    const rodar = (vez) => {
      for (let i = 0; i < vez.length; i++) {
        const c = vez[i], r = montar(c);
        if (!r) continue;
        if (r.ok) {
          listas.push(r.lista); if (c.volumosos === true) volumosos.push(c.numero);
          for (const p of r.lista.pedidos) naLista.add(idDe(p));
          const e = reavaliar(); if (e) return parou(e);
          if (voltam) { voltam = false; vez.splice(i + 1, 0, ...deNovo.splice(0)); }
          continue;
        }
        if (r.vazio) { voltam = false; vez.splice(i + 1, 0, ...deNovo.splice(0)); continue; }
        if (r.st === 409 && voltam && !r.em_uso) { if (!recusou) recusou = r; deNovo.push(c); continue; }   /* (o que volta não serve pra este carrinho) */
        return parou(r);
      }
      return null;
    };
    const p1 = rodar(livres.filter((c) => c.volumosos !== true).concat(livres.filter((c) => c.volumosos === true)));
    if (p1) return p1;
    /* fora do carrinho (último caso): os que não cabem em carrinho nenhum do cadastro — e o que volta, se nenhum carrinho livre o
       levou; aí os que o recusaram fazem a lista deles, agora sem ele (a fila não espera por ele) */
    const foraPed = fila.filter((p) => classe.get(idDe(p)) === 'fora');
    if (foraPed.length) {
      const levou = voltam;
      const r = criarLista({ pedidos: comVolta(foraPed), mkt: o.mkt, pendentes: o.pendentes, quem, agora, foraDoCarrinho: true, semVolumes: o.semVolumes });
      if (r.ok) {
        fora = r.lista; for (const p of r.lista.pedidos) naLista.add(idDe(p));
        if (levou) { voltam = false; const e = reavaliar(); if (e) return parou(e); const p2 = rodar(deNovo.splice(0)); if (p2) return p2; }
      } else if (!r.vazio) return parou(r);
    }
    const esperam = esperamAgora();
    if (listas.length || fora) return { ok: true, listas, volumosos, fora, esperam, livres: livres.length };
    if (recusou) return recusou;
    if (!fila.length) return { ok: false, vazio: true, erro: pedidos.length ? 'os pedidos da fila já estão em outra lista' : 'nenhum pedido pra separar' };
    if (!livres.length) return Object.assign({ ok: false, vazio: true, esperam }, semProva ? { sem_prova: true } : {}, { erro: semProva
      ? 'nenhum 🛒 carrinho livre agora (em lista aberta, ou com as caixas esperando a embalagem) — ' + SEM_PROVA + '. Tente de novo, 🔓 libere as caixas que já foram esvaziadas ou crie a lista sem carrinho'
      : 'nenhum 🛒 carrinho livre agora — os do cadastro estão em listas abertas: feche uma, ou crie a lista sem carrinho' });
    return { ok: false, vazio: true, esperam, erro: (esperam === 1 ? 'o pedido da fila não serve' : 'nenhum dos ' + esperam + ' pedidos da fila serve') + ' pros carrinhos livres agora (pelas ruas, pela medida ou por ser volumoso) — espera o carrinho que serve, ou crie a lista sem carrinho' };
  }

  const fechadaErro = (l) => ({ st: 409, erro: 'essa lista já foi ' + (l.estado === 'cancelada' ? 'cancelada' : l.encerrada ? 'encerrada' : 'concluída') });
  /* a linha e a posição de um pedido de bipe/"não tem aqui" → { l, ln, p } | { erro, st }. `mesmoFechada`: o bipe que se
     repete depois de a lista fechar (a resposta do último se perdeu) ainda acha a posição dele */
  function achar(d, o, mesmoFechada) {
    const l = d.listas[String((o && o.id) || '')];
    if (!l) return { st: 404, erro: 'essa lista de separação não existe (ou já saiu do arquivo)' };
    if (!aberta(l) && !mesmoFechada) return fechadaErro(l);
    const k = chaveDeHoje(o && o.sku), ln = l.linhas.find((x) => x.chave && x.chave === k);
    if (!ln) return { st: 400, erro: 'esse produto não está nesta lista' };
    const end = String((o && o.endereco) || ''), p = ln.pegar.find((x) => x.endereco === end);
    if (!p) return { st: 400, fora_da_lista: true, erro: 'a lista não manda separar ' + ln.sku + ' de ' + (end || '(sem posição)') + (ln.pegar.length ? ' — as posições dele: ' + ln.pegar.map((x) => x.endereco).join(', ') : '') };
    return { l, ln, p };
  }

  /* BIPAR → o resultado do `separar` da contagem + { lista } | { ok:false, erro, st } */
  function bipar(o) {
    const agora = o && o.agora != null ? o.agora : agoraPadrao(), envio = o && o.envio, q = inteiro(o && o.qtd);
    if (typeof envio !== 'string' || !ENVIO_RE.test(envio)) return { ok: false, st: 400, erro: 'envio inválido' };
    if (!Number.isInteger(q) || q < 1) return { ok: false, st: 400, erro: 'quantidade inválida (número inteiro, pelo menos 1)' };
    const lr = lerAcertado(agora); if (lr.erro) return Object.assign({ st: 500 }, lr.erro);
    const d = lr.d, a = achar(d, o, true);
    if (a.erro) return Object.assign({ ok: false, st: a.st, erro: a.erro }, a.fora_da_lista ? { fora_da_lista: true } : {});
    const { l, ln, p } = a, ja = p.envios.find((x) => x && x.e === envio);
    /* o bipe que a lista JÁ contou não passa de novo pela contagem (Codex #1137, P1): a contagem esquece o envio assim que a
       lista confirma — passada ela, a repetição tiraria a peça de novo. Responde o de antes, sem mexer (também o em andamento
       que o acerto achou tirado: virou pego) */
    if (ja) {
      if (ja.q !== q) return { ok: false, st: 400, erro: 'este envio já foi usado em outro bipe — atualize a lista e bipe de novo' };
      const oe = estoque.ondeEsta(ln.sku);
      return Object.assign({ ok: true, repetido: true, separado: q }, oe.ok ? { locais: oe.locais } : {}, { lista: resumoDaLista(l, d) });
    }
    /* (06/12 — o dono: "to c medo q de erro, bipando ao mesmo tempo") A LISTA MUDOU POR TRÁS: outra pessoa na mesma lista (a mesma
       parte, a lista inteira) separou daqui antes, ou fechou a lista. A recusa leva a lista de AGORA (a tela se atualiza: com a
       de antes, ela continuava pedindo o que não dá mais) e quem separou (`por`) — e o quanto ainda dá (`resta`) */
    if (!aberta(l)) { const f = fechadaErro(l); return { ok: false, st: f.st, erro: f.erro, lista: resumoDaLista(l, d) }; }
    if (q > restaDe(p)) {
      const eu = String(o.quem || '').trim().toLowerCase(), por = Array.from(new Set(p.envios.map((x) => x && x.quem).filter((x) => x && String(x).trim().toLowerCase() !== eu)));
      return { ok: false, st: 400, mudou: true, resta: restaDe(p), por, lista: resumoDaLista(l, d),
        erro: (restaDe(p) ? 'nesta posição a lista manda separar ' + restaDe(p) + ' — não ' + q : 'desta posição já foi tudo o que a lista mandava') + (por.length ? ' (' + por.join(' e ') + ' já separou daqui)' : '') };
    }
    /* a posição virou ÁREA DE DEFEITO depois da lista (Codex #1137): não tira daqui — nunca peça de defeito num pedido. Planta
       que não lê, parado (nunca "não é defeito") */
    let def;
    try { def = ehDefeito(p.endereco); } catch (e) { def = null; }
    if (def !== false) return { ok: false, st: 409, defeito: def === true, erro: def === true ? p.endereco + ' virou área de defeito depois da lista — não separe daqui: toque no ! (não tem aqui: a lista manda pra outra posição)'
      : 'a planta do galpão não pôde ser lida — sem saber o que é área de defeito, a separação fica parada; chame o suporte' };
    /* (v123) a 📦 caixa aberta aqui é de OUTRA lista: espera ela fechar (nada sai) */
    const co = caixaDeOutra(caixasAbertas(d), l, ln.chave, p.endereco);
    if (co) return { ok: false, st: 409, caixa_de_outra: { quem: co.quem }, lista: resumoDaLista(l, d),
      erro: 'a 📦 caixa aberta de ' + ln.sku + ' em ' + p.endereco + ' é de outra lista' + (co.quem ? ' (com ' + co.quem + ')' : '') + ' — ela fecha a caixa antes; separe as outras posições e volte aqui (nada foi separado)' };
    /* EM ANDAMENTO antes de tirar (Codex #1137): a lista grava o bipe ANTES de a contagem tirar a peça — se a chamada não
       terminar (o processo parou, a lista não gravou o fim), a próxima entrada acerta pela contagem (ver acertar): sem tirar
       duas vezes, por mais envios que passem no meio. Sem gravar o em andamento, nada é tirado */
    /* (v146) da 📦 caixa com código `caixa` (a etiqueta bipada); `para`: a posição das soltas, pro que sobra dela aberta */
    const cxb = o.caixa != null && o.caixa !== '' ? String(o.caixa).trim().toUpperCase().slice(0, 20) : null, parab = cxb && o.para != null && o.para !== '' ? String(o.para).slice(0, 40) : null;
    /* (Codex #1222) a caixa que OUTRA lista aberta escolheu e ainda vai pegar é dela: esta não tira (a outra ficaria sem a caixa dela) */
    const dona = cxb ? listaDaCaixa(d, cxb, l.id) : null;
    if (dona) return { ok: false, st: 409, caixa_de_outra_lista: { quem: dona.quem },
      erro: cxb + ' está separada pra outra lista' + (dona.quem ? ' (de ' + dona.quem + ')' : '') + ' — pegue outra caixa desta posição (nada foi separado)' };
    /* (23/12, 6g4c) quantas destas saem SOLTAS (a lista manda a solta primeiro). O bipe que não terminou refaz a MESMA conta no acerto
       (acertar): `soltas_pegou` só anda quando o bipe vira pego */
    const das = cxb ? 0 : soltasDoBipe(p, q);
    /* (o `das_soltas` só vai da posição que a lista tem como de CAIXA — ela planejou sabendo das caixas; a que ela tem como de peça solta
       não manda nada: se foi recontada com caixas, a contagem tira a solta primeiro — senão as 2 soltas sairiam de uma CAIXA, aberta à toa) */
    p.pendentes = [Object.assign({ e: envio, q, quem: o.quem ? String(o.quem).slice(0, 60) : null, em: iso(agora) }, cxb ? { caixa: cxb, para: parab } : {})];
    if (!gravar(d, agora)) return Object.assign({ st: 500 }, ERRO_GRAVAR);
    const r = estoque.separar(Object.assign({ endereco: p.endereco, sku: ln.sku, qtd: q, quem: o.quem, conta: o.conta, envio, lista: l.id, agora, das_soltas: cxb || !(p.por_caixa >= 2) ? undefined : das, defeito: false }, cxb ? { caixa: cxb, para: parab } : {}));
    delete p.pendentes;
    if (!r.ok) {   /* a contagem recusou: nada saiu da posição (se isto não gravar, o acerto tira o em andamento depois) */
      gravar(d, agora);
      return Object.assign({ st: r.travado || r.falta || r.mudou ? 409 : /não consegui/.test(r.erro || '') ? 500 : 400 }, r);
    }
    p.pegou += q;
    aposTirar(d, ln, p, q, das, r);   /* (23/12, 6g4c) */
    p.envios = p.envios.concat([Object.assign({ e: envio, q, em: iso(agora) }, o.quem ? { quem: String(o.quem).slice(0, 60) } : {}, cxb ? { caixa: cxb } : {})]);   /* (um por bipe que tirou peça: no máximo a quantidade da posição; `em`: quando — separadoDaFila; `quem`: quem separou — a recusa de quem chegou depois diz) */
    talvezConcluir(l, o.quem, agora);
    if (!gravar(d, agora)) return Object.assign(r, { lista: resumoDaLista(l, d), lista_sem_gravar: true, aviso: 'a peça saiu da posição, mas a lista não gravou — bipe de novo o mesmo (não separa duas vezes)' });
    estoque.confirmarSeparacao(envio);   /* (gravou: a lista lembra o envio, a contagem pode esquecer) */
    return Object.assign(r, { lista: resumoDaLista(l, d) });
  }

  /* NÃO TEM AQUI → { ok, lista, recontar } | { ok:false, erro, st }: o que faltava pegar na posição vai pra próxima (a mesma
     regra) e ela fica marcada pra recontar */
  function naoTem(o) {
    const agora = o && o.agora != null ? o.agora : agoraPadrao();
    const lr = lerAcertado(agora); if (lr.erro) return Object.assign({ st: 500 }, lr.erro);
    const d = lr.d, a = achar(d, o, false);
    if (a.erro) return { ok: false, st: a.st, erro: a.erro };
    const { l, ln, p } = a, resta = restaDe(p);
    if (!resta) return { ok: false, st: 400, erro: 'desta posição já foi tudo o que a lista mandava' };
    const minha = Array.isArray(l.partes) ? parteDaPosicao(l, p) : 0;   /* (Codex #1158) a parte de quem estava procurando */
    p.falta += resta;
    if (p.soltas) { if (p.soltas_pegou > 0) p.soltas = p.soltas_pegou; else delete p.soltas; }   /* (23/12, 6g4c — Codex #1625: as soltas que faltava pegar aqui foram embora com o "não tem" — não somam de novo se a posição voltar) */
    d.recontar[p.endereco + '|' + ln.chave] = { em: iso(agora), quem: String(o.quem || '').slice(0, 60) || null, lista: l.id };
    const nova = alocar(d, ln.chave, resta, l.carrinho && l.carrinho.ruas);   /* (a posição acabou de ser marcada: fica de fora; 09/12: só nas ruas do carrinho) */
    if (!nova.ok) return Object.assign({ st: nova.planta ? 409 : 500 }, nova);
    for (const x of nova.pegar) {
      const ja = ln.pegar.find((y) => y.endereco === x.endereco);
      if (ja) {
        if (minha && !restaDe(ja) && parteDaPosicao(l, ja) !== minha) ja.parte = minha;   /* (não faltava nada lá: volta a faltar, na parte de quem procurava) */
        ja.qtd += x.qtd;   /* (a master: as fechadas e a aberta saem do total que falta — Codex #1147) */
        if (x.caixas) ja.caixas = (ja.caixas || []).concat(x.caixas);   /* (v146: as 📦 caixas com código escolhidas agora) */
        /* (23/12, 6g4c — Codex #1625) a posição da lista que PASSA a ser de caixa (deixou de ser — aposTirar — e voltou): o que já saiu dali
           não foi de caixa aberta — a conta da caixa aberta começa daqui */
        if (x.por_caixa && !ja.por_caixa) { ja.por_caixa = x.por_caixa; ja.caixa = Object.assign({}, ja.caixa, { pegou: ja.pegou }); }
      } else ln.pegar.push(Object.assign({ endereco: x.endereco, qtd: x.qtd }, caixasDe(x), minha && parteDe(l, x.endereco) !== minha ? { parte: minha } : {}, { pegou: 0, falta: 0, envios: [] }));
    }
    levarSoltas(ln.pegar, nova.pegar);   /* (23/12, 6g4c: as soltas que a lista manda pegar agora nas posições novas) */
    ln.sem_posicao += nova.sem_posicao;
    if (minha > 1 && nova.sem_posicao) { ln.fora_partes = ln.fora_partes || {}; ln.fora_partes[minha] = (ln.fora_partes[minha] || 0) + nova.sem_posicao; }
    talvezConcluir(l, o.quem, agora);
    if (!gravar(d, agora)) return Object.assign({ st: 500 }, ERRO_GRAVAR);
    return { ok: true, lista: resumoDaLista(l, d), recontar: p.endereco, outras: nova.pegar, sem_posicao: nova.sem_posicao };
  }

  /* 07/12 — O FORA DO WMS CONTADO NA HORA (aContar; o dono: "ele vai contar, informar a posição. aí DEPOIS ele vai pegar e bipar a
     separação WMS … primeiro ele conta tudo, e só depois separa retirando as peças"). Quem chama acabou de CONTAR o produto numa
     posição (a contagem do 📍 Mapeamento — lib/checkout/rotas-galpao-separacao): o que a linha tem sem posição vai pras posições de
     agora pela mesma regra da lista (alocar: de onde tem menos, fora a área de defeito e o reservado por outra lista), e quem contou
     separa bipando, como o resto. Na lista dividida, só o da parte `parte` de quem contou (0: a lista inteira — tudo), e a posição
     nova fica com a parte dele (como o "não tem aqui" — Codex #1158). O que a contagem não cobriu continua sem posição.
     `conferir`: só diz quanto há pra contar (e o produto da linha), sem mudar nada (quem chama confere ANTES de contar) →
     { ok, falta, sku, descricao, ean } | { ok, achou, sem_posicao, pegar, lista } | { ok:false, erro, st } */
  function realocar(o) {
    const agora = o && o.agora != null ? o.agora : agoraPadrao();
    const lr = lerAcertado(agora); if (lr.erro) return Object.assign({ st: 500 }, lr.erro);
    const d = lr.d, l = d.listas[String((o && o.id) || '')];
    if (!l) return { ok: false, st: 404, erro: 'essa lista de separação não existe (ou já saiu do arquivo)' };
    if (!aberta(l)) { const f = fechadaErro(l); return { ok: false, st: f.st, erro: f.erro }; }
    const k = chaveDeHoje(o && o.sku), ln = l.linhas.find((x) => temSku(x) && x.chave === k);
    if (!ln) return { ok: false, st: 400, erro: 'esse produto não está nesta lista' };
    if (ln.fracionada) return { ok: false, st: 400, erro: ln.sku + ' tem quantidade quebrada — não se conta na posição: separe como hoje' };
    const dividida = Array.isArray(l.partes) && l.partes.length > 1;
    const n = !dividida || o.parte == null || o.parte === '' ? 0 : inteiro(o.parte);
    if (dividida && !(n >= 0 && n <= l.partes.length)) return { ok: false, st: 400, erro: 'essa lista não tem a parte ' + o.parte };
    const fpp = dividida ? foraPorParte(l, ln) : null, falta = n ? fpp[n - 1] : ln.sem_posicao;
    if (!(falta > 0)) return { ok: false, st: 409, nada: true, erro: 'nada de ' + ln.sku + ' está fora do WMS' + (n ? ' na sua parte' : '') + ' — a lista mudou', lista: resumoDaLista(l, d) };
    if (o.conferir === true) return { ok: true, falta, sku: ln.sku, descricao: ln.descricao || '', ean: ln.ean || '' };
    const nova = alocar(d, k, falta, l.carrinho && l.carrinho.ruas);   /* (09/12: só nas ruas do carrinho) */
    if (!nova.ok) return Object.assign({ st: nova.planta ? 409 : 500 }, nova);
    const achou = falta - nova.sem_posicao;
    if (!achou) return { ok: true, achou: 0, sem_posicao: falta, pegar: [], lista: resumoDaLista(l, d) };
    for (const x of nova.pegar) {
      const ja = ln.pegar.find((y) => y.endereco === x.endereco);
      if (ja) {
        if (n && !restaDe(ja) && parteDaPosicao(l, ja) !== n) ja.parte = n;   /* (não faltava nada lá: volta a faltar, na parte de quem contou) */
        ja.qtd += x.qtd;
        /* (Codex #1167) as peças por caixa são as da contagem de AGORA: a recontagem sem a 📦 tira a marca da posição — a de antes
           ficava na lista, que via uma caixa aberta depois de pegar tudo (e não fechava: a contagem não fecha caixa em posição vazia) */
        if (x.por_caixa && !ja.por_caixa) ja.caixa = Object.assign({}, ja.caixa, { pegou: ja.pegou });   /* (23/12, 6g4c — Codex #1625: passa a ser de caixa — o que já saiu não foi de caixa aberta) */
        if (x.por_caixa) ja.por_caixa = x.por_caixa; else delete ja.por_caixa;
        if (x.caixas) ja.caixas = (ja.caixas || []).concat(x.caixas);   /* (v146: e as 📦 caixas com código que a contagem de agora deixou escolher) */
      } else ln.pegar.push(Object.assign({ endereco: x.endereco, qtd: x.qtd }, caixasDe(x), n && parteDe(l, x.endereco) !== n ? { parte: n } : {}, { pegou: 0, falta: 0, envios: [] }));
    }
    ln.sem_posicao -= achou;
    levarSoltas(ln.pegar, nova.pegar);   /* (23/12, 6g4c) */
    /* o fora de cada parte, de novo: o de quem contou diminui (a lista inteira: a parte 1 primeiro, depois as outras, na ordem) */
    if (dividida && ln.fora_partes) {
      let resto = achou;
      const tirar = (i) => { const q = Math.min(resto, fpp[i]); fpp[i] -= q; resto -= q; };
      if (n) tirar(n - 1); else for (let i = 0; i < fpp.length && resto > 0; i++) tirar(i);
      const fp = {};
      for (let i = 1; i < fpp.length; i++) if (fpp[i] > 0) fp[i + 1] = fpp[i];
      if (Object.keys(fp).length) ln.fora_partes = fp; else delete ln.fora_partes;
    }
    if (!gravar(d, agora)) return Object.assign({ st: 500 }, ERRO_GRAVAR);
    return { ok: true, achou, sem_posicao: nova.sem_posicao, pegar: nova.pegar, lista: resumoDaLista(l, d) };
  }

  /* 06/12 (b3 2ª parte) FECHAR A 📦 CAIXA ABERTA da posição (caixaAbertaDe): quantas a caixa tinha (`tinha`; `todas`: as fechadas
     da posição também — o dono: "pergunta pro estoquista confirmar se só aquela que mudou ou se todas da posição também mudam")
     e pra onde foram as que sobraram (`para`) → a contagem fecha a caixa (lib/galpao-estoque › fecharCaixa), a lista guarda que
     fechou (`caixa`) e pode concluir. A contagem que diz que a posição já está em caixas fechadas (`ja_fechada`) ou que mudou
     depois (`mudou`: contada, mexida — quem contou depois manda) também fecha o passo: a caixa não fica esperando o que não dá
     mais pra fazer por aqui. → o da contagem + { lista } | { ok:false, erro, st }
     · (Codex #1156) `separado_em`: a hora do último bipe da lista na posição — a contagem diz `mudou` se a posição foi contada ou
       mexida depois dele.
     · (Codex #1156) A POSIÇÃO DE NOVO EM CAIXAS FECHADAS (a marca voltou, ou já estava — `ja_fechada`): as outras listas abertas
       que ainda vão tirar dali e não tiraram nada passam a contar as caixas de agora (as peças por caixa da posição delas) —
       também a que foi feita com a caixa aberta, quando a posição estava sem a marca e a lista a tomou por solta: a caixa que
       ela abrir também espera ser fechada. TODAS as caixas com outra quantidade e uma lista que já começou a tirar de lá:
       recusa o "todas" (as caixas que ela já pegou eram as de antes: a conta dela ficaria errada) — só esta.
     · (Codex #1156) A lista que não gravou responde a de ANTES (o passo da caixa continua, com o mesmo envio na tela) */
  function fecharCaixa(o) {
    const agora = o && o.agora != null ? o.agora : agoraPadrao();
    const lr = lerAcertado(agora); if (lr.erro) return Object.assign({ st: 500 }, lr.erro);
    const d = lr.d, a = achar(d, o, true);
    if (a.erro) return { ok: false, st: a.st, erro: a.erro };
    const { l, ln, p } = a, tirado = caixaAbertaDe(p);
    /* a repetição (a resposta se perdeu — a lista pode ter concluído com ela): o de antes, sem mexer */
    if (p.caixa && o.envio && p.caixa.envio === o.envio) return Object.assign({ ok: true, repetido: true }, p.caixa, { lista: resumoDaLista(l, d) });
    if (!aberta(l)) { const f = fechadaErro(l); return { ok: false, st: f.st, erro: f.erro }; }
    if (!tirado) return { ok: false, st: 400, erro: p.caixa ? 'a caixa aberta de ' + p.endereco + ' já foi fechada' : 'a lista não abriu caixa em ' + p.endereco + (restaDe(p) ? ' (falta separar ' + restaDe(p) + ' de lá)' : '') };
    /* as outras listas abertas que tiram desta posição o mesmo produto: as que ainda não tiraram nada (passam a contar as caixas
       novas) e as que já começaram (recusam o "todas") */
    const outras = [];
    for (const id of Object.keys(d.listas)) {
      const x = d.listas[id];
      if (x === l || !aberta(x)) continue;
      for (const y of x.linhas) if (y.chave === ln.chave) for (const q of y.pegar) if (q.endereco === p.endereco && restaDe(q) > 0) outras.push(q);
    }
    if (o.todas === true && outras.some((q) => q.pegou > 0)) return { ok: false, st: 409, erro: 'outra lista está separando ' + ln.sku + ' de ' + p.endereco + ' agora — toque em "Só esta era diferente" (as outras caixas ficam como estão)' };
    const sepEm = p.envios.reduce((m, e) => (e && typeof e.em === 'string' && e.em > m ? e.em : m), '');
    const antes = resumoDaLista(l, d);   /* (a lista como está no arquivo: a resposta se ela não gravar) */
    const r = estoque.fecharCaixa({ endereco: p.endereco, sku: ln.sku, tirado, por_caixa: p.por_caixa, tinha: o.tinha, todas: o.todas === true, para: o.para,
      separado_em: sepEm || null, envio: o.envio, quem: o.quem, conta: o.conta, agora });
    if (!r.ok && !r.mudou) return Object.assign({ st: r.travado ? 409 : /não consegui/.test(r.erro || '') ? 500 : 400 }, r);
    /* a posição de novo em caixas fechadas: as peças por caixa de agora, nesta e nas outras que ainda não tiraram nada dali */
    const pcAgora = r.ok && !r.mudou && (r.ja_fechada || r.fechadas > 0) ? r.por_caixa : null;
    if (pcAgora) { p.por_caixa = pcAgora; for (const q of outras) if (!q.pegou) q.por_caixa = pcAgora; }
    /* (Codex #1156) o que já foi tirado daqui quando a caixa fechou (`pegou`: a próxima caixa aberta conta do que vier depois) */
    p.caixa = Object.assign({ em: iso(agora), quem: o.quem ? String(o.quem).slice(0, 60) : null, pegou: p.pegou }, typeof o.envio === 'string' ? { envio: o.envio } : {},
      r.mudou ? { mudou: true } : r.ja_fechada ? { ja_fechada: true } : { tinha: r.sobra + tirado, todas: o.todas === true, sobra: r.sobra, para: r.para });
    talvezConcluir(l, o.quem, agora);
    const feito = Object.assign({}, r, { ok: true }, r.mudou ? { aviso: r.erro } : {});
    delete feito.erro;
    if (!gravar(d, agora)) return Object.assign(feito, { lista: antes, lista_sem_gravar: true, aviso: 'a caixa fechou na contagem, mas a lista não gravou — faça de novo (não muda duas vezes)' });
    return Object.assign(feito, { lista: resumoDaLista(l, d) });
  }

  /* 06/12 (passo 9) PEGAR UMA PARTE da lista dividida: fica dito quem está nela (a tela das outras pessoas mostra) — não tranca:
     outra pessoa pode pegar a mesma (a tela avisa antes). → { ok, lista } | { ok:false, erro, st } */
  function pegarParte(o) {
    const agora = o && o.agora != null ? o.agora : agoraPadrao();
    const lr = lerAcertado(agora); if (lr.erro) return Object.assign({ st: 500 }, lr.erro);
    const d = lr.d, l = d.listas[String((o && o.id) || '')];
    if (!l) return { ok: false, st: 404, erro: 'essa lista de separação não existe (ou já saiu do arquivo)' };
    if (!aberta(l)) { const f = fechadaErro(l); return { ok: false, st: f.st, erro: f.erro }; }
    const n = inteiro(o && o.parte);
    if (!Array.isArray(l.partes) || !(n >= 1 && n <= l.partes.length)) return { ok: false, st: 400, erro: 'essa lista não tem a parte ' + (o && o.parte) };
    /* (06/12 — o dono: "to c medo q de erro, bipando ao mesmo tempo") A PARTE QUE JÁ ESTÁ COM OUTRA PESSOA e ainda tem o que pegar:
       não pega sem ela confirmar (`forcar`) — dois na mesma parte vão às mesmas posições. Não tranca: quem cobre o colega pega */
    const quem = String((o && o.quem) || '').slice(0, 60) || null, com = l.partes[n - 1].quem;
    if (com && quem && com.trim().toLowerCase() !== quem.trim().toLowerCase() && o.forcar !== true) {
      const x = resumoDaLista(l, d).partes[n - 1];
      if (x.a_pegar || x.caixas_abertas) return { ok: false, st: 409, com, erro: 'a parte ' + n + ' está com ' + com };
    }
    Object.assign(l.partes[n - 1], { quem, em: iso(agora) });
    if (!gravar(d, agora)) return Object.assign({ st: 500 }, ERRO_GRAVAR);
    return { ok: true, lista: resumoDaLista(l, d) };
  }

  /* CANCELAR (nada foi pego: os pedidos voltam a poder entrar numa lista) ou ENCERRAR (quem não vai terminar: o que faltou
     deixa de estar reservado; os pedidos continuam nesta lista, e o que faltou deles volta na próxima lista criada — sobraDe)
     → { ok, lista } */
  function fechar(o, como) {
    const agora = o && o.agora != null ? o.agora : agoraPadrao();
    const lr = lerAcertado(agora); if (lr.erro) return Object.assign({ st: 500 }, lr.erro);
    const d = lr.d, l = d.listas[String((o && o.id) || '')];
    if (!l) return { ok: false, st: 404, erro: 'essa lista de separação não existe (ou já saiu do arquivo)' };
    if (!aberta(l)) { const f = fechadaErro(l); return { ok: false, st: f.st, erro: f.erro }; }
    const pegouAlgo = l.linhas.some((ln) => ln.pegar.some((p) => p.pegou > 0));   /* (o em andamento já foi acertado: o que tinha saído é pego) */
    /* (Codex, revisão de 11/12 — item 4) ENCERRAR COM PEÇA NA MÃO que uma caixa do carrinho espera: recusa — antes, encerrava, o bipe da
       caixa depois era recusado (a lista fechada) e o pedido seguia sem a peça. Põe nas caixas primeiro; a peça que nenhuma caixa espera
       (o pedido diminuiu), devolve na posição e encerra, como antes */
    if (como === 'encerrar' && l.carrinho) {
      const mao = l.linhas.filter((ln) => aColocar(l, ln) > 0).map((ln) => ({ ln, vai: destinosDe(d, l, ln) })).filter((x) => x.vai.length);
      if (mao.length) return { ok: false, st: 409, peca_na_mao: true, lista: resumoDaLista(l, d), erro: 'tem peça na mão esperando caixa: ' + mao.map((x) => x.vai.reduce((s, y) => s + y.q, 0) + ' × ' + x.ln.sku + ' (' + x.vai.map(nomeDestino).join(', ') + ')').join('; ') + ' — ponha nas caixas do carrinho antes de encerrar (nada foi encerrado)' };
    }
    if (como === 'cancelar' && pegouAlgo) return { ok: false, st: 409, pegou: true, erro: 'já tem peça separada nesta lista — não dá pra cancelar (os pedidos voltariam e seriam separados de novo): encerre (o que não foi bipado volta na próxima lista)' };
    /* (v126, Codex #1188 5ª rodada) a lista de um pedido que já tem LISTA DA DIFERENÇA (o `mudou` dele noutra lista): cancelar ela
       tiraria a parte de antes da conta dele (a diferença guarda a precisão inteira, mas só leva o que cresceu) — e nenhuma lista
       nova pediria de novo o que ela tinha. Encerrar: o que não foi bipado volta na próxima lista (sobraDe) */
    if (como === 'cancelar') {
      const cresceram = l.pedidos.filter((p) => p && !p.mudou && Object.keys(d.listas).some((id) => id !== l.id && d.listas[id].estado !== 'cancelada' && d.listas[id].pedidos.some((q) => q && q.mudou && idDe(q) === idDe(p))));
      if (cresceram.length) return { ok: false, st: 409, diferenca: cresceram.map(idDe), erro: 'o pedido ' + cresceram.map((p) => p.numero || idDe(p)).join(', ') + ' tem a lista da diferença (mudou depois desta lista) — não dá pra cancelar: encerre (o que não foi bipado volta na próxima lista)' };
    }
    Object.assign(l, como === 'cancelar' ? { estado: 'cancelada' } : { estado: 'concluida', encerrada: true },
      { fechada_em: iso(agora), fechada_por: String((o && o.quem) || '').slice(0, 60) || null });
    /* (06/12) cancelada (nada pego): o que faltou das encerradas que ela levou fica livre pra próxima de novo */
    if (como === 'cancelar') for (const id of Object.keys(d.listas)) if (d.listas[id].sobra_levada === l.id) delete d.listas[id].sobra_levada;
    if (!gravar(d, agora)) return Object.assign({ st: 500 }, ERRO_GRAVAR);
    return { ok: true, lista: resumoDaLista(l, d) };
  }
  const cancelar = (o) => fechar(o, 'cancelar');
  const encerrar = (o) => fechar(o, 'encerrar');

  /* as listas (as abertas de hoje primeiro, depois as outras, das mais novas) → { ok, listas } | erro; uma → { ok, lista } */
  function listas() {
    const lr = lerAcertado(); if (lr.erro) return lr.erro;
    const d = lr.d;
    const todas = Object.keys(d.listas).map((id) => resumoDaLista(d.listas[id], d))
      .sort((a, b) => (a.aberta !== b.aberta ? (a.aberta ? -1 : 1) : a.criada_em < b.criada_em ? 1 : -1));
    return { ok: true, listas: todas };
  }
  function ver(o) {
    const lr = lerAcertado(); if (lr.erro) return lr.erro;
    const d = lr.d;
    const l = d.listas[String((o && o.id) || '')];
    return l ? { ok: true, lista: resumoDaLista(l, d) } : { ok: false, st: 404, erro: 'essa lista de separação não existe (ou já saiu do arquivo)' };
  }
  /* (01/01/2027) das caixas `codigos`, a 1ª que uma lista aberta escolheu e ainda vai pegar → { ok, caixa: { codigo, lista, quem } | null } | erro */
  function caixaEmLista(codigos) {
    const lr = lerAcertado(); if (lr.erro) return lr.erro;
    for (const codigo of codigos || []) { const x = listaDaCaixa(lr.d, codigo); if (x) return { ok: true, caixa: Object.assign({ codigo }, x) }; }
    return { ok: true, caixa: null };
  }
  /* a reserva de agora (o Mapeamento e a aprovação podem mostrar) → { ok, reservas: { 'endereço|CHAVE': qtd } } */
  function reservas() {
    const lr = lerAcertado(); if (lr.erro) return lr.erro;
    const d = lr.d;
    return { ok: true, reservas: Object.fromEntries(reservado(d)) };
  }

  /* 17/12 (passo 8b1b do docs/NORTE-ESTOQUE-INTELIGENTE.md) — O LIVRE DE CADA PRODUTO, posição por posição, pela MESMA regra da lista
     (livresDe: fora a área de defeito, o "não tem aqui" que ninguém recontou e o que as listas abertas reservaram — as 📦 caixas com
     código escolhidas também), com quando a posição foi contada: a ⬇️ reposição (lib/galpao-reposicao) desce caixa só do que nenhuma
     lista vai pegar. `skus`: as chaves (como a contagem as guarda).
     livres(skus) → { ok, livres: { SKU: [{ endereco, livre, master, pc, cx?, contado_em }] } } | { ok:false, erro, planta? } */
  function livres(skus) {
    const ks = [...new Set((Array.isArray(skus) ? skus : []).filter((k) => typeof k === 'string' && k))];
    const lr = lerAcertado(); if (lr.erro) return lr.erro;
    if (!ks.length) return { ok: true, livres: {} };
    const d = lr.d;
    const oe = typeof estoque.ondeEstao === 'function' ? estoque.ondeEstao(ks) : { ok: false };
    if (!oe.ok) return { ok: false, erro: oe.erro || 'não consegui ler a contagem do galpão' };
    const ct = typeof estoque.contagensDeVarios === 'function' ? estoque.contagensDeVarios(ks) : { ok: false };
    if (!ct.ok) return { ok: false, erro: ct.erro || 'não consegui ler quando as posições foram contadas' };
    const res = reservado(d), out = {};
    for (const k of ks) {
      const locais = oe.locais[k] || [];
      const t = livresDe(d, k, res, null, locais, ct.contagens[k] || {});
      if (!t.ok) return t.planta ? { ok: false, planta: true, erro: t.erro } : { ok: false, erro: t.erro || 'não consegui ler o que está livre' };
      const quando = new Map(locais.map((l) => [l.endereco, l.contado_em || null]));
      out[k] = t.cand.map((c) => Object.assign({}, c, { contado_em: quando.get(c.endereco) || null }));
    }
    return { ok: true, livres: out };
  }

  /* (08/12, passo 7c) PÔR NA CAIXA: o estoquista separou o produto e bipa a etiqueta da caixa do pedido (CAR-1-03) → { ok, colocou:
     { caixa, pedido, numero, qtd }, lista } | erro. Vão pra ela as peças que o pedido ainda leva (faltaPor), até o que foi pego e
     espera caixa (aColocar) — a quantidade é a lista que diz (a tela mostra antes). A caixa de outro carrinho, a que não tem
     pedido, a do pedido que não leva (mais) o produto: recusadas, nada é posto. `envio`: a repetição responde o de antes */
  function colocar(o) {
    const agora = o && o.agora != null ? o.agora : agoraPadrao(), envio = o && o.envio;
    if (typeof envio !== 'string' || !ENVIO_RE.test(envio)) return { ok: false, st: 400, erro: 'envio inválido' };
    const lr = lerAcertado(agora); if (lr.erro) return Object.assign({ st: 500 }, lr.erro);
    const d = lr.d, l = d.listas[String((o && o.id) || '')];
    if (!l) return { ok: false, st: 404, erro: 'essa lista de separação não existe (ou já saiu do arquivo)' };
    if (!l.carrinho) return { ok: false, st: 400, erro: 'esta lista não tem carrinho' };
    const ln = l.linhas.find((x) => x.chave && x.chave === chaveDeHoje(o && o.sku));
    if (!ln) return { ok: false, st: 400, erro: 'esse produto não está nesta lista' };
    const ja = (ln.colocados || []).find((x) => x && x.e === envio);
    if (ja) { const pj = l.pedidos.find((p) => idDe(p) === ja.pid); return { ok: true, repetido: true, colocou: Object.assign({ caixa: ja.caixa, pedido: ja.pid, numero: pj ? pj.numero : ja.pid, qtd: ja.q }, ja.fora ? { fora: true } : {}), lista: resumoDaLista(l, d) }; }
    if (!aberta(l)) { const f = fechadaErro(l); return { ok: false, st: f.st, erro: f.erro, lista: resumoDaLista(l, d) }; }
    /* (12/12, o "não coube" — o dono: "Fora da caixa, marcado") o pedido FORA DA CAIXA (`fora`: true + `pedido`): sem caixa pra bipar, a
       peça fica com ele (na mão, em cima do carrinho) e quem separa confirma — o resto, como a caixa */
    let c = null, pd;
    if (o && o.fora === true) {
      pd = l.pedidos.find((p) => p && p.fora_da_caixa && idDe(p) === String(o.pedido == null ? '' : o.pedido).trim());
      if (!pd) return { ok: false, st: 400, erro: 'esse pedido não está fora da caixa nesta lista (nada foi posto)', lista: resumoDaLista(l, d) };
    } else {
      c = CAR.ler(o && o.caixa);
      if (!c) return { ok: false, st: 400, erro: 'isso não é a etiqueta de uma caixa do carrinho (ex.: CAR-' + l.carrinho.numero + '-01) — nada foi posto' };
      if (c.carrinho !== l.carrinho.numero) return { ok: false, st: 400, erro: 'a caixa ' + c.codigo + ' é do carrinho ' + c.carrinho + ' — esta lista é do carrinho ' + l.carrinho.numero + ' (nada foi posto)' };
      pd = l.pedidos.find((p) => p.caixa === c.codigo);
      if (!pd) return { ok: false, st: 400, erro: 'a caixa ' + c.codigo.slice(-2) + ' não tem pedido nesta lista (nada foi posto)' };
    }
    const nome = c ? 'a caixa ' + c.codigo.slice(-2) : 'o pedido ' + pd.numero + ' (fora da caixa)', chaveTela = c ? c.codigo : 'FORA-' + idDe(pd);
    const resto = aColocar(l, ln);
    if (!resto) return { ok: false, st: 409, erro: 'nada de ' + ln.sku + ' separado esperando caixa', lista: resumoDaLista(l, d) };
    /* (Codex #1199) a caixa recebe o que a tela mostrou pra ela (destinosDe), na ordem que for bipada */
    const pid = idDe(pd), vai = destinosDe(d, l, ln), x = vai.find((y) => y.pedido === pid);
    let q = x ? x.q : 0;
    if (!q && faltaPor(d, ln, pid) > 0) return { ok: false, st: 400, errada: true, erro: nome + ' não recebe nada agora — as peças na mão vão pra ' + vai.map(nomeDestino).join(' e ') + ' (nada foi posto)' };
    if (!q) return { ok: false, st: 400, errada: true, erro: c ? 'a caixa ' + c.codigo.slice(-2) + ' é do pedido ' + pd.numero + ', que não leva ' + (Number(ln.por_pedido && ln.por_pedido[pid]) > 0 ? 'mais ' : '') + ln.sku + ' — confira a caixa (nada foi posto)'
      : 'o pedido ' + pd.numero + ' não leva ' + (Number(ln.por_pedido && ln.por_pedido[pid]) > 0 ? 'mais ' : '') + ln.sku + ' (nada foi posto)' };
    /* (Codex, revisão de 11/12 — item 3) O QUE A TELA MOSTROU no bipe (`mostrou`: { 'CAR-1-01': 1, … }, o `vai` que estava na tela;
       12/12: o fora da caixa, 'FORA-<pedido>'): outra pessoa pegou mais da mesma linha depois de a tela dela carregar — vai só o que a
       tela mostrou pra esta caixa, e o resto fica esperando caixa; a tela mostrava mais (ou nada) pra ela: nada é posto, a lista volta e
       ela confere. Sem `mostrou` (a tela de antes desta versão), como era */
    const tela = o && o.mostrou;
    if (tela && typeof tela === 'object' && !Array.isArray(tela)) {
      const m = Number(tela[chaveTela]), viu = Number.isInteger(m) && m > 0 ? m : 0;
      const pra = c ? 'pra caixa ' + c.codigo.slice(-2) : 'pro pedido ' + pd.numero + ' (fora da caixa)';
      if (!viu || viu > q) return { ok: false, st: 409, mudou: true, erro: (viu ? 'a tela mostrava ' + viu + ' ' + pra : 'a tela não mostrava ' + ln.sku + ' ' + pra) +
        ', agora ' + (q === 1 ? 'vai 1' : 'vão ' + q) + ' — confira as peças na mão e ' + (c ? 'bipe a caixa' : 'confirme') + ' de novo (nada foi posto)', lista: resumoDaLista(l, d) };
      q = viu;
    }
    if (!ln.postos) ln.postos = {};
    ln.postos[pid] = (Number(ln.postos[pid]) || 0) + q;
    ln.colocados = (ln.colocados || []).concat([Object.assign({ e: envio, pid, caixa: c ? c.codigo : null, q, em: iso(agora) }, c ? {} : { fora: true }, o.quem ? { quem: String(o.quem).slice(0, 60) } : {})]);
    talvezConcluir(l, o.quem, agora);
    if (!gravar(d, agora)) return Object.assign({ st: 500 }, ERRO_GRAVAR);
    return { ok: true, colocou: Object.assign({ caixa: c ? c.codigo : null, pedido: pid, numero: pd.numero, qtd: q }, c ? {} : { fora: true }), lista: resumoDaLista(l, d) };
  }

  /* 12/12 — O "NÃO COUBE" (Codex, revisão de 11/12: "duas caixas rígidas de 8 × 8 × 6 cm foram aceitas em um vão de 10 × 10 × 10 cm …
     Apresentar a capacidade como estimativa e oferecer ao estoquista a opção 'não coube' com replanejamento"; o dono: "O legal é nosso
     WMS ir aprendendo com o q cabe. Nao virar só uma negativa erro"; e, sem caixa livre maior: "Fora da caixa, marcado"). A medida do
     lugar e a do produto dizem se CABE — é uma estimativa (o encaixe de verdade, só na mão). Na hora de pôr, quem separa diz que não
     coube: o pedido vai pra OUTRA CAIXA LIVRE do carrinho (ele bipa a nova — o que já estava na de antes, ele passa pra ela), ou, sem
     nenhuma, fica FORA DA CAIXA (marcado: a peça fica com ele, e o checkout diz). A troca fica gravada na lista (`trocas`: o pedido, o
     produto que não coube, de qual caixa pra qual) — é ela que o WMS vai usar pra aprender a medida do produto (o 📏 no checkout).
     AS CAIXAS LIVRES do carrinho da lista: nenhum pedido desta lista nela, nem travada esperando a embalagem (caixasPresas — a fila do
     checkout de agora, `pendentes`) nem travada na vizinha (`presasFora`: os códigos) → [{ caixa, medida }] na ordem do carrinho.
     (`presasFora` e `medidas` vêm como a rota tem: por carrinho — { '<n>': [...] } —, ou já a lista do carrinho) */
  const doCarrinho = (m, n) => (Array.isArray(m) ? m : m && typeof m === 'object' && Array.isArray(m[n]) ? m[n] : null);
  function livresDoCarrinho(d, l, pend, presasFora, medidas) {
    const n = l.carrinho.numero, usadas = new Set(l.pedidos.map((p) => p && p.caixa).filter(Boolean));
    const pf = doCarrinho(presasFora, n) || [], med = doCarrinho(medidas, n);
    const presas = new Set(((caixasPresas(d, pend)[n]) || []).map((x) => x.caixa).concat(pf.map(String)));
    const r = [];
    for (let i = 1; i <= l.carrinho.caixas; i++) {
      const k = CAR.codigo(n, i);
      if (!usadas.has(k) && !presas.has(k)) r.push({ caixa: k, medida: (med && med[i - 1]) || null });
    }
    return r;
  }
  /* o pedido da lista aberta com carrinho que não coube → { l, d, pd } | o erro */
  function pedidoQueNaoCoube(o, agora) {
    const lr = lerAcertado(agora); if (lr.erro) return Object.assign({ st: 500 }, lr.erro);
    const d = lr.d, l = d.listas[String((o && o.id) || '')];
    if (!l) return { ok: false, st: 404, erro: 'essa lista de separação não existe (ou já saiu do arquivo)' };
    if (!l.carrinho) return { ok: false, st: 400, erro: 'esta lista não tem carrinho' };
    const pd = l.pedidos.find((p) => p && idDe(p) === String(o && o.pedido != null ? o.pedido : '').trim());
    return { d, l, pd };
  }
  /* AS CAIXAS LIVRES pro pedido que não coube (o que a tela sugere) → { ok, pedido: { id, numero, caixa }, livres: [{ caixa, medida, maior }]
     } | erro. `maior`: pela medida do cadastro (`medidas`: a de cada caixa do carrinho, de agora), maior que a dele (true/false; null:
     alguma sem medida). As maiores primeiro (a maior na frente), depois as sem medida, depois as outras. A fila do checkout que não leu:
     erro (não dá pra saber que caixa está livre) */
  function caixasLivres(o) {
    const x = pedidoQueNaoCoube(o, o && o.agora); if (!x.l) return x;
    const { d, l, pd } = x, pend = conjunto(o && o.pendentes);
    if (!pd) return { ok: false, st: 400, erro: 'esse pedido não está nesta lista' };
    if (!pend) return { ok: false, st: 409, erro: 'não consegui ler a fila do checkout — não dá pra saber que caixa do carrinho está livre' };
    const vol = (m) => { const t = ONDA.tamanhoDoLugar(m); return t ? t.volume : null; };
    const med = doCarrinho(o && o.medidas, l.carrinho.numero), meu = pd.caixa ? CAR.ler(pd.caixa) : null, vm = meu && med ? vol(med[meu.caixa - 1]) : null;
    const livres = livresDoCarrinho(d, l, pend, o && o.presasFora, o && o.medidas).map((c) => { const v = vol(c.medida); return Object.assign(c, { maior: v == null || vm == null ? null : v > vm, _v: v }); });
    const grupo = (c) => (c.maior === true ? 0 : c.maior === null ? 1 : 2);
    livres.sort((a, b) => grupo(a) - grupo(b) || ((b._v || 0) - (a._v || 0)) || a.caixa.localeCompare(b.caixa));
    return { ok: true, pedido: { id: idDe(pd), numero: pd.numero, caixa: pd.caixa || null, fora_da_caixa: !!pd.fora_da_caixa }, livres: livres.map((c) => ({ caixa: c.caixa, medida: c.medida, maior: c.maior })) };
  }
  /* A TROCA → { ok, trocou: { pedido, numero, de, para, fora, mover }, lista, repetido? } | erro. `de`: a caixa que a tela mostrava pro
     pedido (outra pessoa já trocou: 409, a lista de agora); `para`: a caixa nova bipada (livre, do mesmo carrinho) — ou `fora`: true
     (nenhuma serve: o pedido fica fora da caixa); `sku`: o produto que não coube (uma linha que o pedido leva); `envio`: a repetição
     responde a de antes. `mover`: as peças dele que já estavam na caixa de antes (a pessoa passa pra nova, ou deixa com ele) */
  function trocarCaixa(o) {
    const agora = o && o.agora != null ? o.agora : agoraPadrao(), envio = o && o.envio;
    if (typeof envio !== 'string' || !ENVIO_RE.test(envio)) return { ok: false, st: 400, erro: 'envio inválido' };
    const x = pedidoQueNaoCoube(o, agora); if (!x.l) return x;
    const { d, l, pd } = x;
    const feita = (t) => { const pj = l.pedidos.find((p) => idDe(p) === t.pid); return { pedido: t.pid, numero: pj ? pj.numero : t.pid, de: t.de, para: t.para || null, fora: !t.para, mover: t.mover || 0 }; };
    const ja = (l.trocas || []).find((t) => t && t.e === envio);
    if (ja) return { ok: true, repetido: true, trocou: feita(ja), lista: resumoDaLista(l, d) };
    if (!aberta(l)) { const f = fechadaErro(l); return { ok: false, st: f.st, erro: f.erro, lista: resumoDaLista(l, d) }; }
    if (!pd) return { ok: false, st: 400, erro: 'esse pedido não está nesta lista (nada mudou)' };
    const de = CAR.ler(o && o.de);
    if (!pd.caixa || !de || de.codigo !== pd.caixa) return { ok: false, st: 409, mudou: true, lista: resumoDaLista(l, d),
      erro: 'o pedido ' + pd.numero + (pd.fora_da_caixa ? ' já está fora da caixa' : pd.caixa ? ' está agora na caixa ' + pd.caixa.slice(-2) : ' não tem caixa nesta lista') + ' — confira (nada mudou)' };
    const ln = l.linhas.find((y) => y.chave && y.chave === chaveDeHoje(o && o.sku));
    if (!ln || !(ln.por_pedido && Number(ln.por_pedido[idDe(pd)]) > 0)) return { ok: false, st: 400, erro: 'o pedido ' + pd.numero + ' não leva esse produto nesta lista (nada mudou)' };
    const pend = conjunto(o && o.pendentes);
    if (!pend) return { ok: false, st: 409, erro: 'não consegui ler a fila do checkout — não dá pra saber que caixa do carrinho está livre (nada mudou)' };
    /* (Codex #1258) a caixa que o checkout esvaziou conta como livre aqui: a soltura fica GRAVADA ANTES de outro pedido ir pra ela (como
       no criarLista) — senão o pedido reaberto no checkout sai dos finalizados e retoma uma caixa que já é de outro */
    if (marcarEmbaladas(d, agora) && !gravar(d, agora)) return Object.assign({ st: 500 }, ERRO_GRAVAR);
    let para = null;
    if (o.fora !== true) {
      const c = CAR.ler(o && o.para), n = l.carrinho.numero;
      if (!c) return { ok: false, st: 400, erro: 'isso não é a etiqueta de uma caixa do carrinho (ex.: CAR-' + n + '-01) — nada mudou' };
      if (c.carrinho !== n) return { ok: false, st: 400, erro: 'a caixa ' + c.codigo + ' é do carrinho ' + c.carrinho + ' — esta lista é do carrinho ' + n + ' (nada mudou)' };
      if (c.codigo === pd.caixa) return { ok: false, st: 400, erro: 'é a caixa em que não coube — bipe outra caixa livre (ou ✋ fora da caixa)' };
      if (c.caixa > l.carrinho.caixas) return { ok: false, st: 400, erro: 'o carrinho ' + n + ' tem ' + l.carrinho.caixas + ' caixas — não existe a ' + c.codigo.slice(-2) + ' (nada mudou)' };
      if (!livresDoCarrinho(d, l, pend, o.presasFora, null).some((y) => y.caixa === c.codigo)) {
        const dono = l.pedidos.find((p) => p && p.caixa === c.codigo);
        return { ok: false, st: 409, erro: 'a caixa ' + c.codigo.slice(-2) + (dono ? ' é do pedido ' + dono.numero + ' nesta lista' : ' está travada, esperando a embalagem') + ' — bipe uma caixa livre (nada mudou)' };
      }
      para = c.codigo;
    }
    const pid = idDe(pd), mover = postosDoPedido(l, pid), quem = o.quem ? String(o.quem).slice(0, 60) : null;
    l.trocas = (l.trocas || []).concat([Object.assign({ e: envio, pid, sku: ln.sku, chave: ln.chave, de: pd.caixa, para, mover, em: iso(agora) }, quem ? { quem } : {})]);
    if (para) pd.caixa = para;
    else { pd.fora_da_caixa = Object.assign({ em: iso(agora), de: pd.caixa }, quem ? { quem } : {}); delete pd.caixa; }
    if (!gravar(d, agora)) return Object.assign({ st: 500 }, ERRO_GRAVAR);
    return { ok: true, trocou: feita(l.trocas[l.trocas.length - 1]), lista: resumoDaLista(l, d) };
  }

  /* 11/12 (passo 8 — as tarefas do estoquista) — as posições dadas como "não tem aqui" que ninguém RECONTOU depois (a mesma regra
     do candidatosDe: a contagem de verdade, não a separação nem o ➡️ Mover) → { ok, itens:[{ endereco, sku, em, quem, lista }] } |
     { ok:false, erro }. O produto que não está mais na posição (saiu por outro caminho) não tem o que recontar: fica fora */
  function recontarAbertos() {
    const d = ler(); if (!d) return ERRO_LER;
    const marcas = [];
    for (const c of Object.keys(d.recontar)) {
      const i = c.indexOf('|'), m = d.recontar[c];
      if (i > 0 && i < c.length - 1 && m && typeof m.em === 'string') marcas.push({ endereco: c.slice(0, i), k: c.slice(i + 1), m });
    }
    if (!marcas.length) return { ok: true, itens: [] };
    if (typeof estoque.contagensDeVarios !== 'function') return { ok: false, erro: 'a contagem não diz quando cada posição foi contada' };
    const ct = estoque.contagensDeVarios([...new Set(marcas.map((x) => x.k))]);
    if (!ct || !ct.ok) return { ok: false, erro: (ct && ct.erro) || 'não consegui ler quando as posições foram contadas' };
    const itens = [];
    for (const x of marcas) {
      const c = (ct.contagens[x.k] || {})[x.endereco];
      if (c == null || String(c) > String(x.m.em)) continue;
      itens.push({ endereco: x.endereco, sku: x.k, em: x.m.em, quem: x.m.quem || null, lista: x.m.lista || null });
    }
    return { ok: true, itens: itens.sort((a, b) => a.em.localeCompare(b.em) || a.endereco.localeCompare(b.endereco)) };
  }

  /* (08/12, passo 7b) os 🛒 carrinhos nas listas abertas desta empresa → { ok, em_uso: { '<n>': { lista, quem, criada_em } } } | erro —
     a vizinha do galpão pergunta antes de criar uma lista com carrinho (os carrinhos são do galpão) */
  /* (08/12, passo 7b) os carrinhos nas listas abertas desta empresa → { ok, em_uso: { '<n>': { lista, quem, criada_em } }, presas } | erro
     — (Codex, revisão de 11/12 — item 4) com a fila do checkout (`pendentes`: os ids), também as caixas travadas esperando a embalagem
     (`presas`: caixasPresas). A fila que não leu (`pendentes: null`): erro — não dá pra dizer que caixa está livre. (13/12) `sem_prova`:
     a consulta dos finalizados falhou (provaDaBaixa) — as caixas com peça que ninguém liberou estão todas em `presas` */
  function carrinhosEmUso(o) {
    const pend = o && 'pendentes' in o ? conjunto(o.pendentes) : null;
    if (o && 'pendentes' in o && !pend) return { ok: false, erro: 'não consegui ler a fila do checkout — não dá pra saber que caixa do carrinho ainda espera a embalagem' };
    const lr = lerAcertado(); if (lr.erro) return lr.erro;
    /* (Codex #1249) a soltura que não gravou NÃO vira resposta de sucesso: a vizinha usaria a caixa como livre e o pedido reaberto a prenderia de novo */
    if (marcarEmbaladas(lr.d) && !gravar(lr.d)) return Object.assign({ st: 500 }, ERRO_GRAVAR);
    /* (13/12 — item 2.5) `sem_prova`: tem caixa travada e a consulta dos finalizados falhou — quem mostra diz o porquê */
    const pv = provaDaBaixa(), presas = caixasPresas(lr.d, pend, pv);
    return Object.assign({ ok: true, em_uso: carrinhosDe(lr.d), presas }, pv.falhou && Object.keys(presas).length ? { sem_prova: true } : {});
  }
  /* (Codex, revisão de 11/12 — item 4) 🔓 LIBERAR AS CAIXAS TRAVADAS do carrinho `numero` (`caixas`: os códigos — sem ele, todas): quem
     libera tirou as peças e levou pra embalagem (ou o pedido foi cancelado). A lista fechada guarda quem liberou cada uma (`liberadas`:
     { caixa: { em, quem } }) — o checkout continua achando o pedido pela caixa (caixasDoPedido diz que ela foi liberada), mesmo depois de
     outro pedido ir pra ela → { ok, liberou: [{ caixa, numero, pedido }] } | erro. A fila que não leu: nada é liberado */
  function liberarCaixas(o) {
    const agora = o && o.agora != null ? o.agora : agoraPadrao(), n = inteiro(o && o.numero), pend = conjunto(o && o.pendentes);
    if (!(n >= 1 && n <= CAR.MAX_CARRINHOS)) return { ok: false, st: 400, erro: 'carrinho inválido' };
    const so = o && o.caixas != null ? (Array.isArray(o.caixas) ? o.caixas.map((c) => { const x = CAR.ler(c); return x && x.carrinho === n ? x.codigo : null; }) : [null]) : null;
    if (so && (!so.length || so.some((c) => !c))) return { ok: false, st: 400, erro: 'caixa inválida (do carrinho ' + n + ', ex.: CAR-' + n + '-01)' };
    if (!pend) return { ok: false, st: 503, erro: 'não consegui ler a fila do checkout — nada foi liberado, tente de novo' };
    const lr = lerAcertado(agora); if (lr.erro) return Object.assign({ st: 500 }, lr.erro);
    /* (Codex #1248, 3º acerto) `confirmadas`: [{ caixa, pedido }] — o que a pessoa VIU na confirmação: só essas saem. Caixa que ganhou
       pedido novo depois (outra lista fechou no carrinho) continua travada; a confirmada que já não está travada é só pulada */
    const conf = o && Array.isArray(o.confirmadas) ? o.confirmadas.filter((x) => x && x.caixa != null && x.pedido != null).map((x) => String(x.caixa) + '|' + String(x.pedido).trim()) : null;
    if (o && o.confirmadas != null && (!conf || !conf.length)) return { ok: false, st: 400, erro: 'nenhuma caixa confirmada' };
    const d = lr.d, marcou = marcarEmbaladas(d, agora);   /* (Codex #1248, acerto: a que o checkout esvaziou não entra no 🔓 — já está livre) */
    const vao = (caixasPresas(d, pend)[n] || []).filter((x) => (!so || so.indexOf(x.caixa) >= 0) && (!conf || conf.indexOf(x.caixa + '|' + x.pedido) >= 0));
    /* (Codex #1249) a soltura do checkout fica GRAVADA mesmo sem nada a liberar aqui — senão o pedido reaberto prenderia a caixa de novo */
    if (!vao.length) { if (marcou && !gravar(d, agora)) return Object.assign({ st: 500 }, ERRO_GRAVAR); return { ok: true, liberou: [] }; }
    const marca = { em: iso(agora), quem: String((o && o.quem) || '').slice(0, 60) || null };
    for (const x of vao) { const l = d.listas[x.lista]; l.liberadas = Object.assign({}, l.liberadas, { [x.caixa]: marca }); }
    if (!gravar(d, agora)) return Object.assign({ st: 500 }, ERRO_GRAVAR);
    return { ok: true, liberou: vao.map((x) => ({ caixa: x.caixa, numero: x.numero, pedido: x.pedido })) };
  }

  return { criarLista, criarOnda, bipar, naoTem, realocar, fecharCaixa, pegarParte, cancelar, encerrar, listas, ver, reservas, caixaEmLista, livres, carrinhosEmUso, liberarCaixas, colocar, caixasLivres, trocarCaixa, recontarAbertos };
}

/* (06/12) AS PEÇAS QUE JÁ SAÍRAM DAS POSIÇÕES pelas listas, pra pedidos que AINDA estão na fila do checkout (`naFila`: os ids do
   atendido não conferido) → número. A aprovação desconta isso da fila da hora da contagem (lib/checkout/rotas-galpao-local):
   essas peças não estão mais na prateleira (a NF já baixou no Bling, a separação já tirou da contagem) — sem o desconto, a
   peça que a própria lista tirou deixava o produto "com pedido em aberto" na aprovação. Na dúvida a conta é a menor: bloqueia,
   nunca libera no escuro.
   · POR GRUPO DE LISTAS (Codex #1155): as listas da corrente (a que levou o resto de uma encerrada) dividem pedidos, e a peça
     pega numa serve a qualquer pedido do grupo. Por grupo (as linhas do produto ligadas por um pedido em comum): o pego de todas
     e, de cada pedido, a precisão dele (a maior das linhas: a que veio de uma encerrada traz a precisão inteira); o pego serve
     primeiro a quem já saiu da fila (a mesma conta de sobraDe).
   · O PEGO QUE UMA RECONTAGEM DA POSIÇÃO JÁ COBRIU NÃO CONTA (Codex #1155, 2ª e 3ª): o bipe errado se corrige recontando a
     posição (a contagem volta, a lista não) — a contagem de verdade da posição DEPOIS do bipe já diz o que está nela. Vem da
     contagem lembrada (`recontagensDe`): a posição que ficou vazia depois (o ➡️ Mover levou tudo) continua recontada. O bipe
     sem a hora (de antes desta versão) usa a da criação da lista; o de antes de a contagem lembrar (`desde`) não conta.
   · A lista de antes do `por_pedido`, só se TODOS os pedidos dela ainda estão na fila. A cancelada não conta. O arquivo que
     não lê, ou a contagem que não diz as recontagens: 0 — a fila fica inteira.
   O arquivo é lido uma vez por versão (a aprovação pergunta de cada produto — Codex #1155): fica guardado, por produto, até
   mudar no disco (ou esta peça gravar). A contagem só é perguntada pelo produto que tem o que descontar */
const _indiceSep = new Map();   /* arquivo → { versao, porSku: Map(chave → [{ pp, pegar, criada_em, pedidos }]) } */
function indiceDaSeparacao(arquivo) {
  let st;
  try { if (!arquivoExiste(arquivo)) return new Map(); st = fs.statSync(arquivo); } catch (e) { return null; }
  const versao = st.ino + '|' + st.mtimeMs + '|' + st.size;   /* (a gravação troca o arquivo inteiro: outro ino) */
  const ja = _indiceSep.get(arquivo);
  if (ja && ja.versao === versao) return ja.porSku;
  let d;
  try { d = JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (e) { return null; }
  if (!d || !d.listas || typeof d.listas !== 'object' || Array.isArray(d.listas)) return null;
  const porSku = new Map();
  for (const id of Object.keys(d.listas)) {
    const l = d.listas[id];
    if (!l || l.estado === 'cancelada' || !Array.isArray(l.linhas)) continue;
    for (const ln of l.linhas) {
      if (!ln || !ln.chave || !Array.isArray(ln.pegar)) continue;
      const a = porSku.get(ln.chave) || []; porSku.set(ln.chave, a);
      a.push({ lista: id, pp: ln.por_pedido && typeof ln.por_pedido === 'object' ? ln.por_pedido : null, pegar: ln.pegar, criada_em: l.criada_em || null,
        pedidos: Array.isArray(l.pedidos) ? l.pedidos.map(idDe) : [] });
    }
  }
  _indiceSep.set(arquivo, { versao, porSku });
  return porSku;
}
function separadoDaFila(arquivo, sku, naFila, recontagensDe, deAntes) {   /* (30/12) `deAntes`: os códigos que o produto já teve (galpao-estoque › skusDeAntes) — as listas de então */
  const k = chaveSku(sku);
  if (!k || !arquivo || typeof recontagensDe !== 'function') return 0;
  const porSku = indiceDaSeparacao(arquivo);
  /* (Codex #2539) a mesma lista com os dois códigos é UMA linha: o pedido precisa da soma dos dois, não do maior (que é a conta entre listas da corrente) */
  const doSku = [];
  for (const x of porSku ? [].concat(...[k].concat(deAntes || []).map((c) => porSku.get(c) || [])) : []) {
    const i = x.pp ? doSku.findIndex((y) => y.lista === x.lista && y.pp) : -1;
    if (i < 0) { doSku.push(x); continue; }
    const pp = Object.assign({}, doSku[i].pp);
    for (const pid of Object.keys(x.pp)) pp[pid] = (Number(pp[pid]) || 0) + (Number(x.pp[pid]) || 0);
    doSku[i] = Object.assign({}, doSku[i], { pp, pegar: doSku[i].pegar.concat(x.pegar) });
  }
  if (!doSku.length) return 0;
  const fila = naFila instanceof Set ? naFila : new Set((Array.isArray(naFila) ? naFila : []).map((x) => String(x).trim()));
  /* a conta, com o pego de cada linha (`pegoDe`) */
  const conta = (pegoDe) => {
    let total = 0;
    const linhas = [];
    for (const x of doSku) {
      const pego = pegoDe(x);
      if (x.pp) linhas.push({ pego, pp: x.pp });
      else if (pego > 0 && x.pedidos.length && x.pedidos.every((id) => fila.has(id))) total += pego;
    }
    /* os grupos: as linhas ligadas por um pedido em comum */
    const pai = linhas.map((x, i) => i);
    const raiz = (i) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; };
    const deQuem = {};
    linhas.forEach((x, i) => { for (const pid of Object.keys(x.pp)) { if (pid in deQuem) pai[raiz(i)] = raiz(deQuem[pid]); else deQuem[pid] = i; } });
    const grupos = {};
    linhas.forEach((x, i) => {
      const g = grupos[raiz(i)] || (grupos[raiz(i)] = { pego: 0, precisa: {} });
      g.pego += x.pego;
      for (const pid of Object.keys(x.pp)) g.precisa[pid] = Math.max(g.precisa[pid] || 0, Number(x.pp[pid]) || 0);
    });
    for (const g of Object.values(grupos)) {
      if (!(g.pego > 0)) continue;
      let naQ = 0, fora = 0;
      for (const pid of Object.keys(g.precisa)) { if (fila.has(pid)) naQ += g.precisa[pid]; else fora += g.precisa[pid]; }
      total += Math.min(naQ, Math.max(0, g.pego - fora));
    }
    return total;
  };
  const envios = (p) => (Array.isArray(p && p.envios) ? p.envios : []);
  /* sem a recontagem a conta só pode ser maior: o que dá 0 assim não pergunta à contagem (a aprovação pergunta de cada produto) */
  if (!conta((x) => x.pegar.reduce((n, p) => envios(p).reduce((m, e) => m + (Number(e && e.q) || 0), n), 0))) return 0;
  const ct = recontagensDe(k);
  if (!ct || !ct.ok || !ct.recontagens || !ct.desde) return 0;
  const desde = Date.parse(ct.desde);
  /* o pego que a recontagem da posição ainda não cobriu */
  return conta((x) => {
    let n = 0;
    for (const p of x.pegar) {
      const ultima = Date.parse(ct.recontagens[p && p.endereco]);   /* (NaN: a posição não foi recontada) */
      for (const e of envios(p)) {
        const em = Date.parse((e && e.em) || x.criada_em);
        if (!(em >= 0) || em < desde) continue;   /* (sem a hora, ou de antes de a contagem lembrar: não dá pra saber) */
        if (ultima > em) continue;
        n += Number(e && e.q) || 0;
      }
    }
    return n;
  });
}

/* 07/12 — O PEDIDO FOI SEPARADO PELO WMS? (a trava do checkout — o dono: "Não se libera pedido sem q o produto do pedido tenha sido
   separado seguindo o wms separação. A não ser q não tenha WMS. Se tiver sem WMS, manda o funcionário informar e só depois libera";
   o fora do WMS é contado na posição e separado pela lista — aContar). Pelas listas NÃO canceladas que têm o pedido:
   · nenhuma → `sem_lista` (não foi separado pelo WMS);
   · cada produto do pedido nelas (o kit já nos componentes; a quantidade quebrada e o sem SKU, não: esses se pegam como hoje): as
     peças pegas servem a qualquer pedido do GRUPO — as linhas do produto ligadas por um pedido em comum (a lista que levou o resto de
     uma encerrada; a mesma conta de separadoDaFila) —, e as dos pedidos já FINALIZADOS (`finalizados`: os ids conferidos) saíram
     com eles. O pego do grupo, menos o que os finalizados precisavam, tem que cobrir o que este pedido precisa. A linha de antes do
     `por_pedido`: tudo pego e nada pra contar.
   (v124 — revisão de 08/12: "a lista foi criada para uma unidade e essa unidade foi separada. Depois, atualizei o pedido em cache
   para três unidades. A finalização aceitou") A COMPOSIÇÃO DE AGORA: `atual` — os itens do pedido hoje, com o kit nos componentes
   (lib/checkout/separacao › itensDoPedido, a mesma régua da lista). O pedido que precisa de MAIS do que a lista guardou (ou de um
   produto que a lista não tem) trava com `mudou` — a próxima lista criada leva a diferença (criarLista), aproveitando o que já
   foi separado; a peça a mais não sai das dos outros pedidos do grupo, nem sobrando (Codex #1188: o finalizado só desconta o que
   a lista guardou pra ele). O que precisa de MENOS continua precisando do que a lista guardou, como antes desta versão (Codex
   #1188: finalizar com menos deixava a conta do grupo, a sobra das encerradas e a aprovação do estoque descontando o que ele não
   levou — anotado no NORTE-WMS). Só o produto e a quantidade contam (foto e EAN mudados não mexem na coleta). Sem `atual` (sem o cache do pedido, ou sem itens), o que a lista guardou, como antes. O produto
   quebrado ou sem SKU, e a linha de antes do `por_pedido` (não diz de quem é cada peça), também como antes.
   (25/12, auditoria do Codex A010 — "uma peça colocada na caixa do pedido A libera o pedido B") COM O 🛒 CARRINHO A PEÇA É DO PEDIDO: a
   posta na caixa (ou fora dela, marcada) de A é só do A, e a que ainda está na mão não é de ninguém — quem diz é o bipe da caixa
   (`postos`). Só o que foi pego SEM carrinho serve a qualquer pedido do grupo; e, no grupo que tem carrinho, até o que essas listas
   traziam pra cada um (senão a peça sem carrinho do A soltaria o B do carrinho). `na_mao`: tem peça dele pega esperando a caixa
   → { ok: true, separado, sem_lista?, falta: [{ sku, descricao, precisa, pego, mudou?, na_mao? }] } | { ok: false, erro } — o arquivo que
   não lê não libera no escuro */
/* (v124) a composição de agora por produto → Map(CHAVE → { qtd, sku, descricao, ean }) | null (sem itens: não se sabe). O produto
   com quantidade quebrada em algum item fica `quebrada` (não se confere: pega como hoje). O EAN do pedido vai pra linha da
   diferença (Codex #1188: o código que não está no índice do catálogo só se bipa pelo EAN da linha) */
function composicaoDe(atual, hoje) {
  if (!Array.isArray(atual) || !atual.length) return null;
  const m = new Map();
  for (const it of atual) {
    const k = it && it.sku != null ? chaveSku(typeof hoje === 'function' ? hoje(it.sku) : it.sku) : '';
    if (!k || k === SEM_SKU) continue;
    const bruto = Number(it.qtd), q = inteiro(it.qtd);
    if (!(bruto > 0)) continue;
    const x = m.get(k) || { qtd: 0, sku: String(it.sku).trim(), descricao: it.descricao || '', ean: '', quebrada: false };
    if (Number.isInteger(q)) x.qtd += q; else x.quebrada = true;
    if (!x.ean && it.ean) x.ean = String(it.ean).slice(0, 20);
    m.set(k, x);
  }
  return m;
}
function separacaoDoPedido(arquivo, id, finalizados, atual, hoje) {   /* (30/12) `hoje`: sku → o código de hoje (galpao-estoque › skuDeHoje) — o separado antes da troca é o mesmo produto */
  const alvo = String(id == null ? '' : id).trim();
  if (!alvo) return { ok: false, erro: 'falta o pedido' };
  let d;
  try {
    if (!arquivoExiste(arquivo)) return { ok: true, separado: false, sem_lista: true, falta: [] };
    d = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  } catch (e) { return { ok: false, erro: 'não consegui ler as listas de separação' }; }
  if (!d || !d.listas || typeof d.listas !== 'object' || Array.isArray(d.listas)) return { ok: false, erro: 'não consegui ler as listas de separação' };
  comOsCodigosDeHoje(d, hoje);
  const sairam = finalizados instanceof Set ? finalizados : new Set((Array.isArray(finalizados) ? finalizados : []).map((x) => String(x).trim()));
  const validas = Object.values(d.listas).filter((l) => l && l.estado !== 'cancelada' && Array.isArray(l.linhas));
  const dele = new Set(validas.filter((l) => Array.isArray(l.pedidos) && l.pedidos.some((p) => p && idDe(p) === alvo)));
  if (!dele.size) return { ok: true, separado: false, sem_lista: true, falta: [] };
  /* as linhas de cada produto, de TODAS as listas válidas (o grupo pode passar por uma lista que não tem este pedido) */
  const porK = new Map();
  for (const l of validas) {
    for (const ln of l.linhas) {
      if (!ln || !temSku(ln) || ln.fracionada || !Array.isArray(ln.pegar)) continue;
      const a = porK.get(ln.chave) || []; porK.set(ln.chave, a);
      a.push({ ln, l, pp: ln.por_pedido && typeof ln.por_pedido === 'object' ? ln.por_pedido : null });
    }
  }
  const pegoDe = (ln) => ln.pegar.reduce((s, p) => s + (Number(p.pegou) || 0), 0);
  const falta = [];
  /* (v124) a composição de agora; os produtos das listas deste pedido (também a linha quebrada ou sem SKU: ela não trava, e o
     produto dela não é "o que a lista não tem") */
  const agora = composicaoDe(atual, hoje), nasListas = new Set();
  /* (Codex #1188, 4ª rodada) O PEDIDO QUE CRESCEU (está numa lista da diferença — o `mudou` dele lá) não finaliza com as peças que
     os outros pedidos do grupo, ainda não finalizados, precisam: a lista da diferença leva só o que falta DELE, então o que ele
     tirasse dos outros ficaria sem lista pra repor (a diferença cancelada ou encerrada sem separar: o outro sairia com peça não
     separada). Ele espera a diferença ser separada; o de antes dele (sem diferença), como sempre.
     (v126, Codex #1188 5ª rodada) Só no PRODUTO que cresceu — o que está na linha dele de uma lista da diferença: nos outros
     produtos do pedido, a conta de sempre (antes, o pedido que ganhou o Y esperava os outros pedidos também no X) */
  const comMudou = new Set([...dele].filter((l) => l.pedidos.some((p) => p && idDe(p) === alvo && p.mudou)));
  const cresceuEm = new Set(), fracionadaEm = new Set();
  for (const l of validas) for (const ln of l.linhas) {
    if (!ln || !ln.chave) continue;
    const pp = ln.por_pedido && typeof ln.por_pedido === 'object' ? ln.por_pedido : null;
    const meuNaLinha = pp ? Number(pp[alvo]) > 0 : dele.has(l);
    if (meuNaLinha) nasListas.add(ln.chave);
    if (meuNaLinha && pp && comMudou.has(l) && !ln.fracionada) cresceuEm.add(ln.chave);
    /* (v126, Codex #1188 5ª rodada) o produto dele numa linha QUEBRADA (outro pedido com metro: a linha fica sem posição, pega
       como hoje) não se compara — a mesma regra da lista nova (criarLista › naoCompara): conta o que as outras guardaram */
    if (meuNaLinha && ln.fracionada) fracionadaEm.add(ln.chave);
  }
  for (const [k, linhas] of porK) {
    const ln0 = (linhas.find((x) => x.pp && Number(x.pp[alvo]) > 0) || linhas.find((x) => !x.pp && dele.has(x.l)) || {}).ln;
    if (!ln0) continue;
    const hoje = agora ? agora.get(k) : null;   /* (v124) o que o pedido precisa dele AGORA (sem ele na composição: nada) */
    /* a linha de antes do por_pedido (na lista deste pedido): tudo pego e nada pra contar */
    for (const x of linhas) {
      if (x.pp || !dele.has(x.l)) continue;
      const resta = x.ln.pegar.reduce((s, p) => s + restaDe(p), 0) + aContar(x.ln);
      if (resta > 0) falta.push({ sku: x.ln.sku, descricao: x.ln.descricao || '', precisa: resta + pegoDe(x.ln), pego: pegoDe(x.ln) });
    }
    /* o grupo deste pedido: as linhas com por_pedido ligadas por um pedido em comum */
    const comPp = linhas.filter((x) => x.pp);
    const grupo = new Set(), pids = new Set([alvo]);
    for (let mudou = true; mudou;) {
      mudou = false;
      for (const x of comPp) {
        if (grupo.has(x) || !Object.keys(x.pp).some((pid) => pids.has(pid))) continue;
        grupo.add(x); mudou = true;
        for (const pid of Object.keys(x.pp)) pids.add(pid);
      }
    }
    if (!grupo.size) continue;
    let pego = 0, temCarrinho = false, naMao = false;   /* (`pego`: sem carrinho — A010) */
    const precisa = {}, postos = {}, trouxe = {};
    const mais = (o, pid, v) => { o[pid] = (o[pid] || 0) + (Number(v) || 0); };
    for (const x of grupo) {
      for (const pid of Object.keys(x.pp)) precisa[pid] = Math.max(precisa[pid] || 0, Number(x.pp[pid]) || 0);
      if (x.l.carrinho && (x.ln.leva || x.ln.postos)) {   /* (a lista com carrinho de antes do bipe da caixa não tem nem um nem outro: a conta de sempre) */
        temCarrinho = true;
        for (const pid of Object.keys(x.ln.postos || {})) mais(postos, pid, x.ln.postos[pid]);
        if (Number(x.pp[alvo]) > 0 && aColocar(x.l, x.ln) > 0) naMao = true;
        continue;
      }
      pego += pegoDe(x.ln);
      for (const pid of Object.keys(x.pp)) mais(trouxe, pid, x.ln.leva ? x.ln.leva[pid] : x.pp[pid]);
    }
    /* o que o pedido precisa das peças pegas sem carrinho */
    const doGrupo = (pid) => (temCarrinho ? Math.min(Math.max(0, precisa[pid] - (postos[pid] || 0)), trouxe[pid] || 0) : precisa[pid]);
    let levaram = 0;
    for (const pid of Object.keys(precisa)) if (pid !== alvo && sairam.has(pid)) levaram += doGrupo(pid);
    let deles = 0;
    if (cresceuEm.has(k)) for (const pid of Object.keys(precisa)) if (pid !== alvo && !sairam.has(pid)) deles += doGrupo(pid);
    const sobrou = Math.max(0, pego - levaram - deles);
    const daLista = precisa[alvo] || 0, livre = temCarrinho ? (postos[alvo] || 0) + Math.min(sobrou, doGrupo(alvo)) : sobrou, mao = naMao ? { na_mao: true } : {};
    const meu = !agora || (hoje && hoje.quebrada) || fracionadaEm.has(k) ? daLista : Math.max(daLista, hoje ? hoje.qtd : 0);   /* (a menos: o da lista) */
    /* (Codex #1188) o que o pedido tem a MAIS do que as listas guardaram pra ele não sai das peças do grupo, nem sobrando: elas são
       dos outros pedidos, e o finalizado só desconta o que a lista guardou pra ele (A×1 e B×3 pegas, o A vira ×3: com as do B, o A
       sairia com 3 e o B depois também — 6 peças com 4 pegas). Trava até a diferença entrar numa lista (criarLista: o por_pedido
       dele passa a ser o de agora, e aí o finalizado desconta o certo); o pego dele é o que as listas guardaram pra ele */
    if (meu > daLista) falta.push({ sku: ln0.sku, descricao: ln0.descricao || '', precisa: meu, pego: Math.min(livre, daLista), mudou: true });
    else if (meu > livre) falta.push(Object.assign({ sku: ln0.sku, descricao: ln0.descricao || '', precisa: meu, pego: livre }, mao));
  }
  /* (v124) o produto que o pedido tem AGORA e as listas dele não têm: trava (a próxima lista leva) */
  if (agora) for (const [k, x] of agora) if (!x.quebrada && x.qtd > 0 && !nasListas.has(k)) falta.push({ sku: x.sku, descricao: x.descricao, precisa: x.qtd, pego: 0, mudou: true });
  return { ok: true, separado: !falta.length, falta };
}

/* 02/01/2027 — O QUE FOI EMBORA SEM BAIXAR DA CONTAGEM quando o pedido `id` é finalizado → { ok, itens: [{ sku, levou, qtd, difere }] } | { ok: false, erro }. Não é o que falta pra
   finalizar (separacaoDoPedido): é a conta do grupo — quem baixa a contagem é o bipe na posição, e cada peça bipada serve a UM pedido, seja qual for (a que estava na mão, ou foi pra caixa
   do 🛒 de outro). `levou`: as peças que o pedido levou, pela composição de AGORA (`atual`, as caixas de cada produto abertas); `qtd`: as que não tinham bipe. `antes`: { SKU: { pedido:
   { qtd, sem } } }, isso mesmo dos que já foram (lib/galpao-trocados › levou — Codex #2824); o que não está lá levou o que as listas guardaram pra ele, tudo bipado. `difere`: este não é
   assim, e quem chama guarda. A linha quebrada, e a de antes do `por_pedido`, não se contam */
function saiuSemBaixar(arquivo, id, finalizados, atual, hoje, antes) {
  const alvo = String(id).trim(), sairam = new Set([...finalizados].map((x) => String(x).trim())), ls = lerListasDaSaida(arquivo, hoje); sairam.delete(alvo);
  if (!ls) return { ok: false, erro: 'não consegui ler as listas de separação' };
  const leva = composicaoDe(atual, hoje) || new Map();   /* e o produto que a lista guardou pra ele e saiu do pedido: levou nenhum */
  for (const l of ls) for (const ln of l.linhas) if (ln && ln.chave && ln.por_pedido && Number(ln.por_pedido[alvo]) > 0 && !leva.has(ln.chave)) leva.set(ln.chave, { qtd: 0, sku: ln.sku });
  const itens = [];
  for (const [k, x] of leva) {
    const linhas = []; let naoConta = x.quebrada;
    for (const l of ls) for (const ln of l.linhas) {
      if (!ln || ln.chave !== k || !Array.isArray(ln.pegar)) continue;
      const pp = ln.por_pedido && typeof ln.por_pedido === 'object' ? ln.por_pedido : null, dele = pp ? Number(pp[alvo]) > 0 : (l.pedidos || []).some((p) => p && idDe(p) === alvo);
      if (dele && (ln.fracionada || !pp)) naoConta = true; if (pp && !ln.fracionada) linhas.push({ l, ln, pp });
    }
    if (naoConta) continue;
    const pids = new Set([alvo]), grupo = new Set();
    for (let mudou = true; mudou;) { mudou = false; for (const y of linhas) if (!grupo.has(y) && Object.keys(y.pp).some((p) => pids.has(p))) { grupo.add(y); mudou = true; for (const p of Object.keys(y.pp)) pids.add(p); } }
    const precisa = {}, naLista = new Map(); let bipadas = 0;
    for (const y of grupo) { bipadas += y.ln.pegar.reduce((s, p) => s + (Number(p.pegou) || 0), 0); const nl = naLista.get(y.l) || {}; naLista.set(y.l, nl); for (const p of Object.keys(y.pp)) { nl[p] = (nl[p] || 0) + (Number(y.pp[p]) || 0); precisa[p] = Math.max(precisa[p] || 0, nl[p]); } }
    let usadas = 0; const jaFoi = (antes && antes[k]) || {}; for (const p of Object.keys(precisa)) if (p !== alvo && sairam.has(p)) usadas += jaFoi[p] ? Math.max(0, jaFoi[p].qtd - jaFoi[p].sem) : precisa[p];
    const qtd = Math.max(0, x.qtd - Math.max(0, bipadas - usadas));
    itens.push({ sku: x.sku, levou: x.qtd, qtd, difere: qtd > 0 || x.qtd !== (precisa[alvo] || 0) });
  }
  return { ok: true, itens };
}
function lerListasDaSaida(arquivo, hoje) {
  try {
    if (!arquivoExiste(arquivo)) return [];
    const d = JSON.parse(fs.readFileSync(arquivo, 'utf8')); if (!d || !d.listas || typeof d.listas !== 'object' || Array.isArray(d.listas)) return null;
    comOsCodigosDeHoje(d, hoje); return Object.values(d.listas).filter((l) => l && l.estado !== 'cancelada' && Array.isArray(l.linhas));
  } catch (e) { return null; }
}

/* 02/01/2027 — O PEDIDO QUE SAIU DA FILA COM A LISTA ABERTA (cancelado, quase sempre): a lista seguia pedindo as peças dele → { pedidos: [numero], itens: [{ sku, qtd }] }: os que não
   estão na fila (`fila`: [id]) nem foram finalizados (`finalizados`: Set), e o que ainda falta pegar só por causa deles — o que já foi pego serve primeiro a quem ficou | null (nenhum, a
   lista não está aberta, ou não se sabe). O que for pego assim mesmo volta pelo 🚚 A guardar (lib/galpao-venda-cancelada) */
function sairamDaFila(arquivo, id, fila, finalizados) {
  const l = Array.isArray(fila) && finalizados ? (lerListas(arquivo) || []).find((x) => x.id === id && x.estado === 'aberta') : null; if (!l || !Array.isArray(l.pedidos)) return null;
  const na = new Set(fila.map((x) => String(x).trim())), fora = l.pedidos.filter((p) => p && !na.has(idDe(p)) && !finalizados.has(idDe(p))); if (!fora.length) return null;
  const ids = new Set(fora.map(idDe)), itens = [];
  for (const ln of l.linhas) {
    if (!ln || !ln.por_pedido || ln.fracionada || !Array.isArray(ln.pegar)) continue;
    const leva = ln.leva || ln.por_pedido; let ficam = 0, deles = 0; for (const p of Object.keys(leva)) if (ids.has(p)) deles += Number(leva[p]) || 0; else ficam += Number(leva[p]) || 0;
    const pego = ln.pegar.reduce((s, p) => s + (Number(p.pegou) || 0), 0), falta = ln.pegar.reduce((s, p) => s + restaDe(p), 0), qtd = Math.min(deles, Math.max(0, falta - Math.max(0, ficam - pego)));
    if (qtd > 0) itens.push({ sku: ln.sku, qtd });
  }
  return { pedidos: fora.map((p) => p.numero || idDe(p)), itens };
}

/* (08/12, passo 7d) AS CAIXAS DO 🛒 CARRINHO DE UM PEDIDO — o checkout mostra ao abrir o pedido (o estoquista trouxe o carrinho): das
   listas não canceladas que levaram o pedido numa caixa, a mais nova primeiro → { ok, caixas: [{ caixa, carrinho, lista, criada_em,
   aberta, postos, liberada?, fora_da_caixa? }] } | { ok:false, erro } — `postos`: as peças já postas nela; `aberta`: a lista ainda está separando (pode vir mais);
   (12/12, o "não coube") `fora_da_caixa`: o pedido que não coube em caixa livre nenhuma (`caixa` null) — as peças estão com o carrinho;
   (Codex, revisão de 11/12 — item 4) `liberada`: { em, quem } — alguém 🔓 liberou a caixa antes do checkout (as peças foram pra embalagem;
   outro pedido pode estar nela agora).
   Só leitura do arquivo (nada é acertado nem gravado); o que não existe = nenhuma caixa; o que não lê diz que não leu */
/* 25/12 (auditoria do Codex A011) A VERSÃO DA CAIXA DO PEDIDO (`rev`): a lista e quantas vezes ele trocou de caixa nela — 01 → 03 → 01 é o
   mesmo código, mas as peças saíram e voltaram: a conferência de antes não vale mais */
const revDaCaixa = (l, pid) => l.id + ':' + (Array.isArray(l.trocas) ? l.trocas.filter((x) => x && x.pid === pid).length : 0);
function caixasDoPedido(arquivo, id) {
  let d;
  try {
    if (!arquivoExiste(arquivo)) return { ok: true, caixas: [] };
    d = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  } catch (e) { return { ok: false, erro: 'não consegui ler as listas de separação' }; }
  if (!d || !d.listas || typeof d.listas !== 'object' || Array.isArray(d.listas)) return { ok: false, erro: 'não consegui ler as listas de separação' };
  const pid = String(id == null ? '' : id).trim(), r = [];
  if (!pid) return { ok: true, caixas: [] };
  for (const lid of Object.keys(d.listas)) {
    const l = d.listas[lid];
    if (!l || l.estado === 'cancelada' || !l.carrinho || !Array.isArray(l.pedidos)) continue;
    const p = l.pedidos.find((x) => x && x.id != null && idDe(x) === pid && (x.caixa || x.fora_da_caixa));
    if (!p) continue;
    const postos = (Array.isArray(l.linhas) ? l.linhas : []).reduce((s, ln) => s + ((ln && ln.postos && Number(ln.postos[pid])) || 0), 0);
    const lib = p.caixa && l.liberadas && typeof l.liberadas === 'object' ? l.liberadas[p.caixa] : null;
    r.push(Object.assign({ caixa: p.caixa || null, carrinho: l.carrinho.numero, lista: l.id, criada_em: l.criada_em, aberta: l.estado === 'aberta', postos, rev: revDaCaixa(l, pid) }, p.caixa ? {} : { fora_da_caixa: true },
      lib ? { liberada: { em: lib.em || null, quem: lib.quem || null } } : {}));   /* (12/12, o "não coube": o pedido fora da caixa — `caixa` null) */
  }
  r.sort((a, b) => (String(a.criada_em) < String(b.criada_em) ? 1 : -1));
  return { ok: true, caixas: r };
}

/* (11/12, Codex — revisão de 11/12, item 4 parte B) O PEDIDO NA CAIXA DO 🛒 CARRINHO — o checkout bipa a caixa e abre o pedido dela (o
   dono: "bipar a caixa do carrinho, o endereco, pra ter certeza q o estoquista ta pegando os produtos corretos para o pedido"): das listas
   não canceladas, o pedido posto nesta caixa que ninguém liberou (nem o 🔓 nem o checkout — `liberadas`) e o da lista ainda separando → { ok, caixa, pedidos: [{ id, numero, lista, criada_em, aberta, postos }] } | { ok:false, st, erro }. O checkout
   abre o que está na fila dele (o finalizado que ainda não ganhou a marca não está). Só leitura do arquivo */
function pedidosDaCaixa(arquivo, caixa) {
  const cx = CAR.ler(caixa);
  if (!cx) return { ok: false, st: 400, erro: 'não é a etiqueta de uma caixa do carrinho (ex.: CAR-1-03)' };
  let d;
  try {
    if (!arquivoExiste(arquivo)) return { ok: true, caixa: cx.codigo, pedidos: [] };
    d = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  } catch (e) { return { ok: false, st: 500, erro: 'não consegui ler as listas de separação' }; }
  if (!d || !d.listas || typeof d.listas !== 'object' || Array.isArray(d.listas)) return { ok: false, st: 500, erro: 'não consegui ler as listas de separação' };
  const r = [];
  for (const lid of Object.keys(d.listas)) {
    const l = d.listas[lid];
    if (!l || !l.carrinho || !Array.isArray(l.pedidos)) continue;   /* (a cancelada não tem peça posta: sai pela conta abaixo) */
    if (l.liberadas && typeof l.liberadas === 'object' && l.liberadas[cx.codigo]) continue;
    for (const p of l.pedidos) {
      if (!p || p.id == null || p.caixa !== cx.codigo) continue;
      const pid = idDe(p), postos = (Array.isArray(l.linhas) ? l.linhas : []).reduce((s, ln) => s + ((ln && ln.postos && Number(ln.postos[pid])) || 0), 0);
      if (l.estado !== 'aberta' && !(postos > 0)) continue;   /* (a fechada sem peça posta pra ele: a caixa não tem nada dele) */
      r.push({ id: pid, numero: p.numero || pid, lista: l.id, criada_em: l.criada_em, aberta: l.estado === 'aberta', postos, rev: revDaCaixa(l, pid) });
    }
  }
  return { ok: true, caixa: cx.codigo, pedidos: r };
}

module.exports = { criar, sairamDaFila, saiuSemBaixar, trocarPedido, lerListas, gravarCodigosDeHoje, cortarEmPartes, parteDe, MAX_PARTES, separadoDaFila, separacaoDoPedido, caixasDoPedido, pedidosDaCaixa, MAX_LINHAS, MAX_PEDIDOS, GUARDAR_DIAS };
