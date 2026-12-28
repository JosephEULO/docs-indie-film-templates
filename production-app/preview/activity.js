// A made-up fortnight for the activity log in the React Native preview: the sample production's own entries, spread over the days they'd
// have taken, with a second studio and a few accounts, so there's something to look through and something new.
export function sampleLog({ admin, me, rec, studio }) {
  const at = (ago, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() - ago); d.setHours(h, m, 0, 0); return d.toISOString(); }; const who = Object.fromEntries(admin.users.map((u) => [u.name, u.id])); const home = rec[`/api/studios/${studio}`]; const film = Object.fromEntries(home.projects.map((p) => [p.id, p.title]));
  const tide = { id: 'sample-tidewater', name: 'Tidewater Pictures', owner_name: 'Noor Haddad', projects: 1, team: 2 }; const ferry = { id: 'sample-night-ferry', name: 'Night Ferry', owner_name: 'Eli Brandt', projects: 0, team: 1 }; admin.studios.push(tide, ferry);
  admin.users.unshift({ id: 'sample-noor', email: 'noor@tidewater.example.test', name: 'Noor Haddad', source: 'community', role: 'user', paid_until: null, created_at: at(6, 9), last_seen_at: at(0, 9) }, { id: 'sample-eli', email: 'eli@tidewater.example.test', name: 'Eli Brandt', source: 'community', role: 'user', paid_until: null, created_at: at(5, 9), last_seen_at: at(1, 18) });
  // The recorded sample was made in one go. Each entry goes back to a sensible day, oldest first.
  const old = [...admin.activity].reverse(); const n = old.length; const own = old.map((x, i) => { const ago = 13 - Math.floor((i / n) * 12); const mins = 9 * 60 + Math.floor((((i * 12) / n) % 1) * 9 * 60); const when = at(ago, Math.floor(mins / 60), mins % 60); return { ...x, detail: x.detail?.date ? { ...x.detail, date: when.slice(0, 10) } : x.detail, at: when, actor_id: who[x.actor_name] ?? null, studio_name: x.studio_id && home.studio.name, project_title: film[x.project_id] ?? null }; });
  const t = (ago, h, m, name, id, action, detail = {}, project = 'Low Tide') => ({ at: at(ago, h, m), actor_id: id, actor_name: name, action, detail, studio_id: tide.id, studio_name: tide.name, project_id: project ? 'sample-low-tide' : null, project_title: project || null });
  const noor = ['Noor Haddad', 'sample-noor']; const eli = ['Eli Brandt', 'sample-eli']; const app = (x) => ({ ...x, studio_id: null, studio_name: null });
  const theirs = [
    t(6, 10, 2, ...noor, 'studio_created', { name: tide.name }, ''),
    t(5, 11, 5, ...noor, 'teammate_added', { email: 'eli@tidewater.example.test', role: 'producer' }, ''), t(5, 11, 20, ...noor, 'project_created', { title: 'Low Tide' }), t(4, 14, 0, ...eli, 'script_imported', { filename: 'Low Tide v2.fdx', scenes: 11 }),
    t(3, 10, 12, ...eli, 'person_invited', { name: 'Gus Marlow', kind: 'actor' }), t(3, 10, 31, ...eli, 'person_invited', { name: 'Ida Voss', kind: 'crew' }), t(2, 16, 45, ...noor, 'timecard_rejected', { person: 'Ida Voss', date: at(3, 9).slice(0, 10), reason: 'The wrap time is missing' }), t(1, 9, 40, ...eli, 'call_sheet_published', { day: 1, version: 1, recipients: 9 }),
    t(1, 17, 5, me.name, me.id, 'admin_edited_project', ['dates']), t(0, 0, 1, ...noor, 'expense_approved', { person: 'Eli Brandt', vendor: 'Harbor Rentals', amount: '$212.00' }),
  ];
  const last = [{ ...t(0, 0, 2, ...eli, 'studio_created', { name: ferry.name }, ''), studio_id: ferry.id, studio_name: ferry.name }, t(0, 0, 3, ...eli, 'date_done', { title: 'the harbor permit' }), app(t(0, 0, 4, 'Rhea Vance', who['Rhea Vance'], 'account_deletion_requested', {}, ''))];
  // Today's entries sit a few minutes behind now, whatever time it is.
  const soon = (x, i) => ({ ...x, at: new Date(Date.now() - (12 - i) * 7 * 60e3).toISOString() }); const early = theirs.filter((x) => x.action !== 'expense_approved'); const today = [theirs.at(-1), ...last].map(soon);
  const all = [...own, ...early].sort((a, b) => (a.at < b.at ? -1 : 1)); return [...all, ...today].map((x, i) => ({ id: i + 1, ...x })).reverse();
}
