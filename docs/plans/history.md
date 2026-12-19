# Historie abgeschlossener Pläne – Hall of Game

Diese Datei fasst alle vollständig umgesetzten Feature- und Architekturpläne chronologisch zusammen, nachdem die jeweiligen Einzeldateien aus `docs/plans/` entfernt wurden.

---

## 2026-12-05 – Hall of Game Web-Anwendung (MVP)
- **Ziel:** Full-Stack-Webanwendung zur zentralen Verwaltung gespielter und geplanter Videospiele inkl. Zeitstrahl, Backlog, Hall of Fame (Top 3) und Admin-Stammdatenverwaltung.
- **Backend (`hallOfGameApi`):**
  - .NET 11 Web API mit EF Core 11 Code First und PostgreSQL im Schema `"hallOfGame"` (inkl. `__EFMigrationsHistory`).
  - Gemeinsame Rohdatentabelle `Games` für Timeline (`Status >= Running`), Backlog (`Status == Backlog`), Hall of Fame (`HallOfFameRank` 1–3 mit gefiltertem Unique-Index) und Admin; `StartDate` ist ab `Status >= Running` Pflichtfeld (Service-Validierung + DB-Check-Constraint), `EndDate` optional (`EndDate >= StartDate`).
  - Stammdatentabellen `Platforms` und `Companies` (`IsStudio`/`IsPublisher`), strikte Controller-DTO-Service-Trennung, zentrale `ProblemDetails`-Fehlerbehandlung sowie xUnit-Integrationstests mit `Testcontainers.PostgreSql`.
- **Frontend (`hallOfGameUi`):**
  - React 19, TypeScript, Vite, Tailwind CSS v4, DaisyUI v5 (`night` & `winter`), `react-router-dom`, `lucide-react`.
  - Ansichten: `TimelinePage`, `BacklogPage` (inkl. `PromoteToTimelineModal`), `HallOfFamePage`, `AdminPage` sowie gemeinsames `GameFormModal` mit Inline-Schnellanlage für Plattformen/Firmen.
- **Dokumentation:** Initiale Anlage von `docs/architecture/overview.md`, `docs/api/endpoints.md` und `docs/setup/local-development.md`.

---

## 2026-12-07 – GitHub-Release-Pipeline (GHCR) & K3s/OpenShift-Deployment
- **Ziel:** Automatisiertes All-in-One-Container-Image bei Versionstags (`v*`) in der GitHub Container Registry (`ghcr.io`) inkl. Kubernetes-/K3s-/OpenShift-Deployment.
- **Backend & Container:**
  - Health-Endpoints `/health/live` (Liveness) und `/health/ready` (Readiness inkl. PostgreSQL-Check), optionales `Database__AutoMigrate`, Static-File-Auslieferung + SPA-Fallback sowie `ForwardedHeaders` für Reverse Proxies.
  - Multi-Stage-`Dockerfile` (All-in-One: Vite-UI in `wwwroot/` + .NET-11-API, Port `8080`, Non-Root / OpenShift-kompatibel) und `.dockerignore`.
- **CI/CD & Cluster:**
  - GitHub-Actions-Workflow `.github/workflows/release-image.yml` mit `verify`-Gate (`dotnet test`, `pnpm lint`, `pnpm build`) und Multi-Arch-Push (`linux/amd64`, `linux/arm64`) nach `ghcr.io`.
  - K3s-/Kubernetes-Manifeste im Namespace `hall-of-game` (`k8s/`, lokal gitignored) sowie Betriebsdokumentation in `docs/setup/k3s-deployment.md`.

---

## 2026-12-09 – Dynamische horizontale Gaming-Timeline (`/timeline`)
- **Ziel:** Visuelle, zoombare horizontale Zeitstrahl-Ansicht (Zelda-Timeline-Stil) als neue Startseite unter `/timeline` (Weiterleitung `/` → `/timeline`); bestehende vertikale Chronik inkl. Verwaltung wanderte nach `/dashboard`.
- **Frontend (`hallOfGameUi`):**
  - Full-Width-Layout für `HorizontalTimelinePage` mit Auto-Fit-Zoom (`0.6x`–`1.5x`), Drag-to-Pan, horizontalem Mausrad-Scroll, Status-/Plattform-Filter, Jahres-Quickjump und *„Aktuell“*-Button.
  - `HorizontalTimelineCanvas` (geschwungene SVG-Zeitlinie, Jahres-Marker, alternierende Spiel-Karten) und reines Lese-Modal `GameDetailModal`.
- **Backend:** Keine Änderungen erforderlich (Nutzung von `GET /api/games?scope=timeline&sortOrder=asc`).

---

## 2026-12-11 – IGDB API v4 Spieleimport (Twitch OAuth2) & Cover-Blob-Speicherung
- **Ziel:** Automatischer Spieleimport über die IGDB API v4 (pro Betreiber optional über eigene Twitch-OAuth2-Credentials konfigurierbar) sowie serverseitige Cover-Speicherung als DB-Blob (`bytea`).
- **Backend (`hallOfGameApi`):**
  - Neue 1:1-Tabelle `"hallOfGame"."GameCovers"` (`bytea`, `ContentType`, `UpdatedAtUtc`) und `Game.IgdbId` per EF-Core-Migration.
  - `IgdbTokenService` (Singleton, OAuth2 Client Credentials mit Caching, proaktivem Refresh & 401-Retry), `IgdbService` (Apicalypse-Suche & Detailabruf inkl. Stammdaten-Matching) und `CoverDownloadService` (SSRF-Schutz, Content-Type-Whitelist, 5-MB-Limit).
  - Neue Endpunkte unter `/api/integrations/igdb/{status,search,games/{igdbId}}` und `GET /api/games/{id}/cover` (mit `ETag` & `Cache-Control`); automatische Studio-/Publisher-Anlage beim Speichern; umfassende Integrationstests.
- **Frontend (`hallOfGameUi`):**
  - `IgdbSearchPanel` in `GameFormModal` (Standard bei aktivem IGDB, nahtloser Fallback auf manuelles Formular ohne Credentials, Nachladen im Bearbeiten-Modus, Cover-Vorschau, `resolveCoverUrl` in `GameVisuals`).

---

## 2026-12-19 – Import-Reiter „Per IGDB-ID suchen“
- **Ziel:** Direkte, eindeutige Spielsuche per numerischer IGDB-ID (z. B. `119133`) als dritter Reiter im `GameFormModal`.
- **Frontend (`hallOfGameUi`):**
  - Neue Komponente `IgdbIdLookupPanel` mit Eingabebereinigung (`#`/Whitespace), Validierung, Treffer-Vorschau-Karte und *„Übernehmen“*-Aktion über den bestehenden Endpunkt `GET /api/integrations/igdb/games/{igdbId}`.
  - Integration in `GameFormModal` als Tab-Leiste `IGDB-Suche | IGDB-ID | Manuell` sowie im Bearbeiten-Modus (inkl. Vorausfüllung bei gespeicherter `igdbId`).
- **Backend:** Keine Änderungen erforderlich.
