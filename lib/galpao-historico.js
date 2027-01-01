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
const arquivoExiste = require('./arquivo-existe');   /* (29/12: o disco que falha não é "não existe") */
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
      if (!arquivoExiste(arquivo)) return { linhas: [], fora: [], inteiro: true };
      const tam = fs.statSync(arquivo).size, ini = Math.max(0, tam - maxLer);
      const buf = Buffer.alloc(tam - ini);
      fd = fs.openSync(arquivo, 'r');
      fs.readSync(fd, buf, 0, buf.length, ini);
      const texto = buf.toString('utf8');
      const linhas = [], fora = [];
      const pedacos = texto.split('\n');
      for (let i = 0; i < pedacos.length; i++) {
        const t = pedacos[i];
        if (!t) continue;
        /* linha estragada (a máquina caiu no meio de uma gravação) não derruba o histórico: fica de fora */
        /* 25/12 (Codex A035) — a que fica de fora é ANOTADA (`fora`: a linha sem `celulas`, ou null a que nem abre; `depois`: quantas boas
           vieram antes dela), pra quem soma dizer que faltou. O 1º pedaço de uma leitura cortada não conta: é o resto de uma linha partida */
        let l = null;
        try { l = JSON.parse(t); } catch (e) { l = null; }
        if (l && typeof l === 'object' && Array.isArray(l.celulas)) linhas.push(l);
        else if (i > 0 || ini === 0) fora.push({ linha: l && typeof l === 'object' ? l : null, depois: linhas.length });
      }
      return { linhas, fora, inteiro: ini === 0 };
    } catch (e) { return null; }
    finally { if (fd !== undefined) { try { fs.closeSync(fd); } catch (e) { /* já fechou */ } } }
  }

  /* 30/12 — DE QUE PRODUTO É CADA LINHA, com o código de HOJE → [{ chave, sku }] (uma por linha, na mesma ordem). A linha guarda o código do dia dela; a troca no Bling é uma linha também
     ('sku': `de_sku` → `chave`), então, de trás pra frente, o código de antes de cada troca é o do produto que trocou — e o mesmo código dado depois a outro produto é do outro (Codex
     #2539: pelos códigos velhos ainda ativos, o que o 1º fez antes da troca passava pro 2º). `codigoDeHoje`: pra troca que não ficou no histórico (não gravou a linha) */
  const alto = (s) => String(s == null ? '' : s).trim().toUpperCase();
  function donos(linhas, codigoDeHoje) {
    const hoje = new Map(), r = new Array(linhas.length);
    for (let i = linhas.length - 1; i >= 0; i--) {
      const l = linhas[i] || {}, k = alto(l.chave || l.sku);
      if (!hoje.has(k)) { const s = typeof codigoDeHoje === 'function' ? codigoDeHoje(l.sku == null ? k : l.sku) : l.sku; r[i] = { chave: alto(s) || k, sku: s }; } else r[i] = hoje.get(k);
      if (l.tipo === 'sku' && l.de_sku && alto(l.de_sku) !== k) hoje.set(alto(l.de_sku), r[i]);
    }
    return r;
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
    const chave = alto(op.sku), dono = chave && op.codigoDeHoje ? donos(todas, op.codigoDeHoje) : null;   /* (30/12: com `codigoDeHoje`, o `sku` é o do produto hoje, e vêm as linhas de quando ele tinha outro) */
    const doSku = (l, i) => !chave || (dono ? dono[i].chave : alto(l && (l.chave || l.sku))) === chave;
    for (let i = todas.length - 1; i >= 0; i--) if (doSku(todas[i], i) && casa(todas[i], op.filtro)) achadas.push(todas[i]);
    return { ok: true, linhas: achadas.slice(pular, pular + limite), mais: achadas.length > pular + limite, inteiro: f.inteiro };
  }

  /* 13/12 (📊 Relatórios — o que mais sai) — TODAS as linhas de certos tipos de uma data pra cá, SEM página: quem pede é quem
     soma (a página do ler() é a da tela do 🕘 Histórico). `tipos`: ['separacao', …] — sem nenhum, nenhuma linha; `desde`: o
     `quando` (ISO) mais antigo que entra — sem ele, desde o começo do que foi lido.
     → { ok, linhas (como estão no arquivo: a mais ANTIGA primeiro), inteiro (leu o arquivo desde o começo), antiga (o `quando`
       mais antigo entre TODAS as linhas lidas, de qualquer tipo: com `inteiro` false, o que é de antes dele não foi visto —
       quem soma um período que começa antes disso tem que dizer que ele está incompleto; null com `inteiro` false: NÃO SE SABE
       até onde a leitura alcança), descartadas (25/12, Codex A035: quantas linhas desses tipos e desse período não deram pra ler — a sem
       a posição, e a que nem abre: dessa não se sabe o tipo, e o período é o da linha boa seguinte),
       incompletas (01/01/2027, GPT GW09 — só quando há: dessas, as que abrem e dizem o tipo — a saída sem a posição ainda diz o PRODUTO e o dia) } */
  function varrer(o) {
    const op = o || {};
    const f = fim();
    if (!f) return { ok: false, erro: 'não consegui ler o histórico do galpão' };
    const tipos = Array.isArray(op.tipos) ? op.tipos.map(String) : [];
    const desde = String(op.desde == null ? '' : op.desde);
    /* (GW09) a incompleta entra na fila no lugar dela: o código de antes da troca, nela também, é o do produto de hoje */
    const ordem = [], lugar = [], dela = new Map();
    let j = 0;
    for (let i = 0; i <= f.linhas.length; i++) {
      for (; j < f.fora.length && f.fora[j].depois <= i; j++) if (f.fora[j].linha) { dela.set(f.fora[j], ordem.length); ordem.push(f.fora[j].linha); }
      if (i < f.linhas.length) { lugar[i] = ordem.length; ordem.push(f.linhas[i]); }
    }
    const dono = op.codigoDeHoje ? donos(ordem, op.codigoDeHoje) : null;
    const deHoje = (l, n) => (dono && dono[n].chave !== alto(l.chave || l.sku) ? Object.assign({}, l, dono[n]) : l);
    const linhas = f.linhas.map((l, i) => deHoje(l, lugar[i])).filter((l) => tipos.indexOf(l.tipo) >= 0 && (!desde || String(l.quando || '') >= desde));
    let antiga = null;
    for (const l of f.linhas) if (typeof l.quando === 'string' && l.quando && (antiga === null || l.quando < antiga)) antiga = l.quando;
    const noPeriodo = (q) => !desde || !(typeof q === 'string' && q) || q >= desde;   /* (sem a data: conta — não se sabe que é de antes) */
    let descartadas = 0;
    const incompletas = [];
    for (const x of tipos.length ? f.fora : []) {
      const abre = !!(x.linha && x.linha.tipo);
      if (!(abre ? tipos.indexOf(String(x.linha.tipo)) >= 0 && noPeriodo(x.linha.quando) : noPeriodo((f.linhas[x.depois] || {}).quando))) continue;
      descartadas++;
      if (abre) incompletas.push(deHoje(x.linha, dela.get(x)));
    }
    return Object.assign({ ok: true, linhas, inteiro: f.inteiro, antiga, descartadas }, incompletas.length ? { incompletas } : {});
  }

  return { registrar, ler, varrer };
}

module.exports = { criar, MAX_LER, LIMITE_PADRAO, LIMITE_MAX };
