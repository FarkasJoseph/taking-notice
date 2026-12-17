// How it's made: fills every figure from data/launches.json, then draws the example notice, the test squares and the hour bars.
import {SITE} from './common.js';
const EXAMPLE = '2025-11-09-starlink-group-10-51';  // the launch whose notice walks through the steps

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const $ = s => document.querySelector(s);
const num = n => Math.round(n).toLocaleString('en-US');
const date = s => { const d = new Date(s); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const hhmm = s => s.slice(11, 16);
const hm = h => `${Math.floor(h)} h ${Math.round(h % 1 * 60)} min`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const fill = (k, v) => document.querySelectorAll(`[data-f="${k}"]`).forEach(el => { el.textContent = v; });
async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.json();
}

const meta = await getJSON('data/launches.json');
// The figures here are for US launches and FAA hours; launches from other countries are counted apart on the map
const L = meta.launches.filter(l => (l.country || 'United States') === 'United States').sort((a, b) => a.time.localeCompare(b.time));
const sum = k => L.reduce((a, l) => a + (l[k] || 0), 0);
const hours = {tfr: sum('hours_tfr'), faa: sum('hours_faa'), all: sum('hours_in_force')};

fill('span', `${date(L[0].time)} to ${date(L.at(-1).time)}`);
fill('launches', num(L.length));
fill('hours', num(hours.faa));
fill('notices', num(meta.totals.us_notams ?? meta.totals.notams));
fill('archived', num(Object.values(meta.archive.notices_by_date).reduce((a, b) => a + b, 0)));
fill('counted', num(sum('hazard_notams')));
fill('areas', num(sum('distinct_areas')));
fill('unlinked', num(meta.downloads.find(d => d.file === 'notams.csv').rows - meta.totals.notams));
fill('coverage', Object.entries(meta.meta.covered_through).filter(([s]) => (meta.site_country?.[s] || 'United States') === 'United States').sort((a, b) => b[1].localeCompare(a[1])).map(([s, d]) => `${SITE[s] || s} ${date(d)}`).join(', '));
fill('files', num(meta.archive.files));
fill('downloaded', `between ${date(meta.archive.downloaded_first)} and ${date(meta.archive.downloaded_last)}`);
fill('built', date(meta.built));
fill('th-near', num(meta.thresholds.LAUNCH_AREA_KM));
fill('th-far', num(meta.thresholds.BOOSTER_MAX_KM));
fill('th-delay', meta.thresholds.DISPOSAL_DELAY_MIN);
fill('th-floor', num(meta.thresholds.SUPPORT_MIN_FLOOR_FT));

// Hour bars: each row adds a segment, all on the scale of the largest figure
fill('h-tfr', `${num(hours.tfr)} h`);
fill('h-faa', `${num(hours.faa)} h`);
fill('h-all', `${num(hours.all)} h`);
const seg = {tfr: hours.tfr, alt: hours.faa - hours.tfr, for: hours.all - hours.faa};
document.querySelectorAll('[data-w]').forEach(el => { el.style.width = `${seg[el.dataset.w] / hours.all * 100}%`; });

const size = b => b < 1e6 ? `${Math.round(b / 1e3)} KB` : `${(b / 1e6).toFixed(1)} MB`;
for (const card of document.querySelectorAll('.dl')) {
  const d = meta.downloads.find(x => x.file === card.dataset.file);
  if (!d) continue;
  card.querySelector('.rows').textContent = num(d.rows);
  card.querySelector('.size').textContent = size(d.bytes);
}

// Test results: one square per labelled hazard area (found, then missed), and the wrong keeps in a block below
const COLS = 30, CELL = 12;
const waffles = [...document.querySelectorAll('.waffle')];
const rowsOf = n => Math.ceil(n / COLS);
const height = Math.max(...waffles.map(w => rowsOf(+w.dataset.found + +w.dataset.missed) + 1 + rowsOf(+w.dataset.wrong))) * CELL;
for (const svg of waffles) {
  const found = +svg.dataset.found, labelled = found + +svg.dataset.missed;
  const square = (i, row0, cls) => `<rect class="${cls}" x="${i % COLS * CELL + 1}" y="${(row0 + Math.floor(i / COLS)) * CELL + 1}" width="${CELL - 3}" height="${CELL - 3}" rx="2"/>`;
  svg.setAttribute('viewBox', `0 0 ${COLS * CELL} ${height}`);
  svg.innerHTML = Array.from({length: labelled}, (_, i) => square(i, 0, i < found ? 'w-f' : 'w-m')).join('') +
    Array.from({length: +svg.dataset.wrong}, (_, i) => square(i, rowsOf(labelled) + 1, 'w-w')).join('');
}

