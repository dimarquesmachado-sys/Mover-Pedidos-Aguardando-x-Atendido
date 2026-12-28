'use strict';

/**
 * Canário dos MÓDULOS de extensão (29/08 — pedido do dono).
 *
 * O padrão que dói: o marketplace muda uma URL, o content script deixa de ser injetado e
 * NADA dá erro — o painel simplesmente não aparece mais e ninguém percebe por semanas.
 * Aconteceu duas vezes no mesmo dia (Respostas e o domínio novo do ML).
 *
 * Cada módulo manda um "sinal de vida" quando MONTA na página (a extensão limita a 1x/dia).
 * Aqui guardamos o último sinal e há quantos dias distintos ele apareceu. O alerta é por
 * QUEDA DE PADRÃO: módulo que tinha rotina (>= DIAS_PADRAO dias com sinal) e sumiu por
 * DIAS_MUDO. Módulo que nunca sinalizou não alerta — pode ser algo que a empresa não usa.
 */

const fs = require('fs');
const path = require('path');

const ESTADO_FILE = process.env.CANARIO_MODULOS_FILE || '/data/canario-modulos.json';
const DIAS_PADRAO = 3;    // precisa ter aparecido em 3 dias distintos pra virar "rotina"
const DIAS_MUDO   = 7;    /* 29/08 (decisão do dono): 3 dias acusava um fim de semana
   prolongado sem usar o módulo — falso positivo repetido ensina a IGNORAR o aviso, que é o
   pior desfecho pra um canário. 7 dias cobre feriado emendado e ainda descobre a quebra em
   uma semana, no lugar dos meses de antes. */
const MAX_REGISTROS = 60; // trava de tamanho: ids desconhecidos não podem inchar o arquivo
/* 30/11 — o canário acusava QUEBRA que não era (o aviso "Extensão sem sinal: nf/amb, respostas/amb, nf/good"; dado do
   dono: nf/amb com "montou" HOJE e mesmo assim "a página abriu e o módulo não conseguiu aparecer"):
   (1) CORRIDA: o "carregou" e o "montou" saem da MESMA abertura de página, com milissegundos de diferença, e chegam aqui
       em qualquer ordem. O "carregou" chegando depois do "montou" virava quebra. Agora ele só conta como quebra se veio
       MARGEM_CORRIDA_MS ou mais depois do último "montou" — e como cada fase sinaliza 1x por dia, a quebra de verdade
       aparece como "carregou hoje, montou ontem" (horas de diferença, não milissegundos);
   (2) FORA DO ALVO: o Respostas é injetado em TODA página de /vendas/ do ML, mas só monta na conversa — abrir a lista de
       vendas sem abrir mensagem virava "quebra". A Toolbox 2.1.26 só manda "carregou" na página onde o módulo DEVE
       montar, e diz isso (alvo:true). O "carregou" sem essa marca (versão antiga) desses módulos não conta como quebra:
       eles ficam só com a regra do silêncio até a Toolbox ser atualizada. */
const MARGEM_CORRIDA_MS = 10 * 60 * 1000;
const CARREGA_FORA_DO_ALVO = ['respostas'];
/* 19/12 — o dono, com a Toolbox recém-instalada e tudo funcionando, viu na barra "Extensão sem sinal: devolucoes/amb,
   mm/girassol": "pq aparece isso de extensão sem sinal? será q é msg velha? se sim, remove dali". Nada estava quebrado:
   (1) o `devolucoes` monta no NOSSO site (o painel de Devoluções), e o sinal leva a empresa do NAVEGADOR (a da Toolbox),
       não a do painel aberto: abrir "Devoluções AMB" no navegador de outra empresa não conta pra AMB — o silêncio dele é
       só "ninguém abriu o painel naquele navegador". Num site nosso o endereço não muda sozinho, e a quebra de verdade
       (a página abre e a ponte não responde) continua acusando no mesmo dia. → o silêncio desses módulos não alerta;
   (2) o `mm` da Girassol estava parado porque a loja está de férias. O silêncio alertava PRA SEMPRE, até o módulo voltar
       a aparecer — o aviso velho que ensina a ignorar a barra. → o silêncio alerta de DIAS_MUDO até DIAS_FORA_DE_USO; passou
       disso, o módulo é dado como fora de uso e sai da barra (segue no diagnóstico, marcado). Voltou a aparecer, volta a
       ser vigiado;
   (3) a barra dizia "sem sinal" pra tudo e não dizia há quanto tempo — a rota do alerta não passava o `tipo` (a "QUEBRADA"
       nunca aparecia com esse nome). Agora passa, e a barra diz "sem uso" com os dias. */
