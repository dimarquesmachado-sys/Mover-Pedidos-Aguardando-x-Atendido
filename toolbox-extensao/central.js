'use strict';
/* Toolbox — a tela da CENTRAL (2.1.14): empresa, chaves e "atualizar e validar tudo". A lógica mora em tb-acoes.js
   (testada sem navegador); aqui só a tela. */
const T = self.tbAcoes;
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let EMP = '';
const ESTADO = {};   /* id → { estado, msg, site } */
let RODANDO = false;   /* Codex #845: enquanto roda (tudo ou um), NADA dispara outra rodada — e o redesenho não reabilita os botões */
/* Codex #845 (2): um resultado pode chegar DEPOIS (o Madeira passa dos 90 s e segue sendo acompanhado). Ele só vale pra
   empresa e pra rodada DAQUELE módulo que o pediu: trocar de empresa, ou rodar o mesmo módulo de novo, descarta o velho
   — senão o resultado da GOOD pintava de verde a linha da Girassol. */
const VEZ = {};   /* id → nº da última rodada daquele módulo */
/* Codex #845 (3): enquanto uma rodada AINDA ANDA lá no site (o Madeira depois do aviso), a EMPRESA NÃO PODE MUDAR — o
   fundo da extensão lê a empresa só na hora de mandar os lotes pro servidor, e trocar no meio mandaria os lotes da GOOD
   pro checkout da Girassol. O módulo fica marcado até o fim de verdade chegar (resultado ou limite). */
const ANDANDO = {};   /* id → true enquanto o fim daquela rodada ainda vai chegar */
const temAndando = () => Object.keys(ANDANDO).some((k) => ANDANDO[k]);
const marcar = (id, r) => { ANDANDO[id] = !!(r && r.andando); };
const novaVez = (id) => { VEZ[id] = (VEZ[id] || 0) + 1; return VEZ[id]; };
const ehOk = (e) => e === 'ok' || e === 'info';
const contaCerta = () => confirm('Os sites abertos neste navegador (Shopee, Bling, Madeira…) estão logados nas contas da ' + T.NOME[EMP] + '?');

function desenhar() {
  const itens = EMP ? T.itensDa(EMP) : [];
  $('cx_mm').style.display = itens.some((i) => i.id === 'mm') ? '' : 'none';
  $('cx_shopeefull').style.display = T.temShopeeFull(EMP) ? '' : 'none';   /* 2.1.37: só quem tem Shopee Full */
  estadoShopeeFull();
  $('tudo').disabled = !EMP || RODANDO || temAndando(); $('emp').disabled = RODANDO || temAndando(); $('salvar').disabled = RODANDO;
  $('itens').innerHTML = itens.length ? itens.map((i) => {
    const e = ESTADO[i.id] || { estado: '', msg: 'ainda não conferido nesta tela' };
    return '<div class="item ' + esc(e.estado) + '" data-id="' + i.id + '"><div class="bola"></div>' +
      '<div><div class="nome">' + esc(i.nome) + '</div><div class="oque">' + esc(i.oque) + '</div><div class="msg">' + esc(e.msg) + '</div></div>' +
      '<div class="acoes">' + (e.site ? '<button class="sec abrir" data-url="' + esc(e.site) + '">abrir o site</button>' : '') +
      '<button class="sec so" data-id="' + i.id + '"' + ((RODANDO || ANDANDO[i.id]) ? ' disabled' : '') + '>só este</button></div></div>';
  }).join('') : '<div class="dim">Escolha a empresa desta instalação pra ver os módulos.</div>';
  for (const b of document.querySelectorAll('button.abrir')) b.onclick = () => chrome.tabs.create({ url: b.dataset.url });
  for (const b of document.querySelectorAll('button.so')) b.onclick = () => rodarUm(b.dataset.id);
}

/* 2.1.37 — a ADMIN_KEY do serviço da Shopee (painel NF-e Shopee Full, dentro do Bling) passou a morar aqui: o painel do
   Bling não tem mais campo de senha. Esta a Central GUARDA mas não confere no servidor (não há pergunta barata lá): o
   texto diz isso — "guardada" nunca é "confere". */
