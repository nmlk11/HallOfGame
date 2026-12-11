# API-Dokumentation – Hall of Game

Basis-URL (lokal): `http://localhost:5119/api`  
Datenformat: `application/json` (`GameStatus`-Werte werden als lesbare Strings serialisiert).  
Keine Authentifizierung erforderlich (Single-User-Anwendung).

## Fehlerformat (`ProblemDetails`)

Alle fachlichen und Validierungsfehler liefern ein standardisiertes JSON-Objekt gemäß RFC 7807:

```json
{
  "title": "Ungültige Eingabedaten",
  "status": 400,
  "detail": "Für Spiele ab dem Status 'Laufend' ist ein Startdatum erforderlich.",
  "instance": "/api/games"
}
```

| Statuscode | Bedeutung |
| :--- | :--- |
| `400 Bad Request` | Ungültige Eingabedaten (z. B. fehlendes `startDate` ab Status `Running`, `endDate < startDate`, ungültige Bewertung, nicht erreichbare/unsichere Cover-URL) |
| `404 Not Found` | Angeforderter Datensatz oder Cover-Blob existiert nicht |
| `409 Conflict` | Namensdublette bei Plattform/Unternehmen oder Löschversuch noch verknüpfter Stammdaten |
| `429 Too Many Requests` | Rate-Limit der externen IGDB API kurzzeitig erreicht |
| `502 Bad Gateway` | Externe Schnittstelle (Twitch OAuth2 / IGDB API) nicht erreichbar oder Authentifizierung fehlgeschlagen |
| `503 Service Unavailable` | IGDB-Integration ist nicht konfiguriert (`Igdb:ClientId` / `Igdb:ClientSecret` fehlen) |

---

## 1. Spiele (`/api/games`)

### `GET /api/games`
Liefert Spiele aus der gemeinsamen `Games`-Tabelle anhand optionaler Filterparameter.

**Query-Parameter:**
- `scope` (`timeline` | `backlog` | `all`, optional):
  - `timeline`: nur Spiele mit `Status >= Running` (`Running`, `Paused`, `Dropped`, `Story`, `HundredPercent`) – schließt `Backlog` strikt aus.
  - `backlog`: nur Spiele mit `Status == Backlog`.
  - `all` (oder leer): alle Spiele.
- `status` (`Backlog` | `Running` | `Paused` | `Dropped` | `Story` | `HundredPercent`, optional)
- `platformId` (`int`, optional)
- `search` (`string`, optional): Case-insensitive Volltextsuche (`ILike`) über Titel, Genre, Plattform, Studio und Publisher.
- `sortOrder` (`desc` | `asc`, Standard: `desc`): Sortiert in der Timeline nach `StartDate` (neueste bzw. älteste zuerst).

**Antwort `200 OK` (`GameDto[]`):**
```json
[
  {
    "id": 1,
    "title": "Elden Ring",
    "status": "HundredPercent",
    "startDate": "2026-02-10",
    "endDate": "2026-03-22",
    "platform": {
      "id": 1,
      "name": "PlayStation 5",
      "manufacturer": "Sony",
      "abbreviation": "PS5"
    },
    "studio": {
      "id": 1,
      "name": "FromSoftware",
      "isStudio": true,
      "isPublisher": false,
      "country": "Japan"
    },
    "publisher": {
      "id": 2,
      "name": "Bandai Namco",
      "isStudio": false,
      "isPublisher": true,
      "country": "Japan"
    },
    "releaseYear": 2022,
    "genre": "Action-RPG",
    "coverImageUrl": "/api/games/1/cover?v=638900000000000000",
    "playtimeHours": 112.5,
    "rating": 10,
    "notes": "Meisterwerk.",
    "hallOfFameRank": 1,
    "createdAtUtc": "2026-02-10T18:00:00Z",
    "updatedAtUtc": "2026-03-22T21:15:00Z",
    "igdbId": 119133,
    "hasCoverBlob": true
  }
]
```

### `GET /api/games/{id}`
Liefert ein einzelnes Spiel (`200 OK` mit `GameDto` oder `404 Not Found`).

### `GET /api/games/{id}/cover`
Liefert das in PostgreSQL (`GameCovers`) gespeicherte Cover-Art-Bild als Binärdaten mit passendem `Content-Type` (`image/jpeg`, `image/png`, `image/webp`, `image/gif`), `Cache-Control: public, max-age=86400` und `ETag` (unterstützt `304 Not Modified` über `If-None-Match`; liefert `404 Not Found`, falls kein Blob gespeichert ist).

