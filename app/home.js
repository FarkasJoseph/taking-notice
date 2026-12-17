// Landing page: a globe of every hazard area, the headline numbers, four stories, and a finder of launch cards.
// Every card and story opens that launch on the map page (map.html#<id>), the one launch view.
import {$, esc, getJSON, fD, fDL, fDay, t, num, hrs, pl, signed, median, SITE, MONTHS, monthKey, US, cshort, who} from '../common.js';
import {loadData, span, stories, parseQ, textOK, dayHits, emptyHTML, term, initTips, initMenu, thumbs, reduce, vehicle, css} from './shared.js';
import {baseStyle, skeleton, reveal, siteMarkers, mapLib} from './globe.js';

// Old links: index.html#<launch id> opened a launch here, and index.html#find?site=… held the finder's filters
const h0 = decodeURIComponent(location.hash.slice(1));
if (/^\d{4}-\d{2}-\d{2}-/.test(h0)) location.replace('map.html#' + h0);
initMenu();
initTips();

let data;
try { data = await loadData(); } catch (e) {
  $('#heroLead').textContent = `The data did not load (${e.message}). Serve the site folder over http and reload.`;
  throw e;
}
const {meta, areas, world, L, usL, countries: COUNTRIES, middle, byId, cname} = data;
const sum = (ls, k) => ls.reduce((a, l) => a + (l[k] || 0), 0);
const launchLink = id => 'map.html#' + encodeURIComponent(id);

// ---------- Hero, from the data: US launches and FAA hours only ----------
const sp = span(meta, usL);
const my = ms => MONTHS[new Date(ms).getUTCMonth()].slice(0, 3) + ' ' + new Date(ms).getUTCFullYear();
$('#span').textContent = `US rocket launches · ${my(sp.first)} to ${my(sp.last)}`;
$('#heroLead').innerHTML = `Across <b>${usL.length}</b> launches, the FAA ${term('faa', 'closed or reserved airspace')} for`;
$('#heroN').textContent = num(sum(usL, 'hours_faa'));
const lead = median(usL.map(l => l.first_faa_notice_hours_before).filter(x => x != null));
$('#stats').innerHTML = [
  [`${num(sum(usL, 'hours_tfr'))} h`, `of it under a ${term('tfr', 'flight ban (TFR)')}`],
  [num(usL.reduce((a, l) => a + l._feats.length, 0)), term('hazard', 'hazard areas')],
  [`${(lead / 24).toFixed(1)} days`, `median ${term('lead', 'warning')} before liftoff`],
].map(([v, c]) => `<li><b>${v}</b><span>${c}</span></li>`).join('');
// The launches from other countries, under the hero
const abroad = COUNTRIES.filter(c => c !== US);
$('#also').innerHTML = abroad.length ? `Also here: ${pl(L.length - usL.length, 'launch', 'launches')} from ${pl(abroad.length, 'other country', 'other countries')} ` +
  `(${abroad.map(c => `<a href="?country=${encodeURIComponent(c)}#launches" data-country="${esc(c)}">${esc(c)}</a> ${L.filter(l => l.country === c).length}`).join(', ')}), ` +
  `with hours from every country's notices. They are not in the FAA figures above.` : '';
$('#also').hidden = !abroad.length;

// ---------- Stories ----------
const T = thumbs(world);
const pickSvg = (l, shapes) => T.svg(shapes, l.pad_ll, {w: 320, h: 200, pf: .3, min: 4});
const picks = stories({...data, L: usL});
$('#picks').innerHTML = picks.map(p => `<a class="pick" href="${launchLink(p.l.id)}">` +
  `<div class="thumb">${pickSvg(p.l, p.l._feats.map(f => ({r: f.geometry.coordinates[0], c: f.properties.p})))}<span class="site-tag">${esc(SITE[p.l.site])}</span></div>` +
  `<div class="pb"><span class="fact">${p.n}<small>${p.u}</small></span><span class="what">${p.what}</span><span class="who"><span><b>${esc(p.l.mission)}</b> · ${fD(p.l._t)}</span><span class="go" aria-hidden="true">→</span></span></div></a>`).join('');
