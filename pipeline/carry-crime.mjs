// Pasa las denuncias de una versión anterior de la ruta a la nueva, solo donde van por las mismas calles. El resto queda en crime_gaps.
// Es para cuando el portal de la ciudad no responde: con crime-2023.json y crime-2024.json en cache/, build-route.mjs las cuenta de nuevo y esto sobra.
// uso: node carry-crime.mjs <versión anterior.json> <id>
import { xy } from './graph.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const [old, id] = process.argv.slice(2), file = `../src/data/routes/${id}.json`, NEAR = 60, STEP = 25;
const O = JSON.parse(readFileSync(old)), D = JSON.parse(readFileSync(file)), r = (v) => +v.toFixed(2);
const points = ({ path, cum }) => { const P = path.map((p) => xy(...p)), o = []; let i = 1; for (let m = 0; m <= cum.at(-1); m += STEP) { while (i < cum.length - 1 && cum[i] < m) i++; const t = (m - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); o.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t, m]); } return o; };
const cell = new Map(), key = (x, y) => Math.floor(x / NEAR) + ',' + Math.floor(y / NEAR);
for (const p of points(D)) { const k = key(p[0], p[1]); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(p); }
const line = points(O), crime = [];
for (const b of O.crime) {
  const s = line.filter((p) => p[2] >= b.km0 * 1000 && p[2] <= b.km1 * 1000), len = (b.km1 - b.km0) * 1000;
  const at = s.map(([x, y]) => { const c = []; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const p of cell.get(key(x + u * NEAR, y + v * NEAR)) ?? []) if (Math.hypot(p[0] - x, p[1] - y) < NEAR) c.push(p[2]); return c; });
  // La ruta puede pasar varias veces cerca: se elige la pasada que recorre más del tramo
  let best = null; for (const m of new Set(at.flat())) { const hits = at.map((c) => c.filter((k) => k >= m && k <= m + len + 2 * NEAR)); const n = hits.filter((c) => c.length).length; if (!best || n > best.n) best = { n, m, to: Math.max(...hits.flat()) }; }
  if (best && best.n >= 0.9 * s.length && best.to - best.m > 0.6 * len) crime.push({ ...b, km0: r(best.m / 1000), km1: r(Math.min(best.to / 1000, best.m / 1000 + len / 1000)) });
}
crime.sort((a, b) => a.km0 - b.km0);
const gaps = []; let end = 0; for (const b of [...crime, { km0: D.total_km, km1: D.total_km }]) { if (b.km0 - end > 0.2) gaps.push([r(end), b.km0]); end = Math.max(end, b.km1); }
delete D.crime_gap; writeFileSync(file, JSON.stringify({ ...D, crime, crime_gaps: gaps }));
const lost = gaps.reduce((a, [x, y]) => a + y - x, 0), sum = (l) => l.reduce((a, b) => a + b.total, 0);
console.log(id, { tramos: `${crime.length} de ${O.crime.length}`, denuncias: `${sum(crime)} de ${sum(O.crime)}`, sinDatosKm: r(lost), huecos: gaps.length });
