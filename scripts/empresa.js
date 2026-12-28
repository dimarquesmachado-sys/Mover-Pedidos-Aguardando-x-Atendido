#!/usr/bin/env node
'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   ONBOARDING DE EMPRESA — o que falta pra uma loja entrar (14/09/2026).

   Fase 5 da auditoria. O problema que resolve: hoje, pra saber se uma empresa nova
   está pronta, alguém tem que abrir o Render, conferir envs uma a uma e descobrir
   o resto no primeiro erro de produção — de madrugada, porque é quando os crons
   rodam.

   Três comandos:

     node scripts/empresa.js validar <empresa>
       Confere o que JÁ dá pra conferir daqui: registro, colisões, capacidades,
       envs presentes, callbacks, diretório de dados. Sai com código 1 se faltar
       algo que impeça a empresa de subir — serve como portão antes do deploy.

     node scripts/empresa.js plano <empresa>
       Lista os passos de embarque: quais envs criar no Render (por nome exato),
       quais callbacks registrar no Bling e no ML, qual fatia do Supabase, quais
       crons vão nascer e quem é o dono do refresh de cada conta.

     node scripts/empresa.js toolbox <empresa>
       A entrada da empresa na extensão (Toolbox), pronta pra colar, tirada do contrato
       (24/12/2026, Codex A322).

   ⚠️ NUNCA imprime valor de segredo — só o NOME da env e se ela está presente.
   Isso é regra, não gosto: o dono já teve a ADMIN_KEY exposta num link, e uma
   ferramenta de diagnóstico que vaza chave é pior que não ter ferramenta.
   ──────────────────────────────────────────────────────────────────────────── */

const path = require('path');
const fs = require('fs');

const { carregar } = require('../lib/empresas/registro');
const { entradaDaToolbox, jaNaToolbox } = require('../lib/empresas/ficha-toolbox');

/* envs exigidas por capacidade — a lista sai do que as fábricas realmente pedem,
   não de memória: cada nome aqui aparece num criar*() de lib/fiscal. */
const ENVS_POR_CAPACIDADE = {
  fiscal: [
    'BLING_CLIENT_ID', 'BLING_CLIENT_SECRET', 'BLING_REDIRECT_URI',
    'NF_BLING_CLIENT_ID', 'NF_BLING_CLIENT_SECRET', 'NF_BLING_REDIRECT_URI',
  ],
  ml: ['ML_CLIENT_ID', 'ML_CLIENT_SECRET', 'ML_REDIRECT_URI'],
  checkout: ['OPERADORES', 'ADMIN'],
};

/* envs OPCIONAIS: têm padrão no código e só mudam ritmo/limite. Aparecem no plano
   como "ajuste fino", nunca como bloqueio — senão o portão vira ruído e a pessoa
   aprende a ignorar o vermelho. */
const ENVS_OPCIONAIS = {
  fiscal: ['NF_COOLDOWN_MIN', 'NF_PAUSA_MS', 'PAUSA_MS', 'GET_PAUSA_MS', 'MAX_PAGINAS'],
  ml: ['MAX_NFE_ML', 'NF_JANELA_DIAS_F3', 'F3_MAX_CHECAGENS'],
  checkout: ['MAX_PEDIDOS_F1', 'MAX_PEDIDOS_F2', 'F1_REMOVE_MAX', 'F1_REMOVE_ESPERA_MIN'],
};

/* 15/09 (P2 do Codex, revisão) — ME_LOJA_IDS não entrou no mapa fixo acima porque, NAQUELE
   dia, a exigência mudava por empresa: girassol/ambtotal/good (LOJAS_COM_PASTA) tinham o id
   herdado como padrão no boot, então marcar a env como obrigatória fazia "validar" dizer
   "NÃO está pronta" pra empresa que subia e funcionava.

   16/09 (Codex #485, P2) — o padrão herdado SAIU de lib/fiscal/bling-api.js (ver o throw lá
   dentro de canaisDeclarados()). Isso NÃO derruba mais o boot das três empresas com pasta —
   a proteção mudou de lugar na 2ª rodada do mesmo dia (do boot pro USO, pra não levar as
   outras duas junto nem deixar o CI vermelho sem env). O servidor sobe sem o canal; quem
   recusa é a decisão do F1/F2/F3, a cada ciclo, com a causa no log.
   Mesmo assim ME_LOJA_IDS continua obrigatória AQUI, no "validar": subir sem ela é subir com
   a fiscal desligada por trás de um health check verde, e "validar" é o portão que existe
   pra pegar isso ANTES do deploy — não pra copiar o que o boot faz. A distinção que
   justificava LOJAS_COM_PASTA (padrão herdado só pras três com pasta) desapareceu; manter a
   lista faria "validar good" dizer "pronta pra subir" pra uma empresa sem canal nenhum.
   ME_LOJA_IDS é obrigatória pra QUALQUER empresa com a capacidade fiscal, pasta ou não. */

