'use strict';
/* 08/12/2026 — O BACKUP RECUPERA A RODADA DE SEPARAÇÃO EM ANDAMENTO (2ª revisão do GPT, 08/12: "Criei saldo por posição e uma lista
   de separação para GOOD e Girassol. Depois restaurei cada tipo de backup em uma pasta vazia. O completo recuperou os quatro
   arquivos idênticos. O essencial recuperou zero, porque exclui toda a pasta cache-offline, onde o WMS guarda saldos e listas").

   Com o módulo DE PRODUÇÃO (backup-github/index.js), um /data de mentira (tar de verdade) e o GitHub de mentira: nas DUAS
   empresas do galpão, a contagem (galpao-estoque), uma lista de separação ABERTA (galpao-separacao), os conferidos e o resto do
   estado que mora no cache-offline; e a pasta de um pedido (o cache que o ciclo rebaixa). Cada tipo de backup é decifrado e
   aberto numa pasta VAZIA, e o que voltou é comparado byte a byte com o original:
     · COMPLETO — tudo;
     · ESSENCIAL — todo o estado (o WMS, os conferidos, custos, config fiscal… das duas), sem o cache dos pedidos (a pasta de
       cada um e o manifesto, o índice delas — Codex #1187: o manifesto sem as pastas faria o ciclo pular os pedidos) nem o
       arquivo dos finalizados.
   E com dezenas de milhares de pastas de pedido o essencial ainda sai (a lista do que fica de fora não cabe na linha de comando). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process'), { execFileSync } = cp;
/* o tamanho do que vai na linha de comando do `tar` (o backup pega o spawn ao carregar: isto vem antes) */
let linhaDoTar = 0; const spawnReal = cp.spawn;
cp.spawn = function (cmd, args) { if (cmd === 'tar') linhaDoTar = Math.max(linhaDoTar, args.join(' ').length); return spawnReal.apply(this, arguments); };
const vigia = setTimeout(() => { console.error('FALHOU: o teste travou — 120s'); process.exit(1); }, 120000);

/* o /data de mentira: as duas empresas do galpão com o WMS em uso */
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'data-wms-'));
const grava = (rel, conteudo) => { const f = path.join(DATA, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo)); return rel; };
const ESTADO = [], PEDIDOS = [];
for (const emp of ['girassol', 'good']) {
  const c = 'cache-offline/' + emp + '/';
  ESTADO.push(grava(c + 'galpao-estoque.json', { itens: { 'A-01-01-01': { ['P-' + emp]: { qtd: 7, master: true, por_caixa: 10 } } } }));
  ESTADO.push(grava(c + 'galpao-separacao.json', { listas: { L1: { id: 'L1', estado: 'aberta', pedidos: [{ id: '9001' }], linhas: [{ chave: 'P-' + emp, pegar: [{ endereco: 'A-01-01-01', qtd: 3, pegou: 1 }] }] } } }));
  ESTADO.push(grava(c + 'conferidos.json', { 9000: { user: 'ana', conferido_em: '2026-12-08T10:00:00Z' } }));
  for (const f of ['galpao-entradas.json', 'galpao-trava-separacao.json', 'galpao-aprovacoes.json', 'reservas.json', 'resgates-parados.json',
    'sku-localizacao.json', '_custos.json', '_config-fiscal.json', 'ean-indice.json'])
    ESTADO.push(grava(c + f, { de: emp, arquivo: f }));
  /* 23/12: o DRE (docs/NORTE-DRE.md) — a configuração, os lançamentos e os ANEXOS (boleto, comprovante, NF) */
  for (const f of ['dre-config.json', 'dre-lancamentos.json', 'dre-anexos/A1.pdf', 'dre-anexos/A12.jpg']) ESTADO.push(grava(c + f, { de: emp, arquivo: f }));
  /* 25/12: o Financeiro (docs/NORTE-FINANCAS.md) — a lista e os arquivos guardados (extrato, guia, fatura) */
  for (const f of ['financas/indice.json', 'financas/F1.pdf', 'financas/F12.xlsx']) ESTADO.push(grava(c + f, { de: emp, arquivo: f }));
  /* o cache dos pedidos (o que o ciclo rebaixa do Bling/ML): a pasta de um pedido E o manifesto, o índice delas — o ciclo pula
     o pedido que o manifesto diz pronto sem olhar a pasta (Codex #1187): os dois vão juntos, nos dois tipos */
  PEDIDOS.push(grava(c + '9001/pedido.json', { id: '9001', itens: [{ sku: 'P-' + emp, qtd: 3 }] }));
  PEDIDOS.push(grava(c + '9001/etiqueta.zpl', '^XA^FDetiqueta^FS^XZ'));
  PEDIDOS.push(grava(c + 'manifest.json', { 9001: { numero: '9001', tem_etiqueta: true, schema: 9 } }));
}
/* o que não é pasta de pedido — mesmo começando com dígito, ou dentro do cache-offline — fica */
ESTADO.push(grava('cache-offline/good/2026-12-recontagem/folha.json', { nao: 'é pasta de pedido' }));
ESTADO.push(grava('cache-offline/emitente-descoberto.json', { x: 1 }));
ESTADO.push(grava('galpao-enderecos.json', { enderecos: ['A-01-01-01'] }));
ESTADO.push(grava('tokens.json', { access_token: 'SEGREDO-BLING' }));
const ARQUIVO = [grava('arquivo-girassol/9000/etiqueta.zpl', '^XA^XZ')];

