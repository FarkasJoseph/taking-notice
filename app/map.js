// The map page. The map fills the screen; one floating panel holds either the season (overview and finder) or one launch
// (map.html#<launch id>), and the dock at the bottom replays time: the whole season, or one day of a launch around liftoff.
import {$, esc, getJSON, t, fD, fDay, fHM, num, hrs, pl, signed, median, SITE, MONTHS, local, orbitOf, TYPES, ENDED, PHASES, phase, US, cshort, who} from '../common.js';
import {loadData, span, parseQ, textOK, emptyHTML, TRY, TERMS, term, initTips, initMenu, thumbs, reduce, css, abbr, vehicle, km2} from './shared.js';
import {baseStyle, skeleton, reveal, siteMarkers, mapLib} from './globe.js';

const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const phone = matchMedia('(max-width: 640px)');
const DAY = 864e5, HOUR = 36e5;
initMenu();
initTips();

let data;
try { data = await loadData(); } catch (e) {
  $('#hero-lead').textContent = `The data did not load (${e.message}). Serve the site folder over http and reload.`;
  throw e;
}
const {meta, areas, world, L, countries: COUNTRIES, middle, byId, cname} = data;
const T = thumbs(world);
const phc = p => css('--ph-' + phase(p).c);
const near = f => !/far|disposal/.test(f.properties.p);
// US sites first, then by country, busiest first within each
const SITES = Object.keys(meta.sites).filter(s => L.some(l => l.site === s))
  .sort((a, b) => COUNTRIES.indexOf(meta.site_country[a]) - COUNTRIES.indexOf(meta.site_country[b]) || L.filter(l => l.site === b).length - L.filter(l => l.site === a).length);
const MKEYS = [...new Set(L.map(l => l.time.slice(0, 7)))].sort();
const MON3 = k => MONTHS[+k.slice(5, 7) - 1].slice(0, 3);
const mname = k => MONTHS[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4);
const big = v => v >= 100 ? num(v) : hrs(v);

// ---------- Filter state ----------
// The country is a scope rather than a filter: the map opens on US launches, '' means every country
const S = {q: '', country: US, site: '', month: '', sort: 'new'};
const inScope = l => !S.country || l.country === S.country;
let Q = parseQ(''), shown = L.slice(), spot = null;  // spot: ids of the launches under a clicked point of the map
const others = (l, skip) => (skip === 'country' || !S.country || l.country === S.country) && (skip === 'site' || !S.site || l.site === S.site) && (skip === 'month' || !S.month || l.time.startsWith(S.month));
const pass = (l, skip) => others(l, skip) && textOK(Q, l) && (!spot || spot.has(l.id));
const ORDER = {new: (a, b) => b._t - a._t, old: (a, b) => a._t - b._t, faa: (a, b) => b._h - a._h || b._t - a._t};
const filtered = () => !!(S.q.trim() || S.site || S.month || spot);

// ---------- Panel: season view ----------
const sp = span(meta, L);
const seasonRange0 = `${MON3(L[0].time)} ${L[0].time.slice(0, 4)} to ${MON3(L.at(-1).time)} ${L.at(-1).time.slice(0, 4)}`;
$('#built').innerHTML = `Built ${fD(t(meta.built))} from the FAA ${term('notam', 'NOTAM')} archive. ${sp.through ? 'Recent launches may be missing. ' : ''}<a href="about.html">Method and limits</a>`;
$('#q-hint').innerHTML = 'Try ' + TRY.slice(0, 4).map(s => `<button type="button" class="chip" data-q="${s}">${s}</button>`).join('');
let countTok = 0;
function countTo(el, v) {
  const from = +el.dataset.v || 0, tok = ++countTok;
  el.dataset.v = v;
  if (reduce || !from || Math.abs(from - v) < .05) { el.textContent = big(v); return; }
  const t0 = performance.now();
  const step = now => {
    if (tok !== countTok) return;
    const k = Math.min(1, (now - t0) / 650), x = from + (v - from) * (1 - (1 - k) ** 3);
    el.textContent = big(k < 1 && v >= 100 ? Math.round(x) : x);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// The launches the big number counts: the US ones shown (FAA hours), or with none of those, the others (any notice)
const heroSet = () => shown.some(l => l._us) || !shown.length ? shown.filter(l => l._us) : shown;
const sumH = ls => ls.reduce((a, l) => a + l._h, 0);
const countries = ls => { const cs = [...new Set(ls.map(l => l.country))]; return cs.length > 2 ? cs.length + ' countries' : cs.join(' and '); };
function renderHero() {
  $('#season-range').textContent = `${!S.country ? 'Rocket launches' : S.country === US ? 'US rocket launches' : 'Rocket launches from ' + S.country} · ${seasonRange0}`;
  const hs = heroSet(), n = hs.length, rest = shown.filter(l => !hs.includes(l)), us = !hs.length || hs[0]._us;
  const where = `${S.site ? (S.site === 'Sea' ? ' at sea' : ' from ' + SITE[S.site]) : ''}${S.month ? ' in ' + mname(S.month) : ''}${spot ? ' at this spot' : ''}${S.q.trim() && n !== 1 ? ` matching “${esc(S.q.trim())}”` : ''}`;
  const what = us ? (n === 1 ? 'This US launch' : n + ' US launches') : (n === 1 ? 'This launch' : n + ' launches') + ' from ' + esc(countries(hs));
  $('#hero-lead').innerHTML = us ? `${what}${filtered() ? where : ''} had airspace ${term('faa', 'closed or reserved')} by the FAA for`
    : `${what}${where} had a ${term('allh', 'hazard area in force')} for`;
  countTo($('#hero-n'), sumH(hs));
  if (us) {
    $('#hero-cap').innerHTML = `${big(hs.reduce((a, l) => a + l.hours_tfr, 0))} h of it under a flight ban (${term('tfr', 'TFR')})` +
      (rest.length ? `<span class="not">Not counted: ${pl(rest.length, 'launch', 'launches')} from ${esc(countries(rest))} in the list below</span>` : '');
  } else {
    // Each country's hours, summed over the launches; a launch's countries overlap, so these add up to more than the total
    const by = {};
    for (const l of hs) for (const [c, h] of l.hours_by_country) by[c] = (by[c] || 0) + h;
    $('#hero-cap').innerHTML = 'Notices from ' + Object.entries(by).sort((a, b) => b[1] - a[1]).map(([c, h]) => `${esc(who(c))} ${big(h)} h`).join(' · ');
  }
  const nA = hs.reduce((a, l) => a + l._feats.length, 0), lead = hs.map(l => l._lead).filter(x => x != null);
  $('#facts').innerHTML = [
    [n, '', us ? (n === 1 ? 'US launch' : 'US launches') : n === 1 ? 'launch' : 'launches'],
    [num(nA), '', term('hazard', 'hazard areas')],
    lead.length ? [(median(lead) / 24).toFixed(1), 'days', 'median ' + term(us ? 'lead' : 'lead2', 'warning')] : ['–', '', 'median warning'],
  ].map(([v, u, k]) => `<div class="fact"><b>${v}${u ? `<small>${u}</small>` : ''}</b><span>${k}</span></div>`).join('');
}

// Site picture cards: every hazard area near that site's pads, laid over each other
const siteThumb = Object.fromEntries(SITES.map(s => [s, T.svg(L.filter(l => l.site === s).flatMap(l => l._feats.filter(near).map(f => f.geometry.coordinates[0])), meta.sites[s], {w: 168, h: 78, pf: .08, min: 4})]));
function renderCountries() {
  $('#countries').innerHTML = [...COUNTRIES, ''].map(c => `<option value="${esc(c)}"${S.country === c ? ' selected' : ''}>${c ? esc(c) : 'All countries'} · ` +
    `${L.filter(l => (!c || l.country === c) && pass(l, 'country')).length}</option>`).join('');
}
function renderSites() {
  $('#sites').innerHTML = SITES.filter(s => !S.country || meta.site_country[s] === S.country).map(s => {
    const n = L.filter(l => l.site === s && pass(l, 'site')).length, on = S.site === s;
    return `<button type="button" class="site thumb" data-site="${s}" aria-pressed="${on}" ${!n && !on ? 'disabled' : ''} aria-label="${esc(SITE[s])}, ${pl(n, 'launch', 'launches')}">${siteThumb[s]}<span class="nm">${esc(SITE[s])}</span><span class="ct">${n}</span></button>`;
  }).join('');
}
function renderMonths() {
  const tot = Object.fromEntries(MKEYS.map(k => [k, L.filter(l => inScope(l) && l.time.startsWith(k)).length])), max = Math.max(1, ...Object.values(tot));
  $('#months').innerHTML = MKEYS.map(k => {
    const n = L.filter(l => l.time.startsWith(k) && pass(l, 'month')).length, on = S.month === k, h = Math.max(14, tot[k] / max * 54), f = tot[k] ? n / tot[k] : 0;
    return `<button type="button" class="mo" data-m="${k}" aria-pressed="${on}" aria-label="${mname(k)}: ${pl(n, 'launch', 'launches')}"><span class="bar ${f * h < 14 ? 'sh' : ''}" style="height:${h}px"><i style="height:${f * 100}%"></i><b>${n}</b></span><span>${MON3(k)}</span></button>`;
  }).join('');
}
function renderList() {
  const n = shown.length;
  const scope = L.filter(inScope).length;
  $('#count').innerHTML = filtered() ? `${n} of ${scope} launches<button type="button" class="linkish" data-clear>Clear</button>` : `All ${n} launches`;
  if (!n) { $('#list').innerHTML = `<li>${emptyHTML(S.q, L, l => others(l))}</li>`; return; }
  const maxH = Math.max(...L.filter(inScope).map(l => l._h)), byMonth = S.sort !== 'faa';
  let out = '', cur = '';
  for (const l of shown) {
    const m = l.time.slice(0, 7);
    if (byMonth && m !== cur) { cur = m; out += `<li class="mhead" aria-hidden="true">${mname(m)}</li>`; }
    const sc = (l._foreign.length === l.centres.length ? (l._us ? 'No FAA notice · ' : `No notice from ${esc(l.country)} · `) : '') + (l._scrub ? `<em>${pl(l._scrub, 'scrub')}</em> · ` : '');
    out += `<li><button type="button" class="li" data-id="${l.id}"><span class="dt"><b>${new Date(l._t).getUTCDate()}</b><small>${MON3(l.time)}</small></span>` +
      `<span class="tx"><b>${esc(l.mission)}</b><small>${sc}${esc(vehicle(l.vehicle))} · ${esc(SITE[l.site])}, ${esc(cshort(l.country))}</small></span>` +
      `<span class="hv${l._us ? '' : ' f'}" data-tip="${l._us ? 'FAA hours' : 'Hours under any notice: ' + esc(l.hours_by_country.map(([c, h]) => `${who(c)} ${hrs(h)} h`).join(', '))}"><b>${hrs(l._h)}<small>h</small></b><i><s style="width:${l._h / maxH * 100}%"></s></i></span></button></li>`;
  }
  $('#list').innerHTML = out;
}

function apply({fit = true} = {}) {
  Q = parseQ(S.q);
  shown = L.filter(l => pass(l)).sort(ORDER[S.sort]);
  renderHero(); renderCountries(); renderSites(); renderMonths(); renderList();
  $$('#sort button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === S.sort));
  if (mapReady && !cur) { seasonMap(); paintAll(); if (fit) fitSeason(); }
  seasonDock();
  writeHash();
}
let booted = false;
const filterHash = () => {
  const p = new URLSearchParams(Object.entries(S).filter(([k, v]) => v && k !== 'country' && !(k === 'sort' && v === 'new')));
  if (S.country !== US) p.set('country', S.country || 'all');
  return p.size ? '#?' + p : '';
};
function writeHash() { if (!cur && booted) history.replaceState(null, '', location.pathname + filterHash()); }

const setQ = q => { $('#q').value = S.q = q; apply(); };
const clear = () => { spot = null; Object.assign(S, {q: '', site: '', month: ''}); $('#q').value = ''; apply(); };
$('#q').addEventListener('input', e => { S.q = e.target.value; apply(); });
$('#countries').addEventListener('change', e => {
  S.country = e.target.value;
  if (S.country && S.site && meta.site_country[S.site] !== S.country) S.site = '';
  apply();
});
$('#sites').addEventListener('click', e => { const b = e.target.closest('.site'); if (b) { S.site = S.site === b.dataset.site ? '' : b.dataset.site; apply(); $(`.site[data-site="${b.dataset.site}"]`).focus(); } });
$('#months').addEventListener('click', e => { const b = e.target.closest('.mo'); if (b) { S.month = S.month === b.dataset.m ? '' : b.dataset.m; apply(); $(`.mo[data-m="${b.dataset.m}"]`).focus(); } });
$('#sort').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.sort = b.dataset.s; apply({fit: false}); } });
$('#v-season').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.matches('[data-clear]')) clear();
  else if (b.matches('[data-clear-others]')) { S.site = S.month = ''; apply(); }
  else if (b.matches('[data-q]')) setQ(b.dataset.q);
  else if (b.dataset.id) go(b.dataset.id);
});
$('#list').addEventListener('pointerover', e => { const b = e.target.closest('[data-id]'); hotLaunch(b ? b.dataset.id : null); });
$('#list').addEventListener('pointerleave', () => hotLaunch(null));
$('#list').addEventListener('focusin', e => { const b = e.target.closest('.li'); if (b) hotLaunch(b.dataset.id); });

