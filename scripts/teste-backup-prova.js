'use strict';
/* 25/12/2026 — A CÓPIA GUARDADA RESTAURA? (auditoria do Codex de 25/12, item 20). De ponta a ponta com o código DE PRODUÇÃO: o backup
   gera, cifra e sobe pra um GitHub de mentira (que guarda os bytes); a prova baixa ESSES bytes, abre, restaura e confere com o disco.
   Os lançamentos, os anexos e o mês fechado são feitos pelas peças do DRE. */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');
const vigia = setTimeout(() => { console.error('FALHOU: o teste travou — 120s'); process.exit(1); }, 120000);

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'data-prova-'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tmp-prova-')); process.env.TMPDIR = TMP;   /* o tmp do serviço, só deste teste */
const SENHA = 'uma-senha-bem-comprida-de-teste-com-mais-de-32-chars';
Object.assign(process.env, { BACKUP_DATA_DIR: DATA, BACKUP_GITHUB_TOKEN: 'ghp_teste', BACKUP_GITHUB_REPO: 'dono/backup-teste', BACKUP_APELIDO: 'prova', BACKUP_CHAVE: SENHA, ADMIN_KEY: 'admin-do-teste' });
for (const k of ['BACKUP_ESTADO_FILE', 'BACKUP_SEM_CIFRA', 'BACKUP_TIPO_CRON']) delete process.env[k];
process.env.BACKUP_EXCLUIR = '*.mp4,rascunho';   /* o que o dono manda deixar de fora: curinga e pasta (Codex #1821) */

let guardado = null, baixa = 200, corta = 0;
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (url, opts) => {
  const u = String(url), m = (opts && opts.method) || 'GET';
  const resp = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
  if (m === 'POST' && /uploads\.github\.com/.test(u)) { const p = []; for await (const c of opts.body) p.push(c); guardado = { id: 9, name: decodeURIComponent(/name=([^&]+)/.exec(u)[1]), state: 'uploaded', created_at: new Date().toISOString(), buf: Buffer.concat(p) }; guardado.size = guardado.buf.length; return resp(201, { id: 9 }); }
  if (m === 'POST') return resp(201, { id: 77, assets: [] });
  if (/\/releases\/assets\/9$/.test(u) && m === 'GET') { assert.strictEqual(opts.headers.Accept, 'application/octet-stream'); return Object.assign(resp(baixa, null), { body: Readable.from([guardado.buf.subarray(0, guardado.buf.length - corta)]) }); }
  if (/\/releases\/tags\//.test(u)) return resp(404, {});
  if (/per_page/.test(u)) { const { buf, ...a } = guardado || {}; return resp(200, guardado ? [{ id: 1, tag_name: 'prova-backup-2026-12-25-ess', assets: [{ id: 5, name: 'prova-essencial-2026-12-25.tar.gz.enc', size: 9, state: 'uploaded', created_at: '2099-01-01T00:00:00Z' }] }, { id: 2, tag_name: 'prova-backup-2026-12-25', assets: [a] }] : []); }
  return resp(200, { private: true, visibility: 'private' });
} };
const mod = require('../backup-github/index.js');
const E = require('../lib/backup-estado'), PROVA = require('../lib/backup-prova'), DL = require('../lib/dre-lancamentos'), DC = require('../lib/dre-config'), DF = require('../lib/dre-fechamento'), FA = require('../lib/financas-arquivo');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const grava = (rel, c) => { const f = path.join(DATA, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof c === 'string' || Buffer.isBuffer(c) ? c : JSON.stringify(c)); return f; };
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const C = 'cache-offline/ambtotal/', dir = path.join(DATA, 'cache-offline/ambtotal');

