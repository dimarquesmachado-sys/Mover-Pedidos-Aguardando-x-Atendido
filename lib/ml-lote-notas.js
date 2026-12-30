'use strict';
/* 27/12/2026 — O DOWNLOAD EM LOTE DAS NOTAS DO MERCADO LIVRE, NA API NOVA. O recurso antigo (/users/{uid}/invoices/sites/MLB/batch_request) acabou em
   18/12/2026; desde então a conferência do Full (ml-full.js) e o DRE (lib/dre-notas-ml) levavam 403 em todo dia pedido. O dono colou o manual do substituto:
   https://developers.mercadolivre.com.br/download-em-lote-de-documentos-fiscais

   O QUE MUDOU: antes era um GET que devolvia o zip na hora. Agora se PEDE (POST /archives), espera ficar pronto (GET /archives/{id}) e baixa cada zip
   (GET /archives/{id}/download, vale umas 24 h). Datas em UTC: o dia é o de Brasília (03:00Z a 02:59:59Z do seguinte).

   O MANUAL NÃO DIZ como o zip novo vem por dentro (pastas, nomes). Por isso nada aqui depende disso: quem diz o que a nota é são os PEDIDOS, e a saída é o
   zip que os dois consumidores já sabem ler, `<pasta>/{invoice_id}_{chave}-procNFe.xml`:
     1. as autorizadas, sem filtro de operação (é o completo)           → Autorizadas/
     2. as canceladas                                                   → Canceladas/   (pro DRE e pra conferência, o cancelamento É a pasta)
     3. as autorizadas que não são venda nem devolução (só quando a conferência precisa: a simbólica não pode ir pro Bling) → saem do 1 pra pasta das ignoradas.
   Rede por baixo do 3: a nota em que todo CFOP é de transferência ou depósito também sai, mesmo que o ML não a tenha posto no 3.

   O QUE DEU ERRADO É DITO: resposta pela metade (`partial`), ou arquivo que não abriu, volta em `parcial` — quem chama não pode dar o período por fechado.
   O pedido feito fica no disco: se o ML demorar, ou o serviço reiniciar, a próxima tentativa continua no MESMO pedido, em vez de fazer outro. O ML guarda o
   arquivo por umas 24 h; o pedido que passou de 3 h sem ficar pronto é largado, e o que ia até "agora" não serve depois que o dia virou.

     criar({ api, dir, buscar, dorme, agora? }) → { baixar(o), ultimo(empresa) }
     baixar({ empresa, de, ate (AAAAMMDD), token, renovar() → token, separar?: (xml) => bool, prazoMs? })
       → { buf, parcial: null | texto } | { ok: false, resultado, detalhe, status_ml, retryAfterS, retry_after_s }
         só `transitorio_tente_de_novo` passa sozinho (429, 5xx, rede, ainda preparando); os outros, não.

   30/12/2026 — O CT-e (o dono: "CTe o mlivre disponibiliza … Vc deve conseguir verificar isso tb, de puxar no automático"). O `invoice-bra` só aceita NF-e;
   o CT-e é OUTRO processo do mesmo download, `cte` (versão 1). O dono colou o schema: `date_from` e `date_to` em AAAAMMDD (até 31 dias, até 18 meses atrás),
   `file_types` e `simple_folder` ("true"/"false", em texto) — e mais nada. Pede, espera e baixa do mesmo jeito, e continua no mesmo pedido.
     baixarCte({ empresa, de, ate (AAAAMMDD), token, renovar, prazoMs? }) → { buf, parcial } | a mesma falha de `baixar`
       o zip que sai tem cada XML do CT-e e dos eventos dele como veio (a pasta também: quem lê é a lib/dre-notas). Ninguém viu ainda como o zip vem por
       dentro: `ultimoCte(empresa)` guarda a forma dos nomes, sem chave nem número. O XML que não é CT-e nem evento conta como arquivo que não abriu. */
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { gravarAtomico } = require('./escrita-atomica');
const PROCESSO = 'invoice-bra', VERSAO = 2, PROCESSO_CTE = 'cte', VERSAO_CTE = 1, PRAZO_MS = 6 * 60000, DEMORA_MS = 3 * 3600000, GUARDADO_MS = 20 * 3600000, MAX_ABERTO = 200 * 1024 * 1024, MAX_XML = 5 * 1024 * 1024, MAX_ZIPS = 200;
const ESPERAS_S = [3, 5, 10, 15, 20, 30];   /* entre uma olhada e outra enquanto o ML prepara; depois da última, de 30 em 30 */
const NAO_E_VENDA = Object.freeze(['symbolic_inbound_return', 'mutual_return', 'removal', 'symbolic_removal', 'inbound_return', 'inbound_devolution', 'inbound', 'symbolic_inbound', 'mutual']);
/* o fim do CFOP de transferência entre filiais, remessa e retorno de depósito, e "outras": venda nenhuma usa */
const CFOP_FORA = new Set(['151', '152', '153', '155', '156', '209', '408', '409', '905', '906', '907', '923', '934', '949']);
const PASTA_FORA = 'Notas de transferência ou simbólicas', PASTA_CFOP = 'Notas de transferência ou simbólicas (pelo CFOP)';

