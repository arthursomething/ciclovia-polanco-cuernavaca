import type { Facility, LatLon } from './data';

export const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
export const fmt = (n: number) => n.toLocaleString('es-MX');
export const fmtL = (m: number) => (m >= 1000 ? (m / 1000).toFixed(1) + ' km' : m + ' m');

export const FAC: Record<Facility, string> = { 0: 'Por calle', 1: 'Ciclovía separada', 2: 'Ciclocarril', 3: 'Carril bus-bici' };

export const post = (km: number) => `<div class="km"><b>${(+km).toFixed(1)}</b><span>km</span></div>`;
export const tags = (t: [string, string][]) => (t.length ? `<div class="tags">${t.map(([c, s]) => `<span class="tag ${c}">${s}</span>`).join('')}</div>` : '');

/** Lee un color de las variables CSS (para Leaflet y canvas, que no entienden var()). */
export const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function crossingES(c: string) {
  return ({ traffic_signals: 'con semáforo', marked: 'paso marcado', zebra: 'paso de cebra', uncontrolled: 'sin semáforo', unmarked: 'sin marcar' } as Record<string, string>)[c] || 'tipo de cruce sin dato';
}
export function barrierES(b: string) {
  return ({ bollard: 'Bolardo', cycle_barrier: 'Reja tipo laberinto', gate: 'Reja / portón' } as Record<string, string>)[b] || b;
}

/** Distancia aproximada en metros (suficiente a esta escala). */
export const dist = (a: LatLon, b: LatLon) => {
  const k = 111320 * Math.cos((a[0] * Math.PI) / 180);
  return Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * k);
};

/** Hace clicables (y activables con Enter) los .item de un contenedor. */
export function bindItems(container: HTMLElement, onGo: (el: HTMLElement) => void) {
  container.querySelectorAll<HTMLElement>('.item').forEach((el, i) => {
    el.setAttribute('role', 'button');
    el.style.setProperty('--i', String(i));
    el.addEventListener('click', () => onGo(el));
    el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onGo(el); } });
  });
}
