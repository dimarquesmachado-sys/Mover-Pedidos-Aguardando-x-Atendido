'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O FINANCEIRO DA EMPRESA — as rotas do arquivo (25/12/2026 — F1 de docs/NORTE-FINANCAS.md). Chamada por lib/checkout/rotas-dre DEPOIS da guarda dela
   (só admin, só empresa com DRE): sozinha não confere sessão. A tela: <prefixo>/financas (lib/checkout/painel/financas). Quem guarda é lib/financas-arquivo.

     GET  <prefixo>/financas-ler?ano=AAAA&esperando=F1,F2   (sem ano: o de agora; esperando: estes, de qualquer ano, em `esperados`) { ok, ano, anos, hoje, origens, tipos, docs, quadro, tirados, magalu } | 400 | 500
          magalu: o que o relatório de vendas do portal já pôs no cofre (lib/magalu-relatorio-portal), { erro }, ou null
          fotos: os ids das que esperam leitura, de qualquer ano (quem lê é o navegador: public/comum/leitor-de-foto)
          empresas: as outras com Financeiro, { id, nome, prefixo }; suspeitos: os que parecem ser de outra, de qualquer ano
          docs: os do ano, os sem mês e os da empresa (sem o sha); tirados: os escondidos, pra voltar
     POST <prefixo>/financas-enviar   o corpo é UM arquivo cru, até 40 MB; no header x-financas, em JSON com encodeURIComponent: { nome }
          → { ok, arquivos: [{ nome, situacao: 'guardado' | 'ja' | 'recusado', id?, de?, ate?, origem?, tipo?, avisos?, erro? }], vendas: { novas, mudaram } (só quando entrou relatório de vendas do Magalu) | null } | 400 | 413 | 500
          O .zip é ABERTO: cada arquivo de dentro entra sozinho, no mês dele (até 400, e 25 MB cada). Zip dentro de zip não se abre.
          (27/12) o que parece ser de OUTRA empresa entra à parte, com `outra: { id, nome, como }`: não conta no quadro nem nas vendas até a pessoa resolver. { nome, daqui: true, ficha? } no
          header = a pessoa já disse que é desta (é assim que o arquivo mandado de lá chega); a ficha é o que ela escreveu no ✏️ de lá, e entra junto, na mesma chamada
     POST <prefixo>/financas-mudar    { id, rev, acao: 'mudar' | 'tirar' | 'voltar' | 'daqui' | 'mandar', de?, ate?, geral?, origem?, tipo?, obs?, para? } → { ok, doc } | 400 | 404 | 409 | 500
          'mandar' (para = a empresa certa): só esconde aqui depois de VER o arquivo guardado lá. Quem leva é a tela, com o login que a pessoa tem na outra: a rota desta
          empresa não grava na outra (cada empresa tem o login dela)
     POST <prefixo>/financas-foto     (29/12) { id, texto, certeza, parcial? } | { id, falhou: true }   o que o navegador leu na foto ou no PDF escaneado (lib/financas-foto, lib/financas-arquivo › daFoto) → { ok, doc } | 400 | 404 | 500
     GET  <prefixo>/financas-arquivo?id=F1   o arquivo, pra baixar | 404 | 500
     GET  <prefixo>/financas-consulta?ano=AAAA | ?mes=AAAA-MM[&linhas=1[&pagina=N][&pedido=N]], e [&arquivos=N] nos dois   (26/12, F3) o que o conector de leitura vê: de quem é, o que é e de que mês é cada arquivo, com o nome e a
          observação (`docs`, uma página por vez; `total_docs`); no mês, em `notas`, as notas de serviço do Magalu lidas por dentro (total, pedidos e, com linhas=1, cada linha: dia, pedido, valor, uma página por vez).
          Não grava nada, nem dispara leitura
     GET  <prefixo>/financas-repasse-tiktok[?ano=AAAA]   (29/12, F6) lib/financas-repasse-tiktok › resumo, e { faltam, contas }, como a da Shopee; e `sem_pagamento` (30/12): as vendas antigas sem pagamento e as compensações, do ano (lib/tiktok-sem-pagamento › ler)
     GET  <prefixo>/financas-carteira-shopee[?ano=AAAA]   (28/12, F6) lib/financas-carteira-shopee › resumo, e { faltam (extratos por ler), contas (os nomes) }
     GET  <prefixo>/financas-movimento?ano=AAAA   (27/12, F2) os extratos lidos por dentro (lib/financas-movimento), por conta: { ok, ano, faltam, fora: [{ id, nome, porque }],
          contas: [{ conta, nome, numero, meses: [{ mes, entrou, saiu, quantas, inicial, final, de, ate, avisos }] }] } — em centavos. faltam > 0: ainda está lendo, pergunte de novo
          juntas (com duas contas ou mais): { meses: [{ mes, entrou, saiu, faltam: [conta] }], casadas, sozinhos, esperam } — o caixa sem o que foi de uma conta própria pra outra (lib/financas-transferencias)
          ?conta=…&numero=…&mes=AAAA-MM → { ok, mes, linhas: [{ dia, historico, detalhe, doc, valor, t? }] } | 400 | 404. Tem nome de cliente: só aqui, na tela do admin
          ?conta=todas&mes=AAAA-MM → as linhas do que é de fora, de todas as contas (com `conta`)
     GET  <prefixo>/financas-baixar?mes=AAAA-MM | ?ano=AAAA   o .zip do mês (ou do ano), em pastas por origem, até 60 MB | 400 | 404 (nada guardado) | 413 | 500
   O log diz quem subiu e quantos: nunca o nome do arquivo.
   ───────────────────────────────────────────────────────────────────────────── */
