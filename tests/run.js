#!/usr/bin/env node
/*
 * Prüft den Launcher im Desktop-Chromium mit nachgebautem Glasshouse (tests/mock.js).
 *
 *   npm install            (einmalig: Playwright)
 *   npx playwright install chromium
 *   npm test               (alle Prüfungen)
 *   npm test -- --perf     (zusätzlich Messung mit 6x gedrosselter CPU, ≈ TV)
 *
 * Die Uhr der Seite ist für die Tests auf einen festen Zeitpunkt gestellt, damit
 * Nachtmodus, Tageszeit-Sortierung und Einbrennschutz immer gleich ablaufen.
 */
'use strict';
const path = require('path');
const { chromium } = require('playwright');

const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
const MOCK = path.join(__dirname, 'mock.js');
const DAY = '2026-12-18T15:00:00';
const NIGHT = '2026-12-18T23:05:00';

let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? '  ✓ ' : '  ✗ ') + name + (ok ? '' : '  →  ' + JSON.stringify(detail)));
  if (!ok) failed++;
}

async function launch(browser, opts) {
  opts = opts || {};
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.clock.install({ time: new Date(opts.time || DAY) });
  if (opts.store) await p.addInitScript((s) => { window.__initStore = s; }, opts.store);
  if (opts.luna) await p.addInitScript((mode) => {
    window.__luna = [];
    window.PalmServiceBridge = function () {
      this.call = (uri, body) => {
        window.__luna.push(uri + ' ' + body);
        if (mode === 'ok') setTimeout(() => this.onservicecallback(JSON.stringify({ returnValue: true })), 50);
        if (mode === 'deny') setTimeout(() => this.onservicecallback(JSON.stringify({ returnValue: false })), 50);
      };
    };
  }, opts.luna);
  await p.addInitScript({ path: MOCK });
  await p.goto(URL);
  await p.clock.runFor(1500);
  await p.waitForTimeout(300);
  p.ev = (f, arg) => p.evaluate(f, arg);
  p.key = async (k, n) => { for (let i = 0; i < (n || 1); i++) { await p.keyboard.press(k); await p.clock.runFor(50); await p.waitForTimeout(60); } };
  p.settle = () => p.waitForTimeout(350);
  p.longOk = async () => { await p.keyboard.down('Enter'); await p.clock.runFor(900); await p.keyboard.up('Enter'); await p.clock.runFor(100); };
  p.title = () => p.ev(() => document.getElementById('title').textContent);
  return p;
}

async function start(b) {
  console.log('Start');
  const p = await launch(b);
  check('Fokus auf der zuletzt geöffneten App', (await p.title()) === 'Netflix', await p.title());
  check('Bühne ohne Hinweis „OK startet die App“', (await p.ev(() => document.getElementById('sub').textContent)) === '');
  check('kein Hinweis unten rechts bei Apps', (await p.ev(() => document.getElementById('hint').textContent)) === '');
  check('App ohne Icon: farbige Kachel mit Initialen', (await p.ev(() => { const f = document.querySelector('.fb.init'); return f && f.textContent; })) === 'MR');
  check('„Weitere Apps“ hinter den Apps', (await p.ev(() => [...document.querySelectorAll('.row h2')].map((h) => h.textContent).join('/'))) === 'Apps/Zuhause/Eingänge/Sender');
  check('englische Zustände übersetzt', (await p.ev(() => document.querySelector('.row-ha').textContent)).indexOf('Steckdose FensterlichtAus') !== -1);
  check('Eingang ohne HDMI-Port ohne Schild', (await p.ev(() => [...document.querySelectorAll('.row-inputs .pl')].pop().textContent)) === 'AirPlay');
  check('Kacheln und Pillen ohne weiche Schatten (Fokus nur als Rahmen)', await p.ev(() => {
    const blur = (v) => v !== 'none' && v.split(/,(?![^(]*\))/).some((x) => !/inset/.test(x) && (x.match(/-?[\d.]+px/g) || []).length >= 3 && parseFloat(x.match(/-?[\d.]+px/g)[2]) > 0);
    return [...document.querySelectorAll('.ic, .pl')].slice(0, 12).every((el) => !blur(getComputedStyle(el).boxShadow) && !blur(getComputedStyle(el, '::after').boxShadow));
  }));
  check('keine Fehler', !p.errors.length, p.errors);
  await p.close();
}

async function navigation(b) {
  console.log('Navigation');
  const p = await launch(b);
  // Zeiger steht über den Reihen: darf beim Blättern den Fokus nicht übernehmen.
  await p.mouse.move(1000, 800); await p.mouse.move(1010, 805);
  let fails = [];
  const apps = await p.ev(() => document.querySelectorAll('.row-apps .ic').length);
  for (let start = 0; start < apps; start++) {
    await p.key('Escape', 2); await p.key('ArrowUp', 3); await p.key('ArrowLeft', 14);
    await p.key('ArrowRight', start); await p.settle();
    const from = await p.title();
    for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowUp']) { await p.key(k); await p.settle(); }
    const back = await p.title();
    if (back !== from) fails.push(from + ' → ' + back);
  }
  check('runter und wieder hoch landet bei derselben App (alle ' + apps + ')', !fails.length, fails);
  await p.key('ArrowDown'); await p.settle();
  const before = await p.title();
  await p.settle();
  check('Fokus springt nicht unter stehendem Zeiger', (await p.title()) === before);
  check('keine Fehler', !p.errors.length, p.errors);
  await p.close();
}

