# Deployment in K3s / OpenShift & GitHub Container Registry (GHCR)

**Hall of Game** wird als **All-in-One-Container-Image** (`ghcr.io/nmlk11/hallofgame`) ausgeliefert: Die .NET-11-API bedient die REST-Schnittstelle unter `/api`, die Cluster-Health-Probes unter `/health/*` und liefert das gebaute React-Frontend statisch unter `/` (`wwwroot/`) aus.

---

## 1. Release-Image über GitHub Actions bauen

Der Workflow [`.github/workflows/release-image.yml`](../../.github/workflows/release-image.yml) wird automatisch ausgelöst, sobald ein Versionstag nach dem Muster `v*` gepusht wird:

```bash
git tag v1.0.0
git push origin v1.0.0
```

Der Workflow führt dabei zwei Stufen aus:
1. **`verify`**: Führt die PostgreSQL-Integrationstests (`dotnet test`) sowie `pnpm lint` und `pnpm build` aus.
2. **`publish`**: Baut ein **Multi-Arch-Image** (`linux/amd64`, `linux/arm64`) und pusht es mit den Tags `v1.0.0`, `1.0.0`, `1.0` und `latest` nach **`ghcr.io/nmlk11/hallofgame`**.

> Optional kann der Workflow unter **GitHub → Actions → Release Container Image (GHCR) → Run workflow** auch manuell getestet werden (Standard: nur Build ohne Push).

---

## 2. GHCR-Package einmalig auf „Public“ stellen

Beim allerersten Push über einen persönlichen GitHub-Account legt GitHub das Container-Package standardmäßig **privat** an. Damit K3s das Image ohne `imagePullSecret` herunterladen kann:

1. Auf GitHub das Repository `HallOfGame` öffnen → rechts auf **Packages** → **`hallofgame`** klicken.
2. **Package settings** öffnen.
3. Unter **Danger Zone → Change visibility** auf **Public** umstellen und bestätigen.

> **Hinweis (falls das Package später privat betrieben werden soll):**  
> Einmalig ein `imagePullSecret` mit einem GitHub Personal Access Token (`read:packages`) im Namespace anlegen und `imagePullSecrets` in `k8s/deployment.yaml` einkommentieren:
> ```bash
> kubectl create secret docker-registry ghcr-secret \
>   --namespace hall-of-game \
>   --docker-server=ghcr.io \
>   --docker-username=nmlk11 \
>   --docker-password=<GITHUB_PAT>
> ```

---

## 3. Deployment im K3s-Cluster

Cluster-spezifische Kubernetes-Manifeste (Domain, Ingress, Secrets, Namespace `hall-of-game`) werden bewusst **nicht** im öffentlichen App-Repository versioniert: Der Ordner `k8s/` ist über `.gitignore` ausgeschlossen und kann lokal gepflegt oder in ein separates privates Infrastruktur-/Homelab-Repository ausgelagert werden.

Typischer Ablauf mit dem Einzel-Manifest `k8s/hall-of-game.yaml`:

### Schritt 1: Namespace anlegen
```bash
kubectl create namespace hall-of-game
```

### Schritt 2: Secret für die externe PostgreSQL anlegen
Der Connection-String wird ausschließlich über das Kubernetes-Secret `hall-of-game-db` übergeben:

```bash
kubectl create secret generic hall-of-game-db \
  --namespace hall-of-game \
  --from-literal=ConnectionStrings__DefaultConnection="Host=<DB_HOST>;Port=5432;Database=<DB_NAME>;Username=<DB_USER>;Password=<DB_PASS>"
```

### Schritt 2b (optional): Secret für den IGDB-Spieleimport anlegen
Jeder Betreiber hinterlegt bei Bedarf seine eigenen Twitch-/IGDB-Zugangsdaten über das optionale Secret `hall-of-game-igdb` (in `k8s/hall-of-game.yaml` mit `optional: true` eingebunden):

