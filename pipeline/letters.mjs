// Dibuja letras con calles: prueba muchos lugares, tamaños y giros, y se queda con el trazo que mejor se lee.
// Respeta los sentidos de circulación y evita vías rápidas.
// Con un número (2027) dibuja las cifras en fila, en una sola rodada.
// uso: node letters.mjs <letras o número> [sur,oeste,norte,este] [segundos por letra]
// Deja cache/letra-<x>-nodos.json (entrada de build-route.mjs) y cache/letra-<x>-<n>.json con las mejores opciones.
import { load, cache, xy } from './graph.mjs'; import { Heap } from './heap.mjs'; import { writeFileSync } from 'node:fs';

const [word, area, secs = '40'] = process.argv.slice(2), box = area || '19.405,-99.178,19.442,-99.128';
if (!word) throw new Error('uso: node letters.mjs CDMX [sur,oeste,norte,este] [segundos]');

// Cada letra es un solo trazo continuo en una caja de 1 x 1 (y hacia arriba). Donde hace falta, regresa sobre lo andado.
const O = [[0, .3], [0, .7], [.3, 1], [.7, 1], [1, .7], [1, .3], [.7, 0], [.3, 0], [0, .3]];
const SHAPES = {
  A: [[[0, 0], [.5, 1], [1, 0], [.8, .4], [.2, .4]], [[0, 0], [.2, 1], [.8, 1], [1, 0], [.9, .5], [.1, .5]], [[0, 0], [0, .8], [.2, 1], [.8, 1], [1, .8], [1, 0], [1, .5], [0, .5]]],
  B: [[[0, .5], [0, 1], [.65, 1], [.85, .85], [.85, .65], [.65, .5], [0, .5], [0, 0], [.75, 0], [1, .15], [1, .35], [.65, .5]]],
  C: [[[1, .82], [.75, 1], [.25, 1], [0, .75], [0, .25], [.25, 0], [.75, 0], [1, .18]], [[1, .75], [1, 1], [0, 1], [0, 0], [1, 0], [1, .25]]],
  D: [[[0, 0], [0, 1], [.6, 1], [1, .7], [1, .3], [.6, 0], [0, 0]], [[0, 0], [0, 1], [.7, 1], [1, .75], [1, .25], [.7, 0], [0, 0]]],
  E: [[[1, 1], [0, 1], [0, .5], [.8, .5], [0, .5], [0, 0], [1, 0]]],
  F: [[[1, 1], [0, 1], [0, .5], [.8, .5], [0, .5], [0, 0]]],
  G: [[[1, .75], [1, 1], [0, 1], [0, 0], [1, 0], [1, .45], [.5, .45]], [[1, .8], [.75, 1], [.25, 1], [0, .75], [0, .25], [.25, 0], [1, 0], [1, .45], [.5, .45]]],
  H: [[[0, 1], [0, 0], [0, .5], [1, .5], [1, 1], [1, 0]]],
  I: [[[0, 1], [1, 1], [.5, 1], [.5, 0], [0, 0], [1, 0]]],
  J: [[[.3, 1], [1, 1], [1, .2], [.8, 0], [.2, 0], [0, .25]], [[1, 1], [1, 0], [0, 0], [0, .3]]],
  K: [[[0, 0], [0, 1], [0, .5], [1, 1], [0, .5], [1, 0]]],
  L: [[[0, 1], [0, 0], [1, 0]]],
  M: [[[0, 0], [0, 1], [.5, .4], [1, 1], [1, 0]], [[0, 0], [0, 1], [.5, .15], [1, 1], [1, 0]]],
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]],
  O: [O, Array.from({ length: 17 }, (_, i) => [.5 + .5 * Math.cos((i * Math.PI) / 8), .5 + .5 * Math.sin((i * Math.PI) / 8)])],
  P: [[[0, 0], [0, 1], [.75, 1], [1, .85], [1, .6], [.75, .45], [0, .45]], [[0, 0], [0, 1], [1, 1], [1, .45], [0, .45]]],
  Q: [[[1, -.05], [.8, .15], [1, .4], [1, .7], [.7, 1], [.3, 1], [0, .7], [0, .3], [.3, 0], [.65, 0], [.8, .15], [.55, .4]]],
  R: [[[0, 0], [0, 1], [.75, 1], [1, .85], [1, .6], [.75, .45], [0, .45], [1, 0]], [[0, 0], [0, 1], [1, 1], [1, .45], [0, .45], [.5, .45], [1, 0]]],
  S: [[[1, .8], [1, 1], [0, 1], [0, .5], [1, .5], [1, 0], [0, 0], [0, .2]], [[1, .85], [.75, 1], [.25, 1], [0, .8], [0, .6], [.25, .5], [.75, .5], [1, .4], [1, .2], [.75, 0], [.25, 0], [0, .15]]],
  T: [[[0, 1], [1, 1], [.5, 1], [.5, 0]]],
  U: [[[0, 1], [0, 0], [1, 0], [1, 1]], [[0, 1], [0, .25], [.25, 0], [.75, 0], [1, .25], [1, 1]]],
  V: [[[0, 1], [.5, 0], [1, 1]]],
  W: [[[0, 1], [.25, 0], [.5, .7], [.75, 0], [1, 1]], [[0, 1], [0, 0], [.5, .6], [1, 0], [1, 1]]],
  X: [[[0, 0], [1, 1], [.5, .5], [0, 1], [1, 0]], [[0, 1], [1, 0], [.5, .5], [1, 1], [0, 0]]],
  Y: [[[0, 1], [.5, .5], [1, 1], [.5, .5], [.5, 0]]],
  Z: [[[0, 1], [1, 1], [0, 0], [1, 0]]],
};
// Al revés también vale: muchas calles son de un solo sentido
for (const k in SHAPES) SHAPES[k].push(...SHAPES[k].map((s) => [...s].reverse()));

