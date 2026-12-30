'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-mp-pedir.js — O MÊS FECHADO SEM RELATÓRIO É PEDIDO AO MERCADO PAGO, SOZINHO (30/12/2026 — docs/NORTE-FINANCAS.md, F2b)

   A conta gera um relatório de Liberações por dia desde 24/12/2026. Os meses de antes não têm nenhum, e sem relatório não há extrato (lib/financas-mp-api). O dono, em 30/12, perguntado se
   podia pedir janeiro a setembro: "faça, sempre pedir, fechou um mês, já importar o extrato. e pegue todos então de 2026 pra todas empresas e suba no DRE". É a autorização pra pedir sem
   prévia e sem clique, e vale SÓ pra isto: o comando `gerar` (POST), de um mês inteiro e já fechado, de 01/2026 em diante, que não tem extrato e que os relatórios da conta não provam. Configurar e agendar continuam
   sendo comando do admin (lib/mp-relatorios-comandos), e nada aqui mexe em dinheiro, preço ou venda: o efeito é nascer um arquivo na conta.

   · O pedido é anotado ANTES de ir. Caiu no meio? Não repete: espera 24 horas, e pede no máximo 3 vezes cada mês. O que já existe na conta não é pedido de novo.
   · Um mês por vez. Sem resposta, limite ou erro do lado deles: para, e os outros ficam pra próxima. Recusou um mês (4xx)? Segue nos outros.

     inteiro(lista, mes) → há UM relatório que cobre o mês todo, da primeira à última hora de Brasília? (é o que se pediria) · podePedir(mes, hoje) → é de 2026 em diante e fechou há 3 dias (o relatório do último dia chega na madrugada seguinte)
     pedir({ dir, loja, token, fetch, agora, meses, pausa? }) → { pedidos: [mes], aguardam: [mes], recusados: [{ mes, porque }], parou: null | porque }
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path'), { gravarAtomico } = require('./escrita-atomica'), CMD = require('./mp-relatorios-comandos');
const DESDE = '2026-01', FOLGA = 3, ESPERA = 24 * 36e5, VEZES = 3, PAUSA = 1500, ARQUIVO = '_financas_mp_pedidos.json';
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), fimDoMes = (m) => mais(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1)).toISOString().slice(0, 10), -1);
const vira = (d) => Date.parse(d + 'T03:00:00Z'), inteiro = (lista, mes) => { const ini = vira(mes + '-01'), fim = vira(mais(fimDoMes(mes), 1)) - 1000; return lista.some((x) => x.ini <= ini && x.fim >= fim); };
const podePedir = (mes, hoje) => mes >= DESDE && hoje >= mais(fimDoMes(mes), FOLGA);
/* o que já foi pedido. Arquivo que não se lê não é "nunca pedi": lança, e nada sai */
function anotados(dir) { let t; try { t = fs.readFileSync(path.join(dir, ARQUIVO), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } const j = JSON.parse(t); if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('a lista dos pedidos ao Mercado Pago está estragada'); return j; }

async function pedir(o) {
  const r = { pedidos: [], aguardam: [], recusados: [], parou: null }, hoje = new Date(o.agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), jaFoi = anotados(o.dir), grava = () => gravarAtomico(path.join(o.dir, ARQUIVO), JSON.stringify(jaFoi)); let enviou = false;
  for (const mes of o.meses) {
    const a = jaFoi[mes] || null, faz = a ? o.agora() - a.em : Infinity;
    if (a && faz < ESPERA) { if (a.erro) r.recusados.push({ mes, porque: a.erro }); else r.aguardam.push(mes); continue; }
    if (a && a.vezes >= VEZES) { r.recusados.push({ mes, porque: a.erro || 'pedi ' + VEZES + ' vezes e o relatório não veio' }); continue; }
    if (r.parou) continue; if (enviou) await new Promise((k) => setTimeout(k, o.pausa == null ? PAUSA : o.pausa));
    const per = { de: mes + '-01', ate: fimDoMes(mes), hoje }; jaFoi[mes] = { em: o.agora(), vezes: (a ? a.vezes : 0) + 1 }; grava(); enviou = true;
    const x = await CMD.executar(Object.assign({ token: o.token, fetch: o.fetch, empresa: o.loja }, per), 'gerar', CMD.codigoDe(o.loja, 'gerar', CMD.corpoDe('gerar', per).corpo, hoje));
    if (x.ok) { r.pedidos.push(mes); continue; }
    if (x.ja_existe) { r.aguardam.push(mes); continue; }
    if (!x.enviado || x.http === 429) { if (a) jaFoi[mes] = a; else delete jaFoi[mes]; grava(); r.parou = x.erro; continue; }   /* nem saiu daqui (não leu a conta, outro comando em andamento), ou bateu no limite deles: não conta como pedido */
    if (x.http >= 400 && x.http < 500 && x.http !== 401 && x.http !== 403) { jaFoi[mes].erro = 'o Mercado Pago recusou: ' + x.erro; grava(); r.recusados.push({ mes, porque: jaFoi[mes].erro }); continue; }
    if (x.http == null) r.aguardam.push(mes); else { jaFoi[mes].erro = 'o Mercado Pago não aceitou: ' + x.erro; grava(); r.recusados.push({ mes, porque: jaFoi[mes].erro }); }   /* sem resposta: pode ter valido */
    r.parou = x.erro;
  }
  return r;
}
module.exports = { inteiro, podePedir, pedir, DESDE, ARQUIVO };
