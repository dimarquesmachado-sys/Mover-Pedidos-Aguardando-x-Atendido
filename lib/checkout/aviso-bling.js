'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/aviso-bling.js — O BLING AVISA NA HORA QUE UM PRODUTO MUDOU (30/12/2026)

   O dono, depois de corrigir um EAN e um SKU no Bling: "tinha q ter algo imediato pra alterações, SKU, EAN principalmente … nesse meio tempo o estoquista lança alguma coisa, aí quebra
   tudo. mas ficar consultando minuto a minuto consome cota aí lasca tudo de vez". O Bling tem webhook (https://developer.bling.com.br/webhooks): ele chama este endereço quando o produto é
   criado ou alterado. Ninguém pergunta nada; só o produto que mudou é lido, e só se fizer diferença aqui.

     POST /<checkout da empresa>/bling-avisou   (sem sessão: quem prova que é o Bling é a ASSINATURA)
     X-Bling-Signature-256: sha256=<HMAC-SHA256 do corpo com o client secret do aplicativo>

   O que a página do Bling diz e o que isso pede daqui:
     · 2xx em até 5 s, senão ele repete por até 3 dias e depois DESLIGA o aviso → responde na hora e trabalha depois;
     · o aviso pode vir repetido e fora de ordem → a fila é por produto, e o que vale é o detalhe lido agora, nunca o que o aviso traz;
     · qualquer recurso ligado no aplicativo cai aqui → o que não é produto é aceito e ignorado.
   O que é feito com o produto:
     · CONTADO no galpão: o detalhe é lido (1 chamada) e segue pros mesmos lugares do bipe — índice, tabela do WMS (peso, medida, custo) e o EAN na contagem;
     · CONTADO e excluído no Bling (ou apagado de vez): conferido e avisado na hora (lib/checkout/cadastro-excluido);
     · novo, ou com outro código: a passada dos produtos novos (lib/checkout/produtos-novos-indice) roda agora em vez de esperar os 10 minutos — é ela que passa a contagem pro SKU novo;
     · o resto: só esquece o detalhe guardado na memória. O próximo bipe já lê o de agora, sem gastar nada antes.
   Reajuste em massa: até MAX_HORA leituras por hora, contando as da passada adiantada; o que passar fica pro bipe e pra passada de 10 minutos, que continua valendo como rede (o aviso pode estar desligado).

   registrar(empresa, { produtoDetalhe, esquecerDetalhe, salvarNoIndiceEan, lerIndiceEan, primeiroEan, CACHE_DIR, novos?, segredos?, agora?, dorme?, esperaMs?, pausaMs? })
   rota(empresa)(req, res) → responde sempre · receber(empresa, corpo, assinatura) → { status, corpo } · parado(empresa) → promessa de quando a fila esvazia (testes)
   estado(empresa) → { chaves: há client secret pra conferir?, recebidos, de_produto, recusados, lidos, ultimo, ultimo_recusado, erro, desde } — vai na saúde do sistema (nenhum segredo)
   ═══════════════════════════════════════════════════════════════════════════════ */
const crypto = require('crypto');
const path = require('path');

const MAX_CORPO = 1024 * 1024, MAX_HORA = 200, MAX_FILA = 5000, TENTATIVAS = 3, HORA_MS = 3600000, MIN_PASSADA_MS = 60000;
const pecas = new Map();
const chave = (s) => String(s == null ? '' : s).trim().toUpperCase();

/* (30/12) o checkout da AMBTotal se apresenta como "amb" e a rota chega como "ambtotal": a ficha é guardada pelo id do contrato — sem isto o aviso dela batia num 404 */
const quem = (empresa) => require('../empresas/registro').carregar({ servico: 'mover-pedidos' }).normalizar(String(empresa || '').trim().toLowerCase()) || String(empresa || '');
const daEmpresa = (empresa) => pecas.get(quem(empresa));
/* os client secrets dos aplicativos do Bling DESTA empresa: o do checkout e o fiscal (o dono pode ligar o aviso em qualquer um dos dois). A Girassol nasceu sem prefixo (o contrato diz) */
function segredosDe(empresa) {
  const e = require('../empresas/registro').carregar({ servico: 'mover-pedidos' }).obter(empresa), pre = e && e.prefixoEnv != null ? String(e.prefixoEnv) : null;
  if (pre == null) return [];
  return [pre + 'BLING_CLIENT_SECRET', pre + 'NF_BLING_CLIENT_SECRET'].map((n) => String(process.env[n] || '').trim()).filter((x) => x.length >= 16);
}
function assinou(corpo, assinatura, segredos) {
  const veio = Buffer.from(String(assinatura || '').trim().toLowerCase());
  let ok = false;
  for (const s of segredos) {
    const certa = Buffer.from('sha256=' + crypto.createHmac('sha256', s).update(corpo).digest('hex'));
    if (veio.length === certa.length && crypto.timingSafeEqual(veio, certa)) ok = true;
  }
  return ok;
}

