# Lokales Setup & Entwicklung – Hall of Game

## Voraussetzungen
- **.NET 11 SDK** (`11.0.100+`)
- **Node.js** (`22+` / `26+`) mit **pnpm** (`10+` / `12+`)
- **PostgreSQL** (`15+` / `17+`) für den Anwendungsbetrieb
- **Docker** (z. B. Docker Desktop oder OrbStack) für die automatisierten `Testcontainers.PostgreSql`-Integrationstests

---

## 1. Backend (`hallOfGameApi`) konfigurieren & starten

### Datenbank-Verbindung & Schema
Die Anwendung erwartet eine PostgreSQL-Datenbank und verwaltet alle Tabellen sowie `__EFMigrationsHistory` im Schema **`"hallOfGame"`**.

Lokal in der Entwicklungsumgebung wird der Connection-String über **ASP.NET Core User Secrets** unter dem Schlüssel `ConnectionStrings:DefaultConnection` gelesen:

```bash
cd hallOfGameApi
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5432;Database=DEINE_DB;Username=DEIN_USER;Password=DEIN_PASSWORT"
```

Alternativ (z. B. auf Servern oder in Containern) kann der Connection-String über die Umgebungsvariable `ConnectionStrings__DefaultConnection` übergeben werden (siehe `hallOfGameApi/.env.example`).

### CORS-Konfiguration
Erlaubte Frontend-Origins werden in `hallOfGameApi/appsettings.json` unter `Cors:AllowedOrigins` (Standard: `http://localhost:5173`) oder per Umgebungsvariable `Cors__AllowedOrigins__0` konfiguriert.

### Optional: IGDB-Spieleimport (Twitch OAuth2) einrichten
Für den automatischen Spieleimport wird eine eigene (kostenlose) App in der [Twitch Developer Console](https://dev.twitch.tv/console/apps) angelegt (`Client ID` und `Client Secret`). Ohne diese Zugangsdaten startet die Anwendung normal mit dem manuellen Spielformular als Standard.

Lokal werden die Zugangsdaten über **ASP.NET Core User Secrets** hinterlegt:
```bash
cd hallOfGameApi
dotnet user-secrets set "Igdb:ClientId" "<DEINE_TWITCH_CLIENT_ID>"
dotnet user-secrets set "Igdb:ClientSecret" "<DEIN_TWITCH_CLIENT_SECRET>"
```
Alternativ können die Umgebungsvariablen `Igdb__ClientId` und `Igdb__ClientSecret` gesetzt werden (siehe `hallOfGameApi/.env.example`).

### EF Core Migrationen manuell ausführen
Im Projekt ist `dotnet-ef` (`11.0.0`) als lokales .NET-Tool hinterlegt:

```bash
cd hallOfGameApi
dotnet tool restore
dotnet tool run dotnet-ef database update
```

Bei Schema-Änderungen kann eine neue Migration angelegt werden mit:
```bash
dotnet tool run dotnet-ef migrations add <MigrationsName> -o Data/Migrations
```

### API starten
```bash
cd hallOfGameApi
dotnet run
```
Die API lauscht standardmäßig unter `http://localhost:5119` (Basis-Pfad `http://localhost:5119/api`).

### PostgreSQL-Integrationstests ausführen
```bash
cd hallOfGameApi
dotnet test Tests/hallOfGameApi.Tests.csproj
```
- Standardmäßig startet `Testcontainers.PostgreSql` automatisch einen kurzlebigen `postgres:17-alpine` Docker-Container.
- Optional kann stattdessen über `TEST_POSTGRES_CONNECTION_STRING` eine dedizierte PostgreSQL-Testdatenbank angegeben werden.

---

## 2. Frontend (`hallOfGameUi`) konfigurieren & starten

### Umgebungsvariablen (`.env`)
Lege in `hallOfGameUi/.env` (Kopiervorlage: `hallOfGameUi/.env.example`) die URL zur API fest:

```ini
VITE_API_BASE_URL=http://localhost:5119/api
```

### Pakete installieren & Entwicklungsserver starten
```bash
cd hallOfGameUi
pnpm install
pnpm dev
```
Das Frontend ist anschließend unter `http://localhost:5173` erreichbar.

### Lint & Production-Build prüfen
```bash
cd hallOfGameUi
pnpm lint
pnpm build
```
