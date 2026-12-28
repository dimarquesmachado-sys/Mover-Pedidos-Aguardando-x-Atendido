/* Google Apps Script da tela Criar fotos — grava a pastinha do SKU no Google Drive, na conta DONA da pasta das imagens.
   Um por empresa. Como instalar: docs/FOTOS-NO-DRIVE.md. Só mexe dentro da pasta-mãe que o servidor manda, e só com a senha certa.
   Foto antiga vai pra LIXEIRA (dá pra recuperar por 30 dias); nada é apagado de vez. */
const CHAVE = 'TROQUE-POR-UMA-SENHA-COMPRIDA';

/* As fotos chegam primeiro numa pasta de espera, FORA das imagens: envio que cai no meio não mistura foto nova com antiga (Codex #2223). */
function espera() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('espera');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (x) { /* foi apagada: faz outra */ } }
  const f = DriveApp.createFolder('Criar fotos - enviando (não mexer)');
  p.setProperty('espera', f.getId());
  return f;
}
function estaEm(arquivo, pasta) { for (const ps = arquivo.getParents(); ps.hasNext();) if (ps.next().getId() === pasta.getId()) return true; return false; }

function doPost(e) {
  const volta = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  const trava = LockService.getScriptLock();
  try {
    if (CHAVE.length < 16 || CHAVE.indexOf('TROQUE') === 0) return volta({ ok: false, erro: 'troque a senha no script' });
    const p = JSON.parse(e.postData.contents);
    if (p.chave !== CHAVE) return volta({ ok: false, erro: 'senha errada' });
    /* as fotos chegam três de cada vez: só espera a vez quem mexe na pasta do SKU (ou a 1ª foto de todas, que cria a espera) */
    if (p.acao !== 'foto' || !PropertiesService.getScriptProperties().getProperty('espera')) trava.waitLock(30000);
    const mae = DriveApp.getFolderById(p.mae);

    if (p.acao === 'teste') {   /* prova que esta conta consegue mexer na pasta das imagens */
      mae.createFolder('teste da tela Criar fotos').setTrashed(true);
      return volta({ ok: true, pasta: mae.getName() });
    }
    if (p.acao === 'pasta') {
      const nome = String(p.sku || '').trim();
      if (!nome) return volta({ ok: false, erro: 'sem SKU' });
      const tem = mae.getFoldersByName(nome);
      return volta({ ok: true, pastaId: (tem.hasNext() ? tem.next() : mae.createFolder(nome)).getId() });
    }

    const pasta = DriveApp.getFolderById(p.pastaId);
    if (!estaEm(pasta, mae)) return volta({ ok: false, erro: 'a pasta não é das imagens' });

    if (p.acao === 'foto') {
      const blob = Utilities.newBlob(Utilities.base64Decode(p.dados), 'image/jpeg', p.nome);
      return volta({ ok: true, id: espera().createFile(blob).getId() });
    }
    if (p.acao === 'terminar') {
      const fila = espera(), novas = p.novas.map((id) => DriveApp.getFileById(id));
      if (!novas.length || !novas.every((f) => estaEm(f, fila))) return volta({ ok: false, erro: 'nem todas as fotos novas chegaram: as antigas foram mantidas' });
      const velhas = [], foram = [];
      for (const fs = pasta.getFiles(); fs.hasNext();) { const f = fs.next(); if (String(f.getMimeType()).indexOf('image/') === 0) velhas.push(f); }
      try { novas.forEach((f) => { f.moveTo(pasta); foram.push(f); }); }
      catch (x) { foram.forEach((f) => { f.moveTo(fila); }); return volta({ ok: false, erro: 'não consegui pôr as fotos na pasta: as antigas foram mantidas' }); }
      /* Foto antiga de OUTRA conta (pasta feita pela colega): o Google só deixa o dono jogar no lixo. Aí ela sai pra espera; se nem isso der, volta tudo. */
      const saiu = [];
      try { velhas.forEach((f) => { try { f.setTrashed(true); saiu.push(() => f.setTrashed(false)); } catch (x) { f.moveTo(fila); saiu.push(() => f.moveTo(pasta)); } }); }
      catch (x) {
        novas.forEach((f) => { f.moveTo(fila); }); saiu.forEach((volta1) => { volta1(); });
        return volta({ ok: false, erro: 'as fotos antigas desta pasta são de outra conta do Google e ele não me deixa tirar: apague-as no Drive com a conta dona delas e salve de novo. Nada mudou na pasta' });
      }
      const antigas = velhas.length, ontem = Date.now() - 864e5;
      for (const fs = fila.getFiles(); fs.hasNext();) { const f = fs.next(); if (f.getDateCreated().getTime() < ontem) { try { f.setTrashed(true); } catch (x) { /* é de outra conta: fica na espera */ } } }   /* sobra de envio que caiu */
      return volta({ ok: true, antigas: antigas });
    }
    return volta({ ok: false, erro: 'ação desconhecida' });
  } catch (x) {
    return volta({ ok: false, erro: String((x && x.message) || x) });
  } finally { try { trava.releaseLock(); } catch (x) { /* não chegou a travar */ } }
}

/* Rode esta uma vez (▶ Executar): é ela que faz o Google pedir a autorização do Drive. */
function autorizar() { Logger.log('Autorizado: ' + DriveApp.getRootFolder().getName()); }
