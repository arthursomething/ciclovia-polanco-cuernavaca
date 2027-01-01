import qrcode from 'qrcode-generator';
import { retoActual, ROUTES, type RouteId } from './data';
import { rpc } from './tiempos-api';
import { $ } from './ui';

/*
  Pasaporte de los retos: 12 sellos y un QR.
  - El ciclista lo crea sin cuenta. El código va en el enlace (#/pasaporte/CODIGO) y en el QR.
  - Quien abre #/sellar/CLAVE una vez queda como organizador en ese teléfono: escanea el QR y pone el sello.
  La base revisa la clave en cada sello (supabase/migrations/0009_pasaporte.sql); aquí solo cambia lo que se ve.
*/
interface Pase { codigo: string; apodo: string | null; sellos: Record<string, string> }
const RETOS = ROUTES.filter((r) => r.group === 'retos');
const mes = (id: string) => id.slice(5);
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE = /^[0-9A-HJKMNP-TV-Z]{16}$/;

const store = (k: string) => ({
  get: () => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } },
  set: (v: string) => { try { localStorage.setItem(k, v); } catch { /* almacenamiento no disponible: queda el enlace */ } },
});
const mio = store('pasaporte-mio'), clave = store('pasaporte-clave');
export const miPasaporte = () => mio.get();

/** Saca el código de lo que trae el QR (el enlace) o de lo que se escribe a mano. */
function codeOf(text: string) {
  const c = (text.split('/pasaporte/')[1] ?? text).toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return CODE.test(c) ? c : '';
}
const linkOf = (code: string) => `${location.origin}${location.pathname}#/pasaporte/${code}`;

const ERR: Record<string, string> = {
  no_existe: 'No encontré ese pasaporte.',
  sin_permiso: 'Este teléfono ya no tiene permiso para sellar. Abre otra vez tu enlace de organizador.',
  correo_invalido: 'Checa tu correo, parece que le falta algo.',
  apodo_invalido: 'Usa solo letras, números, espacios, puntos o guiones.',
  muchos_intentos: 'Se crearon muchos seguidos desde esta conexión. Espera un rato y vuelve a intentar.',
};
const errText = (e: unknown, other: string) => ERR[(e as Error).message] ?? other;
const sayer = (id: string) => (t: string, bad = false) => { const m = $(id); m.textContent = t; m.classList.toggle('bad', bad); };
const say = sayer('#p-msg'), sayScan = sayer('#x-msg');

let open: (hoja: 'pasaporte' | 'sellar', sobre: string, replace?: boolean) => void;
let pase: Pase | null = null;
let pick: RouteId = RETOS[0].id; // el reto que se va a sellar
let admin = false;
let ticket = 0; // cambia al abrir o cerrar: lo que llegue tarde se ignora
let poll = 0;

/* ---------- La tarjeta ---------- */
function paint(fresh = '') {
  if (!pase) return;
  const n = RETOS.filter((r) => pase!.sellos[r.id]).length, left = RETOS.length - n;
  $('#p-name').textContent = pase.apodo ?? '';
  $('#p-count').textContent = `${n} de ${RETOS.length}`;
  $('#p-left').textContent = !left ? '¡Completo!' : left === 1 ? '1 sello' : `${left} sellos`;
  $('#p-stamps').innerHTML = RETOS.map((r) => {
    const on = pase!.sellos[r.id], tag = admin ? 'button' : 'div';
    return `<${tag} class="stamp${on ? ' on' : ''}${r.id === fresh ? ' fresh' : ''}" ${admin ? `type="button" data-reto="${r.id}" aria-pressed="${r.id === pick}"` : 'role="img"'} aria-label="Reto de ${mes(r.id)}: ${on ? 'con sello' : 'sin sello'}"><b>${mes(r.id).slice(0, 3)}</b><span>${Math.round(r.km)}</span><i>km</i></${tag}>`;
  }).join('');
  paintAdmin();
}

let sure = false; // quitar un sello pide dos toques
function paintAdmin() {
  $('#p-admin').hidden = !admin;
  if (!admin || !pase) return;
  const on = pase.sellos[pick], b = $('#p-stamp');
  b.textContent = on ? (sure ? '¿Seguro? Toca otra vez para quitarlo' : `Quitar el sello de ${mes(pick)}`) : `Poner el sello de ${mes(pick)}`;
  b.classList.toggle('primary', !on);
}

