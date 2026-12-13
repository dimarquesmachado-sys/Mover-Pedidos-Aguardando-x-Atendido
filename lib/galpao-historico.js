'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-historico.js — O HISTÓRICO DOS LANÇAMENTOS DO GALPÃO (01/12/2026)

   O dono: "é legal também criar um histórico, por quem lançou, quando, hora, qual item, quantidade, o que tinha antes,
   onde, e quanto ficou daquela alteração".

   Um arquivo por empresa, ao lado da contagem dela (lib/galpao-estoque): UMA linha JSON por lançamento, sempre
   ACRESCENTADA no fim — nunca reescrita. Por isso não fica dentro do arquivo da contagem (que é lido e gravado inteiro
   a cada lançamento) e não tem teto de quantidade: o histórico não "esquece" o que é antigo.

   A linha (quem monta é lib/galpao-estoque):
     { id, tipo: 'contagem' | 'mover' | 'desfazer', quando (ISO), quem, sku (como o Bling escreve), chave (o SKU em
       maiúsculas), nome, celulas: [{ endereco, antes, depois }] (1 na contagem; origem e destino no mover),
       qtd (só no mover: quantas foram), desfez (só no desfazer: { id, tipo, quando } do lançamento desfeito) }
   `antes`/`depois` = a quantidade daquele produto naquela posição antes e depois da alteração.

   registrar(linha) → true | false (não conseguiu gravar: o lançamento VALE, só fica sem a linha — quem chamou avisa)
   ler({ limite, pular, filtro }) → { ok, linhas (a mais nova primeiro), mais (tem mais antigas), inteiro (leu o arquivo
     desde o começo) }. `filtro`: cada palavra tem que aparecer em algum lugar da linha (SKU, nome, posição, quem).
     04/12 — `sku`: só as linhas DAQUELE produto (o SKU exato, sem diferença de caixa — o 🕘 Histórico do produto: "KJGD-339"
     não traz o "KJGD-339-PRETO", que é outro produto). Junto com o `filtro`, valem os dois.
   Lê no máximo o FIM do arquivo (MAX_LER): dezenas de milhares de lançamentos; o que passar disso continua no disco.
   13/12 — varrer({ tipos, desde }) → { ok, linhas, inteiro, antiga }: TODAS as linhas de certos tipos de uma data pra cá, sem
     página — pros 📊 Relatórios (o que mais sai: as 'separacao'), que somam o período inteiro.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const MAX_LER = 8 * 1024 * 1024;
const LIMITE_PADRAO = 200, LIMITE_MAX = 1000;

