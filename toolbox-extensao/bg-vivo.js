/* Toolbox — O SINAL DIÁRIO DE QUE A EXTENSÃO ESTÁ INSTALADA (29/08; arquivo próprio desde a 2.1.68, 29/12).
   Uma vez por dia avisa o servidor que está instalada e viva, mesmo que ninguém abra site nenhum. É o que separa "extensão
   removida/desativada" de "não usei o módulo esses dias" quando um módulo fica sem sinal — e o que diz ao servidor QUAL
   versão está instalada em cada empresa.

   Por que saiu do bg-toolbox.js: o Chrome/Edge sobe o fundo pelo `service_worker` (bg-toolbox.js, que só junta os arquivos);
   o Firefox sobe pela lista `background.scripts` do manifest — e o bg-toolbox.js NÃO está nela. O sinal morava no corpo
   dele: no Firefox (o navegador da AMBTotal) nunca rodou. Agora é um arquivo como os outros, nas duas listas
   (scripts/teste-toolbox-revisao-geral.js cobra: o bg-toolbox.js só junta, não faz). */
const VIVO_HOST = 'https://mover-pedidos-aguardando-x-atendido.onrender.com';
async function tbHeartbeat() {
  try {
    const hoje = new Date().toISOString().slice(0, 10);
    const cfg = await chrome.storage.local.get(['tb_hb_dia', 'tb_empresa', 'tb_servidor']);
    if (cfg.tb_hb_dia === hoje || !cfg.tb_empresa) return;
    const base = cfg.tb_servidor || VIVO_HOST;
    const r = await fetch(base + '/diagnostico/modulos/vivo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ empresa: cfg.tb_empresa, versao: (chrome.runtime.getManifest() || {}).version }),
    });
    if (r && r.ok) await chrome.storage.local.set({ tb_hb_dia: hoje });
  } catch (e) { /* offline: tenta no próximo alarme */ }
}
chrome.alarms.create('tb-heartbeat', { periodInMinutes: 240 });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'tb-heartbeat') tbHeartbeat(); });
tbHeartbeat();
