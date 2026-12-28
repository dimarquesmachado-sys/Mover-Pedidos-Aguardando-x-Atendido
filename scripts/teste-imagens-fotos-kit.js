/* 28/12/2026 — as fotos do kit a partir das do produto pai (o dono: "tentar ler as 12 imagens e gerar o kit … Seria mais a primeira e locais onde nas fotos estivesse
   indicando 5 peças"). A peça de produção com o Claude e o Gemini de mentira, a trava do gasto e as rotas das três empresas. Marcador estável [IMAGENS-FOTOS-KIT]. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fkit-')), GASTO = path.join(dir, 'gasto.json');
Object.assign(process.env, { FOTOS_KIT_GASTO_ARQUIVO: GASTO, GEMINI_API_KEY_FOTOS: 'chave-gemini', ANTHROPIC_API_KEY_FOTOS: 'chave-claude' });
for (const n of ['FOTOS_KIT_LIMITE_USD', 'ANTHROPIC_API_KEY_DASHBOARD_CHAT', 'FOTOS_KIT_MODELO_FOTO', 'FOTOS_KIT_MODELO_LEITURA']) delete process.env[n];
const P = require('../lib/drive-imagens-fotos-kit'), T = (t) => '[IMAGENS-FOTOS-KIT] ' + t, JPG = '/9j/AAAA', perto = (a, b) => Math.abs(a - b) < 1e-6;

const claude = (o, mais) => ({ ok: true, status: 200, text: async () => JSON.stringify(Object.assign({ stop_reason: 'end_turn', usage: { input_tokens: 10000, output_tokens: 1000 }, content: [{ type: 'text', text: JSON.stringify(o) }] }, mais)) });
const gemini = (parts, mais) => ({ ok: true, status: 200, text: async () => JSON.stringify(Object.assign({ candidates: [{ content: { parts }, finishReason: 'STOP' }] }, mais)) });
const nega = (st, m) => ({ ok: false, status: st, text: async () => JSON.stringify({ error: { message: m } }) });
const NOVA = [{ thought: true, inlineData: { mimeType: 'image/png', data: 'RASCUNHO' } }, { inlineData: { mimeType: 'image/png', data: 'NOVA' } }];
function montar(resposta, nome = 'Kit 5 Ganchos Painel K5G') {
  const idas = [], peca = P.criar({ rotulo: 'teste', bling: { buscarProdutoPorCodigo: async () => { if (nome === null) throw new Error('Bling fora'); return { encontrado: true, nome }; } },
    buscar: async (u, op) => { idas.push({ u, cab: op.headers, corpo: JSON.parse(op.body), gasto: P.gasto().usd }); return resposta(idas.length); } });
  const pedir = async (sub, corpo, metodo = 'POST') => { let st, j; const foi = await peca.rota({ metodo, sub, lerCorpo: async () => corpo, quem: 'Diego', json: (_, s, b) => { st = s; j = b; }, res: {} }); return { foi, st, j }; };
  return { idas, pedir };
}
const zera = (g) => (g === undefined ? fs.rmSync(GASTO, { force: true }) : fs.writeFileSync(GASTO, g)), LER = { sku: 'K5G', vezes: 2, fotos: [1, 2, 3].map((i) => ({ i, dados: JPG })) }, FAZ = { i: 2, dados: JPG, pedido: 'Troque 5 por 10', total: 10, item: 'ganchos', w: 1440, h: 1920 };
const mes = require('../lib/dia-operacional').diaSP(Date.now()).slice(0, 7);

(async () => {
  /* LER: a capa sempre muda; o que faltou na resposta é da pessoa; a quantidade do título vale mais que a do Claude */
  zera(); let m = montar(() => claude({ itens_no_pai: 4, item: 'ganchos de aço', fotos: [{ foto: 1, decisao: 'igual', motivo: 'x', pedido: '' }, { foto: 2, decisao: 'muda', motivo: 'Diz  5 ganchos', pedido: ' Troque 5 por 10 ' }] }));
  let r = await m.pedir('fotoskit-ler', LER);
  assert.deepStrictEqual([r.st, r.j.itensPai, r.j.total, r.j.item, r.j.fotos.map((f) => f.decisao)], [200, 5, 10, 'ganchos', ['muda', 'muda', 'pessoa']], T(JSON.stringify(r)));
  assert.ok(/exatamente 10/.test(r.j.fotos[0].pedido) && /capa/i.test(r.j.fotos[0].motivo) && r.j.fotos[1].pedido === 'Troque 5 por 10' && r.j.fotos[1].motivo === 'Diz 5 ganchos' && /olhe você/.test(r.j.fotos[2].motivo), T('os textos'));
  const c = m.idas[0].corpo, t = c.messages[0].content;
  assert.ok(m.idas[0].cab['x-api-key'] === 'chave-claude' && c.output_config.format.type === 'json_schema' && t.filter((x) => x.type === 'image').length === 3 && t[0].text === 'Foto 1:' && /KIT com 2 unidades/.test(t.at(-1).text) && /o kit tem 10/.test(t.at(-1).text), T('o que foi perguntado'));
  assert.ok(perto(m.idas[0].gasto, 0.15) && perto(P.gasto().usd, 0.03) && perto(r.j.conta.gasto, 0.03), T('reservou antes e acertou depois: ' + P.gasto().usd));
  assert.ok(!/chave-/.test(JSON.stringify(r)), T('chave não sai'));
  /* sem quantidade no título (lâmpada), vale a que a pessoa disse, e senão a do Claude; sem o Bling, segue */
  m = montar(() => claude({ itens_no_pai: 1, item: 'lâmpadas', fotos: [] }), 'Lâmpada LED 9W'); assert.deepStrictEqual((({ itensPai, total, item }) => [itensPai, total, item])((await m.pedir('fotoskit-ler', { ...LER, vezes: 5 })).j), [1, 5, 'lâmpadas']);
  m = montar(() => claude({ itens_no_pai: 1, item: '', fotos: [] }), null); r = await m.pedir('fotoskit-ler', { ...LER, itens: 3 }); assert.deepStrictEqual([r.st, r.j.total, r.j.item], [200, 6, 'unidades'], T('sem o Bling'));
  for (const [mais, re] of [[{ vezes: 1 }, /quantos do produto pai/], [{ vezes: '2' }, /quantos do produto pai/], [{ sku: '' }, /SKU/], [{ itens: 0 }, /itens/], [{ fotos: [] }, /fotos/], [{ fotos: [{ i: 1, dados: JPG }, { i: 1, dados: JPG }] }, /fotos/], [{ fotos: [{ i: 1, dados: 'iVBOR' }] }, /fotos/], [{ fotos: [{ i: 13, dados: JPG }] }, /fotos/]]) {
    m = montar(() => claude({})); r = await m.pedir('fotoskit-ler', { ...LER, ...mais }); assert.ok(r.st === 400 && re.test(r.j.erro) && !m.idas.length, T(JSON.stringify([mais, r])));
  }
  m = montar(() => claude({ itens_no_pai: 5, item: 'x', fotos: [] }, { stop_reason: 'max_tokens' })); r = await m.pedir('fotoskit-ler', LER); assert.ok(r.st === 502 && /não terminou/.test(r.j.erro), T('resposta cortada não vale'));

  /* FAZER: a foto final (não o rascunho do Gemini), no formato do quadro; a capa sem texto nem logo */
  zera(); m = montar(() => gemini(NOVA)); r = await m.pedir('fotoskit-fazer', FAZ);
  const g = m.idas[0].corpo, regra = g.contents[0].parts[1].text;
  assert.ok(r.st === 200 && r.j.dados === 'NOVA' && r.j.tipo === 'image/png' && m.idas[0].cab['x-goog-api-key'] === 'chave-gemini' && !/chave-/.test(m.idas[0].u + JSON.stringify(r)) && /gemini-3-pro-image:generateContent$/.test(m.idas[0].u), T(JSON.stringify(r)));
  assert.ok(g.generationConfig.imageConfig.aspectRatio === '3:4' && g.contents[0].parts[0].inlineData.data === JPG && /^Troque 5 por 10/.test(regra) && /exatamente 10 ganchos/.test(regra) && /logotipo que já existe fica/.test(regra), T(regra));
  assert.ok(perto(P.gasto().usd, 0.14) && P.gasto().fotos === 1, T('o preço da foto'));
  await m.pedir('fotoskit-fazer', { ...FAZ, i: 1 }); assert.ok(/nenhum texto, número, selo ou logotipo/.test(m.idas[1].corpo.contents[0].parts[1].text), T('a capa'));
  assert.deepStrictEqual([[1200, 1200], [1440, 1920], [1920, 1440], [800, 1000]].map(([w, h]) => P.proporcao(w, h)), ['1:1', '3:4', '4:3', '4:5']);
  for (const [resp, re, usd] of [[() => nega(500, 'fora do ar'), /recusou \(HTTP 500\): fora do ar/, 0], [() => nega(400, 'API key not valid. Pass a valid API key.'), /chave do Gemini no Render não foi aceita/, 0], [() => nega(429, 'quota'), /esperar/, 0],
    [() => { throw new Error('caiu'); }, /não consegui falar com o Gemini/, 0.14], [() => gemini([{ text: 'não' }]), /respondeu sem a foto/, 0.14], [() => gemini([], { promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } }), /não quis fazer/, 0.14]]) {
    zera(); m = montar(resp); r = await m.pedir('fotoskit-fazer', FAZ); assert.ok(r.st === 502 && re.test(r.j.erro) && perto(P.gasto().usd, usd) && P.gasto().fotos === (usd ? 1 : 0), T(JSON.stringify([re.source, r, P.gasto()])));
  }
  for (const mais of [{ pedido: ' ' }, { total: 1 }, { w: 10 }, { i: 0 }, { dados: 'xx' }]) { m = montar(() => gemini(NOVA)); assert.ok((await m.pedir('fotoskit-fazer', { ...FAZ, ...mais })).st === 400 && !m.idas.length, T(JSON.stringify(mais))); }

  /* CONTAR: certo só com a conta exata, sem texto errado e sem defeito */
  for (const [o, certo] of [[{ itens_vistos: 10, escritos_errados: [], defeito: '' }, true], [{ itens_vistos: 9, escritos_errados: [], defeito: '' }, false], [{ itens_vistos: 10, escritos_errados: ['KIT COM 5'], defeito: '' }, false], [{ itens_vistos: 10, escritos_errados: [], defeito: 'um torto' }, false], [{ escritos_errados: [], defeito: '' }, false]]) {
    zera(); r = await montar(() => claude(o)).pedir('fotoskit-contar', { i: 2, dados: JPG, total: 10, item: 'ganchos' }); assert.ok(r.st === 200 && r.j.certo === certo, T(JSON.stringify([o, r])));
  }

  /* O LIMITE: nada é chamado quando não cabe, quando o gasto não se lê, ou sem chave */
  const barra = async (re, st) => { m = montar(() => gemini(NOVA)); r = await m.pedir('fotoskit-fazer', FAZ); assert.ok(r.st === st && re.test(r.j.erro) && !m.idas.length, T(re.source + ' ' + JSON.stringify(r))); };
  zera(JSON.stringify({ mes, usd: 9.9, fotos: 70 })); await barra(/limite do mês \(US\$ 10,00\).*US\$ 9,90/, 409);
  zera(JSON.stringify({ mes: '2026-01', usd: 9.9, fotos: 70 })); assert.strictEqual((await montar(() => gemini(NOVA)).pedir('fotoskit-fazer', FAZ)).st, 200, T('mês novo começa do zero')); assert.ok(perto(P.gasto().usd, 0.14));
  zera('{"mes":'); await barra(/ilegível/, 502); zera(JSON.stringify({ mes, usd: '3' })); await barra(/ilegível/, 502);
  for (const [v, n] of [['', 10], ['dez', 10], ['-5', 10], ['0', 0], ['2,5', 2.5], ['20', 20]]) { process.env.FOTOS_KIT_LIMITE_USD = v; assert.strictEqual(P.limite(), n, T('limite ' + v)); }
  process.env.FOTOS_KIT_LIMITE_USD = '0.3'; zera(); m = montar(() => gemini(NOVA)); const juntos = await Promise.all([1, 2, 3, 4].map((i) => m.pedir('fotoskit-fazer', { ...FAZ, i })));
  assert.deepStrictEqual([juntos.map((x) => x.st).sort(), m.idas.length], [[200, 200, 409, 409], 2], T('quatro juntos não furam o limite')); delete process.env.FOTOS_KIT_LIMITE_USD;
  zera(); process.env.FOTOS_KIT_GASTO_ARQUIVO = path.join(dir, 'arq', 'g.json'); fs.writeFileSync(path.join(dir, 'arq'), 'x'); await barra(/não consegui (ler|anotar)/, 502); process.env.FOTOS_KIT_GASTO_ARQUIVO = GASTO;
  delete process.env.GEMINI_API_KEY_FOTOS; await barra(/falta no Render: GEMINI_API_KEY_FOTOS/, 409); r = await montar(() => 0).pedir('fotoskit', null, 'GET'); assert.ok(r.j.ligado === false && r.j.falta.join() === 'GEMINI_API_KEY_FOTOS' && r.j.limite === 10, T('desligado'));
  process.env.GEMINI_API_KEY_FOTOS = 'chave-gemini'; delete process.env.ANTHROPIC_API_KEY_FOTOS; process.env.ANTHROPIC_API_KEY_DASHBOARD_CHAT = 'do-chat'; assert.strictEqual((await montar(() => 0).pedir('fotoskit', null, 'GET')).j.ligado, true, T('sem uma só dela, a chave do chat do dashboard serve'));
  assert.deepStrictEqual([(await montar(() => 0).pedir('fotoskit-apagar', {})).foi, (await montar(() => 0).pedir('fotoskit', {})).foi], [false, false]);

  /* A TELA: o recado da contagem, e o que ficou pronto fica quando outra falha */
  const js = /<script>([\s\S]*)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'drive-imagens-fotos-tela.html'), 'utf8'))[1], pedaco = (a, z) => js.slice(js.indexOf(a), js.indexOf(z, js.indexOf(a)));
  const conta = new Function(pedaco('function kitConta', 'const kitAceita') + ';return kitConta')(), v0 = { vistos: 10, total: 10, errados: [], defeito: '' };
  assert.deepStrictEqual([v0, { ...v0, vistos: 9 }, { ...v0, vistos: 0 }, { ...v0, errados: ['KIT COM 5'] }, null].map((v) => conta(v, 'ganchos').join(' ')), ['v ✔ Contei 10 ganchos.', 'r ⚠ Contei 9 ganchos, e o kit tem 10.', 'r ⚠ Não vi ganchos nesta foto.', 'r ⚠ Texto pra conferir: "KIT COM 5".', 'r ⚠ Não consegui contar: conte você antes de aceitar.'], T('o recado'));
  const refaz = async (l, api, chave = 'K10G') => { const idas = [], ditos = [], kit = { sku: 'K10G', total: 10, item: 'ganchos', feitas: {}, erros: {}, fotos: Object.fromEntries(l.map((i) => [i, { im: 'pai' + i, pedido: 'p' + i, c: { logo: 'cd', aj: { z: 2 } } }])) };
    await new Function('kit', 'api', 'ditos', 'retratoDe', `const chaveAtual='${chave}',skuAtual=chaveAtual,chaveDe=(x)=>x;${pedaco('const kitDaqui=', '\n')}\nconst comDrive=(t,f)=>f,msg=(t)=>ditos.push(t),passo=()=>{},mostraKit=()=>{},$=()=>({value:'1440x1920'}),createImageBitmap=async()=>'nova';${pedaco('const kitRefaz=', '/** O que a contagem')};return kitRefaz(${JSON.stringify(l)})()`)(kit, async (rota, b) => { idas.push(rota + b.i); return api(rota, b); }, ditos, (im, c) => im + (c.logo || ''));
    return { kit, idas, fim: ditos.pop() }; };
  let k = await refaz([1, 2, 7], async (rota, b) => { if (rota === 'fotoskit-contar') { if (b.i === 7) throw new Error('x'); return { certo: true }; } if (b.i === 2) throw Object.assign(new Error('fora do ar'), { st: 502 }); assert.ok(b.dados === 'pai' + b.i && b.pedido === 'p' + b.i, T('vai a foto do pai, sem o nosso logo')); return { tipo: 'image/png', dados: 'AAAA' }; });
  assert.deepStrictEqual([Object.keys(k.kit.feitas), k.kit.feitas[1].conta.certo, k.kit.feitas[7].conta, k.kit.feitas[1].c.logo, k.kit.feitas[1].c.aj, k.fim], [['1', '7'], true, null, 'cd', undefined, '⚠ 2 fotos prontas pra você ver e aceitar. Não deu na 2: fora do ar.'], T(JSON.stringify(k)));
  k = await refaz([1, 2, 3, 4, 5], async () => { throw Object.assign(new Error('o limite do mês'), { st: 409 }); }); assert.ok(k.idas.length <= 2 && Object.keys(k.kit.erros).length === 5 && /Nenhuma foto ficou pronta/.test(k.fim), T('o limite para as outras: ' + JSON.stringify(k)));
  /* gerou pro K10G, trocou pro K15G levando as fotos: nada do K10G é refeito nem aceito ali (Codex #2345) */
  k = await refaz([1], async () => assert.fail('chamou'), 'K15G'); assert.ok(!k.idas.length && /são do kit K10G, e a pastinha aberta é a do K15G/.test(k.fim), T(k.fim));
  const aceita = (chave) => new Function(`const chaveAtual='${chave}',skuAtual=chaveAtual,chaveDe=(x)=>x,pai={},ditos=[],postas=[],cfg={1:{blob:pai}},kit={sku:'K10G',fotos:{1:{c:{blob:pai}}},feitas:{1:{blob:'nova',c:{}}}},msg=(t)=>ditos.push(t),emFila=(f)=>f(),confirm=()=>true,guardaJa=()=>{},desenha=()=>{},mostraKit=()=>{},ponhaEm=async(i,b)=>{postas.push(i+b);cfg[i]={blob:b}};
    ${pedaco('const kitDaqui=', '\n')}\n${pedaco('const kitPende=', '\n')}\n${pedaco('const kitAceita=', 'function mostraKit')};return kitAceita([1]).then(()=>[postas.join(),ditos.pop()])`)();
  assert.deepStrictEqual([await aceita('K10G'), (await aceita('K15G'))[0]], [['1nova', 'Foto nova na posição 1. Ctrl+Z desfaz. Agora é Salvar no Drive ou Enviar pro Bling.'], ''], T('aceitar'));
  assert.ok(['function esvazia()', 'const sem=!de&&s;'].every((x) => pedaco(x, '\n').includes("$('kp').hidden=true")), T('trocar de pastinha fecha o painel'));

  /* AS TRÊS EMPRESAS: só o admin */
  for (const pasta of ['amb-drive-imagens', 'good-drive-imagens', 'girassol-drive-imagens']) {
    const raiz = path.join(__dirname, '..'), auth = require(path.join(raiz, pasta, 'auth.js')), antes = auth.validarSessao; auth.validarSessao = (x) => (x === 't' ? { usuario: 'diego', perfil: 'admin' } : x === 'f' ? { usuario: 'f', perfil: 'funcionario' } : null);
    const h = require(path.join(raiz, pasta, 'index.js')).routes(async () => ({})), pede = async (tk) => { let st, b; await h({ method: 'GET', headers: { 'x-session-token': tk } }, { writeHead: (s) => { st = s; }, end: (x) => { b = JSON.parse(x); } }, new URL('http://x/' + pasta + '/api/fotoskit')); return [st, b.ligado]; };
    assert.deepStrictEqual([await pede('t'), await pede('f'), await pede('')], [[200, true], [403, undefined], [401, undefined]], T(pasta)); auth.validarSessao = antes;
  }
  console.log('[IMAGENS-FOTOS-KIT] ok — a capa sempre muda, o limite do mês segura, a chave não sai, só o admin, nas três'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
