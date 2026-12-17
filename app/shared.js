// Data, search, glossary tooltips and small SVG maps shared by the landing page (home.js) and the map (map.js).
import {$, esc, getJSON, t, fD, fDay, num, hrs, MONTHS, SITE, state, phase, GROUPS, US, cshort} from '../common.js';

export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const css = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim();

const MAKER = [[/Falcon|Starship/, 'spacex'], [/New Glenn/, 'blue origin'], [/Atlas|Vulcan/, 'ula united launch alliance'], [/Electron/, 'rocket lab'],
  [/Firefly/, 'firefly'], [/SLS/, 'nasa artemis'], [/Minotaur|Pegasus/, 'northrop grumman'], [/Ariane|Vega/, 'arianespace'], [/PSLV|GSLV|LVM/, 'isro'],
  [/Soyuz|Angara/, 'roscosmos'], [/Nuri/, 'kari'], [/KAIROS/, 'space one']];
export const vehicle = v => v.replace(/ Block \d+$/, '').replace(/ VC4S$/, '');
// "Space Launch Complex 40" is SLC-40. Pads named without a number stay whole, and a few long ones get their usual name.
const PAD = {'Rocket Lab Launch Complex 1A': 'LC-1A', 'Rocket Lab Launch Complex 1B': 'LC-1B', 'Satish Dhawan Space Centre Second Launch Pad': 'Second Launch Pad'};
export const abbr = pad => { const m = pad.match(/^([A-Z][a-z]+(?: [A-Z][a-z]+)*) (\w*\d\w*)$/); return PAD[pad] || (m ? m[1].split(' ').map(w => w[0]).join('') + '-' + m[2] : pad); };
export const km2 = k => k >= 1e6 ? (k / 1e6).toFixed(1) + 'M' : k >= 1e4 ? Math.round(k / 1e3) + 'k' : num(k);
const norm = s => s.toLowerCase().replace(/['’]/g, '');

export async function loadData() {
  const [meta, areas, world] = await Promise.all([getJSON('data/launches.json'), getJSON('data/areas.json'), getJSON('assets/world.json')]);
  const cname = c => meta.centres[c]?.name || c;
  const featsOf = new Map();
  for (const f of areas.features) { if (!featsOf.has(f.properties.l)) featsOf.set(f.properties.l, []); featsOf.get(f.properties.l).push(f); }
  const L = meta.launches.slice().sort((a, b) => t(a.time) - t(b.time));
  for (const l of L) {
    const d = l.days;
    l._t = t(l.time);
    l._dates = [[null, l.time.slice(0, 10)], ...l.day_dates];
    l._feats = featsOf.get(l.id) || [];
    l._scrub = d.scrubbed || 0;
    // Notices from a country other than the launching one; for a US launch, the non-FAA ones
    l.country ??= US;
    l._us = l.country === US;
    l._foreign = l.centres.filter(c => meta.centres[c]?.country !== l.country);
    // The launch's headline hours and warning: the FAA's for a US launch, any country's notices for one from elsewhere
    l._h = l._us ? l.hours_faa : l.hours_in_force;
    l._lead = l._us ? l.first_faa_notice_hours_before : l.first_notice_hours_before;
    const tags = [l._scrub && 'scrub scrubbed', d['called off before window'] && 'called off', (d['backup cancelled'] || d['backup left in force']) && 'backup',
      l._foreign.length && 'foreign', l.status !== 'Launch Successful' && 'failure failed'];
    l._hay = norm([l.name, l.pad, abbr(l.pad), l.site, SITE[l.site], state(l.site), l.country, cshort(l.country), MAKER.find(([r]) => r.test(l.vehicle))?.[1], fD(l._t),
      MONTHS[+l.time.slice(5, 7) - 1] + ' ' + l.time.slice(0, 4), ...l._dates.map(x => x[1]), ...l.notams, ...l.centres.map(cname), ...tags].filter(Boolean).join(' '));
  }
  // Terms for the hazard-area groups, with the distances the pipeline used
  for (const g of GROUPS) TERMS['g-' + g.k] = [g.k, g.d(meta.thresholds)];
  // Countries, the US first, then busiest first; the middle of a country's sites, to turn the globe to it
  const countries = [...new Set(L.map(l => l.country))].sort((a, b) => (b === US) - (a === US) || L.filter(l => l.country === b).length - L.filter(l => l.country === a).length);
  const middle = c => { const ps = Object.keys(meta.sites).filter(s => meta.site_country[s] === c).map(s => meta.sites[s]); return [0, 1].map(i => ps.reduce((a, p) => a + p[i], 0) / ps.length); };
  return {meta, areas, world, L, usL: L.filter(l => l._us), countries, middle, byId: new Map(L.map(l => [l.id, l])), cname};
}

// The span the data covers, for headlines: first and last liftoff, and how far each site's archives reach
// ("Vandenberg 7 Jun, Cape Canaveral 4 Jun, … 2026"); a launch after its site's date is not listed yet.
export function span(meta, L) {
  const c = Object.entries(meta.meta?.covered_through || {}).sort((a, b) => b[1].localeCompare(a[1]));
  const years = new Set(c.map(([, d]) => d.slice(0, 4)));
  const through = c.map(([s, d]) => `${SITE[s] || s} ${years.size > 1 ? fD(t(d)) : fDay(t(d))}`).join(', ') + (years.size === 1 ? ' ' + [...years][0] : '');
  return {first: L[0]._t, last: L.at(-1)._t, through: c.length ? through : ''};
}

// Four launches worth opening first: three showcase launches, and a record found in the data.
// n and u make the big number, head is the short label for small cards, what the sentence for big ones; ret draws the return's areas.
export function stories({L, byId}) {
  const big = L.reduce((a, l) => l.sum_distinct_area_km2 > a.sum_distinct_area_km2 ? l : a);
  const s15 = byId.get('2026-10-23-starlink-group-15-15'), s6b = byId.get('2025-11-17-sentinel-6b'), f15 = byId.get('2026-11-13-starlink-group-31-2-starship-flight-15');
  const vs = s6b ? L.filter(x => x.site === s6b.site) : [], vk = vs.filter(x => x.hours_tfr > 0).length;
  const r = f15?.return;
  return [
    s15?._scrub && {l: s15, n: 1 + s15._scrub, u: 'tries', head: 'Scrubbed three times', what: `${term('scrub', 'Scrubbed')} three days running after its airspace was reserved, then flew on the fourth.`},
    s6b && !s6b.hours_tfr && {l: s6b, n: 0, u: 'h under a flight ban', head: 'Airspace reserved',
      what: `${SITE[s6b.site]} launches rarely get a ${term('tfr', 'flight ban')} (${vk} of ${vs.length}). The FAA ${term('altrv', 'reserves the airspace')} instead.`},
    r && {l: f15, n: hrs(r.hours), u: 'h closed for its return', head: 'Closed again for the return', ret: true,
      what: `${esc(r.craft)} came back to ${SITE[r.where] || esc(r.where)} the next day, and its ${term('ret', 'return')} closed airspace again from the Pacific across Mexico.`},
    big && {l: big, n: (big.sum_distinct_area_km2 / 1e6).toFixed(1) + 'M', u: 'km²', head: 'Most sky covered', what: 'The largest total hazard area of any launch.'},
  ].filter(Boolean);
}

// ---------- Search ----------
// Words are matched against each launch's _hay. Dates come out first: "9 Nov", "Nov 9", "1 Nov 25", "2025-11-09", "11/9/25" (US order)
// match liftoff or any of the launch's days; "March 2026" and "2026-03" match the month of liftoff.
const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?(?![a-z])';
const D = '(\\d{1,2})(?:st|nd|rd|th)?';
const monthOf = w => MONTHS.findIndex(m => m.toLowerCase().startsWith(w.slice(0, 3)));
const year = y => !y ? 0 : y.length === 2 ? 2000 + +y : +y;
export function parseQ(q) {
  const dates = [], months = [];
  const day = (all, d, m, y) => +d >= 1 && +d <= 31 ? (dates.push({d: +d, m: monthOf(m), y: year(y)}), ' ') : all;
  const rx = s => new RegExp(s, 'g');
  const words = norm(q)
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, y, m, d) => (dates.push({y: +y, m: m - 1, d: +d}), ' '))
    .replace(/\b(\d{4})-(\d{2})\b/g, (_, y, m) => (months.push({y: +y, m: m - 1}), ' '))
    .replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g, (a, m, d, y) => +m >= 1 && +m <= 12 ? day(a, d, MONTHS[m - 1].toLowerCase(), y) : a)   // 11/9/25
    .replace(rx(`\\b${D}\\s+${MON},?\\s+(\\d{4}|\\d{2})\\b`), (a, d, m, y) => day(a, d, m, y))   // 1 Nov 25, 1 Nov 2025
    .replace(rx(`\\b${MON}\\s+${D},?\\s+(\\d{4}|\\d{2})\\b`), (a, m, d, y) => day(a, d, m, y))   // Nov 1, 2025
    .replace(rx(`\\b${MON},?\\s+(\\d{4})\\b`), (a, m, y) => (months.push({y: +y, m: monthOf(m)}), ' '))   // March 2026
    .replace(rx(`\\b${D}\\s+${MON}`), (a, d, m) => day(a, d, m))   // 9 Nov
    .replace(rx(`\\b${MON}\\s+${D}\\b`), (a, m, d) => day(a, d, m))   // Nov 9
    .split(/\s+/).filter(Boolean);
  return {dates, months, words};
}
const hit = (q, iso) => +iso.slice(8, 10) === q.d && +iso.slice(5, 7) - 1 === q.m && (!q.y || +iso.slice(0, 4) === q.y);
export const textOK = (Q, l) => Q.dates.every(q => l._dates.some(([, iso]) => hit(q, iso))) &&
  Q.months.every(q => +l.time.slice(0, 4) === q.y && +l.time.slice(5, 7) - 1 === q.m) &&
  Q.words.every(w => l._hay.includes(w) || l._hay.includes(w.replace(/-/g, ' ')));
