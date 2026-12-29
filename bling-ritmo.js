'use strict';
/* PORTEIRO DE RITMO DO BLING — a cota é POR CONTA (CNPJ), não por app: 3 req/s e
   120k/dia valem pra conta INTEIRA (módulos daqui + app de NF-e + Expedição, todos
   somados). Incidentes que motivaram: 03/09 (backfill daqui esgotou a cota e derrubou
   a bipagem da Expedição) e 08/09 (a Expedição sozinha passou de 16/s). O porteiro
   dá permissão ANTES da chamada, com balde de fichas POR CONTA e duas classes:
   'operacao' (bipagem/despacho — o estoquista está com o pacote na mão) tem reserva
   garantida; 'fundo' (backfill, varredura, cron) pega o resto.

   CONTRATO (combinado com o app de Expedição) — auth pelo header
   x-ritmo-key: <BLING_RITMO_KEY> em TODAS as chamadas (credencial DEDICADA do
   porteiro, nunca a ADMIN_KEY geral; ?k= na URL leva 400 — Codex #356 r2/r3):
     POST /bling-ritmo/permissao?conta=girassol&prioridade=operacao|fundo
       → 200 {"ok":true}                          pode chamar AGORA
       → 200 {"ok":false,"esperar_ms":250}        aguarde e peça de novo
       → 200 {"ok":false,"pausa_s":120,"motivo"}  429 recente: pausa global da conta
     POST /bling-ritmo/aviso-429?conta=girassol&retry_after_s=60
       quem levou 429 avisa — TODOS recuam juntos (escada 15s→30s→1m→2m→5m,
       Retry-After do Bling tem precedência quando informado)
       ?servico=nome&ficha=<ficha da permissao que originou a chamada> (opcionais): com a
       ficha o 429 e classificado pelo snapshot da admissao; sem ela, porteiro_folgado=null
     POST /bling-ritmo/aviso-ok?conta=girassol
       sucesso real no Bling (de permissão POSTERIOR ao 429) libera e zera a escada
     GET  /bling-ritmo/estado?conta=girassol
       visibilidade: fichas do segundo/janela, pausa, degrau, usadas no dia

   FALHAR ABERTO é responsabilidade do CLIENTE: se esta rota não responder em ~1s,
   use o ritmo local e siga — o porteiro nunca pode ser ponto único de falha da
   operação. A pausa/escada persiste em arquivo (sobrevive a restart do processo;
   deploy zera — degradação aceitável: o próximo 429 re-ensina).

   28/12/2026 (auditoria do Codex, A149 a A153):
     · o recuo é de cada CLASSE: quatro 429 do fundo faziam a 1ª pausa da operação ser de 15 s em vez de 1 s (o degrau era um só da conta), e um
       sucesso da operação zerava o recuo do fundo. A pausa da operação continua valendo pras duas;
     · `confirmar(conta, ficha)`: a vez conferida na hora de ENVIAR. Entre a permissão e a chamada pode passar a renovação do token; nesse
       meio-tempo a conta entra em pausa ou a vez vence — a ficha é devolvida (não conta na cota) e quem chama pede outra;
     · o Retry-After que vem como DATA (o HTTP permite os dois) vale como o que vem em segundos;
     · a gravação que falha aparece no estado (`disco`), é tentada de novo e deixa uma cópia na pasta temporária, que o reinício lê; arquivo que não
       dá pra ler deixa o FUNDO parado 2 minutos (não se sabe se havia pausa);
     · a contagem da conta e a por serviço viram o dia juntas (UTC), mesmo sem chamada nova e durante a pausa. */
const fs = require('fs');
const os = require('os');
const path = require('path');

/* Codex #356: taxa fracionária com contagem inteira arredondava pra CIMA (len<2.5
   admitia 3/s; len<0.5 admitia 1/s — o dobro do fundo e zero folga). A janela virou
   2s e os tetos, INTEIROS EXATOS: 5/2s = 2.5/s, reserva 4/2s = 2/s, fundo 1/2s. */
const JANELA_MS = 2000;
const TETO_JANELA = 5;             /* 2.5/s médios */
const TETO_FUNDO_JANELA = 1;       /* 0.5/s do FUNDO, contado à parte (uma operação por
                                      segundo não pode estrangular o fundo pra sempre) */
/* Codex #356 r2: média de 2.5/s em 2s ainda permitia 5 no MESMO segundo — o limite do
   Bling é instantâneo (3/s). Regra DUPLA: nunca mais que 3 em qualquer 1s deslizante,
   nunca mais que 5 em 2s. Burst máximo real: 3+2. */