function estadoShopeeFull() {
  const tem = !!String($('k_shopeefull').value || '').trim();
  $('st_shopeefull').className = 'kst' + (tem ? '' : ' vazia');
  $('st_shopeefull').textContent = tem ? 'guardada (esta não é conferida no servidor)' : '⚠️ falta preencher';
}
async function salvarChaves() {
  /* o que vai ser gravado (e depois conferido) é o que está nos campos NESTE instante — a revisão de cada campo fica
     anotada junto: quem for mexido daqui pra frente já não é o que o servidor conferiu (ver conferirChaves) */
  const valores = { admin: $('k_admin').value, toolbox: $('k_toolbox').value, mm: $('k_mm').value, respostas: $('k_respostas').value };
  /* 2.1.37: a chave do Shopee Full só é gravada pela empresa que tem o campo na tela (a das outras fica como está) */
  if (T.temShopeeFull(EMP)) valores.shopeefull = $('k_shopeefull').value;
  REV_SALVA = Object.assign({}, REV);
  await T.gravarChaves(valores, EMP);
  $('salvo').textContent = 'chaves salvas ✔'; setTimeout(() => { if ($('salvo').textContent === 'chaves salvas ✔') $('salvo').textContent = ''; }, 2500);
}

/* 2.1.33 (19/12 — o dono, depois de dois dias com o código da coleta parado por uma chave trocada no Render e a Central
   dizendo "chave salva": "se esse é o problema, ali na hora tinha q falar não se a chave funciona, se tá com erro não?" …
   "as outras chaves tb precisam dizer se tão certas e foi tudo OK ou se erro por conta de chave incorreta, pra cada chave e
   pra cada loja"). Salvar (e o "atualizar e validar tudo") CONFERE cada chave no servidor que a usa, pela empresa desta
   instalação (tb-acoes.js › conferirChaves), e o resultado fica embaixo do campo dela: confere / recusada (com de onde
   copiar) / não deu pra conferir. Mexer num campo apaga o resultado dele (o que está escrito já não é o que foi conferido). */
const CAMPOS = ['admin', 'toolbox', 'mm', 'respostas'];
const NOME_CHAVE = { admin: 'ADMIN_KEY', toolbox: 'TOOLBOX_KEY', mm: 'Madeira Madeira', respostas: 'Respostas Rápidas' };
const SINAL = { ok: '✅ ', recusada: '❌ ', nao_sei: '⚠️ ', vazia: '⚠️ ', mudou: '⚠️ ' };
let CHAVES = null;   /* id → { estado, msg } da última conferência desta tela (null = ainda não conferidas) */
/* Codex #1416: o resultado vale pro VALOR que foi conferido. Cada campo tem uma revisão que sobe a cada tecla; o Salvar
   anota a revisão do que gravou. Campo mexido depois disso (no meio da conferência ou depois dela) NÃO fica sem estado —
   fica "mudou, ainda não conferida", e enquanto houver uma assim não existe "as chaves conferem" */
