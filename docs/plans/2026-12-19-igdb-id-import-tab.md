# Plan: Weiterer Import-Reiter „Per IGDB-ID suchen“

## Ziel & Kontext

Im Dialog *„Neues Spiel anlegen“* (`GameFormModal`) stehen bei aktivierter IGDB-Integration aktuell zwei Reiter zur Auswahl: **`IGDB-Import`** (Titelsuche) und **`Manuell`**.

Bei Spielen mit sehr allgemeinen oder mehrdeutigen Titeln (z. B. Remakes, Editionen, kurze Titel) ist die direkte Suche über die **IGDB-Spiel-ID** (z. B. `119133` für *Elden Ring*) deutlich schneller und treffsicherer. Deshalb soll ein **dritter Reiter** ergänzt werden, über den ein Spiel direkt anhand seiner **IGDB-ID** gesucht und in das Formular übernommen werden kann.

### Festgelegte Entscheidungen
1. **Vorschau-Karte + Übernehmen (Option A):** Nach Eingabe der IGDB-ID und Klick auf *„Suchen“* (bzw. Enter) wird zunächst eine kompakte Treffer-Vorschau (Cover, Titel, Jahr, Genre, Studio/Publisher, Plattformen) mit einem *„Übernehmen“*-Button angezeigt.
2. **Auch im Bearbeiten-Modus (Option A):** Unter *„Daten / Cover über IGDB nachladen“* kann ebenfalls zwischen **IGDB-Suche** und **IGDB-ID** gewechselt werden; besitzt das Spiel bereits eine gespeicherte `igdbId`, wird diese direkt im Eingabefeld vorausgefüllt.
3. **Eingabeformat (Option A):** Numerische IGDB-ID (z. B. `119133`; führende `#` und Leerzeichen werden tolerant bereinigt). Der bestehende Backend-Endpunkt `GET /api/integrations/igdb/games/{igdbId}` wird direkt ohne Backend-Änderungen wiederverwendet.
4. **Reiter-Beschriftung:** **`IGDB-Suche` | `IGDB-ID` | `Manuell`** (Standard bei aktiver IGDB-Integration bleibt `IGDB-Suche`; ohne IGDB-Konfiguration bleibt es direkt beim manuellen Formular).

---

## Betroffene Bereiche

### 1. Frontend (`hallOfGameUi`)
- **`src/components/GameFormModal.tsx`**:
  - Erweiterung von `inputMode` auf `'igdb' | 'igdb-id' | 'manual'` (wenn IGDB im Backend aktiviert ist; ist IGDB nicht aktiv, bleibt es direkt beim manuellen Formular).
  - Neuer Reiter in der Tab-Leiste (z. B. `IGDB-Suche` | `IGDB-ID` | `Manuell`).
  - Optional (je nach offener Entscheidung #2): Umschaltung zwischen Titelsuche und IGDB-ID-Suche auch im Bearbeiten-Modus (*„Daten / Cover über IGDB nachladen“*), bei vorhandener `igdbId` direkt vorausgefüllt.
- **Neue Komponente `src/components/IgdbIdLookupPanel.tsx`** (oder erweiterter Modus in `IgdbSearchPanel.tsx`):
  - Eingabefeld für die IGDB-ID (inkl. Enter-Unterstützung, Validierung auf positive Ganzzahl, Ladezustand und klare Fehlermeldungen bei `404 Not Found` / `400 Bad Request`).
  - Ruft den bereits vorhandenen Endpunkt `api.igdb.getDetails(igdbId)` auf.
  - Übergibt die geladenen `IgdbGameDetails` an das bestehende `handleApplyIgdbDetails(...)` (inkl. Cover-Vorschau, Studio-/Publisher-Matching & Auto-Anlage, Plattform-Vorschlägen und Genre-Übernahme).

### 2. Backend (`hallOfGameApi`) & Schnittstellen
- **Bei rein numerischer IGDB-ID keine Backend-Änderungen erforderlich:**
  - `GET /api/integrations/igdb/games/{igdbId:long}` existiert bereits, validiert `igdbId > 0`, ruft alle IGDB-Details inkl. Stammdaten-Matching ab und liefert bei unbekannter ID `404 Not Found` (`ProblemDetails`).
- *(Nur falls Entscheidung #3 zusätzlich IGDB-URLs/Slugs wünscht: kleiner neuer Endpunkt bzw. Query-Support für `slug` im `IgdbService` & `IntegrationsController`.)*

### 3. Dokumentation (`docs/`)
- Falls reine Frontend-Erweiterung: Prüfung von `docs/architecture/overview.md` (keine API-Änderung nötig).
- Falls Backend um Slug-Abfrage erweitert wird: Aktualisierung von `docs/api/endpoints.md`.

---

## Offene Fragen / Entscheidungen

Keine – alle Anforderungen und Detailentscheidungen sind vollständig geklärt. Der Plan ist bereit zur Umsetzung.

---

## Umsetzungsschritte (Checkliste)

- [x] Offene Punkte mit dem Nutzer klären und im Plan festhalten
- [x] `IgdbIdLookupPanel.tsx` (Eingabe mit `#`/Whitespace-Bereinigung, Validierung, Fehler-/Ladezustände, Vorschau-Karte mit Cover/Titel/Jahr/Plattformen/Studio/Publisher + „Übernehmen“-Button via `api.igdb.getDetails`) erstellen
- [x] Neuen Reiter `IGDB-ID` in `GameFormModal.tsx` (Tab-Leiste `IGDB-Suche` | `IGDB-ID` | `Manuell` im Erstellen-Modus sowie Umschaltung inkl. vorausgefüllter `igdbId` im Bearbeiten-Modus) integrieren
- [x] Frontend verifizieren (`pnpm lint`, `pnpm build`)
- [x] Dokumentation prüfen (keine API-Änderung erforderlich; ggf. `docs/architecture/overview.md` abgleichen)