async function home(b) {
  console.log('Zuhause');
  const p = await launch(b);
  const haRowText = () => p.ev(() => [...document.querySelectorAll('.row-ha .pl')].map((e) => e.textContent).join('|'));
  await p.key('ArrowDown'); await p.key('ArrowLeft', 10); await p.settle();
  check('nach Art gruppiert: Szenen und Lichter zugeklappt, Einzelne direkt', (await haRowText()).indexOf('Szenen2 ▸|Lichter2 ▸|RollladenOffen 100 %') === 0, await haRowText());
  await p.key('ArrowRight'); await p.settle();
  const hint = () => p.ev(() => document.getElementById('hint').textContent);
  const menuText = () => p.ev(() => { const m = document.querySelector('.hamenu'); return m ? [...m.querySelectorAll('.pl')].map((e) => e.textContent).join('|') : null; });
  check('Gruppe auf der Bühne', (await p.title()) === 'Lichter' && (await p.ev(() => document.getElementById('sub').textContent)) === '2 Geräte · 2 an' && (await hint()) === 'OK: Geräte zeigen',
    [await p.title(), await p.ev(() => document.getElementById('sub').textContent), await hint()]);
  await p.key('Enter'); await p.settle();
  check('OK öffnet die Lichter als Liste', (await menuText()) === 'Wohnzimmer60 %|TV-Hintergrund30 %', await menuText());
  check('Reihe bleibt, Gruppe zeigt ▾', (await haRowText()).indexOf('Szenen2 ▸|Lichter2 ▾|RollladenOffen 100 %') === 0, await haRowText());
  const place = () => p.ev(() => {
    const m = document.querySelector('.hamenu').getBoundingClientRect(), g = document.querySelector('.row-ha .pl.grp.open').getBoundingClientRect();
    return [m.top, g.bottom, m.left, g.left].map(Math.round);
  });
  const pl = await place();
  check('Liste direkt unter dem Knopf', pl[0] >= pl[1] && pl[0] - pl[1] < 40 && Math.abs(pl[2] - pl[3]) < 2, pl);
  check('Fokus auf Wohnzimmer', (await p.title()) === 'Wohnzimmer', await p.title());
  check('Hinweis CH +/− bei dimmbarem Licht', (await hint()) === 'CH +/− stellt ein');
  await p.key('ArrowDown'); await p.settle();
  check('▼ wählt in der Liste', (await p.title()) === 'TV-Hintergrund' && (await p.ev(() => document.querySelector('.row.active h2').textContent)) === 'Zuhause', await p.title());
  await p.key('ArrowDown'); await p.key('ArrowUp'); await p.settle();
  check('▲ zurück, nicht über das Ende hinaus', (await p.title()) === 'Wohnzimmer', await p.title());
  await p.key('Enter'); await p.clock.runFor(600); await p.settle();
  check('OK schaltet das Gerät', (await p.ev(() => __opened.join())).indexOf('ha:light.wohnzimmer') !== -1);
  check('Liste zeigt den neuen Zustand', (await menuText()) === 'WohnzimmerAus|TV-Hintergrund30 %' && (await p.title()) === 'Wohnzimmer', [await menuText(), await p.title()]);
  // Ohne Änderung wird die Reihe bei weiteren Abfragen nicht neu gebaut.
  await p.ev(() => { window.__mut = 0; new MutationObserver((m) => { window.__mut += m.length; }).observe(document.getElementById('rows'), { childList: true, subtree: true }); });
  for (let i = 0; i < 6; i++) await p.ev(() => window.__gh.beat({ covered: false, info: [] }));
  await p.clock.runFor(500);
  check('keine Neuaufbauten ohne Änderung', (await p.ev(() => window.__mut)) === 0, await p.ev(() => window.__mut));
  await p.key('Escape'); await p.settle();
  check('Zurück schließt die Liste, Fokus auf der Gruppe', (await menuText()) === null && (await haRowText()).indexOf('Szenen2 ▸|Lichter2 ▸') === 0 && (await p.title()) === 'Lichter', [await menuText(), await haRowText(), await p.title()]);
  await p.key('ArrowLeft'); await p.key('Enter'); await p.settle();
  check('Szenen als Liste', (await menuText()) === 'FilmabendAktivieren|Gute NachtAktivieren', await menuText());
  await p.key('ArrowRight'); await p.settle();
  check('▶ schließt die Liste, Fokus bleibt auf Szenen', (await menuText()) === null && (await p.title()) === 'Szenen', [await menuText(), await p.title()]);
  check('keine Fehler', !p.errors.length, p.errors);
  await p.close();
  const f = await launch(b, { store: { haGroups: false } });
  check('Gruppen abschaltbar: alle Geräte einzeln', (await f.ev(() => [...document.querySelectorAll('.row-ha .pl')].map((e) => e.textContent).join('|'))).indexOf('FilmabendAktivieren|Wohnzimmer60 %|TV-Hintergrund30 %') === 0);
  await f.close();
}

