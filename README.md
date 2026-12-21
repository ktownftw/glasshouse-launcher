# Lichtspiel

Eigener Startbildschirm für [Glasshouse](https://github.com/rorygallagher2024/glasshouse)
auf gerooteten LG-webOS-Fernsehern. Design: **Spotlight mit Bento-Karten**.

**Live-Demo im Browser:** https://ktownftw.github.io/glasshouse-launcher/ (mit Beispieldaten,
Bedienung mit Pfeiltasten, Enter und Esc).

![Vorschau](vorschau.png)

## Aufbau

- **Bento-Karten oben:** Uhr, Wetter, bis zu zwei Home-Info-Werte aus Home Assistant
  (mit Verlaufskurve der letzten Stunde) und die zuletzt geöffnete App.
- **Pixel-Logo oben rechts:** Das gewählte Element erscheint als LED-Pixelbild, das
  sich Punkt für Punkt aufbaut: App-Logos ohne Hintergrund (breite Schriftzüge wie
  „NETFLIX“ in feinerem Raster), Symbole für Eingänge und Zuhause-Geräte, für Tuner-Sender das echte Senderlogo
  (sonst die Sendernummer). Ersetzt die Karte „Zuletzt geöffnet“, abschaltbar.
- **Board und Schlagzeilen:** Eine Karte wechselt alle 9 Sekunden zwischen den Einträgen des
  Home-Assistant-Boards und den Schlagzeilen der Nachrichtenleiste. Erscheint nur, wenn beides
  in Glasshouse Home eingerichtet ist; wird es eng, weicht der zweite Messwert.
- **Akku der Fernbedienung** unter dem Datum, rot mit „bitte laden“, wenn er schwach ist.
- **Hintergrundbilder:** Eigenes Bild aus dem Dashboard oder eines von sechs mitgelieferten
  (Nordlicht, Ozean, Sonnenuntergang, Galaxie, Winterwald, Graphit).
- **Seidenwellen:** bewegter Hintergrund aus Stofffalten, vom Grafikchip berechnet (WebGL).
  Das Licht folgt dem Fokus, eine Welle trägt die Farben der neuen App über den Stoff.
  Schafft der Chip es nicht, wird das Bild kleiner statt langsamer; ohne WebGL bleibt das Bild.
- **Pixel-Logo:** Das Logo wird wie bei Dots aus seiner Kachel geschnitten: Jeder Bildpunkt zählt
  so weit zum Logo, wie er sich von der Kachelfarbe abhebt, so bleiben dünne Linien erhalten.
  Kacheln mit Verlauf werden von den Rändern aus geflutet; Bilder, die die Kachel füllen, bleiben
  Kachel. Ein Logo bedeckt etwa 39 × 39 Punkte (breite Schriftzüge mehr), beim App-Start feiner.
  Mit runden Punkten ist das Logo Teil eines **Punktfelds wie bei Dots**: Ringsum glimmen Punkte
  in der App-Farbe und schwellen in langsamen Wellen, ein Wechsel zeichnet das Feld mit einer
  Welle um, das Feld wiegt sich leicht (WebGL, auf dem Grafikchip).
  Runde Punkte, deren Größe der Form folgt (oder eckige LEDs), weiße Logos in der Farbe der App,
  Aufbau als Welle aus der Richtung des Fokus, langsames Atmen und ein Lichtstreif alle paar
  Sekunden. Beim App-Start laufen Wellenringe vom Logo aus. Kommt der Grafikchip mit den
  Seidenwellen nicht mehr mit, schalten sich Atmen und Lichtstreif ab.
- **Schneemodus:** Flocken und Schneekristalle fallen über den Bildschirm, unten wächst eine
  Schneedecke. Aus, im Dezember (Standard), wenn es draußen schneit (laut Wetter) oder immer.
  Läuft als CSS-Animation auf dem Grafikchip und pausiert, solange eine App läuft.
  **Taste 0** schaltet den Schnee an oder aus (gemerkt, bis der Schneemodus im Dashboard
  geändert wird). Ist die Schneedecke nach etwa 2 Minuten voll, baut sich unten rechts
  ein **Pixel-Schneemann** auf, der ab und zu wackelt, daneben ein **Rentier mit rotem Schal**.
- **Bühne:** Name und Details des Elements im Fokus, groß. Der Hintergrund leuchtet
  in der Farbe des App-Icons (bei Lampen in ihrer Lichtfarbe)
- **Reihen:** Apps als große Icons (Apps ohne Icon als farbige Kachel mit Initialen);
  Zuhause (Home Assistant), Eingänge und Sender als Pillen
