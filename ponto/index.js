'use strict';

/**
 * Módulo Ponto — registro de ponto por celular (geolocalização, trava de almoço,
 * relatório de horas extras, lançamentos e login do funcionário por email+senha).
 *
 * Padrão igual aos outros módulos: exporta routes(readBody) -> handle(req,res,urlObj).
 * Serve frontend em /ponto/ (funcionário) e /ponto/admin.html (gestor).
 * Banco: Supabase próprio (REST), via variáveis PONTO_*.
 *
 * Variáveis de ambiente no Render:
 *   PONTO_SUPABASE_URL          (Project Settings > API)
 *   PONTO_SUPABASE_SERVICE_KEY  (service_role — secret)
 *   PONTO_ADMIN_TOKEN           (senha do painel admin; sem ela o admin fica FECHADO — 01/12)
 *   PONTO_SESSION_SECRET        (opcional; se não setar, usa o PONTO_ADMIN_TOKEN)
 *
 * Não tem cron nem dependência nova (usa node-fetch + crypto nativo).
 */

const fs     = require('fs');
const FREIO_GESTOR = require('../lib/http/freio-login').criar('ponto-gestor', { porAparelho: 10, porNome: Infinity });
const FREIO_LOGIN = require('../lib/http/freio-login').criar('ponto');   /* 26/12: o limite de senhas erradas */
const path   = require('path');
const crypto = require('crypto');
const fetch  = require('node-fetch');
const http   = require('http');
const https  = require('https');

// IPv6 está morto nesta instância (ENETUNREACH). Forçamos IPv4 direto no agent
// — é a config que o /ponto/diag provou funcionar (Supabase respondeu 401 por
// IPv4). Sem keepAlive de propósito: evita reusar socket que a Cloudflare fecha.
const _httpAgent  = new http.Agent({  family: 4 });
const _httpsAgent = new https.Agent({ family: 4 });
const _agent = (u) => (String(u).startsWith('https') ? _httpsAgent : _httpAgent);

// Wrapper com retry: repete em erro de rede (Premature close, ECONNRESET,
// socket hang up, timeout) e em 5xx, com pequeno backoff. Mantém o app de pé
// quando a Supabase/rede dá uma piscada — essencial p/ rodar desassistido.
/* 15/12/2026 (Codex A182): a repetição tratava POST como leitura — o banco gravava, a resposta se perdia e a 2ª tentativa
   gravava DE NOVO (batida, solicitação, aprovação em dobro). Agora: GET, PATCH e DELETE (o mesmo efeito se repetidos) seguem
   repetindo; o POST só repete quando a conexão NEM CHEGOU a abrir (o pedido não saiu) — ou quando quem chama diz que ele é
   idempotente (o upsert que ignora o que já existe). 5xx num POST não repete: o banco pode ter gravado. */
const _NUNCA_SAIU = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH']);
async function sbFetch(url, opts = {}, tentativas = 3){
  let ultimoErro;
  const { _idempotente, ...o } = opts;
  const repete = String(o.method || 'GET').toUpperCase() !== 'POST' || !!_idempotente;
  for (let i = 0; i < tentativas; i++){
    try {
      const r = await fetch(url, { agent: _agent(url), timeout: 15000, ...o });
      if (repete && r.status >= 500 && r.status < 600 && i < tentativas - 1){
        await new Promise(s => setTimeout(s, 400 * (i + 1)));
        continue;
      }
      return r;
    } catch (e){
      ultimoErro = e;
      if (!(repete || (e && _NUNCA_SAIU.has(e.code)))) throw e;
      if (i < tentativas - 1) await new Promise(s => setTimeout(s, 400 * (i + 1)));
    }
  }
  throw ultimoErro;
}

/* 11/12/2026 — a versão é AUTOMÁTICA (lib/versao-automatica, o padrão do repositório — ninguém sobe número): o back é a hora do
   deploy dos arquivos do servidor do ponto; o front, a das telas (public/ponto), que entra no lugar de {{VERSAO_FRONT}} quando a
   tela é servida. A tela velha em cache mostra a hora dela — diferente da do back. */
const VA = require('../lib/versao-automatica');
const VERSAO_BACK    = 'back ' + VA.criar({ raiz: path.join(__dirname, '..'), pastas: [['ponto', /\.js$/]] }).texto;
const VERSAO_FRONT   = 'front ' + VA.criar({ raiz: path.join(__dirname, '..'), pastas: [['public/ponto', /\.html$/]] }).texto;

/* 01/12 (varredura de segurança): sem PONTO_ADMIN_TOKEN o painel admin abria com a senha padrão que estava escrita AQUI
   — e este código é público no GitHub. Agora, sem a env, o admin fica FECHADO (adminOk e o login recusam tudo, inclusive
   token vazio). E a assinatura das sessões (e a semente da foto, que cai nela) não pode virar um valor conhecido: sem
   segredo configurado, sorteia um por boot — as sessões vencem a cada reinício até alguém configurar as envs. */
const ADMIN_TOKEN    = process.env.PONTO_ADMIN_TOKEN || '';
const SESSION_SECRET = process.env.PONTO_SESSION_SECRET || ADMIN_TOKEN || crypto.randomBytes(32).toString('hex');
const SB_URL = (process.env.PONTO_SUPABASE_URL || '').replace(/\/+$/, '');
const SB_KEY = process.env.PONTO_SUPABASE_SERVICE_KEY || '';

// Foto aleatória (anti-GPS falso). Probabilidade por tipo de batida.
const FOTO_PROB_ENTRADA = parseFloat(process.env.PONTO_FOTO_PROB_ENTRADA || '0.6');
const FOTO_PROB_OUTROS  = parseFloat(process.env.PONTO_FOTO_PROB_OUTROS  || '0.25');
const FOTO_SEED = process.env.PONTO_FOTO_SEED || SESSION_SECRET;
const FOTO_MAX_BYTES = 350 * 1024; // teto da foto recebida (~350KB)

/* 15/11 (auditoria do Codex, P1 nº 1) — A FOTO DA BATIDA É VALIDADA DE VERDADE NO SERVIDOR. Antes bastava começar com
   "data:image" e caber no teto: um texto como `data:image/x" onerror="…` era guardado e o painel do gestor o interpolava
   em HTML — conteúdo do funcionário executando na tela do gestor (com o token do gestor ao alcance). Agora só entra o que é
   imagem raster de verdade: data URI base64 de JPEG/PNG/WEBP, decodificado, com a assinatura do formato nos primeiros
   bytes. Vale na ENTRADA (bater-ponto) e na SAÍDA (/admin/foto: o que já estiver guardado e não passar NÃO é servido). */
const FOTO_RE = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
function fotoValida(s){
  if(typeof s!=='string' || s.length>FOTO_MAX_BYTES) return false;
  const m=FOTO_RE.exec(s); if(!m) return false;
  let buf; try{ buf=Buffer.from(m[2],'base64'); }catch(e){ return false; }
  if(!buf || buf.length<12) return false;
  const tipo=m[1]==='jpg'?'jpeg':m[1];
  if(tipo==='jpeg') return buf[0]===0xFF && buf[1]===0xD8 && buf[2]===0xFF;
  if(tipo==='png')  return buf.slice(0,8).equals(Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]));
  if(tipo==='webp') return buf.slice(0,4).toString('latin1')==='RIFF' && buf.slice(8,12).toString('latin1')==='WEBP';
  return false;
}

/* 15/11 (auditoria do Codex, P1 nº 2) — o CONVITE do primeiro acesso (ponto/ponto-convites.js): a senha só nasce com o
   código que o gestor recebe ao cadastrar/resetar. Disco persistente do serviço. */
const CONVITES_FILE = path.join(process.env.PONTO_DATA_DIR || '/data/ponto', '_convites.json');
const convites = require('./ponto-convites').criar({ arquivo: CONVITES_FILE });
/* 15/12/2026 — A ESCALA 5x2 (o documento do dono, vigência 16/12/2026): o que estava programado em cada dia e a apuração dele
   (ponto/ponto-escala-5x2.js). Só vale de 16/12 em diante e só pra quem está na lista dela — o resto segue o cálculo de
   sempre. A configuração (folgas, feriados, expedientes especiais) fica no disco do serviço, com histórico. */
const ESCALA_5X2 = require('./ponto-escala-5x2');
const _dirPonto = process.env.PONTO_DATA_DIR || '/data/ponto';
const escala5x2 = ESCALA_5X2.criar({ arquivo: path.join(_dirPonto, '_escala-5x2.json'), historico: path.join(_dirPonto, '_escala-5x2-historico.jsonl') });
/* 26/12/2026 (Codex A189) — editar ou excluir a escala de hoje não refaz os meses que já passaram (ponto/ponto-escalas.js) */
const escalasFixas = require('./ponto-escalas').criar({ banco: { get: (q) => sbGet(q), insert: (...a) => sbInsert(...a), patch: (...a) => sbPatch(...a), del: (...a) => sbDelete(...a) }, arquivo: path.join(_dirPonto, '_escalas-guardadas.json'), hoje: () => dataSP() });
/* 15/12/2026 — A TROCA DE FOLGAS entre os funcionários (ponto/ponto-trocas.js; as rotas em ponto-trocas-rotas.js): as trocas
   efetivadas entram na escala vigente (escala5x2.programa) — a apuração, as faltas, o espelho e o relatório seguem sozinhos */
const trocasFolga = require('./ponto-trocas').criar({ arquivo: path.join(_dirPonto, '_trocas-folga.json'), escala: escala5x2,
  /* as batidas e os lançamentos dos envolvidos nas datas — o que impede a troca (jornada começada, férias, atestado…) */
  registros: async (nomes, datas) => {
    const fs_ = (await sbGet('funcionarios?ativo=eq.true&select=id,nome')).filter((f) => nomes.some((n) => ESCALA_5X2.chaveNome(n) === ESCALA_5X2.chaveNome(f.nome)));
    if (!fs_.length) return { batidas: [], lancamentos: [] };
    const nomeDe = {}; for (const f of fs_) nomeDe[f.id] = f.nome;
    const ids = fs_.map((f) => f.id).join(','), ds = datas.join(',');
    const bs = await sbGet(`batidas?funcionario_id=in.(${ids})&data=in.(${ds})&select=funcionario_id,data`);
    const ls = await sbGet(`lancamentos?funcionario_id=in.(${ids})&data=in.(${ds})&select=funcionario_id,data,tipo`);
    const um = (l) => { const v = new Set(); return l.filter((x) => { const k = x.funcionario_id + '|' + x.data; if (v.has(k)) return false; v.add(k); return true; }); };
    return { batidas: um(bs).map((b) => ({ nome: nomeDe[b.funcionario_id], data: b.data })), lancamentos: ls.map((l) => ({ nome: nomeDe[l.funcionario_id], data: l.data, tipo: l.tipo })) };
  } });
escala5x2.usarTrocas(() => trocasFolga.efetivadas());
/* 15/12/2026 — os ajustes de calendário valem também pra escala já gravada pelo painel (ponto-escala-5x2.js › AJUSTES) */
try { for (const a of escala5x2.aplicarAjustes()) console[a.aplicado ? 'log' : 'warn']('[ponto] escala 5x2 — ' + a.id + ': ' + a.motivo); }
catch (e) { console.warn('[ponto] escala 5x2 — ajustes não aplicados:', e.message); }
/* Codex #1328: no expediente especial SEM almoço o funcionário bate só entrada e saída — a 2ª batida é a saída, não a saída pro almoço */
/* 15/12/2026 (complemento do dono): o almoço MÍNIMO do dia — na escala 5x2 é a duração do intervalo daquele dia (96 min; 60 nos
   expedientes especiais com almoço); fora dela, o almoço mínimo da configuração, como sempre. É a duração que se controla — o
   início é livre, e o retorno previsto é a saída pro almoço + esse intervalo (saiu 12:30 → volta 14:06). */
