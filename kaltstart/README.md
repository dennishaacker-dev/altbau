# Kaltstart (Arbeitstitel)

2,5D-Pixel-Art-Metroidvania im Browser. Stand: erster Raum als spielbarer Prototyp.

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
| Ducken, Kante loslassen | nach unten | S |
| Benutzen | X | E |
| Pause | Menü | Esc |

## Cyberware

- **Belastung** begrenzt, was gleichzeitig eingebaut ist (anfangs 3, jedes Modul kostet 2).
- **Energie** begrenzt, wie oft man ein Modul einsetzt. Sie lädt sich am Boden auf.
- Beinservos: Sprungtaste halten, kostet 1 Energie. Kraftarm: Tore und Spinde, kostet 2.

## Aufbau

- `src/sim/` Spiellogik ohne Grafik (Level, Bewegung, Implantate), fester Takt von 120 Hz
- `src/render/` Welt, Figur, Nebel/Licht, Nachbearbeitung. Alle Texturen entstehen im Code (`textures.ts`)
- `src/render/character.ts` Figur: 3D-Skelett, das mit 24 Bildern/s in ein 128-Pixel-Bild gerendert wird
- `src/render/poses.ts` alle Animationen als Winkel

## Prüfen

```sh
npm test                          # Spiellogik, u. a. welche Wege ohne Implantat gesperrt sind
npm run build
node scripts/playthrough.cjs      # kompletter Durchlauf mit simuliertem Gamepad (braucht Playwright)
node scripts/shoot.cjs shots      # Bildschirmfotos aller Stationen
node scripts/anim.cjs anim.png    # Kontaktbogen der Animationen
```

## Vorläufige Handy-Steuerung

Sitzt in `src/touch.ts` und `src/touch.css`. Zum Entfernen beide Dateien löschen und die mit `TOUCH` markierten Stellen zurückbauen (`grep -rn TOUCH src`).
