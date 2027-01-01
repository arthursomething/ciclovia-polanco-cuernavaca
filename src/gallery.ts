import { retoActual, ROUTES, type Group, type RouteId, type RouteMeta } from './data';
import { frame, highlight, onRoutePick, showGroup } from './map';
import { todayFor } from './tabs/clima';
import { $, fmt } from './ui';

/** Mini perfil. La escala vertical es la misma en todas las tarjetas: una ruta plana se ve plana. */
const LO = Math.min(...ROUTES.map((r) => r.eleMin)), HI = Math.max(...ROUTES.map((r) => r.eleMax));
function spark(v: number[]) {
  const W = 280, H = 54, y = (e: number) => 4 + (H - 8) * (1 - (e - LO) / (HI - LO));
  const pts = v.map((e, i) => `${((i / (v.length - 1)) * W).toFixed(1)},${y(e).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,${H} ${pts} ${W},${H}"/><polyline points="${pts}" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Dibujo de la letra, con la misma proporción que tiene en el mapa. */
function shape(r: RouteMeta) {
  const k = Math.cos((19.4 * Math.PI) / 180), xs = r.line.map((p) => p[1] * k), ys = r.line.map((p) => -p[0]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, s = 100 / h;
  const pts = xs.map((x, i) => `${((x - x0) * s).toFixed(1)},${((ys[i] - y0) * s).toFixed(1)}`).join(' ');
  return `<svg class="shape" viewBox="-4 -4 ${(w * s + 8).toFixed(1)} 108" aria-hidden="true"><polyline points="${pts}"/></svg>`;
}

let active: RouteId = ROUTES[0].id;
export const activeRoute = () => active;

let group: Group = 'rutas';
/** Rutas del grupo que se está viendo. */
export const shown = () => ROUTES.filter((r) => r.group === group);

const INTRO: Record<Group, string> = {
  rutas: '¿A dónde rodamos hoy? Escoge una ruta y checa por dónde va, cómo está el clima y dónde irte con cuidado. Ojo: los km son solo de ida.',
  retos: 'Un reto por mes. Todos salen de Huipulco y cada mes llegas más lejos, hasta que en diciembre te avientas La más larga completa. Ojo: los km son solo de ida.',
  letras: 'También puedes dibujar con tu ruta. Escoge una letra, sigue el trazo y graba tu rodada para que quede el dibujo. Ojo: muchas calles no tienen ciclovía.',
};
export function setGroup(g: Group) {
  group = g;
  document.documentElement.dataset.group = g; // cambia el color de los tramos por calle
  showGroup(g);
  $('#cards').classList.toggle('tiles', g === 'letras');
  $('#cards').classList.toggle('meses', g === 'retos');
  document.querySelectorAll<HTMLElement>('.card').forEach((c) => { c.hidden = c.dataset.group !== g; });
  document.querySelectorAll<HTMLButtonElement>('#groups button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.group === g)));
  $('#intro-text').textContent = INTRO[g];
  if (!shown().some((r) => r.id === active)) active = g === 'retos' ? retoActual() : shown()[0].id;
}

export function setActive(id: RouteId, opts: { scroll?: boolean; fit?: boolean } = {}) {
  active = id;
  document.querySelectorAll<HTMLElement>('.card').forEach((c) => c.classList.toggle('on', c.dataset.id === id));
  highlight(id);
  if (opts.scroll) {
    const box = $('#cards'), card = $(`.card[data-id="${id}"]`);
    box.scrollTo({ left: card.offsetLeft - (box.clientWidth - card.offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  if (opts.fit) frame(ROUTES.find((r) => r.id === id)!.line);
}

export function initGallery(open: (id: RouteId) => void) {
  const box = $('#cards');
  box.innerHTML = ROUTES.map((r, i) => (r.group === 'letras' ? `
    <button type="button" class="card tile${/\d/.test(r.id) ? ' year' : ''}" data-id="${r.id}" data-group="letras" style="--i:0" aria-label="${r.title}, ${r.km.toFixed(1)} km">${shape(r)}<b>${/\d/.test(r.id) ? `${r.title} · ` : ''}${r.km.toFixed(1)} km</b></button>` : `
    <button type="button" class="card" data-id="${r.id}" data-group="${r.group}" style="--i:${i % 5}">
      <span class="card-top"><span class="kind">${r.kind}</span><span class="card-wx" data-wx="${r.id}"></span></span>
      <strong>${r.title}</strong>
      <span class="blurb">${r.blurb}</span>
      ${spark(r.spark)}
      <span class="facts">
        <span><b>${r.km.toFixed(1)}</b> km${r.loop ? '' : ' de ida'}</span>
        <span><b>${fmt(r.up)}</b> m de subida</span>
        <span><b>${r.pct}%</b> en ciclovía</span>
      </span>
    </button>`)).join('');

  const cards = [...box.querySelectorAll<HTMLButtonElement>('.card')];
  let dwell = 0;
  const swipes = () => box.scrollWidth > box.clientWidth + 8;
  cards.forEach((c) => {
    const id = c.dataset.id as RouteId;
    c.addEventListener('click', () => open(id));
    // Con el cursor: resalta al instante y encuadra solo si te quedas en la tarjeta
    c.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (active !== id) setActive(id);
      clearTimeout(dwell);
      dwell = window.setTimeout(() => { if (document.body.dataset.mode === 'gallery') setActive(id, { fit: true }); }, 280);
    });
    c.addEventListener('pointerleave', () => clearTimeout(dwell));
    c.addEventListener('focus', () => { if (active !== id && c.matches(':focus-visible')) setActive(id, { scroll: true, fit: true }); });
  });

  // En carrusel (celular), la tarjeta centrada es la activa y el mapa la encuadra
  let t = 0;
  box.addEventListener('scroll', () => {
    if (!swipes() || document.body.dataset.mode !== 'gallery') return;
    clearTimeout(t);
    t = window.setTimeout(() => {
      const mid = box.scrollLeft + box.clientWidth / 2;
      const c = cards.filter((x) => !x.hidden).reduce((a, b) => (Math.abs(b.offsetLeft + b.offsetWidth / 2 - mid) < Math.abs(a.offsetLeft + a.offsetWidth / 2 - mid) ? b : a));
      if (c.dataset.id !== active) setActive(c.dataset.id as RouteId, { fit: true });
    }, 90);
  }, { passive: true });

  // Respaldo: si el navegador no movió la fila con el dedo (pasa en algunos celulares), se avanza a la tarjeta de al lado
  let from: { x: number; y: number; left: number } | null = null;
  box.addEventListener('touchstart', (e) => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, left: box.scrollLeft } : null; }, { passive: true });
  box.addEventListener('touchcancel', () => { from = null; }, { passive: true }); // el navegador ya la está deslizando
  box.addEventListener('touchend', (e) => {
    if (!from || !swipes()) return;
    const dx = e.changedTouches[0].clientX - from.x, dy = e.changedTouches[0].clientY - from.y, stuck = Math.abs(box.scrollLeft - from.left) < 2;
    from = null;
    if (!stuck || Math.abs(dx) < 30 || Math.abs(dx) < Math.abs(dy) * 0.5) return;
    const list = shown(), next = list[list.findIndex((r) => r.id === active) + (dx < 0 ? 1 : -1)];
    if (next) setActive(next.id, { scroll: true, fit: true });
  }, { passive: true });

  // Tocar una línea en el mapa: primero la elige, la segunda vez la abre
  onRoutePick((id) => { if (document.body.dataset.mode !== 'gallery') return; if (id === active) open(id); else setActive(id, { scroll: true, fit: true }); });

  ROUTES.filter((r) => r.group !== 'letras').forEach((r) => todayFor(r.id).then((w) => {
    $(`[data-wx="${r.id}"]`).innerHTML = `<b>${w.temp}</b> <span class="tag ${w.cls}">${w.text}</span>`;
  }).catch(() => { /* sin pronóstico: la tarjeta funciona igual */ }));
}