function almocoMinDoDia(nome, data, padrao){ const pg=escala5x2.programa(nome,data); return (pg && pg.intervalo_min>0) ? pg.intervalo_min : padrao; }
function ordemDoDia(nome, data){ const pg=escala5x2.programa(nome,data); return (pg && pg.tipo==='especial' && pg.previsto && pg.previsto.sem_almoco) ? ['entrada','saida'] : ORDEM; }
function progResumo(p){ return p ? { tipo:p.tipo, rotulo:p.rotulo, cor:p.cor, esperado_min:p.esperado_min, abono_min:p.abono_min, intervalo_min:p.intervalo_min||0, previsto:p.previsto, obs:p.obs||null, origem:p.origem||null, quem_excecao:p.quem_excecao||null, troca:p.troca||null } : null; }
function hhmmMin(min){ return String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0'); }
/* o "Pela escala" do tratamento: os dois turnos do dia programado (o almoço padrão começa 12h e dura o intervalo da escala) */
function turnosDoProg(p, intervalo){
  if(!p || !p.previsto) return null;
  const v=p.previsto;
  if(v.sem_almoco && p.tipo==='especial') return [[v.entrada,v.saida]];   /* Codex #1328: expediente especial SEM almoço — um turno só */
  const ini=v.almoco_ini||'12:00';
  const fim=v.almoco_fim||hhmmMin(Number(ini.slice(0,2))*60+Number(ini.slice(3))+(intervalo||96));
  return [[v.entrada,ini],[fim,v.saida]];
}
/* Codex #895: criar-senha e reset do MESMO funcionário não podem correr juntos — o PATCH da senha (que espera o banco)
   terminaria DEPOIS do reset e desfaria o reset com a senha antiga. Uma operação por funcionário por vez; a segunda
   responde 409 e pede pra tentar de novo. (Um processo só no Render; a trava é do processo.) */
const _senhaEmCurso = new Set();

// ── Helpers HTTP locais ───────────────────────────────────────────────
function json(res, code, body){ res.writeHead(code,{'Content-Type':'application/json'}); res.end(JSON.stringify(body)); }
function notFound(res){ return json(res, 404, { error: 'not found' }); }

// IP real de quem fez a requisição (Render fica atrás de proxy → x-forwarded-for).
function ipDe(req){
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xff || req.headers['x-real-ip'] || (req.socket && req.socket.remoteAddress) || '';
}
// Decide de forma DETERMINÍSTICA se uma batida pede foto.
// Mesmo (funcionário, dia, tipo) sempre dá o mesmo resultado → não dá pra recarregar e escapar.
function precisaFoto(fid, data, tipo){
  if(!tipo) return false;
  const h = crypto.createHash('sha256').update(`${fid}|${data}|${tipo}|${FOTO_SEED}`).digest();
  const r = h.readUInt32BE(0) / 0xFFFFFFFF; // 0..1 estável
  const prob = tipo === 'entrada' ? FOTO_PROB_ENTRADA : FOTO_PROB_OUTROS;
  return r < prob;
}
// IP está na lista da rede do galpão?
function naRede(ip, cfg){
  if(!ip || !cfg || !cfg.ips_galpao) return false;
  return cfg.ips_galpao.split(',').map(s=>s.trim()).filter(Boolean).includes(ip);
}

const PUBLIC_DIR = path.join(__dirname, '..', 'public', 'ponto');
function servir(res, relPath){
  const ext = path.extname(relPath).toLowerCase();
  const mime = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8',
    '.css':'text/css; charset=utf-8', '.png':'image/png', '.svg':'image/svg+xml', '.ico':'image/x-icon' }[ext] || 'application/octet-stream';
  const full = path.join(PUBLIC_DIR, relPath);
  if (!full.startsWith(PUBLIC_DIR)) return notFound(res);
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return notFound(res);
  res.writeHead(200, { 'Content-Type': mime });
  if (ext === '.html') { res.end(require('../lib/versao-arquivo').aplicar(fs.readFileSync(full, 'utf8').split('{{VERSAO_FRONT}}').join(VERSAO_FRONT))); return; }   /* (11/12/2026: a versão da tela; e o ?v= da barra comum — lib/versao-arquivo) */
  fs.createReadStream(full).pipe(res);
}

