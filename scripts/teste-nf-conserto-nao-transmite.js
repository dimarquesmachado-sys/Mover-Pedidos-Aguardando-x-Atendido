'use strict';
/* 25/12/2026 — auditoria do Codex A060: o Corrigir-NFs varre toda nota pendente e transmitia até o rascunho de TESTE do conserto,
   que a tela se recusa a emitir, e a substituta antes da conferência. Com as peças de produção: registro, fluxo e as três fachadas. */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const PASTAS = fs.mkdtempSync(path.join(os.tmpdir(), 'nfc-nt-'));
for (const [t, e] of [['GIRABKP', 'girassol'], ['AMBBKP', 'ambtotal'], ['GOODBKP', 'good']]) process.env[t + '_CACHE_DIR'] = path.join(PASTAS, e);
const Reg = require('../lib/fiscal/nf-conserto-registro');
const { criarFluxoNF } = require('../lib/fiscal/nf-fluxos');
const diz = console.log; console.log = console.warn = console.error = () => {};
let n = 0; const pasta = () => { const d = path.join(PASTAS, 'd' + (++n)); fs.mkdirSync(d, { recursive: true }); return d; };
const VENDA = '2000016131728867';
const velha = () => new Date(Date.now() - 6 * 60000).toISOString();

/* um Corrigir-NFs subindo (= servidor reiniciado) com estas pendentes */
function subir(dir, notas) {
  const feito = [];
  const f = criarFluxoNF({ envCooldown: 'T_CD_A060', dirConserto: dir, nfTokenManager: { garantirTokenNF: async () => 't', renovarTokenNF: async () => 't' },
    nfBlingApi: { sleepNF: async () => {}, getNFsParaCorrigir: async () => notas.map((x) => ({ id: x.id, dataEmissao: velha() })), getNFDetalhe: async (t, id) => { const x = notas.find((y) => String(y.id) === String(id)); return x && JSON.parse(JSON.stringify(x)); },
      salvarNF: async (t, id) => { feito.push('salvar ' + id); }, enviarNF: async (t, id) => { feito.push('enviar ' + id); }, getContato: async () => null, atualizarIEContato: async () => {}, getCidadePorCEP: async () => null, getIEPorCNPJ: async () => null } });
  return { f, feito };
}
const nota = (id, extra) => Object.assign({ id, numero: '13' + id, situacao: 1, serie: 2, numeroPedidoLoja: VENDA, contato: { endereco: { endereco: 'Rua Tal' } } }, extra);

(async () => {
  const casos = async (dir, x, seguraRe, qual) => {
    for (const sit of [1, 4]) {
      const s = subir(dir, [nota(x.id, Object.assign({}, x, { situacao: sit })), nota(999, { numeroPedidoLoja: '2000099' })]);
      await s.f.corrigirNFsPendentes();
      const est = s.f.getEstadoRetrySEFAZ();
      const m = await s.f.retryNFManual(x.id);
      if (seguraRe) {
        assert.deepStrictEqual(s.feito, ['enviar 999'], qual + ' (situação ' + sit + '): não transmite nem mexe; a nota comum segue');
        assert.ok(est.conserto_seguradas.length === 1 && seguraRe.test(est.conserto_seguradas[0].motivo) && est.ultima_rodada.bloqueadasConserto === 1, qual + ': aparece no estado com o motivo');
        assert.ok(m.ok === false && seguraRe.test(m.erro), qual + ': o reenvio à mão também não');
      } else assert.deepStrictEqual([s.feito, est.conserto_seguradas], [['enviar ' + x.id, 'enviar 999', 'enviar ' + x.id], []], qual + ': segue a regra normal');
    }
  };
  const criada = (dados) => { const d = pasta(); Reg.abrir(d, '777', Object.assign({ pedido_ml: VENDA }, dados)); Reg.fechar(d, '777', { id: 888, numero: '130800' }); return d; };

  await casos(criada({ teste: true }), { id: 888 }, /TESTE/, 'nota de teste');
  { const d = criada({ teste: true }); Reg.anotar(d, '777', { sefaz_pedida_em: new Date().toISOString() }); await casos(d, { id: 888 }, /TESTE/, 'nota de teste, mesmo anotada'); }
  await casos(criada({ teste: false }), { id: 888 }, /ainda não foi conferida/, 'substituta sem conferência');
  { const d = criada({ teste: false }); Reg.anotar(d, '777', { sefaz_pedida_em: new Date().toISOString() }); await casos(d, { id: 888 }, null, 'substituta já conferida e pedida'); }
  { const d = pasta(); Reg.abrir(d, '777', { pedido_ml: VENDA }); await casos(d, { id: 888 }, /ficou em dúvida/, 'criação sem fim (o servidor caiu)');
    Reg.duvida(d, '777', 'x'); await casos(d, { id: 888 }, /ficou em dúvida/, 'criação em dúvida');
    await casos(d, { id: 555, numeroPedidoLoja: '2000055' }, null, 'dúvida de uma venda não segura a nota de outra'); }
  await casos(criada({ teste: true }), { id: 555 }, null, 'outra nota da mesma venda, com a de teste já conhecida');
  await casos(pasta(), { id: 888 }, null, 'sem registro nenhum');
  { const d = pasta(); fs.writeFileSync(Reg.arquivo(d), '{ quebrado'); assert.ok(/não consegui ler o registro/.test(Reg.motivoPraSegurar(d, { id: 1 }))); }
  /* saiu do Bling: sai do estado */
  { const d = criada({ teste: true }), lista = [nota(888)], s = subir(d, lista); await s.f.corrigirNFsPendentes(); assert.strictEqual(s.f.getEstadoRetrySEFAZ().conserto_seguradas.length, 1);
    lista.length = 0; await s.f.corrigirNFsPendentes(); assert.strictEqual(s.f.getEstadoRetrySEFAZ().conserto_seguradas.length, 0); }
  /* as três (e a empresa do contrato) perguntam no registro que a TELA dela grava: o mesmo cache do checkout */
  for (const [pasta_, emp] of [['girassol', 'girassol'], ['ambtotal', 'amb'], ['good', 'good']]) {
    const src = fs.readFileSync(path.join(__dirname, '..', pasta_, 'nfFluxos.js'), 'utf8'), idx = fs.readFileSync(path.join(__dirname, '..', pasta_, 'index.js'), 'utf8');
    const a = (/dirConserto: ([^\n]+?),\s+\/\*/.exec(src) || [])[1], b = (/dirTravadas: ([^\n]+),\n/.exec(idx) || [])[1];
    assert.ok(a && a === b, emp + ': o Corrigir-NFs não lê o registro na pasta do checkout dela (' + a + ' × ' + b + ')');
  }
  assert.ok(/criarFluxoNF\(\{[^}]*dirConserto: dirTravadas/.test(fs.readFileSync(path.join(__dirname, '..', 'lib', 'fiscal', 'montar-empresa.js'), 'utf8')), 'a empresa do contrato não recebe a pasta');
  fs.rmSync(PASTAS, { recursive: true, force: true });
  diz('ok — o robô das notas não transmite a nota de teste do conserto, nem a substituta sem conferência, nem com a criação em dúvida (cron e reenvio à mão, depois de reiniciar, nas três)');
})().catch((e) => { process.stderr.write('FALHOU: ' + (e && e.stack) + '\n'); process.exit(1); });
