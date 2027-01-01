'use strict';
/* ═══ A VENDA QUE SAI DA CONTA NO DIA DA VENDA (01/01/2027, peça única: as três empresas, qualquer marketplace) ═══

   O dono, em 31/12: "Dashboard faz sair no dia então". A venda que foi devolvida ou cancelada sai do faturamento, do lucro, dos pedidos e das listas; o que ela custou de verdade
   entra nas despesas do marketplace. Nasceu dentro da peça da Shopee (#2676); com o TikTok entrando, o que mexe no histórico mora aqui, uma vez só. QUEM decide que a venda foi
   desfeita, e com que prova, é a peça de cada marketplace (lib/shopee-vendas-desfeitas, lib/tiktok-vendas-desfeitas).

   COMO A VENDA SAI. As linhas dela em `vendas_historico` ganham um rótulo no fim da empresa. Toda leitura do histórico filtra pela empresa, então a venda some de tudo de uma vez, e a
   linha continua no banco, inteira: pro DRE, e pra voltar atrás.
   · `~devolvida`: o comprador recebeu o dinheiro de volta. O DRE continua com ela (`comDevolvidas`): lá o desconto é no mês da NF de devolução;
   · `~indenizada`: foi perdida, cancelada ou devolvida, e o marketplace PAGOU a loja por ela. Também continua no DRE, pelo mesmo motivo: a nota segue valendo, e o dinheiro entrou;
   · `~cancelada`: a venda não aconteceu. Sai também do DRE.

     empresasDe(empresa) → a empresa e os rótulos dela · filtroDe(lista) → o filtro do banco (`empresa=`…) · comDevolvidas(empresa) → o filtro com o que o DRE ainda lê
     situacaoDaLinha(empresa, linha.empresa, canal) → 'Devolvida na Shopee' | 'Cancelado no TikTok' | … | null (a linha está na conta) · texto(tipo, canal) → o mesmo, pelo tipo
     criarConta({ empresa, canal, numero (regex do número do pedido na loja), supaReq }) → {
       vendasDe(de, ate) → [{ sn, dia, fora, valor, produto }] da mais velha pra mais nova, cada uma uma vez. `fora`: o rótulo da linha no banco, que é quem manda — não o arquivo de ninguém;
                           `valor` e `produto`: quanto dela saiu do faturamento, e o custo do produto
       linhasDas(sns) → Map(sn → { fora, valor, produto }) das que já saíram: o custo corrigido depois chega nelas (Codex #2682)
       aplicar({ vendas, rotulo(f) → rótulo | null, naConta(f) → a prova é de que ela vale?, texto(f), guardar(), marcas }) → { sairam, voltaram } } */
const DIA = /^\d{4}-\d{2}-\d{2}$/, LOTE = 50;
const ROTULO = { desfeita: '~devolvida', cancelada: '~cancelada', indenizada: '~indenizada' }, NO_DRE = [ROTULO.desfeita, ROTULO.indenizada];
const ONDE = { shopee: ['na Shopee', 'pela Shopee'], tiktok: ['no TikTok', 'pelo TikTok'] };
const cent = (v) => Math.round(v * 100) / 100 || 0, num = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v)), fatias = (l, n) => { const r = []; for (let i = 0; i < l.length; i += n) r.push(l.slice(i, i + n)); return r; };

const empresasDe = (empresa) => [String(empresa)].concat(Object.values(ROTULO).map((r) => empresa + r));
const filtroDe = (empresas) => (empresas.length > 1 ? 'in.(' + empresas.map(encodeURIComponent).join(',') + ')' : 'eq.' + encodeURIComponent(empresas[0]));
const comDevolvidas = (empresa) => filtroDe([String(empresa)].concat(NO_DRE.map((r) => empresa + r)));
const rotuloDe = (empresa, naLinha) => Object.values(ROTULO).find((r) => String(naLinha) === empresa + r) || null;
function texto(tipo, canal) {
  const o = ONDE[String(canal || '').toLowerCase()] || ['no marketplace', 'pelo marketplace'];
  return tipo === 'desfeita' ? 'Devolvida ' + o[0] : tipo === 'cancelada' ? 'Cancelado ' + o[0] : tipo === 'indenizada' ? 'Indenizada ' + o[1] : null;
}
const situacaoDaLinha = (empresa, naLinha, canal) => { const r = rotuloDe(empresa, naLinha); return r ? texto(Object.keys(ROTULO).find((t) => ROTULO[t] === r), canal) : null; };

