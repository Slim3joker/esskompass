# Esskompass auf Unraid

Diese Anleitung beschreibt den Betrieb mit dem Deploy-Skript aus `deploy/`: Du schiebst den Code per Git auf deinen Server, der baut das Image, prüft es in einem Testcontainer, sichert die Daten und tauscht erst dann den laufenden Container. Ohne Unraid gilt dasselbe auf jedem Linux-Server mit Docker, Git und Bash. Wer nur einmal bauen und starten will, folgt dem [Schnellstart im README](../README.md#schnellstart-mit-docker).

Platzhalter:

| Platzhalter | Bedeutung |
|---|---|
| `<SERVER-IP>` | Adresse deines Servers im Heimnetz |
| `<APPDATA>` | dein Ordner für Anwendungsdaten (bei Unraid der appdata-Share) |
| `<deine-domain>` | die Adresse, unter der du die App von außen aufrufst |

## Ordner

Alles liegt unter `<APPDATA>/esskompass`:

| Pfad | Inhalt |
|---|---|
| `data/esskompass.sqlite` | Datenbank |
| `data/photos/` | Fotos |
| `repo.git/` | Git-Repository, auf das du schiebst |
| `deploy/app.env` | Umgebungsvariablen des Containers |
| `deploy/current-commit` | zuletzt erfolgreich veröffentlichter Stand |
| `releases/` | ausgepackte Stände |
| `backups/` | Datensicherung vor jedem Tausch |

`releases/` und `backups/` wachsen mit jedem Deploy. Räume sie gelegentlich selbst auf.

## Einmalig einrichten

Auf dem Server:

```bash
export ESSKOMPASS_ROOT=<APPDATA>/esskompass
mkdir -p "$ESSKOMPASS_ROOT/deploy"
git init --bare "$ESSKOMPASS_ROOT/repo.git"
touch "$ESSKOMPASS_ROOT/deploy/app.env"
chmod 600 "$ESSKOMPASS_ROOT/deploy/app.env"
```

In `deploy/app.env` mindestens die Adressen eintragen, unter denen du die App aufrufst. Alle Variablen erklärt das [README](../README.md#umgebungsvariablen).

```
APP_ORIGINS=http://<SERVER-IP>:8410,https://<deine-domain>
```

Werte ohne Anführungszeichen. `APP_DATA_DIR` hier nicht setzen.

Den Hook von deinem Rechner aus dem Projektordner auf den Server kopieren und dort ausführbar machen:

```bash
scp deploy/post-receive root@<SERVER-IP>:<APPDATA>/esskompass/repo.git/hooks/post-receive
ssh root@<SERVER-IP> chmod +x <APPDATA>/esskompass/repo.git/hooks/post-receive
```

Der Hook nimmt als App-Ordner den Ordner, in dem `repo.git` liegt.

## Veröffentlichen

```bash
git remote add server root@<SERVER-IP>:<APPDATA>/esskompass/repo.git
git push server main
```

Der Hook reagiert nur auf den Zweig `main`. `deploy/deploy.sh` macht dann:

1. den Stand nach `releases/` auspacken und das Image bauen,
2. einen Testcontainer ohne API-Schlüssel starten und `server/smoke.mjs` darin laufen lassen,
3. den laufenden Container stoppen und `data/` nach `backups/` packen,
4. den neuen Container starten und prüfen,
5. bei einem Fehler den alten Container und, falls der neue schon lief, die gesicherten Daten zurückholen.

Der Container heißt `esskompass` und läuft auf Port 8410. Für einen anderen Port trägst du in `repo.git/hooks/post-receive` vor der Zeile `while read` ein: `export ESSKOMPASS_PORT=3000`. Einen vorhandenen Container gleichen Namens, der nicht von diesem Skript stammt, ersetzt es nicht.

Denselben Stand erneut veröffentlichen, zum Beispiel nach einer Änderung an `app.env`:

```bash
export ESSKOMPASS_ROOT=<APPDATA>/esskompass
export ESSKOMPASS_PORT=8410   # hier denselben Port wie im Hook
SHA=$(git --git-dir="$ESSKOMPASS_ROOT/repo.git" rev-parse refs/heads/main)
git --git-dir="$ESSKOMPASS_ROOT/repo.git" show "$SHA:deploy/deploy.sh" | bash -s -- "$SHA"
```

Ein `docker restart` liest `app.env` **nicht** neu ein, der Container muss neu erstellt werden.

## Erste Anmeldung

`http://<SERVER-IP>:8410/login` öffnen, dann auf dem Server:

```bash
cat <APPDATA>/esskompass/data/setup-code
```

Code eintragen und ein Passwort mit mindestens 12 Zeichen wählen. Die Datei wird dabei gelöscht. Eine Anmeldung gilt 60 Tage je Gerät.

## Zugriff von außen (Cloudflare Tunnel)

1. Im Tunnel einen öffentlichen Hostnamen für `<deine-domain>` anlegen, Dienst `HTTP`, Ziel `<SERVER-IP>:8410`.
2. `https://<deine-domain>` in `APP_ORIGINS` eintragen.
3. Den Container neu erstellen (siehe oben).

Mikrofon und Spracherkennung brauchen HTTPS. Gib den Port 8410 nicht selbst ins Internet frei.

## KI-Zugang und Whisper

Beispiele für `deploy/app.env`, jeweils nur einen Anbieter brauchst du:

```
PHOTO_AI_PROVIDER=deepseek
DEEPSEEK_API_KEY=<dein-schlüssel>
```

```
PHOTO_AI_PROVIDER=openai
OPENAI_API_KEY=<dein-schlüssel>
```

Eigener Whisper-Server (OpenAI-kompatibel), vom Container aus erreichbar:

```
WHISPER_URL=http://<SERVER-IP>:<PORT>
```

## Im Alltag

```bash
docker ps --filter name=esskompass
docker logs --tail 50 esskompass
docker restart esskompass
```

Zweites Konto entfernen (vorher sichern, es gibt kein Zurück):

```bash
docker exec esskompass node server/remove-account.mjs                      # Konten anzeigen
docker exec esskompass node server/remove-account.mjs "Name"               # Probelauf
docker exec esskompass node server/remove-account.mjs "Name" --wirklich    # löschen
```
