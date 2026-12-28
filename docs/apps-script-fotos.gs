/* Google Apps Script da tela Criar fotos — grava a pastinha do SKU no Google Drive, na conta DONA da pasta das imagens.
   Um por empresa. Como instalar: docs/FOTOS-NO-DRIVE.md. Só mexe dentro da pasta-mãe que o servidor manda, e só com a senha certa.
   Foto antiga vai pra LIXEIRA (dá pra recuperar por 30 dias); nada é apagado de vez. */
const CHAVE = 'TROQUE-POR-UMA-SENHA-COMPRIDA';

function doPost(e) {
  const volta = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  const trava = LockService.getScriptLock();
  try {
    if (CHAVE.length < 16 || CHAVE.indexOf('TROQUE') === 0) return volta({ ok: false, erro: 'troque a senha no script' });
    const p = JSON.parse(e.postData.contents);
    if (p.chave !== CHAVE) return volta({ ok: false, erro: 'senha errada' });
    trava.waitLock(30000);
    const mae = DriveApp.getFolderById(p.mae);

    if (p.acao === 'pasta') {
      const nome = String(p.sku || '').trim();
      if (!nome) return volta({ ok: false, erro: 'sem SKU' });
      const tem = mae.getFoldersByName(nome);
      return volta({ ok: true, pastaId: (tem.hasNext() ? tem.next() : mae.createFolder(nome)).getId() });
    }

    const pasta = DriveApp.getFolderById(p.pastaId);
    let dentro = false;
    for (const pais = pasta.getParents(); pais.hasNext();) if (pais.next().getId() === mae.getId()) dentro = true;
    if (!dentro) return volta({ ok: false, erro: 'a pasta não é das imagens' });

    if (p.acao === 'foto') {
      const blob = Utilities.newBlob(Utilities.base64Decode(p.dados), 'image/jpeg', p.nome);
      return volta({ ok: true, id: pasta.createFile(blob).getId() });
    }
    if (p.acao === 'terminar') {
      const novas = {}, lista = [];
      p.novas.forEach((id) => { novas[id] = true; });
      let achou = 0, antigas = 0;
      for (const fs = pasta.getFiles(); fs.hasNext();) lista.push(fs.next());
      lista.forEach((f) => { if (novas[f.getId()]) achou++; });
      if (achou !== p.novas.length) return volta({ ok: false, erro: 'nem todas as fotos novas chegaram: as antigas foram mantidas' });
      lista.forEach((f) => { if (!novas[f.getId()] && String(f.getMimeType()).indexOf('image/') === 0) { f.setTrashed(true); antigas++; } });
      return volta({ ok: true, antigas: antigas });
    }
    return volta({ ok: false, erro: 'ação desconhecida' });
  } catch (x) {
    return volta({ ok: false, erro: String((x && x.message) || x) });
  } finally { try { trava.releaseLock(); } catch (x) { /* não chegou a travar */ } }
}

/* Rode esta uma vez (▶ Executar): é ela que faz o Google pedir a autorização do Drive. */
function autorizar() { Logger.log('Autorizado: ' + DriveApp.getRootFolder().getName()); }