### `POST /api/games`
Legt ein neues Spiel in der Timeline oder im Backlog an.

**Request-Body (`SaveGameDto`):**
```json
{
  "title": "GTA VI",
  "status": "Backlog",
  "startDate": null,
  "endDate": null,
  "platformId": 1,
  "studioId": null,
  "publisherId": null,
  "releaseYear": 2026,
  "genre": "Open World",
  "coverImageUrl": "https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co4jni.jpg",
  "playtimeHours": null,
  "rating": null,
  "notes": "Direkt zum Release geplant",
  "igdbId": 119133,
  "studioNameToCreate": "Rockstar Games",
  "publisherNameToCreate": "Rockstar Games",
  "removeCover": false
}
```
> Hinweis: Ab `status != "Backlog"` ist `startDate` (`YYYY-MM-DD`) ein Pflichtfeld. `endDate` ist immer optional (`>= startDate`). Wird eine externe `coverImageUrl` (IGDB oder manuell) angegeben, lädt das Backend das Bild (mit SSRF-Schutz, Content-Type-Prüfung und 5-MB-Limit) herunter und speichert es als Blob in `GameCovers`. Über `studioNameToCreate` / `publisherNameToCreate` (bei `studioId`/`publisherId = null`) werden fehlende Unternehmen automatisch in `Companies` angelegt bzw. um die fehlende Rolle ergänzt.

**Antwort:** `201 Created` (`GameDto`).

### `PUT /api/games/{id}`
Aktualisiert alle Felder eines bestehenden Spiels (`SaveGameDto`). Wird `status` auf `"Backlog"` geändert, setzt der Service einen eventuell vorhandenen `hallOfFameRank` automatisch auf `null`. Über `removeCover: true` kann ein gespeicherter Cover-Blob gezielt entfernt werden; eine neue externe `coverImageUrl` ersetzt den vorhandenen Blob.  
**Antwort:** `200 OK` (`GameDto`).

### `PATCH /api/games/{id}/promote`
Überführt ein Spiel aus dem Backlog direkt in die Timeline (In-Place-Update desselben Datensatzes).

**Request-Body (`PromoteToTimelineDto`):**
```json
{
  "status": "Running",
  "startDate": "2026-12-06",
  "endDate": null,
  "platformId": 1
}
```
- `status`: muss mindestens `Running` sein (`Running`, `Paused`, `Dropped`, `Story`, `HundredPercent`).
- `startDate`: Pflichtfeld (`YYYY-MM-DD`).
- `endDate`: optional (`YYYY-MM-DD` oder `null`).
- `platformId`: optional (`int` oder `null`).

**Antwort:** `200 OK` (`GameDto`).

### `DELETE /api/games/{id}`
Löscht das Spiel endgültig.  
**Antwort:** `204 No Content`.

---

## 2. Hall of Fame (`/api/hall-of-fame`)

### `GET /api/hall-of-fame`
Liefert immer die 3 festen Podiumsplätze (`rank` `1`, `2`, `3`).

**Antwort `200 OK` (`HallOfFameSlotDto[]`):**
```json
[
  { "rank": 1, "game": { "id": 1, "title": "Elden Ring", "...": "..." } },
  { "rank": 2, "game": null },
  { "rank": 3, "game": null }
]
```

### `PUT /api/hall-of-fame/{rank}`
Weist einem Podiumsplatz (`rank` = `1`, `2` oder `3`) ein Timeline-Spiel zu oder gibt den Platz frei (`gameId: null`). Befand sich das gewählte Spiel bereits auf einem anderen Rang, wechselt es atomar auf den neuen Platz.

**Request-Body (`AssignHallOfFameSlotDto`):**
```json
{
  "gameId": 1
}
```
**Antwort:** `200 OK` (`HallOfFameSlotDto[]`).

---

## 3. Plattformen (`/api/platforms`)

- `GET /api/platforms` → `200 OK` (`PlatformDto[]` inkl. `gameCount`)
- `GET /api/platforms/{id}` → `200 OK` (`PlatformDto`)
- `POST /api/platforms` → `201 Created` (`PlatformDto`)
- `PUT /api/platforms/{id}` → `200 OK` (`PlatformDto`)
- `DELETE /api/platforms/{id}` → `204 No Content` (`409 Conflict`, falls noch Spiele zugeordnet sind)

