// Talleres de bici de toda la ciudad -> src/data/talleres.json
//   node talleres.mjs <denue_inegi_09_.csv>      (OpenStreetMap va en cache/talleres.json, de talleres.overpassql)
// DENUE (INEGI): actividad 811493, reparación y mantenimiento de bicicletas.
// OpenStreetMap: estaciones de reparación y tiendas que dicen que reparan, en la etiqueta o en el nombre.
import { createReadStream, readFileSync, writeFileSync } from 'node:fs'; import { createInterface } from 'node:readline';
const ACT = '811493', NO = /LLANTAS|SCOOTER|RETACERIA/, SAME = 60; // metros: a menos de esto, mismo taller en las dos fuentes
const r = (v) => +(+v).toFixed(5), dist = (a, b) => Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 104990);

const split = (l) => { const o = []; let c = '', q = false; for (let i = 0; i < l.length; i++) { const x = l[i]; if (x === '"') { if (q && l[i + 1] === '"') { c += x; i++; } else q = !q; } else if (x === ',' && !q) { o.push(c.trim()); c = ''; } else c += x; } o.push(c.trim()); return o; };
// El DENUE viene en mayúsculas y casi sin acentos
const LOW = new Set('de del la las el los y e en para a al'.split(' '));
const ACC = { reparacion: 'reparación', reparaciones: 'reparaciones', reparcion: 'reparación', reparciones: 'reparaciones', repradora: 'reparadora', talleer: 'taller', bicibletas: 'bicicletas', bisicletas: 'bicicletas', biciletas: 'bicicletas', bicicleteria: 'bicicletería', olimpica: 'olímpica', rapido: 'rápido', rapidas: 'rápidas', garcia: 'García', martinez: 'Martínez', hernandez: 'Hernández', lopez: 'López', gonzalez: 'González', rodriguez: 'Rodríguez', ramirez: 'Ramírez', jimenez: 'Jiménez', sanchez: 'Sánchez', vazquez: 'Vázquez', diaz: 'Díaz', mexico: 'México', herreria: 'herrería', plomeria: 'plomería', articulos: 'artículos', campeon: 'campeón', fenix: 'fénix', san: 'San', benito: 'Benito', juarez: 'Juárez', cuauhtemoc: 'Cuauhtémoc', lazaro: 'Lázaro', cardenas: 'Cárdenas', tlahuac: 'Tláhuac', andres: 'Andrés', jose: 'José', maria: 'María', martin: 'Martín', simon: 'Simón', angel: 'Ángel', catolica: 'Católica', revolucion: 'Revolución', constitucion: 'Constitución', division: 'División', colon: 'Colón', garibaldi: 'Garibaldi', alvaro: 'Álvaro', obregon: 'Obregón', heroes: 'Héroes', ninos: 'Niños' };
const cap = (w) => /^(ii|iii|iv|vi|vii|viii|ix|xi|xii|xiii)$/i.test(w) ? w.toUpperCase() : w.replace(/^[^a-záéíóúñü0-9]*[a-záéíóúñü]/i, (s) => s.toUpperCase());
const title = (s) => s.toLowerCase().split(/\s+/).map((w, i) => { const a = ACC[w] ?? w; return i && LOW.has(w) ? w : cap(a); }).join(' ');
const shopName = (s) => title(s.replace(/\s*SIN NOMBRE\s*/, '').replace(/SAMANTA-/, 'SAMANTA')).replace(/^(Taller|Reparación|Servicio|Reparadora|Agencia)( y Mantenimiento)?( de)? (Bici\S*)$/, (_, a, b, c, d) => `${a}${b ? ' y mantenimiento' : ''}${c ?? ''} ${d.toLowerCase()}`) || 'Taller de bicicletas';
const ROAD = { AVENIDA: 'Av.', CALLE: '', CALZADA: 'Calz.', BOULEVARD: 'Blvd.', PROLONGACION: 'Prol.', 'EJE VIAL': 'Eje', CALLEJON: 'Cjón.', ANDADOR: 'Andador', CERRADA: 'Cda.', PRIVADA: 'Priv.', CARRETERA: 'Carr.' };
const addr = (x) => { const n = +x.NUMERO_EXT ? ` ${x.NUMERO_EXT}${x.LETRA_EXT && x.LETRA_EXT.length < 3 ? ' ' + x.LETRA_EXT : ''}` : ''; let road = ROAD[x.TIPO_VIAL] ?? title(x.TIPO_VIAL); if (/^\d/.test(x.NOM_VIAL)) road ||= 'Calle'; return [x.NOM_VIAL && !/^(NINGUNO|SIN NOMBRE)$/.test(x.NOM_VIAL) ? `${road} ${title(x.NOM_VIAL)}${n}`.trim() : '', title(x.NOMB_ASENT || '')].filter(Boolean).join(', '); };

/** [lat, lon, nombre, dirección, teléfono] */
const out = []; let H, denue = 0;
for await (const l of createInterface({ input: createReadStream(process.argv[2], 'latin1') })) {
  if (!H) { H = split(l); continue; } if (!l.includes(ACT)) continue;
  const x = Object.fromEntries(split(l).map((v, i) => [H[i], v])); if (x.CODIGO_ACT !== ACT || NO.test(x.NOM_ESTAB)) continue;
  const s = [r(x.LATITUD), r(x.LONGITUD), shopName(x.NOM_ESTAB), addr(x), /^\d{10}$/.test(x.TELEFONO) ? x.TELEFONO : ''];
  if (!s[0] || out.some((o) => o[2] === s[2] && dist(o, s) < 30)) continue; // alta repetida
  out.push(s); denue++;
}
const skip = [], added = [];
for (const e of JSON.parse(readFileSync(new URL('cache/talleres.json', import.meta.url))).elements) {
  const t = e.tags, p = [r(e.lat ?? e.center.lat), r(e.lon ?? e.center.lon)], self = t.amenity === 'bicycle_repair_station';
  const says = self || t['service:bicycle:repair'] === 'yes' || /taller|reparaci|mec[aá]nic/i.test(t.name ?? '') || t.craft === 'mechanic';
  if (!says) { skip.push(t.name ?? '(sin nombre)'); continue; }
  if (out.slice(0, denue).some((o) => dist(o, p) < SAME)) continue;
  const tel = (t.phone ?? t['contact:phone'] ?? '').replace(/\D/g, '').slice(-10);
  out.push([...p, t.name ?? (self ? 'Punto de reparación' : 'Taller de bicicletas'), [[t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '), t['addr:suburb']].filter(Boolean).join(', '), tel.length === 10 ? tel : '']); added.push(out.at(-1)[2]);
}
writeFileSync(new URL('../src/data/talleres.json', import.meta.url), JSON.stringify(out.sort((a, b) => b[0] - a[0])));
console.log('DENUE', denue, '· solo en OSM', added.length, '· total', out.length); console.log('tiendas de OSM que no dicen si reparan (fuera):', skip.length);