const AdmZip = require('adm-zip');
const F = require('../financas-arquivo');
const lerIsolado = require('../leitor-isolado').criar({ modulo: require.resolve('../financas-arquivo'), funcao: 'preparar' });
/* 26/12: o arquivo é lido numa linha separada (lib/leitor-isolado). O que passa do prazo ou da memória entra pelo nome, com o aviso: nada do que a pessoa mandou se perde */
async function preparar(pedido) { const x = await lerIsolado(pedido); if (x.ok) return x.r; if (x.motivo === 'ocupado') return { ok: false, ocupado: true, cheio: x.cheio === true, erro: 'o servidor está lendo outros arquivos agora: mande este de novo daqui a pouco' }; console.warn('[FINANÇAS] um arquivo não foi lido por dentro (' + x.motivo + ')'); return F.preparar(Object.assign({}, pedido, { semLer: true })); }
/* a nota de serviço do Magalu, linha por linha, também numa linha separada */
const notaIsolada = require('../leitor-isolado').criar({ modulo: require.resolve('../financas-arquivo'), funcao: 'notaDeServico' }), MAX_NOTAS = 40;
const MOV = require('../financas-movimento'), movIsolado = require('../leitor-isolado').criar({ modulo: require.resolve('../financas-movimento'), funcao: 'lerArquivo' });
const TRANSF = require('../financas-transferencias'), CS = require('../financas-carteira-shopee'), TKP = require('../tiktok-pagamentos'), RT = require('../financas-repasse-tiktok'), SPG = require('../tiktok-sem-pagamento'), API = require('../financas-mp-api');
const { raizDe } = require('../dre-notas');
const CF = require('../conector-leitura-financas');   /* (o corte das linhas em páginas) */
const DA = require('../dre-anexos');
const MRP = require('../magalu-relatorio-portal');
const { recusaCsrf } = require('../http/acao-segura');
/* o servidor tem 512 MB pra tudo. O zip de saída é montado na memória (os arquivos + o zip pronto): 60 MB de arquivos custam uns 130 MB no pico, e sem
   compressão (PDF e foto já são comprimidos: comprimir de novo só gastava memória e tempo — Codex #1796). Passou disso: mês a mês, ou arquivo por arquivo */
