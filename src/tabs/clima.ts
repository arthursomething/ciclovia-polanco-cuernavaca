import { R, ROUTES, type RouteId, type WxPoint } from '../data';
import { $ } from '../ui';

/**
 * Pronóstico de 5 días (hoy + 4) en dos puntos de cada ruta, vía Open-Meteo (sin API key).
 * Se pide con la altitud real de cada punto para que el modelo corrija la temperatura.
 */

const DAYS = 5;
const TZ = 'America/Mexico_City';
const CACHE_KEY = 'wx-v2';
const CACHE_MS = 30 * 60 * 1000;

interface Daily {
  time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[];
  precipitation_probability_max: (number | null)[]; precipitation_sum: number[];
  wind_speed_10m_max: number[]; wind_gusts_10m_max: number[]; uv_index_max: number[];
}
interface Hourly { time: string[]; precipitation_probability: (number | null)[]; temperature_2m: number[] }
interface Forecast { daily: Daily; hourly: Hourly }

// Una sola consulta para todas las rutas: sirve a las tarjetas de la galería y al detalle
// Las letras están a menos de 4 km entre sí: comparten los puntos de la A, que va al final. El 2027 queda más al sur
const ASK = ROUTES.filter((r) => r.group !== 'letras' || r.id === 'letra-2027' || r.id === 'letra-a');
const key = (p: WxPoint) => `${p.lat},${p.lon}`;
// Varias rutas comparten salida o llegada: cada punto se pide una sola vez
const POINTS: WxPoint[] = [...new Map(ASK.flatMap((r) => r.wx).map((p) => [key(p), p])).values()];

function url() {
  const p = new URLSearchParams({
    latitude: POINTS.map((x) => x.lat).join(','),
    longitude: POINTS.map((x) => x.lon).join(','),
    elevation: POINTS.map((x) => x.ele).join(','),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max',
    hourly: 'precipitation_probability,temperature_2m',
    timezone: TZ,
    forecast_days: String(DAYS),
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

function readCache(): Forecast[] | null {
  try {
    const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
    // La URL incluye los puntos: si cambian las rutas, lo guardado ya no corresponde
    if (c && c.url === url() && Date.now() - c.at < CACHE_MS) return c.data;
  } catch { /* almacenamiento no disponible */ }
  return null;
}
function writeCache(data: Forecast[]) {
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), url: url(), data })); } catch { /* ignorar */ }
}

async function fetchForecast(): Promise<Forecast[]> {
  const cached = readCache();
  if (cached) return cached;
  const r = await fetch(url());
  if (!r.ok) throw new Error(`Open-Meteo respondió ${r.status}`);
  const j = await r.json();
  const data = (Array.isArray(j) ? j : [j]) as Forecast[];
  writeCache(data);
  return data;
}

// Códigos WMO → texto corto
function sky(code: number) {
  if (code === 0) return 'Despejado';
  if (code === 1) return 'Mayormente despejado';
  if (code === 2) return 'Parcialmente nublado';
  if (code === 3) return 'Nublado';
  if (code === 45 || code === 48) return 'Niebla';
  if (code >= 51 && code <= 57) return 'Llovizna';
  if (code === 61) return 'Lluvia ligera';
  if (code === 63) return 'Lluvia';
  if (code === 65 || code === 66 || code === 67) return 'Lluvia fuerte';
  if (code >= 71 && code <= 77) return 'Nieve o aguanieve';
  if (code >= 80 && code <= 82) return 'Chubascos';
  if (code === 85 || code === 86) return 'Chubascos de nieve';
  if (code === 95) return 'Tormenta';
  if (code === 96 || code === 99) return 'Tormenta con granizo';
  return 'Sin dato';
}

function dayLabel(iso: string, i: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const date = dt.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  if (i === 0) return { name: 'Hoy', date };
  if (i === 1) return { name: 'Mañana', date };
  const wd = dt.toLocaleDateString('es-MX', { weekday: 'long' });
  return { name: wd[0].toUpperCase() + wd.slice(1), date };
}

const r0 = (n: number) => Math.round(n);
const pct = (n: number | null | undefined) => (n == null ? '–' : `${r0(n)}%`);

/** Primera hora de luz (6–19 h) con probabilidad de lluvia ≥ 40 %. */
function rainFrom(h: Hourly, day: string) {
  for (let i = 0; i < h.time.length; i++) {
    if (!h.time[i].startsWith(day)) continue;
    const hr = +h.time[i].slice(11, 13);
    if (hr >= 6 && hr <= 19 && (h.precipitation_probability[i] ?? 0) >= 40) return hr;
  }
  return null;
}

function hourBars(h: Hourly, day: string) {
  const vals = h.time.map((t, i) => (t.startsWith(day) ? h.precipitation_probability[i] ?? 0 : null)).filter((v): v is number => v !== null);
  return `<div class="wx-bars" role="img" aria-label="Probabilidad de lluvia por hora">${vals.map((v, i) => `<i style="height:${Math.max(5, v)}%;opacity:${(0.18 + 0.82 * v / 100).toFixed(2)}" title="${i} h · ${v}%"></i>`).join('')}</div>` +
    '<div class="wx-axis"><span>0 h</span><span>6</span><span>12</span><span>18</span><span>23</span></div>';
}

export function verdict(fc: Forecast[], i: number): [string, string] {
  const rain = Math.max(...fc.map((f) => f.daily.precipitation_probability_max[i] ?? 0));
  const gust = Math.max(...fc.map((f) => f.daily.wind_gusts_10m_max[i]));
  const storm = fc.some((f) => f.daily.weather_code[i] >= 95);
  if (storm) return ['t-warn', 'Tormenta'];
  if (rain >= 60) return ['t-warn', 'Lluvia probable'];
  if (gust >= 50) return ['t-warn', 'Viento fuerte'];
  if (rain >= 30) return ['t-mut', 'Posible lluvia'];
  return ['t-ok', 'Buen día para rodar'];
}