**Request-Body (`SavePlatformDto`):**
```json
{
  "name": "PlayStation 5",
  "manufacturer": "Sony",
  "abbreviation": "PS5"
}
```

---

## 4. Studios & Publisher (`/api/companies`)

- `GET /api/companies?role=studio|publisher` → `200 OK` (`CompanyDto[]` inkl. `gameCount`; Parameter `role` ist optional)
- `GET /api/companies/{id}` → `200 OK` (`CompanyDto`)
- `POST /api/companies` → `201 Created` (`CompanyDto`)
- `PUT /api/companies/{id}` → `200 OK` (`CompanyDto`)
- `DELETE /api/companies/{id}` → `204 No Content` (`409 Conflict`, falls noch Spiele zugeordnet sind)

**Request-Body (`SaveCompanyDto`):**
```json
{
  "name": "Larian Studios",
  "isStudio": true,
  "isPublisher": true,
  "country": "Belgien"
}
```

---

## 5. IGDB-Integration (`/api/integrations/igdb`)

Das Backend fungiert als OAuth2-Proxy zur IGDB API v4 (`api.igdb.com/v4`) mittels Twitch Client Credentials (`Igdb:ClientId`, `Igdb:ClientSecret`). Zugangsdaten und OAuth2-Tokens verlassen niemals den Server.

### `GET /api/integrations/igdb/status`
Prüft, ob die IGDB-Integration im Backend konfiguriert ist.

**Antwort `200 OK`:**
```json
{
  "enabled": true
}
```

### `GET /api/integrations/igdb/search`
Sucht Spiele bei IGDB anhand des Titels.

**Query-Parameter:**
- `query` (`string`, Pflicht, mind. 2 Zeichen)
- `mainGamesOnly` (`bool`, optional, Standard: `false`): Filtert auf Hauptspiele, Remakes, Remaster, erweiterte Editionen und Ports.

**Antwort `200 OK` (`IgdbSearchResultDto[]`):**
```json
[
  {
    "igdbId": 119133,
    "title": "Elden Ring",
    "releaseYear": 2022,
    "coverThumbnailUrl": "https://images.igdb.com/igdb/image/upload/t_cover_small/co4jni.jpg",
    "categoryLabel": null,
    "platforms": ["PlayStation 5", "PC (Microsoft Windows)"],
    "genres": ["Role-playing (RPG)", "Adventure"]
  }
]
```

### `GET /api/integrations/igdb/games/{igdbId}`
Lädt Detaildaten eines Spiels (inkl. Studios, Publisher, Plattformen, kommasepariertem Genre, skalierter Cover-URL `t_cover_big_2x`) von IGDB und gleicht sie case-insensitive mit bestehenden `Companies` und `Platforms` ab.

**Antwort `200 OK` (`IgdbGameDetailsDto`):**
```json
{
  "igdbId": 119133,
  "title": "Elden Ring",
  "releaseYear": 2022,
  "genre": "Role-playing (RPG), Adventure",
  "coverImageUrl": "https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co4jni.jpg",
  "studios": [{ "name": "FromSoftware", "matchedCompanyId": 1, "matchedAsRole": true }],
  "publishers": [{ "name": "Bandai Namco Entertainment", "matchedCompanyId": null, "matchedAsRole": false }],
  "platforms": [{ "name": "PlayStation 5", "abbreviation": "PS5", "matchedPlatformId": 1 }]
}
```

---

## 6. Health-Checks (`/health/*`)

Für Kubernetes-, K3s- und OpenShift-Probes stehen zwei getrennte Endpunkte bereit:

| Endpunkt | Zweck | Prüfung | Antworten |
| :--- | :--- | :--- | :--- |
| `GET /health/live` | Startup- & Liveness-Probe | Prozess-/HTTP-Erreichbarkeit (ohne DB-Abhängigkeit) | `200 OK` (`Healthy`) |
| `GET /health/ready` | Readiness-Probe | Datenbank-Erreichbarkeit (`AppDbContext.Database.CanConnectAsync()`) | `200 OK` (`Healthy`) oder `503 Service Unavailable` (`Unhealthy`) |
