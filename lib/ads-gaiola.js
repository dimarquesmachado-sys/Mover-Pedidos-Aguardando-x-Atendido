'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   ADS — A GAIOLA DA VERBA (a conferência final do servidor, 14/12/2026). Piloto Girassol Ads (docs/GIRASSOL-ADS-PILOTO.md).

   O que pediu (revisão do ChatGPT no #1301, trazida pelo dono): "Na validação final do servidor, exigir limites totais
   diários e mensais por empresa e por agente. Contabilizar consumo, reservas ainda em aberto e exposição restante de
   campanhas mantidas, inclusive fora do piloto, sem duplicação. Bloquear expansão na ausência de limites totais. Provar
   com duas rodadas simultâneas que a mesma folga não é utilizada duas vezes." E o caso: "Teto mensal total de R$ 1.500
   menos R$ 1.495 consumidos e R$ 2 reservados deixa só R$ 3. Se a exposição restante não coberta for de R$ 10, sinalizar
   R$ 7 de excesso, bloquear expansão e pedir contenção."

   O otimizador (lib/ads-otimizador.js) PROPÕE; esta peça CONFERE a proposta contra o dinheiro da empresa e reserva a
   folga que a proposta usa. Nada aqui mexe em campanha: o resultado é o plano conferido + a reserva no livro.

   AS CONTAS (centavos; o mês e o dia de São Paulo):
     · exposição do DIA  = soma dos orçamentos por dia propostos (os do grupo CONTROLE também: eles gastam a mesma conta)
                         + os das campanhas FORA do plano (`fora_do_piloto` — só as que não estão no plano, pra não contar
                         duas vezes);
     · exposição do MÊS  = essa soma × os dias que faltam no mês (contando hoje) — o orçamento diário do ML é uma média,
                           então o que ficar configurado pode ser gasto até o fim do mês;
     · folga do MÊS      = teto do mês − consumido no mês − reservas em aberto (de outras rodadas);
     · folga do DIA      = teto do dia − reservas em aberto de hoje (o gasto do dia já está dentro dos orçamentos).
   Cada uma vale pra EMPRESA e pra cada AGENTE. O que só MANTÉM (o orçamento de hoje das campanhas mantidas e as de fora
   do piloto) é calculado primeiro: se isso sozinho já passa da folga, é EXCESSO — a gaiola bloqueia toda expansão e pede
   CONTENÇÃO (o corte do que já roda é decisão do dono). Se cabe, as EXPANSÕES entram na ordem do plano (o otimizador já
   ordena… e aqui a ordem é refeita: maior retorno primeiro, desempate pelo SKU e pelo anúncio — nunca a ordem da lista)
   enquanto couberem; a que não cabe volta pro orçamento de hoje.

   SEM LIMITE TOTAL (da empresa ou do agente), NADA EXPANDE — não há "à vontade".

   O LIVRO DE RESERVAS (`<pasta da empresa>/agentes-preco/ads-reservas.json`): a rodada que conferiu reserva o que a
   expansão dela vai expor no mês; a próxima rodada vê a reserva e não usa a mesma folga. Uma conferência por empresa de
   cada vez (trava no processo) e o livro é lido, conferido e gravado dentro dela; grava em arquivo temporário e troca
   de nome — duas rodadas da mesma empresa ao mesmo tempo entram em FILA (a segunda espera a primeira gravar a reserva e
   então confere com ela; a trava é do processo, e o serviço roda numa instância só). Livro ilegível = "não sei quanto já
   foi reservado" → nada expande. A reserva vale até o fim do dia de SP
   (no dia seguinte o consumo real já conta o que foi gasto) ou até ser liberada.

   28/12/2026 (Codex A130, A132 a A135):
     · cada revisão de uma rodada tem a sua VERSÃO: revista, a reserva é outra, e descartar a antiga não solta a nova (as duas tinham o
       mesmo id: liberar a primeira soltava a folga da segunda e uma terceira rodada a usava). Conferir de novo a mesma coisa devolve a
       mesma versão;
     · a decisão diz o que aconteceu de verdade: ACEITA (tudo), ACEITA_PARCIAL (subiu menos do que pediu, com o valor), e
       ACEITA_SEM_EXPANSAO só quando NENHUM orçamento sobe — quem lia só a decisão descartava o plano e deixava a verba presa;
     · plano com valor que não dá pra ler (vazio, negativo, texto) é RECUSADO inteiro: antes virava conta com NaN, toda comparação dava
       falso, e a proposta seguinte passava do teto;
     · o que é dos agentes tem que caber no total (o de fora do piloto e o consumo do mês, como já era o do dia);
     · o livro é conferido com a MESMA régua ao gravar e ao ler (uma rodada com nome em número gravava e a leitura seguinte a achava
       ilegível: tudo travado até o fim do dia).
   ───────────────────────────────────────────────────────────────────────────── */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const EMPRESAS = require('./empresas');

const PASTA = 'agentes-preco';
const LIVRO = 'ads-reservas.json';
const _fila = new Map();   /* empresa → a promessa da conferência em andamento */

function _c(v) { return Math.round(Number(v) * 100); }
function _r(c) { return c / 100; }
function _ok(v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0; }
function diaSP(agora) { return new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); }
function _diasRestantes(agora) {
  const hoje = diaSP(agora), [a, m, d] = hoje.split('-').map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate() - d + 1;
}
/* (GPT, revisão de 14/12) "gira" e "girassol" são a MESMA empresa: a fila, o plano e o livro usam o id canônico do cadastro
   central (contrato-empresas.json) — senão duas rodadas com apelidos diferentes correm em filas separadas e usam a mesma
   folga. Empresa que o cadastro não conhece = sem chave = recusa. */
