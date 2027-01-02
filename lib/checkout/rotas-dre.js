'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O DRE DA EMPRESA — as rotas (23/12/2026, docs/NORTE-DRE.md). SÓ ADMIN: a sessão de um admin da empresa (o dono, 23/12: "Todo admin
   da empresa") ou a ADMIN_KEY. Quem não é não fica sabendo que existe: a tela leva pro painel e os dados respondem 404 "not found".
   A empresa sem DRE (`dre: false` na ficha; desde 28/12 nenhuma, lib/checkout/config-empresa) responde o mesmo 404 pra todo mundo.
   As páginas estão nas públicas do portão só pra a sessão que caiu voltar pro painel (como o /dashboard): quem barra é esta peça.

     GET  <prefixo>/dre                a tela do DRE: o mês em cascata e os 12 meses (D7 — lib/checkout/painel/dre)
     GET  <prefixo>/dre-configuracao   a tela da 1ª configuração (lib/checkout/painel/dre-configuracao)
     GET  <prefixo>/dre-config-ler     { ok, configurado, revisao, config, mudou_em, mudou_por, pendencias } | 500 (o arquivo que não lê)
     POST <prefixo>/dre-config-salvar  { revisao, config } → o mesmo do ler | 400 | 409 (outro salvou no meio) | 500
     GET  <prefixo>/dre-tributos-ler?ano=AAAA   (P2; sem ano: o de agora, ou o 1º do Presumido) { ok, revisao, ano, anos, periodos, cadastro, mudancas } | 400 | 500
     POST <prefixo>/dre-tributos-gravar  { revisao, acao, tributo, de, campos?, liga?, motivo, previa? } (lib/dre-tributos › gravar) → { ok, mudanca, seguintes, lei } | 400 | 409 | 500
     POST <prefixo>/dre-apurados-gravar  (P4) { revisao, tributo, competencia, debito, recolher?, obs? } (lib/dre-apurados › gravar) → { ok, revisao } | 400 | 409 | 500; a leitura vem no dre-mes-ler
     GET  <prefixo>/dre-ie-ler   { ok, revisao, todas, ufs, historico }: os estados em que a empresa tem inscrição estadual (lib/dre-ie)
     POST <prefixo>/dre-ie-gravar  { revisao, ufs, tem, dia, numero? } → o mesmo do ler | 400 | 409 | 500
     GET  <prefixo>/dre-uf-ler   { ok, revisao, dia, ufs, mudancas }: a alíquota de ICMS e o FCP de cada estado, valendo hoje (lib/dre-uf)
     POST <prefixo>/dre-uf-gravar  { revisao, uf, de, interna, fcp, motivo } | { …, padrao: true } → o mesmo do ler, com `lei` | 400 | 409 | 500
     GET  <prefixo>/dre-venda   a tela do imposto de uma venda por estado (P6b) · /dre-venda-ler?preco=<centavos>&importado=1|0[&ipi=6.5]
          → { ok, ano, preco, sem_ipi, periodos: [{ de, ate }], ufs } (lib/dre-venda-imposto; simulação) | 400 | 500
     GET  <prefixo>/dre-simulador-ler   (P8, na mesma tela) as vendas dos últimos 90 dias com o imposto de cada período do ano (lib/dre-simulador) → { ok, ano, periodos: [], … } | 500 | 502
     GET  <prefixo>/dre-exportar?mes=AAAA-MM[&anexos=0]   (D8) o .zip do mês pra contabilidade: a planilha, o PDF e os anexos (lib/dre-exportar) | 400 | 413 (anexos demais) | 500
     POST <prefixo>/dre-fechar   { mes, visto: a `versao` que veio no /dre-mes-ler } · /dre-reabrir { mes, n, motivo }   (D8b, lib/dre-fechamento) → { ok } | 400 | 409 | 500. O mês fechado volta do /dre-mes-ler como foi
          fechado, com `fechado`: { n, em, por, mudou: [{ nome, era, agora }] | null }; o que mudou nele entra no 1º mês aberto depois dele, em `ajustes`: [{ mes, valor }]; lançar ou informar apurado nele é 409
     GET  <prefixo>/dre-lembretes-ler   { ok, hoje, itens } (D10, lib/dre-lembretes) | 500
     GET  <prefixo>/dre-lancamentos    a tela das despesas, receitas e saques (D2 — lib/checkout/painel/dre-lancamentos)
     GET  <prefixo>/dre-lancamentos-ler?mes=AAAA-MM   (sem mês: o de agora) { ok, mes, lancamentos, apagados, totais, categorias, socios } | 400 | 500
     POST <prefixo>/dre-lancamentos-gravar            { acao, … } (lib/dre-lancamentos › agir) → { ok, lancamento } | 400 | 404 | 409 | 500
     POST <prefixo>/dre-anexo-enviar   (D3) o corpo é o ARQUIVO cru, até 10 MB; no header x-dre-anexo, em JSON com encodeURIComponent:
                                       { id, rev, tipo, nome } → { ok, lancamento } | 400 | 409 | 413 | 415 (não é PDF nem imagem) | 500
     GET  <prefixo>/dre-anexo?id=L1&anexo=A1   o arquivo | 404 | 500
     POST <prefixo>/dre-das-enviar   (D5) o PDF da guia do Simples, que se lança sozinha: lib/checkout/rotas-dre-das
     GET  <prefixo>/dre-notas, /dre-notas-ler, POST /dre-notas-enviar   (P5a) os XMLs das notas: lib/checkout/rotas-dre-notas
     GET  <prefixo>/financas, /financas-ler, /financas-arquivo, /financas-baixar, /financas-consulta, POST /financas-enviar, /financas-mudar, /financas-foto   o Financeiro: lib/checkout/rotas-financas
     GET  <prefixo>/financas-falta?ano=AAAA   (F7a) o que falta no mês, pelas vendas de cada canal: lib/checkout/rotas-financas-conferente
     GET  <prefixo>/dre-mes-ler?mes=AAAA-MM   (D4; sem mês: o de agora) a cascata do mês, da receita à margem (lib/dre-mes) e, em `resultado` (D6), ao lucro líquido (lib/dre-resultado) | 400
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const DC = require('../dre-config');
const DT = require('../dre-tributos');
const AP = require('../dre-apurados');
const CI = require('../dre-conta-imposto');
const IE = require('../dre-ie');
const UF = require('../dre-uf');
const NR = require('../dre-notas-regra');
const VI = require('../dre-venda-imposto');
const DL = require('../dre-lancamentos');
const DA = require('../dre-anexos');
const DM = require('../dre-mes');
const SI = require('../dre-simulador');
const DR = require('../dre-resultado');
const DX = require('../dre-exportar');
const FE = require('../dre-fechamento');
const { lembretes } = require('../dre-lembretes');
const CS = require('../financas-carteira-shopee');
const RD = require('../financas-rendimentos');
const { recusaCsrf } = require('../http/acao-segura');