function _capacidades(registro, id) {
  const todas = Object.keys(ENVS_POR_CAPACIDADE);
  return todas.filter(c => registro.temCapacidade(id, c));
}

function _envsDe(registro, id, mapa) {
  const out = [];
  for (const cap of _capacidades(registro, id)) {
    for (const suf of (mapa[cap] || [])) out.push({ cap, nome: registro.nomeEnv(id, suf) });
  }
  return out;
}

/* 17/09 (Codex #485, P2) — mesma regra de parsing de lib/fiscal/bling-api.js
   (canaisDeclarados()): `GOOD_ME_LOJA_IDS=abc` passa em "presente", mas vira ME_LOJA_IDS
   vazio no runtime, e o F1/F2/F3 param igual a se a env não existisse — só que sem o
   "✗ falta" que o validar daria. Estar presente não basta; tem que sobrar pelo menos um
   id numérico depois do parse, senão o portão aprova uma empresa que não vai mover pedido. */
function _meLojaIdsValido(valor) {
  return String(valor || '').split(',').map(x => Number(String(x).trim())).some(n => n && !isNaN(n));
}

/* obrigatórias e opcionais já com ME_LOJA_IDS na lista certa pra esta empresa (ver nota acima). */
function _envsFiscais(registro, id) {
  const obrig = _envsDe(registro, id, ENVS_POR_CAPACIDADE);
  const opc = _envsDe(registro, id, ENVS_OPCIONAIS);
  if (_capacidades(registro, id).includes('fiscal')) {
    obrig.push({ cap: 'fiscal', nome: registro.nomeEnv(id, 'ME_LOJA_IDS'), validar: _meLojaIdsValido });
  }
  return { obrig, opc };
}

