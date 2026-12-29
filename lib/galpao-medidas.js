'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-medidas.js — AS MEDIDAS DE CADA PRÉDIO DO GALPÃO, em centímetros (15/12/2026)

   O dono, depois de mandar a equipe medir com um desenho e uma lista (e voltar com as medidas escritas cada um do seu jeito,
   faltando dado): "o funcionario preenche da cabeca dele … O melhor entao a fazer é criar uma tela no sistema, q copie
   exatamente os porta paletes e estantes hoje q ja tem cadastrados, e o funcionario clica em algum no mapa, e abre o porta
   paletes selecionado embaixo onde ele preenche as medidas q precisa … em centímetros … Tudo podendo ser editado alterado,
   bastando clicar em cima informar alguma medida e ok pra salvar".
   É o passo 5 do WMS (docs/NORTE-WMS.md: as medidas das posições) e o começo do passo 10 do Norte de dezembro (a rua medida):
   com elas o WMS sabe o espaço de cada posição (largura × profundidade × altura livre) pra, depois, dizer onde a caixa cabe.

   O QUE SE MEDE (o desenho que a equipe recebeu em 14/12, com os nomes do WMS — o nível 01 é o mais baixo):
     · vao        o VÃO LIVRE, de frente: da face de dentro de uma coluna até a face de dentro da outra (onde os paletes entram);
     · montante   a largura da COLUNA de frente (a face da etiqueta do prédio);
     · prof       a PROFUNDIDADE — só da ESTANTE (a bandeja). No porta-palete não se mede: é a do palete, 120 cm (o dono, 14/12:
                  "P nao faz mto sentido. O montante é mais curto que o palete. O palete tem 1.20m");
     · por nível (02 em diante):
         altura   do CHÃO até o TOPO da longarina (ou da bandeja) onde o nível apoia;
         perfil   a altura da PRÓPRIA longarina (o dono, 14/12: "Podem ter longarinas com diferentes alturas" — uma por nível);
       o nível 01 do porta-palete é o CHÃO: apoia em 0 e não tem longarina;
       o nível 01 da ESTANTE apoia na BANDEJA DO CHÃO (23/12 — ver abaixo): tem o perfil (a altura da bandeja) e NÃO tem a
       altura — o topo dela é a própria altura dela;
     · folga      do topo da última longarina até o ferro do telhado (a altura livre do último nível).
   A altura livre de um nível = a altura do nível de cima − o perfil dele − a altura deste; a do último = a folga. A largura de
   cada posição = o vão ÷ os paletes do nível (o nível em chapa: o vão inteiro).
   Medida que falta fica SEM NÚMERO (null) — nunca zero ("número errado é pior que número ausente"); a conta que dá zero ou
   menos, ou um prédio mais alto que o galpão, sai marcada pra CONFERIR (a medida está trocada ou digitada errado), não some.

   DE ONDE VEM: a medição da equipe de 15/12 (Adriano, por WhatsApp) entra aqui como o ponto de partida — SÓ o vão e a coluna
   das ruas A e B. As alturas das longarinas NÃO entram: o dono, 15/12: "As medidas da longarina nao estao corretas, deixa as
   alturas das longarinas pra eles preencherem d novo" (e a folga, que veio junto delas, também não). O "paletes 2.28 MT" da
   mensagem é o vão; "coluna 8 cm", a largura da coluna.
   15/12 (tarde) — a 2ª medição da RUA A, prédio a prédio (o dono: "Como demorou mto, adiciona essas medidas q o funcionario
   passou"): o vão de 2,29 m e a coluna de 8 cm em toda a rua A (no lugar dos 2,28 da 1ª) e a ALTURA DE CADA LONGARINA (o "E1, E2…"
   do desenho que a equipe recebeu: o E1 é a longarina de baixo — a do nível 02, o 01 é o chão —, e assim pra cima). A conta das
   longarinas bate com os níveis da planta em todo prédio da rua A (o teste confere). As alturas do chão até o topo e a folga
   continuam pra equipe medir na tela.
   15/12 — A BANDEJA DA ESTANTE TEM 3,2 CM, em TODA estante do galpão (o dono, 15/12: "aproveita e sobe essa informação pra todas
   alturas de bandejas de estantes no nosso galpão, pq são padrões" … "era 3,2cm a altura das bandejas no galpão das estantes" — em
   02/12 ele tinha falado "3cm", pra etiqueta): a altura de cada bandeja já começa em 3,2 cm.
   23/12 — A BANDEJA DO CHÃO DA ESTANTE (o dono, com o print da G-03 dando "livre: -132,2 cm": o funcionário lançou na laranja da
   bandeja do chão a medida da bandeja de cima, e tudo subiu um nível): "vc colocou a altura da bandeja do lado esquerdo e da mesma
   cor q ele tá preenchendo a altura dos vãos, isso tá gerando confusão" … "a gente já tinha comentado de padronizar todas bandejas
   de estantes a 3,2cm. então a medida da estante teria q tá em 3,2cm do lado direito em roxo" … "a 1a setinha laranja, era pra ta
   pedindo a altura do nível 1, ou seja, do alto da bandeja q tá no chão até a parte debaixo da 2a bandeja". A bandeja do 01 fica
   NO CHÃO: ela tem só a altura dela (o perfil, 3,2 cm de partida, como as outras) e o topo dela É essa altura — a tela não pede
   mais "do chão até o topo" dela (a `altura` do nível 01 que já estava no arquivo fica lá, sem uso). A 1ª medida do chão pra cima
   é a da bandeja do 02, e a altura do nível 01 sai da conta (o livre: o topo da 2ª − a altura dela − a bandeja do chão).
   O que a tela muda fica num arquivo em /data (o disco do serviço, como
   a planta mudada pelo painel) e vale POR CIMA do ponto de partida — inclusive o campo apagado (null).
   As medidas são do GALPÃO (uma planta só, as empresas do galpão leem o mesmo arquivo — lib/galpao-planta). Quem preenche é
   qualquer pessoa logada no WMS (a equipe mede); fica o histórico de quem mudou o quê e quando.

   Arquivo que não dá pra ler NÃO vira "sem medidas": quem lê recebe o ponto de partida com o aviso, e salvar fica recusado
   (gravar por cima apagaria o que a equipe preencheu). Arquivo que não existe = nada preenchido pela tela ainda.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const { gravarAtomico } = require('./escrita-atomica');

