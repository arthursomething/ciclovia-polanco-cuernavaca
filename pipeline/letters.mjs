// Dibuja letras con calles: prueba muchos lugares, tamaños y giros, y se queda con el trazo que mejor se lee.
// Respeta los sentidos de circulación y evita vías rápidas.
// uso: node letters.mjs <letras> [sur,oeste,norte,este] [segundos por letra]
// Deja cache/letra-<x>-nodos.json (entrada de build-route.mjs) y cache/letra-<x>-<n>.json con las mejores opciones.
import { load, cache, xy } from './graph.mjs'; import { Heap } from './heap.mjs'; import { writeFileSync } from 'node:fs';

const [word, box = '19.35,-99.20,19.45,-99.12', secs = '40'] = process.argv.slice(2);
if (!word) throw new Error('uso: node letters.mjs CDMX [sur,oeste,norte,este] [segundos]');

// Cada letra es un solo trazo continuo en una caja de 1 x 1 (y hacia arriba). Donde hace falta, regresa sobre lo andado.
const SHAPES = {
  C: [[[1, .82], [.75, 1], [.25, 1], [0, .75], [0, .25], [.25, 0], [.75, 0], [1, .18]], [[1, .75], [1, 1], [0, 1], [0, 0], [1, 0], [1, .25]]],
  D: [[[0, 0], [0, 1], [.6, 1], [1, .7], [1, .3], [.6, 0], [0, 0]], [[0, 0], [0, 1], [.7, 1], [1, .75], [1, .25], [.7, 0], [0, 0]]],
  M: [[[0, 0], [0, 1], [.5, .4], [1, 1], [1, 0]], [[0, 0], [0, 1], [.5, .15], [1, 1], [1, 0]]],
  X: [[[0, 0], [1, 1], [.5, .5], [0, 1], [1, 0]], [[0, 1], [1, 0], [.5, .5], [1, 1], [0, 0]], [[1, 0], [0, 1], [.5, .5], [0, 0], [1, 1]]],
};

const [S, W, N, E] = box.split(',').map(Number), g = load(), P = g.lat.map((a, i) => xy(a, g.lon[i]));
const lo = xy(S, W), hi = xy(N, E), CELL = 100, cell = new Map(), key = (x, y) => Math.floor(x / CELL) * 1e4 + Math.floor(y / CELL);
// Fuera vías rápidas y calles de servicio sin carril. Avenidas principales y andadores se permiten, pero cuestan el triple
const type = (e) => g.ways.get(e.w).tags.highway;
const fine = (e) => e.fac || !/^(trunk|trunk_link|service)$/.test(type(e));
const cost = (e) => (e.fac ? .9 : /^(primary|primary_link|footway|path)$/.test(type(e)) ? 3 : e.c ** .5);
const out = g.out.map((l) => l.filter(fine));
P.forEach((p, i) => { if (out[i].length && p[0] > lo[0] && p[0] < hi[0] && p[1] > lo[1] && p[1] < hi[1]) { const k = key(...p); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); } });
const near = (p, R) => { let b = -1, bd = R; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const i of cell.get(key(p[0] + u * CELL, p[1] + v * CELL)) ?? []) { const d = Math.hypot(P[i][0] - p[0], P[i][1] - p[1]); if (d < bd) { bd = d; b = i; } } return b; };
const toSeg = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(a[0] + x * t - p[0], a[1] + y * t - p[1]); };

// Camino de a hasta b que se pega al trazo ideal: alejarse de él cuesta cada vez más
const D = new Float64Array(g.n), F = new Int32Array(g.n), T = new Int32Array(g.n); let tick = 0;
function walk(a, b, s0, s1, tol) {
  tick++; const h = new Heap(); D[a] = 0; F[a] = -1; T[a] = tick; h.push(0, a); let seen = 0;
  while (h.size) {
    const [d, u] = h.pop(); if (u === b) { const r = []; for (let x = b; x >= 0; x = F[x]) r.push(x); return r.reverse(); }
    if (d > D[u]) continue; if (++seen > 1500) return null;
    for (const e of out[u]) { const off = toSeg(P[e.to], s0, s1); if (off > tol * 5) continue; const nd = d + e.len * (1 + (off / tol) ** 2) * cost(e); if (T[e.to] !== tick || nd < D[e.to]) { T[e.to] = tick; D[e.to] = nd; F[e.to] = u; h.push(nd, e.to); } }
  }
  return null;
}
const sample = (l, step) => { const o = []; for (let i = 1; i < l.length; i++) { const L = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]), n = Math.max(1, Math.round(L / step)); for (let k = 0; k < n; k++) o.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k / n, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * k / n]); } o.push(l.at(-1)); return o; };
const gap = (pts, line) => pts.map((p) => { let b = 1e9; for (let i = 1; i < line.length; i++) b = Math.min(b, toSeg(p, line[i - 1], line[i])); return b; });
const rms = (v) => Math.sqrt(v.reduce((a, x) => a + x * x, 0) / v.length);

