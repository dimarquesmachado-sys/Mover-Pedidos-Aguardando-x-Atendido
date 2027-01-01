'use strict';
/* lib/drive-imagens-empresa.js — o módulo de imagens de UMA empresa, montado das peças do lib: a tela de Imagens (Drive → Bling), 🖼️ Criar fotos, ➕ Criar kits, o Drive e
   o Canva. O dono, 28/12/2026: "quero q sirva pra good, girassol e amb" … "faz o da Girassol então funcionar".
   A Girassol nasceu daqui; a GOOD e a AMBTotal, que eram cópias, passaram pra cá em 28/12 (Codex A338). Empresa nova = uma ficha como a de girassol-drive-imagens/index.js.
   O Bling: a empresa entrega o gerenciador de token que JÁ TEM (`tokens`), sem mais um app pra autorizar; ou, se tem um app só das imagens (as três, desde 01/01/2027), a peça dele (`app`,
   lib/drive-imagens-app-bling). */
const fs = require('fs'), path = require('path');
const lotes = require('./drive-imagens-lotes'), fotos = require('./drive-imagens-fotos'), pastinha = require('./drive-imagens-pastinha'), kits = require('./drive-imagens-kit'), canva = require('./drive-imagens-canva');
const TIPOS = { '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

/** @param {{ pasta: string, prefixo: string, empresa: string, sessao: string, conta: string, disco: string, auth: any, tokens?: any, religar?: string, app?: any, icone: string, marca?: string, logo?: string, escolhePasta?: boolean, reservasGoogle?: string[], grupoCanva?: string, partes?: { drive?: any, bling?: any } }} o
    `marca`: a imagem do alto da tela (sem ela, o ícone). `escolhePasta: false`: a pasta das imagens é a do Render, e a tela de ligar o Drive não pergunta. */
function criar(o) {
  const { pasta, empresa, sessao, auth, disco, app } = o, tokens = app ? app.tokens : o.tokens, escolhePasta = o.escolhePasta !== false, B = '/' + pasta, arqDrive = path.join(disco, 'drive-script.json'), env = (n) => process.env[o.prefixo + '_' + n];
  const FREIO = require('./http/freio-login').criar(pasta);
  const pastaLigada = () => { try { return JSON.parse(fs.readFileSync(arqDrive, 'utf8')).mae || null; } catch { return null; } };
  const drive = (o.partes && o.partes.drive) || require('./drive-imagens-google').criar({ prefixo: o.prefixo, reservas: o.reservasGoogle, pasta: escolhePasta ? pastaLigada : undefined });
  const bling = (o.partes && o.partes.bling) || require('./drive-imagens-bling').criar({ tokens, conta: o.conta, rotulo: pasta });
  const envio = require('./drive-imagens-envio').criar({ drive, bling, rotulo: pasta });
  const KITS = kits.criar({ bling, rotulo: pasta, conta: o.conta }), PEDIDOS = require('./drive-imagens-pedidos').criar({ arquivo: path.join(disco, 'pedidos-fotos.json') });
  const FOTOS_KIT = require('./drive-imagens-fotos-kit').criar({ bling, rotulo: pasta });   /* as fotos do kit a partir das do pai */
  const SONDA = require('./drive-imagens-kit-sonda').criar({ bling, rotulo: pasta, montarCorpo: kits.montarCorpo, arquivo: path.join(disco, 'sonda-fotos.json') });   /* (31/12) como a foto entra no kit de variações: só produto de teste */
  const CANVA = canva.daEmpresa({ pasta, prefixo: o.prefixo, disco, grupo: o.grupoCanva, empresa });
  const PASTINHA = pastinha.criar({ drive, rotulo: pasta, arquivo: arqDrive, escolhePasta, script: () => ({ url: env('DRIVE_SCRIPT_URL'), chave: env('DRIVE_SCRIPT_CHAVE') }) });
  const blingLigado = () => { try { const t = tokens.lerTokens() || {}; return !!(t.access_token || t.refresh_token); } catch { return false; } };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inicio = () => Object.entries({ PASTA: pasta, SESSAO: sessao, EMPRESA: esc(empresa), ICONE: B + '/' + o.icone, MARCA: B + '/' + (o.marca || o.icone), RELIGAR: app ? `<a href="${B}/setup" target="_blank">autorizar agora</a>` : esc(o.religar) }).reduce((t, [k, v]) => t.split('{{' + k + '}}').join(v), require('./versao-arquivo').aplicar(fs.readFileSync(path.join(__dirname, 'drive-imagens-tela.html'), 'utf8')));
  const dela = { pasta, sessao, empresa };
  const json = (res, st, b) => { res.writeHead(st, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(b)); return true; };
  const html = (res, b) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(b); return true; };

  async function api({ req, res, sub, metodo, query, readBody, s }) {
    const quem = s.usuario, lerCorpo = () => readBody(req), base = { metodo, sub, query, lerCorpo, quem, perfil: s.perfil, json, res };
    if (metodo === 'GET' && sub === 'status') return json(res, 200, { bling: blingLigado(), drive: drive.estaConfigurado(), pastaMae: drive.pastaMae(), gravaDrive: PASTINHA.podeGravar(), conta: s.perfil === 'admin' ? drive.conta() : null, perfil: s.perfil, usuario: quem });
    if (metodo === 'GET' && sub === 'pastas') { try { const r = await envio.listarPastas(); return json(res, 200, Object.assign({ total: r.pastas.length }, r)); } catch (e) { return json(res, 500, { erro: e.message }); } }
    if (metodo === 'GET' && sub === 'pastas-nomes') { try { return json(res, 200, await require('./drive-imagens-pastas').nomes(drive)); } catch (e) { return json(res, 500, { erro: e.message }); } }
    if (metodo === 'POST' && sub === 'verificar-bling') {
      const { skus } = await lerCorpo() || {}; if (!Array.isArray(skus) || !skus.length) return json(res, 400, { erro: 'Envie array de SKUs' });
      return json(res, 200, { resultados: await lotes.consultarEmLotes(skus, (x) => bling.buscarProdutoPorCodigo(x), 5) });
    }
    const fazer = { processar: [envio.processarUm, { chave: (i) => i.sku || '(sem nome)', segurarErro: true }], 'enviar-bling': [envio.enviarUm, { segurarErro: true }], 'processar-e-enviar': [envio.processarEEnviarUm, { segurarErro: true }] };
    if (metodo === 'POST' && Object.prototype.hasOwnProperty.call(fazer, sub)) {
      const { items } = await lerCorpo() || {}; if (!Array.isArray(items) || !items.length || !items.every((i) => i && typeof i === 'object')) return json(res, 400, { erro: 'Envie array items' });
      const resultados = await lotes.porItem(items, ...fazer[sub]); console.log(`[${pasta} ${sub}] ${quem}: ${items.length} item(s)`); return json(res, 200, { resultados });
    }
    /* a tela Criar fotos é só do admin (o dono, 28/12: "fotos IA só pra admin") */
    if (/^(pastinha|pedidos|canva|fotoskit)/.test(sub)) {
      if (s.perfil !== 'admin') return json(res, 403, { erro: 'a tela Criar fotos é só do administrador' });
      for (const peca of [PASTINHA, CANVA, PEDIDOS, FOTOS_KIT]) if (await peca.rota(base)) return true;
    }
    /* o cadastro inteiro de um produto, como o Bling devolve (só leitura) */
    if (metodo === 'GET' && sub.startsWith('debug-produto/')) {
      try { const p = await bling.buscarProdutoPorCodigo(decodeURIComponent(sub.slice(14))); return json(res, 200, p.encontrado ? { encontrado: true, id: p.id, codigo: p.codigo, nome: p.nome, produtoCompleto: await bling.buscarProdutoPorId(p.id) } : { encontrado: false }); }
      catch (e) { return json(res, 500, { erro: e.message }); }
    }
    /* (31/12) a sonda das fotos no kit de variações: só o admin; mexe só em produto de TESTE que ela mesma cria, e apaga no fim */
    if (metodo === 'POST' && sub === 'kit-sonda-fotos') { const r = await SONDA.rota({ corpo: await lerCorpo(), quem, perfil: s.perfil }); return json(res, r.st, r.r); }
    if (metodo === 'POST' && sub.startsWith('kit-') && await KITS.rota({ metodo, sub, corpo: await lerCorpo(), quem, perfil: s.perfil, json, res })) return true;
    return json(res, 404, { erro: 'rota /api desconhecida' });
  }

  const routes = (readBody) => async function handle(req, res, urlObj) {
    const p = urlObj.pathname, metodo = req.method, r = p.slice(B.length);
    if (p !== B && !p.startsWith(B + '/')) return false;
    if (metodo === 'POST' && r === '/login') {
      const { usuario, senha } = await readBody(req) || {}, e = FREIO.entrar(req, auth, usuario, senha);
      if (!e.ok) return json(res, e.status, { ok: false, erro: e.erro });
      console.log(`[${pasta} LOGIN] ${e.usuario} (${e.perfil})`);
      return json(res, 200, { ok: true, token: auth.criarSessao(e.usuario), usuario: e.usuario, perfil: e.perfil, expiraHoras: auth.SESSAO_HORAS });
    }
    if (metodo === 'POST' && r === '/logout') { auth.removerSessao(req.headers['x-session-token']); return json(res, 200, { ok: true }); }
    if (r.startsWith('/api/')) {
      const s = auth.validarSessao(req.headers['x-session-token'] || ''); if (!s) return json(res, 401, { ok: false, erro: 'Não autenticado. Faça login.' });
      return api({ req, res, sub: r.slice(5), metodo, query: urlObj.searchParams, readBody, s });
    }
    if (metodo !== 'GET') return false;
    if (r === '') { res.writeHead(302, { Location: B + '/' }); res.end(); return true; }
    if (r === '/' || r === '/index.html') return html(res, inicio());
    if (r === '/kits') return html(res, kits.tela(dela));
    if (r === '/fotos') return html(res, fotos.tela(Object.assign({ logo: o.logo ? B + '/' + o.logo : '' }, dela)));
    if (r === '/fotos-drive') return html(res, fotos.telaLigar(Object.assign({ escolhePasta }, dela)));
    /* a volta do Canva passa antes pela confirmação do admin (lib/http/autorizacao-confirmada) */
    if (r === '/fotos-canva' || r === '/canva/callback') {
      const aviso = r === '/canva/callback' ? await CANVA.voltou(urlObj.searchParams) : null;
      res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('Cache-Control', 'no-store');
      return html(res, canva.telaLigar(Object.assign({ volta: CANVA.volta, aviso }, dela)));
    }
    if (app && await app.rota(r, urlObj, res)) return true;
    if (r === '/health') return json(res, 200, { ok: true, modulo: pasta, bling: app ? app.estado() : blingLigado(), drive: drive.estaConfigurado(), usuariosCadastrados: auth.listarUsuarios().length });
    const arq = /^\/([a-z0-9-]+(\.png|\.jpg|\.svg|\.ico))$/.exec(r), cheio = arq && path.join(__dirname, '..', 'public', pasta, arq[1]);
    if (cheio && fs.existsSync(cheio)) { res.writeHead(200, { 'Content-Type': TIPOS[arq[2]] }); fs.createReadStream(cheio).pipe(res); return true; }
    return false;
  };
  function bootstrap() {
    setTimeout(() => console.log(`[${pasta}] Pronto. Bling=${blingLigado()} | Drive=${drive.estaConfigurado()} | usuários=${auth.listarUsuarios().length}`), 4000);
  }
  return { id: pasta, nome: empresa + ' Imagens (Drive x Bling)', rotinas: app ? app.rotinas : {}, routes, bling, crons: app ? app.crons : {}, bootstrap };
}
module.exports = { criar };
