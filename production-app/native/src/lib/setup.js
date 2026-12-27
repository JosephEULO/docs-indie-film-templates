// Setting a project up, and changing how it's set up: the choices, what's wrong with them, and only what changed.
export const TYPES = [['Feature', '70 minutes or more'], ['Short', 'Under 40 minutes'], ['Series', 'Episodes or a pilot'], ['Documentary', 'Non-fiction'], ['Music video', 'For an artist'], ['Other', 'Anything else, or not sure yet']];
export const PHASES = ['Development', 'Pre-production', 'Production', 'Post', 'Delivery'];
export const KEY_DATES = [['prep', 'Prep starts'], ['shootStart', 'First shoot day'], ['shootEnd', 'Last shoot day'], ['lock', 'Picture lock (planned)'], ['release', 'Release (planned)']];
export const STEPS = ['Basics', 'Phases', 'Key dates', 'Agreements', 'Modules', 'Review'];
export const NO_NAME = 'Untitled project';

/** Dates that can't both be right, in the order a film happens. Any of them can be missing. */
export function dateTrouble(d = {}) {
  const set = KEY_DATES.filter(([k]) => d[k]);
  for (let i = 1; i < set.length; i += 1) if (d[set[i][0]] < d[set[i - 1][0]]) return `${plain(set[i][1])} is before ${plain(set[i - 1][1]).toLowerCase()}. Check the two dates.`;
  return '';
}
const plain = (label) => ({ 'Prep starts': 'The start of prep', 'First shoot day': 'The first shoot day', 'Last shoot day': 'The last shoot day' })[label] ?? label.replace(' (planned)', '');

/** Where a project starts: the earliest phase picked. */
export const startsIn = (phases) => PHASES[Math.min(...(phases.length ? phases : [0]))];
export const fresh = () => ({ title: '', type: '', phases: [0, 1, 2, 3, 4], dates: {}, signing: 'in_app', off: [] });
/** What the server is sent. A module left on isn't mentioned, so it keeps following the app's own switch. */
export const setupBody = (f) => ({ title: f.title.trim() || NO_NAME, type: f.type || 'Other', phases: f.phases, dates: Object.fromEntries(Object.entries(f.dates).filter(([, v]) => v)), settings: { signing: f.signing }, modules: Object.fromEntries(f.off.map((m) => [m, false])) });
/** The modules worth asking about: the ones a Super Admin has on for the app, leaving out services like email and the parts that can't be switched. */
export const offered = (modules = []) => modules.filter((m) => m.appOn && !['core', 'service'].includes(m.phase));

const blank = (v) => v === undefined || v === null || v === '';
const same = (a, b) => (blank(a) && blank(b)) || String(a) === String(b);
const differ = (was = {}, now = {}) => Object.fromEntries(Object.entries(now).filter(([k, v]) => !same(was[k], v)));
/** The project as it reads with someone's edits over it. */
export const withEdits = (p, e) => ({ title: e?.title ?? p.title, type: e?.type ?? p.type, dates: { ...p.dates, ...e?.dates }, delivery: Object.fromEntries(['actor', 'crew'].map((k) => [k, { ...p.settings?.delivery?.[k], ...e?.delivery?.[k] }])) });
/** Only what's different from what's saved, so two people changing different things don't undo each other. Null when nothing is. */
export function changesOf(p, e) {
  if (!e) return null; const out = {};
  if (e.title !== undefined && e.title.trim() !== p.title) out.title = e.title.trim();
  if (e.type !== undefined && e.type !== p.type) out.type = e.type;
  const dates = differ(p.dates, e.dates); if (Object.keys(dates).length) out.dates = dates;
  const delivery = Object.fromEntries(['actor', 'crew'].map((k) => [k, differ(p.settings?.delivery?.[k], e.delivery?.[k])]).filter(([, v]) => Object.keys(v).length));
  if (Object.keys(delivery).length) out.settings = { delivery };
  return Object.keys(out).length ? out : null;
}
/** What's missing from when someone gets their copies. */
export function owedTrouble(d = {}) {
  if (d.fullTrigger === 'fixed_date' && !d.fixedDate) return 'Pick the date the full copy is due.';
  if ((d.scenesOn && blank(d.scenesDays)) || (d.fullTrigger !== 'fixed_date' && blank(d.fullDays)) || blank(d.extensionDays)) return 'Fill in the number of days.';
  return '';
}
/** What has to be fixed before it can be saved. Dates out of order are pointed out, never stopped: pickups can come after a lock. */
export function setupTrouble(now) {
  if (!now.title.trim()) return 'Give the project a title. A working title is fine.';
  const who = [['actor', 'Actors'], ['crew', 'Crew']].map(([k, l]) => [l, owedTrouble(now.delivery[k])]).find(([, t]) => t);
  return who ? `${who[0]}: ${who[1]}` : '';
}
