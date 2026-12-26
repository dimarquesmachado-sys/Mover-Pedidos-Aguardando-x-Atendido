'use strict';
/* ponto/ponto-escalas.js — MUDAR A ESCALA DE HOJE NÃO MEXE NOS MESES QUE JÁ PASSARAM (26/12/2026, auditoria do Codex, A189).

   A atribuição da escala tem data de início, mas apontava pra uma linha que se editava no lugar: trocar 8h por 6h hoje refazia o previsto, as extras e as
   faltas de todos os meses em que aquela escala valeu — inclusive os já fechados com a contabilidade. E excluir a escala apagava junto os vínculos antigos.
     · EDITAR as horas, os horários ou a tolerância de uma escala que já valeu cria uma escala NOVA, que vale do dia escolhido (hoje, se ninguém disser) em
       diante: quem estava na antiga passa pra nova naquele dia, e a antiga fica guardada, com os dias dela. Só o nome, ou escala que ainda não valeu: muda no lugar.
     · CORRIGIR O PASSADO (a escala foi cadastrada errada) continua possível, mas só dizendo: `corrigir_passado`.
     · EXCLUIR a que já valeu só a tira da lista; com gente nela hoje, é recusado, dizendo quem. A que nunca valeu é apagada.
   O banco não tem coluna pra "guardada": a lista fica no disco do serviço (`arquivo`). Sem ela, a antiga volta a aparecer na lista — e nenhuma conta muda.
     · A guardada não recebe ninguém: a aba do painel aberta desde antes ainda a mostra na lista de atribuir (Codex #2112).
     criar({ banco: { get, insert, patch, del }, arquivo, hoje }) → { listar(), cadastrar(dados), editar(id, novo, { vale_desde, corrigir_passado }), excluir(id),
       atribuir(funcionarios, escala, desde), tirarAtribuicao(id, passado) }
     cada um → { status, corpo } (o corpo é a resposta da rota) */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('../lib/escrita-atomica');
const CONTA = ['jornada_min', 'tolerancia_min', 'turnos'];   /* o que muda a apuração, ou o horário previsto que o espelho mostra */
const enc = encodeURIComponent, br = (d) => String(d).split('-').reverse().join('/');
const ehDia = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !Number.isNaN(Date.parse(d + 'T12:00:00Z')) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d;
const igual = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);   /* (os dias são chaves de número: saem sempre na mesma ordem) */

