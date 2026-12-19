# Hall of Game

**Hall of Game** is a self-hostable personal gaming log, interactive timeline, backlog manager, and Hall of Fame built with **.NET 11**, **React 19**, and **PostgreSQL**.

It ships as a single, rootless multi-arch container image (`linux/amd64`, `linux/arm64`) ready for Docker, K3s, and OpenShift, with optional **IGDB** integration for importing game metadata and locally caching cover art.

---

## Features

- **Interactive Horizontal Timeline (`/timeline`)** — Full-width, zoomable timeline of all started and completed games with status/platform filters and a rich detail modal.
- **Chronicle Dashboard (`/dashboard`)** — Vertical game log with full create, edit, and delete workflows, search, and filtering.
- **Backlog / Wishlist (`/backlog`)** — Track games you plan to play without requiring a start date, and promote them directly to the timeline in-place when you start playing.
- **Hall of Fame (`/hall-of-fame`)** — Curate your personal Top 3 podium with atomic rank swapping and automatic cleanup if a game returns to the backlog.
- **Master Data Management (`/admin`)** — Manage Platforms and Companies (supporting dual-role Studio & Publisher flags so companies like Nintendo or Valve are never duplicated).
- **Optional IGDB Import** — Search games by title or look them up directly by numeric IGDB ID via a built-in Twitch OAuth2 backend proxy. Automatically matches existing platforms/companies and downloads cover art into PostgreSQL (`GameCovers`) with SSRF protection, ETag caching, and a 5 MB limit.
- **Cloud-Native All-in-One Container** — Single container serving the React SPA, REST API (`/api/*`), and Kubernetes health probes (`/health/live`, `/health/ready`) as a non-root user on port `8080`.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend (`hallOfGameUi`)** | React 19, TypeScript, Vite 8, React Router 7, Tailwind CSS v4, DaisyUI v5, Lucide Icons, pnpm |
| **Backend (`hallOfGameApi`)** | .NET 11, ASP.NET Core Web API, Entity Framework Core 11 (Code First), Npgsql |
| **Database** | PostgreSQL 15+ (isolated in the `"hallOfGame"` schema) |
| **Testing** | xUnit, `WebApplicationFactory`, `Testcontainers.PostgreSql` (`postgres:17-alpine`) |
| **CI/CD & Packaging** | Multi-stage Dockerfile, GitHub Actions, GitHub Container Registry (`ghcr.io/nmlk11/hallofgame`) |

---

## Repository Structure

```text
.
├── hallOfGameApi/          # .NET 11 ASP.NET Core Web API, EF Core migrations & integration tests
├── hallOfGameUi/           # React 19 + TypeScript + Vite 8 frontend
├── docs/
│   ├── api/                # REST API specification (endpoints, payloads, ProblemDetails)
│   ├── architecture/       # System architecture & database schema overview
│   └── setup/              # Local development & K3s / OpenShift deployment guides
├── .github/workflows/      # Automated verify & multi-arch GHCR release pipeline
└── Dockerfile              # Multi-stage all-in-one container build (UI + API)
```

---

## Quick Start with Docker

The fastest way to run Hall of Game is using the published all-in-one container image against an existing PostgreSQL database.

```bash
docker run --rm -p 8080:8080 \
  -e ConnectionStrings__DefaultConnection="Host=host.docker.internal;Port=5432;Database=hall_of_game;Username=postgres;Password=CHANGE_ME" \
  -e Database__AutoMigrate=true \
  ghcr.io/nmlk11/hallofgame:latest
```

Then open **http://localhost:8080** in your browser.

