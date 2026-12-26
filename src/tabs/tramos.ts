import { D } from '../data';
import { flyTo } from '../map';
import { $, bindItems, crossingES, FAC, fmtL, post, tags } from '../ui';

type Group = 'calles' | 'ojo' | 'cruces' | 'sitios';
interface RouteEvent { group: Group; km: number; lat: number; lon: number; zoom?: number; title: string; tags: [string, string][]; body: string }

const KINDES: Record<string, string> = {
  sin_marcar: 'Sin señalizar como ciclovía', banqueta: 'Por banqueta o andador', calle: 'Por calle',
  otro: 'Conexión sin clasificar', sendero: 'Sendero',
};

/** Arma la lista "tramo a tramo": todo lo que encuentras en la ruta, ordenado por kilómetro. */
export function renderTramos() {
  const events: RouteEvent[] = [];

  D.landmarks.forEach((l) => events.push({ group: 'sitios', km: l.km, lat: l.lat, lon: l.lon, title: l.name, tags: [['t-sig', 'referencia']], body: '' }));

  // Rutas calculadas: la guía de calles es la columna vertebral de la lista
  D.legs?.forEach((l) => events.push({
    group: 'calles', km: l.km0, lat: l.pt[0], lon: l.pt[1], zoom: 16, title: l.name,
    tags: [], body: `${fmtL(Math.round((l.km1 - l.km0) * 1000))} · ${FAC[l.fac].toLowerCase()}`,
  }));

  D.unclear.forEach((u) => events.push({
    group: 'ojo', km: u.km0, lat: u.start[0], lon: u.start[1], title: u.via ? 'Sin ciclovía' : KINDES[u.kind], tags: [['t-warn', u.via ? 'por calle' : 'ojo']],
    body: u.via !== undefined ? `${fmtL(u.len)} entre autos${u.via ? ` por ${u.via}` : ''}.` : u.kind === 'sin_marcar'
      ? `Unos ${(u.len / 1000).toFixed(1)} km hasta el km ${u.km1}. En OpenStreetMap la ruta no está marcada aquí; el trazo sigue el Periférico. Revisa las fotos antes de ir.`
      : `${u.len} m hasta el km ${u.km1}. Aquí no es obvio que sea ciclovía.`,
  }));

  D.house_zones.forEach((z) => events.push({
    group: 'ojo', km: z.km0, lat: z.pt[0], lon: z.pt[1], title: `${z.n} construcciones junto al trazo`, tags: [['t-warn', 'construcciones']],
    body: `Entre el km ${z.km0} y ${z.km1}${z.close ? `; ${z.close} a 8 m o menos` : ''}. OpenStreetMap no tiene todas las casas; confírmalo con la capa satelital.`,
  }));

  D.crossings.filter((c) => c.major).forEach((c) => events.push({
    group: 'cruces', km: c.km, lat: c.lat, lon: c.lon, title: `Cruzas ${c.street || 'una avenida'}`,
    tags: [[c.crossing === 'traffic_signals' ? 't-ok' : 't-mut', crossingES(c.crossing)]], body: '',
  }));

  D.bridges.filter((b) => b.len >= 60).forEach((b) => events.push({ group: 'cruces', km: b.km, lat: b.pt[0], lon: b.pt[1], title: 'Puente', tags: [['t-ok', `${b.len} m`]], body: '' }));

  D.invasions.forEach((z) => {
    const c = z.seg[Math.floor(z.seg.length / 2)];
    const span = z.km1 - z.km0;
    events.push({
      group: 'ojo', km: z.km0, lat: c[0], lon: c[1], zoom: 16, title: `Casas sobre la vía: ${z.title}`,
      tags: [['t-warn', z.status === 'probable' ? 'probable' : 'confirmado'], ['t-mut', span >= 1 ? span.toFixed(1) + ' km' : Math.round(span * 1000) + ' m']],
      body: `${z.where}. ${z.why}<br><b>Rodeos:</b> ${z.alts.map((a) => `${a.name} (${fmtL(a.L)}): ${a.via}`).join('<br>')}`,
    });
  });

  // A igual kilómetro, primero la calle y luego lo que pasa en ella
  events.sort((a, b) => a.km - b.km || +(b.group === 'calles') - +(a.group === 'calles'));

  const box = $('#list-tramos');
  const paint = (g: Group | 'todo') => {
    // En "Todo" las rutas con guía de calles omiten los cruces: serían cientos
    const list = events.filter((e) => (g === 'todo' ? !(D.legs && e.group === 'cruces') : e.group === g));
    box.innerHTML = list.map((e, i) =>
      `<div class="item" tabindex="0" data-i="${i}">${post(e.km)}<div><h3>${e.title}</h3>${e.body ? `<p>${e.body}</p>` : ''}` +
      `${tags(e.tags)}</div></div>`).join('');
    bindItems(box, (el) => { const e = list[+el.dataset.i!]; flyTo(e.lat, e.lon, e.zoom || 18); });
  };

  const names: [Group | 'todo', string][] = [['todo', 'Todo'], ['calles', 'Calles'], ['ojo', 'Con cuidado'], ['cruces', 'Cruces'], ['sitios', 'Sitios']];
  const chips = $('#f-tramos');
  chips.innerHTML = names.filter(([k]) => k === 'todo' || events.some((e) => e.group === k))
    .map(([k, n]) => `<button type="button" class="chip" data-g="${k}" aria-pressed="${k === 'todo'}">${n}</button>`).join('');
  chips.querySelectorAll<HTMLButtonElement>('.chip').forEach((b) => b.addEventListener('click', () => {
    chips.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    paint(b.dataset.g as Group);
  }));
  paint('todo');
}
