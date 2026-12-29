'use strict';
/* 29/12 (revisão geral do WMS) — O USO MISTURADO: milhares de operações sorteadas (contar, mover, separar, guardar, a 📦 caixa com código,
   abrir, fechar, juntar, desfazer), o disco falhando no meio de algumas e o serviço reiniciando — com a contagem de produção
   (lib/galpao-estoque). Os outros testes provam cada operação; este prova que MISTURADAS elas não perdem nem inventam peça. Depois de
   cada uma, confere: a quantidade é inteira e positiva; a caixa com código está num lugar só e a soma das caixas é a quantidade; mover,
   juntar e abrir não mudam o total; separar tira o que disse; guardar soma o que disse; a operação recusada não muda o arquivo; a que
   disse "ok" gravou; a repetida (o mesmo envio) não faz de novo; o histórico que falhou é avisado. No fim, o histórico refaz o saldo.
   O sorteio é por semente fixa (o mesmo a cada rodada). À mão, com outra: node scripts/teste-galpao-mistura.js <semente> <operações> */
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../lib/galpao-estoque');
const POS = ['A-01-01-01', 'A-01-02-01', 'A-01-02-02', 'B-02-01-01', 'C-01-01-01', 'D-01-01-01'], SKU = ['P1', 'p2', 'Kit-X'], QUEM = ['Ana', 'Bia', 'Leo'];
const CAIXAS = Array.from({ length: 400 }, (_, i) => 'CXM-' + String(i + 1).padStart(6, '0'));
const K = (s) => s.toUpperCase();
const MOVE = ['mover', 'juntar', 'abrirCaixa'], COM_ENVIO = ['mover', 'separar', 'guardar', 'abrirCaixa', 'fecharCaixa'], DE_VARIOS = ['guardarCaixa', 'tirarCaixa', 'apagarCaixa', 'desfazer', 'juntar'];

