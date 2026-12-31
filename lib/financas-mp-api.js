'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-mp-api.js — O EXTRATO DO MERCADO PAGO ENTRA SOZINHO NO FINANCEIRO (30/12/2026 — docs/NORTE-FINANCAS.md)

   O dono, em 29/12: "Nao tem como pegar os extratos por api e ja salvar no financeiro dre?". A conta do Mercado Pago já gera, todo dia, o relatório de Liberações (o que entrou e saiu do
   saldo), e lib/checkout/chat-extrato-mp já lê. Aqui o mês fechado vira um extrato guardado, como o PDF que ele sobe: aparece no quadro do ano, no movimento e no zip da contabilidade.

   · SÓ ENTRA O QUE SE PROVA. O relatório traz o saldo do começo e o total do período: saldo do começo + lançamentos tem que dar o total dele, e o saldo do começo de cada outro relatório
     que caia no meio. Falta um dia, um valor não se lê, ou a conta não fecha: não guarda, e diz por quê.
   · O PDF QUE ELE SUBIU MANDA. O mês que já veio inteiro por PDF não ganha outro: só se confere se os dois dizem o mesmo saldo. Subiu o PDF depois, ou só de meio mês? Vale o PDF nos dias dele, e o da API
     só nos que faltam (`semRepetir`): nada conta duas vezes.
   · O QUE O RELATÓRIO NÃO DIZ: pra quem foi o Pix. A saída vira "Transferência enviada" sem dono (`sem_dono`); se no banco caiu, no mesmo dia, um depósito igual da própria empresa, é saque
     (lib/financas-transferencias). O que o Mercado Pago só segura e solta (`reserve_for_…`) é reserva: não é dinheiro que entrou nem que saiu, e o que ele segura e solta no mesmo dia nem aparece.
   · O mês fechado que os relatórios da conta não provam é pedido inteiro ao Mercado Pago (lib/financas-mp-pedir) — o que ele subiu em PDF também (31/12): o PDF não diz a venda, e sem o relatório o Flex do ML fica
     "estimado". Chegou o que foi pedido? O Flex da empresa é acertado na hora (lib/checkout/flex-historico-acerto). O resto é só leitura (GET). O que passa sozinho (o relatório que ainda
     não chegou, a lista que não respondeu, o arquivo que não baixou, o PDF que ainda está sendo lido) é olhado de novo a cada 10 minutos.

     montar(relatorios, mes) → { ok, de, ate, inicial, final, linhas: [{ dia, historico, detalhe, doc, valor }] } | { ok: false, porque }     em centavos
          relatorios: como lib/checkout/chat-extrato-mp › inteiros devolve
     escrever({ de, ate, inicial, final, linhas }, { titulo, numero }?) → o CSV (abre no Excel). O do Banco do Brasil (lib/financas-bb-api) usa o mesmo desenho, com o título dele e a linha da conta · ehDaApi(texto) · ler(texto, { provar }) → o que lib/financas-movimento › lerExtrato devolve, com `api: true`
     daApi(marca) → o arquivo guardado foi o sistema que escreveu?
     semRepetir(rs) → os extratos lidos, com o da API só nos dias que nenhum outro cobre
     ligar({ loja, dir, inteiro(mes) → Promise<{ inicial, final } | null | 'lendo'>, guardou() })     cada Financeiro ligado se apresenta aqui (lib/checkout/rotas-financas)
     ligado(loja) → tem o Financeiro e o acesso ao Mercado Pago?
     coletar(loja, o?) → { guardados: [mes], conferem: [mes], diferem: [{ mes, porque }], esperam: [{ mes, porque }], pedidos: [mes], aguardam: [mes], recusados: [{ mes, porque }], parou, passa (tem o que passa sozinho), chegaram?: [mes], flex?: o texto do acerto do Flex }
          | { pulado } | { erro } · texto(r) · depoisDoDeploy({ lojas: [só estas] }?)
   ═════════════════════════════════════════════════════════════════════ */