const ARQUIVO = () => process.env.GALPAO_MEDIDAS_FILE || '/data/galpao-medidas.json';
const MAX_CM = 1500;        /* nenhuma medida do galpão passa de 15 m (o pé-direito é ~6,7 m): "6200" por engano não passa */
const MAX_NIVEL = 12;       /* o mesmo teto da planta mudada pelo painel (lib/galpao-planta-ajustes › MAX_NIVEIS) */
const MAX_HIST = 500;
const MAX_MUDANCAS = 60;    /* campos num OK só (o prédio mais alto, com tudo: ~20) */
const PROF_PALETE = 120;    /* o palete do galpão: 1,00 m de frente × 1,20 m de fundo */
/* o galpão mais alto medido (14/12): 6,70 m no meio de cada telhado, 6,10 a 6,20 m na calha e nas paredes. Um prédio que passa disso
   (a última longarina + a folga) tem medida errada — sai pra conferir. 10 cm de folga pra a trena */
const TETO_GALPAO = 680;
/* 29/12 — A MEDIDA TROCADA (o dono: "faz um geral no nosso wms galpao medidas … sem qqer incongruência"). O C-12 estava verde com o vão de
   9 cm e a coluna de 202, e o C-06 com a coluna de 229: o número certo no campo errado. No galpão a coluna mais larga tem 9 cm, a longarina
   mais alta 14, o vão do porta-palete começa em 120 (um palete) e o da estante em 84. Longe disso é troca de campo: sai pra CONFERIR, e o
   vão que não pode ser fica sem largura (a conta de quanto cabe não usa um número errado) — salvar continua podendo, a equipe corrige */
const MAX_COLUNA = 30, MAX_LONGARINA = 30, MIN_VAO = Object.freeze({ palete: 100, estante: 30 });
const CAMPOS_PREDIO = ['vao', 'montante', 'prof', 'folga'];
const CAMPOS_NIVEL = ['altura', 'perfil'];
const NOMES = { vao: 'vão livre', montante: 'coluna', prof: 'profundidade', folga: 'folga até o ferro', altura: 'altura da longarina', perfil: 'altura da própria longarina' };

