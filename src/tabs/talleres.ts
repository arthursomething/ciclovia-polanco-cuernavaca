import L from 'leaflet';
import { D, type LatLon } from '../data';
import { flyTo, map, shopsL, toggleShops } from '../map';
import { rpc } from '../tiempos-api';
import { is3d } from '../vista3d';
import { $, bindItems, fmt, post } from '../ui';

/** Un taller queda "en la ruta" si está a esta distancia del trazo, en línea recta. */
const NEAR = 500;
type Shop = [lat: number, lon: number, name: string, addr: string, tel: string, ok: 0 | 1];
interface Pin { s: Shop; m: L.Marker; near: { km: number; d: number } | null }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const tel = (t: string) => (t ? `<a href="tel:+52${t}">${t.replace(/(\d\d)(\d{4})(\d{4})/, '$1 $2 $3')}</a>` : '');
/** Búsqueda en Google Maps: ahí salen fotos, horario y si sigue abierto. No usa llave ni guarda nada de Google. */
const gmaps = ([lat, lon, name, addr]: Shop) => `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr ? `${name}, ${addr}, Ciudad de México` : `${name} ${lat},${lon}`)}" target="_blank" rel="noopener">Buscar en Google Maps</a>`;
const WRENCH = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 13.5 8 8M13.6 4.6a3.6 3.6 0 1 1-2.2-2.2L9.6 4.3v2.1h2.1z"/></svg>';
/** Un toque y me llega como sugerencia; yo reviso antes de quitarlo del mapa. */
const closed = (s: Shop) => `<button class="link" type="button" data-cerro="${esc(`${s[2]}${s[3] ? `, ${s[3]}` : ''} (${s[0]},${s[1]})`)}">¿Ya cerró? Avísame</button>`;
const doubt = (s: Shop) => (s[5] ? '' : '<span class="tag t-sig">Sin confirmar</span>');
const icon = (far: boolean, ok: 0 | 1) => L.divIcon({ className: '', html: `<span class="taller${far ? ' far' : ''}${ok ? '' : ' maybe'}">${WRENCH}</span>`, iconSize: [0, 0] });

let pins: Pin[] | null = null;
let loading: Promise<Pin[]> | null = null;
/** Se descargan una sola vez, aparte, para no frenar la entrada. */
const load = () => (loading ??= import('../data/talleres.json').then((mod) => {
  pins = (mod.default as unknown as Shop[]).map((s) => {
    const pin: Pin = { s, near: null, m: L.marker([s[0], s[1]], { icon: icon(false, s[5]), pane: 'talleres', keyboard: false }) };
    pin.m.bindPopup(() => `<h4>${esc(s[2])}</h4>${doubt(s)}` + (pin.near ? `<div class="kv">a ${Math.round(pin.near.d)} m de la ruta · km ${pin.near.km.toFixed(1)}</div>` : '') + `<p>${[esc(s[3]) || 'Sin dirección registrada', tel(s[4]), gmaps(s), closed(s)].filter(Boolean).join('<br>')}</p>`);
    shopsL.addLayer(pin.m);
    return pin;
  });
  return pins;
}).catch((e) => { loading = null; throw e; }));

/** Punto de la ruta más cercano: a qué km está y a cuántos metros. */
function nearRoute([lat, lon]: Shop) {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110574;
  const P = D.path as LatLon[];
  let d2 = NEAR * NEAR, km = -1;
  for (let i = 1; i < P.length; i++) {
    const ax = (P[i - 1][1] - lon) * kx, ay = (P[i - 1][0] - lat) * ky, bx = (P[i][1] - lon) * kx, by = (P[i][0] - lat) * ky;
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    const d = (ax + t * dx) ** 2 + (ay + t * dy) ** 2;
    if (d < d2) { d2 = d; km = (D.cum[i - 1] + t * (D.cum[i] - D.cum[i - 1])) / 1000; }
  }
  return km < 0 ? null : { km, d: Math.sqrt(d2) };
}

