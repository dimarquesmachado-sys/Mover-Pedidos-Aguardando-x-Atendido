/* 27/08 — captura os cookies da sessão logada (.shopee.com.br) e envia pro serviço.
   Dedupe por NOME preferindo o domínio mais específico (seller.shopee.com.br vence
   .shopee.com.br) — o jar do serviço funde por nome do mesmo jeito. */
const HOST = 'https://mover-pedidos-aguardando-x-atendido.onrender.com';
const $ = (id) => document.getElementById(id);

/* Toolbox 2.0 (Codex #237 r1): a EMPRESA DA INSTÂNCIA manda no default — o alvo escolhido
   no seletor NÃO fica salvo (era o bug: depois de 'trocar a empresa', o alvo antigo salvo
   vencia e os cookies iam pro checkout da empresa errada). O seletor vale pro envio atual. */
/* 2.1.21: as opções do seletor e o padrão vêm da ficha (tb-empresas.js) */
const MAPA_EMP = {};
for (const _k of tbEmpresas()) MAPA_EMP[_k] = tbFicha(_k).checkout;
chrome.storage.local.get(['sceKey', 'tb_empresa'], (v) => {
  $('emp').value = MAPA_EMP[v.tb_empresa] || 'good-checkout-offline';
  if (v.sceKey) $('key').value = v.sceKey;
});

/* 2.1.68: o que o servidor (ou o erro) diz entra como TEXTO — nunca montado como HTML */
function dizer(res, classe, texto) {
  const s = document.createElement('span');
  s.className = classe; s.textContent = texto;
  res.textContent = ''; res.appendChild(s);
}

$('btn').addEventListener('click', async () => {
  const key = $('key').value.trim();
  const emp = $('emp').value;
  const res = $('res');
  if (!key) { res.innerHTML = '<span class="err">cole a ADMIN_KEY primeiro</span>'; return; }
  chrome.storage.local.set({ sceKey: key });   // so a chave persiste; o alvo segue a instância
  $('btn').disabled = true;
  res.textContent = '⏳ capturando cookies…';
  try {
    /* Firefox (AMB): as permissões de host NÃO vêm concedidas na instalação — sem isto o
       getAll volta vazio e o fetch é bloqueado. No Chrome/Edge é um no-op. (Fix que estava
       no PR #235 da extensão avulsa e a toolbox não tinha herdado.) */
    try {
      const quer = { origins: ['https://*.shopee.com.br/*', 'https://mover-pedidos-aguardando-x-atendido.onrender.com/*'] };
      const tem = await chrome.permissions.contains(quer);
      if (!tem) {
        const deu = await chrome.permissions.request(quer);
        if (!deu) { res.innerHTML = '<span class="err">sem permissão de acesso aos sites — aceite o pedido pra extensão funcionar</span>'; $('btn').disabled = false; return; }
      }
    } catch (ePerm) {}
    /* Codex #236 r5: captura pelo URL do Seller Center — o navegador resolve dominio/path e
       devolve SO o que seria enviado ao seller (cookie de outro subdominio fica fora). */
    const todos = await chrome.cookies.getAll({ url: 'https://seller.shopee.com.br/' });
    if (!todos || !todos.length) { res.innerHTML = '<span class="err">nenhum cookie da Shopee — entre no seller.shopee.com.br primeiro</span>'; $('btn').disabled = false; return; }
    const porNome = new Map();
    for (const c of todos) porNome.set(c.name, c);
    const cookie = Array.from(porNome.values()).map(c => c.name + '=' + c.value).join('; ');
    /* Codex #236 r5 (P1, mitigacao): o teste do servidor confirma que a sessao esta VIVA, nao
       QUAL conta e — enviar a conta de uma empresa pra outra passaria verde. Validacao real
       (shop_id da sessao x esperado por empresa) e do lado do servidor e esta anotada como
       melhoria; aqui, confirmacao explicita antes de enviar. */
    const _fEmp = tbEmpresas().map(tbFicha).find((f) => f.checkout === emp);
    const nomeEmp = _fEmp ? _fEmp.curto.toUpperCase() : emp;
    if (!confirm('A conta logada no Seller Center desta janela é a da ' + nomeEmp + '?')) { res.textContent = ''; $('btn').disabled = false; return; }
    res.textContent = '⏳ enviando ' + porNome.size + ' cookies…';
    /* 2.1.68: a chave vai só no HEADER (a rota lê o X-Admin-Key; o endereço aparecia na aba Rede e em registro de servidor) */
    const r = await fetch(HOST + '/' + emp + '/shopee-sessao-cookies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Key': key },
      body: JSON.stringify({ cookie })
    });
    const d = await r.json().catch(() => null);
    if (r.ok && d && d.ok) {
      if (d.viva) dizer(res, 'ok', '✅ sessão gravada e VIVA (' + porNome.size + ' cookies)');
      else dizer(res, 'err', '⚠ gravada, mas o teste não confirmou a sessão' + (d.teste && d.teste.motivo ? (' — ' + d.teste.motivo) : '') + '. Confere se a conta logada é a da empresa escolhida.');
    } else {
      dizer(res, 'err', 'falhou: ' + ((d && d.erro) || ('HTTP ' + r.status)));
    }
  } catch (e) {
    dizer(res, 'err', 'erro: ' + (e.message || e));
  }
  $('btn').disabled = false;
});
