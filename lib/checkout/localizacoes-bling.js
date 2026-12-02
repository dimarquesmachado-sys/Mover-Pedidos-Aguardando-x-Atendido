'use strict';
/* ───────────────────────────────────────────────────────────────────────────────
   A RELAÇÃO DAS LOCALIZAÇÕES DO BLING (02/12/2026) — a foto do campo "localização" de cada produto, pra planilha.

   O dono: "no checkout offline tem lá buscar produto… aparece o produto e podemos imprimir a etiqueta dele ou escrever e
   alterar a localização, que reflete então no Bling. Você consegue me entregar uma relação das localizações todas, e
   seus respectivos produtos? Ou produto a produto e todas as localizações dele" e "a ideia é essa: vamos pegar o que tem
   no Bling hoje e depois fazer um de-para, porque o estoque antes do WMS tinha outro formato de endereçamento".

   A localização mora no cadastro de CADA produto no Bling e só vem no DETALHE dele (a listagem não traz) — ler todas
   custa uma chamada por produto. Quem já faz essa volta é a indexação PROFUNDA do catálogo
   (lib/checkout/ciclo-empresa › indexarCatalogoCompleto, `?profundo=1`, que o dono dispara com o galpão parado): ela
   passa a guardar aqui, por empresa, o que leu. Daí pra frente a planilha sai na hora, sem Bling:
     · toda localização gravada pelo painel/WMS (rotas-separacao › gravarLocalizacao) atualiza a foto na mesma hora;
     · o que for mudado direto na tela do Bling só entra na próxima varredura — a planilha diz de quando é a foto.

   O arquivo (na pasta de cache da empresa, ao lado do log das localizações):
     { feito_em: ISO, sem_detalhe: n, itens: { '<SKU EM MAIÚSCULA>': { sku, nome, ean, loc, kit, visto_em? } } }
   A varredura só publica quando TERMINA (a mesma regra do índice: foto parcial engana).

   criar({ arquivo, readJson, writeJson, agora? }) → {
     gravarFoto(lista, { sem_detalhe }) → { ok, total }   lista = [{ sku, nome, ean, loc, kit }]  (substitui a foto inteira)
     anotar(sku, loc)  → true | false             depois de gravar no Bling pelo painel; sem foto ainda, não cria uma
     resumo()          → { tem, feito_em, total, com_local, sem_local, locais, sem_detalhe }
     linhas(por)       → [[…colunas]]             por = 'local' (cada localização e os produtos dela) | 'produto'
     csv(por)          → o texto da planilha (CSV com ; pro Excel em português, com BOM)
   }
   arquivoAoLadoDe(LOC_LOG_FILE) → o caminho do arquivo (quem grava e quem lê derivam do mesmo lugar)
   ─────────────────────────────────────────────────────────────────────────────── */
const path = require('path');

const NOME = 'localizacoes-bling.json';
const MAX_ITENS = 60000, MAX_TEXTO = 300;
const SEM_LOCAL = '(sem localização)';

function arquivoAoLadoDe(outro) { return path.join(path.dirname(String(outro)), NOME); }
function chave(sku) { return String(sku == null ? '' : sku).trim().toUpperCase(); }
function texto(v) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, MAX_TEXTO); }

/* a ordem "de gente": A-2 antes de A-10; sem diferença de maiúscula */
const ORDEM = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

/* uma célula do CSV: sempre entre aspas; o que o Excel leria como FÓRMULA (=, +, -, @ no começo — nome de produto e
   localização são texto digitado) ganha um apóstrofo na frente e vira texto */
