'use strict';
/* 23/12/2026 — O QUE O SISTEMA JÁ CONTA NÃO SE LANÇA DE NOVO (lib/dre-ja-contado; o dono: "Tem q ver tudo q o dashboard contabiliza e não
   deixar duplicar"), com o código de produção.
     A  as descrições como as pessoas escrevem: as que dobrariam param, as que são gasto a mais não;
     B  as categorias da fatura do ML que o DRE conta (lib/checkout/ml-tarifa-categoria) têm regra aqui;
     C  criar e mudar: 409 sem gravar; com `ciente` entra; na categoria que não soma, nem pergunta; o já aceito não pergunta de novo;
     D  a tela: pergunta, e só manda de novo com o "sim". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const JC = require('../lib/dre-ja-contado');
const DL = require('../lib/dre-lancamentos');
const DC = require('../lib/dre-config');
const { _mlbCategoria } = require('../lib/checkout/ml-tarifa-categoria');
const id = (descricao, fornecedor) => { const r = JC.conferir({ descricao, fornecedor }); return r && r.id; };

(async () => {
  /* ═══ A ═══ */
  for (const [t, quer] of [['Página EShop MLivre - Manutenção Mensal', 'ml-pagina'], ['Tarifa de manutenção da Minha página Mercado Livre', 'ml-pagina'], ['Adição Dinheiro Programa Decola MLivre', 'ml-decola'],
    ['Frete FULL MLivre', 'ml-full'], ['FULL MLivre - Coleta, Envio N.º 123', 'ml-full'], ['FULL MLivre Coleta', 'ml-full'], ['Recarga Shopee Ads', 'ads'], ['Publicidade Mercado Livre novembro', 'ads'],
    ['Comissão Magalu', 'comissao'], ['Tarifas TikTok Shop', 'comissao'], ['Motoboy quinzena', 'flex'], ['Entregas Flex 1ª quinzena', 'flex'], ['DAS 11/2026', 'das'], ['DAS', 'das'], ['Guia DAS novembro', 'das'], ['Simples Nacional nov', 'das'],
    ['Compra de mercadoria China', 'mercadoria'], ['Pagamento do container', 'mercadoria']]) assert.strictEqual(id(t), quer, t);
  assert.strictEqual(id('Coleta do Full', 'Mercado Livre'), 'ml-full', 'o canal pode estar no fornecedor');
  for (const t of ['Aluguel - Fullfilment Estoque', 'Frete Full Magalu', 'Coleta FULL Magalu', 'Erro Estoque. Faltou 1 lâmpada, NF-e 10/2, MLivre FULL', 'Ifood Conteiner', 'Adição Saldo MelhorEnvio - FRETES', 'Lalamove', 'ENEL', 'Sabesp',
    'Troca das lâmpadas do galpão', 'Pagamento das férias', 'das 2 caixas', 'Página do site', 'TikTok Ads recarga', 'Certificado digital', 'BLING', 'Contabilidade', 'Seguro', 'Marketing Instagram', 'HTML do site', '']) assert.strictEqual(id(t), null, t);
  assert.strictEqual(JC.conferir(null), null);

  /* ═══ B ═══ o que a fatura do ML classifica como despesa do período */
  const TEXTOS = { assinatura: ['Tarifa de manutenção da Minha página', 'ml-pagina'], decola: ['Programa Decola', 'ml-decola'], full: ['Tarifa de armazenamento Full', 'ml-full'], ads: ['Campanhas de publicidade - Product Ads', 'ads'],
    imposto: ['Cobrança do diferencial de alíquota (ICMS-DIFAL)', 'ml-imposto'], devolucao: ['Tarifa por devolução', 'ml-devolucao'] };
  const soma = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'dashboard.html'), 'utf8').match(/const soma = ((?:\(c\.\w+\|\|0\)\+?)+);/);
  const somadas = soma[1].match(/c\.(\w+)/g).map((x) => x.slice(2));
  assert.ok(somadas.length >= 6);
  for (const cat of somadas) {
    assert.ok(TEXTOS[cat], 'o dashboard passou a somar "' + cat + '" da fatura do ML: ponha a regra em lib/dre-ja-contado e o texto aqui');
    const [linha, quer] = TEXTOS[cat];
    assert.strictEqual(_mlbCategoria(linha), cat, linha); assert.strictEqual(id(linha, 'Mercado Livre'), quer, linha); }
  for (const [t, quer] of [['Devolução Shopee', 'shopee-carteira'], ['Armazenagem FBS Shopee', 'shopee-carteira'], ['Antecipação Mercado Livre', 'comissao']]) assert.strictEqual(id(t), quer, t);
  assert.strictEqual(id('Devolução cliente, erro da expedição NF 513'), null);
  /* 25/12: o dono — "esse ICMS é o difal de uma compra de lâmpada": é custo da mercadoria. Pergunta, no Simples; no Presumido quem responde é a guia */
  for (const t of ['DARE ICMS compra SC x SP', 'DARE ICMS - Fornecedor', 'DIFAL compra lâmpadas', 'Substituição tributária nota 10']) assert.strictEqual(id(t), 'icms-compra', t);
  assert.strictEqual(JC.conferir({ descricao: 'DARE ICMS compra' }, true).id, 'guia-presumido'); assert.strictEqual(id('ICMS DIFAL Mercado Livre'), 'ml-imposto'); for (const t of ['Certidão da prefeitura, TFE', 'GNRE DIFAL MG', 'DIFAL da venda 123']) assert.strictEqual(id(t), null, t);

  /* ═══ C ═══ */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drejc-')), arq = DL.arquivo(dir), cfg = DC.padrao();
  let n = 0;
  const d = (o) => Object.assign({ categoria: 'sistemas-e-software', socio: null, fornecedor: '', descricao: 'Página EShop MLivre', centavos: 9900, mes: '2026-12', vencimento: null, status: 'previsto', obs: '' }, o);
  const criar = (o, x) => DL.agir(arq, cfg, Object.assign({ acao: 'criar', pedido: 'pedido-' + (++n), dados: d(o) }, x), 'diego', Date.now());
  let r = criar();
  assert.deepStrictEqual([r.ok, r.status, r.duplica], [false, 409, 'ml-pagina']); assert.ok(/duas vezes.*fatura do Mercado Livre/.test(r.erro)); assert.ok(!fs.existsSync(arq), 'não gravou');
  assert.strictEqual(criar({}, { ciente: 'flex' }).duplica, 'ml-pagina', 'o "sim" de outro aviso não vale');
  assert.strictEqual(criar({ categoria: 'cobrancas-dos-marketplaces' }).ok, true, 'na categoria que não soma, guarda o recibo sem perguntar');
  assert.strictEqual(criar({ categoria: 'motoboy-flex', descricao: 'Motoboy quinzena' }).ok, true);
  r = criar({}, { ciente: 'ml-pagina' }); assert.ok(r.ok, r.erro);
  const muda = (l, o, x) => DL.agir(arq, cfg, Object.assign({ acao: 'mudar', id: l.id, rev: l.rev, dados: d(o) }, x), 'diego', Date.now());
  r = muda(r.lancamento, { centavos: 10900 }); assert.ok(r.ok, 'o já aceito não pergunta de novo');
  assert.strictEqual(muda(r.lancamento, { descricao: 'Motoboy Flex' }).duplica, 'flex', 'virou outra coisa que dobra: pergunta');
  const luz = criar({ descricao: 'ENEL' }).lancamento; assert.strictEqual(muda(luz, {}).duplica, 'ml-pagina');
  const guardada = criar({ categoria: 'cobrancas-dos-marketplaces', descricao: 'Página MLivre' }).lancamento;
  assert.strictEqual(muda(guardada, { descricao: 'Página MLivre' }).duplica, 'ml-pagina', 'passar da categoria que não soma pra despesa: pergunta');
  assert.deepStrictEqual(DL.doMes(arq, cfg, '2026-12').totais.despesa, { previsto: 10900 + 9900, confirmado: 0 });
  fs.rmSync(dir, { recursive: true, force: true });

  /* ═══ D ═══ */
  const html = require('../lib/checkout/painel/dre-lancamentos').renderizar({ LOGO: '/l.png', PREFIXO: '/g', NOME: 'X' });
  const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  for (const sim of [true, false]) {
    const idas = [], perguntas = [], el = {}; const pega = (i) => el[i] || (el[i] = { textContent: '', className: '', innerHTML: '', setAttribute() {}, querySelector: () => null, append() {}, prepend() {} });
    const t = new Function('document', 'window', 'location', 'history', 'fetch', 'confirm', js + '\nreturn { gravarLancamento };')({ getElementById: pega, addEventListener() {}, querySelectorAll: () => [] }, { addEventListener() {} }, { search: '', pathname: '/g/x' }, { replaceState() {} },
      async (u, o) => { if (!o.body) return new Promise(() => {}); const c = JSON.parse(o.body); idas.push(c); return c.ciente ? { ok: true, status: 200, json: async () => ({ ok: true, lancamento: { id: 'L1' } }) } : { ok: false, status: 409, json: async () => ({ ok: false, erro: 'Isto contaria duas vezes: x.', duplica: 'ads' }) }; },
      (m) => { perguntas.push(m); return sim; });
    const fim = await t.gravarLancamento({ acao: 'criar' }).then((x) => x.lancamento.id, (e) => e.message);
    assert.ok(perguntas.length === 1 && /duas vezes/.test(perguntas[0]));
    if (sim) { assert.strictEqual(fim, 'L1'); assert.deepStrictEqual(idas, [{ acao: 'criar' }, { acao: 'criar', ciente: 'ads' }]); }
    else { assert.ok(/duas vezes/.test(fim)); assert.strictEqual(idas.length, 1, 'o "não" não grava'); }
  }
  console.log('ok — o que o sistema já conta (fatura do ML, Ads, comissão, Flex, DAS, mercadoria) para antes de virar despesa em dobro; o gasto a mais passa');
})().catch((e) => { console.error(e); process.exit(1); });
