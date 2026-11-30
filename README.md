# MAGem_VideoLab_Player_v2.3_BASE_STABILE

Applicazione web installabile per l'analisi video MAGem.

## Versione stabile

**MAGem_VideoLab_Player_v2.3_BASE_STABILE**

Questa release consolida la versione collaudata del player, inclusi:
- navigazione e analisi frame;
- marcatori con etichette e note, esportazione/importazione JSON;
- zoom tramite pulsanti;
- pinch-to-zoom e pan touch.

La gestione diretta delle cartelle video/JSON non è inclusa in questa release.

## Installazione

Il sito è predisposto come Progressive Web App (PWA), con manifest, icone e Service Worker.

- **Android (Chrome / browser compatibili):** aprire il sito e usare "Installa app" oppure "Aggiungi a schermata Home".
- **macOS:** aprire il sito in un browser compatibile e usare il comando di installazione dell'app; in Safari è possibile usare "Aggiungi al Dock" nelle versioni che lo supportano.
- **iPhone/iPad:** Safari consente "Aggiungi alla schermata Home"; il comportamento e il supporto delle funzioni PWA dipendono dalla versione di iOS.

L'installazione richiede la pubblicazione del repository tramite HTTPS (ad esempio GitHub Pages).

## Nota di compatibilità

L'applicazione conserva i video selezionati nella memoria del dispositivo e non li carica su un archivio MAGem. I file JSON dei marcatori sono gestiti tramite le funzioni di importazione/esportazione del browser.
