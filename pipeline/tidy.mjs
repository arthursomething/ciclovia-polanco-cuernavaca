// Quita rodeos por calle: donde la ruta sale de la ciclovía y da una vuelta que casi todo es calle, toma el camino directo.
// uso: node tidy.mjs <nodos.json> <salida.json>
import { load, cache } from './graph.mjs'; import { Heap } from './heap.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const [inp, outp] = process.argv.slice(2), g = load(); let q = JSON.parse(readFileSync(cache(inp)));
const W = (e) => e.len * (e.fac ? 1 : 2 * e.c), edge = (a, b) => g.out[a].filter((e) => e.to === b).sort((x, y) => (y.fac > 0) - (x.fac > 0) || x.len - y.len)[0];
const direct = (a, goals, max) => { const D = new Map([[a, 0]]), F = new Map(), h = new Heap(), got = new Map(); h.push(0, a); while (h.size && got.size < goals.size) { const [d, u] = h.pop(); if (d > D.get(u)) continue; if (goals.has(u) && !got.has(u)) got.set(u, d); for (const e of g.out[u]) { const n = d + W(e); if (n < max && n < (D.get(e.to) ?? 1e12)) { D.set(e.to, n); F.set(e.to, u); h.push(n, e.to); } } } return { got, back: (x) => { const r = [x]; while (F.has(r[0])) r.unshift(F.get(r[0])); return r; } }; };
for (let again = true; again;) { again = false; const L = [0], S = [0], C = [0]; for (let i = 1; i < q.length; i++) { const e = edge(q[i - 1], q[i]); L.push(L[i - 1] + e.len); S.push(S[i - 1] + (e.fac ? 0 : e.len)); C.push(C[i - 1] + W(e)); }
  let best = null; for (let i = 0; i < q.length - 1; i++) { if (S[i + 1] === S[i] || (i && S[i] > S[i - 1])) continue; // solo donde empieza un tramo por calle
    const goals = new Map(); for (let j = i + 1; j < q.length && L[j] - L[i] < 5000; j++) if (L[j] - L[i] > 600 && S[j] - S[i] > 0.5 * (L[j] - L[i])) goals.set(q[j], j); if (!goals.size) continue;
    const r = direct(q[i], goals, 9000); for (const [v, d] of r.got) { const j = goals.get(v), save = C[j] - C[i] - d; if (save > 800 && (!best || save > best.save)) best = { save, i, j, p: r.back(v) }; } }
  if (best) { console.log(`km ${(L[best.i] / 1000).toFixed(1)}: rodeo de ${Math.round(L[best.j] - L[best.i])} m`); q = [...q.slice(0, best.i), ...best.p, ...q.slice(best.j + 1)]; again = true; } }
writeFileSync(cache(outp), JSON.stringify(q));
