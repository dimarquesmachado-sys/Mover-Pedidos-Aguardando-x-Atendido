# A tela Criar fotos gravando no Google Drive (uma vez por empresa)

Serve pra conta Gmail comum e pra conta de empresa. O passo a passo está na própria tela (com o login de administrador da tela de Imagens):

- AMBTotal: https://mover-pedidos-aguardando-x-atendido.onrender.com/amb-drive-imagens/fotos-drive
- GOOD Import: https://mover-pedidos-aguardando-x-atendido.onrender.com/good-drive-imagens/fotos-drive

Ela copia o script (`docs/apps-script-fotos.gs`) já com uma senha criada no navegador, e no fim testa e liga. O endereço e a senha ficam no disco do
servidor (`drive-script.json`, na pasta da empresa); não precisa mexer no Render. As envs `AMBIMG_DRIVE_SCRIPT_URL` / `_CHAVE` e `GOODIMG_…` ainda valem
quando nada foi ligado pela tela.

Mudou o script? Cole o novo, com a mesma senha, e **Implantar → Gerenciar implantações → ✏️ → Nova versão** (a URL continua a mesma).

O script cria no Drive a pasta "Criar fotos - enviando (não mexer)": as fotos passam por ela e só entram na pasta do SKU quando todas chegaram.
