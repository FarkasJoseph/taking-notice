// Helpers and label tables shared by the pages.
export const $ = (s, el = document) => el.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.json();
}

// Times arrive as UTC strings like "2025-11-09T08:39Z"; everything is shown in UTC unless local() says otherwise
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const t = s => s ? Date.parse(s) : NaN;
const p2 = n => String(n).padStart(2, '0');
const d = ms => new Date(ms);
export const fDay = ms => d(ms).getUTCDate() + ' ' + MON[d(ms).getUTCMonth()];
export const fD = ms => fDay(ms) + ' ' + d(ms).getUTCFullYear();
export const fDL = ms => d(ms).getUTCDate() + ' ' + MONTHS[d(ms).getUTCMonth()] + ' ' + d(ms).getUTCFullYear();
export const fHM = ms => p2(d(ms).getUTCHours()) + ':' + p2(d(ms).getUTCMinutes());
export const fDT = ms => fDay(ms) + ' ' + fHM(ms);
export const monthKey = s => s.slice(0, 7);
export const monthName = key => MONTHS[+key.slice(5, 7) - 1] + ' ' + key.slice(0, 4);

export const num = n => Math.round(n).toLocaleString('en-US');
export const hrs = h => (Math.round(h * 10) / 10).toFixed(1);
export const hm = h => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h` + (m % 60 ? ` ${m % 60} min` : ''); };
export const pl = (n, w, ws) => `${n} ${n === 1 ? w : (ws || w + 's')}`;
export const signed = n => n < 0 ? '−' + -n : String(n);
export const median = xs => { const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export const SITE = {Cape: 'Cape Canaveral', Vandenberg: 'Vandenberg', Starbase: 'Starbase', Wallops: 'Wallops', 'Van Horn': 'Van Horn', Kwajalein: 'Kwajalein',
  Jiuquan: 'Jiuquan', Taiyuan: 'Taiyuan', Xichang: 'Xichang', Wenchang: 'Wenchang', Sea: 'At sea', Mahia: 'Mahia', Kourou: 'Kourou',
  Plesetsk: 'Plesetsk', Vostochny: 'Vostochny', Baikonur: 'Baikonur', Sriharikota: 'Sriharikota', Tanegashima: 'Tanegashima', Kii: 'Kii',
  Naro: 'Naro', Alcantara: 'Alcântara', Andoya: 'Andøya'};
// Local time where the rocket stood. Russia's two sites are six hours apart, so they go by site name; Baikonur keeps
// Kazakhstan's time (UTC+5).
const TZ = {Cape: ['America/New_York', 'Florida'], Vandenberg: ['America/Los_Angeles', 'California'], Starbase: ['America/Chicago', 'Texas'], Wallops: ['America/New_York', 'Virginia'],
  'Van Horn': ['America/Chicago', 'Texas'],
  Kwajalein: ['Pacific/Kwajalein', 'the Marshall Islands'],
  ...Object.fromEntries(['Jiuquan', 'Taiyuan', 'Xichang', 'Wenchang', 'Sea'].map(s => [s, ['Asia/Shanghai', 'China']])),
  Mahia: ['Pacific/Auckland', 'New Zealand'], Kourou: ['America/Cayenne', 'French Guiana'], Plesetsk: ['Europe/Moscow', 'Plesetsk'],
  Vostochny: ['Asia/Yakutsk', 'Vostochny'], Baikonur: ['Asia/Qyzylorda', 'Kazakhstan'], Sriharikota: ['Asia/Kolkata', 'India'],
  Tanegashima: ['Asia/Tokyo', 'Japan'], Kii: ['Asia/Tokyo', 'Japan'], Naro: ['Asia/Seoul', 'South Korea'], Alcantara: ['America/Fortaleza', 'Brazil'],
  Andoya: ['Europe/Oslo', 'Norway']};
// Each launch's country. The headline hours are the FAA's for US launches; a launch from elsewhere counts every
// country's notices, shown country by country, and never adds to the FAA totals.
export const US = 'United States';
export const CSHORT = {[US]: 'US'};
export const cshort = c => CSHORT[c] || c;
// Who issued a notice: the FAA for US centres, otherwise the country
export const who = c => c === US ? 'FAA' : c;
export const state = site => TZ[site]?.[1] || '';
export const local = (ms, site) => {
  const z = TZ[site];
  if (!z) return '';
  const hm = new Intl.DateTimeFormat('en-US', {timeZone: z[0], hour: 'numeric', minute: '2-digit'}).format(d(ms)).toLowerCase();
  const day = new Intl.DateTimeFormat('en-GB', {timeZone: z[0], day: 'numeric', month: 'short'}).format(d(ms)).replace('Sept', 'Sep');
  return `${hm}${day !== fDay(ms) ? ' on ' + day : ''} in ${z[1]}`;
};
const ORB = {LEO: 'Low Earth orbit', SSO: 'Sun-synchronous orbit', GTO: 'Geostationary transfer orbit', MEO: 'Medium Earth orbit', PO: 'Polar orbit',
  Sub: 'Suborbital flight', Mars: 'Bound for Mars', 'Direct-GEO': 'Direct to geostationary orbit', 'Lunar flyby': 'Lunar flyby',
  'N/A': 'Orbit not published'};
export const orbitOf = l => ORB[l.orbit] || 'Orbit: ' + l.orbit;

// Phase order follows the flight path; c picks the --ph-* colour in tokens.css
export const PHASES = [
  {k: 'launch site airspace', c: 'site', l: 'Over the launch site'},
  {k: 'launch area', c: 'area', l: 'Launch area'},
  {k: 'launch corridor', c: 'cor', l: 'Launch corridor'},
  {k: 'downrange', c: 'dr', l: 'Downrange'},
  {k: 'far downrange', c: 'far', l: 'Far downrange'},
  {k: 'upper-stage disposal', c: 'disp', l: 'Upper-stage disposal'},
  {k: 'support aircraft', c: 'sup', l: 'Support aircraft'},
  // A spacecraft's return, after the launch
  {k: 'landing area', c: 'land', l: 'Landing area'},
  {k: 'reentry corridor', c: 'reent', l: 'Reentry corridor'},
];
export const phase = k => PHASES.find(p => p.k === k) || {k, c: 'unk', l: k || 'Unknown'};
// The groups site/export.py puts the phases in, and exactly what puts an area in each (scripts/pipeline/classify.py)
export const GROUPS = [
  {k: 'Pad', d: th => `Holds the pad and has an upper altitude limit, or is centred within ${num(th.LAUNCH_AREA_KM)} km of the pad.`},
  {k: 'Climb', d: th => `Reaches to within ${num(th.ANCHOR_KM)} km of the pad but is centred more than ${num(th.LAUNCH_AREA_KM)} km out: one long box along the climb. ` +
    `Or is centred more than ${num(th.BOOSTER_MAX_KM)} km out and opens less than ${th.DISPOSAL_DELAY_MIN} minutes after the launch’s last no-ceiling box near the pad opens ` +
    `(with none in the 12 hours before, its long axis points back to within ${num(th.DISPOSAL_AXIS_MISS_KM)} km of the launch site).`},
  {k: 'Drop zone', d: th => `Centred ${num(th.LAUNCH_AREA_KM)} to ${num(th.BOOSTER_MAX_KM)} km from the pad, and not reaching back to within ${num(th.ANCHOR_KM)} km of it. ` +
    'Usually where the first stage and nose-cone halves come down.'},
  {k: 'Upper stage', d: th => `Centred more than ${num(th.BOOSTER_MAX_KM)} km out and opens ${th.DISPOSAL_DELAY_MIN} minutes or more after the launch’s last no-ceiling box near the pad opens ` +
    `(with none in the 12 hours before, its long axis misses the launch site by ${num(th.DISPOSAL_AXIS_MISS_KM)} km or more). Usually where the spent upper stage comes down.`},
  {k: 'Return', d: () => 'Closed for the spacecraft coming back, so it adds no launch hours. Any box planned over the return time that holds the landing point, and the boxes issued with it, wherever they are.'},
  {k: 'Support', d: th => `Starts at ${num(th.SUPPORT_MIN_FLOOR_FT)} ft or higher and has an upper limit, wherever it is: room for aircraft supporting the launch. Adds no hours.`},
];

export const TYPES = {
  TFR: {s: 'TFR', l: 'TFR, a ban on flying (14 CFR 91.143)'},
  ALTRV: {s: 'ALTRV', l: 'ALTRV, airspace reserved by air traffic control'},
  foreign: {s: 'Foreign', l: 'Foreign notice'},
  other: {s: 'Other', l: 'Other FAA notice'},
};
export const OUTCOMES = {
  'flight': 'Launched',
  'scrubbed': 'Scrubbed after the airspace closed',
  'called off before window': 'Called off before the window opened',
  'foreign notice only': 'Only a foreign notice took effect',
  'backup cancelled': 'Backup day, cancelled before it took effect',
  'backup left in force': 'Backup day, left in force after launch',
  'unknown at download': 'Unknown: still open when downloaded',
};
export const ENDED = {
  'cancelled before start': 'Cancelled before it took effect',
  'cancelled while in force': 'Cancelled while in force',
  'ran to scheduled end': 'Ran to its scheduled end',
  'unknown: open at download': 'Still open when downloaded',
};
// The pipeline rule that picked each notice out of the archive
export const FOUND = {
  'anchored at pad': 'its shape: no ceiling, with one end at a launch pad',
  'axis points at site': 'its shape: a long area whose axis points back at the launch site',
  'pad block': 'its shape: a block over the pad up to a high altitude',
  'downrange of site': 'its position: a no-ceiling area downrange of the launch site',
  'on orbital ground track': "its position: under the rocket's path around the Earth",
  'axis points at Wallops': 'its shape: a long corridor pointing back at Wallops',
  'same operation': 'a link to another notice for the same operation',
};
export const centre = (meta, code) => meta.centres[code]?.name ? `${meta.centres[code].name} (${code})` : code;

// Short badge for a launch's days, e.g. "1 scrub, 3 backup days"
export function daysBadge(days) {
  const n = k => days[k] || 0, backup = n('backup cancelled') + n('backup left in force');
  return [n('scrubbed') && pl(n('scrubbed'), 'scrub'), n('called off before window') && n('called off before window') + ' called off',
    backup && pl(backup, 'backup day'), n('foreign notice only') && pl(n('foreign notice only'), 'foreign-only day'),
    n('unknown at download') && n('unknown at download') + ' open at download'].filter(Boolean).join(', ');
}

// A zero TFR figure needs a reason beside it, or it reads as a bug. Returns HTML.
export function zeroNote(l, launches) {
  const same = launches.filter(x => x.site === l.site), n = same.length, k = same.filter(x => x.hours_tfr > 0).length, s = esc(SITE[l.site] || l.site);
  const faa = l.hours_faa > 0 ? ` This launch's airspace was reserved for ${hrs(l.hours_faa)} h.` : '';
  if (n === 1 && l.hours_faa > 0)
    return `No temporary flight restriction (TFR) was in force for this launch, the only ${s} launch in this data. The FAA used altitude reservations instead, which reserved its airspace for ${hrs(l.hours_faa)} h.`;
  if (k / n < 0.5)
    return `No temporary flight restriction (TFR) was in force for this launch. ${k} of ${n} ${s} launches in this data had one: for ${s} launches the FAA usually uses altitude reservations instead.${faa}`;
  // A TFR over two liftoffs on one night is tied to one launch only
  const near = same.find(x => x !== l && x.hours_tfr > 0 && Math.abs(t(x.time) - t(l.time)) < 12 * 36e5);
  const why = near ? `${esc(near.mission)} lifted off from ${s} ${hrs(Math.abs(t(near.time) - t(l.time)) / 36e5)} h ${t(near.time) < t(l.time) ? 'earlier' : 'later'}, and a TFR in force over both liftoffs may be counted under that launch only`
    : 'Its TFR may survive in the archive only as a one-line record with no shape';
  return `No TFR is tied to this launch in this data, although ${k} of ${n} ${s} launches had one. ${why}; see <a href="about.html#limits">Limits</a>.`;
}