- **Einbrennschutz:** Nach einigen Minuten ohne Bedienung bleibt nur der Hintergrund und eine
  gedimmte Uhr, die jede Minute wandert. Die erste Taste weckt nur, sie löst nichts aus.
- **Nachtmodus:** Abends bis 6 Uhr gedämpfter Farbschein und dunklerer Hintergrund
- **Zuhause nach Tageszeit:** Passende Szenen rücken nach vorn – abends TV/Film/Kino,
  nachts Nacht/Schlafen, morgens Morgen/Hell (erkannt am Namen)
- **Zuhause nach Art:** Lichter, Szenen, Schalter … je als ein Knopf („Lichter 2 ▸“).
  OK öffnet die Geräte als Liste darunter: ▲▼ wählt, OK schaltet, CH +/− stellt ein,
  ◀▶ oder Zurück schließt die Liste.
  Arten mit nur einem Gerät und was gerade zur Tageszeit passt, stehen direkt in der Reihe.

## Bedienung

- Pfeile bewegen, OK öffnet bzw. schaltet, Zurück springt an den Anfang
- Beim Wechsel der Reihe landet der Fokus direkt darunter bzw. darüber
- Zifferntasten: Sendernummer tippen, nach 1,5 s (oder mit OK) wird umgeschaltet
- Apps sortieren: OK eine Sekunde auf einer App halten, mit ◀ ▶ verschieben, OK setzt sie ab
- CH +/− dimmt Licht, fährt Rollläden bzw. stellt die Temperatur
- TV-Favoriten: OK eine Sekunde halten markiert einen Sender (oder nimmt ihn wieder heraus).
  Gibt es Favoriten, zeigt die Sender-Reihe nur diese; „Alle Sender“ am Ende klappt die
  Gesamtliste zum Markieren auf. Gespeichert im Launcher, gilt nur für die Tuner-Sender.
- Farbtasten (ohne Anzeige am Bildschirm): Rot = LG Home · Grün = HA-Leiste · Gelb = IPTV-Guide · Blau = neu laden
- Magic Remote: Zeiger und Mausrad
- Apps starten ohne LGs Ladebildschirm: Bis die App da ist, steht ihr Pixel-Logo groß in der Mitte.
  Erlaubt der Fernseher das nicht, öffnet der Launcher nach 1,5 s über Glasshouse. Klappt der Start
  nicht, erscheint eine Meldung.

## Im Dashboard einstellbar (Home → Home customisation)

Akzentfarbe unter Farben, dazu 17 Einstellungen, nach Bildschirmbereich sortiert:

- **Oben:** 24-Stunden-Uhr, Wetter, Board aus Home Assistant, Schlagzeilen, Akku der
  Fernbedienung, oben rechts (Pixel-Logo, zuletzt geöffnete App oder nichts).
- **Reihen:** Größe der App-Kacheln (sehr klein bis groß), Ordner „Weitere Apps“ (Standard: hinter den Apps),
  Zuhause (unter den Apps, ganz oben, ganz unten, aus), Zuhause nach Tageszeit sortieren, Zuhause nach Art gruppieren,
  Eingänge, Sender (Tuner, IPTV, aus).
- **Aussehen:** Hintergrundbild, Farbschein, Schneemodus, Nachtmodus (aus, ab 21, 22, 23 Uhr),
  Einbrennschutz (aus oder nach 1 bis 60 Minuten).

TV-Favoriten und die eigene App-Reihenfolge werden am Fernseher festgelegt und im Launcher gespeichert.

Die Geräte der Reihe „Zuhause“ kommen aus Glasshouse: Dashboard → **Home Assistant** →
verbinden, dann unter **Home Assistant control bar** Geräte hinzufügen.

## Bauen & installieren

```sh
./build.sh            # erzeugt dist/lichtspiel.zip und dist/lichtspiel-saver.zip
```

Im Glasshouse-Dashboard unter **Home → Custom** hochladen oder über den GitHub-Link installieren.
Läuft ab **webOS 5** (Chromium 68).

## Bildschirmschoner „Lichtspiel Seide“

Die Seidenwellen als eigener Glasshouse-Bildschirmschoner (Ordner `screensaver/lichtspiel-seide`,
QML mit einem Shader): langsame Stofffalten im Dunkeln, von einem Licht gestreift, das über Minuten
über den ganzen Bildschirm wandert. Farben im Dashboard wählbar (Wechselnd, Silber, Abendrot,
Polarlicht, Tiefsee, Bernstein, Amethyst); „Wechselnd“ wechselt alle 90 Sekunden weich. Gebaut nach
Glasshouses Regeln gegen Einbrennen: kein fester Mittelpunkt, überwiegend dunkel, jeder Start an
einer anderen Stelle, gedimmt bei niedriger Helligkeit, 30 Bilder pro Sekunde in 640 × 360.