const TETO_SEGUNDO = 3;
const ESCADA_PAUSA_S = [15, 30, 60, 120, 300];
/* 30/09 - A ESCADA CURTA, PRA OPERAÇÃO. O dono emitia 30 NFs de devolução na
   GOOD e levou meia hora: a esteira sai a ~14s/nota quando a conta está livre,
   mas cada 429 parava a conta 60s — 8 pausas em 12 minutos. A escada longa
   existe pra proteger a conta de rotina de FUNDO que martela; a operação (uma
   pessoa esperando na tela) precisa de recuo curto: 1s, 2s, 4s, 8s, 15s.
   Provado na Girassol, que usa exatamente isto no ritmo local e emitiu 64 NFs
   sem sentir. */
const ESCADA_OPERACAO_S = [1, 2, 4, 8, 15];
/* Codex #356: 120k/dia também é da conta — sem checar, o porteiro deixava esgotar.
   Fundo barra antes (reserva diária pro fim do dia ser da operação). */
const TETO_DIA_OPERACAO = 110000;
const TETO_DIA_FUNDO = 100000;
/* Codex #356: o render.yaml monta disco persistente em /data — estado no diretório
   da aplicação morria no deploy, contrariando a promessa de sobreviver a restart. */
const DIR_ESTADO = process.env.BLING_RITMO_DIR || (fs.existsSync('/data') ? '/data' : __dirname);
/* Codex #356 r7: diretório configurado que não existe fazia todo _persistir morrer em
   ENOENT engolido — a configurabilidade prometida virava perda silenciosa no restart. */
try { fs.mkdirSync(DIR_ESTADO, { recursive: true }); } catch (e) { /* já existe ou sem permissão — o catch do _persistir cobre */ }
const ARQ = path.join(DIR_ESTADO, 'bling-ritmo-estado.json');
/* a cópia de quando o disco recusa: noutra pasta, com o nome amarrado ao arquivo de verdade (dois processos de teste não se misturam) */
const ARQ_RESERVA = path.join(os.tmpdir(), 'bling-ritmo-reserva-' + require('crypto').createHash('sha1').update(ARQ).digest('hex').slice(0, 12) + '.json');
const PAUSA_SEM_LEITURA_MS = 2 * 60 * 1000;

const _contas = new Map(); /* conta → { fichas: [ts...], pausaAte: 0, degrau: 0, dia: 'aaaammdd', usadasDia: 0 } */
const _agoraRef = { fn: () => Date.now() }; /* injetável no teste */

/* Codex #356 r5: ficha única ENTRE restarts — sem o prefixo de boot, o processo novo
   reemitiria 'f1' e um sucesso atrasado do processo anterior casaria com a permissão
   nova, derrotando a correlação exata. */
const _bootId = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
let _serieFicha = 0;
/* o recuo de cada classe. `antiga` = 429 avisado sem dizer a prioridade (cliente que não atualizou): pausa os dois, e qualquer sucesso posterior zera */
const CLASSES = ['operacao', 'fundo', 'antiga'];
function _recuo(de) { const r = {}; for (const k of CLASSES) { const v = (de && de[k]) || {}; r[k] = { degrau: v.degrau || 0, ts429: v.ts429 || 0, tsDesce: v.tsDesce || 0, seq429: 0 }; } return r; }
const _degrauMaior = (c) => Math.max(...CLASSES.map((k) => c.recuo[k].degrau));
function _conta(nome) {
  if (!_contas.has(nome)) _contas.set(nome, { fichas: [], pausaAte: 0, pausaFundoAte: 0, recuo: _recuo(), dia: '', usadasDia: 0, fichasVivas: new Map() });
  const c = _contas.get(nome);
  if (!c.fichasVivas) c.fichasVivas = new Map();
  return c;
}