function drawQr(code: string) {
  const q = qrcode(0, 'M');
  q.addData(linkOf(code));
  q.make();
  $('#p-qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  $('#p-code').textContent = code.match(/.{4}/g)!.join(' ');
}

const show = (what: 'new' | 'card' | 'none') => { if (what !== 'card') ['#p-admin', '#p-own', '#p-keep'].forEach((s) => { $(s).hidden = true; }); $('#p-new').hidden = what !== 'new'; $('#p-card').hidden = what !== 'card'; };

async function checkAdmin(my: number) {
  if (!clave.get()) return;
  const ok = await rpc<boolean>('es_organizador', { p_clave: clave.get() }).catch(() => false);
  if (my !== ticket || !ok) return;
  admin = true;
  if (pase) { paint(); mine(); }
}
/** Lo que solo sirve a quien trae la tarjeta, no a quien la está sellando. */
function mine() {
  const own = !!pase && mio.get() === pase.codigo;
  $('#p-own').hidden = !own;
  $('#p-keep').hidden = own || admin || !!mio.get();
}

export async function openPasaporte(raw: string) {
  const my = ++ticket, code = codeOf(raw);
  clearTimeout(poll);
  pase = null; admin = false; sure = false; pick = retoActual();
  say('');
  if (!code) { show('new'); if (raw) say('Ese enlace no está completo. Revisa que lo hayas copiado todo.', true); return; }
  show('none');
  say('Cargando…');
  try {
    const got = await rpc<Pase>('ver_pasaporte', { p_codigo: code });
    if (my !== ticket) return;
    pase = got;
    say('');
    drawQr(code);
    paint();
    mine();
    show('card');
    checkAdmin(my);
    watch(my, code, 60);
  } catch (e) {
    if (my !== ticket) return;
    say(errText(e, 'No cargó el pasaporte. Revisa tu conexión y vuelve a abrirlo.'), true);
    if ((e as Error).message === 'no_existe') show('new');
  }
}

/** Mientras la tarjeta está a la vista, revisa si ya le pusieron un sello (unos 5 minutos). */
function watch(my: number, code: string, left: number) {
  clearTimeout(poll);
  if (!left) return;
  poll = window.setTimeout(async () => {
    if (document.hidden) { watch(my, code, left); return; }
    const before = pase, got = await rpc<Pase>('ver_pasaporte', { p_codigo: code }).catch(() => null);
    if (my !== ticket) return;
    // Si mientras tanto se selló desde aquí, esta respuesta puede ser vieja
    if (got && pase === before && !admin && JSON.stringify(got.sellos) !== JSON.stringify(pase!.sellos)) {
      const fresh = Object.keys(got.sellos).find((r) => !pase!.sellos[r]) ?? '';
      pase = got;
      paint(fresh);
      if (fresh) say(`¡Ya tienes el sello de ${mes(fresh)}!`);
    }
    watch(my, code, left - 1);
  }, 5000);
}

async function stamp() {
  if (!pase) return;
  const my = ticket, reto = pick, quitar = !!pase.sellos[reto], b = $<HTMLButtonElement>('#p-stamp');
  if (quitar && !sure) { sure = true; paintAdmin(); return; }
  sure = false;
  b.disabled = true;
  try {
    const got = await rpc<Pase>('sellar', { p_clave: clave.get(), p_codigo: pase.codigo, p_reto: reto, p_quitar: quitar });
    if (my !== ticket) return;
    pase = got;
    paint(quitar ? '' : reto);
    say(quitar ? `Quité el sello de ${mes(reto)}.` : `Listo, sello de ${mes(reto)} puesto.`);
  } catch (e) {
    if (my !== ticket) return;
    paintAdmin();
    say(errText(e, 'No se guardó. Revisa tu conexión e intenta otra vez.'), true);
  } finally { b.disabled = false; }
}

async function shareLink() {
  const url = linkOf(pase!.codigo);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'Mi pasaporte de retos', url }); return; }
    catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); say('Enlace copiado. Guárdalo donde lo encuentres.'); }
  catch { window.prompt('Copia tu enlace:', url); }
}

/* ---------- Escanear ---------- */
let cam: MediaStream | null = null;
const video = () => $<HTMLVideoElement>('#x-video');

function stopCam() {
  cam?.getTracks().forEach((t) => t.stop());
  cam = null;
  video().srcObject = null;
  $('#x-view').hidden = true;
  $('#x-start').hidden = false;
}

