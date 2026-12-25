'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   SAÚDE DOS DADOS DA EMPRESA — e a preparação automática (24/10/2026).

   O dono, depois de uma semana de GOOD: "tinha que ter um esquema que quando ligasse a empresa, isso fosse buscado
   logo de cara". O que travou a GOOD (e, sem ninguém ver, o histórico da Girassol e da AMB desde 19/10) foi tudo coisa
   que uma conferência na subida do servidor teria mostrado no primeiro dia:
   · o banco do histórico sem a TROCA SEGURA (o script não tinha sido rodado) — cada backfill parava no fim;
   · o histórico do ano VAZIO na GOOD (ninguém tinha disparado o ano);
   · a rotina diária da GOOD DESLIGADA por variável;
   · o TikTok conectado e o financeiro sem coleta.

   verificar(empresa, d) → { empresa, pendencias, itens: [{ id, ok: true|false|null, titulo, detalhe, o_que_fazer }] }
     ok:null = NÃO SEI (o banco não respondeu) — nunca vira "está tudo bem" nem "está quebrado".
   prepararSozinha(empresa, d) → o que dá pra resolver sem o dono: histórico do ano VAZIO + a empresa tem o plano do ano
     → cria o plano (roda sozinho, fora do galpão). O resto (script do banco, variável) só a pessoa resolve: fica na
     lista do /embarque/dados com o que fazer.
   d: { supa: para(empresa) da lib/supabase, agora?, diarioDesligado?(), comoLigarDiario?, tiktokConectado?(),
        arquivoTikTok?, fs?, criarPlanoAno?(de, ate), planoExiste?(), criarPlanoPeriodo?(de, ate, origem), planoStatus?() }

   12/12 — AS VENDAS ANTIGAS SEM A FONTE DA COMISSÃO E DO FRETE SÃO RELIDAS SOZINHAS. O dono, vendo no Ano milhares de
   pedidos com a margem "não fechada" e ouvindo que o conserto era abrir a URL do backfill do ano: "pq fazer backfill?" …
   "pq o dashboard já não pega então os dados corretos?". O dashboard pega — de 16/11 pra cá: cada linha gravada no
   histórico leva `comissao_fonte`/`frete_fonte` (lib/checkout/fonte-financeira), e a madrugada relê os últimos 3 dias. A
   linha gravada ANTES de a coluna existir tem o valor e não tem a fonte; o leitor não chama de fechada a margem que não
   sabe de onde veio, e ninguém relia o passado. Agora `prepararSozinha`, na subida, procura essas linhas e cria o plano
   em fatias do período delas (o mesmo plano do ano: fora do horário do galpão, uma fatia por vez, retoma se cair).
   Uma vez por período: o plano leva a origem 'sem_fonte' e, com ele concluído cobrindo o período, a empresa NÃO cria
   outro — cada subida do servidor gastaria a cota do Bling de um ano. A fatia que falha por motivo passageiro (o Bling
   limitou, a rede caiu) o motor do plano já refaz sozinho, nas rodadas dele (lib/backfill-fatiado); a que sobrar com
   erro fica no /backfill-plano, pra quem cuida ver o motivo e mandar refazer (acao=retentar) — reler em laço um erro
   que se repete só queimaria cota sem gravar nada. Plano rodando ou parado com fatia pendente não é atropelado.
   ───────────────────────────────────────────────────────────────────────────── */

const { bancoPreparado } = require('./troca-periodo-historico');

const hojeSP = (agora) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora || new Date());
function menosDias(iso, n) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); }
function maisDias(iso, n) { return menosDias(iso, -n); }
/* 24/10: quando o ano deveria começar no histórico — 1º de janeiro, ou o dia em que a empresa começou a vender, se for
   depois (config-empresa.inicioVendas; a AMB começou em 09/04/2026) */
function inicioEsperado(ano, inicioVendas) {
  const jan = ano + '-01-01';
  return (/^\d{4}-\d{2}-\d{2}$/.test(String(inicioVendas || '')) && inicioVendas > jan) ? inicioVendas : jan;
}