// Die offene Geräteliste einer Zuhause-Gruppe: Home, Rad, Zeiger, Abfragen im Hintergrund, Platz.
async function homeMenu(b) {
  console.log('Zuhause-Gruppen: offene Liste');
  const dev = (id, name, value) => ({ id, name, domain: id.split('.')[0], active: false, valueText: value || 'Aus' });
  const lights = (n) => Array.from({ length: n }, (_, i) => dev('light.l' + (i + 1), 'Licht ' + (i + 1)));
  const base = [dev('scene.a', 'Szene A'), dev('scene.b', 'Szene B')].concat(lights(3));
  // Seite mit eigenen Geräten; __list ist austauschbar, __wait hält Antworten zurück.
  const page = async (list) => {
    const p = await launch(b);
    await p.ev((l) => {
      window.__list = l; window.__wait = null;
      window.Glasshouse.ha.entities = (cb) => { const go = () => cb(null, JSON.parse(JSON.stringify(window.__list))); if (window.__wait) window.__wait.push(go); else go(); };
    }, list);
    p.poll = () => p.ev(() => { for (let i = 0; i < 3; i++) window.__gh.beat({ covered: false, info: [] }); }); // jeder dritte Herzschlag fragt ab
    p.menus = () => p.ev(() => [...document.querySelectorAll('.hamenu')].map((m) => [...m.querySelectorAll('.pl')].map((e) => e.textContent).join('|')));
    p.row = () => p.ev(() => [...document.querySelectorAll('.row-ha .pl')].map((e) => e.textContent).join('|'));
    p.picked = () => p.ev(() => { const e = document.querySelector('.hamenu .pl.focus'); return e && e.textContent; });
    p.click = (text) => p.ev((x) => [...document.querySelectorAll('.row-ha .pl')].find((e) => e.textContent.indexOf(x) === 0).click(), text);
    p.open = async (text) => { await p.click(text); await p.clock.runFor(400); await p.settle(); };
    await p.poll(); await p.settle();
    return p;
  };
  let p = await page(base);
  await p.open('Lichter');
  check('Liste offen', (await p.menus()).length === 1, await p.menus());
  await p.ev(() => __gh.home()); await p.settle();
  const opened = await p.ev(() => __opened.length);
  await p.key('Enter'); await p.settle();
  check('Home schließt die Liste, OK öffnet wieder die App', (await p.menus()).length === 0 && (await p.ev((n) => __opened.slice(n).join(), opened)).indexOf('app:') === 0, [await p.menus(), await p.ev(() => __opened)]);

  await p.open('Lichter'); await p.open('Szenen');
  check('andere Gruppe anklicken ersetzt die Liste', (await p.menus()).length === 1 && (await p.menus())[0].indexOf('Szene A') === 0, await p.menus());
  await p.open('Szenen');
  check('offene Gruppe noch einmal anklicken schließt sie', (await p.menus()).length === 0 && (await p.title()) === 'Szenen', [await p.menus(), await p.title()]);

  await p.open('Lichter');
  // direction ist die Vorliebe aus dem Dashboard (Standard: horizontal), nicht die Drehrichtung.
  await p.ev(() => __gh.wheel(1, 'horizontal')); await p.settle();
  check('Rad wählt in der Liste (Radrichtung horizontal)', (await p.title()) === 'Licht 2' && (await p.picked()) === 'Licht 2Aus', [await p.title(), await p.picked()]);
  if (!(await p.menus()).length) await p.open('Lichter');
  await p.ev(() => { __gh.wheel(1, 'vertical'); __gh.wheel(-1, 'vertical'); __gh.wheel(-1, 'vertical'); __gh.wheel(1, 'vertical'); }); await p.settle();
  check('Rad wählt in der Liste (Radrichtung vertikal)', (await p.title()) === 'Licht 2' && (await p.menus()).length === 1, [await p.title(), await p.menus()]);
  const at = await p.ev(() => { const r = document.querySelector('.row-apps .ic').getBoundingClientRect(); return [r.left + 40, r.top + 40]; });
  await p.mouse.move(at[0] + 30, at[1] + 10); await p.mouse.move(at[0], at[1]); await p.settle();
  check('Zeiger über den Reihen lässt die Auswahl der Liste stehen', (await p.title()) === 'Licht 2' && (await p.ev(() => document.querySelector('.row.active').className)).indexOf('row-ha') !== -1, await p.title());
  await p.key('ArrowRight'); await p.settle();
  check('▶ schließt die Liste', (await p.menus()).length === 0 && (await p.title()) === 'Lichter', [await p.menus(), await p.title()]);

  // Während die Abfrage läuft, sind die bisherigen Geräte weiter da.
  const whole = await p.row();
  await p.ev(() => { window.__wait = []; }); await p.poll();
  await p.open('Lichter');
  check('Öffnen während einer Abfrage zeigt die Geräte', ((await p.menus())[0] || '').indexOf('Licht 1') === 0, await p.menus());
  await p.key('Escape'); await p.settle();
  await p.ev(() => { window.__wait.forEach((f) => f()); window.__wait = null; }); await p.settle();
  check('danach steht die Reihe unverändert', (await p.row()) === whole, [whole, await p.row()]);

  // Ein neuer Wert ändert nur den Text: keine Einblendung, kein Umweg über die Gruppe.
  await p.open('Lichter'); await p.key('ArrowDown'); await p.key('ArrowDown'); await p.settle();
  await p.ev(() => {
    window.__anim = 0; window.__titles = [];
    const h = document.getElementById('hero'), a = h.animate; h.animate = function () { window.__anim++; return a.apply(h, arguments); };
    new MutationObserver(() => window.__titles.push(document.getElementById('title').textContent)).observe(document.getElementById('title'), { childList: true, characterData: true, subtree: true });
    window.__list[4].valueText = '40 %';
  });
  await p.poll(); await p.settle();
  check('neuer Zustand ohne Flackern der Bühne', (await p.picked()) === 'Licht 340 %' && (await p.ev(() => window.__anim === 0 && window.__titles.length === 0)), [await p.picked(), await p.ev(() => [window.__anim, window.__titles])]);
  // Fällt ein Gerät davor weg, bleibt das gewählte gewählt.
  await p.ev(() => { window.__list.push({ id: 'light.l4', name: 'Licht 4', domain: 'light', valueText: 'Aus' }); window.__list.splice(2, 1); });
  await p.poll(); await p.settle();
  check('Auswahl bleibt auf demselben Gerät', (await p.title()) === 'Licht 3' && (await p.picked()) === 'Licht 340 %', [await p.title(), await p.picked()]);
  check('keine Fehler', !p.errors.length, p.errors);
  await p.close();

  p = await page(base.slice(0, 2).concat(lights(20)));
  await p.open('Lichter');
  const fits = () => p.ev(() => {
    const m = document.querySelector('.hamenu').getBoundingClientRect(), f = document.querySelector('.hamenu .pl.focus').getBoundingClientRect();
    return { ok: m.top >= 0 && m.bottom <= innerHeight && f.top >= m.top && f.bottom <= m.bottom, menu: [m.top, m.bottom], fokus: [f.top, f.bottom] };
  });
  check('lange Liste bleibt im Bild', (await fits()).ok, await fits());
  await p.key('ArrowDown', 19); await p.settle();
  check('letztes Gerät gewählt und zu sehen', (await p.title()) === 'Licht 20' && (await fits()).ok, [await p.title(), await fits()]);
  await p.key('ArrowUp', 19); await p.settle();
  check('wieder oben: erstes Gerät zu sehen', (await p.title()) === 'Licht 1' && (await fits()).ok, [await p.title(), await fits()]);
  check('keine Fehler', !p.errors.length, p.errors);
  await p.close();

  const long = 'Ein Messwert mit einem ausgesprochen langen Namen im Wohnzimmer oben links';
  p = await page(['scene', 'light', 'switch', 'cover', 'climate', 'lock', 'camera', 'fan', 'script', 'sensor']
    .reduce((l, d) => l.concat([dev(d + '.a', d === 'sensor' ? long : 'A'), dev(d + '.b', 'B')]), []));
  await p.open('Messwerte');
  const side = await p.ev(() => { const m = document.querySelector('.hamenu').getBoundingClientRect(); return [m.left, m.right, innerWidth]; });
  check('breite Liste ganz rechts bleibt im Bild', side[0] >= 0 && side[1] <= side[2], side);
  check('keine Fehler', !p.errors.length, p.errors);
  await p.close();
}

