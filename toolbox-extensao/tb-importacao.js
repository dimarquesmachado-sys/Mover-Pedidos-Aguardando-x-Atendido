'use strict';
/* ══════════════════════════════════════════════════════════════════════
   tb-importacao.js — leitura do retorno do importador de XML do Bling
   (compartilhada pelos blocos Magalu e Shopee do ct-nf.js, e testável
   em Node sem DOM: scripts/teste-ct-nf-contagem.js)
   ══════════════════════════════════════════════════════════════════════
   POR QUE EXISTE (raio-x de 07/09, caso "31/31/31" da AMB):
   a mensagem de DUPLICADA do Bling contém as duas frases — "XML não
   importado" E "já está registrada" — então a contagem antiga somava a
   mesma nota nos dois contadores. Como o registro de importadas só
   rodava com nao_importados === 0, ele parou de rodar em 03/09 e toda
   nota importada com sucesso virou pendente eterno (bola de neve de 31,
   provada pelo /fbs/raio-x: as 31 estavam TODAS no Bling, com id).

   INVARIANTE: recusa por JÁ EXISTIR é presença confirmada — nunca conta
   como falha; só FALHA REAL (recusa por outro motivo) ou resposta VAZIA
   (200 sem conteúdo não é evidência de processamento) segura o registro.

   COMO CLASSIFICA: para cada ocorrência de "XML não importado", olha a
   JANELA À FRENTE (até a próxima ocorrência, teto de 240 chars) — o
   motivo vem depois da frase. Se a janela tem "já está registrada", é
   duplicada; senão, falha real. Escolha CONSERVADORA de propósito: um
   layout que não conheçamos vira falha real (não marca por engano e a
   nota re-tenta, visível), nunca o contrário — e o corpo agora fica
   guardado (campo `corpo`, e no resumo que o registrar envia ao
   servidor) pra refinar com o texto verdadeiro se aparecer um formato
   novo, em vez de voltar à adivinhação.
   ══════════════════════════════════════════════════════════════════════ */