export async function renderTalleres() {
  const route = D, box = $('#list-talleres');
  box.innerHTML = ''; $('#shop-note').textContent = '';
  $('#shop-sum').innerHTML = '<span class="v">Cargando…</span>';
  let all: Pin[];
  try { all = await load(); }
  catch { if (route === D) { $('#shop-sum').innerHTML = '<span class="v">No se pudieron cargar</span>'; } return; }
  if (route !== D) return; // ya se abrió otra ruta

  all.forEach((p) => {
    const before = p.near;
    p.near = nearRoute(p.s);
    if (!p.near || !before) p.m.setIcon(icon(!p.near, p.s[5]));
  });
  const near = all.filter((p) => p.near).sort((a, b) => a.near!.km - b.near!.km);

  // El tramo más largo sin taller: ahí conviene llevar cámara y bomba
  const stops = [0, ...near.map((p) => p.near!.km), D.total_km];
  let g = 1;
  stops.forEach((k, i) => { if (i && k - stops[i - 1] > stops[g] - stops[g - 1]) g = i; });
  const gap = stops[g] - stops[g - 1];
  $('#shop-sum').innerHTML = near.length ? `<span class="v"><b>${fmt(near.length)}</b> a menos de ${NEAR} m</span>` : '<span class="v">Ninguno cerca</span>';
  $('#shop-note').innerHTML = near.length
    ? `Hay <b>${fmt(near.length)}</b> a menos de ${NEAR} m de la ruta, en línea recta, y <b>${near.filter((p) => p.s[5]).length}</b> están confirmados en otra fuente.${gap >= 3 ? ` El tramo más largo sin taller va del km <b>${stops[g - 1].toFixed(1)}</b> al <b>${stops[g].toFixed(1)}</b>: llévate cámara y bomba.` : ''}`
    : `No encontré talleres a menos de ${NEAR} m de esta ruta. Llévate cámara y bomba.`;
  box.innerHTML = near.map(({ s, near: n }, i) => `<div class="item" tabindex="0" data-i="${i}">${post(n!.km)}<div><h3>${esc(s[2])} ${doubt(s)}</h3><p>${[`a ${Math.round(n!.d)} m`, esc(s[3]), tel(s[4])].filter(Boolean).join(' · ')}<br>${gmaps(s)} · ${closed(s)}</p></div></div>`).join('');
  box.querySelectorAll('a, button').forEach((a) => ['click', 'keydown'].forEach((e) => a.addEventListener(e, (ev) => ev.stopPropagation()))); // llamar no mueve el mapa
  bindItems(box, (el) => { const { s, m } = near[+el.dataset.i!]; map.closePopup(); flyTo(s[0], s[1], 17); map.once('moveend', () => { if (route === D && !is3d()) m.openPopup(); }); });
}

export function initTalleres() {
  // En captura: los globos del mapa no dejan pasar el clic
  document.addEventListener('click', async (ev) => {
    const b = (ev.target as Element).closest?.<HTMLButtonElement>('[data-cerro]');
    if (!b || b.disabled) return;
    b.disabled = true; b.textContent = 'Enviando…';
    try { await rpc('enviar_sugerencia', { p_tipo: 'otra', p_ruta: null, p_texto: `Taller cerrado: ${b.dataset.cerro}`.slice(0, 1000) }); b.textContent = 'Gracias, lo reviso'; }
    catch (e) { b.disabled = false; b.textContent = (e as Error).message === 'muchos_intentos' ? 'Ya mandaste varios. Intenta más tarde' : 'No se mandó. Intenta otra vez'; }
  }, true);
  const b = $('#btn-talleres');
  b.addEventListener('click', () => {
    const on = toggleShops(), label = $('#talleres-label');
    b.setAttribute('aria-checked', String(on));
    label.textContent = 'Talleres';
    if (on) load().catch(() => {
      if (b.getAttribute('aria-checked') === 'true') { toggleShops(); b.setAttribute('aria-checked', 'false'); }
      label.textContent = 'No cargaron, intenta otra vez';
    });
  });
}
