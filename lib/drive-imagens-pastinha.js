'use strict';
/* lib/drive-imagens-pastinha.js — a pastinha das 12 fotos direto no Google Drive (tela Criar fotos, AMB e GOOD).

   O dono, 27/12/2026: "O ideal era já criar a pastinha no Drive, com o nome do SKU. Nisso, subir as fotos 1, 2, 3... até 12. E ser
   nomeada assim dentro da pastinha do Drive. Já tando OK, poder clicar e enviar já pro Bling" … "e se eu quiser depois puxar essas
   fotos do drive pra continuar trabalhando nelas".

   LER é com a conta de serviço que já existe. GRAVAR não dá com ela (conta de serviço não tem espaço no Drive comum): quem grava é um
   Google Apps Script da PRÓPRIA conta dona da pasta (docs/apps-script-fotos.gs), chamado com uma senha. Quem liga é o admin, na tela
   /fotos-drive (a senha nasce no navegador dele, vai pro script e pra cá, e fica no disco do servidor), ou as envs <EMP>IMG_DRIVE_SCRIPT_URL e
   <EMP>IMG_DRIVE_SCRIPT_CHAVE. A senha nunca sai do servidor.

   SALVAR é em três passos, pra pasta nunca ficar sem as fotos: começar (acha ou cria a pasta), uma chamada por foto, e terminar — só aí as
   fotos ANTIGAS da pasta vão pra lixeira do Drive (dá pra recuperar 30 dias). Falhou no meio: as antigas continuam lá.
   Nada fora da pasta-mãe da empresa é lido nem gravado. */