// Days other than liftoff that a date in the query matched, e.g. a scrub the day before
export const dayHits = (Q, l) => !Q.dates.length || Q.dates.every(q => hit(q, l._dates[0][1])) ? [] : l.day_dates.filter(([, iso]) => Q.dates.some(q => hit(q, iso)));

// What to say when nothing matches: name the words no launch contains, offer the search without them, or point at the other filters
export const TRY = ['Starlink', '9 Nov', 'Vandenberg', 'scrub', 'Mexico'];
export function emptyHTML(q, L, others) {
  const Q = parseQ(q), dead = Q.words.filter(w => !L.some(l => textOK({dates: [], months: [], words: [w]}, l)));
  const n = Q2 => L.filter(l => others(l) && textOK(Q2, l)).length;
  let help = '';
  if (dead.length) {
    // With nothing left of the query, the heading already says it all, and Clear below does the rest unless other filters are on
    const rest = q.split(/\s+/).filter(w => w && !dead.includes(norm(w))).join(' '), k = n(parseQ(rest));
    help = (rest ? `<p>No launch mentions ${dead.map(w => `“${esc(w)}”`).join(' or ')}.</p>` : '') +
      (k && (rest || k < L.length) ? `<button type="button" class="btn sm" data-q="${esc(rest)}">${rest ? `Search “${esc(rest)}” instead` : 'Clear the search'} · ${k}</button>` : '');
  } else if (q.trim() && L.some(l => textOK(Q, l))) {
    help = `<p>${L.filter(l => textOK(Q, l)).length} launches match “${esc(q.trim())}”, but not with the other filters.</p><button type="button" class="btn sm" data-clear-others>Keep the search, drop the filters</button>`;
  } else help = '<p>No launch matches these filters together.</p>';
  return `<div class="empty"><h3>No launch matches${q.trim() ? ` “${esc(q.trim())}”` : ''}</h3>${help}<p class="try-row">Try ${TRY.map(s => `<button type="button" class="chip" data-q="${s}">${s}</button>`).join('')}</p>` +
    '<button type="button" class="linkish" data-clear>Clear search and filters</button></div>';
}

