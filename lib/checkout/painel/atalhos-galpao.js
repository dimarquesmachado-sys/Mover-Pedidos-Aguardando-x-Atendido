'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   ATALHOS ENTRE AS TELAS DA CONTAGEM DO GALPÃO — peça única (30/11/2026). O dono: "essas telas de localização precisam
   de um botão atalho pra ficar fácil de ir de uma pra outra, interligado".

   Uma fileira no alto de 🏷️ Endereços, 📍 Localização e ✅ Aprovar contagem (e o 🛒 Checkout Offline da empresa): a tela em que se
   está fica destacada e sem link. ✅ Aprovar só entra quando quem pediu a página é ADMIN — quem decide é o servidor, na
   hora de montar a página (o estoquista nem recebe o link; "jamais eles podem acessar dashboard").
   html(prefixo, atual, admin) → o trecho que entra no lugar do marcador {{ATALHOS}} das três telas.
   01/12 — o dono: "coloca eles numa barrinha, tipo de menu. Parece que ficaram meio soltos só os botões ali" e "painel é o
   Checkout Offline… coloca umas divisoriazinhas entre os botões, ou deixe tudo um depois do outro": uma BARRA de menu
   (faixa única, os itens um depois do outro com um tracinho entre eles, a tela atual acesa).
   01/12 (2) — o dono, do celular: "pra ficar mais clara no celular, deixa esse menu principal meio que drop down menu ou
   um botão pra selecionar as opções" e "a ordem: Localização 1º, depois Endereços, depois Checkout Offline e por último
   o Aprovar, que só o admin vê e acessa". No CELULAR (até 600 px) a barra dá lugar a UM botão com o nome da tela atual,
   que abre a lista das telas (<details>: sem script, abre e fecha no toque); na tela larga continua a barra. As duas
   saem do mesmo TELAS, na mesma ordem e com a mesma regra do admin. (3) O rótulo do botão é "opções" (o dono: "escreve
   opções, submenus, algo assim, ao invés de trocar de tela").
   01/12 (4) — a barra SOBE pra linha do título. O dono: "os botões ali localização endereço, não dá pra colocar já lá em
   cima, depois do Girassol? assim também ganha espaço". As três telas põem o {{ATALHOS}} DENTRO do .top (logo · título ·
   empresa · barra): na tela larga a barra fica na mesma linha, logo depois do nome da empresa (se não couber, desce pra
   linha de baixo — o .top quebra); no celular o botão "opções" continua numa linha só dele, embaixo do título.
   01/12 (6) — "e centraliza os menus submenus": a barra fica NO MEIO da janela (o título continua à esquerda). O .top das
   três telas vira três colunas — o título (.top-esq), a barra, e o que houver à direita (o 🖨️ dos Endereços) — com as
   duas de fora da mesma largura.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
/* 01/12 (8) — OS NOMES. O dono: "Endereço, localização e aprovar. Faz tudo um só botão" … "faz Gestão de Estoque (WMS).
   Ao invés de localização, chama de Mapeamento de Estoque. Acho que é melhor pro conceito tanto de localização quanto de
   inventário" e "associa o título da página também de destino". A ÁREA (as três telas juntas) se chama AREA — é o nome
   do botão único da barra de cima (public/comum/nav.js) e do painel do Checkout Offline, e aparece no cabeçalho e no
   <title> das três (o marcador {{AREA}}), em cima do nome de cada tela. A tela do inventário (o endereço continua
   /localizacao) se chama "Mapeamento de Estoque". */
const AREA = '🏭 Gestão de Estoque (WMS)';
/* 02/12 — A VERSÃO DO WMS, À VISTA. O dono, depois de abrir a tela e não achar um ajuste que ainda não tinha subido: "começa
   a colocar número de versão no WMS, aí não tem mais susto, e dá pra acompanhar data, hora e número da última versão".
   11/12 — AUTOMÁTICA (lib/galpao-versao › lib/versao-automatica). O dono: "Acho q é melhor hein? Dá pra trabalhar em mais de um PR ao
   mesmo tempo" — o número subido à mão era a MESMA linha em todo PR do WMS (dois abertos = conflito). Agora a versão é a hora do
   deploy ("versão 11/12 14:05", em Brasília) e a marca dos arquivos do WMS; aparece embaixo do nome da área no alto das telas e,
   no celular, no fim da lista do "opções". Nenhum PR mexe em versão. */
