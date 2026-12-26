// Grafo dirigido de calles y ciclovías de la CDMX a partir de OpenStreetMap.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
export const HERE = dirname(fileURLToPath(import.meta.url));
export const cache = (f) => join(HERE, 'cache', f);
export const LAT0 = 19.38, KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KY = 110574;
export const xy = (lat, lon) => [(lon + 99.15) * KX, (lat - LAT0) * KY];

/** Tipo de infraestructura ciclista por sentido: 0 calle, 1 ciclovía separada, 2 ciclocarril, 3 carril bus-bici. */
function facility(t) {
  if (t.highway === 'cycleway' || (/^(path|footway|pedestrian)$/.test(t.highway) && t.bicycle === 'designated')) {
    const ow = (t.oneway === 'yes' || t['oneway:bicycle'] === 'yes') && t['oneway:bicycle'] !== 'no';
    return [1, ow ? 0 : 1, ow];
  }
  const code = (v) => (!v ? 0 : /track/.test(v) ? 1 : /share_busway/.test(v) ? 3 : /(^|_)lane$/.test(v) && !/shared_lane/.test(v) ? 2 : 0);
  const oneway = /^(yes|1|true)$/.test(t.oneway || '') || t.junction === 'roundabout', rev = t.oneway === '-1';
  const both = code(t['cycleway:both']) || (/^opposite/.test(t.cycleway || '') ? 0 : code(t.cycleway));
  const opp = /^opposite/.test(t.cycleway || '') ? code(t.cycleway) : 0;
  const R = code(t['cycleway:right']), Lf = code(t['cycleway:left']);
  let f, b;
  if (oneway || rev) {
    f = both || (/^opposite/.test(t['cycleway:right'] || '') ? 0 : R) || (/^opposite/.test(t['cycleway:left'] || '') ? 0 : Lf);
    b = opp;
    if (/^opposite/.test(t['cycleway:left'] || '')) b = b || Lf;
    if (/^opposite/.test(t['cycleway:right'] || '')) b = b || R;
    if (t['oneway:bicycle'] === 'no' || t['cycleway:left:oneway'] === 'no' || t['cycleway:right:oneway'] === 'no' || t['cycleway:left:oneway'] === '-1') b = b || f;
    if (rev) [f, b] = [b, f];
  } else {
    f = both || R || (t['cycleway:left:oneway'] === 'no' ? Lf : 0);
    b = both || Lf || (t['cycleway:right:oneway'] === 'no' ? R : 0);
  }
  return [f, b, oneway];
}
const W = { residential: 1, living_street: 1, unclassified: 1, tertiary: 1.1, tertiary_link: 1.2, service: 1.3, secondary: 1.5, secondary_link: 1.6, pedestrian: 1.3, footway: 1.7, path: 1.7, primary: 2.2, primary_link: 2.4, trunk: 6, trunk_link: 6, cycleway: 1 };

export function load() {
  const ways = new Map();
  for (const f of ['roads.json', 'cycle.json']) for (const w of JSON.parse(readFileSync(cache(f))).elements) ways.set(w.id, w);
  const idx = new Map(), lat = [], lon = [], out = [];
  const N = (id, g) => { let i = idx.get(id); if (i === undefined) { i = lat.length; idx.set(id, i); lat.push(g.lat); lon.push(g.lon); out.push([]); } return i; };
  for (const w of ways.values()) {
    const t = w.tags;
    if (t.bicycle === 'no' && t.highway !== 'cycleway') { if (/trunk|primary|foot|path|pedes/.test(t.highway)) continue; }
    if (/^(private|no)$/.test(t.access || '') && !t.bicycle) continue;
    const [f, b] = facility(t);
    const walk = /^(footway|pedestrian|path)$/.test(t.highway);
    const ow = !walk && (/^(yes|1|true)$/.test(t.oneway || '') || t.junction === 'roundabout'), rev = t.oneway === '-1';
    const okB = b || walk || t['oneway:bicycle'] === 'no' || (!ow && !(t.highway === 'cycleway' && t['oneway:bicycle'] === 'yes'));
    const okF = f || !rev;
    const c = W[t.highway] ?? 2;
    for (let i = 1; i < w.nodes.length; i++) {
      const g0 = w.geometry[i - 1], g1 = w.geometry[i]; if (!g0 || !g1) continue;
      const a = N(w.nodes[i - 1], g0), z = N(w.nodes[i], g1);
      const len = Math.hypot((g0.lat - g1.lat) * KY, (g0.lon - g1.lon) * KX);
      if (okF) out[a].push({ to: z, len, fac: f, c, w: w.id });
      if (okB) out[z].push({ to: a, len, fac: b, c, w: w.id });
    }
  }
  return { ways, idx, lat, lon, out, n: lat.length };
}

/** Dibuja líneas en un PNG para revisar resultados. layers: [{lines:[[[lat,lon],...]], rgb, w}] */
export function png(file, layers, [s, wst, n, e], W = 1000) {
  const sx = W / ((e - wst) * KX), H = Math.round((n - s) * KY * sx), px = Buffer.alloc(W * H * 3, 250);
  for (const { lines, rgb, w = 1 } of layers) for (const l of lines) for (let i = 1; i < l.length; i++) {
    const [x0, y0, x1, y1] = [(l[i - 1][1] - wst) * KX * sx, (n - l[i - 1][0]) * KY * sx, (l[i][1] - wst) * KX * sx, (n - l[i][0]) * KY * sx];
    const st = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) + 1;
    for (let k = 0; k <= st; k++) for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < w; dy++) {
      const x = Math.round(x0 + ((x1 - x0) * k) / st) + dx, y = Math.round(y0 + ((y1 - y0) * k) / st) + dy;
      if (x >= 0 && y >= 0 && x < W && y < H) { const o = (y * W + x) * 3; px[o] = rgb[0]; px[o + 1] = rgb[1]; px[o + 2] = rgb[2]; }
    }
  }
  const T = Array.from({ length: 256 }, (_, k) => { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = ~0 >>> 0; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const ch = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; };
  const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', deflateSync(raw)), ch('IEND', Buffer.alloc(0))]));
}
