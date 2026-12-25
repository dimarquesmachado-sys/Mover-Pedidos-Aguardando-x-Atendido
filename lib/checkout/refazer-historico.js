'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   REFAZER O HISTÓRICO COM UM DISPARO SÓ (24/12/2026) — as três empresas (e as próximas), num clique.

   O caso: pra corrigir outubro e novembro da AMBTotal o dono abriu, um de cada vez, o link da fatura, o status dela, o backfill
   de um mês, o status, o do outro mês — e um deploy no meio matou a rodada e mandou começar de novo. Faltavam a Girassol e a
   GOOD. O dono: "já não pode fazer 1 disparo, pega tudo q vc quiser, se cair ou tiver deploy reinicia automático? faz aí, senão
   fica mta URL toda hora, atrapalha e cansativo".

   Não há motor novo aqui: as duas metades já existiam e já sobrevivem a um deploy —
     · a fatura do ML (lib/checkout/ml-billing + ml-billing-retomada): a rodada fica em disco e continua de onde parou;
     · o histórico em fatias (lib/checkout/backfill-plano-empresa): fora do horário do galpão, uma empresa por vez, idem.
   Esta peça só põe uma depois da outra, em cada empresa, e guarda em disco em que etapa está (`_refazer_historico.json`):
     fatura → historico → fim   (ou `erro`: a fatura não veio inteira; ou `parado`: o dono parou)

   AS REGRAS
     · o histórico só começa com a fatura INTEIRA (sem o frete do comprador e os afiliados o mês sairia errado de novo);
     · a fatura é lida por uma empresa de cada vez, e nenhum histórico começa enquanto uma empresa ainda lê a dela — "nunca duas
       frentes pesadas juntas" (as empresas dividem o mesmo servidor). A que dá erro deixa de segurar as outras;
     · plano de outra origem em andamento não é atropelado: espera ele terminar;
     · disparar de novo com um em andamento não recomeça nada (clique duplo, a 2ª requisição do navegador);
     · abrir a página (GET) nunca dispara: quem dispara é o botão (POST).

   GET  <prefixo>/refazer-historico          → a página (o botão e o andamento das empresas); ?json=1 → o mesmo em JSON
   POST <prefixo>/refazer-historico?acao=iniciar|parar   → vale pras empresas todas. Só admin (chave ou sessão).
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const fat = require('../backfill-fatiado');
const retomada = require('./ml-billing-retomada');

const ARQUIVO = '_refazer_historico.json';
const ORIGEM = 'refazer';                    /* a origem do plano que esta peça cria (lib/backfill-fatiado.criar) */
const PERIODOS_FATURA = retomada.TETO;       /* todos os que a conta tem */
const ESPERA_BOOT_MS = 3 * 60000;            /* o boot assenta; e se vier outro deploy em seguida, não gasta à toa */
const ENTRE_TENTATIVAS_MS = 10 * 60000, MAX_TENTATIVAS = 20;
const ATIVAS = ['fatura', 'historico'];

const _empresas = new Map();                 /* empresa → { empresa, cacheDir, plano, lerFatura, nome, inicioVendas, desde, tocando } */

const hojeSP = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(ms));
/* o período: do começo do ano (ou das vendas da empresa) ao fim do mês passado — em janeiro, o ano que acabou inteiro */
function periodoPadrao(inicioVendas, agora) {
  const h = hojeSP(agora);
  const u = new Date(h.slice(0, 7) + '-01T12:00:00Z'); u.setUTCDate(0);
  const ate = u.toISOString().slice(0, 10);
  return { de: require('./saude-dados-empresa').inicioEsperado(ate.slice(0, 4), inicioVendas), ate };
}

function ler(cacheDir) {
  try { const r = JSON.parse(fs.readFileSync(path.join(cacheDir, ARQUIVO), 'utf8')); return (r && typeof r === 'object' && r.etapa) ? r : null; } catch (e) { return null; }
}
function gravar(cacheDir, r) {
  try { require('../escrita-atomica').gravarAtomico(path.join(cacheDir, ARQUIVO), JSON.stringify(r)); return true; } catch (e) { return false; }
}
const ativa = (r) => !!(r && ATIVAS.includes(r.etapa));