/* a primeira venda gravada do ano e a última gravada (2 leituras de 1 linha) */
async function lerHistorico(empresa, supa, agora) {
  const hoje = hojeSP(agora), ano = hoje.slice(0, 4);
  const pedir = async (q) => {
    let r = null;
    try { r = await supa.req(empresa, 'GET', 'vendas_historico?empresa=eq.' + encodeURIComponent(empresa) + q, null); } catch (e) { return { erro: String((e && e.message) || e).slice(0, 120) }; }
    if (!r || !r.ok) return { erro: (r && (r.erro || ('HTTP ' + r.status))) || 'sem resposta' };
    try { const a = JSON.parse(r.body || '[]'); return { data: (Array.isArray(a) && a[0] && a[0].data_venda) ? String(a[0].data_venda).slice(0, 10) : null }; }
    catch (e) { return { erro: 'resposta ilegível' }; }
  };
  const ult = await pedir('&select=data_venda&order=data_venda.desc&limit=1');
  const pri = await pedir('&data_venda=gte.' + ano + '-01-01&select=data_venda&order=data_venda.asc&limit=1');
  if (ult.erro || pri.erro) return { ok: null, erro: ult.erro || pri.erro, hoje, ano };
  return { ok: true, hoje, ano, ultima: ult.data, primeira_do_ano: pri.data };
}

async function verificar(empresa, d) {
  const itens = [];
  const E = String(empresa).toUpperCase();
  /* 1) o banco do histórico tem a troca segura? */
  let b = null;
  try { b = await bancoPreparado({ empresa, supaReq: d.supa.req }); } catch (e) { b = { ok: null, msg: String((e && e.message) || e) }; }
  itens.push({ id: 'banco', titulo: 'Banco do histórico pronto (troca segura)',
    ok: b && b.ok === true ? true : (b && b.nao_preparado ? false : null),
    detalhe: b && b.ok === true ? 'tabela de rascunho e função da troca existem' : ((b && b.msg) || 'sem resposta'),
    o_que_fazer: b && b.nao_preparado ? 'rodar sql/historico-troca-segura.sql no SQL Editor do projeto de SUPABASE_URL_VENDAS_' + E : null });
  /* 2) o histórico do ano: começa em janeiro e está em dia? */
  const h = await lerHistorico(empresa, d.supa, d.agora);
  let it;
  if (h.ok !== true) it = { ok: null, detalhe: 'não consegui ler o histórico: ' + h.erro, o_que_fazer: null };
  else if (!h.primeira_do_ano) it = { ok: false, detalhe: 'nenhuma venda de ' + h.ano + ' gravada', o_que_fazer: 'rodar o plano do ano (backfill-ano) — onde a empresa tem o plano, ele é criado sozinho' };
  else {
    const parado = !h.ultima || h.ultima < menosDias(h.hoje, 3);
    /* 24/10: o "começo" esperado é 1º de janeiro OU o dia em que a empresa começou a vender (a AMB: 09/04/2026) */
    const comeco = inicioEsperado(h.ano, d.inicioVendas);
    const semComeco = h.primeira_do_ano > maisDias(comeco, 9);
    it = { ok: !(parado || semComeco), detalhe: 'gravado de ' + h.primeira_do_ano + ' a ' + h.ultima,
      o_que_fazer: parado ? 'o histórico parou em ' + h.ultima + ' — a rotina diária não está gravando (ver o backfill-status da empresa)'
        : (semComeco ? 'falta o começo do ano — rodar o backfill de ' + comeco + ' até ' + h.primeira_do_ano : null) };
  }
  itens.push(Object.assign({ id: 'historico', titulo: 'Histórico de vendas do ano' }, it,
    { primeira_do_ano: (h && h.primeira_do_ano) || null, ultima: (h && h.ultima) || null }));
  /* 3) a rotina diária do histórico está ligada? (só onde existe a chave de desligar) */
  if (typeof d.diarioDesligado === 'function') {
    const off = !!d.diarioDesligado();
    itens.push({ id: 'rotina_diaria', titulo: 'Rotina diária do histórico', ok: !off, detalhe: off ? 'desligada' : 'ligada',
      o_que_fazer: off ? (d.comoLigarDiario || 'religar a rotina diária') : null });
  }
  /* 4) TikTok conectado → o financeiro está sendo coletado? */
  let tkConectado = false;
  try { tkConectado = typeof d.tiktokConectado === 'function' && !!d.tiktokConectado(); } catch (e) { tkConectado = false; }
  if (tkConectado) {
    /* Codex #735: a coleta grava o arquivo mesmo quando FALHA (o TikTok recusou, zero registros) — a data do arquivo
       ficaria sempre nova e esconderia a falha. Vale o `ok_em`, que o coletor só atualiza quando a coleta deu certo. */
    let okEm = null, ilegivel = false, existe = true;
    try { okEm = (JSON.parse((d.fs || require('fs')).readFileSync(d.arquivoTikTok, 'utf8')) || {}).ok_em || null; }
    catch (e) { if (e && e.code === 'ENOENT') existe = false; else ilegivel = true; }
    const idadeH = okEm ? (Date.now() - Date.parse(okEm)) / 3600000 : null;
    const ok = ilegivel ? null : (idadeH !== null && isFinite(idadeH) && idadeH < 72);
    itens.push({ id: 'tiktok', titulo: 'Financeiro do TikTok', ok,
      detalhe: ilegivel ? 'não consegui ler o arquivo do financeiro'
        : (!existe ? 'conectado, mas o financeiro nunca foi coletado'
          : (okEm ? ('última coleta que deu certo há ' + Math.round(idadeH) + ' h') : 'nenhuma coleta deu certo até agora')),
      o_que_fazer: ok === false ? 'a coleta diária não está dando certo — coletar agora em /tiktok/financeiro-coletar?loja=' + empresa + '&dias=120 e ver o erro' : null });
  }
  return { empresa, quando: new Date().toISOString(), pendencias: itens.filter((i) => i.ok === false).length, itens };
}

