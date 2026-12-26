// Circuito que da una vuelta completa al centro: Dijkstra con "hojas" (vueltas) sobre el grafo dirigido real.
// uso: node loop.mjs  -> prueba varias combinaciones calle(k) / amplitud(p)
import { load, cache, xy, png } from './graph.mjs'; import { Heap } from './heap.mjs'; import { writeFileSync } from 'node:fs';
const g = load(), CX = xy(19.402, -99.158), P = g.lat.map((a, i) => { const [x, y] = xy(a, g.lon[i]); return [x - CX[0], y - CX[1]]; }), n = g.n;
const [ks, ps, sg] = [process.argv[2].split(',').map(Number), process.argv[3].split(',').map(Number), +process.argv[4]];
// cruce del rayo oeste (y=0, x<0): +1 si se cruza de norte a sur (antihorario), -1 al revés
const cross = (a, b) => { const A = P[a], B = P[b]; if ((A[1] >= 0) === (B[1] >= 0)) return 0; const x = A[0] + ((B[0] - A[0]) * -A[1]) / (B[1] - A[1]); return x < 0 ? (A[1] >= 0 ? 1 : -1) : 0; };
const dist = new Float64Array(n * 3), from = new Int32Array(n * 3);
for (const k of ks) for (const p of ps) { let res = null; const starts = new Set(); for (let a = 0; a < n; a++) if (Math.abs(P[a][1]) < 120 && P[a][0] < -500) for (const e of g.out[a]) if (e.fac && cross(a, e.to)) starts.add(a);
  // una salida por corredor (separadas >150 m)
  const S = []; for (const a of starts) if (!S.some((b) => Math.abs(P[a][0] - P[b][0]) < 150)) S.push(a);
  for (const s0 of S) { dist.fill(Infinity); const h = new Heap(), s = n + s0; dist[s] = 0; from[s] = -1; h.push(0, s); const goal = n * (1 + sg) + s0; let ok = false; while (h.size) { const [d, u] = h.pop(); if (d > dist[u]) continue; if (u === goal) { ok = true; break; } if (res && d > res.cost) break; const a = u % n, sh = (u / n) | 0; for (const e of g.out[a]) { const ns = sh + cross(a, e.to); if (ns < 0 || ns > 2) continue; const r = Math.hypot(P[e.to][0], P[e.to][1]) / 6000; const nd = d + e.len * (e.fac ? 1 : k * e.c) * Math.pow(Math.max(r, 0.15), -p); const v = ns * n + e.to; if (nd < dist[v]) { dist[v] = nd; from[v] = u; h.push(nd, v); } } } if (ok) { const q = []; for (let x = goal; x >= 0; x = from[x]) q.push(x % n); res = { cost: dist[goal], q: q.reverse() }; } }
  if (!res) { console.log(k, p, 'sin circuito'); continue; } let cy = 0, L = 0, ar = 0; for (let i = 1; i < res.q.length; i++) { const e = g.out[res.q[i - 1]].filter((e) => e.to === res.q[i]).sort((a, b) => (b.fac > 0) - (a.fac > 0) || a.len - b.len)[0]; L += e.len; if (e.fac) cy += e.len; const A = P[res.q[i - 1]], B = P[res.q[i]]; ar += (A[0] * B[1] - A[1] * B[0]) / 2; }
  console.log(`k ${k} p ${p} sentido ${sg}: ${(L / 1000).toFixed(1)} km, ciclovía ${((100 * cy) / L).toFixed(1)}%, área ${(Math.abs(ar) / 1e6).toFixed(0)} km², repetidos ${res.q.length - 1 - new Set(res.q).size}`); writeFileSync(cache(`loop-${k}-${p}-${sg}.json`), JSON.stringify(res.q)); }