/* como está o registro no disco: `ok`, a última gravação inteira, e o erro se a última falhou */
const _disco = { ok: true, ultima: null, falhas: 0, falhou_em: null, erro: null, ao_iniciar: null };
let _refazer = null;
function _persistir() {
  const agora = _agoraRef.fn();
  const dump = { _salvo_em: agora };
  for (const [k, v] of _contas) dump[k] = { pausaAte: v.pausaAte, pausaFundoAte: v.pausaFundoAte || 0, recuo: v.recuo, dia: v.dia, usadasDia: v.usadasDia, tsUltimaPermissao: v.tsUltimaPermissao || 0 };   /* Codex #666: o relogio da descida vai junto (em `recuo`) */
  const txt = JSON.stringify(dump);
  try {
    /* Codex #356 r3: write atômico — morte no meio do writeFileSync truncava o arquivo
       e o restart 'sujo' recomeçava sem pausa nenhuma, exatamente quando mais importa. */
    fs.writeFileSync(ARQ + '.tmp', txt);
    fs.renameSync(ARQ + '.tmp', ARQ);
    if (!_disco.ok) { console.log('[bling-ritmo] o registro voltou a gravar'); try { fs.unlinkSync(ARQ_RESERVA); } catch (e) { /* não havia */ } }
    Object.assign(_disco, { ok: true, ultima: agora, falhas: 0, falhou_em: null, erro: null });
    if (_refazer) { clearTimeout(_refazer); _refazer = null; }
  } catch (e) {   /* nunca derruba o porteiro — mas aparece no estado, deixa a cópia e tenta de novo (5 s, 10 s… até 1 min) */
    if (_disco.ok) console.warn('[bling-ritmo] ✗ o registro da pausa não gravou (' + ((e && (e.code || e.message)) || e) + ') — tento de novo');
    _disco.ok = false; _disco.falhas++; _disco.falhou_em = agora; _disco.erro = String((e && (e.code || e.message)) || e).slice(0, 120);
    try { fs.writeFileSync(ARQ_RESERVA + '.tmp', txt); fs.renameSync(ARQ_RESERVA + '.tmp', ARQ_RESERVA); } catch (e2) { /* nem lá */ }
    if (!_refazer) { _refazer = setTimeout(() => { _refazer = null; _persistir(); }, Math.min(60000, 5000 * _disco.falhas)); if (_refazer.unref) _refazer.unref(); }
  }
}
/* um arquivo do registro → { dump } | { falta: true } | { erro } */
function _lerArquivo(arq) {
  let txt; try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { falta: true } : { erro: String((e && (e.code || e.message)) || e).slice(0, 120) }; }
  try { const d = JSON.parse(txt); return d && typeof d === 'object' && !Array.isArray(d) ? { dump: d } : { erro: 'conteúdo inesperado' }; } catch (e) { return { erro: 'arquivo cortado' }; }
}
function _carregar() {
  const boot = _agoraRef.fn();
  const p = _lerArquivo(ARQ), r = _lerArquivo(ARQ_RESERVA);
  const quando = (x) => (x.dump && Number(x.dump._salvo_em)) || 0;
  /* a cópia só existe enquanto o disco recusava: vale se é mais nova que o arquivo */
  const dump = r.dump && quando(r) >= quando(p) ? r.dump : p.dump;
  _disco.ao_iniciar = dump === r.dump && dump ? 'retomei da cópia: a gravação estava falhando quando o serviço reiniciou' + (p.erro ? ' (e o arquivo não abriu: ' + p.erro + ')' : '')
    : p.erro ? 'o registro não abriu (' + p.erro + '): não sei se havia pausa — o fundo espera ' + PAUSA_SEM_LEITURA_MS / 60000 + ' min' : null;
  if (_disco.ao_iniciar) console.warn('[bling-ritmo] ⚠️ ' + _disco.ao_iniciar);
  if (!dump) {
    if (p.erro) for (const id of Object.keys(require('./contrato-empresas.json').empresas)) { const c = _conta(id); c.pausaAte = Math.max(c.pausaAte, boot + JANELA_MS); c.pausaFundoAte = Math.max(c.pausaFundoAte || 0, boot + PAUSA_SEM_LEITURA_MS); }
    return;
  }
  if (quando({ dump })) _disco.ultima = quando({ dump });
  /* Codex #356 r5: as fichas da janela não sobrevivem ao restart, mas as chamadas
     pré-restart AINDA contam nas janelas do Bling — resfriamento de boot de uma
     janela (2s) por conta carregada elimina o burst combinado. */
  for (const [k, v] of Object.entries(dump)) {
    if (k.startsWith('_') || !v || typeof v !== 'object') continue;
    /* registro de antes (um degrau só pra conta): era quase sempre do fundo, e é lá que ele continua */
    const recuo = _recuo(v.recuo || { fundo: { degrau: v.degrau, ts429: v.ts429, tsDesce: v.tsDesce } });
    _contas.set(k, { fichas: [], pausaAte: Math.max(v.pausaAte || 0, boot + JANELA_MS), pausaFundoAte: v.pausaFundoAte || 0, recuo, dia: v.dia || '', usadasDia: v.usadasDia || 0, tsUltimaPermissao: v.tsUltimaPermissao || 0, fichasVivas: new Map() });
  }
}
_carregar();

function _diaDe(ts) { const d = new Date(ts); return d.toISOString().slice(0, 10); }

/* 09/10 (dono: 'descobre' quem consome a cota da Girassol): o porteiro passa a saber QUEM pede. Cada cliente manda
   ?servico=nome (opcional; sem ele, 'sem-nome'). Por conta e por dia: permissoes, negadas e 429 avisados por servico.
   E cada 429 guarda se o porteiro estava FOLGADO naquela hora (poucas fichas no ultimo segundo/janela): 429 com o
   porteiro folgado = alguem gastando a cota FORA do porteiro. So memoria (zera no restart); so leitura no /estado. */
