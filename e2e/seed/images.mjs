#!/usr/bin/env node
// Desenha as imagens de produto do seed com ImageMagick (`magick`) e envia ao
// Storage do Supabase LOCAL (bucket 'products', pasta seed/).
//
// Nada de fotos reais nem download: cada imagem é um gradiente pastel ou vinho,
// manchas de luz, a silhueta abstrata do produto com sombra e um rótulo
// discreto. Proporções variadas (1:1, 4:5, 3:4, 16:9, 1:2 e 300 px) vêm do
// images.json gerado pelo generate.mjs.
//
// Uso: node e2e/seed/images.mjs [--render-only]
// Env: LOCAL_SERVICE_ROLE_KEY (obrigatória para enviar), SEED_API_URL.

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = join(HERE, ".cache", "images");
const RENDER_VERSION = "v4";
const MAX_BYTES = 200 * 1024;
const API = process.env.SEED_API_URL ?? "http://127.0.0.1:54321";
const KEY = process.env.LOCAL_SERVICE_ROLE_KEY;
const renderOnly = process.argv.includes("--render-only");

if (API !== "http://127.0.0.1:54321") {
  console.error(`ERRO: este script só envia para o Supabase local (veio ${API}).`);
  process.exit(1);
}

const entries = JSON.parse(readFileSync(join(HERE, "images.json"), "utf8"));

const TONES = {
  blush: { bg: ["#fbe6ec", "#f2c3d1"], shape: "#d98aa5", detail: "#f7d7e1", ink: "#6b2340" },
  peach: { bg: ["#fdeee2", "#f5c9bb"], shape: "#e39a80", detail: "#fbe2d6", ink: "#6b2a2a" },
  lilac: { bg: ["#efe8fb", "#d5c6ef"], shape: "#9f86cf", detail: "#e7defa", ink: "#40295f" },
  cream: { bg: ["#fbf6ee", "#ecdccb"], shape: "#c7a487", detail: "#f6ebdf", ink: "#5a3b2a" },
  wine: { bg: ["#5a1a2d", "#923455"], shape: "#f1c3cf", detail: "#b8506f", ink: "#fbe9ee" },
};

const FONT_CANDIDATES = [
  "/usr/share/fonts/liberation-serif-fonts/LiberationSerif-Regular.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
  "/usr/share/fonts/dejavu-serif-fonts/DejaVuSerif.ttf",
];
const FONT = FONT_CANDIDATES.find((f) => existsSync(f));

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n) => n.toFixed(1);

