'use strict';
/* lib/checkout/expedicao-saida-dia.js — A SAÍDA DO GALPÃO FOI REGISTRADA NA EXPEDIÇÃO? (26/12/2026)
   O caso: um pacote de novembro sumiu e a Expedição não tinha registro do dia. A última coleta fechada lá era de 05/11 (um funcionário saiu de férias e
   o outro parou de bipar), e ninguém viu por quase dois meses. O dono: "no meu checkout de admin ou no dashboard, uma mensagem dizendo se teve
   checkout expedição ou não".
   Dos pedidos conferidos no checkout, quantos a Expedição diz que SAÍRAM (lib/checkout/expedicao-consulta — só leitura, nada do Bling):
     sairam       expedido: bipado num lote que FECHOU (é o fechamento que exige as fotos do veículo)
     lote_aberto  bipou e o lote não fechou — NÃO é saída ("O aviso deve olhar também se o lote foi fechado, não só se houve bipe")
     faltam       nao_expedido | desconhecido (a Expedição nunca viu: aqui só entram os últimos dias, dentro da guarda dela de 45)
     retidos      ficou no galpão com problema: nem saiu, nem falta
     vistos       não consta como saído, e a pessoa já deu OK ("se eu der ok em um ja cai o do outro neh?", 26/12): sai do aviso DELA. É por pedido: outro pacote sem
                  sair, até do mesmo dia, avisa de novo; e o que saiu depois do OK conta como saído
     incertos     nao_sei: não respondeu, ou não soube dizer (o bipe sem ela dizer do lote também) — NUNCA vira "não saiu": com algum incerto a
                  frase conta só os confirmados, e o "NÃO foi registrada" / "nenhum" fica pra quando se sabe de todos (Codex #2029)
   O DIA é o da coleta que devia levar o pedido. O dono: "domingo não tem operação. sábado tem só mercadolivre e shopee. então não precisa subir aviso
   desses dias. A não ser q tenha algum erro com a coleta do MLivre": o conferido no domingo é da segunda; no sábado, ML e Shopee são do sábado e os
   outros canais, da segunda; e o sábado só vira a mensagem quando ficou pacote sem sair. O registro feito no dia seguinte também conta.
   O dia de hoje só é cobrado depois das 18h (até lá as coletas ainda estão passando), e o conferido depois das 18h é da coleta seguinte. Venda Full do ML e cancelado já tratado ficam de fora: não saem.
   colher({ conferidos, tratados?, consultar(ids, semResposta), agora }) → o que a Expedição disse de cada pedido (serve pra todo mundo) — NUNCA rejeita.
   montar(colhido, vistos?) → { hoje, dias: [...], nivel, texto, a_ver: [ids que o OK apaga] } — o de cada pessoa. medir = os dois juntos.
   Só número (e id) de pedido, nada do cliente. */
const DIAS = 7, FIM_DO_GALPAO = 18, FATIA = 20, MAX_LISTA = 30;   /* mais que isso, a tela diz quantos por canal: uma lista de cem números não ajuda ninguém */
const COLETA_SABADO = ['ml', 'shopee'];
const TZ = 'America/Sao_Paulo';
const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: TZ });
const horaSP = (t) => Number(new Date(t).toLocaleString('sv-SE', { timeZone: TZ }).slice(11, 13));
const maisDias = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const semana = (dia) => new Date(dia + 'T12:00:00Z').getUTCDay();   /* 0 = domingo, 6 = sábado */
/* o dia da coleta que leva o pedido conferido em `dia` */
function diaDaColeta(dia, canal) {
  const s = semana(dia);
  return s === 0 ? maisDias(dia, 1) : s === 6 && !COLETA_SABADO.includes(canal) ? maisDias(dia, 2) : dia;
}
const pedidos = (n) => n + (n === 1 ? ' pedido' : ' pedidos');

/* o dia da coleta de um conferido; null = sem a hora em que foi conferido */
function coletaDo(c) { const t = Date.parse((c && c.conferido_em) || ''); return Number.isFinite(t) ? diaDaColeta(horaSP(t) >= FIM_DO_GALPAO ? maisDias(diaSP(t), 1) : diaSP(t), c.marketplace || null) : null; }

