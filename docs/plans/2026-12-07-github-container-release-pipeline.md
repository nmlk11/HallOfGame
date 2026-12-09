# Plan: GitHub-Release-Pipeline (GHCR) & K3s/OpenShift-Deployment (All-in-One)

## Ziel & Kontext

**Hall of Game** (`hallOfGameUi` + `hallOfGameApi`) soll als **All-in-One-Container-Image** über eine **GitHub-Actions-Pipeline bei Versionstags (`v*`)** gebaut, in der **GitHub Container Registry (`ghcr.io`)** als öffentliches Package abgelegt und per **Kubernetes-Manifesten** in ein **K3s-/OpenShift-Cluster** ausgerollt werden.

### Festgelegte Entscheidungen
- **All-in-One-Image**: Ein Multi-Stage-Image (`ghcr.io/nmlk11/hallofgame`), in dem die .NET-11-API das gebaute Vite-Frontend aus `wwwroot/` unter `/` und die REST-API unter `/api` ausliefert. Non-Root auf Port `8080` (kompatibel mit K3s und OpenShift Restricted SCC).
- **GitHub Actions → GHCR (`public`)**: Tag-Push (`v*`, z. B. `v1.0.0`) triggert Tests/Lint/Build und pusht ein Multi-Arch-Image (`linux/amd64,linux/arm64`) nach `ghcr.io/nmlk11/hallofgame`. Nach dem ersten Push wird die Package-Sichtbarkeit in GitHub einmalig auf **Public** gestellt → kein `imagePullSecret` im Deployment nötig.
- **Datenbank-Konfiguration**: Ausschließlich über den gesamten Connection-String `ConnectionStrings__DefaultConnection` (bereitgestellt über ein Kubernetes `Secret`).
- **Automatische EF-Core-Migrationen**: Im deployten Container-Umfeld werden ausstehende Migrationen beim Start automatisch ausgeführt (`Database__AutoMigrate=true` im `deployment.yaml`; Default bleibt `false` für lokale Entwicklung & Tests).
- **Cluster-Health-Checks**: Getrennte Endpoints für Kubernetes/K3s/OpenShift:
  - `GET /health/live` (Liveness – prüft Prozess-Verfügbarkeit ohne DB-Abhängigkeit)
  - `GET /health/ready` (Readiness – prüft inkl. PostgreSQL-Erreichbarkeit)
- **Namespace**: Eigener Namespace `hall-of-game` (Best Practice für K3s & OpenShift).

---

## Betroffene Bereiche

### 1. Backend (`hallOfGameApi`)
- **`hallOfGameApi/Program.cs`**:
  - **Health Checks**: Registrierung von `AddHealthChecks()` inkl. PostgreSQL-Connectivity-Check (`ready`-Tag) und Mapping von:
    - `GET /health/live` (nur Self-Check, `Predicate = _ => false`)
    - `GET /health/ready` (inkl. DB-Check über `AppDbContext.Database.CanConnectAsync()`)
  - **Automatische Migrationen**: Bei `Database:AutoMigrate == true` (Env `Database__AutoMigrate=true`) wird beim App-Start einmalig `await dbContext.Database.MigrateAsync()` in einem DI-Scope ausgeführt (inkl. strukturiertem Logging).
  - **Static Files & SPA-Fallback**: `app.UseDefaultFiles()`, `app.UseStaticFiles()` sowie `app.MapFallbackToFile("index.html")` (nur für Nicht-`/api`- und Nicht-`/health`-Routen bzw. nach `MapControllers()`/`MapHealthChecks()`, sodass unbekannte `/api/*`-Routen weiterhin sauber `404` liefern).
  - **Reverse-Proxy-Support**: `app.UseForwardedHeaders(...)` für Betrieb hinter K3s-Traefik oder OpenShift-Router.
- **Tests (`hallOfGameApi/Tests/`)**:
  - Ergänzung von Integrationstests für `/health/live` und `/health/ready` (`200 OK`).

### 2. Frontend (`hallOfGameUi`)
- Wird im Docker-Build mit `VITE_API_BASE_URL=/api` gebaut (`hallOfGameUi/src/api/client.ts` unterstützt das bereits out-of-the-box).

### 3. Containerisierung (Repository-Root)
- **`.dockerignore`**: Schließt `node_modules`, `bin`, `obj`, `.git`, `.env`, `hallOfGameApi/Tests`, `docs`, `k8s` aus.
- **`Dockerfile` (Multi-Stage, All-in-One, K3s-/OpenShift-kompatibel)**:
  1. Stage 1 (`node:22-alpine` + pnpm): Installiert Abhängigkeiten und baut `hallOfGameUi` mit `VITE_API_BASE_URL=/api`.
  2. Stage 2 (`mcr.microsoft.com/dotnet/sdk:11.0`): Baut und publiziert `hallOfGameApi` (`Release`).
  3. Stage 3 (`mcr.microsoft.com/dotnet/aspnet:11.0`): Kopiert Published-Backend + Frontend nach `/app/wwwroot`, nutzt Port `8080` (`ASPNETCORE_HTTP_PORTS=8080`), läuft als Non-Root-User (`USER $APP_UID`, gruppenlesbare Rechte für OpenShift arbitrary UID).

