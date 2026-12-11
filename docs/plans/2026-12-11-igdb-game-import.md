# Plan: Automatischer Spieleimport über die IGDB API (Twitch OAuth2) & Cover-Blob-Speicherung

## Ziel & Kontext

**Hall of Game** wird um einen **automatischen Spieleimport über die IGDB API v4 (`api.igdb.com/v4`)** (authentifiziert per **Twitch OAuth2 Client Credentials Flow**) erweitert:
- Jeder Betreiber, der die Anwendung selbst deployt, hinterlegt seine eigenen Twitch-/IGDB-Zugangsdaten (`ClientId` + `ClientSecret`).
- Sind gültige IGDB-Zugangsdaten im Backend konfiguriert, startet der Dialog *„Neues Spiel anlegen“* standardmäßig im **IGDB-Import-Modus** mit Suchfeld.
- Über die Suche wird der Spieletitel abgefragt; nach Auswahl eines Treffers werden Metadaten (Titel, Erscheinungsjahr, Genres, Studio, Publisher, Plattform-Vorschläge, Cover-Vorschau, `IgdbId`) direkt in das Formular übernommen.
- **Cover Art als DB-Blob (`bytea`):** Sowohl per IGDB importierte Cover (skalierte Portrait-Variante `t_cover_big_2x`, 528×748 px) als auch manuell eingegebene Cover-URLs werden serverseitig heruntergeladen und als Blob in PostgreSQL gespeichert.
- Auch im **Bearbeiten-Modus** bestehender Spiele können Daten und Cover gezielt über IGDB nachgeladen werden.
- Sind keine IGDB-Zugangsdaten konfiguriert, fällt das Anlegen-Modal nahtlos auf das manuelle Formular als Standard zurück.

### Festgelegte Entscheidungen
1. **API & Auth**: **IGDB API v4** über **Twitch OAuth2 (`grant_type=client_credentials`)** mit automatischem In-Memory-Token-Caching, proaktivem Refresh vor Ablauf und 401-Retry.
2. **Stammdaten beim Import (Option A)**:
   - Vorhandene `Companies` (Studio/Publisher) werden case-insensitive gematcht. Noch nicht vorhandene Studios/Publisher werden im Formular kenntlich gemacht und beim Speichern automatisch in `Companies` (mit passendem `IsStudio`/`IsPublisher`-Flag) angelegt.
   - Vorhandene `Platforms` werden gematcht; die von IGDB gelieferten Plattformen werden als schnelle Auswahl / Schnell-Anlage angeboten.
3. **Import-Flow (Option A)**: Treffer auswählen → Formular wird mit IGDB-Daten vorausgefüllt → persönliche Daten (Status, Start-/Enddatum, Plattform, Spielzeit, Bewertung, Notizen) ergänzen → speichern.
4. **Cover-Art-Blobs**:
   - IGDB-Cover werden in der skalierten Portrait-Auflösung **`t_cover_big_2x`** (528×748 px, ~50–120 KB – scharf auch auf HiDPI-Displays, geringer DB-Footprint) heruntergeladen und in `GameCovers` gespeichert.
   - **Manuell eingetragene Cover-URLs** werden beim Speichern ebenfalls serverseitig (mit SSRF-Schutz, Größen- & Content-Type-Limit) heruntergeladen und als Blob in `GameCovers` gespeichert.
   - Bestehende Spiele mit `CoverImageUrl` behalten diese als Fallback, bis sie bearbeitet/aktualisiert werden.
5. **IGDB-ID & Nachladen**: `IgdbId` (`int?`) wird am `Game` gespeichert. Im Bearbeiten-Modus ist ein Nachladen/Suchen über IGDB (inkl. Cover-Aktualisierung) möglich.
6. **Genre-Übernahme**: Mehrere IGDB-Genres werden kommasepariert übernommen (z. B. `Action, RPG`, gekürzt auf max. 100 Zeichen).
7. **IGDB-Suchergebnisse (DLCs / Editionen)**: Standardmäßig werden alle IGDB-Treffer angezeigt (inkl. DLCs/Expansions mit Kategorie-Hinweis) und über ein optionales Häkchen *„Nur Hauptspiele“* filterbar gemacht.
8. **Mehrere Studios / Publisher pro Spiel**: Das erste Studio bzw. der erste Publisher aus IGDB wird vorausgewählt; liefert IGDB weitere Einträge, erscheinen diese als klickbare Auswahl-Chips direkt neben dem Feld.
9. **Fehlerhafte manuelle Cover-URL**: Ist eine manuell eingetragene Cover-URL beim Speichern nicht erreichbar oder liefert kein gültiges Bild, wird das Speichern mit einer klaren Validierungsfehlermeldung abgebrochen.

