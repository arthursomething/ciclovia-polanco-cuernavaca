import { GOOGLE_KEY } from './google-key';
import ids from './data/google-ids.json';

/*
  Foto, precios y horario de un taller con Places UI Kit: es lo único de Google que se puede mostrar sobre un mapa
  que no es de Google. Se pide al abrir el taller (cada vez cuenta como una consulta) y no se guarda nada;
  lo único que se conserva es el id del lugar (pipeline/google-ids.mjs).
*/
export const googleId = (lat: number, lon: number) => (GOOGLE_KEY ? (ids as Record<string, string>)[`${lat},${lon}`] : undefined);

type Importer = { maps: { importLibrary?: (n: string) => Promise<unknown> } };
let ready: Promise<unknown> | null = null;
const load = () => (ready ??= new Promise<void>((ok, fail) => {
  const s = document.createElement('script');
  (window as unknown as Record<string, unknown>).__gmaps = () => ok();
  s.src = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_KEY}&v=weekly&loading=async&libraries=places&language=es&region=MX&callback=__gmaps`;
  s.onerror = () => fail(new Error('maps'));
  document.head.append(s);
}).then(() => (window as unknown as { google: Importer }).google.maps.importLibrary!('places')).catch((e) => { ready = null; throw e; }));

/** Llena la caja con la ficha de Google. Avisa al terminar, para acomodar el globo. */
export async function googleCard(box: HTMLElement, id: string, done: () => void) {
  const fail = () => { box.textContent = 'Google no respondió. Búscalo con el enlace.'; done(); };
  try { await load(); } catch { fail(); return; }
  box.innerHTML = '<gmp-place-details><gmp-place-details-place-request></gmp-place-details-place-request><gmp-place-media lightbox-preferred></gmp-place-media><gmp-place-name></gmp-place-name><gmp-place-rating></gmp-place-rating><gmp-place-price></gmp-place-price><gmp-place-opening-hours></gmp-place-opening-hours><gmp-place-attribution></gmp-place-attribution></gmp-place-details>';
  const el = box.firstElementChild!;
  el.addEventListener('gmp-load', done);
  el.addEventListener('gmp-error', fail);
  el.firstElementChild!.setAttribute('place', id);
}
