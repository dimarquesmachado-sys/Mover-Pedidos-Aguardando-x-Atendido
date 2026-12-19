'use strict';

/**
 * lib/empresas.js — a lista de empresas em UM lugar, vinda de env (30/08).
 *
 * O dono perguntou: "se eu tivesse que ligar uma 4ª empresa hoje, como seria?". Testei em
 * vez de responder de cabeça, e a resposta era ruim: a empresa está FIXA em quatro lugares
 * diferentes (EMPRESAS_VALIDAS do magalu-oauth, o mapa de envs do Bling, a lista do
 * canário de módulos e o default do TIKTOK_LOJAS). Ligar uma loja nova exigiria mexer em
 * código — exatamente o que ele quer evitar.
 *
 * Agora a lista sai de EMPRESAS (env), com as três atuais como padrão pra nada quebrar.
 * O nome da empresa vira a chave de tudo: as envs seguem o padrão <EMPRESA>_ALGO, e quem
 * precisa de exceção (as três antigas têm nomes históricos) declara no mapa de compat.
 */

/* 13/09 — ESTE ARQUIVO VIROU FACHADA. A auditoria multiloja apontou o problema de raiz:
   a identidade de empresa tinha três fontes (o contrato, este mapa e config/empresas.js),
   com semânticas incompatíveis — o contrato diz que o id é `ambtotal` e `amb` é alias de
   borda; aqui `amb` era chave. Resultado: uma parte aceitava loja que a outra recusava, e
   adicionar empresa ao contrato ainda exigia lembrar de editar JavaScript.
   Agora quem responde é lib/empresas/registro.js, lendo o contrato. As funções abaixo
   continuam com a MESMA assinatura e o MESMO retorno (conferido nas três empresas) — é o
   que a auditoria pede: fachada durante a migração, sem tocar em fluxo de produção. */
const _registro = (() => {
  try { return require('./empresas/registro').carregar({ servico: 'mover-pedidos' }); }
  catch (e) { console.warn('[empresas] contrato indisponível (' + (e.message || e) + ') — caindo no mapa histórico'); return null; }
})();

/* nomes históricos: a Girassol nasceu sem prefixo e a AMB usa AMB_, não AMBTOTAL_.
   Mantido como REDE (contrato ilegível no boot não pode derrubar o serviço) e porque o
   teste de espelho usa este mapa pra montar o registro potencial sem depender da env. */
const COMPAT_BLING = { girassol: 'BLING_CLIENT_ID', good: 'GOOD_BLING_CLIENT_ID', amb: 'AMB_BLING_CLIENT_ID' };

/* ⚠️ o registro mora em `lib/empresas/registro` e precisa de `carregar()` — eu tinha escrito
   `./empresas-registro`, módulo que NÃO EXISTE. O `require` dentro de try/catch engolia o erro
   em silêncio, então o alias simplesmente não seria normalizado e `SKIP_EMPRESAS=amb` não
   desligaria a `ambtotal`. Carrego uma vez e reaproveito. */
let _reg = null;
function _canon(id) {
  const x = String(id || '').trim().toLowerCase();
  if (!x) return '';
  try {
    if (!_reg) _reg = require('./empresas/registro').carregar({ servico: 'mover-pedidos' });
    return String((_reg && _reg.normalizar(x)) || x).toLowerCase();
  } catch (e) { return x; }
}

/* 18/12 (Codex A330) — o nome de ARMAZENAMENTO de uma empresa: o histórico das três (as chaves do COMPAT_BLING:
   girassol, good, amb) quando o nome é delas por id ou apelido; senão o id do contrato; senão o próprio nome. */
function _nomeDeGuarda(nome) {
  const x = String(nome || '').trim().toLowerCase();
  const id = _canon(x);
  for (const hist of Object.keys(COMPAT_BLING)) if (hist === x || (_registro && _canon(hist) === id)) return hist;
  return (_registro && _registro.normalizar(x)) || x;
}
/* as três antigas primeiro, na ordem de sempre (girassol, good, amb); as novas depois, na ordem do contrato */
function _ordemHistorica(ids) {
  const hist = Object.keys(COMPAT_BLING).filter(h => ids.includes(_canon(h)));
  return hist.concat(ids.filter(id => !hist.some(h => _canon(h) === id)));
}

