import L from 'leaflet';
import { D, R, ROUTES, type Group, type LatLon, type RouteId } from './data';
import { fly3d, hover3d } from './vista3d';
import { barrierES, crossingES, cssVar, fmtL } from './ui';

// Paleta tomada del CSS para que el mapa siga el tema claro/oscuro
const dark = matchMedia('(prefers-color-scheme: dark)').matches;
const C = {
  accent: cssVar('--accent'), red: cssVar('--red'), green: cssVar('--green'), blue: cssVar('--blue'),
  ink: cssVar('--ink'), muted: cssVar('--muted'), faint: cssVar('--faint'), surface: cssVar('--surface'),
};

export const map = L.map('map', { zoomControl: false, preferCanvas: true, attributionControl: false, zoomSnap: 0.25, zoomDelta: 1, wheelPxPerZoomLevel: 100 }).setView([19.38, -99.16], 11);
L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map);

// Mapa base: OSM estándar desaturado con un filtro CSS (ver .tiles-quiet), sin API key
const osmAttr = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const base = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: osmAttr, className: dark ? 'tiles-quiet tiles-dark' : 'tiles-quiet' });
const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imágenes © Esri, Maxar' });
const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
const cyc = L.tileLayer('https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png', { maxZoom: 19, attribution: 'CyclOSM · © OpenStreetMap' });
base.addTo(map);

// Red ciclista de toda la ciudad: hilo fino, de fondo. Se carga aparte para no frenar la entrada
const net = L.layerGroup().addTo(map);
import('./data/network.json').then((m) => {
  net.addLayer(L.polyline(m.default as unknown as LatLon[][], { color: C.faint, weight: 1.5, opacity: 0.6, interactive: false }));
  net.eachLayer((l) => (l as L.Polyline).bringToBack());
});

// Inicio (punto lleno) y fin (punto hueco) de una ruta, con su etiqueta
function ends(path: LatLon[], loop: boolean) {
  const mark = (pt: LatLon, text: string, fin = false) => L.marker(pt, { icon: L.divIcon({ className: '', html: `<span class="enddot${fin ? ' fin' : ''}"></span><span class="endlabel">${text}</span>`, iconSize: [0, 0] }), keyboard: false, interactive: false, zIndexOffset: 500 });
  return loop ? [mark(path[0], 'Inicio y fin')] : [mark(path[0], 'Inicio'), mark(path[path.length - 1], 'Fin', true)];
}

// ---------- Galería: todas las rutas, una resaltada ----------
export const galleryL = L.layerGroup();
const lines = new Map<RouteId, { casing: L.Polyline; line: L.Polyline; hit: L.Polyline }>();
ROUTES.forEach((r) => {
  const line = L.polyline(r.line, { color: C.ink, weight: 2, opacity: 0.45, interactive: false });
  const casing = L.polyline(r.line, { color: C.surface, weight: 10, opacity: 0, interactive: false });
  // Línea ancha invisible: hace fácil tocar la ruta con el dedo
  const hit = L.polyline(r.line, { color: C.accent, weight: 22, opacity: 0.001 });
  lines.set(r.id, { casing, line, hit });
});
/** Deja en el mapa de la galería solo las líneas de un grupo. */
export function showGroup(g: Group) {
  galleryL.clearLayers();
  galleryL.addLayer(endsL);
  dim = g === 'letras' ? 0.12 : 0.45; // las letras se enciman: solo se lee la elegida
  // Los retos van uno encima de otro: el más corto queda arriba, así al tocar un tramo se elige el primer mes que llega ahí
  ROUTES.filter((r) => r.group === g).reverse().forEach((r) => { const l = lines.get(r.id)!; [l.casing, l.line, l.hit].forEach((x) => galleryL.addLayer(x)); });
}
let dim = 0.45;
export function onRoutePick(fn: (id: RouteId) => void) { lines.forEach((l, id) => l.hit.on('click', () => fn(id))); }
const endsL = L.layerGroup();
export function highlight(id: RouteId) {
  const r = ROUTES.find((x) => x.id === id)!;
  endsL.clearLayers();
  ends(r.line, r.loop).forEach((m) => endsL.addLayer(m));
  lines.forEach((l, k) => {
    const on = k === id;
    l.line.setStyle({ color: on ? C.accent : C.ink, weight: on ? 6 : 2.5, opacity: on ? 1 : k.startsWith('reto-') && k !== 'reto-diciembre' ? 0 : dim });
    l.casing.setStyle({ opacity: on ? 0.95 : 0 });
  });
  const a = lines.get(id)!;
  if (galleryL.hasLayer(a.line) && map.hasLayer(galleryL)) { a.casing.bringToFront(); a.line.bringToFront(); [...lines.values()].reverse().forEach((l) => l.hit.bringToFront()); }
}

