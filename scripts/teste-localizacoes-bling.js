'use strict';
/* A RELAÇÃO DAS LOCALIZAÇÕES DO BLING (02/12/2026). O dono: "você consegue me entregar uma relação das localizações todas,
   e seus respectivos produtos? Ou produto a produto e todas as localizações dele" e "vamos pegar o que tem no Bling hoje e
   depois fazer um de-para, porque o estoque antes do WMS tinha outro formato de endereçamento".
   A. a peça (lib/checkout/localizacoes-bling): a foto, a anotação do que o painel grava, o resumo e as duas planilhas
   B. a indexação PROFUNDA do catálogo (a função DE PRODUÇÃO, recortada do ciclo) guarda a foto — só quando termina, só
      no modo profundo, com o nome da variação composto e contando o que o Bling não devolveu
   C. as rotas (rotas-separacao): só admin; o resumo; a planilha (por localização e por produto); gravar a localização
      pelo painel atualiza a foto, e a falha do Bling não
   D. a tela: os botões só pro admin, e a varredura completa com o aviso do galpão parado */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const L = require('../lib/checkout/localizacoes-bling');

const disco = () => { const m = {}; return { m, readJson: (a, p) => (a in m ? JSON.parse(m[a]) : p), writeJson: (a, d) => { m[a] = JSON.stringify(d); } }; };

