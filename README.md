# Unser Launcher

Eigener Startbildschirm für [Glasshouse](https://github.com/rorygallagher2024/glasshouse)
auf gerooteten LG-webOS-Fernsehern – große Kachel-Reihen im Streaming-Stil.

## Inhalt

- **Kopfzeile:** Uhr, Datum, Wetter (aus Glasshouse) und die Home-Info-Zeilen als Chips
- **Reihen:** Apps · Zuhause (Home Assistant, runde Schalter) · Weitere Apps · Eingänge · Sender (IPTV-Favoriten oder Tuner)
- **Fernbedienung:** Pfeile bewegen, OK öffnet/schaltet, CH +/− dimmt Licht, fährt Rollläden
  bzw. stellt die Temperatur, Zurück springt an den Anfang,
  Mausrad der Magic Remote wird unterstützt
- **Farbtasten:** Rot = LG Home · Grün = HA-Leiste · Gelb = IPTV-Guide · Blau = neu laden

Läuft ab **webOS 5** (Chromium 68); in `launcher.json` steht `"requires": { "webos": 5 }`.

## Im Dashboard einstellbar (Home → Home customisation)

- Akzentfarbe und Hintergrundbild
- 24-Stunden-Uhr, Wetter, Sender-Reihe (IPTV/Tuner/aus), Eingänge, Home Assistant und Position seiner Reihe,
  Ordner „Weitere Apps“ (eigene Reihe/hinten/aus), Kachelgröße

## Bauen & installieren

```sh
./build.sh            # erzeugt dist/unser-launcher.zip
```

Dann im Glasshouse-Dashboard unter **Home → Custom** hochladen.
Zum Entwickeln: `http://<TV-Adresse>:<Port>/home/launcher/` im PC-Browser öffnen –
`window.Glasshouse` funktioniert dort auch.

## Dateien

| Datei | Zweck |
|---|---|
| `index.html` | Startseite (Glasshouse fügt `home-kit.js` ein) |
| `launcher.js` | Logik: Daten laden, Reihen bauen, Fokus, Tasten |
| `style.css` | Aussehen (Kachelgrößen über CSS-Variablen) |
| `launcher.json` | Akzentfarbe, Wallpaper, Einstellungen, Mindest-webOS |
| `appinfo.json` | Titel und Startseite |
| `images/wallpaper.jpg` | Standard-Hintergrund (im Dashboard austauschbar) |