/* ── O PONTO DE PARTIDA: a medição da equipe de 15/12 (só o vão e a coluna — ver o cabeçalho) ── */
/* `p`: o prédio da planta (lib/galpao-planta › predio) — o código, o tipo e os níveis */
function inicial(p) {
  const codigo = p && p.codigo;
  const m = /^([A-Z]{1,2})-(\d{2})$/.exec(String(codigo || ''));
  if (!m) return null;
  /* 22/12 — O C-00 (o prédio AVULSO: meio palete no chão, sem porta-palete). A medição do Lucas, que o dono passou: "47cm largura",
     "640cm altura", "120cm profundidade" — a largura e o fundo da madeira e a altura do chão pra cima (`folga`: a mesma medida do
     porta-palete de um nível só, "do chão até o ferro do telhado") */
  if (p.avulso === true) return codigo === 'C-00' ? { vao: 47, prof: 120, folga: 640 } : null;
  /* a estante: a bandeja padrão de 3,2 cm em cada nível (23/12: a do 01 também — a bandeja do chão) */
  if (p.tipo === 'estante') {
    const r = { niveis: {} };
    for (let n = 1; n <= p.niveis; n++) r.niveis[String(n)] = { perfil: BANDEJA_CM };
    return r;
  }
  const rua = m[1], n = Number(m[2]);
  /* a rua A (a 2ª medição, 15/12): "V = 2.29mt", "M = 8cm" em todos, e as longarinas de baixo pra cima (E1 = a do nível 02) */
  if (rua === 'A') {
    const l = LONGARINAS_A[codigo], r = { vao: 229, montante: 8 };
    if (l) { r.niveis = {}; l.forEach((e, k) => { r.niveis[String(k + 2)] = { perfil: e }; }); }
    return r;
  }
  if (rua !== 'B') return null;
  /* "lado B par. prédio 02 e 04 … coluna 9 cm, paletes 2.32mt"; "lado B par … paletes 2.30"; "lado B ímpar prédio 01 … palete 1.20mt"
     (o B-01 é o estreito, de 1 palete); "lado B ímpar … paletes 2.30mt" */
  if (n === 2 || n === 4) return { vao: 232, montante: 9 };
  if (n === 1) return { vao: 120, montante: 9 };
  return { vao: 230, montante: 9 };
}
const ORIGEM_INICIAL = 'medição da equipe, 15/12';
const ORIGEM_AVULSO = 'medição do Lucas, 22/12';   /* (o C-00) */
/* 22/12 — A CARGA DO PRÉDIO AVULSO (o C-00: a madeira no chão). Não tem palete PBR, coluna nem empilhadeira: as caixas ocupam a
   LARGURA e o FUNDO da madeira, sem folga dos lados, até a ALTURA medida do chão pra cima. Sem a medida: sem número (nunca zero) */
function cargaAvulso(largura, fundo, livre) {
  const pos = (x) => (x == null || !(x > 0) ? null : x);
  const l = pos(largura), f = pos(fundo), a = pos(livre);
  return { largura: l, fundo: f, altura: a, cabe_largura: l == null ? null : true, cabe_altura: a == null ? null : true };
}
/* 15/12 — A CARGA DE CADA POSIÇÃO DO PORTA-PALETE (o dono): o palete é o PBR comum de madeira ("Isso, é o pallet PBR comum de
   madeira": 1,00 × 1,20 m, base de 14,4 cm); as caixas podem passar uns 5 cm pro fundo ("a gente passa ali uns 5 centímetros de
   profundidade, porque ele não tem problema, ele fica atrás do porta-pallet"); dos lados, a FOLGA entre o palete e a coluna (e o
   vizinho) é de 7,5 cm ("Os pallets eles não podem ter 100% da largura do vão … senão quando você vai colocar um pallet ele vai
   esbarrando do lado" … "Vamos tentar esse padrão então de 7 centímetros. 7,5 então. Que é o mínimo de padrão que pede" — o piso
   da faixa de 7,5 a 10 cm dos fabricantes de porta-palete); em cima, 10 cm até a longarina de cima ("pelo menos uns 10
   centímetros de folga afastado do alto da longarina, para ele poder correr ali livremente"). A carga de um nível: a LARGURA que o
   palete com as caixas pode ter (o vão menos as folgas — uma de cada lado de cada palete —, dividido pelos paletes), o FUNDO (120 +
   5) e a ALTURA das caixas em cima do palete (o livre menos a base e a folga de cima). Sem a medida: sem número (nunca zero) */
