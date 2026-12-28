'use strict';
/* o Google Drive da GOOD Import: GOODIMG_GOOGLE_SA_JSON (a conta de serviço), GOODIMG_DRIVE_FOLDER_ID (a pasta das imagens) e, se houver, GOODIMG_DRIVE_FOLDER_ID_ANTIGA (só leitura).
   O código é o das três: lib/drive-imagens-google (28/12/2026 — antes era uma cópia por empresa, que lia só as mil primeiras pastas). */
module.exports = require('../lib/drive-imagens-google').criar({ prefixo: 'GOODIMG' });