function chaveEmpresa(e) { const c = e ? EMPRESAS.canonico(String(e)) : null; return c ? String(c) : ''; }
function _diasRestantesDoDia(dia) { const [a, m, d] = dia.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).getUTCDate() - d + 1; }
/* o consumo vale por pouco tempo: mais velho que isto, o gasto de hoje pode já ter andado sem a gaiola saber */
const CONSUMO_VALIDADE_MS = 60 * 60 * 1000;
function arquivoLivro(dir) { return path.join(String(dir || ''), PASTA, LIVRO); }

/* o livro: { reservas: [{ id, empresa, dia, mes_c, dia_c, itens: [{ campanha, agente, de_c, para_c, hoje_c, aplicado_c? }], por_agente: {ag: {mes_c, dia_c}}, liberada }] }
   (hoje_c: o que o item expõe HOJE — o aumento menos o que a campanha já tinha gastado além do orçamento; item antigo sem ele vale inteiro) */
/* leitura e gravação ASSÍNCRONAS (o servidor não para esperando disco) — é por isso que a fila por empresa importa: sem
   ela, duas rodadas leriam o livro antes de qualquer uma gravar e usariam a mesma folga */
async function _lerLivro(dir, chave) {
  let txt;
  try { txt = await fs.promises.readFile(arquivoLivro(dir), 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return { reservas: [] }; return null; }
  let o;
  try { o = JSON.parse(txt); } catch (e) { return null; }
  return _livroLegivel(o, chave) ? o : null;
}
/* a régua do livro: a mesma pra ler e pra gravar */
function _livroLegivel(o, chave) {
  try {
    if (!o || !Array.isArray(o.reservas)) return false;
    /* (Codex #1312) valor estragado em qualquer reserva = livro ilegível (nunca conta com NaN) */
    const inteiro = (v) => Number.isInteger(v) && v >= 0;
    const ids = new Set();
    for (const r of o.reservas) {
      if (!r || typeof r.id !== 'string' || !r.id || (r.versao != null && (typeof r.versao !== 'string' || !r.versao)) || typeof r.dia !== 'string' || !inteiro(r.dia_c) || !inteiro(r.mes_c)) return false;
      if (r.por_agente != null && (typeof r.por_agente !== 'object' || Array.isArray(r.por_agente) || !Object.values(r.por_agente).every((v) => v && inteiro(v.dia_c) && inteiro(v.mes_c)))) return false;
      if (r.itens != null && (!Array.isArray(r.itens) || !r.itens.every((i) => i && typeof i.campanha === 'string' && typeof i.agente === 'string' && inteiro(i.de_c) && inteiro(i.para_c) && (i.hoje_c == null || inteiro(i.hoje_c)) && (i.aplicado_c == null || inteiro(i.aplicado_c))))) return false;
      /* (GPT, 14/12) reserva de OUTRA empresa no livro = livro trocado → ilegível */
      if (chave && chaveEmpresa(r.empresa) !== chave) return false;
      /* (GPT, 14/12) o livro tem que bater por dentro: os totais do dia e do mês (e os de cada agente) são a soma dos itens —
         uma reserva de R$ 20 com `itens: []` contaria zero e liberaria a mesma folga de novo. A data no formato do dia: com
         data estragada a reserva nunca seria "de hoje" e sumiria da conta em silêncio. */
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.dia) || typeof r.liberada !== 'boolean' || ids.has(r.id)) return false;
      ids.add(r.id);
      if (r.itens != null) {
        const diasR = _diasRestantesDoDia(r.dia);
        const hojeDe = (i) => (i.hoje_c == null ? i.para_c - i.de_c : i.hoje_c);
        const mesDe = (i) => hojeDe(i) + (i.para_c - i.de_c) * (diasR - 1);
        if (r.itens.some((i) => !i.campanha || i.para_c <= i.de_c || hojeDe(i) > i.para_c - i.de_c || (i.aplicado_c != null && (i.aplicado_c < i.de_c || i.aplicado_c > i.para_c)))) return false;
        if (r.itens.reduce((t, i) => t + hojeDe(i), 0) !== r.dia_c || r.itens.reduce((t, i) => t + mesDe(i), 0) !== r.mes_c) return false;
        /* os totais por agente batem com os itens */
        const porAg = {};
        for (const i of r.itens) { const a = porAg[i.agente] || (porAg[i.agente] = { dia_c: 0, mes_c: 0 }); a.dia_c += hojeDe(i); a.mes_c += mesDe(i); }
        const declarado = r.por_agente || {};
        const nomes = new Set(Object.keys(porAg).concat(Object.keys(declarado)));
        for (const ag of nomes) { const a = porAg[ag], d = declarado[ag]; if (!a || !d || a.dia_c !== d.dia_c || a.mes_c !== d.mes_c) return false; }
      }
    }
    return true;
  } catch (e) { return false; }
}
async function _gravarLivro(dir, livro, chave) {
  if (!_livroLegivel(livro, chave)) throw new Error('o livro ficaria ilegível');
  /* o temporário tem nome ÚNICO: com o nome só do processo, duas gravações ao mesmo tempo usariam o mesmo arquivo (uma
     apagaria o da outra) — achado ao provar a fila dos apelidos (GPT 06) */
  const arq = arquivoLivro(dir), tmp = arq + '.' + process.pid + '.' + crypto.randomUUID() + '.tmp';
  await fs.promises.mkdir(path.dirname(arq), { recursive: true });
  try { await fs.promises.writeFile(tmp, JSON.stringify(livro)); await fs.promises.rename(tmp, arq); }
  catch (e) { try { await fs.promises.unlink(tmp); } catch (e2) { /* nada */ } throw e; }
}
const _mesmosItens = (a, b) => Array.isArray(a) && a.length === b.length && a.every((i, n) => ['campanha', 'agente', 'de_c', 'para_c', 'hoje_c'].every((k) => i[k] === b[n][k]) && i.aplicado_c == null);   /* item que já virou orçamento está cumprido: pedir de novo é outra reserva */
function _abertas(livro, hoje) { return livro.reservas.filter((r) => r && !r.liberada && r.dia === hoje); }