showExample().catch(e => console.warn('Example notice not shown:', e));

// One real notice, with the parts each step reads marked in the step's colour
async function showExample() {
  const l = L.find(x => x.id === EXAMPLE);
  if (!l) return;
  const [D, world] = await Promise.all([getJSON(`data/launch/${EXAMPLE}.json`), getJSON('assets/world.json')]);
  const flew = n => n.slots.find(s => s.day === 0 && s.in_force);
  const n = D.notams.find(n => n.counts_as_hazard && n.identified_by === 'anchored at pad' && flew(n));
  if (!n) return;
  const slot = flew(n), area = D.areas.find(a => a.id === n.areas[0]);

  const KEYS = [['poly', /\d{4,6}[NS]\d{5,7}[EW]/], ['shape', /\b(?:SFC|\d{3})-UNL\b/], ['link', /\bEROP [A-Z]\d+\b/], ['time', /\b\d{10}-\d{10}\b/]];
  const re = new RegExp(KEYS.map(([, r]) => `(${r.source})`).join('|'), 'g');
  $('#exText').innerHTML = esc(n.text).replace(re, (m, ...g) => `<mark class="k-${KEYS[g.findIndex(x => x !== undefined)][0]}">${m}</mark>`);
  const found = k => n.text.match(KEYS.find(x => x[0] === k)[1])?.[0];
  const link = found('link'), linked = D.notams.filter(x => x.text.includes(link));
  if (!link) return;

  $('#exTitle').textContent = n.id;
  $('#exSub').textContent = `${l.mission} · ${l.vehicle} · ${date(l.time)}`;
  const keys = [
    ['poly', 3, `${area.coords.length} corners make a ${num(area.area_km2)} km² box off the coast.`],
    ['shape', 4, `${found('shape')}: from the surface with no ceiling, one end at the pad.`],
    ['link', 5, `Liftoff at ${hhmm(l.time)} UTC falls in its window, and ${link} ties ${linked.length} notices over ${new Set(linked.map(x => x.slots[0].day)).size} days to this launch.`],
    ['time', 6, `In force ${hhmm(slot.in_force[0])} to ${hhmm(slot.in_force[1])} UTC${n.ended_by === 'cancelled while in force' ? ', then cancelled' : ''}: ${hm(n.in_force_hours)}.`],
  ];
  $('#exKeys').innerHTML = keys.map(([k, i, s]) => `<li class="k-${k}"><i>${i}</i>${esc(s)}</li>`).join('');
  drawMap($('#exMap'), area.coords, l.pad_ll, l.pad, world);
  $('#example').hidden = false;
}

// A flat map around one polygon and its pad, with the coastline for orientation
function drawMap(svg, ring, pad, padName, world) {
  const W = 400, H = 300, pts = [...ring, pad];
  const lons = pts.map(p => p[0]), lats = pts.map(p => p[1]);
  const lon0 = (Math.min(...lons) + Math.max(...lons)) / 2, lat0 = (Math.min(...lats) + Math.max(...lats)) / 2;
  const kx = Math.cos(lat0 * Math.PI / 180);
  const k = Math.min(W / ((Math.max(...lons) - Math.min(...lons)) * kx), H / (Math.max(...lats) - Math.min(...lats))) / 4;  // zoomed out enough to show the coast
  const xy = ([lon, lat]) => [(lon - lon0) * kx * k + W / 2, (lat0 - lat) * k + H / 2];
  const path = r => 'M' + r.map(p => xy(p).map(v => v.toFixed(1)).join(',')).join('L') + 'Z';
  const inView = r => r.some(p => { const [x, y] = xy(p); return x > -W && x < 2 * W && y > -H && y < 2 * H; });
  const land = world.features.flatMap(f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flat().filter(inView);
  const [px, py] = xy(pad);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<rect class="m-sea" width="${W}" height="${H}"/><path class="m-land" d="${land.map(path).join('')}"/><path class="m-area" d="${path(ring)}"/>` +
    ring.map(p => `<circle class="m-pt" cx="${xy(p)[0]}" cy="${xy(p)[1]}" r="4"/>`).join('') +
    `<circle class="m-pad" cx="${px}" cy="${py}" r="6"/><text class="m-lab" x="${px - 12}" y="${py + 5}" text-anchor="end">${esc(padName)}</text>`;
}