// Área libre del mapa según el modo: galería (tarjetas abajo) o ruta (panel a la izquierda)
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function frame(pts: LatLon[], animate = true) {
  const gallery = document.body.dataset.mode === 'gallery';
  const box = map.getContainer().getBoundingClientRect();
  let left = 24, bottom = 24, top = 24;
  if (gallery) {
    bottom = Math.max(24, box.bottom - document.querySelector('.cards')!.getBoundingClientRect().top + 16);
    top = document.querySelector('.intro')!.getBoundingClientRect().height + 28;
    if (box.width > 820) top = 32;
  } else left = panelOffset() + 24;
  const opt: L.FitBoundsOptions = { paddingTopLeft: [left, top], paddingBottomRight: [gallery ? 24 : 60, bottom], animate: animate && !reduce, duration: 0.7 };
  if (opt.animate) map.flyToBounds(L.latLngBounds(pts), opt); else map.fitBounds(L.latLngBounds(pts), opt);
}

// ---------- Ruta abierta ----------
export let entryL = L.layerGroup();
export let crimeL = L.layerGroup();
let kmL = L.layerGroup(), kmFine = L.layerGroup();
let mounted: L.Layer[] = [];
let control: L.Control.Layers | null = null;
let open = false;

/** Todos los talleres de la ciudad (src/tabs/talleres.ts): siempre en una ruta; en la galería, solo con el botón. */
export const shopsL = L.layerGroup();
let shopsInGallery = false;
export function toggleShops() {
  shopsInGallery = !shopsInGallery;
  if (shopsInGallery) map.addLayer(shopsL); else map.removeLayer(shopsL);
  return shopsInGallery;
}

const syncKm = () => { if (open && map.getZoom() >= 13 && map.hasLayer(kmL)) kmFine.addTo(map); else map.removeLayer(kmFine); };
map.on('zoomend overlayadd overlayremove', syncKm);

// Los puntos de detalle viven en su propio panel, oculto en vista general para no saturar el trazo
const DETAIL_ZOOM = 14;
map.createPane('detail').style.zIndex = '450';
map.createPane('talleres').style.zIndex = '460'; // debajo de las etiquetas de inicio, fin y km
const syncDetail = () => map.getContainer().classList.toggle('overview', map.getZoom() < DETAIL_ZOOM);
map.on('zoomend', syncDetail);
syncDetail();

const bases = { 'Mapa': base, 'Satélite': sat, 'Calles (OSM)': osm, 'Ciclista (CyclOSM)': cyc };
L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map);
L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);

// Puntos: borde del color de la superficie y relleno sólido, sin sombras
const dot = (pt: LatLon, radius: number, fill: string, ring = C.surface) =>
  L.circleMarker(pt, { radius, color: ring, weight: 2, fillColor: fill, fillOpacity: 1, pane: 'detail' });

export function unmountRoute() {
  open = false;
  [...mounted, entryL, crimeL, kmFine].forEach((l) => map.removeLayer(l));
  mounted = [];
  if (control) { control.remove(); control = null; }
  if (!shopsInGallery) map.removeLayer(shopsL);
  map.closePopup();
  hoverPoint(null);
  clearFocus();
}

