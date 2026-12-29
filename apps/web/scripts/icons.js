// Draws the GetDone logo (docs/ui.md#产品图标) and writes every icon made from it: the web's, Android's,
// iOS's, HarmonyOS's and the desktop app's. Run from apps/web with `node scripts/icons.js` after changing
// the logo; it needs rsvg-convert (librsvg).
//
// The logo is a Fluent-style white tile: a white rounded square with a soft drop shadow and a light rim,
// holding a blue-to-cyan gradient G with a lengthened crossbar, and a teal-to-mint gradient check. Every
// shape is a path (the G's ring is a single arc), so the same drawing serves SVG and Android's vector
// drawables, which have no circles, dashes or masks.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ANDROID = "../android/app/src/main/res";
const DESKTOP = "../desktop/src-tauri/icons";
const IOS = "../ios/App/App/Assets.xcassets";
const HARMONY = "../harmony";

// ---------- the drawing, on a 1024 tile ----------

const WHITE = "#FFFFFF";

// The glyph in the tile's 1024 coordinates: the G's ring (an arc open at the top right and a short round
// tip), its crossbar reaching out to the right, and the check inside.
const G_ARC = "M 631.00 305.89 A 238 238 0 1 0 746.38 553.33";
const G_TIP = "M 631.00 305.89 A 238 238 0 0 1 688.87 352.75";
const G_BAR = "M 640 558 L 752.64 558";
const CHECK = "M 421 511 L 498 570 L 631 452";

/** The shapes, back to front. `paint` picks the G's or the check's colours; `part` names those the
 * launch screen draws (the G appears first, then the check is drawn). */
const SHAPES = [
  { d: G_ARC, stroke: 104, cap: "butt", paint: "g", part: "g" },
  { d: G_TIP, stroke: 104, cap: "round", paint: "g", part: "g" },
  { d: G_BAR, stroke: 90, cap: "round", paint: "g", part: "g" },
  { d: CHECK, stroke: 86, cap: "round", paint: "check", part: "check" },
];
const START_SHAPES = SHAPES.filter((s) => s.part === "g");

const f = (n) => +n.toFixed(2);
const place = ({ k, dx, dy }, body) => `<g transform="translate(${f(dx)} ${f(dy)}) scale(${+k.toPrecision(5)})">${body}</g>`;

// The tile, the rim and the glyph's shadows, shared by the app icon and the launch screen's.
const RIM_LIGHT = [[0, "#FFFFFF", 0.95], [0.5, "#FFFFFF", 0.2], [1, "#3E8BFF", 0.25]];

/** The app's own icon: white tile, the G's blue-to-cyan gradient and the check's teal-to-mint one. */
const BRAND = {
  tile: [WHITE, WHITE],
  rim: RIM_LIGHT,
  g: { stops: [[0, "#23B2FF"], [0.42, "#0E86FE"], [0.78, "#0A60F4"], [1, "#0A4EE6"]], x1: 790, y1: 380, x2: 330, y2: 800 },
  check: { stops: [[0, "#0BC9DA"], [0.5, "#10D6CD"], [1, "#22E3B5"]], x1: 430, y1: 560, x2: 640, y2: 470 },
  solid: { g: "#0E86FE", check: "#10D6CD" },
  glyphShadow: { color: "#0A4FC4", opacity: 0.28 },
  tileShadow: { color: "#0B3E86", opacity: 0.3 },
};

/** The app's own icon: the logo above. */
const APP = BRAND;

/** The glyph in one colour: the menu bar's template image, the notification icon and themed icons. */
const MONO = { g: { color: WHITE }, check: { color: WHITE, opacity: 0.85 }, solid: { g: WHITE, check: WHITE } };

/** The glyph's extent on the 1024 tile: the G's ring and its bar, and the check inside. */
const BOX = { left: 222, top: 222, right: 802, bottom: 802 };

