# Architektur-Übersicht – Hall of Game

## 1. Systemüberblick & Schichtenaufbau

**Hall of Game** besteht aus einer React-Single-Page-Application (`hallOfGameUi`) und einer .NET 11 REST-API (`hallOfGameApi`), die über EF Core 11 (Code First) auf eine PostgreSQL-Datenbank im Schema `"hallOfGame"` zugreift.

```mermaid
flowchart LR
    subgraph UI["Frontend (hallOfGameUi)"]
        Pages["Pages (/timeline, /dashboard, HallOfFame, Backlog, Admin)"]
        Modals["Modals (GameDetailModal, GameFormModal, PromoteToTimelineModal)"]
        Client["API Client (VITE_API_BASE_URL)"]
    end

    subgraph API["Backend (hallOfGameApi - .NET 11)"]
        Controllers["REST Controllers (DTO-basiert)"]
        Services["Services (Game, IGDB/OAuth2, CoverDownload)"]
        Db["AppDbContext (EF Core 11)"]
    end

    subgraph PG["PostgreSQL (Schema: hallOfGame)"]
        Tables[("Games / GameCovers / Platforms / Companies")]
    end

    subgraph EXT["Externe APIs (optional)"]
        IGDB["Twitch OAuth2 + IGDB API v4"]
    end

    Pages --> Modals
    Pages --> Client
    Modals --> Client
    Client -->|"JSON / HTTP"| Controllers
    Controllers --> Services
    Services --> Db
    Services -->|"OAuth2 / Apicalypse / Cover"| IGDB
    Db --> Tables
```

### Zentrale Architekturprinzipien
- **Frontend-Ansichten & Startseite**: `/` leitet auf die horizontale, zoombare Gaming-Timeline (`/timeline`, reine Lese-Darstellung über volle Viewport-Breite mit `GameDetailModal` sowie Status-/Plattform-Filter) weiter; die bestehende vertikale Chronik inkl. Spielanlage und -bearbeitung ist unter `/dashboard` erreichbar.
- **Strikte DTO-/Service-Trennung**: Controller nehmen ausschließlich DTOs entgegen und geben DTOs zurück. Der `AppDbContext` und die EF-Core-Entities werden ausschließlich in der Service-Schicht (`GameService`, `HallOfFameService`, `PlatformService`, `CompanyService`) verwendet.
- **Zentrale Fehlerbehandlung**: Fachliche Fehler (`DomainValidationException`, `EntityNotFoundException`, `DomainConflictException`) sowie Datenbank-Constraint-Konflikte werden über den `DomainExceptionHandler` einheitlich in RFC-7807-`ProblemDetails`-Antworten übersetzt.

---

## 2. Datenmodell & Gemeinsame `Games`-Tabelle

Alle Tabellen sowie die EF-Core-Migrationshistorie (`__EFMigrationsHistory`) liegen im PostgreSQL-Schema **`"hallOfGame"`**.

### Rohdatentabelle `Games`
Sowohl die **Timeline** als auch der **Backlog (Wunschliste)**, die **Hall of Fame** und die **Admin-Übersicht** arbeiten auf derselben Tabelle `"hallOfGame"."Games"`:

| Spalte | Typ | Pflicht / Constraint | Beschreibung |
| :--- | :--- | :--- | :--- |
| `Id` | `integer` | PK, Identity | Eindeutige Spiel-ID |
| `Title` | `varchar(200)` | `NOT NULL` | Spieltitel |
| `Status` | `integer` | `NOT NULL` (`0..5`) | `0=Backlog`, `1=Running`, `2=Paused`, `3=Dropped`, `4=Story`, `5=HundredPercent` |
| `StartDate` | `date` | `NULL` im Backlog, **Pflicht ab `Status >= 1`** | Startdatum (`CK_Games_StartDate_Required_When_Started`) |
| `EndDate` | `date` | `NULL` erlaubt | Optionales Enddatum (`EndDate >= StartDate`) |
| `PlatformId` | `integer` | `NULL` erlaubt, FK (`RESTRICT`) | Gespielte bzw. geplante Plattform |
| `StudioId` | `integer` | `NULL` erlaubt, FK (`RESTRICT`) | Entwicklerstudio (`Company.IsStudio == true`) |
| `PublisherId` | `integer` | `NULL` erlaubt, FK (`RESTRICT`) | Publisher (`Company.IsPublisher == true`) |
| `ReleaseYear` | `integer` | `NULL` erlaubt (`1950..2100`) | Erscheinungsjahr |
| `Genre` | `varchar(100)` | `NULL` erlaubt | Genre-Bezeichnung |
| `CoverImageUrl` | `varchar(1000)` | `NULL` erlaubt | Fallback-Bild-URL für Bestandsdaten ohne DB-Blob |
| `CoverUpdatedAtUtc` | `timestamptz` | `NULL` erlaubt | Zeitstempel des gespeicherten Cover-Blobs in `GameCovers` (für Cache-Busting & ohne Blob-Join) |
| `IgdbId` | `bigint` | `NULL` erlaubt, Index | Optionale IGDB-Spiel-ID für Import & Nachladen |
| `PlaytimeHours` | `numeric(7,1)` | `NULL` erlaubt (`>= 0`) | Erfasste Spielzeit in Stunden |
| `Rating` | `integer` | `NULL` erlaubt (`1..10`) | Persönliche Bewertung |
| `Notes` | `varchar(2000)` | `NULL` erlaubt | Notizen / Fazit |
| `HallOfFameRank` | `integer` | `NULL` erlaubt, Unique Partial Index (`1..3`) | Platzierung in der Hall of Fame (nur `Status >= 1`) |
| `CreatedAtUtc` / `UpdatedAtUtc` | `timestamptz` | `NOT NULL` | Zeitstempel in UTC |

