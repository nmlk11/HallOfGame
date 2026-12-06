# hallOfGameApi (.NET 11 Backend)

ASP.NET Core Web API (`.NET 11`, EF Core 11 Code First, PostgreSQL im Schema `"hallOfGame"`) für **Hall of Game**.

## Lokale Befehle & Ports
- **Standard-Port (HTTP):** `http://localhost:5119`
- **Pakete & Tools wiederherstellen:** `dotnet restore && dotnet tool restore`
- **Datenbank-Migration anwenden:** `dotnet tool run dotnet-ef database update`
- **API starten:** `dotnet run`
- **PostgreSQL-Integrationstests:** `dotnet test Tests/hallOfGameApi.Tests.csproj`

## Ordnerstruktur
- `Controllers/` – REST-Controller (arbeiten ausschließlich mit DTOs)
- `Services/` – Fachlogik, Validierung und Entity-DTO-Mapping
- `Dtos/` – Request-/Response-DTOs
- `Entities/` – EF-Core-Domänenmodelle (`Game`, `Platform`, `Company`, `GameStatus`)
- `Data/` – `AppDbContext` und EF-Core-Migrationen (`Data/Migrations/`)
- `Exceptions/` & `Middleware/` – Fachliche Exceptions & `ProblemDetails`-Handler
- `Tests/` – Automatisierte PostgreSQL-Integrationstests (`Testcontainers.PostgreSql`)

## Weiterführende Dokumentation
- Setup & Umgebungsvariablen: [`../docs/setup/local-development.md`](../docs/setup/local-development.md)
- Architektur & Datenmodell: [`../docs/architecture/overview.md`](../docs/architecture/overview.md)
- REST-Endpunkte: [`../docs/api/endpoints.md`](../docs/api/endpoints.md)
