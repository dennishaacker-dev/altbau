# Kaltstart (Arbeitstitel)

2,5D-Pixel-Art-Metroidvania im Browser. Stand: fünf verbundene Räume (Wartungshof, Umschlaghalle, Kühltunnel, Dächer, Kontrollturm). Oben in der Leitstelle endet die Fassung.

Man spielt eine Person, die Pakete ausliefert und mit einer Sendung in eine Verschwörung gerät: Der ganze Sektor will das Paket.

## Starten

```sh
npm install
npm run dev      # danach http://localhost:5173 öffnen
npm run build    # alles in einer einzigen dist/index.html
```

## Steuerung

| | Gamepad | Tastatur |
|---|---|---|
| Laufen | Stick / Steuerkreuz | A, D / Pfeile |
| Springen, hochziehen | A | Leertaste |
| Rollen | B / RB | Umschalt |
| Ducken an/aus, Kante loslassen | nach unten | S |
| An einer Wand in Deckung gehen | nach oben | W |
| Benutzen | X | E |
| Schlagen, von hinten ausschalten | Y | J |
| Schießen | RT | L oder F |
| Tarnhaut an/aus | LB oder LT | Q oder C |
| Pause und Karte | Menü / Ansicht | Esc, M oder Tab |

## Cyberware

- **Belastung** begrenzt, was gleichzeitig eingebaut ist (anfangs 3, jedes Modul kostet 2).
- **Energie** begrenzt, wie oft man ein Modul einsetzt. Sie lädt sich am Boden auf.
- Den Kraftarm hat man von Anfang an, die Beinservos liegen im Kühltunnel, die Tarnhaut im Hochhaus hinter den Dächern (`owned`). Mit Neuralchip passen zwei von dreien.
- Tarnhaut: schaltbar, zieht 0,7 Energie je Sekunde. Wachen und Lichtschranken sehen einen nicht, Schritte hört man trotzdem. Schießen, Schlagen und Treffer beenden sie.
- Beinservos: Sprungtaste halten, kostet 1 Energie. Kraftarm: Tore und Spinde, kostet 2.
- Im Kampf: Rolle halten zündet mit Beinservos einen Hechtsprung (1), Schlag halten mit Kraftarm einen schweren Hieb, der Schilde zerbricht (1).

## Räume und Wege

Kartenentwurf: `design/karte.html`, dazu `node design/karte-pruefen.mjs` (sucht Sackgassen).

- Alle Räume liegen in **einer** Welt weit auseinander (Hof ab x = -20, Halle ab 120, Tunnel ab 202, Dächer ab 300, Turm ab 400). `roomAt(x)` sagt, wo man ist; nur Wachen des aktuellen Raums denken.
- Neuer Raum: Maße und Kollision in `src/sim/level.ts` (`ROOMS`, `WAYS`, `makeSolids`), Aussehen in `src/render/rooms.ts` und `roofs.ts`, Kartenfeld in `src/map.ts`.
- Übergänge (`WAYS`) laufen ohne Schnitt: Aufzug, Leiter oder Sturz. `src/sim/ride.ts` rechnet die Fahrt, `src/render/shaft.ts` zeichnet das Gebäudestück im Querschnitt dazwischen. Solange es das ganze Bild füllt, wechselt die Fahrt unbemerkt in den anderen Raum. Springen oder Benutzen beschleunigt Aufzug und Leiter. Geöffnetes bleibt offen (`Game.open`).
- Gespeichert wird an Stationen, beim Raumwechsel und bei Funden, im Browser unter `kaltstart-1`.
- Duo im Turm: `mate` in `GUARDS` verknüpft Schildträger und Schützen. Der Schütze bleibt hinter dem Schild (`G.behind`), der Schild senkt sich nur, während er feuert.
- Schöne Grafik: `src/render/depth.ts` (nasser Boden mit Spiegelung, Umgebungsverdeckung, Tiefenschärfe), je Raum eine eigene Bodenoberfläche, umschaltbar im Pausenmenü.
- Nebel: `src/render/fog.ts`, Dichte je Raum in `ROOM`, reagiert auf Lampen, Schüsse, Dampfdüsen und Figuren.
- Schatten: `src/render/shade.ts` legt den weichen Schatten unter jede Figur (immer an). Die nächste Lampe wirft echte Schatten nur bei schöner Grafik (`LightPool.shadows`), Mündungsfeuer übernimmt diese Lampe für 0,16 s (`LightPool.flash`) und wirft die Figuren an die Wand. `LAMP_SHADE` in `lights.ts` bestimmt, wie stark man sie auf Boden und Schnee sieht.
- Schnee: `src/render/drift.ts` bewegt die losen Brocken auf dem Weg, `wake` in `fx.ts` zieht die Flocken mit.
- Anfangsszene: `src/intro.ts` enthält Zeiten (`CUE`), harte Schnitte (`CUTS`), Funksprüche (`RADIO`), Flugbahn und Kamera (`shot`: `eye`, `aim`, `fov`), `src/render/canyon.ts` die Schlucht mit Gegenseite, Horizont und Frachter. `src/render/houses.ts` ist der Häuserbaukasten (sechs Haustypen, Fensterbogen, Dächer, Werbetafeln), auch für die Dächer-Ebene, samt Straße und Verkehr in der Tiefe. Die Kamera startet und endet in der Seitenansicht des Spiels. Kinobalken und Geschwindigkeitsunschärfe liegen in `src/render/post.ts`. Sie läuft nur bei einem neuen Spiel und lässt sich überspringen.
- Böen auf den Dächern: `windAt`. Lichtschranken: `GATES`, wer sichtbar hineinläuft, löst Alarm und ein Schott aus.
- Dampfdüsen: `STEAM`, Takt über `steamAt`.

