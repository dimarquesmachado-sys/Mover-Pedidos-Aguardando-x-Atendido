'use strict';
/* ═══ O CÓDIGO DA COLETA DO MERCADO LIVRE DE HOJE, PRO CHECKOUT MOSTRAR (27/12/2026) ═══

   O dono: "não só mandar email, mas no checkout, dá pra deixar então ali num canto esse código do MLivre. Tipo: MLivre, data, Código … se o estoquist tem problema no email, no
   checkout ele sempre tá vendo". Até aqui o código só aparecia no checkout quando o e-mail falhava.

   O código que CHEGOU da Toolbox fica guardado aqui, com ou sem e-mail (nem precisa haver e-mail configurado), e vale o dia de Brasília. O e-mail continua igual
   (lib/checkout/ml-codigo-coleta e ml-coleta-fila).

   O código de ontem não vira o de hoje: a página de Vendas do ML que ficou aberta sem atualizar mostra o velho. Os dos últimos dias ficam lembrados (aqui e no que o e-mail já mandou),
   e o que é de outro dia é ignorado.

     criar({ arquivo, readJson, writeJson, dia: () => 'AAAA-MM-DD' de Brasília, deOutroDia?: (codigo) => bool })
       chegou(codigo, dia)   `dia` = o de Brasília quando chegou → true se vale como o de hoje
       hoje()                → { dia, codigo | null } */
const { validarCodigo } = require('./ml-codigo-coleta');
const LEMBRA_DIAS = 7;

function criar(d) {
  for (const n of ['arquivo', 'readJson', 'writeJson', 'dia']) if (!d || !d[n]) throw new Error('ml-coleta-do-dia: falta ' + n);
  let mem = null;   /* { dia, codigos: [os de hoje, o último é o que vale], antes: [{ dia, codigos }] } — a memória vale mesmo se o disco não gravar */
  const lista = (x) => (Array.isArray(x) ? x.map(validarCodigo).filter(Boolean) : []), boaData = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x));
  function atual() {
    const hoje = d.dia();
    if (!mem) { const j = d.readJson(d.arquivo, null) || {}; mem = { dia: boaData(j.dia) ? j.dia : hoje, codigos: lista(j.codigos), antes: (Array.isArray(j.antes) ? j.antes : []).filter((x) => x && boaData(x.dia)).map((x) => ({ dia: x.dia, codigos: lista(x.codigos) })) }; }
    if (mem.dia !== hoje) mem = { dia: hoje, codigos: [], antes: (mem.codigos.length ? [{ dia: mem.dia, codigos: mem.codigos }] : []).concat(mem.antes).slice(0, LEMBRA_DIAS) };
    return mem;
  }
  function chegou(codigo, dia) {
    const c = validarCodigo(codigo), m = atual(); if (!c || dia !== m.dia) return false;
    if (m.antes.some((x) => x.codigos.includes(c)) || (d.deOutroDia && d.deOutroDia(c))) return false;
    if (m.codigos[m.codigos.length - 1] === c) return true;
    m.codigos = m.codigos.filter((x) => x !== c).concat([c]).slice(-10);
    if (d.writeJson(d.arquivo, m) === false) console.log('[COLETA] ⚠️ não consegui gravar o código de hoje no disco — ele segue na memória até o próximo reinício');
    return true;
  }
  const hoje = () => { const m = atual(); return { dia: m.dia, codigo: m.codigos[m.codigos.length - 1] || null }; };
  return { chegou, hoje };
}
module.exports = { criar, LEMBRA_DIAS };
