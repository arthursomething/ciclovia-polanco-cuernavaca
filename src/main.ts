import './styles.css';
import type L from 'leaflet';
import { D } from './data';
import { crimeL, entryL, map } from './map';
import { $, fmt } from './ui';
import { renderTramos } from './tabs/tramos';
import { initEntrar, nearL } from './tabs/entrar';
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

// Pestañas. Cada una puede traer capas propias al mapa: aparecen al abrirla y se quitan al salir.
const TAB_LAYERS: Record<string, L.Layer[]> = {
  entrar: [entryL, nearL],
  perfil: [crimeL],
};
const tabs = document.querySelectorAll<HTMLButtonElement>('nav button');
function openTab(name: string) {
  tabs.forEach((x) => x.setAttribute('aria-selected', String(x.dataset.tab === name)));
  document.querySelectorAll<HTMLElement>('.tab').forEach((t) => { t.hidden = t.id !== 'tab-' + name; });
  for (const [tab, layers] of Object.entries(TAB_LAYERS)) {
    layers.forEach((l) => (tab === name ? map.addLayer(l) : map.removeLayer(l)));
  }
  if (name === 'perfil') drawCharts();
}
tabs.forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab!)));
$('#wx-today').addEventListener('click', () => openTab('clima'));
