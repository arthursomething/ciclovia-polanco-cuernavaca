// Descarga las carpetas FGJ de un año en streaming y guarda sólo los delitos relevantes para ciclistas.
// uso: node crime-fetch.mjs 2023
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { writeFileSync } from 'node:fs';
const year = process.argv[2];
const res = await fetch(`https://archivo.datos.cdmx.gob.mx/FGJ/carpetas/carpetasFGJ_${year}.csv`);
if (!res.ok) throw new Error('HTTP ' + res.status);
const parse = (l) => { const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { o.push(c); c = ''; } else c += ch; } o.push(c); return o; };
let head, n = 0; const all = {}, out = [];
for await (const line of createInterface({ input: Readable.fromWeb(res.body), crlfDelay: Infinity })) {
  const f = parse(line);
  if (!head) { head = Object.fromEntries(f.map((k, i) => [k.replace(/^\uFEFF/, ''), i])); continue; }
  n++;
  const d = f[head.delito] || '', lat = +f[head.latitud], lon = +f[head.longitud];
  if (!lat || !lon) continue;
  if (!/TRANSE|ROBO DE OBJETOS|BICICLETA|PEDAL|LESIONES INTENCIONALES|ABUSO SEXUAL|HOMICIDIO/.test(d)) continue;
  all[d] = (all[d] || 0) + 1;
  out.push([+lat.toFixed(6), +lon.toFixed(6), d, +(f[head.hora_hecho] || '12').slice(0, 2)]);
}
writeFileSync(`cache/crime-${year}.json`, JSON.stringify(out));
console.log(year, 'filas', n, 'guardadas', out.length); console.log(Object.entries(all).sort((a, b) => b[1] - a[1]).map(([k, v]) => v + ' ' + k).join('\n'));
