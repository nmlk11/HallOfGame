# Plan: Hall of Game – Web-Anwendung (MVP)

## Ziel & Kontext

Es soll die Full-Stack-Webanwendung **Hall of Game** umgesetzt werden, mit der gespielte sowie geplante Videospiele zentral verwaltet und auf einem Zeitstrahl dargestellt werden.

Kernprinzip der Datenhaltung:
- **Gemeinsame Rohdatentabelle (`Games`)**: Sowohl die **Timeline** als auch der **Backlog (Wunschliste)**, die **Hall of Fame (Top 3)** und die **Admin-Übersicht** greifen auf **dieselbe Datenbanktabelle `Games`** zu.
- **Datumsregeln (`StartDate` & `EndDate`)**: Da sich Backlog und Timeline dieselbe `Games`-Tabelle teilen, sind `StartDate` (`DateOnly?` / `date NULL`) und `EndDate` (`DateOnly?` / `date NULL`) als Tabellenspalten nullable. Im Status `Backlog` bleiben sie leer/optional; **ab Status `Laufend` (`Status >= Running`) ist `StartDate` ein fachliches Pflichtfeld** (geprüft im `GameService`, per DB-Check-Constraint `"Status" = 0 OR "StartDate" IS NOT NULL` sowie im UI-Formular). `EndDate` bleibt durchgängig optional; sofern gesetzt, gilt `EndDate >= StartDate`.
- **Strikte Filterung der Timeline**: Auf dem Zeitstrahl werden ausschließlich Spiele angezeigt, die **mindestens den Status `Laufend`** besitzen (`Status != Backlog`, d. h. `Running`, `Paused`, `Dropped`, `Story`, `HundredPercent`). Spiele mit `Status == Backlog` tauchen in der Timeline **nicht** auf.
- **Nahtlose Überführung Backlog → Timeline**: Ein Spiel im Backlog wird ohne Tabellenwechsel oder Kopieren allein durch Aktualisierung desselben `Games`-Datensatzes (Statuswechsel ab `Running` + Pflichtangabe von `StartDate` sowie optional `EndDate` und `PlatformId`) direkt in die Timeline überführt.

---

## Betroffene Bereiche

### 1. Backend (`hallOfGameApi` – .NET 11, EF Core 11 Code First, PostgreSQL)
- **Projekt & Konfiguration**:
  - Erweiterung von `hallOfGameApi.csproj` (`net11.0`, unter Beibehaltung der bestehenden `<UserSecretsId>`) um `Npgsql.EntityFrameworkCore.PostgreSQL` (`11.0.0`) und `Microsoft.EntityFrameworkCore.Design` (`11.0.0`).
  - Lokales CLI-Tool-Manifest `.config/dotnet-tools.json` mit `dotnet-ef` (`11.0.0`) für manuelle Code-First-Migrationen.
  - Laden des PostgreSQL-Connection-Strings lokal über **ASP.NET Core User Secrets** (bzw. in anderen Umgebungen per Umgebungsvariablen / `appsettings`, dokumentiert in `.env.example`) sowie Konfiguration erlaubter Frontend-Origins (`Cors:AllowedOrigins`).
