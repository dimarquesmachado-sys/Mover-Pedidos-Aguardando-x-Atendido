'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-gastos.js — O QUE É CADA GASTO DO EXTRATO (28/12/2026 — F5 de docs/NORTE-FINANCAS.md)

   O dono, em 25/12: "um de-para do que é cada conta/lançamento do extrato". E em 27/12, das guias: "senão pede coisas duplicado à toa". Num ano o banco tem centenas de
   saídas, mas são poucas pessoas e empresas que se repetem. Ele diz UMA VEZ o que é cada uma, e toda saída pra ela, a de trás e a que vier, vira lançamento no DRE sozinha.

   · Só entra o que saiu pra FORA: a transferência entre contas próprias (`t`, de lib/financas-transferencias), a guia do Simples já provada (lib/financas-guias) e o que o Mercado
     Livre desconta dentro do Mercado Pago (reclamação, frete de devolução: já conta na venda) ficam de fora.
   · Nem tudo é gasto: a compra de mercadoria e a importação já estão no custo de cada produto. A regra pode ser "fora do DRE", com o motivo.
   · O sistema SUGERE pelo nome, e só isso: nada vira despesa sem ele dizer. O que não se reconhece fica sem sugestão.
   · O que alguém lançou à mão com o mesmo valor, no mesmo mês ou no do lado, na mesma categoria ou com o mesmo nome, é esse pagamento: não entra de novo.

   As regras, num arquivo por empresa: { v, rev, regras: { <chave>: { nome, vai: 'dre' | 'fora', categoria, socio, mes: 0 | -1, porque, ciente: [ids do que o sistema já conta, confirmados], por, em } } }
     mes −1: o pagamento é do mês anterior (o contador de novembro, pago em dezembro)

     favorecido(linha) → { chave, nome }           (a chave termina em "…" quando o banco cortou o nome) quem recebeu, sem hora, banco, CNPJ nem "LTDA". Sem nome (tarifa, câmbio): o que o banco escreveu
     agrupar(contas, daGuia: Set de linhas) → { quem: [{ chave, nome, linhas: [{ id, conta, dia, valor, historico }] }], marketplace: { <ano>: { quantas, valor } }, semDono: { <ano>: { quantas, valor } } }     (semDono: a API do Mercado Pago não diz quem recebeu)
     sugerir({ chave, nome }, config) → { vai, categoria?, socio?, porque? } | null
     arquivo(CACHE_DIR) · ler(arquivo) → { ok, rev, regras } | { ok: false, erro }
     dizer(arquivo, { rev, regras: [{ chave, nome, vai, … }], tirar: [chave] }, config, quem, agora, grupos: os de agora) → { ok, rev, regras } | { ok: false, status, erro, duplica?, chave? }
     regrasDe(regras, chaves dos grupos) → Map(chave do grupo → chave da regra), mesmo que o outro extrato escreva o nome mais comprido
     planejar({ grupos, regras, config, lancamentos }) → { criar, mudar, apagar, restaurar, confirmar, voltar, usados: Set(ids dos lançados à mão que são um pagamento daqui), estado: Map(id da linha → 'lancado' | 'espera' (ainda não está no DRE) | 'a-mao' | 'fora' | 'mexido' | 'apagado' | 'pergunta') }
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { gravarAtomico } = require('./escrita-atomica');
const JC = require('./dre-ja-contado'), { ORIGENS } = require('./financas-arquivo'), { marca } = require('./financas-movimento'), { regimeDoMes } = require('./dre-config');
const VERSAO = 1, QUEM = 'Sistema (extrato)', PREFIXO = 'bco-', MAX_REGRAS = 2000, MIN_IGUAL = 8;
const FORA = Object.freeze({ mercadoria: 'Mercadoria ou importação', nao_e_gasto: 'Empréstimo, reembolso ou engano', ja_contado: 'Já contado de outro jeito' });
const TIPOS = ['despesa', 'conferencia', 'retirada'];   /* a guia de imposto vai pela guia (PDF), que diz o mês das vendas; receita não sai do banco */
const liso = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x), tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* ── quem recebeu ── */
const NO_PIX = 23;   /* o Banco do Brasil escreve até 24 ou 25 letras do nome no Pix */
const SOBRA = /\b(LTDA|EIRELI|EPP|S A|SA|ME|MEI)$/;
function favorecido(x) {
  const doBanco = liso(x.historico).replace(/\b\d+\b/g, ' ').replace(/ +/g, ' ').trim();
  const ted = /^\d{3} \d{4} \d{8,} /.test(x.detalhe || '');
  let d = String(x.detalhe || '').replace(/^\d\d\/\d\d \d\d:\d\d /, '').replace(/^\d{3} \d{4} (?=\d{8,} )/, '').replace(/^(Pix (Enviado|para)( -)?|Pix) /i, '').replace(/\d{2,3}\.?\d{3}\.?\d{3}(\/?\d{4})?-?\d{2}(?!\d)/g, ' ').replace(/\b\d{8,}\b/g, ' ').replace(/ +/g, ' ').trim();
  if (/^cobran[çc]a referente/i.test(d) || /^tar(ifa)?\b/i.test(x.historico)) return { chave: 'TARIFA DO BANCO', nome: 'Tarifas do banco' };
  const corte = ted || (/^pix/i.test(x.historico) && d.length >= NO_PIX) ? '…' : '';
  let c = liso(d); while (SOBRA.test(c)) c = c.replace(SOBRA, '').trim();
  if (!/[A-Z]{2}/.test(c)) return { chave: doBanco || 'SEM NOME', nome: x.historico || 'Sem nome no extrato' };
  return { chave: c + corte, nome: d };
}
/* o banco corta o nome (na TED, mais ainda), e o outro extrato não: a chave cortada leva "…" no fim, e serve pra quem começa por ela. O nome inteiro só é igual a ele mesmo:
   "JOSE CARLOS" não é o "JOSE CARLOS SOUZA" */
