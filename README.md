# Unser Launcher

Eigener Startbildschirm für [Glasshouse](https://github.com/rorygallagher2024/glasshouse)
auf gerooteten LG-webOS-Fernsehern. Design: **Spotlight mit Bento-Karten**.

![Vorschau](vorschau.png)

## Aufbau

- **Bento-Karten oben:** Uhr, Wetter, bis zu zwei Home-Info-Werte aus Home Assistant
  (mit Verlaufskurve der letzten Stunde) und die zuletzt geöffnete App.
- **Bühne:** Name und Details des Elements im Fokus, groß. Der Hintergrund leuchtet
  in der Farbe des App-Icons (bei Lampen in ihrer Lichtfarbe)
- **Reihen:** Apps und Weitere Apps als große Icons; Zuhause (Home Assistant),
  Eingänge und Sender als Pillen

## Bedienung

- Pfeile bewegen, OK öffnet bzw. schaltet, Zurück springt an den Anfang
- CH +/− dimmt Licht, fährt Rollläden bzw. stellt die Temperatur
- TV-Favoriten: OK eine Sekunde halten markiert einen Sender (oder nimmt ihn wieder heraus).
  Gibt es Favoriten, zeigt die Sender-Reihe nur diese; „Alle Sender“ am Ende klappt die
  Gesamtliste zum Markieren auf. Gespeichert im Launcher, gilt nur für die Tuner-Sender.
- Farbtasten (ohne Anzeige am Bildschirm): Rot = LG Home · Grün = HA-Leiste · Gelb = IPTV-Guide · Blau = neu laden
- Magic Remote: Zeiger und Mausrad

## Im Dashboard einstellbar (Home → Home customisation)

Akzentfarbe, Hintergrundbild, 24-Stunden-Uhr, Wetter, Farbschein, zuletzt geöffnete App,
Sender-Reihe (IPTV/Tuner/aus), Eingänge, Home Assistant und Position seiner Reihe,
Ordner „Weitere Apps“, Icon-Größe.

Die Geräte der Reihe „Zuhause“ kommen aus Glasshouse: Dashboard → **Home Assistant** →
verbinden, dann unter **Home Assistant control bar** Geräte hinzufügen.

## Bauen & installieren

```sh
./build.sh            # erzeugt dist/unser-launcher.zip
```

Im Glasshouse-Dashboard unter **Home → Custom** hochladen oder über den GitHub-Link installieren.
Läuft ab **webOS 5** (Chromium 68).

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
| `mockups/` | Entwürfe der vier Design-Richtungen (nicht im Paket) |
