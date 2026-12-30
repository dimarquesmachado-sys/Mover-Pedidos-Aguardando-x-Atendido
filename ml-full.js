'use strict';

/* ═══ ML FULL — NF-e emitidas PELO Mercado Livre (Fulfillment, série 2) ═══════════
   No ML Full quem emite a NF-e é o próprio ML (Faturador, certificado do seller no
   servidor deles). Ninguém traz esses XMLs pro Bling — quando a importação nativa
   come bola, a venda fica sem NF e sem margem no dashboard (caso de 06/09 na AMB).

   FASE ATUAL: SONDA (b1). Antes de qualquer motor/cron, provar o contrato real da
   API de invoices com as vendas que a gente TEM na mão, e já baixar os XMLs delas
   (resolve a parte ML das 7 entradas manuais: o dono só arrasta o ZIP na tela de
   importar do Bling — Loja MLivre, unidade MLivre FULL, contas SIM, estoque NÃO).

   Doc: https://developers.mercadolivre.com.br/pt_br/obtendo-nota-fiscal
   - consulta individual: GET /users/{uid}/invoices/orders/{order_id}
   - XML:                 GET /users/{uid}/invoices/documents/xml/{invoice_id}/authorized
     (e/ou o campo xml_location no corpo da nota — a sonda tenta os dois e diz qual serviu)
   - lote por período:    POST /archives (lib/ml-lote-notas); o batch_request/period/stream acabou em 18/12/2026

   MATRIZ DE SAÍDAS por venda (cada uma tem ramo aqui E aparece nomeada na resposta):
   - xml_salvo                      → baixou, gravou em ML_FULL_DIR, chave extraída
   - nota_encontrada_sem_xml        → a nota existe mas nenhum dos 2 caminhos de XML serviu
                                       (conclusivo p/ esta rodada; corpo cru nos passos)
   - sem_nota_no_ml_404             → o ML respondeu 404 na nota deste pedido (conclusivo:
                                       ou não é Full, ou a nota ainda não existe lá)
   - pedido_nao_encontrado          → nem /orders nem /packs conhecem o número (conclusivo)
   - transitorio_tente_de_novo      → 429/5xx/timeout mesmo após 1 retentativa — NÃO é
                                       "não funciona"; rodar de novo em ~1 min
   - erro_<status>                  → resposta inesperada e conclusiva (401/403/etc), corpo cru
   "NÃO SEI" ≠ "NÃO EXISTE": só 404 e 4xx conclusivos encerram; o resto pede nova rodada.

   Rotas (todas atrás de ?k=ADMIN_KEY, gate no index.js da raiz):
   - GET /ml-full/sonda?empresa=amb&vendas=ID,ID[,...][&cru=1]
   - GET /ml-full/zip?empresa=amb          → ZIP dos XMLs já salvos da empresa
   - GET /ml-full/status[?empresa=amb]     → o que há no disco + versão
   ════════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');

const EXT_MAX_POR_ZIP = 100;   // b10: XMLs por ZIP pra extensao (~2 MB; o importador do Bling recusa acima de ~3 MB)
const VERSAO = 'ml-full versão ' + require('./lib/versao-automatica').criar({ raiz: __dirname, arquivos: ['ml-full.js', 'lib/ml-lote-notas.js'] }).texto;   /* 11/12/2026: automática — a hora do deploy (lib/versao-automatica); era "b10 (Toolbox importa sozinha no Bling: ext/estado, zip em lotes, ext/registrar)" */
const ML_API = 'https://api.mercadolibre.com';
const DIR = process.env.ML_FULL_DIR || '/data/ml-full';
const EXC = require('./lib/ml-full-excecoes').criar(DIR);   /* 26/12 (Codex A082): a cancelada bloqueada e o XML com problema */

/* fetch trocável só nos testes — produção usa o node-fetch do repo */
const _fetchRef = { fn: require('node-fetch') };

/* empresa como PARÂMETRO desde o nascimento — os três managers têm o mesmo contrato
   (garantirTokenML() → access_token), conferido nos exports antes de escrever isto */
const _mlManagersRef = { map: {
  amb:      () => require('./ambtotal/mlTokenManager'),
  girassol: () => require('./girassol/mlTokenManager'),
  good:     () => require('./good/mlTokenManager'),
} };
/* 22/12 (Codex A086) — A EMPRESA NOVA NÃO PRECISA DE CÓDIGO AQUI. Os dois mapas (o do ML acima, o do Bling abaixo) são as
   três com pasta. A empresa montada pelo CONTRATO (lib/fiscal/montar-empresa) com a capacidade `ml-full` entra sozinha:
   os clientes dela são os MESMOS gerenciadores de token do fiscal dela (uma instância só — o refresh é de uso único), e
   a chave é o id canônico do contrato (o apelido é resolvido nele pela seleção da vigia). Sem a capacidade, ou sem ter sido montada
   neste processo, ela continua desconhecida — a vigia não acorda empresa que ninguém ligou. */
function _pecasDoContrato(empresa) {
  const reg = _registroEmpresas();
  if (!reg) return null;
  let id = null; try { id = reg.normalizar(empresa); } catch (e) { return null; }
  /* Codex #1491: aqui só entra o ID CANÔNICO. O nome que chega vira chave do estado da série, da trava da varredura e do
     arquivo de checkpoint — aceitar o apelido abriria DUAS séries da mesma conta (`aurora` e `aurora-loja`) e deixaria o
     checkpoint do apelido sem retomada. O apelido é resolvido ANTES, na seleção da vigia (`vigiaSelecionar`), como o das
     três (`ambtotal` → `amb`); nas rotas, o apelido é recusado como sempre foi. */
  if (!id || id !== empresa) return null;
  if (reg.temCapacidade(id, 'ml-full') !== true) return null;
  let pecas = null; try { pecas = require('./lib/fiscal/montar-empresa').pecasDaEmpresa(id); } catch (e) { pecas = null; }
  return (pecas && pecas.mlTokenManager && pecas.tokenManager) ? { id, pecas } : null;
}
/* 23/12 (Codex #1491) — UMA identidade por empresa na entrada: o apelido do contrato ("aurora-loja") vira o id canônico
   ("aurora") ANTES de tocar série, trava, checkpoint ou arquivo — senão o apelido e o id abriam duas séries da mesma conta. */
function _empresaCanonica(v) {
  const e = String(v || '').toLowerCase().trim().replace(/[^a-z0-9_-]/g, '');
  if (!e || Object.prototype.hasOwnProperty.call(_mlManagersRef.map, e)) return e;
  const reg = _registroEmpresas();
  if (!reg) return e;
  try {
    const id = reg.normalizar(e) || e;
    /* as três com pasta guardam tudo pela chave do mapa (amb, não ambtotal): o apelido delas volta pra essa chave */
    const k = Object.keys(_mlManagersRef.map).find((m) => { try { return reg.normalizar(m) === id; } catch (x) { return false; } });
    return k || id;
  } catch (x) { return e; }
}
function _managerML(empresa) {
  if (typeof empresa !== 'string') return undefined;
  if (Object.prototype.hasOwnProperty.call(_mlManagersRef.map, empresa)) return _mlManagersRef.map[empresa];
  const c = _pecasDoContrato(empresa);
  return c ? (() => c.pecas.mlTokenManager) : undefined;
}
function _tokensBling(empresa) {
  if (typeof empresa !== 'string') return undefined;
  if (Object.prototype.hasOwnProperty.call(_blingTokensRef.map, empresa)) return _blingTokensRef.map[empresa];
  const c = _pecasDoContrato(empresa);
  return c ? (() => c.pecas.tokenManager) : undefined;
}
/* todas as empresas que o ML Full atende neste processo: as três com pasta + as do contrato (pelo id canônico) */
function _empresasDoFull() {
  const out = Object.keys(_mlManagersRef.map);
  const reg = _registroEmpresas();
  if (reg) for (const id of reg.todas()) { const c = _pecasDoContrato(id); if (c && out.indexOf(c.id) === -1 && !out.some((k) => { try { return reg.normalizar(k) === c.id; } catch (e) { return false; } })) out.push(c.id); }
  return out;
}
const MANAGERS = new Proxy({}, { get: (_, k) => _managerML(k), has: (_, k) => !!_managerML(k) });

/* Codex #350 r3 (P1): o comPrazo estoura, o refresh de USO ÚNICO segue em background
   por design (#344) — e o lock da varredura solta no finally: outra varredura podia
   entrar e disparar um SEGUNDO refresh concorrente, queimando o token. A aquisição
   agora é uma PROMESSA ÚNICA por empresa: todo chamador espera a mesma (cada um com
   o próprio prazo); nunca há dois garantirTokenML em voo pra mesma empresa. */
const _tokenMLEmVoo = new Map();
function _aquisicaoTokenML(empresa) {
  let p = _tokenMLEmVoo.get(empresa);
  if (!p) {
    const mk = _managerML(empresa);
    if (!mk) return Promise.reject(new Error('empresa desconhecida: ' + empresa));
    p = Promise.resolve().then(() => mk().garantirTokenML()).finally(() => _tokenMLEmVoo.delete(empresa));
    p.catch(() => {});
    _tokenMLEmVoo.set(empresa, p);
  }
  return p;
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/* ═══ FASE 1 DO MOTOR (b3) — provada pelas 3 sondas de 07/09 ═══════════════════
   Lote: (27/12: hoje é lib/ml-lote-notas, que entrega no mesmo formato) ZIP com pastas por categoria e arquivo
   {invoice_id}_{chave}-procNFe.xml. O motor: abre em memória, IGNORA simbólicas/
   transferência/retiro (política v1 — vira chave liga/desliga se o dono quiser),
   tira o tpNF do PRÓPRIO XML (nome de pasta de venda/devolução a gente ainda não
   viu — o censo de pastas sai na resposta e ensina), cruza a CHAVE com o Bling
   (2 passos: lista filtrada + DETALHE confirma — a lista do Bling é resumida e o
   filtro já foi visto sendo ignorado; lição do raio-x do snf) e SÓ o que falta
   vira arquivo em {DIR}/saida|entrada pro /ml-full/zip servir. Falha de consulta
   e teto de cota NUNCA concluem: caem em nao_conferidas e a rodada seguinte
   fecha (idempotente: salvo não re-salva, presente cai fora de novo). Cron fica
   DESLIGADO até o dono validar a varredura manual. */
const BLING_BASE = 'https://api.bling.com.br/Api/v3';
const _blingTokensRef = { map: {
  amb:      () => require('./ambtotal/tokenManager'),
  girassol: () => require('./girassol/tokenManager'),
  good:     () => require('./good/tokenManager'),
} };
const BLING_TOKENS = new Proxy({}, { get: (_, k) => _tokensBling(k), has: (_, k) => !!_tokensBling(k) });

/* Codex #349 r3 (provado no interpretador antes de escrever): o parser ISO do V8
   NORMALIZA o dia — '2026-02-30T12Z' vira 2 de março, '04-31' vira 1º de maio; só
   mês >12 dá NaN. Round-trip: reconstitui AAAAMMDD do timestamp e exige igualdade. */
function dataValida(aaaammdd) {
  if (!/^\d{8}$/.test(String(aaaammdd))) return null;
  const iso = aaaammdd.slice(0, 4) + '-' + aaaammdd.slice(4, 6) + '-' + aaaammdd.slice(6, 8);
  const ts = Date.parse(iso + 'T12:00:00Z');
  if (!ts) return null;
  return new Date(ts).toISOString().slice(0, 10) === iso ? ts : null;
}

/* Codex #349 r4 (P1 — a MESMA classe que o canário levou hoje, agora portada): com
   teto finito, as notas presentes que abrem o lote re-gastavam consulta em toda rodada
   e uma faltante lá no fim ficava inalcançável pra sempre. Receita idêntica ao #347:
   presença CONFIRMADA vira cache de 7 dias (não re-gasta) e a fila de candidatas
   ROTACIONA com o dia — avança mesmo com cache frio pós-deploy. */
/* 10/09: as conferências viviam SÓ em memória — os 3 deploys da noite zeraram o
   progresso da varredura da GOOD (113 conferidas viraram 55 na rodada seguinte),
   re-custando consultas ao Bling que já tinham sido pagas. Persistidas em /data
   (write atômico, salvamento com throttle); TTL de 30 dias no carregamento pra o
   arquivo não crescer pra sempre. */
const _serie = {};  /* estado das séries encadeadas por empresa (10/09) */
/* b5 (Codex #563, P2): a serie vivia SO em memoria — depois de um deploy/reinicio
   o &status=1 dizia "nenhuma serie rodada nesta instancia", e o aviso de relancar
   "do ultimo pedaco" prometia o que nao existia. Agora o progresso vai pro disco a
   cada pedaco (mesmo disco das conferidas); o status le de la quando a memoria
   esta vazia e marca a serie como INTERROMPIDA, com o ultimo pedaco feito. */
/** timestamp (ms) -> AAAAMMDD (UTC). Usada pela retomada da serie; a copia local do handler segue igual. */
function _aaaammdd(ts) { return new Date(ts).toISOString().slice(0, 10).replace(/-/g, ''); }
function _arqSerie(empresa) {
  const nome = 'ml-full-serie-' + String(empresa || '').replace(/[^a-z0-9_-]/gi, '') + '.json';
  if (process.env.ML_FULL_DIR) return path.join(DIR, nome);
  try { return fs.existsSync('/data') ? path.join('/data', nome) : path.join(__dirname, nome); }
  catch (e) { return path.join(__dirname, nome); }
}
function _salvarSerie(empresa, st) {
  try {
    const arq = _arqSerie(empresa);
    fs.mkdirSync(path.dirname(arq), { recursive: true });   // Codex #563 r2: ML_FULL_DIR pode ainda nao existir (ENOENT silencioso)
    const tmp = arq + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ ...st, pid: process.pid, salvo_em: new Date().toISOString() }));
    fs.renameSync(tmp, arq);
  } catch (e) { /* o disco e conveniencia de recuperacao; nao derruba a serie (quem promete algo a partir dele RELE: pararSerie) */ }
}
function _lerSerieDoDisco(empresa) {
  try {
    const arq = _arqSerie(empresa);
    if (!fs.existsSync(arq)) return null;
    const j = JSON.parse(fs.readFileSync(arq, 'utf8'));
    // rodando no arquivo + nenhuma serie nesta memoria = o processo que a rodava morreu
    // b7: o dono mandou parar e o processo morreu antes de honrar — e PARADA, nao interrompida (o boot nao retoma)
    if (j && j.rodando && j.parar) {
      j.rodando = false; j.interrompida = false; j.parada_pelo_dono = true;
      return j;
    }
    if (j && j.rodando) {
      j.rodando = false;
      j.interrompida = true;
      const rs = Array.isArray(j.resultados) ? j.resultados : [];
      const ultimo = rs.length ? rs[rs.length - 1] : null;
      j.ultimo_pedaco_feito = ultimo ? (ultimo.de + '→' + ultimo.ate + (!ultimo.ok ? ' (FALHOU)' : (Number(ultimo.nao_conferidas) > 0 ? ' (' + ultimo.nao_conferidas + ' NAO CONFERIDA(S))' : ''))) : null;
      /* Codex #563 r2 (P1): pedaco FALHO tambem entra em `resultados` (ok:false) — retomar
         do `ate` dele pularia o 1o dia. Retoma do `de` do PRIMEIRO falho; sem falho, do dia
         seguinte ao ultimo ok. (P2): a URL precisa de de+ate — o `ate` ORIGINAL da serie
         agora e persistido em `janela`. */
      /* Codex #563 r3 (P1): pedaco com ok:true mas nao_conferidas > 0 (cota/429 no meio)
         NAO esta fechado — tratar como feito deixava essas notas sem conferencia pra
         sempre. "Fechado" = ok E zero nao conferidas. */
      const fechado = (r) => !!(r && r.ok && !(Number(r.nao_conferidas) > 0));
      const primeiroFalho = rs.find((r) => !fechado(r));
      let retomarDe = null;
      if (primeiroFalho) retomarDe = primeiroFalho.de;
      else if (ultimo && ultimo.ate) {
        const t = dataValida(ultimo.ate);
        retomarDe = t ? _aaaammdd(t + 86400000) : ultimo.ate;
      } else if (j.janela && j.janela.de) {
        // Codex #565 (P2): morreu DEPOIS de nascer no disco e ANTES do 1o pedaco fechar —
        // sem isto retomar_de ficava null e o boot pulava a serie pra sempre
        retomarDe = j.janela.de;
      }
      const ateOriginal = (j.janela && j.janela.ate) || null;
      j.retomar_de = retomarDe;
      j.como_retomar = !retomarDe
        ? 'relance a serie inteira (nenhum pedaco tinha fechado)'
        : (retomarDe > (ateOriginal || '99999999'))
          ? 'nada a retomar: todos os pedacos fecharam antes do reinicio'
          : 'https://mover-pedidos-aguardando-x-atendido.onrender.com/ml-full/varrer-serie?empresa=' + String(empresa || '').replace(/[^a-z0-9_-]/gi, '')
            + '&de=' + retomarDe + (ateOriginal ? '&ate=' + ateOriginal : '&ate=AAAAMMDD')
            // Codex #563 r4 (P2): os controles de cota da serie original (passo/teto/respiro) vao na URL — senao a retomada voltava no padrao
            + (j.passo ? '&passo=' + j.passo : '') + (j.teto ? '&teto=' + j.teto : '') + (j.respiro_s != null ? '&respiro=' + j.respiro_s : '')
            + '&k=SUA_ADMIN_KEY'
            + (primeiroFalho ? '  (comeca no primeiro pedaco NAO FECHADO — falhou ou ficou com nota nao conferida; os ja conferidos voltam rapido pelo cache)' : '  (os ja conferidos voltam rapido pelo cache)');
    }
    return j;
  } catch (e) { return null; }
}
const _confirmadasNoBling = new Map(); // chave → ts da confirmação
/* Codex #377 (P1): ML_FULL_DIR isolava o ZIP mas NÃO este arquivo — o teste do
   motor troca ML_FULL_DIR pra um tmpdir próprio (Codex #349 r2), mas quem checava
   era sempre fs.existsSync('/data'), então rodar o teste dentro do container do
   Render (que TEM /data montado) sobrescrevia as conferidas de produção de verdade.
   Com ML_FULL_DIR setado, o arquivo mora dentro do mesmo tmpdir isolado. */
const _CONF_ARQ = (() => {
  if (process.env.ML_FULL_DIR) return path.join(DIR, 'ml-full-conferidas.json');
  try { return fs.existsSync('/data') ? '/data/ml-full-conferidas.json' : path.join(__dirname, 'ml-full-conferidas.json'); }
  catch (e) { return path.join(__dirname, 'ml-full-conferidas.json'); }
})();
(() => {
  try {
    const fs = require('fs');
    const dump = JSON.parse(fs.readFileSync(_CONF_ARQ, 'utf8'));
    const corte = Date.now() - 30 * 86400000;
    for (const [k, ts] of Object.entries(dump)) { if (ts > corte) _confirmadasNoBling.set(k, ts); }
    console.log('[ml-full] conferidas carregadas do disco:', _confirmadasNoBling.size);
  } catch (e) { /* primeira execução ou arquivo ausente — normal */ }
})();
let _confSujas = 0;
function _salvarConferidas(forcar) {
  _confSujas++;
  if (!forcar && _confSujas < 20) return;
  _confSujas = 0;
  try {
    const fs = require('fs');
    const dump = {};
    for (const [k, ts] of _confirmadasNoBling) dump[k] = ts;
    /* Codex #377 (P2): com ML_FULL_DIR customizado e nenhum XML novo salvo na
       varredura (tudo já confirmado no Bling), nada mais cria o diretório — sem
       isso o writeFileSync abaixo cai no catch silencioso e a confirmação se perde. */
    fs.mkdirSync(path.dirname(_CONF_ARQ), { recursive: true });
    fs.writeFileSync(_CONF_ARQ + '.tmp', JSON.stringify(dump));
    fs.renameSync(_CONF_ARQ + '.tmp', _CONF_ARQ);
  } catch (e) { /* melhor-esforço: sem disco, segue em memória */ }
}
const TTL_CONFIRMADA = 7 * 86400000;
/* Codex #349 r5 (P2, no acerto): duas varreduras simultâneas da MESMA empresa dobram
   o tráfego e a segunda quebra no renameSync do que a primeira arquivou (ENOENT).
   Trava simples por empresa; a rota devolve 409 amigável. */
const _varrendo = new Set();
/* Codex #350 r1: rotação ALEATÓRIA pode repetir faixas e deixar posições sem visita por
   muitas rodadas — o cursor monotônico por empresa avança exatamente pelo que a rodada
   COBRIU, então rodadas sucessivas percorrem faixas disjuntas até dar a volta. */
const _cursorFila = new Map(); // empresa → próxima posição de partida
const _cursorCanc = new Map(); // b9: idem pras canceladas (cota propria — nao competem com as autorizadas)

