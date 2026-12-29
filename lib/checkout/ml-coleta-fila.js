'use strict';

/* 27/12/2026 — O CÓDIGO DA COLETA QUE O E-MAIL NÃO LEVOU FICA GUARDADO E VAI DE NOVO SOZINHO.
   O caso (AMBTotal): a Toolbox leu o código e mandou pra cá; o servidor de e-mail não atendeu, o nosso ficou até 2 minutos esperando, a Toolbox desistiu nos 60 s e
   disse "o servidor não respondeu (acordando?)". Ninguém tentou de novo, e o último código entregue seguiu sendo o de 23/12. O dono já tinha dito o princípio: "NÃO VOU
   MUDAR MANUALMENTE. QUERO VER FUNCIONANDO O SISTEMINHA".
   Agora o código que CHEGOU não depende mais de alguém abrir a página do ML de novo:
     · falhou por o e-mail não atender → fica guardado (disco) e sai em 2, 5, 10 e depois de 15 em 15 minutos, até ir ou o dia de Brasília virar (o código vale só o dia);
     · o servidor de e-mail RECUSOU a senha ou o endereço → não insiste: tentar de novo com a mesma senha não resolve, e senha errada em série faz o provedor bloquear a
       gente. Fica guardado e à vista, com o motivo, e tenta UMA vez quando o serviço reinicia (é o que acontece quando a senha é acertada no Render);
     · reiniciou no meio → retoma o que estava no disco (na 1ª chamada do checkout da empresa);
     · o "Mandar agora" (reenvio do que já tinha ido) que falhou continua reenvio na fila: senão a tentativa seguinte ouvia "já foi" e sumia calada.
     · o checkout mostra o código de hoje sempre (lib/checkout/ml-coleta-do-dia): o e-mail fora do ar não para a coleta.
   Quem manda é sempre `receber` (lib/checkout/ml-codigo-coleta), na fila da empresa: a tentativa daqui e a chegada da Toolbox nunca mandam dois e-mails.
   d: { arquivo, readJson, writeJson, mandar: (entrada) => receber(...), anotar?: (via, erro) => void (só a ENTREGA: tentativa daqui não é a Toolbox mostrando a chave), dia: () => 'AAAA-MM-DD' (Brasília), agora?, agendar?: (fn, ms) => t, log? } */

const { limparDetalhes, juntarDetalhes } = require('./ml-codigo-coleta');
const ESPERAS_MIN = [2, 5, 10, 15];
const RETOMA_MS = 30000;