const VERSAO_WMS = require('../../galpao-versao').versao();
const VERSAO_TEXTO = 'versão ' + VERSAO_WMS.texto;
/* 04/12 — a identidade da versão no ar (a marca dos arquivos): a página do Mapeamento guarda a dela e pergunta a de agora
   (/localizacao-versao) — diferente, saiu versão nova e ela se atualiza sozinha (reiniciar o servidor não muda a marca) */
function versaoId() { return VERSAO_WMS.id; }
const VERSAO_HTML = '<span class="wms-versao" title="Versão do WMS que está no ar: o dia e a hora em que ela subiu">' + VERSAO_TEXTO + '</span>';
/* o nome da área (e a versão embaixo dele) no lugar do marcador {{AREA}} da página — no <title> vai só o nome */
function porArea(pagina) {
  return String(pagina).split('<span class="wms">{{AREA}}</span>').join('<span class="wms">' + AREA + '</span>' + VERSAO_HTML).split('{{AREA}}').join(AREA);
}
/* 05/12 — 📦 SEPARAR PELA POSIÇÃO (passos 1+2 do WMS). O dono: "O Separar pode colocar no dropdown do layout no celular, q tem
   em mapeamento". Na lista do "opções" do celular (logo depois do Mapeamento); na barra da tela larga, só quando é a tela em
   que se está (a barra das outras telas fica como estava — o tamanho dela foi acertado tela a tela). O 5º campo, 'cel', dizia
   isso (21/12: não há mais — as telas que eram 'cel' viraram 'icone': o mesmo menu no celular e no notebook). E, como toda tela do menu, a página abre com a tela de entrar quando a sessão caiu (portao-sessao) */
/* o "opções" aberto: um toque fora dele fecha (o fechar, por ele ou pelo toque fora, tira o ouvinte). No atributo, o ">" vai como
   &gt; (o navegador devolve o ">" antes de rodar; quem lê a página procurando o fim da etiqueta não se perde) */