async function garantirTokenBling(empresa) {
  const mk = BLING_TOKENS[empresa];
  if (!mk) throw new Error('empresa desconhecida: ' + empresa);
  try {
    const tk = await mk().garantirToken();
    if (!tk) throw new Error('token vazio');
    return tk;
  } catch (e) { throw new Error('sem token Bling da ' + empresa + ': ' + String(e.message || e).slice(0, 160)); }
}

/* {invoice_id}_{chave}-procNFe.xml dentro de pastas por categoria */
function classificarEntradaZip(nome) {
  const m = String(nome || '').match(/(?:^|\/)(\d+)_(\d{44})-procNFe\.xml$/);
  if (!m) return null;
  const pastas = String(nome).split('/').slice(0, -1);
  return { invoice_id: m[1], chave: m[2], pasta: pastas[pastas.length - 1] || '', caminho: String(nome) };
}
const RE_PASTA_IGNORADA = /simb[oó]lic|transfer[eê]ncia|retiro/i;
/* Acerto pós-varredura de fogo (07/09): o censo real mostrou que vendas e devoluções
   vêm juntas em 'Autorizadas' — e existe a pasta 'Canceladas'. NF cancelada não se
   importa; ela é insumo da futura fila 'cancelada no ML × viva no Bling' (anotado). */
const RE_PASTA_CANCELADA = /(^|\/)Canceladas(\/|$)/i;

function lerTpNF(xml) {
  const m = String(xml || '').match(/<tpNF>([01])<\/tpNF>/);
  return m ? (m[1] === '1' ? 'saida' : 'entrada') : null;
}

/* ⚠️ b4 (01/10, Girassol): o period/stream com sale=all&return=all&full=all&others=all
   devolve TAMBEM as notas SERIE 1 que o PROPRIO BLING emitiu e o vendedor subiu
   ao ML (venda normal, fora do Full). O motor existe pras notas que o ML emite
   (serie 2); conferir no Bling uma nota que o Bling emitiu e gastar cota a toa —
   na Girassol foram 201 "Autorizadas" na semana 25/09-01/10, quase todas serie 1,
   e com teto de 60 a varredura nunca fechava (179 nao conferidas). O emissor
   esta no XML, que o motor ja abre: <verProc>mercadolivre.invoice</verProc> e
   do ML; Bling escreve o nome dele. Regra 4.14(d): XML SEM verProc nao e
   "nao e do ML" — segue o caminho antigo (confere). */
function emitidaPeloML(xml) {
  const m = String(xml || '').match(/<verProc>([^<]{0,80})<\/verProc>/i);
  if (!m) return null;                                   // nao sei
  if (/mercadolivre|mercadolibre/i.test(m[1])) return true;
  /* Codex #562 r1 (P1): so e "do Bling" o rotulo POSITIVAMENTE reconhecido ("Bling v3.1");
     qualquer outro verProc (inclusive um rotulo futuro do ML) e "nao sei" e segue conferindo. */
  if (/^\s*bling\b/i.test(m[1])) return false;
  return null;
}
function serieDaChave(chave) {
  const ch = String(chave || '').replace(/\D/g, '');
  return ch.length === 44 ? ch.slice(22, 25).replace(/^0+/, '') : null;
}

/* Sonda-situação de 08/09 (nota 3795, detalhe confirmando chave E situação):
   no Bling v3, situacao=2 é CANCELADA — e a lista padrão NÃO as devolve. */
const SITUACAO_CANCELADA_BLING = 2;

/* A chave está no Bling? Dois passos, como o raio-x do snf aprendeu na marra:
   a LISTA é representação resumida (sem chaveAcesso confiável) e o filtro já foi
   visto sendo IGNORADO — então lista vazia absolve, lista com item só condena
   depois que o DETALHE confirmar a chave. Qualquer outra coisa: verificada:false. */
/* 22/12 (Codex A085) — A VARREDURA PEDE A VEZ AO PORTEIRO DA CONTA, COMO FUNDO. Antes cada consulta saía direto, só com a
   pausa local de 350 ms: até duzentas por trecho, na mesma conta do galpão, sem contar no porteiro e sem avisar o 429 —
   e a retomada depois de um deploy pode cair no expediente. Agora cada GET pede a vez na classe do FUNDO (a operação tem
   a reserva dela), avisa ok/429 com a ficha, e quando o porteiro NEGA (a conta em pausa pro fundo, cota diária do fundo)
   a consulta não sai: a nota fica "não conferida" e a série volta nela na passada seguinte. A pausa negada vale pro resto
   da rodada daquela empresa (`_fundoNegadoAte`) — as outras contas seguem normais. A pausa de 350 ms e o teto continuam. */
const _porteirosFundo = new Map();
const _fundoNegadoAte = new Map();
function _porteiroFundo(empresa) {
  const e = String(empresa || '').toLowerCase();
  if (!e) return null;
  if (!_porteirosFundo.has(e)) _porteirosFundo.set(e, require('./lib/fiscal/porteiro-fiscal').criarPorteiroFiscal(e, { prioridade: 'fundo', negarEmPausa: true, servico: 'ml-full.varredura', esperaMs: 15000 }));
  return _porteirosFundo.get(e);
}
/* pede a vez; devolve { ficha, porteiro } ou lança `adiadaPorteiro` (a conta não está aceitando fundo agora) */
async function _vezFundo(empresa) {
  const p = _porteiroFundo(empresa);
  if (!p) return { ficha: null, porteiro: null };
  const e = String(empresa).toLowerCase();
  const adiar = () => { const err = new Error('conta do Bling sem vez pro trabalho de fundo agora — consulta adiada'); err.adiadaPorteiro = true; return err; };
  if ((_fundoNegadoAte.get(e) || 0) > Date.now()) throw adiar();
  const ficha = await p.vez();
  if (p.negado(ficha)) { _fundoNegadoAte.set(e, Date.now() + Math.min(Math.max((ficha.pausa_s || 15) * 1000, 15000), 10 * 60000)); throw adiar(); }
  return { ficha, porteiro: p };
}
function _avisarFundo(v, r) {
  if (!v || !v.porteiro || !r) return;
  if (r.status === 429) v.porteiro.aviso429(v.ficha, r);
  else if (r.status >= 200 && r.status < 300) v.porteiro.ok(v.ficha);
}
/* quantas consultas a resposta gastou: a adiada pelo porteiro conta só as que SAÍRAM (pode ser zero) */
function _gastas(b) { return b && b.adiada_porteiro ? (b.chamadas || 0) : ((b && b.chamadas) || 1); }
/* 28/12/2026 (Codex A250): a pergunta de fora daqui — esta nota está no Bling desta empresa? `tipo` = 'saida' | 'entrada'.
   → { e: 'sim' | 'nao' | 'nao_sei', erro } (não lança: sem token, sem vez no porteiro ou sem resposta é "não sei") */
async function notaNoBling(empresa, chave, tipo) {
  try {
    const e = _empresaCanonica(empresa);
    const r = await blingTemChave(await garantirTokenBling(e), chave, 6, tipo, e);
    return r.verificada ? { e: r.esta_no_bling ? 'sim' : 'nao' } : { e: 'nao_sei', erro: r.erro };
  } catch (x) { return { e: 'nao_sei', erro: String((x && x.message) || x).slice(0, 160) }; }
}
async function blingTemChave(tokenBling, chave, orcamentoRestante, tipo, empresa) {
  /* Conserto da CEGUEIRA (provada em 07-08/09 com 7 falso-ausentes) + #352 r1:
     a lista padrão não devolve CANCELADAS (situacao=2, cravado pela sonda) nem,
     pela evidência das entradas 8150/8086, notas de ENTRADA (tipo=0 quando o
     tpNF do XML é entrada). Sequência: lista padrão → se vazia OU se o candidato
     não confirmar a chave no detalhe (filtro ignorado), lista de canceladas →
     detalhe confirma. Ausente conclusivo exige as DUAS listas vazias. Cada GET
     conta em `feitas` NO INSTANTE em que começa; teto no meio adia com flag,
     nunca conclui. Cancelada confirmada custa até 4 chamadas — por isso o teto
     mínimo público subiu (rota). */
  let feitas = 0;
  const sufTipo = tipo === 'entrada' ? '&tipo=0' : '';
  const listar = async (extra) => {
    await sleep(350);
    const vz = await _vezFundo(empresa);   /* A085: antes de contar — consulta que o porteiro adiou não saiu */
    feitas++;
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 20000);
    try {
      const r = await _fetchRef.fn(BLING_BASE + '/nfe?chaveAcesso=' + chave + sufTipo + extra, { headers: { Authorization: 'Bearer ' + tokenBling, Accept: 'application/json' }, signal: ac.signal, timeout: 20000 });
      _avisarFundo(vz, r);
      return { r, corpo: await r.text() };
    } finally { clearTimeout(t); }
  };
  const detalhar = async (id) => {
    await sleep(350);
    const vz = await _vezFundo(empresa);
    feitas++;
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 20000);
    try {
      const r = await _fetchRef.fn(BLING_BASE + '/nfe/' + id, { headers: { Authorization: 'Bearer ' + tokenBling, Accept: 'application/json' }, signal: ac.signal, timeout: 20000 });
      _avisarFundo(vz, r);
      return { r, corpo: await r.text() };
    } finally { clearTimeout(t); }
  };
  const lerLista = (res, rotulo) => {
    if (!res.r || res.r.status !== 200) return { erro: 'HTTP ' + (res.r ? res.r.status : 0) + ' na ' + rotulo };
    const j = jsonSeguro(res.corpo);
    const arr = (j && Array.isArray(j.data)) ? j.data : null;
    if (!arr) return { erro: rotulo + ' ilegível' };
    if (arr.length > 1) return { erro: rotulo + ' com ' + arr.length + ' itens pra chave única (filtro ignorado?)', filtroIgnorado: true };
    /* 26/12 (Codex A081): UMA linha nula, falsa ou sem id não é lista vazia. O `null` passava como "nenhum candidato", e com as canceladas vazias a nota saía
       como ausente do Bling, com o XML oferecido pra importar de novo. Ausência é só a lista VAZIA */
    if (arr.length && !(arr[0] && typeof arr[0] === 'object' && arr[0].id)) return { erro: rotulo + ' com uma linha sem nota dentro', filtroIgnorado: true };
    return { arr };
  };
  try {
    /* #352 r3: QUALQUER resultado não-conclusivo da lista padrão (multi-item, item sem
       id, detalhe com outra chave) marca padraoInconclusiva e SEGUE pra canceladas —
       encerrar aqui deixava cancelada existente eternamente inconclusiva, e cair sem a
       flag transformava padrão-quebrada em ausência conclusiva. Só falha de transporte
       (HTTP/ilegível) retorna direto: é transitória e a próxima rodada resolve. */
    const l1 = lerLista(await listar(''), 'lista');
    let padraoInconclusiva = false;
    let candidato = null;
    if (l1.erro) {
      if (!l1.filtroIgnorado) return { verificada: false, erro: l1.erro, chamadas: feitas };
      padraoInconclusiva = true;
    } else {
      candidato = l1.arr.length ? l1.arr[0] : null;
    }

    if (candidato && candidato.id) {
      if (Number(orcamentoRestante) - feitas < 1) return { verificada: false, teto: true, erro: 'teto no meio — lista feita, detalhe adiado pra próxima rodada', chamadas: feitas };
      const d1 = await detalhar(candidato.id);
      if (!d1.r || d1.r.status !== 200) return { verificada: false, erro: 'HTTP ' + (d1.r ? d1.r.status : 0) + ' no detalhe', chamadas: feitas };
      const det1 = jsonSeguro(d1.corpo);
      if (!det1 || !det1.data) return { verificada: false, erro: 'detalhe 200 ilegível', chamadas: feitas };
      if (String(det1.data.chaveAcesso || '') === chave) return { verificada: true, esta_no_bling: true, id: candidato.id, chamadas: feitas };
      /* #352 r1 (P2): candidato ERRADO (filtro ignorado) não encerra — a cancelada
         ainda pode existir; cai pra segunda lista em vez de inconcluir pra sempre. */
      padraoInconclusiva = true;
    }

    if (Number(orcamentoRestante) - feitas < 1) return { verificada: false, teto: true, erro: 'teto no meio — lista de canceladas adiada', chamadas: feitas };
    const l2 = lerLista(await listar('&situacao=' + SITUACAO_CANCELADA_BLING), 'lista de canceladas');
    if (l2.erro) return { verificada: false, erro: l2.erro, chamadas: feitas };
    if (!l2.arr.length) {
      /* #352 r2 (P1): ausência só é CONCLUSIVA se a lista padrão também foi conclusiva —
         com o filtro ignorado lá, a nota pode existir autorizada sem ter aparecido;
         concluir ausência re-ofereceria pro import uma NF que já está no Bling. */
      if (padraoInconclusiva) return { verificada: false, erro: 'padrão com filtro ignorado e canceladas vazia — inconclusivo', chamadas: feitas };
      return { verificada: true, esta_no_bling: false, chamadas: feitas };
    }
    const cand2 = l2.arr[0];
    if (Number(orcamentoRestante) - feitas < 1) return { verificada: false, teto: true, erro: 'teto no meio — detalhe da cancelada adiado', chamadas: feitas };
    const d2 = await detalhar(cand2.id);
    if (!d2.r || d2.r.status !== 200) return { verificada: false, erro: 'HTTP ' + (d2.r ? d2.r.status : 0) + ' no detalhe da cancelada', chamadas: feitas };
    const det2 = jsonSeguro(d2.corpo);
    if (!det2 || !det2.data) return { verificada: false, erro: 'detalhe da cancelada 200 ilegível', chamadas: feitas };
    if (String(det2.data.chaveAcesso || '') === chave) return { verificada: true, esta_no_bling: true, cancelada: true, id: cand2.id, chamadas: feitas };
    return { verificada: false, erro: 'detalhes com outra chave nas duas listas (filtro ignorado?)', chamadas: feitas };
  } catch (e) {
    /* A085: adiada pelo porteiro — não é erro do Bling nem gastou consulta além das que já saíram */
    if (e && e.adiadaPorteiro) return { verificada: false, adiada_porteiro: true, erro: String(e.message).slice(0, 160), chamadas: feitas };
    return { verificada: false, erro: String(e.message || e).slice(0, 160), chamadas: feitas || 1 };
  }
}

async function varrerLote(empresa, de, ate, teto, deps) {
  if (_varrendo.has(empresa)) return { ok: false, resultado: 'ja_ha_varredura_em_andamento', detalhe: 'espere a varredura atual da ' + empresa + ' terminar (a resposta dela traz o resultado)' };
  _varrendo.add(empresa);
  try {
    return await _varrerLoteInterno(empresa, de, ate, teto, deps);
  } catch (e) {
    return { ok: false, resultado: 'erro_varredura', detalhe: String(e.message || e).slice(0, 200) };
  } finally { _varrendo.delete(empresa); }
}

/* o lote de um período → { buf (o zip), parcial } | { ok:false, resultado, … }. Usado pela varredura e pelo DRE (notasDoPeriodo). 27/12/2026: o period/stream acabou em
   18/12, e quem pede, espera e baixa é lib/ml-lote-notas (a API nova); o zip que volta tem as pastas de sempre. O 401/403 renova DIRETO pela promessa única do manager
   (renovarUmaVez, nunca o cru: o refresh é de uso único), e a varredura pede as transferências à parte — só se o lote tem nota que o ML emitiu */
const _lote = require('./lib/ml-lote-notas').criar({ api: ML_API, dir: DIR, buscar: (...a) => _fetchRef.fn(...a), dorme: (ms) => sleep(ms) });
function _baixarLote(empresa, de, ate, tokenML, o) {
  const renovar = async () => { const m = MANAGERS[empresa](); return m.renovarUmaVez ? m.renovarUmaVez() : m.garantirTokenML(); };
  return _lote.baixar({ empresa, de, ate, token: tokenML, renovar, separar: o && o.separar ? (xml) => emitidaPeloML(xml) !== false : null, prazoMs: o && o.prazoMs });
}

