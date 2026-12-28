# A tela Criar fotos gravando no Google Drive (uma vez por empresa)

Serve pra conta Gmail comum e pra conta de empresa. Faça logado na conta **dona** da pasta das imagens.

1. Abra https://script.google.com/create
2. Apague o que estiver lá e cole o arquivo inteiro `docs/apps-script-fotos.gs`.
3. Na linha `const CHAVE`, troque o texto por uma senha inventada, com 20 letras e números ou mais. Guarde: ela vai no Render também.
4. 💾 Salvar. Escolha a função `autorizar` no alto e clique em **▶ Executar**. O Google pede a permissão: aceite. (Se disser que o app não foi
   verificado: Avançado → Acessar. O script é seu.)
5. **Implantar → Nova implantação → ⚙️ App da Web**. Executar como: **Eu**. Quem pode acessar: **Qualquer pessoa**. **Implantar**.
6. Copie a **URL do app da Web** (termina em `/exec`).
7. No Render, serviço **Mover-Pedidos-Aguardando-x-Atendido** → **Environment**, crie as duas:

| Empresa | A URL do passo 6 | A senha do passo 3 |
|---|---|---|
| AMBTotal | `AMBIMG_DRIVE_SCRIPT_URL` | `AMBIMG_DRIVE_SCRIPT_CHAVE` |
| GOOD Import | `GOODIMG_DRIVE_SCRIPT_URL` | `GOODIMG_DRIVE_SCRIPT_CHAVE` |

"Qualquer pessoa" é o endereço, não o acesso: sem a senha o script não faz nada. Mudou o script? **Implantar → Gerenciar implantações → ✏️ → Nova versão**
(a URL continua a mesma).

O script cria no seu Drive a pasta "Criar fotos - enviando (não mexer)": as fotos passam por ela e só entram na pasta do SKU quando todas chegaram.
