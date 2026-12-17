'use strict';
/* 13/09 — a FASE DIRETA passou a valer nas duas empresas. O que este teste guarda não é o
   detalhe de cada marketplace (isso é rede), e sim o que o dono cravou como princípio: a
   fase existe, roda com a EMPRESA certa e, quando um canal falha, ela NÃO fica calada —
   porque foi exatamente isso que aconteceu na Shopee em 11/08, com o status em null e a
   investigação cega. Também exige as dependências: fase pela metade é pior que fase nenhuma. */
const assert = require('assert');
const { criarFaseDireta } = require('../lib/checkout/fase-direta');

(async () => {
  assert.throws(() => criarFaseDireta({}), /falta empresa/);
  assert.throws(() => criarFaseDireta({ empresa: 'amb' }), /falta /);

  // a empresa chega na chamada do serviço da Shopee (não pode consultar a loja errada)
  let urlVista = null;
  /* (17/12) só a URL do serviço da SHOPEE — com ADMIN_KEY no ambiente (a prova de mutações) a fase do Magalu também chama */
  const _fetchFake = async (u) => { if (/\/interno\/pedidos-do-dia/.test(String(u))) urlVista = String(u); throw new Error('rede fechada no teste'); };
  const _vsy = {};
  const fase = criarFaseDireta({
    empresa: 'girassol', mlTokenManager: () => ({ garantirTokenML: async () => null }),
    shopeeKey: 'K', shopeeUrlEnv: 'https://servico', adminKey: 'A', porta: 3000, fetch: _fetchFake, log: () => {},
  });
  await fase({ _vsy, atual: {}, isoD: (d) => d.toISOString().slice(0, 10), json: () => {},
               writeJson: () => {}, F: '/tmp/x.json', hoje: new Date(), fim: new Date(), magEmpresa: 'girassol' });

  assert.ok(String(urlVista || '').includes('/girassol/'), 'a fase tem que consultar a loja da PRÓPRIA empresa: ' + urlVista);
  // falha de canal vira diagnóstico, não silêncio
  assert.ok(_vsy.shopee_direto && _vsy.shopee_direto.erro, 'falha da Shopee tem que deixar rastro no status: ' + JSON.stringify(_vsy));

  // Codex P1: quando a loja da Shopee é configurada separado da empresa (caso da AMB, que
  // roda como 'amb' mas a loja no serviço pode ter outro slug), a URL usa a LOJA — não o nome
  // interno da empresa.
  let urlVista2 = null;
  const fase2 = criarFaseDireta({
    empresa: 'amb', mlTokenManager: () => ({ garantirTokenML: async () => null }),
    shopeeKey: 'K', shopeeUrlEnv: 'https://servico', shopeeLoja: 'loja-diferente',
    adminKey: 'A', porta: 3000, fetch: async (u) => { if (/\/interno\/pedidos-do-dia/.test(String(u))) urlVista2 = String(u); throw new Error('rede fechada no teste'); }, log: () => {},
  });
  await fase2({ _vsy: {}, atual: {}, isoD: (d) => d.toISOString().slice(0, 10), json: () => {},
                writeJson: () => {}, F: '/tmp/x.json', hoje: new Date(), fim: new Date(), magEmpresa: 'amb' });
  assert.ok(String(urlVista2 || '').includes('/loja-diferente/'), 'shopeeLoja tem que valer sobre o nome da empresa: ' + urlVista2);

  /* 17/12/2026 (auditoria do Codex A265): venda com total/item que a Shopee não mandou NÃO entra como provisória (antes:
     total 0 e item a 1 unidade × R$ 0); o brinde com valor ZERO explícito entra; e a cobertura aparece no resumo */
  {
    const resposta = { ok: true, listados: 4, devolvidos: 3, parcial: true, truncado: true, faltando: ['SND'], incompletos: 1, pedidos: [
      { order_sn: 'SNA', create_time: 1765900000, order_status: 'READY_TO_SHIP', total: 50, buyer: 'a', itens: [{ sku: 'S1', qtd: 2, valor: 25 }] },
      { order_sn: 'SNB', create_time: 1765900000, order_status: 'READY_TO_SHIP', total: null, buyer: 'b', itens: [{ sku: 'S1', qtd: null, valor: null }], incompleto: ['total', 'item1.qtd', 'item1.valor'] },
      /* sem a marca `incompleto` (serviço antigo): o próprio campo ausente segura */
      { order_sn: 'SNE', create_time: 1765900000, order_status: 'READY_TO_SHIP', total: null, buyer: 'e', itens: [{ sku: 'S1', qtd: 1, valor: 10 }] },
      { order_sn: 'SNF', create_time: 1765900000, order_status: 'READY_TO_SHIP', total: 10, buyer: 'f', itens: [{ sku: 'S1', qtd: null, valor: 10 }] },
      { order_sn: 'SNC', create_time: 1765900000, order_status: 'READY_TO_SHIP', total: 50, buyer: 'c', itens: [{ sku: 'S1', qtd: 1, valor: 50 }, { sku: 'BRINDE', qtd: 1, valor: 0 }] },
    ] };
    const fetch3 = async (u) => {
      if (/pedidos-do-dia/.test(String(u))) return { ok: true, status: 200, json: async () => resposta, text: async () => JSON.stringify(resposta) };
      throw new Error('rede fechada no teste');
    };
    const atual = {}, vsy = {};
    const fase3 = criarFaseDireta({ empresa: 'amb', mlTokenManager: () => ({ garantirTokenML: async () => null }),
      shopeeKey: 'K', shopeeUrlEnv: 'https://servico', adminKey: 'A', porta: 3000, fetch: fetch3, log: () => {} });
    await fase3({ _vsy: vsy, atual, isoD: (d) => d.toISOString().slice(0, 10), json: () => {}, writeJson: () => {}, F: '/tmp/x.json', hoje: new Date(), fim: new Date(), magEmpresa: 'amb' });
    assert.ok(atual['sh:SNA'] && atual['sh:SNA'].total === 50, 'a venda completa entra como provisória');
    assert.ok(!atual['sh:SNB'], 'A265: a venda sem total/itens NÃO entra (seria R$ 0 e 1 unidade inventados): ' + JSON.stringify(atual['sh:SNB']));
    assert.ok(!atual['sh:SNE'] && !atual['sh:SNF'], 'A265: sem a marca, o total ausente e o item sem quantidade também seguram a venda: ' + JSON.stringify([atual['sh:SNE'], atual['sh:SNF']]));
    assert.ok(atual['sh:SNC'] && atual['sh:SNC'].it.length === 2 && atual['sh:SNC'].it[1].vt === 0, 'o brinde com valor zero explícito entra com R$ 0');
    const sd = vsy.shopee_direto || {};
    assert.ok(sd.parcial === true && sd.listados === 4 && sd.devolvidos === 3 && sd.faltando === 1 && sd.truncado === true && sd.pendentes_incompletos === 3 && sd.novos === 2,
      'A265: a cobertura aparece no resumo da coleta: ' + JSON.stringify(sd));
  }

  console.log('OK: fase direta — exige deps, consulta a loja da própria empresa (ou a LOJA configurada) e registra a falha em vez de silenciar');
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