const falha = (resultado, detalhe, mais) => { const e = new Error(resultado); e.saida = Object.assign({ ok: false, resultado, status_ml: null, retryAfterS: null, retry_after_s: null, detalhe: String(detalhe || '').replace(/\s+/g, ' ').trim().slice(0, 400) }, mais); return e; };
const espera = (detalhe, status, s) => falha('transitorio_tente_de_novo', detalhe, { status_ml: status == null ? null : status, retryAfterS: s || null, retry_after_s: s || null });
/* a chave de acesso: 44, com letra ou número no CNPJ (o alfanumérico) — a mesma conta de lib/dre-xml */
const CHAVE = '\\d{6}[0-9A-Z]{12}\\d{26}', NO_NOME = new RegExp(CHAVE), NO_XML = new RegExp('<(?:[\\w.-]+:)?infNFe[^>]*\\bId\\s*=\\s*["\']NFe(' + CHAVE + ')["\']'), ID_NO_NOME = new RegExp('(?:^|\\D)(\\d{1,20})[_-]' + CHAVE);
const jsonDe = (b) => { try { return JSON.parse(String(b)); } catch (e) { return null; } };
/* AAAAMMDD de Brasília → o instante em UTC (n dias depois) */
const inicioDo = (dia, n) => Date.parse(dia.slice(0, 4) + '-' + dia.slice(4, 6) + '-' + dia.slice(6, 8) + 'T03:00:00Z') + (n || 0) * 864e5;
const iso = (ms) => new Date(ms).toISOString().slice(0, 19) + 'Z';

