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

/** Corta el trazo en partes iguales de hasta `km` kilómetros. cum: metros acumulados en cada punto. */
function split(path: LatLon[], cum: number[], km: number, url: (a: number, b: number) => string): Stage[] {
  const total = cum[cum.length - 1], n = Math.ceil(total / 1000 / km);
  const cut = Array.from({ length: n + 1 }, (_, i) => (i === n ? path.length - 1 : cum.findIndex((m) => m >= (total * i) / n)));
  return cut.slice(1).map((b, i) => ({ km0: cum[cut[i]] / 1000, km1: cum[b] / 1000, url: url(cut[i], b) }));
}
const google = (path: LatLon[], cum: number[]) => split(path, cum, STAGE_KM, (a, b) =>
  `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', origin: at(path[a]), destination: at(path[b]), travelmode: 'bicycling', waypoints: pick(path, a, b).map((k) => at(path[k])).join('|') })}`);

/*
  Mapas de Apple solo da ruta en bici de un punto a otro: con paradas en medio responde error (probado en diciembre de 2026).
  Por eso va en tramos de 5 km, que casi no se separan del trazo; con 10 km ya toma atajos. En las letras, solo lleva al inicio.
  https://developer.apple.com/documentation/mapkit/unified-map-urls
*/
const APPLE_KM = 5;
const APPLE = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
const appleUrl = (to: LatLon, from?: LatLon) => `https://maps.apple.com/directions?${from ? `source=${at(from)}&` : ''}destination=${at(to)}&mode=cycling`;
const apple = (path: LatLon[], cum: number[]) => split(path, cum, APPLE_KM, (a, b) => appleUrl(path[b], path[a]));

const NEW_TAB = 'target="_blank" rel="noopener"';
const km = (v: number) => v.toFixed(v % 1 < 0.05 || v % 1 > 0.95 ? 0 : 1);
const parts = (s: Stage[]) => s.map((x, i) => `<a href="${x.url}" ${NEW_TAB}><b>Parte ${i + 1}</b><span>km ${km(x.km0)} a ${km(x.km1)}</span></a>`).join('');
const toggle = (id: string, label: string, name: string) => `<button class="btn" type="button" aria-expanded="false" aria-controls="${id}" aria-label="${label}">${name}</button>`;

/** Botones para llevarse la ruta: Google Maps, Mapas de Apple (solo en iPhone, iPad y Mac) y el archivo GPX. */
export function renderMaps(path: LatLon[], cum: number[], gpx: string, letter: boolean) {
  const g = google(path, cum), box = $('#maps');
  const buttons = [g.length === 1
    ? `<a class="btn" href="${g[0].url}" ${NEW_TAB} aria-label="Abrir en Google Maps">Google Maps</a>`
    : toggle('maps-google', 'Abrir en Google Maps, por partes', 'Google Maps')];
  if (APPLE) buttons.push(letter
    ? `<a class="btn" href="${appleUrl(path[0])}" ${NEW_TAB} aria-label="Ir al inicio con Mapas de Apple">Mapas</a>`
    : toggle('maps-apple', 'Abrir en Mapas de Apple, por partes', 'Mapas'));
  buttons.push(`<a class="btn" href="descargas/${gpx}" download aria-label="Descargar la ruta en GPX">GPX</a>`);

  box.innerHTML = `<p class="note">${APPLE && letter ? 'Ábrela en tu app. Mapas de Apple solo te lleva al inicio, de ahí sigue este mapa.' : 'Ábrela en tu app'}</p><div class="maps-row">${buttons.join('')}</div>` +
    (g.length > 1 ? `<div id="maps-google" hidden><p class="note">Google Maps no deja cargar la ruta completa, por eso está en ${g.length} partes. A veces te manda por otra calle, así que ve comparando con este mapa.</p><div class="parts">${parts(g)}</div></div>` : '') +
    (APPLE && !letter ? `<div id="maps-apple" hidden><p class="note">Mapas de Apple no deja cargar la ruta completa, por eso está en partes de unos ${APPLE_KM} km. A veces te manda por otra calle, así que ve comparando con este mapa.</p><div class="parts"><a class="wide" href="${appleUrl(path[0])}" ${NEW_TAB}><b>Ir al inicio</b><span>desde donde estás</span></a>${parts(apple(path, cum))}</div></div>` : '');

  const tabs = [...box.querySelectorAll<HTMLButtonElement>('button[aria-controls]')];
  tabs.forEach((b) => b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    tabs.forEach((x) => { const on = x === b && open; x.setAttribute('aria-expanded', String(on)); $('#' + x.getAttribute('aria-controls')).hidden = !on; });
  }));
}