function _servicoDe(nome) { const n = String(nome || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40); return n || 'sem-nome'; }
/* Codex #662: servico vem de cliente autenticado, sem lista — (1) '__proto__'/'constructor' num {} caem no
   Object.prototype (dicionario sem prototipo + hasOwnProperty); (2) cardinalidade ilimitada crescia ate o dia
   virar (teto de buckets; o excedente agrega em 'outros'). */
const MAX_SERVICOS = 50;
const _tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
/* rollover diario aplicado tambem na LEITURA (estado), nao so ao gravar. 28/12 (Codex A153): o total da conta vira AQUI, junto com o por serviço —
   ele só virava na permissão seguinte, depois da pausa, e a consulta mostrava o total de ontem com os serviços de hoje */
function _viraDia(c, agora) {
  const dia = _diaDe(agora);
  if (c.dia !== dia) { c.dia = dia; c.usadasDia = 0; }
  if (c.diaServicos !== dia) { c.diaServicos = dia; c.servicosDesde = new Date(agora).toISOString(); c.porServico = Object.create(null); c.ultimos429 = []; c.foraDoPorteiro = 0; c.avisos429SemFicha = 0; }
}
function _porServico(c, servico, agora) {
  _viraDia(c, agora);
  const k = (_tem(c.porServico, servico) || Object.keys(c.porServico).length < MAX_SERVICOS) ? servico : 'outros';
  if (!_tem(c.porServico, k)) c.porServico[k] = { permitidas: 0, negadas: 0, avisos_429: 0, ultimo: null, nome: k };
  return c.porServico[k];
}
function permissao(conta, prioridade, servicoNome) {
  const r = _permissao(conta, prioridade);
  try {
    const c = _conta(conta); const agora = _agoraRef.fn();
    const ps = _porServico(c, _servicoDe(servicoNome), agora);
    if (r && r.ok) { ps.permitidas++; const f = c.fichasVivas.get(r.ficha); if (f) f.servico = ps.nome; } else ps.negadas++;
    ps.ultimo = new Date(agora).toISOString();
  } catch (e) { /* contagem nunca atrapalha a permissao */ }
  return r;
}
/* até quando esta classe está parada: a operação só pela pausa dela; o fundo, pelas duas */
const _pausaDe = (c, prioridade) => (prioridade === 'operacao' ? c.pausaAte : Math.max(c.pausaAte, c.pausaFundoAte || 0));
function _permissao(conta, prioridade) {
  const c = _conta(conta);
  const agora = _agoraRef.fn();
  const diaAntes = c.dia;
  _viraDia(c, agora);
  if (c.dia !== diaAntes) _persistir();
  /* 30/09 - FUNDO NÃO PAUSA OPERAÇÃO. Um 429 tomado pelo índice de nomes
     (fundo) parava a esteira de emissão (operação) por 60s — "a operação
     sempre perde primeiro", ao pé da letra. Agora: 429 de FUNDO pausa só o
     fundo (pausaFundoAte); 429 de OPERAÇÃO pausa os dois (a conta está
     saturada de verdade). A operação só olha pausaAte; o fundo olha as duas. */
  const pausaQueVale = _pausaDe(c, prioridade);
  if (pausaQueVale > agora) {
    return { ok: false, pausa_s: Math.ceil((pausaQueVale - agora) / 1000), motivo: 'pausa global da conta (429 recente ou resfriamento de boot; degrau ' + _degrauMaior(c) + ')' };
  }
  const tetoDia = prioridade === 'operacao' ? TETO_DIA_OPERACAO : TETO_DIA_FUNDO;
  if (c.usadasDia >= tetoDia) {
    const meiaNoite = new Date(agora); meiaNoite.setUTCHours(24, 0, 0, 0);
    return { ok: false, pausa_s: Math.ceil((meiaNoite.getTime() - agora) / 1000), motivo: 'cota diária da conta (' + tetoDia + ') esgotada pra prioridade ' + prioridade };
  }
  c.fichas = c.fichas.filter(f => agora - f.ts < JANELA_MS);
  const noSegundo = c.fichas.filter(f => agora - f.ts < 1000);
  const doFundo = c.fichas.filter(f => f.pri === 'fundo');
  /* fundo tem cota PRÓPRIA (contada à parte — Codex #356 r2: comparar o fundo com as
     fichas totais deixava 1 operação a cada 2s estrangular o fundo indefinidamente),
     e AMBOS respeitam o teto instantâneo do segundo e o total da janela. */
  const cabeClasse = prioridade === 'operacao' ? c.fichas.length < TETO_JANELA : doFundo.length < TETO_FUNDO_JANELA;
  if (cabeClasse && noSegundo.length < TETO_SEGUNDO && c.fichas.length < TETO_JANELA) {
    const ficha = _bootId + '-' + (++_serieFicha);
    c.fichas.push({ ts: agora, pri: prioridade, ficha });
    c.usadasDia++;
    c.tsUltimaPermissao = agora;
    /* Codex #356 r4: sucesso precisa CORRELACIONAR com a permissão que o gerou — o
       cheque só-por-timestamps da conta aceitava ok de pedido pré-429 lento chegando
       depois de uma permissão nova. A permissão emite FICHA; o aviso-ok a devolve. */
    /* Codex #538: no MESMO ms do 429 o ts empata — a ordem vem da série. */
    /* Codex #662: snapshot do porteiro NA ADMISSAO — o 429 chega segundos depois e amostrar nessa hora marcava
       'folgado' uma chamada admitida com o porteiro cheio. aviso-429 com a ficha classifica por este snapshot. */
    c.fichasVivas.set(ficha, { ts: agora, seq: _serieFicha, pri: prioridade === 'operacao' ? 'operacao' : 'fundo', dia: c.dia, snapSeg: noSegundo.length + 1, snapJanela: c.fichas.length });
    if (c.fichasVivas.size > 500) { const k1 = c.fichasVivas.keys().next().value; c.fichasVivas.delete(k1); }
    /* Codex #356 r4: usadasDia só persistia em 429/ok — restart no meio esquecia
       chamadas que o Bling contou; persistência com throttle (a cada 20). */
    if (c.usadasDia % 20 === 0) _persistir();
    return { ok: true, ficha };
  }
  const maisAntiga = noSegundo.length >= TETO_SEGUNDO ? (noSegundo[0].ts + 1000) : (c.fichas.length ? c.fichas[0].ts + JANELA_MS : agora + 200);
  return { ok: false, esperar_ms: Math.max(50, maisAntiga - agora) };
}

