'use strict';
/* 22/12 — VÁRIAS POSIÇÕES DE ÁREA DE DEFEITO DE UMA VEZ (🏷️ Endereços › ✏️ Editar planta). O dono mandou a lista de 24 endereços
   que o estoquista escreveu no WhatsApp ("adiciona essas áreas como defeito"); a tela só marcava uma por toque. Roda o script
   DA PÁGINA: a leitura do texto colado e a marcação em fila pela rota de sempre (cada posição conferida pelo servidor). */
const assert = require('assert'), fs = require('fs'), path = require('path');
const P = require('../lib/galpao-planta'), G = require('../lib/galpao-enderecos');
const pagina = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/enderecos.html'), 'utf8');
const a = pagina.indexOf('function lerEnderecosColados(txt){'), b = pagina.indexOf('function plantaNovo(){', a);
assert.ok(a > 0 && b > a, 'não achei as funções na página');
const montar = (amb) => new Function('ePl', 'msg', 'api', 'confirm', 'esc', 'carregarMapa', 'editarEscolheu', 'estado',
  'let mudandoPlanta = false; Object.defineProperty(estado, "mudando", { configurable: true, get: () => mudandoPlanta, set: (v) => { mudandoPlanta = v; } });\n' + pagina.slice(a, b) + '\nreturn { lerEnderecosColados, plantaVariasMudou, plantaDefeitoVarias };')(
  amb.ePl, amb.msg, amb.api, amb.confirm, (s) => String(s).replace(/</g, '&lt;'), amb.carregarMapa, amb.editarEscolheu, amb.estado);

/* ═══ 1. a leitura do texto colado ═══ */
const ZAP = ['LOC-A-06-01-01', 'LOC-A-08-01-02', 'LOC-A-08-01-01', 'LOC-A-10-01-02', 'LOC-A-10-02-01', 'LOC-A-10-01-01', 'LOC-A-12-02-02', 'LOC-A-12-01-02', 'LOC-A-12-01-01', 'LOC-A-12-02-01', 'LOC-A-09-01-01', 'LOC-A170302',
  'LOC-A-17-01-02', 'LOC-A-17-01-01', 'LOC-A170301', 'LOC-A180202', 'LOC-B-09-01-01', 'LOC-B-09-01-02', 'LOC-B-19-03-01', 'LOC-B-19-02-01', 'LOC-B-19-01-01', 'LOC-B190102', 'LOC-B190202', 'LOC-B190302']
  .map((c, i) => '[22/12, 16:0' + (i % 4) + '] Adriano Mag Girassol: ' + c).join('\n') + '\n[22/12, 16:03] Adriano Mag Girassol: todas essa ai mano';
const { lerEnderecosColados: ler } = montar({ estado: {} });
const lidos = ler(ZAP);
assert.deepStrictEqual(lidos, ['A-06-01-01', 'A-08-01-02', 'A-08-01-01', 'A-10-01-02', 'A-10-02-01', 'A-10-01-01', 'A-12-02-02', 'A-12-01-02', 'A-12-01-01', 'A-12-02-01', 'A-09-01-01', 'A-17-03-02', 'A-17-01-02', 'A-17-01-01',
  'A-17-03-01', 'A-18-02-02', 'B-09-01-01', 'B-09-01-02', 'B-19-03-01', 'B-19-02-01', 'B-19-01-01', 'B-19-01-02', 'B-19-02-02', 'B-19-03-02'], 'a lista do dono, como veio do WhatsApp: as 24, na ordem (a data e o nome não viram endereço)');