function lista() {
  /* ⚠️ 04/10 — ESTA LISTA IGNORAVA O `SKIP_EMPRESAS` (auditoria do Codex, achado D). Quem a
     consome acredita estar recebendo as empresas ATIVAS: a coleta diária (Magalu cancelados,
     entre outras) chamava a loja desativada e ia ao marketplace em nome dela.

     Desligar uma empresa é a rede de segurança pra plugar um CNPJ novo — se o desligamento não
     vale pra tudo, não existe rollback. Conserto na FONTE pra valer em todo chamador, em vez de
     cada um lembrar de filtrar.

     ⚠️ O SKIP aceita ALIAS (`amb`) ou id canônico (`ambtotal`): normalizo os dois lados, senão
     `SKIP_EMPRESAS=amb` não desligaria a `ambtotal` — foi o achado E da mesma auditoria. */
  /* 18/12/2026 (auditoria do Codex, A330) — duas pontas soltas na mesma lista:
     · SEM `EMPRESAS`, ela era a lista FIXA das três: a empresa nova que o registro fiscal monta (contrato) nunca recebia a
       coleta diária. Agora sai da seleção do REGISTRO (o contrato, menos quem ele desliga neste serviço — A328); sem o
       contrato legível, continua a das três.
     · COM `EMPRESAS=amb,ambtotal`, a mesma conta vinha DUAS vezes (coletada duas vezes; o resultado gravado por nome
       escondia a repetição). Agora cada identidade entra uma vez, na ordem em que apareceu.
     O nome que SAI é o de ARMAZENAMENTO histórico (a AMB é "amb": o token do Magalu dela mora em /data/amb.json) — por
     isso `EMPRESAS=ambtotal` também sai "amb". Empresa nova sai com o id do contrato. */
  const brutoEnv = String(process.env.EMPRESAS || '').trim();
  let base;
  if (brutoEnv) base = brutoEnv.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  else if (_registro) {
    let doContrato = null;
    try { doContrato = _registro.ativas().map(e => e.id); } catch (e) { doContrato = null; }
    base = doContrato ? _ordemHistorica(doContrato) : ['girassol', 'good', 'amb'];
  } else base = ['girassol', 'good', 'amb'];

  const vistos = new Set();
  const ativas = [];
  for (const x of base) {
    const guarda = _nomeDeGuarda(x);
    const ident = _canon(guarda) || guarda;
    if (vistos.has(ident)) continue;
    vistos.add(ident);
    ativas.push(guarda);
  }

  const pular = new Set();
  for (const bruto of String(process.env.SKIP_EMPRESAS || '').split(',')) {
    const x = bruto.trim().toLowerCase();
    if (!x) continue;
    pular.add(x);
    const canon = _canon(x);
    if (canon) pular.add(canon);
  }
  if (!pular.size) return ativas;

  return ativas.filter((id) => !(pular.has(id) || pular.has(_canon(id) || id)));
}

/* 13/09 (auditoria do Codex, P1) — `valida` passa a aceitar ALIAS ou ID CANÔNICO. Antes ela
   comparava só com a lista da env: quem chamasse com 'ambtotal' (o id do contrato) levava
   "empresa inválida", e quem chamasse com 'amb' passava — a mesma loja com dois destinos
   conforme o nome usado. Agora o registro normaliza os dois lados antes de comparar. */
function valida(empresa) {
  const bruto = String(empresa || '').toLowerCase().trim();
  if (!bruto) return false;
  const ativas = lista();
  if (ativas.indexOf(bruto) >= 0) return true;
  if (!_registro) return false;
  const canon = _registro.normalizar(bruto);
  if (!canon) return false;
  return ativas.some(a => _registro.normalizar(a) === canon);
}

/* A lista de ids CANÔNICOS das lojas ativas — é o que código novo deve usar pra nomear
   cache, tabela e métrica. `lista()` continua devolvendo o que sempre devolveu porque há
   estado gravado com esses nomes: o Magalu, por exemplo, guarda o token em
   /data/<empresa>.json usando exatamente a string que recebe. Trocar aquilo aqui não seria
   refatoração, seria perder o token da empresa. */
