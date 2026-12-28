'use strict';
/* ═══ O QUE CADA ROTINA DE DEPOIS DO DEPLOY RESPONDEU (27/12/2026) ═══

   Os acertos do histórico (o frete do ML, da Amazon, o Flex, a etiqueta da Leroy, as medidas do Magalu) rodam uma vez minutos depois do deploy, e o resultado só saía no log do
   Render: pra saber se deu certo, alguém tinha que abrir o log e colar. O dono, em 26/12: "Tem q dar um jeito pra vc entrar xom o conector e ver tudo leitura 100%".

   Aqui fica a última resposta de cada rotina em cada empresa, em disco (o deploy seguinte não apaga), e a saúde do conector mostra. Só o texto da etapa — o mesmo da madrugada.

     anotar(rotina, empresa, texto)                       a resposta de agora (`erro: …` = não deu certo; `PARCIAL:`/`PULADO:` na frente = não fez tudo)
     estado()                                             → { <rotina>: { <empresa>: { em, situacao: 'ok'|'parcial'|'pulado'|'erro', texto } } }
     cada({ rotina, servico, rotulo, pecas })             uma empresa depois da outra, como rotina de fundo; a que já rodou (jaRodou) não volta; a que falha não segura a próxima */
const fs = require('fs'), path = require('path'), os = require('os');
const { gravarAtomico } = require('../escrita-atomica');
const TAM = 600;
const arquivo = () => process.env.ROTINAS_DEPLOY_FILE || (fs.existsSync('/data') ? '/data/_rotinas-do-deploy.json' : path.join(os.tmpdir(), 'mp-rotinas-do-deploy.json'));
const objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

function estado() { let j = null; try { j = JSON.parse(fs.readFileSync(arquivo(), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; } return objeto(j) ? j : {}; }
const situacaoDe = (t) => (/^erro: /.test(t) ? 'erro' : /^PARCIAL: /.test(t) ? 'parcial' : /^PULADO: /.test(t) ? 'pulado' : 'ok');

function anotar(rotina, empresa, texto) {
  const t = String(texto == null ? '' : texto).replace(/https?:\/\/\S+/g, '(link)');   /* o endereço de uma consulta pode carregar chave */
  try {
    let e = {}; try { e = estado(); } catch (x) { /* arquivo ilegível: recomeça (é só o último recado) */ }
    if (!objeto(e[rotina])) e[rotina] = {};
    e[rotina][empresa] = { em: new Date().toISOString(), situacao: situacaoDe(t), texto: t.length > TAM ? t.slice(0, TAM) + '…' : t };
    gravarAtomico(arquivo(), JSON.stringify(e));
  } catch (x) { console.error('[rotinas do deploy] não anotei ' + rotina + ' (' + empresa + '): ' + (x && x.message)); }   /* anotar nunca derruba a rotina */
}

async function cada(o) {
  const feito = {};
  for (const p of o.pecas) {
    if (p.jaRodou()) continue;
    let t; try { t = await require('./contexto-fundo').emFundo(p.empresa + '.' + o.servico, () => p.rodar()); } catch (e) { t = 'erro: ' + ((e && e.message) || e); }
    if (objeto(t)) t = t.adiado ? 'PULADO: ' + (t.motivo || 'adiada') : JSON.stringify(t);   /* o processo está encerrando: volta no próximo boot */
    feito[p.empresa] = t; console.log('[' + o.rotulo + '] ' + p.empresa + ': ' + t); anotar(o.rotina, p.empresa, t);
  }
  return feito;
}
module.exports = { anotar, estado, cada, situacaoDe, TAM };