async function _varrerLoteInterno(empresa, de, ate, teto, deps) {
  const tokenML = deps && deps.tokenML ? deps.tokenML : await garantirToken(empresa);
  const rMe = await mlGet(tokenML, ML_API + '/users/me');
  const me = jsonSeguro(rMe.texto) || {};
  if (!rMe.ok || !me.id) {
    return { ok: false, resultado: rMe.transitorio ? 'transitorio_tente_de_novo' : 'erro_users_me_' + rMe.status };
  }
  const rz = await _baixarLote(empresa, de, ate, tokenML, { separar: true, prazoMs: deps && deps.prazoMs });
  if (!rz.buf) return rz;

  const AdmZip = require('adm-zip');
  let zip;
  try { zip = new AdmZip(rz.buf); } catch (e) { return { ok: false, resultado: 'zip_ilegivel', detalhe: String(e.message || e).slice(0, 200) }; }

  const censo = {};
  const novas = [], naoConferidas = [], anomalias = [];
  /* 27/12: o lote que veio pela metade serve pro que trouxe, mas o período não fecha */
  if (rz.parcial) naoConferidas.push({ chave: null, tipo: null, motivo: rz.parcial + ' — rode de novo' });
  /* A082: o XML com problema é anotado (lib/ml-full-excecoes); sem conseguir anotar, conta como não conferida e o período não fecha */
  let excecoes = 0;
  const jaExcecao = new Set(EXC.listar(empresa).map((x) => x.id)), idExc = (c) => c.invoice_id + '-' + c.chave;
  const excecao = (c, dados, xmlTxt) => {
    const x = Object.assign({ arquivo: c.caminho }, dados); anomalias.push(x);
    if (EXC.registrar(empresa, idExc(c), Object.assign({ janela: { de, ate } }, x), xmlTxt)) excecoes++;
    else naoConferidas.push({ chave: c.chave, tipo: null, motivo: 'XML com problema, e a pendência não foi gravada — rode de novo' });
  };
  let ignoradasSimbolicas = 0, jaBaixadas = 0, jaNoBling = 0, consultasBling = 0;
  let ignoradasDoBling = 0;   // b4: emitidas pelo PROPRIO Bling (serie 1) — ja estao la por definicao
  const censoSeries = {};     // b4: serie -> quantas (pela chave) — diz quantas sao do Full (serie 2) na janela
  const canceladasNoLote = [];
  const chavesCanceladas = new Set();
  const canceladasParaConferir = [];   // b9: as canceladas do ML conferidas contra o Bling (ver o laco depois das candidatas)
  let quarentenadas = 0;
  let tokenBling = (deps && deps.tokenBling) || null;

  /* Codex #349 r2: a sonda salvou legados na RAIZ com outro padrão de nome — conferir
     só o destino tipado deixaria o /varrer gravar uma SEGUNDA cópia da mesma chave e o
     ZIP apresentaria a NF-e duas vezes. O dedup é por CHAVE, atravessando raiz+tipadas. */
  /* Codex #350 r2 (P1): a MESMA chave pode existir em MAIS de um caminho (legado da raiz
     + cópia tipada — estado histórico real deste módulo); Map chave→um caminho movia só
     uma cópia e o ZIP continuava servindo a outra. Vale pra quarentena E pro arquivar. */
  const chavesDisco = new Map(); // chave → TODOS os caminhos no disco
  for (const a of listarArquivos(empresa, null)) {
    const mNome = a.arquivo.match(/-(\d{44})\.xml$/);
    let ch = mNome ? mNome[1] : null;
    if (!ch) { try { ch = extrairChave(fs.readFileSync(a.caminho, 'utf8')); } catch (e) {} }
    if (!ch) continue;
    if (!chavesDisco.has(ch)) chavesDisco.set(ch, []);
    chavesDisco.get(ch).push(a.caminho);
  }
  let arquivadas = 0;
  /* Codex #350 r3 (P2): rename que falha não pode sumir — o chamador reportaria
     arquivada/quarentenada com a cópia ainda sendo servida pelo /zip. */
  const moverTodas = (caminhos, subpasta) => {
    const dest = path.join(DIR, subpasta);
    fs.mkdirSync(dest, { recursive: true });
    let movidos = 0, falhas = 0;
    for (const cam of caminhos) {
      try { fs.renameSync(cam, path.join(dest, path.basename(cam))); movidos++; } catch (e) { falhas++; }
    }
    return { movidos, falhas };
  };

  const candidatas = [];
  for (const en of zip.getEntries()) {
    if (en.isDirectory) continue;
    const c = classificarEntradaZip(en.entryName);
    if (!c) continue;
    censo[c.pasta] = (censo[c.pasta] || 0) + 1;
    if (RE_PASTA_IGNORADA.test(c.caminho)) { ignoradasSimbolicas++; continue; }
    if (RE_PASTA_CANCELADA.test(c.caminho)) {
      /* Codex #350 r2 (P2): o nome do arquivo pode mentir — o ramo autorizado valida a
         chave do XML e o cancelado pulava a validação, quarentenando pela fé no nome.
         Mismatch é anomalia aqui também, sem quarentena e sem marcar a chave. */
      const xmlCancTxt = en.getData().toString('utf8');
      const chaveXmlCanc = extrairChave(xmlCancTxt);
      if (chaveXmlCanc !== c.chave) { excecao(c, { chave_nome: c.chave, chave_xml: chaveXmlCanc, erro: 'cancelada: a chave de dentro do XML não é a do nome' }, xmlCancTxt); continue; }
      if (jaExcecao.has(idExc(c))) EXC.resolver(empresa, idExc(c));
      canceladasNoLote.push({ invoice_id: c.invoice_id, chave: c.chave });
      chavesCanceladas.add(c.chave);
      // b9: so a emitida pelo ML (ou "nao sei") — a serie 1 do Bling foi cancelada PELO Bling, ja consta la
      if (emitidaPeloML(xmlCancTxt) !== false) canceladasParaConferir.push({ invoice_id: c.invoice_id, chave: c.chave, tipo: lerTpNF(xmlCancTxt) || 'saida', xml: xmlCancTxt });
      /* Codex #350 r1 (P1): cancelada JÁ SALVA ficaria no ZIP pra sempre — TODAS as
         cópias vão pra quarentena canceladas/ (r2: inclusive raiz+tipada da mesma chave). */
      const caminhosCanc = chavesDisco.get(c.chave);
      if (caminhosCanc && caminhosCanc.length) {
        /* A082: bloqueada ANTES de mexer no arquivo — se a mudança falhar (ou o processo cair no meio), ela já não é oferecida pra importar */
        EXC.bloquear(empresa, c.chave);
        let mv; try { mv = moverTodas(caminhosCanc, 'canceladas'); } catch (e) { mv = { movidos: 0, falhas: caminhosCanc.length }; }
        if (!mv.falhas) { quarentenadas++; chavesDisco.delete(c.chave); EXC.soltar(empresa, c.chave); }
        else {
          anomalias.push({ chave: c.chave, erro: 'quarentena parcial: ' + mv.falhas + ' cópia(s) não movida(s) — bloqueada: fica fora do ZIP de importação' });
          naoConferidas.push({ chave: c.chave, tipo: null, motivo: 'cancelada no ML: ' + mv.falhas + ' cópia(s) não saíram da pasta de importação (bloqueadas) — rode de novo' });
        }
      }
      continue;
    }

    const xml = en.getData().toString('utf8');
    const chaveXml = extrairChave(xml);
    if (chaveXml !== c.chave) { excecao(c, { chave_nome: c.chave, chave_xml: chaveXml, erro: 'a chave de dentro do XML não é a do nome' }, xml); continue; }
    const tipo = lerTpNF(xml);
    if (!tipo) { excecao(c, { chave_nome: c.chave, erro: 'o XML não diz se é entrada ou saída' }, xml); continue; }
    if (jaExcecao.has(idExc(c))) EXC.resolver(empresa, idExc(c));   /* o ML mandou o XML certo */
    { const sr = serieDaChave(c.chave) || '?'; censoSeries[sr] = (censoSeries[sr] || 0) + 1; }
    // b4: nota que o proprio Bling emitiu nao precisa de conferencia (ver emitidaPeloML)
    if (emitidaPeloML(xml) === false) { ignoradasDoBling++;
      /* Codex #562 r1 (P2): cópia já salva (ex.: pela /sonda) ficaria no /zip pra sempre —
         a nota do Bling já está no Bling por definição, então vai pra importadas/ como
         no caminho de presença confirmada; rename que falha vira anomalia. */
      const salvaBling = chavesDisco.get(c.chave);
      if (salvaBling && salvaBling.length) {
        const mv = moverTodas(salvaBling, 'importadas');
        if (!mv.falhas) { chavesDisco.delete(c.chave); arquivadas++; }
        else {
          anomalias.push({ chave: c.chave, erro: 'nota do Bling: arquivamento parcial — ' + mv.falhas + ' cópia(s) não movida(s); segue no ZIP até a próxima rodada' });
          naoConferidas.push({ chave: c.chave, tipo, motivo: 'nota do Bling: arquivamento parcial (' + mv.falhas + ' cópia(s))' });
        }
      }
      continue;
    }
    candidatas.push({ c, xml, tipo });
  }

  /* Codex #350 r3 (P1): cursor por empresa colidia entre JANELAS — varrer outra data
     sobrescrevia o progresso da primeira. A identidade do cursor é empresa+janela. */
  const chaveCursor = empresa + '|' + de + '|' + ate;
  const _rot = candidatas.length ? (_cursorFila.get(chaveCursor) || 0) % candidatas.length : 0;
  const fila = candidatas.slice(_rot).concat(candidatas.slice(0, _rot));
  /* Codex #350 r2 (P1): avançar por CONTAGEM de resolvidas pulava posições — cache-hit
     DEPOIS do corte contava, a cortada no meio não, e (6 candidatas, última em cache,
     teto=1) visitava só 1,3,5 pra sempre. O cursor avança até a PRIMEIRA cortada por
     teto: prefixo contíguo resolvido, nada fica pra trás. */
  let primeiroCorte = null;
  let idxFila = -1;

  /* Codex #574 (P1): as canceladas rodam por ultimo — janela com muitas autorizadas faltando
     consumia o teto e NENHUMA cancelada era conferida, passada apos passada. Reserva uma
     fatia do teto pra elas; o laco das candidatas enxerga so o restante (tetoCand). */
  /* teto minimo (<8) e uso manual/diagnostico: sem reserva, pra nao deixar as autorizadas sem uma posicao sequer */
  const reservaCanc = (canceladasParaConferir.length && teto >= 8) ? Math.min(canceladasParaConferir.length * 4, Math.floor(teto / 4)) : 0;
  const tetoCand = teto - reservaCanc;

  for (const cand of fila) {
    idxFila++;
    const c = cand.c, xml = cand.xml, tipo = cand.tipo;
    if (chavesCanceladas.has(c.chave)) continue; // apareceu também em Canceladas: nunca importa

    /* presença confirmada há menos de 7 dias: não gasta consulta */
    const conf = _confirmadasNoBling.get(c.chave);
    if (conf && (Date.now() - conf) < TTL_CONFIRMADA) {
      const salvaConf = chavesDisco.get(c.chave);
      if (salvaConf && salvaConf.length) {
        const mv = moverTodas(salvaConf, 'importadas');
        if (!mv.falhas) { chavesDisco.delete(c.chave); arquivadas++; }
        else { jaBaixadas++; naoConferidas.push({ chave: c.chave, tipo, motivo: 'no Bling, mas arquivamento parcial (' + mv.falhas + ' cópia(s))' }); }
      }
      else jaNoBling++;
      continue;
    }

    const nomeDisco = empresa + '-' + c.invoice_id + '-' + c.chave + '.xml';
    const destino = path.join(DIR, tipo, nomeDisco);
    /* Codex #349 r3: arquivo salvo NÃO é destino final — depois que o operador importa,
       a chave passa a existir no Bling e o ZIP precisa parar de re-apresentá-la. Salva
       re-encontrada no lote é RE-CONFERIDA (dentro do teto) e, presente no Bling, vai
       pra importadas/ (fora dos ZIPs, histórico preservado); ausente/erro segue no ZIP. */
    const caminhosSalvos = chavesDisco.get(c.chave) || (fs.existsSync(destino) ? [destino] : null);
    const jaSalva = !!(caminhosSalvos && caminhosSalvos.length);

    if (consultasBling >= tetoCand) {
      if (primeiroCorte === null) primeiroCorte = idxFila;
      if (jaSalva) { jaBaixadas++; continue; }
      naoConferidas.push({ chave: c.chave, tipo, motivo: 'teto de ' + tetoCand + ' consultas ao Bling — rode de novo' });
      continue;
    }
    if (!tokenBling) {
      try { tokenBling = await garantirTokenBling(empresa); }
      catch (e) { return { ok: false, resultado: 'sem_token_bling', detalhe: String(e.message || e) }; }
      /* Codex #349 r4 (encerrando a classe pela via que o revisor ofereceu): a aquisição
         do token é trabalho OPACO do manager — 1 sonda e, com token vencido, +1 refresh
         OAuth; somar um número fixo aqui seria chute (r3 somava 1 e errava no vencido).
         Fica DECLARADO fora do teto: o teto governa as consultas DO VARREDOR; a
         aquisição acontece no máximo 1× por varredura e a resposta avisa em nota_cota. */
    }
    if (jaSalva) {
      const b0 = await blingTemChave(tokenBling, c.chave, tetoCand - consultasBling, tipo, empresa);
      consultasBling += _gastas(b0);
      if (b0.verificada && b0.esta_no_bling) {
        _confirmadasNoBling.set(c.chave, Date.now());
        _salvarConferidas();
        const mv = moverTodas(caminhosSalvos, 'importadas');
        if (!mv.falhas) { chavesDisco.delete(c.chave); arquivadas++; }
        else { jaBaixadas++; naoConferidas.push({ chave: c.chave, tipo, motivo: 'no Bling, mas arquivamento parcial (' + mv.falhas + ' cópia(s)) — segue no ZIP até mover' }); }
      }
      else if (!b0.verificada) {
        if ((b0.teto || b0.adiada_porteiro) && primeiroCorte === null) primeiroCorte = idxFila;
        /* Codex #349 r4: reconferência que falhou NÃO pode sumir como ja_baixada — o
           relatório pareceria completo com status jamais verificado. O arquivo fica,
           e a pendência aparece nomeada. */
        jaBaixadas++;
        naoConferidas.push({ chave: c.chave, tipo, motivo: 'salva no disco; reconferência falhou: ' + b0.erro });
      }
      else jaBaixadas++;
      continue;
    }
    const b = await blingTemChave(tokenBling, c.chave, tetoCand - consultasBling, tipo, empresa);
    consultasBling += _gastas(b);

    if (!b.verificada) {
      if ((b.teto || b.adiada_porteiro) && primeiroCorte === null) primeiroCorte = idxFila;
      naoConferidas.push({ chave: c.chave, tipo, motivo: b.erro });
      continue;
    }
    if (b.esta_no_bling) { _confirmadasNoBling.set(c.chave, Date.now()); _salvarConferidas(); jaNoBling++; continue; }

    fs.mkdirSync(path.join(DIR, tipo), { recursive: true });
    require('./lib/escrita-atomica').gravarAtomico(destino, xml);
    chavesDisco.set(c.chave, [destino]);
    novas.push({ tipo, invoice_id: c.invoice_id, chave: c.chave, arquivo: nomeDisco, numero: String(Number(c.chave.slice(25, 34))) });
  }

  /* b9 — CANCELADAS DO ML x BLING (02/10: a 48397/serie 2 da Girassol, cancelada, nao existia
     no Bling). A contabilidade recebe as canceladas no export do Bling; o motor NUNCA importa
     cancelada (o XML criaria nota valida). Agora CONFERE cada cancelada emitida pelo ML:
       - no Bling COMO cancelada (lista situacao=2): ok;
       - AUSENTE: o XML vai pra canceladas-ausentes/ (/ml-full/zip?tipo=canceladas) — pra
         contabilidade; fora dos ZIPs de importacao;
       - VALIDA no Bling (o ML cancelou, o Bling diz autorizada): o pior caso — conta como
         faturamento no export — listada em canceladas_vivas_no_bling pra acertar a mao.
     Teto/erro = nao conferida (a serie refaz; "nao sei" != "nao existe"). Conferida (ok ou
     viva) sai de canceladas-ausentes/ se estava la. */
  const canceladasAusentes = [], canceladasVivas = [];
  let canceladasOk = 0;
  const pastaCancAus = path.join(DIR, 'canceladas-ausentes');
  /* Codex #574 (P1): sem autorizada candidata o token nunca foi pego e as consultas iam com
     'Bearer null' — toda cancelada virava inconclusiva. Pega aqui se ainda falta. */
  if (canceladasParaConferir.length && !tokenBling) {
    try { tokenBling = await garantirTokenBling(empresa); }
    catch (e) { return { ok: false, resultado: 'sem_token_bling', detalhe: String(e.message || e) }; }
  }
  /* cursor proprio das canceladas: a primeira cortada (teto/erro) abre a proxima passada */
  const _rotC = canceladasParaConferir.length ? (_cursorCanc.get(chaveCursor) || 0) % canceladasParaConferir.length : 0;
  const filaC = canceladasParaConferir.slice(_rotC).concat(canceladasParaConferir.slice(0, _rotC));
  let corteC = null, idxC = -1;
  for (const cc of filaC) {
    idxC++;
    if (consultasBling >= teto) { if (corteC === null) corteC = idxC; naoConferidas.push({ chave: cc.chave, tipo: cc.tipo, motivo: 'cancelada: teto de ' + teto + ' consultas ao Bling — rode de novo' }); continue; }
    const b = await blingTemChave(tokenBling, cc.chave, teto - consultasBling, cc.tipo, empresa);
    consultasBling += _gastas(b);
    if (!b.verificada) { if (corteC === null) corteC = idxC; naoConferidas.push({ chave: cc.chave, tipo: cc.tipo, motivo: 'cancelada: ' + (b.erro || 'nao conferida') }); continue; }
    const numero = String(Number(cc.chave.slice(25, 34)));
    const arqAus = path.join(pastaCancAus, empresa + '-' + cc.invoice_id + '-' + cc.chave + '.xml');
    if (b.esta_no_bling) {
      /* A083: o aviso (ou a mudança de pasta) que falhou não pode sumir: a nota segue não conferida, e a série volta nela */
      if (_resolverCancelada(arqAus, empresa, cc, numero, b)) {
        naoConferidas.push({ chave: cc.chave, tipo: cc.tipo, motivo: b.cancelada ? 'cancelada: conferida, mas o disco não deixou tirar o XML da pasta das ausentes' : 'cancelada no ML e VÁLIDA no Bling, mas o aviso não foi gravado — rode de novo' });
        if (corteC === null) corteC = idxC;
        if (!b.cancelada) canceladasVivas.push({ invoice_id: cc.invoice_id, chave: cc.chave, numero, tipo: cc.tipo, id_bling: b.id || null });
        continue;
      }
      if (b.cancelada) canceladasOk++;
      else canceladasVivas.push({ invoice_id: cc.invoice_id, chave: cc.chave, numero, tipo: cc.tipo, id_bling: b.id || null });
      continue;
    }
    /* Codex #574 (P2): falha ao gravar NAO e "ausente tratada" — a contabilidade ficaria sem o XML e
       o pedaco fecharia. Vira nao conferida (a serie refaz) e nao e anunciada como disponivel. */
    try { fs.mkdirSync(pastaCancAus, { recursive: true }); require('./lib/escrita-atomica').gravarAtomico(arqAus, cc.xml); }
    catch (e) {
      anomalias.push({ chave: cc.chave, erro: 'cancelada ausente: XML nao salvo (' + String(e.message || e).slice(0, 80) + ')' });
      naoConferidas.push({ chave: cc.chave, tipo: cc.tipo, motivo: 'cancelada ausente do Bling, mas o XML nao foi gravado — rode de novo' });
      if (corteC === null) corteC = idxC;
      continue;
    }
    _limparVivaCancelada(empresa, cc.chave);
    canceladasAusentes.push({ invoice_id: cc.invoice_id, chave: cc.chave, numero, tipo: cc.tipo });
  }
  if (canceladasParaConferir.length) _cursorCanc.set(chaveCursor, (_rotC + (corteC === null ? filaC.length : corteC)) % canceladasParaConferir.length);
  if (candidatas.length) _cursorFila.set(chaveCursor, (_rot + (primeiroCorte === null ? fila.length : primeiroCorte)) % candidatas.length);
  return {
    ok: true, janela: { de, ate }, uid: me.id,
    censo_pastas: censo,
    ignoradas_simbolicas: ignoradasSimbolicas,
    ignoradas_emitidas_pelo_bling: ignoradasDoBling,   // b4: serie 1 do Bling, fora do funil
    censo_series: censoSeries,
    canceladas_no_lote: canceladasNoLote.length || undefined,
    canceladas_quarentenadas: quarentenadas || undefined,
    canceladas: canceladasNoLote.length ? canceladasNoLote : undefined,
    canceladas_ok: canceladasOk || undefined,   // b9: no Bling COMO cancelada
    canceladas_ausentes: canceladasAusentes.length ? canceladasAusentes : undefined,   // b9: fora do Bling — XML em /ml-full/zip?tipo=canceladas
    canceladas_vivas_no_bling: canceladasVivas.length ? canceladasVivas : undefined,
    canceladas_vivas_pendentes: (() => { const l = _lerVivasCanceladas(empresa); return l.length ? l : undefined; })(),   // b9: persistidas ate o Bling mostrar a nota cancelada   // b9: o ML cancelou, o Bling diz VALIDA — acertar a mao
    ja_baixadas: jaBaixadas,
    arquivadas_no_bling: arquivadas,
    ja_no_bling: (_salvarConferidas(true), jaNoBling), /* flush do resto ao montar o resultado */
    pendentes_novas: novas.length,
    nao_conferidas: naoConferidas.length,
    anomalias: anomalias.length ? anomalias : undefined,
    excecoes: excecoes || undefined,   // A082: XML com problema, anotado — em `excecoes_pendentes`, todas as da empresa
    excecoes_pendentes: (() => { const l = EXC.listar(empresa); return l.length ? l : undefined; })(),
    consultas_bling: consultasBling,
    nota_cota: 'o teto cobre as consultas do varredor; a aquisição do token Bling (1-2 req do manager, no máx. 1x por varredura) fica fora dele',
    novas,
    lista_nao_conferidas: naoConferidas.length ? naoConferidas : undefined,
    aviso: naoConferidas.length ? 'nao_conferidas NÃO são veredito — erro/teto na consulta; rode de novo que a varredura é idempotente' : undefined,
  };
}

/* Codex #344 r2+r3: o abort DE VERDADE mora nos managers — toda chamada fetch
   deles agora carrega timeout: 20000 (node-fetch v2 destrói o socket ao estourar,
   então a requisição pendurada morre na fonte; o F3 herda a mesma proteção).
   Este prazo externo fica como cinto de segurança pra qualquer outra pendurada,
   e ENGOLE o settle tardio do perdedor da corrida — sem unhandledRejection nem
   refresh atrasado disparando depois da resposta. */
function comPrazo(promessa, ms, rotulo) {
  let t;
  promessa.catch(() => {}); // o perdedor da corrida não vira unhandledRejection
  const prazo = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(rotulo + ' demorou >' + Math.round(ms / 1000) + 's (ML instável?) — rode de novo em ~1 min')), ms); });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(t));
}

async function garantirToken(empresa) {
  const mk = MANAGERS[empresa];
  if (!mk) throw new Error('empresa desconhecida: ' + empresa + ' (use amb, girassol ou good)');
  try {
    const tk = await comPrazo(_aquisicaoTokenML(empresa), 30000, 'validação do token ML da ' + empresa);
    if (!tk) throw new Error('manager devolveu token vazio');
    return tk;
  } catch (e) {
    throw new Error('sem token ML da ' + empresa + ': ' + String(e.message || e).slice(0, 160));
  }
}

/* GET no ML com 1 retentativa para transitório (429/5xx/timeout/rede).
   auth: 'bearer' manda o token; 'nenhuma' não manda (links assinados de storage
   quebram se receberem Authorization que não esperam). */
async function mlGet(token, url, auth = 'bearer') {
  let ultimo = null;
  for (let tent = 1; tent <= 2; tent++) {
    /* Codex #344 r4: o timeout do node-fetch v2 não destrói corpo TRAVADO — o
       retry recomeçava com o socket anterior vivo. O AbortController aborta de
       verdade, e o timer só é limpo depois do text() (corpo travado também
       precisa do abort). */
    const ac = new AbortController();
    const tAb = setTimeout(() => ac.abort(), 30000);
    try {
      const headers = auth === 'bearer' ? { Authorization: 'Bearer ' + token } : {};
      const r = await _fetchRef.fn(url, { headers, signal: ac.signal, timeout: 30000 });
      const texto = await r.text();
      const transitorio = r.status === 429 || r.status >= 500;
      ultimo = { status: r.status, ok: r.status >= 200 && r.status < 300, texto, transitorio };
    } catch (e) {
      ultimo = { status: 0, ok: false, texto: 'rede/timeout: ' + String(e.message || e).slice(0, 160), transitorio: true };
    } finally { clearTimeout(tAb); }
    if (!ultimo.transitorio) return ultimo;
    if (tent === 1) await sleep(4000);
  }
  return ultimo;
}

function registrar(passos, rotulo, url, r, cru) {
  passos.push({
    passo: rotulo,
    url,
    status: r.status,
    transitorio: r.transitorio || undefined,
    corpo: String(r.texto || '').slice(0, cru ? 6000 : 1200),
  });
}

function jsonSeguro(texto) { try { return JSON.parse(texto); } catch (e) { return null; } }

function extrairChave(xml) {
  const m = String(xml || '').match(/NFe(\d{44})/);
  return m ? m[1] : null;
}

