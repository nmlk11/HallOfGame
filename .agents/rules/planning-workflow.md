---
trigger: always_on
description: Erzwingt strukturierte Planung in Markdown-Dateien unter docs/plans/ vor der Implementierung.
---

# Planungs-Workflow

Bei neuen Features, größeren Refactorings oder architektonischen Änderungen darfst du **nicht sofort Code schreiben**. Folge stattdessen zwingend diesem Ablauf:

## 1. Planungsdatei erstellen
- Lege im Verzeichnis `docs/plans/` eine neue Markdown-Datei an.
- Namensschema: `YYYY-MM-DD-<kurzer-feature-name>.md` (z. B. `2026-12-05-user-auth.md`).
- Falls für die Aufgabe bereits eine Planungsdatei existiert, aktualisiere diese, statt eine neue anzulegen.

## 2. Aufbau des Plans
Strukturiere die Planungsdatei immer nach diesem Muster, damit sie leicht lesbar und editierbar bleibt:
- **Ziel & Kontext:** Was soll erreicht werden und warum?
- **Betroffene Bereiche:** Trennung zwischen `hallOfGameUI` (Frontend), `hallOfGameApi` (Backend) und Schnittstellen.
- **Offene Fragen / Entscheidungen:** Punkte, bei denen der Nutzer eine Auswahl treffen soll.
- **Umsetzungsschritte (Checkliste):** Kleinteilige, abhakbare Schritte mit `- [ ]`.

## 3. Freigabe abwarten & Iterieren
- Nachdem du den Plan geschrieben oder aktualisiert hast, informiere den Nutzer kurz über den Dateipfad und **stoppe die Ausführung**, bis der Nutzer den Plan freigibt oder die Datei manuell angepasst hat.
- Lies vor dem Start der Implementierung die Planungsdatei immer erneut ein, um manuelle Änderungen des Nutzers zu berücksichtigen.
- Hake während der Umsetzung erledigte Schritte in der Planungsdatei laufend ab (`- [x]`).