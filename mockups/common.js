// Gemeinsame Daten für die Design-Mockups (deine Apps und Home-Assistant-Geräte).
window.APPS = [
  { t: 'ARD Mediathek', s: 'ARD', c1: '#1e5bd8', c2: '#0b2f8a' },
  { t: 'Netflix', s: 'N', c1: '#e50914', c2: '#7a0309' },
  { t: 'YouTube AdFree', s: '▶', c1: '#ff3b3b', c2: '#b30f0f' },
  { t: 'Disney+', s: 'D+', c1: '#1aa1a6', c2: '#0b3d63' },
  { t: 'ARTE', s: 'arte', c1: '#ff5a36', c2: '#c8301a' },
  { t: 'ZDF', s: 'ZDF', c1: '#ff7a1a', c2: '#1d2633' },
  { t: 'Rakuten TV', s: 'R', c1: '#bf0000', c2: '#5c0000' },
  { t: 'Spotify', s: '♫', c1: '#1ed760', c2: '#0e7a35' },
  { t: 'Prime Video', s: 'prime', c1: '#00a8e1', c2: '#0f2a40' }
];
window.HA = [
  { n: 'TV-Licht', st: 'Szene', i: 'scene', on: false },
  { n: 'TV-Lampen', st: '40 %', i: 'light', on: true, c: '#ffb86b', p: 40 },
  { n: 'Wohnzimmer', st: 'Aus', i: 'light', on: false },
  { n: 'Fenster', st: 'An', i: 'plug', on: true },
  { n: 'Türklingel', st: 'Live', i: 'camera', on: false },
  { n: 'Nachtlicht', st: 'Szene', i: 'scene', on: false }
];
window.INPUTS = [
  { t: 'Live-TV', i: 'tuner' }, { t: 'PlayStation 5', i: 'hdmi', p: 'HDMI 1' },
  { t: 'Apple TV', i: 'hdmi', p: 'HDMI 2' }, { t: 'HDMI 3', i: 'hdmi', p: 'HDMI 3' }, { t: 'AirPlay', i: 'cast' }
];
window.ICONS = {
  scene: '<path d="M12 3.5l1.7 4.8 4.8 1.7-4.8 1.7L12 16.5l-1.7-4.8L5.5 10l4.8-1.7z"/><path d="M18 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  light: '<path d="M9.5 17.5h5M10.3 20.5h3.4"/><path d="M12 3.5a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.1v.1h5v-.1c0-.8.4-1.5 1.1-2.1A6 6 0 0 0 12 3.5z"/>',
  plug: '<path d="M9 3.5v4.5M15 3.5v4.5"/><path d="M6.5 8h11v3a5.5 5.5 0 0 1-11 0z"/><path d="M12 16.5v4"/>',
  camera: '<rect x="2.5" y="6.5" width="13.5" height="11" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3"/>',
  tuner: '<rect x="3" y="9" width="18" height="11.5" rx="3"/><path d="M8 3.5l4 5 4-5"/><path d="M7 15h5"/><circle cx="16.5" cy="15" r="1.2"/>',
  hdmi: '<path d="M3.5 9.5A1.5 1.5 0 0 1 5 8h14a1.5 1.5 0 0 1 1.5 1.5V12L18 15.5H6L3.5 12z"/><path d="M7.5 11.2h9"/>',
  cast: '<path d="M3 16.5a4.5 4.5 0 0 1 4.5 4.5M3 12.5a8.5 8.5 0 0 1 8.5 8.5"/><path d="M3 8.5V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M3 20.5h.01"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v1.8M12 19.4v1.8M2.8 12h1.8M19.4 12h1.8M5.5 5.5l1.3 1.3M17.2 17.2l1.3 1.3M5.5 18.5l1.3-1.3M17.2 6.8l1.3-1.3"/>',
  cloud: '<path d="M7.2 18.5h9.6a3.9 3.9 0 0 0 .5-7.8 5.4 5.4 0 0 0-10.4 1.3 3.3 3.3 0 0 0 .3 6.5z"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  home: '<path d="M4 10.8L12 4l8 6.8V19a2 2 0 0 1-2 2h-3.5v-6h-5v6H6a2 2 0 0 1-2-2z"/>'
};
window.ico = (n, cls) => '<svg class="ico ' + (cls || '') + '" viewBox="0 0 24 24">' + (ICONS[n] || '') + '</svg>';
// App-Icon als Platzhalter (Farbverlauf + Kürzel; auf dem TV kommen die echten Icons).
window.appIcon = (a, cls) => '<div class="appicon ' + (cls || '') + '" style="background:linear-gradient(145deg,' + a.c1 + ',' + a.c2 + ')"><span>' + a.s + '</span></div>';