- **Datenmodell & Datenbank-Schema (`Entities/` & `Data/AppDbContext.cs`)**:
  - **PostgreSQL-Schema `hallOfGame`**: Alle Tabellen (`Games`, `Platforms`, `Companies`) sowie die EF-Core-Migrationshistorie (`__EFMigrationsHistory`) werden im Schema `hallOfGame` geführt (`modelBuilder.HasDefaultSchema("hallOfGame")` + `npgsql.MigrationsHistoryTable("__EFMigrationsHistory", "hallOfGame")`).
  - `Game` (Rohdatentabelle `Games`):
    - `Id` (`int`, PK)
    - `Title` (`string`, Pflichtfeld, max. 200)
    - `Status` (`GameStatus`: `0 = Backlog`, `1 = Running` [*Laufend*], `2 = Paused` [*Pausiert*], `3 = Dropped` [*Abgebrochen*], `4 = Story`, `5 = HundredPercent` [*100%*])
    - `StartDate` (`DateOnly?`, in DB nullable für `Backlog`; **Pflichtfeld sobald `Status >= Running`**)
    - `EndDate` (`DateOnly?`, **durchgängig optional / nullable**; falls gesetzt `>= StartDate`)
    - `PlatformId` (`int?`, optionaler FK auf `Platforms`, `DeleteBehavior.Restrict`)
    - `StudioId` (`int?`, optionaler FK auf `Companies`, `DeleteBehavior.Restrict`)
    - `PublisherId` (`int?`, optionaler FK auf `Companies`, `DeleteBehavior.Restrict`)
    - `ReleaseYear` (`int?`), `Genre` (`string?`), `CoverImageUrl` (`string?`), `PlaytimeHours` (`decimal?`), `Rating` (`int?`, 1–10), `Notes` (`string?`)
    - `HallOfFameRank` (`int?`, Werte `1..3`, gefilterter Unique-Index für `IS NOT NULL`)
    - `CreatedAtUtc`, `UpdatedAtUtc` (`DateTime`)
  - `Platform` (Stammdatentabelle `Platforms`): `Id`, `Name` (Unique), `Manufacturer` (*Hersteller*), `Abbreviation` (*Kürzel*).
  - `Company` (Stammdatentabelle `Companies`): `Id`, `Name` (Unique), `IsStudio` (`bool`), `IsPublisher` (`bool`), `Country` (`string?`).
- **Schichtenarchitektur (`Dtos/`, `Services/`, `Controllers/`)**:
  - Controller kommunizieren ausschließlich über DTOs mit den Services (`IGameService`, `IHallOfFameService`, `IPlatformService`, `ICompanyService`).
  - `GameService` kapselt die Scope-Filterung auf der gemeinsamen `Games`-Tabelle (`scope=timeline` → `Status >= Running`, schließt `Backlog` strikt aus; `scope=backlog` → `Status == Backlog`; `scope=all` → alle Einträge für Admin), die Pflichtfeld-Prüfung (`StartDate != null` sobald `Status >= Running`), die Zeitraum-Prüfung (`EndDate >= StartDate`, falls `EndDate` gesetzt) sowie das Zurücksetzen von `HallOfFameRank`, falls ein Spiel zurück in `Backlog` gesetzt wird.
  - `HallOfFameService` verwaltet die Plätze 1–3 atomar (nur Spiele mit `Status >= Running` zulässig).
  - Globale Fehlerbehandlung über `ProblemDetails` (`400`, `404`, `409`).
- **Automatisierte PostgreSQL-Integrationstests (`hallOfGameApi/Tests/`)**:
  - xUnit-Tests gegen eine **echte PostgreSQL-Datenbank** via `Testcontainers.PostgreSql` (startet bei `dotnet test` automatisch einen isolierten `postgres:17-alpine`-Container; optional per Umgebungsvariable `TEST_POSTGRES_CONNECTION_STRING` auf eine bestehende Test-DB umleitbar).
  - Führt echte EF-Core-Migrationen (`Database.MigrateAsync()`, inkl. Anlage des Schemas `hallOfGame`) aus, leert Tabellen zwischen Tests via `TRUNCATE TABLE "hallOfGame"."Games", "hallOfGame"."Platforms", "hallOfGame"."Companies" RESTART IDENTITY CASCADE` und prüft gezielt PostgreSQL-Spezifika: gefilterter Unique-Index auf `HallOfFameRank`, Check-Constraints (`StartDate`-Pflicht ab `Running`, `EndDate >= StartDate`), Npgsql-Datentypen (`date`, `timestamptz` UTC, `numeric(7,1)`), `ILike`-Suche, Ausschluss von `Backlog` aus der Timeline, Überführung Backlog → Timeline und FK-Löschschutz (`Restrict`).

