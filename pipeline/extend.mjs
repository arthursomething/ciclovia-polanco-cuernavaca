// Alarga una ruta ya trazada hasta un destino, por el camino más corto que respeta los sentidos. También puede cambiar su salida.
// uso: node extend.mjs <nodos.json> <lat,lon de llegada> <salida.json> [lat,lon de salida]
// Con salida: la ruta empieza en el punto más cercano a ella y lo anterior se descarta.
import { load, cache, xy } from './graph.mjs'; import { Heap } from './heap.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const [inp, to, outp, from] = process.argv.slice(2);
if (!outp) throw new Error('uso: node extend.mjs <nodos.json> <lat,lon de llegada> <salida.json> [lat,lon de salida]');
const g = load(), D2 = (i, p) => { const q = xy(g.lat[i], g.lon[i]); return Math.hypot(q[0] - p[0], q[1] - p[1]); };
const closest = (ids, s) => { const p = xy(...s.split(',').map(Number)); let b = -1, bd = 60; for (const i of ids) { const d = D2(i, p); if (d < bd) { bd = d; b = i; } } if (b < 0) throw new Error(`Nada a menos de 60 m de ${s}`); return b; };
const all = function* () { for (let i = 0; i < g.n; i++) if (g.out[i].length) yield i; };
let q = JSON.parse(readFileSync(cache(inp))); if (from) q = q.slice(q.indexOf(closest(q, from)));
const start = q.at(-1), end = closest(all(), to), D = new Map([[start, 0]]), F = new Map(), h = new Heap(); h.push(0, start);
// En la ciclovía cuenta la distancia; en la calle, la distancia por lo incómoda que es
while (h.size) { const [d, u] = h.pop(); if (u === end) break; if (d > D.get(u)) continue; for (const e of g.out[u]) { const n = d + e.len * (e.fac ? 1 : e.c); if (n < (D.get(e.to) ?? 1e12)) { D.set(e.to, n); F.set(e.to, u); h.push(n, e.to); } } }
if (!F.has(end)) throw new Error('No hay camino hasta la llegada con los datos descargados');
const tail = [end]; while (F.has(tail[0])) tail.unshift(F.get(tail[0]));
writeFileSync(cache(outp), JSON.stringify([...q, ...tail.slice(1)])); console.log(outp, 'nodos', q.length, '+', tail.length - 1);