/* o limite que falta = a primeira coisa que impede expansão */
function _limitesCompletos(lim, agentes) {
  const falta = [];
  if (!lim || !lim.empresa || !_ok(lim.empresa.dia) || !_ok(lim.empresa.mes)) falta.push('empresa (dia e mês)');
  for (const ag of agentes) {
    const a = lim && lim.agentes && lim.agentes[ag];
    if (!a || !_ok(a.dia) || !_ok(a.mes)) falta.push('agente ' + ag + ' (dia e mês)');
  }
  return falta;
}

/**
 * Confere o plano do otimizador e reserva a folga que ele usa.
 * o: { empresa (id ou apelido do cadastro central), dir (a pasta da empresa), plano (o retorno de ads-otimizador.planejar — `plano.empresa` é a MESMA),
 *      limites: { da_empresa, empresa: { dia, mes }, agentes: { [agente]: { dia, mes } } },
 *      consumo: { da_empresa, coletado_em (ms), empresa: { dia, mes }, agentes: { [agente]: { dia, mes } } },   (o gasto real de hoje e do mês até agora)
 *      fora_do_piloto: { orcamento_dia, por_agente?: { [agente]: { orcamento_dia } }, campanhas?: [{ campanha, orcamento_dia }] },   (o `gasto_hoje` delas NÃO desconta: hoje conta o orçamento inteiro; `campanhas` concilia reserva pelo id)
 *      (GPT, 14/12) empresa divergente em plano/limites/consumo = RECUSADA com codigo EMPRESA_DIVERGENTE; consumo velho
 *      (> CONSUMO_VALIDADE_MS), mês < dia, agentes > empresa ou campanhas que já gastaram mais que o consolidado =
 *      CONSUMO_INCONSISTENTE (nada expande). Redução proposta conta pelo orçamento de hoje até acontecer.
 *                                                                            (campanhas fora do plano; com orçamento > 0, a divisão por agente é obrigatória)
 *      cada proposta pode trazer `gasto_hoje` (o que a campanha já gastou hoje; sem ele, conta o orçamento inteiro hoje)
 *      rodada (id), agora? }
 * Devolve { decisao: 'ACEITA' | 'ACEITA_PARCIAL' | 'ACEITA_SEM_EXPANSAO' | 'CONTER' | 'RECUSADA', motivo, propostas (o plano CONFERIDO:
 *           expansão barrada volta pro orçamento de hoje, com codigo GAIOLA_*), aumentos: { pedido, autorizado } (R$/dia a mais),
 *           contas, reserva: { id, versao, dia, mes } } — pra liberar depois, guarde o id E a versão.
 */
function _naFila(chave, fn) {
  const antes = _fila.get(chave) || Promise.resolve();
  const esta = antes.catch(() => null).then(fn);
  const fim = esta.catch(() => null);
  _fila.set(chave, fim);
  fim.then(() => { if (_fila.get(chave) === fim) _fila.delete(chave); });
  return esta;
}

/* null = sem nome; false = nome que não serve */
function _nomeDaRodada(v) {
  if (v == null || v === '') return null;
  if (Number.isSafeInteger(v)) return String(v);
  return typeof v === 'string' && v.trim() ? v : false;
}
/* o que a proposta tem de ilegível em dinheiro, ou null */
function _valorIlegivel(p) {
  const ok = (v) => _ok(v) && Number.isSafeInteger(_c(v));
  if (!p || typeof p !== 'object') return 'proposta vazia';
  if (!ok(p.orcamento_atual)) return 'orçamento de hoje';
  if (!ok(p.ads_dia)) return 'orçamento proposto';
  return p.gasto_hoje != null && !ok(p.gasto_hoje) ? 'gasto de hoje' : null;
}