const ROTULO = { contagem: 'contagem total', mover: 'mover', desfazer: 'desfazer desfez' };
/* o texto em que o filtro procura: o SKU, o nome, quem, as posições e o tipo — sem acento e em minúsculas */
function semAcento(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function palheiro(l) {
  return semAcento([l.sku, l.nome, l.quem, (l.celulas || []).map((c) => c && c.endereco).join(' '), ROTULO[l.tipo] || l.tipo,
    l.tipo === 'contagem' && l.celulas && l.celulas[0] && Number(l.celulas[0].depois) === 0 ? 'deletar nao esta aqui' : '', l.motivo === 'chapa' ? 'chapa' : ''].join(' '));
}
function casa(l, filtro) {
  const palavras = semAcento(filtro).split(/\s+/).filter(Boolean);
  if (!palavras.length) return true;
  const p = palheiro(l);
  return palavras.every((w) => p.indexOf(w) >= 0);
}

function criar(opcoes) {
  const arquivo = opcoes && opcoes.arquivo;
  if (!arquivo) throw new Error('galpao-historico: falta o arquivo');
  const maxLer = (opcoes && Number(opcoes.maxLer) > 0) ? Number(opcoes.maxLer) : MAX_LER;   /* (só os testes mudam) */

  function registrar(linha) {
    try {
      fs.mkdirSync(path.dirname(arquivo), { recursive: true });
      /* a gravação anterior pode ter parado no meio, sem a quebra de linha do fim (Codex #1059): a linha nova vai na linha
         de BAIXO — senão as duas viram uma linha só, estragada, e a nova (que gravou certo) some junto da interrompida */
      fs.appendFileSync(arquivo, (fimSemQuebra() ? '\n' : '') + JSON.stringify(linha) + '\n');
      return true;
    } catch (e) { return false; }
  }
  /* o último byte do arquivo não é a quebra de linha (arquivo vazio ou que ainda não existe: não) */
  function fimSemQuebra() {
    let fd;
    try {
      const tam = fs.statSync(arquivo).size;
      if (!tam) return false;
      const b = Buffer.alloc(1);
      fd = fs.openSync(arquivo, 'r');
      fs.readSync(fd, b, 0, 1, tam - 1);
      return b[0] !== 10;
    } catch (e) { return false; }
    finally { if (fd !== undefined) { try { fs.closeSync(fd); } catch (e) { /* já fechou */ } } }
  }

  /* o fim do arquivo, em linhas inteiras → { linhas, inteiro } | null (não leu). Se o corte caiu no meio de uma linha, o
     pedaço dela não é JSON e sai como qualquer linha estragada; se caiu certinho entre duas, não se perde nenhuma */
  function fim() {
    let fd;
    try {
      if (!fs.existsSync(arquivo)) return { linhas: [], inteiro: true };
      const tam = fs.statSync(arquivo).size, ini = Math.max(0, tam - maxLer);
      const buf = Buffer.alloc(tam - ini);
      fd = fs.openSync(arquivo, 'r');
      fs.readSync(fd, buf, 0, buf.length, ini);
      const texto = buf.toString('utf8');
      const linhas = [];
      for (const t of texto.split('\n')) {
        if (!t) continue;
        /* linha estragada (a máquina caiu no meio de uma gravação) não derruba o histórico: fica de fora */
        try { const l = JSON.parse(t); if (l && typeof l === 'object' && Array.isArray(l.celulas)) linhas.push(l); } catch (e) { /* segue */ }
      }
      return { linhas, inteiro: ini === 0 };
    } catch (e) { return null; }
    finally { if (fd !== undefined) { try { fs.closeSync(fd); } catch (e) { /* já fechou */ } } }
  }

  /* `antigas` (opcional): linhas de ANTES deste arquivo existir (o registro curto que ficava dentro da contagem), já no
     formato daqui — entram atrás de tudo, e só quando o arquivo foi lido desde o começo */
  function ler(o) {
    const op = o || {};
    const f = fim();
    if (!f) return { ok: false, erro: 'não consegui ler o histórico do galpão' };
    const limite = Math.max(1, Math.min(LIMITE_MAX, Math.floor(Number(op.limite)) || LIMITE_PADRAO));
    const pular = Math.max(0, Math.floor(Number(op.pular)) || 0);
    const todas = (f.inteiro && Array.isArray(op.antigas) ? op.antigas : []).concat(f.linhas);
    const achadas = [];
    const sku = String(op.sku == null ? '' : op.sku).trim().toUpperCase();
    const doSku = (l) => !sku || String((l && (l.chave || l.sku)) || '').toUpperCase() === sku;
    for (let i = todas.length - 1; i >= 0; i--) if (doSku(todas[i]) && casa(todas[i], op.filtro)) achadas.push(todas[i]);
    return { ok: true, linhas: achadas.slice(pular, pular + limite), mais: achadas.length > pular + limite, inteiro: f.inteiro };
  }

  /* 13/12 (📊 Relatórios — o que mais sai) — TODAS as linhas de certos tipos de uma data pra cá, SEM página: quem pede é quem
     soma (a página do ler() é a da tela do 🕘 Histórico). `tipos`: ['separacao', …] — sem nenhum, nenhuma linha; `desde`: o
     `quando` (ISO) mais antigo que entra — sem ele, desde o começo do que foi lido.
     → { ok, linhas (como estão no arquivo: a mais ANTIGA primeiro), inteiro (leu o arquivo desde o começo), antiga (o `quando`
       mais antigo entre TODAS as linhas lidas, de qualquer tipo: com `inteiro` false, o que é de antes dele não foi visto —
       quem soma um período que começa antes disso tem que dizer que ele está incompleto) } */
  function varrer(o) {
    const op = o || {};
    const f = fim();
    if (!f) return { ok: false, erro: 'não consegui ler o histórico do galpão' };
    const tipos = Array.isArray(op.tipos) ? op.tipos.map(String) : [];
    const desde = String(op.desde == null ? '' : op.desde);
    const linhas = f.linhas.filter((l) => tipos.indexOf(l.tipo) >= 0 && (!desde || String(l.quando || '') >= desde));
    let antiga = null;
    for (const l of f.linhas) if (typeof l.quando === 'string' && l.quando && (antiga === null || l.quando < antiga)) antiga = l.quando;
    return { ok: true, linhas, inteiro: f.inteiro, antiga };
  }

  return { registrar, ler, varrer };
}

module.exports = { criar, MAX_LER, LIMITE_PADRAO, LIMITE_MAX };