const FECHA_FORA = "var d=this;if(d.open){d._fora=(e)=>{if(!d.contains(e.target))d.open=false;};setTimeout(()=>document.addEventListener('click',d._fora),0);}else if(d._fora){document.removeEventListener('click',d._fora);d._fora=null;}";
const TELAS = [
  ['localizacao', '📍 Mapeamento de Estoque', '/localizacao'],
  ['separar', '📦 Separar pela posição', '/separar', null, 'icone'],
  ['caixas', '🗃️ Caixa master pendente', '/localizacao-caixas', null, 'icone'],   /* 05/12 (passo 3b) */
  ['codigos', '🔖 Caixas com código', '/localizacao-caixa-codigo', null, 'icone'],   /* 10/12 (v144): a caixa master de tamanho diferente, com a etiqueta CXM- (LPN) */
  /* 07/12 (passo 4): as notas de entrada a guardar.
     21/12 — O MESMO MENU NO CELULAR E NO NOTEBOOK. O dono, do notebook, depois de emitir uma NF de devolução: "aonde tá o A guardar?" …
     "Achei so no celular. Tinha q ter os mesmos comandos menus submenus celular e no desktop". As telas que eram 'cel' (só no
     "opções" do celular; na barra larga, só quando era a tela em que se estava) — 📦 Separar, 🗃️ Caixa master pendente, 🔖 Caixas
     com código, 🚚 A guardar, ⬇️ Reposição e o 🔓 Logins abertos do admin — passam a 'icone': na barra larga, o ícone (o nome no
     title e no leitor de tela), como o 📏, o 📊 e a ⚙️; no celular, o nome inteiro, como antes */
  ['guardar', '🚚 A guardar', '/guardar', null, 'icone'],
  ['repor', '⬇️ Reposição', '/localizacao-repor', null, 'icone'],   /* 18/12 (passo 8b1d2 do norte do estoque): descer a caixa da reserva e abrir na casa */
  /* 15/12 — 📏 Medidas do galpão (o dono: "criar uma tela no sistema, q copie exatamente os porta paletes e estantes … e o funcionario
     clica em algum no mapa … onde ele preenche as medidas"): a equipe mede pelo celular — no "opções" do celular sempre. Na barra
     da tela larga, SÓ o ícone 📏 (o nome no title e no leitor de tela), como o 📊 e a ⚙️ — 15/12, o dono, do notebook: "cade o
     caminho no desktop? falei pra focar no layout, mas não precisava excluir a rota desktop" (antes, 'cel': a barra larga só
     mostrava a tela quando já se estava nela); o ícone não faz a barra descer pra 2ª linha */
  ['medidas', '📏 Medidas do galpão', '/galpao-medidas', null, 'icone'],
  ['enderecos', '🏷️ Endereços', '/enderecos'],
  ['painel', '🛒 Checkout Offline', '/painel'],
  ['galpao-aprovar', '✅ Aprovar contagem', '/galpao-aprovar', 'admin'],
  ['logins', '🔓 Logins abertos', '/logins-abertos', 'admin', 'icone'],   /* 06/12 — o login único no celular: o admin libera o que ficou preso */
  /* 09/12 — as ⚙️ Configurações do WMS da empresa (o dono: "Deixa uma opção área de configurações. Pra ativar ou desativar o
     carrinho e caixas de picking"). Na barra da tela larga, 'icone': SÓ a engrenagem (o nome no title e no leitor de tela) — a
     barra do admin não cresce; no "opções" do celular, o nome inteiro */
  /* 13/12 — os 📊 Relatórios do WMS (o dono: "pense td q da pra bolar e entregar de relatorio e dados e apresentar nessa tela de
     relatórios"): só admin (somam o galpão todo e o custo); na barra da tela larga, só o ícone — como as ⚙️ Configurações */
  ['relatorios', '📊 Relatórios', '/galpao-relatorios', 'admin', 'icone'],
  ['configuracoes', '⚙️ Configurações', '/galpao-configuracoes', 'admin', 'icone'],
];
/* o estilo vai junto (as três telas têm CSS próprio; a classe é só desta barra) */
const ESTILO = '<style>' +
  /* a versão do WMS: miúda, embaixo do nome da área; no celular (onde o nome da área some) vai pro fim da lista do "opções" */
  '.top .wms-versao{display:block;font-size:11px;font-weight:600;line-height:1.25;color:#8f9bb5;white-space:nowrap}' +
  '.atalhos-cel[data-barra="galpao"]>div>small{padding:8px 12px 4px;font-size:12px;color:#8f9bb5;border-top:1px solid #273149;margin-top:3px}' +
  '.atalhos[data-barra="galpao"]{display:flex;align-items:center;gap:2px;margin:4px 0 8px;padding:4px;background:#141b2e;border:1px solid #273149;' +
  'border-radius:11px;overflow-x:auto;scrollbar-width:none}' +
  '.atalhos[data-barra="galpao"]::-webkit-scrollbar{display:none}' +
  '.atalhos[data-barra="galpao"]>a,.atalhos[data-barra="galpao"]>span{flex:0 0 auto;white-space:nowrap;font-size:14px;font-weight:600;line-height:1.2;' +
  'padding:8px 14px;border-radius:8px;text-decoration:none;color:#c9d2e6}' +
  '.atalhos[data-barra="galpao"]>a:hover,.atalhos[data-barra="galpao"]>a:focus-visible{background:#1f2a44;color:#fff;outline:none}' +
  /* 02/12 — o 📖 Instruções na barra (um botão, não um link: abre o quadro das instruções da própria tela) */
  '.atalhos[data-barra="galpao"]>button,.atalhos-cel[data-barra="galpao"]>div>button{font:inherit;font-weight:600;color:#c9d2e6;background:transparent;border:0;cursor:pointer;text-align:left}' +
  '.atalhos[data-barra="galpao"]>button{flex:0 0 auto;white-space:nowrap;font-size:14px;line-height:1.2;padding:8px 14px;border-radius:8px}' +
  '.atalhos[data-barra="galpao"]>button:hover,.atalhos[data-barra="galpao"]>button:focus-visible{background:#1f2a44;color:#fff;outline:none}' +
  '.atalhos[data-barra="galpao"]>button[aria-expanded="true"],.atalhos-cel[data-barra="galpao"]>div>button[aria-expanded="true"]{background:#1f2a44;color:#fff}' +
  '.atalhos[data-barra="galpao"]>[aria-current="page"]{background:#f2b33d;color:#1a1406}' +
  /* 04/12 — o 🚪 Sair na barra: só a porta até caber o nome (BOTAO_SAIR) */
  '.atalhos[data-barra="galpao"]>[data-acao="sair"] .sair-rotulo{display:none}' +
  '@media (min-width:1440px){.atalhos[data-barra="galpao"]>[data-acao="sair"][data-rotulo="1440"] .sair-rotulo{display:inline}}' +
  '@media (min-width:1600px){.atalhos[data-barra="galpao"]>[data-acao="sair"] .sair-rotulo{display:inline}}' +
  '.atalhos[data-barra="galpao"]>i{flex:0 0 1px;align-self:stretch;margin:7px 4px;background:#33405e}' +
  /* dentro da linha do título: sem a margem de quando era uma faixa sozinha; encolhe (e rola de lado) antes de empurrar o
     resto. 01/12 (6) — "centraliza os menus": fica na coluna do MEIO do título (a tela dá as colunas); quando o título
     quebra em duas linhas (janela estreita), as margens automáticas põem a barra no meio do espaço que ela tem */
  '.top>.atalhos[data-barra="galpao"]{flex:0 1 auto;min-width:0;margin:0 auto;grid-column:2}' +
  /* celular: a barra sai e entra o botão que abre a lista (um toque abre, outro fecha; a lista fica por cima da tela) */
  '.atalhos-cel[data-barra="galpao"]{display:none}' +
  '@media (max-width:600px){.atalhos[data-barra="galpao"]{display:none}' +
  '.atalhos-cel[data-barra="galpao"]{display:block;position:relative;margin:4px 0 8px}' +
  /* 01/12 (11) — o dono: "1 linha só": na linha do título, à direita, só o "opções ▾" (o nome da tela já é o título); a
     lista abre embaixo dele, encostada na direita */
  '.top>.atalhos-cel[data-barra="galpao"]{flex:0 0 auto;margin:0 0 0 auto}' +
  '.atalhos-cel[data-barra="galpao"]>summary{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:46px;padding:8px 14px;' +
  'list-style:none;cursor:pointer;font-size:16px;font-weight:700;color:#fff;background:#141b2e;border:1px solid #273149;border-radius:11px}' +
  '.atalhos-cel[data-barra="galpao"]>summary::-webkit-details-marker{display:none}' +
  '.atalhos-cel[data-barra="galpao"]>summary>small{font-size:12px;font-weight:600;color:#8f9bb5;margin-left:auto}' +
  '.atalhos-cel[data-barra="galpao"]>summary>b{font-size:13px;color:#c9d2e6;transition:transform .15s}' +
  '.atalhos-cel[data-barra="galpao"][open]>summary{border-radius:11px 11px 0 0;border-color:#f2b33d}' +
  '.atalhos-cel[data-barra="galpao"][open]>summary>b{transform:rotate(180deg)}' +
  '.atalhos-cel[data-barra="galpao"]>div{position:absolute;left:0;right:0;top:100%;z-index:60;display:flex;flex-direction:column;gap:2px;padding:5px;' +
  'background:#141b2e;border:1px solid #f2b33d;border-top:0;border-radius:0 0 11px 11px;box-shadow:0 14px 30px rgba(0,0,0,.55)}' +
  '.atalhos-cel[data-barra="galpao"]>div>a,.atalhos-cel[data-barra="galpao"]>div>span{display:flex;align-items:center;min-height:46px;padding:10px 12px;' +
  'border-radius:8px;font-size:16px;font-weight:600;text-decoration:none;color:#c9d2e6}' +
  '.atalhos-cel[data-barra="galpao"]>div>a:active{background:#1f2a44;color:#fff}' +
  '.atalhos-cel[data-barra="galpao"]>div>button{display:flex;align-items:center;width:100%;min-height:46px;padding:10px 12px;border-radius:8px;font-size:16px}' +
  '.atalhos-cel[data-barra="galpao"]>div>[aria-current="page"]{background:#f2b33d;color:#1a1406}' +
  '.top>.atalhos-cel[data-barra="galpao"]>summary{min-height:36px;padding:5px 9px;gap:5px}' +
  '.top>.atalhos-cel[data-barra="galpao"]>summary>span{display:none}' +
  '.top>.atalhos-cel[data-barra="galpao"]>summary>small{margin:0;font-size:13px;color:#c9d2e6}' +
  '.top>.atalhos-cel[data-barra="galpao"]>div{left:auto;width:min(290px,calc(100vw - 32px));border-top:1px solid #f2b33d;border-radius:11px 0 11px 11px}}' +
  /* 02/12 (2) — O ALTO DA TELA NUMA LINHA (tela larga), como o dono desenhou: logo · a empresa · o nome da área · o menu. A
     tela em que se está é o item aceso do menu — o título grande não gasta lugar (continua na página pra leitor de tela).
     Vale nas três telas: o estilo vem daqui, depois do de cada uma */
  '@media (min-width:901px){.top{display:flex;flex-wrap:wrap;padding:10px 0 6px}' +
  /* o menu logo depois do título, inteiro: se não couber na linha (o admin tem um item a mais), desce pra de baixo — nunca
     some item pra fora da janela */
  '.top>.atalhos[data-barra="galpao"]{flex:0 0 auto;max-width:100%;margin:0}' +
  '.top>.atalhos[data-barra="galpao"]>a,.top>.atalhos[data-barra="galpao"]>span,.top>.atalhos[data-barra="galpao"]>button{padding:6px 8px;font-size:13px}' +
  '.top>.atalhos[data-barra="galpao"]>i{margin:6px 2px}' +
  /* (13/12) os itens SÓ de ícone (o 📊 e a ⚙️ do admin) juntinhos — menos espaço dos lados e, entre os dois, sem o tracinho (html()):
     com o 📊 a barra do admin cresceu, e a 1366 px descia pra linha de baixo nos 🏷️ Endereços (o alto da tela crescia 42 px) */
  '.top>.atalhos[data-barra="galpao"]>a[aria-label]{padding:6px 3px}' +
  /* e, na barra que tem item só de ícone (a do admin, a mais cheia), os tracinhos 1 px mais perto de cada lado: com isso ela fica
     do tamanho que tinha ANTES do 📊 (2 px menor) — nas telas de coluna estreita (📦 Separar, 🗃️ e 🔖 Caixas) a barra do admin já
     não cabia inteira e rolava de lado; o 📊 não pode piorar isso. (navegador sem o :has(): a regra não vale, e a barra fica 16 px maior) */
  '.top>.atalhos[data-barra="galpao"]:has(>a[aria-label])>i{margin:6px 1px}' +
  '.top>.bt-imp{margin-left:auto}' +
  /* o 🖨️ dos Endereços no notebook: só o ícone e a bolinha (o nome está no aria-label), pra tudo caber numa linha */
  '@media (max-width:1439px){.top>.bt-imp span{display:none}}' +
  '.top .logo{order:-2}.top .empresa{order:-1;font-size:15px;font-weight:700;color:#e8ecf5}' +
  '.top .wms{font-size:12px}' +
  '.top .wms-versao{font-size:10.5px}' +
  '.top h1{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}}' +
  /* no celular o nome da área some do alto (a tela esconde) — a versão vai junto: lá ela está no fim do "opções" */
  '@media (max-width:600px){.top .wms-versao{display:none}}' +
  '</style>';

