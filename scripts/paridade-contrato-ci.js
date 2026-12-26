'use strict';
/* 26/12/2026 — A PARIDADE DO CONTRATO COM CREDENCIAL (docs/OTIMIZACAO-ACTIONS.md, etapa 3; parecer do Codex de 26/12).
   Roda só no .github/workflows/paridade-contrato.yml, que usa o código da main. Lê o contrato-empresas.json dos DOIS lados pela
   API do GitHub, cada um num commit exato, e só dá verde se os dois chegaram inteiros e são iguais byte a byte.
   - PR: o commit é o ÚLTIMO DO PR. Neste evento o GITHUB_SHA é o da main: usá-lo compararia a main com ela mesma.
   - Recusa (401, 403 de permissão, 404...), corpo inválido e divergência: vermelho na hora, sem tentar até dar certo.
   - 5xx, 429, limite da API, rede, demora e corpo cortado: tenta de novo, com prazo pra operação toda; sem conferir, vermelho.
   Nada do contrato nem da credencial vai pro log: só commits, tamanhos e o código da resposta. */
const https = require('https');
const crypto = require('crypto');

const HOST = 'api.github.com', DONO = 'dimarquesmachado-sys', ARQUIVO = 'contrato-empresas.json';
const MOVER = 'Mover-Pedidos-Aguardando-x-Atendido', DEVOLUCOES = 'GOOD-Devolucoes-x-Marketplaces-x-NFsBLING';
const ESPERAS_MS = [3000, 10000, 20000], PRAZO_MS = 120000, TEMPO_MS = 10000, MAIOR_CORPO = 2 * 1024 * 1024, AVISO_DIAS = 15;
const EH_SHA = /^[0-9a-f]{40}$/;

class Reprovado extends Error {}
class Passageiro extends Error {}

/* UMA ida à API. `rede` existe pro teste apontar pra um servidor local; o programa nunca o passa. */
function pedir(caminho, token, tipo, rede) {
  const { modulo, host, porta, tempoMs } = Object.assign({ modulo: https, host: HOST, porta: 443, tempoMs: TEMPO_MS }, rede);
  return new Promise((ok, nao) => {
    let relogio;
    const fim = (f, v) => { clearTimeout(relogio); f(v); };
    const req = modulo.get({ host, port: porta, path: caminho, headers: { Authorization: 'Bearer ' + token, Accept: tipo, 'User-Agent': 'paridade-contrato', 'X-GitHub-Api-Version': '2022-11-28' } }, (res) => {
      const partes = []; let tamanho = 0;
      res.on('data', (c) => { tamanho += c.length; if (tamanho > MAIOR_CORPO) { fim(nao, new Reprovado('resposta grande demais')); req.destroy(); return; } partes.push(c); });
      res.on('error', () => fim(nao, new Passageiro('a resposta chegou cortada')));
      res.on('close', () => { if (!res.complete) fim(nao, new Passageiro('a resposta chegou cortada')); });
      res.on('end', () => (res.complete ? fim(ok, { status: res.statusCode, cabecalhos: res.headers, corpo: Buffer.concat(partes) }) : fim(nao, new Passageiro('a resposta chegou cortada'))));
    });
    /* o tempo é da resposta INTEIRA: um servidor que pinga um byte de vez em quando não segura a rodada */
    relogio = setTimeout(() => { nao(new Passageiro('demorou demais pra responder')); req.destroy(); }, tempoMs);
    req.on('error', () => fim(nao, new Passageiro('falha de rede')));
  });
}

/* a resposta serve? só o 200 passa; o resto diz se vale tentar de novo */
function classificar(r) {
  if (r.status === 200) return;
  const limite = r.status === 403 && (String(r.cabecalhos['x-ratelimit-remaining']) === '0' || r.cabecalhos['retry-after'] !== undefined);
  if (r.status === 429 || limite) throw new Passageiro('HTTP ' + r.status + ' (limite de consultas do GitHub)');
  if (r.status >= 500) throw new Passageiro('HTTP ' + r.status);
  const porque = r.status === 401 ? ' — credencial inválida ou vencida' : r.status === 403 ? ' — credencial sem permissão' : r.status === 404 || r.status === 410 ? ' — não existe, ou a credencial não alcança' : '';
  throw new Reprovado('HTTP ' + r.status + porque);
}

/* o arquivo que a API devolveu está inteiro? devolve os bytes dele, ou reprova */
function bytesDoContrato(corpo) {
  let j; try { j = JSON.parse(corpo.toString('utf8')); } catch (e) { throw new Reprovado('a resposta não é JSON'); }
  if (!j || j.type !== 'file' || j.path !== ARQUIVO) throw new Reprovado('não é um arquivo no caminho esperado');
  if (j.encoding !== 'base64' || typeof j.content !== 'string') throw new Reprovado('veio sem o conteúdo');
  const b = Buffer.from(j.content, 'base64');
  if (!b.length || b.length !== j.size) throw new Reprovado('conteúdo vazio ou de tamanho diferente do informado');
  /* o identificador do Git é a soma dos próprios bytes: conteúdo trocado ou mal decodificado não bate */
  if (crypto.createHash('sha1').update('blob ' + b.length + '\0').update(b).digest('hex') !== j.sha) throw new Reprovado('o conteúdo não bate com o identificador do Git');
  let c; try { c = JSON.parse(b.toString('utf8')); } catch (e) { throw new Reprovado('o contrato não é JSON válido'); }
  if (!c || typeof c !== 'object' || Array.isArray(c) || !Object.keys(c).length) throw new Reprovado('o contrato está vazio');
  return b;
}