const DIAS_FORA_DE_USO = 21;
const SITIO_PROPRIO = ['devolucoes'];
/* 19/12 (2) — o dono, logo depois: "agora aparece assim: ⚠️ Extensão QUEBRADA: mm/girassol". O `mm` manda o "carregou" em
   QUALQUER página do painel do Madeira Madeira (a de login também) e o "montou" só quando a LEITURA DOS LOTES responde
   (toolbox-extensao/ct-mm.js) — o que pede o painel logado e, de fora do Brasil, a VPN. Ali "carregou sem montar" não prova
   que a extensão quebrou: quase sempre é o painel aberto sem login. Dizer "QUEBRADA" é afirmar uma causa que o dado não
   mostra. O módulo que só "monta" com a sessão do site de fora sai com o tipo 'sem_leitura' e com o que conferir; os outros
   continuam 'quebra'. (Módulo → o que dizer.) */
const LEITURA_COM_SESSAO = { mm: 'o painel do Madeira Madeira abriu e a Toolbox não leu os lotes — confira se o painel está logado e a VPN ligada' };
/* 27/12 — o dono, no dashboard da AMB: "Pq fica mostrando extensao quebrada". Até a Toolbox 2.1.48 o `devolucoes` só dizia "montou" quando o painel PERGUNTAVA (ao emitir uma
   NF): abrir a tela de Devoluções sem emitir nada mandava "carregou" sozinho, e isso virava "QUEBRADA". A 2.1.49 confirma sempre. Do navegador que ainda não atualizou, o
   "carregou" desse módulo não prova quebra. (Módulo → a 1ª versão em que prova; sem a versão no sinal, é antiga.) */
const PROVA_DESDE = { devolucoes: '2.1.49' };
function versaoProva(r) {
  const min = Object.prototype.hasOwnProperty.call(PROVA_DESDE, r.modulo) ? PROVA_DESDE[r.modulo] : null; if (!min) return true;
  const n = (v) => String(v || '').split('.').map((x) => parseInt(x, 10) || 0), a = n(r.versao), b = n(min);
  for (let i = 0; i < b.length; i++) if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i];
  return true;
}
const semLeituraDe = (modulo) => (Object.prototype.hasOwnProperty.call(LEITURA_COM_SESSAO, modulo) ? LEITURA_COM_SESSAO[modulo] : null);

const MODULOS_CONHECIDOS = ['respostas', 'fragil', 'nf', 'mm', 'devolucoes', 'esteira'];
const EMPRESAS = require('./empresas').lista();   /* 30/08: vem da env EMPRESAS */

function hoje() { return new Date().toISOString().slice(0, 10); }

function ler() {
  try {
    if (!fs.existsSync(ESTADO_FILE)) return {};
    return JSON.parse(fs.readFileSync(ESTADO_FILE, 'utf8')) || {};
  } catch (e) { return {}; }
}

function salvar(estado) {
  try {
    fs.mkdirSync(path.dirname(ESTADO_FILE), { recursive: true });
    require('./escrita-atomica').gravarAtomico(ESTADO_FILE, JSON.stringify(estado, null, 2));
  } catch (e) { console.error('[canario-modulos] nao gravou:', e.message); }
}

/** Sinal de vida vindo da extensão. Devolve false se o registro for recusado.
 *  `alvo` (Toolbox 2.1.26+): o "carregou" veio da página onde o módulo DEVE montar. */
