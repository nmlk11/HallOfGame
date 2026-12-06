# hallOfGameUi (React + TypeScript Frontend)

Frontend für **Hall of Game** auf Basis von **React 19**, **TypeScript**, **Vite 8**, **Tailwind CSS v4** und **DaisyUI v5**.

## Lokale Skripte & Ports
- **Standard-Port (Dev-Server):** `http://localhost:5173`
- `pnpm install` – Abhängigkeiten installieren
- `pnpm dev` – Lokalen Vite-Entwicklungsserver starten
- `pnpm lint` – ESLint (inkl. React-Compiler-Regeln) prüfen
- `pnpm build` – TypeScript-Prüfung (`tsc -b`) und Production-Build erstellen
- `pnpm preview` – Gebauten Production-Stand lokal testen

## Ordnerstruktur (`src/`)
- `api/` – Zentraler HTTP-Client (`VITE_API_BASE_URL`)
- `components/` – Navigation (`Navbar`), Cover-/Status-Badges und Modals (`GameFormModal`, `PromoteToTimelineModal`, `ConfirmDeleteModal`)
- `hooks/` – Wiederverwendbares Daten-Fetching (`useAsyncData`)
- `pages/` – Seitenansichten (`TimelinePage`, `HallOfFamePage`, `BacklogPage`, `AdminPage`)
- `types/` – TypeScript-Modelle, Status-Metadaten und Datumsformatierung

## Weiterführende Dokumentation
- Setup & `.env`-Konfiguration: [`../docs/setup/local-development.md`](../docs/setup/local-development.md)
- Architektur: [`../docs/architecture/overview.md`](../docs/architecture/overview.md)
- API-Schnittstelle: [`../docs/api/endpoints.md`](../docs/api/endpoints.md)