// Cada forma devolve camadas MVG desenhadas em torno de (0,0), escala s.
function shapeLayers(shape, s, rot, c) {
  const P = (body) => `push graphic-context rotate ${rot} ${body} pop graphic-context`;
  switch (shape) {
    case "capsule":
      return {
        main: P(`roundrectangle ${f(-0.15 * s)},${f(-0.5 * s)} ${f(0.15 * s)},${f(0.5 * s)} ${f(0.15 * s)},${f(0.15 * s)}`),
        detail: P(`roundrectangle ${f(-0.15 * s)},${f(0.16 * s)} ${f(0.15 * s)},${f(0.22 * s)} 2,2 circle 0,${f(0.33 * s)} ${f(0.035 * s)},${f(0.33 * s)}`),
      };
    case "bottle":
      return {
        main: P(`roundrectangle ${f(-0.22 * s)},${f(-0.22 * s)} ${f(0.22 * s)},${f(0.5 * s)} ${f(0.07 * s)},${f(0.07 * s)} rectangle ${f(-0.08 * s)},${f(-0.38 * s)} ${f(0.08 * s)},${f(-0.2 * s)}`),
        detail: P(`roundrectangle ${f(-0.11 * s)},${f(-0.52 * s)} ${f(0.11 * s)},${f(-0.36 * s)} ${f(0.03 * s)},${f(0.03 * s)} rectangle ${f(-0.22 * s)},${f(0.02 * s)} ${f(0.22 * s)},${f(0.26 * s)}`),
      };
    case "tube":
      return {
        main: P(`polygon ${f(-0.25 * s)},${f(-0.5 * s)} ${f(0.25 * s)},${f(-0.5 * s)} ${f(0.15 * s)},${f(0.36 * s)} ${f(-0.15 * s)},${f(0.36 * s)}`),
        detail: P(`roundrectangle ${f(-0.12 * s)},${f(0.34 * s)} ${f(0.12 * s)},${f(0.52 * s)} ${f(0.03 * s)},${f(0.03 * s)} rectangle ${f(-0.25 * s)},${f(-0.5 * s)} ${f(0.25 * s)},${f(-0.44 * s)}`),
      };
    case "jar":
      return {
        main: P(`roundrectangle ${f(-0.32 * s)},${f(-0.14 * s)} ${f(0.32 * s)},${f(0.42 * s)} ${f(0.08 * s)},${f(0.08 * s)}`),
        detail: P(`roundrectangle ${f(-0.35 * s)},${f(-0.32 * s)} ${f(0.35 * s)},${f(-0.12 * s)} ${f(0.05 * s)},${f(0.05 * s)}`),
      };
    case "candle":
      return {
        main: P(`roundrectangle ${f(-0.26 * s)},${f(-0.2 * s)} ${f(0.26 * s)},${f(0.46 * s)} ${f(0.04 * s)},${f(0.04 * s)}`),
        detail: P(`ellipse 0,${f(-0.2 * s)} ${f(0.26 * s)},${f(0.05 * s)} 0,360`),
        glow: P(`ellipse 0,${f(-0.34 * s)} ${f(0.045 * s)},${f(0.09 * s)} 0,360`),
      };
    case "lingerie":
      return {
        main: P(
          `path 'M ${f(-0.44 * s)},${f(-0.05 * s)} A ${f(0.22 * s)},${f(0.22 * s)} 0 0,0 0,${f(-0.05 * s)} Z' path 'M 0,${f(-0.05 * s)} A ${f(0.22 * s)},${f(0.22 * s)} 0 0,0 ${f(0.44 * s)},${f(-0.05 * s)} Z' path 'M ${f(-0.3 * s)},${f(0.28 * s)} L ${f(0.3 * s)},${f(0.28 * s)} L ${f(0.06 * s)},${f(0.5 * s)} L ${f(-0.06 * s)},${f(0.5 * s)} Z'`,
        ),
        detail: P(
          `rectangle ${f(-0.46 * s)},${f(-0.08 * s)} ${f(0.46 * s)},${f(-0.03 * s)} rectangle ${f(-0.34 * s)},${f(-0.46 * s)} ${f(-0.31 * s)},${f(-0.06 * s)} rectangle ${f(0.31 * s)},${f(-0.46 * s)} ${f(0.34 * s)},${f(-0.06 * s)}`,
        ),
      };
    case "mask":
      return {
        main: P(`roundrectangle ${f(-0.46 * s)},${f(-0.17 * s)} ${f(0.46 * s)},${f(0.17 * s)} ${f(0.17 * s)},${f(0.17 * s)}`),
        detail: P(`ellipse ${f(-0.2 * s)},0 ${f(0.11 * s)},${f(0.065 * s)} 0,360 ellipse ${f(0.2 * s)},0 ${f(0.11 * s)},${f(0.065 * s)} 0,360`),
        detailColor: c.bg[0],
      };
    case "ring":
      return {
        stroke: true,
        main: P(`circle ${f(-0.2 * s)},0 ${f(-0.2 * s + 0.2 * s)},0 circle ${f(0.22 * s)},${f(0.05 * s)} ${f(0.22 * s + 0.2 * s)},${f(0.05 * s)}`),
        detail: P(`rectangle ${f(-0.02 * s)},${f(-0.03 * s)} ${f(0.04 * s)},${f(0.06 * s)}`),
        strokeWidth: 0.075 * s,
      };
    case "spheres":
      return {
        main: P(`circle ${f(-0.17 * s)},${f(0.06 * s)} ${f(-0.17 * s + 0.21 * s)},${f(0.06 * s)} circle ${f(0.21 * s)},${f(-0.1 * s)} ${f(0.21 * s + 0.16 * s)},${f(-0.1 * s)}`),
        detail: P(`circle ${f(-0.24 * s)},${f(-0.03 * s)} ${f(-0.24 * s + 0.05 * s)},${f(-0.03 * s)} circle ${f(0.16 * s)},${f(-0.17 * s)} ${f(0.16 * s + 0.035 * s)},${f(-0.17 * s)}`),
        detailColor: "rgba(255,255,255,0.55)",
      };
    case "dice": {
      const die = (x, y, a) =>
        `push graphic-context translate ${f(x)},${f(y)} rotate ${a} roundrectangle ${f(-0.19 * s)},${f(-0.19 * s)} ${f(0.19 * s)},${f(0.19 * s)} ${f(0.05 * s)},${f(0.05 * s)} pop graphic-context`;
      const dots = (x, y, a, pts) =>
        `push graphic-context translate ${f(x)},${f(y)} rotate ${a} ${pts
          .map(([px, py]) => `circle ${f(px * s)},${f(py * s)} ${f(px * s + 0.03 * s)},${f(py * s)}`)
          .join(" ")} pop graphic-context`;
      return {
        main: P(die(-0.2 * s, 0.08 * s, -12) + " " + die(0.22 * s, -0.12 * s, 17)),
        detail: P(
          dots(-0.2 * s, 0.08 * s, -12, [[-0.09, -0.09], [0, 0], [0.09, 0.09]]) +
            " " +
            dots(0.22 * s, -0.12 * s, 17, [[-0.09, -0.09], [0.09, -0.09], [-0.09, 0.09], [0.09, 0.09]]),
        ),
        detailColor: c.ink,
      };
    }
    case "box":
    default:
      return {
        main: P(`roundrectangle ${f(-0.4 * s)},${f(-0.22 * s)} ${f(0.4 * s)},${f(0.42 * s)} ${f(0.02 * s)},${f(0.02 * s)}`),
        detail: P(
          `rectangle ${f(-0.05 * s)},${f(-0.22 * s)} ${f(0.05 * s)},${f(0.42 * s)} rectangle ${f(-0.4 * s)},${f(0.02 * s)} ${f(0.4 * s)},${f(0.1 * s)} ellipse ${f(-0.11 * s)},${f(-0.28 * s)} ${f(0.11 * s)},${f(0.06 * s)} 0,360 ellipse ${f(0.11 * s)},${f(-0.28 * s)} ${f(0.11 * s)},${f(0.06 * s)} 0,360`,
        ),
      };
  }
}