process.env.BACKUP_DATA_DIR = DATA;
process.env.BACKUP_GITHUB_TOKEN = 'ghp_teste';
process.env.BACKUP_GITHUB_REPO = 'dono/backup-teste';
process.env.BACKUP_APELIDO = 'teste';
const SENHA = 'uma-senha-bem-comprida-de-teste-com-mais-de-32-chars';
process.env.BACKUP_CHAVE = SENHA;
delete process.env.BACKUP_SEM_CIFRA; delete process.env.BACKUP_EXCLUIR;

/* o GitHub de mentira (privado; guarda o que subiu) */
let recebido = null;
const fakeFetch = async (url, opts) => {
  const u = String(url), m = (opts && opts.method) || 'GET';
  const resp = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body, text: async () => JSON.stringify(body) });
  if (m === 'GET' && u === 'https://api.github.com/repos/dono/backup-teste') return resp(200, { private: true, visibility: 'private', default_branch: 'main' });
  if (m === 'GET' && /\/releases\/tags\//.test(u)) return resp(404, { message: 'Not Found' });
  if (m === 'POST' && /\/releases$/.test(u)) return resp(201, { id: 77, assets: [] });
  if (m === 'POST' && /uploads\.github\.com/.test(u)) {
    const partes = []; for await (const c of opts.body) partes.push(Buffer.from(c));
    recebido = Buffer.concat(partes);
    return resp(201, { id: 1, name: 'x', size: recebido.length });
  }
  if (m === 'GET' && /\/releases\?per_page/.test(u)) return resp(200, []);
  return resp(204, null);
};
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: fakeFetch };
const modulo = () => { delete require.cache[require.resolve('../backup-github/index.js')]; return require('../backup-github/index.js'); };
const CIFRA = require('../lib/backup-cifra');

/* roda o backup do tipo, decifra o que subiu e abre numa pasta VAZIA → a pasta do /data restaurado */
const lixo = [];
async function restaurar(tipo) {
  recebido = null;
  const r = await modulo()._interno.rodarBackup('teste', tipo);
  assert.ok(r.ok === true && recebido, tipo + ': o backup tinha que subir — ' + JSON.stringify(r));
  const enc = path.join(os.tmpdir(), 'wms-' + tipo + '-' + process.pid + '-' + Date.now() + '.enc'), tar = enc.replace(/\.enc$/, '.tar.gz');
  fs.writeFileSync(enc, recebido);
  await CIFRA.decifrarArquivo(enc, SENHA, tar);
  const vazia = fs.mkdtempSync(path.join(os.tmpdir(), 'restaurado-' + tipo + '-'));
  lixo.push(vazia);
  assert.deepStrictEqual(fs.readdirSync(vazia), [], 'a pasta começa vazia');
  execFileSync('tar', ['-xzf', tar, '-C', vazia]);
  fs.unlinkSync(enc); fs.unlinkSync(tar);
  return path.join(vazia, path.basename(DATA));
}
const igual = (dir, rel) => fs.existsSync(path.join(dir, rel)) && fs.readFileSync(path.join(dir, rel)).equals(fs.readFileSync(path.join(DATA, rel)));

(async () => {
  const _log = console.log; console.log = () => {};
  let falhou = null;
  try {
    const completo = await restaurar('completo');
    assert.deepStrictEqual(ESTADO.concat(PEDIDOS, ARQUIVO).filter((rel) => !igual(completo, rel)), [], 'o COMPLETO volta com tudo, byte a byte');

    const essencial = await restaurar('essencial');
    assert.deepStrictEqual(ESTADO.filter((rel) => !igual(essencial, rel)), [],
      'o ESSENCIAL volta com o estado: a contagem, a lista aberta, os conferidos e o resto do cache-offline das duas empresas');
    assert.deepStrictEqual(PEDIDOS.concat(ARQUIVO).filter((rel) => fs.existsSync(path.join(essencial, rel))), [],
      'o ESSENCIAL não leva o cache dos pedidos (a pasta de cada um e o manifesto) nem o arquivo dos finalizados (o ciclo rebaixa)');

    /* dezenas de milhares de pastas de pedido: o essencial ainda sai, e sem elas (pastas vazias bastam — é o nome que conta) */
    const base = path.join(DATA, 'cache-offline', 'girassol');
    for (let i = 0; i < 50000; i++) fs.mkdirSync(path.join(base, String(30000000000 + i)));
    linhaDoTar = 0; const muitas = await restaurar('essencial');
    /* 26/12: conferido no tamanho, e não em estourar — o limite muda de máquina pra máquina (aqui 2 MB, no GitHub 4 MB, e lá passava) */
    assert.ok(linhaDoTar > 0 && linhaDoTar < 10000, 'a lista do que fica de fora voltou pra linha de comando do tar: ' + linhaDoTar + ' letras');
    assert.deepStrictEqual(ESTADO.filter((rel) => !igual(muitas, rel)), [], 'com 50 mil pastas de pedido o estado continua voltando');
    const sobrou = fs.readdirSync(path.join(muitas, 'cache-offline', 'girassol')).filter((n) => /^\d+$/.test(n));
    assert.deepStrictEqual(sobrou, [], 'com 50 mil pastas de pedido nenhuma entra no essencial');
  } catch (e) { falhou = e; }
  console.log = _log;
  clearTimeout(vigia);
  for (const d of lixo.concat([DATA])) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* segue */ } }
  if (falhou) { console.error('FALHOU:', falhou.message); process.exit(1); }
  console.log('ok — o backup recupera a rodada de separação: o completo com tudo; o essencial com o estado do cache-offline (WMS, conferidos, custos…) das duas empresas, sem o cache dos pedidos (as pastas e o manifesto) nem o arquivo dos finalizados — e ainda sai com 50 mil pastas de pedido');
})();