function resumirImportacaoBling(txt) {
  // tira os marcadores de CDATA antes das tags, senao sobra "]]>" no texto
  const limpo = String(txt || '')
    .replace(/<!\[CDATA\[/g, ' ').replace(/\]\]>/g, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const conta = re => (limpo.match(re) || []).length;

  const RE_DUP = /já está registrada|ja esta registrada/i;
  const reNao = /XML não importado|XML nao importado/gi;
  const posicoes = [];
  let m;
  while ((m = reNao.exec(limpo))) posicoes.push(m.index);

  let falhasReais = 0;
  for (let i = 0; i < posicoes.length; i++) {
    const ini = posicoes[i];
    const fim = Math.min((i + 1 < posicoes.length) ? posicoes[i + 1] : limpo.length, ini + 240);
    if (!RE_DUP.test(limpo.slice(ini, fim))) falhasReais++;
  }

  const corpo = limpo.trim();
  return {
    ja_registradas: conta(/já está registrada|ja esta registrada/gi),
    eram_de_entrada: conta(/Para importar notas de entrada/gi),
    nao_importados: conta(/XML não importado|XML nao importado/gi), // contagem BRUTA da frase (compat com resumos antigos)
    falhas_reais: falhasReais,
    corpo_vazio: corpo === '',
    trecho: corpo.slice(0, 300),
    corpo: corpo.slice(0, 2000),
  };
}

/* 16/12/2026 — auditoria do Codex (A240/A246, o lado da extensão): o servidor do Shopee Full passou a dizer quando a última
   busca veio INCOMPLETA ou FALHOU (tipo recusado, consulta/download recusado, ZIP ilegível) no campo `alerta` do /fbs/ext/estado.
   Antes a extensão olhava só `precisa`: com zero notas novas ela dizia "nada novo pra importar" — e ficava invisível — justamente
   quando havia nota que não chegou. Esta função decide o que o bloco da Shopee mostra, a partir do estado do servidor:
     - nota nova                → importar (o alerta, se houver, vai junto no texto)
     - sem nota nova + alerta   → mostra o alerta SEMPRE (mesmo abrindo o Bling sem Ctrl+Alt+S): é falha que o operador precisa ver
     - busca forçada que falhou → o aviso de estado possivelmente velho (como antes)
     - sem nada                 → "nada novo" (invisível no automático, como antes) */
function estadoFbsShopee(j, quem, buscaFalhou) {
  const alerta = j && j.alerta ? String(j.alerta) : null;
  const cor = alerta && /🚨/.test(alerta) ? '#f28b82' : '#fdd663';
  if (j && j.precisa) {
    const partes = [];
    if (j.novas_saida) partes.push(j.novas_saida + ' de saída');
    if (j.novas_entrada) partes.push(j.novas_entrada + ' de entrada');
    const t = quem + ': ' + (partes.length ? partes.join(' e ') : 'nada') + ' pra importar.';
    return { modo: 'importar', texto: alerta ? alerta + '\n' + t : t, cor: alerta ? cor : null, mostrarSempre: true };
  }
  if (alerta) return { modo: 'alerta', texto: alerta, cor, mostrarSempre: true };
  if (buscaFalhou) return { modo: 'busca_falhou', texto: '⚠ A BUSCA forçada falhou (' + buscaFalhou + ') — mostrando o último estado que o servidor já tinha (pode estar desatualizado). Tente de novo ou confira o serviço.', cor: '#fdd663', mostrarSempre: false };
  return { modo: 'nada', texto: quem + ': nada novo pra importar da Shopee Full.', cor: '#81c995', mostrarSempre: false };
}

/* Codex #1360: durante a importação (e no resultado dela) o alerta da busca segue na tela — senão o "Baixando…" do automático o
   apagava antes de aparecer, e o "✓ Pronto" sumia com o painel em 8 s. Com alerta, a cor é a do alerta (o verde não esconde a
   falha) e o painel não some sozinho. */
function comAlertaFbs(alerta, texto, cor) {
  if (!alerta) return { texto, cor, podeSumir: true };
  const corAlerta = /🚨/.test(String(alerta)) ? '#f28b82' : '#fdd663';
  return { texto: String(alerta) + '\n' + texto, cor: (!cor || cor === '#81c995') ? corAlerta : cor, podeSumir: false };
}

/* 17/12/2026 (o dono, print da AMB: "não consegui baixar o ZIP de saída (HTTP 404)" no bloco NF-e Magalu → Bling): o servidor
   diz POR QUE recusou ("nenhuma nota nova nesse arquivo", "arquivo não está mais no disco"...) e a mensagem jogava isso fora —
   só o número 404, que serve pra três causas diferentes. Agora a falha leva o motivo do servidor junto. */
async function falhaDownloadZip(rz, rotulo) {
  let motivo = '';
  try {
    const t = await rz.text();
    try { const j = JSON.parse(t); motivo = String((j && (j.erro || j.error)) || ''); } catch (e) { motivo = String(t || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
  } catch (e) { motivo = ''; }
  motivo = motivo.slice(0, 160);
  return new Error('não consegui baixar o ZIP de ' + rotulo + ' (HTTP ' + rz.status + (motivo ? ': ' + motivo : '') + ')');
}

/* 17/12/2026 (o dono: "NUNCA LIBERAR A SENHA ADMIN KEY em nenhum acesso, teste, sonda, etc"): os servidores pararam de devolver
   a chave dentro do link do ZIP (url_zip_saida/url_zip_entrada). Quem baixa põe a chave que a Toolbox já tem guardada — e, com
   um servidor ainda antigo (link já com k=), não põe duas vezes. */
function comChave(url, chave) {
  const u = String(url || '');
  if (!u || /[?&]k=/.test(u) || !chave) return u;
  return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'k=' + encodeURIComponent(chave);
}

/* 2.1.68 (29/12/2026, revisão geral da Toolbox) — A CHAVE VAI NO CABEÇALHO, NÃO NO ENDEREÇO.
   A regra da casa: "a chave de admin vem pelo header". O endereço aparece na aba Rede do navegador (e no print dela), no
   registro do servidor e de quem estiver no caminho; o cabeçalho, não. Os três blocos de NF-e (Magalu Full, ML Full e Shopee
   Full) ainda mandavam `?k=` de dentro da aba do Bling.
   De dentro da página do Bling o navegador PERGUNTA ao servidor antes de mandar um cabeçalho que não é dos comuns (a
   pré-consulta do CORS). O servidor que ainda não responde "pode" faz o navegador barrar o pedido ANTES de enviá-lo — e
   aí, só aí, a chave vai como ia, pelo endereço: nenhuma importação para por causa disto. Quem decide é um pedido de
   LEITURA (GET: repetir não muda nada no servidor); o que grava (POST) segue o modo já decidido e nunca é repetido.
     tbCarteiro(chave, buscar?) → { pedir(url, opt) → a resposta, modo() → null (ainda não se sabe) | 'cabecalho' | 'endereco' }
     tbCarteiroDe(servidor, chave) → o carteiro daquele servidor com aquela chave (um só por página: o modo é do servidor) */
function tbCarteiro(chave, buscar) {
  const ir = buscar || ((u, o) => fetch(u, o));
  let modo = null;
  const comCabecalho = (opt) => Object.assign({}, opt || {}, { headers: Object.assign({}, (opt && opt.headers) || {}, { 'X-Admin-Key': chave }) });
  async function pedir(url, opt) {
    if (modo === 'endereco') return ir(comChave(url, chave), opt);
    const leitura = !opt || !opt.method || String(opt.method).toUpperCase() === 'GET';
    try { const r = await ir(url, comCabecalho(opt)); modo = 'cabecalho'; return r; } catch (e) {
      if (modo === 'cabecalho' || !leitura) throw e;   /* o servidor já aceitou o cabeçalho (é rede), ou é pedido que grava: não repete */
      const r = await ir(comChave(url, chave), opt);    /* falhou também: é rede — o erro sobe e o modo segue por decidir */
      modo = 'endereco';
      return r;
    }
  }
  return { pedir, modo: () => modo };
}
const _tbCarteiros = {};
function tbCarteiroDe(servidor, chave) { const k = String(servidor) + '\n' + String(chave); return _tbCarteiros[k] || (_tbCarteiros[k] = tbCarteiro(chave)); }
/* 2.1.37 (24/12/2026) — AS CHAVES SAEM DO BLING.
   O dono: "O Chrome está solicitando atualização da senha praticamente toda vez que navegamos entre páginas do Bling.
   Inclusive, está preenchendo automaticamente o campo de pesquisa superior do Bling com o nome de usuário do login" …
   "Não inserir campos de senha das configurações da extensão no DOM do Bling" … "Preservar todas as configurações e
   chaves já cadastradas".
   Os três painéis de NF-e (Magalu Full, Shopee Full, ML Full) criavam um campo de senha em TODA página do Bling
   — inclusive escondidos, inclusive na empresa que nem tem o módulo — e punham nele a chave de admin guardada. O Chrome
   via "um formulário de senha" e tratava a navegação como troca de senha; e a chave de admin ficava no HTML da página
   do Bling. Agora o painel do Bling NÃO tem campo de chave nem recebe o valor dela: só diz se ela está guardada. Quem
   guarda e troca é a Central da Toolbox (página da própria extensão).
   · tbChaveAdmin: a ADMIN_KEY do Mover-Pedidos que os blocos Magalu Full e ML Full usam — a da Central primeiro (é a que
     a Central confere no servidor), e a que já estava salva pelo painel antigo (`chave`) se a Central estiver sem.
   · tbLinhaChave: o texto que entra no lugar do campo (nunca a chave, nem pedaço). */
function tbChaveAdmin(v) { const o = v || {}; return String(o.sceKey || o.tbBlingKey || o.chave || '').trim(); }
const TB_ONDE_CHAVE = 'ícone da Toolbox → ⚡ Central → Chaves';
function tbLinhaChave(tem, nome) {
  return tem ? '🔑 ' + nome + ': guardada na Central da Toolbox (troca lá: ' + TB_ONDE_CHAVE + ')'
    : '⚠️ falta a ' + nome + ' — cole em ' + TB_ONDE_CHAVE + ' e recarregue esta página';
}

/* 28/12/2026 (Codex A250) — O QUE DIZER QUANDO O SERVIDOR NÃO DEU BAIXA NO LOTE. O servidor agora pergunta ao Bling, nota por nota, antes de dar
   baixa: com `nao_estao`, a importação NÃO gravou aquelas (e o aviso antigo dizia "importadas no Bling"). Sem isso, a nota entrou e foi o
   registro que falhou. `r` = a resposta do servidor; sem resposta, `e` = o erro. → o texto da tela */
async function avisoDoRegistro(r, e) {
  let j = null;
  if (r) { try { j = await r.json(); } catch (x) { /* sem corpo */ } }
  if (j && Array.isArray(j.nao_estao) && j.nao_estao.length) return '⚠ ' + String(j.erro || (j.nao_estao.length + ' nota(s) não entraram no Bling')).slice(0, 400) + '. Importe de novo.';
  const motivo = r ? 'HTTP ' + r.status + (j && j.erro ? ': ' + String(j.erro).slice(0, 300) : '') : String((e && e.message) || e);
  return '⚠ Importadas no Bling, mas o REGISTRO no servidor falhou (' + motivo + ') — o lote vai reaparecer na próxima checagem (importar de novo é inofensivo: viram "já registrada").';
}

/* export só existe no Node (teste); no navegador a função vira global do
   isolated world, visível pro ct-nf.js carregado depois (ordem no manifest) */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { resumirImportacaoBling, estadoFbsShopee, comAlertaFbs, falhaDownloadZip, avisoDoRegistro, comChave, tbCarteiro, tbCarteiroDe, tbChaveAdmin, tbLinhaChave, TB_ONDE_CHAVE };
}
