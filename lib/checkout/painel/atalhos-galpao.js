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
/* 22/12 — O MENU EM GRUPOS, TUDO COM NOME (o dono, com o print da barra do admin: "dá uma geral também em banner superior, tem mta
   coisa, alguns só o GIF tem q ficar passando o mouse em cima … melhorar o layout geral pro usuário … tanto em celular, quanto em
   desktop. lembrando q tudo tem q ter em ambos"; e, vendo o desenho: "Top"). A barra tinha dez itens só de ícone (o nome só aparecia
   parando o mouse). Agora:
   · NOTEBOOK: o dia a dia com o nome escrito (📍 Mapeamento · 🚚 A guardar · 📦 Separar · ⬇️ Reposição), um "Mais ▾" com o que se usa
     menos (as caixas, os endereços, as medidas), o 🛒 Checkout e as 📥 Devoluções, e um "🔐 Admin ▾" só na página do admin;
   · CELULAR: a MESMA lista, no "opções", com um título em cada grupo (Dia a dia · Caixas · Galpão · Admin · Outros).
   As telas são as mesmas nos dois (GRUPOS diz onde cada uma fica e em que ordem); o estoquista não recebe NADA do grupo Admin — quem
   decide segue sendo o servidor, ao montar a página. */
const GRUPOS = [
  ['dia', 'Dia a dia', ['localizacao', 'guardar', 'separar', 'repor']],
  ['caixas', 'Caixas', ['caixas', 'codigos']],
  ['galpao', 'Galpão', ['enderecos', 'medidas']],
  ['admin', '🔐 Admin', ['galpao-aprovar', 'sem-cadastro', 'peso', 'relatorios', 'configuracoes', 'logins']],
  ['outros', 'Outros', ['painel']],
];
/* o nome curto na barra do notebook (no celular e dentro dos grupos, o nome inteiro) */
const CURTO = { localizacao: '📍 Mapeamento', separar: '📦 Separar', painel: '🛒 Checkout' };
const TELAS = [
  ['localizacao', '📍 Mapeamento de Estoque', '/localizacao'],
  ['separar', '📦 Separar pela posição', '/separar'],
  ['caixas', '🗃️ Caixa master pendente', '/localizacao-caixas'],   /* 05/12 (passo 3b) */
  ['codigos', '🔖 Caixas com código', '/localizacao-caixa-codigo'],   /* 10/12 (v144): a caixa master de tamanho diferente, com a etiqueta CXM- (LPN) */
  /* 07/12 (passo 4): as notas de entrada a guardar.
     21/12 — O MESMO MENU NO CELULAR E NO NOTEBOOK. O dono, do notebook, depois de emitir uma NF de devolução: "aonde tá o A guardar?" …
     "Achei so no celular. Tinha q ter os mesmos comandos menus submenus celular e no desktop". As telas que eram 'cel' (só no
     "opções" do celular; na barra larga, só quando era a tela em que se estava) — 📦 Separar, 🗃️ Caixa master pendente, 🔖 Caixas
     com código, 🚚 A guardar, ⬇️ Reposição e o 🔓 Logins abertos do admin — passam a 'icone': na barra larga, o ícone (o nome no
     title e no leitor de tela), como o 📏, o 📊 e a ⚙️; no celular, o nome inteiro, como antes */
  ['guardar', '🚚 A guardar', '/guardar'],
  ['repor', '⬇️ Reposição', '/localizacao-repor'],   /* 18/12 (passo 8b1d2 do norte do estoque): descer a caixa da reserva e abrir na casa */
  /* 15/12 — 📏 Medidas do galpão (o dono: "criar uma tela no sistema, q copie exatamente os porta paletes e estantes … e o funcionario
     clica em algum no mapa … onde ele preenche as medidas"): a equipe mede pelo celular — no "opções" do celular sempre. Na barra
     da tela larga, SÓ o ícone 📏 (o nome no title e no leitor de tela), como o 📊 e a ⚙️ — 15/12, o dono, do notebook: "cade o
     caminho no desktop? falei pra focar no layout, mas não precisava excluir a rota desktop" (antes, 'cel': a barra larga só
     mostrava a tela quando já se estava nela); o ícone não faz a barra descer pra 2ª linha */
  ['medidas', '📏 Medidas do galpão', '/galpao-medidas'],
  ['enderecos', '🏷️ Endereços', '/enderecos'],
  ['painel', '🛒 Checkout Offline', '/painel'],
  ['galpao-aprovar', '✅ Aprovar contagem', '/galpao-aprovar', 'admin'],
  ['peso', '⚖️ Peso e medida', '/peso-medida', 'admin'],   /* 24/12 — o que o estoquista informou do produto sem peso ou medida no Bling: conferir e mandar */
  ['sem-cadastro', '🚫 Sem cadastro no Bling', '/sem-cadastro', 'admin'],   /* 30/12 — o produto com peça no galpão que foi excluído no Bling */
  ['logins', '🔓 Logins abertos', '/logins-abertos', 'admin'],   /* 06/12 — o login único no celular: o admin libera o que ficou preso */
  /* 09/12 — as ⚙️ Configurações do WMS da empresa (o dono: "Deixa uma opção área de configurações. Pra ativar ou desativar o
     carrinho e caixas de picking"). Na barra da tela larga, 'icone': SÓ a engrenagem (o nome no title e no leitor de tela) — a
     barra do admin não cresce; no "opções" do celular, o nome inteiro */
  /* 13/12 — os 📊 Relatórios do WMS (o dono: "pense td q da pra bolar e entregar de relatorio e dados e apresentar nessa tela de
     relatórios"): só admin (somam o galpão todo e o custo); na barra da tela larga, só o ícone — como as ⚙️ Configurações */
  ['relatorios', '📊 Relatórios', '/galpao-relatorios', 'admin'],
  ['configuracoes', '⚙️ Configurações', '/galpao-configuracoes', 'admin'],
];
/* o estilo vai junto (as três telas têm CSS próprio; a classe é só desta barra) */
const ESTILO = '<style>' +
  /* a versão do WMS: miúda, embaixo do nome da área; no celular (onde o nome da área some) vai pro fim da lista do "opções" */
  '.top .wms-versao{display:block;font-size:11px;font-weight:600;line-height:1.25;color:#8f9bb5;white-space:nowrap}' +
  '.atalhos-cel[data-barra="galpao"]>div>small{padding:8px 12px 4px;font-size:12px;color:#8f9bb5;border-top:1px solid #273149;margin-top:3px}' +
  '.atalhos[data-barra="galpao"]{display:flex;align-items:center;gap:2px;margin:4px 0 8px;padding:4px;background:#141b2e;border:1px solid #273149;' +
  'border-radius:11px;flex-wrap:wrap}' +   /* (22/12) sem rolar de lado: o que não couber desce pra linha de baixo — e o quadro do grupo (Mais ▾, Admin ▾) não fica cortado */
  /* (22/12) os GRUPOS da barra: "Mais ▾" e "🔐 Admin ▾" — o botão e o quadro que abre embaixo dele */
  '.atalhos[data-barra="galpao"]>details{position:relative;flex:0 0 auto}' +
  '.atalhos[data-barra="galpao"]>details>summary{list-style:none;cursor:pointer;white-space:nowrap;font-size:14px;font-weight:600;line-height:1.2;padding:8px 14px;border-radius:8px;color:#c9d2e6}' +
  '.atalhos[data-barra="galpao"]>details>summary::-webkit-details-marker{display:none}' +
  '.atalhos[data-barra="galpao"]>details>summary:hover,.atalhos[data-barra="galpao"]>details>summary:focus-visible,.atalhos[data-barra="galpao"]>details[open]>summary{background:#1f2a44;color:#fff;outline:none}' +
  '.atalhos[data-barra="galpao"]>details[data-aqui]>summary{background:#f2b33d;color:#1a1406}' +
  '.atalhos[data-barra="galpao"]>details>div{position:absolute;top:calc(100% + 6px);left:0;z-index:70;min-width:230px;display:flex;flex-direction:column;gap:2px;padding:5px;' +
  'background:#141b2e;border:1px solid #f2b33d;border-radius:11px;box-shadow:0 14px 30px rgba(0,0,0,.55)}' +
  '.atalhos[data-barra="galpao"]>details[data-grupo="admin"]>div{left:auto;right:0}' +
  '.atalhos[data-barra="galpao"]>details>div>a,.atalhos[data-barra="galpao"]>details>div>span{display:block;white-space:nowrap;padding:9px 10px;border-radius:8px;font-size:14px;font-weight:600;text-decoration:none;color:#c9d2e6}' +
  '.atalhos[data-barra="galpao"]>details>div>a:hover,.atalhos[data-barra="galpao"]>details>div>a:focus-visible{background:#1f2a44;color:#fff;outline:none}' +
  '.atalhos[data-barra="galpao"]>details>div>[aria-current="page"]{background:#f2b33d;color:#1a1406}' +
  '.atalhos[data-barra="galpao"]>details>div>button{font:inherit;font-size:14px;font-weight:600;color:#c9d2e6;background:transparent;border:0;cursor:pointer;text-align:left;white-space:nowrap;padding:9px 10px;border-radius:8px}' +
  '.atalhos[data-barra="galpao"]>details>div>button:hover,.atalhos[data-barra="galpao"]>details>div>button:focus-visible,.atalhos[data-barra="galpao"]>details>div>button[aria-expanded="true"]{background:#1f2a44;color:#fff;outline:none}' +
  /* (22/12) as 📖 Instruções: na barra só com a janela larga; abaixo disso, dentro do "Mais ▾" */
  '.atalhos[data-barra="galpao"]>.m-largo{display:none}' +
  '@media (min-width:1500px){.atalhos[data-barra="galpao"]>button.m-largo{display:inline-block}.atalhos[data-barra="galpao"]>i.m-largo{display:block}.atalhos[data-barra="galpao"]>details>div>.m-estreito{display:none}}' +
  /* o título de cada grupo (no quadro da barra e na lista do celular) */
  '.atalhos[data-barra="galpao"]>details>div>em,.atalhos-cel[data-barra="galpao"]>div>em{font-style:normal;font-size:11px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#8f9bb5}' +
  '.atalhos[data-barra="galpao"]>details>div>em{padding:6px 10px 2px}' +
  '.atalhos-cel[data-barra="galpao"]>div>em{padding:9px 12px 3px;border-top:1px solid #273149;margin-top:3px}' +
  '.atalhos-cel[data-barra="galpao"]>div>em:first-child{border-top:0;margin-top:0}' +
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
  /* (22/12) o nome do 🚪 Sair sempre escrito (a barra agora desce pra linha de baixo em vez de esconder nome) */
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
  '.top>.atalhos[data-barra="galpao"]>a,.top>.atalhos[data-barra="galpao"]>span,.top>.atalhos[data-barra="galpao"]>button,.top>.atalhos[data-barra="galpao"]>details>summary{padding:6px 7px;font-size:13px}' +
  '.top>.atalhos[data-barra="galpao"]>i{margin:6px 1px}' +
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
function html(prefixo, atual, admin, opc) {
  const p = String(prefixo || '');
  if (!/^\/[a-z0-9-]+$/.test(p)) throw new Error('atalhos-galpao: prefixo inválido');
  /* 25/12 — o admin tem a BARRA DOS SISTEMAS por cima (public/comum/nav.js, a mesma do Checkout, do Dashboard e do DRE: "esses sites todos
     compartilhassem os mesmos botões … Todos levando pra todos lugares"): o 🛒 Checkout e as 📥 Devoluções saem DESTE menu pra ele, que ficaria com
     dois de cada. O estoquista não tem aquela barra: o menu dele segue com os dois */
  const telas = TELAS.filter((t) => (!t[3] || admin === true) && !(admin === true && t[0] === 'painel'));
  const dev = Object.prototype.hasOwnProperty.call(DEVOLUCOES, p) ? DEVOLUCOES[p] : '';
  const porId = {}; for (const t of telas) porId[t[0]] = t;
  const DEV = dev && admin !== true ? '<a href="' + dev + '" target="_blank" rel="noopener" data-fora="devolucoes">📥 Devoluções</a>' : '';
  /* uma tela: a em que se está fica acesa e sem link; `curto` = o nome curto da barra do notebook */
  const item = (id, curto) => { const t = porId[id]; if (!t) return ''; const rotulo = (curto && CURTO[id]) || t[1];
    return id === atual ? '<span aria-current="page">' + rotulo + '</span>' : '<a href="' + p + t[2] + '">' + rotulo + '</a>'; };
  /* os grupos com as telas que ESTA página tem (o do admin some inteiro pro estoquista: `telas` já veio filtrada) */
  const grupos = GRUPOS.map(([id, titulo, ids]) => ({ id, titulo, ids: ids.filter((x) => porId[x]) })).filter((g) => g.ids.length);
  const grupo = (id) => grupos.find((g) => g.id === id) || { id, titulo: '', ids: [] };
  /* toda tela está em UM grupo (tela nova sem grupo não some do menu calada: o módulo nem carrega) */
  for (const t of telas) if (!GRUPOS.some((g) => g[2].indexOf(t[0]) >= 0)) throw new Error('atalhos-galpao: a tela ' + t[0] + ' não está em nenhum grupo do menu (GRUPOS)');
  /* o ↩️ Desfazer lançamento: no notebook, dentro do "Mais ▾" (o dono, 03/12: "deixa um submenu dele pra acessar via dropdown") — com
     ele na barra, a do 📍 Mapeamento não cabia na linha do título a 1366 px; no celular, na lista, como sempre */
  const desfazer = opc && opc.desfazer === true ? BOTAO_DESFAZER : '';
  /* as 📖 Instruções: na barra quando a janela é larga (1500 px ou mais); no notebook comum, dentro do "Mais ▾" (Esta tela) — com elas
     na barra, a do 📍 Mapeamento não cabia na linha do título a 1366 px e a tela perdia uma linha inteira. O MESMO botão nos dois
     lugares (a classe diz qual aparece); no celular, na lista, como sempre */
  const instrucoes = opc && opc.instrucoes === true ? BOTAO_INSTRUCOES : '';
  const LARGO = (b) => b.replace('<button type="button" ', '<button type="button" class="m-largo" '), ESTREITO = (b) => b.replace('<button type="button" ', '<button type="button" class="m-estreito" ');
  const botoes = [];
  if (opc && opc.sair === true) botoes.push(botaoSair(admin === true));
  /* o grupo que abre na barra (Mais ▾, 🔐 Admin ▾): com a tela em que se está lá dentro, o botão fica aceso e leva o nome dela */
  const abre = (nome, rotulo, gs, extra, soEstreito) => {
    const ids = [].concat(...gs.map((g) => g.ids));
    if (!ids.length && !extra) return '';
    const aqui = ids.indexOf(atual) >= 0;
    /* (o toque num item de dentro fecha o quadro: o link vai pra tela; o botão abre o quadro dele na própria tela) */
    return '<details data-grupo="' + nome + '"' + (aqui ? ' data-aqui="1"' : '') + ' ontoggle="' + FECHA_FORA.replace(/>/g, '&gt;') + '" onclick="if(event.target.closest(\'a,button\'))this.open=false"><summary>' + (aqui ? porId[atual][1] : rotulo) + ' ▾</summary><div>' +
      gs.map((g) => (gs.length > 1 || extra ? '<em>' + g.titulo + '</em>' : '') + g.ids.map((x) => item(x)).join('')).join('') + (extra ? '<em' + (soEstreito ? ' class="m-estreito"' : '') + '>Esta tela</em>' + extra : '') + '</div></details>';
  };
  const barra = [].concat(grupo('dia').ids.map((x) => item(x, true)), [abre('mais', 'Mais', [grupo('caixas'), grupo('galpao')].filter((g) => g.ids.length), desfazer + (instrucoes ? ESTREITO(instrucoes) : ''), !desfazer)],
    grupo('outros').ids.map((x) => item(x, true)), [DEV, abre('admin', '🔐 Admin', [grupo('admin')].filter((g) => g.ids.length))], instrucoes ? [LARGO(instrucoes)] : [], botoes).filter(Boolean);
  /* a lista do celular: os MESMOS grupos, um título em cada (o dono: "tudo tem q ter em ambos"); o 📥 Devoluções e os botões da tela no "Outros" */
  const lista = ['dia', 'caixas', 'galpao', 'admin'].map(grupo).filter((g) => g.ids.length).map((g) => '<em>' + g.titulo + '</em>' + g.ids.map((x) => item(x)).join('')).join('') +
    ((fim) => (fim ? '<em>' + (admin === true ? 'Esta tela' : 'Outros') + '</em>' + fim : ''))(grupo('outros').ids.map((x) => item(x)).join('') + DEV + desfazer + instrucoes + botoes.join(''));
  const aqui = telas.find((t) => t[0] === atual);
  /* a divisória entre um item e outro (um tracinho vertical, só desenho) */
  /* (o tracinho do item que só aparece na janela larga some com ele) */
  const juntar = (itens) => itens.reduce((h, it, i) => h + (i === 0 ? '' : '<i aria-hidden="true"' + (/^<button type="button" class="m-largo"/.test(it) ? ' class="m-largo"' : '') + '></i>') + it, '');
  return ESTILO + '<nav class="atalhos" data-barra="galpao" aria-label="Telas do galpão">' + juntar(barra) + '</nav>' +
    /* o botão do celular: o nome da tela em que se está (ou "Telas do galpão") + a lista das telas */
    /* (06/12, o dono: "o dropdown do menu só volta a ficar pequeno, recolhe, se eu bato o dedo em cima dele de novo … não tem como
       clicar fora e já sair?") aberto, o toque FORA dele fecha (o de dentro, num link, já vai pra tela). No atributo, não num
       <script>: a barra entra em todas as telas do WMS, e um script dela rodaria junto com o de cada uma */
    '<details class="atalhos-cel" data-barra="galpao" ontoggle="' + FECHA_FORA.replace(/>/g, '&gt;') + '"><summary><span>' + (aqui ? aqui[1] : '☰ Telas do galpão') + '</span><small>opções</small><b aria-hidden="true">▾</b></summary>' +
    '<div>' + lista + '<small>WMS ' + VERSAO_TEXTO + '</small></div></details>' + (admin === true ? require('../barra-dos-sistemas').script() : '');
}

module.exports = { html, TELAS, GRUPOS, FECHA_FORA, AREA, BOTAO_INSTRUCOES, BOTAO_DESFAZER, BOTAO_SAIR, DEVOLUCOES, VERSAO_WMS, VERSAO_TEXTO, versaoId, porArea };