const cortada = (a) => a.endsWith('…'), pe = (a) => (cortada(a) ? a.slice(0, -1) : a);
const mesmo = (a, b) => pe(a) === pe(b) || (cortada(a) && pe(a).length >= MIN_IGUAL && b.startsWith(pe(a))) || (cortada(b) && pe(b).length >= MIN_IGUAL && a.startsWith(pe(b)));

/* o que o Mercado Livre tira do Mercado Pago por conta das vendas: não tem quem recebeu */
const DA_VENDA = /^(d[ée]bito por|dinheiro retido|cancelamento d|libera[çc][ãa]o de dinheiro|reembolso|dinheiro reservado|dinheiro retirado)/i;
function agrupar(contas, daGuia) {
  const quem = [], marketplace = {}, semDono = {}, soma = (o, x) => { const a = o[x.dia.slice(0, 4)] = o[x.dia.slice(0, 4)] || { quantas: 0, valor: 0 }; a.quantas++; a.valor -= x.valor; }, vistos = new Map(), nomes = new Map();
  for (const c of contas) for (const m of c.meses) for (const x of m.linhas) {
    if (x.valor >= 0 || x.t || (daGuia && daGuia.has(x))) continue;
    if (c.conta === 'mercado-pago' && DA_VENDA.test(x.historico)) { soma(marketplace, x); continue; }
    if (x.sem_dono) { soma(semDono, x); continue; }   /* sem o nome não há regra: são pessoas diferentes numa linha só. O PDF daquele mês diz */
    /* o número do lançamento sai do próprio lançamento: o extrato lido de novo, ou num arquivo novo, dá o mesmo. Dois iguais no mesmo dia: o 1º e o 2º */
    const k = c.conta + '|' + c.numero + '|' + marca(x), n = vistos.get(k) || 0; vistos.set(k, n + 1);
    const f = favorecido(x), l = nomes.get(f.chave) || { nome: f.nome, linhas: [] }; if (f.nome.length > l.nome.length) l.nome = f.nome; nomes.set(f.chave, l);
    l.linhas.push({ id: PREFIXO + crypto.createHash('sha256').update(k + '|' + n).digest('hex').slice(0, 24), conta: c.conta, dia: x.dia, valor: -x.valor, historico: x.historico });
  }
  /* o nome inteiro primeiro, e os cortados do mais comprido pro mais curto: o cortado vai junto de quem começa por ele. Se serve pra dois, não se adivinha: fica sozinho */
  const inteiros = [...nomes.keys()].sort((a, b) => cortada(a) - cortada(b) || b.length - a.length || (a < b ? -1 : 1));
  for (const chave of inteiros) {
    const l = nomes.get(chave), iguais = cortada(chave) ? quem.filter((g) => mesmo(g.chave, chave)) : [];
    if (iguais.length === 1) { iguais[0].linhas.push(...l.linhas); if (l.nome.length > iguais[0].nome.length) iguais[0].nome = l.nome; } else quem.push({ chave, nome: l.nome, linhas: l.linhas });
  }
  for (const g of quem) g.linhas.sort((a, b) => a.dia.localeCompare(b.dia));
  return { quem, marketplace, semDono };
}

