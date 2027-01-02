# Daily

Drei getrennte Bereiche für den Alltag: Challenges, To-dos und Habits, je eine Seite ohne Reiter, dazu ein Bergpanorama, das zeigt, was du erlebst. Web-App ohne Konto, ohne Server und ohne Build-Schritt.

- `index.html`, `style.css`, `app.js`: Oberfläche
- `logic.js`: Regeln (Tageswechsel um 4 Uhr, Auswahl, Skill-Pläne, Sicherung)
- `challenges.js`, `skills.js`: Inhalte
- `scene.js`: Panorama, Nebel und Lichter auf Canvas. Farben und Pflanzen je Jahreszeit stehen oben in `P`, `LAND`, `LEAF`
- Jahreszeit und Tageslicht rechnen `season` und `skyAt` in `logic.js`
- `sw.js`: Offline-Betrieb, startet immer aus dem Zwischenspeicher. Neue Dateien dort in `FILES` eintragen. Bei jeder Änderung die Version in `app.js` und `CACHE` gemeinsam erhöhen, sonst bekommt niemand das Update.

Alle Einträge liegen nur im Speicher des jeweiligen Browsers (`localStorage`, Fotos und Videos in IndexedDB). Beim Ändern des Formats muss `clean` in `logic.js` alte Stände weiter lesen können.

- `2027/`: Zwölf Briefe, eine eigenständige App mit eigenem Speicher und eigenem `sw.js`, erreichbar über den Knopf „2027“ auf dem Startbildschirm. Die Dateien dort werden fertig gebaut eingespielt. Quellen und Lizenzen der Fotos: `2027/BILDNACHWEISE.md`

- `habits/`: der Bereich Habits (Abhaken, freie Tage, Dauern). Läuft in einem eigenen Schattenbaum mit eigenem `style.css` und speichert unter dem Schlüssel `tracker`. `facts.js`: Fakten und Etappen, neue nur mit nachgelesener Quelle
- `tracker/`: leitet die Adresse der früheren Tracker-App auf die Habits um

Frühere Habits (bis Version 0.17: `habits`, `quit`, `bundles`, `wish` in `logic.js`) bleiben im Speicher und in der Sicherung. `fromDaily` in `habits/logic.js` übersetzt sie beim Umzug.

Tests: `node --test tests/*.test.js`

Schriften: Hanken Grotesk unter der SIL Open Font License (siehe `fonts/`).

## Veröffentlichen

GitHub Pages liefert den Ordner direkt aus (Settings, Pages, „Deploy from a branch“, `/ (root)`). Jeder Push auf den dort gewählten Branch geht live. Alle Pfade sind relativ, die App läuft daher auch im Unterordner `/daily/`.

Das Repository ist öffentlich: keine Sicherungsdateien, Fotos, Videos oder andere persönliche Daten hochladen.