/* a empresa entra na lista (o agendador dela chama no boot) */
function ligar(o) {
  for (const n of ['empresa', 'cacheDir', 'plano', 'lerFatura']) if (!o || o[n] == null) throw new Error('lib/checkout/refazer-historico: falta ' + n);
  _empresas.set(o.empresa, Object.assign({ desde: Date.now(), tocando: false }, o));
}

/* a rodada da fatura em disco (lib/checkout/ml-billing-retomada) é DESTE disparo? A que começou antes traz períodos lidos antes
   (Codex #1746): não serve de prova nem é continuada — a leitura começa do zero; a que começou depois retoma de onde parou */
function rodadaDaFatura(cacheDir) { try { return JSON.parse(fs.readFileSync(path.join(cacheDir, retomada.ARQUIVO), 'utf8')); } catch (e) { return null; } }
const destaVez = (r, reg) => !!(r && Date.parse(r.inicio) >= Date.parse(reg.criado));
/* a fatura foi relida INTEIRA depois do disparo? (o registro só ganha `fim` com todos os períodos inteiros e gravados) */
function faturaPronta(cacheDir, reg) {
  const r = rodadaDaFatura(cacheDir);
  return destaVez(r, reg) && !!r.fim && Number(r.pedidos) >= PERIODOS_FATURA;
}
/* (Codex #1746) TODA LEITURA da fatura fora do disparo (o agendador, a rotina da madrugada, a rota /ml-billing) passa por aqui: com um
   disparo na etapa da fatura, em qualquer empresa, ela não roda — o disparo relê tudo, e duas empresas lendo juntas estouram o
   limite do ML e dividem a memória. Rodando, ela conta como leitura em curso pro disparo que começar depois. */
async function lerAgendada(empresa, fn) {
  const e = _empresas.get(empresa);
  if (disparoNaFatura()) return 'adiada';
  if (!e) return fn();
  e.lendo = (e.lendo || 0) + 1;
  try { return await fn(); } finally { e.lendo--; }
}
/* o disparo está com a fatura? — a etapa em disco, ou a leitura dele ainda em curso (parado no meio, ela termina o que começou) */
function disparoNaFatura() { for (const x of _empresas.values()) if (x.disparo) return true; return algumaNaFatura(); }
function algumaNaFatura() { for (const x of _empresas.values()) { const r = ler(x.cacheDir); if (r && r.etapa === 'fatura') return true; } return false; }
/* (Codex #1746) a fatura tem a vez? — com um disparo nessa etapa, ou uma leitura em curso, NENHUM plano de histórico começa outra
   fatia (lib/checkout/backfill-plano-empresa › ocupado), nem o que já existia antes do disparo; e a leitura espera a fatia que
   já está rodando. As duas frentes são pesadas e dividem o mesmo servidor. */
function seguraFatura() { for (const e of _empresas.values()) if (e.lendo) return true; return algumaNaFatura(); }
/* o plano ainda tem trabalho? — fatia na fila, ou com erro passageiro que o motor vai devolver pra fila sozinho (até 3 rodadas) */
function planoAndando(pl) {
  return !!(pl && !pl.parado && (fat.proxima(pl) || (pl.fatias.some((f) => f.estado === 'erro' && f.transitorio) && Number(pl.retentativas_auto || 0) < 3)));
}
/* outra empresa ainda na etapa da fatura? */
function outraNaFatura(empresa) {
  for (const [nome, e] of _empresas) { if (nome === empresa) continue; const r = ler(e.cacheDir); if (r && r.etapa === 'fatura') return nome; }
  return null;
}
function outraLendo(empresa) { for (const [nome, e] of _empresas) if (nome !== empresa && e.lendo) return nome; return null; }