### Cover-Blob-Tabelle & Stammdatentabellen
- **`"hallOfGame"."GameCovers"`**: 1:1-Erweiterung zu `Games` (`GameId` PK/FK mit `ON DELETE CASCADE`, `Data` `bytea`, `ContentType` `varchar(100)`, `UpdatedAtUtc` `timestamptz`). Durch die Auslagerung bleiben Listenabfragen (`GET /api/games`) frei von Binärdaten; Auslieferung erfolgt über `GET /api/games/{id}/cover` mit `ETag` und `Cache-Control`.
- **`"hallOfGame"."Platforms"`**: `Id`, `Name` (Unique), `Manufacturer` (*Hersteller*), `Abbreviation` (*Kürzel*).
- **`"hallOfGame"."Companies"`**: `Id`, `Name` (Unique), `IsStudio` (`bool`), `IsPublisher` (`bool`), `Country`. Durch die beiden Rollen-Flags müssen Unternehmen, die gleichzeitig entwickeln und publishen (z. B. *Nintendo*, *Valve*, *Larian Studios*), nicht doppelt angelegt werden.

### IGDB-Import & sicherer Cover-Download
- **`IgdbTokenService` (Singleton)**: Bezieht OAuth2-App-Tokens über Twitch (`grant_type=client_credentials`), cached sie thread-sicher (`SemaphoreSlim`) und erneuert sie proaktiv vor Ablauf sowie automatisch bei `401 Unauthorized`.
- **`IgdbService`**: Führt Apicalypse-Suchen und Detailabrufe gegen `api.igdb.com/v4` aus und gleicht Studios, Publisher und Plattformen case-insensitive mit den lokalen Stammdaten ab.
- **`CoverDownloadService`**: Lädt Cover-Art sowohl von IGDB (`t_cover_big_2x`) als auch von manuell eingegebenen URLs herunter, prüft Ziel-IPs gegen interne/private Netzwerke (SSRF-Schutz inkl. Redirect-Prüfung), Content-Type-Whitelist und 5-MB-Größenlimit.

---

## 3. Datenfluss & Status-Übergänge

1. **Backlog → Timeline**:
   - Im Backlog angelegte Spiele besitzen `Status = Backlog (0)` und benötigen weder `StartDate` noch `EndDate`.
   - In der Timeline-Abfrage (`scope=timeline`) werden ausschließlich Einträge mit `Status >= Running (1)` geladen; Backlog-Einträge sind dort strikt ausgeschlossen.
   - Beim Überführen aus dem Backlog wird **derselbe Datensatz** aktualisiert (`Status >= Running` + Pflichtangabe `StartDate`), sodass keine Daten kopiert oder gelöscht werden müssen.
2. **Hall of Fame (Top 3)**:
   - Nur Spiele ab Status `Running` können einen der Ränge `1`, `2` oder `3` erhalten.
   - Rangwechsel (z. B. Platz 2 → Platz 1) laufen innerhalb einer DB-Transaktion ab, um Kollisionen mit dem gefilterten Unique-Index `IX_Games_HallOfFameRank` auszuschließen.
   - Wird ein Spiel nachträglich wieder in den Status `Backlog` zurückgesetzt, wird `HallOfFameRank` automatisch geleert.

---

## 4. Testarchitektur

Die Integrationstests unter `hallOfGameApi/Tests/` nutzen **`Testcontainers.PostgreSql`** (`postgres:17-alpine`, optional überschreibbar via `TEST_POSTGRES_CONNECTION_STRING`), wenden die echten EF-Core-Migrationen (`Database.MigrateAsync()`) auf das Schema `"hallOfGame"` an und prüfen sowohl Service-Regeln als auch PostgreSQL-Spezifika (Check-Constraints, Partial Unique Index, `numeric(7,1)`, `ILike`, `Restrict`-Fremdschlüssel), die Health-Checks (`/health/live`, `/health/ready`) sowie den HTTP-End-to-End-Fluss über `WebApplicationFactory<Program>`.

---

## 5. Container- & Cluster-Betrieb (K3s / OpenShift)

Für das Produktiv-Deployment werden Frontend und Backend über das Multi-Stage-`Dockerfile` im Repository-Root in **einem All-in-One-Image** (`ghcr.io/nmlk11/hallofgame`) gebündelt:
- **Static Files & SPA-Fallback**: Das mit `VITE_API_BASE_URL=/api` gebaute Frontend liegt in `/app/wwwroot`. `hallOfGameApi` liefert statische Assets direkt aus und routet unbekannte Frontend-Pfade auf `index.html`, während `/api/*` und `/health/*` strikt getrennt bleiben.
- **Reverse-Proxy & Non-Root**: `UseForwardedHeaders()` unterstützt den Betrieb hinter K3s-Traefik oder OpenShift-Routern; der Container läuft als Non-Root-User auf Port `8080` mit gruppenlesbaren Dateirechten (OpenShift Arbitrary-UID-kompatibel).
- **Datenbank-Anbindung & Auto-Migration**: Die externe PostgreSQL-Datenbank wird über `ConnectionStrings__DefaultConnection` (K8s-Secret) angebunden. Über `Database__AutoMigrate=true` werden ausstehende EF-Core-Migrationen beim Pod-Start automatisch angewendet.
- **Health-Probes**: `/health/live` (Startup/Liveness) und `/health/ready` (Readiness inkl. PostgreSQL-Verbindungsprüfung) steuern Rolling Updates im Cluster.