const REV = { admin: 0, toolbox: 0, mm: 0, respostas: 0 };
let REV_SALVA = Object.assign({}, REV);
const MUDOU = () => ({ estado: 'mudou', msg: 'mudou e ainda não foi conferida — clique em "Salvar e conferir as chaves"' });
const NAO_SEI = () => ({ estado: 'nao_sei', msg: 'não deu pra conferir agora — clique de novo em instantes' });
function desenharChaves() {
  for (const id of CAMPOS) {
    const c = CHAVES && CHAVES[id];
    $('st_' + id).className = 'kst' + (c ? ' ' + c.estado : '');
    $('st_' + id).textContent = c ? (SINAL[c.estado] || '') + c.msg : '';
    $('k_' + id).className = c && c.estado === 'recusada' ? 'recusada' : '';
  }
}
async function conferirChaves() {
  if (!EMP) { CHAVES = null; desenharChaves(); $('salvo').textContent = 'chaves salvas — escolha a empresa pra conferir'; return; }
  const emp0 = EMP;
  $('salvo').textContent = 'conferindo as chaves no servidor…';
  let r; try { r = await T.conferirChaves(emp0); } catch (e) { r = null; }
  if (EMP !== emp0) return;   /* a empresa mudou no meio: o resultado era da outra */
  /* TODA chave que a empresa usa sai com um estado: sem resposta da conferência (ou faltando uma chave nela), fica "não deu
     pra conferir" — nunca "certa" por falta de resposta; e a que foi mexida depois do Salvar fica "mudou" (o resultado que
     chegou era do valor de antes) */
  CHAVES = {};
  for (const id of T.chavesDa(emp0)) CHAVES[id] = REV[id] !== REV_SALVA[id] ? MUDOU() : ((r && r[id] && r[id].estado) ? r[id] : NAO_SEI());
  desenharChaves();
  const es = Object.keys(CHAVES).map((k) => CHAVES[k].estado);
  $('salvo').textContent = !r ? 'não consegui conferir as chaves agora' : es.every((e) => e === 'ok') ? 'chaves salvas e conferidas ✔' : es.some((e) => e === 'recusada') ? 'chave recusada pelo servidor — veja acima' : 'chaves salvas — veja acima o que falta';
}
/* o estado de cada chave QUE A EMPRESA USA (Codex #1416: a que não tem resultado conta como "mudou", nunca como certa) */
const estadoDaChave = (id) => (CHAVES && CHAVES[id] && CHAVES[id].estado) || 'mudou';
/* a linha das chaves no resumo: quem foi recusada, pelo nome ('' = nada a dizer) */
function resumoDasChaves() {
  if (!CHAVES) return '';
  const de = (estado) => T.chavesDa(EMP).filter((k) => estadoDaChave(k) === estado).map((k) => NOME_CHAVE[k] || k);
  const rec = de('recusada'), falta = de('vazia'), ns = de('nao_sei'), mud = de('mudou');
  return (rec.length ? '<div style="color:#fca5a5;font-weight:600">❌ chave RECUSADA pelo servidor: ' + esc(rec.join(', ')) + ' — veja no quadro das chaves de onde copiar.</div>' : '')
    + (falta.length ? '<div style="color:#fcd34d">⚠️ chave sem preencher: ' + esc(falta.join(', ')) + '.</div>' : '')
    + (mud.length ? '<div style="color:#fcd34d">⚠️ chave alterada e ainda NÃO conferida: ' + esc(mud.join(', ')) + ' — clique em "Salvar e conferir as chaves".</div>' : '')
    + (ns.length ? '<div style="color:#fcd34d">⚠️ não deu pra conferir agora: ' + esc(ns.join(', ')) + ' — clique de novo em instantes.</div>' : '');
}
/* sem conferência nesta tela (CHAVES null) nada é dito sobre as chaves; com ela, TODAS as da empresa têm que estar "ok" */
const chavesCertas = () => !CHAVES || T.chavesDa(EMP).every((k) => estadoDaChave(k) === 'ok');

/* 2.1.49: o site que o navegador ainda não deixou a Toolbox ler (no Firefox cada site novo nasce sem permissão, e ela fica muda lá) */
let SEM_SITE = [];
async function verPermissoes() { try { SEM_SITE = await T.sitesSemPermissao(); } catch (e) { SEM_SITE = []; } }
const resumoDosSites = () => (SEM_SITE.length ? '<div style="color:#fcd34d">⚠️ o navegador ainda não deixou a Toolbox ler: <b>' + esc(SEM_SITE.join(', ')) + '</b>. Clique em "Atualizar e validar tudo" e aceite o pedido; depois recarregue (F5) a página do site.</div>' : '');

