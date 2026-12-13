'use strict';
/* 24/10 — "quando ligasse a empresa, isso fosse buscado logo de cara" (o dono, depois de uma semana de GOOD). Prova, com
   a peça de produção (lib/checkout/saude-dados-empresa) e um Supabase de mentira no formato real:
   · BANCO: sem a troca segura → pendência com o script a rodar; com ela → ok; sem resposta → NÃO SEI (nunca "ok");
   · HISTÓRICO: ano vazio / parado há mais de 3 dias / sem o começo do ano → pendência com o que fazer; em dia → ok;
   · ROTINA DIÁRIA desligada → pendência com a variável; TIKTOK conectado sem coleta recente → pendência;
   · PREPARAR SOZINHA: histórico do ano vazio e sem plano → cria o plano de 1º de janeiro até hoje; com vendas, com plano
     ou sem resposta do banco → não cria (e diz por quê);
   · a rota /embarque/dados percorre as empresas da configuração única; a GOOD se prepara sozinha na subida;
   · 12/12 — AS VENDAS ANTIGAS SEM A FONTE DA COMISSÃO/FRETE (o dono: "pq fazer backfill?" … "pq o dashboard já não pega então
     os dados corretos?"): com o histórico gravado, a empresa procura as linhas sem `comissao_fonte`/`frete_fonte` e cria
     SOZINHA o plano do período delas, com a origem 'sem_fonte'; não cria com tudo já com a fonte, sem resposta do banco,
     com plano em andamento ou parado com fatia pendente, nem quando o plano DELA já releu aquele período (não gasta a cota
     do Bling de um ano a cada subida do servidor). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const sd = require('../lib/checkout/saude-dados-empresa');

const AGORA = new Date('2026-10-24T15:00:00Z');   /* 24/10 em SP */
function supaFake(o) {
  return { req: async (e, metodo, caminho) => {
    if (o.cair) throw new Error('rede');
    if (/vendas_historico_rascunho/.test(caminho)) return o.semBanco ? { ok: false, status: 404, body: '' } : { ok: true, status: 200, body: '[]' };
    if (/rpc\/trocar_periodo_historico/.test(caminho)) return { ok: false, status: 400, body: '{"message":"recusada"}' };
    if (/_fonte\.is\.null/.test(caminho)) {   /* 12/12: as vendas sem a fonte da comissão/frete (a primeira e a última) */
      (o.consultasSemFonte = o.consultasSemFonte || []).push(caminho);
      const ultima = /order=data_venda\.desc/.test(caminho);
      if (o.semFonteCai === true || o.semFonteCai === (ultima ? 'ultima' : 'primeira')) return { ok: false, status: 500, body: '' };
      const v = ultima ? o.semFonteUltima : o.semFontePrimeira;
      return { ok: true, status: 200, body: JSON.stringify(v ? [{ data_venda: v }] : []) };
    }
    if (/order=data_venda\.desc/.test(caminho)) return { ok: true, status: 200, body: JSON.stringify(o.ultima ? [{ data_venda: o.ultima }] : []) };
    if (/order=data_venda\.asc/.test(caminho)) return { ok: true, status: 200, body: JSON.stringify(o.primeira ? [{ data_venda: o.primeira }] : []) };
    return { ok: false, status: 500, body: '' };
  } };
}
const item = (r, id) => r.itens.find((i) => i.id === id);