function salvarXml(empresa, orderId, invoiceId, xml) {
  fs.mkdirSync(DIR, { recursive: true });
  const nome = empresa + '-' + orderId + '-' + (invoiceId || 'sem-id') + '.xml';
  require('./lib/escrita-atomica').gravarAtomico(path.join(DIR, nome), xml);
  return nome;
}

/* Codex #349 (P1): a raiz (legado das sondas) NÃO pode ser assumida como saída — a
   própria sonda-nota nasceu pra buscar DEVOLUÇÃO e salvou a 7935 (tpNF 0) ali; mapear
   raiz=saída poria uma entrada no ZIP de saída, direção fiscal errada. Arquivo de raiz
   é classificado pelo tpNF do PRÓPRIO XML; ilegível fica fora dos ZIPs tipados
   (aparece só no /status como 'desconhecido'). */
function _pastasDeVarredura() {
  return [DIR, path.join(DIR, 'saida'), path.join(DIR, 'entrada')];
}

/* Tenta os dois caminhos de XML documentados, na ordem, e diz qual serviu.
   ACEITE (Codex #344): só corpo com CHAVE de NF-e (44 dígitos) — 2xx com HTML de
   erro/login ou outro XML qualquer NÃO vira arquivo salvo (iria quebrar a
   importação no Bling); nesse caso o corpo fica visível no passo, que é ouro
   de diagnóstico. Transitório (429/5xx/timeout) nos caminhos de XML PROPAGA —
   nunca vira "sem XML". */
async function buscarXml(token, uid, invoiceId, corpoNota, passos, cru) {
  let houveTransitorio = false;
  const tentar = async (rotulo, urlX, auth) => {
    const r = await mlGet(token, urlX, auth);
    if (r.transitorio) houveTransitorio = true;
    const chave = r.ok ? extrairChave(r.texto) : null;
    const resumo = chave
      ? '(NF-e de ' + r.texto.length + ' bytes, chave ' + chave + ')'
      : (r.ok ? '(2xx SEM chave de NF-e no corpo — não aceito) ' + r.texto : r.texto);
    registrar(passos, rotulo, urlX, { ...r, texto: resumo }, cru);
    return chave ? { xml: r.texto, chave } : null;
  };

  const mLoc = String(corpoNota || '').match(/"xml_location"\s*:\s*"([^"]+)"/);
  if (mLoc) {
    let urlX = mLoc[1].replace(/\\\//g, '/');
    // b2 (cobaia de 07/09): o ML devolve xml_location RELATIVO (/users/...) — sem resolver
    // contra a API, o fetch recusava ('Only absolute URLs') e o rótulo saía transitório errado.
    if (urlX.startsWith('/')) urlX = ML_API + urlX;
    const auth = urlX.startsWith(ML_API) ? 'bearer' : 'nenhuma';
    const ok = await tentar('xml via xml_location (' + auth + ')', urlX, auth);
    if (ok) return { xml: ok.xml, chave: ok.chave, via: 'xml_location' };
  }
  if (invoiceId) {
    const urlD = ML_API + '/users/' + uid + '/invoices/documents/xml/' + invoiceId + '/authorized';
    const ok = await tentar('xml via documents/authorized', urlD, 'bearer');
    if (ok) return { xml: ok.xml, chave: ok.chave, via: 'documents/authorized' };
  }
  return houveTransitorio ? { transitorio: true } : null;
}

/* Sonda a NOTA de UM order id (já resolvido de pack, se era o caso). */
async function sondarUmaOrder(token, uid, empresa, orderId, cru) {
  const passos = [];
  const urlN = ML_API + '/users/' + uid + '/invoices/orders/' + orderId;
  const rN = await mlGet(token, urlN);
  registrar(passos, 'nota do pedido', urlN, rN, cru);
  if (rN.transitorio) return { resultado: 'transitorio_tente_de_novo', passos };
  if (rN.status === 404) return { resultado: 'sem_nota_no_ml_404', passos };
  if (!rN.ok) return { resultado: 'erro_' + rN.status, passos };

  const nota = jsonSeguro(rN.texto) || {};
  let invoiceId = null;
  if (nota.id != null && String(nota.id) !== String(orderId)) invoiceId = nota.id;
  if (!invoiceId) {
    const mInv = rN.texto.match(/"invoice_id"\s*:\s*"?(\d+)"?/);
    if (mInv) invoiceId = mInv[1];
  }
  const encontrado = await buscarXml(token, uid, invoiceId, rN.texto, passos, cru);
  if (encontrado && encontrado.transitorio) return { resultado: 'transitorio_tente_de_novo', invoice_id: invoiceId || null, passos };
  if (!encontrado) return { resultado: 'nota_encontrada_sem_xml', invoice_id: invoiceId || null, passos };

  const arquivo = salvarXml(empresa, orderId, invoiceId, encontrado.xml);
  return {
    resultado: 'xml_salvo', via: encontrado.via, invoice_id: invoiceId || null,
    arquivo, chave: encontrado.chave, passos,
  };
}

/* Sonda uma NOTA direto pelo id dela (b2) — a cobaia provou que invoices/orders/{order}
   devolve SÓ a nota de venda; a DEVOLUÇÃO tem id próprio e não aparece por aquele fio.
   Aqui provamos se detalhe e XML saem por id — o caminho que o motor usará pras entradas. */
async function sondarNota(token, uid, empresa, notaId, cru) {
  const passos = [];
  const urlD = ML_API + '/users/' + uid + '/invoices/' + notaId;
  const rD = await mlGet(token, urlD);
  registrar(passos, 'detalhe da nota por id (endpoint em prova)', urlD, rD, cru);

  const urlX = ML_API + '/users/' + uid + '/invoices/documents/xml/' + notaId + '/authorized';
  const rX = await mlGet(token, urlX);
  const chave = rX.ok ? extrairChave(rX.texto) : null;
  registrar(passos, 'xml por id (documents/authorized)', urlX,
    { ...rX, texto: chave ? '(NF-e de ' + rX.texto.length + ' bytes, chave ' + chave + ')' : (rX.ok ? '(2xx SEM chave de NF-e — não aceito) ' + rX.texto : rX.texto) }, cru);

  if (chave) {
    const arquivo = salvarXml(empresa, 'nota', notaId, rX.texto);
    return { nota: String(notaId), resultado: 'xml_salvo', via: 'documents/authorized (por id)', arquivo, chave, passos };
  }
  if (rX.transitorio) return { nota: String(notaId), resultado: 'transitorio_tente_de_novo', passos };
  return { nota: String(notaId), resultado: rX.status === 404 ? 'sem_xml_para_esta_nota_404' : 'sem_xml_aceito_' + rX.status, passos };
}

/* Sonda UMA venda como o dono a enxerga (número que pode ser order OU pack —
   lição do F3: /orders/{pack} responde 404 e o certo é /packs/{id}). */
async function sondarVenda(token, uid, empresa, venda, cru) {
  const passos = [];
  const urlO = ML_API + '/orders/' + venda;
  const rO = await mlGet(token, urlO);
  registrar(passos, 'pedido', urlO, rO, cru);

  if (rO.ok) {
    const sub = await sondarUmaOrder(token, uid, empresa, venda, cru);
    return [{ venda, tipo: 'order', resultado: sub.resultado, via: sub.via, invoice_id: sub.invoice_id, arquivo: sub.arquivo, chave: sub.chave, passos: passos.concat(sub.passos) }];
  }
  if (rO.transitorio) return [{ venda, resultado: 'transitorio_tente_de_novo', passos }];

  if (rO.status === 404) {
    const urlP = ML_API + '/packs/' + venda;
    const rP = await mlGet(token, urlP);
    registrar(passos, 'pack (fallback do 404)', urlP, rP, cru);
    if (rP.transitorio) return [{ venda, resultado: 'transitorio_tente_de_novo', passos }];
    if (rP.status === 404) return [{ venda, resultado: 'pedido_nao_encontrado', passos }];
    if (!rP.ok) return [{ venda, resultado: 'erro_' + rP.status, passos }];

    const pack = jsonSeguro(rP.texto) || {};
    const ordens = (Array.isArray(pack.orders) ? pack.orders : []).map(o => o && o.id).filter(Boolean);
    if (!ordens.length) return [{ venda, tipo: 'pack', resultado: 'erro_pack_sem_orders', passos }];

    const saida = [];
    for (const oid of ordens) {
      const sub = await sondarUmaOrder(token, uid, empresa, oid, cru);
      saida.push({ venda: venda + ' → order ' + oid, tipo: 'pack', resultado: sub.resultado, via: sub.via, invoice_id: sub.invoice_id, arquivo: sub.arquivo, chave: sub.chave, passos: (saida.length ? [] : passos).concat(sub.passos) });
      await sleep(400);
    }
    return saida;
  }
  return [{ venda, resultado: 'erro_' + rO.status, passos }];
}

/* Codex #348: o check literal de '..' era pouco — %252e no navegador vira %2e no
   searchParams.get() e o WHATWG resolve como ponto-ponto NA HORA DO FETCH, escapando
   do confinamento e transformando a sonda em proxy autenticado do ML. A validação
   certa é no PATHNAME NORMALIZADO — exatamente a URL que o fetch vai usar. */
function urlDoLote(uid, caminho, q) {
  const prefixo = '/users/' + uid + '/invoices/';
  let u;
  try { u = new URL(ML_API + prefixo + String(caminho || '').replace(/^\/+/, '') + (q ? ('?' + q) : '')); }
  catch (e) { return { ok: false, erro: 'caminho/q inválidos' }; }
  if (u.origin + '/' !== ML_API + '/' || !u.pathname.startsWith(prefixo)) {
    return { ok: false, erro: 'caminho fora de ' + prefixo + ' — isto é sonda, não proxy' };
  }
  return { ok: true, url: u.toString() };
}

/* 30/12/2026 (F7c do Financeiro): o schema do `invoice-bra` só aceita `type_of_receipt: ['NFE']` — o CT-e não sai por ele.
   O dono: "CTe o mlivre disponibiliza … Vc deve conseguir verificar isso tb, de puxar no automático". Pra saber se o download em
   lote tem OUTRO processo que traga o CT-e: `&processos=1` lista os processos (GET /processes) e `&processo=<nome>` mostra o que
   aquele aceita. O nome é só letra minúscula, número e hífen — não entra barra, ponto nem `?`: sonda, não proxy. Só leitura. */
function urlDoProcesso(processos, processo) {
  if (processos) return { ok: true, url: ML_API + '/processes' };
  const nome = String(processo || 'invoice-bra');
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(nome)) return { ok: false, erro: 'processo: só letra minúscula, número e hífen (o nome que &processos=1 mostrou)' };
  return { ok: true, url: ML_API + '/processes/' + nome + '/schema' + (nome === 'invoice-bra' ? '?version=2' : '') };
}

function listarArquivos(empresa, tipo) {
  const saida = [];
  for (const pasta of _pastasDeVarredura()) {
    let nomes = [];
    try { nomes = fs.readdirSync(pasta); } catch (e) { continue; }
    const daRaiz = pasta === DIR;
    for (const n of nomes) {
      if (!n.endsWith('.xml') || (empresa && !n.startsWith(empresa + '-'))) continue;
      const cheio = path.join(pasta, n);
      let st; try { st = fs.statSync(cheio); } catch (e) { continue; }
      if (!st.isFile()) continue;
      let t;
      if (daRaiz) {
        try { t = lerTpNF(fs.readFileSync(cheio, 'utf8')) || 'desconhecido'; } catch (e) { t = 'desconhecido'; }
      } else t = pasta.endsWith('entrada') ? 'entrada' : 'saida';
      if (tipo && t !== tipo) continue;
      saida.push({ arquivo: n, caminho: cheio, tipo: t, bytes: st.size, em: st.mtime.toISOString() });
    }
  }
  return saida.sort((a, b) => (a.em < b.em ? 1 : -1));
}

/* b10 — TOOLBOX (importacao automatica, igual ao Magalu/Shopee Full). A extensao roda DENTRO
   da aba do Bling (sessao real do dono): pergunta o que esta pendente (/ml-full/ext/estado),
   baixa o ZIP por tipo (/ml-full/zip), sobe no importador do proprio Bling e avisa o que
   entrou (/ml-full/ext/registrar), que tira esses XMLs da fila (pasta importadas/).
   VINCULO empresa <-> conta do Bling (idEmpresa da pagina do importador): aprendido no 1o
   registrar que arquivou algo; sessao de OUTRA conta = recusa (nunca subir nota da Girassol
   no Bling da GOOD). */
function _arqVinculo(empresa) {   // mesmo disco/padrao do _arqSerie
  const nome = 'ml-full-ext-vinculo-' + String(empresa || '').replace(/[^a-z0-9_-]/gi, '') + '.json';
  if (process.env.ML_FULL_DIR) return path.join(DIR, nome);
  try { return fs.existsSync('/data') ? path.join('/data', nome) : path.join(__dirname, nome); }
  catch (e) { return path.join(__dirname, nome); }
}
function _lerVinculo(empresa) {
  /* (ideia do robo, revisao #578) vinculo PRE-CONFIGURADO por env manda acima do arquivo:
     ML_FULL_IDEMPRESA_<EMPRESA> = o idEmpresa da conta do Bling — dispensa a confirmacao na tela. */
  const pre = String(process.env['ML_FULL_IDEMPRESA_' + String(empresa || '').toUpperCase().replace(/[^A-Z0-9]/g, '_')] || '').trim();
  if (/^\d+$/.test(pre)) return pre;
  try { const v = JSON.parse(fs.readFileSync(_arqVinculo(empresa), 'utf8')); return v && v.idEmpresa ? String(v.idEmpresa) : null; }
  catch (e) { return null; }
}
function _gravarVinculo(empresa, idEmpresa) {
  try { require('./lib/escrita-atomica').gravarAtomico(_arqVinculo(empresa), JSON.stringify({ idEmpresa: String(idEmpresa), desde: new Date().toISOString() })); return true; }
  catch (e) { return false; }
}
/* b10 — MULTILOJA (pedido do dono, 02/10: "dia que entrar CNPJ novo, já ter a previsão de
   receber o Full quando habilitar"). Nada de empresa fixa na extensao: quem diz se a empresa
   importa o Full e o CONTRATO de empresas (contrato-empresas.json, capacidade 'ml-full'), e a
   loja Mercado Livre de cada uma vem das envs que o F1 ja usa. Empresa nova = entrada no
   contrato + as envs dela; a extensao da instancia nova ja funciona sem codigo novo. */
function _registroEmpresas() {
  try { return require('./lib/empresas/registro').carregar({ servico: 'mover-pedidos' }); } catch (e) { return null; }
}
function _habilitadaFull(empresa) {
  const reg = _registroEmpresas();
  if (!reg) return false;                                 // contrato ilegivel: nao importa as cegas
  return reg.temCapacidade(empresa, 'ml-full') === true;
}
// envs historicas do canal ML no Bling (girassol/blingApi.js, ambtotal/blingApi.js, good/blingApi.js)
const _ENV_LOJA_ML_HISTORICA = { girassol: 'ME_LOJA_IDS', amb: 'AMB_ME_LOJA_IDS', good: 'GOOD_ME_LOJA_IDS' };
function _lojasML(empresa) {
  const emp = String(empresa || '').toLowerCase();
  const nomes = ['ML_FULL_LOJA_' + emp.toUpperCase().replace(/[^A-Z0-9]/g, '_')];   // override explicito
  if (_ENV_LOJA_ML_HISTORICA[emp]) nomes.push(_ENV_LOJA_ML_HISTORICA[emp]);
  const reg = _registroEmpresas();
  try { const n = reg && reg.nomeEnv(emp, 'ME_LOJA_IDS'); if (n && nomes.indexOf(n) === -1) nomes.push(n); } catch (e) {}   // empresa nova (prefixoEnv)
  for (let i = 0; i < nomes.length; i++) {
    const ids = String(process.env[nomes[i]] || '').split(',').map((x) => x.trim()).filter((x) => /^\d+$/.test(x));
    /* Codex #578 (P2): a env do F1 pode ter MAIS DE UM canal ML; a extensao nao escolhe sozinha
       entre eles (o lote nao separa por canal) — mais de um = o dono escolhe na tela, uma vez. */
    if (ids.length) return { ids, explicita: i === 0 };
  }
  return { ids: [], explicita: false };                   // a extensao acha pelo NOME na tela do importador
}
function _nomeEmpresa(empresa) {
  const reg = _registroEmpresas();
  try { const e = reg && reg.obter(empresa); if (e && e.nome) return e.nome; } catch (e) {}
  return String(empresa || '');
}
function _chaveDoArquivo(nome) { const m = /(\d{44})/.exec(String(nome || '')); return m ? m[1] : null; }
/* Codex #578 (P2): o legado da /ml-full/sonda salva 'empresa-orderId-invoiceId.xml', SEM a chave no
   nome — cai pro conteudo do XML. Sem chave nem no conteudo = a extensao nem enxerga o arquivo
   (fica so pro ZIP manual), senao ele subiria toda vez sem nunca sair da fila. */
function _chaveDe(a) {
  const doNome = _chaveDoArquivo(a && a.arquivo);
  if (doNome) return doNome;
  try { return extrairChave(fs.readFileSync(a.caminho, 'utf8')) || null; } catch (e) { return null; }
}
/* os XMLs que podem ser oferecidos pra importar: a cancelada bloqueada (A082) nunca, mesmo com o arquivo ainda na pasta */
const _paraImportar = (empresa, tipo) => listarArquivos(empresa, tipo).filter((a) => !EXC.bloqueada(empresa, _chaveDe(a)));
// a fila que a EXTENSAO enxerga: so XML com chave conhecida, as mais antigas primeiro
function _filaExt(empresa, tipo) {
  return _paraImportar(empresa, tipo).map((a) => Object.assign({}, a, { chave: _chaveDe(a) })).filter((a) => a.chave)
    .sort((a, b) => (a.em < b.em ? -1 : 1));
}
// arquiva (importadas/) TODAS as copias salvas das chaves que a extensao importou
function _arquivarChaves(empresa, chaves) {
  const alvo = new Set((chaves || []).map((c) => String(c || '').replace(/\D/g, '')).filter((c) => c.length === 44));
  const dest = path.join(DIR, 'importadas');
  let movidos = 0, falhas = 0;
  const achadas = new Set();
  for (const a of listarArquivos(empresa, null)) {
    const ch = _chaveDe(a);   // Codex #578: nome OU conteudo
    if (!ch || !alvo.has(ch)) continue;
    try { fs.mkdirSync(dest, { recursive: true }); fs.renameSync(a.caminho, path.join(dest, a.arquivo)); movidos++; achadas.add(ch); }
    catch (e) { falhas++; }
  }
  return { movidos, falhas, nao_achadas: [...alvo].filter((c) => !achadas.has(c)) };
}

/* Handler no padrão da casa (tiktok-oauth): tratar(req,res,urlObj,json) → true se tratou.
   O gate de ADMIN_KEY é feito no index.js da raiz para TODO /ml-full/*. */

/* ============================================================================
   b6 — SERIE QUE SE CUIDA SOZINHA (pedido do dono, 02/10): "faz um jeito de chamar
   o ano todo, e se der erro, ja dar retry automatico de onde parou. Pois consigo
   colocar pra rodar, e depois de um tempinho ja estara tudo no jeito".
   1) PASSADAS: depois de percorrer todos os pedacos, os que NAO FECHARAM (falhou,
      ou ok com nota nao conferida por cota/429) sao refeitos numa passada nova,
      com espera crescente (2, 5, 10, 20, 30 min), ate MAX_PASSADAS. Idempotente:
      pedaco fechado nao gasta cota (cache em disco das conferidas).
   2) RETOMADA NO BOOT: se um deploy/reinicio mata a serie no meio, o checkpoint em
      disco (b5) diz onde parou; retomarSeriesInterrompidas() — chamada pelo
      index.js alguns minutos apos o boot — relanca do primeiro pedaco nao fechado
      ate o `ate` original, sem ninguem chamar.
   `_serieDeps` e injetavel pelo teste (varrerLote falso, sleep que nao espera).
   ============================================================================ */
const MAX_PASSADAS = 6;
const ESPERA_ANTES_DA_PASSADA_MIN = [0, 2, 5, 10, 20, 30];   // indice = passada - 1
/* 28/12 (Codex A155): no deploy a série não começa varredura nova. A que está rodando é esperada e dita no encerramento; a espera entre pedaços não segura
   nada — a série para onde está, com o progresso no disco, e o serviço que sobe retoma sozinho (retomarSeriesInterrompidas). */