/** Dibuja la ruta que está en D con todas sus capas. */
export function mountRoute(loop: boolean) {
  unmountRoute();
  open = true;

  // Trazo: morado en ciclovía; donde va por calle o no está marcada, rojo punteado (en las letras, morado claro)
  const street = cssVar('--street');
  const isUnclear = (c: number) => D.unclear.some((u) => c >= u.km0 * 1000 - 1 && c <= u.km1 * 1000 + 1);
  const routeStyle = (u: boolean): L.PolylineOptions => ({ color: u ? street : C.accent, weight: 6, opacity: 1, dashArray: u && R.group !== 'letras' ? '7 9' : undefined, lineCap: 'round', interactive: false });
  const route = L.layerGroup();
  route.addLayer(L.polyline(D.path, { color: C.surface, weight: 10, opacity: 0.9, interactive: false }));
  let cur: LatLon[] = [D.path[0]];
  let curU = isUnclear((D.cum[0] + D.cum[1]) / 2);
  for (let i = 1; i < D.path.length; i++) {
    const u = isUnclear((D.cum[i - 1] + D.cum[i]) / 2);
    if (u !== curU) { route.addLayer(L.polyline(cur, routeStyle(curU))); cur = [D.path[i - 1]]; curU = u; }
    cur.push(D.path[i]);
  }
  route.addLayer(L.polyline(cur, routeStyle(curU)));
  // Carril bus-bici: el mismo morado con un hilo claro al centro
  D.infra?.filter((s) => s[2] === 3).forEach(([a, b]) => {
    const pts = D.path.filter((_, i) => D.cum[i] >= a * 1000 - 1 && D.cum[i] <= b * 1000 + 1);
    if (pts.length > 1) route.addLayer(L.polyline(pts, { color: C.surface, weight: 2, opacity: 1, interactive: false }));
  });
  if (D.ext.length) route.addLayer(L.polyline(D.ext, { color: C.accent, weight: 4.5, opacity: 0.6, dashArray: '1 9', lineCap: 'round' }));
  ends(D.path, loop).forEach((m) => route.addLayer(m));

  // Casas sobre la vía (tinta) y rodeos por calle (gris punteado)
  const invL = L.layerGroup(), altL = L.layerGroup();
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

  // Kilómetros: cada 5 (10 en rutas de más de 100 km, 1 en las de menos de 15) siempre, cada uno al acercarse
  const step = D.total_km > 100 ? 10 : D.total_km < 15 ? 1 : 5;
  const kmMark = (k: (typeof D.kms)[number]) =>
    L.marker(k.pt, { icon: L.divIcon({ className: '', html: `<span class="kmlabel">${k.km}</span>`, iconSize: undefined, iconAnchor: [-6, 9] }), keyboard: false, interactive: false });
  kmL = L.layerGroup(D.kms.filter((k) => k.km && k.km % step === 0).map(kmMark));
  kmFine = L.layerGroup(D.kms.filter((k) => k.km % step !== 0).map(kmMark));

  const crossL = L.layerGroup(D.crossings.filter((c) => c.major).map((c) => dot([c.lat, c.lon], 5, C.surface, C.ink)
    .bindPopup(`<h4>Cruce: ${c.street || 'avenida'}</h4><div class="kv">km ${c.km} · ${crossingES(c.crossing)}</div>`)));
  const bridgeL = L.layerGroup(D.bridges.map((b) => dot(b.pt, 5, C.blue)
    .bindPopup(`<h4>Puente</h4><div class="kv">km ${b.km} · ${b.len} m</div>`)));
  const houseL = L.layerGroup(D.houses.map((h) => L.circleMarker([h.lat, h.lon], { radius: h.dist <= 8 ? 3.5 : 2.5, stroke: false, fillColor: C.red, fillOpacity: h.dist <= 8 ? 0.9 : 0.45, pane: 'detail' })
    .bindPopup(`<h4>Construcción a ${h.dist} m del trazo</h4><div class="kv">km ${h.km}${h.type && h.type !== 'construcción' ? ' · ' + h.type : ''}</div>`)));
  const metroL = L.layerGroup((D.metro ?? []).map((m) => dot([m.lat, m.lon], 5, C.ink)
    .bindPopup(`<h4>Estación ${m.name.replace(/^Metro /, "")}</h4><div class="kv">a ${m.dist} m de la ruta · km ${m.km}</div>`)));
  entryL = L.layerGroup(D.entries.filter((e) => e.kind === 'calle' || e.kind === 'avenida').map((e) =>
    L.circleMarker([e.lat, e.lon], { radius: 3, stroke: false, fillColor: C.green, fillOpacity: 0.9, pane: 'detail' })
      .bindPopup(`<h4>Entrada: ${e.name || 'calle sin nombre'}</h4><div class="kv">km ${e.km}</div>`)));
  const barrierL = L.layerGroup(D.barriers.map((b) => L.circleMarker([b.lat, b.lon], { radius: 2.5, stroke: false, fillColor: C.muted, fillOpacity: 1, pane: 'detail' })
    .bindPopup(`<h4>${barrierES(b.barrier)}</h4><div class="kv">km ${b.km}</div>`)));

  const maxC = Math.max(...D.crime.map((c) => c.total));
  crimeL = L.layerGroup(D.crime.filter((c) => c.total > 0).map((c) =>
    // Tamaño en píxeles (no en metros) para que se lea igual en vista general y de cerca
    L.circleMarker(c.pt, { radius: 4 + (14 * Math.sqrt(c.total / maxC)), stroke: false, fillColor: C.red, fillOpacity: 0.12 + (0.4 * c.total) / maxC })
      .bindPopup(`<h4>${c.total} denuncias (2023–2024)</h4><div class="kv">km ${c.km0.toFixed(1)}–${c.km1.toFixed(1)} · ${c.violent} con violencia · ${c.night} de noche${c.bike ? ' · ' + c.bike + ' robo de bici' : ''}</div>`)));

  mounted = [route, altL, invL, kmL, crossL, bridgeL, houseL, metroL];
  mounted.forEach((l) => l.addTo(map));
  mounted.push(barrierL);
  shopsL.addTo(map);

  const overlays: Record<string, L.LayerGroup> = { 'Ruta': route, 'Kilómetros': kmL, 'Red ciclista': net, 'Cruces de avenidas': crossL, 'Puentes': bridgeL, 'Talleres de bici': shopsL };
  if (D.invasions.length) { overlays['Casas sobre la vía'] = invL; overlays['Rodeos'] = altL; }
  if (D.houses.length) overlays['Construcciones pegadas'] = houseL;
  if (D.metro?.length) overlays['Estaciones de metro'] = metroL;
  overlays['Entradas por calle'] = entryL;
  if (D.barriers.length) overlays['Bolardos y rejas'] = barrierL;
  overlays['Denuncias'] = crimeL;
  control = L.control.layers(bases, overlays, { collapsed: true, position: 'topright' }).addTo(map);
  syncKm();
}

