'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   ATUALIZAR UM CONFERIDO SOBRE O ESTADO ATUAL (01/11/2026, auditoria do Codex no SHA 208fdb7d, achado F02).

   O defeito: quem finalizava/sincronizava LIA a lista de conferidos, ESPERAVA o Bling (ou o e-mail) e depois REGRAVAVA a
   lista INTEIRA que tinha lido. Tudo o que outro pedido gravou durante a espera sumia — no "verificado" (dois pedidos
   finalizados juntos: o primeiro a voltar do Bling apagava o segundo), na sincronização do ciclo (que regravava no fim a
   lista do começo, apagando os pedidos bipados durante ela) e no reenvio direto de documentos.

   A correção: depois de qualquer espera, a mudança é feita sobre a lista ATUAL do arquivo e só na entrada DAQUELE pedido —
   ler, mudar e gravar sem espera no meio (o Node não troca de tarefa no meio disso). Se a entrada sumiu durante a espera
   (desfazer, reabrir), ela NÃO é ressuscitada.

   15/11 (auditoria do Codex, P1 nº 7): a GERAÇÃO. Cada finalização ganha um `geracao` próprio (rotas-conferido). Quem
   esperou o Bling passa a geração que viu ANTES da espera: se o pedido foi reaberto e finalizado DE NOVO no meio, a
   entrada atual é de outra geração e o resultado velho NÃO a marca (um "sincronizado" da finalização antiga não pode
   valer pra nova). Entrada antiga sem `geracao` (de antes desta versão) casa só com `geracao` ausente.
   ⚠️ Codex #896: quem PASSA a geração (6º argumento, mesmo `undefined`/`null` — a entrada antiga, de antes desta versão,
   não tem) pede a checagem: aí só casa com entrada SEM geração; uma entrada nova (reaberta e refinalizada no meio) é outra
   finalização. Só quem OMITE o 6º argumento (o reenvio de documentos) atualiza sem olhar a geração.
   Devolve: true = mudou e GRAVOU · false = entrada ausente, de outra geração, ou a gravação falhou (writeJson false). */
function atualizarConferido(readJson, writeJson, arquivo, id, mudar, geracao) {
  const atual = readJson(arquivo, {}) || {};
  const chave = String(id);
  if (!atual[chave]) return false;   // sumiu durante a espera (desfazer/reabrir): não ressuscita
  const conferirGeracao = arguments.length >= 6;
  if (conferirGeracao && String(atual[chave].geracao || '') !== String(geracao || '')) return false;   // é OUTRA finalização
  mudar(atual[chave]);
  return writeJson(arquivo, atual) !== false;
}

/* a geração de uma finalização nova: única por processo e por instante */
function novaGeracao() {
  return new Date().toISOString() + ':' + require('crypto').randomBytes(4).toString('hex');
}

/* 25/12/2026 (auditoria do Codex A021/A022/A023) — UMA MUDANÇA DE SITUAÇÃO POR FINALIZAÇÃO.
   · `aindaPendente`: a entrada está na fila, é DESTA geração e ainda não sincronizou. É a condição de cada envio — a 1ª tentativa e
     as repetições depois de um 429 (base-funcoes › `antesDeEscrever`): reabriram no meio, a repetição não sai;
   · `moverConferido`: quem finaliza na hora, o ciclo e o /sincronizar dividem o MESMO envio em andamento (por empresa — o arquivo é
     dela —, pedido e geração). Queda de rede não repete sozinha: não se sabe se o Bling aplicou (o ciclo consulta antes);
   · `marcarConferido`: diz POR QUE não marcou — 'gravado' · 'substituida' (reaberto/outra finalização) · 'nao_gravado' (disco). */
function aindaPendente(readJson, arquivo, id, geracao) {
  const e = (readJson(arquivo, {}) || {})[String(id)];
  return !!e && !e.sincronizado && String(e.geracao || '') === String(geracao || '');
}
const _emAndamento = new Map();
function moverConferido({ readJson, arquivo, id, geracao, situacao, moverSituacao }) {
  const chave = JSON.stringify([arquivo, String(id), String(geracao || ''), String(situacao)]);
  if (_emAndamento.has(chave)) return _emAndamento.get(chave);
  const pode = () => aindaPendente(readJson, arquivo, id, geracao);
  const p = (async () => {
    if (!pode()) return { ok: false, status: 0, recusado: true };
    return await moverSituacao(id, situacao, { antesDeEscrever: pode, semRetryDeRede: true });
  })().finally(() => _emAndamento.delete(chave));
  _emAndamento.set(chave, p);
  return p;
}
function marcarConferido(readJson, writeJson, arquivo, id, mudar, geracao) {
  if (atualizarConferido(readJson, writeJson, arquivo, id, mudar, geracao)) return 'gravado';
  const e = (readJson(arquivo, {}) || {})[String(id)];
  return e && String(e.geracao || '') === String(geracao || '') ? 'nao_gravado' : 'substituida';
}

module.exports = { atualizarConferido, novaGeracao, aindaPendente, moverConferido, marcarConferido };
