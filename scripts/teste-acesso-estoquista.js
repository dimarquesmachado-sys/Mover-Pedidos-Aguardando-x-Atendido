'use strict';
/* 11/11 — O QUE O ESTOQUISTA ALCANÇA (dono: "pro estoquista tem botões que não podem aparecer... JAMAIS pode dar acesso ao
   dashboard pro estoquista... vai que um dia apaga [a lista de admins]").
   O servidor DE VERDADE sobe aqui (disco temporário, sem rede), com operadores nas três empresas:
   · Girassol e AMB com admin configurado ("chefe"); a GOOD com a lista de admins VAZIA (o caso "um dia apaga").
   Logado como ESTOQUISTA em cada uma, chamo TODAS as rotas GET do checkout (tiradas do código) e:
   1) toda rota que responde 200 com conteúdo tem que estar na lista REVISADA do que é do galpão — rota nova que vaze pro
      estoquista derruba este teste até alguém decidir, olhando, que ela é dele;
   2) o dashboard nunca abre; as rotas de admin somem (404) — inclusive as quatro que aceitavam qualquer operador logado
      (/vendas-sync, que DISPARA a sincronização; /ml-billing-status, com tarifas; /reaplicar-status; /varrer-cancelados-status);
   3) com a lista de admins VAZIA ninguém vira admin pelo login (antes: todo mundo) — e o /operadores avisa;
   4) o admin de verdade continua entrando (sessão dele ou a ADMIN_KEY).
   E na tela: a regra do "sou admin" é a mesma do servidor, e o estoquista ganha só a barra mínima dele. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { portaDeTeste } = require('./_porta-de-teste');
const raiz = path.join(__dirname, '..');

const EMP = { girassol: ['/girassol-backup-offline', 'GIRABKP'], amb: ['/amb-checkout-offline', 'AMBBKP'], good: ['/good-checkout-offline', 'GOODBKP'] };
/* o que é DO GALPÃO (revisado em 11/11, rota a rota): a fila, o pedido, a separação, a busca de produto, a contagem, o
   histórico (que o servidor já entrega enxuto pro operador), impressão, saúde e os arquivos estáticos da tela */
