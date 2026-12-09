import { D } from '../data';
import { flyTo } from '../map';
import { $, bindItems, crossingES, fmtL, linkRow, post } from '../ui';

interface RouteEvent { km: number; lat: number; lon: number; zoom?: number; title: string; tags: [string, string][]; body: string }

const KINDES: Record<string, string> = {
  sin_marcar: 'Sin señalizar como ciclovía', banqueta: 'Por banqueta o andador', calle: 'Por calle',
  otro: 'Conexión sin clasificar', sendero: 'Sendero',
};

/** Arma la lista "tramo a tramo": todo lo que encuentras en la ruta, ordenado por kilómetro. */
export function renderTramos() {
  const events: RouteEvent[] = [];

  D.landmarks.forEach((l) => events.push({ km: l.km, lat: l.lat, lon: l.lon, title: l.name, tags: [['t-sig', 'referencia']], body: '' }));

  D.unclear.forEach((u) => events.push({
    km: u.km0, lat: u.start[0], lon: u.start[1], title: KINDES[u.kind], tags: [['t-warn', 'ojo']],
    body: u.kind === 'sin_marcar'
      ? `Unos ${(u.len / 1000).toFixed(1)} km hasta el km ${u.km1}. En OpenStreetMap la ruta no está marcada aquí; el trazo sigue el Periférico. Revisa las fotos antes de ir.`
      : `${u.len} m hasta el km ${u.km1}. Aquí no es obvio que sea ciclovía.`,
  }));

  D.house_zones.forEach((z) => events.push({
    km: z.km0, lat: z.pt[0], lon: z.pt[1], title: `${z.n} construcciones junto al trazo`, tags: [['t-warn', 'construcciones']],
    body: `Entre el km ${z.km0} y ${z.km1}${z.close ? `; ${z.close} a 8 m o menos` : ''}. OpenStreetMap no tiene todas las casas; confírmalo con la capa satelital.`,
  }));

  D.crossings.filter((c) => c.major).forEach((c) => events.push({
    km: c.km, lat: c.lat, lon: c.lon, title: `Cruzas ${c.street || 'una avenida'}`,
    tags: [[c.crossing === 'traffic_signals' ? 't-ok' : 't-mut', crossingES(c.crossing)]], body: '',
  }));

  D.bridges.filter((b) => b.len >= 60).forEach((b) => events.push({ km: b.km, lat: b.pt[0], lon: b.pt[1], title: 'Puente ciclista', tags: [['t-ok', `${b.len} m`]], body: '' }));

  [...D.crime].sort((a, b) => b.total - a.total).slice(0, 6).forEach((c) => events.push({
    km: c.km0, lat: c.pt[0], lon: c.pt[1], title: 'Zona con más denuncias', tags: [['t-warn', `${c.total} en 2 años`]],
    body: `${c.violent} con violencia, ${c.night} de noche, sobre todo robo a transeúnte y de objetos.`,
  }));

  D.invasions.forEach((z) => {
    const c = z.seg[Math.floor(z.seg.length / 2)];
    const span = z.km1 - z.km0;
    events.push({
      km: z.km0, lat: c[0], lon: c[1], zoom: 16, title: `Casas sobre la vía: ${z.title}`,
      tags: [['t-warn', z.status === 'probable' ? 'probable' : 'confirmado'], ['t-mut', span >= 1 ? span.toFixed(1) + ' km' : Math.round(span * 1000) + ' m']],
      body: `${z.where}. ${z.why}<br><b>Rodeos:</b> ${z.alts.map((a) => `${a.name} (${fmtL(a.L)}): ${a.via}`).join('<br>')}`,
    });
  });

  events.sort((a, b) => a.km - b.km);
  const box = $('#list-tramos');
  box.innerHTML = events.map((e, i) =>
    `<div class="item" tabindex="0" data-i="${i}">${post(e.km)}<div><h3>${e.title}</h3>${e.body ? `<p>${e.body}</p>` : ''}` +
    `${e.tags.map((t) => `<span class="tag ${t[0]}">${t[1]}</span>`).join('')}${linkRow(e.lat, e.lon)}</div></div>`).join('');
  bindItems(box, (el) => { const e = events[+el.dataset.i!]; flyTo(e.lat, e.lon, e.zoom || 18); });
}
