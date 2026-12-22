'use strict';
/* scripts/teste-galpao-repor-tela.js — ⬇️ A TELA DA REPOSIÇÃO (18/12/2026 — passo 8b1d2 do docs/NORTE-ESTOQUE-INTELIGENTE.md)

   Com a peça de produção (lib/checkout/painel/repor.html, montada por repor.js — o JS dela rodando numa caixa de areia, com o servidor
   de mentira):
     A. a montagem: a marca, a área e a versão; os atalhos (a ⬇️ Reposição acesa; no "opções" do celular); a sessão que caiu abre a tela
        de entrar; o WMS desligado tem a página dela; a versão automática conta os arquivos dela;
     B. a lista: 🔴/🟡 juntas pela RUA da reserva, na ordem do servidor; as sem cor dobradas, com o porquê; os avisos; "nada pra repor";
     C. o fazer: tocar no produto abre o detalhe (embaixo dele no celular, ao lado no notebook); a caixa bipada (a CXM entre as que
        descem; a sem etiqueta pela posição — a CXM fora da conta e a posição quando todas têm etiqueta, recusadas); a casa bipada vai
        pro POST com o envio; deu certo: a mensagem e a lista de novo; a conta que mudou (409 `mudou`): a lista de novo; a casa errada
        (400): bipa a casa de novo; sem rede: ↻ Enviar de novo com o MESMO corpo (o mesmo envio); `?sku=` abre direto o produto;
     D. (19/12, 8b4c) a caixa aberta e a casa está pra 🔢 contar (o `contar` da resposta): a linha com o porquê (escapado) e o "Contar ↗"
        na casa; a próxima caixa limpa. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const tela = require('../lib/checkout/painel/repor');
const marca = require(path.join(__dirname, '..', 'girassol-backup-offline', 'painel-marca.js'));
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A — a montagem ═══ */
  const HTML = tela.renderizar(marca);
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(HTML), 'sobrou marcador');
  assert.ok(HTML.includes("const MOD = '" + marca.PREFIXO + "';") && /<title>Reposição · 🏭 Gestão de Estoque \(WMS\) · /.test(HTML) && HTML.includes('<span class="wms-versao"'), 'a marca, a área e a versão');
  assert.ok(HTML.includes('function somBipe(ok)'), 'o som do bipe entra inteiro');
  assert.throws(() => tela.renderizar({ LOGO: 'x', PREFIXO: '/p' }), /repor: a marca da empresa não tem NOME/);
  { const A = require('../lib/checkout/painel/atalhos-galpao');
    assert.deepStrictEqual(A.TELAS.find((x) => x[0] === 'repor'), ['repor', '⬇️ Reposição', '/localizacao-repor'], 'no "opções" do celular (e, 21/12, o ícone na barra larga)');
    const cel = HTML.slice(HTML.indexOf('<details class=\"atalhos-cel\"'), HTML.indexOf('</details>', HTML.indexOf('<details class=\"atalhos-cel\"')));
    assert.ok(cel.includes('<span aria-current="page">⬇️ Reposição</span>'), 'na própria tela, acesa');
    assert.strictEqual(require('../lib/checkout/portao-sessao').PAGINAS_COM_ENTRAR['/localizacao-repor'], '⬇️ Reposição', 'a sessão que caiu abre a tela de entrar');
    const des = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-galpao-desligado.js'), 'utf8');
    assert.ok(/const PAGINAS = [^\n]*'\/localizacao-repor'/.test(des), 'o WMS desligado: a página dele');
    const V = require('../lib/galpao-versao').arquivos();
    assert.ok(V.indexOf('lib/checkout/painel/repor.html') >= 0 && V.indexOf('lib/checkout/painel/repor.js') >= 0, 'a versão automática conta a tela: ' + V.filter((x) => /repor/.test(x))); }

  /* ═══ o JS da tela numa caixa de areia ═══ */
  const BLOCOS = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((b) => b.trim());
  class El { constructor(id) { this.id = id; this.innerHTML = ''; this.textContent = ''; this.className = ''; this.value = ''; this.hidden = false; this.focos = 0; } focus() { this.focos++; } }
  function montar(rotas, op) {
    const els = {}, pedidos = [], ouv = {}, sons = [];
    const el = (id) => els[id] || (els[id] = new El(id));
    const fetch = async (u, o) => {
      const caminho = String(u).slice(marca.PREFIXO.length), p = { caminho, rota: caminho.replace(/\?.*/, ''), corpo: o && o.body ? JSON.parse(o.body) : null };
      pedidos.push(p);
      const f = rotas[p.rota] || (p.rota === '/localizacao-juntar' ? () => ({ ok: true, propostas: [] }) : null);   /* (8b2c: sem juntada, por padrão) */
      const resp = f ? await f(p) : { _st: 404, ok: false, erro: 'sem rota ' + p.rota };
      if (resp === 'sem-rede') throw new Error('Failed to fetch');
      if (resp === 'sem-json') return { ok: false, status: 502, json: async () => { throw new Error('não é JSON'); } };   /* (o 502 do Render, sem o corpo do servidor) */
      const st = resp && resp._st ? resp._st : 200;
      return { ok: st >= 200 && st < 300, status: st, json: async () => resp };
    };
    const caixa = {
      document: { getElementById: el, addEventListener: (tp, f) => { ouv[tp] = f; } },
      fetch, location: { search: (op && op.busca) || '', reload() {} }, console, setTimeout: (f) => { f(); return 1; }, URLSearchParams,
      /* o armazenamento do aparelho (o mesmo entre duas telas abertas, quando o teste passa o mesmo) */
      localStorage: (() => { const g = (op && op.guardado) || new Map(); return { getItem: (k) => (g.has(k) ? g.get(k) : null), setItem: (k, v) => g.set(k, String(v)), removeItem: (k) => g.delete(k), _g: g }; })(),
      matchMedia: () => ({ matches: !!(op && op.largo), addEventListener() {} }), Audio: undefined,
      Date, Math, Number, String, JSON, Array, Object, RegExp, Error, Set, Map, Promise, globalThis: null,
    };
    caixa.globalThis = caixa; caixa.window = caixa;
    vm.createContext(caixa);
    for (const b of BLOCOS) vm.runInContext(b, caixa);
    caixa.somBipe = (ok) => sons.push(ok);
    const clicarAcao = (acao, sku) => ouv.click({ target: { closest: (s) => (s === 'button[data-acao]' ? { dataset: Object.assign({ acao }, sku ? { sku } : {}), disabled: false } : null) } });
    const tocar = (sku) => ouv.click({ target: { closest: (s) => (s === '.rep[data-sku]' ? { dataset: { sku } } : null) } });
    const enviar = (form, v) => { el(form === 'formCaixa' ? 'fCaixa' : 'fCasa').value = v; ouv.submit({ target: { id: form }, preventDefault() {} }); };
    return { el, pedidos, sons, clicarAcao, tocar, enviar, lista: () => el('lista').innerHTML, lado: () => el('lado'), msg: () => el('msg').textContent, armazem: () => caixa.localStorage._g };
  }
  const folga = async () => { for (let i = 0; i < 30; i++) await new Promise((ok) => setImmediate(ok)); };
  const REPS = () => ({ ok: true, avisos: ['o giro da GOOD Import não leu (x): as casas dela ficam de fora'], cobertas: 1, reposicoes: [
    { sku: 'LUM', nome: 'Luminária', img: 'https://img/lum.jpg', prioridade: 'vermelha', casa: 'A-02-01-02', tem: 2, nivel: 21, fica: 24, falta_onda: 0, motivo: 'repor', avisos: [],
      descer: [{ posicao: 'B-05-04-01', lpn: 'CXM-000301', pecas: 12 }, { posicao: 'B-05-03-01', lpn: null, pecas: 10 }] },
    { sku: 'DISCO', nome: 'Disco', img: null, prioridade: 'amarela', casa: 'A-02-01-01', tem: 3, nivel: null, fica: 13, falta_onda: 0, motivo: 'repor', avisos: [],
      descer: [{ posicao: 'C-01-02-02', lpn: null, pecas: 10 }] },
    { sku: 'TAMPA', nome: 'Tampa', img: null, prioridade: 'amarela', casa: 'A-03-01-01', tem: 1, nivel: 20, fica: 21, falta_onda: 0, motivo: 'repor',
      avisos: ['a casa A-03-01-01 divide a bandeja com BROCA: o lugar que sobra não se sabe — desce só até o nível, confira se cabe'],
      descer: [{ posicao: 'B-06-02-01', lpn: 'CXM-000400', pecas: 20 }] },
    { sku: 'FITA', nome: 'Fita', img: null, prioridade: null, casa: 'A-04-01-01', tem: 0, nivel: null, fica: 0, falta_onda: 5, motivo: 'sem_reserva', avisos: ['nenhuma caixa do produto na reserva'], descer: [] }] });

  /* ═══ B — a lista ═══ */
  { const t = montar({ '/localizacao-reposicao': REPS });
    await folga();
    const L = t.lista();
    assert.strictEqual(t.el('conta').textContent, '3 pra fazer');
    /* pela rua da reserva (B: a LUM e a TAMPA; C: o DISCO), na ordem do servidor */
    assert.ok(L.indexOf('Rua B · 2 reposições') < L.indexOf('data-sku="LUM"') && L.indexOf('data-sku="LUM"') < L.indexOf('data-sku="TAMPA"') && L.indexOf('data-sku="TAMPA"') < L.indexOf('Rua C · 1 reposição') &&
      L.indexOf('Rua C · 1 reposição') < L.indexOf('data-sku="DISCO"'), L);
    assert.ok(L.includes('<span class="cor">🔴</span>') && L.includes('casa <span class="nw">A-02-01-02</span> · tem 2 → fica 24') && L.includes('⬇️ 2 caixas · 22 peças') && L.includes('lum.jpg'), 'a linha');
    assert.ok(L.includes('<div class="motivo">⚠️ a casa A-03-01-01 divide a bandeja com BROCA: o lugar que sobra não se sabe — desce só até o nível, confira se cabe</div>'), 'o aviso da que desce, na linha (o Codex, #1395)');
    assert.ok(L.includes('1 casa precisa, mas não tem caixa pra descer') && L.includes('<div class="motivo">nenhuma caixa do produto na reserva</div>') && !L.includes('data-sku="FITA"'), 'as sem cor, dobradas e sem o toque');
    assert.strictEqual(t.el('avisos').textContent, '⚠️ o giro da GOOD Import não leu (x): as casas dela ficam de fora');
    assert.ok(!L.includes('id="faz"') && t.lado().hidden, 'nada aberto'); }
  /* ═══ (18/12, 8b2c) 🧩 EM LOTE: embaixo das reposições da rua, as juntadas da empilhadeira que passam por ela ═══ */
  { const JT = (extra) => Object.assign({ empresa: 'girassol', tipo: 'reserva', qtd: 10, caixas: 1, libera: true, do_alto: false, para_tem: 3, para_cabem: 20, empilhadeira: true }, extra);
    const t = montar({ '/localizacao-reposicao': REPS, '/localizacao-juntar': () => ({ ok: true, avisos: ['x'], propostas: [
      JT({ sku: 'DISCO', de: 'B-05-02-01', para: 'B-05-02-02' }),
      JT({ sku: 'PRATO<b>', de: 'B-06-03-01', para: 'C-01-03-01', caixas: 2 }),                                   /* (passa pelas duas ruas: na primeira) */
      JT({ sku: 'LUM', tipo: 'pra_casa', de: 'C-01-04-01', para: 'A-02-01-02', qtd: 3, caixas: undefined, do_alto: true }),
      JT({ sku: 'UMA', tipo: 'pra_casa', de: 'C-01-04-02', para: 'A-02-01-02', qtd: 1, caixas: undefined, libera: false }),
      JT({ sku: 'CHAO', de: 'B-01-01-01', para: 'B-01-01-02', empilhadeira: false }),                               /* (sem a empilhadeira: fica na 📋 fila) */
      JT({ sku: 'LONGE', de: 'F-01-02-01', para: 'F-01-02-02' }),                                                    /* (rua sem reposição) */
      JT({ sku: 'VEM', de: 'F-02-01-01', para: 'C-01-05-01', libera: false }),                                       /* (vem de rua sem reposição pra a C) */
      null, JT({ sku: 'SEMDE', de: '', para: 'B-05-02-02' })] }) });
    await folga();
    const L = t.lista(), iB = L.indexOf('Rua B'), iC = L.indexOf('Rua C');
    const jB = L.slice(iB, iC), jC = L.slice(iC);
    assert.ok(jB.includes('<div class="juntas"><div class="tit">🧩 Na mesma volta, junte também:</div>' +
      '<a class="junta" href="' + marca.PREFIXO + '/localizacao?pos=B-05-02-01" target="_blank" rel="noopener">Juntar <b>DISCO</b>: 1 caixa da <span class="nw">B-05-02-01</span> pra <span class="nw">B-05-02-02</span> · fica livre ↗</a>' +
      '<a class="junta" href="' + marca.PREFIXO + '/localizacao?pos=B-06-03-01" target="_blank" rel="noopener">Juntar <b>PRATO&lt;b&gt;</b>: 2 caixas da <span class="nw">B-06-03-01</span> pra <span class="nw">C-01-03-01</span> · fica livre ↗</a></div>'), jB);
    assert.ok(jC.includes('Juntar <b>LUM</b>: 3 peças soltas da <span class="nw">C-01-04-01</span> pra a casa <span class="nw">A-02-01-02</span> · fica livre ↗') &&
      jC.includes('Juntar <b>UMA</b>: 1 peça solta da <span class="nw">C-01-04-02</span> pra a casa <span class="nw">A-02-01-02</span> ↗') && !jC.includes('PRATO') &&
      jC.includes('Juntar <b>VEM</b>: 1 caixa da <span class="nw">F-02-01-01</span> pra <span class="nw">C-01-05-01</span> ↗'), jC);
    assert.ok(!L.includes('CHAO') && !L.includes('LONGE') && !L.includes('SEMDE'), 'sem a empilhadeira, a rua sem reposição e a torta: fora');
    assert.ok(jB.indexOf('data-sku="TAMPA"') < jB.indexOf('class="juntas"'), 'depois das reposições da rua');
    assert.strictEqual(t.el('avisos').textContent, '⚠️ o giro da GOOD Import não leu (x): as casas dela ficam de fora', 'os avisos da conta do juntar não se repetem');
    /* as juntadas que não leem: dito; a reposição segue */
    const t2 = montar({ '/localizacao-reposicao': REPS, '/localizacao-juntar': () => ({ _st: 502, ok: false, erro: 'sem a resposta da GOOD Import (y)' }) });
    await folga();
    assert.deepStrictEqual([t2.el('avisos').textContent, t2.el('conta').textContent, t2.lista().includes('class="juntas"')],
      ['⚠️ o giro da GOOD Import não leu (x): as casas dela ficam de fora · as 🧩 juntadas da mesma rua não leram: sem a resposta da GOOD Import (y)', '3 pra fazer', false]);
    const t3 = montar({ '/localizacao-reposicao': REPS, '/localizacao-juntar': () => 'sem-rede' });
    await folga();
    assert.ok(/as 🧩 juntadas da mesma rua não leram: sem resposta do servidor/.test(t3.el('avisos').textContent));
    const t4 = montar({ '/localizacao-reposicao': REPS, '/localizacao-juntar': () => ({ ok: true }) });
    await folga();
    assert.ok(!t4.lista().includes('class="juntas"') && !/juntadas/.test(t4.el('avisos').textContent), 'a resposta sem a lista: nada'); }
  { const t = montar({ '/localizacao-reposicao': () => ({ ok: true, reposicoes: [], cobertas: 4, avisos: [] }) });
    await folga();
    assert.ok(t.lista().includes('✓ Nenhuma casa precisa de caixa agora.') && t.el('conta').textContent === 'nada pra repor agora');
    /* a leitura que falha: dita (a lista não fica "carregando…" pra sempre) */
    const t2 = montar({ '/localizacao-reposicao': () => ({ _st: 502, ok: false, erro: 'sem a resposta da GOOD Import (x)' }) });
    await folga();
    assert.deepStrictEqual([t2.msg(), t2.el('msg').className, t2.lista()], ['⚠️ sem a resposta da GOOD Import (x)', 'msg erro', '']); }

  /* ═══ C — o fazer ═══ */
  const rotas = (extra) => Object.assign({ '/localizacao-reposicao': REPS }, extra);
  const ultimo = (t, rota) => t.pedidos.filter((p) => p.rota === rota).slice(-1)[0];
  const quantos = (t, rota) => t.pedidos.filter((p) => p.rota === rota).length;
  /* no CELULAR: o detalhe embaixo do produto, sem repetir a linha dele */
  { let resp = null;
    const t = montar(rotas({ '/localizacao-repor': (p) => resp(p) }));
    await folga();
    t.tocar('LUM'); await folga();
    let L = t.lista();
    assert.ok(L.indexOf('data-sku="LUM"') < L.indexOf('id="faz"') && L.indexOf('id="faz"') < L.indexOf('data-sku="TAMPA"') && L.includes('class="rep aberta" data-sku="LUM"'), 'embaixo do produto');
    assert.ok(L.includes('<b>Desça 2 caixas pra casa <span class="nw">A-02-01-02</span></b>') && L.includes('<b class="nw">CXM-000301</b> · 12 peças · de <span class="nw">B-05-04-01</span>') &&
      L.includes('caixa · 10 peças · de <span class="nw">B-05-03-01</span>') && L.includes('id="formCaixa"') && t.lado().hidden, 'as caixas e o 1º passo');
    assert.ok(t.el('fCaixa').focos >= 1, 'o foco na caixa');
    /* a CXM que não está na conta: recusada, fica no 1º passo */
    t.enviar('formCaixa', 'cxm-000999'); await folga();
    assert.deepStrictEqual([t.msg(), t.sons.slice(-1)[0], t.lista().includes('id="formCaixa"')], ['⚠️ CXM-000999 não está entre as caixas que descem pra A-02-01-02 — desça CXM-000301', false, true]);
    /* a CXM da conta: o 2º passo (a casa), com a posição dela */
    t.enviar('formCaixa', 'cxm-000301'); await folga();
    L = t.lista();
    assert.ok(L.includes('✓ CXM-000301 (de B-05-04-01)') && L.includes('id="formCasa"') && L.includes('(<span class="nw">A-02-01-02</span>)') && !L.includes('id="formCaixa"') && t.sons.slice(-1)[0] === true, '2º passo');
    /* a casa ERRADA (400): dito, continua no 2º passo (bipa de novo a casa) */
    resp = () => ({ _st: 400, ok: false, erro: 'A-02-01-01 não é a casa de LUM (a casa é A-02-01-02) — nada foi aberto' });
    t.enviar('formCasa', 'a-02-01-01'); await folga();
    const p1 = ultimo(t, '/localizacao-repor').corpo;
    assert.ok(/^rep-[a-z0-9]{8,}$/.test(p1.envio), p1.envio);
    assert.deepStrictEqual(Object.assign({}, p1, { envio: '·' }), { sku: 'LUM', de: 'B-05-04-01', para: 'A-02-01-01', caixa: 'CXM-000301', envio: '·' });
    assert.deepStrictEqual([t.msg(), t.lista().includes('id="formCasa"')], ['⚠️ A-02-01-01 não é a casa de LUM (a casa é A-02-01-02) — nada foi aberto', true]);
    /* SEM REDE: ↻ Enviar de novo leva o MESMO corpo (o mesmo envio — não abre duas vezes) */
    resp = () => 'sem-rede';
    t.enviar('formCasa', 'A-02-01-02'); await folga();
    const p2 = ultimo(t, '/localizacao-repor').corpo;
    assert.ok(/Não saiu: .* toque ↻ Enviar de novo \(vai o mesmo: não abre duas vezes\)/.test(t.msg()) && t.lista().includes('data-acao="reenviar"'), t.msg());
    assert.notStrictEqual(p2.envio, p1.envio, 'outra tentativa (outra casa bipada), outro envio');
    /* (o Codex, #1395) bipar a MESMA casa de novo é o MESMO pedido (o mesmo envio) — o servidor pode ter aberto */
    t.enviar('formCasa', 'a-02-01-02'); await folga();
    assert.deepStrictEqual(ultimo(t, '/localizacao-repor').corpo, p2, 'a mesma casa: o mesmo corpo');
    /* outra casa, outra caixa: esperam a resposta dele (nada mandado) */
    const nPost = quantos(t, '/localizacao-repor');
    t.enviar('formCasa', 'A-09-09-09'); await folga();
    assert.deepStrictEqual([quantos(t, '/localizacao-repor'), t.msg()], [nPost, '⚠️ a caixa de antes ficou sem resposta do servidor — bipe a mesma casa (A-02-01-02) de novo ou toque ↻ Enviar de novo (vai o mesmo: não abre duas vezes)']);
    t.clicarAcao('outra'); await folga();
    assert.ok(t.lista().includes('id="formCasa"') && /ficou sem resposta/.test(t.msg()) && !t.lista().includes('data-acao="outra"'), 'a Outra caixa espera');
    /* (o Codex, #1395) o erro DO SERVIDOR (500 com o JSON dele — o arquivo que não leu na conferência da repetição): não se sabe se o de
       antes abriu — fica o mesmo pedido */
    resp = () => ({ _st: 500, ok: false, erro: 'não consegui ler a contagem do galpão — nada foi gravado' });
    t.clicarAcao('reenviar'); await folga();
    assert.ok(/^⚠️ Não saiu: não consegui ler a contagem do galpão — nada foi gravado — toque ↻ Enviar de novo/.test(t.msg()) && t.lista().includes('data-acao="reenviar"'), t.msg());
    /* a casa com outra pessoa (409 `ocupada` — conferida antes da repetição): também não se sabe */
    resp = () => ({ _st: 409, ok: false, ocupada: [{ codigo: 'A-02-01-02', quem: 'adriano', empresa: 'girassol' }], erro: 'A-02-01-02 está com adriano — pra lançar, tire ele da posição (nada foi gravado)' });
    t.clicarAcao('reenviar'); await folga();
    assert.ok(/^⚠️ Não saiu: A-02-01-02 está com adriano/.test(t.msg()) && t.lista().includes('data-acao="reenviar"'), t.msg());
    /* o 502 do Render (sem o corpo do servidor): também sem resposta — fica o mesmo pedido */
    resp = () => 'sem-json';
    t.clicarAcao('reenviar'); await folga();
    assert.ok(/^⚠️ Não saiu: HTTP 502 — toque ↻ Enviar de novo/.test(t.msg()) && t.lista().includes('data-acao="reenviar"'), t.msg());
    /* a tela FECHADA e aberta de novo (recarregada — o mesmo aparelho): volta no sem resposta, no 2º passo, com a mesma caixa */
    const t2 = montar(rotas({ '/localizacao-repor': (p) => resp(p) }), { guardado: t.armazem() });
    await folga();
    assert.ok(t2.lista().includes('<div class="motivo">⏳ uma caixa ficou sem resposta</div>'), 'a linha diz');
    t2.tocar('LUM'); await folga();
    assert.ok(t2.lista().includes('✓ CXM-000301 (de B-05-04-01)') && t2.lista().includes('data-acao="reenviar"') && t2.lista().includes('id="formCasa"'), t2.lista());
    t2.enviar('formCasa', 'A-02-01-02'); await folga();
    assert.deepStrictEqual(ultimo(t2, '/localizacao-repor').corpo, p2, 'a outra tela manda o mesmo');
    /* (o Codex, #1395) o produto SAIU da lista (a casa ficou coberta — talvez pela caixa que abriu): o sem resposta continua à vista, com o
       ↻ Enviar de novo, até a resposta do servidor */
    { const semLum = () => { const r = REPS(); r.reposicoes = r.reposicoes.filter((x) => x.sku !== 'LUM'); return r; };
      const t3 = montar({ '/localizacao-reposicao': semLum, '/localizacao-repor': () => ({ ok: true, repetido: true, de: { endereco: 'B-05-04-01', qtd: 0 }, para: { endereco: 'A-02-01-02', qtd: 14 }, pecas: 12, caixa: 'CXM-000301' }) },
        { guardado: new Map(t.armazem()) });
      await folga();
      assert.ok(t3.lista().includes('<div class="pend"><span class="txt">⏳ <b>LUM</b>: CXM-000301 (de <span class="nw">B-05-04-01</span>) → casa <span class="nw">A-02-01-02</span> ficou sem resposta</span><button type="button" class="peq principal" data-acao="reenviar" data-sku="LUM">'), t3.lista().slice(0, 400));
      t3.clicarAcao('reenviar', 'LUM'); await folga();
      assert.deepStrictEqual([ultimo(t3, '/localizacao-repor').corpo, t3.msg(), t3.lista().includes('class="pend"')], [p2, '✓ CXM-000301 aberta na casa A-02-01-02 — lá agora: 14 peças (já tinha sido aberta)', false]); }
    /* (o Codex, #1395) a LISTA QUE NÃO LÊ (a vizinha fora: 502) não esconde o sem resposta — o reenvio responde antes de a conta ler */
    { const t4 = montar({ '/localizacao-reposicao': () => ({ _st: 502, ok: false, erro: 'sem a resposta da GOOD Import (x)' }),
      '/localizacao-repor': () => ({ ok: true, repetido: true, de: { endereco: 'B-05-04-01', qtd: 0 }, para: { endereco: 'A-02-01-02', qtd: 14 }, pecas: 12, caixa: 'CXM-000301' }) }, { guardado: new Map(t.armazem()) });
      await folga();
      assert.ok(t4.lista().includes('data-acao="reenviar" data-sku="LUM"') && /sem a resposta da GOOD Import/.test(t4.msg()), t4.lista());
      t4.clicarAcao('reenviar', 'LUM'); await folga();
      assert.deepStrictEqual([ultimo(t4, '/localizacao-repor').corpo, t4.lista().includes('class="pend"')], [p2, false], 'respondido, sai (a lista ainda não lê)'); }
    const nGet = quantos(t, '/localizacao-reposicao');
    resp = () => ({ ok: true, de: { endereco: 'B-05-04-01', qtd: 0 }, para: { endereco: 'A-02-01-02', qtd: 14 }, pecas: 12, caixa: 'CXM-000301' });
    t.clicarAcao('reenviar'); await folga();
    assert.deepStrictEqual(ultimo(t, '/localizacao-repor').corpo, p2, 'o mesmo corpo');
    /* deu certo: a mensagem, o bipe, e a lista de novo */
    assert.deepStrictEqual([t.msg(), t.el('msg').className, quantos(t, '/localizacao-reposicao'), t.sons.slice(-1)[0]], ['✓ CXM-000301 aberta na casa A-02-01-02 — lá agora: 14 peças', 'msg ok', nGet + 1, true]);
    assert.ok(t.lista().includes('id="formCaixa"'), 'a mesma ainda aberta (a lista de mentira ainda pede): de novo no 1º passo');
    assert.ok(!t.lista().includes('⏳ uma caixa ficou sem resposta') && !t.lista().includes('data-acao="reenviar"') && t.armazem().get('repor-pendentes:' + marca.PREFIXO) === '{}', 'a resposta chegou: o sem resposta sai'); }
  /* a caixa SEM ETIQUETA, pela posição; a conta que mudou (409 `mudou`): a lista de novo, de volta ao 1º passo */
  { let resp = null;
    const t = montar(rotas({ '/localizacao-repor': (p) => resp(p) }));
    await folga();
    t.tocar('DISCO'); await folga();
    t.enviar('formCaixa', 'c-01-02-02'); await folga();
    assert.ok(t.lista().includes('✓ caixa de C-01-02-02'), t.lista());
    resp = () => ({ _st: 409, ok: false, mudou: true, erro: 'a casa A-02-01-01 ou a reserva mudou agora (outra caixa aberta nela, a separação, uma lista) — DISCO não precisa mais dessa caixa (nada foi aberto)' });
    const nGet = quantos(t, '/localizacao-reposicao');
    t.enviar('formCasa', 'A-02-01-01'); await folga();
    const p = ultimo(t, '/localizacao-repor').corpo;
    assert.deepStrictEqual([p.sku, p.de, p.para, 'caixa' in p], ['DISCO', 'C-01-02-02', 'A-02-01-01', false]);
    assert.deepStrictEqual([/^⚠️ a casa A-02-01-01 ou a reserva mudou agora/.test(t.msg()), quantos(t, '/localizacao-reposicao'), t.lista().includes('id="formCaixa"')], [true, nGet + 1, true]);
    /* ✕ fecha; tocar de novo no mesmo produto também fecha */
    t.clicarAcao('fechar'); await folga();
    assert.ok(!t.lista().includes('id="faz"'));
    t.tocar('DISCO'); t.tocar('DISCO'); await folga();
    assert.ok(!t.lista().includes('id="faz"'), 'o 2º toque fecha');
    /* a posição bipada quando TODAS as caixas que descem têm etiqueta: recusada (bipe a etiqueta) */
    t.tocar('TAMPA'); await folga();
    { const L = t.lista(), i = L.indexOf('id="faz"');
      assert.ok(L.indexOf('<div class="msg alerta">⚠️ a casa A-03-01-01 divide a bandeja com BROCA', i) > i && L.indexOf('<div class="msg alerta">⚠️', i) < L.indexOf('id="formCaixa"'), 'o aviso no detalhe, antes de bipar (o Codex, #1395)'); }
    t.enviar('formCaixa', 'B-06-02-01'); await folga();
    assert.deepStrictEqual([t.msg(), t.lista().includes('id="formCaixa"')], ['⚠️ as caixas que descem pra A-03-01-01 têm etiqueta — bipe a etiqueta CXM da caixa', true]);
    /* "Outra caixa": volta ao 1º passo */
    t.tocar('LUM'); await folga();
    t.enviar('formCaixa', 'CXM-000301'); await folga();
    t.clicarAcao('outra'); await folga();
    assert.ok(t.lista().includes('id="formCaixa"') && !t.lista().includes('id="formCasa"')); }
  /* (o Codex, #1395) a caixa abriu e o Bling NÃO subiu (200 com bling.ok=false): a faixa avisa e o "Tentar de novo" refaz SÓ a localização */
  { let blingResp = { ok: true, bling: { ok: true, localizacao: 'A-02-01-02' } };
    const ab = { ok: true, de: { endereco: 'B-05-04-01', qtd: 0 }, para: { endereco: 'A-02-01-02', qtd: 14 }, pecas: 12, caixa: 'CXM-000301', bling: { ok: false, erro: 'Bling fora' } };
    const t = montar(rotas({ '/localizacao-repor': () => ab, '/localizacao-bling': () => blingResp }));
    await folga();
    t.tocar('LUM'); await folga();
    t.enviar('formCaixa', 'CXM-000301'); await folga();
    t.enviar('formCasa', 'A-02-01-02'); await folga();
    assert.ok(/NÃO subiu \(Bling fora\) <button type="button" class="peq" data-acao="bling" data-sku="LUM">Tentar de novo<\/button>/.test(t.el('bling').innerHTML) && t.el('bling').className === 'msg erro', t.el('bling').innerHTML);
    const nRepor = quantos(t, '/localizacao-repor');
    blingResp = { ok: true, bling: { ok: false, erro: 'ainda fora' } };
    t.clicarAcao('bling', 'LUM'); await folga();
    assert.ok(t.el('bling').innerHTML.includes('ainda fora') && quantos(t, '/localizacao-bling') === 1, 'falhou de novo: a faixa fica');
    blingResp = { ok: true, bling: { ok: true, localizacao: 'A-02-01-02' } };
    t.clicarAcao('bling', 'LUM'); await folga();
    assert.deepStrictEqual([ultimo(t, '/localizacao-bling').corpo, quantos(t, '/localizacao-repor'), t.el('bling').textContent, t.el('bling').className], [{ sku: 'LUM' }, nRepor, '✓ Bling: a localização de LUM subiu', 'msg ok'], 'só a localização: a caixa não abre de novo'); }
  /* (19/12, 8b4c) a caixa aberta e a CASA ESTÁ PRA CONTAR (o `contar` da resposta): a linha diz o porquê e o "Contar ↗" abre a casa no
     📍 Mapeamento; a próxima caixa limpa (e sem `contar`, nada) */
  { let resp = { ok: true, de: { endereco: 'B-05-04-01', qtd: 0 }, para: { endereco: 'A-02-01-02', qtd: 14 }, pecas: 12, caixa: 'CXM-000301', bling: { ok: true },
      contar: { codigo: 'A-02-01-02', motivo: 'classe', classe: 'A', dias: 35, skus: ['LUM'], pecas: 14, porque: 'contagem de rotina: produto A (o A é a cada 30 dias), contada há 35 dias' } };
    const t = montar(rotas({ '/localizacao-repor': () => resp }));
    await folga();
    t.tocar('LUM'); await folga();
    t.enviar('formCaixa', 'CXM-000301'); await folga();
    t.enviar('formCasa', 'A-02-01-02'); await folga();
    assert.strictEqual(t.el('contar').innerHTML, '🔢 Aproveite que a casa A-02-01-02 está aberta: contagem de rotina: produto A (o A é a cada 30 dias), contada há 35 dias ' +
      '<a class="peq" href="' + marca.PREFIXO + '/localizacao?pos=A-02-01-02" target="_blank" rel="noopener">Contar ↗</a>');
    const nPost = quantos(t, '/localizacao-repor');
    resp = Object.assign({}, resp, { contar: null });   /* (o produto continua aberto: a próxima caixa) */
    t.enviar('formCaixa', 'CXM-000301'); await folga();
    t.enviar('formCasa', 'A-02-01-02'); await folga();
    assert.deepStrictEqual([quantos(t, '/localizacao-repor'), t.el('contar').innerHTML], [nPost + 1, ''], 'a próxima caixa limpa; sem `contar`, nada');
    resp = Object.assign({}, resp, { contar: { codigo: 'A-02-01-02', motivo: 'barata', porque: '<b>x</b>' } });
    t.enviar('formCaixa', 'CXM-000301'); await folga();
    t.enviar('formCasa', 'A-02-01-02'); await folga();
    assert.ok(t.el('contar').innerHTML.includes('está aberta: &lt;b&gt;x&lt;/b&gt; <a'), 'o texto do servidor escapado: ' + t.el('contar').innerHTML);
    resp = 'sem-rede';
    t.enviar('formCaixa', 'CXM-000301'); await folga();
    t.enviar('formCasa', 'A-02-01-02'); await folga();
    assert.strictEqual(quantos(t, '/localizacao-repor'), nPost + 3);
    assert.strictEqual(t.el('contar').innerHTML, '', 'a caixa sem resposta: a linha de antes não fica'); }
  /* no NOTEBOOK: o detalhe ao lado (com o produto em cima), a lista sem ele */
  { const t = montar(rotas({}), { largo: true });
    await folga();
    t.tocar('LUM'); await folga();
    assert.ok(!t.lista().includes('id="faz"') && !t.lado().hidden && t.lado().innerHTML.includes('<div class="nome">🔴 Luminária</div>') &&
      t.lado().innerHTML.includes('casa <b class="nw">A-02-01-02</b> · tem 2 → fica 24') && t.el('duas').className === 'duas', t.lado().innerHTML.slice(0, 300)); }
  /* `?sku=`: o link da 📋 tarefa abre direto o produto; o que não está na conta (feito, ou não precisa mais) não abre */
  { const t = montar(rotas({}), { busca: '?sku=disco' });
    await folga();
    assert.ok(t.lista().includes('class="rep aberta" data-sku="DISCO"') && t.lista().includes('id="faz"'));
    const t2 = montar(rotas({}), { busca: '?sku=FITA' });
    await folga();
    assert.ok(!t2.lista().includes('id="faz"'), 'a sem cor não abre');
    const t3 = montar(rotas({}), { busca: '?sku=FITA', largo: true });
    await folga();
    assert.ok(t3.lado().hidden && !t3.lado().innerHTML, 'nem ao lado'); }

  _fim = true;
  console.log('ok — ⬇️ a tela da reposição: a montagem (a marca, os atalhos, a sessão, o desligado, a versão), a lista pela rua da reserva (🔴/🟡; as sem cor dobradas; as 🧩 juntadas da rua na mesma volta — a que não lê, dita), o fazer (embaixo no celular, ao lado no notebook; a caixa CXM da conta ou a posição da sem etiqueta; a casa; deu certo, mudou, casa errada, sem rede com o mesmo envio; ?sku=)');
})().catch((e) => { console.error(e); process.exitCode = 1; });
