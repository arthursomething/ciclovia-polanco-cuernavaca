// Crea una ruta nueva recortando el inicio de otra ya calculada. No necesita la caché de OSM.
// uso (desde cualquier carpeta): node cut-route.mjs <origen> <id nuevo> <lat,lon del nuevo inicio> "<título del GPX>"
// Después: sumar el id a make-index.mjs, correrlo, y agregar la ruta a ROUTES en src/data.ts.
import { readFileSync, writeFileSync } from 'node:fs';

const [src, id, startAt, title] = process.argv.slice(2);
if (!title) throw new Error('uso: node cut-route.mjs <origen> <id> <lat,lon> "<título>"');
const route = (n) => new URL(`../src/data/routes/${n}.json`, import.meta.url);
const gpx = (n) => new URL(`../public/descargas/${n}.gpx`, import.meta.url);
const S = JSON.parse(readFileSync(route(src)));
const r = (v, d = 2) => +v.toFixed(d);
const dist = (a, b) => Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180));
const closest = (pts, p) => pts.reduce((best, q, i) => (dist(q, p) < dist(pts[best], p) ? i : best), 0);

// El corte cae en el vértice más cercano al punto pedido
const want = startAt.split(',').map(Number), i0 = closest(S.path, want);
if (dist(S.path[i0], want) > 100) throw new Error(`El punto queda a ${Math.round(dist(S.path[i0], want))} m de la ruta`);
const path = S.path.slice(i0), m0 = S.cum[i0], k0 = m0 / 1000, cum = S.cum.slice(i0).map((c) => c - m0);
const total = r(S.total_km - k0), km = (v) => r(Math.max(0, v - k0));

const pointAt = (m) => {
  let i = cum.findIndex((c) => c >= m);
  if (i < 0) i = cum.length - 1;
  if (i === 0) return path[0];
  const t = (m - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
  return [0, 1].map((k) => r(path[i - 1][k] + (path[i][k] - path[i - 1][k]) * t, 6));
};

// Puntos: se quedan los que están después del corte. Tramos: además se recorta el que lo cruza
const points = (list) => (list ?? []).filter((o) => o.km >= k0).map((o) => ({ ...o, km: km(o.km) }));
const spans = (list, at) => (list ?? []).filter((o) => o.km1 > k0).map((o) => ({ ...o, km0: km(o.km0), km1: km(o.km1), ...(o.km0 < k0 ? { [at]: path[0] } : {}) }));

// Perfil cada 100 m, interpolado del original
const eleAt = (k) => {
  const i = Math.min(S.profile.length - 1, Math.max(1, S.profile.findIndex((p) => p.km >= k) === -1 ? S.profile.length - 1 : S.profile.findIndex((p) => p.km >= k)));
  const a = S.profile[i - 1], b = S.profile[i], t = Math.min(1, (k - a.km) / (b.km - a.km));
  return a.ele + (b.ele - a.ele) * t;
};
const ele = Array.from({ length: Math.floor(total * 10) + 1 }, (_, i) => eleAt(k0 + i / 10));
const smooth = ele.map((_, i) => { const w = ele.slice(Math.max(0, i - 2), i + 3); return w.reduce((a, b) => a + b) / w.length; });
const climb = (v) => v.reduce((a, e, i) => a + (i ? Math.max(0, e - v[i - 1]) : 0), 0);

// Km por tipo de carril: a los del original se les resta lo que quedó fuera
const mix = [...S.mix];
S.infra.forEach(([a, b, f]) => { mix[f] -= Math.max(0, Math.min(b, k0) - a); });

const legs = spans(S.legs, 'pt');
const unclear = spans(S.unclear.map((u) => (u.km0 < k0 ? { ...u, len: Math.round((u.km1 - k0) * 1000) } : u)), 'start');
const kms = Array.from({ length: Math.floor(total) + 1 }, (_, k) => ({ km: k, pt: pointAt(k * 1000), place: legs.find((l) => k >= l.km0 && k <= l.km1)?.name ?? '' }));

const out = {
  ...S, total_km: total,
  gain: Math.round(climb(ele)), gain_smooth: Math.round(climb(smooth)), loss_smooth: Math.round(climb([...smooth].reverse())),
  ele0: Math.round(smooth[0]), ele1: Math.round(smooth.at(-1)), ele_max: Math.round(Math.max(...ele)), ele_min: Math.round(Math.min(...ele)),
  mix: mix.map((v) => r(v, 1)), path, cum, unclear, legs, kms,
  bridges: points(S.bridges), entries: points(S.entries), crossings: points(S.crossings), barriers: points(S.barriers),
  landmarks: points(S.landmarks), metro: points(S.metro),
  infra: S.infra.filter((s) => s[1] > k0).map(([a, b, f]) => [km(a), km(b), f]),
  profile: ele.map((e, i) => ({ km: r(i / 10, 1), ele: Math.round(e) })),
  // Las denuncias conservan sus tramos originales de 500 m; el primero puede quedar más corto
  crime: spans(S.crime, 'pt'),
};
writeFileSync(route(id), JSON.stringify(out));

// GPX: mismos puntos que el original, desde el corte
const G = readFileSync(gpx(src), 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const trk = G.match(/<trkpt[^>]*>.*?<\/trkpt>/gs);
const at = trk.map((t) => t.match(/lat="([^"]+)" lon="([^"]+)"/).slice(1).map(Number));
const wpt = (G.match(/<wpt.*?<\/wpt>/gs) ?? []).map((w) => [w, +w.match(/km ([\d.]+):/)[1]]).filter(([, k]) => k >= k0).map(([w, k]) => w.replace(/km [\d.]+:/, `km ${km(k)}:`));
const head = G.slice(0, G.search(/<wpt|<trk>/)).replace(/<name>.*?<\/name>/, () => `<name>${esc(title)}</name>`);
writeFileSync(gpx(id), `${head}${wpt.join('\n')}\n<trk><name>${esc(title)}</name><trkseg>\n${trk.slice(closest(at, path[0])).join('\n')}\n</trkseg></trk></gpx>\n`);

console.log(id, { km: total, recortado: r(k0), mix: out.mix, sube: out.gain_smooth, baja: out.loss_smooth, ele: [out.ele0, out.ele1], primerTramoDenuncias: S.crime.find((c) => c.km1 > k0) });
