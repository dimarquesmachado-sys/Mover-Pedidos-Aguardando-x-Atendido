'use strict';
/* lib/drive-imagens-entrada.js — a entrada do 🖼️ Fotos IA pela barra dos sistemas: GET <checkout da empresa>/fotos-ia (28/12/2026).
   O dono: "faz esse painel de Fotos IA, poder aparecer tb no checkout, devolução, WMS, dashboard … lembrando q fotos IA só pra admin … aproveitar o login mesmo sem ter
   q fazer login e senha d novo".
   A tela de Imagens tem o login dela (AMBIMG_USUARIOS / GOODIMG_USUARIOS), guardado no navegador, e o do checkout é um cookie que só vai pro caminho dele: por isso a
   entrada mora no caminho do checkout. De outro sistema (Devoluções, Expedição, outra empresa) a pessoa chega aqui pelo passe do login único, sem nada novo lá.
   PERMISSÃO, a mesma do login único (lib/http/passe-admin): só ADMIN do checkout com a sessão aberta, e quem decide é a lista do DESTINO (lib/drive-imagens-acesso: o admin
   da empresa é admin nela também — 28/12). Qualquer outro caso cai na tela com o login de sempre. */
const crypto = require('crypto');
const { SISTEMAS, nomeNaLista } = require('./http/passe-admin');
const { adminDaqui } = require('./checkout/passe-rotas');
const Sessao = require('./checkout/sessao-operador');
const { configCheckout } = require('./checkout/config-empresa');

/** @param {{ auth?: (pasta: string) => any, log?: any }} [o] */
function criar(o = {}) {
  const auth = o.auth || ((pasta) => require('../' + pasta + '/auth')), log = o.log || console;
  const EMPRESAS = SISTEMAS.filter((s) => /^mover-/.test(s.id)).map((s) => ({ s, c: configCheckout(s.id.slice(6)) })).filter((e) => e.c.fotosIa);
  return async function tratar(req, res, urlObj) {
    const e = EMPRESAS.find((x) => urlObj.pathname === x.s.prefixo + '/fotos-ia');
    if (!e) return false;
    if (req.method !== 'GET') { res.writeHead(405, { Allow: 'GET' }); res.end(); return true; }
    const { pasta, sessao } = e.c.fotosIa, tela = '/' + pasta + (urlObj.searchParams.get('ir') === 'imagens' ? '/' : '/fotos'), a = auth(pasta);   /* ?ir=imagens: o 📁 Imagens da barra */
    const admin = adminDaqui(e.c.tag, Sessao.validarSessao((req.headers && req.headers.cookie) || '', undefined, e.c.tag));
    const nome = admin && nomeNaLista(a.listarUsuarios().filter((u) => u.perfil === 'admin').map((u) => u.usuario), admin);
    if (!nome) {
      if (admin) log.warn('[FOTOS-IA] ' + e.s.id + ': ' + admin + ' é admin no checkout, mas não na lista das imagens: abre no login');
      res.writeHead(302, { Location: tela, 'Cache-Control': 'no-store' }); res.end(); return true;
    }
    const nonce = crypto.randomBytes(16).toString('base64'), js = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
    log.log('[FOTOS-IA] ' + nome + ' entrou em ' + pasta + ' pelo login do checkout');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'none'; script-src 'nonce-" + nonce + "'; frame-ancestors 'none'; base-uri 'none'" });
    res.end('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Abrindo…</title></head><body>'
      + '<script nonce="' + nonce + '">try{localStorage.setItem(' + js(sessao) + ',' + js(a.criarSessao(nome)) + ')}catch(e){/* sem guardar: a tela pede o login */}location.replace(' + js(tela) + ')</script></body></html>');
    return true;
  };
}

module.exports = { criar };