// ---------- Glossary tooltips ----------
// One floating box for every [data-term] (a glossary entry) and [data-tip] (plain text). Hover or keyboard focus shows it; a tap on a term toggles it.
export const TERMS = {
  notam: ['NOTAM', 'Notice to Airmen: a public notice that closes or warns about a block of airspace for set hours.'],
  faa: ['FAA hours', 'Hours when at least one FAA hazard area was in force, under a flight ban or an altitude reservation. Overlaps count once. Other countries’ notices are left out.'],
  tfr: ['Flight ban (TFR)', 'Temporary flight restriction: a legal no-fly zone. No pilot may enter without air traffic control’s permission.'],
  altrv: ['Altitude reservation (ALTRV)', 'Airspace that air traffic control keeps airliners and other instrument flights out of. Pilots flying by sight are not banned.'],
  hazard: ['Hazard area', 'A block of sky where the rocket, a falling stage or debris could be. Hour totals count only these, not support-aircraft blocks or advisories.'],
  foreign: ['Foreign notice', 'A notice from a country other than the launching one, for its part of the rocket’s path, often far out at sea. For a US launch it adds no FAA hours.'],
  allh: ['Hours under any notice', 'For a launch from outside the US: hours when at least one of its hazard areas was in force, whichever country posted it. Overlaps count once. These never add to the FAA hours of US launches.'],
  fonly: ['Foreign-only day', 'A day when only another country’s notice was in force.'],
  scrub: ['Scrub', 'A launch attempt cancelled after its airspace had already closed.'],
  called: ['Called off', 'An attempt cancelled before its airspace closure started.'],
  backup: ['Backup day', 'A later day reserved in case of delay. Usually cancelled unused.'],
  lead: ['Warning time', 'How long before liftoff the FAA posted its first notice for the day the rocket flew.'],
  lead2: ['Warning time', 'How long before liftoff the first notice for the day the rocket flew was posted, by any country.'],
  cancelled: ['Cancelled before it took effect', 'Withdrawn before its window opened, usually because the launch had flown or moved.'],
  copy: ['Repost', 'The same notice posted again by another centre the area touches. Counted once.'],
  planned: ['Planned, not used', 'A time a notice reserved but never used.'],
  ret: ['Return', 'Airspace closed for the spacecraft coming back, after the launch. Shown on the map, but not counted in the launch’s hours.'],
};
export const term = (k, label) => `<button type="button" class="term" data-term="${k}">${label ?? TERMS[k]?.[0] ?? k}</button>`;

