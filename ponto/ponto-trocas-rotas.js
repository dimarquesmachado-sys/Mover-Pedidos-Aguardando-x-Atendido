'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   PONTO — AS ROTAS DA TROCA DE FOLGAS (15/12/2026; a peça é ponto/ponto-trocas.js).

   Funcionário (o token da sessão dele — ninguém age pelo outro: o nome vem do token, nunca do corpo):
     POST /ponto/folgas/minhas     → os próximos dias (a escala vigente, com as trocas) e as solicitações dele
     POST /ponto/folgas/opcoes     { data }               → a folga dele na semana e quem pode trocar (com a prévia)
     POST /ponto/folgas/solicitar  { data, com, obs }     → com = o nome do colega ou 'todos'
     POST /ponto/folgas/responder  { id, aceitar }        → só o convidado; o aceite valida de novo e efetiva
     POST /ponto/folgas/cancelar   { id }                 → só quem pediu, só pendente
     POST /ponto/folgas/reverter   { id }                 → pede a reversão de uma troca efetivada (o outro aceita)
     POST /ponto/folgas/ausencia   { data, obs }          → sem substituto: vai pra administração
   Admin (o token de admin no header, como as outras do painel):
     GET  /ponto/admin/trocas?nome=&status=&inicio=&fim=  → todas, com filtros, e a configuração
     POST /ponto/admin/trocas/config                      → a configuração (liga/desliga, cobertura, datas bloqueadas…)
     POST /ponto/admin/trocas/decidir  { id, acao, nota } → aprovar | recusar | analisada (só o que precisa do admin)
     GET  /ponto/admin/trocas/comprovante?id=             → o comprovante (página pra imprimir/salvar em PDF)
     POST /ponto/folgas/comprovante { id }               → o mesmo, pelo funcionário envolvido (o token no corpo)
   ───────────────────────────────────────────────────────────────────────────── */