/** Scale and offset that centre the glyph in a square of `size` with `pad` around it. */
function fit(size, pad) {
  const w = BOX.right - BOX.left, h = BOX.bottom - BOX.top;
  const k = (size - 2 * pad) / Math.max(w, h);
  return { k, dx: (size - w * k) / 2 - BOX.left * k, dy: (size - h * k) / 2 - BOX.top * k };
}

// ---------- SVG ----------

const svgDoc = (size, body, view = `0 0 ${size} ${size}`) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${view}">${body}</svg>\n`;

/** The tile's, the glyph's and the shadows' paint, on the ids the bodies refer to. */
function defs(icon, { tileShadow = true, glyphShadow = true } = {}) {
  const paint = (id, p) =>
    p.stops
      ? `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}">${p.stops
          .map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`)
          .join("")}</linearGradient>`
      : "";
  return [
    `<linearGradient id="tileFill" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="${icon.tile[0]}"/><stop offset="0.5" stop-color="${icon.tile[0]}"/><stop offset="1" stop-color="${icon.tile[1]}"/></linearGradient>`,
    `<linearGradient id="rim" x1="0" y1="0" x2="0" y2="1">${icon.rim.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</linearGradient>`,
    paint("gFill", icon.g),
    paint("checkFill", icon.check),
    tileShadow &&
      `<filter id="tileShadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="${icon.tileShadow.color}" flood-opacity="${icon.tileShadow.opacity}"/></filter>`,
    glyphShadow &&
      // Fixed canvas region: a percentage region tied to a scaled element's bounding box gets recomputed
      // on the first frame and clips the drop shadow along a straight line (docs/ui.md#启动画面).
      // LaunchSvg avoids filters altogether and draws layered vector outlines instead.
      `<filter id="glyphShadow" filterUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="${icon.glyphShadow.color}" flood-opacity="${icon.glyphShadow.opacity}"/></filter>`,
  ]
    .filter(Boolean)
    .join("");
}