### 4. GitHub Actions CI/CD (`.github/workflows/release-image.yml`)
- **Trigger**: `push` auf Tags `v*` (z. B. `v1.0.0`) sowie `workflow_dispatch`.
- **Job 1 – `verify`**:
  - Backend-Integrationstests (`dotnet test hallOfGameApi/Tests/hallOfGameApi.Tests.csproj`).
  - Frontend-Lint & Production-Build (`pnpm lint && pnpm build`).
- **Job 2 – `publish`** (benötigt `verify`):
  - `permissions: contents: read, packages: write`.
  - Login in `ghcr.io` via `GITHUB_TOKEN`.
  - `docker/metadata-action`: SemVer-Tags (`v1.0.0` → `v1.0.0`, `1.0.0`, `1.0`, `latest`) + OCI-Labels inkl. `org.opencontainers.image.source`.
  - `docker/build-push-action`: Multi-Arch (`linux/amd64,linux/arm64`) + GitHub-Actions-Layer-Cache.

### 5. Kubernetes / K3s-Manifeste (`k8s/`)
- `k8s/namespace.yaml`: Namespace `hall-of-game`.
- `k8s/secret.example.yaml`: Vorlage für `hall-of-game-db` mit `ConnectionStrings__DefaultConnection` (echte `k8s/secret.yaml` in `.gitignore` ausgeschlossen).
- `k8s/deployment.yaml`:
  - Image `ghcr.io/nmlk11/hallofgame:v1.0.0` (`imagePullPolicy: IfNotPresent`).
  - Env: `ConnectionStrings__DefaultConnection` aus Secret `hall-of-game-db`, `Database__AutoMigrate: "true"`, `ASPNETCORE_ENVIRONMENT: "Production"`.
  - `startupProbe` (`/health/live`, toleriert Migrationsdauer beim ersten Start), `livenessProbe` (`/health/live`) und `readinessProbe` (`/health/ready`).
  - `securityContext` (Non-Root, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`) & Ressourcen-Requests/-Limits.
- `k8s/service.yaml`: `ClusterIP` Port `80` → `8080`.
- `k8s/ingress.yaml`: Traefik-Ingress-Vorlage (Host als Platzhalter konfigurierbar).
- `k8s/kustomization.yaml`: Ermöglicht Deployment per `kubectl apply -k k8s/`.

### 6. Dokumentation (`docs/`)
- Neue Datei `docs/setup/k3s-deployment.md`: Release-Tagging, Umstellung des GHCR-Packages auf **Public** in GitHub, Secret-Anlage per `kubectl`, Deployment via `kubectl apply -k k8s/`, Updates & Rollback sowie Hinweise für OpenShift.
- Aktualisierung von `docs/architecture/overview.md` (All-in-One-Container, `/health/live`, `/health/ready`, `Database__AutoMigrate`) und `docs/api/endpoints.md` (Health-Endpoints).

---

## Offene Fragen / Entscheidungen

Alle Kernentscheidungen sind geklärt. Vor dem Start bitte nur noch kurz bestätigen:
- **Freigabe des Plans** (inkl. Namespace `hall-of-game` und `k8s/ingress.yaml` als Vorlage).

---

## Umsetzungsschritte (Checkliste)

- [x] Backend (`hallOfGameApi/Program.cs`) erweitern: `/health/live` & `/health/ready`, `Database__AutoMigrate`, Static Files + SPA-Fallback, `ForwardedHeaders`
- [x] Integrationstests für `/health/live` & `/health/ready` in `hallOfGameApi/Tests/` ergänzen
- [x] `.dockerignore` und Multi-Stage-`Dockerfile` (All-in-One, Non-Root / OpenShift-kompatibel) erstellen
- [x] GitHub-Actions-Workflow `.github/workflows/release-image.yml` (Tag-Trigger `v*`, Verify-Gate, Multi-Arch-Push nach `ghcr.io`) anlegen
- [x] K3s-/Kubernetes-Manifeste unter `k8s/` (`namespace.yaml`, `secret.example.yaml`, `deployment.yaml`, `service.yaml`, `ingress.yaml`, `kustomization.yaml`) + `.gitignore`-Schutz für `k8s/secret.yaml` erstellen
- [x] Lokale Verifizierung: `dotnet test`, `pnpm lint && pnpm build` und lokaler `docker build`
- [x] Dokumentation aktualisieren (`docs/setup/k3s-deployment.md`, `docs/architecture/overview.md`, `docs/api/endpoints.md`)