### 2. Frontend (`hallOfGameUI` – React 19, TypeScript, Vite, Tailwind CSS v4, DaisyUI v5)
- **Basis & Konfiguration**:
  - Nutzung des bestehenden Vite-Projekts unter `hallOfGameUI/`.
  - Installation und Einrichtung von `tailwindcss`, `@tailwindcss/vite`, `daisyui`, `react-router-dom` und `lucide-react`.
  - Konfiguration der API-Basis-URL über `hallOfGameUI/.env` bzw. `hallOfGameUI/.env.example` (`VITE_API_BASE_URL=http://localhost:5119/api`).
- **Ansichten & Komponenten**:
  - **Navigation (`Navbar.tsx`)**: Links zu *Zeitstrahl*, *Hall of Fame*, *Backlog* und *Admin* inkl. DaisyUI-Theme-Umschalter.
  - **Zeitstrahl (`TimelinePage.tsx`)**: Lädt `scope=timeline` (keine Backlog-Spiele!), zeigt Statistiken, Filter (Status, Plattform, Suche, Sortierung), Button *„+ Spiel hinzufügen“* (Vorbelegung `Status = Laufend` und heutiges `StartDate`) und rendert die Einträge chronologisch nach `StartDate` als vertikalen DaisyUI-Zeitstrahl (mit `StartDate – EndDate` bzw. *„seit StartDate“* bei offenem `EndDate`).
  - **Backlog / Wunschliste (`BacklogPage.tsx`)**: Lädt `scope=backlog`, bietet Suche/Filter, Button *„+ Spiel hinzufügen“* (Vorbelegung `Status = Backlog`, ohne Start-/Enddatum) sowie pro Karte den Button *„In Timeline übernehmen“*.
  - **Überführungs-Dialog (`PromoteToTimelineModal.tsx`)**: Aktualisiert ein Backlog-Spiel direkt in die Timeline (Statusauswahl ab *Laufend*, Pflichtfeld `StartDate` mit Vorauswahl *heute*, optionales `EndDate`, Plattformauswahl).
  - **Spiel-Modal (`GameFormModal.tsx`)**: Einheitliches Create-/Edit-Modal für Timeline, Backlog und Admin: blendet `StartDate` ab `Status >= Running` als Pflichtfeld ein (im `Backlog` optional/ausgeblendet) und bietet Inline-Schnellanlage (`+ Neu`) für Plattformen und Studios/Publisher.
  - **Hall of Fame (`HallOfFamePage.tsx`)**: Podium-Ansicht für Platz 1 (Gold), Platz 2 (Silber) und Platz 3 (Bronze) mit direkter Zuweisung aus den Timeline-Spielen.
  - **Admin-Übersicht (`AdminPage.tsx`)**: Tab-Ansicht zur Verwaltung aller Spiele (`scope=all`, Bearbeiten & Löschen) sowie der Stammdaten-Tabellen *Plattformen* und *Studios & Publisher*.

### 3. Schnittstellen & Dokumentation (`docs/`)
- **API-Endpunkte** (zentral zu dokumentieren in `docs/api/`):
  - `GET /api/games?scope=timeline|backlog|all&status=...&platformId=...&search=...&sortOrder=desc|asc`
  - `GET /api/games/{id}`
  - `POST /api/games`
  - `PUT /api/games/{id}`
  - `PATCH /api/games/{id}/promote`
  - `DELETE /api/games/{id}`
  - `GET /api/hall-of-fame` & `PUT /api/hall-of-fame/{rank}` (`rank` in `1..3`)
  - `GET | POST | PUT | DELETE /api/platforms`
  - `GET | POST | PUT | DELETE /api/companies` (`?role=studio|publisher`)
