'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/nf-regime-vigia.js — A NOTA QUE SAIU NO REGIME ERRADO APARECE NO CHECKOUT, NA HORA (01/01/2027)

   Em 01/01/2027 a Girassol e a GOOD saíram do Simples, e as vendas continuaram caindo antes de o Bling ser mudado. A nota com o regime velho só dá pra cancelar até 24 h depois de
   emitida e com a mercadoria aqui. A conferência do DRE (lib/dre-notas-regra) lê as notas do Mercado Livre no dia seguinte e as outras quando alguém sobe o XML: tarde demais.

   Esta peça olha a nota de CADA pedido que está no checkout, de qualquer canal. O XML já passa por aqui (lib/checkout/nf-pedido › dadosNFSimp, o DANFE simplificado), e o regime de
   quem emitiu vem nele (CRT: 1 e 2 = Simples, 3 = regime normal). O certo é o regime do mês da EMISSÃO na Configuração do DRE; empresa sem regime configurado não se confere.
   Não bateu: aviso vermelho no checkout (lib/nf-travadas, tipo `regime`), uma vez por nota. Ela sai sozinha quando o Bling diz que foi cancelada, ou quando o admin diz que resolveu.

   NÃO GASTA COTA À TOA: a nota nova já chega com o regime lido. Só é lida de novo a que o checkout guardou antes de esta peça existir, e só na empresa que mudou de regime, da mudança
   em diante (até 30 por ciclo; a que não respondeu espera 1 h). A que tem aviso é perguntada ao Bling a cada 30 min.

     conferir(crt, regime) → null (certo, ou não se sabe) | o nome do que veio
     noCiclo({ CACHE_DIR, atendidos, readJson, writeJson, dadosNFSimp, blingGet, pausa, exigir, agora? }) → { lidas, erradas, sairam }
   ═══════════════════════════════════════════════════════════════════════════════ */
const path = require('path');
const DC = require('./dre-config'), T = require('./nf-travadas');
const TIPO = 'regime', MAX_LER = 30, CANCELADA = 2, DE_NOVO_MS = 30 * 60000, SEM_RESPOSTA_MS = 3600000;
const CRT = { 1: 'Simples Nacional', 2: 'Simples Nacional', 3: 'regime normal (fora do Simples)', 4: 'MEI' }, CERTO = { simples: ['1', '2'], presumido: ['3'] };
const COMO = 'Mude o regime da empresa no Bling, cancele a nota (até 24 h depois de emitida, com a mercadoria aqui) e emita outra. Passou do prazo, fale com a contabilidade antes.';
const _quando = new Map();   /* (o que já foi perguntado ao Bling, e quando: por empresa e nota) */

const conferir = (crt, regime) => (!CRT[crt] || !CERTO[regime] || CERTO[regime].includes(String(crt)) ? null : CRT[crt]);

async function noCiclo(o) {
  const r = { lidas: 0, erradas: 0, sairam: 0 }, agora = o.agora || Date.now, c = DC.ler(DC.arquivo(o.CACHE_DIR)); if (!c.ok || !c.config.regimes.length) return r;
  const cedo = (k, ms) => { const t = _quando.get(o.CACHE_DIR + k); if (t !== undefined && agora() - t < ms) return true; if (_quando.size > 5000) _quando.clear(); _quando.set(o.CACHE_DIR + k, agora()); return false; };
  for (const ped of o.atendidos) {
    const dir = path.join(o.CACHE_DIR, String(ped.id)), arq = path.join(dir, 'nf-simp.json'); let s = o.readJson(arq, null); if (!s || s.regime_avisado) continue;
    const mes = String(s.dataEmissao || '').slice(0, 7), g = /^20\d\d-(0[1-9]|1[0-2])$/.test(mes) ? DC.regimeDoMes(c.config, mes) : { ok: false }; if (!g.ok) continue;
    const snap = o.readJson(path.join(dir, 'pedido.json'), null), id = snap && !snap.nf_anexada && snap.nf && snap.nf.id; if (!id) continue;   /* (a nota anexada à mão é outra: a do Bling não fala por ela) */
    if (!s.crt) {
      if (r.lidas >= MAX_LER || !c.config.regimes.some((x) => x.de < g.de) || cedo('|le|' + id, SEM_RESPOSTA_MS)) continue;
      r.lidas++; let novo = null; try { novo = await o.dadosNFSimp(id, snap.numero); } catch (e) { novo = null; } await o.pausa(); o.exigir('conferir o regime da nota');
      if (!novo || !novo.crt) continue;
      s = novo; o.writeJson(arq, s);
    }
    const veio = conferir(s.crt, g.regime); if (!veio) continue;
    const [a, m, d] = String(s.dataEmissao).slice(0, 10).split('-'), hora = (/[ T](\d\d:\d\d)/.exec(s.dataEmissao) || [])[1];
    const x = T.registrarAviso(o.CACHE_DIR, { tipo: TIPO, nfeId: id, numero: s.numero, motivo: 'Saiu como ' + veio + ', e a empresa está no ' + DC.REGIMES[g.regime], comoResolver: COMO, detalhe: 'pedido ' + (snap.numero || ped.id) + ' · emitida em ' + d + '/' + m + '/' + a + (hora ? ' às ' + hora : '') });
    if (!x.gravou) continue;   /* (a lista não se leu ou não gravou: tenta no próximo ciclo) */
    r.erradas++; o.writeJson(arq, Object.assign({}, s, { regime_avisado: true }));
  }
  let avisos = []; try { avisos = T.avisosDoTipo(o.CACHE_DIR, TIPO); } catch (e) { return r; }   /* (a tela já diz que a lista não se leu) */
  for (const t of avisos) {
    if (cedo('|sit|' + t.nfe_id, DE_NOVO_MS)) continue;
    let sit = null; try { const q = await o.blingGet('/nfe/' + t.nfe_id), n = q && q.ok !== false && q.data && q.data.data; sit = n ? Number(n.situacao && typeof n.situacao === 'object' ? (n.situacao.id != null ? n.situacao.id : n.situacao.valor) : n.situacao) : null; } catch (e) { sit = null; } await o.pausa(); o.exigir('conferir a nota avisada');
    if (sit === CANCELADA && T.resolverAviso(o.CACHE_DIR, TIPO, t.nfe_id)) r.sairam++;   /* (sem resposta: o aviso fica) */
  }
  return r;
}
module.exports = { conferir, noCiclo, TIPO };
