# As fotos do kit a partir das do produto pai

Botão **Fotos do kit** da tela Criar fotos, nas três empresas, só pro admin. O dono, 28/12/2026: "muitas fotos não mudam. Seria mais a primeira e locais onde nas fotos
estivesse indicando 5 peças … já subescrever as imagens pra eu aceitar ou não". No K10G feito à mão, 4 das 12 fotos do K5G mudaram.

1. Em cima, o SKU do **kit** (K10G). No botão, o do **produto pai** (K5G) e quantos dele vão no kit (2).
2. O Claude lê as fotos (as do pai no Drive, ou as da tela) e diz de cada uma: fica igual, precisa mudar, ou a pessoa decide. A 1ª, a capa, sempre muda.
3. A pessoa confere as marcadas e o pedido de cada uma. O Gemini refaz só essas.
4. O Claude conta os itens da foto nova e avisa se não bateu. A pessoa vê a antiga e a nova e aceita, manda refazer ou não troca.
5. Salvar no Drive e Enviar pro Bling, como sempre.

## Ligar (uma vez, vale pras três)

É pago por uso, fora dos planos mensais do Gemini e do Claude. Sem a chave do Gemini, nada é chamado nem cobrado.

1. https://aistudio.google.com/apikey → criar a chave, num projeto com cobrança ativada (a API de imagem não tem uso grátis).
2. Render → serviço `mover-pedidos-aguardando-x-atendido` → Environment → `GEMINI_API_KEY_FOTOS`. A chave só vai lá: nunca em conversa nem em print.

| Variável | O que é | Sem ela |
|---|---|---|
| `GEMINI_API_KEY_FOTOS` | a chave do Gemini | desligado |
| `ANTHROPIC_API_KEY_FOTOS` | a chave do Claude | usa a `ANTHROPIC_API_KEY_DASHBOARD_CHAT` |
| `FOTOS_KIT_LIMITE_USD` | o limite por mês, em dólar, das três juntas | 10 |
| `FOTOS_KIT_MODELO_FOTO`, `FOTOS_KIT_MODELO_LEITURA` | os modelos | `gemini-3-pro-image`, `claude-sonnet-5-5` |

O gasto do mês fica em `/data/fotos-kit-gasto.json` e aparece no painel. É estimado pela tabela de preços de `lib/drive-imagens-fotos-kit.js`; a conta certa é a do Google
e a da Anthropic. Preço mudou: corrigir a tabela.
