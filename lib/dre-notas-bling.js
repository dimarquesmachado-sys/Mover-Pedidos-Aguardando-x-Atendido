'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-notas-bling.js — AS NOTAS QUE O BLING EMITE ENTRAM SOZINHAS NO DRE, DE TODOS OS CANAIS (02/01/2027; docs/NORTE-DRE-PRESUMIDO.md, P5d)

   As do Mercado Livre já vinham (lib/dre-notas-ml). As da Shopee, do TikTok, do Magalu e dos outros só entravam quando alguém subia o XML: o imposto delas não somava, e a conferência
   com a regra do mês (lib/dre-notas-regra) não as via. Aqui o Bling é lido toda noite: o XML de cada nota que falta, de saída e de entrada, e o aviso das que foram canceladas. Quem lê,
   confere de quem é e guarda é a lib/dre-notas, a mesma de quem sobe o XML à mão; a nota que também vem do Mercado Livre entra uma vez só.

   QUANDO: das 19h às 7h (a cota do Bling é da conta, e o galpão passa na frente), uma vez por noite, só a empresa que usa as notas (Lucro Presumido) e só do mês em que ele começou em
   diante. Olha os últimos 10 dias — a nota cancelada depois entra na repassada; a partir do dia 5, uma vez, desde o começo do mês anterior, que é o que a contabilidade está fechando.
   Na 1ª vez, tudo.
   QUANTO GASTA: uma leitura por página da lista (100 notas) e uma por nota que ainda não está guardada. O que já foi lido fica marcado por id, no disco
   (<cache>/dre-notas-bling.json): o deploy ou a manhã no meio não perdem nada.
   O QUE DEU ERRADO É DITO: a lista que não veio inteira, ou o Bling sem responder, para tudo e tenta de novo em 30 min — a noite só conta como feita com a lista completa. A nota que não
   abriu, ou veio sem a autorização da SEFAZ, é tentada 3 noites, esteja ou não entre os últimos dias, e fica em `faltam`, com o número e o motivo. Nota que falta nunca parece nota
   que não existe; a que alguém subiu à mão deixa de faltar na hora; fora dos últimos dias, a situação dela é perguntada uma
   vez antes de sair da fila (Codex, PR #2849: ela pode ter sido cancelada).

     criar({ empresa, dir, raiz(), sozinho(), desde(), ler(caminho, signal), agora?, dorme?, fetch?, notas?, prazoMs?, paginas? }) → { estado(), passada() } e entra no relógio
       ler: o blingGet da empresa → { ok, status, data } · desde() → o 1º dia ('AAAA-MM-01') ou null
     estado() → { rodando, feito_em, erro, espera_ate, faltam: [{ mes, numero, porque }], ultima: { em, de, ate, novas, canceladas } | null }
     iniciarRelogio() → uma empresa depois da outra, a cada 10 min
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica'), { semCpf } = require('./dre-xml');
const INICIO = 19, FIM = 7, REPASSA = 10, FECHAMENTO = '05', PAUSA_MS = 400, ESPERA_MS = 30 * 60000, PAGINAS = 200, LOTE = 40, TENTATIVAS = 3, VEZES = 4, MAX_XML = 5 * 1024 * 1024, PRAZO_MS = 90 * 1000;   /* (o prazo é por leitura do Bling: de fundo, a vez no porteiro pode demorar) */
const VALEM = [5, 6, 7], CANCELADA = 2, CHAVE = /^[0-9A-Z]{44}$/;
const _pecas = new Map();
const emSP = (ms) => { const s = new Date(ms - 3 * 3600000).toISOString(); return { dia: s.slice(0, 10), hora: +s.slice(11, 13) }; };
const mais = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), mesAntes = (dia) => mais(dia.slice(0, 8) + '01', -1).slice(0, 8) + '01';
const mesDaChave = (k) => '20' + k.slice(2, 4) + '-' + k.slice(4, 6), sitDe = (n) => Number(n.situacao && typeof n.situacao === 'object' ? (n.situacao.id != null ? n.situacao.id : n.situacao.valor) : n.situacao);
const ehMes = (m) => /^20\d\d-(0[1-9]|1[0-2])$/.test(m), idDe = (n) => (n && /^\d{1,20}$/.test(String(n.id)) ? String(n.id) : null), chaveDe = (c) => (CHAVE.test(String(c || '').replace(/\s/g, '')) ? String(c).replace(/\s/g, '') : null);

