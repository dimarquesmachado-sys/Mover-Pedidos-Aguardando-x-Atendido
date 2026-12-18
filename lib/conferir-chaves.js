'use strict';
/* lib/conferir-chaves.js — 18/12/2026

   "ESSA CHAVE AINDA BATE COM A DO OUTRO SERVIÇO?" O dono trocou a ADMIN_KEY que tinha vazado e, com ela, as chaves que um
   serviço guarda do outro — quatro serviços no Render, cada um chamando a mesma chave por um nome diferente:
     "bom eu acho q troquei tudo, não faço ideia, tem como se juntar e reorganizar?" … "checar" … "se alguma env var tem q mudar"

   Esta peça PERGUNTA a cada serviço de destino se a chave que este aqui guarda é aceita lá, e responde pelo NOME da
   variável: ok / recusada / tem espaço / não configurada / não consegui conferir — com o que fazer em cada caso. Nunca devolve chave,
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
     *SHOPEE_SYNC_KEY  (SHOPEE_SYNC_KEY e as com prefixo de checkout — GBO_, AMBBKP_, GOODBKP_…), no PAR que a produção usa:
                       chave e endereço do prefixo, cada um caindo no de todos (e o endereço, no de sempre);
     DEVOLUCOES_KEY    com a DEVOLUCOES_URL;
     EXPEDICAO_KEY_<EMPRESA> com a EXPEDICAO_URL_<EMPRESA>.

   criar({ env?, fetch?, prazoMs?, urlShopeePadrao? }) → { conferir() → Promise<{ ok, agora, tudo_certo, resumo, itens, daqui_nao_da_pra_ver }> } */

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
  const PADRAO = origemValida(op.urlShopeePadrao) || URL_SHOPEE_PADRAO;   /* urlShopeePadrao: só pros testes (o de verdade é fixo no código de quem usa) */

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

  /* Codex #1394: parte do código manda o valor da variável COMO ESTÁ e parte tira o espaço das pontas. Conferir sem o espaço
     diria "ok" pra uma chave que o destino recusa em metade dos usos. Então espaço nas pontas é, por si, coisa a consertar —
     e a pergunta ao destino nem é feita. */
  const temEspaco = (item, nome) => (String(env[nome]) === String(env[nome]).trim() ? null : Object.assign(item, { estado: 'tem_espaco',
    o_que_fazer: 'O valor de ' + nome + ' tem espaço (ou quebra de linha) no começo ou no fim: parte das chamadas manda assim mesmo e o destino recusa. Cole de novo em ' + nome + ' neste serviço (' + SERVICO + '), sem espaço nas pontas.' }));

  /* Codex #1394 (duas vezes): endereço e chave são escolhidos SEPARADOS por quem usa (lib/checkout/config-empresa.js ›
     compartilhada): a do prefixo da empresa, senão a de todos (o endereço ainda cai no de sempre). Então o que se confere
     é o PAR QUE A PRODUÇÃO USA, por prefixo — o checkout com endereço próprio (GBO_SHOPEE_SYNC_URL) que herda a chave de
     todos manda ESSA chave pro endereço DELE; e a chave de um prefixo nunca é perguntada ao endereço de outro (lá ela é
     mesmo recusada, e mandar trocar seria quebrar o que funciona). */
  function paresShopee() {
    const tem = (n) => !!String(env[n] || '').trim();
    const prefixos = new Set(['']);
    for (const n of Object.keys(env)) { const m = /^([A-Z0-9]+_)?SHOPEE_SYNC_(?:KEY|URL)$/.exec(n); if (m && tem(n)) prefixos.add(m[1] || ''); }
    const pares = []; const ruins = [];
    for (const p of Array.from(prefixos).sort()) {
      const chave = tem(p + 'SHOPEE_SYNC_KEY') ? p + 'SHOPEE_SYNC_KEY' : (tem('SHOPEE_SYNC_KEY') ? 'SHOPEE_SYNC_KEY' : null);
      if (!chave) continue;
      const urlVar = tem(p + 'SHOPEE_SYNC_URL') ? p + 'SHOPEE_SYNC_URL' : (tem('SHOPEE_SYNC_URL') ? 'SHOPEE_SYNC_URL' : null);
      const url = urlVar ? origemValida(env[urlVar]) : PADRAO;
      if (!url) { if (!ruins.includes(urlVar)) ruins.push(urlVar); continue; }
      if (!pares.some((q) => q.chave === chave && q.url === url)) pares.push({ chave, url });   /* o mesmo par só se pergunta uma vez */
    }
    return { pares, ruins };
  }

  async function shopee(nome, url) {
    const item = { variavel: nome, servico: SERVICO, destino: nomeDoServico(url), variavel_la: 'INTERNAL_KEY' };
    const esp = temEspaco(item, nome); if (esp) return esp;
    const r = await pedir(url + '/interno/ping?k=' + encodeURIComponent(String(env[nome])));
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
    const esp = temEspaco(item, 'DEVOLUCOES_KEY'); if (esp) return esp;
    const r = await pedir(url + '/api/interno/evento-checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: String(env.DEVOLUCOES_KEY) }) });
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
    const esp = temEspaco(item, nome); if (esp) return esp;
    const r = await pedir(url + '/info/expedido', { headers: { 'x-admin-key': String(env[nome]) } });
    if (r.status === 400) return Object.assign(item, { estado: 'ok', o_que_fazer: 'Nada: é igual à ADMIN_KEY de lá.' });
    if (r.status === 404) return Object.assign(item, { estado: 'recusada',
      o_que_fazer: 'Copie o valor da ADMIN_KEY do serviço ' + item.destino + ' (Render → Environment) e cole em ' + nome + ' neste serviço (' + SERVICO + ').' });
    return naoSei(item, r);
  }

  async function conferir() {
    const nomes = Object.keys(env).filter((n) => String(env[n] || '').trim());
    const dasShopee = nomes.filter((n) => /^([A-Z0-9]+_)?SHOPEE_SYNC_KEY$/.test(n)).sort();
    const dasExpedicao = nomes.filter((n) => /^EXPEDICAO_KEY_[A-Z0-9]+$/.test(n)).sort();
    const ends = paresShopee();
    const tarefas = ends.pares.map((q) => shopee(q.chave, q.url));
    tarefas.push(devolucoes());
    for (const n of dasExpedicao) tarefas.push(expedicao(n));
    const itens = await Promise.all(tarefas);
    for (const ruim of ends.ruins.slice().reverse()) itens.unshift({ variavel: ruim, servico: SERVICO, destino: '?', variavel_la: '', estado: 'nao_configurada',
      o_que_fazer: 'O endereço em ' + ruim + ' não é um https válido: quem usa esse endereço não fala com o serviço da Shopee.' });
    if (!dasShopee.length) itens.unshift({ variavel: 'SHOPEE_SYNC_KEY', servico: SERVICO, destino: nomeDoServico(PADRAO), variavel_la: 'INTERNAL_KEY', estado: 'nao_configurada',
      o_que_fazer: 'Nenhuma *SHOPEE_SYNC_KEY neste serviço: os checkouts não falam com o serviço da Shopee. Crie SHOPEE_SYNC_KEY com o valor da INTERNAL_KEY de lá.' });
    const doEstado = (...es) => [...new Set(itens.filter((i) => es.includes(i.estado)).map((i) => i.variavel))];
    const pendentes = doEstado('recusada', 'funciona_mas_troque', 'tem_espaco');
    const semResposta = itens.filter((i) => i.estado === 'nao_consegui_conferir').length;
    /* Codex (PR irmão, Devoluções #679): "não configurada" não foi conferida — não pode sair como "tudo batendo" */
    const semConfig = doEstado('nao_configurada');
    const partes = [];
    if (pendentes.length) partes.push('TROCAR: ' + pendentes.join(', ') + ' — veja "o_que_fazer" de cada uma.');
    if (semResposta) partes.push((pendentes.length ? '' : 'Nenhuma chave recusada, mas ') + semResposta + ' não deu pra conferir agora: abra de novo em um minuto.');
    if (semConfig.length) partes.push('Não configurada (não conferida): ' + semConfig.join(', ') + '.');
    return {
      ok: true, agora: new Date().toISOString(),
      tudo_certo: pendentes.length === 0 && semResposta === 0 && semConfig.length === 0,
      resumo: partes.length ? partes.join(' ') : 'Todas as chaves que este serviço guarda dos outros estão batendo.',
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