export function initTips() {
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
  document.body.append(tip);
  let tipFor = null;
  const show = el => {
    const k = TERMS[el.dataset.term];
    if (!k && !el.dataset.tip) return;
    tipFor = el;
    tip.innerHTML = k ? `<b>${esc(k[0])}</b> ${esc(k[1])}` : esc(el.dataset.tip);
    tip.hidden = false;
    el.setAttribute('aria-describedby', 'tip');
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.top = (r.top - h - 10 < 8 ? r.bottom + 10 : r.top - h - 10) + 'px';
  };
  const hide = () => { tip.hidden = true; tipFor?.removeAttribute('aria-describedby'); tipFor = null; };
  const target = e => e.target.closest?.('[data-term],[data-tip]');
  document.addEventListener('pointerover', e => { const el = target(e); if (el && e.pointerType === 'mouse') { if (el !== tipFor) show(el); } else if (!el && tipFor) hide(); });
  document.addEventListener('focusin', e => { const el = target(e); if (el && e.target.matches(':focus-visible')) show(el); else hide(); });
  document.addEventListener('focusout', hide);
  document.addEventListener('click', e => {
    const el = e.target.closest?.('.term');
    if (el) { e.preventDefault(); e.stopPropagation(); tipFor === el && e.pointerType !== 'mouse' ? hide() : show(el); } else hide();
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && tipFor) { hide(); e.preventDefault(); } });
  addEventListener('scroll', hide, {capture: true, passive: true});
  return {show, hide};
}

