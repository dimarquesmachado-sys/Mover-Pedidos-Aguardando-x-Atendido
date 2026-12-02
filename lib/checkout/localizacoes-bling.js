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

  function resumo() {
    const d = ler();
    if (!d) return { tem: false, feito_em: null, total: 0, com_local: 0, sem_local: 0, locais: 0, sem_detalhe: 0 };
    const its = itensDe(d), com = its.filter((it) => texto(it.loc));
    return { tem: true, feito_em: d.feito_em, total: its.length, com_local: com.length, sem_local: its.length - com.length,
      locais: new Set(com.map((it) => texto(it.loc).toUpperCase())).size, sem_detalhe: Math.max(0, Math.floor(Number(d.sem_detalhe) || 0)) };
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
    /* por localização: as preenchidas em ordem, cada uma com os produtos dela; os sem localização por último */
    its.sort((a, b) => (!a.loc - !b.loc) || ORDEM.compare(a.loc, b.loc) || ORDEM.compare(a.sku, b.sku));
    return [['Localização no Bling', 'SKU', 'Produto', 'EAN', 'Kit']].concat(its.map((it) => [it.loc || SEM_LOCAL, it.sku, it.nome, it.ean, kit(it)]));
  }

  function csv(por) {
    return '\ufeff' + linhas(por).map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n';
  }

  return { gravarFoto, anotar, resumo, linhas, csv };
}

module.exports = { criar, arquivoAoLadoDe, celula, NOME, SEM_LOCAL };
