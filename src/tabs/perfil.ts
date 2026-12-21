import { D } from '../data';
import { crimeL, flyTo, map } from '../map';
import { $, bindItems, cssVar, post } from '../ui';

function setup(cv: HTMLCanvasElement): [CanvasRenderingContext2D, number, number] {
  const r = cv.getBoundingClientRect();
  const dpr = devicePixelRatio || 1;
  cv.width = r.width * dpr;
  cv.height = r.height * dpr;
  const c = cv.getContext('2d')!;
  c.scale(dpr, dpr);
  return [c, r.width, r.height];
}

const L_PAD = 34, R_PAD = 4;

/** Rejilla horizontal punteada y etiquetas de ejes, en el estilo del resto de la interfaz. */
function grid(c: CanvasRenderingContext2D, w: number, h: number, ys: number[], yOf: (v: number) => number, xOf: (km: number) => number) {
  const faint = cssVar('--faint'), line = cssVar('--line');
  c.font = '10px "Geist Mono", ui-monospace, monospace';
  c.textBaseline = 'middle';
  c.lineWidth = 1;
  c.setLineDash([2, 3]);
  c.strokeStyle = line;
  ys.forEach((v) => {
    const y = Math.round(yOf(v)) + 0.5;
    c.beginPath(); c.moveTo(L_PAD, y); c.lineTo(w - R_PAD, y); c.stroke();
    c.fillStyle = faint; c.fillText(String(v), 0, y);
  });
  c.setLineDash([]);
  c.textBaseline = 'alphabetic';
  for (let k = 0; k <= 45; k += 10) { c.fillStyle = faint; c.fillText(String(k), xOf(k) - 4, h - 2); }
}

export function drawCharts() {
  const accent = cssVar('--accent'), red = cssVar('--red');

  // Perfil de elevación, suavizado con media móvil de 5 puntos
  let [c, w, h] = setup($<HTMLCanvasElement>('#c-prof'));
  const e = D.profile.map((p) => p.ele);
  const sm = e.map((_, i) => { const s = e.slice(Math.max(0, i - 2), i + 3); return s.reduce((a, b) => a + b) / s.length; });
  const lo = 2200, hi = 3000;
  const X = (km: number) => L_PAD + ((w - L_PAD - R_PAD) * km) / D.total_km;
  const Y = (v: number) => 6 + (h - 24) * (1 - (v - lo) / (hi - lo));

  // Tramos confusos como bandas suaves detrás de la curva
  c.fillStyle = red; c.globalAlpha = 0.08;
  D.unclear.forEach((u) => c.fillRect(X(u.km0), 6, Math.max(2, X(u.km1) - X(u.km0)), h - 24));
  c.globalAlpha = 1;
  grid(c, w, h, [2200, 2400, 2600, 2800, 3000], Y, X);

  const trace = () => { c.beginPath(); sm.forEach((v, i) => { const x = X(D.profile[i].km), y = Y(v); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); };
  trace(); c.lineTo(X(D.total_km), Y(lo)); c.lineTo(X(0), Y(lo)); c.closePath();
  c.fillStyle = accent; c.globalAlpha = 0.1; c.fill(); c.globalAlpha = 1;
  trace(); c.strokeStyle = accent; c.lineWidth = 1.75; c.lineJoin = 'round'; c.stroke();

  // Denuncias por medio kilómetro: total (tenue) y con violencia (sólido)
  [c, w, h] = setup($<HTMLCanvasElement>('#c-crime'));
  const m = Math.ceil(Math.max(...D.crime.map((b) => b.total)) / 10) * 10;
  const Yc = (v: number) => 6 + (h - 24) * (1 - v / m);
  const Xc = (km: number) => L_PAD + ((w - L_PAD - R_PAD) * km) / D.total_km;
  const bw = Math.max(1, ((w - L_PAD - R_PAD) * 0.5) / D.total_km - 1);
  const ticks: number[] = [];
  for (let v = 0; v <= m; v += m > 40 ? 20 : 10) ticks.push(v);
  grid(c, w, h, ticks, Yc, Xc);
  D.crime.forEach((b) => {
    c.fillStyle = red; c.globalAlpha = 0.22; c.fillRect(Xc(b.km0), Yc(b.total), bw, Yc(0) - Yc(b.total));
    c.globalAlpha = 0.9; c.fillRect(Xc(b.km0), Yc(b.violent), bw, Yc(0) - Yc(b.violent));
  });
  c.globalAlpha = 1;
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
