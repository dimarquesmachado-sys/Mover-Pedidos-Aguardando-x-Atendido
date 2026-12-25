'use strict';
/* 25/12/2026 (auditoria do Codex, A322) — AS EMPRESAS DAS FERRAMENTAS (Respostas Rápidas e Frágil) SAEM DO CONTRATO.

   As duas tinham, no servidor, lista própria com as três empresas: numa quarta, o link das Respostas dava 404 e o Frágil a
   recusava. Agora a lista é a do contrato-empresas.json: as três de sempre, na ordem de sempre, e depois as que o contrato
   LIGA neste serviço (`ativa_em`, ou citadas em EMPRESAS no Render).

   As três não dependem disto: se o contrato não puder ser lido, as ferramentas seguem com elas e o motivo vai pro log. */

const { carregar } = require('./registro');

const DE_SEMPRE = ['girassol', 'good', 'ambtotal'];

/* a lista: [{ id, nome, envBling }] — `envBling` é o nome da env da credencial do Bling dela (nunca o valor) */
function empresasDasFerramentas({ abrir = () => carregar({ servico: 'mover-pedidos' }) } = {}) {
  let registro, novas;
  try {
    registro = abrir();
    novas = registro.ativas().filter((e) => !DE_SEMPRE.includes(e.id));
  } catch (e) {
    console.error('[ferramentas] não li as empresas do contrato — Respostas e Frágil seguem só com as três de sempre: ' + (e.message || e));
    novas = [];
  }
  return [
    ...DE_SEMPRE.map((id) => ({ id })),
    ...novas.map((e) => ({ id: e.id, nome: e.nome, envBling: registro.nomeEnv(e.id, 'BLING_CLIENT_ID') })),
  ];
}

/* o nome da empresa nas Respostas Rápidas: a loja (maiúscula, gravada em cada resposta) e a instância (o caminho do painel).
   A GOOD nasceu lá como GIMPO e as respostas dela estão gravadas assim. */
function nomeNasRespostas(id) {
  const instancia = id === 'good' ? 'gimpo' : id;
  return { loja: instancia.toUpperCase(), instancia };
}

module.exports = { DE_SEMPRE, empresasDasFerramentas, nomeNasRespostas };
