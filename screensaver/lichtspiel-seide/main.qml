/*
 * Lichtspiel Seide – Bildschirmschoner für Glasshouse.
 *
 * Die Seidenwellen aus dem Lichtspiel-Launcher als eigener Bildschirmschoner:
 * langsame Stofffalten im Dunkeln, die ein wanderndes Licht streift. Das Licht
 * zieht über Minuten über den ganzen Bildschirm, die Farben wechseln langsam
 * (oder bleiben bei einer gewählten Farbe), und jeder Start beginnt an einer
 * anderen Stelle – so wird kein Teil des Bildschirms öfter hell als ein anderer.
 *
 * Ein Fragment-Shader zeichnet in eine 640x360-Textur, 30-mal pro Sekunde, die
 * auf den Bildschirm gestreckt wird: Der Stoff ist weich, die kleinere Auflösung
 * fällt nicht auf. Aufbau nach Glasshouses eigenem Schoner „Veils“ (MIT).
 *
 * Die Faltenfunktion W() und die Beleuchtung stammen aus Silk
 * (github.com/alharethh/glasshouse-silk, MIT-Lizenz, Copyright (c) alharethh).
 */
import QtQuick 2.4
import Eos.Window 0.1

WebOSWindow {
    id: win

    width: 1920
    height: 1080

    windowType: "_WEBOS_WINDOW_TYPE_SCREENSAVER"
    appId: "com.webos.app.screensaver"
    title: "Screen Saver"
    visible: true
    color: "black"

    // Gedimmt oder hell; Farbwahl aus dem Dashboard. Beides setzt Glasshouse ein.
    property int level: __TVWEB_LEVEL__
    property string choice: "__TVWEB_CHOICE__"

    property double last: 0

    // Farben als Grundton (RGB 0–255); daraus wie im Launcher Glanz- und Schattenfarbe.
    property var palettes: ({
        "seide": [222, 232, 250],
        "abendrot": [255, 112, 82],
        "polarlicht": [80, 232, 170],
        "tiefsee": [64, 150, 255],
        "bernstein": [255, 182, 64],
        "amethyst": [192, 112, 255]
    })
    property var cycle: ["tiefsee", "amethyst", "abendrot", "bernstein", "polarlicht", "seide"]

    function lift(c) {
        var m = Math.max(c[0], c[1], c[2], 1);
        return [Math.min(1, c[0] / m * 0.9 + 0.06), Math.min(1, c[1] / m * 0.9 + 0.06), Math.min(1, c[2] / m * 0.9 + 0.06)];
    }
    function shade(c) {
        return [c[0] * 0.55 + c[2] * 0.12, c[1] * 0.55 + c[0] * 0.06, c[2] * 0.6 + c[0] * 0.1];
    }
    function mixc(a, b, k) {
        return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }

    // Farbe zur Zeit t: fest gewählt, oder alle 90 s weich zur nächsten.
    function colourAt(t) {
        var fixed = palettes[choice];
        var base;
        if (fixed && choice !== "wechselnd") {
            base = fixed;
        } else {
            var span = 90, i = Math.floor(t / span), f = (t % span) / span;
            var k = f < 0.7 ? 0 : (f - 0.7) / 0.3;
            k = k * k * (3 - 2 * k);
            base = mixc(palettes[cycle[i % cycle.length]], palettes[cycle[(i + 1) % cycle.length]], k);
        }
        var one = lift(base), two = shade(one);
        silk.one = Qt.vector3d(one[0], one[1], one[2]);
        silk.two = Qt.vector3d(two[0], two[1], two[2]);
    }

    // Jeder Start an einer anderen Stelle im Ablauf.
    function startTime() {
        return (Date.now() / 1000 + Math.random() * 3600) % 3600;
    }

    ShaderEffect {
        id: silk
        width: win.width
        height: win.height
        property real t: 0
        // Das Licht wandert über Minuten über den ganzen Bildschirm.
        property real lx: 0.889 + 0.62 * Math.sin(t * 0.013) + 0.2 * Math.sin(t * 0.037 + 1.3)
        property real ly: 0.48 + 0.26 * Math.sin(t * 0.019 + 2.1) + 0.08 * Math.sin(t * 0.051)
        property real gain: win.level > 0 ? 1.0 : 0.6
        property vector3d one: Qt.vector3d(0.87, 0.91, 0.98)
        property vector3d two: Qt.vector3d(0.37, 0.45, 0.6)
        fragmentShader: "
            uniform lowp float qt_Opacity;
            uniform highp float t;
            uniform highp float lx;
            uniform highp float ly;
            uniform highp float gain;
            uniform mediump vec3 one;
            uniform mediump vec3 two;
            varying highp vec2 qt_TexCoord0;
            highp vec3 W(highp vec3 u) {
                highp float x = fract(u.x * 0.15915494 + 0.25) - 0.5, k = abs(x) * 2.0, m = k * (1.0 - k);
                return vec3(1.0 - 2.0 * k * (k + 2.0 * m), (x < 0.0 ? 3.8197186 : -3.8197186) * m * u.yz);
            }
            highp vec3 T(highp float s) { return vec3(t * s, 0.0, 0.0); }
            void main() {
                // x in Bildschirmhöhen (1.78 breit), y von oben nach unten.
                highp vec2 p = vec2(qt_TexCoord0.x * 1.7778, qt_TexCoord0.y);
                highp vec3 a = vec3(dot(p, vec2(0.95, -0.31)), 0.95, -0.31), b = vec3(dot(p, vec2(0.465, 1.425)), 0.465, 1.425);
                b += 0.3 * W(a * 2.1 + T(0.18)) + 0.15 * W(a * 3.9 - b * 1.1 - T(0.14));
                a += 0.24 * W(b * 1.5 + T(0.12));
                b += 0.085 * W(a * 5.1 + b * 2.3 + T(0.17));
                highp vec3 q = b * 4.1 + 0.6 * W(a * 1.5 + T(0.09));
                highp vec3 h = 0.46 * W(q) + 0.26 * W(q * 1.9 + a * 1.7 + 1.2 * W(a * 1.2 - T(0.1))) + 0.11 * W(q * 3.7 - a * 2.9 + T(0.15)) + 0.032 * W(q * 8.3 + a * 4.6 - T(0.17));
                highp vec3 n = normalize(vec3(-h.yz * 0.2, 1.0));
                highp vec3 l = normalize(vec3((lx - p.x) * 0.62, -0.7, 0.62)), v = normalize(l + vec3(0.0, 0.0, 1.0));
                mediump float d = max(dot(n, l), 0.0), s = max(dot(n, v), 0.0), s2 = s * s, s4 = s2 * s2, s8 = s4 * s4, s16 = s8 * s8;
                mediump float under = max(dot(n, normalize(vec3(-0.35, 0.8, 0.42))), 0.0);
                under *= under;
                mediump float deep = 0.3 + 0.7 * smoothstep(-0.75, 0.55, h.x);
                mediump float I = (0.014 + 0.11 * d * d * d + 0.42 * s8 * s4) * deep, G = 0.17 * s16 * s16 * s16 * deep;
                highp vec2 c = (p - vec2(lx, ly)) * vec2(0.8, 1.05);
                mediump float reach = exp(-dot(c, c) * 1.4) * 1.22;
                mediump vec3 col = mix(two, one, smoothstep(0.1, 0.7, s4)) * I + two * under * under * 0.36 * deep + mix(vec3(1.0), one, 0.62) * G;
                col *= reach * gain;
                // Leichtes Rauschen gegen Stufen in den langsamen Verläufen (wie in Silk).
                highp float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
                gl_FragColor = vec4(1.0 - exp(-col * 1.55) + dither / 255.0, 1.0) * qt_Opacity;
            }"
    }

    ShaderEffectSource {
        id: frame
        sourceItem: silk
        hideSource: true
        live: false
        smooth: true
        textureSize: Qt.size(640, 360)
    }

    // Der Stoff, auf den Bildschirm gestreckt.
    ShaderEffect {
        anchors.fill: parent
        property variant source: frame
    }

    // 30 Bilder pro Sekunde; die Farbe wird nur jede Sekunde neu berechnet.
    property int tick: 0
    Timer {
        interval: 33; running: true; repeat: true
        onTriggered: {
            var now = Date.now();
            var dt = win.last ? Math.min((now - win.last) / 1000, 0.1) : 0.033;
            win.last = now;
            silk.t += dt;
            win.tick = (win.tick + 1) % 30;
            if (win.tick === 0) colourAt(silk.t);
            frame.scheduleUpdate();
        }
    }

    Component.onCompleted: {
        silk.t = startTime();
        colourAt(silk.t);
    }
}
