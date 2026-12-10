import 'leaflet/dist/leaflet.css';
import './style.css';
import L from 'leaflet';
import { fetchHeightGrid, range, toWorld, type Bounds, type HeightGrid } from './elevation';
import { fetchWaterMask, INLAND_WATER, OCEAN, type WaterData } from './water';
import { buildPrintedPreview } from './preview';
import { blur, buildSolid, shoreTaper, defaultBands, filterSmallWater, hasWater, projectToModel, triangleBands, type Band, type Marker, type ModelOptions, type Solid } from './mesh';
import { build3mf, type ColorMode } from './threemf';
import { Viewer } from './viewer';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

document.querySelector('#app')!.innerHTML = `
  <section id="map-view">
    <div id="map"></div>
    <form id="search" class="bar top">
      <input id="q" type="search" placeholder="Search a place (e.g. Mount Rainier)" autocomplete="off" />
      <button type="submit">Go</button>
    </form>
    <div class="bar bottom">
      <button id="home" type="button">Home pin</button>
      <button id="draw" type="button">Draw area</button>
      <button id="generate" type="button" class="primary" disabled>Generate 3D</button>
    </div>
    <div id="status" class="status" hidden></div>
  </section>
  <section id="model-view" hidden>
    <div id="viewer"></div>
    <aside id="panel">
      <div class="row"><button id="back" type="button">← Map</button></div>
      <h3>Colors by altitude</h3>
      <div id="bands"></div>
      <h3>Model</h3>
      <label>Size (longest side) <span><input id="size" type="number" min="20" max="250" value="120" /> mm</span></label>
      <label>Base <span><input id="base" type="number" min="0.6" max="20" step="0.2" value="1.5" /> mm</span></label>
      <label>Vertical exaggeration <span><input id="exag" type="range" min="1" max="6" step="0.25" value="2" /> <output id="exag-out">2×</output></span></label>
      <label>View <span><select id="view"><option value="printed" selected>As printed</option><option value="smooth">Smooth</option></select></span></label>
      <label>Layer height <span><select id="layer"><option value="0.12">0.12</option><option value="0.16">0.16</option><option value="0.2" selected>0.2</option><option value="0.24">0.24</option><option value="0.28">0.28</option></select> mm</span></label>
      <label>Smoothing <span><input id="smooth" type="range" min="0" max="10" step="1" value="2" /> <output id="smooth-out">2</output></span></label>
      <label>Smallest lake <span><input id="lake" type="range" min="0" max="20" step="1" value="4" /> <output id="lake-out">4 mm</output></span></label>
      <label>Detail <span><select id="res"><option value="120">Low</option><option value="200">Medium</option><option value="320" selected>High</option></select></span></label>
      <p id="zinfo" class="hint"></p>
      <h3>Export for Bambu Studio</h3>
      <div class="row wrap">
        <button id="export-painted" type="button" class="primary">3MF (painted)</button>
        <button id="export-materials" type="button">3MF (standard colors)</button>
      </div>
      <p class="hint">Load 4 filaments in Bambu Studio in band order (1 = lowest). Sides and bottom print in filament 1. The home pin, if set, is filament 5 (red).</p>
      <p class="hint">Elevation: <a href="https://registry.opendata.aws/terrain-tiles" target="_blank">AWS Terrain Tiles</a>. Water: © <a href="https://openmaptiles.org" target="_blank">OpenMapTiles</a> via <a href="https://openfreemap.org" target="_blank">OpenFreeMap</a>, data © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>. Search: <a href="https://nominatim.openstreetmap.org" target="_blank">Nominatim</a>.</p>
    </aside>
  </section>
`;

// ---------- Map ----------
// Reopen the map where it was last left (saved on every pan/zoom).
const VIEW_KEY = 'terrain:view';
const saved = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null') as { lat: number; lng: number; zoom: number } | null;
    return v && Number.isFinite(v.lat) && Number.isFinite(v.lng) && Number.isFinite(v.zoom) ? v : null;
  } catch {
    return null;
  }
})();
const map = L.map('map', { zoomControl: false }).setView(saved ? [saved.lat, saved.lng] : [46.85, -121.76], saved?.zoom ?? 11);
map.on('moveend', () => {
  const c = map.getCenter();
  localStorage.setItem(VIEW_KEY, JSON.stringify({ lat: c.lat, lng: c.lng, zoom: map.getZoom() }));
});
L.control.zoom({ position: 'topright' }).addTo(map);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 18,
  attribution: '&copy; OpenStreetMap contributors',
}).addTo(map);

let rect: L.Rectangle | undefined;
let drawing = false;
let start: L.LatLng | undefined;
const drawBtn = $<HTMLButtonElement>('#draw');
const genBtn = $<HTMLButtonElement>('#generate');
const mapEl = $('#map');