const DO_GALPAO = new Set(['/', '/arq-info/', '/buscar-produto', '/buscar-produto-nome', '/contagem', '/contagem-lista', '/contagem-saldo',
  '/historico', '/icone.png', '/indexar-status', '/lista', '/localizacoes-log', '/manifest.webmanifest', '/nf-travadas', '/operadores',
  '/painel', '/produto-fotos', '/qz-cert', '/qz-sign', '/saude', '/health', '/separacao', '/separacao-por-pedido', '/sincronizar', '/status',
  '/etiquetas-massa', '/sw.js', '/manifest.json',
  /* 30/11: endereços do galpão e etiquetas — é o estoquista quem etiqueta o galpão (1º passo da contagem de 01/12) */
  '/enderecos', '/enderecos-lista',
  /* 01/12: a planta do galpão que o mapa da tela de Endereços desenha — só ruas, prédios, níveis e apartamentos (nada de
     produto, preço, pedido ou cliente); é o estoquista quem toca nos prédios e imprime */
  '/enderecos-planta',
  /* 30/11: a Localização — o estoquista bipa a posição e lança o que contou (é ele quem conta) */
  '/localizacao', '/localizacao-ver', '/localizacao-produto',
  /* 01/12: o inventário da Localização — o que está contado e onde (nome, SKU, EAN, foto, quantidade, quem e quando
     contou); nada de preço nem da referência da aprovação */
  '/localizacao-tudo',
  /* 01/12: o histórico dos lançamentos do galpão (quem lançou, quando, o produto, a posição, o que tinha e quanto ficou —
     é o próprio estoquista quem lança e confere) e o último lançamento DELE que dá pra desfazer; nada de preço, pedido,
     cliente nem da referência da aprovação */
  '/localizacao-historico', '/localizacao-desfazer',
  /* 04/12: a versão do WMS no ar (o número e a marca dos arquivos) — a tela do estoquista pergunta pra se atualizar sozinha
     quando sai versão nova; nada de produto, preço, pedido nem cliente */
  '/localizacao-versao',
  /* 05/12: a separação pela posição — as listas (os pedidos, os produtos, de qual posição tirar e quanto); é o estoquista
     quem separa. Nada de preço, cliente nem da referência da aprovação */
  '/separar-listas', '/separar-lista',
  /* 08/12 (passo 7b): os 🛒 carrinhos pra escolher ao criar a lista — o número, as caixas, o nome e se está numa lista aberta
     (de quem, quando); nada de produto, preço nem cliente */
  '/separar-carrinhos',
  /* 08/12 (passo 7d): as caixas do 🛒 carrinho de um pedido — o checkout mostra ao abrir o pedido (a caixa, o carrinho, a lista, as
     peças postas); nada de produto, preço nem cliente */
  '/separar-caixas-do-pedido',
  /* 12/12 (o "não coube"): as caixas livres do 🛒 carrinho da lista pro pedido que não coube (o código e a medida de cada uma, e o número
     do pedido); é o estoquista quem separa. Nada de produto, preço nem cliente */
  '/separar-caixas-livres',
  /* 05/12: a tela de separar pela posição (b2) — a página, com os atalhos do WMS (o ✅ Aprovar só pra admin) */
  '/separar',
  /* 05/12: a 🗃️ Caixa master pendente (passo 3b) — a página e o contado sem a resposta da caixa master (posição, produto, nome,
     EAN, foto, quantidade e as peças por caixa conhecidas); é o estoquista quem responde. Nada de preço, cliente nem da
     referência da aprovação */
  '/localizacao-caixas', '/localizacao-caixa-pendentes',
  /* 10/12 (WMS v144): a 🔖 Caixas com código — a página e o que uma caixa tem (o produto, as peças, a medida e em que posição
     está); é o estoquista quem bipa e guarda. Nada de preço, pedido, cliente nem da referência da aprovação */
  '/localizacao-caixa-codigo', '/localizacao-caixa',
  /* 18/12 (passo 8b1d2 do norte do estoque): a ⬇️ Reposição — a página (as reposições de agora e o fazer vêm das rotas dela: a casa, o
     produto, as caixas que descem e de onde); é o estoquista quem desce e abre a caixa. Nada de preço, pedido, cliente nem da referência
     da aprovação */
  '/localizacao-repor',
  /* 10/12 (WMS v145): a 📏 caixa master sem medida, pro dia sem tarefa (posição, produto, nome, EAN, foto, quantidade, as peças por
     caixa e a medida conhecidas); é o estoquista quem mede. Nada de preço, pedido, cliente nem da referência da aprovação */
  '/localizacao-caixa-semmedida',
  '/localizacao-caixa-cabe',   /* (01/01/2027: 📦 o aviso das caixas que não caberiam, antes de lançar) */
  /* 11/12 (WMS v153): a caixa master contada SEM código — o 🏢 prédio todo do 🏷️ Etiquetar (o mesmo formato da sem medida: posição,
     produto, nome, EAN, foto, quantidade, as peças por caixa e a medida); é o estoquista quem etiqueta. Nada de preço, pedido,
     cliente nem da referência da aprovação */
  '/localizacao-caixa-semcodigo',
  /* 11/12 (Codex, revisão de 11/12): o que foi feito de um cadastro de caixa que ficou sem resposta no celular dele (o estado e os
     códigos CXM, a caixa como está: produto, peças, medida, posição); é o estoquista quem cadastrou. Nada de preço, pedido, cliente
     nem da referência da aprovação */
  '/localizacao-caixa-pedido',
  /* 07/12: o 🚚 A guardar (passo 4) — a página e as notas de entrada (o número, a data, o tipo pelo CFOP, os produtos com
     quantas peças entraram e onde cada um já está no WMS); é o estoquista quem guarda. Nada de preço, valor da nota, fornecedor
     nem da referência da aprovação */
  '/guardar', '/guardar-notas', '/guardar-no-caminho',
  /* 15/12: a 📏 Medidas do galpão — a página e as medidas de cada prédio (a planta e os cm: vão, coluna, longarinas, folga; quem
     mudou e quando); é a equipe quem mede e preenche. Nada de produto, preço, pedido nem cliente */
  '/galpao-medidas', '/galpao-medidas-ler',
  /* 08/12: os 🛒 carrinhos de picking (passo 7a) — o número de cada carrinho, quantas caixas e o nome dele, pra imprimir a
     etiqueta de cada caixa; é o estoquista quem imprime. Nada de produto, preço, pedido nem cliente (cadastrar e tirar, só o
     admin: 403) */
  '/enderecos-carrinhos',
  /* 10/12 (WMS v143): os códigos das 📦 caixas master (LPN) — os lotes gerados (o número, o primeiro e o último código, quando e
     quem gerou), pra imprimir de novo a etiqueta que rasgou; é o estoquista quem cola. Nada de produto, preço, pedido nem cliente
     (gerar, só o admin: 403) */
  '/enderecos-lpn',
  /* 10/12 (WMS v149): a fila 🖨️ A imprimir — as etiquetas das caixas cadastradas no 📍 Mapeamento (o código, o SKU, as peças, a medida,
     a posição, quem e quando), pra imprimir no notebook; é o estoquista quem cadastra e imprime. Nada de preço, pedido nem cliente */
  '/enderecos-lpn-fila',
  /* 11/12 (WMS v152, passo 8a): as 📋 Tarefas do estoquista — a fila (o que fazer, a cor, a posição, o produto, com quem está, quem
     criou e quando; as do sistema com o link da tela); é o estoquista quem pega e faz. Nada de preço, pedido nem cliente (criar,
     cancelar e ver as feitas, só o admin: 403) */
  '/galpao-tarefas']);
const SO_ADMIN = ['/agentes-ler', '/agentes-margem', '/agentes-fatura', '/dre-config-ler', '/dre-lancamentos-ler', '/dre-mes-ler', '/dre-exportar?mes=2026-12', '/dre-lembretes-ler', '/dre-notas-ler', '/dre-ie-ler', '/dre-uf-ler', '/dre-venda-ler?preco=100&importado=1', '/dre-simulador-ler', '/financas-ler', '/financas-arquivo?id=F1', '/financas-baixar?ano=2026', '/dre-anexo?id=L1&anexo=A1', '/custos-manuais?lista=1', '/backfill-status', '/backfill-plano', '/vendas-sync', '/vendas-sync?status=1', '/ml-billing-status', '/reaplicar-status',
  '/varrer-cancelados-status', '/localizacoes-bling', '/localizacoes-bling.csv', '/localizacoes-bling.csv?por=produto', '/produto-cru?id=1', '/etiqueta-diag?id=1', '/status-mkt', '/plano-compra', '/sku-info?sku=X', '/historico-longo', '/custo-diario'];

