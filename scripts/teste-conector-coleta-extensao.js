'use strict';
/* 27/12/2026 — O CONECTOR DIZ POR QUE O E-MAIL DO CÓDIGO DA COLETA NÃO SAIU, E O QUE A EXTENSÃO MANDOU. O dono mostrou o checkout da AMBTotal com "o e-mail não saiu" e
   "Extensão QUEBRADA: esteira/amb"; o motivo dos dois só dava pra ver no navegador dele. A: a entrega de cada empresa, lida do que a rota e a fila gravam · B: a saúde do conector,
   com os módulos de verdade · nunca sai o código, a chave, o endereço de e-mail nem link */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'cx-')), arqMod = path.join(raiz, 'modulos.json'); process.env.CANARIO_MODULOS_FILE = arqMod;
const CC = require('../lib/checkout/ml-codigo-coleta'), F = require('../lib/checkout/ml-coleta-fila'), CE = require('../lib/checkout/config-empresa'), CONS = require('../lib/conector-leitura-consultas');
const lerJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, gravaJson = (f, j) => { fs.writeFileSync(f, JSON.stringify(j)); return true; };
const T0 = Date.parse('2026-12-27T21:29:00-03:00'), CHAVE = 'tbx-CHAVE-de-teste-0123456789';
(async () => {
  const ids = ['girassol', 'good', 'ambtotal'], modulos = ids.map((id) => CE.configCheckout(id).modulo), dir = {};
  for (const [i, m] of modulos.entries()) { const c = path.join(raiz, m, 'cache'); fs.mkdirSync(c, { recursive: true }); dir[ids[i]] = c;
    fs.writeFileSync(path.join(raiz, m, 'base.js'), "const fs = require('fs');\nmodule.exports = { CACHE_DIR: " + JSON.stringify(c) + ", readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, writeJson: () => true };\n"); }
  const est = (id) => CC.estadoDaEmpresa({ CACHE_DIR: dir[id], readJson: lerJson, writeJson: gravaJson }, CHAVE), ver = (agora) => CC.entregaDasEmpresas({ raiz, modulos, chave: CHAVE, agora: () => agora || T0 }), so = (l, id) => l.find((x) => x.empresa === id);
  const NADA = { chave_da_toolbox: 'sem_tentativa', ultima_tentativa: null, ultimo_dia_com_email: null, ultimo_email_em: null, esperando: null };

  /* ═══ A — sem nada; o que saiu; o que espera; o que o servidor de e-mail recusou ═══ */
  for (const x of ver()) { const y = Object.assign({}, x); delete y.empresa; delete y.nome; assert.deepStrictEqual(y, NADA, x.empresa); }
  const mandar = (id, codigo, enviar, agora, email) => { const e = Object.assign({ SMTP_HOST: 'smtp.x.com', SMTP_PORT: 587, EMAIL_USER: 'loja@x.com', EMAIL_PASS: 'SENHA-SMTP', EMAIL_DEST: 'estoque@x.com' }, email), d = Object.assign(est(id), { agora: () => agora });
    return CC.receber({ codigo }, { arquivo: d.arquivo, readJson: lerJson, writeJson: gravaJson, email: e, tag: 'T', nomeEmpresa: id, agora: () => agora, enviarEmail: enviar }).then((r) => { CC.anotarTentativa(d, r.via, r.ok ? null : r.erro);
      const f = F.criarFila({ arquivo: CC.arquivoDaFila(d), readJson: lerJson, writeJson: gravaJson, mandar: async () => null, dia: () => CC.diaBR(agora), agora: () => agora, agendar: () => 0 }); f.chegou({ codigo }, r, CC.diaBR(agora)); return r; }); };
  await mandar('good', 'AB12CD34', async () => {}, T0 - 3600000);
  await mandar('ambtotal', 'ZZ99YY88', async () => {}, T0 - 4 * 86400000);
  await mandar('ambtotal', 'B7646A75', async () => { throw Object.assign(new Error('Connection timeout'), { code: 'ETIMEDOUT' }); }, T0 - 7200000);
  await mandar('girassol', 'C1111111', async () => { throw Object.assign(new Error('Recipient command failed: 550 <estoque@x.com> rejeitado, veja https://ajuda.x/?k=SEGREDO'), { code: 'EENVELOPE', responseCode: 550 }); }, T0 - 600000);
  const l = ver(); assert.deepStrictEqual(l.map((x) => x.empresa).sort(), ids.slice().sort());
  assert.deepStrictEqual([so(l, 'good').ultima_tentativa.resultado, so(l, 'good').ultimo_dia_com_email, so(l, 'good').ultimo_email_em, so(l, 'good').esperando, so(l, 'good').chave_da_toolbox], ['enviado', '2026-12-27', new Date(T0 - 3600000).toISOString(), null, 'aceita']);
  { const a = so(l, 'ambtotal'); assert.deepStrictEqual([a.ultimo_dia_com_email, a.ultima_tentativa.resultado], ['2026-12-23', 'falha_envio'], 'o último dia em que saiu'); assert.deepStrictEqual(a.esperando, { desde: new Date(T0 - 7200000).toISOString(), ultima_em: new Date(T0 - 7200000).toISOString(), tentativas: 1, tenta_sozinho: true, erro: 'o servidor de e-mail (smtp.x.com, porta 587) não atendeu: Connection timeout' }); }
  { const g = so(l, 'girassol'); assert.strictEqual(g.esperando.tenta_sozinho, false, 'recusado: não tenta sozinho'); assert.strictEqual(g.esperando.erro, 'o servidor de e-mail não aceitou: Recipient command failed: 550 <(e-mail)> rejeitado, veja (link)'); assert.strictEqual(g.ultima_tentativa.erro, g.esperando.erro); }
  assert.strictEqual(so(ver(T0 + 86400000), 'ambtotal').esperando, null, 'o código de ontem não espera mais');
  const limpo = (x) => { const t = JSON.stringify(x); for (const s of ['AB12CD34', 'ZZ99YY88', 'B7646A75', 'C1111111', 'x.com>', 'estoque@', 'loja@', 'SENHA-SMTP', 'SEGREDO', CHAVE]) assert.ok(!t.includes(s), 'saiu ' + s); }; limpo(l);

  /* ═══ B — a saúde ═══ */
  { const C = require('../lib/canario-modulos'); C.registrarVivo('amb', '2.1.49'); C.registrar('esteira', 'amb', '2.1.49', 'montou'); const e = lerJson(arqMod, {}), H = 3600000, iso = (h) => new Date(Date.now() - h * H).toISOString();
    Object.assign(e['esteira:amb'], { dias: ['a', 'b', 'c'], visto: 3, ultimo: iso(30), ultimoMontou: iso(30), ultimoCarregou: iso(2), ultimoCarregouAlvo: iso(2), versao: '2.1.30' }); gravaJson(arqMod, e);
    const S = CONS.criarSaude({ coleta: () => l }), s = await S(ids.map((id) => ({ id }))); limpo(s);
    assert.deepStrictEqual(Object.keys(s.codigo_da_coleta.por_empresa).sort(), ids.slice().sort()); assert.strictEqual(s.codigo_da_coleta.por_empresa.ambtotal.esperando.tentativas, 1); assert.ok(/tenta_sozinho/.test(s.codigo_da_coleta.leia));
    const x = s.extensao_toolbox; assert.deepStrictEqual([x.instalada.map((y) => [y.empresa, y.versao]), x.modulos], [[['amb', '2.1.49']], [{ modulo: 'esteira', empresa: 'amb', versao: '2.1.30', dias_com_sinal: 3, ultimo_montou: e['esteira:amb'].ultimoMontou, ultimo_carregou: e['esteira:amb'].ultimoCarregou, fora_de_uso: false }]]);
    assert.deepStrictEqual(x.avisos_na_barra, [{ modulo: 'esteira', empresa: 'amb', tipo: 'quebra', dias: 1, detalhe: 'a página abriu e o módulo não conseguiu aparecer' }]); }
  /* a peça que não dá pra ler diz isso, sem derrubar as outras; e as de produção respondem pelos ids do conector */
  { const s = await CONS.criarSaude({ coleta: () => { throw new Error('disco'); }, extensao: () => { throw new Error('disco'); } })([{ id: 'good' }]); assert.ok(s.codigo_da_coleta.disponivel === false && s.extensao_toolbox.disponivel === false && s.porteiro_do_bling.por_empresa);
    const real = await CONS.criarSaude()(ids.map((id) => ({ id }))); assert.deepStrictEqual(Object.keys(real.codigo_da_coleta.por_empresa).sort(), ids.slice().sort()); assert.ok('esperando' in real.codigo_da_coleta.por_empresa.ambtotal);
    assert.deepStrictEqual(Object.keys((await CONS.criarSaude()([{ id: 'good' }])).codigo_da_coleta.por_empresa), ['good'], 'só as que o conector enxerga'); }
  assert.strictEqual(CC.arquivoDaFila(est('good')), path.join(dir.good, '_ml-codigo-coleta-fila.json'), 'a fila que já está no disco continua a mesma'); assert.ok(/arquivo: cc\.arquivoDaFila\(estado\(\)\)/.test(fs.readFileSync(path.join(__dirname, '../lib/checkout/rotas-comuns.js'), 'utf8')));
  fs.rmSync(raiz, { recursive: true, force: true });
  console.log('✓ o conector diz se o e-mail do código da coleta saiu em cada empresa (e por que não) e o que a extensão mandou, sem código, chave, endereço nem link');
  process.exit(0);   /* a saúde carrega o módulo do Magalu, que deixa um relógio ligado */
})().catch((e) => { console.error(e); process.exit(1); });
