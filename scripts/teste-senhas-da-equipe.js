'use strict';
/* scripts/teste-senhas-da-equipe.js — A SENHA DA EQUIPE NUM LUGAR SÓ (27/12/2026) — lib/http/senhas-da-equipe.
   O que mais importa (o dono: "muito cuidado com as permissões"): ela troca SENHA e nada mais — ninguém ganha tela, empresa nem admin.
   A. a peça; B. os logins DE VERDADE dos módulos, com as listas de hoje: quem entrava onde, com que perfil, continua igual — só a senha
   muda, e a antiga para de abrir em todos; C. o index.js chama antes de tudo. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const raiz = path.join(__dirname, '..');
const S = require('../lib/http/senhas-da-equipe');

const mudo = () => { const t = []; return { t, log: (x) => t.push(x), warn: (x) => t.push(x) }; };

/* ═══ A — a peça ═══ */
{ const env = { EQUIPE_SENHAS: 'Diego:nova-d, lucas:nova-l,Fulano:nova-f', AMBBKP_OPERADORES: 'Diego:velha,Guardalog:g1', GIRABKP_OPERADORES: 'Diego:velha, Lucas : com:dois ,Ygor:y1',
    ESTOQUE_USUARIOS: 'Lucas:velha,Diego:velha:admin,Ygor:y1:func', FRAGIL_USUARIOS: 'diego:velha;Ygor:y1', FRAGIL_USUARIOS_GOOD: 'Lucas:ve:lha', USERS: 'Lucas:velha', AMB_USERS: 'Diego:velha',
    GIRABKP_ADMIN: 'Diego', ESTOQUE_GIRASSOL_USUARIOS: 'Lucas:,Diego:velha', OUTRA: 'Diego:velha', ML_USER_ID: 'Diego:velha' };
  const l = mudo(); S.aplicar(env, l);
  assert.strictEqual(env.AMBBKP_OPERADORES, 'Diego:nova-d,Guardalog:g1', 'quem não está na lista da AMB (Lucas, Fulano) continua fora dela');
  assert.strictEqual(env.GIRABKP_OPERADORES, 'Diego:nova-d, Lucas :nova-l,Ygor:y1', 'a ordem fica, e quem não está em EQUIPE_SENHAS segue com a senha dele');
  assert.strictEqual(env.ESTOQUE_USUARIOS, 'Lucas:nova-l,Diego:nova-d:admin,Ygor:y1:func', 'o perfil fica como está');
  assert.strictEqual(env.ESTOQUE_GIRASSOL_USUARIOS, 'Lucas:,Diego:nova-d', 'quem está sem senha (não entra ali) continua sem');
  assert.strictEqual(env.FRAGIL_USUARIOS, 'diego:nova-d;Ygor:y1');
  assert.strictEqual(env.FRAGIL_USUARIOS_GOOD, 'Lucas:nova-l');
  assert.strictEqual(env.USERS, 'Lucas:nova-l'); assert.strictEqual(env.AMB_USERS, 'Diego:nova-d');
  assert.ok(env.OUTRA === 'Diego:velha' && env.ML_USER_ID === 'Diego:velha' && env.GIRABKP_ADMIN === 'Diego', 'variável que não é lista de senha não muda');
  const txt = l.t.join('\n'); assert.ok(!/nova-|velha/.test(txt) && !/fulano/.test(txt), 'nem senha nem nome desconhecido no log: ' + txt); }
/* perfil aqui não existe: a entrada é recusada inteira, a senha de antes fica e ninguém vira admin */
{ const env = { EQUIPE_SENHAS: 'Lucas:nova:admin,Ygor:,Adriano:a1,adriano:a2,Ana:x;y,Bia:meia,senha,Diego:nova-d', ESTOQUE_USUARIOS: 'Diego:v,Lucas:v:func,Ygor:v,Adriano:v,Ana:v,Bia:v' };
  const l = mudo(), r = S.aplicar(env, l);
  assert.strictEqual(env.ESTOQUE_USUARIOS, 'Diego:nova-d,Lucas:v:func,Ygor:v,Adriano:v,Ana:v,Bia:v');
  assert.deepStrictEqual([...new Set(r.recusados)].sort(), ['', 'adriano', 'ana', 'bia', 'lucas', 'ygor']);
  assert.ok(/lucas/.test(l.t.join()) && !/meia|nova|x;y|a1/.test(l.t.join()), l.t.join()); }
/* sem senha pro login daquela lista = não entra, e continua não entrando (Codex, Expedição #89); no checkout e no Frágil os dois-pontos são da senha */
{ const env = { EQUIPE_SENHAS: 'Ana:nova', USERS: 'Ana::admin', AMB_USERS: 'Ana: :x', ESTOQUE_USUARIOS: 'Diego:v,Ana::admin', AMBBKP_OPERADORES: 'Ana::x', FRAGIL_USUARIOS: 'Ana::x', GOOD_USERS: 'Ana:v:x' }; S.aplicar(env, mudo());
  assert.deepStrictEqual([env.USERS, env.AMB_USERS, env.ESTOQUE_USUARIOS, env.AMBBKP_OPERADORES, env.FRAGIL_USUARIOS, env.GOOD_USERS], ['Ana::admin', 'Ana: :x', 'Diego:v,Ana::admin', 'Ana:nova', 'Ana:nova', 'Ana:nova']); }