/* ── a sugestão, pelo nome ── */
const PALPITES = [
  [/\bCONTABIL/, 'honorarios-contabeis'], [/^(TARIFA DO BANCO|TAXA DA CARTEIRA)$/, 'iof-e-tarifas-bancarias'], [/\b(CLARO|VIVO|TIM|TELEFONICA|EMBRATEL)\b/, 'telefone-e-internet'], [/^(BLING|LWSA|TINY|OLIST|REGISTRO BR|NIC BR)\b/, 'licencas-e-assinaturas-saas'],
  [/\b(FLEX|MOTOBOY)\b/, 'motoboy-flex'], [/\b(ENEL|CPFL|ELETROPAULO|EDP|CEMIG|LIGHT)\b/, 'energia-eletrica'], [/\b(SABESP|SANEAMENTO)\b/, 'agua-e-saneamento'], [/\b(ADVOGAD|ADVOCACIA)/, 'honorarios-juridicos'],
  [/\b(TABELIAO|CARTORIO|JUNTA COMERCIAL|GS1)\b/, 'licenciamento-e-alvaras'], [/\b(SEGURADORA|SEGUROS|PORTO S)\b/, 'seguros'], [/\b(ARMAZEN(S|AGEM)|TRANSPORT|LOGISTICA|FRETE)/, 'frete-e-logistica'], [/\b(IMOVEIS|IMOBILIARIA|LOCACAO)\b/, 'aluguel'],
];
const MERCADORIA = /\bCAMBIO\b|\bCAMBI$|\bBANCO DE CAMB|\bCOMISSARIA\b|\bBANK\b.*\bBANCO DE$|\bDESPACHOS? ADUANEIR/;
function sugerir({ chave, nome }, config) {
  const nomes = [pe(chave), liso(nome)], diz = (re) => nomes.some((c) => re.test(c)), serve = (id) => config.categorias.some((k) => k.id === id && k.ativa && TIPOS.includes(k.tipo));
  const s = config.socios.find((k) => k.ativo && liso(k.nome).length >= MIN_IGUAL && mesmo(liso(k.nome), chave)), r = s && config.categorias.find((k) => k.tipo === 'retirada' && k.ativa); if (r) return { vai: 'dre', categoria: r.id, socio: s.id };
  if (diz(MERCADORIA)) return { vai: 'fora', porque: 'mercadoria' };
  const p = PALPITES.find(([re, id]) => diz(re) && serve(id)); return p ? { vai: 'dre', categoria: p[1], socio: null } : null;
}