/* o plano em disco é o deste disparo? */
function ehMeu(pl, reg) { return !!(pl && pl.origem === ORIGEM && pl.de === reg.de && pl.ate === reg.ate && Date.parse(pl.criado) >= Date.parse(reg.criado)); }
function mudar(e, reg, novo) { const r = Object.assign({}, reg, novo); return gravar(e.cacheDir, r) ? r : null; }

/* um passo da empresa. Chamado de minuto em minuto; devolve o que fez (o teste e o log leem) */
async function tocar(empresa, agora) {
  const e = _empresas.get(empresa);
  if (!e || e.tocando) return 'nada';
  const t = agora == null ? Date.now() : agora;
  let reg = ler(e.cacheDir);
  if (!ativa(reg)) return 'nada';
  if (t - e.desde < ESPERA_BOOT_MS) return 'esperando o boot';
  e.tocando = true;
  try {
    if (reg.etapa === 'fatura') {
      if (!faturaPronta(e.cacheDir, reg)) {
        if (outraLendo(empresa)) return 'esperando a fatura de outra empresa';
        if (e.lendo) return 'esperando a leitura agendada';
        if (require('./backfill-plano-empresa').fatiaRodando()) return 'esperando a fatia em curso';
        if (reg.proxima && t < Date.parse(reg.proxima)) return 'esperando pra tentar a fatura de novo';
        const n = (Number(reg.tentativas) || 0) + 1;
        if (n > MAX_TENTATIVAS) { mudar(e, reg, { etapa: 'erro', msg: 'a fatura do Mercado Livre não veio inteira depois de ' + MAX_TENTATIVAS + ' tentativas — o histórico NÃO foi refeito', fim: new Date(t).toISOString() }); return 'erro na fatura'; }
        /* a tentativa vai pro disco ANTES: se o disco recusa, não lê (senão a conta nunca chegaria ao teto) */
        reg = mudar(e, reg, { tentativas: n, proxima: new Date(t + ENTRE_TENTATIVAS_MS).toISOString() });
        if (!reg) return 'disco recusou';
        e.lendo = (e.lendo || 0) + 1; e.disparo = true;
        try { await e.lerFatura(PERIODOS_FATURA, { doZero: !destaVez(rodadaDaFatura(e.cacheDir), reg) }); }
        catch (x) { console.error('[refazer-' + empresa + '] fatura:', x && x.message); } finally { e.lendo--; e.disparo = false; }
        reg = ler(e.cacheDir);                       /* o dono pode ter parado enquanto lia */
        if (!reg || reg.etapa !== 'fatura') return 'parado';
        if (!faturaPronta(e.cacheDir, reg)) return 'fatura incompleta';
      }
      return mudar(e, reg, { etapa: 'historico', fatura_pronta: new Date().toISOString(), proxima: null }) ? 'fatura pronta' : 'disco recusou';
    }
    /* ── histórico ── */
    const pl = fat.ler(e.cacheDir);
    if (!ehMeu(pl, reg)) {
      /* já tinha criado o dela e outro plano entrou no lugar (alguém mandou): não disputa — recriar recomeçaria tudo */
      if (reg.plano) { mudar(e, reg, { etapa: 'erro', msg: 'outro plano de backfill entrou no lugar deste antes do fim', fim: new Date(t).toISOString() }); return 'plano trocado'; }
      if (outraNaFatura(empresa)) return 'esperando a fatura de outra empresa';
      if (planoAndando(pl)) return 'esperando outro plano terminar';
      e.plano.criarPlano(reg.de, reg.ate, 10, ORIGEM);
      mudar(e, reg, { plano: true });
      return 'plano criado';
    }
    if (!reg.plano) reg = mudar(e, reg, { plano: true }) || reg;   /* caiu entre criar o plano e anotar: o plano é este mesmo */
    if (pl.parado) return 'plano parado';
    if (planoAndando(pl)) return 'refazendo';
    const res = fat.resumo(pl);
    mudar(e, reg, { etapa: 'fim', com_erro: res.com_erro, fim: new Date(t).toISOString() });
    return 'fim';
  } catch (x) { console.error('[refazer-' + empresa + ']', x && x.message); return 'falhou'; } finally { e.tocando = false; }
}