const [S, W, N, E] = box.split(',').map(Number), g = load(), P = g.lat.map((a, i) => xy(a, g.lon[i]));
const lo = xy(S, W), hi = xy(N, E), CELL = 100, cell = new Map(), key = (x, y) => Math.floor(x / CELL) * 1e4 + Math.floor(y / CELL);
// Fuera vías rápidas y calles de servicio sin carril. Avenidas principales y andadores se permiten, pero cuestan más
const type = (e) => g.ways.get(e.w).tags.highway;
const fine = (e) => e.fac || !/^(trunk|trunk_link|service)$/.test(type(e));
const cost = (e) => (e.fac ? .9 : /^(footway|path)$/.test(type(e)) ? 8 : /^primary/.test(type(e)) ? 3 : e.c ** .5);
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

// Cifras para escribir un número de corrido. Se unen por abajo (2-0, 2-7) o por arriba (0-2); el 0 se rodea vuelta y media.
const DIGITS = {
  2: [[[0, 1], [1, 1], [1, .5], [0, .5], [0, 0], [1, 0]], [[0, 1], [1, 1], [1, .6], [0, 0], [1, 0]]],
  0: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0], [1, 0], [1, 1]], [[0, 0], [0, 1], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]],
  7: [[[1, 0], [1, 1], [0, 1]], [[.35, 0], [1, 1], [0, 1]]],
};
function number(text) {
  const R = (a, b) => a + Math.random() * (b - a), any = (l) => l[Math.floor(Math.random() * l.length)], n = text.length, best = [], t0 = Date.now();
  // Una cifra cerca de su lugar en la fila
  const digit = (f, i, from) => {
    const [sx, sy] = f.slot(i), k = from ? .035 : .08, shape = from && Math.random() < .8 ? from.shape : f.rev ? [...any(DIGITS[text[i]])].reverse() : any(DIGITS[text[i]]);
    const cx = (from?.cx ?? sx) + R(-k, k) * f.size, cy = (from?.cy ?? sy) + R(-k, k) * f.size;
    if (Math.abs(cx - sx) > .12 * f.size || Math.abs(cy - sy) > .09 * f.size) return null;
    return tryAt({ shape, cx, cy, size: f.size * R(.94, 1.06), turn: f.turn, wide: f.wide * R(.9, 1.1) });
  };
  const join = (f, ds) => {
    const l = f.rev ? [...ds].reverse() : ds, q = [...l[0].q]; let links = 0;
    for (let i = 1; i < n; i++) {
      const a = q.at(-1), b = l[i].q[0]; if (a === b) return null;
      const w = walk(a, b, P[a], P[b], 40); if (!w) return null;
      let L = 0; for (let j = 1; j < w.length; j++) L += Math.hypot(P[w[j]][0] - P[w[j - 1]][0], P[w[j]][1] - P[w[j - 1]][1]);
      const far = Math.max(...w.map((x) => toSeg(P[x], P[a], P[b])));
      links += (L / f.size - f.gap) * .06 + far / f.size * .12; q.push(...w.slice(1), ...l[i].q.slice(1));
    }
    return { q, err: ds.reduce((s, d) => s + d.err, 0) / n + .4 * Math.max(...ds.map((d) => d.err)) + Math.max(0, links) };
  };
  while (Date.now() - t0 < secs * 1000) {
    const f = { size: R(550, 1000), turn: R(-.25, .25), wide: R(.48, .72), gap: R(.3, .45), rev: Math.random() < .5 }, cx = R(lo[0], hi[0]), cy = R(lo[1], hi[1]);
    f.slot = (i) => { const u = (i - (n - 1) / 2) * (f.wide + f.gap) * f.size; return [cx + u * Math.cos(f.turn), cy + u * Math.sin(f.turn)]; };
    let ds = []; for (let i = 0; i < n; i++) { let b = null; for (let k = 0; k < 14; k++) { const d = digit(f, i); if (d && (!b || d.err < b.err)) b = d; } if (!b || b.err > .3) break; ds.push(b); }
    if (ds.length < n) continue;
    let now = join(f, ds); if (!now || (best.length >= 6 && now.err > best[5].err * 1.5)) continue;
    for (let k = 0; k < 900; k++) { const i = Math.floor(Math.random() * n), d = digit(f, i, ds[i]); if (!d) continue; const c = ds.map((x, j) => (j === i ? d : x)), j = join(f, c); if (j && j.err < now.err) { now = j; ds = c; } }
    let len = 0; now.q = trim(now.q); for (let i = 1; i < now.q.length; i++) len += Math.hypot(P[now.q[i]][0] - P[now.q[i - 1]][0], P[now.q[i]][1] - P[now.q[i - 1]][1]);
    const same = best.findIndex((b) => Math.hypot(b.cx - cx, b.cy - cy) < 350), r = { ...now, len, cx, cy, size: f.size, turn: f.turn };
    if (same >= 0) { if (best[same].err <= r.err) continue; best.splice(same, 1); }
    best.push(r); best.sort((a, b) => a.err - b.err); best.length = Math.min(best.length, 8);
  }
  best.slice(0, 6).forEach((b, i) => writeFileSync(cache(`letra-${text}-${i}.json`), JSON.stringify(b)));
  if (best[0]) writeFileSync(cache(`letra-${text}-nodos.json`), JSON.stringify(best[0].q));
  console.log(text, best.slice(0, 6).map((b) => `${(b.len / 1000).toFixed(1)} km err ${b.err.toFixed(3)}`).join(' | '));
}

