'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   ENDEREÇOS DO GALPÃO — a TELA, peça única (30/11/2026). Modelo lib/checkout/painel/enderecos.html com a MARCA do painel
   da empresa (LOGO, PREFIXO, NOME), como a contagem. O desenho da etiqueta (etiqueta-endereco.js) entra INTEIRO no lugar
   do marcador ETIQUETA_JS, o do mapa do galpão (mapa-galpao.js, 01/12) no lugar do MAPA_JS e o que escreve o PDF das
   etiquetas (pdf-etiquetas.js, 01/12) no lugar do PDF_JS: o mesmo arquivo que os testes carregam no Node é o que o
   navegador roda. O desenho da planta clicável (planta-galpao.html, gerado por
   scripts/gerar-planta-tela.js) entra no lugar de PLANTA.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
/* 02/12 — a aba ✏️ Planta (só admin): o botão da aba e o quadro (as funções estão em enderecos.html — sem o quadro, não fazem nada).
   03/12 — "✏️ Editar planta" (no celular, "Editar"): "Planta" sozinho parecia mais um mapa (o dono: "tem o mapa, q eh o mapa, e
   tem a planta como mapa também") */
const ABA_PLANTA = '<button type="button" role="tab" data-aba="editar" aria-selected="false" onclick="verAba(\'editar\')"><i aria-hidden="true">✏️</i> <span class="so-largo">Editar planta</span><span class="so-cel">Editar</span></button>';
/* 22/12 — CADA COISA NUMA CAIXINHA (o dono, com o print da aba: "ta péssimo esse layout … impossível saber. … cada coisa numa
   caixinha, delimitado"). A aba era uma coluna só, com tudo emendado (as medidas, o defeito do prédio, a lista colada, o prédio novo,
   a bancada). Agora são QUATRO quadros com título e o que cada um faz: ① um prédio (medidas, chapa e defeito DELE) · ② área de
   defeito em várias posições (a lista colada, sempre aberta) · ③ prédio novo · ④ bancada e doca. No notebook, dois por linha; no
   celular, um embaixo do outro. Os ids e as funções são os mesmos de antes. */
