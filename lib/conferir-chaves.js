'use strict';
/* lib/conferir-chaves.js — 18/12/2026

   "ESSA CHAVE AINDA BATE COM A DO OUTRO SERVIÇO?" O dono trocou a ADMIN_KEY que tinha vazado e, com ela, as chaves que um
   serviço guarda do outro — quatro serviços no Render, cada um chamando a mesma chave por um nome diferente:
     "bom eu acho q troquei tudo, não faço ideia, tem como se juntar e reorganizar?" … "checar" … "se alguma env var tem q mudar"

   Esta peça PERGUNTA a cada serviço de destino se a chave que este aqui guarda é aceita lá, e responde pelo NOME da
   variável: ok / recusada / não configurada / não consegui conferir — com o que fazer em cada caso. Nunca devolve chave,
   nem pedaço, nem tamanho.

   Cada pergunta é a mais barata que o destino tem, e nenhuma grava nada lá:
     • serviço da Shopee      GET  <url>/interno/ping?k=…        diz se a chave bate com a INTERNAL_KEY ou a ADMIN_KEY de lá
     • Devoluções             POST <url>/api/interno/evento-checkout, só com a chave (sem código nem tipo):
                              403 = chave recusada · 400 = chave aceita (e o evento, vazio, recusado antes do banco)
     • Expedição              GET  <url>/info/expedido, chave no header, sem ids:
                              404 = chave recusada · 400 = chave aceita (e a consulta, sem ids, recusada)
   Qualquer outra resposta (500, página do Render durante um deploy, demora, rede) é "não consegui conferir": NÃO SEI não
   vira "recusada" — ninguém troca chave por causa de um serviço reiniciando.

   As variáveis saem do ambiente pelo NOME, sem lista de empresa cravada (vale pra empresa nova):
     *SHOPEE_SYNC_KEY  (SHOPEE_SYNC_KEY e as com prefixo de checkout — GBO_, AMBBKP_, GOODBKP_…), com a *_SHOPEE_SYNC_URL
                       do mesmo prefixo, senão a SHOPEE_SYNC_URL, senão o endereço padrão;
     DEVOLUCOES_KEY    com a DEVOLUCOES_URL;
     EXPEDICAO_KEY_<EMPRESA> com a EXPEDICAO_URL_<EMPRESA>.

   criar({ env?, fetch?, prazoMs? }) → { conferir() → Promise<{ ok, agora, tudo_certo, resumo, itens, daqui_nao_da_pra_ver }> } */

const URL_SHOPEE_PADRAO = 'https://girassol-shopee-sync-organizar-envio.onrender.com';
const SERVICO = 'mover-pedidos-aguardando-x-atendido';

/* só https (ou http na própria máquina, pros testes), sem usuário/senha embutidos: a chave não vai pra endereço torto */
function origemValida(u) {
  try {
    const x = new URL(String(u || '').trim());
    const local = x.hostname === '127.0.0.1' || x.hostname === 'localhost';
    if (x.username || x.password || !x.hostname) return null;
    if (x.protocol !== 'https:' && !(x.protocol === 'http:' && local)) return null;
    return x.origin + x.pathname.replace(/\/+$/, '');
  } catch (e) { return null; }
}
const nomeDoServico = (u) => { try { return new URL(u).hostname.replace(/\.onrender\.com$/, ''); } catch (e) { return '?'; } };

