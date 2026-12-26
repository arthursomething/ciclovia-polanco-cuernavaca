// Enlaces cortos por calle entre corredores.
import { load, cache, xy } from './graph.mjs'; import { Heap } from './heap.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const g = load(), { N, E } = JSON.parse(readFileSync(cache('corridors.json'))); const MAX = 1600;
const cell = new Map(), K = (x, y) => Math.floor(x / 100) + ',' + Math.floor(y / 100), P = g.lat.map((a, i) => xy(a, g.lon[i]));
P.forEach((p, i) => { const k = K(...p); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
const near = (p) => { let b = -1, bd = 80; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const i of cell.get(K(p[0] + u * 100, p[1] + v * 100)) || []) { const d = Math.hypot(P[i][0] - p[0], P[i][1] - p[1]) + (g.out[i].some((e) => e.fac) ? 0 : 40); if (d < bd) { bd = d; b = i; } } return b; };
const snap = N.map(near), at = new Map(); snap.forEach((s, i) => { if (s >= 0) { if (!at.has(s)) at.set(s, []); at.get(s).push(i); } });
const adj = N.map(() => []); E.forEach((e) => { adj[e.a].push([e.b, e.len]); adj[e.b].push([e.a, e.len]); });
const dj = (s, nbr, max) => { const D = new Map([[s, 0]]), h = new Heap(); h.push(0, s); while (h.size) { const [d, u] = h.pop(); if (d > D.get(u)) continue; nbr(u, (v, l) => { const n = d + l; if (n < max && n < (D.get(v) ?? 1e9)) { D.set(v, n); h.push(n, v); } }); } return D; };
const C = [], pairs = new Map(); // [de, a, metros] con sentido
const st = (s, lim) => dj(s, (u, f) => g.out[u].forEach((e) => f(e.to, e.len * (e.fac ? 1 : Math.max(1, e.c)))), lim);
const addP = (i, j) => { if (!pairs.has(i)) pairs.set(i, new Set()); pairs.get(i).add(j); };
N.forEach((p, i) => { if (snap[i] < 0) return; const net = dj(i, (u, f) => adj[u].forEach(([v, l]) => f(v, l)), 3500), dead = adj[i].length <= 1; const c = [];
  for (const [s, d] of st(snap[i], dead ? MAX : 450)) for (const j of at.get(s) || []) if (j !== i && (net.get(j) ?? 1e9) > 2.2 * d + 150) c.push([d, j]);
  c.sort((a, b) => a[0] - b[0]); c.slice(0, dead ? 12 : 4).forEach(([, j]) => { addP(i, j); addP(j, i); }); });
for (const [i, js] of pairs) { const D = st(snap[i], 2600); for (const j of js) { const d = D.get(snap[j]); if (d !== undefined) C.push([i, j, Math.round(d)]); } }
writeFileSync(cache('connectors.json'), JSON.stringify(C)); console.log('enlaces dirigidos', C.length);
