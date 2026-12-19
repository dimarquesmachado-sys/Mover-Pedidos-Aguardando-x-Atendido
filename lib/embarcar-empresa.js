'use strict';

/**
 * lib/embarcar-empresa.js — LIGAR UMA EMPRESA COM UM COMANDO (30/08).
 *
 * O pedido do dono, com as palavras dele: "quando for ligar/plugar empresa nova, já ficasse
 * tudo resolvido — não quero ficar tendo que ir atrás de criar supabase, baixar histórico do
 * ML, depois TikTok, depois cancelada do Magalu, caçando code, id e token".
 *
 * O que descobri conferindo antes de escrever, e que torna isso viável:
 *   • o SUPABASE JÁ É MULTI-EMPRESA — lib/supabase.js recebe a empresa e lê
 *     SUPABASE_URL_VENDAS_<EMPRESA> / SUPABASE_KEY_VENDAS_<EMPRESA>. Não há nada a criar,
 *     só a env a preencher (e o diagnóstico abaixo diz exatamente qual falta).
 *   • as coletas de TikTok, Magalu e Shopee já recebem a loja como parâmetro.
 * Ou seja: o trabalho não era construir, era ORQUESTRAR — e ninguém tinha juntado as peças.
 *
 * Esta peça não inventa coleta nova: chama as que existem, na ordem, e diz o que faltou.
 * O diagnóstico roda ANTES e sozinho (?so_conferir=1), pra não descobrir no meio que falta
 * um token e deixar a empresa meio embarcada.
 */

/* 18/12/2026 (auditoria do Codex, A333) — O EMBARQUE SEGUE O CONTRATO DA EMPRESA. Duas exigências paravam o embarque de uma
   empresa nova antes das coletas, sem ela precisar daquilo:
     · o TikTok era cobrado sempre — inclusive quando o contrato diz que não se aplica (o gerador de empresa nova escreve
       `conta_marketplace.tiktok: "nao_se_aplica"`). Agora ele vale quando o contrato dá a capacidade `tiktok` OU quando a
       env TIKTOK_LOJAS cita a empresa de propósito; fora disso, "não se aplica" — e os passos do TikTok são pulados;
     · o Bling exigia a PASTA da empresa (`<empresa>/tokenManager`): a empresa montada pelo contrato (lib/fiscal/montar-empresa)
       tem o gerenciador de token dela lá, sem pasta. Agora vale a pasta OU a capacidade `fiscal` do contrato (a montagem).
   O Magalu segue a capacidade `magalu`. Integração que SE APLICA e falta continua barrando o embarque, como sempre. */