if (/^[027]+$/.test(word)) number(word);
else for (const ch of word.toUpperCase()) {
  if (!SHAPES[ch]) { console.log(ch, 'todavía no tiene trazo'); continue; }
  const R = (a, b) => a + Math.random() * (b - a), best = [], t0 = Date.now(); let n = 0;
  const keep = (r) => { if (!r) return; const i = best.findIndex((b) => Math.hypot(b.cx - r.cx, b.cy - r.cy) < 500); if (i >= 0) { if (best[i].err <= r.err) return; best.splice(i, 1); } best.push(r); best.sort((a, b) => a.err - b.err); best.length = Math.min(best.length, 12); };
  while (Date.now() - t0 < secs * 1000) {
    n++; const late = (Date.now() - t0) / 1000 > secs * .5 && best.length && Math.random() < .8;
    if (late) { const b = best[Math.floor(Math.random() * best.length)], k = .4; keep(tryAt({ ...b, cx: b.cx + R(-150, 150) * k, cy: b.cy + R(-150, 150) * k, size: b.size * R(.93, 1.07), turn: b.turn + R(-.05, .05), wide: b.wide * R(.93, 1.07) })); }
    else keep(tryAt({ shape: SHAPES[ch][Math.floor(Math.random() * SHAPES[ch].length)], cx: R(lo[0], hi[0]), cy: R(lo[1], hi[1]), size: R(700, 1700), turn: R(-.3, .3), wide: R(.6, .95) }));
  }
  best.slice(0, 6).forEach((b, i) => writeFileSync(cache(`letra-${ch}-${i}.json`), JSON.stringify(b)));
  if (best[0]) writeFileSync(cache(`letra-${ch}-nodos.json`), JSON.stringify(trim(best[0].q)));
  console.log(ch, 'pruebas', n, best.slice(0, 6).map((b) => `${(b.len / 1000).toFixed(1)} km err ${b.err.toFixed(3)} giro ${(b.turn * 57.3).toFixed(0)}°`).join(' | '));
}
