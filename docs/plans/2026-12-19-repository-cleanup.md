# Plan: Repository-Bereinigung (Ungenutzte Artefakte entfernen)

## Ziel & Kontext
Das gesamte Repository (`hallOfGame`, `hallOfGameApi`, `hallOfGameUi`) wurde auf ungenutzte Template-Reste, doppelte Konfigurationsdateien, lokale Cache-/Sandbox-Artefakte sowie toten Code geprüft.

Ergebnis der Prüfung:
- Der Quellcode in Frontend (`hallOfGameUi/src`) und Backend (`hallOfGameApi`) ist sauber: Es gibt **keine** verwaisten TypeScript-/React-Komponenten und **keine** ungenutzten C#-Typen; `pnpm lint` läuft fehlerfrei.
- Es wurden jedoch **ungenutzte Vite-Template-Assets**, eine **redundante `hallOfGameUi/.gitignore`**, lokale **Sandbox-/NuGet-Cache-Ordner (~183 MB)** im Backend sowie **`.DS_Store`-Dateien** gefunden. Zudem schließt `.dockerignore` die lokalen Sandbox-Ordner bisher nicht aus, und die 5 abgeschlossenen Einzelpläne unter `docs/plans/` sollen in einer kompakten Historien-Datei (`docs/plans/history.md`) gebündelt werden.

### Festgelegte Entscheidungen
- **`.gitignore`**: Die Root-`.gitignore` bleibt unverändert erhalten; die identische, redundante `hallOfGameUi/.gitignore` wird entfernt.
- **Abgeschlossene Pläne (`docs/plans/`)**: Die 5 abgeschlossenen Einzelpläne werden chronologisch in `docs/plans/history.md` zusammengefasst und anschließend als Einzeldateien gelöscht.
- **`hallOfGameApi/appsettings.Development.json`**: Bleibt als ASP.NET-Standard-Platzhalter erhalten.

---

## Betroffene Bereiche

### `hallOfGameUi` (Frontend)
- **`hallOfGameUi/src/assets/`** *(komplettes Verzeichnis entfernen – in Git getrackt)*:
  - `hero.png`, `react.svg`, `vite.svg` – ungenutzte Vite-Starter-Template-Dateien ohne Referenzen im gesamten Repo.
- **`hallOfGameUi/public/icons.svg`** *(bereits im Working Tree gelöscht)*:
  - Ungenutzte Vite-Starter-Template-Datei ohne Referenzen; Löschung wird beibehalten.
- **`hallOfGameUi/.gitignore`** *(entfernen – in Git getrackt)*:
  - Exakte 1:1-Kopie der Zeilen 1–221 der Root-`.gitignore` (ohne den `k8s/`-Eintrag); die Root-`.gitignore` deckt `hallOfGameUi/` bereits vollständig ab.
- **`hallOfGameUi/.DS_Store`** *(lokal entfernen – gitignored)*.

### `hallOfGameApi` (Backend)
- **Lokale Sandbox-/Cache-Verzeichnisse** *(lokal entfernen – gitignored, insgesamt ~183 MB)*:
  - `hallOfGameApi/.nuget/` (~183 MB)
  - `hallOfGameApi/.local/`
  - `hallOfGameApi/Library/`
  - `hallOfGameApi/Tests/.nuget/`
  - `hallOfGameApi/Tests/.local/`
- **`hallOfGameApi/.DS_Store`** *(lokal entfernen – gitignored)*.
- **`hallOfGameApi/appsettings.Development.json`** bleibt unverändert erhalten.

### Root, Infrastruktur & Dokumentation
- **`.gitignore` (Root)** bleibt unverändert erhalten.
- **`.DS_Store`** *(lokal entfernen – gitignored)*.
- **`.dockerignore`** *(ergänzen)*:
  - Ausschlüsse für `**/.nuget`, `**/.local`, `**/.dotnet` und `hallOfGameApi/Library` hinzufügen, damit lokale `docker build`-Läufe niemals Sandbox-Caches in den Build-Kontext kopieren.
- **`docs/plans/history.md`** *(neu anlegen)* & **5 abgeschlossene Einzelpläne** *(entfernen)*:
  - Zusammenfassung von:
    - `docs/plans/2026-12-05-hall-of-game.md` (Hall of Game MVP)
    - `docs/plans/2026-12-07-github-container-release-pipeline.md` (GitHub-Release-Pipeline & K3s/OpenShift-Deployment)
    - `docs/plans/2026-12-09-horizontal-timeline-view.md` (Dynamische horizontale Gaming-Timeline `/timeline`)
    - `docs/plans/2026-12-11-igdb-game-import.md` (IGDB API v4 Spieleimport & Cover-Blob-Speicherung)
    - `docs/plans/2026-12-19-igdb-id-import-tab.md` (Import-Reiter „Per IGDB-ID suchen“)
  - Anschließend Löschung dieser 5 Einzeldateien.
- **Dokumentations-Check (`docs/`, `hallOfGameUi/README.md`, `hallOfGameApi/README.md`)** gemäß `documentation-maintenance.md`.

*(Bewusst **nicht** entfernt werden: Root-`.gitignore`, `hallOfGameApi/appsettings.Development.json`, `hallOfGameUi/node_modules/`, `hallOfGameUi/dist/`, `hallOfGameUi/.env`, `hallOfGameApi/bin/`, `hallOfGameApi/obj/`, `hallOfGameApi/Tests/bin/`, `hallOfGameApi/Tests/obj/`, `k8s/` sowie die ungetrackte Root-`README.md`.)*

---

## Offene Fragen / Entscheidungen
Keine offenen Fragen mehr – alle Entscheidungen sind geklärt.

---

## Umsetzungsschritte (Checkliste)

- [x] Ungenutztes Template-Verzeichnis `hallOfGameUi/src/assets/` (`hero.png`, `react.svg`, `vite.svg`) entfernen.
- [x] Redundante `hallOfGameUi/.gitignore` entfernen (Root-`.gitignore` bleibt erhalten).
- [x] Abgeschlossene 5 Planungsdateien in `docs/plans/history.md` chronologisch zusammenfassen und die 5 Einzeldateien löschen.
- [x] Lokale Sandbox-/Cache-Verzeichnisse (`hallOfGameApi/.nuget`, `hallOfGameApi/.local`, `hallOfGameApi/Library`, `hallOfGameApi/Tests/.nuget`, `hallOfGameApi/Tests/.local`) löschen.
- [x] Lokale `.DS_Store`-Dateien (`.DS_Store`, `hallOfGameApi/.DS_Store`, `hallOfGameUi/.DS_Store`) löschen.
- [x] `.dockerignore` um `**/.nuget`, `**/.local`, `**/.dotnet` und `hallOfGameApi/Library` ergänzen.
- [x] Verifikation ausführen (`pnpm lint`, `pnpm build` im Frontend; `dotnet build` im Backend; `git status --ignored -s` prüfen).
- [x] Dokumentations-Check (`docs/`, `hallOfGameUi/README.md`, `hallOfGameApi/README.md`) durchführen und Planungs-Checkliste abschließen.
