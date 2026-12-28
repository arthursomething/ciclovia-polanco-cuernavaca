// Puntos guía para recorrer una ruta existente al revés. No basta con voltear la línea: hay calles de un solo sentido.
// uso: node turn-around.mjs <ruta.gpx> <lat,lon de salida> <nombre> <lat,lon de llegada>
// Deja <nombre>-corredor.json en cache/, la entrada de anchor.mjs.
import { cache, xy } from './graph.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const [gpx, from, name, to] = process.argv.slice(2);
if (!to) throw new Error('uso: node turn-around.mjs <ruta.gpx> <lat,lon de salida> <nombre> <lat,lon de llegada>');
const P = [...readFileSync(gpx, 'utf8').matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)].map((m) => xy(+m[1], +m[2])).reverse();
const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const at = (s) => { const p = xy(...s.split(',').map(Number)), i = P.reduce((b, q, i) => (D(q, p) < D(P[b], p) ? i : b), 0); if (D(P[i], p) > 100) throw new Error(`${s} queda a ${Math.round(D(P[i], p))} m de la ruta`); return i; };
// Un punto cada ~100 m
const i0 = at(from), i1 = at(to), N = [P[i0]]; let acc = 0;
for (let i = i0 + 1; i <= i1; i++) { acc += D(P[i], P[i - 1]); if (acc >= 100 || i === i1) { N.push(P[i]); acc = 0; } }
writeFileSync(cache(`${name}-corredor.json`), JSON.stringify({ N })); console.log(name, N.length, 'puntos guía');