Installieren: Im Glasshouse-Dashboard unter **Screensaver → Community screen savers → Install from
a GitHub link or .zip URL** diese Adresse eintragen, dann unter **Screensaver** auswählen:

```
https://github.com/ktownftw/glasshouse-launcher/releases/download/lichtspiel-saver/lichtspiel-saver.zip
```

Das ZIP liegt im eigenen Vorabversions-Release `lichtspiel-saver` und wird bei jeder neuen
Version mit erneuert. Am Versions-Release hängt nur `lichtspiel.zip`, weil Glasshouse bei der
Installation über den GitHub-Link das erste ZIP des neuesten Releases nimmt.

## Testen

```sh
npm install && npx playwright install chromium   # einmalig
npm test                                         # alle Prüfungen im Desktop-Chromium
npm test -- --perf                               # zusätzlich Messung mit gedrosselter CPU
```

`tests/mock.js` baut `window.Glasshouse` mit Beispieldaten nach. GitHub führt die Tests bei jedem
Push aus (`.github/workflows/tests.yml`).

## Neue Version veröffentlichen

1. Version in `appinfo.json` (und `package.json`) erhöhen, committen.
2. Entweder Marke pushen (`git tag v1.1.0 && git push origin v1.1.0`) oder auf GitHub unter
   **Releases → Draft a new release** ein Release mit dieser Marke veröffentlichen.
3. GitHub baut das ZIP und hängt es an das Release (`.github/workflows/release.yml`).

## Dateien

| Datei | Zweck |
|---|---|
| `index.html` | Startseite (Glasshouse fügt `home-kit.js` ein) |
| `launcher.js` | Logik: Daten, Reihen, Fokus, Bühne, Farbschein, Karten |
| `style.css` | Aussehen |
| `launcher.json` | Akzentfarbe, Wallpaper, Einstellungen, Mindest-webOS |
| `appinfo.json` | Titel und Startseite |
| `images/wallpaper.jpg` | Standard-Hintergrund (im Dashboard austauschbar) |
| `fonts/` | Inter als verkleinerte WOFF2-Dateien (SIL Open Font License, siehe `fonts/OFL.txt`) |
| `tests/` | Testumgebung mit nachgebautem Glasshouse (nicht im Paket) |
| `mockups/` | Entwürfe der vier Design-Richtungen (nicht im Paket) |

## Dank

Ein paar Ideen stammen aus [Silk](https://github.com/alharethh/glasshouse-silk) von alharethh
(MIT-Lizenz): App-Start ohne Ladebildschirm über den App-Manager, Farbschein aus zwei Icon-Farben,
Vorberechnen der Icons im Hintergrund, das sofortige Erkennen per `visibilitychange`, das
Ausschneiden der Logos von den Rändern aus und die Live-Demo. Der Shader der Seidenwellen ist
aus Silk übernommen.

Aus [Dots](https://github.com/alharethh/glasshouse-dots), ebenfalls von alharethh (MIT-Lizenz),
stammen die Ideen für das Pixel-Logo: Punkte, deren Größe der Abdeckung folgt, weiße Logos in
der App-Farbe, der Aufbau als Welle, Atmen, Lichtstreif und die Wellenringe beim App-Start.
Das Ausschneiden der Logos aus ihrer Kachel, das Verkleinern auf das Punkt-Raster und der Shader
des Punktfelds sind aus Dots übernommen (Copyright (c) 2026 alharethh, MIT-Lizenz).

Die Senderlogos der Tuner-Sender stammen aus [tv-logos](https://github.com/tv-logo/tv-logos).
Der Launcher liefert sie nicht mit: `tvlogos.js` enthält nur die Namen der deutschen Logos, die
Bilder lädt der Fernseher bei Bedarf über jsDelivr. Ohne Netz oder ohne passendes Logo erscheint
die Sendernummer. Die Logos sind Marken der jeweiligen Sender.

## Live-Demo

`.github/workflows/pages.yml` baut bei jedem Push auf `main` die Demo: der Launcher mit
`tests/mock.js` (Beispieldaten) und `demo/demo.js` (tut so, als würde eine App starten).
Einmalig nötig: im Repo unter Settings → Pages bei „Source“ **GitHub Actions** wählen.
