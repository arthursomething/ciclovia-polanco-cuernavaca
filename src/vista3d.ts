import { $ } from './ui';
import { D, R, type LatLon } from './data';
import type { Escena } from './map3d';

/*
  Vista 3D de la ruta abierta. Este archivo es ligero y siempre está cargado; el mapa 3D
  (MapLibre, cerca de 1 MB) se descarga solo cuando alguien la abre.
*/
let scene: Escena | null = null;
let ticket = 0;
export const is3d = () => document.body.classList.contains('v3d');

const say = (text: string) => { const m = $('#msg-3d'); m.textContent = text; m.hidden = !text; };
const sync = () => document.querySelectorAll<HTMLElement>('[data-3d]').forEach((b) => { b.setAttribute('aria-pressed', String(is3d())); });

export async function open3d() {
  if (is3d()) return;
  const my = ++ticket;
  document.body.classList.add('v3d');
  $('#map3d').hidden = false;
  $('#map').inert = true;
  $('#play-3d').hidden = true;
  $('#read-3d').textContent = '';
  say('Cargando el relieve…');
  sync();
  try {
    const { crear } = await import('./map3d');
    if (my !== ticket) return;
    scene = crear(D, R.loop, () => { if (my === ticket) { say(''); $('#play-3d').hidden = false; } }, () => { if (my === ticket) say('No se pudo cargar el mapa 3D. Revisa tu conexión y ábrelo otra vez.'); });
  } catch {
    if (my === ticket) say('Tu navegador no pudo abrir el mapa 3D.');
  }
}

export function close3d() {
  ticket++;
  scene?.quitar();
  scene = null;
  document.body.classList.remove('v3d');
  $('#map3d').hidden = true;
  $('#map').inert = false;
  sync();
}

/** Lo que llega del resto de la página: el punto del perfil y los toques en la lista. Devuelven false si no hay vista 3D. */
export function hover3d(p: LatLon | null) { scene?.punto(p); return !!scene; }
export function fly3d(la: number, lo: number) { scene?.irA([la, lo]); return !!scene; }

export function init3d() {
  document.querySelectorAll<HTMLElement>('[data-3d]').forEach((b) => b.addEventListener('click', () => (is3d() ? close3d() : open3d())));
  $('#play-3d').addEventListener('click', () => scene?.recorrer());
}
