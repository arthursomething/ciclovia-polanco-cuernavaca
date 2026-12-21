import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { D, type LatLon } from './data';
import { barrierES, crossingES, fmtL } from './ui';

export const SIG = '#e8590c';
export const WARN = '#c92a2a';

export const map = L.map('map', { zoomControl: true, preferCanvas: true });

const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imágenes © Esri, Maxar' });
const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© colaboradores de OpenStreetMap' });
const cyc = L.tileLayer('https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png', { maxZoom: 19, attribution: 'CyclOSM · © OpenStreetMap' });
osm.addTo(map);

// Resto de la red ciclista
const net = L.layerGroup(D.network.map((w) => L.polyline(w.pts, { color: '#7c8a84', weight: 2, opacity: 0.55 })));
net.addTo(map);

// Ruta principal, coloreada según si el tramo está claramente marcado o no
const unclearRanges = D.unclear.map((u) => [u.km0 * 1000, u.km1 * 1000] as const);
const isUnclear = (c: number) => unclearRanges.some(([a, b]) => c >= a - 1 && c <= b + 1);
const routeStyle = (u: boolean): L.PolylineOptions => ({ color: u ? WARN : SIG, weight: 6, opacity: 0.95, dashArray: u ? '8 7' : undefined });
const route = L.layerGroup();
{
  let cur: LatLon[] = [D.path[0]];
  let curU = isUnclear(D.cum[1] - 1);
  for (let i = 1; i < D.path.length; i++) {
    const u = isUnclear((D.cum[i - 1] + D.cum[i]) / 2);
    if (u !== curU) { route.addLayer(L.polyline(cur, routeStyle(curU))); cur = [D.path[i - 1]]; curU = u; }
    cur.push(D.path[i]);
  }
  route.addLayer(L.polyline(cur, routeStyle(curU)));
  if (D.ext.length) route.addLayer(L.polyline(D.ext, { color: SIG, weight: 5, opacity: 0.45, dashArray: '2 8' }));
}
route.addTo(map);

// Casas sobre la vía (negro) y rodeos por calle (gris punteado)
const invL = L.layerGroup();
const altL = L.layerGroup();
D.invasions.forEach((z) => {
  z.alts.forEach((a, i) => {
    const pop = `<h4>${a.name}</h4><div class="kv">${fmtL(a.L)} · rodea "${z.title}"</div><p style="margin:6px 0 0">${a.via}</p>`;
    altL.addLayer(L.polyline(a.pts, { color: '#ffffff', weight: 7, opacity: 0.7 }));
    altL.addLayer(L.polyline(a.pts, { color: i ? '#868e96' : '#5c636a', weight: 4.5, opacity: 1, dashArray: '9 8' }).bindPopup(pop));
  });
  const pop = `<h4>Casas sobre la vía: ${z.title}</h4><div class="kv">km ${z.km0}–${z.km1} · ${z.where} · ${z.status}</div>` +
    `<p style="margin:6px 0 0">${z.why}</p><p style="margin:6px 0 0"><b>Rodeos (gris punteado):</b><br>${z.alts.map((a) => `${a.name}, ${fmtL(a.L)}`).join('<br>')}</p>`;
  invL.addLayer(L.polyline(z.seg, { color: '#ffffff', weight: 11, opacity: 0.85 }));
  invL.addLayer(L.polyline(z.seg, { color: '#000000', weight: 7, opacity: 1, dashArray: z.status === 'probable' ? '14 6' : undefined }).bindPopup(pop));
});
altL.addTo(map);
invL.addTo(map);

// Postes kilométricos: cada 5 km siempre, cada km al acercarse
const kmMark = (k: (typeof D.kms)[number]) =>
  L.marker(k.pt, { icon: L.divIcon({ className: '', html: `<span class="kmlabel">${k.km}</span>`, iconSize: undefined, iconAnchor: [8, 8] }), keyboard: false });
const kmL = L.layerGroup(D.kms.filter((k) => k.km % 5 === 0).map(kmMark));
const kmFine = L.layerGroup(D.kms.filter((k) => k.km % 5 !== 0).map(kmMark));
kmL.addTo(map);
const syncKm = () => { if (map.getZoom() >= 13 && map.hasLayer(kmL)) kmFine.addTo(map); else map.removeLayer(kmFine); };
map.on('zoomend overlayadd overlayremove', syncKm);