// Senderlogos des TV-Tuners aus tv-logos; im Test liefert eine Route statt jsDelivr ein Bild.
async function senderlogos(b) {
  console.log('Senderlogos');
  const p = await launch(b);
  const map = await p.ev(() => ['Das Erste HD', 'ZDF', 'WDR Köln HD', 'ProSieben', 'SAT.1', 'kabel eins', 'n-tv', 'ZDFneo', 'Unbekannter Kanal 7'].map((t) => {
    const u = window.__launcherTest.tvLogo(t); return u ? u.split('/').pop() : null;
  }));
  check('Sendernamen finden ihr Logo (ohne HD, Wort für Wort kürzer)', map.join() === 'das-erste-de.png,zdf-de.png,wdr-de.png,pro-sieben-de.png,sat-1-de.png,kabel-eins-de.png,ntv-de.png,zdf-neo-de.png,', map.join());
  await p.close();
  for (const offline of [false, true]) {
    const q = await launch(b);
    const asked = [];
    await q.route('https://cdn.jsdelivr.net/**', (r) => {
      asked.push(r.request().url().split('/').pop());
      if (offline) return r.abort();
      r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect x="20" y="20" width="160" height="80" rx="20" fill="#1e5aa8"/><text x="100" y="78" font-size="52" font-family="sans-serif" font-weight="700" fill="#fff" text-anchor="middle">1</text></svg>' });
    });
    await q.key('ArrowDown', 4); await q.key('ArrowLeft', 14); await q.settle();
    await q.waitForTimeout(800);
    const f = await q.ev(() => window.__launcherTest.field());
    check(offline ? 'ohne Netz: Nummer statt Logo' : 'Logo von „Das Erste“ geladen und gezeichnet', asked.indexOf('das-erste-de.png') !== -1 && f.on && f.lit > 5000, { asked, lit: f.lit });
    if (offline) { const c = await q.ev(() => window.__launcherTest.cells()); check('Sendernummer im feinen Raster', c && c.N >= 36, c); }
    check('keine Fehler', !q.errors.length, q.errors);
    await q.close();
  }
}

async function favourites(b) {
  console.log('TV-Favoriten');
  const p = await launch(b);
  const row = () => p.ev(() => document.querySelector('.row-channels h2').textContent + ' = ' + [...document.querySelectorAll('.row-channels .pl')].map((e) => e.textContent).join('|'));
  await p.key('ArrowDown', 4); await p.key('ArrowLeft', 14); await p.settle();
  check('ohne Favoriten alle Sender', (await row()).indexOf('Sender = 1Das Erste|2ZDF') === 0, await row());
  await p.longOk();
  check('langes OK markiert, öffnet nicht', (await row()).indexOf('Sender · alle = Nur Favoriten1|1Das Erste★') === 0 && !(await p.ev(() => __opened.length)), await row());
  await p.key('ArrowRight', 3); await p.longOk();
  await p.key('ArrowLeft', 6); await p.key('Enter');
  check('„Nur Favoriten“ zeigt die Favoriten', (await row()) === 'Sender · Favoriten = 1Das Erste★|4arte★|Alle Sender12', await row());
  check('Fokus auf dem ersten Favoriten', (await p.title()) === 'Das Erste', await p.title());
  await p.keyboard.down('Enter'); await p.keyboard.up('Enter'); await p.clock.runFor(100);
  check('kurzes OK schaltet ein', (await p.ev(() => __opened.join())) === 'channel:c1', await p.ev(() => __opened.join()));
  check('Favoriten gespeichert', JSON.stringify(await p.ev(() => __store.tvFavs)) === '["c1","c4"]', await p.ev(() => __store.tvFavs));
  // Gehaltenes OK mit Tastenwiederholung schaltet nur einmal um.
  await p.keyboard.down('Enter');
  for (let i = 0; i < 12; i++) { await p.clock.runFor(100); await p.keyboard.down('Enter'); }
  await p.keyboard.up('Enter'); await p.clock.runFor(100);
  check('Halten mit Wiederholung: genau einmal', (await row()) === 'Sender · Favoriten = 4arte★|Alle Sender12', await row());
  check('keine Fehler', !p.errors.length, p.errors);
  await p.close();
  const q = await launch(b, { store: { tvFavs: ['c5', 'c2', 'gibtsnicht'] } });
  check('Favoriten nach Neustart wieder da', (await q.ev(() => [...document.querySelectorAll('.row-channels .pl')].map((e) => e.textContent).join('|'))) === '53sat★|2ZDF★|Alle Sender12');
  await q.close();
}

async function numbers(b) {
  console.log('Zifferntasten');
  const p = await launch(b);
  await p.key('1'); await p.key('2');
  check('Eingabe wird angezeigt', (await p.ev(() => document.getElementById('numpad').textContent)) === '12');
  await p.clock.runFor(1600);
  check('nach Pause wird Sender 12 eingeschaltet', (await p.ev(() => __opened.join())) === 'channel:c12', await p.ev(() => __opened.join()));
  await p.key('9'); await p.key('9'); await p.key('Enter');
  check('unbekannte Nummer meldet sich', (await p.ev(() => document.getElementById('toast').textContent)) === 'Sender 99 gibt es nicht');
  await p.key('3'); await p.key('Escape');
  await p.clock.runFor(2000);
  check('Zurück bricht die Eingabe ab', (await p.ev(() => __opened.length)) === 1);
  await p.close();
}

async function reorder(b) {
  console.log('Apps sortieren');
  const p = await launch(b);
  await p.longOk();
  check('langes OK hebt die App an', await p.ev(() => !!document.querySelector('.ic.moving')));
  await p.key('ArrowRight', 2); await p.key('Enter');
  check('verschoben und gespeichert', (await p.ev(() => (__store.appOrder || []).slice(0, 4).join())) === 'ard,youtube,disney,netflix', await p.ev(() => __store.appOrder));
  check('nichts geöffnet', !(await p.ev(() => __opened.length)));
  await p.ev(() => document.querySelectorAll('.row-apps .ic')[3].click()); await p.settle();
  check('Klick auf die verschobene App: Fokus bleibt bei ihr', (await p.title()) === 'Netflix' && await p.ev(() => document.querySelectorAll('.row-apps .ic')[3].classList.contains('focus') && __opened.join() === 'app:netflix'), [await p.title(), await p.ev(() => __opened)]);
  await p.close();
  const q = await launch(b, { store: { appOrder: ['spotify', 'ard'] } });
  await q.key('ArrowLeft', 14); await q.settle();
  check('Reihenfolge nach Neustart: eigene App zuerst', (await q.title()) === 'Spotify', await q.title());
  await q.key('ArrowRight'); await q.settle();
  check('danach die zweite eigene, dann der Rest', (await q.title()) === 'ARD Mediathek', await q.title());
  await q.close();
}

