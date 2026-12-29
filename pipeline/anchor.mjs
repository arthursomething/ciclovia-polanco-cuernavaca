// Convierte una ruta guía en un camino inicial sobre los corredores, para que longest.mjs la mejore sin mover sus extremos.
// uso: node anchor.mjs <nombre>-corredor.json <salida.json> [lat,lon de un paso obligado ...]
// Imprime los nodos fijos que se le pasan a longest.mjs: salida, pasos obligados y llegada.
import { cache, xy } from './graph.mjs'; import { Heap } from './heap.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const [guide, outp, ...via] = process.argv.slice(2), G = JSON.parse(readFileSync(cache(guide))).N;
const { N, E } = JSON.parse(readFileSync(cache('corridors.json'))), C = JSON.parse(readFileSync(cache('connectors.json')));
const adj = N.map(() => []); E.forEach((e) => { adj[e.a].push([e.b, e.len * (3 - 2 * e.f)]); adj[e.b].push([e.a, e.len * (3 - 2 * e.r)]); }); C.forEach(([a, b, d]) => adj[a].push([b, d * 3]));
const near = (p) => N.reduce((b, q, i) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(N[b][0] - p[0], N[b][1] - p[1]) ? i : b), 0), off = (i, p) => Math.round(Math.hypot(N[i][0] - p[0], N[i][1] - p[1]));
const go = (a, b, ban) => { const D = new Map([[a, 0]]), F = new Map(), h = new Heap(); h.push(0, a); while (h.size) { const [d, u] = h.pop(); if (u === b) { const r = [b]; while (F.has(r[0])) r.unshift(F.get(r[0])); return r; } if (d > D.get(u)) continue; for (const [v, l] of adj[u]) { if (ban.has(v) && v !== b) continue; const n = d + l; if (n < (D.get(v) ?? 1e12)) { D.set(v, n); F.set(v, u); h.push(n, v); } } } return null; };
const fixed = [near(G[0]), ...via.map((v) => near(xy(...v.split(',').map(Number)))), near(G.at(-1))];
console.error('distancia al punto pedido (m):', off(fixed[0], G[0]), ...via.map((v, i) => off(fixed[i + 1], xy(...v.split(',').map(Number)))), off(fixed.at(-1), G.at(-1)));
// Pasa por los puntos guía que se pueda sin repetir corredor; los que obligarían a repetir se saltan
const ends = new Set(fixed); let path = [fixed[0]];
const stops = G.map(near).filter((n, i, l) => n !== l[i - 1]); let next = 1;
for (const s of [...stops, fixed.at(-1)]) { const pin = fixed.indexOf(s); if (path.includes(s) || (pin > 0 && pin !== next)) continue; const ban = new Set([...path, ...[...ends].filter((x) => x !== s && !path.includes(x))]), q = go(path.at(-1), s, ban); if (!q || (pin < 0 && fixed.slice(next).some((f) => !go(s, f, new Set([...path, ...q]))))) continue; path.push(...q.slice(1)); if (pin > 0) next++; }
if (next !== fixed.length) throw new Error('El camino inicial no llega a todos los puntos fijos');
writeFileSync(cache(outp), JSON.stringify(path)); console.log(fixed.join(','));