/* o XML da nota pelo link que o Bling deu, e só do Bling. → { conteudo } | { falhou, passa? } (passa: a falha é da rede, não da nota) */
async function baixar(link, busca) {
  let u = null; try { u = new URL(String(link)); } catch (e) { u = null; }
  if (!u || u.protocol !== 'https:' || !/(^|\.)bling\.com\.br$/.test(u.host)) return { falhou: 'o Bling não deu o link do XML' };
  let r; try { r = await busca(u.href, { timeout: 20000, redirect: 'manual' }); } catch (e) { return { falhou: 'o XML não abriu', passa: true }; }
  if (!r || !r.ok) return { falhou: 'o XML não abriu (' + ((r && r.status) || 0) + ')', passa: !r || r.status === 429 || r.status >= 500 };
  let b; try { b = Buffer.from(await r.arrayBuffer()); } catch (e) { return { falhou: 'o XML veio pela metade', passa: true }; }
  return b.length && b.length <= MAX_XML ? { conteudo: b } : { falhou: 'o XML veio vazio ou grande demais' };
}

function criar(o) {
  for (const n of ['empresa', 'dir', 'raiz', 'sozinho', 'desde', 'ler']) if (!o || !o[n]) throw new Error('dre-notas-bling: falta ' + n);
  const { empresa, dir, raiz, sozinho, desde } = o, agora = o.agora || Date.now, dorme = o.dorme || ((ms) => new Promise((ok) => setTimeout(ok, ms))), N = o.notas || require('./dre-notas'), busca = (...a) => (o.fetch || require('node-fetch'))(...a);
  const arq = () => path.join(dir, 'dre-notas-bling.json'); let rodando = false;
  /* o arquivo que não abre começa de novo: reler nota não repete nota */
  function ler() {
    let d; try { d = JSON.parse(fs.readFileSync(arq(), 'utf8')); } catch (e) { d = null; } if (!d || typeof d !== 'object') d = {};
    return { noite: d.noite || null, desde: d.desde || null, erro: d.erro || null, espera_ate: Number.isFinite(d.espera_ate) ? d.espera_ate : null, conta: d.conta || null, fechou: d.fechou || null, ids: d.ids && typeof d.ids === 'object' ? d.ids : {}, ultima: d.ultima || null };
  }
  const salvar = (e) => gravarAtomico(arq(), JSON.stringify(e), { sincronizar: true }), pode = () => { const h = emSP(agora()).hora; return h >= INICIO || h < FIM; };
  /* a nota desta chave já está guardada, valendo? (o arquivo de cada mês é lido uma vez por leitor; a chave que já virou resumo não diz o mês: vale o da nota) */
  const leitor = () => { const tem = new Map(); return (k, mes) => { const m = CHAVE.test(k) ? mesDaChave(k) : mes; if (!ehMes(m)) return false; if (!tem.has(m)) tem.set(m, N.autorizadas(dir, m)); return tem.get(m).has(CHAVE.test(k) ? semCpf(k) : k); }; };
  const jaVeio = (x, guardada) => !!x.chave && guardada(x.chave, x.m);   /* (a que faltava, e alguém subiu o XML à mão ou o Mercado Livre trouxe) */
  const estado = () => { const e = ler(), guardada = leitor(); return { rodando, feito_em: e.ultima && e.ultima.em, erro: e.erro, espera_ate: e.erro ? e.espera_ate : null, faltam: Object.values(e.ids).filter((x) => x.porque && !jaVeio(x, guardada)).map((x) => ({ mes: x.m, numero: x.n, porque: x.porque })), ultima: e.ultima }; };
  const PAROU = Symbol('a hora acabou');
  /* (o 429 é a vez que o porteiro do Bling não deu, ou a cota do minuto: espera e pede de novo) */
  async function pedir(caminho) {
    for (let vez = 1; ; vez++) {
      if (!pode()) throw PAROU;
      /* com prazo e aborto (como na lib/checkout/notas-cancelados-mkt): a leitura que pendura não segura a noite, nem a vez das outras empresas — vira "não respondeu", e tenta em 30 min (Codex, PR #2840) */
      const ac = new AbortController(); let r = null, tm = null; const prazo = new Promise((k) => { tm = setTimeout(() => { ac.abort(); k(null); }, o.prazoMs || PRAZO_MS); });
      try { r = await Promise.race([Promise.resolve().then(() => o.ler(caminho, ac.signal)), prazo]); } catch (e) { r = null; } finally { clearTimeout(tm); } r = r || { ok: false, status: 0 };
      if (r.status !== 429 || vez >= VEZES) { await dorme(PAUSA_MS); return r; } await dorme(vez * 15000);
    }
  }
  const semResposta = (r) => new Error('o Bling não respondeu' + (r.status ? ' (' + r.status + ')' : ''));
  /* uma situação inteira, de entrada ou de saída, de `ini` a `fim` (os dias que vão na pergunta). A data sem hora é completada pelo Bling com a hora da consulta: quem chama manda a janela folgada (devolucoes-indice) */
  /* a lista que não termina em 200 páginas (20 mil notas) é pedida de novo em duas metades, que se encontram no mesmo dia e hora: nada fica de fora nem é pedido com folga de novo, e o pedaço
     encolhe de verdade, até um dia (Codex, PR #2840: a 1ª leitura de uma conta grande não fica presa no limite) */
  async function listar(tipo, sit, ini, fim, vem) {
    vem = vem || new Map();
    for (let pag = 1; pag <= (o.paginas || PAGINAS); pag++) {
      const r = await pedir('/nfe?tipo=' + tipo + '&situacao=' + sit + '&dataEmissaoInicial=' + ini + '&dataEmissaoFinal=' + fim + '&limite=100&pagina=' + pag), l = r.ok && r.data && r.data.data;
      if (!Array.isArray(l)) throw semResposta(r);
      for (const n of l) { const id = idDe(n); if (id) vem.set(id, n); }
      if (l.length < 100) return vem;
    }
    const dias = Math.round((Date.parse(fim) - Date.parse(ini)) / 864e5); if (dias <= 1) throw new Error('a lista de notas do Bling não terminou (dia ' + ini + ')');
    const meio = mais(ini, Math.floor(dias / 2)); await listar(tipo, sit, ini, meio, vem); return listar(tipo, sit, meio, fim, vem);
  }

  async function passada() {
    if (rodando || !sozinho() || !pode()) return null;
    rodando = true; const e = ler();
    try {
      const t = agora(), hoje = emSP(t).dia, noite = emSP(t - FIM * 3600000).dia, d0 = desde(); if (e.noite === noite || e.espera_ate > t || !d0 || d0 > hoje) return null;
      const cnpj = raiz(); if (!cnpj) throw new Error('não sei o CNPJ desta empresa');
      const mesAtual = noite.slice(0, 7), jaFecha = noite.slice(8) >= FECHAMENTO;
      let de = e.desde !== d0 ? d0 : jaFecha && e.fechou !== mesAtual ? mesAntes(noite) : mais(hoje, -REPASSA); if (de < d0) de = d0;
      const p = e.conta && e.conta.noite === noite ? e.conta : (e.conta = { noite, novas: 0, canceladas: 0 }), mesDe = (n) => { const m = String((n && n.dataEmissao) || '').slice(0, 7); return ehMes(m) ? m : hoje.slice(0, 7); };
      let guardada = leitor(); const valem = new Map(), caidas = new Map();
      for (const tipo of [1, 0]) { const ini = mais(de, -1), fim = mais(hoje, 2); for (const sit of VALEM) for (const [id, n] of await listar(tipo, sit, ini, fim)) valem.set(id, n); for (const [id, n] of await listar(tipo, CANCELADA, ini, fim)) caidas.set(id, n); }
      /* as que não entraram noutra noite, mesmo fora dos dias de agora: o detalhe diz se ela vale ou se caiu */
      for (const [id, x] of Object.entries(e.ids)) if (x.porque && !valem.has(id) && !caidas.has(id)) valem.set(id, { id, numero: x.n, dataEmissao: x.m + '-01', daFila: true });
      const naoDeu = (id, n, porque, chave) => { const x = e.ids[id] || {}; e.ids[id] = { m: mesDe(n), n: n.numero != null ? String(n.numero).slice(0, 20) : id, x: (x.x || 0) + 1, v: noite, porque, chave: chave ? semCpf(chave) : undefined }; };
      const desistiu = (ja) => !!ja && !ja.k && (ja.x >= TENTATIVAS || ja.v === noite);   /* (uma tentativa por noite, mesmo que a leitura recomece) */

      /* o XML das que faltam, aos lotes */
      let lote = [];
      const guardar = async () => {
        if (!lote.length) return; const r = await N.importar(dir, cnpj, lote.map((x) => ({ nome: x.id, conteudo: x.conteudo }))); if (r.erro) throw new Error(r.erro);
        guardada = leitor();   /* (guardada e valendo: a que veio sem o protocolo da SEFAZ fica guardada, e não conta) */
        for (const x of lote) { const nao = r.recusados.find((y) => y.nome === x.id); if (nao) naoDeu(x.id, x.n, nao.erro, x.chave); else if (!x.chave || !guardada(x.chave)) naoDeu(x.id, x.n, 'o XML veio sem a autorização da SEFAZ', x.chave); else e.ids[x.id] = { k: semCpf(x.chave), m: mesDe(x.n) }; }
        p.novas += r.novas + r.trocadas; lote = []; salvar(e);
      };
      for (const [id, n] of valem) {
        const ja = e.ids[id]; if (ja && ja.k) continue;
        const veio = !!ja && jaVeio(ja, guardada), pronta = () => { e.ids[id] = { k: ja.chave, m: ja.m }; };   /* (veio por outro caminho: está na lista de hoje = vale; da fila, só o detalhe diz se caiu) */
        if (veio && !n.daFila) { pronta(); continue; } if (!veio && desistiu(ja)) continue;
        const naLista = chaveDe(n.chaveAcesso); if (naLista && guardada(naLista)) { e.ids[id] = { k: semCpf(naLista), m: mesDe(n) }; continue; }
        const r = await pedir('/nfe/' + id); if (r.status === 404) { delete e.ids[id]; continue; }   /* (apagada no Bling) */
        const d = r.ok && r.data && r.data.data; if (!d || idDe(d) !== id) throw semResposta(r);
        if (sitDe(d) === CANCELADA) { caidas.set(id, Object.assign({}, n, { chaveAcesso: d.chaveAcesso })); continue; }   /* (caiu depois da lista) */
        if (veio) { pronta(); continue; }
        const x = await baixar(d.xml, busca); if (x.passa) throw new Error(x.falhou);
        if (x.falhou) { naoDeu(id, n, x.falhou, chaveDe(d.chaveAcesso)); continue; }
        lote.push({ id, n, conteudo: x.conteudo, chave: chaveDe((/\bId="NFe([0-9A-Z]{44})"/.exec(x.conteudo.toString('latin1')) || [])[1]) || chaveDe(d.chaveAcesso) });
        if (lote.length >= LOTE) await guardar();
      }
      await guardar();

      /* as canceladas: o aviso fica guardado mesmo sem a nota (ela pode ser subida depois) */
      const marcar = [];
      for (const [id, n] of caidas) {
        const ja = e.ids[id]; if (ja && ja.c) continue;
        let k = (ja && (ja.k || ja.chave)) || chaveDe(n.chaveAcesso);   /* (a do índice já está como é guardada; a do Bling, crua: o cancelar e o índice trocam a do produtor pelo resumo) */
        /* as tentativas contam pra BUSCAR o que falta; a cancelada que já vem com a chave é marcada mesmo depois de o XML dela ter falhado três noites (Codex, PR #2840: subida à mão depois, ela contava no imposto) */
        if (!k) { if (desistiu(ja)) continue; const r = await pedir('/nfe/' + id); if (r.status === 404) { delete e.ids[id]; continue; } const d = r.ok && r.data && r.data.data; if (!d || idDe(d) !== id) throw semResposta(r); k = chaveDe(d.chaveAcesso); if (!k) { naoDeu(id, n, 'cancelada sem a chave de acesso'); continue; } }
        marcar.push({ id, k, m: mesDe(n) });
      }
      if (marcar.length) { const r = await N.cancelar(dir, marcar.map((x) => x.k)); if (r.erro) throw new Error(r.erro); p.canceladas += r.novas; for (const x of marcar) e.ids[x.id] = { k: CHAVE.test(x.k) ? semCpf(x.k) : x.k, m: x.m, c: 1 }; }

      /* o índice não cresce pra sempre: a que ENTROU sai depois de dois meses (a repassada não volta tão longe). A que NÃO entrou fica — com as tentativas que faltam e pra continuar dita
         (Codex, PR #2840: na 1ª leitura, a nota de janeiro que falhou em abril era esquecida na hora) — e só sai um ano depois */
      const velho = mesAntes(mesAntes(hoje)).slice(0, 7), antigo = (+hoje.slice(0, 4) - 1) + hoje.slice(4, 7); for (const id of Object.keys(e.ids)) if (e.ids[id].m < (e.ids[id].porque ? antigo : velho)) delete e.ids[id];
      if (jaFecha) e.fechou = mesAtual;
      Object.assign(e, { noite, desde: d0, erro: null, espera_ate: null, ultima: { em: new Date(agora()).toISOString(), de, ate: hoje, novas: p.novas, canceladas: p.canceladas } }); salvar(e);
      console.log('[DRE] ' + empresa + ': notas do Bling de ' + de + ' a ' + hoje + ' — ' + p.novas + ' novas, ' + p.canceladas + ' canceladas'); return { novas: p.novas, canceladas: p.canceladas };
    } catch (x) {
      if (x === PAROU) { salvar(e); return null; }   /* (7h: continua à noite, de onde parou) */
      e.erro = String((x && x.message) || x).slice(0, 200); e.espera_ate = agora() + ESPERA_MS; salvar(e); console.warn('[DRE] ' + empresa + ': notas do Bling pararam — ' + e.erro); return null;
    } finally { rodando = false; }
  }
  const peca = { empresa, estado, passada, sozinho }; _pecas.set(empresa, peca); return peca;
}
let _girando = false;
async function girar(op) { if (_girando) return; _girando = true; const fundo = (op && op.emFundo) || require('./checkout/contexto-fundo').emFundo; try { for (const p of _pecas.values()) try { await fundo(p.empresa + '.dre-notas', () => p.passada()); } catch (e) { console.error('[DRE] ' + p.empresa + ': notas do Bling —', (e && e.message) || e); } } finally { _girando = false; } }
/* pela agenda do processo (28/12, Codex A155) */
function iniciarRelogio(op) { const A = require('./agendas-do-processo'); return (op && op.setInterval ? A.criar(op) : A).aCada('dre.notas-do-bling', 10 * 60000, () => girar()); }
module.exports = { criar, girar, iniciarRelogio, _limpar: () => _pecas.clear() };
