'use strict';
/* 29/12/2026 — A HORA E O DIA DAS TELAS SÃO OS DE SÃO PAULO, EM QUALQUER APARELHO. O dono abre as telas de fora do Brasil (na China eram 11 h a mais):
   o ponto pedido às 08:00 saía 19:00 na aprovação, o "hoje" do lançamento do DRE era o dia de lá, e a madrugada do ciclo do Bling era a da China.
     A) regra fixa no código: nenhuma tela nem rota escreve data ou hora sem dizer o fuso, nem pega o dia do relógio do aparelho;
     B) as funções DE PRODUÇÃO (tiradas do arquivo por dois marcadores) rodam em processos com o aparelho em três fusos: todos mostram o mesmo;
     C) no ponto do funcionário, "mês anterior" no dia 31 vai pro mês anterior (caía em 31/11 = 1/12 e não saía do lugar).
   A Toolbox (toolbox-extensao/) fica de fora: é mexida na conversa dela. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const RAIZ = path.join(__dirname, '..');
const ler = (a) => fs.readFileSync(path.join(RAIZ, a), 'utf8');

/* ── A) a regra ── */
{
  const FORA = new Set(['node_modules', 'scripts', 'test', 'docs', 'toolbox-extensao']), arquivos = [];
  (function andar(d) { for (const f of fs.readdirSync(path.join(RAIZ, d))) { if (f.startsWith('.') || FORA.has(f)) continue; const p = path.join(d, f), s = fs.lstatSync(path.join(RAIZ, p)); if (s.isDirectory()) andar(p); else if (/\.(js|html)$/.test(f)) arquivos.push(p); } })('.');
  let vistas = 0; const ruins = [];
  for (const a of arquivos) {
    const s = ler(a), onde = (i) => a + ':' + s.slice(0, i).split('\n').length;
    for (const m of s.matchAll(/\.toLocale(Date|Time)?String\(((?:[^()]|\([^()]*\))*)\)/g)) {
      const antes = s.slice(Math.max(0, m.index - 40), m.index);
      const data = m[1] || /day|month|hour|dateStyle|timeStyle/.test(m[2]) || /Date\([^()]*\)$/.test(antes);
      if (!data) continue;   /* número */
      vistas++; if (!/timeZone|FUSO/.test(m[2])) ruins.push(onde(m.index) + '  ' + (antes + m[0]).slice(-110));
    }
    if (/\.html$/.test(a)) for (const m of s.matchAll(/new Date\(\)\.(getHours|getDate|getDay|getMonth|getFullYear|toTimeString)\(/g)) { vistas++; ruins.push(onde(m.index) + '  ' + m[0]); }
  }
  assert.ok(vistas >= 80, 'a regra enxerga as datas escritas (' + vistas + ')');
  assert.deepStrictEqual(ruins, [], 'data ou hora sem o fuso de São Paulo:\n  ' + ruins.join('\n  '));
}

/* ── B) e C) as funções de produção, com o aparelho em três fusos e o relógio em 31/12/2026 às 22h30 de Brasília (01/01/2027 em UTC) ── */
const entre = (s, ini, fim) => { const i = s.indexOf(ini), j = s.indexOf(fim, i + ini.length); assert.ok(i >= 0 && j > i, 'marcadores: ' + ini + ' … ' + fim); return s.slice(i, j); };
const ponto = ler('public/ponto/index.html'), adm = ler('public/ponto/admin.html'), galpao = ler('lib/checkout/painel/painel-galpao.html'), lanc = ler('lib/checkout/painel/dre-lancamentos.html'), conf = ler('lib/checkout/painel/dre-configuracao.html');
const PARTES = {
  ponto: entre(ponto, 'const hojeSP =', '\nconst $ =') + ';' + entre(ponto, 'const dias = [', 'const diasC') + ';' + entre(ponto, 'const meses = [', '\n') + ';' + entre(ponto, 'function relogioTick(){', 'setInterval(') + entre(ponto, 'function mudarMes(', '\n') + ';' + entre(ponto, 'function renderSol(sols){', '\nfunction ') + entre(ponto, 'function abrirEsq(){', '\n}') + '}',
  adm: entre(adm, 'const hojeSP =', '\nfunction abrir') + ';' + entre(adm, 'function periodoMes(', '\nasync function carregarBatidas('),
  hora: entre(galpao, 'function blocoHora(p){', '\nfunction linkBlingPedido'),
  dorme: entre(galpao, 'const _h = Number(', '\n'),
  lanc: entre(lanc, 'const hoje = () =>', '\n'), conf: entre(conf, 'const HOJE = ', '\n'),
};
const FILHO = `
const P = ${JSON.stringify(PARTES)}, AGORA = Date.parse('2027-01-01T01:30:00Z'), Certo = Date;
Date = class extends Certo { constructor(...a) { if (a.length) super(...a); else super(AGORA); } static now() { return AGORA; } };
const els = {}, $ = (id) => els[id] = els[id] || { value: '', textContent: '', innerHTML: '', classList: { add() {}, remove() {} } };
const p = new Function('$', 'carregarHistorico', 'LABELS', P.ponto + ';return { relogioTick, mudarMes, renderSol, abrirEsq, ref: () => histRef.getFullYear() + "-" + (histRef.getMonth() + 1) };')($, () => {}, { entrada: 'Entrada' });
const r = {}; p.relogioTick(); r.relogio = $('relogio').textContent; r.dia = $('dataHoje').textContent; r.mes = p.ref(); p.mudarMes(-1); r.anterior = p.ref(); p.mudarMes(-1); r.anterior2 = p.ref(); p.mudarMes(1); p.mudarMes(1); r.volta = p.ref();
p.renderSol([{ tipo: 'entrada', momento: '2026-12-31T11:00:00+00:00' }]); r.pedido = ($('solList').innerHTML.match(/Entrada · [^<]*/) || [''])[0]; p.abrirEsq(); r.esqueci = $('esqData').value;
const a = new Function('$', 'carregarBatidas', P.adm + ';return { periodoMes, hojeSP };')($, () => {}); a.periodoMes(0); r.batidas = $('batIni').value + ' a ' + $('batFim').value; r.hojeAdmin = a.hojeSP();
const h = new Function(P.hora + ';return blocoHora;')(); const so = (x) => h(x).replace(/<[^>]*>/g, '').replace(/^\\S+ /, ''); r.nf = so({ nf_emissao: '2026-12-31 22:10:00' }); r.nfIso = so({ nf_emissao: '2026-12-31T22:10:00-03:00' }); r.visto = so({ visto_em: '2027-01-01T01:10:00.000Z' });
r.ciclo = new Function(P.dorme + ';return _h;')(); r.lanc = new Function(P.lanc + ';return hoje();')(); r.conf = new Function(P.conf + ';return [HOJE, ANO, MES_HOJE].join(" ");')();
process.stdout.write(JSON.stringify(r));`;
const CERTO = { relogio: '22:30:00', dia: 'quinta-feira, 31 dez', mes: '2026-12', anterior: '2026-11', anterior2: '2026-10', volta: '2026-12', pedido: 'Entrada · 08:00', esqueci: '2026-12-31', batidas: '2026-12-01 a 2026-12-31', hojeAdmin: '2026-12-31',
  nf: 'NF 31/12/2026 às 22:10h', nfIso: 'NF 31/12/2026 às 22:10h', visto: 'Bling 31/12/2026 às 22:10h', ciclo: 22, lanc: '2026-12-31', conf: '2026-12-31 2026 2026-12' };
for (const fuso of ['America/Sao_Paulo', 'Asia/Shanghai', 'America/Los_Angeles', 'UTC']) {
  const r = JSON.parse(execFileSync(process.execPath, ['-e', FILHO], { env: Object.assign({}, process.env, { TZ: fuso }), encoding: 'utf8' }));
  assert.deepStrictEqual(r, CERTO, 'aparelho em ' + fuso);
}
console.log('✓ hora e dia de São Paulo nas telas: a regra no código, e o ponto, o painel do galpão e o DRE iguais em 4 fusos; "mês anterior" no dia 31 anda');