// ---------- Map ----------
const EMPTY = {type: 'FeatureCollection', features: []};
const C = {acc: css('--accent'), mut: '#777777', ink: css('--ink'), live: css('--live')};
const B = k => ['boolean', ['feature-state', k], false];
const fade = v => ['*', ['case', B('hot'), 0, B('dim'), .2, 1], v];  // hovered areas are drawn by the hot- layers; the rest fade
const pc = ['match', ['get', 'p'], ...PHASES.flatMap(p => [p.k, css('--ph-' + p.c)]), C.mut];
let map = null, mapReady = false, globe = true, autoFlat = false, sites = null;
const panel = $('#panel'), dock = $('#dock');

function paintAll() {
  const lm = !!cur, P = (a, b, c) => map.setPaintProperty(a, b, c);
  const few = shown.length <= 12 ? 2.2 : shown.length <= 40 ? 1.4 : 1;
  P('all-fill', 'fill-color', ['case', B('live'), C.live, lm ? C.mut : C.acc]);
  P('all-fill', 'fill-opacity', ['case', B('off'), 0, B('hot'), .4, B('live'), .5, lm ? 0 : .075 * few]);
  P('all-line', 'line-color', ['case', B('live'), C.live, lm ? C.mut : C.acc]);
  P('all-line', 'line-opacity', ['case', B('off'), 0, B('hot'), 1, B('live'), 1, lm ? .16 : Math.min(.9, .5 * few)]);
  P('all-line', 'line-width', ['case', B('hot'), 2.4, B('live'), 2.2, .8]);
}
// Feature-state, not filters, so hiding and highlighting never re-tile
const stateOf = {all: {}, sel: {}};
function setStates(src, key, ids) {
  const was = stateOf[src][key] || new Set();
  for (const id of was) if (!ids.has(id)) map.setFeatureState({source: src, id}, {[key]: false});
  for (const id of ids) if (!was.has(id)) map.setFeatureState({source: src, id}, {[key]: true});
  stateOf[src][key] = new Set(ids);
}
const idsOf = ls => new Set(ls.flatMap(l => l._feats.map(f => f.id)));
function hotLaunch(id) {
  if (!mapReady || cur) return;
  setStates('all', 'hot', id ? idsOf([byId.get(id)]) : new Set());
  $$('.li.hot').forEach(e => e.classList.remove('hot'));
  if (id) $(`.li[data-id="${CSS.escape(id)}"]`)?.classList.add('hot');
}
function seasonMap() {
  const on = new Set(shown.map(l => l.id));
  setStates('all', 'off', new Set(areas.features.filter(f => !on.has(f.properties.l)).map(f => f.id)));
}
// The part of the screen the panel, dock and header cover. It is the camera's padding, so the globe and every fit
// centre in the space that is left.
function padding() {
  if (phone.matches) {
    const top = panel.getBoundingClientRect().top;
    return {top: 60, left: 0, right: 48, bottom: Math.max(40, innerHeight - top + (dock.hidden ? 0 : dock.offsetHeight + 8))};
  }
  return {top: 76, right: innerWidth > 900 ? 70 : 20, bottom: dock.offsetHeight + 24, left: panel.classList.contains('shut') ? 20 : panel.offsetWidth + 32};
}
const dur = instant => reduce || instant ? 0 : 1100;
// Fit shapes into the free part of the screen. cameraForBounds frames them on a flat map and comes out too tight on the globe,
// so we measure where the points land and correct the zoom and centre. The globe is not linear: two rounds left wide
// launches such as BlueBird 7 partly off screen, six settle.
function fitRings(rings, {maxZoom = 7, instant = false} = {}) {
  const pts = rings.flat();
  if (!pts.length) return;
  const b = new maplibregl.LngLatBounds();
  for (const c of pts) b.extend(c);
  // Areas spread round the world (Starship's land off Australia): show the globe rather than a sliver of it
  if (globe && b.getEast() - b.getWest() > 150) return map.easeTo({...overview(b.getCenter().toArray()), duration: dur(instant)});
  const P = padding(), was = {center: map.getCenter(), zoom: map.getZoom(), padding: map.getPadding()}, m = 40;
  if (innerHeight - P.top - P.bottom < 2 * m + 40) return;  // the sheet covers the map: nothing to fit into
  map.setPadding({top: 0, right: 0, bottom: 0, left: 0});  // cameraForBounds adds the map's own padding to P
  map.jumpTo({...map.cameraForBounds(b, {padding: P, maxZoom}), padding: P});
  for (let i = 0; i < 6; i++) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of pts) { const q = map.project(c); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    const k = Math.min((innerWidth - P.left - P.right - 2 * m) / Math.max(1, x1 - x0), (innerHeight - P.top - P.bottom - 2 * m) / Math.max(1, y1 - y0));
    map.jumpTo({center: map.unproject([(x0 + x1) / 2, (y0 + y1) / 2]), zoom: Math.min(maxZoom, map.getZoom() + Math.log2(k))});
  }
  const cam = {center: map.getCenter(), zoom: map.getZoom()};
  map.jumpTo(was);
  map.easeTo({...cam, bearing: 0, pitch: 0, padding: P, duration: dur(instant)});
}
// The landing view: the whole globe, centred in the space the panel and dock leave free
function overview(center = S.country && S.country !== US ? middle(S.country) : [-84, 22]) {
  const p = padding(), w = innerWidth - p.left - p.right, h = innerHeight - p.top - p.bottom;
  return {center, zoom: Math.log2(Math.max(140, Math.min(w, h) * .92) / 149), bearing: 0, pitch: 0, padding: p};
}
function fitSeason(instant) {
  const fs = shown.flatMap(l => l._feats), n = fs.filter(near);
  if (!fs.length || (globe && !filtered())) return map.easeTo({...overview(), duration: dur(instant)});
  fitRings((n.length ? n : fs).map(f => f.geometry.coordinates[0]), {maxZoom: 5.5, instant});
}