for (const c of lidos) { assert.strictEqual(G.ler(c).codigo, c, c + ': o mesmo código que o servidor lê'); assert.ok(P.posicaoNaPlanta(c).existe, c + ' existe na planta'); }
/* o mesmo que o leitor do servidor entende, em cada forma */
for (const forma of ['A-03-02-01', 'a-3-2-1', ' LOC-A-03-02-01 ', 'LOC-A030201', 'loc-a030201']) assert.deepStrictEqual(ler(forma), [G.ler(forma).codigo], forma);
assert.deepStrictEqual(ler('A-01-01-01, A-01-01-01;LOC-A010101\tB-02-01-02'), ['A-01-01-01', 'B-02-01-02'], 'sem repetir; vírgula, ponto e vírgula e tab separam');
assert.deepStrictEqual(ler('A-01-01-01 A-01-01-02\nA-01-02-01'), ['A-01-01-01', 'A-01-01-02', 'A-01-02-01'], 'um espaço só entre dois: os dois valem');
assert.deepStrictEqual(ler('C-00-01-01'), ['C-00-01-01'], 'o prédio 00');
/* o que NÃO é endereço: o curto sem o LOC- (é SKU), pedaço de código maior, data, telefone */
for (const nao of ['A170302', 'AB123456', 'SKU-A-01-02-03-04', 'XA-01-02-03X', '22/12, 16:01', '11-98888-7777', 'LOC-A1703021', 'KIT-10-20-30-40-50', 'todas essa ai mano', '', null])
  assert.deepStrictEqual(ler(nao), [], JSON.stringify(nao) + ' não é endereço');