// A return story shows the areas that closed for the craft's way back, which only the launch's own file has
picks.forEach((p, i) => p.ret && getJSON(`data/launch/${p.l.id}.json`).then(D => {
  const on = new Set(D.notams.filter(n => n.kept_as === 'return' && n.in_force_hours).flatMap(n => n.areas));
  $('svg', $('#picks').children[i]).outerHTML = pickSvg(p.l, D.areas.filter(a => on.has(a.id)).map(a => ({r: a.coords, c: a.phase})));
}));

// ---------- Finder ----------
// Each facet counts launches under every other active filter, so a count never promises what a click can't deliver.
// The country is a scope rather than a filter: the page opens on US launches, '' means every country
const S = {q: '', country: US, site: '', month: '', tfr: false, scrub: false, foreign: false, sort: 'new', spot: null};
const inScope = l => !S.country || l.country === S.country;
const TOGS = [
  {k: 'tfr', l: 'Had a flight ban', c: 'var(--tfr)', term: 'tfr', f: l => l.hours_tfr > 0},
  {k: 'scrub', l: 'Had a scrub', c: 'var(--ink)', term: 'scrub', f: l => l._scrub > 0},
  {k: 'foreign', l: 'Had foreign notices', c: 'var(--foreign)', term: 'foreign', f: l => l._foreign.length > 0},
];
let Q = parseQ('');
const others = (l, skip) => (skip === 'country' || !S.country || l.country === S.country) && (skip === 'site' || !S.site || l.site === S.site) && (skip === 'month' || !S.month || monthKey(l.time) === S.month) &&
  TOGS.every(g => !S[g.k] || g.f(l)) && (!S.spot || S.spot.ids.has(l.id));
const passes = (l, skip) => others(l, skip) && textOK(Q, l);
const ORDER = {new: (a, b) => b._t - a._t, old: (a, b) => a._t - b._t, long: (a, b) => b._h - a._h || b._t - a._t};
// US sites first, then by country, busiest first within each
const siteKeys = Object.keys(meta.sites).filter(s => L.some(l => l.site === s))
  .sort((a, b) => COUNTRIES.indexOf(meta.site_country[a]) - COUNTRIES.indexOf(meta.site_country[b]) || L.filter(l => l.site === b).length - L.filter(l => l.site === a).length);
const monthKeys = [...new Set(L.map(l => monthKey(l.time)))].sort();
const near = l => { const n = l._feats.filter(f => !/far|disposal/.test(f.properties.p)); return n.length ? n : l._feats; };
let shown = L.slice(), globe = null, maxH = 1;  // the longest launch in scope, for the bars

function facets() {
  const n = s => L.filter(l => l.site === s && passes(l, 'site')).length;
  $('#countries').innerHTML = [...COUNTRIES, ''].map(c => `<option value="${esc(c)}"${S.country === c ? ' selected' : ''}>${c ? esc(c) : 'All countries'} · ` +
    `${L.filter(l => (!c || l.country === c) && passes(l, 'country')).length}</option>`).join('');
  $('#sites').innerHTML = `<button type="button" class="site all" data-site="" aria-pressed="${!S.site}"><span><b>All sites</b><small>${L.filter(l => passes(l, 'site')).length} launches</small></span></button>` +
    siteKeys.filter(s => !S.country || meta.site_country[s] === S.country).map(s => { const k = n(s); return `<button type="button" class="site" data-site="${s}" aria-pressed="${S.site === s}" ${k || S.site === s ? '' : 'disabled'}>${T.site(meta.sites[s], meta.site_country[s])}<span><b>${esc(SITE[s])}</b><small>${pl(k, 'launch', 'launches')}</small></span></button>`; }).join('');
  const mc = Object.fromEntries(monthKeys.map(m => [m, L.filter(l => monthKey(l.time) === m && passes(l, 'month')).length])), top = Math.max(1, ...Object.values(mc));
  $('#months').innerHTML = monthKeys.map((m, i) => {
    const name = `${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}: ${pl(mc[m], 'launch', 'launches')}`;
    return `<button type="button" class="mo" data-month="${m}" aria-pressed="${S.month === m}" ${mc[m] || S.month === m ? '' : 'disabled'} aria-label="${name}" data-tip="${name}">` +
      `<span class="n">${mc[m]}</span><i style="height:${Math.round(3 + 31 * mc[m] / top)}px"></i><span class="m">${MONTHS[+m.slice(5) - 1].slice(0, 3)}</span><span class="y">${i === 0 || m.endsWith('-01') ? m.slice(0, 4) : ''}</span></button>`;
  }).join('');
  $('#togs').innerHTML = TOGS.map(g => `<button type="button" class="tog" data-tog="${g.k}" aria-pressed="${S[g.k]}"><i style="--c:${g.c}"></i>${g.l} <small>${L.filter(l => passes(l) && g.f(l)).length}</small></button>`).join('');
  $('#sort').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S.sort));
}

