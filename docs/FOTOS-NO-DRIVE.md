# A tela Criar fotos gravando no Google Drive (uma vez por empresa)

Serve pra conta Gmail comum e pra conta de empresa. O passo a passo está na própria tela (com o login de administrador da tela de Imagens):

- AMBTotal: https://mover-pedidos-aguardando-x-atendido.onrender.com/amb-drive-imagens/fotos-drive
- GOOD Import: https://mover-pedidos-aguardando-x-atendido.onrender.com/good-drive-imagens/fotos-drive
- Magazine Girassol: https://mover-pedidos-aguardando-x-atendido.onrender.com/girassol-drive-imagens/fotos-drive

Ela copia o script (`docs/apps-script-fotos.gs`) já com uma senha criada no navegador, e no fim testa e liga. O endereço e a senha ficam no disco do
servidor (`drive-script.json`, na pasta da empresa); não precisa mexer no Render. As envs `AMBIMG_DRIVE_SCRIPT_URL` / `_CHAVE` e `GOODIMG_…` ainda valem
quando nada foi ligado pela tela.

Na Girassol a pasta das imagens também é dita nessa página (compartilhada como Editor com o e-mail que ela mostra): nada no Render. Ela entra com a senha de
administrador do checkout, e o Bling é o acesso do Estoque da Girassol.

**Duas pastas:** a empresa que tem fotos também numa pasta antiga põe o código ou o link dela em `<PREFIXO>_DRIVE_FOLDER_ID_ANTIGA` (GOOD, 28/12/2026). Dela só se lê; tudo o
que se salva vai pra pasta das imagens, e o SKU que está nas duas é o da principal (`lib/drive-imagens-pastas.js`). Não apague foto da antiga: o Bling aponta pra elas.

Mudou o script? Na mesma página: copie de novo (passo 1, vem com senha nova), cole no projeto que já existe, salve, **Implantar → Gerenciar implantações → ✏️ → Nova
versão → Implantar**, e **Testar e ligar** com a mesma URL.

O script cria no Drive a pasta "Criar fotos - enviando (não mexer)": as fotos passam por ela e só entram na pasta do SKU quando todas chegaram.

Foto antiga de OUTRA conta do Google (pasta feita por uma colega) não vai pra lixeira, porque só o dono pode: ela sai pra essa pasta de espera. Se o Google não
deixar nem isso, a tela avisa e a pasta fica como estava.
