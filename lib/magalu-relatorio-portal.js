'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O RELATÓRIO DE VENDAS DO PORTAL DO MAGALU → O COFRE (25/12/2026 — item 9 da fila de docs/MAGALU-COBRANCAS.md)

   O dono: "se eu subir aqui os arquivos da AMB, esses arquivos vc vai ler e se perder, ou já vai conseguir armazenar pra ficar no nosso banco de
   dados? pq tem q armazenar, e sempre ser consultado por qqer conversa qdo precisar, motor do dashboard, etc, agentes vendedores".

   O zip do portal (Gestão de pedidos → Relatório vendas) traz dois CSV: o dos PEDIDOS (valores, uma linha por item) e o dos PACOTES (a situação). O dono sobe no
   Financeiro (lib/financas-arquivo guarda o arquivo) e daqui saem os VALORES de cada pedido pro cofre (lib/magalu-financeiro-cofre), que é o que o
   histórico, o DRE e os agentes leem. Do comprador (nome, documento, endereço) nada é lido: só as colunas escritas aqui embaixo.

   · No CSV dos pedidos, o total, os serviços, a tarifa, a coparticipação e o líquido vêm REPETIDOS em cada item do mesmo pedido (não se somam); os descontos são por
     item (somam).
   · A PROVA, pedido a pedido: itens − serviços − tarifa − descontos da loja − descontos do Magalu = líquido do relatório (ao centavo nos 407 pedidos não
     cancelados da Girassol de 2026). O que não fecha não entra, e é contado. O cancelado não tem prova: entra só pra dizer que foi cancelado.
   · O desconto pago pelo MAGALU também sai do líquido do relatório: se ele volta pra loja por outro caminho, só o extrato diz. Os dois ficam guardados, separados, e
     nenhuma margem muda por eles aqui.
   · O relatório não diz de que loja é. Pedido que já está no cofre de OUTRA empresa: o arquivo é recusado inteiro.

     tipoDe(texto) → 'pedidos' | 'pacotes' | null          (pelos títulos das colunas)
     mesesDe(texto) → ['2026-10']                          (só pela data da compra; o relatório de um mês pode trazer a 1ª venda do seguinte)
     pedidosDe(textosDePedidos, textosDePacotes) → { pedidos: [registro do cofre + codigo], nao_fecham: [{ codigo, dia, falta, valores, linhas }] }     lança quando o arquivo não é o esperado
     carregar({ empresa, outras, docs, conteudo(id), cofre }) → { ok, mudou, estado, vendas?: { novas, mudaram } } | { ok:false, erro }
          estado: { pedidos, cancelados, nao_fecham, quais (TODOS, quem lê é que corta — Codex #1919: codigo, dia, quanto falta pra fechar, os valores e as PISTAS de cada linha), de, ate, arquivos: [id], recusados: [{ id, erro }], sem_pacotes }   (null = nunca houve relatório)
     estado(cofre, empresa) → o último estado, ou null
   ───────────────────────────────────────────────────────────────────────────── */
const COLETA = 'relatorios_do_financeiro', VERSAO = 5;   /* a VERSAO sobe quando a leitura muda: os arquivos guardados são lidos de novo */
const liso = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const C = Object.freeze({
  codigo: 'Número do pedido', data: 'Data do Pedido', data_pacote: 'Data do Pacote', evento: 'Último Evento', venda: 'Valor total dos itens do pedido', liquido: 'Valor líquido estimado a receber',
  copart: 'Coparticipação de Fretes estimada', situacao: 'Situação da Coparticipação de Frete',
  servicos: ['Serviços do marketplace (1+2+3+4) (Forma de pagamento 1)', 'Serviços do marketplace (1+2+3+4) (Forma de pagamento 2)'],
  tarifa: ['Tarifa fixa (Forma de pagamento 1)', 'Tarifa fixa (Forma de pagamento 2)'],
  da_loja: ['Pago pelo Parceiro (Coparticipação de Desconto à Vista)', 'Pago pelo Parceiro (Coparticipação de Preço Promocional)', 'Pago pelo Parceiro (Valor subsídio Cupom)'],
  do_magalu: ['Pago pelo Magalu (Coparticipação de Desconto à Vista)', 'Pago pelo Magalu (Coparticipação de Preço Promocional)', 'Pago pelo Magalu (Valor subsídio Cupom)'],
  pago: 'Valor bruto do pedido', pct: 'Serviços do marketplace (%) (Forma de pagamento 1)',   /* a prova do que não fecha: colunas que o arquivo pode não ter — vêm das PISTAS */
  numero_do_pacote: 'Número do pacote', pacote: 'Status pacote no momento que o relatório foi solicitado' });
/* o que se guarda do pedido que NÃO fecha, pra achar a cobrança que falta (só dinheiro e situação; a coluna que o arquivo não tem fica de fora) */
const PISTAS = ['Valor bruto do pedido', 'Quantidade de pacotes', 'Quantidade de itens', 'Valor Total do Item', 'Último Evento', 'Tipo de lançamento da coparticipação de frete', 'Valor total (Forma de Pagamento 1)', 'Valor total (Forma de Pagamento 2)',
  '% Taxa de antecipação (Forma de pagamento 1)', '% Taxa de antecipação (Forma de pagamento 2)', 'Serviços do marketplace (%) (Forma de pagamento 1)', 'Serviços do marketplace (%) (Forma de pagamento 2)', 'Modalidade (Forma de pagamento 1)', 'Modalidade (Forma de pagamento 2)'];
const DO_PEDIDO = [C.codigo, C.data, C.evento, C.venda, C.liquido, C.copart, C.situacao].concat(C.servicos, C.tarifa, C.da_loja, C.do_magalu).map(liso), DO_PACOTE = [C.codigo, C.numero_do_pacote, C.pacote, C.data_pacote].map(liso);

/* o CSV: aspas com vírgula, quebra de linha e aspas dobradas dentro. `max`: para depois de tantas linhas */
function linhasDoCsv(texto, max) {
  const t = String(texto).replace(/^\uFEFF/, ''), fim = t.search(/[\r\n]/), cab = fim < 0 ? t : t.slice(0, fim), sep = cab.split(';').length > cab.split(',').length ? ';' : ',';
  const linhas = []; let l = [], c = '', dentro = false;
  for (let i = 0; i < t.length; i++) { const x = t[i];
    if (dentro) { if (x !== '"') c += x; else if (t[i + 1] === '"') { c += '"'; i++; } else dentro = false; }
    else if (x === '"' && c === '') dentro = true;
    else if (x === sep) { l.push(c); c = ''; }
    else if (x === '\n' || x === '\r') { if (x === '\r' && t[i + 1] === '\n') i++; l.push(c); c = ''; if (l.length > 1 || l[0] !== '') linhas.push(l); l = []; if (max && linhas.length >= max) return linhas; }
    else c += x;
  }
  if (dentro) throw new Error('o arquivo está cortado no meio');
  if (c !== '' || l.length) { l.push(c); linhas.push(l); }
  return linhas;
}
function tipoDe(texto) {
  let cab; try { cab = new Set((linhasDoCsv(String(texto).slice(0, 20000), 1)[0] || []).map(liso)); } catch (e) { return null; }
  return DO_PEDIDO.every((k) => cab.has(k)) ? 'pedidos' : DO_PACOTE.every((k) => cab.has(k)) ? 'pacotes' : null;
}
/* → [{ coluna lisa: valor }]: só as colunas pedidas (as do comprador nem são copiadas) */
function tabela(texto, colunas) {
  const [cab, ...corpo] = linhasDoCsv(texto), onde = colunas.map((k) => [k, cab.map(liso).indexOf(k)]);
  return corpo.map((l, i) => { if (l.length !== cab.length) throw new Error('a linha ' + (i + 2) + ' tem ' + l.length + ' colunas, e o título tem ' + cab.length); return Object.fromEntries(onde.map(([k, j]) => [k, l[j].trim()])); });
}
/* "R$ -1030.06" e "R$ 1.234,56" → centavos. `vazio`: o que vale "Não se aplica" (sem ele, é erro: valor que não se entende não vira zero) */
function centavos(v, vazio) {
  const s = String(v).replace(/R\$/i, '').replace(/\s/g, '');
  if (vazio !== undefined && (s === '' || /^naoseaplica$/.test(liso(s)))) return vazio;
  const n = /^-?\d{1,3}(\.\d{3})*,\d{1,2}$|^-?\d+,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : /^-?\d+(\.\d{1,2})?$/.test(s) ? s : null;
  if (n === null) throw new Error('um valor que não entendi numa coluna de dinheiro');
  return Math.round(Number(n) * 100);
}
const codigoDe = (v) => { const m = /^(?:LU-)?(\d{6,25})$/i.exec(v); if (!m) throw new Error('um número de pedido que não entendi'); return m[1]; };
function diaDe(v) { const m = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s|$)/.exec(v) || null, d = m && m[3] + '-' + m[2] + '-' + m[1]; if (!d || Number.isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d) throw new Error('uma data que não entendi'); return d; }
const CANCELOU = /cancelad|estorn/;

/* todos os pedidos que o arquivo cita, feche a conta ou não: é por eles que se sabe se é de outra loja (Codex #1900) */
const codigosDe = (texto) => [...new Set(tabela(texto, [liso(C.codigo)]).map((x) => codigoDe(x[liso(C.codigo)])))];
function mesesDe(texto) {
  const col = liso(tipoDe(texto) === 'pacotes' ? C.data_pacote : C.data), dias = tabela(texto, [col]).map((x) => diaDe(x[col])), por = {}; for (const d of dias) (por[d.slice(0, 7)] = por[d.slice(0, 7)] || new Set()).add(d);
  const m = Object.keys(por).sort();
  /* o relatório de outubro trouxe uma venda de 01/11 (o corte do portal não é o de Brasília): só o dia 1º não faz o arquivo ser também do mês seguinte */
  if (m.length > 1) { const u = m[m.length - 1]; if (por[u].size === 1 && por[u].has(u + '-01')) m.pop(); }
  return m;
}

/* só as colunas de PISTAS que este arquivo tem */
const pistasDe = (texto) => { const cab = new Set(linhasDoCsv(texto, 1)[0].map(liso)); return tabela(texto, PISTAS.map(liso).filter((k) => cab.has(k))); };
const pctDe = (v) => { const m = /^(\d{1,2}(?:[.,]\d+)?)%$/.exec(String(v == null ? '' : v).replace(/\s/g, '')); return m ? Number(m[1].replace(',', '.')) / 100 : null; };
/* A DIFERENÇA QUE TEM EXPLICAÇÃO (25/12/2026, os 98 da AMBTotal que não fechavam, conferidos um a um). Duas coisas o relatório faz:
     · f < 0: o preço dos itens já vem COM a promoção e ela aparece de novo dentro dos descontos → `promocao` = −f, e o cheio é venda + promocao;
     · f > 0: um desconto que saiu do líquido e não está em coluna nenhuma → quem pagou foi a loja, e entra em `desconto_loja`.
   Nenhuma é aceita só porque fecha a conta (seria o mesmo número dito duas vezes): tem que bater com OUTRA coluna. A comissão do Magalu é o % do contrato sobre
   o preço cheio menos o que a LOJA deu (186 de 192 pedidos da AMBTotal), então ela prova as duas. A promoção também se prova pelo que o comprador pagou.
   Tudo em centavos → { promocao, da_loja } | null (sem prova: o pedido fica de fora) */
const FOLGA = 5;   /* a comissão é a soma de três partes arredondadas */
function explicar({ f, venda, servicos, loja, magalu, pct, pago }) {
  const cheio = venda + Math.max(0, -f), daLoja = loja + Math.max(0, f);
  const pelaComissao = pct > 0 && Math.abs(f) * pct > 2 * FOLGA && Math.abs(-servicos - pct * (cheio - daLoja)) <= FOLGA;
  if (f < 0) return -f > loja + magalu ? null : pelaComissao || (pago !== null && Math.abs(cheio - loja - magalu - pago) <= 1) ? { promocao: -f, da_loja: 0 } : null;
  return pelaComissao ? { promocao: 0, da_loja: f } : null;
}
function pedidosDe(textosDePedidos, textosDePacotes) {
  const pacotes = new Map(), por = new Map(), nao_fecham = new Map(), k = Object.fromEntries(Object.entries(C).map(([a, b]) => [a, Array.isArray(b) ? b.map(liso) : liso(b)]));
  for (const t of textosDePacotes || []) for (const x of tabela(t, DO_PACOTE)) {
    /* o mesmo pacote em dois relatórios conta uma vez, e o que um deles já viu cancelado não volta atrás (Codex #1900) */
    const c = codigoDe(x[k.codigo]), n = x[k.numero_do_pacote], ps = pacotes.get(c) || new Map(); ps.set(n, ps.get(n) === true || CANCELOU.test(liso(x[k.pacote]))); pacotes.set(c, ps);
  }
  for (const t of textosDePedidos) {
    const doArquivo = new Map(), pistas = pistasDe(t), pista = new Map(); for (const [i, x] of tabela(t, DO_PEDIDO).entries()) { pista.set(x, pistas[i]); const c = codigoDe(x[k.codigo]); if (!doArquivo.has(c)) doArquivo.set(c, []); doArquivo.get(c).push(x); }
    for (const [codigo, ls] of doArquivo) {
      const a = ls[0], soma = (cs) => cs.reduce((s, c) => s + centavos(a[c], 0), 0), porItem = (cs) => ls.reduce((s, l) => s + cs.reduce((z, c) => z + Math.abs(centavos(l[c], 0)), 0), 0);
      if (ls.some((l) => [k.venda, k.liquido, k.copart, k.situacao, k.evento].concat(k.servicos, k.tarifa).some((c) => l[c] !== a[c]))) throw new Error('um pedido com valores diferentes de uma linha pra outra');
      const venda = centavos(a[k.venda]), liquido = centavos(a[k.liquido], null), servicos = soma(k.servicos), tarifa = soma(k.tarifa), copart = centavos(a[k.copart], null), loja = porItem(k.da_loja), magalu = porItem(k.do_magalu), ps = pacotes.has(codigo) ? [...pacotes.get(codigo).values()] : null;
      const cancelado = CANCELOU.test(liso(a[k.evento])) || (ps && ps.every(Boolean)) ? true : ps && !ps.some(Boolean) ? false : null;   /* sem o arquivo dos pacotes, ou só parte cancelada: não se sabe */
      const dia = diaDe(a[k.data]), reg = { codigo, fonte: 'relatorio', dia, cancelado, venda: venda / 100, servicos: Math.abs(servicos) / 100, tarifa_fixa: Math.abs(tarifa) / 100, desconto_loja: loja / 100, desconto_magalu: magalu / 100, promocao: 0, /* o relatório sempre diz: o mais novo sem promoção tira a do anterior (Codex #1941) */ repasse: liquido === null ? null : liquido / 100,
        coparticipacao: copart === null ? null : Math.abs(copart) / 100, liquidado: liso(a[k.situacao]) === 'consolidado' && copart !== null };
      /* o repasse, o serviço e o frete são o que a loja PAGA: vêm negativos. Outro sinal é uma cobrança que não conheço */
      const falta = liquido === null ? null : venda + servicos + tarifa - loja - magalu - liquido; let fecha = servicos <= 0 && tarifa <= 0 && (copart === null || copart <= 0) && falta !== null && Math.abs(falta) <= 1;
      if (!fecha && falta !== null && servicos <= 0 && tarifa <= 0 && (copart === null || copart <= 0)) {
        const so1 = [k.servicos[1], k.tarifa[1]].every((c) => !centavos(a[c], 0)), outras = pista.get(a), pct = so1 ? pctDe(outras[k.pct]) : null, x = explicar({ f: falta, venda, servicos, loja, magalu, pct, pago: outras[k.pago] === undefined ? null : centavos(outras[k.pago], null) });
        if (x) { fecha = true; reg.promocao = x.promocao / 100; reg.desconto_loja = (loja + x.da_loja) / 100; }
      }
      if (cancelado !== true && !fecha) { nao_fecham.set(codigo, { codigo, dia, falta: falta === null ? null : falta / 100, valores: { venda: reg.venda, servicos: servicos / 100, tarifa_fixa: tarifa / 100, desconto_loja: reg.desconto_loja, desconto_magalu: reg.desconto_magalu, coparticipacao: copart === null ? null : copart / 100, liquido: reg.repasse }, linhas: ls.slice(0, 10).map((l) => pista.get(l)) }); continue; }
      const ja = por.get(codigo), fica = !ja || !ja.liquidado || reg.liquidado ? reg : ja; if (cancelado === true || (ja && ja.cancelado === true)) fica.cancelado = true; por.set(codigo, fica);   /* o mesmo pedido em dois arquivos: o mais novo, sem trocar o fechado pela prévia */
    }
  }
  const pedidos = [...por.values()]; return { pedidos, nao_fecham: [...nao_fecham.values()].filter((x) => !por.has(x.codigo)) };
}

const estado = (cofre, empresa) => { const c = cofre.coletaDe(empresa, COLETA); return c && c.estado ? c.estado : null; };
function carregar({ empresa, outras, docs, conteudo, cofre }) {
  try {
    /* (27/12) o arquivo que parece ser de outra empresa, e o que foi MANDADO pra certa, não contam aqui, e os pedidos que eles já tinham posto saem junto: sem isso a venda
       da outra seguia contada aqui (Codex #2141), e a certa recusava o próprio relatório ("tem pedido que já é de outra empresa"). Disse que é daqui: ele é lido de novo */
    const csv = (docs || []).filter((d) => d.ext === 'csv'), foram = csv.filter((d) => d.outra || (d.tirado && d.tirado.foi_pra)), vivos = csv.filter((d) => !d.tirado && !d.outra), shas = (l) => l.map((d) => d.sha).sort().join(',');
    const chave = VERSAO + ':' + shas(vivos) + (foram.length ? '|' + shas(foram) : ''), antes = cofre.coletaDe(empresa, COLETA);
    /* o recusado por ter pedido de outra é tentado de novo quando a outra solta os pedidos */
    const soltou = antes && antes.estado && (antes.estado.recusados || []).some((x) => { const d = x.de_outra && vivos.find((v) => v.id === x.id), r = d && conteudo(d.id); return r && r.ok && !codigosDe(r.buf.toString('utf8')).some((c) => cofre.ler(x.de_outra, c)); });
    if (!soltou && (antes ? antes.chave === chave : !vivos.length && !foram.length)) return { ok: true, mudou: false, estado: antes ? antes.estado : null };
    const lidos = { pedidos: [], pacotes: [] }, recusados = [];
    for (const d of vivos.slice().sort((a, b) => +a.id.slice(1) - +b.id.slice(1))) {
      const r = conteudo(d.id); if (!r.ok) return { ok: false, erro: d.nome + ': ' + r.erro };   /* (disco: tenta de novo na próxima, sem marcar como lido) */
      const texto = r.buf.toString('utf8'), tipo = tipoDe(texto); if (!tipo) continue;
      try { if (tipo === 'pedidos') pedidosDe([texto], []); else pedidosDe([], [texto]); const cs = codigosDe(texto), de = (outras || []).find((o) => cs.some((c) => cofre.ler(o, c))); if (de) throw Object.assign(new Error('tem pedido que já é de outra empresa (' + de + ')'), { de_outra: de }); lidos[tipo].push({ id: d.id, texto }); }
      catch (e) { recusados.push(Object.assign({ id: d.id, erro: String(e.message).slice(0, 160) }, e.de_outra ? { de_outra: e.de_outra } : {})); }
    }
    if (foram.length) {
      /* seguram o pedido aqui todos os outros relatórios guardados: também o que a pessoa só TIROU da lista (tirar não apaga venda — Codex #2141). Só não segura o recusado por ser de outra */
      const de = (l) => { const s = new Set(); for (const d of l) { const r = conteudo(d.id); if (!r.ok) throw new Error(d.nome + ': ' + r.erro); const texto = r.buf.toString('utf8'); if (!tipoDe(texto)) continue; try { for (const c of codigosDe(texto)) s.add(c); } catch (e) { /* não se entende: não cita pedido nenhum */ } } return s; };
      const alheio = new Set(recusados.filter((x) => x.de_outra).map((x) => x.id)), ficam = de(csv.filter((d) => !foram.includes(d) && !alheio.has(d.id))), saem = new Set([...de(foram)].filter((c) => !ficam.has(c)));
      cofre.soltar(empresa, [...saem]);
    }
    const t = pedidosDe(lidos.pedidos.map((x) => x.texto), lidos.pacotes.map((x) => x.texto)), dias = t.pedidos.map((p) => p.dia).sort();
    const e = lidos.pedidos.length || lidos.pacotes.length || recusados.length ? { pedidos: t.pedidos.length, cancelados: t.pedidos.filter((p) => p.cancelado === true).length, nao_fecham: t.nao_fecham.length, quais: t.nao_fecham, sem_pacotes: t.pedidos.filter((p) => p.cancelado === null).length,
      de: dias[0] || null, ate: dias[dias.length - 1] || null, arquivos: lidos.pedidos.concat(lidos.pacotes).map((x) => x.id), recusados } : null;
    const c = cofre.guardarVarios(empresa, t.pedidos, { nome: COLETA, chave, estado: e, ok: true });
    return { ok: true, mudou: true, estado: e, vendas: { novas: c.novo, mudaram: c.atualizado } };
  } catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 200) }; }
}
module.exports = { COLETA, explicar, tipoDe, codigosDe, mesesDe, pedidosDe, carregar, estado };