/* os conferidos que tinham que sair, pelo dia da coleta, do mais novo pro mais velho (a coleta que ainda não chegou fica de fora) */
function porDia(conferidos, tratados, agora) {
  const hoje = diaSP(agora), de = maisDias(hoje, -(DIAS - 1)), dias = {};
  for (const [id, c] of Object.entries(conferidos && typeof conferidos === 'object' ? conferidos : {})) {
    if (!c || typeof c !== 'object' || c.full_ml || !/^\d{1,20}$/.test(id) || (tratados && tratados.has(String(id)))) continue;
    const canal = c.marketplace || null, d = coletaDo(c); if (!d || d < de || d > hoje) continue;
    (dias[d] = dias[d] || []).push({ id: String(id), numero: c.numero == null ? null : String(c.numero), canal });
  }
  return Object.keys(dias).sort().reverse().map((dia) => ({ dia, lista: dias[dia] }));
}

/* pergunta em fatias, do dia mais novo pro mais velho; duas fatias seguidas em que a PERGUNTA falhou = a Expedição está fora: para (o resto
   fica incerto). O "não sei" que ela mesma respondeu não conta: os dias de trás seguem sendo perguntados (Codex #2029) */
async function perguntar(ids, consultar) {
  const estado = {}; let mudas = 0;
  for (let i = 0; i < ids.length && mudas < 2; i += FATIA) {
    const fatia = ids.slice(i, i + FATIA); let r = null, falhou = false;
    try { r = await consultar(fatia, () => { falhou = true; }); } catch (e) { r = null; }
    for (const id of fatia) estado[id] = (r && r[id]) || 'nao_sei';
    mudas = falhou || !r ? mudas + 1 : 0;
  }
  return estado;
}

function contar(d, estado, fechado, vistos, aVer) {
  const r = { dia: d.dia, fechado, conferidos: d.lista.length, sairam: 0, lote_aberto: 0, faltam: 0, retidos: 0, incertos: 0, vistos: 0, por_canal: {}, pendentes: [] };
  for (const p of d.lista) {
    const e = estado[p.id];
    if (e === 'expedido') { r.sairam++; continue; }
    if (fechado && vistos.has(p.id)) { r.vistos++; continue; }   /* antes do "não sei": a Expedição fora do ar não traz de volta o que já teve o OK */
    const aberto = e === 'lote_aberto', retido = e === 'retido';
    if (!aberto && !retido && e !== 'nao_expedido' && e !== 'desconhecido') { r.incertos++; continue; }
    if (fechado && !(retido && semana(d.dia) === 6)) aVer.push(p.id);   /* o OK só leva o que a frase conta (o com problema do sábado não é dito) */
    if (retido) { r.retidos++; continue; }
    if (aberto) r.lote_aberto++; else r.faltam++;
    const c = p.canal || 'outro'; r.por_canal[c] = (r.por_canal[c] || 0) + 1;
    r.pendentes.push({ numero: p.numero, canal: p.canal, lote_aberto: aberto });
  }
  if (r.pendentes.length > MAX_LISTA) r.pendentes = [];
  return r;
}

