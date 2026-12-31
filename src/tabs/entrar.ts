import L from 'leaflet';
import { D, type LatLon } from '../data';
import { flyTo, map } from '../map';
import { $, barrierES, bindItems, crossingES, cssVar, dist, post } from '../ui';

interface Row { km: number; lat: number; lon: number; name: string; sub: string }

function listEntradas() {
  const k = $<HTMLSelectElement>('#f-kind').value;
  const q = $<HTMLInputElement>('#f-q').value.trim().toLowerCase();
  let rows: Row[];
  if (k === 'puente') rows = D.bridges.map((b) => ({ km: b.km, lat: b.pt[0], lon: b.pt[1], name: 'Puente', sub: `${b.len} m` }));
  else if (k === 'metro') rows = (D.metro ?? []).map((m) => ({ km: m.km, lat: m.lat, lon: m.lon, name: 'Estación ' + m.name.replace(/^Metro /, ''), sub: `a ${m.dist} m de la ruta` }));
  else if (k === 'barrera') rows = D.barriers.map((b) => ({ km: b.km, lat: b.lat, lon: b.lon, name: barrierES(b.barrier), sub: '' }));
  else if (k === 'avenida') rows = D.crossings.filter((c) => c.major).map((c) => ({ km: c.km, lat: c.lat, lon: c.lon, name: c.street || 'Avenida', sub: crossingES(c.crossing) }))
    .concat(D.entries.filter((e) => e.kind === 'avenida').map((e) => ({ km: e.km, lat: e.lat, lon: e.lon, name: e.name || 'Avenida', sub: e.cls })));
  else if (k === 'calle') rows = D.entries.filter((e) => e.kind === 'calle' || e.kind === 'servicio')
    .map((e) => ({ km: e.km, lat: e.lat, lon: e.lon, name: e.name || 'Calle sin nombre', sub: e.kind === 'servicio' ? 'acceso de servicio' : '' }));
  else rows = D.entries.filter((e) => e.kind === 'peatonal' || e.kind === 'escaleras')
    .map((e) => ({ km: e.km, lat: e.lat, lon: e.lon, name: e.name || (e.kind === 'escaleras' ? 'Escaleras' : 'Andador peatonal'), sub: e.kind }));

  rows = rows.filter((r) => !q || r.name.toLowerCase().includes(q)).sort((a, b) => a.km - b.km);
  const seen = new Set<string>();
  rows = rows.filter((r) => { const key = r.name + Math.round(r.km * 20); if (seen.has(key)) return false; seen.add(key); return true; });

  const box = $('#list-entrar');
  box.innerHTML = rows.length
    ? rows.map((r) => `<div class="item" tabindex="0" data-la="${r.lat}" data-lo="${r.lon}">${post(r.km)}<div><h3>${r.name}</h3>${r.sub ? `<p>${r.sub}</p>` : ''}</div></div>`).join('')
    : '<p class="note">No encontré nada con ese nombre.</p>';
  bindItems(box, (el) => flyTo(+el.dataset.la!, +el.dataset.lo!));
}

/** Tu punto y las líneas a las entradas más cercanas. Visible solo con esta pestaña abierta. */
export const nearL = L.layerGroup();

/** Desde un punto cualquiera, las 5 entradas más cercanas a la ruta. */
function nearest(p: LatLon) {
  const cands = D.entries.filter((e) => e.kind !== 'servicio').map((e) => ({ km: e.km, lat: e.lat, lon: e.lon, name: e.name, kind: e.kind as string, d: dist(p, [e.lat, e.lon]) }))
    .concat(D.bridges.map((b) => ({ km: b.km, lat: b.pt[0], lon: b.pt[1], name: 'Puente ciclista', kind: 'puente', d: dist(p, b.pt) })));
  cands.sort((a, b) => a.d - b.d);
  const out: typeof cands = [];
  for (const c of cands) { if (out.some((o) => Math.abs(o.km - c.km) < 0.15)) continue; out.push(c); if (out.length === 5) break; }
  let bestRoute = Infinity;
  for (const q of D.path) bestRoute = Math.min(bestRoute, dist(p, q));

  const blue = cssVar('--blue');
  nearL.clearLayers();
  out.forEach((o) => nearL.addLayer(L.polyline([p, [o.lat, o.lon]], { color: blue, weight: 1.5, dashArray: '3 5', interactive: false })));
  nearL.addLayer(L.circleMarker(p, { radius: 7, color: cssVar('--surface'), weight: 3, fillColor: blue, fillOpacity: 1, interactive: false }));

  const box = $('#near-out');
  box.innerHTML = `<p class="note" style="margin-top:10px">Estás a ${bestRoute < 1000 ? Math.round(bestRoute) + ' m' : (bestRoute / 1000).toFixed(1) + ' km'} de la ruta en línea recta. Estas son las entradas más cercanas:</p>` +
    out.map((o) => `<div class="item" tabindex="0" data-la="${o.lat}" data-lo="${o.lon}">${post(o.km)}<div><h3>${o.name || (o.kind === 'escaleras' ? 'Escaleras' : o.kind === 'peatonal' ? 'Andador' : 'Calle sin nombre')}</h3>` +
      `<p>${Math.round(o.d)} m en línea recta · ${o.kind}</p></div></div>`).join('') +
    '<p class="note">Ojo: es en línea recta. Si hay una avenida grande en medio, busca un puente o un cruce con semáforo en la lista de arriba.</p>';
  bindItems(box, (el) => flyTo(+el.dataset.la!, +el.dataset.lo!));
}

/** Al abrir una ruta: solo las opciones que tienen datos. */
export function renderEntrar() {
  const has: Record<string, boolean> = { metro: !!D.metro?.length, puente: !!D.bridges.length, barrera: !!D.barriers.length };
  const sel = $<HTMLSelectElement>('#f-kind');
  [...sel.options].forEach((o) => { o.hidden = o.disabled = has[o.value] === false; });
  sel.value = has.metro ? 'metro' : 'avenida';
  $<HTMLInputElement>('#f-q').value = '';
  $('#near-out').innerHTML = '';
  nearL.clearLayers();
  listEntradas();
}

export function initEntrar() {
  $('#f-kind').addEventListener('change', listEntradas);
  $('#f-q').addEventListener('input', listEntradas);

  map.on('click', (e: L.LeafletMouseEvent) => { if (document.body.dataset.mode === 'route' && !$('#view-entrar').hidden) nearest([e.latlng.lat, e.latlng.lng]); });
  $('#btn-gps').addEventListener('click', () => {
    const out = $('#near-out');
    if (!navigator.geolocation) { out.innerHTML = '<p class="note">Tu navegador no deja ver tu ubicación. Toca el mapa donde estás.</p>'; return; }
    navigator.geolocation.getCurrentPosition(
      (p) => { const q: LatLon = [p.coords.latitude, p.coords.longitude]; nearest(q); map.flyTo(q, 15); },
      () => { out.innerHTML = '<p class="note">No pude ver tu ubicación. Toca el mapa donde estás.</p>'; },
    );
  });
}