/* ── as regras ── */
const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'financas-gastos.json');
function ler(arq) {
  let t; try { t = fs.readFileSync(arq, 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, rev: 0, regras: {} } : { ok: false, erro: 'não consegui ler o que já foi dito dos gastos (' + ((e && e.code) || 'erro de disco') + ')' }; }
  let d; try { d = JSON.parse(t); } catch (e) { d = null; }
  const boa = (r) => ehObj(r) && typeof r.nome === 'string' && (r.vai === 'dre' ? typeof r.categoria === 'string' : r.vai === 'fora' && tem(FORA, r.porque)) && (r.mes === 0 || r.mes === -1) && Array.isArray(r.ciente);
  if (!ehObj(d) || d.v !== VERSAO || !Number.isSafeInteger(d.rev) || !ehObj(d.regras) || !Object.values(d.regras).every(boa)) return { ok: false, erro: 'o arquivo do que foi dito dos gastos está estragado' };
  return { ok: true, rev: d.rev, regras: d.regras };
}
/* qual regra é de cada nome: a que tem a chave dele; senão a única que serve, e que não serve pra mais ninguém. Na dúvida, não é de ninguém: o sistema pergunta */
function regrasDe(regras, chaves) {
  const de = new Map(), livres = Object.keys(regras).filter((k) => !chaves.includes(k)), semRegra = chaves.filter((c) => !tem(regras, c)); for (const c of chaves) if (tem(regras, c)) de.set(c, c);
  for (const c of semRegra) { const k = livres.filter((r) => mesmo(r, c)); if (k.length === 1 && semRegra.filter((o) => mesmo(k[0], o)).length === 1) de.set(c, k[0]); }
  return de;
}
const nomeCat = (config, id) => (config.categorias.find((c) => c.id === id) || {}).nome || id;
const mesMais = (m, n) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
/* o que o sistema já conta sozinho, como o DRE confere: pelo regime do mês do lançamento (Codex #2279) */
function jaConta(config, categoria, fornecedor, mes) { const c = config.categorias.find((k) => k.id === categoria), g = regimeDoMes(config, mes); return c && c.tipo === 'despesa' ? JC.conferir({ descricao: c.nome.slice(0, 120), fornecedor }, g.ok && g.regime === 'presumido') : null; }
function dizer(arq, p, config, quem, agora, grupos) {
  const chaves = grupos.map((g) => g.chave), l = ler(arq); if (!l.ok) return { ok: false, status: 500, erro: l.erro + ' — nada foi gravado' };
  const nao = (erro, x) => Object.assign({ ok: false, status: 400, erro }, x); if (!ehObj(p) || !Array.isArray(p.regras || []) || !Array.isArray(p.tirar || [])) return nao('recarregue a tela');
  if (p.rev !== l.rev) return nao('outra pessoa mudou isto enquanto a tela estava aberta: recarregue', { status: 409 });
  const regras = Object.assign({}, l.regras), em = new Date(agora).toISOString();
  const de = regrasDe(l.regras, chaves);
  for (const k of p.tirar || []) { const c = de.get(k); if (!c || !tem(regras, c)) return nao('isso já não estava dito: recarregue a tela', { status: 409 }); delete regras[c]; }
  for (const r of p.regras || []) {
    if (!ehObj(r) || !chaves.includes(r.chave) || typeof r.nome !== 'string') return nao('recarregue a tela');
    const nome = r.nome.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 80) || pe(r.chave), nova = { nome, vai: r.vai, categoria: null, socio: null, mes: r.mes === -1 ? -1 : 0, porque: null, ciente: [], por: String(quem || ''), em };
    if (r.vai === 'fora') { if (typeof r.porque !== 'string' || !tem(FORA, r.porque)) return nao(nome + ': diga por que não é gasto'); nova.porque = r.porque; }
    else if (r.vai === 'dre') {
      const c = config.categorias.find((k) => k.id === r.categoria); if (!c || !TIPOS.includes(c.tipo)) return nao(nome + ': escolha o que é'); if (!c.ativa) return nao(nome + ': a categoria "' + c.nome + '" está desativada');
      if (c.tipo === 'retirada') { const s = config.socios.find((k) => k.id === r.socio && k.ativo); if (!s) return nao(nome + (config.socios.length ? ': escolha o sócio' : ': cadastre os sócios na configuração do DRE primeiro')); nova.socio = s.id; }
      /* o que o sistema já conta sozinho: para aqui até ele confirmar, como no lançamento à mão */
      for (const m of new Set(grupos.find((g) => g.chave === r.chave).linhas.map((x) => mesMais(x.dia.slice(0, 7), nova.mes)).concat(em.slice(0, 7)))) { const j = jaConta(config, c.id, nome, m); if (!j || nova.ciente.includes(j.id)) continue; if (!Array.isArray(r.ciente) || !r.ciente.includes(j.id)) return nao(nome + ': isto contaria duas vezes: ' + j.motivo + '.', { status: 409, duplica: j.id, chave: r.chave }); nova.ciente.push(j.id); }
      nova.categoria = c.id;
    } else return nao(nome + ': diga o que é');
    if (de.has(r.chave)) delete regras[de.get(r.chave)]; regras[r.chave] = nova;
  }
  if (Object.keys(regras).length > MAX_REGRAS) return nao('são regras demais');
  try { gravarAtomico(arq, JSON.stringify({ v: VERSAO, rev: l.rev + 1, regras }), { sincronizar: true }); } catch (e) { return { ok: false, status: 500, erro: 'não gravou (' + ((e && e.code) || 'erro de disco') + ') — nada foi mudado' }; }
  return { ok: true, rev: l.rev + 1, regras };
}

