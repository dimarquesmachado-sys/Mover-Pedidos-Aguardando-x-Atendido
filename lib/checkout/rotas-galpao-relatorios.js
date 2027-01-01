'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   📊 RELATÓRIOS DO WMS — as rotas (13/12/2026). O dono: "Tem parte de relatório? … pense td q da pra bolar e entregar de relatorio
   e dados e apresentar nessa tela de relatórios. Se é q talvez ja tenha, aí me diz só onde está. Senao, bora criar." (O plano, um
   PR por parte, está em docs/NORTE-WMS.md, passo 10.)

   SÓ ADMIN (a regra da aprovação: admin explícito na lista da empresa) — o relatório soma o galpão inteiro e o custo do que está
   parado; o dono: "custo só o admin consegue ver" e, em 11/12, "Deixa esse número de sku, quantos itens já contados, pra admin só
   ver". O estoquista não recebe o link (lib/checkout/painel/atalhos-galpao) e, se abrir o endereço, leva 403.

   Rotas (com a sessão do checkout, SÓ ADMIN):
     GET <prefixo>/galpao-relatorios           a tela (lib/checkout/painel/relatorios-galpao)
     GET <prefixo>/galpao-relatorios-saidas    ?dias=N (1 a 366; sem ele, desde o começo) → { ok, dias, desde, ate, completo,
           lido_desde, saidas: [{ sku, nome, endereco, vezes, unidades, ultima, empresa?, empresa_nome? }], por_dia: [{ dia, vezes,
           unidades }], listas, sem_lista, ignoradas, vizinha? } — o que SAIU pela separação do WMS no período, das duas empresas
           do galpão (10b — a conta é lib/galpao-saidas; o nome de quem separou NÃO vai)
     GET <prefixo>/galpao-relatorios-caminho   ?dias=N (igual) → { ok, dias, desde, ate, completo, lido_desde, pausa_min, viagens: [{ quem,
           lista, inicio, fim, bipes, unidades, paradas: [[prédio, bipes, unidades], …], empresa?, empresa_nome? }], ignoradas,
           por_empresa: { <id>: [viagem…] } (13/12: as de cada empresa, refeitas só com os bipes dela), vizinha? } — o CAMINHO: a ordem dos bipes de cada pessoa em cada lista, das duas empresas (10c — a conta é
           lib/galpao-caminho; aqui o nome de quem separou VAI: é o assunto do relatório, e a rota é só de admin)
   10a — o ESTOQUE do que for marcado: a tela lê as rotas que já existem — GET <prefixo>/enderecos-planta (a planta) e GET
   <prefixo>/localizacao-tudo (o estoque contado; o custo só vai pra sessão de admin) — e faz as contas nela
   (lib/checkout/painel/relatorio-estoque-galpao).
   25/12 (auditoria do Codex, A025, A032 a A035) — A LEITURA DE CADA EMPRESA: as duas rotas acima levam `leituras`: [{ id, nome, propria?,
   completo, lido_desde, ignoradas, listas? (só nas saídas), erro? }] — uma por empresa CONSULTADA (a daqui é a `propria`). O corte do histórico, as linhas que não
   deram pra ler e a falta são de cada uma: a tela que escolhe uma empresa não herda o aviso da outra, e a que não está na lista não foi
   lida (não é zero). `lido_desde` null com `completo` false: a leitura cortou e não se sabe até onde ela alcança.
   10b — O QUE MAIS SAI: `o.lancamentosDesde({ tipos, desde })` lê o histórico desta empresa (lib/galpao-estoque) e a vizinha
   mostra o dela pela peça 'local' (lib/checkout/galpao-vizinha). A vizinha fora do ar NÃO esconde o que é daqui — e a resposta
   diz (`vizinha.erro`), pra tela avisar que falta. O histórico é lido pelo FIM (lib/galpao-historico): quando o período pedido
   começa antes do que foi lido, `completo` vem false e `lido_desde` diz a partir de quando o número é inteiro.
   10c — O CAMINHO DO ESTOQUISTA: as mesmas separações do período (a mesma leitura das duas empresas, com os mesmos avisos),
   postas em viagens — os bipes seguidos da mesma pessoa na mesma lista (lib/galpao-caminho).
     GET <prefixo>/galpao-relatorios-resultado → { ok, hoje, empresas: [{ id, nome, dias | null, erro? }] } — 19/12 (passo 10e3a do
           docs/NORTE-ESTOQUE-INTELIGENTE.md): o 📈 RESULTADO guardado de cada dia (lib/galpao-resultado — a madrugada grava), desta
           empresa e da vizinha do galpão; `hoje` é o dia de São Paulo (a semana é a dos 7 dias até ontem — a conta é da tela:
           lib/checkout/painel/relatorio-resultado-galpao). O daqui que não lê: 500. A vizinha fora do ar (ou o arquivo dela que não
           lê): ela vai com `dias` null e o `erro` — nunca como se não tivesse dia nenhum.
   ───────────────────────────────────────────────────────────────────────────── */