const _fundo = require('./lib/checkout/contexto-fundo');
const _serieDeps = { varrerLote: (...a) => varrerLote(...a), sleep: (ms) => sleep(ms), reconciliarSalvas: (...a) => reconciliarSalvas(...a) };
const _pedacoFechado = (r) => !!(r && r.ok && !(Number(r.nao_conferidas) > 0));
/* 27/12/2026 — A RECUSA QUE É DA CONTA, NÃO DO PERÍODO: o Mercado Livre não deixa ler (401/403, já com o login renovado), ou o endereço do pedido não existe mais. Na noite em que ele
   desligou o download antigo, a vigia bateu nos 12 pedaços, 6 passadas seguidas (72 recusas), e o status só dizia "não fechou". Duas recusas SEGUIDAS param a série, e a barra dos painéis
   avisa (alertaRecusa). Uma sozinha não: o pedaço seguinte pode passar. A vigia tenta de novo na outra noite, e o período que faltou continua faltando. */
const RECUSAS_PRA_PARAR = 2;
const _recusaDaConta = (r) => !!r && !r.ok && /^(sem_permissao_\d|erro_users_me_40[13]$|pedido_do_lote_40[45]$)/.test(String(r.resultado || ''));
function _marcarRecusa(empresa, st, r) {
  const em = new Date().toISOString();
  st.recusada = { desde: st.recusada_antes || em, em, motivo: [r.resultado, r.detalhe].filter(Boolean).join(' · ').replace(/https?:\/\/\S+/g, '(link)').slice(0, 200) };
  console.error('[ml-full] ' + empresa + ': o Mercado Livre recusou a leitura das notas ' + RECUSAS_PRA_PARAR + ' vezes seguidas — a serie parou (' + st.recusada.motivo + ')');
}
/* pra barra dos painéis (rota pública): só o nome da empresa e desde quando */
function alertaRecusa() {
  const itens = [];
  for (const e of _empresasDoFull()) { const st = _serie[e] || _lerSerieDoDisco(e), r = st && st.recusada; if (r && r.desde) itens.push({ empresa: _nomeEmpresa(e), desde: r.desde }); }
  return { alerta: itens.length > 0, itens };
}

/* opcoes.resultadosPrevios (Codex #565, P2): na RETOMADA apos reinicio a serie e relancada
   com a janela ORIGINAL inteira, carregando os pedacos ja fechados — so os nao fechados
   vao ao Bling. Antes eu relancava "de onde parou" como serie nova: o status dizia
   completa:true com janela/pedacos/totais encurtados. */
function iniciarSerie(empresa, de, ate, opcoes = {}) {
  /* Codex #1491: a série só nasce com o nome de uma empresa que o ML Full atende (as três, ou o id canônico da do contrato)
     — é esse nome que vira o estado, a trava e o arquivo de checkpoint; apelido ou nome solto não abre série */
  if (!_managerML(empresa)) return { ok: false, resultado: 'empresa_desconhecida', erro: 'empresa desconhecida: ' + String(empresa).slice(0, 40) };
  if (_fundo.encerrando()) return { ok: false, resultado: 'reiniciando', erro: 'o serviço está reiniciando — tente de novo em alguns minutos' };
  const tDe = dataValida(de), tAte = dataValida(ate);
  const MAX_DIAS_SERIE = 366;
  if (!tDe || !tAte || tAte < tDe || (tAte - tDe) >= MAX_DIAS_SERIE * 86400000) {
    return { ok: false, erro: 'janela inválida — no máximo ' + MAX_DIAS_SERIE + ' dias corridos na série (um ano)' };
  }
  if (_serie[empresa] && _serie[empresa].rodando) {
    return { ok: false, resultado: 'ja_ha_serie_em_andamento', serie: _serie[empresa] };
  }
  const passo = Math.max(1, Math.min(7, Number(opcoes.passo) || 2));
  const teto = Math.max(4, Math.min(200, Number(opcoes.teto) || 200));
  const respiroS = Math.max(0, Math.min(600, Number.isFinite(Number(opcoes.respiroS)) ? Number(opcoes.respiroS) : 60));
  /* Codex #565 r3 (P2): a retomada continua da passada persistida — o orcamento de MAX_PASSADAS e
     da serie, nao de cada boot (senao falha deterministica ganhava 6 chamadas novas por deploy). */
  const passadaInicial = Math.max(1, Math.min(MAX_PASSADAS, Math.floor(Number(opcoes.passadaInicial)) || 1));
  const pedacos = [];
  for (let t = tDe; t <= tAte; t += passo * 86400000) {
    pedacos.push({ de: _aaaammdd(t), ate: _aaaammdd(Math.min(t + (passo - 1) * 86400000, tAte)) });
  }
  /* Codex #565 r2 (P2): carrego TODOS os previos da janela — fechados E nao fechados. Se so os
     fechados entrassem, o checkpoint nascia com lacuna (pedaco 1 falho fora, 2 e 3 dentro) e
     um 2o reinicio antes de refazer o 1 faria a retomada pular por cima dele. O nao fechado
     fica como entrada ok:false (ou com nao_conferidas) e e substituido quando refeito. */
  const previos = (Array.isArray(opcoes.resultadosPrevios) ? opcoes.resultadosPrevios : [])
    .filter((r) => r && pedacos.some((pc) => pc.de === r.de && pc.ate === r.ate));
  /* a recusa que já vinha da série anterior mantém a data em que começou: o aviso que o dono já viu não volta como novo a cada noite */
  const _anterior = _serie[empresa] || _lerSerieDoDisco(empresa), recusadaAntes = (_anterior && ((_anterior.recusada && _anterior.recusada.desde) || (!_anterior.completa && _anterior.recusada_antes))) || null;
  const st = _serie[empresa] = {
    recusada: null, recusada_antes: recusadaAntes,
    rodando: true, comecou: new Date().toISOString(), terminou: null,
    origem: opcoes.origem || 'manual',   // b8: 'vigia' quando vem do cron diario — o status diz quem rodou
    janela: { de, ate },   // b5 (Codex #563 r2): o `ate` ORIGINAL — sem ele a retomada nao tinha o fim da janela
    retomada: opcoes.retomada ? { em: new Date().toISOString(), pedacos_ja_fechados: previos.filter(_pedacoFechado).length, motivo: opcoes.retomada } : null,
    pedacos: pedacos.length, feitos: 0, fechados: 0, passo, teto, respiro_s: respiroS,
    passada: passadaInicial, max_passadas: MAX_PASSADAS, proxima_passada_em: null,
    total_ja_no_bling: 0, total_pendentes_novas: 0, total_nao_conferidas: 0,
    resultados: previos.slice(), pedacos_nao_fechados: [], completa: null, erro: null,
  };
  const recontar = () => {
    st.feitos = st.resultados.length;
    st.fechados = st.resultados.filter(_pedacoFechado).length;
    st.total_ja_no_bling = st.resultados.reduce((a, r) => a + (r.ok ? Number(r.ja_no_bling || 0) : 0), 0);
    /* Codex #565 r2 (P2): numa passada seguinte o varrerLote reporta como `ja_baixadas` os XMLs
       que a passada anterior ja gravou — ainda PENDENTES de importar. Somo os dois, senao o
       total zerava enquanto havia arquivo a importar. */
    st.total_pendentes_novas = st.resultados.reduce((a, r) => a + (r.ok ? Number(r.pendentes_novas || 0) + Number(r.ja_baixadas || 0) : 0), 0);
    st.total_nao_conferidas = st.resultados.reduce((a, r) => a + (r.ok ? Number(r.nao_conferidas || 0) : 0), 0);
    st.total_canceladas_ausentes = st.resultados.reduce((a, r) => a + (r.ok ? Number(r.canceladas_ausentes || 0) : 0), 0);   // b9
    st.total_canceladas_vivas = st.resultados.reduce((a, r) => a + (r.ok ? Number(r.canceladas_vivas || 0) : 0), 0);   // b9
    st.total_excecoes = st.resultados.reduce((a, r) => a + (r.ok ? Number(r.excecoes || 0) : 0), 0);   // A082
    st.pedacos_nao_fechados = st.resultados.filter((r) => !_pedacoFechado(r)).map((r) => r.de + '→' + r.ate);
  };
  recontar();
  _soltarParada(empresa);   /* A157: série nova — a parada que faltava gravar era da anterior */
  _salvarSerie(empresa, st);   // b5: ja nasce no disco
  /* 22/12 (Codex A085): a série AUTOMÁTICA (a vigia, ou a retomada depois de um reinício) não faz trabalho pesado no
     expediente do galpão — espera as 18h, com o prazo no checkpoint (se o processo morrer esperando, a retomada honra).
     A série que o dono manda rodar à mão segue quando ele mandar. */
  const _foraDoExpediente = async () => {
    if (!(st.origem === 'vigia' || opcoes.retomada)) return;
    const _alvoExp = _proximaVezDoFundo(Date.now());
    if (_alvoExp <= Date.now()) return;
    st.proxima_passada_em = new Date(_alvoExp).toISOString(); st.aguardando_expediente = true;
    _salvarSerie(empresa, st);
    await _serieDeps.sleep(_alvoExp - Date.now());
    st.proxima_passada_em = null; st.aguardando_expediente = false;
  };
  let cortada = false;   /* o serviço está saindo: larga aqui, sem dizer que terminou (no disco segue "rodando" = a retomada pega) */
  const saindo = () => (cortada = cortada || _fundo.encerrando());
  (async () => {
    try {
      // na retomada, os pedacos ja fechados nao voltam ao Bling
      let alvo = pedacos.filter((pc) => !_pedacoFechado(st.resultados.find((x) => x.de === pc.de && x.ate === pc.ate))), recusas = [], leu = st.resultados.some((r) => r && r.ok);   /* na retomada, o que já tinha sido lido conta (Codex #2253) */
      for (let passada = passadaInicial; passada <= MAX_PASSADAS && alvo.length; passada++) {
        if (st.parar || st.recusada || saindo()) break;   // b7: o dono mandou parar (&parar=1); 27/12: ou o ML recusou de vez
        st.passada = passada;
        // na 1a passada de uma retomada o backoff ja foi cumprido pelo boot (agendamento por proxima_passada_em)
        if (passada > 1 && !(passada === passadaInicial && opcoes.retomada)) {
          const esperaMin = ESPERA_ANTES_DA_PASSADA_MIN[Math.min(passada - 1, ESPERA_ANTES_DA_PASSADA_MIN.length - 1)];
          /* Codex #565 r2 (P2): se um pedaco pendente trouxe Retry-After maior que a espera da
             passada, espero o Retry-After — chamar antes rearmaria o limite do ML. */
          const maiorRetryMs = Math.max(0, ...alvo.map((pc) => { const x = st.resultados.find((y) => y.de === pc.de && y.ate === pc.ate); return x && x.retry_after_s ? Number(x.retry_after_s) * 1000 : 0; }));
          const esperaMs = Math.max(esperaMin * 60000, maiorRetryMs);
          st.proxima_passada_em = new Date(Date.now() + esperaMs).toISOString();
          _salvarSerie(empresa, st);
          await _serieDeps.sleep(esperaMs);
          st.proxima_passada_em = null;
          if (st.parar || saindo()) break;   // b7: pedido de parada durante a espera entre passadas
        }
        for (let i = 0; i < alvo.length; i++) {
          if (st.parar || saindo()) break;   // b7: para ANTES do proximo pedaco (o atual ja terminou)
          const pc = alvo[i];
          let r = null;
          /* Codex #370: so TRANSITORIO ganha nova tentativa aqui (ML limitando, ou outra varredura
             da mesma empresa em andamento); falha deterministica nao — esperar nao resolve. */
          for (let t = 1; t <= 3; t++) {
            /* Codex #1489: o expediente é conferido antes de CADA varredura — inclusive a nova tentativa depois da espera
               de um erro passageiro (a das 6h59 que falha não pode voltar às 7h01) */
            await _foraDoExpediente();
            if (st.parar || saindo()) break;
            r = await _fundo.acompanhar('ml-full.serie.' + empresa, () => _serieDeps.varrerLote(empresa, pc.de, pc.ate, teto, null));
            const transiente = !r.ok && (r.resultado === 'transitorio_tente_de_novo' || r.resultado === 'ja_ha_varredura_em_andamento');
            if (r.ok || !transiente) break;
            if (t < 3) await _serieDeps.sleep(Math.max(t * 120000, (r.retryAfterS || 0) * 1000));
          }
          if ((st.parar || cortada) && !r) break;   /* parada pedida durante a espera do expediente: o pedaço nem começou */
          const entrada = (r && r.ok)
            ? { de: pc.de, ate: pc.ate, ok: true, ja_no_bling: r.ja_no_bling, pendentes_novas: r.pendentes_novas, ja_baixadas: Number(r.ja_baixadas || 0), nao_conferidas: r.nao_conferidas, novas: (r.novas || []).length, passada,
                excecoes: Number(r.excecoes || 0), motivo_nao_conferida: (r.lista_nao_conferidas && r.lista_nao_conferidas[0] && r.lista_nao_conferidas[0].motivo) || undefined,   // A082
                canceladas_ausentes: (r.canceladas_ausentes || []).length, canceladas_vivas: (r.canceladas_vivas_no_bling || []).length,
                lista_canceladas_vivas: r.canceladas_vivas_no_bling || undefined }   // b9
            : { de: pc.de, ate: pc.ate, ok: false, resultado: (r && r.resultado) || 'sem_resposta', status_ml: (r && r.status_ml) || null, retry_after_s: (r && r.retry_after_s) || null,
                detalhe: (r && r.detalhe) || null, detalheRetry: (r && r.detalheRetry) || null, passada };   // Codex #565 (P2): o diagnostico fica
          // b6: numa passada seguinte o pedaco SUBSTITUI o resultado antigo (nao duplica, nao soma 2x)
          const j = st.resultados.findIndex((x) => x.de === pc.de && x.ate === pc.ate);
          if (j >= 0) st.resultados[j] = entrada; else st.resultados.push(entrada);
          recontar();
          if (r && r.ok) { leu = true; st.recusada_antes = null; }   /* leu uma: a recusa de antes acabou */
          recusas = _recusaDaConta(r) ? [...recusas, pc.de] : [];
          /* o mesmo período recusado de novo, com os outros lidos, é coisa daquele período: segue nas passadas dele */
          if (recusas.length >= RECUSAS_PRA_PARAR && (!leu || new Set(recusas).size > 1)) _marcarRecusa(empresa, st, r);
          _salvarSerie(empresa, st);   // b5: checkpoint por pedaco — sobrevive ao reinicio
          if (st.recusada) break;
          if (i < alvo.length - 1 && respiroS) await _serieDeps.sleep(respiroS * 1000);
        }
        alvo = pedacos.filter((pc) => !_pedacoFechado(st.resultados.find((x) => x.de === pc.de && x.ate === pc.ate)));
      }
      if (cortada) return;   /* sobrou pedaço (o que fecha o último nem passa por aqui: terminou de verdade) */
      st.completa = alvo.length === 0;
      /* Codex #570 (P2): a vigia tambem reconfere os XMLs ja salvos que sairam da janela (ver reconciliarSalvas) */
      if (st.origem === 'vigia' && !st.parar) await _foraDoExpediente();   /* a revisão dos salvos também é trabalho de fundo */
      if (st.origem === 'vigia' && !st.parar && !_varrendo.has(empresa)) {
        try { st.reconciliadas = await _fundo.acompanhar('ml-full.serie.' + empresa, () => _serieDeps.reconciliarSalvas(empresa, 60)); } catch (e) { st.reconciliadas = { erro: String(e.message || e).slice(0, 120) }; }
      }
      if (st.parar) { st.parada_pelo_dono = true; st.parada_em = new Date().toISOString(); }
    } catch (e) { st.erro = String(e.message || e).slice(0, 200); }
    finally { if (!cortada) { st.rodando = false; st.terminou = new Date().toISOString(); recontar(); if (st.completa === null) st.completa = pedacos.every((pc) => _pedacoFechado(st.resultados.find((x) => x.de === pc.de && x.ate === pc.ate))); _vigiaConcluida(empresa, st); _salvarSerie(empresa, st); } }
  })().catch(() => {});
  return {
    ok: true, iniciada: true,
    pedacos: pedacos.map((x) => x.de + '→' + x.ate),
    mensagem: 'série rodando em background (' + pedacos.length + ' pedaços de ' + passo + ' dia(s), respiro de ' + respiroS + 's entre eles; ate ' + MAX_PASSADAS + ' passadas — os pedacos que nao fecharem sao refeitos sozinhos) — acompanhe em &status=1',
    ...((tAte - tDe) >= 31 * 86400000 ? { aviso_serie_longa: 'serie de ' + Math.round((tAte - tDe) / 86400000 + 1) + ' dias (~' + Math.max(1, Math.round(pedacos.length * (respiroS + 30) / 3600)) + 'h): se o Mover-Pedidos reiniciar no meio (deploy), a serie RETOMA SOZINHA minutos depois do boot, do primeiro pedaco nao fechado (o progresso fica em disco). Rode fora do horario do galpao.' } : {}),
    acompanhe: 'https://mover-pedidos-aguardando-x-atendido.onrender.com/ml-full/varrer-serie?empresa=' + empresa + '&status=1&k=SUA_ADMIN_KEY',
  };
}

/* ============================================================================
   b8 — VIGIA DIARIA (pedido do dono, 02/10: "automatizar o Full ML da Girassol,
   de tempos em tempos pegar o que tiver caso o Bling nao traga automaticamente").
   Quem IMPORTA o Full e a integracao NATIVA do Bling (cobriu 678 de 682 notas da
   Girassol em jan-set/2026; desde julho, todas). A vigia e a rede de seguranca:
   toda madrugada confere a semana que terminou ANTEONTEM — a nativa tem pelo menos
   um dia pra importar, entao uma nota de ontem nao vira pendente falso. Janela
   MOVEL: cada dia e conferido em 7 noites seguidas; o que ja foi confirmado volta
   do cache em disco e nao gasta o Bling; uma pendente que a nativa importar depois
   e arquivada sozinha na noite seguinte. Roda via iniciarSerie: refaz sozinha o
   que nao fechar, retoma apos reinicio, para com &parar=1 (so a rodada da noite —
   a vigia volta na noite seguinte; desligar = env ML_FULL_VIGIA_CRON=off).
   O que faltar fica no ZIP (/ml-full/zip) pra importar no Bling.
   ============================================================================ */
const VIGIA_DIAS = 7;
const VIGIA_MAX_DIAS = 30;   // teto da janela alargada (nunca recua mais que isso, mesmo apos muitas noites puladas)
const VIGIA_BOOT_GRACA_S = 10 * 60;   // o index.js retoma series interrompidas 7 min apos o boot
/* Codex #570 (P2): a vigia tem MEMORIA propria em disco — `cobrir_desde` e o 1o dia que ainda
   nao foi coberto por uma rodada COMPLETA. Noite pulada (serie manual rodando, retomada pendente)
   nao avanca isso, entao a proxima janela se alarga ate la em vez de deixar o dia cair. */
function _arqVigia(empresa) {
  return _arqSerie(empresa).replace(/ml-full-serie-/, 'ml-full-vigia-');
}
function _lerVigia(empresa) {
  try { const j = JSON.parse(fs.readFileSync(_arqVigia(empresa), 'utf8')); return (j && typeof j === 'object') ? j : {}; }
  catch (e) { return {}; }
}
function _salvarVigia(empresa, est) {
  try {
    const arq = _arqVigia(empresa);
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    const tmp = arq + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ ...est, salvo_em: new Date().toISOString() }));
    fs.renameSync(tmp, arq);
  } catch (e) { /* conveniencia de recuperacao; nao derruba a vigia */ }
}
/* 26/12 — COMO ESTÁ A ÚLTIMA SÉRIE, em poucas linhas, pra saúde do sistema: a vigia da Girassol estava parada em 01/12 e nada dizia por quê. Sem chave de nota e
   sem link: só o período, o que não fechou e o motivo */