function tips(fc: Forecast[], pts: WxPoint[], i: number) {
  const day = fc[0].daily.time[i];
  const out: string[] = [];
  const hrs = fc.map((f) => rainFrom(f.hourly, day));
  if (hrs.some((h) => h !== null)) {
    const first = Math.min(...hrs.map((h) => h ?? 99));
    const at = hrs[1] === first ? 1 : 0;
    out.push(`Lluvia posible desde las ${first} h en ${pts[at].name}: mejor termina antes.`);
  }
  const mins = fc.map((f) => f.daily.temperature_2m_min[i]);
  const cold = mins[1] <= mins[0] ? 1 : 0;
  if (mins[cold] <= 6) out.push(`Al amanecer ${pts[cold].name} baja a ${r0(mins[cold])}°: llévate chamarra y guantes.`);
  const uv = Math.max(...fc.map((f) => f.daily.uv_index_max[i]));
  if (uv >= 8) out.push(`UV ${r0(uv)} al mediodía: ponte bloqueador, hay partes sin sombra.`);
  return out;
}

function renderPoint(f: Forecast, p: WxPoint, i: number) {
  const d = f.daily;
  return `<div class="wx-pt">
    <div class="where">${p.name} · ${p.ele.toLocaleString('es-MX')} m</div>
    <div class="temp">${r0(d.temperature_2m_max[i])}° <span>${r0(d.temperature_2m_min[i])}°</span></div>
    <div class="sky">${sky(d.weather_code[i])}</div>
    <div class="kv">Lluvia ${pct(d.precipitation_probability_max[i])}${d.precipitation_sum[i] >= 0.1 ? ` · ${d.precipitation_sum[i].toFixed(1)} mm` : ''}</div>
    <div class="kv" title="Viento sostenido – ráfagas">Viento ${r0(d.wind_speed_10m_max[i])}–${r0(d.wind_gusts_10m_max[i])} km/h</div>
    ${hourBars(f.hourly, d.time[i])}
  </div>`;
}

function render(fc: Forecast[], pts: WxPoint[]) {
  const days = fc[0].daily.time.slice(0, DAYS);
  $('#wx-out').innerHTML = days.map((day, i) => {
    const { name, date } = dayLabel(day, i);
    const [cls, txt] = verdict(fc, i);
    return `<article class="wx-day" style="--i:${i}">
      <div class="wx-head"><h3>${name}</h3><span class="date">${date}</span><span class="tag ${cls}">${txt}</span></div>
      <div class="wx-grid">${pts.map((p, k) => renderPoint(fc[k], p, i)).join('')}</div>
      ${tips(fc, pts, i).map((x) => `<p class="wx-tip">${x}</p>`).join('')}
    </article>`;
  }).join('') +
    `<p class="note" style="margin-top:8px">Las barras son la probabilidad de lluvia por hora. Pronóstico de <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>, consultado el ${new Date().toLocaleString('es-MX', { timeZone: TZ, dateStyle: 'long', timeStyle: 'short' })}.</p>`;

  // Resumen de hoy en el encabezado
  const rain = Math.max(...fc.map((f) => f.daily.precipitation_probability_max[0] ?? 0));
  $('#wx-today').innerHTML = pts.map((p, k) => `<span class="v">${p.short} <b>${r0(fc[k].daily.temperature_2m_max[0])}°</b></span>`).join('') +
    `<span class="v"><b>${r0(rain)}%</b> lluvia</span>`;
}

function renderError(err: unknown) {
  $('#wx-today').innerHTML = '<span class="v">Sin pronóstico</span>';
  $('#wx-out').innerHTML = `<div class="wx-err"><b>No pude cargar el pronóstico.</b><p class="note">${err instanceof Error ? err.message : 'Sin conexión'}.</p><button class="btn" id="wx-retry" type="button">Otra vez</button></div>`;
  $('#wx-retry').addEventListener('click', loadWeather);
}

let pending: Promise<Forecast[]> | null = null;
const all = () => (pending ??= fetchForecast().catch((e) => { pending = null; throw e; }));
const slice = (fc: Forecast[], id: RouteId) => { const own = ASK.findIndex((r) => r.id === id), { wx } = ASK[own < 0 ? ASK.length - 1 : own]; return wx.map((p) => fc[POINTS.findIndex((x) => key(x) === key(p))]); };

/** Resumen de hoy para las tarjetas de la galería. Si falla, la tarjeta simplemente no lo muestra. */
export async function todayFor(id: RouteId) {
  const fc = slice(await all(), id);
  const [cls, text] = verdict(fc, 0);
  const t = fc.map((f) => r0(f.daily.temperature_2m_max[0]));
  return { cls, text, temp: Math.min(...t) === Math.max(...t) ? `${t[0]}°` : `${Math.min(...t)}–${Math.max(...t)}°` };
}

/** Pronóstico de la ruta abierta. */
export async function loadWeather() {
  const { id, wx } = R;
  $('#wx-today').innerHTML = '<span class="v">Cargando pronóstico…</span>';
  $('#wx-out').innerHTML = Array.from({ length: DAYS }, () => '<div class="skel"></div>').join('');
  try { const fc = await all(); if (R.id === id) render(slice(fc, id), wx); } catch (err) { if (R.id === id) renderError(err); }
}
