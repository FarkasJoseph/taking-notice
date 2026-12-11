// MapLibre pieces both pages share: the basemap style, a drawn stand-in globe for the first paint,
// and launch-site labels that move aside instead of overlapping.
import {esc} from '../common.js';
import {css} from './shared.js';

const line = c => ({type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: c}});
const GRAT = {type: 'FeatureCollection', features: []};
for (let x = -180; x < 180; x += 15) GRAT.features.push(line(Array.from({length: 33}, (_, i) => [x, -80 + i * 5])));
for (let y = -75; y <= 75; y += 15) GRAT.features.push(line(Array.from({length: 73}, (_, i) => [-180 + i * 5, y])));
const GRAT_COLOR = 'rgba(60,90,80,.09)';

// The pages load MapLibre with async so their data can arrive first; this waits for it
export const mapLib = () => window.maplibregl ? Promise.resolve() : new Promise((ok, no) => {
  const s = document.querySelector('script[src*="maplibre-gl"]');
  s.addEventListener('load', ok);
  s.addEventListener('error', () => no(new Error('the map library did not load')));
});

// No tiles and no glyph server: the basemap is assets/world.json and every label is an HTML marker
export function baseStyle(world, sources = {}, layers = []) {
  return {version: 8, projection: {type: 'globe'},
    sky: {'sky-color': css('--paper'), 'horizon-color': css('--paper-2'), 'fog-color': css('--paper'), 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, .6, 4, .35, 7, 0]},
    sources: {w: {type: 'geojson', data: world}, g: {type: 'geojson', data: GRAT}, ...sources},
    layers: [
      {id: 'bg', type: 'background', paint: {'background-color': css('--sea')}},
      {id: 'land', type: 'fill', source: 'w', paint: {'fill-color': css('--land')}},
      {id: 'grat', type: 'line', source: 'g', paint: {'line-color': GRAT_COLOR, 'line-width': .7}},
      {id: 'coast', type: 'line', source: 'w', paint: {'line-color': css('--coast'), 'line-width': .8}},
      ...layers]};
}

// MapLibre shows an empty disc until its worker has cut the GeoJSON into tiles. Until then we draw the same globe as an SVG:
// same centre, size and perspective, so the swap is a cross-fade rather than a jump.
// MapLibre's globe: radius worldSize / 2π, scaled by 1 / cos(centre latitude); camera 1.5 × the view height from the centre (36.87° field of view).
export function skeleton(host, {world, areas, center, zoom, padding = {}}) {
  const W = host.clientWidth, H = host.clientHeight, {top = 0, bottom = 0, left = 0, right = 0} = padding;
  const cx = left + (W - left - right) / 2, cy = top + (H - top - bottom) / 2, rad = Math.PI / 180, lat0 = center[1] * rad;
  const R = 512 * 2 ** zoom / (2 * Math.PI) / Math.cos(lat0), Dc = 1.5 * H;
  const zRim = R / (Dc + R), rim = Dc * R / Math.sqrt(Dc * Dc + 2 * Dc * R);
  const P = ([lon, lat]) => {
    const dl = (lon - center[0]) * rad, la = lat * rad;
    const x = Math.cos(la) * Math.sin(dl), y = Math.cos(lat0) * Math.sin(la) - Math.sin(lat0) * Math.cos(la) * Math.cos(dl);
    const z = Math.sin(lat0) * Math.sin(la) + Math.cos(lat0) * Math.cos(la) * Math.cos(dl);
    if (z < zRim) { const k = rim / (Math.hypot(x, y) || 1); return [cx + x * k, cy - y * k, 0]; }  // out of sight: pin it to the rim
    const s = Dc / (Dc + R - R * z);
    return [cx + R * x * s, cy - R * y * s, 1];
  };
  const f = v => v.toFixed(1);
  const ring = r => { const p = r.map(P); return p.some(q => q[2]) ? 'M' + p.map(q => f(q[0]) + ' ' + f(q[1])).join('L') + 'Z' : ''; };
  const lines = r => { let d = '', on = false; for (const q of r.map(P)) { if (q[2]) { d += (on ? 'L' : 'M') + f(q[0]) + ' ' + f(q[1]); on = true; } else on = false; } return d; };
  const polys = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const land = world.features.flatMap(w => polys(w.geometry).map(p => ring(p[0]))).join('');
  const glow = areas ? areas.features.map(a => ring(a.geometry.coordinates[0])).join('') : '';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'skel'); svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(rim)}" fill="${css('--sea')}"/>` +
    `<path d="${GRAT.features.map(g => lines(g.geometry.coordinates)).join('')}" fill="none" stroke="${GRAT_COLOR}" stroke-width=".7"/>` +
    `<path d="${land}" fill="${css('--land')}" stroke="${css('--coast')}" stroke-width=".8" stroke-linejoin="round"/>` +
    (glow ? `<path d="${glow}" fill="${css('--accent')}" fill-opacity=".16" stroke="${css('--accent')}" stroke-opacity=".6" stroke-width=".8"/>` : '');
  host.append(svg);
  return svg;
}