// ---------- Small SVG maps ----------
// The coastlines are written once into a hidden <defs> and every thumbnail reuses them with <use>,
// so a hundred cards cost a few short paths each.
const r2 = v => Math.round(v * 100) / 100;
export function thumbs(world) {
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.setAttribute('class', 'defs'); host.setAttribute('aria-hidden', 'true');
  const feats = [];
  let defs = '';
  world.features.forEach((f, i) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    let d = '';
    for (const poly of polys) for (const ring of poly) {
      d += 'M' + ring.map(([x, y]) => {
        if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
        return r2(x) + ' ' + r2(-y);
      }).join('L') + 'Z';
    }
    defs += `<path id="w${i}" d="${d}" vector-effect="non-scaling-stroke"/>`;
    feats.push({i, b, name: f.properties.name});
  });
  host.innerHTML = `<defs>${defs}</defs>`;
  document.body.append(host);

  // shapes: rings of [lon, lat], or {r: ring, c: phase key} to colour one by phase. Equirectangular, squeezed by
  // cos(latitude) so shapes look right at mid latitudes. margin [top, right, bottom, left] in pixels widens the view
  // past the w × h frame the shapes are fitted into.
  function svg(shapes, pad, {w = 320, h = 200, pf = .2, min = 2.4, margin = [0, 0, 0, 0]} = {}) {
    shapes = shapes.map(s => Array.isArray(s) ? {r: s} : s);
    let x0 = pad[0], x1 = pad[0], y0 = pad[1], y1 = pad[1];
    for (const {r} of shapes) for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const k = Math.cos((y0 + y1) / 2 * Math.PI / 180);
    let pw = Math.max((x1 - x0) * k, min), ph = Math.max(y1 - y0, min * h / w);
    pw *= 1 + 2 * pf; ph *= 1 + 2 * pf;
    if (pw / ph > w / h) ph = pw * h / w; else pw = ph * w / h;
    const u = pw / w, [mt, mr, mb, ml] = margin, vx = (x0 + x1) / 2 * k - pw / 2 - ml * u, vy = -(y0 + y1) / 2 - ph / 2 - mt * u;
    pw += (ml + mr) * u; ph += (mt + mb) * u;
    const L0 = vx / k, L1 = (vx + pw) / k, B0 = -(vy + ph), B1 = -vy;
    const uses = feats.filter(f => f.b[0] <= L1 && f.b[2] >= L0 && f.b[1] <= B1 && f.b[3] >= B0).map(f => `<use href="#w${f.i}"/>`).join('');
    const ar = shapes.map(({r, c}) => `<path class="ar${c ? ' ph-' + phase(c).c : ''}" d="M${r.map(([x, y]) => x + ' ' + -y).join('L')}Z"/>`).join('');
    const pr = u * 4;
    return `<svg viewBox="${[vx, vy, pw, ph].map(v => +v.toFixed(4)).join(' ')}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">` +
      `<g transform="scale(${k.toFixed(4)} 1)">${uses}${ar}</g><circle class="pad" cx="${+(pad[0] * k).toFixed(4)}" cy="${-pad[1]}" r="${+pr.toFixed(4)}"/></svg>`;
  }
  // The country's outline (the lower 48 for the US, French Guiana for France) with a dot at the site, for the site filter
  // buttons. The frame is x = longitude × 0.8, y = −latitude.
  const OUTLINE = {[US]: ['United States of America', '-100.8 -50.5 48.8 27.5'], China: ['China', '57 -55 53 39'],
    'New Zealand': ['New Zealand', '132 33.5 12 14'], 'French Guiana': ['France', '-44.4 -6.6 3.8 5.4'], Russia: ['Russia', '21.6 -78 122.4 37'],
    Kazakhstan: ['Kazakhstan', '36.4 -56.4 34.4 16.7'], India: ['India', '53.6 -36.5 25.2 30'], 'South Korea': ['South Korea', '100.4 -39 3.6 5.5'],
    Brazil: ['Brazil', '-60 -6 33.2 40.5'], Norway: ['Norway', '3.2 -72 22.4 14.5'], Japan: ['Japan', '102.8 -46 14.4 17']};
  const site = (ll, c = US) => {
    const [name, vb] = OUTLINE[c] || OUTLINE[US], f = feats.find(x => x.name === name), [px, py] = [ll[0] * .8, -ll[1]];
    let [x, y, w, h] = vb.split(' ').map(Number);
    // A site off its country's frame (Kwajalein) gets a frame of the same size around it
    if (px < x || px > x + w || py < y || py > y + h) [x, y] = [px - w / 2, py - h / 2];
    return `<svg viewBox="${[x, y, w, h].map(v => +v.toFixed(2)).join(' ')}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false"><g transform="scale(.8 1)"><use href="#w${f.i}" class="us"/></g>` +
      `<circle class="pin" cx="${px}" cy="${py}" r="${+(2.6 * w / 48.8).toFixed(2)}"/></svg>`;
  };
  return {svg, site};
}

// Header menu on narrow screens: close it after a pick or a click elsewhere
export function initMenu() {
  const m = $('.menu');
  if (!m) return;
  document.addEventListener('click', e => { if (m.open && (!m.contains(e.target) || e.target.closest('a'))) m.open = false; });
}
