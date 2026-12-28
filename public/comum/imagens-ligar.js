/* Os botões ☁️ Drive e 🎨 Canva na tela de Imagens de cada empresa, dizendo se já estão ligados (28/12/2026, o dono: "não deveria ter um link de conectar o canva? talvez
   aqui por esta página … pra cada empresa"). Só o admin vê: é ele quem liga. */
window.ligacoesImagens = async function (api, buscar, status) {
  /* quem veio pela barra não passou pelo login daqui: o nome vem do servidor */
  var nome = document.getElementById('usuarioNome'); if (nome && status && status.usuario) nome.textContent = status.usuario;
  if (status && status.perfil === 'admin' && window.navPaineisMostrar) window.navPaineisMostrar();   /* a barra dos sistemas, só pro admin */
  var onde = document.getElementById('ligacoes');
  if (!onde || !status || status.perfil !== 'admin') return;
  function botao(nome, ligado, caminho) {
    var a = document.createElement('a');
    a.className = 'btn ' + (ligado ? 'btn-verde' : 'btn-laranja'); a.href = api + caminho; a.textContent = ligado ? nome + ' ligado ✔' : 'Ligar o ' + nome;
    return a;
  }
  var canva = null;
  try { var r = await buscar(api + '/api/canva'); if (r.ok) canva = await r.json(); } catch (e) { /* sem resposta: o do Canva fica sem dizer se está ligado */ }
  var c = botao('Canva', !!(canva && canva.ligado), '/fotos-canva');
  if (!canva) { c.className = 'btn btn-cinza'; c.textContent = 'Canva'; }
  onde.replaceChildren(botao('Drive', !!status.gravaDrive, '/fotos-drive'), ' ', c);
};
