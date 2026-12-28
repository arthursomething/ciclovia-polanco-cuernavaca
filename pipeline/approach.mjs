// Camino más corto por calles reales desde un punto hasta una ruta que ya existe, respetando sentidos.
// uso: node approach.mjs <ruta destino> <lat,lon de salida> <salida.json>
// Necesita cache/roads.json y cache/cycle.json (basta con la zona entre la salida y la ruta).
import { load, cache, xy } from './graph.mjs'; import { Heap } from './heap.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const [target, from, outp] = process.argv.slice(2);
if (!outp) throw new Error('uso: node approach.mjs <ruta destino> <lat,lon> <salida.json>');
const g = load(), T = JSON.parse(readFileSync(new URL(`../src/data/routes/${target}.json`, import.meta.url)));
const P = g.lat.map((a, i) => xy(a, g.lon[i])), cell = new Map(), K = (x, y) => Math.floor(x / 60) + ',' + Math.floor(y / 60);
P.forEach((p, i) => { if (!g.out[i].length) return; const k = K(...p); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
const near = (lat, lon, max) => { const p = xy(lat, lon); let b = -1, bd = max; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const i of cell.get(K(p[0] + u * 60, p[1] + v * 60)) || []) { const d = Math.hypot(P[i][0] - p[0], P[i][1] - p[1]); if (d < bd) { bd = d; b = i; } } return b; };
const start = near(...from.split(',').map(Number), 50); if (start < 0) throw new Error('No hay calle a menos de 50 m de la salida');
// La ruta guarda sus vértices con 5 decimales: 2 m bastan para reconocer el mismo nodo de OSM
const goal = new Map(); T.path.forEach((p, i) => { const n = near(...p, 2); if (n >= 0 && !goal.has(n)) goal.set(n, T.cum[i]); });
const D = new Map([[start, 0]]), F = new Map(), h = new Heap(); h.push(0, start); let end = -1;
while (h.size) { const [d, u] = h.pop(); if (d > D.get(u)) continue; if (goal.has(u)) { end = u; break; }
  // En la ciclovía cuenta la distancia; en la calle, la distancia por lo incómoda que es
  for (const e of g.out[u]) { const n = d + e.len * (e.fac ? 1 : e.c); if (n < (D.get(e.to) ?? 1e12)) { D.set(e.to, n); F.set(e.to, u); h.push(n, e.to); } } }
if (end < 0) throw new Error('No hay camino hasta la ruta con los datos descargados');
const q = [end]; while (F.has(q[0])) q.unshift(F.get(q[0]));
writeFileSync(cache(outp), JSON.stringify(q));
console.log(`entra a ${target} en el km ${(goal.get(end) / 1000).toFixed(2)}: ${g.lat[end]},${g.lon[end]}`);
