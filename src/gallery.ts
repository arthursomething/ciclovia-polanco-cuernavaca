import { ROUTES, type RouteId } from './data';
import { frame, highlight, onRoutePick } from './map';
import { todayFor } from './tabs/clima';
import { $, fmt } from './ui';

/** Mini perfil. La escala vertical es la misma en todas las tarjetas: una ruta plana se ve plana. */
const LO = Math.min(...ROUTES.map((r) => r.eleMin)), HI = Math.max(...ROUTES.map((r) => r.eleMax));
function spark(v: number[]) {
  const W = 280, H = 54, y = (e: number) => 4 + (H - 8) * (1 - (e - LO) / (HI - LO));
  const pts = v.map((e, i) => `${((i / (v.length - 1)) * W).toFixed(1)},${y(e).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,${H} ${pts} ${W},${H}"/><polyline points="${pts}" vector-effect="non-scaling-stroke"/></svg>`;
}

let active: RouteId = ROUTES[0].id;
export const activeRoute = () => active;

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
  box.innerHTML = ROUTES.map((r, i) => `
    <button type="button" class="card" data-id="${r.id}" style="--i:${i}">
      <span class="card-top"><span class="kind">${r.kind}</span><span class="card-wx" data-wx="${r.id}"></span></span>
      <strong>${r.title}</strong>
      <span class="blurb">${r.blurb}</span>
      ${spark(r.spark)}
      <span class="facts">
        <span><b>${r.km.toFixed(1)}</b> km${r.loop ? '' : ' de ida'}</span>
        <span><b>${fmt(r.up)}</b> m de subida</span>
        <span><b>${r.pct}%</b> en ciclovía</span>
      </span>
    </button>`).join('');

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
      const c = cards.reduce((a, b) => (Math.abs(b.offsetLeft + b.offsetWidth / 2 - mid) < Math.abs(a.offsetLeft + a.offsetWidth / 2 - mid) ? b : a));
      if (c.dataset.id !== active) setActive(c.dataset.id as RouteId, { fit: true });
    }, 90);
  }, { passive: true });

  // Tocar una línea en el mapa: primero la elige, la segunda vez la abre
  onRoutePick((id) => { if (document.body.dataset.mode !== 'gallery') return; if (id === active) open(id); else setActive(id, { scroll: true, fit: true }); });

  ROUTES.forEach((r) => todayFor(r.id).then((w) => {
    $(`[data-wx="${r.id}"]`).innerHTML = `<b>${w.temp}</b> <span class="tag ${w.cls}">${w.text}</span>`;
  }).catch(() => { /* sin pronóstico: la tarjeta funciona igual */ }));
}