/* 10/10 (dono: Girassol com degrau 4 = pausa de fundo de 5 min a cada 429): o degrau SO zerava com aviso-ok COM ficha,
   e cliente que avisa sem ficha (o Devolucoes) era ignorado — sem descida pelo tempo, a conta ficava no degrau maximo
   PRA SEMPRE (e o degrau e persistido em disco). Agora ele desce 1 degrau a cada 10 min sem 429 (o aviso-ok com ficha
   continua zerando na hora). */
const DESCE_DEGRAU_MS = 10 * 60 * 1000;
function _decairDegrau(conta, agora) { for (const k of CLASSES) _decair(conta.recuo[k], agora); }
function _decair(c, agora) {
  // relogio PROPRIO da descida (tsDesce): o ts429 fica intacto — o aviso-ok com ficha usa ele pra saber se a permissao e
  // anterior ao ultimo 429. Estado antigo (sem tsDesce) parte do ts429.
  const ref = c.tsDesce || c.ts429;
  if (!c.degrau || !ref) return;
  const passos = Math.floor((agora - ref) / DESCE_DEGRAU_MS);
  if (passos <= 0) return;
  c.degrau = Math.max(0, c.degrau - passos);
  c.tsDesce = ref + passos * DESCE_DEGRAU_MS;   // nao desce de novo pelo mesmo tempo
  _persistir();   // Codex #666: degrau descido + relogio da descida no disco (reinicio nao desconta o mesmo tempo 2x)
}
/* 28/12 (Codex A151): o cabeçalho Retry-After vem em segundos ou como data HTTP ("Tue, 29 Dec 2026 01:05:00 GMT"); o `Number` jogava a data fora e a
   conta voltava antes da hora. Vazio ou torto → NaN, data que já passou → negativo: nos dois vale a escada */