const ESC = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function criar(o) {
  const { trocas, funcionarioDoToken, adminOk, readBody, json, dataSP } = o;
  for (const k of ['trocas', 'funcionarioDoToken', 'adminOk', 'readBody', 'json', 'dataSP']) if (!o[k]) throw new Error('ponto-trocas-rotas: falta ' + k);

  /* Codex #1332: as datas do comprovante. Troca: o solicitante folga em data_folga e trabalha em data_trabalho. Reversão: devolve a escala
     de antes — o `a` da troca original volta a trabalhar em data_folga e a folgar em data_trabalho; o `b`, o contrário (vale pro solicitante) */
  function datasDoComprovante(s) {
    const f = (d) => ESC(d.split('-').reverse().join('/'));
    if (s.tipo === 'ausencia') return s.data_folga ? '<tr><th>Data</th><td>' + f(s.data_folga) + '</td></tr>' : '';
    if (!s.data_folga || !s.data_trabalho) return s.data_folga ? '<tr><th>Nova folga do solicitante</th><td>' + f(s.data_folga) + '</td></tr>' : '';
    const rev = s.tipo === 'reversao';
    let folga = s.data_folga, trab = s.data_trabalho;
    if (rev && (s.troca_ref || {}).a === s.solicitante) { folga = s.data_trabalho; trab = s.data_folga; }
    else if (rev) { folga = s.data_folga; trab = s.data_trabalho; }
    return '<tr><th>' + (rev ? 'Solicitante volta a folgar em' : 'Nova folga do solicitante') + '</th><td>' + f(folga) + '</td></tr><tr><th>' + (rev ? 'Solicitante volta a trabalhar em' : 'O solicitante trabalha em') + '</th><td>' + f(trab) + '</td></tr>';
  }

  function comprovante(s) {
    const linhas = (s.historico || []).map((h) => '<tr><td>' + ESC(String(h.em).replace('T', ' ').slice(0, 19)) + ' UTC</td><td>' + ESC(h.evento) + '</td><td>' + ESC(h.por || '') + '</td><td>' + ESC(h.motivos ? h.motivos.join(' ') : (h.autorizacao || h.motivo || h.nota || '')) + '</td></tr>').join('');
    const esc0 = s.escala_original ? Object.keys(s.escala_original).map((n) => Object.keys(s.escala_original[n]).map((d) => '<tr><td>' + ESC(n) + '</td><td>' + ESC(d.split('-').reverse().join('/')) + '</td><td>' + ESC((s.escala_original[n][d] || {}).rotulo || '') + '</td></tr>').join('')).join('') : '';
    return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Comprovante de troca de folga ' + ESC(s.id) + '</title>' +
      '<style>body{font-family:Arial,sans-serif;max-width:760px;margin:16px auto;padding:0 16px;color:#111;font-size:13px}h1{font-size:18px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin:8px 0}td,th{border:1px solid #ccc;padding:4px 6px;text-align:left;font-size:12px}th{background:#eee}.k{color:#555}@media print{button{display:none}}</style></head><body>' +
      '<button onclick="print()">🖨 Imprimir / salvar em PDF</button>' +
      '<h1>Comprovante de ' + (s.tipo === 'reversao' ? 'reversão de troca' : s.tipo === 'ausencia' ? 'solicitação de ausência' : 'troca de folga') + '</h1>' +
      '<div class="k">Solicitação ' + ESC(s.id) + ' · regras ' + ESC(s.versao_regras || '') + ' · situação: <b>' + ESC(s.status_rotulo || s.status) + '</b></div>' +
      '<table><tr><th>Solicitante</th><td>' + ESC(s.solicitante) + '</td></tr><tr><th>Convidado(s)</th><td>' + ESC((s.convidados || []).join(', ')) + (s.recusas && s.recusas.length ? ' (recusaram: ' + ESC(s.recusas.join(', ')) + ')' : '') + '</td></tr>' +
      (s.aceito_por ? '<tr><th>Aceito por</th><td>' + ESC(s.aceito_por) + ' em ' + ESC(String(s.aceito_em || '').replace('T', ' ').slice(0, 19)) + ' UTC</td></tr>' : '') +
      datasDoComprovante(s) +
      (s.autorizacao ? '<tr><th>Autorização</th><td>' + ESC(s.autorizacao) + '</td></tr>' : '') +
      (s.obs ? '<tr><th>Observação</th><td>' + ESC(s.obs) + '</td></tr>' : '') + '</table>' +
      (esc0 ? '<b>Escala antes da troca</b><table><tr><th>Funcionário</th><th>Data</th><th>Programado</th></tr>' + esc0 + '</table>' : '') +
      '<b>Histórico</b><table><tr><th>Quando</th><th>Evento</th><th>Quem</th><th>Detalhe</th></tr>' + linhas + '</table>' +
      '<p class="k">Registro gerado pelo sistema de ponto. A concordância de cada funcionário foi dada pela própria conta autenticada.</p></body></html>';
  }
  function html(res, code, body) { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(body); }

  return async function handle(req, res, urlObj) {
    const p = urlObj.pathname, method = req.method;
    if (!p.startsWith('/ponto/folgas/') && !p.startsWith('/ponto/admin/trocas')) return false;

    /* ── funcionário ── */
    if (method === 'POST' && p.startsWith('/ponto/folgas/')) {
      const b = await readBody(req); const f = await funcionarioDoToken(b.token);
      if (!f) { json(res, 401, { erro: 'Sessão expirada. Faça login de novo.' }); return true; }
      const acao = p.slice('/ponto/folgas/'.length);
      if (!trocas.nomeNaEscala(f.nome)) { json(res, 200, { ok: false, fora_da_escala: true, erro: 'Você não está na escala 5x2.' }); return true; }
      let r;
      if (acao === 'minhas') {
        const desde = /^\d{4}-\d{2}-\d{2}$/.test(String(b.desde || '')) ? b.desde : dataSP();
        r = { ok: true, nome: trocas.nomeNaEscala(f.nome), habilitado: trocas.config().habilitado, hoje: dataSP(), dias: trocas.proximosDias(f.nome, desde, Math.min(Number(b.dias) || 56, 370)), solicitacoes: await trocas.lista({ nome: f.nome, quem: f.nome }) };
      }
      else if (acao === 'opcoes') r = await trocas.opcoes(f.nome, String(b.data || ''));
      else if (acao === 'solicitar') r = await trocas.solicitar(f.nome, String(b.data || ''), String(b.com || ''), b.obs);
      else if (acao === 'responder') r = await trocas.responder(f.nome, String(b.id || ''), b.aceitar === true);
      else if (acao === 'cancelar') r = await trocas.cancelar(f.nome, String(b.id || ''));
      else if (acao === 'reverter') r = await trocas.pedirReversao(f.nome, String(b.id || ''));
      else if (acao === 'ausencia') r = await trocas.ausencia(f.nome, String(b.data || ''), b.obs);
      else if (acao === 'comprovante') {   /* (o token vai no corpo, nunca na URL) — só de solicitação em que ele está */
        const s = (await trocas.lista({ nome: f.nome, quem: f.nome })).find((x) => x.id === String(b.id || ''));
        r = s ? { ok: true, html: comprovante(s) } : { ok: false, erro: 'Solicitação não encontrada.' };
      }
      else { json(res, 404, { erro: 'rota desconhecida' }); return true; }
      json(res, 200, r); return true;
    }

    /* ── admin ── */
    if (!adminOk(req)) { json(res, 401, { erro: 'Não autorizado.' }); return true; }
    if (method === 'GET' && p === '/ponto/admin/trocas') {
      const q = urlObj.searchParams;
      const l = await trocas.lista({ nome: q.get('nome') || null, status: q.get('status') || null, inicio: q.get('inicio') || null, fim: q.get('fim') || null });
      json(res, 200, { ok: true, config: trocas.config(), solicitacoes: l, pendencias: l.filter((s) => s.status === 'pendente_admin' || s.conflito).length }); return true;
    }
    if (method === 'GET' && p === '/ponto/admin/trocas/comprovante') {
      const l = await trocas.lista({}); const s = l.find((x) => x.id === urlObj.searchParams.get('id'));
      if (!s) { json(res, 404, { erro: 'Solicitação não encontrada.' }); return true; }
      html(res, 200, comprovante(s)); return true;
    }
    if (method === 'POST' && p === '/ponto/admin/trocas/config') { const b = await readBody(req); json(res, 200, await trocas.salvarConfig(b || {}, 'admin')); return true; }
    if (method === 'POST' && p === '/ponto/admin/trocas/decidir') { const b = await readBody(req); json(res, 200, await trocas.adminDecidir(String(b.id || ''), String(b.acao || ''), b.nota, 'admin')); return true; }
    json(res, 404, { erro: 'rota desconhecida' }); return true;
  };
}

module.exports = { criar };