const crypto = require('crypto');
const TITULO = 'Extrato do Mercado Pago (pela API)', COLUNAS = ['Dia', 'O que foi', 'Detalhe', 'Número da operação', 'Valor', 'Saldo'], MARCA = 'mp-api:';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'], ATRAS = 24;
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), fimDoMes = (m) => m + '-' + String(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate()).padStart(2, '0');
const mesMais = (m, n) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).toISOString().slice(0, 7), dBR = (d) => d.split('-').reverse().join('/'), mBR = (m) => m.slice(5) + '/' + m.slice(0, 4);
const rs = (c) => (c < 0 ? '-' : '') + (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), soma = (l) => l.reduce((s, x) => s + x.valor, 0);

/* o nome de cada lançamento, como o PDF do Mercado Pago escreve: é por ele que se sabe o que é da venda e o que é gasto (lib/financas-gastos) */
const SAIDA = 'Transferência enviada', NOMES = { payment: ['Liberação de dinheiro', 'Pagamento com o saldo'], refund: ['Reembolso', 'Débito por reembolso'], mediation: ['Reclamação devolvida', 'Débito por reclamação'], mediation_cancel: ['Cancelamento de reclamação', 'Cancelamento de reclamação'],
  shipping: ['Bônus por envio', 'Débito por envio'], shipping_cancel: ['Cancelamento de envio', 'Cancelamento de envio'], payout: ['Transferência devolvida', SAIDA], payout_cancel: ['Transferência devolvida', SAIDA] };
/* o que sai, ou volta, sem o relatório dizer de quem */
const SEM_DONO = new Set([SAIDA, NOMES.payout[0], NOMES.payment[1]]), DE_QUEM = 'o relatório não diz pra quem';
const DA_VENDA = new Set(['refund', 'mediation', 'mediation_cancel', 'shipping', 'shipping_cancel']);
function nomear(x, valor) {
  const reserva = /^reserve_for_/.test(x.descricao), n = NOMES[x.descricao], numero = x.venda || x.pacote;
  const historico = reserva ? (valor < 0 ? 'Dinheiro reservado' : 'Dinheiro retirado') : n ? n[valor < 0 ? 1 : 0] : 'Outro lançamento: ' + x.descricao.replace(/_/g, ' ');
  return { historico, detalhe: numero && (reserva || DA_VENDA.has(x.descricao) || valor > 0) ? 'venda ' + numero : SEM_DONO.has(historico) && valor < 0 ? DE_QUEM : '' };
}
/* o que ele segurou e soltou no mesmo dia, pela mesma operação: as duas linhas se anulam, e o saldo do dia não muda */
function semVaiVolta(linhas) {
  const presos = new Map(), fora = new Set(), k = (x, v) => [x.dia, x.descricao, x.movimento || '', v].join('|');
  for (const x of linhas) { if (!/^reserve_for_/.test(x.descricao)) continue; const par = (presos.get(k(x, -x.valor)) || []).pop(); if (par) { fora.add(par); fora.add(x); } else presos.set(k(x, x.valor), (presos.get(k(x, x.valor)) || []).concat(x)); }
  return linhas.filter((x) => !fora.has(x));
}