const CARTA_PLANTA = [
  '<div class="carta" id="cartaEditar" data-painel="editar" hidden>',
  '    <h2>✏️ Mudar a planta do galpão <small>(só o admin)</small></h2>',
  '    <div class="dica">Mudou a estrutura no galpão? Acerte aqui: o mapa, a impressão e o WMS passam a usar na hora.</div>',
  '    <div id="msgEditar" class="msg"></div>',
  '    <div class="ep-quadros">',
  /* ① UM PRÉDIO: as medidas, a chapa e a área de defeito dele */
  '    <section class="ep-q"><h3>① 🏢 Um prédio <small>medidas, chapa e defeito dele</small></h3>',
  '      <div class="grade">',
  '        <label class="larga">Prédio<select id="ePredio" onchange="editarEscolheu()"></select></label>',
  '        <label>Níveis<select id="eNiveis"></select></label>',
  '        <label>Paletes (ou lugares) por nível<select id="eAptos"></select></label>',
  '      </div>',
  '      <div id="eAgora" class="msg"></div>',
  '      <div class="acoes"><button id="btESalvar" class="principal" onclick="plantaSalvar()" disabled>💾 Salvar as medidas</button>',
  '        <button id="btETirar" onclick="plantaTirar()" hidden>🗑️ Tirar este prédio</button></div>',
  '      <div class="ep-nota">Depois de mudar as medidas, imprima as etiquetas do prédio na aba 🗺️ Mapa. O que estiver contado numa posição que sumir continua no WMS, no card do prédio, pra mover.</div>',
  /* 03/12 — os NÍVEIS EM CHAPA do porta-palete escolhido (o dono: "de marcar um porta paletes, escolhendo se algum nível dele
     é uma chapa de madeira sendo tudo 01"): uma caixinha por nível; só aparece no porta-palete de 2 paletes ou mais */
  '      <div id="eChapas" hidden><div class="msg">🪵 Nível em <b>chapa</b> (uma chapa de madeira no nível inteiro: vira um lugar só, o apartamento 01). Marque o nível:</div>',
  '        <div id="eChapasNiveis" class="acoes"></div></div>',
  /* 02/12 — a ÁREA DE DEFEITO do prédio escolhido (o que é contado nela fica fora do estoque bom na aprovação) */
  '      <div class="ep-sub"><label class="chk"><input type="checkbox" id="eDefeito" onchange="plantaDefeito()" disabled> <span>🛠️ este prédio <b>inteiro</b> é <b>área de defeito</b></span></label>',
  /* 05/12 — ou só ALGUMAS POSIÇÕES do prédio (o dono: "editar e criar uma área ou posições em um prédio específicas, pra
     tornar espaço de defeito"): a grade do prédio, de cima pra baixo; cada posição liga e desliga num toque */
  '        <div id="ePosDef" hidden><div id="ePosDefDica" class="msg"></div><div id="ePosDefGrade" class="pos-def"></div></div></div>',
  '    </section>',
  /* ② ÁREA DE DEFEITO EM VÁRIAS POSIÇÕES
     22/12 — VÁRIAS POSIÇÕES DE UMA VEZ (o dono mandou a lista de 24 endereços que o estoquista escreveu: "adiciona essas áreas
     como defeito"): cola a lista como veio (do WhatsApp, com LOC-, com ou sem traço) e marca todas; cada posição passa pela
     mesma conferência de sempre (só vazia) e o resultado diz uma por uma o que não deu */
  '    <section class="ep-q" id="eVarias"><h3>② 🛠️ Área de defeito <small>várias posições de uma vez</small></h3>',
  '      <div id="eDefeitos" class="msg"></div>',
  '      <label class="ep-rot" for="eVariasTxt">Cole a lista de posições (como veio: do WhatsApp, com LOC-, com ou sem traço)</label>',
  '      <textarea id="eVariasTxt" rows="4" placeholder="LOC-A-06-01-01, LOC-A170302, B-19-03-01…" oninput="plantaVariasMudou()"></textarea>',
  '      <div class="acoes"><button id="btVarias" class="principal" onclick="plantaDefeitoVarias()" disabled>🛠️ Marcar como área de defeito</button><span id="eVariasQtd"></span></div>',
  '      <div class="ep-nota">Só marca a posição vazia. A que tiver produto contado fica de fora, com o motivo, e continua no campo.</div>',
  '      <div id="eVariasRes" class="msg"></div>',
  '    </section>',
  /* ③ PRÉDIO NOVO */
  '    <section class="ep-q"><h3>③ ＋ Prédio novo <small>no fim de um lado da rua</small></h3>',
  '      <div class="grade">',
  '        <label>Rua<select id="nRua" onchange="novoMudou()"></select></label>',
  '        <label>Lado<select id="nLado" onchange="novoMudou()"><option value="impar">ímpar (esquerda de quem entra)</option><option value="par">par (direita de quem entra)</option></select></label>',
  '        <label>Níveis<select id="nNiveis"></select></label>',
  '        <label>Paletes (ou lugares) por nível<select id="nAptos"></select></label>',
  '      </div>',
  '      <div id="nQual" class="msg"></div>',
  '      <div class="acoes"><button id="btNovo" onclick="plantaNovo()">＋ Acrescentar o prédio</button></div>',
  '      <div class="ep-nota">O prédio acrescentado aparece embaixo do desenho da planta (o desenho é refeito depois).</div>',
  '    </section>',
  /* ④ 20/12 (passo 6e2a do norte do estoque, D1) — a 🧰 BANCADA de embalagem e a 🚚 DOCA de entrada: o admin toca no desenho
     onde cada uma fica (uma vez). É daí que sai a distância de cada posição (6e2b) */
  '    <section class="ep-q"><h3>④ 🧰 Bancada e 🚚 doca <small>de onde sai a distância</small></h3>',
  '      <div class="ep-nota">Onde ficam a bancada de embalagem e a doca de entrada. Marque uma vez no desenho: é de lá que sai a distância de cada posição, pra casa ficar perto.</div>',
  '      <div id="eMarcos" class="msg"></div>',
  '      <div class="acoes"><button id="btMarcoBancada" onclick="marcoComecar(\'bancada\')">🧰 Marcar a bancada</button><button id="btMarcoBancadaTirar" class="pequeno" onclick="marcoTirar(\'bancada\')" hidden>tirar</button>',
  '        <button id="btMarcoDoca" onclick="marcoComecar(\'doca\')">🚚 Marcar a doca</button><button id="btMarcoDocaTirar" class="pequeno" onclick="marcoTirar(\'doca\')" hidden>tirar</button></div>',
  '    </section>',
  '    </div>',
  '    <div id="eUltima" class="msg"></div>',
  '  </div>',
].join('\n');
/* 08/12 — o cadastro dos 🛒 carrinhos de picking (passo 7a), na aba 🛒 Carrinhos — só na página do admin */
const CARTA_CARRINHOS = [
  '<h3>＋ Cadastrar ou mudar um carrinho</h3>',
  '    <div class="grade">',
  '      <label>Carrinho nº<select id="cNum" onchange="carPreencher()">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => '<option value="' + n + '">' + n + '</option>').join('') + '</select></label>',
  '      <label>Quantas caixas<input id="cCaixas" type="number" min="1" max="60" inputmode="numeric" placeholder="1 a 60" oninput="carLugares()"></label>',
  '      <label>Nome (opcional)<input id="cNome" maxlength="30" placeholder="ex.: carrinho azul"></label>',
  '    </div>',
  /* 09/12 — o 1º passo das ONDAS (docs/NORTE-WMS.md): o de volumosos, as ruas em que ele entra e a medida de cada lugar */
  '    <div class="marcas"><label><input type="checkbox" id="cVolumosos"> Só pra itens volumosos</label></div>',
  '    <div class="car-bloco"><div class="car-tit">Ruas em que ele entra</div><div id="cRuas" class="marcas car-ruas"></div></div>',
  '    <div class="car-bloco"><div class="car-tit">Medida de cada lugar, em cm: largura × altura × profundidade</div>',
  '      <div class="car-lugar car-todos"><span>Todos</span><input id="cTodosL" inputmode="decimal" aria-label="largura de todos">×<input id="cTodosA" inputmode="decimal" aria-label="altura de todos">×<input id="cTodosP" inputmode="decimal" aria-label="profundidade de todos"></div>',
  '      <div class="car-aplicar"><button onclick="carMedidasTodos()">Aplicar a todos os lugares</button></div>',
  '      <div id="cMedidas"></div></div>',
  '    <div class="acoes"><button class="principal" onclick="carSalvar()">💾 Salvar</button><button onclick="carTirar()">🗑️ Tirar</button></div>',
  '    <div id="msgCarAdmin" class="msg"></div>',
].join('\n');
/* 10/12 (WMS v143) — gerar os códigos das caixas master (LPN — lib/galpao-lpn): quantas etiquetas, e já imprime. (v147) Na página
   de todos — o dono: "é bom ele conseguir imprimir essas etiquetas de cx master, pq ele q tá na operação, ele q vai medir" */