// Tooltips on the map
const mt = $('#maptip'), hoverOK = matchMedia('(hover: hover)').matches;
const placeTip = (el, x, y) => {
  el.hidden = false;
  el.style.left = Math.min(innerWidth - el.offsetWidth - 8, x + 14) + 'px';
  el.style.top = Math.max(8, Math.min(innerHeight - el.offsetHeight - 8, y + 14)) + 'px';
};
const launchesAt = pt => [...new Set(map.queryRenderedFeatures(pt, {layers: ['all-fill']}).filter(f => !stateOf.all.off?.has(f.id)).map(f => f.properties.l))]
  .map(id => byId.get(id)).sort((a, b) => b._t - a._t);
// Areas in force come first, then those planned for the day, so a return or advisory drawn on top doesn't hide them
const selAt = pt => map.queryRenderedFeatures(pt, {layers: ['sel-fill']}).sort((a, b) => !!b.state.on - !!a.state.on || !!b.state.day - !!a.state.day).map(f => f.properties.a);

async function makeMap() {
  await mapLib();
  map = new maplibregl.Map({container: 'map', center: cur ? cur.pad_ll : [-84, 22], zoom: cur ? 5 : 2, minZoom: .5, maxZoom: 10, attributionControl: false, dragRotate: false, pitchWithRotate: false, fadeDuration: 0,
    style: baseStyle(world, {all: {type: 'geojson', data: areas}, sel: {type: 'geojson', data: EMPTY}}, [
      {id: 'all-fill', type: 'fill', source: 'all', paint: {'fill-color': C.acc, 'fill-opacity': 0}},
      {id: 'all-line', type: 'line', source: 'all', paint: {'line-color': C.acc, 'line-opacity': 0}, layout: {'line-join': 'round'}},
      {id: 'sel-fill', type: 'fill', source: 'sel', paint: {'fill-color': pc, 'fill-opacity': fade(['case', B('on'), .36, B('day'), .07, .03])}},
      {id: 'sel-dash', type: 'line', source: 'sel', paint: {'line-color': pc, 'line-dasharray': [2, 1.5], 'line-width': 1.4, 'line-opacity': fade(['case', B('on'), 0, B('day'), .9, .35])}},
      {id: 'sel-line', type: 'line', source: 'sel', layout: {'line-join': 'round'}, paint: {'line-color': pc, 'line-opacity': fade(['case', B('on'), 1, 0]), 'line-width': 2.2}},
      // Hovered areas again, above every other area: a stronger fill and a thick outline on a light casing
      {id: 'hot-fill', type: 'fill', source: 'sel', paint: {'fill-color': pc, 'fill-opacity': ['case', B('hot'), .5, 0]}},
      {id: 'hot-case', type: 'line', source: 'sel', layout: {'line-join': 'round'}, paint: {'line-color': css('--paper'), 'line-width': 8, 'line-opacity': ['case', B('hot'), 1, 0]}},
      {id: 'hot-line', type: 'line', source: 'sel', layout: {'line-join': 'round'}, paint: {'line-color': pc, 'line-width': 3.5, 'line-opacity': ['case', B('hot'), 1, 0]}},
    ])});
  map.touchZoomRotate.disableRotation();
  if (!cur) map.jumpTo(overview());
  map.on('mousemove', e => {
    if (!mapReady || !hoverOK) return;
    if (!cur) {
      const ls = launchesAt(e.point);
      map.getCanvas().style.cursor = ls.length ? 'pointer' : '';
      if (!ls.length) { mt.hidden = true; hotLaunch(null); return; }
      hotLaunch(ls[0].id);
      mt.innerHTML = `<b>${esc(ls[0].mission)}</b><span>${fD(ls[0]._t)} · ${esc(SITE[ls[0].site])}, ${esc(cshort(ls[0].country))}</span>${ls.length > 1 ? `<span>and ${pl(ls.length - 1, 'more launch', 'more launches')} here</span>` : ''}<span class="c">${ls.length > 1 ? 'Click to list them' : 'Click to open'}</span>`;
      placeTip(mt, e.originalEvent.clientX, e.originalEvent.clientY);
    } else if (D) {
      const mk = e.originalEvent.target.closest?.('.mk-l'), as = mk ? [mk.dataset.a] : selAt(e.point);  // a nudged marker sits off its own area
      map.getCanvas().style.cursor = as.length ? 'pointer' : '';
      hotArea(as[0] || null);
      if (!as.length) { mt.hidden = true; return; }
      const a = areaOf(as[0]), ih = inForceHours(as[0], P.day);
      mt.innerHTML = `<b>Area ${esc(a.id)} · ${esc(a.group)}</b><span>${num(a.area_km2)} km² · ${num(a.centroid_km)} km ${a.centroid_km > 1e4 ? 'from' : compass(a.bearing_from_pad) + ' of'} the pad</span>` +
        `<span>${ih ? `In force ${hrs(ih)} h on day ${signed(P.day)}` : `Not in force on day ${signed(P.day)}`}</span>${a.return ? `<span>${retName()}, not a launch closure</span>` : ''}${as.length > 1 ? `<span>Overlaps area ${as.slice(1).join(', ')}</span>` : ''}<span class="c">Click for its notices</span>`;
      placeTip(mt, e.originalEvent.clientX, e.originalEvent.clientY);
    }
  });
  map.getCanvas().addEventListener('mouseleave', () => { mt.hidden = true; hotLaunch(null); if (cur) hotArea(null); });
  map.on('click', e => {
    if (!mapReady) return;
    if (!cur) {
      const ls = launchesAt(e.point);
      if (ls.length === 1) go(ls[0].id);
      else if (ls.length) { spot = new Set(map.queryRenderedFeatures(e.point, {layers: ['all-fill']}).map(f => f.properties.l)); mt.hidden = true; apply({fit: false}); $('#count').scrollIntoView({block: 'nearest'}); }
      else if (spot) { spot = null; apply({fit: false}); }
      return;
    }
    const as = selAt(e.point);
    if (as.length) showNotices(as[0]);
  });
  map.on('movestart', () => { mt.hidden = true; });
  map.on('moveend', () => cur && declutter());
  sites = siteMarkers(map, SITES.map(s => ({key: s, ll: meta.sites[s], label: SITE[s], n: L.filter(l => l.site === s).length})), s => { S.site = S.site === s ? '' : s; if (S.country && meta.site_country[s] !== S.country) S.country = meta.site_country[s]; apply(); });
  await new Promise(r => map.on('load', r));
  mapReady = true;
  paintAll();
  if (cur && D) launchMap();
  else { sites.show(true); seasonMap(); if (filtered()) fitSeason(true); }
  await reveal(map, skel);
  $('#globe-ph').remove();
}

// ---------- Launch view ----------
let cur = null, D = null;
const cache = new Map();
const areaOf = k => D.areas.find(a => a.id === k) || {id: k, phase: '', area_km2: 0, centroid_km: 0, bearing_from_pad: 0};
const compass = b => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((b % 360) + 360) % 360 / 45) % 8];
const dayDate = d => !d || d.day === 0 ? cur._t : t(d.opens);  // a launch with no hazard notice has no days
const OUT = {
  'flight': ['flight', 'Flew', 'Launched this day.'],
  'scrubbed': ['scrub', 'Scrub', TERMS.scrub[1]],
  'called off before window': ['called', 'Called off', TERMS.called[1]],
  'backup cancelled': ['backup', 'Backup', TERMS.backup[1]],
  'backup left in force': ['backup', 'Backup', 'A backup day, left in force after the launch.'],
  'foreign notice only': ['foreign', 'Foreign', TERMS.fonly[1]],
  'unknown at download': ['backup', 'Open', 'Still open when the archive was downloaded.'],
};
const ICON = {
  flight: '<svg viewBox="0 0 16 16"><path d="M8 1c1.9 1.5 2.7 3.8 2.5 6.8l1.7 2.4-.3 2.3-2.2-1.4H6.3l-2.2 1.4-.3-2.3 1.7-2.4C5.3 4.8 6.1 2.5 8 1z" fill="currentColor"/><path d="M6.9 12.3h2.2L8 15z" fill="currentColor" opacity=".7"/></svg>',
  scrub: '<svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  called: '<svg viewBox="0 0 16 16"><path d="M4 8h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  backup: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>',
  foreign: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M2.5 8h11M8 2.5c2 2.2 2 8.8 0 11M8 2.5c-2 2.2-2 8.8 0 11" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>',
  ret: '<svg viewBox="0 0 16 16"><path d="M8 2v8.5M4.6 7.3L8 10.7l3.4-3.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3.5 13.5h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};
const OUTC = {flight: C.acc, scrub: css('--tfr'), called: C.mut, backup: css('--line-2'), foreign: css('--foreign'), ret: css('--ret')};
// "Ship 42's return to Starbase"; how is the word "return", plain or as a glossary term
const retName = (how = 'return') => `${esc(cur.return.craft)}’s ${how} to ${esc(SITE[cur.return.where] || cur.return.where)}`;
// A day when only the spacecraft's return was in force shows as its return, not as an empty backup day
const outOf = d => !d ? ['backup', '', ''] : !(d.hours_in_force > 0) && returnHours(d.day) > 0
  ? ['ret', 'Return', `${cur.return.craft} came back this day. Its areas are not launch closures and add no launch hours.`]
  : OUT[d.outcome] || ['backup', d.outcome, ''];
const P = {day: 0, t: null, letter: null, tab: 'areas'};  // launch view state: day, playhead (null = whole day), notice filter
let markers = [];
function centroid(ring) {
  let a = 0, x = 0, y = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % n], f = x0 * y1 - x1 * y0;
    a += f; x += (x0 + x1) * f; y += (y0 + y1) * f;
  }
  if (Math.abs(a) < 1e-9) return ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
  return [x / (3 * a), y / (3 * a)];
}
// Letters that would sit on top of each other or on the pad line up side by side. Letters in force on the chosen day go first;
// one with no free spot nearby hides until the map zooms in.
const NUDGE = [[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30], [30, 30], [-30, 30], [30, -30], [-30, -30]];
function declutter() {
  const placed = markers.filter(m => m._pad).map(m => map.project(m.getLngLat())), ls = markers.filter(m => !m._pad);
  ls.sort((a, b) => a.getElement().classList.contains('off') - b.getElement().classList.contains('off'));
  for (const m of ls) {
    const p = map.project(m.getLngLat());
    const d = NUDGE.find(([dx, dy]) => !placed.some(q => Math.abs(q.x - p.x - dx) < 28 && Math.abs(q.y - p.y - dy) < 28));
    m.getElement().classList.toggle('crowd', !d);
    if (!d) continue;
    m.setOffset(d);
    placed.push({x: p.x + d[0], y: p.y + d[1]});
  }
}

