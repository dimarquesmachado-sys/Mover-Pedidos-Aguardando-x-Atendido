'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/checkout/ml-billing-retomada.js — A RELEITURA DA FATURA DO ML QUE NÃO RECOMEÇA DO ZERO (24/12/2026).

   O caso: na madrugada de 24/12 o dono disparou a releitura dos 10 períodos da fatura da AMBTotal (pra gravar o frete pago
   pelo comprador nas linhas antigas) e três merges seguidos fizeram três deploys — cada deploy reinicia o servidor e mata a
   rodada. O status voltou zerado e não havia como saber até onde tinha ido; a saída era disparar tudo de novo, na mão. O dono:
   "Vc tem q programar pra q se parar no meio, reiniciando mes, senao a gte tem q ficar pegando tudo do inicio d novo, e q ele
   reinicie automaticamente apos um deploy" … "ele espera o deploy, e reinicia só o mes e depois segue fazendo todos".

   A rodada passa a ter um registro EM DISCO (`_ml_billing_rodada.json`, na pasta de cache da empresa): quantos períodos foram
   pedidos e quais já vieram INTEIROS. Quem relê (lib/checkout/ml-billing › mlBillingSync) consulta esta peça ao começar:
     · há rodada pendente (começada há menos de 6 h e sem fim) → CONTINUA: pula os períodos feitos, recomeça o que estava no
       meio e segue os que faltam (os ALVOS da rodada também ficam em disco: a lista do ML anda) — vale pra quem chamar (o agendador depois do boot, a rotina da madrugada, a rota);
     · não há → rodada nova, do começo;
     · `doZero` (a rota, com &do_zero=1) → ignora a pendente e começa do começo;
     · `soRetomar` (o tiro do agendador logo depois do boot) → só roda se houver pendente; sem pendente, não faz nada.
   Período com erro NÃO entra nos feitos: a rodada fica pendente e a próxima chamada o tenta de novo. Depois de 6 h a
   pendente caduca (a rotina de toda noite já relê os últimos períodos, e não pode ficar pulando o período corrente).

   Só consulta o Mercado Livre — não gasta cota do Bling.
   ═════════════════════════════════════════════════════════════════════ */

const ARQUIVO = '_ml_billing_rodada.json';
/* 6 h: cobre uma noite de deploys; mais que isso e a rodada pendente faria a rotina de toda madrugada pular o período corrente
   (que ela relê pra pegar as linhas novas) por tempo demais */
const VALE_MS = 6 * 3600 * 1000;
const PERIODO = /^\d{4}-\d{2}-\d{2}$/;
/* 24/12: o teto era 12 e a conta com 13 períodos (a Girassol e a GOOD) nunca relia o mais antigo — o de 01/2026, que tem as
   cobranças das vendas do começo do ano. Quem não diz quantos quer continua com 12; quem pede mais, até 24 (dois anos). */
const TETO = 24, PADRAO = 12;

/* o registro gravado ainda é uma rodada PENDENTE? → { pedidos, feitos, inicio, retomadas } | null */
function pendente(reg, agora) {
  if (!reg || typeof reg !== 'object' || reg.fim) return null;
  const pedidos = Number(reg.pedidos);
  if (!Number.isInteger(pedidos) || pedidos < 1 || pedidos > TETO) return null;
  const t0 = Date.parse(reg.inicio);
  const ag = agora == null ? Date.now() : agora;
  if (!Number.isFinite(t0) || ag - t0 >= VALE_MS || t0 - ag > 60000) return null;   /* velha demais, ou com data do futuro */
  return { pedidos, feitos: _chaves(reg.feitos), alvos: _chaves(reg.alvos), inicio: new Date(t0).toISOString(), retomadas: Number(reg.retomadas) || 0, ...(reg.baixar === true ? { baixar: true } : {}) };
}
/* só chaves de período ('AAAA-MM-DD'), sem repetir, na ordem em que vieram */
function _chaves(l) { return Array.from(new Set((Array.isArray(l) ? l : []).filter((k) => typeof k === 'string' && PERIODO.test(k)))); }

/* (Codex #1663) OS ALVOS DA RODADA: os períodos que o ML listou quando ela COMEÇOU. A lista do ML anda (vira o mês e entra
   um período novo, sai o mais antigo): refeita só pelo tamanho, a retomada perderia o período mais antigo que ainda faltava
   e se daria por encerrada. Os alvos ficam em disco e a retomada lê a UNIÃO — o que o ML lista agora e, depois, o que era
   alvo e saiu da lista. */
function alvosDaRodada(d, listados) { return _chaves([].concat(listados || [], (d && d.alvos) || [])); }

/* o que esta chamada faz: { rodar:false } | { rodar:true, pedidos, feitos, inicio, retomadas, retomada } */
function decidir(reg, pedido, opcoes, agora) {
  const o = opcoes || {};
  const quer = Math.min(TETO, Math.max(1, Number(pedido) || PADRAO));
  const pend = o.doZero ? null : pendente(reg, agora);
  /* 25/12 (Codex #1765): `baixar` (ignorar a fatura guardada em disco) é da RODADA, não da chamada — a retomada depois do deploy segue
     baixando. Pedido em cima de uma pendente comum, começa do começo: os períodos feitos dela podem ter vindo do disco. */
  const p = (pend && o.baixar && !pend.baixar) ? null : pend;
  if (p) return { rodar: true, pedidos: Math.max(p.pedidos, o.soRetomar ? 0 : quer), feitos: p.feitos, alvos: p.alvos, inicio: p.inicio, retomadas: p.retomadas + 1, retomada: true, ...(p.baixar ? { baixar: true } : {}) };
  if (o.soRetomar) return { rodar: false };
  return { rodar: true, pedidos: quer, feitos: [], alvos: [], inicio: new Date(agora == null ? Date.now() : agora).toISOString(), retomadas: 0, retomada: false, ...(o.baixar ? { baixar: true } : {}) };
}

/* o registro que vai pro disco enquanto a rodada anda */
function registro(d, feitos, alvos) { return { pedidos: d.pedidos, feitos: _chaves(feitos), alvos: _chaves(alvos || d.alvos), inicio: d.inicio, retomadas: d.retomadas, ...(d.baixar ? { baixar: true } : {}) }; }

/* a rodada acabou? só quando TODOS os alvos dela vieram inteiros */
function terminou(periodos, feitos) {
  const f = new Set(feitos);
  return Array.isArray(periodos) && periodos.length > 0 && periodos.every((k) => f.has(k));
}

/* o que o status mostra (sem nada além de datas e contagens) */
function resumo(reg, agora) {
  const p = pendente(reg, agora);
  if (!p) return { pendente: false, ultima_concluida_em: (reg && reg.fim) || null };
  return { pendente: true, periodos_pedidos: p.pedidos, periodos_feitos: p.feitos.slice().sort().reverse(),
    periodos_faltando: p.alvos.filter((k) => !p.feitos.includes(k)).sort().reverse(), comecou_em: p.inicio, retomadas: p.retomadas,
    leia: 'rodada interrompida (deploy ou erro): ela continua sozinha poucos minutos depois de o servidor subir — pula os períodos feitos e segue os que faltam' };
}

module.exports = { ARQUIVO, VALE_MS, TETO, PADRAO, pendente, decidir, registro, alvosDaRodada, terminou, resumo };
