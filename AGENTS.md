# Hinweise für KI-Agenten

Esskompass ist ein deutschsprachiges Ernährungstagebuch zum Selbstbetreiben (Next.js, SQLite). Wer dich beauftragt, ist oft kein Entwickler: Erkläre kurz und auf Deutsch, führe Schritte selbst aus, statt sie aufzuzählen. Ausführlich steht alles im [README](README.md).

## Regeln

- **Schlüssel und Passwörter:** Lies die `.env` nicht aus und gib ihre Werte nie aus. Bitte nie darum, einen API-Schlüssel oder ein Passwort in den Chat zu schreiben. Den Schlüssel trägt der Mensch selbst ein, du nennst nur Datei und Zeile. Willst du wissen, ob er da ist, lies das Startprotokoll.
- **Vorher fragen:** Programme installieren, einen Port ins Internet freigeben, Daten löschen, kostenpflichtige Dienste nutzen.
- **Daten schützen:** `docker compose down -v`, `docker volume rm` und das Löschen von `.local-data/` vernichten das Tagebuch. Vor jedem Update sichern.
- Gibt es schon eine `.env`, einen Container `esskompass` oder ein Volume `esskompass-data`, ist die App vermutlich schon eingerichtet. Nichts überschreiben, erst nachfragen.

## Einrichten

1. **Weg wählen.** Läuft Docker (`docker info`), nimm Docker. Sonst Node.js 24 oder neuer (`node --version`). Fehlt beides, frag, was installiert werden soll.
2. **Ordner wählen.** Hat der Mensch keinen genannt, nimm `esskompass` in seinem Benutzerordner und sag es ihm. Keinen Temp-Ordner und möglichst keinen mit Cloud-Abgleich: Ohne Docker liegt das Tagebuch darin (`.local-data/`). Hast du das Projekt schon woandershin geladen, verschieb es jetzt, vor dem ersten Start.
3. **Vorlage kopieren:** `.env.example` nach `.env`.
4. **Fremde Schlüssel prüfen (nur ohne Docker).** Umgebungsvariablen des Rechners haben Vorrang vor der `.env`. Schau nach, ob `DEEPSEEK_API_KEY`, `OPENAI_API_KEY` oder `OPENCODE_API_KEY` dort gesetzt sind, nur ob, nie den Wert. Wenn ja, frag, ob der Esskompass diesen Schlüssel benutzen und Kosten darauf verursachen darf. Bis zu einem Ja: `PHOTO_AI_PROVIDER=aus` in die `.env`.
5. **Port prüfen.** Vorgabe ist 3000. Ist er belegt, beende nichts, sondern nimm einen freien, zum Beispiel 3001. Alle Adressen unten ändern sich dann mit.
   - Docker Compose und ohne Docker: `ESSKOMPASS_PORT=3001` in die `.env`.
   - Docker ohne Compose: `-p 3001:3000` im Befehl.
6. **Starten.** Bauen dauert einige Minuten, setz dein Zeitlimit für Befehle entsprechend hoch.
   - Docker Compose: `docker compose up -d --build`
   - Docker ohne Compose: siehe README, „Kein `docker compose` vorhanden?“
   - Ohne Docker: `npm ci`, `npm run build`, dann `npm start`. Meldungen zu veralteten Paketen (`deprecated`, `DEP0205`) sind normal.
   - Ohne Docker läuft die App nur, solange ihr Prozess läuft, und dein Hintergrundprozess kann mit deiner Sitzung enden. Beende ihn deshalb nach der Prüfung (nur deinen eigenen) und lass den Menschen die App selbst in einem eigenen Fenster starten: unter Windows mit Doppelklick auf `start.bat`, sonst mit `npm start` im Projektordner. So startet er sie auch nach einem Neustart des Rechners. Der Einrichtungscode bleibt dabei gültig.
   - Ohne Docker hört die App auf allen Netzwerkadressen des Rechners, siehe README, „Start ohne Docker“.
7. **Prüfen:** `http://localhost:3000/api/health` antwortet mit `{"status":"ok"}`. Im Startprotokoll (`docker compose logs esskompass`, ohne Docker die Ausgabe von `npm start`) stehen Zeilen mit `[Esskompass]`: erlaubte Adressen, KI, Whisper, Einrichtungscode. Ohne JavaScript abgerufen zeigt `/login` „Willkommen zurück.“, im Browser steht dort die Einrichtung.
8. **Einrichtungscode nennen:** `docker compose exec esskompass cat /data/setup-code`, ohne Docker steht er in `.local-data/setup-code`. Der Mensch öffnet `http://localhost:3000/login`, trägt den Code ein und wählt sein Passwort selbst (mindestens 12 Zeichen). Leg das Konto nicht selbst an, auch nicht zum Testen: Der Code gilt nur einmal.
9. **KI-Zugang anbieten.** Ohne ihn gehen Tagebuch, Suche, Barcode und Rezepte. Für Sprache, Text und Foto braucht es einen Schlüssel von DeepSeek, OpenAI oder OpenCode Zen, abgerechnet nach Verbrauch. Der Mensch trägt ihn in die `.env` ein, du startest neu, er tippt in der App unter Profil → KI und Sprache auf „KI testen“. Steht dort noch `PHOTO_AI_PROVIDER=aus`, muss es weg.

Nach jeder Änderung an der `.env`: `docker compose up -d` (ein `docker restart` liest sie nicht neu ein), ohne Docker die App beenden und neu starten.

## Zugriff vom Handy

Jede Adresse außer `localhost` muss genau so in `APP_ORIGINS` stehen, wie sie in der Browserzeile steht. Das Mikrofon geben Browser nur über HTTPS oder auf `localhost` frei. Für das Handy braucht es deshalb einen Reverse-Proxy, ein privates Netz mit HTTPS oder einen Tunnel. Öffne nie einfach Port 3000 im Router.

## Sichern und aktualisieren

Die Befehle zum Sichern, Aktualisieren und Zurückspielen stehen im README unter „Sichern und aktualisieren“. Halte dich an die Reihenfolge:

1. App anhalten, den ganzen Datenordner an einen Ort außerhalb des Projektordners kopieren, samt `esskompass.sqlite-wal` und `-shm`, falls vorhanden. Prüfen, dass Zahl und Größe der Dateien übereinstimmen.
2. Erst dann `git pull`. Meldet Git eigene Änderungen, nichts verwerfen, sondern nachfragen.
3. Neu bauen und starten, `/api/health` prüfen. Die Datenbank passt sich beim Start selbst an.

## Am Code arbeiten

Aufbau und Routen: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md). Prüfungen: README, „Entwicklung und Tests“. Tests nie gegen den echten Datenordner laufen lassen.
