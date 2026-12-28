'use strict';

/**
 * Módulos carregados pelo orquestrador — separados em LOJAS e APLICAÇÕES (13/09/2026).
 *
 * A auditoria do Codex apontou o problema com precisão: este arquivo era uma lista só, em
 * que as três empresas conviviam com quinze módulos que não são empresa nenhuma (ponto,
 * imagens, backup, respostas rápidas). Duas consequências ruins:
 *
 *   • quem lia não sabia dizer o que é loja e o que é aplicação auxiliar;
 *   • havia DOIS mecanismos de ativação com semânticas diferentes — `EMPRESAS` no registro
 *     canônico e `SKIP_EMPRESAS` aqui —, então desativar uma loja dependia de qual dos dois
 *     o leitor conhecia.
 *
 * Agora as lojas saem do REGISTRO (contrato-empresas.json) e as aplicações ficam na lista
 * própria. A ativação é uma coisa só: `EMPRESAS` diz quais LOJAS sobem; `SKIP_EMPRESAS`
 * desliga qualquer módulo, loja ou aplicação, por id ou alias — os dois normalizados pelo
 * registro, então "amb" e "ambtotal" valem igual.
 *
 * ⚠️ O que este arquivo NÃO faz, de propósito: criar loja a partir do contrato sem a pasta.
 * Isso é a fábrica de módulo fiscal, o passo seguinte da auditoria. Aqui o ganho é clareza e
 * UM contrato de ativação — sem isso, a fábrica nasceria sobre a mesma ambiguidade.
 */

const _registroLib = require('../lib/empresas/registro');
const _registro = (() => {
  try { return _registroLib.carregar({ servico: 'mover-pedidos' }); }
  catch (e) {
    /* 14/09 (auditoria do Codex, P1) — só o contrato ILEGÍVEL (arquivo ausente, JSON
       quebrado) cai pro modo antigo. Contrato LIDO mas com regra violada (alias colidindo,
       capacidade fora do vocabulário) é bug de configuração: subir mesmo assim é o oposto
       do que a validação existe pra garantir — deixa o erro derrubar o boot. */
    if (e instanceof _registroLib.ContratoInvalidoError) throw e;
    console.warn('[config] registro indisponível (' + (e.message || e) + ') — ativação no modo antigo');
    return null;
  }
})();

/* LOJAS: os módulos fiscais. A chave é o id canônico do contrato; o require continua
   explícito porque a pasta ainda é necessária (ver aviso acima). */
const LOJAS = {
  girassol: () => require('../girassol'),
  ambtotal: () => require('../ambtotal'),
  good: () => require('../good'),
};

/* APLICAÇÕES: tudo o que NÃO é empresa — ferramentas que atendem uma ou mais lojas. */
const APLICACOES = [
  require('../fragil'),
  require('../estoque'),
  require('../estoque-girassol'),
  require('../respostas-rapidas'),
  require('../auto-mensagens'),
  require('../lixas-combinar'),
  require('../good-drive-imagens'),
  require('../amb-drive-imagens'),
  require('../girassol-drive-imagens'),
  require('../ponto'),
  require('../girassol-backup-offline/gbo-app'),   // 05/08: era require('../girassol-backup-offline') e resolvia pro index.js da pasta.
                                                  // Renomeado pra gbo-app.js porque havia 21 index.js no repo e isso já causou upload na pasta errada.
  require('../good-checkout-offline'),
  require('../amb-checkout-offline'),
  require('../good-mm-diag'),
  require('../good-mm-etiquetas'),
  require('../girassol-mm-etiquetas'),
  require('../backup-github'),
];

/* ── ATIVAÇÃO: um contrato só ────────────────────────────────────────────────── */
const _skipBruto = (process.env.SKIP_EMPRESAS || '').split(',').map(s => s.trim()).filter(Boolean);
const SKIP = new Set(_skipBruto.map(x => (_registro && _registro.normalizar(x)) || x.toLowerCase()));

const extras = [];   /* lojas que nascem do contrato, sem pasta */