const naoSaiu = (d) => d.faltam + d.lote_aberto > 0;
const semSaida = (d) => naoSaiu(d) || (d.retidos > 0 && semana(d.dia) !== 6);   /* o que ficou com problema também não saiu */
const diaMes = (dia) => dia.slice(8, 10) + '/' + dia.slice(5, 7);
const juntar = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]);
function dizer(dias, hoje) {
  /* o sábado só é a mensagem quando ficou pacote sem sair */
  let alvo = dias.find((d) => d.fechado && (semana(d.dia) !== 6 || naoSaiu(d))) || dias.find((d) => !d.fechado && semana(d.dia) !== 6);
  /* o último dia já teve o OK: a mensagem é o dia mais novo que ainda tem o que dizer (sem saída, ou a Expedição não soube) — ele mesmo, outro, ou nenhum */
  if (alvo && alvo.vistos) alvo = dias.find((d) => d.fechado && (semSaida(d) || (d.incertos > 0 && semana(d.dia) !== 6)));
  if (!alvo) return { nivel: 'vazio', texto: '' };
  const dm = diaMes(alvo.dia), n = alvo.conferidos, bipados = alvo.sairam + alvo.lote_aberto;
  const semSaber = alvo.incertos ? ' De ' + alvo.incertos + ' a Expedição não soube dizer.' : '', conferidos = pedidos(n) + (n === 1 ? ' conferido' : ' conferidos') + ' no checkout';
  if (!alvo.fechado) {
    if (alvo.incertos === n) return { nivel: 'nao_sei', texto: 'Saída de hoje, até agora: ' + conferidos + '. Não consegui confirmar com a Expedição quantos foram bipados.' };
    return { nivel: 'andando', texto: 'Saída de hoje, até agora: ' + conferidos + ', ' + bipados + (bipados === 1 ? ' bipado' : ' bipados') + ' na Expedição.' + semSaber };
  }
  const quando = alvo.dia === hoje ? 'de hoje' : alvo.dia === maisDias(hoje, -1) ? 'de ontem (' + dm + ')' : semana(alvo.dia) === 6 ? 'de sábado (' + dm + ')' : 'do dia ' + dm;
  let nivel, texto;
  if (alvo.incertos === n) { nivel = 'nao_sei'; texto = 'Não consegui confirmar com a Expedição se a saída ' + quando + ' foi registrada (' + pedidos(n) + '). Tento de novo sozinho.'; }
  else if (!alvo.sairam && !alvo.incertos && !alvo.vistos && naoSaiu(alvo)) {
    nivel = 'grave'; texto = 'A saída ' + quando + ' NÃO foi registrada na Expedição: ' + conferidos + ', '
      + (!alvo.lote_aberto ? (alvo.retidos ? 'nenhum em lote fechado.' : 'nenhum bipado.') : 'nenhum em lote fechado (' + alvo.lote_aberto + (alvo.lote_aberto === 1 ? ' foi bipado' : ' foram bipados') + ', mas o lote ficou aberto).');
  } else if (alvo.sairam === n) { nivel = 'ok'; texto = 'Saída ' + quando + ' registrada na Expedição: ' + n + ' de ' + pedidos(n) + ' em lote fechado.'; }
  else {
    nivel = 'alerta'; texto = 'Saída ' + quando + ': ' + (alvo.incertos ? pedidos(n) + ', ' + alvo.sairam + (alvo.sairam === 1 ? ' confirmado' : ' confirmados') : alvo.sairam + ' de ' + pedidos(n) + (alvo.sairam === 1 ? ' saiu' : ' saíram')) + ' em lote fechado na Expedição.';
    if (alvo.faltam) texto += ' ' + alvo.faltam + ' sem bipe.';
    if (alvo.lote_aberto) texto += ' ' + alvo.lote_aberto + (alvo.lote_aberto === 1 ? ' bipado' : ' bipados') + ', mas o lote ficou aberto.';
  }
  if (alvo.retidos) texto += alvo.retidos === 1 ? ' 1 ficou no galpão com problema.' : ' ' + alvo.retidos + ' ficaram no galpão com problema.';
  if (alvo.vistos) texto += ' De ' + alvo.vistos + ' você já deu OK.';
  if (nivel !== 'nao_sei') texto += semSaber;
  /* os outros dias entram SEMPRE, também quando do último não se sabe nada (Codex #2029): o problema confirmado não espera a Expedição voltar */
  const demais = dias.filter((d) => d !== alvo && d.fechado), outros = demais.filter(semSaida).map((d) => diaMes(d.dia)), mudos = demais.filter((d) => d.incertos && !semSaida(d)).length;
  if (outros.length) { texto += (semSaida(alvo) ? ' Também ficou' : ' Ficou') + ' pacote sem saída em ' + juntar(outros) + '.'; if (nivel !== 'grave') nivel = 'alerta'; }
  if (mudos) texto += ' De ' + mudos + (mudos === 1 ? ' outro dia' : ' outros dias') + ' ela não soube dizer tudo.';
  return { nivel, texto };
}

async function colher(o) {
  const agora = o.agora, hoje = diaSP(agora), dias = porDia(o.conferidos, o.tratados, agora);
  const estado = await perguntar([].concat(...dias.map((d) => d.lista.map((p) => p.id))), o.consultar);
  return { hoje, estado, dias: dias.map((d) => ({ dia: d.dia, fechado: d.dia < hoje || horaSP(agora) >= FIM_DO_GALPAO, lista: d.lista })) };
}
function montar(c, vistos) {
  const a_ver = [], dias = c.dias.map((d) => contar(d, c.estado, d.fechado, vistos || new Set(), a_ver));
  return Object.assign({ hoje: c.hoje, dias, a_ver }, dizer(dias, c.hoje));
}
const medir = async (o) => montar(await colher(o), o.vistos);

module.exports = { medir, colher, montar, coletaDo, DIAS, FIM_DO_GALPAO, MAX_LISTA };