const ARROW = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8M7 3l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function cardThumb(l) {
  if (l._thumb) return l._thumb;
  const n = near(l), far = l._feats.length - n.length;
  let farPill = '';
  if (far > 0) {
    // Point the pill's arrow roughly at the far areas
    const c = l._feats.filter(f => !n.includes(f)).flatMap(f => f.geometry.coordinates[0]);
    const lon = c.reduce((a, p) => a + p[0], 0) / c.length, lat = c.reduce((a, p) => a + p[1], 0) / c.length;
    const ang = Math.atan2(-(lat - l.pad_ll[1]), (lon - l.pad_ll[0]) * Math.cos(l.pad_ll[1] * Math.PI / 180)) * 180 / Math.PI;
    farPill = `<span class="far">+${pl(far, 'area', 'areas')} off map <span style="display:inline-flex;transform:rotate(${ang.toFixed(0)}deg)">${ARROW}</span></span>`;
  }
  return l._thumb = T.svg(n.map(f => f.geometry.coordinates[0]), l.pad_ll) + farPill;
}
function cardHTML(l, i, anim) {
  const tf = l._us ? l.hours_tfr / maxH * 100 : 0, rest = (l._us ? l.hours_faa - l.hours_tfr : l._h) / maxH * 100;
  const tags = [
    l.status !== 'Launch Successful' && `<span class="tag fail">${esc(l.status.replace('Launch ', ''))}</span>`,
    l._scrub && `<span class="tag scrub">Scrubbed${l._scrub > 1 ? ' ×' + l._scrub : ''}</span>`,
    l._us && l._foreign.length === l.centres.length && '<span class="tag">No FAA notice</span>',
    l._us && l._foreign.length && `<span class="tag for" data-tip="${esc('Notices from other countries: ' + l._foreign.map(cname).join(', '))}">Foreign: ${esc(cname(l._foreign[0]))}${l._foreign.length > 1 ? ` +${l._foreign.length - 1}` : ''}</span>`,
    ...(l._us ? [] : l.hours_by_country.map(([c, h]) => `<span class="tag ${c === l.country ? 'home' : 'for'}" data-tip="${esc(`Hours a notice from ${c === US ? 'the FAA' : c} was in force`)}">${esc(who(c))} ${hrs(h)} h</span>`)),
    ...dayHits(Q, l).map(([d, iso]) => `<span class="tag hit">Notices on ${fDay(t(iso))}, day ${signed(d)}</span>`),
  ].filter(Boolean).join('');
  return `<a class="card" href="${launchLink(l.id)}" style="--i:${Math.min(i, 16)}"${anim ? '' : ' data-still'} aria-label="${esc(l.mission)}, ${esc(l.country)}, ${fD(l._t)}, ${hrs(l._h)} ${l._us ? 'FAA hours' : 'hours under any notice'}">` +
    `<div class="thumb">${cardThumb(l)}<span class="site-tag">${esc(SITE[l.site] || l.site)} · ${esc(cshort(l.country))}</span></div>` +
    `<div class="cb"><p class="when"><span>${fD(l._t)}</span><span>${esc(vehicle(l.vehicle))}<span class="ctry"> · ${esc(cshort(l.country))}</span></span></p><h3>${esc(l.mission)}</h3>` +
    `<div class="hrs"><div class="hbar">${tf > 0 ? `<i class="t" style="width:${tf.toFixed(1)}%"></i>` : ''}${rest > .05 ? `<i class="${l._us ? 'r' : 'f'}" style="width:${rest.toFixed(1)}%"></i>` : ''}</div><b>${hrs(l._h)}<small>h</small></b></div>` +
    (tags ? `<div class="tags">${tags}</div>` : '') + '</div></a>';
}