/* qual commit do Mover vale nesta rodada */
function commitDoMover(env) {
  const doPr = env.EVENTO === 'pull_request_target';
  if (!doPr && env.EVENTO !== 'push' && env.EVENTO !== 'schedule') throw new Reprovado('evento não previsto');
  const sha = String((doPr ? env.SHA_DO_PR : env.SHA_DA_MAIN) || '');
  if (!EH_SHA.test(sha)) throw new Reprovado('não veio o commit ' + (doPr ? 'do PR' : 'da main'));
  return sha;
}

/* a rodada inteira. Devolve a frase do verde; qualquer outra coisa é exceção */
async function conferir(env, { rede, esperar = (ms) => new Promise((r) => setTimeout(r, ms)), agora = Date.now, dizer = console.log } = {}) {
  const shaMover = commitDoMover(env);
  if (!env.TOKEN_MOVER) throw new Reprovado('faltou a credencial do Mover');
  if (!env.TOKEN_DEVOLUCOES) throw new Reprovado('faltou a credencial do Devoluções (segredo PARIDADE_DEVOLUCOES_TOKEN do environment paridade-contrato)');
  const limite = agora() + PRAZO_MS;
  const ler = async (quem, caminho, token, tipo) => {
    for (let i = 0; ; i++) {
      try { const r = await pedir(caminho, token, tipo, rede); classificar(r); return r; }
      catch (e) {
        if (!(e instanceof Passageiro)) throw e instanceof Reprovado ? new Reprovado(quem + ': ' + e.message) : e;
        if (i >= ESPERAS_MS.length || agora() + ESPERAS_MS[i] >= limite) throw new Reprovado(quem + ': ' + e.message + ' — não deu pra conferir em ' + (i + 1) + ' tentativa(s)');
        dizer(quem + ': ' + e.message + ' — tento de novo');
        await esperar(ESPERAS_MS[i]);
      }
    }
  };
  const contrato = async (quem, repo, sha, token) => {
    const r = await ler(quem, '/repos/' + DONO + '/' + repo + '/contents/' + ARQUIVO + '?ref=' + sha, token, 'application/vnd.github+json');
    try { return bytesDoContrato(r.corpo); } catch (e) { throw e instanceof Reprovado ? new Reprovado(quem + ': ' + e.message) : e; }
  };
  const ponta = await ler('Devoluções', '/repos/' + DONO + '/' + DEVOLUCOES + '/commits/main', env.TOKEN_DEVOLUCOES, 'application/vnd.github.sha');
  const shaDevolucoes = ponta.corpo.toString('utf8').trim();
  if (!EH_SHA.test(shaDevolucoes)) throw new Reprovado('Devoluções: não veio o commit da main');
  const nosso = await contrato('Mover', MOVER, shaMover, env.TOKEN_MOVER);
  const deles = await contrato('Devoluções', DEVOLUCOES, shaDevolucoes, env.TOKEN_DEVOLUCOES);
  const par = 'Mover ' + shaMover + ' × Devoluções ' + shaDevolucoes;
  if (!nosso.equals(deles)) {
    let i = 0; while (i < nosso.length && i < deles.length && nosso[i] === deles[i]) i++;
    throw new Reprovado('DIVERGENTE a partir do byte ' + i + ' (' + nosso.length + ' × ' + deles.length + ' bytes): ' + par + '. O contrato tem que ser o mesmo nos dois repositórios.');
  }
  /* o GitHub diz quando a credencial vence: avisa antes, e na rodada diária reprova, pra ninguém descobrir no dia */
  const vence = Date.parse(String(ponta.cabecalhos['github-authentication-token-expiration'] || '').replace(' UTC', 'Z').replace(' ', 'T'));
  const dias = Math.floor((vence - agora()) / 86400000);
  if (dias < AVISO_DIAS) {
    const frase = 'a credencial do Devoluções vence em ' + dias + ' dia(s): trocar (docs/OTIMIZACAO-ACTIONS.md, etapa 3)';
    if (env.EVENTO === 'schedule') throw new Reprovado(frase);
    dizer('::warning::' + frase);
  }
  return 'VERIFICADO: contrato idêntico, ' + nosso.length + ' bytes — ' + par;
}

module.exports = { conferir, pedir, bytesDoContrato, ESPERAS_MS, HOST };

if (require.main === module) {
  /* vermelho até prova em contrário: se o programa acabar sem veredito, o código já é 1 */
  process.exitCode = 1;
  conferir(process.env).then((frase) => { console.log(frase); process.exitCode = 0; },
    (e) => { console.log('::error::' + (e instanceof Reprovado ? e.message : 'erro inesperado (' + (e && e.name) + ') — paridade NÃO conferida')); process.exitCode = 1; });
}