/* 02/12 — `opc.instrucoes`: a tela tem um quadro de 📖 Instruções (id="instrucoes") e quer o botão dele na barra, POR ÚLTIMO
   (o dono, do notebook: "📖 Instruções de Operação, esse botão, joga lá pra cima, por último ali… depois de Checkout
   Offline"). É um <button data-acao="instrucoes">: quem abre e fecha o quadro é a tela */
const BOTAO_INSTRUCOES = '<button type="button" data-acao="instrucoes" aria-controls="instrucoes" aria-expanded="false">📖 Instruções</button>';
/* 03/12 — `opc.desfazer`: a tela tem o quadro ↩️ Desfazer lançamento (id="painelDesfazer") e quer o botão dele na barra, antes
   das 📖 Instruções (o dono: "deixa um submenu dele pra acessar via dropdown q permita entrar e ver a última e outros
   lançamentos, desfazer tb"). Quem abre e fecha o quadro é a tela, como o das Instruções */
const BOTAO_DESFAZER = '<button type="button" data-acao="painel-desfazer" aria-controls="painelDesfazer" aria-expanded="false">↩️ Desfazer lançamento</button>';
/* 04/12 — `opc.sair`: o 🚪 Sair, POR ÚLTIMO na barra (e no fim da lista do "opções" no celular). O dono: "adiciona um
   botãozinho de Sair, do mapeamento. assim se eu atualizo algo, os funcionários conseguem deslogar se precisar, e logar
   pegando a versão atualizada no celular ou notebook". Quem sai é a tela (o servidor apaga o cookie — rotas-comuns ›
   /logout — e a página recarrega na tela de entrar).
   Na barra do notebook, SÓ A PORTA 🚪 enquanto o nome não cabe na linha do título: com o "Sair" escrito, a barra do
   estoquista descia pra linha de baixo a 1366 px (sobravam 54 px na linha) e o alto da tela crescia. O nome aparece na
   janela larga — a partir de 1440 px, ou 1600 px pra quem vê o ✅ Aprovar (um item a mais) — e sempre no "opções" do
   celular; o nome inteiro está no título e no leitor de tela */
