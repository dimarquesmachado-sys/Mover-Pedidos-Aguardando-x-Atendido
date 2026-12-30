'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-bb-api.js — O EXTRATO DO BANCO DO BRASIL ENTRA SOZINHO NO FINANCEIRO (30/12/2026 — docs/NORTE-FINANCAS.md, F2c)

   O dono, em 30/12: "sempre pedir, fechou um mês, já importar o extrato. e pegue todos então de 2026 pra todas empresas e suba no DRE". O do Mercado Pago é lib/financas-mp-api; aqui é o do banco, pela API Extratos
   (lib/bb-extratos: só leitura, com o certificado da empresa). O mês fechado de 2026 em diante vira um extrato guardado, como o PDF que ele sobe.

   · SÓ ENTRA O QUE SE PROVA: "Saldo Anterior" + lançamentos = "S A L D O" (a mesma prova do PDF, lib/financas-movimento › provar). Não fechou, ou veio algo que não se conhece: não guarda, e diz por quê.
   · O PDF QUE ELE SUBIU MANDA: o mês que já veio inteiro não é pedido. A não ser UMA vez: o mais novo deles é lido também pela API, e os dois têm que dizer o mesmo saldo. Se não dizem, não entra mês nenhum.
   · CADA CONSULTA É COBRADA PELO BANCO. O mês guardado nunca é pedido de novo; o que o banco respondeu e não serviu é tentado no máximo 3 vezes, uma por dia. O que ele nem chegou a responder (a chave que ainda não vale,
     a conexão que caiu) não conta: no dia em que a chave certa entra, a leitura começa (30/12: a aplicação ainda em análise respondia "Software não cadastrado").
   · A CONTA é a dos extratos em PDF que já estão no Financeiro (agência e número); sem nenhum, a de BB_CONTA_<LOJA> ("1234-5 / 67890-1", com os dígitos).
   · O CERTIFICADO VENCE TODO ANO: a 30 dias de vencer, a etapa diz.

     montar(lancamentos, mes) → { ok, de, ate, inicial, final, linhas } | { ok: false, porque, desenho }     em centavos; desenho: os tipos de linha que vieram, sem valor nem nome
     ligar({ loja, dir, contas() → Promise<{ numeros: [], inteiros: { <numero>: [{ mes, inicial, final }] } } | 'lendo'>, guardou() })     cada Financeiro ligado se apresenta aqui (lib/checkout/rotas-financas)
     ligado(loja) → tem o Financeiro e as 5 variáveis no Render? · coletar(loja, o?) → { guardados, esperam, provou?, consultas, parou, vence? } | { pulado } | { erro } · texto(r) · daLoja · depoisDoDeploy(o?)
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { gravarAtomico } = require('./escrita-atomica'), BB = require('./bb-extratos'), MPA = require('./financas-mp-api');
const MARCA = 'bb-api:', DESDE = '2026-01', FOLGA = 2, VEZES = 3, DIA = 864e5, AVISA = 30, ARQUIVO = '_financas_bb.json', REGRA = 2, MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DIA).toISOString().slice(0, 10), depois = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1)).toISOString().slice(0, 7), fimDoMes = (m) => mais(depois(m) + '-01', -1), mBR = (m) => m.slice(5) + '/' + m.slice(0, 4), dBR = (d) => d.split('-').reverse().join('/');
const objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x), lim = (x) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim(), cent = (v) => { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? Math.round(Math.abs(n) * 100) : null; };
/* 5012026 → 2026-01-05 */
const diaDe = (x) => { const m = /^(\d\d)(0\d|1[0-2])(\d{4})$/.exec(lim(x).padStart(8, '0')); if (!m) return null; const d = m[3] + '-' + m[2] + '-' + m[1]; return d.slice(5, 7) !== '00' && mais(d.slice(0, 8) + '01', +m[1] - 1) === d ? d : null; };