function buildArgs(entry, outPath, quality) {
  const { width: W, height: H } = entry;
  const r = mulberry32(entry.variation * 7919);
  const tone = TONES[entry.tone] ?? TONES.blush;
  const m = Math.min(W, H);
  const s = m * (0.62 + r() * 0.1);
  const cx = W / 2 + (r() - 0.5) * W * 0.08;
  const cy = H * 0.46 + (r() - 0.5) * H * 0.05;
  const rot = Math.round((r() - 0.5) * 50);
  const angle = Math.round(r() * 360);
  const shapeColor = entry.accent ?? tone.shape;
  const L = shapeLayers(entry.shape, s, rot, tone);
  const at = (x, y, body) => `push graphic-context translate ${f(x)},${f(y)} ${body} pop graphic-context`;

  const blobs = Array.from({ length: 3 }, () => {
    const bx = r() * W;
    const by = r() * H;
    const br = m * (0.15 + r() * 0.25);
    return `circle ${f(bx)},${f(by)} ${f(bx + br)},${f(by)}`;
  }).join(" ");

  const layer = (fill, body, blur, extra = []) => [
    "(", "-size", `${W}x${H}`, "xc:none", ...extra, "-fill", fill, "-draw", body,
    // Desfoque em 1/4 do tamanho e amplia: mesmo efeito, bem menos CPU.
    ...(blur ? ["-resize", "25%", "-blur", `0x${Math.max(1, Math.round(blur / 4))}`, "-resize", `${W}x${H}!`] : []),
    ")", "-composite",
  ];
  const strokeArgs = (color) => (L.stroke ? ["-stroke", color, "-strokewidth", f(L.strokeWidth)] : []);
  const fillFor = (color) => (L.stroke ? "none" : color);

  const args = [
    "-respect-parentheses",
    "-limit", "memory", "128MiB",
    "-size", `${W}x${H}`,
    "-define", `gradient:angle=${angle}`,
    `gradient:${tone.bg[0]}-${tone.bg[1]}`,
    ...layer("rgba(255,255,255,0.28)", blobs, Math.round(m * 0.06)),
    // sombra
    ...layer(fillFor("rgba(40,10,20,0.28)"), at(cx + s * 0.03, cy + s * 0.05, L.main), Math.round(m * 0.025), strokeArgs("rgba(40,10,20,0.28)")),
    // corpo
    ...layer(fillFor(shapeColor), at(cx, cy, L.main), 0, strokeArgs(shapeColor)),
    ...layer(L.detailColor ?? tone.detail, at(cx, cy, L.detail), 0),
    ...(L.glow ? layer("#f6c36b", at(cx, cy, L.glow), Math.max(1, Math.round(m * 0.004))) : []),
    // brilho
    ...layer("rgba(255,255,255,0.22)", at(cx - s * 0.08, cy - s * 0.1, `ellipse 0,0 ${f(s * 0.05)},${f(s * 0.2)} 0,360`), Math.round(m * 0.015)),
  ];

  const small = m < 500;
  if (FONT) args.push("-font", FONT);
  args.push(
    "-fill", tone.ink,
    "-gravity", "south",
    "-kerning", String(small ? 1 : 4),
    "-pointsize", f(m * 0.032),
    "-annotate", `+0+${f(H * 0.035)}`, "SECRET BOUTIQUE",
  );
  if (!small) {
    args.push(
      "-kerning", "0",
      "-pointsize", f(m * 0.03),
      "-fill", tone.ink + "b3",
      "-annotate", `+0+${f(H * 0.035 + m * 0.045)}`, entry.label,
    );
  }
  args.push("-strip");
  if (outPath.endsWith(".webp")) args.push("-quality", String(quality), "-define", "webp:method=4");
  else args.push("-sampling-factor", "4:2:0", "-interlace", "Plane", "-quality", String(quality));
  args.push(outPath);
  return args;
}