function setDrawing(on: boolean) {
  drawing = on;
  drawBtn.classList.toggle('active', on);
  drawBtn.textContent = on ? 'Drag on the map…' : 'Draw area';
  if (on) placingHome = false;
  if (on) map.dragging.disable();
  else map.dragging.enable();
  updateHome();
}
drawBtn.addEventListener('click', () => setDrawing(!drawing));

// iOS Safari: block page pinch-zoom, and stop touch drags from scrolling or pull-to-refresh while drawing.
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault());
for (const ev of ['touchstart', 'touchmove'] as const) {
  mapEl.addEventListener(ev, (e) => drawing && e.preventDefault(), { passive: false });
}

// ---------- Home pin ----------
const HOME_KEY = 'terrain:home';
const HOME_COLOR = '#e01b24';
const homeBtn = $<HTMLButtonElement>('#home');
let placingHome = false;
let home: L.LatLng | null = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(HOME_KEY) ?? 'null') as { lat: number; lng: number } | null;
    return v && Number.isFinite(v.lat) && Number.isFinite(v.lng) ? L.latLng(v.lat, v.lng) : null;
  } catch {
    return null;
  }
})();
const homeMarker = L.circleMarker([0, 0], { radius: 9, color: '#fff', weight: 2, fillColor: HOME_COLOR, fillOpacity: 1 });
homeMarker.bindTooltip('Home');
function updateHome() {
  if (home) homeMarker.setLatLng(home).addTo(map);
  else homeMarker.remove();
  homeBtn.classList.toggle('active', placingHome);
  homeBtn.textContent = placingHome ? 'Tap the map…' : home ? 'Move home' : 'Home pin';
  mapEl.style.cursor = placingHome || drawing ? 'crosshair' : '';
}
homeBtn.addEventListener('click', () => {
  placingHome = !placingHome;
  if (placingHome) setDrawing(false);
  updateHome();
});
map.on('click', (e) => {
  if (!placingHome) return;
  home = e.latlng;
  placingHome = false;
  localStorage.setItem(HOME_KEY, JSON.stringify({ lat: home.lat, lng: home.lng }));
  updateHome();
});
homeMarker.on('click', (e) => {
  L.DomEvent.stopPropagation(e);
  if (placingHome) return;
  if (!confirmRemove()) return;
  home = null;
  localStorage.removeItem(HOME_KEY);
  updateHome();
});
// Tapping the pin twice within 3 s removes it (no browser dialogs).
let removeArmed = 0;
function confirmRemove(): boolean {
  if (Date.now() - removeArmed < 3000) return true;
  removeArmed = Date.now();
  status('Tap the pin again to remove it', 3000);
  return false;
}
updateHome();

const latLngOf = (e: PointerEvent) => {
  const r = mapEl.getBoundingClientRect();
  return map.containerPointToLatLng(L.point(e.clientX - r.left, e.clientY - r.top));
};
mapEl.addEventListener('pointerdown', (e) => {
  if (!drawing) return;
  e.preventDefault();
  mapEl.setPointerCapture(e.pointerId);
  start = latLngOf(e);
  rect?.remove();
  rect = L.rectangle(L.latLngBounds(start, start), { color: '#ff5a1f', weight: 2 }).addTo(map);
});
mapEl.addEventListener('pointermove', (e) => {
  if (!drawing || !start || !rect) return;
  rect.setBounds(L.latLngBounds(start, latLngOf(e)));
});
mapEl.addEventListener('pointerup', () => {
  if (!drawing || !start) return;
  start = undefined;
  setDrawing(false);
  const b = rect?.getBounds();
  genBtn.disabled = !b || b.getNorth() === b.getSouth() || b.getEast() === b.getWest();
});

$<HTMLFormElement>('#search').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $<HTMLInputElement>('#q').value.trim();
  if (!q) return;
  status('Searching…');
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
    const [hit] = (await res.json()) as { boundingbox: [string, string, string, string]; lat: string; lon: string }[];
    if (!hit) return status('No match', 2000);
    const [s, n, w, ea] = hit.boundingbox.map(Number);
    map.fitBounds([
      [s, w],
      [n, ea],
    ]);
    status();
  } catch (err) {
    status(`Search failed: ${(err as Error).message}`, 4000);
  }
});

let statusTimer = 0;
function status(text?: string, ms = 0) {
  const el = $('#status');
  clearTimeout(statusTimer);
  el.hidden = !text;
  el.textContent = text ?? '';
  if (text && ms) statusTimer = window.setTimeout(() => (el.hidden = true), ms);
}

