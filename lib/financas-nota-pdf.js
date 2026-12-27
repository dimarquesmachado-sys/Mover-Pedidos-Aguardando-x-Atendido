'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-nota-pdf.js — O PDF DAS NOTAS DE SERVIÇO DO MAGALU SE IDENTIFICA SOZINHO (27/12/2026)

   O dono subiu os 24 arquivos de agosto e setembro da Girassol: as planilhas entraram certas, e os 12 PDFs ficaram "não sei de quem é, o que é nem de que mês é". "adicionei no
   financeiro mas deu erro de quem é, data etc, mta dificuldade". O arquivo vem com um código no lugar do nome, então quem tem que dizer é o de dentro. São três papéis:

     · a NFS-e nacional (DANFSe): serviços de marketplace, comissão da coparticipação (o frete) e comissão do serviço de entrega
     · a NOTA DE DÉBITO: o reembolso do frete, um da coparticipação e um do serviço de entrega
     · a NFS-e da prefeitura de São Paulo: serviços de tecnologia. É uma imagem, sem letra nenhuma: quem lê é lib/nfse-sp-imagem

   O MÊS é o das vendas ("PERIODO DE 01/09/2026 a 30/09/2026"), o mesmo da planilha da nota, e não o da emissão. Só a da coparticipação não escreve o período: ali é o mês anterior ao
   da emissão (o Magalu fatura no mês seguinte; as de agosto e setembro batem, no centavo, com a planilha daquele mês). O VALOR é o que foi cobrado, já sem o desconto.

     notaPdf({ texto, pdf }) → Promise<{ mes, valor, servico, marca, tomador } | null>     null = não é nota do Magalu
        mes: 'AAAA-MM' ou null · valor: em reais ou null · servico: o nome curto, ou null · tomador: os 8 primeiros do CNPJ de quem recebeu (só na imagem; nos outros, está no texto)
        marca: o que diz que é a MESMA nota, mesmo num arquivo baixado de novo (o PDF sai com outros bytes a cada vez)
   ═════════════════════════════════════════════════════════════════════ */
const SP = require('./nfse-sp-imagem');
const MAGALU = '47960950';
const liso = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');
const ehMes = (m) => /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const DINHEIRO = 'r\\$ ?(\\d{1,3}(?:\\.\\d{3})*,\\d{2})', centavos = (t) => Number(t.replace(/\D/g, ''));
const anterior = (m) => { const [a, b] = m.split('-').map(Number); return b === 1 ? (a - 1) + '-12' : a + '-' + String(b - 1).padStart(2, '0'); };
const SERVICOS = [['tecnologia', /servicos? de tecnologia/], ['marketplace', /comissao market ?place/], ['comissão da entrega', /comissao magalu entregas/], ['comissão da coparticipação', /comissao referente transacoes de frete/]];

/* o período escrito por extenso: o mês, quando ele começa e acaba no mesmo */
function mesDoPeriodo(t) { const m = /periodo (?:de )?[0-3]\d\/([01]\d)\/(20\d\d) a [0-3]\d\/([01]\d)\/(20\d\d)/.exec(t); return !m || m[1] !== m[3] || m[2] !== m[4] || !ehMes(m[2] + '-' + m[1]) ? null : m[2] + '-' + m[1]; }

function danfse(t) {
  const servico = (SERVICOS.find(([, r]) => r.test(t)) || [])[0] || null, numero = (/numero da nfs-e (\d{1,20})(?!\d)/.exec(t) || [])[1];
  const emissao = /data e hora da emissao da nfs-e [0-3]\d\/([01]\d)\/(20\d\d)/.exec(t), mesEmissao = emissao && ehMes(emissao[2] + '-' + emissao[1]) ? emissao[2] + '-' + emissao[1] : null;
  /* cobrado = serviço − desconto. O PDF escreve o serviço e, do lado, a base do imposto, que é o cobrado: os dois têm que contar a mesma história, ou o valor não se diz */
  const v = new RegExp('valor do servico ' + DINHEIRO + ' ' + DINHEIRO + ' bc issqn').exec(t), d = v && centavos(v[1]) - centavos(v[2]);
  const confere = v && (d === 0 || [...t.matchAll(new RegExp(DINHEIRO, 'g'))].some((m) => centavos(m[1]) === d));
  return { mes: mesDoPeriodo(t) || (servico === 'comissão da coparticipação' && mesEmissao ? anterior(mesEmissao) : null), valor: confere ? centavos(v[2]) / 100 : null, servico, marca: numero ? 'nfse:' + MAGALU + ':' + numero : null, tomador: null };
}
function debito(t) {
  const numero = (/n.{0,2} da nota: ?(\d{1,20})(?!\d)/.exec(t) || [])[1], v = new RegExp('valor devido: ?' + DINHEIRO).exec(t);
  return { mes: mesDoPeriodo(t), valor: v ? centavos(v[1]) / 100 : null, servico: 'nota de débito', marca: numero ? 'debito:' + MAGALU + ':' + numero : null, tomador: null };
}
async function notaPdf({ texto, pdf }) {
  const t = liso(texto).trim();
  if (!t) {
    let n = null; try { n = await SP.ler(pdf); } catch (e) { n = null; }
    if (!n || n.prestador !== MAGALU) return null;
    const m = n.de && n.ate && n.de.slice(0, 7) === n.ate.slice(0, 7) && ehMes(n.de.slice(0, 7)) ? n.de.slice(0, 7) : null;
    return { mes: m, valor: n.valor, servico: n.tecnologia ? 'tecnologia' : null, marca: 'sp:' + n.marca, tomador: n.tomador };
  }
  if (!/47\.?960\.?950\/?0001/.test(t)) return null;
  /* (o Magalu também aparece em papel que não é nota dele: aqui só entra o que tem o título e a frase dele) */
  if (/^danfse/.test(t) && SERVICOS.some(([, r]) => r.test(t))) return danfse(t);
  if (/^nota de debito magazine luiza/.test(t)) return debito(t);
  return null;
}
module.exports = { notaPdf, MAGALU };