function resumoSerie(empresa) {
  const st = _serie[empresa] || _lerSerieDoDisco(empresa); if (!st) return null;
  const limpo = (t) => String(t == null ? '' : t).replace(/https?:\/\/\S+/g, '(link)').replace(/\d{11,}/g, '…').replace(/\s+/g, ' ').trim().slice(0, 160) || null;
  const abertos = (Array.isArray(st.resultados) ? st.resultados : []).filter((r) => !_pedacoFechado(r));
  /* 28/12: a série que fechou não dizia se faltava nota no Bling ("completa" é: todas conferidas), e o dono teve que abrir o console pra ver. A série gravada antes de uma contagem existir: null */
  const conta = (v) => (Number.isFinite(v) ? v : null), notas = { ja_no_bling: conta(st.total_ja_no_bling), faltam_no_bling: conta(st.total_pendentes_novas), nao_conferidas: conta(st.total_nao_conferidas), canceladas_que_faltam: conta(st.total_canceladas_ausentes), canceladas_que_valem_no_bling: conta(st.total_canceladas_vivas) };
  return { origem: st.origem || null, de: (st.janela && st.janela.de) || null, ate: (st.janela && st.janela.ate) || null, comecou: st.comecou || null, terminou: st.terminou || null, rodando: st.rodando === true,
    interrompida: st.interrompida === true, parada_pelo_dono: st.parada_pelo_dono === true, completa: st.completa == null ? null : st.completa === true, passada: st.passada || null, pedacos: st.pedacos == null ? null : st.pedacos, fechados: st.fechados == null ? null : st.fechados, erro: limpo(st.erro), recusada: st.recusada ? { desde: st.recusada.desde || null, motivo: limpo(st.recusada.motivo) } : null, notas,
    nao_fecharam: abertos.slice(0, 8).map((r) => ({ de: r.de, ate: r.ate, motivo: limpo(r.ok ? r.nao_conferidas + ' nota(s) não conferida(s)' + (r.motivo_nao_conferida ? ': ' + r.motivo_nao_conferida : '') : [r.resultado, r.status_ml && 'HTTP ' + r.status_ml, r.detalhe].filter(Boolean).join(' · ')) })), nao_fecharam_total: abertos.length };
}
function vigiaJanela(agoraMs = Date.now(), cobrirDesde = null) {
  // "hoje" em Sao Paulo: UTC-3 fixo (sem horario de verao desde 2019)
  const sp = new Date(agoraMs - 3 * 3600000);
  const hojeSP = Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate());
  const ate = hojeSP - 2 * 86400000;                       // anteontem
  let de = ate - (VIGIA_DIAS - 1) * 86400000;              // 7 dias terminando anteontem
  const tCobrir = cobrirDesde ? dataValida(cobrirDesde) : null;
  if (tCobrir && tCobrir < de) de = Math.max(tCobrir, ate - (VIGIA_MAX_DIAS - 1) * 86400000);   // noites puladas: alarga
  return { de: _aaaammdd(de), ate: _aaaammdd(ate) };
}
/** Fim de uma serie da vigia: so uma rodada COMPLETA (e nao parada) avanca a memoria. */
function _vigiaConcluida(empresa, st) {
  if (!st || st.origem !== 'vigia' || !st.completa || st.parar || st.erro || !st.janela) return;
  const tAte = dataValida(st.janela.ate);
  if (!tAte) return;
  const prox = _aaaammdd(tAte + 86400000);
  const atual = _lerVigia(empresa);
  if (atual.cobrir_desde && atual.cobrir_desde > prox) return;   // ja ha memoria mais adiante
  _salvarVigia(empresa, { coberto_ate: st.janela.ate, cobrir_desde: prox });
}
/* b9 — cancelada VIVA no Bling (o ML cancelou, o Bling diz valida) e o pior caso: infla o faturamento
   do export. Fica gravada em canceladas-vivas/ (um .json por chave) ate uma conferencia posterior
   ver a nota cancelada no Bling — Codex #574 (P1): so na resposta em memoria o aviso sumia quando a
   serie do dia seguinte trocava o checkpoint. */
const _pastaVivas = () => path.join(DIR, 'canceladas-vivas');
function _lerVivasCanceladas(empresa) {
  let ns = []; try { ns = fs.readdirSync(_pastaVivas()); } catch (e) { return []; }
  const out = [];
  for (const n of ns) {
    if (!n.endsWith('.json') || !n.startsWith(empresa + '-')) continue;
    try { out.push(JSON.parse(fs.readFileSync(path.join(_pastaVivas(), n), 'utf8'))); } catch (e) {}
  }
  return out;
}
function _limparVivaCancelada(empresa, chave) {
  try { fs.unlinkSync(path.join(_pastaVivas(), empresa + '-' + chave + '.json')); } catch (e) { /* nao havia */ }
}
/* Bling TEM a chave: tira o XML de canceladas-ausentes/ (se estava) e, se ainda valida, grava o
   marcador de viva; se ja cancelada, limpa o marcador. Devolve true se algo falhou (fica pra proxima). */
function _resolverCancelada(arqAus, empresa, cc, numero, b) {
  /* 26/12 (Codex A083): o aviso é gravado ANTES de o XML sair da pasta. Na ordem de antes, o disco cheio na gravação deixava a venda sem o arquivo (já movido) e
     sem o aviso, e a rodada seguinte não tinha por onde reconferir. O aviso que falha devolve true com o XML no lugar */
  if (!b.cancelada) {
    try {
      fs.mkdirSync(_pastaVivas(), { recursive: true });
      require('./lib/escrita-atomica').gravarAtomico(path.join(_pastaVivas(), empresa + '-' + cc.chave + '.json'),
        JSON.stringify({ empresa, invoice_id: cc.invoice_id || null, chave: cc.chave, numero, tipo: cc.tipo, id_bling: b.id || null, desde: new Date().toISOString() }));
    } catch (e) { return true; }
  }
  try { if (arqAus && fs.existsSync(arqAus)) { const dst = path.join(DIR, 'canceladas-resolvidas'); fs.mkdirSync(dst, { recursive: true }); fs.renameSync(arqAus, path.join(dst, path.basename(arqAus))); } } catch (e) { return true; }
  if (b.cancelada) _limparVivaCancelada(empresa, cc.chave);
  return false;
}
/* Codex #574 (P2): cancelada ausente salva que saiu da janela da vigia nunca mais volta no lote do ML —
   reconfere as de canceladas-ausentes/ (Bling ja tem: sai; valida: vira marcador de viva) e as vivas
   persistidas (cancelada no Bling: limpa). Mesmo teto/contagem da reconciliarSalvas. */
async function _reconciliarCanceladas(empresa, token, teto, r, rod) {
  const itens = _itensCancelados(empresa);
  if (rod) _ordenarPorVez(itens, rod, (it) => it.chave);
  for (const it of itens) {
    if (r.consultas >= teto) { r.nao_conferidas++; continue; }
    const b = await blingTemChave(token, it.chave, teto - r.consultas, it.tipo, empresa);
    r.consultas += _gastas(b);
    if (rod && !b.teto && !b.adiada_porteiro) rod[it.chave] = Date.now();   /* A084: teve a vez (com resposta ou não) — vai pro fim da fila */
    if (!b.verificada) { r.nao_conferidas++; continue; }
    if (!b.esta_no_bling) continue;   // ausente segue ausente; viva que sumiu do Bling: nada a acertar sozinho
    const numero = String(Number(it.chave.slice(25, 34)));
    if (_resolverCancelada(it.arq, empresa, it, numero, b)) r.nao_conferidas++;
    else if (b.cancelada) r.canceladas_resolvidas = (r.canceladas_resolvidas || 0) + 1;
  }
}
/* as canceladas ausentes salvas (canceladas-ausentes/) e as vivas persistidas de uma empresa */
function _itensCancelados(empresa) {
  const itens = [];
  try {
    for (const n of fs.readdirSync(path.join(DIR, 'canceladas-ausentes'))) {
      const m = n.match(/^(.+)-(\d{44})\.xml$/);
      if (!n.startsWith(empresa + '-') || !m) continue;
      const cam = path.join(DIR, 'canceladas-ausentes', n);
      let tipo = 'saida'; try { tipo = lerTpNF(fs.readFileSync(cam, 'utf8')) || 'saida'; } catch (e) {}
      itens.push({ chave: m[2], tipo, invoice_id: m[1].slice(empresa.length + 1) || null, arq: cam });
    }
  } catch (e) {}
  for (const v of _lerVivasCanceladas(empresa)) itens.push({ chave: v.chave, tipo: v.tipo || 'saida', invoice_id: v.invoice_id, arq: null });
  return itens;
}
/* 22/12 (Codex A084) — O RODÍZIO da revisão diária dos XMLs salvos, por empresa. Antes a revisão percorria sempre os XMLs
   mais novos primeiro e as canceladas por último: 30 notas normais que seguem ausentes gastavam as 60 consultas do teto
   (duas listas cada) e a mesma cauda — as canceladas antigas — nunca tinha vez. Agora cada chave guarda quando teve a vez
   (arquivo por empresa) e a rodada começa por quem está há mais tempo sem ela (quem nunca teve vai primeiro); e uma parte
   do teto fica RESERVADA pras canceladas (um terço, no mínimo as 4 chamadas que uma cancelada confirmada custa). O que a
   reserva não usar volta pras notas normais. Com o conjunto parado, todo mundo é conferido sem subir o teto. */
function _arqRodizio(empresa) { return path.join(DIR, 'reconciliar-rodizio-' + String(empresa || '').replace(/[^a-z0-9_-]/gi, '') + '.json'); }
function _lerRodizio(empresa) {
  try { const j = JSON.parse(fs.readFileSync(_arqRodizio(empresa), 'utf8')); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch (e) { return {}; }
}
/* só as chaves que ainda existem (o arquivo não cresce pra sempre); falha ao gravar não derruba a revisão — só repete a ordem */
function _salvarRodizio(empresa, rod, vivas) {
  const so = {}; for (const ch of vivas) if (rod[ch]) so[ch] = rod[ch];
  try { require('./lib/escrita-atomica').gravarAtomico(_arqRodizio(empresa), JSON.stringify(so)); } catch (e) {}
}
function _ordenarPorVez(lista, rod, chaveDe) {
  const vez = (x) => Number(rod[chaveDe(x)]) || 0;
  return lista.map((x, i) => [x, i]).sort((a, b) => (vez(a[0]) - vez(b[0])) || (a[1] - b[1])).map((p, i) => { lista[i] = p[0]; return p[0]; });
}
function _reservaCanceladas(teto, temCanceladas, temSalvas) {
  if (!temCanceladas || !temSalvas) return 0;
  return Math.min(teto, Math.max(4, Math.floor(teto / 3)));
}
/** Codex #570 (P2): XML salvo cuja nota ja saiu da janela da vigia nunca mais aparece no lote do ML —
    sem isto, importada depois no Bling ficaria no /zip pra sempre e seria oferecida em duplicidade.
    Reconfere os salvos (ate o teto) e arquiva os que o Bling ja tem. */
async function reconciliarSalvas(empresa, teto) {
  const porChave = new Map();
  for (const a of listarArquivos(empresa, null)) {
    const m = a.arquivo.match(/-(\d{44})\.xml$/);
    let ch = m ? m[1] : null;
    if (!ch) { try { ch = extrairChave(fs.readFileSync(a.caminho, 'utf8')); } catch (e) {} }
    if (!ch) continue;
    if (!porChave.has(ch)) porChave.set(ch, { tipo: a.tipo === 'entrada' ? 'entrada' : 'saida', caminhos: [] });
    porChave.get(ch).caminhos.push(a.caminho);
  }
  const r = { salvas: porChave.size, consultas: 0, arquivadas: 0, nao_conferidas: 0 };
  const temCanc = (() => { try { return fs.readdirSync(path.join(DIR, 'canceladas-ausentes')).some((n) => n.startsWith(empresa + '-')); } catch (e) { return false; } })() || _lerVivasCanceladas(empresa).length > 0;
  if (!porChave.size && !temCanc) return r;
  let token;
  try { token = await garantirTokenBling(empresa); } catch (e) { return { ...r, erro: 'sem_token_bling' }; }
  /* A084: a ordem é a do rodízio, e as canceladas têm a parte delas do teto */
  const rod = _lerRodizio(empresa);
  const cancs = _itensCancelados(empresa);
  const fila = _ordenarPorVez([...porChave], rod, (x) => x[0]);
  const reserva = _reservaCanceladas(teto, cancs.length > 0, fila.length > 0);
  const vistas = new Set();
  const conferirSalvas = async (limite) => {
    for (const [chave, { tipo, caminhos }] of fila) {
      if (vistas.has(chave)) continue;
      if (r.consultas >= limite) continue;
      vistas.add(chave);
      const b = await blingTemChave(token, chave, limite - r.consultas, tipo, empresa);
      r.consultas += _gastas(b);
      if (!b.teto && !b.adiada_porteiro) rod[chave] = Date.now();
      if (!(b.verificada && b.esta_no_bling)) { if (!b.verificada) r.nao_conferidas++; continue; }
      _confirmadasNoBling.set(chave, Date.now());
      const dest = path.join(DIR, 'importadas');
      let falhou = false;
      try { fs.mkdirSync(dest, { recursive: true }); } catch (e) {}
      for (const cam of caminhos) { try { fs.renameSync(cam, path.join(dest, path.basename(cam))); } catch (e) { falhou = true; } }
      if (falhou) r.nao_conferidas++; else r.arquivadas++;
    }
  };
  await conferirSalvas(teto - reserva);
  await _reconciliarCanceladas(empresa, token, teto, r, rod);
  await conferirSalvas(teto);   /* o que a reserva não usou volta pras notas normais */
  r.nao_conferidas += fila.filter((x) => !vistas.has(x[0])).length;   /* as que ficaram sem vez nesta rodada */
  _salvarRodizio(empresa, rod, new Set([...porChave.keys(), ...cancs.map((c) => c.chave)]));
  _salvarConferidas(true);
  return r;
}
function vigiaDiaria(empresas, agoraMs = Date.now(), opcoes = {}) {
  const out = [];
  const uptimeS = Number.isFinite(opcoes.uptimeS) ? opcoes.uptimeS : process.uptime();
  for (const e of empresas) {
    /* a resolução de alias acontece em `vigiaSelecionar`, que é por onde o agendador passa e
       devolve a CHAVE do mapa. Aqui basta recusar o que não existe. */
    if (!_managerML(e)) { out.push({ empresa: e, ok: false, resultado: 'empresa_desconhecida' }); continue; }
    const est = _lerVigia(e);
    if (!est.cobrir_desde) { est.cobrir_desde = vigiaJanela(agoraMs).de; _salvarVigia(e, est); }   // memoria nasce na 1a tentativa, mesmo que pule
    const { de, ate } = vigiaJanela(agoraMs, est.cobrir_desde);
    /* 25/12: o agendador chama várias vezes na madrugada (ver index.js) — a noite já conferida, ou já iniciada (a série se
       refaz e se retoma sozinha), não começa de novo */
    if (opcoes.umaPorNoite && (est.cobrir_desde > ate || est.tentada_ate === ate)) { out.push({ empresa: e, de, ate, ok: true, resultado: 'ja_rodou_nesta_noite' }); continue; }
    /* Codex #570 (P2): reinicio recente — a serie interrompida so existe no checkpoint e a retomada do
       boot (7 min) ainda nao rodou; iniciar outra aqui sobrescreveria o checkpoint. Pula; a memoria
       acima nao avanca, entao a janela de amanha cobre o que ficou. */
    if (!(_serie[e] && _serie[e].rodando) && uptimeS < VIGIA_BOOT_GRACA_S) {
      const j = _lerSerieDoDisco(e);
      if (j && j.interrompida && j.retomar_de) { out.push({ empresa: e, de, ate, ok: false, resultado: 'retomada_pendente_no_boot' }); continue; }
    }
    const r = iniciarSerie(e, de, ate, { passo: 2, teto: 200, respiroS: 60, origem: 'vigia' });
    if (r.ok) _salvarVigia(e, { ...est, tentada_ate: ate });
    // serie ja rodando (manual ou a vigia de ontem ainda em passadas): pula — a memoria (cobrir_desde) nao avanca, a proxima janela alarga
    out.push({ empresa: e, de, ate, ok: !!r.ok, resultado: r.ok ? 'iniciada' : (r.resultado || r.erro || 'falhou') });
  }
  return out;
}
/** Empresas da vigia: env ML_FULL_VIGIA_EMPRESAS (virgulas), padrao so a Girassol. Vazio = nenhuma. */
function vigiaEmpresas() {
  const v = process.env.ML_FULL_VIGIA_EMPRESAS;
  const bruto = (v === undefined) ? 'girassol' : v;
  return String(bruto).split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
}

/** Separa as empresas pedidas da vigia em ativas × fora comparando pelo id CANONICO (amb = ambtotal), sem
    duplicar a mesma conta (amb + ambtotal = 1 vigia). Devolve os nomes como foram pedidos; vigiaDiaria resolve o alias. */
function vigiaSelecionar(pedidas, idsAtivos) {
  let reg = null;
  try { reg = require('./lib/empresas/registro').carregar({ servico: 'mover-pedidos' }); } catch (e) {}
  const canon = (n) => String((reg && reg.normalizar(n)) || n || '').toLowerCase();
  const ativos = new Set((idsAtivos || []).map(canon));
  const vistas = new Set(), ativas = [], fora = [];
  for (const e of pedidas || []) {
    const c = canon(e);
    if (vistas.has(c)) continue;
    vistas.add(c);
    /* ⚠️ 04/10 (Codex #618, P1): devolvia o nome COMO VEIO (`ambtotal`, `gimpo`), e quem recebe
       procura isso no mapa de managers, cujas chaves são `amb`/`good`/`girassol` — então a vigia
       respondia `empresa_desconhecida` e NÃO RODAVA. Meu conserto anterior normalizava dentro da
       `vigiaDiaria`, tarde demais: o agendador já tinha descartado a empresa antes de chegar lá.
       Resolver AQUI, uma vez, é o que serve aos dois caminhos — e vale pra QUALQUER alias do
       registro, não só `ambtotal`. */
    let chave = e;
    if (!(String(e) in _mlManagersRef.map)) {
      /* 22/12 (Codex A086): `_empresasDoFull` traz também a empresa do contrato com ml-full (a chave dela é o id canônico) */
      const achada = _empresasDoFull().find((k) => canon(k) === c);
      if (achada) chave = achada;
    }
    (ativos.has(c) ? ativas : fora).push(chave);
  }
  return { ativas, fora };
}

/** b7 — PARAR a serie (pedido do dono: o bipe do galpao nao pode perder pra uma rotina
    de fundo, e com a retomada automatica do b6 nem um deploy a parava). Para depois do
    pedaco atual (ou ao fim da espera entre passadas); grava no disco, entao um reinicio
    no meio NAO a retoma. Pra continuar depois: rodar a mesma janela de novo — os pedacos
    ja fechados voltam rapido pelo cache das conferidas. */
/* 26/12/2026 (Codex A157) — O "PARAR" SÓ CONFIRMA O QUE FICOU GRAVADO. A gravação engolia a falha do disco e a resposta dizia
   "retomada cancelada" com o arquivo ainda pedindo a retomada: o próximo reinício punha a série pra rodar contra a decisão do
   dono. Agora a parada é gravada e RELIDA; não ficou, a resposta diz isso, a retomada fica suspensa neste processo e a gravação
   é repetida de minuto em minuto. Série nova da mesma empresa encerra a pendência (o checkpoint passa a ser o dela). */
const _paradaPendente = new Map();   /* empresa → { comecou, tm } */
function _soltarParada(empresa) { const p = _paradaPendente.get(empresa); if (p) { clearTimeout(p.tm); _paradaPendente.delete(empresa); } }
function _gravarParada(empresa, comecou) {
  const viva = _serie[empresa];
  if (viva && (viva.comecou || null) === comecou) _salvarSerie(empresa, viva);
  else {
    const j = _lerSerieDoDisco(empresa);
    if (j && j.interrompida && (j.comecou || null) === comecou) _salvarSerie(empresa, { ...j, rodando: false, interrompida: false, parada_pelo_dono: true, parada_em: new Date().toISOString() });
  }
  const ficou = _lerSerieDoDisco(empresa);
  return !!ficou && !ficou.interrompida;
}
function _teimarParada(empresa, comecou) {
  _soltarParada(empresa);
  const p = { comecou, tm: null }; _paradaPendente.set(empresa, p);
  p.tm = setTimeout(() => {
    if (_paradaPendente.get(empresa) !== p) return;
    if (_gravarParada(empresa, comecou)) { _paradaPendente.delete(empresa); console.log('[ml-full] parada da serie da ' + empresa + ' gravada (estava pendente do disco)'); }
    else _teimarParada(empresa, comecou);
  }, 60000);
  if (p.tm && p.tm.unref) p.tm.unref();
}
function pararSerie(empresa) {
  const viva = _serie[empresa];
  if (viva && viva.rodando) {
    viva.parar = true;
    const quando = 'a serie para depois do pedaco atual (ou ao fim da espera entre passadas, se estiver esperando). Pra continuar depois, rode a mesma janela de novo — os pedacos ja fechados voltam rapido pelo cache.';
    if (_gravarParada(empresa, viva.comecou || null)) { _soltarParada(empresa); return { ok: true, resultado: 'parada_pedida', mensagem: quando }; }
    _teimarParada(empresa, viva.comecou || null);
    return { ok: true, resultado: 'parada_pedida', gravada: false, mensagem: quando + ' ⚠️ Nao consegui gravar o pedido no disco: se o servico reiniciar antes de ela parar, a serie volta sozinha. Estou tentando gravar de novo a cada minuto.' };
  }
  const j = _lerSerieDoDisco(empresa);
  if (j && j.interrompida) {
    if (_gravarParada(empresa, j.comecou || null)) {
      _soltarParada(empresa);
      return { ok: true, resultado: 'retomada_cancelada', mensagem: 'a serie estava interrompida por reinicio e ia ser retomada no boot — cancelado.' };
    }
    _teimarParada(empresa, j.comecou || null);
    return { ok: false, resultado: 'parada_nao_gravada', mensagem: '⚠️ a retomada esta suspensa, mas so enquanto o servico nao reiniciar: nao consegui gravar a parada no disco. Estou tentando de novo a cada minuto — confira daqui a pouco no status.' };
  }
  let existe = false; try { existe = fs.existsSync(_arqSerie(empresa)); } catch (e) { existe = true; }
  if (!j && existe) return { ok: false, resultado: 'nao_sei', mensagem: '⚠️ nao consegui ler o progresso guardado da serie: nao sei se ha uma esperando retomada. Tente de novo.' };
  return { ok: true, resultado: 'nada_rodando', mensagem: 'nenhuma serie rodando nem esperando retomada' };
}

/** b6 — chamada pelo index.js alguns minutos apos o boot: relanca, por empresa, a serie que um reinicio matou. */
/* 22/12 (Codex A085) — o EXPEDIENTE do galpão: segunda a sexta, das 7h às 18h de São Paulo (o Brasil não tem horário de
   verão: UTC-3 fixo). Devolve QUANDO o trabalho pesado de fundo pode rodar: agora, se está fora do expediente; senão, as
   18h de hoje. `ML_FULL_EXPEDIENTE=off` desliga a espera (lida na hora, não na carga). */
const EXPEDIENTE = { de: 7, ate: 18 };
function _proximaVezDoFundo(agoraMs) {
  if (String(process.env.ML_FULL_EXPEDIENTE || '').trim().toLowerCase() === 'off') return agoraMs;
  const sp = new Date(agoraMs - 3 * 3600000);
  const dia = sp.getUTCDay(), h = sp.getUTCHours();
  if (dia === 0 || dia === 6 || h < EXPEDIENTE.de || h >= EXPEDIENTE.ate) return agoraMs;
  return Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate(), EXPEDIENTE.ate + 3, 0, 0);
}
function retomarSeriesInterrompidas() {
  const feitas = [];
  // MANAGERS e um Proxy sem ownKeys — Object.keys() devolve []; a lista real vive em _mlManagersRef.map
  /* ⚠️ 04/10 — A RETOMADA REATIVAVA EMPRESA DESLIGADA (auditoria do Codex, achado D). Com
     `SKIP_EMPRESAS=good` e um checkpoint interrompido da GOOD, esta rotina pegava o batch e o
     concluía — chamando ML e gravando em disco em nome de uma loja que o deploy desativou.
     Desligar uma empresa é o rollback de quando algo dá errado; se a retomada ignora o
     desligamento, não há rollback.
     ⚠️ O CHECKPOINT É PRESERVADO de propósito: a empresa pulada NÃO é marcada como concluída
     nem tem o progresso apagado — ao ser reativada, retoma de onde parou. */
  let _ativas = null;
  try { _ativas = new Set(require('./lib/empresas').lista()); } catch (e) { _ativas = null; }

  for (const empresa of _empresasDoFull()) {   /* A086: as três com pasta e as do contrato com ml-full */
    try {
      if (_ativas && !_ativas.has(String(empresa).toLowerCase())) {
        console.log('[ml-full] retomada: pulando "' + empresa + '" — desativada (checkpoint preservado)');
        continue;
      }
      if (_serie[empresa] && _serie[empresa].rodando) continue;   // ja ha serie viva nesta instancia
      const j = _lerSerieDoDisco(empresa);
      if (!j || !j.interrompida || !j.retomar_de) continue;
      if (_paradaPendente.has(empresa)) continue;   /* A157: o dono mandou parar e o disco ainda não aceitou */
      const ateOriginal = j.janela && j.janela.ate;
      if (!ateOriginal || j.retomar_de > ateOriginal) {
        // nada a retomar: tudo tinha fechado — marca no disco pra nao reavaliar a cada boot
        _salvarSerie(empresa, { ...j, rodando: false, interrompida: false, terminou: j.terminou || new Date().toISOString(), completa: true });
        continue;
      }
      const deOriginal = (j.janela && j.janela.de) || j.retomar_de;
      const comecouOriginal = j.comecou || null;
      const lancar = () => {
        if (_serie[empresa] && _serie[empresa].rodando) return;   // alguem lancou no meio-tempo
        /* Codex #565 r2 (P2): num resume AGENDADO, o operador pode ter rodado e terminado outra
           serie da mesma empresa antes do timer disparar — relancar a antiga sobrescreveria o
           checkpoint novo. Releio o disco: so sigo se ainda e a MESMA serie, ainda interrompida. */
        const agora = _lerSerieDoDisco(empresa);
        if (!agora || !agora.interrompida || _paradaPendente.has(empresa) || (comecouOriginal && agora.comecou !== comecouOriginal)) {
          console.log('[ml-full] retomada agendada da ' + empresa + ' cancelada: o checkpoint mudou (outra serie rodou) ou ja nao esta interrompido');
          return;
        }
        const r = iniciarSerie(empresa, deOriginal, ateOriginal, {
          passo: j.passo, teto: j.teto, respiroS: j.respiro_s,
          resultadosPrevios: j.resultados, passadaInicial: j.passada, retomada: 'reinicio do Mover-Pedidos; retomando do pedaco ' + j.retomar_de,
          origem: j.origem,   // b8: a vigia retomada continua sendo vigia
        });
        console.log('[ml-full] serie da ' + empresa + ' interrompida por reinicio: retomada (' + deOriginal + '→' + ateOriginal + ', a partir de ' + j.retomar_de + ') -> ' + (r.ok ? 'ok' : (r.resultado || r.erro)));
      };
      /* Codex #565 (P2): se morreu ESPERANDO a proxima passada (backoff de 10/20/30 min), o
         checkpoint traz proxima_passada_em no futuro — relancar antes repetiria a chamada
         que o ML/Bling acabou de limitar. Espera ate la. */
      /* 22/12 (Codex A085): e a retomada depois de um deploy NÃO roda no expediente do galpão — espera as 18h (a vigia
         nasce às 3h justamente por isso; o reinício no meio do dia trazia a varredura pesada pra hora da operação). */
      /* Codex #1489: o expediente vale na hora em que a série VAI COMEÇAR — o backoff que vence às 7h10 de uma terça não
         pode lançar às 7h10; a regra é aplicada sobre o que for mais tarde (agora ou o fim do backoff), e conferida de
         novo quando o timer dispara (e a própria série confere antes de cada pedaço — ver iniciarSerie). */
      const _backoffMs = j.proxima_passada_em ? (Date.parse(j.proxima_passada_em) || 0) : 0;
      const _semExpMs = Math.max(Date.now(), _backoffMs);
      let alvoMs = _proximaVezDoFundo(_semExpMs);
      const _porExpediente = alvoMs > _semExpMs;
      const esperaMs = alvoMs - Date.now();
      const _alvoISO = new Date(alvoMs).toISOString();
      if (esperaMs > 0) {
        /* Codex #565 r3 (P2): sem teto de 1h — o timer longo e quebrado em fatias que REVERIFICAM
           o prazo persistido, entao o Retry-After inteiro e honrado. */
        const agendar = () => {
          let resta = alvoMs - Date.now();
          if (resta <= 0) { alvoMs = _proximaVezDoFundo(Date.now()); resta = alvoMs - Date.now(); }   /* venceu: ainda é hora de fundo? */
          if (resta > 0) { const tm = setTimeout(agendar, Math.min(resta, 60 * 60000)); if (tm && tm.unref) tm.unref(); }
          else lancar();
        };
        agendar();
        console.log('[ml-full] serie da ' + empresa + ': retomada agendada pra ' + _alvoISO + (_porExpediente ? ' (fora do expediente do galpao)' : ' (backoff persistido)'));
      } else lancar();
      feitas.push({ empresa, de: deOriginal, ate: ateOriginal, a_partir_de: j.retomar_de, agendada_para: esperaMs > 0 ? _alvoISO : null });
    } catch (e) { console.warn('[ml-full] retomada da ' + empresa + ' falhou:', e && e.message); }
  }
  return feitas;
}