function celula(v) {
  let s = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function criar(opc) {
  const o = opc || {};
  for (const n of ['arquivo', 'readJson', 'writeJson']) if (!o[n]) throw new Error('localizacoes-bling: falta ' + n);
  const agora = o.agora || (() => Date.now());

  function ler() {
    const d = o.readJson(o.arquivo, null);
    if (!d || typeof d !== 'object' || !d.feito_em || !d.itens || typeof d.itens !== 'object' || Array.isArray(d.itens)) return null;
    return d;
  }
  function itensDe(d) {
    return Object.keys(d.itens).map((k) => d.itens[k]).filter((it) => it && typeof it === 'object' && chave(it.sku));
  }

  function gravarFoto(lista, extra) {
    if (!Array.isArray(lista)) return { ok: false, erro: 'lista inválida' };
    const itens = Object.create(null);
    let total = 0;
    for (const x of lista) {
      const k = x && chave(x.sku);
      if (!k || itens[k] || total >= MAX_ITENS) continue;
      itens[k] = { sku: texto(x.sku), nome: texto(x.nome), ean: texto(x.ean), loc: texto(x.loc), kit: x.kit === true };
      total++;
    }
    /* `sem_detalhe`: quantos produtos o Bling não devolveu na varredura (ficam FORA da relação — a planilha avisa) */
    const faltou = Math.max(0, Math.floor(Number(extra && extra.sem_detalhe) || 0));
    o.writeJson(o.arquivo, { feito_em: new Date(agora()).toISOString(), sem_detalhe: faltou, itens });
    return { ok: true, total };
  }

  /* a localização que o painel acabou de gravar no Bling: a foto acompanha. Produto que a varredura não viu entra (o
     Bling acabou de aceitar a gravação dele). Sem foto nenhuma ainda, não inventa uma — a planilha diria "é isto que tem
     no Bling" com meia dúzia de produtos */
  function anotar(sku, loc) {
    const k = chave(sku);
    if (!k) return false;
    const d = ler();
    if (!d) return false;
    const ja = Object.prototype.hasOwnProperty.call(d.itens, k) ? d.itens[k] : null;
    if (!ja && Object.keys(d.itens).length >= MAX_ITENS) return false;
    d.itens[k] = Object.assign({ sku: texto(sku), nome: '', ean: '', kit: false }, ja || {}, { loc: texto(loc), visto_em: new Date(agora()).toISOString() });
    o.writeJson(o.arquivo, d);
    return true;
  }

  /* 02/12 — o WMS grava no Bling TODAS as posições do produto num texto só, separadas por vírgula ("A-01-01-01,
     B-01-01-01" — rotas-galpao-local.escreverBling). Na relação POR LOCALIZAÇÃO cada posição é uma localização: o produto
     entra em cada uma (Codex #1075: junto, ele ficava numa localização que não existe e sumia do filtro das de verdade).
     Só separa quando TODAS as partes são endereço do WMS — localização do formato antigo, escrita à mão, fica como está
     (uma vírgula nela não é separador: não dá pra saber) */
  const RE_ENDERECO = /^[A-Z]{1,2}-\d{1,2}-\d{1,2}-\d{1,2}$/i;
  function locaisDe(loc) {
    const t = texto(loc);
    if (!t) return [];
    const partes = t.split(',').map((x) => x.trim()).filter(Boolean);
    return partes.length > 1 && partes.every((x) => RE_ENDERECO.test(x)) ? [...new Set(partes.map((x) => x.toUpperCase()))] : [t];
  }

  function resumo() {
    const d = ler();
    if (!d) return { tem: false, feito_em: null, total: 0, com_local: 0, sem_local: 0, locais: 0, sem_detalhe: 0 };
    const its = itensDe(d), com = its.filter((it) => texto(it.loc));
    return { tem: true, feito_em: d.feito_em, total: its.length, com_local: com.length, sem_local: its.length - com.length,
      locais: new Set([].concat(...com.map((it) => locaisDe(it.loc).map((l) => l.toUpperCase())))).size, sem_detalhe: Math.max(0, Math.floor(Number(d.sem_detalhe) || 0)) };
  }

  function linhas(por) {
    const d = ler();
    if (!d) return [];
    const its = itensDe(d).map((it) => ({ sku: texto(it.sku), nome: texto(it.nome), ean: texto(it.ean), loc: texto(it.loc), kit: it.kit === true }));
    const kit = (it) => (it.kit ? 'kit' : '');
    if (por === 'produto') {
      its.sort((a, b) => ORDEM.compare(a.sku, b.sku));
      return [['SKU', 'Produto', 'EAN', 'Localização no Bling', 'Kit']].concat(its.map((it) => [it.sku, it.nome, it.ean, it.loc, kit(it)]));
    }
    /* por localização: as preenchidas em ordem, cada uma com os produtos dela; os sem localização por último. O produto
       que está em várias posições do WMS entra em CADA uma (o texto inteiro que está no Bling fica na relação por produto) */
    const porLocal = [].concat(...its.map((it) => (it.loc ? locaisDe(it.loc) : ['']).map((l) => ({ onde: l, it }))));
    porLocal.sort((a, b) => (!a.onde - !b.onde) || ORDEM.compare(a.onde, b.onde) || ORDEM.compare(a.it.sku, b.it.sku));
    return [['Localização no Bling', 'SKU', 'Produto', 'EAN', 'Kit']].concat(porLocal.map((x) => [x.onde || SEM_LOCAL, x.it.sku, x.it.nome, x.it.ean, kit(x.it)]));
  }

  function csv(por) {
    return '\ufeff' + linhas(por).map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n';
  }

  return { gravarFoto, anotar, resumo, linhas, csv };
}

module.exports = { criar, arquivoAoLadoDe, celula, NOME, SEM_LOCAL };