---

## Zugangsdaten- & Secret-Verwaltung (OAuth2)

Da jeder Nutzer im eigenen Deployment seine eigenen Twitch-/IGDB-Zugangsdaten einträgt, werden `Igdb:ClientId` und `Igdb:ClientSecret` strikt über die Standard-Secret-Mechanismen verwaltet (analog zu `ConnectionStrings:DefaultConnection`):

1. **Lokal in der Entwicklung (`hallOfGameApi`):**
   - **ASP.NET Core User Secrets** (liegen außerhalb des Git-Repositories):
     ```bash
     cd hallOfGameApi
     dotnet user-secrets set "Igdb:ClientId" "<DEINE_TWITCH_CLIENT_ID>"
     dotnet user-secrets set "Igdb:ClientSecret" "<DEIN_TWITCH_CLIENT_SECRET>"
     ```
   - Alternativ über Umgebungsvariablen `Igdb__ClientId` und `Igdb__ClientSecret` (dokumentiert in `hallOfGameApi/.env.example`).
2. **Im K3s- / Kubernetes-Deployment (`k8s/`):**
   - Eigenes Kubernetes-Secret `hall-of-game-igdb` im Namespace `hall-of-game`:
     ```bash
     kubectl create secret generic hall-of-game-igdb \
       --namespace hall-of-game \
       --from-literal=Igdb__ClientId="<DEINE_TWITCH_CLIENT_ID>" \
       --from-literal=Igdb__ClientSecret="<DEIN_TWITCH_CLIENT_SECRET>"
     ```
   - Einbindung in `k8s/deployment.yaml` mit **`optional: true`**, sodass der Pod auch ohne angelegtes IGDB-Secret startet:
     ```yaml
     - name: Igdb__ClientId
       valueFrom:
         secretKeyRef:
           name: hall-of-game-igdb
           key: Igdb__ClientId
           optional: true
     - name: Igdb__ClientSecret
       valueFrom:
         secretKeyRef:
           name: hall-of-game-igdb
           key: Igdb__ClientSecret
           optional: true
     ```
3. **Sicherheit**: `ClientId`, `ClientSecret` und das abgerufene OAuth2-`access_token` verlassen niemals das Backend. Das Frontend nutzt ausschließlich eigene Backend-Endpunkte (`/api/integrations/igdb/*`).

---

## Betroffene Bereiche

### 1. Backend (`hallOfGameApi`)
- **Konfiguration & Optionen (`Options/IgdbOptions.cs`, `Program.cs`)**:
  - `IgdbOptions`: `ClientId`, `ClientSecret`, `TokenUrl` (`https://id.twitch.tv/oauth2/token`), `ApiBaseUrl` (`https://api.igdb.com/v4`), `CoverSize` (`cover_big_2x`), `TimeoutSeconds`, `MaxCoverBytes` (5 MB).
  - Registrierung von `IIgdbTokenService` (Singleton mit `SemaphoreSlim`-Lock für thread-sicheres OAuth2-Token-Caching & Refresh), `IIgdbService` (Scoped/Transient mit typisiertem `HttpClient`) und `ICoverDownloadService` (sicherer Download mit SSRF-Schutz gegen private/Loopback-IPs, Redirect-Prüfung, Content-Type-Whitelist und Größenlimit).
- **Datenmodell & EF-Core-Migration (`Entities/`, `Data/`)**:
  - Neue Entity & Tabelle `"hallOfGame"."GameCovers"` (1:1 zu `Games`, PK = `GameId`, `ON DELETE CASCADE`):
    - `GameId` (`int`, PK/FK)
    - `Data` (`bytea`, `NOT NULL`)
    - `ContentType` (`varchar(100)`, `NOT NULL`)
    - `UpdatedAtUtc` (`timestamptz`, `NOT NULL`)
  - Erweiterung `Entities/Game.cs`:
    - `IgdbId` (`int?`) + optionales Navigation-Property `GameCover? Cover`.
  - Neue EF-Core-Migration unter `Data/Migrations/`.
