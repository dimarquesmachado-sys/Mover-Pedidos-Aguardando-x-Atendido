'use strict';
/* lib/drive-imagens-envio.js — da pasta do Drive pro produto no Bling: a pasta tem o nome do SKU, a subpasta o da variação (o código único: o Drive e o Bling da
   empresa entram por parâmetro). As fotos vão na ordem do número do nome, até 12; a variação sem subpasta leva as do pai. */
const { fraseNaoAchou } = require('./drive-imagens-sku'), { numeroDe } = require('./drive-imagens-pastinha');
const MAX = 12, JUNTAS = 20;

function criar({ drive, bling, rotulo }) {
  const ordenar = (l) => l.slice().sort((a, b) => ((numeroDe(a.name) ?? 999999) - (numeroDe(b.name) ?? 999999)) || String(a.name).localeCompare(String(b.name), 'pt-BR'));

  async function listarPastas() {
    const subs = await drive.listarSubpastas(drive.pastaMae()), saida = [];
    for (let i = 0; i < subs.length; i += JUNTAS) saida.push(...await Promise.all(subs.slice(i, i + JUNTAS).map(async (s) => {
      const base = { sku: s.name, pastaId: s.id, createdTime: s.createdTime, modifiedTime: s.modifiedTime };
      try { const c = await drive.listarConteudoCompleto(s.id); return Object.assign(base, { qtdImagens: c.imagens.length, qtdSubpastas: c.subpastas.length }); }
      catch (e) { return Object.assign(base, { qtdImagens: 0, qtdSubpastas: 0, erro: e.message }); }
    })));
    return saida.sort((a, b) => a.sku.localeCompare(b.sku, 'pt-BR', { numeric: true, sensitivity: 'base' }));
  }

  async function publicar(imagens, onde) {
    const l = ordenar(imagens).slice(0, MAX);
    for (let i = 0; i < l.length; i += 3) await Promise.all(l.slice(i, i + 3).map((im) => drive.tornarPublico(im.id).catch((e) => console.log(`[${rotulo}] não deu pra publicar ${im.name}: ${e.message}`))));
    const urls = l.map((im) => 'https://lh3.googleusercontent.com/d/' + im.id), r = { qtd: l.length, qtdTotal: imagens.length, urls, nomes: l.map((im) => im.name), urlsConcatenadas: urls.join('|') };
    return imagens.length > MAX ? Object.assign(r, { aviso: `${onde} tem ${imagens.length} imagens: vão as ${MAX} primeiras` }) : r;
  }

  async function processarUm({ sku, pastaId }) {
    if (!sku || !pastaId) return { erro: 'sku ou pastaId faltando' };
    try {
      /* só pasta que está DENTRO da pasta das imagens desta empresa: o que se processa vira público */
      if (!(await drive.listarSubpastas(drive.pastaMae())).some((p) => p.id === pastaId)) return { erro: 'essa pasta não está na pasta das imagens' };
      const { imagens, subpastas } = await drive.listarConteudoCompleto(pastaId), pai = await publicar(imagens, 'SKU ' + sku);
      if (!subpastas.length) return pai.qtd ? pai : { qtd: 0, urls: [], aviso: 'pasta sem imagens' };
      const variacoes = {};
      for (const s of subpastas) { try { variacoes[s.name] = await publicar((await drive.listarConteudoCompleto(s.id)).imagens, 'Variação ' + s.name); } catch (e) { variacoes[s.name] = { erro: e.message }; } }
      return Object.assign(pai, { temVariacoes: true, variacoes });
    } catch (e) { return { erro: e.message }; }
  }

  async function enviarUm({ sku, urls, variacoesUrls }) {
    if (!sku) return { erro: 'sku faltando' };
    if (!Array.isArray(urls) || !urls.length) return { erro: 'urls vazias - processe primeiro' };
    try {
      const p = await bling.buscarProdutoPorCodigo(sku); if (!p.encontrado) return { erro: fraseNaoAchou(p) };
      const completo = await bling.buscarProdutoPorId(p.id), r = await bling.atualizarImagens(p.id, urls);
      const saida = { ok: true, idProduto: p.id, nomeProduto: p.nome, qtdEnviadas: r.qtdExternas, qtdConfirmadas: r.qtdExternasConfirmadas, qtdInternasMantidas: r.qtdInternasMantidas };
      const filhas = completo && completo.formato === 'V' && Array.isArray(completo.variacoes) ? completo.variacoes : [];
      if (filhas.length) {
        saida.temVariacoes = true; saida.variacoes = {};
        for (const v of filhas) {
          let cod = v.codigo;
          try {
            if (!cod) cod = ((await bling.buscarProdutoPorId(v.id)) || {}).codigo;
            if (!cod) { saida.variacoes[`(id ${v.id})`] = { erro: 'variação sem código no Bling' }; continue; }
            const dela = (variacoesUrls || {})[cod], tem = Array.isArray(dela) && dela.length > 0, rv = await bling.atualizarImagens(v.id, tem ? dela : urls);
            saida.variacoes[cod] = { ok: true, idVariacao: v.id, fonte: tem ? 'subpasta-propria' : 'replicado-pai', qtdEnviadas: rv.qtdExternas, qtdConfirmadas: rv.qtdExternasConfirmadas };
          } catch (e) { saida.variacoes[cod || `(id ${v.id})`] = { erro: e.message, idVariacao: v.id }; }
        }
      }
      return Object.assign(saida, { enviadoEm: new Date().toISOString() });
    } catch (e) { return { erro: e.message }; }
  }

  async function processarEEnviarUm(item) {
    const p = await processarUm(item);
    if (p.erro) return { etapa: 'processar', erro: p.erro };
    if (!p.urls.length) return { etapa: 'processar', erro: p.aviso || 'sem fotos na pasta' };
    const vu = {}; for (const [cod, v] of Object.entries(p.variacoes || {})) if (v && Array.isArray(v.urls) && v.urls.length) vu[cod] = v.urls;
    const envio = await enviarUm({ sku: item.sku, urls: p.urls, variacoesUrls: vu });
    return { processamento: { qtd: p.qtd, urls: p.urls, nomes: p.nomes, urlsConcatenadas: p.urlsConcatenadas, temVariacoes: !!p.temVariacoes, variacoes: p.variacoes || null }, envio };
  }
  return { listarPastas, processarUm, enviarUm, processarEEnviarUm };
}
module.exports = { criar };