/* as rotas que a TOOLBOX chama de dentro da aba do Bling (o index.js pergunta: a pré-consulta delas passa sem chave) */
function rotaDaToolbox(p) { p = String(p || ''); return p.indexOf('/ml-full/ext/') === 0 || p === '/ml-full/zip'; }

async function tratar(req, res, urlObj, json) {
  const p = urlObj.pathname;

  /* b10 — rotas que a TOOLBOX usa de dentro da aba do Bling: CORS so pro bling.com.br.
     29/12/2026 — a chave passa a vir no CABEÇALHO (X-Admin-Key), não mais no endereço: o navegador pergunta antes
     (OPTIONS, sem a chave — o index.js deixa essa pergunta passar) e aqui se responde que o cabeçalho pode vir. O pedido
     de verdade continua conferido pelo index.js (cabeçalho primeiro; `?k=` segue valendo pra Toolbox antiga). */
  if (rotaDaToolbox(p)) {
    const origem = (req.headers && req.headers.origin) || '';
    if (/^https:\/\/(www\.)?bling\.com\.br$/.test(origem)) {
      res.setHeader('Access-Control-Allow-Origin', origem);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Key');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
  }
  /* b10 — a empresa das rotas da extensao sai do CONTRATO de empresas (capacidade 'ml-full'),
     nao do mapa fixo de 3 empresas (Codex #578: CNPJ novo cadastrado no contrato ficava de fora).
     O id que chega e o mesmo prefixo dos arquivos (amb, girassol, good, <nova>). */
  const _empExt = _empresaCanonica;
  if (p === '/ml-full/ext/estado') {
    const empresa = _empExt(urlObj.searchParams.get('empresa'));
    if (!empresa || !_habilitadaFull(empresa)) {
      json(res, 200, { ok: true, versao: VERSAO, empresa, habilitada: false, precisa: false,
        motivo: 'empresa sem a capacidade ml-full no contrato-empresas.json (ou desconhecida)' });
      return true;
    }
    const idEmpresa = String(urlObj.searchParams.get('idEmpresa') || '').trim();
    if (!/^\d+$/.test(idEmpresa)) { json(res, 400, { ok: false, erro: 'idEmpresa obrigatorio (a conta do Bling da pagina do importador)' }); return true; }
    const vinc = _lerVinculo(empresa);
    if (vinc && vinc !== idEmpresa) {
      json(res, 409, { ok: false, erro: 'conta_errada', mensagem: 'Esta sessão do Bling (conta ' + idEmpresa + ') NÃO é a da ' + _nomeEmpresa(empresa) + ' (conta ' + vinc + '). Nada foi importado.', idEmpresa_vinculado: vinc });
      return true;
    }
    const saida = _filaExt(empresa, 'saida'), entrada = _filaExt(empresa, 'entrada');
    const lojas = _lojasML(empresa);
    const base = {
      ok: true, versao: VERSAO, empresa, habilitada: true, nome: _nomeEmpresa(empresa),
      lojas_ml: lojas.ids, loja_ml_explicita: lojas.explicita, idEmpresa_vinculado: vinc,
      saida: saida.length, entrada: entrada.length, precisa: (saida.length + entrada.length) > 0, max_por_zip: EXT_MAX_POR_ZIP,
    };
    /* Codex #578 (P1): SEM vinculo confirmado nao ha ZIP — antes, a 1a abertura com OUTRA conta do
       Bling logada importava la e so depois gravava o vinculo errado. A conta passa a ser
       CONFIRMADA pelo dono (1 clique, /ml-full/ext/vincular) antes da primeira importacao. */
    if (!vinc) { json(res, 200, Object.assign(base, { vinculo_pendente: true, url_zip_saida: null, url_zip_entrada: null })); return true; }
    /* 17/12/2026 (o dono: "NUNCA LIBERAR A SENHA ADMIN KEY em nenhum acesso, teste, sonda, etc"): o link do ZIP não leva mais a
       chave de quem perguntou — a Toolbox põe a que ela já tem */
    const u = (tipo) => '/ml-full/zip?empresa=' + encodeURIComponent(empresa) + '&tipo=' + tipo + '&max=' + EXT_MAX_POR_ZIP;
    /* Codex #578 (P1): sem lista de chaves aqui — o ZIP leva so o lote; o manifesto e o X-Chaves. */
    json(res, 200, Object.assign(base, { url_zip_saida: saida.length ? u('saida') : null, url_zip_entrada: entrada.length ? u('entrada') : null }));
    return true;
  }
  const _lerCorpo = () => new Promise((ok, falha) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > 2e6) falha(new Error('corpo grande demais')); }); req.on('end', () => ok(b)); req.on('error', falha); });
  if (p === '/ml-full/ext/vincular' || p === '/ml-full/ext/registrar') {
    if (req.method !== 'POST') { json(res, 405, { ok: false, erro: 'use POST' }); return true; }
    let dados = null;
    try { dados = JSON.parse((await _lerCorpo()) || '{}'); } catch (e) { dados = null; }
    if (!dados || typeof dados !== 'object') { json(res, 400, { ok: false, erro: 'JSON invalido' }); return true; }
    const empresa = _empExt(dados.empresa);
    if (!empresa) { json(res, 400, { ok: false, erro: 'empresa obrigatoria' }); return true; }
    if (!_habilitadaFull(empresa)) { json(res, 403, { ok: false, erro: 'empresa sem a capacidade ml-full no contrato-empresas.json' }); return true; }
    const idEmpresa = String(dados.idEmpresa || '').trim();
    if (!/^\d+$/.test(idEmpresa)) { json(res, 400, { ok: false, erro: 'idEmpresa obrigatorio (a conta do Bling da pagina do importador)' }); return true; }
    const vinc = _lerVinculo(empresa);
    if (p === '/ml-full/ext/vincular') {
      // o DONO confirmou na tela que esta conta do Bling e a desta empresa
      if (vinc && vinc !== idEmpresa) { json(res, 409, { ok: false, erro: 'conta_errada', idEmpresa_vinculado: vinc }); return true; }
      if (vinc === idEmpresa) { json(res, 200, { ok: true, empresa, vinculada: true, ja_estava: true }); return true; }
      if (!_gravarVinculo(empresa, idEmpresa)) { json(res, 500, { ok: false, erro: 'nao consegui gravar o vinculo da conta do Bling — tente de novo' }); return true; }
      json(res, 200, { ok: true, empresa, vinculada: true, idEmpresa });
      return true;
    }
    // registrar: so com vinculo CONFIRMADO e igual (nunca aprende conta aqui)
    if (!vinc) { json(res, 409, { ok: false, erro: 'sem_vinculo', mensagem: 'a conta do Bling desta empresa ainda nao foi confirmada' }); return true; }
    if (vinc !== idEmpresa) { json(res, 409, { ok: false, erro: 'conta_errada', idEmpresa_vinculado: vinc }); return true; }
    // so as que o Bling ACEITOU ou disse que JA TINHA (duplicada = presenca confirmada)
    const chaves = [].concat(Array.isArray(dados.importadas) ? dados.importadas : [], Array.isArray(dados.duplicadas) ? dados.duplicadas : []);
    const r = _arquivarChaves(empresa, chaves);
    json(res, 200, { ok: true, empresa, arquivadas: r.movidos, falhas: r.falhas, nao_achadas: r.nao_achadas });
    return true;
  }

  if (p === '/ml-full/sonda') {
    const empresa = _empresaCanonica(urlObj.searchParams.get('empresa') || 'amb');
    const cru = urlObj.searchParams.get('cru') === '1';
    const vendas = String(urlObj.searchParams.get('vendas') || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!MANAGERS[empresa]) { json(res, 400, { ok: false, erro: 'empresa deve ser amb, girassol ou good' }); return true; }
    if (!vendas.length) {
      json(res, 400, { ok: false, erro: 'passe &vendas=ID,ID (número da venda no ML; pode ser pack)', exemplo: '/ml-full/sonda?empresa=amb&vendas=2000018307797668&k=SUA_ADMIN_KEY' });
      return true;
    }

    let token;
    try { token = await garantirToken(empresa); }
    catch (e) { json(res, 200, { ok: false, erro: String(e.message || e) }); return true; }

    const passosMe = [];
    const rMe = await mlGet(token, ML_API + '/users/me');
    registrar(passosMe, 'users/me (uid da conta)', ML_API + '/users/me', rMe, cru);
    const me = jsonSeguro(rMe.texto) || {};
    if (!rMe.ok || !me.id) {
      json(res, 200, { ok: false, erro: rMe.transitorio ? 'ML instável agora (429/5xx) — rode de novo em ~1 min' : 'users/me falhou — corpo nos passos', passos: passosMe });
      return true;
    }

    const entradas = [];
    for (const v of vendas) {
      entradas.push(...await sondarVenda(token, me.id, empresa, v, cru));
      await sleep(400);
    }
    const resumo = {};
    for (const e of entradas) resumo[e.resultado] = (resumo[e.resultado] || 0) + 1;

    json(res, 200, {
      ok: true, versao: VERSAO, empresa, uid: me.id, apelido: me.nickname || null,
      resumo,
      aviso: entradas.some(e => e.resultado === 'transitorio_tente_de_novo')
        ? 'houve resposta transitória (429/5xx/timeout) — isso NÃO é "não existe"; rode a sonda de novo em ~1 min'
        : undefined,
      xmls_no_disco: listarArquivos(empresa).length,
      baixar_zip: 'https://mover-pedidos-aguardando-x-atendido.onrender.com/ml-full/zip?empresa=' + empresa + '&k=SUA_ADMIN_KEY',
      vendas: entradas,
    });
    return true;
  }

  /* FASE 1 DO MOTOR: varredura MANUAL por janela (cron só depois de validada).
     Gasta cota do Bling (1-2 GETs por nota nova) — rodar fora do horário do galpão. */
  /* 10/09 — SÉRIE ENCADEADA (pedido do dono): a janela de 7 dias faz o ML devolver
     429 no lote e cada rodada manual custava um URL editado à mão. Esta rota parte a
     janela em pedaços (padrão 2 dias), roda um DEPOIS do outro sozinha, respeitando o
     backoff de cada um, e ainda dá um respiro entre pedaços pra não competir com a
     operação pela cota. Uma URL só; o progresso sai em &status=1. */
  if (p === '/ml-full/varrer-serie') {
    const empresa = _empresaCanonica(urlObj.searchParams.get('empresa') || 'amb');
    if (!MANAGERS[empresa]) { json(res, 400, { ok: false, erro: 'empresa deve ser amb, girassol ou good' }); return true; }
    if (urlObj.searchParams.get('status') === '1') {
      const st = _serie[empresa] || _lerSerieDoDisco(empresa) || null;
      json(res, 200, { ok: true, versao: VERSAO, empresa, serie: st || 'nenhuma série rodada (nem nesta instância, nem no disco)', ...(_paradaPendente.has(empresa) ? { parada_ainda_nao_gravada: true } : {}) });
      return true;
    }
    if (urlObj.searchParams.get('parar') === '1') {   // b7
      json(res, 200, { versao: VERSAO, empresa, ...pararSerie(empresa) });
      return true;
    }
    const de = String(urlObj.searchParams.get('de') || '');
    const ate = String(urlObj.searchParams.get('ate') || '');
    if (!/^\d{8}$/.test(de) || !/^\d{8}$/.test(ate)) {
      json(res, 400, { ok: false, erro: 'passe &de=AAAAMMDD&ate=AAAAMMDD', exemplo: '/ml-full/varrer-serie?empresa=good&de=20260901&ate=20260930&k=SUA_ADMIN_KEY' });
      return true;
    }
    const passo = Math.max(1, Math.min(7, Number(urlObj.searchParams.get('passo')) || 2));
    const teto = Math.max(4, Math.min(200, Number(urlObj.searchParams.get('teto')) || 200));
    /* Codex #370 r2 (P2): respiro=0 é valor válido (desliga o intervalo entre pedaços) —
       "Number(...) || 60" trocava o zero explícito pelo padrão; só cai em 60 quando o
       parâmetro não veio ou é lixo. */
    const _respiroRaw = urlObj.searchParams.get('respiro');
    const _respiroNum = (_respiroRaw === null || _respiroRaw === '') ? 60 : Number(_respiroRaw);
    const respiroS = Math.max(0, Math.min(600, Number.isFinite(_respiroNum) ? _respiroNum : 60));
    // b6: o miolo virou iniciarSerie() — a retomada automatica no boot chama a mesma funcao, sem req/res
    const r = iniciarSerie(empresa, de, ate, { passo, teto, respiroS });
    json(res, r.ok ? 200 : (r.resultado === 'ja_ha_serie_em_andamento' ? 409 : 400), { versao: VERSAO, empresa, ...r });
    return true;
  }

  if (p === '/ml-full/varrer') {
    const empresa = _empresaCanonica(urlObj.searchParams.get('empresa') || 'amb');
    if (!MANAGERS[empresa]) { json(res, 400, { ok: false, erro: 'empresa deve ser amb, girassol ou good' }); return true; }
    const de = String(urlObj.searchParams.get('de') || '');
    const ate = String(urlObj.searchParams.get('ate') || '');
    if (!/^\d{8}$/.test(de) || !/^\d{8}$/.test(ate)) {
      json(res, 400, { ok: false, erro: 'passe &de=AAAAMMDD&ate=AAAAMMDD', exemplo: '/ml-full/varrer?empresa=amb&de=20260901&ate=20260907&k=SUA_ADMIN_KEY' });
      return true;
    }
    const dDe = dataValida(de);
    const dAte = dataValida(ate);
    if (!dDe || !dAte || dAte < dDe || (dAte - dDe) >= 7 * 86400000) {
      /* Codex #349 (P2): de/ate são datas INCLUSIVAS — 01→08 são 8 dias corridos e passava */
      json(res, 400, { ok: false, erro: 'janela inválida — no máximo 7 dias corridos, inclusive as pontas (cota do Bling)' });
      return true;
    }
    /* Codex #350 r3 + #352 r1: teto pequeno pina o cursor numa chave inconcluível —
       e a CANCELADA confirmada custa até 4 chamadas (filtro-ignorado no caminho:
       lista + detalhe errado + lista de canceladas + detalhe). Mínimo público: 4. */
    const teto = Math.max(4, Math.min(200, Number(urlObj.searchParams.get('teto')) || 60));
    /* Codex #350 r1: o token ML entra DENTRO do lock (o refresh do ML é de uso único —
       duas aquisições simultâneas podiam corromper a renovação antes mesmo da trava);
       e a recusa de concorrência sai como 409 de verdade, não 200. */
    const r = await varrerLote(empresa, de, ate, teto, { prazoMs: 75000 });   /* 27/12: a página não espera mais que isso; abrir de novo continua no mesmo pedido */
    json(res, r.resultado === 'ja_ha_varredura_em_andamento' ? 409 : 200, Object.assign({ versao: VERSAO, empresa }, r, r.ok ? {
      baixar_saida: 'https://mover-pedidos-aguardando-x-atendido.onrender.com/ml-full/zip?empresa=' + empresa + '&tipo=saida&k=SUA_ADMIN_KEY',
      baixar_entrada: 'https://mover-pedidos-aguardando-x-atendido.onrender.com/ml-full/zip?empresa=' + empresa + '&tipo=entrada&k=SUA_ADMIN_KEY',
    } : {}));
    return true;
  }

  if (p === '/ml-full/sonda-nota') {
    const empresa = _empresaCanonica(urlObj.searchParams.get('empresa') || 'amb');
    const cru = urlObj.searchParams.get('cru') === '1';
    const notas = String(urlObj.searchParams.get('notas') || '').split(',').map(x => x.trim()).filter(Boolean);
    if (!MANAGERS[empresa]) { json(res, 400, { ok: false, erro: 'empresa deve ser amb, girassol ou good' }); return true; }
    if (!notas.length) { json(res, 400, { ok: false, erro: 'passe &notas=ID,ID (id da nota no ML, ex.: 6888307616)' }); return true; }
    let token; try { token = await garantirToken(empresa); } catch (e) { json(res, 200, { ok: false, erro: String(e.message || e) }); return true; }
    const rMe = await mlGet(token, ML_API + '/users/me');
    const me = jsonSeguro(rMe.texto) || {};
    if (!rMe.ok || !me.id) { json(res, 200, { ok: false, erro: rMe.transitorio ? 'ML instável agora — rode de novo em ~1 min' : 'users/me falhou (HTTP ' + rMe.status + ')' }); return true; }
    const saida = [];
    for (const id of notas) { saida.push(await sondarNota(token, me.id, empresa, id, cru)); await sleep(400); }
    const resumo = {}; for (const e2 of saida) resumo[e2.resultado] = (resumo[e2.resultado] || 0) + 1;
    json(res, 200, { ok: true, versao: VERSAO, empresa, uid: me.id, resumo, notas: saida });
    return true;
  }

  /* Sonda do LOTE por período (b2) — a peça que o motor precisa provar antes do cron.
     &q= é a QUERYSTRING CRUA repassada ao ML (itera parâmetros sem redeploy: o erro do
     ML costuma nomear o que falta) e &caminho= troca o sufixo, sempre PRESO ao prefixo
     /users/{uid}/invoices/ — sonda, não proxy. Só leitura. */
  if (p === '/ml-full/sonda-lote') {
    const empresa = _empresaCanonica(urlObj.searchParams.get('empresa') || 'amb');
    if (!MANAGERS[empresa]) { json(res, 400, { ok: false, erro: 'empresa deve ser amb, girassol ou good' }); return true; }
    let token; try { token = await garantirToken(empresa); } catch (e) { json(res, 200, { ok: false, erro: String(e.message || e) }); return true; }
    const rMe = await mlGet(token, ML_API + '/users/me');
    const me = jsonSeguro(rMe.texto) || {};
    if (!rMe.ok || !me.id) { json(res, 200, { ok: false, erro: rMe.transitorio ? 'ML instável agora — rode de novo em ~1 min' : 'users/me falhou (HTTP ' + rMe.status + ')' }); return true; }
    const caminho = String(urlObj.searchParams.get('caminho') || '');
    const q = String(urlObj.searchParams.get('q') || '');
    /* 27/12: sem &caminho=, o que a API nova aceita (GET, só leitura) */
    const alvo = caminho ? urlDoLote(me.id, caminho, q) : urlDoProcesso(urlObj.searchParams.get('processos') === '1', urlObj.searchParams.get('processo'));
    if (!alvo.ok) { json(res, 400, { ok: false, erro: alvo.erro }); return true; }
    const url = alvo.url;
    const r = await mlGet(token, url);
    json(res, 200, {
      ok: true, versao: VERSAO, empresa, uid: me.id, url, status: r.status,
      transitorio: r.transitorio || undefined,
      corpo: String(r.texto || '').slice(0, 8000),
      dica: 'itere por &q= (querystring crua pro ML) e &caminho= (sufixo depois de /invoices/) — o erro do ML costuma nomear o parâmetro que falta; sem &caminho=: &processos=1 lista os processos do download em lote e &processo=<nome> mostra o que ele aceita',
    });
    return true;
  }

  /* SONDA-SITUAÇÃO (07/09): a lista GET /nfe?chaveAcesso= NÃO enxerga canceladas
     (provado com as 3795/3858, canceladas no Bling e invisíveis pra busca) — e a doc
     pública não publica o enum de situacao. Esta sonda varre situacao=1..12 com uma
     chave de cancelada CONHECIDA e revela qual código a torna visível; com o código
     na mão, o blingTemChave ganha a segunda consulta e canceladas presentes deixam
     de virar falso-ausente. 12 GETs com o ritmo da casa, uma vez, só leitura. */
  if (p === '/ml-full/sonda-situacao') {
    const empresa = _empresaCanonica(urlObj.searchParams.get('empresa') || 'amb');
    if (!MANAGERS[empresa]) { json(res, 400, { ok: false, erro: 'empresa deve ser amb, girassol ou good' }); return true; }
    const chave = String(urlObj.searchParams.get('chave') || '').trim();
    if (!/^\d{44}$/.test(chave)) { json(res, 400, { ok: false, erro: 'passe &chave= com os 44 dígitos de uma nota que você SABE estar cancelada no Bling' }); return true; }
    let tokenBling;
    try { tokenBling = await garantirTokenBling(empresa); }
    catch (e) { json(res, 200, { ok: false, erro: String(e.message || e) }); return true; }
    const resultados = [];
    for (let sit = 1; sit <= 12; sit++) {
      await sleep(350);
      let linha = { situacao: sit };
      try {
        const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 20000);
        let r, corpo;
        try {
          r = await _fetchRef.fn(BLING_BASE + '/nfe?chaveAcesso=' + chave + '&situacao=' + sit, { headers: { Authorization: 'Bearer ' + tokenBling, Accept: 'application/json' }, signal: ac.signal, timeout: 20000 });
          corpo = await r.text();
        } finally { clearTimeout(t); }
        const j = jsonSeguro(corpo);
        const arr = (j && Array.isArray(j.data)) ? j.data : null;
        linha.status = r.status;
        linha.itens = arr ? arr.length : null;
        /* Codex #351 r3: 200 com corpo ilegível não é sucesso — sem isto, contribuía
           pro veredito negativo conclusivo. */
        if (r.status === 200 && arr === null) linha.erro = 'corpo 200 ilegível';
        /* Codex #351 r2: TODOS os candidatos (até 3) são inspecionados — a nota certa pode
           vir em arr[1] com o filtro ignorado; falha do DETALHE conta como falha da linha;
           e a evidência definitiva do enum é o situacao DO DETALHE da nota confirmada
           (o filtro situacao também pode ser ignorado — chave batendo com sit errado não
           revela nada, mas ENTREGA a situação real, que é a resposta que queremos). */
        if (arr && arr.length) {
          for (const cand of arr.slice(0, 3)) {
            if (!cand || !cand.id) continue;
            await sleep(350);
            const ac2 = new AbortController(); const t2 = setTimeout(() => ac2.abort(), 20000);
            try {
              const r2 = await _fetchRef.fn(BLING_BASE + '/nfe/' + cand.id, { headers: { Authorization: 'Bearer ' + tokenBling, Accept: 'application/json' }, signal: ac2.signal, timeout: 20000 });
              const corpo2 = await r2.text();
              if (!r2 || r2.status !== 200) { linha.detalhe_falhou = 'HTTP ' + (r2 ? r2.status : 0); continue; }
              const det = jsonSeguro(corpo2);
              /* Codex #351 r4: detalhe 200 ILEGÍVEL é falha, não mismatch — senão viraria
                 negativo conclusivo com o detalhe quebrado. */
              if (!det || !det.data) { linha.detalhe_falhou = 'detalhe 200 ilegível'; continue; }
              const chaveDet = det.data.chaveAcesso ? String(det.data.chaveAcesso) : null;
              if (chaveDet === chave) {
                linha.chave_confirmada = true;
                linha.situacao_da_nota = det.data.situacao;
                linha.primeiro = { id: cand.id, numero: det.data.numero, serie: det.data.serie, situacao: det.data.situacao };
                break;
              }
            } catch (e) { linha.detalhe_falhou = String(e.message || e).slice(0, 80); } finally { clearTimeout(t2); }
          }
          if (!linha.chave_confirmada && !linha.detalhe_falhou) {
            /* Codex #351 r3: com mais de 3 candidatos, a chave pode estar além do corte —
               a linha vira INCONCLUSIVA (conta como falha), nunca negativo conclusivo. */
            if (arr.length > 3) linha.inconclusiva = 'lista com ' + arr.length + ' itens, só 3 inspecionados';
            else linha.filtro_ignorado = true;
          }
        }
      } catch (e) { linha.erro = String(e.message || e).slice(0, 120); }
      resultados.push(linha);
    }
    /* Codex #351 r2 — precedência epistemológica: positivo CONFIRMADO vale mesmo com
       falhas alheias (falha só impede o veredito NEGATIVO); reveladora exige o situacao
       do detalhe casando com o sit pedido; e a situação REAL da nota (do detalhe) sai
       na resposta ainda que nenhum filtro tenha funcionado — é ela a resposta final. */
    const falharam = resultados.filter(x => x.erro || x.status !== 200 || x.detalhe_falhou || x.inconclusiva).length;
    const reveladoras = resultados.filter(x => x.chave_confirmada === true && String(x.situacao_da_nota) === String(x.situacao)).map(x => x.situacao);
    const confirmadaQualquer = resultados.find(x => x.chave_confirmada === true);
    const situacaoReal = confirmadaQualquer ? confirmadaQualquer.situacao_da_nota : null;
    let veredito;
    if (reveladoras.length) {
      veredito = 'a(s) situação(ões) ' + reveladoras.join(', ') + ' revela(m) esta chave (detalhe confirmou chave E situação)'
        + (falharam ? ' — ' + falharam + ' outras consultas falharam, sem afetar o positivo' : '');
    } else if (situacaoReal != null) {
      veredito = 'a nota ESTÁ no Bling com situacao=' + situacaoReal + ' (detalhe confirmou a chave), mas nenhum filtro situacao pedido casou — o filtro parece ignorado; use situacao=' + situacaoReal + ' no conserto';
    } else if (falharam) {
      veredito = 'INCONCLUSIVO — ' + falharam + ' das consultas falharam (429/timeout/detalhe); rode de novo';
    } else {
      veredito = 'as 12 consultas e detalhes responderam e nenhuma revelou a chave — ou ela não está no Bling, ou o filtro combinado não funciona';
    }
    json(res, 200, {
      ok: true, versao: VERSAO, empresa, chave,
      veredito,
      situacao_real_da_nota: situacaoReal != null ? situacaoReal : undefined,
      consultas_falhas: falharam || undefined,
      resultados,
    });
    return true;
  }

  if (p === '/ml-full/zip') {
    const empresa = _empresaCanonica(urlObj.searchParams.get('empresa') || 'amb');
    if (!MANAGERS[empresa] && !_habilitadaFull(empresa)) { json(res, 400, { ok: false, erro: 'empresa desconhecida (nem amb/girassol/good, nem com ml-full no contrato)' }); return true; }
    const tipo = String(urlObj.searchParams.get('tipo') || 'saida').toLowerCase().trim();
    if (tipo !== 'saida' && tipo !== 'entrada' && tipo !== 'canceladas') { json(res, 400, { ok: false, erro: 'tipo deve ser saida, entrada ou canceladas' }); return true; }
    // b9: tipo=canceladas = os XMLs das canceladas do ML AUSENTES do Bling (pra contabilidade) — NAO e pra importar como nota valida
    const maxZip = Math.max(0, Math.min(EXT_MAX_POR_ZIP, parseInt(urlObj.searchParams.get('max') || '0', 10) || 0));   // b10: lote da extensao (0 = todos; Codex #578: teto EXT_MAX_POR_ZIP pro X-Chaves caber no header)
    let arquivos = tipo === 'canceladas'
      ? (() => { const pasta = path.join(DIR, 'canceladas-ausentes'); let ns = []; try { ns = fs.readdirSync(pasta); } catch (e) {}
          return ns.filter((n) => n.endsWith('.xml') && n.startsWith(empresa + '-')).map((n) => ({ arquivo: n, caminho: path.join(pasta, n) })); })()
      : _paraImportar(empresa, tipo);
    if (maxZip > 0 && tipo !== 'canceladas') arquivos = _filaExt(empresa, tipo).slice(0, maxZip);   // modo extensao: a mesma fila do estado (com chave), as mais antigas primeiro
    if (!arquivos.length) { json(res, 200, { ok: false, erro: 'nenhum XML de ' + tipo + ' salvo para ' + empresa + ' — rode /ml-full/varrer (ou a sonda) primeiro' }); return true; }
    const AdmZip = require('adm-zip');
    const zip = new AdmZip();
    for (const a of arquivos) zip.addLocalFile(a.caminho);
    const buf = zip.toBuffer();
    const hoje = new Date().toISOString().slice(0, 10);
    /* b10: X-Chaves = as chaves que estao NESTE ZIP (o lote pode ser parte da fila). A extensao
       registra exatamente essas quando o Bling aceita o lote — sem abrir o ZIP no navegador. */
    const chavesZip = [...new Set(arquivos.map((a) => a.chave || _chaveDe(a)).filter(Boolean))];
    const cab = {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="nf-ml-full-' + empresa + '-' + tipo + '-' + hoje + '.zip"',
      'Content-Length': buf.length,
    };
    /* Codex #578: so o lote limitado da extensao leva manifesto (<= EXT_MAX_POR_ZIP chaves, ~4,5 KB);
       o modo manual (todos) e as canceladas nao — o header crescia sem teto. */
    if (maxZip > 0 && tipo !== 'canceladas') { cab['X-Chaves'] = chavesZip.join(','); cab['Access-Control-Expose-Headers'] = 'X-Chaves'; }
    res.writeHead(200, cab);
    res.end(buf);
    return true;
  }

  if (p === '/ml-full/status') {
    const empresa = _empresaCanonica(urlObj.searchParams.get('empresa')) || null;
    json(res, 200, { ok: true, versao: VERSAO, dir: DIR, empresa: empresa || '(todas)', arquivos: listarArquivos(empresa, null) });
    return true;
  }

  return false;
}

