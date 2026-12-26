'use strict';
/* 26/12/2026 — A CONSULTA `quem_entrou` DO CONECTOR DE LEITURA. O dono: "vc tem acesso por conector, cons3gue ver sim. Marca isso na memória pra nunca
   esquecer" — depois do conserto do login, pra saber se alguém de fora usou o sistema. Três fontes, só leitura:
     · quem mexeu: os nomes gravados nos registros da empresa (lib/checkout/rotas-quem-mexeu), com os que não estão na lista de operadores;
     · quem entrou: as senhas certas e erradas por dia, em todos os sistemas do Mover (lib/acessos-registro);
     · os celulares com o login aberto agora (lib/checkout/sessao-operador). */
const NOME = 'quem_entrou', POR_PAGINA = 200;
const ficha = (emp) => ({ name: NOME, description: 'Quem usou o sistema da empresa: os nomes gravados nos registros do checkout e do galpão (contagem, separação, finalização…) e quais NÃO estão na lista de operadores; os logins por dia, até 90 dias (quantas vezes cada um acertou ou errou a senha) e os celulares com o login aberto agora. Use quando a pergunta for se alguém de fora entrou, quem mexeu, quem está logado.',
  inputSchema: { type: 'object', properties: { empresa: emp, pagina: { type: 'integer', description: 'a página dos logins (do mais novo pro mais antigo; veja total_paginas_de_logins); sem ela, a 1ª' } }, required: ['empresa'] } });

function montar({ id, prefixo, mexeu, registro, celulares, pagina }) {
  const pag = pagina == null || pagina === '' ? 1 : Number(pagina); if (!Number.isInteger(pag) || pag < 1) return { ok: false, empresa: id, erro: '`pagina` é um número inteiro, de 1 em diante' };
  const slug = prefixo.replace(/^\//, ''), logins = [];
  for (const dia of Object.keys(registro.dias || {}).sort().reverse()) for (const k of Object.keys(registro.dias[dia])) {
    const i = k.indexOf('|'), sistema = k.slice(0, i), x = registro.dias[dia][k];
    /* o checkout das OUTRAS empresas fica na consulta delas; os sistemas sem empresa (estoque, Frágil, ponto…) vão em todas */
    if (sistema !== slug && /-(checkout|backup)-offline$/.test(sistema)) continue;
    logins.push({ dia, sistema, nome: k.slice(i + 1), acertou_a_senha: x.certa, errou_a_senha: x.errada, primeira: x.primeira, ultima: x.ultima });
  }
  const paginas = Math.max(1, Math.ceil(logins.length / POR_PAGINA)); if (pag > paginas) return { ok: false, empresa: id, erro: 'não existe a página ' + pag + ' dos logins: são ' + paginas };
  return { ok: true, empresa: id, operadores: mexeu.operadores, nomes_fora_da_lista: mexeu.nomes.filter((n) => !n.na_lista), nomes_da_lista: mexeu.nomes.filter((n) => n.na_lista),
    registros_lidos: mexeu.arquivos, registros_que_nao_deu_pra_ler: (mexeu.ilegiveis || []).concat((mexeu.grandes || []).map((f) => f + ' (grande demais)')),
    logins_registrados_desde: registro.desde || null, total_de_logins: logins.length, pagina_dos_logins: pag, total_paginas_de_logins: paginas, logins: logins.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA), celulares_abertos_agora: celulares.filter((c) => String(c.chave || '').indexOf(prefixo + '|') === 0).map((c) => ({ nome: c.nome, desde: c.desde })),
    leia: '"nomes_fora_da_lista" = nome gravado como autor de alguma ação que hoje não está na lista de operadores: pode ser ex-funcionário, uma rotina do próprio sistema (ex.: "admin-key", "admin", "Bling") ou alguém de fora (e quem é da outra empresa do mesmo galpão, nos registros que as duas dividem) — olhe o nome, a data e onde. "primeira"/"ultima" vazias = o registro não tem a hora daquela ação. Os pedidos finalizados ficam 28 dias nesse registro. Quem só OLHOU as telas não deixa nome aqui. "acertou_a_senha" conta também quem acertou e foi recusado por já estar aberto em outro celular. Os logins só são guardados desde "logins_registrados_desde": antes disso não há registro (não é "ninguém entrou"). Nome errado digitado no login do checkout não é guardado.' };
}
module.exports = { NOME, ficha, montar };