const PALETE_PBR = Object.freeze({ largura: 100, fundo: 120, base: 14.4 });
const SOBRA_FUNDO = 5, FOLGA_LADO = 7.5, FOLGA_CIMA = 10;
const r1 = (x) => Math.round(x * 10) / 10;
function cargaPalete(vao, aptos, livre) {
  const largura = vao == null || vao <= 0 || !aptos ? null : r1((vao - FOLGA_LADO * (aptos + 1)) / aptos);
  const altura = livre == null || livre <= 0 ? null : r1(livre - PALETE_PBR.base - FOLGA_CIMA);
  return { largura, fundo: PALETE_PBR.fundo + SOBRA_FUNDO, altura,
    cabe_largura: largura == null ? null : largura >= PALETE_PBR.largura, cabe_altura: altura == null ? null : altura > 0 };
}
const BANDEJA_CM = 3.2;   /* (a altura da bandeja da estante — o dono, 15/12: "era 3,2cm a altura das bandejas") */
const ORIGEM_BANDEJA = 'medida padrão da bandeja (3,2 cm, do dono)';   /* (o que a tela diz de onde veio, na estante) */
/* a altura de cada longarina da rua A, em cm, de baixo pra cima (E1, E2…) — como o funcionário passou (15/12) */
const LONGARINAS_A = Object.freeze({
  'A-02': [11, 11, 11.5, 11.5, 11.5], 'A-04': [11, 11, 11.5, 11.5, 11.5],
  'A-06': [11.5, 11.5, 11.5, 11.5], 'A-08': [11.5, 11.5, 11, 11], 'A-10': [11.5, 11.5, 11, 11.5], 'A-12': [11.5, 11.5, 11, 11.5],
  'A-14': [11], 'A-16': [11], 'A-18': [11], 'A-20': [11, 11],
  'A-01': [11, 11.5, 11, 11], 'A-03': [11, 11.5, 11, 11], 'A-05': [11, 11.5, 11, 11], 'A-07': [11, 11.5, 11, 11],
  'A-09': [11.5, 11.5, 11, 11], 'A-11': [11.5, 11.5, 11, 11], 'A-13': [11.5, 11.5, 11, 11], 'A-15': [11.5, 11.5, 11, 11],
  'A-17': [11, 11],
});

function vazio() { return { predios: {}, historico: [] }; }

/* uma medida em cm: número de 0 a MAX_CM, até 1 casa depois da vírgula (aceita "11,5") → o número | null (vazio = apagar) |
   undefined (inválido) */
function cm(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n > MAX_CM) return undefined;
  return Math.round(n * 10) / 10;
}

/* o registro de um prédio no arquivo, conferido → o mesmo (só o que vale) | null (formato estranho) */
function registro(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const r = {};
  for (const k of Object.keys(x)) {
    if (k === 'niveis') continue;
    if (CAMPOS_PREDIO.indexOf(k) < 0) return null;
    const v = x[k] === null ? null : cm(x[k]);
    if (v === undefined || (x[k] !== null && typeof x[k] !== 'number')) return null;
    r[k] = v;
  }
  if (x.niveis != null) {
    if (typeof x.niveis !== 'object' || Array.isArray(x.niveis)) return null;
    r.niveis = {};
    for (const n of Object.keys(x.niveis)) {
      const nv = x.niveis[n];
      if (!/^\d{1,2}$/.test(n) || Number(n) < 1 || Number(n) > MAX_NIVEL || !nv || typeof nv !== 'object' || Array.isArray(nv)) return null;
      const o = {};
      for (const k of Object.keys(nv)) {
        if (CAMPOS_NIVEL.indexOf(k) < 0) return null;
        const v = nv[k] === null ? null : cm(nv[k]);
        if (v === undefined || (nv[k] !== null && typeof nv[k] !== 'number')) return null;
        o[k] = v;
      }
      r.niveis[String(Number(n))] = o;
    }
  }
  return r;
}