const CARTA_LPN = [
  '<h3>＋ Gerar códigos novos</h3>',
  '    <div class="acoes"><label>Quantas etiquetas<input id="cxmQuantas" type="number" min="1" max="' + require('../../galpao-lpn').MAX_LOTE + '" inputmode="numeric" value="10"></label>' +
  '<button class="principal" id="btCxmGerar" onclick="cxmGerar(this)">📦 Gerar e imprimir</button></div>',
  '    <div id="msgCxmAdmin" class="msg"></div>',
].join('\n');
let _modelo = null, _etiqueta = null, _mapa = null, _planta = null, _pdf = null;
/* `opcoes.admin`: quem pediu a página é admin (o ✅ Aprovar entra nos atalhos) — quem decide é a rota, pela sessão */
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('enderecos: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'enderecos.html'), 'utf8');
  if (_etiqueta == null) _etiqueta = fs.readFileSync(path.join(__dirname, 'etiqueta-endereco.js'), 'utf8');
  if (_mapa == null) _mapa = fs.readFileSync(path.join(__dirname, 'mapa-galpao.js'), 'utf8');
  if (_planta == null) _planta = fs.readFileSync(path.join(__dirname, 'planta-galpao.html'), 'utf8');
  if (_pdf == null) _pdf = fs.readFileSync(path.join(__dirname, 'pdf-etiquetas.js'), 'utf8');
  if (/<\/script/i.test(_etiqueta)) throw new Error('enderecos: o desenho da etiqueta fecharia o <script> da tela');
  if (/<\/script/i.test(_mapa)) throw new Error('enderecos: o mapa do galpão fecharia o <script> da tela');
  if (/<\/script/i.test(_pdf)) throw new Error('enderecos: o PDF das etiquetas fecharia o <script> da tela');
  if (/<\/?script|\{\{/i.test(_planta)) throw new Error('enderecos: o desenho da planta tem <script> ou marcador');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = html.split('{{PLANTA}}').join(require('./mapa-galpao').esticavel(_planta));   /* o desenho do galpão (01/12), gerado por scripts/gerar-planta-tela.js; pode esticar pros lados (--ex) */
  html = require('./atalhos-galpao').porArea(html);   /* o nome da área (01/12 (8)): no <title> e em cima do nome da tela — com a versão do WMS embaixo (02/12) */
  /* 02/12: a aba ✏️ Planta (mudar o galpão pela tela) só vai na página do ADMIN — quem decide é a rota, pela sessão (e a
     rota da mudança confere de novo) */
  const admin = !!(opcoes && opcoes.admin);
  html = html.split('{{ABA_PLANTA}}').join(admin ? ABA_PLANTA : '').split('{{CARTA_PLANTA}}').join(admin ? CARTA_PLANTA : '');
  html = html.split('{{CARTA_CARRINHOS}}').join(admin ? CARTA_CARRINHOS : '').split('{{CARTA_LPN}}').join(CARTA_LPN);   /* (10/12, v143: gerar códigos de caixa master, só o admin) */   /* 08/12: cadastrar os carrinhos, só o admin (a rota confere de novo) */
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'enderecos', !!(opcoes && opcoes.admin), { instrucoes: true }));   /* 02/12: o 📖 Instruções na barra, como no Mapeamento */
  html = html.split('/*{{ETIQUETA_JS}}*/').join(_etiqueta);   /* o marcador fica num comentário: o modelo é JS válido pro detector de órfãos */
  html = html.split('/*{{MAPA_JS}}*/').join(_mapa);
  html = html.split('/*{{PDF_JS}}*/').join(_pdf);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('enderecos: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