/* dispara em todas as empresas ligadas. A que já está em andamento segue como está */
function iniciar(agora) {
  const t = agora == null ? Date.now() : agora;
  const out = {};
  for (const [nome, e] of _empresas) {
    if (ativa(ler(e.cacheDir))) { out[nome] = 'já em andamento'; continue; }
    const per = periodoPadrao(e.inicioVendas, t);
    if (per.de > per.ate) { out[nome] = 'sem mês fechado pra refazer'; continue; }
    out[nome] = gravar(e.cacheDir, { etapa: 'fatura', de: per.de, ate: per.ate, criado: new Date(t).toISOString(), tentativas: 0 }) ? 'iniciado' : 'não consegui gravar em disco';
  }
  return out;
}
/* para tudo: a fatia em curso termina e ela não segue */
function parar() {
  const out = {};
  for (const [nome, e] of _empresas) {
    const reg = ler(e.cacheDir);
    if (!ativa(reg)) { out[nome] = 'não estava rodando'; continue; }
    const pl = fat.ler(e.cacheDir);
    /* (Codex #1746) mesmo sem fatia na fila: a que falhou por motivo passageiro voltaria sozinha em 15 min (o motor não lê este registro) */
    const okP = (reg.etapa === 'historico' && ehMeu(pl, reg)) ? fat.parar(e.cacheDir) : true;
    out[nome] = (okP && mudar(e, reg, { etapa: 'parado', fim: new Date().toISOString() })) ? 'parado' : 'não consegui gravar em disco';
  }
  return out;
}

function status() {
  return Array.from(_empresas.values()).map((e) => {
    const reg = ler(e.cacheDir), nome = e.nome || e.empresa;
    if (!reg) return { empresa: e.empresa, nome, etapa: 'nunca', texto: 'nunca disparado' };
    const o = { empresa: e.empresa, nome, etapa: reg.etapa, de: reg.de, ate: reg.ate, criado: reg.criado, fim: reg.fim || null };
    const pl = fat.ler(e.cacheDir);
    const r = ehMeu(pl, reg) ? fat.resumo(pl) : null;
    if (r && reg.etapa !== 'fatura') Object.assign(o, { progresso: r.progresso, fatias: r.total, feitas: r.concluidas, com_erro: r.com_erro });
    let espera = null; try { const m = e.plano.status().motor; espera = (m && m.proximo && m.proximo.motivo) || null; } catch (x) { espera = null; }
    const partes = r ? r.concluidas + ' de ' + r.total + ' partes prontas' : '';
    o.texto = reg.etapa === 'fatura' ? (e.lendo ? 'lendo a fatura do Mercado Livre' : 'na fila pra ler a fatura do Mercado Livre')
      : reg.etapa === 'historico' ? (!r ? 'fatura pronta, na fila pra refazer o histórico' : (r.parado ? 'pausado: ' + (r.motivo_parada || 'parado na mão') : 'refazendo o histórico: ' + partes) + (espera && !r.parado ? ' (' + espera + ')' : ''))
        : reg.etapa === 'fim' ? 'terminou' + (reg.com_erro ? ', com ' + reg.com_erro + ' parte(s) com erro' : '')
          : reg.etapa === 'parado' ? 'parado por você' + (partes ? ': ' + partes : '') : (reg.msg || 'parou com erro');
    return o;
  });
}