function resumir() {
  const itens = T.itensDa(EMP).map((i) => ESTADO[i.id]).filter(Boolean);
  const dasChaves = resumoDosSites() + resumoDasChaves();
  if (!itens.length) { $('resumo').innerHTML = dasChaves || (CHAVES && Object.keys(CHAVES).length && chavesCertas() ? '<span style="color:#86efac">✅ as ' + Object.keys(CHAVES).length + ' chaves conferem com o servidor.</span>' : ''); return; }
  const pend = itens.filter((e) => !ehOk(e.estado));
  $('resumo').innerHTML = dasChaves + (pend.length
    ? '<span style="color:#fcd34d">' + (itens.length - pend.length) + ' de ' + itens.length + ' certos — falta resolver ' + pend.length + ' (veja acima o que cada um pede) e clicar de novo.</span>'
    : chavesCertas() ? '<span style="color:#86efac">✅ tudo certo: ' + itens.length + ' módulos conferidos' + (CHAVES ? ' e as chaves conferem com o servidor' : '') + '.</span>'
      : '<span style="color:#fcd34d">os ' + itens.length + ' módulos responderam, mas há chave pra acertar (acima).</span>');
}

/* 2.1.16: as permissões de site são pedidas NO CLIQUE, antes de qualquer espera — o Firefox só aceita o pedido dentro do
   gesto do usuário (depois de um `await` ele recusa calado, e os cookies voltam pela metade: foi o "sem a sessão" do
   Cookie Bling na AMB). No Chrome/Edge já estão concedidas e isto não mostra nada. */
function pedirPermissoesNoClique() {
  try { return chrome.permissions.request({ origins: T.ORIGENS }).catch(() => false); } catch (e) { return Promise.resolve(false); }
}

async function rodarUm(id) {
  if (!EMP || RODANDO || ANDANDO[id]) return;
  const item = T.itensDa(EMP).find((i) => i.id === id); if (!item) return;
  const _perm = pedirPermissoesNoClique();
  /* Codex #845: quem manda a SESSÃO do navegador (Shopee, Bling, Madeira) pede a confirmação da conta também no "só este"
     — o servidor confere se a sessão está viva, não DE QUEM ela é */
  RODANDO = true; desenhar();
  try {
    await _perm; await verPermissoes();
    if (item.sessao && !contaCerta()) return;
    await salvarChaves();
    ESTADO[id] = { estado: 'rodando', msg: 'conferindo…' }; desenhar();
    const emp0 = EMP, vez = novaVez(id);
    let r; try { r = await T.ACOES[id](emp0, { depois: (r2) => { if (VEZ[id] === vez) marcar(id, r2); if (EMP !== emp0 || VEZ[id] !== vez) { desenhar(); return; } ESTADO[id] = r2; desenhar(); resumir(); } }); } catch (e) { r = { estado: 'erro', msg: String((e && e.message) || e) }; }
    if (EMP === emp0 && VEZ[id] === vez) { ESTADO[id] = (r && r.estado) ? r : { estado: 'erro', msg: 'sem resposta' }; marcar(id, ESTADO[id]); }
  } finally { RODANDO = false; desenhar(); resumir(); }
}

async function rodarTudo() {
  if (!EMP || RODANDO || temAndando()) return;
  /* uma confirmação só, no começo: a sessão que vai pro servidor é a dos sites logados NESTE navegador */
  const _perm = pedirPermissoesNoClique();
  RODANDO = true; desenhar();
  try {
    await _perm; await verPermissoes();
    if (!contaCerta()) return;
    await salvarChaves();
    await conferirChaves();   /* 2.1.33: as chaves primeiro — cada uma com o seu "confere" ou "recusada" */
    $('resumo').textContent = 'conferindo os módulos, um por vez…';
    const emp0 = EMP, vezes = {};
    for (const i of T.itensDa(emp0)) vezes[i.id] = novaVez(i.id);
    await T.atualizarTudo(emp0, (id, r) => { if (VEZ[id] === vezes[id] && r.estado !== 'rodando') marcar(id, r); if (EMP !== emp0 || VEZ[id] !== vezes[id]) { desenhar(); return; } ESTADO[id] = r; desenhar(); if (!RODANDO) resumir(); });
  } finally { RODANDO = false; desenhar(); resumir(); }
}