/* ── o que tem que estar no DRE ── */
const DOS_DADOS = ['categoria', 'socio', 'fornecedor', 'descricao', 'centavos', 'mes', 'vencimento', 'status'];
function dadosDe(g, r, x, config) {
  return { categoria: r.categoria, socio: r.socio, fornecedor: r.nome, descricao: nomeCat(config, r.categoria).slice(0, 120), centavos: x.valor, mes: mesMais(x.dia.slice(0, 7), r.mes), vencimento: x.dia, status: 'confirmado', obs: 'Pago em ' + x.dia.split('-').reverse().join('/') + ', pelo extrato do ' + (ORIGENS[x.conta] || 'banco') };
}
/* quem mexeu por último foi gente: o que ela pôs vale */
const daGente = (l) => l.historico.some((h) => h.por !== QUEM && h.acao !== 'anexou' && h.acao !== 'tirou o anexo');
/* o que o DRE não aceitaria sem ele: a categoria ou o sócio que foi desativado, e o que já é contado e ele não confirmou. Volta pra lista dele, em vez de parecer lançado (Codex #2279) */
function precisaDele(r, d, config) {
  const c = config.categorias.find((k) => k.id === r.categoria); if (!c || !c.ativa || (c.tipo === 'retirada' && !config.socios.some((s) => s.id === r.socio && s.ativo))) return true;
  const j = jaConta(config, d.categoria, d.fornecedor, d.mes); return !!j && !r.ciente.includes(j.id);
}
/* fui eu que confirmei, pelo banco, e ninguém mexeu depois */
const euConfirmei = (l) => { const h = l.historico.filter((x) => x.acao !== 'anexou' && x.acao !== 'tirou o anexo').pop(); return l.status === 'confirmado' && !!h && h.por === QUEM && h.acao === 'confirmou'; };
function planejar({ grupos, regras, config, lancamentos }) {
  const criar = [], mudar = [], apagar = [], restaurar = [], confirmar = [], voltar = [], estado = new Map(), meus = new Map(), querem = new Set();
  for (const l of lancamentos) if (String(l.pedido || '').startsWith(PREFIXO)) meus.set(l.pedido, l);
  /* os lançados à mão, cada um só pode ser um pagamento. O que entra (receita, crédito) não é: ter o mesmo nome e valor não prova que se pagou (Codex #2279) */
  const entra = new Set(config.categorias.filter((c) => c.tipo === 'receita' || c.tipo === 'credito').map((c) => c.id));
  const aMao = lancamentos.filter((l) => !l.apagado && !entra.has(l.categoria) && !/^(bco|das|rend)-/.test(l.pedido || '')), gastos = new Set(), de = regrasDe(regras, grupos.map((g) => g.chave)), sobra = [];
  for (const g of grupos) { const r = regras[de.get(g.chave)]; for (const x of g.linhas) {
    const l = meus.get(x.id); if (!r) continue; if (r.vai === 'fora') { estado.set(x.id, 'fora'); continue; }
    querem.add(x.id); const d = dadosDe(g, r, x, config), ciente = (jaConta(config, d.categoria, d.fornecedor, d.mes) || {}).id;
    if (l && l.apagado && l.apagado.por !== QUEM) { estado.set(x.id, 'apagado'); continue; }
    if (l && !l.apagado && daGente(l)) { estado.set(x.id, 'mexido'); continue; }
    if (l && !l.apagado) { const mudou = DOS_DADOS.some((k) => d[k] !== l[k]), pede = mudou && precisaDele(r, d, config); if (mudou && !pede) mudar.push({ l, d, ciente }); estado.set(x.id, pede ? 'pergunta' : 'lancado'); continue; }
    sobra.push({ g, r, x, l, d, ciente });
  } }
  /* primeiro o do mesmo mês, depois o do mês do lado. O previsto é só o do mês dele, ou o que vencia no mês em que o banco pagou: o do mês que vem não se paga antes */
  const doMes = (k, y) => k.mes === y.d.mes || (!!k.vencimento && k.vencimento.slice(0, 7) === y.x.dia.slice(0, 7)), doLado = (k, y) => k.status === 'confirmado' && [-1, 1].some((n) => mesMais(y.d.mes, n) === k.mes);
  for (const serve of [doMes, doLado]) for (const y of sobra) {
    if (y.par) continue; const par = aMao.find((k) => !gastos.has(k) && k.centavos === y.x.valor && serve(k, y) && (k.categoria === y.r.categoria || mesmo(liso(k.fornecedor), y.g.chave) || mesmo(liso(k.descricao), y.g.chave))); if (!par) continue;
    /* estava previsto, e o banco mostra que foi pago. Se alguém já desmarcou, vale o que a pessoa disse */
    y.par = par; gastos.add(par); estado.set(y.x.id, 'a-mao'); if (par.status === 'previsto' && !par.historico.some((h) => h.por !== QUEM && h.antes && h.antes.status === 'confirmado')) confirmar.push({ l: par });
  }
  for (const y of sobra) { if (y.par) continue; if (precisaDele(y.r, y.d, config)) { estado.set(y.x.id, 'pergunta'); continue; } if (y.l) restaurar.push({ id: y.x.id, l: y.l, d: y.d, ciente: y.ciente }); else criar.push({ id: y.x.id, d: y.d, ciente: y.ciente }); estado.set(y.x.id, 'espera'); }
  /* o que o sistema lançou e não devia mais estar: a regra saiu, virou "fora", ou o extrato mostrou que era transferência */
  for (const [id, l] of meus) if (!querem.has(id) && !l.apagado && !daGente(l)) apagar.push({ l });
  /* o previsto que eu confirmei e que nenhum pagamento prova mais (o extrato era de outra empresa, ou a regra saiu) volta a ser previsto (Codex #2279) */
  for (const l of aMao) if (!gastos.has(l) && euConfirmei(l)) voltar.push({ l });
  return { criar, mudar, apagar, restaurar, confirmar, voltar, estado, usados: new Set([...gastos].map((l) => l.id)) };
}
module.exports = { QUEM, PREFIXO, FORA, TIPOS, favorecido, mesmo, agrupar, sugerir, arquivo, ler, dizer, regrasDe, planejar, daGente, euConfirmei, DOS_DADOS, mesMais };