const PAGINA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Refazer histórico</title>
<style>body{margin:0;padding:14px;max-width:560px;font:15px/1.4 system-ui,sans-serif;background:#0f172a;color:#e2e8f0}h1{font-size:17px;margin:0 0 8px}
.l{border-top:1px solid #334155;padding:8px 0}.l b{margin-right:6px}.p{color:#94a3b8;font-size:13px}button{font:inherit;padding:6px 12px;border:0;border-radius:6px;background:#2563eb;color:#fff;cursor:pointer}
button.s{background:#334155;margin-left:6px}#m{margin:8px 0}</style></head><body><h1>Refazer o histórico das empresas</h1>
<div><button id="i">Refazer tudo</button><button class="s" id="x">Parar</button></div><div id="m" class="p" role="status"></div><div id="e"></div>
<p class="p">Relê a fatura do Mercado Livre e refaz os meses já fechados, fora do horário do galpão. Continua sozinho depois de um deploy: pode fechar esta página.</p>
<script>
/* quem abriu com a chave (?k=) segue com ela, no cabeçalho — nunca na URL dos pedidos (Codex #1746) */
var B=location.pathname,K=new URLSearchParams(location.search).get('k'),H=K?{'x-admin-key':K}:{},$=function(i){return document.getElementById(i)};
function dia(s){return s?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):''}
function pinta(d){var c=$('e');c.textContent='';d.empresas.forEach(function(x){var l=document.createElement('div');l.className='l';var b=document.createElement('b');b.textContent=x.nome;l.appendChild(b);
l.appendChild(document.createTextNode(x.texto));if(x.de){var p=document.createElement('div');p.className='p';p.textContent=dia(x.de)+' a '+dia(x.ate);l.appendChild(p)}c.appendChild(l)})}
function le(){return fetch(B+'?json=1',{credentials:'same-origin',headers:H}).then(function(r){return r.json()}).then(function(d){if(d.ok)pinta(d);else throw 0}).catch(function(){$('m').textContent='Sem resposta do servidor. Tento de novo em 20 segundos.'})}
function faz(a,t){$('m').textContent='Enviando…';fetch(B+'?acao='+a,{method:'POST',credentials:'same-origin',headers:H}).then(function(r){return r.json()}).then(function(d){$('m').textContent=d.ok?t:(d.erro||'Não deu certo.');le()}).catch(function(){$('m').textContent='Não deu certo. Tente de novo.'})}
$('i').onclick=function(){faz('iniciar','Disparado. Pode fechar a página.')};$('x').onclick=function(){faz('parar','Parado.')};le();setInterval(le,20000);
</script></body></html>`;

/* a rota, já com a admissão conferida por quem chama (lib/checkout/backfill-plano-empresa › _admin) */
function rota(req, res, urlObj, method, json) {
  if (method === 'POST') {
    const recusa = require('../http/acao-segura').recusaCsrf(req, method);
    if (recusa) { json(res, 403, { ok: false, erro: recusa }); return true; }
    const acao = urlObj.searchParams.get('acao');
    if (acao !== 'iniciar' && acao !== 'parar') { json(res, 400, { ok: false, erro: 'use acao=iniciar ou acao=parar' }); return true; }
    const r = acao === 'iniciar' ? iniciar() : parar();
    const falhou = Object.keys(r).filter((k) => /^não consegui/.test(r[k]));
    if (falhou.length) { json(res, 500, { ok: false, erro: 'não consegui gravar em disco: ' + falhou.join(', '), resultado: r }); return true; }
    json(res, 200, { ok: true, resultado: r });
    return true;
  }
  if (method !== 'GET') { json(res, 405, { ok: false, erro: 'use GET ou POST' }); return true; }
  if (urlObj.searchParams.get('json') === '1') { json(res, 200, { ok: true, empresas: status() }); return true; }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(PAGINA);
  return true;
}

module.exports = { ligar, tocar, lerAgendada, disparoNaFatura, seguraFatura, iniciar, parar, status, rota, ler, periodoPadrao, ARQUIVO, ORIGEM, PERIODOS_FATURA, ESPERA_BOOT_MS, ENTRE_TENTATIVAS_MS, MAX_TENTATIVAS, _empresas };
