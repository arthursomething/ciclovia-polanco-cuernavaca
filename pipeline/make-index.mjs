// Índice ligero para la galería + red ciclista de fondo. Correr después de build-route.mjs
import { load } from './graph.mjs'; import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../src/data/', import.meta.url), IDS = ['cuernavaca', 'circuito', 'larga', 'dinamos', 'dinamos-polanco', ...readdirSync(new URL('routes/', dir)).filter((f) => f.startsWith('letra-')).sort().map((f) => f.slice(0, -5))], r = (v, d = 1) => +v.toFixed(d);
const simp = (p, tol) => { const st = [[0, p.length - 1]], k = new Set([0, p.length - 1]); while (st.length) { const [a, b] = st.pop(); let m = 0, mi = 0; const [A, B] = [p[a], p[b]], L = Math.hypot(B[0] - A[0], B[1] - A[1]); for (let i = a + 1; i < b; i++) { const d = L < 1e-6 ? Math.hypot(p[i][0] - A[0], p[i][1] - A[1]) : Math.abs((B[0] - A[0]) * (A[1] - p[i][1]) - (A[0] - p[i][0]) * (B[1] - A[1])) / L; if (d > m) { m = d; mi = i; } } if (m > tol) { k.add(mi); st.push([a, mi], [mi, b]); } } return [...k].sort((a, b) => a - b).map((i) => p[i]); };
const out = {};
for (const id of IDS) { const f = new URL(`routes/${id}.json`, dir), D = JSON.parse(readFileSync(f)); if (D.network) { delete D.network; writeFileSync(f, JSON.stringify(D)); }
  const street = D.unclear.reduce((a, u) => a + u.len, 0) / 1000, mix = D.mix ?? [r(street), r(D.total_km - street), 0, 0], crimes = D.crime.reduce((a, c) => a + c.total, 0), n = 72;
  const spark = Array.from({ length: n }, (_, i) => { const c = (i / (n - 1)) * (D.profile.length - 1), s = D.profile.slice(Math.max(0, Math.floor(c) - 3), Math.floor(c) + 4); return Math.round(s.reduce((a, b) => a + b.ele, 0) / s.length); });
  const at = (k) => { let b = 0; D.cum.forEach((c, i) => { if (Math.abs(c - k * 1000) < Math.abs(D.cum[b] - k * 1000)) b = i; }); return { lat: D.path[b][0], lon: D.path[b][1], ele: D.profile[Math.min(D.profile.length - 1, Math.round(k * 10))].ele }; };
  let far = 0; if (id === 'circuito') D.path.forEach((p, i) => { if (p[0] < D.path[far][0]) far = i; });
  // Las demás rutas que cierran (la letra D): el otro punto de clima es el más lejano a la salida
  const closed = id !== 'circuito' && String(D.path[0]) === String(D.path.at(-1)), off = (p) => Math.hypot(p[0] - D.path[0][0], p[1] - D.path[0][1]); if (closed) D.path.forEach((p, i) => { if (off(p) > off(D.path[far])) far = i; });
  const a = at(0), b = id === 'circuito' || closed ? at(D.cum[far] / 1000) : at(D.total_km); if (id === 'cuernavaca') { a.ele = D.ele0; b.ele = D.ele1; }
  out[id] = { km: r(D.total_km), up: D.gain_smooth, streets: D.unclear.length, pct: Math.max(0, Math.round((100 * (D.total_km - mix[0])) / D.total_km)), mix, crimes, ...(D.crime_gaps?.length ? { gapKm: r(D.crime_gaps.reduce((t, [a, b]) => t + b - a, 0)) } : {}), perKm: D.crime_gap ? null : r(crimes / (D.total_km - (D.crime_gaps ?? []).reduce((a, [x, y]) => a + y - x, 0))), eleMin: Math.min(...spark), eleMax: Math.max(...spark), spark, wx: [a, b], line: simp(D.path, id.startsWith('letra-') ? 0.00006 : 0.00025) }; console.log(id, { ...out[id], spark: '', line: out[id].line.length }); }
writeFileSync(new URL('index.json', dir), JSON.stringify(out));
// La red de fondo solo se regenera al pedirlo: con una caché de una sola zona se perdería el resto de la ciudad
if (!process.argv.includes('--red')) { console.log('network.json queda igual (usa --red con la caché de toda la ciudad)'); process.exit(0); }
const g = load(), net = []; for (const w of g.ways.values()) { const has = w.nodes.some((n, i) => i && g.out[g.idx.get(w.nodes[i - 1])]?.some((e) => e.w === w.id && e.fac)); if (has) net.push(simp(w.geometry.map((p) => [p.lat, p.lon]), 0.00004).map((p) => p.map((v) => r(v, 5)))); }
writeFileSync(new URL('network.json', dir), JSON.stringify(net)); console.log('red', net.length, 'vías');