/* o que não é lançamento do extrato: o que ainda vai acontecer, e os saldos e limites que o banco põe no fim da lista */
const DE_FORA = new Set(['2', '3', 'SA', 'RA', 'LE', 'AP', 'SD', 'LD', 'LC', 'LU']);
function montar(lista, mes) {
  const base = { conta: 'banco-do-brasil', numero: '', de: mes + '-01', ate: fimDoMes(mes) }, itens = [], tipos = {}; let inicial = null, final = null, ruim = null;
  for (const x of lista) {
    const tipo = lim(objeto(x) ? x.indicadorTipoLancamento : '').toUpperCase() || '?', hist = objeto(x) ? lim(x.textoDescricaoSubHistorico) || lim(x.textoDescricaoHistorico) : '', cod = objeto(x) && lim(x.codigoHistorico) !== '' ? Number(x.codigoHistorico) : null, sinal = { C: 1, D: -1 }[lim(objeto(x) ? x.indicadorSinalLancamento : '').toUpperCase()], v = objeto(x) ? cent(x.valorLancamento) : null, valor = v === null ? null : v === 0 ? 0 : sinal ? v * sinal : null;
    const antes = /^saldo anterior/i.test(hist), fim = cod === 999 || /^s ?a ?l ?d ?o$/i.test(hist), qual = antes ? 'saldo anterior' : fim ? 'saldo do fim' : 'tipo ' + tipo.slice(0, 4); tipos[qual] = (tipos[qual] || 0) + 1;
    if (DE_FORA.has(tipo)) continue; if (tipo !== '1' && !antes && !fim) { ruim = ruim || 'veio um tipo de lançamento que eu não conheço (' + tipo.slice(0, 4) + ')'; continue; }
    if (valor === null) { ruim = ruim || 'veio um lançamento sem valor, ou sem dizer se entrou ou saiu'; continue; } if (antes) { if (inicial === null) inicial = valor; continue; } if (fim) { final = valor; continue; }
    const dia = diaDe(x.dataLancamento); if (!dia) { ruim = ruim || 'veio um lançamento sem a data'; continue; } if (/^saldo do dia/i.test(hist)) { itens.push({ dia, valor: null, saldo: valor }); continue; }
    /* "19042026 14:22 LOJA ABC" fica como no PDF, "19/04 14:22 LOJA ABC": é por ele que se sabe quem recebeu */
    itens.push({ dia, historico: hist, detalhe: lim(x.textoInformacaoComplementar).replace(/^(\d\d)(\d\d)\d{4} (?=\d\d:\d\d )/, '$1/$2 '), doc: lim(x.numeroDocumento).replace(/\D/g, '').replace(/^0+/, ''), valor, saldo: null });
  }
  const r = require('./financas-movimento').provar(base, itens, inicial, final), porque = ruim || r.porque || (r.ate !== base.ate ? 'o extrato só vai até ' + dBR(r.ate) : null);
  return porque ? { ok: false, porque, desenho: Object.entries(tipos).map(([k, n]) => k + ': ' + n).join(', ') || 'nenhuma linha' } : { ok: true, de: r.de, ate: r.ate, inicial: r.inicial, final: r.final, linhas: r.linhas };
}