async function startCam() {
  const my = ticket, btn = $<HTMLButtonElement>('#x-start');
  btn.disabled = true;
  sayScan('');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('sin_camara');
    const [{ default: jsQR }, stream] = await Promise.all([import('jsqr'), navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 } } })]);
    if (my !== ticket) { stream.getTracks().forEach((t) => t.stop()); return; }
    cam = stream;
    const v = video();
    v.srcObject = stream;
    $('#x-view').hidden = false;
    btn.hidden = true;
    await v.play();
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!;
    const look = () => {
      if (cam !== stream) return;
      if (v.videoWidth) {
        const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
        c.width = v.videoWidth * k; c.height = v.videoHeight * k;
        g.drawImage(v, 0, 0, c.width, c.height);
        const hit = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
        const code = hit ? codeOf(hit.data) : '';
        if (code) { navigator.vibrate?.(60); stopCam(); open('pasaporte', code); return; }
        if (hit) sayScan('Ese QR no es de un pasaporte.', true);
      }
      setTimeout(look, 140);
    };
    look();
  } catch (e) {
    if (my !== ticket) return;
    stopCam();
    sayScan((e as Error).name === 'NotAllowedError' ? 'No hay permiso para usar la cámara. Actívalo en los ajustes del navegador, o escanea con la cámara normal de tu teléfono.' : 'No se pudo abrir la cámara. Escanea con la cámara normal de tu teléfono o escribe el código.', true);
  } finally { btn.disabled = false; }
}

export async function openSellar(key: string) {
  const my = ++ticket;
  clearTimeout(poll);
  pase = null;
  $('#x-ok').hidden = true;
  const k = key || clave.get();
  if (!k) { sayScan('Esta página es solo para quien pone los sellos.'); return; }
  sayScan('Revisando tu permiso…');
  try {
    const ok = await rpc<boolean>('es_organizador', { p_clave: k });
    if (my !== ticket) return;
    if (!ok) { sayScan('Este enlace ya no sirve para sellar.', true); return; }
    clave.set(k); // la cámara normal del teléfono abre la tarjeta en este navegador, ya con permiso
    sayScan('');
    $('#x-ok').hidden = false;
  } catch { if (my === ticket) sayScan('No pude revisar tu permiso. Revisa tu conexión y vuelve a abrir el enlace.', true); }
}

export function closePasaporte() {
  ticket++;
  clearTimeout(poll);
  stopCam();
}

export function initPasaporte(go: typeof open) {
  open = go;
  const save = $<HTMLButtonElement>('#p-create');
  $('#p-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const correo = $<HTMLInputElement>('#p-mail').value.trim();
    if (!MAIL.test(correo)) { say(ERR.correo_invalido, true); $('#p-mail').focus(); return; }
    const my = ticket, apodo = $<HTMLInputElement>('#p-nick').value.trim().replace(/’/g, "'");
    save.disabled = true;
    say('Creando…');
    try {
      const code = await rpc<string | null>('crear_pasaporte', { p_correo: correo, p_apodo: apodo || null });
      if (!code) { if (my === ticket) say('Ese correo ya tiene un pasaporte. Ábrelo con el enlace que guardaste, o búscame para encontrarlo.', true); return; }
      mio.set(code); // aunque ya se haya cerrado la hoja, para no perderlo
      if (my === ticket) open('pasaporte', code, true);
    } catch (e) { if (my === ticket) say(errText(e, 'No se pudo crear. Intenta otra vez.'), true); } finally { save.disabled = false; }
  });
  $('#p-stamps').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-reto]');
    if (!b) return;
    pick = b.dataset.reto as RouteId;
    sure = false;
    document.querySelectorAll<HTMLElement>('#p-stamps [data-reto]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    paintAdmin();
    say('');
  });
  $('#p-stamp').addEventListener('click', stamp);
  $('#p-next').addEventListener('click', () => open('sellar', clave.get()));
  $('#p-link').addEventListener('click', shareLink);
  $('#p-keep').addEventListener('click', () => { mio.set(pase!.codigo); mine(); say('Listo, este teléfono ya lo recuerda.'); });
  $('#x-start').addEventListener('click', startCam);
  $('#x-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const my = ticket, text = $<HTMLInputElement>('#x-code').value.trim();
    let code: string | null = codeOf(text);
    if (MAIL.test(text)) {
      sayScan('Buscando…');
      try { code = await rpc<string | null>('buscar_pasaporte', { p_clave: clave.get(), p_correo: text }); }
      catch (e) { if (my === ticket) sayScan(errText(e, 'No se pudo buscar. Revisa tu conexión e intenta otra vez.'), true); return; }
      if (my !== ticket) return;
      if (!code) { sayScan('No hay un pasaporte con ese correo.', true); return; }
    }
    if (!code) { sayScan('Escribe el correo completo, o las 16 letras y números del código.', true); return; }
    $<HTMLInputElement>('#x-code').value = '';
    open('pasaporte', code);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && cam) stopCam(); });
}