/* → { ok:true, dados } | { ok:false, erro } */
function ler() {
  let txt;
  try { txt = fs.readFileSync(ARQUIVO(), 'utf8'); }
  catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, dados: vazio() };
    return { ok: false, erro: 'não deu pra ler as medidas do galpão (' + (e && e.message) + ')' };
  }
  let j;
  try { j = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'o arquivo das medidas do galpão está ilegível (' + e.message + ')' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j) || (j.predios != null && (typeof j.predios !== 'object' || Array.isArray(j.predios)))) {
    return { ok: false, erro: 'o arquivo das medidas do galpão está num formato desconhecido' };
  }
  const d = vazio();
  for (const k of Object.keys(j.predios || {})) {
    const r = /^[A-Z]{1,2}-\d{2}$/.test(k) ? registro(j.predios[k]) : null;
    if (!r) return { ok: false, erro: 'o arquivo das medidas do galpão tem um prédio com medida inválida: ' + String(k).slice(0, 12) };
    d.predios[k] = r;
  }
  if (Array.isArray(j.historico)) d.historico = j.historico.filter((h) => h && typeof h === 'object').slice(-MAX_HIST);
  return { ok: true, dados: d };
}

function gravar(d) {
  try {
    gravarAtomico(ARQUIVO(), JSON.stringify({ predios: d.predios || {}, historico: (d.historico || []).slice(-MAX_HIST) }));
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: 'não deu pra gravar as medidas (' + (e && e.message) + ') — nada foi mudado' };
  }
}

/* o valor de um campo: o da tela (mesmo null = apagado) por cima do ponto de partida → { v, inicial } */
function valorDe(reg, ini, campo, nivel) {
  if (nivel) {
    const nv = reg && reg.niveis && reg.niveis[String(nivel)];
    if (nv && Object.prototype.hasOwnProperty.call(nv, campo)) return { v: nv[campo], inicial: false };
    const ni = ini && ini.niveis && ini.niveis[String(nivel)];   /* (15/12: a longarina do ponto de partida) */
    if (ni && ni[campo] != null) return { v: ni[campo], inicial: true };
    return { v: null, inicial: false };
  }
  if (reg && Object.prototype.hasOwnProperty.call(reg, campo)) return { v: reg[campo], inicial: false };
  if (ini && ini[campo] != null) return { v: ini[campo], inicial: true };
  return { v: null, inicial: false };
}

/* quantos lugares o nível tem (o nível em chapa: um só — lib/galpao-planta) */
function aptosNoNivel(p, n) { return Array.isArray(p.chapas) && p.chapas.indexOf(n) >= 0 ? 1 : p.aptos; }

/* os campos que o prédio `p` (da planta) pede → [{ campo, nivel? }] — o nível 01 do porta-palete é o chão (não se mede); o da
   estante é a bandeja do chão (só a altura dela) */
function camposDe(p) {
  if (p.avulso === true) return [{ campo: 'vao' }, { campo: 'prof' }, { campo: 'folga' }];   /* (22/12: a madeira no chão — a largura, o fundo e a altura) */
  const l = [{ campo: 'vao' }, { campo: 'montante' }];
  if (p.tipo === 'estante') l.push({ campo: 'prof' });
  if (p.tipo === 'estante') l.push({ campo: 'perfil', nivel: 1 });   /* (23/12: a bandeja do chão — só a altura dela) */
  for (let n = 2; n <= p.niveis; n++) {
    l.push({ campo: 'altura', nivel: n });
    l.push({ campo: 'perfil', nivel: n });
  }
  l.push({ campo: 'folga' });
  return l;
}