function render(anim = true) {
  Q = parseQ(S.q);
  shown = L.filter(l => passes(l)).sort(ORDER[S.sort]);
  facets();
  const scope = L.filter(inScope);
  maxH = Math.max(...scope.map(l => l._h));
  const nA = shown.reduce((a, l) => a + l._feats.length, 0), filtered = shown.length < scope.length;
  $('#count').innerHTML = `<b>${shown.length}</b> ${filtered ? `of ${scope.length} launches` : 'launches'}${S.country ? ' from ' + (S.country === US ? 'the US' : esc(S.country)) : ''} · ${num(nA)} ${term('hazard', 'hazard areas')}` +
    (S.spot ? `<span class="chipx">${esc(S.spot.label)}<button type="button" data-unspot aria-label="Remove the spot filter">×</button></span>` : '') +
    (filtered ? '<button type="button" class="linkish" data-clear>Clear filters</button>' : '');
  if (!shown.length) $('#grid').innerHTML = emptyHTML(S.q, L, l => others(l));
  else {
    const byMonth = S.sort !== 'long';
    let out = '', cur = '', i = 0;
    for (const l of shown) {
      const m = monthKey(l.time);
      if (byMonth && m !== cur) { cur = m; out += `<h3 class="mon">${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)} <span>${pl(shown.filter(x => monthKey(x.time) === m).length, 'launch', 'launches')}</span></h3>`; }
      out += cardHTML(l, i++, anim);
    }
    $('#grid').innerHTML = out;
  }
  $('#kf').hidden = shown.every(l => l._us);
  globe?.show(new Set(shown.map(l => l.id)));
  writeURL();
}

function writeURL() {
  const p = new URLSearchParams();
  for (const k of ['q', 'site', 'month', 'sort']) if (S[k] && !(k === 'sort' && S[k] === 'new')) p.set(k, S[k]);
  if (S.country !== US) p.set('country', S.country || 'all');
  for (const g of TOGS) if (S[g.k]) p.set(g.k, 1);
  const hash = location.hash.startsWith('#find') ? '#launches' : location.hash;
  history.replaceState(history.state, '', location.pathname + (p.size ? '?' + p : '') + hash);
}
{
  const p = new URLSearchParams(h0.startsWith('find?') ? h0.slice(5) : location.search);
  for (const k of ['q', 'site', 'month', 'sort']) if (p.get(k)) S[k] = p.get(k);
  if (p.get('country')) S.country = p.get('country') === 'all' ? '' : p.get('country');
  if (!ORDER[S.sort]) S.sort = 'new';
  for (const g of TOGS) S[g.k] = p.has(g.k);
  $('#q').value = S.q;
}
const setQ = q => { S.q = $('#q').value = q; render(); };
const clearAll = () => { Object.assign(S, {q: '', site: '', month: '', tfr: false, scrub: false, foreign: false, spot: null}); $('#q').value = ''; render(); };
$('#q').addEventListener('input', e => { S.q = e.target.value; render(false); });
$('#launches').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  let focus = null;
  if ('site' in b.dataset) { S.site = b.dataset.site; focus = `[data-site="${b.dataset.site}"]`; }
  else if (b.dataset.month) { S.month = S.month === b.dataset.month ? '' : b.dataset.month; focus = `[data-month="${b.dataset.month}"]`; }
  else if (b.dataset.tog) { S[b.dataset.tog] = !S[b.dataset.tog]; focus = `[data-tog="${b.dataset.tog}"]`; }
  else if (b.dataset.v) S.sort = b.dataset.v;
  else return;
  render();
  if (focus) $('#launches ' + focus)?.focus();  // the facets were rebuilt
});
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.matches('[data-clear]')) clearAll();
  else if (b.matches('[data-unspot]')) { S.spot = null; render(); }
  else if (b.matches('[data-q]')) { setQ(b.dataset.q); $('#q').focus(); }
  else if (b.matches('[data-clear-others]')) { Object.assign(S, {site: '', month: '', tfr: false, scrub: false, foreign: false, spot: null}); render(); }
});
$('#countries').addEventListener('change', e => { setCountry(e.target.value); render(); });
// A country keeps only its own sites, and turns the globe to it
function setCountry(c) {
  S.country = c;
  if (c && S.site && meta.site_country[S.site] !== c) S.site = '';
  globe?.fly(c);
}
$('#also').addEventListener('click', e => {
  const a = e.target.closest('[data-country]');
  if (!a) return;
  e.preventDefault(); setCountry(a.dataset.country); render();
  $('#launches').scrollIntoView({behavior: reduce ? 'auto' : 'smooth'});
});
render();
// The browser jumps to #launches before the finder is filled in, so land there again once it is
if (h0 === 'launches' || h0.startsWith('find')) $('#launches').scrollIntoView();