// ---------- Model ----------
let viewer: Viewer | undefined;
let bounds: Bounds | undefined;
/** Elevation as fetched, and the smoothed copy the model is built from. */
let rawGrid: HeightGrid | undefined;
let grid: HeightGrid | undefined;
let gridRes = 0;
let solid: Solid | undefined;
let water: WaterData | undefined;
/** The water mask after dropping lakes below the size slider. */
let waterUsed: Uint8Array | undefined;
let oceanCover: Float32Array | undefined;
/** Per vertex 0 (sea) to 1 (land), smoothed; the preview draws the shoreline where it crosses 0.5. */
let landness: Float32Array | undefined;
/** Set once the user changes a band's altitude; until then defaults follow the model settings. */
let bandsEdited = false;
let bands: Band[] = [];
let faceBands: Int8Array = new Int8Array();

const opts = (): ModelOptions => ({
  sizeMm: Number($<HTMLInputElement>('#size').value) || 120,
  baseMm: Number($<HTMLInputElement>('#base').value) || 1.5,
  exaggeration: Number($<HTMLInputElement>('#exag').value) || 1,
  layerMm: Number($<HTMLSelectElement>('#layer').value) || 0.2,
});

genBtn.addEventListener('click', async () => {
  const b = rect!.getBounds();
  bounds = { west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() };
  rawGrid = undefined;
  await generate(true);
});

async function generate(newArea: boolean) {
  const res = Number($<HTMLSelectElement>('#res').value);
  try {
    if (!rawGrid || gridRes !== res) {
      status('Fetching elevation…');
      rawGrid = await fetchHeightGrid(bounds!, res);
      gridRes = res;
      status('Fetching coastlines…');
      water = await fetchWaterMask(rawGrid).catch((err: Error) => {
        console.warn('water mask failed', err);
        status('Coastline data unavailable; using elevation only', 4000);
        return undefined;
      });
      if (newArea) bandsEdited = false;
    }
    $('#map-view').hidden = true;
    $('#model-view').hidden = false;
    if ($('#status').textContent?.startsWith('Fetching')) status();
    viewer ??= new Viewer($('#viewer'));
    const o = opts();
    // Smoothing: blur the elevation (and below, the shoreline) to take the pixel noise out of the outlines.
    const sigma = Number($<HTMLInputElement>('#smooth').value) * 0.5;
    const heights = blur(rawGrid.heights, rawGrid.cols, rawGrid.rows, sigma);
    grid = { ...rawGrid, heights, ...range(heights) };
    const cellMm = o.sizeMm / (Math.max(grid.cols, grid.rows) - 1);
    const lakeMm = Number($<HTMLInputElement>('#lake').value);
    waterUsed = water && filterSmallWater(water.mask, grid.cols, grid.rows, Math.round((Math.PI * (lakeMm / 2) ** 2) / (cellMm * cellMm)));
    oceanCover = water?.oceanCover.slice();
    // Dropped water areas become land everywhere, including their share of the coast.
    if (water && waterUsed && oceanCover) for (let v = 0; v < oceanCover.length; v++) if (waterUsed[v] !== water.mask[v]) oceanCover[v] = 0;
    landness = undefined;
    let taper: Float32Array | undefined;
    if (oceanCover && waterUsed?.includes(OCEAN)) {
      const land = new Float32Array(oceanCover.length);
      for (let v = 0; v < land.length; v++) land[v] = 1 - oceanCover[v];
      landness = blur(land, grid.cols, grid.rows, Math.max(0.6, sigma));
      // Land slopes from sea level at the shoreline up to full height a few cells inland, as beach.
      const shore = landness;
      taper = shoreTaper((v) => shore[v] < 0.5, grid.cols, grid.rows, Math.max(4, 3 + 2 * sigma));
    }
    solid = buildSolid(grid, o, waterUsed, taper);
    if (!bandsEdited) {
      // Beach: land that prints in the first layer above the coast step.
      const layerMm = Number($<HTMLSelectElement>('#layer').value) || 0.2;
      const beachTopMm = (Math.max(1, Math.round(solid.landFloorMm / layerMm)) + 0.5) * layerMm;
      const next = defaultBands(grid, waterUsed, solid.mOf(beachTopMm));
      // Keep colors the user picked if the band layout didn't change.
      if (!newArea && next.length === bands.length) next.forEach((b, i) => (b.color = bands[i].color));
      bands = next;
    }
    renderBands();
    recolor(newArea);
  } catch (err) {
    status(`Failed: ${(err as Error).message}`, 5000);
  }
}

