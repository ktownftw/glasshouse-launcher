/*
 * Nachgebautes window.Glasshouse für Tests im Desktop-Browser.
 * Vor index.html laden (Playwright: page.addInitScript). Vorbelegter Speicher über
 * window.__initStore, Aufrufe landen in window.__opened, Gespeichertes in window.__store.
 */
window.__opened = [];
(function () {
  const icon = (c, txt) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 130;
    const g = cv.getContext('2d');
    g.fillStyle = c; g.fillRect(0, 0, 130, 130);
    g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt || '', 65, 67);
    return cv.toDataURL('image/png');
  };
  const apps = [['ard', 'ARD Mediathek', '#1e5bd8', 'ARD'], ['netflix', 'Netflix', '#e50914', 'N'], ['youtube', 'YouTube', '#ff2d2d', 'YT'],
    ['disney', 'Disney+', '#127f9c', 'D+'], ['arte', 'ARTE', '#ff5a36', 'arte'], ['zdf', 'ZDF', '#fa7d19', 'ZDF'], ['spotify', 'Spotify', '#1db954', '♫'],
    ['browser', 'Web-Browser', '#555', 'www'], ['plex', 'Plex', '#e5a00d', 'P'], ['jellyfin', 'Jellyfin', '#7b3fe4', 'J']]
    .map((a, i) => ({ id: a[0], title: a[1], icon: icon(a[2], a[3]), hidden: false, folder: i >= 8 }));
  apps.push({ id: 'my.radio', title: 'Mein Radio', icon: null, hidden: false, folder: true });
  apps.push({ id: 'promo', title: 'LG Promo', icon: null, hidden: true, folder: false });
  const tuner = ['Das Erste', 'ZDF', 'WDR', 'arte', '3sat', 'Phoenix', 'KiKA', 'ONE', 'ZDFneo', 'ZDFinfo', 'tagesschau24', 'NDR']
    .map((n, i) => ({ id: 'c' + (i + 1), number: String(i + 1), title: n, radio: false }));
  const listeners = {};
  const haState = { 'light.wohnzimmer': true };
  window.__store = Object.assign({ recent: { id: 'netflix', title: 'Netflix', icon: apps[1].icon, t: Date.now() - 2 * 3600e3 } }, window.__initStore || {});
  window.Glasshouse = {
    version: 5,
    catalogue: (cb) => setTimeout(() => cb(null, { wheelDirection: 'horizontal', apps, inputs: [
      { id: 'tv', title: 'Live-TV', tuner: true, hidden: false }, { id: 'hdmi1', title: 'Spielkonsole', port: 1 },
      { id: 'hdmi2', title: 'Streaming-Box', port: 2 }, { id: 'hdmi3', title: 'HDMI 3', port: 3, unused: true }, { id: 'airplay', title: 'AirPlay', port: 0 }] }), 20),
    channels: (cb) => setTimeout(() => cb(null, tuner), 5),
    iptv: {
      favourites: (cb) => cb(null, []), channels: (cb) => cb(null, []),
      guide: (cb) => { __opened.push('guide'); if (cb) cb(null); }
    },
    open: (k, id, cb) => { __opened.push(k + ':' + id); cb(null); },
    lgHome: (cb) => { __opened.push('lghome'); if (cb) cb(null); },
    onCovered: (f) => { listeners.cov = f; }, isCovered: () => false, onHome: (f) => { listeners.home = f; }, onChanged: () => {},
    onWheel: (f) => { listeners.wheel = f; },
    onBeat: (f) => {
      listeners.beat = f;
      // Tests können mit __fireBeat({ … }) einzelne Felder ersetzen.
      window.__fireBeat = (extra) => f(Object.assign({ covered: false, weather: { condition: 'partlycloudy', temp: 7.4, city: 'Musterstadt' },
        info: [{ label: 'Außen', value: '7.4', unit: '°C' }, { label: 'Strom', value: '412', unit: 'W' }],
        board: { title: 'Heute', lines: [{ icon: 'trash-can', label: 'Restmüll', value: 'morgen' }, { icon: 'package', label: 'Paket', value: 'kommt heute' }] },
        news: [{ source: 'Beispiel-News', title: 'Erster Schnee im Mittelgebirge erwartet' }, { source: 'Beispiel-News', title: 'Weihnachtsmarkt verlängert Öffnungszeiten' }],
        remoteBattery: { level: 64, step: null, low: false } }, window.__beatExtra || {}, extra || {}));
      setTimeout(() => window.__fireBeat(), 50);
    },
    weather: (cb) => cb(null, { condition: 'partlycloudy', temp: 7.4, city: 'Musterstadt' }),
    storage: {
      all: (cb) => cb(null, JSON.parse(JSON.stringify(window.__store))),
      get: (k, cb) => cb(null, window.__store[k]),
      set: (k, v, cb) => { window.__store[k] = JSON.parse(JSON.stringify(v)); if (cb) cb(null); },
      onChange: () => {}
    },
    ha: {
      entities: (cb) => cb(null, [
        { id: 'scene.kino', name: 'Filmabend', domain: 'scene', active: false, valueText: 'Aktivieren' },
        { id: 'light.wohnzimmer', name: 'Wohnzimmer', domain: 'light', active: haState['light.wohnzimmer'], adjustable: true,
          valueText: haState['light.wohnzimmer'] ? '60 %' : 'Off', pct: haState['light.wohnzimmer'] ? 60 : null, rgb: [255, 196, 128], colorMode: 'hs' },
        { id: 'light.tvled', name: 'TV-Hintergrund', domain: 'light', active: true, adjustable: true, valueText: '30 %', pct: 30, rgb: [120, 140, 255], colorMode: 'hs' },
        { id: 'cover.wohnzimmer', name: 'Rollladen', domain: 'cover', active: false, adjustable: true, valueText: 'Offen 100 %', pct: 100 },
        { id: 'climate.wohnzimmer', name: 'Heizung', domain: 'climate', active: true, adjustable: true, valueText: '21,5 °C' },
        { id: 'switch.steckdose', name: 'Steckdose Fensterlicht', domain: 'switch', active: false, valueText: 'Off' },
        { id: 'camera.tuer', name: 'Haustür', domain: 'camera', valueText: 'Live ansehen' },
        { id: 'scene.nacht', name: 'Gute Nacht', domain: 'scene', valueText: 'Aktivieren' }]),
      act: (id, a, v, cb) => { haState[id] = !haState[id]; __opened.push('ha:' + id); cb(null); },
      openBar: (cb) => { if (cb) cb(null); }
    },
    iconUrl: () => ''
  };
  window.__gh = listeners;
})();