## Wachen

- **Schütze:** entdeckt auf Sicht oder durch Lärm, zielt sichtbar mit roter Linie, schießt dann zweimal. Rollen oder hinter Kisten ducken.
  Der Ziellaser kündigt jeden Schuss an: Er wird kräftiger und glüht in den letzten 0,3 s weiß, dann steht auch die Schussrichtung fest.
  Nach einem Feuerstoß drückt er sich an die nächste Wand, lehnt sich zweimal zum Schießen heraus und wechselt dann die Stellung. Aus der Nähe treibt man ihn hinaus.
- **Schildträger:** blockt von vorn alles außer dem schweren Hieb. Nach seinem Stoß ist er kurz offen, von hinten immer verwundbar. Auf Abstand stürmt er mit glühender Schildkante los (rollen, springen oder an die Wand; danach taumelt er offen) oder schießt mit der Pistole, wofür er den Schild senkt.
- **Deckung an Wänden** (`L.walls`): An jeder Stelle davor kann man sich andrücken. Dort gehen Streifen vorbei und Kugeln daneben. Schießen lehnt einen kurz heraus, vorbeilaufende Wachen lassen sich von jeder Seite ausschalten. Wer gesehen hat, wohin man verschwindet, kommt nachsehen.
- Ahnungslose Wachen fallen von hinten lautlos. Posten und Verhalten: `GUARDS` in `src/sim/level.ts`, `src/sim/guard.ts`.

## Aufbau

- `src/sim/` Spiellogik ohne Grafik (Level, Bewegung, Implantate), fester Takt von 120 Hz
- `src/render/` Welt, Figur, Nebel/Licht, Nachbearbeitung. Alle Texturen entstehen im Code (`textures.ts`)
- `src/render/character.ts` Figur: 3D-Skelett, das mit 24 Bildern/s in ein 128-Pixel-Bild gerendert wird
- `src/render/poses.ts` alle Animationen als Winkel

## Prüfen

```sh
npm test                          # Spiellogik: Wege, Implantate, Kampf, Wachen
npm run build
node scripts/playthrough.cjs      # kompletter Durchlauf mit simuliertem Gamepad (braucht Playwright)
node scripts/shoot.cjs shots      # Bildschirmfotos aller Stationen
node scripts/anim.cjs anim.png    # Kontaktbogen der Animationen
```

## Vorläufige Handy-Steuerung

Sitzt in `src/touch.ts` und `src/touch.css`. Zum Entfernen beide Dateien löschen und die mit `TOUCH` markierten Stellen zurückbauen (`grep -rn TOUCH src`).
