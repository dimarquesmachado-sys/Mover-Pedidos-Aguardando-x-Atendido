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
   textoDoWms([{ endereco, qtd }]) → o texto que o WMS grava no campo do Bling (as posições separadas por "/", até 50 caracteres;
     sem posição nenhuma, "SEM ESTOQUE")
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

/* 12/12 — O TEXTO QUE O WMS GRAVA NO CAMPO "LOCALIZAÇÃO" DO BLING (o dono: "Apenas coloque um / ou ; separando as posições caso
   tenha mais de 1 lugar. Checar quanto o Bling aceita" — ele testou na tela do Bling: 50 caracteres; e "Se zerou em todos
   lugares, aí sim, limpa a localização no Bling, deixa sem nada, ou alguma sinalização SEM ESTOQUE pra gente saber q de repente
   não é o estoquista que não contou, mas que o produto não tá em nenhum lugar mesmo").
     · as posições do produto no WMS, em ordem, separadas por "/" ("A-08-05-01/A-08-04-02") — até 4 posições cabem nos 50;
     · o que não cabe: ficam as posições com MAIS peças (na ordem das posições) e "+N" no fim diz quantas ficaram de fora
       ("A-01-01-01/…/D-02-01-01/+2") — a lista inteira está no WMS;
     · sem posição nenhuma (zerou em todos os lugares): "SEM ESTOQUE" — o WMS contou e não tem, não é falta de contagem */
const MAX_BLING = 50, SEP_BLING = '/', SEM_ESTOQUE = 'SEM ESTOQUE';
function textoDoWms(locais) {
  const vistos = new Set(), l = [];
  for (const x of Array.isArray(locais) ? locais : []) {
    const e = x && x.endereco != null ? String(x.endereco).trim().toUpperCase() : '';
    if (!e || vistos.has(e)) continue;
    vistos.add(e); l.push({ e, q: Number(x.qtd) || 0 });
  }
  if (!l.length) return SEM_ESTOQUE;
  const junta = (a) => a.slice().sort((x, y) => ORDEM.compare(x.e, y.e)).map((x) => x.e).join(SEP_BLING);
  const tudo = junta(l);
  if (tudo.length <= MAX_BLING) return tudo;
  const pelaQtd = l.slice().sort((x, y) => (y.q - x.q) || ORDEM.compare(x.e, y.e));
  for (let n = l.length - 1; n >= 1; n--) {
    const t = junta(pelaQtd.slice(0, n)) + SEP_BLING + '+' + (l.length - n);
    if (t.length <= MAX_BLING) return t;
  }
  return pelaQtd[0].e.slice(0, MAX_BLING);   /* (um endereço do WMS tem 10 ou 11 letras: não chega aqui) */
}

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

  /* 02/12 — o WMS grava no Bling TODAS as posições do produto num texto só (rotas-galpao-local.escreverBling — até 12/12
     separadas por vírgula, "A-01-01-01, B-01-01-01"; desde então por "/", "A-01-01-01/B-01-01-01", com o "+N" das que não
     couberam — textoDoWms). Na relação POR LOCALIZAÇÃO cada posição é uma localização: o produto entra em cada uma (Codex
     #1075: junto, ele ficava numa localização que não existe e sumia do filtro das de verdade). Só separa quando TODAS as
     partes são endereço do WMS (o "+N" no fim não é lugar: sai) — localização do formato antigo, escrita à mão, fica como está
     (uma vírgula ou uma barra nela não é separador: não dá pra saber) */
  const RE_ENDERECO = /^[A-Z]{1,2}-\d{1,2}-\d{1,2}-\d{1,2}$/i;
  function locaisDe(loc) {
    const t = texto(loc);
    if (!t) return [];
    const partes = t.split(/[,/;]/).map((x) => x.trim()).filter(Boolean);
    const sem = partes.length > 1 && /^\+\d+$/.test(partes[partes.length - 1]) ? partes.slice(0, -1) : partes;
    return partes.length > 1 && sem.length && sem.every((x) => RE_ENDERECO.test(x)) ? [...new Set(sem.map((x) => x.toUpperCase()))] : [t];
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

module.exports = { criar, arquivoAoLadoDe, celula, NOME, SEM_LOCAL, textoDoWms, MAX_BLING, SEM_ESTOQUE };