// Fade the map in over the stand-in once it has drawn everything (or after a few seconds, whatever happens)
export function reveal(map, skel) {
  return new Promise(done => {
    const go = () => {
      clearTimeout(timer);
      map.getContainer().classList.add('ready');
      if (skel) { skel.classList.add('gone'); setTimeout(() => skel.remove(), 700); }
      done();
    };
    const timer = setTimeout(go, 8000);
    map.once('idle', go);
  });
}

// One dot per launch site. Each label goes on the first side (in the site's order of preference) that clears the other dots and labels;
// a label with no free side is hidden. Sites come busiest first.
export function siteMarkers(map, sites, onClick) {
  const ms = sites.map(s => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'mk-site';
    b.innerHTML = `<i></i><span>${esc(s.label)}<small>${s.n}</small></span>`;
    b.setAttribute('aria-label', `${s.label}: show its ${s.n} launches`);
    b.addEventListener('click', e => { e.stopPropagation(); onClick(s.key); });
    const m = new maplibregl.Marker({element: b, opacityWhenCovered: '0'}).setLngLat(s.ll);
    m._pref = s.ll[0] < -95 ? ['l', 'b', 't', 'r'] : ['r', 't', 'b', 'l'];
    return m;
  });
  let shown = false;
  const place = () => {
    if (!shown) return;
    const boxes = ms.map(m => { const p = map.project(m.getLngLat()); return {x: p.x - 7, y: p.y - 7, w: 14, h: 14}; });
    // Labels stay inside the map's padding, so none slide under a panel or the tools
    const W = map.getContainer().clientWidth, H = map.getContainer().clientHeight, P = map.getPadding();
    const clash = a => a.x < P.left + 4 || a.y < P.top + 4 || a.x + a.w > W - P.right - 4 || a.y + a.h > H - P.bottom - 4 || boxes.some(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h);
    for (const m of ms) {
      const el = m.getElement(), s = el.querySelector('span'), w = s.offsetWidth, h = s.offsetHeight, p = map.project(m.getLngLat());
      const at = {r: [p.x + 12, p.y - h / 2], l: [p.x - 12 - w, p.y - h / 2], t: [p.x - w / 2, p.y - 12 - h], b: [p.x - w / 2, p.y + 12]};
      // No free side: just the dot until the map zooms in, except the busiest site (first), which keeps its label
      const side = m._pref.find(k => !clash({x: at[k][0], y: at[k][1], w, h})) || (m === ms[0] ? m._pref[0] : null);
      el.dataset.side = side || 'none';
      if (side) boxes.push({x: at[side][0], y: at[side][1], w, h});
    }
  };
  map.on('move', place);
  document.fonts.ready.then(place);  // label sizes change when the web font arrives
  return {
    show(on) { shown = on; ms.forEach(m => on ? m.addTo(map) : m.remove()); place(); },
    place,
  };
}
