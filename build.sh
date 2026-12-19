#!/bin/sh
# Packt den Launcher als ZIP (Deflate) zum Hochladen unter Home → Custom,
# und den Bildschirmschoner „Lichtspiel Seide“ (Dateien direkt im ZIP).
set -e
cd "$(dirname "$0")"
mkdir -p dist
rm -f dist/lichtspiel.zip dist/lichtspiel-seide.zip
zip -X -r dist/lichtspiel.zip index.html style.css launcher.js launcher.json appinfo.json images fonts
(cd screensaver/lichtspiel-seide && zip -X -r ../../dist/lichtspiel-seide.zip .)
sha256sum dist/lichtspiel.zip dist/lichtspiel-seide.zip
