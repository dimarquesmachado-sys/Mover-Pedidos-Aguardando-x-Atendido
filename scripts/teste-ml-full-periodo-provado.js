'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 26/12/2026 — O ML FULL SÓ DÁ POR CONFERIDO O QUE FOI PROVADO: as fichas A081, A082 e A083 da auditoria do Codex, com o ml-full.js de produção (o ZIP é de
   verdade, montado aqui; o Bling e o Mercado Livre são de mentira; o disco falha de propósito).
     A081  uma linha nula na lista do Bling valia como "nota ausente", e o XML era oferecido pra importar de novo;
     A082  o XML com problema e a cancelada que não saiu da fila ficavam só em `anomalias`: o período fechava, e a cancelada seguia no ZIP de importação;
     A083  a cancelada que o Bling diz VÁLIDA: o arquivo saía da pasta antes de o aviso ser gravado, e o disco cheio deixava a venda sem um nem outro. */
process.env.ML_FULL_EXPEDIENTE = 'off';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { EventEmitter } = require('events');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlf-provado-')); process.env.ML_FULL_DIR = dir; process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
require('./_porteiro-relogio-de-teste');
const AdmZip = require('adm-zip'), mf = require('../ml-full'), I = mf._interno;
const { lote } = require('./_ml-lote-falso');   /* 27/12: a API nova do lote */
let fim = false; process.on('exit', () => { if (!fim) { process.stderr.write('FALHOU: o teste não chegou ao fim\n'); process.exitCode = 1; } });
const erros = []; console.error = (...a) => erros.push(a.join(' '));

const CH = (n) => '3526122754845600014755002' + String(n).padStart(9, '0') + '1234567890';
const xml = (chave, o) => '<?xml version="1.0"?><nfeProc><NFe><infNFe Id="NFe' + chave + '"><ide>' + (o && o.semTipo ? '' : '<tpNF>1</tpNF>') + '<verProc>' + ((o && o.ver) || 'mercadolivre.invoice') + '</verProc></ide></infNFe></NFe></nfeProc>';
const AUT = 'Emitidas_Mercado_Livre/Autorizadas/', CANC = 'Emitidas_Mercado_Livre/Canceladas/';
let zip = null, lista = () => [], detalhe = (id) => ({ id, chaveAcesso: String(id).slice(1) });
const montar = (l) => { zip = new AdmZip(); for (const [pasta, inv, chave, texto] of l) zip.addFile(pasta + inv + '_' + chave + '-procNFe.xml', Buffer.from(texto || xml(chave))); };
const R = (st, o) => ({ status: st, headers: { get: () => null }, text: async () => (typeof o === 'string' ? o : JSON.stringify(o)), buffer: async () => (Buffer.isBuffer(o) ? o : Buffer.from(JSON.stringify(o))) });
I._trocarFetchParaTeste(async (url, op) => {
  { const l = lote(zip, url, op); if (l) return l; }
  if (url.includes('/users/me')) return R(200, { id: 999 });
  const m = url.match(/\/nfe\?chaveAcesso=(\d{44})/); if (m) return R(200, { data: lista(m[1], url.includes('&situacao=2')) });
  const d = url.match(/\/nfe\/([a-z]\d{44})/); if (d) return R(200, { data: detalhe(d[1]) });
  throw new Error('não previsto: ' + url);
});
const varrer = (teto) => I.varrerLote('girassol', '20261213', '20261214', teto || 60, { tokenML: 'tk', tokenBling: 'tb' });
const zera = () => { for (const n of fs.readdirSync(dir)) fs.rmSync(path.join(dir, n), { recursive: true, force: true }); I._limparCacheConfirmadasParaTeste(); lista = () => []; };
const arq = (...p) => path.join(dir, ...p), existe = (...p) => fs.existsSync(arq(...p)), salvo = (inv, chave, onde) => { fs.mkdirSync(arq(onde || 'saida'), { recursive: true }); fs.writeFileSync(arq(onde || 'saida', 'girassol-' + inv + '-' + chave + '.xml'), xml(chave)); };
/* o disco que recusa: `quando(caminho)` escolhe em que arquivo */
const comFalha = async (nomes, quando, f) => { const era = {}; for (const n of nomes) { era[n] = fs[n]; fs[n] = function (a, b, ...r) { if (quando(String(a), String(b))) throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); return era[n].call(this, a, b, ...r); }; } try { return await f(); } finally { Object.assign(fs, era); } };
const GRAVA = ['writeFileSync', 'openSync', 'renameSync'];
const rota = (caminho) => new Promise((ok, erro) => { const req = new EventEmitter(); req.method = 'GET'; req.headers = {}; const res = { writeHead(s, h) { this.st = s; this.h = h; }, setHeader() {}, end(b) { ok({ st: this.st, b }); } };
  mf.tratar(req, res, new URL('http://x' + caminho), (r, s, o) => ok({ st: s, j: o })).then((t) => { if (!t) erro(new Error('ninguém respondeu')); }, erro); });