const MAX_ENVIO = 40 * 1024 * 1024, MAX_NO_ZIP = 400, MAX_ABERTO = 300 * 1024 * 1024, MAX_BAIXAR = 60 * 1024 * 1024;
const ESPERA_BOOT = 90 * 1000, ESPERA_DE_NOVO = 15 * 60 * 1000;
const paraFora = (d) => { const x = Object.assign({}, d); delete x.sha; delete x.marca; return x; };
const nomeNoHeader = (curto, nome) => 'attachment; filename="' + curto + "\"; filename*=UTF-8''" + encodeURIComponent(nome).replace(/['()*]/g, (x) => '%' + x.charCodeAt(0).toString(16).toUpperCase());

/* as empresas deste servidor, cada uma posta aqui pela sua própria montagem: { id, nome, prefixo, dir, ligada, cnpj(), razao() } */
const CASAS = new Map();
const semSufixo = (r) => String(r || '').replace(/\b(ltda|eireli|me|epp|s\.?\/?a)\b\.?/gi, ' ').replace(/[\d./-]+/g, ' ').trim();
function paraReconhecer() {
  return [...CASAS.values()].map((c) => { let curto = '', cnpj = null, razao = null; try { curto = require('./config-empresa').configCheckout(c.id).nomeCurto || ''; } catch (e) { curto = ''; } try { cnpj = c.cnpj(); razao = c.razao(); } catch (e) { /* sem o cadastro: fica o nome */ }
    return { id: c.id, raiz: raizDe(cnpj), nomes: [c.nome, semSufixo(razao)].filter(Boolean), curtos: [...new Set([c.id, curto].filter(Boolean))] }; });
}
const COMO = { cnpj: 'o CNPJ de dentro é dela', dentro: 'o nome dela está dentro', nome: 'o nome do arquivo diz', pedidos: 'os pedidos são dela' };

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'CACHE_DIR', 'agora', 'mesDeAgora']) if (!o || !o[n]) throw new Error('rotas-financas: falta ' + n);
  const { prefixo, json, readBody, CACHE_DIR, agora, mesDeAgora } = o;
  const [LER, ENVIAR, MUDAR, ARQUIVO, BAIXAR, CONSULTA, MOVIMENTO, SHOPEE, TIKTOK, FOTO] = ['/financas-ler', '/financas-enviar', '/financas-mudar', '/financas-arquivo', '/financas-baixar', '/financas-consulta', '/financas-movimento', '/financas-carteira-shopee', '/financas-repasse-tiktok', '/financas-foto'].map((r) => prefixo + r);
  let enviando = false; const movimento = MOV.criar({ pasta: () => F.pasta(CACHE_DIR), ler: movIsolado, conteudo: (id) => F.conteudo(CACHE_DIR, id) });
  const eu = o.casa ? o.casa.id : null; if (o.casa) CASAS.set(eu, Object.assign({ prefixo, dir: CACHE_DIR, ligada: !!o.empresa }, o.casa));
  const outrasCasas = () => [...CASAS.values()].filter((c) => c.id !== eu && c.ligada && c.dir !== CACHE_DIR), nomeDaCasa = (id) => (CASAS.get(id) || {}).nome || id;
  const comOutra = (d) => (d.outra ? Object.assign({}, d, { outra: { id: d.outra.id, nome: nomeDaCasa(d.outra.id), como: COMO[d.outra.como] || '' } }) : d);
  /* de que loja são os pedidos do Magalu que o arquivo cita. Quem prova é a API do Magalu, que é de cada loja. Pedido que está aqui só por RELATÓRIO não prova que o arquivo é
     daqui: pode ter sido este mesmo arquivo, subido na loja errada, que o pôs (Codex #2141). Na outra, sem nada aqui, é indício. Senão, não se sabe (undefined): vale o nome */
  function dosPedidos(codigos) {
    if (!eu || !codigos || !codigos.length) return undefined;
    try {
      const { configCheckout } = require('./config-empresa'), { criarCofre, confirmado } = require('../magalu-financeiro-cofre'), cofre = criarCofre();
      const tem = [...CASAS.keys()].map((id) => { const loja = configCheckout(id).loja; return { id, l: codigos.map((c) => cofre.ler(loja, c)).filter(Boolean) }; }).filter((x) => x.l.length), daApi = tem.filter((x) => x.l.some(confirmado));
      if (daApi.length) return daApi.length > 1 ? undefined : daApi[0].id === eu ? null : { id: daApi[0].id, como: 'pedidos' };
      return tem.length === 1 && tem[0].id !== eu ? { id: tem[0].id, como: 'pedidos' } : undefined;
    } catch (e) { return undefined; }
  }
  /* → { outra } | null (o servidor estava lendo outro arquivo, ou este ainda não foi lido por dentro: tenta depois) */
  async function olhar(d, conteudo) { const p = await preparar({ nome: d.veio_como || d.nome, conteudo, eu, empresas: paraReconhecer() }); if (!p.ok) return p.ocupado ? null : { outra: null }; if (p.semLer && F.porLer(d)) return null; const q = dosPedidos(p.pedidos); return { outra: q === undefined ? p.outra : q }; }
  /* (25/12) o relatório de vendas do Magalu que foi subido aqui vira valor por pedido no COFRE (lib/magalu-financeiro-cofre), de onde o histórico, a calculadora e
     os agentes leem. Roda a cada envio e ao abrir a tela; sem arquivo novo, não faz nada. O arquivo já está guardado: falhar aqui não derruba o envio */
  /* `viu`: recebe quantas vendas entraram e quantas mudaram nesta leitura (a mensagem do envio) */
  function lerMagalu(viu) {
    if (!o.empresa) return null;
    try {
      const loja = require('./config-empresa').configCheckout(o.empresa).loja, l = F.lista(CACHE_DIR); if (!l.ok) return { erro: l.erro };
      const r = MRP.carregar({ empresa: loja, outras: require('../empresas').lista().filter((x) => x !== loja), docs: l.docs, conteudo: (id) => F.conteudo(CACHE_DIR, id), cofre: require('../magalu-financeiro-cofre').criarCofre() });
      if (r.ok && r.mudou && r.estado) console.log('[FINANÇAS] ' + prefixo + ': relatório do Magalu no cofre — ' + r.estado.pedidos + ' pedidos, ' + r.estado.nao_fecham + ' que não fecham, ' + r.estado.recusados.length + ' arquivos recusados');
      if (r.ok && r.vendas && viu) viu(r.vendas);
      return r.ok ? r.estado : { erro: r.erro };
    } catch (e) { return { erro: String((e && e.message) || e).slice(0, 200) }; }
  }

  /* a tela só mostra o pedido, o dia e a diferença: os valores de cada um ficam pra consulta do conector */
  const praTela = (m) => (m && m.quais ? Object.assign({}, m, { quais: m.quais.slice(0, 200).map((x) => ({ codigo: x.codigo, dia: x.dia, falta: x.falta })) }) : m);
  /* quando a leitura melhora (VERSAO), o que já está guardado é lido de novo sozinho pouco depois do deploy, sem ninguém abrir a tela */
  if (o.empresa) { const tm = setTimeout(lerMagalu, 45000); if (tm.unref) tm.unref(); }
  /* (30/12) o extrato do Mercado Pago que entra sozinho (lib/financas-mp-api) pergunta aqui se o mês já veio inteiro por um PDF: { inicial, final }, null, ou 'lendo' */
  async function pdfDoMes(mes) {
    const l = F.lista(CACHE_DIR); if (!l.ok) throw new Error(l.erro); const { lidos, faltam } = await movimento.ler(l.docs.filter((d) => d.origem === 'mercado-pago' && d.ext === 'pdf' && F.cobre(d, mes))); if (faltam) return 'lendo';
    const m = MOV.juntar(lidos).filter((c) => c.conta === 'mercado-pago').flatMap((c) => c.meses).find((x) => MOV.mesInteiro(x) && x.mes === mes); return m ? { inicial: m.inicial, final: m.final } : null;
  }
  if (o.empresa && eu) try { API.ligar({ loja: require('./config-empresa').configCheckout(o.empresa).loja, dir: CACHE_DIR, inteiro: pdfDoMes, guardou: () => avisar() }); } catch (e) { console.log('[FINANÇAS] ' + prefixo + ': sem o extrato do Mercado Pago pela API (' + String((e && e.message) || e).slice(0, 80) + ')'); }
  /* (30/12) e o do Banco do Brasil (lib/financas-bb-api): de que contas são os PDFs que já estão aqui, e os meses que eles trazem inteiros */
  async function contasDoBanco() {
    const l = F.lista(CACHE_DIR); if (!l.ok) throw new Error(l.erro); const { lidos, faltam } = await movimento.ler(l.docs.filter((d) => d.origem === 'banco-do-brasil' && d.ext === 'pdf')); if (faltam) return 'lendo';
    const contas = MOV.juntar(lidos).filter((c) => c.conta === 'banco-do-brasil'); return { numeros: contas.map((c) => c.numero), inteiros: Object.fromEntries(contas.map((c) => [c.numero, c.meses.filter(MOV.mesInteiro).map((m) => ({ mes: m.mes, inicial: m.inicial, final: m.final }))])) };
  }
  if (o.empresa && eu) try { require('../financas-bb-api').ligar({ loja: require('./config-empresa').configCheckout(o.empresa).loja, dir: CACHE_DIR, contas: contasDoBanco, guardou: () => avisar() }); } catch (e) { console.log('[FINANÇAS] ' + prefixo + ': sem o extrato do banco pela API (' + String((e && e.message) || e).slice(0, 80) + ')'); }
  /* (26/12) o arquivo que ficou "Outro · Outro, sem mês" e a leitura de agora reconhece se acerta sozinho ao abrir a tela. Falhar aqui não impede a tela */
  let acertando = null;   /* (a tela aberta duas vezes ao mesmo tempo faz a leitura uma vez só — Codex #2042) */
  const acertar = () => acertando || (acertando = acertarJa().finally(() => { acertando = null; }));
  /* (27/12) não espera ninguém abrir a tela: roda pouco depois do deploy, com o servidor leve, e volta a tentar de tempo em tempo enquanto houver arquivo que não deu pra ler */
  let marcado = null; const maisTarde = (ms) => { if (!o.empresa || marcado) return; marcado = (o.agendar || setTimeout)(() => { marcado = null; return acertar().then(verEmpresas); }, ms); if (marcado && marcado.unref) marcado.unref(); };
  maisTarde(ESPERA_BOOT);
  /* (27/12) o que já estava guardado também é olhado: de que empresa é. Só aqui, na hora marcada: a tela não espera por isso */
  async function verEmpresas() {
    if (!eu || CASAS.size < 2) return;
    try { const n = await F.conferirEmpresa(CACHE_DIR, olhar); if (n) console.log('[FINANÇAS] ' + prefixo + ': ' + n + ' arquivo(s) guardado(s) mudaram de dono (o sistema leu de que empresa são)'); if (n) { avisar(); lerMagalu(); } } catch (e) { console.log('[FINANÇAS] ' + prefixo + ': não olhei de que empresa são os arquivos: ' + String((e && e.message) || e).slice(0, 120)); }
    if (F.quantosPorVer(CACHE_DIR)) maisTarde(ESPERA_DE_NOVO);
  }
  /* (27/12) quem lança a guia no DRE é avisado do que entrou ou mudou aqui (lib/checkout/rotas-dre-das) */
  const avisar = () => { if (o.aoMudar) o.aoMudar(); };
  async function acertarJa() { try { /* (01/01/2027, Codex #2713) a releitura sabe de que empresa é a tela, como o envio: sem isso a nota de serviço que a PRÓPRIA empresa emitiu virava despesa dela na releitura */
    const n = await F.reler(CACHE_DIR, agora(), (p) => preparar(eu ? Object.assign({}, p, { eu, empresas: paraReconhecer() }) : p)); if (n) avisar(); if (n) console.log('[FINANÇAS] ' + prefixo + ': ' + n + ' arquivo(s) guardado(s) sem dono foram reconhecidos'); } catch (e) { console.log('[FINANÇAS] ' + prefixo + ': não reli os arquivos sem dono: ' + String((e && e.message) || e).slice(0, 120)); } if (F.quantosPorLer(CACHE_DIR)) maisTarde(ESPERA_DE_NOVO); }

  async function um(nome, conteudo, quem, daqui, ficha) {
    const pedido = eu ? { nome, conteudo, eu, empresas: paraReconhecer() } : { nome, conteudo }; let p = await preparar(pedido);
    if (p.cheio) p = await F.preparar(Object.assign({}, pedido, { semLer: 'depois' }));   /* (28/12) a memória do servidor não dava: guarda pelo nome, e a leitura é feita sozinha depois */
    if (!p.ok) return { nome, situacao: 'recusado', erro: p.erro };
    if (eu) { const q = dosPedidos(p.pedidos); if (q !== undefined) p.outra = q; p.vista = p.semLer ? 0 : F.VISTA; }
    let g = F.guardar(CACHE_DIR, p, conteudo, quem, agora());
    /* a pessoa disse que é daqui: o que estava tirado, ou à parte, volta a valer */
    if (daqui && g.ok) for (const [acao, falta] of [['voltar', (d) => d.tirado], ['daqui', (d) => !d.daqui]]) if (g.ok && falta(g.doc)) g = Object.assign({}, g, F.mudar(CACHE_DIR, { id: g.doc.id, rev: g.doc.rev, acao }, quem, agora()));
    /* o que ela escreveu lá vale aqui, tenha o arquivo acabado de entrar ou não: a tentativa que parou no meio termina na próxima (Codex #2141). Observação vazia não apaga a que há aqui */
    if (ficha && g.ok) g = Object.assign({}, g, F.mudar(CACHE_DIR, Object.assign({}, ficha, { id: g.doc.id, rev: g.doc.rev, acao: 'mudar', obs: ficha.obs || g.doc.obs }), quem, agora()));
    if (!g.ok) return { nome, situacao: 'recusado', erro: g.erro, parar: g.status === 500 };
    return { nome: g.doc.nome, situacao: g.ja ? 'ja' : 'guardado', id: g.doc.id, de: g.doc.de, ate: g.doc.ate, origem: g.doc.origem, tipo: g.doc.tipo, avisos: g.ja ? [] : g.doc.avisos, tirado: g.ja && !!g.doc.tirado, outra: comOutra(g.doc).outra, ...(F.vaiLer(g.doc) ? { vai_ler: true } : {}) };
  }
  /* os arquivos de dentro do zip, um a um; o que não abre é dito, e o resto entra */
  async function doZip(conteudo, quem) {
    let entradas; try { entradas = new AdmZip(conteudo).getEntries().filter((e) => !e.isDirectory); } catch (e) { return { erro: 'o zip não abriu' }; }
    const uteis = entradas.filter((e) => { const b = e.entryName.split('/'); return !b.some((x) => x.startsWith('.') || x === '__MACOSX') && b[b.length - 1] !== 'LISTA.txt'; });   /* (LISTA.txt: o índice do pacote que o Claude montou) */
    if (uteis.length > MAX_NO_ZIP) return { erro: 'o zip tem ' + uteis.length + ' arquivos: mande até ' + MAX_NO_ZIP + ' por vez' };
    if (uteis.reduce((s, e) => s + e.header.size, 0) > MAX_ABERTO) return { erro: 'o zip aberto passa de 300 MB: divida em dois' };
    const saida = [];
    for (const e of uteis) {
      const nome = e.entryName.split('/').pop();
      if (e.header.size > F.MAX_BYTES) { saida.push({ nome, situacao: 'recusado', erro: 'passa de 25 MB' }); continue; }
      let b; try { b = e.getData(); } catch (x) { b = null; }
      if (!b || b.length !== e.header.size) { saida.push({ nome, situacao: 'recusado', erro: 'não abriu de dentro do zip' }); continue; }
      if (F.extensaoDe(b, nome) === 'zip') { saida.push({ nome, situacao: 'recusado', erro: 'zip dentro do zip: mande ele sozinho' }); continue; }
      const r = await um(nome, b, quem); saida.push(r); if (r.parar) break;
    }
    return { arquivos: saida };
  }

  /* a nota de serviço de um arquivo guardado → { total, pedidos, linhas? } ou { erro }: o que não deu pra ler diz por quê, nunca vira nota vazia */
  async function notaDe(d, junta) {
    const c = F.conteudo(CACHE_DIR, d.id); if (!c.ok) return { erro: c.erro };
    const x = await notaIsolada(c.buf); if (!x.ok) return { erro: x.motivo === 'ocupado' ? 'o servidor está lendo outros arquivos agora: tente de novo daqui a pouco' : 'não consegui ler este arquivo por dentro (' + x.motivo + ')' };
    if (!x.r) return { erro: 'este arquivo não é a planilha de nota de serviço do Magalu' };
    if (junta) junta.por(d.id, x.r.linhas);
    return { total: x.r.total, pedidos: x.r.pedidos, quantas_linhas: x.r.linhas.length };
  }

  /* as contas, com o que é de uma conta própria pra outra marcado: a tela e quem lança no DRE veem o mesmo */
  const euSou = () => (eu ? paraReconhecer().find((c) => c.id === eu) : null), casar = (contas) => TRANSF.casar(contas, euSou());
  async function rotas(req, res, urlObj, method, quem) {
    const p = urlObj.pathname, q = (k) => (urlObj.searchParams && urlObj.searchParams.get(k)) || '';
    if (p === LER && method === 'GET') {
      const pedido = urlObj.searchParams.get('ano'), hoje = mesDeAgora();
      if (pedido !== null && !/^20[2-9]\d$/.test(pedido)) { json(res, 400, { ok: false, erro: 'ano inválido' }); return true; }
      await acertar();
      if (eu && CASAS.size > 1 && F.quantosPorVer(CACHE_DIR)) maisTarde(ESPERA_BOOT);   /* o que a tela acabou de reconhecer: falta olhar de que empresa é, sem a pessoa esperar (Codex #2154) */
      const l = F.lista(CACHE_DIR); if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      const ano = pedido || hoje.slice(0, 4), vivos = l.docs.filter((d) => !d.tirado), doAno = (d) => d.de === null || (d.de.slice(0, 4) <= ano && ano <= d.ate.slice(0, 4));
      const anos = [...new Set(vivos.filter((d) => d.de).flatMap((d) => { const a = []; for (let y = +d.de.slice(0, 4); y <= +d.ate.slice(0, 4); y++) a.push(String(y)); return a; }).concat(hoje.slice(0, 4), ano))].sort();
      /* (28/12) `esperando`: os do envio que ainda não tinham sido lidos. Vêm de qualquer ano: o que foi reconhecido como de outro não está na lista deste (Codex #2346) */
      const esperando = new Set(String(q('esperando')).split(',').slice(0, MAX_NO_ZIP));
      json(res, 200, { ok: true, esperados: l.docs.filter((d) => esperando.has(d.id)).map(comOutra).map(paraFora), ano, anos, hoje, fotos: l.docs.filter(F.queFoto).map((d) => ({ id: d.id })), origens: F.ORIGENS, tipos: F.TIPOS, empresas: outrasCasas().map((c) => ({ id: c.id, nome: c.nome, prefixo: c.prefixo })), suspeitos: vivos.filter((d) => d.outra).map(comOutra).map(paraFora), docs: vivos.filter(doAno).map(comOutra).map(paraFora), quadro: F.quadro(l.docs, ano, hoje), tirados: l.docs.filter((d) => d.tirado).map((d) => (d.tirado.foi_pra ? Object.assign({}, d, { tirado: Object.assign({}, d.tirado, { nome: nomeDaCasa(d.tirado.foi_pra) }) }) : d)).map(paraFora), magalu: praTela(lerMagalu()) });
      return true;
    }
    if (p === CONSULTA && method === 'GET') {
      const mes = q('mes'), pedido = q('ano'), linhas = q('linhas') === '1', doPedido = q('pedido'), pagina = q('pagina') || '1', folha = q('arquivos') || '1', hoje = mesDeAgora();
      if ((mes && !F.ehMes(mes)) || (pedido && !/^20[2-9]\d$/.test(pedido)) || (mes && pedido) || (linhas && !mes) || !/^[1-9]\d{0,5}$/.test(pagina) || !/^[1-9]\d{0,4}$/.test(folha) || (doPedido && !/^\d{1,25}$/.test(doPedido)) || (!linhas && (doPedido || pagina !== '1'))) { json(res, 400, { ok: false, erro: 'diga o ano (AAAA) ou o mês (AAAA-MM); as linhas das notas (e a página, e o pedido), só de um mês' }); return true; }
      const l = F.lista(CACHE_DIR); if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      const ano = mes ? mes.slice(0, 4) : pedido || hoje.slice(0, 4), docs = [], notas = [], junta = linhas ? CF.juntador({ pedido: doPedido, pagina: +pagina }) : null;
      for (const d of l.docs.filter((x) => !x.tirado && (mes ? F.cobre(x, mes) : x.de === null || (x.de.slice(0, 4) <= ano && ano <= x.ate.slice(0, 4))))) {
        const x = { id: d.id, nome: d.nome, obs: d.obs || '', origem: d.origem, tipo: d.tipo, de: d.de, ate: d.ate, geral: d.geral, formato: d.ext, guardado_em: d.em, avisos: d.outra ? d.avisos.concat('parece ser da ' + nomeDaCasa(d.outra.id) + ' (' + COMO[d.outra.como] + '): não conta aqui até ser resolvido na tela') : d.avisos };
        if (mes && !d.outra && d.origem === 'magalu' && d.tipo === 'nfs' && d.ext === 'xlsx') notas.push(Object.assign({ id: d.id }, notas.length >= MAX_NOTAS ? { erro: 'são mais de ' + MAX_NOTAS + ' notas neste mês: esta não foi lida' } : await notaDe(d, junta)));
        docs.push(x);
      }
      const de = (+folha - 1) * CF.ARQUIVOS_POR_PAGINA;
      json(res, 200, { ok: true, ano, mes: mes || null, hoje, origens: F.ORIGENS, tipos: F.TIPOS, docs: docs.slice(de, de + CF.ARQUIVOS_POR_PAGINA), total_docs: docs.length, notas, linhas: junta ? junta.fim() : null, quadro: F.quadro(l.docs, ano, hoje).map((x) => ({ origem: x.origem, tipo: x.tipo, guardados: x.meses.map((m) => m.length), faltam: x.faltam })) });
      return true;
    }
    if (p === MOVIMENTO && method === 'GET') {
      const ano = q('ano'), mes = q('mes'); if (mes ? !F.ehMes(mes) || ano : !/^20[2-9]\d$/.test(ano)) { json(res, 400, { ok: false, erro: 'diga o ano, ou a conta e o mês' }); return true; }
      const l = F.lista(CACHE_DIR); if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      const { lidos, faltam } = await movimento.ler(l.docs), contas = casar(MOV.juntar(lidos)), juntas = eu && contas.length > 1 ? TRANSF.todas(contas) : [];
      if (mes) {
        if (q('conta') === 'todas') { const j = juntas.find((x) => x.mes === mes); json(res, j ? 200 : 404, j ? { ok: true, mes, linhas: j.linhas } : { ok: false, erro: 'não há extrato lido desse mês' }); return true; }
        const c = contas.find((x) => x.conta === q('conta') && x.numero === q('numero')), m = c && c.meses.find((x) => x.mes === mes); if (!m) { json(res, 404, { ok: false, erro: 'não há extrato lido desse mês' }); return true; }
        json(res, 200, { ok: true, mes, linhas: m.linhas }); return true;
      }
      /* o arquivo que não deu pra usar é dito, a não ser que o mês dele tenha vindo inteiro por outro DA MESMA CONTA. Sem saber de que conta ele é, a tela diz os dois (Codex #2174) */
      const inteiro = (origem, numero, m) => contas.some((c) => c.conta === origem && (numero === null || c.numero === numero) && c.meses.some((x) => x.mes === m && !x.avisos.length && x.ate && x.ate.slice(8) === String(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate())));
      const fora = lidos.filter((x) => !x.r || !x.r.fecha).map((x) => ({ x, d: l.docs.find((d) => d.id === x.id) })).filter(({ d }) => d.de === null || (d.de.slice(0, 4) <= ano && ano <= d.ate.slice(0, 4)))
        .map(({ x, d }) => { const sabe = !!(x.r && x.r.numero), veio = d.de !== null && d.de === d.ate && inteiro(sabe ? x.r.conta : d.origem, sabe ? x.r.numero : null, d.de); return veio && sabe ? null : { id: d.id, nome: d.nome, porque: x.erro + (veio ? '. ' + d.de.slice(5) + '/' + d.de.slice(0, 4) + ' já veio inteiro por outro arquivo: se este é o mesmo extrato, pode tirar da lista' : '') }; }).filter(Boolean);
      const doAno = juntas.filter((m) => m.mes.slice(0, 4) === ano).map((m) => ({ mes: m.mes, entrou: m.entrou, saiu: m.saiu, faltam: m.faltam }));
      json(res, 200, { ok: true, ano, faltam, fora, juntas: doAno.length ? Object.assign({ meses: doAno }, TRANSF.porOlhar(contas, ano)) : null,
        contas: contas.map((c) => ({ conta: c.conta, nome: F.ORIGENS[c.conta], numero: c.numero, meses: c.meses.filter((m) => m.mes.slice(0, 4) === ano).map((m) => { const y = Object.assign({}, m); delete y.linhas; return y; }) })).filter((c) => c.meses.length) }); return true;
    }
    /* 28/12 (F6): o dinheiro da Shopee, da carteira dela até o banco. O que a coleta da madrugada já guardou, e os extratos já lidos: aqui não se pergunta nada à Shopee nem se grava nada (o conector lê por aqui). Quem lê o extrato novo é a do movimento.
       29/12: a do TikTok é igual, com os pagamentos que ele diz que fez (lib/tiktok-pagamentos). A empresa sem TikTok não tem o que mostrar */
    if ((p === SHOPEE || p === TIKTOK) && method === 'GET') {
      const ano = q('ano') || mesDeAgora().slice(0, 4); if (!/^20[2-9]\d$/.test(ano)) { json(res, 400, { ok: false, erro: 'ano inválido' }); return true; }
      const P = p === TIKTOK ? RT : CS, loja = P === RT && o.empresa ? require('./config-empresa').configCheckout(o.empresa).loja : '', c = P === CS ? CS.ler(CACHE_DIR) : TKP.ler(loja); if (!c.ok) { json(res, 500, { ok: false, erro: c.erro }); return true; }
      const l = F.lista(CACHE_DIR); if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      const { lidos, faltam } = await movimento.ler(l.docs, true), semLer = l.docs.filter((d) => MOV.seLe(d) && !lidos.some((x) => x.id === d.id && x.r && x.r.fecha)).map((d) => { const x = lidos.find((y) => y.id === d.id); return { conta: d.origem, numero: (x && x.r && x.r.numero) || null, de: d.de, ate: d.ate }; }), r = P.resumo(c, casar(MOV.juntar(lidos)), ano, semLer);
      if (P === RT) { const s = SPG.ler(loja); r.sem_pagamento = s.ok && s.tem ? Object.assign(s, { vendas: s.vendas.filter((v) => v.dia.slice(0, 4) === ano), compensacoes: s.compensacoes.filter((x) => String(x.dia).slice(0, 4) === ano) }) : s; }
      json(res, 200, Object.assign(r, { faltam, contas: F.ORIGENS })); return true;
    }
    if (p === ARQUIVO && method === 'GET') {
      const r = F.conteudo(CACHE_DIR, q('id')); if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      res.writeHead(200, { 'Content-Type': F.MIMES[r.doc.ext], 'Content-Length': r.buf.length, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Content-Disposition': nomeNoHeader(r.doc.id + '.' + r.doc.ext, r.doc.nome) });
      res.end(r.buf); return true;
    }
    if (p === BAIXAR && method === 'GET') {
      const mes = q('mes'), ano = q('ano');
      if (!(F.ehMes(mes) && !ano) && !(/^20[2-9]\d$/.test(ano) && !mes)) { json(res, 400, { ok: false, erro: 'diga o mês ou o ano' }); return true; }
      const l = F.lista(CACHE_DIR); if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      const meses = mes ? [mes] : Array.from({ length: 12 }, (_, i) => ano + '-' + String(i + 1).padStart(2, '0')), docs = l.docs.filter((d) => !d.tirado && !d.outra && meses.some((m) => F.cobre(d, m)));
      if (!docs.length) { json(res, 404, { ok: false, erro: 'nada guardado em ' + (mes ? mes.slice(5) + '/' + mes.slice(0, 4) : ano) }); return true; }
      if (docs.reduce((s, d) => s + d.bytes, 0) > MAX_BAIXAR) { json(res, 413, { ok: false, erro: 'passa de 60 MB num zip só: baixe ' + (mes ? 'os arquivos um a um' : 'mês a mês') }); return true; }
      const z = new AdmZip(), usados = new Set();
      for (const d of docs) {
        const r = F.conteudo(CACHE_DIR, d.id); if (!r.ok) { json(res, 500, { ok: false, erro: d.nome + ': ' + r.erro }); return true; }
        const pasta = (mes ? '' : (d.de === d.ate ? d.de : d.de + ' a ' + d.ate) + '/') + F.ORIGENS[d.origem] + '/'; let nome = pasta + d.nome;
        /* dois com o mesmo nome: o segundo leva o número dele; e se até esse nome já existir, um contador (o zip trocaria um pelo outro calado — Codex #1796) */
        for (let i = 0; usados.has(nome.toLowerCase()); i++) nome = pasta + d.id + (i ? '-' + i : '') + ' ' + d.nome;
        usados.add(nome.toLowerCase()); z.addFile(nome, r.buf); z.getEntry(nome).header.method = 0;
      }
      const buf = z.toBuffer(), nome = 'financeiro-' + (mes || ano) + '.zip';
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': buf.length, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Content-Disposition': nomeNoHeader(nome, nome) });
      res.end(buf); return true;
    }
    if (method !== 'POST' || (p !== ENVIAR && p !== MUDAR && p !== FOTO)) { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
    const csrf = recusaCsrf(req, method);
    if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
    /* (29/12) o que o navegador leu na foto. O texto só passa por aqui: não é guardado nem vai pro log */
    if (p === FOTO) {
      let b; try { b = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const r = await F.daFoto(CACHE_DIR, b, agora(), mesDeAgora(), eu ? { eu, empresas: paraReconhecer() } : undefined);
      if (r.ok && r.mudou) { avisar(); console.log('[FINANÇAS] ' + prefixo + ': ' + r.doc.id + ' — foto lida (' + (r.doc.relido && r.doc.foto ? r.doc.origem + '/' + r.doc.tipo : 'sem reconhecer') + ')'); }
      json(res, r.ok ? 200 : r.status, r.ok ? { ok: true, doc: paraFora(comOutra(r.doc)) } : { ok: false, erro: r.erro }); return true;
    }
    if (p === MUDAR) {
      let b; try { b = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      if (b && b.acao === 'mandar') {
        const casa = outrasCasas().find((c) => c.id === b.para), meu = casa && F.lista(CACHE_DIR), d = meu && meu.ok && meu.docs.find((x) => x.id === b.id), la = d && F.lista(casa.dir);
        if (!casa) { json(res, 400, { ok: false, erro: 'essa empresa não tem Financeiro' }); return true; }
        if (d && (!la.ok || !la.docs.some((x) => F.mesmoPapel(x, d) && !x.tirado && F.conteudo(casa.dir, x.id).ok))) { json(res, 409, { ok: false, erro: 'o arquivo não chegou na ' + casa.nome + ': continua aqui' }); return true; }
      }
      const r = F.mudar(CACHE_DIR, b, quem, agora());
      if (r.ok && (b.acao === 'mandar' || b.acao === 'daqui')) lerMagalu();
      if (r.ok) avisar();
      if (r.ok) console.log('[FINANÇAS] ' + prefixo + ': ' + quem + ' — ' + b.acao + ' ' + r.doc.id);
      json(res, r.ok ? 200 : r.status, r.ok ? { ok: true, doc: paraFora(comOutra(r.doc)) } : { ok: false, erro: r.erro }); return true;
    }
    const parar = (st, erro) => { if (res.setHeader) res.setHeader('Connection', 'close'); json(res, st, { ok: false, erro }); return true; };   /* (antes de ler tudo: como no anexo) */
    let dito; try { dito = JSON.parse(decodeURIComponent(String((req.headers && req.headers['x-financas']) || ''))); } catch (e) { dito = null; }
    if (!dito || typeof dito !== 'object' || typeof dito.nome !== 'string' || !dito.nome) return parar(400, 'faltam os dados do envio — recarregue a tela');
    const daqui = dito.daqui === true, ficha = daqui && dito.ficha && typeof dito.ficha === 'object' ? dito.ficha : null, errada = ficha && F.erroDaFicha(ficha); if (errada) return parar(400, errada);
    if (enviando) return parar(409, 'outro envio está entrando agora — espere terminar');   /* (um por vez: o número do arquivo é o da lista) */
    enviando = true;
    try {
      let conteudo; try { conteudo = await DA.receber(req, MAX_ENVIO); } catch (e) { return parar(e.status || 400, e.message); }
      const nome = dito.nome.slice(-160), ehZip = F.extensaoDe(conteudo, nome) === 'zip' && !(conteudo.length <= F.MAX_BYTES && F.zipInteiro(conteudo)) /* (30/12: o zip do DIFAL do Mercado Livre é UM documento, guardado inteiro; o que passa do tamanho de um arquivo continua aberto um a um, como antes — Codex #2587) */, r = ehZip ? await doZip(conteudo, quem) : { arquivos: [await um(nome, conteudo, quem, daqui, ficha)] };
      if (r.erro) { json(res, 400, { ok: false, erro: r.erro }); return true; }
      let vendas = null; const novos = r.arquivos.filter((a) => a.situacao === 'guardado').length;
      if (novos || daqui || ficha) avisar();   /* (o que já estava aqui, tirado ou à parte, pode ter voltado a valer: Codex #2227) */
      if (novos) { console.log('[FINANÇAS] ' + prefixo + ': ' + quem + ' — guardou ' + novos + (novos === 1 ? ' arquivo' : ' arquivos')); lerMagalu((v) => { vendas = v; }); if (F.quantosPorLer(CACHE_DIR) || (eu && F.quantosPorVer(CACHE_DIR))) maisTarde(ESPERA_DE_NOVO); }
      json(res, 200, { ok: true, arquivos: r.arquivos.map((a) => { const x = Object.assign({}, a); delete x.parar; return x; }), vendas: r.arquivos.some((a) => a.situacao === 'guardado' && a.origem === 'magalu' && a.tipo === 'relatorio' && !a.outra) ? vendas : null }); return true;
    } finally { enviando = false; }
  }
  return Object.assign(rotas, { movimento, casar, LER, ENVIAR, MUDAR, ARQUIVO, BAIXAR, CONSULTA, MOVIMENTO, SHOPEE, TIKTOK, FOTO, TODAS: [LER, ENVIAR, MUDAR, ARQUIVO, BAIXAR, CONSULTA, MOVIMENTO, SHOPEE, TIKTOK, FOTO] });
}
module.exports = { criar };