async function render(entry) {
  const out = join(CACHE, entry.file.replace(/\//g, "__"));
  const key = createHash("sha1").update(RENDER_VERSION + JSON.stringify(entry)).digest("hex");
  const keyFile = out + ".key";
  if (existsSync(out) && existsSync(keyFile) && readFileSync(keyFile, "utf8") === key) return out;
  for (const q of [82, 70, 58]) {
    await run("magick", buildArgs(entry, out, q), { maxBuffer: 1 << 20 });
    if (statSync(out).size <= MAX_BYTES) break;
  }
  if (statSync(out).size > MAX_BYTES) throw new Error(`${entry.file} passou de 200 KB`);
  writeFileSync(keyFile, key);
  return out;
}

async function upload(entry, localPath) {
  const body = readFileSync(localPath);
  const type = localPath.endsWith(".webp") ? "image/webp" : "image/jpeg";
  const res = await fetch(`${API}/storage/v1/object/products/${entry.file}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${KEY}`,
      apikey: KEY,
      "Content-Type": type,
      "x-upsert": "true",
      "cache-control": "3600",
    },
    body,
  });
  if (!res.ok) throw new Error(`upload ${entry.file}: ${res.status} ${await res.text()}`);
}

async function pool(items, size, fn) {
  let i = 0;
  const workers = Array.from({ length: size }, async () => {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
}

mkdirSync(CACHE, { recursive: true });
const rendered = new Map();
let totalBytes = 0;
let maxBytes = 0;
await pool(entries, 3, async (entry) => {
  const p = await render(entry);
  rendered.set(entry.file, p);
  const size = statSync(p).size;
  totalBytes += size;
  maxBytes = Math.max(maxBytes, size);
});
console.log(`   ${entries.length} imagens prontas em ${CACHE} (total ${(totalBytes / 1024 / 1024).toFixed(1)} MB, maior ${(maxBytes / 1024).toFixed(0)} KB)`);

if (!renderOnly) {
  if (!KEY) {
    console.error("ERRO: defina LOCAL_SERVICE_ROLE_KEY para enviar ao Storage local.");
    process.exit(1);
  }
  const bucket = await fetch(`${API}/storage/v1/bucket/products`, {
    headers: { Authorization: `Bearer ${KEY}`, apikey: KEY },
  });
  if (!bucket.ok) throw new Error(`bucket 'products' não existe no Storage local (${bucket.status}); rode o schema.sh (migration 004).`);
  await pool(entries, 6, (entry) => upload(entry, rendered.get(entry.file)));
  console.log(`   ${entries.length} imagens enviadas para ${API}/storage/v1/object/public/products/seed/`);
}
