'use strict';
/* 27/12/2026 — A LEITURA DO CONECTOR NAS TELAS DO GALPÃO. O dono: "Tem q dar um jeito pra vc entrar com o conector e ver tudo leitura 100%".
   As telas do galpão só conhecem o login de uma pessoa (o cookie), e a consulta `ler_tela` (lib/conector-leitura-telas) chega com a chave de admin no cabeçalho.
   Em vez de mexer na guarda de cada peça, o pedido que passa por TODAS as condições abaixo entra com uma sessão que só existe na memória deste processo:
     · é GET;
     · o caminho é um da lista fechada das telas do galpão que o conector lê (nada que grave: a lista mora no conector);
     · a chave de admin veio no CABEÇALHO e confere (no endereço não vale: endereço fica no histórico do navegador).
   A sessão é um valor sorteado a cada subida do serviço. Ela nunca sai na resposta, não vale no login, e nenhuma rota de gravação a recebe: só `marcar` a coloca, e
   só no pedido que passou por tudo.
     criar({ prefixo, validarSessao, souAdmin }) → { validarSessao, souAdmin, marcar(req, urlObj, method) } */
const crypto = require('crypto');
const NOME = 'Claude (só leitura)', COOKIE = 'leitura_do_conector=' + crypto.randomBytes(32).toString('hex');
const igual = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y); };
const doGalpao = () => Object.values(require('../conector-leitura-telas').TELAS).filter((t) => t.galpao === true).map((t) => t.rota);

function criar({ prefixo, validarSessao, souAdmin }) {
  if (!prefixo || !validarSessao || !souAdmin) throw new Error('leitura-por-dentro: falta o contexto');
  const caminhos = new Set(doGalpao().map((r) => prefixo + '/' + r));
  return {
    /* a pessoa que tiver o mesmo nome não vira o leitor: quem decide é o valor sorteado, e o login com este nome não vale aqui */
    validarSessao: (cookie, ...resto) => { if (cookie === COOKIE) return { nome: NOME }; const s = validarSessao(cookie, ...resto); return s && String(s.nome || s) === NOME ? null : s; },
    souAdmin: (nome) => nome === NOME || souAdmin(nome) === true,
    marcar(req, urlObj, method) {
      if (method !== 'GET' || !urlObj || !caminhos.has(urlObj.pathname) || !req || !req.headers || !igual(req.headers['x-admin-key'], process.env.ADMIN_KEY)) return false;
      req.headers.cookie = COOKIE; return true;
    },
  };
}
module.exports = { criar, NOME };
