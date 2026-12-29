// Agrega al final de una ruta el inicio de otra, recorrido al revés. Para tramos con los dos sentidos: si algún punto no se puede, se detiene.
// uso: node append-back.mjs <nodos.json> <ruta.gpx> <salida.json>
import { load, cache, xy } from './graph.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const [inp, gpx, outp] = process.argv.slice(2);
if (!outp) throw new Error('uso: node append-back.mjs <nodos.json> <ruta.gpx> <salida.json>');
const g = load(), q = JSON.parse(readFileSync(cache(inp))), key = (a, b) => (+a).toFixed(6) + ',' + (+b).toFixed(6), ids = new Map();
for (let i = 0; i < g.n; i++) { const k = key(g.lat[i], g.lon[i]); if (!ids.has(k) || g.out[i].length > g.out[ids.get(k)].length) ids.set(k, i); }
const P = [...readFileSync(gpx, 'utf8').matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)].map((m) => ids.get(key(m[1], m[2])));
// Se unen en el primer punto de la otra ruta que toca el final de esta
const j = P.findIndex((v) => v === q.at(-1) || g.out[q.at(-1)].some((e) => e.to === v)); if (j < 0) throw new Error('Las rutas no se tocan');
const back = P.slice(0, j + 1).reverse(); if (back[0] === q.at(-1)) back.shift();
let u = q.at(-1); for (const v of back) { if (v === undefined || !g.out[u].some((e) => e.to === v)) throw new Error(`No se puede volver desde ${g.lat[u]},${g.lon[u]}`); u = v; }
writeFileSync(cache(outp), JSON.stringify([...q, ...back])); console.log(outp, 'nodos', q.length, '+', back.length);
