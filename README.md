# Esskompass

Ein deutschsprachiges Ernährungstagebuch zum Selbstbetreiben. Du sagst oder tippst, was du gegessen hast, oder machst ein Foto, und die App schätzt Mengen und Kalorien. Nachschlagen kannst du im Bundeslebensmittelschlüssel (BLS 4.0). Deine Daten liegen in einer SQLite-Datei auf deinem eigenen Server.

**Schnell loslegen:** [von einer KI einrichten lassen](#von-einer-ki-einrichten-lassen) oder [selbst mit Docker](#schnellstart-mit-docker). Vorher ansehen: [Demo mit erfundenen Daten](https://esskompass.hakanai.de).

Die App ist eine Web-App für Handy und Desktop. Ein Server ist ein Haushalt: ein erstes Konto und höchstens ein zweites.

> **Keine medizinische Beratung.** Alle Kalorien, Nährwerte, Ziele und Purinwerte sind Orientierungswerte oder Schätzungen, keine Messungen. Esskompass stellt keine Diagnosen, gibt keine Behandlungsempfehlungen und prüft keine Allergien. Bei Erkrankungen, in Schwangerschaft und Stillzeit oder bei Essstörungen wende dich an Ärztin, Arzt oder Ernährungsfachkraft.

Ohne API-Schlüssel laufen Tagebuch, Lebensmittelsuche, Barcode, Rezepte, Verlauf und Purin-Lexikon. Die KI-Eingabe per Sprache, Text und Foto braucht den Zugang zu einem KI-Anbieter, abgerechnet nach Verbrauch. Wie das geht, steht unter [KI-Zugang einrichten](#ki-zugang-einrichten). Einen eigenen Whisper-Server brauchst du nicht.

- [Funktionen](#funktionen)
- [Zwei Konten und Teilen](#zwei-konten-und-teilen)
- [Ess-Typ: Ziel und Verbrauch](#ess-typ-ziel-und-verbrauch)
- [Wo läuft das?](#wo-läuft-das)
- [Schnellstart mit Docker](#schnellstart-mit-docker)
- [Start ohne Docker](#start-ohne-docker)
- [Sichern und aktualisieren](#sichern-und-aktualisieren)
- [Von einer KI einrichten lassen](#von-einer-ki-einrichten-lassen)
- [KI-Zugang einrichten](#ki-zugang-einrichten)
- [Eigener Whisper-Server (freiwillig)](#eigener-whisper-server-freiwillig)
- [Wenn etwas hakt](#wenn-etwas-hakt)
- [Entwicklung und Tests](#entwicklung-und-tests)
- [Umgebungsvariablen](#umgebungsvariablen)
- [Zugang für KI-Assistenten (MCP)](#zugang-für-ki-assistenten-mcp)
- [Datenfluss zu KI-Anbietern und Diensten](#datenfluss-zu-ki-anbietern-und-diensten)
- [Sicherheit und Speicherung](#sicherheit-und-speicherung)
- [Grenzen](#grenzen)
- [Datenquellen und Lizenzen](#datenquellen-und-lizenzen)

Aufbau, Datenmodell und Routen beschreibt [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md), den Betrieb auf Unraid [docs/unraid.md](docs/unraid.md).

## Funktionen

Die App hat vier Bereiche in der unteren Leiste (Heute, Suchen, Verlauf, Profil) und in der Mitte den Mikrofon-Knopf.

### Schnell-Eintrag

Der Mikrofon-Knopf öffnet ein Eingabefeld und startet die Aufnahme. Fehlt der KI-Zugang noch, sagt die App das gleich an dieser Stelle und bietet das Eintragen von Hand an. Welche Erkennung läuft, hängt davon ab, was vorhanden ist:

1. Ist ein eigener Whisper-Server eingerichtet (`WHISPER_URL`), nimmt der Browser den Ton auf (höchstens zwei Minuten), der Server leitet ihn an Whisper weiter und der Text erscheint im Feld.
2. Sonst nutzt die App die Spracherkennung des Browsers, falls es eine gibt.
3. Sonst tippst du.

Mit „Fertig“ wertet die KI den Text aus und speichert die Mahlzeit direkt. Danach kannst du den Eintrag kurz über „Rückgängig“ wieder entfernen. Aufnahmen, die Whisper nicht verarbeiten konnte, bleiben bis zum Neuladen der Seite liegen, damit du sie noch einmal erkennen lassen kannst.

Aus dem Text liest die App außerdem:

- **Uhrzeit:** „um 21 Uhr“, „12 Uhr 30“, „halb neun“, „21:30“. Ohne Uhrzeit setzen Wörter wie Frühstück (08:00), mittags (12:30), nachmittags (15:30) oder abends (19:00) einen üblichen Zeitpunkt, sonst gilt jetzt.
- **Tag:** „gestern“ und „vorgestern“, solange in der App der heutige Tag gewählt ist. Formulierungen wie „Reste von gestern“ zählen nicht.
- **Kategorie:** nach der Uhrzeit. 04:00 bis 10:29 Frühstück, 10:30 bis 14:59 Mittagessen, ab 17:00 Abendessen, sonst Snack.

Zeiten und Tage rechnet der Server in der Zeitzone Europe/Berlin.

Heißt eine erkannte Zutat genau so wie ein BLS-Eintrag, übernimmt die App dessen Nährwerte. Sonst bleibt es eine als „KI-Schätzung“ gekennzeichnete Angabe.

### Nachfragen und Entwürfe

Im Profil stellst du ein, ob die KI nachfragen soll:

| Einstellung | Verhalten |
|---|---|
| Nie | trägt eine übliche Portion ein |
| Nur wenn unklar (Vorgabe) | stellt eine Rückfrage, wenn eine fehlende Angabe die Kalorien um mehr als etwa 25 % verändern würde |
| Immer bestätigen | speichert erst nach deinem Okay |

Die Einstellung gilt für den Schnell-Eintrag und für Einträge über KI-Assistenten. Unbeantwortete Rückfragen und Entwürfe stehen auf der Startseite unter „Noch nicht gespeichert“ und verfallen nach sieben Tagen.

Doppelte Einträge werden abgefangen: Eine Wiederholung mit derselben Kennung erzeugt keinen zweiten Eintrag, ohne Kennung gilt derselbe Text binnen zehn Minuten als doppelt.

### Eintragen mit Vorschau: Beschreibung, Foto, von Hand

Über „Foto oder selbst eintragen“ kommst du zum ausführlichen Formular.

- **Mit KI eintragen:** Essen beschreiben oder mit der Browser-Spracherkennung diktieren (bis 2000 Zeichen). Die KI macht einen Vorschlag mit Zutaten und Mengen, den du änderst und erst dann übernimmst.
- **Foto:** aufnehmen oder auswählen (JPG, PNG, WebP bis 25 MB). Der Browser verkleinert das Bild auf höchstens 1600 Pixel Kantenlänge und kodiert es neu, dabei fallen die Kameradaten weg. „Foto analysieren“ schätzt Speisen und Mengen, optional mit einem Hinweis wie „mit 1 EL Öl“. Ein Foto kannst du auch nur speichern und später auswerten.
- **Zutat ändern:** Jede erkannte oder gespeicherte Zutat lässt sich durch einen BLS-Eintrag ersetzen, die Menge bleibt. Findet die Suche zum Namen nichts, probiert sie das Grundwort („Mischweizenbrot“ wird zu „brot“) und sagt dir, wonach sie gesucht hat.
- **Von Hand:** Name, Kalorien und auf Wunsch die weiteren Nährwerte.

Pro Konto läuft je eine Text- und eine Fotoanalyse gleichzeitig, höchstens sechs pro Minute.

### Tagebuch

- Tagesbilanz mit Kalorien, Ziel, Protein, Fett und Kohlenhydraten, weitere Nährwerte aufklappbar. Fehlende Werte zählen nicht als null, sondern werden als fehlend markiert.
- Jeden Tag wählbar, auch in der Zukunft für geplante Einträge.
- **Nochmal heute** und **Zuletzt gegessen** tragen eine frühere Mahlzeit ohne KI und ohne Foto erneut ein.
- Bearbeiten, **Erneut vorbereiten** (als Vorlage für einen neuen Eintrag) und Löschen samt Foto.
- Die Karte „Vorabend und Morgen“ zeigt, was du am Vorabend ab 17 Uhr gegessen hast, neben Schlaf, Energie und Body Battery. Schlaf, Energie und Body Battery kommen nur über den [Zugang für KI-Assistenten](#zugang-für-ki-assistenten-mcp) in die App.

### Lebensmittelsuche

7.140 Einträge aus dem BLS 4.0 in 20 Kategorien, darunter 2.050 Menükomponenten („Gerichte“). Je Lebensmittel gibt es bis zu zwölf Werte: Kalorien, Protein, Fett, Kohlenhydrate, Ballaststoffe, Zucker, gesättigte Fettsäuren, Salz, Calcium, Eisen, Kalium und Natrium.

Für 264 Einträge gibt es zusätzlich Stück- oder Portionsgewichte, auch halbe Stücke. Die Gewichte sind Schätzungen mit genannter Quelle. Für alles andere kannst du eine eigene Portionsgröße festlegen.

Den Stern tippen speichert einen Favoriten. Unter „Eigene“ legst du Lebensmittel mit den Werten vom Etikett an, sie werden als „Eigene Angaben“ gekennzeichnet.

### Barcode

Ziffern eingeben (8 bis 14) oder den Barcode fotografieren. Das Auslesen aus dem Foto braucht einen Browser mit `BarcodeDetector`, die Zifferneingabe geht immer. Der Server fragt Open Food Facts und merkt sich Treffer bis zu 24 Stunden. Zwischen zwei neuen Abfragen liegen mindestens 4,5 Sekunden. Die Angaben stammen von der Community, vergleiche sie mit der Verpackung und wähle, ob sie je 100 g oder je 100 ml gelten.

### Rezepte

Zutaten zu einer Mahlzeit sammeln und mit einer Portionszahl als Rezept speichern, auf Wunsch mit Zubereitungstext. „Mahlzeit vorbereiten“ rechnet die Zutaten auf deine Portionen um (bis 20).

### Verlauf, Trinkmenge und Gewicht

Unter „Verlauf“ siehst du die Kalorien der letzten 30 Tage, den Gewichtsverlauf der letzten 90 Tage und die [Verbrauchsschätzung](#ess-typ-ziel-und-verbrauch). Trinkmenge (0 bis 10.000 ml, mit Schnellknopf „+ 250 ml“) und Gewicht (30 bis 350 kg) trägst du je Tag ein. Getränke mit Kalorien erfasst du zusätzlich als Mahlzeit.

Der **Datenexport** liefert eine JSON-Datei mit Profil, Mahlzeiten, Favoriten, eigenen Rezepten, Tageswerten und bestätigtem Ziel. Fotos sind nicht enthalten.

### Purine und Gicht

Ein eigenes Nachschlagewerk mit 477 Datensätzen (462 Lebensmittel, 15 Getränke) aus der Purin-Datenbank von USDA und ODS-NIH, mit Umrechnung auf eine Vergleichsmenge und Quellen je Eintrag. Die Bezeichnungen sind englisch, häufige deutsche Suchwörter werden übersetzt. Es gibt bewusst keine Verknüpfung mit BLS-Lebensmitteln, keine Ampel und keine Tagesgrenze. Die allgemeinen Hinweise nennen ihre Grundlagen (S3-Leitlinie Gicht, IQWiG, NICE NG219).

### Auf dem Handy

Die App lässt sich zum Startbildschirm hinzufügen. Ein langer Druck aufs Symbol bietet „Essen sprechen“ an. Einen Offline-Betrieb gibt es nicht.

Mikrofon und Spracherkennung funktionieren im Browser nur über HTTPS oder auf `localhost`.

Unterstützt ein Browser die experimentelle Schnittstelle WebMCP (`document.modelContext`), meldet die App ein Werkzeug an, das den angezeigten Tag nur liest.

## Zwei Konten und Teilen

Das erste Konto entsteht bei der Einrichtung mit einem einmaligen Code, den der Server in die Datei `setup-code` im Datenordner schreibt.

So kommt die zweite Person dazu:

1. Erstes Konto: unter Profil den Anmeldenamen festlegen und einen **Einladungscode** erzeugen. Er gilt 24 Stunden, nur einmal, und gespeichert wird nur sein Hash.
2. Zweite Person: auf der Anmeldeseite „Ich habe einen Einladungscode“ wählen, Name und eigenes Passwort (mindestens 12 Zeichen) vergeben.
3. Ab dann gehört zur Anmeldung der Name.

**Getrennt bleiben** Profil, Tagebuch, Fotos, Gewicht, Wasser, Schlaf, Favoriten, Ziele, Entwürfe und Schlüssel für Assistenten.

**Geteilt wird nur, was du ausdrücklich teilst:**

- Beim eigenen Rezept den Schalter „Mit … teilen“ einschalten (Vorgabe aus).
- An einem Tagebucheintrag mit Zutaten **Gemeinsam gekocht** wählen und angeben, ob die Mengen der ganze Topf (für wie viele Portionen) oder nur deine Portion sind. Daraus wird ein geteiltes Rezept.

Die andere Person sieht Name, Zutaten, Mengen und gegebenenfalls die Zubereitung und trägt ihre eigenen Portionen ein. Datum, Uhrzeit, Foto, Ziele und die KI-Notizen zum Eintrag werden nicht geteilt. Ändern oder löschen kann ein geteiltes Rezept nur, wem es gehört.

Du kannst dein Passwort ändern. Das meldet alle anderen Geräte dieses Kontos ab, Schlüssel für Assistenten bleiben gültig. Jede Person nutzt am besten ihr eigenes Gerät. Zeigt ein alter Tab noch das andere Konto, wird nichts gespeichert und die Seite lädt neu.

Das zweite Konto entfernst du auf dem Server. Sichere vorher, es gibt kein Zurück:

```bash
docker exec esskompass node server/remove-account.mjs                      # Konten anzeigen
docker exec esskompass node server/remove-account.mjs "Name"               # Probelauf, ändert nichts
docker exec esskompass node server/remove-account.mjs "Name" --wirklich    # löschen
```

Das erste Konto lässt sich so nicht entfernen.

**Wer den Server betreibt, kann technisch alle Daten beider Personen lesen.** Die Beitrittsseite sagt das und nennt den KI-Anbieter, bevor jemand etwas eingibt.

## Ess-Typ: Ziel und Verbrauch

Die Logik steht in `lib/nutrition.ts` (Formel) und `lib/estimate.ts` (Schätzung aus deinen Daten).

### Startwert aus dem Profil

Grundumsatz nach Mifflin-St Jeor:

```
Grundumsatz = 10 × Gewicht (kg) + 6,25 × Größe (cm) − 5 × Alter (Jahre) + s
              s = +5 (männlich), −161 (weiblich)
Erhaltung   = Grundumsatz × Aktivität (1,2 / 1,4 / 1,6 / 1,8)
Tagesziel   = Erhaltung (halten), × 0,9 (abnehmen), × 1,1 (zunehmen)
```

**Kein Ziel** wird berechnet bei besonderem Ernährungsbedarf (dazu zählen Schwangerschaft und Stillzeit), ohne Angabe zum Geschlecht und beim Wunsch abzunehmen mit einem BMI unter 18,5. Das Profil verlangt ein Alter ab 18 Jahren.

Die Angaben zu Appetit, Zunehm-Neigung, Ernährungsform und Vorlieben werden gespeichert, gehen aber derzeit **weder in die Berechnung noch in die KI-Anfragen** ein.

### Verbrauch aus deinen Einträgen

„Dein Ess-Typ in Zahlen“ unter „Verlauf“ schätzt, was du tatsächlich verbrauchst:

```
Verbrauch = mittlere kcal der vollständigen Tage − 7700 kcal × Gewichtstrend (kg je Tag)
```

Der Trend ist eine lineare Regression über deine Gewichte.

- Betrachtet werden die letzten 28 Tage.
- Ein Tag zählt nur, wenn du den Schalter **Tag vollständig** setzt und mindestens ein Eintrag da ist.
- Auffällig niedrige Tage (unter 70 % des Grundumsatzes oder unter 60 % deines Medians) fragt die App nach und zählt sie erst nach „Ja, das war alles“.
- Nötig sind 20 vollständige Tage, 8 Tage mit Gewicht und 21 Tage zwischen erstem und letztem Gewicht. Vorher zeigt die Karte, was fehlt.
- Angezeigt wird eine **Spanne**: aus der Unsicherheit von Gewichtstrend und Tagesschwankung, mindestens ±100 kcal, auf 50 kcal gerundet. Unter 800 oder über 6000 kcal wird nichts angezeigt.

Daraus kann ein **Vorschlag für das Tagesziel** entstehen. Er gilt erst, wenn du ihn übernimmst, und

- ändert das Ziel um höchstens 150 kcal,
- kommt frühestens 14 Tage nach der letzten Änderung wieder (auch nach „Zurück zum Formelziel“),
- geht nie unter den berechneten Grundumsatz,
- entfällt bei weniger als 50 kcal Unterschied, bei mehr als ±500 kcal Unsicherheit oder wenn das gemessene Gewicht so weit über dem Profilgewicht liegt, dass du zuerst das Profil aktualisieren solltest.

**Grenzen:** 7700 kcal je kg ist eine grobe Näherung. Wasserschwankungen, Zyklus oder Krankheit verschieben das Gewicht, und wer beim Eintragen durchgehend unter- oder überschätzt, bekommt eine entsprechend verschobene Spanne. Das ist keine Messung und keine medizinische Aussage.

## Wo läuft das?

Bei dir. Es gibt keine zentrale Esskompass-Seite, bei der du dich anmeldest. Du lädst die App herunter und startest sie auf einem eigenen Gerät, bedient wird sie im Browser. Deine Einträge liegen auf diesem Gerät.

| Wo du sie startest | Was dann geht |
|---|---|
| **Eigener PC oder Laptop** | Am einfachsten zum Ausprobieren. Die App ist erreichbar, solange der Rechner läuft und die App gestartet ist. |
| **Heimserver, NAS oder Mini-PC**, der durchläuft | Jederzeit erreichbar, im Heimnetz auch vom Handy. |
| **Gemieteter Server** | Jederzeit und von überall erreichbar, kostet Miete, und du kümmerst dich selbst um HTTPS und Updates. |

Auf dem Handy installierst du nichts, du öffnest dort nur die Adresse. Für das Mikrofon am Handy braucht die Adresse HTTPS.

## Schnellstart mit Docker

Du brauchst Docker mit Compose und beim Bauen eine Internetverbindung (npm-Pakete und die Schrift).

```bash
git clone https://github.com/Slim3joker/esskompass.git
cd esskompass
cp .env.example .env
docker compose up -d --build
docker compose exec esskompass cat /data/setup-code
```

Der letzte Befehl zeigt den Einrichtungscode. Meldet er, dass die Datei fehlt, warte ein paar Sekunden und versuche es noch einmal. Dann http://localhost:3000/login öffnen, Code eintragen, Passwort mit mindestens 12 Zeichen wählen, fertig. Die Code-Datei wird dabei gelöscht.

Die App läuft damit schon, nur die KI-Eingabe fehlt noch: [KI-Zugang einrichten](#ki-zugang-einrichten).

**Kein `docker compose` vorhanden?** Auf manchen Systemen, zum Beispiel Unraid, fehlt der Zusatz. Dann geht es mit einfachen Docker-Befehlen:

```bash
docker build -t esskompass .
docker run -d --name esskompass --restart unless-stopped -p 3000:3000 --env-file .env -v esskompass-data:/data esskompass
docker exec esskompass cat /data/setup-code
```

Nach einer Änderung an der `.env` den Container neu erstellen: `docker rm -f esskompass`, dann den Befehl `docker run …` noch einmal ausführen. Die Daten bleiben im Volume `esskompass-data`. Überall, wo unten `docker compose up -d` steht, gilt für dich dieser Weg.

**Port 3000 schon belegt?** Schreib `ESSKOMPASS_PORT=3001` in die `.env` und führe `docker compose up -d` aus. Ohne Compose änderst du im Befehl `-p 3000:3000` in `-p 3001:3000`. Die App liegt dann unter http://localhost:3001.

**Andere Adresse als localhost?** `localhost` und `127.0.0.1` gehen immer. Rufst du die App vom Handy über die IP im Heimnetz oder über eine eigene Domain auf, trage **genau diese** Adresse in der `.env` unter `APP_ORIGINS` ein und führe `docker compose up -d` noch einmal aus. Sonst lehnt der Server Anmelden und Speichern ab. Mehrere Adressen trennst du mit Komma:

```
APP_ORIGINS=http://192.168.1.20:3000,https://essen.example.de
```

Das Mikrofon geben Browser nur über HTTPS oder auf `localhost` frei. Für das Handy und für Zugriff von außen gehört deshalb ein Reverse-Proxy oder Tunnel mit HTTPS davor.

`docker compose down` behält die Daten, `docker compose down -v` löscht sie. Sichern, aktualisieren und zurückspielen steht unter [Sichern und aktualisieren](#sichern-und-aktualisieren).

## Start ohne Docker

Du brauchst Node.js 24 oder neuer.

```bash
git clone https://github.com/Slim3joker/esskompass.git
cd esskompass
npm ci
cp .env.example .env
npm run build
npm start
```

Dann http://localhost:3000/login öffnen. Der Einrichtungscode steht in `.local-data/setup-code`, den genauen Pfad nennt die App beim Start. Datenbank und Fotos liegen ebenfalls in `.local-data/`. Nach einer Änderung an der `.env` die App beenden und `npm start` neu ausführen.

- **Das Fenster muss offen bleiben.** Schließt du es, ist die App aus, deine Daten bleiben. Nach einem Neustart des Rechners startest du sie im Projektordner wieder mit `npm start`, unter Windows reicht ein Doppelklick auf `start.bat`.
- **Port 3000 schon belegt?** Schreib `ESSKOMPASS_PORT=3001` in die `.env`. Das gilt für `npm start` und `start.bat`, die App liegt dann unter http://localhost:3001.
- **Heimnetz:** So gestartet hört die App auf allen Netzwerkadressen des Rechners. Andere Geräte im selben Netz erreichen dann die Anmeldeseite, wenn die Firewall es zulässt. Soll sie nur auf diesem Rechner antworten: `npm start -- --hostname 127.0.0.1`.
- `npm ci` und `npm run build` dauern zusammen einige Minuten. Warnungen zu veralteten Paketen (`deprecated`, `DEP0205`) sind dabei normal.

## Sichern und aktualisieren

Es gibt keine automatische Sicherung. Kopiere deine Daten ab und zu selbst und immer vor einem Update. Die Kopie enthält dein ganzes Tagebuch unverschlüsselt, leg sie entsprechend ab.

**Mit Docker sichern** (Datum im Ordnernamen anpassen):

```bash
docker stop esskompass
docker cp esskompass:/data ../esskompass-sicherung-2026-01-31
docker start esskompass
```

**Mit Docker aktualisieren**, nach dem Sichern:

```bash
git pull
docker compose up -d --build
```

Ohne Compose: `git pull`, `docker build -t esskompass .`, `docker rm -f esskompass`, dann den Befehl `docker run …` von oben. Ohne das `docker build` liefe weiter die alte Fassung.

**Mit Docker zurückspielen.** Der zweite Befehl legt den jetzigen Stand beiseite, statt ihn zu löschen, der vierte gibt die Dateien wieder der App:

```bash
docker stop esskompass
docker run --rm --user 0 -v esskompass-data:/data esskompass sh -c "mkdir -p /data/vorher && mv /data/esskompass.sqlite* /data/vorher/"
docker cp ../esskompass-sicherung-2026-01-31/. esskompass:/data
docker run --rm --user 0 -v esskompass-data:/data esskompass chown -R 10001:10001 /data
docker start esskompass
```

**Ohne Docker:** App beenden und den ganzen Ordner `.local-data/` kopieren, auch die Dateien mit `-wal` und `-shm` am Ende. Zum Aktualisieren danach `git pull`, `npm ci`, `npm run build` und neu starten. Zum Zurückspielen bei beendeter App `.local-data/` umbenennen und die Kopie unter diesem Namen einsetzen.

## Von einer KI einrichten lassen

Der einfachste Weg, wenn du mit Docker und Terminal nichts am Hut hast: Gib diesen Text einem KI-Agenten, der auf deinem Rechner Befehle ausführen darf, zum Beispiel Claude Code, Codex oder Gemini CLI.

```text
Richte mir die App https://github.com/Slim3joker/esskompass auf diesem Rechner ein.
Lade das Projekt in meinen Benutzerordner herunter, lies zuerst AGENTS.md und halte dich daran.
Führ alles selbst aus und frag mich nur, wenn du eine Entscheidung brauchst, etwas installieren musst
oder etwas Geld kosten könnte. Das Konto lege ich selbst an.
Prüf am Ende, ob die App läuft, und sag mir in einfachen Worten: in welchem Ordner sie liegt,
welche Adresse ich öffne, wie mein Einrichtungscode lautet und wie ich die App später wieder starte.
```

**Das machst du selbst:** dein Passwort wählen und, wenn du die KI-Eingabe willst, ein Konto beim KI-Anbieter anlegen, Guthaben laden und den Schlüssel in die `.env` eintragen. Schreib Schlüssel und Passwort nie in den Chat.

Weitere fertige Prompts für [KI-Zugang, Handy, Whisper, Update und Fehlersuche](docs/PROMPTS.md).

## KI-Zugang einrichten

Ein Anbieter genügt, für Texte und Fotos gilt derselbe Zugang.

| Anbieter | Schlüssel anlegen | Zeile in der `.env` | Vorgabe-Modell |
|---|---|---|---|
| DeepSeek | [platform.deepseek.com](https://platform.deepseek.com/api_keys) | `DEEPSEEK_API_KEY=` | `deepseek-flash` |
| OpenAI | [platform.openai.com](https://platform.openai.com/api-keys) | `OPENAI_API_KEY=` | `gpt-6-luna` |
| OpenCode Zen | [opencode.ai](https://opencode.ai) | `OPENCODE_API_KEY=` | `gpt-5.4-mini` |

1. Beim Anbieter ein Konto anlegen, etwas Guthaben laden und einen API-Schlüssel erzeugen. Ein Abo wie ChatGPT Plus zählt nicht, der API-Zugang wird getrennt abgerechnet.
2. Den Schlüssel in die passende Zeile der `.env` schreiben, ohne Anführungszeichen.
3. Neu starten: `docker compose up -d`, ohne Docker `npm start` neu ausführen. `docker restart` liest die `.env` **nicht** neu ein.
4. In der App unter **Profil → KI und Sprache** auf **KI testen** tippen. Die App schickt „ein mittelgroßer Apfel“ an den Anbieter und zeigt das Ergebnis oder den Grund, warum es nicht klappt.

**Kosten:** Die Vorgabe-Modelle von DeepSeek und OpenAI kosten nach Preisliste (Stand Dezember 2026) 0,10 bis 0,30 US-Dollar je Million Eingabe-Token und 0,50 bis 1,20 US-Dollar je Million Ausgabe-Token. Ein Texteintrag liegt damit grob geschätzt weit unter einem Cent. Preise ändern sich, maßgeblich ist die Preisseite des Anbieters.

Welche Daten dabei wohin gehen, steht unter [Datenfluss](#datenfluss-zu-ki-anbietern-und-diensten).

## Eigener Whisper-Server (freiwillig)

Ohne eigenen Server schreibt dein Browser mit, falls er das kann. Manche Browser schicken den Ton dafür an ihren Anbieter, Chrome zum Beispiel an Google. Mit einem eigenen Whisper-Server bleibt der Ton bei dir.

Die App spricht mit jedem Server, der `POST /v1/audio/transcriptions` wie OpenAI anbietet und keinen Schlüssel verlangt. Ein Beispiel ist [speaches](https://github.com/speaches-ai/speaches), hier ohne Grafikkarte:

```bash
docker run -d --name speaches --restart unless-stopped -p 8000:8000 -v hf-hub-cache:/home/ubuntu/.cache/huggingface/hub ghcr.io/speaches-ai/speaches:latest-cpu

# Das Modell einmal herunterladen:
curl -X POST http://localhost:8000/v1/models/deepdml/faster-whisper-large-v3-turbo-ct2
```

In der Windows-PowerShell heißt der zweite Befehl `curl.exe` statt `curl`. Varianten für Grafikkarten stehen in der [Anleitung von speaches](https://speaches.ai/installation/). Ohne Grafikkarte kann das große Modell langsam sein, dann hilft ein kleineres, zum Beispiel `Systran/faster-whisper-small`. Lade es genauso herunter und trage es als `WHISPER_MODEL` ein.

In der `.env` die Adresse eintragen, wie sie **vom Esskompass-Container aus** erreichbar ist, also die IP des Rechners und nicht `localhost`:

```
WHISPER_URL=http://192.168.1.20:8000
```

Neu starten und unter **Profil → KI und Sprache** auf **Whisper testen** tippen. Der Whisper-Server hat keine Anmeldung, gib seinen Port nicht ins Internet frei.

## Wenn etwas hakt

Beim Start schreibt die App ins Protokoll, was eingerichtet ist und was fehlt: `docker compose logs esskompass`, ohne Docker direkt im Fenster von `npm start`.

| Du siehst | Ursache | Lösung |
|---|---|---|
| „Diese Adresse ist auf dem Server nicht freigegeben“ | die Adresse im Browser fehlt in `APP_ORIGINS` | genau so eintragen, wie sie in der Browserzeile steht, neu starten |
| „Hier fehlt noch der KI-Zugang“, obwohl der Schlüssel in der `.env` steht | Container nicht neu erstellt | `docker compose up -d` statt `docker restart` |
| Die App nennt einen anderen Anbieter als erwartet | mehrere Schlüssel vorhanden, ohne Docker auch aus den Umgebungsvariablen deines Rechners, die vor der `.env` gelten | `PHOTO_AI_PROVIDER` in der `.env` festlegen oder die alte Variable entfernen |
| Die KI läuft, obwohl du keinen Schlüssel eingetragen hast | auf dem Rechner liegt schon einer als Umgebungsvariable, die Kosten laufen auf dieses Konto | `PHOTO_AI_PROVIDER=aus` in die `.env`, neu starten |
| „Der KI-Zugang ist nicht freigeschaltet“ | Schlüssel falsch oder gelöscht | neuen Schlüssel eintragen |
| „Das API-Guthaben … reicht nicht aus“ | kein Guthaben beim Anbieter | dort aufladen |
| Mikrofon fehlt oder reagiert nicht | Seite läuft über `http://` und eine IP | HTTPS davorschalten oder tippen |
| „Der Whisper-Server kennt das Modell … nicht“ | Modell noch nicht geladen | siehe Befehl oben |

## Entwicklung und Tests

Node.js 24 oder neuer (die App nutzt `node:sqlite`).

```bash
npm ci
cp .env.example .env         # für KI-Zugang und Whisper
npm run dev                  # http://localhost:5174
```

Die Daten landen in `.local-data/`, der Einrichtungscode in `.local-data/setup-code`.

```bash
npx tsc --noEmit -p tsconfig.json
npm run build
npm run lint
```

`npm run build` lädt die Schrift von Google Fonts. `npm run lint` meldet derzeit noch offene Befunde im Anwendungscode (vor allem React-Hook-Regeln und `any`), Typprüfung und Build laufen davon unabhängig.

**Prüfungen ohne Server, ohne Netz und ohne echte KI** (Attrappen, Testdaten in `.local-test-data/`). Die Schleife ist für Bash, unter Windows zum Beispiel Git Bash:

```bash
for t in data portions entry readings tokens household estimate \
         photo-analysis photo-provider setup speech-input transcribe client-id; do
  npx tsx tests/$t.mjs || break
done
```

**Prüfungen gegen einen Server** (nach `npm run build`):

| Befehl | Was er tut |
|---|---|
| `node tests/photo-api.mjs` | startet selbst einen Testserver auf Port 3187 mit simulierter KI. Varianten: `--opencode`, `--without-provider` |
| `npx tsx tests/mcp-http.mjs` | braucht `ESS_BASE` (laufender Testserver) und `APP_DATA_DIR` (dessen Datenordner) |
| `node tests/quick-api.mjs` | braucht `ESS_BASE` und `ESS_PASSWORD`, gegen einen Testserver **ohne** KI-Schlüssel |

Benutze dafür nie deinen echten Datenordner.

`server/smoke.mjs` läuft nur in einem frischen, isolierten Container mit `ESSKOMPASS_TEST=1`.

Weitere Skripte: `npm run db:generate` (Migrationen aus `db/schema.ts`), `node scripts/build-icons.mjs` (App-Symbole), `npx tsx scripts/build-portions.mjs` (Portionsgewichte).

## Umgebungsvariablen

Vorlage: [.env.example](.env.example). Alles ist optional.

| Variable | Vorgabe | Bedeutung |
|---|---|---|
| `APP_ORIGINS` | leer | weitere erlaubte Browser-Adressen, durch Komma getrennt. `localhost` und `127.0.0.1` gehen immer |
| `ESSKOMPASS_PORT` | `3000` | Port auf deinem Rechner, für `docker compose`, `npm start` und `start.bat` (beim Deploy-Skript Vorgabe 8410) |
| `APP_DATA_DIR` | `.local-data` (Image: `/data`) | Datenbank, Fotos, Einrichtungscode |
| `APP_MIGRATIONS_DIR` | `drizzle` (Image: `/app/drizzle`) | SQL-Migrationen |
| `PHOTO_AI_PROVIDER` | siehe unten | KI für **Texte und Fotos**: `deepseek`, `openai`, `opencode` oder `aus` |
| `DEEPSEEK_API_KEY` | leer | Schlüssel für DeepSeek |
| `DEEPSEEK_MODEL` | `deepseek-flash` | Modell bei DeepSeek |
| `OPENCODE_API_KEY` | leer | Schlüssel für OpenCode Zen |
| `OPENCODE_VISION_MODEL` | `gpt-5.4-mini` | Modell bei OpenCode Zen |
| `OPENAI_API_KEY` | leer | Schlüssel für OpenAI |
| `OPENAI_VISION_MODEL` | `gpt-6-luna` | Modell bei OpenAI |
| `WHISPER_URL` | leer | eigener Whisper-Server mit OpenAI-kompatibler Schnittstelle, `http(s)://host:port`, ein `/v1` am Ende darf stehen |
| `WHISPER_MODEL` | `deepdml/faster-whisper-large-v3-turbo-ct2` | Modellname für Whisper |
| `PORT`, `HOSTNAME` | Image: `3000`, `0.0.0.0` | Port und Adresse im Container. Ohne Docker nimm `ESSKOMPASS_PORT` |

Ohne `PHOTO_AI_PROVIDER` entscheidet der erste vorhandene Schlüssel in dieser Reihenfolge: DeepSeek, OpenCode Zen, sonst OpenAI. Es gibt keinen automatischen Wechsel bei Fehlern. Modellnamen ändern sich bei den Anbietern, prüfe die Vorgaben.

Nur für das Deploy-Skript: `ESSKOMPASS_ROOT` (siehe [docs/unraid.md](docs/unraid.md)). Nur für Tests: `ESSKOMPASS_TEST`, `ESSKOMPASS_PHOTO_TEST`, `ESS_BASE`, `ESS_PASSWORD`.

## Zugang für KI-Assistenten (MCP)

Ein KI-Assistent, der MCP über HTTP spricht (zum Beispiel Claude), kann in deinem Namen eintragen.

1. Unter Profil → **KI-Assistenten** einen Schlüssel erzeugen. Er wird genau einmal angezeigt, gespeichert wird nur der SHA-256. Höchstens zehn je Konto, jeder einzeln widerrufbar.
2. Beim Assistenten die Adresse `https://<deine-domain>/api/mcp` und den Kopf `Authorization: Bearer <Schlüssel>` eintragen. Läuft beides auf demselben Rechner, geht auch `http://localhost:3000/api/mcp`.

Beispiel für Claude Code, von dir selbst im Terminal ausgeführt, damit der Schlüssel nicht im Chat landet:

```bash
claude mcp add --transport http esskompass https://<deine-domain>/api/mcp --header "Authorization: Bearer <Schlüssel>"
```

Dein Assistent muss eigene Kopfzeilen erlauben. Eine Anmeldung über OAuth bietet Esskompass nicht.

Der Server ist zustandslos (Streamable HTTP, Antworten als JSON), nur `POST`, höchstens 30 Aufrufe je Minute und 64 kB je Anfrage. Der Schlüssel bestimmt, in welches Konto geschrieben wird.

| Werkzeug | Zweck |
|---|---|
| `essen_eintragen` | Mahlzeit aus Freitext, optional Datum, Uhrzeit, Kennung gegen Dopplungen |
| `foto_eintragen` | Mahlzeit aus einem hochgeladenen Foto (`upload_id`) |
| `entwurf_bestaetigen` | Entwurf speichern, optional mit Antwort auf die Rückfrage |
| `eintrag_aendern` | Menge mit einem Faktor skalieren oder durch neue Beschreibung ersetzen |
| `eintrag_loeschen` | Eintrag samt Foto löschen |
| `tag_anzeigen` | Mahlzeiten, Summe, Ziel und Tageswerte eines Tages |
| `lebensmittel_suchen` | Suche im BLS |
| `tageswerte_eintragen` | `energie`, `schlaf_garmin`, `schlaf_selbst`, `body_battery`, `hrv`, `gewicht`, `wasser` |

`wasser` wird zum Tagesstand addiert. Beim `gewicht` zählt für den Tag die erste Messung, ein in der App eingetragener Wert bleibt stehen.

Fotos lädt der Assistent vorher roh hoch (JPG, PNG, WebP bis 5 MB, höchstens 20 offene je Konto, nach 24 Stunden verfallen):

```bash
curl -X POST https://<deine-domain>/api/upload -H "Authorization: Bearer <Schlüssel>" -H "Content-Type: image/jpeg" --data-binary @foto.jpg
```

Diese Fotos werden **unverändert** gespeichert und an den KI-Anbieter geschickt, also auch mit Kameradaten wie Ort und Zeit, falls die Datei welche enthält.

Ein Assistent sieht, was er abfragt. Was er damit macht und wohin sein Sprachmodell die Daten schickt, liegt außerhalb dieser App.

## Datenfluss zu KI-Anbietern und Diensten

| Wann | Was geht raus | Wohin |
|---|---|---|
| Schnell-Eintrag, „Mit KI eintragen“, `essen_eintragen`, Textänderung | die Essensbeschreibung | der eingestellte KI-Anbieter |
| Foto analysieren, `foto_eintragen` | das Foto und dein Hinweis beziehungsweise Text | der eingestellte KI-Anbieter |
| Antwort auf eine Rückfrage | ursprünglicher Text, Entwurf (Zutaten, Mengen, Werte), Rückfrage, Antwort, gegebenenfalls Foto | der eingestellte KI-Anbieter |
| Spracheingabe mit Whisper | die Tonaufnahme | der Server unter `WHISPER_URL` |
| Spracheingabe ohne Whisper | die Sprache | je nach Browser an dessen Sprachdienst |
| Barcode-Suche | nur die Barcode-Nummer (vom Server aus) | Open Food Facts |

Feste Ziele der KI-Anbieter (`lib/photo-provider.ts`):

| Anbieter | Adresse |
|---|---|
| `deepseek` | `https://api.deepseek.com/chat/completions` |
| `openai` | `https://api.openai.com/v1/responses` |
| `opencode` | `https://opencode.ai/zen/v1/responses` |

Profil, Gewicht und das übrige Tagebuch werden nicht mitgeschickt. Anbieter können außerhalb der EU sitzen und eigene Regeln zur Speicherung haben, lies ihre Bedingungen. Bei `openai` und `opencode` sendet die App `store: false`, das ist keine Zusage, dass beim Anbieter nichts aufbewahrt wird. Ob das gewählte Modell Bilder versteht, hängt vom Anbieter ab. Lehnt er ab, meldet die App das.

Tonaufnahmen speichert Esskompass nicht auf dem Server. Wenn andere Personen die App nutzen, sag ihnen, wohin ihre Eingaben gehen.

## Sicherheit und Speicherung

- SQLite-Datei `esskompass.sqlite` und Fotos unter `photos/` im Datenordner, **nicht verschlüsselt**.
- Passwörter mit scrypt und eigenem Salz. Sitzungen, Schlüssel und Einladungscodes nur als SHA-256.
- Sitzungs-Cookie `HttpOnly`, `SameSite=Lax`, über HTTPS zusätzlich `Secure`, 60 Tage gültig.
- Jede Abfrage von Inhalten ist an den angemeldeten Nutzer gebunden.
- Schreibende Browser-Aufrufe mit fremder Herkunft werden abgelehnt.
- Anmeldesperre: nach zehn Versuchen je Konto und Absender oder 40 insgesamt 15 Minuten Pause. Bekannte Grenze: Wer deine Adresse kennt, kann mit Fehlversuchen **neue** Anmeldungen vorübergehend blockieren, und ohne Proxy davor lässt sich die Absenderangabe fälschen.
- Neue Migrationen wendet der Start selbst an. Eine nachträglich geänderte, bereits angewendete Migration bricht den Start ab.
- Die Rate-Grenzen leben im Arbeitsspeicher eines Serverprozesses. Betreibe nur eine Instanz je Datenordner.

Sicherheitslücken bitte vertraulich melden, siehe [SECURITY.md](SECURITY.md).

## Grenzen

- Nur Deutsch, Zeitzone fest Europe/Berlin.
- Höchstens zwei Konten, kein Zurücksetzen eines vergessenen Passworts in der App.
- Werte aus Fotos und Beschreibungen sind Schätzungen, besonders bei Öl, Soßen und Portionsgrößen.
- Keine Allergieprüfung, keine Diätberatung, keine direkte Kopplung mit Fitness-Armbändern, keine native App, kein Offline-Betrieb.
- Die Lebensmittelsuche filtert nicht nach Ernährungsform. Die BLS-Kategorien für pflanzliche und tierische Gerichte sind keine Zertifizierung.

## Datenquellen und Lizenzen

Der eigene Code steht unter der [MIT-Lizenz](LICENSE). Daten und fremde Bausteine behalten ihre eigenen Bedingungen, vollständig aufgeführt in [NOTICE](NOTICE).

| Quelle | Verwendung | Bedingungen |
|---|---|---|
| Max Rubner-Institut (2025), [BLS 4.0](https://doi.org/10.25826/Data20251217-134202-0) | Lebensmittel und Nährwerte | CC BY 4.0 |
| [USDA ARS / ODS-NIH, Purin-Datenbank 2.0](https://www.ars.usda.gov/ARSUserFiles/80400535/Data/Purine/PURINEDATABASEDOCUMENTATION2025.pdf) | Purin-Lexikon | keine ausdrückliche Lizenzangabe auf der Quellseite |
| FDA, Health Canada, iglo, eigene Schätzungen | Portionsgewichte | Quelle je Eintrag |
| [Open Food Facts](https://world.openfoodfacts.org/terms-of-use) | Barcode-Suche zur Laufzeit | ODbL / DbCL |
| Manrope | Schrift, beim Bauen geladen | SIL OFL 1.1 |
| shadcn/ui | Oberflächen-Bausteine | MIT |

## Maintainer

Hakan AI ([@Slim3joker](https://github.com/Slim3joker))