function validar(alvo) {
  const registro = carregar({ servico: 'mover-pedidos' });
  const e = registro.obter(alvo);
  if (!e) {
    console.error('✗ "' + alvo + '" não está no contrato-empresas.json.');
    console.error('  O primeiro passo é o registro: sem ele, nada do resto existe.');
    return 1;
  }

  console.log('Empresa: ' + e.nome + '  (id canônico: ' + e.id + ')');
  console.log('  slug HTTP: ' + (e.slugHttp || '(raiz)') + '   |   prefixo de env: ' + (e.prefixoEnv || '(vazio)'));
  console.log('  aliases: ' + ((e.aliases || []).join(', ') || '—'));

  const caps = _capacidades(registro, e.id);
  console.log('  capacidades: ' + (caps.join(', ') || '(nenhuma declarada)'));

  let problemas = 0;

  if (!caps.length) {
    console.log('\n✗ nenhuma capacidade declarada — a empresa não vai montar nada.');
    problemas++;
  }

  const { obrig, opc } = _envsFiscais(registro, e.id);
  const faltando = obrig.filter(x => !process.env[x.nome]);
  const invalidas = obrig.filter(x => process.env[x.nome] && x.validar && !x.validar(process.env[x.nome]));
  console.log('\nEnvs obrigatórias: ' + (obrig.length - faltando.length - invalidas.length) + '/' + obrig.length + ' presentes e válidas');
  for (const f of faltando) console.log('  ✗ falta ' + f.nome + '   (capacidade: ' + f.cap + ')');
  for (const f of invalidas) console.log('  ✗ ' + f.nome + ' está presente mas com valor inválido   (capacidade: ' + f.cap + ')');
  problemas += faltando.length + invalidas.length;

  /* 16/09 (P2 do Codex) — PRESENÇA NÃO É VALIDADE. `GOOD_ME_LOJA_IDS=abc` passava aqui como
     "presente" e o validar saía "pronta", mas em produção a lista de canais fica vazia e o F1
     e o F3 se recusam a rodar. O portão que aprova uma configuração quebrada é pior que não
     ter portão: ele dá a confirmação que faz o dono seguir pro deploy.
     Só o formato que dá pra conferir daqui — conteúdo é o `preflight` que prova. */
  const FORMATO = {
    ME_LOJA_IDS: {
      ok: (v) => String(v).split(',').map(x => x.trim()).filter(Boolean).every(x => /^\d+$/.test(x)) &&
                 String(v).split(',').some(x => x.trim()),
      leia: 'lista de ids numéricos separados por vírgula (ex.: 206017293 ou 206017293,206069383)',
    },
    SITUACAO_AGUARDANDO: { ok: (v) => /^\d+$/.test(String(v).trim()), leia: 'um id numérico' },
  };
  const malformadas = [];
  for (const x of obrig) {
    const v = process.env[x.nome];
    if (!v) continue;                                  // ausência já foi contada acima
    const sufixo = Object.keys(FORMATO).find(k => x.nome.endsWith(k));
    if (!sufixo) continue;
    if (!FORMATO[sufixo].ok(v)) malformadas.push({ nome: x.nome, leia: FORMATO[sufixo].leia });
  }
  for (const m of malformadas) {
    console.log('  ✗ ' + m.nome + ' está presente mas MALFORMADA — esperado: ' + m.leia);
  }
  problemas += malformadas.length;

  const semOpc = opc.filter(x => !process.env[x.nome]);
  if (semOpc.length) {
    console.log('\nAjuste fino (tem padrão no código, não bloqueia): ' + semOpc.length + ' env(s) não definida(s)');
  }

  /* dono do refresh: duas contas renovando o mesmo token de uso único é o risco que a
     auditoria pôs no topo — aqui ele aparece ANTES de embarcar, não depois. */
  const contas = e.contas || {};
  /* 16/09 — o contrato v12 mudou a forma disto e o aviso saía "[object Object]": `dono_hoje` é
     um OBJETO por integração (bling, ml, ...) com a LISTA de serviços que renovam hoje, não um
     texto. Ler como texto não só imprimia lixo como escondia o que importa — mais de um
     serviço na lista é o conflito ATIVO de refresh, que é o risco nº 1 da auditoria. */
  const donoPorIntegracao = e.donoHoje && typeof e.donoHoje === 'object' ? e.donoHoje : {};
  for (const [integracao, quem] of Object.entries(donoPorIntegracao)) {
    if (integracao.startsWith('_')) continue;                 // _nota e afins
    const lista = Array.isArray(quem) ? quem : (quem ? [quem] : []);
    if (registro.donosEmConflito(e.id, integracao, lista).length) {
      console.log('\n⚠ CONFLITO ATIVO em "' + integracao + '": ' + lista.join(' e ') +
        ' renovam o mesmo token. O refresh é de uso único — um deles fica com token morto.');
    } else if (lista.length === 1 && lista[0] !== 'mover-pedidos') {
      console.log('\n⚠ "' + integracao + '" é renovada por "' + lista[0] +
        '" — este serviço deve LER o token, nunca renovar.');
    }
  }

  console.log(problemas ? '\n✗ ' + problemas + ' pendência(s) — a empresa NÃO está pronta pra subir.'
                        : '\n✓ pronta: registro, capacidades e envs obrigatórias no lugar.');
  return problemas ? 1 : 0;
}

