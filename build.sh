#!/bin/sh
# Packt den Launcher als ZIP (Deflate) zum Hochladen unter Home → Custom.
set -e
cd "$(dirname "$0")"
mkdir -p dist
rm -f dist/unser-launcher.zip
zip -X -r dist/unser-launcher.zip index.html style.css launcher.js launcher.json appinfo.json images fonts
sha256sum dist/unser-launcher.zip
