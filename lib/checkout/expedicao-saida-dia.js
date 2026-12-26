'use strict';
/* lib/checkout/expedicao-saida-dia.js — A SAÍDA DO GALPÃO FOI BIPADA NA EXPEDIÇÃO? (26/12/2026)
   O caso: um pacote de novembro sumiu, e o app de Expedição não tinha bipe nenhum no dia — de 05/11 em diante só um dia teve ("estoque moscou não
   bipou. não sei o q aconteceu"). Ninguém viu por quase dois meses. O dono: "no meu checkout de admin ou no dashboard, uma mensagem dizendo se teve
   checkout expedição ou não".
   A conta é por DIA DA CONFERÊNCIA no checkout: dos pedidos conferidos, quantos a Expedição diz que foram bipados na saída
   (lib/checkout/expedicao-consulta — só leitura, nada do Bling). O bipe do dia seguinte também conta: o que importa é ter saído bipado.
     bipado      expedido | lote_aberto (bipou, mas o lote não fechou — é dito à parte)
     falta       nao_expedido | desconhecido (a Expedição nunca viu: aqui só entram os últimos dias, dentro da guarda dela de 45)
     retido      ficou no galpão com problema: nem bipado, nem falta
     incerto     nao_sei: não respondeu, ou não soube dizer — NUNCA vira "não bipou"
   O dia de hoje só é cobrado depois das 18h (até lá as coletas ainda estão passando). Venda Full do ML e cancelado já tratado ficam de fora: não saem.
   medir({ conferidos, tratados?, consultar, agora }) → { hoje, dias: [...], nivel, texto } — NUNCA rejeita. Só número de pedido, nada do cliente. */
const DIAS = 7, FIM_DO_GALPAO = 18, FATIA = 20, MAX_LISTA = 30;   /* mais que isso, a tela diz quantos por canal: uma lista de cem números não ajuda ninguém */
const TZ = 'America/Sao_Paulo';
const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: TZ });
const horaSP = (t) => Number(new Date(t).toLocaleString('sv-SE', { timeZone: TZ }).slice(11, 13));
const maisDias = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const pedidos = (n) => n + (n === 1 ? ' pedido' : ' pedidos');

/* os conferidos que tinham que sair, por dia, do mais novo pro mais velho */
function porDia(conferidos, tratados, agora) {
  const hoje = diaSP(agora), de = maisDias(hoje, -(DIAS - 1)), dias = {};
  for (const [id, c] of Object.entries(conferidos && typeof conferidos === 'object' ? conferidos : {})) {
    if (!c || typeof c !== 'object' || c.full_ml || !/^\d{1,20}$/.test(id) || (tratados && tratados.has(String(id)))) continue;
    const t = Date.parse(c.conferido_em || ''); if (!Number.isFinite(t)) continue;
    const d = diaSP(t); if (d < de || d > hoje) continue;
    (dias[d] = dias[d] || []).push({ id: String(id), numero: c.numero == null ? null : String(c.numero), canal: c.marketplace || null });
  }
  return Object.keys(dias).sort().reverse().map((dia) => ({ dia, lista: dias[dia] }));
}

/* pergunta em fatias, do dia mais novo pro mais velho; duas fatias seguidas sem nenhuma resposta = a Expedição está fora: para (o resto fica incerto) */
async function perguntar(ids, consultar) {
  const estado = {}; let mudas = 0;
  for (let i = 0; i < ids.length && mudas < 2; i += FATIA) {
    const fatia = ids.slice(i, i + FATIA); let r = null;
    try { r = await consultar(fatia); } catch (e) { r = null; }
    let falou = false;
    for (const id of fatia) { const e = (r && r[id]) || 'nao_sei'; estado[id] = e; if (e !== 'nao_sei') falou = true; }
    mudas = falou ? 0 : mudas + 1;
  }
  return estado;
}

