'use strict';
/* 26/12/2026 — QUEM ENTROU EM CADA SISTEMA. O dono, depois do conserto do login: "vc tem acesso por conector, cons3gue ver sim". Não dava: nenhum
   login ficava registrado, só no log do Render. Agora cada senha certa e cada errada de quem está na lista conta aqui, por dia, sistema e
   nome: o checkout avisa por lib/checkout/login-tentativas, os outros logins por lib/http/freio-login. É a SENHA CERTA, não "entrou": quem acerta e é
   recusado porque já está aberto em outro celular também conta (Codex #2008). Quem lê: a consulta `quem_entrou` do
   conector (lib/conector-leitura-acessos).
   Só o nome, a contagem e a primeira/última hora: nunca a senha digitada, o IP nem o que alguém escreveu no lugar do nome. Guarda 90 dias.
   Registro é aviso, não trava: se o disco falhar, o login segue (e o log diz). O arquivo ilegível é guardado ao lado, nunca apagado calado.
     anotar(sistema, nome, 'certa' | 'errada')    ler() → { desde, dias: { 'AAAA-MM-DD': { '<sistema>|<nome>': { certa, errada, primeira, ultima } } } } */
const fs = require('fs');
const os = require('os');
const path = require('path');

const DIAS = 90, ESPERA_ERRO_MS = 15000, MAX_POR_DIA = 400;
const arquivo = () => process.env.ACESSOS_ARQUIVO || (fs.existsSync('/data') && !process.env.SESSOES_CELULAR_ARQUIVO ? '/data/acessos.json' : path.join(process.env.SESSOES_CELULAR_ARQUIVO ? path.dirname(process.env.SESSOES_CELULAR_ARQUIVO) : os.tmpdir(), 'acessos.json'));
const diaBR = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const vale = (x) => !!x && typeof x === 'object' && !Array.isArray(x) && !!x.dias && typeof x.dias === 'object' && !Array.isArray(x.dias);

let mem = null, doArquivo = null, gravadoEm = 0, relogio = null;
function carregar() {
  const arq = arquivo();
  if (mem && doArquivo === arq) return mem;
  doArquivo = arq; mem = null; gravadoEm = 0;
  try { const x = JSON.parse(fs.readFileSync(arq, 'utf8')); if (!vale(x)) throw new Error('formato inesperado'); mem = x; }
  catch (e) {
    if (e.code !== 'ENOENT') { console.error('[acessos] registro ilegível — guardado ao lado, começa outro: ' + e.message); try { fs.renameSync(arq, arq + '.ilegivel-' + Date.now()); } catch (e2) { /* segue: é só aviso */ } }
    mem = { desde: new Date().toISOString(), dias: {} };
  }
  return mem;
}
function gravar() {
  if (relogio) { clearTimeout(relogio); relogio = null; }
  gravadoEm = Date.now();
  const arq = arquivo();
  try { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq + '.tmp', JSON.stringify(mem)); fs.renameSync(arq + '.tmp', arq); return true; }
  catch (e) { console.error('[acessos] não gravei o registro de acessos: ' + e.message); return false; }
}
function anotar(sistema, nome, o, agora) {
  try {
    if (o !== 'certa' && o !== 'errada') return;
    const t = agora == null ? Date.now() : agora, r = carregar(), dia = diaBR(t), quando = new Date(t).toISOString();
    const d = Object.prototype.hasOwnProperty.call(r.dias, dia) ? r.dias[dia] : (r.dias[dia] = {});
    const k = String(sistema || '').replace(/^\//, '').slice(0, 40) + '|' + String(nome == null ? '' : nome).trim().slice(0, 200);
    if (!Object.prototype.hasOwnProperty.call(d, k)) { if (Object.keys(d).length >= MAX_POR_DIA) return; d[k] = { certa: 0, errada: 0, primeira: quando }; }
    d[k][o]++; d[k].ultima = quando;
    const corte = diaBR(t - DIAS * 864e5);
    for (const x of Object.keys(r.dias)) if (x < corte) delete r.dias[x];
    /* certa: grava na hora; errada: no máximo uma gravação a cada 15 s (quem chuta senha não faz o disco trabalhar) */
    if (o === 'certa' || Date.now() - gravadoEm > ESPERA_ERRO_MS) gravar();
    else if (!relogio) { relogio = setTimeout(gravar, ESPERA_ERRO_MS); if (relogio.unref) relogio.unref(); }
  } catch (e) { console.error('[acessos] ' + e.message); }
}
const ler = () => JSON.parse(JSON.stringify(carregar()));

module.exports = { anotar, ler, arquivo, DIAS };