async function saverNight(b) {
  console.log('Nachtmodus, Tageszeit, Einbrennschutz');
  const p = await launch(b, { time: NIGHT });
  check('Nachtmodus um 23:05', await p.ev(() => document.body.classList.contains('night')));
  check('„Gute Nacht“ rückt nachts nach vorn', (await p.ev(() => document.querySelector('.row-ha .pl').textContent)).indexOf('Gute Nacht') === 0);
  const before = await p.title();
  await p.clock.runFor(3 * 60000 + 1000);
  check('nach 3 Minuten Einbrennschutz', await p.ev(() => document.body.classList.contains('idle')));
  await p.key('ArrowRight');
  check('erste Taste weckt nur', (await p.ev(() => !document.body.classList.contains('idle'))) && (await p.title()) === before);
  await p.close();
  const m = await launch(b, { store: { saver: '7' } });
  await m.clock.runFor(6 * 60000 + 50000);
  check('Einbrennschutz minutenweise: nach 6:50 noch wach', await m.ev(() => !document.body.classList.contains('idle')));
  await m.clock.runFor(15000);
  check('Einbrennschutz minutenweise: nach 7 Minuten', await m.ev(() => document.body.classList.contains('idle')));
  check('Einbrennschutz im Dashboard von 1 bis 60 Minuten wählbar', (() => {
    const f = require('fs').readFileSync(require('path').join(__dirname, '..', 'launcher.json'), 'utf8');
    const o = JSON.parse(f).settings.filter((x) => x.key === 'saver')[0].options.map((x) => x.value);
    return o[0] === 'off' && [1, 2, 5, 7, 12, 15, 30, 60].every((v) => o.indexOf(String(v)) !== -1);
  })());
  await m.close();
  const q = await launch(b);
  check('tagsüber kein Nachtmodus', await q.ev(() => !document.body.classList.contains('night')));
  await q.close();
}

async function perf(b) {
  console.log('Leistung (6x gedrosselte CPU)');
  await perfRun(b, 'ohne Schnee', { snow: 'off' });
  await perfRun(b, 'mit Schnee', { snow: 'on' });
}

async function perfRun(b, label, store) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.addInitScript((s) => { window.__initStore = s; }, store);
  await p.addInitScript({ path: MOCK });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await p.goto(URL);
  await p.waitForTimeout(2000);
  const lat = [];
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowLeft']) {
    const s = await p.evaluate(() => performance.now());
    await p.keyboard.press(k);
    lat.push(await p.evaluate((t) => new Promise((r) => requestAnimationFrame(() => r(performance.now() - t))), s));
    await p.waitForTimeout(150);
  }
  lat.sort((x, y) => x - y);
  console.log('    ' + label + ': Taste bis Bild Median ' + lat[lat.length >> 1].toFixed(0) + ' ms, langsamste ' + lat[lat.length - 1].toFixed(0) + ' ms');
  await p.close();
}

async function pixel(b) {
  console.log('Pixel-Logo oben rechts');
  const p = await launch(b);
  // Punkte des gezeigten Logos und ihr Raster; dazu, was auf der versteckten 2D-Leinwand steht.
  const cells = () => p.ev(() => window.__launcherTest.cells() || { n: 0, N: 0 });
  const lit = () => p.ev(() => {
    const c = document.getElementById('pix'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
    return n;
  });
  await p.waitForTimeout(600);
  check('Pixel-Logo sichtbar', await p.ev(() => document.body.classList.contains('pix') && getComputedStyle(document.getElementById('pix')).display === 'block'));
  check('Logo der App gezeichnet', (await cells()).n > 300, await cells());
  check('Karte „Zuletzt geöffnet“ weicht dem Logo', await p.ev(() => document.getElementById('recent').classList.contains('hidden')));
  await p.waitForTimeout(400);
  const fld = await p.ev(() => window.__launcherTest.field());
  check('Punktfeld nach Dots: Logo und Glimmen ringsum leuchten', fld.on && fld.lit > 20000 && fld.G > 40, fld);
  check('Punktfeld ersetzt das gezeichnete Logo', await p.ev(() => document.body.classList.contains('pixfield') && getComputedStyle(document.getElementById('pix')).visibility === 'hidden'));
  // Beim Wechsel bleibt das alte Logo, wie es war, bis die Welle es erreicht – auch wenn die
  // neue App ein anderes Raster hat. Uhr steht: gleiches Bild vorher und direkt nach der Taste.
  const fieldImg = () => p.ev(() => {
    const r = window.__launcherTest.field(), cv = document.getElementById('pixfield'), gl = cv.getContext('webgl');
    const px = new Uint8Array(cv.width * cv.height * 4);
    gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { G: r.G, w: cv.width, css: cv.getBoundingClientRect().width, px: Array.from(px) };
  });
  const sameImg = (x, y) => {
    if (x.w !== y.w || Math.abs(x.css - y.css) > 0.5) return false;
    let n = 0; for (let i = 0; i < x.px.length; i++) if (Math.abs(x.px[i] - y.px[i]) > 24) n++;
    return n / x.px.length < 0.002;
  };
  let grids = 0, kept = 0;
  for (let i = 0; i < 4; i++) {
    await p.clock.pauseAt(await p.ev(() => Date.now() + 100));
    const before = await fieldImg();
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(80);
    const after = await fieldImg();
    if (before.G !== after.G) { grids++; if (sameImg(before, after)) kept++; }
    await p.clock.runFor(3000); await p.waitForTimeout(200);
  }
  check('Wechsel mit anderem Raster: altes Logo bleibt bis zur Welle', grids > 0 && kept === grids, { grids, kept });
  await p.key('ArrowLeft', 4); await p.waitForTimeout(300);
  await p.key('ArrowDown'); await p.waitForTimeout(600);
  check('Symbol auch bei Zuhause-Geräten, im feinen Raster', (await cells()).n > 100 && (await cells()).N >= 36, await cells());
  check('unter dem Punktfeld bleibt die versteckte Leinwand leer (keine doppelte Arbeit)', (await lit()) === 0, await lit());
  const subs = [];
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < 6; i++) { subs.push(await p.ev(() => document.getElementById('sub').textContent)); await p.key('ArrowRight'); }
    await p.key('ArrowDown');
  }
  const bad = subs.filter((t) => /\bOK\b|CH \+/.test(t));
  check('keine Bedienhinweise auf der Bühne (' + subs.length + ' Elemente)', !bad.length, bad);
  check('keine Fehler', !p.errors.length, p.errors);
  await p.close();
  const q = await launch(b, { store: { corner: 'off' } });
  await q.waitForTimeout(600);
  check('abschaltbar', await q.ev(() => !document.body.classList.contains('pix')));
  await q.close();
  const w = await launch(b, { store: { corner: 'recent', recent: { id: 'netflix', title: 'Netflix', t: Date.now() } } });
  check('„Oben rechts: zuletzt geöffnet“ zeigt die Karte statt des Logos', await w.ev(() => !document.body.classList.contains('pix') && !document.getElementById('recent').classList.contains('hidden')));
  await w.close();
  const h = await launch(b, { store: { haRow: 'off' } });
  check('Zuhause-Reihe abschaltbar', (await h.ev(() => [...document.querySelectorAll('.row h2')].map((x) => x.textContent).join('/'))).indexOf('Zuhause') === -1);
  await h.close();
}

