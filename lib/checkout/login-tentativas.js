'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/login-tentativas.js — O LIMITE DE SENHAS ERRADAS NO LOGIN (04/12/2026)

   O dono: "O login, ta 100% seguro anti ataque haver?". Não tinha limite: os NOMES dos operadores são públicos (a tela de
   entrar precisa deles — GET <prefixo>/operadores) e dava pra ficar chutando senha num nome sem parar; senha curta (4
   números) cai em minutos. Agora, por empresa:
   - do MESMO APARELHO (o IP de quem pede) no mesmo nome: 5 senhas erradas em 15 min → 15 min sem tentar ali. Quem está
     em outro lugar (o galpão, outra rede) continua entrando — o bloqueio é do aparelho que errou, não da pessoa;
   - no mesmo NOME, de qualquer lugar: 20 senhas erradas em 15 min → 15 min sem tentar esse nome (o de cima não segura
     quem troca de rede a cada tentativa; 20 é muito mais do que um estoquista erra de verdade);
   - acertou: zera os dois.
   Só conta nome que EXISTE na lista de operadores (quem chama decide): nome inventado não ocupa memória nem empurra pra
   fora o registro de quem está sendo atacado.
   O IP: o que o Cloudflare na frente do Render põe (CF-Connecting-IP / True-Client-IP — quem pede não forja); sem eles,
   o 1º do X-Forwarded-For; sem nada, o do socket. Fica na memória do processo (reiniciar zera — o pior caso é o robô
   ganhar mais 5 tentativas). Nada de senha guardada aqui: só contagens por chave.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const JANELA_MS = 15 * 60 * 1000;
const BLOQUEIO_MS = 15 * 60 * 1000;
const POR_APARELHO = 5;
const POR_NOME = 20;
const MAX_CHAVES = 5000;   /* aparelhos × nomes: passou disso, saem os registros mais velhos SEM bloqueio ativo */

function ipDe(req) {
  const h = (req && req.headers) || {};
  const um = (v) => String(Array.isArray(v) ? v[0] : v || '').split(',')[0].trim();
  return um(h['cf-connecting-ip']) || um(h['true-client-ip']) || um(h['x-forwarded-for']) || String((req && req.socket && req.socket.remoteAddress) || '').trim() || '?';
}

/* o = { agora?, janelaMs?, bloqueioMs?, porAparelho?, porNome? } */
function criar(o) {
  o = o || {};
  const agora = typeof o.agora === 'function' ? o.agora : () => Date.now();
  const janela = Number(o.janelaMs) || JANELA_MS, bloqueio = Number(o.bloqueioMs) || BLOQUEIO_MS;
  const limAparelho = Number(o.porAparelho) || POR_APARELHO, limNome = Number(o.porNome) || POR_NOME;
  /* 26/12: quem entrou e quem errou a senha, por dia (lib/acessos-registro) — só de quem está na lista; o relógio de mentira dos testes não grava */
  const registrar = typeof o.registrar === 'function' ? o.registrar : typeof o.agora === 'function' ? () => {} : (e, n, q) => require('../acessos-registro').anotar(e, n, q);
  const reg = new Map();   /* chave → { erros: [instantes], ate: instante do fim do bloqueio | 0 } */

  const nomeDe = (nome) => String(nome == null ? '' : nome).trim().toLowerCase();
  const chaves = (empresa, ip, nome) => ['a|' + empresa + '|' + ip + '|' + nomeDe(nome), 'n|' + empresa + '|' + nomeDe(nome)];
  function limpo(k, t) {
    const r = reg.get(k);
    if (!r) return null;
    r.erros = r.erros.filter((x) => t - x < janela);
    if (r.ate && r.ate <= t) r.ate = 0;
    if (!r.erros.length && !r.ate) { reg.delete(k); return null; }
    return r;
  }

  /* antes de conferir a senha → { ok: true } | { ok: false, espera_s } */
  function pode(empresa, ip, nome) {
    const t = agora();
    let ate = 0;
    for (const k of chaves(empresa, ip, nome)) { const r = limpo(k, t); if (r && r.ate > ate) ate = r.ate; }
    return ate ? { ok: false, espera_s: Math.max(1, Math.ceil((ate - t) / 1000)) } : { ok: true };
  }
  /* senha errada num nome que EXISTE: conta nos dois; chegou no limite, bloqueia */
  function errou(empresa, ip, nome) {
    registrar(empresa, nome, 'errou');
    const t = agora();
    const [ka, kn] = chaves(empresa, ip, nome);
    for (const [k, lim] of [[ka, limAparelho], [kn, limNome]]) {
      const r = limpo(k, t) || { erros: [], ate: 0 };
      r.erros.push(t);
      if (r.erros.length >= lim) { r.ate = t + bloqueio; r.erros = []; }
      reg.delete(k); reg.set(k, r);   /* (a mais nova vai pro fim: as que saem primeiro são as mais velhas) */
    }
    if (reg.size > MAX_CHAVES) {
      /* sai primeiro o que não está bloqueado (o bloqueio de quem ataca não some por excesso de registros) */
      for (const [k, r] of reg) { if (reg.size <= MAX_CHAVES) break; if (!r.ate) reg.delete(k); }
      while (reg.size > MAX_CHAVES) reg.delete(reg.keys().next().value);
    }
  }
  /* acertou: zera o aparelho e o nome */
  function acertou(empresa, ip, nome) { registrar(empresa, nome, 'entrou'); for (const k of chaves(empresa, ip, nome)) reg.delete(k); }

  return { pode, errou, acertou, _tamanho: () => reg.size };
}

/* "espere 15 min" / "espere 40 s" */
function textoEspera(s) {
  return s >= 60 ? 'espere ' + Math.ceil(s / 60) + ' min' : 'espere ' + s + ' s';
}

module.exports = { criar, ipDe, textoEspera, JANELA_MS, BLOQUEIO_MS, POR_APARELHO, POR_NOME };