function criar({ banco: b, arquivo, hoje }) {
  const nao = (status, erro, mais) => ({ status, corpo: Object.assign({ erro }, mais) }), sim = (corpo) => ({ status: 200, corpo });
  /* { id: { ate } } — ausente = nenhuma; que não abre LANÇA (quem só lista segue sem ela; quem grava não apaga as outras) */
  function lerGuardadas() {
    let cru; try { cru = fs.readFileSync(arquivo, 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return {}; throw e; }
    const j = JSON.parse(cru); if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('a lista das escalas guardadas não tem o formato esperado'); return j;
  }
  function guardar(id, ate) { const g = lerGuardadas(); g[String(id)] = { ate }; fs.mkdirSync(path.dirname(arquivo), { recursive: true }); gravarAtomico(arquivo, JSON.stringify(g)); }
  const guardadas = () => { try { return lerGuardadas(); } catch (e) { console.error('[ponto] a lista das escalas guardadas não abre: ' + String((e && e.message) || e).slice(0, 120)); return {}; } };
  const vespera = (d) => new Date(Date.parse(d + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
  /* a atribuição que vale pra pessoa no dia: a mesma regra da apuração (ponto/index.js › montarEscalas) */
  const vigente = (atrs, func, dia) => { let c = null; for (const a of atrs) if (String(a.funcionario_id) === String(func) && String(a.vigencia_inicio) <= dia) c = a; return c; };
  const atribuicoesDe = async (funcs) => (funcs.length ? b.get('escala_funcionario?select=*&order=vigencia_inicio.asc&funcionario_id=in.(' + funcs.map(enc).join(',') + ')') : []);
  const pessoas = (l) => Array.from(new Set(l.map((a) => a.funcionario_id)));
  /* uma mudança por vez: o clique duplo não cria duas versões */
  let fila = Promise.resolve(); const umaPorVez = (f) => (...a) => { const eu = fila.then(() => f(...a)); fila = eu.catch(() => {}); return eu; };

  async function listar() { const g = guardadas(); return sim((await b.get('escalas?select=*&order=nome.asc')).map((e) => (g[String(e.id)] ? Object.assign({}, e, { guardada: true, ate: g[String(e.id)].ate || null }) : e))); }

  /* cria a escala. A resposta do banco pode se perder com a linha já gravada (Codex #2112): procura a que nasceu agora, igual e sem ninguém, e a apaga — senão a
     próxima tentativa deixaria duas com o mesmo nome na lista */
  async function criarLinha(linha) {
    const antes = new Set((await b.get('escalas?select=id')).map((e) => String(e.id)));
    try { const ins = await b.insert('escalas', linha), e = Array.isArray(ins) ? ins[0] : ins; if (e && e.id != null) return { escala: e }; } catch (e) { /* procura abaixo */ }
    try {
      const sobra = (await b.get('escalas?select=*')).filter((e) => !antes.has(String(e.id)) && Object.keys(linha).every((k) => igual(e[k], linha[k])));
      for (const e of sobra) if (!(await b.get('escala_funcionario?select=id&escala_id=eq.' + enc(e.id))).length) await b.del('escalas', 'id=eq.' + enc(e.id));
    } catch (e) { return { erro: nao(500, 'Não consegui salvar a escala, e pode ter sobrado uma repetida na lista, sem ninguém nela. Recarregue a página antes de tentar de novo.') }; }
    return { erro: nao(500, 'Não consegui salvar a escala. Nada mudou: tente de novo.') };
  }
  async function cadastrar(d) {
    if (!d || !d.nome || !d.jornada_min) return nao(400, 'Nome e jornada são obrigatórios.');
    const c = await criarLinha({ nome: d.nome, jornada_min: d.jornada_min, tolerancia_min: d.tolerancia_min == null ? 10 : d.tolerancia_min, turnos: d.turnos == null ? null : d.turnos }); return c.erro || sim(c.escala);
  }

  async function editar(id, dados, o) {
    const novo = {}; for (const k of ['nome'].concat(CONTA)) if (dados && dados[k] !== undefined) novo[k] = dados[k];
    const op = o || {}, atual = (await b.get('escalas?select=*&id=eq.' + enc(id)))[0]; if (!atual) return nao(404, 'Essa escala não existe mais. Recarregue a página.');
    if (guardadas()[String(id)]) return nao(409, 'Essa é uma escala antiga, guardada por causa dos meses que já passaram. Edite a que está valendo hoje.');
    const noLugar = async () => { const u = Object.keys(novo).length ? await b.patch('escalas', 'id=eq.' + enc(id), novo) : [atual]; return sim(Object.assign({}, Array.isArray(u) ? u[0] : u, { mudou_no_lugar: true })); };
    if (op.corrigir_passado === true || !CONTA.some((k) => novo[k] !== undefined && !igual(novo[k], atual[k]))) return noLugar();
    const desde = op.vale_desde == null || op.vale_desde === '' ? hoje() : String(op.vale_desde);
    if (!ehDia(desde)) return nao(400, 'A data de início não é um dia válido.');
    if (desde > hoje()) return nao(400, 'A mudança vale de hoje ou de um dia que já passou. Pra uma data futura, cadastre outra escala e atribua com essa data.');
    const dela = await b.get('escala_funcionario?select=*&escala_id=eq.' + enc(id)), antes = dela.filter((a) => String(a.vigencia_inicio) < desde), depois = dela.filter((a) => String(a.vigencia_inicio) >= desde);
    if (!antes.length) {   /* nenhum dia antes da mudança usa esta escala */
      /* (Codex #2112) pediu um dia que já passou, e a escala só começou depois dele: dizer, em vez de salvar valendo de outro dia */
      const comeca = depois.map((a) => String(a.vigencia_inicio)).sort()[0];
      if (comeca && desde < hoje() && desde < comeca) return nao(400, 'Esta escala só começou a valer em ' + br(comeca) + '. Escolha essa data, ou uma depois. Pra ela valer antes, use "Atribuir escala a funcionários" com a data que você quer.');
      return noLugar();
    }
    const todas = await atribuicoesDe(pessoas(antes)), passam = pessoas(antes).filter((f) => { const v = vigente(todas, f, desde); return v && String(v.escala_id) === String(id) && String(v.vigencia_inicio) < desde; });
    const linha = {}; for (const k of ['nome'].concat(CONTA)) linha[k] = novo[k] === undefined ? atual[k] : novo[k];
    const c = await criarLinha(linha); if (c.erro) return c.erro;
    const nova = c.escala;
    try {
      if (passam.length) await b.insert('escala_funcionario', passam.map((f) => ({ funcionario_id: f, escala_id: nova.id, vigencia_inicio: desde })), 'return=minimal');
      if (depois.length) await b.patch('escala_funcionario', 'escala_id=eq.' + enc(id) + '&vigencia_inicio=gte.' + desde, { escala_id: nova.id });
    } catch (e) {
      /* desfaz: as de depois voltam pra antiga ANTES de apagar o que é da nova (a resposta pode ter se perdido com a troca feita) */
      try {
        if (depois.length) await b.patch('escala_funcionario', 'id=in.(' + depois.map((a) => enc(a.id)).join(',') + ')', { escala_id: atual.id });
        await b.del('escala_funcionario', 'escala_id=eq.' + enc(nova.id)); await b.del('escalas', 'id=eq.' + enc(nova.id));
      } catch (x) { return nao(500, 'Não consegui terminar a mudança, nem desfazer tudo. Confira as escalas de cada funcionário antes de fechar o mês.'); }
      return nao(500, 'Não consegui salvar a mudança. Nada mudou: tente de novo.');
    }
    const avisos = []; if (depois.some((a) => String(a.vigencia_inicio) > desde && String(a.vigencia_inicio) <= hoje())) avisos.push('Pra quem entrou nesta escala depois desse dia, vale desde o dia em que entrou.');
    try { guardar(id, vespera(desde)); } catch (e) { avisos.push('A escala antiga continua aparecendo na lista (não consegui guardá-la), mas as horas estão certas.'); }
    return sim(Object.assign({}, nova, { vale_desde: desde, antiga_ate: vespera(desde), funcionarios: passam.length }, avisos.length ? { aviso: avisos.join(' ') } : {}));
  }

  async function excluir(id) {
    const dia = hoje(), dela = await b.get('escala_funcionario?select=*&escala_id=eq.' + enc(id)), usadas = dela.filter((a) => String(a.vigencia_inicio) <= dia);
    if (!usadas.length) { await b.del('escala_funcionario', 'escala_id=eq.' + enc(id)); await b.del('escalas', 'id=eq.' + enc(id)); return sim({ ok: true }); }
    const todas = await atribuicoesDe(pessoas(dela)), presos = pessoas(dela).filter((f) => { const v = vigente(todas, f, dia); return (v && String(v.escala_id) === String(id)) || dela.some((a) => a.funcionario_id === f && String(a.vigencia_inicio) > dia); });
    if (presos.length) {
      const nomes = (await b.get('funcionarios?select=id,nome&id=in.(' + presos.map(enc).join(',') + ')')).map((f) => f.nome);
      return nao(409, 'Esta escala ainda vale pra ' + (nomes.length ? nomes.slice(0, 8).join(', ') + (nomes.length > 8 ? ' e mais ' + (nomes.length - 8) : '') : presos.length + ' funcionário(s)') + '. Atribua outra escala a eles e depois tire esta. Os dias que já passaram continuam com ela.');
    }
    try { guardar(id, vespera(dia)); } catch (e) { return nao(500, 'Não consegui tirar a escala da lista. Nada mudou: tente de novo.'); }
    return sim({ ok: true, guardada: true });
  }

  async function atribuir(funcionarios, escala, desde) {
    if (!Array.isArray(funcionarios) || !funcionarios.length || !escala || !desde) return nao(400, 'Selecione a escala, ao menos um funcionário e a data de início.');
    if (guardadas()[String(escala)]) return nao(409, 'Essa escala é antiga: só vale pros dias que já passaram. Recarregue a página e escolha a que está valendo hoje.');
    await b.insert('escala_funcionario', funcionarios.map((f) => ({ funcionario_id: f, escala_id: escala, vigencia_inicio: desde })), 'return=minimal');
    return sim({ ok: true, total: funcionarios.length });
  }
  /* tirar uma atribuição que já valeu muda dias que já passaram: só dizendo */
  async function tirarAtribuicao(id, passado) {
    const a = (await b.get('escala_funcionario?select=*&id=eq.' + enc(id)))[0];
    if (a && String(a.vigencia_inicio) < hoje() && passado !== true) return nao(409, 'Esta escala vale desde ' + br(a.vigencia_inicio) + ' pra este funcionário. Tirar muda as horas previstas, as extras e as faltas dos dias que já passaram.', { passado: true });
    await b.del('escala_funcionario', 'id=eq.' + enc(id)); return sim({ ok: true });
  }
  return { listar, cadastrar: umaPorVez(cadastrar), editar: umaPorVez(editar), excluir: umaPorVez(excluir), atribuir: umaPorVez(atribuir), tirarAtribuicao: umaPorVez(tirarAtribuicao) };
}
module.exports = { criar };
