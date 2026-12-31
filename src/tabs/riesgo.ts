import { D, R, ROUTES } from '../data';
import { flyTo } from '../map';
import { drawGrid, setupCanvas, xScale, yRange } from '../profile';
import { $, bindItems, cssVar, fmt, post } from '../ui';

const sum = (k: 'total' | 'violent' | 'bike' | 'night') => D.crime.reduce((a, b) => a + b[k], 0);
let HOT: typeof D.crime = [];

export function drawCrime() {
  if (!HOT.length) return;
  const [c, w, h] = setupCanvas($<HTMLCanvasElement>('#c-crime'));
  const red = cssVar('--red');
  const m = Math.ceil(HOT[0].total / 20) * 20;
  const X = xScale(w);
  const [t, b] = yRange(h);
  const Y = (v: number) => t + (b - t) * (1 - v / m);
  const bw = Math.max(1, X(0.5) - X(0) - 1);
  const ticks: number[] = [];
  for (let v = 0; v <= m; v += Math.max(10, Math.ceil(m / 80) * 20)) ticks.push(v);
  drawGrid(c, w, h, ticks, Y, X);
  // Tramos sin datos: franja gris, para que el hueco no se lea como cero denuncias
  c.fillStyle = cssVar('--faint'); c.globalAlpha = 0.18;
  D.crime_gaps?.forEach(([k0, k1]) => c.fillRect(X(k0), t, X(k1) - X(k0), b - t));
  c.fillStyle = red;
  D.crime.forEach((bin) => {
    c.globalAlpha = 0.22; c.fillRect(X(bin.km0), Y(bin.total), bw, Y(0) - Y(bin.total));
    c.globalAlpha = 0.9; c.fillRect(X(bin.km0), Y(bin.violent), bw, Y(0) - Y(bin.violent));
  });
  c.globalAlpha = 1;
}

export function initRiesgo() {
  addEventListener('resize', () => { if (D && !$('#view-riesgo').hidden) drawCrime(); });
}

export function renderRiesgo() {
  HOT = [...D.crime].sort((a, b) => b.total - a.total);
  // Sin denuncias descargadas no se muestra un cero: parecería una ruta sin riesgo
  const none = !HOT.length;
  $('#risk-gap').hidden = !none;
  $('#risk-data').hidden = none;
  const gap = R.gapKm ?? 0;
  $('#risk-partial').hidden = !gap;
  $('#risk-partial').textContent = `Ojo, está incompleto: me faltan las denuncias de ${gap.toFixed(1)} de los ${R.km.toFixed(1)} km (las franjas grises). El total real puede ser mayor.`;
  compare();
  if (none) { $('#risk-sum').innerHTML = '<span class="v">Sin datos todavía</span>'; return; }
  const TOTAL = sum('total'), VIOLENT = sum('violent'), BIKE = sum('bike'), NIGHT = sum('night');
  // Resumen en el encabezado
  const hot = HOT[0];
  $('#risk-sum').innerHTML = `<span class="v"><b>${fmt(TOTAL)}</b> denuncias${gap ? ' (parcial)' : ''}</span>${gap ? '' : `<span class="v">más en km <b>${hot.km0.toFixed(1)}</b></span>`}`;

  $('#risk-stats').innerHTML = [
    [fmt(TOTAL), `denuncias en 2 años${gap ? ' (parcial)' : ''}`],
    [fmt(VIOLENT), 'con violencia'],
    [fmt(NIGHT), 'de noche'],
    [fmt(BIKE), 'robo de bici'],
  ].map(([n, l]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join('');

  const box = $('#list-crime');
  box.innerHTML = HOT.slice(0, 8).map((b) =>
    `<div class="item" tabindex="0" data-la="${b.pt[0]}" data-lo="${b.pt[1]}">${post(b.km0)}<div><h3>${b.total} denuncias</h3>` +
    `<p>${b.violent} con violencia · ${b.night} de noche${b.bike ? ' · ' + b.bike + ' robo de bici' : ''}</p></div></div>`).join('');
  bindItems(box, (el) => flyTo(+el.dataset.la!, +el.dataset.lo!, 16));
}

/** Por kilómetro, para que rutas de distinto largo se puedan comparar. */
function compare() {
  // Las letras no tienen denuncias todavía: solo se agrega la que está abierta
  const list = ROUTES.filter((r) => r.group === 'rutas' || r.id === R.id);
  const top = Math.max(...list.map((r) => r.perKm ?? 0));
  $('#risk-compare').innerHTML = list.map((r) =>
    `<div class="cmp${r.id === R.id ? ' on' : ''}"><span>${r.title}${r.gapKm ? ' (parcial)' : ''}</span><i><b style="width:${(100 * (r.perKm ?? 0)) / top}%"></b></i><em>${r.perKm?.toFixed(1) ?? '–'}</em></div>`).join('');
}