function rotasDoCodigo(pasta) {
  const nomes = new Set();
  const arqs = fs.readdirSync(path.join(raiz, 'lib', 'checkout')).filter((f) => f.endsWith('.js')).map((f) => path.join(raiz, 'lib', 'checkout', f))
    .concat(fs.readdirSync(path.join(raiz, pasta)).filter((f) => f.endsWith('.js')).map((f) => path.join(raiz, pasta, f)));
  for (const a of arqs) {
    const s = fs.readFileSync(a, 'utf8');
    for (const m of s.matchAll(/(?:PREFIXO|prefixo) \+ '(\/[a-z0-9][\w./-]*)'/g)) nomes.add(m[1]);
    for (const m of s.matchAll(new RegExp("'/" + pasta + "(/[a-z0-9][\\w./-]*)'", 'g'))) nomes.add(m[1]);
    for (const m of s.matchAll(/R\('([a-z0-9][\w-]*)'\)/g)) nomes.add('/' + m[1]);
  }
  return [...nomes].sort();
}
function pedir(porta, metodo, caminho, cookie, corpo) {
  return new Promise((ok) => {
    const dados = corpo ? JSON.stringify(corpo) : null;
    const req = http.request({ host: '127.0.0.1', port: porta, path: caminho, method: metodo, timeout: 8000,
      headers: Object.assign({}, cookie ? { Cookie: cookie } : {}, dados ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(dados) } : {}) }, (res) => {
      const partes = []; res.on('data', (c) => partes.push(c)); res.on('end', () => ok({ st: res.statusCode, corpo: Buffer.concat(partes).toString('utf8'), cookie: (res.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ') }));
    });
    req.on('timeout', () => { req.destroy(); ok({ st: 0, corpo: 'timeout' }); });
    req.on('error', (e) => ok({ st: 0, corpo: String(e.message) }));
    if (dados) req.write(dados);
    req.end();
  });
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'acesso-'));
  const porta = await portaDeTeste();
  const env = Object.assign({}, process.env, { PORT: String(porta), ADMIN_KEY: 'chave-ci', ML_FULL_DIR: path.join(tmp, 'mlf'), ML_FULL_CONF_ARQ: path.join(tmp, 'mlf.json'),
    GIRABKP_CACHE_DIR: path.join(tmp, 'g'), AMBBKP_CACHE_DIR: path.join(tmp, 'a'), GOODBKP_CACHE_DIR: path.join(tmp, 'o'),
    GIRABKP_OPERADORES: 'estoq:123,chefe:456', AMBBKP_OPERADORES: 'estoq:123,chefe:456', GOODBKP_OPERADORES: 'estoq:123,chefe:456',
    GIRABKP_ADMIN: 'chefe', AMBBKP_ADMIN: 'chefe', GOODBKP_ADMIN: '' });   /* a GOOD: lista de admins VAZIA */
  /* 30/11: um pedido FINALIZADO com todo o financeiro que o checkout grava (o bipe, as tarifas do ML, o faturamento, o
     custo) — o 🕘 do estoquista lê este arquivo e tem que receber só a identificação */
  const FIN_TOPO = ['valor', 'vprod_nf', 'taxa_mkt', 'frete_mkt', 'tarifa_ml', 'frete_ml', 'credito_ml', 'credito_fonte', 'frete_recebido', 'renda_canal', 'comissao',
    'imposto', 'valor_produto', 'valor_nota', 'logistica_ml', 'custo', 'margem', 'dev_frete_retorno', 'ml_costs_v3', 'venda_em'];
  const FIN_ITEM = ['valor_unit', 'valor_total', 'custo', 'valor', 'preco'];
  for (const d of ['g', 'a', 'o']) {
    fs.mkdirSync(path.join(tmp, d), { recursive: true });
    const reg = { user: 'estoq', conferido_em: new Date().toISOString(), numero: 555, cliente: 'X', marketplace: 'ml', nf_numero: '1', numero_loja: '2000', venda_dia: '2026-11-30',
      itens: [{ sku: 'SKU-1', descricao: 'produto', qtd: 1, valor_unit: 99.9, valor_total: 99.9, custo: 40, valor: 99.9, preco: 99.9 }] };
    for (const c of FIN_TOPO) reg[c] = c === 'credito_fonte' || c === 'venda_em' ? 'x' : 12.34;
    fs.writeFileSync(path.join(tmp, d, 'conferidos.json'), JSON.stringify({ 9876543210: reg }));
    fs.writeFileSync(path.join(tmp, d, '_vendas_dia.json'), JSON.stringify({ 1: { id: 1, numero: 555, total: 99.9, it: [{ sku: 'SKU-1', valor: 99.9 }] } }));
  }
  const srv = spawn(process.execPath, ['index.js'], { cwd: raiz, env, stdio: 'ignore' });
  const encerrar = () => { try { srv.kill('SIGKILL'); } catch (e) { /* já foi */ } };
  process.on('exit', encerrar);
  try {
    let no_ar = false;
    for (let i = 0; i < 80 && !no_ar; i++) { await new Promise((s) => setTimeout(s, 500)); no_ar = (await pedir(porta, 'GET', '/girassol-backup-offline/operadores')).st === 200 && (await pedir(porta, 'GET', '/good-checkout-offline/operadores')).st === 200 && (await pedir(porta, 'GET', '/amb-checkout-offline/operadores')).st === 200; }
    assert.ok(no_ar, 'o servidor não subiu em 40 s');
    const vazou = [];
    for (const emp of Object.keys(EMP)) {
      const [pref] = EMP[emp];
      const lg = await pedir(porta, 'POST', pref + '/login', null, { nome: 'estoq', senha: '123' });
      assert.ok(lg.st === 200 && lg.cookie, emp + ': o estoquista não conseguiu logar: ' + lg.corpo.slice(0, 120));
      /* 1) tudo o que responde 200 com conteúdo pro estoquista tem que ser do galpão */
      for (const r of rotasDoCodigo(pref.slice(1))) {
        const x = await pedir(porta, 'GET', pref + r, lg.cookie);
        if (x.st !== 200) continue;
        let j = null; try { j = JSON.parse(x.corpo); } catch (e) { j = null; }
        const recusa = (j && j.ok === false) || /Acesso só pra admin/.test(x.corpo);   /* respondeu 200 só pra dizer que não pode / que falta parâmetro */
        if (recusa || DO_GALPAO.has(r) || /^\/js\/[\w-]+\.js$/.test(r)) continue;
        vazou.push(emp + ' ' + r + ' → ' + x.corpo.slice(0, 70).replace(/\s+/g, ' '));
      }
      /* 2) dashboard e rotas de admin */
      const dash = await pedir(porta, 'GET', pref + '/dashboard', lg.cookie);
      assert.ok(dash.st !== 200, emp + ': o ESTOQUISTA abriu o dashboard (HTTP ' + dash.st + ')');
      /* 23/12: o DRE é só do admin — a tela volta pro painel sem dizer o que é, e gravar é 404 (docs/NORTE-DRE.md) */
      for (const [t, g] of [['/dre', '/dre-config-salvar'], ['/dre-configuracao', '/dre-config-salvar'], ['/dre-lancamentos', '/dre-lancamentos-gravar'], ['/dre-lancamentos', '/dre-anexo-enviar'], ['/dre-notas', '/dre-notas-enviar'], ['/dre-notas', '/dre-notas-puxar'], ['/dre', '/dre-fechar'], ['/dre', '/dre-reabrir'], ['/dre-configuracao', '/dre-ie-gravar'], ['/financas', '/financas-mudar'], ['/financas', '/financas-enviar']]) { const dre = await pedir(porta, 'GET', pref + t, lg.cookie), gr = await pedir(porta, 'POST', pref + g, lg.cookie, { revisao: 0, config: {} });
        assert.ok(dre.st === 302 && !/DRE/i.test(dre.corpo) && gr.st === 404 && !/DRE/i.test(gr.corpo), emp + ': o DRE respondeu pro ESTOQUISTA: HTTP ' + dre.st + ' / ' + gr.st); }
      /* 30/11: as telas da contagem são do galpão, mas os atalhos delas NUNCA levam o estoquista à aprovação.
         01/12: isso na empresa que USA o WMS do galpão (a ficha dela em lib/checkout/config-empresa) */
      const comGalpao = require('../lib/checkout/config-empresa').configCheckout(emp).galpao;
      assert.strictEqual(comGalpao, emp !== 'amb', emp + ': o WMS do galpão ligado/desligado diferente do combinado (só a AMB fica sem, por enquanto)');
      const painel = await pedir(porta, 'GET', pref + '/painel', lg.cookie);
      assert.strictEqual(painel.st, 200, emp + ': o painel não abriu pro estoquista');
      if (comGalpao) {
        for (const t of ['/localizacao', '/enderecos']) {
          const x = await pedir(porta, 'GET', pref + t, lg.cookie);
          assert.ok(x.st === 200 && x.corpo.includes('<nav class="atalhos"') && !x.corpo.includes('galpao-aprovar'), emp + ': ' + t + ' do ESTOQUISTA leva o ✅ Aprovar (ou ficou sem atalhos)');
        }
        /* 01/12 (8): UM botão — 🏭 Gestão de Estoque (WMS) —, que cai no inventário na 🗺️ Planta; e a tela de lá já se chama
           Mapeamento de Estoque, com o nome da área em cima */
        assert.ok(painel.corpo.split("window.open('" + pref + "/localizacao?aba=planta','_blank')").length === 2 && painel.corpo.includes('>🏭 Gestão de Estoque (WMS)</button>') && !/\/enderecos','_blank'|>📍 Localização<|>🏷️ Endereços</.test(painel.corpo), emp + ': o painel sem o botão (único) da Gestão de Estoque');
        { const loc = (await pedir(porta, 'GET', pref + '/localizacao', lg.cookie)).corpo;
          assert.ok(/<title>Mapeamento de Estoque · 🏭 Gestão de Estoque \(WMS\) · [^<]+<\/title>/.test(loc) && /<span class="wms">🏭 Gestão de Estoque \(WMS\)<\/span><span class="wms-versao"[^>]*>versão \d\d\/\d\d \d\d:\d\d<\/span><h1>📍 Mapeamento de Estoque<\/h1>/.test(loc) && !loc.includes('{{AREA}}'), emp + ': a tela do inventário sem o nome novo / o nome da área'); }
      } else {
        /* 01/12 — o WMS DESLIGADO (a AMB: "o estoque da ambtotal hoje não fica na good ou girassol. Precisa inutilizar pra lá
           o wms por hora"), no SERVIDOR DE VERDADE: as três telas dizem "desligado" (404, sem atalho nem tela do galpão), as
           rotas delas respondem 404 em JSON — inclusive as que gravam —, e o painel dela não tem os botões */
        for (const t of ['/localizacao', '/enderecos', '/galpao-aprovar', '/localizacao-caixas', '/localizacao-caixa-codigo', '/localizacao-repor']) {   /* (05/12: e a 🗃️ Caixa master pendente; 10/12: a 🔖 Caixas com código; 18/12: a ⬇️ Reposição) */
          const x = await pedir(porta, 'GET', pref + t, lg.cookie);
          assert.ok(x.st === 404 && /A Gestão de Estoque \(WMS\) está desligada pra AMBTotal/.test(x.corpo) && x.corpo.includes('href="' + pref + '/painel"') && !x.corpo.includes('<nav class="atalhos"') && !/pl-desenho|localizacao-ver|enderecos-gerar/.test(x.corpo), emp + ': ' + t + ' tinha que dizer que o galpão está desligado: HTTP ' + x.st + ' ' + x.corpo.slice(0, 120));
        }
        for (const [met, r, corpo] of [['GET', '/enderecos-planta'], ['GET', '/enderecos-lista'], ['GET', '/localizacao-tudo'], ['GET', '/localizacao-ver?codigo=A-02-01-01'], ['GET', '/galpao-aprovar-lista'],
          ['POST', '/enderecos-gerar', { predios: ['A-02'], registrar: true }], ['POST', '/localizacao-definir', { codigo: 'A-02-01-01', sku: 'X', qtd: 1 }], ['POST', '/localizacao-mover', { de: 'A-02-01-01', para: 'A-02-01-02', sku: 'X' }], ['POST', '/galpao-aprovar-aplicar', { skus: ['X'] }],
          ['GET', '/localizacao-caixa-pendentes'], ['POST', '/localizacao-caixa-responder', { codigo: 'A-02-01-01', sku: 'X', master: false }], ['POST', '/localizacao-caixa-nada', { codigo: 'A-02-01-01' }],
          ['GET', '/enderecos-carrinhos'], ['POST', '/enderecos-carrinhos-salvar', { numero: 1, caixas: 5 }], ['POST', '/enderecos-carrinhos-tirar', { numero: 1 }],
          ['GET', '/enderecos-lpn'], ['POST', '/enderecos-lpn-gerar', { quantas: 1 }], ['POST', '/enderecos-lpn-lote', { numero: 1 }],   /* (10/12, v143: as 📦 caixas master) */
          ['POST', '/enderecos-lpn-apagar', { numero: 1 }], ['POST', '/localizacao-caixa-apagar', { c: 'CXM-000001' }],   /* (v148: o admin apaga) */
          ['GET', '/enderecos-lpn-fila'], ['POST', '/enderecos-lpn-impressas', { codigos: ['CXM-000001'] }], ['POST', '/enderecos-lpn-pegar', { aba: 'aba-teste-1' }], ['POST', '/enderecos-lpn-soltar', { codigos: ['CXM-000001'], aba: 'aba-teste-1' }], ['POST', '/localizacao-caixa-nova', { codigo: 'A-02-01-01', conteudo: { sku: 'X', pecas: 2 } }],   /* (v149: a caixa nova do Mapeamento e a fila) */
          ['GET', '/localizacao-caixa-semmedida'], ['POST', '/localizacao-caixa-medir', { codigo: 'A-02-01-01', sku: 'X', por_caixa: 2 }],   /* (v145: a caixa master sem medida) */
          ['POST', '/localizacao-caixa-acertar', { codigo: 'A-02-01-01', sku: 'X', caixas: 2 }], ['POST', '/localizacao-caixa-certa', { codigo: 'A-02-01-01', sku: 'X', ass: 'a' }],   /* (01/01/2027: quantas caixas são de verdade) */
          ['GET', '/localizacao-caixa?c=CXM-000001'], ['POST', '/localizacao-caixa-guardar', { c: 'CXM-000001', codigo: 'A-02-01-01' }], ['POST', '/localizacao-caixa-tirar', { c: 'CXM-000001', de: 'A-02-01-01' }],   /* (v144: a caixa com código) */
          ['GET', '/separar-carrinhos'], ['POST', '/separar-criar', { carrinho: 1 }], ['GET', '/separar-caixas-do-pedido?id=1']]) {   /* (08/12: os 🛒 carrinhos) */
          const x = await pedir(porta, met, pref + r, lg.cookie, corpo);
          let j = null; try { j = JSON.parse(x.corpo); } catch (e) { j = null; }
          assert.ok(x.st === 404 && j && j.ok === false && j.desligado === true && /Gestão de Estoque \(WMS\) está desligada pra AMBTotal/.test(j.erro), emp + ': ' + met + ' ' + r + ' respondeu com o galpão desligado: HTTP ' + x.st + ' ' + x.corpo.slice(0, 120));
        }
        assert.ok(!/\/localizacao[^']*','_blank'|\/enderecos','_blank'|GALPAO-|Gestão de Estoque/.test(painel.corpo) && painel.corpo.includes('🔎 Produto</button>'), emp + ': o painel ainda mostra o botão do galpão');
        /* o que NÃO é do WMS continua de pé na AMB: a contagem por produto e a localização do produto no Bling */
        assert.strictEqual((await pedir(porta, 'GET', pref + '/contagem', lg.cookie)).st, 200, emp + ': a tela de contagem (não é WMS) saiu do ar');
        const sl = await pedir(porta, 'POST', pref + '/salvar-localizacao', lg.cookie, {});
        assert.ok(!/desligado/.test(sl.corpo), emp + ': o /salvar-localizacao (não é WMS) caiu na peça do galpão desligado: ' + sl.corpo.slice(0, 120));
        /* sem sessão: 401, como nas peças do WMS (nada de dizer "desligado" pra quem não entrou) */
        const anon = await pedir(porta, 'GET', pref + '/localizacao-tudo');
        assert.ok(anon.st === 401 || anon.st === 302 || anon.st === 403, emp + ': sem sessão a rota do galpão respondeu HTTP ' + anon.st);
      }
      for (const r of SO_ADMIN) {
        const x = await pedir(porta, 'GET', pref + r, lg.cookie);
        assert.ok(x.st === 404 || x.st === 401 || x.st === 403, emp + ': rota de admin respondeu pro estoquista: ' + r + ' → HTTP ' + x.st + ' ' + x.corpo.slice(0, 80));
      }
      /* 30/11: o 🕘 Histórico é do galpão, mas SEM dinheiro nenhum pro estoquista (nem no pedido, nem nos itens, nem as vendas) */
      { const h = JSON.parse((await pedir(porta, 'GET', pref + '/historico', lg.cookie)).corpo);
        const it = (h.itens || []).find((x) => String(x.id) === '9876543210');
        assert.ok(it && it.numero === 555 && it.itens && it.itens[0].sku === 'SKU-1', emp + ': o histórico do estoquista sem o pedido (o teste não provaria nada): ' + JSON.stringify(h).slice(0, 200));
        const topo = FIN_TOPO.filter((c) => c in it), item = FIN_ITEM.filter((c) => c in it.itens[0]);
        assert.deepStrictEqual([topo, item, (h.vendas_bling || []).length], [[], [], 0], emp + ': o HISTÓRICO entregou dinheiro pro ESTOQUISTA'); }
      /* 17/11 (Codex #936): o /sku-nomes (o nome dos SKUs pra busca da Análise) é POST e é de admin, como o /sku-info */
      for (const r of ['/sku-nomes', '/sku-info']) {
        const x = await pedir(porta, 'POST', pref + r, lg.cookie, { skus: ['X'] });
        assert.ok(x.st === 403 || x.st === 404 || x.st === 401, emp + ': POST ' + r + ' respondeu pro estoquista: HTTP ' + x.st + ' ' + x.corpo.slice(0, 80));
      }
    }
    assert.deepStrictEqual(vazou, [], 'rota respondendo conteúdo pro ESTOQUISTA sem estar na lista revisada do galpão:\n  ' + vazou.join('\n  '));
    /* 3) lista de admins VAZIA (a GOOD aqui): nem o "chefe" vira admin pelo login; e o /operadores avisa */
    const op = JSON.parse((await pedir(porta, 'GET', '/good-checkout-offline/operadores')).corpo);
    assert.ok(Array.isArray(op.admins) && op.admins.length === 0 && /nenhum admin configurado/.test(op.aviso_admin || ''), 'lista vazia: o /operadores tinha que avisar: ' + JSON.stringify(op));
    const chefeGood = await pedir(porta, 'POST', '/good-checkout-offline/login', null, { nome: 'chefe', senha: '456' });
    assert.ok(!(await pedir(porta, 'GET', '/good-checkout-offline/localizacao', chefeGood.cookie)).corpo.includes('galpao-aprovar'), 'lista de admins VAZIA deu o atalho do Aprovar pelo login na GOOD');
    for (const r of ['/dashboard', '/reaplicar-status', '/custos-manuais?lista=1', '/dre', '/dre-config-ler', '/financas-ler']) {
      const x = await pedir(porta, 'GET', '/good-checkout-offline' + r, chefeGood.cookie);
      assert.ok(x.st !== 200, 'lista de admins VAZIA deu admin pelo login na GOOD: ' + r + ' → HTTP ' + x.st);
    }
    assert.strictEqual((await pedir(porta, 'GET', '/good-checkout-offline/reaplicar-status?k=chave-ci')).st, 200, 'com a lista vazia a ADMIN_KEY tem que continuar entrando');
    for (const r of ['/dre', '/dre-config-ler', '/financas', '/financas-ler']) assert.strictEqual((await pedir(porta, 'GET', '/good-checkout-offline' + r + '?k=chave-ci')).st, 200, 'a GOOD tem o DRE (o dono, 28/12): ' + r);
    /* 4) o admin de verdade continua entrando — pela sessão dele e pela chave */
    for (const emp of ['girassol', 'amb']) {
      const [pref] = EMP[emp];
      const ch = await pedir(porta, 'POST', pref + '/login', null, { nome: 'chefe', senha: '456' });
      for (const r of ['/dre', '/dre-configuracao', '/dre-config-ler', '/dre-lancamentos', '/dre-lancamentos-ler']) assert.strictEqual((await pedir(porta, 'GET', pref + r, ch.cookie)).st, 200, emp + ': o ADMIN não abriu ' + r);
      /* (01/12: na empresa com o WMS do galpão desligado — a AMB — nem o ADMIN abre as telas dele: "desligado", e pronto) */
      if (require('../lib/checkout/config-empresa').configCheckout(emp).galpao) {
        for (const t of ['/localizacao', '/enderecos']) assert.ok((await pedir(porta, 'GET', pref + t, ch.cookie)).corpo.includes('href="' + pref + '/galpao-aprovar"'), emp + ': ' + t + ' do ADMIN sem o atalho do ✅ Aprovar');
      } else {
        for (const t of ['/localizacao', '/enderecos', '/galpao-aprovar']) { const x = await pedir(porta, 'GET', pref + t, ch.cookie); assert.ok(x.st === 404 && /está desligada pra AMBTotal/.test(x.corpo), emp + ': ' + t + ' abriu pro ADMIN com o galpão desligado (HTTP ' + x.st + ')'); }
        const ap = await pedir(porta, 'POST', pref + '/galpao-aprovar-aplicar', ch.cookie, { skus: ['X'] });
        assert.ok(ap.st === 404 && /"desligado":true/.test(ap.corpo), emp + ': o ADMIN conseguiu chamar a aprovação com o galpão desligado: HTTP ' + ap.st + ' ' + ap.corpo.slice(0, 100));
      }
      for (const r of ['/reaplicar-status', '/varrer-cancelados-status', '/vendas-sync?status=1', '/dashboard']) {
        const x = await pedir(porta, 'GET', pref + r, ch.cookie);
        assert.strictEqual(x.st, 200, emp + ': o ADMIN perdeu acesso a ' + r + ' (HTTP ' + x.st + ' ' + x.corpo.slice(0, 80) + ')');
      }
      { const h = JSON.parse((await pedir(porta, 'GET', pref + '/historico', ch.cookie)).corpo);
        const it = (h.itens || []).find((x) => String(x.id) === '9876543210');
        assert.ok(it && it.valor === 12.34 && it.itens[0].valor_total === 99.9 && h.vendas_bling.length === 1, emp + ': o ADMIN perdeu o financeiro do histórico'); }
      /* 29/12: quem é admin, só pra quem já entrou — o visitante recebe os nomes pra tela de entrar e nada mais; e a lista de notas travadas pede sessão */
      const op2 = JSON.parse((await pedir(porta, 'GET', pref + '/operadores', ch.cookie)).corpo), fora = JSON.parse((await pedir(porta, 'GET', pref + '/operadores')).corpo);
      assert.ok(op2.admins.join() === 'chefe' && !op2.aviso_admin, emp + ': com admin configurado não tem aviso');
      assert.deepStrictEqual([fora.operadores, fora.login_ativo, fora.admins, /chefe/.test(ch.corpo) && JSON.parse(ch.corpo).admin], [['estoq', 'chefe'], true, [], true], emp + ': o visitante sabe quem é admin');
      const eq = await pedir(porta, 'POST', pref + '/login', null, { nome: 'estoq', senha: '123' });
      assert.strictEqual(JSON.parse(eq.corpo).admin, false, emp + ': o login do estoquista diz que ele é admin');
      assert.deepStrictEqual([(await pedir(porta, 'GET', pref + '/nf-travadas')).st, (await pedir(porta, 'GET', pref + '/nf-travadas', eq.cookie)).st, (await pedir(porta, 'GET', pref + '/nf-travadas', ch.cookie)).st], [401, 200, 200], emp + ': as notas travadas sem login');
    }
  } finally { encerrar(); }
  /* a tela: a mesma regra do servidor, e a barra do estoquista */
  const tela = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
  assert.ok(/function souAdmin\(\)\{ const a = window\.ADMINS \|\| \[\]; return a\.includes\(opAtual\(\)\.toLowerCase\(\)\); \}/.test(tela), 'a tela ainda trata lista de admins vazia como "todo mundo admin"');
  assert.ok(/if\(souAdmin\(\)\)\{ if\(window\.navPaineisMostrar\) window\.navPaineisMostrar\(\); \} else if\(window\.navPaineisEstoquista\) window\.navPaineisEstoquista\(\);/.test(tela), 'a tela tem que escolher a barra pelo papel');
  const nav = fs.readFileSync(path.join(raiz, 'public', 'comum', 'nav.js'), 'utf8');
  const me = nav.slice(nav.indexOf('function montarEstoquista()'), nav.indexOf('function montar() {'));
  assert.ok(me && !/fetch\(/.test(me) && !/PAINEIS|COMUNS|Dashboard/.test(me) && /itensEstoque\(\)/.test(me) && /d\[0\]\.indexOf\(emp\) >= 0/.test(me), 'a barra do estoquista só pode ter o Estoque e as Devoluções DA EMPRESA dele, sem avisos nem outros painéis');
  assert.ok(/function desmontar\(\)/.test(nav) && /aviso-chave-shopee/.test(nav.slice(nav.indexOf('function desmontar()'), nav.indexOf('function empresaDaTela()'))), 'trocar de usuário tem que tirar a barra e os avisos do admin');
  /* 30/11 (dono: "jamais eles podem acessar dashboard") — a barra RODADA de verdade, nos dois papéis: o estoquista leva o
     Estoque, os Endereços e a Localização DA EMPRESA dele — nunca a Aprovação da contagem nem o Dashboard; o admin leva tudo */
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const body = { firstChild: null, insertBefore(n) { this.firstChild = n; return n; }, removeChild() {} };
    const el = (tag) => ({ tag, filhos: [], style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, appendChild(c) { this.filhos.push(c); return c; }, addEventListener() {} });
    const doc = { currentScript: { src: '', dataset: { soAdmin: '' } }, readyState: 'complete', createElement: el, body, querySelectorAll: () => [], addEventListener() {},
      getElementById: (id) => (id === 'nav-paineis' && body.firstChild ? Object.assign(body.firstChild, { parentNode: body }) : null) };
    const win = { location: { pathname: '/' + pasta + '/painel', origin: 'http://x' } };
    new Function('window', 'document', 'fetch', nav)(win, doc, () => new Promise(() => {}));
    const links = () => body.firstChild.filhos.map((a) => a.href).filter(Boolean);
    win.navPaineisEstoquista();
    const est = links();
    const rotulos = () => body.firstChild.filhos.filter((a) => a.href).map((a) => a.textContent);
    const rotEst = rotulos();
    /* 01/12 — a barra acompanha a FICHA da empresa (lib/checkout/config-empresa): com o WMS do galpão ligado, os atalhos
       dele; desligado (a AMB, cujo estoque não fica neste galpão), NENHUM link do galpão — em nenhum dos dois papéis */
    const comGalpao = require('../lib/checkout/config-empresa').configCheckout(pasta.split('-')[0]).galpao;
    /* 01/12 (8): UM item só — 🏭 Gestão de Estoque (WMS) —, igual pros dois papéis: leva pro inventário na 🗺️ Planta. Não há
       mais link direto pros Endereços nem pra Aprovação na barra (lá dentro, a barrinha da tela mostra o ✅ só pro admin) */
    const doGalpao = (l) => l.filter((h) => /\/(localizacao|enderecos|galpao-aprovar)(\?aba=\w*)?$/.test(h));
    if (comGalpao) assert.deepStrictEqual(doGalpao(est), ['/' + pasta + '/localizacao?aba=planta'], pasta + ': o estoquista sem a Gestão de Estoque dele (ou com link a mais): ' + est);
    else assert.deepStrictEqual(doGalpao(est), [], pasta + ': galpão desligado e a barra do estoquista ainda leva pra ele: ' + est);
    /* 04/12 — o 📱 Estoque (celular) foi desligado (lib/estoque-celular-descontinuado): nenhuma barra leva mais pra ele */
    assert.ok(!est.some((h) => /\/estoque(-girassol)?\//.test(h)), pasta + ': a barra do estoquista ainda leva pro Estoque (celular) desligado: ' + est);
    assert.ok(!est.some((h) => /galpao-aprovar|dashboard/.test(h)) && est.every((h) => !/-checkout-offline|backup-offline/.test(h) || h.indexOf('/' + pasta + '/') === 0), pasta + ': a barra do ESTOQUISTA leva a admin ou a outra empresa: ' + est);
    body.firstChild = null;
    win.navPaineisMostrar();
    const adm = links();
    assert.ok(!adm.some((h) => /\/estoque(-girassol)?\//.test(h)), pasta + ': a barra do admin ainda leva pro Estoque (celular) desligado: ' + adm);
    /* o nome do item é o da ÁREA (o mesmo do cabeçalho das telas), nos dois papéis; os nomes antigos saíram da barra */
    { const AREA = require('../lib/checkout/painel/atalhos-galpao').AREA, velhos = (r) => r.filter((x) => /Endereços e etiquetas|Localização|Aprovar contagem/.test(x));
      assert.deepStrictEqual([rotEst.filter((x) => x === AREA).length, rotulos().filter((x) => x === AREA).length, velhos(rotEst), velhos(rotulos())], [comGalpao ? 1 : 0, comGalpao ? 1 : 0, [], []], pasta + ': o item da barra tem que se chamar ' + AREA + ' (uma vez): ' + rotEst + ' | ' + rotulos()); }
    if (comGalpao) assert.deepStrictEqual([[...new Set(doGalpao(adm))], adm.some((h) => /\/dashboard$/.test(h))], [['/' + pasta + '/localizacao?aba=planta'], true], pasta + ': o ADMIN perdeu a Gestão de Estoque ou o Dashboard na barra: ' + adm);
    else assert.deepStrictEqual([[...new Set(doGalpao(adm))], adm.some((h) => /\/dashboard$/.test(h))], [[], true], pasta + ': galpão desligado e a barra do ADMIN ainda leva pra ele (ou ficou sem o Dashboard): ' + adm);
  }
  console.log('ok — acesso do estoquista: só alcança o que é do galpão (lista revisada), nunca o dashboard nem rota de admin; lista de admins vazia = ninguém é admin pelo login; o admin segue entrando');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.message); process.exit(1); });
