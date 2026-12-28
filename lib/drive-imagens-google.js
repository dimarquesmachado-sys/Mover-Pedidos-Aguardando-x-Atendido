'use strict';
/* lib/drive-imagens-google.js — o Google Drive da tela de Imagens, pela conta de serviço (o código único: a empresa é parâmetro).
   A conta de serviço é UMA pras empresas do dono: sem a env da empresa (<PREFIXO>_GOOGLE_SA_JSON), vale a que as outras já usam. Ela só enxerga a pasta que o dono
   compartilhou com ela, e daqui só se lê a pasta desta empresa. A pasta é a que foi ligada pela tela /fotos-drive (`pasta()`), ou a env <PREFIXO>_DRIVE_FOLDER_ID. */
const PASTA = 'application/vnd.google-apps.folder';
/** O código da pasta, do link inteiro do Drive ou dele mesmo. null = não é uma pasta. */
function idDaPasta(texto) {
  const t = String(texto || '').trim(), m = /^https:\/\/drive\.google\.com\/(?:drive\/)?(?:u\/\d+\/)?(?:mobile\/)?folders\/([A-Za-z0-9_-]{10,80})(?:[/?#].*)?$/.exec(t);
  return m ? m[1] : /^[A-Za-z0-9_-]{10,80}$/.test(t) ? t : null;
}

/** @param {{ prefixo: string, reservas?: string[], pasta?: () => (string|null), cliente?: () => any }} o   `cliente`: só pros testes */
function criar({ prefixo, reservas = [], pasta = () => null, cliente }) {
  let pronto = null;
  const credencial = () => {
    const nome = [prefixo, ...reservas].map((p) => p + '_GOOGLE_SA_JSON').find((n) => String(process.env[n] || '').trim());
    if (!nome) throw new Error('falta a conta de serviço do Google no Render (' + prefixo + '_GOOGLE_SA_JSON)');
    try { return JSON.parse(process.env[nome]); } catch { throw new Error('a conta de serviço do Google no Render (' + nome + ') não está legível'); }
  };
  function google() {
    if (cliente) return cliente();
    if (!pronto) { const { google: g } = require('googleapis'); pronto = g.drive({ version: 'v3', auth: new g.auth.GoogleAuth({ credentials: credencial(), scopes: ['https://www.googleapis.com/auth/drive'] }) }); }
    return pronto;
  }
  const conta = () => { try { return String(credencial().client_email || '') || null; } catch { return null; } };
  const pastaMae = () => pasta() || idDaPasta(process.env[prefixo + '_DRIVE_FOLDER_ID']);
  /* a segunda pasta, só de leitura (lib/drive-imagens-pastas) */
  const pastaAntiga = () => { const id = idDaPasta(process.env[prefixo + '_DRIVE_FOLDER_ID_ANTIGA']); return id && id !== pastaMae() ? id : null; };
  /* todas as páginas da resposta: a empresa com mais de mil pastas não perde as últimas */
  async function listar(id, so) {
    if (!/^[A-Za-z0-9_-]{10,80}$/.test(String(id || ''))) throw new Error('falta dizer qual é a pasta das imagens no Google Drive');
    const tudo = []; let pageToken;
    do {
      const r = await google().files.list({ q: `'${id}' in parents and trashed = false` + (so ? ` and mimeType = '${so}'` : ''), fields: 'nextPageToken, files(id, name, mimeType, createdTime, modifiedTime)', pageSize: 1000, orderBy: 'name', pageToken });
      tudo.push(...(r.data.files || [])); pageToken = r.data.nextPageToken;
    } while (pageToken);
    return tudo;
  }
  /** A conta de serviço enxerga e edita esta pasta? Devolve o nome dela, ou lança a frase do que falta. */
  async function conferirPasta(id) {
    let f; const quem = conta() || 'a conta de serviço';
    try { f = (await google().files.get({ fileId: id, fields: 'id, name, mimeType, trashed, capabilities(canEdit)' })).data; }
    catch (e) { if (Number(e.code || (e.response && e.response.status)) === 404) throw new Error('a pasta ainda não está compartilhada com ' + quem); throw new Error('o Google Drive não respondeu: tente de novo'); }
    if (f.mimeType !== PASTA || f.trashed) throw new Error('esse link não é de uma pasta do Google Drive');
    if (!(f.capabilities && f.capabilities.canEdit)) throw new Error('a pasta foi compartilhada só pra ver: mude ' + quem + ' pra Editor');
    return String(f.name || '');
  }
  return {
    conta, pastaMae, pastaAntiga, conferirPasta, estaConfigurado: () => !!conta() && !!pastaMae(),
    listarSubpastas: (id) => listar(id, PASTA),
    async listarConteudoCompleto(id) { const l = await listar(id); return { imagens: l.filter((f) => /^image\//.test(f.mimeType || '')), subpastas: l.filter((f) => f.mimeType === PASTA) }; },
    async tornarPublico(fileId) { await google().permissions.create({ fileId, requestBody: { role: 'reader', type: 'anyone' } }); return true; },
    async baixar(fileId) { return Buffer.from((await google().files.get({ fileId, alt: 'media' }, { responseType: 'arraybuffer' })).data); },
  };
}
module.exports = { criar, idDaPasta };
