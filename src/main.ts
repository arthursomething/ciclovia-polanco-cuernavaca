import 'leaflet/dist/leaflet.css';
import './styles.css';
import type L from 'leaflet';
import { D, loadRoute, R, ROUTES, setRoute, type Group, type RouteId } from './data';
import { initTalleres, renderTalleres } from './tabs/talleres';
import { crimeL, entryL, frame, galleryL, map, mountRoute, unmountRoute } from './map';
import { $, FAC, fmt } from './ui';
import { activeRoute, initGallery, setActive, setGroup, shown } from './gallery';
import { drawProfile, initProfile, resetProfile } from './profile';
import { renderTramos } from './tabs/tramos';
import { initEntrar, nearL, renderEntrar } from './tabs/entrar';
import { drawCrime, initRiesgo, renderRiesgo } from './tabs/riesgo';
import { loadWeather } from './tabs/clima';
import { initTimes, renderTimes } from './tabs/tiempos';
import { initShare, resetShare } from './share';
import { close3d, init3d } from './vista3d';
import { renderMaps } from './mapas';
import { closeSheet, HOJAS, initSheet, openSheet, type Hoja } from './hoja';
import { initPasaporte, miPasaporte } from './pasaporte';

/*
  Navegación (todo vive en el hash, para que el botón atrás y los enlaces directos funcionen)
    #/                    galería: el mapa con todas las rutas y sus tarjetas
    #/retos               galería de los 12 retos del año
    #/letras              galería de las rutas que dibujan una letra
    #/larga               ruta abierta, pestaña Ruta
    #/larga/entrar        pestaña Dónde entrar
    #/larga/tiempos|talleres|clima|riesgo  vistas de detalle, con "Volver"
    #/sugerencias[/larga] hoja para mandar una sugerencia (sobre una ruta)
    #/apoyar              hoja para apoyar el proyecto
    #/pasaporte[/CODIGO]  pasaporte de los retos; sin código, el de este navegador o uno nuevo
    #/sellar[/CLAVE]      escanear pasaportes y sellarlos (solo con clave de organizador)
*/
type View = 'ruta' | 'entrar' | 'tiempos' | 'talleres' | 'clima' | 'riesgo';
interface Place { route: RouteId | null; view: View; group?: Group; hoja?: Hoja; sobre?: string }
const TABS: View[] = ['ruta', 'entrar'];
const VIEWS: View[] = ['ruta', 'entrar', 'tiempos', 'talleres', 'clima', 'riesgo'];
const DETAIL: Partial<Record<View, string>> = { tiempos: 'Tiempos', talleres: 'Talleres de bici', clima: 'Clima · 5 días', riesgo: 'Riesgo · denuncias' };
const layersOf = (v: View): L.Layer[] => (v === 'entrar' ? [entryL, nearL] : v === 'riesgo' ? [crimeL] : []);