function loadLaunch(id) {
  if (!cache.has(id)) cache.set(id, getJSON(`data/launch/${encodeURIComponent(id)}.json`).catch(e => { cache.delete(id); throw e; }));
  return cache.get(id);
}
async function openLaunch(id) {
  const l = byId.get(id);
  if (!l) return closeLaunch();
  stop();
  let d;
  if (cur && cur !== l) $('#v-launch').classList.add('busy');  // dims the old launch while the new one loads
  try { d = await loadLaunch(id); } catch (e) {
    $('#count').innerHTML = `<span class="warnline">Could not load ${esc(l.mission)} (${esc(e.message)}). Try again in a moment.</span>`;
    return;
  } finally { $('#v-launch').classList.remove('busy'); }
  cur = l; D = d;
  document.title = `${l.mission}: Taking Notice`;
  const flight = D.days.find(x => x.outcome === 'flight');
  Object.assign(P, {day: flight ? 0 : (D.days.find(x => x.hours_in_force > 0) || D.days[0])?.day ?? 0, t: null, letter: null, tab: 'areas'});
  hotLaunch(null);
  $('#v-season').hidden = true;
  const v = $('#v-launch');
  v.hidden = false; v.style.animation = 'none'; v.offsetHeight; v.style.animation = '';
  v.scrollTop = 0;
  renderLaunch();
  launchDock();
  if (mapReady) launchMap();
  if (panel.classList.contains('shut')) toggleShut(false);
  if (phone.matches && panel.dataset.snap === 'peek') snap('half');
  $('#l-title').focus({preventScroll: true});
  const {list, i} = shownIdx();
  for (const n of [list[i - 1], list[i + 1]]) if (n) loadLaunch(n.id).catch(() => {});  // so ‹ and › open at once
}
function closeLaunch() {
  if (!cur) return;
  stop();
  const was = cur.id;
  cur = D = null;
  document.title = 'Map: Taking Notice';
  $('#v-launch').hidden = true;
  const v = $('#v-season');
  v.hidden = false; v.classList.add('back-in'); v.style.animation = 'none'; v.offsetHeight; v.style.animation = '';
  markers.forEach(m => m.remove()); markers = [];
  if (autoFlat) { autoFlat = false; setGlobe(true); }
  if (mapReady) {
    map.getSource('sel').setData(EMPTY);
    paintAll(); sites.show(true); seasonMap(); fitSeason();
  }
  seasonDock();
  writeHash();
  requestAnimationFrame(() => { const b = $(`.li[data-id="${CSS.escape(was)}"]`); if (b) { b.scrollIntoView({block: 'center'}); b.focus({preventScroll: true}); } });
}

function renderLaunch() {
  const l = cur, T0 = l._t;
  $('#l-eyebrow').textContent = `${vehicle(l.vehicle)} · ${abbr(l.pad)}, ${l.site === 'Sea' || l.pad.includes(SITE[l.site]) ? '' : SITE[l.site] + ', '}${l.country}`;
  $('#l-title').textContent = l.mission;
  $('#l-when').innerHTML = `<b>${fD(T0)}, ${fHM(T0)} UTC</b><span>${esc(local(T0, l.site))} · ${esc(orbitOf(l))}</span>`;
  $('#l-status').hidden = l.status === 'Launch Successful';
  $('#l-status').textContent = l.status === 'Launch Failure' ? 'This launch failed.' : l.status;
  $('#l-n').textContent = hrs(l._h);
  if (!l._us) return renderForeignHours(l);
  $('#l-split').hidden = false;
  const nd = D.days.filter(d => d.hours_faa > 0).length;
  $('#l-cap').innerHTML = `${term('faa', 'closed or reserved by the FAA')}${nd > 1 ? `, across ${nd} days` : ''}`;
  // Shares from the rounded figures, so the parts add up to the big number
  const r1 = h => Math.round(h * 10) / 10, altrv = Math.max(0, r1(l.hours_faa) - r1(l.hours_tfr)), forn = Math.max(0, r1(l.hours_in_force) - r1(l.hours_faa));
  const parts = [['var(--tfr)', l.hours_tfr, term('tfr', 'Flight ban')], ['var(--altrv)', altrv, term('altrv', 'Reserved')]];
  $('#l-split').innerHTML = parts.map(([c, v]) => v > .05 ? `<i style="background:${c};flex-grow:${v}"></i>` : '').join('');
  $('#l-splitkey').innerHTML = parts.filter(([, v], i) => v > .05 || i === 0).map(([c, v, k]) => `<li style="--c:${c}">${k} <b>${hrs(v)} h</b></li>`).join('') +
    (forn > .05 ? `<li class="plain">Plus ${hrs(forn)} h when only a ${term('foreign', 'foreign notice')} was in force, not counted.</li>` : '') +
    afterLine(l) +
    (l.return ? `<li class="plain">Plus ${hrs(l.return.hours)} h for ${retName(term('ret', 'return'))}, not counted.</li>` : '');
  // A zero needs a reason beside it, or it reads as a bug
  const same = L.filter(x => x.site === l.site), k = same.filter(x => x.hours_tfr > 0).length, s = esc(SITE[l.site]);
  const twin = same.find(x => x !== l && x.hours_tfr > 0 && Math.abs(x._t - l._t) < 12 * HOUR);
  const zero = !l.hours_faa ? `No FAA notice for this launch was found in the archive, only a ${term('foreign', 'foreign notice')}, which adds no FAA hours.`
    : l.hours_tfr ? ''
    : same.length === 1 ? `No ${term('tfr', 'flight ban')} for the only ${s} launch here: the FAA ${term('altrv', 'reserved the airspace')} instead.`
    : k / same.length < .5 ? `${s} launches rarely get a ${term('tfr', 'flight ban')} (${k} of ${same.length}). The FAA ${term('altrv', 'reserves the airspace')} instead.`
    : `No ${term('tfr', 'flight ban')} is tied to this launch, though ${k} of ${same.length} ${s} launches had one. ` +
      (twin ? `${esc(twin.mission)} lifted off the same night, and a ban over both may be counted under that launch.` : 'A ban for it may survive in the archive only as a one-line record with no shape.');
  $('#l-zero').hidden = !zero;
  $('#l-zero').innerHTML = zero;
  renderFacts(l);
}
// Time in force on the days after the flight day, mostly backup days left open. Part of hours_in_force, so it is
// inside a non-US headline but not a US one (FAA hours), and the wording says which.
const afterLine = l => { const h = hrs(l.hours_after_flight_day);
  return !(l.hours_after_flight_day >= .05) ? '' : `<li class="plain">${l._us ? `Notices of any country stayed in force ${h} h` : `Of these hours, ${h} h were`} on the days after it flew.</li>`; };