- **Services (`Services/`)**:
  - `IgdbTokenService`:
    - Prüft `IsConfigured` (`!string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(ClientSecret)`).
    - Bezieht OAuth2-Token per `POST https://id.twitch.tv/oauth2/token` (`grant_type=client_credentials`), cached Token + Ablaufzeitpunkt (Refresh 5 Min. vor Ablauf) und unterstützt erzwungene Erneuerung bei `401 Unauthorized`.
  - `IgdbService`:
    - `SearchGamesAsync(string query, CancellationToken ct)`: sendet Apicalypse-Query (`search "{sanitized}"; fields id, name, first_release_date, cover.image_id, platforms.name, genres.name; limit 10;`) an `POST /v4/games`.
    - `GetGameDetailsAsync(long igdbId, CancellationToken ct)`: sendet Apicalypse-Query (`where id = {igdbId}; fields id, name, first_release_date, cover.image_id, genres.name, platforms.name, platforms.abbreviation, involved_companies.developer, involved_companies.publisher, involved_companies.company.name; limit 1;`) und reichert das Ergebnis mit Matches gegen vorhandene `Platforms` & `Companies` an.
  - `CoverDownloadService`:
    - Lädt Cover-Bilder sowohl von `images.igdb.com` als auch von manuell eingetragenen `http(s)://`-URLs herunter.
    - **SSRF-Schutz:** Löst den Ziel-Host per DNS auf und lehnt Loopback-, Link-Local- und private RFC1918/IPv6-Adressen ab; prüft Content-Type (`image/jpeg`, `image/png`, `image/webp`, `image/gif`) und maximale Dateigröße (5 MB).
  - Erweiterung `GameService`:
    - Unterstützt automatische Anlage neuer Studios/Publisher (`StudioNameToCreate` / `PublisherNameToCreate` in `SaveGameDto`, idempotent inkl. Case-Insensitive-Lookup & Rollen-Flag-Ergänzung falls Firma bereits in anderer Rolle existiert!).
    - Lädt bei gesetzter Cover-URL (IGDB oder manuell) das Bild per `ICoverDownloadService` herunter und speichert/aktualisiert es in `GameCovers` (und leert danach ggf. die externe `CoverImageUrl` oder speichert sie nicht mehr als externe Abhängigkeit).
    - Unterstützt gezieltes Entfernen eines vorhandenen Covers (`RemoveCover: true`).
    - Neue Methode `GetCoverAsync(int gameId, CancellationToken ct)` für `GET /api/games/{id}/cover`.
    - `GameMappings.ToDto()`: liefert `igdbId`, `hasCover` und bei vorhandenem Blob eine konsistente relative Cover-URL (`/api/games/{id}/cover?v=<ticks>`), sonst Fallback auf bestehende `CoverImageUrl`.
- **Controller & Schnittstellen (`Controllers/`, `Dtos/`)**:
  - `IntegrationsController` (`/api/integrations/igdb`):
    - `GET /api/integrations/igdb/status` → `{ "enabled": true | false }`
    - `GET /api/integrations/igdb/search?query=...` → `IgdbSearchResultDto[]`
    - `GET /api/integrations/igdb/games/{igdbId:long}` → `IgdbGameDetailsDto`
  - `GamesController`:
    - `GET /api/games/{id:int}/cover` → binäres Bild (`File(data, contentType)`) mit `Cache-Control: public, max-age=86400` & `ETag` (oder `404 Not Found`).

### 2. Frontend (`hallOfGameUi`)
- **API-Client & Typen (`src/types/models.ts`, `src/api/client.ts`)**:
  - Neue Typen: `IgdbStatus`, `IgdbSearchResult`, `IgdbGameDetails`, `IgdbCompanySuggestion`, `IgdbPlatformSuggestion`.
  - Neue Client-Methoden: `api.igdb.status()`, `api.igdb.search(query)`, `api.igdb.getDetails(igdbId)`.
  - Hilfsfunktion `resolveCoverUrl(coverImageUrl)` zur Auflösung relativer `/api/...`-Pfade gegen `API_BASE_URL` (lokal `:5119`, im Container `/api`).
- **Spiel-Formular & IGDB-Suche (`src/components/IgdbSearchPanel.tsx`, `src/components/GameFormModal.tsx`)**:
  - Beim Öffnen wird `api.igdb.status()` geprüft (sessionweit gecacht).
  - **Neues Spiel anlegen:**
    - Wenn IGDB aktiv: Standardmäßig Tab/Modus **`IGDB-Import`** (mit Umschalter zu **`Manuell`**).
    - Wenn IGDB inaktiv: Direkt **`Manuell`** als Standard.
  - **Bestehendes Spiel bearbeiten:**
    - Wenn IGDB aktiv: Dezenter Bereich/Button *„Über IGDB suchen / Daten & Cover nachladen“* (vorausgefüllt mit aktuellem Spieltitel), um Metadaten oder Cover-Art gezielt zu aktualisieren.
  - **Stammdaten-Übernahme:**
    - Gematchte Studios/Publisher werden direkt im Dropdown ausgewählt.
    - Noch nicht vorhandene Studios/Publisher werden als Hinweis-Badge (*„Wird beim Speichern neu angelegt: FromSoftware“*) angezeigt und beim Speichern automatisch angelegt.
    - IGDB-Plattformen des Spiels werden als Klick-Chips angezeigt (Match wählt direkt aus; nicht vorhandene Plattform lässt sich per 1 Klick anlegen).
  - **Cover-Handling:**
    - Vorschau des gewählten Covers (IGDB oder manuelle URL), Hinweis *„Wird beim Speichern in der Datenbank gesichert“*, sowie Button zum Entfernen des Covers.
