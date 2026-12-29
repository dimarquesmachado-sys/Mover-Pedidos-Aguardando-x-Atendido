'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-notas-ml.js — AS NOTAS DO MERCADO LIVRE ENTRAM SOZINHAS NO DRE (24/12/2026; docs/NORTE-DRE-PRESUMIDO.md, P5b)

   O dono: "Ver de pegar as NF q o mlivre emitir e já puxar pra dentro do nosso sistema". O zip do ML (ml-full › notasDoPeriodo) traz as notas que ele
   emitiu e as que o Bling emitiu e mandou pra ele; quem lê, confere de quem é e guarda é a lib/dre-notas, a mesma de quem sobe o XML à mão. Não gasta
   cota do Bling. Venda de outro canal não vem por aqui.

   UM PEDIDO POR VEZ, NO DISCO (<cache>/dre-notas-ml.json): de tal dia a tal dia, em pedaços de 2 dias, e cada pedaço pronto anda o começo. O deploy no meio não
   perde nada: o relógio continua dali. Repetir um dia não faz mal, a nota entra uma vez só.
     sozinho: todo dia a partir das 5h (a vigia do Full é às 3h), de 7 dias antes do que já foi puxado até ONTEM — a nota que o ML autoriza ou cancela
     depois entra na repassada. No dia 5, desde o começo do mês anterior, que é o que a contabilidade está fechando. Na 1ª vez, também.
     à mão: um mês inteiro, o botão da tela.
   O QUE DEU ERRADO É DITO: falha que passa (limite do ML, rede, varredura rodando) tenta de novo dali a 30 min, ou quando o ML mandar; a que não passa, 3 vezes,
   e aí o dia fica em `faltam`, com o motivo, até um pedido que o traga. Dia que falta nunca parece dia sem nota; o que teve nota recusada
   também fica lá. (27/12) O dia que ficou lá porque o Mercado Livre desligou o download antigo em 18/12 ("erro_lote_…") é pedido de novo sozinho, uma vez: o
   download novo (lib/ml-lote-notas) não tem erro com esse nome.

     criar({ empresa, dir, raiz(), sozinho(), agora?, dorme?, baixar?, importar? }) → { estado(), pedir(mes, quem), passada() } e entra no relógio
     estado() → { rodando, pedido: { de, ate } | null, feito_ate, noite, espera_ate, erro, faltam: { dia: motivo }, ultima }
     passada() → Promise; iniciarRelogio() → uma empresa depois da outra, a cada minuto
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const HORA = 5, REPASSA = 7, PEDACO = 2, RESPIRO_MS = 60000, ESPERA_MS = 30 * 60000, TENTATIVAS = 3, FECHAMENTO = '05';
const _pecas = new Map();