/* AS MEDIDAS DE UM PRÉDIO como a tela mostra → { codigo, tipo, niveis, aptos, vao, montante, prof, prof_fixa, folga,
   iniciais: [campos que ainda são os do ponto de partida], niveis_med: [{ nivel, altura, perfil, chao, livre, largura, conferir? }]
   (de cima pra baixo), faltam, total, situacao: 'vazio' | 'parcial' | 'completo' | 'conferir', conferir: [textos], ultima? }.
   `p`: o prédio da planta (lib/galpao-planta › predio); `reg`: o registro dele no arquivo (ou nada) */
function vista(p, reg, ultima) {
  const ini = inicial(p), iniciais = [];
  const pega = (campo, nivel) => { const x = valorDe(reg, ini, campo, nivel); if (x.inicial) iniciais.push(campo + (nivel ? nivel : '')); return x.v; };   /* ('perfil2': a do nível 02) */
  const avulso = p.avulso === true;
  const vao = pega('vao'), montante = avulso ? null : pega('montante'), folga = pega('folga');
  const profFixa = p.tipo === 'palete' && !avulso;   /* (22/12: o fundo da madeira do C-00 é medido — não é o do palete) */
  const prof = profFixa ? PROF_PALETE : pega('prof');
  const base = {}, perfil = {};
  for (let n = 1; n <= p.niveis; n++) {
    const doChao = n === 1 && p.tipo === 'estante' && !avulso;   /* (23/12: a bandeja do chão da estante) */
    perfil[n] = n === 1 && !doChao ? null : pega('perfil', n);
    base[n] = n === 1 && p.tipo === 'palete' ? 0 : doChao ? perfil[n] : pega('altura', n);   /* (o topo da bandeja do chão é a altura dela) */
  }
  const conferir = [], niveis = [];
  /* (Codex #1330) a MEDIDA ZERO onde ela não pode ser zero — o vão, a coluna, a profundidade da estante, a altura da própria
     longarina: o prédio sai pra CONFERIR (nunca verde com posição de 0 cm de largura). O zero que vale é o do chão do
     porta-palete (não é medido: apoia em 0); a altura da longarina e a folga zeradas aparecem na altura livre (≤ 0, abaixo) */
  const zero = (v) => v != null && v <= 0;
  if (zero(vao)) conferir.push('vão livre de ' + vao + ' cm — o espaço entre as colunas não pode ser zero');
  if (zero(montante)) conferir.push('coluna de ' + montante + ' cm — a coluna não pode ter largura zero');
  if (!profFixa && zero(prof)) conferir.push('profundidade de ' + prof + ' cm — a bandeja não pode ter profundidade zero');
  const semVao = !avulso && vao != null && vao > 0 && vao < MIN_VAO[p.tipo], colunaLarga = montante != null && montante > MAX_COLUNA;
  const troca = semVao && colunaLarga ? ' — parece que o vão e a coluna estão trocados' : '';
  if (semVao) conferir.push('vão livre de ' + String(vao).replace('.', ',') + ' cm — ' + (p.tipo === 'palete' ? 'não cabe nem um palete (100 cm)' : 'é menor que o de qualquer estante') + (troca || ': é a medida da coluna?'));
  if (colunaLarga) conferir.push('coluna de ' + String(montante).replace('.', ',') + ' cm — a coluna do galpão tem menos de 10' + (troca || ': é a medida do vão?'));
  for (let n = 1; n <= p.niveis; n++) if (perfil[n] != null && perfil[n] > MAX_LONGARINA) conferir.push('nível ' + String(n).padStart(2, '0') + ': a longarina com ' + String(perfil[n]).replace('.', ',') + ' cm de altura — a longarina tem uns 14; é a altura do chão até ela?');
  const vaoVale = semVao ? null : vao;   /* (o vão que não pode ser: sem largura, como o zerado) */
  for (let n = 1; n <= p.niveis; n++) if (zero(perfil[n])) conferir.push('nível ' + String(n).padStart(2, '0') + ': a longarina com ' + perfil[n] + ' cm de altura — a longarina não pode ter altura zero');
  for (let n = p.niveis; n >= 1; n--) {
    let livre = null;
    if (n === p.niveis) livre = folga;
    else if (base[n + 1] != null && perfil[n + 1] != null && base[n] != null) livre = Math.round((base[n + 1] - perfil[n + 1] - base[n]) * 10) / 10;
    const a = aptosNoNivel(p, n);
    const item = { nivel: n, altura: base[n], perfil: perfil[n], chao: n === 1 && p.tipo === 'palete', livre, largura: vaoVale == null || vaoVale <= 0 ? null : Math.round((vaoVale / a) * 10) / 10, aptos: a };   /* (o vão zerado: a largura fica sem número — está pra conferir) */
    if (avulso) item.carga = cargaAvulso(vao, prof, livre);
    else if (p.tipo === 'palete') item.carga = cargaPalete(vaoVale, a, livre);   /* (15/12: quanto cabe em cima de cada palete do nível) */
    if (livre != null && livre <= 0) { item.conferir = true; conferir.push('nível ' + String(n).padStart(2, '0') + ': a altura livre dá ' + livre + ' cm — a longarina de cima está abaixo desta?'); }
    niveis.push(item);
  }
  const ultimaBase = base[p.niveis];
  if (ultimaBase != null && folga != null && ultimaBase + folga > TETO_GALPAO) {
    conferir.push('a última longarina (' + ultimaBase + ' cm) mais a folga (' + folga + ' cm) dá ' + Math.round(ultimaBase + folga) + ' cm — o galpão tem no máximo ~670 cm');
  }
  const campos = camposDe(p);
  const faltam = campos.filter((c) => {
    if (c.nivel) return (c.campo === 'altura' ? base[c.nivel] : perfil[c.nivel]) == null;
    if (c.campo === 'prof') return prof == null;
    return { vao, montante, folga }[c.campo] == null;
  }).length;
  const situacao = conferir.length ? 'conferir' : faltam === campos.length ? 'vazio' : faltam ? 'parcial' : 'completo';
  const r = { codigo: p.codigo, tipo: p.tipo, niveis: p.niveis, aptos: p.aptos, vao, montante, prof, prof_fixa: profFixa, folga,
    iniciais, niveis_med: niveis, faltam, total: campos.length, situacao, conferir };
  if (iniciais.length) r.origem_inicial = avulso ? ORIGEM_AVULSO : p.tipo === 'estante' ? ORIGEM_BANDEJA : ORIGEM_INICIAL;
  if (ultima) r.ultima = ultima;
  if (p.sala === true) r.sala = true;   /* (24/12: a parede do mezanino — a tela diz "parede", não "madeira") */
  if (p.avulso === true) r.avulso = true;   /* (22/12: o C-00, a madeira no chão — lib/galpao-palete não faz a conta do palete inteiro ali) */
  return r;
}

