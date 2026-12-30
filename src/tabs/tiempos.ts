import { R } from '../data';
import { $ } from '../ui';
import { add, list, me, remove, SHARED, type Tiempo } from '../tiempos-api';

/** Tiempos de los ciclistas en la ruta abierta. Los apodos los escribe cualquiera: siempre van con textContent. */

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.textContent = text;
  return e;
};
const two = (n: number) => String(n).padStart(2, '0');
const clock = (s: number) => `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
const speed = (s: number) => (R.km * 3600) / s;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
const day = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });

const ERR: Record<string, string> = {
  tiempo_invalido: 'Ese tiempo no cuadra con la distancia. Revísalo.',
  fecha_invalida: 'Revisa la fecha.',
  muchos_intentos: 'Ya van muchos tiempos seguidos. Espera un rato y vuelve a intentar.',
};
const input = (id: string) => $<HTMLInputElement>('#' + id);
const say = (text: string, bad = false) => { const m = $('#t-msg'); m.textContent = text; m.classList.toggle('bad', bad); };

function openForm(open: boolean) {
  $('#t-form').hidden = !open;
  $('#t-open').textContent = open ? 'Cancelar' : 'Subir mi tiempo';
  $('#t-open').setAttribute('aria-expanded', String(open));
}

function summary(ts: Tiempo[] | null) {
  const v = el('span', 'v');
  if (!ts) v.textContent = 'No se pudieron cargar';
  else if (!ts.length) v.textContent = 'Nadie ha subido el suyo';
  else v.append(el('b', '', clock(ts[0].segundos)), ` ${ts[0].apodo}`);
  $('#times-sum').replaceChildren(v);
}

function paint(ts: Tiempo[] | null, fresh?: string) {
  summary(ts);
  const out = $('#times-list');
  if (!ts) {
    const b = el('button', 'btn', 'Reintentar');
    b.type = 'button';
    b.addEventListener('click', () => loadTimes());
    out.replaceChildren(el('p', 'note', 'No se pudieron cargar los tiempos.'), b);
    return;
  }
  if (!ts.length) { out.replaceChildren(el('p', 'note', 'Todavía no hay tiempos. Sube el primero.')); return; }
  const ol = el('ol', 'times');
  ts.forEach((t, i) => {
    const li = el('li', t.id === fresh ? 'fresh' : '');
    const who = el('div', 'who');
    who.append(el('b', '', t.apodo), el('span', '', `${day(t.fecha)} · ${speed(t.segundos).toFixed(1)} km/h`));
    li.append(el('span', 'pos', String(i + 1)), who, el('span', 'clock', clock(t.segundos)));
    if (t.mio) {
      const b = el('button', 'del', 'Borrar');
      b.type = 'button';
      b.setAttribute('aria-label', `Borrar tu tiempo de ${clock(t.segundos)}`);
      // Dos toques para borrar, sin ventana de confirmación
      b.addEventListener('click', async () => {
        if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = '¿Seguro?'; return; }
        const ruta = R.id;
        b.disabled = true;
        try { await remove(ruta, t.id); if (ruta === R.id) { say('Tiempo borrado.'); loadTimes(); } }
        catch { b.disabled = false; say('No se pudo borrar. Intenta otra vez.', true); }
      });
      li.append(b);
    }
    ol.append(li);
  });
  out.replaceChildren(ol);
}

let ticket = 0;
async function loadTimes(fresh?: string) {
  const my = ++ticket;
  let ts: Tiempo[] | null = null;
  try { ts = await list(R.id); } catch { /* se avisa en pantalla */ }
  if (my === ticket) paint(ts, fresh); // si no, ya se abrió otra ruta
}

/** Al abrir una ruta. */
export function renderTimes() {
  $('#times-sum').replaceChildren(el('span', 'v', 'Cargando tiempos…'));
  $('#times-list').replaceChildren();
  $<HTMLFormElement>('#t-form').reset();
  input('t-nick').value = me().apodo;
  input('t-date').value = input('t-date').max = today();
  $('#times-note').textContent = `${R.loop ? 'La vuelta completa' : 'De inicio a fin, sin el regreso'}: ${R.km.toFixed(1)} km. Pon el tiempo que te marcó tu app o tu reloj.`;
  say('');
  openForm(false);
  loadTimes();
}

export function initTimes() {
  $('#times-local').hidden = SHARED;
  const btn = $<HTMLButtonElement>('#t-save');
  $('#t-open').addEventListener('click', () => { openForm($('#t-form').hidden); say(''); });
  $('#t-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fail = (id: string, text: string) => { say(text, true); input(id).focus(); };
    const apodo = input('t-nick').value.trim().replace(/\s+/g, ' ');
    if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,19}$/u.test(apodo)) return fail('t-nick', 'El apodo lleva de 2 a 20 letras o números.');
    const [h, m, s] = ['t-h', 't-m', 't-s'].map((id) => (/^\d*$/.test(input(id).value.trim()) ? +input(id).value : NaN));
    if (![h, m, s].every(Number.isInteger) || m > 59 || s > 59) return fail('t-h', 'Revisa el tiempo: los minutos y segundos van de 0 a 59.');
    const segundos = h * 3600 + m * 60 + s;
    if (!segundos) return fail('t-h', 'Falta tu tiempo.');
    if (speed(segundos) > 45) return fail('t-h', `Serían ${Math.round(speed(segundos))} km/h de promedio. Revisa el tiempo.`);
    if (speed(segundos) < 2) return fail('t-h', 'Es demasiado tiempo para esta distancia. Revísalo.');
    const fecha = input('t-date').value;
    if (!fecha || fecha > today() || fecha < '2000-01-01') return fail('t-date', 'Revisa la fecha.');

    const ruta = R.id;
    btn.disabled = true;
    say('Guardando…');
    try {
      const id = await add(ruta, { apodo, segundos, fecha });
      if (ruta !== R.id) return;
      ['t-h', 't-m', 't-s'].forEach((x) => { input(x).value = ''; });
      openForm(false);
      say('Listo, ya quedó tu tiempo.');
      loadTimes(id);
    } catch (e) {
      if (ruta === R.id) say(ERR[(e as Error).message] ?? 'No se pudo guardar. Intenta otra vez.', true);
    } finally { btn.disabled = false; }
  });
}
