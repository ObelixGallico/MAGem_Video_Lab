/*
 * MODIFICA: 09/12/2026
 * ORA: sessione serale CET (minuto non registrato)
 * DESCRIZIONE: aggiunge l'accesso a una cartella autorizzata e la selezione MP4 tramite handle ottenuti direttamente da directory.entries().
 * MOTIVO: evitare il selettore file esterno e il confronto isSameEntry(), che hanno dato problemi su Android; mantenere invariato il motore VideoLab.
 * AMBITO: primo incremento sperimentale; sola enumerazione e apertura in lettura. Nessuna scrittura su MP4 o JSON.
 */
"use strict";

(() => {
  const header = document.querySelector("header.header");
  const fileLabel = header?.querySelector(".headerFile");
  if (!header || !fileLabel) return;

  let directoryHandle = null;
  let records = [];
  let scanning = false;
  let cancelRequested = false;

  const folderButton = document.createElement("button");
  folderButton.type = "button";
  folderButton.id = "openFolderVideos";
  folderButton.className = "fileBtn";
  folderButton.textContent = "Cartella";
  folderButton.title = "Apri un video da una cartella autorizzata";
  fileLabel.after(folderButton);

  const style = document.createElement("style");
  style.textContent = `
    #openFolderVideos { cursor:pointer; }
    #openFolderVideos:disabled { opacity:.45; }
    #folderAccessOverlay {
      position:fixed; inset:0; z-index:1000; display:none;
      align-items:center; justify-content:center;
      padding:14px; background:rgba(0,0,0,.78);
    }
    #folderAccessOverlay.open { display:flex; }
    #folderAccessDialog {
      width:min(620px,100%); max-height:min(82dvh,760px);
      display:flex; flex-direction:column; gap:10px;
      padding:14px; border:1px solid #59616c; border-radius:14px;
      background:#171a1f; color:#f2f3f5; box-shadow:0 12px 40px #0009;
    }
    #folderAccessDialog h2 { margin:0; font-size:17px; }
    #folderAccessToolbar { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
    #folderAccessToolbar select {
      min-width:0; flex:1 1 190px; padding:8px; border-radius:8px;
      color:#f2f3f5; background:#101317; border:1px solid #59616c;
    }
    #folderAccessStatus { color:#b9c1cb; font-size:12px; white-space:pre-wrap; }
    #folderAccessList {
      min-height:80px; overflow:auto; display:flex; flex-direction:column; gap:5px;
      overscroll-behavior:contain;
    }
    .folderVideoEntry {
      display:block; width:100%; margin:0; padding:10px;
      text-align:left; overflow-wrap:anywhere; touch-action:pan-y;
      background:#20252c; border:1px solid #48515d;
    }
    .folderVideoEntry:active { background:#39424d; }
    #folderAccessFooter { display:flex; justify-content:space-between; gap:8px; }
    #folderAccessFooter button { margin:0; }
    @media (max-width:600px) {
      #folderAccessOverlay { padding:8px; }
      #folderAccessDialog { max-height:88dvh; padding:11px; }
    }
  `;
  document.head.append(style);

  const overlay = document.createElement("div");
  overlay.id = "folderAccessOverlay";
  overlay.innerHTML = `
    <section id="folderAccessDialog" role="dialog" aria-modal="true" aria-labelledby="folderAccessTitle">
      <h2 id="folderAccessTitle">Video nella cartella</h2>
      <div id="folderAccessToolbar">
        <select id="folderAccessSort" aria-label="Ordina i video">
          <option value="az">Per nome A→Z</option>
          <option value="za">Per nome Z→A</option>
          <option value="new">Dal più recente</option>
          <option value="old">Dal meno recente</option>
        </select>
        <button id="folderAccessRescan" type="button">Cambia cartella</button>
      </div>
      <div id="folderAccessStatus">Seleziona una cartella per visualizzare i video MP4.</div>
      <div id="folderAccessList"></div>
      <div id="folderAccessFooter">
        <button id="folderAccessCancelScan" type="button" hidden>Annulla scansione</button>
        <button id="folderAccessClose" type="button">Chiudi</button>
      </div>
    </section>
  `;
  document.body.append(overlay);

  const $ = id => document.getElementById(id);
  const status = message => { $("folderAccessStatus").textContent = message; };
  const isMp4 = name => /\.mp4$/i.test(name);

  function dateFromName(name) {
    const match = name.match(/(?:^|[^0-9])((?:19|20)\d{6})_(\d{6})(?:[^0-9]|$)/);
    if (!match) return null;
    const value = match[1] + match[2];
    const date = new Date(
      Number(value.slice(0, 4)), Number(value.slice(4, 6)) - 1,
      Number(value.slice(6, 8)), Number(value.slice(8, 10)),
      Number(value.slice(10, 12)), Number(value.slice(12, 14))
    );
    return Number.isNaN(date.getTime()) ? null : date.getTime();
  }

  function sortedRecords() {
    const mode = $("folderAccessSort").value;
    return [...records].sort((a, b) => {
      if (mode === "az") return a.name.localeCompare(b.name, "it", { numeric:true, sensitivity:"base" });
      if (mode === "za") return b.name.localeCompare(a.name, "it", { numeric:true, sensitivity:"base" });
      const da = dateFromName(a.name), db = dateFromName(b.name);
      if (da !== null && db !== null) return mode === "new" ? db - da : da - db;
      return mode === "new"
        ? b.name.localeCompare(a.name, "it", { numeric:true, sensitivity:"base" })
        : a.name.localeCompare(b.name, "it", { numeric:true, sensitivity:"base" });
    });
  }

  function renderList() {
    const list = $("folderAccessList");
    list.replaceChildren();
    const ordered = sortedRecords();
    if (!ordered.length) {
      const empty = document.createElement("div");
      empty.textContent = "Nessun file MP4 trovato.";
      empty.style.cssText = "padding:12px;color:#b9c1cb;font-size:13px";
      list.append(empty);
      return;
    }
    for (const record of ordered) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "folderVideoEntry";
      button.textContent = record.name;
      button.addEventListener("click", () => openRecord(record));
      list.append(button);
    }
  }

  async function scanDirectory(handle) {
    if (scanning) return;
    scanning = true;
    cancelRequested = false;
    records = [];
    $("folderAccessList").replaceChildren();
    $("folderAccessSort").disabled = true;
    $("folderAccessRescan").disabled = true;
    $("folderAccessCancelScan").hidden = false;
    status("Scansione della cartella in corso…");
    let examined = 0, other = 0, errors = 0;
    const started = performance.now();

    try {
      for await (const [name, entryHandle] of handle.entries()) {
        if (cancelRequested) break;
        examined++;
        if (entryHandle.kind === "file" && isMp4(name)) {
          records.push({ name, handle: entryHandle });
          if (records.length === 1) renderList();
        } else {
          other++;
        }
        if (examined % 10 === 0) {
          status(`Esaminati ${examined} elementi · ${records.length} MP4 trovati…`);
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
      }
    } catch (error) {
      errors++;
      status(`Scansione interrotta: ${error.name || "Errore"} · ${error.message || error}`);
    } finally {
      scanning = false;
      $("folderAccessSort").disabled = records.length === 0;
      $("folderAccessRescan").disabled = false;
      $("folderAccessCancelScan").hidden = true;
      renderList();
      const elapsed = ((performance.now() - started) / 1000).toFixed(2);
      if (!errors) {
        status(`${handle.name} · ${records.length} MP4 · ${other} altri elementi · ${elapsed} s${cancelRequested ? " · scansione annullata" : " · scansione completata"}`);
      }
    }
  }

  async function chooseDirectory() {
    if (!("showDirectoryPicker" in window)) {
      status("Questo browser non supporta l'accesso diretto alle cartelle. Puoi usare «Scegli video» come prima.");
      return;
    }
    try {
      const handle = await window.showDirectoryPicker({ mode:"readwrite" });
      directoryHandle = handle;
      window.MAGemVideoDirectoryHandle = handle;
      window.MAGemVideoFileHandle = null;
      await scanDirectory(handle);
    } catch (error) {
      if (error.name !== "AbortError") status(`Autorizzazione non riuscita: ${error.message || error}`);
    }
  }

  async function openRecord(record) {
    try {
      status(`Apertura di ${record.name}…`);
      const file = await record.handle.getFile();
      window.MAGemVideoDirectoryHandle = directoryHandle;
      window.MAGemVideoFileHandle = record.handle;
      // Riutilizza il reset marker già collegato al change dell'input stabile.
      $("file").dispatchEvent(new Event("change"));
      overlay.classList.remove("open");
      if (typeof window.analyzeVideoFile === "function") {
        await window.analyzeVideoFile(file);
      } else {
        throw new Error("Il motore VideoLab non espone analyzeVideoFile().");
      }
    } catch (error) {
      overlay.classList.add("open");
      status(`Apertura non riuscita: ${error.message || error}`);
    }
  }

  folderButton.addEventListener("click", async () => {
    overlay.classList.add("open");
    if (directoryHandle && records.length) {
      renderList();
      status(`${directoryHandle.name} · ${records.length} MP4 disponibili`);
      return;
    }
    await chooseDirectory();
  });
  $("folderAccessRescan").addEventListener("click", chooseDirectory);
  $("folderAccessClose").addEventListener("click", () => overlay.classList.remove("open"));
  $("folderAccessCancelScan").addEventListener("click", () => {
    cancelRequested = true;
    $("folderAccessCancelScan").disabled = true;
    status("Annullamento richiesto: attendo la fine dell'elemento corrente…");
  });
  $("folderAccessSort").addEventListener("change", renderList);
  overlay.addEventListener("click", event => {
    if (event.target === overlay && !scanning) overlay.classList.remove("open");
  });

  if (!("showDirectoryPicker" in window)) {
    folderButton.disabled = true;
    folderButton.title = "Accesso alle cartelle non disponibile in questo browser";
  }
})();
