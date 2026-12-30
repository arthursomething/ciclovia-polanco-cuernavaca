import { R } from './data';
import { $, fmt } from './ui';

/*
  Compartir la ruta abierta. En el celular abre el menú del sistema (WhatsApp, Mensajes…);
  en la computadora copia el enlace, que es lo que se suele querer ahí.
*/
const LABEL = 'Compartir';
let timer = 0;

/** Siempre la portada de la ruta, aunque se comparta desde Clima o Riesgo. */
const link = () => `${location.origin}${location.pathname}#/${R.id}`;

export function resetShare() {
  clearTimeout(timer);
  $('#share-label').textContent = LABEL;
}
function say(text: string) {
  resetShare();
  $('#share-label').textContent = text;
  timer = window.setTimeout(resetShare, 2200);
}

async function copy(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    say('Enlace copiado');
  } catch {
    // Sin permiso de portapapeles: se muestra el enlace ya seleccionado para copiarlo a mano
    window.prompt('Copia el enlace de la ruta:', url);
  }
}

export function initShare() {
  $('#btn-share').addEventListener('click', async () => {
    const url = link();
    const data = { title: R.title, text: `${R.title}: ${R.km.toFixed(1)} km${R.loop ? '' : ' de ida'} y ${fmt(R.up)} m de subida, en bici por la CDMX.`, url };
    if (!navigator.share || !matchMedia('(pointer: coarse)').matches) return copy(url);
    try { await navigator.share(data); }
    catch (e) { if ((e as Error).name !== 'AbortError') await copy(url); } // AbortError: cerró el menú sin compartir
  });
}