// ── Supabase REST ─────────────────────────────────────────────────────
const enc = encodeURIComponent;
function sbHeaders(extra){ return { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json', ...(extra||{}) }; }
async function sbGet(q){
  const r = await sbFetch(`${SB_URL}/rest/v1/${q}`, { headers: sbHeaders() });
  if (!r.ok) throw new Error(`Supabase GET ${q}: ${r.status} ${await r.text()}`);
  return r.json();
}
/* 28/12/2026 (Codex A190) — A LISTA INTEIRA, OU ERRO. O banco corta a resposta num teto de linhas (1.000 no padrão do Supabase) sem avisar: com 12 pessoas o mês
   passa disso, e o relatório somava só o que veio. Aqui vai página por página, da última linha lida em diante (pelo `id`: quem bate o ponto no meio não desloca
   as páginas), conferindo com a quantidade que o banco diz ter. Faltou, é erro: relatório pela metade não sai. Vem em ordem de id; quem precisa de outra, ordena.
   `q` sem `order`, e com o `id` no `select`. */
const _LOTE_SB = 1000;
async function sbTudo(q){
  const linhas=new Map(); let ultimo=null;
  for(;;){
    const url=`${q}&order=id.asc&limit=${_LOTE_SB}`+(ultimo==null?'':`&id=gt.${enc(ultimo)}`);
    const r=await sbFetch(`${SB_URL}/rest/v1/${url}`, { headers: sbHeaders({ Prefer:'count=exact' }) });
    if(!r.ok) throw new Error(`Supabase GET ${q}: ${r.status} ${await r.text()}`);
    const pagina=await r.json(); if(!Array.isArray(pagina)) throw new Error(`Supabase GET ${q}: resposta sem a lista`);
    const antes=linhas.size; for(const l of pagina) linhas.set(String(l.id), l);
    const novas=linhas.size-antes, m=/\/(\d+)$/.exec((r.headers && r.headers.get && r.headers.get('content-range'))||''), faltavam=m?Number(m[1]):null;   /* quantas o banco diz ter desta página em diante */
    if(faltavam!=null ? novas>=faltavam : !novas) return [...linhas.values()];
    if(!novas) throw new Error(`a lista do banco não veio inteira (faltam ${faltavam} de ${q.split('?')[0]}) — tente de novo`);
    ultimo=pagina[pagina.length-1].id;
  }
}
const porMomento=(a,b)=>(Date.parse(a.momento)-Date.parse(b.momento))||0;
const _txt=(a,b)=>(String(a)<String(b)?-1:String(a)>String(b)?1:0);
async function sbInsert(table, body, prefer){
  const r = await sbFetch(`${SB_URL}/rest/v1/${table}`, { method:'POST', headers: sbHeaders({ Prefer: prefer || 'return=representation' }), body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`Supabase POST ${table}: ${r.status} ${await r.text()}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
async function sbPatch(table, q, body){
  const r = await sbFetch(`${SB_URL}/rest/v1/${table}?${q}`, { method:'PATCH', headers: sbHeaders({ Prefer:'return=representation' }), body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`Supabase PATCH ${table}: ${r.status} ${await r.text()}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
async function sbDelete(table, q){
  const r = await sbFetch(`${SB_URL}/rest/v1/${table}?${q}`, { method:'DELETE', headers: sbHeaders() });
  if (!r.ok) throw new Error(`Supabase DELETE ${table}: ${r.status} ${await r.text()}`);
  return true;
}
async function sbUpsert(table, onConflict, rows){
  const r = await sbFetch(`${SB_URL}/rest/v1/${table}?on_conflict=${onConflict}`, {
    method:'POST', headers: sbHeaders({ Prefer:'resolution=ignore-duplicates,return=minimal' }), body: JSON.stringify(rows), _idempotente: true });
  if (!r.ok) throw new Error(`Supabase UPSERT ${table}: ${r.status} ${await r.text()}`);
  return true;
}

// ── Helpers de cálculo ────────────────────────────────────────────────
function dataSP(d = new Date()){ return d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); }
function diaSemana(s){ const [y,m,d] = s.split('-').map(Number); return new Date(Date.UTC(y, m-1, d)).getUTCDay(); }
function diffMin(a,b){ return Math.round((new Date(b) - new Date(a)) / 60000); }
function haversine(lat1,lon1,lat2,lon2){
  const R=6371000, rad=x=>x*Math.PI/180;
  const dLat=rad(lat2-lat1), dLon=rad(lon2-lon1);
  const a=Math.sin(dLat/2)**2+Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(dLon/2)**2;
  return Math.round(R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a)));
}
function limitesMes(ano,mes){
  const inicio=`${ano}-${String(mes).padStart(2,'0')}-01`;
  const ultimo=new Date(Date.UTC(ano,mes,0)).getUTCDate();
  const fim=`${ano}-${String(mes).padStart(2,'0')}-${String(ultimo).padStart(2,'0')}`;
  return { inicio, fim };
}
function montarMomento(data, hhmm){ return new Date(`${data}T${hhmm}:00-03:00`).toISOString(); }
function horaSP(m){ return new Date(m).toLocaleTimeString('pt-BR',{ timeZone:'America/Sao_Paulo', hour:'2-digit', minute:'2-digit' }); }
const ORDEM=['entrada','saida_almoco','retorno_almoco','saida'];
const ROTULO={ entrada:'Entrada', saida_almoco:'Saída p/ almoço', retorno_almoco:'Retorno do almoço', saida:'Saída (fim do dia)' };
const TIPO_LABEL={ ferias:'Férias', folga:'Folga', atestado:'Atestado', feriado:'Feriado', completar:'Completado (escala)' };
const TIPO_LANC=['ferias','folga','atestado','feriado','completar'];

/* 15/12/2026 (Codex A185): o dia só é COMPLETO com os pares fechados e em ordem — entrada e saída, e o almoço inteiro (saída E
   retorno) ou nenhum dos dois (a jornada sem intervalo, como o expediente especial sem almoço). Antes bastava entrada e saída:
   entrada 8h, saída pro almoço 12h, sem o retorno e saída 17h dava 240 min trabalhados, 240 de déficit e "completo". O dia
   incompleto é PENDÊNCIA (falta batida ou ela está fora de ordem) — não entra nos totais fechados (nem déficit, nem extra). */
function minutosDia(bs){
  const g=t=>bs.find(b=>b.tipo===t);
  const ent=g('entrada'), sa=g('saida_almoco'), ra=g('retorno_almoco'), sai=g('saida');
  let trab=0, almoco=0;
  if(ent&&sa) trab+=diffMin(ent.momento,sa.momento);
  if(ra&&sai) trab+=diffMin(ra.momento,sai.momento);
  if(ent&&sai&&!sa&&!ra) trab=diffMin(ent.momento,sai.momento);
  if(sa&&ra) almoco=diffMin(sa.momento,ra.momento);
  const seq=[ent,sa,ra,sai].filter(Boolean).map(x=>new Date(x.momento).getTime());
  const emOrdem=seq.every((t,i)=>i===0 || t>seq[i-1]);
  const completo = !!(ent&&sai) && (!!sa===!!ra) && emOrdem;
  return { trab, almoco, completo, pendente: bs.length>0 && !completo };
}
/* 15/12/2026 (Codex A187): MAIS DE UM lançamento no mesmo dia (o lote grava por pessoa+dia+tipo) — o dia vale pelo de maior
   prioridade, sempre o mesmo, em toda leitura (o histórico, o tratamento e o relatório): antes valia o último que o banco
   devolvia, sem ordem, e com folga e feriado juntos as horas do feriado trabalhado sumiam ou não, conforme a leitura. */
const PRIORIDADE_LANC=['feriado','atestado','ferias','folga','completar'];
function juntarLanc(mapa, data, tipo){
  const atual=mapa[data];
  const pr=t=>{ const i=PRIORIDADE_LANC.indexOf(t); return i<0?99:i; };
  if(atual==null || pr(tipo)<pr(atual)) mapa[data]=tipo;
  return mapa;
}
/* progDe (opcional, 15/12/2026): dia → o programa da escala 5x2 (ou null). Dia com programa é apurado pela escala nova
   (ESCALA_5X2.apurarDia); dia sem programa — antes de 16/12, ou funcionário fora da lista — pelo cálculo de sempre, abaixo. */
function agregar(batidasPorDia, lancPorData, escalaDe, almocoMin, todasDatas, progDe, hoje, feriasDatas){
  const base = (todasDatas && todasDatas.length) ? todasDatas : [...new Set([...Object.keys(batidasPorDia), ...Object.keys(lancPorData)])].sort();
  let trabTotal=0, espTotal=0, extras=0, deficit=0, extrasSabado=0, feriadoTrab=0, almocosCurtos=0, abonos=0, folgaTrab=0, faltasDias=0, faltasMin=0, diasPendentes=0;
  /* 17/12/2026 (o dono: "qdo eu pegar o resumo do mês, a contabilidade vai conseguir entender"): as férias à parte — os dias
     (corridos, como a CLT conta) e as horas que o previsto creditou neles, que também estão dentro do "trabalhado" */
  let feriasDias=0, feriasMin=0;
  const detalhe=[];
  for(const dia of base){
    const dow=diaSemana(dia), abono=lancPorData[dia];
    const esc=escalaDe(dia); const esp=esc.jornada_min[String(dow)] ?? 0; const tol=esc.tolerancia_min ?? 0;
    const arr=batidasPorDia[dia]||[];
    const prog = progDe ? progDe(dia) : null;
    /* Codex #1378: os dias de férias contam pelos lançamentos CRUS (feriasDatas) — férias + feriado no mesmo dia: o dia vale pelo
       feriado nas horas (juntarLanc), mas continua dentro do período de férias; sem o Set, vale o lançamento que venceu */
    if(feriasDatas ? feriasDatas.has(dia) : abono==='ferias'){ feriasDias++; }
    if(prog){
      const mm=minutosDia(arr);
      const r=ESCALA_5X2.apurarDia(prog,{ trab:mm.trab, almoco:mm.almoco, completo:mm.completo, temBatida:arr.length>0 },abono||null,dia,hoje||dataSP(),tol);
      const horariosP={}; for(const t of ORDEM){ const x=arr.find(y=>y.tipo===t); horariosP[t]=x?horaSP(x.momento):''; }
      if(r.pendente) diasPendentes++;   /* Codex A185: batida faltando/fora de ordem — fora dos totais fechados */
      else if(!r.vazio){
        trabTotal+=r.trabalhado; espTotal+=r.esperado;
        if(r.saldo_efetivo>0) extras+=r.saldo_efetivo; else if(r.saldo_efetivo<0) deficit+=r.saldo_efetivo;
        abonos+=r.abono_min; folgaTrab+=r.folga_trabalhada; feriadoTrab+=r.feriado_trabalhado;
        if(r.falta){ faltasDias++; faltasMin+=r.esperado; }
        if(arr.length && !ESCALA_5X2.NAO_TRABALHA.has(prog.tipo) && mm.almoco>0 && mm.almoco<(prog.intervalo_min>0?prog.intervalo_min:almocoMin)) almocosCurtos++;   /* 15/12/2026: o intervalo do dia na 5x2 */
      }
      if(abono==='ferias' && r.credito_lancamento) feriasMin+=r.trabalhado;
      const rot = r.credito_lancamento ? TIPO_LABEL[abono] : ((r.esperado===0 || r.falta) ? r.rotulo : null);
      detalhe.push({ data:dia, dow, vazio:r.vazio, trabalhado:r.trabalhado, esperado:r.esperado, saldo:r.saldo, saldo_efetivo:r.saldo_efetivo, tol, almoco:mm.almoco, completo:mm.completo, pendente:!!r.pendente, horarios:horariosP,
        feriado_trabalhado:r.feriado_trabalhado, folga_trabalhada:r.folga_trabalhada, abono_min:r.abono_min, falta:r.falta, prog:progResumo(prog), abono: rot });
      continue;
    }
    const temBatida=arr.length>0;
    const real = temBatida || !!abono;
    // Feriado COM ponto batido = feriado trabalhado: horas pagas em dobro,
    // vão pra balde separado e NÃO entram na extra comum nem no previsto.
    const ehFeriadoTrab = (abono==='feriado' && temBatida);
    const horarios={}; for(const t of ORDEM){ const x=arr.find(y=>y.tipo===t); horarios[t]=x?horaSP(x.momento):''; }
    let trab=0, almoco=0, completo=true, saldo=0;
    if(ehFeriadoTrab){ const m=minutosDia(arr); trab=m.trab; almoco=m.almoco; completo=m.completo; }
    else if(abono){ trab=esp; saldo=0; }
    else if(temBatida){ const m=minutosDia(arr); trab=m.trab; almoco=m.almoco; completo=m.completo; saldo=completo?trab-esp:0; }
    /* Codex A185: o dia com batida faltando (ou fora de ordem) é PENDÊNCIA — nem trabalhado/previsto, nem extra/déficit */
    const pendente = temBatida && !completo && (ehFeriadoTrab || !abono);
    if(pendente){
      diasPendentes++;
      detalhe.push({ data:dia, dow, vazio:false, trabalhado:trab, esperado: ehFeriadoTrab?0:esp, saldo:0, saldo_efetivo:0, tol, almoco, completo:false, pendente:true, horarios, feriado_trabalhado:0, abono: ehFeriadoTrab?'Feriado trabalhado':null });
      continue;
    }
    if(real){
      if(ehFeriadoTrab){
        feriadoTrab += trab; // balde próprio; fora de trabalhado/previsto/extra
      } else {
        trabTotal+=trab; espTotal+=esp;
        if(abono==='ferias') feriasMin+=trab;
        if(!abono){
          if(saldo>tol) extras+=saldo; else if(saldo<-tol) deficit+=saldo;
          if(dow===6) extrasSabado+=trab;
          if(almoco>0 && almoco<almocoMin) almocosCurtos++;
        }
      }
    }
    const saldoEf = (!real || ehFeriadoTrab) ? 0 : (Math.abs(saldo)<=tol ? 0 : saldo);
    detalhe.push({ data:dia, dow, vazio:!real, trabalhado:trab, esperado: ehFeriadoTrab?0:esp, saldo, saldo_efetivo:saldoEf, tol, almoco, completo, horarios, feriado_trabalhado: ehFeriadoTrab?trab:0, abono: ehFeriadoTrab?'Feriado trabalhado':(abono?TIPO_LABEL[abono]:null) });
  }
  return { detalhe, trabalhado:trabTotal, esperado:espTotal, saldo:trabTotal-espTotal, extras, deficit, extras_sabado:extrasSabado, feriado_trabalhado:feriadoTrab, almocos_curtos:almocosCurtos,
    abonos, folga_trabalhada:folgaTrab, faltas_dias:faltasDias, faltas_min:faltasMin,   /* (15/12/2026: as 4 de antes só vêm da escala 5x2) */
    ferias_dias:feriasDias, ferias_min:feriasMin,   /* 17/12/2026: as férias à parte, pra contabilidade */
    dias_pendentes:diasPendentes };   /* Codex A185: dias com batida faltando/fora de ordem — fora dos totais */
}

// ── Senha (scrypt) e token de sessão ──────────────────────────────────
function hashSenha(senha){
  const salt=crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(String(senha),salt,32).toString('hex')}`;
}
function conferirSenha(senha, armazenado){
  if(!armazenado || !armazenado.includes(':')) return false;
  const [salt,h]=armazenado.split(':');
  const c=crypto.scryptSync(String(senha),salt,32).toString('hex');
  try{ return crypto.timingSafeEqual(Buffer.from(h,'hex'),Buffer.from(c,'hex')); }catch{ return false; }
}
/* 15/11 (auditoria do Codex, P1 nº 2): o token carrega a VERSÃO da senha (um resumo do hash). Resetar a senha muda a
   versão e TODAS as sessões antigas daquele funcionário deixam de valer — antes o token de 30 dias sobrevivia ao reset.
   Token de antes desta versão (sem o 3º campo) não vale mais: todo mundo entra de novo uma vez. */
function versaoSenha(senhaHash){ return crypto.createHash('sha256').update(String(senhaHash||'')).digest('hex').slice(0,12); }
function gerarToken(id, senhaHash){
  const p=`${id}.${Date.now()+1000*60*60*24*30}.${versaoSenha(senhaHash)}`;
  const sig=crypto.createHmac('sha256',SESSION_SECRET).update(p).digest('hex');
  return Buffer.from(p).toString('base64')+'.'+sig;
}
function verificarToken(token){
  try{
    const [b64,sig]=String(token).split('.');
    const p=Buffer.from(b64,'base64').toString();
    const e=crypto.createHmac('sha256',SESSION_SECRET).update(p).digest('hex');
    const ok=sig && e && sig.length===e.length && crypto.timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(e,'hex'));
    if(!ok) return null;
    const [id,exp,v]=p.split('.');
    if(Date.now()>Number(exp)) return null;
    if(!v) return null;
    return { id:Number(id), v };
  }catch{ return null; }
}

// ── Acessos ao banco ──────────────────────────────────────────────────
async function getConfig(){ const a=await sbGet('config?id=eq.1&select=*'); return a[0]; }
// Resolve a escala vigente de cada funcionário numa data (pega a atribuição com vigência <= data mais recente)
async function montarEscalas(funcIds){
  const escalas=await sbGet('escalas?select=*');
  const emap={}; escalas.forEach(e=>emap[e.id]=e);
  let q='escala_funcionario?select=*';
  if(funcIds && funcIds.length) q+=`&funcionario_id=in.(${funcIds.join(',')})`;
  const atrs=(await sbTudo(q)).sort((a,b)=>_txt(a.vigencia_inicio,b.vigencia_inicio));
  const byFunc={}; atrs.forEach(a=>(byFunc[a.funcionario_id]=byFunc[a.funcionario_id]||[]).push(a));
  return (funcId, dia, fallback)=>{
    const list=byFunc[funcId]||[]; let chosen=null;
    for(const a of list){ if(String(a.vigencia_inicio)<=dia) chosen=a; }
    const e=chosen && emap[chosen.escala_id];
    return e ? { jornada_min:e.jornada_min, tolerancia_min:e.tolerancia_min ?? 0, nome:e.nome, turnos:e.turnos } : fallback;
  };
}
async function buscarPorEmail(email){ const a=await sbGet(`funcionarios?email=ilike.${enc(email)}&ativo=eq.true&select=*`);
  /* 26/12: o banco trata * e % como "qualquer coisa" — vale só quem tem EXATAMENTE este e-mail */
  const e=String(email||'').trim().toLowerCase(); return (Array.isArray(a)?a:[]).find(f=>String(f.email||'').trim().toLowerCase()===e)||null; }
async function funcionarioDoToken(token){ const t=verificarToken(token); if(!t||!t.id) return null; const a=await sbGet(`funcionarios?id=eq.${t.id}&ativo=eq.true&select=*`); const f=a[0]||null; if(!f) return null; if(t.v!==versaoSenha(f.senha_hash)) return null; /* senha resetada/trocada: sessão antiga morre */ return f; }
/* 26/12: a senha do gestor também com limite — por aparelho, no login e em toda rota do admin (o token vai no cabeçalho de cada uma: sem isso
   dava pra chutar por qualquer delas). Só por aparelho: errar de propósito em outro lugar não tranca o gestor. */
function adminOk(req){ return tokenDoGestor(req, req.headers['x-admin-token'])===null; }
function tokenDoGestor(req, token){   /* → null (certo) | o texto do erro */
  if(!ADMIN_TOKEN || typeof token!=='string' || !token) return 'Token inválido.';
  const espera=FREIO_GESTOR.espera(req,'gestor'); if(espera) return espera;
  const h=(x)=>crypto.createHash('sha256').update(String(x)).digest();
  if(!crypto.timingSafeEqual(h(token),h(ADMIN_TOKEN))){ FREIO_GESTOR.errou(req,'gestor'); return 'Token inválido.'; }
  return null;
}
function naoAutorizado(res){ json(res,401,{erro:'Não autorizado.'}); return true; }

/* 15/12/2026 (Codex A183): batida escondida (correcao_pendente) SEM a solicitação de remoção pendente que a justifica volta a
   aparecer — é o que sobrava quando o pedido não chegava a ser criado (ou foi decidido sem desfazer a marca). Por funcionário
   e dia (sinalizar) ou geral (a lista de solicitações do gestor). → quantas voltaram */
/* Codex #1351: as batidas de uma decisão EM CURSO (a solicitação já saiu da pendência e o efeito ainda vai rodar) — a reconciliação
   não mexe nelas (um processo só no Render) */
const _decidindoBatida = new Set();
async function reconciliarOrfas(funcionarioId, data){
  let q='batidas?correcao_pendente=is.true&select=id';
  if(funcionarioId!=null) q+=`&funcionario_id=eq.${enc(funcionarioId)}`;
  if(data) q+=`&data=eq.${enc(data)}`;
  const escondidas=await sbGet(q);
  if(!escondidas.length) return 0;
  const pedidos=await sbGet(`solicitacoes_batida?acao=eq.remover&status=eq.pendente&batida_id=in.(${escondidas.map(x=>x.id).join(',')})&select=batida_id`);
  const comPedido=new Set(pedidos.map(x=>String(x.batida_id)));
  let n=0;
  for(const b of escondidas){ if(comPedido.has(String(b.id)) || _decidindoBatida.has(String(b.id))) continue;   /* Codex #1351: a batida de uma decisão em curso é da decisão */ await sbPatch('batidas',`id=eq.${b.id}&correcao_pendente=is.true`,{correcao_pendente:false}); n++; }
  if(n) console.warn(`[ponto] ${n} batida(s) escondida(s) sem pedido de correção voltaram a aparecer`);
  return n;
}

/* 15/12/2026 (Codex #1351): DECIDIR uma solicitação/aprovação AINDA PENDENTE, mesmo se a resposta do banco se perder. O PATCH
   condicional (status=eq.pendente) grava a decisão com uma MARCA nossa (decidido_em, a hora exata deste pedido); se a resposta
   se perde e a repetição volta vazia (já não está pendente), ou a chamada falha, relê: é a NOSSA marca → a decisão é nossa e
   segue pro efeito; outra → foi decidida por outro (409). → a linha decidida | null */
/* Codex #1351: o efeito de uma decisão de solicitação JÁ ESTÁ no banco? (a escrita pode ter sido gravada com a resposta
   perdida). Na dúvida (a leitura falha), false — a decisão volta pra pendente, como antes. */
async function efeitoAplicado(s, status){
  try{
    if(s.acao==='remover' && s.batida_id){
      const b=(await sbGet(`batidas?id=eq.${enc(s.batida_id)}&select=id,correcao_pendente`))[0];
      if(status==='aprovado') return !b;
      return !b || !b.correcao_pendente;
    }
    if(s.acao!=='remover' && status==='aprovado'){
      const bs=await sbGet(`batidas?funcionario_id=eq.${enc(s.funcionario_id)}&data=eq.${enc(s.data)}&tipo=eq.${enc(s.tipo)}&correcao_pendente=is.false&select=momento`);
      return bs.some(x=>Date.parse(x.momento)===Date.parse(s.momento));
    }
    return true;   // rejeitar uma inclusão não tem efeito
  }catch(e){ return false; }
}
async function decidirPendente(tabela, id, status){
  const marca=new Date().toISOString();
  let linha=null, erro=null;
  try{ const upd=await sbPatch(tabela,`id=eq.${enc(id)}&status=eq.pendente`,{status,decidido_em:marca}); linha=Array.isArray(upd)?upd[0]:upd; }
  catch(e){ erro=e; }
  if(linha) return linha;
  const atual=(await sbGet(`${tabela}?id=eq.${enc(id)}&select=*`))[0];
  if(atual && atual.status===status && Date.parse(atual.decidido_em)===Date.parse(marca)) return atual;
  if(erro) throw erro;
  return null;
}
/* 15/12/2026 (Codex #1351): UMA OPERAÇÃO POR CHAVE DE CADA VEZ (um processo só no Render) — a troca de lançamento por
   funcionário+dia (duas trocas juntas apagavam o tipo uma da outra) e, por batida, sinalizar × decidir o pedido dela (a decisão
   no meio do sinalizar deixava a batida escondida sem pedido). */
const _filas = new Map();
function emFila(chave, fn){
  const antes=_filas.get(chave)||Promise.resolve();
  const agora=antes.catch(()=>{}).then(fn);
  const fim=agora.catch(()=>{});
  _filas.set(chave, fim);
  fim.then(()=>{ if(_filas.get(chave)===fim) _filas.delete(chave); });
  return agora;
}

// ── Rotas ─────────────────────────────────────────────────────────────
function routes(readBody){
  const rotasTrocas = require('./ponto-trocas-rotas').criar({ trocas: trocasFolga, funcionarioDoToken, adminOk, readBody, json, dataSP });   /* 15/12/2026: a troca de folgas */
  return async function handle(req, res, urlObj){
    const { method } = req;
    const p = urlObj.pathname;
    if (!p.startsWith('/ponto')) return false;
    if (await rotasTrocas(req, res, urlObj)) return true;

    // Frontend estático
    if (method==='GET' && (p==='/ponto' || p==='/ponto/')) { servir(res,'index.html'); return true; }
    if (method==='GET' && (p==='/ponto/admin' || p==='/ponto/admin.html')) { servir(res,'admin.html'); return true; }
    if (method==='GET' && (p==='/ponto/favicon.png' || p==='/ponto/favicon.ico')) { servir(res,'favicon.png'); return true; }
    if (method==='GET' && p==='/ponto/versao') { json(res,200,{versao:VERSAO_BACK}); return true; }
    if (method==='GET' && p==='/ponto/diag') {
      const alvos = [
        ['BrasilAPI', 'https://brasilapi.com.br/api/cep/v2/01001000'],
        ['Supabase',  `${SB_URL}/rest/v1/`],
        ['ViaCEP',    'https://viacep.com.br/ws/01001000/json/'],
        ['Bling',     'https://api.bling.com.br/Api/v3/'],
      ];
      async function testar(url, family){
        const t0 = Date.now();
        try {
          const r = await fetch(url, { agent: new https.Agent({ family }), timeout: 15000 });
          return { ok:true, status:r.status, ms:Date.now()-t0 };
        } catch(e){ return { ok:false, erro:e.message, ms:Date.now()-t0 }; }
      }
      async function testarPadrao(url){
        const t0 = Date.now();
        try {
          const r = await fetch(url, { timeout: 15000 }); // caminho normal do app
          return { ok:true, status:r.status, ms:Date.now()-t0 };
        } catch(e){ return { ok:false, erro:e.message, ms:Date.now()-t0 }; }
      }
      let autoFam = 'n/d';
      try { autoFam = require('net').getDefaultAutoSelectFamily(); } catch(e){ autoFam = 'sem-funcao'; }
      const resultado = [];
      for (const [nome, url] of alvos){
        resultado.push({ alvo:nome, padrao: await testarPadrao(url), ipv4: await testar(url,4), ipv6: await testar(url,6) });
      }
      json(res, 200, { node: process.version, versao: VERSAO_BACK, autoSelectFamily: autoFam, resultado });
      return true;
    }

    try {
      // ───────── FUNCIONÁRIO ─────────
      if (method==='POST' && p==='/ponto/login') {
        const b=await readBody(req); const email=String(b.email||'').trim().toLowerCase();
        if(!email){ json(res,400,{erro:'Informe o email.'}); return true; }
        const f=await buscarPorEmail(email);
        if(!f){ json(res,401,{erro:'Email não encontrado. Confirme com o gestor.'}); return true; }
        if(!f.senha_definida || !f.senha_hash){ json(res,200,{precisa_criar_senha:true,nome:f.nome}); return true; }
        if(!b.senha){ json(res,400,{erro:'Informe a senha.'}); return true; }
        const _espera=FREIO_LOGIN.espera(req,f.id); if(_espera){ json(res,429,{erro:_espera}); return true; }   /* 26/12: o limite de senhas erradas (lib/http/freio-login) */
        if(!conferirSenha(b.senha,f.senha_hash)){ FREIO_LOGIN.errou(req,f.id,f.nome); json(res,401,{erro:'Senha incorreta.'}); return true; }
        FREIO_LOGIN.acertou(req,f.id,f.nome);
        json(res,200,{ok:true,token:gerarToken(f.id,f.senha_hash),nome:f.nome,cargo:f.cargo,setor:f.setor}); return true;
      }

      if (method==='POST' && p==='/ponto/criar-senha') {
        const b=await readBody(req); const email=String(b.email||'').trim().toLowerCase(); const senha=String(b.senha||'');
        if(senha.length<4){ json(res,400,{erro:'A senha precisa ter pelo menos 4 caracteres.'}); return true; }
        const f=await buscarPorEmail(email);
        if(!f){ json(res,401,{erro:'Email não encontrado. Confirme com o gestor.'}); return true; }
        if(f.senha_definida){ json(res,409,{erro:'Senha já criada. Faça login.'}); return true; }
        /* 15/11 (P1 nº 2): só com o CÓDIGO DE CONVITE que o gestor passou — uso único, 72 h. Consumido ANTES de gravar; se o
           banco falhar na gravação, o convite volta (o funcionário não perde o código por um erro nosso). */
        const chaveF=String(f.id);
        if(_senhaEmCurso.has(chaveF)){ json(res,409,{erro:'Já há uma operação de senha em curso pra este funcionário. Tente de novo em alguns segundos.',motivo:'em_curso'}); return true; }
        _senhaEmCurso.add(chaveF);
        try{
          const codigo=String(b.codigo||'');
          const c=convites.consumir(f.id, codigo);
          if(!c.ok){
            const msg = c.motivo==='vencido' ? 'O código do gestor venceu (vale 72 h). Peça um novo.'
              : c.motivo==='sem_convite' ? 'Não há código de acesso pendente pra este e-mail. Peça ao gestor pra gerar um.'
              : 'Código do gestor incorreto. Confira com ele.';
            json(res,403,{erro:msg,motivo:c.motivo}); return true;
          }
          const novoHash=hashSenha(senha);
          try{ await sbPatch('funcionarios',`id=eq.${f.id}`,{senha_hash:novoHash,senha_definida:true}); }
          catch(e){ try{ convites.devolver(f.id, codigo, c.expira); }catch(e2){} throw e; }
          json(res,200,{ok:true,token:gerarToken(f.id,novoHash),nome:f.nome,cargo:f.cargo,setor:f.setor}); return true;
        } finally { _senhaEmCurso.delete(chaveF); }
      }

      if (method==='POST' && p==='/ponto/minhas-batidas') {
        const b=await readBody(req); const f=await funcionarioDoToken(b.token);
        if(!f){ json(res,401,{erro:'Sessão expirada. Faça login de novo.'}); return true; }
        const data=b.data||dataSP();
        const bs=await sbGet(`batidas?funcionario_id=eq.${f.id}&data=eq.${data}&correcao_pendente=is.false&select=*&order=momento.asc`);
        const cfg=await getConfig();
        const ap=await sbGet(`aprovacoes?funcionario_id=eq.${f.id}&data=eq.${data}&select=status&order=criado_em.desc&limit=1`);
        const sols=await sbGet(`solicitacoes_batida?funcionario_id=eq.${f.id}&data=eq.${data}&status=eq.pendente&select=tipo,momento,acao`);
        const ordem=ordemDoDia(f.nome,data);
        const proximo=ordem.find(t=>!bs.some(x=>x.tipo===t))||null;
        json(res,200,{batidas:bs,ordem,proximo,rotulo:proximo?ROTULO[proximo]:null,almoco_minimo:almocoMinDoDia(f.nome,data,cfg?cfg.almoco_minimo:60),aprovacao_status:ap[0]?ap[0].status:null,solicitacoes:sols,foto_requerida:proximo?precisaFoto(f.id,data,proximo):false,hoje:data}); return true;
      }

      // Funcionário lança uma batida que esqueceu (sujeita a aprovação; ignora GPS/raio)
      if (method==='POST' && p==='/ponto/solicitar-batida') {
        const b=await readBody(req); const f=await funcionarioDoToken(b.token);
        if(!f){ json(res,401,{erro:'Sessão expirada. Faça login de novo.'}); return true; }
        const { data, tipo, hora, justificativa } = b;
        if(!data || !ORDEM.includes(tipo) || !/^\d{1,2}:\d{2}$/.test(hora||'')){ json(res,400,{erro:'Preencha data, tipo e hora corretamente.'}); return true; }
        if(!justificativa || String(justificativa).trim().length<10){ json(res,400,{erro:'Explique o motivo (mínimo 10 caracteres).'}); return true; }
        await sbInsert('solicitacoes_batida',{funcionario_id:f.id,data,tipo,momento:montarMomento(data,hora),justificativa:String(justificativa).trim(),status:'pendente',acao:'adicionar'},'return=minimal');
        json(res,200,{ok:true}); return true;
      }

      if (method==='POST' && p==='/ponto/sinalizar-batida') {
        const b=await readBody(req); const f=await funcionarioDoToken(b.token);
        if(!f){ json(res,401,{erro:'Sessão expirada. Faça login de novo.'}); return true; }
        const { data, tipo, justificativa } = b;
        if(!data || !ORDEM.includes(tipo)){ json(res,400,{erro:'Dados incompletos.'}); return true; }
        if(!justificativa || String(justificativa).trim().length<5){ json(res,400,{erro:'Diga rapidinho o que houve (mínimo 5 caracteres).'}); return true; }
        /* 15/12/2026 (Codex A183): a SOLICITAÇÃO nasce antes de a batida sair dos relatórios — antes a batida era escondida
           primeiro e, se o pedido falhasse, ela sumia sem pedido nenhum pro gestor decidir (e sumia também da busca, que não
           deixava sinalizar de novo). Se esconder a batida falhar, o pedido é desfeito. E a batida escondida SEM pedido
           (o estrago de antes) volta a aparecer antes da busca. */
        await reconciliarOrfas(f.id, data);
        const ex=await sbGet(`batidas?funcionario_id=eq.${f.id}&data=eq.${data}&tipo=eq.${tipo}&correcao_pendente=is.false&select=id,momento&order=momento.desc&limit=1`);
        if(!ex[0]){ json(res,400,{erro:'Não encontrei essa batida pra corrigir.'}); return true; }
        const bid=ex[0].id, momento=ex[0].momento;
        /* Codex #1351: pedido e esconder, na fila da batida — a decisão do pedido dela espera (e vice-versa) */
        await emFila('batida|'+bid, async ()=>{
          const jaPedida=await sbGet(`solicitacoes_batida?batida_id=eq.${bid}&acao=eq.remover&status=eq.pendente&select=id`);
          let solId=jaPedida[0]?jaPedida[0].id:null;
          if(!solId){
            const ins=await sbInsert('solicitacoes_batida',{funcionario_id:f.id,data,tipo,momento,justificativa:String(justificativa).trim(),status:'pendente',acao:'remover',batida_id:bid},'return=representation');
            solId=Array.isArray(ins)&&ins[0]?ins[0].id:(ins&&ins.id);
          }
          try{ await sbPatch('batidas',`id=eq.${bid}`,{correcao_pendente:true}); }
          catch(e){ if(solId && !jaPedida[0]){ try{ await sbDelete('solicitacoes_batida',`id=eq.${enc(solId)}&status=eq.pendente`); }catch(e2){} } throw e; }
        });
        json(res,200,{ok:true}); return true;
      }

      if (method==='POST' && p==='/ponto/bater-ponto') {
        const b=await readBody(req); const f=await funcionarioDoToken(b.token);
        if(!f){ json(res,401,{erro:'Sessão expirada. Faça login de novo.'}); return true; }
        const { latitude, longitude, justificativa } = b;
        if(typeof latitude!=='number'||typeof longitude!=='number'){ json(res,400,{erro:'Localização não recebida. Ative o GPS e tente de novo.'}); return true; }
        const cfg=await getConfig();
        if(!cfg){ json(res,500,{erro:'Local de trabalho não configurado (tabela config).'}); return true; }
        const dist=haversine(latitude,longitude,cfg.latitude,cfg.longitude);
        if(dist>cfg.raio_metros){ json(res,403,{erro:`Você está a ${dist} m do trabalho. É preciso estar a no máximo ${cfg.raio_metros} m para bater o ponto.`,distancia:dist}); return true; }
        const data=dataSP();
        const bs=await sbGet(`batidas?funcionario_id=eq.${f.id}&data=eq.${data}&correcao_pendente=is.false&select=*&order=momento.asc`);
        const temT = t => bs.some(x=>x.tipo===t);
        const ordem = ordemDoDia(f.nome,data);
        const tipo = ordem.find(t=>!temT(t));
        /* 15/12/2026 (Codex A181): o celular manda o tipo que ELE está batendo (o "próximo" que a tela mostrava). Se a entrada já
           foi gravada e a resposta se perdeu, repetir o toque escolhia a próxima ausente — a SAÍDA PRO ALMOÇO. Agora: o tipo já
           gravado devolve a batida de antes (sem gravar nada); o tipo que não é o próximo é recusado (a tela estava velha).
           Celular de antes desta versão (sem o campo) segue como sempre. */
        const esperado = ORDEM.includes(b.tipo_esperado) ? b.tipo_esperado : null;
        if(esperado && temT(esperado)){
          const ja=bs.find(x=>x.tipo===esperado);
          const proxJ=ordem.find(t=>!temT(t))||null;
          json(res,200,{ok:true,repetida:true,tipo:esperado,rotulo:ROTULO[esperado],hora:horaSP(ja.momento),distancia:dist,pendente_aprovacao:false,proximo:proxJ,proximo_rotulo:proxJ?ROTULO[proxJ]:null}); return true;
        }
        if(esperado && esperado!==tipo){ json(res,409,{erro:`A tela estava desatualizada: o próximo ponto é ${tipo?ROTULO[tipo]:'nenhum (o dia está completo)'}. Confira e bata de novo.`,desatualizada:true,proximo:tipo||null}); return true; }
        if(!tipo){ json(res,409,{erro:`Os ${ordem.length} pontos de hoje já foram registrados.`}); return true; }
        const agora=new Date().toISOString();
        let justUsada=null;
        if(tipo==='retorno_almoco'){
          const sa=bs.find(x=>x.tipo==='saida_almoco');
          const almMin=almocoMinDoDia(f.nome,data,cfg.almoco_minimo);   /* 15/12/2026: na escala 5x2, o intervalo do dia (96 / 60) */
          if(sa){
            const lunch=diffMin(sa.momento,agora);
            if(lunch<almMin){
              if(!justificativa){ json(res,422,{requer_justificativa:true,minutos:lunch,minimo:almMin,erro:`O almoço teria só ${lunch} min (mínimo ${almMin} min). Justifique para registrar.`}); return true; }
              if(String(justificativa).trim().length<30){ json(res,400,{erro:'A justificativa precisa ter pelo menos 30 caracteres.'}); return true; }
              justUsada=String(justificativa).trim();
              await sbInsert('aprovacoes',{funcionario_id:f.id,data,minutos_almoco:lunch,justificativa:justUsada,status:'pendente'},'return=minimal');
            }
          }
        }
        const fotoReq = precisaFoto(f.id, data, tipo);
        const ip = ipDe(req);
        const temFoto = fotoReq && fotoValida(b.foto);   /* 15/11 (P1 nº 1): imagem de verdade, não só o prefixo */
        const ins = await sbInsert('batidas',{funcionario_id:f.id,tipo,momento:agora,data,latitude,longitude,distancia_metros:dist,justificativa:justUsada,
          ip, na_rede:naRede(ip,cfg), tem_foto:temFoto, foto_pulada: fotoReq && !temFoto},'return=representation');
        const novaId = Array.isArray(ins) && ins[0] ? ins[0].id : (ins && ins.id);
        if(temFoto && novaId){ try{ await sbInsert('fotos_batida',{batida_id:novaId,imagem:b.foto},'return=minimal'); }catch(e){ /* foto é best-effort, não trava o ponto */ } }
        const prox=ordem.find(t=>t!==tipo && !temT(t))||null;
        json(res,200,{ok:true,tipo,rotulo:ROTULO[tipo],distancia:dist,pendente_aprovacao:!!justUsada,proximo:prox,proximo_rotulo:prox?ROTULO[prox]:null}); return true;
      }

      if (method==='POST' && p==='/ponto/meu-historico') {
        const b=await readBody(req); const f=await funcionarioDoToken(b.token);
        if(!f){ json(res,401,{erro:'Sessão expirada. Faça login de novo.'}); return true; }
        const { inicio, fim }=limitesMes(+b.ano,+b.mes);
        const cfg=await getConfig();
        const fb={jornada_min:cfg.jornada_min, tolerancia_min:cfg.tolerancia_min||0};
        const bs=await sbGet(`batidas?funcionario_id=eq.${f.id}&data=gte.${inicio}&data=lte.${fim}&correcao_pendente=is.false&select=*&order=momento.asc`);
        const lancs=await sbGet(`lancamentos?funcionario_id=eq.${f.id}&data=gte.${inicio}&data=lte.${fim}&select=data,tipo`);
        const porDia={}; for(const x of bs)(porDia[x.data]=porDia[x.data]||[]).push(x);
        const lmap={}; for(const l of lancs) juntarLanc(lmap,l.data,l.tipo);   /* Codex A187: a prioridade, não a ordem da leitura */
        const escDe=await montarEscalas([f.id]);
        const todasDatas=[]; let dd=new Date(inicio+'T12:00:00Z'); const fdd=new Date(fim+'T12:00:00Z');
        while(dd<=fdd){ todasDatas.push(dd.toISOString().slice(0,10)); dd.setUTCDate(dd.getUTCDate()+1); }
        const feriasSet=new Set(lancs.filter(l=>l.tipo==='ferias').map(l=>l.data));
        const r=agregar(porDia,lmap,(dia)=>escDe(f.id,dia,fb),cfg.almoco_minimo,todasDatas,(dia)=>escala5x2.programa(f.nome,dia),dataSP(),feriasSet);
        json(res,200,{inicio,fim,...r}); return true;
      }

      // ───────── ADMIN ─────────
      if (method==='POST' && p==='/ponto/admin/login') {
        const b=await readBody(req);
        const _erro=tokenDoGestor(req,b.token);
        if(_erro===null){ FREIO_GESTOR.acertou(req,'gestor'); json(res,200,{ok:true}); return true; }
        json(res,401,{erro:_erro}); return true;
      }

      if (method==='GET' && p==='/ponto/admin/funcionarios') {
        if(!adminOk(req)) return naoAutorizado(res);
        const data=await sbGet('funcionarios?select=id,nome,matricula,email,cargo,setor,ativo,senha_definida&order=nome.asc');
        json(res,200,data); return true;
      }

      if (method==='POST' && p==='/ponto/admin/funcionarios') {
        if(!adminOk(req)) return naoAutorizado(res);
        const b=await readBody(req); const { nome, matricula, email, cargo, setor }=b;
        if(!nome||!matricula||!email){ json(res,400,{erro:'Nome, matrícula e email são obrigatórios.'}); return true; }
        try{
          const ins=await sbInsert('funcionarios',{nome,matricula:String(matricula),email:String(email).trim().toLowerCase(),cargo,setor,senha_definida:false});
          const novo=Array.isArray(ins)?ins[0]:ins;
          /* 15/11 (P1 nº 2): o código de convite nasce com o cadastro — aparece UMA vez, pro gestor passar ao funcionário */
          let conv=null; try{ if(novo&&novo.id) conv=convites.gerar(novo.id); }catch(e){ conv=null; }
          json(res,200,Object.assign({},novo,{convite:conv?conv.codigo:null, convite_expira:conv?new Date(conv.expira).toISOString():null}));
        }catch(e){ json(res,400,{erro:'Não foi possível cadastrar (matrícula ou email já cadastrados?).'}); }
        return true;
      }

      if (method==='POST' && /^\/ponto\/admin\/funcionarios\/[^/]+\/reset-senha$/.test(p)) {
        if(!adminOk(req)) return naoAutorizado(res);
        const id=p.split('/')[4];
        const chaveR=String(id);
        if(_senhaEmCurso.has(chaveR)){ json(res,409,{erro:'Há uma criação de senha em curso pra este funcionário. Tente de novo em alguns segundos.',motivo:'em_curso'}); return true; }
        _senhaEmCurso.add(chaveR);
        try{
          await sbPatch('funcionarios',`id=eq.${enc(id)}`,{senha_hash:null,senha_definida:false});
          /* 15/11 (P1 nº 2): o reset gera o convite novo (e, pela versão da senha no token, derruba as sessões antigas) */
          const conv=convites.gerar(id);
          json(res,200,{ok:true,convite:conv.codigo,convite_expira:new Date(conv.expira).toISOString()}); return true;
        } finally { _senhaEmCurso.delete(chaveR); }
      }

      // Editar cadastro existente (nome, matrícula, email, cargo, setor, ativo)
      if (method==='POST' && /^\/ponto\/admin\/funcionarios\/[^/]+$/.test(p)) {
        if(!adminOk(req)) return naoAutorizado(res);
        const id=p.split('/')[4]; const b=await readBody(req);
        const upd={};
        if(b.nome!==undefined)      upd.nome      = b.nome;
        if(b.matricula!==undefined) upd.matricula = String(b.matricula);
        if(b.email!==undefined)     upd.email     = String(b.email).trim().toLowerCase();
        if(b.cargo!==undefined)     upd.cargo     = b.cargo;
        if(b.setor!==undefined)     upd.setor     = b.setor;
        if(b.ativo!==undefined)     upd.ativo     = !!b.ativo;
        if(!Object.keys(upd).length){ json(res,400,{erro:'Nada para atualizar.'}); return true; }
        try{
          const r=await sbPatch('funcionarios',`id=eq.${enc(id)}`,upd);
          json(res,200,Array.isArray(r)?r[0]:r);
        }catch(e){ json(res,400,{erro:'Não foi possível salvar (matrícula ou email já em uso?).'}); }
        return true;
      }

      if (method==='GET' && p==='/ponto/admin/batidas') {
        if(!adminOk(req)) return naoAutorizado(res);
        const ini=urlObj.searchParams.get('inicio'), fim=urlObj.searchParams.get('fim'), fid=urlObj.searchParams.get('funcionario_id');
        let q=`batidas?select=*,funcionarios(nome,matricula)&data=gte.${ini}&data=lte.${fim}`;
        if(fid) q+=`&funcionario_id=eq.${fid}`;
        json(res,200,(await sbTudo(q)).sort((a,b)=>_txt(a.data,b.data)||porMomento(a,b))); return true;
      }

      // Tratamento de ponto — dias com horários + resultado (1 funcionário)
      if (method==='GET' && p==='/ponto/admin/dias') {
        if(!adminOk(req)) return naoAutorizado(res);
        const fid=urlObj.searchParams.get('funcionario_id');
        const ini=urlObj.searchParams.get('inicio'), fim=urlObj.searchParams.get('fim');
        if(!fid){ json(res,400,{erro:'Selecione um funcionário.'}); return true; }
        const cfg=await getConfig();
        const fb={jornada_min:cfg.jornada_min, tolerancia_min:cfg.tolerancia_min||0, nome:'Padrão (sistema)', turnos:null};
        const escDe=await montarEscalas([fid]);
        const bs=await sbGet(`batidas?funcionario_id=eq.${fid}&data=gte.${ini}&data=lte.${fim}&select=*&order=momento.asc`);
        const lancs=await sbGet(`lancamentos?funcionario_id=eq.${fid}&data=gte.${ini}&data=lte.${fim}&select=data,tipo`);
        const porDia={}; for(const x of bs){ if(x.correcao_pendente) continue; (porDia[x.data]=porDia[x.data]||[]).push(x); }
        const lmap={}; for(const l of lancs) juntarLanc(lmap,l.data,l.tipo);   /* Codex A187 */
        const aprovs=await sbGet(`aprovacoes?funcionario_id=eq.${fid}&data=gte.${ini}&data=lte.${fim}&select=data,status`);
        const apMap={}; for(const a of aprovs) apMap[a.data]=a.status;
        const sols=await sbGet(`solicitacoes_batida?funcionario_id=eq.${fid}&data=gte.${ini}&data=lte.${fim}&status=eq.pendente&select=data`);
        const solSet=new Set(sols.map(x=>x.data));
        const solRem=await sbGet(`solicitacoes_batida?funcionario_id=eq.${fid}&data=gte.${ini}&data=lte.${fim}&status=eq.pendente&acao=eq.remover&select=id,data,tipo,momento,justificativa`);
        const remPorDia={}; for(const s of solRem){ (remPorDia[s.data]=remPorDia[s.data]||[]).push({id:s.id,tipo:s.tipo,hora:horaSP(s.momento),justificativa:s.justificativa}); }
        const corrs=await sbGet(`correcoes_ponto?funcionario_id=eq.${fid}&data=gte.${ini}&data=lte.${fim}&select=data,tipo,hora_original`);
        const corrPorDia={}; for(const c of corrs){ (corrPorDia[c.data]=corrPorDia[c.data]||{})[c.tipo]=c.hora_original; }
        const fNome=((await sbGet(`funcionarios?id=eq.${enc(fid)}&select=nome`))[0]||{}).nome||'';   /* 15/12/2026: a escala 5x2 é por funcionário */
        const hojeSP=dataSP(), cfg5=escala5x2.config().cfg;
        // todos os dias do intervalo
        const datas=[]; let dt=new Date(ini+'T12:00:00Z'); const fdt=new Date(fim+'T12:00:00Z');
        while(dt<=fdt){ datas.push(dt.toISOString().slice(0,10)); dt.setUTCDate(dt.getUTCDate()+1); }
        const dias=datas.map(data=>{
          const esc=escDe(fid,data,fb);
          const prog=escala5x2.programa(fNome,data);
          if(prog){   /* 15/12/2026: dia da escala 5x2 (ponto/ponto-escala-5x2.js) */
            const tolP=esc.tolerancia_min ?? 0, abonoP=lmap[data], arrP=porDia[data]||[];
            const mmP=minutosDia(arrP);
            const r=ESCALA_5X2.apurarDia(prog,{ trab:mmP.trab, almoco:mmP.almoco, completo:mmP.completo, temBatida:arrP.length>0 },abonoP||null,data,hojeSP,tolP);   /* r.pendente: Codex A185 */
            const horariosP={}; for(const t of ORDEM){ const b=arrP.find(x=>x.tipo===t); horariosP[t]=b?horaSP(b.momento):''; }
            const fotosP = arrP.filter(x=>x.tem_foto).map(x=>({tipo:x.tipo, id:x.id, na_rede:!!x.na_rede, hora:horariosP[x.tipo]||''}));
            return { data, dow:diaSemana(data), escala:'Escala 5x2 ('+hhmmMin(cfg5.jornada_semanal_min).replace(':00','')+'h)', turnos:turnosDoProg(prog,cfg5.intervalo_min),
                     vazio:r.vazio, abono_tipo:abonoP||null, abono: abonoP?TIPO_LABEL[abonoP]:null,
                     feriado_trab: !!abonoP && (abonoP==='feriado'||abonoP==='folga') && arrP.length>0,   /* Codex #1328: folga/feriado lançado à mão e com batida segue editável */
                     feriado_trabalhado:r.feriado_trabalhado, folga_trabalhada:r.folga_trabalhada, abono_min:r.abono_min, falta:r.falta, prog:progResumo(prog), rotulo:r.rotulo,
                     aprovacao: apMap[data]||null, solicitacao: solSet.has(data),
                     horarios:horariosP, trabalhado:r.trabalhado, esperado:r.esperado, saldo:r.saldo, saldo_efetivo:r.saldo_efetivo, tol:tolP, fotos:fotosP, correcoes: corrPorDia[data]||{}, correcoes_pendentes: remPorDia[data]||[], pendente:!!r.pendente };
          }
          const dow=diaSemana(data), esp=esc.jornada_min[String(dow)] ?? 0, tol=esc.tolerancia_min ?? 0, abono=lmap[data];
          const arr=porDia[data]||[];
          const ehFeriadoTrab=(abono==='feriado' && arr.length>0);
          const horarios={}; for(const t of ORDEM){ const b=arr.find(x=>x.tipo===t); horarios[t]=b?horaSP(b.momento):''; }
          let trab, saldo, pendenteD=false;
          if(ehFeriadoTrab){ const mm=minutosDia(arr); trab=mm.trab; saldo=0; pendenteD=mm.pendente; }
          else if(abono){ trab=esp; saldo=0; } else { const mm=minutosDia(arr); trab=mm.trab; pendenteD=mm.pendente; saldo=pendenteD?0:trab-esp; }   /* Codex A185: incompleto = pendência, sem saldo */
          const vazio=(arr.length===0 && !abono);
          const saldoEf = (vazio || ehFeriadoTrab) ? 0 : (Math.abs(saldo)<=tol ? 0 : saldo);
          const fotos = arr.filter(x=>x.tem_foto).map(x=>({tipo:x.tipo, id:x.id, na_rede:!!x.na_rede, hora:horarios[x.tipo]||''}));
          return { data, dow, escala:esc.nome, turnos:(esc.turnos&&esc.turnos[String(dow)])||null,
                   vazio, abono_tipo:abono||null, abono: ehFeriadoTrab?'Feriado trabalhado':(abono?TIPO_LABEL[abono]:null),
                   feriado_trab: ehFeriadoTrab, feriado_trabalhado: ehFeriadoTrab?trab:0,
                   aprovacao: apMap[data]||null, solicitacao: solSet.has(data),
                   horarios, trabalhado:trab, esperado: ehFeriadoTrab?0:esp, saldo, saldo_efetivo:saldoEf, tol, fotos, correcoes: corrPorDia[data]||{}, correcoes_pendentes: remPorDia[data]||[], pendente:pendenteD };
        });
        /* Codex #1378: o dia está dentro das férias pelos lançamentos CRUS (férias + feriado no mesmo dia: as horas valem pelo
           feriado — juntarLanc —, mas o dia continua contando como férias, igual ao relatório do mês) */
        const feriasD=new Set(lancs.filter(l=>l.tipo==='ferias').map(l=>l.data));
        for(const d of dias) d.ferias=feriasD.has(d.data);
        json(res,200,{dias}); return true;
      }

      // Salvar o dia inteiro: edita / cria / exclui as 4 batidas conforme os horários
      if (method==='POST' && p==='/ponto/admin/dia') {
        if(!adminOk(req)) return naoAutorizado(res);
        const b=await readBody(req); const { funcionario_id, data, horarios }=b;
        if(!funcionario_id || !data || !horarios){ json(res,400,{erro:'Dados incompletos.'}); return true; }
        const atuais=await sbGet(`batidas?funcionario_id=eq.${funcionario_id}&data=eq.${data}&correcao_pendente=is.false&select=id,tipo,momento`);
        const mapAtual={}; atuais.forEach(x=>mapAtual[x.tipo]=x);
        const corrs=await sbGet(`correcoes_ponto?funcionario_id=eq.${funcionario_id}&data=eq.${data}&select=tipo,hora_original`);
        const corrMap={}; corrs.forEach(c=>corrMap[c.tipo]=c.hora_original);
        for(const tipo of ORDEM){
          const raw=String(horarios[tipo]||'').trim();
          let val=''; if(/^\d{1,2}:\d{2}$/.test(raw)){ const [hh,mm]=raw.split(':'); val=`${hh.padStart(2,'0')}:${mm}`; }
          const ex=mapAtual[tipo];
          const oldHora = ex ? horaSP(ex.momento) : '';
          const atual = oldHora;
          if(val === atual && !Object.prototype.hasOwnProperty.call(corrMap,tipo)) continue;   // nada muda neste horário
          /* 15/12/2026 (Codex A188): o registro do horário ORIGINAL vem ANTES de mexer na batida — antes a batida mudava primeiro
             e, se o registro falhasse, a próxima tentativa lia o horário novo como "original" e a 1ª alteração se perdia. Agora
             a falha deixa o registro com o original de verdade, e repetir só termina o que faltou. */
          const temCorr = Object.prototype.hasOwnProperty.call(corrMap,tipo);
          const original = temCorr ? corrMap[tipo] : oldHora;   // 1ª edição: original = valor batido
          if(val !== original && !temCorr){
            await sbInsert('correcoes_ponto',{funcionario_id,data,tipo,hora_original:original},'return=minimal');
            corrMap[tipo]=original;
          }
          // aplica na tabela de batidas
          if(val){
            const momento=montarMomento(data,val);
            if(ex){ if(val!==atual) await sbPatch('batidas',`id=eq.${ex.id}`,{momento}); }
            else   await sbInsert('batidas',{funcionario_id,tipo,momento,data},'return=minimal');
          } else if(ex){
            await sbDelete('batidas',`id=eq.${ex.id}`);
          }
          // voltou ao horário batido: o registro de alteração sai (depois de a batida estar certa)
          if(val === original && temCorr){ await sbDelete('correcoes_ponto',`funcionario_id=eq.${funcionario_id}&data=eq.${data}&tipo=eq.${tipo}`); delete corrMap[tipo]; }
        }
        json(res,200,{ok:true, correcoes:corrMap}); return true;
      }

      if (method==='GET' && p==='/ponto/admin/aprovacoes') {
        if(!adminOk(req)) return naoAutorizado(res);
        json(res,200,await sbGet('aprovacoes?select=*,funcionarios(nome,matricula)&status=eq.pendente&order=criado_em.asc')); return true;
      }

      // Solicitações de batida esquecida — pendentes
      if (method==='GET' && p==='/ponto/admin/solicitacoes') {
        if(!adminOk(req)) return naoAutorizado(res);
        try{ await reconciliarOrfas(null,null); }catch(e){ console.warn('[ponto] reconciliar batidas escondidas:', e.message); }   /* Codex A183 */
        json(res,200,await sbGet('solicitacoes_batida?select=*,funcionarios(nome,matricula)&status=eq.pendente&order=criado_em.asc')); return true;
      }
      if (method==='POST' && /^\/ponto\/admin\/solicitacoes\/[^/]+$/.test(p)) {
        if(!adminOk(req)) return naoAutorizado(res);
        const id=p.split('/')[4]; const b=await readBody(req);
        if(!['aprovado','rejeitado'].includes(b.status)){ json(res,400,{erro:'Status inválido.'}); return true; }
        /* 15/12/2026 (Codex A184): a decisão só vale sobre a solicitação AINDA PENDENTE (o banco confere: status=eq.pendente) —
           duas decisões do mesmo pedido dão uma só; a segunda recebe "já decidida". E se o efeito (criar, remover ou corrigir a
           batida) falhar, a decisão é desfeita: o pedido volta pra lista, em vez de ficar "aprovado" sem o ponto. */
        /* Codex #1351: a decisão (e o efeito) na fila da batida do pedido — o sinalizar da mesma batida espera */
        const pre=(await sbGet(`solicitacoes_batida?id=eq.${enc(id)}&select=batida_id`))[0];
        return await emFila(pre && pre.batida_id ? 'batida|'+pre.batida_id : 'sol|'+id, async ()=>{
        /* 16/12/2026 (Codex #1351, acerto): a batida é DA DECISÃO desde ANTES de tomar o pedido — a decisão gravada com a resposta
           atrasada deixava uma janela em que a reconciliação (outro painel) não via pedido pendente e desescondia a batida */
        const bidG=pre && pre.batida_id ? String(pre.batida_id) : null;
        if(bidG) _decidindoBatida.add(bidG);
        try{
        const s=await decidirPendente('solicitacoes_batida', id, b.status);   /* Codex #1351: a resposta perdida não perde a decisão */
        if(!s){ json(res,409,{erro:'Esta solicitação já foi decidida (ou não existe). Recarregue a lista.'}); return true; }
        try{
          if(s.acao==='remover'){
            if(b.status==='aprovado' && s.batida_id){
              await sbDelete('batidas',`id=eq.${s.batida_id}`);                       // confirma a remoção
            } else if(b.status==='rejeitado' && s.batida_id){
              /* Codex #1351: "bateu de novo" é OUTRA batida do mesmo tipo — a própria (que alguém pode ter desescondido) não conta */
              const ativos=await sbGet(`batidas?funcionario_id=eq.${s.funcionario_id}&data=eq.${s.data}&tipo=eq.${s.tipo}&correcao_pendente=is.false&id=neq.${s.batida_id}&select=id`);
              if(ativos[0]) await sbDelete('batidas',`id=eq.${s.batida_id}`);          // já bateu de novo → descarta a antiga
              else await sbPatch('batidas',`id=eq.${s.batida_id}`,{correcao_pendente:false}); // não bateu → restaura a antiga
            }
          } else if(b.status==='aprovado'){
            const ex=await sbGet(`batidas?funcionario_id=eq.${s.funcionario_id}&data=eq.${s.data}&tipo=eq.${s.tipo}&correcao_pendente=is.false&select=id`);
            if(ex[0]) await sbPatch('batidas',`id=eq.${ex[0].id}`,{momento:s.momento});
            else await sbInsert('batidas',{funcionario_id:s.funcionario_id,tipo:s.tipo,momento:s.momento,data:s.data,justificativa:'lançado pelo funcionário (aprovado)'},'return=minimal');
          }
        }catch(e){
          /* Codex #1351: a escrita do efeito pode ter sido GRAVADA com a resposta perdida (o POST não repete) — confere o estado
             antes de reabrir: se o efeito está lá, a decisão fica (reabrir deixaria, por exemplo, um pedido rejeitado com o ponto
             que a aprovação já lançou) */
          if(await efeitoAplicado(s, b.status)){ console.warn('[ponto] solicitação '+id+': a resposta se perdeu, mas o efeito está gravado — decisão mantida'); json(res,200,s); return true; }
          try{ await sbPatch('solicitacoes_batida',`id=eq.${enc(id)}&status=eq.${b.status}`,{status:'pendente',decidido_em:null}); }
          catch(e2){ console.error('[ponto] solicitação '+id+': o efeito falhou e não consegui devolvê-la pra pendente:', e2.message); }
          throw e;
        }
        json(res,200,s); return true;
        }finally{ if(bidG) _decidindoBatida.delete(bidG); }
        });
      }

      if (method==='POST' && /^\/ponto\/admin\/aprovacoes\/[^/]+$/.test(p)) {
        if(!adminOk(req)) return naoAutorizado(res);
        const id=p.split('/')[4]; const b=await readBody(req);
        if(!['aprovado','rejeitado'].includes(b.status)){ json(res,400,{erro:'Status inválido.'}); return true; }
        /* 15/12/2026 (Codex A184): o mesmo da solicitação — só a aprovação PENDENTE é decidida (rejeitar e depois aprovar o
           mesmo almoço dava dois resultados); o efeito que falha devolve a decisão */
        const ap=await decidirPendente('aprovacoes', id, b.status);   /* Codex #1351 */
        if(!ap){ json(res,409,{erro:'Este almoço já foi decidido (ou não existe). Recarregue a lista.'}); return true; }
        // Rejeitado: o almoço passa a contar como o mínimo do dia (1h; na escala 5x2, o intervalo do dia) — empurra o retorno
        let alvo=null;   // Codex #1351: {id, momento} que o retorno deve ter — pra conferir se a escrita entrou mesmo com erro
        if(b.status==='rejeitado') try{
          const cfg=await getConfig();
          const fAp=((await sbGet(`funcionarios?id=eq.${enc(ap.funcionario_id)}&select=nome`))[0]||{}).nome||'';
          const min=almocoMinDoDia(fAp, ap.data, cfg.almoco_minimo||60);   /* 15/12/2026: na escala 5x2, o intervalo do dia */
          const arr=await sbGet(`batidas?funcionario_id=eq.${ap.funcionario_id}&data=eq.${ap.data}&correcao_pendente=is.false&select=id,tipo,momento`);
          const sa=arr.find(x=>x.tipo==='saida_almoco'), ra=arr.find(x=>x.tipo==='retorno_almoco');
          if(sa && ra){
            const novo=new Date(new Date(sa.momento).getTime()+min*60000).toISOString();
            alvo={id:ra.id, momento:novo};
            await sbPatch('batidas',`id=eq.${ra.id}`,{momento:novo});
          }
        }catch(e){
          /* Codex #1351: a escrita pode ter entrado com a resposta perdida — o retorno já está no lugar? então a decisão fica */
          if(alvo){ try{ const r=(await sbGet(`batidas?id=eq.${enc(alvo.id)}&select=momento`))[0];
            if(r && Date.parse(r.momento)===Date.parse(alvo.momento)){ json(res,200,ap); return true; } }catch(e3){} }
          try{ await sbPatch('aprovacoes',`id=eq.${enc(id)}&status=eq.rejeitado`,{status:'pendente',decidido_em:null}); }
          catch(e2){ console.error('[ponto] aprovação '+id+': o efeito falhou e não consegui devolvê-la pra pendente:', e2.message); }
          throw e;
        }
        json(res,200,ap); return true;
      }

      if (method==='GET' && p==='/ponto/admin/lancamentos') {
        if(!adminOk(req)) return naoAutorizado(res);
        const ini=urlObj.searchParams.get('inicio'), fim=urlObj.searchParams.get('fim');
        let q='lancamentos?select=*,funcionarios(nome,matricula)';
        if(ini) q+=`&data=gte.${ini}`; if(fim) q+=`&data=lte.${fim}`;
        json(res,200,(await sbTudo(q)).sort((a,b)=>_txt(b.data,a.data))); return true;
      }

      if (method==='POST' && p==='/ponto/admin/lancamentos') {
        if(!adminOk(req)) return naoAutorizado(res);
        const b=await readBody(req); const { funcionario_id, inicio, fim, tipo, observacao }=b;
        if(!funcionario_id||!inicio||!tipo){ json(res,400,{erro:'Funcionário, data e tipo são obrigatórios.'}); return true; }
        if(!TIPO_LANC.includes(tipo)){ json(res,400,{erro:'Tipo inválido.'}); return true; }
        const rows=[]; let d=new Date(inicio+'T12:00:00Z'); const fdt=new Date((fim||inicio)+'T12:00:00Z');
        while(d<=fdt){ rows.push({funcionario_id,data:d.toISOString().slice(0,10),tipo,observacao:observacao||null}); d.setUTCDate(d.getUTCDate()+1); }
        await sbUpsert('lancamentos','funcionario_id,data,tipo',rows);
        json(res,200,{ok:true,dias:rows.length}); return true;
      }

      if (method==='DELETE' && /^\/ponto\/admin\/lancamentos\/[^/]+$/.test(p)) {
        if(!adminOk(req)) return naoAutorizado(res);
        const id=p.split('/')[4];
        await sbDelete('lancamentos',`id=eq.${enc(id)}`);
        json(res,200,{ok:true}); return true;
      }

      // ───────── REDE DO GALPÃO (anti-GPS falso) ─────────
      if (method==='GET' && p==='/ponto/admin/rede') {
        if(!adminOk(req)) return naoAutorizado(res);
        const cfg=await getConfig();
        const ips=(cfg.ips_galpao||'').split(',').map(s=>s.trim()).filter(Boolean);
        const atual=ipDe(req);
        json(res,200,{ ips, ip_atual:atual, registrado: ips.includes(atual) }); return true;
      }
      if (method==='POST' && p==='/ponto/admin/rede') {
        if(!adminOk(req)) return naoAutorizado(res);
        const cfg=await getConfig();
        const ips=(cfg.ips_galpao||'').split(',').map(s=>s.trim()).filter(Boolean);
        const atual=ipDe(req);
        if(!atual){ json(res,400,{erro:'Não consegui ler o IP desta conexão.'}); return true; }
        if(!ips.includes(atual)) ips.push(atual);
        await sbPatch('config',`id=eq.1`,{ips_galpao:ips.join(',')});
        json(res,200,{ ok:true, ips, ip_atual:atual }); return true;
      }
      if (method==='POST' && p==='/ponto/admin/rede-remover') {
        if(!adminOk(req)) return naoAutorizado(res);
        const b=await readBody(req); const alvo=String(b.ip||'').trim();
        const cfg=await getConfig();
        const ips=(cfg.ips_galpao||'').split(',').map(s=>s.trim()).filter(Boolean).filter(x=>x!==alvo);
        await sbPatch('config',`id=eq.1`,{ips_galpao:ips.join(',')});
        json(res,200,{ ok:true, ips }); return true;
      }
      // Foto de uma batida (miniatura/ampliar no admin)
      if (method==='GET' && /^\/ponto\/admin\/foto\/[^/]+$/.test(p)) {
        if(!adminOk(req)) return naoAutorizado(res);
        const id=p.split('/')[4];
        const r=await sbGet(`fotos_batida?batida_id=eq.${enc(id)}&select=imagem,criado_em`);
        if(!r[0]){ json(res,404,{erro:'Foto não encontrada.'}); return true; }
        /* 15/11 (P1 nº 1): o que foi guardado ANTES desta validação pode não ser imagem — não vai pra tela do gestor */
        if(!fotoValida(r[0].imagem)){ json(res,404,{erro:'Foto guardada não é uma imagem válida.'}); return true; }
        json(res,200,{ imagem:r[0].imagem, criado_em:r[0].criado_em }); return true;
      }


      if (method==='POST' && p==='/ponto/admin/lancamento-dia') {
        if(!adminOk(req)) return naoAutorizado(res);
        const b=await readBody(req); const { funcionario_id, data, tipo }=b;
        if(!funcionario_id || !data){ json(res,400,{erro:'Dados incompletos.'}); return true; }
        /* 15/12/2026 (Codex A186): valida ANTES de apagar, e o novo entra antes de o antigo sair — tipo inválido ou gravação que
           falha deixam o dia como estava. Só a remoção pedida (sem tipo) deixa o dia sem lançamento. */
        if(tipo && !TIPO_LANC.includes(tipo)){ json(res,400,{erro:'Tipo inválido.'}); return true; }
        await emFila(funcionario_id+'|'+data, async ()=>{   /* Codex #1351: uma troca por funcionário+dia de cada vez */
          if(tipo){
            const doDia=`funcionario_id=eq.${enc(funcionario_id)}&data=eq.${enc(data)}`;
            const jaTinha=(await sbGet(`lancamentos?${doDia}&tipo=eq.${enc(tipo)}&select=id`)).length>0;
            await sbUpsert('lancamentos','funcionario_id,data,tipo',[{funcionario_id,data,tipo,observacao:null}]);
            try{ await sbDelete('lancamentos',`${doDia}&tipo=neq.${enc(tipo)}`); }
            catch(e){
              /* 16/12/2026 (Codex #1351, acerto): o antigo não saiu — a troca não pode ficar pela metade (os dois juntos, e a
                 prioridade já aplicando o novo com a tela dizendo "erro"). Se a remoção entrou com a resposta perdida (só o
                 novo no dia), a troca está feita; senão desfaz o novo e o dia volta a ser o de antes. */
              let resto=null; try{ resto=await sbGet(`lancamentos?${doDia}&select=tipo`); }catch(e2){}
              if(resto && resto.every(l=>l.tipo===tipo)) return;
              /* … e só desfaz com a releitura CONFIRMANDO que o antigo ficou (sem confirmar, desfazer podia zerar o dia) */
              if(resto && !jaTinha){ try{ await sbDelete('lancamentos',`${doDia}&tipo=eq.${enc(tipo)}`); }catch(e3){ console.error('[ponto] lançamento '+data+': não consegui desfazer o novo:', e3.message); } }
              throw e;
            }
          } else {
            await sbDelete('lancamentos',`funcionario_id=eq.${enc(funcionario_id)}&data=eq.${enc(data)}`);
          }
        });
        json(res,200,{ok:true}); return true;
      }

      // ───────── ESCALAS ─────────
      if (method==='GET' && p==='/ponto/admin/escalas') {
        if(!adminOk(req)) return naoAutorizado(res);
        const l=await escalasFixas.listar(); json(res,l.status,l.corpo); return true;
      }
      if (method==='POST' && p==='/ponto/admin/escalas') {
        if(!adminOk(req)) return naoAutorizado(res);
        const r=await escalasFixas.cadastrar(await readBody(req));
        json(res,r.status,r.corpo); return true;
      }
      if (method==='POST' && /^\/ponto\/admin\/escalas\/[^/]+$/.test(p)) {
        if(!adminOk(req)) return naoAutorizado(res);
        const b=await readBody(req), r=await escalasFixas.editar(p.split('/')[4], b, { vale_desde:b.vale_desde, corrigir_passado:b.corrigir_passado===true });
        json(res,r.status,r.corpo); return true;
      }
      if (method==='DELETE' && /^\/ponto\/admin\/escalas\/[^/]+$/.test(p)) {
        if(!adminOk(req)) return naoAutorizado(res);
        const r=await escalasFixas.excluir(p.split('/')[4]);
        json(res,r.status,r.corpo); return true;
      }

      // ───────── ATRIBUIÇÕES (escala vigente por funcionário) ─────────
      if (method==='GET' && p==='/ponto/admin/atribuicoes') {
        if(!adminOk(req)) return naoAutorizado(res);
        const fid=urlObj.searchParams.get('funcionario_id');
        let q='escala_funcionario?select=*,escalas(nome),funcionarios(nome)';
        if(fid) q+=`&funcionario_id=eq.${fid}`;
        json(res,200,(await sbTudo(q)).sort((a,b)=>_txt(b.vigencia_inicio,a.vigencia_inicio))); return true;
      }
      if (method==='POST' && p==='/ponto/admin/atribuicoes') {
        if(!adminOk(req)) return naoAutorizado(res);
        const b=await readBody(req), r=await escalasFixas.atribuir(b.funcionario_ids, b.escala_id, b.vigencia_inicio);
        json(res,r.status,r.corpo); return true;
      }
      if (method==='DELETE' && /^\/ponto\/admin\/atribuicoes\/[^/]+$/.test(p)) {
        if(!adminOk(req)) return naoAutorizado(res);
        const r=await escalasFixas.tirarAtribuicao(p.split('/')[4], urlObj.searchParams.get('passado')==='1');
        json(res,r.status,r.corpo); return true;
      }

      // ───────── ESCALA 5x2: A PROGRAMAÇÃO (15/12/2026) ─────────
      if (method==='GET' && p==='/ponto/admin/programacao') {
        if(!adminOk(req)) return naoAutorizado(res);
        const ini=urlObj.searchParams.get('inicio'), fim=urlObj.searchParams.get('fim');
        const k=escala5x2.config();
        /* quem está na escala e não casa com nenhum cadastro ativo (o primeiro nome) — o painel avisa: pra esse, a escala não vale */
        const ativos=new Set((await sbGet('funcionarios?ativo=eq.true&select=nome')).map(f=>ESCALA_5X2.chaveNome(f.nome)));
        const semCadastro=k.cfg.funcionarios.filter(n=>!ativos.has(ESCALA_5X2.chaveNome(n)));
        const avAj=escala5x2.avisosAjuste().map(a=>a.motivo).join(' · ');
        json(res,200,{ config:k.cfg, origem:k.origem, aviso:[k.aviso,avAj].filter(Boolean).join(' · ')||null, funcionarios:k.cfg.funcionarios, sem_cadastro:semCadastro, tipos:ESCALA_5X2.TIPOS_EXCECAO, cores:ESCALA_5X2.COR, dias:escala5x2.calendario(ini,fim) }); return true;
      }
      if (method==='POST' && p==='/ponto/admin/programacao') {
        if(!adminOk(req)) return naoAutorizado(res);
        const b=await readBody(req);
        const c=JSON.parse(JSON.stringify(escala5x2.config().cfg));
        c.excecoes=c.excecoes||{}; c.feriados=c.feriados||{};
        let motivo='';
        /* Codex #1328: período acima de 120 dias é RECUSADO (antes era cortado em silêncio e o resto voltava pro rodízio) */
        const datasDe=(a,z)=>{ const out=[]; if(!/^\d{4}-\d{2}-\d{2}$/.test(String(a||''))) return out; let t=new Date(a+'T12:00:00Z'); const f=new Date((z||a)+'T12:00:00Z'); for(let i=0;t<=f;i++){ if(i>=120) return null; out.push(t.toISOString().slice(0,10)); t.setUTCDate(t.getUTCDate()+1); } return out; };
        if(b.acao==='excecao'){
          const ds=datasDe(b.inicio,b.fim);
          if(ds===null){ json(res,400,{erro:'Período longo demais: no máximo 120 dias por vez.'}); return true; }
          if(!ds.length){ json(res,400,{erro:'Informe a data (e o fim, se for um período).'}); return true; }
          const quem=String(b.quem||'').trim();
          const e={ quem, tipo:b.tipo };
          if(b.tipo==='especial'){ Object.assign(e,{ entrada:b.entrada, saida:b.saida, almoco_ini:b.almoco_ini||undefined, almoco_fim:b.almoco_fim||undefined, trabalho_min:Number(b.trabalho_min), abono_min:Number(b.abono_min||0) }); }
          if(b.obs) e.obs=String(b.obs).slice(0,200);
          for(const d of ds){ const l=(c.excecoes[d]||[]).filter(x=>x && ESCALA_5X2.chaveNome(x.quem)!==ESCALA_5X2.chaveNome(quem)); l.push(Object.assign({},e)); c.excecoes[d]=l; }
          motivo=`exceção ${b.tipo} · ${quem} · ${ds[0]}${ds.length>1?' a '+ds[ds.length-1]:''}`;
        } else if(b.acao==='remover'){
          const l=(c.excecoes[b.data]||[]).filter(x=>x && ESCALA_5X2.chaveNome(x.quem)!==ESCALA_5X2.chaveNome(b.quem));
          if(l.length) c.excecoes[b.data]=l; else delete c.excecoes[b.data];
          motivo=`remove exceção · ${b.quem} · ${b.data}`;
        } else if(b.acao==='feriado'){
          if(!String(b.nome||'').trim()){ json(res,400,{erro:'Dê o nome do feriado.'}); return true; }
          c.feriados[b.data]=String(b.nome).trim().slice(0,80); motivo=`feriado ${b.data} ${c.feriados[b.data]}`;
        } else if(b.acao==='remover_feriado'){
          delete c.feriados[b.data]; motivo=`remove feriado ${b.data}`;
        } else if(b.acao==='jornada'){
          for(const k of ['jornada_diaria_min','jornada_semanal_min','intervalo_min']) if(b[k]!==undefined) c[k]=Number(b[k]);
          for(const k of ['entrada','saida']) if(b[k]!==undefined) c[k]=String(b[k]);
          motivo='jornada';
        } else { json(res,400,{erro:'Ação desconhecida.'}); return true; }
        const r=escala5x2.salvar(c,'admin',motivo);
        if(!r.ok){ json(res,400,{erro:r.erro}); return true; }
        json(res,200,{ok:true}); return true;
      }

      if (method==='GET' && p==='/ponto/admin/relatorio') {
        if(!adminOk(req)) return naoAutorizado(res);
        const ano=+urlObj.searchParams.get('ano'), mes=+urlObj.searchParams.get('mes');
        const { inicio, fim }=limitesMes(ano,mes);
        const cfg=await getConfig(); const tol=cfg.tolerancia_min||0;
        const fb={jornada_min:cfg.jornada_min, tolerancia_min:tol};
        const funcs=await sbTudo('funcionarios?select=id,nome,matricula,ativo');
        const fmap={}; funcs.forEach(f=>fmap[f.id]=f);
        const bs=(await sbTudo(`batidas?select=*&correcao_pendente=is.false&data=gte.${inicio}&data=lte.${fim}`)).sort(porMomento);   /* Codex A190: o mês inteiro, ou erro */
        const lancs=await sbTudo(`lancamentos?select=id,funcionario_id,data,tipo&data=gte.${inicio}&data=lte.${fim}`);
        const bat={}; for(const x of bs){ (bat[x.funcionario_id]=bat[x.funcionario_id]||{}); (bat[x.funcionario_id][x.data]=bat[x.funcionario_id][x.data]||[]).push(x); }
        const lmap={}; for(const l of lancs) juntarLanc((lmap[l.funcionario_id]=lmap[l.funcionario_id]||{}),l.data,l.tipo);   /* Codex A187 */
        const fids=new Set([...Object.keys(bat), ...Object.keys(lmap)].map(Number));
        /* Codex #1328: quem está na escala 5x2 entra no relatório mesmo sem nenhuma batida no mês — senão as faltas dele não aparecem */
        { const c5=escala5x2.config().cfg; if(fim>=c5.vigencia){ const nomes5=new Set(c5.funcionarios.map(ESCALA_5X2.chaveNome)); for(const f of funcs) if(f.ativo!==false && nomes5.has(ESCALA_5X2.chaveNome(f.nome))) fids.add(Number(f.id)); } }
        const escDe=await montarEscalas([...fids]);
        const todasDatas=[]; let dd=new Date(inicio+'T12:00:00Z'); const fdd=new Date(fim+'T12:00:00Z');
        while(dd<=fdd){ todasDatas.push(dd.toISOString().slice(0,10)); dd.setUTCDate(dd.getUTCDate()+1); }
        const feriasPorFunc={}; for(const l of lancs) if(l.tipo==='ferias') (feriasPorFunc[l.funcionario_id]=feriasPorFunc[l.funcionario_id]||new Set()).add(l.data);
        const relatorio=[];
        for(const fid of fids){
          const f=fmap[fid]||{nome:'(removido)',matricula:''};
          const r=agregar(bat[fid]||{}, lmap[fid]||{}, (dia)=>escDe(fid,dia,fb), cfg.almoco_minimo, todasDatas, (dia)=>escala5x2.programa(f.nome,dia), dataSP(), feriasPorFunc[fid]||new Set());
          relatorio.push({funcionario_id:fid,nome:f.nome,matricula:f.matricula,...r});
        }
        relatorio.sort((a,b)=>(a.nome||'').localeCompare(b.nome||''));
        json(res,200,{inicio,fim,tolerancia:tol,relatorio}); return true;
      }

    } catch (e) {
      console.error('[ponto] erro:', e.message);
      json(res,500,{erro:e.message}); return true;
    }

    return false; // /ponto/* desconhecido → cai no 404 global
  };
}

// ── Interface compatível com config/empresas ─────────────────────────
module.exports = {
  id: 'ponto',
  nome: 'Ponto (Registro)',
  rotinas: {},
  routes,
  crons: {}
};
