/* ESTEIRA — SINCRONIZAR ESTOQUE (Toolbox 2.1.41, 25/12/2026). O dono: "sabe o q tá faltando na nossa esteira? O sincronizar estoque …
   Estoque esse que quem manda pro Bling é o WMS … se de repente algum marketplace precisar de sincronização de estoques, já ter um
   botão na nossa esteira".

   Faz, loja por loja, o que ele faz à mão em "Sincronizar estoque do sistema na loja virtual": abre a janela do Bling, escolhe a loja e o
   depósito "Geral" e confirma. Quem monta o pedido é o PRÓPRIO Bling (os campos abaixo são os dos prints dele de 25/12) — nada é
   inventado aqui, e a quantidade é sempre a que está no Bling.
     · SEM o depósito "Geral" na janela, ABORTA a loja: o padrão do Bling é "Todos os Depósitos", que somaria DEFEITOS e FULL Filial e
       venderia o que não existe no galpão;
     · janela travada pelo Bling, ou loja que pede outro dado (vários depósitos, id do estoque): para e diz, não confirma às cegas;
     · a sincronização do Bling é em segundo plano: aqui fica "ENVIADO", nunca "sincronizado" — o resultado sai no quadro
       "Processo concluído" do Bling, no canto da tela.
   `amb` traz os ajudantes da Esteira; o scripts/teste-toolbox-esteira-estoque.js roda a peça de verdade. */
(function (raiz) {
  'use strict';
  var BOTAO = '#sincEstoqueLojasVirtuais', LOJAS = '#listaLojasAtivasGeneralStock', DEPOSITO = '#listaDeposistosStock';

  /* a parte da janela que impede de confirmar: '' ou o motivo */
  function impedimento(a) {
    var trava = a.doc.querySelector('#stockMassSyncLockAlert');
    if (trava && a.visivel(trava)) return 'o Bling travou a sincronização: ' + (a.txt(trava) || 'há outra em andamento').slice(0, 200);
    var varios = a.doc.querySelector('#accordion-multiple-warehouses-stock'), id = a.doc.querySelector('#divIdEstoque');
    if ((varios && a.visivel(varios)) || (id && a.visivel(id))) return 'esta loja pede mais um dado na janela do Bling (depósitos ou id do estoque). Faça essa por lá';
    return '';
  }
  function fechar(a) {
    var d = aberta(a); if (!d) return;
    var b = a.botao(d, 'cancelar') || d.querySelector('.ui-dialog-titlebar-close'); if (b) b.click();
  }

  /* a janela do Bling fecha deslizando: sem a classe "open" (os prints dele) ela já está fechada, mesmo ainda ocupando lugar na tela */
  function aberta(a) { var d = a.dialogoCom(LOJAS); return d && (!d.classList.contains('slideIn') || d.classList.contains('open')) ? d : null; }

  /* escolhe a loja e o depósito Geral na janela aberta. O Bling busca as lojas a cada abertura e pode refazer a lista por cima do que já foi
     escolhido: por isso relê os campos e tenta de novo → { d, lojas, dep, loja, geral } */
  async function escolher(nome, a) {
    for (var vez = 0; vez < 3; vez++) {
      var lojas = await a.esperarPor(function () { var s = a.doc.querySelector(LOJAS); return aberta(a) && s && a.visivel(s) && s.options.length > 1 ? s : null; }, 20000, 'a janela de sincronizar estoque abrir');
      var loja = a.resolverLoja(lojas, nome);
      if (!loja) { if (vez < 2) { await a.espera(1200); continue; } throw new Error('a loja "' + nome + '" não aparece na janela de sincronizar estoque'); }
      a.setSelect(lojas, loja);
      await a.espera(1200);   /* a loja escolhida pode mostrar outros campos (a Shopee consulta os parâmetros dela) */
      var motivo = impedimento(a); if (motivo) throw new Error(motivo);
      var dep = a.doc.querySelector(DEPOSITO), geral = dep && a.visivel(dep) ? a.resolverDeposito(dep) : null;
      if (!geral) throw new Error('o depósito "Geral" não aparece na janela: não enviei, pra não mandar o estoque de outro depósito');
      a.setSelect(dep, geral);
      await a.espera(500);
      if (a.doc.querySelector(LOJAS) === lojas && a.doc.querySelector(DEPOSITO) === dep && lojas.value === loja && dep.value === geral) return;
    }
    throw new Error('a janela do Bling não guardou a loja e o depósito escolhidos');
  }

  /* envia o estoque dos produtos marcados pra UMA loja → Promise; lança com o motivo (e fecha a janela) quando não confirmou */
  async function esteiraEnviarEstoque(nome, a) {
    var abrir = a.doc.querySelector(BOTAO);
    if (!abrir) throw new Error('o botão "Sincronizar estoque do sistema na loja virtual" não está nesta tela');
    try {
      abrir.click();
      await escolher(nome, a);
      var motivo = impedimento(a); if (motivo) throw new Error(motivo);
      var d = aberta(a), ok = d && a.botao(d, 'sincronizar estoque');
      if (!ok) throw new Error('o botão "Sincronizar estoque" não está na janela');
      if (a.parar()) throw new Error('interrompido');
      ok.click();
    } catch (e) { fechar(a); throw e; }
    try { await a.esperarPor(function () { return !aberta(a); }, 60000, 'fechar'); }
    catch (e) { var m = impedimento(a); fechar(a); throw new Error('confirmei, mas a janela do Bling não fechou' + (m ? ' (' + m + ')' : '') + ': confira no quadro "Processo" do Bling se foi'); }
  }

  raiz.esteiraEnviarEstoque = esteiraEnviarEstoque;
  if (typeof module !== 'undefined' && module.exports) module.exports = { esteiraEnviarEstoque: esteiraEnviarEstoque };
})(typeof window !== 'undefined' ? window : globalThis);
