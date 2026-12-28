'use strict';
/* lib/magalu-nf-conciliar.js — 28/12/2026, auditoria do Codex, ficha A250 ("Resposta desconhecida do importador libera a baixa do ZIP inteiro"),
   o lado do Magalu Full (o do Shopee Full entrou no Shopee #57).

   A nota do Full entra no Bling pela tela de importação: a Toolbox sobe o ZIP e decide pelo TEXTO que volta. Sem a frase "XML não importado", é
   sucesso — e um "Serviço indisponível, tente novamente" com HTTP 200 não tem a frase. O servidor marcava o lote inteiro como importado, e as
   notas nunca mais eram oferecidas: venda do Full sem NF no Bling, e ninguém sabia.

   A baixa agora é por PROVA: antes de marcar, pergunta ao Bling, nota por nota, se ela está lá (ml-full › notaNoBling: a lista, a de canceladas e
   o detalhe, com a vez de FUNDO no porteiro — não disputa com o galpão). Vale pra qualquer versão da Toolbox instalada.
     · está lá → marcada (a "já está registrada" também: ela está no Bling);
     · não está → perguntada mais uma vez depois de uns segundos (a que acabou de entrar demora a aparecer); continua fora → fica pendente e
       a resposta diz quais;
     · o Bling não respondeu, ou o porteiro negou a vez → não prova nada: tenta de novo por uns 20 minutos, sozinho.
   A resposta sai em até `esperaMs`; o que falta termina depois. Enquanto isso, a nota em conferência não é oferecida de novo (`emConferencia`).
   Reiniciou no meio: ela volta a ser oferecida, o Bling responde "já está registrada", e a conferência recomeça — nada se perde. */
const TEMPOS = { esperaMs: 25000, voltasMs: [0, 8000, 60000, 5 * 60000, 15 * 60000] };
const dorme = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (ms > 60000 && t.unref) t.unref(); });
const _jobs = new Set();   // { emp, tipo, falta: Set, ... }
const doTipo = (emp, tipo) => [..._jobs].filter((j) => j.emp === emp && j.tipo === tipo);
const curta = (chave) => 'NF ' + Number(String(chave).slice(25, 34)) + '/' + Number(String(chave).slice(22, 25));

/* as chaves desta empresa/tipo ('saida' | 'entrada') que estão sendo conferidas agora */
function emConferencia(emp, tipo) { const s = new Set(); for (const j of doTipo(emp, tipo)) for (const c of j.falta) s.add(c); return s; }

async function conferir(job, d) {
  let aMarcar = [];
  const marcar = () => { if (!aMarcar.length) return; d.marcar(aMarcar); job.marcadas += aMarcar.length; for (const c of aMarcar) job.falta.delete(c); aMarcar = []; };
  let fila = [...job.falta]; const jaDisseNao = new Set();
  for (const antes of TEMPOS.voltasMs) {
    if (!fila.length) break;
    if (antes) await dorme(antes);
    const denovo = []; let seguidas = 0;
    for (let i = 0; i < fila.length; i++) {
      const c = fila[i]; let r;
      try { r = await d.notaNoBling(job.emp, c, job.tipo); } catch (e) { r = { e: 'nao_sei', erro: String((e && e.message) || e) }; }
      if (r && r.e === 'sim') { aMarcar.push(c); seguidas = 0; if (aMarcar.length >= 10) marcar(); continue; }
      if (r && r.e === 'nao') {
        seguidas = 0;
        if (jaDisseNao.has(c)) { job.falta.delete(c); job.naoEstao.push(c); } else { jaDisseNao.add(c); denovo.push(c); }
        continue;
      }
      job.erro = String((r && r.erro) || 'sem resposta').slice(0, 160); denovo.push(c);
      if (++seguidas >= 3) { denovo.push(...fila.slice(i + 1)); break; }   // o Bling não está respondendo: espera a próxima volta
    }
    marcar();
    fila = denovo;
  }
  job.semResposta = fila.slice(); job.falta.clear();
}

/* a baixa de um lote. `d`: { emp, tipo, chaves (as novas do lote, fora as que já estão em conferência), notaNoBling(emp, chave, tipo) →
   { e: 'sim' | 'nao' | 'nao_sei', erro }, marcar(chaves) — grava, e LANÇA se não gravou }.
   → { ok, marcadas, conferindo, nao_estao: ['NF 12/2'], sem_resposta, erro } — lança se a gravação falhou */
async function conciliar(d) {
  if (d.chaves.length) {
    const job = { emp: d.emp, tipo: d.tipo, total: d.chaves.length, falta: new Set(d.chaves), marcadas: 0, naoEstao: [], semResposta: [], erro: null, fim: false, quebrou: null };
    _jobs.add(job);
    job.promessa = conferir(job, d).catch((e) => { job.quebrou = e; }).then(() => {
      job.fim = true; _jobs.delete(job);
      console.log('[magalu-nf] conferidas no Bling (' + job.emp + ', ' + job.tipo + '): ' + job.marcadas + ' de ' + job.total + (job.naoEstao.length ? ' · NÃO estão: ' + job.naoEstao.map(curta).slice(0, 10).join(', ') : '') + (job.semResposta.length ? ' · sem resposta: ' + job.semResposta.length + ' (' + job.erro + ')' : '') + (job.quebrou ? ' · ' + job.quebrou.message : ''));
    });
    await Promise.race([job.promessa, dorme(TEMPOS.esperaMs)]);
    if (job.quebrou) throw job.quebrou;
    const base = { marcadas: job.marcadas, conferindo: emConferencia(d.emp, d.tipo).size, nao_estao: job.naoEstao.map(curta), sem_resposta: job.semResposta.length };
    const partes = [];
    if (job.naoEstao.length) partes.push(job.naoEstao.length + ' de ' + job.total + ' nota(s) NÃO estão no Bling (' + base.nao_estao.slice(0, 6).join(', ') + (job.naoEstao.length > 6 ? '…' : '') + '): a importação não as gravou');
    if (job.semResposta.length) partes.push('não consegui conferir ' + job.semResposta.length + ' no Bling (' + job.erro + ')');
    return partes.length ? Object.assign({ ok: false, erro: partes.join('; ') + '. Elas continuam pendentes' }, base) : Object.assign({ ok: true }, base);
  }
  return { ok: true, marcadas: 0, conferindo: emConferencia(d.emp, d.tipo).size, nao_estao: [], sem_resposta: 0 };
}

module.exports = { conciliar, emConferencia, TEMPOS };
