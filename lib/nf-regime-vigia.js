'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/nf-regime-vigia.js — A NOTA QUE SAIU NO REGIME ERRADO APARECE NO CHECKOUT, NA HORA (01/01/2027)

   Em 01/01/2027 a Girassol e a GOOD saíram do Simples, e as vendas continuaram caindo antes de o Bling ser mudado. A nota com o regime velho só dá pra cancelar até 24 h depois de
   emitida e com a mercadoria aqui. A conferência do DRE (lib/dre-notas-regra) lê as notas do Mercado Livre no dia seguinte e as outras quando alguém sobe o XML: tarde demais.

   Esta peça olha a nota de CADA pedido que está no checkout, de qualquer canal. O XML já passa por aqui (lib/checkout/nf-pedido › dadosNFSimp, o DANFE simplificado), e o regime de
   quem emitiu vem nele (CRT: 1 e 2 = Simples, 3 = regime normal). O certo é o regime do mês da EMISSÃO na Configuração do DRE; empresa sem regime configurado não se confere.
   Não bateu: aviso vermelho no checkout (lib/nf-travadas, tipo `regime`), uma vez por nota. Ela sai sozinha quando o Bling diz que foi cancelada, quando a mesma nota volta no regime
   certo (reenviada), ou quando o admin diz que resolveu.
   A NOTA QUE NÃO VALEU (o print do dono, 01/01: "estão rejeitadas ou bloqueadas, nenhuma validou"): pendente, rejeitada ou bloqueada não tem o que cancelar — o aviso diz isso.

   NÃO GASTA COTA À TOA: a nota nova já chega com o regime lido. Só é lida de novo a que o checkout guardou antes de esta peça existir, e só na empresa que mudou de regime, da mudança
   em diante (até 30 por ciclo; a que não respondeu espera 1 h). A que tem aviso é perguntada ao Bling a cada 30 min.

     conferir(crt, regime) → null (certo, ou não se sabe) | o nome do que veio
   "NÃO APARECEU NADA" NÃO É "ESTÁ CERTO": a que não se leu em 2 tentativas vira aviso próprio (tipo `regime_nao_li`), pra conferir no Bling antes de despachar. Sai quando se lê,
   ou quando o pedido deixa o checkout (só com a lista do Bling COMPLETA: o que falta numa lista pela metade não saiu). As tentativas ficam no disco, por nota
   (<cache>/_nf_regime_vigia.json), e não na nota guardada: a que nunca foi lida não tem nota guardada. E cada ciclo diz quantas conferiu (estado), na /nf-travadas e no conector.

     estado(CACHE_DIR) → { conferido_em, certas, erradas, sem_leitura, de_antes } dos pedidos que estavam no checkout no último ciclo | null (a empresa sem regime configurado, ou nenhum ciclo ainda)
                         de_antes: emitidas antes da mudança de regime e guardadas sem ele: não se releem
     noCiclo({ CACHE_DIR, atendidos, completa, readJson, writeJson, dadosNFSimp, blingGet, pausa, exigir, agora? }) → { lidas, erradas, sairam }
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const DC = require('./dre-config'), T = require('./nf-travadas');
const TIPO = 'regime', NAO_LI = 'regime_nao_li', VEZES = 2, MAX_LER = 30, CANCELADA = 2, DE_NOVO_MS = 30 * 60000, SEM_RESPOSTA_MS = 3600000;
const CRT = { 1: 'Simples Nacional', 2: 'Simples Nacional', 3: 'regime normal (fora do Simples)', 4: 'MEI' }, CERTO = { simples: ['1', '2'], presumido: ['3'] };
const COMO = 'Mude o regime da empresa no Bling, cancele a nota (até 24 h depois de emitida, com a mercadoria aqui) e emita outra. Passou do prazo, fale com a contabilidade antes.';
const NAO_VALEU = { 1: 'pendente', 4: 'rejeitada', 11: 'bloqueada' }, REENVIE = 'Não foi autorizada, então não tem o que cancelar: mude o regime da empresa no Bling, corrija a nota e envie de novo.';
const CONFIRA = 'Abra a nota no Bling e veja o regime antes de despachar: se saiu errado, mude o regime da empresa, cancele a nota (até 24 h depois de emitida) e emita outra.';
const arqEstado = (dir) => path.join(dir, '_nf_regime_vigia.json');
const lerEstado = (dir) => { try { const e = JSON.parse(fs.readFileSync(arqEstado(dir), 'utf8')); return e && typeof e === 'object' && !Array.isArray(e) ? e : {}; } catch (x) { return {}; } };
function estado(dir) { const e = lerEstado(dir); return Number.isInteger(e.certas) ? { conferido_em: e.conferido_em, certas: e.certas, erradas: e.erradas, sem_leitura: e.sem_leitura, de_antes: e.de_antes } : null; }
const _quando = new Map();   /* (o que já foi perguntado ao Bling, e quando: por empresa e nota) */