async function iniciar() {
  try { $('versao').textContent = 'v' + chrome.runtime.getManifest().version; } catch (e) { /* fora da extensão */ }
  /* 2.1.20: as opções vêm da ficha (tb-empresas.js) — empresa nova entra sozinha */
  for (const k of tbEmpresas()) { const o = document.createElement('option'); o.value = k; o.textContent = tbFicha(k).nome; $('emp').appendChild(o); }
  const v = await chrome.storage.local.get(['tb_empresa']);
  EMP = v.tb_empresa || ''; $('emp').value = EMP;
  const c = await T.lerChaves();
  $('k_admin').value = c.admin; $('k_toolbox').value = c.toolbox; $('k_mm').value = c.mm; $('k_respostas').value = c.respostas;
  $('k_shopeefull').value = c.shopeefull || '';
  await verPermissoes();
  desenhar(); if (SEM_SITE.length) resumir();
}

$('emp').addEventListener('change', async () => {
  const nova = $('emp').value;
  /* com algo rodando (ou uma rodada ainda andando lá no site) a empresa não muda — ver ANDANDO */
  if (RODANDO || temAndando()) { $('emp').value = EMP; $('resumo').textContent = 'espere a sincronização em andamento terminar pra trocar de empresa'; return; }
  if (EMP && nova !== EMP && !confirm('Trocar a empresa desta instalação? Os módulos passam a agir pela nova empresa (as chaves continuam guardadas).')) { $('emp').value = EMP; return; }
  EMP = nova;
  if (EMP) await chrome.storage.local.set({ tb_empresa: EMP }); else await chrome.storage.local.remove('tb_empresa');
  for (const k of Object.keys(ESTADO)) delete ESTADO[k];
  for (const k of Object.keys(VEZ)) VEZ[k]++;   /* resultado atrasado da empresa anterior não entra na tela da nova */
  CHAVES = null; desenharChaves(); $('salvo').textContent = '';   /* a conferência era pela empresa de antes */
  $('resumo').textContent = '';
  desenhar();
});
/* Codex #845 (4): outra tela (popup, outra aba da Central) pode trocar a empresa — esta tela acompanha e descarta o estado velho */
try {
  chrome.storage.onChanged.addListener((mud, area) => {
    if (area !== 'local' || !mud.tb_empresa) return;
    const nova = mud.tb_empresa.newValue || '';
    if (nova === EMP) return;
    EMP = nova; $('emp').value = EMP;
    for (const k of Object.keys(ESTADO)) delete ESTADO[k];
    for (const k of Object.keys(VEZ)) VEZ[k]++;
    for (const k of Object.keys(ANDANDO)) delete ANDANDO[k];
    CHAVES = null; desenharChaves(); $('salvo').textContent = '';
    $('resumo').textContent = 'a empresa foi trocada em outra tela — os módulos agora são os desta empresa; confira de novo';
    desenhar();
  });
} catch (e) { /* fora da extensão */ }
/* Salvar: grava e CONFERE (a permissão de site é pedida no clique — o Firefox só aceita dentro do gesto) */
async function salvarEConferir() {
  if (RODANDO) return;
  const _perm = pedirPermissoesNoClique();
  RODANDO = true; desenhar();
  try { await _perm; await verPermissoes(); await salvarChaves(); await conferirChaves(); } finally { RODANDO = false; desenhar(); resumir(); }
}
$('salvar').addEventListener('click', salvarEConferir);
/* mexeu no campo: o resultado que estava embaixo dele já não vale pro que está escrito — fica "mudou, ainda não conferida"
   (Codex #1416: não some da conta — senão as que sobraram davam "as chaves conferem" com uma sem conferir) */
for (const id of CAMPOS) $('k_' + id).addEventListener('input', () => {
  REV[id]++;
  if (CHAVES && CHAVES[id]) { CHAVES[id] = MUDOU(); desenharChaves(); if (!RODANDO) resumir(); }
});
$('k_shopeefull').addEventListener('input', estadoShopeeFull);
$('tudo').addEventListener('click', rodarTudo);
iniciar();
