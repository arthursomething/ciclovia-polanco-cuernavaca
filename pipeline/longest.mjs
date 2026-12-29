// Camino simple más largo (no pasa dos veces por el mismo punto): recocido simulado con desvíos aleatorios.
// uso: node longest.mjs semilla segundos lambda [camino inicial] [nodos fijos]
// Nodos fijos (los imprime anchor.mjs): no se mueven la salida ni la llegada, y el camino no deja de pasar por ellos.
import { cache } from './graph.mjs'; import { Heap } from './heap.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const [seed, secs, LAM] = process.argv.slice(2).map(Number);
const PIN = process.argv[6]?.split(',').map(Number);
const { N, E } = JSON.parse(readFileSync(cache('corridors.json'))), C = JSON.parse(readFileSync(cache('connectors.json')));
let s = seed * 7919 + 1; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const adj = N.map(() => []); // [to, ciclovía, calle]
E.forEach((e) => { adj[e.a].push([e.b, e.len * e.f, e.len * (1 - e.f)]); adj[e.b].push([e.a, e.len * e.r, e.len * (1 - e.r)]); });
const seenC = new Set(); C.forEach(([a, b, d]) => { for (const [x, y] of [[a, b]]) { const k = x * 1e5 + y; if (!seenC.has(k)) { seenC.add(k); adj[x].push([y, 0, d]); } } });
const val = (e) => e[1] - LAM * e[2], E2 = new Map(); adj.forEach((l, i) => l.forEach((e) => { const k = i * 1e5 + e[0]; if (!E2.has(k) || val(e) > val(E2.get(k))) E2.set(k, e); }));
const MISS = [0, 0, 3000], get = (a, b) => E2.get(a * 1e5 + b) || MISS;
const score = (p) => { let v = 0; for (let i = 1; i < p.length; i++) v += val(get(p[i - 1], p[i])); return v; };
const ban = new Uint8Array(N.length), dist = new Float64Array(N.length), from = new Int32Array(N.length), st = new Int32Array(N.length); let tick = 0;
function route(a, b, noise) { tick++; const h = new Heap(); dist[a] = 0; st[a] = tick; from[a] = -1; h.push(0, a); let cnt = 0; while (h.size) { const [d, u] = h.pop(); if (u === b) { const r = []; for (let x = b; x >= 0; x = from[x]) r.push(x); return r.reverse(); } if (d > dist[u]) continue; if (++cnt > 900) return null; for (const e of adj[u]) { const v = e[0]; if (ban[v] && v !== b) continue; const nd = d + e[1] * (0.15 + noise * rnd()) + e[2] * LAM * 1.5 + 5; if (st[v] !== tick || nd < dist[v]) { st[v] = tick; dist[v] = nd; from[v] = u; h.push(nd, v); } } } return null; }
let path = process.argv[5] ? JSON.parse(readFileSync(cache(process.argv[5]))) : [Math.floor(rnd() * N.length)], cur = path.length > 1 ? score(path) : 0, best = path.slice(), bs = cur; const t0 = Date.now(); let it = 0; const T0 = process.argv[5] ? 500 : 1500; let T = T0;
while (true) { if ((it++ & 63) === 0) { const f = (Date.now() - t0) / 1000 / secs; if (f >= 1) break; T = T0 * Math.pow(0.012, (f * 3) % 1); if (f > 0.66 && !globalThis.z) { globalThis.z = 1; path = best.slice(); cur = bs; } }
  const n = path.length, r = rnd(); let cand;
  const pick = (c, R) => { for (let k = 0; k < 40; k++) { const w = Math.floor(rnd() * N.length); if (Math.hypot(N[w][0] - N[c][0], N[w][1] - N[c][1]) < R && !ban[w]) return w; } return -1; };
  const R = [600, 1500, 4000, 9000][Math.floor(rnd() * 4)];
  if (!PIN && (n < 3 || r < 0.2)) { const cut = Math.floor(rnd() * Math.min(n, 60)), tail = rnd() < 0.5; const keep = tail ? path.slice(0, n - cut) : path.slice(cut); if (!keep.length) continue; for (const x of keep) ban[x] = 1; const end = tail ? keep.at(-1) : keep[0]; const w = pick(end, R * 1.5); let q = null; if (w >= 0) q = tail ? route(end, w, 2) : route(w, end, 2); for (const x of keep) ban[x] = 0; if (!q) continue; cand = tail ? keep.concat(q.slice(1)) : q.slice(0, -1).concat(keep); }
  else { const i = Math.floor(rnd() * (n - 1)), j = Math.min(n - 1, i + 1 + Math.floor(rnd() * rnd() * 70)); if (PIN && path.slice(i + 1, j).some((x) => PIN.includes(x))) continue; const A = path.slice(0, i + 1), B = path.slice(j); for (const x of A) ban[x] = 1; for (const x of B) ban[x] = 1; let q = null; if (rnd() < 0.25) q = route(path[i], path[j], 3); else { const w = pick(path[i], R); if (w >= 0) { const q1 = route(path[i], w, 2); if (q1) { for (const x of q1) ban[x] = 1; const q2 = route(w, path[j], 2); for (const x of q1) ban[x] = 0; if (q2) q = q1.concat(q2.slice(1)); } } } for (const x of A) ban[x] = 0; for (const x of B) ban[x] = 0; if (!q) continue; cand = A.concat(q.slice(1, -1), B); }
  const sc = score(cand); if (sc > cur || rnd() < Math.exp((sc - cur) / T)) { path = cand; cur = sc; if (sc > bs) { bs = sc; best = cand.slice(); } } }
let cy = 0, stt = 0; for (let i = 1; i < best.length; i++) { const e = get(best[i - 1], best[i]); cy += e[1]; stt += e[2]; }
if (new Set(best).size !== best.length) throw new Error('repite nodos');
writeFileSync(cache(`long-${LAM}-${seed}${PIN ? '-fijo' : ''}.json`), JSON.stringify(best)); console.log(`lam ${LAM} seed ${seed}: ${((cy + stt) / 1000).toFixed(1)} km, ciclovía ${((100 * cy) / (cy + stt)).toFixed(1)}%, it ${it}`);