function conferir(o) { return _naFila(chaveEmpresa(o && o.empresa) || '?', () => _conferir(o)); }

async function _conferir(o) {
  const x = o || {};
  const agora = typeof x.agora === 'number' ? x.agora : Date.now();
  if (!x.empresa) return { decisao: 'RECUSADA', motivo: 'empresa não informada', propostas: [] };
  if (!x.plano || !Array.isArray(x.plano.propostas)) return { decisao: 'RECUSADA', motivo: 'sem o plano do otimizador', propostas: [] };
  const chave = chaveEmpresa(x.empresa);
  if (!chave) return { decisao: 'RECUSADA', motivo: 'empresa fora do cadastro: ' + x.empresa, propostas: [] };
  /* (GPT, 14/12) o plano da GOOD não pode ser conferido com os limites e o livro da Girassol: o plano, os limites e o
     consumo dizem de qual empresa são, e todos têm que ser a MESMA */
  const divergente = (onde, v) => ({ decisao: 'RECUSADA', codigo: 'EMPRESA_DIVERGENTE', motivo: onde + ' de outra empresa ou sem dono (' + v + ' × ' + chave + ')', propostas: [] });
  if (chaveEmpresa(x.plano.empresa) !== chave) return divergente('o plano', x.plano.empresa);
  if (!x.limites || chaveEmpresa(x.limites.da_empresa) !== chave) return divergente('os limites', x.limites && x.limites.da_empresa);
  if (!x.consumo || chaveEmpresa(x.consumo.da_empresa) !== chave) return divergente('o consumo', x.consumo && x.consumo.da_empresa);
  const rodada = _nomeDaRodada(x.rodada);
  if (rodada === false) return { decisao: 'RECUSADA', codigo: 'RODADA_INVALIDA', motivo: 'o nome da rodada tem que ser um texto (ou um número inteiro)', propostas: [] };
  const ruins = x.plano.propostas.map((p) => { const d = _valorIlegivel(p); return d ? ((p && p.sku) || '?') + ' (' + d + ')' : null; }).filter(Boolean);
  if (ruins.length) return { decisao: 'RECUSADA', codigo: 'PLANO_INVALIDO', motivo: 'o plano tem valor que não dá pra ler: ' + ruins.slice(0, 5).join(', ') + (ruins.length > 5 ? ' e mais ' + (ruins.length - 5) : ''), propostas: [] };
  {
    const hoje = diaSP(agora), dias = _diasRestantes(agora);
    const propostas = x.plano.propostas.map((p) => Object.assign({}, p));
    const doPiloto = propostas.filter((p) => p.agente !== 'Controle');
    /* (Codex #1312) o agente que só tem campanha FORA do plano também tem limite: entra na conferência */
    const poragFora = x.fora_do_piloto && x.fora_do_piloto.por_agente && typeof x.fora_do_piloto.por_agente === 'object' ? Object.keys(x.fora_do_piloto.por_agente) : [];
    const agentes = [...new Set(doPiloto.map((p) => p.agente).concat(poragFora.filter((ag) => ag !== 'Controle')))].sort();
    const fora = x.fora_do_piloto && _ok(x.fora_do_piloto.orcamento_dia) ? _c(x.fora_do_piloto.orcamento_dia) : null;

    /* o que só MANTÉM (sem nenhuma expansão) e o que EXPANDE.
       (GPT, 14/12 — caso 01) a REDUÇÃO proposta ainda não aconteceu: até a campanha aparecer com o orçamento menor (a
       próxima conferência vê o `orcamento_atual` novo), ela conta pelo orçamento de HOJE. Uma economia só proposta nunca
       financia outro aumento — se o dono aceitar o aumento e recusar o corte, o teto continua valendo. */
    const manter = (p) => _c(p.orcamento_atual);
    const expande = (p) => Math.max(0, _c(p.ads_dia) - _c(p.orcamento_atual));
    const barrar = (motivo, codigo) => {
      for (const p of doPiloto) if (expande(p) > 0) { p.ads_dia = p.orcamento_atual; p.acao = 'SEM_EXPANSAO'; p.codigo = codigo; p.motivo = motivo; }
    };

    const faltaLim = _limitesCompletos(x.limites, agentes);
    const faltaDado = [];
    if (fora == null) faltaDado.push('orçamento das campanhas fora do piloto');
    /* (Codex #1312) as campanhas de fora também contam pro AGENTE dono delas: com orçamento de fora > 0, a divisão por
       agente (`por_agente`, pode ser {} se nenhuma é dos agentes do plano) tem que vir — senão, não sei */
    const foraAg = (x.fora_do_piloto && x.fora_do_piloto.por_agente && typeof x.fora_do_piloto.por_agente === 'object') ? x.fora_do_piloto.por_agente : null;
    if (fora != null && fora > 0 && !foraAg) faltaDado.push('a divisão por agente das campanhas fora do piloto');
    const foraDoAg = (ag) => { const v = foraAg && foraAg[ag]; return v && _ok(v.orcamento_dia) ? v : null; };
    if (foraAg) for (const [ag, v] of Object.entries(foraAg)) if (!v || !_ok(v.orcamento_dia)) faltaDado.push('orçamento de fora do agente ' + ag);
    /* a parte dos agentes tem que caber no total de fora (de fora sem agente nenhum pode: o total fica maior que a soma) */
    if (fora != null && foraAg && Object.values(foraAg).reduce((t, v) => t + (v && _ok(v.orcamento_dia) ? _c(v.orcamento_dia) : 0), 0) > fora) faltaDado.push('a soma por agente das campanhas de fora passa do total de fora');
    const foraCampRaw = x.fora_do_piloto && x.fora_do_piloto.campanhas;
    const foraCamp = Array.isArray(foraCampRaw) ? foraCampRaw : [];
    if (foraCampRaw != null) {
      const ids = new Set(propostas.map((p) => String(p.campanha)));
      const ok = Array.isArray(foraCampRaw) && foraCampRaw.every((c) => c && typeof c.campanha === 'string' && c.campanha && !ids.has(c.campanha) && _ok(c.orcamento_dia)) &&
        new Set(foraCampRaw.map((c) => c.campanha)).size === foraCampRaw.length &&
        fora != null && foraCampRaw.reduce((t, c) => t + _c(c.orcamento_dia), 0) <= fora;
      if (!ok) faltaDado.push('a lista das campanhas fora do piloto (id repetido, campanha do plano, valor inválido ou soma maior que o total de fora)');
    }
    if (!x.consumo || !x.consumo.empresa || !_ok(x.consumo.empresa.mes) || !_ok(x.consumo.empresa.dia)) faltaDado.push('consumo do dia e do mês da empresa');
    for (const ag of agentes) if (!x.consumo || !x.consumo.agentes || !x.consumo.agentes[ag] || !_ok(x.consumo.agentes[ag].mes) || !_ok(x.consumo.agentes[ag].dia)) faltaDado.push('consumo do dia e do mês do agente ' + ag);
    /* (GPT, 14/12 — caso 02) o consumo consolidado tem que bater com o das campanhas: atrasado, ele esconde gasto que já
       aconteceu. Diverge ou está velho → CONSUMO_INCONSISTENTE, nada expande até conciliar. */
    const incons = [];
    if (!faltaDado.length) {
      const col = x.consumo.coletado_em;
      if (typeof col !== 'number' || !Number.isFinite(col) || col > agora + 60000 || agora - col > CONSUMO_VALIDADE_MS) incons.push('consumo sem hora de coleta ou com mais de ' + (CONSUMO_VALIDADE_MS / 60000) + ' min');
      const gastoDe = (lista) => lista.reduce((t, p) => t + (_ok(p.gasto_hoje) ? _c(p.gasto_hoje) : 0), 0);
      const cE = x.consumo.empresa;
      if (_c(cE.mes) < _c(cE.dia)) incons.push('consumo do mês menor que o do dia (empresa)');
      if (gastoDe(propostas) > _c(cE.dia)) incons.push('as campanhas já gastaram R$ ' + _r(gastoDe(propostas)) + ' hoje e o consumo da empresa diz R$ ' + _r(_c(cE.dia)));
      let somaAg = 0, somaMes = 0;
      for (const ag of agentes) {
        const cA = x.consumo.agentes[ag];
        somaAg += _c(cA.dia); somaMes += _c(cA.mes);
        if (_c(cA.mes) < _c(cA.dia)) incons.push('consumo do mês menor que o do dia (agente ' + ag + ')');
        if (gastoDe(propostas.filter((p) => p.agente === ag)) > _c(cA.dia)) incons.push('as campanhas do agente ' + ag + ' já gastaram mais hoje do que o consumo dele diz');
      }
      if (somaAg > _c(cE.dia)) incons.push('a soma do consumo dos agentes passa do consumo da empresa');
      if (somaMes > _c(cE.mes)) incons.push('a soma do consumo do mês dos agentes passa do consumo do mês da empresa');
    }
    const livro = await _lerLivro(x.dir, chave);
    if (!livro) faltaDado.push('o livro de reservas (ilegível)');
    if (faltaLim.length || faltaDado.length) {
      const motivo = (faltaLim.length ? 'sem limite total: ' + faltaLim.join(', ') : '') + (faltaLim.length && faltaDado.length ? '; ' : '') + (faltaDado.length ? 'não sei: ' + faltaDado.join(', ') : '');
      barrar('a gaiola não libera expansão — ' + motivo, faltaLim.length ? 'GAIOLA_SEM_LIMITE' : 'GAIOLA_NAO_SEI');
      return { decisao: 'ACEITA_SEM_EXPANSAO', motivo, propostas, contas: null, reserva: null };
    }
    if (incons.length) {
      const motivo = 'conciliar o consumo: ' + incons.join('; ');
      barrar('a gaiola não libera expansão — ' + motivo, 'CONSUMO_INCONSISTENTE');
      return { decisao: 'ACEITA_SEM_EXPANSAO', codigo: 'CONSUMO_INCONSISTENTE', motivo, propostas, contas: null, reserva: null };
    }

    /* as folgas, já descontadas as reservas abertas de OUTRAS rodadas */
    const abertas = _abertas(livro, hoje).filter((r) => r.id !== rodada);
    /* (Codex #1312) a reserva que JÁ VIROU orçamento (a campanha do plano já está no valor reservado) não conta de novo:
       só vale o pedaço que ainda não está no orçamento de hoje. Reserva sem campanha (antiga) vale inteira. */
    const atualDe = new Map(propostas.map((p) => [String(p.campanha), _c(p.orcamento_atual)]));
    /* (GPT, 14/12 — caso 08) a campanha que saiu do piloto continua conciliada pelo id: `fora_do_piloto.campanhas` lista as
       de fora com o orçamento de hoje; o aumento já aplicado nela não volta a contar como reserva */
    for (const c of foraCamp) if (!atualDe.has(c.campanha)) atualDe.set(c.campanha, _c(c.orcamento_dia));
    let resDia = 0, resMes = 0; const resDiaAg = {}, resMesAg = {};
    let cumpriu = false;
    for (const r of abertas) {
      if (Array.isArray(r.itens)) {
        for (const i of r.itens) {
          const agoraC = atualDe.has(i.campanha) ? atualDe.get(i.campanha) : i.de_c;
          /* (Codex #1312) o pedaço que JÁ virou orçamento fica anotado no item (`aplicado_c`): se depois o dono reduz a
             campanha, a reserva cumprida não ressuscita e não trava a folga até vencer */
          const antes = Number.isInteger(i.aplicado_c) ? i.aplicado_c : 0;
          const aplicado = Math.min(i.para_c, Math.max(antes, agoraC));
          if (aplicado > Math.max(i.de_c, antes)) { i.aplicado_c = aplicado; cumpriu = true; }
          /* (GPT, 14/12 — caso 03) a proposta antiga leva a campanha ao valor ABSOLUTO `para_c`: se o orçamento caiu abaixo
             da base da reserva, aplicá-la depois expõe a diferença inteira (de R$ 10 a R$ 40 = R$ 30, não os R$ 20 de
             antes) — a reserva cresce até a proposta ser reconferida ou liberada */
          const base = Math.max(agoraC, antes);
          const falta = Math.max(0, i.para_c - base);
          /* (Codex #1312) hoje vale o que a expansão expõe HOJE (gravado na reserva: o gasto de hoje já descontado), nunca
             mais que o pedaço que ainda falta virar orçamento; nos próximos dias, o pedaço inteiro. Base abaixo da origem =
             o desconto do gasto de hoje não vale mais: hoje conta inteiro */
          const hojeC = base < i.de_c ? falta : Math.min(falta, Number.isInteger(i.hoje_c) ? i.hoje_c : i.para_c - i.de_c);
          const mesC = hojeC + falta * (dias - 1);
          resDia += hojeC; resMes += mesC;
          resDiaAg[i.agente] = (resDiaAg[i.agente] || 0) + hojeC; resMesAg[i.agente] = (resMesAg[i.agente] || 0) + mesC;
        }
      } else {
        resDia += r.dia_c; resMes += r.mes_c;
        for (const [ag, v] of Object.entries(r.por_agente || {})) {
          resDiaAg[ag] = (resDiaAg[ag] || 0) + ((v && Number.isInteger(v.dia_c) && v.dia_c) || 0);
          resMesAg[ag] = (resMesAg[ag] || 0) + ((v && Number.isInteger(v.mes_c) && v.mes_c) || 0);
        }
      }
    }
    /* a anotação do que foi cumprido vai pro livro; se não gravar, a reserva continua inteira (o lado seguro) */
    if (cumpriu) { try { await _gravarLivro(x.dir, livro, chave); } catch (e) { /* não gravou: nesta conferência já vale; na próxima, anota de novo */ } }
    const resAg = (ag, k) => (k === 'mes_c' ? resMesAg[ag] : resDiaAg[ag]) || 0;
    const folgas = {
      empresa: { mes: _c(x.limites.empresa.mes) - _c(x.consumo.empresa.mes) - resMes, dia: _c(x.limites.empresa.dia) - _c(x.consumo.empresa.dia) - resDia },
      agentes: {},
    };
    for (const ag of agentes) {
      folgas.agentes[ag] = { mes: _c(x.limites.agentes[ag].mes) - _c(x.consumo.agentes[ag].mes) - resAg(ag, 'mes_c'), dia: _c(x.limites.agentes[ag].dia) - _c(x.consumo.agentes[ag].dia) - resAg(ag, 'dia_c') };
    }

    /* 1. o que só mantém tem que caber; senão, EXCESSO → contenção, nenhuma expansão.
       (Codex #1312) o gasto de HOJE já está no consumo do dia e do mês: de cada orçamento, hoje só conta o que AINDA pode
       gastar (orçamento − `gasto_hoje` da campanha; sem esse dado, conta o orçamento inteiro — o lado seguro); dos
       próximos dias, o orçamento inteiro. */
    const restoHoje = (p, c) => Math.max(0, c - (_ok(p.gasto_hoje) ? _c(p.gasto_hoje) : 0));
    const controle = propostas.filter((p) => p.agente === 'Controle');
    const controleDia = controle.reduce((t, p) => t + _c(p.ads_dia), 0);
    /* (Codex #1312) das campanhas de fora só se tem o total: descontar o gasto do total esconderia a pausada (gastou e
       parou) atrás da que ainda vai gastar — então hoje conta o orçamento inteiro delas, o lado seguro */
    const foraHoje = fora;
    const soma = (lista, f) => lista.reduce((t, p) => t + f(p), 0);
    const doAg = (ag) => doPiloto.filter((p) => p.agente === ag);
    const usoEmp = { hoje: soma(doPiloto, (p) => restoHoje(p, manter(p))) + soma(controle, (p) => restoHoje(p, _c(p.ads_dia))) + foraHoje,
      diario: soma(doPiloto, manter) + controleDia + fora };
    const usoAg = Object.fromEntries(agentes.map((ag) => {
      const f = foraDoAg(ag), fc = f ? _c(f.orcamento_dia) : 0, fh = fc;
      return [ag, { hoje: soma(doAg(ag), (p) => restoHoje(p, manter(p))) + fh, diario: soma(doAg(ag), manter) + fc }];
    }));
    const noMes = (u) => u.hoje + u.diario * (dias - 1);
    const mantidoDia = usoEmp.diario;
    const excesso = [];
    const ex = (onde, folga, usa) => { if (usa > folga) excesso.push({ onde, folga: _r(folga), exposicao: _r(usa), excesso: _r(usa - folga) }); };
    ex('empresa / mês', folgas.empresa.mes, noMes(usoEmp));
    ex('empresa / dia', folgas.empresa.dia, usoEmp.hoje);
    for (const ag of agentes) {
      ex('agente ' + ag + ' / mês', folgas.agentes[ag].mes, noMes(usoAg[ag]));
      ex('agente ' + ag + ' / dia', folgas.agentes[ag].dia, usoAg[ag].hoje);
    }
    const contas = { dias_restantes: dias, fora_do_piloto_dia: _r(fora), controle_dia: _r(controleDia), mantido_dia: _r(mantidoDia), reservas_abertas_mes: _r(resMes),
      folgas: { empresa: { mes: _r(folgas.empresa.mes), dia: _r(folgas.empresa.dia) }, agentes: Object.fromEntries(agentes.map((ag) => [ag, { mes: _r(folgas.agentes[ag].mes), dia: _r(folgas.agentes[ag].dia) }])) } };
    if (excesso.length) {
      barrar('contenção: o que já está configurado passa da folga (' + excesso.map((e) => e.onde + ' excede R$ ' + e.excesso).join('; ') + ')', 'GAIOLA_CONTENCAO');
      return { decisao: 'CONTER', motivo: 'o que já roda passa da folga — cortar é decisão do dono', excesso, propostas, contas, reserva: null };
    }

    /* 2. as expansões (maior retorno primeiro) enquanto couberem em TODAS as folgas; o real a mais ainda não foi gasto:
          conta inteiro hoje e em cada dia que falta */
    let expDia = 0, expMes = 0;
    const expMesAg = {};
    const expAg = Object.fromEntries(agentes.map((ag) => [ag, 0]));
    const itens = [];
    let barradas = 0, pedido = 0;
    const _cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    const naOrdem = doPiloto.filter((p) => expande(p) > 0).sort((a, b) => ((b.retorno == null ? -Infinity : b.retorno) - (a.retorno == null ? -Infinity : a.retorno)) ||
      _cmp(String(a.sku), String(b.sku)) || _cmp(String(a.anuncio), String(b.anuncio)));
    for (const p of naOrdem) {
      const quer = expande(p);
      if (quer <= 0) continue;
      pedido += quer;
      const ag = p.agente;
      /* (Codex #1312) o que a campanha já gastou hoje além do orçamento de hoje (k) não volta a contar: hoje o aumento só
         expõe o que passa de k; nos próximos dias, o aumento inteiro */
      const k = Math.max(0, (_ok(p.gasto_hoje) ? _c(p.gasto_hoje) : 0) - manter(p));
      const maxPor = (folgaDia, folgaMes, u) => {
        const D = Math.max(0, folgaDia - u.hoje), M = Math.max(0, folgaMes - noMes(u));
        const peloDia = k + D;
        const c1 = (M + k) / dias;
        const peloMes = c1 >= k ? Math.floor(c1) : (dias > 1 ? Math.floor(M / (dias - 1)) : Infinity);
        return Math.min(peloDia, peloMes);
      };
      const da = Math.max(0, Math.min(quer, maxPor(folgas.empresa.dia, folgas.empresa.mes, usoEmp), maxPor(folgas.agentes[ag].dia, folgas.agentes[ag].mes, usoAg[ag])));
      if (da < quer) {
        barradas++;
        p.ads_dia = _r(manter(p) + da);
        p.codigo = 'GAIOLA_FOLGA';
        p.motivo = 'a gaiola só comporta R$ ' + _r(da) + '/dia a mais (folga do dia e do mês, da empresa e do agente)';
        p.acao = da > 0 ? 'AUMENTAR' : 'SEM_EXPANSAO';
      }
      for (const u of [usoEmp, usoAg[ag]]) { u.hoje += Math.max(0, da - k); u.diario += da; }
      const hojeDa = Math.max(0, da - k);
      expDia += hojeDa; expAg[ag] += hojeDa; expMes += hojeDa + da * (dias - 1); expMesAg[ag] = (expMesAg[ag] || 0) + hojeDa + da * (dias - 1);
      if (da > 0) itens.push({ campanha: String(p.campanha), agente: ag, de_c: manter(p), para_c: manter(p) + da, hoje_c: hojeDa });
    }

    /* 3. a reserva do que a expansão expõe — gravada ANTES de soltar a trava */
    let reserva = null;
    /* (Codex #1312) a rodada NOMEADA que, revista, não expande mais: a reserva antiga dela sai do livro */
    /* (Codex #1312) "não expande mais" = nenhum item de expansão (o aumento coberto pelo gasto de hoje expõe R$ 0 hoje mas
       expõe nos próximos dias: tem item e tem reserva nova) */
    if (!itens.length && rodada && livro.reservas.some((r) => r && r.id === rodada && !r.liberada)) {
      try { await _gravarLivro(x.dir, { reservas: livro.reservas.filter((r) => r && r.id !== rodada && r.dia >= hoje) }, chave); } catch (e) {
        barrar('a reserva antiga da rodada não saiu do livro — nada expande', 'GAIOLA_NAO_SEI');
        return { decisao: 'ACEITA_SEM_EXPANSAO', motivo: 'a reserva antiga da rodada não saiu do livro (' + String((e && (e.code || e.message)) || e) + ')', propostas, contas, reserva: null };
      }
    }
    if (itens.length) {
      /* (Codex #1312) sem nome de rodada, o id é ÚNICO — senão duas conferências no mesmo instante trocariam uma reserva pela outra */
      reserva = { id: rodada || (chave + '-' + new Date(agora).toISOString() + '-' + crypto.randomUUID()), versao: crypto.randomUUID(), empresa: chave, dia: hoje, dia_c: expDia, mes_c: expMes, itens,
        por_agente: Object.fromEntries(agentes.filter((ag) => itens.some((i) => i.agente === ag)).map((ag) => [ag, { dia_c: expAg[ag], mes_c: expMesAg[ag] || 0 }])), liberada: false };
      /* a MESMA conferência repetida (a mesma rodada, o mesmo dia, os mesmos aumentos) devolve a reserva que já está no livro */
      const mesma = livro.reservas.find((r) => r && r.id === reserva.id && !r.liberada && r.dia === hoje && r.versao && _mesmosItens(r.itens, itens));
      if (mesma) reserva = mesma;
      const novo = { reservas: livro.reservas.filter((r) => r && r.id !== reserva.id && r.dia >= hoje).concat([reserva]) };
      if (!mesma) try { await _gravarLivro(x.dir, novo, chave); } catch (e) {
        barrar('a reserva não gravou (' + String((e && (e.code || e.message)) || e) + ') — sem reserva, nada expande', 'GAIOLA_NAO_SEI');
        return { decisao: 'ACEITA_SEM_EXPANSAO', motivo: 'a reserva não gravou', propostas, contas, reserva: null };
      }
    }
    return {
      /* itens = o que de fato sobe */
      decisao: !barradas ? 'ACEITA' : itens.length ? 'ACEITA_PARCIAL' : 'ACEITA_SEM_EXPANSAO',
      motivo: !barradas ? 'cabe nas folgas' : itens.length ? barradas + ' expansão(ões) cortada(s) pela folga: pediram R$ ' + _r(pedido) + '/dia a mais, a folga comporta R$ ' + _r(itens.reduce((t, i) => t + i.para_c - i.de_c, 0))
        : barradas + ' expansão(ões) barrada(s) pela folga',
      aumentos: { pedido: _r(pedido), autorizado: _r(itens.reduce((t, i) => t + i.para_c - i.de_c, 0)) },
      propostas, contas, reserva: reserva ? { id: reserva.id, versao: reserva.versao, dia: _r(reserva.dia_c), mes: _r(reserva.mes_c) } : null,
    };
  }
}

/** Libera uma reserva (a rodada foi descartada) — na mesma fila da empresa. Livro ilegível = lança.
 *  `versao`: a que `conferir` devolveu. Se a rodada foi revista depois, a versão de agora é outra e esta não solta nada (false).
 *  Reserva com versão e chamada sem ela = lança: soltar sem dizer qual poderia soltar a revisão de outra pessoa. */
function liberar(dir, id, empresa, versao) {
  const chave = chaveEmpresa(empresa);
  if (!chave) return Promise.reject(new Error('empresa fora do cadastro: ' + empresa));
  return _naFila(chave, async () => {
    const livro = await _lerLivro(dir, chave);
    if (!livro) throw new Error('livro de reservas ilegível');
    const r = livro.reservas.find((x) => x.id === _nomeDaRodada(id) && !x.liberada);
    if (!r) return false;
    if (r.versao && versao == null) throw new Error('diga a versão da reserva (a que a conferência devolveu)');
    if (r.versao && r.versao !== versao) return false;
    r.liberada = true;
    await _gravarLivro(dir, livro, chave);
    return true;
  });
}

module.exports = { conferir, liberar, arquivoLivro, diaSP, chaveEmpresa, CONSUMO_VALIDADE_MS };