(async () => {
  // em dia
  let r = await sd.verificar('good', { supa: supaFake({ primeira: '2026-01-01', ultima: '2026-10-23' }), agora: AGORA });
  assert.ok(item(r, 'banco').ok === true && item(r, 'historico').ok === true && r.pendencias === 0, 'em dia virou pendência: ' + JSON.stringify(r));
  // sem a troca segura
  r = await sd.verificar('good', { supa: supaFake({ semBanco: true, primeira: '2026-01-01', ultima: '2026-10-23' }), agora: AGORA });
  assert.ok(item(r, 'banco').ok === false && /historico-troca-segura\.sql/.test(item(r, 'banco').o_que_fazer) && /SUPABASE_URL_VENDAS_GOOD/.test(item(r, 'banco').o_que_fazer), 'banco sem troca segura não virou pendência com o script');
  // ano vazio
  r = await sd.verificar('good', { supa: supaFake({ ultima: '2025-12-30' }), agora: AGORA });
  assert.ok(item(r, 'historico').ok === false && /nenhuma venda de 2026/.test(item(r, 'historico').detalhe), 'ano vazio: ' + JSON.stringify(item(r, 'historico')));
  // parado (a Girassol e a AMB de 19/10)
  r = await sd.verificar('girassol', { supa: supaFake({ primeira: '2026-01-01', ultima: '2026-10-18' }), agora: AGORA });
  assert.ok(item(r, 'historico').ok === false && /parou em 2026-10-18/.test(item(r, 'historico').o_que_fazer), 'histórico parado não virou pendência');
  // sem o começo do ano
  r = await sd.verificar('amb', { supa: supaFake({ primeira: '2026-05-21', ultima: '2026-10-23' }), agora: AGORA });
  assert.ok(item(r, 'historico').ok === false && /falta o começo do ano/.test(item(r, 'historico').o_que_fazer), 'ano sem começo não virou pendência');
  /* 24/10: a AMB começou a vender em 09/04/2026 (o dono) — o começo dela é dali, não de 1º de janeiro */
  r = await sd.verificar('amb', { supa: supaFake({ primeira: '2026-04-09', ultima: '2026-10-24' }), agora: AGORA, inicioVendas: '2026-04-09' });
  assert.ok(item(r, 'historico').ok === true && r.pendencias === 0, 'a AMB (começou em 09/04) virou pendência de "falta o começo do ano": ' + JSON.stringify(item(r, 'historico')));
  r = await sd.verificar('amb', { supa: supaFake({ primeira: '2026-05-21', ultima: '2026-10-24' }), agora: AGORA, inicioVendas: '2026-04-09' });
  assert.ok(item(r, 'historico').ok === false && /rodar o backfill de 2026-04-09 até 2026-05-21/.test(item(r, 'historico').o_que_fazer), 'faltando depois do início das vendas tinha que pedir o backfill a partir do início: ' + JSON.stringify(item(r, 'historico')));
  assert.strictEqual(require('../lib/checkout/config-empresa').configCheckout('amb').inicioVendas, '2026-04-09', 'a configuração da AMB perdeu o início das vendas');
  // banco não respondeu → NÃO SEI, nunca "ok"
  r = await sd.verificar('good', { supa: supaFake({ cair: true }), agora: AGORA });
  assert.ok(item(r, 'banco').ok === null && item(r, 'historico').ok === null && r.pendencias === 0, 'sem resposta virou "ok" ou "quebrado": ' + JSON.stringify(r));
  // rotina diária e TikTok
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-'));
  const arq = path.join(dir, '_tiktok_financeiro_good.json');
  r = await sd.verificar('good', { supa: supaFake({ primeira: '2026-01-01', ultima: '2026-10-23' }), agora: AGORA,
    diarioDesligado: () => true, comoLigarDiario: 'apagar GOOD_DIARIO_HISTORICO', tiktokConectado: () => true, arquivoTikTok: arq });
  assert.ok(item(r, 'rotina_diaria').ok === false && /GOOD_DIARIO_HISTORICO/.test(item(r, 'rotina_diaria').o_que_fazer), 'rotina diária desligada não virou pendência');
  assert.ok(item(r, 'tiktok').ok === false && /nunca foi coletado/.test(item(r, 'tiktok').detalhe), 'TikTok sem coleta não virou pendência');
  /* Codex #735: a coleta que FALHOU também grava o arquivo (data nova) — vale o ok_em */
  fs.writeFileSync(arq, JSON.stringify({ pedidos: {}, atualizado: new Date().toISOString(), ok_em: null }));
  r = await sd.verificar('good', { supa: supaFake({ primeira: '2026-01-01', ultima: '2026-10-23' }), agora: AGORA, tiktokConectado: () => true, arquivoTikTok: arq });
  assert.ok(item(r, 'tiktok').ok === false && /nenhuma coleta deu certo/.test(item(r, 'tiktok').detalhe), 'coleta que falhou (arquivo novo, sem ok_em) ficou verde: ' + JSON.stringify(item(r, 'tiktok')));
  fs.writeFileSync(arq, JSON.stringify({ pedidos: {}, ok_em: new Date(Date.now() - 100 * 3600000).toISOString() }));
  r = await sd.verificar('good', { supa: supaFake({ primeira: '2026-01-01', ultima: '2026-10-23' }), agora: AGORA, tiktokConectado: () => true, arquivoTikTok: arq });
  assert.ok(item(r, 'tiktok').ok === false, 'última coleta boa há 100 h ficou verde');
  fs.writeFileSync(arq, JSON.stringify({ pedidos: {}, ok_em: new Date().toISOString() }));
  r = await sd.verificar('good', { supa: supaFake({ primeira: '2026-01-01', ultima: '2026-10-23' }), agora: AGORA, tiktokConectado: () => true, arquivoTikTok: arq });
  assert.ok(item(r, 'tiktok').ok === true && !item(r, 'rotina_diaria'), 'TikTok coletado agora / sem chave de rotina');
  fs.writeFileSync(arq, '{ quebrado');
  r = await sd.verificar('good', { supa: supaFake({ primeira: '2026-01-01', ultima: '2026-10-23' }), agora: AGORA, tiktokConectado: () => true, arquivoTikTok: arq });
  assert.ok(item(r, 'tiktok').ok === null, 'arquivo ilegível tem que ser "não sei"');
  r = await sd.verificar('amb', { supa: supaFake({ primeira: '2026-01-01', ultima: '2026-10-23' }), agora: AGORA, tiktokConectado: () => false });
  assert.ok(!item(r, 'tiktok'), 'empresa sem TikTok conectado não pode ganhar pendência de TikTok');
  fs.rmSync(dir, { recursive: true, force: true });

  // preparar sozinha
  let criou = null;
  const base = (o, extra) => Object.assign({ supa: supaFake(o), agora: AGORA, planoExiste: () => false, criarPlanoAno: async (de, ate) => { criou = [de, ate]; return { ok: true }; } }, extra || {});
  let p = await sd.prepararSozinha('good', base({}));
  assert.ok(p.feito === true && criou && criou[0] === '2026-01-01' && criou[1] === '2026-10-24', 'ano vazio sem plano: não criou o plano de 1º de janeiro até hoje: ' + JSON.stringify(p) + ' ' + JSON.stringify(criou));
  /* 24/10: empresa que começou a vender no meio do ano: o plano começa no início das vendas */
  criou = null; p = await sd.prepararSozinha('amb', base({}, { inicioVendas: '2026-04-09' }));
  assert.ok(p.feito === true && criou && criou[0] === '2026-04-09', 'o plano não começou no início das vendas: ' + JSON.stringify(criou));
  criou = null; p = await sd.prepararSozinha('good', base({ primeira: '2026-01-02', ultima: '2026-10-23' }));
  assert.ok(p.feito === false && criou === null, 'criou plano com o ano já gravado');
  criou = null; p = await sd.prepararSozinha('good', base({}, { planoExiste: () => true }));
  assert.ok(p.feito === false && criou === null, 'criou plano por cima de um que já existe');
  criou = null; p = await sd.prepararSozinha('good', base({ cair: true }));
  assert.ok(p.feito === false && criou === null && /não sei/.test(p.motivo), 'sem resposta do banco criou plano às cegas');

  /* ══ 12/12 — AS VENDAS ANTIGAS SEM A FONTE DA COMISSÃO/FRETE: a empresa relê sozinha, uma vez por período ══ */
  {
    const AG12 = new Date('2026-12-12T15:00:00Z');
    const ANO = { primeira: '2026-01-02', ultima: '2026-12-11' };
    const SF = { semFontePrimeira: '2026-01-02', semFonteUltima: '2026-11-15' };
    let pediu = null, anual = null;
    const semPlano = () => ({ existe: false, motor: { rodando: false } });
    const dep = (banco, extra) => Object.assign({ supa: supaFake(banco), agora: AG12, planoExiste: () => true,
      criarPlanoAno: async (de, ate) => { anual = [de, ate]; return { ok: true }; },
      criarPlanoPeriodo: async (de, ate, origem) => { pediu = [de, ate, origem]; return { ok: true, fatias: 32 }; },
      planoStatus: semPlano }, extra || {});
    const rodar = async (banco, extra) => { pediu = null; anual = null; return sd.prepararSozinha('girassol', dep(banco, extra)); };
    const plano = (o) => () => Object.assign({ existe: true, de: '2026-01-02', ate: '2026-11-15', parado: false, origem: null, faltam: 0, com_erro: 0 }, o);

    /* toda venda já tem a fonte: nada a reler — e UMA leitura só (a 2ª é só quando a 1ª achou) */
    let banco = Object.assign({}, ANO);
    let q = await rodar(banco);
    assert.ok(q.feito === false && pediu === null && anual === null && /toda venda tem a fonte/.test(q.motivo), 'sem venda sem a fonte não tinha o que criar: ' + JSON.stringify([q, pediu]));
    assert.strictEqual(banco.consultasSemFonte.length, 1, 'sem achar nada na 1ª leitura, não precisava da 2ª');

    /* há venda sem a fonte e nenhum plano: cria o plano DO PERÍODO DELAS (não o do ano), com a origem */
    banco = Object.assign({}, ANO, SF);
    q = await rodar(banco);
    assert.ok(q.feito === true && anual === null, 'venda antiga sem a fonte e nenhum plano: tinha que criar o plano do período: ' + JSON.stringify(q));
    assert.deepStrictEqual(pediu, ['2026-01-02', '2026-11-15', 'sem_fonte'], 'o plano é do período das vendas sem a fonte, com a origem "sem_fonte"');
    assert.ok(/de 2026-01-02 a 2026-11-15/.test(q.motivo) && /plano criado/.test(q.motivo) && !/no lugar do plano/.test(q.motivo), 'o motivo tem que dizer o período e o que fez (e não havia plano pra dar lugar): ' + q.motivo);
    /* a pergunta ao banco: da EMPRESA, comissão OU frete sem a fonte, só linha com data, uma linha, nas duas pontas */
    assert.strictEqual(banco.consultasSemFonte.length, 2);
    for (const c of banco.consultasSemFonte) {
      assert.ok(/^vendas_historico\?empresa=eq\.girassol&/.test(c) && c.includes('&or=(comissao_fonte.is.null,frete_fonte.is.null)') && c.includes('&data_venda=not.is.null') && /&select=data_venda&order=data_venda\.(asc|desc)&limit=1$/.test(c), 'a consulta das vendas sem a fonte mudou: ' + c);
    }
    assert.ok(/order=data_venda\.asc/.test(banco.consultasSemFonte[0]) && /order=data_venda\.desc/.test(banco.consultasSemFonte[1]), 'a primeira e a última, nessa ordem');
    assert.strictEqual(sd.SEM_FONTE, 'sem_fonte');

    /* o banco não respondeu (na 1ª ou na 2ª leitura): NÃO SEI — não cria às cegas */
    for (const cai of [true, 'primeira', 'ultima']) {
      q = await rodar(Object.assign({}, ANO, SF, { semFonteCai: cai }));
      assert.ok(q.feito === false && pediu === null && /não sei se há venda antiga sem a fonte/.test(q.motivo), 'sem resposta do banco (' + cai + ') criou plano às cegas: ' + JSON.stringify(q));
    }
    /* a 1ª leitura achou e a 2ª veio vazia (a madrugada regravou no meio): não há o que reler */
    q = await rodar(Object.assign({}, ANO, { semFontePrimeira: '2026-01-02' }));
    assert.ok(q.feito === false && pediu === null && /toda venda tem a fonte/.test(q.motivo), 'as linhas sumiram entre as duas leituras: ' + JSON.stringify(q));

    /* plano EM ANDAMENTO (do dono ou o da própria empresa): espera */
    q = await rodar(Object.assign({}, ANO, SF), { planoStatus: plano({ faltam: 3 }) });
    assert.ok(q.feito === false && pediu === null && /em andamento \(faltam 3 fatia/.test(q.motivo), 'atropelou um plano em andamento: ' + JSON.stringify(q));
    q = await rodar(Object.assign({}, ANO, SF), { planoStatus: plano({ faltam: 1, origem: 'sem_fonte' }) });
    assert.ok(q.feito === false && pediu === null, 'recriou o próprio plano com ele ainda rodando');
    /* plano PARADO com fatia pendente (o dono parou, ou o banco não estava preparado): não cria outro por cima */
    q = await rodar(Object.assign({}, ANO, SF), { planoStatus: plano({ faltam: 2, parado: true }) });
    assert.ok(q.feito === false && pediu === null && /PARADO com 2 fatia/.test(q.motivo), 'criou por cima de um plano parado: ' + JSON.stringify(q));

    /* JÁ RELIDO: o plano que a empresa criou pra isso terminou e cobre o período — não relê de novo a cada subida */
    q = await rodar(Object.assign({}, ANO, SF), { planoStatus: plano({ origem: 'sem_fonte' }) });
    assert.ok(q.feito === false && q.sobrou === true && pediu === null && /já foi relido/.test(q.motivo) && !/com erro/.test(q.motivo), 'releu de novo um período já relido: ' + JSON.stringify(q));
    q = await rodar(Object.assign({}, ANO, SF), { planoStatus: plano({ origem: 'sem_fonte', com_erro: 2, parado: true, de: '2026-01-01', ate: '2026-11-30' }) });
    assert.ok(q.feito === false && q.sobrou === true && pediu === null && /2 fatia\(s\) com erro/.test(q.motivo), 'plano próprio concluído (com erro, parado, mais largo) tinha que segurar: ' + JSON.stringify(q));
    /* …inclusive o que terminou com fatia em erro (passageiro ou fixo): quem refaz erro passageiro é o motor do plano, nas
       rodadas dele; a empresa não relê em laço na subida */
    q = await rodar(Object.assign({}, ANO, SF), { planoStatus: plano({ origem: 'sem_fonte', com_erro: 2, fatias: [{ estado: 'ok' }, { estado: 'erro', transitorio: true }, { estado: 'erro', transitorio: false }] }) });
    assert.ok(q.feito === false && q.sobrou === true && pediu === null && /2 fatia\(s\) com erro/.test(q.motivo) && /backfill-plano/.test(q.motivo), 'plano próprio concluído com fatia em erro: fica pro /backfill-plano, sem plano novo: ' + JSON.stringify([q, pediu]));
    /* …mas só o DELA e só se COBRE: plano do dono concluído, ou o dela que não alcança o período, não seguram */
    q = await rodar(Object.assign({}, ANO, SF), { planoStatus: plano({ origem: null }) });
    assert.ok(q.feito === true && pediu && pediu[2] === 'sem_fonte', 'plano do dono já concluído não é "já relido": ' + JSON.stringify(q));
    assert.ok(/no lugar do plano de 2026-01-02 a 2026-11-15, já concluído$/.test(q.motivo), 'o plano concluído que deu lugar tem que ficar dito no log: ' + q.motivo);
    q = await rodar(Object.assign({}, ANO, SF), { planoStatus: plano({ origem: null, de: '2026-09-01', ate: '2026-09-30', com_erro: 1 }) });
    assert.ok(q.feito === true && /no lugar do plano de 2026-09-01 a 2026-09-30, já concluído \(1 fatia\(s\) com erro\)$/.test(q.motivo), 'e, se ele tinha fatia com erro, isso também: ' + q.motivo);
    q = await rodar(Object.assign({}, ANO, SF), { planoStatus: plano({ origem: 'sem_fonte', ate: '2026-11-14' }) });
    assert.ok(q.feito === true && pediu, 'o plano próprio que termina ANTES da última venda sem a fonte não cobre o período');
    q = await rodar(Object.assign({}, ANO, SF), { planoStatus: plano({ origem: 'sem_fonte', de: '2026-01-03' }) });
    assert.ok(q.feito === true && pediu, 'o plano próprio que começa DEPOIS da primeira venda sem a fonte não cobre o período');

    /* sem saber do plano, ou sem como criar: não cria */
    for (const [nome, extra] of [['sem planoStatus', { planoStatus: null }], ['sem criarPlanoPeriodo', { criarPlanoPeriodo: null }],
      ['planoStatus lança', { planoStatus: () => { throw new Error('disco'); } }], ['planoStatus sem resposta', { planoStatus: () => null }]]) {
      q = await rodar(Object.assign({}, ANO, SF), extra);
      assert.ok(q.feito === false && pediu === null && /de 2026-01-02 a 2026-11-15/.test(q.motivo), nome + ': criou assim mesmo: ' + JSON.stringify([q, pediu]));
    }
    /* o disco recusou o plano: não diz que fez */
    q = await rodar(Object.assign({}, ANO, SF), { criarPlanoPeriodo: async () => ({ ok: false }) });
    assert.strictEqual(q.feito, false, 'plano que não foi criado não pode sair como feito');
    /* ano VAZIO continua sendo o plano do ANO (o caminho de antes), sem olhar as vendas sem a fonte */
    banco = Object.assign({}, SF);
    q = await rodar(banco, { planoExiste: () => false });
    assert.ok(q.feito === true && anual && anual[0] === '2026-01-01' && pediu === null && !banco.consultasSemFonte, 'ano vazio tinha que criar o plano do ano, como sempre: ' + JSON.stringify([q, anual, pediu]));
  }

  // a rota percorre a configuração única; a GOOD se prepara na subida
  const idx = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8');
  assert.ok(/inicioVendas: c\.inicioVendas \|\| null/.test(idx), 'a rota não passa o início das vendas da empresa');
  assert.ok(/path === '\/embarque\/dados' && method === 'GET'/.test(idx) && /regD\.ativas\(\)\.map\(\(x\) => x\.id\)\.filter\(\(id\) => regD\.temCapacidade\(id, 'checkout'\)\)/.test(idx) && /for \(const chave of idsD\)/.test(idx),
    'a rota /embarque/dados não percorre o registro canônico (empresa nova ficaria de fora)');
  /* Codex #735: o registro dá as três de hoje com checkout — a lista não sai vazia */
  { const regT = require('../lib/empresas/registro').carregar({ servico: 'mover-pedidos' });
    const idsT = regT.ativas().map((x) => x.id).filter((id) => regT.temCapacidade(id, 'checkout'));
    assert.deepStrictEqual(idsT.map((id) => require('../lib/checkout/config-empresa').configCheckout(id).loja).sort(), ['amb', 'girassol', 'good'], 'o registro não deu as três empresas com checkout: ' + idsT); }
  /* 16/11 (montarCheckout, passo 7): a preparação sozinha mora no agendador (era só da GOOD) — as três entregam o plano DELAS */
  const ag = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'agendador.js'), 'utf8');
  assert.ok(/saude-dados-empresa'\)\.prepararSozinha\(empresa, \{/.test(ag), 'o agendador não prepara a empresa sozinha na subida');
  for (const [arq, pl] of [['good-checkout-offline/index.js', '_planoGood'], ['amb-checkout-offline/index.js', '_planoAmb'], ['girassol-backup-offline/gbo-app.js', '_planoGir']]) {
    const s = fs.readFileSync(path.join(raiz, arq), 'utf8'); const k = s.indexOf("require('../lib/checkout/agendador').criarAgendador({");
    assert.ok(k > 0 && s.slice(k, s.indexOf('\n});', k)).includes('\n  plano: ' + pl + ','), arq + ': não entrega o plano dela ao agendador (a preparação sozinha não aconteceria)');
  }
  console.log('ok — saúde dos dados: banco, histórico do ano, rotina diária e TikTok com o que fazer; "não sei" nunca vira ok; a empresa sem histórico ganha o plano do ano sozinha; as vendas antigas sem a fonte da comissão/frete são relidas sozinhas, uma vez por período');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