function _lojasAtivas() {
  const ids = Object.keys(LOJAS);
  let escolhidas = ids;
  if (_registro) {
    /* EMPRESAS com typo ou empresa fora do contrato tem que ABORTAR o boot, não subir
       "todas as lojas conhecidas" — isso seria abrir rotas e crons de lojas que o deploy
       pediu pra NÃO ligar. Falha alto e não se recupera: deixa o erro subir. */
    const ativas = _registro.ativas();
    escolhidas = ativas.map(e => e.id).filter(id => ids.includes(id));
    /* 18/12 (Codex A328): a empresa que o contrato desliga neste serviço (a recém-cadastrada) fica de fora — dito no log,
       pra ninguém procurar por que ela não subiu */
    for (const id of _registro.desligadas()) {
      if (!ativas.some(e => e.id === id)) console.log('[config] loja "' + id + '" está no contrato, mas DESLIGADA neste serviço (ativa_em.mover-pedidos: false) — não sobe');
    }
    /* loja no contrato e ativa na env, mas sem pasta aqui: avisa ALTO em vez de sumir em
       silêncio — é exatamente o caso da "quarta empresa" enquanto a fábrica não existe. */
    /* 14/09 — loja no contrato SEM pasta agora é MONTADA a partir do registro, em vez de só
       avisada. É o critério de aceitação da auditoria: empresa nova entra com registro e
       credenciais, sem pasta e sem editar JavaScript. As três existentes seguem com as
       pastas delas de propósito: carregam história (caminho de token relativo ao módulo, env
       sem prefixo, estratégia própria de retentativa no F1) que o montador não deve
       adivinhar — e adivinhar aqui custaria token perdido no meio do expediente. */
    /* 15/09 (P1 do Codex) — o catch aqui embaixo engolia o erro de montagem: logava e
       seguia o boot sem a empresa, mesmo pra erro de CONFIGURAÇÃO (ex.: falta ME_LOJA_IDS).
       Isso contradiz o resto deste arquivo — EMPRESAS inválida já aborta o boot (ver acima)
       — e contradiz o que o guard de ME_LOJA_IDS promete: "a montagem falha no boot em vez
       de a empresa ignorar todos os pedidos em silêncio". Empresa ativa e no contrato que
       não consegue montar é configuração quebrada: deixa o erro subir e derrubar o boot,
       não vira loja fantasma sem rotas nem crons. */
    let ocupadosF3 = null;   /* Codex A334: os minutos do F3 já reservados — as pastas antigas + as novas montadas neste laço */
    for (const e of ativas) {
      /* ⚠️ 04/10 — O SKIP NÃO ALCANÇAVA A EMPRESA SEM PASTA (auditoria do Codex, achado D).
         Estes `extras` são montados AQUI e concatenados lá embaixo DEPOIS do filtro — então
         `SKIP_EMPRESAS=quarta` não desligava a quarta empresa declarativa, justamente a forma
         que a empresa NOVA vai ter. Desligar uma loja que deu problema é a única rede de
         segurança ao plugar um CNPJ novo; sem isto, não existe rollback.
         `SKIP` já vem normalizado (alias → id canônico), então vale pros dois nomes. */
      if (SKIP.has(e.id) || SKIP.has(String(e.id || '').toLowerCase())) {
        console.log('[config] loja "' + e.id + '" (contrato, sem pasta) pulada (SKIP_EMPRESAS)');
        continue;
      }
      if (!ids.includes(e.id)) {
        const { montarEmpresa } = require('../lib/fiscal/montar-empresa');
        /* 18/12/2026 (auditoria do Codex, A334) — os minutos ocupados eram recalculados a cada volta SÓ com as pastas antigas:
           a empresa nova montada na volta anterior ficava fora da reserva, e duas empresas novas recebiam o MESMO minuto do F3
           (disputando a cota do Bling na mesma hora). Agora a reserva é uma só pro laço e cada montagem acrescenta o minuto dela.
           Com 0–9 todos ocupados, a montagem cai no 0 (lib/fiscal/montar-empresa › _minutoF3) — definido, não aleatório. */
        if (!ocupadosF3) {
          ocupadosF3 = ids.map(k => { try { return Number(String(LOJAS[k]().crons.nfeMl).split(',')[0]); } catch (e2) { return null; } })
                          .filter(n => n != null && !isNaN(n));
        }
        const montada = montarEmpresa(e.id, { registro: _registro, ocupadosF3 });
        extras.push(montada);
        const minuto = Number(String(montada && montada.crons && montada.crons.nfeMl).split(',')[0]);
        if (!isNaN(minuto)) ocupadosF3.push(minuto);
        console.log('[config] loja "' + e.id + '" montada a partir do contrato (sem pasta)');
      }
    }
  }
  return escolhidas.filter(id => {
    if (SKIP.has(id)) { console.log('[config] loja "' + id + '" pulada (SKIP_EMPRESAS)'); return false; }
    return true;
  });
}

const lojas = _lojasAtivas().map(id => LOJAS[id]()).concat(extras);

/* 01/11 (auditoria do Codex, achado F03) — DONO de cada aplicação que é DE UMA EMPRESA. Antes o filtro só olhava o id da
   própria aplicação: `SKIP_EMPRESAS=good` tirava o fiscal da GOOD mas deixava o checkout dela (`good-checkout-offline`) de
   pé, com bootstrap e crons — e `EMPRESAS=good` mantinha os três checkouts. Desligar uma empresa é o rollback do embarque
   de um CNPJ novo: tem que desligar TUDO dela. Ferramentas que atendem várias empresas (frágil, estoque, respostas,
   auto mensagens, lixas, ponto, backup) não têm dono aqui: elas filtram por empresa por dentro. */
