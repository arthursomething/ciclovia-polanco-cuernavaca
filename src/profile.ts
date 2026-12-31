import { D, type LatLon } from './data';
import { flyTo, hoverPoint } from './map';
import { $, cssVar, fmt } from './ui';

/** Canvas nítido en pantallas de alta densidad. */
export function setupCanvas(cv: HTMLCanvasElement): [CanvasRenderingContext2D, number, number] {
  const r = cv.getBoundingClientRect();
  const dpr = devicePixelRatio || 1;
  cv.width = r.width * dpr;
  cv.height = r.height * dpr;
  const c = cv.getContext('2d')!;
  c.scale(dpr, dpr);
  return [c, r.width, r.height];
}

export const L_PAD = 34;
const R_PAD = 4, TOP = 6, BOTTOM = 18;

/** Rejilla punteada y etiquetas de ejes. */
export function drawGrid(c: CanvasRenderingContext2D, w: number, h: number, ys: number[], yOf: (v: number) => number, xOf: (km: number) => number) {
  const faint = cssVar('--faint'), line = cssVar('--line');
  c.font = '10px "Geist Mono", ui-monospace, monospace';
  c.lineWidth = 1;
  c.textBaseline = 'middle';
  c.setLineDash([2, 3]);
  c.strokeStyle = line;
  ys.forEach((v) => {
    const y = Math.round(yOf(v)) + 0.5;
    c.beginPath(); c.moveTo(L_PAD, y); c.lineTo(w - R_PAD, y); c.stroke();
    c.fillStyle = faint; c.fillText(String(v), 0, y);
  });
  c.setLineDash([]);
  c.textBaseline = 'alphabetic';
  c.fillStyle = faint;
  const every = D.total_km > 100 ? 25 : D.total_km < 15 ? 2 : 10;
  for (let k = 0; k < D.total_km - every * 0.25; k += every) c.fillText(String(k), xOf(k) - 4, h - 2);
}

export const xScale = (w: number) => (km: number) => L_PAD + ((w - L_PAD - R_PAD) * km) / D.total_km;
export const yRange = (h: number) => [TOP, h - BOTTOM] as const;

// Perfil suavizado con media móvil de 5 puntos
let smooth: number[] = [];
let ticks: number[] = [];

/** Prepara la escala vertical para la ruta abierta: marcas redondas que cubren todo el rango. */
function setScale() {
  const ele = D.profile.map((p) => p.ele);
  smooth = ele.map((_, i) => { const s = ele.slice(Math.max(0, i - 2), i + 3); return s.reduce((a, b) => a + b) / s.length; });
  const min = Math.min(...smooth), max = Math.max(...smooth);
  // La escala redonda más ajustada; mínimo 200 m, para que una ruta plana se vea plana
  let best = Infinity;
  for (const step of [100, 200, 300, 400, 500]) for (const n of [2, 3]) {
    const lo = Math.floor(min / (step / 2)) * (step / 2), span = step * n;
    if (lo + span >= max && span < best) { best = span; ticks = Array.from({ length: n + 1 }, (_, i) => lo + step * i); }
  }
}

/** Punto del trazo en un kilómetro dado (búsqueda binaria sobre la distancia acumulada). */
function pointAtKm(km: number): LatLon {
  const m = km * 1000;
  let lo = 0, hi = D.cum.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (D.cum[mid] < m) lo = mid + 1; else hi = mid; }
  return D.path[lo];
}
function eleAtKm(km: number) {
  let best = 0;
  for (let i = 1; i < D.profile.length; i++) if (Math.abs(D.profile[i].km - km) < Math.abs(D.profile[best].km - km)) best = i;
  return smooth[best];
}

let cursorKm: number | null = null;

export function drawProfile() {
  const cv = $<HTMLCanvasElement>('#c-prof');
  const [c, w, h] = setupCanvas(cv);
  const accent = cssVar('--accent'), street = cssVar('--street'), ink = cssVar('--ink'), surface = cssVar('--surface');
  const X = xScale(w);
  const [t, b] = yRange(h);
  const Y = (v: number) => t + (b - t) * (1 - (v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0]));

  c.fillStyle = street; c.globalAlpha = 0.1;
  D.unclear.forEach((u) => c.fillRect(X(u.km0), t, Math.max(2, X(u.km1) - X(u.km0)), b - t));
  c.globalAlpha = 1;
  drawGrid(c, w, h, ticks, Y, X);

  const trace = () => { c.beginPath(); smooth.forEach((v, i) => { const x = X(D.profile[i].km), y = Y(v); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); };
  trace(); c.lineTo(X(D.total_km), b); c.lineTo(X(0), b); c.closePath();
  c.fillStyle = accent; c.globalAlpha = 0.1; c.fill(); c.globalAlpha = 1;
  trace(); c.strokeStyle = accent; c.lineWidth = 2.5; c.lineJoin = 'round'; c.stroke();

  if (cursorKm !== null) {
    const x = Math.round(X(cursorKm)) + 0.5, e = eleAtKm(cursorKm), y = Y(e);
    c.strokeStyle = ink; c.globalAlpha = 0.35; c.beginPath(); c.moveTo(x, t); c.lineTo(x, b); c.stroke(); c.globalAlpha = 1;
    c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fillStyle = accent; c.fill(); c.lineWidth = 2; c.strokeStyle = surface; c.stroke();
    const label = `km ${cursorKm.toFixed(1)} · ${fmt(Math.round(e))} m`;
    c.font = '500 10.5px "Geist Mono", ui-monospace, monospace';
    const tw = c.measureText(label).width;
    const lx = Math.min(Math.max(x - tw / 2, L_PAD), w - tw - 4);
    c.fillStyle = surface; c.fillRect(lx - 4, t, tw + 8, 15);
    c.fillStyle = ink; c.textBaseline = 'top'; c.fillText(label, lx, t + 2.5); c.textBaseline = 'alphabetic';
  }
}

/** Mueve el cursor del perfil desde fuera (recorrido en 3D). */
export function cursorAt(km: number | null) { cursorKm = km; if ($('#c-prof').offsetParent) drawProfile(); }

export function initProfile() {
  const cv = $<HTMLCanvasElement>('#c-prof');
  const kmFromEvent = (ev: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    const X0 = L_PAD, X1 = r.width - R_PAD;
    return Math.min(D.total_km, Math.max(0, ((ev.clientX - r.left - X0) / (X1 - X0)) * D.total_km));
  };
  cv.addEventListener('pointermove', (ev) => {
    cursorKm = kmFromEvent(ev);
    hoverPoint(pointAtKm(cursorKm));
    drawProfile();
  });
  cv.addEventListener('pointerleave', () => { cursorKm = null; hoverPoint(null); drawProfile(); });
  cv.addEventListener('click', (ev) => { const p = pointAtKm(kmFromEvent(ev)); flyTo(p[0], p[1], 16); });
  addEventListener('resize', () => { if (D && cv.offsetParent) drawProfile(); });
}

/** Al abrir una ruta. */
export function resetProfile() { cursorKm = null; setScale(); }
