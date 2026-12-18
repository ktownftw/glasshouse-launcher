/*
 * Unser Launcher – Logik.
 *
 * Läuft im Browser des Fernsehers ab webOS 5 (Chromium 68). Erlaubt sind daher
 * let/const, Pfeilfunktionen und Template-Literale, aber kein ?. / ??,
 * kein Array.flat und kein Object.fromEntries.
 *
 * Aufbau: mehrere Reihen (Apps, Zuhause, Weitere Apps, Eingänge, Sender),
 * jede eine Spur aus Zellen. Die Fernbedienung bewegt den Fokus; Spur und
 * Reihen werden per transform verschoben, damit nichts neu umbricht.
 */
(function () {
  'use strict';

  const GH = window.Glasshouse;
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------- Einstellungen

  const DEFAULTS = {
    clock24: true,
    showWeather: true,
    channels: 'iptv',
    showInputs: true,
    showHa: true,
    haRow: 'afterApps',
    moreApps: 'row',
    tileSize: 'm'
  };
  let settings = Object.assign({}, DEFAULTS);

  function loadSettings(cb) {
    if (!GH || !GH.storage) return cb();
    GH.storage.all((err, all) => {
      if (!err && all) {
        Object.keys(DEFAULTS).forEach((k) => {
          if (all[k] !== undefined && all[k] !== null) settings[k] = all[k];
        });
      }
      applySettings();
      cb();
    });
  }

  function applySettings() {
    document.body.className = 'size-' + (settings.tileSize === 's' || settings.tileSize === 'l' ? settings.tileSize : 'm');
    if (!settings.showWeather) $('weather').classList.add('hidden');
    clock();
  }

  // Akzentfarbe: Glasshouse setzt ein <meta name="glasshouse-accent">.
  (function accent() {
    const meta = document.querySelector('meta[name="glasshouse-accent"]');
    const value = meta && /^#[0-9a-fA-F]{6}$/.test(meta.content) ? meta.content : '#4fc3ff';
    document.documentElement.style.setProperty('--accent', value);
  })();

  // ---------------------------------------------------------------- Icons
  // Ein Satz Linien-Icons auf einem 24er-Raster, alle mit gleicher Strichstärke
  // und runden Enden (siehe .ico in style.css).

  const ICONS = {
    apps: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/>' +
          '<rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    tv: '<rect x="2.5" y="5" width="19" height="12.5" rx="3"/><path d="M8.5 21h7M12 17.5V21"/>',
    hdmi: '<path d="M3.5 9.5A1.5 1.5 0 0 1 5 8h14a1.5 1.5 0 0 1 1.5 1.5V12L18 15.5H6L3.5 12z"/><path d="M7.5 11.2h9"/>',
    tuner: '<rect x="3" y="9" width="18" height="11.5" rx="3"/><path d="M8 3.5l4 5 4-5"/><path d="M7 15h5"/><circle cx="16.5" cy="15" r="1.2"/>',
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
    cast: '<path d="M3 16.5a4.5 4.5 0 0 1 4.5 4.5M3 12.5a8.5 8.5 0 0 1 8.5 8.5"/><path d="M3 8.5V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M3 20.5h.01"/>',
    door: '<path d="M6 21V5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 5v16"/><path d="M4 21h16"/><circle cx="14.5" cy="12.5" r=".9"/>'
  };

  function icon(name) {
    return '<svg class="ico" viewBox="0 0 24 24">' + (ICONS[name] || ICONS.apps) + '</svg>';
  }

  const HA_ICON = {
    light: 'light', switch: 'plug', input_boolean: 'power', fan: 'fan',
    climate: 'climate', water_heater: 'climate', cover: 'cover',
    media_player: 'media', sensor: 'sensor', binary_sensor: 'door',
    scene: 'scene', script: 'script', button: 'button', input_button: 'button',
    lock: 'lock', camera: 'camera'
  };

  // Wetter, im selben Linienstil; nur Sonne und Blitz farbig.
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

  // ---------------------------------------------------------------- Uhr & Wetter

  const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli',
    'August', 'September', 'Oktober', 'November', 'Dezember'];
  const pad = (n) => ('0' + n).slice(-2);

  function clock() {
    const d = new Date();
    const h = d.getHours();
    $('clock').textContent = settings.clock24
      ? h + ':' + pad(d.getMinutes())
      : ((h % 12) || 12) + ':' + pad(d.getMinutes()) + (h < 12 ? ' AM' : ' PM');
    $('date').textContent = DAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()];
  }

  function showWeather(w) {
    const box = $('weather');
    if (!settings.showWeather || !w || typeof w.temp !== 'number') { box.classList.add('hidden'); return; }
    const entry = WEATHER[w.condition] || [W_CLOUD, ''];
    $('wicon').innerHTML = '<svg class="ico" viewBox="0 0 24 24">' + entry[0] + '</svg>';
    $('wtemp').textContent = Math.round(w.temp) + '°';
    $('wtext').textContent = [entry[1], w.city].filter(Boolean).join(' · ');
    box.classList.remove('hidden');
  }

  // Die Home-Info-Zeilen aus dem Dashboard als kleine Chips.
  function showInfo(lines) {
    const box = $('info');
    box.innerHTML = '';
    (lines || []).slice(0, 4).forEach((l) => {
      const chip = document.createElement('div');
      chip.className = 'chip';
      chip.appendChild(document.createTextNode(l.label || ''));
      const b = document.createElement('b');
      b.textContent = (l.before || '') + (l.value === undefined ? '' : l.value) + (l.unit ? ' ' + l.unit : '');
      chip.appendChild(b);
      box.appendChild(chip);
    });
  }

  // ---------------------------------------------------------------- Meldungen

  let toastTimer = null;
  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 3000);
  }

  function done(err) {
    if (err) toast(err.message || String(err));
  }

  // ---------------------------------------------------------------- Daten

  const data = { apps: [], inputs: [], channels: [], channelKind: 'iptv', ha: [] };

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
        // Keine Favoriten: die ersten Sender der ganzen Liste.
        GH.iptv.channels((err2, all) => {
          data.channels = !err2 && all ? all.slice(0, 40) : [];
          cb();
        });
      });
    } else if (settings.channels === 'tuner' && GH.channels) {
      data.channelKind = 'channel';
      GH.channels((err, list) => {
        data.channels = !err && list ? list.slice(0, 60) : [];
        cb();
      });
    } else {
      cb();
    }
  }

  // haStatus: 'ok' | 'empty' (nicht verbunden oder keine Geräte) | 'error' | 'old' (Glasshouse zu alt)
  function loadHa(cb) {
    data.ha = [];
    if (!settings.showHa) return cb();
    if (!GH.ha) { data.haStatus = 'old'; return cb(); }
    GH.ha.entities((err, list) => {
      data.ha = !err && list ? list : [];
      data.haStatus = err ? 'error' : (data.ha.length ? 'ok' : 'empty');
      data.haError = err ? (err.message || String(err)) : '';
      cb();
    });
  }

  function loadAll() {
    loadCatalogue(() => loadChannels(() => loadHa(build)));
  }

  // ---------------------------------------------------------------- Zellen

  function opener(kind, id) {
    return () => GH.open(kind, id, done);
  }

  // Eine Kachel mit Beschriftung darunter.
  function cell(key, caption, fill, open, extraClass) {
    const el = document.createElement('div');
    el.className = 'cell' + (extraClass ? ' ' + extraClass : '');
    const tile = document.createElement('div');
    tile.className = 'tile';
    fill(tile);
    el.appendChild(tile);
    const cap = document.createElement('div');
    cap.className = 'cap';
    cap.textContent = caption || '';
    el.appendChild(cap);
    return { key: key, el: el, open: open };
  }

  function img(tile, src, fallback) {
    const i = document.createElement('img');
    i.src = src;
    i.onerror = () => { tile.innerHTML = fallback; };
    tile.appendChild(i);
  }

  function badge(tile, text) {
    if (!text) return;
    const b = document.createElement('div');
    b.className = 'badge';
    b.textContent = text;
    tile.appendChild(b);
  }

  function appCell(a) {
    const isPage = String(a.id).indexOf('page:') === 0;
    return cell('app:' + a.id, a.title, (tile) => {
      if (a.icon) img(tile, a.icon, icon(isPage ? 'web' : 'apps'));
      else tile.innerHTML = icon(isPage ? 'web' : 'apps');
    }, opener('app', a.id));
  }

  const INPUT_ICON = { airplay: 'cast', allinputs: 'apps' };

  function inputCell(i) {
    return cell('input:' + i.id, i.title, (tile) => {
      // Port 0 heißt: kein HDMI-Anschluss (AirPlay, „Alle Eingänge“ usw.).
      const hdmi = typeof i.port === 'number' && i.port > 0;
      tile.innerHTML = icon(i.tuner ? 'tuner' : hdmi ? 'hdmi' : (INPUT_ICON[i.id] || 'apps'));
      if (hdmi) badge(tile, 'HDMI ' + i.port);
    }, opener('input', i.id), i.unused ? 'dim' : '');
  }

  function channelCell(c, kind) {
    const num = '<span class="num">' + esc(c.number) + '</span>';
    return cell(kind + ':' + c.id, c.title, (tile) => {
      if (c.logo) img(tile, c.logo, num);
      else tile.innerHTML = num;
      badge(tile, [c.locked ? 'PIN' : '', c.logo ? c.number : '', c.radio ? 'Radio' : ''].filter(Boolean).join(' · '));
    }, opener(kind, c.id), c.playable === false ? 'dim' : '');
  }

  function lgHomeCell() {
    return cell('lghome', 'LG Home', (tile) => { tile.innerHTML = icon('home'); }, () => GH.lgHome(done));
  }

  // Home Assistant: runder Schalter, Name und Zustand darunter.
  const RING_R = 46, RING_C = 2 * Math.PI * RING_R;

  function haCell(e) {
    const el = document.createElement('div');
    el.className = 'ctl' + (e.active ? ' on' : '') + (e.error ? ' err' : '');
    const knob = document.createElement('div');
    knob.className = 'knob';
    if (e.active && e.domain === 'light' && e.rgb && e.rgb.length === 3 && e.colorMode !== 'color_temp') {
      knob.style.setProperty('--knob', 'rgb(' + e.rgb.join(',') + ')');
    }
    let html = '<div class="ico-wrap">' + icon(HA_ICON[e.domain] || 'home') + '</div>';
    // Helligkeit/Position als Ring um den Knopf.
    if (typeof e.pct === 'number' && e.domain !== 'climate') {
      const pct = Math.max(0, Math.min(100, e.pct));
      html += '<svg class="ring" viewBox="0 0 100 100"><circle class="track-c" cx="50" cy="50" r="' + RING_R + '"/>' +
        '<circle class="val" cx="50" cy="50" r="' + RING_R + '" transform="rotate(-90 50 50)" ' +
        'stroke-dasharray="' + (RING_C * pct / 100).toFixed(1) + ' ' + RING_C.toFixed(1) + '"/></svg>';
    }
    knob.innerHTML = html;
    el.appendChild(knob);
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = e.name || e.id;
    el.appendChild(name);
    const state = document.createElement('div');
    state.className = 'state';
    state.textContent = e.error ? 'Nicht erreichbar' : deState(e.valueText || e.state || '');
    el.appendChild(state);
    return {
      key: 'ha:' + e.id,
      el: el,
      entity: e,
      open: () => {
        if (e.readOnly) return toast(e.name + ': nur Anzeige');
        GH.ha.act(e.id, 'toggle', undefined, (err) => {
          done(err);
          setTimeout(refreshHa, 500);
        });
      },
      // CH+/CH−: dimmen, Rollladen fahren, Temperatur stellen.
      step: (dir) => {
        if (e.readOnly || !e.adjustable) return toast(e.name + ' lässt sich nicht stufenweise stellen');
        GH.ha.act(e.id, 'step', dir, (err) => {
          done(err);
          setTimeout(refreshHa, 400);
        });
      }
    };
  }

  // Glasshouse liefert Zustände in der Sprache seines Dashboards; Englisches eindeutschen.
  const DE_STATE = {
    'on': 'An', 'off': 'Aus', 'open': 'Offen', 'opening': 'Öffnet', 'closed': 'Geschlossen', 'closing': 'Schließt',
    'locked': 'Verriegelt', 'unlocked': 'Entriegelt', 'activate': 'Aktivieren', 'run': 'Ausführen',
    'press': 'Drücken', 'unavailable': 'Nicht verfügbar', 'unknown': 'Unbekannt', 'heating': 'Heizt',
    'cooling': 'Kühlt', 'idle': 'Bereit', 'playing': 'Spielt', 'paused': 'Pausiert', 'drying': 'Trocknet',
    'watch live': 'Live ansehen', 'view': 'Ansehen', 'home': 'Zuhause', 'away': 'Abwesend'
  };
  function deState(text) {
    return String(text).split(' · ').map((part) => {
      const t = DE_STATE[part.trim().toLowerCase()];
      return t || part;
    }).join(' · ');
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  }

  // ---------------------------------------------------------------- Reihen

  let rows = [];      // [{ id, el, strip, track, items: [{ key, el, open, step? }], col }]
  let rowIdx = 0;

  function makeRow(id, title, items, sub) {
    if (!items.length) return null;
    const el = document.createElement('section');
    el.className = 'row row-' + id;
    const h = document.createElement('h2');
    h.textContent = title;
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      h.appendChild(s);
    }
    el.appendChild(h);
    const strip = document.createElement('div');
    strip.className = 'strip';
    const track = document.createElement('div');
    track.className = 'track';
    strip.appendChild(track);
    el.appendChild(strip);
    const row = { id: id, el: el, strip: strip, track: track, items: items, col: 0 };
    items.forEach((it, c) => {
      track.appendChild(it.el);
      it.el.addEventListener('mouseover', () => focus(rows.indexOf(row), c, false));
      it.el.addEventListener('click', () => { focus(rows.indexOf(row), c, false); it.open(); });
    });
    return row;
  }

  function haRow() {
    if (data.ha.length) return makeRow('ha', 'Zuhause', data.ha.map(haCell), 'OK schaltet · CH +/− stellt ein');
    return makeRow('ha', 'Zuhause', [haSetupCell()], 'Home Assistant');
  }

  // Statt die Reihe stumm auszublenden: sagen, was fehlt und wo man es einrichtet.
  const HA_SETUP = {
    empty: ['Noch keine Geräte',
      'Im Glasshouse-Dashboard → Tab „Home Assistant“: erst „Connect to Home Assistant“ (Adresse + Token), ' +
      'dann unter „Home Assistant control bar“ Geräte hinzufügen. Sie erscheinen dann hier.'],
    error: ['Home Assistant nicht erreichbar',
      'Glasshouse bekommt keine Antwort. Verbindung im Dashboard → „Home Assistant“ prüfen.'],
    old: ['Glasshouse zu alt',
      'Diese Glasshouse-Version kennt noch keine Home-Assistant-Daten für Launcher. Bitte Glasshouse aktualisieren.']
  };

  function haSetupCell() {
    const info = HA_SETUP[data.haStatus] || HA_SETUP.empty;
    const el = document.createElement('div');
    el.className = 'note';
    el.innerHTML = '<div class="note-ico">' + icon('home') + '</div><div class="note-body">' +
      '<div class="note-title">' + esc(info[0]) + '</div><div class="note-text">' + esc(info[1]) +
      (data.haStatus === 'error' && data.haError ? '<br><small>' + esc(data.haError) + '</small>' : '') +
      '</div></div>';
    return {
      key: 'ha:setup',
      el: el,
      open: () => {
        toast('Wird erneut geprüft…');
        refreshHa();
      }
    };
  }

  function build() {
    // Fokus merken, damit er nach dem Neuaufbau an derselben Kachel bleibt.
    const old = rows[rowIdx];
    const oldRowId = old ? old.id : null;
    const oldKey = old && old.items[old.col] ? old.items[old.col].key : null;

    const main = [], more = [];
    data.apps.forEach((a) => (a.folder ? more : main).push(a));
    const appList = settings.moreApps === 'end' ? main.concat(more) : main;

    const ha = settings.showHa ? haRow() : null;
    const rest = [
      settings.moreApps === 'row' ? makeRow('more', 'Weitere Apps', more.map(appCell)) : null,
      settings.showInputs ? makeRow('inputs', 'Eingänge', data.inputs.map(inputCell)) : null,
      settings.channels !== 'off'
        ? makeRow('channels', 'Sender', data.channels.map((c) => channelCell(c, data.channelKind)),
            data.channelKind === 'iptv' ? 'IPTV' : 'Antenne/Kabel')
        : null
    ];
    const apps = makeRow('apps', 'Apps', appList.map(appCell).concat([lgHomeCell()]));

    let order;
    if (settings.haRow === 'first') order = [ha, apps].concat(rest);
    else if (settings.haRow === 'last') order = [apps].concat(rest, [ha]);
    else order = [apps, ha].concat(rest);

    const built = order.filter(Boolean);
    const box = $('rows');
    box.innerHTML = '';
    built.forEach((r) => box.appendChild(r.el));
    rows = built;
    $('empty').classList.toggle('hidden', rows.length > 0);

    // Alten Fokus wiederfinden, sonst auf die erste App.
    let r = rows.findIndex((x) => x.id === 'apps');
    let c = 0;
    if (r === -1) r = 0;
    rows.forEach((row, ri) => {
      if (row.id === oldRowId) {
        r = ri;
        row.items.forEach((it, ci) => { if (it.key === oldKey) c = ci; });
      }
    });
    focus(r, c, true);
  }

  // Nur die Home-Assistant-Reihe neu aufbauen (Zustände ändern sich oft).
  function refreshHa() {
    if (!settings.showHa || !GH.ha || covered) return;
    loadHa(() => {
      const idx = rows.findIndex((r) => r.id === 'ha');
      if (idx === -1) return build();
      const row = rows[idx];
      const fresh = haRow();
      row.el.parentNode.replaceChild(fresh.el, row.el);
      rows[idx] = fresh;
      fresh.col = Math.min(row.col, fresh.items.length - 1);
      fresh.track.style.transform = row.track.style.transform;
      focus(rowIdx, rows[rowIdx].col, true);
    });
  }

  // ---------------------------------------------------------------- Fokus & Bewegung

  function focus(r, c, scroll) {
    if (!rows.length) return;
    r = Math.max(0, Math.min(rows.length - 1, r));
    const row = rows[r];
    c = Math.max(0, Math.min(row.items.length - 1, c));
    rows.forEach((x, i) => {
      x.el.classList.toggle('active', i === r);
      x.items.forEach((it, j) => it.el.classList.toggle('focus', i === r && j === c));
    });
    rowIdx = r;
    row.col = c;
    $('hint-step').classList.toggle('hidden', row.id !== 'ha' || !data.ha.length);
    if (scroll !== false) {
      scrollTrack(row);
      scrollRows();
    }
  }

  // Die fokussierte Zelle steht an zweiter Stelle, die vorige bleibt sichtbar.
  function scrollTrack(row) {
    const first = row.items[0].el;
    const anchor = row.items[Math.max(0, row.col - 1)].el;
    let tx = anchor.offsetLeft - first.offsetLeft;
    const max = row.track.offsetWidth - row.strip.clientWidth;
    tx = Math.max(0, Math.min(tx, Math.max(0, max)));
    row.track.style.transform = 'translateX(' + -tx + 'px)';
  }

  // Die aktive Reihe rückt nach oben, ohne über das Ende hinauszuschieben.
  function scrollRows() {
    const box = $('rows');
    const view = $('viewport');
    const row = rows[rowIdx];
    const max = Math.max(0, box.offsetHeight - view.clientHeight);
    const ty = Math.min(row.el.offsetTop, max);
    box.style.transform = 'translateY(' + -ty + 'px)';
  }

  function moveCol(step) {
    const row = rows[rowIdx];
    if (row) focus(rowIdx, row.col + step);
  }

  function moveRow(step) {
    const target = rowIdx + step;
    if (target < 0 || target >= rows.length) return;
    focus(target, rows[target].col);
  }

  function back() {
    const row = rows[rowIdx];
    const appsIdx = Math.max(0, rows.findIndex((x) => x.id === 'apps'));
    if (row && row.col > 0) focus(rowIdx, 0);
    else if (rowIdx !== appsIdx) focus(appsIdx, rows[appsIdx].col);
  }

  function current() {
    const row = rows[rowIdx];
    return row ? row.items[row.col] : null;
  }

  document.addEventListener('keydown', (e) => {
    const it = current();
    switch (e.keyCode) {
      case 37: moveCol(-1); break;
      case 39: moveCol(1); break;
      case 38: moveRow(-1); break;
      case 40: moveRow(1); break;
      case 13: if (it) it.open(); break;
      case 33: case 34:                                    // CH+ / CH− (PC: Bild↑/Bild↓)
        if (it && it.step) it.step(e.keyCode === 33 ? 1 : -1);
        else return;
        break;
      case 461: case 27: case 8: back(); break;           // Zurück (TV), Esc/Backspace (PC)
      case 403: GH.lgHome(done); break;                    // Rot
      case 404: if (GH.ha && GH.ha.openBar) GH.ha.openBar(done); break; // Grün
      case 405: if (GH.iptv && GH.iptv.guide) GH.iptv.guide(done); break; // Gelb
      case 406: toast('Wird neu geladen…'); loadSettings(loadAll); break; // Blau
      default: return;
    }
    e.preventDefault();
  });

  // ---------------------------------------------------------------- Lebenszyklus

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
    rows.forEach((r) => { r.col = 0; });
    const appsIdx = Math.max(0, rows.findIndex((x) => x.id === 'apps'));
    focus(appsIdx, 0);
  });

  GH.onChanged(loadAll);

  GH.onCovered((isCovered) => {
    covered = isCovered;
    clearInterval(clockTimer);
    if (!covered) { startClock(); loadAll(); }
  });

  if (GH.onWheel) {
    GH.onWheel((step, direction) => {
      if (direction === 'vertical') moveRow(step);
      else moveCol(step);
    });
  }

  if (GH.onBeat) {
    // Alle 5 Sekunden: Wetter und Info-Zeilen; Home Assistant alle 15 Sekunden.
    GH.onBeat((view) => {
      if (!view || view.covered || view.screenOff) return;
      showWeather(view.weather);
      showInfo(view.info);
      beats++;
      if (beats % 3 === 0) refreshHa();
    });
  }
  if (GH.weather) GH.weather((err, w) => { if (!err) showWeather(w); });

  if (GH.storage && GH.storage.onChange) {
    GH.storage.onChange(() => loadSettings(loadAll));
  }

  window.addEventListener('resize', () => focus(rowIdx, rows[rowIdx] ? rows[rowIdx].col : 0));

  startClock();
  $('empty').classList.remove('hidden');
  loadSettings(loadAll);
})();