const noZip = async (tipo) => { const r = await rota('/ml-full/zip?empresa=girassol&tipo=' + (tipo || 'saida')); return r.b ? new AdmZip(r.b).getEntries().map((e) => e.entryName) : []; };

(async () => {
  const A = CH(50001), B = CH(50002), C = CH(50003), D = CH(50004);
  /* ═══ A081 ═══ a linha que não é nota não prova ausência */
  for (const [diz, padrao, canc] of [['nula na padrão', [null], []], ['falsa', [false], []], ['sem id', [{ numero: '1' }], []], ['texto', ['x'], []], ['nula nas canceladas', [], [null]], ['sem id nas canceladas', [], [{}]], ['nula nas duas', [null], [null]]]) {
    lista = (ch, c) => (c ? canc : padrao); const b = await I.blingTemChave('tb', A, 60, 'saida', 'girassol'); assert.strictEqual(b.verificada, false, diz + ': virou veredito ' + JSON.stringify(b)); assert.ok(b.erro && !b.esta_no_bling);
  }
  lista = () => []; assert.deepStrictEqual(await I.blingTemChave('tb', A, 60, 'saida', 'girassol'), { verificada: true, esta_no_bling: false, chamadas: 2 }, 'as duas listas vazias: aí sim, ausente');
  lista = (ch, c) => (c ? [{ id: 'c' + ch }] : [null]); { const b = await I.blingTemChave('tb', A, 60, 'saida', 'girassol'); assert.deepStrictEqual([b.verificada, b.esta_no_bling, b.cancelada], [true, true, true], 'com a padrão ruim, a cancelada confirmada ainda vale'); }
  zera(); montar([[AUT, 601, A]]); lista = (ch, c) => (c ? [] : [null]);
  { const r = await varrer(); assert.deepStrictEqual([r.ok, r.pendentes_novas, r.nao_conferidas], [true, 0, 1]); assert.ok(!existe('saida', 'girassol-601-' + A + '.xml'), 'o XML foi oferecido pra importar sem prova de ausência'); assert.strictEqual(I._pedacoFechado(r), false, 'o período fechou'); }

  /* ═══ A082 ═══ o XML com problema: anotado, com o arquivo ao lado; sem anotar, o período não fecha */
  zera(); const ruins = [[AUT, 611, A, xml(B)], [AUT, 612, C, xml(C, { semTipo: true })], [CANC, 613, D, xml(B)]]; montar(ruins);
  let r = await varrer(); assert.deepStrictEqual([r.nao_conferidas, r.excecoes, r.anomalias.length, r.excecoes_pendentes.length, I._pedacoFechado(r)], [0, 3, 3, 3, true], 'anotadas, o período fecha: ' + JSON.stringify(r.anomalias));
  assert.deepStrictEqual(I.EXC.listar('girassol').map((x) => [x.id, x.erro, x.janela]).sort(), [['611-' + A, 'a chave de dentro do XML não é a do nome', { de: '20261213', ate: '20261214' }], ['612-' + C, 'o XML não diz se é entrada ou saída', { de: '20261213', ate: '20261214' }], ['613-' + D, 'cancelada: a chave de dentro do XML não é a do nome', { de: '20261213', ate: '20261214' }]]);
  assert.ok(fs.readFileSync(arq('excecoes', 'girassol-611-' + A + '.xml'), 'utf8').includes(B)); assert.deepStrictEqual([I.EXC.listar('good'), await noZip()], [[], []], 'cada empresa com as suas, e nada disso vai pro ZIP');
  { const desde = I.EXC.listar('girassol')[0].desde; await varrer(); assert.strictEqual(I.EXC.listar('girassol')[0].desde, desde, 'a varredura de novo não muda quando ela apareceu'); }
  montar([[AUT, 611, A], [AUT, 612, C], [CANC, 613, D]]); lista = (ch, c) => (c ? [{ id: 'c' + ch }] : []); await varrer(); assert.deepStrictEqual([I.EXC.listar('girassol'), existe('excecoes', 'girassol-611-' + A + '.xml')], [[], false], 'o ML mandou o XML certo: a exceção sai');
  zera(); montar(ruins); r = await comFalha(GRAVA, (a, b) => /excecoes/.test(a + b), () => varrer()); assert.deepStrictEqual([r.nao_conferidas, r.excecoes, I._pedacoFechado(r)], [3, undefined, false], 'sem conseguir anotar, o período não fecha');

  /* a cancelada que já estava na pasta de importação e o disco não deixa tirar: some do ZIP e da extensão, e o período não fecha */
  zera(); salvo(621, A); salvo(622, B); montar([[CANC, 621, A]]); lista = (ch, c) => (c && ch === A ? [{ id: 'c' + ch }] : []); assert.strictEqual((await noZip()).length, 2, 'antes de o ML cancelar, as duas estavam no ZIP');
  r = await comFalha(['renameSync'], (a, b) => /[\\/]canceladas[\\/]/.test(b), () => varrer());
  assert.ok(existe('saida', 'girassol-621-' + A + '.xml'), 'o arquivo não saiu (é o caso)'); assert.deepStrictEqual([r.nao_conferidas, r.canceladas_quarentenadas, I._pedacoFechado(r)], [1, undefined, false], JSON.stringify(r.lista_nao_conferidas));
  assert.deepStrictEqual([await noZip(), I._filaExt('girassol', 'saida').map((x) => x.chave)], [['girassol-622-' + B + '.xml'], [B]], 'a cancelada continuou no que se oferece pra importar');
  /* o processo novo (sem a memória) lê o bloqueio do disco */
  assert.ok(existe('canceladas-bloqueadas', 'girassol-' + A + '.json')); assert.deepStrictEqual([require('../lib/ml-full-excecoes').criar(dir).bloqueada('girassol', A), require('../lib/ml-full-excecoes').criar(dir).bloqueada('good', A)], [true, false]);
  r = await varrer(); assert.deepStrictEqual([r.canceladas_quarentenadas, r.nao_conferidas, existe('canceladas', 'girassol-621-' + A + '.xml'), existe('canceladas-bloqueadas', 'girassol-' + A + '.json'), (await noZip()).length], [1, 0, true, false, 1], 'o disco voltou: ela sai e o bloqueio também');
  /* nem o bloqueio se grava, nem a pasta de destino nasce: vale a memória, e a varredura não cai */
  zera(); salvo(621, A); r = await comFalha(['writeFileSync', 'openSync', 'mkdirSync', 'renameSync'], (a, b) => /canceladas-bloqueadas|[\\/]canceladas[\\/ ]/.test(a + ' ' + b), () => varrer()); assert.deepStrictEqual([r.ok, r.nao_conferidas, await noZip()], [true, 1, []], 'o disco recusou tudo: ' + JSON.stringify(r).slice(0, 300)); assert.ok(erros.some((x) => /só na memória/.test(x)));
  I.EXC.soltar('girassol', A);
  /* a nota que o próprio Bling emitiu e não saiu da pasta: o período também não fecha */
  zera(); salvo(631, C); montar([[AUT, 631, C, xml(C, { ver: 'Bling v3.1' })]]); r = await comFalha(['renameSync'], (a, b) => /importadas/.test(b), () => varrer()); assert.deepStrictEqual([r.nao_conferidas, I._pedacoFechado(r)], [1, false]);

  /* a série leva a conta das exceções e o motivo do que não fechou; a saúde do sistema mostra os dois, sem chave de nota */
  zera(); montar([[AUT, 641, A, xml(B)], [AUT, 642, C]]); lista = (ch, c) => (c ? [] : [null]);
  { const antes = I._serieDeps.varrerLote; I._serieDeps.varrerLote = (e, de, ate, t) => I.varrerLote(e, de, ate, t, { tokenML: 'tk', tokenBling: 'tb' }); const pausa = I._serieDeps.sleep; I._serieDeps.sleep = async () => {};
    I.iniciarSerie('girassol', '20261213', '20261214', { passo: 2, teto: 60, respiroS: 0 }); for (let i = 0; i < 5000 && I._serie.girassol.rodando; i++) await new Promise((x) => setTimeout(x, 1000)); I._serieDeps.varrerLote = antes; I._serieDeps.sleep = pausa;
    const st = I._serie.girassol, s = I.resumoSerie('girassol'); assert.deepStrictEqual([st.rodando, st.completa, st.total_excecoes, st.total_nao_conferidas], [false, false, 1, 1]);
    assert.deepStrictEqual([s.origem, s.de, s.ate, s.completa, s.pedacos, s.fechados, s.nao_fecharam_total, s.nao_fecharam], ['manual', '20261213', '20261214', false, 1, 0, 1, [{ de: '20261213', ate: '20261214', motivo: '1 nota(s) não conferida(s): padrão com filtro ignorado e canceladas vazia — inconclusivo' }]]);
    I._serie.girassol = { resultados: [{ de: 'a', ate: 'b', ok: false, resultado: 'erro_lote_404', status_ml: 404, detalhe: 'veja https://x.y/z?token=abc a nota ' + A }] }; const t = JSON.stringify(I.resumoSerie('girassol')); assert.ok(t.includes('erro_lote_404 · HTTP 404 · veja (link) a nota …') && !t.includes(A) && !t.includes('token'), t); delete I._serie.girassol;
    assert.strictEqual(I.resumoSerie('good'), null, 'sem série nenhuma: não se inventa');
    const sau = (await require('../lib/conector-leitura-consultas').criarSaude()([{ id: 'girassol' }])).vigia_do_ml_full.por_empresa.girassol; assert.deepStrictEqual([sau.xml_com_problema, sau.ultima_serie.completa, sau.ultima_serie.nao_fecharam.length], [1, false, 1]); assert.ok(!JSON.stringify(sau).includes(A)); }

  /* ═══ A083 ═══ cancelada no ML e válida no Bling: o aviso primeiro; o que falhar segue não conferido */
  const viva = 'girassol-' + A + '.json', aus = ['canceladas-ausentes', 'girassol-651-' + A + '.xml'], res = ['canceladas-resolvidas', 'girassol-651-' + A + '.xml'];
  zera(); montar([[CANC, 651, A]]); await varrer(); assert.ok(existe(...aus), 'primeiro ausente do Bling: o XML fica guardado');
  lista = (ch, c) => (c ? [] : [{ id: 'v' + ch }]);   /* agora o Bling a tem, VÁLIDA */
  r = await comFalha(GRAVA, (a, b) => /canceladas-vivas/.test(a + b), () => varrer());
  assert.deepStrictEqual([existe(...aus), existe('canceladas-vivas', viva), r.nao_conferidas, r.canceladas_vivas_no_bling.length, r.canceladas_ok, I._pedacoFechado(r)], [true, false, 1, 1, undefined, false], 'o aviso não gravou: o XML tem que continuar onde se procura');
  /* fora da janela, a revisão diária ainda acha a venda, e com o disco bom grava o aviso */
  I._trocarBlingTokensParaTeste && I._trocarBlingTokensParaTeste({ girassol: () => ({ garantirToken: async () => 'tb' }) });
  const rec = await I.reconciliarSalvas('girassol', 60); assert.deepStrictEqual([rec.consultas > 0, existe(...aus), existe(...res), existe('canceladas-vivas', viva)], [true, false, true, true], JSON.stringify(rec));
  /* cancelada no Bling também, mas o arquivo não sai da pasta: não se diz conferida, e o aviso fica até dar certo */
  zera(); await varrer(); lista = () => []; montar([[CANC, 651, A]]); await varrer(); assert.ok(existe(...aus)); lista = (ch, c) => (c ? [{ id: 'c' + ch }] : []);
  r = await comFalha(['renameSync'], (a, b) => /canceladas-resolvidas/.test(b), () => varrer()); assert.deepStrictEqual([r.canceladas_ok, r.nao_conferidas, existe(...aus)], [undefined, 1, true]);
  r = await varrer(); assert.deepStrictEqual([r.canceladas_ok, r.nao_conferidas, existe(...aus), existe(...res)], [1, 0, false, true]);
  fim = true; console.log('ok — ML Full: linha nula do Bling não prova ausência; o XML com problema é anotado (ou o período não fecha); a cancelada não volta pro ZIP nem com o disco recusando; e o aviso da cancelada válida é gravado antes de o arquivo sair');
  process.exit(0);
})().catch((e) => { process.stderr.write('FALHOU: ' + (e && (e.stack || e)) + '\n'); process.exit(1); });