function criar(o) {
  for (const n of ['prefixo', 'json', 'validarSessao', 'marca', 'souAdmin']) if (!o || !o[n]) throw new Error('rotas-galpao-relatorios: falta ' + n);
  const { prefixo, json, validarSessao, marca, souAdmin } = o;
  const TELA = prefixo + '/galpao-relatorios', SAIDAS = TELA + '-saidas', CAMINHO = TELA + '-caminho', RESULTADO = TELA + '-resultado';
  const EU = String(o.empresaId || '');
  /* a vizinha no galpão (nunca estoura; a própria empresa não é vizinha dela) → { id, nome, local? } | null */
  const vizinha = () => { let v = null; try { v = typeof o.vizinha === 'function' ? o.vizinha() : null; } catch (e) { v = null; } return v && v.id && String(v.id) !== EU ? v : null; };
  /* o histórico de uma empresa, sem estourar → { ok, linhas, inteiro, antiga } | { ok:false, erro } */
  const ler = (f, pedido, quemE) => {
    if (typeof f !== 'function') return { ok: false, erro: quemE };
    let r = null;
    try { r = f(pedido); } catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
    return r && r.ok === true && Array.isArray(r.linhas) ? r : { ok: false, erro: String((r && r.erro) || 'sem resposta').slice(0, 160) };
  };
  /* AS SEPARAÇÕES DO PERÍODO pedido (?dias=N), desta empresa e da vizinha do galpão — o que o 10b e o 10c leem, com os mesmos avisos
     → null (o histórico daqui não leu: o erro já foi respondido) | { cabeca: { ok, dias, desde, ate, completo, lido_desde }, de, ate
       (os dias de Brasília do período: `de` null = desde o começo), partes: [{ linhas, dona: null | { id, nome } }], vizinha?: { id,
       nome, erro? }, leituras (sem o `ignoradas` — quem soma põe, com porLeitura) } ; cada parte leva `descartadas` (e `incompletas`: dessas, as que dizem o que foi) */
  function separacoes(res, urlObj) {
    const G = require('../galpao-saidas');
    const agora = typeof o.agora === 'function' ? Number(o.agora()) : Date.now();
    const dias = G.diasDe(urlObj.searchParams ? urlObj.searchParams.get('dias') : null), desde = G.desdeDe(dias, agora);
    const pedido = { tipos: ['separacao'], desde };
    const meu = ler(o.lancamentosDesde, pedido, 'os relatórios estão sem o histórico do galpão');
    if (!meu.ok) { json(res, 500, { ok: false, erro: meu.erro }); return null; }
    const partes = [{ linhas: meu.linhas, dona: null, descartadas: Number(meu.descartadas) || 0, incompletas: meu.incompletas || [] }];
    /* até onde o que foi lido é inteiro: a empresa que não leu o arquivo desde o começo só sabe de `antiga` pra cá — e está completa
       quando o período pedido começa DEPOIS do ponto em que a leitura dela cortou */
    const alcance = (r) => (r.inteiro === true ? { completo: true, lido_desde: null } : { completo: Boolean(desde && r.antiga && desde >= r.antiga), lido_desde: r.antiga || null });
    const leituras = [Object.assign({ id: EU, nome: String(o.empresaNome || EU), propria: true }, alcance(meu))];
    const v = vizinha();
    let info;
    if (v) {
      info = { id: String(v.id), nome: String(v.nome || v.id) };
      const dela = ler(v.local && v.local.lancamentosDesde, pedido, 'o WMS da ' + info.nome + ' não está no ar');
      if (dela.ok) {
        partes.push({ linhas: dela.linhas, dona: info, descartadas: Number(dela.descartadas) || 0, incompletas: dela.incompletas || [] });
        leituras.push(Object.assign({ id: info.id, nome: info.nome }, alcance(dela)));
      } else { info.erro = dela.erro; leituras.push({ id: info.id, nome: info.nome, completo: false, lido_desde: null, erro: dela.erro }); }
    }
    /* as duas juntas: completo quando cada uma que leu está; `lido_desde` é o corte mais novo — e, com um corte que não se sabe onde foi
       (Codex A034: a data dele sumia atrás da da outra empresa, e a leitura saía "completa"), não se sabe o das duas */
    const lidas = leituras.filter((l) => !l.erro), completo = lidas.every((l) => l.completo);
    const semData = lidas.some((l) => !l.completo && !l.lido_desde), cortes = lidas.map((l) => l.lido_desde).filter(Boolean).sort();
    return Object.assign({ cabeca: { ok: true, dias, desde, ate: new Date(agora).toISOString(), completo, lido_desde: semData ? null : cortes.pop() || null },
      de: desde ? G.diaDe(desde) : null, ate: G.diaDe(agora), partes, leituras }, info ? { vizinha: info } : {});
  }
  /* as linhas fora da conta de cada parte ([n, …], na ordem de `partes`) + as que o leitor descartou → { ignoradas (de todas), leituras }.
     `listas` (25/12, Codex A031): quantas listas de separação de cada parte — a lista é de UMA empresa (cada uma separa os pedidos dela:
     lib/galpao-separacao, com um id por lista), e a tela diz quantas são de cada uma */
  function porLeitura(s, contas, listas) {
    const de = {}, quantas = {};
    let ignoradas = 0;
    s.partes.forEach((p, i) => { const n = (Number(contas[i]) || 0) + p.descartadas; de[p.dona ? String(p.dona.id) : EU] = n; if (listas) quantas[p.dona ? String(p.dona.id) : EU] = listas[i]; ignoradas += n; });
    return { ignoradas, leituras: s.leituras.map((l) => (l.erro ? l : Object.assign({}, l, { ignoradas: de[l.id] || 0 }, listas ? { listas: quantas[l.id] || 0 } : {}))) };
  }
  /* 10b — o que saiu pela separação no período, das duas empresas do galpão */
  function saidas(res, urlObj) {
    const G = require('../galpao-saidas'), s = separacoes(res, urlObj);
    if (!s) return true;
    /* (01/01/2027, GW09) a saída sem a posição, que o leitor descartou, ainda prova que o produto saiu: vai pra soma, que a põe em `incompletas` */
    const somas = s.partes.map((p) => G.somar(p.linhas.concat(p.incompletas), p.dona));
    json(res, 200, Object.assign(s.cabeca, G.juntar(somas, s.de, s.ate), porLeitura(s, somas.map((x, i) => x.ignoradas - s.partes[i].incompletas.length), somas.map((x) => x.listas)), s.vizinha ? { vizinha: s.vizinha } : {}));
    return true;
  }
  /* 10c — o caminho do estoquista: as mesmas separações, em viagens (a ordem dos bipes de cada pessoa em cada lista) */
  function caminho(res, urlObj) {
    const C = require('../galpao-caminho'), s = separacoes(res, urlObj);
    if (!s) return true;
    /* (13/12, Codex #1297) AS VIAGENS DE CADA EMPRESA, refeitas só com os bipes dela — pra tela que escolhe uma empresa. A viagem
       das duas juntas leva a empresa do 1º bipe: filtrar as viagens já juntadas punha os bipes da outra na escolhida (2 da Girassol
       e 7 da GOOD na mesma lista: 9 unidades "só Girassol" e nenhuma viagem "só GOOD"). Chave: o id da empresa (a daqui: empresaId) */
    const porEmpresa = {}, fora = [];
    for (const p of s.partes) { const r = C.viagens([p]); porEmpresa[p.dona ? String(p.dona.id) : EU] = r.viagens; fora.push(r.ignoradas); }
    json(res, 200, Object.assign(s.cabeca, { pausa_min: C.PAUSA_MIN }, C.viagens(s.partes), porLeitura(s, fora), { por_empresa: porEmpresa }, s.vizinha ? { vizinha: s.vizinha } : {}));
    return true;
  }
  /* 10e3a — o 📈 resultado guardado das duas empresas do galpão (só leitura; a conta da semana é da tela) */
  function resultado(res) {
    const GRES = require('../galpao-resultado');
    const agora = typeof o.agora === 'function' ? Number(o.agora()) : Date.now();
    const guardado = (f, semF) => {
      if (typeof f !== 'function') return { ok: false, erro: semF };
      let r = null;
      try { r = f(); } catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
      return r && r.ok === true && r.dados && typeof r.dados.dias === 'object' && r.dados.dias && !Array.isArray(r.dados.dias) ? r : { ok: false, erro: String((r && r.erro) || 'sem resposta').slice(0, 160) };
    };
    const meu = guardado(o.resultadoGuardado, 'os relatórios estão sem o resultado guardado do galpão');
    if (!meu.ok) { json(res, 500, { ok: false, erro: meu.erro }); return true; }
    const empresas = [{ id: EU, nome: String(o.empresaNome || EU), dias: meu.dados.dias }];
    const v = vizinha();
    if (v) {
      const nome = String(v.nome || v.id), dela = guardado(v.local && v.local.resultadoGuardado, 'o WMS da ' + nome + ' não está no ar');
      empresas.push(Object.assign({ id: String(v.id), nome, dias: dela.ok ? dela.dados.dias : null }, dela.ok ? {} : { erro: dela.erro }));
    }
    json(res, 200, { ok: true, hoje: GRES.diaSP(agora), empresas });
    return true;
  }
  return async function rotasGalpaoRelatorios(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (p !== TELA && p !== SAIDAS && p !== CAMINHO && p !== RESULTADO) return false;
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String((sess && sess.nome) || sess || '');
    if (souAdmin(quem) !== true) { json(res, 403, { ok: false, erro: 'só admin' }); return true; }
    if (method !== 'GET') { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
    if (p === SAIDAS) return saidas(res, urlObj);
    if (p === CAMINHO) return caminho(res, urlObj);
    if (p === RESULTADO) return resultado(res);
    /* de quem é a tela, com o galpão dividido (o produto sem carimbo é dela) — como no 📍 Mapeamento */
    const v = vizinha();
    const casa = v && o.empresaId ? { id: String(o.empresaId), nome: String(o.empresaNome || o.empresaId) } : null;
    let tela;
    try { tela = require('./painel/relatorios-galpao').renderizar(marca, { casa }); }
    catch (e) { json(res, 500, { ok: false, erro: 'tela dos relatórios: ' + e.message }); return true; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(tela);
    return true;
  };
}

module.exports = { criar };