function _segundosDoRetryAfter(v, agora) {
  const t = String(v == null ? '' : v).trim();
  if (t === '') return NaN;
  const n = Number(t);
  if (!Number.isNaN(n)) return n;
  const data = /[a-z]{3}/i.test(t) || /^\d{4}-\d{2}-\d{2}T/.test(t) ? Date.parse(t) : NaN;
  return Math.ceil((data - agora) / 1000);   /* a que já passou dá negativo: quem chama só aceita acima de zero */
}
function aviso429(conta, retryAfterS, prioridade, servicoNome, ficha) {
  try {
    const c0 = _conta(conta); const ag0 = _agoraRef.fn();
    const ps0 = _porServico(c0, _servicoDe(servicoNome), ag0);
    const servico = ps0.nome;
    /* Codex #662: classifica pelo snapshot da PERMISSAO que originou a chamada (ficha). Sem ficha (ou ficha
       expirada/de outro boot) nao da pra saber -> porteiro_folgado null, fora da contagem de evidencia. */
    const fv = ficha ? c0.fichasVivas.get(String(ficha)) : undefined;
    const noSeg = fv && fv.snapSeg !== undefined ? fv.snapSeg : null;
    const naJanela = fv && fv.snapJanela !== undefined ? fv.snapJanela : null;
    const folgado = noSeg === null ? null : (noSeg < TETO_SEGUNDO && naJanela < TETO_JANELA / 2);   // o porteiro nao estava no limite
    ps0.avisos_429++;
    if (folgado === true) c0.foraDoPorteiro = (c0.foraDoPorteiro || 0) + 1;
    if (folgado === null) c0.avisos429SemFicha = (c0.avisos429SemFicha || 0) + 1;
    c0.ultimos429 = (c0.ultimos429 || []).concat([{ em: new Date(ag0).toISOString(), servico, prioridade: prioridade || null, fichas_no_segundo: noSeg, fichas_na_janela: naJanela, porteiro_folgado: folgado }]).slice(-20);
  } catch (e) { /* contagem nunca atrapalha o aviso */ }
  const c = _conta(conta);
  const agora = _agoraRef.fn();
  /* 30/09 - quem avisou decide a escada E o alvo da pausa. Sem prioridade
     (cliente antigo), vale o comportamento de antes: escada longa, pausa nos dois. */
  const ehOperacao = prioridade === 'operacao';
  const tabela = ehOperacao ? ESCADA_OPERACAO_S : ESCADA_PAUSA_S;
  _decairDegrau(c, agora);   // 10/10: o degrau desce com o tempo sem 429
  const rec = c.recuo[ehOperacao ? 'operacao' : prioridade === 'fundo' ? 'fundo' : 'antiga'];   /* 28/12 (Codex A150): o degrau é da classe */
  const escada = tabela[Math.min(rec.degrau, tabela.length - 1)];
  /* Codex #356 r4: Retry-After não-finito (Infinity/NaN de cliente bugado) travava a
     conta PRA SEMPRE (toda permissão negada, todo ok ignorado como durante-pausa).
     Só finito, com teto de 1h. */
  const ra = _segundosDoRetryAfter(retryAfterS, agora);
  const pausaS = (Number.isFinite(ra) && ra > 0) ? Math.min(Math.max(ra, 5), 3600) : escada;
  rec.degrau = Math.min(rec.degrau + 1, tabela.length - 1);
  rec.ts429 = agora;
  rec.tsDesce = agora;   // 10/10: a descida do degrau recomeca a contar a cada 429
  rec.seq429 = _serieFicha; /* fichas com seq <= isto foram emitidas ANTES deste 429 */
  /* Codex #356: aviso posterior NUNCA encurta pausa ativa — um Retry-After de 300s
     seguido de um 429 sem header mantinha só o degrau curto e liberava cedo demais. */
  /* 429 de FUNDO pausa só o fundo; de OPERAÇÃO (ou sem prioridade) pausa os dois. */
  if (prioridade === 'fundo') {
    c.pausaFundoAte = Math.max(c.pausaFundoAte || 0, agora + pausaS * 1000);
  } else {
    c.pausaAte = Math.max(c.pausaAte, agora + pausaS * 1000);
  }
  _persistir();
  const ate = prioridade === 'fundo' ? c.pausaFundoAte : c.pausaAte;
  return { ok: true, pausa_s: Math.ceil((ate - agora) / 1000), degrau: rec.degrau, alvo: prioridade === 'fundo' ? 'fundo' : 'todos' };
}

/* 28/12 (Codex A149) — a vez ainda vale? Chamada por quem vai enviar, IMEDIATAMENTE antes (sem await no meio). Não vale mais = a conta entrou em pausa
   pra esta classe, ou a ficha saiu há 1 s ou mais (já não conta no segundo do Bling). A que não vale é DEVOLVIDA: sai da janela, do total do dia e do
   serviço — a chamada não saiu —, e quem chama pede outra. `soPausa`: só a pausa barra (quem demora sempre mais de 1 s não fica pedindo pra sempre).
   Ficha que este processo não conhece: vale (o porteiro nunca segura por não saber). */
