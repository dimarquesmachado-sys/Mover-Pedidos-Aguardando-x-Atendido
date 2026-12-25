'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/checkout/ml-billing-arquivo.js — A FATURA DO ML GUARDADA INTEIRA (25/12/2026). As três empresas.

   O dono: "pq não baixa 1 vez só e salva em algum lugar essas faturas relatório mercadolivre, mercadopago. várias conversas ficam toda
   hora pegando relendo … tinha q ter um lugar, baixava e consultava sempre lá". O do Mercado Pago já é assim (chat-extrato-mp). O do
   ML guardava só o RESUMO de cada cobrança (_ml_billing.json): quando um cálculo novo precisou de um campo que não estava no resumo
   (o frete pago pelo comprador), foi preciso baixar o ano inteiro de novo, a 5 chamadas por minuto.

   Agora cada período lido INTEIRO fica em <cache>/ml-fatura/<período>.jsonl.gz: uma linha por página, como o ML mandou, SEM os campos
   de pessoa (apelido, documento, endereço do comprador), e uma linha final que diz quando foi lido e quantas páginas são. Quem relê
   (lib/checkout/ml-billing) usa o arquivo no lugar do ML quando o período já é ANTIGO:
     · há 3 períodos mais novos que ele na lista da conta (os 3 últimos ainda recebem cobrança: continuam vindo do ML toda noite); e
     · a leitura guardada foi feita 60 dias ou mais depois do começo do período (não é foto de mês aberto).
   Arquivo faltando, cortado ou ilegível = null: lê do ML e guarda de novo. `&baixar=1` na rota ignora o arquivo.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const PASTA = 'ml-fatura', PERIODO = /^\d{4}-\d{2}-\d{2}$/, RECENTES = 3, FECHADO_MS = 60 * 86400000;

const arquivo = (cacheDir, key) => path.join(cacheDir, PASTA, key + '.jsonl.gz');

/* a página sem os campos de pessoa (o que é de pessoa quem diz é o ml-billing, o mesmo do status) */
function semPessoa(v, ehDePessoa) {
  if (Array.isArray(v)) return v.map((x) => semPessoa(x, ehDePessoa));
  if (!v || typeof v !== 'object') return v;
  const o = {};
  for (const [k, x] of Object.entries(v)) if (!ehDePessoa(k)) o[k] = semPessoa(x, ehDePessoa);
  return o;
}

/* junta as páginas de um período, já comprimidas uma a uma (o servidor tem pouca memória) */
function gaveta(ehDePessoa) {
  const partes = [];
  const por = (o) => partes.push(zlib.gzipSync(JSON.stringify(o) + '\n'));
  return {
    pagina(d) { por(semPessoa(d, ehDePessoa)); },
    /* true só com o arquivo no lugar; falhar aqui não atrapalha a leitura (na próxima, baixa de novo) */
    guardar(cacheDir, key, lidoEm) {
      if (!PERIODO.test(key) || !partes.length) return false;
      const n = partes.length, arq = arquivo(cacheDir, key), tmp = arq + '.tmp';
      try {
        por({ fim: true, lido_em: lidoEm, paginas: n });
        if (!fs.existsSync(path.dirname(arq))) fs.mkdirSync(path.dirname(arq));   /* sem `recursive`: sem a pasta de cache não há onde guardar */
        fs.writeFileSync(tmp, Buffer.concat(partes)); fs.renameSync(tmp, arq);
        return true;
      } catch (e) { return false; }
    },
  };
}

/* o período guardado → { lido_em, pagina(i) } | null */
function ler(cacheDir, key) {
  if (!PERIODO.test(key)) return null;
  try {
    const l = zlib.gunzipSync(fs.readFileSync(arquivo(cacheDir, key))).toString('utf8').split('\n');
    l.pop();
    const fim = JSON.parse(l.pop());
    if (!fim || fim.fim !== true || fim.paginas !== l.length || !Number.isFinite(Date.parse(fim.lido_em))) return null;
    return { lido_em: fim.lido_em, paginas: l.length, pagina: (i) => (i < l.length ? l[i] : '{"results":[]}') };
  } catch (e) { return null; }
}

/* o período antigo que já está guardado; null = vai ao ML */
function lerAntigo(cacheDir, key, listados) {
  if ((listados || []).filter((k) => k > key).length < RECENTES) return null;
  const a = ler(cacheDir, key);
  return a && Date.parse(a.lido_em) - Date.parse(key + 'T00:00:00Z') >= FECHADO_MS ? a : null;
}

module.exports = { PASTA, RECENTES, FECHADO_MS, gaveta, ler, lerAntigo, arquivo };
