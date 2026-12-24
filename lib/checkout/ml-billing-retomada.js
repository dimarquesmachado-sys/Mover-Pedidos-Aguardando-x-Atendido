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
       meio e segue os que faltam — vale pra quem chamar (o agendador depois do boot, a rotina da madrugada, a rota);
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

/* o registro gravado ainda é uma rodada PENDENTE? → { pedidos, feitos, inicio, retomadas } | null */
function pendente(reg, agora) {
  if (!reg || typeof reg !== 'object' || reg.fim) return null;
  const pedidos = Number(reg.pedidos);
  if (!Number.isInteger(pedidos) || pedidos < 1 || pedidos > 12) return null;
  const t0 = Date.parse(reg.inicio);
  const ag = agora == null ? Date.now() : agora;
  if (!Number.isFinite(t0) || ag - t0 >= VALE_MS || t0 - ag > 60000) return null;   /* velha demais, ou com data do futuro */
  const feitos = Array.isArray(reg.feitos) ? reg.feitos.filter((k) => typeof k === 'string' && PERIODO.test(k)) : [];
  return { pedidos, feitos: Array.from(new Set(feitos)), inicio: new Date(t0).toISOString(), retomadas: Number(reg.retomadas) || 0 };
}

/* o que esta chamada faz: { rodar:false } | { rodar:true, pedidos, feitos, inicio, retomadas, retomada } */
function decidir(reg, pedido, opcoes, agora) {
  const o = opcoes || {};
  const quer = Math.min(12, Math.max(1, Number(pedido) || 12));
  const p = o.doZero ? null : pendente(reg, agora);
  if (p) return { rodar: true, pedidos: Math.max(p.pedidos, o.soRetomar ? 0 : quer), feitos: p.feitos, inicio: p.inicio, retomadas: p.retomadas + 1, retomada: true };
  if (o.soRetomar) return { rodar: false };
  return { rodar: true, pedidos: quer, feitos: [], inicio: new Date(agora == null ? Date.now() : agora).toISOString(), retomadas: 0, retomada: false };
}

/* o registro que vai pro disco enquanto a rodada anda */
function registro(d, feitos) { return { pedidos: d.pedidos, feitos: Array.from(new Set(feitos)), inicio: d.inicio, retomadas: d.retomadas }; }

/* a rodada acabou? só quando TODOS os períodos que o ML listou vieram inteiros */
function terminou(periodos, feitos) {
  const f = new Set(feitos);
  return Array.isArray(periodos) && periodos.length > 0 && periodos.every((k) => f.has(k));
}

/* o que o status mostra (sem nada além de datas e contagens) */
function resumo(reg, agora) {
  const p = pendente(reg, agora);
  if (!p) return { pendente: false, ultima_concluida_em: (reg && reg.fim) || null };
  return { pendente: true, periodos_pedidos: p.pedidos, periodos_feitos: p.feitos.slice().sort().reverse(), comecou_em: p.inicio, retomadas: p.retomadas,
    leia: 'rodada interrompida (deploy ou erro): ela continua sozinha poucos minutos depois de o servidor subir — pula os períodos feitos e segue os que faltam' };
}

module.exports = { ARQUIVO, VALE_MS, pendente, decidir, registro, terminou, resumo };