/* a última mudança de cada prédio, do histórico → { 'A-02': { em, por } } */
function ultimas(hist) {
  const u = {};
  for (const h of hist || []) if (h && h.codigo) u[h.codigo] = { em: h.em, por: h.por };
  return u;
}

/* TODAS AS MEDIDAS, dos prédios da planta de agora → { ok:true, medidas: { 'A-02': vista }, aviso? } (aviso: o arquivo não
   leu — vai o ponto de partida, e salvar está recusado) */
function todas() {
  const P = require('./galpao-planta');
  const lido = ler(), d = lido.ok ? lido.dados : vazio(), u = ultimas(d.historico), medidas = {};
  for (const r of P.ruas()) for (const p of r.impar.concat(r.par)) medidas[p.codigo] = vista(p, d.predios[p.codigo], u[p.codigo]);
  return Object.assign({ ok: true, medidas }, lido.ok ? {} : { aviso: lido.erro + ' — mostrando só o ponto de partida; salvar está travado (chame o suporte)' });
}

/* SALVAR — `pedido`: { codigo, mudancas: [{ campo, nivel?, valor }] } (valor vazio = apagar). Tudo ou nada: um campo inválido
   recusa o OK inteiro (nada gravado). → { ok:true, codigo, medida: vista, mudou: n } | { ok:false, erro, status }
   status: 400 = pedido inválido · 409 = o arquivo salvo está ilegível (nada é gravado por cima) · 500 = disco */