- **Projektdokumentation** (gemäß Dokumentations-Regel):
  - `docs/api/`: Endpunkte, DTO-Payloads, Query-Filter und Fehlercodes.
  - `docs/architecture/`: Schichtenaufbau, ER-Datenmodell der gemeinsamen `Games`-Tabelle + Stammdaten sowie Status-/Datenfluss zwischen Backlog, Timeline und Hall of Fame.
  - `docs/setup/`: Umgebungsvariablen (`.env` / `appsettings`), PostgreSQL-Anbindung, manuelle EF-Core-Migrationsbefehle und Start von Backend & Frontend.

---

## Offene Fragen / Entscheidungen

1. **Startdatum bei Timeline-Spielen (`Status >= Running`) – *Entschieden***:
   - In der gemeinsamen Datenbanktabelle `Games` ist `StartDate` (`date NULL`) technisch nullable, damit Backlog-Spiele ohne Datum gespeichert werden können.
   - **Ab Status `Laufend` (`Status >= Running`) ist `StartDate` ein Pflichtfeld** (validiert im `GameService`, abgesichert per DB-Check-Constraint `"Status" = 0 OR "StartDate" IS NOT NULL` und als Pflichtfeld im Frontend-Modal markiert). `EndDate` bleibt optional.
2. **PostgreSQL-Testdatenbank – *Entschieden***:
   - Statt SQLite kommt `Testcontainers.PostgreSql` zum Einsatz (automatischer Docker-Container bei `dotnet test`, optional per `TEST_POSTGRES_CONNECTION_STRING` überschreibbar), damit Migrationen, Partial Unique Index, Check-Constraints und Npgsql-Typkonvertierungen realitätsnah gegen PostgreSQL getestet werden.
3. **User Secrets & PostgreSQL-Schema `hallOfGame` – *Entschieden***:
   - **Key-Name in User Secrets**: `ConnectionStrings:DefaultConnection` (`builder.Configuration.GetConnectionString("DefaultConnection")`).
   - **Schreibweise des Schemas in PostgreSQL**: Exakt `"hallOfGame"` (`HasDefaultSchema("hallOfGame")` sowie `MigrationsHistoryTable("__EFMigrationsHistory", "hallOfGame")`).
4. **Frontend-Verzeichnis (`hallOfGameUI`) – *Entschieden***:
   - Im Repository existiert bereits das Vite-React-Projekt unter `hallOfGameUI/` (passend zu den Projektregeln). Der Plan nutzt daher direkt `hallOfGameUI/` statt einen neuen Ordner anzulegen. *(Hinweis: Falls für Terminal-Befehle wie `npm install` in `hallOfGameUI/` eine Berechtigungsfreigabe nötig ist, fragt die Ausführung gezielt danach.)*

---

## Umsetzungsschritte (Checkliste)

### Phase 1: Backend – Datenbank & Code-First-Modell (`hallOfGameApi`)
- [x] NuGet-Pakete `Npgsql.EntityFrameworkCore.PostgreSQL` (`11.0.0`) und `Microsoft.EntityFrameworkCore.Design` (`11.0.0`) in `hallOfGameApi.csproj` einbinden (bestehende `<UserSecretsId>` erhalten!) sowie lokales Tool-Manifest für `dotnet-ef` (`11.0.0`) anlegen.
- [x] `appsettings.json`, `appsettings.Development.json` und `hallOfGameApi/.env.example` für User-Secrets-/Env-basierte PostgreSQL-Anbindung und CORS-Origins konfigurieren.
- [x] Entities `GameStatus`, `Platform`, `Company` und `Game` (mit nullable `StartDate?` für Backlog, Pflicht ab `Running`, sowie optionalem `EndDate?` und `PlatformId?` in der gemeinsamen `Games`-Tabelle) erstellen.
- [x] `AppDbContext` mit Default-Schema `hallOfGame` (`HasDefaultSchema` + `MigrationsHistoryTable` im selben Schema), Indizes, Check-Constraints (`HallOfFameRank` 1–3, `"Status" = 0 OR "StartDate" IS NOT NULL`, `"EndDate" >= "StartDate"`) und Relationen (`DeleteBehavior.Restrict`) implementieren.
- [x] Initiale EF-Core-Migration (`InitialCreate`) per CLI generieren.