function _registro() {
  try { return require('./empresas/registro').carregar({ servico: 'mover-pedidos' }); } catch (e) { return null; }
}
/** a integração vale pra esta empresa? (capacidade do contrato; o TikTok também pela env explícita) */
function aplica(empresa, integracao) {
  const reg = _registro();
  const emp = String(empresa || '').toLowerCase();
  if (!reg) return true;   /* contrato ilegível: o comportamento de sempre (tudo cobrado) */
  const cap = reg.temCapacidade(emp, integracao);
  if (integracao === 'tiktok') {
    if (cap === true) return true;
    const id = reg.normalizar(emp);
    const naEnv = String(process.env.TIKTOK_LOJAS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
      .some(x => x === emp || (id && reg.normalizar(x) === id));
    return naEnv;
  }
  return cap !== false;
}

function conferir(empresa) {
  const E = String(empresa || '').toUpperCase();
  const emp = String(empresa || '').toLowerCase();
  const tem = (v) => !!process.env[v];
  const itens = [];

  /* Supabase do histórico — a base de tudo; sem isso não há dashboard */
  itens.push({ nome: 'Supabase do histórico', ok: tem('SUPABASE_URL_VENDAS_' + E) && tem('SUPABASE_KEY_VENDAS_' + E),
    falta: 'SUPABASE_URL_VENDAS_' + E + ' e SUPABASE_KEY_VENDAS_' + E,
    como: 'a TABELA já é multi-empresa (coluna empresa) — basta apontar as envs pro mesmo projeto das outras' });

  /* Bling da empresa — de onde saem os pedidos */
  const blingVar = require('./empresas').envBling(emp);   /* 30/08: nome derivado, com compat pros históricos */
  /* Codex #307: derivar a env NÃO cria a integração. As três empresas atuais têm módulo
     próprio (girassol/, good/, ambtotal/) com tokenManager; empresa nova teria a env e
     nenhum código consumindo. Dizer 'ok' aqui seria prometer o que não existe. */
  const temPasta = (() => { try { require('../' + (emp === 'amb' ? 'ambtotal' : emp) + '/tokenManager'); return true; } catch (x) { return false; } })();
  /* Codex A333: a empresa montada pelo contrato tem o gerenciador de token do Bling na montagem fiscal, sem pasta */
  const temModulo = temPasta || (() => { const reg = _registro(); return !!(reg && reg.temCapacidade(emp, 'fiscal') === true); })();
  itens.push({ nome: 'Bling', ok: !!blingVar && tem(blingVar) && temModulo,
    falta: !temModulo ? 'módulo do Bling da empresa (pasta ' + emp + '/ com tokenManager, ou a capacidade "fiscal" no contrato) — a env sozinha não basta' : blingVar,
    como: temModulo ? 'autorizar uma vez em /<empresa>/bling/callback'
        : 'empresa nova precisa do módulo de Bling portado; sem ele, o embarque cobre só os marketplaces' });

  /* Marketplaces — cada um com o seu sinal de "está ligado" */
  /* Codex #307: eu deixei o fallback ANTIGO aqui — empresa nova em EMPRESAS apareceria como
     'falta TikTok' mesmo com o módulo já reconhecendo ela. */
  const naoSeAplica = [];
  if (aplica(emp, 'tiktok')) {
    const lojasTk = require('./empresas').lojasTikTok();   /* 15/11 (Codex P2-7): a mesma lista do módulo do TikTok */
    itens.push({ nome: 'TikTok', ok: lojasTk.indexOf(emp) >= 0,
      falta: 'nome da empresa em TIKTOK_LOJAS', como: 'acrescentar na env e autorizar em /tiktok/conectar?loja=' + emp });
  } else naoSeAplica.push('TikTok');
  if (aplica(emp, 'magalu')) {
    itens.push({ nome: 'Magalu', ok: require('./empresas').valida(emp),
      falta: 'empresa em EMPRESAS_VALIDAS do magalu-oauth', como: 'autorizar em /magalu/conectar?empresa=' + emp });
  } else naoSeAplica.push('Magalu');

  const faltando = itens.filter(i => !i.ok);
  return { empresa: emp, pronto: faltando.length === 0, itens, faltando: faltando.map(i => i.nome), nao_se_aplica: naoSeAplica };
}

/**
 * Roda as coletas de histórico da empresa, em sequência, tolerando falha de cada uma.
 * `passos` recebe as funções já existentes — nada aqui reimplementa coleta.
 */
async function embarcar(empresa, passos, opcoes) {
  const o = opcoes || {};
  const dias = Math.min(365, Math.max(1, Number(o.dias) || 180));
  const conf = conferir(empresa);
  /* não começa pela metade: se falta credencial, o embarque para aqui e diz o que falta */
  if (!conf.pronto && !o.forcar) {
    return { ok: false, empresa: conf.empresa, parou_antes: true, conferencia: conf,
      erro: 'faltam credenciais: ' + conf.faltando.join(', ') + ' — resolva e rode de novo (ou &forcar=1 pra tentar o que dá)' };
  }
  const feitos = [];
  for (const p of (passos || [])) {
    /* Codex A333: o passo de uma integração que não se aplica a esta empresa é pulado (não é falha) */
    if (p.integracao && !aplica(empresa, p.integracao)) {
      feitos.push({ passo: p.nome, ok: true, pulado: true, segundos: 0, resumo: 'não se aplica a esta empresa (contrato)' });
      continue;
    }
    const t0 = Date.now();
    try {
      const r = await p.rodar(empresa, dias);
      feitos.push({ passo: p.nome, ok: !(r && r.ok === false), segundos: Math.round((Date.now() - t0) / 1000), resumo: r && r.erro ? r.erro : (r && r.resumo) || 'ok' });
    } catch (e) {
      /* uma coleta falhar não pode abortar o embarque inteiro — as outras seguem */
      feitos.push({ passo: p.nome, ok: false, segundos: Math.round((Date.now() - t0) / 1000), resumo: String(e.message || e).slice(0, 140) });
    }
    await new Promise(s => setTimeout(s, 500));
  }
  const falharam = feitos.filter(f => !f.ok);
  return { ok: falharam.length === 0, empresa: conf.empresa, dias, conferencia: conf, passos: feitos,
    falharam: falharam.map(f => f.passo),
    leia: falharam.length ? 'o que falhou pode ser rodado de novo isoladamente — o embarque é idempotente' : 'empresa embarcada: histórico coletado e coletas diárias já cobrem ela' };
}

module.exports = { conferir, embarcar, aplica };
