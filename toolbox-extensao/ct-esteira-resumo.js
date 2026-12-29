/* ESTEIRA — O RESUMO DA EXPORTAÇÃO E O RELATÓRIO (Toolbox 2.1.66, 29/12/2026), tirado do ct-esteira.js, que tinha passado de 4.000 linhas (o teto da casa é ~3.000; Codex A343).
   O que foi, o que deu erro e por quê, loja por loja, no quadro e no arquivo que a pessoa baixa. `d` traz o log, o botão flutuante, a versão e os
   resultados da rodada (na hora, que a lista recomeça a cada uma). */
(function (raiz) {
  'use strict';

  function criarEsteiraResumo(d) {
  var log = d.log, atualizarPill = d.atualizarPill;

  function listaCurta(arr, max) {
    arr = arr || [];
    max = max || 10;
    if (!arr.length) return '';
    if (arr.length <= max) return arr.join(', ');
    return arr.slice(0, max).join(', ') + ' +' + (arr.length - max);
  }

  function resumoFinal() {
    var ok = 0, parcial = 0, erro = 0, pulado = 0;
    d.resultados().forEach(function (r) {
      if (r.status === 'OK') ok++;
      else if (r.status === 'PARCIAL') parcial++;
      else if (r.status === 'PULADO') pulado++;
      else erro++;
    });

    log('');
    log('========== RESUMO FINAL ==========');
    d.resultados().forEach(function (r) {
      if (r.status === 'OK') {
        var lista = listaCurta(r.skusEnviados);
        log('\u2714 ' + r.marketplace + ' \u2014 ' + r.sucesso + ' SKU(s) exportado(s) com sucesso' + (lista ? ': ' + lista : ''), 'ok');
      } else if (r.status === 'PULADO') {
        log('\u2298 ' + r.marketplace + ' \u2014 pulado (nenhum SKU com vinculo multiloja)', 'aviso');
      } else if (r.status === 'FALHA') {
        log('\u2716 ' + r.marketplace + ' \u2014 falha da esteira: ' + String(r.detalhe || '').slice(0, 140), 'erro');
      } else {
        var tipo = r.status === 'PARCIAL' ? 'aviso' : 'erro';
        var icone = r.status === 'PARCIAL' ? '\u26A0' : '\u2716';
        log(icone + ' ' + r.marketplace + ' \u2014 ' + r.sucesso + ' com sucesso, ' + r.erro + ' com erro:', tipo);
        var itens = r.itensErro || [];
        if (itens.length) {
          itens.forEach(function (it) {
            log('     \u2716 ' + it.sku + ': ' + it.motivo, 'detalhe');
          });
          if (r.sucesso > 0 && (r.skusEnviados || []).length) {
            var comErro = {};
            itens.forEach(function (it) { comErro[it.sku] = true; });
            var okSkus = r.skusEnviados.filter(function (s) { return !comErro[s]; });
            if (okSkus.length) log('     \u2714 com sucesso: ' + listaCurta(okSkus), 'ok');
          }
        } else if (r.detalheLimpo) {
          log('     ' + r.detalheLimpo, 'detalhe');
        }
        if (r.detalhe) {
          log('     texto completo: ' + r.detalhe, 'bruto');
        }
      }
    });
    log('==================================');
    log('Totais: ' + ok + ' ok \u00b7 ' + parcial + ' parcial \u00b7 ' + erro + ' com erro \u00b7 ' + pulado + ' pulado(s)', erro + parcial > 0 ? 'aviso' : 'ok');
    atualizarPill(erro + parcial > 0 ? '\u26A0 Esteira: ' + ok + ' ok, ' + (erro + parcial) + ' com erro' : '\u2713 Esteira: tudo ok');
  }

  function baixarRelatorio() {
    var pacote = {
      versao: d.versao,
      geradoEm: new Date().toISOString(),
      url: location.href,
      resultados: d.resultados()
    };
    var blob = new Blob([JSON.stringify(pacote, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'esteira-relatorio-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  return { resumoFinal: resumoFinal, baixarRelatorio: baixarRelatorio };
  }

  raiz.criarEsteiraResumo = criarEsteiraResumo;
  if (typeof module !== 'undefined' && module.exports) module.exports = { criarEsteiraResumo: criarEsteiraResumo };
})(typeof window !== 'undefined' ? window : globalThis);
