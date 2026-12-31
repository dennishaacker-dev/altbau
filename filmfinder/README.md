# Filmfinder

Web-App (Deutsch) zum Finden von Filmen und Serien mit Anzeige, welcher Streamingdienst sie **in Deutschland** hat.

- Suche nach Titel oder Person
- „Ähnlich wie …“ zu einem beliebigen Titel
- Entdecken nach Stimmung oder Genre
- „Neu erschienen“: in den letzten 4 Wochen digital erschienene Filme oder gestartete Serien (TMDB liefert kein Datum, seit wann ein Titel bei einem Dienst ist)
- Filter auf die eigenen Dienste
- „Gesehen“ und „Kein Interesse“: markierte Titel werden nicht mehr vorgeschlagen. Bei der direkten Titelsuche erscheinen sie abgedunkelt.

## Starten

`index.html` im Browser öffnen. Es gibt weder Server noch Build-Schritt. Beim ersten Start fragt die App nach einem TMDB-Schlüssel (themoviedb.org, Konto → Einstellungen → API).

Für das Handy muss der Ordner auf einem beliebigen statischen Webspace mit HTTPS liegen. Dann im Browsermenü „Zum Startbildschirm hinzufügen“ wählen.

## Daten

- Filmdaten: TMDB. Verfügbarkeiten: JustWatch, über TMDB. Beide Hinweise in der Fußzeile sind Pflicht.
- Die Verfügbarkeiten sind so aktuell und vollständig wie diese Quelle.
- Kommerzielle Nutzung braucht eine Vereinbarung mit TMDB.
- Schlüssel, Dienste und Markierungen liegen im `localStorage` des Browsers. Zwischen Geräten hilft die Sicherung in den Einstellungen.

## Aufbau

- `logic.js`: reine Logik (Stimmungen, Ähnlichkeits-Rangfolge, Filter)
- `app.js`: TMDB-Zugriff und Oberfläche
- `test/`: `node --test test/*.test.cjs` (der UI-Test braucht Playwright und nutzt eine nachgebaute TMDB)