```bash
kubectl create secret generic hall-of-game-igdb \
  --namespace hall-of-game \
  --from-literal=Igdb__ClientId="<DEINE_TWITCH_CLIENT_ID>" \
  --from-literal=Igdb__ClientSecret="<DEIN_TWITCH_CLIENT_SECRET>"
```

### Schritt 3: Domain & Versionstag prüfen
- In `k8s/hall-of-game.yaml` den Hostnamen (`hallofgame.local`) an deine Infrastruktur anpassen (bei Bedarf TLS aktivieren).
- In `k8s/hall-of-game.yaml` prüfen, ob `image: ghcr.io/nmlk11/hallofgame:v1.1.1` dem gewünschten Release-Tag entspricht.

### Schritt 4: Anwendung ausrollen
```bash
kubectl apply -f k8s/hall-of-game.yaml
```
*(Alternativ den gesamten Inhalt von `k8s/hall-of-game.yaml` in Headlamp über `+` → Create anwenden.)*

Beim Start des Pods führt die Anwendung über `Database__AutoMigrate=true` automatisch alle ausstehenden EF-Core-Migrationen im Schema `"hallOfGame"` aus.

### Schritt 5: Status & Health prüfen
```bash
kubectl get pods,svc,ingress -n hall-of-game
kubectl logs -n hall-of-game deployment/hall-of-game
```

---

## 4. Updates & Rollbacks

Neues Release ausrollen (nachdem der neue Git-Tag in GHCR gebaut wurde):
```bash
# Option A: Tag in k8s/hall-of-game.yaml aktualisieren und anwenden
kubectl apply -f k8s/hall-of-game.yaml

# Option B: Direktes Image-Update per CLI
kubectl set image deployment/hall-of-game \
  hall-of-game=ghcr.io/nmlk11/hallofgame:v1.0.1 \
  -n hall-of-game
```

Rollback auf die vorherige Version:
```bash
kubectl rollout undo deployment/hall-of-game -n hall-of-game
```

---

## 5. Umgebungsvariablen im Container

| Variable | Pflicht | Standard | Beschreibung |
| :--- | :---: | :--- | :--- |
| `ConnectionStrings__DefaultConnection` | Ja | – | Vollständiger PostgreSQL-Connection-String (über K8s-Secret `hall-of-game-db`) |
| `Igdb__ClientId` | Nein | – | Twitch OAuth2 Client-ID für den automatischen IGDB-Spieleimport (über optionales K8s-Secret `hall-of-game-igdb`) |
| `Igdb__ClientSecret` | Nein | – | Twitch OAuth2 Client-Secret für den automatischen IGDB-Spieleimport (über optionales K8s-Secret `hall-of-game-igdb`) |
| `Database__AutoMigrate` | Nein | `false` | Führt bei `true` beim Start `Database.MigrateAsync()` aus (im `k8s/deployment.yaml` aktiv) |
| `ASPNETCORE_HTTP_PORTS` | Nein | `8080` | Interner HTTP-Port im Container |
| `ASPNETCORE_ENVIRONMENT` | Nein | `Production` | ASP.NET-Core-Laufzeitumgebung |

---

## 6. Hinweise für OpenShift & lokalen Docker-Test

- **OpenShift-Kompatibilität**: Das Image läuft als Non-Root auf Port `8080`, besitzt gruppenlesbare Rechte (`chgrp -R 0 /app && chmod -R g+rX /app`) und verzichtet im `Deployment` auf eine fest kodierte `runAsUser`-UID – damit ist es mit OpenShifts `restricted-v2`-SCC kompatibel. Für den externen Zugriff wird auf OpenShift statt `k8s/ingress.yaml` (Traefik) eine OpenShift-`Route` auf den Service `hall-of-game` angelegt.
- **Lokaler Docker-Build zum Testen**:
  ```bash
  docker build -t hallofgame:local .
  docker run --rm -p 8080:8080 \
    -e ConnectionStrings__DefaultConnection="Host=host.docker.internal;Port=5432;Database=hall_of_game;Username=postgres;Password=CHANGE_ME" \
    -e Database__AutoMigrate=true \
    hallofgame:local
  ```