/* ── o mês, com a prova ── */
const inicioDe = (d) => Date.parse(d + 'T03:00:00Z');   /* o dia de Brasília */
function montar(relatorios, mes) {
  const de = mes + '-01', ate = fimDoMes(mes), nao = (porque) => ({ ok: false, porque });
  /* o relatório que não serve de prova, e por quê */
  const defeito = (r) => (r.inicial === null ? 'não diz o saldo do começo' : r.ilegiveis || r.semDia ? 'tem lançamento que não consegui ler' : r.outros ? 'tem um tipo de lançamento que eu não conheço' : r.linhas.some((x) => x.dia < r.de || x.dia > r.ate) ? 'tem lançamento de fora do período' : null);
  const bons = relatorios.filter((r) => !defeito(r)).map((r) => {
    /* os dias que ele cobre inteiros. O pedaço de dia antes do 1º entra na conta do saldo, mas não vale como dia */
    let a = r.de, z = r.ate; if (inicioDe(a) < r.ini) a = mais(a, 1); if (inicioDe(mais(z, 1)) - 1000 > r.fim) z = mais(z, -1);
    const linhas = r.linhas.map((x) => Object.assign({}, x, { valor: x.credito - x.debito })), s = soma(linhas);
    return { a, z, r, linhas, em: (dia) => r.inicial + soma(linhas.filter((x) => x.dia < dia)), fecha: r.total !== null && (r.total === s || r.total === r.inicial + s) };
  }).filter((b) => b.a <= b.z);   /* (o que não cobre nenhum dia inteiro não diz o saldo de virada nenhuma) */
  /* o saldo na virada de um dia, pelo que cada relatório escreve: prova os outros que passam por ela */
  const viradas = bons.map((b) => ({ dia: b.a, saldo: b.em(b.a), b }));
  /* até que dia cada um está provado: o fim, se o total dele fecha; senão, até a última virada em que outro escreve o mesmo saldo */
  for (const b of bons) { const v = viradas.filter((x) => x.b !== b && x.dia > b.a && x.dia <= mais(b.z, 1) && x.saldo === b.em(x.dia)).map((x) => x.dia).sort().pop(); b.prova = b.fecha ? b.z : v ? mais(v, -1) : null; }
  /* os que passam pelos mesmos dias têm que dizer o mesmo saldo: onde cada um começa, onde o primeiro deles acaba, e nas duas pontas do mês (o que for de fora dele não impede). O saldo que ele escreve no começo vale sempre; o
     que sai dos lançamentos, só até onde está provado (Codex #2537) */
  const discorda = (b) => { for (const o of bons) if (o !== b) for (const d of [o.a, b.a, mais(o.z < b.z ? o.z : b.z, 1), de, mais(ate, 1)]) if (d >= de && d <= mais(ate, 1) && d >= o.a && d >= b.a && d <= mais(o.z, 1) && d <= mais(b.z, 1) && (d === o.a || (o.prova && d <= mais(o.prova, 1))) && o.em(d) !== b.em(d)) return { dia: d, b: b.em(d), o: o.em(d) }; return null; }, naoCombinam = (x) => nao('os relatórios não combinam em ' + dBR(x.dia) + ': um diz R$ ' + rs(x.b) + ' e o outro, R$ ' + rs(x.o));
  const linhas = []; let dia = de, saldo = null, inicial = null;
  while (dia <= ate) {
    const b = bons.filter((x) => x.prova && x.a <= dia && x.prova >= dia).sort((x, y) => y.prova.localeCompare(x.prova))[0];
    if (!b) {
      const s = bons.find((x) => x.a <= dia && x.z >= dia), r = relatorios.find((x) => defeito(x) && x.de <= dia && x.ate >= dia); if (!s) return nao(r ? 'o relatório de ' + dBR(dia) + ' ' + defeito(r) : 'falta o relatório de ' + dBR(dia));
      const x = discorda(s); if (x) return naoCombinam(x);
      return nao('não provei o saldo do relatório que vai até ' + dBR(s.z) + (s.r.total === null ? ' (veio sem o total)' : ': os lançamentos dão R$ ' + rs(soma(s.linhas)) + ', o saldo do começo é R$ ' + rs(s.r.inicial) + ' e o total que ele diz é R$ ' + rs(s.r.total)));
    }
    const fim = b.prova < ate ? b.prova : ate, no = b.em(dia);
    if (saldo !== null && no !== saldo) return naoCombinam({ dia, b: saldo, o: no });
    const x = discorda(b); if (x) return naoCombinam(x);
    if (inicial === null) inicial = no;
    for (const x of semVaiVolta(b.linhas)) if (x.dia >= dia && x.dia <= fim && x.valor) linhas.push(Object.assign({ dia: x.dia }, nomear(x, x.valor), { doc: x.movimento || '', valor: x.valor }));
    saldo = b.em(mais(fim, 1)); dia = mais(fim, 1);
  }
  linhas.sort((x, y) => x.dia.localeCompare(y.dia)); return { ok: true, de, ate, inicial, final: saldo, linhas };
}