function registrar(modulo, empresa, versao, fase, alvo) {
  const mod = String(modulo || '').toLowerCase().slice(0, 30);
  const emp = String(empresa || '').toLowerCase().slice(0, 20);
  if (!MODULOS_CONHECIDOS.includes(mod)) return false;   // ignora id desconhecido (nao incha o arquivo)
  /* 29/08: empresa é OBRIGATÓRIA — sinal sem ela criava a chave "<modulo>:sem-empresa",
     um registro órfão que nunca mais recebe sinal e polui o diagnóstico. */
  if (!emp || !EMPRESAS.includes(emp)) return false;
  const chave = mod + ':' + emp;
  const estado = ler();
  if (!estado[chave] && Object.keys(estado).length >= MAX_REGISTROS) return false;
  const r = estado[chave] || { modulo: mod, empresa: emp, dias: [], visto: 0 };
  const d = hoje();
  const f = (fase === 'carregou' || fase === 'montou') ? fase : 'montou';   /* compat: sinal antigo = montou */
  /* CARREGOU = o script foi injetado na página-alvo (você abriu o site).
     MONTOU  = ele conseguiu de fato aparecer/funcionar ali.
     Guardar os dois separados é o que distingue QUEBRA de INATIVIDADE:
     carregou sem montar = a página mudou e o módulo não consegue mais agir. */
  if (f === 'montou') {
    if (r.dias[r.dias.length - 1] !== d) {
      r.dias.push(d);
      if (r.dias.length > 30) r.dias = r.dias.slice(-30);
    }
    r.ultimo = new Date().toISOString();
    r.visto = r.dias.length;
    r.ultimoMontou = r.ultimo;
  } else {
    r.ultimoCarregou = new Date().toISOString();
    r.diaCarregou = d;
    if (alvo === true) r.ultimoCarregouAlvo = r.ultimoCarregou;
  }
  if (versao) r.versao = String(versao).slice(0, 20);
  estado[chave] = r;
  salvar(estado);
  return true;
}

/* Heartbeat: a extensão avisa 1x/dia que está instalada e viva, mesmo que o dono não
   visite site nenhum. Sem ele, "nem carregou" pode ser extensão removida ou navegador
   parado — com ele, dá pra dizer qual dos dois. */
function registrarVivo(empresa, versao) {
  const emp = String(empresa || '').toLowerCase().slice(0, 20);
  if (!EMPRESAS.includes(emp)) return false;
  const estado = ler();
  const chave = '_extensao:' + emp;
  const r = estado[chave] || { extensao: true, empresa: emp };
  r.ultimo = new Date().toISOString();
  if (versao) r.versao = String(versao).slice(0, 20);
  estado[chave] = r;
  salvar(estado);
  return true;
}

/* o "carregou" que vale pra acusar quebra: o marcado como alvo sempre; o sem marca (Toolbox antiga) só nos módulos que
   são injetados apenas onde montam — o mais novo dos dois */
function carregouQueConta(r) {
  if (!versaoProva(r)) return null;
  const c = [r.ultimoCarregouAlvo, CARREGA_FORA_DO_ALVO.indexOf(r.modulo) >= 0 ? null : r.ultimoCarregou]
    .filter((x) => x && !isNaN(Date.parse(x)));
  if (!c.length) return null;
  return c.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a));
}

function diasSemSinal(r) {
  if (!r.ultimo) return null;
  return Math.floor((Date.now() - new Date(r.ultimo).getTime()) / 86400000);
}
/* o silêncio deste módulo vai pra barra? (d = dias sem sinal) */
function silencioQueAlerta(r, d) {
  if (d === null || d < DIAS_MUDO) return false;
  if (SITIO_PROPRIO.indexOf(r.modulo) >= 0) return false;   // o módulo do nosso site: silêncio = ninguém abriu o painel naquele navegador
  return d <= DIAS_FORA_DE_USO;                              // passou disso: fora de uso (sai da barra, fica no diagnóstico)
}

