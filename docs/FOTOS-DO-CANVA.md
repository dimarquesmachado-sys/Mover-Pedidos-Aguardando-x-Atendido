# Fotos direto do Canva (tela Criar fotos)

O dono, 28/12/2026: "Isso exportando eu sei, queria algo mais facil e rapido" · "ate dar essa opção, qual, ou quais entao. Se 1, ou se 12 fotos".

**Do Canva** procura o projeto pelo SKU (ou pelo link), mostra as páginas, e traz só as marcadas. Por padrão cada uma vai pro próximo quadro vazio; a pessoa pode
trocar a posição, inclusive em cima de outra foto (com aviso). Só do admin, como a tela toda.

## Ligar (uma vez só)

As três usam a mesma conta do Canva (o dono, 28/12/2026): ligou numa, vale nas outras (`grupo` em `daEmpresa`). A empresa que ligar a dela passa a usar a dela. A tela de
Imagens de cada uma tem o botão do Canva e o do Drive, dizendo se já está ligado.

Passo a passo em `/amb-drive-imagens/fotos-canva`, `/good-drive-imagens/fotos-canva` e `/girassol-drive-imagens/fotos-canva`. Envs no Render: `CANVA_CLIENT_ID` e `CANVA_CLIENT_SECRET` (um app pras três
empresas, com a Redirect URL de cada uma). Se o app em rascunho não aceitar a conta da outra empresa, ela ganha o app dela: `AMBIMG_CANVA_CLIENT_ID`/`_SECRET` ou
`GOODIMG_…`/`GIRIMG_CANVA_CLIENT_ID`/`_SECRET`, que valem sobre as comuns.

## O que se sabe da API (canva.dev/docs/connect, lida em 28/12/2026)

- App "Anyone on Canva" (public) funciona em rascunho, sem revisão; "Restricted to your team" exige o plano Enterprise. A documentação não diz quem mais pode usar um
  app em rascunho: só a prática mostra.
- Escopos: `design:meta:read` (procurar) e `design:content:read` (páginas e exportar). Nada de escrita.
- O acesso vale 4 horas. O refresh é de USO ÚNICO: uma renovação por vez, e o novo vai pro disco (`canva.json`, 0600) antes de valer. Só `invalid_grant` desliga.
- A lista de páginas com miniatura é "preview" na API: se sumir, a tela mostra só os números.
- O endereço de download vale 24 h; a foto passa pelo servidor, e o endereço não vai pra tela.

Código: `lib/drive-imagens-canva.js`. Teste: `scripts/teste-imagens-canva.js`.