function listaCanonica() {
  const ativas = lista();
  if (!_registro) return ativas.slice();
  const vistos = new Set();
  const out = [];
  for (const a of ativas) {
    const id = _registro.normalizar(a) || a;
    if (!vistos.has(id)) { vistos.add(id); out.push(id); }
  }
  return out;
}

/** Nome da env do Bling daquela empresa — compat pros nomes antigos, padrão pros novos. */
function envBling(empresa) {
  const e = String(empresa || '').toLowerCase().trim();
  if (_registro) {
    const nome = _registro.nomeEnv(e, 'BLING_CLIENT_ID');
    if (nome) return nome;
  }
  /* ⚠️ Codex #620 (P2): este `COMPAT` estava ANTES da guarda, então ele vencia mesmo com o
     contrato legível. Efeito: uma empresa RETIRADA do contrato — desligada de propósito, ou
     renomeada — continuava recebendo a credencial histórica e seguia operando com a conta real,
     exatamente o oposto do que retirar do contrato deveria significar.
     O `COMPAT` é rede pro contrato ILEGÍVEL; com registro vivo, quem decide é ele. */
  if (!_registro && COMPAT_BLING[e]) return COMPAT_BLING[e];

  /* ⚠️ 04/10 — AQUI SE INVENTAVA A CREDENCIAL. Com o contrato legível, uma empresa que ele NÃO
     conhece caía neste fim e recebia `<QUALQUERCOISA>_BLING_CLIENT_ID` — um nome de env que não
     existe em lugar nenhum. O efeito é pior que um erro: `typo-girasol` virava "empresa válida"
     com credencial inexistente, e a falha só aparecia muito depois, como token ausente, longe da
     causa. `valida()` já recusava esse mesmo nome; `envBling` aceitava.

     Com o contrato LEGÍVEL, nome desconhecido devolve null — quem chama decide o que fazer, e
     `lib/embarcar-empresa.js` já trata `!blingVar` como "falta". O palpite só continua valendo
     quando o contrato está ILEGÍVEL, que é o caso em que `COMPAT_BLING` existe pra não derrubar
     o serviço: aí um palpite é melhor que parar tudo. */
  if (_registro) return null;
  return e ? (e.toUpperCase() + '_BLING_CLIENT_ID') : null;
}

/** Id canônico da empresa (o contrato manda): 'amb' e '/amb' devolvem 'ambtotal'. Útil
    pra quem grava cache/tabela — a auditoria pede id canônico por dentro, alias só na borda. */
function canonico(empresa) {
  return _registro ? _registro.normalizar(empresa) : null;
}

/** Nome do seller no Magalu; empresa nova declara em <EMPRESA>_MAGALU_SELLER. */
function sellerMagalu(empresa) {
  const e = String(empresa || '').toLowerCase().trim();
  const fixos = { girassol: 'magazinegirassol', amb: 'ambtotal', good: 'goodimport-magazine' };
  return process.env[e.toUpperCase() + '_MAGALU_SELLER'] || fixos[e] || e;
}

/* 08/09 (contrato de empresas): COMPAT_BLING exportado SÓ LEITURA — é a lista dos
   aliases que este repo realmente conhece, e o teste espelho a usa pra montar o
   registro potencial sem depender da env de ativação (o CI roda sem EMPRESAS). */
/* 15/11 (auditoria do Codex, P2 nº 7): as LOJAS DO TIKTOK. A env TIKTOK_LOJAS (explícita) passava por cima do
   desligamento — `SKIP_EMPRESAS=girassol` com `TIKTOK_LOJAS=girassol,good,amb` seguia renovando token e coletando pela
   Girassol. Agora a lista explícita é só um FILTRO sobre as ativas: entra quem está nas duas (alias ou id canônico), na
   ordem da env. Sem a env, as ativas. Uma função só, pros três lugares que montavam essa lista à mão. */
function lojasTikTok() {
  const ativas = lista();
  const bruto = String(process.env.TIKTOK_LOJAS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (!bruto.length) return ativas.slice();
  const ehAtiva = (x) => ativas.some((a) => a === x || (canonico(a) && canonico(a) === canonico(x)));
  const vistos = new Set();
  return bruto.filter((x) => ehAtiva(x) && !vistos.has(x) && vistos.add(x));
}

module.exports = { lista, listaCanonica, valida, envBling, sellerMagalu, canonico, lojasTikTok, COMPAT_BLING };