function confirmar(conta, ficha, opcoes) {
  const c = _conta(conta), agora = _agoraRef.fn(), f = c.fichasVivas.get(String(ficha));
  if (!f) return { ok: true };
  const pausa = _pausaDe(c, f.pri), parada = pausa > agora, venceu = agora - f.ts >= 1000 && !(opcoes && opcoes.soPausa);
  if (!parada && !venceu) return { ok: true };
  devolver(conta, ficha);
  return { ok: false, motivo: parada ? 'a conta entrou em pausa' : 'a vez venceu', pausa_s: parada ? Math.ceil((pausa - agora) / 1000) : 0 };
}
/* a chamada desta ficha não vai sair (cancelada, sem token): a vez volta */
function devolver(conta, ficha) {
  const c = _conta(conta), id = String(ficha), f = c.fichasVivas.get(id);
  if (!f) return false;
  c.fichasVivas.delete(id);
  c.fichas = c.fichas.filter((x) => x.ficha !== id);
  if (c.dia === f.dia && c.usadasDia > 0) c.usadasDia--;
  const ps = c.diaServicos === f.dia && c.porServico && f.servico && _tem(c.porServico, f.servico) ? c.porServico[f.servico] : null;
  if (ps && ps.permitidas > 0) { ps.permitidas--; ps.devolvidas = (ps.devolvidas || 0) + 1; }
  return true;
}

function avisoOk(conta, ficha) {
  const c = _conta(conta);
  /* Codex #356 r4+r5: a correlação exata exige a FICHA — o caminho de compatibilidade
     sem ela mantinha vivo o furo do sucesso pré-429 atrasado, então morreu: aviso-ok
     sem ficha é ignorado com instrução. Só zera se a permissão DAQUELA ficha saiu
     depois do último 429. */
  if (!ficha) return { ok: true, ignorado: true, motivo: 'ficha obrigatória — mande a ficha devolvida pela permissão que teve o sucesso' };
  const f = c.fichasVivas.get(String(ficha));
  if (f === undefined) return { ok: true, ignorado: true, motivo: 'ficha desconhecida, expirada ou de processo anterior' };
  c.fichasVivas.delete(String(ficha));
  /* 28/12 (Codex A150): o sucesso fala da CLASSE dele (e do aviso antigo, sem prioridade). O da operação não zera o recuo do fundo, e um 429 do fundo
     não faz o sucesso da operação ser ignorado */
  const depois = (k) => { const r = c.recuo[k]; return !(r.ts429 && (f.ts < r.ts429 || (f.ts === r.ts429 && f.seq <= (r.seq429 || 0)))); };
  if (!depois(f.pri) || !depois('antiga')) return { ok: true, ignorado: true, motivo: 'a permissão desta ficha é anterior ao último 429' };
  c.recuo[f.pri].degrau = 0; c.recuo.antiga.degrau = 0;
  if (depois('operacao')) c.pausaAte = 0;
  _persistir();
  return { ok: true };
}

function estado(conta) {
  const c = _conta(conta);
  const agora = _agoraRef.fn();
  _decairDegrau(c, agora);   // 10/10
  _viraDia(c, agora);   // Codex #662: nao devolver contagem de ontem como se fosse de hoje
  return {
    ok: true, conta,
    fichas_na_janela: c.fichas.filter(f => agora - f.ts < JANELA_MS).length,
    fichas_no_segundo: c.fichas.filter(f => agora - f.ts < 1000).length,
    janela_ms: JANELA_MS, teto_janela: TETO_JANELA, teto_fundo_janela: TETO_FUNDO_JANELA,
    teto_dia_operacao: TETO_DIA_OPERACAO, teto_dia_fundo: TETO_DIA_FUNDO,
    pausa_s: c.pausaAte > agora ? Math.ceil((c.pausaAte - agora) / 1000) : 0,
    pausa_fundo_s: (c.pausaFundoAte || 0) > agora ? Math.ceil((c.pausaFundoAte - agora) / 1000) : 0,   // 30/09
    degrau: _degrauMaior(c), degrau_operacao: c.recuo.operacao.degrau, degrau_fundo: c.recuo.fundo.degrau,   // 28/12: cada classe tem o seu (`degrau` = o maior)
    usadas_no_dia: c.usadasDia, dia: c.dia || null, fuso_do_dia: 'UTC (vira às 21h de Brasília)',
    /* 28/12 (Codex A152): o registro da pausa no disco — sem ele, um reinício volta sem saber da pausa */
    disco: { ok: _disco.ok, ultima_gravacao: _disco.ultima ? new Date(_disco.ultima).toISOString() : null, idade_s: _disco.ultima ? Math.max(0, Math.round((agora - _disco.ultima) / 1000)) : null, falhas_seguidas: _disco.falhas, erro: _disco.erro, ao_iniciar: _disco.ao_iniciar },
    // 09/10 - quem consome: por servico (hoje), 429 com o porteiro FOLGADO (sinal de consumo fora dele) e os ultimos 429
    por_servico_desde: c.servicosDesde || null,   // o por serviço é só da memória: depois de um reinício conta desde ele
    por_servico: { ...c.porServico },   // spread cria propriedade propria ("__proto__" incluso)
    avisos_429_com_porteiro_folgado: c.foraDoPorteiro || 0,
    avisos_429_sem_ficha: c.avisos429SemFicha || 0,   // sem ficha nao da pra classificar
    max_servicos: MAX_SERVICOS,
    ultimos_429: c.ultimos429 || [],
    leia: 'por_servico = quem pediu vez hoje; 429 com o porteiro folgado = a conta estourou SEM o porteiro estar no limite -> alguem gasta a cota por fora do porteiro',
  };
}