function registrar(empresa, o) {
  for (const n of ['produtoDetalhe', 'esquecerDetalhe', 'salvarNoIndiceEan', 'lerIndiceEan', 'primeiroEan', 'CACHE_DIR']) if (!o || !o[n]) throw new Error('lib/checkout/aviso-bling: falta ' + n);
  pecas.set(quem(empresa), { nome: empresa, o, fila: new Map(), rodando: null, leituras: [], passada: 0, n: { recebidos: 0, de_produto: 0, recusados: 0, lidos: 0 }, ultimo: null, ultimo_recusado: null, erro: null, desde: new Date((o.agora || Date.now)()).toISOString() });
}

function receber(empresa, corpo, assinatura) {
  const p = daEmpresa(empresa);
  if (!p) return { status: 404, corpo: { ok: false, erro: 'não encontrado' } };
  const em = new Date((p.o.agora || Date.now)()).toISOString(), buf = Buffer.isBuffer(corpo) ? corpo : Buffer.from(String(corpo == null ? '' : corpo));
  if (!assinou(buf, assinatura, p.o.segredos ? p.o.segredos() : segredosDe(empresa))) { p.n.recusados++; p.ultimo_recusado = em; return { status: 401, corpo: { ok: false, erro: 'assinatura não confere' } }; }
  p.n.recebidos++;
  let j = null; try { j = JSON.parse(buf.toString('utf8')); } catch (e) { j = null; }
  const [recurso, acao] = String((j && j.event) || '').split('.'), id = j && j.data && j.data.id != null ? String(j.data.id).trim() : '';
  /* assinado e não é produto (ou não dá pra entender): 200, senão o Bling repete por 3 dias e desliga o aviso */
  if (recurso !== 'product' || !['created', 'updated', 'deleted'].includes(acao) || !/^\d{1,20}$/.test(id)) return { status: 200, corpo: { ok: true } };
  p.n.de_produto++; p.ultimo = em;
  p.o.esquecerDetalhe(id);
  if (p.fila.has(id) || p.fila.size < MAX_FILA) p.fila.set(id, { vezes: 0, apagado: acao === 'deleted' });
  tocar(empresa);
  return { status: 200, corpo: { ok: true } };
}

function tocar(empresa) {
  const p = daEmpresa(empresa);
  if (p.rodando) return;
  p.rodando = trabalhar(empresa, p).catch((e) => { p.erro = String((e && e.message) || e).slice(0, 160); console.warn('[' + empresa + ' aviso do Bling] ' + p.erro); }).then(() => { p.rodando = null; if (p.fila.size) tocar(empresa); });
}