function salvar(pedido, por, agora) {
  const falha = (erro, status) => ({ ok: false, erro, status: status || 400 });
  const P = require('./galpao-planta');
  const p = P.predio(pedido && pedido.codigo);
  if (!p) return falha('o prédio ' + String((pedido && pedido.codigo) == null ? '' : pedido.codigo).slice(0, 12) + ' não está na planta do galpão');
  const ms = pedido && pedido.mudancas;
  if (!Array.isArray(ms) || !ms.length) return falha('nenhuma medida pra salvar');
  if (ms.length > MAX_MUDANCAS) return falha('medidas demais de uma vez');
  const pede = camposDe(p), aceita = (c, n) => pede.some((x) => x.campo === c && (x.nivel || null) === (n || null));
  const lido = ler();
  if (!lido.ok) return falha(lido.erro + ' — nada foi salvo; chame o suporte', 409);
  const d = lido.dados, reg = JSON.parse(JSON.stringify(d.predios[p.codigo] || {}));
  const quando = new Date(typeof agora === 'number' ? agora : Date.now()).toISOString(), quem = String(por || '').slice(0, 60) || null;
  const ini = inicial(p), notas = [];
  for (const m of ms) {
    const campo = m && m.campo, nivel = m && m.nivel != null && m.nivel !== '' ? Number(m.nivel) : null;
    if (!aceita(campo, nivel)) {
      return falha(CAMPOS_NIVEL.indexOf(campo) >= 0 && nivel ? 'o ' + p.codigo + ' não tem ' + (NOMES[campo] || 'esse campo') + ' no nível ' + String(nivel).padStart(2, '0') : 'o ' + p.codigo + ' não tem a medida "' + String(campo).slice(0, 20) + '"' + (nivel ? ' no nível ' + nivel : ''));
    }
    const v = cm(m.valor);
    if (v === undefined) return falha((NOMES[campo] || campo) + (nivel ? ' do nível ' + String(nivel).padStart(2, '0') : '') + ': "' + String(m.valor).slice(0, 12) + '" não é uma medida em centímetros (de 0 a ' + MAX_CM + ')');
    const de = valorDe(reg, ini, campo, nivel).v;
    if (de === v) continue;
    if (nivel) {
      reg.niveis = reg.niveis || {};
      const nv = reg.niveis[String(nivel)] = reg.niveis[String(nivel)] || {};
      const ni = ini && ini.niveis && ini.niveis[String(nivel)];
      if (v === null && !(ni && ni[campo] != null)) { delete nv[campo]; if (!Object.keys(nv).length) delete reg.niveis[String(nivel)]; if (!Object.keys(reg.niveis).length) delete reg.niveis; }
      else nv[campo] = v;   /* (apagar a do ponto de partida: fica o null por cima dela, como o vão e a coluna) */
    } else if (v === null && !(ini && ini[campo] != null)) delete reg[campo];   /* (apagar o que só a tela tinha: sai do arquivo) */
    else reg[campo] = v;   /* (apagar o do ponto de partida: fica o null por cima dele) */
    notas.push(Object.assign({ em: quando, por: quem, codigo: p.codigo, campo }, nivel ? { nivel } : {}, { de, para: v }));
  }
  if (!notas.length) return { ok: true, codigo: p.codigo, mudou: 0, medida: vista(p, d.predios[p.codigo], ultimas(d.historico)[p.codigo]) };
  if (Object.keys(reg).length) d.predios[p.codigo] = reg; else delete d.predios[p.codigo];
  d.historico = (d.historico || []).concat(notas);
  const g = gravar(d);
  if (!g.ok) return falha(g.erro, 500);
  return { ok: true, codigo: p.codigo, mudou: notas.length, medida: vista(p, d.predios[p.codigo], { em: quando, por: quem }) };
}

module.exports = { ler, todas, salvar, vista, inicial, camposDe, cm, cargaAvulso, ORIGEM_AVULSO, ARQUIVO, MAX_CM, PROF_PALETE, TETO_GALPAO, MAX_COLUNA, MAX_LONGARINA, MIN_VAO, ORIGEM_INICIAL, LONGARINAS_A, BANDEJA_CM, ORIGEM_BANDEJA, PALETE_PBR, SOBRA_FUNDO, FOLGA_LADO, FOLGA_CIMA, cargaPalete };
