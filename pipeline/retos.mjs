// Los 12 retos del año: cada uno es La más larga desde Huipulco, cortada más adelante que el mes anterior.
// uso: node retos.mjs && node make-index.mjs   (correr cada vez que cambie larga.json)
import { readFileSync, writeFileSync } from 'node:fs';
/** Mes y kilómetro donde termina. Los nombres y textos de cada meta están en src/data.ts. */
const FIN = [['enero', 14.8], ['febrero', 29.6], ['marzo', 44.5], ['abril', 59.2], ['mayo', 73.6], ['junio', 89.54], ['julio', 104.83], ['agosto', 118.3], ['septiembre', 133.1], ['octubre', 147.9], ['noviembre', 164.1], ['diciembre', null]];
const routes = new URL('../src/data/routes/', import.meta.url), gpxDir = new URL('../public/descargas/', import.meta.url);
const L = JSON.parse(readFileSync(new URL('larga.json', routes))), gpx = readFileSync(new URL('larga.gpx', gpxDir), 'utf8');
const r = (v, d = 2) => +v.toFixed(d), rad = Math.PI / 180;
const dist = (a, b) => 2 * 6371000 * Math.asin(Math.sqrt(Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2));
const mid = (a, b, t) => [r(a[0] + (b[0] - a[0]) * t, 5), r(a[1] + (b[1] - a[1]) * t, 5)];

const trk = [...gpx.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"><ele>.*?<\/trkpt>/g)].map((m) => ({ text: m[0], p: [+m[1], +m[2]] }));
let run = 0; trk.forEach((t, i) => { if (i) run += dist(trk[i - 1].p, t.p); t.m = run; });
const fit = L.cum.at(-1) / run; // el GPX y el trazo miden casi lo mismo; se igualan para cortar en el mismo punto

for (const [mes, fin] of FIN) {
  const end = fin ?? L.total_km, m = fin == null ? L.cum.at(-1) : end * 1000, upTo = (a) => a.filter((x) => x.km <= end), clip = (a) => a.filter((x) => x.km0 < end - 0.005).map((x) => ({ ...x, km1: Math.min(x.km1, end) }));
  const pairs = (a) => a.filter((x) => x[0] < end - 0.005).map(([a0, a1, ...f]) => [a0, Math.min(a1, end), ...f]);
  const n = L.cum.findIndex((c) => c >= m), last = mid(L.path[n - 1], L.path[n], (m - L.cum[n - 1]) / (L.cum[n] - L.cum[n - 1]));
  const path = [...L.path.slice(0, n), last], cum = [...L.cum.slice(0, n), Math.round(m)];
  const profile = upTo(L.profile), ele = profile.map((p) => p.ele), sm = ele.map((_, i) => { const s = ele.slice(Math.max(0, i - 2), i + 3); return s.reduce((a, b) => a + b) / s.length; });
  let raw = 0, gain = 0, loss = 0; for (let i = 1; i < sm.length; i++) { const d = sm[i] - sm[i - 1]; if (d > 0) gain += d; else loss -= d; raw += Math.max(0, ele[i] - ele[i - 1]); }
  const infra = pairs(L.infra), mix = [0, 0, 0, 0]; infra.forEach(([a, b, f]) => { mix[f] += b - a; });
  // Un tramo por calle que queda cortado conserva su inicio y termina en la meta
  const unclear = clip(L.unclear).map((u) => (u.km1 === end && fin != null ? { ...u, len: Math.round((end - u.km0) * 1000), end: last } : u));
  // Cada estación está una vez, en el paso más cercano de la ruta completa; si ese paso queda después de la meta, se busca uno anterior
  const near = (s) => { let best = [Infinity, 0]; path.forEach((p, i) => { const d = dist(p, [s.lat, s.lon]); if (d < best[0]) best = [d, cum[i]]; }); return { ...s, dist: Math.round(best[0]), km: r(best[1] / 1000) }; };
  const metro = [...upTo(L.metro), ...L.metro.filter((s) => s.km > end).map(near).filter((s) => s.dist < 350)].sort((a, b) => a.km - b.km);
  const id = `reto-${mes}`;
  const out = fin == null ? L : {
    ...L, total_km: end, gain: Math.round(raw), gain_smooth: Math.round(gain), loss_smooth: Math.round(loss), ele1: Math.round(sm.at(-1)), ele_max: Math.max(...ele), ele_min: Math.min(...ele), mix: mix.map((v) => r(v, 1)),
    path, cum, unclear, bridges: upTo(L.bridges), entries: upTo(L.entries), crossings: upTo(L.crossings), barriers: upTo(L.barriers), profile,
    crime: L.crime.filter((c) => (c.km0 + c.km1) / 2 <= end), landmarks: upTo(L.landmarks), kms: upTo(L.kms), legs: clip(L.legs), infra, metro, crime_gaps: pairs(L.crime_gaps ?? []),
  };
  writeFileSync(new URL(`${id}.json`, routes), JSON.stringify(out));
  const pts = trk.filter((t) => t.m * fit <= m + 1).map((t) => t.text), title = `Reto de ${mes}`;
  if (fin != null) pts.push(`<trkpt lat="${last[0].toFixed(6)}" lon="${last[1].toFixed(6)}"><ele>${out.ele1}</ele></trkpt>`);
  const wpts = [...gpx.matchAll(/<wpt .*?<name>km ([\d.]+):.*?<\/wpt>/g)].filter((w) => +w[1] < end - 0.005).map((w) => w[0]);
  const head = gpx.slice(0, gpx.indexOf('<wpt')).replace(/<name>.*?<\/name>/, `<name>${title}</name>`);
  writeFileSync(new URL(`${id}.gpx`, gpxDir), `${head}${wpts.join('\n')}\n<trk><name>${title}</name><trkseg>\n${pts.join('\n')}\n</trkseg></trk></gpx>\n`);
  console.log(id, out.total_km, 'km, sube', out.gain_smooth, 'mezcla', out.mix.join('/'), 'metros', out.metro.length, 'puntos', out.path.length, 'gpx', pts.length);
}
