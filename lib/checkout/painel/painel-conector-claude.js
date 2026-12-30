/* ─────────────────────────────────────────────────────────────────────────────
   Peça do painel (entra no marcador do WMS do modelo por lib/checkout/painel/painel-galpao.js), fora do modelo pra ele ficar
   abaixo do teto de ~3.000 linhas. Usa o que o modelo define (souAdmin, toast). As rotas: lib/checkout/rotas-conector-claude.
   ───────────────────────────────────────────────────────────────────────────── */
/* 23/12 — 🔌 O BOTÃO ON/OFF DO CONECTOR CLAUDE (só admin). O dono: "questão de segurança, deixa no checkout offline, pra admin
   somente, uma opção de botão On/OFF Conector Claude". O conector deixa o Claude CONSULTAR o dashboard, a fila e a saúde das
   rotinas (lib/conector-leitura — não grava nada). A chave é uma pro serviço: desligar aqui desliga pras três empresas.
   Quem decide se o botão existe é o SERVIDOR: a rota responde 404 pra quem não é admin, e aí o botão nem aparece. O estado
   na tela é sempre o que a rota devolveu — se a troca não gravou, o botão não muda. */
let _conectorClaude = null;
function conectorClaudeDesenhar(d){
  const b = document.getElementById('btnConectorClaude'); if(!b) return;
  if(!souAdmin() || !d){ _conectorClaude = null; b.style.display = 'none'; return; }
  _conectorClaude = d; b.style.display = '';
  if(d.naoLeu){ b.textContent = '🔌 Claude: ?'; b.style.color = ''; b.title = 'ADMIN: não consegui ler o estado do conector do Claude — toque pra tentar de novo'; return; }
  const on = d.ligado === true;
  b.textContent = '🔌 Claude: ' + (d.ilegivel ? '⚠️ OFF' : on ? (d.configurado ? 'ON' : 'ON (sem senha)') : 'OFF');
  b.style.color = (on && d.configurado) ? '#4ade80' : '#f87171';   /* o painel é escuro */
  b.title = 'ADMIN: o conector de LEITURA do Claude (dashboard, fila e saúde das rotinas — só consulta, das três empresas). '
    + (d.ilegivel ? 'O arquivo da chave está ilegível: por segurança está DESLIGADO. Toque pra gravar de novo.'
      : !on ? 'Está DESLIGADO: o Claude não consulta nada. Toque pra ligar.'
      : d.configurado ? 'Está LIGADO. Toque pra desligar.' : 'A chave está ligada, mas falta a senha do conector no Render: o Claude não consulta nada.')
    + (d.mudou_em ? ' Última troca: ' + new Date(d.mudou_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + (d.mudou_por ? ' por ' + d.mudou_por : '') + '.' : '');
}
function conectorClaudeLer(){
  if(!souAdmin()){ conectorClaudeDesenhar(null); return; }
  fetch('{{PREFIXO}}/conector-claude', { credentials: 'same-origin' })
    .then((r) => (r.status === 404 ? null : r.json().then((j) => ((r.ok && j && j.ok === true) ? j : { naoLeu: true }))))
    .then(conectorClaudeDesenhar).catch(() => conectorClaudeDesenhar({ naoLeu: true }));
}
function conectorClaudeTrocar(){
  const d = _conectorClaude; if(!d) return;
  if(d.naoLeu){ conectorClaudeLer(); return; }
  const vai = !(d.ligado === true && !d.ilegivel);
  if(!confirm(vai ? 'LIGAR o conector do Claude?\n\nEle volta a consultar (só leitura) o dashboard, a fila e a saúde das rotinas das três empresas.'
    : 'DESLIGAR o conector do Claude?\n\nNa hora o Claude para de consultar o sistema, nas três empresas. Dá pra ligar de novo por aqui.')) return;
  fetch('{{PREFIXO}}/conector-claude', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ligado: vai }) })
    .then((r) => r.json().then((j) => ({ r, j })))
    .then(({ r, j }) => {
      if(!r.ok || !j || j.ok !== true){ toast('⚠️ A chave do conector NÃO mudou' + (j && j.erro ? ': ' + j.erro : '')); conectorClaudeLer(); return; }
      conectorClaudeDesenhar(j);
      toast(j.ligado ? '🔌 Conector do Claude LIGADO' : '🔌 Conector do Claude DESLIGADO');
    })
    .catch(() => { toast('⚠️ Sem resposta do servidor — confira o botão: a chave pode não ter mudado'); conectorClaudeLer(); });
}