- **Cover-Darstellung (`src/components/GameVisuals.tsx`)**:
  - Nutzt `resolveCoverUrl(...)`, sodass alle Ansichten (Timeline, Dashboard, Backlog, Hall of Fame, Detail-Modal) nahtlos die DB-Blobs anzeigen.

### 3. Deployment & Dokumentation (`k8s/`, `docs/`)
- `hallOfGameApi/.env.example`: `Igdb__ClientId` und `Igdb__ClientSecret` ergänzen.
- `k8s/deployment.yaml` & `k8s/secret.example.yaml`: Optionale Einbindung des Secrets `hall-of-game-igdb`.
- `docs/api/endpoints.md`: Neue IGDB- & Cover-Endpunkte sowie erweiterte `GameDto`/`SaveGameDto`-Felder dokumentieren.
- `docs/architecture/overview.md`: `GameCovers`-Tabelle, `IgdbId`, `IgdbTokenService`, `IgdbService` & `CoverDownloadService` dokumentieren.
- `docs/setup/local-development.md` & `docs/setup/k3s-deployment.md`: Schritt-für-Schritt-Anleitung für Twitch Developer App (`ClientId`/`ClientSecret`), User Secrets und K8s-Secret.

---

## Offene Fragen / Entscheidungen

Keine – alle Anforderungen und Detailentscheidungen sind vollständig geklärt. Der Plan ist bereit zur Umsetzung.

---

## Umsetzungsschritte (Checkliste)

- [x] Letzte Detailpunkte mit dem Nutzer bestätigen und im Plan festhalten
- [x] Backend-Konfiguration (`IgdbOptions`, `appsettings.json`, `.env.example`) und `HttpClient`-Registrierung in `Program.cs` einrichten
- [x] Entity `GameCover` und `Game.IgdbId` im `AppDbContext` modellieren und EF-Core-Migration erstellen
- [x] `IIgdbTokenService` / `IgdbTokenService` (Twitch OAuth2 Client Credentials mit Caching & 401-Refresh) implementieren
- [x] `IIgdbService` / `IgdbService` (Apicalypse-Suche, Detailabruf, Stammdaten-Matching) implementieren
- [x] `ICoverDownloadService` / `CoverDownloadService` (Download für IGDB & manuelle URLs mit SSRF-Schutz, Content-Type- & Größenprüfung) implementieren
- [x] `GameService`, `GameMappings` und `GamesController` um Cover-Blob-Speicherung, `GET /api/games/{id}/cover` (inkl. ETag/Cache-Control) und Auto-Anlage von Studio/Publisher erweitern
- [x] `IntegrationsController` (`/api/integrations/igdb/status`, `/search`, `/games/{igdbId}`) implementieren
- [x] Automatisierte Backend-Tests (OAuth2-Token-Caching & 401-Retry, gemockte IGDB-Suche/Details, Cover-Blob-Download & SSRF-Block, `GET /cover`, Verhalten ohne Credentials) schreiben und mit `dotnet test` ausführen
- [x] Frontend API-Client (`src/api/client.ts`), Typen (`src/types/models.ts`) und `GameVisuals.tsx` (`resolveCoverUrl`) erweitern
- [x] `IgdbSearchPanel.tsx` erstellen und in `GameFormModal.tsx` integrieren (Standard-Modus nach IGDB-Status, Auto-Stammdaten, Nachladen im Bearbeiten-Modus, Cover-Vorschau)
- [x] Frontend verifizieren (`pnpm lint`, `pnpm build`) und End-to-End testen (mit & ohne IGDB-Credentials)
- [x] Kubernetes-Manifeste (`k8s/deployment.yaml`, `k8s/secret.example.yaml`) und Dokumentation (`docs/api/endpoints.md`, `docs/architecture/overview.md`, `docs/setup/local-development.md`, `docs/setup/k3s-deployment.md`) aktualisieren
