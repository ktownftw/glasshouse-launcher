/*
 * Live-Demo im Browser: läuft nach tests/mock.js (nachgebautes Glasshouse mit
 * Beispieldaten) und tut so, als würde eine App starten.
 */
(function () {
  if (!window.__store.background) window.__store.background = 'wellen';
  var G = window.Glasshouse;
  var cover = document.createElement('div');
  cover.style.cssText = 'position:fixed;inset:0;z-index:99;display:none;align-items:center;justify-content:center;' +
    'background:#000;color:#fff;font:500 3.2vh Inter,sans-serif;text-align:center';
  var banner = document.createElement('div');
  banner.style.cssText = 'position:fixed;left:50%;bottom:1.2vh;transform:translateX(-50%);z-index:98;padding:.8vh 1.6vh;' +
    'border-radius:99px;background:rgba(0,0,0,.55);color:rgba(255,255,255,.8);font:400 1.7vh Inter,sans-serif;white-space:nowrap';
  banner.textContent = 'Demo · Pfeiltasten · Enter öffnet · Enter lang halten: sortieren bzw. Favorit · Esc zurück · 0: Schnee';
  document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(cover); document.body.appendChild(banner); });

  function pretend(text) {
    setTimeout(function () {
      cover.textContent = text;
      cover.style.display = 'flex';
      if (window.__gh.cov) window.__gh.cov(true);
      setTimeout(function () {
        cover.style.display = 'none';
        if (window.__gh.cov) window.__gh.cov(false);
      }, 2200);
    }, 900);
  }
  var open = G.open;
  G.open = function (kind, id, cb) {
    open(kind, id, cb);
    pretend(kind === 'app' ? 'Hier würde jetzt die App starten.' : kind === 'channel' ? 'Hier würde der Sender laufen.' : 'Hier würde der Eingang erscheinen.');
  };
  G.lgHome = function (cb) { pretend('Hier käme LG Home.'); if (cb) cb(null); };
})();