/* 12/12: a primeira e a última venda gravada SEM a fonte da comissão OU do frete (2 leituras de 1 linha; a 2ª só se a 1ª
   achou). Linha sem data não entra: não há período dela pra reler (e, na ordem decrescente, o nulo viria na frente).
   { ok: true, primeira, ultima } (as duas nulas = nenhuma) | { ok: null, erro } = NÃO SEI */
const SEM_FONTE = 'sem_fonte';   /* a origem do plano que a empresa cria sozinha (lib/backfill-fatiado.criar) */
async function lerSemFonte(empresa, supa) {
  const pedir = async (ordem) => {
    let r = null;
    try {
      r = await supa.req(empresa, 'GET', 'vendas_historico?empresa=eq.' + encodeURIComponent(empresa) +
        '&or=(comissao_fonte.is.null,frete_fonte.is.null)&data_venda=not.is.null&select=data_venda&order=data_venda.' + ordem + '&limit=1', null);
    } catch (e) { return { erro: String((e && e.message) || e).slice(0, 120) }; }
    if (!r || !r.ok) return { erro: (r && (r.erro || ('HTTP ' + r.status))) || 'sem resposta' };
    try { const a = JSON.parse(r.body || '[]'); return { data: (Array.isArray(a) && a[0] && a[0].data_venda) ? String(a[0].data_venda).slice(0, 10) : null }; }
    catch (e) { return { erro: 'resposta ilegível' }; }
  };
  const pri = await pedir('asc');
  if (pri.erro) return { ok: null, erro: pri.erro };
  if (!pri.data) return { ok: true, primeira: null, ultima: null };
  const ult = await pedir('desc');
  if (ult.erro) return { ok: null, erro: ult.erro };
  /* sumiram entre uma leitura e a outra (a madrugada regravou): não há o que reler */
  if (!ult.data) return { ok: true, primeira: null, ultima: null };
  return { ok: true, primeira: pri.data, ultima: ult.data };
}

