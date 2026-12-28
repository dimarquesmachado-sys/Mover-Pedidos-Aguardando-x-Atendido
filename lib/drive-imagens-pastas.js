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

/* A REGRA DA ESCOLHA, uma só pra lista e pra leitura: vale a principal, a não ser que ela esteja vazia (sem foto e sem variação) e a antiga não. O que não deu pra ler
   não é vazio (Codex #2314). */
const temAlgo = (p) => !!(p.erro || p.qtdImagens || p.qtdSubpastas);
const vence = (daqui, antiga) => (!daqui || (!temAlgo(daqui) && !!antiga && temAlgo(antiga)) ? antiga : daqui);

/** A lista da tela de Imagens: { pastas, aviso? }. */
async function listar(drive) {
  const daqui = await contar(drive, await drive.listarSubpastas(drive.pastaMae())), resolvidos = new Set(daqui.filter(temAlgo).map((p) => limpo(p.sku))), avisos = [];
  let antigas = [];
  try { antigas = await contar(drive, (await lerAntiga(drive)).filter((s) => !resolvidos.has(limpo(s.name))), true); } catch (e) { avisos.push(e.message); }
  const nomes = new Set(daqui.map((p) => limpo(p.sku))), daAntiga = new Map(antigas.map((p) => [limpo(p.sku), p]));
  const pastas = daqui.map((p) => vence(p, daAntiga.get(limpo(p.sku)))).concat(antigas.filter((p) => !nomes.has(limpo(p.sku))));
  pastas.sort((a, b) => a.sku.localeCompare(b.sku, 'pt-BR', { numeric: true, sensitivity: 'base' }));
  const ruins = pastas.filter((p) => p.erro); if (ruins.length) avisos.push('não consegui ler as fotos de ' + ruins.length + ' pastinha(s): ' + ruins.slice(0, 5).map((p) => p.sku).join(', ') + (ruins.length > 5 ? '…' : ''));
  if (avisos.length) console.warn('[imagens] ' + avisos.join(' · '));
  return avisos.length ? { pastas, aviso: avisos.join(' · ') } : { pastas };
}

/** Só os nomes, sem contar as fotos de cada uma (uma leitura por mil pastas, em vez de uma por pasta): a busca de SKU da tela Criar fotos. */
async function nomes(drive) {
  const de = (l, antiga) => l.map((s) => Object.assign({ sku: s.name, em: s.modifiedTime || s.createdTime || null }, antiga ? { antiga: true } : {}));
  const pastas = de(await drive.listarSubpastas(drive.pastaMae())), tem = new Set(pastas.map((p) => limpo(p.sku))); let aviso;
  try { pastas.push(...de(await lerAntiga(drive), true).filter((p) => !tem.has(limpo(p.sku)))); } catch (e) { aviso = e.message; console.warn('[imagens] ' + aviso); }
  return aviso ? { pastas, aviso } : { pastas };
}

const umaSo = (l, sku) => { const i = l.filter((p) => limpo(p.name) === limpo(sku)); if (i.length > 1) throw new Error('há ' + i.length + ' pastas "' + sku + '" no Drive: deixe só uma'); return i[0] || null; };
/** Onde se GRAVA: só na pasta das imagens. */
const paraGravar = async (drive, sku) => umaSo(await drive.listarSubpastas(drive.pastaMae()), sku);
/** De onde se LÊ: { pasta, conteudo, antiga } | null. */
async function paraLer(drive, sku) {
  const abre = async (pasta, antiga) => { if (!pasta) return null; const c = await drive.listarConteudoCompleto(pasta.id); return { pasta, conteudo: c, antiga, qtdImagens: c.imagens.length, qtdSubpastas: c.subpastas.length }; };
  const daqui = await abre(await paraGravar(drive, sku), false);
  if (daqui && (temAlgo(daqui) || !antigaDe(drive))) return daqui;
  return vence(daqui, await abre(umaSo(await lerAntiga(drive), sku), true));
}
/** A pastinha é desta empresa (da principal ou da antiga)? */
const ehDaEmpresa = async (drive, id) => (await drive.listarSubpastas(drive.pastaMae())).some((p) => p.id === id) || (await lerAntiga(drive)).some((p) => p.id === id);
module.exports = { listar, nomes, paraLer, paraGravar, ehDaEmpresa };
