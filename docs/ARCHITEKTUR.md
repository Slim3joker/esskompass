# Architektur

Eine Next.js-Anwendung (App Router, React, TypeScript) mit eigenem Node-Server, im Docker-Image gebaut als `standalone`. Gespeichert wird in SQLite über das eingebaute `node:sqlite`, Fotos liegen als Dateien daneben. Es gibt keinen zweiten Dienst, nur optional einen Whisper-Server und den KI-Anbieter.

```
Browser (PWA)                     KI-Assistent (MCP)
     │  Cookie-Sitzung                 │  Bearer-Schlüssel
     ▼                                 ▼
  app/api/*  ───────────────────  app/api/mcp, app/api/upload
     │                                 │
     └──────────────► lib/ ◄───────────┘
                       │
          ┌────────────┼──────────────────────┐
          ▼            ▼                      ▼
      SQLite       photos/          KI-Anbieter, Whisper,
  (APP_DATA_DIR)  (APP_DATA_DIR)      Open Food Facts
```

## Ordner

| Pfad | Inhalt |
|---|---|
| `app/` | Seiten (`/`, `/login`), Web-Manifest und API-Routen |
| `components/esskompass/` | die Oberfläche der App, `home.tsx` hält die vier Bereiche zusammen |
| `components/ui/` | Bausteine von shadcn/ui |
| `lib/` | Fachlogik, Anmeldung, Speicher, KI-Anbindung |
| `db/schema.ts` | Tabellen (Drizzle, nur für Schema und Migrationen) |
| `drizzle/` | SQL-Migrationen, werden beim Start angewendet |
| `data/` | BLS, Purine, Portionsgewichte |
| `server/` | Skripte, die im Container laufen |
| `scripts/` | Entwickler-Skripte (Symbole, Portionsgewichte) |
| `tests/` | Prüfungen als einfache Node-Skripte |
| `deploy/` | Deploy-Skript und Git-Hook |

### Wichtige Module in `lib/`

| Datei | Aufgabe |
|---|---|
| `entry.ts` | Eintrag anlegen, bestätigen, ändern, wiederholen, löschen. Gemeinsam für App und MCP |
| `photo-provider.ts` | Wahl des KI-Anbieters aus der Umgebung |
| `startup.ts`, `env.ts` | Startmeldung (was ist eingerichtet, was fehlt), Umgebungswerte säubern |
| `photo-analysis.ts`, `photo-analysis-server.ts` | Antwortschema der KI, Anfrage für Text und Foto |
| `nutrition.ts` | Datentypen (zod), Kalorienformel, Nährwertrechnung |
| `estimate.ts`, `estimate-store.ts` | Verbrauchsschätzung und bestätigtes Ziel |
| `catalog.ts`, `portions.ts` | Suche im BLS, Stück- und Portionsgewichte |
| `auth.ts`, `tokens.ts`, `rate-limit.ts` | Konten, Sitzungen, Einladung, Assistenten-Schlüssel, Grenzen |
| `database.ts`, `storage.ts` | SQLite, Migrationen, Fotoablage, Herkunftsprüfung |
| `uploads.ts`, `drafts.ts`, `readings.ts` | vorab geladene Fotos, offene Entwürfe, Tageswerte |
| `mcp-tools.ts` | die MCP-Werkzeuge |
| `transcribe.ts`, `speech-input.ts`, `audio-recorder.ts` | Whisper, Browser-Spracherkennung, Aufnahme |

## Datenmodell

Jede Inhaltstabelle hat eine Spalte `user`. Das erste Konto heißt intern `owner`, das zweite bekommt eine zufällige Kennung.

| Tabelle | Inhalt |
|---|---|
| `profiles` | ein Profil je Nutzer als JSON |
| `meals` | Mahlzeiten: `id`, `user`, `date`, `data` (JSON mit Zutaten und Nährwerten), `photo` |
| `library` | Favoriten und Rezepte, `kind`, `data`, `shared` |
| `daily` | je Tag Wasser, Gewicht, `complete` (0 offen, 1 vollständig, 2 niedrig, aber bestätigt) |
| `targets` | bestätigtes Tagesziel samt Ziel und Datum |
| `readings` | Messwerte von Assistenten: Energie, Schlaf, Body Battery, HRV, Gewicht, Wasser |
| `drafts` | noch nicht gespeicherte Einträge mit Rückfrage |
| `write_keys` | Schutz vor doppelten Einträgen |
| `uploads` | vorab hochgeladene Fotos |
| `api_tokens` | Schlüssel für Assistenten (nur SHA-256) |
| `auth_accounts` | Konten mit Salz, scrypt-Hash, Name |
| `auth_sessions` | Sitzungen (nur SHA-256) mit Ablauf |
| `auth_attempts` | Anmeldeversuche für die Sperre |
| `invites` | offener Einladungscode (nur SHA-256) |
| `_esskompass_migrations` | angewendete Migrationen mit Prüfsumme |

Die Datenbank läuft im WAL-Modus. Fotos liegen unter `photos/<SHA-256 des Schlüssels>.photo`, mit einer JSON-Kopfzeile für den Bildtyp.

`drizzle-kit` erzeugt aus `db/schema.ts` die Migrationen (`npm run db:generate`). Zur Laufzeit liest `lib/database.ts` die SQL-Dateien selbst. Eine angewendete Migration darf nicht mehr geändert werden.

