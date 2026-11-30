#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

/**
 * The Android app's icons and launch screen (android/app/src/main/res) and
 * its Google Play images (android/store), with the brand of public/logo.svg:
 * the white mark on violet. Drawn as SVG and turned into PNG with
 * rsvg-convert (as SúperBiblia's scripts/build-android-icons.mjs).
 *
 *   - ic_launcher / ic_launcher_round: the classic icon (Android 7).
 *   - ic_launcher_foreground + violet background: the adaptive icon
 *     (Android 8+), the mark inside the safe zone (the central 66 dp of 108);
 *     the same layer is the monochrome one Android 13 tints with the
 *     wallpaper (mipmap-anydpi-v26/ic_launcher.xml).
 *   - splash.png in each drawable*: the launch screen before Android 12,
 *     the icon on the dark brand colour (from 12 on, values/styles.xml).
 *   - android/store/icon-512.png: Google Play's icon (square, opaque).
 *     The feature graphic is android/store/feature-graphic.html, taken
 *     with Chrome (it needs the brand's fonts).
 *
 * Use: node scripts/build-android-icons.mjs  (needs rsvg-convert)
 */
const VIOLET = "#715DE3";
const DARK = "#17142B";
// The mark of public/logo.svg, on its 64-unit canvas.
const MARK = `<g transform="translate(9.6 9.6) scale(.7)"><g transform="translate(5 -0.4)"><path d="M21 48 32 12 43 48" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M23.6 34.5h16.8" fill="none" stroke="#fff" stroke-width="7"/><ellipse cx="15.2" cy="50.5" rx="7.6" ry="5.6" transform="rotate(-24 15.2 50.5)" fill="#fff"/><ellipse cx="37.4" cy="50.5" rx="7.6" ry="5.6" transform="rotate(-24 37.4 50.5)" fill="#fff"/></g></g>`;

const RES = path.resolve("android/app/src/main/res");
const STORE = path.resolve("android/store");
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

/** The mark as logo.svg draws it, its 64 units spread over `size` px centred at (cx, cy). */
function mark(size, cx, cy) {
  const s = size / 64;
  return `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${s})">${MARK}</g>`;
}

function svg(width, height, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}

function render(svgText, file) {
  execFileSync("rsvg-convert", ["-o", file], { input: svgText });
}

function pngSize(file) {
  const out = execFileSync("file", [file]).toString();
  const m = out.match(/(\d+) x (\d+)/);
  return m
    ? [Number(m[1]), Number(m[2])]
    : null;
}

for (const [density, factor] of Object.entries(DENSITIES)) {
  const dir = path.join(RES, `mipmap-${density}`);
  const legacy = Math.round(48 * factor);
  const h = legacy / 2;
  render(svg(legacy, legacy, `<rect width="${legacy}" height="${legacy}" rx="${legacy * 0.234}" fill="${VIOLET}"/>${mark(legacy, h, h)}`), path.join(dir, "ic_launcher.png"));
  render(svg(legacy, legacy, `<circle cx="${h}" cy="${h}" r="${h}" fill="${VIOLET}"/>${mark(legacy * 0.96, h, h)}`), path.join(dir, "ic_launcher_round.png"));
  // 108 dp, the mark about 37 dp wide: well inside the 66 dp safe circle,
  // with the air of the system's own icons.
  const adaptive = Math.round(108 * factor);
  render(svg(adaptive, adaptive, mark(adaptive * 0.72, adaptive / 2, adaptive / 2)), path.join(dir, "ic_launcher_foreground.png"));
}

writeFileSync(path.join(RES, "values/ic_launcher_background.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${VIOLET}</color>\n    <color name="splash_background">${DARK}</color>\n</resources>\n`);

const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
writeFileSync(path.join(RES, "mipmap-anydpi-v26/ic_launcher.xml"), adaptiveXml);
writeFileSync(path.join(RES, "mipmap-anydpi-v26/ic_launcher_round.xml"), adaptiveXml);

// Launch screen before Android 12: the round icon on the dark brand colour.
for (const dir of readdirSync(RES).filter(d => d.startsWith("drawable"))) {
  const file = path.join(RES, dir, "splash.png");
  let size = null;
  try {
    size = pngSize(file);
  }
  catch {}
  if (!size)
    continue;
  const [w, h] = size;
  const d = Math.min(w, h) * 0.3;
  render(svg(w, h, `<rect width="${w}" height="${h}" fill="${DARK}"/><circle cx="${w / 2}" cy="${h / 2}" r="${d / 2}" fill="${VIOLET}"/>${mark(d * 0.96, w / 2, h / 2)}`), file);
}

mkdirSync(STORE, { recursive: true });
render(svg(512, 512, `<rect width="512" height="512" fill="${VIOLET}"/>${mark(512, 256, 256)}`), path.join(STORE, "icon-512.png"));

console.log("[android-icons] icons and launch screens in", path.relative(process.cwd(), RES), "and", path.relative(process.cwd(), STORE));
