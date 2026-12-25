# Sicherheit

## Eine Schwachstelle melden

Bitte melde Sicherheitslücken **nicht** als öffentliches Issue und nicht in einem Pull Request.

Nutze die private Sicherheitsmeldung von GitHub: im Repository auf **Security**, dann **Report a vulnerability**. So sieht die Meldung zunächst nur, wer das Repository betreut.

Hilfreich sind:

- betroffene Datei oder Route und der Stand (Commit)
- Schritte zum Nachstellen mit erfundenen Testdaten
- was ein Angreifer damit erreichen könnte

Schicke keine echten Tagebuchdaten, Fotos, Passwörter oder API-Schlüssel mit.

Das Projekt wird nebenbei betreut. Eine feste Antwortzeit oder eine Belohnung gibt es nicht.

## Unterstützter Stand

Korrekturen gibt es nur für den aktuellen Stand des Hauptzweigs.

## Was du beim Selbstbetrieb beachten solltest

- Stelle die App nur über HTTPS ins Internet, am besten hinter einem Reverse-Proxy oder Tunnel, der die Absenderadresse selbst setzt. Die Anmeldesperre je Absender verlässt sich auf `cf-connecting-ip` beziehungsweise `x-forwarded-for`.
- Datenbank und Fotos liegen unverschlüsselt im Datenordner. Wer den Server verwaltet, kann alles lesen. Schütze auch die Sicherungen.
- API-Schlüssel gehören nur in die Umgebung des Servers, nie ins Repository.
- Schlüssel für KI-Assistenten laufen nicht ab. Widerrufe, was du nicht mehr brauchst.

Weitere Einzelheiten und bekannte Grenzen stehen im [README](README.md#sicherheit-und-speicherung).