function criar(o) {
  const op = o || {};
  const env = op.env || process.env;
  const buscar = op.fetch || globalThis.fetch;
  const PRAZO = Number(op.prazoMs) > 0 ? Number(op.prazoMs) : 12000;

  /* devolve { status, json } ou { falha: 'motivo curto' } — nunca rejeita, e o motivo nunca leva a URL (que tem a chave) */
  async function pedir(url, opcoes) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), PRAZO);
    try {
      const r = await buscar(url, Object.assign({ redirect: 'manual', signal: ctl.signal }, opcoes || {}));
      let j = null;
      try { j = JSON.parse(await r.text()); } catch (e) { j = null; }
      return { status: Number(r.status) || 0, json: j };
    } catch (e) {
      return { falha: (e && e.name === 'AbortError') ? 'demorou mais de ' + Math.round(PRAZO / 1000) + ' s' : 'sem resposta (rede)' };
    } finally { clearTimeout(t); }
  }

  const naoSei = (item, r) => Object.assign(item, { estado: 'nao_consegui_conferir',
    o_que_fazer: 'O serviço ' + item.destino + ' não respondeu como esperado (' + (r.falha || 'HTTP ' + r.status) + '). Não troque nada por causa disto: abra esta página de novo em um minuto.' });

  /* o par EFETIVO de um checkout (lib/checkout/config-empresa › compartilhada): URL e chave se resolvem cada uma por si —
     a do prefixo, senão a sem prefixo (a URL ainda cai no padrão). */
  async function shopee(nome, urlVar) {
    const url = origemValida(env[urlVar] || URL_SHOPEE_PADRAO);
    const item = { variavel: nome, servico: SERVICO, destino: url ? nomeDoServico(url) : '?', variavel_la: 'INTERNAL_KEY' };
    /* chave global herdada num endereço de prefixo: o item diz de qual endereço (o nome da variável, nunca o valor) */
    if (nome === 'SHOPEE_SYNC_KEY' && urlVar !== 'SHOPEE_SYNC_URL') item.endereco_de = urlVar;
    if (!url) return Object.assign(item, { estado: 'nao_configurada', o_que_fazer: 'O endereço do serviço da Shopee (' + urlVar + ') não é um https válido.' });
    const r = await pedir(url + '/interno/ping?k=' + encodeURIComponent(String(env[nome]).trim()));
    if (r.falha || r.status !== 200 || !r.json || typeof r.json.bate_internal !== 'boolean') return naoSei(item, r);
    if (r.json.bate_internal) return Object.assign(item, { estado: 'ok', o_que_fazer: 'Nada: é igual à INTERNAL_KEY de lá.' });
    if (r.json.bate_admin === true) return Object.assign(item, { estado: 'funciona_mas_troque',
      o_que_fazer: 'Está igual à ADMIN_KEY de lá, não à INTERNAL_KEY: funciona em quase tudo, mas duas rotas só aceitam a INTERNAL_KEY. Cole aqui o valor da INTERNAL_KEY do serviço ' + item.destino + '.' });
    return Object.assign(item, { estado: 'recusada',
      o_que_fazer: 'Copie o valor da INTERNAL_KEY do serviço ' + item.destino + ' (Render → Environment) e cole em ' + nome + ' neste serviço (' + SERVICO + ').' });
  }

  async function devolucoes() {
    const url = origemValida(env.DEVOLUCOES_URL);
    const item = { variavel: 'DEVOLUCOES_KEY', servico: SERVICO, destino: url ? nomeDoServico(url) : '?', variavel_la: 'ADMIN_KEY' };
    if (!url || !String(env.DEVOLUCOES_KEY || '').trim()) return Object.assign(item, { estado: 'nao_configurada',
      o_que_fazer: 'Falta DEVOLUCOES_URL e/ou DEVOLUCOES_KEY neste serviço: o checkout não avisa o Devoluções das etiquetas e notas. Se nunca foi usado, pode ficar assim.' });
    const r = await pedir(url + '/api/interno/evento-checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: String(env.DEVOLUCOES_KEY).trim() }) });
    if (r.status === 400) return Object.assign(item, { estado: 'ok', o_que_fazer: 'Nada: é igual à ADMIN_KEY de lá.' });
    if (r.status === 403) return Object.assign(item, { estado: 'recusada',
      o_que_fazer: 'Copie o valor da ADMIN_KEY do serviço ' + item.destino + ' (Render → Environment) e cole em DEVOLUCOES_KEY neste serviço (' + SERVICO + ').' });
    return naoSei(item, r);
  }

  async function expedicao(nome) {
    const emp = nome.slice('EXPEDICAO_KEY_'.length);
    const url = origemValida(env['EXPEDICAO_URL_' + emp]);
    const item = { variavel: nome, servico: SERVICO, destino: url ? nomeDoServico(url) : '?', variavel_la: 'ADMIN_KEY' };
    if (!url) return Object.assign(item, { estado: 'nao_configurada', o_que_fazer: 'Falta EXPEDICAO_URL_' + emp + ' (https) neste serviço.' });
    const r = await pedir(url + '/info/expedido', { headers: { 'x-admin-key': String(env[nome]).trim() } });
    if (r.status === 400) return Object.assign(item, { estado: 'ok', o_que_fazer: 'Nada: é igual à ADMIN_KEY de lá.' });
    if (r.status === 404) return Object.assign(item, { estado: 'recusada',
      o_que_fazer: 'Copie o valor da ADMIN_KEY do serviço ' + item.destino + ' (Render → Environment) e cole em ' + nome + ' neste serviço (' + SERVICO + ').' });
    return naoSei(item, r);
  }

  async function conferir() {
    const nomes = Object.keys(env).filter((n) => String(env[n] || '').trim());
    /* os prefixos que aparecem na chave OU na URL: GBO_SHOPEE_SYNC_URL sem GBO_SHOPEE_SYNC_KEY herda a chave global e
       também é um par que a produção usa (cancelados-empresa) */
    const prefixos = new Set(['']);
    for (const n of Object.keys(env)) { const m = /^(?:([A-Z0-9]+_))?SHOPEE_SYNC_(?:KEY|URL)$/.exec(n); if (m) prefixos.add(m[1] || ''); }
    const dasShopee = [];
    for (const p of Array.from(prefixos).sort()) {
      const chave = nomes.includes(p + 'SHOPEE_SYNC_KEY') ? p + 'SHOPEE_SYNC_KEY' : (nomes.includes('SHOPEE_SYNC_KEY') ? 'SHOPEE_SYNC_KEY' : null);
      if (!chave) continue;
      const urlVar = String(env[p + 'SHOPEE_SYNC_URL'] || '').trim() ? p + 'SHOPEE_SYNC_URL' : 'SHOPEE_SYNC_URL';
      const url = String(env[urlVar] || '').trim() || URL_SHOPEE_PADRAO;
      if (dasShopee.some((q) => q.chave === chave && q.url === url)) continue;   /* o mesmo par só se pergunta uma vez */
      dasShopee.push({ chave, url, urlVar });
    }
    const dasExpedicao = nomes.filter((n) => /^EXPEDICAO_KEY_[A-Z0-9]+$/.test(n)).sort();
    const tarefas = dasShopee.map((q) => shopee(q.chave, q.urlVar)).concat([devolucoes()], dasExpedicao.map((n) => expedicao(n)));
    const itens = await Promise.all(tarefas);
    if (!dasShopee.length) itens.unshift({ variavel: 'SHOPEE_SYNC_KEY', servico: SERVICO, destino: nomeDoServico(URL_SHOPEE_PADRAO), variavel_la: 'INTERNAL_KEY', estado: 'nao_configurada',
      o_que_fazer: 'Nenhuma *SHOPEE_SYNC_KEY neste serviço: os checkouts não falam com o serviço da Shopee. Crie SHOPEE_SYNC_KEY com o valor da INTERNAL_KEY de lá.' });
    const conta = (e) => itens.filter((i) => i.estado === e).length;
    const pendentes = itens.filter((i) => i.estado === 'recusada' || i.estado === 'funciona_mas_troque').map((i) => i.variavel);
    const semResposta = conta('nao_consegui_conferir');
    return {
      ok: true, agora: new Date().toISOString(),
      tudo_certo: pendentes.length === 0 && semResposta === 0,
      resumo: pendentes.length ? 'TROCAR: ' + pendentes.join(', ') + ' — veja "o_que_fazer" de cada uma.'
        : semResposta ? 'Nenhuma chave recusada, mas ' + semResposta + ' não deu pra conferir agora: abra de novo em um minuto.'
        : 'Todas as chaves que este serviço guarda dos outros estão batendo.',
      itens,
      /* o que mora no ambiente dos OUTROS serviços este aqui não enxerga: fica dito, pra ninguém achar que foi conferido */
      daqui_nao_da_pra_ver: [
        'MOVER_PEDIDOS_KEY (no Devoluções) tem que ser igual à ADMIN_KEY deste serviço.',
        'SHOPEE_PROXY_KEY (no Devoluções) tem que ser igual à INTERNAL_KEY do serviço da Shopee.',
        'As chaves guardadas na Toolbox (em cada navegador).',
      ],
    };
  }

  return { conferir };
}

module.exports = { criar, origemValida };
