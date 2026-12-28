'use strict';
/* lib/drive-imagens-pastas.js — as pastinhas de SKU da empresa, na pasta das imagens e na ANTIGA, quando há uma (as três empresas).
   O dono, 28/12/2026, na GOOD: "acho q tão indo pra 2 lugares" … "acho legal se der pra puxar da antiga sim". Metade das fotos estava numa pasta do Drive e metade noutra.
     · a pasta das imagens manda: é a única onde se grava, e o SKU que está nas duas é o dela;
     · da antiga (<PREFIXO>_DRIVE_FOLDER_ID_ANTIGA) só se LÊ, e nada sai de lá: as fotos no Bling são links pra esses arquivos;
     · a pastinha VAZIA da principal (um envio que caiu no começo) não esconde a que tem fotos na antiga;
     · a antiga fora do ar não derruba a principal, mas é dita: "não consegui ler" não é "não tem". */
const limpo = (v) => String(v == null ? '' : v).trim().toUpperCase(), JUNTAS = 20;
const antigaDe = (drive) => (drive.pastaAntiga ? drive.pastaAntiga() : null) || null;
const ERRO = 'não consegui ler a pasta antiga do Drive';

async function lerAntiga(drive) {
  const id = antigaDe(drive); if (!id) return [];
  try { return await drive.listarSubpastas(id); } catch (e) { throw new Error(ERRO + ' (' + String(e.message).slice(0, 120) + ')'); }
}
const contar = async (drive, subs, antiga) => {
  const saida = [];
  for (let i = 0; i < subs.length; i += JUNTAS) saida.push(...await Promise.all(subs.slice(i, i + JUNTAS).map(async (s) => {
    const b = { sku: s.name, pastaId: s.id, createdTime: s.createdTime, modifiedTime: s.modifiedTime, qtdImagens: 0, qtdSubpastas: 0 }; if (antiga) b.antiga = true;
    try { const c = await drive.listarConteudoCompleto(s.id); b.qtdImagens = c.imagens.length; b.qtdSubpastas = c.subpastas.length; } catch (e) { b.erro = e.message; }
    return b;
  })));
  return saida;
};

/** A lista da tela de Imagens: { pastas, aviso? }. */
async function listar(drive) {
  const daqui = await contar(drive, await drive.listarSubpastas(drive.pastaMae())), cheias = new Set(daqui.filter((p) => p.qtdImagens || p.qtdSubpastas || p.erro).map((p) => limpo(p.sku)));
  let antigas = [], aviso;
  try { antigas = (await contar(drive, (await lerAntiga(drive)).filter((s) => !cheias.has(limpo(s.name))), true)); } catch (e) { aviso = e.message; console.warn('[imagens] ' + aviso); }
  const daAntiga = new Set(antigas.filter((p) => p.qtdImagens || p.qtdSubpastas).map((p) => limpo(p.sku))), nomes = new Set(daqui.map((p) => limpo(p.sku)));
  const pastas = daqui.filter((p) => cheias.has(limpo(p.sku)) || !daAntiga.has(limpo(p.sku))).concat(antigas.filter((p) => daAntiga.has(limpo(p.sku)) || !nomes.has(limpo(p.sku))));
  pastas.sort((a, b) => a.sku.localeCompare(b.sku, 'pt-BR', { numeric: true, sensitivity: 'base' }));
  return aviso ? { pastas, aviso } : { pastas };
}

const umaSo = (l, sku) => { const i = l.filter((p) => limpo(p.name) === limpo(sku)); if (i.length > 1) throw new Error('há ' + i.length + ' pastas "' + sku + '" no Drive: deixe só uma'); return i[0] || null; };
/** Onde se GRAVA: só na pasta das imagens. */
const paraGravar = async (drive, sku) => umaSo(await drive.listarSubpastas(drive.pastaMae()), sku);
/** De onde se LÊ: { pasta, conteudo, antiga } | null. */
async function paraLer(drive, sku) {
  const p = await paraGravar(drive, sku), c = p && await drive.listarConteudoCompleto(p.id), daqui = p && { pasta: p, conteudo: c, antiga: false };
  if (p && (c.imagens.length || !antigaDe(drive))) return daqui;
  const a = umaSo(await lerAntiga(drive), sku), ca = a && await drive.listarConteudoCompleto(a.id);
  return a && (!p || ca.imagens.length) ? { pasta: a, conteudo: ca, antiga: true } : daqui;
}
/** A pastinha é desta empresa (da principal ou da antiga)? */
const ehDaEmpresa = async (drive, id) => (await drive.listarSubpastas(drive.pastaMae())).some((p) => p.id === id) || (await lerAntiga(drive)).some((p) => p.id === id);
module.exports = { listar, paraLer, paraGravar, ehDaEmpresa };
