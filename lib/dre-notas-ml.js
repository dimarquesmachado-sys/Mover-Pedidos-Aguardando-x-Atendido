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

   30/12/2026 — O CT-e VEM JUNTO (o dono: "CTe o mlivre disponibiliza … Vc deve conseguir verificar isso tb, de puxar no automático"). Depois das notas de
   cada pedaço, os CT-e dos mesmos dias (ml-full › ctesDoPeriodo), lidos e guardados pela mesma lib/dre-notas: somam em "Fretes contratados"; o que tem outro
   tomador é recusado e dito. O CT-e NUNCA segura a nota: o que não veio fica em `faltam_cte` (à parte de `faltam`), e o pedaço anda. Falha que passa tenta 3
   vezes (sem puxar as notas de novo); a que não passa, nenhuma — a repassada de amanhã pede outra vez.

   30/12/2026 — OS MESES ANTIGOS E AS DATAS (o dono: "Nao é melhor deixar automatizado ja? E deixa tb um botao pra puxar download qdo quiser e conforme data que
   quiser" … "E puxar tudo de mes em mês a partir de Janeiro 2026"). Com `desde` (um dia), a empresa que puxa sozinha busca UMA vez tudo daquele dia até ontem
   (notas e CT-e), depois da rodada do dia; o ML só entrega 18 meses, então começa no que ele ainda tem. Onde parou fica no disco (`antigos_falta`): o pedido da
   tela passa na frente e o antigo continua depois. `pedir` aceita o mês ("AAAA-MM") ou as datas ({ de, ate }, até ontem).
   Puxar os antigos leva horas: o pedido da tela feito NO MEIO deles fica guardado (<cache>/dre-notas-ml-na-frente.json) e entra quando o pedaço de agora acabar.

     criar({ empresa, dir, raiz(), sozinho(), desde?, agora?, dorme?, baixar?, baixarCte?, importar? }) → { estado(), pedir(mes, quem), passada() } e entra no relógio
       (quem passa `baixar` e não passa `baixarCte` fica sem CT-e)
     estado() → { rodando, pedido: { de, ate } | null, feito_ate, noite, espera_ate, erro, faltam: { dia: motivo }, faltam_cte: { dia: motivo }, ultima: { …, fretes }, antigos: o dia de onde ainda falta puxar os antigos | null }
     cteDoMes('AAAA-MM') → { veio, dias, tem } (01/01/2027): o Financeiro cobrava "CT-e: o sistema ainda não sabe dizer se são do Mercado Livre" em todo mês, depois de os
       CT-e já virem sozinhos de lá. `veio`: este mês foi pedido INTEIRO ao Mercado Livre (os antigos passaram por ele e a rodada do dia já passou do fim dele), sem
       dia faltando; `dias`: em quantos dias do mês o CT-e não veio inteiro (`faltam_cte`); `tem`: o Mercado Livre ENTREGOU CT-e deste mês (`cte_do_ml`, anotado a cada
       importação — o download que termina vazio não prova que os CT-e guardados são dele: Codex #2705). Sem saber (empresa que não puxa sozinha, mês de antes do que
       o ML entrega, pedido da tela ainda mexendo no mês), veio: false — "não sei" não é "veio". Os antigos puxados antes de existir a anotação são refeitos uma vez.
     passada() → Promise; iniciarRelogio() → uma empresa depois da outra, a cada minuto
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const HORA = 5, REPASSA = 7, PEDACO = 2, RESPIRO_MS = 60000, ESPERA_MS = 30 * 60000, TENTATIVAS = 3, FECHAMENTO = '05';
const _pecas = new Map();

const ehDia = (d) => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d);
/* o dia que existe no calendário (o formato sozinho deixa passar 2026-13-01 e 30 de fevereiro — Codex #2581) */
const diaReal = (d) => ehDia(d) && Number.isFinite(Date.parse(d + 'T12:00:00Z')) && new Date(Date.parse(d + 'T12:00:00Z')).toISOString().slice(0, 10) === d;
const mais = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const emSP = (ms) => { const s = new Date(ms - 3 * 3600000).toISOString(); return { dia: s.slice(0, 10), hora: +s.slice(11, 13) }; };
const mesAntes = (dia) => mais(dia.slice(0, 8) + '01', -1).slice(0, 8) + '01';
/* o dia mais antigo que o Mercado Livre ainda entrega (18 meses; aqui, o 1º dia de 17 meses atrás, com folga) */
const MESES_DO_ML = 17, maisAntigo = (dia) => { let d = dia; for (let i = 0; i < MESES_DO_ML; i++) d = mesAntes(d); return d; };
const MOTIVO = { transitorio_tente_de_novo: 'o Mercado Livre não respondeu', ja_ha_varredura_em_andamento: 'outra leitura das notas do Mercado Livre está rodando', lote_nao_veio_zip: 'o Mercado Livre não mandou o arquivo das notas', zip_ilegivel: 'o arquivo do Mercado Livre não abriu' };
const DO_DOWNLOAD_ANTIGO = /\(erro_lote_/;
/* (01/01/2027) a versão da passada dos antigos: a 2 anota em `cte_do_ml` os meses em que o Mercado Livre entregou CT-e. Quem fez a 1 refaz uma vez (o que já está guardado não repete) */
const ANTIGOS_V = 2;
const fimDoMes = (mes) => mais(mes === mes.slice(0, 5) + '12' ? (+mes.slice(0, 4) + 1) + '-01-01' : mes.slice(0, 5) + String(+mes.slice(5) + 1).padStart(2, '0') + '-01', -1);
/* o CT-e do mês veio do Mercado Livre? `e`: o guardado (ler()); `desde`: de quando a empresa puxa os antigos; `hoje`: o dia de agora. O começo dos antigos não fica
   guardado: o ML só entregava de `maisAntigo` em diante no dia em que eles rodaram, e esse dia só anda pra frente — o de hoje é o mais tarde que ele pode ter sido */
function cteDoMes(e, mes, desde, hoje) {
  if (!e || typeof mes !== 'string' || !/^20\d\d-(0[1-9]|1[0-2])$/.test(mes) || !ehDia(hoje)) return { veio: false, dias: 0, tem: false };
  const de = mes + '-01', ate = fimDoMes(mes), dias = Object.keys(e.faltam_cte || {}).filter((d) => d >= de && d <= ate).length;
  if (dias) return { veio: false, dias, tem: false };
  const lim = maisAntigo(hoje), comeco = desde && e.antigos === desde && e.antigos_v === ANTIGOS_V ? (desde < lim ? lim : desde) : null;
  const mexendo = !!e.pedido && e.pedido.de <= ate && e.pedido.ate >= de;
  return { veio: !!comeco && de >= comeco && (!e.antigos_falta || e.antigos_falta > ate) && !!e.feito_ate && e.feito_ate >= ate && !mexendo, dias: 0, tem: !!e.cte_do_ml && e.cte_do_ml[mes] === true };
}
/* (o motivo do download novo já é uma frase inteira) */
const motivoDe = (r) => /^o Mercado Livre /.test(r.detalhe || '') ? String(r.detalhe).slice(0, 220) : (MOTIVO[r.resultado] || 'o Mercado Livre recusou (' + r.resultado + ')') + (r.detalhe && r.resultado !== 'ja_ha_varredura_em_andamento' ? ': ' + String(r.detalhe).replace(/\s+/g, ' ').slice(0, 160) : '');

function criar(o) {
  for (const n of ['empresa', 'dir', 'raiz', 'sozinho']) if (!o || !o[n]) throw new Error('dre-notas-ml: falta ' + n);
  if (o.desde !== undefined && !diaReal(o.desde)) throw new Error('dre-notas-ml: desde tem que ser um dia');
  const { empresa, dir, raiz, sozinho } = o, desde = o.desde || null, agora = o.agora || (() => Date.now()), dorme = o.dorme || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  const baixar = o.baixar || ((de, ate) => require('../ml-full').notasDoPeriodo(empresa, de.replace(/-/g, ''), ate.replace(/-/g, ''))), importar = o.importar || require('./dre-notas').importar;
  const baixarCte = o.baixarCte !== undefined ? o.baixarCte : o.baixar ? null : ((de, ate) => require('../ml-full').ctesDoPeriodo(empresa, de.replace(/-/g, ''), ate.replace(/-/g, '')));
  const arq = () => path.join(dir, 'dre-notas-ml.json'), arqFrente = () => path.join(dir, 'dre-notas-ml-na-frente.json'); let rodando = false;
  /* o pedido da tela que chegou no meio dos antigos: passa na frente (os antigos continuam depois, de `antigos_falta`) */
  function furar(e) {
    if (e.pedido && !e.pedido.antigos) return false;
    let f; try { f = JSON.parse(fs.readFileSync(arqFrente(), 'utf8')); } catch (x) { return false; }
    const vale = f && diaReal(f.de) && diaReal(f.ate) && f.de <= f.ate, frio = e.do_ml && e.espera_ate > agora();
    /* a espera que o ML pediu é da CONTA: o pedido entra na frente, mas espera a hora dele (Codex #2581) */
    if (vale) { Object.assign(e, { pedido: novo(f.de, f.ate, { por: String(f.por || '') }), tentativas: 0, erro: null }, frio ? null : { espera_ate: null, do_ml: false }); salvar(e); }
    try { fs.unlinkSync(arqFrente()); } catch (x) { /* some na próxima */ }
    return !!vale;
  }
  /* o arquivo que não abre começa de novo: repassar dias não repete nota */
  function ler() {
    let d; try { d = JSON.parse(fs.readFileSync(arq(), 'utf8')); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = {};
    const p = d.pedido;
    return { feito_ate: ehDia(d.feito_ate) ? d.feito_ate : null, noite: ehDia(d.noite) ? d.noite : null, pedido: p && ehDia(p.de) && ehDia(p.ate) && p.de <= p.ate ? p : null, espera_ate: Number.isFinite(d.espera_ate) ? d.espera_ate : null, do_ml: d.do_ml === true,
      tentativas: Number.isSafeInteger(d.tentativas) ? d.tentativas : 0, erro: typeof d.erro === 'string' ? d.erro : null, faltam: d.faltam && typeof d.faltam === 'object' ? d.faltam : {}, faltam_cte: d.faltam_cte && typeof d.faltam_cte === 'object' ? d.faltam_cte : {}, antigos: ehDia(d.antigos) ? d.antigos : null, antigos_falta: ehDia(d.antigos_falta) ? d.antigos_falta : null, antigos_v: d.antigos_v === ANTIGOS_V ? ANTIGOS_V : 0, cte_do_ml: d.cte_do_ml && typeof d.cte_do_ml === 'object' && !Array.isArray(d.cte_do_ml) ? d.cte_do_ml : {}, ultima: d.ultima && typeof d.ultima === 'object' ? d.ultima : null };
  }
  const salvar = (e) => gravarAtomico(arq(), JSON.stringify(e), { sincronizar: true });
  const novo = (de, ate, extra) => Object.assign({ de, ate, inicio: de, novas: 0, cancelamentos: 0, recusadas: 0, fretes: 0, porque: [] }, extra);
  const estado = () => { const e = ler(); return { rodando, pedido: e.pedido && { de: e.pedido.de, ate: e.pedido.ate }, feito_ate: e.feito_ate, espera_ate: e.pedido ? e.espera_ate : null, erro: e.erro, faltam: e.faltam, faltam_cte: e.faltam_cte, ultima: e.ultima, so_antigos: rodando && !!(e.pedido && e.pedido.antigos), antigos: desde && sozinho() ? (e.antigos === desde && e.antigos_v === ANTIGOS_V ? e.antigos_falta : desde) : null }; };

  function pedir(mes, quem) {
    const nao = (erro, status) => ({ ok: false, status, erro }), hoje = emSP(agora()).dia, ontem = mais(hoje, -1); let de, ate;
    if (mes && typeof mes === 'object') {   /* as datas que a pessoa escolheu */
      if (!diaReal(mes.de) || !diaReal(mes.ate)) return nao('data inválida', 400);
      if (mes.de > mes.ate) return nao('a data de início é depois da data do fim', 400);
      if (mes.de > ontem) return nao('só dá pra puxar até ontem: o dia de hoje ainda não acabou', 400);
      if (mes.de < maisAntigo(hoje)) return nao('o Mercado Livre só entrega os últimos 18 meses: comece de ' + maisAntigo(hoje).split('-').reverse().join('/') + ' em diante', 400);
      de = mes.de; ate = mes.ate < ontem ? mes.ate : ontem;
    } else {
      if (typeof mes !== 'string' || !/^20\d\d-(0[1-9]|1[0-2])$/.test(mes)) return nao('mês inválido', 400);
      de = mes + '-01'; const fim = mais(mais(de, 31).slice(0, 8) + '01', -1); ate = fim < ontem ? fim : ontem;
      if (de > ontem) return nao('este mês ainda não tem um dia inteiro pra puxar', 400);
    }
    if (!raiz()) return nao('não sei o CNPJ desta empresa: não dá pra conferir de quem é a nota', 409);
    const e = ler();
    if (rodando && e.pedido && e.pedido.antigos) {
      /* um pedido guardado por vez: o 2º não apaga o 1º, que já foi aceito (Codex #2581) */
      let ja = null; try { ja = JSON.parse(fs.readFileSync(arqFrente(), 'utf8')); } catch (x) { ja = null; }
      if (ja && diaReal(ja.de) && diaReal(ja.ate) && ja.de <= ja.ate) return nao('já tem um pedido esperando a vez (de ' + ja.de.split('-').reverse().join('/') + ' a ' + ja.ate.split('-').reverse().join('/') + '): espere ele entrar', 409);
      try { gravarAtomico(arqFrente(), JSON.stringify({ de, ate, por: String(quem || '') }), { sincronizar: true }); } catch (x) { return nao('não consegui guardar o pedido (' + ((x && x.code) || 'disco') + ')', 500); }
      return { ok: true, de, ate, depois: true };
    }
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
      let e = ler(); furar(e); const hoje = emSP(agora()), ontem = mais(hoje.dia, -1), frio = e.do_ml && e.espera_ate > agora();   /* (o ML pediu pra esperar: nem pedido novo) */
      /* a rodada do dia passa na frente dos antigos (que continuam depois, de `antigos_falta`): senão eles seguravam a nota de ontem por dias (Codex #2581) */
      if (!frio && (!e.pedido || e.pedido.antigos) && hoje.hora >= HORA && e.noite !== hoje.dia && sozinho()) {
        const comeco = mesAntes(hoje.dia), normal = e.feito_ate ? mais(e.feito_ate, 1 - REPASSA) : comeco;
        e.noite = hoje.dia; e.pedido = novo(hoje.dia.slice(8) === FECHAMENTO && comeco < normal ? comeco : normal, ontem, { sozinho: true }); e.tentativas = 0; e.espera_ate = null; e.do_ml = false;
        if (e.pedido.de > ontem) e.pedido.de = ontem;
        salvar(e);
      }
      if (!frio && !e.pedido && sozinho()) {
        const velhos = Object.keys(e.faltam).filter((d) => ehDia(d) && d <= ontem && DO_DOWNLOAD_ANTIGO.test(e.faltam[d])).sort();
        if (velhos.length) { Object.assign(e, { pedido: novo(velhos[0], velhos[velhos.length - 1]), tentativas: 0, espera_ate: null, do_ml: false }); salvar(e); }
      }
      /* os meses antigos, uma vez (e de onde parou, se o pedido da tela passou na frente) */
      if (!frio && !e.pedido && desde && sozinho()) {
        if (e.antigos !== desde || e.antigos_v !== ANTIGOS_V) { const lim = maisAntigo(hoje.dia); e.antigos = desde; e.antigos_v = ANTIGOS_V; e.antigos_falta = desde < lim ? lim : desde; }
        if (e.antigos_falta > ontem) e.antigos_falta = null;
        if (e.antigos_falta) Object.assign(e, { pedido: novo(e.antigos_falta, ontem, { antigos: true }), tentativas: 0, espera_ate: null, do_ml: false });
        salvar(e);
      }
      while (e.pedido && !(e.espera_ate > agora())) {
        const p = e.pedido, ate = mais(p.de, PEDACO - 1) < p.ate ? mais(p.de, PEDACO - 1) : p.ate, dias = []; for (let d = p.de; d <= ate; d = mais(d, 1)) dias.push(d);
        const cnpj = raiz(); let falha = null, passa = true, pede = 0, ficou = null, noCte = false, ficouCte = null;
        if (!cnpj) falha = 'não sei o CNPJ desta empresa';
        else if (p.nf_ate === ate) ficou = p.nf_ficou || null;   /* (as notas deste pedaço já vieram: a tentativa é só do CT-e) */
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
        if (!falha && baixarCte) {
          if (p.nf_ate !== ate) { p.nf_ate = ate; p.nf_ficou = ficou; e.tentativas = 0; }
          noCte = true;
          let rc; try { rc = await baixarCte(p.de, ate); } catch (x) { rc = { ok: false, passa: true, resultado: 'erro', detalhe: x && x.message }; }
          if (!rc.ok) { falha = motivoDe(rc); passa = rc.passa !== false; pede = (rc.retryAfterS || 0) * 1000; }
          else {
            const ic = await importar(dir, cnpj, [{ nome: 'mercado-livre-cte.zip', conteudo: rc.buf }]);
            if (ic.erro) falha = ic.erro;
            else if (ic.estrago) { falha = 'o arquivo dos CT-e do Mercado Livre veio estragado: ' + ic.estrago; passa = false; }
            else if (rc.parcial) { falha = rc.parcial; passa = false; }
            else { if (ic.recusados_total) ficouCte = ic.recusados_total + (ic.recusados_total === 1 ? ' CT-e não entrou: ' : ' CT-e não entraram: ') + ic.recusados[0].erro; p.fretes = (p.fretes || 0) + ic.novas + ic.trocadas; }
            /* o mês em que o Mercado Livre entregou CT-e (novo ou já guardado): só com isso o Financeiro diz que o CT-e dele está aqui (Codex #2705) */
            if (!ic.erro && !ic.estrago) for (const m of Object.keys(ic.ctes || {})) if (ic.ctes[m] > 0) e.cte_do_ml[m] = true;
          }
        }
        /* a nota: falha que passa nunca pula o dia, e a que não passa tenta 3 vezes. O CT-e não segura a nota: a que passa tenta 3 vezes, a que não passa, nenhuma */
        if (falha && (noCte ? passa && ++e.tentativas < TENTATIVAS : passa || ++e.tentativas < TENTATIVAS)) { e.erro = (noCte ? 'CT-e: ' : '') + falha; e.espera_ate = agora() + Math.max(pede, ESPERA_MS); e.do_ml = pede > 0; salvar(e); console.warn('[DRE] ' + empresa + ': ' + (noCte ? 'CT-e' : 'notas') + ' do Mercado Livre de ' + p.de + ' — ' + falha); return; }
        for (const d of dias) {
          const nf = noCte ? ficou : falha || ficou; if (nf) e.faltam[d] = nf; else delete e.faltam[d];
          if (baixarCte) { const c = noCte ? falha || ficouCte : 'as notas deste dia não vieram, e o CT-e não foi pedido'; if (c) e.faltam_cte[d] = c; else delete e.faltam_cte[d]; }
        }
        delete p.nf_ate; delete p.nf_ficou;
        /* desistiu do CT-e deste pedaço com o ML pedindo pra esperar: o pedaço anda, mas a espera é da CONTA e vale pro próximo pedido (Codex #2570) */
        const esfria = noCte && falha && pede > 0;
        Object.assign(e, { tentativas: 0, erro: null, espera_ate: esfria ? agora() + pede : null, do_ml: !!esfria }); p.de = mais(ate, 1);
        if (p.antigos) e.antigos_falta = p.de > p.ate ? null : p.de;
        if (p.de > p.ate) {
          if (p.sozinho && !(e.feito_ate > p.ate)) e.feito_ate = p.ate;
          e.ultima = { em: new Date(agora()).toISOString(), de: p.inicio, ate: p.ate, novas: p.novas, cancelamentos: p.cancelamentos, recusadas: p.recusadas, porque: p.porque, fretes: baixarCte ? p.fretes || 0 : null }; e.pedido = null;
          console.log('[DRE] ' + empresa + ': notas do Mercado Livre de ' + p.inicio + ' a ' + p.ate + ' — ' + p.novas + ' novas, ' + p.cancelamentos + ' cancelamentos, ' + p.recusadas + ' recusadas' + (baixarCte ? ', ' + (p.fretes || 0) + ' CT-e' : ''));
        }
        salvar(e); if (e.pedido) await dorme(RESPIRO_MS); furar(e);
        /* no meio dos antigos chegou a hora da rodada do dia: para aqui, e a próxima volta (1 min) começa por ela */
        if (e.pedido && e.pedido.antigos) { const h = emSP(agora()); if (h.hora >= HORA && e.noite !== h.dia && sozinho()) break; }
      }
    } finally { rodando = false; }
  }
  /* sem o CT-e ligado, ou sem puxar sozinha, ninguém pediu o mês inteiro ao Mercado Livre */
  const peca = { empresa, estado, pedir, passada, sozinho, cteDoMes: (mes) => (baixarCte && sozinho() ? cteDoMes(ler(), mes, desde, emSP(agora()).dia) : { veio: false, dias: 0, tem: false }) };
  _pecas.set(empresa, peca); return peca;
}
let _girando = false;
async function girar() { if (_girando) return; _girando = true; try { for (const p of _pecas.values()) try { await p.passada(); } catch (e) { console.error('[DRE] ' + p.empresa + ': notas do Mercado Livre —', (e && e.message) || e); } } finally { _girando = false; } }
/* pela agenda do processo (28/12, Codex A155): no deploy não começa volta nova, e a que está no meio é esperada */
function iniciarRelogio(op) { const A = require('./agendas-do-processo'); return (op && op.setInterval ? A.criar(op) : A).aCada('dre.notas-do-ml', 60000, () => girar()); }
module.exports = { criar, girar, iniciarRelogio, cteDoMes, _limpar: () => _pecas.clear() };