/* ═══ 2. a marcação em fila ═══ */
const cena = (respostas, confirma) => {
  const els = {}, chamadas = [], amb = { estado: {}, mapas: 0, perguntas: [] };
  amb.ePl = (id) => els[id] || (els[id] = { value: '', textContent: '', innerHTML: '', className: '', disabled: false });
  amb.msg = (id, t) => { amb.ePl(id).textContent = t; };
  amb.api = async (rota, corpo) => { chamadas.push([rota, corpo]); const r = respostas[corpo.codigo]; if (r instanceof Error) throw r; return r || { ok: true, acao: 'defeito', codigo: corpo.codigo }; };
  amb.confirm = (t) => { amb.perguntas.push(t); return confirma !== false; };
  amb.carregarMapa = async () => { amb.mapas++; }; amb.editarEscolheu = () => { amb.editou = (amb.editou || 0) + 1; };
  return Object.assign(amb, { els, chamadas, f: montar(amb) });
};
(async () => {
  let c = cena({ 'A-08-01-02': { ok: true, igual: true, codigo: 'A-08-01-02' }, 'A-10-01-02': new Error('o A-10-01-02 tem produto contado (SKU1 ×3 (Girassol)) — mova (➡️) ou apague (🗑️) o que está lá antes de mudar a área de defeito') });
  c.ePl('eVariasTxt').value = 'LOC-A-06-01-01\nLOC-A-08-01-02\nLOC-A-10-01-02\nLOC-A170302';
  c.f.plantaVariasMudou();
  assert.deepStrictEqual([c.els.btVarias.disabled, c.els.eVariasQtd.textContent], [false, '4 posições lidas'], 'a tela diz quantas leu e libera o botão');
  await c.f.plantaDefeitoVarias();
  assert.deepStrictEqual(c.chamadas, ['A-06-01-01', 'A-08-01-02', 'A-10-01-02', 'A-17-03-02'].map((x) => ['/enderecos-planta-mudar', { acao: 'defeito', codigo: x, defeito: true }]), 'uma chamada por posição, pela rota de sempre, na ordem — a recusada NÃO para as seguintes');
  assert.ok(/Marcar 4 posições como ÁREA DE DEFEITO\?[\s\S]*A-06-01-01, A-08-01-02[\s\S]*Só marca a que estiver vazia/.test(c.perguntas[0]), 'uma pergunta só, com a lista: ' + c.perguntas[0]);
  const res = c.els.eVariasRes.innerHTML;
  assert.ok(res.includes('✅ 2 marcadas: A-06-01-01, A-17-03-02') && res.includes('1 já era área de defeito: A-08-01-02') && res.includes('⚠️ 1 não foi marcada') && res.includes('<b>A-10-01-02</b> — o A-10-01-02 tem produto contado (SKU1 ×3 (Girassol))'), 'o resultado diz uma por uma: ' + res);
  assert.deepStrictEqual([c.els.eVariasRes.className, c.els.eVariasTxt.value, c.mapas, c.estado.mudando, c.editou], ['msg', 'A-10-01-02', 1, false, 1], 'ficou no campo só a que falta; o mapa recarregou uma vez; a trava soltou');
  /* tudo certo: campo limpo, verde */
  c = cena({}); c.ePl('eVariasTxt').value = 'B-19-01-01 B-19-01-02'; await c.f.plantaDefeitoVarias();
  assert.deepStrictEqual([c.els.eVariasRes.className, c.els.eVariasTxt.value, c.chamadas.length, c.mapas, c.els.btVarias.disabled], ['msg ok', '', 2, 1, true], 'as duas marcadas: campo limpo e botão desligado');
  /* desistiu na pergunta: nada é chamado */
  c = cena({}, false); c.ePl('eVariasTxt').value = 'B-19-01-01'; await c.f.plantaDefeitoVarias();
  assert.deepStrictEqual([c.chamadas.length, c.estado.mudando, c.els.eVariasTxt.value], [0, false, 'B-19-01-01'], 'sem confirmar, nada muda');
  /* nada lido, ou outra mudança da planta em andamento: não faz nada */
  c = cena({}); c.ePl('eVariasTxt').value = 'oi'; c.f.plantaVariasMudou(); await c.f.plantaDefeitoVarias();
  assert.deepStrictEqual([c.chamadas.length, c.perguntas.length, c.els.btVarias.disabled, c.els.eVariasQtd.textContent], [0, 0, true, ''], 'texto sem endereço: botão desligado');
  c = cena({}); c.ePl('eVariasTxt').value = 'B-19-01-01'; c.estado.mudando = true; c.f.plantaVariasMudou(); await c.f.plantaDefeitoVarias();
  assert.deepStrictEqual([c.chamadas.length, c.els.btVarias.disabled], [0, true], 'com outra mudança em andamento, espera');
  /* durante a fila a trava fica ligada (o toque na grade e os outros botões esperam) e, se nada foi marcado, o mapa não recarrega */
  { const amb = cena({}); let durante = null;
    amb.api = async () => { durante = amb.estado.mudando; throw new Error('só o admin muda a planta do galpão'); };
    const f2 = montar(amb); amb.ePl('eVariasTxt').value = 'B-19-01-01'; await f2.plantaDefeitoVarias();
    assert.deepStrictEqual([durante, amb.estado.mudando, amb.mapas, amb.els.eVariasRes.className], [true, false, 0, 'msg'], 'trava ligada durante a fila; nada marcado = o mapa não recarrega'); }

  /* ═══ 3. o quadro está na aba ✏️ Editar planta (a do admin), com os ids que as funções usam ═══ */
  const tela = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/enderecos.js'), 'utf8');
  for (const id of ['id="eVarias"', 'id="eVariasTxt"', 'id="btVarias" class="principal" onclick="plantaDefeitoVarias()" disabled', 'id="eVariasQtd"', 'id="eVariasRes"', 'oninput="plantaVariasMudou()"']) assert.ok(tela.includes(id), 'falta ' + id);
  const iCarta = tela.indexOf("id=\"cartaEditar\""), iVarias = tela.indexOf('id="eVarias"'), iFim = tela.indexOf("].join('\\n');", iCarta);
  assert.ok(iCarta > 0 && iVarias > iCarta && iVarias < iFim, 'o quadro fica dentro da carta do admin (o estoquista nem recebe)');
  console.log('ok — área de defeito: a lista colada (do WhatsApp, com LOC-, com ou sem traço) marca várias posições de uma vez, cada uma conferida pelo servidor, e o resultado diz uma por uma');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