// A launch from outside the US: hours under any country's notice, then each country's
function renderForeignHours(l) {
  const nd = D.days.filter(d => d.hours_in_force > 0).length, home = l.hours_by_country.some(([c]) => c === l.country);
  $('#l-cap').innerHTML = `with a ${term('allh', 'hazard area in force')}${nd > 1 ? `, across ${nd} days` : ''}`;
  $('#l-split').hidden = true;
  $('#l-splitkey').innerHTML = l.hours_by_country.map(([c, h]) => `<li style="--c:var(${c === l.country ? '--accent' : '--foreign'})">${esc(who(c))} notices <b>${hrs(h)} h</b></li>`).join('') +
    (l.hours_by_country.length > 1 ? '<li class="plain">Where two countries’ areas were in force at once, the total counts that time once.</li>' : '') +
    afterLine(l) +
    (l.return ? `<li class="plain">Plus ${hrs(l.return.hours)} h for ${retName(term('ret', 'return'))}, not counted.</li>` : '');
  const zero = !l.hours_by_country.length ? `No hazard area for this launch took effect, only ${pl(D.notams.length, 'notice')} that ${D.notams.length === 1 ? 'warns' : 'warn'} pilots without closing airspace.`
    : !home ? `No notice from ${esc(l.country)} for this launch was found in the archive. Its areas come from other countries’ notices.` : '';
  $('#l-zero').hidden = !zero;
  $('#l-zero').innerHTML = zero;
  renderFacts(l);
}
function renderFacts(l) {
  const w = l._lead, a2 = l.sum_distinct_area_km2;
  $('#l-facts').innerHTML = [
    [w == null ? '–' : w >= 48 ? (w / 24).toFixed(1) : Math.round(w), w == null ? '' : w >= 48 ? 'days' : 'h', term(l._us ? 'lead' : 'lead2', 'warning')],
    [l.distinct_areas, '', term('hazard', l.distinct_areas === 1 ? 'counted area' : 'counted areas')],
    [km2(a2), 'km²', 'total area'],
  ].map(([v, u, k2]) => `<div class="fact"><b>${v}${u ? `<small>${u}</small>` : ''}</b><span>${k2}</span></div>`).join('');
  renderRest(l);
}
function renderRest(l) {
  const base = `data/launch/${encodeURIComponent(l.id)}`;
  $('#l-dl').innerHTML = `Download this launch: <a href="${base}.csv" download>CSV</a> · <a href="${base}.geojson" download>GeoJSON</a> · <a href="${base}.json">JSON</a>`;
  navButtons();
  $('#n-areas').textContent = D.areas.length;
  $('#n-notams').textContent = D.notams.length;
  renderDays(); renderAreas(); renderNotices(); setTab(P.tab);
}
// Earlier and later always mean time, within whatever the finder currently shows
function shownIdx() { const list = (shown.includes(cur) ? shown : L).slice().sort((a, b) => a._t - b._t); return {list, i: list.indexOf(cur)}; }
function navButtons() { const {list, i} = shownIdx(); $('#prev').disabled = i <= 0; $('#next').disabled = i >= list.length - 1; }
function step(dir) { if (!cur) return; const {list, i} = shownIdx(), n = list[i + dir]; if (n) go(n.id); }

function renderDays() {
  $('#l-days').previousElementSibling.hidden = !D.days.length;  // a launch with no hazard notice has no days
  $('#l-days').innerHTML = D.days.map(d => {
    const [cls, lab, tip] = outOf(d), at = dayDate(d);
    const h = cur._us && d.hours_faa > 0 ? hrs(d.hours_faa) + ' h' : d.hours_in_force > 0 ? hrs(d.hours_in_force) + ' h' : cls === 'ret' ? hrs(returnHours(d.day)) + ' h' : '–';
    return `<button type="button" class="day ${cls}${d.notams_in_force || cls === 'ret' ? '' : ' dim'}" data-d="${d.day}" aria-pressed="${P.day === d.day}" data-tip="${esc(tip)}" aria-label="Day ${signed(d.day)}, ${fDay(at)} ${fHM(at)} UTC: ${esc(lab)}. ${h === '–' ? 'Nothing took effect.' : h + ' closed.'}">` +
      `<span class="dn">DAY ${signed(d.day)}</span><span class="ic">${ICON[cls]}</span><span class="dd">${fDay(at)}</span><span class="tm">${fHM(at)}</span><span class="oc">${lab}</span><span class="hb">${h}</span></button>`;
  }).join('');
}
const lettersOnDay = d => new Set(D.notams.filter(n => n.slots.some(s => s.day === d)).flatMap(n => n.areas || []));
// Hours some notices were in force on a day (every day if d is null): the union of their in-force pieces
function hoursOf(ns, d) {
  const iv = ns.flatMap(n => n.slots.filter(s => (d == null || s.day === d) && s.in_force).map(s => s.in_force.map(t))).sort((a, b) => a[0] - b[0]);
  let h = 0, e = -Infinity;
  for (const [a, b] of iv) { if (b > e) { h += b - Math.max(a, e); e = b; } }
  return h / HOUR;
}
const inForceHours = (k, d) => hoursOf(D.notams.filter(n => (n.areas || []).includes(k)), d);
const returnHours = d => hoursOf(D.notams.filter(n => n.kept_as === 'return'), d);
const onAt = (k, T0) => D.notams.some(n => (n.areas || []).includes(k) && n.slots.some(s => s.in_force && t(s.in_force[0]) <= T0 && T0 < t(s.in_force[1])));
// Why an area adds no hours, shown in place of its phase
const whyNot = a => { const k = new Set(D.notams.filter(n => (n.areas || []).includes(a.id)).map(n => n.kept_as));
  return k.has('hazard area') ? 'Cancelled before it took effect' : k.has('launch support') ? 'Support aircraft' : 'Advisory, not a closure'; };
// Every notice for the area came from a country other than the launching one
const foreignOnly = a => D.notams.filter(n => (n.areas || []).includes(a.id)).every(n => meta.centres[n.location]?.country !== cur.country);
function renderAreas() {
  // In number order, group by group. The whole row is one button; the group name sits above it so its glossary tip still works.
  $('#l-areas').innerHTML = D.areas.map((a, i) => { const counted = a.counts_as_hazard || a.return;
    return `<li class="ar${i && a.group !== D.areas[i - 1].group ? ' g0' : ''}" data-a="${a.id}" style="--c:${phc(a.phase)}"><button type="button" class="ar-b" data-a="${a.id}" aria-label="Area ${a.id}, ${esc(a.group)}: show its notices"></button>` +
    `<span class="lt${counted ? '' : ' dash'}">${a.id}</span><span class="ar-t">${term('g-' + a.group)}<small>${counted || a.group === 'Support' ? '' : whyNot(a) + ' · '}${a.counts_as_hazard && foreignOnly(a) ? 'Foreign · ' : ''}${num(a.centroid_km)} km ${a.centroid_km > 1e4 ? 'away' : compass(a.bearing_from_pad)} · ${num(a.area_km2)} km²</small></span>` +
    `<span class="live" data-live="${a.id}"></span></li>`; }).join('');
  liveMarks();
}
// The notice's kind: the export's type (TFR, ALTRV, foreign, other), else who issued it
// For a launch from outside the US, the country that posted it: its own country's or another's
const kind = n => !cur._us ? {s: who(meta.centres[n.location]?.country), l: `Notice from ${meta.centres[n.location]?.country === US ? 'the FAA' : meta.centres[n.location]?.country}`, c: meta.centres[n.location]?.country === cur.country ? 'home' : 'foreign'}
  : TYPES[n.type] || {s: n.type || n.issuer || '?', l: n.type || n.issuer || ''};