/* o mês de agora em São Paulo ('AAAA-MM') */
const diaDe = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const mesDe = (ms) => diaDe(ms).slice(0, 7);

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'lerChaveAdmin', 'marca', 'souAdmin', 'CACHE_DIR']) if (!o || !o[n]) throw new Error('rotas-dre: falta ' + n);
  if (typeof o.ligado !== 'boolean') throw new Error('rotas-dre: falta ligado');
  const { prefixo, json, readBody, validarSessao, lerChaveAdmin, marca, souAdmin, CACHE_DIR, ligado } = o;
  const agora = o.agora || (() => Date.now());
  const chamar = o.chamar || require('../http/chamar-por-dentro').chamar;
  const [LER, SALVAR, L_LER, L_GRAVAR, A_ENVIAR, A_BAIXAR, M_LER, T_LER, T_GRAVAR, AP_GRAVAR] = ['/dre-config-ler', '/dre-config-salvar', '/dre-lancamentos-ler', '/dre-lancamentos-gravar', '/dre-anexo-enviar', '/dre-anexo', '/dre-mes-ler', '/dre-tributos-ler', '/dre-tributos-gravar', '/dre-apurados-gravar'].map((r) => prefixo + r);
  const EXPORTAR = prefixo + '/dre-exportar', FECHAR = prefixo + '/dre-fechar', REABRIR = prefixo + '/dre-reabrir', LEMBRETES = prefixo + '/dre-lembretes-ler';
  const IE_LER = prefixo + '/dre-ie-ler', IE_GRAVAR = prefixo + '/dre-ie-gravar', comIE = (e) => ({ ok: true, revisao: e.revisao, todas: IE.UFS, ufs: e.ufs, historico: e.historico });
  const UF_LER = prefixo + '/dre-uf-ler', UF_GRAVAR = prefixo + '/dre-uf-gravar', comUF = (e) => { const dia = diaDe(agora()); return { ok: true, revisao: e.revisao, dia, ufs: UF.lista(e, dia), mudancas: e.mudancas }; };
  const VENDA = prefixo + '/dre-venda-ler', SIMULADOR = prefixo + '/dre-simulador-ler';
  const TELAS = new Map(['/dre', '/dre-configuracao', '/dre-lancamentos', '/dre-notas', '/dre-venda', '/financas'].map((r) => [prefixo + r, './painel' + r]));
  function quemE(req, urlObj) {
    const sess = validarSessao(req.headers && req.headers.cookie);
    const nome = String((sess && sess.nome) || sess || '');
    if (nome && souAdmin(nome) === true) return nome;
    const k = lerChaveAdmin(req, urlObj);
    return process.env.ADMIN_KEY && k === process.env.ADMIN_KEY ? 'admin-key' : null;
  }
  /* a configuração como os lançamentos a veem: com as guias e os créditos do Lucro Presumido, só nos meses e nos impostos em que valem */
  const modoDe = (config, t) => { const meses = new Map(); return (id, m) => { if (!meses.has(m)) meses.set(m, DT.doMes(config, t.estado, m)); return meses.get(m)[id].modo; }; };
  const paraLancar = (config) => {
    const t = DT.ler(DT.arquivo(CACHE_DIR));
    return CI.comFiscais(config, (id, m) => {
      const g = DC.regimeDoMes(config, m), quando = m.slice(5) + '/' + m.slice(0, 4);
      if (!g.ok || g.regime !== 'presumido') return 'em ' + quando + ' o regime não é o Lucro Presumido: esta categoria é só dele';
      if (!t.ok) return t.erro;
      const modo = modoDe(config, t)(id, m);
      return modo === 'fora' ? 'esse imposto não se aplica em ' + quando : modo === 'teste' ? 'em ' + quando + ' esse imposto é só teste: não há o que pagar nem crédito' : null;
    });
  };
  /* o ano de agora, ou o 1º do Presumido, se ele ainda vai começar */
  const doPresumido = (config, estado) => { const um = config.regimes.find((x) => x.regime === 'presumido'), ano = Math.max(+mesDe(agora()).slice(0, 4), um ? +um.de.slice(0, 4) : 0); return { ano, periodos: um ? DT.doAno(config, estado, ano).periodos : [] }; };
  /* o que falta neste mês e no seguinte: o da configuração e o dos tributos que já vêm prontos */
  const comPendencias = (r) => {
    const mes = mesDe(agora()), seguinte = mes.slice(5) === '12' ? (+mes.slice(0, 4) + 1) + '-01' : mes.slice(0, 5) + String(+mes.slice(5) + 1).padStart(2, '0'), t = DT.ler(DT.arquivo(CACHE_DIR));
    const dosTributos = t.ok ? [mes, seguinte].flatMap((m) => DT.pendencias(r.config, t.estado, m)) : [t.erro];
    return Object.assign({}, r, { pendencias: DC.pendencias(r.config, mes, (nome) => !!DT.jaVemPronto(nome)).concat(dosTributos) });
  };
  /* (01/01/2027) a regra do mês pras notas de venda (lib/dre-notas-regra): null = sem regime configurado. `marca` muda junto com a configuração */
  const regraDe = (m) => {
    const c = DC.ler(DC.arquivo(CACHE_DIR)); if (!c.ok) return { erro: c.erro };
    const g = DC.regimeDoMes(c.config, m); if (!g.ok) return null; if (g.regime !== 'presumido') return { regime: g.regime, marca: g.regime };
    const t = DT.ler(DT.arquivo(CACHE_DIR)), e = UF.ler(UF.arquivo(CACHE_DIR)); if (!t.ok || !e.ok) return { erro: t.ok ? e.erro : t.erro };
    const tributos = DT.doMes(c.config, t.estado, m); return { regime: g.regime, tributos, estado: (uf, dia) => UF.em(e.estado, uf, dia), marca: JSON.stringify(tributos) + e.estado.revisao };
  };
  /* (P5a) as notas: a peça dela, depois da guarda daqui */
  const notas = require('./rotas-dre-notas').criar({ prefixo, json, CACHE_DIR, cnpjDaEmpresa: o.cnpjDaEmpresa || (() => null), mesDeAgora: () => mesDe(agora()),
    empresa: ligado ? o.empresa || null : null, agora, readBody, atendeML: o.atendeML,
    /* sozinho, só onde o DRE usa as notas: a empresa que tem (ou vai ter) mês no Lucro Presumido */
    mlSozinho: () => { const c = DC.ler(DC.arquivo(CACHE_DIR)); return c.ok && c.config.regimes.some((x) => x.regime === 'presumido'); },
    regraDe,
    /* (02/01/2027) as que o Bling emite, de todos os canais: do mês em que o Lucro Presumido começa em diante (null: a empresa não tem) */
    blingGet: o.blingGet || null, blingDesde: () => { const c = DC.ler(DC.arquivo(CACHE_DIR)), g = c.ok ? c.config.regimes.find((x) => x.regime === 'presumido') : null; return g ? g.de + '-01' : null; },
    /* as regras do mês e o que a contabilidade apurou, pra comparar com as notas: null fora do Lucro Presumido */
    apuracaoDe: (m) => {
      const c = DC.ler(DC.arquivo(CACHE_DIR)); if (!c.ok) return { erro: c.erro };
      const g = DC.regimeDoMes(c.config, m); if (!g.ok || g.regime !== 'presumido') return null;
      const t = DT.ler(DT.arquivo(CACHE_DIR)), a = AP.ler(AP.arquivo(CACHE_DIR));
      return !t.ok || !a.ok ? { erro: t.ok ? a.erro : t.erro } : { tributos: DT.doMes(c.config, t.estado, m), apurados: AP.de(a.estado, m) };
    } });
  /* (25/12) o Financeiro: o arquivo de extratos, guias e documentos da empresa (docs/NORTE-FINANCAS.md), depois da guarda daqui */
  const financas = require('./rotas-financas').criar({ prefixo, json, readBody, CACHE_DIR, agora, empresa: ligado ? o.empresa || null : null, mesDeAgora: () => mesDe(agora()), aoMudar: () => das.marcar(),
    /* (27/12) quem é esta empresa, pra as outras reconhecerem o arquivo dela (a sem DRE também: o arquivo dela pode cair aqui) */
    casa: o.id ? { id: o.id, nome: (marca && marca.NOME) || o.id, cnpj: o.cnpjDaEmpresa || (() => null), razao: o.razaoDaEmpresa || (() => null) } : null });
  /* (D8b) mês fechado: quem lança ou informa nele ouve que está fechado, em vez de gravar um número que a tela não vai mostrar. → null | { status, erro } */
  const trancado = (meses) => {
    for (const m of new Set(meses)) { const f = FE.ler(CACHE_DIR, m); if (!f.ok) return { status: 500, erro: f.erro + ' — nada foi gravado' }; if (f.versao) return { status: 409, erro: m.slice(5) + '/' + m.slice(0, 4) + ' está fechado: reabra o mês no DRE, ou lance no mês de agora' }; }
    return null;
  };
  const das = require('./rotas-dre-das').criar({ prefixo, json, CACHE_DIR, cnpjDaEmpresa: o.cnpjDaEmpresa || (() => null), paraLancar, trancado, agora, movimento: financas.movimento, casar: financas.casar, ligado, agendar: o.agendar, depois: () => gastos.lancar() });
  /* (28/12, F5) o que é cada gasto do extrato: dito uma vez, vai sozinho pro DRE */
  /* (30/12, F7a) o que falta no mês, pelas vendas de cada canal */
  const falta = require('./rotas-financas-conferente').criar({ prefixo, json, CACHE_DIR, agora, chamar, cteDoMes: notas.cteDoMes });
  const gastos = require('./rotas-dre-gastos').criar({ prefixo, json, readBody, CACHE_DIR, trancado, agora, ver: das.ver });
  /* os meses em que o pedido mexe: o do lançamento e o de destino. Anexo não muda número; a guia do Presumido também não (só dá baixa, e quase sempre é paga
     depois que o mês fechou) */
  const ehGuia = FE.ehGuia;
  const mesesDoPedido = (b) => {
    if (!b || typeof b !== 'object' || b.acao === 'desanexar') return [];
    const id = String(b.id || ''), i = id.indexOf('@'), l = DL.ler(DL.arquivo(CACHE_DIR)), x = l.ok && i < 0 ? l.dados.lancamentos.find((k) => k.id === id) : null;
    const novo = (b.acao === 'criar' || b.acao === 'mudar') && b.dados && typeof b.dados === 'object' ? b.dados : null;
    return [i > 0 ? id.slice(i + 1) : x && !ehGuia(x) && x.mes, novo && !ehGuia(novo) && novo.mes].filter((m) => typeof m === 'string');
  };
  /* o mês como se mostra: o fechado é a foto, com o que mudou desde então */
  async function mostrarMes(c, mes) {
    const f = FE.ler(CACHE_DIR, mes); if (!f.ok) return { ok: false, status: 500, erro: f.erro };
    if (!f.versao) {
      const { d, c: usada } = await abertoComMarca(c, mes); if (!d.ok || !d.resultado) return d;
      const l = DL.doMes(DL.arquivo(CACHE_DIR), paraLancar(usada.config), mes);
      return l.ok ? Object.assign({}, d, { versao: FE.conferencia(d, l.lancamentos) }) : d;   /* (é ela que volta no /dre-fechar) */
    }
    const hoje = await deHoje(c, mes, true);
    /* o que se pagou de cada imposto é o de hoje: a guia não é resultado */
    const v = f.versao, g = DL.fiscais(DL.arquivo(CACHE_DIR));
    const comML = !!(v.d.presumido && v.d.presumido.venda && v.d.presumido.venda.itens.some((x) => x.id === 'difal' && x.apurado));
    const pago = v.d.presumido && v.d.presumido.conta ? { presumido: Object.assign({}, v.d.presumido, { conta: FE.comPagos(v.d.presumido.conta, g.ok ? CI.pagos(mes, g.lancamentos) : null, comML ? (hoje.ok ? hoje.difal_ml : null) : undefined) }) } : {};
    const l = DL.doMes(DL.arquivo(CACHE_DIR), paraLancar(c.config), mes), lancado = Object.assign({}, v.lancado, { lancamentos: FE.comAnexos(v.lancado.lancamentos, l.ok ? l.lancamentos : []) });   /* (o detalhe da despesa na tela é o do fechamento, não o de hoje) */
    return Object.assign({}, v.d, pago, { fechado: { n: v.n, em: v.em, por: v.por, mudou: FE.mudou(v.d, hoje), lancado } });
  }
  /* o mês fechado, com os números de hoje: quem ajusta o mês aberto precisa dele, e os 12 meses pedem todos juntos. Vale 2 min pros
     ajustes (quem abre o próprio mês fechado lê na hora), e qualquer gravação esquece tudo */
  const _hoje = new Map();
  function deHoje(c, mes, agoraMesmo) {
    const arq = arquivosDaConta(), g = _hoje.get(mes); if (!agoraMesmo && g && g.arq === arq && agora() - g.em < 120000) return g.p;
    const p = lerMes(c, mes); _hoje.set(mes, { em: agora(), arq, p }); const tira = () => { if ((_hoje.get(mes) || {}).p === p) _hoje.delete(mes); };
    p.then((r) => { if (!r.ok || !r.resultado || r.resultado.confirmado.lucro_liquido === null) tira(); }, tira);   /* (a fonte que caiu não fica 2 min caída) */
    return p;
  }
  /* o mês aberto, com o que mudou nos fechados antes dele (lib/dre-fechamento › origens) */
  /* a configuração, os tributos, o apurado e os lançamentos: a gravação troca o arquivo inteiro, então ele muda de identidade a cada uma */
  const arquivosDaConta = () => [DC, DT, AP, DL, RD].map((x) => { try { const s = fs.statSync(x.arquivo(CACHE_DIR)); return s.ino + ':' + s.mtimeMs + ':' + s.size; } catch (e) { return (e && e.code) || 'erro'; } }).join('|');
  const marcaDe = (mes) => JSON.stringify([FE.origens(CACHE_DIR, mes), arquivosDaConta()]);
  /* `marca`: como estavam os outros fechamentos (Codex #1754) e os arquivos da conta quando ela foi feita. Alguém fechou, reabriu, lançou ou informou o apurado no meio da
     leitura (ela espera as fontes): refaz, com a configuração de agora — senão o mês fecharia com o imposto de antes (auditoria 25/12, item 03). `c`: a que foi usada */
  async function abertoComMarca(c, mes) {
    for (let i = 0; i < 4; i++) {
      if (i) { const n = DC.ler(DC.arquivo(CACHE_DIR)); if (!n.ok) return { d: { ok: false, status: 500, erro: n.erro }, marca: null, c }; c = n; }
      const marca = marcaDe(mes), d = await umaLeitura(c, mes, JSON.parse(marca)[0]); if (marcaDe(mes) === marca) return { d, marca, c }; _hoje.clear();
    }
    return { d: { ok: false, status: 409, erro: 'os números deste mês estão mudando agora — tente de novo' }, marca: null, c };
  }
  async function umaLeitura(c, mes, o2) {
    const d = await lerMes(c, mes); if (!d.ok || !d.resultado) return d;
    if (!o2.ok) return { ok: false, status: 500, erro: o2.erro };
    const l = [];
    for (const x of o2.meses) { if (x.era === null) { l.push({ mes: x.mes, valor: -x.levado }); continue; } const h = await deHoje(c, x.mes), v = h.ok && h.resultado ? h.resultado.confirmado.lucro_liquido : null; l.push({ mes: x.mes, valor: v === null ? null : v - x.era - x.levado }); }
    const r = FE.comAjustes(d, l), falta = l.filter((a) => a.valor === null).map((a) => a.mes.slice(5) + '/' + a.mes.slice(0, 4));
    return falta.length ? Object.assign({}, r, { avisos: r.avisos.concat('Não consegui reler ' + falta.join(', ') + ', que já está fechado: sem saber se algo mudou lá, o lucro líquido deste mês fica sem dado.') }) : r;
  }
  /* o mês do DRE, da receita ao lucro (a tela e a exportação leem por aqui) */
  const daAplicacao = (config) => { const l = DL.ler(DL.arquivo(CACHE_DIR)); return RD.base(RD.lerGuardado(RD.arquivo(CACHE_DIR)), l.ok ? l.dados.lancamentos : null, config); };
  function lerMes(c, mes) {
    const t = DT.ler(DT.arquivo(CACHE_DIR)), ap = AP.ler(AP.arquivo(CACHE_DIR));
    return DM.ler({ prefixo, regimeDe: (m) => DC.regimeDoMes(c.config, m), tributosDe: (m, visto) => (t.ok ? DT.doMes(c.config, t.estado, m, visto) : null), apuradosDe: (m) => (ap.ok ? { revisao: ap.estado.revisao, mes: AP.de(ap.estado, m), trimestre: AP.de(ap.estado, AP.competenciaDe('irpj', m)) } : null), guiasDe: (m) => DL.guiasDoMes(DL.arquivo(CACHE_DIR), CI.comFiscais(c.config), m),
      contaDe: (m, x) => { const f = DL.fiscais(DL.arquivo(CACHE_DIR)); return f.ok ? CI.conta(Object.assign({ mes: m, desde: CI.desdeQuando(c.config.regimes, m), modoDe: modoDe(c.config, t), apuradosDe: (k) => AP.de(ap.estado, k), lancamentos: f.lancamentos }, x)) : null; },
      fecharCom: (m, margem, receita, sobreLucro) => { const cf = paraLancar(c.config), l = DL.doMes(DL.arquivo(CACHE_DIR), cf, m); return l.ok ? { ok: true, resultado: DR.fechar({ margem, receita, lancado: l, config: cf, sobreLucro }) } : { ok: false, erro: l.erro }; }, semShopee: o.semShopee === true, aplicacao: daAplicacao(c.config), mes, hoje: diaDe(agora()), chamar });
  }
  return async function rotasDre(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    const tela = TELAS.get(p) || null;
    if (!tela && !financas.TODAS.includes(p) && ![LER, SALVAR, L_LER, L_GRAVAR, A_ENVIAR, A_BAIXAR, M_LER, T_LER, T_GRAVAR, AP_GRAVAR, EXPORTAR, FECHAR, REABRIR, LEMBRETES, IE_LER, IE_GRAVAR, UF_LER, UF_GRAVAR, VENDA, SIMULADOR, das.ENVIAR, gastos.LER, gastos.DIZER, falta.LER, notas.LER, notas.ENVIAR, notas.PUXAR].includes(p)) return false;
    if (method === 'POST') _hoje.clear();
    const quem = ligado ? quemE(req, urlObj) : null;
    if (!quem) {
      if (tela && method === 'GET') { res.writeHead(302, { Location: prefixo + '/painel', 'Cache-Control': 'no-store' }); res.end(); return true; }
      json(res, 404, { error: 'not found' });
      return true;
    }
    if (tela && method === 'GET') {
      let pagina;
      try { pagina = require('./barra-dos-sistemas').comBarra(require(tela).renderizar(marca)); }   /* (25/12) a barra que leva pros outros sistemas */
      catch (e) { json(res, 500, { ok: false, erro: 'tela do DRE: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(pagina);
      return true;
    }
    if (p === das.ENVIAR) return das(req, res, method, quem);
    if (p === falta.LER) { if (method !== 'GET') { json(res, 405, { ok: false, erro: 'só leitura' }); return true; } return falta(req, res, urlObj, method); }
    if (p === gastos.LER || p === gastos.DIZER) return gastos(req, res, urlObj, method, quem);
    if (p === notas.LER || p === notas.ENVIAR || p === notas.PUXAR) return notas(req, res, urlObj, method, quem);
    if (financas.TODAS.includes(p)) return financas(req, res, urlObj, method, quem);
    if (p === LER && method === 'GET') {
      const r = DC.ler(DC.arquivo(CACHE_DIR));
      json(res, r.ok ? 200 : 500, r.ok ? comPendencias(r) : r);
      return true;
    }
    if (p === SALVAR && method === 'POST') {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      /* o tributo que já vem pronto não se cadastra de novo (o REGISTRO que já estava à mão fica; outro com o mesmo
         nome, ou um apelido dele, não entra: a conta só leria um dos dois — Codex #1642) */
      const antes = DC.ler(DC.arquivo(CACHE_DIR)), jaTinha = new Map(antes.ok ? antes.config.tributos.map((t) => [t.id, DT.jaVemPronto(t.nome)]) : []);
      const novos = body && body.config && Array.isArray(body.config.tributos) ? body.config.tributos : [];
      const repete = novos.map((t) => { const n = t && typeof t.nome === 'string' ? DT.jaVemPronto(t.nome) : null; return n && !(t.id && jaTinha.get(t.id) === n) ? n : null; }).find(Boolean);
      if (repete) { json(res, 400, { ok: false, erro: repete + ' já vem pronto — mude pelo ✏️ dele, em "Tributos do Lucro Presumido"' }); return true; }
      const r = DC.salvar(DC.arquivo(CACHE_DIR), body, quem, agora());
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      console.log('[DRE] ' + prefixo + ': ' + quem + ' salvou a configuração (revisão ' + r.revisao + ')');
      json(res, 200, comPendencias(r));
      return true;
    }
    if (p === T_LER && method === 'GET') {
      const c = DC.ler(DC.arquivo(CACHE_DIR)), t = DT.ler(DT.arquivo(CACHE_DIR));
      if (!c.ok || !t.ok) { json(res, 500, c.ok ? t : c); return true; }
      const pedido = urlObj.searchParams && urlObj.searchParams.get('ano'), hoje = +mesDe(agora()).slice(0, 4);
      if (pedido != null && !/^20[2-9]\d$/.test(pedido)) { json(res, 400, { ok: false, erro: 'ano inválido' }); return true; }
      const um = c.config.regimes.find((x) => x.regime === 'presumido'), primeiro = um ? +um.de.slice(0, 4) : null;
      const anos = []; if (um) for (let a = primeiro; a <= Math.max(hoje, primeiro) + 1; a++) anos.push(a);
      const ano = pedido != null ? +pedido : Math.max(hoje, primeiro || hoje);
      json(res, 200, Object.assign({ ok: true, revisao: t.estado.revisao, anos, cadastro: DT.cadastro(), mudancas: t.estado.mudancas }, DT.doAno(c.config, t.estado, ano)));
      return true;
    }
    if (p === T_GRAVAR && method === 'POST') {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const c = DC.ler(DC.arquivo(CACHE_DIR));
      if (!c.ok) { json(res, 500, c); return true; }
      const r = DT.gravar(DT.arquivo(CACHE_DIR), c.config, body, quem, agora());
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      if (!r.previa) console.log('[DRE] ' + prefixo + ': ' + quem + ' — ' + body.acao + ' o tributo ' + r.mudanca.tributo + ' a partir de ' + r.mudanca.de);   /* (sem o percentual) */
      json(res, 200, { ok: true, mudanca: r.mudanca, seguintes: r.seguintes, lei: r.lei });
      return true;
    }
    if (p === VENDA && method === 'GET') {
      const q = urlObj.searchParams || new URLSearchParams(), preco = q.get('preco') || '', imp = q.get('importado'), ipi = q.get('ipi');
      if (!/^[1-9]\d{0,9}$/.test(preco) || !['0', '1'].includes(imp) || (ipi !== null && !/^\d{1,2}(\.\d{1,2})?$/.test(ipi))) { json(res, 400, { ok: false, erro: 'preço, origem ou IPI inválido' }); return true; }
      const c = DC.ler(DC.arquivo(CACHE_DIR)), t = DT.ler(DT.arquivo(CACHE_DIR)), u = UF.ler(UF.arquivo(CACHE_DIR)), ruim = [c, t, u].find((x) => !x.ok);
      if (ruim) { json(res, 500, ruim); return true; }
      const { ano, periodos } = doPresumido(c.config, t.estado);
      const ufs = periodos.length ? VI.comparar({ preco: +preco, importado: imp === '1', ipi: ipi === null ? 0 : +ipi, periodos, estados: (uf, dia) => UF.em(u.estado, uf, dia) }) : [];
      json(res, 200, { ok: true, ano, preco: +preco, sem_ipi: ipi === null && periodos.some((x) => x.tributos.ipi.modo === 'apuracao'), periodos: periodos.map((x) => ({ de: x.de, ate: x.ate })), ufs });
      return true;
    }
    if (p === SIMULADOR && method === 'GET') {
      const c = DC.ler(DC.arquivo(CACHE_DIR)), t = DT.ler(DT.arquivo(CACHE_DIR)), ruim = [c, t].find((x) => !x.ok);
      if (ruim) { json(res, 500, ruim); return true; }
      const { ano, periodos } = doPresumido(c.config, t.estado); if (!periodos.length) { json(res, 200, { ok: true, ano, periodos: [] }); return true; }
      let r; try { r = await chamar('GET', prefixo + SI.pedido(diaDe(agora()), periodos), null, 120000); } catch (e) { r = { status: 0, corpo: { erro: String((e && e.message) || e) } }; }
      const s = r.status === 200 && r.corpo && r.corpo.ok ? SI.montar({ corpo: r.corpo, periodos }) : { ok: false, erro: 'não li as vendas: ' + ((r.corpo && (r.corpo.erro || r.corpo.error)) || 'o serviço não respondeu') };
      json(res, s.ok ? 200 : 502, s.ok ? Object.assign({ ano }, s) : s);
      return true;
    }
    if (p === UF_LER && method === 'GET') { const r = UF.ler(UF.arquivo(CACHE_DIR)); json(res, r.ok ? 200 : 500, r.ok ? comUF(r.estado) : r); return true; }
    if (p === UF_GRAVAR && method === 'POST') {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const r = UF.gravar(UF.arquivo(CACHE_DIR), body, quem, agora());
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      const m = r.estado.mudancas[r.estado.mudancas.length - 1];
      console.log('[DRE] ' + prefixo + ': ' + quem + ' — ICMS de ' + m.uf + ' a partir de ' + m.de + ': ' + (m.padrao ? 'voltou ao padrão' : m.interna + '% e FCP ' + m.fcp + '%'));
      json(res, 200, Object.assign(comUF(r.estado), { lei: r.lei }));
      return true;
    }
    if (p === IE_LER && method === 'GET') { const r = IE.ler(IE.arquivo(CACHE_DIR)); json(res, r.ok ? 200 : 500, r.ok ? comIE(r.estado) : r); return true; }
    if (p === IE_GRAVAR && method === 'POST') {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const r = IE.gravar(IE.arquivo(CACHE_DIR), body, quem, agora());
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      const h = r.estado.historico[r.estado.historico.length - 1];
      console.log('[DRE] ' + prefixo + ': ' + quem + ' — inscrição estadual: ' + (h.tem ? 'tem' : 'não tem') + ' em ' + h.ufs.join(', ') + ' a partir de ' + h.dia);
      json(res, 200, comIE(r.estado));
      return true;
    }
    if (p === AP_GRAVAR && method === 'POST') {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const c = DC.ler(DC.arquivo(CACHE_DIR)), t = DT.ler(DT.arquivo(CACHE_DIR));
      if (!c.ok) { json(res, 500, c); return true; }
      /* o IRPJ e a CSLL do trimestre caem no 3º mês dele */
      const k = /^(20\d\d)-T([1-4])$/.exec(String((body && body.competencia) || '')), tr = trancado([k ? k[1] + '-' + String(k[2] * 3).padStart(2, '0') : String((body && body.competencia) || '')]); if (tr) { json(res, tr.status, { ok: false, erro: tr.erro }); return true; }
      const r = AP.gravar(AP.arquivo(CACHE_DIR), c.config, (m) => (t.ok ? DT.doMes(c.config, t.estado, m) : null), body, quem, agora());
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      console.log('[DRE] ' + prefixo + ': ' + quem + ' — imposto apurado: ' + r.mudanca.tributo + ' de ' + r.mudanca.competencia);   /* (sem o valor) */
      json(res, 200, { ok: true, revisao: r.revisao });
      return true;
    }
    if (p === LEMBRETES && method === 'GET') {
      const c = DC.ler(DC.arquivo(CACHE_DIR)), t = DT.ler(DT.arquivo(CACHE_DIR)), a = AP.ler(AP.arquivo(CACHE_DIR)), w = CS.ler(CACHE_DIR), ruim = [c, t, a, w].find((x) => !x.ok);
      if (ruim) { json(res, 500, { ok: false, erro: ruim.erro }); return true; }
      const cf = paraLancar(c.config);
      try {
        const contra = (m) => { const g = regraDe(m), x = g && !g.erro ? NR.doMes(CACHE_DIR, m, g, g.marca) : g; if (x && x.erro) throw new Error(x.erro); return x; };
        json(res, 200, Object.assign({ ok: true, hoje: diaDe(agora()) }, lembretes({ notas: contra, carteira: CS.parado(w, diaDe(agora())), hoje: diaDe(agora()), regimeDe: (m) => DC.regimeDoMes(c.config, m), doMes: (m) => DL.doMes(DL.arquivo(CACHE_DIR), cf, m), categorias: cf.categorias,
          fechado: (m) => { const f = FE.ler(CACHE_DIR, m); if (!f.ok) throw new Error(f.erro); return !!f.versao; }, apurados: (m) => AP.de(a.estado, m), tributosDe: (m) => DT.doMes(c.config, t.estado, m) })));
      } catch (e) { json(res, 500, { ok: false, erro: e.message }); }
      return true;
    }
    if (p === L_LER && method === 'GET') {
      const c = DC.ler(DC.arquivo(CACHE_DIR));
      if (!c.ok) { json(res, 500, c); return true; }
      const pedido = urlObj.searchParams && urlObj.searchParams.get('mes');
      const r = DL.doMes(DL.arquivo(CACHE_DIR), paraLancar(c.config), pedido == null ? mesDe(agora()) : pedido);
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      json(res, 200, Object.assign(r, { categorias: paraLancar(c.config).categorias, presumido: c.config.regimes.some((x) => x.regime === 'presumido'), simples: c.config.regimes.some((x) => x.regime === 'simples'), socios: c.config.socios, tipos_anexo: DA.TIPOS }));
      return true;
    }
    if (p === M_LER && method === 'GET') {
      const pedido = urlObj.searchParams && urlObj.searchParams.get('mes');
      const c = DC.ler(DC.arquivo(CACHE_DIR));
      if (!c.ok) { json(res, 500, c); return true; }
      const r = await mostrarMes(c, pedido == null ? mesDe(agora()) : pedido);
      json(res, r.ok ? 200 : r.status, r.ok ? r : { ok: false, erro: r.erro });
      return true;
    }
    /* (D8) o mês num .zip: a planilha, o PDF e os anexos. Os mesmos números da tela, lidos agora */
    if (p === EXPORTAR && method === 'GET') {
      const pedido = (urlObj.searchParams && urlObj.searchParams.get('mes')) || '', semAnexos = !!urlObj.searchParams && urlObj.searchParams.get('anexos') === '0';
      const c = DC.ler(DC.arquivo(CACHE_DIR));
      if (!c.ok) { json(res, 500, c); return true; }
      const d = await mostrarMes(c, pedido);
      if (!d.ok) { json(res, d.status, { ok: false, erro: d.erro }); return true; }
      /* sem ler os lançamentos não há o que mandar: a planilha sairia sem as despesas */
      const cf = paraLancar(c.config), l = DL.doMes(DL.arquivo(CACHE_DIR), cf, pedido);
      if (!l.ok || !d.resultado) { json(res, l.ok ? 500 : l.status, { ok: false, erro: l.ok ? 'não consegui ler os lançamentos deste mês' : l.erro }); return true; }
      /* o fechado sai como foi fechado; os anexos e as guias são os de hoje (o que se pagou depois também vai) */
      const lancado = d.fechado ? d.fechado.lancado : { lancamentos: l.lancamentos, categorias: cf.categorias, socios: c.config.socios };
      const bytes = DX.tamanho(lancado.lancamentos);
      if (!semAnexos && bytes > DX.MAX_ANEXOS) { json(res, 413, { ok: false, erro: 'os anexos deste mês somam ' + Math.round(bytes / 1048576) + ' MB: grande demais pra um arquivo só' }); return true; }
      const x = await DX.pacote({ empresa: marca.NOME, mes: pedido, d, lancado, fechado: d.fechado, quem, agora: agora(), lerAnexo: (id, ext) => DA.ler(CACHE_DIR, id, ext), semAnexos });
      console.log('[DRE] ' + prefixo + ': ' + quem + ' — exportou ' + pedido + ' (' + x.anexos + ' anexos' + (x.falhos ? ', ' + x.falhos + ' não abriram' : '') + ')');
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': x.zip.length, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Content-Disposition': "attachment; filename=\"dre.zip\"; filename*=UTF-8''" + encodeURIComponent(x.nome).replace(/['()*]/g, (y) => '%' + y.charCodeAt(0).toString(16).toUpperCase()) });
      res.end(x.zip);
      return true;
    }
    if ((p === FECHAR || p === REABRIR) && method === 'POST') {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let body; try { body = await readBody(req); } catch (e) { body = null; }
      if (!body || typeof body !== 'object') { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      let r;
      if (p === REABRIR) r = FE.reabrir(CACHE_DIR, body.mes, body, quem, agora());
      else {
        const c = DC.ler(DC.arquivo(CACHE_DIR)); if (!c.ok) { json(res, 500, c); return true; }
        const { d, marca, c: usada } = await abertoComMarca(c, body.mes), cf = paraLancar(usada.config), l = d.ok ? DL.doMes(DL.arquivo(CACHE_DIR), cf, body.mes) : d;
        /* daqui até gravar não se espera por nada: o que foi conferido é o que fica */
        if (l.ok && marcaDe(body.mes) !== marca) { json(res, 409, { ok: false, erro: 'alguém mudou algo que entra neste mês agora: confira de novo antes de fechar' }); return true; }
        r = l.ok ? FE.fechar(CACHE_DIR, body.mes, { visto: body.visto, d, lancado: { lancamentos: l.lancamentos, categorias: cf.categorias, socios: usada.config.socios }, mesDeAgora: mesDe(agora()) }, quem, agora()) : l;
      }
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      console.log('[DRE] ' + prefixo + ': ' + quem + ' — ' + (p === REABRIR ? 'reabriu ' : 'fechou ') + body.mes);
      json(res, 200, { ok: true }); return true;
    }
    if (p === L_GRAVAR && method === 'POST') {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const c = DC.ler(DC.arquivo(CACHE_DIR));
      if (!c.ok) { json(res, 500, c); return true; }
      const t = trancado(mesesDoPedido(body)); if (t) { json(res, t.status, { ok: false, erro: t.erro }); return true; }
      const r = DL.agir(DL.arquivo(CACHE_DIR), paraLancar(c.config), body, quem, agora(), undefined, trancado);
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro, duplica: r.duplica }); return true; }
      if (r.tirado && !DA.tirar(CACHE_DIR, r.tirado.id, r.tirado.ext)) console.warn('[DRE] ' + prefixo + ': o anexo ' + r.tirado.id + ' saiu da lista, mas o arquivo não saiu do disco');
      if (!r.igual) console.log('[DRE] ' + prefixo + ': ' + quem + ' — ' + body.acao + ' o lançamento ' + r.lancamento.id);   /* (sem valor nem texto) */
      json(res, 200, r);
      return true;
    }
    if (p === A_ENVIAR && method === 'POST') {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      /* recusado antes de ler tudo: a conexão fecha depois da resposta (senão o resto do arquivo seria lido como outro pedido) */
      const parar = (st, erro) => { if (res.setHeader) res.setHeader('Connection', 'close'); json(res, st, { ok: false, erro }); return true; };
      let dito;
      try { dito = JSON.parse(decodeURIComponent(String((req.headers && req.headers['x-dre-anexo']) || ''))); } catch (e) { dito = null; }
      if (!dito || typeof dito !== 'object' || Array.isArray(dito)) return parar(400, 'faltam os dados do anexo — recarregue a tela');
      let conteudo;
      try { conteudo = await DA.receber(req); } catch (e) { return parar(e.status || 400, e.message); }
      const ext = DA.extensaoDe(conteudo);
      if (!ext) { json(res, 415, { ok: false, erro: 'só PDF ou imagem (JPG, PNG, WebP)' }); return true; }
      const c = DC.ler(DC.arquivo(CACHE_DIR));
      if (!c.ok) { json(res, 500, c); return true; }
      const r = DL.agir(DL.arquivo(CACHE_DIR), paraLancar(c.config), { acao: 'anexar', id: dito.id, rev: dito.rev, anexo: { nome: dito.nome, tipo: dito.tipo, ext, bytes: conteudo.length } }, quem, agora(), (id, e) => {
        try { DA.guardar(CACHE_DIR, id, e, conteudo); } catch (x) { throw Object.assign(new Error('anexo'), { anexo: true, code: x && x.code }); }
        return () => DA.tirar(CACHE_DIR, id, e);
      });
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      console.log('[DRE] ' + prefixo + ': ' + quem + ' — anexou no lançamento ' + r.lancamento.id);
      json(res, 200, r);
      return true;
    }
    if (p === A_BAIXAR && method === 'GET') {
      const q = (k) => (urlObj.searchParams && urlObj.searchParams.get(k)) || '';
      const r = DL.acharAnexo(DL.arquivo(CACHE_DIR), q('id'), q('anexo'));
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      let conteudo;
      try { conteudo = DA.ler(CACHE_DIR, r.anexo.id, r.anexo.ext); }
      catch (e) { json(res, 500, { ok: false, erro: 'o arquivo deste anexo não abriu (' + ((e && e.code) || 'erro de disco') + ')' }); return true; }
      res.writeHead(200, { 'Content-Type': DA.MIMES[r.anexo.ext], 'Content-Length': conteudo.length, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store',
        'Content-Disposition': "inline; filename=\"" + r.anexo.id + '.' + r.anexo.ext + "\"; filename*=UTF-8''" + encodeURIComponent(r.anexo.nome).replace(/['()*]/g, (x) => '%' + x.charCodeAt(0).toString(16).toUpperCase()) });
      res.end(conteudo);
      return true;
    }
    json(res, 405, { ok: false, erro: 'método não aceito' });
    return true;
  };
}

module.exports = { criar };