(async () => {
  /* ── A ── */
  assert.throws(() => L.criar({}), /falta arquivo/);
  assert.strictEqual(L.arquivoAoLadoDe(path.join('/x', 'cache', 'localizacao-log.json')), path.join('/x', 'cache', 'localizacoes-bling.json'));
  assert.deepStrictEqual(['=1+1', '+a', '-a', '@a', 'a=b', 'di"to', 'x;y', '', null, 7].map(L.celula), ['"\'=1+1"', '"\'+a"', '"\'-a"', '"\'@a"', '"a=b"', '"di""to"', '"x;y"', '""', '""', '"7"'], 'célula sempre entre aspas; o que seria fórmula vira texto');
  { const d = disco(); let t = Date.UTC(2026, 11, 2, 8, 0, 0);
    const s = L.criar({ arquivo: 'f', readJson: d.readJson, writeJson: d.writeJson, agora: () => t });
    const VAZIO = { tem: false, feito_em: null, total: 0, com_local: 0, sem_local: 0, locais: 0, sem_detalhe: 0 };
    assert.deepStrictEqual([s.resumo(), s.linhas('local'), s.linhas('produto')], [VAZIO, [], []], 'sem foto: nada');
    assert.strictEqual(s.anotar('PM-1', 'A-1'), false, 'sem foto ainda, a anotação do painel NÃO cria uma (a planilha diria que é o Bling inteiro)');
    assert.strictEqual(d.m.f, undefined);
    assert.deepStrictEqual(s.gravarFoto('x'), { ok: false, erro: 'lista inválida' });
    assert.deepStrictEqual(s.gravarFoto([
      { sku: 'b-10', nome: '=SOMA(A1)', ean: '789', loc: 'A-10' }, { sku: 'B-2', nome: 'Disco; "fino"', loc: 'A-2', kit: true }, { sku: 'c', nome: 'Sem lugar', loc: '' },
      { sku: 'B-10', nome: 'repetido', loc: 'Z' }, { sku: '', loc: 'Q' }, null, { sku: 'D', nome: 'linha\nquebrada', loc: ' a-2 ', kit: 'sim' }], { sem_detalhe: 3 }), { ok: true, total: 4 }, 'SKU repetido (sem ligar pra maiúscula) e sem SKU ficam de fora');
    assert.deepStrictEqual(s.resumo(), { tem: true, feito_em: '2026-12-02T08:00:00.000Z', total: 4, com_local: 3, sem_local: 1, locais: 2, sem_detalhe: 3 }, 'A-2 e a-2 são o MESMO local');
    assert.deepStrictEqual(s.linhas('local'), [['Localização no Bling', 'SKU', 'Produto', 'EAN', 'Kit'],
      ['A-2', 'B-2', 'Disco; "fino"', '', 'kit'], ['a-2', 'D', 'linha quebrada', '', ''], ['A-10', 'b-10', '=SOMA(A1)', '789', ''], ['(sem localização)', 'c', 'Sem lugar', '', '']], 'A-2 antes de A-10; os sem localização por último; kit só com true');
    assert.deepStrictEqual(s.linhas('produto'), [['SKU', 'Produto', 'EAN', 'Localização no Bling', 'Kit'],
      ['B-2', 'Disco; "fino"', '', 'A-2', 'kit'], ['b-10', '=SOMA(A1)', '789', 'A-10', ''], ['c', 'Sem lugar', '', '', ''], ['D', 'linha quebrada', '', 'a-2', '']]);
    assert.deepStrictEqual(s.linhas('qualquer'), s.linhas('local'), 'o padrão é por localização');
    assert.strictEqual(s.csv('local'), '\ufeff"Localização no Bling";"SKU";"Produto";"EAN";"Kit"\r\n"A-2";"B-2";"Disco; ""fino""";"";"kit"\r\n"a-2";"D";"linha quebrada";"";""\r\n"A-10";"b-10";"\'=SOMA(A1)";"789";""\r\n"(sem localização)";"c";"Sem lugar";"";""\r\n');
    /* Codex #1075 — o WMS grava no Bling TODAS as posições do produto num texto só ("A-01-01-01, B-01-01-01"): por
       localização, o produto entra em CADA posição (e elas são contadas uma a uma); por produto, o texto inteiro fica.
       Localização do formato antigo com vírgula NÃO é separada (não dá pra saber se a vírgula separa) */
    { const dw = disco(), w = L.criar({ arquivo: 'w', readJson: dw.readJson, writeJson: dw.writeJson, agora: () => t });
      w.gravarFoto([{ sku: 'X', nome: 'Em dois', loc: 'A-01-01-01, b-01-01-01' }, { sku: 'Y', nome: 'Só no A', loc: 'A-01-01-01' }, { sku: 'Z', nome: 'Só no B', loc: 'B-01-01-01' },
        { sku: 'V', nome: 'Antigo com vírgula', loc: 'P3, fundo' }, { sku: 'M', nome: 'Misturado', loc: 'A-01-01-01, corredor' }, { sku: 'R', nome: 'Repetido', loc: 'C-02-01-01,C-02-01-01 , ' }]);
      assert.deepStrictEqual(w.linhas('local').slice(1).map((l) => l[0] + '=' + l[1]),
        ['A-01-01-01=X', 'A-01-01-01=Y', 'A-01-01-01, corredor=M', 'B-01-01-01=X', 'B-01-01-01=Z', 'C-02-01-01=R', 'P3, fundo=V'], 'X aparece no A e no B; o antigo e o misturado ficam inteiros; o repetido uma vez');
      assert.deepStrictEqual(w.linhas('produto').slice(1).filter((l) => l[0] === 'X' || l[0] === 'R').map((l) => l[3]), ['C-02-01-01,C-02-01-01 ,', 'A-01-01-01, b-01-01-01'], 'por produto: o texto do Bling como está');
      assert.strictEqual(w.resumo().locais, 5, 'A, B, C, o antigo e o misturado — não "A, B" como um local a mais'); }
    /* 12/12 — O TEXTO QUE O WMS GRAVA (o dono: "Apenas coloque um / ou ; separando as posições"; o Bling aceita 50 caracteres; "Se
       zerou em todos lugares … alguma sinalização SEM ESTOQUE"): "/" entre as posições, em ordem; o que não cabe nos 50 — ficam
       as de mais peças e "+N"; sem posição, SEM ESTOQUE */
    { const a = (endereco, qtd) => ({ endereco, qtd });
      assert.deepStrictEqual([L.textoDoWms([]), L.textoDoWms(null), L.textoDoWms([a('B-01-01-01', 1), a(' a-08-05-01 ', 2), a('B-01-01-01', 3)])], ['SEM ESTOQUE', 'SEM ESTOQUE', 'A-08-05-01/B-01-01-01'],
        'sem posição: SEM ESTOQUE; em ordem, sem repetir, como o WMS escreve');
      const quatro = [a('D-02-01-01', 3), a('A-01-01-01', 5), a('C-01-01-01', 9), a('B-01-01-01', 1)];
      assert.deepStrictEqual([L.textoDoWms(quatro), L.textoDoWms(quatro).length], ['A-01-01-01/B-01-01-01/C-01-01-01/D-02-01-01', 43], 'quatro cabem nos 50');
      const cinco = quatro.concat([a('E-01-01-01', 2)]), t5 = L.textoDoWms(cinco);
      assert.deepStrictEqual([t5, t5.length <= L.MAX_BLING, L.MAX_BLING], ['A-01-01-01/C-01-01-01/D-02-01-01/E-01-01-01/+1', true, 50], 'cinco: fica de fora a de menos peças (B, 1) e o "+1" diz');
      const sete = [1, 2, 3, 4, 5, 6, 7].map((i) => a('AB-1' + i + '-01-01', i)), t7 = L.textoDoWms(sete);
      assert.deepStrictEqual([t7, t7.length], ['AB-14-01-01/AB-15-01-01/AB-16-01-01/AB-17-01-01/+3', 50], 'endereço de 11 letras: quatro e "+3" — os 50 cheios');
      /* a relação lê o formato novo (e o "+N" não é lugar); o SEM ESTOQUE fica como está */
      const dn = disco(), wn = L.criar({ arquivo: 'n', readJson: dn.readJson, writeJson: dn.writeJson, agora: () => t });
      wn.gravarFoto([{ sku: 'X', nome: 'Em dois', loc: 'A-01-01-01/b-01-01-01' }, { sku: 'Y', nome: 'Muitos', loc: t5 }, { sku: 'Z', nome: 'Zerado', loc: 'SEM ESTOQUE' }, { sku: 'V', nome: 'Antigo com barra', loc: 'P3/fundo' }]);
      assert.deepStrictEqual(wn.linhas('local').slice(1).map((l) => l[0] + '=' + l[1]),
        ['A-01-01-01=X', 'A-01-01-01=Y', 'B-01-01-01=X', 'C-01-01-01=Y', 'D-02-01-01=Y', 'E-01-01-01=Y', 'P3/fundo=V', 'SEM ESTOQUE=Z'], 'o "/" separa; o "+1" não é lugar; o antigo com barra fica inteiro'); }
    /* o que o painel grava depois: a foto acompanha (a data da foto não muda; o que a varredura não viu entra) */
    t += 3600000;
    assert.deepStrictEqual([s.anotar(' c ', 'B-1'), s.anotar('NOVO', 'B-1'), s.anotar('b-10', ''), s.anotar('', 'x'), s.anotar('__proto__', 'p')], [true, true, true, false, true]);
    assert.deepStrictEqual(s.resumo(), { tem: true, feito_em: '2026-12-02T08:00:00.000Z', total: 6, com_local: 5, sem_local: 1, locais: 3, sem_detalhe: 3 });
    assert.deepStrictEqual(s.linhas('produto').slice(1).map((l) => l[0] + '=' + l[3] + '|' + l[1]), ['__proto__=p|', 'B-2=A-2|Disco; "fino"', 'b-10=|=SOMA(A1)', 'c=B-1|Sem lugar', 'D=a-2|linha quebrada', 'NOVO=B-1|'], 'o nome e o kit de quem já estava ficam');
    assert.strictEqual(JSON.parse(d.m.f).itens.C.visto_em, '2026-12-02T09:00:00.000Z');
    assert.strictEqual({}.p, undefined, 'nada vaza pro protótipo');
    /* arquivo estragado = sem foto (não inventa) */
    for (const ruim of ['null', '[]', '{"itens":{}}', '{"feito_em":"x","itens":[]}', '{"feito_em":"x"}']) { d.m.f = ruim; assert.deepStrictEqual([s.resumo().tem, s.linhas('local'), s.anotar('a', 'b')], [false, [], false], ruim); }
    /* texto comprido é cortado; item estragado dentro do arquivo é pulado */
    s.gravarFoto([{ sku: 'L', nome: 'n'.repeat(400), loc: 'x'.repeat(400) }]);
    assert.deepStrictEqual(s.linhas('produto')[1].map((c) => c.length), [1, 300, 0, 300, 0]);
    d.m.f = JSON.stringify({ feito_em: '2026-12-02T08:00:00.000Z', itens: { A: null, B: 'x', C: { nome: 'sem sku' }, D: { sku: 'd', loc: 'P' } } });
    assert.deepStrictEqual([s.resumo().total, s.linhas('local').slice(1)], [1, [['P', 'd', '', '', '']]]); }

  /* ── B ── a indexação de produção, recortada do ciclo e rodada com um Bling de mentira */
  { const src = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'ciclo-empresa.js'), 'utf8');
    const fn = /  async function indexarCatalogoCompleto\(opcoes\) \{[\s\S]*?\n  \}\n/.exec(src);
    assert.ok(fn, 'não achei a indexação do catálogo');
    const rodar = async (o) => {
      const d = disco(), detalhes = [], esquecidos = [];
      const deps = { blingGet: async (u) => { const pg = Number(/pagina=(\d+)/.exec(u)[1]); if (o.falhaNaPagina === pg) return { ok: false, status: 400 }; return { ok: true, data: { data: o.paginas[pg - 1] || [] } }; },
        produtoDetalhe: async (id) => { detalhes.push(id); return (o.detalhes || {})[id] || null; }, sleep: async () => {}, ENV: 'T',
        o: { produtos: o.semEsquecer ? {} : { esquecerDetalhe: (id) => { esquecidos.push(id); assert.ok(!detalhes.includes(id), 'esquece ANTES de ler o ' + id); } } },
        getPossiveisGtins: (p) => [p.gtin].filter(Boolean), codigosDaEmbalagem: (p) => require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false }) } }).codigosDaEmbalagem(p), primeiraImagem: (p) => p.imagemURL || null,
        localizacaoDeProduto: (p) => String((p && p.estoque && p.estoque.localizacao) || '').trim(),
        readJson: d.readJson, writeJson: d.writeJson, EAN_INDEX_FILE: 'idx', EAN_INDEX_STATUS_FILE: 'st', LOC_LOG_FILE: path.join('cache', 'localizacao-log.json'),
        require: (m) => (m === './localizacoes-bling' ? (o.pecaQuebrada ? { criar: () => { throw new Error('peça fora'); }, arquivoAoLadoDe: L.arquivoAoLadoDe } : L) : require(m)), console: { warn() {}, log() {} } };
      const nomes = Object.keys(deps);
      const f = new Function(...nomes, 'let idxStatus = { rodando: false };\n' + fn[0] + '\nreturn { indexar: indexarCatalogoCompleto, st: () => idxStatus };')(...nomes.map((n) => deps[n]));
      await f.indexar(o.opcoes);
      const arq = path.join('cache', 'localizacoes-bling.json');
      return { st: f.st(), foto: d.m[arq] ? JSON.parse(d.m[arq]) : null, idx: d.m.idx ? JSON.parse(d.m.idx) : null, detalhes, esquecidos, d, arq };
    };
    const paginas = [[{ id: 1, codigo: 'PAI-X', nome: 'Lixa Disco', gtin: '7890000000011' }, { id: 2, codigo: 'lixa-100', nome: 'GRÃO:g100', gtin: '7890000000028', idProdutoPai: 1 }],
      [{ id: 3, codigo: 'KIT-1', nome: 'Kit 10 lixas', gtin: '7890000000035' }, { id: 4, codigo: 'SEM-EAN', nome: 'Sem EAN' }, { id: 5, codigo: 'SUMIU', nome: 'O Bling não devolve', gtin: '7890000000059' }]];
    const detalhes = { 1: { id: 1, codigo: 'PAI-X', nome: 'Lixa Disco', gtin: '7890000000011', formato: 'V', estoque: { localizacao: '' } },
      2: { id: 2, codigo: 'lixa-100', nome: 'GRÃO:g100', gtin: '7890000000028', estoque: { localizacao: ' P3-B ' }, variacao: { produtoPai: { id: 1 } } },
      3: { id: 3, codigo: 'KIT-1', nome: 'Kit 10 lixas', gtin: '7890000000035', formato: 'E', estoque: { localizacao: 'P1-A' } },
      4: { id: 4, codigo: 'SEM-EAN', nome: 'Sem EAN', estoque: { localizacao: 'P1-A' } } };
    /* profundo e completo: a foto sai, com o nome da variação composto, o kit marcado, e a conta do que o Bling não devolveu */
    { const r = await rodar({ paginas, detalhes, opcoes: { profundo: true } });
      assert.deepStrictEqual([r.st.abortou, r.st.erro, r.st.localizacoes, r.st.localizacoes_sem_detalhe, r.st.localizacoes_erro], [undefined, null, 4, 1, undefined], JSON.stringify(r.st));
      assert.deepStrictEqual(r.detalhes, [1, 2, 3, 4, 5], 'o modo profundo já buscava o detalhe de todos: nenhuma chamada a mais');
      /* Codex #1075 — a varredura profunda lê do Bling AGORA: esquece o detalhe guardado de cada produto antes de ler */
      assert.deepStrictEqual(r.esquecidos, [1, 2, 3, 4, 5]);
      assert.deepStrictEqual([r.foto.sem_detalhe, Object.keys(r.foto.itens), /^\d{4}-\d\d-\d\dT/.test(r.foto.feito_em)], [1, ['PAI-X', 'LIXA-100', 'KIT-1', 'SEM-EAN'], true]);
      assert.deepStrictEqual(r.foto.itens['LIXA-100'], { sku: 'lixa-100', nome: 'Lixa Disco GRÃO:g100', ean: '7890000000028', loc: 'P3-B', kit: false }, 'o nome da variação com o do pai, como no índice');
      assert.deepStrictEqual([r.foto.itens['KIT-1'].kit, r.foto.itens['KIT-1'].loc, r.foto.itens['PAI-X'].kit, r.foto.itens['PAI-X'].loc, r.foto.itens['SEM-EAN']], [true, 'P1-A', true, '', { sku: 'SEM-EAN', nome: 'Sem EAN', ean: '', loc: 'P1-A', kit: false }]);
      assert.ok(r.idx && r.idx['7890000000028'] && r.idx['sku:SEM-EAN'], 'o índice continua saindo'); }
    /* varredura rasa (a do botão de sempre): NÃO mexe na foto — ela não leu localização nenhuma */
    { const r = await rodar({ paginas, detalhes, opcoes: {} });
      assert.deepStrictEqual([r.foto, r.st.localizacoes, r.detalhes, !!r.idx, r.esquecidos], [null, undefined, [4], true, []], 'só o produto sem EAN pede o detalhe, a foto não é tocada — e a rasa aproveita o detalhe guardado, como sempre'); }
    /* empresa cuja peça de produtos não sabe esquecer (peça antiga): a varredura profunda roda do mesmo jeito */
    { const r = await rodar({ paginas, detalhes, opcoes: { profundo: true }, semEsquecer: true });
      assert.deepStrictEqual([r.st.erro, r.st.localizacoes, r.detalhes], [null, 4, [1, 2, 3, 4, 5]]); }
    /* a peça de produção: esquecer UM produto faz a próxima leitura ir ao Bling; os outros continuam guardados */
    { let n = 0, loc = 'A-1';
      const P = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet: async (u) => { n++; return { ok: true, data: { data: { id: Number(u.split('/').pop()), estoque: { localizacao: loc } } } }; } } });
      assert.deepStrictEqual([(await P.produtoDetalhe(7)).estoque.localizacao, (await P.produtoDetalhe(8)).id, n], ['A-1', 8, 2]);
      loc = 'B-2';
      assert.deepStrictEqual([(await P.produtoDetalhe(7)).estoque.localizacao, n], ['A-1', 2], 'o guardado não tem prazo');
      P.esquecerDetalhe(7);
      assert.deepStrictEqual([(await P.produtoDetalhe(7)).estoque.localizacao, n, (await P.produtoDetalhe(8)).estoque.localizacao, n], ['B-2', 3, 'A-1', 3], 'só o esquecido é lido de novo'); }
    { const r = await rodar({ paginas, detalhes });
      assert.deepStrictEqual([r.foto, !!r.idx], [null, true], 'sem opções = rasa'); }
    /* varredura profunda que ABORTA: nem índice nem foto (parcial engana) */
    { const r = await rodar({ paginas, detalhes, opcoes: { profundo: true }, falhaNaPagina: 2 });
      assert.deepStrictEqual([r.st.abortou, r.foto, r.idx, r.st.localizacoes], [true, null, null, undefined]); }
    /* a peça da relação falhar não derruba a indexação: o índice sai e o status diz o que houve */
    { const r = await rodar({ paginas, detalhes, opcoes: { profundo: true }, pecaQuebrada: true });
      assert.deepStrictEqual([r.st.abortou, !!r.idx, r.foto, r.st.localizacoes_erro, r.st.rodando], [undefined, true, null, 'peça fora', false]); }
  }

  /* ── C ── as rotas */
  { const R = require('../lib/checkout/rotas-separacao');
    const mundo = (o) => { const d = disco(), LOG = path.join('cache', 'localizacao-log.json'), opc = o || {}; let loc = {};
      const cfg = { prefixo: '/g', tag: 'GIRASSOL', json: (res, st, obj) => { res.st = st; res.o = obj; }, readBody: async (req) => req.corpo || {}, readJson: d.readJson, writeJson: d.writeJson,
        blingGet: async () => (opc.semProduto ? { ok: true, data: { data: [] } } : { ok: true, data: { data: [{ id: 77, codigo: 'PM-1' }] } }),
        blingWrite: async () => (opc.blingRecusa ? { ok: false, status: 422, data: { error: { description: 'recusado' } } } : { ok: true, status: 200 }),
        lerReservas: () => ({}), locCache: () => loc, localizacaoDeProduto: () => '', salvarLoc: (m) => { loc = m; }, montarSeparacao: () => ({ linhas: [] }), montarSeparacaoPorPedido: () => ({}),
        RESERVAS_FILE: 'r', LOC_LOG_FILE: LOG };
      const h = R.criar(cfg); if (!opc.semRegra) h.souAdmin = (nome) => nome === 'diego';
      const s = L.criar({ arquivo: L.arquivoAoLadoDe(LOG), readJson: d.readJson, writeJson: d.writeJson });
      const chama = async (method, caminho, req) => { const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(b) { this.corpo = b; } };
        const tratou = await h(Object.assign({ headers: {} }, req), res, new URL('http://x' + caminho), method); return Object.assign(res, { tratou }); };
      return { h, s, chama, d }; };
    const ADM = { _op: 'diego' }, EST = { _op: 'joao' };
    { const M = mundo();
      /* só admin: o estoquista, quem não tem sessão e nome vazio levam 403 nas duas; a chave de admin passa */
      for (const c of ['/g/localizacoes-bling', '/g/localizacoes-bling.csv', '/g/localizacoes-bling.csv?por=produto']) for (const req of [EST, {}, { _op: '' }, { _op: 'admin-key' }]) {
        const x = await M.chama('GET', c, req); assert.deepStrictEqual([x.tratou, x.st, x.o.ok, x.o.precisa_admin, x.corpo], [true, 403, false, true, undefined], c + ' ' + JSON.stringify(req)); }
      assert.strictEqual((await M.chama('GET', '/g/localizacoes-bling', { _op: 'x', _admKey: true })).st, 200, 'a chave de admin passa');
      /* sem foto: o resumo diz que não tem; a planilha é 404 com o que fazer */
      let x = await M.chama('GET', '/g/localizacoes-bling', ADM);
      assert.deepStrictEqual([x.st, x.o], [200, { ok: true, tem: false, feito_em: null, total: 0, com_local: 0, sem_local: 0, locais: 0, sem_detalhe: 0 }]);
      x = await M.chama('GET', '/g/localizacoes-bling.csv', ADM);
      assert.ok(x.st === 404 && x.o.ok === false && /varredura completa/.test(x.o.erro) && /fora do horário/.test(x.o.erro), JSON.stringify(x.o));
      assert.deepStrictEqual([(await M.chama('POST', '/g/localizacoes-bling', ADM)).tratou, (await M.chama('GET', '/outra/localizacoes-bling', ADM)).tratou], [false, false], 'só GET, só no prefixo da empresa');
      /* gravar pelo painel SEM foto: grava no Bling normalmente e não cria foto */
      x = await M.chama('POST', '/g/salvar-localizacao', { _op: 'joao', corpo: { sku: 'PM-1', localizacao: 'P9' } });
      assert.deepStrictEqual([x.o.ok, M.s.resumo().tem], [true, false]);
      /* com a foto: o resumo e as duas planilhas */
      M.s.gravarFoto([{ sku: 'PM-1', nome: 'Perna', ean: '789', loc: 'P1-A' }, { sku: 'X-2', nome: 'Outro', loc: '' }], { sem_detalhe: 2 });
      x = await M.chama('GET', '/g/localizacoes-bling', ADM);
      assert.deepStrictEqual([x.o.ok, x.o.tem, x.o.total, x.o.com_local, x.o.sem_local, x.o.locais, x.o.sem_detalhe], [true, true, 2, 1, 1, 1, 2]);
      const dia = String(x.o.feito_em).slice(0, 10);
      x = await M.chama('GET', '/g/localizacoes-bling.csv', ADM);
      assert.deepStrictEqual([x.st, x.h['Content-Type'], x.h['Content-Disposition'], x.h['Cache-Control'], x.h['Content-Length']], [200, 'text/csv; charset=utf-8', 'attachment; filename="localizacoes-bling-girassol-por-local-' + dia + '.csv"', 'no-store', x.corpo.length]);
      assert.strictEqual(x.corpo.toString('utf8'), M.s.csv('local')); assert.ok(x.corpo.toString('utf8').startsWith('\ufeff"Localização no Bling";"SKU"'));
      x = await M.chama('GET', '/g/localizacoes-bling.csv?por=produto', ADM);
      assert.deepStrictEqual([x.h['Content-Disposition'], x.corpo.toString('utf8')], ['attachment; filename="localizacoes-bling-girassol-por-produto-' + dia + '.csv"', M.s.csv('produto')]);
      assert.strictEqual((await M.chama('GET', '/g/localizacoes-bling.csv?por=__proto__', ADM)).corpo.toString('utf8'), M.s.csv('local'), 'outro valor = por localização');
      /* o painel (ou o WMS) grava a localização no Bling: a foto acompanha */
      x = await M.chama('POST', '/g/salvar-localizacao', { _op: 'joao', corpo: { sku: 'PM-1', localizacao: 'D-01-05-01' } });
      assert.deepStrictEqual([x.o.ok, M.s.linhas('produto').slice(1).map((l) => l[0] + '=' + l[3])], [true, ['PM-1=D-01-05-01', 'X-2=']]);
      x = await M.h.salvarLocalizacao('PM-1', 'D-02-01-01', 'wms');
      assert.deepStrictEqual([x.ok, M.s.linhas('produto')[1][3]], [true, 'D-02-01-01'], 'a gravação que o WMS usa também atualiza'); }
    /* o Bling recusou, ou o produto não existe: a foto NÃO muda */
    for (const opc of [{ blingRecusa: true }, { semProduto: true }]) { const M = mundo(opc);
      M.s.gravarFoto([{ sku: 'PM-1', nome: 'Perna', loc: 'P1-A' }]);
      const x = await M.chama('POST', '/g/salvar-localizacao', { _op: 'joao', corpo: { sku: 'PM-1', localizacao: 'ERRADO' } });
      assert.deepStrictEqual([x.o.ok, M.s.linhas('produto')[1][3]], [false, 'P1-A'], JSON.stringify(opc)); }
    /* a foto não poder ser gravada não desfaz a gravação no Bling (que já aconteceu) */
    { const M = mundo(); M.s.gravarFoto([{ sku: 'PM-1', loc: 'P1-A' }]);
      const arq = L.arquivoAoLadoDe(path.join('cache', 'localizacao-log.json')), wj = M.d.writeJson, avisos = [], w = console.warn, lg = console.log;
      console.warn = (m) => avisos.push(String(m)); console.log = () => {};
      try { const R2 = require('../lib/checkout/rotas-separacao');
        const h2 = R2.criar({ prefixo: '/g', tag: 'T', json: () => {}, readBody: async () => ({}), readJson: M.d.readJson, writeJson: (a, v) => { if (a === arq) throw new Error('disco cheio'); wj(a, v); },
          blingGet: async () => ({ ok: true, data: { data: [{ id: 1, codigo: 'PM-1' }] } }), blingWrite: async () => ({ ok: true }), lerReservas: () => ({}), locCache: () => ({}), localizacaoDeProduto: () => '', salvarLoc: () => {},
          montarSeparacao: () => ({}), montarSeparacaoPorPedido: () => ({}), RESERVAS_FILE: 'r', LOC_LOG_FILE: path.join('cache', 'localizacao-log.json') });
        const r = await h2.salvarLocalizacao('PM-1', 'NOVO', 'x');
        assert.deepStrictEqual([r.ok, r.localizacao, avisos.length, /relação das localizações não atualizada \(PM-1\): disco cheio/.test(avisos[0])], [true, 'NOVO', 1, true]); }
      finally { console.warn = w; console.log = lg; } }
    /* sem a regra de admin ligada (ligação antiga): ninguém passa pelo nome */
    { const M = mundo({ semRegra: true }); assert.deepStrictEqual([(await M.chama('GET', '/g/localizacoes-bling', ADM)).st, (await M.chama('GET', '/g/localizacoes-bling.csv', ADM)).st], [403, 403]); }
    /* a ligação: rotas-operacao entrega a regra de admin do galpão (lista vazia = ninguém) */
    const op = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-operacao.js'), 'utf8');
    assert.ok(op.includes('\n  _rotasSeparacao.souAdmin = _souAdminGalpao;\n') && op.indexOf('_rotasSeparacao.souAdmin = _souAdminGalpao;') > op.indexOf('const _souAdminGalpao = '), 'rotas-operacao liga a relação com a regra de admin');
  }

  /* ── D ── a tela */
  { const tela = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
    assert.ok(tela.includes("(souAdmin()?'<div id=\"relLoc\" style=\"font-size:12px;color:var(--mut);margin-top:6px;line-height:1.5\"></div>':'')+"), 'o quadro da relação só entra pro admin');
    assert.ok(tela.includes('  if(souAdmin()){ pollIndexar(); verRelacaoLoc(); }\n'));
    const a = tela.indexOf('async function verRelacaoLoc(){'), b = tela.indexOf('async function lerLocalizacoesDoBling(){'), c = tela.indexOf('\n}\n', b);
    assert.ok(a > 0 && b > a && c > b);
    const ver = tela.slice(a, b), lerB = tela.slice(b, c);
    assert.ok(ver.includes("api('{{PREFIXO}}/localizacoes-bling')") && ver.includes('href="{{PREFIXO}}/localizacoes-bling.csv?por=local" download') && ver.includes('href="{{PREFIXO}}/localizacoes-bling.csv?por=produto" download'));
    assert.ok(ver.includes("if(!r.tem){") && ver.includes('ainda não foi lida') && ver.includes('r.sem_detalhe>0') && ver.includes('ficaram de fora'), 'diz quando não tem foto e quando faltou produto');
    assert.ok(!/\+\s*r\.(?!total|com_local|locais|sem_local|sem_detalhe|feito_em)\w+/.test(ver) && /n\(r\.total\)/.test(ver) && !/innerHTML[^;]*\+\s*r\.erro/.test(ver), 'só números e a data vão pro HTML');
    assert.ok(lerB.includes("if(!souAdmin()){ toast('Só admin'); return; }") && lerB.includes("indexar-catalogo?profundo=1&op='") && /GALPÃO PARADO/.test(lerB) && /uma chamada ao Bling por produto/.test(lerB) && lerB.indexOf('confirm(') < lerB.indexOf('indexar-catalogo') && /\n  if\(!confirm\('Ler as localizações de TODOS os produtos no Bling\?[^\n]*'\)\) return;\n/.test(lerB), 'a varredura completa pede confirmação (e para se a pessoa cancelar), com o aviso do galpão parado');
    assert.ok(tela.includes('    if(idxEstavaRodando){ idxEstavaRodando = false; verRelacaoLoc(); }') && tela.includes('    idxEstavaRodando = true;\n'), 'quando a varredura termina, a relação é relida'); }

  console.log('✓ teste-localizacoes-bling: a relação das localizações do Bling (foto da varredura profunda, planilha por localização e por produto, só admin)');
})().catch((e) => { console.error(e); process.exit(1); });