function noticeStatus(n) {
  if (n.duplicate_of) return ['', 'Repost'];
  if (P.t != null && n.slots.some(s => s.in_force && t(s.in_force[0]) <= P.t && P.t < t(s.in_force[1]))) return ['on', 'In force now'];
  if (n.ended_by === 'cancelled before start') return ['cx', 'Not used'];
  return ['', n.in_force_hours ? `${hrs(n.in_force_hours)} h in force` : 'Not used'];
}
const ft = v => v == null ? '?' : v === 'UNL' ? 'no limit' : v === 0 ? 'surface' : num(v) + ' ft';
const openN = new Set();
function renderNotices() {
  const start = n => Math.min(...n.slots.map(s => t(s.start)));
  const list = D.notams.filter(n => n.slots.some(s => s.day === P.day) && (!P.letter || (n.areas || []).includes(P.letter)))
    .sort((a, b) => !!a.duplicate_of - !!b.duplicate_of || start(a) - start(b));
  const when = `${fDay(dayDate(D.days.find(x => x.day === P.day)))} (day ${signed(P.day)})`;
  $('#n-filter').innerHTML = `${list.length} of ${D.notams.length} notices ` + (P.letter
    ? `cover area ${P.letter} on ${when} <button type="button" class="chip" id="nall">Show all areas</button>`
    : `${list.length === 1 ? 'covers' : 'cover'} ${when}`);
  $('#l-notams').innerHTML = list.map(n => {
    const [c, s] = noticeStatus(n), ty = kind(n), open = openN.has(n.id);
    const slots = n.slots.map(x => `Day ${signed(x.day)}: ${fDay(t(x.start))} ${fHM(t(x.start))}–${fHM(t(x.end))}${x.in_force ? '' : ' (not used)'}`).join('<br>');
    return `<li class="nt" data-n="${esc(n.id)}"><button type="button" aria-expanded="${open}"><span class="ty ${esc(ty.c || n.type || '')}">${esc(ty.s)}</span>` +
      `<span class="id">${esc(n.id)}<small>${esc(cname(n.location))}${(n.areas || []).length ? ' · area ' + n.areas.join(', ') : ''}${n.kept_as === 'return' ? ' · return' : ''}</small></span><span class="st ${c}" data-st="${esc(n.id)}"${n.duplicate_of ? ' data-term="copy"' : ''}>${s}</span></button>` +
      (open ? `<div class="more"><dl><dt>Kind</dt><dd>${esc(ty.l)}</dd><dt>Issued</dt><dd>${fD(t(n.issued))} ${fHM(t(n.issued))} UTC, by ${esc(cname(n.location))}</dd>` +
        `<dt>Altitude</dt><dd>${ft(n.floor_ft)} to ${ft(n.ceiling_ft)}</dd><dt>Times</dt><dd>${slots}</dd><dt>Ended</dt><dd>${esc(ENDED[n.ended_by] || n.ended_by || '')}${n.duplicate_of ? ` · ${term('copy', 'repost')} of ${esc(n.duplicate_of)}, counted once` : ''}</dd></dl>` +
        `<pre>${esc(n.text || '(No text in the archive.)')}</pre>${n.text ? `<button type="button" class="chip copy" data-copy="${esc(n.id)}">Copy text</button>` : ''}` +
        `<a class="chip copy" href="${esc(n.faa_pdf)}" target="_blank" rel="noopener" title="The FAA's PDF of this notice, from its NOTAM Search archive">Open on FAA.gov</a></div>` : '') + '</li>';
  }).join('') || '<li class="none">No notice covers this day.</li>';
}
function setTab(k) {
  P.tab = k;
  $('#t-areas').setAttribute('aria-selected', k === 'areas'); $('#t-notams').setAttribute('aria-selected', k === 'notams');
  $('#p-areas').hidden = k !== 'areas'; $('#p-notams').hidden = k !== 'notams';
}
function showNotices(letter) {
  P.letter = letter; openN.clear();
  renderNotices(); setTab('notams');
  if (phone.matches && panel.dataset.snap === 'peek') snap('half');
  $('#t-notams').scrollIntoView({block: 'start', behavior: reduce ? 'auto' : 'smooth'});
}
function setDay(d) {
  const ret = retDay();
  P.day = d; P.t = null; P.letter = null; stop();
  renderDays(); renderAreas(); renderNotices();
  launchMapStates(); launchDock();
  if (mapReady && retDay() !== ret) frameLaunch();
}
$('#t-areas').addEventListener('click', () => setTab('areas'));
$('#t-notams').addEventListener('click', () => setTab('notams'));
$('.tabs').addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const k = P.tab === 'areas' ? 'notams' : 'areas'; setTab(k); $('#t-' + k).focus(); } });
$('#l-days').addEventListener('click', e => { const b = e.target.closest('.day'); if (b) setDay(+b.dataset.d); });
$('#l-areas').addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (b) showNotices(b.dataset.a); });
$('#l-areas').addEventListener('pointerover', e => { const r = e.target.closest('.ar'); hotArea(r ? r.dataset.a : null); });
$('#l-areas').addEventListener('pointerleave', () => hotArea(null));
$('#l-areas').addEventListener('focusin', e => { const r = e.target.closest('.ar'); if (r) hotArea(r.dataset.a); });
$('#p-notams').addEventListener('click', async e => {
  if (e.target.id === 'nall') { P.letter = null; renderNotices(); return; }
  const cp = e.target.closest('[data-copy]');
  if (cp) { const n = D.notams.find(x => x.id === cp.dataset.copy); try { await navigator.clipboard.writeText(n.text); cp.textContent = 'Copied'; } catch { cp.textContent = 'Select the text to copy'; } return; }
  const li = e.target.closest('.nt > button')?.parentElement;
  if (!li) return;
  const id = li.dataset.n;
  openN.has(id) ? openN.delete(id) : openN.add(id);
  renderNotices();
  $(`.nt[data-n="${CSS.escape(id)}"] > button`)?.focus();
  $(`.nt[data-n="${CSS.escape(id)}"] .more`)?.scrollIntoView({block: 'nearest', behavior: reduce ? 'auto' : 'smooth'});
});
$('#p-notams').addEventListener('pointerover', e => { const li = e.target.closest('.nt'); if (!li) return hotArea(null); const n = D.notams.find(x => x.id === li.dataset.n); hotArea(null, n?.areas); });
$('#p-notams').addEventListener('pointerleave', () => hotArea(null));
$('#back').addEventListener('click', () => go(null));
$('#prev').addEventListener('click', () => step(-1));
$('#next').addEventListener('click', () => step(1));

function hotArea(k, ks) {
  if (!D || !mapReady) return;
  const set = new Set(ks || (k ? [k] : [])), ids = D.areas.map((a, i) => i);
  setStates('sel', 'hot', new Set(ids.filter(i => set.has(D.areas[i].id))));
  setStates('sel', 'dim', new Set(set.size ? ids.filter(i => !set.has(D.areas[i].id)) : []));
  markers.forEach(m => m.getElement().classList.toggle('hot', set.has(m._a)));
  $$('#l-areas .ar, .lane').forEach(b => b.classList.toggle('hot', set.has(b.dataset.a)));
}
// The map frames the launch's own areas, or on the day of its return the return areas in force that day
const retDay = () => outOf(D.days.find(d => d.day === P.day))[0] === 'ret';
const framed = () => retDay() ? D.areas.filter(a => a.return && inForceHours(a.id, P.day) > 0) : D.areas.filter(a => !a.return);
// Rings with their longitudes taken the short way round, when that span fits on a globe: a Kuaizhou from Jiuquan
// whose boxes lie off Tahiti frames across 180°, not across the rest of the world. Wider spans keep their own longitudes.
function shortWay(rings) {
  const w = lon => ((lon + 180) % 360 + 360) % 360 - 180, lons = rings.flat().map(c => w(c[0])).sort((a, b) => a - b);
  let gap = lons[0] + 360 - lons.at(-1), from = lons[0];  // the widest stretch with nothing in it; the frame starts after it
  for (let i = 1; i < lons.length; i++) if (lons[i] - lons[i - 1] > gap) { gap = lons[i] - lons[i - 1]; from = lons[i]; }
  return 360 - gap > 150 ? rings : rings.map(r => r.map(([lon, lat]) => [w(lon) < from ? w(lon) + 360 : w(lon), lat]));
}
function isWide() {
  const lons = shortWay(framed().map(a => a.coords).concat([[cur.pad_ll]])).flat().map(c => c[0]);
  // An area over 13,000 km (about 120°) from the pad puts it or the pad at the globe's edge or behind it
  return Math.max(...lons) - Math.min(...lons) > 150 || framed().some(a => a.centroid_km > 13000);
}
// A launch spread that wide can't fit above a phone's sheet, so there we frame the pad and its near areas, or for a launch
// with only far areas (HTV-X1, AIST-2T), those areas without the pad
function fitLaunch(instant) {
  const squeeze = isWide() && phone.matches, near = framed().filter(a => !/far|disposal/.test(a.phase));
  const rings = (squeeze && near.length ? near : framed()).map(a => a.coords);
  if (!squeeze || near.length) rings.push([cur.pad_ll]);
  fitRings(shortWay(rings), {maxZoom: 7.5, instant});
  map.isMoving() ? map.once('moveend', rewrap) : rewrap();
}
// On a flat map MapLibre keeps each marker on the world copy nearest where it last drew it, so after the switch from the
// globe one can sit on a copy under the panel. Move each to the copy nearest the centre, forgetting that last spot.
function rewrap() {
  const c = map.getCenter().lng;
  for (const m of markers) { const p = m.getLngLat(); m._flatPos = null; m.setLngLat([p.lng + 360 * Math.round((c - p.lng) / 360), p.lat]); }
}
// Areas spread round the world (Starship's land off Australia) can't share one side of a globe with the pad, so show those flat
function frameLaunch(instant) {
  const wide = isWide();
  if (wide && globe) { setGlobe(false); autoFlat = true; } else if (!wide && autoFlat) { setGlobe(true); autoFlat = false; }
  fitLaunch(instant);
}
function launchMap() {
  const l = cur;
  sites.show(false);
  paintAll();
  for (const k in stateOf.sel) setStates('sel', k, new Set());  // setData keeps feature-state, so the last launch's would stick to the same ids
  map.getSource('sel').setData({type: 'FeatureCollection', features: D.areas.map((a, i) => {
    const r = a.coords.slice();
    if (r.length && (r[0][0] !== r.at(-1)[0] || r[0][1] !== r.at(-1)[1])) r.push(r[0]);
    return {type: 'Feature', id: i, properties: {a: a.id, p: a.phase}, geometry: {type: 'Polygon', coordinates: [r]}};
  })});
  setStates('all', 'hot', new Set()); setStates('all', 'live', new Set());
  setStates('all', 'off', idsOf([l]));
  markers.forEach(m => m.remove());
  markers = D.areas.map(a => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'mk-l'; el.textContent = el.dataset.a = a.id; el.style.setProperty('--c', phc(a.phase));
    el.setAttribute('aria-label', `Area ${a.id}, ${a.group}: show its notices`);
    el.addEventListener('click', e => { e.stopPropagation(); showNotices(a.id); });
    el.addEventListener('pointerenter', () => hotArea(a.id)); el.addEventListener('pointerleave', () => hotArea(null));
    const m = new maplibregl.Marker({element: el}).setLngLat(centroid(a.coords)).addTo(map);
    m._a = a.id;
    return m;
  });
  const pe = document.createElement('div'); pe.className = 'mk-pad'; pe.title = l.pad;
  const pm = new maplibregl.Marker({element: pe}).setLngLat(l.pad_ll).addTo(map); pm._pad = true;
  markers.push(pm);
  launchMapStates();
  frameLaunch(!map.getContainer().classList.contains('ready'));
  setTimeout(declutter, reduce ? 0 : 1200);
}
function launchMapStates() {
  if (!D || !mapReady) return;
  const day = lettersOnDay(P.day), on = new Set(), dd = new Set();
  D.areas.forEach((a, i) => {
    if (!day.has(a.id)) return;
    dd.add(i);
    if (P.t == null ? inForceHours(a.id, P.day) > 0 : onAt(a.id, P.t)) on.add(i);
  });
  setStates('sel', 'day', dd); setStates('sel', 'on', on);
  markers.forEach(m => { if (!m._pad) m.getElement().classList.toggle('off', !on.has(D.areas.findIndex(a => a.id === m._a))); });
  if (P.t == null) declutter();  // a new day: its letters get first pick of the spots
  liveMarks();
}
function liveMarks() {
  if (!D) return;
  const day = lettersOnDay(P.day);
  $$('[data-live]').forEach(el => {
    const k = el.dataset.live, a = areaOf(k), on = P.t != null && onAt(k, P.t), ih = inForceHours(k, P.day);
    el.classList.toggle('on', on);
    const counted = a.counts_as_hazard || a.return;
    el.textContent = P.t == null ? (!counted ? '' : ih ? hrs(ih) + ' h' : day.has(k) ? 'not used' : 'other day') : on ? 'in force' : day.has(k) ? 'not now' : 'other day';
  });
  $$('[data-st]').forEach(el => { const n = D.notams.find(x => x.id === el.dataset.st); if (!n) return; const [c, s] = noticeStatus(n); el.className = 'st ' + c; el.textContent = s; });
}