### Phase 2: Backend – DTOs, Services, Controller & Tests (`hallOfGameApi`)
- [x] DTOs für `Games` (inkl. `PromoteToTimelineDto` & `GameFilterDto`), `HallOfFame`, `Platforms` und `Companies` erstellen.
- [x] Domain-Exceptions und `ProblemDetails`-Exception-Handler implementieren.
- [x] Services (`GameService`, `HallOfFameService`, `PlatformService`, `CompanyService`) implementieren – inkl. striktem Ausschluss von `Backlog`-Spielen bei `scope=timeline` und Pflichtprüfung auf `StartDate` ab Status `Running`.
- [x] REST-Controller (`GamesController`, `HallOfFameController`, `PlatformsController`, `CompaniesController`) und Dependency Injection in `Program.cs` einrichten.
- [x] Automatisierte xUnit-Integrationstests mit `Testcontainers.PostgreSql` (inkl. `PostgresDatabaseFixture`, echten EF-Migrationen & optionalem `TEST_POSTGRES_CONNECTION_STRING`-Override) unter `hallOfGameApi/Tests/` anlegen und erfolgreich gegen PostgreSQL ausführen (`dotnet test`).

### Phase 3: Frontend – Setup & Gemeinsame Bausteine (`hallOfGameUI`)
- [x] `tailwindcss`, `@tailwindcss/vite`, `daisyui`, `react-router-dom` und `lucide-react` in `hallOfGameUI` installieren und konfigurieren.
- [x] `hallOfGameUI/.env` und `hallOfGameUI/.env.example` (`VITE_API_BASE_URL`) anlegen.
- [x] TypeScript-Typen (`src/types/models.ts`) und zentralen API-Client (`src/api/client.ts`) erstellen.
- [x] App-Layout mit `Navbar.tsx` und Routing (`/`, `/hall-of-fame`, `/backlog`, `/admin`) aufbauen.
- [x] Wiederverwendbares `GameFormModal.tsx` (inkl. Schnell-Anlage für Plattformen/Firmen, Pflichtfeld `StartDate` ab Status *Laufend*, optionalem `EndDate`) sowie `PromoteToTimelineModal.tsx` implementieren.

### Phase 4: Frontend – Seiten & Workflows (`hallOfGameUI`)
- [ ] `TimelinePage.tsx` umsetzen (DaisyUI-Zeitstrahl nur für Spiele ab Status *Laufend*, Filterleiste, Statistik-Header, *„+ Spiel hinzufügen“*).
- [ ] `BacklogPage.tsx` umsetzen (Wunschliste für `Status == Backlog`, *„+ Spiel hinzufügen“*, direkter Button *„In Timeline übernehmen“*).
- [ ] `HallOfFamePage.tsx` umsetzen (Podium für Platz 1–3, Auswahl-Modal für Timeline-Spiele, Platz freigeben/tauschen).
- [ ] `AdminPage.tsx` umsetzen (Tabs für *Alle Spiele*, *Plattformen* und *Studios & Publisher* inkl. Bearbeiten- und Löschen-Dialogen).
- [ ] Frontend-Typecheck und Production-Build prüfen (`npm run build` & `npm run lint`).

### Phase 5: Dokumentation (`docs/`)
- [ ] `docs/architecture/overview.md` erstellen (Schichtenarchitektur, gemeinsames `Games`-Datenmodell, Status-Übergänge Backlog → Timeline → Hall of Fame).
- [ ] `docs/api/endpoints.md` erstellen (vollständige Schnittstellendokumentation zwischen `hallOfGameUI` und `hallOfGameApi`).
- [ ] `docs/setup/local-development.md` sowie bei Bedarf `README.md`-Verweise erstellen/aktualisieren (PostgreSQL-Konfiguration, `.env`-Variablen, manuelle EF-Migrationen, Startbefehle).
