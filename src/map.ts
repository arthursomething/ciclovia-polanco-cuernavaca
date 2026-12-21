import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { D, type LatLon } from './data';
import { barrierES, crossingES, cssVar, fmtL } from './ui';

// Paleta tomada del CSS para que el mapa siga el tema claro/oscuro
const dark = matchMedia('(prefers-color-scheme: dark)').matches;
const C = {
  accent: cssVar('--accent'), red: cssVar('--red'), green: cssVar('--green'), blue: cssVar('--blue'),
  ink: cssVar('--ink'), muted: cssVar('--muted'), faint: cssVar('--faint'), surface: cssVar('--surface'),
};

export const map = L.map('map', { zoomControl: false, preferCanvas: true, attributionControl: false });
L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map);

// Mapa base: OSM estándar desaturado con un filtro CSS (ver .tiles-quiet), sin API key
const osmAttr = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const base = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: osmAttr, className: dark ? 'tiles-quiet tiles-dark' : 'tiles-quiet' });
const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imágenes © Esri, Maxar' });
const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
const cyc = L.tileLayer('https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png', { maxZoom: 19, attribution: 'CyclOSM · © OpenStreetMap' });
base.addTo(map);

// Resto de la red ciclista: hilo fino, casi de fondo
const net = L.layerGroup(D.network.map((w) => L.polyline(w.pts, { color: C.faint, weight: 1.5, opacity: 0.7, interactive: false })));
net.addTo(map);

// Ruta principal con borde del color del fondo, para que se lea sobre cualquier capa
const unclearRanges = D.unclear.map((u) => [u.km0 * 1000, u.km1 * 1000] as const);
const isUnclear = (c: number) => unclearRanges.some(([a, b]) => c >= a - 1 && c <= b + 1);
const routeStyle = (u: boolean): L.PolylineOptions => ({ color: u ? C.red : C.accent, weight: 4, opacity: 1, dashArray: u ? '6 6' : undefined, lineCap: 'round' });
const route = L.layerGroup();
route.addLayer(L.polyline(D.path, { color: C.surface, weight: 8, opacity: 0.9, interactive: false }));
{
  let cur: LatLon[] = [D.path[0]];
  let curU = isUnclear(D.cum[1] - 1);
  for (let i = 1; i < D.path.length; i++) {
    const u = isUnclear((D.cum[i - 1] + D.cum[i]) / 2);
    if (u !== curU) { route.addLayer(L.polyline(cur, routeStyle(curU))); cur = [D.path[i - 1]]; curU = u; }
    cur.push(D.path[i]);
  }
  route.addLayer(L.polyline(cur, routeStyle(curU)));
  if (D.ext.length) route.addLayer(L.polyline(D.ext, { color: C.accent, weight: 3, opacity: 0.6, dashArray: '1 7', lineCap: 'round' }));
}
route.addTo(map);

// Casas sobre la vía (tinta) y rodeos por calle (gris punteado)
const invL = L.layerGroup();
const altL = L.layerGroup();
D.invasions.forEach((z) => {
  z.alts.forEach((a, i) => {
    const pop = `<h4>${a.name}</h4><div class="kv">${fmtL(a.L)} · rodea ${z.title}</div><p>${a.via}</p>`;
    altL.addLayer(L.polyline(a.pts, { color: C.surface, weight: 6, opacity: 0.8, interactive: false }));
    altL.addLayer(L.polyline(a.pts, { color: i ? C.faint : C.muted, weight: 3, opacity: 1, dashArray: '6 6', lineCap: 'round' }).bindPopup(pop));
  });
  const pop = `<h4>Casas sobre la vía: ${z.title}</h4><div class="kv">km ${z.km0}–${z.km1} · ${z.status}</div><p>${z.where}. ${z.why}</p>` +
    `<p><b>Rodeos:</b> ${z.alts.map((a) => `${a.name} (${fmtL(a.L)})`).join(', ')}</p>`;
  invL.addLayer(L.polyline(z.seg, { color: C.surface, weight: 10, opacity: 0.9, interactive: false }));
  invL.addLayer(L.polyline(z.seg, { color: C.ink, weight: 6, opacity: 1, lineCap: 'round', dashArray: z.status === 'probable' ? '12 6' : undefined }).bindPopup(pop));
});
altL.addTo(map);
invL.addTo(map);

// Kilómetros: cada 5 km siempre, cada km al acercarse
const kmMark = (k: (typeof D.kms)[number]) =>
  L.marker(k.pt, { icon: L.divIcon({ className: '', html: `<span class="kmlabel">${k.km}</span>`, iconSize: undefined, iconAnchor: [-6, 9] }), keyboard: false, interactive: false });
const kmL = L.layerGroup(D.kms.filter((k) => k.km % 5 === 0).map(kmMark));
const kmFine = L.layerGroup(D.kms.filter((k) => k.km % 5 !== 0).map(kmMark));
kmL.addTo(map);
const syncKm = () => { if (map.getZoom() >= 13 && map.hasLayer(kmL)) kmFine.addTo(map); else map.removeLayer(kmFine); };
map.on('zoomend overlayadd overlayremove', syncKm);

// Los puntos de detalle viven en su propio panel, oculto en vista general para no saturar el trazo
const DETAIL_ZOOM = 14;
map.createPane('detail').style.zIndex = '450';
const syncDetail = () => map.getContainer().classList.toggle('overview', map.getZoom() < DETAIL_ZOOM);
map.on('zoomend', syncDetail);