function plano(alvo) {
  const registro = carregar({ servico: 'mover-pedidos' });
  const e = registro.obter(alvo);
  if (!e) {
    console.error('✗ "' + alvo + '" não está no contrato. Comece adicionando o registro em contrato-empresas.json.');
    return 1;
  }
  const caps = _capacidades(registro, e.id);
  const base = process.env.HOST_PUBLICO || 'https://mover-pedidos-aguardando-x-atendido.onrender.com';
  const slug = e.slugHttp || '';

  console.log('PLANO DE EMBARQUE — ' + e.nome + ' (' + e.id + ')\n');

  console.log('1. Envs no Render (nome EXATO; o valor você cola lá, nunca aqui):');
  for (const x of _envsFiscais(registro, e.id).obrig) {
    console.log('   ' + (process.env[x.nome] ? '✓' : '·') + ' ' + x.nome);
  }

  console.log('\n2. Callbacks a registrar no aplicativo de cada conta:');
  if (caps.includes('fiscal')) {
    console.log('   Bling (Mover-Pedidos):  ' + base + slug + '/callback');
    console.log('   Bling (Corrigir-NFs):   ' + base + slug + '/callback-nf');
  }
  if (caps.includes('ml')) console.log('   Mercado Livre:          ' + base + slug + '/callback-ml');

  console.log('\n3. Autorização inicial (uma vez, depois das envs):');
  console.log('   abrir o callback acima e autorizar; se o redirect não puder ser usado,');
  console.log('   o POST ' + base + slug + '/setup aceita o code à mão.');

  /* 15/09 — a EXPEDIÇÃO muda pra onde o checkout manda o pedido conferido, e isso é decisão
     de operação que ninguém adivinha lendo código. O plano diz o efeito em vez de deixar o
     dono lembrar: sem app de Expedição não existe etapa depois da conferência. */
  {
    const temExp = registro.temCapacidade(e.id, 'expedicao') === true;
    console.log('\n4. Expedição (muda o destino do pedido conferido):');
    if (temExp) {
      console.log('   esta empresa TEM app de Expedição: o checkout manda o conferido pra VERIFICADO,');
      console.log('   e o app move pra DESPACHADOS quando a equipe bipa na entrega à transportadora.');
    } else {
      console.log('   esta empresa NÃO tem app de Expedição: não há etapa depois da conferência, então');
      console.log('   o checkout manda o pedido conferido DIRETO pra DESPACHADOS.');
      console.log('   ⚠️ a env de VERIFICADO desta empresa recebe o id do DESPACHADOS dela — não é engano.');
      console.log('   Se um dia ela ganhar Expedição, declare "expedicao" nas capacidades e troque a env.');
    }
    console.log('   (o /descobrir-ids já sugere o id certo pros dois casos)');
  }

  console.log('\n5. Dados:');
  console.log('   fatia do Supabase:  vendas_historico?empresa=eq.' + e.id);
  console.log('   sufixo de tabelas:  ' + (e.sufixoTabelas || '(nenhum)'));
  console.log('   diretório de dados: /data/' + e.id + '   (precisa ser disco persistente no Render)');

  console.log('\n6. Crons que vão nascer:');
  console.log('   expediente a cada 3 min · virada 00:10 · manhã (06:00, 06:30, 07:00) · NFs a cada 5 min');
  console.log('   F3 (NF-e→ML): em minuto ESCALONADO, escolhido automaticamente entre os livres —');
  console.log('   as empresas não podem disparar no mesmo minuto ou brigam pela cota do Bling.');

  console.log('\n7. Ativação:');
  console.log('   EMPRESAS deve conter "' + e.id + '" (ou estar vazia, que ativa todas as do contrato).');
  console.log('   SKIP_EMPRESAS desliga qualquer módulo por id ou alias.');

  console.log('\n8. Extensão (Toolbox):');
  if (jaNaToolbox(e.id)) console.log('   ✓ já está em toolbox-extensao/tb-empresas.js');
  else _imprimirToolbox(entradaDaToolbox(e.id, { registro }), '   ');

  console.log('\nDepois de tudo: node scripts/empresa.js validar ' + e.id);
  return 0;
}

function _imprimirToolbox(t, recuo) {
  console.log(recuo + 'Em toolbox-extensao/tb-empresas.js, dentro de TB_EMPRESAS:');
  console.log(t.linha);
  console.log(recuo + 'E no fim da lista TB_ORDEM: ' + t.ordem);
  console.log(recuo + 'Troque o `curto` (o nome no menu) e o `emoji`. ' + (t.ficha.sem.includes('mm') ? 'Sem Madeira Madeira no contrato, o módulo sai desligado.' : ''));
  console.log(recuo + 'O Cookie Bling e o NF-e Fulfillment nascem desligados: precisam do `blingFull`, medido no Bling dela (tela de importar NF em lote): a `conta` (o número do initForm), a loja e a unidade de cada Full. Faltando um, a importação daquele Full é recusada.');
  console.log(recuo + 'As Respostas Rápidas e o Frágil já a atendem quando ela estiver ligada neste serviço. Login do Frágil só dela, no Render: FRAGIL_USUARIOS_' + t.chave.toUpperCase() + ' (o FRAGIL_USUARIOS já entra em todas).');
  console.log(recuo + 'Depois: subir a versão no manifest.json e instalar a Toolbox no navegador da empresa.');
}

function toolbox(alvo) {
  const registro = carregar({ servico: 'mover-pedidos' });
  const t = entradaDaToolbox(alvo, { registro });
  if (!t) {
    console.error('✗ "' + alvo + '" não está no contrato. Comece adicionando o registro em contrato-empresas.json.');
    return 1;
  }
  if (jaNaToolbox(t.chave)) { console.log('✓ "' + t.chave + '" já está em toolbox-extensao/tb-empresas.js — nada a colar.'); return 0; }
  _imprimirToolbox(t, '');
  return 0;
}

const [cmd, alvo] = process.argv.slice(2);
const COMANDOS = { validar, plano, toolbox };
if (!cmd || !alvo || !Object.hasOwn(COMANDOS, cmd)) {
  console.log('uso: node scripts/empresa.js validar <empresa>');
  console.log('     node scripts/empresa.js plano <empresa>');
  console.log('     node scripts/empresa.js toolbox <empresa>');
  process.exit(2);
}
process.exit(COMANDOS[cmd](alvo));
