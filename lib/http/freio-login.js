'use strict';
/* 26/12/2026 — O LIMITE DE SENHAS ERRADAS NOS OUTROS LOGINS DO SERVIÇO. O dono, depois da revisão do login do checkout: "quem me garante q o
   mesmo erro de acesso não ta no dashboard, no checkout, no devolucoes etc?! Tem q corrigir isso urgente". O checkout já tinha limite
   (lib/checkout/login-tentativas, 04/12); o estoque pelo celular, o Frágil, as lixas, as respostas rápidas, as imagens do Drive e o ponto
   não: dava pra chutar senha sem parar. Aqui é a MESMA regra, com a mesma conta (5 erradas do mesmo aparelho no mesmo nome, ou 20 de
   qualquer lugar, em 15 min → 15 min sem tentar), e a senha nem é conferida enquanto isso.
   Só conta nome que EXISTE: nome inventado não ocupa memória nem empurra pra fora o registro de quem está sendo atacado.
     criar(sistema, { porAparelho?, porNome?, agora? }) →
       entrar(req, auth, usuario, senha) → o que auth.autenticar respondeu + { status: 200 | 401 | 429 }   (os logins com lib auth própria)
       espera(req, nome) → null | o texto do erro;  errou(req, nome);  acertou(req, nome)                 (quem confere a senha por conta própria) */
const LT = require('../checkout/login-tentativas');

function criar(sistema, o) {
  const t = LT.criar(o), id = (nome) => String(nome == null ? '' : nome).trim().toLowerCase();
  function espera(req, nome) {
    const v = t.pode(sistema, LT.ipDe(req), id(nome));
    return v.ok ? null : 'muitas senhas erradas seguidas — ' + LT.textoEspera(v.espera_s) + ' e tente de novo';
  }
  const errou = (req, nome) => {
    t.errou(sistema, LT.ipDe(req), id(nome));
    if (espera(req, nome)) console.warn('[LOGIN] ' + sistema + ': bloqueado por muitas senhas erradas (' + LT.ipDe(req) + ')');
  };
  const acertou = (req, nome) => t.acertou(sistema, LT.ipDe(req), id(nome));
  function entrar(req, auth, usuario, senha) {
    const erro = espera(req, usuario);
    if (erro) return { ok: false, bloqueado: true, status: 429, erro };
    const r = auth.autenticar(usuario, senha);
    if (r && r.ok) { acertou(req, usuario); return Object.assign({}, r, { status: 200 }); }
    if (auth.listarUsuarios().some((u) => id(u.usuario) === id(usuario))) errou(req, usuario);
    return Object.assign({}, r, { ok: false, status: 401 });
  }
  return { entrar, espera, errou, acertou };
}

module.exports = { criar };
