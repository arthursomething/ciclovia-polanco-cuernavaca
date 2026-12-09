import { D } from '../data';
import { crimeL, flyTo, map, SIG } from '../map';
import { $, bindItems, post } from '../ui';

function setup(cv: HTMLCanvasElement): [CanvasRenderingContext2D, number, number] {
  const r = cv.getBoundingClientRect();
  const dpr = devicePixelRatio || 1;
  cv.width = r.width * dpr;
  cv.height = r.height * dpr;
  const c = cv.getContext('2d')!;
  c.scale(dpr, dpr);
  return [c, r.width, r.height];
}

export function drawCharts() {
  const cs = getComputedStyle(document.documentElement);
  const ink = cs.getPropertyValue('--muted').trim();
  const line = cs.getPropertyValue('--line').trim();

  // Perfil de elevación, suavizado con media móvil de 5 puntos
  let [c, w, h] = setup($<HTMLCanvasElement>('#c-prof'));
  const e = D.profile.map((p) => p.ele);
  const sm = e.map((_, i) => { const s = e.slice(Math.max(0, i - 2), i + 3); return s.reduce((a, b) => a + b) / s.length; });
  const lo = 2200, hi = 3000;
  const X = (km: number) => 36 + ((w - 44) * km) / D.total_km;
  const Y = (v: number) => 10 + (h - 34) * (1 - (v - lo) / (hi - lo));
  c.font = '11px JetBrains Mono, monospace'; c.fillStyle = ink; c.strokeStyle = line; c.lineWidth = 1;
  for (let v = lo; v <= hi; v += 200) { c.beginPath(); c.moveTo(36, Y(v)); c.lineTo(w - 8, Y(v)); c.stroke(); c.fillText(String(v), 0, Y(v) + 4); }
  for (let k = 0; k <= 45; k += 5) c.fillText(String(k), X(k) - 6, h - 6);
  const trace = () => { c.beginPath(); sm.forEach((v, i) => { const x = X(D.profile[i].km), y = Y(v); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); };
  trace(); c.lineTo(X(D.total_km), Y(lo)); c.lineTo(X(0), Y(lo)); c.closePath(); c.fillStyle = 'rgba(232,89,12,.18)'; c.fill();
  trace(); c.strokeStyle = SIG; c.lineWidth = 2.2; c.stroke();
  D.unclear.forEach((u) => { c.fillStyle = 'rgba(201,42,42,.18)'; c.fillRect(X(u.km0), 10, Math.max(2, X(u.km1) - X(u.km0)), h - 34); });

  // Denuncias por medio kilómetro (total y, encima, con violencia)
  [c, w, h] = setup($<HTMLCanvasElement>('#c-crime'));
  const m = Math.max(...D.crime.map((b) => b.total));
  const Yc = (v: number) => 8 + (h - 30) * (1 - v / m);
  const Xc = (km: number) => 36 + ((w - 44) * km) / D.total_km;
  const bw = ((w - 44) * 0.5) / D.total_km;
  c.font = '11px JetBrains Mono, monospace'; c.fillStyle = ink; c.strokeStyle = line; c.lineWidth = 1;
  for (let v = 0; v <= m; v += 10) { c.beginPath(); c.moveTo(36, Yc(v)); c.lineTo(w - 8, Yc(v)); c.stroke(); c.fillText(String(v), 4, Yc(v) + 4); }
  for (let k = 0; k <= 45; k += 5) c.fillText(String(k), Xc(k) - 6, h - 6);
  D.crime.forEach((b) => {
    c.fillStyle = 'rgba(201,42,42,.35)'; c.fillRect(Xc(b.km0), Yc(b.total), bw - 1, Yc(0) - Yc(b.total));
    c.fillStyle = '#c92a2a'; c.fillRect(Xc(b.km0), Yc(b.violent), bw - 1, Yc(0) - Yc(b.violent));
  });
}

export function initPerfil() {
  const top = [...D.crime].sort((a, b) => b.total - a.total).slice(0, 8);
  const box = $('#list-crime');
  box.innerHTML = '<h2>Medio kilómetro con más denuncias</h2>' + top.map((b) =>
    `<div class="item" tabindex="0" data-la="${b.pt[0]}" data-lo="${b.pt[1]}">${post(b.km0)}<div><h3>${b.total} denuncias</h3>` +
    `<p>${b.violent} con violencia · ${b.night} de noche${b.bike ? ' · ' + b.bike + ' robo de bici' : ''}</p></div></div>`).join('');
  bindItems(box, (el) => { crimeL.addTo(map); flyTo(+el.dataset.la!, +el.dataset.lo!, 16); });
  addEventListener('resize', () => { if (!$('#tab-perfil').hidden) drawCharts(); });
}
