'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O FINANCEIRO DA EMPRESA — as rotas do arquivo (25/12/2026 — F1 de docs/NORTE-FINANCAS.md). Chamada por lib/checkout/rotas-dre DEPOIS da guarda dela
   (só admin, só empresa com DRE): sozinha não confere sessão. A tela: <prefixo>/financas (lib/checkout/painel/financas). Quem guarda é lib/financas-arquivo.

     GET  <prefixo>/financas-ler?ano=AAAA   (sem ano: o de agora) { ok, ano, anos, hoje, origens, tipos, docs, quadro, tirados, magalu } | 400 | 500
          magalu: o que o relatório de vendas do portal já pôs no cofre (lib/magalu-relatorio-portal), { erro }, ou null
          docs: os do ano, os sem mês e os da empresa (sem o sha); tirados: os escondidos, pra voltar
     POST <prefixo>/financas-enviar   o corpo é UM arquivo cru, até 40 MB; no header x-financas, em JSON com encodeURIComponent: { nome }
          → { ok, arquivos: [{ nome, situacao: 'guardado' | 'ja' | 'recusado', id?, de?, ate?, origem?, tipo?, avisos?, erro? }], vendas: { novas, mudaram } (só quando entrou relatório de vendas do Magalu) | null } | 400 | 413 | 500
          O .zip é ABERTO: cada arquivo de dentro entra sozinho, no mês dele (até 400, e 25 MB cada). Zip dentro de zip não se abre.
     POST <prefixo>/financas-mudar    { id, rev, acao: 'mudar' | 'tirar' | 'voltar', de?, ate?, geral?, origem?, tipo?, obs? } → { ok, doc } | 400 | 404 | 409 | 500
     GET  <prefixo>/financas-arquivo?id=F1   o arquivo, pra baixar | 404 | 500
     GET  <prefixo>/financas-consulta?ano=AAAA | ?mes=AAAA-MM[&linhas=1[&pagina=N][&pedido=N]], e [&arquivos=N] nos dois   (26/12, F3) o que o conector de leitura vê: de quem é, o que é e de que mês é cada arquivo, com o nome e a
          observação (`docs`, uma página por vez; `total_docs`); no mês, em `notas`, as notas de serviço do Magalu lidas por dentro (total, pedidos e, com linhas=1, cada linha: dia, pedido, valor, uma página por vez).
          Não grava nada, nem dispara leitura
     GET  <prefixo>/financas-baixar?mes=AAAA-MM | ?ano=AAAA   o .zip do mês (ou do ano), em pastas por origem, até 60 MB | 400 | 404 (nada guardado) | 413 | 500
   O log diz quem subiu e quantos: nunca o nome do arquivo.
   ───────────────────────────────────────────────────────────────────────────── */
const AdmZip = require('adm-zip');
const F = require('../financas-arquivo');
const lerIsolado = require('../leitor-isolado').criar({ modulo: require.resolve('../financas-arquivo'), funcao: 'preparar' });
/* 26/12: o arquivo é lido numa linha separada (lib/leitor-isolado). O que passa do prazo ou da memória entra pelo nome, com o aviso: nada do que a pessoa mandou se perde */
async function preparar(pedido) { const x = await lerIsolado(pedido); if (x.ok) return x.r; if (x.motivo === 'ocupado') return { ok: false, ocupado: true, erro: 'o servidor está lendo outros arquivos agora: mande este de novo daqui a pouco' }; console.warn('[FINANÇAS] um arquivo não foi lido por dentro (' + x.motivo + ')'); return F.preparar(Object.assign({}, pedido, { semLer: true })); }
/* a nota de serviço do Magalu, linha por linha, também numa linha separada */
const notaIsolada = require('../leitor-isolado').criar({ modulo: require.resolve('../financas-arquivo'), funcao: 'notaDeServico' }), MAX_NOTAS = 40;
const CF = require('../conector-leitura-financas');   /* (o corte das linhas em páginas) */
const DA = require('../dre-anexos');
const MRP = require('../magalu-relatorio-portal');
const { recusaCsrf } = require('../http/acao-segura');
/* o servidor tem 512 MB pra tudo. O zip de saída é montado na memória (os arquivos + o zip pronto): 60 MB de arquivos custam uns 130 MB no pico, e sem
   compressão (PDF e foto já são comprimidos: comprimir de novo só gastava memória e tempo — Codex #1796). Passou disso: mês a mês, ou arquivo por arquivo */