/* 12/12: histórico COM vendas — há venda antiga sem a fonte? → o plano do período delas, uma vez por período */
async function completarFontes(empresa, d, h) {
  const base = 'o histórico de ' + h.ano + ' já tem vendas (de ' + h.primeira_do_ano + ')';
  const s = await lerSemFonte(empresa, d.supa);
  if (s.ok !== true) return { feito: false, motivo: base + ' — não sei se há venda antiga sem a fonte da comissão/frete (' + s.erro + ')' };
  if (!s.primeira) return { feito: false, motivo: base + ' e toda venda tem a fonte da comissão e do frete' };
  const per = 'há venda sem a fonte da comissão/frete de ' + s.primeira + ' a ' + s.ultima;
  if (typeof d.criarPlanoPeriodo !== 'function') return { feito: false, motivo: per + ', mas esta empresa não tem o plano em fatias' };
  let st = null;
  try { st = d.planoStatus(); } catch (e) { st = null; }
  /* sem saber como está o plano de hoje (não veio o status, ou ele falhou), não cria outro por cima */
  if (!st || typeof st !== 'object') return { feito: false, motivo: per + ' — não sei como está o plano em fatias: não crio outro por cima' };
  if (st.existe) {
    const plano = 'o plano de ' + st.de + ' a ' + st.ate;
    const faltam = Number(st.faltam) || 0;
    if (faltam > 0 && st.parado) return { feito: false, motivo: per + ' — ' + plano + ' está PARADO com ' + faltam + ' fatia(s) pendente(s): não crio outro por cima' };
    if (faltam > 0) return { feito: false, motivo: per + ' — ' + plano + ' está em andamento (faltam ' + faltam + ' fatia(s)): espero ele terminar' };
    /* JÁ RELIDO: o plano que a própria empresa criou pra isso (ou o do dono, em lib/checkout/refazer-historico) terminou e cobre o período — não cria outro igual (o que
       sobrou é fatia com erro: está no /backfill-plano, com o motivo) */
    if ([SEM_FONTE, 'refazer'].includes(st.origem) && String(st.de) <= s.primeira && String(st.ate) >= s.ultima) {
      return { feito: false, sobrou: true, motivo: per + ' — este período já foi relido (' + plano +
        (Number(st.com_erro) > 0 ? ', ' + st.com_erro + ' fatia(s) com erro' : '') + ') e sobrou venda sem a fonte: não releio sozinho de novo (ver o /backfill-plano)' };
    }
  }
  /* o plano concluído que estava no disco dá lugar a este — fica dito no log (o arquivo do plano é um só por empresa) */
  const antes = st.existe ? ' — no lugar do plano de ' + st.de + ' a ' + st.ate + ', já concluído' + (Number(st.com_erro) > 0 ? ' (' + st.com_erro + ' fatia(s) com erro)' : '') : '';
  const r = await d.criarPlanoPeriodo(s.primeira, s.ultima, SEM_FONTE);
  return { feito: !!(r && r.ok !== false), motivo: per + ' — plano criado pra reler o período (fora do horário do galpão, uma fatia por vez)' + antes, resultado: r || null };
}

/* o que dá pra resolver sozinho: histórico do ano vazio + plano do ano disponível → cria o plano;
   12/12: histórico com vendas + venda antiga sem a fonte da comissão/frete → cria o plano do período delas */
async function prepararSozinha(empresa, d) {
  const h = await lerHistorico(empresa, d.supa, d.agora);
  if (h.ok !== true) return { feito: false, motivo: 'não sei — o histórico não respondeu (' + h.erro + ')' };
  if (h.primeira_do_ano) return completarFontes(empresa, d, h);
  if (typeof d.criarPlanoAno !== 'function') return { feito: false, motivo: 'histórico do ano vazio, mas esta empresa não tem o plano do ano' };
  if (typeof d.planoExiste === 'function' && d.planoExiste()) return { feito: false, motivo: 'histórico do ano vazio e o plano do ano já existe (rodando ou parado)' };
  const de = inicioEsperado(h.ano, d.inicioVendas);   /* 24/10: empresa que começou a vender no meio do ano: dali */
  if (de > h.hoje) return { feito: false, motivo: 'a empresa ainda não começou a vender (' + de + ')' };
  const r = await d.criarPlanoAno(de, h.hoje);
  return { feito: !!(r && r.ok !== false), motivo: 'histórico de ' + h.ano + ' vazio — plano do ano criado (' + de + ' a ' + h.hoje + ')', resultado: r || null };
}

module.exports = { verificar, prepararSozinha, lerHistorico, inicioEsperado, lerSemFonte, SEM_FONTE };