function recolor(refit = false) {
  if (!solid || !grid) return;
  faceBands = triangleBands(solid, grid, bands, waterUsed, homeMarker3d());
  if ($<HTMLSelectElement>('#view').value === 'printed') {
    const layerMm = Number($<HTMLSelectElement>('#layer').value) || 0.2;
    const preview = buildPrintedPreview(solid, grid.cols, grid.rows, layerColor(solid, grid), layerMm, landness && { land: landness });
    viewer!.showPrinted(preview, colors(), layerMm, refit);
  } else {
    viewer!.show(solid, faceBands, colors(), refit);
  }
  const z = bands.slice(hasWater(waterUsed) ? 1 : 0, -1).map((b) => `${Math.max(0, solid!.zOf(b.upTo)).toFixed(1)}`);
  $('#zinfo').textContent = `Range ${Math.round(grid.min)}–${Math.round(grid.max)} m. Area ${(grid.widthM / 1000).toFixed(1)} × ${(grid.heightM / 1000).toFixed(1)} km. Band changes at Z = ${z.join(', ')} mm (for layer color changes).`;
}

/** The home pin as a red disc on the model, if it lies inside the area. */
function homeMarker3d(): Marker | undefined {
  if (!home || !grid || !solid) return undefined;
  const at = projectToModel(grid, solid, toWorld(home.lat, home.lng));
  return at ? { x: at[0], y: at[1], radius: Math.max(1.5, Math.max(solid.widthMm, solid.heightMm) * 0.015) } : undefined;
}

/**
 * Color of a printed layer piece: home pin, then lakes (from the map), then ocean (below the land floor),
 * then the altitude band of the layer, so color edges follow the smooth layer outlines.
 */
function layerColor(s: Solid, g: HeightGrid) {
  const marker = homeMarker3d();
  const waterMode = hasWater(waterUsed);
  const t = s.triangles;
  return (f: number, x: number, y: number, z: number, sea: boolean) => {
    if (sea) return 0;
    if (marker && (x - marker.x) ** 2 + (y - marker.y) ** 2 <= marker.radius ** 2) return bands.length;
    if (waterMode) {
      let lake = 0;
      for (let k = 0; k < 3; k++) if (waterUsed![t[f * 3 + k]] === INLAND_WATER) lake++;
      if (lake >= 2) return 0;
      if (z < s.landFloorMm - 0.01) return 1; // tapered shore below the land floor is beach
    }
    const m = s.mOf(z);
    for (let k = waterMode ? 1 : 0; k < bands.length - 1; k++) if (m <= bands[k].upTo) return k;
    return bands.length - 1;
  };
}

/** Band colors, plus red for the home pin. */
const colors = () => [...bands.map((b) => b.color), HOME_COLOR];

function renderBands() {
  const host = $('#bands');
  host.innerHTML = '';
  bands.forEach((band, i) => {
    const row = document.createElement('div');
    row.className = 'band';
    const last = i === bands.length - 1;
    const isWater = i === 0 && hasWater(waterUsed);
    row.innerHTML = `<span class="idx">${i + 1}</span><input type="color" value="${band.color}" />${
      isWater
        ? `<span class="hint">water (from map data)</span>`
        : last
          ? `<span class="hint">above</span>`
          : `<span>up to <input type="number" step="10" value="${band.upTo}" /> m</span>`
    }`;
    row.querySelector<HTMLInputElement>('input[type=color]')!.addEventListener('input', (e) => {
      band.color = (e.target as HTMLInputElement).value;
      viewer?.updateColors(colors());
    });
    row.querySelector<HTMLInputElement>('input[type=number]')?.addEventListener('change', (e) => {
      band.upTo = Number((e.target as HTMLInputElement).value);
      bandsEdited = true;
      recolor();
    });
    host.appendChild(row);
  });
}

$('#back').addEventListener('click', () => {
  $('#model-view').hidden = true;
  $('#map-view').hidden = false;
  map.invalidateSize();
});
$<HTMLInputElement>('#exag').addEventListener('input', (e) => {
  $('#exag-out').textContent = `${(e.target as HTMLInputElement).value}×`;
  void generate(false);
});
$('#view').addEventListener('change', () => recolor());
$<HTMLInputElement>('#lake').addEventListener('input', (e) => {
  $('#lake-out').textContent = `${(e.target as HTMLInputElement).value} mm`;
});
$<HTMLInputElement>('#smooth').addEventListener('input', (e) => {
  $('#smooth-out').textContent = (e.target as HTMLInputElement).value;
});
for (const id of ['#layer', '#lake', '#smooth']) $(id).addEventListener('change', () => void generate(false));
for (const id of ['#size', '#base', '#res']) $(id).addEventListener('change', () => void generate(false));

function download(mode: ColorMode) {
  if (!solid) return;
  const used = faceBands.includes(bands.length) ? colors() : colors().slice(0, -1);
  const data = build3mf(solid, faceBands, used, mode);
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: 'model/3mf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `terrain-${mode}.3mf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
$('#export-painted').addEventListener('click', () => download('painted'));
$('#export-materials').addEventListener('click', () => download('materials'));
