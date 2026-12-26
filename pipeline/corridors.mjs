// Reduce la red ciclista a corredores (ejes): los dos sentidos de una avenida quedan como uno solo.
// Método: rasterizar + dilatar + adelgazar (Zhang-Suen) + extraer grafo.
import { load, png, cache, xy, KX, KY, LAT0 } from './graph.mjs';
import { writeFileSync } from 'node:fs';
const g = load();
const PX = 8, DIL = 34, PIECE = 250;
const cyc = [];
for (let a = 0; a < g.n; a++) for (const e of g.out[a]) if (e.fac) cyc.push([...xy(g.lat[a], g.lon[a]), ...xy(g.lat[e.to], g.lon[e.to]), e.fac]);
let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
for (const c of cyc) { x0 = Math.min(x0, c[0], c[2]); x1 = Math.max(x1, c[0], c[2]); y0 = Math.min(y0, c[1], c[3]); y1 = Math.max(y1, c[1], c[3]); }
x0 -= 100; y0 -= 100; const W = Math.ceil((x1 - x0 + 100) / PX), H = Math.ceil((y1 - y0 + 100) / PX), im = new Uint8Array(W * H);
const R = Math.ceil(DIL / PX), disk = []; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) if (Math.hypot(i, j) * PX <= DIL) disk.push(j * W + i);
for (const [a, b, c, d] of cyc) { const n = Math.ceil(Math.hypot(c - a, d - b) / 6) + 1; for (let k = 0; k <= n; k++) { const p = Math.floor((b + ((d - b) * k) / n - y0) / PX) * W + Math.floor((a + ((c - a) * k) / n - x0) / PX); for (const o of disk) im[p + o] = 1; } }
// adelgazamiento
let fg = []; for (let i = 0; i < im.length; i++) if (im[i]) fg.push(i);
const nb = [-W, -W + 1, 1, W + 1, W, W - 1, -1, -W - 1];
for (let ch = true; ch;) { ch = false; for (const s of [0, 1]) { const del = []; for (const i of fg) { const p = nb.map((o) => im[i + o]); const B = p.reduce((a, b) => a + b); if (B < 2 || B > 6) continue; let A = 0; for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) A++; if (A !== 1) continue; if (s ? p[0] * p[2] * p[6] || p[0] * p[4] * p[6] : p[0] * p[2] * p[4] || p[2] * p[4] * p[6]) continue; del.push(i); } if (del.length) { ch = true; for (const i of del) im[i] = 0; } } fg = fg.filter((i) => im[i]); }
// grafo del esqueleto: contraer píxeles de cruce contiguos
const deg = (i) => nb.reduce((a, o) => a + im[i + o], 0), P = (i) => [x0 + ((i % W) + 0.5) * PX, y0 + (Math.floor(i / W) + 0.5) * PX];
const node = new Map(), nodes = [];
for (const i of fg) if (deg(i) !== 2 && !node.has(i)) { const id = nodes.length, st = [i], mem = []; node.set(i, id); while (st.length) { const q = st.pop(); mem.push(P(q)); for (const o of nb) if (im[q + o] && !node.has(q + o) && deg(q + o) !== 2) { node.set(q + o, id); st.push(q + o); } } nodes.push([mem.reduce((a, b) => a + b[0], 0) / mem.length, mem.reduce((a, b) => a + b[1], 0) / mem.length]); }
let edges = []; const used = new Set();
for (const [i, id] of node) for (const o of nb) { let q = i + o; if (!im[q] || node.has(q) || used.has(q)) continue; const pts = [nodes[id]]; let prev = i; for (;;) { used.add(q); pts.push(P(q)); const nx = nb.map((o) => q + o).filter((r) => im[r] && r !== prev && !(node.get(r) === id && prev === i && pts.length === 2)); const nn = nx.find((r) => node.has(r)) ?? nx.find((r) => !used.has(r)); if (nn === undefined) break; if (node.has(nn)) { pts.push(nodes[node.get(nn)]); edges.push({ a: id, b: node.get(nn), pts }); break; } prev = q; q = nn; } }
const plen = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
const smooth = (p) => p.map((q, i) => { if (!i || i === p.length - 1) return q; const s = p.slice(Math.max(0, i - 3), i + 4); return [s.reduce((a, b) => a + b[0], 0) / s.length, s.reduce((a, b) => a + b[1], 0) / s.length]; });
edges.forEach((e) => { e.pts = smooth(e.pts); e.len = plen(e.pts); });
edges = edges.filter((e) => e.a !== e.b);
for (let k = 0; k < 3; k++) { const d = new Array(nodes.length).fill(0); edges.forEach((e) => { d[e.a]++; d[e.b]++; }); edges = edges.filter((e) => !(e.len < 90 && (d[e.a] === 1) !== (d[e.b] === 1))); }
// cobertura por sentido: ¿hay carril ciclista a <45 m en esa dirección?
const cell = new Map(), key = (x, y) => Math.floor(x / 50) + ',' + Math.floor(y / 50);
for (const [a, b, c, d, f] of cyc) { const L = Math.hypot(c - a, d - b); if (L < 0.5) continue; const n = Math.ceil(L / 12); for (let k = 0; k <= n; k++) { const x = a + ((c - a) * k) / n, y = b + ((d - b) * k) / n, K = key(x, y); if (!cell.has(K)) cell.set(K, []); cell.get(K).push([x, y, (c - a) / L, (d - b) / L, f]); } }
const cov = (pts) => { const L = plen(pts); const r = [0, 0]; for (let i = 1; i < pts.length; i++) { const [px, py] = pts[i], j = Math.max(0, i - 3), k = Math.min(pts.length - 1, i + 3); let dx = pts[k][0] - pts[j][0], dy = pts[k][1] - pts[j][1]; const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n; const l = Math.hypot(px - pts[i - 1][0], py - pts[i - 1][1]); let f = 0, b = 0; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const q of cell.get(key(px + u * 50, py + v * 50)) || []) { if (Math.hypot(q[0] - px, q[1] - py) > 45) continue; const c = q[2] * dx + q[3] * dy; if (c > 0.7) f = 1; if (c < -0.7) b = 1; } r[0] += f * l; r[1] += b * l; } return r.map((v) => v / L); };
// partir en piezas cortas para permitir enlaces a media cuadra
const N = [], E = []; const map = new Map(); const addN = (p) => N.push(p) - 1, base = (i) => { if (!map.has(i)) map.set(i, addN(nodes[i])); return map.get(i); };
for (const e of edges) { const k = Math.max(1, Math.round(e.len / PIECE)); let cur = base(e.a), pts = [e.pts[0]], acc = 0, done = 0; for (let i = 1; i < e.pts.length; i++) { pts.push(e.pts[i]); acc += Math.hypot(e.pts[i][0] - e.pts[i - 1][0], e.pts[i][1] - e.pts[i - 1][1]); const last = i === e.pts.length - 1; if (last || (acc >= e.len / k && done < k - 1)) { const nx = last ? base(e.b) : addN(e.pts[i]); const [f, b] = cov(pts); E.push({ a: cur, b: nx, len: +plen(pts).toFixed(1), f: +f.toFixed(2), r: +b.toFixed(2), pts: pts.filter((_, i) => i % 4 === 0 || i === pts.length - 1).map((p) => p.map((v) => +v.toFixed(1))) }); cur = nx; pts = [e.pts[i]]; acc = 0; done++; } } }
writeFileSync(cache('corridors.json'), JSON.stringify({ N, E }));
const ll = (p) => [LAT0 + p[1] / KY, -99.15 + p[0] / KX];
console.log('corredores km', (E.reduce((a, e) => a + e.len, 0) / 1000).toFixed(1), 'nodos', N.length, 'piezas', E.length, '| km con carril en ambos sentidos', (E.filter((e) => e.f > 0.8 && e.r > 0.8).reduce((a, e) => a + e.len, 0) / 1000).toFixed(1));
png(cache('corr.png'), [{ lines: E.filter((e) => e.f > 0.8 && e.r > 0.8).map((e) => e.pts.map(ll)), rgb: [20, 130, 70], w: 2 }, { lines: E.filter((e) => !(e.f > 0.8 && e.r > 0.8)).map((e) => e.pts.map(ll)), rgb: [220, 60, 20], w: 2 }, { lines: N.map((p) => { const q = ll(p); return [q, [q[0] + 0.0003, q[1]]]; }), rgb: [0, 0, 0], w: 2 }], [19.28, -99.25, 19.52, -99.08], 1000);