const ehDia = (d) => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d);
const mais = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const emSP = (ms) => { const s = new Date(ms - 3 * 3600000).toISOString(); return { dia: s.slice(0, 10), hora: +s.slice(11, 13) }; };
const mesAntes = (dia) => mais(dia.slice(0, 8) + '01', -1).slice(0, 8) + '01';
const MOTIVO = { transitorio_tente_de_novo: 'o Mercado Livre não respondeu', ja_ha_varredura_em_andamento: 'outra leitura das notas do Mercado Livre está rodando', lote_nao_veio_zip: 'o Mercado Livre não mandou o arquivo das notas', zip_ilegivel: 'o arquivo do Mercado Livre não abriu' };
const DO_DOWNLOAD_ANTIGO = /\(erro_lote_/;
/* (o motivo do download novo já é uma frase inteira) */
const motivoDe = (r) => /^o Mercado Livre /.test(r.detalhe || '') ? String(r.detalhe).slice(0, 220) : (MOTIVO[r.resultado] || 'o Mercado Livre recusou (' + r.resultado + ')') + (r.detalhe && r.resultado !== 'ja_ha_varredura_em_andamento' ? ': ' + String(r.detalhe).replace(/\s+/g, ' ').slice(0, 160) : '');

function criar(o) {
  for (const n of ['empresa', 'dir', 'raiz', 'sozinho']) if (!o || !o[n]) throw new Error('dre-notas-ml: falta ' + n);
  const { empresa, dir, raiz, sozinho } = o, agora = o.agora || (() => Date.now()), dorme = o.dorme || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  const baixar = o.baixar || ((de, ate) => require('../ml-full').notasDoPeriodo(empresa, de.replace(/-/g, ''), ate.replace(/-/g, ''))), importar = o.importar || require('./dre-notas').importar;
  const arq = () => path.join(dir, 'dre-notas-ml.json'); let rodando = false;
  /* o arquivo que não abre começa de novo: repassar dias não repete nota */
  function ler() {
    let d; try { d = JSON.parse(fs.readFileSync(arq(), 'utf8')); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = {};
    const p = d.pedido;
    return { feito_ate: ehDia(d.feito_ate) ? d.feito_ate : null, noite: ehDia(d.noite) ? d.noite : null, pedido: p && ehDia(p.de) && ehDia(p.ate) && p.de <= p.ate ? p : null, espera_ate: Number.isFinite(d.espera_ate) ? d.espera_ate : null, do_ml: d.do_ml === true,
      tentativas: Number.isSafeInteger(d.tentativas) ? d.tentativas : 0, erro: typeof d.erro === 'string' ? d.erro : null, faltam: d.faltam && typeof d.faltam === 'object' ? d.faltam : {}, ultima: d.ultima && typeof d.ultima === 'object' ? d.ultima : null };
  }
  const salvar = (e) => gravarAtomico(arq(), JSON.stringify(e), { sincronizar: true });
  const novo = (de, ate, extra) => Object.assign({ de, ate, inicio: de, novas: 0, cancelamentos: 0, recusadas: 0, porque: [] }, extra);
  const estado = () => { const e = ler(); return { rodando, pedido: e.pedido && { de: e.pedido.de, ate: e.pedido.ate }, feito_ate: e.feito_ate, espera_ate: e.pedido ? e.espera_ate : null, erro: e.erro, faltam: e.faltam, ultima: e.ultima }; };

  function pedir(mes, quem) {
    const nao = (erro, status) => ({ ok: false, status, erro }), ontem = mais(emSP(agora()).dia, -1);
    if (typeof mes !== 'string' || !/^20\d\d-(0[1-9]|1[0-2])$/.test(mes)) return nao('mês inválido', 400);
    const de = mes + '-01', fim = mais(mais(de, 31).slice(0, 8) + '01', -1), ate = fim < ontem ? fim : ontem;
    if (de > ontem) return nao('este mês ainda não tem um dia inteiro pra puxar', 400);
    if (!raiz()) return nao('não sei o CNPJ desta empresa: não dá pra conferir de quem é a nota', 409);
    const e = ler();
    if (rodando) return nao('já estou puxando as notas do Mercado Livre — espere terminar', 409);
    if (e.do_ml && e.espera_ate > agora()) return nao('o Mercado Livre pediu pra esperar: tento de novo sozinho daqui a ' + Math.ceil((e.espera_ate - agora()) / 60000) + ' min', 409);
    Object.assign(e, { pedido: novo(de, ate, { por: String(quem || '') }), espera_ate: null, do_ml: false, tentativas: 0, erro: null });
    try { salvar(e); } catch (x) { return nao('não consegui guardar o pedido (' + ((x && x.code) || 'disco') + ')', 500); }
    passada().catch(() => {});
    return { ok: true, de, ate };
  }

  async function passada() {
    if (rodando) return;
    rodando = true;
    try {
      let e = ler(); const hoje = emSP(agora()), ontem = mais(hoje.dia, -1);
      if (!e.pedido && hoje.hora >= HORA && e.noite !== hoje.dia && sozinho()) {
        const comeco = mesAntes(hoje.dia), normal = e.feito_ate ? mais(e.feito_ate, 1 - REPASSA) : comeco;
        e.noite = hoje.dia; e.pedido = novo(hoje.dia.slice(8) === FECHAMENTO && comeco < normal ? comeco : normal, ontem, { sozinho: true }); e.tentativas = 0; e.espera_ate = null; e.do_ml = false;
        if (e.pedido.de > ontem) e.pedido.de = ontem;
        salvar(e);
      }
      if (!e.pedido && sozinho()) {
        const velhos = Object.keys(e.faltam).filter((d) => ehDia(d) && d <= ontem && DO_DOWNLOAD_ANTIGO.test(e.faltam[d])).sort();
        if (velhos.length) { Object.assign(e, { pedido: novo(velhos[0], velhos[velhos.length - 1]), tentativas: 0, espera_ate: null, do_ml: false }); salvar(e); }
      }
      while (e.pedido && !(e.espera_ate > agora())) {
        const p = e.pedido, ate = mais(p.de, PEDACO - 1) < p.ate ? mais(p.de, PEDACO - 1) : p.ate, dias = []; for (let d = p.de; d <= ate; d = mais(d, 1)) dias.push(d);
        const cnpj = raiz(); let falha = null, passa = true, pede = 0, ficou = null;
        if (!cnpj) falha = 'não sei o CNPJ desta empresa';
        else {
          let r; try { r = await baixar(p.de, ate); } catch (x) { r = { ok: false, passa: true, resultado: 'erro', detalhe: x && x.message }; }
          if (!r.ok) { falha = motivoDe(r); passa = r.passa !== false; pede = (r.retryAfterS || 0) * 1000; }
          else {
            const i = await importar(dir, cnpj, [{ nome: 'mercado-livre.zip', conteudo: r.buf }]);
            if (i.erro) falha = i.erro;
            /* o zip que abriu pela metade (ou nem abriu): o que deu pra ler ficou guardado, e o pedaço é pedido de novo (Codex #1739) */
            else if (i.estrago) { falha = 'o arquivo do Mercado Livre veio estragado: ' + i.estrago; passa = false; }
            else if (r.parcial) { falha = r.parcial; passa = false; }   /* 27/12: o que veio ficou guardado; o dia não conta como lido */
            else {
              if (i.recusados_total) ficou = i.recusados_total + (i.recusados_total === 1 ? ' nota não entrou: ' : ' notas não entraram: ') + i.recusados[0].erro;   /* (dito no dia até uma leitura sem recusa: a próxima rodada não apaga) */ p.novas += i.novas + i.trocadas; p.cancelamentos += i.eventos; p.recusadas += i.recusados_total; for (const x of i.recusados) if (p.porque.length < 5 && !p.porque.includes(x.erro)) p.porque.push(x.erro); }
          }
        }
        if (falha && (passa || ++e.tentativas < TENTATIVAS)) { e.erro = falha; e.espera_ate = agora() + Math.max(pede, ESPERA_MS); e.do_ml = pede > 0; salvar(e); console.warn('[DRE] ' + empresa + ': notas do Mercado Livre de ' + p.de + ' — ' + falha); return; }
        for (const d of dias) if (falha || ficou) e.faltam[d] = falha || ficou; else delete e.faltam[d];
        Object.assign(e, { tentativas: 0, erro: null, espera_ate: null, do_ml: false }); p.de = mais(ate, 1);
        if (p.de > p.ate) {
          if (p.sozinho && !(e.feito_ate > p.ate)) e.feito_ate = p.ate;
          e.ultima = { em: new Date(agora()).toISOString(), de: p.inicio, ate: p.ate, novas: p.novas, cancelamentos: p.cancelamentos, recusadas: p.recusadas, porque: p.porque }; e.pedido = null;
          console.log('[DRE] ' + empresa + ': notas do Mercado Livre de ' + p.inicio + ' a ' + p.ate + ' — ' + p.novas + ' novas, ' + p.cancelamentos + ' cancelamentos, ' + p.recusadas + ' recusadas');
        }
        salvar(e); if (e.pedido) await dorme(RESPIRO_MS);
      }
    } finally { rodando = false; }
  }
  const peca = { empresa, estado, pedir, passada, sozinho };
  _pecas.set(empresa, peca); return peca;
}
let _girando = false;
async function girar() { if (_girando) return; _girando = true; try { for (const p of _pecas.values()) try { await p.passada(); } catch (e) { console.error('[DRE] ' + p.empresa + ': notas do Mercado Livre —', (e && e.message) || e); } } finally { _girando = false; } }
/* pela agenda do processo (28/12, Codex A155): no deploy não começa volta nova, e a que está no meio é esperada */
function iniciarRelogio(op) { const A = require('./agendas-do-processo'); return (op && op.setInterval ? A.criar(op) : A).aCada('dre.notas-do-ml', 60000, () => girar()); }
module.exports = { criar, girar, iniciarRelogio, _limpar: () => _pecas.clear() };