function criarFila(d) {
  const agora = () => (typeof d.agora === 'function' ? d.agora() : Date.now());
  const agendar = d.agendar || ((fn, ms) => require('../agendas-do-processo').depoisDe('codigo-da-coleta', ms, fn, { unref: true }));   /* 28/12 (Codex A155): o e-mail não começa com o serviço saindo — a fila está no disco */
  const log = d.log || (() => {});
  let item = null, marcado = 0, proxima = null;   /* marcado: qual agendamento vale (o velho que tocar não faz nada) */

  const temMotorista = (x) => !!(x && x.motorista && x.placa);
  const boa = (x) => !!(x && typeof x === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(x.dia)) && /^[A-Z0-9]{6,12}$/.test(String(x.codigo)) && typeof x.desde === 'string');
  function gravar() { if (d.writeJson(d.arquivo, item || {}) === false) log('⚠️ não consegui gravar a fila do código da coleta no disco: ela segue na memória até o próximo reinício'); }
  function largar() { item = null; marcado += 1; proxima = null; gravar(); }
  function marcar(ms) {
    const meu = ++marcado; proxima = new Date(agora() + ms).toISOString();
    agendar(() => (meu === marcado ? tentar() : null), ms);
  }
  const espera = () => ESPERAS_MIN[Math.min(item.tentativas, ESPERAS_MIN.length) - 1] * 60000;

  /** O que `receber` respondeu a uma chegada da Toolbox: guarda o que o e-mail não levou, solta o que foi. `dia` = o de Brasília quando ela CHEGOU: o envio que começou às
   *  23h59 e falhou depois da meia-noite é o código de ontem, e não entra. */
  function chegou(entrada, r, dia) {
    if (!r) return;
    const codigo = String((entrada && entrada.codigo) || '').trim().toUpperCase(), mesmo = item && item.codigo === codigo;
    /* o OK de outra chegada só solta se levou TUDO o que esperava aqui: "já foi" não atende o reenvio pedido, e o código que foi sem motorista e placa não leva os que estão na fila */
    if (r.ok === true) { if (mesmo && !(item.forcar && r.via === 'ja_enviado') && !(temMotorista(item.detalhes) && r.completo !== true)) largar(); return; }
    if (r.via !== 'falha_envio' || (dia && dia !== d.dia())) return;
    const segue = mesmo && item.dia === d.dia();
    item = { dia: d.dia(), codigo, detalhes: juntarDetalhes(segue ? item.detalhes : {}, limparDetalhes(entrada && entrada.detalhes)), desde: segue ? item.desde : new Date(agora()).toISOString(), tentativas: (segue ? item.tentativas : 0) + 1, ultima_em: new Date(agora()).toISOString(), erro: String(r.erro || '').slice(0, 340), insistir: r.insistir !== false, forcar: r.reenvio === true || !!(segue && item.forcar) };
    gravar();
    if (item.insistir) marcar(espera()); else { marcado += 1; proxima = null; }
  }

  async function tentar() {
    if (!item) return null;
    const virou = () => { if (item.dia === d.dia()) return false; log('o código da coleta de ' + item.dia + ' não saiu por e-mail e o dia virou: descartado'); largar(); return true; };
    if (virou()) return null;
    const meu = item; let r = null;
    try { r = await d.mandar(Object.assign({ codigo: meu.codigo, detalhes: meu.detalhes, origem: 'fila', dia: meu.dia }, meu.forcar ? { forcar: true, depois_de: meu.ultima_em } : {})); } catch (e) { r = { ok: false, via: 'falha_envio', erro: String((e && e.message) || e).slice(0, 200) }; }
    if (d.anotar) d.anotar(r.via, r.ok ? null : r.erro);
    if (item !== meu) return r;   /* chegou outro no meio do envio: ele já tem o agendamento dele */
    log('nova tentativa do código da coleta: ' + r.via + (r.erro ? ' — ' + r.erro : ''));
    if (r.ok === true || r.via !== 'falha_envio') { largar(); return r; }   /* foi, ou nunca vai (sem destino, limite do dia…): o motivo está anotado */
    if (virou()) return r;   /* a meia-noite passou enquanto o e-mail tentava */
    chegou(meu, r, meu.dia);
    return r;
  }

  /** Depois de um reinício: o que ficou no disco e ainda é de hoje volta pra fila. */
  function retomar() {
    if (item) return;
    const x = d.readJson(d.arquivo, null);
    if (!boa(x) || x.dia !== d.dia()) return;
    item = Object.assign({ detalhes: {}, tentativas: 1, ultima_em: x.desde, erro: '', insistir: true }, x);
    if (!(Number.isInteger(item.tentativas) && item.tentativas > 0)) item.tentativas = 1;
    marcar(RETOMA_MS);   /* também o recusado: reiniciar é o que acontece quando a senha é acertada no Render */
  }

  /** O que está esperando hoje → { codigo, desde, ultima_em, tentativas, proxima_em (null = não insiste), erro } | null */
  function pendente() {
    if (!item || item.dia !== d.dia()) return null;
    return { codigo: item.codigo, desde: item.desde, ultima_em: item.ultima_em, tentativas: item.tentativas, proxima_em: proxima, erro: item.erro };
  }
  return { chegou, retomar, pendente, tentar };
}

module.exports = { criarFila, ESPERAS_MIN, RETOMA_MS };
