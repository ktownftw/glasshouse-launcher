/*
 * Lichtspiel – Logik („Spotlight mit Bento-Karten“).
 *
 * Läuft im Browser des Fernsehers ab webOS 5 (Chromium 68): let/const,
 * Pfeilfunktionen und Template-Literale ja; kein ?. / ??, kein Array.flat,
 * kein Object.fromEntries.
 *
 * Aufbau:
 *   Bento-Karten  Uhr · Wetter · bis zu zwei Home-Info-Werte (mit Verlauf) · zuletzt geöffnet
 *   Bühne         Name und Details des Elements im Fokus; der Farbschein folgt seinem Icon
 *   Reihen        Apps und Weitere Apps als große Icons; Zuhause, Eingänge, Sender als Pillen
 */
(function () {
  'use strict';

  const GH = window.Glasshouse;
  const $ = (id) => document.getElementById(id);

  // ================================================================ Einstellungen

  const DEFAULTS = {
    clock24: true,
    showWeather: true,
    glow: true,
    channels: 'tuner',
    showInputs: true,
    haRow: 'afterApps', // Zuhause-Reihe: 'afterApps', 'first', 'last' oder 'off'
    moreApps: 'end',
    tileSize: 'm',
    pixShape: 'dots',
    saver: '3',       // Einbrennschutz nach … Minuten ('off' oder '1' … '60')
    night: '22',      // Nachtmodus ab … Uhr bis 6 Uhr ('off', '21', '22', '23')
    haSmart: true,    // Zuhause-Reihe nach Tageszeit sortieren
    haGroups: true,   // Zuhause-Reihe nach Art gruppieren (klappbar)
    corner: 'pixel',  // oben rechts: 'pixel' (Pixel-Logo), 'recent' (zuletzt geöffnet) oder 'off'
    background: 'own',// Hintergrundbild: 'own' (aus dem Dashboard) oder ein mitgeliefertes
    snow: 'december', // Schnee: 'off', 'december', 'weather' (wenn es draußen schneit), 'on'
    showBoard: true,  // Board aus Home Assistant
    showNews: true,   // Schlagzeilen
    showBattery: true // Akku der Fernbedienung
  };
  const haOn = () => settings.haRow !== 'off';
  const pixOn = () => settings.corner !== 'recent' && settings.corner !== 'off';
  const BACKGROUNDS = ['nordlicht', 'ozean', 'sonnenuntergang', 'galaxie', 'winterwald', 'graphit'];
  const settings = Object.assign({}, DEFAULTS);

  function loadSettings(cb) {
    if (!GH || !GH.storage) return cb();
    GH.storage.all((err, all) => {
      if (!err && all) {
        Object.keys(DEFAULTS).forEach((k) => {
          if (all[k] !== undefined && all[k] !== null) settings[k] = all[k];
        });
        if (all.recent && all.recent.id) recent = all.recent;
        // Ändert jemand den Schneemodus im Dashboard, gilt wieder die Einstellung.
        if (snowSetting !== null && snowSetting !== settings.snow) setSnowForce(null);
        else if (all.snowForce === 'on' || all.snowForce === 'off') snowForce = all.snowForce;
        snowSetting = settings.snow;
        if (Array.isArray(all.tvFavs)) tvFavs = all.tvFavs.filter((x) => typeof x === 'string');
        if (Array.isArray(all.appOrder)) appOrder = all.appOrder.filter((x) => typeof x === 'string');
      }
      applySettings();
      cb();
    });
  }

  function applySettings() {
    const size = ['xs', 's', 'l'].indexOf(settings.tileSize) !== -1 ? settings.tileSize : 'm';
    ['xs', 's', 'm', 'l'].forEach((k) => document.body.classList.toggle('size-' + k, k === size));
    armIdle();
    document.body.classList.toggle('pix', pixOn());
    pixKey = '';
    if (!settings.showWeather) $('weather').classList.add('hidden');
    if (!settings.glow) setGlow(null);
    const bg = BACKGROUNDS.indexOf(settings.background) !== -1 ? 'images/bg-' + settings.background + '.jpg' : 'images/wallpaper.jpg';
    if ($('bg').getAttribute('data-src') !== bg) {
      $('bg').setAttribute('data-src', bg);
      $('bg').style.backgroundImage = 'url(' + bg + ')';
    }
    clock();
    showRecent();
    showFeed(lastBeat);
    showBattery(lastBeat && lastBeat.remoteBattery);
    fitFeed();
    snowCheck();
  }

  // Akzentfarbe: Glasshouse setzt ein <meta name="glasshouse-accent">.
  const ACCENT = (function () {
    const meta = document.querySelector('meta[name="glasshouse-accent"]');
    const hex = meta && /^#[0-9a-fA-F]{6}$/.test(meta.content) ? meta.content : '#4fc3ff';
    const n = parseInt(hex.slice(1), 16);
    const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const root = document.documentElement.style;
    root.setProperty('--accent', hex);
    root.setProperty('--accent-rgb', rgb.join(','));
    root.setProperty('--glow-rgb', rgb.join(','));
    return rgb;
  })();

  // ================================================================ Icons

  const ICONS = {
    star: '<path d="M12 4.2l2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 16l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z"/>',
    list: '<path d="M8.5 7h11M8.5 12h11M8.5 17h11"/><path d="M4.5 7h.01M4.5 12h.01M4.5 17h.01"/>',
    apps: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/>' +
          '<rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    hdmi: '<path d="M3.5 9.5A1.5 1.5 0 0 1 5 8h14a1.5 1.5 0 0 1 1.5 1.5V12L18 15.5H6L3.5 12z"/><path d="M7.5 11.2h9"/>',
    tuner: '<rect x="3" y="9" width="18" height="11.5" rx="3"/><path d="M8 3.5l4 5 4-5"/><path d="M7 15h5"/><circle cx="16.5" cy="15" r="1.2"/>',
    cast: '<path d="M3 16.5a4.5 4.5 0 0 1 4.5 4.5M3 12.5a8.5 8.5 0 0 1 8.5 8.5"/><path d="M3 8.5V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M3 20.5h.01"/>',
    web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.5 3.8 5.5 3.8 9s-1.2 6.5-3.8 9c-2.6-2.5-3.8-5.5-3.8-9S9.4 5.5 12 3z"/>',
    home: '<path d="M4 10.8L12 4l8 6.8V19a2 2 0 0 1-2 2h-3.5v-6h-5v6H6a2 2 0 0 1-2-2z"/>',
    light: '<path d="M9.5 17.5h5M10.3 20.5h3.4"/><path d="M12 3.5a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.1v.1h5v-.1c0-.8.4-1.5 1.1-2.1A6 6 0 0 0 12 3.5z"/>',
    power: '<path d="M12 3.5v8"/><path d="M7.4 6.6a7 7 0 1 0 9.2 0"/>',
    plug: '<path d="M9 3.5v4.5M15 3.5v4.5"/><path d="M6.5 8h11v3a5.5 5.5 0 0 1-11 0z"/><path d="M12 16.5v4"/>',
    fan: '<circle cx="12" cy="12" r="1.8"/><path d="M12 10.2c-1-3.2-.4-6.2 2.2-6.2 2.4 0 2.6 3.4-.6 5.4"/>' +
         '<path d="M13.6 12.9c3.2.8 5.5 2.9 4.2 5.1-1.2 2.1-4.2.6-4.6-3.1"/><path d="M10.4 12.9c-2.3 2.4-5.3 3.3-6.6 1.1-1.2-2.1 1.6-4 5-2.6"/>',
    climate: '<path d="M14 14.4V5.5a2 2 0 0 0-4 0v8.9a4 4 0 1 0 4 0z"/><path d="M12 11v6"/>',
    cover: '<path d="M3.5 4h17"/><path d="M5 4v10.5h14V4"/><path d="M5 7.5h14M5 11h14"/><path d="M12 14.5v4"/><circle cx="12" cy="19.6" r="1.1"/>',
    media: '<rect x="3" y="4" width="18" height="16" rx="4"/><path d="M10 9v6l5-3z"/>',
    sensor: '<path d="M4.6 17.5a8.5 8.5 0 1 1 14.8 0"/><path d="M12 14l3.8-4.6"/><circle cx="12" cy="14" r="1.2"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><path d="M12 14.5v2"/>',
    scene: '<path d="M12 3.5l1.7 4.8 4.8 1.7-4.8 1.7L12 16.5l-1.7-4.8L5.5 10l4.8-1.7z"/><path d="M18 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    script: '<circle cx="12" cy="12" r="8.5"/><path d="M10.2 8.6v6.8l5.4-3.4z"/>',
    button: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/>',
    camera: '<rect x="2.5" y="6.5" width="13.5" height="11" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3"/>',
    door: '<path d="M6 21V5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 5v16"/><path d="M4 21h16"/><circle cx="14.5" cy="12.5" r=".9"/>'
  };
  const icon = (name) => '<svg class="ico" viewBox="0 0 24 24">' + (ICONS[name] || ICONS.apps) + '</svg>';

  const HA_ICON = {
    light: 'light', switch: 'plug', input_boolean: 'power', fan: 'fan', climate: 'climate', water_heater: 'climate',
    cover: 'cover', media_player: 'media', sensor: 'sensor', binary_sensor: 'door', scene: 'scene', script: 'script',
    button: 'button', input_button: 'button', lock: 'lock', camera: 'camera'
  };
  // Gruppen der Zuhause-Reihe nach Art (Mehrzahl); Schalter und Hilfsschalter zusammen.
  const HA_GROUP = {
    light: 'Lichter', switch: 'Schalter', input_boolean: 'Schalter', fan: 'Ventilatoren', climate: 'Heizung',
    water_heater: 'Warmwasser', cover: 'Rollläden', media_player: 'Medien', sensor: 'Messwerte', binary_sensor: 'Sensoren',
    scene: 'Szenen', script: 'Skripte', button: 'Tasten', input_button: 'Tasten', lock: 'Schlösser', camera: 'Kameras'
  };
  const HA_KIND = {
    light: 'Licht', switch: 'Schalter', input_boolean: 'Schalter', fan: 'Ventilator', climate: 'Heizung',
    water_heater: 'Warmwasser', cover: 'Rollladen', media_player: 'Medien', sensor: 'Messwert', binary_sensor: 'Sensor',
    scene: 'Szene', script: 'Skript', button: 'Taste', input_button: 'Taste', lock: 'Schloss', camera: 'Kamera'
  };

  // Wetter im selben Linienstil; Sonne, Regen und Blitz farbig.
  const W_CLOUD = '<path d="M7.2 18.5h9.6a3.9 3.9 0 0 0 .5-7.8 5.4 5.4 0 0 0-10.4 1.3 3.3 3.3 0 0 0 .3 6.5z"/>';
  const W_CLOUD_UP = '<g transform="translate(0 -3)">' + W_CLOUD + '</g>';
  const W_SUN = '<g stroke="#ffd36b"><circle cx="12" cy="12" r="4"/>' +
    '<path d="M12 2.8v1.8M12 19.4v1.8M2.8 12h1.8M19.4 12h1.8M5.5 5.5l1.3 1.3M17.2 17.2l1.3 1.3M5.5 18.5l1.3-1.3M17.2 6.8l1.3-1.3"/></g>';
  const WEATHER = {
    'sunny': [W_SUN, 'Sonnig'],
    'clear-night': ['<path stroke="#dfe4ff" d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.3 6.3 0 0 0 10 10z"/>', 'Klar'],
    'partlycloudy': ['<g transform="translate(-3.2 -3.4) scale(.72)">' + W_SUN + '</g>' + W_CLOUD, 'Teils bewölkt'],
    'cloudy': [W_CLOUD, 'Bewölkt'],
    'fog': ['<path d="M4 8.5h16M3 12.5h18M5 16.5h14"/>', 'Nebel'],
    'rainy': [W_CLOUD_UP + '<path stroke="#7cc4ff" d="M9 18l-.8 2.2M13 18l-.8 2.2M17 18l-.8 2.2"/>', 'Regen'],
    'pouring': [W_CLOUD_UP + '<path stroke="#7cc4ff" d="M8 17.5l-1.2 3.3M11.5 17.5l-1.2 3.3M15 17.5l-1.2 3.3M18.5 17.5l-1.2 3.3"/>', 'Starkregen'],
    'snowy': [W_CLOUD_UP + '<path d="M9 19.5h.01M13 20.5h.01M17 19.5h.01" stroke-width="2.4"/>', 'Schnee'],
    'snowy-rainy': [W_CLOUD_UP + '<path d="M9 19.5h.01M17 19.5h.01" stroke-width="2.4"/><path stroke="#7cc4ff" d="M13 18l-.8 2.2"/>', 'Schneeregen'],
    'lightning-rainy': [W_CLOUD_UP + '<path stroke="#ffd36b" d="M13 15.5l-2.2 3.2h3l-2 3"/>', 'Gewitter'],
    'hail': [W_CLOUD_UP + '<path d="M9 19.5h.01M13 20.5h.01M17 19.5h.01" stroke-width="3"/>', 'Hagel']
  };

  // ================================================================ Hilfen

  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  }

  let toastTimer = null;
  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 3000);
  }
  function done(err) { if (err) toast(err.message || String(err)); }

  // Glasshouse liefert Zustände in der Sprache seines Dashboards; Englisches eindeutschen.
  const DE_STATE = {
    'on': 'An', 'off': 'Aus', 'open': 'Offen', 'opening': 'Öffnet', 'closed': 'Geschlossen', 'closing': 'Schließt',
    'locked': 'Verriegelt', 'unlocked': 'Entriegelt', 'activate': 'Aktivieren', 'run': 'Ausführen',
    'press': 'Drücken', 'unavailable': 'Nicht verfügbar', 'unknown': 'Unbekannt', 'heating': 'Heizt',
    'cooling': 'Kühlt', 'idle': 'Bereit', 'playing': 'Spielt', 'paused': 'Pausiert', 'drying': 'Trocknet',
    'watch live': 'Live ansehen', 'view': 'Ansehen', 'home': 'Zuhause', 'away': 'Abwesend'
  };
  const deState = (text) => String(text).split(' · ').map((p) => DE_STATE[p.trim().toLowerCase()] || p).join(' · ');

  function ago(t) {
    const min = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (min < 1) return 'gerade eben';
    if (min < 60) return 'vor ' + min + ' Min.';
    const h = Math.round(min / 60);
    if (h < 24) return 'vor ' + h + ' Std.';
    const d = Math.round(h / 24);
    return d === 1 ? 'gestern' : 'vor ' + d + ' Tagen';
  }

  // ================================================================ Farbschein

  // Die ein oder zwei Farben, von denen ein Icon am meisten hat (Idee aus Silk,
  // github.com/alharethh/glasshouse-silk, MIT): Farbtöne in 18 Fächer sortiert,
  // gewichtet nach Sättigung und Helligkeit, sodass ein dunkler Grund gegen ein
  // kräftiges Logo verliert. Ergebnis [Haupt, Zweit oder null], oder null bei
  // grauen Icons und Bildern, die nicht gelesen werden dürfen.
  const colourCache = {};
  // Senderlogos des TV-Tuners: aus tv-logos (github.com/tv-logo/tv-logos), über jsDelivr
  // geladen; tvlogos.js listet, welche es gibt. Gesucht wird nach dem Sendernamen ohne
  // HD/SD, sonst Wort für Wort kürzer („WDR Köln HD“ → „WDR“). Kein Treffer: Nummer.
  const TV_LOGO_BASE = 'https://cdn.jsdelivr.net/gh/tv-logo/tv-logos@main/countries/germany/';
  const TV_ALIAS = { prosieben: 'pro-sieben', prosiebenmaxx: 'pro-sieben-maxx', zdfneo: 'zdf-neo', zdfinfo: 'zdf-info', rtl2: 'rtl-zwei', rtlii: 'rtl-zwei', servustv: 'servus-tv-deutchland', ardalpha: 'ard-alpha', swrfernsehen: 'swr', mdrfernsehen: 'mdr', ndrfernsehen: 'ndr', wdrfernsehen: 'wdr', hrfernsehen: 'hr', bayerischesfernsehen: 'br-fernsehen' };
  let tvIndex = null;
  const tvKey = (s) => String(s || '').toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '');
  function tvLogo(title) {
    if (!tvIndex) {
      tvIndex = {};
      String(window.LICHTSPIEL_TV_LOGOS || '').split(' ').forEach((s) => { if (s && !(tvKey(s) in tvIndex)) tvIndex[tvKey(s)] = s; });
      Object.keys(TV_ALIAS).forEach((k) => { if (tvIndex[tvKey(TV_ALIAS[k])]) tvIndex[k] = TV_ALIAS[k]; });
    }
    const words = String(title || '').replace(/[.]/g, ' ').split(/\s+/).filter(Boolean);
    while (words.length && /^(hd|sd|uhd|4k)$/i.test(words[words.length - 1])) words.pop();
    for (let n = words.length; n > 0; n--) {
      const slug = tvIndex[tvKey(words.slice(0, n).join(''))];
      if (slug) return TV_LOGO_BASE + slug + '-de.png';
    }
    return null;
  }
  // Bilder fremder Server nur mit CORS lesbar (für Farben und Pixel).
  function loadImg(url) {
    const img = new Image();
    if (url && url.indexOf(TV_LOGO_BASE) === 0) img.crossOrigin = 'anonymous';
    return img;
  }

  function iconColours(url, cb) {
    if (!url) return cb(null);
    if (colourCache[url] !== undefined) return cb(colourCache[url]);
    const img = loadImg(url);
    img.onload = () => {
      let out = null;
      try {
        const N = 32, c = document.createElement('canvas');
        c.width = c.height = N;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0, N, N);
        const px = g.getImageData(0, 0, N, N).data;
        const bins = [];
        for (let k = 0; k < 18; k++) bins.push([0, 0, 0, 0]);
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] < 160) continue;
          const r = px[i], gg = px[i + 1], b = px[i + 2];
          const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn;
          const sat = mx ? d / mx : 0, val = mx / 255;
          if (sat < 0.25 || val < 0.2) continue;
          let h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
          h = (h * 60 + 360) % 360;
          const w = sat * val * val, bin = bins[Math.floor(h / 20) % 18];
          bin[0] += w; bin[1] += r * w; bin[2] += gg * w; bin[3] += b * w;
        }
        const pick = (skip) => {
          let best = -1;
          for (let k = 0; k < 18; k++) {
            if (skip !== undefined && Math.min(Math.abs(k - skip), 18 - Math.abs(k - skip)) < 3) continue;
            if (best === -1 || bins[k][0] > bins[best][0]) best = k;
          }
          return best;
        };
        const avg = (k) => { // Fach mit seinen Nachbarn, damit Kanten nicht zerfallen
          let w = 0, r = 0, gg = 0, b = 0;
          [k - 1, k, k + 1].forEach((j) => { const x = bins[(j + 18) % 18]; w += x[0]; r += x[1]; gg += x[2]; b += x[3]; });
          return vivid([r / w, gg / w, b / w]);
        };
        const a = pick();
        if (bins[a][0] > 4) {
          const b2 = pick(a);
          out = [avg(a), b2 !== -1 && bins[b2][0] > bins[a][0] * 0.25 ? avg(b2) : null];
        }
      } catch (e) { out = null; }
      colourCache[url] = out;
      cb(out);
    };
    img.onerror = () => { colourCache[url] = null; cb(null); };
    img.src = url;
  }
  window.__launcherTest = { iconColours: (u, cb) => iconColours(u, cb), cutLogo: (img) => cutLogo(img, [120, 160, 255]), field: () => fieldProbe(), tvLogo: (t) => tvLogo(t), cells: () => { const c = pixCache[pixKey]; return c ? { n: c.length, N: c.n } : null; } }; // nur für die Tests
  const iconColour = (url, cb) => iconColours(url, (c) => cb(c ? c[0] : null));

  // Sättigung hoch, Helligkeit in die Mitte: so leuchtet jede Farbe gleich stark.
  function hsl2rgb(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const t = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h / 60) % 6];
    return [Math.round((t[0] + m) * 255), Math.round((t[1] + m) * 255), Math.round((t[2] + m) * 255)];
  }

  function vivid(rgb) {
    const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    let h = 0;
    const d = mx - mn;
    if (d) {
      if (mx === r) h = ((g - b) / d) % 6;
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
    }
    return hsl2rgb((h * 60 + 360) % 360, 0.78, 0.5);
  }

  // Feste Farbe pro Name, für Apps ohne Icon.
  function nameColour(name) {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return hsl2rgb(h % 360, 0.45, 0.36);
  }

  function initials(title) {
    const words = String(title || '?').split(/[\s\-_.:+]+/).filter(Boolean);
    if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
    const w = words[0] || '?';
    return w[0].toUpperCase() + (w[1] || '');
  }

  // Farbschein. Zwei kleine Canvas werden abwechselnd bemalt und überblendet; der
  // Grafikchip streckt sie auf Bildschirmgröße. Die Farbe geht nur an die zwei
  // Stellen, die sie brauchen (Eyebrow und Icon im Fokus), nicht an <html> –
  // sonst müsste der Browser bei jedem Fokuswechsel alle Elemente neu berechnen.
  let glowOn = 'A', glowKey = '', glowRgb = ACCENT;

  function paintGlow(cv, rgb, rgb2) {
    const g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    // wie radial-gradient(<rx> <ry> at <x> <y>, rgba(c, a), transparent 70%);
    // links leuchtet die Zweitfarbe des Icons, wo es eine hat
    [[0.10, 0.40, 0.55, 0.50, 0.26, rgb2 || rgb], [0.82, 0.30, 0.70, 0.62, 0.50, rgb]].forEach((s) => {
      const cx = s[0] * W, cy = s[1] * H, rx = s[2] * W, ry = s[3] * H;
      g.save();
      g.translate(cx, cy);
      g.scale(rx, ry);
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      const c = s[5].join(',');
      grad.addColorStop(0, 'rgba(' + c + ',' + s[4] + ')');
      grad.addColorStop(0.35, 'rgba(' + c + ',' + (s[4] * 0.55).toFixed(3) + ')');
      grad.addColorStop(0.7, 'rgba(' + c + ',0)');
      g.fillStyle = grad;
      g.fillRect(-cx / rx, -cy / ry, W / rx, H / ry);
      g.restore();
    });
  }

  const lighter = (rgb) => rgb.map((v) => Math.min(255, Math.round(v + (255 - v) * 0.35)));

  function applyGlowColour() {
    $('eyebrow').style.color = 'rgb(' + lighter(glowRgb).join(',') + ')';
  }

  function setGlow(rgb, rgb2) {
    const use = settings.glow && rgb ? rgb : ACCENT;
    const second = settings.glow && rgb && rgb2 ? rgb2 : null;
    wavesPick(use, second);
    const key = use.join(',') + (second ? '|' + second.join(',') : '');
    if (!settings.glow) {
      $('glowA').classList.remove('show');
      $('glowB').classList.remove('show');
      glowKey = '';
      glowRgb = ACCENT;
      applyGlowColour();
      return;
    }
    glowRgb = use;
    applyGlowColour();
    if (key === glowKey) return;
    glowKey = key;
    const next = glowOn === 'A' ? 'B' : 'A';
    paintGlow($('glow' + next), use, second);
    $('glow' + next).classList.add('show');
    $('glow' + glowOn).classList.remove('show');
    glowOn = next;
  }

  const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const pad = (n) => ('0' + n).slice(-2);

  // Text nur setzen, wenn er sich ändert: jedes Setzen kostet sonst ein Layout.
  function setText(id, text) {
    const el = $(id);
    if (el.textContent !== text) el.textContent = text;
  }

  function clock() {
    const d = new Date();
    const h = d.getHours();
    setText('clock', settings.clock24
      ? h + ':' + pad(d.getMinutes())
      : ((h % 12) || 12) + ':' + pad(d.getMinutes()) + (h < 12 ? ' AM' : ' PM'));
    setText('date', DAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()]);
    setText('sclock', $('clock').textContent);
    setText('sdate', $('date').textContent);
    const from = parseInt(settings.night, 10);
    document.body.classList.toggle('night', !isNaN(from) && (h >= from || h < 6));
    const when = document.querySelector('#recent .when');
    if (when && recent && when.textContent !== ago(recent.t)) when.textContent = ago(recent.t);
  }

  let weatherSig = '';
  function showWeather(w) {
    const box = $('weather');
    if (w && w.condition !== snowWeather) { snowWeather = w.condition; snowCheck(); }
    if (!settings.showWeather || !w || typeof w.temp !== 'number') { box.classList.add('hidden'); weatherSig = ''; return; }
    const sig = [w.condition, Math.round(w.temp), w.city].join('|');
    if (sig === weatherSig) return;
    weatherSig = sig;
    const entry = WEATHER[w.condition] || [W_CLOUD, ''];
    $('wicon').innerHTML = '<svg class="ico" viewBox="0 0 24 24">' + entry[0] + '</svg>';
    $('wtemp').textContent = Math.round(w.temp) + '°';
    $('wcity').textContent = w.city || 'Wetter';
    $('wtext').textContent = entry[1];
    box.classList.remove('hidden');
  }

  // Home-Info-Werte als Karten; Zahlen bekommen eine Verlaufskurve, die der
  // Launcher selbst mitschreibt (ein Punkt pro Minute, die letzte Stunde).
  const history = {};
  let infoSig = '';
  function showInfo(lines) {
    const list = (lines || []).slice(0, 2);
    const now = Date.now();
    list.forEach((l) => {
      const v = parseFloat(String(l.value).replace(',', '.'));
      if (isNaN(v)) return;
      const h = history[l.label] || (history[l.label] = []);
      if (!h.length || now - h[h.length - 1].t >= 60000) h.push({ t: now, v: v });
      else h[h.length - 1].v = v;
      if (h.length > 60) h.shift();
    });
    const sig = JSON.stringify(list) + Object.keys(history).map((k) => history[k].length).join();
    if (sig === infoSig) return;
    infoSig = sig;
    const old = document.querySelectorAll('#bento .c-info');
    for (let i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
    list.forEach((l) => {
      const card = document.createElement('div');
      card.className = 'card c-info';
      const unit = l.unit ? '<small>' + esc(l.unit) + '</small>' : '';
      card.innerHTML = '<div class="k">' + esc(l.label) + '</div><div class="big">' +
        esc((l.before || '') + (l.value === undefined ? '' : l.value)) + unit + '</div>' + spark(history[l.label]);
      $('bento').insertBefore(card, $('recent'));
    });
    fitFeed();
  }

  function spark(h) {
    if (!h || h.length < 3) return '';
    let lo = Infinity, hi = -Infinity;
    h.forEach((p) => { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); });
    const span = hi - lo || 1;
    const pts = h.map((p, i) => (i * 200 / (h.length - 1)).toFixed(1) + ',' + (46 - (p.v - lo) / span * 42).toFixed(1)).join(' ');
    return '<svg class="spark" viewBox="0 0 200 50" preserveAspectRatio="none"><polyline points="' + pts + '"/></svg>';
  }

  // Board aus Home Assistant und Schlagzeilen: eine Karte, die alle 9 Sekunden
  // zum nächsten Eintrag wechselt. Erscheint nur, wenn Glasshouse etwas liefert.
  let lastBeat = null, feedItems = [], feedIdx = 0, feedSig = '', feedTimer = null;
  function showFeed(view) {
    const items = [];
    const board = settings.showBoard !== false && view && view.board;
    if (board && board.lines) {
      board.lines.forEach((l) => {
        if (l.label || l.value) items.push({ src: board.title || 'Board', label: l.label, value: String(l.value || ''), news: false });
      });
    }
    const news = settings.showNews !== false && view && view.news;
    if (news) {
      news.slice(0, 12).forEach((n) => {
        const t = typeof n === 'string' ? n : n && n.title;
        if (t) items.push({ src: (n && n.source) || 'Nachrichten', label: '', value: t, news: true });
      });
    }
    const sig = JSON.stringify(items);
    if (sig === feedSig) return;
    feedSig = sig;
    feedItems = items;
    clearInterval(feedTimer);
    if (!items.length) { $('feed').classList.add('hidden'); return; }
    if (feedIdx >= items.length) feedIdx = 0;
    $('feed').classList.remove('hidden');
    fitFeed();
    drawFeed(false);
    if (items.length > 1) feedTimer = setInterval(() => { if (!covered && !idle) { feedIdx = (feedIdx + 1) % feedItems.length; drawFeed(true); } }, 9000);
  }

  // Die Karte füllt den Platz, der neben den anderen bleibt; ist er zu schmal,
  // weicht sie aus, statt unter das Pixel-Logo zu laufen.
  // Reicht es nicht, macht zuerst der zweite Messwert Platz.
  function fitFeed() {
    const card = $('feed');
    const infos = document.querySelectorAll('#bento .c-info');
    for (let i = 0; i < infos.length; i++) infos[i].classList.remove('gone');
    card.classList.remove('tight');
    if (card.classList.contains('hidden')) return;
    const min = window.innerHeight * 0.28;
    for (let i = infos.length - 1; i > 0 && card.offsetWidth < min; i--) infos[i].classList.add('gone');
    card.classList.toggle('tight', card.offsetWidth < min);
  }

  function drawFeed(animate) {
    const it = feedItems[feedIdx];
    if (!it) return;
    const card = $('feed');
    card.classList.toggle('news', it.news);
    setText('fsrc', it.src);
    $('ftext').innerHTML = it.label ? '<b>' + esc(it.label) + '</b> <span>·</span> ' + esc(it.value) : esc(it.value);
    const n = Math.min(feedItems.length, 8);
    let dots = '';
    if (n > 1) for (let i = 0; i < n; i++) dots += '<i' + (i === feedIdx % n ? ' class="on"' : '') + '></i>';
    $('fdots').innerHTML = dots;
    if (animate && $('ftext').animate) {
      $('ftext').animate([{ opacity: 0, transform: 'translateY(0.8vh)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'ease-out' });
    }
  }

  // Akku der Fernbedienung unter dem Datum.
  let battSig = '';
  function showBattery(b) {
    const el = $('batt');
    if (settings.showBattery === false || !b) { el.classList.add('hidden'); battSig = ''; return; }
    const pct = typeof b.level === 'number' ? b.level : b.step === 'high' ? 90 : b.step === 'mid' ? 50 : 15;
    const text = typeof b.level === 'number' ? b.level + ' %' : b.step === 'high' ? 'voll' : b.step === 'mid' ? 'halb' : 'schwach';
    const sig = pct + text + b.low;
    if (sig === battSig) return;
    battSig = sig;
    const w = Math.max(1.5, 13 * pct / 100).toFixed(1);
    el.innerHTML = '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="7" width="16" height="10" rx="2.5"/><path d="M21.5 10.5v3"/>' +
      '<rect class="lvl" x="4.5" y="8.5" width="' + w + '" height="7" rx="1.2"/></svg>Fernbedienung ' + text + (b.low ? ' · bitte laden' : '');
    el.classList.toggle('low', !!b.low);
    el.classList.remove('hidden');
  }

  // Zuletzt über den Launcher geöffnete App (Glasshouse liefert das nicht selbst).
  let recent = null;
  function remember(app) {
    recent = { id: app.id, title: app.title, icon: app.icon || null, t: Date.now() };
    if (GH.storage) GH.storage.set('recent', recent, () => {});
    showRecent();
  }

  function showRecent() {
    const card = $('recent');
    if (settings.corner !== 'recent' || !recent) { card.classList.add('hidden'); return; }
    const pic = recent.icon ? '<img src="' + esc(recent.icon) + '">' : icon('apps');
    card.innerHTML = '<div class="ri">' + pic + '</div><div class="rt"><div class="k">Zuletzt geöffnet</div>' +
      '<div class="rn">' + esc(recent.title) + '</div><div class="k when">' + ago(recent.t) + '</div></div>';
    card.classList.remove('hidden');
    iconColour(recent.icon, (c) => { if (c) card.style.setProperty('--r', c.join(',')); });
  }

  // ================================================================ Bühne

  let heroKey = '';
  function showHero(item) {
    if (!item) return;
    const h = item.hero;
    if (item.key !== heroKey) {
      heroKey = item.key;
      const box = $('hero');
      if (box.animate) {
        box.animate([{ opacity: 0, transform: 'translateY(1.2vh)' }, { opacity: 1, transform: 'none' }],
          { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
      } else {
        box.classList.remove('swap');
        void box.offsetWidth;
        box.classList.add('swap');
      }
    }
    setText('eyebrow', (typeof h.eyebrow === 'function' ? h.eyebrow() : h.eyebrow) || '');
    setText('title', h.title || '');
    $('title').classList.toggle('long', String(h.title || '').length > 16);
    setText('sub', h.sub || '');
    setText('hint', moving ? '◀ ▶ verschieben · OK oder Zurück: fertig' : (h.hint || ''));
    if (h.iconUrl) {
      setGlow(h.colour || null);
      iconColours(h.iconUrl, (c) => { if (heroKey === item.key) { setGlow(c ? c[0] : h.colour || null, c && c[1]); showPixel(item); } });
    } else {
      setGlow(h.colour || null);
      showPixel(item);
    }
  }

  // ================================================================ Pixel-Logo
  // Das gewählte Element als LED-Pixelbild: App-Icons werden auf 20×20 Pixel verkleinert,
  // Symbole (Geräte, Eingänge) und Sendernummern in der Farbe des Scheins gezeichnet.
  // Bei jedem Wechsel setzen sich die Pixel in zufälliger Reihenfolge zusammen.

  const PIX_N = 28, PIX_CELL = 12, PIX_GAP = 2, PIX_RES = 420;
  let pixKey = '', pixFrame = 0, pixFrom = 0, sweepTimer = 0, shineDirty = false;
  // Weiße Kopie des fertigen Logos für den Lichtstreif, nur wenn er gleich läuft.
  function shineCopy() {
    if (!shineDirty) return;
    shineDirty = false;
    const cv = $('pix'), sh = $('pixshine'), gs = sh.getContext('2d');
    gs.clearRect(0, 0, sh.width, sh.height);
    gs.drawImage(cv, 0, 0);
    gs.globalCompositeOperation = 'source-in';
    gs.fillStyle = '#fff';
    gs.fillRect(0, 0, sh.width, sh.height);
    gs.globalCompositeOperation = 'source-over';
  }
  // Lichtstreif: alle 11 s einmal über das Logo.
  function pixSweepSoon(ms) {
    clearTimeout(sweepTimer);
    sweepTimer = setTimeout(() => {
      const sh = $('shinewin');
      if (!covered && !document.hidden && !document.body.classList.contains('idle') && !document.body.classList.contains('lowpower') && !document.body.classList.contains('pixfield') && performance.now() - pixLastAt > 1000) {
        shineCopy();
        sh.classList.remove('sweep');
        void sh.offsetWidth; // Animation neu starten
        sh.classList.add('sweep');
      }
      pixSweepSoon(11000);
    }, ms);
  }

  function pixGlyph(name) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || ICONS.apps) + '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  // Logo aus dem App-Icon ausschneiden. Ausschneiden und Verkleinern stammen aus Dots
  // (github.com/alharethh/glasshouse-dots, MIT-Lizenz, Copyright (c) 2026 alharethh):
  // Die Kachelfarbe wird an den Rändern gesucht; jeder Bildpunkt wird so deutlich Logo,
  // wie er sich von ihr abhebt, so bleiben dünne Linien und weiche Kanten erhalten.
  // Weiße Logos auf farbiger Kachel leuchten in der Farbe der Kachel, schwarze werden weiß.
  // Kachel mit Verlauf (findet Dots nicht): Hintergrund von den Rändern aus fluten (Idee
  // aus Silk). Liefert die Punkte oder null (dann ist es ein Bild, das die Kachel füllt).
  const dotsCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const dotsBright = (r, g, b) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;
  const dotsVivid = (r, g, b) => { const m = Math.max(r, g, b); return m ? (m - Math.min(r, g, b)) / m : 0; };
  const dotsFar = (d, i, c) => { const r = d[i] - c[0], g = d[i + 1] - c[1], b = d[i + 2] - c[2]; return Math.sqrt(r * r + g * g + b * b); };
  // Farbe der Kachel, auf der das Logo sitzt, oder null.
  function dotsPlate(d, w, h) {
    const got = [], edge = Math.max(1, Math.round(w / 64));
    let i;
    const look = (x, y, dx, dy) => {
      for (let k = 0; k < w / 3; k++, x += dx, y += dy) if (d[(y * w + x) * 4 + 3] > 200) {
        i = ((y + dy * edge) * w + x + dx * edge) * 4; if (d[i + 3] > 200) got.push(i); return;
      }
    };
    for (let y = 0; y < h; y++) { look(0, y, 1, 0); look(w - 1, y, -1, 0); }
    for (let x = 0; x < w; x++) { look(x, 0, 0, 1); look(x, h - 1, 0, -1); }
    if (got.length < w) return null;
    const mid = [0, 1, 2].map((k) => { const v = got.map((j) => d[j + k]).sort((p, q) => p - q); return v[v.length >> 1]; });
    return got.filter((j) => dotsFar(d, j, mid) < 34).length / got.length > 0.7 ? mid : null;
  }
  // Nimmt die Kachel weg (schreibt in d); liefert false, wenn nichts übrig bliebe.
  function dotsBare(d, w, h, c) {
    const n = w * h, grey = dotsVivid(c[0], c[1], c[2]) < 0.25 || Math.max(c[0], c[1], c[2]) < 42, glow = liftC(c);
    let reach = null, seen = 0, p, x;
    if (grey && dotsBright(c[0], c[1], c[2]) > 0.12) {
      // helle Kachel: nur was am Rand hängt, damit ein weißer Pfeil im Logo bleibt
      reach = new Uint8Array(n);
      const todo = [];
      const add = (q) => { if (!reach[q] && (d[q * 4 + 3] < 200 || dotsFar(d, q * 4, c) < 92)) { reach[q] = 1; todo.push(q); } };
      for (let k = 0; k < w; k++) { add(k); add(n - 1 - k); }
      for (let k = 0; k < h; k++) { add(k * w); add(k * w + w - 1); }
      while (todo.length) { p = todo.pop(); x = p % w; if (x) add(p - 1); if (x < w - 1) add(p + 1); if (p >= w) add(p - w); if (p < n - w) add(p + w); }
      // und die kleinen Löcher in Buchstaben
      const been = new Uint8Array(n);
      let hole;
      const next = (q) => { if (!been[q] && !reach[q] && d[q * 4 + 3] > 127 && dotsFar(d, q * 4, c) < 92) { been[q] = 1; hole.push(q); } };
      for (let k = 0; k < n; k++) {
        hole = []; next(k);
        for (let z = 0; z < hole.length; z++) { p = hole[z]; x = p % w; if (x) next(p - 1); if (x < w - 1) next(p + 1); if (p >= w) next(p - w); if (p < n - w) next(p + w); }
        if (hole.length < n * 0.0075) for (let z = 0; z < hole.length; z++) reach[hole[z]] = 1;
      }
    }
    const out = new Uint8ClampedArray(d), away = new Float32Array(n);
    for (p = 0; p < n; p++) away[p] = d[p * 4 + 3] < 128 ? 0 : dotsFar(d, p * 4, c);
    for (p = 0; p < n; p++) {
      const i = p * 4;
      if (reach && !(reach[p] || reach[p - 1] || reach[p + 1] || reach[p - w] || reach[p + w])) { seen += Math.max(d[i], d[i + 1], d[i + 2]) / 255; continue; }
      const px = p % w, py = (p / w) | 0;
      let best = p, m = away[p], j;
      if (m > 8) for (let y = Math.max(0, py - 2); y <= Math.min(h - 1, py + 2); y++) for (let k = Math.max(0, px - 2); k <= Math.min(w - 1, px + 2); k++) if (away[j = y * w + k] > m) { m = away[j]; best = j; }
      if (m < 40) { out[i + 3] = 0; continue; }
      let a = Math.max(0, Math.min(1, (away[p] - 8) / (m - 8) / 0.95));
      j = a > 0.9 ? i : best * 4;
      let q = [d[j], d[j + 1], d[j + 2]];
      const l = dotsBright(q[0], q[1], q[2]), top = Math.max(q[0], q[1], q[2]);
      if (!grey && l > 0.45 && dotsVivid(q[0], q[1], q[2]) < 0.35) q = glow.map((v) => (v * 0.72 + 0.28) * 255 * Math.min(1, l * 1.05));
      a *= Math.min(1, top / 110); // Schwarzes sähe man auf Schwarz nicht
      if (d[i + 3] < 200) a *= d[i + 3] / 255;
      out[i] = q[0]; out[i + 1] = q[1]; out[i + 2] = q[2]; out[i + 3] = 255 * a;
      seen += a * Math.max(q[0], q[1], q[2]) / 255;
    }
    if (seen / n < 0.012) return false;
    d.set(out);
    return true;
  }
  // Kachel mit Verlauf: von den Rändern aus fluten, Schritt für Schritt nur zu ähnlichen
  // Nachbarn. Liefert true, wenn ein Logo übrig bleibt (dann steht es in d).
  function floodBare(d, w, h, base) {
    const n = w * h, clear = (p) => d[p * 4 + 3] < 128;
    const dd = (p, q) => Math.abs(d[p * 4] - d[q * 4]) + Math.abs(d[p * 4 + 1] - d[q * 4 + 1]) + Math.abs(d[p * 4 + 2] - d[q * 4 + 2]);
    const e = Math.round(w * 0.04), ring = [];
    for (let k = e; k < w - e; k += w / 64) { const kk = Math.round(k); ring.push(e * w + kk, (h - 1 - e) * w + kk, kk * w + e, kk * w + w - 1 - e); }
    let rough = 0;
    for (let k = 4; k < ring.length; k++) rough += dd(ring[k], ring[k - 4]);
    if (rough / ring.length > 14) return false; // Foto: zu unruhiger Rand
    const bg = new Uint8Array(n), todo = [];
    const add = (p, from) => { if (bg[p]) return; if (clear(p) || from < 0 || (!clear(from) && dd(p, from) < 34)) { bg[p] = 1; todo.push(p); } };
    for (let k = 0; k < w; k++) { add(k, -1); add(n - 1 - k, -1); }
    for (let k = 0; k < h; k++) { add(k * w, -1); add(k * w + w - 1, -1); }
    while (todo.length) { const p = todo.pop(), x = p % w; if (x) add(p - 1, p); if (x < w - 1) add(p + 1, p); if (p >= w) add(p - w, p); if (p < n - w) add(p + w, p); }
    let pr = 0, pg = 0, pb = 0, pn = 0;
    for (let p = 0; p < n; p += 7) if (bg[p] && !clear(p)) { pr += d[p * 4]; pg += d[p * 4 + 1]; pb += d[p * 4 + 2]; pn++; }
    if (!pn) return false;
    const plate = [pr / pn, pg / pn, pb / pn];
    for (let p = 0; p < n; p++) if (!bg[p] && !clear(p) && dotsFar(d, p * 4, plate) < 30) bg[p] = 1; // Löcher in Buchstaben
    let fg = 0;
    for (let p = 0; p < n; p++) if (!bg[p] && !clear(p)) fg++;
    if (fg < n * 0.012 || fg > n * 0.8) return false;
    const mx = Math.max(plate[0], plate[1], plate[2]);
    const app = mx > 60 && (mx - Math.min(plate[0], plate[1], plate[2])) / mx > 0.35 ? liftC(plate) : null, tint = lighter(base);
    for (let p = 0; p < n; p++) {
      const i = p * 4;
      if (bg[p] || clear(p)) { d[i + 3] = 0; continue; }
      let q = [d[i], d[i + 1], d[i + 2]];
      const l = dotsBright(q[0], q[1], q[2]);
      if (Math.max(q[0], q[1], q[2]) < 70) q = tint;
      else if (app && l > 0.45 && dotsVivid(q[0], q[1], q[2]) < 0.35) q = app.map((v) => (v * 0.72 + 0.28) * 255 * Math.min(1, l * 1.05));
      d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2];
      d[i + 3] = Math.min(255, Math.max(0, (dotsFar(d, i, plate) - 20) * 4)); // Kantenglättung bleibt weich
    }
    return true;
  }
  // Auf die sichtbaren Bildpunkte zuschneiden.
  function dotsTrim(cv, d) {
    const w = cv.width, h = cv.height;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let p = 0; p < w * h; p++) {
      const i = p * 4;
      if (d[i + 3] > 40 && Math.max(d[i], d[i + 1], d[i + 2]) > 50) { const x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < x0) return null;
    const c = dotsCanvas(x1 - x0 + 1, y1 - y0 + 1);
    c.getContext('2d').drawImage(cv, -x0, -y0);
    return c;
  }
  // Auf ein Raster verkleinern, so dass das Logo etwa T × T Punkte bedeckt (breite etwas
  // mehr), schrittweise halbiert, damit dünne Linien bleiben. Liefert die Punkte.
  function dotsCells(cv, T) {
    const W = Math.round(T * 1.64);
    const k = Math.min(T * Math.max(1, Math.min(1.25, Math.pow(cv.width / cv.height, 0.27))) / Math.sqrt(cv.width * cv.height), (W - 2) / cv.width, (W - 2) / cv.height);
    const w = Math.max(1, cv.width * k), h = Math.max(1, cv.height * k);
    let from = cv;
    while (from.width > w * 2.2) { const half = dotsCanvas(from.width / 2, from.height / 2); half.getContext('2d').drawImage(from, 0, 0, half.width, half.height); from = half; }
    const c = dotsCanvas(W, W), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, (W - w) / 2, (W - h) / 2, w, h);
    const d = g.getImageData(0, 0, W, W).data, out = [];
    let x0 = W, y0 = W, x1 = -1, y1 = -1;
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, a0 = d[i + 3] / 255;
        if (!a0) continue;
        let a = Math.max(0, Math.min(1, (a0 - 0.18) / 0.5));
        a = a * a * (3 - 2 * a);
        if (a < 0.05) continue;
        const gain = a / a0, col = [0, 1, 2].map((k2) => Math.min(255, Math.round(d[i + k2] * gain)));
        if (Math.max(col[0], col[1], col[2]) < 8) continue;
        out.push([x, y, col[0], col[1], col[2], a]);
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (out.length < 6) return null;
    // Quadratisches Raster um das Logo, mit etwas Rand
    const N = Math.ceil(Math.max(x1 - x0 + 1, y1 - y0 + 1) * 1.08);
    const ox = Math.floor((N - (x1 - x0 + 1)) / 2) - x0, oy = Math.floor((N - (y1 - y0 + 1)) / 2) - y0;
    out.forEach((q) => { q[0] += ox; q[1] += oy; });
    out.n = N;
    return out;
  }
  function cutLogo(img, base) {
    const nw = img.naturalWidth || img.width || 256, nh = img.naturalHeight || img.height || 256, k = Math.min(1, 256 / Math.max(nw, nh));
    const cv = dotsCanvas(nw * k, nh * k), x = cv.getContext('2d'), w = cv.width, h = cv.height, n = w * h;
    x.drawImage(img, 0, 0, w, h);
    let pic;
    try { pic = x.getImageData(0, 0, w, h); } catch (e) { return null; }
    const d = pic.data;
    let solid = 0;
    for (let i = 3; i < n * 4; i += 4) if (d[i] > 128) solid++;
    const full = solid / n > 0.9, c = full ? dotsPlate(d, w, h) : null;
    if (full && !(c ? dotsBare(d, w, h, c) : floodBare(d, w, h, base || glowRgb))) return null;
    // Ein schwarzes Logo ginge auf Schwarz verloren: weiß machen.
    let dark = 0, lit = 0;
    for (let i = 0; i < n * 4; i += 4) if (d[i + 3] > 128) { if (Math.max(d[i], d[i + 1], d[i + 2]) < 80) dark++; else lit++; }
    if (dark > lit * 1.5) {
      for (let i = 0; i < n * 4; i += 4) if (dotsVivid(d[i], d[i + 1], d[i + 2]) < 0.35 || Math.max(d[i], d[i + 1], d[i + 2]) < 60) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }
    }
    x.putImageData(pic, 0, 0);
    const t = dotsTrim(cv, d);
    return t ? dotsCells(t, 39) : null;
  }

  // Liefert die Pixel als [[x, y, r, g, b], …] oder null.
  function pixSample(h, cb, N, base) {
    const N0 = N; // ein fest verlangtes Raster bleibt grob
    N = N || PIX_N;
    base = base || glowRgb;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d');
    const read = (kind) => {
      let px;
      try { px = g.getImageData(0, 0, N, N).data; } catch (e) { return cb(null); }
      const tint = lighter(base);
      const out = [];
      const r0 = N * 0.24; // abgerundete Ecken wie bei den Icons
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const i = (y * N + x) * 4;
          if (px[i + 3] < 110) continue;
          if (kind === 'tile') {
            const cx = x + 0.5, cy = y + 0.5;
            const dx = Math.max(r0 - cx, 0, cx - (N - r0)), dy = Math.max(r0 - cy, 0, cy - (N - r0));
            if (dx * dx + dy * dy > r0 * r0) continue;
          }
          let col = kind === 'glyph' ? tint : [px[i], px[i + 1], px[i + 2]];
          out.push([x, y, col[0], col[1], col[2], 1]);
        }
      }
      const res = out;
      res.n = N;
      cb(res);
    };
    // Symbole und Nummern groß zeichnen und wie die Logos aufs feine Raster bringen
    // (dotsTrim/dotsCells nach Dots), in der Farbe des Scheins.
    const fineCells = (draw) => {
      const S = 256, cv = dotsCanvas(S, S), x = cv.getContext('2d');
      draw(x, S);
      let t;
      try { t = dotsTrim(cv, x.getImageData(0, 0, S, S).data); } catch (e) { return null; }
      const cells = t && dotsCells(t, 39);
      if (!cells) return null;
      const tint = lighter(base);
      cells.forEach((q) => { q[2] = tint[0]; q[3] = tint[1]; q[4] = tint[2]; });
      return cells;
    };
    const drawText = () => {
      if (!N0) {
        const cells = fineCells((x, S) => {
          x.fillStyle = '#fff';
          x.font = '700 ' + (h.pixText.length > 2 ? 104 : h.pixText.length > 1 ? 140 : 180) + 'px sans-serif';
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          x.fillText(h.pixText, S / 2, S / 2);
        });
        if (cells) return cb(cells);
      }
      g.fillStyle = 'rgb(' + (h.pixBg || base).join(',') + ')';
      g.fillRect(0, 0, N, N);
      g.fillStyle = '#fff';
      g.font = '700 ' + (h.pixText.length > 2 ? 10 : 14) + 'px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(h.pixText, N / 2, N / 2 + 1);
      return read('tile');
    };
    if (h.pixText && !h.iconUrl) return drawText();
    const img = loadImg(h.iconUrl);
    img.onload = () => {
      if (!h.iconUrl) {
        const cells = N0 ? null : fineCells((x, S) => x.drawImage(img, 0, 0, S, S));
        if (cells) return cb(cells);
        g.drawImage(img, 2, 2, N - 4, N - 4);
        return read('glyph');
      }
      const cells = cutLogo(img, base);
      if (cells) return cb(cells);
      g.drawImage(img, 0, 0, N, N);
      read('tile');
    };
    // Logo nicht ladbar (z. B. offline): Nummer bzw. Kürzel statt nichts.
    img.onerror = () => (h.pixText ? drawText() : cb(null));
    img.src = h.iconUrl || pixGlyph(h.pix || 'apps');
  }

  function showPixel(item) {
    if (!item || !pixOn()) return;
    const key = item.key + '|' + glowRgb.join(',');
    if (key === pixKey) return;
    pixKey = key;
    const cached = pixCache[key];
    const use = (cells) => {
      const cv = $('pix');
      const g = cv.getContext('2d');
      cancelAnimationFrame(pixFrame);
      if (!cells || !cells.length) { g.clearRect(0, 0, cv.width, cv.height); fieldShow(null, cv.width / 15 | 0 || PIX_N, 15, false); return; }
      const dots = settings.pixShape !== 'squares';
      if (!dots) cells = cells.filter((q) => q[5] === undefined || q[5] >= 0.4);
      // Aufbau als Welle (nach Dots): von der Seite her, aus der der Fokus kam.
      const N = cells.n || PIX_N;
      const ox = pixFrom < 0 ? -2 : pixFrom > 0 ? N + 2 : N / 2, oy = pixFrom ? N * 0.75 : N + 2;
      cells.sort((p, q) => ((p[0] - ox) * (p[0] - ox) + (p[1] - oy) * (p[1] - oy)) - ((q[0] - ox) * (q[0] - ox) + (q[1] - oy) * (q[1] - oy)));
      // Ganzzahlige Pixel in hoher Auflösung, damit die Kanten scharf bleiben.
      // So groß wie angezeigt (38vh).
      const res = PIX_RES * Math.max(1, window.innerHeight / 1080);
      const pitch = Math.max(4, Math.round(res / N)), size = N * pitch;
      const sh = $('pixshine'), gs = sh.getContext('2d');
      if (cv.width !== size) { cv.width = size; cv.height = size; sh.width = size; sh.height = size; }
      $('shinewin').classList.remove('sweep');
      shineDirty = false;
      gs.clearRect(0, 0, size, size);
      const s = pitch - Math.max(1, Math.round(pitch * PIX_GAP / PIX_CELL));
      const rMax = pitch * 0.5;
      // Beim schnellen Blättern sofort ganz zeichnen statt die Animation neu zu starten.
      const t0 = performance.now(), dur = t0 - pixLastAt < 350 ? 0 : 480;
      pixLastAt = t0;
      if (dots) fieldShow(cells, N, pitch, !dur);
      g.clearRect(0, 0, cv.width, cv.height);
      // Das Punktfeld zeigt das Logo selbst; die versteckte Leinwand bliebe nur Arbeit
      // (eine halbe Sekunde lang jedes Bild neu gezeichnet) – bei jedem Fokuswechsel.
      if (document.body.classList.contains('pixfield')) return;
      const shine = Math.max(1, Math.round(pitch / 4));
      let drawn = 0;
      // Punkte gleicher Farbe in einem Pfad: viel schneller als jeder einzeln.
      const paint = (ctx, from, to) => {
        const groups = {};
        for (let i = from; i < to; i++) {
          const c = cells[i], k = 'rgb(' + (c[2] & 248) + ',' + (c[3] & 248) + ',' + (c[4] & 248) + ')';
          (groups[k] || (groups[k] = [])).push(c);
        }
        Object.keys(groups).forEach((k) => {
          ctx.fillStyle = k;
          ctx.beginPath();
          groups[k].forEach((c) => {
            const cov = c[5] === undefined ? 1 : c[5];
            const r = rMax * 0.87 * Math.sqrt(cov); // nach Dots
            const x = c[0] * pitch + pitch / 2, y = c[1] * pitch + pitch / 2;
            ctx.moveTo(x + r, y);
            ctx.arc(x, y, r, 0, 6.2832);
          });
          ctx.fill();
        });
      };
      const step = (now) => {
        const upto = dur ? Math.max(drawn, Math.min(cells.length, Math.ceil(cells.length * (now - t0) / dur))) : cells.length;
        if (dots) paint(g, drawn, upto);
        else {
          for (let i = drawn; i < upto; i++) {
            const c = cells[i], x = c[0] * pitch, y = c[1] * pitch;
            g.fillStyle = 'rgb(' + c[2] + ',' + c[3] + ',' + c[4] + ')';
            g.fillRect(x, y, s, s);
            g.fillStyle = 'rgba(255,255,255,0.13)'; // LED-Glanz
            g.fillRect(x, y, s, shine);
          }
        }
        drawn = upto;
        if (drawn < cells.length) { pixFrame = requestAnimationFrame(step); return; }
        // Fertig: Der Lichtstreif zieht gleich einmal darüber (Kopie erst dann).
        shineDirty = true;
        pixSweepSoon(1200);
      };
      pixFrame = requestAnimationFrame(step);
    };
    if (cached) return use(pixCopy(cached));
    pixSample(item.hero, (cells) => {
      pixStore(key, cells);
      if (pixKey === key) use(cells && pixCopy(cells));
    }, 0, null);
  }
  // Abgetastete Logos: Laden, Dekodieren und Auslesen nur einmal pro Element und Farbe.
  const pixCache = {}, pixOrder = [];
  let pixLastAt = 0;
  function pixCopy(c) { const a = c.slice(); a.n = c.n; return a; }
  function pixStore(key, cells) {
    if (!cells || pixCache[key]) return;
    if (pixOrder.push(key) > 80) delete pixCache[pixOrder.shift()];
    pixCache[key] = cells;
  }
  // ================================================================ Punktfeld (nach Dots)
  // Shader und Ablauf stammen aus Dots (github.com/alharethh/glasshouse-dots, MIT-Lizenz,
  // Copyright (c) 2026 alharethh), zugeschnitten auf das Logo-Feld oben rechts: Das Logo ist
  // eine Stelle in einem Feld aus Punkten, das ringsum schwach in der App-Farbe glimmt und in
  // langsamen Wellen schwillt. Ein Wechsel zeichnet die Punkte mit einer Welle um, das Logo
  // atmet, ab und zu gleitet Licht darüber, das Feld wiegt sich leicht. Alles auf dem
  // Grafikchip. Ohne WebGL oder mit „Quadrate“ bleibt das gezeichnete Logo.
  const FIELD_PAD_S = '.18'; // muss zu FIELD_PAD und #pixfield (left/top -18 %, Breite 136 %) passen
  const FIELD_VS = 'precision highp float;attribute vec2 g;uniform sampler2D A,B;uniform float G,N,P,side,t,w,load,px;uniform vec2 o;uniform vec3 C0,C1,D0,D1;varying vec3 c;varying float r,s;\n' +
    'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\n' +
    'float n(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(h(i),h(i+vec2(1.,0.)),u.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),u.x),u.y);}\n' +
    'void main(){float R=G*10.;vec2 p=(g+.5)*10.,mid=vec2(R*.5),uv=(g+.5)/G;\n' +
    // die Welle des letzten Wechsels: von o aus über das Feld, dahinter das neue Logo
    '  vec2 q=p-o*R;float d0=length(q),x=R*1.7*(1.-exp(-w*1.55))-d0,m=smoothstep(-30.,150.,x+60.*(h(g)-.5));\n' +
    '  vec4 L=side>.5?texture2D(B,uv):texture2D(A,uv);float wt=side>.5?m:1.-m;vec3 a=mix(C0,C1,m),b=mix(D0,D1,m);\n' +
    '  float bump=exp(-x*x/9000.)*exp(-w*2.1);vec2 mv=q/(d0+1.)*bump;\n' +
    // die Ruhe: langsame Schwellen aus der Mitte; beim Öffnen schnellere Ringe
    '  float d=length(p-mid)/R,sw=.5+.5*sin(d*mix(16.,40.,load)-t*mix(1.1,3.4,load)+mix(1.5,.45,load)*sin(p.x*.0041+p.y*.0027+t*.3)*sin(p.y*.0052-p.x*.0019-t*.21));\n' +
    '  float f=sw*sw*exp(-d*mix(2.4,3.2,load));\n' +
    '  vec2 z=mat2(.8,.6,-.6,.8)*p*.0068+vec2(t*.06,-t*.045);float drift=.64*n(z)+.36*n(z.yx*2.3-t*.05);\n' +
    // zum Rand hin verlischt das Feld, damit es in die Seide übergeht
    '  float e=1.-smoothstep(.32,.5,d);\n' +
    '  vec3 tint=mix(a,b,smoothstep(.0,.45,d));float br=(.16+.1*drift+.95*f)*e;r=.85+2.5*f*e;\n' +
    // das Logo atmet, und ab und zu gleitet das Licht darüber
    '  float bl=.84+.16*sin(t*.75+p.x*.011-p.y*.008+1.5*sin(p.y*.006+t*.4)),sh=p.x*.8+p.y*.5-mod(t*480.,5280.)+300.,lit=exp(-sh*sh/26000.);\n' +
    '  float la=sqrt(clamp(L.a,0.,1.)),lg=smoothstep(.05,.4,L.a);vec3 lc=L.rgb/max(L.a,.01);\n' +
    '  c=mix(tint*br,lc*(.5+.5*bl+.3*lit),lg);r=mix(r,max(r*.6,4.35*la*bl+.4*lit*la),smoothstep(.02,.25,L.a));\n' +
    '  bump=min(bump,1.)*e;c+=tint*bump*.75*(1.-lg*.6);r+=bump*2.3;c*=wt;\n' +
    // das Feld wiegt sich wie Stoff unter Wasser; beim Öffnen kommt das Logo nach vorn
    '  vec2 v=p+mv*9.*e+vec2(3.2*sin(p.y*.0075+t*.6)+1.6*sin(p.x*.011-t*.37),4.2*sin(p.x*.0062+t*.5)+1.8*sin(p.y*.012+t*.43))*e;\n' +
    '  v=mix(v,mid+(v-mid)*1.1,load*step(.02,L.a));r*=1.+.42*load*lg;\n' +
    '  if(max(c.r,max(c.g,c.b))<.012){gl_Position=vec4(2.,2.,0.,1.);gl_PointSize=1.;return;}\n' +
    '  r*=px;s=ceil(r*2.+2.);gl_PointSize=s;vec2 fq=((v*.1-P)/N+' + FIELD_PAD_S + ')/' + (1 + 2 * 0.18).toFixed(2) + ';gl_Position=vec4(fq.x*2.-1.,1.-fq.y*2.,0.,1.);}';
  // Punkt mit weicher Kante; leuchtet über der Seide statt sie abzudecken.
  const FIELD_FS = 'precision mediump float;varying vec3 c;varying float r,s;void main(){float k=clamp(r-length(gl_PointCoord-.5)*s+.5,0.,1.);' +
    'float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*k,k*clamp(l*4.,0.,1.));}';
  const FIELD_PAD = 0.18; // Rand des Felds rund ums Logo, je Seite (Anteil der Logo-Breite)
  // Zwei Raster: das der neuen App und das der vorigen, bis die Welle darüber gelaufen ist.
  const F = { gl: null, U: {}, tex: [null, null], grid: [], cur: 0, old: false, failed: false, running: false,
    waveAt: -99, o: [0.5, 1.15], C: [[1, 1, 1], [1, 1, 1]], D: [[1, 1, 1], [1, 1, 1]], odd: 0, px: 1 };
  const fieldOn = () => settings.pixShape !== 'squares' && !F.failed && (F.gl || fieldSetup());

  function fieldSetup() {
    try {
      const cv = $('pixfield');
      const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
      if (!gl) throw new Error('kein WebGL');
      const P = gl.createProgram();
      [[gl.VERTEX_SHADER, FIELD_VS], [gl.FRAGMENT_SHADER, FIELD_FS]].forEach((q) => {
        const sh = gl.createShader(q[0]);
        gl.shaderSource(sh, q[1]);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
        gl.attachShader(P, sh);
      });
      gl.bindAttribLocation(P, 0, 'g');
      gl.linkProgram(P);
      if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P));
      gl.useProgram(P);
      ['A', 'B', 'G', 'N', 'P', 'side', 't', 'w', 'px', 'o', 'C0', 'C1', 'D0', 'D1'].forEach((k) => { F.U[k] = gl.getUniformLocation(P, k); });
      gl.uniform1i(F.U.A, 0);
      gl.uniform1i(F.U.B, 1);
      F.grid = [0, 1].map(() => ({ G: 0, N: 1, pad: 0, pts: 0, buf: gl.createBuffer() }));
      gl.enableVertexAttribArray(0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      F.tex = [0, 1].map(() => {
        const tx = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tx);
        [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        return tx;
      });
      F.gl = gl;
      return true;
    } catch (e) {
      F.failed = true;
      document.body.classList.remove('pixfield');
      return false;
    }
  }

  // Neues Logo ins Feld: alte Punkte bleiben, bis die Welle sie umzeichnet.
  // cells wie bei showPixel, N Logo-Raster, pitch Bildpunkte je Zelle.
  function fieldShow(cells, N, pitch, instant) {
    if (!fieldOn()) return;
    const gl = F.gl, pad = Math.round(N * FIELD_PAD), G = N + 2 * pad;
    // Die Leinwand bleibt gleich groß; jedes Raster rechnet seine Punkte selbst auf sie um.
    // So zeigt das alte Raster das alte Logo unverändert, bis die Welle es erreicht.
    const cv = $('pixfield'), size = Math.round(PIX_RES * Math.max(1, window.innerHeight / 1080) * (1 + 2 * FIELD_PAD));
    if (cv.width !== size) { cv.width = size; cv.height = size; }
    F.old = F.grid[F.cur].pts > 0 && !instant;
    F.cur = 1 - F.cur;
    const gr = F.grid[F.cur];
    gr.N = N; gr.pad = pad;
    if (gr.G !== G) {
      gr.G = G;
      const pts = new Float32Array(G * G * 2);
      for (let y = 0, i = 0; y < G; y++) for (let x = 0; x < G; x++) { pts[i++] = x; pts[i++] = y; }
      gl.bindBuffer(gl.ARRAY_BUFFER, gr.buf);
      gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW);
      gr.pts = G * G;
    }
    // Logo als Bild in Feldgröße: Farbe mit Deckung multipliziert, Deckung im Alphakanal.
    const img = new Uint8Array(G * G * 4);
    (cells || []).forEach((c) => {
      const x = c[0] + pad, y = c[1] + pad;
      if (x < 0 || y < 0 || x >= G || y >= G) return;
      const a = c[5] === undefined ? 1 : c[5], i = (y * G + x) * 4;
      img[i] = c[2] * a; img[i + 1] = c[3] * a; img[i + 2] = c[4] * a; img[i + 3] = a * 255;
    });
    gl.bindTexture(gl.TEXTURE_2D, F.tex[F.cur]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, G, G, 0, gl.RGBA, gl.UNSIGNED_BYTE, img);
    // Farben: die bisherige wird zur alten, die des Scheins zur neuen.
    const lit = (rgb, k) => { const m = Math.max(rgb[0], rgb[1], rgb[2], 1), s = 215 / m; return rgb.map((v) => Math.min(1, v * s / 255 * k)); };
    F.C = [F.C[1], lit(glowRgb, 1)];
    F.D = [F.D[1], lit(shadeC(glowRgb), 0.8)];
    F.o = pixFrom < 0 ? [-0.1, 0.62] : pixFrom > 0 ? [1.1, 0.62] : [0.5, 1.15];
    F.waveAt = instant ? secs() - 9 : secs();
    document.body.classList.add('pixfield');
    if (!F.running) { F.running = true; requestAnimationFrame(fieldFrame); }
  }

  function fieldDraw(now) {
    const gl = F.gl, cv = $('pixfield'), U = F.U;
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F.tex[1 - F.cur]);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, F.tex[F.cur]);
    const w = Math.min(20, secs() - F.waveAt);
    gl.uniform1f(U.t, now / 1000 % 3600);
    gl.uniform1f(U.w, w);
    gl.uniform2fv(U.o, F.o);
    gl.uniform3fv(U.C0, F.C[0]); gl.uniform3fv(U.C1, F.C[1]);
    gl.uniform3fv(U.D0, F.D[0]); gl.uniform3fv(U.D1, F.D[1]);
    // Nach gut zwei Sekunden hat die Welle das ganze Feld überquert: dann nur noch das neue Raster.
    if (w > 2.5) F.old = false;
    [F.old ? 1 - F.cur : -1, F.cur].forEach((k) => {
      if (k < 0) return;
      const gr = F.grid[k];
      if (!gr.pts) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, gr.buf);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(U.G, gr.G); gl.uniform1f(U.N, gr.N); gl.uniform1f(U.P, gr.pad);
      gl.uniform1f(U.px, cv.width / ((1 + 2 * FIELD_PAD) * gr.N) / 10);
      gl.uniform1f(U.side, k === F.cur ? 1 : 0);
      gl.drawArrays(gl.POINTS, 0, gr.pts);
    });
  }

  // 30 Bilder pro Sekunde reichen; bei schwachem Grafikchip 15. Ruht, wenn nichts zu sehen ist.
  function fieldFrame(now) {
    const b = document.body.classList;
    if (!b.contains('pixfield') || !b.contains('pix')) { F.running = false; return; }
    requestAnimationFrame(fieldFrame);
    if (covered || document.hidden || b.contains('idle')) return;
    F.odd = (F.odd + 1) % (b.contains('lowpower') ? 4 : 2);
    if (F.odd) return;
    fieldDraw(now);
  }
  // Für die Tests: ein Bild zeichnen und zählen, wie viele Bildpunkte leuchten.
  function fieldProbe() {
    if (!F.gl || !F.grid[F.cur].G) return { on: false };
    fieldDraw(performance.now());
    const cv = $('pixfield'), px = new Uint8Array(cv.width * cv.height * 4);
    F.gl.readPixels(0, 0, cv.width, cv.height, F.gl.RGBA, F.gl.UNSIGNED_BYTE, px);
    let lit = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] > 40) lit++;
    return { on: true, lit: lit, G: F.grid[F.cur].G, size: cv.width };
  }


  // Vorarbeit im Hintergrund (Idee aus Silk): Farben und Pixel-Logos der Apps
  // nacheinander berechnen, die nächsten am Fokus zuerst, immer nur eine pro
  // Leerlauf-Moment. So ist der erste Besuch einer App schon so schnell wie jeder weitere.
  let prepQueue = [], prepBusy = false;
  function prepareApps() {
    const row = rows[appsIndex()];
    if (!row) return;
    const at = row.col || 0;
    prepQueue = row.items.map((it, i) => ({ it: it, d: Math.abs(i - at) }))
      .filter((x) => x.it.app && x.it.hero.iconUrl)
      .sort((a, b) => a.d - b.d).map((x) => x.it);
    if (!prepBusy) prepNext();
  }
  function prepNext() {
    const it = prepQueue.shift();
    if (!it || covered || document.hidden) { prepBusy = false; return; }
    prepBusy = true;
    const later = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 2000 }) : setTimeout(f, 50));
    later(() => iconColours(it.hero.iconUrl, (c) => {
      const glow = settings.glow && (c ? c[0] : it.hero.colour) ? (c ? c[0] : it.hero.colour) : ACCENT;
      const key = it.key + '|' + glow.join(',');
      if (!pixOn() || pixCache[key]) return prepNext();
      pixSample(it.hero, (cells) => { pixStore(key, cells); setTimeout(prepNext, 0); }, undefined, glow);
    }));
  }

  // ================================================================ Seidenwellen
  // Der Shader stammt aus Silk (github.com/alharethh/glasshouse-silk, MIT-Lizenz):
  // Stofffalten, die der Grafikchip in jedem Bild neu berechnet. Das Licht folgt dem
  // Fokus, eine Welle trägt die Farbe der neuen App über den Stoff. Schafft der Chip
  // es nicht, wird das Bild kleiner statt langsamer. Ohne WebGL bleibt alles beim Alten.
  // „open“ (Abdunkeln beim App-Start) bleibt ungesetzt und damit 0, ebenso „load“ im Punktfeld.
  const SILK_FS = "precision highp float;\nuniform vec2 S;uniform float t,fx,gust,wave,open,rest;uniform mediump vec3 A0,A1,B0,B1;\nvec3 W(vec3 u){float x=fract(u.x*.15915494+.25)-.5,k=abs(x)*2.,m=k*(1.-k);return vec3(1.-2.*k*(k+2.*m),(x<0.?3.8197186:-3.8197186)*m*u.yz);}\nvec3 T(float s){return vec3(t*s,0.,0.);}\nvoid main(){\n  vec2 p=vec2(gl_FragCoord.x,S.y-gl_FragCoord.y)/S.y;        // 1.78 across, 1 down\n  vec3 a=vec3(dot(p,vec2(.95,-.31)),.95,-.31),b=vec3(dot(p,vec2(.465,1.425)),.465,1.425);\n  b+=.3*W(a*2.1+T(.18))+.15*W(a*3.9-b*1.1-T(.14));\n  a+=.24*W(b*1.5+T(.12));\n  b+=.085*W(a*5.1+b*2.3+T(.17));\n  vec3 q=b*4.1+.6*W(a*1.5+T(.09));\n  vec3 h=.46*W(q)+.26*W(q*1.9+a*1.7+1.2*W(a*1.2-T(.1)))+.11*W(q*3.7-a*2.9+T(.15))+.032*W(q*8.3+a*4.6-T(.17));\n  if(gust>.01)h+=gust*.05*W(a*6.5-b*5.-T(3.2));\n  vec3 n=normalize(vec3(-h.yz*.2,1.));\n  vec3 l=normalize(vec3((fx-p.x)*.62,-.7,.62)),v=normalize(l+vec3(0.,0.,1.));\n  mediump float d=max(dot(n,l),0.),s=max(dot(n,v),0.),s2=s*s,s4=s2*s2,s8=s4*s4,s16=s8*s8;\n  mediump float under=max(dot(n,normalize(vec3(-.35,.8,.42))),0.);under*=under;\n  mediump float deep=.3+.7*smoothstep(-.75,.55,h.x);         // down in a fold is darker\n  mediump float I=(.014+.11*d*d*d+.42*s8*s4)*deep,G=.17*s16*s16*s16*deep;\n  vec2 c=(p-vec2(mix(.889,fx,.4),.3))*vec2(.8,1.05);\n  mediump float reach=exp(-dot(c,c)*1.4)*1.22,low=1.-smoothstep(.26,.8,p.y)*(1.-.5*rest);\n  reach*=low*low*(3.-2.*low);\n  reach*=mix(1.,.5,smoothstep(.75,.1,p.x)*smoothstep(.42,.08,p.y));   // softer behind the clock\n  float far=length((p-vec2(fx,.8))*vec2(1.,1.15))+.1*h.x;\n  mediump float k=1.-smoothstep(wave-.3,wave+.02,far);\n  mediump vec3 one=mix(A0,B0,k),two=mix(A1,B1,k);\n  mediump float e=(far-wave+.14)/.13,edge=wave<2.4?exp(-e*e):0.;\n  mediump vec3 col=mix(two,one,smoothstep(.1,.7,s4))*I*(1.+edge*.9)+two*under*under*.36*deep+mix(vec3(1.),one,.62)*G;\n  col*=reach*mix(1.,.34+.05*sin(t*2.6),open);\n  gl_FragColor=vec4(1.-exp(-col*1.55)+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.,1.);\n}";
  const PLAIN = [[0.87, 0.91, 0.98], [0.37, 0.45, 0.6]];
  const liftC = (c) => { const m = Math.max(c[0], c[1], c[2], 1); return c.map((v) => Math.min(1, (v / m) * 0.9 + 0.06)); };
  const shadeC = (c) => [c[0] * 0.55 + c[2] * 0.12, c[1] * 0.55 + c[0] * 0.06, c[2] * 0.6 + c[0] * 0.1];
  const W = {
    gl: null, U: {}, ready: false, running: false, failed: false,
    sizes: [960, 800, 640], size: 0, seen: 0, slow: 0, last: 0, odd: 0, prev: 0, waveAt: -9, fxEl: null,
    v: { t: 40 + Math.random() * 600, fx: 1.2, gust: 0, wave: 9, rest: 0, from: PLAIN, to: PLAIN }
  };
  const wavesOn = () => settings.background === 'wellen' && !W.failed;
  const secs = () => performance.now() / 1000;
  const toward = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-dt * k));

  function wavesSetup() {
    const cv = $('waves');
    const opt = { alpha: false, antialias: false, depth: false, stencil: false };
    const gl = W.gl || cv.getContext('webgl', opt) || cv.getContext('experimental-webgl', opt);
    if (!gl) throw new Error('kein WebGL');
    W.gl = gl;
    const P = gl.createProgram();
    [[gl.VERTEX_SHADER, 'attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}'], [gl.FRAGMENT_SHADER, SILK_FS]].forEach((q) => {
      const sh = gl.createShader(q[0]);
      gl.shaderSource(sh, q[1]);
      gl.compileShader(sh);
      gl.attachShader(P, sh);
    });
    gl.bindAttribLocation(P, 0, 'v');
    gl.linkProgram(P);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P));
    gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    ['S', 't', 'fx', 'gust', 'wave', 'rest', 'A0', 'A1', 'B0', 'B1'].forEach((n) => { W.U[n] = gl.getUniformLocation(P, n); });
    W.ready = true;
  }

  function wavesDraw() {
    const gl = W.gl, cv = $('waves'), v = W.v, U = W.U;
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(U.S, cv.width, cv.height);
    ['t', 'fx', 'gust', 'wave', 'rest'].forEach((n) => gl.uniform1f(U[n], v[n]));
    gl.uniform3fv(U.A0, v.from[0]); gl.uniform3fv(U.A1, v.from[1]);
    gl.uniform3fv(U.B0, v.to[0]); gl.uniform3fv(U.B1, v.to[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function wavesStep(dt) {
    const v = W.v, q = (secs() - W.waveAt) / 0.95;
    if (W.fxEl) { // Licht folgt dem Fokus (einmal messen pro Wechsel)
      const r = W.fxEl.getBoundingClientRect();
      W.fxTo = (r.left + r.width / 2) / window.innerHeight;
      W.fxEl = null;
    }
    v.gust = toward(v.gust, 0, 1.1, dt);
    v.t += dt * (0.82 + v.gust * 0.9);
    v.fx = toward(v.fx, W.fxTo || 1.2, 2.8, dt);
    v.wave = q < 1 ? 0.02 + 2.2 * (1 - Math.pow(1 - q, 1.7)) : 9;
    const rest = document.body.classList.contains('idle') || document.body.classList.contains('night');
    v.rest = toward(v.rest, rest ? 1 : 0, rest ? 1.1 : 4, dt);
  }

  function wavesFrame(ts) {
    if (!W.running) return;
    if (!wavesAlive()) { W.running = false; return; }
    requestAnimationFrame(wavesFrame);
    const gap = W.last ? ts - W.last : 16;
    W.last = ts;
    // Kommt der Chip nicht mit, wird das Bild kleiner statt langsamer.
    if (gap < 400 && !launching) { W.seen++; if (gap > 26) W.slow++; }
    if (W.seen >= 120) {
      // Schon in der kleinsten Stufe zu langsam: Atmen und Lichtstreif des Logos abschalten.
      if (W.slow > 36 && W.size === W.sizes.length - 1) document.body.classList.add('lowpower');
      if (W.slow > 36 && W.size < W.sizes.length - 1) {
        W.size++;
        const cv = $('waves');
        cv.width = W.sizes[W.size];
        cv.height = Math.round(W.sizes[W.size] * 9 / 16);
      }
      W.seen = W.slow = 0;
    }
    W.odd ^= 1;
    if (W.odd) return; // 30 Bilder pro Sekunde reichen
    const n = secs(), dt = Math.min(0.1, n - (W.prev || n));
    W.prev = n;
    wavesStep(dt);
    wavesDraw();
  }

  const wavesAlive = () => wavesOn() && W.ready && !covered && !screenOff && !document.hidden;

  function wavesCheck() {
    const on = wavesOn();
    if (on && !W.ready && !W.failed) {
      try { wavesSetup(); } catch (e) { W.failed = true; console.warn('Seidenwellen aus:', e.message); }
    }
    document.body.classList.toggle('waves', wavesOn() && W.ready);
    if (wavesAlive() && !W.running) {
      W.running = true; W.last = 0; W.prev = 0; W.seen = W.slow = 0;
      requestAnimationFrame(wavesFrame);
    }
  }

  // Neue Farbe: eine Welle trägt sie über den Stoff.
  function wavesPick(rgb, rgb2) {
    const one = liftC(rgb), c = [one, rgb2 ? liftC(rgb2) : shadeC(one)];
    const v = W.v, n = secs();
    if (v.to[0].join() === c[0].join() && v.to[1].join() === c[1].join()) return;
    if (n - W.waveAt > 0.4) { v.from = v.to; W.waveAt = n; }
    v.to = c;
    v.gust = Math.min(1, v.gust + 0.55);
  }
  function wavesFocus(el) { W.fxEl = el; W.v.gust = Math.min(1, W.v.gust + 0.25); }

  $('waves').addEventListener('webglcontextlost', (e) => { e.preventDefault(); W.ready = false; W.running = false; });
  $('waves').addEventListener('webglcontextrestored', () => { try { wavesSetup(); wavesCheck(); } catch (e) { W.failed = true; wavesCheck(); } });

  // ================================================================ App-Start
  // Nach Silk (github.com/alharethh/glasshouse-silk, MIT): Die App direkt beim
  // App-Manager des Fernsehers starten, ohne LGs Ladebildschirm und ohne eigene
  // Animation. Wo der Fernseher das nicht erlaubt, nach 1,5 s über Glasshouse.

  let launching = null, launchTimers = [], lunaLine = null;

  function clearLaunchTimers() {
    launchTimers.forEach(clearTimeout);
    launchTimers = [];
  }

  function launchApp(item) {
    const a = item.app;
    if (launching === a.id) return; // zweites OK, während die App noch startet
    endLaunch();
    launching = a.id;
    remember(a);
    const viaGlasshouse = () => { if (launching === a.id) GH.open('app', a.id, launchFailed(a)); };
    launchTimers.push(setTimeout(endLaunch, 25000)); // danach ist ein neuer Versuch möglich
    launchTimers.push(setTimeout(() => { if (!covered && !document.hidden) viaGlasshouse(); }, 13000));
    lunaLaunch(a.id, viaGlasshouse);
  }

  function lunaLaunch(id, other) {
    let asked = false;
    const fallback = () => { if (!asked) { asked = true; other(); } };
    if (!window.PalmServiceBridge || /^page:/.test(id)) return fallback();
    try {
      lunaLine = new window.PalmServiceBridge(); // festhalten, sonst geht die Antwort verloren
      lunaLine.onservicecallback = (m) => {
        let r = null;
        try { r = JSON.parse(m); } catch (e) { r = null; }
        if (r && r.returnValue) asked = true;
        else fallback();
      };
      lunaLine.call('luna://com.webos.applicationManager/launch', JSON.stringify({ id: id, noSplash: true, spinner: false }));
      launchTimers.push(setTimeout(fallback, 1500));
    } catch (e) { fallback(); }
  }

  const launchFailed = (a) => (err) => {
    if (!err) return;
    if (launching === a.id) endLaunch();
    toast(a.title + ' ließ sich nicht öffnen' + (err.message ? ': ' + err.message : ''));
  };

  // Die App ist vorne, war es, oder der Start ist gescheitert.
  function endLaunch() {
    clearLaunchTimers();
    launching = null;
  }

  // Der Fernseher meldet sofort, wenn eine App vorne ist oder wieder weg –
  // schneller als der Herzschlag von Glasshouse.
  document.addEventListener('visibilitychange', () => {
    snowCheck();
    endLaunch(); // verdeckt: die App ist vorne; wieder sichtbar: zurück
  });

  // ================================================================ Daten

  const data = { apps: [], inputs: [], channels: [], channelKind: 'iptv', ha: [], haStatus: 'ok', haError: '' };

  function loadCatalogue(cb) {
    GH.catalogue((err, cat) => {
      // Direkt nach dem Einschalten startet Glasshouse eventuell noch.
      if (err) return setTimeout(() => loadCatalogue(cb), 2000);
      data.apps = (cat.apps || []).filter((a) => !a.hidden);
      data.inputs = (cat.inputs || []).filter((i) => !i.hidden);
      cb();
    });
  }

  function loadChannels(cb) {
    data.channels = [];
    if (settings.channels === 'iptv' && GH.iptv) {
      data.channelKind = 'iptv';
      GH.iptv.favourites((err, favs) => {
        if (!err && favs && favs.length) { data.channels = favs; return cb(); }
        GH.iptv.channels((err2, all) => { data.channels = !err2 && all ? all.slice(0, 40) : []; cb(); });
      });
    } else if (settings.channels === 'tuner' && GH.channels) {
      data.channelKind = 'channel';
      GH.channels((err, list) => { data.channels = !err && list ? list.slice(0, 300) : []; cb(); });
    } else {
      cb();
    }
  }

  // haStatus: 'ok' | 'empty' (nicht verbunden oder keine Geräte) | 'error' | 'old' (Glasshouse zu alt)
  function loadHa(cb) {
    // Bis zur Antwort bleiben die bisherigen Geräte stehen: Die Reihe kann jederzeit neu gebaut werden.
    if (!haOn()) { data.ha = []; return cb(); }
    if (!GH.ha) { data.ha = []; data.haStatus = 'old'; return cb(); }
    GH.ha.entities((err, list) => {
      data.ha = !err && list ? list : [];
      data.haStatus = err ? 'error' : (data.ha.length ? 'ok' : 'empty');
      data.haError = err ? (err.message || String(err)) : '';
      cb();
    });
  }

  // Alles laden; neu gebaut wird nur, wenn sich Daten oder Einstellungen geändert haben
  // (z. B. bei jeder Rückkehr zum Startbildschirm sonst unnötig).
  let builtSig = '';
  const curSig = () => JSON.stringify([settings, data, tvFavs, chAll, appOrder, haOpen]);
  function loadAll(force) {
    loadCatalogue(() => loadChannels(() => loadHa(() => {
      if (force !== true && curSig() === builtSig && rows.length) return;
      build();
      prepareApps();
    })));
  }

  // ================================================================ Elemente

  const opener = (kind, id) => () => GH.open(kind, id, done);

  // Großes App-Icon. Die Bühne zeigt den Namen, deshalb kein Text unter dem Icon.
  // Ohne (ladbares) Icon: farbige Kachel mit Anfangsbuchstaben statt grauem Platzhalter.
  function appItem(a) {
    const el = document.createElement('div');
    el.className = 'ic';
    const isPage = String(a.id).indexOf('page:') === 0;
    const tint = nameColour(a.title || a.id);
    const fallback = isPage ? '<div class="fb">' + icon('web') + '</div>'
      : '<div class="fb init" style="background:rgb(' + tint.join(',') + ')">' + esc(initials(a.title)) + '</div>';
    const item = {
      key: 'app:' + a.id,
      el: el,
      app: a,
      hero: {
        eyebrow: () => {
          if (recent && recent.id === a.id) return 'Zuletzt geöffnet · ' + ago(recent.t);
          const row = rowOf(item);
          const list = row ? row.items.filter((x) => x.app) : [];
          return (isPage ? 'Webseite · ' : 'App ') + (list.indexOf(item) + 1) + ' von ' + list.length;
        },
        title: a.title,
        sub: '',
        iconUrl: a.icon || null,
        colour: a.icon ? null : tint,
        pix: isPage ? 'web' : null,
        pixText: a.icon || isPage ? null : initials(a.title),
        pixBg: tint
      },
      open: () => launchApp(item),
      hold: () => startMove(item)
    };
    if (a.icon) {
      const img = document.createElement('img');
      img.src = a.icon;
      img.onerror = () => { el.innerHTML = fallback; item.hero.colour = tint; item.hero.iconUrl = null; item.hero.pixText = isPage ? null : initials(a.title); };
      el.appendChild(img);
    } else {
      el.innerHTML = fallback;
    }
    return item;
  }

  function lgHomeItem() {
    const el = document.createElement('div');
    el.className = 'ic';
    el.innerHTML = '<div class="fb">' + icon('home') + '</div>';
    return {
      key: 'lghome', el: el,
      hero: { eyebrow: 'System', title: 'LG Home', sub: '', colour: [190, 30, 75], pix: 'home' },
      open: () => GH.lgHome(done)
    };
  }

  function pill(cls, dotHtml, name, state) {
    const el = document.createElement('div');
    el.className = 'pl' + (cls ? ' ' + cls : '');
    el.innerHTML = '<div class="dot">' + dotHtml + '</div>' + esc(name) + (state ? '<small>' + esc(state) + '</small>' : '');
    return el;
  }

  const INPUT_ICON = { airplay: 'cast', allinputs: 'apps' };
  function inputItem(i) {
    // Port 0 heißt: kein HDMI-Anschluss (AirPlay, „Alle Eingänge“ usw.).
    const hdmi = typeof i.port === 'number' && i.port > 0;
    const ic = i.tuner ? 'tuner' : hdmi ? 'hdmi' : (INPUT_ICON[i.id] || 'apps');
    return {
      key: 'input:' + i.id,
      el: pill(i.unused ? 'dim' : '', icon(ic), i.title, hdmi ? 'HDMI ' + i.port : ''),
      hero: {
        eyebrow: 'Eingang' + (hdmi ? ' · HDMI ' + i.port : i.tuner ? ' · TV-Empfang' : ''),
        pix: ic,
        title: i.title,
        sub: i.unused ? 'Hier ist gerade nichts angeschlossen' : ''
      },
      open: opener('input', i.id)
    };
  }

  function channelItem(c, kind) {
    const dot = c.logo ? '<img src="' + esc(c.logo) + '">' : esc(c.number);
    const tuner = kind === 'channel';
    const logo = c.logo || (tuner ? tvLogo(c.title) : null);
    const fav = tuner && tvFavs.indexOf(c.id) !== -1;
    const cls = (c.playable === false ? 'dim' : '') + (fav ? ' fav' : '');
    const state = (c.logo ? c.number : '') + (fav ? (c.logo ? ' ' : '') + '★' : '');
    const base = c.locked ? 'Mit PIN geschützt' : c.playable === false ? 'Gerade nicht abspielbar' : (c.radio ? 'Radio' : '');
    return {
      key: kind + ':' + c.id,
      el: pill(cls, dot, c.title, state),
      hero: {
        eyebrow: 'Sender ' + c.number + (kind === 'iptv' ? ' · IPTV' : ' · TV') + (fav ? ' · Favorit' : '') + (c.group ? ' · ' + c.group : ''),
        pixText: c.logo ? null : String(c.number).slice(0, 3), // auch Rückfall, wenn das Senderlogo nicht lädt
        pixBg: [40, 70, 140],
        title: c.title,
        sub: base,
        hint: tuner ? 'OK lang: Favorit' : '',
        iconUrl: logo
      },
      open: opener(kind, c.id),
      hold: tuner ? () => toggleFav(c) : null
    };
  }

  // ================================================================ TV-Favoriten
  // Nur für die Sender des Tuners (IPTV hat eigene Sterne im Dashboard). Markiert
  // wird am Fernseher mit langem OK; gespeichert im Launcher selbst, in der
  // Reihenfolge des Markierens.

  let tvFavs = [];   // Kanal-IDs
  let chAll = false; // Reihe zeigt alle Sender statt nur der Favoriten

  const favChannels = () => {
    const byId = {};
    data.channels.forEach((c) => { byId[c.id] = c; });
    return tvFavs.map((id) => byId[id]).filter(Boolean);
  };
  const showsAll = () => chAll || !favChannels().length;

  function switchItem(toAll) {
    const n = toAll ? data.channels.length : favChannels().length;
    return {
      key: 'channel:switch',
      el: pill('', icon(toAll ? 'list' : 'star'), toAll ? 'Alle Sender' : 'Nur Favoriten', String(n)),
      hero: {
        eyebrow: 'Sender · TV',
        pix: toAll ? 'list' : 'star',
        title: toAll ? 'Alle Sender' : 'Nur Favoriten',
        sub: toAll ? n + ' Sender' : n + ' Favoriten',
        hint: ''
      },
      open: () => {
        chAll = toAll;
        const first = favChannels()[0];
        rebuildChannels(toAll || !first ? 'channel:switch' : 'channel:' + first.id);
      }
    };
  }

  function channelRow() {
    const kind = data.channelKind;
    const items = (list) => list.map((c) => channelItem(c, kind));
    if (kind !== 'channel') return makeRow('channels', 'Sender · IPTV', items(data.channels), true);
    const favs = favChannels();
    if (!favs.length) return makeRow('channels', 'Sender', items(data.channels), true);
    if (chAll) return makeRow('channels', 'Sender · alle', [switchItem(false)].concat(items(data.channels)), true);
    return makeRow('channels', 'Sender · Favoriten', items(favs).concat([switchItem(true)]), true);
  }

  function toggleFav(c) {
    const wasAll = showsAll();
    const i = tvFavs.indexOf(c.id);
    if (i === -1) tvFavs.push(c.id);
    else tvFavs.splice(i, 1);
    // Wer in der Gesamtliste markiert, bleibt dort, um weitere zu markieren.
    chAll = wasAll && tvFavs.length > 0;
    if (GH.storage) GH.storage.set('tvFavs', tvFavs.slice(), () => {});
    toast(i === -1 ? '★ ' + c.title + ' ist jetzt Favorit' : c.title + ' aus den Favoriten entfernt');
    rebuildChannels('channel:' + c.id);
  }

  // Nur die Sender-Reihe neu aufbauen; Fokus auf wantKey, sonst auf dieselbe Stelle.
  function rebuildChannels(wantKey) { rebuildRow('channels', channelRow, wantKey); }
  // Eine Reihe neu aufbauen; Fokus auf wantKey, sonst auf dieselbe Stelle.
  function rebuildRow(id, make, wantKey) {
    const idx = rows.findIndex((r) => r.id === id);
    if (idx === -1) return;
    const row = rows[idx];
    const fresh = make();
    row.el.parentNode.replaceChild(fresh.el, row.el);
    rows[idx] = fresh;
    let c = fresh.items.findIndex((it) => it.key === wantKey);
    if (c === -1) c = Math.min(row.col, fresh.items.length - 1);
    fresh.col = c;
    fresh.track.style.transform = row.track.style.transform;
    fresh.tx = row.tx;
    if (focusedEl && row.el.contains(focusedEl)) focusedEl = null;
    if (activeRowEl === row.el) activeRowEl = null;
    builtSig = curSig();
    if (rowIdx === idx) { heroKey = ''; focus(idx, c, true); }
  }

  function haItem(e) {
    const state = e.error ? 'Nicht erreichbar' : deState(e.valueText || e.state || '');
    const isLight = e.domain === 'light' && e.rgb && e.rgb.length === 3 && e.colorMode !== 'color_temp';
    const el = pill((e.active ? 'on' : '') + (e.error ? ' err' : ''), icon(HA_ICON[e.domain] || 'home'), e.name || e.id, state);
    if (e.active && isLight) el.style.setProperty('--dot', 'rgb(' + e.rgb.join(',') + ')');
    const verb = e.readOnly ? 'Nur Anzeige' : '';
    return {
      key: 'ha:' + e.id,
      el: el,
      hero: {
        eyebrow: 'Zuhause · ' + (HA_KIND[e.domain] || 'Gerät'),
        pix: HA_ICON[e.domain] || 'home',
        title: e.name || e.id,
        sub: [state, verb].filter(Boolean).join(' · '),
        colour: e.active ? (isLight ? e.rgb : [255, 184, 107]) : [110, 130, 165],
        hint: e.adjustable && !e.readOnly ? 'CH +/− stellt ein' : ''
      },
      open: () => {
        if (e.readOnly) return toast((e.name || e.id) + ': nur Anzeige');
        GH.ha.act(e.id, 'toggle', undefined, (err) => { done(err); setTimeout(refreshHa, 500); });
      },
      step: (dir) => {
        if (e.readOnly || !e.adjustable) return toast((e.name || e.id) + ' lässt sich nicht stufenweise stellen');
        GH.ha.act(e.id, 'step', dir, (err) => { done(err); setTimeout(refreshHa, 400); });
      }
    };
  }

  // Statt die Reihe stumm auszublenden: sagen, was fehlt und wo man es einrichtet.
  const HA_SETUP = {
    empty: ['Noch keine Geräte',
      'Im Dashboard unter „Home Assistant“ verbinden und Geräte zur Steuerleiste hinzufügen'],
    error: ['Nicht erreichbar', 'Glasshouse bekommt keine Antwort von Home Assistant. Verbindung im Dashboard prüfen.'],
    old: ['Glasshouse zu alt', 'Diese Glasshouse-Version gibt Launchern noch keine Home-Assistant-Daten. Bitte aktualisieren.']
  };
  function haSetupItem() {
    const info = HA_SETUP[data.haStatus] || HA_SETUP.empty;
    return {
      key: 'ha:setup',
      el: pill('', icon('home'), 'Home Assistant einrichten', info[0]),
      hero: { pix: 'home', eyebrow: 'Zuhause', title: info[0], sub: info[1] + (data.haError ? ' (' + data.haError + ')' : ''), hint: 'OK prüft erneut' },
      open: () => { toast('Wird erneut geprüft…'); refreshHa(); }
    };
  }

  // ================================================================ Reihen

  let rows = [];      // [{ id, el, strip, track, items, col }]
  let rowIdx = 0;

  function makeRow(id, title, items, pills) {
    if (!items.length) return null;
    const el = document.createElement('section');
    el.className = 'row row-' + id;
    const h = document.createElement('h2');
    h.textContent = title;
    el.appendChild(h);
    const strip = document.createElement('div');
    strip.className = 'strip' + (pills ? ' pills' : '');
    const track = document.createElement('div');
    track.className = 'track';
    strip.appendChild(track);
    el.appendChild(strip);
    const row = { id: id, el: el, strip: strip, track: track, items: items, col: 0, tx: 0 };
    items.forEach((it) => {
      track.appendChild(it.el);
      // Nur echte Zeigerbewegung zählt: Rutscht der Inhalt beim Blättern unter dem
      // stehenden Zeiger weg, meldet der Browser ebenfalls „mouseover“.
      const hover = () => { if (pointerActive && !moving && !haMenu) { goalX = null; focus(rows.indexOf(row), row.items.indexOf(it), false); } };
      it.el.addEventListener('mouseover', hover);
      it.el.addEventListener('mousemove', hover);
      it.el.addEventListener('click', () => {
        if (moving) return endMove();
        // Ein Klick in die Reihen schließt die offene Geräteliste; auf ihrem eigenen Knopf nur das.
        const own = haMenu && it.key === 'ha:grp:' + haMenu.k;
        closeHaMenu();
        // Über den Schlüssel suchen: Schließen baut die Zuhause-Reihe neu, Verschieben ordnet die Apps um.
        const r = rows.findIndex((x) => x.id === row.id), c = r === -1 ? -1 : rows[r].items.findIndex((x) => x.key === it.key);
        if (c !== -1) focus(r, c, false);
        if (!own) it.open();
      });
    });
    return row;
  }

  // Zur Tageszeit passende Geräte und Szenen rücken nach vorn (erkannt am Namen).
  const DAYPARTS = [
    [5, 10, /morgen|früh|hell|aufsteh/i],
    [17, 22, /tv|film|kino|abend|fernseh|gemütlich|gedimmt/i],
    [22, 29, /nacht|schlaf|bett/i]
  ];
  function daypart() {
    const h = new Date().getHours();
    const hh = h < 5 ? h + 24 : h;
    return DAYPARTS.findIndex((p) => hh >= p[0] && hh < p[1]);
  }
  // Was gerade zur Tageszeit passt (Abend-, Nacht-, Morgenszenen).
  function dayHits(list) {
    const i = settings.haSmart ? daypart() : -1;
    return i === -1 ? [] : list.filter((e) => DAYPARTS[i][2].test(e.name || e.id));
  }
  function smartSort(list) {
    const hit = dayHits(list);
    return hit.concat(list.filter((e) => hit.indexOf(e) === -1));
  }

  // Zuhause nach Art: Was zur Tageszeit passt, steht einzeln vorn; dann je Art eine
  // Gruppe („Lichter 2 ▸“), eine Art mit nur einem Gerät direkt. OK auf der Gruppe öffnet
  // ihre Geräte als Liste darunter (haMenu).
  let haOpen = null;
  const haGroupOf = (e) => HA_GROUP[e.domain] || 'Weitere';
  function haGrouping() {
    const hits = dayHits(data.ha), rest = data.ha.filter((e) => hits.indexOf(e) === -1);
    const names = [], by = {};
    rest.forEach((e) => { const k = haGroupOf(e); if (!by[k]) { by[k] = []; names.push(k); } by[k].push(e); });
    const on = settings.haGroups && names.length >= 2;
    if (!on || (haOpen && !(by[haOpen] && by[haOpen].length > 1))) haOpen = null;
    return { on: on, hits: hits, names: names, by: by };
  }
  function haRow() {
    if (!data.ha.length) return makeRow('ha', 'Zuhause', [haSetupItem()], true);
    const g = haGrouping();
    if (!g.on) return makeRow('ha', 'Zuhause', smartSort(data.ha).map(haItem), true);
    const items = g.hits.map(haItem);
    g.names.forEach((k) => {
      if (g.by[k].length === 1) { items.push(haItem(g.by[k][0])); return; }
      items.push(haGroupItem(k, g.by[k]));
    });
    return makeRow('ha', 'Zuhause', items, true);
  }

  // Die Geräte einer Gruppe als senkrechte Liste unter dem Gruppenknopf (passt sie
  // darunter nicht mehr hin, darüber). Solange sie offen ist, wählen ▲▼ darin, OK schaltet,
  // CH +/− stellt ein; ◀▶ oder Zurück schließen sie.
  let haMenu = null;
  function openHaMenu(k) {
    closeHaMenu();
    haOpen = k;
    const box = document.createElement('div');
    box.className = 'hamenu';
    document.body.appendChild(box);
    haMenu = { el: box, k: k, i: 0, items: [] };
    rebuildRow('ha', haRow, 'ha:grp:' + k);
    renderHaMenu();
  }
  function renderHaMenu() {
    const g = haGrouping();
    if (!haMenu || !haOpen || !g.by[haMenu.k]) return closeHaMenu(true);
    // Auswahl am Gerät festmachen, nicht an der Stelle: Davor kann eines wegfallen.
    const was = haMenu.items[haMenu.i], at = haMenu.el.scrollTop;
    haMenu.items = g.by[haMenu.k].map(haItem);
    const same = was ? haMenu.items.findIndex((it) => it.key === was.key) : -1;
    if (same !== -1) haMenu.i = same;
    haMenu.el.innerHTML = '';
    haMenu.items.forEach((it, j) => {
      it.el.addEventListener('click', () => { haMenuFocus(j); it.open(); });
      haMenu.el.appendChild(it.el);
    });
    haMenu.el.scrollTop = at;
    placeHaMenu();
    // Reihe und Knopf gleiten evtl. noch an ihren Platz: danach noch einmal ausrichten.
    clearTimeout(haMenu.t);
    haMenu.t = setTimeout(placeHaMenu, 350);
    haMenuFocus(Math.min(haMenu.i, haMenu.items.length - 1));
  }
  function placeHaMenu() {
    const row = haMenu && rows.find((r) => r.id === 'ha');
    const grp = row && row.items.find((it) => it.key === 'ha:grp:' + haMenu.k);
    if (!grp) return;
    const anchor = grp.el;
    const r = anchor.getBoundingClientRect(), gap = window.innerHeight * 0.012;
    let top = r.bottom + gap;
    const h = haMenu.el.offsetHeight, w = haMenu.el.offsetWidth, edge = window.innerHeight * 0.03;
    if (top + h > window.innerHeight - edge) top = Math.max(edge, r.top - h - gap);
    haMenu.el.style.left = Math.round(Math.max(edge, Math.min(r.left, window.innerWidth - w - edge))) + 'px';
    haMenu.el.style.top = Math.round(top) + 'px';
  }
  function haMenuFocus(i) {
    haMenu.items.forEach((it, j) => it.el.classList.toggle('focus', j === i));
    haMenu.i = i;
    // Lange Liste: das gewählte Gerät samt Rand in den sichtbaren Teil holen.
    const box = haMenu.el, el = haMenu.items[i].el, pad = haMenu.items[0].el.offsetTop;
    if (el.offsetTop - pad < box.scrollTop) box.scrollTop = el.offsetTop - pad;
    else if (el.offsetTop + el.offsetHeight + pad > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight + pad - box.clientHeight;
    showHero(haMenu.items[i]);
  }
  function haMenuStep(step) {
    const i = Math.max(0, Math.min(haMenu.items.length - 1, haMenu.i + step));
    if (i !== haMenu.i) haMenuFocus(i);
  }
  function closeHaMenu(silent) {
    if (!haMenu) return;
    const k = haMenu.k;
    clearTimeout(haMenu.t);
    if (haMenu.el.parentNode) haMenu.el.parentNode.removeChild(haMenu.el);
    haMenu = null;
    haOpen = null;
    if (!silent || rows.some((r) => r.id === 'ha')) rebuildRow('ha', haRow, 'ha:grp:' + k);
    showHero(current());
  }
  function haMenuKey(e) {
    const it = haMenu.items[haMenu.i];
    switch (e.keyCode) {
      case 38: haMenuStep(-1); break;
      case 40: haMenuStep(1); break;
      case 13: if (!e.repeat && it) it.open(); break;
      case 33: case 34: if (it && it.step) it.step(e.keyCode === 33 ? 1 : -1); break;
      case 37: case 39: case 461: case 27: case 8: closeHaMenu(); break;
      default: return;
    }
    e.preventDefault();
  }
  function haGroupItem(k, list) {
    const open = haOpen === k, on = list.filter((e) => e.active).length;
    const ic = HA_ICON[list[0].domain] || 'home';
    const el = pill('grp' + (open ? ' open' : '') + (on ? ' on' : ''), icon(ic), k, list.length + (open ? ' ▾' : ' ▸'));
    return {
      key: 'ha:grp:' + k,
      el: el,
      hero: {
        eyebrow: 'Zuhause · Gruppe',
        pix: ic,
        title: k,
        sub: list.length + ' Geräte' + (on ? ' · ' + on + ' an' : ''),
        hint: 'OK: Geräte zeigen'
      },
      open: () => openHaMenu(k)
    };
  }

  // Eigene Reihenfolge (am Fernseher per langem OK verschoben); neue Apps hinten.
  function sortApps(list) {
    const rank = {};
    appOrder.forEach((id, i) => { rank[id] = i; });
    const pos = (a, i) => (Object.prototype.hasOwnProperty.call(rank, a.id) ? rank[a.id] : 1e6 + i);
    return list.map((a, i) => [a, pos(a, i)]).sort((x, y) => x[1] - y[1]).map((x) => x[0]);
  }

  const rowOf = (item) => rows.find((r) => r.items.indexOf(item) !== -1) || null;

  // ================================================================ Apps verschieben
  // OK lang auf einer App hebt sie an; ◀ ▶ verschiebt sie, OK/Zurück/▲/▼ setzt sie ab.

  let appOrder = [];   // App-IDs in eigener Reihenfolge
  let moving = null;   // angehobener Eintrag

  function startMove(item) {
    moving = item;
    item.el.classList.add('moving');
    heroKey = '';
    showHero(item);
  }

  function moveApp(step) {
    const row = rows[rowIdx];
    const i = row.items.indexOf(moving), j = i + step;
    if (i === -1 || j < 0 || j >= row.items.length || !row.items[j].app) return;
    row.items.splice(i, 1);
    row.items.splice(j, 0, moving);
    const next = row.items[j + 1];
    row.track.insertBefore(moving.el, next ? next.el : null);
    focusedEl = null;
    focus(rowIdx, j);
  }

  function endMove() {
    if (!moving) return;
    moving.el.classList.remove('moving');
    const item = moving;
    moving = null;
    const ids = [];
    rows.forEach((r) => r.items.forEach((it) => { if (it.app) ids.push(it.app.id); }));
    appOrder = ids;
    if (GH.storage) GH.storage.set('appOrder', ids, () => {});
    builtSig = curSig();
    showHero(item);
    toast('Reihenfolge gespeichert');
  }

  function build() {
    if (moving) { moving = null; }
    const old = rows[rowIdx];
    const oldRowId = old ? old.id : null;
    const oldKey = old && old.items[old.col] ? old.items[old.col].key : null;
    const oldCol = old ? old.col : 0;

    const main = [], more = [];
    data.apps.forEach((a) => (a.folder ? more : main).push(a));
    const appList = sortApps(settings.moreApps === 'end' ? main.concat(more) : main);

    const apps = makeRow('apps', 'Apps', appList.map(appItem).concat([lgHomeItem()]), false);
    const ha = haOn() ? haRow() : null;
    const rest = [
      settings.moreApps === 'row' ? makeRow('more', 'Weitere Apps', sortApps(more).map(appItem), false) : null,
      settings.showInputs ? makeRow('inputs', 'Eingänge', data.inputs.map(inputItem), true) : null,
      settings.channels !== 'off' ? channelRow() : null
    ];

    let order;
    if (settings.haRow === 'first') order = [ha, apps].concat(rest);
    else if (settings.haRow === 'last') order = [apps].concat(rest, [ha]);
    else order = [apps, ha].concat(rest);

    rows = order.filter(Boolean);
    focusedEl = activeRowEl = null;
    builtSig = curSig();
    const box = $('rows');
    box.innerHTML = '';
    rows.forEach((r) => box.appendChild(r.el));
    $('empty').classList.toggle('hidden', rows.length > 0);

    // Fokus wiederfinden; beim ersten Mal auf die zuletzt geöffnete App.
    let r = Math.max(0, rows.findIndex((x) => x.id === 'apps'));
    let c = 0;
    const wantRow = oldRowId || 'apps';
    const wantKey = oldKey || (recent ? 'app:' + recent.id : null);
    rows.forEach((row, ri) => {
      if (row.id === wantRow) {
        r = ri;
        const found = row.items.findIndex((it) => it.key === wantKey);
        c = found !== -1 ? found : (oldRowId === row.id ? Math.min(oldCol, row.items.length - 1) : 0);
      }
    });
    focus(r, c, true);
    if (haMenu) renderHaMenu();
  }

  // Nur die Zuhause-Reihe neu aufbauen (Zustände ändern sich oft).
  const haSig = () => data.haStatus + daypart() + JSON.stringify(data.ha);

  function refreshHa() {
    if (!haOn() || !GH.ha || covered) return;
    const before = haSig();
    loadHa(() => {
      const idx = rows.findIndex((r) => r.id === 'ha');
      if (idx === -1) return build();
      if (haSig() === before) return; // nichts geändert – DOM in Ruhe lassen
      const row = rows[idx];
      const fresh = haRow();
      row.el.parentNode.replaceChild(fresh.el, row.el);
      rows[idx] = fresh;
      const same = fresh.items.findIndex((it) => it.key === row.items[row.col].key);
      fresh.col = same !== -1 ? same : Math.min(row.col, fresh.items.length - 1);
      fresh.track.style.transform = row.track.style.transform;
      fresh.tx = row.tx;
      if (focusedEl === row.items[row.col].el) focusedEl = null;
      if (activeRowEl === row.el) activeRowEl = null;
      focus(rowIdx, rows[rowIdx].col, true); // gleicher Schlüssel → Bühne aktualisiert ohne Animation
      if (haMenu) renderHaMenu();
    });
  }

  // ================================================================ Fokus & Bewegung

  let focusedEl = null, activeRowEl = null;
  // Erst messen, dann schreiben: Zu Beginn eines Tastendrucks ist das Layout
  // noch gültig, die Messungen kosten dann nichts. Würden sie nach den
  // Klassenwechseln gelesen, müsste der Browser sofort neu rechnen.
  function focus(r, c, scroll) {
    if (!rows.length) return;
    r = Math.max(0, Math.min(rows.length - 1, r));
    const row = rows[r];
    c = Math.max(0, Math.min(row.items.length - 1, c));
    const el = row.items[c].el;
    if (scroll === false && el === focusedEl) return; // Maus über demselben Eintrag
    rowIdx = r;
    row.col = c;
    let tx = null, ty = null;
    if (scroll !== false) { tx = trackOffset(row); ty = rowsOffset(row); }
    if (focusedEl && focusedEl !== el) focusedEl.classList.remove('focus');
    if (activeRowEl && activeRowEl !== row.el) activeRowEl.classList.remove('active');
    el.classList.add('focus');
    row.el.classList.add('active');
    focusedEl = el;
    activeRowEl = row.el;
    if (tx !== null && tx !== row.tx) { row.tx = tx; row.track.style.transform = 'translateX(' + -tx + 'px)'; }
    if (ty !== null && ty !== rowsTy) { rowsTy = ty; $('rows').style.transform = 'translateY(' + -ty + 'px)'; }
    wavesFocus(el);
    if (!haMenu) showHero(row.items[c]); // sonst zeigt die Bühne das Gerät der offenen Liste
  }

  // Das Element im Fokus steht an zweiter Stelle, das vorige bleibt sichtbar.
  // Reihe nur verschieben, wenn das gewählte Element sonst (fast) aus dem Bild liefe.
  // So bleibt beim Wechsel zwischen den Reihen alles stehen, wo es ist.
  function trackOffset(row) {
    const first = row.items[0].el, el = row.items[row.col].el;
    const side = first.offsetLeft - row.strip.offsetLeft;       // Innenabstand links
    const view = row.strip.clientWidth - 2 * side;               // sichtbare Breite
    const start = el.offsetLeft - first.offsetLeft, end = start + el.offsetWidth;
    const margin = Math.min(view * 0.12, el.offsetWidth * 0.8);  // Nachbar soll hereinschauen
    let tx = row.tx || 0;
    if (start - margin < tx) tx = start - margin;
    else if (end + margin > tx + view) tx = end + margin - view;
    const max = row.track.offsetWidth - row.strip.clientWidth;
    return Math.round(Math.max(0, Math.min(tx, Math.max(0, max))));
  }

  let rowsTy = null;
  function rowsOffset(row) {
    const max = Math.max(0, $('rows').offsetHeight - $('viewport').clientHeight);
    return Math.min(row.el.offsetTop, max);
  }

  function moveCol(step) {
    goalX = null;
    const row = rows[rowIdx];
    if (row) focus(rowIdx, row.col + step);
  }

  // Reihenwechsel: in der Zielreihe das Element nehmen, das auf dem Bildschirm
  // am nächsten unter bzw. über dem bisherigen liegt. Die angepeilte Spalte (goalX)
  // bleibt beim Hoch/Runter erhalten – wie in einem Texteditor –, damit man nach
  // einer kurzen Reihe wieder genau dort ankommt, wo man losgegangen ist.
  let goalX = null;
  function moveRow(step) {
    const target = rowIdx + step;
    if (target < 0 || target >= rows.length) return;
    const from = current();
    if (!from) return focus(target, rows[target].col);
    if (goalX === null) {
      const fr = from.el.getBoundingClientRect();
      goalX = fr.left + fr.width / 2;
    }
    const x = goalX;
    let best = 0, dist = Infinity;
    rows[target].items.forEach((it, i) => {
      const r = it.el.getBoundingClientRect();
      const d = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      if (d < dist) { dist = d; best = i; }
    });
    focus(target, best);
  }

  // Zeiger der Magic Remote: aktiv erst nach echter Bewegung, inaktiv nach jeder Taste.
  let pointerActive = false, lastX = -1, lastY = -1;
  document.addEventListener('mousemove', (e) => {
    if (e.screenX === lastX && e.screenY === lastY) return;
    const first = lastX === -1;
    lastX = e.screenX; lastY = e.screenY;
    if (!first) { pointerActive = true; activity(); }
  }, true);

  const appsIndex = () => Math.max(0, rows.findIndex((x) => x.id === 'apps'));

  function back() {
    goalX = null;
    const row = rows[rowIdx];
    if (row && row.col > 0) focus(rowIdx, 0);
    else if (rowIdx !== appsIndex()) focus(appsIndex(), rows[appsIndex()].col);
  }

  function current() {
    const row = rows[rowIdx];
    return row ? row.items[row.col] : null;
  }

  // ================================================================ Einbrennschutz
  // Nach einigen Minuten ohne Bedienung wird alles ausgeblendet bis auf Hintergrund und
  // eine gedimmte Uhr, die jede Minute ihren Platz wechselt. Die erste Taste weckt nur.

  let idleTimer = null, saverTimer = null, idle = false;

  function armIdle() {
    clearTimeout(idleTimer);
    const min = parseInt(settings.saver, 10);
    if (!min || covered) return;
    idleTimer = setTimeout(goIdle, min * 60000);
  }

  function placeSaver() {
    const el = $('saver');
    el.style.left = (6 + Math.random() * 52) + 'vw';
    el.style.top = (8 + Math.random() * 60) + 'vh';
    // Kinder einblenden: so bleibt die gedimmte Deckkraft des Containers erhalten.
    for (let i = 0; i < el.children.length; i++) {
      if (el.children[i].animate) el.children[i].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1500 });
    }
  }

  function goIdle() {
    idle = true;
    closeHaMenu();
    numCancel();
    placeSaver();
    document.body.classList.add('idle');
    clearInterval(saverTimer);
    saverTimer = setInterval(placeSaver, 60000);
  }

  // ================================================================ Schneemodus
  // Flocken als CSS-Animationen (nur transform): die bewegt der Grafikchip,
  // der Prozessor bleibt für die Bedienung frei. Unten wächst eine Schneedecke.

  let snowOn = false, snowBuilt = false, snowWeather = '', pileTimer = null, pileLevel = 0;
  let snowForce = null, snowSetting = null; // Taste 0: 'on'/'off' statt der Einstellung
  let screenOff = false;
  const FLAKE_SVG = 'url("data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -16 32 32" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round">' +
    [0, 60, 120, 180, 240, 300].map((a) => '<g transform="rotate(' + a + ')"><path d="M0 0V-13M0-8l-4-3M0-8l4-3"/></g>').join('') + '</svg>') + '")';

  function buildSnow() {
    snowBuilt = true;
    const box = $('snow');
    let html = '';
    for (let i = 0; i < 48; i++) {
      const big = i % 8 === 0, z = Math.random();
      const size = big ? 2.2 + Math.random() * 1.4 : 0.4 + z * 0.9;     // vh
      const fall = big ? 16 + Math.random() * 8 : 9 + (1 - z) * 12;     // Sekunden
      // Ein Element, eine Animation: Fallen und Pendeln stecken im selben Keyframe-Pfad.
      html += '<i class="' + (big ? 'star' : 'dot') + (i % 2 ? ' alt' : '') + '" style="left:' + (Math.random() * 100).toFixed(1) +
        'vw;width:' + size.toFixed(2) + 'vh;height:' + size.toFixed(2) + 'vh;opacity:' + (big ? 0.95 : 0.45 + z * 0.5).toFixed(2) +
        ';animation-duration:' + fall.toFixed(1) + 's;animation-delay:-' + (Math.random() * fall).toFixed(1) + 's"></i>';
    }
    // Schneedecke: eine zufällige Hügellinie, die mit scaleY wächst
    let d = 'M0 40', x = 0;
    while (x < 400) { const nx = x + 20 + Math.random() * 30; d += ' Q' + (x + nx) / 2 + ' ' + (4 + Math.random() * 14).toFixed(0) + ' ' + nx.toFixed(0) + ' ' + (10 + Math.random() * 10).toFixed(0); x = nx; }
    d += ' V40Z';
    html += '<div id="pile" style="background-image:url(&quot;data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 40" preserveAspectRatio="none"><path fill="#eef4ff" d="' + d + '"/></svg>') + '&quot;)"></div>';
    html += '<canvas id="snowman" width="' + (SNOWMAN[0].length * 10) + '" height="' + (SNOWMAN.length * 10) + '"></canvas>';
    html += '<canvas id="reindeer" width="' + (REINDEER[0].length * 10) + '" height="' + (REINDEER.length * 10) + '"></canvas>';
    box.innerHTML = html;
    const stars = box.querySelectorAll('.star');
    for (let i = 0; i < stars.length; i++) stars[i].style.backgroundImage = FLAKE_SVG;
  }

  // Die Decke wächst in etwa 4 Minuten auf volle Höhe und taut ohne Schnee wieder.
  function pileStep() {
    pileLevel = Math.min(1, pileLevel + 0.1);
    $('pile').style.transform = 'scaleY(' + pileLevel.toFixed(2) + ')';
    if (pileLevel >= 1 && !snowmanUp) buildSnowman();
  }

  // ---- Pixel-Schneemann: steht auf der vollen Schneedecke, baut sich von unten auf.
  // W Schnee, S Schatten, K Kohle, H Hut, R Schal, O Karotte, B Ast
  const SNOWMAN = [
    '.....HHHHHH.....',
    '.....HHHHHH.....',
    '.....HHHHHH.....',
    '.....RRRRRR.....',
    '...HHHHHHHHHH...',
    '.....WWWWWS.....',
    '....WWKWWKWS....',
    '....WWWWWOOOO...',
    '....WKWWWWKWS...',
    '.....WKKKKWS....',
    '...RRRRRRRRRR...',
    'B..WWWRRWWWWS..B',
    '.B.WWWRRWKWWS.B.',
    '..BWWWRRWWWWSB..',
    '..WWWWWWWKWWWS..',
    '..WWWWWWWWWWWS..',
    '.WWWWWWWWWWWWWS.',
    '.WWWWWWWKWWWWWS.',
    '.WWWWWWWWWWWWWS.',
    '.WWWWWWWWWWWWWS.',
    '..WWWWWWWWWWWS..',
    '...WWWWWWWWSS...'
  ];
  const SNOWMAN_COL = { W: '#f4f8ff', S: '#c3d2ea', K: '#1d2330', H: '#4a5670', R: '#e53935', O: '#ff8f1f', B: '#7a4a2a' };
  // ---- Pixel-Rentier mit rotem Schal: kommt nach dem Schneemann, schaut zu ihm hin.
  // A Geweih, F Fell, L helles Fell, D Hufe, K Auge und Nase, R Schal, r Schalfalte
  const REINDEER = [
    '............A.A..A.A..',
    '............AAA..AAA..',
    '.............A....A...',
    '..............A..A....',
    '..............FFFF....',
    '.............FFKFFF...',
    '.............FFFFFFFFK',
    '..............FFFFLLL.',
    '..............FFFF....',
    '.............RRRRRR...',
    '............RRRRRRRr..',
    '.F..FFFFFFFFFRrFFFF...',
    '.FFFFFFFFFFFFRrFFFF...',
    '..FFFFFFFFFFFRrFFFF...',
    '..FFFFFFFFFFFFFFFFF...',
    '..FLLLLLLLLLLLLLLFF...',
    '...FF.FF.......FF.FF..',
    '...FF.FF.......FF.FF..',
    '...FF.FF.......FF.FF..',
    '...DD.DD.......DD.DD..'
  ];
  const REINDEER_COL = { A: '#7a5232', F: '#a5713f', L: '#e2c09a', D: '#4a3020', K: '#1d2330', R: '#e53935', r: '#b71c1c' };
  let snowmanUp = false, snowmanFrame = { id: 0 }, reindeerFrame = { id: 0 }, reindeerTimer = null;

  function buildSnowman() {
    snowmanUp = true;
    snowmanFrame = buildSprite($('snowman'), SNOWMAN, SNOWMAN_COL, snowmanFrame);
    clearTimeout(reindeerTimer);
    reindeerTimer = setTimeout(() => { if (snowmanUp) reindeerFrame = buildSprite($('reindeer'), REINDEER, REINDEER_COL, reindeerFrame); }, 2800);
  }

  // Baut eine Pixel-Figur Reihe für Reihe von unten auf; frame hält die laufende Animation.
  function buildSprite(cv, map, col, frame) {
    const g = cv.getContext('2d');
    const rows = map.length, t0 = performance.now(), dur = 2600;
    let done = 0;
    g.clearRect(0, 0, cv.width, cv.height);
    cv.classList.add('up');
    cancelAnimationFrame(frame.id);
    const step = (now) => {
      const upto = Math.min(rows, Math.ceil(rows * (now - t0) / dur));
      for (; done < upto; done++) {
        const y = rows - 1 - done, line = map[y];
        for (let x = 0; x < line.length; x++) {
          const c = col[line[x]];
          if (!c) continue;
          g.fillStyle = c;
          g.fillRect(x * 10, y * 10, 9.2, 9.2);
          g.fillStyle = 'rgba(255,255,255,0.18)'; // LED-Glanz wie beim Pixel-Logo
          g.fillRect(x * 10, y * 10, 9.2, 2);
        }
      }
      if (done < rows) frame.id = requestAnimationFrame(step);
    };
    frame.id = requestAnimationFrame(step);
    return frame;
  }

  function meltSnowman() {
    snowmanUp = false;
    cancelAnimationFrame(snowmanFrame.id);
    cancelAnimationFrame(reindeerFrame.id);
    clearTimeout(reindeerTimer);
    ['snowman', 'reindeer'].forEach((n) => { if ($(n)) $(n).classList.remove('up'); });
  }

  // Taste 0: Schnee an oder aus, gemerkt bis zur nächsten Änderung im Dashboard.
  function setSnowForce(v) {
    snowForce = v;
    if (GH.storage) GH.storage.set('snowForce', v, () => {});
  }

  function toggleSnow() {
    setSnowForce(snowOn ? 'off' : 'on');
    snowCheck();
    toast(snowOn ? 'Schnee an – bald steht unten ein Schneemann' : 'Schnee aus');
  }

  function wantSnow() {
    if (covered || screenOff || document.hidden) return false;
    if (snowForce) return snowForce === 'on';
    const m = settings.snow;
    if (m === 'on') return true;
    if (m === 'december') return new Date().getMonth() === 11;
    if (m === 'weather') return snowWeather === 'snowy' || snowWeather === 'snowy-rainy';
    return false;
  }

  function snowCheck() {
    wavesCheck();
    const want = wantSnow();
    if (want === snowOn) return;
    snowOn = want;
    if (want && !snowBuilt) buildSnow();
    document.body.classList.toggle('snow', want);
    clearInterval(pileTimer);
    if (want) {
      pileStep();
      pileTimer = setInterval(pileStep, 12000);
    } else if (snowBuilt) {
      pileLevel = 0;
      $('pile').style.transform = 'scaleY(0)';
      meltSnowman();
    }
  }

  // Bedienung: true, wenn sie nur geweckt hat (Taste dann nicht weiter auswerten).
  function activity() {
    const woke = idle;
    if (idle) {
      idle = false;
      document.body.classList.remove('idle');
      clearInterval(saverTimer);
    }
    armIdle();
    return woke;
  }

  // ================================================================ Zifferntasten
  // Ziffern tippen springt direkt zum Sender: nach 1,5 s Pause oder mit OK.

  let numBuf = '', numTimer = null;

  function numKey(d) {
    numBuf = (numBuf + d).slice(-4);
    const pad = $('numpad');
    pad.textContent = numBuf;
    pad.classList.remove('hidden');
    clearTimeout(numTimer);
    numTimer = setTimeout(numGo, 1500);
  }

  function numCancel() {
    clearTimeout(numTimer);
    numBuf = '';
    $('numpad').classList.add('hidden');
  }

  function numGo() {
    const want = numBuf;
    numCancel();
    if (!want) return;
    findChannel(want, (kind, c) => {
      if (!c) return toast('Sender ' + want + ' gibt es nicht');
      toast(c.number + ' · ' + c.title);
      GH.open(kind, c.id, done);
    });
  }

  function findChannel(num, cb) {
    const n = parseInt(num, 10);
    const match = (list) => list.find((c) => String(c.number) === num) || list.find((c) => parseInt(c.number, 10) === n) || null;
    if (settings.channels === 'iptv' && GH.iptv) {
      return GH.iptv.channels((err, list) => cb('iptv', !err && list ? match(list) : null));
    }
    const cached = data.channelKind === 'channel' ? match(data.channels) : null;
    if (cached) return cb('channel', cached);
    if (!GH.channels) return cb(null, null);
    GH.channels((err, list) => cb('channel', !err && list ? match(list) : null));
  }

  // Langes OK: Hält man OK länger als HOLD_MS, gilt das als „halten“ (Favorit), sonst
  // öffnet das Loslassen. Ohne keyup (selten) greift die 400-ms-Sperre nur kurz.
  const HOLD_MS = 700;
  let okTimer = null, okItem = null, okHeld = false, okLast = 0;
  document.addEventListener('keyup', (e) => {
    if (e.keyCode !== 13) return;
    if (okTimer) {
      clearTimeout(okTimer);
      okTimer = null;
      if (okItem) okItem.open();
    }
    okItem = null;
    okHeld = false;
  });

  document.addEventListener('keydown', (e) => {
    pointerActive = false;
    if (activity()) { e.preventDefault(); return; }
    const digit = e.keyCode >= 48 && e.keyCode <= 57 ? e.keyCode - 48 : e.keyCode >= 96 && e.keyCode <= 105 ? e.keyCode - 96 : -1;
    if (digit === 0 && !numBuf && !moving) { toggleSnow(); e.preventDefault(); return; } // 0 allein: Schnee
    if (digit !== -1 && !moving) { numKey(digit); e.preventDefault(); return; }
    if (numBuf) {
      if (e.keyCode === 13) numGo();
      else if (e.keyCode === 461 || e.keyCode === 27 || e.keyCode === 8) numCancel();
      else return;
      e.preventDefault();
      return;
    }
    if (haMenu) { haMenuKey(e); return; }
    if (moving) {
      // Halten des OK, das das Verschieben gestartet hat, beendet es nicht gleich wieder.
      if (e.keyCode === 13 && (e.repeat || (okHeld && Date.now() - okLast < 400))) { okLast = Date.now(); e.preventDefault(); return; }
      if (e.keyCode === 37 || e.keyCode === 39) moveApp(e.keyCode === 39 ? 1 : -1);
      else if ([13, 461, 27, 8, 38, 40].indexOf(e.keyCode) !== -1) { if (!e.repeat) endMove(); }
      else return;
      e.preventDefault();
      return;
    }
    if (e.keyCode !== 13 && okTimer) { clearTimeout(okTimer); okTimer = null; okItem = null; }
    const it = current();
    switch (e.keyCode) {
      case 37: pixFrom = -1; moveCol(-1); break;
      case 39: pixFrom = 1; moveCol(1); break;
      case 38: pixFrom = 0; moveRow(-1); break;
      case 40: pixFrom = 0; moveRow(1); break;
      case 13:                                             // OK; bei Sendern zählt erst das Loslassen
        if (!it) break;
        if (!it.hold) { it.open(); break; }
        if (e.repeat || okTimer || (okHeld && Date.now() - okLast < 400)) { okLast = Date.now(); break; }
        okHeld = false;
        okLast = Date.now();
        okItem = it;
        okTimer = setTimeout(() => { okTimer = null; okHeld = true; okItem.hold(); }, HOLD_MS);
        break;
      case 33: case 34:                                    // CH+ / CH− (PC: Bild↑/Bild↓)
        if (it && it.step) it.step(e.keyCode === 33 ? 1 : -1);
        else return;
        break;
      case 461: case 27: case 8: back(); break;           // Zurück (TV), Esc/Backspace (PC)
      case 403: GH.lgHome(done); break;                    // Rot
      case 404: if (GH.ha && GH.ha.openBar) GH.ha.openBar(done); break; // Grün
      case 405: if (GH.iptv && GH.iptv.guide) GH.iptv.guide(done); break; // Gelb
      case 406: toast('Wird neu geladen…'); loadSettings(() => loadAll(true)); break; // Blau
      default: return;
    }
    e.preventDefault();
  });

  // ================================================================ Lebenszyklus

  let covered = false;
  let clockTimer = null;
  let beats = 0;

  function startClock() {
    clearInterval(clockTimer);
    clock();
    clockTimer = setInterval(clock, 10000);
  }

  if (!GH) {
    $('empty').textContent = 'window.Glasshouse fehlt – bitte über Glasshouse öffnen.';
    $('empty').classList.remove('hidden');
    startClock();
    return;
  }

  GH.onHome(() => {
    endLaunch(); // Am Fernseher oft das einzige Zeichen, dass die App vorne war
    closeHaMenu();
    goalX = null;
    if (chAll) { chAll = false; rebuildChannels(null); }
    rows.forEach((r) => { r.col = 0; r.tx = 0; r.track.style.transform = 'translateX(0px)'; });
    focus(appsIndex(), 0);
  });

  GH.onChanged(loadAll);

  GH.onCovered((isCovered) => {
    covered = isCovered;
    clearInterval(clockTimer);
    if (covered) { clearTimeout(idleTimer); numCancel(); if (moving) endMove(); closeHaMenu(); }
    endLaunch();
    snowCheck();
    activity(); // Einbrennschutz beenden bzw. neu starten
    if (!covered) { startClock(); loadAll(); }
  });

  if (GH.onWheel) {
    GH.onWheel((step, direction) => {
      if (activity()) return;
      if (haMenu) return haMenuStep(step); // direction ist nur die Vorliebe für die Reihen
      if (moving) return direction === 'vertical' ? endMove() : moveApp(step > 0 ? 1 : -1);
      if (direction === 'vertical') moveRow(step);
      else moveCol(step);
    });
  }

  if (GH.onBeat) {
    // Alle 5 Sekunden: Wetter und Info-Karten; Home Assistant alle 15 Sekunden.
    GH.onBeat((view) => {
      if (view && !!view.screenOff !== screenOff) { screenOff = !!view.screenOff; snowCheck(); }
      if (view && view.covered) endLaunch();
      if (!view || view.covered || view.screenOff) return;
      lastBeat = view;
      showWeather(view.weather);
      showInfo(view.info);
      showFeed(view);
      showBattery(view.remoteBattery);
      beats++;
      if (beats % 3 === 0) refreshHa();
    });
  }
  if (GH.weather) GH.weather((err, w) => { if (!err) showWeather(w); });

  if (GH.storage && GH.storage.onChange) GH.storage.onChange(() => loadSettings(loadAll));

  window.addEventListener('resize', () => focus(rowIdx, rows[rowIdx] ? rows[rowIdx].col : 0));

  setGlow(null);
  startClock();
  $('empty').classList.remove('hidden');
  loadSettings(loadAll);
})();