## Routen

Die Antworten sind JSON, außer beim Foto. Der Export kommt als Datei zum Herunterladen. „Sitzung“ heißt Anmelde-Cookie, „Schlüssel“ heißt `Authorization: Bearer`.

| Route | Methoden | Zugang | Zweck |
|---|---|---|---|
| `/api/health` | GET | offen | Lebenszeichen |
| `/api/auth` | GET, POST, DELETE | offen / Sitzung | Status, Einrichten, Anmelden, Beitreten, Abmelden |
| `/api/account` | GET, POST, DELETE | Sitzung | Name, Passwort, Einladung |
| `/api/state` | GET, POST, PATCH, DELETE | Sitzung | Tagesansicht, Profil, Mahlzeiten |
| `/api/meal/quick` | POST, DELETE | Sitzung | Schnell-Eintrag, Bestätigung, Entwurf verwerfen |
| `/api/meal/repeat` | POST | Sitzung | Mahlzeit erneut eintragen |
| `/api/meal/share` | POST | Sitzung | „Gemeinsam gekocht“ |
| `/api/meal/analyze` | GET, POST | Sitzung | Vorschlag aus Beschreibung |
| `/api/photo` | GET | Sitzung | gespeichertes Foto |
| `/api/photo/analyze` | GET, POST | Sitzung | Vorschlag aus Foto |
| `/api/transcribe` | GET, POST | Sitzung | Spracherkennung über Whisper |
| `/api/setup` | GET, POST | Sitzung | Stand von KI und Whisper, Probelauf (nur erstes Konto) |
| `/api/daily` | POST | Sitzung | Wasser, Gewicht, Tag vollständig |
| `/api/estimate` | POST | Sitzung | Zielvorschlag übernehmen oder zurücksetzen |
| `/api/foods` | GET | Sitzung | Suche im BLS |
| `/api/barcode` | GET | Sitzung | Open Food Facts |
| `/api/purines` | GET | Sitzung | Purin-Lexikon |
| `/api/library` | POST, PATCH, DELETE | Sitzung | Favoriten, Rezepte, Teilen |
| `/api/export` | GET | Sitzung | Datenexport |
| `/api/tokens` | GET, POST, DELETE | Sitzung | Assistenten-Schlüssel |
| `/api/upload` | POST | Schlüssel | Foto vorab hochladen |
| `/api/mcp` | POST | Schlüssel | MCP (Streamable HTTP, zustandslos) |

`lib/storage.ts` hält die gemeinsamen Prüfungen: `user()` liest die Sitzung, `origin()` lehnt schreibende Aufrufe fremder Herkunft ab (`APP_ORIGINS`, `Sec-Fetch-Site`). Der Kopf `x-ess-account` nennt das Konto, das die offene Seite zeigt. Passt es nicht zur Sitzung, antwortet der Server mit 409 und die Seite lädt neu.

## Ablauf eines Eintrags

Schnell-Eintrag und MCP-Werkzeug `essen_eintragen` laufen durch `enterMeal()` in `lib/entry.ts`:

1. **Eingabe prüfen.** Text oder hochgeladenes Foto muss da sein. Entwürfe älter als sieben Tage werden entfernt.
2. **Kennung belegen.** Ein Schlüssel aus Kennung und Inhalt landet in `write_keys`, noch bevor die KI läuft. Gleichzeitige Wiederholungen erzeugen so keinen zweiten Eintrag. Ohne Kennung gilt derselbe Text zehn Minuten lang als doppelt.
3. **Datum und Uhrzeit bestimmen.** Aus der Eingabe, sonst aus dem Text, sonst jetzt (Europe/Berlin).
4. **KI fragen.** Text oder Foto geht an den eingestellten Anbieter. Die Antwort wird gegen ein Schema geprüft. Bei ungültiger Antwort gibt es einen zweiten Versuch, je Anfrage gilt eine Zeitgrenze von 45 Sekunden.
5. **Mahlzeit bauen.** Zutaten mit exakt und eindeutig gleichem Namen im BLS bekommen dessen Werte, der Rest bleibt als Schätzung gekennzeichnet. Die Summen rechnet der Server.
6. **Nachfragen?** Je nach Einstellung entsteht ein Entwurf in `drafts`. `confirmDraft()` speichert ihn, mit einer Antwort fragt es die KI vorher erneut.
7. **Speichern.** Zeile in `meals`, Foto in `photos/`. Scheitert das Foto, wird die Zeile wieder entfernt.
8. **Kennung abschließen.** Bei einem Fehler wird sie freigegeben, damit ein neuer Versuch möglich ist.

Das ausführliche Formular geht einen anderen Weg: `/api/meal/analyze` oder `/api/photo/analyze` liefern nur einen Vorschlag, gespeichert wird erst über `/api/state`.

## Betrieb

- Das Docker-Image ist zweistufig, läuft als Benutzer 10001 und hat eine Prüfung auf `/api/health`.
- Die Minutenlimits liegen im Arbeitsspeicher, also gilt: eine Instanz je Datenordner.
- `server/smoke.mjs` prüft einen frischen Testcontainer von außen wie ein Nutzer.
- `server/remove-account.mjs` entfernt das zweite Konto.
- `server/import-profile.mjs` ist ein einmaliges Hilfsskript, um ein Profil aus einer früheren Installation in eine leere Datenbank zu übernehmen.