const BOTAO_SAIR = '<button type="button" data-acao="sair" aria-label="Sair" title="Sair: a tela volta pra de entrar (entrando de novo, a versão mais nova)">🚪<span class="sair-rotulo"> Sair</span></button>';
function botaoSair(admin) { return BOTAO_SAIR.replace('<button type="button" data-acao="sair"', '<button type="button" data-acao="sair" data-rotulo="' + (admin ? 1600 : 1440) + '"'); }
/* 02/12 (2) — ↩️ DEVOLUÇÕES na barra, logo depois do 🛒 Checkout Offline (o dono: "adiciona 1 botão link rápido depois de
   checkout offline, pro Devoluções"). É outro serviço (abre em outra aba) e é SEMPRE o da empresa da tela — o estoquista
   só pode ver as Devoluções da empresa dele ("Girassol só Girassol, AMB só AMB, GOOD só GOOD"). Os endereços são os
   mesmos da barra de cima (public/comum/nav.js › itensDevolucoes), com a barra no fim. Empresa sem endereço aqui: sem link.
   04/12 — o ícone é a 📥 (a devolução que chega). O dono, com o menu do notebook: "o menu devoluções e o desfazer lançamento,
   no menu desktop, tão com o mesmo ícone. muda pra ficar diferente um do outro" — o ↩️ fica com o Desfazer, que usa ele em
   todo lugar da tela (o botão da posição, a lista, a caixa de confirmação) */