async function trabalhar(empresa, p) {
  const o = p.o, agora = o.agora || Date.now, dorme = o.dorme || ((ms) => new Promise((ok) => { const t = setTimeout(ok, ms); if (t.unref) t.unref(); }));
  const espera = Number(o.esperaMs) >= 0 ? Number(o.esperaMs) : 3000, pausa = Number(o.pausaMs) >= 0 ? Number(o.pausaMs) : 700;
  await dorme(espera);   /* (salvar um produto pode mandar vários avisos: uma leitura só) */
  const GE = require('../galpao-estoque').criar({ arquivo: path.join(o.CACHE_DIR, 'galpao-estoque.json') }), novos = o.novos || ((op) => require('./produtos-novos-indice').tocar(p.nome, op));   /* (lá a ficha é pelo nome com que o checkout se apresentou) */
  const contagem = GE.resumo(), contados = new Map();
  if (!contagem.ok) p.erro = contagem.erro; else for (const x of contagem.produtos) if (x.id != null) contados.set(String(x.id).trim(), chave(x.sku));
  const idx = o.lerIndiceEan() || {}, noIndice = new Map();
  for (const k of Object.keys(idx)) if (idx[k] && idx[k].id != null) noIndice.set(String(idx[k].id), chave(idx[k].sku));
  /* (Codex #2591) o contado sem o id do Bling (só a caixa 2 dele, ou contado antes de guardar o id) é achado pelo código do índice */
  if (contagem.ok) { const s = require('./cadastro-excluido').semId(o.CACHE_DIR); if (s.size) for (const [id, k] of noIndice) if (s.has(k) && !contados.has(id)) contados.set(id, k); }
  let passada = false; const denovo = [], semCadastro = [];
  /* o que esta volta pega; o aviso que chega enquanto ela anda entra na próxima (o detalhe lido antes dele pode ser o velho) */
  const lote = [...p.fila]; p.fila.clear();
  for (const [id, f] of lote) {
    if (!contados.has(id)) { if (!noIndice.has(id) && !f.apagado) passada = true; continue; }   /* (o contado noutro código ainda não acompanhado também está pelo id; o que não está contado o bipe lê de novo sozinho) */
    p.leituras = p.leituras.filter((t) => agora() - t < HORA_MS);
    if (p.leituras.length >= MAX_HORA) continue;
    if (p.leituras.length) await dorme(pausa);
    p.leituras.push(agora());
    o.esquecerDetalhe(id);
    let det = null; try { det = await o.produtoDetalhe(id); } catch (e) { det = null; }
    if (!det || String(det.id) !== id || det.situacao === 'E') semCadastro.push(id);   /* (30/12: excluído com peça no galpão — ou nem existe mais: quem confere, com os excluídos, é o cadastro-excluido) */
    if (!det || String(det.id) !== id) { if (f.vezes + 1 < TENTATIVAS) denovo.push([id, { vezes: f.vezes + 1, apagado: f.apagado }]); continue; }
    p.n.lidos++;
    if (!chave(det.codigo) || (det.situacao && det.situacao !== 'A')) continue;   /* (sem código, inativo ou excluído: nada a escrever — a contagem fica) */
    if (contados.get(id) !== chave(det.codigo) || noIndice.get(id) !== chave(det.codigo)) passada = true;
    o.salvarNoIndiceEan(det);
    for (const r of [require('../galpao-catalogo').doDetalhe(o.CACHE_DIR, det), GE.eanDoBling(id, o.primeiroEan(det))]) if (!r.ok) { p.erro = r.erro; console.warn('[' + empresa + ' aviso do Bling] ' + det.codigo + ': ' + r.erro); }
  }
  if (semCadastro.length) { const C = require('./cadastro-excluido'); C.suspeitar(empresa, semCadastro, semCadastro.map((id) => contados.get(id))); await C.tocar(empresa); }
  /* o produto novo e o código trocado: a passada de sempre, agora. null = ela já estava rodando (pode ter lido a lista antes da mudança): mais uma vez */
  if (passada) for (let i = 0; i < TENTATIVAS; i++) {
    const falta = p.passada ? p.passada + MIN_PASSADA_MS - agora() : 0;   /* (cadastro em massa: uma passada por minuto, não uma por aviso) */
    if (falta > 0) await dorme(falta);
    /* (Codex #2577) o teto da hora é um só: a passada lê o que sobra dele (o produto com pai são 2 leituras: daí o 2) e entra na conta; sem sobra, fica pra passada de 10 minutos */
    p.leituras = p.leituras.filter((t) => agora() - t < HORA_MS);
    const resto = MAX_HORA - p.leituras.length;
    if (resto < 2) break;
    p.passada = agora();
    const r = await novos({ max: resto - 1 });
    for (let n = Number(r && r.lidos) || 0; n > 0; n--) p.leituras.push(agora());
    if (r) { if (!r.ok) p.erro = r.erro; break; }
  }
  if (denovo.length) { await dorme(10 * espera); for (const [id, f] of denovo) if (!p.fila.has(id)) p.fila.set(id, f); }
}

function rota(empresa) {
  return (req, res) => new Promise((fim) => {
    const responder = (r) => { if (res.writableEnded) return fim(true); res.writeHead(r.status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(r.corpo)); fim(true); };
    if (req.method !== 'POST') return responder({ status: 405, corpo: { ok: false, erro: 'só POST' } });
    const partes = []; let n = 0, passou = false;
    req.on('data', (c) => { n += c.length; if (n > MAX_CORPO) { if (!passou) { passou = true; responder({ status: 413, corpo: { ok: false, erro: 'corpo grande demais' } }); } return; } partes.push(c); });
    req.on('end', () => { if (!passou) responder(receber(empresa, Buffer.concat(partes), req.headers['x-bling-signature-256'])); });
    req.on('error', () => fim(true));
  });
}
async function parado(empresa) { const p = daEmpresa(empresa); while (p && p.rodando) await p.rodando; }
function estado(empresa) {
  const p = daEmpresa(empresa);
  return p ? Object.assign({ chaves: (p.o.segredos ? p.o.segredos() : segredosDe(empresa)).length > 0 }, p.n, { ultimo: p.ultimo, ultimo_recusado: p.ultimo_recusado, erro: p.erro, desde: p.desde }) : null;
}

module.exports = { registrar, receber, rota, estado, parado, segredosDe, MAX_HORA };