function rodada(semente, operacoes) {
  let sd = semente;
  const rnd = () => { sd |= 0; sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const um = (a) => a[Math.floor(rnd() * a.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-mistura-')), arq = path.join(dir, 'galpao-estoque.json'), hq = path.join(dir, 'galpao-estoque-historico.jsonl');
  const texto = () => (fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8') : ''), le = () => (texto() ? JSON.parse(texto()) : { itens: {}, lpn: {} });
  const qtd = (d, p, s) => ((d.itens[p] || {})[K(s)] || { qtd: 0 }).qtd, total = (d, s) => POS.reduce((a, p) => a + qtd(d, p, s), 0);
  const erros = [], feitas = {}, ruim = (m, x) => erros.push('semente ' + semente + ' — ' + m + ': ' + JSON.stringify(x).slice(0, 400));
  /* o disco que falha: 1 a troca do arquivo, 2 a gravação do temporário, 3 a linha do histórico */
  let falha = 0; const de = { renameSync: fs.renameSync, writeFileSync: fs.writeFileSync, appendFileSync: fs.appendFileSync }, cai = (c) => { throw Object.assign(new Error(c), { code: c }); };
  fs.renameSync = (...a) => (falha === 1 && String(a[1]) === arq ? cai('EIO') : de.renameSync(...a));
  fs.writeFileSync = (...a) => (falha === 2 && String(a[0]).startsWith(arq) ? cai('ENOSPC') : de.writeFileSync(...a));
  fs.appendFileSync = (...a) => (falha === 3 ? cai('ENOSPC') : de.appendFileSync(...a));

  function confere(d, op) {
    const onde = {};
    for (const p of Object.keys(d.itens)) for (const k of Object.keys(d.itens[p])) {
      const i = d.itens[p][k];
      if (!Number.isInteger(i.qtd) || i.qtd < 1 || i.qtd > 999999) ruim('quantidade inválida', [op, p, k, i.qtd]);
      if (!(Date.parse(i.contado_em) > 0)) ruim('sem a hora', [op, p, k]);
      if (Array.isArray(i.lpn) && i.lpn.length) {
        let soma = 0;
        for (const c of i.lpn) {
          const r = d.lpn[c];
          if (onde[c]) ruim('a caixa em dois lugares', [op, c, onde[c], p]);
          onde[c] = p;
          if (!r) ruim('a caixa sem conteúdo', [op, c]);
          else { soma += r.pecas; if (r.saiu || r.apagada) ruim('a caixa que saiu segue na posição', [op, c, p]); if (r.chave !== k) ruim('a caixa de outro produto', [op, c, r.chave, k]); }
        }
        if (soma !== i.qtd) ruim('a soma das caixas não é a quantidade', [op, p, k, soma, i.qtd]);
      } else if (i.master === true && i.por_caixa) {
        const so = i.soltas || 0;
        if (so < 0 || (i.qtd - so) % i.por_caixa || i.qtd - so < i.por_caixa) ruim('as caixas não fecham', [op, p, k, i.qtd, i.por_caixa, so]);
      }
      if (i.soltas && !(i.master === true && i.por_caixa)) ruim('peças soltas sem caixa', [op, p, k]);
    }
  }
  function sorteia(d, p, para, s, base, e, hora) {
    const it = (d.itens[p] || {})[K(s)], quem = base.quem, r = rnd(), codigos = Object.keys(d.lpn || {});
    if (r < 0.25) {
      const pc = um([0, 0, 5, 10]), cx = int(1, 4), so = um([0, 0, 3]);
      return ['definir', pc ? { ...base, endereco: p, qtd: pc * cx + so, master: true, por_caixa: pc, soltas: so || undefined } : { ...base, endereco: p, qtd: um([0, 1, int(1, 60)]), master: um([undefined, false, true]) }];
    }
    if (r < 0.40) return ['mover', { ...base, de: p, para, qtd: um([undefined, it ? int(1, it.qtd) : 1, it && it.por_caixa ? it.por_caixa : 2]) }];
    if (r < 0.55) {
      const o = { ...base, endereco: p, qtd: it ? int(1, Math.min(it.qtd + 1, 12)) : 1, lista: 'L1' };
      if (it && it.lpn && rnd() < 0.8) { o.caixa = um(it.lpn); o.qtd = int(1, d.lpn[o.caixa].pecas); o.para = para; }
      return ['separar', o];
    }
    if (r < 0.65) return ['guardar', { ...base, endereco: p, qtd: int(1, 20), nota: 'N1', forma: um([undefined, 'caixa', 'solta']) }];
    if (r < 0.78) return ['guardarCaixa', { quem, agora: hora, caixa: rnd() < 0.35 && codigos.length ? um(codigos) : um(CAIXAS), endereco: p, substituir: rnd() < 0.5, conteudo: rnd() < 0.7 ? { sku: s, pecas: int(2, 20), medida: { l: 20, a: 20, p: 20 } } : undefined }];
    if (r < 0.82) return [r < 0.81 ? 'tirarCaixa' : 'apagarCaixa', { quem, agora: hora, caixa: um(codigos.concat(CAIXAS[0])) }];
    if (r < 0.88) return ['abrirCaixa', { ...base, de: p, para, caixa: it && it.lpn ? um(it.lpn) : undefined }];
    if (r < 0.91) { const pc = um([5, 10]), t = int(1, pc - 1); return ['fecharCaixa', { ...base, endereco: p, por_caixa: pc, tirado: t, tinha: um([pc, pc, int(t, pc + 3)]), para, separado_em: it && it.contado_em, todas: rnd() < 0.2 }]; }
    if (r < 0.92) return ['juntar', { de: [p], para, quem, agora: hora }];
    const u = e.desfaziveisDe(quem);
    return ['desfazer', { quem, agora: hora, id: u.lista && u.lista.length ? um(u.lista).id : 'x' }];
  }

  let e = E.criar({ arquivo: arq }), hora = Date.parse('2026-12-01T10:00:00Z');
  try {
    for (let j = 0; j < operacoes && erros.length < 5; j++) {
      hora += int(1, 5000);
      const s = um(SKU), eu = SKU.indexOf(s), p = um(POS), para = um(POS), antes = texto(), d0 = le();
      const [op, o] = sorteia(d0, p, para, s, { sku: s, quem: um(QUEM), agora: hora, envio: 'env-mistura-' + semente + '-' + j }, e, hora);
      falha = rnd() < 0.04 ? int(1, 3) : 0;
      const caiu = falha; let r;
      try { r = e[op](o); } catch (x) { ruim('caiu em ' + op, [x.message, o]); continue; } finally { falha = 0; }
      const depois = texto(), d1 = le(), ok = !!(r && r.ok);
      feitas[op + (ok ? ' ok' : ' não')] = (feitas[op + (ok ? ' ok' : ' não')] || 0) + 1;
      if (!ok) { if (depois !== antes) ruim('recusou mas mudou o arquivo — ' + op, [o, r]); }
      else {
        const nadaAFazer = r.ja_estava || r.ja_fora || r.ja_fechada || r.ja_apagada || r.em_branco || r.repetido;
        if ((caiu === 1 || caiu === 2) && depois === antes && !nadaAFazer) ruim('disse ok sem gravar — ' + op, r);
        if (caiu === 3 && depois !== antes && op !== 'apagarCaixa' && !JSON.stringify(r).includes('sem_historico')) ruim('o histórico falhou calado — ' + op, r);
        const dif = SKU.map((x) => total(d1, x) - total(d0, x));
        if (MOVE.includes(op) && dif.some((x) => x)) ruim('sumiu ou criou peça — ' + op, [o, dif]);
        if (op === 'separar' && dif[eu] !== -o.qtd) ruim('separou outro número', [o, dif]);
        if (op === 'guardar' && dif[eu] !== o.qtd) ruim('guardou outro número', [o, dif]);
        if (op === 'definir' && qtd(d1, p, s) !== o.qtd) ruim('contou outro número', [o, qtd(d1, p, s)]);
        if (!DE_VARIOS.includes(op) && dif.some((x, i) => i !== eu && x)) ruim('mexeu em outro produto — ' + op, [o, dif]);
        if (COM_ENVIO.includes(op) && !caiu) { const r2 = e[op](o); if (!r2.ok || texto() !== depois) ruim('a repetida fez de novo — ' + op, [o, r2]); }
        if (op === 'desfazer') for (const c of (r.lancamento || {}).celulas || []) if (qtd(d1, c.endereco, r.sku) !== c.depois) ruim('desfez diferente do que disse', r);
      }
      confere(d1, op);
      if (rnd() < 0.02) e = E.criar({ arquivo: arq });   /* o serviço reiniciou */
    }
    /* o histórico refaz o saldo (com as linhas que o disco perdeu: a próxima linha da posição acerta — sobra, no máximo, a última) */
    const saldo = {}, fim = le();
    for (const l of fs.readFileSync(hq, 'utf8').split('\n').filter(Boolean)) { const h = JSON.parse(l); for (const c of h.celulas || []) saldo[c.endereco + '|' + (h.chave || K(h.sku))] = c.depois; }
    let fora = 0;
    for (const p of POS) for (const s of SKU) { const v = saldo[p + '|' + K(s)]; if (v !== undefined && v !== qtd(fim, p, s)) fora++; }
    if (fora > 1) ruim('o histórico não refaz o saldo', fora);
  } finally { Object.assign(fs, de); fs.rmSync(dir, { recursive: true, force: true }); }
  return { erros, feitas };
}

const [sem, n] = [Number(process.argv[2]), Number(process.argv[3])];
const rodadas = sem ? [[sem, n || 4000]] : [[11, 500], [29, 500], [2612, 500]], erros = [], feitas = {};
for (const [s, q] of rodadas) { const r = rodada(s, q); erros.push(...r.erros); for (const k of Object.keys(r.feitas)) feitas[k] = (feitas[k] || 0) + r.feitas[k]; }
for (const op of ['definir', 'mover', 'separar', 'guardar', 'guardarCaixa', 'tirarCaixa', 'apagarCaixa', 'abrirCaixa', 'fecharCaixa', 'juntar', 'desfazer']) if (!feitas[op + ' ok']) erros.push('a mistura não fez nenhum ' + op + ' que desse certo: ' + JSON.stringify(feitas));
if (erros.length) { console.error('FALHOU:\n  ' + erros.join('\n  ')); process.exit(1); }
console.log('ok — ' + rodadas.reduce((a, r) => a + r[1], 0) + ' operações misturadas, com o disco falhando e o serviço reiniciando: nenhuma peça some, sobra ou repete');