const DONO_DA_APLICACAO = {
  'girassol-backup-offline': 'girassol', 'girassol-mm-etiquetas': 'girassol', 'estoque-girassol': 'girassol', 'girassol-drive-imagens': 'girassol',
  /* 15/11 (auditoria do Codex, P1 nº 8): as auto-mensagens (A COMBINAR no ML) e o lixas-combinar operam a GIRASSOL (app de ML
     e Bling dela, textos "Magazine Girassol") mas eram tratados como ferramenta global — com a Girassol suspensa o robô
     seguia consultando as vendas dela. Com dono declarado, caem junto com ela (rotas, crons e callbacks das agendas). */
  'auto-mensagens': 'girassol', 'lixas-combinar': 'girassol',
  'good-checkout-offline': 'good', 'good-mm-diag': 'good', 'good-mm-etiquetas': 'good', 'good-drive-imagens': 'good',
  'amb-checkout-offline': 'ambtotal', 'amb-drive-imagens': 'ambtotal',
};
/* id CANÔNICO dos dois lados: a loja da AMB se chama 'amb' no módulo e 'ambtotal' no contrato — comparar o texto cru
   desligaria a AMB inteira com ela LIGADA */
/* Codex #789: sem o contrato (modo antigo, _registro nulo), o apelido histórico da AMB continua valendo — senão o
   filtro de dono desligaria o checkout e o drive da AMB com a loja fiscal dela ligada */
const _ALIAS_LEGADO = { amb: 'ambtotal' };
const _canonL = (x) => {
  const t = String(x || '').trim().toLowerCase();
  if (_registro) return String(_registro.normalizar(t) || t).toLowerCase();
  return _ALIAS_LEGADO[t] || t;
};
const _lojasLigadas = new Set(lojas.map(l => _canonL(l.id)));
const aplicacoes = APLICACOES.filter(m => {
  const id = String((m && m.id) || '').toLowerCase();
  const canon = (_registro && _registro.normalizar(id)) || id;
  if (SKIP.has(id) || SKIP.has(canon)) { console.log('[config] aplicação "' + id + '" pulada (SKIP_EMPRESAS)'); return false; }
  const dono = DONO_DA_APLICACAO[id];
  if (dono && !_lojasLigadas.has(_canonL(dono))) { console.log('[config] aplicação "' + id + '" pulada — a empresa dona ("' + dono + '") está desligada (EMPRESAS/SKIP_EMPRESAS)'); return false; }
  return true;
});

/* 18/12/2026 (Codex A331): o CHECKOUT da empresa que nasceu do contrato. A capacidade "checkout" declarava uma pasta
   (`<loja>-checkout-offline`) que ninguém criava — a empresa nova ganhava o fiscal e ficava sem painel do galpão, dashboard e
   rotinas de venda. Agora a fábrica (lib/checkout/montar-checkout-empresa) monta o mesmo checkout da AMB com a empresa como
   parâmetro, usando os gerenciadores de token do fiscal dela (montado acima: `extras`). Só quem subiu (`extras` já respeita
   EMPRESAS e SKIP_EMPRESAS) e declara a capacidade. Faltou o que é DELA (situação "atendido", lojas, emitente, alíquotas): o
   boot cai dizendo o quê — a mesma regra do fiscal logo acima, empresa ligada não vira loja fantasma.
   SKIP_EMPRESAS com o id do checkout (`<empresa>-checkout-offline`) desliga só ele, como nas três (Codex #1410). */
for (const l of extras) {
  if (!_registro || _registro.temCapacidade(l.id, 'checkout') !== true) continue;
  const _moduloCk = require('../lib/checkout/config-empresa').configCheckout(l.id, { registro: _registro }).modulo;
  if (SKIP.has(_moduloCk)) { console.log('[config] aplicação "' + _moduloCk + '" pulada (SKIP_EMPRESAS)'); continue; }
  aplicacoes.push(require('../lib/checkout/montar-checkout-empresa').montarCheckoutEmpresa(l.id, { registro: _registro }));
  console.log('[config] checkout de "' + l.id + '" montado a partir do contrato (sem pasta)');
}
console.log('[config] lojas: ' + (lojas.map(l => l.id).join(', ') || '(nenhuma)') + ' | aplicações: ' + aplicacoes.length);

/* o orquestrador continua recebendo UMA lista — a separação é de leitura e de ativação, não
   de contrato com quem consome. */
module.exports = lojas.concat(aplicacoes);
module.exports.lojas = lojas;
module.exports.aplicacoes = aplicacoes;
module.exports.DONO_DA_APLICACAO = DONO_DA_APLICACAO;