// Puntos: borde del color de la superficie y relleno sólido, sin sombras
const dot = (pt: LatLon, radius: number, fill: string, ring = C.surface) =>
  L.circleMarker(pt, { radius, color: ring, weight: 2, fillColor: fill, fillOpacity: 1, pane: 'detail' });

const crossL = L.layerGroup(D.crossings.filter((c) => c.major).map((c) => dot([c.lat, c.lon], 5, C.surface, C.ink)
  .bindPopup(`<h4>Cruce: ${c.street || 'avenida'}</h4><div class="kv">km ${c.km} · ${crossingES(c.crossing)}</div>`)));
crossL.addTo(map);

const bridgeL = L.layerGroup(D.bridges.map((b) => dot(b.pt, 5, C.blue)
  .bindPopup(`<h4>Puente ciclista</h4><div class="kv">km ${b.km} · ${b.len} m</div>`)));
bridgeL.addTo(map);

const houseL = L.layerGroup(D.houses.map((h) => L.circleMarker([h.lat, h.lon], { radius: h.dist <= 8 ? 3.5 : 2.5, stroke: false, fillColor: C.red, fillOpacity: h.dist <= 8 ? 0.9 : 0.45, pane: 'detail' })
  .bindPopup(`<h4>Construcción a ${h.dist} m del trazo</h4><div class="kv">km ${h.km}${h.type && h.type !== 'construcción' ? ' · ' + h.type : ''}</div>`)));
houseL.addTo(map);

export const entryL = L.layerGroup(D.entries.filter((e) => e.kind === 'calle' || e.kind === 'avenida').map((e) =>
  L.circleMarker([e.lat, e.lon], { radius: 3, stroke: false, fillColor: C.green, fillOpacity: 0.9, pane: 'detail' })
    .bindPopup(`<h4>Entrada: ${e.name || 'calle sin nombre'}</h4><div class="kv">km ${e.km}</div>`)));

const barrierL = L.layerGroup(D.barriers.map((b) => L.circleMarker([b.lat, b.lon], { radius: 2.5, stroke: false, fillColor: C.muted, fillOpacity: 1, pane: 'detail' })
  .bindPopup(`<h4>${barrierES(b.barrier)}</h4><div class="kv">km ${b.km}</div>`)));

const maxC = Math.max(...D.crime.map((c) => c.total));
export const crimeL = L.layerGroup(D.crime.filter((c) => c.total > 0).map((c) =>
  // Tamaño en píxeles (no en metros) para que se lea igual en vista general y de cerca
  L.circleMarker(c.pt, { radius: 4 + (14 * Math.sqrt(c.total / maxC)), stroke: false, fillColor: C.red, fillOpacity: 0.12 + (0.4 * c.total) / maxC })
    .bindPopup(`<h4>${c.total} denuncias (2023–2024)</h4><div class="kv">km ${c.km0.toFixed(1)}–${c.km1.toFixed(1)} · ${c.violent} con violencia · ${c.night} de noche${c.bike ? ' · ' + c.bike + ' robo de bici' : ''}</div>`)));

L.control.layers(
  { 'Mapa': base, 'Satélite': sat, 'Calles (OSM)': osm, 'Ciclista (CyclOSM)': cyc },
  {
    'Ruta': route, 'Casas sobre la vía': invL, 'Rodeos': altL, 'Kilómetros': kmL,
    'Red ciclista': net, 'Cruces de avenidas': crossL, 'Puentes': bridgeL,
    'Construcciones pegadas': houseL, 'Entradas por calle': entryL, 'Bolardos y rejas': barrierL, 'Denuncias': crimeL,
  },
  { collapsed: true, position: 'topright' },
).addTo(map);
L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map);
L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);

// En escritorio el panel flota sobre el lado izquierdo: encuadrar dentro del área libre
const panelOffset = () => {
  const aside = document.querySelector('aside')!;
  return getComputedStyle(aside).position === 'fixed' ? aside.getBoundingClientRect().right : 0;
};
map.fitBounds(L.latLngBounds(D.path), { paddingTopLeft: [panelOffset() + 24, 24], paddingBottomRight: [24, 24] });
syncDetail();

// Punto que sigue al cursor sobre el perfil de elevación
const hoverM = L.circleMarker([0, 0], { radius: 6, color: C.surface, weight: 2.5, fillColor: C.ink, fillOpacity: 1, interactive: false });
export function hoverPoint(p: LatLon | null) {
  if (!p) { map.removeLayer(hoverM); return; }
  hoverM.setLatLng(p);
  if (!map.hasLayer(hoverM)) hoverM.addTo(map);
}

// Anillo que marca el punto al que se acercó el mapa desde una tarjeta
let focusRing: L.Marker | null = null;
let focusTimer = 0;

export function flyTo(la: number, lo: number, z = 18) {
  // Centrar en el área visible, no detrás del panel
  const off = panelOffset() / 2;
  const target = off ? map.unproject(map.project([la, lo], z).subtract([off, 0]), z) : L.latLng(la, lo);
  map.flyTo(target, z, { duration: 0.6 });

  if (focusRing) map.removeLayer(focusRing);
  clearTimeout(focusTimer);
  focusRing = L.marker([la, lo], {
    icon: L.divIcon({ className: '', html: '<span class="focus-ring"></span>', iconSize: [0, 0] }),
    interactive: false, keyboard: false, zIndexOffset: 1000,
  }).addTo(map);
  focusTimer = window.setTimeout(() => { if (focusRing) { map.removeLayer(focusRing); focusRing = null; } }, 4500);
}