/* ── o arquivo ── ponto e vírgula e vírgula decimal: abre certo no Excel daqui. O texto que começa com = + - @ viraria fórmula */
const BB = 'Extrato do Banco do Brasil (pela API)', CONTA_DE = new Map([[TITULO, 'mercado-pago'], [BB, 'banco-do-brasil']]), daApi = (m) => /^(mp|bb)-api:/.test(String(m || ''));
const cel = (t) => { const x = String(t).replace(/[\r\n]+/g, ' '); return /[;"]/.test(x) || /^[=+@-]/.test(x) ? '"' + (/^[=+@-]/.test(x) ? "'" : '') + x.replace(/"/g, '""') + '"' : x; };
function escrever(m, o) {
  let s = m.inicial; const l = m.linhas.map((x) => { s += x.valor; return [dBR(x.dia), cel(x.historico), cel(x.detalhe), cel(x.doc), rs(x.valor), rs(s)].join(';'); });
  return '\ufeff' + [(o && o.titulo) || TITULO].concat(o && o.numero ? ['Conta;' + o.numero] : [], 'Período;' + dBR(m.de) + ';' + dBR(m.ate), 'Saldo do começo;' + rs(m.inicial), COLUNAS.join(';'), l, 'Saldo do fim;' + rs(m.final)).join('\r\n') + '\r\n';
}
const ehDaApi = (t) => CONTA_DE.has(String(t || '').replace(/^\ufeff/, '').split(/\r?\n/, 1)[0]);
function ler(texto, { provar }) {
  const l = String(texto).replace(/^\ufeff/, '').split(/\r?\n/), V = '(-?[\\d.]+,\\d\\d)', D = '(\\d\\d)/(\\d\\d)/(\\d{4})', num = (t) => Number(t.replace(/[.,]/g, '')), dia = (d, m, a) => a + '-' + m + '-' + d; while (l.length && !l[l.length - 1]) l.pop();
  const conta = CONTA_DE.get(l[0]) || null, cc = /^Conta;(.+)$/.exec(l[1] || ''); if (cc) l.splice(1, 1);
  const p = new RegExp('^Período;' + D + ';' + D + '$').exec(l[1] || ''), a = new RegExp('^Saldo do começo;' + V + '$').exec(l[2] || ''), z = new RegExp('^Saldo do fim;' + V + '$').exec(l[l.length - 1] || ''), C = '("(?:[^"]|"")*"|[^;"]*)', linha = new RegExp('^' + D + ';' + C + ';' + C + ';' + C + ';' + V + ';' + V + '$'), sem = (t) => (t[0] === '"' ? t.slice(1, -1).replace(/""/g, '"').replace(/^'(?=[=+@-])/, '') : t);
  const base = { conta, numero: cc ? cc[1] : '', api: true, de: null, ate: null }, ruim = (porque) => Object.assign({}, base, { inicial: null, final: null, linhas: [], fecha: false, porque }); if (!p || !a || !z || l[3] !== COLUNAS.join(';')) return ruim('o arquivo que veio pela API está pela metade'); if (conta === 'banco-do-brasil' && !cc) return ruim('o arquivo do banco não diz a conta');
  base.de = dia(p[1], p[2], p[3]); base.ate = dia(p[4], p[5], p[6]); const itens = [];
  for (const t of l.slice(4, -1)) { const m = linha.exec(t); if (!m) return ruim('não entendi uma linha do extrato'); itens.push({ dia: dia(m[1], m[2], m[3]), historico: sem(m[4]), detalhe: sem(m[5]), doc: sem(m[6]), valor: num(m[7]), saldo: num(m[8]) }); }
  const r = provar(base, itens, num(a[1]), num(z[1])); if (conta === 'mercado-pago') for (const x of r.linhas) if (SEM_DONO.has(x.historico)) x.sem_dono = true; return r;
}

/* o PDF que a pessoa subiu vale nos dias dele; o da API, só nos que faltam. No Mercado Pago é uma conta só, e leva o número que o PDF diz; no banco, só tira o lugar o PDF da mesma conta */
function semRepetir(rs1) {
  const bb = rs1.filter((r) => r.api && r.conta !== 'mercado-pago'); if (bb.length) { const uma = (r) => r.conta + '|' + r.numero, fora = new Set(bb.map(uma)), resto = rs1.filter((r) => !fora.has(uma(r))); return semRepetir(resto).concat([...fora].flatMap((k) => semRepetirDaConta(rs1.filter((r) => uma(r) === k), k.split('|')[1]))); }
  const pdf = rs1.filter((r) => !r.api && r.conta === 'mercado-pago'); return semRepetirDaConta(rs1, pdf.length ? pdf.slice().sort((a, b) => b.ate.localeCompare(a.ate))[0].numero : '');
}
function semRepetirDaConta(rs1, numero) {
  const api = rs1.filter((r) => r.api), outros = rs1.filter((r) => !r.api); if (!api.length) return rs1;
  const tomado = outros.filter((r) => r.conta === api[0].conta).map((r) => [r.de, r.ate]), partes = [];
  for (const r of api.sort((a, b) => a.de.localeCompare(b.de))) {
    let a = null; const fecha = (z) => { if (a === null) return; const l = r.linhas.filter((x) => x.dia >= a && x.dia <= z), inicial = r.inicial + soma(r.linhas.filter((x) => x.dia < a)); partes.push(Object.assign({}, r, { numero, de: a, ate: z, inicial, final: inicial + soma(l), linhas: l })); a = null; };
    for (let d = r.de; d <= r.ate; d = mais(d, 1)) { if (tomado.some(([x, y]) => x <= d && d <= y)) fecha(mais(d, -1)); else if (a === null) a = d; } fecha(r.ate); tomado.push([r.de, r.ate]);
  }
  return outros.concat(partes);
}

/* ── a coleta ── */
const CASAS = new Map(), ligar = (c) => { CASAS.set(c.loja, c); }, andando = new Map(), tokenDe = (loja, o) => (o && o.tokenMP != null ? o.tokenMP : process.env['MP_ACCESS_TOKEN_' + String(loja).toUpperCase()]);
/* tem o que buscar? A empresa sem Mercado Pago não ganha uma etapa "pulada" toda noite */
const ligado = (loja, o) => CASAS.has(loja) && !!tokenDe(loja, o);
function coletar(loja, o) {
  /* quem decide olhar de novo é um lugar só, pra toda saída: a falha de uma volta não pode acabar com a espera (Codex #2549) */
  const olhar = (r) => { const p = r.pedidos || [], a = r.aguardam || []; if (r.erro || r.parou || r.passa || p.length || a.length) ((o && o.vigiar) || vigiar)(loja, p.length > 0); return r; };
  if (!andando.has(loja)) andando.set(loja, _coletar(loja, o || {}).catch((e) => ({ erro: String((e && e.message) || e).slice(0, 200) })).then(olhar).finally(() => andando.delete(loja))); return andando.get(loja);
}
async function _coletar(loja, o) {
  const casa = CASAS.get(loja), F = require('./financas-arquivo'), MP = require('./checkout/chat-extrato-mp'), PEDIR = require('./financas-mp-pedir'), agora = o.agora || Date.now; if (!casa) return { pulado: 'o Financeiro não está ligado nesta empresa' };
  const token = tokenDe(loja, o); if (!token) return { pulado: 'sem o acesso ao Mercado Pago' };
  const l = F.lista(casa.dir); if (!l.ok) return { erro: l.erro };
  const hoje = new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), ctx = { CACHE_DIR: casa.dir, empresa: loja, token, fetch: o.fetch || fetch, agora }, lista = await MP.relatoriosProntos(ctx); if (lista.erro) return { erro: 'não li os relatórios do Mercado Pago: ' + lista.erro };
  const r = { guardados: [], conferem: [], diferem: [], esperam: [], pedidos: [], aguardam: [], recusados: [], parou: null, passa: false }, faltam = [];
  try { for (let n = ATRAS; n >= 1; n--) {
    const mes = mesMais(hoje.slice(0, 7), -n), de = mes + '-01', ate = fimDoMes(mes); if (l.docs.some((d) => d.marca === MARCA + mes)) continue;   /* (o que ele tirou da lista também tem a marca: não volta) */
    const ja = await casa.inteiro(mes); if (ja === 'lendo') { r.esperam.push({ mes, porque: 'ainda estou lendo o extrato que você subiu' }); r.passa = true; continue; }
    const pede = PEDIR.podePedir(mes, hoje) && !PEDIR.inteiro(lista.lista, mes); if (!lista.lista.some((x) => x.de <= ate && x.ate >= de)) { if (pede) faltam.push(mes); continue; }
    const x = await MP.inteiros(ctx, { de, ate }), m = x.erro ? { ok: false, porque: x.erro } : montar(x.lista, mes);
    /* não provou com os que há: pede o do mês inteiro. Se algum não baixou, antes tenta de novo; se o do mês inteiro já está na conta, pedir outro não muda nada: diz por quê */
    if (!m.ok) { const caiu = !!(x.erro || x.falharam); if (caiu && (!ja || pede)) r.passa = true; if (pede && !caiu) faltam.push(mes); else if (!ja) r.esperam.push({ mes, porque: m.porque + (x.falharam ? ' (' + x.falharam + ' não baixaram)' : '') }); continue; }
    if (ja) { if (ja.inicial === m.inicial && ja.final === m.final) r.conferem.push(mes); else r.diferem.push({ mes, porque: 'o seu PDF vai de R$ ' + rs(ja.inicial) + ' a R$ ' + rs(ja.final) + ', e a API, de R$ ' + rs(m.inicial) + ' a R$ ' + rs(m.final) }); continue; }
    const buf = Buffer.from(escrever(m), 'utf8'), nome = 'Mercado Pago - extrato de ' + MESES[+mes.slice(5) - 1] + ' de ' + mes.slice(0, 4) + ' (pela API).csv';
    const g = F.guardar(casa.dir, { nome, ext: 'csv', sha: crypto.createHash('sha256').update(buf).digest('hex'), de: mes, ate: mes, geral: false, origem: 'mercado-pago', tipo: 'extrato', avisos: [], marca: MARCA + mes, vista: F.VISTA }, buf, 'Sistema (API do Mercado Pago)', agora());
    if (!g.ok) return Object.assign(r, { erro: g.erro }); if (!g.ja) r.guardados.push(mes);
  } } finally { if (r.guardados.length && casa.guardou) casa.guardou(); }   /* (o que já entrou vai pro DRE, mesmo que o mês seguinte falhe) */
  if (faltam.length) { Object.assign(r, await PEDIR.pedir({ dir: casa.dir, loja, token, fetch: ctx.fetch, agora, meses: faltam, pausa: o.pausa }).catch((e) => ({ parou: e.message }))); }
  /* 30/12: o que foi pedido há uma hora e meia seguia "esperando", sem dizer mais nada. O estado que a conta deles dá ao pedido diz se está na fila, se falhou, ou se nem está lá */
  if (r.aguardam.length) { const la = (mes) => (lista.gerando || []).find((x) => PEDIR.inteiro([x], mes)), por = {}; for (const mes of r.aguardam) { const e = (la(mes) || {}).estado || 'não está na lista'; por[e] = (por[e] || 0) + 1; } r.estados = por; }
  /* 31/12: chegou relatório que tinha sido pedido → o repasse do Flex daquelas vendas já se sabe: acerta agora. Falhou? A madrugada acerta toda noite */
  let novos = []; try { novos = PEDIR.chegaram(casa.dir, lista.lista); } catch (e) { /* a lista dos pedidos está estragada: quem pede é que diz */ }
  const flex = novos.length ? (o.flex || require('./checkout/flex-historico-acerto').daEmpresa)(loja) : null;
  if (flex) { r.chegaram = novos; r.flex = await flex.rodar().catch((e) => 'não acertei agora (' + String((e && e.message) || e).slice(0, 160) + ')'); }
  return r;
}
function texto(r) {
  if (r.pulado) return 'PULADO: ' + r.pulado; const meses = (l) => l.map(mBR).join(', '), t = [];
  if (r.guardados && r.guardados.length) t.push('guardei ' + meses(r.guardados)); if (r.conferem && r.conferem.length) t.push(meses(r.conferem) + ': o PDF guardado bate com a API');
  for (const d of r.diferem || []) t.push(mBR(d.mes) + ' não bate: ' + d.porque); for (const e of r.esperam || []) t.push(mBR(e.mes) + ' não entrou: ' + e.porque);
  if (r.pedidos && r.pedidos.length) t.push('pedi ao Mercado Pago ' + meses(r.pedidos)); if (r.aguardam && r.aguardam.length) t.push('esperando o Mercado Pago gerar ' + meses(r.aguardam) + (r.estados ? ' (na conta dele: ' + Object.keys(r.estados).map((e) => r.estados[e] + ' ' + e).join(', ') + ')' : '')); for (const e of r.recusados || []) t.push(mBR(e.mes) + ': ' + e.porque); if (r.flex) t.push('chegou o relatório de ' + meses(r.chegaram) + ' → Flex do Mercado Livre: ' + r.flex); if (r.parou) t.push('parei de pedir: ' + r.parou); if (r.erro) t.push('erro: ' + r.erro);
  return (r.parou || (r.recusados && r.recusados.length) ? 'PARCIAL: ' : '') + t.join(' · ') || 'nada novo: os meses fechados já estão guardados';
}
/* o relatório pedido leva de minutos a mais de uma hora: olha de novo a cada 10 minutos, só a empresa que espera, por até 6 horas por dia (depois disso, na madrugada ou no próximo deploy) */
const DE_NOVO = 10 * 60000, RODADAS = 36, relogios = new Map(), rodadas = new Map();
function vigiar(loja, doZero) {
  const hoje = new Date().toISOString().slice(0, 10), x = rodadas.get(loja), n = doZero || !x || x.hoje !== hoje ? 0 : x.n; rodadas.set(loja, { hoje, n }); if (relogios.has(loja) || n >= RODADAS) return; rodadas.set(loja, { hoje, n: n + 1 });
  const t = setTimeout(() => { relogios.delete(loja); module.exports.depoisDoDeploy({ lojas: [loja] }).catch((e) => console.error('[extrato do Mercado Pago] ' + (e && e.message))); }, DE_NOVO); relogios.set(loja, t); if (t.unref) t.unref();
}
/* a que não terminou tenta de novo na próxima subida; e toda madrugada */
const daLoja = (loja, o) => ({ empresa: loja, jaRodou: () => false, rodar: async () => texto(await coletar(loja, o)) });
const depoisDoDeploy = (o) => require('./checkout/rotinas-do-deploy').cada({ rotina: 'extrato do Mercado Pago pela API', servico: 'mercado-pago', rotulo: 'extrato do Mercado Pago', pecas: [...CASAS.keys()].filter((l) => ligado(l, o) && (!o || !o.lojas || o.lojas.includes(l))).map((l) => daLoja(l, o)) });
module.exports = { TITULO, BB, MARCA, daApi, montar, escrever, ehDaApi, ler, semRepetir, ligar, ligado, coletar, texto, daLoja, depoisDoDeploy, vigiar, _casas: CASAS };