function criarConta(o) {
  for (const n of ['empresa', 'canal', 'numero', 'supaReq']) if (!o || !o[n]) throw new Error('vendas-fora-da-conta: falta ' + n);
  const linhas = (empresas) => 'vendas_historico?empresa=' + filtroDe(empresas) + '&canal=eq.' + encodeURIComponent(o.canal), base = linhas(empresasDe(o.empresa)) + '&select=id,empresa,numero_loja,data_venda,valor_nota,custo&order=id.asc&limit=1000';
  async function supa(metodo, q, corpo) {
    const r = await o.supaReq(o.empresa, metodo, q, corpo || null); if (!r || !r.ok) { let c = null; try { c = JSON.parse((r && r.body) || 'null'); } catch (e) { c = null; } throw new Error((metodo === 'GET' ? 'não li o histórico (' : 'o histórico não aceitou a mudança (') + ((r && r.status) || 'sem resposta') + (c && c.code ? ' ' + String(c.code).slice(0, 20) : '') + ')'); }
    if (metodo === 'DELETE') return null; let l = null; try { l = JSON.parse(r.body || 'null'); } catch (e) { l = null; } if (!Array.isArray(l)) throw new Error('o histórico respondeu sem a lista'); return l;
  }
  /* a linha que já saiu da conta, somada na venda dela: o rótulo, o valor das notas e o custo do produto */
  const somarLinha = (m, sn, x) => { const f = rotuloDe(o.empresa, x.empresa), a = m.get(sn) || { valor: 0, produto: 0 }; if (f) m.set(sn, { fora: f, valor: cent(a.valor + (num(x.valor_nota) || 0)), produto: cent(a.produto + (num(x.custo) || 0)) }); };
  async function linhasDas(sns) {
    const m = new Map(), saiu = empresasDe(o.empresa).slice(1);
    for (const l of fatias(sns, LOTE)) for (const x of await supa('GET', linhas(saiu) + '&numero_loja=in.(' + l.join(',') + ')&select=empresa,numero_loja,valor_nota,custo&limit=1000')) somarLinha(m, String(x.numero_loja || '').trim(), x);
    return m;
  }
  async function vendasDe(de, ate) {
    const m = new Map(), naLinha = new Map();
    for (let pg = 0; ; pg++) {
      if (pg >= 100) throw new Error('mais de 100 mil linhas no período');
      const l = await supa('GET', base + '&data_venda=gte.' + de + '&data_venda=lte.' + ate + '&offset=' + pg * 1000);
      for (const x of l) { const sn = String(x.numero_loja || '').trim(), dia = String(x.data_venda || '').slice(0, 10); if (!o.numero.test(sn) || !DIA.test(dia)) continue; somarLinha(naLinha, sn, x); if (!(m.has(sn) && m.get(sn) <= dia)) m.set(sn, dia); }
      if (l.length < 1000) break;
    }
    return [...m].map(([sn, dia]) => (Object.assign({ sn, dia, fora: null }, naLinha.get(sn)))).sort((a, b) => a.dia.localeCompare(b.dia) || a.sn.localeCompare(b.sn));
  }
  /* as linhas de `sns` que estão em `de` passam pra `para` → Map(sn → { valor, produto }: o valor das notas dela e o custo do produto). A cópia que já estiver lá sai primeiro, e só a das vendas que TÊM linha em `de`: apagar sem ter a outra perderia a venda */
  async function mudar(sns, de, para) {
    const lista = (l) => '&numero_loja=in.(' + l.join(',') + ')', tem = [...new Set((await supa('GET', linhas([de]) + lista(sns) + '&select=numero_loja&limit=1000')).map((x) => String(x.numero_loja)))].filter((s) => sns.includes(s));
    const foi = new Map(); if (!tem.length) return foi;
    await supa('DELETE', linhas([para]) + lista(tem));
    const mudou = await supa('PATCH', linhas([de]) + lista(tem), { empresa: para }); if (!mudou.length) throw new Error('o histórico não mudou nenhuma linha');
    for (const x of mudou) { const k = String(x.numero_loja), a = foi.get(k) || { valor: 0, produto: 0 }; foi.set(k, { valor: cent(a.valor + (num(x.valor_nota) || 0)), produto: cent(a.produto + (num(x.custo) || 0)) }); }
    return foi;
  }
  /* o que foi desfeito sai do histórico da empresa, e o que voltou a valer volta. `p.vendas` é a lista guardada da peça (número → ficha); aqui se escreve nela: `fora`, `marcada`, `saiu`, `produto` */
  async function aplicar(p) {
    const r = { sairam: 0, voltaram: 0 }, { vendas, rotulo, guardar, marcas } = p;
    try {
      const todas = Object.entries(vendas), onde = (f) => f.fora || f.marcada;
      /* só volta quem o marketplace mostrou de outro jeito: a que ele não respondeu desta vez fica onde está */
      const volta = (f) => !!onde(f) && (!!f.voltou || (rotulo(f) !== onde(f) && (!!rotulo(f) || !!p.naConta(f))));
      /* voltou a valer (ou virou parcial): primeiro as linhas, depois a marca — se cair no meio, a próxima rodada termina */
      for (const rot of Object.values(ROTULO)) for (const sns of fatias(todas.filter(([, f]) => onde(f) === rot && volta(f)).map(([sn]) => sn), LOTE)) {
        await mudar(sns, o.empresa + rot, o.empresa); marcas.desmarcar(sns); r.voltaram += sns.length;
        for (const sn of sns) { if (vendas[sn].voltou) delete vendas[sn]; else for (const k of ['fora', 'marcada', 'saiu', 'produto']) delete vendas[sn][k]; } guardar();
      }
      /* saiu: primeiro a marca, pra um backfill no meio não trazer de volta; e antes dela fica escrito que a marca foi posta, pra poder ser tirada se a saída não terminar. Todas,
         toda rodada: a linha que reapareceu sai de novo */
      for (const rot of Object.values(ROTULO)) for (const sns of fatias(todas.filter(([, f]) => rotulo(f) === rot).map(([sn]) => sn), LOTE)) {
        const semSair = sns.filter((sn) => !onde(vendas[sn])); if (semSair.length) { for (const sn of semSair) vendas[sn].marcada = rot; guardar(); }
        marcas.marcar(sns, situacaoDaLinha(o.empresa, o.empresa + rot, o.canal)); const foi = await mudar(sns, o.empresa, o.empresa + rot), novas = sns.filter((sn) => vendas[sn].fora !== rot || foi.has(sn)); r.sairam += novas.length;
        if (novas.length) { for (const sn of novas) { vendas[sn].fora = rot; delete vendas[sn].marcada; if (foi.has(sn)) { vendas[sn].saiu = foi.get(sn).valor; vendas[sn].produto = foi.get(sn).produto; } } guardar(); }
      }
      return r;
    } finally { if (r.sairam || r.voltaram) marcas.limparCache(); }   /* mesmo parando no meio: o que já mudou muda o número na tela */
  }
  return { vendasDe, linhasDas, aplicar };
}

module.exports = { criarConta, empresasDe, filtroDe, comDevolvidas, situacaoDaLinha, texto, ROTULO };
