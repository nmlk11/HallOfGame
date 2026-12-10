# Plan: Dynamische horizontale Gaming-Timeline (Startseite `/timeline`)

## Ziel & Kontext

**Hall of Game** erhält eine **zusätzliche, dynamische horizontale Zeitstrahl-Darstellung** (inspiriert von der offiziellen Nintendo-Zelda-Timeline, angepasst an das bestehende DaisyUI-/Tailwind-Design inkl. `night`- und `winter`-Theme). Sie ist unter **`/timeline`** erreichbar, fungiert über eine Weiterleitung von `/` auf `/timeline` als **neue Startseite** und dient **rein als visuelle Darstellung** ohne Erstellungs- oder Bearbeitungsfunktionen.

### Festgelegte Entscheidungen
1. **Routing & bestehende Ansicht**:
   - **`/timeline`** = neue horizontale Timeline (reine Darstellung, kein *„+ Spiel hinzufügen“*, kein Bearbeiten/Löschen).
   - **`/`** leitet direkt auf **`/timeline`** weiter.
   - **`/dashboard`** = bisherige vertikale `TimelinePage` (unverändert für Verwaltung & Listenansicht).
2. **Sichtbare Spiele & Filter**:
   - Standardmäßig alle gestarteten Status (`scope=timeline`): **`Running`**, **`Paused`**, **`Dropped`**, **`Story`** und **`HundredPercent`** (kein `Backlog`).
   - Dezentes **Status- und Plattform-Filter-Menü** in der Toolbar.
3. **Zeitachsen-Prinzip (Zelda-Stil)**:
   - Chronologische Sortierung nach **`startDate`** (aufsteigend: ältestes Spiel links → neuestes/aktuelles Spiel rechts).
   - Das `endDate` beeinflusst die Positionierung auf der Achse nicht (bleibt im Detail-Modal informativ sichtbar).
   - Harmonische Knotenabstände entlang einer leicht geschwungenen/dynamischen SVG-Zeitlinie mit Jahres-Markierungen und alternierend ober- und unterhalb angeordneten Spiel-Karten.
4. **Zoom & Startposition**:
   - Begrenzter, sinnvoller Zoombereich (`0.6x` bis `1.5x`) mit dynamischer Detailtiefe.
   - **Auto-Fit beim initialen Laden**: Start-Zoom wird automatisch an Spielanzahl und Viewport-Breite angepasst, sodass direkt ein guter Überblick entsteht; bei Überlauf wird nach rechts zu den aktuellsten Spielen gescrollt (inkl. *„Aktuell“*-Button und Jahres-Quickjump).
   - Navigation per horizontalem Mausrad-/Trackpad-Scroll, Drag-to-Pan und Links-/Rechts-Steuerung.
5. **Klick-Interaktion (reine Leseansicht)**:
   - Klick auf eine Spiel-Karte öffnet ein kompaktes **Detail-Modal** ohne Bearbeiten-/Löschen-Buttons (Cover, Titel, Status, Zeitraum, Plattform, Studio/Publisher, Genre, Erscheinungsjahr, Spielzeit, Bewertung, Hall-of-Fame-Rang, Notizen).
6. **Layout-Breite**:
   - `/timeline` nutzt nahezu die **gesamte Viewport-Breite** mit kleinem Außenrand (`w-full px-4 sm:px-6 lg:px-8`), während `/dashboard`, `/hall-of-fame`, `/backlog` und `/admin` bei `max-w-6xl` bleiben.

---

## Betroffene Bereiche

### 1. Frontend (`hallOfGameUi`)
- **Routing & Layout (`src/App.tsx`, `src/components/Navbar.tsx`)**:
  - `/` → `<Navigate to="/timeline" replace />`
  - `/timeline` → neue `HorizontalTimelinePage` (Full-Width-Container mit kleinem Rand).
  - `/dashboard` → bestehende `TimelinePage` (`max-w-6xl`).
  - Navbar-Einträge: **Zeitstrahl** (`/timeline`), **Dashboard** (`/dashboard`), **Hall of Fame** (`/hall-of-fame`), **Backlog** (`/backlog`), **Admin** (`/admin`).
- **Neue Seite & Komponenten**:
  - `src/pages/HorizontalTimelinePage.tsx`: Lädt `api.games.list({ scope: 'timeline', status, platformId, sortOrder: 'asc' })` & `api.platforms.list()`, steuert Auto-Fit-Zoom, Zoom-Controls, dezentes Status-/Plattform-Filter-Menü, Jahres-Quickjump, *„Aktuell“*-Button und Detail-Modal.
  - `src/components/timeline/HorizontalTimelineCanvas.tsx`:
    - Berechnet Knotenpositionen (chronologisch nach `startDate`, alternierend oben/unten mit Jahres-Markierungen).
    - Zeichnet eine dynamische, leicht geschwungene SVG-Verbindungslinie (Bezier-Kurven, Status-Farbakzente, pulsierender Knoten für `Running`-Spiele).
    - Unterstützt Drag-to-Pan, horizontales Mausrad-Scrollen und Zoom-abhängige Detailtiefe.
  - `src/components/timeline/GameDetailModal.tsx`: Reines Lese-Modal beim Klick auf ein Spiel (keine Bearbeitungsfunktionen).
- **Styling (`src/index.css`)**:
  - Dezente horizontale Scrollbar- & Grab-Cursor-Utilities für `night` und `winter`.

### 2. Backend (`hallOfGameApi`) & Schnittstellen
- **Keine Änderungen erforderlich**: `GET /api/games?scope=timeline&status=...&platformId=...&sortOrder=asc` unterstützt bereits exakt alle benötigten Filter und Felder.

### 3. Dokumentation (`docs/`)
- Aktualisierung von `docs/architecture/overview.md` (neue Startseiten-Timeline unter `/timeline` und `/dashboard`-Route).

---

## Offene Fragen / Entscheidungen

Keine – alle Anforderungen sind vollständig geklärt. Der Plan ist bereit zur Freigabe.

---

## Umsetzungsschritte (Checkliste)

- [x] Routing & Layout in `src/App.tsx` (`/` → `/timeline` im Full-Width-Container, bestehende `TimelinePage` unter `/dashboard`) sowie Navigation in `src/components/Navbar.tsx` anpassen
- [x] `src/components/timeline/GameDetailModal.tsx` (reine Leseansicht für Spiel-Details) erstellen
- [x] `src/components/timeline/HorizontalTimelineCanvas.tsx` (geschwungene SVG-Zeitlinie, Jahres-Marker, alternierende Spiel-Karten, dynamische Zoom-Detailstufen, Drag-to-Pan & Wheel-Scroll) erstellen
- [x] `src/pages/HorizontalTimelinePage.tsx` (Datenabruf, Auto-Fit-Zoom beim Start, Zoom-/Scroll-Toolbar, dezentes Status-/Plattform-Filter-Menü, Jahres-Quickjump, Leer-/Ladezustände) umsetzen
- [x] Feinschliff in `src/index.css` für Scrollbar, Animationen und `night`/`winter`-Theme
- [x] Verifizierung: `pnpm lint`, `pnpm build` sowie Prüfung im Browser
- [x] Dokumentation (`docs/architecture/overview.md`) aktualisieren
