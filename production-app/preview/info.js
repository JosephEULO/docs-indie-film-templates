// The information page in the React Native preview: the made-up film's places and vendors, with its people read off Cast & Crew and its
// gear off What You Got, the way the server does it. Everyone and everything in it is made up. Same rules as the server.
import * as I from '../web/src/lib/infoPage.js';

/** Puts a new part's switch where the app and the Super Admin page look for it. */
export function addSwitch(rec, id, label) {
  for (const k of Object.keys(rec)) if (/^\/api\/projects\/[^/]+$/.test(k) && rec[k].modules && !rec[k].modules.some((m) => m.id === id)) rec[k].modules.push({ id, label, phase: 'phase2', appOn: true, on: true });
  if (!rec['/api/admin'].modules.some((m) => m.id === id)) rec['/api/admin'].modules.push({ id, label, phase: 'phase2', enabled: true });
}
export function makeInfos({ rec, project, ok, copy, got, ask }) {
  addSwitch(rec, 'info_page', 'Information page'); const me = rec['/api/me'].user; const on = (p, m) => Boolean(rec[`/api/projects/${p}`]?.modules.find((x) => x.id === m)?.on); const kept = new Map();
  const sample = () => ({
    places: [['p-diner', 'set', 'Moonlight Diner', '14 Bowery, New York, NY 10013', 'Dee', '+1 555 555 0161', { lat: 40.7144, lon: -73.9975 }, 'Power is behind the counter. Ask before moving the jukebox.'], ['p-lot', 'parking', 'Lot behind the diner', 'Enter on Elizabeth St', '', '', null, 'Six spots. The van goes in first.'], ['p-hold', 'holding', 'St. Mark\'s hall', '40 Mott St, New York, NY 10013', 'Father Ruiz', '+1 555 555 0162', null, 'Heat, tables and two bathrooms.'], ['p-er', 'hospital', 'NYU Langone', '550 1st Ave, New York, NY 10016', '', '+1 555 555 0163', null, '']]
      .map(([id, kind, name, address, contact, phone, pin, note]) => ({ id, kind, name, address, contact, phone, pin, note })),
    vendors: [{ id: 'v-lights', name: 'Borough Lights', what: 'Two LED panels and stands', contact: 'Nadia', phone: '+1 555 555 0171', email: 'nadia@example.com', link: '', when: 'Pick up Thursday, back by Monday', note: '' }, { id: 'v-food', name: 'Golden Bowl', what: 'Dinner for the crew', contact: 'Mr. Chen', phone: '+1 555 555 0172', email: '', link: '', when: 'Both nights, 9 PM', note: 'One vegetarian, one with no nuts.' }],
  });
  const of = (p) => { if (!kept.has(p)) kept.set(p, { ...(p === project ? sample() : copy(I.EMPTY)), version: p === project ? 1 : 0, updatedAt: null, updatedByName: '' }); return kept.get(p); };
  const answer = (method, path, b) => {
    const m = /^\/api\/projects\/([^/]+)\/info(\/people)?$/.exec(path); if (!m || !rec[`/api/projects/${m[1]}`]) return null; const p = m[1]; if (!on(p, 'info_page')) return ok({ error: 'This part of the app is switched off.', code: 'module_off' }, 403); const was = of(p);
    if (m[2]) { const { people, skipped } = I.readPeople(String(b.text ?? '')); if (!people.length) return ok({ error: skipped[0]?.why ?? 'There\'s nobody in that list yet.' }, 400); let added = 0; let same = 0; for (const q of people) { if (got.list.people.some((x) => (q.email && x.email === q.email) || x.name === q.name)) same += 1; else { got.add({ kind: 'person', name: q.name, email: q.email, roles: q.roles, phone: q.phone, imdb: q.imdb }); added += 1; } } return ok({ ok: true, added, filled: 0, same, skipped }); }
    if (method === 'PUT') {
      if (b.baseVersion !== was.version) return ok({ error: 'Someone else changed this while you were working on it.', code: 'conflict', info: copy(was) }, 409); let f; try { f = I.cleanInfo(b); } catch (e) { return ok({ error: e.message }, 400); }
      const next = { ...was, ...f, version: was.version + 1, updatedAt: new Date().toISOString(), updatedByName: me.name }; kept.set(p, next); return ok({ ok: true, info: copy(next) });
    }
    return Promise.all([on(p, 'cast') ? ask(`/api/projects/${p}/people`) : null, on(p, 'ready') ? ask(`/api/projects/${p}/ready`) : null]).then(([cast, ready]) => {
      const { people, places, gear } = got.list; const card = (q) => people.find((x) => x.email && x.email === q.email);
      return ok(copy({ info: was, castOn: on(p, 'cast'), listOn: true, readyOn: on(p, 'ready'), sheets: on(p, 'calls') && on(p, 'cs_plus'), canInvite: true,
        people: (cast?.people ?? []).map((q) => ({ id: q.id, kind: q.kind, name: q.name, role: q.role, department: q.department, email: q.email, phone: q.isMinor ? '' : q.phone || card(q)?.phone || '', imdb: q.profile?.imdb || card(q)?.imdb || '', status: q.status, minor: Boolean(q.isMinor), ...(q.isMinor && { guardian: { name: q.guardianName, email: q.guardianEmail } }) })),
        locked: (ready?.ready.spots ?? []).filter((s) => s.state === 'locked').map((s) => { const at = places.find((y) => y.id === s.card); return { name: s.name || at?.name || '', address: s.address || at?.address || '', contact: s.contact || at?.contact || '', phone: s.phone || at?.phone || '' }; }),
        studio: { places: places.map(({ name, address, contact, phone, parking }) => ({ name, address, contact, phone, parking })), people: people.length, gear } }));
    });
  };
  /** The places a call sheet points to, as its phone page gets them. */
  answer.places = (p, ids) => (on(p, 'info_page') ? ids.map((id) => of(p).places.find((x) => x.id === id)).filter(Boolean).map((x) => ({ id: x.id, kind: x.kind, name: x.name, text: I.lineFor(x), map: I.mapOf(x), contact: x.contact, phone: x.phone, note: x.note })) : []);
  answer.count = (p) => (on(p, 'info_page') ? of(p).places.length + of(p).vendors.length : 0);
  return answer;
}