// ---------- Globe ----------
const wrap = $('#globeWrap'), el = $('#globe'), spot = $('#spot'), gtip = $('#gtip');
const coarse = matchMedia('(pointer: coarse)').matches;
if (coarse) $('#globeHint').textContent = 'Two fingers to turn · tap an area for its launches';
const narrow = () => el.clientWidth < 600;
const HOME = () => S.country && S.country !== US ? middle(S.country) : narrow() ? [-88, 22] : [-80, 22];
const z0 = () => Math.log2(Math.min(el.clientWidth * 1.08, el.clientHeight) * .98 * Math.PI / 512);
const skel = skeleton(wrap, {world, areas, center: HOME(), zoom: z0()});
wrap.classList.add('drawn');
try { await mapLib(); globe = await makeGlobe(); } catch (e) { $('#globeHint').textContent = 'The globe could not load: ' + e.message; }

async function makeGlobe() {
  const S2 = k => ['boolean', ['feature-state', k], false];
  const acc = css('--accent'), accInk = css('--accent-ink');
  const map = new maplibregl.Map({container: el, center: HOME(), zoom: z0(), minZoom: z0() - .5, maxZoom: 6.5, attributionControl: false,
    scrollZoom: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false, cooperativeGestures: coarse,
    style: baseStyle(world, {a: {type: 'geojson', data: areas}}, [
      {id: 'a-fill', type: 'fill', source: 'a', paint: {'fill-color': acc, 'fill-opacity': ['case', S2('off'), 0, S2('hot'), .55, .16]}},
      {id: 'a-line', type: 'line', source: 'a', paint: {'line-color': accInk, 'line-width': ['case', S2('hot'), 2.2, .8], 'line-opacity': ['case', S2('off'), 0, S2('hot'), 1, .65]}},
    ])});
  map.touchZoomRotate.disableRotation();
  await new Promise(r => map.on('load', r));
  const cur = {}, byL = new Map();
  const set = (key, ids) => {
    const was = cur[key] || new Set();
    for (const id of was) if (!ids.has(id)) map.setFeatureState({source: 'a', id}, {[key]: false});
    for (const id of ids) if (!was.has(id)) map.setFeatureState({source: 'a', id}, {[key]: true});
    cur[key] = new Set(ids);
  };
  for (const f of areas.features) { if (!byL.has(f.properties.l)) byL.set(f.properties.l, []); byL.get(f.properties.l).push(f.id); }
  let off = new Set();
  const sites = siteMarkers(map, siteKeys.map(s => ({key: s, ll: meta.sites[s], label: SITE[s], n: L.filter(l => l.site === s).length})), s => {
    stop(); if (S.country && meta.site_country[s] !== S.country) S.country = meta.site_country[s];
    S.site = s; render(); $('#launches').scrollIntoView({behavior: reduce ? 'auto' : 'smooth'});
  });
  sites.show(true);

  // A slow sway between the Pacific and the mid-Atlantic until someone touches the globe; paused while scrolled away
  let spin = false, touched = false, dir = 1, visible = true;
  const go = () => {
    if (!spin || !visible) return;
    const c = map.getCenter(), h = HOME()[0], to = dir > 0 ? h + (narrow() ? 48 : 50) : h - (narrow() ? 22 : 38);
    map.easeTo({center: [to, c.lat], duration: Math.abs(to - c.lng) / 4.5 * 1000, easing: x => x < .5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2});
  };
  // Start the next leg outside moveend: easing from inside it trips MapLibre's own cleanup
  map.on('moveend', () => { if (spin && visible) { dir = -dir; setTimeout(go, 80); } });
  const stop = () => { touched = true; if (spin) { spin = false; map.stop(); } $('#globeHint').style.opacity = 0; };
  for (const ev of ['mousedown', 'touchstart', 'dragstart']) map.on(ev, stop);
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (!spin) return; if (visible) go(); else map.stop(); }).observe(el);
  reveal(map, skel).then(() => { if (!touched && !reduce) { spin = true; setTimeout(go, 600); } });

  const ids = point => [...new Set(map.queryRenderedFeatures(point, {layers: ['a-fill']}).filter(f => !off.has(f.id)).map(f => f.properties.l))];
  const place = (box, {x, y}) => {
    box.style.left = Math.max(8, Math.min(x + 16, wrap.clientWidth - box.offsetWidth - 8)) + 'px';
    box.style.top = Math.max(8, Math.min(y + 16, wrap.clientHeight - box.offsetHeight - 8)) + 'px';
  };
  if (matchMedia('(hover: hover)').matches) map.on('mousemove', e => {
    const ls = ids(e.point);
    map.getCanvas().style.cursor = ls.length ? 'pointer' : '';
    set('hot', new Set(ls.length ? byL.get(ls[0]) : []));
    if (!ls.length) { gtip.hidden = true; return; }
    const sorted = ls.map(id => byId.get(id)).sort((a, b) => b._t - a._t);
    gtip.innerHTML = `<b>${esc(sorted[0].mission)}</b><span>${fD(sorted[0]._t)}${sorted.length > 1 ? ` and ${pl(sorted.length - 1, 'more launch', 'more launches')} here` : ''}</span>`;
    gtip.hidden = false; place(gtip, e.point);
  });
  map.getCanvas().addEventListener('mouseleave', () => { set('hot', new Set()); gtip.hidden = true; });
  map.on('click', e => {
    gtip.hidden = true;
    const ls = ids(e.point).map(id => byId.get(id)).sort((a, b) => b._t - a._t);
    if (!ls.length) { spot.hidden = true; return; }
    spot.innerHTML = `<button type="button" class="x" aria-label="Close">×</button><h3>${pl(ls.length, 'launch', 'launches')} closed this spot</h3><ul>` +
      ls.slice(0, 6).map(l => `<li><a href="${launchLink(l.id)}">${esc(l.mission)}<span>${fDay(l._t)} ${new Date(l._t).getUTCFullYear()}</span></a></li>`).join('') + '</ul>' +
      (ls.length > 1 ? `<button type="button" class="btn primary sm" data-spot>Show ${ls.length === 2 ? 'both' : 'all ' + ls.length} below</button>` : '');
    spot._ids = [...new Set(map.queryRenderedFeatures(e.point, {layers: ['a-fill']}).map(f => f.properties.l))]; spot.hidden = false; place(spot, e.point);
    spot.querySelector('a')?.focus({preventScroll: true});
  });
  spot.addEventListener('click', e => {
    if (e.target.closest('.x')) spot.hidden = true;
    if (e.target.closest('[data-spot]')) {
      S.spot = {ids: new Set(spot._ids), label: `${spot._ids.length} launches at one spot`};
      spot.hidden = true; render();
      $('#launches').scrollIntoView({behavior: reduce ? 'auto' : 'smooth'});
    }
  });
  $('#gIn').onclick = () => { stop(); map.easeTo({zoom: map.getZoom() + 1, duration: reduce ? 0 : 400}); };
  $('#gOut').onclick = () => { stop(); map.easeTo({zoom: map.getZoom() - 1, duration: reduce ? 0 : 400}); };
  $('#gHome').onclick = () => { stop(); map.flyTo({center: HOME(), zoom: z0(), duration: reduce ? 0 : 1200}); };
  return {
    show(on) { off = new Set(areas.features.filter(f => !on.has(f.properties.l)).map(f => f.id)); set('off', off); },
    fly() { stop(); map.flyTo({center: HOME(), zoom: z0(), duration: reduce ? 0 : 1200}); },
  };
}
globe?.show(new Set(shown.map(l => l.id)));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !spot.hidden) spot.hidden = true; });
