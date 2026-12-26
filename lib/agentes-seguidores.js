'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/agentes-seguidores.js — A PUBLICIDADE DE SEGUIDORES (25/12/2026).

   O dono, ao saber que ela cobrava R$ 28 por dia na AMBTotal: "cria também um caminho pra gente se quiser ativar ou desativar via painel. Caraca nem
   sabia q tava isso ativo". Duas coisas, no painel dos agentes:
     · O AVISO: enquanto ela cobra, aparece na aba Geral (a leitura do Ads não a vê: ela só existe na fatura);
     · O CAMINHO: o botão que abre a campanha no Mercado Livre, na chave de ligar e desligar. A documentação do ML tem API pra Product Ads, Brand Ads
       e Display, e nenhuma pra esta campanha (procurado em 25/12): o sistema não liga nem desliga sozinho, e não usa caminho fora da documentação.
   Se está ligada, quem diz é a fatura: cobrou no último dia que ela cobre, ou no anterior. Só lê o arquivo guardado.
   ═════════════════════════════════════════════════════════════════════ */
const FATURA = require('./checkout/chat-fatura-ml'), EMPRESAS = require('./empresas');
/* o endereço da campanha de cada empresa (o número aparece na tela dela no ML). Empresa sem campanha não entra */
const CAMPANHA = { ambtotal: '317249' };
const DIAS = 30, VELHA = 7;   /* fatura parada há mais de VELHA dias não prova que está cobrando nem que parou (Codex #1930) */
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const link = (empresa) => { const c = CAMPANHA[EMPRESAS.canonico(String(empresa || '')) || '']; return c ? 'https://vendedores.mercadolivre.com.br/publicidade/sponsor-follow/campaign/' + c : null; };

/** o: { empresa, CACHE_DIR, readJson, hoje } → { link, cobrando, ultima: { dia, valor } | null, total, dias (os que a fatura cobre), cobre_ate } | { link, sem_fatura: true, cobre_ate? } */
function montar(o) {
  const per = { de: mais(o.hoje, 1 - DIAS), ate: o.hoje, dias: DIAS }, r = FATURA.consultar({ CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, hoje: o.hoje, validarPeriodo: () => per }, { de: per.de, ate: per.ate, texto: 'publicidade de seguidores' });
  if (!r.disponivel) return { link: link(o.empresa), sem_fatura: true };
  if (r.fatura_cobre.ate < mais(o.hoje, -VELHA)) return { link: link(o.empresa), sem_fatura: true, cobre_ate: r.fatura_cobre.ate };
  const d = r.por_dia.filter((x) => x.valor > 0), u = d[d.length - 1] || null, ate = r.fatura_cobre.ate < o.hoje ? r.fatura_cobre.ate : o.hoje;
  return { link: link(o.empresa), cobrando: !!u && u.dia >= mais(ate, -1), ultima: u ? { dia: u.dia, valor: u.valor } : null, total: Math.round(r.linhas.reduce((t, x) => t + x.valor, 0) * 100) / 100, dias: Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse((r.fatura_cobre.de > per.de ? r.fatura_cobre.de : per.de) + 'T12:00:00Z')) / 864e5) + 1, cobre_ate: r.fatura_cobre.ate };
}
module.exports = { montar, link, CAMPANHA, DIAS };
