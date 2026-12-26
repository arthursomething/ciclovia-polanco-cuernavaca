// Lleva el camino de corredores al grafo dirigido real (sentidos de circulación incluidos).
// uso: node realize.mjs long-5-2.json salida.json [rev]
import { load, cache, xy } from './graph.mjs'; import { Heap } from './heap.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const [inp, outp, rev] = process.argv.slice(2);
const g = load(), { N, E } = JSON.parse(readFileSync(cache('corridors.json'))), P = g.lat.map((a, i) => xy(a, g.lon[i]));
let path = JSON.parse(readFileSync(cache(inp))); if (rev) path.reverse();
const cell = new Map(), K = (x, y) => Math.floor(x / 60) + ',' + Math.floor(y / 60); P.forEach((p, i) => { const k = K(...p); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
const near = (p, R) => { const o = []; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const i of cell.get(K(p[0] + u * 60, p[1] + v * 60)) || []) { const d = Math.hypot(P[i][0] - p[0], P[i][1] - p[1]); if (d < R && g.out[i].length) o.push([d + (g.out[i].some((e) => e.fac) ? 0 : 60), i]); } return o.sort((a, b) => a[0] - b[0]).slice(0, 14); };
// candidatos con carril en el sentido de avance (evita caer del lado contrario de la avenida)
const dirAt = (i) => { const a = N[path[Math.max(0, i - 1)]], b = N[path[Math.min(path.length - 1, i + 1)]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const cand = (i) => { const p = N[path[i]], [dx, dy] = dirAt(i), o = []; for (let u = -2; u < 3; u++) for (let v = -2; v < 3; v++) for (const n of cell.get(K(p[0] + u * 60, p[1] + v * 60)) || []) { const d = Math.hypot(P[n][0] - p[0], P[n][1] - p[1]); if (d < 85 && g.out[n].some((e) => { const q = P[e.to], l = Math.hypot(q[0] - P[n][0], q[1] - P[n][1]) || 1; return e.fac && ((q[0] - P[n][0]) * dx + (q[1] - P[n][1]) * dy) / l > 0.6; })) o.push([d, n]); } return o.length ? o.sort((a, b) => a[0] - b[0]).slice(0, 14) : near(p, 58); };
const piece = new Map(); E.forEach((e) => { piece.set(e.a * 1e5 + e.b, e.pts); piece.set(e.b * 1e5 + e.a, [...e.pts].reverse()); });
// puntos guía: ~cada 500 m, siempre dentro del corredor
const way = [0]; let acc = 0; for (let i = 1; i < path.length; i++) { const L = Math.hypot(N[path[i]][0] - N[path[i - 1]][0], N[path[i]][1] - N[path[i - 1]][1]); acc += L; if (acc > 450 || i === path.length - 1) { if (cand(i).length) { way.push(i); acc = 0; } } }
let layer = new Map(cand(0).map(([d, i]) => [i, { c: d * 2, prev: null, seg: [i] }]));
for (let w = 1; w < way.length; w++) { const line = []; for (let i = way[w - 1] + 1; i <= way[w]; i++) line.push(...(piece.get(path[i - 1] * 1e5 + path[i]) || [N[path[i - 1]], N[path[i]]]));
  const sd = (p) => { let b = 1e9; for (let i = 1; i < line.length; i++) { const [ax, ay] = line[i - 1], [bx, by] = line[i], L = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / L)); b = Math.min(b, Math.hypot(ax + (bx - ax) * t - p[0], ay + (by - ay) * t - p[1])); } return b; };
  const goal = new Map(cand(way[w]).map(([d, i]) => [i, d])); const D = new Map(), F = new Map(), h = new Heap(); for (const [i, s] of layer) { D.set(i, s.c); h.push(s.c, i); } let got = 0; const nl = new Map();
  while (h.size && got < goal.size) { const [d, u] = h.pop(); if (d > D.get(u)) continue; if (goal.has(u) && !nl.has(u)) { got++; const seg = [u]; let x = u; while (F.has(x)) { x = F.get(x); seg.push(x); } nl.set(u, { c: d + goal.get(u) * 0.3, prev: layer.get(x), seg: seg.reverse() }); if (got >= 6) break; }
    for (const e of g.out[u]) { const q = sd(P[e.to]); if (q > 900) continue; const nd = d + e.len * (e.fac ? 1 : 2.5 * e.c) * (q > 70 ? 1.6 : 1); if (nd < (D.get(e.to) ?? 1e12)) { D.set(e.to, nd); F.set(e.to, u); h.push(nd, e.to); } } }
  if (!nl.size) { console.log('sin paso en', w, N[path[way[w]]]); continue; } layer = nl; }
let bestS = [...layer.values()].sort((a, b) => a.c - b.c)[0]; const segs = []; for (let s = bestS; s; s = s.prev) segs.push(s.seg); segs.reverse(); let q = []; for (const s of segs) for (const v of s) if (q.at(-1) !== v) q.push(v);
// quitar idas y vueltas inmediatas y bucles cortos (<350 m)
const cum = () => { const c = [0]; for (let i = 1; i < q.length; i++) c.push(c[i - 1] + Math.hypot(P[q[i]][0] - P[q[i - 1]][0], P[q[i]][1] - P[q[i - 1]][1])); return c; };
for (let ch = true; ch;) { ch = false; const c = cum(), last = new Map(); for (let i = 0; i < q.length; i++) { const j = last.get(q[i]); if (j !== undefined && c[i] - c[j] < 350) { q.splice(j, i - j); ch = true; break; } last.set(q[i], i); } }
writeFileSync(cache(outp), JSON.stringify(q));
