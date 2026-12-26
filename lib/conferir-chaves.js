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
                       as regras vêm de lib/checkout/config-empresa.js (empresa nova entra pelo contrato);
     DEVOLUCOES_KEY    com a DEVOLUCOES_URL;
     EXPEDICAO_KEY_<EMPRESA> com a EXPEDICAO_URL_<EMPRESA>.

   19/12/2026 — A CHAVE QUE A TOOLBOX DE CADA NAVEGADOR GUARDA (a TOOLBOX_KEY). É o caminho inverso: a chave é DESTE serviço
   e quem a guarda é a Toolbox, um navegador por empresa — daqui não dá pra perguntar a um navegador. Mas dá pra dizer o
   que ele MANDOU: a rota do código da coleta anota a última vez em que a chave foi aceita e a última em que foi recusada
   (lib/checkout/ml-codigo-coleta › "A ÚLTIMA TENTATIVA"). O caso: o dono criou uma TOOLBOX_KEY nova no Render, os três
   navegadores seguiram com a antiga, o código da coleta parou de chegar e nada avisava ("se esse é o problema, ali na hora
   tinha q falar não se a chave funciona, se tá com erro não?"). Um item por empresa: ok / recusada / sem tentativa ainda
   (não conferida) / entrega falhou (a chave está certa, mas o e-mail do código não saiu — com o motivo).

   criar({ env?, fetch?, prazoMs?, urlShopeePadrao?, regrasShopee?, toolbox? }) → { conferir() → Promise<{ ok, agora, tudo_certo, resumo, itens, daqui_nao_da_pra_ver }> } */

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

  /* Codex #1394 (três rodadas): o que se confere é o PAR QUE A PRODUÇÃO USA — e quem sabe qual é, é quem usa. As regras
     saem do PRODUTOR (lib/checkout/config-empresa.js: que variável cada peça de cada empresa lê, em que ordem, e o
     padrão), não de uma convenção adivinhada aqui: a AMB lê o endereço só com o prefixo dela e cai direto no de sempre;
     a Girassol lê a venda do dia sem prefixo e os cancelados com GBO_. A escolha é a mesma de lá (`ler`): a PRIMEIRA
     variável preenchida — só com espaço também conta, e aí é "tem_espaco", não cai na seguinte.
     Uma chave nunca é perguntada a um endereço pra onde a produção não a manda (lá ela é mesmo recusada). */
  function regrasShopee() {
    if (op.regrasShopee) return op.regrasShopee;
    const CE = require('./checkout/config-empresa');
    const reg = require('./empresas/registro').carregar({ servico: 'mover-pedidos' });
    /* o ciclo do checkout e o gbo-shopee.js leem as duas sem prefixo */
    const regras = [{ chave: ['SHOPEE_SYNC_KEY'], url: ['SHOPEE_SYNC_URL'] }];
    for (const e of reg.ativas()) {
      const c = CE.configCheckout(e.id);
      for (const peca of [c.vendasDia, c.cancelados, c.faseDireta]) regras.push({ chave: peca.shopeeKey.envs, url: peca.shopeeUrl.envs });
    }
    return regras;
  }
  function paresShopee() {
    const primeira = (nomes) => (nomes || []).find((n) => env[n]) || null;
    const pares = []; const ruins = []; const semChave = [];
    for (const regra of regrasShopee()) {
      const chave = primeira(regra.chave);
      /* Codex #1394 (4ª rodada): a peça que não acha chave nenhuma está DESLIGADA — fica dito, mesmo havendo outra chave da
         Shopee batendo (o ciclo do checkout só lê a SHOPEE_SYNC_KEY: com só a do prefixo, ele não busca etiqueta) */
      if (!chave) { const falta = (regra.chave || []).slice(-1)[0]; if (falta && !semChave.includes(falta)) semChave.push(falta); continue; }
      const urlVar = primeira(regra.url);
      const url = urlVar ? origemValida(env[urlVar]) : PADRAO;
      if (!url) { if (!ruins.includes(urlVar)) ruins.push(urlVar); continue; }
      if (!pares.some((q) => q.chave === chave && q.url === url)) pares.push({ chave, url });   /* o mesmo par só se pergunta uma vez */
    }
    pares.sort((a, b) => (a.chave < b.chave ? -1 : a.chave > b.chave ? 1 : 0));
    return { pares, ruins, semChave };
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
    if (!url || !env.DEVOLUCOES_KEY) return Object.assign(item, { estado: 'nao_configurada',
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
    /* Codex #1394 (5ª): endereço preenchido e chave não — a consulta à Expedição está desligada (lib/expedicao-consulta devolve null sem chave) */
    if (!env[nome]) return Object.assign(item, { estado: 'nao_configurada', o_que_fazer: 'Há EXPEDICAO_URL_' + emp + ' mas falta ' + nome + ' neste serviço: a consulta à Expedição está desligada. Crie ' + nome + ' com o valor da ADMIN_KEY de lá.' });
    if (!url) return Object.assign(item, { estado: 'nao_configurada', o_que_fazer: 'Falta EXPEDICAO_URL_' + emp + ' (https) neste serviço.' });
    const esp = temEspaco(item, nome); if (esp) return esp;
    const r = await pedir(url + '/info/expedido', { headers: { 'x-admin-key': String(env[nome]) } });
    if (r.status === 400) return Object.assign(item, { estado: 'ok', o_que_fazer: 'Nada: é igual à ADMIN_KEY de lá.' });
    if (r.status === 404) return Object.assign(item, { estado: 'recusada',
      o_que_fazer: 'Copie o valor da ADMIN_KEY do serviço ' + item.destino + ' (Render → Environment) e cole em ' + nome + ' neste serviço (' + SERVICO + ').' });
    return naoSei(item, r);
  }

  /* 19/12 — a TOOLBOX_KEY, por empresa: o que a Toolbox daquele navegador mandou por último (ver o cabeçalho). Só leitura
     da memória/disco deste serviço: nenhuma pergunta sai daqui. `op.toolbox` devolve a lista (lib/checkout/ml-codigo-coleta ›
     tentativasDasEmpresas, ligada por quem sabe quais checkouts estão de pé: o index.js); sem ela, nada da Toolbox. */
  const quando = (iso) => { try { return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às'); } catch (e) { return '?'; } };
  /* o que impede o código de chegar ao estoque MESMO com a chave certa (o resto — página velha, teto do dia — é a regra) */
  const NAO_SAIU = ['falha_envio', 'sem_destino', 'email_nao_configurado'];
  function toolbox() {
    const lista = op.toolbox ? op.toolbox() : [];
    if (!lista.length) return [];
    const base = { servico: SERVICO, destino: 'Toolbox (os navegadores)', variavel_la: 'campo TOOLBOX_KEY da Central da Toolbox' };
    if (!env.TOOLBOX_KEY) return [Object.assign({ variavel: 'TOOLBOX_KEY' }, base, { estado: 'nao_configurada',
      o_que_fazer: 'Falta TOOLBOX_KEY neste serviço (' + SERVICO + '): o código da coleta do Mercado Livre não chega ao estoque. Crie a variável e cole o mesmo valor na Central da Toolbox de cada navegador.' })];
    /* a rota compara o valor como está, e a chave chega do navegador sem espaço nas pontas: com espaço aqui, nunca bate */
    if (String(env.TOOLBOX_KEY) !== String(env.TOOLBOX_KEY).trim()) return [Object.assign({ variavel: 'TOOLBOX_KEY' }, base, { estado: 'tem_espaco',
      o_que_fazer: 'O valor de TOOLBOX_KEY tem espaço (ou quebra de linha) no começo ou no fim: a chave que a Toolbox manda nunca bate com ele. Cole de novo em TOOLBOX_KEY neste serviço (' + SERVICO + '), sem espaço nas pontas.' })];
    return lista.map((t) => {
      const item = { variavel: 'TOOLBOX_KEY na Toolbox da ' + t.nome, servico: 'Toolbox — navegador da ' + t.nome, destino: SERVICO, variavel_la: 'TOOLBOX_KEY' };
      if (t.situacao === 'recusada') return Object.assign(item, { estado: 'recusada',
        o_que_fazer: 'A Toolbox desse navegador mandou uma chave diferente da TOOLBOX_KEY deste serviço (' + t.recusada.vezes + ' vez' + (t.recusada.vezes === 1 ? '' : 'es') + ' seguida' + (t.recusada.vezes === 1 ? '' : 's') + '; a última em ' + quando(t.recusada.em) + ')'
          + (t.aceita ? ' — a última aceita foi em ' + quando(t.aceita.em) : '') + '. O código da coleta do Mercado Livre não chega ao estoque. Copie o valor de TOOLBOX_KEY (Render → ' + SERVICO + ' → Environment), cole no campo "TOOLBOX_KEY — código da coleta ML" da Central da Toolbox desse navegador, salve e recarregue a página de Vendas do Mercado Livre.' });
      if (t.situacao === 'aceita') {
        const e = t.entrega;
        if (e && NAO_SAIU.indexOf(e.via) !== -1) return Object.assign(item, { estado: 'entrega_falhou',
          o_que_fazer: 'A chave está certa (aceita em ' + quando(t.aceita.em) + '), mas a última tentativa de mandar o código da coleta pro estoque (' + quando(e.em) + ') não saiu: ' + (e.erro || e.via) + '. Depois de consertar, recarregue a página de Vendas do Mercado Livre nesse navegador.' });
        return Object.assign(item, { estado: 'ok', o_que_fazer: 'Nada: a Toolbox desse navegador mandou a chave certa em ' + quando(t.aceita.em) + '.' });
      }
      /* Codex #1412: a chave DESTE serviço foi trocada depois da última anotação — o que se sabia era da chave antiga */
      if (t.situacao === 'chave_trocada') return Object.assign(item, { estado: 'sem_tentativa',
        o_que_fazer: 'A TOOLBOX_KEY deste serviço foi TROCADA depois da última vez que a Toolbox desse navegador falou com ele (' + (t.aceita ? 'aceita em ' + quando(t.aceita.em) : 'recusada em ' + quando(t.recusada.em)) + ', com a chave de antes): com a chave nova ela ainda não foi vista. Se a chave nova ainda não foi colada lá, o código da coleta do Mercado Livre não chega ao estoque: copie o valor de TOOLBOX_KEY (Render → ' + SERVICO + ' → Environment), cole no campo "TOOLBOX_KEY — código da coleta ML" da Central da Toolbox desse navegador, salve e recarregue a página de Vendas do Mercado Livre.' });
      return Object.assign(item, { estado: 'sem_tentativa',
        o_que_fazer: 'Ainda não vi a Toolbox desse navegador mandar a chave desde que esta conferência existe. Abra nele a página de Vendas do Mercado Livre num dia com coleta (ou, da Toolbox 2.1.33 em diante, clique em "Atualizar e validar tudo" na Central) e abra esta página de novo.' });
    });
  }

  /* 26/12 — a segurança das duas chaves que guardam a porta (a revisão dos agentes). Diz se é forte, nunca o valor nem o tamanho. A ADMIN_KEY errada não tem limite de
     tentativas (os nossos serviços saem pelo mesmo endereço: bloquear um derrubaria os outros), então quem protege é ela ser comprida e sorteada */
  function seguranca() {
    const l = [], a = String(env.ADMIN_KEY || '');
    if (a && (a.length < 24 || new Set(a).size < 10)) l.push({ variavel: 'ADMIN_KEY', estado: 'fraca', o_que_fazer: 'A ADMIN_KEY deste serviço é curta ou repetida demais: dá pra descobrir tentando. Troque por uma sorteada de 32 letras e números (e nos serviços que guardam a mesma).' });
    if (!env.SESSION_SECRET_WMS) l.push({ variavel: 'SESSION_SECRET_WMS', estado: 'falta', o_que_fazer: 'Sem ela, o login dos operadores é assinado com a ADMIN_KEY: quem tem um login consegue testar chaves no computador dele, sem falar com o servidor. Crie SESSION_SECRET_WMS em ' + SERVICO + ' com 32 letras e números sorteados, fora do horário do galpão (todo mundo entra de novo uma vez).' });
    return l;
  }

  async function conferir() {
    const nomes = Object.keys(env).filter((n) => env[n]);   /* preenchida como a produção vê: só com espaço também conta (vira "tem_espaco") */
    const dasExpedicao = [...new Set(nomes.map((n) => /^EXPEDICAO_(?:KEY|URL)_([A-Z0-9]+)$/.exec(n)).filter(Boolean).map((m) => 'EXPEDICAO_KEY_' + m[1]))].sort();   /* pela chave OU pelo endereço */
    const ends = paresShopee();
    const tarefas = ends.pares.map((q) => shopee(q.chave, q.url));
    tarefas.push(devolucoes());
    for (const n of dasExpedicao) tarefas.push(expedicao(n));
    const itens = await Promise.all(tarefas);
    for (const i of toolbox()) itens.push(i);
    for (const ruim of ends.ruins.slice().reverse()) itens.unshift({ variavel: ruim, servico: SERVICO, destino: '?', variavel_la: '', estado: 'nao_configurada',
      o_que_fazer: 'O endereço em ' + ruim + ' não é um https válido: quem usa esse endereço não fala com o serviço da Shopee.' });
    for (const falta of ends.semChave.slice().reverse()) itens.unshift({ variavel: falta, servico: SERVICO, destino: nomeDoServico(PADRAO), variavel_la: 'INTERNAL_KEY', estado: 'nao_configurada',
      o_que_fazer: 'Há peça do checkout que só acha a chave da Shopee em ' + falta + ' (depois da do prefixo da empresa, quando ela tem) e não achou: ela não fala com o serviço da Shopee. Crie ' + falta + ' com o valor da INTERNAL_KEY de lá.' });
    const doEstado = (...es) => [...new Set(itens.filter((i) => es.includes(i.estado)).map((i) => i.variavel))];
    const pendentes = doEstado('recusada', 'funciona_mas_troque', 'tem_espaco');
    const semResposta = itens.filter((i) => i.estado === 'nao_consegui_conferir').length;
    /* Codex (PR irmão, Devoluções #679): "não configurada" não foi conferida — não pode sair como "tudo batendo" */
    const semConfig = doEstado('nao_configurada');
    const partes = [], seg = seguranca();
    if (pendentes.length) partes.push('TROCAR: ' + pendentes.join(', ') + ' — veja "o_que_fazer" de cada uma.');
    if (semResposta) partes.push((pendentes.length ? '' : 'Nenhuma chave recusada, mas ') + semResposta + ' não deu pra conferir agora: abra de novo em um minuto.');
    if (semConfig.length) partes.push('Não configurada (não conferida): ' + semConfig.join(', ') + '.');
    /* 19/12: a Toolbox que ainda não mandou a chave não foi conferida — não sai como "tudo batendo" */
    const semTentativa = doEstado('sem_tentativa');
    if (semTentativa.length) partes.push('Sem tentativa ainda (não conferida): ' + semTentativa.join(', ') + '.');
    const naoSaiu = doEstado('entrega_falhou');
    if (naoSaiu.length) partes.push('Chave certa, mas o código da coleta NÃO saiu: ' + naoSaiu.join(', ') + ' — veja "o_que_fazer".');
    if (seg.length) partes.push('SEGURANÇA: ' + seg.map((x) => x.variavel).join(', ') + ' — veja "seguranca".');
    return {
      ok: true, agora: new Date().toISOString(),
      seguranca: seg,
      tudo_certo: seg.length === 0 && pendentes.length === 0 && semResposta === 0 && semConfig.length === 0 && semTentativa.length === 0 && naoSaiu.length === 0,
      resumo: partes.length ? partes.join(' ') : 'Todas as chaves que este serviço guarda dos outros estão batendo.',
      itens,
      /* o que mora no ambiente dos OUTROS serviços este aqui não enxerga: fica dito, pra ninguém achar que foi conferido */
      daqui_nao_da_pra_ver: [
        'MOVER_PEDIDOS_KEY (no Devoluções) tem que ser igual à ADMIN_KEY deste serviço.',
        'SHOPEE_PROXY_KEY (no Devoluções) tem que ser igual à INTERNAL_KEY do serviço da Shopee.',
        'As outras chaves guardadas na Toolbox de cada navegador (a ADMIN_KEY, a do Madeira Madeira, a das Respostas Rápidas): a TOOLBOX_KEY está nos itens, por empresa.',
      ],
    };
  }

  return { conferir };
}

module.exports = { criar, origemValida };
