'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/financas-conferente.js — O QUE FALTA NO MÊS, PELAS VENDAS (30/12/2026 — F7a de docs/NORTE-FINANCAS.md)

   O dono: "CTe o mlivre disponibiliza, ja dos outros marktplaces preciso checar onde pega" … "Seria legal tentar criar uma inteligência, de analisar mes a mes e passar
   a falar se algo falta ou nao" … "criar um sistema anti falha, anti documento faltante". O quadro do Financeiro só sabe que um mês falta DEPOIS do 1º arquivo daquela
   linha: quem nunca subiu a nota das tarifas do Mercado Livre não via falta nenhuma. Aqui quem pede o documento é a VENDA: o canal vendeu no mês, então o que ele emite
   naquele mês tem que estar guardado.

   · SÓ O QUE SE SABE QUE EXISTE: cada documento de `DOCUMENTOS` tem a fonte de onde se leu que o canal o emite, e o caminho no painel dele. Canal fora da lista não é
     cobrado (cobrar errado ensina a ignorar o aviso).
   · NÃO SEI NÃO É "NÃO FALTA": o mês cujas vendas não vieram inteiras sai com `nao_sei`, sem item. O CT-e cujas notas do mês não se leram sai 'nao_sei' (Codex #2543).
   · O CT-e LIDO NÃO DIZ DE QUEM É (Codex #2543): lib/dre-notas soma todo CT-e em que a empresa é a tomadora, de qualquer transportadora. Havendo algum, o item sai 'ver'
     (não é falta, e não é "tem") — até se saber que o mês veio do próprio Mercado Livre.
   · O CT-e QUE O SISTEMA BUSCOU NO MERCADO LIVRE É DELE (01/01/2027): desde o F7c os CT-e vêm sozinhos de lá, e a tela seguia dizendo, em 11 meses, "o sistema ainda
     não sabe dizer se são do Mercado Livre". `fretes_ml[mes]` (lib/dre-notas-ml › cteDoMes) diz se o mês foi pedido INTEIRO ao ML, sem dia faltando: `veio` →
     'buscado' (o que o ML tinha daquele mês está aqui: não há o que baixar do painel dele). NÃO é 'tem': o CT-e lido pode ser de outra transportadora e o ML não ter
     nenhum no mês (Codex #2705) — 'buscado' não diz de quem são os CT-e guardados, diz que nada do ML falta. `dias` > 0 (em algum dia ele mandou só uma parte) →
     'ver', com `dias` no item pra tela dizer o que fazer. Sem essa resposta (empresa sem ML, ou que não puxa sozinha), como antes: 'ver' com CT-e lido, 'falta' sem.
   · "TEM" É "HÁ PELO MENOS UMA" (Codex #2543): o canal pode emitir várias notas no mês (o Magalu, uma por serviço, e os serviços mudam de mês pra mês). Quantas deveriam ser não se sabe
     daqui, então a tela não diz "não falta nada": diz que todo canal que vendeu tem nota no mês. Conferir o valor da nota contra o que o canal cobrou é o F7e.
   · O mês de agora não é cobrado, nem o que acabou há menos de `PRAZO_DIAS` (as notas do mês saem no começo do seguinte): sai `cedo`.
   · `peso`: no Lucro Presumido o documento é o que dá o crédito ('credito'); no Simples é comprovante ('comprovante'); sem regime configurado, null.
   Nenhum valor em dinheiro passa por aqui: só quantos pedidos o canal teve e se o papel está guardado.

     conferir({ ano, hoje: 'AAAA-MM-DD', vendas: { 'AAAA-MM': { canal: pedidos } | null }, docs (lib/financas-arquivo › lista), fretes: { 'AAAA-MM': quantos CT-e lidos | null }, fretes_ml?: { 'AAAA-MM': { veio, dias } | null }, regimeDe(mes) → 'simples' | 'presumido' | null })
       → { ano, meses: [{ mes, nao_sei, cedo, itens: [{ id, nome, canal, pedidos, situacao: 'tem' | 'buscado' (só o CT-e) | 'falta' | 'ver' | 'nao_sei', quantos | null, onde, peso, dias? (só no CT-e 'ver' por dia que veio pela metade) }] }], faltam, nao_sei: [mes], sem_conferir: [mes] }
         faltam: só 'falta', fora dos meses `cedo` · sem_conferir: os meses com algum item 'nao_sei'
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const PRAZO_DIAS = 10;
/* (Codex #2543) quem dá baixa na NOTA é a nota ('nfs' ou 'nf'): a fatura e o relatório são outro papel, e guardá-los não prova que a nota está aqui */
/* o que cada canal emite contra a loja. `guarda`: onde o sistema procura — no arquivo do Financeiro (origem e tipos) ou nos CT-e lidos em DRE › Notas ('fretes') */
const DOCUMENTOS = Object.freeze([
  { id: 'ml-tarifas', canal: 'ml', nome: 'Mercado Livre: nota das tarifas', guarda: { origem: 'mercado-livre', tipos: ['nfs', 'nf'] }, onde: 'Mercado Livre › Faturamento › Faturas e relatórios das suas tarifas',
    fonte: 'developers.mercadolivre.com.br/pt_br/relatorios-de-faturamento (lido em 30/12/2026)' },
  { id: 'ml-cte', canal: 'ml', nome: 'Mercado Livre: CT-e dos envios', guarda: 'fretes', onde: 'Mercado Livre › Vendas › Baixar documentos fiscais › Outros documentos fiscais › CT-e (suba o zip em DRE › Notas)',
    fonte: 'developers.mercadolivre.com.br/pt_br/obtendo-nota-fiscal, "Tipos de Notas Fiscais: CTE" (lido em 30/12/2026)' },
  { id: 'shopee-taxas', canal: 'shopee', nome: 'Shopee: notas das taxas e do frete', guarda: { origem: 'shopee', tipos: ['nfs', 'nf'] }, onde: 'Shopee › Central do Vendedor › Minha Renda › Meus Documentos Fiscais',
    fonte: 'seller.br.shopee.cn/edu/article/19426 (lido em 30/12/2026)' },
  { id: 'tiktok-tarifas', canal: 'tiktok', nome: 'TikTok Shop: nota das tarifas', guarda: { origem: 'tiktok', tipos: ['nfs', 'nf'] }, onde: 'TikTok Shop › Central do Vendedor › Financeiro › Faturas',
    fonte: 'seller-br.tiktok.com/university/essay?knowledge_id=1487157475673872 (lido em 30/12/2026)' },
  { id: 'magalu-notas', canal: 'magalu', nome: 'Magalu: notas de serviço', guarda: { origem: 'magalu', tipos: ['nfs'] }, onde: 'portal do Magalu › Financeiro › Notas fiscais de serviço',
    fonte: 'docs/NORTE-FINANCAS.md, "As notas de serviço do Magalu" (26/12/2026)' },
]);
const ehMes = (m) => typeof m === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const cobre = (x, m) => typeof x.de === 'string' && x.de <= m && m <= x.ate;
const seguinte = (m) => (m.slice(5) === '12' ? (+m.slice(0, 4) + 1) + '-01' : m.slice(0, 5) + String(+m.slice(5) + 1).padStart(2, '0'));
const inteiro = (n) => (Number.isInteger(n) && n >= 0 ? n : null);

function conferir(o) {
  if (!o || !/^20\d\d$/.test(String(o.ano)) || !/^20\d\d-\d\d-\d\d$/.test(String(o.hoje))) throw new Error('financas-conferente: falta o ano ou o dia de hoje');
  const vivos = (Array.isArray(o.docs) ? o.docs : []).filter((x) => x && !x.tirado && !x.outra), meses = [], nao_sei = [], sem_conferir = []; let faltam = 0;
  for (let i = 1; i <= 12; i++) {
    const mes = o.ano + '-' + String(i).padStart(2, '0'), s = seguinte(mes);
    if (s > o.hoje.slice(0, 7)) break;                                   /* o mês de agora, e os que ainda não chegaram */
    const cedo = s === o.hoje.slice(0, 7) && +o.hoje.slice(8) <= PRAZO_DIAS, v = o.vendas ? o.vendas[mes] : null;
    if (!v || typeof v !== 'object') { meses.push({ mes, nao_sei: true, cedo, itens: [] }); nao_sei.push(mes); continue; }
    const r = o.regimeDe ? o.regimeDe(mes) : null, peso = r === 'presumido' ? 'credito' : r === 'simples' ? 'comprovante' : null, itens = [];
    for (const d of DOCUMENTOS) {
      const pedidos = inteiro(v[d.canal]); if (!pedidos) continue;
      let quantos, situacao, dias = 0;
      if (d.guarda === 'fretes') {
        quantos = o.fretes ? inteiro(o.fretes[mes]) : null;
        const ml = o.fretes_ml && o.fretes_ml[mes] && typeof o.fretes_ml[mes] === 'object' ? o.fretes_ml[mes] : null; dias = ml && quantos !== null ? inteiro(ml.dias) || 0 : 0;
        situacao = quantos === null ? 'nao_sei' : dias ? 'ver' : ml && ml.veio === true ? 'buscado' : quantos > 0 ? 'ver' : 'falta';
      }
      else { quantos = vivos.filter((x) => x.origem === d.guarda.origem && d.guarda.tipos.includes(x.tipo) && cobre(x, mes)).length; situacao = quantos > 0 ? 'tem' : 'falta'; }
      if (situacao === 'falta' && !cedo) faltam++;
      if (situacao === 'nao_sei' && !sem_conferir.includes(mes)) sem_conferir.push(mes);
      itens.push(Object.assign({ id: d.id, nome: d.nome, canal: d.canal, pedidos, situacao, quantos, onde: d.onde, peso }, dias ? { dias } : null));
    }
    meses.push({ mes, nao_sei: false, cedo, itens });
  }
  return { ano: String(o.ano), meses, faltam, nao_sei, sem_conferir };
}
module.exports = { conferir, DOCUMENTOS, PRAZO_DIAS, ehMes };