To enable optional **IGDB game import**, also pass your free [Twitch Developer Console](https://dev.twitch.tv/console/apps) credentials:

```bash
  -e Igdb__ClientId="<YOUR_TWITCH_CLIENT_ID>" \
  -e Igdb__ClientSecret="<YOUR_TWITCH_CLIENT_SECRET>"
```

### Building the Container Locally

```bash
docker build -t hallofgame:local .
```

For K3s / Kubernetes / OpenShift deployment instructions (including secrets, health probes, and rolling updates), see [`docs/setup/k3s-deployment.md`](docs/setup/k3s-deployment.md).

---

## Local Development

### Prerequisites

- **.NET 11 SDK** (`11.0.100+`)
- **Node.js** (`22+`) & **pnpm** (`10+`)
- **PostgreSQL** (`15+`)
- **Docker** (Docker Desktop / OrbStack) for running `Testcontainers.PostgreSql` integration tests

### 1. Backend (`hallOfGameApi`)

Configure your PostgreSQL connection string (and optionally IGDB credentials) via ASP.NET Core User Secrets:

```bash
cd hallOfGameApi

dotnet user-secrets set "ConnectionStrings:DefaultConnection" \
  "Host=localhost;Port=5432;Database=hall_of_game;Username=postgres;Password=CHANGE_ME"

# Optional: IGDB integration
dotnet user-secrets set "Igdb:ClientId" "<YOUR_TWITCH_CLIENT_ID>"
dotnet user-secrets set "Igdb:ClientSecret" "<YOUR_TWITCH_CLIENT_SECRET>"
```

Restore tools, apply EF Core migrations, and start the API:

```bash
dotnet tool restore
dotnet tool run dotnet-ef database update
dotnet run
```

The API listens on **`http://localhost:5119`** (base path `/api`).

### 2. Frontend (`hallOfGameUi`)

Create `hallOfGameUi/.env` (see [`hallOfGameUi/.env.example`](hallOfGameUi/.env.example)):

```ini
VITE_API_BASE_URL=http://localhost:5119/api
```

Install dependencies and start the Vite dev server:

```bash
cd hallOfGameUi
pnpm install
pnpm dev
```

The UI is available at **`http://localhost:5173`**.

---

## Testing & Verification

### Backend Integration Tests

Runs against an ephemeral `postgres:17-alpine` container via Testcontainers (applies real EF Core migrations and verifies constraints, services, health checks, and HTTP endpoints):

```bash
cd hallOfGameApi
dotnet test Tests/hallOfGameApi.Tests.csproj
```

*(Optionally set `TEST_POSTGRES_CONNECTION_STRING` to target an existing test database instead of Testcontainers.)*

### Frontend Lint & Build

```bash
cd hallOfGameUi
pnpm lint
pnpm build
```

---

## Configuration Reference

### Backend / Container Environment Variables

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `ConnectionStrings__DefaultConnection` | Yes | – | PostgreSQL connection string (all tables live in schema `"hallOfGame"`) |
| `Database__AutoMigrate` | No | `false` | Automatically runs pending EF Core migrations on startup when `true` |
| `Igdb__ClientId` | No | – | Twitch OAuth2 Client ID for optional IGDB game import |
| `Igdb__ClientSecret` | No | – | Twitch OAuth2 Client Secret for optional IGDB game import |
| `Cors__AllowedOrigins__0` | No | `http://localhost:5173` | Allowed frontend origin(s) for local cross-origin development |
| `ASPNETCORE_HTTP_PORTS` | No | `8080` | Internal HTTP port in the container |
| `ASPNETCORE_ENVIRONMENT` | No | `Production` | ASP.NET Core runtime environment |

### Health Probes

- `GET /health/live` — Liveness / startup probe (process responsiveness, no DB check).
- `GET /health/ready` — Readiness probe (verifies PostgreSQL connectivity).

---

## Documentation

Detailed project documentation is maintained in the `docs/` directory *(currently written in German)*:

- **Architecture & Data Model:** [`docs/architecture/overview.md`](docs/architecture/overview.md)
- **REST API Reference:** [`docs/api/endpoints.md`](docs/api/endpoints.md)
- **Local Development Setup:** [`docs/setup/local-development.md`](docs/setup/local-development.md)
- **K3s / OpenShift Deployment & GHCR Releases:** [`docs/setup/k3s-deployment.md`](docs/setup/k3s-deployment.md)
- **Subproject Notes:** [`hallOfGameApi/README.md`](hallOfGameApi/README.md) · [`hallOfGameUi/README.md`](hallOfGameUi/README.md)