/* 24/12/2026 — O ZIP DAS NOTAS DE UM PERÍODO, PRO DRE (lib/dre-notas-ml). O lote do ML traz as que ele emitiu (Full) e também as que o Bling emitiu e
   mandou pra ele: é a nota de toda venda do ML. SÓ LÊ o ML: não confere no Bling, não grava arquivo nem mexe na fila da importação. Divide a trava da
   varredura (o limite do ML é por conta). de/ate: AAAAMMDD.
     → { ok:true, buf, parcial: null | texto } | { ok:false, passa (tenta de novo), resultado, detalhe?, retryAfterS? } */
const atendeML = (empresa) => !!_managerML(_empresaCanonica(empresa));
/* 30/12/2026: `cte` = os CT-e do período no lugar das notas (lib/ml-lote-notas › baixarCte), pela mesma trava e com o mesmo jeito de responder */
async function notasDoPeriodo(empresaPedida, de, ate, cte) {
  const empresa = _empresaCanonica(empresaPedida);
  if (!_managerML(empresa)) return { ok: false, passa: false, resultado: 'empresa_sem_mercado_livre' };
  if (!dataValida(de) || !dataValida(ate) || de > ate) return { ok: false, passa: false, resultado: 'periodo_invalido' };
  if (_varrendo.has(empresa)) return { ok: false, passa: true, resultado: 'ja_ha_varredura_em_andamento' };
  _varrendo.add(empresa);
  try {
    const token = await garantirToken(empresa), rMe = await mlGet(token, ML_API + '/users/me'), me = jsonSeguro(rMe.texto) || {};
    if (!rMe.ok || !me.id) return { ok: false, passa: !!rMe.transitorio, resultado: 'erro_users_me_' + rMe.status };
    const renovar = async () => { const m = MANAGERS[empresa](); return m.renovarUmaVez ? m.renovarUmaVez() : m.garantirTokenML(); };
    const r = cte === true ? await _lote.baixarCte({ empresa, de, ate, token, renovar, prazoMs: 15 * 60000 }) : await _baixarLote(empresa, de, ate, token, { prazoMs: 15 * 60000 });   /* (roda no fundo: pode esperar mais) */
    return r.buf ? { ok: true, buf: r.buf, parcial: r.parcial } : { ok: false, passa: r.resultado === 'transitorio_tente_de_novo', resultado: r.resultado, detalhe: r.detalhe, retryAfterS: r.retryAfterS || null };
  } catch (e) { return { ok: false, passa: true, resultado: 'erro', detalhe: String((e && e.message) || e).slice(0, 200) }; }
  finally { _varrendo.delete(empresa); }
}

module.exports = {
  notasDoPeriodo, atendeML,   // 24/12: o DRE
  ctesDoPeriodo: (empresa, de, ate) => notasDoPeriodo(empresa, de, ate, true),   // 30/12: os CT-e, pro DRE
  ultimoLoteCte: (empresa) => _lote.ultimoCte(_empresaCanonica(empresa)),
  alertaRecusa,   // 27/12: a barra dos painéis
  notaNoBling,   // 28/12: a conferência do Magalu Full (lib/magalu-nf-conciliar)
  ultimoLote: (empresa) => _lote.ultimo(_empresaCanonica(empresa)),   // 27/12: quantas notas o último lote trouxe, e como o zip veio (a saúde do sistema)
  retomarSeriesInterrompidas,
  vigiaDiaria, vigiaEmpresas, vigiaSelecionar,   // b8: o index.js agenda a vigia diaria   // b6: o index.js chama alguns minutos apos o boot
  tratar, VERSAO,
  rotaDaToolbox,   // 29/12: o index.js deixa a pré-consulta (OPTIONS) destas rotas passar sem chave
  _interno: {
    sondarVenda, sondarUmaOrder, sondarNota, urlDoLote, urlDoProcesso, mlGet, extrairChave, garantirToken, listarArquivos,
    varrerLote, classificarEntradaZip, lerTpNF, blingTemChave, dataValida,
    _salvarSerie, _lerSerieDoDisco, _arqSerie,   // b5: a serie persistida (teste)
    iniciarSerie, retomarSeriesInterrompidas, pararSerie, _paradaPendente, _serieDeps, _serie, _pedacoFechado, _recusaDaConta, MAX_PASSADAS,   // b6: serie automatica (teste)
    EXC, _filaExt, _paraImportar, _resolverCancelada, resumoSerie,   // A082, A083 (teste) e a saúde do sistema
    vigiaDiaria, vigiaJanela, vigiaEmpresas, VIGIA_DIAS, reconciliarSalvas, _empresasDoFull, _empresaCanonica, garantirTokenBling, _reservaCanceladas, _arqRodizio, _proximaVezDoFundo, _fundoNegadoAte, _lerVigia, _salvarVigia,   // b8: vigia diaria (teste)
    _trocarBlingTokensParaTeste(m) { _blingTokensRef.map = m; },
    _trocarManagersMLParaTeste(m) { _mlManagersRef.map = m; },
    _limparCacheConfirmadasParaTeste() { _confirmadasNoBling.clear(); }, comPrazo,
    _trocarFetchParaTeste(f) { _fetchRef.fn = f; },
  },
};
