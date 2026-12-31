import 'maplibre-gl/dist/maplibre-gl.css';
import { LngLatBounds, Map as Mapa, Marker, NavigationControl, setWorkerUrl, type ExpressionSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { LatLon, RouteData } from './data';
import { cursorAt } from './profile';
import { $, cssVar, fmt } from './ui';

setWorkerUrl(new URL(workerUrl, import.meta.url).href);

/*
  Mapa 3D de una ruta: foto satelital sobre el relieve, sin llaves de API.
  Relieve: Terrain Tiles en AWS (dominio público y fuentes abiertas; en México, INEGI y SRTM).
  https://registry.opendata.aws/terrain-tiles/
*/
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const SAT = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
/** El relieve se dibuja más alto que el real: a esta escala, la subida al Ajusco casi no se notaría. */
const EXAG = 1.5;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Escena { quitar(): void; punto(p: LatLon | null): void; irA(p: LatLon): void; recorrer(): void }

const ll = (p: LatLon): [number, number] => [p[1], p[0]];
const lineString = (pts: LatLon[], calle = false) => ({ type: 'Feature' as const, properties: { calle }, geometry: { type: 'LineString' as const, coordinates: pts.map(ll) } });
const tag = (cls: string, text: string) => { const e = document.createElement('div'); e.className = cls; e.textContent = text; return e; };

export function crear(D: RouteData, loop: boolean, ready: () => void, fail: () => void): Escena {
  const phone = innerWidth <= 820;
  const aside = $('aside');
  const padding = phone ? { top: 50, bottom: 60, left: 30, right: 50 } : { top: 90, bottom: 70, left: aside.offsetLeft + aside.offsetWidth + 40, right: 80 };
  const bounds = D.path.reduce((b, p) => b.extend(ll(p)), new LngLatBounds(ll(D.path[0]), ll(D.path[0])));

  // Trazo partido donde deja de ser ciclovía
  const total = D.cum[D.cum.length - 1];
  const street = (m: number) => D.unclear.some((u) => m >= u.km0 * 1000 - 1 && m <= u.km1 * 1000 + 1);
  const parts: ReturnType<typeof lineString>[] = [];
  let cur: LatLon[] = [D.path[0]], curS = street((D.cum[0] + D.cum[1]) / 2);
  for (let i = 1; i < D.path.length; i++) {
    const s = street((D.cum[i - 1] + D.cum[i]) / 2);
    if (s !== curS) { parts.push(lineString(cur, curS)); cur = [D.path[i - 1]]; curS = s; }
    cur.push(D.path[i]);
  }
  parts.push(lineString(cur, curS));

  const w = (a: number, b: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 9, a, 14, b];
  const map = new Mapa({
    container: 'gl-3d', bounds, pitch: 0, maxPitch: 80, minZoom: 8, maxZoom: 17,
    attributionControl: { compact: false }, canvasContextAttributes: { antialias: true },
    locale: { 'NavigationControl.ZoomIn': 'Acercar', 'NavigationControl.ZoomOut': 'Alejar', 'NavigationControl.ResetBearing': 'Arrastra para girar, toca para ver al norte' },
    style: {
      version: 8,
      sources: {
        sat: { type: 'raster', tiles: [SAT], tileSize: 256, maxzoom: 18, attribution: 'Imágenes © Esri, Maxar' },
        dem: { type: 'raster-dem', tiles: [DEM], tileSize: 256, maxzoom: 13, encoding: 'terrarium', attribution: 'Relieve: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Terrain Tiles</a> (INEGI, SRTM) · Ruta © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' },
        ruta: { type: 'geojson', data: { type: 'FeatureCollection', features: parts } },
      },
      layers: [
        { id: 'fondo', type: 'background', paint: { 'background-color': '#22281f' } },
        { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': -0.15, 'raster-brightness-max': 0.92 } },
        { id: 'borde', type: 'line', source: 'ruta', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': w(6, 12) } },
        { id: 'ciclovia', type: 'line', source: 'ruta', filter: ['!', ['get', 'calle']], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#7c3aed', 'line-width': w(3.5, 8) } },
        { id: 'calle', type: 'line', source: 'ruta', filter: ['get', 'calle'], layout: { 'line-join': 'round' }, paint: { 'line-color': '#d6322d', 'line-width': w(3.5, 8), 'line-dasharray': [1.4, 1] } },
      ],
      terrain: { source: 'dem', exaggeration: EXAG },
      sky: { 'sky-color': '#6fa3d8', 'horizon-color': '#dfe9f2', 'fog-color': '#dfe9f2', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.85 },
    },
  });
  map.setPadding(padding); // el centro queda en la parte libre, no detrás del panel
  map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');

  // Etiquetas: inicio, fin y kilómetros
  const mark = (p: LatLon, el: HTMLElement) => new Marker({ element: el, anchor: 'bottom' }).setLngLat(ll(p)).addTo(map);
  const step = D.total_km > 100 ? 20 : D.total_km < 50 ? 10 : 10;
  D.kms.filter((k) => k.km && k.km % step === 0 && total / 1000 - k.km > step / 3).forEach((k) => mark(k.pt, tag('km-3d', `${k.km}`)));
  mark(D.path[0], tag('pin-3d', loop ? 'Inicio y fin' : 'Inicio'));
  if (!loop) mark(D.path[D.path.length - 1], tag('pin-3d', 'Fin'));
  const dot = new Marker({ element: tag('dot-3d', '') });

  // Posición y altura en cualquier metro de la ruta
  const at = (m: number): LatLon => {
    m = Math.max(0, Math.min(total, m));
    let lo = 0, hi = D.cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (D.cum[mid] < m) lo = mid + 1; else hi = mid; }
    if (!lo) return D.path[0];
    const a = D.path[lo - 1], b = D.path[lo], k = (m - D.cum[lo - 1]) / (D.cum[lo] - D.cum[lo - 1] || 1);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const mean = (m: number, half: number, f: (x: number) => number) => { let s = 0; for (let i = -4; i <= 4; i++) s += f(Math.max(0, Math.min(total, m + (half * i) / 4))); return s / 9; };
  const soft = (m: number, half: number): LatLon => [mean(m, half, (x) => at(x)[0]), mean(m, half, (x) => at(x)[1])];
  const P = D.profile;
  const ele = (m: number) => {
    const k = m / 1000;
    let i = P.findIndex((p) => p.km >= k);
    if (i < 0) i = P.length - 1;
    if (!i) return P[0].ele;
    const a = P[i - 1], b = P[i];
    return a.ele + (b.ele - a.ele) * ((k - a.km) / (b.km - a.km || 1));
  };
  const heading = (a: LatLon, b: LatLon) => (Math.atan2((b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180), b[0] - a[0]) * 180) / Math.PI;

  // Vista general: de lado, mirando hacia donde va la ruta
  const overview = () => {
    const turn = loop ? -20 : heading(D.path[0], D.path[D.path.length - 1]);
    const cam = map.cameraForBounds(bounds, { bearing: turn });
    if (cam) map.easeTo({ ...cam, bearing: turn, pitch: 62, zoom: (cam.zoom ?? 10) + 0.35, duration: reduce ? 0 : 2200 });
  };

  // Recorrido: la cámara va detrás del punto. Entre 35 y 95 segundos según el largo
  const play = $<HTMLButtonElement>('#play-3d'), read = $('#read-3d');
  const SECS = Math.max(35, Math.min(95, total / 1000 * 0.9));
  const SPAN = Math.max(500, total / 60); // metros con los que se suaviza la cámara
  let meters = 0, raf = 0, last = 0, turn = 0;
  const label = () => { play.textContent = raf ? 'Pausar' : meters > 0 && meters < total ? 'Seguir' : meters >= total ? 'Repetir' : 'Recorrer la ruta'; };
  const show = (m: number) => { dot.setLngLat(ll(at(m))).addTo(map); read.textContent = `km ${(m / 1000).toFixed(1)} · ${fmt(Math.round(ele(m)))} m`; cursorAt(m / 1000); };
  const stop = () => { if (!raf) return; cancelAnimationFrame(raf); raf = 0; map.setCenterClampedToGround(true); label(); };
  const want = () => heading(soft(meters - SPAN, SPAN), soft(meters + SPAN, SPAN));
  const camera = () => ({ center: ll(soft(meters, SPAN / 2)), bearing: turn, pitch: 64, zoom: total > 100000 ? 12.6 : 13.2, elevation: mean(meters, SPAN, ele) * EXAG });
  const tick = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    meters = Math.min(total, meters + (total / SECS) * dt);
    const d = ((want() - turn + 540) % 360) - 180;
    turn += d * Math.min(1, dt * 1.1);
    map.jumpTo(camera());
    show(meters);
    if (meters >= total) { stop(); overview(); return; }
    raf = requestAnimationFrame(tick);
  };
  const start = () => {
    if (meters >= total) meters = 0;
    turn = want();
    map.setCenterClampedToGround(false);
    raf = requestAnimationFrame((t) => { last = t; map.once('moveend', () => { if (raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }); map.easeTo({ ...camera(), duration: reduce ? 0 : 1800 }); });
    show(meters);
    label();
  };
  // Al tocar el mapa se pausa, para poder mirar alrededor
  const canvas = map.getCanvasContainer();
  ['mousedown', 'touchstart', 'wheel'].forEach((e) => canvas.addEventListener(e, () => { if (raf) { map.stop(); stop(); } }, { passive: true }));

  let loaded = false;
  map.once('load', () => { loaded = true; label(); ready(); overview(); });
  const late = window.setTimeout(() => { if (!loaded) fail(); }, 25000);

  return {
    quitar() { clearTimeout(late); cancelAnimationFrame(raf); raf = 0; read.textContent = ''; cursorAt(null); map.remove(); },
    punto(p) { if (raf) return; if (p) dot.setLngLat(ll(p)).addTo(map); else if (meters > 0) show(meters); else dot.remove(); },
    irA(p) {
      map.stop(); stop();
      // El recorrido sigue desde el punto que se tocó
      const near = (q: LatLon) => (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      let best = 0;
      D.path.forEach((q, i) => { if (near(q) < near(D.path[best])) best = i; });
      meters = D.cum[best]; label(); show(meters);
      map.flyTo({ center: ll(p), zoom: 14.5, pitch: 65, bearing: want(), duration: reduce ? 0 : 1500 });
    },
    recorrer() { if (raf) { map.stop(); stop(); } else start(); },
  };
}
