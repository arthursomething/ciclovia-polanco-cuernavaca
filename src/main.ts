import './styles.css';
import { D } from './data';
import { crimeL, entryL, map } from './map';
import { $, fmt } from './ui';
import { renderTramos } from './tabs/tramos';
import { initEntrar } from './tabs/entrar';
import { drawCharts, initPerfil } from './tabs/perfil';
import { loadWeather } from './tabs/clima';

$('#s-km').textContent = D.total_km.toFixed(1);
$('#s-up').textContent = fmt(D.gain_smooth);
$('#s-top').textContent = fmt(D.ele1);
$('#s-unc').textContent = String(D.unclear.length);

renderTramos();
initEntrar();
initPerfil();
loadWeather();

// Pestañas
const tabs = document.querySelectorAll<HTMLButtonElement>('nav button');
function openTab(name: string) {
  tabs.forEach((x) => x.setAttribute('aria-selected', String(x.dataset.tab === name)));
  document.querySelectorAll<HTMLElement>('.tab').forEach((t) => { t.hidden = t.id !== 'tab-' + name; });
  if (name === 'entrar') entryL.addTo(map);
  if (name === 'perfil') { crimeL.addTo(map); drawCharts(); }
}
tabs.forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab!)));
$('#wx-today').addEventListener('click', () => openTab('clima'));