const MAX_ENVIO = 40 * 1024 * 1024, MAX_NO_ZIP = 400, MAX_ABERTO = 300 * 1024 * 1024, MAX_BAIXAR = 60 * 1024 * 1024;
const ESPERA_BOOT = 90 * 1000, ESPERA_DE_NOVO = 15 * 60 * 1000;
const paraFora = (d) => { const x = Object.assign({}, d); delete x.sha; return x; };
const nomeNoHeader = (curto, nome) => 'attachment; filename="' + curto + "\"; filename*=UTF-8''" + encodeURIComponent(nome).replace(/['()*]/g, (x) => '%' + x.charCodeAt(0).toString(16).toUpperCase());

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'CACHE_DIR', 'agora', 'mesDeAgora']) if (!o || !o[n]) throw new Error('rotas-financas: falta ' + n);
  const { prefixo, json, readBody, CACHE_DIR, agora, mesDeAgora } = o;
  const [LER, ENVIAR, MUDAR, ARQUIVO, BAIXAR, CONSULTA] = ['/financas-ler', '/financas-enviar', '/financas-mudar', '/financas-arquivo', '/financas-baixar', '/financas-consulta'].map((r) => prefixo + r);
  let enviando = false;
  /* (25/12) o relatório de vendas do Magalu que foi subido aqui vira valor por pedido no COFRE (lib/magalu-financeiro-cofre), de onde o histórico, a calculadora e
     os agentes leem. Roda a cada envio e ao abrir a tela; sem arquivo novo, não faz nada. O arquivo já está guardado: falhar aqui não derruba o envio */
  /* `viu`: recebe quantas vendas entraram e quantas mudaram nesta leitura (a mensagem do envio) */
  function lerMagalu(viu) {
    if (!o.empresa) return null;
    try {
      const eu = require('./config-empresa').configCheckout(o.empresa).loja, l = F.lista(CACHE_DIR); if (!l.ok) return { erro: l.erro };
      const r = MRP.carregar({ empresa: eu, outras: require('../empresas').lista().filter((x) => x !== eu), docs: l.docs, conteudo: (id) => F.conteudo(CACHE_DIR, id), cofre: require('../magalu-financeiro-cofre').criarCofre() });
      if (r.ok && r.mudou && r.estado) console.log('[FINANÇAS] ' + prefixo + ': relatório do Magalu no cofre — ' + r.estado.pedidos + ' pedidos, ' + r.estado.nao_fecham + ' que não fecham, ' + r.estado.recusados.length + ' arquivos recusados');
      if (r.ok && r.vendas && viu) viu(r.vendas);
      return r.ok ? r.estado : { erro: r.erro };
    } catch (e) { return { erro: String((e && e.message) || e).slice(0, 200) }; }
  }

  /* a tela só mostra o pedido, o dia e a diferença: os valores de cada um ficam pra consulta do conector */
  const praTela = (m) => (m && m.quais ? Object.assign({}, m, { quais: m.quais.slice(0, 200).map((x) => ({ codigo: x.codigo, dia: x.dia, falta: x.falta })) }) : m);
  /* quando a leitura melhora (VERSAO), o que já está guardado é lido de novo sozinho pouco depois do deploy, sem ninguém abrir a tela */
  if (o.empresa) { const tm = setTimeout(lerMagalu, 45000); if (tm.unref) tm.unref(); }
  /* (26/12) o arquivo que ficou "Outro · Outro, sem mês" e a leitura de agora reconhece se acerta sozinho ao abrir a tela. Falhar aqui não impede a tela */
  let acertando = null;   /* (a tela aberta duas vezes ao mesmo tempo faz a leitura uma vez só — Codex #2042) */
  const acertar = () => acertando || (acertando = acertarJa().finally(() => { acertando = null; }));
  /* (27/12) não espera ninguém abrir a tela: roda pouco depois do deploy, com o servidor leve, e volta a tentar de tempo em tempo enquanto houver arquivo que não deu pra ler */
  let marcado = null; const maisTarde = (ms) => { if (!o.empresa || marcado) return; marcado = (o.agendar || setTimeout)(() => { marcado = null; return acertar(); }, ms); if (marcado && marcado.unref) marcado.unref(); };
  maisTarde(ESPERA_BOOT);
  async function acertarJa() { try { const n = await F.reler(CACHE_DIR, agora(), preparar); if (n) console.log('[FINANÇAS] ' + prefixo + ': ' + n + ' arquivo(s) guardado(s) sem dono foram reconhecidos'); } catch (e) { console.log('[FINANÇAS] ' + prefixo + ': não reli os arquivos sem dono: ' + String((e && e.message) || e).slice(0, 120)); } if (F.quantosPorLer(CACHE_DIR)) maisTarde(ESPERA_DE_NOVO); }

  async function um(nome, conteudo, quem) {
    const p = await preparar({ nome, conteudo }); if (!p.ok) return { nome, situacao: 'recusado', erro: p.erro };
    const g = F.guardar(CACHE_DIR, p, conteudo, quem, agora()); if (!g.ok) return { nome, situacao: 'recusado', erro: g.erro, parar: g.status === 500 };
    return { nome: g.doc.nome, situacao: g.ja ? 'ja' : 'guardado', id: g.doc.id, de: g.doc.de, ate: g.doc.ate, origem: g.doc.origem, tipo: g.doc.tipo, avisos: g.ja ? [] : g.doc.avisos, tirado: g.ja && !!g.doc.tirado };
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

  async function rotas(req, res, urlObj, method, quem) {
    const p = urlObj.pathname, q = (k) => (urlObj.searchParams && urlObj.searchParams.get(k)) || '';
    if (p === LER && method === 'GET') {
      const pedido = urlObj.searchParams.get('ano'), hoje = mesDeAgora();
      if (pedido !== null && !/^20[2-9]\d$/.test(pedido)) { json(res, 400, { ok: false, erro: 'ano inválido' }); return true; }
      await acertar();
      const l = F.lista(CACHE_DIR); if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      const ano = pedido || hoje.slice(0, 4), vivos = l.docs.filter((d) => !d.tirado), doAno = (d) => d.de === null || (d.de.slice(0, 4) <= ano && ano <= d.ate.slice(0, 4));
      const anos = [...new Set(vivos.filter((d) => d.de).flatMap((d) => { const a = []; for (let y = +d.de.slice(0, 4); y <= +d.ate.slice(0, 4); y++) a.push(String(y)); return a; }).concat(hoje.slice(0, 4), ano))].sort();
      json(res, 200, { ok: true, ano, anos, hoje, origens: F.ORIGENS, tipos: F.TIPOS, docs: vivos.filter(doAno).map(paraFora), quadro: F.quadro(l.docs, ano, hoje), tirados: l.docs.filter((d) => d.tirado).map(paraFora), magalu: praTela(lerMagalu()) });
      return true;
    }
    if (p === CONSULTA && method === 'GET') {
      const mes = q('mes'), pedido = q('ano'), linhas = q('linhas') === '1', doPedido = q('pedido'), pagina = q('pagina') || '1', folha = q('arquivos') || '1', hoje = mesDeAgora();
      if ((mes && !F.ehMes(mes)) || (pedido && !/^20[2-9]\d$/.test(pedido)) || (mes && pedido) || (linhas && !mes) || !/^[1-9]\d{0,5}$/.test(pagina) || !/^[1-9]\d{0,4}$/.test(folha) || (doPedido && !/^\d{1,25}$/.test(doPedido)) || (!linhas && (doPedido || pagina !== '1'))) { json(res, 400, { ok: false, erro: 'diga o ano (AAAA) ou o mês (AAAA-MM); as linhas das notas (e a página, e o pedido), só de um mês' }); return true; }
      const l = F.lista(CACHE_DIR); if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      const ano = mes ? mes.slice(0, 4) : pedido || hoje.slice(0, 4), docs = [], notas = [], junta = linhas ? CF.juntador({ pedido: doPedido, pagina: +pagina }) : null;
      for (const d of l.docs.filter((x) => !x.tirado && (mes ? F.cobre(x, mes) : x.de === null || (x.de.slice(0, 4) <= ano && ano <= x.ate.slice(0, 4))))) {
        const x = { id: d.id, nome: d.nome, obs: d.obs || '', origem: d.origem, tipo: d.tipo, de: d.de, ate: d.ate, geral: d.geral, formato: d.ext, guardado_em: d.em, avisos: d.avisos };
        if (mes && d.origem === 'magalu' && d.tipo === 'nfs' && d.ext === 'xlsx') notas.push(Object.assign({ id: d.id }, notas.length >= MAX_NOTAS ? { erro: 'são mais de ' + MAX_NOTAS + ' notas neste mês: esta não foi lida' } : await notaDe(d, junta)));
        docs.push(x);
      }
      const de = (+folha - 1) * CF.ARQUIVOS_POR_PAGINA;
      json(res, 200, { ok: true, ano, mes: mes || null, hoje, origens: F.ORIGENS, tipos: F.TIPOS, docs: docs.slice(de, de + CF.ARQUIVOS_POR_PAGINA), total_docs: docs.length, notas, linhas: junta ? junta.fim() : null, quadro: F.quadro(l.docs, ano, hoje).map((x) => ({ origem: x.origem, tipo: x.tipo, guardados: x.meses.map((m) => m.length), faltam: x.faltam })) });
      return true;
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
      const meses = mes ? [mes] : Array.from({ length: 12 }, (_, i) => ano + '-' + String(i + 1).padStart(2, '0')), docs = l.docs.filter((d) => !d.tirado && meses.some((m) => F.cobre(d, m)));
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
    if (method !== 'POST' || (p !== ENVIAR && p !== MUDAR)) { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
    const csrf = recusaCsrf(req, method);
    if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
    if (p === MUDAR) {
      let b; try { b = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const r = F.mudar(CACHE_DIR, b, quem, agora());
      if (r.ok) console.log('[FINANÇAS] ' + prefixo + ': ' + quem + ' — ' + b.acao + ' ' + r.doc.id);
      json(res, r.ok ? 200 : r.status, r.ok ? { ok: true, doc: paraFora(r.doc) } : { ok: false, erro: r.erro }); return true;
    }
    const parar = (st, erro) => { if (res.setHeader) res.setHeader('Connection', 'close'); json(res, st, { ok: false, erro }); return true; };   /* (antes de ler tudo: como no anexo) */
    let dito; try { dito = JSON.parse(decodeURIComponent(String((req.headers && req.headers['x-financas']) || ''))); } catch (e) { dito = null; }
    if (!dito || typeof dito !== 'object' || typeof dito.nome !== 'string' || !dito.nome) return parar(400, 'faltam os dados do envio — recarregue a tela');
    if (enviando) return parar(409, 'outro envio está entrando agora — espere terminar');   /* (um por vez: o número do arquivo é o da lista) */
    enviando = true;
    try {
      let conteudo; try { conteudo = await DA.receber(req, MAX_ENVIO); } catch (e) { return parar(e.status || 400, e.message); }
      const nome = dito.nome.slice(-160), ehZip = F.extensaoDe(conteudo, nome) === 'zip', r = ehZip ? await doZip(conteudo, quem) : { arquivos: [await um(nome, conteudo, quem)] };
      if (r.erro) { json(res, 400, { ok: false, erro: r.erro }); return true; }
      let vendas = null; const novos = r.arquivos.filter((a) => a.situacao === 'guardado').length;
      if (novos) { console.log('[FINANÇAS] ' + prefixo + ': ' + quem + ' — guardou ' + novos + (novos === 1 ? ' arquivo' : ' arquivos')); lerMagalu((v) => { vendas = v; }); if (F.quantosPorLer(CACHE_DIR)) maisTarde(ESPERA_DE_NOVO); }
      json(res, 200, { ok: true, arquivos: r.arquivos.map((a) => { const x = Object.assign({}, a); delete x.parar; return x; }), vendas: r.arquivos.some((a) => a.situacao === 'guardado' && a.origem === 'magalu' && a.tipo === 'relatorio') ? vendas : null }); return true;
    } finally { enviando = false; }
  }
  return Object.assign(rotas, { LER, ENVIAR, MUDAR, ARQUIVO, BAIXAR, CONSULTA, TODAS: [LER, ENVIAR, MUDAR, ARQUIVO, BAIXAR, CONSULTA] });
}
module.exports = { criar };
