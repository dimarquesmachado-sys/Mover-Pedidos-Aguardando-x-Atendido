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
const _terminados = new Map();   /* envios concluídos por [arquivo, pedido]: o reabrir confere se algum terminou durante a consulta */
function moverConferido({ readJson, arquivo, id, geracao, situacao, moverSituacao }) {
  const chave = JSON.stringify([arquivo, String(id), String(geracao || ''), String(situacao)]);
  if (_emAndamento.has(chave)) return _emAndamento.get(chave);
  const pode = () => aindaPendente(readJson, arquivo, id, geracao);
  const p = (async () => {
    if (!pode()) return { ok: false, status: 0, recusado: true };
    return await moverSituacao(id, situacao, { antesDeEscrever: pode, semRetryDeRede: true });
  })().finally(() => {
    _emAndamento.delete(chave);
    const k = JSON.stringify([arquivo, String(id)]);   /* quem consultou o Bling no meio fica sabendo que um envio terminou */
    _terminados.set(k, (_terminados.get(k) || 0) + 1);
  });
  _emAndamento.set(chave, p);
  return p;
}
function marcarConferido(readJson, writeJson, arquivo, id, mudar, geracao) {
  if (atualizarConferido(readJson, writeJson, arquivo, id, mudar, geracao)) return 'gravado';
  const e = (readJson(arquivo, {}) || {})[String(id)];
  return e && String(e.geracao || '') === String(geracao || '') ? 'nao_gravado' : 'substituida';
}

/* 25/12/2026 — REABRIR O PEDIDO QUE JÁ FOI ENVIADO E NÃO FICOU REGISTRADO. O reabrir só voltava pra ATENDIDO no Bling o que estava
   `sincronizado`. O pendente cujo envio está saindo agora, ou saiu e o resultado se perdeu (rede, reinício, disco), era só tirado da
   fila — com o Bling em VERIFICADO: sumia do histórico E da lista. Agora o reabrir espera o envio em andamento e PERGUNTA ao Bling.
   Devolve { acao }:
     'tirar'   — nunca foi enviado, ou segue em ATENDIDO (ou nem existe mais no Bling): basta tirar da fila, como sempre;
     'voltar'  — já saiu (VERIFICADO/DESPACHADOS): quem chama volta pra ATENDIDO antes de tirar da fila;
     'recusar' — não deu pra saber, ou está em outra situação: nada muda, o pedido fica no histórico (`motivo` e `texto`). */
function envioEmAndamento(arquivo, id) {
  for (const [chave, p] of _emAndamento) { const c = JSON.parse(chave); if (c[0] === arquivo && c[1] === String(id)) return p; }
  return null;
}
async function antesDeReabrir({ readJson, writeJson, arquivo, id, consultar, sitAtendido, sitVerificado, sitDespachados, prazoMs }) {
  const recusar = (motivo, texto) => ({ acao: 'recusar', motivo, texto });
  const ate = Date.now() + (Number(prazoMs) > 0 ? Number(prazoMs) : 40000);
  for (;;) {
    const p = envioEmAndamento(arquivo, id);
    if (p) {
      const resta = ate - Date.now();
      let tm = null;
      const acabou = resta > 0 && await Promise.race([p.then(() => true, () => true), new Promise((ok) => { tm = setTimeout(() => ok(false), resta); })]);
      clearTimeout(tm);
      if (!acabou) return recusar('enviando', 'a finalizacao deste pedido ainda esta sendo enviada ao Bling');
      await new Promise((ok) => setTimeout(ok, 0));   /* quem enviou grava o resultado na fila antes de a gente reler */
      continue;
    }
    const e = (readJson(arquivo, {}) || {})[String(id)];
    if (!e) return { acao: 'tirar' };
    if (e.sincronizado) return { acao: 'voltar', situacao: null };
    if (e.sync_tentado === false) return { acao: 'tirar' };   /* nunca foi enviado (o envio está desligado) */
    let r = null;
    const kT = JSON.stringify([arquivo, String(id)]);
    const terminadosAntes = _terminados.get(kT) || 0;
    try { r = await consultar(id); } catch (x) {}
    if (envioEmAndamento(arquivo, id)) continue;   /* o ciclo começou a enviar durante a consulta: a resposta já não vale */
    if ((_terminados.get(kT) || 0) !== terminadosAntes) continue;   /* um envio começou E terminou durante a consulta: a resposta pode ser velha */
    const e2 = (readJson(arquivo, {}) || {})[String(id)];
    if (!e2 || e2.sincronizado !== e.sincronizado || String(e2.geracao || '') !== String(e.geracao || '') || e2.sync_tentado !== e.sync_tentado) continue;   /* a fila mudou durante a consulta: reavalia */
    if (r && Number(r.status) === 404) return { acao: 'tirar' };
    const ped = r && r.ok && r.data && (r.data.data || r.data);
    const sit = ped && String(ped.id) === String(id) && ped.situacao ? Number(ped.situacao.id != null ? ped.situacao.id : ped.situacao) : 0;
    if (!sit) return recusar('sem_resposta', 'o Bling nao respondeu em que situacao este pedido esta');
    if (sit === Number(sitAtendido)) return { acao: 'tirar' };
    if (sit !== Number(sitVerificado) && !(Number(sitDespachados) && sit === Number(sitDespachados))) return recusar('outra_situacao', 'no Bling este pedido esta em outra situacao (' + sit + ')');
    /* já saiu: registra antes de voltar — pendente, o ciclo podia mandar de novo no meio da volta */
    const marca = marcarConferido(readJson, writeJson, arquivo, id, (x) => { x.sincronizado = true; x.sincronizado_em = new Date().toISOString(); x.sync_resolvido = 'confirmado-ao-reabrir:' + sit; delete x.sync_erro; }, e.geracao);
    if (marca === 'nao_gravado') return recusar('nao_gravado', 'nao consegui gravar a lista de finalizados (disco?)');
    if (marca === 'gravado') return { acao: 'voltar', situacao: sit };
    if (Date.now() > ate) return recusar('fila_mudando', 'a fila deste pedido mudou durante a reabertura');
  }
}

module.exports = { atualizarConferido, novaGeracao, aindaPendente, moverConferido, marcarConferido, antesDeReabrir };
