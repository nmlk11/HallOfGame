---
trigger: always_on
description: Stellt sicher, dass die Projektdokumentation in docs/ und den READMEs bei Code-Änderungen laufend aktualisiert wird.
---

# Dokumentation laufend pflegen

Code-Änderungen gelten erst dann als abgeschlossen, wenn die zugehörige Dokumentation geprüft und bei Bedarf aktualisiert wurde.

## 1. Zuständigkeiten im Repository
- **`docs/api/`:** Bei Änderungen an Endpunkten, Payloads, Statuscodes oder Authentifizierung in `hallOfGameApi`.
- **`docs/architecture/`:** Bei neuen Services, Datenbank-Schema-Änderungen, neuen Abhängigkeiten oder grundlegenden Datenfluss-Änderungen.
- **`docs/setup/`:** Bei neuen Umgebungsvariablen (`.env`), Docker-Anpassungen oder geänderten Build-/Start-Befehlen.
- **`hallOfGameUI/README.md` & `hallOfGameApi/README.md`:** Nur bei Änderungen an lokalen Skripten, Ports oder Ordnerstrukturen.

## 2. Regeln für Aktualisierungen
- **Keine Redundanz:** Dokumentiere Schnittstellen zwischen Frontend und Backend ausschließlich zentral unter `docs/api/`, niemals doppelt in den Unterordnern.
- **Präzise & knapp:** Aktualisiere bestehende Abschnitte direkt, statt Änderungshistorien ans Ende von Dateien anzuhängen.
- **Abschluss-Check:** Prüfe vor dem Beenden einer Aufgabe immer, welche Dateien in `docs/` durch deine Änderungen betroffen sind, passe sie an und nenne die aktualisierten Doku-Dateien in deiner Abschlussantwort.