// Quita las puntas de ida y vuelta de menos de 150 m: sobran en el dibujo y en las piernas
function trim(q) {
  const d = (i, j) => Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); q = [...q];
  for (let i = 1; i < q.length - 1; i++) { let k = 0, L = 0; while (i - k - 1 >= 0 && i + k + 1 < q.length && q[i - k - 1] === q[i + k + 1]) { L += d(q[i - k], q[i - k - 1]); k++; } if (k && L < 150) { q.splice(i - k + 1, 2 * k); i = Math.max(0, i - k - 1); } }
  return q;
}

function tryAt({ shape, cx, cy, size, turn, wide }) {
  const co = Math.cos(turn), si = Math.sin(turn), ideal = shape.map(([x, y]) => { const u = (x - .5) * size * wide, v = (y - .5) * size; return [cx + u * co - v * si, cy + u * si + v * co]; });
  const tol = size * .045, q = []; let prev = near(ideal[0], 90); if (prev < 0) return null; q.push(prev);
  for (let i = 1; i < ideal.length; i++) { const n = near(ideal[i], 95); if (n < 0) return null; if (n === prev) continue; const w = walk(prev, n, ideal[i - 1], ideal[i], tol); if (!w) return null; q.push(...w.slice(1)); prev = n; }
  const line = q.map((i) => P[i]); let len = 0; for (let i = 1; i < line.length; i++) len += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  let want = 0; for (let i = 1; i < ideal.length; i++) want += Math.hypot(ideal[i][0] - ideal[i - 1][0], ideal[i][1] - ideal[i - 1][1]);
  const a = gap(sample(line, 40), ideal), b = gap(sample(ideal, 40), line);
  // Error relativo al tamaño: lo que se sale, lo que falta y lo que da de vueltas. Un giro grande también cuesta
  const err = (rms(a) + rms(b) + .35 * Math.max(...a, ...b)) / size + .12 * Math.max(0, len / want - 1.05) + .05 * Math.abs(turn);
  return { err, len, q, size, turn, wide, cx, cy, shape };
}

for (const ch of word.toUpperCase()) {
  if (!SHAPES[ch]) { console.log(ch, 'todavía no tiene trazo'); continue; }
  const R = (a, b) => a + Math.random() * (b - a), best = [], t0 = Date.now(); let n = 0;
  const keep = (r) => { if (!r) return; const i = best.findIndex((b) => Math.hypot(b.cx - r.cx, b.cy - r.cy) < 500); if (i >= 0) { if (best[i].err <= r.err) return; best.splice(i, 1); } best.push(r); best.sort((a, b) => a.err - b.err); best.length = Math.min(best.length, 12); };
  while (Date.now() - t0 < secs * 1000) {
    n++; const late = (Date.now() - t0) / 1000 > secs * .5 && best.length && Math.random() < .8;
    if (late) { const b = best[Math.floor(Math.random() * best.length)], k = .4; keep(tryAt({ ...b, cx: b.cx + R(-150, 150) * k, cy: b.cy + R(-150, 150) * k, size: b.size * R(.93, 1.07), turn: b.turn + R(-.05, .05), wide: b.wide * R(.93, 1.07) })); }
    else keep(tryAt({ shape: SHAPES[ch][Math.floor(Math.random() * SHAPES[ch].length)], cx: R(lo[0], hi[0]), cy: R(lo[1], hi[1]), size: R(700, 2000), turn: R(-.3, .3), wide: R(.6, .95) }));
  }
  best.slice(0, 6).forEach((b, i) => writeFileSync(cache(`letra-${ch}-${i}.json`), JSON.stringify(b)));
  if (best[0]) writeFileSync(cache(`letra-${ch}-nodos.json`), JSON.stringify(trim(best[0].q)));
  console.log(ch, 'pruebas', n, best.slice(0, 6).map((b) => `${(b.len / 1000).toFixed(1)} km err ${b.err.toFixed(3)} giro ${(b.turn * 57.3).toFixed(0)}°`).join(' | '));
}