(async () => {
  const _log = console.log, _err = console.error; console.log = () => {};
  let falhou = null;
  try {
    /* ── o disco: tokens, um pedido, e o dinheiro da AMBTotal ── */
    grava('tokens.json', { t: 'SEGREDO' }); grava('arquivo-good/1/etiqueta.zpl', '^XA^XZ'); grava('cache-offline/good/9001/pedido.json', { id: 9001 }); grava('x.log', 'fora'); grava('video ção.mp4', 'fora'); grava('a/rascunho/b/c.json', 'fora'); grava('nota ção "1".json', 'dentro'); grava(C + 'meio.tmp', 'fora');
    const cfg = DC.padrao ? (typeof DC.padrao === 'function' ? DC.padrao('ambtotal') : DC.padrao) : null, T = Date.parse('2026-12-20T12:00:00Z');
    const arqL = DL.arquivo(dir), cat = cfg.categorias.find((c) => c.tipo === 'despesa').id; fs.mkdirSync(dir, { recursive: true });
    const novo = DL.agir(arqL, cfg, { acao: 'criar', pedido: 'pedido-0001', dados: { categoria: cat, socio: null, fornecedor: 'F', descricao: 'Conta', centavos: 12345, mes: '2026-11', vencimento: '2026-11-10', status: 'previsto', obs: '' } }, 'diego', T);
    assert.ok(novo.ok, novo.erro);
    const pdf = Buffer.from('%PDF-1.4 anexo de teste');
    const an = DL.agir(arqL, cfg, { acao: 'anexar', id: novo.lancamento.id, rev: novo.lancamento.rev, anexo: { nome: 'boleto.pdf', tipo: 'boleto', ext: 'pdf', bytes: pdf.length } }, 'diego', T, (id, ext) => grava(C + 'dre-anexos/' + id + '.' + ext, pdf));
    assert.ok(an.ok, an.erro);
    const fechado = { versoes: [{ em: 'x', por: 'd', d: { ok: true, mes: '2026-10', linhas: [], resultado: {} }, lancado: { lancamentos: [], categorias: [], socios: [] }, reaberto: null }] };
    grava(C + 'dre-fechados/2026-10.json', fechado); assert.strictEqual(DF.ler(dir, '2026-10').versoes, 1, 'o mês fechado do teste é válido pra tela');
    { const c = path.join(dir, 'dre-config.json'), l = DC.ler(c), s = DC.salvar(c, { revisao: l.revisao, config: l.config }, 'diego', T); assert.ok(s.ok, s.erro); } grava(C + 'dre-notas/2026-10.txt', 'C1\tautorizada\t{"v":1}\nC2\tautorizada\t{"v":2}\nC3\tcorta'); grava(C + 'dre-notas/eventos.txt', 'C1\t110111-1\t{}\n');
    const ext = Buffer.from('extrato do banco'); { const g = FA.guardar(dir, { ok: true, nome: 'extrato.pdf', ext: 'pdf', sha: sha(ext), de: '2026-10', ate: '2026-10', geral: false, origem: 'banco-do-brasil', tipo: 'extrato', avisos: [] }, ext, 'diego', T); assert.ok(g.ok && g.doc.id === 'F1', g.erro); }
    /* a cópia do Devoluções que está no /data vai junto e também é aberta */
    const gzD = require('zlib').gzipSync('{"id":1}\n'), cD = 'backup-devolucoes/2026-12-25T06-30-00/';
    grava(cD + 'good/recados.jsonl.gz', gzD); grava(cD + 'manifesto.json', { manifesto: { erros: [], empresas: { good: { recados: { linhas: 1 } } } }, arquivos: { 'good/recados.jsonl.gz': { bytes: gzD.length, sha: sha(gzD) } } });
    await espera(30);

    /* A. a rotina da noite: sobe e PROVA. Tudo voltou, e os números do dinheiro são ditos */
    const b = await mod.rotinas.rodarBackup(); assert.ok(b.ok, b.erro);
    let p = E.ler().prova;
    assert.strictEqual(p.ok, true, JSON.stringify(p));
    assert.deepStrictEqual(p.devolucoes, { copias: 1, ultima: '2026-12-25T06-30-00', tabelas: 1, linhas: 1 });
    assert.deepStrictEqual([p.copia, p.completa, p.faltando, p.diferentes, p.erros], ['prova-backup-' + b.arquivo.match(/\d{4}-\d{2}-\d{2}/)[0] + '.tar.gz.enc', true, 0, 0, []], 'a completa (nunca a essencial, mesmo mais nova)');
    assert.deepStrictEqual(p.empresas, { ambtotal: { lancamentos: 1, anexos: 1, meses_fechados: 1, notas: 2, documentos_financeiro: 1 }, good: { lancamentos: 0, anexos: 0, meses_fechados: 0, notas: 0, documentos_financeiro: 0 } });
    assert.ok(p.comparados >= 10 && p.arquivos >= 10, 'comparou o disco todo: ' + p.comparados);
    assert.ok(!JSON.stringify(p).includes('SEGREDO') && !JSON.stringify(p).includes('boleto'), 'a prova leva conteúdo');
    assert.deepStrictEqual(fs.readdirSync(TMP), [], 'sobrou cópia aberta no tmp');
    assert.strictEqual(E.situacao().alerta, false);

    const provar = async () => { const r = await mod._interno.provarRestauracao(); assert.deepStrictEqual(fs.readdirSync(TMP), [], 'sobrou cópia aberta no tmp'); return r; };
    /* B. o que mudou DEPOIS da cópia não é diferença; o arquivo novo também não */
    grava('tokens.json', { t: 'SEGREDO', renovado: 'depois da cópia' }); grava('novo.json', {}); grava(C + 'dre-lancamentos.json', '{"mudou":1}');
    p = await provar(); assert.deepStrictEqual([p.ok, p.faltando, p.diferentes], [true, 0, 0], JSON.stringify(p.erros));

    /* (Codex #1821) o tar diz o que entra: o curinga, a pasta e o nome com acento e aspas */
    { const l = await mod._interno.listarOQueEntra(); assert.ok(l.includes('nota ção "1".json') && l.includes(C + 'dre-config.json') && !l.some((x) => /mp4|rascunho|\.log$|\.tmp$|\/$/.test(x)), JSON.stringify(l)); }

    /* C. a cópia que volta FALTANDO ou diferente: não restaura, e avisa. (A cópia é trocada; o disco é o de antes dela) */
    const boa = guardado.buf, inicio = E.ler().ultimo_ok.inicio;
    const CIFRA = require('../lib/backup-cifra'), { execFileSync } = require('child_process');
    const refazer = async (mexer) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mexe-')); try { fs.writeFileSync(d + '/a.enc', boa); await CIFRA.decifrarArquivo(d + '/a.enc', SENHA, d + '/a.tgz'); fs.mkdirSync(d + '/v'); execFileSync('tar', ['-xzf', d + '/a.tgz', '-C', d + '/v']);
      mexer(path.join(d, 'v', path.basename(DATA))); execFileSync('tar', ['-czf', d + '/b.tar.gz', '-C', d + '/v', path.basename(DATA)]); const c = await CIFRA.cifrarArquivo(d + '/b.tar.gz', SENHA); guardado.buf = fs.readFileSync(c.caminho); guardado.size = guardado.buf.length; } finally { fs.rmSync(d, { recursive: true, force: true }); } };
    const ruim = async (mexer, re, nome) => { await refazer(mexer); const x = await provar(); assert.ok(x.ok === false && x.erros.some((e) => re.test(e)), nome + ': ' + JSON.stringify(x)); assert.ok(!/Cannot read|undefined/.test(x.erros.join()), nome + ': a conferência tropeçou no estrago: ' + x.erros.join(' | ')); assert.strictEqual(E.situacao().motivo, 'nao_restaura', nome); };
    await ruim((v) => fs.unlinkSync(v + '/arquivo-good/1/etiqueta.zpl'), /^1 arquivo\(s\) não voltaram/, 'um arquivo qualquer faltando');
    await ruim((v) => fs.writeFileSync(v + '/cache-offline/good/9001/pedido.json', '{"id":90010}'), /^1 arquivo\(s\) voltaram diferentes/, 'tamanho diferente');
    await ruim((v) => fs.writeFileSync(v + '/' + C + 'dre-fechados/2026-10.json', JSON.stringify(fechado).replace('2026-10', '2026-11')), /o mês fechado 2026-10 não abre/, 'mês fechado estragado, do mesmo tamanho');
    await ruim((v) => fs.writeFileSync(v + '/' + C + 'dre-config.json', fs.readFileSync(path.join(dir, 'dre-config.json'), 'utf8').replace('diego', 'outro')), /voltou diferente: ambtotal\/dre-config\.json/, 'o dinheiro é byte a byte');
    await ruim((v) => fs.unlinkSync(v + '/' + C + 'dre-anexos/A1.pdf'), /o anexo A1 não voltou inteiro/, 'anexo');
    await ruim((v) => fs.writeFileSync(v + '/' + C + 'financas/F1.pdf', 'extrato do BANCO'), /o documento F1 do Financeiro não voltou inteiro/, 'documento do Financeiro');
    await ruim((v) => fs.writeFileSync(v + '/' + C + 'dre-notas/2026-10.txt', 'C1\tautorizada\t{"v":\n'), /linha ilegível/, 'nota');
    await ruim((v) => fs.writeFileSync(v + '/' + C + 'dre-lancamentos.json', '{"lancamentos":[]}'), /os lançamentos não abrem/, 'lançamentos que a tela não abriria');

    await ruim((v) => fs.writeFileSync(v + '/' + C + 'dre-lancamentos.json', '{"lancamentos":[null]}'), /os lançamentos não abrem/, 'lançamento nulo: defeito confirmado, não "não sei" (Codex #1821)');
    await ruim((v) => fs.writeFileSync(v + '/' + C + 'financas/indice.json', '{"docs":[null]}'), /o Financeiro não abre/, 'documento nulo');
    await ruim((v) => fs.writeFileSync(v + '/' + C + 'financas/indice.json', '{"v":0,"seq":0,"docs":[]}'), /o Financeiro não abre/, 'lista que a tela recusa (Codex #1821, 3ª)');
    await ruim((v) => fs.unlinkSync(v + '/' + C + 'financas/indice.json'), /o Financeiro não abre/, 'os documentos voltaram sem a lista');
    /* (Codex #1821, 2ª) JSON que abre e a tela recusa: cada arquivo do DRE pelo leitor dele, e as notas pela soma do mês */
    for (const x of ['dre-config', 'dre-apurados', 'dre-tributos', 'dre-ie', 'dre-uf']) await ruim((v) => fs.writeFileSync(v + '/' + C + x + '.json', '{}'), new RegExp('ambtotal: ' + x + '\\.json não abre \\('), x + ' vazio');
    await ruim((v) => fs.writeFileSync(v + '/' + C + 'dre-notas/2026-09.txt', 'C1\tautorizada\t{"situacao":"autorizada","tipo":"nfe"}\n'), /as notas de 2026-09 não abrem/, 'nota sem os itens');
    /* …e o "não deu pra saber" depois de um "não restaura" não apaga o aviso */
    baixa = 503; p = await provar(); baixa = 200; assert.strictEqual(p.ok, null); assert.strictEqual(E.situacao().motivo, 'nao_restaura', 'o GitHub fora não conserta a cópia ruim');
    /* (Codex #1821) a pessoa salva ENQUANTO a prova confere: o arquivo mudou depois da cópia, não é diferença — e o que sumiu agora também não */
    { guardado.buf = boa; guardado.size = boa.length; const f = path.join(dir, 'dre-config.json'), g = path.join(dir, 'dre-fechados/2026-10.json'), st = fs.promises.stat; let vezes = 0;
      fs.promises.stat = async (x) => { const r = await st(x); if (x === f && !vezes++) fs.appendFileSync(f, '\n'); if (x === g && fs.existsSync(g)) fs.renameSync(g, g + '.guardado'); return r; };
      try { p = await provar(); } finally { fs.promises.stat = st; fs.renameSync(g + '.guardado', g); }
      assert.ok(vezes >= 2 && p.ok === true && p.diferentes === 0 && p.faltando === 0, JSON.stringify(p)); }

    /* D. a cópia que não ABRE: arquivo mexido, senha trocada */
    guardado.buf = Buffer.from(boa); guardado.buf[boa.length - 5] ^= 1; guardado.size = boa.length;
    p = await provar(); assert.ok(p.ok === false && /não decifrou/.test(p.erros[0]), JSON.stringify(p));
    guardado.buf = boa; process.env.BACKUP_CHAVE = 'outra-senha-tambem-comprida-com-mais-de-32-chars';
    p = await provar(); assert.ok(p.ok === false && /não decifrou/.test(p.erros[0]) && !JSON.stringify(p).includes('outra-senha'), JSON.stringify(p));
    process.env.BACKUP_CHAVE = SENHA;

    /* E. "não deu pra saber" NÃO é "não restaura": GitHub fora, download cortado */
    p = await provar(); assert.strictEqual(p.ok, true);
    baixa = 503; p = await provar(); assert.ok(p.ok === null && /503/.test(p.erros[0]), JSON.stringify(p)); assert.strictEqual(E.situacao().alerta, false, 'uma noite sem saber não é alarme');
    assert.strictEqual(E.ler().prova_ok.ok, true, 'o "não deu pra saber" não pode contar como a última prova boa (zeraria os 8 dias toda noite)');
    baixa = 200; corta = 10; p = await provar(); assert.ok(p.ok === null && /não veio inteira/.test(p.erros[0]), JSON.stringify(p)); corta = 0;
    E.registrar({ em: new Date(Date.now() + 9 * 86400000).toISOString(), ok: true, tipo: 'completo', arquivo: b.arquivo, inicio }, 'completo');
    assert.deepStrictEqual(E.situacao(Date.now() + 9 * 86400000).motivo, 'sem_prova', '…mas 8 dias sem conseguir provar avisa');
    p = await provar(); assert.strictEqual(p.ok, true); assert.strictEqual(E.situacao().alerta, false, 'provou: o aviso sai');

    /* F. sem espaço pra abrir tudo: só o dinheiro, dito */
    p = await PROVA.provar({ baixar: mod._interno.baixarUltima, dataDir: DATA, senha: SENHA, listar: mod._interno.listarOQueEntra, inicioDaCopia: () => Date.parse(inicio), espacoLivre: async () => 1000 });
    assert.ok(p.ok === true && p.completa === false && p.empresas.ambtotal.anexos === 1 && p.empresas.ambtotal.documentos_financeiro === 1 && p.comparados < 10, JSON.stringify(p));

    /* G. a rota: admin, responde na hora, e uma por vez; o resto de uma prova que morreu sai antes da nova */
    fs.mkdirSync(path.join(TMP, PROVA.PREFIXO + 'morta')); fs.writeFileSync(path.join(TMP, PROVA.PREFIXO + 'morta/tokens.json'), 'aberto');
    const chamar = async (u, k) => { let c, j; await mod.routes()({ method: 'GET', headers: k ? { 'x-admin-key': k } : {} }, { writeHead: (x) => { c = x; }, end: (x) => { j = JSON.parse(x); } }, new URL('http://x' + u)); return [c, j]; };
    assert.strictEqual((await chamar('/backup-github/provar'))[0], 404, 'sem a chave');
    const r1 = await chamar('/backup-github/provar', 'admin-do-teste'), r2 = await chamar('/backup-github/provar', 'admin-do-teste');
    assert.ok(r1[0] === 200 && /começou/.test(r1[1].mensagem) && /já está conferindo/.test(r2[1].mensagem), JSON.stringify([r1, r2]));
    assert.strictEqual((await mod._interno.provarRestauracao()).em_andamento, true);
    let h; for (let i = 0; i < 200; i++) { h = (await chamar('/backup-github/health', 'admin-do-teste'))[1].prova_de_restauracao; if (!h.em_andamento) break; await espera(50); }
    assert.ok(!h.em_andamento && h.ultima.ok === true, JSON.stringify(h)); assert.deepStrictEqual(fs.readdirSync(TMP), []);
    /* o conector leva a prova; a barra tem o texto dos dois motivos */
    const s = (await require('../lib/conector-leitura-consultas').criarSaude({})([])).backup_dos_dados;
    assert.ok(s.prova_de_restauracao.ok === true && s.prova_de_restauracao.empresas.ambtotal.lancamentos === 1);
    const nav = fs.readFileSync(path.join(__dirname, '..', 'public/comum/nav.js'), 'utf8'); assert.ok(nav.includes("nao_restaura: 'não restaura', sem_prova: 'sem prova de que restaura'"));

    /* H. backup que falhou não dispara prova */
    process.env.BACKUP_CHAVE = 'curta'; const antes = E.ler().prova.em; await mod.rotinas.rodarBackup(); assert.strictEqual(E.ler().prova.em, antes);
  } catch (e) { falhou = e; }
  console.log = _log; console.error = _err; clearTimeout(vigia);
  for (const d of [DATA, TMP]) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* segue */ } }
  if (falhou) { console.error('FALHOU:', falhou.stack || falhou.message); process.exit(1); }
  console.log('ok — a cópia guardada no GitHub é baixada, aberta e restaurada à parte; o disco e o dinheiro (DRE e Financeiro) voltam; faltou ou mudou avisa; "não deu pra saber" não vira alarme nem "restaura"');
  process.exit(0);
})();