async function launching(b) {
  console.log('App-Start ohne Ladebildschirm');
  let p = await launch(b, { luna: 'ok' });
  await p.waitForTimeout(1000);
  const before = await p.ev(() => JSON.stringify({
    deckkraft: ['bento', 'hero', 'viewport', 'hint'].map((id) => getComputedStyle(document.getElementById(id)).opacity),
    logo: getComputedStyle(document.getElementById('pixbox')).transform, raster: document.getElementById('pix').width, extra: 0
  }));
  await p.key('Enter'); await p.settle();
  check('startet über den App-Manager ohne Ladebildschirm', await p.ev(() => __luna.length === 1 && __luna[0].indexOf('applicationManager/launch') !== -1 && __luna[0].indexOf('"noSplash":true') !== -1 && __luna[0].indexOf('"id":"netflix"') !== -1), await p.ev(() => __luna));
  // Keine Animation: Der Launcher bleibt beim Öffnen genau so stehen, wie er ist.
  const look = () => p.ev(() => JSON.stringify({
    deckkraft: ['bento', 'hero', 'viewport', 'hint'].map((id) => getComputedStyle(document.getElementById(id)).opacity),
    logo: getComputedStyle(document.getElementById('pixbox')).transform, raster: document.getElementById('pix').width,
    extra: [document.getElementById('launchmsg'), document.getElementById('ripples')].filter((e) => e && getComputedStyle(e).display !== 'none' && getComputedStyle(e).opacity !== '0').length
  }));
  await p.waitForTimeout(1000);
  const still = '{"deckkraft":["1","1","1","1"],"logo":"none","raster":' + JSON.parse(before).raster + ',"extra":0}';
  check('App öffnet ohne Startbild, Ringe und Abdunkeln', (await look()) === still && before === still, [before, await look()]);
  await p.key('Enter'); await p.settle();
  check('zweites OK startet dieselbe App nicht doppelt', await p.ev(() => __luna.length === 1), await p.ev(() => __luna));
  await p.clock.runFor(2000); await p.waitForTimeout(50);
  check('kein doppelter Start über Glasshouse', await p.ev(() => __opened.indexOf('app:netflix') === -1));
  await p.key('ArrowRight'); await p.key('Enter'); await p.settle();
  check('eine andere App lässt sich gleich danach öffnen', await p.ev(() => __luna.length === 2 && __luna[1].indexOf('"id":"netflix"') === -1), await p.ev(() => __luna));
  check('keine Fehler', !p.errors.length, p.errors);
  await p.close();

  // Jedes Zeichen, dass die App vorne war, gibt denselben Start wieder frei.
  for (const back of ['cov', 'hidden', 'home']) {
    p = await launch(b, { luna: 'ok' });
    await p.key('Enter'); await p.settle();
    await p.ev((how) => {
      if (how === 'cov') { __gh.cov(true); __gh.cov(false); }
      if (how === 'hidden') document.dispatchEvent(new Event('visibilitychange'));
      if (how === 'home') __gh.home();
    }, back);
    await p.settle();
    await p.key('Enter'); await p.settle();
    check('nach der Rückkehr (' + back + ') lässt sich die App wieder öffnen', await p.ev(() => __luna.length === 2), await p.ev(() => __luna));
    check('keine Fehler', !p.errors.length, p.errors);
    await p.close();
  }

  p = await launch(b, { luna: 'deny' });
  await p.key('Enter'); await p.clock.runFor(200); await p.waitForTimeout(50);
  check('abgelehnt: gewohnter Weg über Glasshouse', await p.ev(() => __opened.indexOf('app:netflix') !== -1));
  await p.close();

  p = await launch(b, { luna: 'silent' });
  await p.key('Enter'); await p.clock.runFor(1600); await p.waitForTimeout(50);
  check('keine Antwort: nach 1,5 s über Glasshouse', await p.ev(() => __opened.indexOf('app:netflix') !== -1));
  await p.clock.runFor(26000); await p.waitForTimeout(50);
  await p.key('Enter'); await p.settle();
  check('nach 25 s ohne App ist ein neuer Versuch möglich', await p.ev(() => __luna.length === 2), await p.ev(() => __luna));
  await p.close();

  p = await launch(b);
  await p.ev(() => { window.Glasshouse.open = (k, id, cb) => cb(new Error('nicht installiert')); });
  await p.key('Enter'); await p.settle();
  check('Fehler: Meldung', await p.ev(() => document.getElementById('toast').textContent.indexOf('Netflix ließ sich nicht öffnen') === 0), await p.ev(() => document.getElementById('toast').textContent));
  check('Logo aus Kachel mit Verlauf ausgeschnitten, in App-Farbe; Foto bleibt Kachel', await p.evaluate(async () => {
    const svg = (body) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">' + body + '</svg>');
    const load = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; });
    const grad = await load(svg('<defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="#7b2ff7"/><stop offset="1" stop-color="#f107a3"/></linearGradient></defs><rect width="256" height="256" fill="url(#g)"/><path d="M90 70 L190 128 L90 186 Z" fill="#fff"/>'));
    const photo = await load(svg('<filter id="n"><feTurbulence baseFrequency="0.03" numOctaves="4"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 0 1"/></filter><rect width="256" height="256" filter="url(#n)"/>'));
    const a = __launcherTest.cutLogo(grad);
    const white = a && a.filter((c) => c[2] > c[3] + 40 && c[4] > c[3] + 40).length > a.length * 0.9; // lila wie die Kachel
    const ph = __launcherTest.cutLogo(photo);
    return { a: a && a.n, white: !!white, len: a && a.length, photo: ph === null ? null : ph.n, ok: !!(a && white && a.n >= 30 && ph === null) };
  }).then((r) => { if (!r.ok) console.log('   ', JSON.stringify(r)); return r.ok; }));
  check('zwei Farben aus einem zweifarbigen Icon', await p.evaluate(() => new Promise((res) => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="32" height="64" fill="#e01020"/><rect x="32" width="32" height="64" fill="#1040e0"/></svg>';
    __launcherTest.iconColours('data:image/svg+xml,' + encodeURIComponent(svg), (c) => res(!!(c && c[0] && c[1] && Math.abs(c[0][0] - c[1][0]) > 100)));
  })));
  await p.close();
}