/* Codex #356 r5+r6: a conta do balde é o ID CANÔNICO do contrato de empresas — 'amb'
   e 'ambtotal' são o MESMO CNPJ e precisam do MESMO balde (dois baldes = 6/s na
   mesma conta, o dobro do limite; rejeitar o canônico jogaria o cliente fail-open
   pra fora da coordenação). Qualquer alias do contrato entra; o balde é um só. */
const _CONTRATO = require('./contrato-empresas.json');
function contaCanonica(nome) {
  const n = String(nome || '').toLowerCase().trim();
  for (const [id, e] of Object.entries(_CONTRATO.empresas)) {
    if ((e.aliases || []).some(a => String(a).toLowerCase().trim() === n)) return id;
  }
  return null;
}

async function tratar(req, res, urlObj, json) {
  const p = urlObj.pathname;
  if (!p.startsWith('/bling-ritmo/')) return false;
  /* Codex #356 r2+r3: ?k= na URL é o P0 conhecido, e compartilhar a ADMIN_KEY geral
     com a Expedição expandiria um comprometimento de lá pra TODAS as rotas
     administrativas daqui. Credencial DEDICADA do porteiro (BLING_RITMO_KEY) pelo
     header x-ritmo-key; sem a env a rota nasce DESLIGADA (503); ?k= leva 400. */
  if (urlObj.searchParams.get('k')) { json(res, 400, { ok: false, erro: 'credencial na URL não é aceita nesta rota — use o header x-ritmo-key' }); return true; }
  const CHAVE = process.env.BLING_RITMO_KEY || '';
  if (!CHAVE) { json(res, 503, { ok: false, erro: 'porteiro desligado — configure BLING_RITMO_KEY no serviço (chave dedicada, não a ADMIN_KEY)' }); return true; }
  if (req.headers['x-ritmo-key'] !== CHAVE) { json(res, 404, { error: 'not found', path: p }); return true; }
  const conta = contaCanonica(urlObj.searchParams.get('conta'));
  if (!conta) { json(res, 400, { ok: false, erro: 'conta fora do contrato de empresas (a cota do Bling é por CNPJ) — use um id canônico ou alias do contrato: ' + Object.entries(_CONTRATO.empresas).map(([i, e]) => e.aliases.join('/')).join(', ') }); return true; }
  if (p === '/bling-ritmo/permissao' && req.method === 'POST') {
    const pri = urlObj.searchParams.get('prioridade') === 'operacao' ? 'operacao' : 'fundo';
    json(res, 200, permissao(conta, pri, urlObj.searchParams.get('servico'))); return true;
  }
  if (p === '/bling-ritmo/aviso-429' && req.method === 'POST') {
    /* 30/09 - `prioridade` e opcional: cliente antigo nao manda, e cai no comportamento
       de antes (escada longa, pausa nos dois). Cliente novo manda operacao|fundo. */
    const pri = String(urlObj.searchParams.get('prioridade') || '').trim().toLowerCase();
    json(res, 200, aviso429(conta, urlObj.searchParams.get('retry_after_s'),
      (pri === 'operacao' || pri === 'fundo') ? pri : undefined, urlObj.searchParams.get('servico'), urlObj.searchParams.get('ficha')));
    return true;
  }
  if (p === '/bling-ritmo/aviso-ok' && req.method === 'POST') { json(res, 200, avisoOk(conta, urlObj.searchParams.get('ficha'))); return true; }
  if (p === '/bling-ritmo/estado' && req.method === 'GET') { json(res, 200, estado(conta)); return true; }
  json(res, 404, { ok: false, erro: 'rotas: POST permissao | POST aviso-429 | POST aviso-ok | GET estado' });
  return true;
}

module.exports = {
  tratar,
  _interno: { permissao, confirmar, devolver, aviso429, avisoOk, estado, contaCanonica, _agoraRef, _contas, ARQ, ARQ_RESERVA, PAUSA_SEM_LEITURA_MS, _carregar, _persistir, _disco },
};