function contar(d, estado, fechado) {
  const r = { dia: d.dia, fechado, conferidos: d.lista.length, bipados: 0, lote_aberto: 0, retidos: 0, faltam: 0, incertos: 0, por_canal: {}, faltando: [] };
  for (const p of d.lista) {
    const e = estado[p.id];
    if (e === 'expedido') r.bipados++;
    else if (e === 'lote_aberto') { r.bipados++; r.lote_aberto++; }
    else if (e === 'retido') r.retidos++;
    else if (e === 'nao_expedido' || e === 'desconhecido') { const c = p.canal || 'outro'; r.faltam++; r.por_canal[c] = (r.por_canal[c] || 0) + 1; r.faltando.push({ numero: p.numero, canal: p.canal }); }
    else r.incertos++;
  }
  if (r.faltando.length > MAX_LISTA) r.faltando = [];
  return r;
}

const temFalta = (d) => d.faltam > 0 || d.lote_aberto > 0;
function dizer(dias, hoje) {
  const alvo = dias.find((d) => d.fechado) || dias[0];
  if (!alvo) return { nivel: 'vazio', texto: '' };
  const dm = alvo.dia.slice(8, 10) + '/' + alvo.dia.slice(5, 7), n = alvo.conferidos;
  if (!alvo.fechado) return { nivel: 'andando', texto: 'Saída de hoje, até agora: ' + pedidos(n) + (n === 1 ? ' conferido' : ' conferidos') + ' no checkout, ' + alvo.bipados + (alvo.bipados === 1 ? ' bipado' : ' bipados') + ' na Expedição.' };
  const quando = alvo.dia === hoje ? 'de hoje' : alvo.dia === maisDias(hoje, -1) ? 'de ontem (' + dm + ')' : 'do dia ' + dm;
  let nivel, texto;
  if (alvo.incertos === n) { nivel = 'nao_sei'; texto = 'Não consegui confirmar com a Expedição se a saída ' + quando + ' foi bipada (' + pedidos(n) + '). Tento de novo sozinho.'; }
  else if (!alvo.bipados && alvo.faltam) { nivel = 'grave'; texto = 'A saída ' + quando + ' NÃO foi bipada na Expedição: ' + pedidos(n) + (n === 1 ? ' conferido' : ' conferidos') + ' no checkout, nenhum bipado.'; }
  else if (alvo.faltam) { nivel = 'alerta'; texto = 'Saída ' + quando + ': ' + alvo.bipados + ' de ' + pedidos(n) + ' bipados na Expedição. ' + (alvo.faltam === 1 ? 'Falta 1.' : 'Faltam ' + alvo.faltam + '.'); }
  else if (alvo.bipados === n) { nivel = alvo.lote_aberto ? 'alerta' : 'ok'; texto = 'Saída ' + quando + ' bipada na Expedição: ' + n + ' de ' + pedidos(n) + '.'; }
  else { nivel = 'alerta'; texto = 'Saída ' + quando + ': ' + alvo.bipados + ' de ' + pedidos(n) + (n === 1 ? ' bipado' : ' bipados') + ' na Expedição.'; }
  if (nivel !== 'nao_sei') {
    if (alvo.lote_aberto) texto += alvo.lote_aberto === 1 ? ' 1 está num lote que não foi fechado.' : ' ' + alvo.lote_aberto + ' estão num lote que não foi fechado.';
    if (alvo.retidos) texto += alvo.retidos === 1 ? ' 1 ficou no galpão com problema.' : ' ' + alvo.retidos + ' ficaram no galpão com problema.';
    if (alvo.incertos) texto += ' De ' + alvo.incertos + ' a Expedição não soube dizer.';
  }
  const outros = dias.filter((d) => d !== alvo && d.fechado && temFalta(d)).length;
  if (outros) { texto += ' Nos últimos ' + DIAS + ' dias, mais ' + outros + (outros === 1 ? ' dia com falta.' : ' dias com falta.'); if (nivel === 'ok') nivel = 'alerta'; }
  return { nivel, texto };
}

async function medir(o) {
  const agora = o.agora, hoje = diaSP(agora), dias = porDia(o.conferidos, o.tratados, agora);
  const estado = await perguntar([].concat(...dias.map((d) => d.lista.map((p) => p.id))), o.consultar);
  const contados = dias.map((d) => contar(d, estado, d.dia < hoje || horaSP(agora) >= FIM_DO_GALPAO));
  return Object.assign({ hoje, dias: contados }, dizer(contados, hoje));
}

module.exports = { medir, DIAS, FIM_DO_GALPAO, MAX_LISTA };