// ---------- Dock: season replay or one launch's day ----------
const scrub = $('#scrub'), playB = $('#play');
let R0 = 0, R1 = 1, playing = false, raf = 0, last = 0, seasonT = null;
const pos = T0 => ((T0 - R0) / (R1 - R0) * 100).toFixed(3) + '%';
function seasonRange() {
  if (S.month) { const [y, m] = S.month.split('-').map(Number); return [Date.UTC(y, m - 1, 1), Date.UTC(y, m, 1)]; }
  const a = new Date(L[0]._t), b = new Date(L.at(-1)._t);
  return [Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1), Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 1)];
}
function seasonDock() {
  if (cur) return;
  dock.classList.remove('l'); $('#lo').hidden = true;
  [R0, R1] = seasonRange();
  $('#chapters').hidden = true; $('#lanes').innerHTML = '';
  $('#ticks').innerHTML = shown.map(l => `<i data-i="${l.id}" style="left:${pos(l._t)}"></i>`).join('');
  if (S.month) {
    const [y, m] = S.month.split('-').map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    $('#axis').innerHTML = [1, 8, 15, 22, 29].filter(d => d <= n).map(d => `<span style="left:${pos(Date.UTC(y, m - 1, d))}">${d} ${MON3(S.month)}</span>`).join('');
  } else {
    // Every month while they fit, else every other one; the year only where there is room for it
    const gap = ($('#axis').clientWidth || 600) / MKEYS.length;
    $('#axis').innerHTML = MKEYS.map((k, i) => { const [y, m] = k.split('-').map(Number); return gap < 30 && i % 2 ? '' : `<button type="button" data-m="${k}" tabindex="-1" style="left:${pos(Date.UTC(y, m - 1, 15))}" aria-label="Show ${mname(k)}">${MON3(k)}${m === 1 && gap >= 56 ? `<span class="yr"> ${y}</span>` : ''}</button>`; }).join('');
  }
  $('#legend').innerHTML = `<span style="--c:${C.acc}"><i></i>${term('hazard', 'Hazard areas')}<span>· darker where launches reuse them</span></span><span style="--c:${C.live}"><i></i>Launching now</span><span style="--c:${C.ink}"><i class="dot"></i>Launch site</span><span style="--c:${C.acc}"><i class="bar"></i>Liftoff</span>`;
  seasonT = null;
  scrub.value = 1000;
  seasonClock();
  if (mapReady) setStates('all', 'live', new Set());
}
function seasonClock() {
  const hs = heroSet(), ls = seasonT == null ? hs : hs.filter(l => l._t <= seasonT), h = sumH(ls);
  if (seasonT == null) {
    $('#clock-a').textContent = S.month ? mname(S.month) : `${MON3(MKEYS[0])} ${MKEYS[0].slice(0, 4)} – ${MON3(MKEYS.at(-1))} ${MKEYS.at(-1).slice(0, 4)}`;
    $('#clock-b').textContent = S.month ? 'Replay this month' : 'Replay every launch';
  } else {
    $('#clock-a').textContent = fD(seasonT);
    $('#clock-b').textContent = `${pl(ls.length, hs[0]?._us ? 'US launch' : 'launch', hs[0]?._us ? 'US launches' : 'launches')} · ${big(h)} h so far`;
  }
  scrub.setAttribute('aria-valuetext', $('#clock-a').textContent);
}
const LIVE0 = .5 * DAY, LIVE1 = 4.5 * DAY;  // how long a launch glows in the replay; at 15 s a season, ~0.2 s on screen
function seasonAt(T0) {
  seasonT = T0;
  if (mapReady) {
    const past = new Set(shown.filter(l => l._t <= T0 + LIVE0).map(l => l.id)), live = shown.filter(l => l._t <= T0 + LIVE0 && l._t > T0 - LIVE1);
    setStates('all', 'off', new Set(areas.features.filter(f => !past.has(f.properties.l)).map(f => f.id)));
    setStates('all', 'live', idsOf(live));
    const lv = new Set(live.map(l => l.id));
    $$('#ticks i').forEach(i => { i.classList.toggle('fut', !past.has(i.dataset.i)); i.classList.toggle('now', lv.has(i.dataset.i)); });
  }
  seasonClock();
}
function seasonEnd() { seasonT = null; scrub.value = 1000; $$('#ticks i').forEach(i => i.classList.remove('fut', 'now')); if (mapReady) { setStates('all', 'live', new Set()); seasonMap(); } seasonClock(); }

function launchRange() {
  const sl = D.notams.flatMap(n => n.slots.filter(s => s.day === P.day)), on = sl.filter(s => s.in_force).map(s => s.in_force.map(t));
  let a = Math.min(...(on.length ? on.map(x => x[0]) : sl.map(s => t(s.start)))), b = Math.max(...(on.length ? on.map(x => x[1]) : sl.map(s => t(s.end))));
  if (!isFinite(a)) { const d = D.days.find(x => x.day === P.day); a = t(d?.opens) || cur._t; b = a + 3 * HOUR; }
  if (P.day === 0) { a = Math.min(a, cur._t); b = Math.max(b, cur._t); }
  const padT = Math.max(10 * 60e3, (b - a) * .06);
  return [a - padT, b + padT];
}
function launchDock() {
  if (!cur) return;
  dock.classList.add('l');
  [R0, R1] = launchRange();
  const ch = $('#chapters');
  ch.hidden = false;
  ch.innerHTML = D.days.map(d => { const [cls, lab] = outOf(d); return `<button type="button" data-d="${d.day}" aria-pressed="${d.day === P.day}" style="--c:${OUTC[cls]}"><i></i>${fDay(dayDate(d))} ${fHM(dayDate(d))} · ${lab}</button>`; }).join('');
  // One lane per area with a slot this day: hatched where planned, solid where in force. The areas the map frames come first.
  const mine = k => !!areaOf(k).return === retDay(), day = [...lettersOnDay(P.day)].sort((a, b) => mine(b) - mine(a) || a - b);
  $('#lanes').innerHTML = day.map(k => {
    const a = areaOf(k), ns = D.notams.filter(n => (n.areas || []).includes(k) && !n.duplicate_of);
    const plan = ns.flatMap(n => n.slots.filter(s => s.day === P.day).map(s => [t(s.start), t(s.end)]));
    const on = ns.flatMap(n => n.slots.filter(s => s.day === P.day && s.in_force).map(s => s.in_force.map(t)));
    const bar = ([x, y], c) => { x = Math.max(x, R0); y = Math.min(y, R1); return y <= x ? '' : `<i class="${c}" style="left:${pos(x)};width:${((y - x) / (R1 - R0) * 100).toFixed(3)}%"></i>`; };
    return `<div class="lane" data-a="${k}" style="--c:${phc(a.phase)}"><b>${k}</b>${plan.map(p => bar(p, 'pl')).join('')}${on.map(p => bar(p, '')).join('')}</div>`;
  }).join('');
  $('#ticks').innerHTML = '';
  $('#lo').hidden = !(P.day === 0 && cur._t >= R0 && cur._t <= R1);
  $('#lo').style.setProperty('--f', (cur._t - R0) / (R1 - R0));
  const W = $('#axis').clientWidth || 600, sp2 = R1 - R0, px = x => (x - R0) / sp2 * W;
  const st = [30 * 60e3, HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY].find(x => sp2 / x <= Math.max(2, W / 72)) || 4 * DAY;
  // The liftoff label sits right of its line, or left of it near the end; ticks under it are dropped
  const lo = P.day === 0 ? px(cur._t) : null, left = lo > W - 110, free = x => lo == null || (left ? x < lo - 130 || x > lo + 26 : x < lo - 26 || x > lo + 130);
  const ax = [];
  for (let x = Math.ceil(R0 / st) * st; x < R1; x += st) if (free(px(x))) ax.push(`<span style="left:${pos(x)}">${st >= DAY ? fDay(x) : sp2 > DAY && fHM(x) === '00:00' ? fDay(x) : fHM(x)}</span>`);
  if (P.day === 0) ax.push(`<span class="lo-l${left ? ' left' : ''}" style="left:${pos(cur._t)}">Liftoff ${fHM(cur._t)}</span>`);
  $('#axis').innerHTML = ax.join('');
  const gs = new Map(D.areas.filter(a => day.includes(a.id)).map(a => [a.group, a.phase]));
  $('#legend').innerHTML = [...gs].map(([g, p]) => `<span style="--c:${phc(p)}"><i></i>${term('g-' + g)}</span>`).join('') +
    `<span style="--c:${C.mut}"><i class="pl"></i>${term('planned')}</span>`;
  scrub.value = P.t == null ? (P.day === 0 ? (cur._t - R0) / (R1 - R0) * 1000 : 0) : (P.t - R0) / (R1 - R0) * 1000;
  launchClock();
}
function launchClock() {
  const d = D.days.find(x => x.day === P.day);
  if (P.t == null) {
    $('#clock-a').textContent = `Day ${signed(P.day)} · ${fDay(dayDate(d))}`;
    $('#clock-b').textContent = 'Replay this day';
  } else {
    const rel = P.t - cur._t, m = Math.round(Math.abs(rel) / 60e3);
    $('#clock-a').textContent = `${fHM(P.t)} UTC`;
    $('#clock-b').textContent = `T${rel < 0 ? '−' : '+'}${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} · ${local(P.t, cur.site).replace(/ in .+$/, ' local')}`;
  }
  scrub.setAttribute('aria-valuetext', $('#clock-a').textContent + ', ' + $('#clock-b').textContent);
}
function launchAt(T0) { P.t = T0; launchMapStates(); launchClock(); }

