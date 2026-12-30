import type { LatLon } from './data';
import { $ } from './ui';

/*
  Enlaces para abrir la ruta en Google Maps. Google no acepta un trazo por enlace: solo inicio, fin y
  hasta 9 paradas, y él calcula el camino entre ellas. Por eso se eligen las paradas que mejor amarran
  el trazo, y las rutas largas se parten en tramos.
  https://developers.google.com/maps/documentation/urls/get-started#directions-action
*/
const STOPS = 9;
const STAGE_KM = 20;

interface Stage { km0: number; km1: number; url: string }

/** Índices de las paradas entre a y b: las que dejan menos trazo lejos de la línea recta entre paradas. */
function pick(path: LatLon[], a: number, b: number): number[] {
  const kx = 111320 * Math.cos((path[a][0] * Math.PI) / 180), ky = 110574;
  const p = path.slice(a, b + 1).map(([la, lo]) => [lo * kx, la * ky]);
  const n = p.length, legs = Math.min(STOPS + 1, n - 1);
  const ds = p.map((q, i) => (i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0));
  const cost = (i: number, j: number) => {
    const dx = p[j][0] - p[i][0], dy = p[j][1] - p[i][1], l2 = dx * dx + dy * dy;
    let c = 0;
    for (let k = i + 1; k < j; k++) {
      const t = l2 ? Math.max(0, Math.min(1, ((p[k][0] - p[i][0]) * dx + (p[k][1] - p[i][1]) * dy) / l2)) : 0;
      c += Math.hypot(p[k][0] - p[i][0] - t * dx, p[k][1] - p[i][1] - t * dy) * (ds[k] + ds[k + 1]);
    }
    return c;
  };
  const C = p.map((_, i) => p.map((_, j) => (j > i ? cost(i, j) : 0)));
  let best = p.map((_, j) => (j ? C[0][j] : 0));
  const from: number[][] = [];
  for (let leg = 2; leg <= legs; leg++) {
    const next = best.map(() => Infinity), prev = best.map(() => 0);
    for (let j = leg; j < n; j++) for (let i = leg - 1; i < j; i++) {
      const c = best[i] + C[i][j];
      if (c < next[j]) { next[j] = c; prev[j] = i; }
    }
    from.push(prev);
    best = next;
  }
  const out: number[] = [];
  for (let j = n - 1, l = from.length - 1; l >= 0; l--) { j = from[l][j]; out.unshift(a + j); }
  return out;
}

const at = (p: LatLon) => `${p[0]},${p[1]}`;

/** cum: metros acumulados en cada punto del trazo. */
function stages(path: LatLon[], cum: number[]): Stage[] {
  const total = cum[cum.length - 1], n = Math.ceil(total / 1000 / STAGE_KM);
  const cut = Array.from({ length: n + 1 }, (_, i) => (i === n ? path.length - 1 : cum.findIndex((m) => m >= (total * i) / n)));
  return cut.slice(1).map((b, i) => {
    const a = cut[i];
    const q = new URLSearchParams({ api: '1', origin: at(path[a]), destination: at(path[b]), travelmode: 'bicycling', waypoints: pick(path, a, b).map((k) => at(path[k])).join('|') });
    return { km0: cum[a] / 1000, km1: cum[b] / 1000, url: `https://www.google.com/maps/dir/?${q}` };
  });
}

const PIN = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M8 14.5S3 10 3 6.5a5 5 0 0 1 10 0C13 10 8 14.5 8 14.5Z"/><circle cx="8" cy="6.5" r="1.7"/></svg>';
const LABEL = `${PIN}Abrir en Google Maps`;
const NEW_TAB = 'target="_blank" rel="noopener"';

export function renderGmaps(path: LatLon[], cum: number[]) {
  const s = stages(path, cum);
  $('#gmaps').innerHTML = s.length === 1
    ? `<a class="btn" href="${s[0].url}" ${NEW_TAB}>${LABEL}</a>`
    : `<details><summary class="btn">${LABEL}</summary>` +
      `<p class="note">Google Maps solo acepta unas cuantas paradas, así que va en ${s.length} partes. Ojo: puede cambiar alguna calle.</p>` +
      `<div class="parts">${s.map((x, i) => `<a href="${x.url}" ${NEW_TAB}><b>Parte ${i + 1}</b><span>km ${x.km0.toFixed(1)} a ${x.km1.toFixed(1)}</span></a>`).join('')}</div></details>`;
}