/* "Lucas" e "lucas" na mesma lista podem ser duas pessoas: nenhuma muda ali, e o log diz onde; nas outras listas troca (Codex, Devoluções #746) */
{ const env = { EQUIPE_SENHAS: 'Lucas:nova', USERS: 'Lucas:v1,lucas:v2,Diego:v', AMB_USERS: 'LUCAS:v' }, l = mudo(), r = S.aplicar(env, l);
  assert.deepStrictEqual([env.USERS, env.AMB_USERS, r.duvidas], ['Lucas:v1,lucas:v2,Diego:v', 'LUCAS:nova', ['lucas em USERS']]); assert.ok(/lucas em USERS/.test(l.t.join()) && !/nova|v1/.test(l.t.join())); }
/* o pedaço de senha que parece nome não vai pro log */
{ const l = mudo(); S.aplicar({ EQUIPE_SENHAS: 'Diego:pa,segredinho:zz,outrosegredo:a:b', USERS: 'Diego:v' }, l); assert.ok(!/segred/.test(l.t.join()), l.t.join()); }
/* sem a variável, nada muda e nada é dito */
{ const env = { USERS: 'Diego:v', ESTOQUE_USUARIOS: 'Lucas:v' }, l = mudo(); S.aplicar(env, l); assert.deepStrictEqual(env, { USERS: 'Diego:v', ESTOQUE_USUARIOS: 'Lucas:v' }); assert.strictEqual(l.t.length, 0); }

/* ═══ B — os logins de verdade ═══ cada um num processo, com e sem EQUIPE_SENHAS */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'senhas-equipe-'));
const PESSOAS = ['Diego', 'Lucas', 'Ygor', 'Guardalog', 'Estranho'];
const LISTAS = {
  GIRABKP_OPERADORES: 'Diego:velha,Lucas:velha,Ygor:velha', GOODBKP_OPERADORES: 'Diego:velha,Lucas:velha,Ygor:velha', AMBBKP_OPERADORES: 'Diego:velha,Guardalog:velha',
  ESTOQUE_USUARIOS: 'Diego:velha,Lucas:velha,Ygor:velha:func', ESTOQUE_GIRASSOL_USUARIOS: 'Lucas:velha:func,Diego:velha:admin', LIXAS_COMBINAR_USUARIOS: 'Diego:velha,Lucas:velha',
  RESPOSTAS_USUARIOS: 'Diego:velha', GOODIMG_USUARIOS: 'Diego:velha,Ygor:velha', AMBIMG_USUARIOS: 'Diego:velha', FRAGIL_USUARIOS: 'Diego:velha', FRAGIL_USUARIOS_GIRASSOL: 'Lucas:velha',
};
const EQUIPE = PESSOAS.map((p) => p + ':nova-' + p).join(',');
function acessos(equipe) {
  const codigo = `
    require('./lib/http/senhas-da-equipe').aplicar(process.env, { log() {}, warn() {} });
    const saida = {}, pessoas = ${JSON.stringify(PESSOAS)}, O = require('./lib/checkout/operadores');
    for (const senhaDe of ['velha', 'nova']) for (const p of pessoas) {
      const s = senhaDe === 'velha' ? 'velha' : 'nova-' + p;
      for (const e of ['GIRABKP', 'GOODBKP', 'AMBBKP']) saida[senhaDe + '|' + e + '|' + p] = O.senhaConfere(O.lerLista(process.env[e + '_OPERADORES']), p, s) ? 'entra' : null;
      for (const m of ['estoque', 'estoque-girassol', 'lixas-combinar', 'respostas-rapidas', 'good-drive-imagens', 'amb-drive-imagens', 'fragil']) {
        const r = require('./' + m + '/auth').autenticar(p, s);
        saida[senhaDe + '|' + m + '|' + p] = r.ok ? [r.perfil, (r.empresas || []).join('+')].join('/') : null;
      }
    }
    process.stdout.write('@@' + JSON.stringify(saida)); process.exit(0);`;
  const txt = execFileSync(process.execPath, ['-e', codigo], { cwd: raiz, encoding: 'utf8', env: Object.assign({ PATH: process.env.PATH, HOME: TMP, FRAGIL_DATA_DIR: TMP }, LISTAS, equipe ? { EQUIPE_SENHAS: equipe } : {}) });
  return JSON.parse(txt.split('@@')[1]);
}
const antes = acessos(''), depois = acessos(EQUIPE);
const doTipo = (o, t) => Object.fromEntries(Object.entries(o).filter(([k]) => k.startsWith(t + '|')).map(([k, v]) => [k.slice(t.length + 1), v]));
assert.ok(Object.values(doTipo(antes, 'velha')).filter(Boolean).length >= 19, 'o teste montou os acessos de hoje');
assert.ok(Object.values(doTipo(antes, 'nova')).every((v) => v === null));
assert.deepStrictEqual(doTipo(depois, 'nova'), doTipo(antes, 'velha'), 'com a senha nova, cada um entra EXATAMENTE onde entrava, com o mesmo perfil e as mesmas empresas');
assert.ok(Object.values(doTipo(depois, 'velha')).every((v) => v === null), 'a senha antiga não abre mais nada');
assert.strictEqual(depois['nova|AMBBKP|Lucas'], null, 'o funcionário da Girassol não ganha a AMB');
assert.strictEqual(depois['nova|estoque-girassol|Lucas'], 'funcionario/', 'o funcionário que é o 1º da lista não vira admin');
fs.rmSync(TMP, { recursive: true, force: true });

/* ═══ C — antes de tudo no index.js ═══ */
{ const src = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8'), a = src.indexOf("require('./lib/http/senhas-da-equipe').aplicar();");
  assert.ok(a > 0 && a < src.indexOf('saidaSemSegredo.instalar(') && a < src.indexOf("require('./config/empresas')"), 'as senhas entram antes da rede da saída e de qualquer módulo'); }
console.log('senhas-da-equipe: ok');