const conferir = (crt, regime) => (!CRT[crt] || !CERTO[regime] || CERTO[regime].includes(String(crt)) ? null : CRT[crt]);

async function noCiclo(o) {
  const r = { lidas: 0, erradas: 0, sairam: 0 }, agora = o.agora || Date.now, c = DC.ler(DC.arquivo(o.CACHE_DIR)); if (!c.ok || !c.config.regimes.length) return r;
  const cedo = (k, ms) => { const t = _quando.get(o.CACHE_DIR + k); if (t !== undefined && agora() - t < ms) return true; if (_quando.size > 5000) _quando.clear(); _quando.set(o.CACHE_DIR + k, agora()); return false; };
  const e = { conferido_em: '', certas: 0, erradas: 0, sem_leitura: 0, de_antes: 0 }, daqui = new Map(), lida = new Set(), naoLi = Object.assign({}, lerEstado(o.CACHE_DIR).nao_li);
  const quando = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d:\d\d))?/.exec(d || ''); return m ? ' · emitida em ' + m[3] + '/' + m[2] + '/' + m[1] + (m[4] ? ' às ' + m[4] : '') : ''; };
  const avisar = (tipo, id, s, onde, motivo, como) => T.registrarAviso(o.CACHE_DIR, { tipo, nfeId: id, numero: s.numero, motivo, comoResolver: como, detalhe: onde.detalhe || 'pedido ' + (onde.snap.numero || onde.ped.id) + quando(s.dataEmissao) }).gravou;
  const avisarErrada = (id, s, onde, veio, regime) => { const nv = NAO_VALEU[s.nf_situacao]; return avisar(TIPO, id, s, onde, (nv ? 'Está ' + nv + ' no Bling como ' : 'Saiu como ') + veio + ', e a empresa está no ' + DC.REGIMES[regime], nv ? REENVIE : COMO); };
  const regimeDa = (s) => { const mes = String((s && s.dataEmissao) || '').slice(0, 7); return /^20\d\d-(0[1-9]|1[0-2])$/.test(mes) ? DC.regimeDoMes(c.config, mes) : null; };
  const mudou = (g) => g.ok && c.config.regimes.some((x) => x.de < g.de), hoje = { dataEmissao: new Date(agora() - 3 * 3600000).toISOString().slice(0, 10) };
  for (const ped of o.atendidos) {
    const dir = path.join(o.CACHE_DIR, String(ped.id)), arq = path.join(dir, 'nf-simp.json'), snap = o.readJson(path.join(dir, 'pedido.json'), null), id = snap && !snap.nf_anexada && snap.nf && snap.nf.id; if (!id) continue;   /* (a nota anexada à mão é outra: a do Bling não fala por ela) */
    const onde = { arq, snap, ped }; daqui.set(String(id), onde); let s = o.readJson(arq, null), g = regimeDa(s); if (s && s.regime_avisado) { lida.add(String(id)); continue; }
    if (!g || (g.ok && !s.crt)) {   /* não se sabe o regime dela: sem a nota guardada, sem a data ou sem o CRT */
      const ref = s || { numero: snap.nf.numero, dataEmissao: snap.nf.dataEmissao }, precisa = mudou(g || regimeDa(ref) || regimeDa(hoje));
      if (g && !precisa) { e.de_antes++; continue; }
      e.sem_leitura++; if (!precisa || r.lidas >= MAX_LER || cedo('|le|' + id, SEM_RESPOSTA_MS)) continue;
      let novo = null;
      if (s) { r.lidas++; try { novo = await o.dadosNFSimp(id, snap.numero); } catch (x) { novo = null; } await o.pausa(); o.exigir('conferir o regime da nota'); }   /* (sem a nota guardada, o ciclo acabou de tentar e não conseguiu: é uma tentativa, sem pedir de novo) */
      if (!novo || !novo.crt || !regimeDa(novo)) { const n = naoLi[id] || (naoLi[id] = { vezes: 0 }); n.vezes++; if (n.vezes >= VEZES && !n.avisado) n.avisado = avisar(NAO_LI, id, ref, onde, 'Não consegui ler se saiu no regime certo', CONFIRA); continue; }   /* (avisa uma vez: o que o admin já viu não volta) */
      e.sem_leitura--; s = novo; g = regimeDa(s); o.writeJson(arq, s);
    }
    if (!g.ok) continue;   /* (mês sem regime configurado) */
    lida.add(String(id)); const veio = conferir(s.crt, g.regime); if (!veio) { e.certas++; continue; }
    if (!avisarErrada(id, s, onde, veio, g.regime)) continue;   /* (a lista não se leu ou não gravou: tenta no próximo ciclo) */
    r.erradas++; o.writeJson(arq, Object.assign({}, s, { regime_avisado: true }));
  }
  const acabou = (id) => lida.has(id) || (o.completa && !daqui.has(id)), guarda = (x) => { try { require('./escrita-atomica').gravarAtomico(arqEstado(o.CACHE_DIR), JSON.stringify(Object.assign({}, x, { nao_li: naoLi }))); } catch (y) { /* (o próximo ciclo grava) */ } };
  for (const id of Object.keys(naoLi)) if (acabou(id)) delete naoLi[id];
  let avisos = []; try { avisos = T.avisosDoTipo(o.CACHE_DIR, TIPO); for (const t of T.avisosDoTipo(o.CACHE_DIR, NAO_LI)) if (acabou(String(t.nfe_id))) T.resolverAviso(o.CACHE_DIR, NAO_LI, t.nfe_id); } catch (x) { guarda({}); return r; }   /* (a tela já diz que a lista não se leu) */
  const pedidos = new Set(Array.from(daqui.values(), (x) => String(x.snap.numero || x.ped.id))), saiu = new Set(), aindaTem = (id) => { try { return T.avisosDoTipo(o.CACHE_DIR, TIPO).some((t) => String(t.nfe_id) === id); } catch (x) { return false; } }, tirar = (id) => { if (!T.resolverAviso(o.CACHE_DIR, TIPO, id)) return; saiu.add(id); r.sairam++; };
  for (const t of avisos) {
    if (cedo('|sit|' + t.nfe_id, DE_NOVO_MS)) continue;
    const id = String(t.nfe_id), onde = daqui.get(id); let n = null; try { n = await o.dadosNFSimp(t.nfe_id, onde && onde.snap.numero); } catch (x) { n = null; } await o.pausa(); o.exigir('conferir a nota avisada');
    /* o pedido já tem outra nota, e a avisada nunca valeu (o Bling diz AGORA que continua assim, ou que ela foi apagada): não há mais o que fazer com ela. A que VALEU fica até ser cancelada */
    const trocada = !onde && pedidos.has((/^pedido (\S+)/.exec(t.detalhe || '') || [])[1]);
    if (trocada && !n && t.como_resolver === REENVIE) { let q = null; try { q = await o.blingGet('/nfe/' + id); } catch (x) { q = null; } await o.pausa(); o.exigir('conferir se a nota foi apagada'); if (q && q.status === 404) tirar(id); continue; }
    if (!n) continue;   /* (sem resposta: o aviso fica) */
    if (n.nf_situacao === CANCELADA || (trocada && NAO_VALEU[n.nf_situacao])) { tirar(id); continue; }
    const g = regimeDa(n), veio = n.crt && g && g.ok ? conferir(n.crt, g.regime) : undefined;   /* (sem o regime: fica como está) */
    if (veio && aindaTem(id)) avisarErrada(id, n, onde || { detalhe: t.detalhe }, veio, g.regime);   /* (a rejeitada que foi autorizada errada, e o contrário: muda o que fazer; o que o admin tirou enquanto o Bling respondia não volta) */
    if (veio !== null || (!onde && !o.completa)) continue;   /* (com a lista pela metade não se sabe onde está a nota guardada, que tem que ser trocada junto) */
    if (!onde || o.writeJson(onde.arq, n) !== false) tirar(id);   /* reenviada no regime certo: primeiro os dados de agora no disco, depois o aviso sai */
  }
  e.erradas = avisos.filter((t) => daqui.has(String(t.nfe_id)) && !saiu.has(String(t.nfe_id))).length; e.conferido_em = new Date(agora()).toISOString();
  guarda(e); return r;
}
module.exports = { conferir, noCiclo, estado, TIPO, NAO_LI };