function parse(): Place {
  const p = location.hash.replace(/^#\/?/, '').split('/');
  // Enlaces de la versión anterior (#clima, #riesgo, #entrar) apuntaban a la ruta de Cuernavaca
  if (VIEWS.includes(p[0] as View)) return { route: 'cuernavaca', view: p[0] as View };
  if (HOJAS.includes(p[0] as Hoja)) return { route: null, view: 'ruta', group: 'rutas', hoja: p[0] as Hoja, sobre: p[1] };
  const route = ROUTES.find((r) => r.id === p[0])?.id ?? null;
  return { route, view: route && VIEWS.includes(p[1] as View) ? (p[1] as View) : 'ruta', group: p[0] === 'letras' || p[0] === 'retos' ? p[0] : 'rutas' };
}
const hashOf = ({ route, view, group, hoja, sobre }: Place) => (hoja ? `#/${hoja}${sobre ? '/' + sobre : ''}` : route ? `#/${route}${view === 'ruta' ? '' : '/' + view}` : group && group !== 'rutas' ? `#/${group}` : '#/');
/** La galería de la que viene la ruta abierta. */
const home = (): Place => ({ route: null, view: 'ruta', group: R.group });

let place: Place = { route: null, view: 'ruta' }; // lo que está abierto, aunque lo tape una hoja
let sheet: Place | null = null;
let opener: HTMLElement | null = null;
let lastTab: View = 'ruta';
let depth = 0; // pasos dados dentro de la página: si hay, "volver" usa el historial
let ticket = 0;

function showView(view: View) {
  if (view === 'entrar' || view === 'riesgo' || view === 'talleres') close3d(); // estas vistas viven en el mapa normal
  place.view = view;
  const title = DETAIL[view];
  if (!title) lastTab = view;
  $('#tabs').hidden = !!title;
  $('#subnav').hidden = !title;
  if (title) $('#subtitle').textContent = title;
  document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach((b) => { const on = b.dataset.view === view; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  document.querySelectorAll<HTMLButtonElement>('.sum-row').forEach((b) => b.classList.toggle('active', b.dataset.open === view));
  VIEWS.forEach((v) => { $('#view-' + v).hidden = v !== view; });
  const on = layersOf(view);
  [entryL, nearL, crimeL].forEach((l) => (on.includes(l) ? map.addLayer(l) : map.removeLayer(l)));
  if (view === 'ruta') drawProfile();
  if (view === 'riesgo') drawCrime();

  // Volver arriba del contenido; en celular, dejar las pestañas a la vista
  $('#view-' + view).scrollTop = 0;
  const aside = $('aside'), header = $('header');
  if (aside.scrollTop > header.offsetHeight) aside.scrollTop = header.offsetHeight;
}

function fillHeader() {
  const calc = !!D.legs;
  $('#r-title').textContent = R.heading;
  $('#s-km').textContent = R.km.toFixed(1);
  $('#s-km-l').textContent = R.loop ? 'km' : 'km solo de ida';
  $('#one-way').hidden = R.loop; // el circuito ya regresa al punto de salida
  $('#walk').hidden = !(D.walk && D.walk >= 50);
  $('#walk').textContent = `Unos ${Math.round((D.walk ?? 0) / 10) * 10} m van por andador o banqueta: ahí toca bajarse y caminar.`;
  $('#s-up').textContent = fmt(R.up);
  $('#s-pct').textContent = R.pct + '%';
  $('#s-unc').textContent = String(R.streets);
  $('#s-unc-l').textContent = calc ? 'tramos por calle' : 'tramos confusos';
  $('#wx-note').textContent = R.wxNote;
  $('#foot').textContent = calc ? 'Ruta calculada en diciembre de 2026.' : 'Trazo de octubre de 2026.';
  // El GPX va arriba, junto a los mapas; aquí solo lo demás
  const extra = R.files.slice(1);
  $('#files-h').hidden = !extra.length;
  $('#files').innerHTML = extra.map(([n, f]) => `<a class="btn" href="descargas/${f}" download>${n}</a>`).join('');

  // De qué está hecha la ruta (solo si se conoce el tipo de carril)
  $('#mix').innerHTML = calc
    ? `<div class="mix" role="img" aria-label="${[1, 2, 3, 0].map((f) => `${FAC[f as 0]}: ${R.mix[f]} km`).join(', ')}">${[1, 2, 3, 0].map((f) => `<i class="m${f}" style="flex:${R.mix[f]}"></i>`).join('')}</div>` +
      `<div class="mix-key">${[1, 2, 3, 0].map((f) => `<span><i class="m${f}"></i>${FAC[f as 0]} <b>${R.mix[f]}</b> km</span>`).join('')}</div>`
    : '';
  const legend: [string, string][] = calc
    ? [['sw-route', 'Ciclovía'], ['sw-bus', 'Carril bus-bici'], ['sw-unclear', 'Por calle']]
    : [['sw-route', 'Ciclovía marcada'], ['sw-unclear', 'Sin marcar o por calle'], ['sw-inv', 'Casas sobre la vía'], ['sw-alt', 'Rodeo por calle'], ['sw-ext', 'Extensión a La Cima']];
  $('#legend').innerHTML = legend.map(([c, t]) => `<span><i class="${c}"></i>${t}</span>`).join('');
}

function setMode(mode: 'gallery' | 'route') {
  close3d();
  document.body.dataset.mode = mode;
  $('aside').inert = mode === 'gallery';
  $('#gallery').inert = mode === 'route';
  map.invalidateSize({ animate: false });
}

async function render(next: Place, first = false) {
  if (next.hoja) {
    if (first) render({ route: null, view: 'ruta', group: 'rutas' }, true);
    // Con el código en la dirección, guardar la página o ponerla en la pantalla de inicio guarda la tarjeta
    if (next.hoja === 'pasaporte' && !next.sobre && miPasaporte()) { next = { ...next, sobre: miPasaporte() }; history.replaceState(null, '', hashOf(next)); }
    sheet = next;
    openSheet(next.hoja!, next.sobre);
    return;
  }
  if (sheet) {
    sheet = null;
    closeSheet();
    opener?.focus({ preventScroll: true });
    if (hashOf(next) === hashOf(place)) return; // sigue abierto lo que había debajo
  }
  const my = ++ticket;
  if (!next.route) {
    place = next;
    unmountRoute();
    [nearL].forEach((l) => map.removeLayer(l));
    setGroup(next.group ?? 'rutas');
    galleryL.addTo(map);
    setMode('gallery');
    document.title = 'Rutas en bici · Ciudad de México';
    setActive(activeRoute(), { scroll: true });
    frame(shown().flatMap((r) => r.line), !first);
    return;
  }
  if (place.route !== next.route || !D || document.body.dataset.mode === 'gallery') {
    document.body.classList.add('loading');
    let got;
    try { got = await loadRoute(next.route); }
    catch { if (my === ticket) { document.body.classList.remove('loading'); history.replaceState(null, '', '#/'); render({ route: null, view: 'ruta' }); } return; }
    if (my !== ticket) return; // el usuario ya eligió otra cosa
    document.body.classList.remove('loading');
    close3d(); // antes de cambiar de ruta: el recorrido usa los datos de la anterior
    setRoute(got.data, got.meta);
    setGroup(R.group);
    setActive(next.route);
    map.removeLayer(galleryL);
    map.removeLayer(nearL);
    mountRoute(R.loop);
    setMode('route');
    document.title = `${R.title} · Rutas en bici CDMX`;
    fillHeader();
    resetShare();
    renderMaps(D.path, D.cum, R.files[0][1], R.group === 'letras');
    resetProfile();
    renderTramos();
    renderEntrar();
    renderRiesgo();
    renderTalleres();
    renderTimes();
    loadWeather();
    $('aside').scrollTop = 0;
    frame(D.path, !first);
    if (!first) $('#r-title').focus({ preventScroll: true });
  }
  place = next;
  showView(next.view);
}

function go(next: Place) {
  const h = hashOf(next);
  if (h === hashOf(sheet ?? place)) return;
  history.pushState(null, '', h);
  depth++;
  render(next);
}
/** Sube un nivel: de detalle a pestaña, o de ruta a galería. */
function up(next: Place) {
  if (depth > 0 && next.route === place.route) { history.back(); return; }
  go(next);
}
const leaveSheet = () => { if (depth > 0) history.back(); else go(place); };
const back = () => up({ route: place.route, view: lastTab });

// Copia de revisión en /borrador/: se marca para no confundirla con el sitio y no se indexa
if (location.pathname.includes('/borrador/')) {
  document.body.classList.add('draft');
  document.head.insertAdjacentHTML('beforeend', '<meta name="robots" content="noindex">');
}

initProfile();
initEntrar();
initRiesgo();
initTalleres();
initTimes();
initShare();
init3d();
document.querySelectorAll('.year-now').forEach((e) => { e.textContent = String(new Date().getFullYear()); });
initSheet();
initPasaporte((hoja, sobre, replace) => {
  const next: Place = { route: null, view: 'ruta', group: 'rutas', hoja, sobre };
  if (!replace) { go(next); return; }
  history.replaceState(null, '', hashOf(next));
  render(next);
});
initGallery((id) => go({ route: id, view: 'ruta' }));

document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach((b) => b.addEventListener('click', () => go({ route: place.route, view: b.dataset.view as View })));
document.querySelectorAll<HTMLButtonElement>('.sum-row').forEach((b) => b.addEventListener('click', () => {
  const v = b.dataset.open as View;
  if (place.view === v) back(); else go({ route: place.route, view: v });
}));
document.querySelectorAll<HTMLElement>('[data-hoja]').forEach((b) => b.addEventListener('click', () => {
  if (!sheet) opener = b;
  go({ route: null, view: 'ruta', hoja: b.dataset.hoja as Hoja, sobre: b.dataset.hoja === 'sugerencias' && !sheet && place.route ? place.route : undefined });
}));
$('#sheet-back').addEventListener('click', leaveSheet);
$('#btn-back').addEventListener('click', back);
$('#btn-all').addEventListener('click', () => go(home()));
document.querySelectorAll<HTMLButtonElement>('#groups button').forEach((b) => b.addEventListener('click', () => go({ route: null, view: 'ruta', group: b.dataset.group as Group })));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheet) { leaveSheet(); return; }
  if (e.key !== 'Escape' || !place.route) return;
  if (DETAIL[place.view]) back(); else go(home());
});
addEventListener('popstate', () => { depth = Math.max(0, depth - 1); render(parse()); });

// Teclado en las pestañas: flechas izquierda/derecha
$('#tabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const n = TABS[(TABS.indexOf(lastTab) + 1) % TABS.length];
  go({ route: place.route, view: n });
  $<HTMLButtonElement>(`#tabs button[data-view="${n}"]`).focus();
});

render(parse(), true);