$('#chapters').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setDay(+b.dataset.d); });
$('#lanes').addEventListener('pointerover', e => hotArea(e.target.closest('.lane')?.dataset.a || null));
$('#lanes').addEventListener('pointerleave', () => hotArea(null));
$('#axis').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (b) { S.month = b.dataset.m; apply(); } });
scrub.addEventListener('input', () => {
  stop();
  const T0 = R0 + scrub.value / 1000 * (R1 - R0);
  if (cur) launchAt(T0);
  else if (+scrub.value >= 1000) seasonEnd();
  else seasonAt(T0);
});
// Replay lengths in ms: a launch's window, a month, the whole season
const PLAY_MS = {launch: 10e3, month: 6e3, season: 15e3};
let playPos = 0;  // playhead in slider units, kept unrounded because the slider only holds whole steps
function frame(now) {
  const dt = Math.min(250, now - last), v = playPos = playPos + dt / (cur ? PLAY_MS.launch : S.month ? PLAY_MS.month : PLAY_MS.season) * 1000;
  last = now;
  if (v >= 1000) {
    scrub.value = 1000;
    if (cur) { P.t = null; launchMapStates(); launchClock(); } else seasonEnd();
    return stop();
  }
  scrub.value = v;
  const T0 = R0 + v / 1000 * (R1 - R0);
  cur ? launchAt(T0) : seasonAt(T0);
  raf = requestAnimationFrame(frame);
}
function play() {
  if (playing) return stop();
  if (+scrub.value >= 999 || (cur && P.t == null)) scrub.value = 0;
  playPos = +scrub.value;
  playing = true; playB.classList.add('on'); playB.setAttribute('aria-label', 'Pause');
  last = performance.now(); raf = requestAnimationFrame(frame);
}
function stop() { playing = false; cancelAnimationFrame(raf); playB.classList.remove('on'); playB.setAttribute('aria-label', 'Play'); }
playB.addEventListener('click', play);

// ---------- Panel: hide it on wide screens; on phones it is a sheet that snaps to a peek, half the screen, or nearly all of it ----------
function toggleShut(force) {
  const shut = force ?? !panel.classList.contains('shut');
  panel.classList.toggle('shut', shut);
  document.body.classList.toggle('panel-shut', shut);
  $('#nub').setAttribute('aria-expanded', !shut);
  $('#nub').setAttribute('aria-label', shut ? 'Show the panel' : 'Hide the panel');
  if (mapReady) setTimeout(refit, reduce ? 0 : 340);
}
$('#nub').addEventListener('click', () => toggleShut());
function snap(to) {
  panel.dataset.snap = to;
  $('#grab').setAttribute('aria-label', to === 'full' ? 'Show the map' : 'Resize the panel');
  panel.style.height = '';
  dock.hidden = to === 'full';
  if (mapReady) setTimeout(refit, reduce ? 0 : 340);
}
{
  const grab = $('#grab');
  let y0 = 0, h0 = 0, moved = false;
  grab.addEventListener('pointerdown', e => { y0 = e.clientY; h0 = panel.offsetHeight; moved = false; grab.setPointerCapture(e.pointerId); panel.classList.add('dragging'); });
  grab.addEventListener('pointermove', e => {
    if (!grab.hasPointerCapture(e.pointerId)) return;
    if (Math.abs(e.clientY - y0) > 6) moved = true;
    if (moved) panel.style.height = Math.max(96, Math.min(innerHeight - 64, h0 + y0 - e.clientY)) + 'px';
  });
  grab.addEventListener('pointerup', e => {
    panel.classList.remove('dragging');
    if (!moved) return snap(panel.dataset.snap === 'half' ? 'full' : 'half');
    const h = panel.offsetHeight, H = innerHeight;
    snap(h < H * .3 ? 'peek' : h < H * .72 ? 'half' : 'full');
  });
  grab.addEventListener('click', e => { if (e.detail === 0) snap(panel.dataset.snap === 'half' ? 'full' : 'half'); });  // Enter or Space
  grab.addEventListener('keydown', e => { if (e.key === 'ArrowUp') snap(panel.dataset.snap === 'peek' ? 'half' : 'full'); if (e.key === 'ArrowDown') snap(panel.dataset.snap === 'full' ? 'half' : 'peek'); });
}
$('#zin').addEventListener('click', () => map?.zoomIn());
$('#zout').addEventListener('click', () => map?.zoomOut());
$('#home').addEventListener('click', () => refit());
const refit = instant => { if (!mapReady) return; cur ? fitLaunch(instant) : fitSeason(instant); };
function setGlobe(on) {
  globe = on;
  $('#globe').setAttribute('aria-pressed', on);
  $('#globe').setAttribute('aria-label', on ? 'Show as a flat map' : 'Show as a globe');
  map?.setProjection({type: on ? 'globe' : 'mercator'});
}
$('#globe').addEventListener('click', () => { autoFlat = false; setGlobe(!globe); refit(); });

addEventListener('keydown', e => {
  const tag = e.target.tagName, typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (e.key === '/' && !typing) { e.preventDefault(); if (cur) go(null); toggleShut(false); $('#q').focus(); }
  else if (e.key === 'Escape' && !e.defaultPrevented) { if (typing && e.target.id === 'q' && S.q) return; if (cur) go(null); }
  else if (!typing && cur && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('.tabs, .maplibregl-canvas, #scrub')) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); }
  else if (!typing && e.key === ' ' && (e.target === document.body || e.target.classList?.contains('maplibregl-canvas'))) { e.preventDefault(); play(); }
});

function go(id) { location.hash = id ? '#' + id : filterHash() || '#'; }
const readS = p => ({q: p.get('q') || '', country: p.get('country') === 'all' ? '' : p.get('country') || US, site: p.get('site') || '', month: p.get('month') || '', sort: ORDER[p.get('sort')] ? p.get('sort') : 'new'});
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h && !h.startsWith('?') && byId.has(h)) return openLaunch(h);
  const nS = readS(new URLSearchParams(h.startsWith('?') ? h.slice(1) : ''));
  const changed = Object.keys(nS).some(k => nS[k] !== S[k]);
  Object.assign(S, nS); $('#q').value = S.q;
  if (cur) closeLaunch();
  if (changed) apply();
}
addEventListener('hashchange', route);
phone.addEventListener('change', () => { dock.hidden = false; panel.style.height = ''; refit(true); });

// A launch opened from a link gets the cards' small flat map as its stand-in, its areas framed where the map will draw them
function launchSkel() {
  const p = padding(), w = innerWidth - p.left - p.right, h = innerHeight - p.top - p.bottom;
  if (w < 80 || h < 80) return null;
  const el = document.createElement('div');
  el.className = 'thumb skel';
  el.innerHTML = T.svg(framed().map(a => ({r: a.coords, c: a.phase})), cur.pad_ll, {w, h, pf: .12, margin: [p.top, p.right, p.bottom, p.left]});
  $('#map').append(el);
  return el;
}

// First paint: the panel is live before the map. The season view draws a stand-in globe until MapLibre has painted.
const h0 = decodeURIComponent(location.hash.slice(1));
if (h0.startsWith('?')) { Object.assign(S, readS(new URLSearchParams(h0.slice(1)))); $('#q').value = S.q; }
apply({fit: false});
booted = true;
if (byId.has(h0)) await openLaunch(h0);
const skel = cur ? launchSkel() : !filtered() ? skeleton($('#map'), {world, areas, ...overview()}) : null;
$('#globe-ph').hidden = !!skel || !!cur;
try { await makeMap(); } catch (e) { $('#clock-b').textContent = 'The map could not load: ' + e.message; }