// En escritorio el panel flota sobre el lado izquierdo: encuadrar dentro del área libre
function panelOffset() {
  const aside = document.querySelector('aside')!;
  return innerWidth > 820 ? aside.offsetLeft + aside.offsetWidth : 0;
}

// Punto que sigue al cursor sobre el perfil de elevación
const hoverM = L.circleMarker([0, 0], { radius: 6, color: C.surface, weight: 2.5, fillColor: C.ink, fillOpacity: 1, interactive: false });
export function hoverPoint(p: LatLon | null) {
  if (hover3d(p)) return;
  if (!p) { map.removeLayer(hoverM); return; }
  hoverM.setLatLng(p);
  if (!map.hasLayer(hoverM)) hoverM.addTo(map);
}

// Anillo que marca el punto al que se acercó el mapa desde una tarjeta
let focusRing: L.Marker | null = null;
let focusTimer = 0;
function clearFocus() { clearTimeout(focusTimer); if (focusRing) { map.removeLayer(focusRing); focusRing = null; } }

export function flyTo(la: number, lo: number, z = 18) {
  if (fly3d(la, lo)) return;
  // Centrar en el área visible, no detrás del panel
  const off = panelOffset() / 2;
  const target = off ? map.unproject(map.project([la, lo], z).subtract([off, 0]), z) : L.latLng(la, lo);
  if (reduce) map.setView(target, z); else map.flyTo(target, z, { duration: 0.6 });
  clearFocus();
  focusRing = L.marker([la, lo], {
    icon: L.divIcon({ className: '', html: '<span class="focus-ring"></span>', iconSize: [0, 0] }),
    interactive: false, keyboard: false, zIndexOffset: 1000,
  }).addTo(map);
  focusTimer = window.setTimeout(clearFocus, 4500);
}