const dot = (pt: LatLon, radius: number, fill: string, extra: L.CircleMarkerOptions = {}) =>
  L.circleMarker(pt, { radius, color: '#fff', weight: 2, fillColor: fill, fillOpacity: 1, ...extra });

const crossL = L.layerGroup(D.crossings.filter((c) => c.major).map((c) => dot([c.lat, c.lon], 7, '#f08c00')
  .bindPopup(`<h4>Cruce: ${c.street || 'avenida'}</h4><div class="kv">km ${c.km} · ${crossingES(c.crossing)}</div>`)));
crossL.addTo(map);

const bridgeL = L.layerGroup(D.bridges.map((b) => dot(b.pt, 6, '#1c7ed6')
  .bindPopup(`<h4>Puente ciclista</h4><div class="kv">km ${b.km} · ${b.len} m</div>`)));
bridgeL.addTo(map);

const houseL = L.layerGroup(D.houses.map((h) => L.circleMarker([h.lat, h.lon], { radius: h.dist <= 8 ? 5 : 3.5, color: WARN, weight: 1, fillColor: WARN, fillOpacity: h.dist <= 8 ? 0.9 : 0.45 })
  .bindPopup(`<h4>Construcción a ${h.dist} m del trazo</h4><div class="kv">km ${h.km}${h.type && h.type !== 'construcción' ? ' · ' + h.type : ''}</div>`)));
houseL.addTo(map);

export const entryL = L.layerGroup(D.entries.filter((e) => e.kind === 'calle' || e.kind === 'avenida').map((e) =>
  L.circleMarker([e.lat, e.lon], { radius: 3.5, color: '#2b8a3e', weight: 1, fillColor: '#2b8a3e', fillOpacity: 0.9 })
    .bindPopup(`<h4>Entrada: ${e.name || 'calle sin nombre'}</h4><div class="kv">km ${e.km}</div>`)));

const barrierL = L.layerGroup(D.barriers.map((b) => L.circleMarker([b.lat, b.lon], { radius: 3, color: '#495057', weight: 1, fillColor: '#adb5bd', fillOpacity: 1 })
  .bindPopup(`<h4>${barrierES(b.barrier)}</h4><div class="kv">km ${b.km}</div>`)));

const maxC = Math.max(...D.crime.map((c) => c.total));
export const crimeL = L.layerGroup(D.crime.filter((c) => c.total > 0).map((c) =>
  L.circle(c.pt, { radius: 120 + (230 * c.total) / maxC, stroke: false, fillColor: WARN, fillOpacity: 0.12 + (0.45 * c.total) / maxC })
    .bindPopup(`<h4>${c.total} denuncias (2023–2024)</h4><div class="kv">km ${c.km0.toFixed(1)}–${c.km1.toFixed(1)} · ${c.violent} con violencia · ${c.night} de noche${c.bike ? ' · ' + c.bike + ' robo de bici' : ''}</div>`)));

L.control.layers(
  { 'Calles (OSM)': osm, 'Satélite': sat, 'Ciclista (CyclOSM)': cyc },
  {
    'Ruta principal': route, 'Casas sobre la vía': invL, 'Rodeos por calle': altL, 'Kilómetros': kmL,
    'Resto de la red ciclista': net, 'Cruces de avenidas': crossL, 'Puentes': bridgeL,
    'Construcciones pegadas': houseL, 'Entradas por calle': entryL, 'Bolardos y rejas': barrierL, 'Denuncias': crimeL,
  },
  { collapsed: true },
).addTo(map);
L.control.scale({ imperial: false }).addTo(map);
map.fitBounds(L.latLngBounds(D.path), { padding: [20, 20] });

// Anillo que marca el punto al que se acercó el mapa desde una tarjeta
let focusRing: L.Marker | null = null;
let focusTimer = 0;

export function flyTo(la: number, lo: number, z = 18) {
  map.flyTo([la, lo], z, { duration: 0.6 });
  if (focusRing) map.removeLayer(focusRing);
  clearTimeout(focusTimer);
  focusRing = L.marker([la, lo], {
    icon: L.divIcon({ className: '', html: '<span class="focus-ring"></span>', iconSize: [0, 0] }),
    interactive: false, keyboard: false, zIndexOffset: 1000,
  }).addTo(map);
  focusTimer = window.setTimeout(() => { if (focusRing) { map.removeLayer(focusRing); focusRing = null; } }, 4000);
}
