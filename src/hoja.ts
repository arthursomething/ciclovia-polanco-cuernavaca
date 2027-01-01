import { ROUTES } from './data';
import { rpc } from './tiempos-api';
import { APOYO, APOYO_LISTO } from './apoyo';
import { closePasaporte, openPasaporte, openSellar } from './pasaporte';
import { $ } from './ui';

/** Hoja sobre la página: mandar una sugerencia, apoyar el proyecto, el pasaporte de los retos y la vista para sellarlo. */
export type Hoja = 'sugerencias' | 'apoyar' | 'pasaporte' | 'sellar';
const DRAFT = location.pathname.includes('/borrador/');
/** El apoyo se publica hasta tener el enlace de pago; en el borrador se ve como prueba. */
export const HOJAS: Hoja[] = APOYO_LISTO || DRAFT ? ['sugerencias', 'pasaporte', 'sellar', 'apoyar'] : ['sugerencias', 'pasaporte', 'sellar'];

const TITLE: Record<Hoja, string> = { sugerencias: '¿Qué le falta?', apoyar: 'Apoya el proyecto', pasaporte: 'Pasaporte de retos', sellar: 'Poner sellos' };
const ERR: Record<string, string> = { muchos_intentos: 'Ya mandaste varias seguidas. Espera un rato y vuelve a intentar.' };
const BEHIND = ['.intro', '#gallery', 'aside', '#map'];

const kind = () => $<HTMLInputElement>('#s-form input[name="tipo"]:checked').value;
const text = () => $<HTMLTextAreaElement>('#s-text');
const say = (t: string, bad = false) => { const m = $('#s-msg'); m.textContent = t; m.classList.toggle('bad', bad); };
const sync = () => { $('#s-route-row').hidden = kind() !== 'ruta'; };

/** `about`: la ruta desde la que se abrió (sugerencias), el código (pasaporte) o la clave (sellar). */
export function openSheet(h: Hoja, about = '') {
  $('#sheet').hidden = false;
  $('#sheet-title').textContent = TITLE[h];
  (Object.keys(TITLE) as Hoja[]).forEach((x) => { $('#hoja-' + x).hidden = x !== h; });
  BEHIND.forEach((s) => { $(s).inert = true; });
  if (h === 'sugerencias') {
    if (ROUTES.some((r) => r.id === about)) {
      $<HTMLInputElement>('#s-form input[value="ruta"]').checked = true;
      $<HTMLSelectElement>('#s-route').value = about;
    }
    sync();
    say('');
  }
  closePasaporte(); // apaga la cámara si se viene de sellar
  if (h === 'pasaporte') openPasaporte(about);
  if (h === 'sellar') openSellar(about);
  $('#sheet').scrollTop = 0;
  $('#sheet-title').focus({ preventScroll: true });
}
export function closeSheet() {
  closePasaporte();
  $('#sheet').hidden = true;
  const gallery = document.body.dataset.mode === 'gallery';
  $('.intro').inert = !gallery;
  $('#gallery').inert = !gallery;
  $('aside').inert = gallery;
  $('#map').inert = false;
}

export function initSheet() {
  document.querySelectorAll<HTMLElement>('[data-hoja="apoyar"]').forEach((b) => { b.hidden = !HOJAS.includes('apoyar'); });
  $('#s-route').innerHTML = '<option value="">Una ruta nueva</option>' + ([['rutas', 'Rutas'], ['retos', 'Retos'], ['letras', 'Letras']] as const)
    .map(([g, n]) => `<optgroup label="${n}">${ROUTES.filter((r) => r.group === g).map((r) => `<option value="${r.id}">${r.title}</option>`).join('')}</optgroup>`).join('');

  $('#apoyo-prueba').hidden = APOYO_LISTO;
  $('#apoyo-donde').textContent = APOYO.donde;
  $('#apoyo-link').innerHTML = APOYO_LISTO
    ? `<a class="btn primary" href="${APOYO.url}" target="_blank" rel="noopener">Dejar una aportación</a>`
    : '<button class="btn primary" type="button" disabled>Dejar una aportación</button>';

  document.querySelectorAll('#s-form input[name="tipo"]').forEach((i) => i.addEventListener('change', sync));
  const btn = $<HTMLButtonElement>('#s-send');
  $('#s-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const texto = text().value.trim();
    if (texto.length < 5) { say('Escribe un poco más.', true); text().focus(); return; }
    btn.disabled = true;
    say('Enviando…');
    try {
      await rpc('enviar_sugerencia', { p_tipo: kind(), p_ruta: (kind() === 'ruta' && $<HTMLSelectElement>('#s-route').value) || null, p_texto: texto });
      text().value = '';
      say('Listo, ya me llegó. ¡Gracias!');
    } catch (e) {
      say(ERR[(e as Error).message] ?? 'No se pudo mandar. Tu texto sigue aquí, intenta otra vez.', true);
    } finally { btn.disabled = false; }
  });
}
