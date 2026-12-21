import './styles.css';
import type L from 'leaflet';
import { D } from './data';
import { crimeL, entryL, map } from './map';
import { $, fmt } from './ui';
import { drawProfile, initProfile } from './profile';
import { renderTramos } from './tabs/tramos';
import { initEntrar, nearL } from './tabs/entrar';
import { drawCrime, initRiesgo } from './tabs/riesgo';
import { loadWeather } from './tabs/clima';

$('#s-km').textContent = D.total_km.toFixed(1);
$('#s-up').textContent = fmt(D.gain_smooth);
$('#s-top').textContent = fmt(D.ele1);
$('#s-unc').textContent = String(D.unclear.length);

initProfile();
renderTramos();
initEntrar();
initRiesgo();
loadWeather();

/*
  Navegación del panel
  - Pestañas (ruta, entrar): las dos formas principales de usar el mapa.
  - Vistas de detalle (clima, riesgo): se abren desde los resúmenes del encabezado y tienen "Volver".
  El estado vive en el hash (#entrar, #clima, #riesgo) para que el botón atrás del navegador o del celular funcione.
*/
type View = 'ruta' | 'entrar' | 'clima' | 'riesgo';
const TABS: View[] = ['ruta', 'entrar'];
const DETAIL: Record<string, string> = { clima: 'Clima · 5 días', riesgo: 'Riesgo · denuncias' };
const VIEW_LAYERS: Partial<Record<View, L.Layer[]>> = { entrar: [entryL, nearL], riesgo: [crimeL] };

const views: View[] = ['ruta', 'entrar', 'clima', 'riesgo'];
const parse = (h: string): View => (views.includes(h.slice(1) as View) ? (h.slice(1) as View) : 'ruta');
let lastTab: View = 'ruta';
let current: View | null = null;
let openedInApp = false; // si la vista de detalle se abrió desde aquí, "Volver" usa el historial

function show(view: View) {
  if (view === current) return;
  current = view;
  const isDetail = view in DETAIL;
  if (!isDetail) lastTab = view;

  $('#tabs').hidden = isDetail;
  $('#subnav').hidden = !isDetail;
  if (isDetail) $('#subtitle').textContent = DETAIL[view];
  document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === view)));
  document.querySelectorAll<HTMLButtonElement>('.sum-row').forEach((b) => b.classList.toggle('active', b.dataset.open === view));
  views.forEach((v) => { $('#view-' + v).hidden = v !== view; });

  for (const [v, layers] of Object.entries(VIEW_LAYERS)) layers!.forEach((l) => (v === view ? map.addLayer(l) : map.removeLayer(l)));

  if (view === 'ruta') drawProfile();
  if (view === 'riesgo') drawCrime();

  // Volver arriba del contenido de la vista; en celular, dejar las pestañas a la vista
  $('#view-' + view).scrollTop = 0;
  const aside = $('aside'), header = $('header');
  if (aside.scrollTop > header.offsetHeight) aside.scrollTop = header.offsetHeight;
}

function go(view: View) {
  const hash = view === 'ruta' ? '' : '#' + view;
  if (location.hash === hash) return;
  if (view in DETAIL) openedInApp = true;
  history.pushState(null, '', hash || location.pathname + location.search);
  show(view);
}

function back() {
  if (openedInApp) { openedInApp = false; history.back(); }
  else { history.replaceState(null, '', lastTab === 'ruta' ? location.pathname + location.search : '#' + lastTab); show(lastTab); }
}

document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach((b) => b.addEventListener('click', () => go(b.dataset.view as View)));
document.querySelectorAll<HTMLButtonElement>('.sum-row').forEach((b) => b.addEventListener('click', () => {
  const v = b.dataset.open as View;
  if (current === v) back(); else go(v);
}));
$('#btn-back').addEventListener('click', back);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && current && current in DETAIL) back(); });
addEventListener('popstate', () => show(parse(location.hash)));

// Teclado en las pestañas: flechas izquierda/derecha
$('#tabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const i = TABS.indexOf(lastTab), n = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
  go(n); $<HTMLButtonElement>(`#tabs button[data-view="${n}"]`).focus();
});

show(parse(location.hash));