function criar({ api, dir, buscar, dorme, agora }) {
  if (!api || !dir || typeof buscar !== 'function' || typeof dorme !== 'function') throw new Error('ml-lote-notas: falta o contexto');
  const hora = agora || (() => Date.now()), ARQ = path.join(dir, 'ml-lote-pedidos.json');
  const ler = () => { try { const j = JSON.parse(fs.readFileSync(ARQ, 'utf8')); return j && typeof j === 'object' && j.pedidos && j.ultimo ? j : { pedidos: {}, ultimo: {} }; } catch (e) { return { pedidos: {}, ultimo: {} }; } };
  /* sem disco segue igual: o que se perde é poder continuar no mesmo pedido */
  const mexer = (f) => { const j = ler(); f(j); for (const k of Object.keys(j.pedidos)) if (!(hora() - j.pedidos[k].em < 24 * 3600000)) delete j.pedidos[k]; try { fs.mkdirSync(dir, { recursive: true }); gravarAtomico(ARQ, JSON.stringify(j)); } catch (e) { /* segue */ } };

  /* uma ida ao ML, com o corpo inteiro lido dentro do prazo */
  async function ida(c, metodo, caminho, corpo) {
    /* o prazo é da tentativa inteira, não só das esperas (Codex #2124): a ida leva no máximo o que resta dele */
    const resta = c.limite - hora(); if (resta < 1000) throw espera('o prazo desta tentativa acabou; a próxima continua no mesmo pedido');
    const ms = Math.min(90000, resta), ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await buscar(api + caminho, { method: metodo, headers: Object.assign({ Authorization: 'Bearer ' + c.token }, corpo ? { 'Content-Type': 'application/json' } : {}), body: corpo ? JSON.stringify(corpo) : undefined, signal: ac.signal, timeout: ms });
      const buf = await r.buffer(), ra = r.headers && r.headers.get ? r.headers.get('retry-after') : null; let s = Number(ra);
      if (ra && !Number.isFinite(s)) s = Math.ceil((Date.parse(ra) - hora()) / 1000);   /* (o Retry-After também pode ser uma data) */
      return { status: r.status, ok: r.status >= 200 && r.status < 300, buf, passa: r.status === 429 || r.status >= 500, ra: ra && s > 0 ? s : null };
    } catch (e) { return { status: 0, ok: false, buf: Buffer.from('rede/timeout: ' + String((e && e.message) || e).slice(0, 160)), passa: true, ra: null }; } finally { clearTimeout(t); }
  }
  /* até 3 tentativas pro que passa sozinho, e UMA renovação do login; o que não passa volta pra quem chamou decidir */
  async function chamar(c, metodo, caminho, corpo) {
    for (let n = 1; ;) {
      const r = await ida(c, metodo, caminho, corpo); if (r.ok) return r;
      if ((r.status === 401 || r.status === 403) && !c.renovou) { c.renovou = true; let novo = null; try { novo = await c.renovar(); } catch (e) { novo = null; } if (novo) { c.token = novo; continue; } }
      if (!r.passa) return r;
      const s = Math.max(r.status === 429 ? n * 90 : n * 15, r.ra || 0), dito = r.ra ? 'o Mercado Livre pediu pra esperar ' + r.ra + ' s' : String(r.buf).slice(0, 200).trim() || 'HTTP ' + r.status + (r.status === 429 ? ' — limite do Mercado Livre' : ' — erro no lado do Mercado Livre');
      /* pedido de espera longo, ou que passa do prazo: sai agora dizendo quando voltar — insistir antes rearma o limite */
      if (n >= 3 || s > 300 || hora() + s * 1000 > c.limite) throw espera(dito, r.status, r.ra);
      n++; await dorme(s * 1000);
    }
  }
  const recusa = (r, oque) => { const j = jsonDe(r.buf), txt = j && (j.message || j.error) ? [j.error, j.message, j.code].filter(Boolean).join(': ') : String(r.buf).slice(0, 300); return falha((r.status === 401 || r.status === 403 ? 'sem_permissao_' : r.status === 410 ? 'lote_expirou_' : oque) + r.status, txt, { status_ml: r.status }); };

  async function pedirLote(c, nome, filtros) {
    if (c.reg[nome]) return;
    const r = await chamar(c, 'POST', '/archives', { process_name: c.processo, process_version: c.versao, body: c.corpo || Object.assign({ site: 'MLB', start: c.inicio, end: c.fim, type_of_receipt: ['NFE'], file_types: ['xml'] }, filtros) });
    if (!r.ok) throw recusa(r, 'pedido_do_lote_');
    const id = String((jsonDe(r.buf) || {}).archive_id || ''); if (!/^[\w-]{6,80}$/.test(id)) throw falha('lote_sem_numero', 'o Mercado Livre aceitou o pedido mas não disse o número dele', { status_ml: r.status });
    c.reg[nome] = id; mexer((j) => { j.pedidos[c.chave] = c.reg; });
  }
  async function buscarLote(c, nome) {
    const fim = '?process_name=' + c.processo + '&version=' + c.versao, base = '/archives/' + encodeURIComponent(c.reg[nome]);
    for (let n = 0; ; n++) {
      const r = await chamar(c, 'GET', base + fim); if (!r.ok) throw recusa(r, 'lote_');
      const j = jsonDe(r.buf) || {}, st = String(j.status || '');
      if (st === 'EMPTY') return { zips: [], pela_metade: j.partial === true };
      if (st === 'READY') {
        const ids = Array.isArray(j.zip_ids) ? j.zip_ids.map(Number) : []; if (!ids.length || ids.length > MAX_ZIPS || !ids.every((x) => Number.isSafeInteger(x) && x > 0)) throw falha('lote_sem_arquivo', 'o Mercado Livre disse que está pronto, mas não disse qual arquivo baixar');
        const zips = []; for (const z of [...new Set(ids)]) { const b = await chamar(c, 'GET', base + '/download' + fim + '&zip_id=' + z); if (!b.ok) throw recusa(b, 'lote_'); if (b.buf.subarray(0, 2).toString('latin1') !== 'PK') throw falha('lote_nao_veio_zip', String(b.buf).slice(0, 300)); zips.push(b.buf); }
        return { zips, pela_metade: j.partial === true };
      }
      if (st !== 'PROCESSING') throw falha(st === 'FAILED' ? 'lote_falhou' : st === 'UNAVAILABLE' ? 'lote_indisponivel' : 'lote_estado_desconhecido', st === 'FAILED' ? 'o Mercado Livre não conseguiu preparar o arquivo das notas' : st === 'UNAVAILABLE' ? 'o arquivo das notas não está disponível no Mercado Livre' : 'estado: ' + (st || 'nenhum'));
      const ms = ESPERAS_S[Math.min(n, ESPERAS_S.length - 1)] * 1000;
      const idade = hora() - c.reg.em; if (idade > DEMORA_MS) throw falha('lote_demorou', 'o Mercado Livre passou de 3 horas sem entregar o arquivo das notas; a próxima tentativa pede outro');
      if (hora() + ms > c.limite) throw espera('o Mercado Livre ainda está preparando o arquivo das notas (pedido há ' + Math.max(1, Math.round(idade / 60000)) + ' min); a próxima tentativa continua no mesmo pedido');
      await dorme(ms);
    }
  }

  /* os XMLs de dentro dos zips de um pedido → notas e eventos; o que não deu pra ler é CONTADO, nunca some */
  function abrir(lote, soma, cte) {
    const r = { notas: [], eventos: [], ruins: 0, formas: {}, docs: [], ctes: 0, eventos_cte: 0 };
    for (const b of lote.zips) {
      let es; try { es = new (require('adm-zip'))(b).getEntries(); } catch (e) { throw falha('zip_ilegivel', String((e && e.message) || e)); }
      for (const e of es) {
        if (e.isDirectory) continue;
        const inteiro = String(e.entryName), nome = inteiro.split(/[\\/]/).pop(), pasta = inteiro.split(/[\\/]/).slice(0, -1).filter((x) => x && x !== '.' && x !== '..').join('/');
        const forma = inteiro.replace(new RegExp(CHAVE, 'g'), '{chave}').replace(/\d+/g, '{n}').slice(0, 120); if (r.formas[forma] || Object.keys(r.formas).length < 12) r.formas[forma] = (r.formas[forma] || 0) + 1;
        if (/\.zip$/i.test(nome)) { r.ruins++; continue; }
        if (!/\.xml$/i.test(nome) || /^\._/.test(nome)) continue;   /* (o que não é nota: índice, pdf) */
        /* o adm-zip não acusa a conta de conferência errada, e daqui sai um zip novo: conferida aqui, senão a nota corrompida chegava inteira no DRE */
        let x = null; try { const cru = e.getCompressedData(); x = e.header.flags & 1 ? null : e.header.method === 0 ? (cru.length <= MAX_XML ? cru : null) : e.header.method === 8 ? zlib.inflateRawSync(cru, { maxOutputLength: MAX_XML }) : null; if (x && zlib.crc32(x) !== e.header.crc >>> 0) x = null; } catch (er) { x = null; }
        if (!x) { r.ruins++; continue; }
        soma.bytes += x.length; if (soma.bytes > MAX_ABERTO) throw falha('lote_grande_demais', 'as notas deste período não cabem numa leitura: peça menos dias');
        const t = x.toString('utf8');
        /* 30/12 — no pedido de CT-e: o CT-e e o evento dele saem como vieram (a pasta também); pediu CT-e e veio outra coisa, é contado, não some */
        if (cte) { const ev = /<(?:[\w.-]+:)?(?:procEventoCTe|eventoCTe)[\s>]/.test(t); if (!ev && !/<(?:[\w.-]+:)?infCte[\s>]/.test(t)) { r.ruins++; continue; } r[ev ? 'eventos_cte' : 'ctes']++; r.docs.push({ caminho: 'CT-e/' + (lote.zips.indexOf(b) + 1) + '/' + (pasta ? pasta + '/' : '') + nome, xml: x }); continue; }
        if (/<(?:[\w.-]+:)?infNFe[\s>]/.test(t)) {   /* (com ou sem o prefixo do namespace, como lib/dre-xml) */
          const doNome = (NO_NOME.exec(nome) || [])[0], doXml = (NO_XML.exec(t) || [])[1], chave = doNome || doXml; if (!chave) { r.ruins++; continue; }
          /* `certa`: o nome e o XML dizem a mesma nota. A que não bate segue adiante com o nome dela (quem lê acusa), mas não decide nada sobre outra (Codex #2124) */
          r.notas.push({ pasta, chave, certa: doXml === chave, xml: x, texto: t, id: (ID_NO_NOME.exec(nome) || [])[1] || '0' });
        } else if (/<(?:[\w.-]+:)?(?:procEventoNFe|evento|retEvento)[\s>]/.test(t)) r.eventos.push({ nome, xml: x });
        else if (!/<(?:[\w.-]+:)?(?:procInutNFe|inutNFe|infCte|infMDFe)[\s>]/.test(t)) r.ruins++;   /* (inutilização e conhecimento de frete não são nota) */
      }
    }
    return r;
  }
  const soTransferencia = (t) => { const l = [...t.matchAll(/<(?:[\w.-]+:)?CFOP>\s*(\d{4})\s*<\//g)].map((m) => m[1].slice(1)); return l.length > 0 && l.every((x) => CFOP_FORA.has(x)); };

  async function baixar(o) {
    const chave = [o.empresa, o.de, o.ate].join('|'), j = ler(), velho = j.pedidos[chave], esquecer = () => mexer((k) => { delete k.pedidos[chave]; });
    const c = { chave, token: o.token, renovar: o.renovar, renovou: false, limite: hora() + (o.prazoMs || PRAZO_MS), reg: null, inicio: iso(inicioDo(o.de)), fim: null, processo: PROCESSO, versao: VERSAO };
    try {
      const ultimo = inicioDo(o.ate, 1) - 1000, idade = velho ? hora() - velho.em : 0;   /* o último segundo do período; o dia de hoje ainda não acabou: até agora */
      const serve = velho && idade >= 0 && idade < (velho.fim === iso(ultimo) ? GUARDADO_MS : hora() <= ultimo ? DEMORA_MS : 0);
      c.reg = serve ? velho : { em: hora(), fim: iso(Math.max(inicioDo(o.de), Math.min(ultimo, hora()))) }; c.fim = c.reg.fim;
      /* os dois são pedidos juntos: o ML prepara um enquanto se espera o outro */
      await pedirLote(c, 'todas', { status: ['authorized'] }); await pedirLote(c, 'canceladas', { status: ['canceled'] });
      const soma = { bytes: 0 }, loteT = await buscarLote(c, 'todas'), T = abrir(loteT, soma), loteC = await buscarLote(c, 'canceladas'), C = abrir(loteC, soma); let F = { notas: [], eventos: [], ruins: 0, formas: {} };
      if (o.separar && T.notas.some((n) => o.separar(n.texto))) {
        await pedirLote(c, 'fora', { status: ['authorized'], fiscal_data_transaction_type: NAO_E_VENDA }); const lote = await buscarLote(c, 'fora'); F = abrir(lote, soma);
        /* pela metade, ou com uma nota em que o nome não é o de dentro (Codex #2124), não dá pra saber qual é simbólica: ela iria pro Bling como venda. Melhor nada */
        if (lote.pela_metade || F.ruins || F.notas.some((n) => !n.certa)) throw falha('lote_parcial', 'o Mercado Livre mandou só uma parte da lista de transferências e simbólicas');
      }
      const certas = (l) => new Set(l.notas.filter((n) => n.certa).map((n) => n.chave)), fora = certas(F), canceladas = certas(C), sai = new (require('adm-zip'))(), foi = new Set(), conta = { autorizadas: 0, fora: 0, fora_pelo_cfop: 0, canceladas: 0, eventos: 0 };
      const poe = (pasta, n, qual) => { const k = [qual, n.chave, n.id].join('|'); if (foi.has(k)) return; foi.add(k); conta[qual]++; sai.addFile(pasta + '/' + (n.pasta ? n.pasta + '/' : '') + n.id + '_' + n.chave + '-procNFe.xml', n.xml); };
      /* (a que foi cancelada entre um pedido e o outro vem nos dois: vale a cancelada) */
      for (const n of T.notas) if (canceladas.has(n.chave)) continue; else if (fora.has(n.chave)) poe(PASTA_FORA, n, 'fora'); else if (o.separar && o.separar(n.texto) && soTransferencia(n.texto)) poe(PASTA_CFOP, n, 'fora_pelo_cfop'); else poe('Autorizadas', n, 'autorizadas');
      /* a cancelada de transferência fica nas duas: a conferência a ignora, como ignora a que vale, e o DRE vê a pasta Canceladas */
      for (const n of C.notas) poe((soTransferencia(n.texto) ? PASTA_CFOP + '/' : '') + 'Canceladas', n, 'canceladas');
      [T, C].forEach((l, i) => l.eventos.forEach((e, k) => { conta.eventos++; sai.addFile('Eventos/' + (i ? 'c' : 'a') + (k + 1) + '-evento.xml', e.xml); }));
      const ruins = T.ruins + C.ruins, metade = loteT.pela_metade || loteC.pela_metade, parcial = metade ? 'o Mercado Livre mandou só uma parte das notas deste período' : ruins ? ruins + (ruins === 1 ? ' arquivo do Mercado Livre não abriu' : ' arquivos do Mercado Livre não abriram') : null;
      const formas = {}; for (const l of [T, C, F]) for (const k of Object.keys(l.formas)) formas[k] = (formas[k] || 0) + l.formas[k];
      mexer((k) => { delete k.pedidos[chave]; k.ultimo[o.empresa] = Object.assign({ em: new Date(hora()).toISOString(), de: o.de, ate: o.ate, parcial, nao_abriram: ruins, como_veio: formas }, conta); });
      return { buf: sai.toBuffer(), parcial };
    } catch (e) {
      if (!e || !e.saida) throw e;
      /* o que passa sozinho continua no mesmo pedido; o resto (falhou, expirou, sumiu, veio torto) recomeça do zero na próxima */
      if (e.saida.resultado !== 'transitorio_tente_de_novo') esquecer();
      return e.saida;
    }
  }
  const ehDia8 = (d) => typeof d === 'string' && /^20\d\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(d);
  async function baixarCte(o) {
    const chave = ['cte', o.empresa, o.de, o.ate].join('|'), velho = ler().pedidos[chave], esquecer = () => mexer((k) => { delete k.pedidos[chave]; });
    const c = { chave, token: o.token, renovar: o.renovar, renovou: false, limite: hora() + (o.prazoMs || PRAZO_MS), reg: null, processo: PROCESSO_CTE, versao: VERSAO_CTE, corpo: { date_from: o.de, date_to: o.ate, file_types: ['xml'], simple_folder: 'true' } };
    try {
      if (!ehDia8(o.de) || !ehDia8(o.ate) || o.de > o.ate) throw falha('periodo_invalido', 'o período dos CT-e não é uma data');
      /* o pedido de um período que ainda não tinha acabado só serve enquanto o ML prepara: pronto, ele não tem o que veio depois */
      const idade = velho ? hora() - velho.em : -1, serve = velho && idade >= 0 && idade < (velho.fechado ? GUARDADO_MS : DEMORA_MS);
      c.reg = serve ? velho : { em: hora(), fechado: hora() >= inicioDo(o.ate, 1) };
      await pedirLote(c, 'cte'); const lote = await buscarLote(c, 'cte'), A = abrir(lote, { bytes: 0 }, true), sai = new (require('adm-zip'))(), foi = new Set();
      for (const d of A.docs) { if (foi.has(d.caminho)) continue; foi.add(d.caminho); sai.addFile(d.caminho, d.xml); }
      const parcial = lote.pela_metade ? 'o Mercado Livre mandou só uma parte dos CT-e deste período' : A.ruins ? A.ruins + (A.ruins === 1 ? ' arquivo de CT-e do Mercado Livre não abriu' : ' arquivos de CT-e do Mercado Livre não abriram') : null;
      mexer((k) => { delete k.pedidos[c.chave]; k.ultimo['cte|' + o.empresa] = { em: new Date(hora()).toISOString(), de: o.de, ate: o.ate, parcial, ctes: A.ctes, eventos: A.eventos_cte, nao_abriram: A.ruins, como_veio: A.formas }; });
      return { buf: sai.toBuffer(), parcial };
    } catch (e) {
      const s = e && e.saida; if (!s) throw e;
      if (s.resultado !== 'transitorio_tente_de_novo') esquecer();   /* (como nas notas: só o que passa sozinho continua no mesmo pedido) */
      return s;
    }
  }
  return { baixar, baixarCte, ultimo: (empresa) => ler().ultimo[empresa] || null, ultimoCte: (empresa) => ler().ultimo['cte|' + empresa] || null };
}
module.exports = { criar, NAO_E_VENDA, PRAZO_MS, DEMORA_MS, PROCESSO_CTE, VERSAO_CTE };