async function cards(b) {
  console.log('Board, Nachrichten, Akku, Hintergrund, Schnee');
  const p = await launch(b);
  const txt = (id) => p.ev((i) => document.getElementById(i).textContent, id);
  check('Board-Karte zeigt den ersten Eintrag', (await txt('fsrc')) === 'Heute' && (await txt('ftext')).indexOf('Restmüll') === 0, await txt('ftext'));
  check('Karte passt neben das Pixel-Logo', await p.ev(() => {
    const f = document.getElementById('feed').getBoundingClientRect(), x = document.getElementById('pix').getBoundingClientRect();
    return !document.getElementById('feed').classList.contains('tight') && f.right <= x.left;
  }));
  await p.clock.runFor(9000 * 2 + 100); await p.waitForTimeout(100);
  check('wechselt zu den Schlagzeilen', (await txt('fsrc')) === 'Beispiel-News', await txt('fsrc'));
  check('Akku der Fernbedienung', (await txt('batt')) === 'Fernbedienung 64 %', await txt('batt'));
  await p.ev(() => __fireBeat({ remoteBattery: { level: 9, step: null, low: true } }));
  check('schwacher Akku wird rot', await p.ev(() => document.getElementById('batt').className === 'low'));
  await p.ev(() => __fireBeat({ board: null, news: [] }));
  check('ohne Board und Nachrichten keine Karte', await p.ev(() => document.getElementById('feed').classList.contains('hidden')));
  check('Schnee im Dezember', await p.ev(() => document.body.classList.contains('snow')));
  await p.clock.runFor(2000); await p.waitForTimeout(200);
  check('Flocken fallen', await p.ev(() => document.querySelectorAll('#snow i').length === 48 && /^snow-/.test(getComputedStyle(document.querySelector('#snow i')).animationName)));
  check('Schneedecke wächst', await p.ev(() => parseFloat(document.getElementById('pile').style.transform.replace('scaleY(', '')) > 0));
  check('keine Fehler', !p.errors.length, p.errors);
  await p.close();
  const q = await launch(b, { store: { background: 'winterwald', snow: 'weather' } });
  const w = await launch(b, { store: { background: 'wellen' } });
  await w.clock.runFor(500); await w.waitForTimeout(200);
  const wv = await w.ev(() => ({ on: document.body.classList.contains('waves'), gl: !!document.createElement('canvas').getContext('webgl') }));
  check('Seidenwellen an (oder ohne WebGL sauber ausgelassen)', wv.gl ? wv.on : !wv.on, wv);
  await w.ev(() => __gh.cov(true));
  check('Seidenwellen ohne Fehler, auch beim Verdecken', !w.errors.length, w.errors);
  await w.close();
  const xs = await launch(b, { store: { tileSize: 'xs' } });
  check('App-Kacheln „Sehr klein“', await xs.ev(() => document.body.classList.contains('size-xs') && Math.abs(document.querySelector('.row .ic').offsetHeight - innerHeight * 0.10) < 3), await xs.ev(() => document.querySelector('.row .ic').offsetHeight));
  check('Wetterkarte kompakt, Ort nicht unter dem Symbol', await xs.ev(() => {
    const w = document.getElementById('weather').getBoundingClientRect(), c = document.getElementById('wcity').getBoundingClientRect(), i = document.getElementById('wicon').getBoundingClientRect();
    return w.height < innerHeight * 0.13 && w.width < innerHeight * 0.17 && c.right <= i.left + 1;
  }));
  await xs.close();
  const sq = await launch(b, { store: { pixShape: 'squares' } });
  await sq.clock.runFor(1500); await sq.waitForTimeout(300);
  // Quadrate: gezeichnete Leinwand mit scharfen Kanten. Punkte: das Punktfeld (WebGL).
  const shapes = await sq.ev(() => {
    const cv = document.getElementById('pix'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let soft = 0, solid = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] === 255) solid++; else if (d[i]) soft++; }
    return { soft, solid, feld: document.body.classList.contains('pixfield') };
  });
  await sq.close();
  const dt = await launch(b);
  await dt.clock.runFor(1500); await dt.waitForTimeout(300);
  const round = await dt.ev(() => ({ feld: document.body.classList.contains('pixfield'), lit: window.__launcherTest.field().lit }));
  check('Pixel-Form: Punkte im Punktfeld bzw. Quadrate scharf gezeichnet', round.feld && round.lit > 5000 && !shapes.feld && shapes.solid > 1000 && shapes.soft === 0, { punkte: round, quadrate: shapes });
  check('keine Fehler', !dt.errors.length, dt.errors);
  await dt.close();
  // Der gezeichnete Lichtstreif läuft nur ohne Punktfeld (Form „Quadrate“).
  const sw = await launch(b, { store: { pixShape: 'squares' } });
  await sw.clock.runFor(1500); await sw.waitForTimeout(300);
  await sw.clock.runFor(2000); await sw.waitForTimeout(200);
  check('Lichtstreif: weiße Kopie gezeichnet und Streif läuft', await sw.ev(() => {
    const sh = document.getElementById('pixshine'), d = sh.getContext('2d').getImageData(0, 0, sh.width, sh.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++;
    return n > 500 && document.getElementById('shinewin').classList.contains('sweep');
  }));
  // Der Streif muss auf dem Grafikchip laufen: Während er läuft, rechnet der Hauptthread keine Stile neu.
  // (Als Masken-Animation kostete er sonst jedes Bild Stil + Zeichnen, mit Schnee doppelt.)
  const cdp = await sw.context().newCDPSession(sw);
  await cdp.send('Performance.enable');
  const recalcs = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'RecalcStyleCount').value;
  await sw.ev(() => { const s = document.querySelector('#pixbox .sweep'); s.classList.remove('sweep'); void s.offsetWidth; s.classList.add('sweep'); });
  await sw.waitForTimeout(100);
  const r0 = await recalcs();
  await sw.waitForTimeout(800);
  const sweepRecalcs = (await recalcs()) - r0;
  check('Lichtstreif läuft ohne Stil-Neuberechnung (Grafikchip)', sweepRecalcs <= 3, { neuberechnungen: sweepRecalcs, schnee: await sw.ev(() => document.body.classList.contains('snow')) });
  check('keine Fehler', !sw.errors.length, sw.errors);
  await sw.close();
  check('Hintergrund wählbar', (await q.ev(() => document.getElementById('bg').style.backgroundImage)).indexOf('bg-winterwald.jpg') !== -1);
  check('„wenn es schneit“: bei Wolken kein Schnee', await q.ev(() => !document.body.classList.contains('snow')));
  await q.ev(() => __fireBeat({ weather: { condition: 'snowy', temp: -1, city: 'Musterstadt' } }));
  check('„wenn es schneit“: bei Schnee schneit es', await q.ev(() => document.body.classList.contains('snow')));
  await q.close();
  const r = await launch(b, { store: { snow: 'off' } });
  check('Schnee abschaltbar', await r.ev(() => !document.body.classList.contains('snow')));
  await r.key('0');
  check('Taste 0 schaltet Schnee an', await r.ev(() => document.body.classList.contains('snow')) && (await r.ev(() => __store.snowForce)) === 'on');
  check('Taste 0 öffnet keinen Sender', (await r.ev(() => __opened.length)) === 0);
  await r.clock.runFor(10 * 12000 + 500); await r.waitForTimeout(3200); await r.clock.runFor(3000);
  check('Schneemann steht auf der vollen Decke', await r.ev(() => {
    const c = document.getElementById('snowman'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
    return c.classList.contains('up') && n > 10000;
  }));
  await r.waitForTimeout(3200);
  check('daneben ein Rentier mit rotem Schal', await r.ev(() => {
    const c = document.getElementById('reindeer');
    if (!c || !c.classList.contains('up')) return false;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0, red = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { n++; if (d[i] > 180 && d[i + 1] < 80 && d[i + 2] < 80) red++; }
    return n > 10000 && red > 500;
  }));
  await r.key('1'); await r.key('0');
  check('„1“ und „0“ bleiben Sender 10', (await r.ev(() => document.getElementById('numpad').textContent)) === '10');
  await r.key('Escape'); await r.key('0');
  check('Taste 0 schaltet wieder aus', await r.ev(() => !document.body.classList.contains('snow') && !document.getElementById('snowman').classList.contains('up') && !document.getElementById('reindeer').classList.contains('up')));
  check('keine Fehler', !r.errors.length, r.errors);
  await r.close();
  const z = await launch(b, { store: { snow: 'off', snowForce: 'on' } });
  check('Schnee-Taste bleibt nach Neustart gemerkt', await z.ev(() => document.body.classList.contains('snow')));
  await z.close();
}