const fs = require('fs');
const { gravarAtomico } = require('./escrita-atomica');
const { idDaPasta } = require('./drive-imagens-google');
const MAX = 12;
const TAM_FOTO = 8 * 1024 * 1024;
const limpo = (v) => String(v == null ? '' : v).trim().toUpperCase();
const skuServe = (s) => /^[^\s/\\'"][^/\\'"]{0,79}$/.test(s) && s === s.trim();
const idServe = (s) => /^[A-Za-z0-9_-]{10,80}$/.test(String(s || ''));
/** O número da foto pelo nome — o ÚLTIMO do nome, a mesma regra da ordem que vai pro Bling (imagensService › extrairNumero). */
const numeroDe = (nome) => { const m = String(nome || '').replace(/\.[^.]+$/, '').match(/\d+/g); return m ? parseInt(m[m.length - 1], 10) : null; };

/** Põe as imagens da pasta nas posições 1 a 12: a do número dela; repetida ou sem número vai pro 1º lugar vago. */
function posicoes(imagens) {
  const lugar = {}, soltas = [];
  const ordem = imagens.slice().sort((a, b) => ((numeroDe(a.name) ?? 1e9) - (numeroDe(b.name) ?? 1e9)) || String(a.name).localeCompare(String(b.name), 'pt-BR'));
  for (const im of ordem) { const n = numeroDe(im.name); if (n >= 1 && n <= MAX && !lugar[n]) lugar[n] = im; else soltas.push(im); }
  for (const im of soltas) { let i = 1; while (i <= MAX && lugar[i]) i++; if (i > MAX) break; lugar[i] = im; }
  return Object.keys(lugar).map(Number).sort((a, b) => a - b).map((i) => ({ i, id: lugar[i].id, nome: lugar[i].name }));
}

/** @param {{ drive, script: () => ({url, chave}), buscar?: typeof fetch, rotulo: string, escolhePasta?: boolean }} o   `escolhePasta`: a pasta-mãe é dita na tela de ligar (lib/drive-imagens-empresa) */
function criar({ drive, script: env, arquivo, buscar = fetch, rotulo, escolhePasta }) {
  /* o que foi ligado pela tela vale; sem ele, as envs */
  const script = () => { try { const s = arquivo && JSON.parse(fs.readFileSync(arquivo, 'utf8')); if (s && s.url && s.chave) return s; } catch { /* não foi ligado pela tela */ } return env(); };
  const scriptServe = (s) => /^https:\/\/script\.google\.com\/(?:a\/)?[^?#\s]+\/exec$/.test(s.url || '') && String(s.chave || '').length >= 16;
  const podeGravar = () => scriptServe(script());

  async function acharPasta(sku) {
    const iguais = (await drive.listarSubpastas(drive.pastaMae())).filter((p) => limpo(p.name) === limpo(sku));
    if (iguais.length > 1) throw new Error('há ' + iguais.length + ' pastas "' + sku + '" no Drive: deixe só uma');
    return iguais[0] || null;
  }

  async function abrir(sku) {
    const p = await acharPasta(sku);
    if (!p) return { sku, existe: false, fotos: [] };
    const { imagens } = await drive.listarConteudoCompleto(p.id);
    return { sku: p.name, existe: true, pastaId: p.id, fotos: posicoes(imagens), total: imagens.length };
  }

  async function foto(sku, id) {
    const p = await acharPasta(sku);
    const { imagens } = p ? await drive.listarConteudoCompleto(p.id) : { imagens: [] };
    const im = imagens.find((x) => x.id === id);
    if (!im) return null;   /* só foto desta pasta: o id não abre outro arquivo do Drive */
    return { tipo: /^image\/(png|jpeg|webp|gif)$/.test(im.mimeType) ? im.mimeType : 'application/octet-stream', bytes: await drive.baixar(id) };
  }

  async function chamar(corpo, com) {
    const s = com || script(); const c = new AbortController(); const t = setTimeout(() => c.abort(), 60000);
    try {
      const r = await buscar(s.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ chave: s.chave, mae: drive.pastaMae() }, corpo)), signal: c.signal });
      const txt = await r.text(); let j = null;
      try { j = JSON.parse(txt); } catch { j = null; }
      if (!j) throw new Error('o script do Google não respondeu como devia (HTTP ' + r.status + '): confira se ele está implantado pra "Qualquer pessoa"');
      if (!j.ok) throw new Error('Google Drive: ' + String(j.erro || 'recusou').slice(0, 200));
      return j;
    } catch (e) { throw e.name === 'AbortError' ? new Error('o Google Drive demorou demais') : e; } finally { clearTimeout(t); }
  }

  /** Liga o Drive: prova que o script responde, com esta senha, e consegue mexer na pasta-mãe — só então guarda. */
  async function ligar(b, perfil) {
    if (perfil !== 'admin') return { st: 403, r: { erro: 'só o administrador liga o Google Drive' } };
    const s = { url: String(b.url || '').trim(), chave: String(b.chave || '').trim() };
    if (!scriptServe(s)) return { st: 400, r: { erro: 'o endereço tem que ser o do app da Web: começa com https://script.google.com/ e termina em /exec' } };
    /* a pasta das imagens: a dita agora, ou a que já valia. Quem LÊ é a conta de serviço: sem o compartilhamento, ligar enganaria */
    const mae = escolhePasta ? (String(b.pasta || '').trim() ? idDaPasta(b.pasta) : drive.pastaMae()) : null;
    if (escolhePasta) {
      if (!mae) return { st: 400, r: { erro: 'cole o link da pasta das imagens no Google Drive' } };
      try { await drive.conferirPasta(mae); } catch (e) { return { st: 400, r: { erro: e.message } }; }
      s.mae = mae;
    }
    const j = await chamar(mae ? { acao: 'teste', mae } : { acao: 'teste' }, s);
    gravarAtomico(arquivo, JSON.stringify(s), { modo: 0o600, sincronizar: true });
    return { r: { ok: true, pasta: String(j.pasta || '') } };
  }

  async function salvar(passo, b) {
    if (!podeGravar()) return { st: 409, r: { erro: 'falta-autorizar' } };
    if (passo === 'comecar') {
      const sku = String(b.sku || '');
      if (!skuServe(sku)) return { st: 400, r: { erro: 'escreva o SKU direito (sem barra nem aspas)' } };
      const ja = await acharPasta(sku);
      const j = ja ? { pastaId: ja.id } : await chamar({ acao: 'pasta', sku });
      return { r: { ok: true, sku: ja ? ja.name : sku, pastaId: j.pastaId } };
    }
    if (!idServe(b.pastaId)) return { st: 400, r: { erro: 'pasta inválida' } };
    if (passo === 'foto') {
      const i = Number(b.i), dados = String(b.dados || '');
      if (!Number.isInteger(i) || i < 1 || i > MAX) return { st: 400, r: { erro: 'posição inválida' } };
      if (dados.length > TAM_FOTO || !/^\/9j\/[A-Za-z0-9+/]+=*$/.test(dados)) return { st: 400, r: { erro: 'a foto ' + i + ' não chegou direito' } };
      return { r: { ok: true, id: (await chamar({ acao: 'foto', pastaId: b.pastaId, nome: i + '.jpg', dados })).id } };
    }
    if (passo === 'terminar') {
      const novas = Array.isArray(b.novas) ? b.novas : [];
      if (!novas.length || novas.length > MAX || !novas.every(idServe)) return { st: 400, r: { erro: 'faltam as fotos novas' } };
      const j = await chamar({ acao: 'terminar', pastaId: b.pastaId, novas });
      return { r: { ok: true, antigas: j.antigas || 0 } };
    }
    return null;
  }

  /** As rotas, com a sessão já conferida pelo módulo. Devolve true se respondeu. */
  async function rota({ metodo, sub, query, lerCorpo, quem, perfil, json, res }) {
    try {
      if (metodo === 'POST' && sub === 'pastinha-ligar') {
        const { st, r } = await ligar(await lerCorpo(), perfil);
        if (r.ok) console.log('[' + rotulo + ' PASTINHA] ' + quem + ' ligou o Google Drive');
        json(res, st || 200, r); return true;
      }
      if (metodo === 'GET' && sub === 'pastinha') {
        const sku = String(query.get('sku') || '').trim();
        if (!skuServe(sku)) { json(res, 400, { erro: 'escreva o SKU' }); return true; }
        json(res, 200, Object.assign(await abrir(sku), { podeGravar: podeGravar() })); return true;
      }
      if (metodo === 'GET' && sub === 'pastinha-foto') {
        const id = query.get('id'), sku = String(query.get('sku') || '').trim();
        const f = idServe(id) && skuServe(sku) ? await foto(sku, id) : null;
        if (!f) { json(res, 404, { erro: 'essa foto não está na pasta deste SKU' }); return true; }
        res.writeHead(200, { 'Content-Type': f.tipo, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' }); res.end(f.bytes); return true;
      }
      const m = metodo === 'POST' && /^pastinha-(comecar|foto|terminar)$/.exec(sub);
      if (!m) return false;
      const { st, r } = await salvar(m[1], await lerCorpo());
      if (r.ok && m[1] === 'terminar') console.log('[' + rotulo + ' PASTINHA] ' + quem + ' salvou as fotos no Drive');
      json(res, st || 200, r); return true;
    } catch (e) { console.error('[' + rotulo + ' PASTINHA] ' + e.message); json(res, 502, { erro: e.message.slice(0, 260) }); return true; }
  }
  return { rota, podeGravar };
}

module.exports = { criar, posicoes, numeroDe };
