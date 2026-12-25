# Prompts für deinen KI-Agenten

Zum Kopieren in Claude Code, Codex, Gemini CLI oder einen anderen Agenten, der auf deinem Rechner Befehle ausführen darf. Ein Chatfenster ohne Zugriff auf deinen Rechner reicht nicht.

**Zwei Regeln für dich:** Schreib deinen API-Schlüssel und dein Passwort nie in den Chat. Und lies, was der Agent tun will, bevor du zustimmst.

## 1. Einrichten

```text
Richte mir die App https://github.com/Slim3joker/esskompass auf diesem Rechner ein.
Lade das Projekt in meinen Benutzerordner herunter, lies zuerst AGENTS.md und halte dich daran.
Führ alles selbst aus und frag mich nur, wenn du eine Entscheidung brauchst, etwas installieren musst
oder etwas Geld kosten könnte. Das Konto lege ich selbst an.
Prüf am Ende, ob die App läuft, und sag mir in einfachen Worten: in welchem Ordner sie liegt,
welche Adresse ich öffne, wie mein Einrichtungscode lautet und wie ich die App später wieder starte.
```

## 2. KI-Zugang einschalten

Damit du dein Essen sagen, tippen oder fotografieren kannst. Dafür brauchst du ein eigenes Konto mit etwas Guthaben bei DeepSeek oder OpenAI.

```text
Hilf mir, den KI-Zugang für meinen Esskompass einzurichten. Lies dazu AGENTS.md und im README „KI-Zugang einrichten“.
Erklär mir kurz den Unterschied zwischen DeepSeek und OpenAI und was es ungefähr kostet, und nenn mir die Seite für den Schlüssel.
Öffne mir dann die Datei .env und zeig mir die richtige Zeile. Den Schlüssel trage ich selbst ein,
du liest ihn nicht und fragst nicht danach. Sobald ich „fertig“ sage, starte die App neu
und prüf im Startprotokoll, ob der Zugang erkannt wurde.
```

## 3. Auf dem Handy nutzen

```text
Ich möchte meinen Esskompass auf dem Handy nutzen, auch mit Mikrofon. Lies dazu AGENTS.md, Abschnitt „Zugriff vom Handy“.
Frag mich zuerst, ob nur zu Hause oder auch unterwegs, und ob ich eine eigene Domain habe.
Empfiehl mir dann genau einen sicheren Weg mit HTTPS, ohne einen Port im Router zu öffnen,
und richte ihn nach der offiziellen Anleitung des Anbieters ein. Frag vor jeder Installation.
Trag die neue Adresse in APP_ORIGINS ein und prüf, ob die Anmeldeseite darüber erreichbar ist.
```

## 4. Eigener Whisper-Server (freiwillig)

Nur nötig, wenn deine Sprache nicht über den Browser-Anbieter laufen soll.

```text
Richte mir einen eigenen Whisper-Server für meinen Esskompass ein. Lies dazu im README „Eigener Whisper-Server (freiwillig)“.
Prüf zuerst, ob Docker läuft, wie viel Arbeitsspeicher frei ist und ob es eine passende Grafikkarte gibt,
und schlag mir dann ein Modell vor, das hier flüssig läuft. Frag, bevor du etwas herunterlädst, und nenn mir die Größe.
Trag die Adresse danach in die .env ein, ohne die anderen Werte auszugeben, starte die App neu und prüf das Startprotokoll.
```

## 5. Sichern und aktualisieren

```text
Aktualisiere meinen Esskompass. Lies dazu AGENTS.md, Abschnitt „Sichern und aktualisieren“.
Leg zuerst eine Sicherung meiner Daten außerhalb des Projektordners an und zeig mir, wo sie liegt.
Aktualisiere erst danach und prüf, ob die App wieder läuft. Lösch nichts.
```

## 6. Wenn etwas nicht geht

```text
Mein Esskompass funktioniert nicht richtig: <hier beschreiben, was du siehst>.
Lies AGENTS.md und im README „Wenn etwas hakt“, schau ins Startprotokoll und finde die Ursache.
Sag mir zuerst in einfachen Worten, woran es liegt, und behebe es dann. Lösch keine Daten und gib keine Werte aus der .env aus.
```

## 7. Einen Assistenten für dich eintragen lassen

Dein Assistent kann direkt ins Tagebuch schreiben, wenn er MCP über HTTP spricht. Erzeuge zuerst in der App unter Profil → KI-Assistenten einen Schlüssel und verbinde ihn, wie im README unter „Zugang für KI-Assistenten (MCP)“ beschrieben. Danach reicht ein Satz:

```text
Trag in meinen Esskompass ein: heute Mittag zwei Brötchen mit Käse und ein Kaffee mit Milch.
Sag mir danach, wie viele Kalorien heute noch übrig sind.
```