/** The glyph's paths in `icon`'s colours, every one stroked. */
function shapesSvg(icon, shapes = SHAPES, more = () => []) {
  return shapes
    .map((s) => {
      const p = s.paint === "g" ? icon.g : icon.check;
      const attrs = [
        `d="${s.d}"`,
        `fill="none"`,
        `stroke="${p.stops ? `url(#${s.paint === "g" ? "gFill" : "checkFill"})` : p.color}"`,
        `stroke-width="${s.stroke}"`,
        `stroke-linecap="${s.cap}"`,
        `stroke-linejoin="round"`,
      ];
      if (p.opacity !== undefined && p.opacity < 1) attrs.push(`stroke-opacity="${p.opacity}"`);
      return `<path ${[...attrs, ...more(s)].join(" ")}/>`;
    })
    .join("");
}

/** The tile with the glyph, as the app icon is drawn: the rounded tile (64 in from the edge, radius 216)
 * with its shadow and rim; the full square where the system rounds it; or flattened on white for the web's
 * PNGs. */
function tileSvg({ round = true, shadow = true, flat = false, inset = 64, radius = 216 } = {}) {
  const parts = [];
  if (flat) parts.push(`<rect width="1024" height="1024" fill="#FFFFFF"/>`);
  parts.push(`<defs>${defs(APP, { tileShadow: shadow })}</defs>`);
  if (round) {
    const size = 1024 - 2 * inset;
    const k = size / 896;
    parts.push(
      `<rect x="${inset}" y="${inset}" width="${size}" height="${size}" rx="${radius}" fill="url(#tileFill)"${shadow ? ` filter="url(#tileShadow)"` : ""}/>`,
      `<rect x="${inset + 3}" y="${inset + 3}" width="${size - 6}" height="${size - 6}" rx="${radius - 3}" fill="none" stroke="url(#rim)" stroke-width="5"/>`,
      k === 1
        ? `<g filter="url(#glyphShadow)" fill="none">${shapesSvg(APP)}</g>`
        : place({ k, dx: 512 - 512 * k, dy: 512 - 512 * k }, `<g filter="url(#glyphShadow)" fill="none">${shapesSvg(APP)}</g>`),
    );
  } else {
    // A full square, the glyph a little larger as the system rounds the corners off.
    parts.push(
      `<rect width="1024" height="1024" fill="url(#tileFill)"/>`,
      place({ k: 1.142857, dx: 512 - 512 * 1.142857, dy: 512 - 512 * 1.142857 }, `<g filter="url(#glyphShadow)" fill="none">${shapesSvg(APP)}</g>`),
    );
  }
  return svgDoc(1024, parts.join(""));
}

/** The icon as the update notice shows it, small: the same tile and glyph without the drop shadows,
 * which blur the edges at that size, and with a firmer rim that keeps the white tile a shape on a light
 * dialog (docs/design/updates.md#版本提示). */
function noticeSvg() {
  const body = `<defs>${defs(APP, { tileShadow: false, glyphShadow: false })}</defs><rect x="64" y="64" width="896" height="896" rx="216" fill="url(#tileFill)" stroke="#C6E1FF" stroke-width="16"/><g fill="none">${shapesSvg(APP)}</g>`;
  return svgDoc(1024, body);
}

/** The launch screen's tile, as the system shows it: the tile fills the view, only the G (the check is
 * drawn by the page's animation). */
function startSvg() {
  const body = `<defs>${defs(APP, { tileShadow: false })}</defs><rect x="64" y="64" width="896" height="896" rx="216" fill="url(#tileFill)"/><rect x="67" y="67" width="890" height="890" rx="213" fill="none" stroke="url(#rim)" stroke-width="5"/><g filter="url(#glyphShadow)" fill="none">${shapesSvg(APP, START_SHAPES)}</g>`;
  return svgDoc(1024, body, "64 64 896 896");
}

/** A soft shadow made of six offset outline layers instead of an SVG filter: the launch screen scales
 * the G, and a mobile WebView clips a filter's shadow along a straight line on its first frame
 * (docs/ui.md#启动画面). The check's layers carry `l-check` so they draw with the check. */
const SHADOW_LAYERS = [[44, 0.012], [34, 0.016], [25, 0.021], [17, 0.025], [10, 0.026], [4, 0.026]];
function shadowSvg(shapes = SHAPES, more = () => []) {
  return shapes
    .flatMap((s) =>
      SHADOW_LAYERS.map(
        ([dw, opacity]) =>
          `<path d="${s.d}" fill="none" stroke="${BRAND.glyphShadow.color}" stroke-opacity="${opacity}" stroke-width="${s.stroke + dw}" stroke-linecap="round" stroke-linejoin="round"${more(s).length ? ` ${more(s).join(" ")}` : ""} transform="translate(0 10)"/>`,
      ),
    )
    .join("");
}

/** The page's launch screen, its parts named for index.html to animate them: the G contracts once, then
 * grows back as the check is drawn. Same viewBox, tile, rim and glyph as `startSvg()` so the system's
 * launch icon hands over to it without shifting or scaling (docs/ui.md#启动画面). */
function launchSvg() {
  const check = SHAPES.filter((s) => s.part === "check");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="64 64 896 896" aria-hidden="true"><defs>${defs(APP, { tileShadow: false, glyphShadow: false })}</defs><rect x="64" y="64" width="896" height="896" rx="216" fill="url(#tileFill)"/><rect x="67" y="67" width="890" height="890" rx="213" fill="none" stroke="url(#rim)" stroke-width="5"/><g fill="none"><g class="l-g" style="transform-origin:512px 512px">${shadowSvg(START_SHAPES)}${shapesSvg(APP, START_SHAPES)}</g>${shadowSvg(check, () => ['class="l-check"'])}${shapesSvg(APP, check, () => ['class="l-check"'])}</g></svg>\n`;
}

/** The glyph alone in one colour, fitted to a square of `size` with `pad` around it. */
const glyphSvg = (size, pad, colour) =>
  svgDoc(size, place(fit(size, pad), shapesSvg({ g: { color: colour }, check: { color: colour } })));

// ---------- Android vector drawables ----------

/** The rounded tile in the 1024 of the glyph's group, in the gradient `[from, to]`. */
const roundTile = ([from, to]) => `        <path android:pathData="M280,64H744A216,216 0 0 1 960,280V744A216,216 0 0 1 744,960H280A216,216 0 0 1 64,744V280A216,216 0 0 1 280,64Z">
            <aapt:attr name="android:fillColor">
                <gradient
                    android:type="linear"
                    android:startX="64"
                    android:startY="64"
                    android:endX="960"
                    android:endY="960">
                    <item android:offset="0" android:color="${from}" />
                    <item android:offset="1" android:color="${to}" />
                </gradient>
            </aapt:attr>
        </path>`;

/** The glyph, or `shapes`, as a vector drawable `dp` square, placed by `k`, `dx` and `dy`, in the icon's
 * solid colours (gradients are SVG's; vector drawables take the middle colour); on its rounded `tile`,
 * should it have one. */
function vector(dp, { k, dx, dy }, icon, { shapes = SHAPES, tile } = {}) {
  const paths = shapes.map((s) => {
    const p = s.paint === "g" ? icon.g : icon.check;
    const alpha = p.opacity ?? 1;
    const attrs = [
      `android:pathData="${s.d}"`,
      `android:strokeColor="${icon.solid[s.paint]}"`,
      `android:strokeWidth="${s.stroke}"`,
      `android:strokeLineCap="${s.cap}"`,
      `android:strokeLineJoin="round"`,
    ];
    if (alpha < 1) attrs.push(`android:strokeAlpha="${alpha}"`);
    return `        <path\n            ${attrs.join("\n            ")} />`;
  });
  return `<vector xmlns:android="http://schemas.android.com/apk/res/android"${tile ? `\n    xmlns:aapt="http://schemas.android.com/aapt"` : ""}
    android:width="${dp}dp"
    android:height="${dp}dp"
    android:viewportWidth="${dp}"
    android:viewportHeight="${dp}">
    <group android:translateX="${f(dx)}" android:translateY="${f(dy)}" android:scaleX="${+k.toPrecision(5)}" android:scaleY="${+k.toPrecision(5)}">
${[...(tile ? [roundTile(tile)] : []), ...paths].join("\n")}
    </group>
</vector>`;
}

// An adaptive icon is 108dp; the foreground's 1024 drawing is scaled as the Fluent pack's (0.761905) and
// centred, so the glyph keeps the same margin in the 72dp a launcher shows.
const FG_K = (108 / 1024) * 0.761905;
const FG_D = (108 - 1024 * FG_K) / 2;
const ADAPTIVE = { k: FG_K, dx: FG_D, dy: FG_D };

/** An adaptive icon's tile, its gradient across the middle 72dp. */
const tileVector = ([from, to]) => `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:type="linear"
                android:startX="18"
                android:startY="18"
                android:endX="90"
                android:endY="90">
                <item android:offset="0" android:color="${from}" />
                <item android:offset="1" android:color="${to}" />
            </gradient>
        </aapt:attr>
    </path>
</vector>`;

/** A resource file, saying what it is and where it comes from. */
const xml = (what, body) => `<?xml version="1.0" encoding="utf-8"?>
<!-- ${what} Written by apps/web/scripts/icons.js; change the drawing there. -->
${body}
`;

// ---------- writing ----------

const tmp = mkdtempSync(join(tmpdir(), "getdone-icons-"));
const png = (svg, size, out) => {
  const src = join(tmp, "in.svg");
  writeFileSync(src, svg);
  execFileSync("rsvg-convert", ["-w", String(size), "-h", String(size), "-o", out, src]);
};
/** An .ico of PNGs in `sizes`, each drawn by `draw`. */
function icoFile(sizes, draw) {
  const images = sizes.map((s) => {
    const out = join(tmp, `${s}.png`);
    png(draw(), s, out);
    return readFileSync(out);
  });
  const ico = Buffer.alloc(6 + 16 * sizes.length);
  ico.writeUInt16LE(1, 2); // an icon
  ico.writeUInt16LE(sizes.length, 4);
  let offset = ico.length;
  sizes.forEach((s, i) => {
    const entry = 6 + 16 * i;
    ico.writeUInt8(s % 256, entry); // width and height, 0 for 256
    ico.writeUInt8(s % 256, entry + 1);
    ico.writeUInt16LE(1, entry + 4); // colour planes
    ico.writeUInt16LE(32, entry + 6); // bits per pixel
    ico.writeUInt32LE(images[i].length, entry + 8);
    ico.writeUInt32LE(offset, entry + 12);
    offset += images[i].length;
  });
  return Buffer.concat([ico, ...images]);
}

/** An .icns of PNGs for macOS: the sizes it asks for, each a chunk (`icns` format, no iconutil needed). */
function writeIcns(out, draw) {
  const chunks = [
    ["icp4", 16],
    ["icp5", 32],
    ["icp6", 64],
    ["ic07", 128],
    ["ic08", 256],
    ["ic09", 512],
    ["ic10", 1024],
    ["ic11", 32],
    ["ic12", 64],
    ["ic13", 256],
    ["ic14", 512],
  ].map(([type, size]) => {
    const file = join(tmp, `icns-${type}.png`);
    png(draw(), size, file);
    const data = readFileSync(file);
    const chunk = Buffer.alloc(8 + data.length);
    chunk.write(type, 0, 4, "ascii");
    chunk.writeUInt32BE(8 + data.length, 4);
    data.copy(chunk, 8);
    return chunk;
  });
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(8);
  head.write("icns", 0, 4, "ascii");
  head.writeUInt32BE(8 + body.length, 4);
  writeFileSync(out, Buffer.concat([head, body]));
}

// Web: the rounded tile for browsers and the manifest (flattened on white for the PNGs); a full square where
// the system rounds it. Plus the favicons.
const tile = tileSvg();
const square = tileSvg({ round: false, flat: true });
writeFileSync("public/icon.svg", tile);
writeFileSync("public/icon-notice.svg", noticeSvg());
writeFileSync("../site/public/icon.svg", tile);
png(square, 192, "public/icon-192.png");
png(square, 512, "public/icon-512.png");
png(square, 512, "public/icon-maskable-512.png");
png(square, 180, "public/apple-touch-icon.png");
// The favicons fill their square with the tile: the view is cropped to the tile's 896.
const favicon = tile.replace('width="1024" height="1024" viewBox="0 0 1024 1024"', 'width="1024" height="1024" viewBox="64 64 896 896"');
for (const s of [16, 32, 48]) png(favicon, s, `public/favicon-${s}x${s}.png`);
writeFileSync("public/favicon.ico", icoFile([16, 32, 48], () => favicon));

// Android: the adaptive icon's layers, its monochrome form for themed icons, and the status bar icon.
writeFileSync(`${ANDROID}/drawable/ic_launcher_background.xml`, xml("The app icon's tile.", tileVector([WHITE, WHITE])));
writeFileSync(`${ANDROID}/drawable/ic_launcher_foreground.xml`, xml("The app icon's glyph, in the middle 72dp a launcher shows.", vector(108, ADAPTIVE, BRAND)));
writeFileSync(`${ANDROID}/drawable/ic_launcher_monochrome.xml`, xml("The glyph in one colour, for themed icons.", vector(108, ADAPTIVE, MONO)));
// Android's quick add shortcut: one flat vector, not an adaptive icon. Some home screens (HyperOS among
// them) paint only the background of an adaptive-icon shortcut, leaving a blank white square; a single
// vector with the tile, the G's blue frame and the check's teal plus draws everywhere.
// The frame and plus stay inside the middle 72dp a launcher shows, so any icon mask leaves them visible.
const SHORTCUT_TILE = "M24,0 H84 A24,24 0 0 1 108,24 V84 A24,24 0 0 1 84,108 H24 A24,24 0 0 1 0,84 V24 A24,24 0 0 1 24,0 Z";
const SHORTCUT_FRAME = "M34,20 H74 A14,14 0 0 1 88,34 V74 A14,14 0 0 1 74,88 H34 A14,14 0 0 1 20,74 V34 A14,14 0 0 1 34,20 Z";
const SHORTCUT_PLUS = "M36,54 H72 M54,36 V72";
const shortcutVector = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="${SHORTCUT_TILE}" android:fillColor="${WHITE}" />
    <path android:pathData="${SHORTCUT_FRAME}" android:strokeColor="${BRAND.solid.g}" android:strokeWidth="8" android:strokeLineJoin="round" />
    <path android:pathData="${SHORTCUT_PLUS}" android:strokeColor="${BRAND.solid.check}" android:strokeWidth="9" android:strokeLineCap="round" android:strokeLineJoin="round" />
</vector>`;
writeFileSync(`${ANDROID}/drawable/ic_shortcut_add_quick.xml`, xml("The quick add shortcut's white tile, blue frame and teal plus.", shortcutVector));
writeFileSync(`${ANDROID}/drawable/ic_stat_getdone.xml`, xml("The notification icon: the glyph, white on transparent as Android wants.", vector(24, fit(24, 2), MONO)));
// The launch screen's icon is 288dp, of which the system shows a circle 192dp across: the tile fills 152dp.
const startK = 152 / 896;
const startAt = { k: startK, dx: 68 - 64 * startK, dy: 68 - 64 * startK };
writeFileSync(
  `${ANDROID}/drawable/launch_icon.xml`,
  xml("The launch screen's icon: the app icon before its check is drawn (docs/ui.md#启动画面).", vector(288, startAt, BRAND, { shapes: START_SHAPES, tile: BRAND.tile })),
);

// The page's launch screen, which goes on from the system's; index.html has it at its first paint.
writeFileSync("src/launch.svg", launchSvg());

// iOS: the full square, which the system rounds, in the one size Xcode makes the others from; and the launch
// screen's icon, at @2x and @3x.
png(square, 1024, `${IOS}/AppIcon.appiconset/AppIcon-512@2x.png`);
png(startSvg(), 152 * 2, `${IOS}/Splash.imageset/splash@2x.png`);
png(startSvg(), 152 * 3, `${IOS}/Splash.imageset/splash@3x.png`);

// HarmonyOS: the layered icon's white tile and transparent glyph, each the full square the system rounds (the
// glyph a little larger, as on iOS); and the launch window's icon (docs/harmonyos.md#结构).
png(svgDoc(1024, `<defs>${defs(APP, { tileShadow: false })}</defs><rect width="1024" height="1024" fill="url(#tileFill)"/>`), 1024, `${HARMONY}/AppScope/resources/base/media/background.png`);
png(
  svgDoc(1024, `<defs>${defs(APP, { tileShadow: false })}</defs>${place({ k: 1.142857, dx: 512 - 512 * 1.142857, dy: 512 - 512 * 1.142857 }, `<g filter="url(#glyphShadow)" fill="none">${shapesSvg(APP)}</g>`)}`),
  1024,
  `${HARMONY}/AppScope/resources/base/media/foreground.png`,
);
png(startSvg(), 152 * 3.5, `${HARMONY}/AppScope/resources/base/media/startIcon.png`);

// macOS: the tile inset further (100 in, radius 185) with its shadow, as macOS draws app icons, and a
// template image for the menu bar.
const mac = tileSvg({ inset: 100, radius: 185 });
png(mac, 32, `${DESKTOP}/32x32.png`);
png(mac, 128, `${DESKTOP}/128x128.png`);
png(mac, 256, `${DESKTOP}/128x128@2x.png`);
writeIcns(`${DESKTOP}/icon.icns`, () => mac);
png(glyphSvg(36, 2, "#000000"), 36, `${DESKTOP}/tray.png`);

// Windows: the tile in the sizes Windows asks for, in one .ico of PNGs; the tray shows it too.
const tileFlat = tileSvg({ flat: true });
writeFileSync(`${DESKTOP}/icon.ico`, icoFile([16, 24, 32, 48, 64, 256], () => tileFlat));

rmSync(tmp, { recursive: true });