/** Módulos que TINHAM rotina e ficaram mudos. */
function mudos() {
  limparOrfaos();
  /* Codex #307: empresa REMOVIDA de EMPRESAS não manda mais sinal, mas os registros dela
     continuam no arquivo — em 7 dias virariam alerta de "módulo quebrado" de uma loja que
     nem existe mais. Ignora quem não está na lista atual. */
  const vivas = EMPRESAS;   /* Codex #265: órfão ':sem-empresa' com rotina antiga viraria alarme
     FANTASMA — as guardas novas não o alimentam mais, então em 7 dias ele acusaria uma
     quebra que não existe. A limpeza tem que valer também pro alerta público, não só
     pro diagnóstico com chave. */
  const estado = ler();
  /* Codex #307 r3: o filtro tinha caído em OUTRA função, onde `vivas` nem existe — quebraria
     ao rodar, e o node --check não pega ReferenceError. Aqui é o lugar certo. */
  for (const ch of Object.keys(estado)) {
    const e = String((estado[ch] && estado[ch].empresa) || '').toLowerCase();
    if (e && vivas.indexOf(e) < 0) delete estado[ch];
  }
  const out = [];
  for (const chave of Object.keys(estado)) {
    const r = estado[chave];
    if (r.extensao) continue;                      // heartbeat não é módulo
    const d = diasSemSinal(r);
    if (r.visto < DIAS_PADRAO) continue;           // sem rotina, sem alarme
    /* QUEBRA CONFIRMADA: o script CARREGOU na página-alvo depois do último "montou".
       O site abriu, o módulo foi injetado e mesmo assim não conseguiu aparecer —
       isso não é inatividade, é quebra, e alerta no MESMO DIA. */
    const carregou = carregouQueConta(r);
    if (carregou && (!r.ultimoMontou || Date.parse(carregou) - Date.parse(r.ultimoMontou) >= MARGEM_CORRIDA_MS)) {
      const dc = Math.floor((Date.now() - new Date(carregou).getTime()) / 86400000);
      /* 19/12 (2): o módulo que só lê com a sessão do site de fora (o Madeira): "abriu e não leu" — não "quebrou" */
      const semLeitura = semLeituraDe(r.modulo);
      /* 27/12: `desde` = a abertura que falhou: o OK da barra vale pra ela; falhou de novo, é outra */
      if (dc <= 1) { out.push(Object.assign({ modulo: r.modulo, empresa: r.empresa, dias: d, tipo: semLeitura ? 'sem_leitura' : 'quebra', detalhe: semLeitura || 'a página abriu e o módulo não conseguiu aparecer' }, semLeitura ? {} : { desde: carregou })); continue; }
    }
    /* Silêncio longo: pode ser inatividade OU URL que mudou (aí nem carrega). Janela longa.
       19/12: não vale pro módulo do nosso site (SITIO_PROPRIO), e só até DIAS_FORA_DE_USO — ver o cabeçalho. */
    if (silencioQueAlerta(r, d)) {
      out.push({ modulo: r.modulo, empresa: r.empresa, dias: d, tipo: 'silencio', detalhe: 'sem uso há ' + d + ' dias' });
    }
  }
  return out;
}

/* remove registros "sem-empresa" gravados antes da guarda acima (não recebem mais sinal) */
function limparOrfaos() {
  const estado = ler();
  let mudou = false;
  for (const k of Object.keys(estado)) {
    if (k.endsWith(':sem-empresa')) { delete estado[k]; mudou = true; }
  }
  if (mudou) salvar(estado);
  return mudou;
}

function estadoCompleto() {
  limparOrfaos();
  const estado = ler();
  const lista = Object.keys(estado).map(k => {
    const r = estado[k];
    return { chave: k, modulo: r.modulo, empresa: r.empresa, versao: r.versao || null,
             diasComSinal: r.visto, ultimo: r.ultimo, diasSemSinal: diasSemSinal(r),
             /* 19/12: o módulo com rotina que passou de DIAS_FORA_DE_USO sem aparecer — saiu da barra, e aqui fica dito */
             foraDeUso: r.visto >= DIAS_PADRAO && diasSemSinal(r) !== null && diasSemSinal(r) > DIAS_FORA_DE_USO,   /* (o batimento da extensão não tem `visto`: nunca é "fora de uso") */
             /* 30/11: os horários de cada fase — sem eles o diagnóstico de uma "quebra" era adivinhação */
             ultimoMontou: r.ultimoMontou || null, ultimoCarregou: r.ultimoCarregou || null, ultimoCarregouAlvo: r.ultimoCarregouAlvo || null };
  });
  return { modulos: lista, mudos: mudos(), regras: { DIAS_PADRAO, DIAS_MUDO, DIAS_FORA_DE_USO, SITIO_PROPRIO, LEITURA_COM_SESSAO: Object.keys(LEITURA_COM_SESSAO) } };
}

module.exports = { registrar, registrarVivo, mudos, estadoCompleto, limparOrfaos, MODULOS_CONHECIDOS, MARGEM_CORRIDA_MS, CARREGA_FORA_DO_ALVO, DIAS_MUDO, DIAS_FORA_DE_USO, SITIO_PROPRIO, LEITURA_COM_SESSAO, PROVA_DESDE };