const DEV_HOST = 'https://good-devolucoes-x-marketplaces-x-nfsbling.onrender.com';
const DEVOLUCOES = {
  '/girassol-backup-offline': DEV_HOST + '/girassol/',
  '/good-checkout-offline': DEV_HOST + '/',
  '/amb-checkout-offline': DEV_HOST + '/amb/',
};
/* o item da barra que é só o ícone (o nome dele vai no aria-label e no title) */
const SO_ICONE = /^<a [^>]*aria-label="/;
function html(prefixo, atual, admin, opc) {
  const p = String(prefixo || '');
  if (!/^\/[a-z0-9-]+$/.test(p)) throw new Error('atalhos-galpao: prefixo inválido');
  const telas = TELAS.filter((t) => !t[3] || admin === true);
  const dev = Object.prototype.hasOwnProperty.call(DEVOLUCOES, p) ? DEVOLUCOES[p] : '';
  /* os itens de uma lista de telas (a da barra ou a do celular): as telas, o 📥 Devoluções depois do Checkout e os botões da tela */
  const itensDe = (lista, barra) => {
    const itens = lista.map(([id, rotulo, caminho, , onde]) => (id === atual
      ? '<span aria-current="page">' + rotulo + '</span>'
      : barra === true && onde === 'icone'
        ? '<a href="' + p + caminho + '" aria-label="' + rotulo.slice(rotulo.indexOf(' ') + 1) + '" title="' + rotulo + '">' + rotulo.slice(0, rotulo.indexOf(' ')) + '</a>'
        : '<a href="' + p + caminho + '">' + rotulo + '</a>'));
    if (dev) itens.splice(lista.findIndex((t) => t[0] === 'painel') + 1, 0, '<a href="' + dev + '" target="_blank" rel="noopener" data-fora="devolucoes">📥 Devoluções</a>');
    if (opc && opc.desfazer === true) itens.push(BOTAO_DESFAZER);
    if (opc && opc.instrucoes === true) itens.push(BOTAO_INSTRUCOES);
    if (opc && opc.sair === true) itens.push(botaoSair(admin === true));
    return itens;
  };
  const aqui = telas.find((t) => t[0] === atual);
  /* a divisória entre um item e outro (um tracinho vertical, só desenho). (21/12) A barra larga e o "opções" do celular têm as
     MESMAS telas — o dono: "Tinha q ter os mesmos comandos menus submenus celular e no desktop" (não há mais tela só do celular) */
  /* (13/12) entre dois itens só de ícone (o 📊 e a ⚙️), sem o tracinho: ficam juntos, e a barra não cresce à toa */
  const juntar = (itens) => itens.reduce((h, it, i) => h + (i === 0 || (SO_ICONE.test(it) && SO_ICONE.test(itens[i - 1])) ? '' : '<i aria-hidden="true"></i>') + it, '');
  return ESTILO + '<nav class="atalhos" data-barra="galpao" aria-label="Telas do galpão">' + juntar(itensDe(telas, true)) + '</nav>' +
    /* o botão do celular: o nome da tela em que se está (ou "Telas do galpão") + a lista das telas */
    /* (06/12, o dono: "o dropdown do menu só volta a ficar pequeno, recolhe, se eu bato o dedo em cima dele de novo … não tem como
       clicar fora e já sair?") aberto, o toque FORA dele fecha (o de dentro, num link, já vai pra tela). No atributo, não num
       <script>: a barra entra em todas as telas do WMS, e um script dela rodaria junto com o de cada uma */
    '<details class="atalhos-cel" data-barra="galpao" ontoggle="' + FECHA_FORA.replace(/>/g, '&gt;') + '"><summary><span>' + (aqui ? aqui[1] : '☰ Telas do galpão') + '</span><small>opções</small><b aria-hidden="true">▾</b></summary>' +
    '<div>' + itensDe(telas).join('') + '<small>WMS ' + VERSAO_TEXTO + '</small></div></details>';
}

module.exports = { html, TELAS, FECHA_FORA, AREA, BOTAO_INSTRUCOES, BOTAO_DESFAZER, BOTAO_SAIR, DEVOLUCOES, VERSAO_WMS, VERSAO_TEXTO, versaoId, porArea };