// Bildschirmschoner „Lichtspiel Seide“: dieselben Regeln, die Glasshouse beim Einlesen prüft
// (scripts/check-screensavers.py, SCREENSAVER-DESIGN.md), dazu den Shader mit WebGL übersetzen.
async function screensaver(b) {
  console.log('Bildschirmschoner Lichtspiel Seide');
  const fsys = require('fs'), dir = path.join(__dirname, '..', 'screensaver', 'lichtspiel-seide');
  const name = path.basename(dir), m = JSON.parse(fsys.readFileSync(path.join(dir, 'saver.json'), 'utf8'));
  const qml = fsys.readFileSync(path.join(dir, 'main.qml'), 'utf8');
  check('Ordnername nach Glasshouse-Regeln', /^[a-z0-9][a-z0-9-]{0,31}$/.test(name));
  check('saver.json: Format 1, Version, Name und Beschreibung auf Englisch, kein id', m.manifest === 1 && typeof m.version === 'string' && m.name.en && m.description.en && !('id' in m));
  const known = { level: '__TVWEB_LEVEL__', choice: '__TVWEB_CHOICE__' };
  check('nur bekannte uses, jeder Platzhalter angemeldet', m.uses.every((u) => known[u]) && (qml.match(/__TVWEB_[A-Z0-9_]+__/g) || []).every((ph) => m.uses.some((u) => known[u] === ph)));
  check('Farbwahl: Standard vorhanden, Werte nur aus erlaubten Zeichen', m.choices.options.some((o) => o.id === m.choices.default) && m.choices.options.every((o) => /^[A-Za-z0-9.=&_-]+$/.test(o.value)));
  const bare = qml.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  check('QML: QtQuick 2.4, Klammern ausgeglichen', /^import QtQuick 2\.4$/m.test(qml) && (bare.match(/{/g) || []).length === (bare.match(/}/g) || []).length);
  check('ZIP-Größe: unter 200 Dateien und 5 MB', fsys.readdirSync(dir).length < 200 && fsys.readdirSync(dir).reduce((n, f) => n + fsys.statSync(path.join(dir, f)).size, 0) < 5e6);
  const fsrc = qml.match(/fragmentShader: "([\s\S]*?)"\r?\n/)[1];
  const p = await b.newPage();
  const res = await p.evaluate((src) => {
    const gl = document.createElement('canvas').getContext('webgl');
    const sh = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? 'ok' : gl.getShaderInfoLog(sh);
  }, fsrc);
  check('Seiden-Shader lässt sich übersetzen (OpenGL ES 2)', res === 'ok', res);
  await p.close();
}

(async () => {
  const b = await chromium.launch();
  try {
    const all = [start, navigation, home, homeMenu, senderlogos, favourites, numbers, reorder, saverNight, pixel, launching, cards, screensaver];
    const only = process.env.ONLY;
    for (const t of all) if (!only || t.name === only) await t(b);
    if (process.argv.indexOf('--perf') !== -1) await perf(b);
  } finally {
    await b.close();
  }
  console.log(failed ? '\n' + failed + ' Prüfung(en) fehlgeschlagen' : '\nAlle Prüfungen bestanden');
  process.exit(failed ? 1 : 0);
})();