/* ── a coleta ── */
const CASAS = new Map(), ligar = (c) => { CASAS.set(c.loja, c); }, andando = new Map(), partes = (n) => /^\s*(\d[\d.]*)-([\dxX])\s*\/\s*(\d[\d.]*)-([\dxX])\s*$/.exec(n || ''), limpa = (n) => { const m = partes(n); return m ? { agencia: m[1].replace(/\D/g, ''), conta: m[3].replace(/\D/g, '') } : null; };
/* a conta escrita no Render fica como o PDF a escreve: o mesmo número de dois jeitos seriam duas contas, e o extrato contaria duas vezes (Codex #2552) */
const comoNoPdf = (n) => { const m = partes(n); return m ? require('./financas-movimento').contaDe(m[1] + '-' + m[2], m[3] + '-' + m[4]) : n; };
const cred = (loja, o) => (o && o.cred) || BB.credencial(loja), ligado = (loja, o) => { const c = cred(loja, o); return CASAS.has(loja) && !c.falta; }, comecou = (loja, o) => { const c = cred(loja, o); return CASAS.has(loja) && !(c.falta && c.falta.length === 5); };
/* o que já se tentou. Arquivo que não se lê não é "nunca tentei": cada tentativa custa */
function estado(dir) { let t; try { t = fs.readFileSync(path.join(dir, ARQUIVO), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return { regra: REGRA, provado: {}, tentou: {} }; throw e; } const j = JSON.parse(t); if (!objeto(j) || !objeto(j.provado) || !objeto(j.tentou)) throw new Error('o que se sabe do extrato do banco está estragado'); return j.regra === REGRA ? j : { regra: REGRA, provado: j.provado, tentou: {} }; }   /* mudou o que conta como tentativa: as de antes não valem */
function coletar(loja, o) { if (!andando.has(loja)) andando.set(loja, _coletar(loja, o || {}).catch((e) => ({ erro: String((e && e.message) || e).slice(0, 200) })).finally(() => andando.delete(loja))); return andando.get(loja); }
async function _coletar(loja, o) {
  const casa = CASAS.get(loja), F = require('./financas-arquivo'), agora = o.agora || Date.now, c = cred(loja, o); if (!casa) return { pulado: 'o Financeiro não está ligado nesta empresa' }; if (c.falta) return { pulado: 'falta no Render: ' + c.falta.join(', ') }; if (c.erro) return { erro: c.erro };
  const r = { guardados: [], esperam: [], consultas: 0, parou: null }, v = BB.validade(c.pem, agora()); if (!v) return { erro: 'não consegui ler o certificado (BB_CERT_' + loja.toUpperCase() + ')' }; if (v.dias < 0) return { erro: 'o certificado venceu em ' + dBR(v.ate) + ': suba o novo no BB e no Render' }; if (v.dias <= AVISA) r.vence = v;
  const l = F.lista(casa.dir); if (!l.ok) return { erro: l.erro }; const ct = await casa.contas(); if (ct === 'lendo') return Object.assign(r, { parou: 'ainda estou lendo os extratos que você subiu' });
  const daEnv = String(process.env['BB_CONTA_' + loja.toUpperCase()] || '').trim(), numeros = [...new Set(ct.numeros.concat(ct.numeros.length || !daEnv ? [] : [comoNoPdf(daEnv)]))]; if (!numeros.length) return Object.assign(r, { parou: 'não sei a conta: suba um extrato do Banco do Brasil em PDF, ou ponha BB_CONTA_' + loja.toUpperCase() + ' no Render' });
  const hoje = new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), e = estado(casa.dir), grava = () => gravarAtomico(path.join(casa.dir, ARQUIVO), JSON.stringify(e)), pede = async (n, mes) => { const x = await (o.extrato || BB.extrato)({ cred: c, agencia: n.agencia, conta: n.conta, de: mes + '-01', ate: fimDoMes(mes) }); r.consultas += x.paginas || (x.ok ? 1 : 0); return x; };
  try { for (const numero of numeros) {
    const n = limpa(numero); if (!n) { r.esperam.push({ porque: 'não entendi a conta ' + numero.slice(0, 30) + ': é a agência e a conta, as duas com o dígito, como "1234-5 / 67890-1"' }); continue; } const inteiros = ct.inteiros[numero] || [], marca = (mes) => MARCA + numero + ':' + mes, falta = [];
    for (let mes = DESDE; hoje >= mais(fimDoMes(mes), FOLGA); mes = depois(mes)) if (!l.docs.some((d) => d.marca === marca(mes)) && !inteiros.some((x) => x.mes === mes)) falta.push(mes);   /* (o que ele tirou da lista também tem a marca: não volta) */
    const podeTentar = (k) => { const t = e.tentou[k]; return !t || (t.vezes < VEZES && agora() - t.em >= DIA - 36e5); }, tenta = (k, porque) => { e.tentou[k] = { em: agora(), vezes: ((e.tentou[k] || {}).vezes || 0) + 1, porque }; grava(); };
    if (!falta.length) continue;
    /* a primeira vez: o PDF mais novo desta conta, lido também pela API. Os dois têm que dizer o mesmo */
    const prova = inteiros.slice().sort((a, b) => b.mes.localeCompare(a.mes))[0]; if (prova && !e.provado[numero]) {
      const k = 'prova|' + numero; if (!podeTentar(k)) { r.parou = e.tentou[k].porque; continue; } const x = await pede(n, prova.mes); if (x.ok || x.paginas) tenta(k, x.erro || ''); if (!x.ok) { r.parou = x.erro; break; }
      const m = x.vazio ? { ok: false, porque: 'o banco não achou a conta, ou o mês' } : montar(x.lancamentos, prova.mes), bate = m.ok && m.inicial === prova.inicial && m.final === prova.final; if (!bate) { r.parou = e.tentou[k].porque = 'conferi com o seu PDF de ' + mBR(prova.mes) + ' e ' + (m.ok ? 'o saldo não é o mesmo' : 'não deu: ' + m.porque + (m.desenho ? ' [' + m.desenho + ']' : '')) + '. Não guardei mês nenhum'; grava(); continue; }
      e.provado[numero] = prova.mes; delete e.tentou[k]; grava(); r.provou = prova.mes;
    }
    let cai = false; for (const mes of falta) {
      const k = mes + '|' + numero; if (!podeTentar(k)) { r.esperam.push({ mes, porque: e.tentou[k].porque }); continue; } const x = await pede(n, mes); if (x.ok || x.paginas) tenta(k, x.erro || ''); if (!x.ok) { r.parou = x.erro; cai = true; break; }   /* o banco não respondeu por um: não adianta insistir nos outros agora */
      const m = x.vazio ? { ok: false, porque: 'o banco diz que não há lançamento' } : montar(x.lancamentos, mes); if (!m.ok) { e.tentou[k].porque = m.porque + (m.desenho ? ' [' + m.desenho + ']' : ''); grava(); r.esperam.push({ mes, porque: e.tentou[k].porque }); continue; }
      const buf = Buffer.from(MPA.escrever(m, { titulo: MPA.BB, numero }), 'utf8'), nome = 'Banco do Brasil - extrato de ' + MESES[+mes.slice(5) - 1] + ' de ' + mes.slice(0, 4) + ' (pela API).csv';
      const g = F.guardar(casa.dir, { nome, ext: 'csv', sha: crypto.createHash('sha256').update(buf).digest('hex'), de: mes, ate: mes, geral: false, origem: 'banco-do-brasil', tipo: 'extrato', avisos: [], marca: marca(mes), vista: F.VISTA }, buf, 'Sistema (API do Banco do Brasil)', agora());
      if (!g.ok) return Object.assign(r, { erro: g.erro }); delete e.tentou[k]; grava(); if (!g.ja) r.guardados.push(mes);
    } if (cai) break;
  } } finally { if (r.guardados.length && casa.guardou) casa.guardou(); }   /* (o que já entrou vai pro DRE, mesmo que o mês seguinte falhe) */
  return r;
}
function texto(r) {
  if (r.pulado) return 'PULADO: ' + r.pulado; const t = []; if (r.provou) t.push('a leitura pela API bate com o seu PDF de ' + mBR(r.provou)); if (r.guardados && r.guardados.length) t.push('guardei ' + r.guardados.map(mBR).join(', ')); for (const x of r.esperam || []) t.push((x.mes ? mBR(x.mes) + ' não entrou: ' : '') + x.porque);
  if (r.parou) t.push('parei: ' + r.parou); if (r.erro) t.push('erro: ' + r.erro); if (r.vence) t.push('⚠️ o certificado vence em ' + dBR(r.vence.ate) + ' (' + r.vence.dias + ' dias): quando renovar, suba o novo no BB e no Render'); if (r.consultas) t.push(r.consultas + ' consulta(s) ao banco');
  return (r.erro ? '' : r.parou || (r.esperam && r.esperam.length) || r.vence ? 'PARCIAL: ' : '') + (t.join(' · ') || 'nada novo: os meses fechados já estão guardados');
}
const daLoja = (loja, o) => ({ empresa: loja, jaRodou: () => false, rodar: async () => texto(await coletar(loja, o)) });
const depoisDoDeploy = (o) => require('./checkout/rotinas-do-deploy').cada({ rotina: 'extrato do Banco do Brasil pela API', servico: 'banco-do-brasil', rotulo: 'extrato do Banco do Brasil', pecas: [...CASAS.keys()].filter((l) => comecou(l, o)).map((l) => daLoja(l, o)) });
module.exports = { montar, ligar, ligado, coletar, texto, daLoja, depoisDoDeploy, MARCA, _casas: CASAS };
