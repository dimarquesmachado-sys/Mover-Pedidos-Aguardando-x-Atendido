'use strict';
/* 29/11 — a fábrica liga o "OK" da Shopee na rota dos cancelados com as variáveis do serviço da Shopee DA EMPRESA (as mesmas
   que a margem dos pedidos já usa: <prefixo>SHOPEE_SYNC_URL/KEY/LOJA, com o fallback sem prefixo e a loja = empresa). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const fab = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/fabrica-rotas-painel.js'), 'utf8');
assert.ok(fab.includes("        anotarShopee: (sn, texto) => require('./shopee-nota-pedido').anotar({ url: _env('SHOPEE_SYNC_URL') || process.env.SHOPEE_SYNC_URL || 'https://girassol-shopee-sync-organizar-envio.onrender.com',\n          chave: _env('SHOPEE_SYNC_KEY') || process.env.SHOPEE_SYNC_KEY || '', loja: _env('SHOPEE_SYNC_LOJA') || EMPRESA, sn, texto }),"), 'a fábrica não liga a Shopee como registrado');
/* o mesmo serviço e a mesma chave que a margem dos pedidos (o que já funciona em produção) */
assert.ok(fab.includes("const SHU = _env('SHOPEE_SYNC_URL') || process.env.SHOPEE_SYNC_URL || 'https://girassol-shopee-sync-organizar-envio.onrender.com';") && fab.includes("const SHK = _env('SHOPEE_SYNC_KEY') || process.env.SHOPEE_SYNC_KEY || '';"));
assert.ok(fab.includes("SHU + '/' + (_env('SHOPEE_SYNC_LOJA') || EMPRESA) + '/interno/margem-pedidos"));
console.log('ok — a fábrica liga o "OK" da Shopee com o mesmo serviço, chave e loja que a margem dos pedidos já usa');
