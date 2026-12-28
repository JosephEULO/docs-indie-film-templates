// The production binder in the React Native preview. The counts are read off the other sample screens, so changing one of them changes
// what the folders say. The agreements in here are one-page stand-ins, not the approved wording.
import { cleanFolders, cleanFootage } from '../web/src/lib/binderRules.js';
import { makePdf } from '../web/src/lib/pdf.js';

export function makeBinder({ rec, project, ok, copy, ask }) {
  const sw = { id: 'binder', label: 'Production binder', phase: 'phase2' };
  for (const k of Object.keys(rec)) if (/^\/api\/projects\/[^/]+$/.test(k) && rec[k].modules && !rec[k].modules.some((m) => m.id === sw.id)) rec[k].modules.push({ ...sw, appOn: true, on: true });
  const admin = rec['/api/admin']; if (!admin.modules.some((m) => m.id === sw.id)) admin.modules.push({ ...sw, enabled: true });
  const me = rec['/api/me'].user; const kept = new Map([[project, { footage: [
    { id: 'f1', what: 'Day 1, camera originals', where: 'Blue drive, at the studio', note: 'Copied to the archive drive the same night.' }, { id: 'f2', what: 'Day 1, sound', where: 'Dev\'s recorder card, then the blue drive', note: '' }], version: 1, taken: null }]]);
  const of = (id) => { if (!kept.has(id)) kept.set(id, { footage: [], version: 0, taken: null }); return kept.get(id); }; const n = (l) => l?.length ?? 0;
  async function counts(id) {
    const at = `/api/projects/${id}`; const on = (m) => rec[at]?.modules.find((x) => x.id === m)?.on; const get = (m, path) => (on(m) ? ask(at + path) : null);
    const [story, plan, vision, editor, script, shots, people, cot, biz, dates, sheets, shoot, reg, rates, time, spent, budget, floors, boards, two, casting, union, ready, info, slate, foot, post, kit, page, fest, out, sent, cash] = await Promise.all([get('story_dept', '/story'), get('story_plan', '/plan'), get('vision_book', '/vision'), get('editor', '/editor'), get('script', '/script'), get('shots', '/shots'), get('cast', '/people'), get('cot', '/cot'),
      get('biz_setup', '/business'), get('dates_board', '/dates'), get('calls', '/callsheets'), get('schedule', '/schedule'), get('script_registry', '/registry'), get('rates', '/rates'), get('timecards', '/timecards'), get('expenses', '/expenses'), get('budget_report', '/budget'), get('floor_plans', '/floors'), get('storyboards', '/boards'), get('two_budgets', '/budgets'), get('casting', '/casting'), get('union_check', '/union'), get('ready', '/ready'), get('info_page', '/info'), get('slate', '/slate'), get('footage', '/footage'), ask(`${at}/post`), get('marketing', '/marketing'), get('film_page', '/film-page'), get('festivals', '/festivals'), get('distribution', '/distribution'), get('send_out', '/send'), get('obligations', '/obligations')]);
    const p = plan?.plan; const b = vision?.book;
    return { ideas: n(story?.items), beats: n(p?.beats), plans: p?.logline ? 1 : 0, characters: n(p?.people), looks: n(b?.looks), refs: n(b?.refs), statements: b?.statement ? 1 : 0, scripts: n(editor?.docs), scenes: n(script?.scenes), shootDays: n(shoot?.plan.days.filter((d) => d.scenes.length)), setups: n(shots?.setups), floors: n(floors?.plan.rooms), boards: boards ? n(shots?.setups.flatMap((s) => s.shots)) : 0, people: n(people?.people),
      signed: n(people?.people?.filter((x) => ['Signed', 'Wrapped', 'Awaiting guardian'].includes(x.status))), rights: n(cot?.items), registered: n(reg?.registrations?.filter((x) => x.status === 'registered')), business: biz?.setup?.answer === 'yes' ? 1 : 0, dates: n(dates?.cards?.filter((x) => !x.auto)), sheets: n(sheets?.sheets), reports: on('cs_report') ? Math.min(1, n(sheets?.sheets)) : 0,
      rates: n(rates?.people?.filter((x) => x.rate)), timecards: n(time?.cards?.filter((x) => x.status !== 'draft')), expenses: n(spent?.expenses), money: n(cash?.money.came) + n(cash?.money.went) + n(cash?.money.paid), budget: n(budget?.categories?.flatMap((x) => x.lines)), budgets: n(two?.budget.lines), roles: n(casting?.casting.roles), union: union && (union.check.picked || union.check.done.length) ? 1 : 0, ready: ready?.ready.version ? 1 : 0, info: n(info?.info.places) + n(info?.info.vendors), takes: n(slate?.takes.filter((t) => !t.gone)), kitPics: n(kit?.kit.pics), kitWords: kit?.kit.short ? 1 : 0, faces: n(kit?.people.filter((x) => x.face?.has && x.face.ok)), filmPage: page?.page.version ? 1 : 0, clips: n(foot?.clips.filter((x) => !x.gone)), cuts: on('cuts') ? n(post?.post.cuts) : 0, effects: on('effects') ? n(post?.post.shots) : 0, graded: on('color') ? n(post?.post.looks) : 0, music: on('sound') ? n(post?.post.music) : 0, films: n(sent?.files), sends: n(sent?.out.sends.filter((s) => s.state || s.on)) + n(sent?.jobs.filter((j) => j.state === 'done')), festivals: n(fest?.run.list), places: n(out?.sheet.places), cues: n(out?.sheet.cues) };
  }
  function on(method, path, b) {
    if (/\/(packet|timecards|budgets?)\.csv$/.test(path)) return Promise.resolve(new Response('Sample\r\n"In the real app this is the whole spreadsheet."\r\n', { headers: { 'content-type': 'text/csv' } }));
    const m = /^\/api\/projects\/([^/]+)\/binder(\/footage|\/taken)?$/.exec(path); if (!m) return null; const o = of(m[1]);
    if (method === 'GET' && !m[2]) return counts(m[1]).then((has) => ok(copy({ has, ...o })));
    if (m[2] === '/footage') { if (b.baseVersion !== o.version) return ok({ error: 'Someone else changed this list.', code: 'conflict', ...copy(o) }, 409); o.footage = cleanFootage(b.footage); o.version += 1; return ok(copy(o)); }
    if (m[2] === '/taken') { if (!cleanFolders(b.folders).length) return ok({ error: 'Say which folders were taken.' }, 400); o.taken = { at: new Date().toISOString(), by: me.name }; return ok(copy(o)); }
    return null;
  }
  const agreement = () => { const d = makePdf({ title: 'Sample agreement' }); d.page(); d.text('Sample only', 72, 100, { face: 'bold', size: 20 }); d.text('In the real app this file is the approved agreement, exactly as it was approved.', 72, 130, { size: 11 }); return Promise.resolve(new Response(d.save(), { headers: { 'content-type': 'application/pdf' } })); };
  return { on, agreement };
}
