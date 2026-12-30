/* Toolbox — service worker raiz (Chrome/Edge). SÓ JUNTA os arquivos do fundo: o Firefox sobe pela lista `background.scripts`
   do manifest e NÃO roda este arquivo — o que o fundo FAZ mora nos arquivos da lista (2.1.68: o sinal diário foi pro bg-vivo.js).
   Os backgrounds originais entraram BYTE A BYTE
   (colisões de nomes verificadas: zero) e cada onMessage já filtra pelo seu tipo
   (SYNC_AGORA / MM_* / BLING_DEVOLUCAO_*), então coexistem sem se atrapalhar. */
importScripts('tb-empresas.js', /* 2.1.21: a ficha das empresas vem antes de todos */ 'bg-fragil.js', 'bg-mm.js', 'bg-devolucoes.js', 'bg-coleta.js', 'bg-situacao.js', 'bg-margem.js', 'bg-esteira-aba.js', 'bg-magalu-apuracao.js', 'bg-ml-difal.js', 'bg-fotos.js', 'bg-fotos-tiktok.js', 'bg-vivo.js');   /* 2.1.71: + os comprovantes de DIFAL do ML */   /* 2.1.50: + Criar fotos → GPT e Gemini */   /* 2.1.38: + a margem de contribuição da Esteira */   /* 2.1.17: + NF em "Consultar situação" */   /* 2.1.10: + código da coleta do ML */
